import axios from 'axios';
import endPoints from './index';
import { getToken } from 'utils/session';
import { encolar, esErrorDeRed, hayConexion } from '@utils/offline/cola';
import { comprimirFormData } from '@utils/comprimirImagen';

const buildMultipartConfig = () => {
  const token = getToken();
  const headers = {
    accept: 'application/json',
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return { headers };
};

const getErrorMessage = (error, fallback) => (
  error?.response?.data?.message
  || error?.response?.data?.error
  || error?.response?.statusText
  || error?.message
  || fallback
);

// Fotos sin internet: se guardan en el equipo (cola offline) con sus datos y se suben solas al volver
// la conexion. Devuelve { offline: true } para que la pantalla avise que quedaron pendientes.
const guardarFotosSinConexion = async (formData) => {
  const campos = {};
  const archivos = [];
  for (const [clave, valor] of formData.entries()) {
    if (typeof valor === 'string') campos[clave] = valor;
    else archivos.push({ nombre: valor.name || `foto_${archivos.length + 1}.jpg`, blob: valor });
  }
  await encolar({
    tipo: 'fotos',
    descripcion: `${archivos.length} foto(s) · ${campos.item || campos.contenedor || 'evidencia'}`,
    payload: { campos },
    archivos,
  });
  return { offline: true, success: true, data: { totalFotos: archivos.length, offline: true } };
};

const subirEvidencias = async (formDataOriginal) => {
  // Fotos reducidas (1600 px, JPEG 70%) antes de subirlas o guardarlas sin internet.
  const formData = await comprimirFormData(formDataOriginal);
  if (!hayConexion()) return guardarFotosSinConexion(formData);
  try {
    const response = await axios.post(
      endPoints.googleDrive.subirEvidencias,
      formData,
      buildMultipartConfig()
    );

    return response.data;
  } catch (error) {
    if (esErrorDeRed(error)) return guardarFotosSinConexion(formData);
    throw new Error(getErrorMessage(error, 'No fue posible subir las evidencias.'));
  }
};

const subirEvidenciaUnica = async (formData) => {
  try {
    const response = await axios.post(
      endPoints.googleDrive.subirEvidenciaUnica,
      formData,
      buildMultipartConfig()
    );

    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'No fue posible subir la evidencia.'));
  }
};

const listarEvidencias = async (carpetaId) => {
  try {
    const response = await axios.get(
      endPoints.googleDrive.listarEvidencias(carpetaId),
      buildMultipartConfig()
    );

    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'No fue posible listar las evidencias.'));
  }
};

const probarGoogleDrive = async () => {
  try {
    const response = await axios.get(endPoints.googleDrive.test, buildMultipartConfig());
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'No fue posible validar Google Drive.'));
  }
};

export {
  probarGoogleDrive,
  subirEvidenciaUnica,
  subirEvidencias,
  listarEvidencias,
};
