import axios from 'axios';
import endPoints from './index';
import { getToken } from '@utils/session';

// Llenado de contenedor en una sola llamada (el mismo servicio que usan la app de Puerto y la cola
// offline). Idempotente por datos.uuid: si se reenvia, no se registra dos veces.
const registrarLlenado = async (datos) => {
    const token = getToken();
    const res = await axios.post(endPoints.llenadoPuerto.registrar, datos, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        timeout: 60000,
    });
    return res.data;
};

export { registrarLlenado };
