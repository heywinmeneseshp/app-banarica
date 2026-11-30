import axios from 'axios';
import endPoints from '@services/api';
import { getToken } from '@utils/session';
import { idbBorrar, idbGuardar, idbLeer, idbTodos } from './db';

// Cola offline: operaciones de Llenado, Inspeccion (lleno/vacio) y Transbordo guardadas sin
// internet. Se envian solas al volver la conexion (o con "Enviar ahora"). Cada una lleva una clave
// unica: si el envio se repite, el servidor no la registra dos veces (X-Idempotency-Key en
// inspecciones y transbordo; uuid en el llenado).
//
// estado: 'pendiente' | 'enviando' | 'error' (el servidor la rechazo: revisar) | 'enviada'
//         'parcial' (llenado registrado pero faltan las fotos)

const normC = (v) => String(v || '').trim().toUpperCase();
const oyentes = new Set();
export const suscribirCola = (fn) => { oyentes.add(fn); return () => oyentes.delete(fn); };
const avisar = async () => {
  const lista = await listarCola();
  oyentes.forEach((fn) => { try { fn(lista); } catch { /* nada */ } });
};

const nuevoId = () => (typeof crypto !== 'undefined' && crypto.randomUUID
  ? crypto.randomUUID()
  : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

export const hayConexion = () => typeof navigator === 'undefined' || navigator.onLine !== false;

// Error de red (sin respuesta del servidor): se puede guardar en la cola.
export const esErrorDeRed = (error) => Boolean(error) && !error.response && (
  error.code === 'ERR_NETWORK' || error.code === 'ECONNABORTED' || /network|timeout|failed to fetch/i.test(String(error.message || ''))
  || !hayConexion()
);

export async function listarCola() {
  const todos = await idbTodos('cola');
  return todos.map(({ valor }) => valor).sort((a, b) => String(a.creado).localeCompare(String(b.creado)));
}

// Guarda una operacion en la cola. archivos: [{ nombre, blob }] (fotos)
// id (opcional): la misma clave X-Idempotency-Key que se uso al intentar enviarla con internet, para
// que si el servidor alcanzo a registrarla, el reenvio desde la cola no la duplique.
export async function encolar({ tipo, descripcion, payload, archivos = [], id: idPropuesto }) {
  const id = idPropuesto || nuevoId();
  const claves = [];
  for (let i = 0; i < archivos.length; i += 1) {
    const clave = `${id}:${i}`;
    await idbGuardar('archivos', clave, { nombre: archivos[i].nombre || `foto_${i + 1}.jpg`, blob: archivos[i].blob });
    claves.push(clave);
  }
  const item = {
    id,
    tipo,
    descripcion,
    payload,
    archivos: claves,
    estado: 'pendiente',
    error: null,
    intentos: 0,
    creado: new Date().toISOString(),
  };
  await idbGuardar('cola', id, item);
  await avisar();
  return item;
}

export async function eliminarDeCola(id) {
  const item = await idbLeer('cola', id);
  for (const clave of item?.archivos || []) await idbBorrar('archivos', clave);
  await idbBorrar('cola', id);
  await avisar();
}

const actualizar = async (id, cambios) => {
  const item = await idbLeer('cola', id);
  if (!item) return null;
  const nuevo = { ...item, ...cambios, actualizado: new Date().toISOString() };
  await idbGuardar('cola', id, nuevo);
  return nuevo;
};

const config = (clave) => {
  const token = getToken();
  return {
    headers: {
      accept: 'application/json',
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(clave ? { 'X-Idempotency-Key': clave } : {}),
    },
    timeout: 60000,
  };
};

async function subirFotosLlenado(item, resultado) {
  if (!item.archivos?.length) return;
  const { meta = {} } = item.payload;
  if (!meta.carpetaID) throw Object.assign(new Error('La carpeta de evidencias no esta configurada.'), { definitivo: true });
  const fd = new FormData();
  fd.append('listado_id', String(resultado.id_listado));
  fd.append('semana', item.payload.datos.semana || '');
  fd.append('fecha', item.payload.datos.fecha || '');
  fd.append('item', item.payload.datos.contenedor || `listado-${resultado.id_listado}`);
  fd.append('finca_destino', meta.finca || '');
  fd.append('carpetaID', meta.carpetaID);
  for (const clave of item.archivos) {
    const archivo = await idbLeer('archivos', clave);
    if (archivo?.blob) fd.append('fotos', archivo.blob, archivo.nombre);
  }
  const token = getToken();
  await axios.post(endPoints.googleDrive.subirEvidencias, fd, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    timeout: 180000,
  });
}

// Como se envia cada tipo de operacion.
const MANEJADORES = {
  // Fotos de evidencia (Llenado, Contenedores, Programador, Transferencias) tomadas sin internet.
  fotos: async (item) => {
    const fd = new FormData();
    Object.entries(item.payload.campos || {}).forEach(([k, v]) => fd.append(k, v));
    for (const clave of item.archivos || []) {
      const archivo = await idbLeer('archivos', clave);
      if (archivo?.blob) fd.append('fotos', archivo.blob, archivo.nombre);
    }
    const token = getToken();
    const res = await axios.post(endPoints.googleDrive.subirEvidencias, fd, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      timeout: 180000,
    });
    return res.data;
  },
  // Llenado de contenedor: una sola llamada que hace todo en el servidor (idempotente por uuid).
  llenado: async (item) => {
    let resultado = item.resultado;
    if (!resultado) {
      const res = await axios.post(endPoints.llenadoPuerto.registrar, item.payload.datos, config());
      resultado = res.data;
      await actualizar(item.id, { resultado, estado: item.archivos?.length ? 'parcial' : 'enviando' });
    }
    await subirFotosLlenado(item, resultado);
    return resultado;
  },
  inspeccionLleno: async (item) => {
    const payload = { ...item.payload, formulario: { ...item.payload.formulario } };
    if (!payload.formulario.consecutivo && payload.formulario.contenedor) {
      const lista = await axios.post(endPoints.listado.paginar(1, 5), { contenedor: payload.formulario.contenedor, habilitado: true }, config());
      const fila = (lista.data?.data || []).find((f) => normC(f?.Contenedor?.contenedor) === normC(payload.formulario.contenedor));
      if (!fila?.Contenedor?.id) {
        throw new Error(`El contenedor ${payload.formulario.contenedor} aun no existe en el sistema (falta enviar su inspeccion de vacio).`);
      }
      payload.formulario.consecutivo = fila.Contenedor.id;
    }
    const res = await axios.post(endPoints.seguridad.inspeccionAntinarcoticos, payload, config(item.id));
    return res.data;
  },
  inspeccionVacio: async (item) => {
    const res = await axios.post(endPoints.seguridad.inspeccionVacio, item.payload, config(item.id));
    return res.data;
  },
  // Transbordo: si sin internet no se pudo leer el contenido del kit, se lee al enviar.
  transbordo: async (item) => {
    const transbordo = { ...item.payload };
    if (transbordo.resolverKit) {
      const kit = await axios.post(endPoints.seguridad.listarSeriales, { data: { bag_pack: transbordo.resolverKit, available: [true] } }, config());
      const seriales = Array.isArray(kit.data?.data) ? kit.data.data : (Array.isArray(kit.data) ? kit.data : []);
      if (!seriales.length) throw Object.assign(new Error(`El kit ${transbordo.resolverKit} no existe o ya fue usado.`), { definitivo: true });
      transbordo.seriales = seriales;
      delete transbordo.resolverKit;
    }
    const res = await axios.post(endPoints.Transbordo.create, transbordo, config(item.id));
    return res.data;
  },
};

let enCurso = null;

// Envia todo lo pendiente. Devuelve un resumen.
export function enviarCola() {
  if (enCurso) return enCurso;
  enCurso = (async () => {
    const resumen = { enviadas: 0, errores: 0, pendientes: 0, sesionVencida: false };
    if (!hayConexion()) return resumen;
    const lista = await listarCola();
    for (const item of lista.filter((i) => ['pendiente', 'enviando', 'parcial'].includes(i.estado))) {
      const manejador = MANEJADORES[item.tipo];
      if (!manejador) continue;
      await actualizar(item.id, { estado: item.estado === 'parcial' ? 'parcial' : 'enviando', intentos: (item.intentos || 0) + 1 });
      await avisar();
      try {
        const actual = await idbLeer('cola', item.id);
        const respuesta = await manejador(actual);
        for (const clave of item.archivos || []) await idbBorrar('archivos', clave);
        await actualizar(item.id, { estado: 'enviada', error: null, respuesta: respuesta ?? null, archivos: [], enviada: new Date().toISOString() });
        resumen.enviadas += 1;
      } catch (error) {
        const status = error?.response?.status;
        const mensaje = error?.response?.data?.message || error?.message || 'No se pudo enviar.';
        const actual = await idbLeer('cola', item.id);
        const volverA = actual?.resultado ? 'parcial' : 'pendiente';
        if (status === 401) {
          await actualizar(item.id, { estado: volverA, error: 'Sesion vencida: vuelve a iniciar sesion.' });
          resumen.sesionVencida = true;
          break;
        }
        if (error?.definitivo || (status >= 400 && status < 500 && ![408, 409, 429].includes(status))) {
          await actualizar(item.id, { estado: 'error', error: mensaje });
          resumen.errores += 1;
          continue;
        }
        await actualizar(item.id, { estado: volverA, error: mensaje });
        resumen.pendientes += 1;
        if (esErrorDeRed(error)) break;
      }
    }
    await avisar();
    return resumen;
  })().finally(() => { enCurso = null; });
  return enCurso;
}

// Corregir una operacion rechazada (desde el panel) y volver a enviarla.
export async function editarYReintentar(id, payload) {
  await actualizar(id, { payload, estado: 'pendiente', error: null });
  await avisar();
  return enviarCola();
}

// Reintentar una operacion con error (despues de revisar el motivo).
export async function reintentar(id) {
  await actualizar(id, { estado: 'pendiente', error: null });
  await avisar();
  return enviarCola();
}

// Antes de guardar una operacion sin internet: revisa que no choque con otra que ya este en la
// cola sin enviar (mismo serial/kit usado dos veces, o el mismo contenedor inspeccionado otra vez).
// Sin internet no se puede revisar contra el sistema; eso lo hace el servidor al recibirla.
export async function revisarConflictos({ tipo, contenedor, seriales = [] }) {
  const pendientes = (await listarCola()).filter((i) => i.estado !== 'enviada');
  const usados = new Map();
  pendientes.forEach((i) => {
    const p = i.payload || {};
    const lista = [
      ...(Array.isArray(p.seriales) ? p.seriales.map((x) => (typeof x === 'string' ? x : x?.serial)) : []),
      ...(Array.isArray(p.datos?.seriales) ? p.datos.seriales : []),
      p.formulario?.bolsa, p.resolverKit,
    ].map(normC).filter(Boolean);
    lista.forEach((x) => usados.set(x, i.descripcion));
  });
  const repetidos = seriales.map(normC).filter((x) => x && usados.has(x)).map((x) => `${x} (ya usado en: ${usados.get(x)})`);
  const cont = normC(contenedor);
  const mismoContenedor = cont ? pendientes.filter((i) => i.tipo === tipo && normC(
    i.payload?.contenedor || i.payload?.formulario?.contenedor || i.payload?.datos?.contenedor,
  ) === cont) : [];
  return { repetidos, mismoContenedor: mismoContenedor.length };
}

// Limpieza automatica: las operaciones ya enviadas se quitan a los pocos dias.
export async function limpiarEnviadasViejas(dias = 3) {
  const limite = Date.now() - dias * 86400000;
  const lista = await listarCola();
  const viejas = lista.filter((i) => i.estado === 'enviada' && new Date(i.enviada || i.actualizado || i.creado).getTime() < limite);
  for (const item of viejas) await idbBorrar('cola', item.id);
  if (viejas.length) await avisar();
}

// Espacio usado por los datos offline (navegador). null si no se puede saber.
export async function usoAlmacenamiento() {
  try {
    const { usage, quota } = await navigator.storage.estimate();
    return { usadoMB: Math.round(usage / 1048576), cuotaMB: Math.round(quota / 1048576), porcentaje: quota ? usage / quota : 0 };
  } catch {
    return null;
  }
}

// Quita de la lista las ya enviadas.
export async function limpiarEnviadas() {
  const lista = await listarCola();
  for (const item of lista.filter((i) => i.estado === 'enviada')) await idbBorrar('cola', item.id);
  await avisar();
}
