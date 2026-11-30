// Base de datos del navegador (IndexedDB) para trabajar sin internet.
//   lecturas: ultima respuesta de cada consulta a la API (para mostrar datos sin conexion)
//   cola:     operaciones guardadas sin conexion, pendientes de enviar
//   archivos: fotos de las operaciones en cola (Blob)
//   paquete:  embarques y contenedores de las ultimas 2 semanas (para trabajar sin internet)
//   sesion:   verificador local de la contrasena (login sin internet)
const NOMBRE = 'banarica-offline';
const VERSION = 2;
const ALMACENES = ['lecturas', 'cola', 'archivos', 'paquete', 'sesion'];

let conexion = null;

const disponible = () => typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';

function abrir() {
  if (!disponible()) return Promise.reject(new Error('IndexedDB no disponible'));
  if (conexion) return conexion;
  conexion = new Promise((resolve, reject) => {
    const req = window.indexedDB.open(NOMBRE, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      ALMACENES.forEach((n) => {
        if (!db.objectStoreNames.contains(n)) db.createObjectStore(n);
      });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { conexion = null; reject(req.error); };
  });
  return conexion;
}

function operar(almacen, modo, accion) {
  return abrir().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(almacen, modo);
    const store = tx.objectStore(almacen);
    const req = accion(store);
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

export const idbLeer = (almacen, clave) => operar(almacen, 'readonly', (s) => s.get(clave)).catch(() => undefined);
export const idbGuardar = (almacen, clave, valor) => operar(almacen, 'readwrite', (s) => s.put(valor, clave)).catch(() => undefined);
export const idbBorrar = (almacen, clave) => operar(almacen, 'readwrite', (s) => s.delete(clave)).catch(() => undefined);
export const idbTodos = (almacen) => abrir().then((db) => new Promise((resolve, reject) => {
  const tx = db.transaction(almacen, 'readonly');
  const store = tx.objectStore(almacen);
  const valores = [];
  const req = store.openCursor();
  req.onsuccess = () => {
    const cursor = req.result;
    if (cursor) {
      valores.push({ clave: cursor.key, valor: cursor.value });
      cursor.continue();
    }
  };
  tx.oncomplete = () => resolve(valores);
  tx.onerror = () => reject(tx.error);
})).catch(() => []);
export const idbVaciar = (almacen) => operar(almacen, 'readwrite', (s) => s.clear()).catch(() => undefined);
