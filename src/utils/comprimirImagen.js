// Reduce las fotos antes de subirlas o guardarlas sin internet: lado mayor de 1600 px y JPEG al 70%.
// Una foto de celular (3-5 MB) queda en ~300-500 KB: sube mas rapido con mala senal y la cola offline
// ocupa mucho menos. Si algo falla (formato no soportado, p. ej. HEIC en algunos navegadores), se
// devuelve la foto original.
const LADO_MAX = 1600;
const CALIDAD = 0.7;

export async function comprimirImagen(archivo) {
  try {
    if (typeof window === 'undefined' || !archivo || !/^image\/(jpeg|jpg|png|webp)$/i.test(archivo.type || '')) return archivo;
    const bitmap = await createImageBitmap(archivo);
    const escala = Math.min(1, LADO_MAX / Math.max(bitmap.width, bitmap.height));
    // Ya es pequena y liviana: no se toca.
    if (escala === 1 && archivo.size < 600 * 1024) {
      bitmap.close?.();
      return archivo;
    }
    const ancho = Math.round(bitmap.width * escala);
    const alto = Math.round(bitmap.height * escala);
    const canvas = document.createElement('canvas');
    canvas.width = ancho;
    canvas.height = alto;
    canvas.getContext('2d').drawImage(bitmap, 0, 0, ancho, alto);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', CALIDAD));
    if (!blob || blob.size >= archivo.size) return archivo;
    const nombre = String(archivo.name || 'foto').replace(/\.[^.]+$/, '') + '.jpg';
    return new File([blob], nombre, { type: 'image/jpeg', lastModified: Date.now() });
  } catch {
    return archivo;
  }
}

// Mismo FormData, con las fotos (campo "fotos"/"foto") comprimidas.
export async function comprimirFormData(formData) {
  const nuevo = new FormData();
  for (const [clave, valor] of formData.entries()) {
    if (typeof valor !== 'string' && (clave === 'fotos' || clave === 'foto')) {
      const f = await comprimirImagen(valor);
      nuevo.append(clave, f, f.name);
    } else {
      nuevo.append(clave, valor);
    }
  }
  return nuevo;
}
