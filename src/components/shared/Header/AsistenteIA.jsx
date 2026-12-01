import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Spinner } from 'react-bootstrap';
import {
  FaBoxOpen, FaCheck, FaChevronDown, FaChevronUp, FaCopy, FaExclamationTriangle, FaPaperPlane, FaRedo,
  FaRobot, FaShip, FaThermometerHalf, FaTimes, FaTrashAlt,
} from 'react-icons/fa';

import { preguntarAlAsistente } from '@services/api/asistente';
import TextoFormateado from './TextoFormateado';
import styles from './AsistenteIA.module.css';

// Por ahora el asistente solo consulta contenedores, bookings/BL y termografos.
const SUGERENCIAS = [
  { etiqueta: 'Contenedor', icono: FaBoxOpen, texto: 'Información del contenedor TTNU8026397' },
  { etiqueta: 'Booking', icono: FaShip, texto: '¿Qué contenedores tiene el booking BGA0551429 y cuáles no tienen inspección antinarcóticos?' },
  { etiqueta: 'BL', icono: FaShip, texto: 'Tránsito del BL 276792020' },
  { etiqueta: 'Termógrafo', icono: FaThermometerHalf, texto: 'Temperaturas del termógrafo QC18C062Y0' },
];

const hora = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function MensajeAsistente({ mensaje }) {
  const [verConsultas, setVerConsultas] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const consultas = mensaje.consultas || [];

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(mensaje.content);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1500);
    } catch { /* sin portapapeles */ }
  };

  return (
    <div className={styles.fila}>
      <div className={styles.avatar}><FaRobot /></div>
      <div className={styles.burbujaAsistente}>
        <TextoFormateado texto={mensaje.content} />
        <div className={styles.pieMensaje}>
          <span>{mensaje.hora}</span>
          <button type="button" className={styles.botonPie} onClick={copiar} title="Copiar respuesta">
            {copiado ? <><FaCheck /> Copiado</> : <><FaCopy /> Copiar</>}
          </button>
          {consultas.length > 0 && (
            <button type="button" className={styles.botonPie} onClick={() => setVerConsultas((v) => !v)}>
              {verConsultas ? <FaChevronUp /> : <FaChevronDown />}
              {consultas.length} consulta(s)
            </button>
          )}
        </div>
        {verConsultas && consultas.map((consulta, i) => (
          <div key={i} className={styles.consultas}>
            {consulta.motivo ? `-- ${consulta.motivo}\n` : ''}
            {consulta.sql}
            {consulta.error
              ? `\n-- error: ${consulta.error}`
              : (typeof consulta.filas === 'number' ? `\n-- ${consulta.filas} fila(s)` : '')}
          </div>
        ))}
      </div>
    </div>
  );
}

// Chat del Asistente LogiCrack. El backend trabaja con un usuario MySQL de solo lectura,
// asi que desde aqui nunca se modifican datos.
export default function AsistenteIA({ show, onClose }) {
  const [mensajes, setMensajes] = useState([]);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [ultimaPregunta, setUltimaPregunta] = useState('');
  const finRef = useRef(null);
  const entradaRef = useRef(null);

  useEffect(() => {
    if (show && finRef.current) finRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [show, mensajes, enviando]);

  useEffect(() => {
    if (show) setTimeout(() => entradaRef.current?.focus(), 150);
  }, [show]);

  // La caja de texto crece con el contenido (hasta un maximo).
  useEffect(() => {
    const el = entradaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [texto]);

  const limpiar = useCallback(() => {
    setMensajes([]);
    setTexto('');
    setError('');
  }, []);

  const enviar = useCallback(async (pregunta, base = null) => {
    const contenido = String(pregunta ?? texto).trim();
    if (!contenido || enviando) return;

    const previos = base ?? mensajes;
    const conversacion = [...previos, { role: 'user', content: contenido, hora: hora() }];
    setMensajes(conversacion);
    setTexto('');
    setError('');
    setUltimaPregunta(contenido);
    setEnviando(true);

    try {
      // Solo rol y texto: las consultas mostradas no se le reenvian al modelo.
      const res = await preguntarAlAsistente(conversacion.map(({ role, content }) => ({ role, content })));
      setMensajes((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res?.respuesta || 'No recibí una respuesta del asistente.',
          consultas: Array.isArray(res?.consultas) ? res.consultas : [],
          hora: hora(),
        },
      ]);
    } catch (err) {
      setError(err.message || 'No fue posible contactar al asistente.');
    } finally {
      setEnviando(false);
    }
  }, [enviando, mensajes, texto]);

  // Reintentar: quita la ultima pregunta (que fallo) y la vuelve a enviar.
  const reintentar = () => {
    const sinUltima = mensajes[mensajes.length - 1]?.role === 'user' ? mensajes.slice(0, -1) : mensajes;
    enviar(ultimaPregunta, sinUltima);
  };

  const onKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      enviar();
    }
  };

  return (
    <Modal show={show} onHide={onClose} centered size="xl" fullscreen="md-down" dialogClassName={styles.dialogo}>
      <div className={styles.encabezado}>
        <div className={styles.avatarGrande}><FaRobot /></div>
        <div>
          <p className={styles.titulo}>Asistente LogiCrack</p>
          <div className={styles.subtitulo}>
            <span className={styles.puntoEnLinea} />
            Contenedores y embarques · solo lectura
          </div>
        </div>
        <div className={styles.accionesEncabezado}>
          {mensajes.length > 0 && (
            <button type="button" className={styles.botonIcono} onClick={limpiar} title="Nueva conversación" aria-label="Nueva conversación">
              <FaTrashAlt />
            </button>
          )}
          <button type="button" className={styles.botonIcono} onClick={onClose} title="Cerrar" aria-label="Cerrar">
            <FaTimes />
          </button>
        </div>
      </div>

      <div className={styles.cuerpo}>
        {mensajes.length === 0 && (
          <div className={styles.bienvenida}>
            <div className={styles.bienvenidaIcono}><FaRobot /></div>
            <div className={styles.bienvenidaTitulo}>Hola, soy el Asistente de LogiCrack</div>
            <div className={styles.bienvenidaTexto}>
              Consulto contenedores y embarques: llenado, tránsito, inspecciones, seriales, termógrafo y
              transporte de un contenedor, booking o BL, con enlace a Tracecode.
            </div>
            <div className={styles.sugerencias}>
              {SUGERENCIAS.map(({ etiqueta, icono: Icono, texto: t }) => (
                <button key={t} type="button" className={styles.sugerencia} onClick={() => enviar(t)}>
                  <Icono className={styles.sugerenciaIcono} />
                  <span>
                    <span className={styles.sugerenciaEtiqueta}>{etiqueta}</span>
                    {t}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {mensajes.map((mensaje, indice) => (mensaje.role === 'user' ? (
          <div key={`u-${indice}`} className={`${styles.fila} ${styles.filaUsuario}`}>
            <div className={styles.burbujaUsuario}>{mensaje.content}</div>
          </div>
        ) : (
          <MensajeAsistente key={`a-${indice}`} mensaje={mensaje} />
        )))}

        {enviando && (
          <div className={styles.fila}>
            <div className={styles.avatar}><FaRobot /></div>
            <div className={styles.burbujaAsistente}>
              <span className={styles.escribiendo}>
                <span className={styles.puntos}><span /><span /><span /></span>
                Consultando contenedores y embarques…
              </span>
            </div>
          </div>
        )}

        {error && (
          <div className={styles.error}>
            <FaExclamationTriangle />
            <span className="flex-grow-1">{error}</span>
            {ultimaPregunta && (
              <button type="button" className="btn btn-sm btn-outline-danger py-0" onClick={reintentar}>
                <FaRedo className="me-1" /> Reintentar
              </button>
            )}
          </div>
        )}

        <div ref={finRef} />
      </div>

      <div className={styles.pie}>
        <form onSubmit={(event) => { event.preventDefault(); enviar(); }}>
          <div className={styles.cajaEntrada}>
            <textarea
              ref={entradaRef}
              rows={1}
              className={styles.entrada}
              value={texto}
              onChange={(event) => setTexto(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Escribe un contenedor, booking o BL (ej. TTNU8026397)…"
              disabled={enviando}
              aria-label="Pregunta para el asistente"
            />
            <button type="submit" className={styles.botonEnviar} disabled={enviando || !texto.trim()} aria-label="Enviar pregunta">
              {enviando ? <Spinner animation="border" size="sm" /> : <FaPaperPlane />}
            </button>
          </div>
        </form>
        <div className={styles.ayuda}>
          <span>Enter para enviar · Shift+Enter para salto de línea</span>
          <span>Solo consulta datos; no modifica nada.</span>
        </div>
      </div>
    </Modal>
  );
}
