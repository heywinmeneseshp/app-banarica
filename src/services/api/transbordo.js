import axios from 'axios';
import endPoints from './index';

// clave (opcional): X-Idempotency-Key, para que un reintento no registre el transbordo dos veces.
const agregarTransbordo = async (Transbordo, clave) => {
    const config = {
        headers: {
            accept: 'application/json',
            'Content-Type': 'application/json',
            ...(clave ? { 'X-Idempotency-Key': clave } : {}),
        }
    };
    try {
        const url = endPoints.Transbordo.create;
        const response = await axios.post(url, Transbordo, config);
        return response.data;
    } catch (error) {
        // Sin conexion: se relanza para que la pantalla lo guarde en la cola offline.
        if (!error?.response) throw error;
        alert(error?.response?.data?.message || "Error al crear Transbordo");
    }
};

const eliminarTransbordo = async (consecutivo) => {
    try {
        const res = await axios.delete(endPoints.Transbordo.delete(consecutivo));
        return res.data;
    } catch {
        alert("Error al eliminar el Transbordo");
    }
};

const actualizarTransbordo = async (id, changes) => {
    try {
        const res = await axios.patch(endPoints.Transbordo.update(id), changes);
        return res.data;
    } catch {
        alert("Error al actualizar Transbordo");
    }
};

const buscarTransbordo = async (consecutivo) => {
    try {
        const res = await axios.get(endPoints.Transbordo.findOne(consecutivo));
        return res.data;
    } catch (e) {
        alert("Error al buscar Transbordo");
    }
};

const listarTransbordo = async () => {
    try {
        const res = await axios.get(endPoints.Transbordo.list);
        return res.data;
    } catch {
        alert("Error al listar.Transbordo");
    }
};

const paginarTransbordo = async (page, limit, filtros = {}) => {
    try {
        const res = await axios.get(endPoints.Transbordo.paginar(page, limit, filtros));
        return res.data;
    } catch {
        alert("Error al paginar.Transbordo");
    }
};

export {
    agregarTransbordo, eliminarTransbordo, actualizarTransbordo,
    buscarTransbordo, listarTransbordo, paginarTransbordo
};
