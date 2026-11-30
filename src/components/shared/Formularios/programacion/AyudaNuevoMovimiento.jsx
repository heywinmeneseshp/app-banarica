import React from "react";
import { Button, OverlayTrigger, Popover } from "react-bootstrap";
import { FaCheckCircle, FaExclamationTriangle, FaInfoCircle, FaLightbulb, FaMinus, FaRegTrashAlt, FaUndoAlt } from "react-icons/fa";

// Boton de informacion del modal "Nuevo movimiento": explica como funciona.
export default function AyudaNuevoMovimiento() {
  return (
    <OverlayTrigger
          trigger="click"
          rootClose
          placement="bottom-start"
          overlay={(
            <Popover id="ayuda-nuevo-movimiento" style={{ maxWidth: "34rem" }}>
              <Popover.Header as="div" className="fw-semibold small">¿Como funciona?</Popover.Header>
              <Popover.Body className="small">
                <ol className="ps-3 mb-2">
                  <li className="mb-1"><b>Datos generales:</b> semana, fecha, vehiculo y conductor. Son los mismos para todas las lineas del recorrido.</li>
                  <li className="mb-1"><b>Recorrido:</b> agrega las ubicaciones en el orden en que el vehiculo las visita. Cada par de ubicaciones seguidas genera una linea (tramo); con una sola ubicacion se genera una linea.</li>
                  <li className="mb-1"><b>Detalle de cada linea:</b> producto, cajas, naviera, destino, buque, Booking, movimiento y contenedor. El movimiento es obligatorio; el contenedor solo se pide si el movimiento lo requiere (o marca <i>DEMO</i> si aun esta pendiente). Si el movimiento es <i>Puerto</i>, no se piden naviera, destino, buque ni Booking.</li>
                </ol>
                <div className="mb-1"><b>Programacion de Corte:</b> si la semana tiene programacion, cada linea se compara con lo programado para su finca (origen o destino segun el campo <i>Finca en</i> del movimiento):</div>
                <ul className="ps-3 mb-2 list-unstyled">
                  <li><FaLightbulb className="text-primary me-1" />Hay un sugerido: las opciones programadas salen primero con ★, y puedes llenar la linea con un clic.</li>
                  <li><FaCheckCircle className="text-success me-1" />La linea coincide con lo programado.</li>
                  <li><FaExclamationTriangle className="text-warning me-1" />La linea es distinta a lo programado; al guardar se pide confirmacion.</li>
                  <li><FaMinus className="text-muted me-1" />No hay programacion para comparar.</li>
                </ul>
                <div><FaRegTrashAlt className="text-danger me-1" />Elimina una linea para que no se genere; puedes restaurarla con <FaUndoAlt className="mx-1" />.</div>
              </Popover.Body>
            </Popover>
          )}
        >
          <Button type="button" variant="link" className="p-0 border-0 text-primary lh-1" aria-label="Como funciona" title="Como funciona">
            <FaInfoCircle size={15} />
          </Button>
        </OverlayTrigger>
  );
}
