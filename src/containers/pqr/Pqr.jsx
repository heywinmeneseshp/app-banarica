import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, ButtonGroup, Form, Modal, Spinner } from 'react-bootstrap';
import { FaClock, FaLock, FaPaperclip, FaPlus, FaSearch, FaSyncAlt, FaTimes, FaUserFriends } from 'react-icons/fa';
import {
  listarPqr, verPqr, crearPqr, enviarMensajePqr, complementarPqr, cambiarEstadoPqr, listarUsuariosPqr, cambiarCopiasPqr, EVENTO_NOVEDADES_PQR,
} from '@services/api/pqr';
import useAlert from '@hooks/useAlert';
import Alertas from '@components/shared/Alertas';

// PQRS: cualquier usuario envia peticiones, quejas, reclamos o sugerencias y ve las suyas (y en las que esta en copia).
// Quien la gestiona (Super administrador o permiso «pqr_responder») ve todas, responde y cambia el estado.
// Turnos: quien la envio y los usuarios en copia esperan la respuesta de quien gestiona; mientras esperan, el autor
// del ultimo mensaje puede complementarlo. Cerrada: nadie escribe.
const TIPOS = ['Peticion', 'Queja', 'Reclamo', 'Sugerencia'];
const ETIQUETA_TIPO = { Peticion: 'Petición', Queja: 'Queja', Reclamo: 'Reclamo', Sugerencia: 'Sugerencia' };
const AYUDA_TIPO = {
  Peticion: 'Solicitar algo: información, un cambio, un acceso.',
  Queja: 'Inconformidad con la atención o el trato.',
  Reclamo: 'Algo salió mal o no se cumplió.',
  Sugerencia: 'Una idea para mejorar.',
};
const ESTADOS = ['Abierta', 'En proceso', 'Cerrada'];
const COLOR_ESTADO = {
  Abierta: { background: '#fde2e1', color: '#a61b1b', border: '1px solid #f5b5b2' },
  'En proceso': { background: '#fff3cd', color: '#7a5a00', border: '1px solid #f1d98a' },
  Cerrada: { background: '#d8f3e3', color: '#146c43', border: '1px solid #a6dcbc' },
};
// Color Bootstrap de cada filtro de estado.
const COLOR_BOTON = { '': 'secondary', Abierta: 'danger', 'En proceso': 'warning', Cerrada: 'success' };
const ACEPTA = '.pdf,.jpg,.jpeg,.png,.webp,.heic,.doc,.docx,.xls,.xlsx';

const fecha = (v) => (v ? new Date(v).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }) : '');
// Fecha relativa corta para la lista (hace 5 min, ayer, 12/12/26).
const hace = (v) => {
  if (!v) return '';
  const min = Math.round((Date.now() - new Date(v).getTime()) / 60000);
  if (min < 1) return 'ahora';
  if (min < 60) return `hace ${min} min`;
  if (min < 24 * 60) return `hace ${Math.round(min / 60)} h`;
  if (min < 48 * 60) return 'ayer';
  return new Date(v).toLocaleDateString('es-CO', { dateStyle: 'short' });
};
const iniciales = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase();

const Estado = ({ valor }) => <span className="pqr-badge" style={COLOR_ESTADO[valor] || { background: '#e9ecef', color: '#495057' }}>{valor}</span>;

// Selector de soportes (hasta 5, 10 MB c/u) con la lista de los elegidos.
function Soportes({ archivos, setArchivos }) {
  return (
    <div className="d-flex flex-wrap align-items-center gap-1">
      <label className="btn btn-sm btn-outline-secondary mb-0" style={{ borderRadius: '.15rem' }} title="PDF, imagen, Word o Excel. Hasta 5, de 10 MB c/u.">
        <FaPaperclip className="me-1" />Adjuntar
        <input type="file" multiple accept={ACEPTA} hidden onChange={(e) => { setArchivos([...archivos, ...Array.from(e.target.files || [])].slice(0, 5)); e.target.value = ''; }} />
      </label>
      {archivos.map((a, i) => (
        <span key={`${a.name}-${i}`} className="pqr-chip">
          {a.name}
          <FaTimes role="button" aria-label={`Quitar ${a.name}`} onClick={() => setArchivos(archivos.filter((_, j) => j !== i))} />
        </span>
      ))}
    </div>
  );
}

function Adjuntos({ lista }) {
  if (!lista?.length) return null;
  return (
    <div className="d-flex flex-wrap gap-1 mt-2">
      {lista.map((a) => (
        <a key={a.id} href={a.url} target="_blank" rel="noreferrer" className="pqr-chip pqr-chip-link">
          <FaPaperclip size={10} />{a.nombre}
        </a>
      ))}
    </div>
  );
}

// Usuarios en copia: se buscan en un datalist y se muestran como etiquetas.
// fijos: usuarios que ya no se pueden quitar (hubo un mensaje despues de ponerlos en copia; quien gestiona si puede).
function Copias({ usuarios, valor, onChange, editable = true, fijos = [] }) {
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
      {valor.length > 0 && (
        <div className="d-flex flex-wrap gap-1 mb-1">
          {valor.map((username) => (
            <span key={username} className="pqr-chip">
              {nombre(username)}
              {editable && !fijos.includes(username) && <FaTimes role="button" aria-label={`Quitar ${username}`} onClick={() => onChange(valor.filter((x) => x !== username))} />}
            </span>
          ))}
        </div>
      )}
      {editable && (
        <>
          <Form.Control size="sm" list="pqr-usuarios" placeholder="Buscar usuario…" value={texto} style={{ maxWidth: 420 }}
            onChange={(e) => { setTexto(e.target.value); if (usuarios.some((x) => etiqueta(x) === e.target.value)) agregar(e.target.value); }}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregar(texto); } }} aria-label="Agregar usuario en copia" />
          <datalist id="pqr-usuarios">
            {usuarios.filter((u) => !valor.includes(u.username)).map((u) => <option key={u.username} value={etiqueta(u)} />)}
          </datalist>
        </>
      )}
      {!editable && !valor.length && <div className="small text-muted">Nadie</div>}
    </div>
  );
}

// Un evento del historial: linea de tiempo vertical, con el color del lado (solicitante azul, gestion verde).
function Evento({ nombre, rol, fechaTxt, texto, adjuntos, gestion }) {
  return (
    <div className="pqr-ev">
      <div className={`pqr-avatar ${gestion ? 'pqr-avatar-g' : ''}`} aria-hidden="true">{iniciales(nombre)}</div>
      <div className={`pqr-ev-caja ${gestion ? 'pqr-ev-g' : ''}`}>
        <div className="pqr-ev-cab">
          <span className="fw-semibold text-dark">{nombre}</span>
          {rol && <span className={`pqr-rol ${gestion ? 'pqr-rol-g' : ''}`}>{rol}</span>}
          <span className="ms-auto">{fechaTxt}</span>
        </div>
        <div className="pqr-ev-cuerpo">
          {texto && <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{texto}</div>}
          <Adjuntos lista={adjuntos} />
        </div>
      </div>
    </div>
  );
}

export default function Pqr() {
  const { alert, setAlert, toogleAlert } = useAlert();
  const [datos, setDatos] = useState({ puedeResponder: false, filas: [] });
  const [cargando, setCargando] = useState(true);
  const [vista, setVista] = useState('todas');
  const [estado, setEstado] = useState('');
  const [tipo, setTipo] = useState('');
  const [buscar, setBuscar] = useState('');
  const [nueva, setNueva] = useState(null);
  const [detalle, setDetalle] = useState(null);

  // La bandeja llena el alto libre entre su borde superior y el footer, sin empujarlo.
  const bandejaRef = useRef(null);
  const [altoBandeja, setAltoBandeja] = useState(null);
  useEffect(() => {
    const ajustar = () => {
      const el = bandejaRef.current;
      if (!el || window.innerWidth < 768) { setAltoBandeja(null); return; }
      const top = el.getBoundingClientRect().top + window.scrollY;
      const footer = document.querySelector('footer')?.offsetHeight || 0;
      setAltoBandeja(Math.max(400, Math.floor(window.innerHeight - top - footer - 20)));
    };
    ajustar();
    window.addEventListener('resize', ajustar);
    return () => window.removeEventListener('resize', ajustar);
  }, []);
  const [archivos, setArchivos] = useState([]);
  const [mensaje, setMensaje] = useState('');
  const [complementando, setComplementando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [usuarios, setUsuarios] = useState([]);
  const finConversacion = useRef(null);

  useEffect(() => { listarUsuariosPqr().then(setUsuarios).catch(() => setUsuarios([])); }, []);
  const avisarMenu = () => window.dispatchEvent(new Event(EVENTO_NOVEDADES_PQR));
  const avisar = (texto, color = 'success') => setAlert?.({ active: true, mensaje: texto, color, autoClose: true });

  // Estado y busqueda se filtran en pantalla para mostrar los conteos de cada estado.
  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      setDatos(await listarPqr({ todas: vista === 'todas', tipo }));
    } catch (e) {
      setAlert?.({ active: true, mensaje: e.message, color: 'danger', autoClose: true });
    } finally {
      setCargando(false);
    }
  }, [vista, tipo, setAlert]);

  useEffect(() => { cargar(); }, [cargar]);

  const gestor = datos.puedeResponder;
  const todas = useMemo(() => datos.filas || [], [datos]);
  const conteo = useMemo(() => {
    const c = { '': todas.length, nuevas: 0 };
    ESTADOS.forEach((e) => { c[e] = 0; });
    todas.forEach((f) => { c[f.estado] = (c[f.estado] || 0) + 1; if (Number(f.nueva) > 0) c.nuevas += 1; });
    return c;
  }, [todas]);
  const filas = useMemo(() => {
    const t = buscar.trim().toLowerCase();
    return todas.filter((f) => (!estado || f.estado === estado)
      && (!t || `#${f.id} ${f.asunto} ${f.nombre || ''} ${f.username}`.toLowerCase().includes(t)));
  }, [todas, estado, buscar]);

  useEffect(() => { finConversacion.current?.scrollIntoView({ block: 'end' }); }, [detalle?.id, detalle?.mensajes?.length]);

  const abrirNueva = () => { setError(''); setArchivos([]); setNueva({ tipo: '', asunto: '', descripcion: '', copias: [] }); };

  const enviar = async () => {
    if (!nueva.tipo) { setError('Elija el tipo.'); return; }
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

  const refrescarDetalle = async (id) => { setDetalle(await verPqr(id)); avisarMenu(); cargar(); };

  const abrir = async (id) => {
    setError(''); setMensaje(''); setArchivos([]); setComplementando(false);
    try { await refrescarDetalle(id); } catch (e) { setAlert?.({ active: true, mensaje: e.message, color: 'danger', autoClose: true }); }
  };

  const responder = async () => {
    if (!mensaje.trim() && !archivos.length) { setError(complementando ? 'Escriba el complemento o adjunte un soporte.' : 'Escriba un mensaje o adjunte un soporte.'); return; }
    setGuardando(true);
    try {
      if (complementando) await complementarPqr(detalle.id, mensaje, archivos);
      else await enviarMensajePqr(detalle.id, mensaje, archivos);
      setMensaje(''); setArchivos([]); setError(''); setComplementando(false);
      await refrescarDetalle(detalle.id);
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
    if (estadoNuevo === detalle.estado) return;
    try {
      await cambiarEstadoPqr(detalle.id, estadoNuevo);
      await refrescarDetalle(detalle.id);
    } catch (e) {
      setError(e.message);
    }
  };

  // Rol visible de cada autor en la conversacion.
  const rolDe = (m) => (m.gestor ? 'Gestión' : m.copia ? 'En copia' : 'Solicitante');

  // Pie del detalle segun el turno.
  const pie = () => {
    if (!detalle) return null;
    if (detalle.estado === 'Cerrada') {
      return (
        <div className="pqr-aviso"><FaLock className="me-2" />
          La PQRS está cerrada.{detalle.puedeResponder ? ' Para volver a escribir, cámbiela a «En proceso».' : ''}
        </div>
      );
    }
    const caja = (placeholder, boton) => (
      <div className="pqr-composer">
        <Form.Control as="textarea" rows={3} maxLength={5000} placeholder={placeholder} value={mensaje}
          onChange={(e) => setMensaje(e.target.value)} aria-label="Mensaje"
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) responder(); }} />
        <div className="d-flex flex-wrap align-items-center gap-2 mt-2">
          <div className="me-auto"><Soportes archivos={archivos} setArchivos={setArchivos} /></div>
          {complementando && <Button size="sm" variant="outline-secondary" style={{ borderRadius: '.15rem' }} onClick={() => { setComplementando(false); setMensaje(''); setArchivos([]); }}>Cancelar</Button>}
          <Button size="sm" variant="success" style={{ borderRadius: '.15rem', minWidth: '6.5rem' }} onClick={responder} disabled={guardando} title="Ctrl + Enter">
            {guardando ? 'Enviando…' : boton}
          </Button>
        </div>
      </div>
    );
    if (detalle.puedeEscribir) return caja(detalle.puedeResponder ? 'Escriba la respuesta…' : 'Escriba un mensaje…', 'Enviar');
    if (complementando) return caja('Lo que escriba se agrega a su último mensaje…', 'Agregar');
    return (
      <div className="pqr-aviso d-flex flex-wrap align-items-center gap-2">
        <span className="me-auto"><FaClock className="me-2" />Esperando la respuesta de quien gestiona la PQRS.</span>
        {detalle.puedeComplementar && (
          <Button size="sm" variant="outline-primary" style={{ borderRadius: '.15rem' }} onClick={() => { setComplementando(true); setError(''); }}>
            Complementar mi último mensaje
          </Button>
        )}
      </div>
    );
  };

  const filaLista = (p) => {
    const conNovedad = Number(p.nueva) > 0;
    const activa = detalle?.id === p.id;
    return (
      <div key={p.id} role="button" tabIndex={0} aria-current={activa || undefined}
        className={`pqr-item${conNovedad ? ' pqr-nueva' : ''}${activa ? ' activa' : ''}`}
        onClick={() => abrir(p.id)} onKeyDown={(e) => { if (e.key === 'Enter') abrir(p.id); }}>
        <div className="d-flex align-items-center gap-2 pqr-sub">
          <span>#{p.id}</span><span>·</span><span>{ETIQUETA_TIPO[p.tipo] || p.tipo}</span>
          <span className="ms-auto" title={fecha(p.updatedAt || p.createdAt)}>{hace(p.updatedAt || p.createdAt)}</span>
        </div>
        <div className="pqr-asunto text-truncate my-1">{conNovedad && <span className="pqr-punto me-1" />}{p.asunto}</div>
        <div className="d-flex align-items-center gap-2">
          <span className="pqr-sub text-truncate me-auto">{p.nombre || p.username}{Number(p.adjuntos) > 0 && <> · <FaPaperclip size={9} /> {p.adjuntos}</>}</span>
          <Estado valor={p.estado} />
        </div>
      </div>
    );
  };

  return (
    <div className="py-3">
      <Alertas alert={alert} handleClose={toogleAlert} />
      <style>{`
        .pqr-sub { font-size: .88rem; color: #6c757d; }
        .pqr-badge { display: inline-block; font-size: .82rem; font-weight: 600; border-radius: .15rem; padding: .22rem .6rem; white-space: nowrap; }
        .pqr-tipo { background: #eef1f4; color: #3d4752; border: 1px solid #dde2e7; }
        .pqr-chip { display: inline-flex; align-items: center; gap: .35rem; font-size: .9rem; padding: .25rem .6rem; border: 1px solid #dee2e6; border-radius: .15rem; background: #f8f9fa; color: #212529; max-width: 100%; }
        .pqr-chip svg[role=button] { color: #6c757d; }
        .pqr-chip-link { background: #fff; color: #0d6efd; text-decoration: none; }
        .pqr-chip-link:hover { background: #f0f6ff; }
        .pqr-punto { display: inline-block; width: .45rem; height: .45rem; border-radius: 50%; background: #dc3545; vertical-align: middle; }
        .pqr-seg .btn { font-size: .92rem; padding-top: .3rem; padding-bottom: .3rem; }
        .pqr-seg .btn.pqr-sel { background: #fff; font-weight: 600; }
        .pqr-seg .pqr-n { margin-left: .3rem; font-size: .8rem; opacity: .75; }
        .pqr-buscar { position: relative; }
        .pqr-buscar svg { position: absolute; left: .55rem; top: 50%; transform: translateY(-50%); color: #adb5bd; }
        .pqr-buscar input { padding-left: 1.8rem; }
        .pqr-tipos { display: grid; grid-template-columns: 1fr 1fr; gap: .6rem; }
        .pqr-tipo-op { text-align: left; border: 1px solid #dee2e6; background: #fff; padding: .7rem .85rem; border-radius: .15rem; }
        .pqr-tipo-op:hover { border-color: #9ec5fe; }
        .pqr-tipo-op.activo { border-color: #0d6efd; background: #f0f6ff; box-shadow: inset 0 0 0 1px #0d6efd; }
        .pqr-tipo-op .t { font-weight: 600; font-size: 1.02rem; }
        .pqr-tipo-op .d { font-size: .88rem; color: #6c757d; }

        /* Bandeja: lista a la izquierda, PQRS abierta a la derecha (sin ventana emergente). */
        .pqr-bandeja { display: grid; grid-template-columns: 30rem minmax(0, 1fr); border: 1px solid #dee2e6; background: #fff; height: calc(100vh - 220px); min-height: 30rem; }
        .pqr-izq { display: flex; flex-direction: column; border-right: 1px solid #dee2e6; min-height: 0; }
        .pqr-izq-cab { padding: .9rem; border-bottom: 1px solid #dee2e6; display: flex; flex-direction: column; gap: .65rem; }
        .pqr-lista { flex: 1; overflow-y: auto; }
        .pqr-item { padding: .9rem 1rem; border-bottom: 1px solid #eef0f2; border-left: 3px solid transparent; cursor: pointer; font-size: 1rem; }
        .pqr-item:hover, .pqr-item:focus-visible { background: #f5f9ff; outline: none; }
        .pqr-item.activa { background: #eaf2ff; border-left-color: #0d6efd; }
        .pqr-item.pqr-nueva .pqr-asunto { font-weight: 700; }
        .pqr-asunto { font-weight: 500; color: #212529; }
        .pqr-der { display: flex; flex-direction: column; min-height: 0; }
        .pqr-vacio { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; color: #6c757d; font-size: 1.02rem; padding: 2rem; text-align: center; }
        .pqr-cabecera { padding: 1.2rem 1.5rem; border-bottom: 1px solid #dee2e6; }
        .pqr-cabecera h5 { font-size: 1.4rem; font-weight: 600; margin: 0; }
        .pqr-meta { display: flex; flex-wrap: wrap; gap: .5rem 1.5rem; margin-top: .75rem; font-size: .95rem; color: #495057; align-items: center; }
        .pqr-meta .k { color: #6c757d; margin-right: .3rem; }
        .pqr-hilo { flex: 1; overflow-y: auto; padding: 1.5rem; background: #fafbfc; position: relative; }
        .pqr-ev { display: flex; gap: .9rem; position: relative; padding-bottom: 1.25rem; }
        .pqr-ev:not(:last-child)::before { content: ''; position: absolute; left: 1.25rem; top: 2.7rem; bottom: 0; width: 2px; background: #e9ecef; }
        .pqr-avatar { flex: 0 0 2.6rem; width: 2.6rem; height: 2.6rem; border-radius: 50%; background: #dbe7ff; color: #1d4ed8; font-size: .88rem; font-weight: 700; display: flex; align-items: center; justify-content: center; position: relative; z-index: 1; }
        .pqr-avatar-g { background: #d8f3e3; color: #146c43; }
        .pqr-ev-caja { flex: 1; min-width: 0; border: 1px solid #e3e6ea; border-radius: .15rem; background: #fff; }
        .pqr-ev-g { border-color: #cfead9; }
        .pqr-ev-cab { display: flex; align-items: center; gap: .6rem; padding: .55rem .9rem; background: #f8f9fa; border-bottom: 1px solid #eef0f2; font-size: .9rem; color: #6c757d; }
        .pqr-ev-g .pqr-ev-cab { background: #f3fbf6; border-bottom-color: #e1f3e8; }
        .pqr-ev-cuerpo { padding: .85rem .9rem; font-size: 1.05rem; line-height: 1.5; }
        .pqr-rol { font-size: .8rem; padding: .05rem .45rem; border: 1px solid #c9dafc; color: #1d4ed8; border-radius: .15rem; }
        .pqr-rol-g { border-color: #a6dcbc; color: #146c43; }
        .pqr-composer { border-top: 1px solid #dee2e6; padding: 1rem 1.5rem; background: #fff; }
        .pqr-aviso { border-top: 1px solid #dee2e6; padding: 1rem 1.5rem; font-size: 1rem; color: #495057; background: #fafbfc; }
        .pqr-volver { display: none; }
        @media (max-width: 900px) {
          .pqr-bandeja { grid-template-columns: 1fr; height: auto; }
          .pqr-bandeja.con-detalle .pqr-izq { display: none; }
          .pqr-bandeja:not(.con-detalle) .pqr-der { display: none; }
          .pqr-izq { border-right: 0; }
          .pqr-lista, .pqr-hilo { max-height: none; overflow: visible; }
          .pqr-volver { display: inline-block; }
        }
      `}</style>

      <div className="d-flex flex-wrap align-items-end gap-2">
        <div className="me-auto">
          <h2 className="mb-0">PQRS</h2>
          <div className="small text-muted">Peticiones, quejas, reclamos y sugerencias</div>
        </div>
      </div>
      <div className="line mb-3"></div>

      <div ref={bandejaRef} className={`pqr-bandeja${detalle ? ' con-detalle' : ''}`} style={altoBandeja ? { height: altoBandeja } : undefined}>
        {/* Lista */}
        <div className="pqr-izq">
          <div className="pqr-izq-cab">
            {/* Crear va arriba de la bandeja, como en un correo. */}
            <Button size="sm" variant="success" className="w-100" style={{ borderRadius: '.15rem' }} onClick={abrirNueva}>
              <FaPlus className="me-1" />Nueva PQRS
            </Button>
            <div className="d-flex gap-2">
              <div className="pqr-buscar flex-grow-1">
                <FaSearch size={12} />
                <Form.Control placeholder="Buscar N°, asunto o persona" value={buscar} onChange={(e) => setBuscar(e.target.value)} aria-label="Buscar" />
              </div>
              <Button size="sm" variant="link" className="border-0 text-secondary p-1 shadow-none lh-1" onClick={cargar} disabled={cargando} title="Actualizar" aria-label="Actualizar">
                <FaSyncAlt size={13} />
              </Button>
            </div>
            <ButtonGroup size="sm" className="pqr-seg w-100" aria-label="Estado">
              {['', ...ESTADOS].map((e) => (
                <Button key={e || 'todas'} variant={`${estado === e ? 'outline-' : ''}${COLOR_BOTON[e]}`} className={estado === e ? 'pqr-sel' : ''} onClick={() => setEstado(e)}>
                  {e || 'Todas'}<span className="pqr-n">{conteo[e] || 0}</span>
                </Button>
              ))}
            </ButtonGroup>
            <div className="d-flex gap-2">
              <Form.Select size="sm" value={tipo} onChange={(e) => setTipo(e.target.value)} aria-label="Tipo">
                <option value="">Todos los tipos</option>
                {TIPOS.map((x) => <option key={x} value={x}>{ETIQUETA_TIPO[x]}</option>)}
              </Form.Select>
              {gestor && (
                <Form.Select size="sm" value={vista} onChange={(e) => setVista(e.target.value)} aria-label="Ver">
                  <option value="todas">De todos</option>
                  <option value="mias">Mis PQRS</option>
                </Form.Select>
              )}
            </div>
            {conteo.nuevas > 0 && (
              <div className="pqr-sub"><span className="pqr-punto me-1" />{conteo.nuevas === 1 ? '1 con novedades sin ver' : `${conteo.nuevas} con novedades sin ver`}</div>
            )}
          </div>
          <div className="pqr-lista">
            {cargando ? (
              <div className="text-center py-5"><Spinner animation="border" size="sm" /></div>
            ) : !filas.length ? (
              <div className="pqr-vacio">
                {todas.length ? 'Ninguna PQRS coincide con el filtro.' : 'Aún no hay PQRS.'}
              </div>
            ) : filas.map(filaLista)}
          </div>
        </div>

        {/* PQRS abierta */}
        <div className="pqr-der">
          {!detalle ? (
            <div className="pqr-vacio">
              <div className="fw-semibold text-dark mb-1">Seleccione una PQRS</div>
              <div className="mb-3">Elija una de la lista para ver la conversación, o envíe una nueva.</div>
              <Button size="sm" variant="outline-success" style={{ borderRadius: '.15rem' }} onClick={abrirNueva}><FaPlus className="me-1" />Nueva PQRS</Button>
            </div>
          ) : (
            <>
              <div className="pqr-cabecera">
                <Button size="sm" variant="link" className="pqr-volver p-0 mb-2 text-decoration-none" onClick={() => setDetalle(null)}>&larr; Volver a la lista</Button>
                <div className="d-flex align-items-start gap-2">
                  <h5 className="me-auto">{detalle.asunto}</h5>
                  {detalle.puedeResponder ? (
                    <Form.Select size="sm" style={{ width: 140 }} value={detalle.estado} onChange={(e) => cambiarEstado(e.target.value)} aria-label="Cambiar estado">
                      {ESTADOS.map((x) => <option key={x} value={x}>{x}</option>)}
                    </Form.Select>
                  ) : <Estado valor={detalle.estado} />}
                  <Button size="sm" variant="link" className="text-secondary p-1 lh-1" onClick={() => setDetalle(null)} title="Cerrar" aria-label="Cerrar"><FaTimes /></Button>
                </div>
                <div className="pqr-meta">
                  <span><span className="k">N°</span>{detalle.id}</span>
                  <span><span className="pqr-badge pqr-tipo">{ETIQUETA_TIPO[detalle.tipo] || detalle.tipo}</span></span>
                  <span><span className="k">Solicitante</span>{detalle.nombre || detalle.username}</span>
                  <span><span className="k">Creada</span>{fecha(detalle.createdAt)}</span>
                </div>
                <div className="d-flex align-items-start gap-2 mt-2" style={{ fontSize: '.8rem' }}>
                  <span className="text-muted pt-1" style={{ whiteSpace: 'nowrap' }}><FaUserFriends className="me-1" />En copia</span>
                  <div className="flex-grow-1">
                    <Copias usuarios={usuarios} valor={(detalle.copias || []).map((c) => c.username)} onChange={guardarCopias} editable={detalle.puedeCopiar}
                      fijos={detalle.puedeQuitarCopias ? [] : (detalle.copias || []).filter((c) => Number(c.fija)).map((c) => c.username)} />
                  </div>
                </div>
              </div>
              <div className="pqr-hilo">
                <Evento nombre={detalle.nombre || detalle.username} rol="Solicitante" fechaTxt={fecha(detalle.createdAt)}
                  texto={detalle.descripcion} adjuntos={detalle.adjuntos.filter((a) => !a.mensaje_id)} />
                {detalle.mensajes.map((m) => (
                  <Evento key={m.id} nombre={m.nombre || m.username} rol={rolDe(m)} fechaTxt={fecha(m.createdAt)} gestion={m.gestor}
                    texto={m.mensaje} adjuntos={detalle.adjuntos.filter((a) => a.mensaje_id === m.id)} />
                ))}
                <div ref={finConversacion} />
              </div>
              {error && <div className="small text-danger px-3 py-1">{error}</div>}
              {pie()}
            </>
          )}
        </div>
      </div>

      {/* Nueva PQRS */}
      <Modal show={Boolean(nueva)} onHide={() => setNueva(null)} centered size="lg">
        <Modal.Header closeButton closeVariant="white" className="bg-dark text-white py-2">
          <Modal.Title className="h6 mb-0">Nueva PQRS</Modal.Title>
        </Modal.Header>
        {nueva && (
          <Modal.Body>
            <div className="small fw-semibold mb-1">1. ¿Qué tipo es?</div>
            <div className="pqr-tipos mb-3" role="radiogroup" aria-label="Tipo">
              {TIPOS.map((x) => (
                <button key={x} type="button" role="radio" aria-checked={nueva.tipo === x}
                  className={`pqr-tipo-op${nueva.tipo === x ? ' activo' : ''}`} onClick={() => setNueva({ ...nueva, tipo: x })}>
                  <div className="t">{ETIQUETA_TIPO[x]}</div>
                  <div className="d">{AYUDA_TIPO[x]}</div>
                </button>
              ))}
            </div>
            <div className="small fw-semibold mb-1">2. Cuéntenos</div>
            <Form.Group className="mb-2">
              <Form.Label htmlFor="pqr-asunto" className="small mb-0 text-muted">Asunto</Form.Label>
              <Form.Control id="pqr-asunto" size="sm" maxLength={150} placeholder="Resumen en una línea" value={nueva.asunto} onChange={(e) => setNueva({ ...nueva, asunto: e.target.value })} />
            </Form.Group>
            <Form.Group className="mb-2">
              <div className="d-flex">
                <Form.Label htmlFor="pqr-desc" className="small mb-0 text-muted me-auto">Descripción</Form.Label>
                <span className="small text-muted">{nueva.descripcion.length}/5000</span>
              </div>
              <Form.Control id="pqr-desc" as="textarea" rows={5} size="sm" maxLength={5000} placeholder="Qué pasó, cuándo, dónde y qué espera que se haga."
                value={nueva.descripcion} onChange={(e) => setNueva({ ...nueva, descripcion: e.target.value })} />
            </Form.Group>
            <Soportes archivos={archivos} setArchivos={setArchivos} />
            <div className="small fw-semibold mt-3 mb-1">3. ¿Alguien más debe hacerle seguimiento? <span className="fw-normal text-muted">(opcional)</span></div>
            <Copias usuarios={usuarios} valor={nueva.copias} onChange={(copias) => setNueva({ ...nueva, copias })} />
            <div className="form-text">Los usuarios en copia ven la PQRS y pueden escribir en su turno.</div>
            {error && <div className="small text-danger mt-2">{error}</div>}
          </Modal.Body>
        )}
        <Modal.Footer className="py-2">
          <Button size="sm" variant="outline-secondary" style={{ borderRadius: '.15rem' }} onClick={() => setNueva(null)}>Cancelar</Button>
          <Button size="sm" variant="success" style={{ borderRadius: '.15rem', minWidth: '6.5rem' }} onClick={enviar} disabled={guardando}>{guardando ? 'Enviando…' : 'Enviar'}</Button>
        </Modal.Footer>
      </Modal>

    </div>
  );
}
