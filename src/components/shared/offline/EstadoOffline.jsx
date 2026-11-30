import React, { useEffect, useState } from 'react';
import { Badge, Button, Form, Modal } from 'react-bootstrap';
import { FaCloudUploadAlt, FaEdit, FaRedo, FaRegTrashAlt, FaWifi } from 'react-icons/fa';
import { EVENTO_LECTURA_OFFLINE } from '@utils/offline/instalar';
import {
  editarYReintentar, eliminarDeCola, enviarCola, limpiarEnviadas, listarCola, reintentar, suscribirCola, usoAlmacenamiento,
} from '@utils/offline/cola';
import { esSesionOffline, terminarSesionOffline } from '@utils/offline/sesionLocal';
import { EVENTO_PAQUETE, leerPaquete } from '@utils/offline/paquete';
import { fetchAuthenticatedProfile } from '@services/api/auth';

// Barra de estado sin internet + panel de la cola offline (abajo a la derecha).
const ESTADOS = {
  pendiente: ['warning', 'Pendiente'],
  enviando: ['info', 'Enviando'],
  parcial: ['info', 'Faltan fotos'],
  error: ['danger', 'Rechazada'],
  enviada: ['success', 'Enviada'],
};
const TIPOS = {
  llenado: 'Llenado',
  inspeccionLleno: 'Inspeccion lleno',
  inspeccionVacio: 'Inspeccion vacio',
  transbordo: 'Transbordo',
  fotos: 'Fotos',
};
const fecha = (iso) => (iso ? new Date(iso).toLocaleString() : '');

// Evento para abrir el panel desde otro lugar (contador del encabezado).
export const EVENTO_ABRIR_COLA = 'banarica:abrir-cola';

// Campos que se pueden corregir en una operacion rechazada, por tipo: [ruta en el payload, etiqueta].
const CAMPOS_EDITABLES = {
  llenado: [['datos.semana', 'Semana'], ['datos.fecha', 'Fecha'], ['datos.booking', 'Booking'], ['datos.contenedor', 'Contenedor'], ['datos.seriales', 'Seriales (separados por coma)']],
  inspeccionLleno: [['formulario.contenedor', 'Contenedor'], ['formulario.bolsa', 'Kit (bolsa)'], ['formulario.fecha', 'Fecha'], ['formulario.observaciones', 'Observaciones']],
  inspeccionVacio: [['contenedor', 'Contenedor'], ['semana', 'Semana'], ['fecha', 'Fecha'], ['seriales', 'Seriales (separados por coma)'], ['observaciones', 'Observaciones']],
  transbordo: [['nuevo_contenedor', 'Contenedor nuevo'], ['cons_semana', 'Semana'], ['fecha_transbordo', 'Fecha'], ['resolverKit', 'Kit'], ['observaciones', 'Observaciones']],
  fotos: [['campos.semana', 'Semana'], ['campos.fecha', 'Fecha'], ['campos.contenedor', 'Contenedor']],
};
const leerRuta = (obj, ruta) => ruta.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const escribirRuta = (obj, ruta, valor) => {
  const copia = JSON.parse(JSON.stringify(obj || {}));
  const partes = ruta.split('.');
  let o = copia;
  partes.slice(0, -1).forEach((k) => { o[k] = o[k] || {}; o = o[k]; });
  o[partes[partes.length - 1]] = valor;
  return copia;
};
const aTexto = (v) => (Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? x : x?.serial)).filter(Boolean).join(', ') : (v ?? ''));

export default function EstadoOffline() {
  const [enLinea, setEnLinea] = useState(true);
  const [datosDe, setDatosDe] = useState(null); // fecha de los datos mostrados sin conexion
  const [cola, setCola] = useState([]);
  const [abierto, setAbierto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [sesionOffline, setSesionOffline] = useState(false);
  const [paqueteDe, setPaqueteDe] = useState(null);
  const [editando, setEditando] = useState(null); // { id, tipo, valores }
  const [uso, setUso] = useState(null);

  useEffect(() => {
    setEnLinea(navigator.onLine !== false);
    setSesionOffline(esSesionOffline());
    const abrir = () => setAbierto(true);
    window.addEventListener(EVENTO_ABRIR_COLA, abrir);
    usoAlmacenamiento().then(setUso);
    // El login (con o sin internet) cambia este estado despues de montar el indicador.
    const vigilarSesion = setInterval(() => setSesionOffline(esSesionOffline()), 3000);
    leerPaquete().then((p) => setPaqueteDe(p?.descargado || null));
    const paquete = (e) => setPaqueteDe(e.detail.descargado);
    window.addEventListener(EVENTO_PAQUETE, paquete);
    // Al volver internet en una sesion sin conexion: si el token sigue sirviendo, la sesion vuelve a
    // ser normal; si vencio, se pide entrar de nuevo (la cola no se pierde).
    const revisarSesion = async () => {
      if (!esSesionOffline()) return;
      try {
        await fetchAuthenticatedProfile();
        terminarSesionOffline();
        setSesionOffline(false);
      } catch {
        // sigue como sesion sin conexion
      }
    };
    const on = () => { setEnLinea(true); setDatosDe(null); revisarSesion(); };
    const off = () => setEnLinea(false);
    const lectura = (e) => setDatosDe((prev) => (!prev || e.detail.fecha < prev ? e.detail.fecha : prev));
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    window.addEventListener(EVENTO_LECTURA_OFFLINE, lectura);
    listarCola().then(setCola);
    const quitar = suscribirCola(setCola);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
      window.removeEventListener(EVENTO_LECTURA_OFFLINE, lectura);
      window.removeEventListener(EVENTO_PAQUETE, paquete);
      window.removeEventListener(EVENTO_ABRIR_COLA, abrir);
      clearInterval(vigilarSesion);
      quitar();
    };
  }, []);

  const porEnviar = cola.filter((i) => i.estado !== 'enviada').length;

  // Al cerrar o recargar con operaciones sin enviar: quedan guardadas, pero se avisa (sobre todo si
  // se esta enviando en ese momento o no hay internet).
  useEffect(() => {
    const alSalir = (e) => {
      const enviandoAhora = cola.some((i) => i.estado === 'enviando');
      if (porEnviar > 0 && (enviandoAhora || !enLinea)) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', alSalir);
    return () => window.removeEventListener('beforeunload', alSalir);
  }, [cola, porEnviar, enLinea]);

  useEffect(() => { if (abierto) usoAlmacenamiento().then(setUso); }, [abierto, cola.length]);
  const espacioAlto = uso && uso.porcentaje > 0.8;

  const empezarEdicion = (item) => {
    const valores = {};
    (CAMPOS_EDITABLES[item.tipo] || []).forEach(([ruta]) => { valores[ruta] = aTexto(leerRuta(item.payload, ruta)); });
    setEditando({ id: item.id, tipo: item.tipo, valores });
  };
  const guardarEdicion = async (item) => {
    let payload = item.payload;
    Object.entries(editando.valores).forEach(([ruta, valor]) => {
      const original = leerRuta(item.payload, ruta);
      let nuevo = valor;
      if (Array.isArray(original)) nuevo = String(valor).split(',').map((x) => x.trim().toUpperCase()).filter(Boolean);
      else if (/contenedor|booking|bolsa|kit/i.test(ruta)) nuevo = String(valor).trim().toUpperCase();
      payload = escribirRuta(payload, ruta, nuevo);
    });
    setEditando(null);
    await editarYReintentar(item.id, payload);
  };
  const conError = cola.filter((i) => i.estado === 'error').length;

  const enviar = async () => {
    setEnviando(true);
    try { await enviarCola(); } finally { setEnviando(false); }
  };

  const sesionVencida = cola.some((i) => /sesion vencida/i.test(i.error || ''));
  const paqueteViejo = paqueteDe && (Date.now() - new Date(paqueteDe).getTime()) > 24 * 3600 * 1000;

  if (enLinea && !datosDe && cola.length === 0 && !sesionOffline) return null;

  return (
    <>
      <div
        style={{
          position: 'fixed', right: 12, bottom: 12, zIndex: 1080, display: 'flex', gap: 8, alignItems: 'center',
          background: enLinea ? '#fff' : '#fff8e1', border: `1px solid ${enLinea ? '#dee2e6' : '#f0c36d'}`,
          borderRadius: 24, padding: '6px 12px', boxShadow: '0 2px 8px rgba(0,0,0,.15)', fontSize: '0.85rem',
        }}
      >
        <FaWifi className={enLinea ? 'text-success' : 'text-warning'} />
        <span>
          {enLinea ? 'En linea' : 'Sin internet'}
          {!enLinea && datosDe ? <span className="text-muted"> · datos guardados del {fecha(datosDe)}</span> : null}
          {!enLinea && paqueteDe ? (
            <span className={paqueteViejo ? 'text-danger' : 'text-muted'}> · datos offline del {fecha(paqueteDe)}</span>
          ) : null}
          {sesionOffline ? <span className="text-warning fw-semibold"> · Sesion sin conexion</span> : null}
          {espacioAlto ? <span className="text-danger fw-semibold"> · Poco espacio</span> : null}
        </span>
        {enLinea && sesionVencida && (
          <Button size="sm" variant="warning" className="py-0" onClick={() => { window.location.href = '/login'; }}>
            Entrar de nuevo para enviar
          </Button>
        )}
        {cola.length > 0 && (
          <Button size="sm" variant="link" className="p-0 border-0 text-decoration-none d-inline-flex align-items-center gap-1" onClick={() => setAbierto(true)}>
            <FaCloudUploadAlt />
            {porEnviar > 0 ? `${porEnviar} por enviar` : 'Enviadas'}
            {conError > 0 && <Badge bg="danger" pill>{conError}</Badge>}
          </Button>
        )}
      </div>

      <Modal show={abierto} onHide={() => setAbierto(false)} size="lg" centered>
        <Modal.Header closeButton>
          <Modal.Title as="h6">Operaciones guardadas sin internet</Modal.Title>
        </Modal.Header>
        <Modal.Body style={{ maxHeight: '65vh', overflowY: 'auto' }}>
          <p className="small text-muted mb-1">
            Se envian solas cuando hay internet. Si el sistema rechaza una, revisa el motivo: puedes corregirla, reintentarla o eliminarla.
            Las ya enviadas se quitan solas a los 3 dias.
          </p>
          {uso && (
            <p className={`small mb-2 ${espacioAlto ? 'text-danger fw-semibold' : 'text-muted'}`}>
              Espacio usado por los datos sin conexion: {uso.usadoMB} MB de {uso.cuotaMB} MB
              {espacioAlto ? ' — casi lleno: envia lo pendiente y quita las enviadas.' : ''}
            </p>
          )}
          {cola.length === 0 && <div className="text-muted small">No hay operaciones.</div>}
          {cola.map((item) => {
            const [color, texto] = ESTADOS[item.estado] || ESTADOS.pendiente;
            return (
              <div key={item.id} className="border rounded p-2 mb-2 small">
                <div className="d-flex justify-content-between align-items-start gap-2">
                  <div>
                    <div className="fw-semibold">{TIPOS[item.tipo] || item.tipo} · {item.descripcion}</div>
                    <div className="text-muted">Guardada: {fecha(item.creado)}{item.enviada ? ` · Enviada: ${fecha(item.enviada)}` : ''}</div>
                    {item.error && <div className="text-danger">{item.error}</div>}
                    {editando?.id === item.id && (
                      <div className="mt-2 border-top pt-2">
                        <div className="row g-2">
                          {(CAMPOS_EDITABLES[item.tipo] || []).map(([ruta, etiqueta]) => (
                            <div key={ruta} className="col-12 col-md-6">
                              <Form.Label className="small mb-0">{etiqueta}</Form.Label>
                              <Form.Control
                                size="sm"
                                value={editando.valores[ruta] ?? ''}
                                onChange={(e) => setEditando((prev) => ({ ...prev, valores: { ...prev.valores, [ruta]: e.target.value } }))}
                              />
                            </div>
                          ))}
                        </div>
                        <div className="d-flex gap-2 mt-2">
                          <Button size="sm" variant="primary" onClick={() => guardarEdicion(item)}>Guardar y reintentar</Button>
                          <Button size="sm" variant="outline-secondary" onClick={() => setEditando(null)}>Cancelar</Button>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="d-flex align-items-center gap-2">
                    <Badge bg={color}>{texto}</Badge>
                    {item.estado === 'error' && (
                      <>
                        <Button size="sm" variant="link" className="p-0 border-0" title="Corregir" onClick={() => empezarEdicion(item)}>
                          <FaEdit size={12} />
                        </Button>
                        <Button size="sm" variant="link" className="p-0 border-0" title="Reintentar" onClick={() => reintentar(item.id)}>
                          <FaRedo size={12} />
                        </Button>
                      </>
                    )}
                    {item.estado !== 'enviando' && (
                      <Button
                        size="sm"
                        variant="link"
                        className="p-0 border-0 text-danger"
                        title="Eliminar"
                        onClick={() => {
                          if (item.estado === 'enviada' || window.confirm('Esta operacion NO se ha enviado y se perdera. ¿Eliminarla?')) eliminarDeCola(item.id);
                        }}
                      >
                        <FaRegTrashAlt size={12} />
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </Modal.Body>
        <Modal.Footer className="justify-content-between">
          <Button size="sm" variant="outline-secondary" onClick={limpiarEnviadas} disabled={!cola.some((i) => i.estado === 'enviada')}>
            Quitar enviadas
          </Button>
          <Button size="sm" variant="primary" onClick={enviar} disabled={!enLinea || enviando || porEnviar === 0}>
            {enviando ? 'Enviando...' : 'Enviar ahora'}
          </Button>
        </Modal.Footer>
      </Modal>
    </>
  );
}
