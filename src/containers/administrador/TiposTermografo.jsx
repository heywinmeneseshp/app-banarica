import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Form, InputGroup } from 'react-bootstrap';
import Alertas from '@components/shared/Alertas';
import useAlert from '@hooks/useAlert';
import { FaPen, FaPlus, FaTimes, FaToggleOff, FaToggleOn } from 'react-icons/fa';
import {
  articulosTermografo,
  asignarTipoSeriales,
  guardarArticulosTermografo,
  disponiblesTermografo,
  guardarTipoTermografo,
  guardarUsuariosAlertaTermografo,
  listarTiposTermografo,
  usuariosAlertaTermografo,
} from '@services/api/termografos';
import { usuariosAlertaVuce } from '@services/api/programaciones';

const etiquetaUsuario = (u) => `${`${u.nombre || ''} ${u.apellido || ''}`.trim() || u.username} (${u.email || u.username})`;

// Configuracion de termografos: tipos (USB, Radio Frecuencia, ...), tipo de cada serial y usuarios que reciben
// la alerta cuando una fruta lleva un termografo de un tipo que el cliente no usa. Pantalla de Maestros.
export default function TiposTermografo() {
  const { alert, setAlert, toogleAlert } = useAlert();
  const show = true;
  const [tipos, setTipos] = useState([]);
  const [sinTipo, setSinTipo] = useState(0);
  const [nuevo, setNuevo] = useState('');
  const [tipoId, setTipoId] = useState('');
  // Termografos disponibles para marcar y asignarles tipo.
  const [disponibles, setDisponibles] = useState([]);
  const [marcados, setMarcados] = useState(() => new Set());
  const [buscar, setBuscar] = useState('');
  const [verTipo, setVerTipo] = useState('sin');
  const [resultado, setResultado] = useState(null);
  const [usuarios, setUsuarios] = useState([]);
  const [alerta, setAlerta] = useState([]);
  const [filtro, setFiltro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  // Articulos que son termografos y productos con serial para elegirlos.
  const [articulos, setArticulos] = useState([]);
  const [productosSerial, setProductosSerial] = useState([]);

  // La tabla de seriales llena el alto libre de la ventana sin empujar el footer: su alto es lo que queda
  // entre su borde superior y lo que hay debajo de ella (botones, alerta por correo y footer).
  const tablaRef = useRef(null);
  const paginaRef = useRef(null);
  const [altoTabla, setAltoTabla] = useState(240);
  const ajustarAlto = useCallback(() => {
    const el = tablaRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const raiz = paginaRef.current?.getBoundingClientRect();
    const footer = document.querySelector('footer')?.offsetHeight || 0;
    // Debajo de la tabla: el resto de la pagina, el margen inferior del contenido (20px) y el footer.
    const debajo = (raiz ? raiz.bottom - rect.bottom : 0) + 20 + footer;
    setAltoTabla(Math.max(240, Math.floor(window.innerHeight - (rect.top + window.scrollY) - debajo)));
  }, []);

  const avisar = (mensaje, color = 'success') => setAlert?.({ active: true, mensaje, color, autoClose: true });
  const cargar = async () => {
    const [r, d, a] = await Promise.all([listarTiposTermografo(), disponiblesTermografo(), articulosTermografo()]);
    setArticulos(a?.articulos || []);
    setProductosSerial(a?.productos || []);
    setTipos(r.tipos || []);
    setSinTipo(r.sinTipo || 0);
    setDisponibles(Array.isArray(d) ? d : []);
  };

  useEffect(() => {
    window.addEventListener('resize', ajustarAlto);
    return () => window.removeEventListener('resize', ajustarAlto);
  }, [ajustarAlto]);
  useEffect(() => { ajustarAlto(); }, [ajustarAlto, tipos.length, alerta.length, resultado]);

  useEffect(() => {
    if (!show) return;
    setResultado(null);
    cargar().catch((e) => avisar(e.message, 'danger'));
    usuariosAlertaTermografo().then((l) => setAlerta(l || [])).catch(() => {});
    if (!usuarios.length) usuariosAlertaVuce().then((l) => setUsuarios(Array.isArray(l) ? l : [])).catch(() => {});
  }, [show]); // eslint-disable-line react-hooks/exhaustive-deps

  const correr = async (fn) => {
    setOcupado(true);
    try { await fn(); } catch (e) { avisar(e.message, 'danger'); } finally { setOcupado(false); }
  };

  const agregarTipo = () => correr(async () => {
    await guardarTipoTermografo({ nombre: nuevo });
    setNuevo('');
    await cargar();
  });

  const renombrar = (t) => {
    const nombre = window.prompt('Nombre del tipo', t.nombre);
    if (nombre === null || !nombre.trim() || nombre.trim() === t.nombre) return;
    correr(async () => { await guardarTipoTermografo({ id: t.id, nombre, activo: t.activo }); await cargar(); });
  };

  const alternarActivo = (t) => correr(async () => { await guardarTipoTermografo({ id: t.id, nombre: t.nombre, activo: !t.activo }); await cargar(); });

  const asignar = () => correr(async () => {
    const r = await asignarTipoSeriales([...marcados], Number(tipoId));
    setResultado(r);
    setMarcados(new Set());
    await cargar();
  });

  const alternarArticulo = (c) => setArticulos((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : [...prev, c]));
  const guardarArticulos = () => correr(async () => {
    setArticulos(await guardarArticulosTermografo(articulos));
    avisar('Artículos de termógrafo guardados');
    await cargar();
  });

  const guardarAlerta = () => correr(async () => {
    setAlerta(await guardarUsuariosAlertaTermografo(alerta));
    avisar('Usuarios de la alerta guardados');
  });

  const activos = tipos.filter((t) => t.activo);

  // Lista filtrada: por tipo (sin tipo, todos o uno) y por texto (uno o varios seriales pegados).
  const terminos = buscar.split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
  const visibles = disponibles.filter((d) => {
    if (verTipo === 'sin' && d.tipoId) return false;
    if (verTipo !== 'sin' && verTipo !== 'todos' && String(d.tipoId) !== verTipo) return false;
    if (!terminos.length) return true;
    const texto = [d.serial, d.bag_pack, d.s_pack, d.m_pack, d.l_pack].filter(Boolean).join(' ').toLowerCase();
    return terminos.some((t) => texto.includes(t));
  });
  const todosVisibles = visibles.length > 0 && visibles.every((d) => marcados.has(d.serial));
  const alternarSerial = (serial) => setMarcados((prev) => {
    const n = new Set(prev);
    if (n.has(serial)) n.delete(serial); else n.add(serial);
    return n;
  });
  const alternarVisibles = () => setMarcados((prev) => {
    const n = new Set(prev);
    visibles.forEach((d) => (todosVisibles ? n.delete(d.serial) : n.add(d.serial)));
    return n;
  });

  const totalClasificados = tipos.reduce((a, t) => a + Number(t.seriales || 0), 0);
  const fmt = (n) => Number(n || 0).toLocaleString('es-CO');

  return (
    <div ref={paginaRef} className="py-1">
      <Alertas alert={alert} handleClose={toogleAlert} />
      <div className="d-flex align-items-end justify-content-between mb-3">
        <div>
          <h5 className="mb-0">Tipos de termógrafos</h5>
          <div className="small text-muted">Tipo de cada serial y tipos que usa cada cliente en sus frutas.</div>
        </div>
        <div className="d-flex gap-2 small">
          <span className="border rounded px-2 py-1 bg-white">Clasificados <b>{fmt(totalClasificados)}</b></span>
          <span className={`border rounded px-2 py-1 bg-white ${sinTipo ? 'border-warning text-warning-emphasis' : ''}`}>Sin tipo <b>{fmt(sinTipo)}</b></span>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-lg-3 d-flex flex-column gap-3">
          <div className="card">
            <div className="card-header bg-white fw-semibold small py-2">Tipos</div>
            <ul className="list-group list-group-flush small">
              {tipos.map((t) => (
                <li key={t.id} className="list-group-item d-flex align-items-center gap-2 py-2">
                  <span className="text-muted font-monospace" style={{ minWidth: '2.5rem' }} title="ID del tipo">#{t.id}</span>
                  <span className={`flex-grow-1 ${t.activo ? '' : 'text-muted text-decoration-line-through'}`}>{t.nombre}</span>
                  <Button size="sm" variant="link" className="p-0 text-secondary" title="Renombrar" aria-label={`Renombrar ${t.nombre}`} onClick={() => renombrar(t)} disabled={ocupado}><FaPen size={12} /></Button>
                  <Button size="sm" variant="link" className={`p-0 ${t.activo ? 'text-success' : 'text-secondary'}`} title={t.activo ? 'Desactivar' : 'Activar'} aria-label={t.activo ? `Desactivar ${t.nombre}` : `Activar ${t.nombre}`} onClick={() => alternarActivo(t)} disabled={ocupado}>
                    {t.activo ? <FaToggleOn size={18} /> : <FaToggleOff size={18} />}
                  </Button>
                </li>
              ))}
              {!tipos.length && <li className="list-group-item text-muted py-2">No hay tipos. Agrega por ejemplo «USB» o «Radio Frecuencia».</li>}
            </ul>
            <div className="card-footer bg-white">
              <InputGroup size="sm">
                <Form.Control placeholder="Nuevo tipo" value={nuevo} onChange={(e) => setNuevo(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && nuevo.trim()) agregarTipo(); }} />
                <Button variant="primary" onClick={agregarTipo} disabled={ocupado || !nuevo.trim()}><FaPlus size={11} className="me-1" />Agregar</Button>
              </InputGroup>
            </div>
          </div>

          {/* Se estira hasta igualar el alto de la tarjeta de la derecha; la lista hace scroll por dentro. */}
          <div className="card flex-grow-1">
            <div className="card-header bg-white fw-semibold small py-2">Artículos de termógrafo</div>
            <div className="card-body small py-2 d-flex flex-column" style={{ minHeight: 0 }}>
              <div className="text-muted mb-2">Artículos con serial que son termógrafos: sus seriales llevan tipo, la recepción lo pide y la alerta los revisa.</div>
              <div style={{ flex: '1 1 0', minHeight: 120, overflowY: 'auto' }}>
                {productosSerial.map((p) => (
                  <Form.Check key={p.consecutivo} type="checkbox" id={`articulo-termografo-${p.consecutivo}`}
                    label={<span className="d-inline-flex"><span className="font-monospace text-muted" style={{ width: '4.5rem', flexShrink: 0 }}>{p.consecutivo}</span><span>{p.name}</span></span>}
                    checked={articulos.includes(p.consecutivo)} onChange={() => alternarArticulo(p.consecutivo)} />
                ))}
              </div>
            </div>
            <div className="card-footer bg-white d-flex justify-content-end">
              <Button size="sm" variant="primary" onClick={guardarArticulos} disabled={ocupado || !articulos.length}>Guardar</Button>
            </div>
          </div>
        </div>

        <div className="col-lg-9">
          <div className="card h-100">
            <div className="card-header bg-white fw-semibold small py-2">Asignar tipo a seriales</div>
            <div className="card-body small d-flex flex-column">
              <div className="d-flex gap-2 mb-2">
                <Form.Control size="sm" placeholder="Buscar serial o pack (puedes pegar varios)" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
                <Form.Select size="sm" style={{ maxWidth: 170 }} value={verTipo} onChange={(e) => setVerTipo(e.target.value)} aria-label="Filtrar por tipo">
                  <option value="sin">Sin tipo</option>
                  <option value="todos">Todos</option>
                  {tipos.map((t) => <option key={t.id} value={String(t.id)}>{t.nombre}</option>)}
                </Form.Select>
              </div>
              <div ref={tablaRef} className="border rounded" style={{ height: altoTabla, overflowY: 'auto' }}>
                <table className="table table-sm table-hover mb-0 align-middle">
                  <thead className="table-light" style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                    <tr>
                      <th style={{ width: 32 }}>
                        <Form.Check type="checkbox" aria-label="Marcar todos los de la lista" checked={todosVisibles} onChange={alternarVisibles} disabled={!visibles.length} />
                      </th>
                      {articulos.length > 1 && <th>Artículo</th>}
                      <th>Serial</th>
                      <th>Bag pack</th>
                      <th>S pack</th>
                      <th>M pack</th>
                      <th>L pack</th>
                      <th>Almacén</th>
                      <th>Tipo actual</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibles.map((d) => (
                      <tr key={d.id} role="button" onClick={() => alternarSerial(d.serial)} className={marcados.has(d.serial) ? 'table-primary' : ''}>
                        <td onClick={(e) => e.stopPropagation()}>
                          <Form.Check type="checkbox" aria-label={`Marcar ${d.serial}`} checked={marcados.has(d.serial)} onChange={() => alternarSerial(d.serial)} />
                        </td>
                        {articulos.length > 1 && <td>{d.articulo}</td>}
                        <td className="font-monospace">{d.serial}</td>
                        {['bag_pack', 's_pack', 'm_pack', 'l_pack'].map((k) => <td key={k} className={d[k] ? '' : 'text-muted'}>{d[k] || '—'}</td>)}
                        <td>{d.almacen || '—'}</td>
                        <td className={d.tipo ? '' : 'text-muted'}>{d.tipo || 'Sin tipo'}</td>
                      </tr>
                    ))}
                    {!visibles.length && <tr><td colSpan={9} className="text-muted text-center py-3">No hay termógrafos disponibles con este filtro.</td></tr>}
                  </tbody>
                </table>
              </div>
              <div className="d-flex align-items-center gap-2 mt-2">
                <span className="text-muted me-auto">
                  {fmt(marcados.size)} marcado(s) · {fmt(visibles.length)} en la lista de {fmt(disponibles.length)} disponibles
                  {marcados.size > 0 && <Button size="sm" variant="link" className="p-0 ms-2 align-baseline" onClick={() => setMarcados(new Set())}>Limpiar</Button>}
                </span>
                <Form.Select size="sm" style={{ maxWidth: 180 }} value={tipoId} onChange={(e) => setTipoId(e.target.value)} aria-label="Tipo a asignar">
                  <option value="">Tipo…</option>
                  {activos.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
                </Form.Select>
                <Button size="sm" variant="primary" onClick={asignar} disabled={ocupado || !tipoId || !marcados.size}>Asignar</Button>
              </div>
              {resultado && (
                <div className={`mt-2 ${resultado.noEncontrados?.length ? 'text-warning-emphasis' : 'text-success'}`}>
                  {fmt(resultado.asignados)} serial(es) asignados.
                  {resultado.noEncontrados?.length ? ` No se encontraron: ${resultado.noEncontrados.join(', ')}.` : ''}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="col-12">
          <div className="card">
            <div className="card-header bg-white small py-2 d-flex align-items-center">
              <span className="fw-semibold me-2">Alerta por correo</span>
              <span className="text-muted">Al sincronizar el Programador con el Listado, si una fruta lleva un termógrafo de un tipo que su cliente no usa.</span>
            </div>
            <div className="card-body small">
              <div className="d-flex gap-2 mb-2">
                <Form.Control size="sm" list="termografo-usuarios" placeholder="Buscar usuario para agregar…" value={filtro} style={{ maxWidth: 360 }}
                  onChange={(e) => {
                    const v = e.target.value;
                    const u = usuarios.find((x) => etiquetaUsuario(x) === v);
                    if (u) {
                      if (!alerta.includes(u.username)) setAlerta((a) => [...a, u.username]);
                      setFiltro('');
                    } else setFiltro(v);
                  }} />
                <datalist id="termografo-usuarios">
                  {usuarios.filter((u) => !alerta.includes(u.username)).map((u) => <option key={u.username} value={etiquetaUsuario(u)} />)}
                </datalist>
                <Button size="sm" variant="primary" className="ms-auto" onClick={guardarAlerta} disabled={ocupado}>Guardar</Button>
              </div>
              <div className="d-flex flex-wrap gap-1">
                {alerta.map((un) => {
                  const u = usuarios.find((x) => x.username === un);
                  return (
                    <span key={un} className="badge rounded-pill bg-primary d-inline-flex align-items-center gap-1 fw-normal" style={{ fontSize: '.8rem' }} title={u?.email}>
                      {u ? (`${u.nombre || ''} ${u.apellido || ''}`.trim() || un) : un}
                      <FaTimes role="button" aria-label={`Quitar ${un}`} onClick={() => setAlerta((a) => a.filter((x) => x !== un))} />
                    </span>
                  );
                })}
                {!alerta.length && <span className="text-muted">Ningún usuario configurado.</span>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
