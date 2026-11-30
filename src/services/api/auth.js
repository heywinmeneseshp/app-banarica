import axios from 'axios';
import endPoints from './index';
import {
    getToken,
    getViewAs,
    persistToken,
    setStoredUser,
    setStoredTransporters,
    setStoredWarehouses,
    sortTransportersByName,
    sortWarehousesByName,
} from 'utils/session';

const loginWithCredentials = async (username, password) => {
    const response = await axios.post(endPoints.auth.login, { username, password });
    const token = response?.data?.token;

    if (!token) {
        throw new Error('La respuesta del login no incluyo un token.');
    }

    persistToken(token, 1 / 24);
    setAuthorizationHeader(token);

    return response.data;
};

const requestPasswordRecovery = async (username) => {
    const response = await axios.post(endPoints.auth.recoverPassword, { username });
    return response.data;
};

const changePasswordWithToken = async (token, password) => {
    const response = await axios.post(endPoints.auth.changePassword, { token, password });
    return response.data;
};

const runPasswordPolicy = async () => {
    const response = await axios.post(endPoints.auth.runPasswordPolicy);
    return response.data;
};

const setAuthorizationHeader = (token) => {
    if (token) {
        axios.defaults.headers.Authorization = `Bearer ${token}`;
        return;
    }

    delete axios.defaults.headers.Authorization;
};

const fetchAuthenticatedProfile = async (token = getToken()) => {
    if (!token) {
        return null;
    }

    persistToken(token);
    setAuthorizationHeader(token);

    // En "Ver como" se pide el perfil del usuario observado, no el del administrador.
    const viewAs = getViewAs();
    const response = await axios.get(viewAs ? endPoints.auth.profileOf(viewAs.username) : endPoints.auth.profile);
    // Perfil real del servidor (no el guardado sin conexion): revisa si hay que olvidar el acceso offline.
    if (!viewAs && !response.offline) {
        import('@utils/offline/sesionLocal').then((m) => m.revisarAccesoOffline(response.data)).catch(() => {});
    }
    return response.data;
};

const syncSessionFromProfile = (profileData) => {
    const usuario = profileData?.usuario ?? null;
    const almacenes = sortWarehousesByName(profileData?.almacenes ?? []);
    const transportadoras = sortTransportersByName(profileData?.transportadoras ?? []);

    if (usuario) {
        setStoredUser(usuario);
    }

    if (profileData?.almacenes) {
        setStoredWarehouses(almacenes);
    }

    if (profileData?.transportadoras) {
        setStoredTransporters(transportadoras);
    }

    return { usuario, almacenes, transportadoras };
};

export {
    changePasswordWithToken,
    fetchAuthenticatedProfile,
    loginWithCredentials,
    requestPasswordRecovery,
    runPasswordPolicy,
    setAuthorizationHeader,
    syncSessionFromProfile,
};
