import axios from 'axios';
import { agregarHistorial } from './historialMovimientos';
import endPoints from './index';
import { restar } from './stock';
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

    return { headers };
};

const getErrorMessage = (error, fallback) => (
    error?.response?.data?.message
    || error?.response?.data?.error
    || error?.response?.statusText
    || fallback
);

const encontrarUnSerial = async (data) => {
    const res = await axios.post(endPoints.seguridad.encontrarSerial, data);
    return res.data;
};

const listarSeriales = async (offset, limit, body) => {
    let data = { data: body };
    if (limit) data = { ...data, pagination: { offset: offset, limit: limit } };
    const response = await axios.post(endPoints.seguridad.listarSeriales, data, buildConfig());
    return response.data;
};

const listarUsuariosSeguridad = async (offset, limit, username) => {
    try {
        const response = await axios.post(endPoints.seguridad.listarUsuarios, { offset, limit, username }, buildConfig());
        return response.data;
    } catch (err) {
        alert("Error al listar usuario seguridad");
    }
};

const cargarSeriales = async ({ data: dataExcel, remision, pedido, semana, fecha, observaciones, username, cons_movimiento, sobrescribir, tipoTermografoId }) => {
    const res = dataExcel.find((item) => item.cons_producto == null);
    if (res?.cons_producto === null) {
        return { message: "Existen articulos sin codigo ID.", bool: false };
    }

    try {
        const response = await axios.post(endPoints.seguridad.CargarSeriales, {
            data: dataExcel,
            remision,
            pedido,
            semana,
            fecha,
            observaciones,
            username,
            ...(cons_movimiento && { cons_movimiento }),
            ...(sobrescribir && { sobrescribir }),
            ...(tipoTermografoId && { tipoTermografoId }),
        });

        return response.data;
    } catch (error) {
        const message = error?.response?.data?.message || "No fue posible cargar la recepcion.";
        throw new Error(typeof message === "string" ? message : JSON.stringify(message));
    }
};

// Actualiza el stock de Seguridad con la cantidad de seriales disponibles. Devuelve los cambios hechos.
const sincronizarStockDisponible = async (body = {}) => {
    const response = await axios.post(endPoints.seguridad.sincronizarStock, body);
    return response.data;
};

// Compara el archivo con los seriales ya guardados (no escribe nada): devuelve los que existen y que cambiaria.
const verificarSeriales = async (dataExcel) => {
    const response = await axios.post(endPoints.seguridad.verificarSeriales, { data: dataExcel });
    return response.data;
};

// Historial de sobrescrituras de un serial.
const listarHistorialSerial = async (params) => {
    const response = await axios.get(endPoints.seguridad.serialHistorial, { params });
    return response.data;
};

const deshacerCargaSeriales = async (cons_movimiento) => {
    try {
        const response = await axios.post(endPoints.seguridad.DeshacerCargaSeriales, { cons_movimiento });
        return response.data;
    } catch (error) {
        const message = error?.response?.data?.message || "No fue posible revertir la carga.";
        throw new Error(typeof message === "string" ? message : JSON.stringify(message));
    }
};

const actualizarSeriales = async (dataList) => {
    try {
        const response = await axios.patch(endPoints.seguridad.ActualizarSeriales, dataList);
        return response.data;
    } catch (e) {
        alert("Error al actualizar data list");
    }
};

const actualizarSerial = async (body) => {
    try {
        const response = await axios.patch(endPoints.seguridad.ActualizarSerial, body);
        return response.data;
    } catch (e) {
        alert("Error al actualizar data list");
    }
};

// Cobertura de stock (solo Super administrador o permiso disponibles_cobertura; el servidor responde 403 si no).
const listarCobertura = async (params = {}) => {
    const response = await axios.get(endPoints.seguridad.cobertura, { params });
    return response.data;
};

const guardarCoberturaConfig = async (config) => {
    const response = await axios.patch(endPoints.seguridad.coberturaConfig, config);
    return response.data;
};

const guardarCoberturaProducto = async (consecutivo, cobertura_porcentaje) => {
    const response = await axios.patch(endPoints.seguridad.coberturaProducto, { consecutivo, cobertura_porcentaje });
    return response.data;
};

// Registra el pedido a proveedor y devuelve su codigo (PP-00001); con `codigo` actualiza ese pedido.
const guardarPedidoProveedor = async (pedido) => {
    const response = await axios.post(endPoints.seguridad.coberturaPedidos, pedido);
    return response.data;
};

// Observacion predeterminada de los pedidos de un proveedor ('' = usar la general).
const guardarObservacionProveedor = async (consecutivo, observacion_pedido) => {
    const response = await axios.patch(endPoints.seguridad.coberturaProveedor, { consecutivo, observacion_pedido });
    return response.data;
};

// Informe de pedidos a proveedor y control de recepcion.
const listarPedidosProveedor = async (params = {}) => {
    const response = await axios.get(endPoints.seguridad.coberturaPedidos, { params });
    return response.data;
};

const marcarPedidoProveedorRecibido = async (codigo, recibido) => {
    const response = await axios.patch(endPoints.seguridad.coberturaPedidosRecibido, { codigo, recibido });
    return response.data;
};

const listarProductosSeguridad = async () => {
    try {
        const response = await axios.get(endPoints.seguridad.listarProductos);
        return response.data;
    } catch (e) {
        alert("Error al listar productos de seguridad");
    }
};

const verificarAndActualizarSeriales = async (data, cons_almacen) => {
    let updatedData = [];
    for (let property in data) {
        if (data[property]) {
            let newData = {
                serial: data[property],
                available: false,
                cons_almacen: cons_almacen
            };
            property = property.includes("Precinto plastico") ? "Precinto plastico" : property;
            const existe = await encontrarUnSerial({ serial: newData.serial, producto: { name: property } });
            if (existe == null) {
                if (confirm(`No existe ${property} con serial ${newData.serial} ¿Desea corregir el serial?`)) {
                    newData.serial = prompt(`Por favor, corrija el serial, ${property}:`, newData.serial);
                    const res = await encontrarUnSerial({ producto: { name: property } });
                    newData.cons_producto = res?.producto.consecutivo;
                } else {
                    const { producto } = await encontrarUnSerial({ producto: { name: property } });
                    newData.cons_producto = producto.consecutivo;
                }
            } else {
                newData.cons_producto = existe.producto.consecutivo;
            }
            updatedData.push(newData);
        }
    }
    return updatedData;
};

const exportarArticulosConSerial = async (updatedSeriales, cons_almacen, cons_movimiento) => {
    const res = await actualizarSeriales(updatedSeriales);
    res.data.forEach((element) => {
        if (element) {
            const dataHistorial = {
                cons_movimiento: cons_movimiento,
                cons_producto: element.current.cons_producto,
                cons_almacen_gestor: cons_almacen,
                cons_almacen_receptor: element.previous.cons_almacen,
                cons_lista_movimientos: "EX",
                tipo_movimiento: "Salida",
                razon_movimiento: "Exportacion",
                cantidad: 1
            };
            agregarHistorial(dataHistorial);
            restar(element.previous.cons_almacen, dataHistorial.cons_producto, dataHistorial.cantidad);
        }
    });
};

// clave (opcional): X-Idempotency-Key. Si el envio se repite con la misma clave (p. ej. se corto
// la senal y se reintenta desde la cola offline), el servidor no registra la inspeccion dos veces.
const conClave = (config, clave) => (clave ? { ...config, headers: { ...config.headers, 'X-Idempotency-Key': clave } } : config);
const esDeRed = (error) => Boolean(error) && !error.response;

const inspeccionAntinarcoticos = async (Formulario, rechazos, clave) => {
    try {
        const response = await axios.post(
            endPoints.seguridad.inspeccionAntinarcoticos,
            { formulario: Formulario, rechazos: rechazos },
            conClave(buildConfig(), clave)
        );
        return response.data;
    } catch (error) {
        // Sin conexion: se relanza tal cual para que la pantalla pueda guardarla en la cola offline.
        if (esDeRed(error)) throw error;
        // No alertar aca — el componente que llama ya muestra el error via
        // notify() en su catch; alertar en los dos lados duplicaba el aviso
        // (uno con el mensaje real, otro con el generico de axios). Se
        // relanza con el mensaje real del backend para que ese unico aviso
        // sea el util.
        const message = error?.response?.data?.message || "No fue posible guardar la inspeccion.";
        throw new Error(message);
    }
};

const usarSeriales = async (semana, fecha, seriales, contenedorID, id_usuario, motivo_de_uso) => {
    const body = {
        formulario: {
            bolsa: seriales,
            fecha: fecha,
            semana: semana,
            contenedorId: contenedorID,
            id_usuario: id_usuario
        },
        motivo_de_uso: motivo_de_uso
    };

    try {
        const response = await axios.post(endPoints.seguridad.usarSeriales, body, buildConfig());
        return response.data;
    } catch (error) {
        // No alertar aca: el componente que llama no envuelve este await en
        // try/catch, asi que el rechazo termina mostrando un aviso via el
        // manejador global de errores — alertar aca tambien duplicaba el
        // aviso (uno con el mensaje real, otro con el generico de axios).
        // Se relanza con el mensaje real del backend para que ese aviso
        // muestre algo util.
        const message = getErrorMessage(error, "No fue posible registrar el uso de seriales.");
        throw new Error(message);
    }
};

const corregirAsignacionSerial = async (body) => {
    try {
        const response = await axios.post(endPoints.seguridad.corregirSerial, body, buildConfig());
        return response.data;
    } catch (error) {
        const message = getErrorMessage(error, "No fue posible corregir el serial.");
        window.alert(message);
        throw error;
    }
};

const corregirInspeccionContenedor = async (body) => {
    try {
        const response = await axios.post(endPoints.seguridad.corregirInspeccionContenedor, body, buildConfig());
        return response.data;
    } catch (error) {
        const message = getErrorMessage(error, "No fue posible corregir el contenedor de la inspeccion.");
        window.alert(message);
        throw error;
    }
};

const aprobarInspeccionLleno = async (body) => {
    try {
        const response = await axios.post(endPoints.seguridad.aprobarInspeccionLleno, body, buildConfig());
        return response.data;
    } catch (error) {
        const message = getErrorMessage(error, "No fue posible aprobar la inspeccion.");
        window.alert(message);
        throw error;
    }
};

const rechazarInspeccionLleno = async (body) => {
    try {
        const response = await axios.post(endPoints.seguridad.rechazarInspeccionLleno, body, buildConfig());
        return response.data;
    } catch (error) {
        const message = getErrorMessage(error, "No fue posible rechazar la inspeccion.");
        window.alert(message);
        throw error;
    }
};

const crearInspeccionVacio = async (body, clave) => {
    try {
        const response = await axios.post(endPoints.seguridad.inspeccionVacio, body, conClave(buildConfig(), clave));
        return response.data;
    } catch (error) {
        if (esDeRed(error)) throw error;
        const message = getErrorMessage(error, "No fue posible guardar la inspeccion vacio.");
        window.alert(message);
        throw error;
    }
};

const revertirSerialsMasivo = async (seriales) => {
    const response = await axios.post(endPoints.seguridad.revertirSerialsMasivo, { seriales }, buildConfig());
    return response.data;
};

const transferirContenedor = async (seriales, id_contenedor) => {
    const response = await axios.post(endPoints.seguridad.transferirContenedor, { seriales, id_contenedor }, buildConfig());
    return response.data;
};

const darDeBajaSerial = async (body) => {
    try {
        const response = await axios.post(endPoints.seguridad.darDeBajaSerial, body, buildConfig());
        return response.data;
    } catch (error) {
        const message = getErrorMessage(error, "No fue posible dar de baja los seriales.");
        throw new Error(message);
    }
};

const revertirSerialesContenedor = async (id_contenedor, serial_ids = []) => {
    try {
        const response = await axios.post(endPoints.seguridad.revertirSerialesContenedor, { id_contenedor, serial_ids }, buildConfig());
        return response.data;
    } catch (error) {
        const message = getErrorMessage(error, "No fue posible revertir los seriales al inventario.");
        throw new Error(message);
    }
};

export {
    listarSeriales,
    listarUsuariosSeguridad,
    cargarSeriales,
    deshacerCargaSeriales,
    actualizarSeriales,
    listarProductosSeguridad,
    listarCobertura,
    guardarCoberturaConfig,
    guardarCoberturaProducto,
    guardarPedidoProveedor,
    guardarObservacionProveedor,
    verificarSeriales,
    sincronizarStockDisponible,
    listarHistorialSerial,
    listarPedidosProveedor,
    marcarPedidoProveedorRecibido,
    exportarArticulosConSerial,
    encontrarUnSerial,
    verificarAndActualizarSeriales,
    actualizarSerial,
    inspeccionAntinarcoticos,
    usarSeriales,
    corregirAsignacionSerial,
    corregirInspeccionContenedor,
    aprobarInspeccionLleno,
    rechazarInspeccionLleno,
    crearInspeccionVacio,
    revertirSerialesContenedor,
    revertirSerialsMasivo,
    darDeBajaSerial,
    transferirContenedor
};
