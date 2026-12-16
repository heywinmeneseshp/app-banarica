import React, { useEffect, useMemo, useState } from 'react';
import { asegurarTelefonosConductores } from '@components/shared/TelefonoConductorModal';
import { Button, Dropdown, Form, Modal } from 'react-bootstrap';
import { FaCog, FaCopy, FaExclamationTriangle, FaFilter, FaMapMarkerAlt, FaMinus, FaPaperPlane, FaPlus, FaTrash } from 'react-icons/fa';
import { listarProgramacionCorte } from '@services/api/programacionCorte';
import { listarSemanas } from '@services/api/semanas';
import { encontrarModulo, actualizarModulo } from '@services/api/configuracion';
import { agregarRutas, buscarRutaPost } from '@services/api/rutas';
import { agregarProgramaciones } from '@services/api/programaciones';
import { agregarProductosViaje } from '@services/api/productos_viaje';
import { filtrarProductos } from '@services/api/productos';
import { encontrarUnSerial } from '@services/api/seguridad';
import { crearProgramacionSerialesMasivo } from '@services/api/programacionSeriales';
import { getStoredUser } from '@utils/session';

const MODULO_MOVIMIENTOS = 'ProgramadorMovimientosProceso';

// Mismos procesos de empaque disponibles en Programacion de Corte
// (ProgramacionCorte.jsx PROCESOS_OPCIONES). Se listan todos aca, no solo
// los que ya tengan almacen configurado, para poder mapear el movimiento de
// cualquiera de ellos.
const PROCESOS_OPCIONES = ['Finca', 'Local', 'Puerto', 'Contenedor Local'];

// Mismo contenedor demo que ya usa el Programador (ProgramadorTable.jsx) para
// marcar filas de prueba/relleno — se precarga cuando el movimiento requiere
// contenedor, y queda editable para poner el contenedor real.
const DEMO_CONTENEDOR = 'DEMO0000000';

// Mismo motivo que usa ProgramadorSerialesModal al asignar seriales a una
// linea del Programador.
const MOTIVO_PROGRAMADOR = 'Uso Transportadora';

// Mismo estilo compacto de celda que usa la tabla del Programador
// (programadorUtils.compactCellStyle), para que el borrador se vea igual.
const CELL_STYLE = {
  whiteSpace: 'nowrap',
  padding: '0.15rem 0.25rem',
  fontSize: '0.75rem',
  verticalAlign: 'middle',
};

// Los <Form.Control>/<Form.Select> size="sm" de bootstrap ya son compactos,
// pero su padding vertical por defecto sigue siendo alto para esta tabla
// densa — se reduce mas via className en cada input.
const COMPACT_INPUT_CLASS = 'py-0';

const normalizarComparacion = (valor) => String(valor || '').trim().toLowerCase();

// Filtro de columna estilo Excel: icono de embudo en el encabezado, al
// hacer clic abre la lista de valores distintos de esa columna con
// checkboxes (todos marcados = sin filtro). `activo` es el Set de valores
// seleccionados o undefined/null si no hay filtro en esta columna.
function ExcelColumnFilter({ valores, activo, onChange }) {
  const seleccionados = activo || new Set(valores);
  const hayFiltro = Boolean(activo);
  const [busqueda, setBusqueda] = useState('');

  const valoresVisibles = busqueda
    ? valores.filter((v) => normalizarComparacion(v).includes(normalizarComparacion(busqueda)))
    : valores;

  const toggleValor = (valor) => {
    const siguiente = new Set(seleccionados);
    if (siguiente.has(valor)) siguiente.delete(valor);
    else siguiente.add(valor);
    // Si quedaron todos marcados, es lo mismo que "sin filtro".
    onChange(siguiente.size === valores.length ? null : siguiente);
  };

  const marcarTodos = () => onChange(null);
  const desmarcarTodos = () => onChange(new Set());

  return (
    <Dropdown autoClose="outside">
      <Dropdown.Toggle
        as="button"
        type="button"
        className={`btn btn-sm border-0 p-0 ${hayFiltro ? 'text-primary' : 'text-white'}`}
        style={{ boxShadow: 'none' }}
        title="Filtrar"
      >
        <FaFilter size={10} />
      </Dropdown.Toggle>
      {/* Posicion "fixed": el menu sale por encima de la tabla con scroll (antes quedaba recortado). */}
      <Dropdown.Menu
        popperConfig={{ strategy: 'fixed' }}
        style={{ minWidth: '200px', maxHeight: '280px', overflowY: 'auto', fontSize: '0.8rem', zIndex: 1080 }}
      >
        <div className="px-2 pb-1">
          <Form.Control
            size="sm"
            placeholder="Buscar..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            onClick={(e) => e.stopPropagation()}
          />
        </div>
        <div className="d-flex gap-2 px-2 pb-1">
          <button type="button" className="btn btn-link btn-sm p-0" onClick={marcarTodos}>Todos</button>
          <button type="button" className="btn btn-link btn-sm p-0" onClick={desmarcarTodos}>Ninguno</button>
        </div>
        <Dropdown.Divider />
        {valoresVisibles.length === 0 && <div className="px-2 text-muted">Sin valores</div>}
        {valoresVisibles.map((valor) => (
          <label key={valor} className="dropdown-item d-flex align-items-center gap-2 mb-0" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              className="form-check-input m-0"
              checked={seleccionados.has(valor)}
              onChange={() => toggleValor(valor)}
            />
            <span className="text-truncate">{valor || '(vacío)'}</span>
          </label>
        ))}
      </Dropdown.Menu>
    </Dropdown>
  );
}

// Sugerido de transporte: arma un borrador de movimientos de Programador a
// partir de lo que ya se cargo en Programacion de Corte, para que el
// programador de transporte no tenga que crear cada linea desde cero. La
// finca de cada linea sale de la relacion proceso de empaque -> almacen que
// ya se configura en Programacion de Corte; el movimiento (Cargue, Entrega,
// etc.) sale de una relacion propia de este modulo (proceso de empaque ->
// movimiento), porque es un concepto de transporte, no de empaque.
export default function ProgramadorSugeridoTransporte({ ubicaciones, vehiculos, conductores, combos, tiposMovimiento, transportadoras, isSuperAdmin, setAlert, onEnviado, onRefrescarCatalogos }) {
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [draftMovimientos, setDraftMovimientos] = useState([]);
  const [guardandoConfig, setGuardandoConfig] = useState(false);

  const [showSemanaModal, setShowSemanaModal] = useState(false);
  const [semanas, setSemanas] = useState([]);
  const [semanaSugerido, setSemanaSugerido] = useState('');
  const [fechaSugerido, setFechaSugerido] = useState('');
  const [generandoSugerido, setGenerandoSugerido] = useState(false);

  const [showSugeridoModal, setShowSugeridoModal] = useState(false);
  const [sugeridoBorrador, setSugeridoBorrador] = useState([]);

  // Filtros estilo Excel: por columna, un Set con los valores que se quieren
  // VER (undefined/ausente = sin filtro, se ven todos). Igual que en Excel,
  // solo filtran lo que se muestra en la tabla -- editar/enviar/eliminar
  // siguen operando sobre sugeridoBorrador completo via fila.id.
  const [filtrosBorrador, setFiltrosBorrador] = useState({});

  const limpiarFiltrosBorrador = () => setFiltrosBorrador({});

  const actualizarFiltroColumna = (campo, nuevoSet) => {
    setFiltrosBorrador((prev) => {
      const siguiente = { ...prev };
      if (nuevoSet) siguiente[campo] = nuevoSet;
      else delete siguiente[campo];
      return siguiente;
    });
  };

  const valoresPorColumna = useMemo(() => {
    const columnas = ['fecha', 'booking', 'movimiento', 'origen', 'destino', 'vehiculo', 'conductor', 'producto', 'contenedor'];
    const resultado = {};
    columnas.forEach((campo) => { resultado[campo] = new Set(); });
    sugeridoBorrador.forEach((fila) => {
      ['fecha', 'booking', 'movimiento', 'origen', 'destino', 'vehiculo', 'conductor', 'contenedor'].forEach((campo) => {
        const valor = String(fila[campo] ?? '').trim();
        resultado[campo].add(valor);
      });
      (fila.productos || []).forEach((p) => {
        const valor = String(p?.producto ?? '').trim();
        if (valor) resultado.producto.add(valor);
      });
    });
    const ordenado = {};
    Object.entries(resultado).forEach(([campo, set]) => {
      ordenado[campo] = [...set].sort((a, b) => a.localeCompare(b));
    });
    return ordenado;
  }, [sugeridoBorrador]);

  const sugeridoBorradorFiltrado = useMemo(() => {
    const campos = Object.keys(filtrosBorrador).filter((campo) => filtrosBorrador[campo]);
    if (campos.length === 0) return sugeridoBorrador;

    return sugeridoBorrador.filter((fila) => campos.every((campo) => {
      const seleccionados = filtrosBorrador[campo];
      if (campo === 'producto') {
        return (fila.productos || []).some((p) => seleccionados.has(String(p?.producto ?? '').trim()));
      }
      return seleccionados.has(String(fila[campo] ?? '').trim());
    }));
  }, [sugeridoBorrador, filtrosBorrador]);
  // Donde va la finca en una fila: lo define el campo "Finca en" del tipo de movimiento.
  const ubicacionFinca = (fila) => {
    const tipo = (tiposMovimiento || []).find((m) => String(m.id) === String(fila.movimientoId || ''));
    if (!tipo) return { lado: '', motivo: 'Elige el movimiento para saber si la finca va en origen o en destino.' };
    const lado = tipo.finca_en === 'destino' ? 'destino' : 'origen';
    return {
      lado,
      motivo: `El movimiento "${tipo.movimiento}" tiene "Finca en: ${lado === 'destino' ? 'Destino' : 'Origen'}": `
        + (lado === 'destino'
          ? 'el vehiculo LLEGA a la finca (lleva el contenedor/insumos a la finca).'
          : 'el vehiculo SALE de la finca (recoge la fruta en la finca y la lleva a su destino).'),
    };
  };
  // La finca esta donde debe? (compara por id y, si no hay id, por nombre)
  const fincaBienUbicada = (fila, lado) => {
    if (!fila.fincaLabel || !lado) return true;
    const id = lado === 'destino' ? fila.destinoId : fila.origenId;
    const nombre = lado === 'destino' ? fila.destino : fila.origen;
    if (fila.fincaId && id) return String(fila.fincaId) === String(id);
    return normalizarComparacion(nombre) === normalizarComparacion(fila.fincaLabel);
  };

  // Lineas agrupadas por finca (orden: finca, fecha, booking).
  const gruposPorFinca = useMemo(() => {
    const mapa = new Map();
    sugeridoBorradorFiltrado.forEach((fila) => {
      const finca = String(fila.fincaLabel || '').trim() || 'Sin finca';
      if (!mapa.has(finca)) mapa.set(finca, []);
      mapa.get(finca).push(fila);
    });
    return Array.from(mapa.entries())
      .sort(([a], [b]) => (a === 'Sin finca') - (b === 'Sin finca') || a.localeCompare(b))
      .map(([finca, filas]) => ({
        finca,
        filas: [...filas].sort((x, y) => String(x.fecha || '').localeCompare(String(y.fecha || ''))
          || String(x.booking || '').localeCompare(String(y.booking || ''))),
      }));
  }, [sugeridoBorradorFiltrado]);

  const [enviandoFilaId, setEnviandoFilaId] = useState(null);

  // Respaldo local del borrador: si se va la luz o se cierra el navegador, lo
  // que no se ha enviado se recupera (por usuario, en este equipo). Se borra
  // solo cuando el borrador queda vacio (todo enviado o descartado).
  const claveRespaldo = `programadorSugeridoBorrador_${getStoredUser()?.username || ''}`;
  const [respaldoListo, setRespaldoListo] = useState(false);
  useEffect(() => {
    try {
      const guardado = JSON.parse(window.localStorage.getItem(claveRespaldo) || 'null');
      if (guardado && Array.isArray(guardado.borrador) && guardado.borrador.length > 0) {
        setSugeridoBorrador(guardado.borrador);
        setSemanaSugerido(guardado.semana || '');
        setFechaSugerido(guardado.fecha || '');
      }
    } catch (error) {
      console.warn('No fue posible recuperar el borrador guardado:', error);
    }
    setRespaldoListo(true);
  }, [claveRespaldo]);

  useEffect(() => {
    if (!respaldoListo) return;
    try {
      if (sugeridoBorrador.length === 0) {
        window.localStorage.removeItem(claveRespaldo);
      } else {
        window.localStorage.setItem(claveRespaldo, JSON.stringify({
          borrador: sugeridoBorrador,
          semana: semanaSugerido,
          fecha: fechaSugerido,
          guardadoEn: Date.now(),
        }));
      }
    } catch (error) {
      console.warn('No fue posible guardar el respaldo del borrador:', error);
    }
  }, [sugeridoBorrador, semanaSugerido, fechaSugerido, respaldoListo, claveRespaldo]);

  const descartarBorrador = () => {
    if (!window.confirm('¿Descartar todo el borrador? Se perderan las lineas que no haya enviado.')) return;
    setSugeridoBorrador([]);
    limpiarFiltrosBorrador();
    setShowSugeridoModal(false);
  };

  // Articulos con serial (los mismos que ofrece ProgramadorSerialesModal) —
  // se cargan al abrir el borrador, solo la primera vez.
  const [articulosSerial, setArticulosSerial] = useState([]);
  const [almacenesUsuario, setAlmacenesUsuario] = useState([]);
  useEffect(() => {
    if (!showSugeridoModal || articulosSerial.length > 0) return undefined;
    let cancelado = false;
    (async () => {
      try {
        const almacenes = JSON.parse(localStorage.getItem('almacenByUser') || '[]')?.map((item) => item.consecutivo) || [];
        const productos = await filtrarProductos({ producto: { serial: true }, stock: { cons_almacen: almacenes, isBlock: false } });
        if (cancelado) return;
        setAlmacenesUsuario(almacenes);
        setArticulosSerial(Array.isArray(productos) ? productos : []);
      } catch (error) {
        console.error('Error cargando articulos con serial del sugerido:', error);
      }
    })();
    return () => { cancelado = true; };
  }, [showSugeridoModal, articulosSerial.length]);

  const agregarSerial = (filaId) => {
    setSugeridoBorrador((prev) => prev.map((fila) => (
      fila.id === filaId
        ? { ...fila, seriales: [...(fila.seriales || []), { id: `${Date.now()}-${Math.random()}`, cons_producto: '', value: '' }] }
        : fila
    )));
  };

  const actualizarSerial = (filaId, serialId, cambios) => {
    setSugeridoBorrador((prev) => prev.map((fila) => (
      fila.id === filaId
        ? { ...fila, seriales: (fila.seriales || []).map((s) => (s.id === serialId ? { ...s, ...cambios } : s)) }
        : fila
    )));
  };

  const eliminarSerial = (filaId, serialId) => {
    setSugeridoBorrador((prev) => prev.map((fila) => (
      fila.id === filaId ? { ...fila, seriales: (fila.seriales || []).filter((s) => s.id !== serialId) } : fila
    )));
  };

  // Otros vehiculos de la linea (cantidad indefinida): cada uno lleva su
  // conductor y una observacion obligatoria, igual que en el Programador.
  const agregarOtroVehiculo = (filaId) => {
    setSugeridoBorrador((prev) => prev.map((fila) => (
      fila.id === filaId
        ? {
          ...fila,
          otrosVehiculos: [
            ...(fila.otrosVehiculos || []),
            { id: `${Date.now()}-${Math.random()}`, vehiculoId: '', vehiculo: '', conductorId: '', conductor: '', observacion: '' },
          ],
        }
        : fila
    )));
  };

  const actualizarOtroVehiculo = (filaId, otroId, cambios) => {
    setSugeridoBorrador((prev) => prev.map((fila) => (
      fila.id === filaId
        ? { ...fila, otrosVehiculos: (fila.otrosVehiculos || []).map((o) => (o.id === otroId ? { ...o, ...cambios } : o)) }
        : fila
    )));
  };

  const eliminarOtroVehiculo = (filaId, otroId) => {
    setSugeridoBorrador((prev) => prev.map((fila) => (
      fila.id === filaId ? { ...fila, otrosVehiculos: (fila.otrosVehiculos || []).filter((o) => o.id !== otroId) } : fila
    )));
  };

  const abrirConfig = async () => {
    setShowConfigModal(true);
    try {
      const configRes = await encontrarModulo(MODULO_MOVIMIENTOS, { syncWeeks: false }).catch(() => []);
      let relaciones = [];
      try {
        const detalles = typeof configRes?.[0]?.detalles === 'string'
          ? JSON.parse(configRes[0].detalles)
          : (configRes?.[0]?.detalles || {});
        relaciones = Array.isArray(detalles.procesos_movimientos) ? detalles.procesos_movimientos : [];
      } catch {
        relaciones = [];
      }
      setDraftMovimientos(relaciones.filter((r) => r && r.proceso && r.movimiento_id));
    } catch (error) {
      console.error('Error al cargar configuracion de movimientos:', error);
      setAlert({ active: true, mensaje: 'No fue posible cargar la configuracion.', color: 'danger', autoClose: true });
    }
  };

  const guardarConfig = async () => {
    const limpios = draftMovimientos.filter((r) => r?.proceso && r?.movimiento_id);
    const unicos = [];
    const vistos = new Set();
    for (const r of limpios) {
      const clave = String(r.proceso).trim().toLowerCase();
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      unicos.push({ proceso: String(r.proceso).trim(), movimiento_id: r.movimiento_id });
    }

    setGuardandoConfig(true);
    try {
      await actualizarModulo({
        modulo: MODULO_MOVIMIENTOS,
        detalles: JSON.stringify({ procesos_movimientos: unicos }),
      });
      setDraftMovimientos(unicos);
      setShowConfigModal(false);
    } catch (error) {
      console.error('Error al guardar configuracion de movimientos:', error);
      setAlert({ active: true, mensaje: 'No fue posible guardar la configuracion.', color: 'danger', autoClose: true });
    } finally {
      setGuardandoConfig(false);
    }
  };

  const abrirSelectorSemana = async () => {
    onRefrescarCatalogos?.();
    setShowSemanaModal(true);
    try {
      const res = await listarSemanas();
      const ordenadas = [...(res || [])].sort((a, b) => String(b?.consecutivo || '').localeCompare(String(a?.consecutivo || '')));
      setSemanas(ordenadas);

      if (!semanaSugerido) {
        let semanaActual = ordenadas[0]?.consecutivo || '';
        try {
          const moduloSemana = await encontrarModulo('Semana', { syncWeeks: false });
          const consecutivoActual = `S${String(moduloSemana?.[0]?.semana_actual ?? '').padStart(2, '0')}-${moduloSemana?.[0]?.anho_actual ?? ''}`;
          const existeActual = ordenadas.some(
            (s) => String(s?.consecutivo || '').toLowerCase() === consecutivoActual.toLowerCase()
          );
          if (existeActual) semanaActual = consecutivoActual;
        } catch (error) {
          console.warn('No fue posible obtener la semana actual; se usara la mas reciente.', error);
        }
        if (semanaActual) setSemanaSugerido(semanaActual);
      }
    } catch (error) {
      console.error('Error al cargar semanas:', error);
    }
  };

  const generarSugerido = async () => {
    if (!semanaSugerido) {
      window.alert('Elija una semana.');
      return;
    }
    if (sugeridoBorrador.length > 0 && !window.confirm(
      `Hay un borrador guardado con ${sugeridoBorrador.length} linea(s) sin enviar. Generar uno nuevo lo reemplaza. ¿Continuar?`
    )) {
      return;
    }
    // Regenerar sin perder trabajo: lo asignado a mano (vehiculos, conductores, seriales, contenedor)
    // se pasa a las lineas nuevas que coincidan (misma fecha, Booking, proceso y finca).
    const conservar = sugeridoBorrador.length > 0 && window.confirm(
      '¿Conservar los vehiculos, conductores, seriales y contenedores ya asignados en las lineas que sigan existiendo?'
    );
    const anteriores = conservar ? new Map(sugeridoBorrador.map((f) => [f.id, f])) : new Map();
    setGenerandoSugerido(true);
    try {
      const [filasCorte, configAlmacenRes, configMovimientoRes] = await Promise.all([
        listarProgramacionCorte(),
        encontrarModulo('ProgramacionCorte', { syncWeeks: false }).catch(() => []),
        encontrarModulo(MODULO_MOVIMIENTOS, { syncWeeks: false }).catch(() => []),
      ]);

      // Si el usuario no es Super Admin, solo se le sugieren las lineas de su(s)
      // propia(s) transportadora(s) asignada(s) — comparando el texto de la
      // columna "Transportadora" de Programacion de Corte contra la razon
      // social de las transportadoras que ese usuario tiene permitidas.
      const transportadorasPermitidas = new Set((transportadoras || []).map((t) => normalizarComparacion(t.razon_social)));

      const filasSemana = (Array.isArray(filasCorte) ? filasCorte : []).filter((fila) => {
        const semanaCoincide = String(fila?.Embarque?.semana?.consecutivo || '').toLowerCase() === semanaSugerido.toLowerCase();
        if (!semanaCoincide) return false;
        if (fechaSugerido && String(fila?.fecha || '').trim().slice(0, 10) !== fechaSugerido) return false;
        if (!isSuperAdmin && !transportadorasPermitidas.has(normalizarComparacion(fila?.transportadora))) return false;
        return true;
      });
      if (filasSemana.length === 0) {
        window.alert(fechaSugerido
          ? 'No hay programacion de corte cargada para esa semana y fecha (con su transportadora, si aplica).'
          : 'No hay programacion de corte cargada para esa semana (con su transportadora, si aplica).');
        return;
      }

      let procesosAlmacen = [];
      try {
        const detalles = typeof configAlmacenRes?.[0]?.detalles === 'string'
          ? JSON.parse(configAlmacenRes[0].detalles)
          : (configAlmacenRes?.[0]?.detalles || {});
        procesosAlmacen = Array.isArray(detalles.procesos_almacenes) ? detalles.procesos_almacenes : [];
      } catch {
        procesosAlmacen = [];
      }
      let procesosMovimiento = [];
      try {
        const detalles = typeof configMovimientoRes?.[0]?.detalles === 'string'
          ? JSON.parse(configMovimientoRes[0].detalles)
          : (configMovimientoRes?.[0]?.detalles || {});
        procesosMovimiento = Array.isArray(detalles.procesos_movimientos) ? detalles.procesos_movimientos : [];
      } catch {
        procesosMovimiento = [];
      }

      const procesoAAlmacen = new Map(
        procesosAlmacen.filter((p) => p?.proceso && p?.almacen).map((p) => [normalizarComparacion(p.proceso), String(p.almacen).trim()])
      );
      // movimiento_id es la fuente autoritativa (relacion real, no depende
      // de que el texto siga coincidiendo con el catalogo).
      const procesoAMovimientoId = new Map(
        procesosMovimiento.filter((p) => p?.proceso && p?.movimiento_id).map((p) => [normalizarComparacion(p.proceso), p.movimiento_id])
      );
      const movimientoPorId = new Map(
        (tiposMovimiento || []).map((m) => [String(m.id), m])
      );
      const ubicacionPorNombre = new Map(
        (ubicaciones || []).map((u) => [normalizarComparacion(u.ubicacion), u])
      );

      const grupos = new Map();
      filasSemana.forEach((fila) => {
        const procesoKey = normalizarComparacion(fila.proceso_empaque);
        // La finca es la de la Programacion de Corte. El almacen configurado para el proceso de empaque
        // (ej. Puerto -> PUERTO) es el OTRO extremo del viaje: va en el lado contrario a la finca.
        // Si la fila no trae finca, se usa el almacen del proceso como antes.
        const fincaProgramada = String(fila.almacen?.nombre || fila.finca || '').trim();
        const lugarProceso = procesoAAlmacen.get(procesoKey) || '';
        const finca = fincaProgramada || lugarProceso;
        const contraparte = lugarProceso && normalizarComparacion(lugarProceso) !== normalizarComparacion(finca) ? lugarProceso : '';
        const movimientoId = procesoAMovimientoId.get(procesoKey) || '';
        const tipoMovimiento = movimientoPorId.get(String(movimientoId));
        const movimiento = tipoMovimiento?.movimiento || '';
        const requiereContenedor = Boolean(tipoMovimiento?.requiere_contenedor);
        // finca_en es independiente de requiere_contenedor — se configura por
        // separado en Maestros > Tipos de Movimiento (ver TipoMovimientoVehiculos.jsx).
        // Si el tipo de movimiento no trae finca_en (dato viejo sin migrar
        // manualmente), se asume 'origen' por compatibilidad.
        const fincaEnDestino = tipoMovimiento?.finca_en === 'destino';
        const fincaUbicacion = ubicacionPorNombre.get(normalizarComparacion(finca));
        const contraparteUbicacion = contraparte ? ubicacionPorNombre.get(normalizarComparacion(contraparte)) : null;
        // La finca va en la clave: varias fincas distintas pueden compartir el
        // mismo proceso de empaque (ej. "Finca"), y cada una debe quedar en su
        // propia linea del borrador — agrupar solo por proceso mezclaba las
        // cajas de fincas distintas en una sola linea.
        const key = `${fila.fecha}|${fila.booking}|${fila.proceso_empaque}|${normalizarComparacion(finca)}`;
        const producto = String(fila.combo?.nombre || 'Sin producto').trim();
        const cajas = Number(fila.cajas) || 0;

        const existente = grupos.get(key) || {
          id: key,
          fecha: fila.fecha,
          booking: fila.booking,
          // filasSemana ya viene filtrado por semanaSugerido (linea 155), asi
          // que toda fila de este borrador pertenece a esa semana. Sin esto,
          // la programacion creada abajo queda con semana en blanco (bloquea
          // la carga de evidencia/fotos, que la exige - ver
          // cargueFotos.router.js#validarSolicitud).
          semana: semanaSugerido,
          movimiento,
          movimientoId,
          requiereContenedor,
          contenedor: requiereContenedor ? DEMO_CONTENEDOR : '',
          // Se guarda aparte del origen/destino (que el usuario puede editar
          // libremente despues) para poder recolocar la finca sola si cambia
          // el movimiento a mano — ver cambiarMovimientoFila.
          fincaLabel: finca,
          fincaId: fincaUbicacion?.id || '',
          contraparteLabel: contraparte,
          contraparteId: contraparteUbicacion?.id || '',
          origen: fincaEnDestino ? contraparte : finca,
          origenId: fincaEnDestino ? (contraparteUbicacion?.id || '') : (fincaUbicacion?.id || ''),
          destino: fincaEnDestino ? finca : contraparte,
          destinoId: fincaEnDestino ? (fincaUbicacion?.id || '') : (contraparteUbicacion?.id || ''),
          vehiculo: '',
          vehiculoId: '',
          conductor: '',
          conductorId: '',
          seriales: [],
          otrosVehiculos: [],
          productos: [],
        };

        const productoExistente = existente.productos.find((p) => p.producto === producto);
        if (productoExistente) {
          productoExistente.cajas += cajas;
        } else {
          existente.productos.push({ producto, cajas });
        }

        grupos.set(key, existente);
      });

      const borrador = Array.from(grupos.values()).sort(
        (a, b) => String(a.fecha).localeCompare(String(b.fecha)) || String(a.booking).localeCompare(String(b.booking))
      );

      const borradorFinal = !anteriores.size ? borrador : borrador.map((fila) => {
        const previa = anteriores.get(fila.id);
        if (!previa) return fila;
        return {
          ...fila,
          vehiculo: previa.vehiculo, vehiculoId: previa.vehiculoId,
          conductor: previa.conductor, conductorId: previa.conductorId,
          otrosVehiculos: previa.otrosVehiculos || [],
          seriales: previa.seriales || [],
          contenedor: previa.contenedor && previa.contenedor !== DEMO_CONTENEDOR ? previa.contenedor : fila.contenedor,
        };
      });
      setSugeridoBorrador(borradorFinal);
      limpiarFiltrosBorrador();
      setShowSemanaModal(false);
      setShowSugeridoModal(true);
    } catch (error) {
      console.error('Error al generar el sugerido de transporte:', error);
      window.alert('No fue posible generar el sugerido de transporte.');
    } finally {
      setGenerandoSugerido(false);
    }
  };

  const actualizarFila = (id, campo, valor) => {
    setSugeridoBorrador((prev) => prev.map((fila) => (fila.id === id ? { ...fila, [campo]: valor } : fila)));
  };

  // Cambiar el movimiento a mano debe recalcular si requiere contenedor y
  // donde va la finca (el borrador solo los calculaba una vez, al generarse,
  // con el movimiento que trajo del mapeo de proceso de empaque). Si el
  // nuevo movimiento no requiere contenedor, el contenedor deja de tener
  // sentido y se limpia; si si lo requiere y estaba vacio, se precarga el
  // demo por defecto. Si finca_en cambia de lado, la finca se mueve sola al
  // campo que corresponde — el otro campo (lo que el usuario haya puesto ahi
  // a mano) no se toca.
  const cambiarMovimientoFila = (id, nuevoMovimientoId) => {
    const tipo = (tiposMovimiento || []).find((m) => String(m.id) === String(nuevoMovimientoId));
    const requiereContenedor = Boolean(tipo?.requiere_contenedor);
    const fincaEnDestino = tipo?.finca_en === 'destino';
    setSugeridoBorrador((prev) => prev.map((fila) => {
      if (fila.id !== id) return fila;
      const cambios = {
        ...fila,
        movimientoId: nuevoMovimientoId,
        movimiento: tipo?.movimiento || '',
        requiereContenedor,
        contenedor: requiereContenedor ? (fila.contenedor || DEMO_CONTENEDOR) : '',
      };
      if (fila.fincaLabel) {
        if (fincaEnDestino) {
          cambios.destino = fila.fincaLabel;
          cambios.destinoId = fila.fincaId;
          if (fila.origen === fila.fincaLabel) {
            cambios.origen = '';
            cambios.origenId = '';
          }
          if (fila.contraparteLabel && (!cambios.origen || fila.destino === fila.contraparteLabel)) {
            cambios.origen = fila.contraparteLabel;
            cambios.origenId = fila.contraparteId;
          }
        } else {
          cambios.origen = fila.fincaLabel;
          cambios.origenId = fila.fincaId;
          if (fila.destino === fila.fincaLabel) {
            cambios.destino = '';
            cambios.destinoId = '';
          }
          if (fila.contraparteLabel && (!cambios.destino || fila.origen === fila.contraparteLabel)) {
            cambios.destino = fila.contraparteLabel;
            cambios.destinoId = fila.contraparteId;
          }
        }
      }
      return cambios;
    }));
  };

  const actualizarProducto = (filaId, index, campo, valor) => {
    setSugeridoBorrador((prev) => prev.map((fila) => {
      if (fila.id !== filaId) return fila;
      const productos = fila.productos.map((p, i) => (i === index ? { ...p, [campo]: valor } : p));
      return { ...fila, productos };
    }));
  };

  const agregarProducto = (filaId) => {
    setSugeridoBorrador((prev) => prev.map((fila) => (
      fila.id === filaId ? { ...fila, productos: [...fila.productos, { producto: '', cajas: 0 }] } : fila
    )));
  };

  const eliminarProducto = (filaId, index) => {
    setSugeridoBorrador((prev) => prev.map((fila) => (
      fila.id === filaId ? { ...fila, productos: fila.productos.filter((_, i) => i !== index) } : fila
    )));
  };

  const eliminarFila = (id) => {
    setSugeridoBorrador((prev) => prev.filter((fila) => fila.id !== id));
  };

  const duplicarFila = (fila) => {
    const copia = {
      ...fila,
      id: `${fila.id}__dup${Date.now()}`,
      productos: fila.productos.map((p) => ({ ...p })),
      seriales: (fila.seriales || []).map((s, i) => ({ ...s, id: `${s.id}__dup${Date.now()}${i}`, value: '' })),
      otrosVehiculos: (fila.otrosVehiculos || []).map((o, i) => ({ ...o, id: `${o.id}__dup${Date.now()}${i}` })),
    };
    setSugeridoBorrador((prev) => {
      const idx = prev.findIndex((f) => f.id === fila.id);
      const siguiente = [...prev];
      siguiente.splice(idx + 1, 0, copia);
      return siguiente;
    });
  };

  const enviarFila = async (fila) => {
    if (!fila.movimientoId) {
      window.alert('Este proceso de empaque no tiene un movimiento configurado (boton "Configurar movimientos").');
      return;
    }
    if (!fila.origenId || !fila.destinoId) {
      window.alert('Elija origen y destino antes de enviar.');
      return;
    }
    const otrosFila = fila.otrosVehiculos || [];
    if (otrosFila.some((o) => !o.vehiculoId || !o.conductorId || !String(o.observacion || '').trim())) {
      window.alert('Cada otro vehiculo necesita su vehiculo, su conductor y una observacion (o quitelo de la fila).');
      return;
    }
    if (!fila.vehiculoId) {
      window.alert('Elija un vehiculo antes de enviar.');
      return;
    }
    try {
      await asegurarTelefonosConductores([fila.conductorId, ...otrosFila.map((o) => o.conductorId)]);
    } catch (error) {
      window.alert(error.message);
      return;
    }
    if (!fila.productos.some((p) => Number(p.cajas) > 0)) {
      window.alert('Esta fila no tiene cajas para enviar.');
      return;
    }

    const serialesFila = (fila.seriales || []).filter((s) => String(s.value || '').trim() || s.cons_producto);
    if (serialesFila.some((s) => !s.cons_producto || !String(s.value || '').trim())) {
      window.alert('Cada serial necesita su articulo y su valor (o quitelo de la fila).');
      return;
    }
    const valoresSerial = serialesFila.map((s) => String(s.value).trim().toUpperCase());
    if (new Set(valoresSerial).size !== valoresSerial.length) {
      window.alert('Existen seriales duplicados en la fila.');
      return;
    }

    setEnviandoFilaId(fila.id);
    try {
      // Se validan ANTES de crear la programacion para no dejar una linea a
      // medias si un serial no existe o no esta disponible.
      for (const s of serialesFila) {
        const encontrados = await encontrarUnSerial({
          bag_pack: String(s.value).trim(),
          available: true,
          cons_producto: s.cons_producto,
          cons_almacen: almacenesUsuario,
        });
        if (!Array.isArray(encontrados) || encontrados.length === 0) {
          window.alert(`El serial "${s.value}" no existe, no esta disponible o no pertenece al articulo seleccionado.`);
          return;
        }
      }

      let rutaId;
      try {
        const ruta = await buscarRutaPost({ ubicacion1: fila.origenId, ubicacion2: fila.destinoId });
        rutaId = ruta?.data?.id;
      } catch {
        const nuevaRuta = await agregarRutas({ ubicacion1: fila.origenId, ubicacion2: fila.destinoId });
        rutaId = nuevaRuta?.data?.id;
      }
      if (!rutaId) {
        throw new Error('No fue posible resolver la ruta origen-destino.');
      }

      const creado = await agregarProgramaciones({
        movimiento_id: fila.movimientoId,
        fecha: fila.fecha,
        bl: fila.booking,
        contenedor: fila.contenedor || '',
        ruta_id: rutaId,
        vehiculo_id: fila.vehiculoId,
        ...(fila.conductorId ? { conductor_id: fila.conductorId } : {}),
        ...(otrosFila.length > 0
          ? {
            vehiculos_recogida: otrosFila.map((o) => ({
              vehiculo_id: o.vehiculoId,
              conductor_id: o.conductorId,
              observacion: String(o.observacion).trim(),
            })),
          }
          : {}),
        semana: fila.semana || '',
        activo: true,
      });
      const programacionId = creado?.data?.id || creado?.id;
      if (!programacionId) {
        throw new Error('La programacion se creo pero no se pudo obtener su id.');
      }

      for (const p of fila.productos) {
        if (!(Number(p.cajas) > 0)) continue;
        const combo = (combos || []).find((c) => normalizarComparacion(c.nombre) === normalizarComparacion(p.producto));
        if (!combo) {
          console.warn(`No se encontro el producto "${p.producto}" en el catalogo de combos; se omite en productos_viajes.`);
          continue;
        }
        await agregarProductosViaje({
          programacion_id: programacionId,
          producto_id: combo.id,
          cantidad: p.cajas,
          unidad_de_medida: 'cajas',
          activo: true,
        });
      }

      if (serialesFila.length > 0) {
        const usuario = getStoredUser() || {};
        await crearProgramacionSerialesMasivo(serialesFila.map((s) => ({
          programacion_id: programacionId,
          bag_pack: String(s.value).trim(),
          id_contenedor: null,
          fecha_uso: fila.fecha,
          semana: fila.semana || '',
          id_usuario: usuario?.id,
          motivo_de_uso: MOTIVO_PROGRAMADOR,
        })));
      }

      eliminarFila(fila.id);
      onEnviado?.();
      setAlert({ active: true, mensaje: 'Movimiento enviado al Programador.', color: 'success', autoClose: true });
    } catch (error) {
      console.error('Error al enviar la fila del borrador a Programador:', error);
      window.alert(error?.message || 'No fue posible enviar este movimiento al Programador.');
    } finally {
      setEnviandoFilaId(null);
    }
  };

  return (
    <>
      <span className="d-inline-flex align-items-center gap-2">
        <Button variant="light" size="sm" style={{ width: '8rem', padding: '.15rem .4rem', fontSize: '.8rem', borderRadius: '.15rem' }} onClick={abrirSelectorSemana}>
          Sugerir transporte
        </Button>
        {sugeridoBorrador.length > 0 && (
          <Button
            variant="warning"
            size="sm"
            style={{ width: '8rem', padding: '.15rem .4rem', fontSize: '.8rem', borderRadius: '.15rem' }}
           
            title="Hay un borrador sin enviar guardado en este equipo"
            onClick={() => { onRefrescarCatalogos?.(); setShowSugeridoModal(true); }}
          >
            Borrador ({sugeridoBorrador.length})
          </Button>
        )}
        {isSuperAdmin && (
          <Button variant="link" size="sm" className="text-white p-1 border-0 shadow-none lh-1" onClick={abrirConfig} title="Configurar movimientos" aria-label="Configurar movimientos">
            <FaCog size={16} />
          </Button>
        )}
      </span>

      <Modal show={showConfigModal} onHide={() => setShowConfigModal(false)} centered size="lg">
        <Modal.Header closeButton>
          <Modal.Title>Movimiento por proceso de empaque</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p className="text-muted small">
            Relacione un proceso de empaque con un movimiento de vehiculo para el sugerido de transporte.
            Donde queda la finca del proceso (origen o destino) depende de como este configurado ese
            movimiento en Maestros &gt; Tipos de Movimiento (campo &quot;Finca en&quot;).
          </p>
          {draftMovimientos.length === 0 && (
            <p className="text-muted small">Aun no hay relaciones configuradas.</p>
          )}
          {draftMovimientos.map((item, idx) => (
            <div className="row g-2 mb-2 align-items-center" key={idx}>
              <div className="col-5">
                <Form.Select
                  value={item.proceso}
                  onChange={(e) => {
                    const nuevo = [...draftMovimientos];
                    nuevo[idx] = { ...nuevo[idx], proceso: e.target.value };
                    setDraftMovimientos(nuevo);
                  }}
                >
                  <option value="">Proceso de empaque...</option>
                  {PROCESOS_OPCIONES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </Form.Select>
              </div>
              <div className="col-5">
                <Form.Select
                  value={item.movimiento_id || ''}
                  onChange={(e) => {
                    const nuevo = [...draftMovimientos];
                    nuevo[idx] = { ...nuevo[idx], movimiento_id: e.target.value };
                    setDraftMovimientos(nuevo);
                  }}
                >
                  <option value="">Movimiento...</option>
                  {(tiposMovimiento || []).map((m) => (
                    <option key={m.id} value={m.id}>{m.movimiento}</option>
                  ))}
                </Form.Select>
              </div>
              <div className="col-2 text-end">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger"
                  onClick={() => setDraftMovimientos(draftMovimientos.filter((_, i) => i !== idx))}
                >
                  <FaTrash />
                </button>
              </div>
            </div>
          ))}
          <div className="mt-3">
            <Button
              variant="outline-success"
              size="sm"
              onClick={() => setDraftMovimientos([...draftMovimientos, { proceso: '', movimiento_id: '' }])}
            >
              <FaPlus className="me-1" /> Agregar relacion
            </Button>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={() => setShowConfigModal(false)}>Cancelar</Button>
          <Button variant="primary" onClick={guardarConfig} disabled={guardandoConfig}>
            {guardandoConfig ? 'Guardando...' : 'Guardar'}
          </Button>
        </Modal.Footer>
      </Modal>

      <Modal show={showSemanaModal} onHide={() => setShowSemanaModal(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title>Sugerir transporte</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form.Group>
            <Form.Label>Semana de Programacion de Corte</Form.Label>
            <Form.Control
              list="sugerido-transporte-semanas"
              value={semanaSugerido}
              onChange={(e) => setSemanaSugerido(e.target.value)}
              placeholder="Escriba o elija una semana..."
              autoComplete="off"
            />
            <datalist id="sugerido-transporte-semanas">
              {semanas.map((s) => (
                <option key={s.id} value={s.consecutivo} />
              ))}
            </datalist>
          </Form.Group>
          <Form.Group className="mt-3">
            <Form.Label>Fecha (opcional)</Form.Label>
            <Form.Control
              type="date"
              value={fechaSugerido}
              onChange={(e) => setFechaSugerido(e.target.value)}
            />
            <Form.Text className="text-muted">
              Dejar vacio para sugerir toda la semana; elegir un dia para sugerir solo ese dia.
            </Form.Text>
          </Form.Group>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={() => setShowSemanaModal(false)}>Cancelar</Button>
          <Button variant="primary" onClick={generarSugerido} disabled={generandoSugerido}>
            {generandoSugerido ? 'Generando...' : 'Generar'}
          </Button>
        </Modal.Footer>
      </Modal>

      <datalist id="sugerido-transporte-productos">
        {(combos || []).map((c) => <option key={c.id} value={c.nombre} />)}
      </datalist>

      <style>{`.sugerido-transporte-modal.modal-dialog { max-width: 90vw; width: 90vw; }`}</style>
      <Modal
        show={showSugeridoModal}
        onHide={() => setShowSugeridoModal(false)}
        centered
        size="xl"
        dialogClassName="sugerido-transporte-modal"
      >
        <Modal.Header closeButton>
          <Modal.Title>
            Borrador de transporte sugerido
            {semanaSugerido ? ` - Semana ${semanaSugerido}` : ''}
            {fechaSugerido ? ` - ${fechaSugerido}` : ''}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {sugeridoBorrador.length === 0 ? (
            <div className="text-muted">No hay filas en el borrador.</div>
          ) : (
            <div className="table-responsive" style={{ maxHeight: '65vh', overflowY: 'auto' }}>
              <table
                className="table table-striped table-bordered table-sm text-center align-middle mb-0"
                style={{ whiteSpace: 'nowrap', fontSize: '0.8rem' }}
              >
                <thead
                  className="align-middle"
                  style={{ whiteSpace: 'nowrap', fontSize: '0.8rem', position: 'sticky', top: 0, zIndex: 2 }}
                >
                  <tr>
                    {[
                      ['fecha', 'Fecha'],
                      ['booking', 'Booking'],
                      ['movimiento', 'Movimiento'],
                      ['origen', 'Origen'],
                      ['destino', 'Destino'],
                      ['vehiculo', 'Vehiculo'],
                      ['conductor', 'Conductor'],
                      ['producto', 'Productos / Cajas'],
                      ['contenedor', 'Contenedor'],
                      ['seriales', 'Seriales'],
                    ].map(([campo, titulo]) => (
                      <th
                        key={campo}
                        className="text-custom-small text-center text-white bg-secondary"
                        style={campo === 'producto' ? { ...CELL_STYLE, whiteSpace: 'normal', minWidth: '170px' } : CELL_STYLE}
                      >
                        <div className="d-flex align-items-center justify-content-center gap-1">
                          <span>{titulo}</span>
                          {valoresPorColumna[campo] && (
                            <ExcelColumnFilter
                              valores={valoresPorColumna[campo]}
                              activo={filtrosBorrador[campo]}
                              onChange={(nuevoSet) => actualizarFiltroColumna(campo, nuevoSet)}
                            />
                          )}
                        </div>
                      </th>
                    ))}
                    <th className="text-custom-small text-center text-white bg-secondary" style={CELL_STYLE}>
                      {Object.keys(filtrosBorrador).length > 0 && (
                        <button
                          type="button"
                          className="btn btn-sm btn-link text-white border-0 p-0"
                          title="Limpiar filtros"
                          onClick={limpiarFiltrosBorrador}
                        >
                          <FaTrash size={11} />
                        </button>
                      )}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sugeridoBorradorFiltrado.length === 0 && (
                    <tr>
                      <td colSpan={11} className="text-muted py-3">
                        Ninguna fila coincide con los filtros.
                      </td>
                    </tr>
                  )}
                  {gruposPorFinca.map(({ finca, filas }) => (
                    <React.Fragment key={`finca-${finca}`}>
                      <tr>
                        <td colSpan={11} className="text-start fw-semibold py-1" style={{ background: 'var(--bs-secondary-bg)', fontSize: '0.8rem' }}>
                          <FaMapMarkerAlt className="text-primary me-1" />
                          {finca}
                          <span className="text-muted fw-normal ms-2">{filas.length} linea(s)</span>
                          {(() => {
                            const lados = [...new Set(filas.map((f) => ubicacionFinca(f).lado).filter(Boolean))];
                            const malUbicadas = filas.filter((f) => !fincaBienUbicada(f, ubicacionFinca(f).lado)).length;
                            return (
                              <>
                                {lados.length > 0 && (
                                  <span className="text-muted fw-normal ms-2">
                                    · la finca va en {lados.map((l) => (l === 'destino' ? 'Destino' : 'Origen')).join(' / ')}
                                  </span>
                                )}
                                {malUbicadas > 0 && (
                                  <span className="text-danger fw-normal ms-2">
                                    <FaExclamationTriangle className="me-1" size={11} />
                                    {malUbicadas} linea(s) con la finca en el lugar equivocado
                                  </span>
                                )}
                              </>
                            );
                          })()}
                        </td>
                      </tr>
                  {filas.map((fila) => {
                    const { lado, motivo } = ubicacionFinca(fila);
                    const bien = fincaBienUbicada(fila, lado);
                    const resaltar = (campo) => {
                      if (lado !== campo || !fila.fincaLabel) return undefined;
                      return { boxShadow: `inset 0 0 0 2px var(--bs-${bien ? 'success' : 'danger'})`, borderRadius: 4 };
                    };
                    return (
                    <tr key={fila.id}>
                      <td style={{ ...CELL_STYLE, minWidth: '110px' }}>
                        <Form.Control
                          type="date"
                          size="sm"
                          className={COMPACT_INPUT_CLASS}
                          value={fila.fecha || ''}
                          onChange={(e) => actualizarFila(fila.id, 'fecha', e.target.value)}
                        />
                      </td>
                      <td style={{ ...CELL_STYLE, minWidth: '90px' }}>
                        <Form.Control
                          size="sm"
                          className={COMPACT_INPUT_CLASS}
                          value={fila.booking || ''}
                          onChange={(e) => actualizarFila(fila.id, 'booking', e.target.value)}
                        />
                      </td>
                      <td style={{ ...CELL_STYLE, minWidth: '110px' }}>
                        <Form.Select
                          size="sm"
                          className={`${COMPACT_INPUT_CLASS} ${!fila.movimientoId ? 'border-danger' : ''}`}
                          value={fila.movimientoId || ''}
                          onChange={(e) => cambiarMovimientoFila(fila.id, e.target.value)}
                        >
                          <option value="">Sin mapear...</option>
                          {(tiposMovimiento || []).map((m) => (
                            <option key={m.id} value={m.id}>{m.movimiento}</option>
                          ))}
                        </Form.Select>
                      </td>
                      <td style={{ ...CELL_STYLE, minWidth: '110px' }}>
                        <Form.Select
                          size="sm"
                          className={COMPACT_INPUT_CLASS}
                          style={resaltar('origen')}
                          title={lado === 'origen' ? `Aqui va la finca ${fila.fincaLabel}. ${motivo}` : undefined}
                          value={fila.origenId || ''}
                          onChange={(e) => {
                            const ubicacion = (ubicaciones || []).find((u) => String(u.id) === e.target.value);
                            actualizarFila(fila.id, 'origenId', e.target.value);
                            actualizarFila(fila.id, 'origen', ubicacion?.ubicacion || '');
                          }}
                        >
                          <option value="">{fila.origen || 'Elegir...'}</option>
                          {(ubicaciones || []).map((u) => (
                            <option key={u.id} value={u.id}>{u.ubicacion}</option>
                          ))}
                        </Form.Select>
                      </td>
                      <td style={{ ...CELL_STYLE, minWidth: '110px' }}>
                        <Form.Select
                          size="sm"
                          className={COMPACT_INPUT_CLASS}
                          style={resaltar('destino')}
                          title={lado === 'destino' ? `Aqui va la finca ${fila.fincaLabel}. ${motivo}` : undefined}
                          value={fila.destinoId || ''}
                          onChange={(e) => {
                            const ubicacion = (ubicaciones || []).find((u) => String(u.id) === e.target.value);
                            actualizarFila(fila.id, 'destinoId', e.target.value);
                            actualizarFila(fila.id, 'destino', ubicacion?.ubicacion || '');
                          }}
                        >
                          <option value="">{fila.destino || 'Elegir...'}</option>
                          {(ubicaciones || []).map((u) => (
                            <option key={u.id} value={u.id}>{u.ubicacion}</option>
                          ))}
                        </Form.Select>
                      </td>
                      <td style={{ ...CELL_STYLE, minWidth: '90px' }}>
                        <div className="d-flex align-items-center gap-1">
                          <Form.Select
                            size="sm"
                            className={COMPACT_INPUT_CLASS}
                            value={fila.vehiculoId || ''}
                            onChange={(e) => {
                              const vehiculo = (vehiculos || []).find((v) => String(v.id) === e.target.value);
                              actualizarFila(fila.id, 'vehiculoId', e.target.value);
                              actualizarFila(fila.id, 'vehiculo', vehiculo?.placa || '');
                            }}
                          >
                            <option value="">Elegir...</option>
                            {(vehiculos || []).map((v) => (
                              <option key={v.id} value={v.id}>{v.placa}</option>
                            ))}
                          </Form.Select>
                          {(fila.otrosVehiculos || []).length === 0 && (
                            <button type="button" className="btn btn-sm btn-outline-secondary border-0 p-0" title="Agregar otro vehiculo" onClick={() => agregarOtroVehiculo(fila.id)}>
                              <FaPlus size={11} />
                            </button>
                          )}
                        </div>
                        {(fila.otrosVehiculos || []).map((o, index, lista) => (
                          <div key={o.id} className="d-flex align-items-center gap-1 mt-1">
                            <Form.Select
                              size="sm"
                              className={`${COMPACT_INPUT_CLASS} ${!o.vehiculoId ? 'border-danger' : ''}`}
                              value={o.vehiculoId || ''}
                              onChange={(e) => {
                                const vehiculo = (vehiculos || []).find((v) => String(v.id) === e.target.value);
                                actualizarOtroVehiculo(fila.id, o.id, { vehiculoId: e.target.value, vehiculo: vehiculo?.placa || '' });
                              }}
                            >
                              <option value="">Otro vehiculo...</option>
                              {(vehiculos || []).map((v) => (
                                <option key={v.id} value={v.id}>{v.placa}</option>
                              ))}
                            </Form.Select>
                            <button type="button" className="btn btn-sm btn-outline-danger border-0 p-0" title="Quitar vehiculo" onClick={() => eliminarOtroVehiculo(fila.id, o.id)}>
                              <FaMinus size={11} />
                            </button>
                            {index === lista.length - 1 && (
                              <button type="button" className="btn btn-sm btn-outline-secondary border-0 p-0" title="Agregar otro vehiculo" onClick={() => agregarOtroVehiculo(fila.id)}>
                                <FaPlus size={11} />
                              </button>
                            )}
                          </div>
                        ))}
                      </td>
                      <td style={{ ...CELL_STYLE, minWidth: '130px' }}>
                        <Form.Select
                          size="sm"
                          className={COMPACT_INPUT_CLASS}
                          value={fila.conductorId || ''}
                          onChange={(e) => {
                            const conductor = (conductores || []).find((c) => String(c.id) === e.target.value);
                            actualizarFila(fila.id, 'conductorId', e.target.value);
                            actualizarFila(fila.id, 'conductor', conductor?.conductor || '');
                          }}
                        >
                          <option value="">Elegir...</option>
                          {(conductores || []).map((c) => (
                            <option key={c.id} value={c.id}>{c.conductor}</option>
                          ))}
                        </Form.Select>
                        {/* Conductor y observacion (obligatorios) de cada otro vehiculo, en la misma fila que su placa. */}
                        {(fila.otrosVehiculos || []).map((o) => (
                          <div key={o.id} className="d-flex align-items-center gap-1 mt-1">
                            <Form.Select
                              size="sm"
                              className={`${COMPACT_INPUT_CLASS} ${!o.conductorId ? 'border-danger' : ''}`}
                              value={o.conductorId || ''}
                              onChange={(e) => {
                                const conductor = (conductores || []).find((c) => String(c.id) === e.target.value);
                                actualizarOtroVehiculo(fila.id, o.id, { conductorId: e.target.value, conductor: conductor?.conductor || '' });
                              }}
                            >
                              <option value="">Conductor...</option>
                              {(conductores || []).map((c) => (
                                <option key={c.id} value={c.id}>{c.conductor}</option>
                              ))}
                            </Form.Select>
                            <Form.Control
                              size="sm"
                              className={`${COMPACT_INPUT_CLASS} ${!String(o.observacion || '').trim() ? 'border-danger' : ''}`}
                              style={{ minWidth: '120px', fontSize: '0.75rem' }}
                              placeholder="Observacion *"
                              value={o.observacion || ''}
                              onChange={(e) => actualizarOtroVehiculo(fila.id, o.id, { observacion: e.target.value })}
                            />
                          </div>
                        ))}
                      </td>
                      <td style={{ ...CELL_STYLE, whiteSpace: 'normal', textAlign: 'left' }}>
                        {fila.productos.map((p, index) => (
                          <div key={index} className="d-flex gap-1 mb-1 align-items-center">
                            <input
                              list="sugerido-transporte-productos"
                              value={p.producto}
                              onChange={(e) => actualizarProducto(fila.id, index, 'producto', e.target.value)}
                              placeholder="Producto..."
                              title={p.producto}
                              className="form-control form-control-sm text-center rounded-0 border-0 bg-transparent px-1"
                              style={{ maxWidth: '130px', fontSize: '0.75rem' }}
                            />
                            <input
                              type="number"
                              value={p.cajas}
                              onChange={(e) => actualizarProducto(fila.id, index, 'cajas', Number(e.target.value))}
                              className="form-control form-control-sm text-center rounded-0 border-0 bg-transparent px-1"
                              style={{ maxWidth: '70px', fontSize: '0.75rem' }}
                            />
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger border-0"
                              title="Quitar producto"
                              onClick={() => eliminarProducto(fila.id, index)}
                            >
                              <FaMinus size={11} />
                            </button>
                            {index === fila.productos.length - 1 && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary border-0"
                                title="Agregar producto"
                                onClick={() => agregarProducto(fila.id)}
                              >
                                <FaPlus size={11} />
                              </button>
                            )}
                          </div>
                        ))}
                        {fila.productos.length === 0 && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary border-0"
                            title="Agregar producto"
                            onClick={() => agregarProducto(fila.id)}
                          >
                            <FaPlus size={11} />
                          </button>
                        )}
                      </td>
                      <td style={{ ...CELL_STYLE, minWidth: '100px' }}>
                        <Form.Control
                          size="sm"
                          className={COMPACT_INPUT_CLASS}
                          value={fila.contenedor || ''}
                          onChange={(e) => actualizarFila(fila.id, 'contenedor', e.target.value)}
                          disabled={!fila.requiereContenedor}
                        />
                      </td>
                      <td style={{ ...CELL_STYLE, whiteSpace: 'normal', textAlign: 'left', minWidth: '230px' }}>
                        {(fila.seriales || []).map((serial) => (
                          <div key={serial.id} className="d-flex gap-1 mb-1 align-items-center">
                            <Form.Select
                              size="sm"
                              className={COMPACT_INPUT_CLASS}
                              style={{ maxWidth: '110px', fontSize: '0.75rem' }}
                              value={serial.cons_producto || ''}
                              onChange={(e) => actualizarSerial(fila.id, serial.id, { cons_producto: e.target.value })}
                            >
                              <option value="">Articulo...</option>
                              {articulosSerial.map((a) => (
                                <option key={a.consecutivo || a.id} value={a.consecutivo}>{a.name}</option>
                              ))}
                            </Form.Select>
                            <Form.Control
                              size="sm"
                              className={COMPACT_INPUT_CLASS}
                              style={{ maxWidth: '100px', fontSize: '0.75rem' }}
                              placeholder="Serial"
                              value={serial.value || ''}
                              onChange={(e) => actualizarSerial(fila.id, serial.id, { value: e.target.value })}
                            />
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger border-0"
                              title="Quitar serial"
                              onClick={() => eliminarSerial(fila.id, serial.id)}
                            >
                              <FaMinus size={11} />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary border-0"
                          title="Agregar serial"
                          onClick={() => agregarSerial(fila.id)}
                        >
                          <FaPlus size={11} />
                        </button>
                      </td>
                      <td style={CELL_STYLE} className="text-nowrap">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-success border-0 me-1"
                          title="Enviar al Programador"
                          disabled={enviandoFilaId === fila.id}
                          onClick={() => enviarFila(fila)}
                        >
                          <FaPaperPlane />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary border-0 me-1"
                          title="Duplicar fila"
                          onClick={() => duplicarFila(fila)}
                        >
                          <FaCopy />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger border-0"
                          title="Eliminar fila"
                          onClick={() => eliminarFila(fila.id)}
                        >
                          <FaTrash />
                        </button>
                      </td>
                    </tr>
                    );
                  })}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Modal.Body>
        <Modal.Footer>
          <span className="me-auto small text-muted">
            El borrador se guarda solo en este equipo hasta que lo envie o lo descarte.
          </span>
          {sugeridoBorrador.length > 0 && semanaSugerido && (
            <Button variant="outline-primary" size="sm" onClick={generarSugerido} disabled={generandoSugerido}
              title="Vuelve a armar el borrador con la Programacion de Corte actual (puede conservar lo ya asignado)">
              {generandoSugerido ? 'Regenerando...' : 'Regenerar'}
            </Button>
          )}
          {sugeridoBorrador.length > 0 && (
            <Button variant="outline-danger" size="sm" onClick={descartarBorrador}>Descartar borrador</Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => setShowSugeridoModal(false)}>Cerrar</Button>
        </Modal.Footer>
      </Modal>
    </>
  );
}
