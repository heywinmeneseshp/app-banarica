import React, { useState, useEffect, useCallback, useRef } from "react";
import axios from "axios";
import * as XLSX from "xlsx";
import endPoints from "@services/api";
import { Form, Row, Col, Button } from "react-bootstrap";
import Paginacion from "@components/shared/Tablas/Paginacion";
import CargueMasivo from "@components/seguridad/Listado/CargueMasivo";
import { leerFilasTemperatura } from "@utils/fechasExcel";
import { buildTracecodeUrl } from "@utils/tracecode";
import { useRouter } from "next/router";
import styles2 from "@components/shared/Formularios/Formularios.module.css";
import styles from "@styles/Seguridad.module.css";
import {
    AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
    ResponsiveContainer, Brush, ReferenceLine
} from "recharts";

function formatDate() {
    const date = new Date();
    const d = String(date.getDate()).padStart(2, '0');
    const m = String(date.getMonth() + 1).padStart(2, '0');
    return `${date.getFullYear()}-${m}-${d}`;
}

function formatFechaLarga(fecha, hora) {
    if (!fecha) return '';
    const d = new Date(`${fecha}T${hora || '00:00:00'}`);
    if (isNaN(d.getTime())) return `${fecha} ${hora || ''}`.trim();
    const dias = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    return `${dias[d.getDay()]} ${d.getDate()} ${meses[d.getMonth()]} ${d.getFullYear()} · ${d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false })}`;
}

/* ─── Temas de la gráfica (oscuro / claro) ─── */
const TEMAS = {
    oscuro: {
        fondo: "#111827", panel: "#1f2937", borde: "#374151", borde2: "#4b5563",
        texto: "#f9fafb", texto2: "#d1d5db", textoFuerte: "#e5e7eb", muted: "#9ca3af", muted2: "#6b7280",
        rojo: "#f87171", azul: "#60a5fa", verde: "#34d399",
        chipBg: "#064e3b", chipTx: "#6ee7b7", okBg: "#065f46", errBg: "#7f1d1d", errTx: "#fca5a5",
        sombra: "0 4px 16px rgba(0,0,0,0.4)",
    },
    // Colores de Bootstrap, como el resto de la app.
    claro: {
        fondo: "#f8f9fa", panel: "#ffffff", borde: "#dee2e6", borde2: "#ced4da",
        texto: "#212529", texto2: "#495057", textoFuerte: "#212529", muted: "#6c757d", muted2: "#adb5bd",
        rojo: "#dc3545", azul: "#0d6efd", verde: "#198754",
        chipBg: "#d1e7dd", chipTx: "#0f5132", okBg: "#d1e7dd", errBg: "#f8d7da", errTx: "#842029",
        sombra: "0 4px 16px rgba(0,0,0,0.12)",
    },
};
const CLAVE_TEMA = "termografoTema";

// 'AAAA-MM-DD...' -> 'D/M/AAAA' sin pasar por zonas horarias (la fecha de llenado es solo un dia).
function formatFechaLlenado(valor) {
    const m = String(valor || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${Number(m[3])}/${Number(m[2])}/${m[1]}` : '';
}

// Días entre dos fechas (solo el día, sin horas ni zona horaria). null si falta alguna.
function diasEntre(desde, hasta) {
    const dia = (v) => {
        const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
        return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
    };
    const a = dia(desde);
    const b = dia(hasta);
    return a === null || b === null ? null : Math.round((b - a) / 86400000);
}
const textoDias = (n) => (n === null ? null : `${n} día${n === 1 ? '' : 's'}`);

/* ─── Tooltip Power BI ─── */
function TempTooltip({ active, payload, t }) {
    if (!active || !payload?.length) return null;
    const d = payload[0].payload;
    return (
        <div style={{
            background: t.panel, border: `1px solid ${t.borde}`, borderRadius: 6,
            padding: "10px 14px", boxShadow: t.sombra
        }}>
            <div style={{ fontSize: 11, color: t.muted, marginBottom: 4 }}>
                {formatFechaLarga(d.fecha, d.hora)}
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 4 }}>
                <span style={{ fontSize: 24, fontWeight: 700, color: t.rojo, lineHeight: 1 }}>
                    {Number(d.temp).toFixed(1)}
                </span>
                <span style={{ fontSize: 14, color: t.rojo }}>°C</span>
            </div>
        </div>
    );
}

/* ─── Tarjeta KPI estilo Power BI ─── */
function KpiCard({ label, value, color, t }) {
    return (
        <div style={{
            flex: 1, minWidth: 120, background: t.panel,
            borderRadius: 8, padding: "14px 18px",
            borderLeft: `4px solid ${color}`
        }}>
            <div style={{ fontSize: 11, color: t.muted, textTransform: "uppercase", letterSpacing: "0.6px", marginBottom: 6 }}>
                {label}
            </div>
            <div style={{ fontSize: 26, fontWeight: 800, color, lineHeight: 1 }}>
                {value !== null && value !== undefined ? `${Number(value).toFixed(1)}°C` : "—"}
            </div>
        </div>
    );
}

/* ─── Modal gráfica ─── */
function GraficaTemperatura({ idSerialArticulo, serial, onClose }) {
    const [data, setData] = useState([]);
    const [contexto, setContexto] = useState(null);
    const [loading, setLoading] = useState(true);
    const [zoomRange, setZoomRange] = useState({ start: 0, end: 0 });
    const [tema, setTema] = useState("claro");
    const t = TEMAS[tema];

    // Version clara por defecto (estilo de la app); recuerda la ultima version elegida.
    useEffect(() => {
        try {
            const guardado = window.localStorage.getItem(CLAVE_TEMA);
            if (guardado === "claro" || guardado === "oscuro") setTema(guardado);
        } catch { /* sin almacenamiento: se queda en la version clara */ }
    }, []);

    const alternarTema = () => {
        const siguiente = tema === "oscuro" ? "claro" : "oscuro";
        setTema(siguiente);
        try { window.localStorage.setItem(CLAVE_TEMA, siguiente); } catch { /* ignorar */ }
    };

    useEffect(() => {
        const fetchData = async () => {
            try {
                const [lecturasRes, contextoRes] = await Promise.all([
                    axios.get(endPoints.registroTemperatura.grafica(idSerialArticulo)),
                    axios.get(endPoints.registroTemperatura.contexto(idSerialArticulo))
                ]);
                const rows = (lecturasRes.data || []).map((r, i) => ({
                    ...r, idx: i,
                    fechaHora: `${r.fecha} ${r.hora}`,
                    temp: r.temperatura
                }));
                setData(rows);
                setZoomRange({ start: 0, end: rows.length - 1 });
                setContexto(contextoRes.data);
            } catch {
                alert("Error al cargar datos de la gráfica");
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, [idSerialArticulo]);

    const handleBrush = (e) => {
        if (e?.startIndex !== undefined && e?.endIndex !== undefined)
            setZoomRange({ start: e.startIndex, end: e.endIndex });
    };

    const visibleData = data.slice(zoomRange.start, zoomRange.end + 1);
    const tempValues = visibleData.map((d) => d.temp).filter((v) => v !== null && !isNaN(v));
    const avgTemp = tempValues.length > 0 ? tempValues.reduce((a, b) => a + b, 0) / tempValues.length : null;
    const minTemp = tempValues.length > 0 ? Math.min(...tempValues) : null;
    const maxTemp = tempValues.length > 0 ? Math.max(...tempValues) : null;

    const listados = contexto?.contenedor?.Listados || [];
    const embarque = listados.find((l) => l.Embarque)?.Embarque;
    const productoRows = listados.map((l, i) => ({
        key: i,
        producto: l.combo?.nombre || '-',
        cajas: l.cajas_unidades ?? '-',
        lugar: l.almacen?.nombre || '-',
        fecha: l.fecha || '-',
        fechaLlenado: formatFechaLlenado(l.fecha)
    }));
    const fechasLlenado = [...new Set(productoRows.map((p) => p.fechaLlenado).filter(Boolean))];
    const diaEmbarque = (valor) => formatFechaLlenado(valor) || (valor ? new Date(valor).toLocaleDateString('es-CO') : '');
    // Tiempos: tránsito = cargue (zarpe) → descargue (arribo); total = llenado (el primero) → descargue.
    const primerLlenado = productoRows.map((p) => p.fecha).filter((f) => /^\d{4}-\d{2}-\d{2}/.test(String(f))).sort()[0];
    const diasTransito = diasEntre(embarque?.fecha_zarpe, embarque?.fecha_arribo);
    const diasLlenadoDescargue = diasEntre(primerLlenado, embarque?.fecha_arribo);
    const datosEmbarque = [
        { label: 'Llenado', valor: fechasLlenado.join(', ') },
        { label: 'Semana', valor: embarque?.semana?.consecutivo },
        { label: 'Zarpe', valor: diaEmbarque(embarque?.fecha_zarpe) },
        { label: 'Arribo', valor: diaEmbarque(embarque?.fecha_arribo) },
        { label: 'Tránsito (cargue → descargue)', valor: textoDias(diasTransito) },
        { label: 'Llenado → descargue', valor: textoDias(diasLlenadoDescargue) },
        { label: 'Buque', valor: embarque?.Buque?.buque },
        { label: 'Naviera', valor: embarque?.Naviera?.navieras },
        { label: 'Destino', valor: embarque?.Destino?.destino },
        { label: 'Booking', valor: embarque?.booking },
        { label: 'Cliente', valor: embarque?.cliente?.razon_social || embarque?.cliente?.cod, span: 2 },
    ].filter((d) => d.valor);
    const inspecciones = contexto?.contenedor?.inspecciones || [];
    const tuvoInspeccion = inspecciones.length > 0;
    const isZoomed = data.length > 0 && (zoomRange.start > 0 || zoomRange.end < data.length - 1);

    return (
        <div className="position-fixed top-0 start-0 w-100 h-100 d-flex flex-column"
            style={{ background: t.fondo, zIndex: 1060 }}>

            {/* ── Header oscuro ── */}
            <div style={{ background: t.panel, borderBottom: `1px solid ${t.borde}`, padding: "12px 20px" }}>
                <div className="d-flex justify-content-between align-items-start">
                    <div>
                        <div style={{ color: t.muted, fontSize: 11, textTransform: "uppercase", letterSpacing: "0.8px" }}>
                            Termógrafo
                        </div>
                        <div style={{ color: t.texto, fontWeight: 700, fontSize: 18 }}>
                            Serial: {serial}
                            {contexto?.contenedor?.contenedor && (
                                <>
                                    <span style={{ color: t.muted, fontWeight: 400, margin: "0 12px" }}>·</span>
                                    Contenedor: {contexto.contenedor.contenedor}
                                </>
                            )}
                            {contexto?.contenedor?.contenedor && (
                                <a
                                    href={buildTracecodeUrl({ id: contexto.contenedor.id, contenedor: contexto.contenedor.contenedor })}
                                    target="_blank"
                                    rel="noreferrer"
                                    title="Abrir el tracecode de este contenedor en una pestaña nueva"
                                    style={{
                                        marginLeft: 12, background: t.azul, color: "#ffffff", borderRadius: 6,
                                        padding: "3px 10px", fontSize: 12, fontWeight: 600, textDecoration: "none"
                                    }}
                                >
                                    Abrir tracecode ↗
                                </a>
                            )}
                        </div>

                        {/* Datos del embarque: etiqueta pequeña arriba, valor abajo */}
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: "10px 24px", marginTop: 12 }}>
                            {datosEmbarque.map((d) => (
                                <div key={d.label} style={{ minWidth: 0, gridColumn: `span ${d.span || 1}` }}>
                                    <div style={{ fontSize: 10, color: t.muted2, textTransform: "uppercase", letterSpacing: "0.6px", marginBottom: 1 }}>{d.label}</div>
                                    <div style={{ fontSize: 13, color: t.texto, fontWeight: 500 }}>{d.valor}</div>
                                </div>
                            ))}
                        </div>

                        {/* Carga e inspeccion */}
                        <div className="d-flex flex-wrap align-items-center" style={{ gap: "6px 24px", marginTop: 12, paddingTop: 10, borderTop: `1px solid ${t.borde}` }}>
                            {productoRows.length > 0 && (
                                <div className="d-flex flex-wrap align-items-center gap-2">
                                    <span style={{ fontSize: 10, color: t.muted2, textTransform: "uppercase", letterSpacing: "0.6px" }}>Carga</span>
                                    {productoRows.map((p) => (
                                        <span key={p.key} style={{
                                            border: `1px solid ${t.borde}`, color: t.texto2, borderRadius: 4,
                                            padding: "1px 8px", fontSize: 11
                                        }}>
                                            {p.producto} · {p.cajas} cajas · {p.lugar}{fechasLlenado.length > 1 && p.fechaLlenado ? ` · ${p.fechaLlenado}` : ""}
                                        </span>
                                    ))}
                                </div>
                            )}

                            <div className="d-flex flex-wrap align-items-center gap-2">
                                <span style={{ fontSize: 10, color: t.muted2, textTransform: "uppercase", letterSpacing: "0.6px" }}>Insp. antinarcóticos</span>
                                <span style={{ fontSize: 12, fontWeight: 600, color: tuvoInspeccion ? t.verde : t.rojo }}>
                                    <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: "50%", background: tuvoInspeccion ? t.verde : t.rojo, marginRight: 6 }} />
                                    {tuvoInspeccion ? `Registrada (${inspecciones.length})` : "No registrada"}
                                </span>
                                {inspecciones.map((insp, i) => (
                                    <span key={i} style={{ border: `1px solid ${t.borde}`, color: t.texto2, borderRadius: 4, padding: "1px 8px", fontSize: 11 }}>
                                        {formatFechaLlenado(insp.fecha_inspeccion) || "-"}
                                        {insp.hora_inicio ? ` · ${insp.hora_inicio}${insp.hora_fin ? `–${insp.hora_fin}` : ""}` : ""}
                                        {insp.agente ? ` · ${insp.agente}` : ""}
                                    </span>
                                ))}
                            </div>
                        </div>
                    </div>

                    <div className="d-flex gap-2 flex-shrink-0">
                        <button type="button" onClick={alternarTema}
                            title={tema === "oscuro" ? "Cambiar a versión clara" : "Cambiar a versión oscura"}
                            aria-label={tema === "oscuro" ? "Cambiar a versión clara" : "Cambiar a versión oscura"}
                            style={{
                                background: t.borde, border: "none", borderRadius: 6,
                                color: t.muted, height: 32, padding: "0 10px", cursor: "pointer", fontSize: 13
                            }}>
                            {tema === "oscuro" ? "☀ Claro" : "🌙 Oscuro"}
                        </button>
                        <button type="button" onClick={onClose} style={{
                        background: t.borde, border: "none", borderRadius: 6,
                        color: t.muted, width: 32, height: 32, cursor: "pointer",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 16, flexShrink: 0
                    }}>✕</button>
                    </div>
                </div>
            </div>

            {/* ── Cuerpo ── */}
            <div className="d-flex flex-column flex-grow-1 p-3" style={{ minHeight: 0, gap: 12 }}>
                {loading ? (
                    <div className="d-flex align-items-center justify-content-center flex-grow-1" style={{ color: t.muted }}>
                        Cargando lecturas...
                    </div>
                ) : data.length === 0 ? (
                    <div className="d-flex align-items-center justify-content-center flex-grow-1" style={{ color: t.muted2 }}>
                        Sin datos de temperatura para este serial
                    </div>
                ) : (
                    <>
                        {/* KPIs */}
                        <div className="d-flex gap-2 flex-wrap">
                            <div style={{
                                flex: 1, minWidth: 120, background: t.panel,
                                borderRadius: 8, padding: "14px 18px", borderLeft: `4px solid ${t.borde2}`
                            }}>
                                <div style={{ fontSize: 11, color: t.muted, textTransform: "uppercase", letterSpacing: "0.6px", marginBottom: 6 }}>Lecturas</div>
                                <div style={{ fontSize: 26, fontWeight: 800, color: t.textoFuerte, lineHeight: 1 }}>{data.length}</div>
                            </div>
                            <KpiCard t={t} label="Promedio" value={avgTemp} color={t.azul} />
                            <KpiCard t={t} label="Mínima" value={minTemp} color={t.verde} />
                            <KpiCard t={t} label="Máxima" value={maxTemp} color={t.rojo} />
                            {isZoomed && (
                                <button
                                    onClick={() => setZoomRange({ start: 0, end: data.length - 1 })}
                                    style={{
                                        background: t.borde, border: `1px solid ${t.borde2}`,
                                        borderRadius: 8, color: t.texto2, padding: "0 16px",
                                        cursor: "pointer", fontSize: 12, alignSelf: "stretch"
                                    }}
                                >
                                    ↺ Ver todo
                                </button>
                            )}
                        </div>

                        {/* Gráfica */}
                        <div style={{
                            flex: 1, minHeight: 0, background: t.panel,
                            borderRadius: 8, padding: "16px 12px 8px"
                        }}>
                            <div style={{ fontSize: 12, color: t.muted, marginBottom: 8, paddingLeft: 8 }}>
                                Temperatura °C — {data.length} lecturas
                                {avgTemp !== null && <span style={{ marginLeft: 16, color: t.azul }}>Prom: {avgTemp.toFixed(1)}°C</span>}
                            </div>
                            <div style={{ height: "calc(100% - 28px)" }}>
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={data} margin={{ top: 8, right: 48, left: 0, bottom: 8 }}>
                                        <defs>
                                            <linearGradient id="tempGrad" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="0%" stopColor={t.rojo} stopOpacity={0.35} />
                                                <stop offset="100%" stopColor={t.rojo} stopOpacity={0.02} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid stroke={t.borde} strokeDasharray="3 3" vertical={false} />
                                        <XAxis
                                            dataKey="idx"
                                            type="number"
                                            domain={[zoomRange.start, zoomRange.end]}
                                            tickFormatter={(v) => {
                                                const r = data[v];
                                                if (!r) return '';
                                                const d = new Date(`${r.fecha}T${r.hora || '00:00:00'}`);
                                                if (isNaN(d.getTime())) return r.fecha || '';
                                                const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
                                                return `${d.getDate()} ${meses[d.getMonth()]}`;
                                            }}
                                            tick={{ fontSize: 10, fill: t.muted2 }}
                                            axisLine={{ stroke: t.borde }}
                                            tickLine={false}
                                            height={28}
                                            interval="preserveStartEnd"
                                        />
                                        <YAxis
                                            tick={{ fontSize: 11, fill: t.muted2 }}
                                            domain={["auto", "auto"]}
                                            tickFormatter={(v) => `${v}°`}
                                            width={44}
                                            axisLine={false}
                                            tickLine={false}
                                        />
                                        <Tooltip content={<TempTooltip t={t} />} />
                                        {avgTemp !== null && (
                                            <ReferenceLine
                                                y={avgTemp}
                                                stroke={t.azul}
                                                strokeDasharray="6 4"
                                                strokeWidth={1.5}
                                                label={{ value: `${avgTemp.toFixed(1)}°C`, position: "right", fontSize: 11, fill: t.azul, fontWeight: 600 }}
                                            />
                                        )}
                                        <Area
                                            type="monotone"
                                            dataKey="temp"
                                            stroke={t.rojo}
                                            strokeWidth={2}
                                            fill="url(#tempGrad)"
                                            dot={false}
                                            activeDot={{ r: 5, fill: t.rojo, stroke: t.fondo, strokeWidth: 2 }}
                                            isAnimationActive={false}
                                        />
                                        <Brush
                                            dataKey="idx"
                                            height={28}
                                            stroke={t.borde}
                                            fill={t.fondo}
                                            travellerWidth={8}
                                            travellerStyle={{ fill: t.rojo, stroke: "none", cursor: "col-resize" }}
                                            onChange={handleBrush}
                                            startIndex={zoomRange.start}
                                            endIndex={zoomRange.end}
                                            tickFormatter={() => ""}
                                        />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}

/* ─── Modal carga Excel ─── */
function CargarTemperaturaExcel({ setOpenMasivo, onSuccess }) {
    const [modo, setModo] = useState("termografo");
    const [serial, setSerial] = useState("");
    const [sugerencias, setSugerencias] = useState([]);
    const [mostrarSugerencias, setMostrarSugerencias] = useState(false);
    const [archivo, setArchivo] = useState(null);
    const [preview, setPreview] = useState([]);
    const [loading, setLoading] = useState(false);
    const [confirmacion, setConfirmacion] = useState(null);
    const [progreso, setProgreso] = useState(null);
    const [totalFilas, setTotalFilas] = useState(0);
    const filasRef = useRef([]);
    const timeoutRef = useRef(null);

    const buscarSeriales = useCallback((texto) => {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        if (!texto.trim()) { setSugerencias([]); setMostrarSugerencias(false); return; }
        timeoutRef.current = setTimeout(async () => {
            try {
                const res = await axios.post(endPoints.seguridad.listarSeriales, {
                    data: { serial: texto.trim() },
                    pagination: { offset: 1, limit: 10 }
                });
                setSugerencias(res.data?.data || []);
                setMostrarSugerencias(true);
            } catch { setSugerencias([]); }
        }, 300);
    }, []);

    const seleccionarSerial = (s) => {
        setSerial(s.serial);
        setMostrarSugerencias(false);
        setSugerencias([]);
    };

    const handleFileChange = (e) => {
        const file = e.target.files[0];
        setArchivo(file);
        filasRef.current = [];
        setTotalFilas(0);
        if (!file) { setPreview([]); return; }
        const reader = new FileReader();
        reader.onload = (ev) => {
            // Acepta fechas como celdas de fecha de Excel o como texto; se leen una sola vez.
            const filas = leerFilasTemperatura(ev.target.result);
            filasRef.current = filas;
            setTotalFilas(filas.length);
            setPreview(filas.slice(0, 20));
        };
        reader.readAsArrayBuffer(file);
    };

    const descargarPlantilla = () => {
        const plantilla = modo === "termografo"
            ? [{ "Date/Time": "5/16/2026 12:33:09", "Temperature": 36.78 }, { "Date/Time": "5/16/2026 13:18:09", "Temperature": 34.33 }]
            : [{ "serial": "AA2R38418", "Date/Time": "5/16/2026 12:33:09", "Temperature": 36.78 }, { "serial": "BB3S49529", "Date/Time": "5/16/2026 13:18:09", "Temperature": 34.33 }];
        const book = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(plantilla), "Plantilla");
        XLSX.writeFile(book, `plantilla_temperatura_${modo}.xlsx`);
    };

    // Envia el archivo por lotes (evita peticiones enormes y tiempos de espera). `modoExistentes`:
    // null (preguntar si hay seriales con lecturas), "reemplazar" o "agregar" (solo las nuevas).
    const parseAndSend = async (modoExistentes = null) => {
        if (!archivo) { alert("Selecciona un archivo Excel."); return; }
        const filas = filasRef.current;
        if (!filas.length) { alert("El archivo no tiene filas para cargar."); return; }
        if (modo === "termografo" && !serial.trim()) { alert("Debes ingresar un serial."); return; }

        const TAMANO_LOTE = 5000;
        const lotes = Math.ceil(filas.length / TAMANO_LOTE);
        const seriales = modo === "termografo"
            ? [serial.trim()]
            : [...new Set(filas.map((f) => String(f.serial || f.serial_de_articulo || "").trim()).filter(Boolean))];

        setLoading(true);
        let insertados = 0;
        let errores = 0;
        let repetidos = 0;
        let sobrescritos = 0;
        const detalle = [];
        try {
            for (let i = 0; i < lotes; i += 1) {
                setProgreso({ lote: i + 1, lotes, filas: Math.min((i + 1) * TAMANO_LOTE, filas.length), total: filas.length });
                const payload = {
                    rows: filas.slice(i * TAMANO_LOTE, (i + 1) * TAMANO_LOTE),
                    continuacion: i > 0,
                    ...(modoExistentes ? { modoExistentes } : {}),
                    ...(i === 0 ? { todosSeriales: seriales } : {}),
                    ...(modo === "termografo" ? { serial: serial.trim() } : {}),
                };
                // eslint-disable-next-line no-await-in-loop
                const res = await axios.post(endPoints.registroTemperatura.cargarMasivo, payload);
                if (res.data.requiresConfirmation) {
                    const conteo = {};
                    filas.forEach((f) => {
                        const sr = modo === "termografo" ? serial.trim() : String(f.serial || f.serial_de_articulo || "").trim();
                        conteo[sr] = (conteo[sr] || 0) + 1;
                    });
                    setConfirmacion({
                        ...res.data,
                        serialesConDatos: (res.data.serialesConDatos || []).map((x) => ({ ...x, registrosNuevos: conteo[x.serial] ?? x.registrosNuevos })),
                    });
                    return;
                }
                insertados += res.data.total || 0;
                errores += res.data.errors || 0;
                repetidos += res.data.omitidosRepetidos || 0;
                sobrescritos += res.data.overwritten || 0;
                if (detalle.length < 15) detalle.push(...(res.data.errorDetails || []).slice(0, 15 - detalle.length).map((d) => `fila ${d.fila + i * TAMANO_LOTE}: ${d.message}${d.valor !== undefined ? ` (${d.valor})` : ""}`));
            }
            alert([
                `Carga completada: ${insertados} lectura(s) guardada(s).`,
                repetidos ? `${repetidos} repetida(s) omitida(s).` : "",
                sobrescritos ? `Se reemplazaron las lecturas de ${sobrescritos} serial(es).` : "",
                errores ? `${errores} fila(s) con error${detalle.length ? ":\n" + detalle.join("\n") : "."}` : "",
            ].filter(Boolean).join("\n"));
            setOpenMasivo(false);
            if (typeof onSuccess === "function") onSuccess();
        } catch (error) {
            const mensaje = error?.response?.data?.message || error.message;
            alert(`Error: ${mensaje}${insertados ? `\n\nAntes del error se guardaron ${insertados} lecturas. Puedes volver a cargar el archivo y elegir "Agregar solo las nuevas" para completar sin duplicar.` : ""}`);
        } finally {
            setLoading(false);
            setProgreso(null);
        }
    };

    return (
        <div className={styles2.fondo}>
            <div className={styles2.floatingform}>
                <div className="card">
                    <div className="card-header d-flex justify-content-between align-items-center">
                        <span className="fw-bold">Cargar registros de temperatura</span>
                        <button type="button" onClick={() => setOpenMasivo(false)} className="btn-close" />
                    </div>
                    <div className="card-body">
                        {confirmacion ? (
                            <>
                                <div className="alert alert-warning">
                                    <strong>Registros existentes</strong>
                                    <p className="mb-1 mt-2">{confirmacion.message}</p>
                                    <ul className="mb-0 small">
                                        {confirmacion.serialesConDatos?.map((item, i) => (
                                            <li key={i}><strong>{item.serial}</strong>: {item.registrosExistentes} existente(s), {item.registrosNuevos} nuevo(s)</li>
                                        ))}
                                    </ul>
                                </div>
                                {progreso && <div className="small text-muted mb-2">Enviando lote {progreso.lote} de {progreso.lotes}...</div>}
                                <div className="d-flex flex-wrap justify-content-between gap-2">
                                    <Button variant="secondary" onClick={() => setConfirmacion(null)} disabled={loading}>Cancelar</Button>
                                    <div className="d-flex gap-2">
                                        <Button variant="outline-primary" onClick={() => { setConfirmacion(null); parseAndSend("agregar"); }} disabled={loading}>
                                            Agregar solo las nuevas
                                        </Button>
                                        <Button variant="warning" onClick={() => { setConfirmacion(null); parseAndSend("reemplazar"); }} disabled={loading}>
                                            Reemplazar las lecturas existentes
                                        </Button>
                                    </div>
                                </div>
                            </>
                        ) : (
                            <>
                                <fieldset className="mb-3">
                                    <legend className="form-label fw-bold mb-2" style={{ fontSize: 'inherit' }}>Modo de carga</legend>
                                    <div className="d-flex gap-3">
                                        <label className="d-flex align-items-center gap-1">
                                            <input type="radio" checked={modo === "termografo"} onChange={() => setModo("termografo")} />
                                            Termógrafo (un serial para todo el archivo)
                                        </label>
                                        <label className="d-flex align-items-center gap-1">
                                            <input type="radio" checked={modo === "masivo"} onChange={() => setModo("masivo")} />
                                            Masivo (cada fila tiene su propio serial)
                                        </label>
                                    </div>
                                </fieldset>

                                {modo === "termografo" && (
                                    <div className="mb-3" style={{ position: "relative" }}>
                                        <label className="form-label fw-bold" htmlFor="serial-articulo">Serial del artículo</label>
                                        <input
                                            id="serial-articulo" type="text" className="form-control"
                                            placeholder="Escribe para buscar un serial"
                                            value={serial}
                                            onChange={(e) => { setSerial(e.target.value); buscarSeriales(e.target.value); }}
                                            onFocus={() => sugerencias.length > 0 && setMostrarSugerencias(true)}
                                            onBlur={() => setTimeout(() => setMostrarSugerencias(false), 200)}
                                            disabled={loading}
                                        />
                                        {mostrarSugerencias && sugerencias.length > 0 && (
                                            <ul className="list-group position-absolute w-100" style={{ zIndex: 1050, maxHeight: "200px", overflowY: "auto" }}>
                                                {sugerencias.map((s, i) => (
                                                    <li key={s.id || i} role="option" aria-selected={false}
                                                        className="list-group-item list-group-item-action py-1 px-2 small"
                                                        style={{ cursor: "pointer" }}
                                                        onMouseDown={() => seleccionarSerial(s)}
                                                    >
                                                        <strong>{s.serial}</strong>
                                                        <span className="text-muted ms-2">{s.producto?.name || s.cons_producto || ""}</span>
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </div>
                                )}

                                <div className="mb-3">
                                    <label className="form-label fw-bold" htmlFor="archivo-excel">Archivo Excel</label>
                                    <input id="archivo-excel" type="file" accept=".xlsx,.xls" className="form-control" onChange={handleFileChange} disabled={loading} />
                                    <div className="d-flex justify-content-between align-items-center mt-1">
                                        <span className="text-muted small">
                                            {modo === "termografo" ? "Columnas: Date/Time, Temperature" : "Columnas: serial, Date/Time, Temperature"}
                                            {" · "}Date/Time acepta fecha de Excel o texto{totalFilas ? ` · ${totalFilas.toLocaleString("es-CO")} filas` : ""}
                                        </span>
                                        <button type="button" className="btn btn-link btn-sm p-0" onClick={descargarPlantilla}>Descargar plantilla</button>
                                    </div>
                                </div>

                                {preview.length > 0 && (
                                    <div className="mb-3">
                                        <div className="fw-bold mb-1 small">Vista previa ({preview.length} filas)</div>
                                        <div className="table-responsive" style={{ maxHeight: "180px" }}>
                                            <table className="table table-sm table-bordered mb-0">
                                                <thead><tr>{Object.keys(preview[0]).map((k) => <th key={k}>{k}</th>)}</tr></thead>
                                                <tbody>{preview.map((row, i) => <tr key={i}>{Object.values(row).map((v, j) => <td key={j}>{String(v ?? "")}</td>)}</tr>)}</tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}

                                {progreso && (
                                    <div className="mb-3">
                                        <div className="small mb-1">
                                            Lote {progreso.lote} de {progreso.lotes} · {progreso.filas.toLocaleString("es-CO")} de {progreso.total.toLocaleString("es-CO")} filas
                                        </div>
                                        <div className="progress" style={{ height: 8 }}>
                                            <div className="progress-bar" style={{ width: `${Math.round((progreso.lote / progreso.lotes) * 100)}%` }} />
                                        </div>
                                    </div>
                                )}

                                <div className="d-flex justify-content-between">
                                    <Button variant="secondary" onClick={() => setOpenMasivo(false)} disabled={loading}>Cancelar</Button>
                                    <Button variant="primary" onClick={() => parseAndSend(null)} disabled={loading || (modo === "termografo" && !serial.trim()) || !archivo}>
                                        {loading ? "Cargando..." : "Cargar"}
                                    </Button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

/* ─── Helpers fecha ─── */
function parseDate(fechaStr) {
    if (!fechaStr) return null;
    let date = new Date(fechaStr);
    if (!isNaN(date.getTime())) return date;
    const parts = fechaStr.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (parts) {
        date = new Date(+parts[3], +parts[2] - 1, +parts[1]);
        if (!isNaN(date.getTime())) return date;
        date = new Date(+parts[3], +parts[1] - 1, +parts[2]);
        if (!isNaN(date.getTime())) return date;
    }
    return null;
}

function formatFechaListado(fechaStr) {
    const date = parseDate(fechaStr);
    if (!date) return fechaStr || '-';
    const day = String(date.getUTCDate()).padStart(2, '0');
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    return `${date.getUTCFullYear()}-${month}-${day}`;
}

/* ─── Página principal ─── */
export default function InfoTemperatura() {
    const [registros, setRegistros] = useState([]);
    const [pagination, setPagination] = useState(1);
    const [total, setTotal] = useState(0);
    const [openMasivo, setOpenMasivo] = useState(false);
    const [openActualizarMasivo, setOpenActualizarMasivo] = useState(false);
    const [grafica, setGrafica] = useState(null);
    const limit = 20;

    const [filtroSerial, setFiltroSerial] = useState("");
    const [filtroContenedor, setFiltroContenedor] = useState("");

    // Enlace directo (p. ej. desde el asistente de IA): ?serial=XXX filtra y &id=NN abre la grafica.
    const router = useRouter();
    useEffect(() => {
        if (!router.isReady) return;
        const serialQ = String(router.query.serial || "").trim();
        const idQ = Number(router.query.id);
        if (serialQ) setFiltroSerial(serialQ);
        if (serialQ && idQ > 0) setGrafica({ id: idQ, serial: serialQ });
    }, [router.isReady, router.query.serial, router.query.id]);

    const listar = useCallback(async () => {
        try {
            const body = {};
            if (filtroSerial) body.serial = filtroSerial;
            const hasContenedorFilter = !!filtroContenedor;
            const fetchOffset = hasContenedorFilter ? 1 : pagination;
            const fetchLimit = hasContenedorFilter ? 100000 : limit;

            const res = await axios.post(
                `${endPoints.registroTemperatura.resumen}?offset=${fetchOffset}&limit=${fetchLimit}`, body
            );

            let rows = res.data.data || [];
            let totalCount = res.data.total || 0;

            if (hasContenedorFilter) {
                const q = filtroContenedor.toLowerCase();
                rows = rows.filter((item) => item.contenedor_nombre?.toLowerCase().includes(q));
                totalCount = rows.length;
                rows = rows.slice((pagination - 1) * limit, (pagination - 1) * limit + limit);
            }

            setTotal(totalCount);

            const enriched = await Promise.all(rows.map(async (item) => {
                try {
                    const ctx = await axios.get(endPoints.registroTemperatura.contexto(item.id_serial_articulo));
                    const listados = ctx.data?.contenedor?.Listados || [];
                    const embarque = listados.find((l) => l.Embarque)?.Embarque;
                    return {
                        ...item,
                        buque: embarque?.Buque?.buque || null,
                        destino: embarque?.Destino?.destino || null,
                        semana_consecutivo: embarque?.semana?.consecutivo || null,
                    };
                } catch { return item; }
            }));

            setRegistros(enriched);
        } catch (error) {
            console.error("Error al listar resumen de temperatura:", error);
        }
    }, [pagination, filtroSerial, filtroContenedor, limit]);

    useEffect(() => { listar(); }, [listar]);

    const onBuscar = () => { setPagination(1); listar(); };

    const onDescargarExcel = () => {
        const newData = registros.map((item) => ({
            Semana: item.semana_consecutivo || "",
            Fecha: formatFechaListado(item.fecha_llenado),
            Contenedor: item.contenedor_nombre || "",
            Buque: item.buque || "",
            Destino: item.destino || "",
            Serial: item.serial || "",
            "Lugar de llenado": item.lugar_llenado || "",
            Lecturas: item.lecturas || 0
        }));
        const book = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(newData), "Temperatura");
        XLSX.writeFile(book, `Registro_Temperatura_${formatDate()}.xlsx`);
    };

    return (
        <>
            <h2>Termógrafos</h2>
            <div className="line"></div>

            <Form>
                <Row xs={1} sm={2} md={3} lg={6}>
                    <Col>
                        <Form.Group className="mb-0">
                            <Form.Label className='mt-1 mb-1'>Serial</Form.Label>
                            <Form.Control className='form-control-sm' type="text" value={filtroSerial}
                                onChange={(e) => setFiltroSerial(e.target.value)} placeholder="Ingrese el serial" />
                        </Form.Group>
                    </Col>
                    <Col>
                        <Form.Group className="mb-0">
                            <Form.Label className='mt-1 mb-1'>Contenedor</Form.Label>
                            <Form.Control className='form-control-sm' type="text" value={filtroContenedor}
                                onChange={(e) => setFiltroContenedor(e.target.value)} placeholder="Ingrese el contenedor" />
                        </Form.Group>
                    </Col>
                    <Col><button type='button' onClick={onBuscar} className='btn mt-30px w-100 btn-sm btn-primary'>Buscar</button></Col>
                    <Col><button type='button' onClick={onDescargarExcel} className='btn mt-30px w-100 btn-sm btn-success'>Descargar Excel</button></Col>
                    <Col><button type='button' onClick={() => setOpenMasivo(true)} className='btn mt-30px w-100 btn-sm btn-info'>Cargar Excel</button></Col>
                    <Col><button type='button' onClick={() => setOpenActualizarMasivo(true)} className='btn mt-30px w-100 btn-sm btn-warning'>Actualizar masivo</button></Col>
                </Row>
            </Form>

            <span className={styles.tabla_text}>
                <table className="table table-striped table-bordered table-sm mb-1">
                    <thead>
                        <tr>
                            <th className="text-custom-small text-center">Semana</th>
                            <th className="text-custom-small text-center">Fecha</th>
                            <th className="text-custom-small text-center">Contenedor</th>
                            <th className="text-custom-small text-center">Buque</th>
                            <th className="text-custom-small text-center">Destino</th>
                            <th className="text-custom-small text-center">Serial</th>
                            <th className="text-custom-small text-center">Lugar de llenado</th>
                            <th className="text-custom-small text-center">Lecturas</th>
                            <th className="text-custom-small text-center"></th>
                        </tr>
                    </thead>
                    <tbody>
                        {registros.map((item, index) => (
                            <tr key={item.id_serial_articulo || index}>
                                <td className="text-custom-small text-center fw-bold">{item.semana_consecutivo || "-"}</td>
                                <td className="text-custom-small text-center">{formatFechaListado(item.fecha_llenado)}</td>
                                <td className="text-custom-small text-center">{item.contenedor_nombre || "-"}</td>
                                <td className="text-custom-small text-center">{item.buque || "-"}</td>
                                <td className="text-custom-small text-center">{item.destino || "-"}</td>
                                <td className="text-custom-small text-center">{item.serial || "-"}</td>
                                <td className="text-custom-small text-center">{item.lugar_llenado || "-"}</td>
                                <td className="text-custom-small text-center">{item.lecturas || 0}</td>
                                <td className="text-custom-small text-center">
                                    <Button
                                        size="sm"
                                        variant="outline-danger"
                                        onClick={() => setGrafica({ id: item.id_serial_articulo, serial: item.serial })}
                                        style={{ border: 'none', background: 'none', padding: '4px 8px' }}
                                        title="Ver gráfica"
                                    >
                                        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                                            <path d="M1 14h14v1H1zm1-2h2V7H2zm4 0h2V4H6zm4 0h2V1h-2z" />
                                        </svg>
                                    </Button>
                                </td>
                            </tr>
                        ))}
                        {registros.length === 0 && (
                            <tr>
                                <td colSpan={9} className="text-center text-muted text-custom-small">
                                    No hay registros de temperatura
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </span>

            <div className="d-flex justify-content-center mt-3">
                <Paginacion setPagination={setPagination} pagination={pagination} total={total} limit={limit} />
            </div>

            {openMasivo && (
                <CargarTemperaturaExcel setOpenMasivo={setOpenMasivo} onSuccess={() => { setPagination(1); listar(); }} />
            )}

            {openActualizarMasivo && (
                <CargueMasivo
                    setOpenMasivo={setOpenActualizarMasivo}
                    endPointCargueMasivo={endPoints.registroTemperatura.actualizarMasivo}
                    encabezados={{ serial: null, fecha: null, hora: null, temperatura: null }}
                    titulo="Actualizar Temperatura"
                    supportPartialResolution={true}
                    onSuccess={() => { setPagination(1); listar(); }}
                />
            )}

            {grafica && (
                <GraficaTemperatura
                    idSerialArticulo={grafica.id}
                    serial={grafica.serial}
                    onClose={() => setGrafica(null)}
                />
            )}
        </>
    );
}
