import React, { useEffect, useState } from 'react';
import { Button } from 'react-bootstrap';
import { FaCloudUploadAlt } from 'react-icons/fa';
import { listarCola, suscribirCola } from '@utils/offline/cola';
import { EVENTO_ABRIR_COLA } from './EstadoOffline';

// Contador de operaciones guardadas sin internet (encabezado). Solo aparece si hay pendientes;
// al tocarlo abre el panel de la cola.
export default function ContadorCola() {
  const [pendientes, setPendientes] = useState(0);
  const [rechazadas, setRechazadas] = useState(0);

  useEffect(() => {
    const contar = (lista) => {
      setPendientes(lista.filter((i) => i.estado !== 'enviada').length);
      setRechazadas(lista.filter((i) => i.estado === 'error').length);
    };
    listarCola().then(contar);
    return suscribirCola(contar);
  }, []);

  if (pendientes === 0) return null;

  return (
    <Button
      variant="link"
      size="sm"
      onClick={() => window.dispatchEvent(new Event(EVENTO_ABRIR_COLA))}
      className="position-relative w-auto d-inline-flex align-items-center justify-content-center px-2 py-1 text-white text-decoration-none border-0 shadow-none"
      title={`${pendientes} operacion(es) guardada(s) sin internet${rechazadas ? `, ${rechazadas} rechazada(s)` : ''}`}
      aria-label="Operaciones sin enviar"
    >
      <FaCloudUploadAlt />
      <span
        className={`position-absolute badge rounded-pill ${rechazadas ? 'bg-danger' : 'bg-warning text-dark'}`}
        style={{ top: -2, right: -4, fontSize: '0.65rem' }}
      >
        {pendientes > 99 ? '99+' : pendientes}
      </span>
    </Button>
  );
}
