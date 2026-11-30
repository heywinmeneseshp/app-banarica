import React, { useEffect, useMemo, useRef, useState } from "react";
import { DownloadTableExcel } from 'react-export-table-to-excel';


import Paginacion from "@components/shared/Tablas/Paginacion";
import { paginarListado, contarUnicosListado } from "@services/api/listado";
import { encontrarModulo } from "@services/api/configuracion";
import InsumoConfig from "@components/shared/InsumoConfig";
import { filtrarProductos } from "@services/api/productos";
import { FaCog, FaEye, FaPlus } from 'react-icons/fa';
import VistaContenedor from "@components/seguridad/VistaContenedor";
import AsignarSeriales from "@components/seguridad/AsignarSeriales";
import { useAuth } from "@hooks/useAuth";
import GenerarCarruselExcel from "@components/seguridad/GenerarCarruselExcel";
import DevolverContenedorModal from "@components/seguridad/DevolverContenedorModal";
import { filterActiveContainerRows } from "@utils/contenedorEstado";
import { esErrorDeRed } from "@utils/offline/cola";
import { listadoOffline } from "@utils/offline/paquete";

const SECURITY_MODULE_KEYS = [
    "Relación_seguridad",
];

const toMinutes = (timeValue) => {
    if (!timeValue || typeof timeValue !== "string" || !timeValue.includes(":")) {
        return null;
    }

    const [hours, minutes] = timeValue.split(":").map(Number);
    if (Number.isNaN(hours) || Number.isNaN(minutes)) {
        return null;
    }

    return (hours * 60) + minutes;
};

const canOperatorViewSerialsBySchedule = (bloqueo, isSuperAdmin) => {
    if (isSuperAdmin) {
        return true;
    }

    const { fecha_inicio, hora_inicial, hora_final } = bloqueo || {};
    if (!fecha_inicio || !hora_inicial || !hora_final) {
        return true;
    }

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startDate = new Date(`${fecha_inicio}T00:00:00`);

    if (Number.isNaN(startDate.getTime()) || today < startDate) {
        return true;
    }

    const startMinutes = toMinutes(hora_inicial);
    const endMinutes = toMinutes(hora_final);
    const currentMinutes = (now.getHours() * 60) + now.getMinutes();

    if (startMinutes === null || endMinutes === null) {
        return true;
    }

    if (startMinutes <= endMinutes) {
        return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
    }

    return currentMinutes >= startMinutes || currentMinutes <= endMinutes;
};

const dedupeDashboardRows = (rows = []) => {
    const seen = new Set();

    return rows.filter((row) => {
        // Las inspecciones pendientes de envio aun no tienen id en el sistema: se usa el codigo.
        const key = row?.id_contenedor || row?.Contenedor?.id || (row?.pendiente ? `pendiente:${row?.Contenedor?.contenedor}` : null);
        if (!key || seen.has(key)) {
            return false;
        }

        seen.add(key);
        return true;
    });
};

export default function Dashboard() {
    const formRef = useRef();
    const tableRef = useRef(null);
    const { getUser } = useAuth();

    // Fecha inicial y final por defecto
    const yesterday = new Date();
    yesterday.setHours(0, 0, 0, 0); // Establecer a primera hora del día (00:00:00)

    // Formatear la fecha en formato 'YYYY-MM-DD'
    const formattedDate = yesterday.toISOString().split('T')[0];
    const defaultEndDate = new Date();
    defaultEndDate.setMonth(11); // Diciembre
    defaultEndDate.setDate(31); // 31 de diciembre
    defaultEndDate.setHours(23, 59, 59, 999); // Último milisegundo del día

    const [offset, setOffset] = useState(1);
    const [data, setData] = useState([]);
    const [total, setTotal] = useState(0);
    const [totalUnicosContenedores, setTotalUnicosContenedores] = useState(0);
    const [configuracion, setConfig] = useState([]);
    const [openConfig, setOpenConfig] = useState(false);
    const [startDate, setStartDate] = useState(formattedDate); // Fecha actual por defecto
    const [endDate, setEndDate] = useState(defaultEndDate.toISOString().split('T')[0]);
    const [vistaCont, setVistaCont] = useState(null);
    const [contenedor, setContenedor] = useState(null);
    const [botones, setBotones] = useState([]);
    const [bloqueo, setBloqueo] = useState({});
    const user = getUser();
    const [openCarrusel, setOpenCarrusel] = useState(false);
    const [carruselData, setCarruselData] = useState([]);
    const [contenedorDevuelto, setContenedorDevuelto] = useState(null);
    const [refreshTick, setRefreshTick] = useState(0);
    // Sin internet: el Dashboard se arma con el paquete offline (ultimas 2 semanas) y las inspecciones
    // guardadas en la cola que aun no se han enviado.
    const [modoOffline, setModoOffline] = useState(null); // null | { descargado }
    const username = user?.username;
    const isSuperAdmin = user?.id_rol === "Super administrador";

    const dataVisible = useMemo(
        () => dedupeDashboardRows(filterActiveContainerRows(data)),
        [data]
    );
    const canViewSerialsBySchedule = useMemo(
        () => canOperatorViewSerialsBySchedule(bloqueo, isSuperAdmin),
        [bloqueo, isSuperAdmin]
    );
    useEffect(() => {
        const fetchConfiguracion = async () => {
            try {
                const [moduloResults, configBotonsRes] = await Promise.all([
                    Promise.all(SECURITY_MODULE_KEYS.map((modulo) => encontrarModulo(modulo).catch(() => []))),
                    encontrarModulo(username),
                ]);
                const moduloRes = moduloResults.find((result) => Array.isArray(result) && result.length > 0) || [];
                
                // Validar respuesta de botones con fallback
                let botonesList = [];
                if (configBotonsRes && Array.isArray(configBotonsRes) && configBotonsRes.length > 0) {
                    if (configBotonsRes[0].detalles) {
                        try {
                            botonesList = JSON.parse(configBotonsRes[0].detalles).botones || [];
                        } catch (parseError) {
                            console.warn('Error al parsear detalles de botones:', parseError);
                            botonesList = [];
                        }
                    } else {
                        console.warn('Detalles de botones vacío para el usuario');
                        botonesList = [];
                    }
                } else {
                    console.warn('No se encontró configuración de botones');
                    botonesList = [];
                }
                
                // Validar respuesta de módulo
                const detallesModulo = moduloRes?.[0]?.detalles ? JSON.parse(moduloRes[0].detalles) : {};
                
                setBotones(botonesList);
                setBloqueo(detallesModulo);
                const consecutivos = detallesModulo.tags || [];
                if (consecutivos.length === 0) return setConfig([]);

                const producto = await filtrarProductos({ producto: { consecutivo: consecutivos, isBlock: false } });
                const resultado = consecutivos.map(c => producto.find(p => p.consecutivo === c)).filter(Boolean);
                setConfig(resultado);
            } catch (error) {
                console.error("Error al obtener configuración:", error);
                setBotones([]);
                setBloqueo({});
            }
        };

        const fetchData = async () => {
            try {
                const filtros = {
                    fecha_inicial: startDate,
                    fecha_final: endDate,
                    habilitado: true,
                };
                const [{ data, total }, { total: unicos }] = await Promise.all([
                    paginarListado(offset, 25, filtros),
                    contarUnicosListado(filtros),
                ]);
                setData(data);
                setTotal(total);
                setTotalUnicosContenedores(unicos);
                setModoOffline(null);
            } catch (error) {
                console.error("Error al obtener datos:", error);
                if (esErrorDeRed(error)) {
                    const offline = await listadoOffline({ fecha_inicial: startDate, fecha_final: endDate });
                    setData(offline.data.slice((offset - 1) * 25, offset * 25));
                    setTotal(offline.total);
                    setTotalUnicosContenedores(offline.unicos);
                    setModoOffline({ descargado: offline.descargado });
                }
            }
        };

        fetchConfiguracion();
        fetchData();
    }, [offset, startDate, endDate, openConfig, contenedor, refreshTick, username]);

    useEffect(() => {
        if (!openCarrusel) {
            return;
        }

        const fetchCarruselData = async () => {
            try {
                const filtros = {
                    fecha_inicial: startDate,
                    fecha_final: endDate,
                    habilitado: true,
                };
                const limit = total > 0 ? total : 1000;
                const { data: carruselRows } = await paginarListado(1, limit, filtros);
                setCarruselData(Array.isArray(carruselRows) ? carruselRows : []);
            } catch (error) {
                console.error("Error al obtener datos completos para carrusel:", error);
                setCarruselData([]);
            }
        };

        fetchCarruselData();
    }, [openCarrusel, startDate, endDate, total]);

    const handleStartDateChange = (e) => {
        const value = e.target.value;
        if ((value < bloqueo.fecha_inicio) && (!isSuperAdmin)) {
            alert("La fecha inicial no puede ser anterior a la fecha de bloqueo");
            return;
        }
        setStartDate(value);
    };

    const handleEndDateChange = (e) => {
        setEndDate(e.target.value);
    };

    const handleConfig = () => {
        setOpenConfig(!openConfig);
    };

    const asignarArticulo = (contenedor) => {
        setContenedor(contenedor);
    };


    return (
        <>
            <div className="container-fluid px-0">
                <div className="d-flex flex-column flex-lg-row align-items-lg-center justify-content-between gap-2 mb-3">
                    <h2 className="mb-0">Resumen diario</h2>
                </div>

                <form ref={formRef} className="row mt-3 g-2 align-items-center">
                    {/* Columna 1: Fecha de Inicio */}
                    <div className="col-12 col-md-3">
                        <div className="input-group">
                            <span className="input-group-text" id="start-date-addon">Fecha Inicio:</span>
                            <input
                                onChange={handleStartDateChange}
                                type="date"
                                id="fecha-inicio"
                                min={isSuperAdmin ? "2024-01-01" : bloqueo.fecha_inicio}
                                name="fecha-inicio"
                                className="form-control"
                                aria-label="Fecha inicio"
                                aria-describedby="start-date-addon"
                                value={startDate}
                            />
                        </div>
                    </div>

                    {/* Columna 2: Fecha de Fin */}
                    <div className="col-12 col-md-3">
                        <div className="input-group">
                            <span className="input-group-text" id="end-date-addon">Fecha Fin:</span>
                            <input
                                onChange={handleEndDateChange}
                                type="date"
                                id="fecha-fin"
                                name="fecha-fin"
                                className="form-control"
                                aria-label="Fecha fin"
                                aria-describedby="end-date-addon"
                                value={endDate}
                            />
                        </div>
                    </div>

                    {/* Icono de Configuración */}
                    {(user?.id_rol == "Super administrador" || botones.includes("dashboard_configuracion")) && <div className="col-auto">
                        <button
                            onClick={() => handleConfig()}
                            type="button"
                            className="btn btn-link btn-sm text-decoration-none p-0"
                            style={{
                                width: 32, height: 32,
                                display: "inline-flex", alignItems: "center", justifyContent: "center",
                                color: "#adb5bd",
                            }}
                            title="Configuracion"
                        >
                            <FaCog size={17} />
                        </button>
                    </div>}

                    {/* Contador de contenedores */}
                    <div className="col-auto d-flex align-items-center gap-2">
                        <span
                            className="badge rounded-pill bg-primary fs-6 px-3 py-2"
                            title={`${totalUnicosContenedores} contenedores únicos en el filtro`}
                        >
                            {totalUnicosContenedores}
                        </span>
                        <span className="text-muted small">Contenedor{totalUnicosContenedores !== 1 ? 'es' : ''}</span>
                    </div>

                    {/* Espacio flexible */}
                    <div className="col d-none d-md-block" />

                    {/* Botón Carrusel */}
                    {(botones.includes("dashboard_descargar_carrusel") || user?.id_rol == "Super administrador") && <div className="col-12 col-md-auto">
                        <button type="button" onClick={() => setOpenCarrusel(true)} className="btn btn-primary w-100">Carrusel</button>
                    </div>}

                    {/* Botón Descargar Relación */}
                    {(botones.includes("dashboard_descargar_relacion") || user?.id_rol == "Super administrador") && <div className="col-12 col-md-auto">
                        <DownloadTableExcel
                            filename={`Contenedores Inspecc_Banarica ${new Date().toISOString().split('T')[0]}`}
                            sheet={`Del ${startDate} al ${endDate}`}
                            currentTableRef={tableRef.current}
                        >
                            <button type="button" className="btn btn-secondary w-100">
                                Descargar Relación
                            </button>
                        </DownloadTableExcel>
                    </div>}

                </form>

                <div className="table-responsive mt-3">
                {modoOffline && (
                    <div className="alert alert-warning py-1 px-2 small mb-2">
                        Sin internet: se muestran los contenedores (2 semanas atras a 2 adelante) descargados
                        {modoOffline.descargado ? ` el ${new Date(modoOffline.descargado).toLocaleString()}` : ''} y las inspecciones pendientes de envio.
                        Agregar y devolver se habilitan al volver la conexion.
                    </div>
                )}
                <table ref={tableRef} className="table table-striped table-bordered table-sm align-middle mb-0">
                    <thead className="table-light">
                        <tr>
                            <th scope="col" className="text-center text-nowrap">N°</th>
                            <th scope="col" className="text-center text-nowrap">Fecha</th>
                            <th className="text-center text-nowrap">Contenedor</th>
                            {configuracion.map((item, key) => {
                                let title = item.name.charAt(0).toUpperCase() + item.name.toLowerCase().slice(1);
                                return (<th className="d-none d-md-table-cell text-center text-nowrap" key={key}>{title}</th>);
                            })}
                            {(botones.includes("dashboard_agregar") || isSuperAdmin) && <th className="text-center text-nowrap">Agregar</th>}
                            {(botones.includes('dashboard_seriales') || isSuperAdmin) && <th className="text-center text-nowrap">Seriales</th>}
                            {(botones.includes("dashboard_devolver") || isSuperAdmin) && (
                                <th className="text-center text-nowrap">Estado</th>
                            )}
                        </tr>
                    </thead>
                    <tbody>
                        {dataVisible.map((item, key) => {
                            const date = new Date(item.fecha);
                            const day = String(date.getUTCDate()).padStart(2, '0');
                            const month = String(date.getUTCMonth() + 1).padStart(2, '0'); // Meses son base 0
                            const year = date.getUTCFullYear();
                            const fecha = `${year}-${month}-${day}`;
                            const seriales = item?.serial_de_articulos || [];
                            return (
                                <tr key={key}>
                                    <td className="text-center">{(offset - 1) * 25 + key + 1}</td>
                                    <th className="text-center text-nowrap">{fecha}</th>
                                    <td className="text-center">
                                        {item?.Contenedor?.contenedor}
                                        {item?.pendiente && (
                                            <span className="badge bg-warning text-dark ms-1" title="Inspeccion guardada sin internet; se enviara al volver la conexion">
                                                Pendiente de envio
                                            </span>
                                        )}
                                    </td>
                                    {configuracion.map((itemConfig, key) => {
                                        const serial = seriales.find(item2 => itemConfig.consecutivo === item2.cons_producto);
                                        return (
                                            <td className="text-center d-none d-md-table-cell" key={key}>
                                                {canViewSerialsBySchedule && serial?.revisado !== true ? serial?.serial : ""}
                                            </td>
                                        );
                                    })}
                                    {(botones.includes("dashboard_agregar") || isSuperAdmin) && <td className="text-custom-small text-center align-middle" style={{ padding: '2px', width: '45px' }}>
                                        <button

                                            type="button"
                                            className="btn btn-primary btn-sm"
                                            disabled={Boolean(item?.pendiente) || Boolean(modoOffline)}
                                            onClick={() => asignarArticulo(item?.Contenedor)}
                                            style={{
                                                display: 'flex',
                                                justifyContent: 'center',
                                                alignItems: 'center',
                                                height: '25px',
                                                width: "auto",
                                                margin: "auto"
                                            }}
                                        >
                                            <FaPlus />
                                        </button>
                                    </td>}
                                    {(botones.includes('dashboard_seriales') || isSuperAdmin) && <td className="text-custom-small text-center align-middle" style={{ padding: '2px', width: '45px' }}>
                                        <button
                                            onClick={() => {
                                                if (!canViewSerialsBySchedule) {
                                                    alert("Los seriales solo se pueden consultar dentro del horario configurado.");
                                                    return;
                                                }
                                                setVistaCont(item);
                                            }}
                                            type="button"
                                            className="btn btn-warning btn-sm"
                                            disabled={!canViewSerialsBySchedule}
                                            title={!canViewSerialsBySchedule ? "Fuera del horario permitido" : "Ver seriales"}
                                            style={{
                                                display: 'flex',
                                                justifyContent: 'center',
                                                alignItems: 'center',
                                                height: '25px',
                                                width: "auto",
                                                margin: "auto"
                                            }}
                                        >
                                            <FaEye />
                                        </button>
                                    </td>}
                                    {(botones.includes("dashboard_devolver") || isSuperAdmin) && (
                                        <td className="text-custom-small text-center align-middle text-nowrap" style={{ padding: '2px', width: '90px' }}>
                                            <button
                                                onClick={() => setContenedorDevuelto({ contenedor: item?.Contenedor, listadoItem: item })}
                                                type="button"
                                                disabled={Boolean(item?.pendiente) || Boolean(modoOffline)}
                                                className="btn btn-danger btn-sm"
                                            >
                                                Devolver
                                            </button>
                                        </td>
                                    )}
                                </tr>
                            );

                        })}
                    </tbody>
                </table>
                </div>

                <Paginacion setPagination={setOffset} pagination={offset} total={total} limit={25} />
                {openConfig && <InsumoConfig handleConfig={handleConfig} modulo_confi={SECURITY_MODULE_KEYS[0]} />}
                {vistaCont && (
                    <VistaContenedor
                        configProducts={configuracion}
                        vistaCont={vistaCont}
                        setVistaCont={setVistaCont}
                        correos={bloqueo?.correos_alerta}
                        canViewSerials={canViewSerialsBySchedule}
                    />
                )}
            </div>
            {openCarrusel && <GenerarCarruselExcel data={carruselData} setOpen={setOpenCarrusel} />}
            {contenedor && <AsignarSeriales contenedor={contenedor} setContenedor={setContenedor} />}
            {contenedorDevuelto && (
                <DevolverContenedorModal
                    contenedor={contenedorDevuelto.contenedor}
                    listadoItem={contenedorDevuelto.listadoItem}
                    usuario={user}
                    origen="dashboard"
                    onClose={() => setContenedorDevuelto(null)}
                    onSuccess={() => setRefreshTick((value) => value + 1)}
                />
            )}
        </>
    );
}

