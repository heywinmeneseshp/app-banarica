import React, { Fragment, useMemo, useState } from 'react';
import { FaChevronDown, FaChevronRight, FaSearch } from 'react-icons/fa';

// Matriz de permisos del usuario (mismo estilo que Corbana): una tabla plegable por seccion del menu,
// con una casilla de "Acceso" por pantalla y, debajo, los botones especiales de esa pantalla.
// Trabaja sobre los mismos datos que ya se guardan: menu (secciones), submenu (etiquetas de pantalla)
// y botones. La seccion del menu se marca sola cuando alguna de sus pantallas tiene acceso.

const NOMBRES_SECCION = {
  maestros: 'Maestros',
  seguridad: 'Seguridad',
  transporte: 'Transporte',
  costos: 'Costos',
  almacen: 'Almacén',
  informes: 'Informes',
  formatos: 'Formatos',
};

// Prefijo del boton -> [seccion, pantalla] donde se muestra.
const BOTON_PANTALLA = [
  ['inspeccion_vacio_', 'seguridad', 'Insp Vacio'],
  ['inspeccionados_', 'seguridad', 'Inspeccionados'],
  ['dashboard_', 'seguridad', 'Dashboard'],
  ['disponibles_', 'seguridad', 'Disponibles'],
  ['recepcion_puerto_', 'transporte', 'Recepcion Puerto'],
  ['recepcion_', 'seguridad', 'Recepcion'],
  ['contenedores_llenados_', 'transporte', 'Recepcion Puerto'],
  ['contenedores_', 'seguridad', 'Contenedores'],
  ['programador_', 'transporte', 'Programador'],
  ['proforma_', 'formatos', 'Gestion Documental'],
];

const etiquetaBoton = (b, prefijo) => {
  const t = String(b).slice(prefijo ? prefijo.length : 0).replace(/_/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

const normalizar = (t) => String(t || '').toLocaleLowerCase('es').normalize('NFD').replace(/[̀-ͯ]/g, '');

function Casilla({ marcado, cambio, onChange, titulo }) {
  return (
    <span className="d-inline-flex rounded-2 px-1" style={cambio ? { backgroundColor: '#fef3c7' } : undefined} title={titulo}>
      <input type="checkbox" className="form-check-input m-0" checked={marcado} onChange={(e) => onChange(e.target.checked)} />
    </span>
  );
}

export default function PermisosMatriz({ menuCompleto, botones, menu, submenu, botonesSel, original, onChange }) {
  const [busqueda, setBusqueda] = useState('');
  const sub = useMemo(() => new Set(submenu), [submenu]);
  const bot = useMemo(() => new Set(botonesSel), [botonesSel]);
  const orig = useMemo(() => ({
    sub: new Set(original?.submenu || []),
    bot: new Set(original?.botones || []),
  }), [original]);

  // Secciones con sus pantallas y los botones de cada pantalla.
  const secciones = useMemo(() => {
    const usados = new Set();
    const lista = Object.entries(menuCompleto).map(([id, items]) => ({
      id,
      nombre: NOMBRES_SECCION[id] || id,
      pantallas: items.map(([, label]) => {
        const regla = BOTON_PANTALLA.find(([, s, p]) => s === id && p === label);
        const especiales = regla ? botones.filter((b) => b.startsWith(regla[0]) && !BOTON_PANTALLA.some(([pre]) => pre !== regla[0] && pre.startsWith(regla[0]) && b.startsWith(pre))) : [];
        especiales.forEach((b) => usados.add(b));
        return { label, especiales: especiales.map((b) => ({ codigo: b, etiqueta: etiquetaBoton(b, regla[0]) })) };
      }),
    }));
    const sueltos = botones.filter((b) => !usados.has(b));
    if (sueltos.length) {
      lista.push({ id: '_otros', nombre: 'Otros botones', soloBotones: true, pantallas: [{ label: 'Botones', especiales: sueltos.map((b) => ({ codigo: b, etiqueta: etiquetaBoton(b) })) }] });
    }
    return lista;
  }, [menuCompleto, botones]);

  // Etiquetas de pantalla que se repiten en varias secciones (comparten el mismo permiso).
  const compartidas = useMemo(() => {
    const m = new Map();
    Object.entries(menuCompleto).forEach(([id, items]) => items.forEach(([, l]) => m.set(l, [...(m.get(l) || []), NOMBRES_SECCION[id] || id])));
    return m;
  }, [menuCompleto]);

  const [abiertas, setAbiertas] = useState(() => new Set(Object.keys(menuCompleto).filter((k) => (menu || []).includes(k))));

  const aplicar = (nSub, nBot) => {
    const nuevoMenu = Object.entries(menuCompleto)
      .filter(([, items]) => items.some(([, l]) => nSub.has(l)))
      .map(([k]) => k);
    // Conserva secciones del menu que no estan en el catalogo (por si existen).
    const extra = (menu || []).filter((k) => !menuCompleto[k]);
    onChange({ menu: [...nuevoMenu, ...extra], submenu: [...nSub], botones: [...nBot] });
  };

  const cambiarAcceso = (p, on) => {
    const nSub = new Set(sub);
    const nBot = new Set(bot);
    if (on) nSub.add(p.label);
    else {
      nSub.delete(p.label);
      p.especiales.forEach((e) => nBot.delete(e.codigo));
    }
    aplicar(nSub, nBot);
  };

  const cambiarBoton = (s, p, e, on) => {
    const nSub = new Set(sub);
    const nBot = new Set(bot);
    if (on) {
      nBot.add(e.codigo);
      if (!s.soloBotones) nSub.add(p.label);
    } else nBot.delete(e.codigo);
    aplicar(nSub, nBot);
  };

  const marcarSeccion = (s, on) => {
    const nSub = new Set(sub);
    const nBot = new Set(bot);
    s.pantallas.forEach((p) => {
      if (!s.soloBotones) (on ? nSub.add(p.label) : nSub.delete(p.label));
      p.especiales.forEach((e) => (on ? nBot.add(e.codigo) : nBot.delete(e.codigo)));
    });
    aplicar(nSub, nBot);
  };

  const tieneAcceso = (s, p) => (s.soloBotones ? p.especiales.some((e) => bot.has(e.codigo)) : sub.has(p.label));

  const q = normalizar(busqueda.trim());
  const coincide = (s, p) => !q || [s.nombre, p.label, ...p.especiales.map((e) => e.etiqueta)].some((t) => normalizar(t).includes(q));

  const resumen = useMemo(() => {
    const total = secciones.filter((s) => !s.soloBotones).reduce((a, s) => a + s.pantallas.length, 0);
    const conAcceso = secciones.filter((s) => !s.soloBotones).reduce((a, s) => a + s.pantallas.filter((p) => sub.has(p.label)).length, 0);
    const cambios = [...new Set([...sub, ...orig.sub])].filter((c) => sub.has(c) !== orig.sub.has(c)).length
      + [...new Set([...bot, ...orig.bot])].filter((c) => bot.has(c) !== orig.bot.has(c)).length;
    return { total, conAcceso, botones: bot.size, cambios };
  }, [secciones, sub, bot, orig]);

  const alternar = (id) => setAbiertas((a) => {
    const n = new Set(a);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
        <div className="input-group input-group-sm" style={{ maxWidth: '20rem' }}>
          <span className="input-group-text bg-white"><FaSearch size={12} /></span>
          <input type="search" className="form-control" placeholder="Buscar pantalla o botón..." value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        </div>
        <span className="small text-secondary">
          <strong className="text-dark">{resumen.conAcceso}</strong> de {resumen.total} pantallas · <strong className="text-dark">{resumen.botones}</strong> botones
          {resumen.cambios > 0 && (
            <span className="badge rounded-pill ms-2" style={{ backgroundColor: '#fef3c7', color: '#b45309' }}>
              {resumen.cambios} cambio{resumen.cambios === 1 ? '' : 's'} sin guardar
            </span>
          )}
        </span>
        <div className="ms-auto d-flex gap-2">
          <button type="button" className="btn btn-sm btn-link p-0" onClick={() => setAbiertas(new Set(secciones.map((s) => s.id)))}>Expandir todo</button>
          <button type="button" className="btn btn-sm btn-link p-0" onClick={() => setAbiertas(new Set())}>Contraer todo</button>
        </div>
      </div>

      {secciones.map((s) => {
        const pantallas = s.pantallas.filter((p) => coincide(s, p));
        if (!pantallas.length) return null;
        const abierta = Boolean(q) || abiertas.has(s.id);
        const conAcceso = s.pantallas.filter((p) => tieneAcceso(s, p)).length;
        return (
          <div key={s.id} className="card border-0 shadow-sm rounded-3 mb-2 overflow-hidden">
            <div className="bg-dark text-white px-3 py-2 d-flex align-items-center gap-2">
              <button type="button" className="btn btn-link btn-sm p-0 text-white text-decoration-none d-flex align-items-center gap-2" onClick={() => alternar(s.id)}>
                {abierta ? <FaChevronDown size={11} /> : <FaChevronRight size={11} />}
                <span className="fw-semibold small">{s.nombre}</span>
              </button>
              {!s.soloBotones && (
                <span className="small opacity-75">{conAcceso} de {s.pantallas.length} pantalla{s.pantallas.length === 1 ? '' : 's'}</span>
              )}
              <span className="ms-auto d-flex gap-3 small">
                <button type="button" className="btn btn-link btn-sm p-0 text-white text-decoration-none" onClick={() => marcarSeccion(s, true)}>Marcar todo</button>
                <button type="button" className="btn btn-link btn-sm p-0 text-white text-decoration-none opacity-75" onClick={() => marcarSeccion(s, false)}>Quitar todo</button>
              </span>
            </div>
            {abierta && (
              <div className="table-responsive">
                <table className="table table-sm mb-0 align-middle" style={{ fontSize: '0.8rem' }}>
                  <thead className="table-light">
                    <tr>
                      <th className="fw-medium ps-3">{s.soloBotones ? 'Botón' : 'Pantalla'}</th>
                      {!s.soloBotones && <th className="fw-medium text-center" style={{ width: '5.5rem' }}>Acceso</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {pantallas.map((p) => {
                      const acceso = tieneAcceso(s, p);
                      const otras = (compartidas.get(p.label) || []).filter((n) => n !== s.nombre);
                      return (
                        <Fragment key={p.label}>
                          {!s.soloBotones && (
                            <tr style={{ backgroundColor: acceso ? undefined : '#fafafa' }}>
                              <td className="ps-3">
                                <span className={acceso ? 'fw-semibold' : 'text-secondary'}>{p.label}</span>
                                {otras.length > 0 && (
                                  <span className="badge rounded-pill text-bg-light border ms-2 fw-normal" title="Es el mismo permiso en esas secciones">
                                    también en {otras.join(', ')}
                                  </span>
                                )}
                              </td>
                              <td className="text-center">
                                <Casilla marcado={acceso} cambio={acceso !== orig.sub.has(p.label)} titulo="Ver la pantalla en el menú" onChange={(on) => cambiarAcceso(p, on)} />
                              </td>
                            </tr>
                          )}
                          {p.especiales.length > 0 && (
                            <tr style={{ backgroundColor: acceso ? undefined : '#fafafa' }}>
                              <td colSpan={2} className={`${s.soloBotones ? 'ps-3 py-2' : 'ps-4 pt-0 pb-2'} border-bottom`}>
                                <div className="d-flex flex-wrap gap-3">
                                  {p.especiales.map((e) => (
                                    <label key={e.codigo} className="d-inline-flex align-items-center gap-1 text-secondary mb-0" title={e.codigo}>
                                      <Casilla
                                        marcado={bot.has(e.codigo)}
                                        cambio={bot.has(e.codigo) !== orig.bot.has(e.codigo)}
                                        titulo={e.codigo}
                                        onChange={(on) => cambiarBoton(s, p, e, on)}
                                      />
                                      <span style={{ color: bot.has(e.codigo) ? '#111827' : undefined }}>{e.etiqueta}</span>
                                    </label>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
      {q && secciones.every((s) => !s.pantallas.some((p) => coincide(s, p))) && (
        <p className="text-secondary small text-center py-3 mb-0">Ninguna pantalla coincide con «{busqueda}».</p>
      )}
    </div>
  );
}
