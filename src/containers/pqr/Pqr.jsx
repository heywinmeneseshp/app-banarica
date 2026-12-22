import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, ButtonGroup, Form, Modal, Spinner } from 'react-bootstrap';
import { FaPaperclip, FaPlus, FaSyncAlt, FaTimes } from 'react-icons/fa';
import { listarPqr, verPqr, crearPqr, enviarMensajePqr, cambiarEstadoPqr, listarUsuariosPqr, cambiarCopiasPqr, EVENTO_NOVEDADES_PQR } from '@services/api/pqr';
import Paginacion from '@components/shared/Tablas/Paginacion';
import useAlert from '@hooks/useAlert';
import Alertas from '@components/shared/Alertas';

// PQRS: cualquier usuario envia peticiones, quejas, reclamos o sugerencias y ve las suyas.
// Con el permiso «pqr_responder» se ven todas y se responden (estado y respuesta).
const TIPOS = ['Peticion', 'Queja', 'Reclamo', 'Sugerencia'];
const ETIQUETA_TIPO = { Peticion: 'Petición', Queja: 'Queja', Reclamo: 'Reclamo', Sugerencia: 'Sugerencia' };
const ESTADOS = ['Abierta', 'En proceso', 'Cerrada'];
// Colores con texto y borde explicitos (legibles sobre fondo claro).
const COLOR_ESTADO = {
  Abierta: { background: '#fde2e1', color: '#a61b1b', border: '1px solid #f5b5b2' },
  'En proceso': { background: '#fff3cd', color: '#7a5a00', border: '1px solid #f1d98a' },
  Cerrada: { background: '#d8f3e3', color: '#146c43', border: '1px solid #a6dcbc' },
};
const Estado = ({ valor }) => <span className="pqr-badge" style={COLOR_ESTADO[valor] || { background: '#e9ecef', color: '#495057' }}>{valor}</span>;
const POR_PAGINA = 20;
const ACEPTA = '.pdf,.jpg,.jpeg,.png,.webp,.heic,.doc,.docx,.xls,.xlsx';

// Selector de soportes (hasta 5, 10 MB c/u) con la lista de los elegidos.
function Soportes({ archivos, setArchivos }) {
  return (
    <div>
      <label className="btn btn-sm btn-outline-secondary mb-0" style={{ borderRadius: '.15rem' }}>
        <FaPaperclip className="me-1" />Adjuntar soportes
        <input type="file" multiple accept={ACEPTA} hidden onChange={(e) => { setArchivos([...archivos, ...Array.from(e.target.files || [])].slice(0, 5)); e.target.value = ''; }} />
      </label>
      {archivos.length > 0 && (
        <div className="d-flex flex-wrap gap-1 mt-1">
          {archivos.map((a, i) => (
            <span key={`${a.name}-${i}`} className="badge bg-light text-dark border fw-normal d-inline-flex align-items-center gap-1" style={{ fontSize: '.78rem' }}>
              {a.name}
              <FaTimes role="button" aria-label={`Quitar ${a.name}`} onClick={() => setArchivos(archivos.filter((_, j) => j !== i))} />
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function Adjuntos({ lista }) {
  if (!lista?.length) return null;
  return (
    <div className="d-flex flex-wrap gap-1 mt-1">
      {lista.map((a) => (
        <a key={a.id} href={a.url} target="_blank" rel="noreferrer" className="badge bg-white text-primary border fw-normal text-decoration-none d-inline-flex align-items-center gap-1" style={{ fontSize: '.78rem' }}>
          <FaPaperclip size={10} />{a.nombre}
        </a>
      ))}
    </div>
  );
}

// Usuarios en copia: se buscan en un datalist y se muestran como etiquetas.
function Copias({ usuarios, valor, onChange, editable = true }) {
  const [texto, setTexto] = useState('');
  const etiqueta = (u) => (u.nombre ? `${u.nombre} (${u.username})` : u.username);
  const nombre = (username) => { const u = usuarios.find((x) => x.username === username); return u ? (u.nombre || u.username) : username; };
  const agregar = (v) => {
    const u = usuarios.find((x) => etiqueta(x) === v || x.username === v);
    if (!u) return;
    if (!valor.includes(u.username)) onChange([...valor, u.username]);
    setTexto('');
  };
  return (
    <div>
      {editable && (
        <>
          <Form.Control size="sm" list="pqr-usuarios" placeholder="Buscar usuario para poner en copia…" value={texto}
            onChange={(e) => { setTexto(e.target.value); if (usuarios.some((x) => etiqueta(x) === e.target.value)) agregar(e.target.value); }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregar(texto); } }} aria-label="Usuario en copia" />
          <datalist id="pqr-usuarios">
            {usuarios.filter((u) => !valor.includes(u.username)).map((u) => <option key={u.username} value={etiqueta(u)} />)}
          </datalist>
        </>
      )}
      {valor.length > 0 && (
        <div className="d-flex flex-wrap gap-1 mt-1">
          {valor.map((username) => (
            <span key={username} className="badge bg-light text-dark border fw-normal d-inline-flex align-items-center gap-1" style={{ fontSize: '.78rem', borderRadius: '.15rem' }}>
              {nombre(username)}
              {editable && <FaTimes role="button" aria-label={`Quitar ${username}`} onClick={() => onChange(valor.filter((x) => x !== username))} />}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

const fecha = (v) => (v ? new Date(v).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }) : '');

export default function Pqr() {
  const { alert, setAlert, toogleAlert } = useAlert();
  const [datos, setDatos] = useState({ puedeResponder: false, filas: [] });
  const [cargando, setCargando] = useState(true);
  const [vista, setVista] = useState('todas');
  const [estado, setEstado] = useState('');
  const [tipo, setTipo] = useState('');
  const [pagina, setPagina] = useState(1);
  const [nueva, setNueva] = useState(null);
  const [detalle, setDetalle] = useState(null);
  const [archivos, setArchivos] = useState([]);
  const [mensaje, setMensaje] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [usuarios, setUsuarios] = useState([]);
  useEffect(() => { listarUsuariosPqr().then(setUsuarios).catch(() => setUsuarios([])); }, []);
  const avisarMenu = () => window.dispatchEvent(new Event(EVENTO_NOVEDADES_PQR));

  const avisar = (mensaje, color = 'success') => setAlert?.({ active: true, mensaje, color, autoClose: true });

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      setDatos(await listarPqr({ todas: vista === 'todas', estado, tipo }));
    } catch (e) {
      setAlert?.({ active: true, mensaje: e.message, color: 'danger', autoClose: true });
    } finally {
      setCargando(false);
    }
  }, [vista, estado, tipo, setAlert]);

  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => { setPagina(1); }, [vista, estado, tipo]);

  const gestor = datos.puedeResponder;
  const filas = useMemo(() => datos.filas || [], [datos]);
  const visibles = useMemo(() => filas.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA), [filas, pagina]);

  const enviar = async () => {
    if (!nueva.asunto.trim() || !nueva.descripcion.trim()) { setError('Escriba el asunto y la descripción.'); return; }
    setGuardando(true);
    try {
      await crearPqr(nueva, archivos);
      setArchivos([]);
      setNueva(null);
      avisar('PQRS enviada');
      cargar();
    } catch (e) {
      setError(e.message);
    } finally {
      setGuardando(false);
    }
  };

  const abrir = async (id) => {
    setError(''); setMensaje(''); setArchivos([]);
    try { setDetalle(await verPqr(id)); avisarMenu(); cargar(); } catch (e) { setAlert?.({ active: true, mensaje: e.message, color: 'danger', autoClose: true }); }
  };

  const responder = async () => {
    if (!mensaje.trim() && !archivos.length) { setError('Escriba un mensaje o adjunte un soporte.'); return; }
    setGuardando(true);
    try {
      await enviarMensajePqr(detalle.id, mensaje, archivos);
      avisarMenu();
      setMensaje(''); setArchivos([]); setError('');
      setDetalle(await verPqr(detalle.id));
      cargar();
    } catch (e) {
      setError(e.message);
    } finally {
      setGuardando(false);
    }
  };

  const guardarCopias = async (usernames) => {
    try {
      const copias = await cambiarCopiasPqr(detalle.id, usernames);
      setDetalle((d) => ({ ...d, copias }));
    } catch (e) {
      setError(e.message);
    }
  };

  const cambiarEstado = async (estadoNuevo) => {
    try {
      await cambiarEstadoPqr(detalle.id, estadoNuevo);
      setDetalle(await verPqr(detalle.id));
      cargar();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div className="container-xl py-3">
      <Alertas alert={alert} handleClose={toogleAlert} />
      <style>{`
        .pqr-tabla { border: 1px solid #dee2e6; background: #fff; }
        .pqr-fila { display: grid; grid-template-columns: 4.2rem 6.5rem minmax(0, 1fr) 11rem 6.5rem 7.5rem; align-items: center; gap: .75rem;
          padding: .5rem .75rem; border-top: 1px solid #eef0f2; cursor: pointer; font-size: .875rem; }
        .pqr-fila:first-child { border-top: 0; }
        .pqr-fila:hover { background: #f5f9ff; }
        .pqr-fila.pqr-nueva { background: #fffaf0; }
        .pqr-fila.pqr-nueva .pqr-asunto { font-weight: 700; }
        .pqr-cab { display: grid; grid-template-columns: 4.2rem 6.5rem minmax(0, 1fr) 11rem 6.5rem 7.5rem; gap: .75rem;
          padding: .4rem .75rem; background: #f8f9fa; border-bottom: 1px solid #dee2e6; font-size: .72rem; font-weight: 600; color: #6c757d; text-transform: uppercase; letter-spacing: .02em; }
        .pqr-sub { font-size: .75rem; color: #6c757d; }
        .pqr-badge { display: inline-block; font-size: .72rem; font-weight: 600; border-radius: .15rem; padding: .15rem .45rem; white-space: nowrap; }
        .pqr-tipo { background: #eef1f4; color: #3d4752; border: 1px solid #dde2e7; }
        .pqr-punto { display: inline-block; width: .5rem; height: .5rem; border-radius: 50%; background: #dc3545; }
        @media (max-width: 768px) {
          .pqr-cab { display: none; }
          .pqr-fila { grid-template-columns: 1fr auto; gap: .25rem .5rem; }
          .pqr-fila .pqr-col-ocultable { display: none; }
        }
      `}</style>

      <div className="d-flex flex-wrap align-items-end gap-2">
        <h2 className="mb-1 me-auto">PQRS</h2>
        <Button size="sm" variant="success" style={{ borderRadius: '.15rem' }} onClick={() => { setError(''); setArchivos([]); setNueva({ tipo: 'Peticion', asunto: '', descripcion: '', copias: [] }); }}>
          <FaPlus className="me-1" />Nueva PQRS
        </Button>
      </div>
      <div className="line"></div>

      <div className="d-flex flex-wrap align-items-end gap-2 mt-2 mb-2">
        {gestor && (
          <div>
            <div className="small mb-0">Ver</div>
            <ButtonGroup size="sm">
              <Button style={{ width: '6.5rem' }} variant={vista === 'todas' ? 'primary' : 'outline-primary'} onClick={() => setVista('todas')}>Todas</Button>
              <Button style={{ width: '6.5rem' }} variant={vista === 'mias' ? 'primary' : 'outline-primary'} onClick={() => setVista('mias')}>Mis PQRS</Button>
            </ButtonGroup>
          </div>
        )}
        <div>
          <Form.Label htmlFor="pqr-f-estado" className="small mb-0">Estado</Form.Label>
          <Form.Select id="pqr-f-estado" size="sm" style={{ width: 150 }} value={estado} onChange={(e) => setEstado(e.target.value)}>
            <option value="">Todos</option>
            {ESTADOS.map((x) => <option key={x} value={x}>{x}</option>)}
          </Form.Select>
        </div>
        <div>
          <Form.Label htmlFor="pqr-f-tipo" className="small mb-0">Tipo</Form.Label>
          <Form.Select id="pqr-f-tipo" size="sm" style={{ width: 150 }} value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="">Todos</option>
            {TIPOS.map((x) => <option key={x} value={x}>{ETIQUETA_TIPO[x]}</option>)}
          </Form.Select>
        </div>
        <Button size="sm" variant="link" className="border-0 text-secondary p-1 mb-1 shadow-none lh-1" onClick={cargar} disabled={cargando} title="Actualizar" aria-label="Actualizar">
          <FaSyncAlt size={15} />
        </Button>
        <span className="small text-muted ms-auto mb-1">
          {filas.length} PQRS{filas.some((f) => Number(f.nueva) > 0) && <> · {filas.filter((f) => Number(f.nueva) > 0).length} con novedades</>}
        </span>
      </div>

      {cargando ? (
        <div className="text-center py-5 pqr-tabla"><Spinner animation="border" size="sm" /></div>
      ) : !filas.length ? (
        <div className="text-center text-muted py-5 pqr-tabla">No hay PQRS.</div>
      ) : (
        <>
          <div className="pqr-tabla">
            <div className="pqr-cab">
              <span>N°</span><span>Tipo</span><span>Asunto</span><span>Solicitante</span><span>Estado</span><span>Actividad</span>
            </div>
            {visibles.map((p) => {
              const nueva = Number(p.nueva) > 0;
              return (
                <div key={p.id} role="button" tabIndex={0} className={`pqr-fila${nueva ? ' pqr-nueva' : ''}`}
                  title={nueva ? 'Tiene novedades sin ver' : undefined}
                  onClick={() => abrir(p.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter') abrir(p.id); }}>
                  <span className="text-muted pqr-col-ocultable d-inline-flex align-items-center gap-1">
                    {nueva && <span className="pqr-punto" aria-label="Novedades sin ver" />}#{p.id}
                  </span>
                  <span className="pqr-col-ocultable"><span className="pqr-badge pqr-tipo">{ETIQUETA_TIPO[p.tipo] || p.tipo}</span></span>
                  <div className="text-truncate">
                    <div className="pqr-asunto text-truncate">{p.asunto}</div>
                    <div className="pqr-sub text-truncate">
                      {p.respondido_por ? `Respondida por ${p.respondido_nombre || p.respondido_por}` : 'Sin respuesta'}
                      {Number(p.mensajes) > 0 && <> · {p.mensajes} {Number(p.mensajes) === 1 ? 'mensaje' : 'mensajes'}</>}
                      {Number(p.adjuntos) > 0 && <> · <FaPaperclip size={10} /> {p.adjuntos}</>}
                    </div>
                  </div>
                  <span className="text-truncate pqr-col-ocultable">{p.nombre || p.username}</span>
                  <span><Estado valor={p.estado} /></span>
                  <span className="pqr-sub pqr-col-ocultable">{fecha(p.updatedAt || p.createdAt)}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-2"><Paginacion setPagination={setPagina} pagination={pagina} total={filas.length} limit={POR_PAGINA} /></div>
        </>
      )}

      <Modal show={Boolean(nueva)} onHide={() => setNueva(null)} centered>
        <Modal.Header closeButton closeVariant="white" className="bg-dark text-white py-2">
          <Modal.Title className="h6 mb-0">Nueva PQRS</Modal.Title>
        </Modal.Header>
        {nueva && (
          <Modal.Body>
            <Form.Group className="mb-2">
              <Form.Label htmlFor="pqr-tipo" className="small mb-1">Tipo</Form.Label>
              <Form.Select id="pqr-tipo" size="sm" value={nueva.tipo} onChange={(e) => setNueva({ ...nueva, tipo: e.target.value })}>
                {TIPOS.map((x) => <option key={x} value={x}>{ETIQUETA_TIPO[x]}</option>)}
              </Form.Select>
            </Form.Group>
            <Form.Group className="mb-2">
              <Form.Label htmlFor="pqr-asunto" className="small mb-1">Asunto</Form.Label>
              <Form.Control id="pqr-asunto" size="sm" maxLength={150} value={nueva.asunto} onChange={(e) => setNueva({ ...nueva, asunto: e.target.value })} />
            </Form.Group>
            <Form.Group>
              <Form.Label htmlFor="pqr-desc" className="small mb-1">Descripción</Form.Label>
              <Form.Control id="pqr-desc" as="textarea" rows={5} size="sm" maxLength={5000} value={nueva.descripcion} onChange={(e) => setNueva({ ...nueva, descripcion: e.target.value })} />
            </Form.Group>
            <Form.Group className="mt-2">
              <Form.Label className="small mb-1">Usuarios en copia</Form.Label>
              <Copias usuarios={usuarios} valor={nueva.copias} onChange={(copias) => setNueva({ ...nueva, copias })} />
              <div className="form-text">Pueden ver la PQRS, hacerle seguimiento y escribir mientras no esté cerrada.</div>
            </Form.Group>
            <div className="mt-2"><Soportes archivos={archivos} setArchivos={setArchivos} /></div>
            {error && <div className="small text-danger mt-2">{error}</div>}
          </Modal.Body>
        )}
        <Modal.Footer className="py-2">
          <Button size="sm" variant="outline-secondary" onClick={() => setNueva(null)}>Cancelar</Button>
          <Button size="sm" variant="success" onClick={enviar} disabled={guardando}>{guardando ? 'Enviando…' : 'Enviar'}</Button>
        </Modal.Footer>
      </Modal>

      <Modal show={Boolean(detalle)} onHide={() => setDetalle(null)} centered size="lg">
        <Modal.Header closeButton closeVariant="white" className="bg-dark text-white py-2">
          <Modal.Title className="h6 mb-0">PQRS #{detalle?.id} · {ETIQUETA_TIPO[detalle?.tipo] || detalle?.tipo}</Modal.Title>
        </Modal.Header>
        {detalle && (
          <Modal.Body className="bg-light">
            <div className="d-flex align-items-start gap-2 mb-1">
              <div className="fw-semibold me-auto">{detalle.asunto}</div>
              <Estado valor={detalle.estado} />
            </div>
            <div className="small text-muted mb-2">{detalle.nombre || detalle.username} · {fecha(detalle.createdAt)}</div>
            {(detalle.puedeCopiar || detalle.copias?.length > 0) && (
              <div className="mb-2">
                <div className="small text-muted mb-1">En copia</div>
                <Copias usuarios={usuarios} valor={(detalle.copias || []).map((c) => c.username)} onChange={guardarCopias} editable={detalle.puedeCopiar} />
              </div>
            )}
            <div className="border bg-white p-2 mb-2" style={{ whiteSpace: 'pre-wrap' }}>{detalle.descripcion}</div>
            <Adjuntos lista={detalle.adjuntos.filter((a) => !a.mensaje_id)} />

            <div className="d-flex flex-column gap-2 my-3">
              {detalle.mensajes.map((m) => (
                <div key={m.id} className={`border p-2 ${m.gestor ? 'bg-white ms-4' : 'bg-white me-4'}`} style={{ borderLeft: `3px solid ${m.gestor ? '#198754' : '#0d6efd'}` }}>
                  <div className="small text-muted mb-1">{m.nombre || m.username}{m.gestor ? ' (respuesta)' : m.copia ? ' (en copia)' : ''} · {fecha(m.createdAt)}</div>
                  {m.mensaje && <div style={{ whiteSpace: 'pre-wrap' }}>{m.mensaje}</div>}
                  <Adjuntos lista={detalle.adjuntos.filter((a) => a.mensaje_id === m.id)} />
                </div>
              ))}
              {!detalle.mensajes.length && <div className="small text-muted">Aún sin respuestas.</div>}
            </div>

            {detalle.puedeEscribir ? (
              <div className="border bg-white p-2">
                <Form.Control as="textarea" rows={3} size="sm" maxLength={5000} placeholder={detalle.puedeResponder ? 'Escriba la respuesta…' : 'Escriba un mensaje…'}
                  value={mensaje} onChange={(e) => setMensaje(e.target.value)} aria-label="Mensaje" />
                <div className="d-flex align-items-start gap-2 mt-2">
                  <div className="me-auto"><Soportes archivos={archivos} setArchivos={setArchivos} /></div>
                  <Button size="sm" variant="success" style={{ borderRadius: '.15rem' }} onClick={responder} disabled={guardando}>{guardando ? 'Enviando…' : 'Enviar'}</Button>
                </div>
              </div>
            ) : (
              <div className="small text-muted">La PQRS está cerrada: ya no se puede responder.</div>
            )}
            {error && <div className="small text-danger mt-2">{error}</div>}
          </Modal.Body>
        )}
        <Modal.Footer className="py-2">
          {detalle?.puedeResponder && (
            <div className="d-flex align-items-center gap-1 me-auto">
              <span className="small text-muted me-1">Estado</span>
              {ESTADOS.map((x) => (
                <Button key={x} size="sm" style={{ width: '6.5rem', borderRadius: '.15rem' }} variant={detalle.estado === x ? 'primary' : 'outline-primary'} onClick={() => cambiarEstado(x)}>{x}</Button>
              ))}
            </div>
          )}
          <Button size="sm" variant="outline-secondary" onClick={() => setDetalle(null)}>Cerrar</Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}
