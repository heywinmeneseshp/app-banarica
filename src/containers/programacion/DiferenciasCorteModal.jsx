import React from 'react';
import { Button, Modal, Table } from 'react-bootstrap';
import { FaExclamationTriangle } from 'react-icons/fa';

const n = (v) => Number(v || 0).toLocaleString('es-CO');

// Tabla de lineas (dia, lugar, booking, finca, fruta) con cajas distintas entre Corte y Programador.
export function TablaDiferenciasCorte({ filas }) {
  return (
    <Table size="sm" bordered className="bg-white ld-tabla mb-0 small align-middle">
      <thead className="table-dark">
        <tr>
          <th>Fecha</th><th>Lugar</th><th>Booking</th><th>Finca</th><th>Fruta</th>
          <th className="text-end">Corte</th><th className="text-end">Programador</th><th className="text-end">Dif.</th>
        </tr>
      </thead>
      <tbody>
        {(filas || []).map((f) => (
          <tr key={`${f.fecha}|${f.lugar}|${f.booking}|${f.finca}|${f.producto}`}>
            <td>{f.fecha}</td><td>{f.lugar}</td><td>{f.booking || '—'}</td><td>{f.finca || '—'}</td><td>{f.producto}</td>
            <td className="text-end">{n(f.corte)}</td><td className="text-end">{n(f.programador)}</td>
            <td className={`text-end fw-semibold ${f.diferencia > 0 ? 'text-primary' : 'text-danger'}`}>{f.diferencia > 0 ? '+' : ''}{n(f.diferencia)}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

// Advertencia al "Actualizar pendientes": lineas (dia, lugar, booking, finca, fruta) donde las cajas
// del Programador no coinciden con las de la Programacion de Corte.
export default function DiferenciasCorteModal({ filas, onClose }) {
  return (
    <Modal show={Boolean(filas?.length)} onHide={onClose} size="lg" centered>
      <Modal.Header closeButton className="py-2">
        <Modal.Title className="h6 mb-0 d-flex align-items-center gap-2">
          <FaExclamationTriangle className="text-warning" />
          Diferencias con la Programación de Corte
        </Modal.Title>
      </Modal.Header>
      <Modal.Body className="p-2">
        <div className="small text-muted mb-2">
          Las cajas del Programador no coinciden con la Programación de Corte en estas líneas. Revise el booking, la finca o las cantidades.
        </div>
        <div style={{ maxHeight: '60vh', overflowY: 'auto' }}>
          <TablaDiferenciasCorte filas={filas} />
        </div>
      </Modal.Body>
      <Modal.Footer className="py-1">
        <Button size="sm" variant="secondary" onClick={onClose}>Entendido</Button>
      </Modal.Footer>
    </Modal>
  );
}
