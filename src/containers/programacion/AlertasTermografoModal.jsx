import React from 'react';
import { Button, Modal, Table } from 'react-bootstrap';
import { FaExclamationTriangle } from 'react-icons/fa';

// Aviso despues de sincronizar con el Listado: frutas con un termografo de un tipo que el cliente no usa.
// La sincronizacion ya se hizo; solo informa (el correo lo envia la API).
export default function AlertasTermografoModal({ filas, onClose }) {
  if (!filas?.length) return null;
  return (
    <Modal show onHide={onClose} size="lg" centered>
      <Modal.Header closeButton>
        <Modal.Title className="fs-6 d-flex align-items-center gap-2">
          <FaExclamationTriangle className="text-warning" /> Termógrafo diferente al del cliente
        </Modal.Title>
      </Modal.Header>
      <Modal.Body className="small">
        <p className="mb-2">La sincronización se completó, pero estas frutas llevan un termógrafo de un tipo que su cliente no usa. Se envió el aviso por correo a los usuarios configurados.</p>
        <Table size="sm" bordered responsive className="mb-0 align-middle">
          <thead className="table-light">
            <tr><th>Contenedor</th><th>Cliente</th><th>Fruta (combo)</th><th>Termógrafo</th><th>Tipo asignado</th><th>Tipos del cliente</th></tr>
          </thead>
          <tbody>
            {filas.map((f, i) => (
              <tr key={`${f.contenedor}-${f.serial}-${f.combo}-${i}`}>
                <td className="fw-semibold">{f.contenedor}</td>
                <td>{f.cliente}</td>
                <td>{f.combo}</td>
                <td>{f.serial}</td>
                <td className="text-danger fw-semibold">{f.tipo}</td>
                <td>{f.permitidos}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Modal.Body>
      <Modal.Footer className="py-2">
        <Button size="sm" variant="secondary" onClick={onClose}>Entendido</Button>
      </Modal.Footer>
    </Modal>
  );
}
