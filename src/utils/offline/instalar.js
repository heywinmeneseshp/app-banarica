import axios from 'axios';
import { esLectura, guardarLectura, leerLectura, limpiarLecturasViejas } from './lecturas';
import { enviarCola, hayConexion, limpiarEnviadasViejas } from './cola';
import { descargarPaquete } from './paquete';

// Activa el modo offline de la app (una sola vez, en el navegador):
//  - Guarda las respuestas de las consultas y las devuelve si no hay conexion.
//  - Envia la cola offline al volver la conexion y cada minuto.
export const EVENTO_LECTURA_OFFLINE = 'banarica:lectura-offline';
let instalado = false;

const esErrorRed = (error) => Boolean(error) && !error.response && !axios.isCancel?.(error);

export function instalarOffline() {
  if (instalado || typeof window === 'undefined') return;
  instalado = true;

  axios.interceptors.response.use(
    (response) => {
      if (esLectura(response.config)) guardarLectura(response.config, response).catch(() => {});
      return response;
    },
    async (error) => {
      const config = error?.config;
      if (config && esErrorRed(error) && esLectura(config)) {
        const guardada = await leerLectura(config);
        if (guardada) {
          window.dispatchEvent(new CustomEvent(EVENTO_LECTURA_OFFLINE, { detail: { fecha: guardada.fecha, url: config.url } }));
          return {
            data: guardada.data,
            status: guardada.status || 200,
            statusText: 'OK (sin conexion)',
            headers: { 'x-offline-cache': guardada.fecha },
            config,
            request: null,
            offline: true,
          };
        }
      }
      return Promise.reject(error);
    },
  );

  const intentar = () => { if (hayConexion()) enviarCola().catch(() => {}); };
  window.addEventListener('online', intentar);
  setInterval(intentar, 60 * 1000);
  setTimeout(intentar, 5000);

  // Paquete offline del movil (embarques y contenedores de las ultimas 2 semanas).
  const paquete = () => { if (hayConexion()) descargarPaquete().catch(() => {}); };
  window.addEventListener('online', paquete);
  setInterval(paquete, 30 * 60 * 1000);
  setTimeout(paquete, 8000);
  limpiarLecturasViejas().catch(() => {});
  limpiarEnviadasViejas().catch(() => {});
}
