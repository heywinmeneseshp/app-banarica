import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Button, Form, Modal } from 'react-bootstrap';
import { actualizarConductor, buscarConductor } from '@services/api/conductores';

// Pide el telefono de un conductor que no lo tiene antes de programarlo. No deja avanzar hasta
// guardarlo: "Cancelar" aborta la accion que se estaba haciendo.
// Uso: await asegurarTelefonosConductores([conductorId, ...]) -> lanza Error si se cancela.

const telefonoValido = (v) => String(v || '').replace(/\D/g, '').length >= 7;

function TelefonoConductorModal({ conductor, onGuardado, onCancelar }) {
  const [tel, setTel] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  const guardar = async (e) => {
    e.preventDefault();
    if (!telefonoValido(tel)) {
      setError('Escriba un teléfono válido (al menos 7 dígitos).');
      return;
    }
    setGuardando(true);
    setError('');
    try {
      await actualizarConductor(conductor.id, { tel: tel.trim() });
      onGuardado();
    } catch (err) {
      setError(err?.message || 'No fue posible guardar el teléfono.');
      setGuardando(false);
    }
  };

  return (
    <Modal show centered backdrop="static" keyboard={false}>
      <Form onSubmit={guardar}>
        <Modal.Header className="bg-dark text-white py-2">
          <Modal.Title className="h6 mb-0">Teléfono del conductor requerido</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p className="small mb-2">
            El conductor <b>{conductor.conductor}</b>
            {conductor.licencia ? <> (cédula {conductor.licencia})</> : null} no tiene teléfono registrado.
            Para programarlo debe guardar su teléfono.
          </p>
          <Form.Group>
            <Form.Label className="small mb-1">Teléfono <span className="text-danger">*</span></Form.Label>
            <Form.Control
              size="sm"
              type="tel"
              inputMode="tel"
              value={tel}
              onChange={(e) => setTel(e.target.value)}
              placeholder="Ej. 300 123 4567"
            />
          </Form.Group>
          {error && <div className="text-danger small mt-2">{error}</div>}
        </Modal.Body>
        <Modal.Footer className="py-2">
          <Button size="sm" variant="outline-secondary" onClick={onCancelar} disabled={guardando}>Cancelar</Button>
          <Button size="sm" type="submit" variant="primary" disabled={guardando}>
            {guardando ? 'Guardando…' : 'Guardar teléfono y continuar'}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}

// Abre el modal (montado en su propio contenedor) y resuelve true al guardar / false al cancelar.
const pedirTelefono = (conductor) => new Promise((resolve) => {
  const div = document.createElement('div');
  document.body.appendChild(div);
  const root = createRoot(div);
  const cerrar = (ok) => {
    root.unmount();
    div.remove();
    resolve(ok);
  };
  root.render(<TelefonoConductorModal conductor={conductor} onGuardado={() => cerrar(true)} onCancelar={() => cerrar(false)} />);
});

// Revisa cada conductor (consultando el dato actual en el servidor) y pide el telefono de los que
// no lo tienen. Lanza Error si el usuario cancela.
export async function asegurarTelefonosConductores(ids = []) {
  const unicos = [...new Set((ids || []).map((x) => String(x || '').trim()).filter(Boolean))];
  for (const id of unicos) {
    let conductor = null;
    try {
      conductor = await buscarConductor(id);
    } catch {
      conductor = null;
    }
    if (!conductor || telefonoValido(conductor.tel)) continue;
    const ok = await pedirTelefono(conductor);
    if (!ok) {
      throw new Error(`Se requiere el teléfono del conductor ${conductor.conductor} para programarlo.`);
    }
  }
}

export default asegurarTelefonosConductores;
