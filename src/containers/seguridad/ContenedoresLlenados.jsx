import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { Button, Form, Modal } from 'react-bootstrap';
import { FaCamera, FaCheck, FaCog, FaTimes, FaPlus, FaLock, FaTrashAlt, FaUndo } from 'react-icons/fa';
import { actualizarRechazo, eliminarRechazo } from '@services/api/rechazos';
import { encontrarModulo } from '@services/api/configuracion';
import { useAuth } from '@hooks/useAuth';
import endPoints from '@services/api';
import { registrarLlenado } from '@services/api/llenadoPuerto';
import { listarEvidencias, subirEvidencias } from '@services/api/googleDrive';
import Paginacion from '@components/shared/Tablas/Paginacion';
import ProgramadorEvidenceModal from '@containers/programacion/ProgramadorEvidenceModal';
import VerEvidenciasModal from '@containers/programacion/VerEvidenciasModal';
import { buildContenedorColorMap } from '@containers/programacion/programadorUtils';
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
const POR_PAGINA = 20;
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
  const [pagina, setPagina] = useState(1);
  useEffect(() => setPagina(1), [filtros]);
  const [cargando, setCargando] = useState(false);
  const [modal, setModal] = useState(null); // { tipo: 'seriales' | 'rechazos', linea }
  const [rechazos, setRechazos] = useState([]);
  const [seriales, setSeriales] = useState({});
  const [guardando, setGuardando] = useState(false);
  const [validar, setValidar] = useState(false); // marca en rojo los campos faltantes
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [subiendo, setSubiendo] = useState(null);
  // Booking manual por contenedor.
  // Edicion en la celda: { campo: 'booking' | 'contenedor', id: linea, valor, opciones, error, guardando }
  const [ed, setEd] = useState(null);
  // Frutas programadas (Programacion de corte) para la semana del contenedor; cache por semana/fecha.
  const [frutasSem, setFrutasSem] = useState({});
  const claveSem = (x) => `${x?.semana || ''}|${String(x?.fecha || '').slice(0, 10)}`;
  const cargarFrutas = async (x) => {
    const k = claveSem(x);
    if (frutasSem[k]) return;
    try {
      const r = await axios.get(`${endPoints.recepcionPuerto}/llenados/frutas`, { params: { semana: x.semana || '', fecha: String(x.fecha || '').slice(0, 10) } });
      setFrutasSem((m) => ({ ...m, [k]: r.data?.frutas || [] }));
    } catch { setFrutasSem((m) => ({ ...m, [k]: [] })); }
  };
  // La fruta actual siempre aparece, aunque no este programada.
  const frutasDe = (x, actual) => {
    const lista = frutasSem[claveSem(x)] || [];
    return actual && !lista.some((p) => String(p.id) === String(actual.id)) ? [actual, ...lista] : lista;
  };
  const editar = (campo, x) => { if (campo === 'producto') cargarFrutas(x); return setEd({ campo, id: x.id, ids: x.ids || [x.id], id_contenedor: x.id_contenedor, valor: campo === 'contenedor' ? x.contenedor : campo === 'cajas' ? String(x.cajas ?? '') : '', opciones: [], error: '' }); };
  const buscarBk = async (texto) => {
    setEd((b) => ({ ...b, valor: texto, error: '' }));
    if (texto.trim().length < 2) { setEd((b) => ({ ...b, opciones: [] })); return; }
    try {
      // Solo bookings con las frutas del contenedor en la Programacion de corte.
      const productos = [...new Set(lineas.filter((l) => l.id_contenedor === ed?.id_contenedor).map((l) => l.id_producto))].join(',');
      const r = await axios.get(`${endPoints.recepcionPuerto}/embarques`, { params: { q: texto.trim(), productos } });
      setEd((b) => (b && b.valor === texto ? { ...b, opciones: r.data?.embarques || [] } : b));
    } catch (er) { setEd((b) => ({ ...b, error: er?.response?.data?.message || 'No fue posible buscar.' })); }
  };
  const guardarEd = async (payload) => {
    setEd((b) => ({ ...b, guardando: true, error: '' }));
    try {
      if (ed.campo === 'booking') await axios.put(`${endPoints.recepcionPuerto}/llenados/booking`, { id_contenedor: ed.id_contenedor, ...payload });
      else if (ed.campo === 'nueva') {
        if (!ed.producto || !(Number(ed.cajas) > 0)) throw Object.assign(new Error(), { response: { data: { message: 'Elija la fruta y las cajas.' } } });
        await axios.post(`${endPoints.recepcionPuerto}/llenados/producto`, { id_contenedor: ed.id_contenedor, id_producto: Number(ed.producto), cajas: Number(ed.cajas) });
      } else if (ed.campo === 'cajas') await axios.put(`${endPoints.recepcionPuerto}/llenados/cajas`, { ids: ed.ids, cajas: Number(ed.valor) });
      else if (ed.campo === 'producto') await axios.put(`${endPoints.recepcionPuerto}/llenados/producto`, { ids: ed.ids, ...payload });
      else await axios.put(`${endPoints.recepcionPuerto}/llenados/contenedor`, { id_contenedor: ed.id_contenedor, contenedor: ed.valor.trim().toUpperCase() });
      setEd(null);
      cargar();
    } catch (er) { setEd((b) => ({ ...b, guardando: false, error: er?.response?.data?.message || 'No fue posible guardar.' })); }
  };
  const quitarFruta = async (x) => {
    if (!window.confirm(`¿Quitar ${x.producto} (${fmt(x.cajas)} cajas) del contenedor ${x.contenedor}?`)) return;
    try {
      await axios.post(`${endPoints.recepcionPuerto}/llenados/producto/quitar`, { ids: x.ids || [x.id] });
      cargar();
    } catch (er) { setAviso(er?.response?.data?.message || 'No fue posible quitar la fruta.'); }
  };
  const [verFotos, setVerFotos] = useState(null); // { linea, fotos, loading, error }

  const abrirFotos = async (linea, carpetaId) => {
    setVerFotos({ linea, fotos: [], loading: true, error: null });
    if (!carpetaId) { setVerFotos({ linea, fotos: [], loading: false, error: 'No hay carpeta de evidencias registrada para este contenedor.' }); return; }
    try {
      const res = await listarEvidencias(carpetaId);
      setVerFotos({ linea, fotos: res?.data || [], loading: false, error: null });
    } catch (e) {
      setVerFotos({ linea, fotos: [], loading: false, error: e.message || 'No se pudieron cargar las evidencias.' });
    }
  };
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

  // Filtro predeterminado: el dia del ultimo registro. Se carga la tabla despues de conocerlo.
  const [listo, setListo] = useState(false);
  useEffect(() => {
    axios.get(`${endPoints.recepcionPuerto}/llenados/ultima-fecha`)
      .then((r) => { const f = r.data?.fecha; if (f) setFiltros((x) => ({ ...x, fecha_inicial: f })); })
      .catch(() => {})
      .finally(() => setListo(true));
  }, []);

  useEffect(() => {
    if (!listo) return undefined;
    const t = setTimeout(cargar, 350);
    return () => clearTimeout(t);
  }, [cargar, listo]);

  // Al recargar, la ventana abierta toma los datos nuevos de su contenedor.
  useEffect(() => {
    setModal((m) => {
      if (!m) return m;
      const nueva = (lineas.find((x) => x.id === m.linea.id) || lineas.find((x) => x.id_contenedor === m.linea.id_contenedor));
      return nueva ? { ...m, linea: nueva } : m;
    });
  }, [lineas]);

  // Fila nueva con la finca de origen y la fruta de la linea en la que se hizo clic.
  const filaNueva = (linea) => {
    const nombre = String(linea?.finca_origen || '').split(',')[0].trim().toUpperCase();
    const finca = nombre ? (options.almacenes || []).find((a) => String(a.nombre || '').trim().toUpperCase() === nombre) : null;
    return { ...filaVacia(), cod_productor: finca?.consecutivo || '', producto: linea?.id_producto ? String(linea.id_producto) : '' };
  };

  const abrir = (tipo, linea) => {
    setModal({ tipo, linea });
    setValidar(false);
    // Los rechazos guardados se cargan en las mismas filas editables; si no hay, una fila vacia.
    // Solo los rechazos de la fruta de la linea (los de una fruta que ya no esta en el contenedor van con la primera).
    const frutasCont = new Set(lineas.filter((y) => y.id_contenedor === linea.id_contenedor).map((y) => String(y.id_producto)));
    const primera = lineas.find((y) => y.id_contenedor === linea.id_contenedor);
    const deLaLinea = (r) => String(r.id_producto) === String(linea.id_producto)
      || (!frutasCont.has(String(r.id_producto)) && primera && String(primera.id_producto) === String(linea.id_producto));
    const guardados = (linea.rechazos || []).filter(deLaLinea).map((r) => ({
      k: `r-${r.id}`, id: r.id, aprobado: Boolean(r.aprobado), quitar: false,
      cod_productor: r.cod_productor || '', pallet: r.pallet || '', producto: String(r.id_producto || ''),
      motivo: String(r.id_motivo_de_rechazo || ''), cajas: String(r.cantidad ?? ''), original: r,
    }));
    setRechazos(tipo === 'rechazos' ? (guardados.length ? guardados : [filaNueva(linea)]) : []);
    setSeriales({});
    setError('');
  };

  // Rechazos: los guardados que cambiaron se actualizan, los marcados se eliminan y los nuevos se crean.
  const guardarRechazos = async () => {
    const { linea } = modal;
    const activos = rechazos.filter((r) => !r.quitar && (r.id || r.cajas || r.motivo));
    const faltantes = activos.map((r) => [!r.motivo && 'motivo', !(Number(r.cajas) > 0) && 'cantidad'].filter(Boolean));
    if (faltantes.some((f) => f.length)) {
      setValidar(true);
      setError(faltantes.map((f, i) => (f.length ? `Fila ${i + 1}: falta ${f.join(', ')}.` : '')).filter(Boolean).join(' '));
      return;
    }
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
    const rech = tipo === 'rechazos' ? rechazos.filter((r) => r.cajas || r.motivo) : [];
    if (rech.some((r) => !r.motivo || !(Number(r.cajas) > 0))) { setError('Cada rechazo necesita motivo y cantidad.'); return; }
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

  // Subida de evidencias en ventana: tomar foto con la camara o elegir de la galeria.
  const [subir, setSubir] = useState(null); // { linea, files, results }
  const elegirFotos = (linea) => {
    if (!carpetaEvidencias) { setAviso('La carpeta de evidencias del Listado no está configurada.'); return; }
    setSubir({ linea, files: [], results: null });
  };
  const agregarArchivos = (e) => {
    const nuevos = Array.from(e.target.files || []);
    e.target.value = '';
    setSubir((s) => (s ? { ...s, files: [...s.files, ...nuevos].slice(0, 20) } : s));
  };
  const subirFotos = async () => {
    const { linea, files } = subir || {};
    if (!linea || !files?.length) return;
    setSubiendo(linea.id_contenedor);
    try {
      const fd = new FormData();
      fd.append('listado_id', linea.id);
      fd.append('semana', linea.semana || '');
      fd.append('fecha', String(linea.fecha || '').slice(0, 10) || hoy());
      fd.append('item', linea.contenedor);
      fd.append('finca_destino', linea.llenado || '');
      fd.append('carpetaID', carpetaEvidencias);
      files.forEach((f) => fd.append('fotos', f));
      const r = await subirEvidencias(fd);
      if (r?.offline) {
        setAviso(`Sin internet: ${files.length} foto(s) se subirán al volver la conexión.`);
        setSubir(null);
      } else {
        setSubir((s) => (s ? { ...s, results: { totalFotos: files.length, ...(r?.data || r || {}) } } : s));
      }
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
  // Dentro del contenedor, una sola linea por fruta (sin separar por finca de origen): cajas y recepcionado sumados.
  grupos.forEach((g) => {
    const porFruta = new Map();
    g.lineas.forEach((l) => {
      const k = String(l.id_producto);
      const a = porFruta.get(k);
      if (!a) { porFruta.set(k, { ...l, ids: [l.id] }); return; }
      a.ids.push(l.id);
      a.cajas = Number(a.cajas || 0) + Number(l.cajas || 0);
      a.recepcionado = a.recepcionado == null && l.recepcionado == null ? null : Number(a.recepcionado || 0) + Number(l.recepcionado || 0);
      a.finca_origen = a.finca_origen === l.finca_origen ? a.finca_origen : '';
    });
    g.lineas = [...porFruta.values()];
  });

  // Paginacion por contenedor.
  const totalPaginas = Math.max(1, Math.ceil(grupos.length / POR_PAGINA));
  const pag = Math.min(pagina, totalPaginas);

  const campo = (k, label, props = {}) => (
    <div className="col-6 col-md-2">
      <label className="form-label mb-0 text-muted" style={{ fontSize: '.82rem' }} htmlFor={`cl-${k}`}>{label}</label>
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
        <datalist id="cl-semanas">{(options.semanas || []).map((s) => <option key={s} value={s} />)}</datalist>
        {puedeConfig && (
          <div className="col-auto d-flex align-items-end">
            <button type="button" className="btn btn-link p-0 mb-1" aria-label="Configuracion" title="Seriales que se ingresan y se ven"
              onClick={() => { setSelArt(articulos); setErrorConfig(''); setVerConfig(true); }}>
              <FaCog style={{ color: 'rgba(0, 0, 0, 0.3)' }} size={18} />
            </button>
          </div>
        )}
      </div>
      {aviso && <div className="alert alert-secondary py-1 px-2 mb-2 d-flex">{aviso}<button type="button" className="btn-close ms-auto" style={{ fontSize: '.6rem' }} onClick={() => setAviso('')} aria-label="Cerrar" /></div>}

      <style>{'.celda-fruta{position:relative}.celda-fruta .acc-fruta{position:absolute;right:2px;top:50%;transform:translateY(-50%);opacity:0;transition:opacity .15s}'
        + '.celda-fruta:hover .acc-fruta{opacity:1}.acc-fruta button{color:#adb5bd}.acc-fruta button:hover{color:#dc3545}'
        + '.btn-agregar-fruta{position:absolute;left:2px;top:50%;transform:translateY(-50%);color:#198754!important}'
        + '.tarjetas-llenados .celda-input{border:0!important;border-radius:0!important;box-shadow:none!important;background:transparent!important;color:inherit!important;width:100%;min-height:26px;padding:2px 4px!important}'
        + '.tarjetas-llenados .celda-input:focus{outline:2px solid #86b7fe;outline-offset:-2px}.tarjetas-llenados .celda-input.is-invalid{outline:2px solid #dc3545;outline-offset:-2px}'}</style>
      {/* Tabla con el diseno del Programador: una fila por linea; las hermanas con el mismo color. */}
      {/* Una tarjeta por contenedor (movil y escritorio); campos editables con clic */}
      {cargando && !lineas.length && <div className="text-muted small text-center py-3">Cargando…</div>}
      {!cargando && !grupos.length && <div className="text-muted small text-center py-3">Sin contenedores llenados con estos filtros.</div>}
      <div className="row row-cols-1 row-cols-md-2 row-cols-xl-3 g-2 mt-1 tarjetas-llenados">
        {(() => {
          const colores = buildContenedorColorMap(lineas);
          return grupos.slice((pag - 1) * POR_PAGINA, pag * POR_PAGINA).map((g, gi) => {
            const l = g.lineas[0];
            const x0 = l;
            const fotos = Math.max(...g.lineas.map((y) => y.evidencia_total_fotos || 0));
            const ocupacion = g.lineas.every((y) => y.capacidad) ? g.lineas.reduce((s, y) => s + y.cajas / y.capacidad, 0) : null;
            const incompleto = ocupacion != null && Math.abs(ocupacion - 1) > 0.0005;
            const agregando = ed?.campo === 'nueva' && ed.id_contenedor === g.id_contenedor;
            const lineaDe = (r) => (g.lineas.find((y) => String(y.id_producto) === String(r.id_producto)) || g.lineas[0]).id;
            return (
              <div key={`m-${g.id_contenedor}`} className="col">
              <div className="border rounded bg-white small h-100 d-flex flex-column">
                {/* Encabezado: N°, contenedor (editable), fecha y semana */}
                <div className="d-flex align-items-center gap-2 px-2 py-1 bg-dark text-white rounded-top">
                  <span className="text-white-50">{(pag - 1) * POR_PAGINA + gi + 1}</span>
                  {(() => { const x = x0; return (
                  <div className="flex-grow-1" style={{ cursor: 'text', minWidth: 0 }} onClick={() => ed?.id !== x.id && editar('contenedor', x)} role="presentation" title="Clic para corregir el contenedor">
                    {ed?.id === x.id && ed.campo === 'contenedor' ? (
                      <div>
                        <input className={`form-control celda-input fw-bold text-white ${ed.error ? 'is-invalid' : ''}`} style={{ fontSize: 'inherit' }} value={ed.valor} maxLength={11}
                          ref={(el) => el && !ed.enfocado && (el.focus(), setEd((b) => ({ ...b, enfocado: true })))}
                          disabled={ed.guardando} onChange={(e) => setEd((b) => ({ ...b, valor: e.target.value.toUpperCase(), error: '' }))}
                          onKeyDown={(e) => { if (e.key === 'Escape') setEd(null); if (e.key === 'Enter') e.currentTarget.blur(); }}
                          onBlur={() => (ed.valor.trim().toUpperCase() !== x.contenedor && !ed.guardando ? guardarEd() : setEd((b) => (b && b.id === x.id && !b.guardando && !b.error ? null : b)))} />
                        {ed.error && <div className="text-danger" style={{ fontSize: '.7rem' }}>{ed.error}</div>}
                      </div>
                    ) : (
                    <div className="py-1 px-1">
                      <div className="fw-bold" style={{ fontSize: '.95rem' }}
                        title={ocupacion != null ? `Ocupación: ${Math.round(ocupacion * 1000) / 10}%${ocupacion < 1 ? ' (faltan cajas)' : ocupacion > 1 ? ' (sobran cajas)' : ''}` : 'Sin capacidad configurada en Combos'}>{x.contenedor}</div>
                    </div>
                    )}
                  </div>
                  ); })()}
                  <span className="ms-auto text-white-50 text-nowrap">{String(l.fecha || '').slice(5, 10)} · {l.semana || '—'}</span>
                  {colores[l.contenedor] && <span className="rounded-circle" style={{ width: 10, height: 10, backgroundColor: colores[l.contenedor] }} />}
                </div>
                {/* Booking (editable), linea y destino */}
                {(() => { const x = x0; return (
                <div className="row g-0 px-2 py-1 border-bottom bg-light">
                  <div className="col-5" style={{ position: 'relative', cursor: 'text' }} onClick={() => ed?.id !== x.id && editar('booking', x)} role="presentation" title="Clic para asignar el Booking">
                    <div className="text-muted" style={{ fontSize: '.68rem' }}>Booking</div>
                  {ed?.id === x.id && ed.campo === 'booking' ? (
                    <>
                      <input className="form-control celda-input" style={{ fontSize: 'inherit' }} value={ed.valor} placeholder="Booking o semana"
                        ref={(el) => el && document.activeElement !== el && !ed.enfocado && (el.focus(), setEd((b) => ({ ...b, enfocado: true })))}
                        disabled={ed.guardando} onChange={(e) => buscarBk(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Escape') setEd(null); if (e.key === 'Enter' && ed.opciones[0]) guardarEd({ id_embarque: ed.opciones[0].id }); }}
                        onBlur={() => setTimeout(() => setEd((b) => (b && b.id === x.id && !b.guardando ? null : b)), 200)} />
                      {(ed.opciones.length > 0 || ed.error || (x.booking && !x.predeterminado)) && (
                        <div className="list-group shadow-sm text-start" style={{ position: 'absolute', zIndex: 20, left: 0, top: '100%', minWidth: 260 }}>
                          {ed.opciones.map((o) => (
                            <button key={o.id} type="button" className="list-group-item list-group-item-action py-1 px-2 small" onMouseDown={(e) => e.preventDefault()} onClick={() => guardarEd({ id_embarque: o.id })}>
                              <span className="fw-semibold">{o.booking}</span><span className="text-muted"> · {o.semana} · {o.linea || '—'} · {o.destino || '—'}</span>
                            </button>
                          ))}
                          {x.booking && !x.predeterminado && (
                            <button type="button" className="list-group-item list-group-item-action py-1 px-2 small text-danger" onMouseDown={(e) => e.preventDefault()} onClick={() => guardarEd({ id_embarque: null })}>Volver a predeterminado</button>
                          )}
                          {ed.error && <div className="list-group-item py-1 px-2 small text-danger">{ed.error}</div>}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="py-1 fw-semibold">{x.predeterminado || !x.booking ? <span className="text-muted fst-italic fw-normal">Predeterminado</span> : x.booking}</div>
                  )}
                  </div>
                  <div className="col-3"><div className="text-muted" style={{ fontSize: '.68rem' }}>Línea</div><div className="py-1 fw-semibold">{l.linea || '—'}</div></div>
                  <div className="col-4"><div className="text-muted" style={{ fontSize: '.68rem' }}>Destino</div><div className="py-1 fw-semibold text-truncate">{l.destino || '—'}</div></div>
                </div>
                ); })()}
                {/* Una fila por fruta: fruta y cajas editables, rechazos */}
                <div className="d-flex gap-2 px-2 pt-1 text-muted" style={{ fontSize: '.68rem' }}>
                  <span className="flex-grow-1 ps-4">Fruta</span><span className="text-end" style={{ width: 70 }}>Cajas</span><span className="text-center" style={{ width: 60 }}>Rechazos</span>
                </div>
                {g.lineas.map((x, i) => {
                  const rech = l.rechazos.filter((r) => lineaDe(r) === x.id);
                  const totalRech = rech.reduce((s, r) => s + Number(r.cantidad || 0), 0);
                  return (
                    <div key={`mf-${x.id}`} className="d-flex align-items-center gap-2 px-2 border-bottom">
                      <div className="flex-grow-1" style={{ cursor: 'pointer', minWidth: 0 }} onClick={() => ed?.id !== x.id && editar('producto', x)} role="presentation" title="Clic para cambiar la fruta">
                  {ed?.id === x.id && ed.campo === 'producto' ? (
                    <div>
                      <select className={`form-select celda-input ${ed.error ? 'is-invalid' : ''}`} style={{ fontSize: 'inherit' }} defaultValue={String(x.id_producto)} disabled={ed.guardando}
                        ref={(el) => el && !ed.enfocado && (el.focus(), setEd((b) => ({ ...b, enfocado: true })))}
                        onChange={(e) => e.target.value !== String(x.id_producto) && guardarEd({ id_producto: Number(e.target.value) })}
                        onKeyDown={(e) => e.key === 'Escape' && setEd(null)}
                        onBlur={() => setEd((b) => (b && b.id === x.id && !b.guardando && !b.error ? null : b))}>
                        {frutasDe(x, { id: x.id_producto, nombre: x.producto }).map((p) => <option key={p.id} value={String(p.id)}>{p.nombre}</option>)}
                      </select>
                      {ed.error && <div className="text-danger" style={{ fontSize: '.7rem' }}>{ed.error}</div>}
                    </div>
                  ) : (
                    <>
                      <div className="py-1 ps-4 pe-4 celda-fruta text-start">
                        {x.producto}
                        {i === g.lineas.length - 1 && !agregando && (
                          <button type="button" className="btn btn-link btn-sm p-0 lh-1 btn-agregar-fruta" title="Agregar fruta" aria-label="Agregar fruta"
                            onClick={(e) => { e.stopPropagation(); cargarFrutas(g.lineas[0]); setEd({ campo: 'nueva', id: `n-${g.id_contenedor}`, id_contenedor: g.id_contenedor, producto: '', cajas: '', error: '' }); }}>
                            <FaPlus size={10} />
                          </button>
                        )}
                        {g.lineas.length > 1 && (
                          <span className="acc-fruta">
                            <button type="button" className="btn btn-link btn-sm p-0 lh-1" title="Quitar fruta" aria-label="Quitar fruta"
                              onClick={(e) => { e.stopPropagation(); quitarFruta(x); }}><FaTrashAlt size={10} /></button>
                          </span>
                        )}
                      </div>
                    </>
                  )}
                      </div>
                      <div style={{ width: 70, cursor: 'text' }} className="text-end" onClick={() => ed?.id !== x.id && editar('cajas', x)} role="presentation" title="Clic para editar las cajas">
                  {ed?.id === x.id && ed.campo === 'cajas' ? (
                    <div>
                      <input type="number" min="1" className={`form-control celda-input ${ed.error ? 'is-invalid' : ''}`} style={{ fontSize: 'inherit' }} value={ed.valor} disabled={ed.guardando} aria-label="Cajas"
                        ref={(el) => el && !ed.enfocado && (el.focus(), el.select(), setEd((b) => ({ ...b, enfocado: true })))}
                        onChange={(e) => setEd((b) => ({ ...b, valor: e.target.value, error: '' }))}
                        onKeyDown={(e) => { if (e.key === 'Escape') setEd(null); if (e.key === 'Enter') e.currentTarget.blur(); }}
                        onBlur={() => (Number(ed.valor) !== Number(x.cajas) && !ed.guardando ? guardarEd() : setEd((b) => (b && b.id === x.id && !b.guardando && !b.error ? null : b)))} />
                      {ed.error && <div className="text-danger" style={{ fontSize: '.7rem' }}>{ed.error}</div>}
                    </div>
                  ) : <div className="py-1 px-1"><span className={incompleto ? 'text-danger fw-semibold' : ''} title={incompleto ? `El contenedor ${ocupacion < 1 ? 'no llega a' : 'pasa'} su capacidad máxima (${Math.round(ocupacion * 1000) / 10}%)` : ''}>{fmt(x.cajas)}</span></div>}
                      </div>
                      <button type="button" className={`btn btn-link btn-sm p-0 text-decoration-none text-nowrap ${totalRech ? 'text-danger fw-semibold' : 'text-secondary'}`} style={{ width: 60 }}
                        title={rech.map((r) => `${r.finca || r.cod_productor || 'Sin finca'} · ${fmt(r.cantidad)} · ${r.motivo || ''}`).join('\n') || 'Asignar rechazos'} onClick={() => abrir('rechazos', x)}>
                        {totalRech ? `${fmt(totalRech)} rech.` : <><FaPlus size={9} className="me-1" />Rech.</>}
                      </button>
                    </div>
                  );
                })}
                {agregando && (
                  <div className="d-flex align-items-center gap-2 px-2 border-bottom bg-light">
                    <div className="flex-grow-1">
                    <select className="form-select celda-input" style={{ fontSize: 'inherit' }} value={ed.producto} disabled={ed.guardando} aria-label="Fruta"
                      onChange={(e) => setEd((b) => ({ ...b, producto: e.target.value, error: '' }))}>
                      <option value="">Elegir fruta…</option>
                      {frutasDe(l).map((p) => <option key={p.id} value={String(p.id)}>{p.nombre}</option>)}
                      {frutasSem[claveSem(l)] && !frutasDe(l).length && <option value="" disabled>Sin frutas programadas esa semana</option>}
                    </select>
                    {ed.error && <div className="text-danger" style={{ fontSize: '.7rem' }}>{ed.error}</div>}
                    </div>
                    <div style={{ width: 70 }}>
                    <input type="number" min="1" className="form-control celda-input" style={{ fontSize: 'inherit' }} placeholder="Cajas" value={ed.cajas} disabled={ed.guardando} aria-label="Cajas"
                      onChange={(e) => setEd((b) => ({ ...b, cajas: e.target.value, error: '' }))}
                      onKeyDown={(e) => { if (e.key === 'Enter') guardarEd(); if (e.key === 'Escape') setEd(null); }} />
                    </div>
                    <div style={{ width: 60 }}>
                    <div className="d-flex justify-content-center align-items-center gap-3">
                      {ed.guardando ? <span className="spinner-border spinner-border-sm text-success" role="status" /> : (
                        <button type="button" className="btn btn-link btn-sm p-0 lh-1 text-success" title="Guardar fruta" aria-label="Guardar fruta" onClick={() => guardarEd()}><FaCheck size={13} /></button>
                      )}
                      <button type="button" className="btn btn-link btn-sm p-0 lh-1 text-secondary" title="Cancelar" aria-label="Cancelar" disabled={ed.guardando} onClick={() => setEd(null)}><FaTimes size={13} /></button>
                    </div>
                    </div>
                  </div>
                )}
                {/* Insumos del contenedor */}
                {campos.length > 0 && (
                  <button type="button" className="btn btn-link btn-sm w-100 text-start px-2 py-1 border-bottom rounded-0 text-decoration-none text-dark" onClick={() => abrir('seriales', l)}>
                    {campos.map((c) => {
                      const cod = String(c.consecutivo || c.id);
                      const valores = [...new Set(l.seriales.filter((s) => String(s.cons_producto) === cod).map((s) => s.serial))];
                      return (
                        <div key={cod} className="d-flex justify-content-between gap-2">
                          <span className="text-muted">{c.name}</span>
                          <span className="fw-semibold text-end">{valores.length ? valores.join(', ') : <span className="text-success fw-normal"><FaPlus size={9} className="me-1" />Asignar</span>}</span>
                        </div>
                      );
                    })}
                  </button>
                )}
                <div className="d-flex align-items-center px-2 py-1 mt-auto">
                  <span className="text-muted">Evidencias</span>
                  <button type="button" className={`btn btn-link btn-sm p-0 ms-auto ${fotos > 0 ? 'text-success' : 'text-secondary'}`} disabled={subiendo === g.id_contenedor}
                    onClick={() => (fotos > 0 ? abrirFotos(l, g.lineas.find((y) => y.evidencia_carpeta_id)?.evidencia_carpeta_id) : elegirFotos(l))} aria-label="Evidencias">
                    <FaCamera size={18} />
                  </button>
                </div>
              </div>
              </div>
            );
          });
        })()}
      </div>

      <Paginacion setPagination={setPagina} pagination={pag} total={grupos.length} limit={POR_PAGINA} />

      <Modal show={Boolean(modal)} onHide={() => !guardando && setModal(null)} centered size={modal?.tipo === 'rechazos' ? 'lg' : undefined} fullscreen="sm-down" scrollable>
        <Modal.Header closeButton className="py-2">
          <div className="small">
            <span className="fw-semibold">{modal?.tipo === 'rechazos' ? 'Rechazos' : 'Seriales'} · {sel?.contenedor}{modal?.tipo === 'rechazos' && modal?.linea?.producto ? ` · ${modal.linea.producto}` : ''}</span>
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
                <div className="row g-1 d-none d-md-flex text-muted fw-semibold mb-1" style={{ fontSize: '.8rem' }}>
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
                      <Form.Control size="sm" readOnly disabled aria-label="Producto" title="Se rechaza la fruta de la línea"
                        value={(options.productos || []).find((p) => String(idDe(p)) === String(r.producto))?.nombre || modal?.linea?.producto || ''} />
                    </div>
                    <div className="col-6 col-md-2">
                      <Form.Select size="sm" isInvalid={validar && !r.quitar && !r.motivo} value={r.motivo} disabled={r.quitar || r.aprobado} onChange={(e) => setFila(r.k, 'motivo', e.target.value)} aria-label="Motivo">
                        <option value="">Motivo</option>
                        {(options.motivosRechazo || []).map((m) => <option key={idDe(m)} value={idDe(m)}>{m.motivo_rechazo}</option>)}
                      </Form.Select>
                    </div>
                    <div className="col-4 col-md-1"><Form.Control size="sm" type="number" inputMode="numeric" min="1" placeholder="0" className="text-end" isInvalid={validar && !r.quitar && !(Number(r.cajas) > 0)} disabled={r.quitar || r.aprobado} value={r.cajas} onChange={(e) => setFila(r.k, 'cajas', e.target.value)} aria-label="Cantidad" /></div>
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
                  <Button size="sm" variant="link" className="p-0 text-decoration-none" onClick={() => setRechazos((p) => [...p, filaNueva(modal?.linea)])}><FaPlus size={10} className="me-1" />Agregar rechazo</Button>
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

      <VerEvidenciasModal
        show={Boolean(verFotos)}
        loading={verFotos?.loading}
        error={verFotos?.error}
        fotos={verFotos?.fotos || []}
        carpetaUrl={verFotos ? lineas.find((y) => y.id_contenedor === verFotos.linea.id_contenedor && y.evidencia_carpeta_url)?.evidencia_carpeta_url : ''}
        mostrarEnlaceDrive={user?.id_rol === 'Super administrador'}
        onClose={() => setVerFotos(null)}
        onSubirMas={() => { const l = verFotos?.linea; setVerFotos(null); if (l) elegirFotos(l); }}
      />


      <ProgramadorEvidenceModal
        show={Boolean(subir)}
        selectedProgramacion={subir ? { fecha: String(subir.linea.fecha || '').slice(0, 10), contenedorLabel: subir.linea.contenedor } : null}
        evidenceFiles={subir?.files || []}
        evidenceResults={subir?.results || null}
        uploadingEvidencia={Boolean(subiendo)}
        onClose={() => !subiendo && setSubir(null)}
        onFilesChange={agregarArchivos}
        onCameraFilesChange={agregarArchivos}
        onRemoveFile={(i) => setSubir((s) => ({ ...s, files: s.files.filter((_, k) => k !== i) }))}
        onUpload={subirFotos}
        onReset={() => setSubir((s) => ({ ...s, files: [], results: null }))}
      />
    </div>
  );
}
