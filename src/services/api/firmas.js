import axios from "axios";
import endPoints from "@services/api/index";
import { getToken } from "utils/session";

const auth = () => {
    const token = getToken();
    return token ? { headers: { Authorization: `Bearer ${token}` } } : {};
};

const base = () => endPoints.usuarios.list;

// Firma (imagen en data URL) del usuario que tiene la sesion abierta.
// Devuelve { firma, cargo, cedula }.
export const obtenerMiFirma = async () => (await axios.get(`${base()}/firma/mia`, auth())).data || {};
export const guardarMiFirma = async (firma) => (await axios.put(`${base()}/firma/mia`, { firma }, auth())).data;
// Usuarios con firma cargada (para elegir el firmante de un formato).
export const listarUsuariosConFirma = async () => (await axios.get(`${base()}/firma/usuarios`, auth())).data || [];
// Firma de otro usuario (solo super administrador).
export const obtenerFirmaDe = async (username) => (await axios.get(`${base()}/firma/de/${encodeURIComponent(username)}`, auth())).data || {};
export const guardarFirmaDe = async (username, firma) => (await axios.put(`${base()}/firma/de/${encodeURIComponent(username)}`, { firma }, auth())).data;
