import React from "react";
import { Button } from "react-bootstrap";
import { FaArrowRight, FaCheckCircle, FaExclamationTriangle, FaLightbulb, FaMinus, FaRegTrashAlt, FaUndoAlt } from "react-icons/fa";
import {
  normalizarTexto,
  esMovimientoPuerto,
  getEmbarqueNavieraId,
  getEmbarqueDestinoId,
  getEmbarqueBuqueId,
} from "./utilsProgramacion";

// Seccion "3. Detalle de cada linea" del modal Nuevo movimiento: una fila por tramo del recorrido
// con producto, cajas, naviera/destino/buque/Booking, movimiento y contenedor, comparada con la
// Programacion de Corte (sugeridos e iconos de estado).
export default function LineasMovimiento({
  canQuickCreateProgramador,
  handleQuickCreateTipoMovimiento,
  paradas,
  listaUbicaciones,
  lineasDetalle,
  setLineasDetalle,
  opcionesEmbarqueLinea,
  listaTiposMovimiento,
  revisarLineaContraProgramacion,
  embarquesSemana,
  cambiarCascada,
  loadingEmbarques,
  combosActivos,
  semanaSeleccionada,
  eliminarParada,
  usarFilaProgramacion,
}) {
  return (
    <>
      {/* 3. Lineas */}
      <section className="border rounded px-2 py-2 lineas-compactas">
        <div className="d-flex justify-content-between align-items-center mb-1">
          <div className="small fw-semibold text-uppercase text-muted">3. Detalle de cada linea</div>
          {canQuickCreateProgramador && (
            <Button type="button" variant="outline-primary" size="sm" onClick={handleQuickCreateTipoMovimiento}>
              + Tipo de movimiento
            </Button>
          )}
        </div>
        {paradas.length === 0 ? (
          <div className="text-muted small">Agrega ubicaciones al recorrido para ver las lineas que se van a generar.</div>
        ) : (() => {
          const nombreUbicacion = (id) => listaUbicaciones.find((u) => String(u?.id || "") === String(id))?.ubicacion || "Ubicacion";
          const tramos = paradas.length === 1
            ? [{ indice: 0, texto: nombreUbicacion(paradas[0]) }]
            : paradas.slice(0, -1).map((id, i) => ({ indice: i, texto: `${nombreUbicacion(id)} → ${nombreUbicacion(paradas[i + 1])}` }));
          const setDetalle = (indice, campo, valor) => setLineasDetalle((prev) => ({
            ...prev,
            [indice]: { ...(prev[indice] || {}), [campo]: valor },
          }));
          return (
            <div className="lineas-scroll">
              <div className="lineas-grid lineas-cab text-muted">
                <div className="text-center">#</div>
                <div className="text-center" title="Comparacion con la Programacion de Corte">Prog.</div>
                <div>Linea</div>
                <div>Producto</div>
                <div>Cajas</div>
                <div>Naviera</div>
                <div>Destino</div>
                <div>Buque</div>
                <div>Booking</div>
                <div>Movimiento</div>
                <div>Contenedor</div>
                <div></div>
              </div>
                  {tramos.filter(({ indice }) => !lineasDetalle[indice]?.eliminada).map(({ indice, texto }) => {
                    const d = lineasDetalle[indice] || {};
                    const op = opcionesEmbarqueLinea(d);
                    const puerto = esMovimientoPuerto(d.movimiento);
                    const requiere = Boolean(listaTiposMovimiento.find((item) => String(item?.movimiento || "") === String(d.movimiento || ""))?.requiere_contenedor);
                    const rev = revisarLineaContraProgramacion(indice, d);
                    // Sugeridos de la Programacion de Corte, para marcarlos dentro de cada input.
                    const filasSug = rev && !rev.ok ? rev.filas : [];
                    const embSug = filasSug
                      .map((row) => embarquesSemana.find((item) => String(item?.id || "") === String(row?.id_embarque || "")))
                      .filter(Boolean);
                    const sug = {
                      producto: new Set(filasSug.map((row) => String(row?.id_combo || ""))),
                      naviera: new Set(embSug.map(getEmbarqueNavieraId)),
                      destino: new Set(embSug.map(getEmbarqueDestinoId)),
                      buque: new Set(embSug.map(getEmbarqueBuqueId)),
                      booking: new Set(embSug.map((item) => String(item.id))),
                      movimiento: new Set(filasSug.map((row) => normalizarTexto(row?.proceso_empaque))),
                    };
                    const cajasSug = [...new Set(filasSug.map((row) => Number(row?.cajas || 0)).filter(Boolean))];
                    // Opciones con los sugeridos primero y marcados con ★
                    const ordenar = (opciones, esSug) => [...opciones].sort((a, b) => Number(esSug(b)) - Number(esSug(a)));
                    const claseSug = (vacio, haySug) => `form-select form-select-sm${vacio && haySug ? " border-primary" : ""}`;
                    const campo = (nombre, opciones, deshabilitado) => (
                      <div>
                        <select
                          className={claseSug(!d[nombre], sug[nombre].size > 0)}
                          value={d[nombre] ?? ""}
                          disabled={deshabilitado}
                          onChange={(event) => cambiarCascada(indice, nombre, event.target.value)}
                        >
                          <option value="">{loadingEmbarques ? "Cargando..." : ""}</option>
                          {ordenar(opciones, (o) => sug[nombre].has(String(o.id))).map((o) => (
                            <option key={o.id} value={o.id}>{sug[nombre].has(String(o.id)) ? `★ ${o.nombre}` : o.nombre}</option>
                          ))}
                        </select>
                      </div>
                    );
                    return (
                      <React.Fragment key={`linea-${indice}`}>
                      <div className={`lineas-grid lineas-fila${rev && !rev.ok && !rev.incompleta ? " lineas-alerta" : ""}`}>
                        <div className="text-center fw-semibold">{indice + 1}</div>
                        <div className="text-center" title={!rev ? "Sin Programacion de Corte para comparar" : rev.ok ? "Coincide con la Programacion de Corte" : rev.incompleta ? "Hay un sugerido de la Programacion de Corte" : rev.mensajes.join(" ")}>
                          {!rev ? <FaMinus className="text-muted" size={10} />
                            : rev.ok ? <FaCheckCircle className="text-success" size={14} />
                              : rev.incompleta ? <FaLightbulb className="text-primary" size={14} />
                                : <FaExclamationTriangle className="text-warning" size={14} />}
                        </div>
                        <div className="small text-truncate" title={texto}>{texto}</div>
                        <div>
                          <select
                            className={claseSug(!d.producto, sug.producto.size > 0)}
                            value={d.producto ?? ""}
                            onChange={(event) => cambiarCascada(indice, "producto", event.target.value)}
                          >
                            <option value=""></option>
                            {ordenar(combosActivos, (item) => sug.producto.has(String(item?.id))).map((item) => (
                              <option key={item?.id} value={item?.id}>{sug.producto.has(String(item?.id)) ? `★ ${item?.nombre}` : item?.nombre}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            className={`form-control form-control-sm text-end${!d.cajas && cajasSug.length ? " border-primary" : ""}`}
                            placeholder={cajasSug.length ? `★ ${cajasSug.join(" / ")}` : ""}
                            title={cajasSug.length ? `Cajas programadas: ${cajasSug.join(" / ")}` : undefined}
                            value={d.cajas ?? ""}
                            onChange={(event) => setDetalle(indice, "cajas", event.target.value)}
                          />
                        </div>
                        {campo("naviera", op.navieras, puerto || !semanaSeleccionada || loadingEmbarques)}
                        {campo("destino", op.destinos, puerto || !d.naviera)}
                        {campo("buque", op.buques, puerto || !d.destino)}
                        {campo("booking", op.bookings, puerto || !d.buque)}
                        <div>
                          <select
                            className={claseSug(!d.movimiento, sug.movimiento.size > 0)}
                            value={d.movimiento ?? ""}
                            onChange={(event) => setLineasDetalle((prev) => ({
                              ...prev,
                              [indice]: {
                                ...(prev[indice] || {}),
                                movimiento: event.target.value,
                                contenedor: "",
                                demo: false,
                                ...(esMovimientoPuerto(event.target.value) ? { naviera: "", destino: "", buque: "", booking: "" } : {}),
                              },
                            }))}
                          >
                            <option value=""></option>
                            {ordenar(listaTiposMovimiento, (item) => sug.movimiento.has(normalizarTexto(item?.movimiento))).map((item) => (
                              <option key={item?.id || item?.movimiento} value={item?.movimiento}>
                                {sug.movimiento.has(normalizarTexto(item?.movimiento)) ? `★ ${item?.movimiento}` : item?.movimiento}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          {/* La casilla DEMO va dentro del mismo grupo para no cambiar la altura de la fila. */}
                          <div className="input-group input-group-sm flex-nowrap">
                            <input
                              type="text"
                              maxLength={11}
                              className="form-control form-control-sm text-uppercase"
                              placeholder={requiere ? "Contenedor" : "No requerido"}
                              disabled={!requiere || d.demo}
                              value={d.demo ? "DEMO0000000" : (d.contenedor ?? "")}
                              onChange={(event) => setDetalle(indice, "contenedor", event.target.value.toUpperCase())}
                            />
                            {requiere && (
                              <label className="input-group-text gap-1 px-1 mb-0" title="Pendiente: registra DEMO0000000" style={{ fontSize: "0.7rem", cursor: "pointer" }}>
                                <input
                                  className="form-check-input mt-0"
                                  type="checkbox"
                                  checked={Boolean(d.demo)}
                                  onChange={(event) => setDetalle(indice, "demo", event.target.checked)}
                                />
                                DEMO
                              </label>
                            )}
                          </div>
                        </div>
                        <div className="text-center">
                          <Button
                            type="button"
                            size="sm"
                            variant="link"
                            className="p-0 border-0 text-danger"
                            aria-label="Eliminar linea"
                            title="Eliminar esta linea (no se va a generar)"
                            onClick={() => {
                              if (paradas.length === 1) {
                                eliminarParada(0);
                                return;
                              }
                              setDetalle(indice, "eliminada", true);
                            }}
                          >
                            <FaRegTrashAlt size={13} />
                          </Button>
                        </div>
                      </div>
                      {rev && !rev.ok && (rev.mensajes.length > 0 || rev.filas.length > 0) && (
                        <div className={`lineas-nota ${rev.incompleta ? "lineas-nota-sug" : "lineas-nota-alerta"}`}>
                          <div className="small">
                            {rev.mensajes.length > 0 && (
                              <div className="fw-semibold text-danger d-flex align-items-center gap-1"><FaExclamationTriangle size={12} /> {rev.mensajes.join(" ")}</div>
                            )}
                            {rev.filas.length > 0 && (
                              <div className="d-flex flex-wrap align-items-center gap-2 mt-1">
                                <span className="text-muted">{rev.incompleta ? `Sugerido (${rev.finca}):` : `Programado para ${rev.finca}:`}</span>
                                {rev.filas.map((row) => (
                                  <Button
                                    key={`prog-${indice}-${row.id}`}
                                    type="button"
                                    size="sm"
                                    variant="link"
                                    className="py-0 px-1 border-0 text-decoration-none d-inline-flex align-items-center gap-1"
                                    title="Usar estos datos en la linea"
                                    onClick={() => usarFilaProgramacion(indice, row)}
                                  >
                                    <FaArrowRight size={10} />
                                    {[String(row.fecha || "").slice(0, 10), row.booking, row.combo?.nombre, `${Number(row.cajas || 0)} cajas`, row.proceso_empaque].filter(Boolean).join(" · ")}
                                  </Button>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                      </React.Fragment>
                    );
                  })}
              {(() => {
                const eliminadas = tramos.filter(({ indice }) => lineasDetalle[indice]?.eliminada);
                if (eliminadas.length === 0) return null;
                return (
                  <div className="small text-muted mt-2 d-flex flex-wrap align-items-center gap-2">
                    <span>Lineas eliminadas (no se van a generar):</span>
                    {eliminadas.map(({ indice, texto }) => (
                      <Button
                        key={`restaurar-${indice}`}
                        type="button"
                        size="sm"
                        variant="link"
                        className="py-0 px-1 border-0 text-decoration-none text-secondary d-inline-flex align-items-center gap-1"
                        title="Restaurar la linea"
                        onClick={() => setDetalle(indice, "eliminada", false)}
                      >
                        <FaUndoAlt size={10} /> {indice + 1}. {texto}
                      </Button>
                    ))}
                  </div>
                );
              })()}
            </div>
          );
        })()}
      </section>

    <style>{`
      .lineas-scroll { overflow-x: auto; }
      .lineas-grid {
        display: grid;
        grid-template-columns: 1.6rem 1.8rem minmax(8rem, 1.3fr) minmax(8rem, 1.3fr) 4.5rem repeat(3, minmax(6.5rem, 1fr)) minmax(7rem, 1.1fr) minmax(7rem, 1fr) minmax(7.5rem, 1.1fr) 1.6rem;
        gap: 4px;
        align-items: center;
        min-width: 1050px;
      }
      .lineas-cab { font-size: 0.72rem; font-weight: 600; text-transform: uppercase; padding: 0 2px 2px; border-bottom: 1px solid var(--bs-border-color); }
      .lineas-fila { padding: 3px 2px; border-bottom: 1px solid var(--bs-border-color-translucent); font-size: 0.78rem; }
      .lineas-fila:hover { background: var(--bs-tertiary-bg); }
      .lineas-alerta { background: var(--bs-warning-bg-subtle); }
      .lineas-nota { min-width: 1050px; padding: 2px 6px 4px 3.6rem; border-bottom: 1px solid var(--bs-border-color-translucent); }
      .lineas-nota-sug { background: var(--bs-info-bg-subtle); }
      .lineas-nota-alerta { background: var(--bs-warning-bg-subtle); }
    `}</style>
    </>
  );
}
