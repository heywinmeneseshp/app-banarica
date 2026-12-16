import React, { useEffect, useState } from 'react';
import { Button, Modal } from 'react-bootstrap';
import { FaExclamationTriangle } from 'react-icons/fa';
import { TablaDiferenciasCorte } from './DiferenciasCorteModal';

const CONTAINER_CHIP_LIMIT = 20;

function ContainerChips({ contenedores = [] }) {
  if (!contenedores.length) {
    return <span className="text-muted">-</span>;
  }

  const visibles = contenedores.slice(0, CONTAINER_CHIP_LIMIT);
  const restantes = contenedores.length - visibles.length;

  return (
    <div className="d-flex flex-wrap gap-1">
      {visibles.map((contenedor) => (
        <span
          key={contenedor}
          className="badge rounded-pill text-bg-dark fw-normal text-break"
          style={{ fontSize: '0.72rem', maxWidth: '100%' }}
        >
          {contenedor}
        </span>
      ))}
      {restantes > 0 && (
        <span className="badge rounded-pill text-bg-secondary fw-normal" style={{ fontSize: '0.72rem' }}>
          +{restantes} más
        </span>
      )}
    </div>
  );
}

function ListadoDiferenciasModal({ diferenciasListado, show, syncingListado, onClose, onContinue }) {
  const totales = diferenciasListado?.totales || {};
  const skippedRows = diferenciasListado?.skippedRows || [];
  const haySkipped = skippedRows.length > 0;
  const soloListadoRows = diferenciasListado?.soloListadoRows || [];
  const haySoloListado = soloListadoRows.length > 0;

  // Unidades que el usuario marco explicitamente para quitar del Listado —
  // arranca vacio a proposito: una unidad que esta en Listado pero no en
  // Programador ya NO se deshabilita sola, el usuario decide caso por caso
  // (pedido explicito, antes se quitaban todas al continuar).
  const [idsAQuitar, setIdsAQuitar] = useState(() => new Set());

  useEffect(() => {
    setIdsAQuitar(new Set());
  }, [diferenciasListado]);

  const toggleQuitar = (id) => {
    setIdsAQuitar((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const corte = diferenciasListado?.corte || [];
  const detalleCajas = (diferenciasListado?.porDia || []).flatMap((dia) => (dia.detalleCajas || []).map((d) => ({ ...d, fecha: dia.fecha })));
  const n = (v) => Number(v || 0).toLocaleString('es-CO');
  const signo = (v) => `${v > 0 ? '+' : ''}${n(v)}`;
  const kpis = [
    ['Líneas por actualizar', totales.programacion ?? 0, '', 'Líneas pendientes del Programador que se van a llevar al Listado.'],
    ['Encontradas en Listado', totales.coincidencias ?? 0, '', 'Líneas del Programador de esos días cuyo contenedor ya está en el Listado.'],
    ['No están en Listado', totales.soloProgramacion ?? 0, 'text-warning-emphasis', 'Contenedores programados que no aparecen en el Listado.'],
    ['Sobran en Listado', totales.soloListado ?? 0, 'text-danger', 'Contenedores del Listado sin línea en el Programador.'],
    ['Cajas ≠ Listado', totales.cajasDifieren ?? 0, 'text-danger', 'Contenedores con otra cantidad de cajas en el Listado.'],
    ['Cajas ≠ Corte', corte.length, 'text-danger', 'Booking, finca y fruta con cajas distintas a la Programación de Corte.'],
    ...(haySkipped ? [['Sin almacén destino', skippedRows.length, 'text-secondary', 'Líneas que no se pueden sincronizar.']] : []),
  ];

  const Seccion = ({ titulo, ayuda, children }) => (
    <section className="mb-3">
      <div className="d-flex align-items-baseline gap-2 border-bottom pb-1 mb-2">
        <h6 className="mb-0 fw-semibold" style={{ fontSize: '.92rem' }}>{titulo}</h6>
        {ayuda && <span className="small text-muted">{ayuda}</span>}
      </div>
      <div className="table-responsive" style={{ maxHeight: 240 }}>{children}</div>
    </section>
  );

  return (
    <Modal show={show} onHide={onClose} centered size="xl" scrollable>
      <style>{`
        .ld-tabla { font-size: .84rem; margin: 0; }
        .ld-tabla thead th { background: #212529; color: #fff; font-weight: 600; position: sticky; top: 0; z-index: 1; white-space: nowrap; }
        .ld-tabla td, .ld-tabla th { padding: .3rem .55rem; vertical-align: middle; text-align: center !important; }
        .ld-kpi { border: 1px solid #dee2e6; background: #fff; padding: .3rem .5rem; text-align: center; line-height: 1.15; min-width: 7.5rem; }
        .ld-kpi small { display: block; color: #6c757d; font-size: .7rem; }
        .ld-kpi b { font-size: 1.05rem; }
      `}</style>
      <Modal.Header closeButton closeVariant="white" className="bg-dark text-white py-2">
        <Modal.Title className="h6 mb-0 d-flex align-items-center gap-2">
          <FaExclamationTriangle className="text-warning" />
          Revise las diferencias antes de actualizar
        </Modal.Title>
      </Modal.Header>
      <Modal.Body className="bg-light">
        <div className="d-flex flex-wrap gap-2 mb-3">
          {kpis.map(([t, v, c, ayuda]) => (
            <div key={t} className="ld-kpi" title={ayuda}><small>{t}</small><b className={v ? c : 'text-success'}>{v}</b></div>
          ))}
        </div>

        {detalleCajas.length > 0 && (
          <Seccion titulo="Programador vs Listado" ayuda="El contenedor está en el Listado con otra cantidad; al continuar toma la del Programador.">
            <table className="table table-sm table-bordered bg-white ld-tabla">
              <thead><tr><th>Fecha</th><th>Contenedor</th><th>Booking</th><th className="text-end">Programador</th><th className="text-end">Listado</th><th className="text-end">Dif.</th></tr></thead>
              <tbody>
                {detalleCajas.map((d, i) => (
                  <tr key={`${d.fecha}-${d.contenedor}-${i}`}>
                    <td className="text-nowrap">{d.fecha}</td>
                    <td className="fw-semibold">{d.contenedor || '—'}</td>
                    <td>{d.booking || '—'}</td>
                    <td className="text-end">{n(d.programador)}</td>
                    <td className="text-end">{n(d.listado)}</td>
                    <td className={`text-end fw-semibold ${d.programador - d.listado > 0 ? 'text-primary' : 'text-danger'}`}>{signo(d.programador - d.listado)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Seccion>
        )}

        {corte.length > 0 && (
          <Seccion titulo="Programador vs Programación de Corte" ayuda="Cajas distintas a lo planeado para el booking, finca y fruta.">
            <TablaDiferenciasCorte filas={corte} />
          </Seccion>
        )}

        {(diferenciasListado?.porDia || []).some((d) => d.soloProgramacion?.length) && (
          <Seccion titulo="No están en Listado" ayuda="Contenedores programados que no se encontraron en el Listado.">
            <table className="table table-sm table-bordered bg-white ld-tabla">
              <thead><tr><th style={{ width: '8rem' }}>Fecha</th><th>Contenedores</th></tr></thead>
              <tbody>
                {(diferenciasListado?.porDia || []).filter((d) => d.soloProgramacion?.length).map((dia) => (
                  <tr key={dia.fecha}><td className="text-nowrap">{dia.fecha}</td><td><ContainerChips contenedores={dia.soloProgramacion} /></td></tr>
                ))}
              </tbody>
            </table>
          </Seccion>
        )}

        {haySoloListado && (
          <Seccion titulo="Sobran en Listado" ayuda={`Sin línea en el Programador. Marque las que quiere quitar del Listado (${idsAQuitar.size} de ${soloListadoRows.length}); las demás quedan igual.`}>
            <table className="table table-sm table-bordered bg-white ld-tabla">
              <thead><tr><th className="text-center" style={{ width: '1%' }}>Quitar</th><th>Fecha</th><th>Contenedor</th><th>BL</th></tr></thead>
              <tbody>
                {soloListadoRows.map((row) => (
                  <tr key={row.id}>
                    <td className="text-center">
                      <input type="checkbox" className="form-check-input m-0" checked={idsAQuitar.has(row.id)} onChange={() => toggleQuitar(row.id)} aria-label={`Quitar ${row.contenedor} del Listado`} />
                    </td>
                    <td className="text-nowrap">{row.fecha || '—'}</td>
                    <td className="fw-semibold">{row.contenedor || '—'}</td>
                    <td>{row.bl || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Seccion>
        )}

        {haySkipped && (
          <Seccion titulo="Sin almacén destino" ayuda="No se pueden sincronizar.">
            <table className="table table-sm table-bordered bg-white ld-tabla">
              <thead><tr><th>Fecha</th><th>BL</th><th>Contenedor</th><th>Motivo</th></tr></thead>
              <tbody>
                {skippedRows.map((item, index) => (
                  <tr key={`${item.contenedor || 'sin-contenedor'}-${item.fecha || 'sin-fecha'}-${index}`}>
                    <td>{item.fecha || '—'}</td><td>{item.bl || '—'}</td><td>{item.contenedor || '—'}</td><td>{item.reason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Seccion>
        )}
      </Modal.Body>
      <Modal.Footer className="py-2">
        <span className="small text-muted me-auto">Las líneas que coinciden se actualizan en el Listado al continuar.</span>
        <Button variant="outline-secondary" onClick={onClose} disabled={syncingListado}>Cancelar</Button>
        <Button variant="success" onClick={() => onContinue([...idsAQuitar])} disabled={syncingListado}>
          {syncingListado ? 'Sincronizando...' : 'Continuar'}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}

export default ListadoDiferenciasModal;