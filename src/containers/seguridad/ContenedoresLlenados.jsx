import React, { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Button, Form, Modal } from 'react-bootstrap';
import { FaCamera, FaCog, FaExternalLinkAlt, FaPlus, FaLock, FaTrashAlt, FaUndo } from 'react-icons/fa';
import { actualizarRechazo, eliminarRechazo } from '@services/api/rechazos';
import { encontrarModulo } from '@services/api/configuracion';
import { useAuth } from '@hooks/useAuth';
import endPoints from '@services/api';
import { registrarLlenado } from '@services/api/llenadoPuerto';
import { subirEvidencias } from '@services/api/googleDrive';
import { buildContenedorColorMap, compactCellStyle } from '@containers/programacion/programadorUtils';
import { listarCombos } from '@services/api/combos';
import { listarMotivoDeRechazo } from '@services/api/motivoDeRechazo';
import { listarAlmacenes } from '@services/api/almacenes';
import { filtrarSemanasRangoProgramador } from '@services/api/semanas';

// Contenedores llenados (creados desde Llenado de contenedor o Recepcion Puerto), en Recepcion Puerto. Por contenedor se
// asignan seriales (los configurados en Llenado), rechazos y evidencias. No modifica las cajas.
const fmt = (n) => Number(n || 0).toLocaleString('es-CO');
const hoy = () => new Date().toISOString().slice(0, 10);
const idDe = (x) => x?.id || x?.consecutivo;
const nuevoUuid = () => ((typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
const filaVacia = () => ({ k: nuevoUuid(), cod_productor: '', pallet: '', producto: '', motivo: '', cajas: '' });
const unicos = (seriales) => [...new Map(seriales.map((s) => [s.serial, s])).values()];
const FILTROS = { fecha_inicial: '', fecha_final: '', semana: '', booking: '', contenedor: '', producto: '' };

const leerDetalles = (mod) => { try { return JSON.parse(mod?.[0]?.detalles || 'null'); } catch { return null; } };

// Catalogos propios (semanas, productos, fincas, motivos, insumos de Llenado y carpeta de evidencias).
function useCatalogos() {
  const [cat, setCat] = useState({ options: { semanas: [], productos: [], almacenes: [], motivosRechazo: [] }, serialFields: [], carpetaEvidencias: '' });
  useEffect(() => {
    (async () => {
      const [modSemana, prods, motivos, alms, modDrive, modInsumos] = await Promise.all([
        encontrarModulo('Semana', { syncWeeks: false }).catch(() => []),
        listarCombos().catch(() => []),
        listarMotivoDeRechazo().catch(() => []),
        listarAlmacenes().catch(() => []),
        encontrarModulo('Google_drive_evidencias_listado').catch(() => []),
        encontrarModulo('Insumos_llenado_contenedor').catch(() => []),
      ]);
      const s = modSemana?.[0] || {};
      const semanas = await filtrarSemanasRangoProgramador({
        anho_actual: s.anho_actual, semana_actual: s.semana_actual, semana_previa: s.semana_previa,
        semana_siguiente: s.semana_siguiente, total_semanas_anho: s.total_semanas_anho,
      }).catch(() => []);
      const insumos = leerDetalles(modInsumos);
      setCat({
        options: {
          semanas: (semanas || []).map((w) => w.consecutivo),
          productos: Array.isArray(prods) ? prods : [],
          motivosRechazo: Array.isArray(motivos) ? motivos : [],
          almacenes: Array.isArray(alms) ? alms : [],
        },
        serialFields: Array.isArray(insumos) ? insumos : [],
        carpetaEvidencias: leerDetalles(modDrive)?.carpetaID || '',
      });
    })();
  }, []);
  return cat;
}

export default function ContenedoresLlenados() {
  const { options, serialFields, carpetaEvidencias } = useCatalogos();
  const [filtros, setFiltros] = useState(FILTROS);
  const [lineas, setLineas] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [modal, setModal] = useState(null); // { tipo: 'seriales' | 'rechazos', linea }
  const [rechazos, setRechazos] = useState([]);
  const [seriales, setSeriales] = useState({});
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [subiendo, setSubiendo] = useState(null);
  const fotoRef = useRef(null);
  const fotoLinea = useRef(null);
  // Configuracion: articulos cuyos seriales se ingresan y se ven (vacio = los de Llenado / todos).
  const { user } = useAuth();
  const [puedeConfig, setPuedeConfig] = useState(false);
  const [articulos, setArticulos] = useState([]);
  const [disponibles, setDisponibles] = useState([]);
  const [verConfig, setVerConfig] = useState(false);
  const [selArt, setSelArt] = useState([]);
  const [errorConfig, setErrorConfig] = useState('');

  useEffect(() => {
    if (user?.id_rol === 'Super administrador') { setPuedeConfig(true); return; }
    if (!user?.username) return;
    encontrarModulo(user.username)
      .then((res) => setPuedeConfig((JSON.parse(res?.[0]?.detalles || '{}').botones || []).includes('contenedores_llenados_configuracion')))
      .catch(() => setPuedeConfig(false));
  }, [user?.username, user?.id_rol]);

  const cargarConfig = useCallback(async () => {
    try {
      const r = await axios.get(`${endPoints.recepcionPuerto}/llenados/config`);
      setArticulos(r.data?.articulos || []);
      setDisponibles(r.data?.disponibles || []);
    } catch { /* sin configuracion */ }
  }, []);
  useEffect(() => { cargarConfig(); }, [cargarConfig]);

  const guardarConfig = async () => {
    setErrorConfig('');
    try {
      await axios.put(`${endPoints.recepcionPuerto}/llenados/config`, { articulos: selArt });
      setVerConfig(false);
      await cargarConfig();
      cargar();
    } catch (e) {
      setErrorConfig(e?.response?.data?.message || 'No se pudo guardar.');
    }
  };

  // Campos de serial: los articulos configurados; si no hay, los de Llenado.
  const campos = articulos.length
    ? articulos.map((c) => ({ id: c, consecutivo: c, name: disponibles.find((d) => d.consecutivo === c)?.name || c }))
    : serialFields;

  useEffect(() => {
    if (!filtros.semana && options.semanas?.length) {
      setFiltros((f) => ({ ...f, semana: options.semanas[Math.floor(options.semanas.length / 2)] || options.semanas[0] }));
    }
  }, [options.semanas, filtros.semana]);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const params = Object.fromEntries(Object.entries(filtros).filter(([, v]) => v));
      const r = await axios.get(`${endPoints.recepcionPuerto}/llenados`, { params });
      setLineas(r.data?.lineas || []);
    } catch {
      setLineas([]);
    } finally {
      setCargando(false);
    }
  }, [filtros]);

  useEffect(() => {
    const t = setTimeout(cargar, 350);
    return () => clearTimeout(t);
  }, [cargar]);

  // Al recargar, la ventana abierta toma los datos nuevos de su contenedor.
  useEffect(() => {
    setModal((m) => {
      if (!m) return m;
      const nueva = lineas.find((x) => x.id_contenedor === m.linea.id_contenedor);
      return nueva ? { ...m, linea: nueva } : m;
    });
  }, [lineas]);

  const abrir = (tipo, linea) => {
    setModal({ tipo, linea });
    // Los rechazos guardados se cargan en las mismas filas editables; si no hay, una fila vacia.
    const guardados = (linea.rechazos || []).map((r) => ({
      k: `r-${r.id}`, id: r.id, aprobado: Boolean(r.aprobado), quitar: false,
      cod_productor: r.cod_productor || '', pallet: r.pallet || '', producto: String(r.id_producto || ''),
      motivo: String(r.id_motivo_de_rechazo || ''), cajas: String(r.cantidad ?? ''), original: r,
    }));
    setRechazos(tipo === 'rechazos' ? (guardados.length ? guardados : [filaVacia()]) : []);
    setSeriales({});
    setError('');
  };

  // Rechazos: los guardados que cambiaron se actualizan, los marcados se eliminan y los nuevos se crean.
  const guardarRechazos = async () => {
    const { linea } = modal;
    const activos = rechazos.filter((r) => !r.quitar && (r.id || r.producto || r.cajas || r.motivo));
    if (activos.some((r) => !r.producto || !r.motivo || !(Number(r.cajas) > 0))) { setError('Cada rechazo necesita producto, motivo y cantidad.'); return; }
    const cambiados = activos.filter((r) => r.id && !r.aprobado && (
      String(r.cod_productor) !== String(r.original.cod_productor || '') || String(r.pallet) !== String(r.original.pallet || '')
      || String(r.producto) !== String(r.original.id_producto) || String(r.motivo) !== String(r.original.id_motivo_de_rechazo)
      || Number(r.cajas) !== Number(r.original.cantidad)));
    const quitados = rechazos.filter((r) => r.id && r.quitar && !r.aprobado);
    const nuevos = activos.filter((r) => !r.id);
    if (!cambiados.length && !quitados.length && !nuevos.length) { setModal(null); return; }
    if (quitados.length && !window.confirm(`¿Eliminar ${quitados.length} rechazo(s)? Si estaban aprobados, las cajas vuelven al inventario.`)) return;
    setGuardando(true);
    const fallos = [];
    try {
      for (const r of cambiados) {
        const cambios = { serial_palet: r.pallet || null, id_producto: Number(r.producto), id_motivo_de_rechazo: Number(r.motivo), cantidad: Number(r.cajas) };
        if (String(r.cod_productor) !== String(r.original.cod_productor || '')) cambios.cod_productor = r.cod_productor || null;
        await actualizarRechazo(r.id, cambios).catch((e) => fallos.push(e?.response?.data?.message || e.message));
      }
      for (const r of quitados) {
        await eliminarRechazo(r.id).catch((e) => fallos.push(e?.response?.data?.message || e.message));
      }
      if (nuevos.length) {
        await registrarLlenado({
          uuid: nuevoUuid(), complemento: true, semana: linea.semana, fecha: hoy(), booking: linea.booking, contenedor: linea.contenedor,
          productos: [], seriales: [],
          rechazos: nuevos.map((r) => ({ cod_productor: r.cod_productor, pallet: r.pallet, producto: r.producto, motivo: r.motivo, cajas: Number(r.cajas) })),
        }).catch((e) => fallos.push(e?.response?.data?.message || e.message));
      }
      await cargar();
      if (fallos.length) { setError(fallos.join(' ')); return; }
      setAviso(`${linea.contenedor}: rechazos guardados.`);
      setModal(null);
    } finally {
      setGuardando(false);
    }
  };

  const guardar = async () => {
    setError('');
    if (modal.tipo === 'rechazos') { await guardarRechazos(); return; }
    const { linea, tipo } = modal;
    const rech = tipo === 'rechazos' ? rechazos.filter((r) => r.producto || r.cajas || r.motivo) : [];
    if (rech.some((r) => !r.producto || !r.motivo || !(Number(r.cajas) > 0))) { setError('Cada rechazo necesita producto, motivo y cantidad.'); return; }
    const sers = tipo === 'seriales' ? campos.map((f) => (seriales[f.consecutivo || f.id] || '').trim()).filter(Boolean) : [];
    if (!rech.length && !sers.length) { setError(tipo === 'rechazos' ? 'Agregue un rechazo.' : 'Escriba al menos un serial.'); return; }
    setGuardando(true);
    try {
      const res = await registrarLlenado({
        uuid: nuevoUuid(), complemento: true, semana: linea.semana, fecha: hoy(), booking: linea.booking, contenedor: linea.contenedor,
        productos: [],
        rechazos: rech.map((r) => ({ cod_productor: r.cod_productor, pallet: r.pallet, producto: r.producto, motivo: r.motivo, cajas: Number(r.cajas) })),
        seriales: sers,
      });
      setAviso([`${linea.contenedor}: ${tipo === 'rechazos' ? `${res?.rechazos || 0} rechazo(s)` : `${(res?.serialesUsados || []).length} serial(es)`} guardado(s).`, ...(res?.avisos || [])].join(' '));
      setModal(null);
      cargar();
    } catch (e) {
      setError(e?.response?.data?.message || e.message || 'No se pudo guardar.');
    } finally {
      setGuardando(false);
    }
  };

  const elegirFotos = (linea) => {
    if (!carpetaEvidencias) { setAviso('La carpeta de evidencias del Listado no está configurada.'); return; }
    fotoLinea.current = linea;
    fotoRef.current?.click();
  };

  const subirFotos = async (e) => {
    const archivos = Array.from(e.target.files || []);
    e.target.value = '';
    const linea = fotoLinea.current;
    if (!archivos.length || !linea) return;
    setSubiendo(linea.id_contenedor);
    try {
      const fd = new FormData();
      fd.append('listado_id', linea.id);
      fd.append('semana', linea.semana || '');
      fd.append('fecha', String(linea.fecha || '').slice(0, 10) || hoy());
      fd.append('item', linea.contenedor);
      fd.append('finca_destino', linea.llenado || '');
      fd.append('carpetaID', carpetaEvidencias);
      archivos.forEach((f) => fd.append('fotos', f));
      const r = await subirEvidencias(fd);
      setAviso(r?.offline ? `Sin internet: ${archivos.length} foto(s) se subirán al volver la conexión.` : `${linea.contenedor}: ${archivos.length} foto(s) subidas.`);
      cargar();
    } catch (err) {
      setAviso(err.message || 'No se pudieron subir las fotos.');
    } finally {
      setSubiendo(null);
    }
  };

  const setFila = (k, campo, valor) => setRechazos((p) => p.map((r) => (r.k === k ? { ...r, [campo]: valor } : r)));
  const setFiltro = (k, v) => setFiltros((f) => ({ ...f, [k]: v }));

  // Lineas agrupadas por contenedor: seriales, rechazos y evidencias son del contenedor (rowSpan).
  const grupos = [];
  lineas.forEach((l) => {
    const g = grupos[grupos.length - 1];
    if (g && g.id_contenedor === l.id_contenedor) g.lineas.push(l); else grupos.push({ id_contenedor: l.id_contenedor, lineas: [l] });
  });

  const campo = (k, label, props = {}) => (
    <div className="col-6 col-md-2">
      <label className="form-label mb-0 text-muted" style={{ fontSize: '.72rem' }} htmlFor={`cl-${k}`}>{label}</label>
      <Form.Control id={`cl-${k}`} size="sm" value={filtros[k]} onChange={(e) => setFiltro(k, props.type === 'date' ? e.target.value : e.target.value.toUpperCase())} {...props} />
    </div>
  );

  const sel = modal?.linea;
  return (
    <div className="small">
      <div className="row g-2 mb-2">
        {campo('fecha_inicial', 'Fecha inicial', { type: 'date' })}
        {campo('fecha_final', 'Fecha final', { type: 'date' })}
        {campo('semana', 'Semana', { list: 'cl-semanas' })}
        {campo('booking', 'Booking')}
        {campo('contenedor', 'Contenedor')}
        {campo('producto', 'Producto')}
        {puedeConfig && (
          <div className="col-auto d-flex align-items-end">
            <button type="button" className="btn btn-link p-0 mb-1" aria-label="Configuracion" title="Seriales que se ingresan y se ven"
              onClick={() => { setSelArt(articulos); setErrorConfig(''); setVerConfig(true); }}>
              <FaCog style={{ color: 'rgba(0, 0, 0, 0.3)' }} size={18} />
            </button>
          </div>
        )}
        <datalist id="cl-semanas">{(options.semanas || []).map((s) => <option key={s} value={s} />)}</datalist>
      </div>
      {aviso && <div className="alert alert-secondary py-1 px-2 mb-2 d-flex">{aviso}<button type="button" className="btn-close ms-auto" style={{ fontSize: '.6rem' }} onClick={() => setAviso('')} aria-label="Cerrar" /></div>}
      <input ref={fotoRef} type="file" accept="image/*" multiple hidden onChange={subirFotos} />

      {/* Tabla con el diseno del Programador: una fila por linea; las hermanas con el mismo color. */}
      <div className="table-responsive mt-2" style={{ overflowX: 'auto', maxHeight: '75vh', overflowY: 'auto' }}>
        <table className="table table-striped table-bordered table-sm text-center align-middle mb-0"
          style={{ width: 'auto', tableLayout: 'auto', whiteSpace: 'nowrap', fontSize: '0.8rem' }}>
          <thead className="align-middle" style={{ position: 'sticky', top: 0, zIndex: 2, backgroundColor: '#fff' }}>
            <tr>
              {['N°', 'Fecha', 'Sem', 'Booking', 'Contenedor', 'Llenado', 'Producto', 'Cajas', 'Recep.', 'Dif.'].map((h) => (
                <th key={h} className="text-custom-small text-center text-white bg-secondary" style={compactCellStyle}>{h}</th>
              ))}
              {/* Una columna por insumo configurado, con su serial */}
              {campos.map((f) => (
                <th key={`ins-${f.consecutivo || f.id}`} className="text-custom-small text-center" style={compactCellStyle}>{f.name}</th>
              ))}
              {['Rechazos', 'Evidencias'].map((h) => (
                <th key={h} className="text-custom-small text-center" style={compactCellStyle}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cargando && <tr><td colSpan={12 + campos.length} className="text-muted">Cargando…</td></tr>}
            {!cargando && !grupos.length && <tr><td colSpan={12 + campos.length} className="text-muted">Sin contenedores llenados con estos filtros.</td></tr>}
            {!cargando && (() => {
              // Lineas hermanas (mismo contenedor) con el mismo color pastel del Programador.
              const colores = buildContenedorColorMap(lineas);
              let n = 0;
              return grupos.flatMap((g) => g.lineas.map((x, i) => {
                const l = g.lineas[0];
                const totalRech = l.rechazos.reduce((s, r) => s + Number(r.cantidad || 0), 0);
                const fotos = Math.max(...g.lineas.map((y) => y.evidencia_total_fotos));
                const url = g.lineas.find((y) => y.evidencia_carpeta_url)?.evidencia_carpeta_url;
                const bg = colores[x.contenedor];
                // Ocupacion del contenedor: suma de cajas / capacidad de cada fruta.
                const ocupacion = g.lineas.every((y) => y.capacidad) ? g.lineas.reduce((s, y) => s + y.cajas / y.capacidad, 0) : null;
                const cs = bg ? { ...compactCellStyle, backgroundColor: bg } : compactCellStyle;
                n += 1;
                const celda = (v, cls = '') => <td className={`p-0 ${cls}`} style={cs}><div className="py-1 px-1">{v}</div></td>;
                return (
                  <tr key={x.id} style={i === 0 ? { borderTop: '2px solid #356854' } : undefined}>
                    {celda(n)}
                    {celda(String(x.fecha || '').slice(0, 10))}
                    {celda(x.semana)}
                    {celda(x.booking)}
                    <td className="p-0" style={cs}>
                      <div className="py-1 px-1">
                        <div className="fw-semibold">{x.contenedor}</div>
                        {ocupacion != null && (
                          <div className="d-flex align-items-center gap-1" title={`Ocupación: ${Math.round(ocupacion * 100)}%`}>
                            <div className="progress flex-grow-1" style={{ height: 4, minWidth: 50, backgroundColor: 'rgba(0,0,0,.08)' }}>
                              <div className={`progress-bar ${ocupacion > 1.001 ? 'bg-danger' : ocupacion >= 0.999 ? 'bg-success' : 'bg-warning'}`} style={{ width: `${Math.min(100, ocupacion * 100)}%` }} />
                            </div>
                            <span className="text-muted" style={{ fontSize: '.65rem' }}>{Math.round(ocupacion * 100)}%</span>
                          </div>
                        )}
                      </div>
                    </td>
                    {celda(x.llenado)}
                    {celda(x.producto)}
                    {celda(fmt(x.cajas))}
                    {celda(x.recepcionado == null ? <span className="text-muted" title="No pasó por Recepción Puerto">—</span> : fmt(x.recepcionado))}
                    {(() => {
                      if (x.recepcionado == null) return celda(<span className="text-muted">—</span>);
                      const dif = x.cajas - x.recepcionado;
                      return celda(<span className={dif ? 'text-danger fw-semibold' : 'text-success'} title="Cajas en el Listado menos cajas recepcionadas">{dif > 0 ? `+${fmt(dif)}` : fmt(dif)}</span>);
                    })()}
                    {campos.map((f) => {
                      const cod = String(f.consecutivo || f.id);
                      const valores = [...new Set(l.seriales.filter((s) => String(s.cons_producto) === cod).map((s) => s.serial))];
                      return (
                        <td key={`ins-${cod}`} className="p-0" style={cs}>
                          <button type="button" className="btn btn-link btn-sm p-0 px-1 text-decoration-none text-dark" title={valores.length ? valores.join(', ') : `Asignar ${f.name}`} onClick={() => abrir('seriales', l)}>
                            {valores.length ? valores.join(', ') : <FaPlus size={10} className="text-success" />}
                          </button>
                        </td>
                      );
                    })}
                    <td className="p-0" style={cs}>
                      <button type="button" className={`btn btn-link btn-sm p-0 text-decoration-none ${totalRech ? 'text-danger fw-semibold' : ''}`} title={l.rechazos.map((r) => `${r.finca || r.cod_productor || 'Sin finca'} · ${r.producto || ''} ${fmt(r.cantidad)} · ${r.motivo || ''}`).join('\n') || 'Asignar rechazos'} onClick={() => abrir('rechazos', l)}>
                        {totalRech ? fmt(totalRech) : <FaPlus size={10} className="text-success" />}
                      </button>
                    </td>
                    {i === 0 && (
                    <td className="p-0" style={{ ...cs, verticalAlign: 'middle' }} rowSpan={g.lineas.length}>
                      <div className="d-flex align-items-center justify-content-center gap-2 px-1">
                        <button type="button" className={`btn btn-link btn-sm p-0 ${fotos ? 'text-success' : 'text-secondary'}`} disabled={subiendo === g.id_contenedor} onClick={() => elegirFotos(l)} aria-label="Subir evidencias" title="Subir fotos">
                          <FaCamera />
                        </button>
                        {fotos > 0 && (url
                          ? <a href={url} target="_blank" rel="noreferrer" className="text-success text-decoration-none" title="Ver carpeta">{fotos} <FaExternalLinkAlt size={9} /></a>
                          : <span className="text-success">{fotos}</span>)}
                        {subiendo === g.id_contenedor && <span className="text-muted">…</span>}
                      </div>
                    </td>
                    )}
                  </tr>
                );
              }));
            })()}
          </tbody>
        </table>
      </div>

      <Modal show={Boolean(modal)} onHide={() => !guardando && setModal(null)} centered size={modal?.tipo === 'rechazos' ? 'lg' : undefined} fullscreen="sm-down" scrollable>
        <Modal.Header closeButton className="py-2">
          <div className="small">
            <span className="fw-semibold">{modal?.tipo === 'rechazos' ? 'Rechazos' : 'Seriales'} · {sel?.contenedor}</span>
            <span className="text-muted"> · {sel?.booking} · {sel?.semana}</span>
          </div>
        </Modal.Header>
        <Modal.Body className="small">
          {modal?.tipo === 'seriales' && (
            <>
              {sel && unicos(sel.seriales).length > 0 && (
                <div className="text-muted mb-2" style={{ fontSize: '.72rem' }}>Registrados: {unicos(sel.seriales).map((s) => s.serial).join(', ')}</div>
              )}
              {campos.length ? campos.map((f) => (
                <div className="d-flex align-items-center gap-2 mb-1" key={f.consecutivo || f.id}>
                  <span className="text-muted" style={{ width: '40%' }}>{f.name}</span>
                  <Form.Control size="sm" value={seriales[f.consecutivo || f.id] || ''} aria-label={f.name}
                    onChange={(e) => setSeriales((s) => ({ ...s, [f.consecutivo || f.id]: e.target.value.toUpperCase() }))} />
                </div>
              )) : <div className="text-muted">No hay seriales configurados.</div>}
            </>
          )}

          {modal?.tipo === 'rechazos' && (() => {
            const esAdmin = user?.id_rol === 'Super administrador';
            const total = rechazos.filter((r) => !r.quitar).reduce((s, r) => s + (Number(r.cajas) || 0), 0);
            return (
              <>
                <div className="row g-1 d-none d-md-flex text-muted mb-1" style={{ fontSize: '.7rem' }}>
                  <div className="col-md-3">Finca</div><div className="col-md-2">Pallet</div><div className="col-md-3">Producto</div><div className="col-md-2">Motivo</div><div className="col-md-1 text-end">Cant.</div>
                </div>
                {rechazos.map((r) => (
                  <div key={r.k} title={r.aprobado ? 'Rechazo aprobado: no se puede editar ni eliminar' : undefined} className={`row g-1 align-items-center mb-1 ${r.quitar ? 'opacity-50 text-decoration-line-through' : ''}`}>
                    <div className="col-12 col-md-3">
                      <Form.Select size="sm" value={r.cod_productor} disabled={r.quitar || r.aprobado} onChange={(e) => setFila(r.k, 'cod_productor', e.target.value)} aria-label="Finca">
                        <option value="">Finca</option>
                        {(options.almacenes || []).map((a) => <option key={idDe(a)} value={a.consecutivo}>{a.consecutivo} · {a.nombre}</option>)}
                      </Form.Select>
                    </div>
                    <div className="col-6 col-md-2"><Form.Control size="sm" placeholder="Pallet" disabled={r.quitar || r.aprobado} value={r.pallet} onChange={(e) => setFila(r.k, 'pallet', e.target.value)} aria-label="Pallet" /></div>
                    <div className="col-6 col-md-3">
                      <Form.Select size="sm" value={r.producto} disabled={r.quitar || r.aprobado} onChange={(e) => setFila(r.k, 'producto', e.target.value)} aria-label="Producto">
                        <option value="">Producto</option>
                        {(options.productos || []).map((p) => <option key={idDe(p)} value={idDe(p)}>{p.nombre}</option>)}
                      </Form.Select>
                    </div>
                    <div className="col-6 col-md-2">
                      <Form.Select size="sm" value={r.motivo} disabled={r.quitar || r.aprobado} onChange={(e) => setFila(r.k, 'motivo', e.target.value)} aria-label="Motivo">
                        <option value="">Motivo</option>
                        {(options.motivosRechazo || []).map((m) => <option key={idDe(m)} value={idDe(m)}>{m.motivo_rechazo}</option>)}
                      </Form.Select>
                    </div>
                    <div className="col-4 col-md-1"><Form.Control size="sm" type="number" inputMode="numeric" min="1" placeholder="0" className="text-end" disabled={r.quitar || r.aprobado} value={r.cajas} onChange={(e) => setFila(r.k, 'cajas', e.target.value)} aria-label="Cantidad" /></div>
                    <div className="col-2 col-md-1 text-center">
                      {r.aprobado && <FaLock size={11} className="text-muted" title="Aprobado" />}
                      {(!r.id || (esAdmin && !r.aprobado)) && (
                        <Button size="sm" variant="link" className="text-muted p-0" aria-label={r.quitar ? 'Deshacer' : 'Quitar'} title={r.quitar ? 'Deshacer' : 'Quitar'}
                          onClick={() => (r.id ? setFila(r.k, 'quitar', !r.quitar) : setRechazos((p) => p.filter((x) => x.k !== r.k)))}>
                          {r.quitar ? <FaUndo size={11} /> : <FaTrashAlt size={12} />}
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
                <div className="d-flex align-items-center mt-1">
                  <Button size="sm" variant="link" className="p-0 text-decoration-none" onClick={() => setRechazos((p) => [...p, filaVacia()])}><FaPlus size={10} className="me-1" />Agregar rechazo</Button>
                  <span className="ms-auto text-muted">Total: <b className="text-dark">{fmt(total)}</b> cajas</span>
                </div>
              </>
            );
          })()}
          {error && <div className="alert alert-danger py-1 px-2 mt-2 mb-0">{error}</div>}
        </Modal.Body>
        <Modal.Footer className="py-2 gap-2">
          <Button size="sm" variant="outline-secondary" disabled={guardando} onClick={() => setModal(null)}>Cancelar</Button>
          <Button size="sm" variant="success" className="px-4" disabled={guardando} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar'}</Button>
        </Modal.Footer>
      </Modal>

      <Modal show={verConfig} onHide={() => setVerConfig(false)} centered size="sm">
        <Modal.Header closeButton className="py-2"><span className="small fw-semibold">Seriales permitidos</span></Modal.Header>
        <Modal.Body className="small">
          <div className="text-muted mb-2" style={{ fontSize: '.72rem' }}>Artículos cuyos seriales se ingresan y se ven. Sin selección: los de Llenado para ingresar y todos para ver.</div>
          <div className="border rounded px-2 py-1" style={{ maxHeight: '45vh', overflowY: 'auto' }}>
            {disponibles.map((d) => (
              <Form.Check key={d.consecutivo} id={`cl-art-${d.consecutivo}`} label={d.name} checked={selArt.includes(d.consecutivo)}
                onChange={(e) => setSelArt((s) => (e.target.checked ? [...s, d.consecutivo] : s.filter((x) => x !== d.consecutivo)))} />
            ))}
          </div>
          {errorConfig && <div className="alert alert-danger py-1 px-2 mt-2 mb-0">{errorConfig}</div>}
        </Modal.Body>
        <Modal.Footer className="py-2">
          <Button size="sm" variant="outline-secondary" onClick={() => setVerConfig(false)}>Cancelar</Button>
          <Button size="sm" variant="success" onClick={guardarConfig}>Guardar</Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}
