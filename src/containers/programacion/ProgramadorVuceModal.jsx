import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge, Button, ButtonGroup, Form, Modal, OverlayTrigger, Popover, Spinner, Table } from 'react-bootstrap';
import { FaCog, FaCopy, FaInfoCircle, FaSyncAlt } from 'react-icons/fa';
import { informeVuce } from '@services/api/programaciones';
import { encontrarModulo, actualizarModulo } from '@services/api/configuracion';
import { listarProductos } from '@services/api/productos';

// Informe VUCE del Programador: contenedores del dia (o movimientos sin contenedor) con los datos
// del formulario VUCE. La configuracion (movimientos y productos de sellos) se guarda en el modulo
// de configuracion "VUCE".
const MODULO = 'VUCE';

const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const kg = (v) => (v === null || v === undefined || v === '' ? '' : Number(v).toLocaleString('es-CO', { maximumFractionDigits: 2 }));

const COLUMNAS = [
  ['contenedor', 'Contenedor'],
  ['naviera', 'Línea Naviera'],
  ['semana', 'Semana'],
  ['buque', 'Buque'],
  ['booking', 'Booking'],
  ['fecha_embarque', 'Fecha embarque'],
  ['peso_neto', 'Peso neto (kg)'],
  ['peso_bruto', 'Peso bruto (kg)'],
  ['conductor', 'Nombre del conductor'],
  ['cedula', 'Número de cédula'],
  ['placa', 'Placa vehículo'],
  ['sellos', 'Sellos de botella'],
  ['carga_refrigerada', 'Carga refrigerada'],
  ['transportadora', 'Empresa de transporte terrestre'],
];

const leerConfig = (res) => {
  try {
    const d = typeof res?.[0]?.detalles === 'string' ? JSON.parse(res[0].detalles) : (res?.[0]?.detalles || {});
    return {
      movimientos: Array.isArray(d.movimientos) ? d.movimientos.map(Number) : [],
      productosSello: Array.isArray(d.productosSello) ? d.productosSello.map(String) : [],
    };
  } catch {
    return { movimientos: [], productosSello: [] };
  }
};

const valorCelda = (fila, campo) => {
  if (campo === 'peso_neto' || campo === 'peso_bruto') return kg(fila[campo]);
  if (campo === 'sellos') return (fila.sellos || []).join(', ');
  if (campo === 'carga_refrigerada') return fila.carga_refrigerada ? 'true' : 'false';
  return fila[campo] ?? '';
};

const PopoverPlacas = (placas) => (
  <Popover style={{ maxWidth: 520 }}>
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

export default function ProgramadorVuceModal({ show, onClose, tiposMovimiento = [], setAlert }) {
  const [fecha, setFecha] = useState(hoy());
  const [vista, setVista] = useState('contenedores');
  const [config, setConfig] = useState({ movimientos: [], productosSello: [] });
  const [borrador, setBorrador] = useState(null);
  const [productos, setProductos] = useState([]);
  const [filtroProducto, setFiltroProducto] = useState('');
  const [filas, setFilas] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [configLista, setConfigLista] = useState(false);

  useEffect(() => {
    if (!show) return;
    let cancelado = false;
    encontrarModulo(MODULO, { syncWeeks: false })
      .then((res) => { if (!cancelado) setConfig(leerConfig(res)); })
      .catch(() => {})
      .finally(() => { if (!cancelado) setConfigLista(true); });
    return () => { cancelado = true; };
  }, [show]);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const res = await informeVuce({ fecha, vista, ...config });
      setFilas(res?.filas || []);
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
    setBorrador({ ...config });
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
    const lista = prev[campo];
    return { ...prev, [campo]: lista.includes(valor) ? lista.filter((x) => x !== valor) : [...lista, valor] };
  });

  const columnas = useMemo(() => (vista === 'contenedores'
    ? COLUMNAS
    : [['movimiento', 'Movimiento'], ...COLUMNAS.filter(([c]) => ['fecha_embarque', 'conductor', 'cedula', 'placa', 'transportadora'].includes(c))]),
  [vista]);

  const copiar = async () => {
    const texto = [columnas.map(([, t]) => t).join('\t'),
      ...filas.map((f) => columnas.map(([c]) => valorCelda(f, c)).join('\t'))].join('\n');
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

  return (
    <Modal show={show} onHide={onClose} fullscreen="lg-down" size="xl" dialogClassName="modal-90w" scrollable>
      <Modal.Header closeButton className="bg-dark text-white">
        <Modal.Title className="h6 mb-0">VUCE — {vista === 'contenedores' ? 'Contenedores' : 'Movimientos sin contenedor'} del día</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <div className="d-flex flex-wrap gap-2 align-items-end mb-3">
          <Form.Group>
            <Form.Label className="small mb-1">Fecha</Form.Label>
            <Form.Control type="date" size="sm" value={fecha} onChange={(e) => setFecha(e.target.value)} />
          </Form.Group>
          <ButtonGroup size="sm">
            <Button variant={vista === 'contenedores' ? 'primary' : 'outline-primary'} onClick={() => setVista('contenedores')}>Contenedores</Button>
            <Button variant={vista === 'sin_contenedor' ? 'primary' : 'outline-primary'} onClick={() => setVista('sin_contenedor')}>Sin contenedor</Button>
          </ButtonGroup>
          <Button size="sm" variant="outline-secondary" onClick={cargar} disabled={cargando}><FaSyncAlt className="me-1" />Consultar</Button>
          <Button size="sm" variant="outline-secondary" onClick={copiar} disabled={!filas.length}><FaCopy className="me-1" />Copiar tabla</Button>
          <Button size="sm" variant={borrador ? 'secondary' : 'outline-dark'} className="ms-auto" onClick={() => (borrador ? setBorrador(null) : abrirConfig())}>
            <FaCog className="me-1" />Configuración
          </Button>
        </div>

        {borrador && (
          <div className="border rounded p-3 mb-3 bg-light">
            <div className="row g-3">
              <div className="col-md-5">
                <div className="fw-semibold small mb-2">Movimientos que se muestran <span className="text-muted fw-normal">(ninguno marcado = todos)</span></div>
                <div style={{ maxHeight: 220, overflowY: 'auto' }}>
                  {tiposMovimiento.filter((t) => t.activo !== false).map((t) => (
                    <Form.Check key={t.id} id={`vuce-mov-${t.id}`} type="checkbox" className="small"
                      label={`${t.movimiento}${t.requiere_contenedor ? '' : ' (sin contenedor)'}`}
                      checked={borrador.movimientos.includes(Number(t.id))}
                      onChange={() => alternar('movimientos', Number(t.id))} />
                  ))}
                </div>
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
            <div className="d-flex justify-content-end gap-2 mt-3">
              <Button size="sm" variant="outline-secondary" onClick={() => setBorrador(null)}>Cancelar</Button>
              <Button size="sm" variant="primary" onClick={guardarConfig}>Guardar configuración</Button>
            </div>
          </div>
        )}

        {vista === 'contenedores' && (
          <div className="small text-muted mb-2">
            Los datos del Listado y los sellos se toman de los contenedores vinculados al presionar <b>«Actualizar pendientes»</b>. Si falta información, actualice pendientes primero.
          </div>
        )}
        {error && <div className="alert alert-danger py-2 small">{error}</div>}
        {cargando ? (
          <div className="text-center py-4"><Spinner animation="border" size="sm" /> Consultando…</div>
        ) : (
          <div className="table-responsive">
            <Table size="sm" bordered hover className="small align-middle mb-0">
              <thead className="table-dark">
                <tr>{columnas.map(([c, t]) => <th key={c} className="text-nowrap">{t}</th>)}</tr>
              </thead>
              <tbody>
                {filas.length === 0 && (
                  <tr><td colSpan={columnas.length} className="text-center text-muted py-3">No hay registros para esta fecha.</td></tr>
                )}
                {filas.map((f) => (
                  <tr key={f.clave} className={f.nota ? 'table-warning' : ''} title={f.nota || undefined}>
                    {columnas.map(([c]) => {
                      if (c === 'placa') {
                        const varias = (f.placas || []).length > 1;
                        return (
                          <td key={c} className="text-nowrap">
                            <OverlayTrigger trigger="click" rootClose placement="left" overlay={PopoverPlacas(f.placas || [])}>
                              <Button variant="link" size="sm" className="p-0 fw-semibold text-decoration-none">
                                {f.placa || '—'}
                                {varias && <FaInfoCircle className="ms-1 text-primary" title={`${f.placas.length} placas registradas`} />}
                              </Button>
                            </OverlayTrigger>
                          </td>
                        );
                      }
                      if (c === 'carga_refrigerada') return <td key={c}><Badge bg="info">true</Badge></td>;
                      const alinear = c === 'peso_neto' || c === 'peso_bruto' ? 'text-end' : '';
                      return <td key={c} className={alinear}>{valorCelda(f, c)}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        )}
        {sinVinculo && (
          <div className="small text-warning-emphasis mt-2">Las filas en amarillo no tienen datos del Listado: presione «Actualizar pendientes» o revise el Listado.</div>
        )}
      </Modal.Body>
      <Modal.Footer className="py-2">
        <span className="me-auto small text-muted">{filas.length} fila(s)</span>
        <Button size="sm" variant="secondary" onClick={onClose}>Cerrar</Button>
      </Modal.Footer>
    </Modal>
  );
}
