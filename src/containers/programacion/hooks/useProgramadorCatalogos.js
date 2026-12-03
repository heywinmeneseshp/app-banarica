import { useCallback, useEffect, useRef, useState } from 'react';
import { listarUbicaciones } from '@services/api/ubicaciones';
import { listarConductores } from '@services/api/conductores';
import { listarVehiculo } from '@services/api/vehiculos';
import { listarTransportadoras } from '@services/api/transportadoras';
import { catalogoEmbarques } from '@services/api/embarques';
import { listarCombos } from '@services/api/combos';
import { listartipoMovimientoVehiculos } from '@services/api/tipoMovimientoVehiculos';
import { encontrarModulo } from '@services/api/configuracion';
import { filtrarProductos } from '@services/api/productos';
import { getStoredUser, getStoredTransporters } from '@utils/session';
import {
  ROL_SUPER_ADMIN,
  INSUMOS_PROGRAMADOR_MODULE_PREFIX,
  EVIDENCIAS_DRIVE_MODULE,
  DEFAULT_EVIDENCIAS_DRIVE_FOLDER_ID,
  DIAS_EDICION_HORAS_MODULE,
  DEFAULT_DIAS_EDICION_HORAS,
  parseVehiculosSinCombustible,
  parseEvidenciasDriveFolderId,
  parseInsumosConfig,
  parseDiasEdicionHoras,
} from '../programadorUtils';

export function useProgramadorCatalogos({ setAlert }) {
  const [catalogsReady, setCatalogsReady] = useState(false);
  const [ubicaciones, setUbicaciones] = useState([]);
  const [conductores, setConductores] = useState([]);
  const [vehiculos, setVehiculos] = useState([]);
  const [embarques, setEmbarques] = useState([]);
  const [combos, setCombos] = useState([]);
  const [tiposMovimiento, setTiposMovimiento] = useState([]);
  const [vehiculosSinCombustible, setVehiculosSinCombustible] = useState([]);
  const [configuracionInsumos, setConfiguracionInsumos] = useState([]);
  const [evidenciasDriveFolderId, setEvidenciasDriveFolderId] = useState(DEFAULT_EVIDENCIAS_DRIVE_FOLDER_ID);
  const [diasEdicionHoras, setDiasEdicionHoras] = useState(DEFAULT_DIAS_EDICION_HORAS);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [canActualizarPendientes, setCanActualizarPendientes] = useState(false);
  const [canEditarProgramador, setCanEditarProgramador] = useState(false);
  const [canNuevoMovimiento, setCanNuevoMovimiento] = useState(false);
  const [canVerCarpetaDrive, setCanVerCarpetaDrive] = useState(false);
  const [transportadoras, setTransportadoras] = useState([]);
  const [currentUsername, setCurrentUsername] = useState('');

  // Vuelve a pedir conductores y vehiculos (con el mismo filtro por
  // transportadora del usuario) para que los recien creados aparezcan sin
  // recargar la pagina. Se llama al volver a la pestana, al abrir "Nuevo
  // movimiento" y al abrir el sugerido de transporte.
  const ultimaActualizacionPersonas = useRef(0);
  const refrescarConductoresVehiculos = useCallback(async ({ forzar = false } = {}) => {
    const ahora = Date.now();
    if (!forzar && ahora - ultimaActualizacionPersonas.current < 3000) return;
    ultimaActualizacionPersonas.current = ahora;
    try {
      const usuario = getStoredUser() || {};
      const superAdmin = usuario?.id_rol === ROL_SUPER_ADMIN;
      const [nuevosConductores, nuevosVehiculos] = await Promise.all([listarConductores(), listarVehiculo()]);
      const transportadoraIdSet = new Set((superAdmin ? [] : getStoredTransporters()).map((t) => String(t.id)));
      const filtrar = !superAdmin && transportadoraIdSet.size > 0;
      const conductoresFiltrados = filtrar
        ? (nuevosConductores || []).filter((c) => (c.transportadoras_ids?.length ? c.transportadoras_ids : [c.cons_transportadora]).some((t) => transportadoraIdSet.has(String(t))))
        : (nuevosConductores || []);
      const vehiculosFiltrados = filtrar
        ? (nuevosVehiculos || []).filter((v) => transportadoraIdSet.has(String(v.transportadoraId)))
        : (nuevosVehiculos || []);
      setConductores([...conductoresFiltrados].sort((a, b) => String(a.conductor).localeCompare(String(b.conductor))));
      setVehiculos([...vehiculosFiltrados].sort((a, b) => String(a.placa).localeCompare(String(b.placa))));
    } catch (error) {
      console.warn('No fue posible refrescar conductores y vehiculos:', error);
    }
  }, []);

  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === 'visible') refrescarConductoresVehiculos();
    };
    window.addEventListener('focus', alVolver);
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      window.removeEventListener('focus', alVolver);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, [refrescarConductoresVehiculos]);

  useEffect(() => {
    const cargarCatalogos = async () => {
      try {
        const usuario = getStoredUser() || {};
        setCurrentUsername(usuario?.username || '');
        const superAdmin = usuario?.id_rol === ROL_SUPER_ADMIN;
        setIsSuperAdmin(superAdmin);

        const transportadorasDisponibles = superAdmin
          ? (await listarTransportadoras()) || []
          : getStoredTransporters();
        setTransportadoras(transportadorasDisponibles);

        const requests = [
          listarUbicaciones(),
          listarConductores(),
          listarVehiculo(),
          catalogoEmbarques(),
          listarCombos(),
          listartipoMovimientoVehiculos(),
          encontrarModulo('Programador_combustible'),
          encontrarModulo(EVIDENCIAS_DRIVE_MODULE).catch(() => []),
          encontrarModulo(`${INSUMOS_PROGRAMADOR_MODULE_PREFIX}${usuario?.username || ''}`).catch(() => []),
          encontrarModulo(DIAS_EDICION_HORAS_MODULE).catch(() => []),
        ];

        if (!superAdmin && usuario?.username) {
          requests.push(encontrarModulo(usuario.username));
        }

        const [
          newUbicaciones, newConductores, newVehiculos, newEmbarques,
          newCombos, newTiposMovimiento, configProgramador, driveConfig,
          insumosConfig, diasEdicionHorasConfig, userConfig,
        ] = await Promise.all(requests);

        const insumosConsecutivos = parseInsumosConfig(insumosConfig);
        const insumos = insumosConsecutivos.length
          ? await filtrarProductos({ producto: { consecutivo: insumosConsecutivos } })
          : [];

        const transportadoraIdSet = new Set(transportadorasDisponibles.map((t) => String(t.id)));
        const filtrarPorTransportadora = !superAdmin && transportadoraIdSet.size > 0;

        const conductoresFiltrados = filtrarPorTransportadora
          ? (newConductores || []).filter((c) => (c.transportadoras_ids?.length ? c.transportadoras_ids : [c.cons_transportadora]).some((t) => transportadoraIdSet.has(String(t))))
          : (newConductores || []);

        const vehiculosFiltrados = filtrarPorTransportadora
          ? (newVehiculos || []).filter((v) => transportadoraIdSet.has(String(v.transportadoraId)))
          : (newVehiculos || []);

        setUbicaciones(newUbicaciones || []);
        setConductores(conductoresFiltrados.sort((a, b) => String(a.conductor).localeCompare(String(b.conductor))));
        setVehiculos(vehiculosFiltrados.sort((a, b) => String(a.placa).localeCompare(String(b.placa))));
        setEmbarques(newEmbarques || []);
        setCombos(newCombos || []);
        setTiposMovimiento(newTiposMovimiento || []);
        setConfiguracionInsumos(
          insumosConsecutivos
            .map((consecutivo) => (insumos || []).find((item) => String(item?.consecutivo) === String(consecutivo)))
            .filter(Boolean)
        );
        setVehiculosSinCombustible(parseVehiculosSinCombustible(configProgramador));
        setEvidenciasDriveFolderId(parseEvidenciasDriveFolderId(driveConfig));
        setDiasEdicionHoras(parseDiasEdicionHoras(diasEdicionHorasConfig));

        if (superAdmin) {
          setCanActualizarPendientes(true);
          setCanEditarProgramador(true);
          setCanVerCarpetaDrive(true);
          setCanNuevoMovimiento(true);
        } else {
          let botones = [];
          try {
            const detalles = JSON.parse(userConfig?.[0]?.detalles || '{}');
            botones = Array.isArray(detalles?.botones) ? detalles.botones : [];
          } catch {
            botones = [];
          }
          setCanActualizarPendientes(botones.includes('programador_actualizar_pendientes'));
          setCanEditarProgramador(botones.includes('programador_edicion'));
          setCanVerCarpetaDrive(botones.includes('evidencias_ver_carpeta_drive'));
          setCanNuevoMovimiento(botones.includes('programador_nuevo_movimiento'));
        }

        setCatalogsReady(true);
      } catch (error) {
        setAlert({
          active: true,
          mensaje: error.message || 'No fue posible cargar los datos de configuración.',
          color: 'danger',
          autoClose: true,
        });
      }
    };

    cargarCatalogos();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    catalogsReady,
    refrescarConductoresVehiculos,
    ubicaciones,
    conductores,
    vehiculos,
    embarques,
    combos,
    tiposMovimiento,
    vehiculosSinCombustible,
    configuracionInsumos,
    evidenciasDriveFolderId,
    isSuperAdmin,
    canActualizarPendientes,
    canEditarProgramador,
    canVerCarpetaDrive,
    canNuevoMovimiento,
    transportadoras,
    currentUsername,
    diasEdicionHoras,
    setDiasEdicionHoras,
  };
}
