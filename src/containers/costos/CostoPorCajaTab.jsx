import React, { Fragment, useCallback, useEffect, useState } from 'react';
import { Button, ButtonGroup, Col, Form, Modal, Row, Spinner } from 'react-bootstrap';
import { costosGet, formatoNumero } from './costosApi';

// Costos logisticos > Facturas > Costo por caja: costo promedio de una caja (general, por cliente y
// por tipo de caja). Usa el mismo reparto de "Costo por cliente" y divide el costo de cada
// contenedor entre sus cajas exportadas.
export default function CostoPorCajaTab() {
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [semana, setSemana] = useState('');
  const [concepto, setConcepto] = useState('');
  const [semanasSug, setSemanasSug] = useState([]);
  const [conceptosSug, setConceptosSug] = useState([]);
  const [datos, setDatos] = useState(null);
  const [moneda, setMoneda] = useState('USD');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  // Fila abierta con el desglose por item: "cliente:Nombre" o "tipo:Nombre".
  const [abierto, setAbierto] = useState('');
  // Modal con las facturas y lineas de un item: { grupo, nombre, concepto, lineas, cargando, error }.
  const [detalle, setDetalle] = useState(null);

  // Modal de lo que no entra en el promedio: { tipo: 'sinAsignar'|'sinCajas', datos, cargando, error }.
  const [pendientes, setPendientes] = useState(null);
  const verPendientes = async (tipo) => {
    setPendientes({ tipo, datos: null, cargando: true, error: '' });
    try {
      const q = new URLSearchParams({ signo: String(datos?.signo ?? 1) });
      if (desde) q.set('desde', desde);
      if (hasta) q.set('hasta', hasta);
      if (semana.trim()) q.set('semana', semana.trim());
      if (concepto.trim()) q.set('concepto', concepto.trim());
      const r = await costosGet(`/costo-por-caja/pendientes?${q}`);
      setPendientes((p) => (p ? { ...p, datos: r, cargando: false } : p));
    } catch (e) {
      setPendientes((p) => (p ? { ...p, cargando: false, error: e.message } : p));
    }
  };

  const verDetalle = async (grupo, nombre, concepto) => {
    setDetalle({ grupo, nombre, concepto, lineas: [], cargando: true, error: '' });
    try {
      const q = new URLSearchParams({ grupo, nombre, concepto, signo: String(datos?.signo ?? 1) });
      if (desde) q.set('desde', desde);
      if (hasta) q.set('hasta', hasta);
      if (semana.trim()) q.set('semana', semana.trim());
      const r = await costosGet(`/costo-por-caja/detalle?${q}`);
      setDetalle((d) => d && d.concepto === concepto && d.nombre === nombre ? { ...d, lineas: r.lineas || [], cargando: false } : d);
    } catch (e) {
      setDetalle((d) => (d ? { ...d, cargando: false, error: e.message } : d));
    }
  };

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const q = new URLSearchParams();
      if (desde) q.set('desde', desde);
      if (hasta) q.set('hasta', hasta);
      if (semana.trim()) q.set('semana', semana.trim());
      if (concepto.trim()) q.set('concepto', concepto.trim());
      setDatos(await costosGet(`/costo-por-caja${q.toString() ? `?${q}` : ''}`));
    } catch (e) {
      setError(e.message);
      setDatos(null);
    }
    setCargando(false);
  }, [desde, hasta, semana, concepto]);

  useEffect(() => {
    const t = setTimeout(cargar, 400);
    return () => clearTimeout(t);
  }, [cargar]);

  useEffect(() => {
    if (semana.length < 2) { setSemanasSug([]); return undefined; }
    const t = setTimeout(() => costosGet(`/semanas?q=${encodeURIComponent(semana)}`).then((d) => setSemanasSug(Array.isArray(d) ? d.slice(0, 12) : [])).catch(() => setSemanasSug([])), 250);
    return () => clearTimeout(t);
  }, [semana]);
  useEffect(() => {
    if (concepto.length < 2) { setConceptosSug([]); return undefined; }
    const t = setTimeout(() => costosGet(`/items-catalog?q=${encodeURIComponent(concepto)}`).then((d) => setConceptosSug(Array.isArray(d) ? d.slice(0, 12) : [])).catch(() => setConceptosSug([])), 250);
    return () => clearTimeout(t);
  }, [concepto]);

  const usd = moneda === 'USD';
  const total = (f) => (usd ? f.totalUsd : f.total);
  const porCaja = (f) => (usd ? f.porCajaUsd : f.porCaja);
  const decTotal = usd ? 2 : 0;
  const decCaja = usd ? 4 : 2;
  const general = datos?.general;

  const Tabla = ({ titulo, etiqueta, filas, grupo }) => (
    <div className="col-12 col-xl-6">
      <div className="small fw-semibold mb-1">{titulo}</div>
      <div className="table-responsive">
        <table className="table table-striped table-bordered table-sm text-center align-middle mb-0">
          <thead className="align-middle">
            <tr>
              <th className="text-custom-small">{etiqueta}</th>
              <th className="text-custom-small">Cajas</th>
              <th className="text-custom-small">% cajas</th>
              <th className="text-custom-small">Costo total ({moneda})</th>
              <th className="text-custom-small">Costo por caja ({moneda})</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => {
              const clave = `${grupo}:${f.nombre}`;
              const abiertoFila = abierto === clave;
              return (
                <Fragment key={f.nombre}>
                  <tr
                    style={{ cursor: 'pointer' }}
                    className={abiertoFila ? 'table-active' : ''}
                    onClick={() => setAbierto(abiertoFila ? '' : clave)}
                    title="Ver el desglose por ítem"
                  >
                    <td className="text-custom-small text-start">
                      <span className="text-muted me-1">{abiertoFila ? '▾' : '▸'}</span>{f.nombre}
                    </td>
                    <td className="text-custom-small">{formatoNumero(f.cajas, 0)}</td>
                    <td className="text-custom-small">{general?.cajas ? formatoNumero((f.cajas / general.cajas) * 100, 1) : '-'}%</td>
                    <td className="text-custom-small">{formatoNumero(total(f), decTotal)}</td>
                    <td className="text-custom-small fw-semibold">{formatoNumero(porCaja(f), decCaja)}</td>
                  </tr>
                  {abiertoFila && (f.items || []).map((it) => (
                    <tr
                      key={`${clave}|${it.nombre}`}
                      className="bg-white"
                      style={{ cursor: 'pointer' }}
                      title="Ver las facturas y líneas de este ítem"
                      onClick={() => verDetalle(grupo, f.nombre, it.nombre)}
                    >
                      <td className="text-custom-small text-start ps-4 text-primary">{it.nombre}</td>
                      <td className="text-custom-small" />
                      <td className="text-custom-small text-muted">{total(f) ? formatoNumero((total(it) / total(f)) * 100, 1) : '-'}%</td>
                      <td className="text-custom-small text-muted">{formatoNumero(total(it), decTotal)}</td>
                      <td className="text-custom-small text-muted">{formatoNumero(porCaja(it), decCaja)}</td>
                    </tr>
                  ))}
                </Fragment>
              );
            })}
            {!cargando && filas.length === 0 && (
              <tr><td colSpan={5} className="text-custom-small text-muted py-3">Sin datos</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div>
      <h5 className="mb-0">Costo promedio por caja</h5>
      <div className="small text-muted mb-2">
        El costo de cada contenedor (mismo reparto de «Costo por cliente») se divide entre sus cajas exportadas; cada caja se asigna a su cliente y a su tipo de caja.
      </div>

      <Row className="g-2 align-items-end mb-3">
        <Col xs={6} md="auto">
          <Form.Label className="small mb-0 text-muted">Facturas desde</Form.Label>
          <Form.Control size="sm" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
        </Col>
        <Col xs={6} md="auto">
          <Form.Label className="small mb-0 text-muted">Facturas hasta</Form.Label>
          <Form.Control size="sm" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </Col>
        <Col xs={6} md="auto">
          <Form.Label className="small mb-0 text-muted">Semana</Form.Label>
          <Form.Control size="sm" list="costo-caja-semanas" placeholder="Ej: S43-2026" value={semana} onChange={(e) => setSemana(e.target.value)} />
          <datalist id="costo-caja-semanas">{semanasSug.map((x) => <option key={x.consecutivo} value={x.consecutivo} />)}</datalist>
        </Col>
        <Col xs={6} md={3}>
          <Form.Label className="small mb-0 text-muted">Ítem facturado</Form.Label>
          <Form.Control size="sm" list="costo-caja-items" placeholder="Concepto..." value={concepto} onChange={(e) => setConcepto(e.target.value)} />
          <datalist id="costo-caja-items">{conceptosSug.map((x) => <option key={x.id} value={x.nombre} />)}</datalist>
        </Col>
        <Col xs={12} md="auto">
          <Form.Label className="small mb-0 text-muted d-block">Ver en</Form.Label>
          <ButtonGroup size="sm">
            <Button variant={usd ? 'outline-primary' : 'primary'} onClick={() => setMoneda('COP')}>Pesos (COP)</Button>
            <Button variant={usd ? 'primary' : 'outline-primary'} onClick={() => setMoneda('USD')}>Dólares (USD)</Button>
          </ButtonGroup>
        </Col>
        <Col xs={12} md="auto">
          <Button size="sm" variant="outline-secondary" className="w-100" onClick={cargar} disabled={cargando}>
            {cargando ? <Spinner size="sm" animation="border" /> : 'Actualizar'}
          </Button>
        </Col>
      </Row>

      {error && <div className="alert alert-danger py-1 px-2 small">{error}</div>}

      {general && (
        <div className="d-flex flex-wrap gap-2 mb-3">
          <div className="border-start border-4 border-success bg-white shadow-sm px-3 py-2">
            <div className="small text-muted">Costo promedio de una caja</div>
            <div className="fs-4 fw-bold text-success">{usd ? 'US$ ' : '$ '}{formatoNumero(porCaja(general), decCaja)}</div>
          </div>
          <div className="border-start border-4 border-secondary bg-white shadow-sm px-3 py-2">
            <div className="small text-muted">Costo total ({moneda})</div>
            <div className="fs-5 fw-semibold">{formatoNumero(total(general), decTotal)}</div>
          </div>
          <div className="border-start border-4 border-secondary bg-white shadow-sm px-3 py-2">
            <div className="small text-muted">Cajas</div>
            <div className="fs-5 fw-semibold">{formatoNumero(general.cajas, 0)}</div>
          </div>
          <div className="border-start border-4 border-secondary bg-white shadow-sm px-3 py-2">
            <div className="small text-muted">Contenedores</div>
            <div className="fs-5 fw-semibold">{formatoNumero(general.contenedores, 0)}</div>
          </div>
        </div>
      )}

      {datos && (datos.costoSinAsignar !== 0 || datos.contenedoresSinCajas > 0 || (usd && datos.itemsSinTrm > 0)) && (
        <div className="small text-muted mb-2">
          No entran en el promedio:
          {datos.costoSinAsignar !== 0 && (
            <> <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={() => verPendientes('sinAsignar')}>
              {formatoNumero(datos.costoSinAsignar, 0)} COP sin contenedor («Sin asignar»)
            </button>.</>
          )}
          {datos.contenedoresSinCajas > 0 && (
            <> <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={() => verPendientes('sinCajas')}>
              {datos.contenedoresSinCajas} contenedor(es) con costo pero sin cajas en el listado ({formatoNumero(datos.costoSinCajas, 0)} COP)
            </button>.</>
          )}
          {usd && datos.itemsSinTrm > 0 && <> {datos.itemsSinTrm} ítem(s) en pesos sin TRM para su fecha.</>}
        </div>
      )}

      {datos?.tiposCosto?.length > 0 && (
        <div className="mb-3">
          <div className="small fw-semibold mb-1">Por tipo de costo</div>
          <div className="table-responsive">
            <table className="table table-striped table-bordered table-sm text-center align-middle mb-0">
              <thead className="align-middle">
                <tr>
                  <th className="text-custom-small">Tipo de costo</th>
                  <th className="text-custom-small">Contenedores</th>
                  <th className="text-custom-small">Cajas</th>
                  <th className="text-custom-small">Costo total ({moneda})</th>
                  <th className="text-custom-small" title="Costo del tipo dividido entre todas las cajas: cuánto suma al costo promedio de una caja">Aporte al costo por caja ({moneda})</th>
                  <th className="text-custom-small" title="Costo del tipo dividido solo entre las cajas de los contenedores a los que aplica">Costo por caja donde aplica ({moneda})</th>
                </tr>
              </thead>
              <tbody>
                {datos.tiposCosto.map((tc) => (
                  <tr key={tc.codigo || 'sin'}>
                    <td className={`text-custom-small text-start ${tc.codigo ? 'fw-semibold' : 'text-muted fst-italic'}`}>{tc.nombre}</td>
                    <td className="text-custom-small">{formatoNumero(tc.contenedores, 0)}</td>
                    <td className="text-custom-small">{formatoNumero(tc.cajas, 0)}</td>
                    <td className="text-custom-small">{formatoNumero(usd ? tc.totalUsd : tc.total, decTotal)}</td>
                    <td className="text-custom-small">{formatoNumero(usd ? tc.aportePorCajaUsd : tc.aportePorCaja, decCaja)}</td>
                    <td className="text-custom-small fw-semibold">{formatoNumero(usd ? tc.porCajaUsd : tc.porCaja, decCaja)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="text-muted mt-1" style={{ fontSize: '.75rem' }}>
            El tipo de costo se toma de la línea de factura o, si no lo tiene, del ítem en el Maestro de ítems. «Aporte» = lo que suma al costo promedio de una caja; «donde aplica» = costo por caja solo en los contenedores inspeccionados, de puerto o de finca.
          </div>
        </div>
      )}

      <div className="row g-3">
        <Tabla titulo="Por cliente" etiqueta="Cliente" grupo="cliente" filas={datos?.clientes || []} />
        <Tabla titulo="Por tipo de caja" etiqueta="Tipo de caja" grupo="tipo" filas={datos?.tiposCaja || []} />
      </div>
      <Modal show={!!pendientes} onHide={() => setPendientes(null)} size="xl" scrollable>
        <Modal.Header closeButton className="py-2">
          <Modal.Title className="h6 mb-0">
            {pendientes?.tipo === 'sinCajas' ? 'Contenedores con costo y sin cajas en el listado' : 'Líneas sin contenedor («Sin asignar»)'}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {pendientes?.cargando && <div className="text-center py-4"><Spinner size="sm" animation="border" /></div>}
          {pendientes?.error && <div className="alert alert-danger py-1 px-2 small">{pendientes.error}</div>}
          {pendientes?.datos && pendientes.tipo === 'sinAsignar' && (
            <>
              <div className="small text-muted mb-2">
                Estas líneas no se pudieron repartir en ningún contenedor. Corrija la asociación de la línea en la factura (contenedor, booking, semana o mes), o cargue el listado que falta.
              </div>
              <div className="table-responsive">
                <table className="table table-striped table-bordered table-sm text-center align-middle mb-0">
                  <thead className="align-middle">
                    <tr>
                      <th className="text-custom-small">Factura</th>
                      <th className="text-custom-small">Fecha</th>
                      <th className="text-custom-small">Proveedor</th>
                      <th className="text-custom-small">Concepto</th>
                      <th className="text-custom-small">Valor línea</th>
                      <th className="text-custom-small">Asociada a</th>
                      <th className="text-custom-small">Motivo</th>
                      <th className="text-custom-small">Valor ({moneda})</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendientes.datos.sinAsignar.map((l) => (
                      <tr key={l.id}>
                        <td className="text-custom-small fw-semibold">{l.numero_factura || `#${l.factura_id}`}</td>
                        <td className="text-custom-small text-nowrap">{l.fecha}</td>
                        <td className="text-custom-small text-start">{l.proveedor || '-'}</td>
                        <td className="text-custom-small text-start">{l.concepto}</td>
                        <td className="text-custom-small text-nowrap">{formatoNumero(l.cantidad * l.valor_unitario, 2)} {l.divisa}</td>
                        <td className="text-custom-small">{l.nivel}{l.asociado ? `: ${l.asociado}` : ''}</td>
                        <td className="text-custom-small text-danger">{l.motivo}</td>
                        <td className="text-custom-small">{formatoNumero(total(l), decTotal)}</td>
                      </tr>
                    ))}
                    {pendientes.datos.sinAsignar.length === 0 && <tr><td colSpan={8} className="text-custom-small text-muted py-3">Sin líneas</td></tr>}
                  </tbody>
                  {pendientes.datos.sinAsignar.length > 0 && (
                    <tfoot>
                      <tr>
                        <th className="text-custom-small text-end" colSpan={7}>Total ({pendientes.datos.sinAsignar.length} líneas)</th>
                        <th className="text-custom-small">{formatoNumero(pendientes.datos.sinAsignar.reduce((s2, l) => s2 + total(l), 0), decTotal)}</th>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </>
          )}
          {pendientes?.datos && pendientes.tipo === 'sinCajas' && (
            <>
              <div className="small text-muted mb-2">
                Estos contenedores recibieron costo pero en el listado no tienen cajas (o el embarque no tiene semana), así que no se puede calcular su costo por caja.
              </div>
              <div className="table-responsive">
                <table className="table table-striped table-bordered table-sm text-center align-middle mb-0">
                  <thead className="align-middle">
                    <tr>
                      <th className="text-custom-small">Contenedor</th>
                      <th className="text-custom-small">Semana</th>
                      <th className="text-custom-small">Booking</th>
                      <th className="text-custom-small">Cliente</th>
                      <th className="text-custom-small">Costo ({moneda})</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendientes.datos.sinCajas.map((c) => (
                      <tr key={`${c.contenedor}|${c.semana}`}>
                        <td className="text-custom-small fw-semibold">{c.contenedor}</td>
                        <td className="text-custom-small">{c.semana || '-'}</td>
                        <td className="text-custom-small">{c.booking || '-'}</td>
                        <td className="text-custom-small text-start">{c.cliente}</td>
                        <td className="text-custom-small">{formatoNumero(total(c), decTotal)}</td>
                      </tr>
                    ))}
                    {pendientes.datos.sinCajas.length === 0 && <tr><td colSpan={5} className="text-custom-small text-muted py-3">Sin contenedores</td></tr>}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Modal.Body>
      </Modal>
      <Modal show={!!detalle} onHide={() => setDetalle(null)} size="xl" scrollable>
        <Modal.Header closeButton className="py-2">
          <Modal.Title className="h6 mb-0">
            {detalle?.concepto}
            <div className="small text-muted fw-normal">
              {detalle?.grupo === 'tipo' ? 'Tipo de caja' : 'Cliente'}: {detalle?.nombre}
            </div>
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {detalle?.cargando && <div className="text-center py-4"><Spinner size="sm" animation="border" /></div>}
          {detalle?.error && <div className="alert alert-danger py-1 px-2 small">{detalle.error}</div>}
          {detalle && !detalle.cargando && !detalle.error && (() => {
            const facturas = new Map();
            for (const l of detalle.lineas) {
              if (!facturas.has(l.factura_id)) facturas.set(l.factura_id, { ...l, lineas: [], parte: 0, parteUsd: 0 });
              const fa = facturas.get(l.factura_id);
              fa.lineas.push(l);
              fa.parte += l.parte;
              fa.parteUsd += l.parteUsd;
            }
            const parte = (x) => (usd ? x.parteUsd : x.parte);
            const totalParte = detalle.lineas.reduce((s, l) => s + parte(l), 0);
            return (
              <>
                <div className="small text-muted mb-2">
                  {facturas.size} factura(s) · {detalle.lineas.length} línea(s). «Parte asignada» es lo que le toca a este {detalle.grupo === 'tipo' ? 'tipo de caja' : 'cliente'} de cada línea según el reparto por contenedores y cajas.
                </div>
                <div className="table-responsive">
                  <table className="table table-bordered table-sm text-center align-middle mb-0">
                    <thead className="align-middle">
                      <tr>
                        <th className="text-custom-small">Factura</th>
                        <th className="text-custom-small">Fecha</th>
                        <th className="text-custom-small">Proveedor</th>
                        <th className="text-custom-small">Tipo</th>
                        <th className="text-custom-small">Cantidad</th>
                        <th className="text-custom-small">Valor unitario</th>
                        <th className="text-custom-small">Valor línea</th>
                        <th className="text-custom-small">Asociado a</th>
                        <th className="text-custom-small">Contenedores</th>
                        <th className="text-custom-small">Parte asignada ({moneda})</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...facturas.values()].map((fa) => (
                        <Fragment key={fa.factura_id}>
                          <tr className="table-light">
                            <td className="text-custom-small fw-semibold">{fa.numero_factura || `#${fa.factura_id}`}</td>
                            <td className="text-custom-small">{fa.fecha}</td>
                            <td className="text-custom-small text-start">{fa.proveedor || '-'}</td>
                            <td className="text-custom-small">{fa.tipo || '-'}</td>
                            <td className="text-custom-small" colSpan={5} />
                            <td className="text-custom-small fw-semibold">{formatoNumero(parte(fa), decTotal)}</td>
                          </tr>
                          {fa.lineas.map((l) => (
                            <tr key={l.id}>
                              <td className="text-custom-small text-muted" colSpan={4}>{l.concepto}</td>
                              <td className="text-custom-small">{formatoNumero(l.cantidad, 2)}</td>
                              <td className="text-custom-small">{formatoNumero(l.valor_unitario, 2)} {l.divisa}</td>
                              <td className="text-custom-small">{formatoNumero(l.valor_linea, 2)} {l.divisa}</td>
                              <td className="text-custom-small">{l.nivel}{l.asociado ? `: ${l.asociado}` : ''}</td>
                              <td className="text-custom-small">{l.contenedores}</td>
                              <td className="text-custom-small">{formatoNumero(parte(l), decTotal)}</td>
                            </tr>
                          ))}
                        </Fragment>
                      ))}
                      {detalle.lineas.length === 0 && (
                        <tr><td colSpan={10} className="text-custom-small text-muted py-3">Sin líneas</td></tr>
                      )}
                    </tbody>
                    {detalle.lineas.length > 0 && (
                      <tfoot>
                        <tr>
                          <th className="text-custom-small text-end" colSpan={9}>Total</th>
                          <th className="text-custom-small">{formatoNumero(totalParte, decTotal)}</th>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </>
            );
          })()}
        </Modal.Body>
      </Modal>
    </div>
  );
}
