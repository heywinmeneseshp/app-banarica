import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Button, Form, Modal } from 'react-bootstrap';
import endPoints from '@services/api';
import { listarUsuariosConFirma } from '@services/api/firmas';
import { startViewAs } from 'utils/session';

// "Ver como": el super administrador elige un usuario (buscando por nombre o usuario) y abre la
// aplicacion con el menu, permisos y almacenes de ese usuario. Es la misma vista de Usuarios > Ver como.
const etiqueta = (u) => {
  const nombre = [u.nombre, u.apellido].filter(Boolean).join(' ');
  return nombre ? `${nombre} (${u.username})` : u.username;
};

export default function VerComoModal({ show, onHide }) {
  const [usuarios, setUsuarios] = useState([]);
  const [texto, setTexto] = useState('');
  const [error, setError] = useState('');
  const [abriendo, setAbriendo] = useState(false);

  useEffect(() => {
    if (!show) return;
    setTexto('');
    setError('');
    listarUsuariosConFirma().then((d) => setUsuarios(Array.isArray(d) ? d : [])).catch(() => setUsuarios([]));
  }, [show]);

  const elegido = useMemo(() => {
    const t = texto.trim().toLowerCase();
    if (!t) return null;
    return usuarios.find((u) => etiqueta(u).toLowerCase() === t || String(u.username).toLowerCase() === t) || null;
  }, [texto, usuarios]);

  const abrir = async () => {
    if (!elegido) { setError('Elija un usuario de la lista.'); return; }
    setAbriendo(true);
    setError('');
    try {
      const { data } = await axios.get(endPoints.auth.profileOf(elegido.username));
      startViewAs(data);
      window.location.assign('/');
    } catch (e) {
      setError(e?.response?.data?.message || 'No se pudo abrir la vista de ese usuario.');
      setAbriendo(false);
    }
  };

  return (
    <Modal show={show} onHide={() => !abriendo && onHide()} centered>
      <Modal.Header closeButton>
        <Modal.Title className="h6 mb-0">Ver como otro usuario</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p className="small text-muted mb-2">
          Usarás la aplicación como ese usuario: su menú, permisos y almacenes. Las acciones que hagas quedan a su nombre. La vista dura máximo 2 horas.
        </p>
        {error && <div className="alert alert-danger py-1 px-2 small">{error}</div>}
        <Form.Control
          size="sm"
          list="ver-como-usuarios"
          placeholder="Buscar por nombre o usuario"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') abrir(); }}
        />
        <datalist id="ver-como-usuarios">
          {usuarios.map((u) => <option key={u.username} value={etiqueta(u)} />)}
        </datalist>
      </Modal.Body>
      <Modal.Footer>
        <Button size="sm" variant="secondary" onClick={onHide} disabled={abriendo}>Cancelar</Button>
        <Button size="sm" variant="primary" onClick={abrir} disabled={abriendo || !elegido}>
          {abriendo ? 'Abriendo…' : 'Ver como'}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
