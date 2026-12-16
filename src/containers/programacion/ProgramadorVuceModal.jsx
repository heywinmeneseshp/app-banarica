import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, ButtonGroup, Form, Modal, OverlayTrigger, Popover, Spinner, Table } from 'react-bootstrap';
import { FaCaretDown, FaCheckCircle, FaExclamationTriangle, FaCog, FaCopy, FaFilter, FaInfoCircle, FaSortAmountDown, FaSortAmountUp, FaSyncAlt, FaTimes } from 'react-icons/fa';
import { informeVuce, compararCajasVuce, usuariosAlertaVuce } from '@services/api/programaciones';
import { encontrarModulo, actualizarModulo } from '@services/api/configuracion';
import { listarProductos } from '@services/api/productos';

// Informe VUCE del Programador: contenedores del dia (o movimientos sin contenedor) con los datos
// del formulario VUCE. La configuracion (movimientos y productos de sellos) se guarda en el modulo
// de configuracion "VUCE".
const MODULO = 'VUCE';
const etiquetaUsuario = (u) => `${`${u.nombre || ''} ${u.apellido || ''}`.trim() || u.username} (${u.email || u.username})`;

const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const kg = (v) => (v === null || v === undefined || v === '' ? '' : Number(v).toLocaleString('es-CO', { maximumFractionDigits: 2 }));

const COLUMNAS = [
  ['contenedor', 'Contenedor'],
  ['lugar', 'Llenado'],
  ['lugar_llenado', 'Lugar de llenado'],
  ['sae', 'SAE'],
  ['anuncio', 'Anuncio'],
  ['naviera', 'Línea Naviera'],
  ['semana', 'Semana'],
  ['buque', 'Buque'],
  ['booking', 'Booking'],
  ['fecha_embarque', 'Fecha embarque'],
  ['cajas', 'Cajas'],
  ['peso_neto', 'Peso neto (kg)'],
  ['peso_bruto', 'Peso bruto (kg)'],
  ['conductor', 'Nombre del conductor'],
  ['cedula', 'Número de cédula'],
  ['placa', 'Placa vehículo'],
  ['sellos', 'Sellos de botella'],
  ['transportadora', 'Transportadora'],
  ['carga_refrigerada', 'Carga refrigerada'],
];

const leerConfig = (res) => {
  try {
    const d = typeof res?.[0]?.detalles === 'string' ? JSON.parse(res[0].detalles) : (res?.[0]?.detalles || {});
    return {
      movimientos: Array.isArray(d.movimientos) ? d.movimientos.map(Number) : [],
      movimientosPuerto: Array.isArray(d.movimientosPuerto) ? d.movimientosPuerto.map(Number) : [],
      productosSello: Array.isArray(d.productosSello) ? d.productosSello.map(String) : [],
      alertaUsuarios: Array.isArray(d.alertaUsuarios) ? d.alertaUsuarios.map(String) : [],
    };
  } catch {
    return { movimientos: [], movimientosPuerto: [], productosSello: [], alertaUsuarios: [] };
  }
};

const valorCelda = (fila, campo) => {
  if (campo === 'peso_neto' || campo === 'peso_bruto') return kg(fila[campo]);
  if (campo === 'sellos') return (fila.sellos || []).join(', ');
  if (campo === 'carga_refrigerada') return fila.carga_refrigerada ? 'true' : 'false';
  return fila[campo] ?? '';
};

const NUMERICAS = new Set(['cajas', 'peso_neto', 'peso_bruto']);
// Texto con el que se filtra/ordena cada celda (vacio se muestra como "(Vacías)").
const textoFiltro = (fila, campo) => String(valorCelda(fila, campo) ?? '').trim();
const VACIAS = '(Vacías)';

// Menu de encabezado tipo Excel: ordenar y filtrar por valores.
function FiltroColumna({ campo, titulo, valores, seleccion, orden, onOrdenar, onFiltrar }) {
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [temp, setTemp] = useState(new Set());

  const abrir = (siguiente) => {
    if (siguiente) {
      setBusqueda('');
      setTemp(new Set(seleccion || valores));
    }
    setAbierto(siguiente);
  };
  const visibles = valores.filter((v) => !busqueda || v.toLowerCase().includes(busqueda.toLowerCase()));
  const todosMarcados = visibles.length > 0 && visibles.every((v) => temp.has(v));
  const alternarTodos = () => setTemp((prev) => {
    const n = new Set(prev);
    visibles.forEach((v) => (todosMarcados ? n.delete(v) : n.add(v)));
    return n;
  });
  const alternar = (v) => setTemp((prev) => {
    const n = new Set(prev);
    if (n.has(v)) n.delete(v); else n.add(v);
    return n;
  });
  const aceptar = () => {
    const elegidos = busqueda ? new Set([...temp].filter((v) => visibles.includes(v))) : temp;
    onFiltrar(elegidos.size === valores.length ? null : elegidos);
    setAbierto(false);
  };
  const activo = Boolean(seleccion);
  const ordenado = orden?.campo === campo ? orden.dir : null;
  const asc = NUMERICAS.has(campo) ? 'Menor a mayor' : 'Ordenar A → Z';
  const desc = NUMERICAS.has(campo) ? 'Mayor a menor' : 'Ordenar Z → A';

  return (
    <OverlayTrigger
      trigger="click" rootClose placement="bottom-start" show={abierto} onToggle={abrir}
      overlay={(
        <Popover style={{ minWidth: 240, maxWidth: 300 }}>
          <Popover.Body className="p-2 small">
            <button type="button" className={`dropdown-item rounded px-2 py-1 ${ordenado === 'asc' ? 'active' : ''}`} onClick={() => { onOrdenar('asc'); setAbierto(false); }}>
              <FaSortAmountUp className="me-2" />{asc}
            </button>
            <button type="button" className={`dropdown-item rounded px-2 py-1 ${ordenado === 'desc' ? 'active' : ''}`} onClick={() => { onOrdenar('desc'); setAbierto(false); }}>
              <FaSortAmountDown className="me-2" />{desc}
            </button>
            {(activo || ordenado) && (
              <button type="button" className="dropdown-item rounded px-2 py-1 text-danger" onClick={() => { if (ordenado) onOrdenar(null); onFiltrar(null); setAbierto(false); }}>
                Quitar filtro y orden de «{titulo}»
              </button>
            )}
            <hr className="my-2" />
            <Form.Control size="sm" placeholder="Buscar…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} className="mb-2" />
            <div className="border rounded p-1" style={{ maxHeight: 220, overflowY: 'auto' }}>
              <Form.Check id={`vf-${campo}-todos`} type="checkbox" className="fw-semibold" label="(Seleccionar todo)" checked={todosMarcados} onChange={alternarTodos} />
              {visibles.map((v) => (
                <Form.Check key={v} id={`vf-${campo}-${v}`} type="checkbox" label={v} checked={temp.has(v)} onChange={() => alternar(v)} />
              ))}
              {visibles.length === 0 && <div className="text-muted px-1">Sin coincidencias</div>}
            </div>
            <div className="d-flex justify-content-end gap-2 mt-2">
              <Button size="sm" variant="outline-secondary" onClick={() => setAbierto(false)}>Cancelar</Button>
              <Button size="sm" variant="primary" onClick={aceptar} disabled={temp.size === 0}>Aceptar</Button>
            </div>
          </Popover.Body>
        </Popover>
      )}
    >
      <button type="button" className="btn btn-link p-0 text-white text-decoration-none fw-semibold vuce-th-btn" style={{ fontSize: 'inherit' }} title="Ordenar y filtrar">
        {titulo}
        {ordenado === 'asc' && <FaSortAmountUp size={11} className="text-info" />}
        {ordenado === 'desc' && <FaSortAmountDown size={11} className="text-info" />}
        {activo ? <FaFilter size={10} className="text-warning" /> : <FaCaretDown size={11} className="opacity-75" />}
      </button>
    </OverlayTrigger>
  );
}

const PopoverPlacas = (placas) => (
  <Popover style={{ maxWidth: 720 }}>
    <Popover.Header as="h6" className="mb-0">Placas registradas ({placas.length})</Popover.Header>
    <Popover.Body className="p-2">
      <Table size="sm" bordered className="mb-0 small">
        <thead className="table-light">
          <tr><th>#</th><th>Placa</th><th>Conductor</th><th>Movimiento</th><th>Observación</th></tr>
        </thead>
        <tbody>
          {placas.map((p, i) => (
            <tr key={`${p.programacion_id}-${i}`} className={i === placas.length - 1 ? 'table-primary' : ''}>
              <td>{i + 1}</td>
              <td className="fw-semibold">{p.placa || '—'}</td>
              <td>{p.conductor || '—'}</td>
              <td>{p.movimiento || '—'}</td>
              <td>{p.observacion || '—'}</td>
            </tr>
          ))}
        </tbody>
      </Table>
      <div className="text-muted small mt-1">La fila resaltada es la última placa registrada (la que se muestra).</div>
    </Popover.Body>
  </Popover>
);

export default function ProgramadorVuceModal({ show, onClose, tiposMovimiento = [], setAlert, embebido = false }) {
  const [fecha, setFecha] = useState(hoy());
  const [vista, setVista] = useState('contenedores');
  const [config, setConfig] = useState({ movimientos: [], movimientosPuerto: [], productosSello: [], alertaUsuarios: [] });
  const [usuarios, setUsuarios] = useState([]);
  const [filtroUsuario, setFiltroUsuario] = useState('');
  const [borrador, setBorrador] = useState(null);
  const [productos, setProductos] = useState([]);
  const [filtroProducto, setFiltroProducto] = useState('');
  const [filas, setFilas] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [configLista, setConfigLista] = useState(false);
  const [filtros, setFiltros] = useState({});
  const [orden, setOrden] = useState(null);

  useEffect(() => {
    if (!show) return;
    let cancelado = false;
    encontrarModulo(MODULO, { syncWeeks: false })
      .then((res) => { if (!cancelado) setConfig(leerConfig(res)); })
      .catch(() => {})
      .finally(() => { if (!cancelado) setConfigLista(true); });
    return () => { cancelado = true; };
  }, [show]);

  const [comparacion, setComparacion] = useState(null);
  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const movs = vista === 'sin_contenedor' ? config.movimientosPuerto : config.movimientos;
      const [res, comp] = await Promise.all([
        informeVuce({ fecha, vista, movimientos: movs, productosSello: config.productosSello }),
        compararCajasVuce({ fecha, vista, movimientos: movs }).catch(() => null),
      ]);
      setFilas(res?.filas || []);
      setComparacion(comp);
    } catch (e) {
      setError(e.message);
      setFilas([]);
    } finally {
      setCargando(false);
    }
  }, [fecha, vista, config]);

  useEffect(() => {
    if (show && configLista) cargar();
  }, [show, configLista, cargar]);

  const abrirConfig = async () => {
    setBorrador({ alertaUsuarios: [], ...config });
    if (!usuarios.length) {
      usuariosAlertaVuce().then((l) => setUsuarios(Array.isArray(l) ? l : [])).catch(() => {});
    }
    if (!productos.length) {
      const lista = await listarProductos();
      setProductos(Array.isArray(lista) ? lista : (lista?.data || []));
    }
  };

  const guardarConfig = async () => {
    try {
      await encontrarModulo(MODULO, { syncWeeks: false }).catch(() => null); // lo crea si no existe
      await actualizarModulo({ modulo: MODULO, detalles: JSON.stringify(borrador) });
      setConfig(borrador);
      setBorrador(null);
      setAlert?.({ active: true, mensaje: 'Configuración VUCE guardada', color: 'success', autoClose: true });
    } catch (e) {
      setAlert?.({ active: true, mensaje: `No se pudo guardar la configuración: ${e.message}`, color: 'danger', autoClose: true });
    }
  };

  const alternar = (campo, valor) => setBorrador((prev) => {
    const lista = prev[campo] || [];
    return { ...prev, [campo]: lista.includes(valor) ? lista.filter((x) => x !== valor) : [...lista, valor] };
  });

  const columnas = useMemo(() => (vista === 'contenedores'
    ? COLUMNAS
    : [['movimiento', 'Movimiento'], ...COLUMNAS.filter(([c]) => ['lugar', 'lugar_llenado', 'sae', 'anuncio', 'naviera', 'semana', 'buque', 'booking', 'fecha_embarque', 'cajas', 'peso_neto', 'peso_bruto', 'conductor', 'cedula', 'placa', 'transportadora'].includes(c))]),
  [vista]);

  // Al cambiar de vista se limpian filtros y orden.
  useEffect(() => { setFiltros({}); setOrden(null); }, [vista]);

  const valoresPorColumna = useMemo(() => {
    const r = {};
    columnas.forEach(([c]) => {
      const set = new Set(filas.map((f) => textoFiltro(f, c) || VACIAS));
      r[c] = [...set].sort((a, b) => (NUMERICAS.has(c)
        ? (Number(String(a).replace(/\./g, '').replace(',', '.')) || 0) - (Number(String(b).replace(/\./g, '').replace(',', '.')) || 0)
        : a.localeCompare(b, 'es', { numeric: true })));
    });
    return r;
  }, [filas, columnas]);

  const filasVisibles = useMemo(() => {
    let r = filas.filter((f) => Object.entries(filtros).every(([c, sel]) => !sel || sel.has(textoFiltro(f, c) || VACIAS)));
    if (orden?.campo) {
      const { campo, dir } = orden;
      const factor = dir === 'desc' ? -1 : 1;
      r = [...r].sort((a, b) => {
        if (NUMERICAS.has(campo)) return ((Number(a[campo]) || 0) - (Number(b[campo]) || 0)) * factor;
        return textoFiltro(a, campo).localeCompare(textoFiltro(b, campo), 'es', { numeric: true }) * factor;
      });
    }
    return r;
  }, [filas, filtros, orden]);
  const hayFiltros = Object.values(filtros).some(Boolean) || Boolean(orden);

  const copiar = async () => {
    const texto = [columnas.map(([, t]) => t).join('\t'),
      ...filasVisibles.map((f) => columnas.map(([c]) => valorCelda(f, c)).join('\t'))].join('\n');
    try {
      await navigator.clipboard.writeText(texto);
      setAlert?.({ active: true, mensaje: 'Tabla copiada', color: 'success', autoClose: true });
    } catch {
      setAlert?.({ active: true, mensaje: 'No se pudo copiar', color: 'danger', autoClose: true });
    }
  };

  const productosFiltrados = productos.filter((p) => {
    const q = filtroProducto.trim().toLowerCase();
    return !q || `${p.consecutivo} ${p.name}`.toLowerCase().includes(q);
  });
  const sinVinculo = filas.some((f) => f.nota);
  const totales = useMemo(() => ({
    contenedores: new Set(filasVisibles.map((f) => f.contenedor).filter(Boolean)).size,
    neto: filasVisibles.reduce((a, f) => a + (Number(f.peso_neto) || 0), 0),
    bruto: filasVisibles.reduce((a, f) => a + (Number(f.peso_bruto) || 0), 0),
    pendientes: filasVisibles.filter((f) => f.nota).length,
  }), [filasVisibles]);

  // Mientras el modal esta abierto, la pagina de fondo no se desplaza (evita dos barras de scroll).
  useEffect(() => {
    if (!show || embebido) return undefined;
    const html = document.documentElement;
    const anterior = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => { html.style.overflow = anterior; };
  }, [show, embebido]);

  if (!show) return null;
  const estilos = (
      <style>{`
        .vuce-modal { overflow: hidden !important; padding: 0 !important; }
        .vuce-dialog { margin: 0 !important; width: 100% !important; max-width: 100% !important; height: 100% !important; }
        .vuce-dialog .modal-content { height: 100% !important; overflow: hidden; border: 0; border-radius: 0; }
        .vuce-tabla { font-size: .8rem; }
        .vuce-tabla thead th { background: #212529; color: #fff; font-weight: 600; position: sticky; top: 0; z-index: 2; padding: .45rem .6rem; border-color: #3a3f44; }
        .vuce-tabla th, .vuce-tabla td { text-align: center; }
        .vuce-th-btn { white-space: nowrap; display: inline-block; }
        .vuce-th-btn svg { flex-shrink: 0; margin-left: 4px; vertical-align: -1px; display: inline-block; }
        .vuce-tabla tbody td { padding: .35rem .6rem; }
        .vuce-tabla tbody tr:nth-child(even):not(.table-warning) td { background: #f8f9fa; }
        .vuce-tabla tbody tr:hover td { background: #e9f2ff !important; }
        .vuce-tabla td.vuce-num { font-variant-numeric: tabular-nums; }
        .vuce-tabla td.vuce-cont { font-weight: 600; position: sticky; left: 0; z-index: 1; background: inherit; }
        .vuce-tabla thead th.vuce-cont { position: sticky; left: 0; z-index: 3; }
        .vuce-tabla tbody td.vuce-cont { background: #fff; }
        .vuce-tabla tbody tr:nth-child(even) td.vuce-cont { background: #f8f9fa; }
        .vuce-tabla tbody tr.table-warning td { background: #fff3cd; }
        .vuce-caja { border: 1px solid #dee2e6; border-radius: .375rem; background: #fff; }
        .vuce-kpi { border: 1px solid #dee2e6; border-radius: 0; padding: .25rem .75rem; background: #fff; line-height: 1.15; text-align: center; }
        .vuce-kpi small { color: #6c757d; font-size: .7rem; display: block; }
        .vuce-kpi b { font-size: .95rem; }
      `}</style>
  );
  const encabezado = (
      <Modal.Header closeButton closeVariant="white" className="bg-dark text-white py-2">
        <Modal.Title className="h6 mb-0">
          VUCE <span className="text-white-50 fw-normal">· {vista === 'contenedores' ? 'Contenedores' : 'Movimientos sin contenedor'} del día</span>
        </Modal.Title>
      </Modal.Header>
  );
  const cuerpo = (
      <>
        <div className="d-flex flex-wrap gap-2 align-items-center mb-2">
          <Form.Control type="date" size="sm" value={fecha} onChange={(e) => setFecha(e.target.value)} style={{ width: 150 }} aria-label="Fecha" />
          <ButtonGroup size="sm">
            <Button style={{ width: '7.5rem' }} variant={vista === 'contenedores' ? 'primary' : 'outline-primary'} onClick={() => setVista('contenedores')}>Contenedores</Button>
            <Button style={{ width: '7.5rem' }} variant={vista === 'sin_contenedor' ? 'primary' : 'outline-primary'} onClick={() => setVista('sin_contenedor')}>Puerto</Button>
          </ButtonGroup>
          <Button size="sm" variant="link" className="border-0 text-secondary p-1 shadow-none lh-1" onClick={cargar} disabled={cargando} title="Consultar de nuevo" aria-label="Consultar de nuevo"><FaSyncAlt size={16} /></Button>
          <div className="d-flex gap-2 ms-2">
            {vista === 'contenedores' && <div className="vuce-kpi"><small>Contenedores</small><b>{totales.contenedores}</b></div>}
            {vista === 'contenedores' && <div className="vuce-kpi"><small>Peso neto (kg)</small><b>{kg(totales.neto)}</b></div>}
            {vista === 'contenedores' && <div className="vuce-kpi"><small>Peso bruto (kg)</small><b>{kg(totales.bruto)}</b></div>}
            {vista === 'sin_contenedor' && <div className="vuce-kpi"><small>Movimientos</small><b>{filasVisibles.length}</b></div>}
            {vista === 'sin_contenedor' && <div className="vuce-kpi"><small>Peso neto (kg)</small><b>{kg(totales.neto)}</b></div>}
            {vista === 'sin_contenedor' && <div className="vuce-kpi"><small>Peso bruto (kg)</small><b>{kg(totales.bruto)}</b></div>}
            {comparacion && (() => {
              const t = comparacion.filas.reduce((a, f) => ({ corte: a.corte + f.corte, prog: a.prog + f.programador }), { corte: 0, prog: 0 });
              const dif = t.prog - t.corte;
              const conDif = comparacion.filas.some((f) => f.diferencia);
              const n = (v) => Number(v || 0).toLocaleString('es-CO');
              return (
                <OverlayTrigger trigger="click" rootClose placement="bottom-start" overlay={(
                  <Popover style={{ maxWidth: 520 }}>
                    <Popover.Header as="div" className="small fw-semibold py-1">Cajas {comparacion.lugar}: Programación de Corte vs Programador</Popover.Header>
                    <Popover.Body className="p-2">
                      <Table size="sm" className="mb-0 small">
                        <thead><tr><th>Booking</th><th>Finca</th><th>Fruta</th><th className="text-end">Corte</th><th className="text-end">Programador</th><th className="text-end">Dif.</th></tr></thead>
                        <tbody>
                          {comparacion.filas.map((f) => (
                            <tr key={`${f.booking}|${f.finca}|${f.producto}`} className={f.diferencia ? 'table-danger' : ''}>
                              <td>{f.booking || '—'}</td><td>{f.finca || '—'}</td><td>{f.producto}</td><td className="text-end">{n(f.corte)}</td><td className="text-end">{n(f.programador)}</td>
                              <td className="text-end fw-semibold">{f.diferencia > 0 ? '+' : ''}{n(f.diferencia)}</td>
                            </tr>
                          ))}
                          {!comparacion.filas.length && <tr><td colSpan={6} className="text-muted">Sin cajas este día.</td></tr>}
                        </tbody>
                        <tfoot><tr className="fw-semibold"><td colSpan={3}>Total</td><td className="text-end">{n(t.corte)}</td><td className="text-end">{n(t.prog)}</td><td className="text-end">{dif > 0 ? '+' : ''}{n(dif)}</td></tr></tfoot>
                      </Table>
                    </Popover.Body>
                  </Popover>
                )}>
                  <div role="button" className={`vuce-kpi ${conDif ? 'border-danger' : ''}`} title={conDif ? 'Hay diferencias por booking, finca o fruta' : 'Sin diferencias'}>
                    <small>Cajas corte / programador</small>
                    <b>{n(t.corte)} / {n(t.prog)}</b>
                    {dif !== 0 && <b className="text-danger ms-1">({dif > 0 ? '+' : ''}{n(dif)})</b>}
                    {conDif
                      ? <FaExclamationTriangle className="text-danger ms-2" size={14} style={{ verticalAlign: '-2px' }} />
                      : <FaCheckCircle className="text-success ms-2" size={14} style={{ verticalAlign: '-2px' }} />}
                  </div>
                </OverlayTrigger>
              );
            })()}
            {totales.pendientes > 0 && <div className="vuce-kpi border-warning"><small>Sin Listado</small><b className="text-warning-emphasis">{totales.pendientes}</b></div>}
          </div>
          <div className="ms-auto d-flex gap-2">
            {hayFiltros && (
              <Button size="sm" variant="outline-warning" onClick={() => { setFiltros({}); setOrden(null); }}>
                <FaFilter className="me-1" />Quitar filtros ({filasVisibles.length}/{filas.length})
              </Button>
            )}
            <Button size="sm" variant="success" onClick={copiar} disabled={!filasVisibles.length}><FaCopy className="me-1" />Copiar tabla</Button>
            <Button size="sm" variant="link" className={`border-0 p-1 shadow-none lh-1 ${borrador ? 'text-primary' : 'text-secondary'}`} onClick={() => (borrador ? setBorrador(null) : abrirConfig())} title="Configuración" aria-label="Configuración">
              <FaCog size={18} />
            </Button>
          </div>
        </div>

        {borrador && (
          <div className="border rounded p-3 mb-3 bg-light">
            <div className="row g-3">
              <div className="col-md-5">
                {[['movimientos', 'Contenedores'], ['movimientosPuerto', 'Puerto']].map(([campo, titulo]) => (
                  <div key={campo} className="mb-2">
                    <div className="fw-semibold small mb-1">Movimientos en {titulo} <span className="text-muted fw-normal">(ninguno marcado = todos)</span></div>
                    <div style={{ maxHeight: 130, overflowY: 'auto' }}>
                      {tiposMovimiento.filter((t) => t.activo !== false).map((t) => (
                        <Form.Check key={t.id} id={`vuce-${campo}-${t.id}`} type="checkbox" className="small"
                          label={`${t.movimiento}${t.requiere_contenedor ? '' : ' (sin contenedor)'}`}
                          checked={(borrador[campo] || []).includes(Number(t.id))}
                          onChange={() => alternar(campo, Number(t.id))} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <div className="col-md-7">
                <div className="fw-semibold small mb-2">Productos que cuentan como sellos de botella <span className="text-muted fw-normal">(ninguno marcado = todos los seriales)</span></div>
                <Form.Control size="sm" className="mb-2" placeholder="Buscar producto…" value={filtroProducto} onChange={(e) => setFiltroProducto(e.target.value)} />
                <div style={{ maxHeight: 180, overflowY: 'auto' }}>
                  {productosFiltrados.map((p) => (
                    <Form.Check key={p.consecutivo} id={`vuce-prod-${p.consecutivo}`} type="checkbox" className="small"
                      label={`${p.consecutivo} — ${p.name}`}
                      checked={borrador.productosSello.includes(String(p.consecutivo))}
                      onChange={() => alternar('productosSello', String(p.consecutivo))} />
                  ))}
                </div>
              </div>
            </div>
            <hr className="my-3" />
            <div className="fw-semibold small mb-1">Usuarios que reciben la alerta por correo</div>
            <div className="small text-muted mb-2">
              Se envía cuando, después de «Actualizar pendientes», en una línea cambia la placa o el conductor, o se agrega, edita o quita otra placa/conductor.
            </div>
            <Form.Control size="sm" className="mb-2" list="vuce-usuarios" placeholder="Buscar usuario para agregar…" value={filtroUsuario}
              style={{ maxWidth: 360 }}
              onChange={(e) => {
                const v = e.target.value;
                const u = usuarios.find((x) => etiquetaUsuario(x) === v);
                if (u) {
                  if (!(borrador.alertaUsuarios || []).includes(u.username)) alternar('alertaUsuarios', u.username);
                  setFiltroUsuario('');
                } else setFiltroUsuario(v);
              }} />
            <datalist id="vuce-usuarios">
              {usuarios.filter((u) => !(borrador.alertaUsuarios || []).includes(u.username)).map((u) => <option key={u.username} value={etiquetaUsuario(u)} />)}
            </datalist>
            <div className="d-flex flex-wrap gap-1">
              {(borrador.alertaUsuarios || []).map((un) => {
                const u = usuarios.find((x) => x.username === un);
                return (
                  <span key={un} className="badge rounded-pill bg-primary d-inline-flex align-items-center gap-1 fw-normal" style={{ fontSize: '.8rem' }} title={u?.email}>
                    {u ? (`${u.nombre || ''} ${u.apellido || ''}`.trim() || un) : un}
                    <FaTimes role="button" aria-label={`Quitar ${un}`} onClick={() => alternar('alertaUsuarios', un)} />
                  </span>
                );
              })}
              {!(borrador.alertaUsuarios || []).length && <span className="small text-muted">Ningún usuario configurado.</span>}
            </div>
            <div className="d-flex justify-content-end gap-2 mt-3">
              <Button size="sm" variant="outline-secondary" onClick={() => setBorrador(null)}>Cancelar</Button>
              <Button size="sm" variant="primary" onClick={guardarConfig}>Guardar configuración</Button>
            </div>
          </div>
        )}

        {error && <div className="alert alert-danger py-2 small mb-2">{error}</div>}
        <div className="vuce-caja d-flex flex-column" style={{ flex: '1 1 auto', minHeight: 0 }}>
          {cargando ? (
            <div className="text-center py-5 text-muted"><Spinner animation="border" size="sm" className="me-2" />Consultando…</div>
          ) : (
            <div style={{ flex: '1 1 auto', minHeight: 0, overflow: 'auto' }}>
              <Table size="sm" bordered hover className="vuce-tabla align-middle mb-0 text-nowrap" style={{ width: 'auto', minWidth: '100%' }}>
                <thead>
                  <tr>{columnas.map(([c, t]) => (
                    <th key={c} className={c === 'contenedor' ? 'vuce-cont' : ''}>
                      <FiltroColumna
                        campo={c}
                        titulo={t}
                        valores={valoresPorColumna[c] || []}
                        seleccion={filtros[c] || null}
                        orden={orden}
                        onOrdenar={(dir) => setOrden(dir ? { campo: c, dir } : null)}
                        onFiltrar={(sel) => setFiltros((prev) => ({ ...prev, [c]: sel }))}
                      />
                    </th>
                  ))}</tr>
                </thead>
                <tbody>
                  {filasVisibles.length === 0 && (
                    <tr><td colSpan={columnas.length} className="text-center text-muted py-4">{filas.length ? 'Ningún registro coincide con los filtros.' : 'No hay registros para esta fecha.'}</td></tr>
                  )}
                  {filasVisibles.map((f) => (
                    <tr key={f.clave} className={f.nota ? 'table-warning' : ''} title={f.nota || undefined}>
                      {columnas.map(([c]) => {
                        if (c === 'placa') {
                          const varias = (f.placas || []).length > 1;
                          return (
                            <td key={c}>
                              <OverlayTrigger trigger="click" rootClose placement="left" overlay={PopoverPlacas(f.placas || [])}>
                                <Button variant="link" size="sm" className="p-0 fw-semibold text-decoration-none" style={{ fontSize: 'inherit' }}>
                                  {f.placa || '—'}
                                  {varias && <FaInfoCircle className="ms-1" title={`${f.placas.length} placas registradas`} />}
                                </Button>
                              </OverlayTrigger>
                            </td>
                          );
                        }
                        if (c === 'carga_refrigerada') return <td key={c} className="text-center"><span className="badge rounded-pill text-bg-light border text-success">true</span></td>;
                        if (c === 'sellos') return <td key={c} className={f.sellos?.length ? '' : 'text-muted'}>{f.sellos?.length ? f.sellos.join(', ') : '—'}</td>;
                        const num = NUMERICAS.has(c);
                        return <td key={c} className={num ? 'vuce-num' : (c === 'contenedor' ? 'vuce-cont' : '')}>{valorCelda(f, c)}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          )}
        </div>
        <div className="small text-muted mt-2 d-flex flex-wrap gap-3">
          {vista === 'contenedores' && <span>Listado y sellos según los contenedores vinculados con <b>«Actualizar pendientes»</b>.</span>}
          {sinVinculo && <span className="text-warning-emphasis"><span className="d-inline-block me-1 border" style={{ width: 10, height: 10, background: '#fff3cd' }} />Sin datos del Listado: actualice pendientes o revise el Listado.</span>}
          <span><FaInfoCircle className="text-primary me-1" />Más de una placa: clic en la placa para verlas.</span>
        </div>
      </>
  );

  if (embebido) {
    return (
      <div className="d-flex flex-column" style={{ height: 'calc(100vh - 170px)', minHeight: 420 }}>
        {estilos}
        {cuerpo}
      </div>
    );
  }
  return (
    <Modal show={show} onHide={onClose} fullscreen className="vuce-modal" dialogClassName="vuce-dialog">
      {estilos}
      {encabezado}
      <Modal.Body className="d-flex flex-column bg-light px-3 py-2" style={{ overflow: 'hidden' }}>
        {cuerpo}
      </Modal.Body>
    </Modal>
  );
}
