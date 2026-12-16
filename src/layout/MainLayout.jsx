import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from 'next/router';
import { useAuth } from '@hooks/useAuth';
import {
  clearSession,
  getLastActivityAt,
  getToken,
  persistToken,
  setLastActivityAt,
  setSessionNotice,
} from 'utils/session';

const SESSION_TIMEOUT_MS = 30 * 60 * 1000;
const WARNING_WINDOW_MS = 2 * 60 * 1000;
const PUBLIC_ROUTES = new Set(['/login', '/recovery']);
const ACTIVITY_THROTTLE_MS = 1000;

export default function MainLayout({ children }) {
  const router = useRouter();
  const { setUser, setAlmacenByUser } = useAuth();
  const warningTimeoutRef = useRef(null);
  const logoutTimeoutRef = useRef(null);
  const countdownIntervalRef = useRef(null);
  const logoutDeadlineRef = useRef(null);
  const lastHandledActivityRef = useRef(0);
  const scheduleRef = useRef(null);
  const cookieRenovadaRef = useRef(0);
  const basisRef = useRef(0);
  const [showInactivityWarning, setShowInactivityWarning] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(WARNING_WINDOW_MS / 1000);
  // Antes {children} se renderizaba siempre, incluso sin sesion: la pagina
  // protegida alcanzaba a montarse y disparar sus propios fetch (que fallaban
  // con 401 y mostraban toasts de error tipo "Error al listar almacenes")
  // antes de que el useEffect de abajo redirigiera a /login. Con esto no se
  // renderiza el contenido protegido hasta confirmar que hay sesion.
  const [sessionChecked, setSessionChecked] = useState(false);
  const [hasSession, setHasSession] = useState(false);

  const isPublicRoute = PUBLIC_ROUTES.has(router.pathname);

  const clearInactivityTimers = useCallback(() => {
    if (warningTimeoutRef.current) {
      clearTimeout(warningTimeoutRef.current);
      warningTimeoutRef.current = null;
    }

    if (logoutTimeoutRef.current) {
      clearTimeout(logoutTimeoutRef.current);
      logoutTimeoutRef.current = null;
    }

    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
  }, []);

  const formatRemainingTime = useCallback((seconds) => {
    const minutes = Math.floor(seconds / 60);
    const remaining = Math.max(seconds % 60, 0);
    return `${minutes}:${remaining.toString().padStart(2, '0')}`;
  }, []);

  const redirectToLogin = useCallback((message) => {
    clearInactivityTimers();
    setShowInactivityWarning(false);
    setRemainingSeconds(WARNING_WINDOW_MS / 1000);
    clearSession();
    setUser(null);
    setAlmacenByUser([]);

    if (message) {
      setSessionNotice(message);
    }

    if (router.pathname !== '/login') {
      router.replace('/login');
    }
  }, [clearInactivityTimers, router, setAlmacenByUser, setUser]);

  const startWarningCountdown = useCallback(() => {
    // Otra pestana pudo tener actividad mas reciente: se reprograma en vez de avisar.
    const stored = getLastActivityAt();
    if (stored && stored > basisRef.current && scheduleRef.current) {
      scheduleRef.current(stored);
      return;
    }
    setShowInactivityWarning(true);

    const updateCountdown = () => {
      const remainingMs = Math.max((logoutDeadlineRef.current || Date.now()) - Date.now(), 0);
      setRemainingSeconds(Math.ceil(remainingMs / 1000));
    };

    updateCountdown();

    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
    }

    countdownIntervalRef.current = setInterval(updateCountdown, 1000);
  }, []);

  const scheduleInactivityTimers = useCallback((lastActivityAt) => {
    const token = getToken();

    if (!token) {
      redirectToLogin('Tu sesion ha finalizado. Inicia sesion nuevamente para continuar.');
      return;
    }

    const now = Date.now();
    const safeLastActivityAt = Number.isFinite(lastActivityAt) && lastActivityAt > 0
      ? lastActivityAt
      : now;
    const logoutDeadline = safeLastActivityAt + SESSION_TIMEOUT_MS;
    const remainingMs = logoutDeadline - now;

    clearInactivityTimers();

    if (remainingMs <= 0) {
      redirectToLogin('La sesion se cerro por 30 minutos de inactividad. Inicia sesion nuevamente para continuar.');
      return;
    }

    // No se retrocede la ultima actividad guardada (otra pestana pudo registrar una mas reciente).
    const stored = getLastActivityAt();
    if (!stored || safeLastActivityAt > stored) setLastActivityAt(safeLastActivityAt);
    basisRef.current = safeLastActivityAt;
    logoutDeadlineRef.current = logoutDeadline;
    setRemainingSeconds(Math.ceil(Math.min(remainingMs, WARNING_WINDOW_MS) / 1000));

    if (remainingMs <= WARNING_WINDOW_MS) {
      startWarningCountdown();
    } else {
      setShowInactivityWarning(false);
      warningTimeoutRef.current = setTimeout(
        startWarningCountdown,
        remainingMs - WARNING_WINDOW_MS,
      );
    }

    logoutTimeoutRef.current = setTimeout(() => {
      // Antes de cerrar se revisa la actividad de todas las pestanas.
      const ultima = getLastActivityAt();
      if (ultima && ultima > safeLastActivityAt && scheduleRef.current) {
        scheduleRef.current(ultima);
        return;
      }
      redirectToLogin('La sesion se cerro por 30 minutos de inactividad. Inicia sesion nuevamente para continuar.');
    }, remainingMs);
  }, [clearInactivityTimers, redirectToLogin, startWarningCountdown]);
  scheduleRef.current = scheduleInactivityTimers;

  useEffect(() => {
    if (isPublicRoute) {
      clearInactivityTimers();
      setShowInactivityWarning(false);
      setSessionChecked(true);
      setHasSession(false);
      return undefined;
    }

    const token = getToken();

    if (!token) {
      setSessionChecked(true);
      setHasSession(false);
      router.replace('/login');
      return undefined;
    }

    setSessionChecked(true);
    setHasSession(true);

    const initializeLastActivity = getLastActivityAt() || Date.now();
    scheduleInactivityTimers(initializeLastActivity);

    const handleActivity = () => {
      if (document.hidden) {
        return;
      }

      const now = Date.now();
      if (now - lastHandledActivityRef.current < ACTIVITY_THROTTLE_MS) {
        return;
      }

      lastHandledActivityRef.current = now;
      // La cookie del token dura 30 min y antes solo se renovaba con respuestas de la API: si el
      // usuario trabajaba sin guardar (formularios, tablas), vencia y la sesion se cerraba.
      if (now - cookieRenovadaRef.current > 60 * 1000) {
        const token = getToken();
        if (token) persistToken(token);
        cookieRenovadaRef.current = now;
      }
      scheduleInactivityTimers(now);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        return;
      }

      const storedLastActivity = getLastActivityAt() || Date.now();
      scheduleInactivityTimers(storedLastActivity);
    };

    // Captura: el scroll dentro de tablas y ventanas no sube hasta window.
    const events = ['click', 'keydown', 'mousemove', 'scroll', 'touchstart', 'pointerdown', 'wheel', 'input', 'change'];

    events.forEach((eventName) => {
      window.addEventListener(eventName, handleActivity, { passive: true, capture: true });
    });

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      events.forEach((eventName) => {
        window.removeEventListener(eventName, handleActivity, { capture: true });
      });
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [clearInactivityTimers, isPublicRoute, router, scheduleInactivityTimers]);

  useEffect(() => (
    () => {
      clearInactivityTimers();
    }
  ), [clearInactivityTimers]);

  return (
    <>
      {showInactivityWarning && !isPublicRoute && (
        <div className="position-fixed top-0 start-50 translate-middle-x mt-3 px-3" style={{ zIndex: 1080 }}>
          <div className="alert alert-warning shadow-sm border-0 d-flex flex-column flex-md-row align-items-md-center gap-2 mb-0">
            <div>
              <strong>Tu sesion se cerrara en {formatRemainingTime(remainingSeconds)}</strong>
              <div className="small">
                Haz clic en &quot;Seguir activo&quot; o realiza una accion en la app para continuar.
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-dark ms-md-3"
              onClick={() => scheduleInactivityTimers(Date.now())}
            >
              Seguir activo
            </button>
          </div>
        </div>
      )}

      {/* En rutas protegidas, no renderizar la pagina hasta confirmar que hay
          sesion: si no, el contenido llega a montarse y disparar sus propios
          fetch (que fallan con 401) antes de que la redireccion a /login
          surta efecto. */}
      {(isPublicRoute || (sessionChecked && hasSession)) && children}
    </>
  );
}
