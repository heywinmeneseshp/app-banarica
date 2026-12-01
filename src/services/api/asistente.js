import axios from 'axios';
import endPoints from './index';
import { getToken } from 'utils/session';

const buildConfig = () => {
    const token = getToken();
    const headers = {
        accept: 'application/json',
        'Content-Type': 'application/json',
    };

    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    // El modelo razona antes de responder: puede tardar varios segundos.
    return { headers, timeout: 180000 };
};

const getErrorMessage = (error, fallback) => (
    error?.response?.data?.message
    || error?.response?.data?.error
    || error?.response?.statusText
    || fallback
);

// Envia el historial de la conversacion (rol + contenido) al asistente.
// El backend solo lee la base de datos: no hay operaciones de escritura.
export const preguntarAlAsistente = async (mensajes) => {
    try {
        const response = await axios.post(endPoints.asistente.chat, { mensajes }, buildConfig());
        return response.data;
    } catch (error) {
        throw new Error(getErrorMessage(error, 'No fue posible contactar al asistente.'));
    }
};

export const estadoAsistente = async () => {
    try {
        const response = await axios.get(endPoints.asistente.estado, buildConfig());
        return response.data;
    } catch (error) {
        throw new Error(getErrorMessage(error, 'No fue posible consultar el estado del asistente.'));
    }
};
