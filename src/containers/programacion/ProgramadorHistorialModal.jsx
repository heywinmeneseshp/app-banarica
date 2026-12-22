import React, { useEffect, useState } from 'react';
import { Badge, Button, Form, Modal, Spinner, Table } from 'react-bootstrap';
import { historialProgramacion, paginarHistorialProgramaciones } from '@services/api/programaciones';
import { listarConductores } from '@services/api/conductores';
import { listarVehiculo } from '@services/api/vehiculos';

const ACCION_BADGE = {
  creado: 'success',
  editado: 'warning',
  eliminado: 'danger',
};

const CAMPOS_A_MOSTRAR = [
  'fecha', 'contenedor', 'bl', 'semana', 'movimiento', 'conductor_id', 'vehiculo_id',
  'llegada_origen', 'salida_origen', 'llegada_patio', 'retiro_patio',
  'llegada_destino', 'cierre', 'salida_destino', 'estado_listado',
  'ruta_id', 'vehiculos_recogida', 'id_pagador_flete',
];

const ETIQUETA_CAMPO = {
  fecha: 'Fecha',
  contenedor: 'Contenedor',
  bl: 'BL',
  semana: 'Semana',
  movimiento: 'Movimiento',
  conductor_id: 'Conductor',
  vehiculo_id: 'Vehículo',
  llegada_origen: 'Llegada origen',
  salida_origen: 'Salida origen',
  llegada_patio: 'Llegada patio',
  retiro_patio: 'Retiro patio',
  llegada_destino: 'Llegada destino',
  cierre: 'Cierre',
  salida_destino: 'Salida destino',
  estado_listado: 'Estado listado',
  ruta_id: 'Ruta (id)',
  vehiculos_recogida: 'Vehículos de recogida',
  id_pagador_flete: 'Pagador flete (id)',
};

// El historial llega como texto JSON desde la base: sin leerlo, nunca se veian los cambios.
function leer(datos) {
  if (typeof datos !== 'string') return datos || null;
  try { return JSON.parse(datos); } catch { return null; }
}

// Nombre del conductor y placa del vehiculo; si no se encuentra (borrado o sin cargar) queda el id.
const conductorTexto = (id, nombres) => nombres?.conductores?.get(String(id)) || `id ${id}`;
const vehiculoTexto = (id, nombres) => nombres?.vehiculos?.get(String(id)) || `id ${id}`;

// Vacio y null cuentan igual; los vehiculos de recogida se resumen (placa / conductor).
function valor(datos, campo, nombres) {
  const v = datos?.[campo];
  if (v === null || v === undefined || v === '') return '';
  if (campo === 'conductor_id') return conductorTexto(v, nombres);
  if (campo === 'vehiculo_id') return vehiculoTexto(v, nombres);
  if (campo === 'vehiculos_recogida') {
    const lista = typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch { return v; } })() : v;
    return Array.isArray(lista)
      ? lista.map((x) => `${x?.vehiculo_id ? vehiculoTexto(x.vehiculo_id, nombres) : 'sin vehículo'} / ${x?.conductor_id ? conductorTexto(x.conductor_id, nombres) : 'sin conductor'}${x?.observacion ? ` (${x.observacion})` : ''}`).join('; ')
      : String(lista);
  }
  return String(v);
}

function formatFechaHora(iso) {
  if (!iso) return '';
  // "2026-08-14T09:32:10-05:00" -> "2026-08-14 09:32:10"
  return String(iso).replace('T', ' ').replace(/-05:00$/, '');
}

function DiferenciasCampos({ antes: antesRaw, despues: despuesRaw, nombres }) {
  const antes = leer(antesRaw);
  const despues = leer(despuesRaw);
  if (!antes && !despues) return null;

  const campos = CAMPOS_A_MOSTRAR.filter((campo) => {
    if (!antes || !despues) return valor(antes || despues, campo, nombres) !== '';
    return valor(antes, campo, nombres) !== valor(despues, campo, nombres);
  });

  if (campos.length === 0) return <span className="text-muted small">Se guardó sin cambiar ningún dato.</span>;

  return (
    <Table size="sm" borderless className="mb-0 small">
      <thead>
        <tr className="text-muted">
          <th>Campo</th>
          <th>Antes</th>
          <th>Después</th>
        </tr>
      </thead>
      <tbody>
        {campos.map((campo) => (
          <tr key={campo}>
            <td className="fw-semibold">{ETIQUETA_CAMPO[campo] || campo}</td>
            <td className="text-danger">{valor(antes, campo, nombres) || '—'}</td>
            <td className="text-success">{valor(despues, campo, nombres) || '—'}</td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

function TimelineItem({ item, nombres }) {
  return (
    <div className="border rounded p-3 mb-2">
      <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
        <Badge bg={ACCION_BADGE[item.accion] || 'secondary'} className="text-uppercase">
          {item.accion}
        </Badge>
        <span className="fw-semibold">{item.usuario || 'Usuario desconocido'}</span>
        {item.contenedor && <span className="text-muted small">· Contenedor: {item.contenedor}</span>}
      </div>
      <div className="text-muted small mb-2">
        Creado: {formatFechaHora(item.creado_en)} (hora Bogotá)
        {item.actualizado_en && item.actualizado_en !== item.creado_en && (
          <> · Actualizado: {formatFechaHora(item.actualizado_en)} (hora Bogotá)</>
        )}
      </div>
      <DiferenciasCampos antes={item.datos_anteriores} despues={item.datos_nuevos} nombres={nombres} />
    </div>
  );
}

export default function ProgramadorHistorialModal({ show, onClose, programacionId }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Filtros de la vista general (solo aplican cuando no hay un programacionId puntual)
  const [filtros, setFiltros] = useState({
    usuario: '', contenedor: '', bl: '', accion: '',
    fechaInicio: '', fechaFin: '',
  });
  const [pagination, setPagination] = useState(1);
  const [total, setTotal] = useState(0);
  const limit = 25;

  const esGeneral = !programacionId;

  // Conductores y vehiculos (incluye los no asignados) para mostrar nombre y placa en vez del id.
  const [nombres, setNombres] = useState(null);
  useEffect(() => {
    if (!show || nombres) return;
    Promise.allSettled([listarConductores(), listarVehiculo(true)]).then(([c, v]) => {
      const lista = (r) => (r.status === 'fulfilled' ? (Array.isArray(r.value) ? r.value : r.value?.data || []) : []);
      setNombres({
        conductores: new Map(lista(c).map((x) => [String(x.id), x.conductor])),
        vehiculos: new Map(lista(v).map((x) => [String(x.id), x.placa])),
      });
    });
  }, [show, nombres]);

  const cargar = async () => {
    setLoading(true);
    setError(null);
    try {
      if (programacionId) {
        const res = await historialProgramacion(programacionId);
        setItems(res?.data || []);
      } else {
        const res = await paginarHistorialProgramaciones(pagination, limit, filtros);
        setItems(res?.data || []);
        setTotal(res?.total || 0);
      }
    } catch (err) {
      setError(err.message || 'No fue posible cargar el historial.');
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!show) return;
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, programacionId, pagination]);

  const buscarGeneral = () => {
    setPagination(1);
    cargar();
  };

  return (
    <Modal show={show} onHide={onClose} size="lg" centered scrollable>
      <Modal.Header closeButton className="bg-dark text-white">
        <Modal.Title className="h6 mb-0">
          {esGeneral ? 'Historial general del Programador' : `Historial de la programación #${programacionId}`}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {esGeneral && (
          <div className="row g-2 mb-3">
            <div className="col-6 col-md-3">
              <Form.Control
                size="sm"
                placeholder="Usuario"
                value={filtros.usuario}
                onChange={(e) => setFiltros((prev) => ({ ...prev, usuario: e.target.value }))}
              />
            </div>
            <div className="col-6 col-md-3">
              <Form.Control
                size="sm"
                placeholder="Contenedor"
                value={filtros.contenedor}
                onChange={(e) => setFiltros((prev) => ({ ...prev, contenedor: e.target.value }))}
              />
            </div>
            <div className="col-6 col-md-3">
              <Form.Control
                size="sm"
                placeholder="Booking / BL"
                value={filtros.bl}
                onChange={(e) => setFiltros((prev) => ({ ...prev, bl: e.target.value }))}
              />
            </div>
            <div className="col-6 col-md-3">
              <Form.Select
                size="sm"
                value={filtros.accion}
                onChange={(e) => setFiltros((prev) => ({ ...prev, accion: e.target.value }))}
              >
                <option value="">Todas las acciones</option>
                <option value="creado">Creado</option>
                <option value="editado">Editado</option>
                <option value="eliminado">Eliminado</option>
              </Form.Select>
            </div>

            <div className="col-6 col-md-3">
              <Form.Label className="small text-muted mb-1">Desde</Form.Label>
              <Form.Control
                size="sm"
                type="date"
                value={filtros.fechaInicio}
                onChange={(e) => setFiltros((prev) => ({ ...prev, fechaInicio: e.target.value }))}
              />
            </div>
            <div className="col-6 col-md-3">
              <Form.Label className="small text-muted mb-1">Hasta</Form.Label>
              <Form.Control
                size="sm"
                type="date"
                value={filtros.fechaFin}
                onChange={(e) => setFiltros((prev) => ({ ...prev, fechaFin: e.target.value }))}
              />
            </div>
            <div className="col-12 col-md-6 d-flex align-items-end">
              <Button size="sm" variant="primary" onClick={buscarGeneral} className="w-100">Buscar</Button>
            </div>
          </div>
        )}

        {loading ? (
          <div className="text-center py-4">
            <Spinner animation="border" size="sm" /> Cargando historial...
          </div>
        ) : error ? (
          <div className="alert alert-danger py-2">{error}</div>
        ) : items.length === 0 ? (
          <div className="text-center text-muted py-4">No hay registros de historial para mostrar.</div>
        ) : (
          items.map((item) => <TimelineItem key={item.id} item={item} nombres={nombres} />)
        )}

        {esGeneral && total > limit && (
          <div className="d-flex justify-content-between align-items-center mt-2">
            <Button
              size="sm"
              variant="outline-secondary"
              disabled={pagination <= 1}
              onClick={() => setPagination((prev) => Math.max(1, prev - 1))}
            >
              Anterior
            </Button>
            <span className="small text-muted">Página {pagination} de {Math.ceil(total / limit)}</span>
            <Button
              size="sm"
              variant="outline-secondary"
              disabled={pagination >= Math.ceil(total / limit)}
              onClick={() => setPagination((prev) => prev + 1)}
            >
              Siguiente
            </Button>
          </div>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" size="sm" onClick={onClose}>Cerrar</Button>
      </Modal.Footer>
    </Modal>
  );
}
