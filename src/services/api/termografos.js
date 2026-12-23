import axios from 'axios';
import endPoints from './index';
import { getToken } from 'utils/session';

const auth = () => ({ headers: { accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` } });
const msg = (e, f) => e?.response?.data?.message || e?.message || f;
const pedir = async (fn, f) => {
  try { return (await fn()).data; } catch (e) { throw new Error(msg(e, f)); }
};
const U = () => endPoints.termografos;

// Tipos de termografo: { tipos: [{ id, nombre, activo, seriales }], sinTipo }.
export const listarTiposTermografo = () => pedir(() => axios.get(`${U()}/tipos`, auth()), 'No fue posible cargar los tipos de termógrafo');
export const guardarTipoTermografo = (tipo) => pedir(() => axios.post(`${U()}/tipos`, tipo, auth()), 'No fue posible guardar el tipo');
// Termografos disponibles con su tipo actual: [{ id, serial, almacen, tipoId, tipo }].
export const disponiblesTermografo = () => pedir(() => axios.get(`${U()}/disponibles`, auth()), 'No fue posible cargar los termógrafos disponibles');
export const asignarTipoSeriales = (seriales, tipoId) => pedir(() => axios.post(`${U()}/seriales`, { seriales, tipoId }, auth()), 'No fue posible asignar el tipo');
// { consecutivoCombo: 'USB, Radio Frecuencia' } para la tabla de Combos.
export const tiposTermografoPorCombo = () => pedir(() => axios.get(`${U()}/combos`, auth()), 'No fue posible cargar los termógrafos de los combos');
export const tiposTermografoDeCombo = (consecutivo) => pedir(() => axios.get(`${U()}/combo/${encodeURIComponent(consecutivo)}`, auth()), 'No fue posible cargar los termógrafos del combo');
export const guardarTiposTermografoDeCombo = (consecutivo, tipoIds) => pedir(() => axios.put(`${U()}/combo/${encodeURIComponent(consecutivo)}`, { tipoIds }, auth()), 'No fue posible guardar los termógrafos del combo');
// Articulos que son termografos: { articulos: [consecutivos], productos: [{ consecutivo, name }] con serial }.
export const articulosTermografo = () => pedir(() => axios.get(`${U()}/articulos`, auth()), 'No fue posible cargar los artículos de termógrafo');
export const guardarArticulosTermografo = (productos) => pedir(() => axios.put(`${U()}/articulos`, { productos }, auth()), 'No fue posible guardar los artículos de termógrafo');
export const usuariosAlertaTermografo = () => pedir(() => axios.get(`${U()}/alerta`, auth()), 'No fue posible cargar los usuarios de la alerta');
export const guardarUsuariosAlertaTermografo = (usuarios) => pedir(() => axios.put(`${U()}/alerta`, { usuarios }, auth()), 'No fue posible guardar los usuarios de la alerta');
