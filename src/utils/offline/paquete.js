import axios from 'axios';
import endPoints from '@services/api';
import { getToken } from '@utils/session';
import { idbGuardar, idbLeer } from './db';
import { listarCola } from './cola';

// Paquete offline: embarques y contenedores (con sus lineas del Listado) de 2 semanas atras, la
// semana actual y 2 semanas adelante, mas productos, productores, motivos de rechazo e insumos. Se
// descarga en cualquier equipo con sesion (al entrar, al volver la conexion y cada 30 minutos) para
// poder hacer Llenado, Inspeccion, Transbordar y ver el Dashboard sin internet.
export const SEMANAS_PAQUETE = 2;
export const EVENTO_PAQUETE = 'banarica:paquete-offline';
const CLAVE = 'paquete';

// Vista movil: pantalla angosta o app instalada (PWA).
export function esVistaMovil() {
  if (typeof window === 'undefined') return false;
  const angosta = window.matchMedia?.('(max-width: 767.98px)')?.matches;
  const instalada = window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator?.standalone === true;
  return Boolean(angosta || instalada);
}

export const leerPaquete = () => idbLeer('paquete', CLAVE);

let descargando = null;
export function descargarPaquete() {
  if (descargando) return descargando;
  descargando = (async () => {
    // Se descarga en cualquier equipo (celular, tablet o computador) que inicie sesion.
    const token = getToken();
    if (!token || (typeof navigator !== 'undefined' && navigator.onLine === false)) return null;
    // Se manda la version que ya hay en el equipo: si no cambio nada, el servidor no reenvia todo.
    const anterior = await idbLeer('paquete', CLAVE);
    const url = endPoints.llenadoPuerto.catalogos(SEMANAS_PAQUETE)
      + (anterior?.version ? `&version=${encodeURIComponent(anterior.version)}` : '');
    const res = await axios.get(url, {
      headers: { Authorization: `Bearer ${token}` },
      timeout: 90000,
    });
    const paquete = res.data?.sinCambios && anterior
      ? { ...anterior, descargado: new Date().toISOString() }
      : { ...res.data, descargado: new Date().toISOString() };
    await idbGuardar('paquete', CLAVE, paquete);
    window.dispatchEvent(new CustomEvent(EVENTO_PAQUETE, { detail: { descargado: paquete.descargado } }));
    // Pedir al navegador que no borre los datos offline si le falta espacio.
    navigator.storage?.persist?.().catch(() => {});
    return paquete;
  })().catch(() => null).finally(() => { descargando = null; });
  return descargando;
}

// ---- Consultas sobre el paquete (para las pantallas cuando no hay internet) ----
const norm = (v) => String(v || '').trim().toUpperCase();

// Filas con la forma que usan las pantallas (como las del Listado de la API).
export function filasContenedor(paquete, item) {
  const embarque = (paquete?.embarques || []).find((e) => e.id === item.id_embarque);
  const seriales = item.seriales || [];
  return (item.lineas || []).map((l) => ({
    ...l,
    habilitado: true,
    serial_de_articulos: seriales,
    Contenedor: { id: item.id_contenedor, contenedor: item.contenedor, habilitado: true },
    Embarque: embarque ? {
      id: embarque.id, bl: embarque.bl, booking: embarque.booking,
      semana: { consecutivo: embarque.semana },
      Buque: { buque: embarque.buque }, Destino: { destino: embarque.destino }, cliente: { cod: embarque.consignee },
    } : null,
  }));
}

// Inspecciones de vacio guardadas sin internet y aun no enviadas: sus contenedores todavia no
// existen en el sistema, pero ya se pueden ver en el Dashboard y elegir en Inspeccion lleno.
export async function contenedoresPendientes() {
  const cola = await listarCola();
  return cola
    .filter((i) => i.tipo === 'inspeccionVacio' && i.estado !== 'enviada')
    .map((i) => ({
      id: `pendiente-${i.id}`,
      fecha: i.payload?.fecha,
      habilitado: true,
      pendiente: true,
      estadoCola: i.estado,
      Contenedor: { id: null, contenedor: norm(i.payload?.contenedor), habilitado: true, pendiente: true },
      serial_de_articulos: (i.payload?.seriales || []).map((serial) => ({ serial, cons_producto: null })),
    }));
}

export async function buscarContenedoresPaquete(texto, { exacto = false } = {}) {
  const paquete = await leerPaquete();
  const q = norm(texto);
  if (!q) return [];
  const coincide = (codigo) => (exacto ? codigo === q : codigo.includes(q));
  const lista = (paquete?.contenedores || []).filter((c) => coincide(c.contenedor));
  const pendientes = (await contenedoresPendientes()).filter((f) => coincide(f.Contenedor.contenedor));
  return [...pendientes, ...lista.flatMap((c) => filasContenedor(paquete, c))];
}

// Dashboard sin internet: lineas del paquete en el rango de fechas, mas las inspecciones pendientes.
export async function listadoOffline({ fecha_inicial, fecha_final } = {}) {
  const paquete = await leerPaquete();
  const enRango = (f) => {
    const d = String(f || '').slice(0, 10);
    return (!fecha_inicial || d >= fecha_inicial) && (!fecha_final || d <= fecha_final);
  };
  const filas = (paquete?.contenedores || []).flatMap((c) => filasContenedor(paquete, c)).filter((f) => enRango(f.fecha));
  const pendientes = (await contenedoresPendientes()).filter((f) => enRango(f.fecha));
  const todas = [...pendientes, ...filas.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))];
  return {
    data: todas,
    total: todas.length,
    unicos: new Set(todas.map((f) => f.Contenedor?.contenedor)).size,
    descargado: paquete?.descargado || null,
  };
}

export async function embarquesPaquete(semana) {
  const paquete = await leerPaquete();
  return (paquete?.embarques || [])
    .filter((e) => !semana || e.semana === semana)
    .map((e) => ({
      id: e.id, bl: e.bl, booking: e.booking,
      cliente: { cod: e.consignee }, Buque: { buque: e.buque }, Destino: { destino: e.destino },
      semana: { consecutivo: e.semana },
    }));
}
