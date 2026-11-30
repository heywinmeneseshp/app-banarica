import React, { useState, useEffect, useContext, createContext } from 'react';
import axios from 'axios';
import endPoints from '@services/api';
import { useRouter } from 'next/router';
import { loginWithCredentials, setAuthorizationHeader } from '@services/api/auth';
import {
    getStoredUser,
    setStoredUser,
    setStoredWarehouses,
    setStoredTransporters,
    sortWarehousesByName,
    sortTransportersByName,
    getToken,
    persistToken,
} from 'utils/session';
import { entrarSinConexion, guardarAccesoOffline, terminarSesionOffline } from '@utils/offline/sesionLocal';
import { esErrorDeRed } from '@utils/offline/cola';
import { descargarPaquete } from '@utils/offline/paquete';

const defaultAuthContext = {
    user: null,
    login: null,
    almacenByUser: [],
    setAlmacenByUser: () => {},
    setUser: () => {},
    getUser: () => null,
    isLoggingIn: false,
};

const AuthContext = createContext(defaultAuthContext);

export function ProviderAuth({ children }) {
    const auth = useProviderAuth();
    return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
    return useContext(AuthContext) || defaultAuthContext;
};

function useProviderAuth() {
    const [user, setUser] = useState(null);
    const [almacenByUser, setAlmacenByUser] = useState([]);
    const [isLoggingIn, setIsLoggingIn] = useState(false);
    const router = useRouter();

    // Initialize from localStorage after hydration to avoid SSR mismatch.
    // Antes esto solo pasaba en pages/index.js, asi que cualquier otra pagina
    // cargada directamente (recarga, link directo) se quedaba sin el header
    // Authorization en memoria: la sesion se veia activa (cookie/usuario) pero
    // toda peticion protegida con passport (guardar, eliminar, etc.) fallaba
    // con 401 aunque listar/filtrar (rutas publicas) siguiera funcionando.
    useEffect(() => {
        const token = getToken();
        if (token) setAuthorizationHeader(token);

        if (!user) {
            const stored = getStoredUser();
            if (stored) setUser(stored);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Renueva la sesion (sliding expiration) en cada respuesta exitosa de la API,
    // para que la sesion no expire mientras el usuario sigue usando la aplicacion.
    useEffect(() => {
        const interceptorId = axios.interceptors.response.use((response) => {
            const token = getToken();
            if (token) {
                persistToken(token);
            }
            return response;
        });

        return () => axios.interceptors.response.eject(interceptorId);
    }, []);

    // Aplica un perfil (del servidor o el guardado para entrar sin internet).
    const aplicarPerfil = (perfil) => {
        setUser(perfil.usuario);
        setStoredUser(perfil.usuario);
        const almacenes = sortWarehousesByName(perfil.almacenes || []);
        setAlmacenByUser(almacenes);
        setStoredWarehouses(almacenes);
        setStoredTransporters(sortTransportersByName(perfil.transportadoras || []));
    };

    const login = async (username, password) => {
        let loginData = null;
        try {
            setIsLoggingIn(true);
            try {
                loginData = await loginWithCredentials(username, password);
            } catch (errorLogin) {
                // Sin internet: se entra con el acceso guardado en este equipo (ver sesionLocal.js).
                if (!esErrorDeRed(errorLogin)) throw errorLogin;
                const { perfil, token } = await entrarSinConexion(username, password);
                if (token) {
                    persistToken(token, 1 / 24);
                    setAuthorizationHeader(token);
                }
                aplicarPerfil(perfil);
                router.push('/');
                return;
            }
            terminarSesionOffline();

            const res = await axios.get(endPoints.auth.profile);
            if (res.data.usuario.isBlock) {
                throw new Error("El usuario esta deshabilitado. Comunicate con el administrador.");
            }

            aplicarPerfil(res.data);
            // Para poder volver a entrar sin internet en este equipo, y datos de las ultimas 2 semanas.
            guardarAccesoOffline({ username, password, perfil: res.data, token: loginData?.token });
            descargarPaquete().catch(() => {});

            router.push('/');
        } catch (e) {
            throw new Error(e?.response?.data?.message || e?.message || 'Contrasena o usuario incorrecto');
        } finally {
            setIsLoggingIn(false);
        }
    };

    const getUser = () => getStoredUser();

    return { user, login, almacenByUser, setAlmacenByUser, setUser, getUser, isLoggingIn };
}
