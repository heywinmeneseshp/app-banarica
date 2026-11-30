import { useEffect, useMemo, useState } from "react";
import { listarProgramacionCorte } from "@services/api/programacionCorte";
import {
  esMovimientoPuerto,
  getEmbarqueBuqueId,
  getEmbarqueDestinoId,
  getEmbarqueNavieraId,
  normalizarTexto,
} from "./utilsProgramacion";

// Comparacion de las lineas del "Nuevo movimiento" con la Programacion de Corte de la semana:
// sugeridos mientras se llena la linea y avisos si queda distinta a lo programado.
export default function useComparacionCorte({
  semanaSeleccionada, paradas, listaTiposMovimiento, listaUbicaciones, fecha, embarquesSemana, setLineasDetalle,
}) {
  const [programacionCorte, setProgramacionCorte] = useState([]);

  useEffect(() => {
    let activo = true;
    listarProgramacionCorte()
      .then((rows) => { if (activo) setProgramacionCorte(Array.isArray(rows) ? rows : []); })
      .catch(() => { if (activo) setProgramacionCorte([]); });
    return () => { activo = false; };
  }, []);

  // Filas de Programacion de Corte de la semana seleccionada.
  const programacionSemana = useMemo(() => {
    if (!semanaSeleccionada) return [];
    return programacionCorte.filter((row) => String(row?.Embarque?.id_semana || "") === String(semanaSeleccionada));
  }, [programacionCorte, semanaSeleccionada]);

  // Compara una linea con la Programacion de Corte de su finca y arma el sugerido mientras se llena.
  // La finca es el origen o el destino del tramo segun el tipo de movimiento ("Finca en"); si aun no hay
  // movimiento, se busca en las dos puntas del tramo. Devuelve null si no hay nada que comparar.
  //   ok: true  -> coincide con lo programado
  //   incompleta -> faltan datos: se muestra el sugerido (no es un error)
  //   mensajes  -> diferencias encontradas cuando la linea ya esta completa
  const revisarLineaContraProgramacion = (indice, d) => {
    if (programacionSemana.length === 0) return null;
    const paradasValidas = paradas.map((item) => String(item || "").trim()).filter(Boolean);
    const origen = paradasValidas[indice];
    const destino = paradasValidas.length === 1 ? paradasValidas[0] : paradasValidas[indice + 1];
    const tipo = d.movimiento
      ? listaTiposMovimiento.find((item) => String(item?.movimiento || "") === String(d.movimiento))
      : null;
    const fincaEn = String(tipo?.finca_en || "").toLowerCase();
    let posibles = [origen, destino];
    if (tipo) posibles = [fincaEn === "origen" ? origen : destino];

    const filasDe = (ubicacion) => programacionSemana.filter((row) => (
      (row?.almacen?.consecutivo && normalizarTexto(row.almacen.consecutivo) === normalizarTexto(ubicacion.cod))
      || (row?.almacen?.nombre && normalizarTexto(row.almacen.nombre) === normalizarTexto(ubicacion.ubicacion))
      || normalizarTexto(row?.finca) === normalizarTexto(ubicacion.ubicacion)
    ));
    let ubicacion = null;
    let filasFinca = [];
    for (const id of [...new Set(posibles.filter(Boolean))]) {
      const u = listaUbicaciones.find((item) => String(item?.id || "") === String(id));
      if (!u) continue;
      const filas = filasDe(u);
      if (!ubicacion) ubicacion = u;
      if (filas.length) { ubicacion = u; filasFinca = filas; break; }
    }
    if (!ubicacion) return null;
    const finca = ubicacion.ubicacion;
    if (filasFinca.length === 0) {
      // Sin movimiento todavia no se sabe cual punta es la finca: no se avisa nada.
      if (!tipo) return null;
      return { ok: false, incompleta: false, finca, filas: [], mensajes: [`${finca} no tiene Programacion de Corte en esta semana.`] };
    }

    // Sugeridos: se van acotando con lo que ya se lleno (fecha, producto, booking, cajas, movimiento).
    let sugeridos = filasFinca;
    const acotar = (cond) => {
      const quedan = sugeridos.filter(cond);
      if (quedan.length) sugeridos = quedan;
    };
    if (fecha) acotar((row) => String(row?.fecha || "").slice(0, 10) === fecha);
    if (d.producto) acotar((row) => String(row?.id_combo || "") === String(d.producto));
    if (d.booking) acotar((row) => String(row?.id_embarque || "") === String(d.booking));
    if (d.movimiento) acotar((row) => normalizarTexto(row?.proceso_empaque) === normalizarTexto(d.movimiento));
    if (d.cajas) acotar((row) => Number(row?.cajas || 0) === Number(d.cajas));

    const puerto = esMovimientoPuerto(d.movimiento);
    const incompleta = !d.movimiento || !d.producto || !d.cajas || (!puerto && !d.booking);
    if (incompleta) {
      return { ok: false, incompleta: true, finca, filas: sugeridos, mensajes: [] };
    }

    const fila = sugeridos.find((row) => (
      String(row?.id_combo || "") === String(d.producto)
      && (puerto || String(row?.id_embarque || "") === String(d.booking))
    ));
    const mensajes = [];
    if (!fila) {
      mensajes.push(`El producto y el Booking no coinciden con la Programacion de Corte de ${finca}.`);
    } else {
      if (Number(fila.cajas || 0) !== Number(d.cajas || 0)) {
        mensajes.push(`Cajas programadas: ${Number(fila.cajas || 0)} (la linea tiene ${Number(d.cajas || 0)}).`);
      }
      if (fila.proceso_empaque && normalizarTexto(fila.proceso_empaque) !== normalizarTexto(d.movimiento)) {
        mensajes.push(`Proceso programado: ${fila.proceso_empaque} (la linea tiene ${d.movimiento}).`);
      }
      if (fecha && String(fila.fecha || "").slice(0, 10) !== fecha) {
        mensajes.push(`Fecha programada: ${String(fila.fecha || "").slice(0, 10)}.`);
      }
    }
    return { ok: mensajes.length === 0, incompleta: false, finca, filas: sugeridos, mensajes };
  };

  // Llena la linea con una fila de la Programacion de Corte (producto, cajas, booking y movimiento).
  const usarFilaProgramacion = (indice, row) => {
    const emb = embarquesSemana.find((item) => String(item?.id || "") === String(row?.id_embarque || ""));
    const movimiento = listaTiposMovimiento.find((item) => normalizarTexto(item?.movimiento) === normalizarTexto(row?.proceso_empaque));
    setLineasDetalle((prev) => {
      const actual = { ...(prev[indice] || {}) };
      actual.producto = row?.id_combo ? String(row.id_combo) : actual.producto;
      actual.cajas = row?.cajas ?? actual.cajas;
      if (movimiento) actual.movimiento = movimiento.movimiento;
      if (emb && !esMovimientoPuerto(actual.movimiento)) {
        actual.naviera = getEmbarqueNavieraId(emb);
        actual.destino = getEmbarqueDestinoId(emb);
        actual.buque = getEmbarqueBuqueId(emb);
        actual.booking = String(emb.id);
      }
      return { ...prev, [indice]: actual };
    });
  };

  return { revisarLineaContraProgramacion, usarFilaProgramacion };
}
