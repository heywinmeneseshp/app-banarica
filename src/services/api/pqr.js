import axios from 'axios';
import endPoints from './index';
import { getToken } from 'utils/session';

const auth = (json = true) => ({ headers: { accept: 'application/json', ...(json ? { 'Content-Type': 'application/json' } : {}), Authorization: `Bearer ${getToken()}` } });
const msg = (e, f) => e?.response?.data?.message || e?.message || f;
const formulario = (campos, archivos = []) => {
  const fd = new FormData();
  Object.entries(campos).forEach(([k, v]) => fd.append(k, v ?? ''));
  archivos.forEach((a) => fd.append('archivos', a));
  return fd;
};

// PQRS: { puedeResponder, filas }. todas=false trae solo las propias.
export const listarPqr = async ({ todas = true, estado = '', tipo = '' } = {}) => {
  try {
    const p = new URLSearchParams({ todas: todas ? '1' : '0', ...(estado ? { estado } : {}), ...(tipo ? { tipo } : {}) });
    return (await axios.get(`${endPoints.pqr}?${p}`, auth())).data;
  } catch (e) { throw new Error(msg(e, 'No fue posible cargar las PQRS')); }
};

export const verPqr = async (id) => {
  try { return (await axios.get(`${endPoints.pqr}/${id}`, auth())).data; } catch (e) { throw new Error(msg(e, 'No fue posible abrir la PQRS')); }
};

export const crearPqr = async ({ tipo, asunto, descripcion, copias = [] }, archivos = []) => {
  try { return (await axios.post(endPoints.pqr, formulario({ tipo, asunto, descripcion, copias: JSON.stringify(copias) }, archivos), auth(false))).data; } catch (e) { throw new Error(msg(e, 'No fue posible enviar la PQRS')); }
};

export const enviarMensajePqr = async (id, mensaje, archivos = []) => {
  try { return (await axios.post(`${endPoints.pqr}/${id}/mensajes`, formulario({ mensaje }, archivos), auth(false))).data; } catch (e) { throw new Error(msg(e, 'No fue posible enviar el mensaje')); }
};

export const listarUsuariosPqr = async () => {
  try { return (await axios.get(`${endPoints.pqr}/usuarios`, auth())).data; } catch (e) { throw new Error(msg(e, 'No fue posible cargar los usuarios')); }
};

export const cambiarCopiasPqr = async (id, usernames) => {
  try { return (await axios.put(`${endPoints.pqr}/${id}/copias`, { usernames }, auth())).data; } catch (e) { throw new Error(msg(e, 'No fue posible cambiar los usuarios en copia')); }
};

// Cantidad de PQRS con novedades sin ver (para el contador del menu).
export const novedadesPqr = async () => {
  try { return (await axios.get(`${endPoints.pqr}/novedades`, auth())).data?.total || 0; } catch { return 0; }
};

// Aviso para que el menu vuelva a contar las novedades (al abrir una PQRS o enviar algo).
export const EVENTO_NOVEDADES_PQR = 'pqrs-novedades';

export const cambiarEstadoPqr = async (id, estado) => {
  try { return (await axios.put(`${endPoints.pqr}/${id}`, { estado }, auth())).data; } catch (e) { throw new Error(msg(e, 'No fue posible cambiar el estado')); }
};

// Complementar el ultimo mensaje propio mientras se espera la respuesta.
export const complementarPqr = async (id, mensaje, archivos = []) => {
  try { return (await axios.post(`${endPoints.pqr}/${id}/complemento`, formulario({ mensaje }, archivos), auth(false))).data; } catch (e) { throw new Error(msg(e, 'No fue posible complementar el mensaje')); }
};
