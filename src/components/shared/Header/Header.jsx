import React, { useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/router';
import { Navbar, Nav, DropdownButton, Dropdown, Button, Container } from 'react-bootstrap';
import { FaEnvelope, FaRobot, FaSignOutAlt, FaUserCircle, FaUserSecret } from 'react-icons/fa';

import { useAuth } from '@hooks/useAuth';
import useAlert from '@hooks/useAlert';
import AppContext from '@context/AppContext';

import EditarPerfilModal from "@components/administrador/EditarPerfilModal";
import MensajesModal from "./MensajesModal";
import AsistenteIA from "./AsistenteIA";
import VerComoModal from "./VerComoModal";
import { estadoAsistente } from '@services/api/asistente';
import { contarMensajesNoLeidos } from "@services/api/comunicados";
import Configuracion from '@containers/administrador/Configuracion';

import { encontrarModulo } from '@services/api/configuracion';
import { menuCompleto } from 'utils/configMenu';
import { novedadesPqr, EVENTO_NOVEDADES_PQR } from '@services/api/pqr';
import { useMenuMovil } from '@utils/menuMovil';
import ContadorCola from '@components/shared/offline/ContadorCola';
import { clearSession, getStoredUser, getStoredWarehouses, getToken, getViewAs, stopViewAs } from 'utils/session';

const SUPER_ADMIN_ROLE = "Super administrador";
const DEFAULT_MENU_KEYS = Object.keys(menuCompleto);

// En la vista movil, ademas del permiso del usuario, el item debe estar en el menu movil
// (Configuracion > Vista movil). filtroMovil null = sin configurar: se ve todo.
const MenuDropdown = ({ title, items, variant = "dark", onItemClick, isVisible, userRole, configSubMenu, menuKey, filtroMovil }) => {
  if (!isVisible) return null;
  const enMovil = (key) => !filtroMovil || filtroMovil.has(`${menuKey}:${key}`) || key === 'configuracion';
  const visibles = items.filter((item, index) => {
    const [key, label] = Array.isArray(item) ? item : [index, item];
    return (configSubMenu.includes(label) || userRole === SUPER_ADMIN_ROLE) && enMovil(key);
  });
  if (visibles.length === 0) return null;

  const handleItemClick = (item, key) => {
    if (typeof item === 'function') {
      item();
    } else if (onItemClick) {
      onItemClick(item, key);
    }
  };

  return (
    <DropdownButton variant={variant} title={title}>
      {items.map((item, index) => {
        const [key, label] = Array.isArray(item) ? item : [index, item];
        const isVisibleItem = (configSubMenu.includes(label) || userRole === SUPER_ADMIN_ROLE) && enMovil(key);
        
        if (!isVisibleItem) return null;
        
        return (
          <Dropdown.Item key={key} onClick={() => handleItemClick(item, key)}>
            {label}
          </Dropdown.Item>
        );
      })}
    </DropdownButton>
  );
};

const Header = () => {
  const router = useRouter();
  const { setAlert } = useAlert();
  const { user, setUser, setAlmacenByUser } = useAuth();
  const { initialMenu, nombreApp } = useContext(AppContext);
  const menuMovil = useMenuMovil();

  const [openProfile, setOpenProfile] = useState(false);
  const [openMensajes, setOpenMensajes] = useState(false);
  const [openAsistente, setOpenAsistente] = useState(false);
  const [openVerComo, setOpenVerComo] = useState(false);
  // Contador de PQRS con novedades sin ver: al entrar, cada minuto, al cambiar de pagina y cuando la pantalla de PQRS avisa.
  const [novedadesPqrs, setNovedadesPqrs] = useState(0);
  useEffect(() => {
    if (!user?.username) return undefined;
    const contar = () => novedadesPqr().then(setNovedadesPqrs);
    contar();
    const t = setInterval(contar, 60000);
    window.addEventListener(EVENTO_NOVEDADES_PQR, contar);
    return () => { clearInterval(t); window.removeEventListener(EVENTO_NOVEDADES_PQR, contar); };
  }, [user?.username, router.asPath]);
  // El boton del asistente solo aparece si esta configurado y el rol del usuario puede usarlo.
  const [asistenteVisible, setAsistenteVisible] = useState(false);
  useEffect(() => {
    if (!user) { setAsistenteVisible(false); return; }
    estadoAsistente()
      // permitido llega en servidores actualizados; si no viene, no se oculta por eso.
      .then((e) => setAsistenteVisible(Boolean(e?.disponible) && e?.permitido !== false))
      .catch(() => setAsistenteVisible(false));
  }, [user]);
  const [mensajesNoLeidos, setMensajesNoLeidos] = useState(0);
  const [openConfig, setOpenConfig] = useState(false);
  const [configMenu, setConfigMenu] = useState([]);
  const [configSubMenu, setConfigSubMenu] = useState([]);
  const [isLoadingConfig, setIsLoadingConfig] = useState(true);
  const [viewAs, setViewAs] = useState(null);

  useEffect(() => { setViewAs(getViewAs()); }, []);

  const salirDeVerComo = useCallback(() => {
    stopViewAs();
    window.location.assign('/Maestros/usuarios');
  }, []);

  // Comunicados recibidos (ademas del correo): el contador se refresca cada
  // minuto y al volver a la pestana.
  const refrescarMensajesNoLeidos = useCallback(async () => {
    try {
      setMensajesNoLeidos(await contarMensajesNoLeidos());
    } catch {
      // sin sesion o sin conexion: se deja el ultimo valor
    }
  }, []);

  useEffect(() => {
    if (!user?.username) return undefined;
    refrescarMensajesNoLeidos();
    const intervalo = setInterval(refrescarMensajesNoLeidos, 60000);
    window.addEventListener('focus', refrescarMensajesNoLeidos);
    return () => {
      clearInterval(intervalo);
      window.removeEventListener('focus', refrescarMensajesNoLeidos);
    };
  }, [user?.username, refrescarMensajesNoLeidos]);

  const isSuperAdmin = useMemo(() => user?.id_rol === SUPER_ADMIN_ROLE, [user?.id_rol]);

  const hasMenuAccess = useCallback((menuName) => {
    // Formatos es nueva: se muestra tambien si el usuario ya tiene alguna de sus pantallas (p. ej.
    // Cartas antinarcoticos, que antes estaba en Seguridad) aunque su menu no tenga la seccion.
    if (menuName === 'formatos' && (menuCompleto.formatos || []).some(([, label]) => configSubMenu.includes(label))) return true;
    return configMenu.includes(menuName) || isSuperAdmin;
  }, [configMenu, configSubMenu, isSuperAdmin]);

  const loadUserConfig = useCallback(async (usuario) => {
    setIsLoadingConfig(true);
    try {
      const res = await encontrarModulo(usuario.username);
      
      // Validar respuesta
      if (!res?.[0]?.detalles) {
        throw new Error('Configuración no encontrada');
      }
      
      const detalles = JSON.parse(res[0].detalles);
      setConfigMenu(detalles.menu || []);
      // «Proforma» se renombro a «Gestion Documental»: los permisos guardados con el nombre viejo siguen valiendo.
      setConfigSubMenu((detalles.submenu || []).map((x) => (x === 'Proforma' ? 'Gestion Documental' : x)));
    } catch (error) {
      console.error('Error al cargar configuración:', error);
      
      // Fallback para super admin
      if (isSuperAdmin) {
        setConfigMenu(DEFAULT_MENU_KEYS);
        setConfigSubMenu([]);
      }
    } finally {
      setIsLoadingConfig(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    const token = getToken();
    const usuario = user || getStoredUser();

    if (!usuario || !token) {
      setIsLoadingConfig(false);
      return;
    }

    if (usuario && !user) {
      setUser(usuario);
    }

    loadUserConfig(usuario);
    setAlmacenByUser(getStoredWarehouses());
  }, [user, setUser, setAlmacenByUser, loadUserConfig]);

  const handleProfile = useCallback(() => setOpenProfile(prev => !prev), []);

  const goHome = useCallback(() => {
    if (router.pathname !== "/") {
      router.push("/");
    }
    initialMenu.handleInicio();
  }, [router, initialMenu]);

  const onSeguridad = useCallback((ruta) => {
    router.push(`/Seguridad${ruta}`);
  }, [router]);

  const cerrarSesion = useCallback(() => {
    clearSession();
    router.push('/login');
  }, [router]);

  const menuConfigs = useMemo(() => ({
    maestros: {
      title: "Maestros",
      items: [...menuCompleto.maestros, ['configuracion', 'Configuracion']],
      onItemClick: (item) => {
        if (item[1] === 'Configuracion') {
          setOpenConfig(true);
        } else {
          router.push(`/Maestros/${item[0]}`);
        }
      }
    },
    transporte: {
      title: "Transporte",
      items: menuCompleto.transporte,
      onItemClick: (item) => router.push(`/Transporte${item[0]}`)
    },
    seguridad: {
      title: "Seguridad",
      items: menuCompleto.seguridad,
      onItemClick: (item) => onSeguridad(item[0])
    },
    costos: {
      title: "Costos logísticos",
      items: menuCompleto.costos,
      onItemClick: (item) => router.push(`/Costos/${item[0]}`)
    },
    almacen: {
      title: "Almacen",
      items: menuCompleto.almacen,
      onItemClick: (item) => router.push(`/Almacen/${item[0]}`)
    },
    formatos: {
      title: "Formatos",
      items: menuCompleto.formatos,
      onItemClick: (item) => router.push(`/Formatos/${item[0]}`)
    },
    informes: {
      title: "Informes",
      items: menuCompleto.informes,
      onItemClick: (item) => router.push(`/Informes/${item[0]}`)
    }
  }), [onSeguridad, router]);

  const renderMenu = (menuKey) => {
    const config = menuConfigs[menuKey];
    if (!config || !hasMenuAccess(menuKey)) return null;

    return (
      <MenuDropdown
        title={config.title}
        items={config.items}
        onItemClick={config.onItemClick}
        isVisible={true}
        userRole={user?.id_rol}
        configSubMenu={configSubMenu}
        menuKey={menuKey}
        filtroMovil={menuMovil.movil ? menuMovil.items : null}
      />
    );
  };

  if (isLoadingConfig) {
    return (
      <div className="sticky-top shadow-sm" style={{ zIndex: 1050 }}>
        <Navbar bg="dark" variant="dark" expand="lg" className="py-2 w-100">
          <Container fluid="xl" className="px-2 px-sm-3">
            <Navbar.Brand className="me-2 text-truncate" style={{ maxWidth: 'calc(100vw - 56px)', minWidth: 0 }}>
              <b>Cargando...</b>
            </Navbar.Brand>
          </Container>
        </Navbar>
      </div>
    );
  }

  return (
    <div className="sticky-top shadow-sm" style={{ zIndex: 1050 }}>
      <VerComoModal show={openVerComo} onHide={() => setOpenVerComo(false)} />
      {viewAs && (
        <div className="bg-warning text-dark small py-1 px-3 d-flex flex-wrap align-items-center justify-content-center gap-2">
          <span>
            Estás viendo la aplicación como <strong>{viewAs.nombre}</strong> ({viewAs.rol}). Solo cambia lo que se muestra: las acciones se siguen haciendo con tu usuario.
          </span>
          <Button size="sm" variant="dark" className="py-0" onClick={salirDeVerComo}>Salir de esta vista</Button>
        </div>
      )}
      <Navbar bg="dark" variant="dark" expand="lg" className="py-2 w-100">
        <Container fluid="xl" className="px-2 px-sm-3">
          <Navbar.Brand
            onClick={goHome}
            className="me-2 text-truncate"
            style={{ cursor: 'pointer', maxWidth: 'calc(100vw - 72px)', minWidth: 0 }}
          >
            <b>{nombreApp || "LogiCrack App"}</b>
          </Navbar.Brand>

          <Navbar.Toggle aria-controls="navbar-nav" className="ms-auto flex-shrink-0" />
          <Navbar.Collapse id="navbar-nav" className="pt-3 pt-lg-0">
            <Nav className="me-auto align-items-lg-center gap-lg-1 flex-lg-row">
              {renderMenu('maestros')}
              {renderMenu('transporte')}
              {renderMenu('seguridad')}
              {renderMenu('costos')}
              {renderMenu('almacen')}
              {renderMenu('informes')}
              {renderMenu('formatos')}
              {/* PQRS: para todos los usuarios (no depende de permisos de menu). */}
              <Button variant="dark" className="text-start d-inline-flex align-items-center gap-1" onClick={() => router.push('/PQR')}
                title={novedadesPqrs ? `${novedadesPqrs} PQRS con novedades sin ver` : 'Peticiones, quejas, reclamos y sugerencias'}>
                PQRS
                {novedadesPqrs > 0 && <span className="badge bg-danger" style={{ fontSize: '.65rem', borderRadius: '.6rem' }}>{novedadesPqrs}</span>}
              </Button>
            </Nav>

            <div className="d-flex flex-column flex-lg-row align-items-stretch align-items-lg-center justify-content-lg-end gap-2 w-100 w-lg-auto mt-3 mt-lg-0 ms-lg-auto">
              {asistenteVisible && (
              <Button
                variant="link"
                size="sm"
                onClick={() => setOpenAsistente(true)}
                className="w-auto d-inline-flex align-items-center justify-content-center gap-2 px-2 py-1 text-white text-decoration-none border-0 shadow-none"
                title="Asistente IA"
                aria-label="Abrir asistente de IA"
              >
                <FaRobot />
              </Button>
              )}
              {isSuperAdmin && !viewAs && (
              <Button
                variant="link"
                size="sm"
                onClick={() => setOpenVerComo(true)}
                className="w-auto d-inline-flex align-items-center justify-content-center gap-2 px-2 py-1 text-white text-decoration-none border-0 shadow-none"
                title="Ver como otro usuario"
                aria-label="Ver la aplicación como otro usuario"
              >
                <FaUserSecret />
              </Button>
              )}
              <Button
                variant="link"
                size="sm"
                onClick={handleProfile}
                className="w-auto d-inline-flex align-items-center justify-content-center gap-2 px-2 py-1 text-lg-nowrap text-white text-decoration-none border-0 shadow-none"
              >
                <FaUserCircle />
                {user?.nombre} {user?.apellido}
              </Button>
              <ContadorCola />
              <Button
                variant="link"
                size="sm"
                onClick={() => setOpenMensajes(true)}
                className="position-relative w-auto d-inline-flex align-items-center justify-content-center px-2 py-1 text-white text-decoration-none border-0 shadow-none"
                title={mensajesNoLeidos > 0 ? `${mensajesNoLeidos} mensaje(s) sin leer` : 'Mis mensajes'}
                aria-label="Mis mensajes"
              >
                <FaEnvelope />
                {mensajesNoLeidos > 0 && (
                  <span
                    className="position-absolute badge rounded-pill bg-danger"
                    style={{ top: -2, right: -4, fontSize: '0.65rem' }}
                  >
                    {mensajesNoLeidos > 99 ? '99+' : mensajesNoLeidos}
                  </span>
                )}
              </Button>
              <Button
                variant="link"
                size="sm"
                onClick={cerrarSesion}
                className="w-auto d-inline-flex align-items-center justify-content-center px-2 py-1 text-white text-decoration-none border-0 shadow-none"
                title="Cerrar sesion"
                aria-label="Cerrar sesion"
              >
                <FaSignOutAlt />
              </Button>
            </div>
          </Navbar.Collapse>
        </Container>
      </Navbar>

      {openProfile && (
        <EditarPerfilModal
          open={openProfile}
          onClose={setOpenProfile}
          setAlert={setAlert}
          user={user}
          onUserUpdated={setUser}
        />
      )}
      {openConfig && <Configuracion setOpen={setOpenConfig} />}
      {asistenteVisible && <AsistenteIA show={openAsistente} onClose={() => setOpenAsistente(false)} />}
      <MensajesModal
        show={openMensajes}
        onClose={() => { setOpenMensajes(false); refrescarMensajesNoLeidos(); }}
        onCambioNoLeidos={refrescarMensajesNoLeidos}
      />
    </div>
  );
};

export default Header;
