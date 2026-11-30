import { idbBorrar, idbGuardar, idbLeer } from './db';

// Inicio de sesion sin internet.
//
// Al entrar CON internet se guarda en este equipo un verificador de la contrasena (PBKDF2-SHA256
// con sal aleatoria; nunca la contrasena), junto con el perfil y el token. Sin internet, el login
// compara contra ese verificador y abre una "sesion sin conexion" con el perfil guardado. Solo
// para el ultimo usuario que entro en este equipo y hasta DIAS_MAX despues de su ultimo login con
// internet. Al volver la conexion, si el token vencio, se pide entrar de nuevo (la cola offline no
// se pierde: esta en IndexedDB).
const CLAVE = 'acceso';
const DIAS_MAX = 7;
const ITERACIONES = 100000;
const K_OFFLINE = 'sesionOffline';

const aBase64 = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)));
const deBase64 = (texto) => Uint8Array.from(atob(texto), (c) => c.charCodeAt(0));
const normUsuario = (u) => String(u || '').trim().toLowerCase();

async function derivar(password, sal) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(password)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: ITERACIONES }, base, 256);
  return aBase64(bits);
}

const disponible = () => typeof window !== 'undefined' && Boolean(window.crypto?.subtle) && typeof window.indexedDB !== 'undefined';

// Despues de un login con internet exitoso.
export async function guardarAccesoOffline({ username, password, perfil, token }) {
  if (!disponible() || !username || !password) return;
  try {
    const sal = crypto.getRandomValues(new Uint8Array(16));
    const verificador = await derivar(password, sal);
    await idbGuardar('sesion', CLAVE, {
      username: normUsuario(username),
      sal: aBase64(sal),
      verificador,
      perfil,
      token,
      ultimoLogin: new Date().toISOString(),
    });
  } catch {
    // si el navegador no lo soporta, simplemente no habra login offline
  }
}

// Sin internet: devuelve { perfil, token } si usuario y contrasena coinciden con lo guardado.
export async function entrarSinConexion(username, password) {
  if (!disponible()) throw new Error('Este navegador no permite iniciar sesion sin internet.');
  const acceso = await idbLeer('sesion', CLAVE);
  if (!acceso || acceso.username !== normUsuario(username)) {
    throw new Error('Sin internet solo puede entrar el ultimo usuario que inicio sesion con conexion en este equipo.');
  }
  const dias = (Date.now() - new Date(acceso.ultimoLogin).getTime()) / 86400000;
  if (dias > DIAS_MAX) {
    throw new Error(`Hace mas de ${DIAS_MAX} dias que no entras con internet. Conectate para iniciar sesion.`);
  }
  const verificador = await derivar(password, deBase64(acceso.sal));
  if (verificador !== acceso.verificador) throw new Error('Usuario o contrasena incorrectos.');
  try { localStorage.setItem(K_OFFLINE, '1'); } catch { /* nada */ }
  return { perfil: acceso.perfil, token: acceso.token };
}

export const esSesionOffline = () => {
  try { return localStorage.getItem(K_OFFLINE) === '1'; } catch { return false; }
};
export const terminarSesionOffline = () => {
  try { localStorage.removeItem(K_OFFLINE); } catch { /* nada */ }
};

// Si el servidor rechaza al usuario (bloqueado o cambio la contrasena), se olvida el acceso offline.
export const olvidarAccesoOffline = () => idbBorrar('sesion', CLAVE);

// Con cada perfil que llega del servidor: si el usuario fue bloqueado o su contrasena cambio
// (credencial_version distinta a la guardada), se borra el acceso sin internet de este equipo.
export async function revisarAccesoOffline(perfil) {
  if (!disponible() || !perfil?.usuario) return;
  const acceso = await idbLeer('sesion', CLAVE);
  if (!acceso || acceso.username !== normUsuario(perfil.usuario.username)) return;
  const cambio = acceso.perfil?.credencial_version && perfil.credencial_version
    && acceso.perfil.credencial_version !== perfil.credencial_version;
  if (perfil.usuario.isBlock || cambio) await olvidarAccesoOffline();
}
