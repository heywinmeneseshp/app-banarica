import React, { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import ExcelJS from 'exceljs';
import { Button, Col, Form, Modal, Row } from 'react-bootstrap';
import { FaCheckCircle, FaCog, FaColumns, FaCopy, FaExclamationTriangle, FaFileExcel, FaFileImage, FaFilePdf, FaGoogleDrive, FaGripVertical, FaPaperclip, FaPencilAlt, FaPlus, FaSyncAlt, FaTimes, FaTrashAlt, FaUndo } from 'react-icons/fa';
import { useAuth } from '@hooks/useAuth';
import { actualizarModulo, encontrarModulo } from '@services/api/configuracion';
import { listarUsuariosConFirma } from '@services/api/firmas';
import { actualizarCombos } from '@services/api/combos';
import { FiDownload } from 'react-icons/fi';
import { IoEyeSharp } from 'react-icons/io5';
import { crearProformaPdf, descargarProformaPdf, nombreArchivoProforma, verProformaPdf } from '@utils/proformaPdf';
import { descargarProformaExcel } from '@utils/proformaExcel';
import endPoints from '@services/api';
import { listarSemanas } from '@services/api/semanas';

// Formato "Proforma": una fila por embarque (booking) de la semana; cajas de la Programacion de Corte, valor FOB,
// pesos y contenedores (lineas habilitadas del Listado).

// Decimales de cada columna numerica (contenedores solo si no es exacto).
const decimales = (key, v) => (key === 'fob' ? 2 : (key === 'contenedores' && !Number.isInteger(Math.round(Number(v || 0) * 10) / 10) ? 1 : 0));
const fmt = (n, dec = 0) => Number(n || 0).toLocaleString('es-CO', { minimumFractionDigits: dec, maximumFractionDigits: dec });

const COLUMNAS = [
  { key: 'n', label: 'N°' },
  { key: 'semana', label: 'Semana' },
  { key: 'embarque', label: 'Embarque', izq: true },
  { key: 'lugar', label: 'Lugar' },
  { key: 'motonave', label: 'Motonave', izq: true },
  { key: 'booking', label: 'Booking' },
  { key: 'viaje', label: 'Viaje' },
  { key: 'sae', label: 'Sae' },
  { key: 'anuncio', label: 'Anuncio' },
  { key: 'fob', label: 'Vr FOB', num: true },
  { key: 'cajas', label: 'Cajas', num: true },
  { key: 'neto', label: 'Neto', num: true },
  { key: 'bruto', label: 'Bruto', num: true },
  { key: 'contenedores', label: 'Contenedores', num: true },
];
const SUMABLES = ['fob', 'cajas', 'neto', 'bruto', 'contenedores'];

// Texto de un usuario en las sugerencias de firmante: "Nombre Apellido (usuario)".
const etiquetaUsuario = (u) => {
  const nombre = u.nombre && u.apellido !== undefined ? [u.nombre, u.apellido].filter(Boolean).join(' ') : (u.nombre || '');
  return nombre ? `${nombre} (${u.username})` : u.username;
};

export default function Proforma() {
  // Semanas por consecutivo (Sxx-yyyy), de la mas reciente a la mas antigua; por defecto la de hoy.
  const [semanas, setSemanas] = useState([]);
  const [semana, setSemana] = useState('');
  const [filas, setFilas] = useState([]);
  const [cargando, setCargando] = useState(false);
  // Columnas personalizadas: las crea/elimina quien tenga el permiso «proforma_columnas»; todos las llenan.
  const { user } = useAuth();
  const [puedeColumnas, setPuedeColumnas] = useState(false);
  const [puedeSoportes, setPuedeSoportes] = useState(false); // adjuntar soportes (permiso «proforma_soportes»)
  const [modoEdicion, setModoEdicion] = useState(false); // vista de edicion: columnas y lineas que requieren soporte
  const [columnasExtra, setColumnasExtra] = useState([]);
  const [valores, setValores] = useState({}); // { clave: { columnaId: valor } }
  const [modalColumna, setModalColumna] = useState(false);
  const [nuevaColumna, setNuevaColumna] = useState({ titulo: '', tipo: 'texto' });
  const [editandoColumna, setEditandoColumna] = useState(null); // columna en edicion (null = nueva)
  const [subiendo, setSubiendo] = useState('');
  const [soporteAbierto, setSoporteAbierto] = useState(null); // { f, col } del soporte cargado que se esta viendo // clave|columna mientras se sube un soporte
  const [errorColumna, setErrorColumna] = useState('');
  const [error, setError] = useState('');
  const [copiado, setCopiado] = useState(false);
  // Frutas (combos) de la semana sin precio FOB: alerta y modal para ponerles el precio.
  const [sinPrecio, setSinPrecio] = useState([]);
  const [modalPrecios, setModalPrecios] = useState(false);
  const [precios, setPrecios] = useState({});
  const [guardandoPrecios, setGuardandoPrecios] = useState(false);
  const [errorPrecios, setErrorPrecios] = useState('');
  // Configuracion: que procesos de empaque del corte son Puerto (los demas son Finca).
  const [procesos, setProcesos] = useState([]);
  const [procesosPuerto, setProcesosPuerto] = useState([]);
  const [modalConfig, setModalConfig] = useState(false);
  const [seleccionPuerto, setSeleccionPuerto] = useState([]);
  // Firmante de la factura proforma: usuario cuyo nombre y firma salen en el PDF.
  const [firmante, setFirmante] = useState(null);
  const [usuariosFirma, setUsuariosFirma] = useState([]);
  const [seleccionFirmante, setSeleccionFirmante] = useState('');
  const [carpetaSoportes, setCarpetaSoportes] = useState('');
  const [tabConfig, setTabConfig] = useState('general');
  const [textoFirmante, setTextoFirmante] = useState('');
  const [guardandoConfig, setGuardandoConfig] = useState(false);
  const [errorConfig, setErrorConfig] = useState('');
  // Vistas activas (general, para todas las semanas): { llenado, embarque }. Sin configurar = las dos.
  // La configuran quienes pueden editar (permiso «proforma_columnas»).
  const [vistas, setVistas] = useState({});
  const [borradorVistas, setBorradorVistas] = useState({});
  useEffect(() => {
    encontrarModulo('Proforma', { syncWeeks: false })
      .then((r) => { try { setVistas(JSON.parse(r?.[0]?.detalles || '{}').vistas || {}); } catch { setVistas({}); } })
      .catch(() => setVistas({}));
  }, []);

  useEffect(() => {
    listarSemanas()
      .then((lista) => {
        const hoy = new Date().toISOString().slice(0, 10);
        const ordenadas = (lista || [])
          .filter((s) => s?.consecutivo)
          .sort((a, b) => String(b.fecha_inicio || '').localeCompare(String(a.fecha_inicio || '')) || Number(b.id) - Number(a.id));
        setSemanas(ordenadas);
        const actual = ordenadas.find((s) => String(s.fecha_inicio || '').slice(0, 10) <= hoy && hoy <= String(s.fecha_fin || '').slice(0, 10));
        setSemana((actual || ordenadas.find((s) => String(s.fecha_inicio || '').slice(0, 10) <= hoy) || ordenadas[0])?.consecutivo || '');
      })
      .catch(() => setError('No fue posible cargar las semanas.'));
  }, []);

  useEffect(() => {
    if (user?.id_rol === 'Super administrador') { setPuedeColumnas(true); setPuedeSoportes(true); return; }
    if (!user?.username) return;
    encontrarModulo(user.username)
      .then((res) => {
        const b = JSON.parse(res?.[0]?.detalles || '{}').botones || [];
        setPuedeColumnas(b.includes('proforma_columnas'));
        setPuedeSoportes(b.includes('proforma_soportes') || b.includes('proforma_columnas'));
      })
      .catch(() => { setPuedeColumnas(false); setPuedeSoportes(false); });
  }, [user?.username, user?.id_rol]);

  useEffect(() => {
    axios.get(endPoints.formatos.proformaColumnas).then((r) => setColumnasExtra(r.data || [])).catch(() => setColumnasExtra([]));
  }, []);

  useEffect(() => {
    const claves = filas.map((f) => f.clave).filter(Boolean);
    if (!claves.length || !columnasExtra.length) { setValores({}); return; }
    axios.post(`${endPoints.formatos.proformaColumnas}/valores`, { claves })
      .then((r) => setValores(r.data || {}))
      .catch(() => setValores({}));
  }, [filas, columnasExtra.length]);

  const guardarValor = async (clave, col, valor) => {
    const previo = valores[clave]?.[col.id] ?? null;
    setValores((v) => ({ ...v, [clave]: { ...(v[clave] || {}), [col.id]: valor } }));
    try {
      const r = await axios.put(`${endPoints.formatos.proformaColumnas}/${col.id}/valor`, { clave, valor });
      setValores((v) => ({ ...v, [clave]: { ...(v[clave] || {}), [col.id]: r.data?.valor ?? null } }));
    } catch (e) {
      setValores((v) => ({ ...v, [clave]: { ...(v[clave] || {}), [col.id]: previo } }));
      setError(e?.response?.data?.message || 'No fue posible guardar el valor.');
    }
  };

  const crearColumna = async () => {
    setErrorColumna('');
    if (!nuevaColumna.titulo.trim()) { setErrorColumna('Escriba el título de la columna.'); return; }
    try {
      const r = editandoColumna
        ? await axios.patch(`${endPoints.formatos.proformaColumnas}/${editandoColumna.id}`, nuevaColumna)
        : await axios.post(endPoints.formatos.proformaColumnas, nuevaColumna);
      setColumnasExtra(r.data || []);
      setEditandoColumna(null);
      setModalColumna(false);
      setNuevaColumna({ titulo: '', tipo: 'texto' });
    } catch (e) {
      setErrorColumna(e?.response?.data?.message || 'No fue posible guardar la columna.');
    }
  };

  const abrirEditarColumna = (col) => {
    setErrorColumna('');
    setEditandoColumna(col);
    setNuevaColumna({ titulo: col.titulo, tipo: col.tipo });
    setModalColumna(true);
  };

  const eliminarColumna = async (col) => {
    if (!window.confirm(`¿Eliminar la columna «${col.titulo}» y todos sus valores?`)) return;
    try {
      await axios.delete(`${endPoints.formatos.proformaColumnas}/${col.id}`);
      setColumnasExtra((c) => c.filter((x) => x.id !== col.id));
    } catch (e) {
      setError(e?.response?.data?.message || 'No fue posible eliminar la columna.');
    }
  };

  // Adjunta el soporte de una linea: se sube a Drive y la casilla queda marcada.
  // modo: «agregar» otro soporte a la linea o «reemplazar» los que tiene.
  const subirSoporteLinea = async (f, col, file, modo = 'agregar', extra = []) => {
    if (!file) return;
    const k = `${f.clave}|${col.id}`;
    setSubiendo(k);
    try {
      const fd = new FormData();
      fd.append('archivo', file);
      fd.append('clave', f.clave);
      fd.append('semana', f.semana || semana);
      fd.append('embarque', f.embarque || '');
      fd.append('lugar', f.lugar || '');
      fd.append('booking', f.booking || '');
      fd.append('modo', modo);
      if (extra.length) fd.append('claves_extra', JSON.stringify(extra));
      const r = await axios.post(`${endPoints.formatos.proformaColumnas}/${col.id}/soporte`, fd);
      // Actualiza la linea y las otras lineas a las que tambien se asocio el archivo.
      const porLinea = r.data?.porLinea || { [f.clave]: r.data?.soportes || [] };
      setValores((v) => {
        const n = { ...v };
        Object.entries(porLinea).forEach(([k, lista]) => {
          n[k] = { ...(n[k] || {}), [col.id]: '1', soportes: { ...(n[k]?.soportes || {}), [col.id]: lista || [] } };
        });
        return n;
      });
    } catch (e) {
      setError(e?.response?.data?.message || 'No fue posible subir el soporte.');
    } finally {
      setSubiendo('');
    }
  };

  // Ajusta (o restaura, con '') los contenedores de una linea; se recarga para traer cajas, FOB y pesos recalculados.
  // En la vista por embarque el total se reparte entre sus lineas en proporcion a lo calculado de cada una.
  const guardarContenedores = async (f, valor) => {
    const url = `${endPoints.formatos.proformaColumnas.replace(/\/columnas$/, '')}/lineas/contenedores`;
    try {
      const lineas = (f.claves ? f.claves.map((k) => filas.find((x) => x.clave === k)) : [f]).filter(Boolean);
      if (valor === '' || lineas.length === 1) {
        for (const l of lineas) await axios.put(url, { clave: l.clave, contenedores: valor });
      } else {
        const conCalculo = lineas.filter((l) => Number(l.contenedores_original) > 0);
        const base = conCalculo.reduce((t, l) => t + Number(l.contenedores_original), 0);
        if (!base) throw new Error('El embarque no tiene contenedores calculados para repartir.');
        let resto = Math.round(Number(valor) * 100);
        for (const [i, l] of conCalculo.entries()) {
          const parte = i === conCalculo.length - 1 ? resto : Math.round((Number(valor) * 100 * Number(l.contenedores_original)) / base);
          resto -= parte;
          if (parte <= 0) throw new Error('El total es muy pequeño para repartirlo entre las líneas del embarque.');
          await axios.put(url, { clave: l.clave, contenedores: String(parte / 100) });
        }
      }
      await cargar();
    } catch (e) {
      setError(e?.response?.data?.message || e?.message || 'No fue posible guardar los contenedores.');
    }
  };

  // Guarda la SAE o el anuncio de una linea (embarque + lugar).
  const guardarLinea = async (f, campo, valor) => {
    try {
      const r = await axios.put(`${endPoints.formatos.proformaColumnas.replace(/\/columnas$/, '')}/lineas/${campo}`, { clave: f.clave, [campo]: valor });
      setFilas((fs) => fs.map((x) => (x.clave === f.clave ? { ...x, [campo]: r.data?.[campo] ?? valor, [`${campo}_embarque`]: false } : x)));
    } catch (e) {
      setError(e?.response?.data?.message || `No fue posible guardar ${campo === 'sae' ? 'la SAE' : 'el anuncio'}.`);
    }
  };

  // Antes de subir: si hay otras lineas de la misma semana que requieren este soporte, se pregunta
  // a cuales mas aplica el archivo (se sube una sola vez a Drive).
  const [subidaPendiente, setSubidaPendiente] = useState(null); // { f, col, file, modo, extra: [] }
  const candidatasSoporte = (f, col) => filas.filter((x) => x.clave !== f.clave && x.semana === f.semana && valores[x.clave]?.requeridos?.[col.id]);
  const elegirArchivoSoporte = (f, col, file, modo = 'agregar') => {
    if (!file) return;
    if (candidatasSoporte(f, col).length) setSubidaPendiente({ f, col, file, modo, extra: [] });
    else subirSoporteLinea(f, col, file, modo);
  };
  // Numeros de proforma de las otras lineas que tienen el mismo archivo (mismo id de Drive).
  const tambienEn = (f, col, archivo) => (archivo?.drive_id
    ? filas.filter((x) => x.clave !== f.clave && (valores[x.clave]?.soportes?.[col.id] || []).some((a) => a.drive_id === archivo.drive_id)).map((x) => x.numero)
    : []);

  // Soportes ya cargados en otras lineas de la misma semana (misma columna), sin repetir archivo.
  const soportesDeOtras = (f, col) => {
    const propios = new Set((valores[f.clave]?.soportes?.[col.id] || []).map((a) => a.drive_id));
    const vistos = new Set();
    const out = [];
    filas.filter((x) => x.clave !== f.clave && x.semana === f.semana).forEach((x) => {
      (valores[x.clave]?.soportes?.[col.id] || []).forEach((a) => {
        const k = a.drive_id || `id${a.id}`;
        if (propios.has(a.drive_id) || vistos.has(k)) return;
        vistos.add(k);
        out.push({ ...a, numeroOrigen: x.numero });
      });
    });
    return out;
  };
  const usarSoporteExistente = async (f, col, archivo) => {
    setSubiendo(`${f.clave}|${col.id}`);
    try {
      const r = await axios.post(`${endPoints.formatos.proformaColumnas}/${col.id}/soporte/vincular`, { clave: f.clave, soporte_id: archivo.id });
      setValores((v) => ({
        ...v,
        [f.clave]: { ...(v[f.clave] || {}), [col.id]: '1', soportes: { ...(v[f.clave]?.soportes || {}), [col.id]: r.data?.soportes || [] } },
      }));
    } catch (e) {
      setError(e?.response?.data?.message || 'No fue posible usar ese soporte.');
    } finally {
      setSubiendo('');
    }
  };

  // Quita un archivo de soporte de la linea (el archivo sigue en Drive).
  const quitarArchivoSoporte = async (f, col, archivo) => {
    if (!window.confirm(`¿Quitar el soporte «${archivo.nombre || col.titulo}» de esta línea? El archivo sigue en Drive.`)) return;
    try {
      const r = await axios.delete(`${endPoints.formatos.proformaColumnas}/${col.id}/soporte/${archivo.id}`);
      setValores((v) => ({
        ...v,
        [f.clave]: { ...(v[f.clave] || {}), [col.id]: r.data?.valor || null, soportes: { ...(v[f.clave]?.soportes || {}), [col.id]: r.data?.soportes || [] } },
      }));
    } catch (e) {
      setError(e?.response?.data?.message || 'No fue posible quitar el soporte.');
    }
  };

  // Columna «Soporte» de una columna Si/No con soporte: adjuntar / ver el archivo.
  const marcarRequerido = async (f, col, requerido) => {
    const previo = !!valores[f.clave]?.requeridos?.[col.id];
    const poner = (r) => setValores((v) => ({
      ...v, [f.clave]: { ...(v[f.clave] || {}), requeridos: { ...(v[f.clave]?.requeridos || {}), [col.id]: r } },
    }));
    poner(requerido);
    try {
      await axios.put(`${endPoints.formatos.proformaColumnas}/${col.id}/requerido`, { clave: f.clave, requerido });
    } catch (e) {
      poner(previo);
      setError(e?.response?.data?.message || 'No fue posible guardar.');
    }
  };

  const celdaSoporte = (f, col) => {
    const nArchivos = (valores[f.clave]?.soportes?.[col.id] || []).length;
    const marcado = valores[f.clave]?.[col.id] === '1';
    const requerido = !!valores[f.clave]?.requeridos?.[col.id];
    if (subiendo === `${f.clave}|${col.id}`) return <span className="spinner-border spinner-border-sm text-secondary" role="status" />;
    // Vista de edicion: casilla para marcar que lineas deben llevar soporte.
    if (modoEdicion) {
      return (
        <Form.Check className="d-inline-block m-0" checked={requerido} title="Esta línea debe llevar soporte"
          onChange={(e) => marcarRequerido(f, col, e.target.checked)} aria-label={`Requiere ${col.titulo}`} />
      );
    }
    // Vista normal: si la linea no requiere soporte no hay nada que hacer; el clip solo lo ve quien puede adjuntar.
    if (!requerido && !marcado) return null;
    if (!marcado && !puedeSoportes) return <span className="badge bg-warning-subtle text-warning-emphasis border fw-normal">Pendiente</span>;
    // Soporte cargado: solo el check; al hacer clic se abre la ventana con ver / reemplazar / quitar.
    if (marcado) {
      return (
        <button type="button" className="proforma-accion" title={`${nArchivos || 1} soporte(s) cargado(s)`} onClick={() => setSoporteAbierto({ f, col })}>
          <FaCheckCircle size={15} className="text-success" />
          {nArchivos > 1 && <span className="ms-1 small text-success fw-semibold">{nArchivos}</span>}
        </button>
      );
    }
    // Requiere soporte y aun no se carga: abre la ventana para subir uno nuevo o usar uno ya cargado.
    return (
      <button type="button" className="proforma-accion" title="Adjuntar soporte" onClick={() => setSoporteAbierto({ f, col })}>
        <FaPaperclip size={13} />
      </button>
    );
  };

  // Celda editable segun el tipo: bool = casilla, numero = decimal, texto = texto. Se guarda al salir del campo.
  // Vista por embarque: lo que se marca, escribe o sube aqui se aplica a todas sus lineas (Finca / Puerto).
  const lineaDe = (k) => filas.find((x) => x.clave === k);
  const celdaExtraEmbarque = (g, col) => {
    if (col.tipo === 'soporte') {
      const req = g.claves.filter((k) => valores[k]?.requeridos?.[col.id]);
      if (subiendo && g.claves.some((k) => subiendo === `${k}|${col.id}`)) return <span className="spinner-border spinner-border-sm text-secondary" role="status" />;
      if (modoEdicion) {
        return (
          <Form.Check className="d-inline-block m-0" checked={req.length === g.claves.length} title="Todas las líneas del embarque deben llevar soporte"
            onChange={(e) => g.claves.forEach((k) => marcarRequerido({ clave: k }, col, e.target.checked))} aria-label={`Requiere ${col.titulo}`} />
        );
      }
      if (!req.length) return null;
      const faltan = req.filter((k) => valores[k]?.[col.id] !== '1');
      if (!faltan.length) {
        return (
          <button type="button" className="proforma-accion" title="Soportes cargados en todas sus líneas" onClick={() => setSoporteAbierto({ f: lineaDe(req[0]), col })}>
            <FaCheckCircle size={15} className="text-success" />
          </button>
        );
      }
      if (!puedeSoportes) return <span className="badge bg-warning-subtle text-warning-emphasis border fw-normal">Pendiente {req.length - faltan.length}/{req.length}</span>;
      // Un solo archivo para las lineas que aun no lo tienen.
      return (
        // eslint-disable-next-line jsx-a11y/label-has-associated-control
        <label className="proforma-accion m-0" title={`Adjuntar soporte para ${faltan.length} línea(s) del embarque`}>
          <FaPaperclip size={13} />
          <input type="file" accept=".pdf,image/*" className="d-none" aria-label={`Adjuntar soporte ${col.titulo}`}
            onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) subirSoporteLinea(lineaDe(faltan[0]), col, file, 'agregar', faltan.slice(1)); }} />
        </label>
      );
    }
    const vals = [...new Set(g.claves.map((k) => valores[k]?.[col.id]).filter((x) => x != null && x !== ''))];
    if (col.tipo === 'bool') {
      return <Form.Check className="d-inline-block m-0" checked={vals.includes('1')} aria-label={col.titulo}
        onChange={(e) => g.claves.forEach((k) => guardarValor(k, col, e.target.checked))} />;
    }
    if (!modoEdicion) return vals.join(' / ');
    return (
      <input
        key={`${g.clave}-${col.id}-${vals.join('/')}`}
        type={col.tipo === 'numero' ? 'number' : 'text'}
        step={col.tipo === 'numero' ? 'any' : undefined}
        defaultValue={vals.length === 1 ? vals[0] : ''}
        placeholder={vals.length > 1 ? vals.join(' / ') : ''}
        aria-label={col.titulo}
        title="Se guarda en todas las líneas del embarque"
        className="celda-editable"
        style={{ minWidth: col.tipo === 'numero' ? '5rem' : '7rem' }}
        onBlur={(e) => { const nv = e.target.value.trim(); if (nv !== (vals.length === 1 ? vals[0] : '')) g.claves.forEach((k) => guardarValor(k, col, nv)); }}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      />
    );
  };

  const celdaExtra = (f, col) => {
    if (f.claves) return celdaExtraEmbarque(f, col);
    const v = valores[f.clave]?.[col.id] ?? null;
    if (col.tipo === 'soporte') return celdaSoporte(f, col);
    if (col.tipo === 'bool') {
      return <Form.Check className="d-inline-block m-0" checked={v === '1'} onChange={(e) => guardarValor(f.clave, col, e.target.checked)} aria-label={col.titulo} />;
    }
    // Fuera de la vista de edicion, texto y numero son solo lectura.
    if (!modoEdicion) return v ?? '';
    return (
      // Sin caja de input: se ve como el texto de la celda y se edita haciendo clic en ella.
      <input
        key={`${f.clave}-${col.id}-${v ?? ''}`}
        type={col.tipo === 'numero' ? 'number' : 'text'}
        step={col.tipo === 'numero' ? 'any' : undefined}
        defaultValue={v ?? ''}
        aria-label={col.titulo}
        title="Clic para editar"
        // En la vista de edicion se ve como input (caja), con el valor guardado; en la normal, como texto de la celda.
        className="celda-editable"
        style={{ minWidth: col.tipo === 'numero' ? '5rem' : '7rem' }}
        onBlur={(e) => { const nv = e.target.value.trim(); if (nv !== (v ?? '')) guardarValor(f.clave, col, nv); }}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      />
    );
  };

  const cargar = useCallback(async () => {
    if (!semana) return;
    setCargando(true);
    setError('');
    try {
      const res = await axios.get(endPoints.formatos.proforma(semana));
      setFilas(res.data?.filas || []);
      setSinPrecio(res.data?.sinPrecio || []);
      setProcesos(res.data?.procesos || []);
      setProcesosPuerto(res.data?.procesosPuerto || []);
      setFirmante(res.data?.firmante || null);
    } catch (e) {
      setError(e?.response?.data?.message || 'No fue posible cargar la proforma.');
      setFilas([]);
      setSinPrecio([]);
    } finally {
      setCargando(false);
    }
  }, [semana]);

  useEffect(() => { cargar(); }, [cargar]);

  // Filtros de la tabla (no cambian lo que se guarda): texto, lugar y estado de los soportes.
  const [filtroTexto, setFiltroTexto] = useState('');
  const [filtroLugar, setFiltroLugar] = useState('');
  const [filtroSoporte, setFiltroSoporte] = useState('');
  const [filtroSae, setFiltroSae] = useState('');
  const [filtroAnuncio, setFiltroAnuncio] = useState('');
  const colsSoporte = useMemo(() => columnasExtra.filter((c) => c.tipo === 'soporte'), [columnasExtra]);
  const visibles = useMemo(() => {
    const txt = filtroTexto.trim().toLowerCase();
    return filas.filter((f) => {
      if (filtroLugar && f.lugar !== filtroLugar) return false;
      if (filtroSae.trim() && !String(f.sae || '').toLowerCase().includes(filtroSae.trim().toLowerCase())) return false;
      if (filtroAnuncio.trim() && !String(f.anuncio || '').toLowerCase().includes(filtroAnuncio.trim().toLowerCase())) return false;
      if (txt && ![f.embarque, f.motonave, f.booking, f.viaje, f.sae, f.anuncio].some((x) => String(x || '').toLowerCase().includes(txt))) return false;
      if (filtroSoporte) {
        const req = colsSoporte.filter((c) => valores[f.clave]?.requeridos?.[c.id]);
        const faltan = req.filter((c) => valores[f.clave]?.[c.id] !== '1');
        if (filtroSoporte === 'pendientes' && !faltan.length) return false;
        if (filtroSoporte === 'completos' && (!req.length || faltan.length)) return false;
      }
      return true;
    });
  }, [filas, filtroTexto, filtroLugar, filtroSoporte, filtroSae, filtroAnuncio, colsSoporte, valores]);
  const lugares = useMemo(() => [...new Set(filas.map((f) => f.lugar).filter(Boolean))], [filas]);
  const hayFiltros = Boolean(filtroTexto || filtroLugar || filtroSoporte || filtroSae || filtroAnuncio);
  // Paginacion: 50 lineas por pagina (los totales, Copiar y Excel usan todas las lineas filtradas).
  const POR_PAGINA = 50;
  const [paginaActual, setPaginaActual] = useState(1);
  // Vista sin lugar de llenado: une las lineas Finca y Puerto de cada embarque (solo consulta).
  const [sinLugar, setSinLugar] = useState(false);
  // Datos guardados por llenado: algun embarque tiene SAE, anuncio, valores o soportes distintos entre sus lineas Finca y Puerto
  // (lo que se guarda en la vista por embarque queda igual en todas sus lineas). Esa semana se ve por llenado.
  const datosPorLlenado = useMemo(() => {
    const porEmb = new Map();
    filas.forEach((f) => {
      const id = String(f.clave).split('|')[0];
      porEmb.set(id, [...(porEmb.get(id) || []), f]);
    });
    // SAE y anuncio cuentan: si las lineas tienen distinto SAE o anuncio, se trabajaron por llenado.
    const firma = (f) => JSON.stringify([
      String(f.sae || '').trim(), String(f.anuncio || '').trim(),
      ...columnasExtra.map((c) => [valores[f.clave]?.[c.id] ?? null, Boolean(valores[f.clave]?.requeridos?.[c.id])]),
    ]);
    return [...porEmb.values()].some((lineas) => lineas.length > 1 && new Set(lineas.map(firma)).size > 1);
  }, [filas, valores, columnasExtra]);
  // Si una vista esta desactivada se fuerza la otra y se oculta el boton.
  const verPorLlenado = vistas.llenado !== false || datosPorLlenado;
  const verPorEmbarque = vistas.embarque !== false;
  useEffect(() => {
    if (!verPorLlenado) setSinLugar(true);
    else if (!verPorEmbarque || (vistas.llenado === false && datosPorLlenado)) setSinLugar(false);
  }, [verPorLlenado, verPorEmbarque, vistas.llenado, datosPorLlenado]);
  const filasTabla = useMemo(() => {
    if (!sinLugar) return visibles;
    const unir = (a, b) => [...new Set([a, b].flatMap((v) => String(v || '').split(',')).map((s) => s.trim()).filter(Boolean))].join(', ');
    const porEmb = new Map();
    visibles.forEach((f) => {
      const id = String(f.clave).split('|')[0];
      const g = porEmb.get(id);
      if (!g) { porEmb.set(id, { ...f, clave: id, claves: [f.clave], lugares: [f.lugar] }); return; }
      g.claves.push(f.clave);
      g.lugares.push(f.lugar);
      g.lugar = unir(g.lugar, f.lugar);
      SUMABLES.forEach((k) => { g[k] = Math.round((Number(g[k] || 0) + Number(f[k] || 0)) * 100) / 100; });
      // Valores calculados (antes del ajuste de contenedores) del embarque completo.
      ['contenedores_original', 'cajas_original', 'fob_original', 'neto_original', 'bruto_original'].forEach((k) => {
        g[k] = Math.round((Number(g[k] || 0) + Number(f[k] || 0)) * 100) / 100;
      });
      g.ajustado = Boolean(g.ajustado || f.ajustado);
      g.sae = unir(g.sae, f.sae);
      g.anuncio = unir(g.anuncio, f.anuncio);
    });
    // Un solo consecutivo por embarque: semana + N° del embarque en esta vista (contado dentro de su semana)
    // con F (Finca), P (Puerto) o FP (los dos).
    const sufijo = (lugares) => {
      const l = lugares.map((x) => String(x || '').toLowerCase());
      return `${l.some((x) => x.includes('finca')) ? 'F' : ''}${l.some((x) => x.includes('puerto')) ? 'P' : ''}`;
    };
    const porSemana = {};
    return [...porEmb.values()].map(({ lugares, ...g }, i) => {
      porSemana[g.semana] = (porSemana[g.semana] || 0) + 1;
      return { ...g, numero: `${g.semana}-${String(porSemana[g.semana]).padStart(2, '0')}${sufijo(lugares)}`, n: i + 1 };
    });
  }, [sinLugar, visibles]);
  const colsTabla = COLUMNAS;

  // Orden de las columnas personalizadas: se arrastra la fila a su nuevo lugar y se guarda al soltar.
  const [arrastrando, setArrastrando] = useState(null);
  const [sobre, setSobre] = useState(null);
  const moverColumna = async (desde, hasta) => {
    if (desde === null || hasta === null || desde === hasta) return;
    const lista = [...columnasExtra];
    const [movida] = lista.splice(desde, 1);
    lista.splice(hasta, 0, movida);
    const previa = columnasExtra;
    setColumnasExtra(lista);
    try {
      const r = await axios.put(`${endPoints.formatos.proformaColumnas}/orden`, { ids: lista.map((c) => c.id) });
      setColumnasExtra(r.data || lista);
    } catch (e) {
      setColumnasExtra(previa);
      setError(e?.response?.data?.message || 'No fue posible cambiar el orden de las columnas.');
    }
  };

  // Responsable de la gestion de cada embarque (la ven todos; la asigna quien configura).
  const [asignaciones, setAsignaciones] = useState({});
  const [usuariosGestion, setUsuariosGestion] = useState([]);
  const embarquesTabla = useMemo(() => [...new Set(filasTabla.map((f) => String(f.clave).split('|')[0]).filter(Boolean))], [filasTabla]);
  useEffect(() => {
    if (!embarquesTabla.length) { setAsignaciones({}); return; }
    axios.post(`${endPoints.formatos.proformaAsignaciones}/estado`, { embarques: embarquesTabla })
      .then((r) => setAsignaciones(r.data || {}))
      .catch(() => setAsignaciones({}));
  }, [embarquesTabla]);
  useEffect(() => {
    if (!puedeColumnas) return;
    axios.get(`${endPoints.formatos.proformaAsignaciones}/usuarios`).then((r) => setUsuariosGestion(r.data || [])).catch(() => setUsuariosGestion([]));
  }, [puedeColumnas]);
  const asignarGestion = async (idEmbarque, username) => {
    const previa = asignaciones[idEmbarque];
    try {
      const r = await axios.put(`${endPoints.formatos.proformaAsignaciones}/${idEmbarque}`, { username });
      setAsignaciones((a) => { const c = { ...a }; if (r.data) c[idEmbarque] = r.data; else delete c[idEmbarque]; return c; });
    } catch (e) {
      setAsignaciones((a) => ({ ...a, [idEmbarque]: previa }));
      setError(e?.response?.data?.message || 'No fue posible asignar el embarque.');
    }
  };
  const celdaGestion = (f) => {
    const id = String(f.clave).split('|')[0];
    const a = asignaciones[id];
    if (!puedeColumnas || !modoEdicion) return a ? <span title={`Asignado por ${a.asignado_por || '—'}`}>{a.nombre}</span> : null;
    return (
      <Form.Select size="sm" className="py-0" style={{ minWidth: '9rem', fontSize: '.75rem' }} value={a?.username || ''}
        onChange={(e) => asignarGestion(id, e.target.value)} aria-label={`Responsable del embarque ${f.embarque || ''}`}
        title={a ? `Asignado por ${a.asignado_por || '—'}` : 'Asignar la gestión de este embarque'}>
        <option value="">Sin asignar</option>
        {a && !usuariosGestion.some((u) => u.username === a.username) && <option value={a.username}>{a.nombre}</option>}
        {usuariosGestion.map((u) => <option key={u.username} value={u.username}>{u.nombre || u.username}</option>)}
      </Form.Select>
    );
  };

  // Proformas guardadas en Drive (por linea, o por embarque en la vista por embarque): { clave: { url, fecha, guardado_por } }.
  const [enDrive, setEnDrive] = useState({});
  const [guardandoDrive, setGuardandoDrive] = useState('');
  const clavesTabla = useMemo(() => filasTabla.map((f) => f.clave).filter(Boolean), [filasTabla]);
  useEffect(() => {
    if (!clavesTabla.length) { setEnDrive({}); return; }
    axios.post(`${endPoints.formatos.proformaDrive}/estado`, { claves: clavesTabla })
      .then((r) => setEnDrive(r.data || {}))
      .catch(() => setEnDrive({}));
  }, [clavesTabla]);
  // Genera el PDF de la proforma y lo guarda en Drive (si ya estaba, reemplaza el mismo archivo).
  const guardarEnDrive = async (f) => {
    setGuardandoDrive(f.clave);
    setError('');
    try {
      const fila = { ...f, firmante };
      const fd = new FormData();
      fd.append('archivo', crearProformaPdf(fila).output('blob'), `${nombreArchivoProforma(fila)}.pdf`);
      fd.append('clave', f.clave);
      fd.append('semana', f.semana || semana);
      fd.append('nombre', nombreArchivoProforma(fila));
      const r = await axios.post(endPoints.formatos.proformaDrive, fd);
      setEnDrive((d) => ({ ...d, [f.clave]: r.data }));
    } catch (e) {
      setError(e?.response?.data?.message || 'No fue posible guardar la proforma en Drive.');
    } finally {
      setGuardandoDrive('');
    }
  };
  const vistaLineas = true; // todas las columnas se ven en las dos vistas
  const totalPaginas = Math.max(1, Math.ceil(filasTabla.length / POR_PAGINA));
  useEffect(() => { setPaginaActual(1); }, [semana, filtroTexto, filtroLugar, filtroSoporte, filtroSae, filtroAnuncio, sinLugar]);
  const pagina = useMemo(() => filasTabla.slice((paginaActual - 1) * POR_PAGINA, paginaActual * POR_PAGINA), [filasTabla, paginaActual]);

  const totales = useMemo(() => SUMABLES.reduce((a, k) => ({ ...a, [k]: filasTabla.reduce((s, f) => s + Number(f[k] || 0), 0) }), {}), [filasTabla]);
  const celda = (f, c) => (c.num ? fmt(f[c.key], decimales(c.key, f[c.key])) : f[c.key]);

  const abrirConfig = () => {
    setSeleccionPuerto(procesosPuerto);
    setSeleccionFirmante(firmante?.username || '');
    setTextoFirmante(firmante ? etiquetaUsuario(firmante) : '');
    setErrorConfig('');
    setTabConfig('general');
    setModalConfig(true);
    setBorradorVistas(vistas);
    encontrarModulo('Proforma', { syncWeeks: false })
      .then((r) => {
        let d = {};
        try { d = JSON.parse(r?.[0]?.detalles || '{}') || {}; } catch { d = {}; }
        setCarpetaSoportes(d.carpetaSoportes || '');
        setVistas(d.vistas || {});
        setBorradorVistas(d.vistas || {});
      })
      .catch(() => setCarpetaSoportes(''));
    listarUsuariosConFirma().then(setUsuariosFirma).catch(() => setUsuariosFirma([]));
  };

  const guardarConfig = async () => {
    if (textoFirmante.trim() && !seleccionFirmante) {
      setErrorConfig('El firmante escrito no corresponde a ningún usuario. Elíjalo de las sugerencias o deje el campo vacío.');
      return;
    }
    setGuardandoConfig(true);
    setErrorConfig('');
    try {
      // encontrarModulo crea el modulo "Proforma" si no existe; se conservan sus otros detalles.
      const actual = await encontrarModulo('Proforma', { syncWeeks: false });
      let detalles = {};
      try {
        detalles = JSON.parse(actual?.[0]?.detalles || '{}') || {};
      } catch {
        detalles = {};
      }
      // Las vistas por semana solo las cambia quien puede editar; los demas conservan lo guardado.
      const nuevasVistas = puedeColumnas ? borradorVistas : (detalles.vistas || {});
      await actualizarModulo({ modulo: 'Proforma', detalles: JSON.stringify({ ...detalles, procesosPuerto: seleccionPuerto, firmante: seleccionFirmante || null, carpetaSoportes: carpetaSoportes.trim(), vistas: nuevasVistas }) });
      setVistas(nuevasVistas);
      setModalConfig(false);
      await cargar();
    } catch (e) {
      setErrorConfig(e?.response?.data?.message || 'No fue posible guardar la configuración.');
    } finally {
      setGuardandoConfig(false);
    }
  };

  const abrirPrecios = () => {
    setPrecios({});
    setErrorPrecios('');
    setModalPrecios(true);
  };

  // Guarda el precio FOB (precio de venta del combo) de las frutas que tengan un valor escrito.
  const guardarPrecios = async () => {
    const cambios = sinPrecio
      .map((c) => ({ c, v: Number(String(precios[c.consecutivo] ?? '').replace(',', '.')) }))
      .filter(({ v }) => Number.isFinite(v) && v > 0);
    if (!cambios.length) {
      setErrorPrecios('Escriba al menos un precio mayor a 0.');
      return;
    }
    setGuardandoPrecios(true);
    setErrorPrecios('');
    try {
      for (const { c, v } of cambios) {
        await actualizarCombos(c.consecutivo, { precio_de_venta: v });
      }
      setModalPrecios(false);
      await cargar();
    } catch (e) {
      setErrorPrecios(e?.response?.data?.message || 'No fue posible guardar los precios.');
    } finally {
      setGuardandoPrecios(false);
    }
  };

  const copiar = async () => {
    const lineas = [colsTabla.map((c) => c.label).join('\t'), ...filasTabla.map((f) => colsTabla.map((c) => celda(f, c)).join('\t'))];
    await navigator.clipboard.writeText(lineas.join('\n'));
    setCopiado(true);
    setTimeout(() => setCopiado(false), 1500);
  };

  const descargarExcel = async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(`Proforma ${semana}`);
    ws.addRow(colsTabla.map((c) => c.label)).font = { bold: true };
    filasTabla.forEach((f) => ws.addRow(colsTabla.map((c) => f[c.key])));
    const tot = ws.addRow(colsTabla.map((c, i) => (SUMABLES.includes(c.key) ? totales[c.key] : (i === 2 ? 'TOTAL' : ''))));
    tot.font = { bold: true };
    colsTabla.forEach((c, i) => {
      const col = ws.getColumn(i + 1);
      col.width = c.izq ? 30 : 14;
      if (c.num) col.numFmt = c.key === 'fob' ? '#,##0.00' : (c.key === 'contenedores' ? '#,##0.#' : '#,##0');
    });
    const buf = await wb.xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `Proforma_${semana === 'TODAS' ? 'todas' : semana}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="container-fluid py-3 px-4">
      {/* Mismo diseno del Listado de contenedores (titulo con linea, filtros con etiqueta y botones en tarjeta), compacto. */}
      <h2 className="mb-1">Gestión Documental</h2>
      <div className="line"></div>

      {/* Filtros */}
      <Row xs={1} sm={2} md={4} lg={6} className="g-2 mt-1">
        <Col>
          <Form.Label htmlFor="gd-semana" className="small mb-0">Semana</Form.Label>
          <Form.Select id="gd-semana" size="sm" value={semana} onChange={(e) => setSemana(e.target.value)}>
            <option value="TODAS">Todas</option>
            {semanas.map((s) => <option key={s.id || s.consecutivo} value={s.consecutivo}>{s.consecutivo}</option>)}
          </Form.Select>
        </Col>
        <Col>
          <Form.Label htmlFor="gd-buscar" className="small mb-0">Buscar</Form.Label>
          <Form.Control id="gd-buscar" size="sm" placeholder="Embarque, motonave, booking…" value={filtroTexto} onChange={(e) => setFiltroTexto(e.target.value)} />
        </Col>
        <Col>
          <Form.Label htmlFor="gd-lugar" className="small mb-0">Lugar</Form.Label>
          <Form.Select id="gd-lugar" size="sm" value={filtroLugar} onChange={(e) => setFiltroLugar(e.target.value)}>
            <option value="">Todos</option>
            {lugares.map((l) => <option key={l} value={l}>{l}</option>)}
          </Form.Select>
        </Col>
        <Col>
          <Form.Label htmlFor="gd-sae" className="small mb-0">SAE</Form.Label>
          <Form.Control id="gd-sae" size="sm" placeholder="Buscar SAE" value={filtroSae} onChange={(e) => setFiltroSae(e.target.value)} />
        </Col>
        <Col>
          <Form.Label htmlFor="gd-anuncio" className="small mb-0">Anuncio</Form.Label>
          <Form.Control id="gd-anuncio" size="sm" placeholder="Buscar anuncio" value={filtroAnuncio} onChange={(e) => setFiltroAnuncio(e.target.value)} />
        </Col>
        {colsSoporte.length > 0 && (
          <Col>
            <Form.Label htmlFor="gd-soportes" className="small mb-0">Soportes</Form.Label>
            <Form.Select id="gd-soportes" size="sm" value={filtroSoporte} onChange={(e) => setFiltroSoporte(e.target.value)}>
              <option value="">Todos</option>
              <option value="pendientes">Pendientes</option>
              <option value="completos">Completos</option>
            </Form.Select>
          </Col>
        )}
      </Row>

      {/* Botones */}
      <div className="card bg-light border mt-2 mb-2">
        <div className="card-body py-2 px-2 d-flex flex-wrap align-items-center gap-2">
          {puedeColumnas && (
            <Button size="sm" variant={modoEdicion ? 'primary' : 'outline-primary'} style={{ width: '6.5rem' }} onClick={() => setModoEdicion((m) => !m)}
              title={modoEdicion ? 'Salir de la vista de edición' : 'Vista de edición: columnas y líneas que requieren soporte'}>
              <FaPencilAlt className="me-1" />{modoEdicion ? 'Terminar' : 'Editar'}
            </Button>
          )}
          {verPorLlenado && verPorEmbarque ? (
            <Button size="sm" variant={sinLugar ? 'secondary' : 'outline-secondary'} style={{ width: '9.5rem' }} className="text-nowrap" onClick={() => setSinLugar((v) => !v)}
              title={sinLugar ? 'Ver la tabla por línea (Finca / Puerto)' : 'Ver la tabla por embarque, sin separar el lugar de llenado'}>
              {sinLugar ? 'Ver por llenado' : 'Ver por embarque'}
            </Button>
          ) : (
            <span className="small text-muted text-nowrap" title={verPorEmbarque ? 'La vista por llenado está desactivada en la configuración' : 'La vista por embarque está desactivada en la configuración'}>{verPorEmbarque ? 'Vista por embarque' : 'Vista por llenado'}</span>
          )}
          {puedeColumnas && modoEdicion && (
            <Button size="sm" variant="outline-primary" style={{ width: '6.5rem' }} onClick={() => { setTabConfig('columnas'); setModalConfig(true); }} title="Agregar o configurar columnas personalizadas">
              <FaColumns className="me-1" />Columnas
            </Button>
          )}
          <Button variant="link" className="border-0 text-secondary p-0 shadow-none lh-1" onClick={abrirConfig} title="Configuración de la proforma (Finca/Puerto, firmante y carpeta de soportes)">
            <FaCog size={20} />
          </Button>
          {hayFiltros && (
            <>
              <Button size="sm" variant="link" className="p-0 text-decoration-none" onClick={() => { setFiltroTexto(''); setFiltroLugar(''); setFiltroSoporte(''); setFiltroSae(''); setFiltroAnuncio(''); }}>Limpiar filtros</Button>
              <span className="small text-muted">{visibles.length} de {filas.length} líneas</span>
            </>
          )}
          <span className="ms-auto" />
          {cargando && <span className="spinner-border spinner-border-sm text-secondary" role="status" />}
          {sinPrecio.length > 0 && (
            <Button size="sm" variant="warning" onClick={abrirPrecios} title="Hay frutas de esta semana sin precio FOB">
              <FaExclamationTriangle className="me-1" />{sinPrecio.length} sin precio FOB
            </Button>
          )}
          <Button size="sm" variant="outline-secondary" style={{ width: '6.5rem' }} onClick={copiar} disabled={!visibles.length}>
            <FaCopy className="me-1" />{copiado ? 'Copiado' : 'Copiar'}
          </Button>
          <Button size="sm" variant="success" style={{ width: '6.5rem' }} onClick={descargarExcel} disabled={!visibles.length}>
            <FaFileExcel className="me-1" />Excel
          </Button>
        </div>
      </div>
      {error && <div className="alert alert-danger py-2 small">{error}</div>}
      {modoEdicion && (
        <div className="alert alert-primary py-1 px-2 small mb-2">
          Vista de edición: en las columnas de soporte marque las líneas que deben llevar soporte. Solo en esas se podrá adjuntar el archivo.
        </div>
      )}

      <style>{'.celda-editable{width:100%;border:0;outline:0;background:transparent;text-align:center;font-size:inherit;color:inherit;padding:0;cursor:text}.celda-editable:hover{background:rgba(13,110,253,.06)}.celda-editable:focus{background:#fff8d6;box-shadow:inset 0 -1px 0 #0d6efd}.celda-editable::-webkit-inner-spin-button,.celda-editable::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}.celda-editable[type=number]{-moz-appearance:textfield}'}</style>
      <style>{'.proforma-accion{background:none;border:0;padding:0;line-height:1;color:#9aa0a6;cursor:pointer}.proforma-accion:hover{color:#343a40}'}</style>
      {/* Mismo diseno de la tabla del Listado de contenedores */}
      <div className="table-responsive">
        <table className="table table-striped table-bordered table-sm mt-2 text-center align-middle">
          <thead className="align-middle">
            <tr>
              {colsTabla.map((c) => (
                <th key={c.key} className="text-custom-small text-center">{c.label}</th>
              ))}
              {vistaLineas && columnasExtra.map((col) => (
                <th key={`x${col.id}`} className="text-custom-small text-center text-nowrap">
                  {col.titulo}
                </th>
              ))}
              {vistaLineas && !modoEdicion && <th className="text-custom-small text-center">Proforma</th>}
              <th className="text-custom-small text-center">Responsable</th>
            </tr>
          </thead>
          <tbody className="align-middle">
            {!cargando && filas.length === 0 && (
              <tr><td colSpan={colsTabla.length + 1 + (vistaLineas ? columnasExtra.length + (modoEdicion ? 0 : 1) : 0)} className="text-custom-small text-center text-muted py-4">{semana === 'TODAS' ? 'No hay embarques con cajas.' : `No hay embarques con cajas en la semana ${semana}.`}</td></tr>
            )}
            {!cargando && filas.length > 0 && visibles.length === 0 && (
              <tr><td colSpan={colsTabla.length + 1 + (vistaLineas ? columnasExtra.length + (modoEdicion ? 0 : 1) : 0)} className="text-custom-small text-center text-muted py-4">Ninguna línea coincide con los filtros.</td></tr>
            )}
            {pagina.map((f) => (
              <tr key={`${f.booking}-${f.n}`}>
                {colsTabla.map((c) => (
                  <td key={c.key} className="text-custom-small text-center text-nowrap">
                    {['sae', 'anuncio'].includes(c.key) && modoEdicion && vistaLineas ? (
                      // SAE y anuncio van por linea: se editan en la vista de edicion (uno o varios, separados por coma).
                      <input
                        key={`${f.clave}-${c.key}-${f[c.key]}`}
                        defaultValue={f[c.key]}
                        aria-label={c.label}
                        placeholder="Uno o varios, separados por coma"
                        title="Si la línea tiene varios, sepárelos con coma"
                        className="celda-editable"
                        style={{ minWidth: '12rem' }}
                        onBlur={(e) => { const nv = e.target.value.trim(); if (nv !== (f[c.key] || '')) (f.claves ? f.claves.map(lineaDe) : [f]).forEach((l) => l && guardarLinea(l, c.key, nv)); }}
                        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                      />
                    ) : c.key === 'contenedores' && (modoEdicion || f.ajustado) ? (
                      // Contenedores para la proforma: se pueden ajustar (cajas, FOB y pesos se recalculan en proporcion).
                      <div className="d-flex align-items-center justify-content-center gap-1">
                        {modoEdicion ? (
                          <input
                            key={`${f.clave}-cont-${f.contenedores}`}
                            type="number" step="any" min="0"
                            defaultValue={f.contenedores}
                            aria-label="Contenedores"
                            title={`Calculado: ${fmt(f.contenedores_original, 2)} contenedores, ${fmt(f.cajas_original, 0)} cajas${f.claves?.length > 1 ? '. El total se reparte entre Finca y Puerto en proporción a lo calculado' : ''}`}
                            className={`celda-editable ${f.ajustado ? 'text-primary fw-semibold' : ''}`}
                            style={{ width: '5.5rem' }}
                            onBlur={(e) => { const nv = e.target.value.trim(); if (nv !== '' && Number(nv) !== Number(f.contenedores)) guardarContenedores(f, nv); }}
                            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                          />
                        ) : (
                          <span className="text-primary fw-semibold" title={`Ajustado. Calculado: ${fmt(f.contenedores_original, 2)} contenedores, ${fmt(f.cajas_original, 0)} cajas`}>{celda(f, c)}</span>
                        )}
                        {f.ajustado && puedeColumnas && (
                          <button type="button" className="proforma-accion" title={`Restaurar al valor calculado (${fmt(f.contenedores_original, 2)})`} onClick={() => guardarContenedores(f, '')}>
                            <FaUndo size={11} />
                          </button>
                        )}
                      </div>
                    ) : f.ajustado && ['cajas', 'fob', 'neto', 'bruto'].includes(c.key) ? (
                      // Recalculado por el ajuste de contenedores: en azul, con el valor calculado al pasar el mouse.
                      <span className="text-primary fw-semibold" title={`Ajustado por contenedores. Calculado: ${fmt(f[`${c.key}_original`], decimales(c.key, f[`${c.key}_original`]))}`}>
                        {celda(f, c)}
                      </span>
                    ) : (['sae', 'anuncio'].includes(c.key) && vistaLineas && f[`${c.key}_embarque`]
                      ? <span className="text-muted" title="Valor anterior del embarque (la línea no tiene uno propio)">{f[c.key]}</span>
                      : celda(f, c))}
                  </td>
                ))}
                {vistaLineas && columnasExtra.map((col) => (
                  <td key={`x${col.id}`} className="text-custom-small text-center">{celdaExtra(f, col)}</td>
                ))}
                {vistaLineas && !modoEdicion && (
                <td className="text-custom-small text-center">
                  <div className="d-flex justify-content-center gap-3">
                    <button type="button" className="proforma-accion" title={`Ver factura proforma ${f.numero}`} onClick={() => verProformaPdf({ ...f, firmante })}>
                      <IoEyeSharp size={16} />
                    </button>
                    <button type="button" className="proforma-accion" title={`Descargar factura proforma ${f.numero}`} onClick={() => descargarProformaPdf({ ...f, firmante })}>
                      <FiDownload size={15} />
                    </button>
                    <button type="button" className="proforma-accion text-success" title={`Descargar factura proforma ${f.numero} en Excel`}
                      onClick={() => descargarProformaExcel({ ...f, firmante }).catch(() => setError('No fue posible generar el Excel.'))}>
                      <FaFileExcel size={14} />
                    </button>
                    {guardandoDrive === f.clave ? (
                      <span className="spinner-border spinner-border-sm text-secondary" role="status" />
                    ) : enDrive[f.clave] ? (
                      <>
                        <a className="proforma-accion text-success" href={enDrive[f.clave].url} target="_blank" rel="noopener noreferrer"
                          title={`Guardada en Drive${enDrive[f.clave].guardado_por ? ` por ${enDrive[f.clave].guardado_por}` : ''}${enDrive[f.clave].fecha ? ` el ${String(enDrive[f.clave].fecha).slice(0, 10)}` : ''}. Abrir`}>
                          <FaGoogleDrive size={14} />
                        </a>
                        {puedeSoportes && (
                          <button type="button" className="proforma-accion" title="Actualizar en Drive con la versión actual"
                            onClick={() => window.confirm('¿Reemplazar la proforma guardada en Drive con la versión actual?') && guardarEnDrive(f)}>
                            <FaSyncAlt size={12} />
                          </button>
                        )}
                      </>
                    ) : puedeSoportes && (
                      <button type="button" className="proforma-accion" title={`Guardar factura proforma ${f.numero} en Drive`} onClick={() => guardarEnDrive(f)}>
                        <FaGoogleDrive size={14} />
                      </button>
                    )}
                  </div>
                </td>
                )}
                <td className="text-custom-small text-center">{celdaGestion(f)}</td>
              </tr>
            ))}
          </tbody>
          {filasTabla.length > 0 && (
            <tfoot>
              <tr>
                {colsTabla.map((c, i) => (
                  <th key={c.key} className="text-custom-small text-center text-nowrap">
                    {SUMABLES.includes(c.key) ? fmt(totales[c.key], decimales(c.key, totales[c.key])) : (i === 2 ? 'TOTAL' : '')}
                  </th>
                ))}
                {vistaLineas && columnasExtra.map((col) => <th key={`x${col.id}`} />)}
                {vistaLineas && !modoEdicion && <th />}
                <th />
              </tr>
            </tfoot>
          )}
        </table>
        {totalPaginas > 1 && (
          <div className="d-flex justify-content-between align-items-center mb-3">
            <span className="text-muted">
              {(paginaActual - 1) * POR_PAGINA + 1}–{Math.min(paginaActual * POR_PAGINA, filasTabla.length)} de {filasTabla.length} {sinLugar ? 'embarques' : 'líneas'}
            </span>
            <div className="btn-group">
              <Button variant="outline-secondary" style={{ minWidth: '2.75rem' }} disabled={paginaActual === 1} onClick={() => setPaginaActual(1)}>«</Button>
              <Button variant="outline-secondary" style={{ minWidth: '2.75rem' }} disabled={paginaActual === 1} onClick={() => setPaginaActual((p) => p - 1)}>‹</Button>
              <Button variant="outline-secondary" style={{ minWidth: '2.75rem' }} disabled>{paginaActual} / {totalPaginas}</Button>
              <Button variant="outline-secondary" style={{ minWidth: '2.75rem' }} disabled={paginaActual === totalPaginas} onClick={() => setPaginaActual((p) => p + 1)}>›</Button>
              <Button variant="outline-secondary" style={{ minWidth: '2.75rem' }} disabled={paginaActual === totalPaginas} onClick={() => setPaginaActual(totalPaginas)}>»</Button>
            </div>
          </div>
        )}
      </div>
      {subidaPendiente && (() => {
        const { f, col, file, modo, extra } = subidaPendiente;
        const otras = candidatasSoporte(f, col);
        const alternar = (k) => setSubidaPendiente((s) => ({ ...s, extra: s.extra.includes(k) ? s.extra.filter((x) => x !== k) : [...s.extra, k] }));
        const cerrar = () => setSubidaPendiente(null);
        return (
          <Modal show onHide={cerrar} centered size="lg">
            <Modal.Header closeButton>
              <Modal.Title className="h6 mb-0">¿Este soporte también aplica a otras líneas?</Modal.Title>
            </Modal.Header>
            <Modal.Body className="small pt-2">
              <div className="border rounded px-2 py-2 mb-2 bg-light text-truncate" title={file.name}>
                <FaPaperclip className="me-1" />{file.name} <span className="text-muted">· {col.titulo} · {f.numero}</span>
              </div>
              <div className="text-muted mb-2">Marca las otras líneas de {f.semana} que llevan este mismo documento. El archivo se sube una sola vez.</div>
              <div className="border rounded" style={{ maxHeight: '45vh', overflowY: 'auto' }}>
                {otras.map((x) => {
                  const ya = valores[x.clave]?.[col.id] === '1';
                  return (
                    <label key={x.clave} className="d-flex align-items-center gap-2 px-2 py-1 border-bottom m-0" style={{ cursor: 'pointer' }}>
                      <input type="checkbox" className="form-check-input m-0" checked={extra.includes(x.clave)} onChange={() => alternar(x.clave)} />
                      <span className="fw-semibold">{x.numero}</span>
                      <span className="text-truncate flex-grow-1">{[x.embarque, x.lugar, x.booking].filter(Boolean).join(' · ')}</span>
                      {ya && <FaCheckCircle className="text-success flex-shrink-0" title="Ya tiene soporte (se agrega este también)" />}
                    </label>
                  );
                })}
              </div>
            </Modal.Body>
            <Modal.Footer className="py-2">
              <Button size="sm" variant="outline-secondary" onClick={cerrar}>Cancelar</Button>
              <Button size="sm" variant="primary" onClick={() => { cerrar(); subirSoporteLinea(f, col, file, modo, extra); }}>
                Subir{extra.length ? ` a ${extra.length + 1} líneas` : ''}
              </Button>
            </Modal.Footer>
          </Modal>
        );
      })()}
      {soporteAbierto && (() => {
        const { f, col } = soporteAbierto;
        const archivos = valores[f.clave]?.soportes?.[col.id] || [];
        const cerrar = () => setSoporteAbierto(null);
        return (
          <Modal show onHide={cerrar} centered size="lg">
            <Modal.Header closeButton>
              <Modal.Title className="h6 mb-0">Soporte: {col.titulo}</Modal.Title>
            </Modal.Header>
            <Modal.Body className="small pt-2">
              {/* Datos de la linea */}
              <div className="row g-1 mb-3">
                {[['Proforma', f.numero], ['Lugar', f.lugar], ['Embarque', f.embarque], ['Booking', f.booking]].map(([k, val]) => (
                  <div key={k} className="col-6">
                    <div className="text-muted" style={{ fontSize: '.7rem' }}>{k}</div>
                    <div className="fw-semibold text-truncate" title={val}>{val || '—'}</div>
                  </div>
                ))}
              </div>
              {/* Archivos */}
              {archivos.length ? (
                <div className="d-grid gap-2 mb-3">
                  {archivos.map((a, idx) => (
                    <div key={a.id} className="d-flex align-items-center gap-2 border rounded px-2 py-2 bg-light" style={{ minWidth: 0 }}>
                      {/\.pdf$/i.test(a.nombre || '')
                        ? <FaFilePdf size={20} className="text-danger flex-shrink-0" />
                        : <FaFileImage size={20} className="text-primary flex-shrink-0" />}
                      <div className="flex-grow-1" style={{ minWidth: 0 }}>
                        {/* Nombre corto: el nombre completo (semana - embarque - ...) se ve al pasar el mouse. */}
                        <div className="text-truncate fw-semibold" title={a.nombre}>{`${col.titulo} ${archivos.length > 1 ? idx + 1 : ''}`.trim()}{(a.nombre || '').match(/\.[a-z0-9]+$/i)?.[0] || ''}</div>
                        <div className="text-muted" style={{ fontSize: '.7rem' }}>
                          {[a.subido_por, a.fecha ? String(a.fecha).slice(0, 10) : ''].filter(Boolean).join(' · ')}
                        </div>
                        {tambienEn(f, col, a).length > 0 && (
                          <div className="text-primary" style={{ fontSize: '.7rem' }}>También en: {tambienEn(f, col, a).join(', ')}</div>
                        )}
                      </div>
                      {a.url && (
                        <a href={a.url} target="_blank" rel="noreferrer" className="proforma-accion" title="Ver soporte"><IoEyeSharp size={15} /></a>
                      )}
                      {puedeSoportes && (
                        <button type="button" className="proforma-accion text-danger" title="Quitar este soporte" onClick={() => quitarArchivoSoporte(f, col, a)}>
                          <FaTrashAlt size={12} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="border rounded px-2 py-2 mb-3 text-muted">Sin soporte.</div>
              )}
              {/* Acciones */}
              {puedeSoportes && (
                <div className="d-flex gap-2">
                  {/* eslint-disable-next-line jsx-a11y/label-has-associated-control */}
                  <label className={`btn btn-sm btn-primary flex-fill m-0 ${subiendo ? 'disabled' : ''}`}>
                    <FaPlus className="me-1" />{subiendo ? 'Subiendo…' : (archivos.length ? 'Agregar otro' : 'Subir archivo')}
                    <input type="file" accept=".pdf,image/*" className="d-none" aria-label="Agregar otro soporte"
                      onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; elegirArchivoSoporte(f, col, file, 'agregar'); }} />
                  </label>
                  {archivos.length > 0 && (
                    /* eslint-disable-next-line jsx-a11y/label-has-associated-control */
                    <label className={`btn btn-sm btn-outline-secondary flex-fill m-0 ${subiendo ? 'disabled' : ''}`}
                      title="Sube un archivo y quita los soportes actuales de la línea (siguen en Drive)">
                      <FaPaperclip className="me-1" />Reemplazar
                      <input type="file" accept=".pdf,image/*" className="d-none" aria-label="Reemplazar soportes"
                        onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file && window.confirm('¿Reemplazar los soportes actuales por este archivo?')) elegirArchivoSoporte(f, col, file, 'reemplazar'); }} />
                    </label>
                  )}
                </div>
              )}
              {/* Usar un soporte ya cargado en otra linea (mismo archivo, sin subirlo de nuevo) */}
              {puedeSoportes && soportesDeOtras(f, col).length > 0 && (
                <div className="mt-3">
                  <div className="text-muted mb-1" style={{ fontSize: '.75rem' }}>O usa uno ya cargado en otra línea de {f.semana}:</div>
                  <div className="border rounded" style={{ maxHeight: '30vh', overflowY: 'auto' }}>
                    {soportesDeOtras(f, col).map((a) => (
                      <div key={a.drive_id || a.id} className="d-flex align-items-center gap-2 px-2 py-1 border-bottom">
                        {/\.pdf$/i.test(a.nombre || '') ? <FaFilePdf className="text-danger flex-shrink-0" /> : <FaFileImage className="text-primary flex-shrink-0" />}
                        <span className="fw-semibold flex-shrink-0">{a.numeroOrigen}</span>
                        <span className="text-truncate flex-grow-1 text-muted" title={a.nombre}>{a.nombre}</span>
                        {a.url && <a href={a.url} target="_blank" rel="noreferrer" className="proforma-accion" title="Ver"><IoEyeSharp size={14} /></a>}
                        <Button size="sm" variant="outline-primary" className="py-0" disabled={Boolean(subiendo)} onClick={() => usarSoporteExistente(f, col, a)}>Usar</Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Modal.Body>
          </Modal>
        );
      })()}
      <Modal show={modalColumna} onHide={() => setModalColumna(false)} centered size="sm">
        <Modal.Header closeButton>
          <Modal.Title className="h6 mb-0">{editandoColumna ? 'Editar columna' : 'Agregar columna'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {errorColumna && <div className="alert alert-danger py-1 px-2 small">{errorColumna}</div>}
          <Form.Group className="mb-2">
            <Form.Label className="small text-muted mb-0">Título</Form.Label>
            <Form.Control size="sm" maxLength={60} value={nuevaColumna.titulo}
              onChange={(e) => setNuevaColumna((c) => ({ ...c, titulo: e.target.value }))}
              onKeyDown={(e) => { if (e.key === 'Enter') crearColumna(); }} />
          </Form.Group>
          <Form.Group>
            <Form.Label className="small text-muted mb-0">Tipo de dato</Form.Label>
            {editandoColumna && <div className="form-text mt-0 mb-1">Solo se puede cambiar si la columna aún no tiene valores.</div>}
            <Form.Select size="sm" value={nuevaColumna.tipo} onChange={(e) => setNuevaColumna((c) => ({ ...c, tipo: e.target.value }))}>
              <option value="bool">Sí / No (casilla)</option>
              <option value="soporte">Soporte (archivo adjunto en Drive)</option>
              <option value="texto">Texto</option>
              <option value="numero">Número (decimal)</option>
            </Form.Select>
          </Form.Group>
          {nuevaColumna.tipo === 'soporte' && (
            <div className="form-text">Cada línea adjunta un archivo (PDF o imagen) que se guarda en Drive.</div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button size="sm" variant="secondary" onClick={() => setModalColumna(false)}>Cancelar</Button>
          <Button size="sm" variant="primary" onClick={crearColumna}>{editandoColumna ? 'Guardar' : 'Agregar'}</Button>
        </Modal.Footer>
      </Modal>
      <Modal show={modalConfig} onHide={() => !guardandoConfig && setModalConfig(false)} centered size={tabConfig === 'columnas' ? 'lg' : undefined}>
        <Modal.Header closeButton>
          <Modal.Title className="h6 mb-0">{tabConfig === 'columnas' ? 'Columnas personalizadas' : 'Configuración de la proforma'}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {tabConfig === 'general' && (
            <>
          <p className="small text-muted mb-2">
            Elija a qué lugar corresponde cada proceso de empaque de la Programación de Corte. Cada embarque de la Proforma se separa en una línea de Finca y otra de Puerto.
          </p>
          <table className="table table-sm table-bordered align-middle mb-0">
            <thead>
              <tr>
                <th className="text-custom-small">Proceso de empaque</th>
                <th className="text-custom-small text-center">Finca</th>
                <th className="text-custom-small text-center">Puerto</th>
              </tr>
            </thead>
            <tbody>
              {procesos.length === 0 && (
                <tr><td colSpan={3} className="text-custom-small text-muted text-center">No hay procesos de empaque en la Programación de Corte.</td></tr>
              )}
              {procesos.map((p) => {
                const esPuerto = seleccionPuerto.includes(p);
                const poner = (puerto) => setSeleccionPuerto((s) => (puerto ? [...new Set([...s, p])] : s.filter((x) => x !== p)));
                return (
                  <tr key={p}>
                    <td className="text-custom-small">{p}</td>
                    <td className="text-center">
                      <Form.Check type="radio" name={`lugar-${p}`} checked={!esPuerto} onChange={() => poner(false)} aria-label={`${p} es Finca`} />
                    </td>
                    <td className="text-center">
                      <Form.Check type="radio" name={`lugar-${p}`} checked={esPuerto} onChange={() => poner(true)} aria-label={`${p} es Puerto`} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="mt-3">
            <Form.Label className="small fw-semibold mb-1">Firmante de la factura proforma</Form.Label>
            <Form.Control
              size="sm"
              list="proforma-firmantes"
              placeholder="Escriba para buscar un usuario… (vacío = sin firmante)"
              value={textoFirmante}
              onChange={(e) => {
                const v = e.target.value;
                setTextoFirmante(v);
                // Si el texto coincide con una sugerencia se toma ese usuario; si no, queda sin firmante.
                const u = usuariosFirma.find((x) => etiquetaUsuario(x) === v);
                setSeleccionFirmante(u ? u.username : '');
              }}
            />
            <datalist id="proforma-firmantes">
              {usuariosFirma.map((u) => <option key={u.username} value={etiquetaUsuario(u)}>{Number(u.tiene_firma) ? 'Con firma' : 'Sin firma'}</option>)}
            </datalist>
            {textoFirmante && !seleccionFirmante && (
              <div className="small text-danger mt-1">Elija un usuario de la lista de sugerencias.</div>
            )}
            <div className="form-text">Su nombre, cargo y cédula salen en el PDF. La firma sale si el usuario la cargó en «Mi perfil»; si no, el espacio queda en blanco.</div>
          </div>
          <div className="mt-3">
            <Form.Label className="small fw-semibold mb-1">Carpeta de Drive para los soportes</Form.Label>
            <Form.Control size="sm" value={carpetaSoportes} onChange={(e) => setCarpetaSoportes(e.target.value)} placeholder="Enlace o ID de la carpeta de Google Drive" />
            <div className="form-text">Aquí se guardan los soportes de las columnas «con soporte», en una subcarpeta por semana y columna. Debe estar en una unidad compartida con acceso para la cuenta de servicio.</div>
          </div>
          {puedeColumnas && (() => {
            const llenado = borradorVistas.llenado !== false;
            const embarque = borradorVistas.embarque !== false;
            const poner = (k, v) => setBorradorVistas((b) => ({ llenado: b.llenado !== false, embarque: b.embarque !== false, [k]: v }));
            return (
              <div className="mt-3">
                <Form.Label className="small fw-semibold mb-1">Vistas de la tabla</Form.Label>
                <div className="d-flex align-items-center gap-3">
                  <Form.Check type="switch" id="vista-llenado" label="Por llenado" className="small mb-0" checked={llenado} disabled={llenado && !embarque} onChange={(e) => poner('llenado', e.target.checked)} />
                  <Form.Check type="switch" id="vista-embarque" label="Por embarque" className="small mb-0" checked={embarque} disabled={embarque && !llenado} onChange={(e) => poner('embarque', e.target.checked)} />
                </div>
                <div className="form-text">Aplica a todas las semanas. Con una sola vista activa no aparece el botón para cambiar. Las semanas con datos o soportes guardados por llenado se siguen viendo por llenado.</div>
              </div>
            );
          })()}
          {errorConfig && <div className="text-danger small mt-2">{errorConfig}</div>}
            </>
          )}
            {puedeColumnas && tabConfig === 'columnas' && (
              <>
                <div className="d-flex align-items-center mb-2">
                  <div className="small text-muted me-auto">Columnas que se agregan a la tabla. Arrastre una fila para cambiar el orden; los cambios se guardan al momento.</div>
                  <Button size="sm" variant="outline-primary" onClick={() => { setErrorColumna(''); setEditandoColumna(null); setNuevaColumna({ titulo: '', tipo: 'texto' }); setModalColumna(true); }}>
                    <FaPlus className="me-1" />Agregar columna
                  </Button>
                </div>
                <table className="table table-sm table-bordered align-middle mb-0">
                  <thead>
                    <tr>
                      <th className="text-custom-small">Título</th>
                      <th className="text-custom-small text-center">Tipo</th>
                      <th className="text-custom-small text-center" style={{ width: '5rem' }}>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {columnasExtra.length === 0 && (
                      <tr><td colSpan={3} className="text-custom-small text-muted text-center">No hay columnas personalizadas.</td></tr>
                    )}
                    {columnasExtra.map((col, idx) => (
                      <tr key={col.id} draggable
                        onDragStart={(e) => { setArrastrando(idx); e.dataTransfer.effectAllowed = 'move'; }}
                        onDragOver={(e) => { e.preventDefault(); setSobre(idx); }}
                        onDrop={(e) => { e.preventDefault(); moverColumna(arrastrando, idx); setArrastrando(null); setSobre(null); }}
                        onDragEnd={() => { setArrastrando(null); setSobre(null); }}
                        style={{ cursor: 'grab', opacity: arrastrando === idx ? 0.4 : 1, boxShadow: sobre === idx && arrastrando !== idx ? 'inset 0 2px 0 #0d6efd' : undefined }}>
                        <td className="text-custom-small"><FaGripVertical size={11} className="text-muted me-2" aria-hidden="true" />{col.titulo}</td>
                        <td className="text-custom-small text-center">{{ bool: 'Sí / No', soporte: 'Soporte (archivo)', texto: 'Texto', numero: 'Número' }[col.tipo] || col.tipo}</td>
                        <td className="text-custom-small text-center">
                          <div className="d-flex justify-content-center gap-3">
                            <button type="button" className="proforma-accion" title={`Editar columna ${col.titulo}`} onClick={() => abrirEditarColumna(col)}>
                              <FaPencilAlt size={12} />
                            </button>
                            <button type="button" className="proforma-accion" title={`Eliminar columna ${col.titulo}`} onClick={() => eliminarColumna(col)}>
                              <FaTimes size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
        </Modal.Body>
        <Modal.Footer className="py-2">
          {tabConfig === 'general' ? (
            <>
              <Button size="sm" variant="outline-secondary" onClick={() => setModalConfig(false)} disabled={guardandoConfig}>Cancelar</Button>
              <Button size="sm" variant="primary" onClick={guardarConfig} disabled={guardandoConfig}>
                {guardandoConfig ? 'Guardando…' : 'Guardar'}
              </Button>
            </>
          ) : (
            <Button size="sm" variant="outline-secondary" onClick={() => setModalConfig(false)}>Cerrar</Button>
          )}
        </Modal.Footer>
      </Modal>
      <Modal show={modalPrecios} onHide={() => !guardandoPrecios && setModalPrecios(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title className="h6 mb-0">Frutas sin precio FOB · {semana}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p className="small text-muted mb-2">
            Estas frutas tienen cajas en la Programación de Corte de la semana y no tienen precio FOB. El precio se guarda en el combo (Maestros → Combos) y aplica a todas las semanas.
          </p>
          <table className="table table-sm table-bordered align-middle mb-0">
            <thead>
              <tr>
                <th className="text-custom-small">Fruta</th>
                <th className="text-custom-small text-center">Cajas</th>
                <th className="text-custom-small text-center" style={{ width: '9rem' }}>Precio FOB (US$/caja)</th>
              </tr>
            </thead>
            <tbody>
              {sinPrecio.map((c) => (
                <tr key={c.consecutivo}>
                  <td className="text-custom-small">{c.nombre} <span className="text-muted">({c.consecutivo})</span></td>
                  <td className="text-custom-small text-center">{fmt(c.cajas)}</td>
                  <td>
                    <Form.Control
                      size="sm"
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0,00"
                      value={precios[c.consecutivo] ?? ''}
                      onChange={(e) => setPrecios((p) => ({ ...p, [c.consecutivo]: e.target.value }))}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {errorPrecios && <div className="text-danger small mt-2">{errorPrecios}</div>}
        </Modal.Body>
        <Modal.Footer className="py-2">
          <Button size="sm" variant="outline-secondary" onClick={() => setModalPrecios(false)} disabled={guardandoPrecios}>Cancelar</Button>
          <Button size="sm" variant="primary" onClick={guardarPrecios} disabled={guardandoPrecios}>
            {guardandoPrecios ? 'Guardando…' : 'Guardar precios'}
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}
