import React, { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Button, Col, Form, Modal, Row } from 'react-bootstrap';
import { FaCamera, FaCheckCircle, FaCog, FaPlus, FaRegCommentDots, FaSearch, FaTrashAlt } from 'react-icons/fa';
import { MdNoteAdd } from 'react-icons/md';
import ProgramadorEvidenceModal from '@containers/programacion/ProgramadorEvidenceModal';
import { IoEyeSharp } from 'react-icons/io5';
import endPoints from '@services/api';
import ContenedoresLlenados from '@containers/seguridad/ContenedoresLlenados';
import { useAuth } from '@hooks/useAuth';
import { encontrarModulo } from '@services/api/configuracion';

// Recepcion Puerto: lineas del Programador con movimientos de puerto (configurables en la configuracion), con fecha,
// placa, conductor, fruta, cajas y seriales, y la carga de fotos de evidencia de la recepcion (Drive).

const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const fmt = (v) => Number(v || 0).toLocaleString('es-CO');

export default function RecepcionPuerto() {
  const { user } = useAuth();
  const [fechaIni, setFechaIni] = useState(hoy());
  const [fechaFin, setFechaFin] = useState(hoy());
  const [buscar, setBuscar] = useState('');
  const [estado, setEstado] = useState(''); // '' | 'con' | 'sin' fotos
  const [filas, setFilas] = useState([]);
  const [movimientos, setMovimientos] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [subiendo, setSubiendo] = useState(null); // id de la linea
  const [lineaFotos, setLineaFotos] = useState(null); // linea abierta en la ventana de fotos
  const [lineaSeriales, setLineaSeriales] = useState(null); // linea abierta en la ventana de seriales
  // Recibir: la fruta de la linea se lleva a un contenedor existente (del mismo Booking) o a uno nuevo.
  const [recibir, setRecibir] = useState(null); // { linea, contenedor, crear, productos, opciones, booking }
  const [errorRecibir, setErrorRecibir] = useState('');
  const [guardandoRecibo, setGuardandoRecibo] = useState(false);
  // Buscador dinamico de contenedores (contenedor, booking o semana).
  const [busqueda, setBusqueda] = useState('');
  const [resultados, setResultados] = useState([]);
  const [buscando, setBuscando] = useState(false);
  useEffect(() => {
    const texto = busqueda.trim();
    if (texto.length < 3) { setResultados([]); return undefined; }
    const t = setTimeout(async () => {
      setBuscando(true);
      try {
        const r = await axios.get(`${endPoints.recepcionPuerto}/buscar-contenedores`, { params: { q: texto } });
        setResultados(r.data?.contenedores || []);
      } catch {
        setResultados([]);
      } finally {
        setBuscando(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [busqueda]);

  // Configuracion
  const [vista, setVista] = useState('recepcion'); // recepcion | llenados
  const [puedeConfig, setPuedeConfig] = useState(false);
  const [modalConfig, setModalConfig] = useState(false);
  const [disponibles, setDisponibles] = useState([]);
  const [selMov, setSelMov] = useState([]);
  const [carpeta, setCarpeta] = useState('');
  const [articulosDisp, setArticulosDisp] = useState([]);
  const [selArt, setSelArt] = useState([]);
  const [errorConfig, setErrorConfig] = useState('');

  useEffect(() => {
    if (user?.id_rol === 'Super administrador') { setPuedeConfig(true); return; }
    if (!user?.username) return;
    encontrarModulo(user.username)
      .then((res) => setPuedeConfig((JSON.parse(res?.[0]?.detalles || '{}').botones || []).includes('recepcion_puerto_configuracion')))
      .catch(() => setPuedeConfig(false));
  }, [user?.username, user?.id_rol]);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const r = await axios.get(endPoints.recepcionPuerto, { params: { fechaIni, fechaFin } });
      setFilas(r.data?.filas || []);
      setMovimientos(r.data?.movimientos || []);
    } catch (e) {
      setError(e?.response?.data?.message || 'No fue posible cargar las líneas.');
    } finally {
      setCargando(false);
    }
  }, [fechaIni, fechaFin]);

  useEffect(() => { cargar(); }, [cargar]);

  const visibles = useMemo(() => {
    const t = buscar.trim().toLowerCase();
    return filas.filter((f) => {
      if (estado === 'con' && !f.fotos.length) return false;
      if (estado === 'sin' && f.fotos.length) return false;
      if (!t) return true;
      return [f.placa, f.conductor, f.finca, f.contenedor, f.bl, f.movimiento, ...f.seriales.map((s) => s.serial), ...f.frutas.map((x) => x.fruta)]
        .some((x) => String(x || '').toLowerCase().includes(t));
    });
  }, [filas, buscar, estado]);
  // Lineas del mismo viaje (fecha + placa + conductor) juntas; dentro, la misma finca seguida.
  // Se fusionan las celdas de placa y conductor del viaje, y la de la finca cuando se repite.
  const ordenadas = useMemo(() => [...visibles].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))
    || String(a.placa || '').localeCompare(String(b.placa || ''))
    || String(a.conductor || '').localeCompare(String(b.conductor || ''))
    || a.id - b.id), [visibles]);
  const spans = useMemo(() => {
    const viaje = (f) => `${String(f.fecha).slice(0, 10)}|${f.placa}|${f.conductor}`;
    const out = ordenadas.map(() => ({ viaje: 1 }));
    for (let i = 0; i < ordenadas.length; i += 1) {
      if (i > 0 && viaje(ordenadas[i]) === viaje(ordenadas[i - 1])) {
        out[i].viaje = 0;
      } else {
        let n = 1;
        while (i + n < ordenadas.length && viaje(ordenadas[i + n]) === viaje(ordenadas[i])) n += 1;
        out[i].viaje = n;
      }
    }
    return out;
  }, [ordenadas]);
  // Viajes (fecha, placa, conductor) con sus lineas del Programador.
  const viajes = useMemo(() => {
    const out = [];
    ordenadas.forEach((f, i) => { if (spans[i].viaje > 0) out.push({ key: f.id, lineas: ordenadas.slice(i, i + spans[i].viaje) }); });
    return out;
  }, [ordenadas, spans]);
  const totalCajas = visibles.reduce((s, f) => s + Number(f.cajas || 0), 0);
  const conFotos = visibles.filter((f) => f.fotos.length).length;

  const actualizarFotos = (id, fotos) => {
    setFilas((fs) => fs.map((f) => (f.id === id ? { ...f, fotos } : f)));
    setLineaFotos((l) => (l && l.id === id ? { ...l, fotos } : l));
  };

  // Ventana para subir evidencia: tomar foto con la camara o elegir de la galeria.
  const [subirModal, setSubirModal] = useState(null); // { linea, files, results }
  const agregarFotos = (e) => {
    const nuevos = Array.from(e.target.files || []);
    e.target.value = '';
    setSubirModal((s) => (s ? { ...s, files: [...s.files, ...nuevos].slice(0, 20) } : s));
  };

  const subirFotos = async (linea, archivos) => {
    if (!archivos?.length) return;
    setSubiendo(linea.id);
    setError('');
    try {
      const fd = new FormData();
      [...archivos].forEach((a) => fd.append('fotos', a));
      const r = await axios.post(`${endPoints.recepcionPuerto}/${linea.id}/fotos`, fd);
      actualizarFotos(linea.id, r.data?.fotos || []);
      setSubirModal((s) => (s && s.linea.id === linea.id ? { ...s, files: [], results: { totalFotos: archivos.length } } : s));
    } catch (e) {
      setError(e?.response?.data?.message || 'No fue posible subir las fotos.');
    } finally {
      setSubiendo(null);
    }
  };

  const quitarFoto = async (linea, foto) => {
    if (!window.confirm(`¿Quitar la foto «${foto.nombre}» de esta línea? El archivo sigue en Drive.`)) return;
    try {
      await axios.delete(`${endPoints.recepcionPuerto}/fotos/${foto.id}`);
      setLineaFotos((l) => (l ? { ...l, fotos: l.fotos.filter((x) => x.id !== foto.id) } : l));
      cargar();
    } catch (e) {
      setError(e?.response?.data?.message || 'No fue posible quitar la foto.');
    }
  };

  // Todos los recibos de una fruta (se puede recibir en partes) y lo recibido / pendiente.
  const estadoFruta = (linea, fruta) => {
    const completa = (linea.recibos || []).find((r) => r.producto == null);
    if (completa) {
      const d = (completa.detalle || []).find((y) => String(y.producto) === String(fruta.producto));
      const rec = d ? Number(d.cajas || 0) : ((linea.frutas || []).length === 1 ? Number(completa.cajas || 0) : null);
      return { recibos: [completa], recibidas: rec, pendiente: 0 };
    }
    const recibos = (linea.recibos || []).filter((r) => String(r.producto) === String(fruta.producto));
    const recibidas = recibos.length ? recibos.reduce((s, r) => s + Number(r.cajas || 0), 0) : null;
    return { recibos, recibidas, pendiente: Math.max(0, Number(fruta.cajas || 0) - (recibidas || 0)) };
  };

  // Frutas de un viaje sumadas por producto (la misma fruta de varias lineas va en una sola fila).
  const frutasDelViaje = (lineas) => {
    const m = new Map();
    lineas.forEach((l) => (l.frutas || []).forEach((x) => {
      const k = String(x.producto);
      if (!m.has(k)) m.set(k, { producto: x.producto, fruta: x.fruta, cajas: 0, partes: [] });
      const g = m.get(k);
      g.cajas += Number(x.cajas || 0);
      g.partes.push({ linea: l, fruta: x });
    }));
    return [...m.values()];
  };
  const estadoGrupo = (g) => {
    const est = g.partes.map((p) => estadoFruta(p.linea, p.fruta));
    const conDato = est.filter((e) => e.recibidas != null);
    // Contenedores recibidos (sumando las partes que fueron al mismo contenedor).
    const porCont = new Map();
    est.forEach((e) => e.recibos.forEach((rc) => {
      const prev = porCont.get(rc.contenedor);
      porCont.set(rc.contenedor, prev ? { ...prev, cajas: prev.cajas + Number(rc.cajas || 0) } : { ...rc, cajas: Number(rc.cajas || 0) });
    }));
    return {
      recibidas: conDato.length ? conDato.reduce((s, e) => s + e.recibidas, 0) : null,
      pendiente: est.reduce((s, e) => s + e.pendiente, 0),
      recibos: [...porCont.values()],
    };
  };

  // Se recibe fruta por fruta: cada una puede ir a un contenedor distinto.
  const abrirRecibir = async (linea, fruta, partes = [{ linea, fruta }]) => {
    setErrorRecibir('');
    // Por defecto, el saldo pendiente de la fruta (sumando sus lineas del viaje).
    const pendiente = partes.reduce((s, p) => s + estadoFruta(p.linea, p.fruta).pendiente, 0);
    const productos = [{ producto: fruta.producto, fruta: fruta.fruta, cajas: pendiente || fruta.cajas }];
    setRecibir({ linea, fruta, partes, pendiente, contenedor: '', crear: false, productos, opciones: [], booking: linea.bl, cargando: true, elegido: null });
    setBusqueda('');
    setResultados([]);
    try {
      const [r, mios] = await Promise.all([
        axios.get(`${endPoints.recepcionPuerto}/${linea.id}/contenedores`),
        axios.get(`${endPoints.recepcionPuerto}/mis-contenedores`, { params: { semana: linea.semana, fecha: String(linea.fecha || '').slice(0, 10) } }),
      ]);
      setRecibir((s) => (s && s.linea.id === linea.id ? { ...s, opciones: mios.data?.contenedores || [], capacidades: r.data?.capacidades || {}, cargando: false } : s));
    } catch {
      setRecibir((s) => (s ? { ...s, cargando: false } : s));
    }
  };

  // Capacidad: lo que ya tiene el contenedor (fraccion ocupada) mas lo que se recibe no puede pasar de 1.
  const capRecibo = useMemo(() => {
    if (!recibir) return null;
    const caps = recibir.capacidades || {};
    const previa = recibir.crear ? 0 : (recibir.elegido?.contenedor === recibir.contenedor.trim() ? recibir.elegido.ocupacion || 0 : 0);
    const nueva = recibir.productos.reduce((s, p) => s + (caps[p.producto] ? Number(p.cajas || 0) / caps[p.producto] : 0), 0);
    const libre = Math.max(0, 1 - previa);
    return { previa, total: previa + nueva, excede: previa + nueva > 1.0001, maximo: (p) => (caps[p.producto] ? Math.floor(libre * caps[p.producto]) : null) };
  }, [recibir]);

  const confirmarRecibir = async () => {
    const codigo = recibir.contenedor.trim().toUpperCase();
    if (!codigo) { setErrorRecibir('Escriba o elija el contenedor.'); return; }
    if (!recibir.productos.some((p) => Number(p.cajas) > 0)) { setErrorRecibir('Indique las cajas recibidas.'); return; }
    setGuardandoRecibo(true);
    setErrorRecibir('');
    try {
      // Las cajas se reparten entre las lineas del viaje con saldo, en orden (una recepcion por linea).
      let resto = recibir.productos.reduce((s, p) => s + Number(p.cajas || 0), 0);
      if (recibir.pendiente && resto > recibir.pendiente) throw new Error(`Solo quedan ${fmt(recibir.pendiente)} cajas pendientes de esta fruta en el viaje.`);
      const partes = (recibir.partes || [{ linea: recibir.linea, fruta: recibir.fruta }])
        .map((p) => ({ ...p, pend: estadoFruta(p.linea, p.fruta).pendiente }))
        .filter((p) => p.pend > 0);
      let primero = true;
      for (let i = 0; i < partes.length && resto > 0; i += 1) {
        const cajas = i === partes.length - 1 ? resto : Math.min(partes[i].pend, resto);
        await axios.post(`${endPoints.recepcionPuerto}/${partes[i].linea.id}/recibir`, {
          contenedor: codigo,
          crearContenedor: recibir.crear && primero,
          fecha: hoy(),
          observaciones: (recibir.observaciones || '').trim(),
          producto: recibir.fruta?.producto,
          productos: [{ producto: recibir.fruta?.producto, cajas }],
        });
        primero = false;
        resto -= cajas;
      }
      setRecibir(null);
      cargar();
    } catch (e) {
      setErrorRecibir(e?.response?.data?.message || e.message || 'No fue posible recibir la línea.');
      cargar();
    } finally {
      setGuardandoRecibo(false);
    }
  };

  const abrirConfig = async () => {
    setErrorConfig('');
    try {
      const r = await axios.get(`${endPoints.recepcionPuerto}/config`);
      setDisponibles(r.data?.disponibles || []);
      setSelMov(r.data?.movimientos || []);
      setCarpeta(r.data?.carpetaDrive || '');
      setArticulosDisp(r.data?.articulosDisponibles || []);
      setSelArt(r.data?.articulos || []);
      setModalConfig(true);
    } catch (e) {
      setError(e?.response?.data?.message || 'No fue posible cargar la configuración.');
    }
  };

  const guardarConfig = async () => {
    if (!selMov.length) { setErrorConfig('Elija al menos un movimiento.'); return; }
    try {
      await axios.put(`${endPoints.recepcionPuerto}/config`, { movimientos: selMov, carpetaDrive: carpeta, articulos: selArt });
      setModalConfig(false);
      cargar();
    } catch (e) {
      setErrorConfig(e?.response?.data?.message || 'No fue posible guardar la configuración.');
    }
  };

  const inputFotos = (linea, texto) => (
    <button type="button" title={texto === 'icono' ? 'Subir fotos' : texto} disabled={subiendo === linea.id}
      onClick={() => { if (texto !== 'icono') setLineaFotos(null); setSubirModal({ linea, files: [], results: null }); }}
      className={texto === 'icono'
        ? `btn btn-link p-0 lh-1 shadow-none ${linea.fotos.length ? 'text-secondary' : 'text-primary'}`
        : 'btn btn-sm btn-primary m-0 text-nowrap'}>
      {subiendo === linea.id ? <span className="spinner-border spinner-border-sm" role="status" /> : <FaCamera className={texto === 'icono' ? '' : 'me-1'} size={texto === 'icono' ? 15 : undefined} />}
      {texto !== 'icono' && (subiendo === linea.id ? ' Subiendo…' : texto)}
    </button>
  );

  // Encabezado con las vistas a la derecha (mismo estilo de Embarques).
  const encabezado = (
    <>
      <style>{'@media (max-width: 575.98px){.rp-titulo{font-size:1.35rem}.rp-vistas{width:100%}.rp-vistas .btn{width:50%!important}}'}</style>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
        <h2 className="mb-1 rp-titulo">Recepción Puerto</h2>
        <div className="btn-group rp-vistas" role="group">
          {[['recepcion', 'Recepción'], ['llenados', 'Contenedores Puerto']].map(([id, label]) => (
            <button key={id} type="button" onClick={() => setVista(id)}
              className={`btn btn-sm ${vista === id ? 'btn-primary' : 'btn-secondary'}`} style={{ width: '10.5rem' }}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="line"></div>
    </>
  );

  if (vista === 'llenados') {
    return (
      <>
        {encabezado}
        <div className="mt-2"><ContenedoresLlenados /></div>
      </>
    );
  }

  return (
    <>
      {encabezado}

      <Row xs={2} md={4} lg={6} className="g-2 mt-1">
        <Col>
          <Form.Label htmlFor="rp-ini" className="small mb-0">Fecha inicial</Form.Label>
          <Form.Control id="rp-ini" type="date" size="sm" value={fechaIni} onChange={(e) => { setFechaIni(e.target.value); if (e.target.value > fechaFin) setFechaFin(e.target.value); }} />
        </Col>
        <Col>
          <Form.Label htmlFor="rp-fin" className="small mb-0">Fecha final</Form.Label>
          <Form.Control id="rp-fin" type="date" size="sm" value={fechaFin} min={fechaIni} onChange={(e) => setFechaFin(e.target.value)} />
        </Col>
        <Col>
          <Form.Label htmlFor="rp-buscar" className="small mb-0">Buscar</Form.Label>
          <Form.Control id="rp-buscar" size="sm" placeholder="Placa, conductor, serial…" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
        </Col>
        <Col>
          <Form.Label htmlFor="rp-estado" className="small mb-0">Evidencia</Form.Label>
          <Form.Select id="rp-estado" size="sm" value={estado} onChange={(e) => setEstado(e.target.value)}>
            <option value="">Todas</option>
            <option value="sin">Sin fotos</option>
            <option value="con">Con fotos</option>
          </Form.Select>
        </Col>
      </Row>

      <div className="card bg-light border mt-2 mb-2">
        <div className="card-body py-2 px-2 d-flex flex-wrap align-items-center gap-2 small">
          {puedeConfig && (
            <Button variant="link" className="border-0 text-secondary p-0 shadow-none lh-1" onClick={abrirConfig} title="Configurar movimientos y carpeta de Drive">
              <FaCog size={20} />
            </Button>
          )}
          <span className="text-muted">Movimientos: <b>{movimientos.join(', ') || '—'}</b></span>
          <span className="ms-auto" />
          {cargando && <span className="spinner-border spinner-border-sm text-secondary" role="status" />}
          <span><b>{visibles.length}</b> líneas · <b>{fmt(totalCajas)}</b> cajas · <b className="text-success">{conFotos}</b> con evidencia</span>
        </div>
      </div>
      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      {/* Una tarjeta por viaje (movil y escritorio) */}
      {!cargando && visibles.length === 0 && <div className="text-muted small text-center py-3">No hay líneas de {movimientos.join(', ') || 'puerto'} en estas fechas.</div>}
      <div className="row row-cols-1 row-cols-md-2 row-cols-xl-3 g-2 mb-2">
        {viajes.map((v) => {
          const f = v.lineas[0];
          const grupos = frutasDelViaje(v.lineas);
          const seriales = v.lineas.flatMap((y) => y.seriales);
          const fotos = v.lineas.flatMap((y) => y.fotos);
          return (
            <div key={`m-${v.key}`} className="col">
            <div className="border rounded bg-white h-100 d-flex flex-column">
              <div className="d-flex align-items-center gap-2 px-2 py-1 bg-dark text-white rounded-top">
                <span className="fw-bold" style={{ fontSize: '1.05rem' }}>{f.placa || '—'}</span>
                <span className="text-truncate">{f.conductor || '—'}</span>
                <span className="ms-auto text-white-50 text-nowrap">{String(f.fecha || '').slice(5, 10)}</span>
              </div>
              {/* Cabecera de columnas */}
              <div className="d-flex align-items-end gap-2 px-2 pt-1 text-muted" style={{ fontSize: '.72rem' }}>
                <span className="flex-grow-1">Fruta</span>
                <span className="text-end" style={{ width: 56 }}>Cajas</span>
                <span className="text-end" style={{ width: 66 }}>Recibidas</span>
                <span style={{ width: 30 }} />
              </div>
              {grupos.map((g) => {
                const est = estadoGrupo(g);
                const dif = est.recibidas == null ? 0 : est.recibidas - g.cajas;
                return (
                  <div key={`mf-${g.producto}`} className="d-flex align-items-center gap-2 px-2 py-1 border-bottom" style={{ fontSize: '.92rem' }}>
                    <div className="flex-grow-1" style={{ minWidth: 0 }}>
                      <div className="text-truncate fw-semibold">{g.fruta}</div>
                      {est.recibos.length > 0 && (
                        <div className="text-dark" style={{ fontSize: '.82rem' }}>
                          {est.recibos.map((rc, k) => (
                            <span key={rc.contenedor} className="text-nowrap" title={`${fmt(rc.cajas)} cajas · Recibido por ${rc.por || ''} · ${String(rc.fecha || '').slice(0, 10)}${rc.creado ? ' · contenedor nuevo' : ''}${rc.observaciones ? `\nObservaciones: ${rc.observaciones}` : ''}`}>
                              {k > 0 && ' · '}<span className="fw-semibold">{rc.contenedor}</span>
                              {est.recibos.length > 1 && <span className="text-muted ms-1" style={{ fontSize: '.72rem' }}>{fmt(rc.cajas)}</span>}
                              {rc.observaciones && <FaRegCommentDots className="ms-1 text-muted" size={11} />}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="text-end fw-semibold" style={{ width: 56 }}>{fmt(g.cajas)}</span>
                    <span className={`text-end ${dif ? 'text-danger fw-semibold' : ''}`} style={{ width: 66 }} title={dif ? `Diferencia: ${dif > 0 ? '+' : ''}${fmt(dif)}` : ''}>
                      {est.recibidas == null ? <span className="text-muted">—</span> : fmt(est.recibidas)}
                      {dif !== 0 && <div style={{ fontSize: '.7rem' }}>({dif > 0 ? '+' : ''}{fmt(dif)})</div>}
                    </span>
                    <span className="d-inline-flex justify-content-center" style={{ width: 30 }}>
                      {est.pendiente > 0 && (
                        <Button size="sm" variant="link" className="p-0 lh-1 text-decoration-none d-inline-flex flex-column align-items-center shadow-none"
                          style={{ fontSize: '.7rem', color: est.recibos.length ? '#b26a00' : '#198754' }}
                          title={est.recibos.length ? `Recibir saldo: ${fmt(est.pendiente)} cajas pendientes` : `Recibir ${fmt(g.cajas)} cajas`}
                          aria-label={est.recibos.length ? 'Recibir saldo' : 'Recibir'}
                          onClick={() => abrirRecibir(g.partes[0].linea, { producto: g.producto, fruta: g.fruta, cajas: g.cajas }, g.partes)}>
                          <MdNoteAdd size={22} />{est.recibos.length > 0 && <span className="fw-semibold">{fmt(est.pendiente)}</span>}
                        </Button>
                      )}
                    </span>
                  </div>
                );
              })}
              <div className="d-flex align-items-center gap-3 px-2 py-1 small mt-auto">
                <span className="text-muted">{[...new Set(v.lineas.map((y) => y.movimiento))].join(', ')}</span>
                <span className="ms-auto" />
                {seriales.length > 0 && (
                  <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none" onClick={() => setLineaSeriales({ ...f, seriales, frutas: grupos })}>
                    {seriales.length} serial{seriales.length > 1 ? 'es' : ''}
                  </button>
                )}
                {fotos.length > 0 && (
                  <button type="button" className="btn btn-link btn-sm p-0 text-success text-decoration-none" onClick={() => setLineaFotos({ ...f, fotos })} title="Ver fotos">
                    <FaCheckCircle className="me-1" />{fotos.length}
                  </button>
                )}
                <span className="d-inline-flex justify-content-center" style={{ width: 30 }}>{inputFotos(f, 'icono')}</span>
              </div>
            </div>
            </div>
          );
        })}
      </div>


      {/* Recibir una linea en un contenedor (pantalla completa en celular) */}
      <Modal show={Boolean(recibir)} onHide={() => !guardandoRecibo && setRecibir(null)} centered size="lg" fullscreen="sm-down" scrollable>
        <Modal.Header closeButton className="py-2">
          <div style={{ fontSize: "1.05rem" }}>
            <span className="fw-semibold">Recibir {recibir?.fruta?.fruta || ""} · {recibir?.linea?.placa}</span>
            <span className="text-muted"> · {recibir?.linea?.finca || '—'} · {recibir?.booking || '—'} · {recibir?.linea?.semana}</span>
          </div>
        </Modal.Header>
        <Modal.Body style={{ fontSize: ".95rem" }}>
          {/* Paso 1: contenedor */}
          <div className="d-flex align-items-center gap-2 mb-2">
            <span className="fw-semibold">Contenedor</span>
            <div className="btn-group btn-group-sm ms-auto" role="group">
              <Button size="sm" style={{ width: '7.5rem' }} variant={!recibir?.crear ? 'primary' : 'outline-primary'} onClick={() => setRecibir((s) => ({ ...s, crear: false, contenedor: '', elegido: null }))}>Existente</Button>
              <Button size="sm" style={{ width: '7.5rem' }} variant={recibir?.crear ? 'primary' : 'outline-primary'} onClick={() => setRecibir((s) => ({ ...s, crear: true, contenedor: '', elegido: null }))}><FaPlus className="me-1" size={10} />Nuevo</Button>
            </div>
          </div>

          {recibir && !recibir.crear && (() => {
            const elegir = (o) => { setRecibir((s) => ({ ...s, contenedor: o.contenedor, elegido: o })); setBusqueda(''); setResultados([]); };
            // Los contenedores llenos no se muestran.
            const disponibles = (lista) => (lista || []).filter((o) => !(o.ocupacion >= 0.999));
            // Tarjeta de un contenedor: contenedor y ocupacion arriba; semana, booking y frutas debajo.
            const tarjeta = (o) => {
              const lleno = o.ocupacion >= 0.999;
              const activo = recibir.contenedor === o.contenedor;
              return (
                <button type="button" key={o.contenedor} disabled={lleno} onClick={() => elegir(o)}
                  className={`w-100 text-start border-0 border-bottom px-2 py-1 ${activo ? 'bg-primary-subtle' : 'bg-white'} ${lleno ? 'opacity-50' : ''}`}>
                  <div className="d-flex align-items-center gap-2">
                    <span className="fw-semibold">{o.contenedor}</span>
                    <span className="text-muted text-truncate">{o.semana} · {o.booking}</span>
                    <span className="ms-auto text-nowrap">{fmt(o.cajas)}</span>
                    <span className={`text-nowrap ${lleno ? 'text-danger' : 'text-muted'}`} style={{ width: '2.6rem', textAlign: 'right' }}>{lleno ? 'Lleno' : `${Math.round(o.ocupacion * 100)}%`}</span>
                  </div>
                  <div className="text-muted text-truncate" style={{ fontSize: '.84rem' }}>{o.frutas.length ? o.frutas.map((x) => `${x.fruta} ${fmt(x.cajas)}`).join(' · ') : 'Vacío'}</div>
                </button>
              );
            };
            if (recibir.cargando) return <div className="text-muted py-2">Cargando contenedores…</div>;
            return (
              <>
                <div className="position-relative mb-2">
                  <FaSearch className="position-absolute text-muted" size={11} style={{ left: 9, top: '50%', transform: 'translateY(-50%)' }} />
                  <Form.Control size="sm" style={{ paddingLeft: 26 }} placeholder="Buscar contenedor, booking o semana" value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value.toUpperCase())} aria-label="Buscar contenedor" />
                </div>
                {busqueda.trim().length >= 3 ? (
                  <div className="border rounded mb-2" style={{ maxHeight: '30vh', overflowY: 'auto' }}>
                    {buscando && <div className="text-muted px-2 py-1">Buscando…</div>}
                    {!buscando && !disponibles(resultados).length && <div className="text-muted px-2 py-1">Sin resultados.</div>}
                    {!buscando && disponibles(resultados).map(tarjeta)}
                  </div>
                ) : (
                  <>
                    <div className="text-muted mb-1" style={{ fontSize: '.84rem' }}>Creados por usted el {String(recibir.linea.fecha || '').slice(0, 10)}</div>
                    {disponibles(recibir.opciones).length > 0
                      ? <div className="border rounded mb-2" style={{ maxHeight: '30vh', overflowY: 'auto' }}>{disponibles(recibir.opciones).map(tarjeta)}</div>
                      : <div className="text-muted mb-2">Ninguno. Búsquelo o cree uno nuevo.</div>}
                    {busqueda.trim().length > 0 && <div className="text-muted">Escriba al menos 3 caracteres para buscar.</div>}
                  </>
                )}
              </>
            );
          })()}

          {recibir?.crear && (
            <>
              <Form.Control size="sm" placeholder="ABCD1234567" className="font-monospace" maxLength={11} value={recibir.contenedor}
                onChange={(e) => setRecibir((s) => ({ ...s, contenedor: e.target.value.toUpperCase().replace(/\s+/g, '') }))} aria-label="Contenedor nuevo" />
              <div className="text-muted mt-1" style={{ fontSize: '.84rem' }}>Se crea con inspección de vacío. Llenado: Puerto.</div>
            </>
          )}

          {/* Paso 2: cajas */}
          <div className="fw-semibold mt-3 mb-1">Cajas</div>
          {(recibir?.productos || []).map((p, i) => (
            <div key={`${p.producto}-${i}`} className="d-flex align-items-center gap-2 border-bottom py-1">
              <div className="flex-grow-1" style={{ minWidth: 0 }}>
                <div className="fw-semibold text-truncate">{p.fruta}</div>
                <div className="text-muted" style={{ fontSize: '.84rem' }}>
                  Máx. {capRecibo?.maximo(p) != null ? fmt(capRecibo.maximo(p)) : '—'}
                </div>
              </div>
              <Form.Control type="number" inputMode="numeric" min="0" size="sm" className="text-end" style={{ width: '5.5rem' }} value={p.cajas} aria-label={`Cajas ${p.fruta}`}
                onChange={(e) => setRecibir((s) => ({ ...s, productos: s.productos.map((x, k) => (k === i ? { ...x, cajas: e.target.value } : x)) }))} />
            </div>
          ))}

          {/* Ocupacion resultante */}
          {capRecibo && (
            <div className={`mt-2 ${capRecibo.excede ? 'text-danger' : ''}`}>
              <div className="d-flex justify-content-between">
                <span className="text-muted">Ocupación</span>
                <b>{Math.round(capRecibo.previa * 100)}% → {Math.round(capRecibo.total * 100)}%</b>
              </div>
              <div className="progress mt-1" style={{ height: 4 }}>
                <div className="progress-bar bg-secondary" style={{ width: `${Math.min(100, capRecibo.previa * 100)}%` }} />
                <div className={`progress-bar ${capRecibo.excede ? 'bg-danger' : 'bg-success'}`} style={{ width: `${Math.max(0, Math.min(100, capRecibo.total * 100) - Math.min(100, capRecibo.previa * 100))}%` }} />
              </div>
              {capRecibo.excede && <div className="mt-1">Supera la capacidad del contenedor.</div>}
            </div>
          )}
          <Form.Control as="textarea" rows={2} size="sm" className="mt-3" maxLength={1000} placeholder="Observaciones (opcional)"
            value={recibir?.observaciones || ''} onChange={(e) => setRecibir((s) => ({ ...s, observaciones: e.target.value }))} aria-label="Observaciones" />
          {errorRecibir && <div className="alert alert-danger py-2 small mt-2 mb-0">{errorRecibir}</div>}
        </Modal.Body>
        <Modal.Footer className="py-2 d-flex flex-nowrap gap-2">
          <Button size="sm" variant="outline-secondary" disabled={guardandoRecibo} onClick={() => setRecibir(null)}>Cancelar</Button>
          <Button size="sm" variant="success" className="flex-grow-1" disabled={guardandoRecibo || !recibir?.contenedor || Boolean(capRecibo?.excede)} onClick={confirmarRecibir}>
            {guardandoRecibo ? 'Recibiendo…' : (recibir?.contenedor ? `Recibir en ${recibir.contenedor}` : 'Elija un contenedor')}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Seriales de una linea, con su hora de registro */}
      <Modal show={Boolean(lineaSeriales)} onHide={() => setLineaSeriales(null)} centered size="lg">
        <Modal.Header closeButton>
          <Modal.Title className="h6 mb-0">Seriales · {lineaSeriales?.placa} · {String(lineaSeriales?.fecha || '').slice(0, 10)}</Modal.Title>
        </Modal.Header>
        <Modal.Body className="small">
          <div className="text-muted mb-2">{[lineaSeriales?.movimiento, lineaSeriales?.finca, lineaSeriales?.conductor, lineaSeriales?.frutas?.map((x) => x.fruta).join(' · ')].filter(Boolean).join(' · ')}</div>
          <table className="table table-sm table-bordered table-striped align-middle mb-0">
            <thead>
              <tr><th className="text-center" style={{ width: '3rem' }}>#</th><th>Serial</th><th>Artículo</th><th className="text-center">Registrado</th></tr>
            </thead>
            <tbody>
              {(lineaSeriales?.seriales || []).map((s, i) => (
                <tr key={s.serial}>
                  <td className="text-center">{i + 1}</td>
                  <td className="fw-semibold">{s.serial}</td>
                  <td>{s.producto}</td>
                  <td className="text-center text-nowrap">{s.registrado ? new Date(s.registrado).toLocaleString('es-CO', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Modal.Body>
      </Modal>

      {/* Fotos de una linea */}
      <Modal show={Boolean(lineaFotos)} onHide={() => setLineaFotos(null)} centered size="lg">
        <Modal.Header closeButton>
          <Modal.Title className="h6 mb-0">Evidencia de recepción · {lineaFotos?.placa} · {String(lineaFotos?.fecha || '').slice(0, 10)}</Modal.Title>
        </Modal.Header>
        <Modal.Body className="small">
          <div className="d-grid gap-2">
            {(lineaFotos?.fotos || []).map((ft) => (
              <div key={ft.id} className="d-flex align-items-center gap-2 border rounded px-2 py-2 bg-light" style={{ minWidth: 0 }}>
                <div className="flex-grow-1" style={{ minWidth: 0 }}>
                  <div className="text-truncate fw-semibold" title={ft.nombre}>{ft.nombre}</div>
                  <div className="text-muted" style={{ fontSize: '.7rem' }}>{[ft.subido_por, String(ft.fecha || '').slice(0, 10)].filter(Boolean).join(' · ')}</div>
                </div>
                {ft.url && <a href={ft.url} target="_blank" rel="noreferrer" className="btn btn-sm btn-link p-0" title="Ver en Drive"><IoEyeSharp size={16} /></a>}
                <button type="button" className="btn btn-sm btn-link text-danger p-0" title="Quitar foto" onClick={() => quitarFoto(lineaFotos, ft)}><FaTrashAlt size={13} /></button>
              </div>
            ))}
          </div>
        </Modal.Body>
        <Modal.Footer className="py-2">
          {lineaFotos && inputFotos(filas.find((x) => x.id === lineaFotos.id) || lineaFotos, 'Agregar fotos')}
        </Modal.Footer>
      </Modal>

      {/* Configuracion */}
      <Modal show={modalConfig} onHide={() => setModalConfig(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title className="h6 mb-0">Configuración de Recepción Puerto</Modal.Title>
        </Modal.Header>
        <Modal.Body className="small">
          <div className="fw-semibold mb-1">Movimientos que se muestran</div>
          <div className="border rounded p-2 mb-3" style={{ maxHeight: '35vh', overflowY: 'auto' }}>
            {disponibles.map((m) => (
              <Form.Check key={m} id={`rp-mov-${m}`} label={m} checked={selMov.includes(m)}
                onChange={(e) => setSelMov((s) => (e.target.checked ? [...s, m] : s.filter((x) => x !== m)))} />
            ))}
          </div>
          <div className="fw-semibold mb-1">Seriales que se muestran (artículos)</div>
          <div className="form-text mt-0 mb-1">Si no marca ninguno, se muestran los seriales de todos los artículos.</div>
          <div className="border rounded p-2 mb-3" style={{ maxHeight: '30vh', overflowY: 'auto' }}>
            {articulosDisp.map((a) => (
              <Form.Check key={a.consecutivo} id={`rp-art-${a.consecutivo}`} label={`${a.name} (${a.consecutivo})`} checked={selArt.includes(a.consecutivo)}
                onChange={(e) => setSelArt((s) => (e.target.checked ? [...s, a.consecutivo] : s.filter((x) => x !== a.consecutivo)))} />
            ))}
          </div>
          <Form.Label htmlFor="rp-carpeta" className="fw-semibold mb-1">Carpeta de Drive para las fotos</Form.Label>
          <Form.Control id="rp-carpeta" size="sm" placeholder="Enlace o ID de la carpeta" value={carpeta} onChange={(e) => setCarpeta(e.target.value)} />
          <div className="form-text">Las fotos se guardan en una subcarpeta por fecha y placa. Debe estar en una unidad compartida con acceso para la cuenta de servicio.</div>
          {errorConfig && <div className="alert alert-danger py-1 small mt-2 mb-0">{errorConfig}</div>}
        </Modal.Body>
        <Modal.Footer className="py-2">
          <Button size="sm" variant="outline-secondary" onClick={() => setModalConfig(false)}>Cancelar</Button>
          <Button size="sm" variant="primary" onClick={guardarConfig}>Guardar</Button>
        </Modal.Footer>
      </Modal>
      <ProgramadorEvidenceModal
        show={Boolean(subirModal)}
        selectedProgramacion={subirModal ? { fecha: String(subirModal.linea.fecha || '').slice(0, 10), vehiculoLabel: subirModal.linea.placa } : null}
        evidenceFiles={subirModal?.files || []}
        evidenceResults={subirModal?.results || null}
        uploadingEvidencia={Boolean(subiendo)}
        onClose={() => !subiendo && setSubirModal(null)}
        onFilesChange={agregarFotos}
        onCameraFilesChange={agregarFotos}
        onRemoveFile={(i) => setSubirModal((s) => ({ ...s, files: s.files.filter((_, k) => k !== i) }))}
        onUpload={() => subirModal && subirFotos(subirModal.linea, subirModal.files)}
        onReset={() => setSubirModal((s) => ({ ...s, files: [], results: null }))}
      />
    </>
  );
}
