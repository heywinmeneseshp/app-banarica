import axios from 'axios';
import endPoints from './index';

const getErrorMessage = (error, fallback) => (
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    fallback
);

const agregarConductor = async (Conductor) => {
    const config = {
        headers: {
            accept: 'application/json',
            'Content-Type': 'application/json'
        }
    };
    const url = endPoints.conductores.create;
    const response = await axios.post(url, Conductor, config);
    return response.data;
};

const eliminarConductor = async (consecutivo) => {
    const res = await axios.delete(endPoints.conductores.delete(consecutivo));
    return res.data;
};

const actualizarConductor = async (id, changes) => {
    try {
        const res = await axios.patch(endPoints.conductores.update(id), changes);
        return res.data;
    } catch (error) {
        // Muestra el motivo real del servidor (p. ej. cedula repetida) en vez de "status code 409".
        throw new Error(error?.response?.data?.message || error?.message || 'No fue posible actualizar el conductor');
    }
};

const buscarConductor = async (consecutivo) => {
    try {
        const res = await axios.get(endPoints.conductores.findOne(consecutivo));
        return res.data;
    } catch (error) {
        throw new Error(getErrorMessage(error, "Se ha presentado un error al buscar el conductor"));
    }
};

const listarConductores = async () => {
    try {
        const res = await axios.get(endPoints.conductores.list);
        return res.data;
    } catch (error) {
        throw new Error(getErrorMessage(error, "Se ha presentado un error al listar los conductores"));
    }
};

const paginarConductores = async (page, limit, nombre, transportadoraId = '') => {
    try {
        const res = await axios.get(endPoints.conductores.pagination(page, limit, nombre, transportadoraId));
        return res.data;
    } catch (error) {
        throw new Error(getErrorMessage(error, "Error al paginar conductores"));
    }
};

export {
    agregarConductor, eliminarConductor,
    actualizarConductor, buscarConductor,
    paginarConductores, listarConductores
};
