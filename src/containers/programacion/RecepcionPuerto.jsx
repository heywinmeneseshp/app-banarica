import React, { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Button, Col, Form, Modal, Row } from 'react-bootstrap';
import { FaCamera, FaCheckCircle, FaCog, FaPlus, FaRegCommentDots, FaSearch, FaTrashAlt } from 'react-icons/fa';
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
    || String(a.finca || '').localeCompare(String(b.finca || ''))
    || a.id - b.id), [visibles]);
  const spans = useMemo(() => {
    const viaje = (f) => `${String(f.fecha).slice(0, 10)}|${f.placa}|${f.conductor}`;
    const out = ordenadas.map(() => ({ viaje: 1, finca: 1 }));
    for (let i = 0; i < ordenadas.length; i += 1) {
      if (i > 0 && viaje(ordenadas[i]) === viaje(ordenadas[i - 1])) {
        out[i].viaje = 0;
      } else {
        let n = 1;
        while (i + n < ordenadas.length && viaje(ordenadas[i + n]) === viaje(ordenadas[i])) n += 1;
        out[i].viaje = n;
      }
      const mismaFinca = (x, y) => viaje(x) === viaje(y) && (x.finca || '') === (y.finca || '');
      if (i > 0 && mismaFinca(ordenadas[i], ordenadas[i - 1])) {
        out[i].finca = 0;
      } else {
        let n = 1;
        while (i + n < ordenadas.length && mismaFinca(ordenadas[i + n], ordenadas[i])) n += 1;
        out[i].finca = n;
      }
    }
    return out;
  }, [ordenadas]);
  const totalCajas = visibles.reduce((s, f) => s + Number(f.cajas || 0), 0);
  const conFotos = visibles.filter((f) => f.fotos.length).length;

  const actualizarFotos = (id, fotos) => {
    setFilas((fs) => fs.map((f) => (f.id === id ? { ...f, fotos } : f)));
    setLineaFotos((l) => (l && l.id === id ? { ...l, fotos } : l));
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
    } catch (e) {
      setError(e?.response?.data?.message || 'No fue posible subir las fotos.');
    } finally {
      setSubiendo(null);
    }
  };

  const quitarFoto = async (linea, foto) => {
    if (!window.confirm(`¿Quitar la foto «${foto.nombre}» de esta línea? El archivo sigue en Drive.`)) return;
    try {
      const r = await axios.delete(`${endPoints.recepcionPuerto}/fotos/${foto.id}`);
      actualizarFotos(linea.id, r.data?.fotos || []);
    } catch (e) {
      setError(e?.response?.data?.message || 'No fue posible quitar la foto.');
    }
  };

  const abrirRecibir = async (linea) => {
    setErrorRecibir('');
    const productos = linea.frutas.map((x) => ({ producto: x.producto, fruta: x.fruta, cajas: x.cajas }));
    setRecibir({ linea, contenedor: '', crear: false, productos, opciones: [], booking: linea.bl, cargando: true, elegido: null });
    setBusqueda('');
    setResultados([]);
    try {
      const [r, mios] = await Promise.all([
        axios.get(`${endPoints.recepcionPuerto}/${linea.id}/contenedores`),
        axios.get(`${endPoints.recepcionPuerto}/mis-contenedores`, { params: { semana: linea.semana } }),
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
      await axios.post(`${endPoints.recepcionPuerto}/${recibir.linea.id}/recibir`, {
        contenedor: codigo,
        crearContenedor: recibir.crear,
        fecha: hoy(),
        observaciones: (recibir.observaciones || '').trim(),
        productos: recibir.productos.map((p) => ({ producto: p.producto, cajas: Number(p.cajas) })),
      });
      setRecibir(null);
      cargar();
    } catch (e) {
      setErrorRecibir(e?.response?.data?.message || 'No fue posible recibir la línea.');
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
    // eslint-disable-next-line jsx-a11y/label-has-associated-control
    <label title={texto} className={texto === 'icono'
      ? `m-0 p-0 lh-1 ${linea.fotos.length ? 'text-secondary' : 'text-primary'} ${subiendo === linea.id ? 'pe-none' : ''}`
      : `btn btn-sm btn-primary m-0 text-nowrap ${subiendo === linea.id ? 'disabled' : ''}`} style={{ cursor: 'pointer' }}>
      {subiendo === linea.id ? <span className="spinner-border spinner-border-sm" role="status" /> : <FaCamera className={texto === 'icono' ? '' : 'me-1'} size={texto === 'icono' ? 15 : undefined} />}
      {texto !== 'icono' && (subiendo === linea.id ? ' Subiendo…' : texto)}
      <input type="file" accept="image/*" multiple className="d-none" aria-label="Subir fotos de evidencia"
        onChange={(e) => { const a = e.target.files; subirFotos(linea, a ? [...a] : []); e.target.value = ''; }} />
    </label>
  );

  const selectorVista = (
    <div className="btn-group btn-group-sm mt-2" role="group">
      <button type="button" className={`btn ${vista === 'recepcion' ? 'btn-secondary' : 'btn-outline-secondary'}`} onClick={() => setVista('recepcion')}>Recepción</button>
      <button type="button" className={`btn ${vista === 'llenados' ? 'btn-secondary' : 'btn-outline-secondary'}`} onClick={() => setVista('llenados')}>Contenedores llenados</button>
    </div>
  );

  if (vista === 'llenados') {
    return (
      <>
        <h2 className="mb-1">Recepción Puerto</h2>
        <div className="line"></div>
        {selectorVista}
        <div className="mt-2"><ContenedoresLlenados /></div>
      </>
    );
  }

  return (
    <>
      <h2 className="mb-1">Recepción Puerto</h2>
      <div className="line"></div>
      {selectorVista}

      <Row xs={1} sm={2} md={4} lg={6} className="g-2 mt-1">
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

      <style>{'.tabla-compacta td,.tabla-compacta th{padding:.15rem .35rem;line-height:1.2;white-space:nowrap}.tabla-compacta tr.inicio-viaje>td{border-top:2px solid #adb5bd}'}</style>
      <div className="table-responsive">
        <table className="table table-striped table-bordered table-sm text-center align-middle mb-2 tabla-compacta">
          <thead className="align-middle">
            <tr>
              {['Fecha', 'Movimiento', 'Finca origen', 'Placa', 'Conductor', 'Fruta', 'Cajas', 'Seriales', 'Evidencia', 'Recepción'].map((h) => (
                <th key={h} className="text-custom-small text-center">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!cargando && visibles.length === 0 && (
              <tr><td colSpan={10} className="text-custom-small text-muted py-4">No hay líneas de {movimientos.join(', ') || 'puerto'} en estas fechas.</td></tr>
            )}
            {ordenadas.map((f, idx) => (
              <tr key={f.id} className={spans[idx].viaje ? 'inicio-viaje' : ''}>
                <td className="text-custom-small text-nowrap">{String(f.fecha || '').slice(0, 10)}</td>
                <td className="text-custom-small">{f.movimiento}</td>
                {spans[idx].finca > 0 && <td rowSpan={spans[idx].finca} className="text-custom-small bg-white">{f.finca || '—'}</td>}
                {spans[idx].viaje > 0 && <td rowSpan={spans[idx].viaje} className="text-custom-small fw-semibold text-nowrap bg-white">{f.placa || '—'}</td>}
                {spans[idx].viaje > 0 && <td rowSpan={spans[idx].viaje} className="text-custom-small bg-white">{f.conductor || '—'}</td>}
                <td className="text-custom-small text-start">
                  {f.frutas.length ? f.frutas.map((x) => `${x.fruta}${f.frutas.length > 1 ? ` (${fmt(x.cajas)})` : ''}`).join(' · ') : '—'}
                </td>
                <td className="text-custom-small text-nowrap">{fmt(f.cajas)}</td>
                <td className="text-custom-small">{f.seriales.length ? (
                  // Como en el Dashboard: el conteo abre la ventana con cada serial y su hora de registro.
                  <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none" style={{ fontSize: 'inherit' }} onClick={() => setLineaSeriales(f)}>
                    {f.seriales.length} serial{f.seriales.length > 1 ? 'es' : ''}
                  </button>
                ) : '—'}</td>
                <td className="text-custom-small">
                  <div className="d-flex justify-content-center align-items-center gap-3">
                    {f.fotos.length > 0 && (
                      <button type="button" className="btn btn-sm btn-link text-success p-0 text-decoration-none text-nowrap" onClick={() => setLineaFotos(f)} title="Ver fotos">
                        <FaCheckCircle className="me-1" />{f.fotos.length}
                      </button>
                    )}
                    {inputFotos(f, 'icono')}
                  </div>
                </td>
                <td className="text-custom-small">
                  {f.recibo ? (
                    <span className="text-success fw-semibold" title={`Recibido por ${f.recibo.por || ''} · ${String(f.recibo.fecha || '').slice(0, 10)}${f.recibo.creado ? ' · contenedor nuevo' : ''}${f.recibo.observaciones ? `\nObservaciones: ${f.recibo.observaciones}` : ''}`}>
                      <FaCheckCircle className="me-1" />{f.recibo.contenedor}
                      {f.recibo.observaciones && <FaRegCommentDots className="ms-1 text-muted" size={11} />}
                    </span>
                  ) : (
                    <Button size="sm" variant="success" className="py-0 px-2" onClick={() => abrirRecibir(f)}>Recibir</Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Recibir una linea en un contenedor (pantalla completa en celular) */}
      <Modal show={Boolean(recibir)} onHide={() => !guardandoRecibo && setRecibir(null)} centered size="lg" fullscreen="sm-down" scrollable>
        <Modal.Header closeButton className="py-2">
          <div className="small">
            <span className="fw-semibold">Recibir {recibir?.linea?.placa}</span>
            <span className="text-muted"> · {recibir?.linea?.finca || '—'} · {recibir?.booking || '—'} · {recibir?.linea?.semana}</span>
          </div>
        </Modal.Header>
        <Modal.Body className="small">
          {/* Paso 1: contenedor */}
          <div className="d-flex align-items-center gap-2 mb-2">
            <span className="fw-semibold">Contenedor</span>
            <div className="btn-group btn-group-sm ms-auto" role="group">
              <Button size="sm" variant={!recibir?.crear ? 'secondary' : 'outline-secondary'} onClick={() => setRecibir((s) => ({ ...s, crear: false, contenedor: '', elegido: null }))}>Existente</Button>
              <Button size="sm" variant={recibir?.crear ? 'secondary' : 'outline-secondary'} onClick={() => setRecibir((s) => ({ ...s, crear: true, contenedor: '', elegido: null }))}><FaPlus className="me-1" size={10} />Nuevo</Button>
            </div>
          </div>

          {recibir && !recibir.crear && (() => {
            const elegir = (o) => { setRecibir((s) => ({ ...s, contenedor: o.contenedor, elegido: o })); setBusqueda(''); setResultados([]); };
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
                  <div className="text-muted text-truncate" style={{ fontSize: '.72rem' }}>{o.frutas.length ? o.frutas.map((x) => `${x.fruta} ${fmt(x.cajas)}`).join(' · ') : 'Vacío'}</div>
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
                    {!buscando && !resultados.length && <div className="text-muted px-2 py-1">Sin resultados.</div>}
                    {!buscando && resultados.map(tarjeta)}
                  </div>
                ) : (
                  <>
                    <div className="text-muted mb-1" style={{ fontSize: '.72rem' }}>Creados por usted en {recibir.linea.semana || 'la semana'}</div>
                    {recibir.opciones.length > 0
                      ? <div className="border rounded mb-2" style={{ maxHeight: '30vh', overflowY: 'auto' }}>{recibir.opciones.map(tarjeta)}</div>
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
              <div className="text-muted mt-1" style={{ fontSize: '.72rem' }}>Se crea con inspección de vacío. Llenado: Puerto.</div>
            </>
          )}

          {/* Paso 2: cajas */}
          <div className="fw-semibold mt-3 mb-1">Cajas</div>
          {(recibir?.productos || []).map((p, i) => (
            <div key={`${p.producto}-${i}`} className="d-flex align-items-center gap-2 border-bottom py-1">
              <div className="flex-grow-1" style={{ minWidth: 0 }}>
                <div className="fw-semibold text-truncate">{p.fruta}</div>
                <div className="text-muted" style={{ fontSize: '.72rem' }}>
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
    </>
  );
}
