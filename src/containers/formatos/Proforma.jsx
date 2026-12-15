import React, { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import ExcelJS from 'exceljs';
import { Button, Form, Modal } from 'react-bootstrap';
import { FaCog, FaCopy, FaExclamationTriangle, FaFileExcel } from 'react-icons/fa';
import { actualizarModulo, encontrarModulo } from '@services/api/configuracion';
import { listarUsuariosConFirma } from '@services/api/firmas';
import { actualizarCombos } from '@services/api/combos';
import { FiDownload } from 'react-icons/fi';
import { IoEyeSharp } from 'react-icons/io5';
import { descargarProformaPdf, verProformaPdf } from '@utils/proformaPdf';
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
  const [textoFirmante, setTextoFirmante] = useState('');
  const [guardandoConfig, setGuardandoConfig] = useState(false);
  const [errorConfig, setErrorConfig] = useState('');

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

  const totales = useMemo(() => SUMABLES.reduce((a, k) => ({ ...a, [k]: filas.reduce((s, f) => s + Number(f[k] || 0), 0) }), {}), [filas]);
  const celda = (f, c) => (c.num ? fmt(f[c.key], decimales(c.key, f[c.key])) : f[c.key]);

  const abrirConfig = () => {
    setSeleccionPuerto(procesosPuerto);
    setSeleccionFirmante(firmante?.username || '');
    setTextoFirmante(firmante ? etiquetaUsuario(firmante) : '');
    setErrorConfig('');
    setModalConfig(true);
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
      await actualizarModulo({ modulo: 'Proforma', detalles: JSON.stringify({ ...detalles, procesosPuerto: seleccionPuerto, firmante: seleccionFirmante || null }) });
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
    const lineas = [COLUMNAS.map((c) => c.label).join('\t'), ...filas.map((f) => COLUMNAS.map((c) => celda(f, c)).join('\t'))];
    await navigator.clipboard.writeText(lineas.join('\n'));
    setCopiado(true);
    setTimeout(() => setCopiado(false), 1500);
  };

  const descargarExcel = async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(`Proforma ${semana}`);
    ws.addRow(COLUMNAS.map((c) => c.label)).font = { bold: true };
    filas.forEach((f) => ws.addRow(COLUMNAS.map((c) => f[c.key])));
    const tot = ws.addRow(COLUMNAS.map((c, i) => (SUMABLES.includes(c.key) ? totales[c.key] : (i === 2 ? 'TOTAL' : ''))));
    tot.font = { bold: true };
    COLUMNAS.forEach((c, i) => {
      const col = ws.getColumn(i + 1);
      col.width = c.izq ? 30 : 14;
      if (c.num) col.numFmt = c.key === 'fob' ? '#,##0.00' : (c.key === 'contenedores' ? '#,##0.#' : '#,##0');
    });
    const buf = await wb.xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `Proforma_${semana}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="container-fluid py-3 px-4">
      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
        <div className="me-auto">
          <h4 className="mb-0 fw-bold">Proforma</h4>
          <div className="small text-muted">Embarques de la semana: cajas de la Programación de Corte, valor FOB, pesos y contenedores</div>
        </div>
        {cargando && <span className="spinner-border spinner-border-sm text-secondary" role="status" />}
        <Form.Select size="sm" style={{ width: '9rem' }} value={semana} onChange={(e) => setSemana(e.target.value)}>
          {semanas.map((s) => <option key={s.id || s.consecutivo} value={s.consecutivo}>{s.consecutivo}</option>)}
        </Form.Select>
        {sinPrecio.length > 0 && (
          <Button size="sm" variant="warning" onClick={abrirPrecios} title="Hay frutas de esta semana sin precio FOB">
            <FaExclamationTriangle className="me-1" />{sinPrecio.length} sin precio FOB
          </Button>
        )}
        <Button size="sm" variant="outline-secondary" style={{ width: '6.5rem' }} onClick={copiar} disabled={!filas.length}>
          <FaCopy className="me-1" />{copiado ? 'Copiado' : 'Copiar'}
        </Button>
        <Button size="sm" variant="success" style={{ width: '6.5rem' }} onClick={descargarExcel} disabled={!filas.length}>
          <FaFileExcel className="me-1" />Excel
        </Button>
        <Button variant="link" className="border-0 text-secondary p-0 ms-1 shadow-none lh-1" onClick={abrirConfig} title="Configuración de la proforma (Finca/Puerto y firmante)">
          <FaCog size={20} />
        </Button>
      </div>
      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      <style>{'.proforma-accion{background:none;border:0;padding:0;line-height:1;color:#9aa0a6;cursor:pointer}.proforma-accion:hover{color:#343a40}'}</style>
      {/* Mismo diseno de la tabla del Listado de contenedores */}
      <div className="table-responsive">
        <table className="table table-striped table-bordered table-sm mt-2 text-center align-middle">
          <thead className="align-middle">
            <tr>
              {COLUMNAS.map((c) => (
                <th key={c.key} className="text-custom-small text-center">{c.label}</th>
              ))}
              <th className="text-custom-small text-center">PDF</th>
            </tr>
          </thead>
          <tbody className="align-middle">
            {!cargando && filas.length === 0 && (
              <tr><td colSpan={COLUMNAS.length + 1} className="text-custom-small text-center text-muted py-4">No hay embarques con cajas en la semana {semana}.</td></tr>
            )}
            {filas.map((f) => (
              <tr key={`${f.booking}-${f.n}`}>
                {COLUMNAS.map((c) => (
                  <td key={c.key} className="text-custom-small text-center text-nowrap">{celda(f, c)}</td>
                ))}
                <td className="text-custom-small text-center">
                  <div className="d-flex justify-content-center gap-3">
                    <button type="button" className="proforma-accion" title={`Ver factura proforma ${f.numero}`} onClick={() => verProformaPdf({ ...f, firmante })}>
                      <IoEyeSharp size={16} />
                    </button>
                    <button type="button" className="proforma-accion" title={`Descargar factura proforma ${f.numero}`} onClick={() => descargarProformaPdf({ ...f, firmante })}>
                      <FiDownload size={15} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
          {filas.length > 0 && (
            <tfoot>
              <tr>
                {COLUMNAS.map((c, i) => (
                  <th key={c.key} className="text-custom-small text-center text-nowrap">
                    {SUMABLES.includes(c.key) ? fmt(totales[c.key], decimales(c.key, totales[c.key])) : (i === 2 ? 'TOTAL' : '')}
                  </th>
                ))}
                <th />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <Modal show={modalConfig} onHide={() => !guardandoConfig && setModalConfig(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title className="h6 mb-0">Configuración de la proforma</Modal.Title>
        </Modal.Header>
        <Modal.Body>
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
          {errorConfig && <div className="text-danger small mt-2">{errorConfig}</div>}
        </Modal.Body>
        <Modal.Footer className="py-2">
          <Button size="sm" variant="outline-secondary" onClick={() => setModalConfig(false)} disabled={guardandoConfig}>Cancelar</Button>
          <Button size="sm" variant="primary" onClick={guardarConfig} disabled={guardandoConfig}>
            {guardandoConfig ? 'Guardando…' : 'Guardar'}
          </Button>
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
