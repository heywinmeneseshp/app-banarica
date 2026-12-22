import React, { useEffect, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import AppContext from '@context/AppContext';
import { ProviderAuth, useAuth } from '@hooks/useAuth';
import useNotificacion from '@hooks/useNotificacion';
import useMenu from '@hooks/useMenu';
import usePedido from '@hooks/usePedido';
import MainLayout from '@layout/MainLayout';
import RootLayout from '@layout/RootLayout';
import FeedbackProvider from '@components/shared/feedback/FeedbackProvider';
import '@styles/globals.css';
import 'bootstrap/dist/css/bootstrap.min.css';
import { encontrarEmpresa } from '@services/api/configuracion';
import EstadoOffline from '@components/shared/offline/EstadoOffline';
import { claveDeRuta, useMenuMovil } from '@utils/menuMovil';
import { instalarOffline } from '@utils/offline/instalar';

// Modo offline: antes de cualquier llamada a la API (guarda consultas y envia la cola offline).
if (typeof window !== 'undefined') instalarOffline();

const appShellRoutes = ['/', '/Seguridad/[item]', '/Transporte/[item]', '/Almacen/[item]', '/Informes/[item]', '/Maestros/[item]', '/Costos/[item]', '/Formatos/[item]', '/PQR'];

function AppShell({ Component, pageProps, useAppShell }) {
    const { user } = useAuth();
    const router = useRouter();
    const menuMovil = useMenuMovil();
    const showShell = useAppShell && !!user;

    // En el movil, una pantalla que no esta en el menu movil (Configuracion > Vista movil) no se abre.
    const clave = claveDeRuta(router.pathname, router.query);
    const ocultaEnMovil = menuMovil.movil && menuMovil.items && clave && !menuMovil.items.has(clave);

    return showShell ? (
        <RootLayout showChrome>
            {ocultaEnMovil ? (
                <div className="text-center text-muted py-5">
                    <h6>No disponible en la vista movil</h6>
                    <p className="small mb-0">Esta pantalla no esta habilitada para el celular. Abrela desde un computador.</p>
                </div>
            ) : (
                <Component {...pageProps} />
            )}
        </RootLayout>
    ) : (
        <Component {...pageProps} />
    );
}

function MyApp({ Component, pageProps }) {
    const [nombreApp, setNombreApp] = useState("");
    const router = useRouter();
    const useAppShell = appShellRoutes.includes(router.pathname);

    const initialMenu = useMenu();
    const gestionNotificacion = useNotificacion();
    const gestionPedido = usePedido();

    useEffect(() => {
        encontrarEmpresa().then((res) => setNombreApp(res?.nombreComercial || '')).catch(() => {});
    }, []);

    return (
        <ProviderAuth>
            <FeedbackProvider>
                <AppContext.Provider value={{
                    gestionNotificacion,
                    initialMenu,
                    gestionPedido,
                    nombreApp,
                }}>
                    <Head>
                        <title>{nombreApp}</title>
                        <meta name="description" content="LogiCrack - Aplicación de gestión logística, desarrollada por Craken.com.co" />
                        <meta name="author" content="Craken.com.co" />
                        <link rel="icon" href="/favicon.ico" />
                    </Head>

                    <MainLayout>
                        <AppShell
                            Component={Component}
                            pageProps={pageProps}
                            useAppShell={useAppShell}
                        />
                    </MainLayout>
                    <EstadoOffline />
                </AppContext.Provider>
            </FeedbackProvider>
        </ProviderAuth>
    );
}

export default MyApp;
