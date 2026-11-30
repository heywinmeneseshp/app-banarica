import { idbGuardar, idbLeer, idbTodos, idbBorrar } from './db';

// Consultas sin internet: cada respuesta de una CONSULTA a la API se guarda en el navegador y, si
// luego no hay conexion, se devuelve la ultima guardada. Las operaciones que escriben (crear,
// actualizar, borrar...) NO se guardan aqui: sin conexion fallan como siempre, salvo en los
// modulos con cola offline (ver cola.js).

// POST que en realidad son consultas (paginar, filtrar, listar...).
const POST_DE_LECTURA = /(paginar|pagination|filter|filtrar|filtrado|listar|lista\b|encontrar|find|contar|buscar|consultar|verificar|export|preview|cobertura|comparativa|historial)/i;
// GET que escriben (no se deben responder desde lo guardado).
const GET_DE_ESCRITURA = /(duplicar|eliminar|delete|sincronizar|ejecutar)/i;
const MAX_DIAS = 30;

export function esLectura(config = {}) {
  const metodo = String(config.method || 'get').toLowerCase();
  const url = String(config.url || '');
  if (metodo === 'get') return !GET_DE_ESCRITURA.test(url);
  if (metodo === 'post') return POST_DE_LECTURA.test(url.split('?')[0]) && !/(crear|create|cargar|subir|usar|aprobar|rechazar)/i.test(url.split('?')[0]);
  return false;
}

const serializar = (v) => {
  if (v === undefined || v === null || v === '') return '';
  if (typeof v === 'string') return v;
  try { return JSON.stringify(v); } catch { return ''; }
};

export function claveLectura(config = {}) {
  const usuario = (() => {
    try { return JSON.parse(localStorage.getItem('usuario') || '{}')?.username || ''; } catch { return ''; }
  })();
  return [
    usuario,
    String(config.method || 'get').toUpperCase(),
    String(config.url || ''),
    serializar(config.params),
    serializar(config.data),
  ].join('|');
}

export async function guardarLectura(config, response) {
  // Archivos (blob/arraybuffer) no se guardan: pesan mucho y no sirven para consultar.
  if (config?.responseType && config.responseType !== 'json') return;
  await idbGuardar('lecturas', claveLectura(config), {
    data: response.data,
    status: response.status,
    fecha: new Date().toISOString(),
  });
}

export async function leerLectura(config) {
  const guardada = await idbLeer('lecturas', claveLectura(config));
  if (!guardada) return null;
  const dias = (Date.now() - new Date(guardada.fecha).getTime()) / 86400000;
  if (dias > MAX_DIAS) return null;
  return guardada;
}

// Limpieza: borra lo guardado hace mas de MAX_DIAS.
export async function limpiarLecturasViejas() {
  const todas = await idbTodos('lecturas');
  const limite = Date.now() - MAX_DIAS * 86400000;
  await Promise.all(todas
    .filter(({ valor }) => !valor?.fecha || new Date(valor.fecha).getTime() < limite)
    .map(({ clave }) => idbBorrar('lecturas', clave)));
}
