import { getAppBaseUrl } from "@utils/appUrl";

const API = process.env.NEXT_PUBLIC_API_URL;
const VERSION = process.env.NEXT_PUBLIC_API_VERSION;

const endPoints = {
    auth: { //Crear
        login: `${API}/api/${VERSION}/auth/login`,
        profile: `${API}/api/${VERSION}/auth/profile`,
        profileOf: (username) => `${API}/api/${VERSION}/auth/profile/${encodeURIComponent(username)}`,
        recoverPassword:
            process.env.NEXT_PUBLIC_AUTH_RECOVERY_URL || `${API}/api/${VERSION}/auth/recovery`,
        changePassword:
            process.env.NEXT_PUBLIC_AUTH_CHANGE_PASSWORD_URL ||
            `${API}/api/${VERSION}/auth/changePassword`,
        runPasswordPolicy:
            process.env.NEXT_PUBLIC_AUTH_PASSWORD_POLICY_URL ||
            `${API}/api/${VERSION}/auth/password-policy/run`,
    },
    formatos: {
        proforma: (semana) => `${API}/api/${VERSION}/formatos/proforma?semana=${encodeURIComponent(semana)}`,
        proformaColumnas: `${API}/api/${VERSION}/formatos/proforma/columnas`,
        proformaDrive: `${API}/api/${VERSION}/formatos/proforma/drive`,
        proformaAsignaciones: `${API}/api/${VERSION}/formatos/proforma/asignaciones`,
    },
    recepcionPuerto: `${API}/api/${VERSION}/recepcion-puerto`,
    pqr: `${API}/api/${VERSION}/pqr`,
    termografos: `${API}/api/${VERSION}/termografos`,
    informes: {
        exportado: (anho) => `${API}/api/${VERSION}/informes/exportado?anho=${encodeURIComponent(anho)}`,
    },
    asistente: {
        chat: `${API}/api/${VERSION}/asistente/chat`,
        estado: `${API}/api/${VERSION}/asistente/estado`,
    },
    usuarios: {
        list: `${API}/api/${VERSION}/usuarios`,
        findOne: (username) => `${API}/api/${VERSION}/usuarios/${username}`,
        pagination: (page, limit, username) => `${API}/api/${VERSION}/usuarios/paginar?page=${page}&limit=${limit}&username=${username}`,
        create: `${API}/api/${VERSION}/usuarios`,
        update: (username) => `${API}/api/${VERSION}/usuarios/${username}`,
        delete: (username) => `${API}/api/${VERSION}/usuarios/${username}`,
        regenerarPasswordLote: `${API}/api/${VERSION}/usuarios/regenerar-password-lote`,
        almacenes: {
            list: (username) => `${API}/api/${VERSION}/usuarios/almacen/${username}`,
            findByUsername: (username) => `${API}/api/${VERSION}/usuarios/almacen/${username}`,
            findUsersByAlamcen: (almacen) => `${API}/api/${VERSION}/usuarios/almacen/cons/${almacen}`,
            create: `${API}/api/${VERSION}/usuarios/almacen`,
            update: `${API}/api/${VERSION}/usuarios/almacen/actualizar`,
            delete: (username, almacen) => `${API}/api/${VERSION}/usuarios/almacen/${username}/${almacen}`
        },
        transportadoras: {
            list: (username) => `${API}/api/${VERSION}/usuarios/transportadora/${username}`,
            findByUsername: (username) => `${API}/api/${VERSION}/usuarios/transportadora/${username}`,
            findUsersByTransportadora: (transportadora) => `${API}/api/${VERSION}/usuarios/transportadora/cons/${transportadora}`,
            create: `${API}/api/${VERSION}/usuarios/transportadora`,
            update: `${API}/api/${VERSION}/usuarios/transportadora/actualizar`,
            delete: (username, transportadora) => `${API}/api/${VERSION}/usuarios/transportadora/${username}/${transportadora}`
        }
    },
    semanas: {
        list: `${API}/api/${VERSION}/semanas`,
        findOne: (id) => `${API}/api/${VERSION}/semanas/${id}`,
        filter: `${API}/api/${VERSION}/semanas/filter`,
        findAllByCategory: (category) => `${API}/api/${VERSION}/semanas/categoria/${category}`,
        create: `${API}/api/${VERSION}/productos`,
        update: (id) => `${API}/api/${VERSION}/semanas/${id}`,
        delete: (id) => `${API}/api/${VERSION}/semanas/${id}`,
        pagination: (page, limit, consecutivo) => `${API}/api/${VERSION}/semanas/paginar?offset=${page}&limit=${limit}&consecutivo=${consecutivo}`,
    },
    productos: {
        list: `${API}/api/${VERSION}/productos`,
        findOne: (id) => `${API}/api/${VERSION}/productos/${id}`,
        filter: `${API}/api/${VERSION}/productos/filter`,
        findAllByCategory: (category) => `${API}/api/${VERSION}/productos/categoria/${category}`,
        create: `${API}/api/${VERSION}/productos`,
        pagination: (page, limit, name) => `${API}/api/${VERSION}/productos/paginar?page=${page}&limit=${limit}&name=${name}`,
        update: (id) => `${API}/api/${VERSION}/productos/${id}`,
        delete: (id) => `${API}/api/${VERSION}/productos/${id}`,
    },
    combos: {
        list: `${API}/api/${VERSION}/combos`,
        findOne: (id) => `${API}/api/${VERSION}/combos/${id}`,
        listAsembled: `${API}/api/${VERSION}/combos/listar`,
        findOneAsembled: (id) => `${API}/api/${VERSION}/combos/listar/${id}`,
        pagination: (page, limit, nombre) => `${API}/api/${VERSION}/combos/paginar?page=${page}&limit=${limit}&nombre=${nombre}`,
        create: `${API}/api/${VERSION}/combos`,
        assemble: `${API}/api/${VERSION}/combos/listar`,
        update: (id) => `${API}/api/${VERSION}/combos/${id}`,
        delete: (id) => `${API}/api/${VERSION}/combos/${id}`,
        bulkCreate: `${API}/api/${VERSION}/combos/masivo`,
        bulkUpdate: `${API}/api/${VERSION}/combos/masivo-actualizar`,
    },
    categorias: {
        list: `${API}/api/${VERSION}/categorias`,
        findOne: (id) => `${API}/api/${VERSION}/categorias/${id}`,
        pagination: (page, limit, nombre) => `${API}/api/${VERSION}/categorias/paginar?page=${page}&limit=${limit}&nombre=${nombre}`,
        create: `${API}/api/${VERSION}/categorias/`,
        update: (id) => `${API}/api/${VERSION}/categorias/${id}`,
        delete: (id) => `${API}/api/${VERSION}/categorias/${id}`,
        bulkCreate: `${API}/api/${VERSION}/categorias/masivo`,
        bulkUpdate: `${API}/api/${VERSION}/categorias/masivo-actualizar`,
    },
    proveedores: {
        list: `${API}/api/${VERSION}/proveedores`,
        findOne: (id) => `${API}/api/${VERSION}/proveedores/${id}`,
        create: `${API}/api/${VERSION}/proveedores`,
        pagination: (page, limit, nombre) => `${API}/api/${VERSION}/proveedores/paginar?page=${page}&limit=${limit}&nombre=${nombre}`,
        update: (id) => `${API}/api/${VERSION}/proveedores/${id}`,
        delete: (id) => `${API}/api/${VERSION}/proveedores/${id}`,
    },
    almacenes: {
        list: `${API}/api/${VERSION}/almacenes`,
        findOne: (id) => `${API}/api/${VERSION}/almacenes/${id}`,
        pagination: (page, limit, almacen) => `${API}/api/${VERSION}/almacenes/paginar?page=${page}&limit=${limit}&almacen=${almacen}`,
        create: `${API}/api/${VERSION}/almacenes`,
        update: (id) => `${API}/api/${VERSION}/almacenes/${id}`,
        delete: (id) => `${API}/api/${VERSION}/almacenes/${id}`,
        bulkCreate: `${API}/api/${VERSION}/almacenes/masivo`,
        bulkUpdate: `${API}/api/${VERSION}/almacenes/masivo-actualizar`,
    },
    transportadoras: {
        list: `${API}/api/${VERSION}/transportadoras`,
        findOne: (id) => `${API}/api/${VERSION}/transportadoras/${id}`,
        pagination: (page, limit, nombre) => `${API}/api/${VERSION}/transportadoras/paginar?page=${page}&limit=${limit}&nombre=${nombre}`,
        create: `${API}/api/${VERSION}/transportadoras`,
        update: (id) => `${API}/api/${VERSION}/transportadoras/${id}`,
        delete: (id) => `${API}/api/${VERSION}/transportadoras/${id}`,
    },
    conductores: { //Crear
        list: `${API}/api/${VERSION}/conductores`,
        findOne: (id) => `${API}/api/${VERSION}/conductores/${id}`,
        pagination: (page, limit, nombre, transportadoraId = '') => `${API}/api/${VERSION}/conductores/paginar?page=${page}&limit=${limit}&nombre=${nombre}&transportadoraId=${transportadoraId}`,
        create: `${API}/api/${VERSION}/conductores`,
        update: (id) => `${API}/api/${VERSION}/conductores/${id}`,
        delete: (id) => `${API}/api/${VERSION}/conductores/${id}`
    },
    stock: {
        list: `${API}/api/${VERSION}/stock`,
        filter: `${API}/api/${VERSION}/stock/filter`,
        findOneAlmacen: (cons_almacen) => `${API}/api/${VERSION}/stock/filter/${cons_almacen}`,
        findOneProductInAll: (cons_producto) => `${API}/api/${VERSION}/stock/filter/product/${cons_producto}`,
        filterAlmacenAndProduct: (cons_almacen, cons_producto) => `${API}/api/${VERSION}/stock/filter/${cons_almacen}/${cons_producto}`,
        export: `${API}/api/${VERSION}/stock/export`,
        pagination: (page, limit) => `${API}/api/${VERSION}/stock/paginar?page=${page}&limit=${limit}`,
        create: `${API}/api/${VERSION}/stock`,
        update: (cons_almacen, cons_producto) => `${API}/api/${VERSION}/stock/${cons_almacen}/${cons_producto}`,
        delete: (cons_almacen, cons_producto) => `${API}/api/${VERSION}/stock/${cons_almacen}/${cons_producto}`,
        add: (cons_almacen, cons_producto) => `${API}/api/${VERSION}/stock/sumar/${cons_almacen}/${cons_producto}`,
        subtract: (cons_almacen, cons_producto) => `${API}/api/${VERSION}/stock/restar/${cons_almacen}/${cons_producto}`,
        enable: (cons_almacen, cons_producto) => `${API}/api/${VERSION}/stock/habilitar/${cons_almacen}/${cons_producto}`,
        actualizar: (cons_almacen, cons_producto) => `${API}/api/${VERSION}/stock/actualizar/${cons_almacen}/${cons_producto}`,
        disponible: (cons_almacen, cons_producto) => `${API}/api/${VERSION}/stock/disponible/${cons_almacen}/${cons_producto}`,
    },
    pedidos: {
        list: `${API}/api/${VERSION}/pedidos`,
        findOneAlmacen: (cons_almacen) => `${API}/api/${VERSION}/pedidos/filter/${cons_almacen}`,
        findOneProductInAll: (cons_producto) => `${API}/api/${VERSION}/pedidos/filter/product/${cons_producto}`,
        filterAlmacenAndProduct: (cons_almacen, cons_producto) => `${API}/api/${VERSION}/pedidos/filter/${cons_almacen}/${cons_producto}`,
        pagination: `${API}/api/${VERSION}/pedidos/paginar`,
        create: `${API}/api/${VERSION}/pedidos`,
        createTable: `${API}/api/${VERSION}/pedidos/listar`,
        findOneDocument: (consecutivo) => `${API}/api/${VERSION}/pedidos/listar/${consecutivo}`,
        updatePedido: (consecutivo) => `${API}/api/${VERSION}/pedidos/listar/${consecutivo}`,
        update: (cons_almacen, cons_producto) => `${API}/api/${VERSION}/pedidos/${cons_almacen}/${cons_producto}`,
        delete: (cons_almacen, cons_producto) => `${API}/api/${VERSION}/pedidos/${cons_almacen}/${cons_producto}`,
        add: (cons_almacen, cons_producto) => `${API}/api/${VERSION}/pedidos/sumar/${cons_almacen}/${cons_producto}`,
        subtract: (cons_almacen, cons_producto) => `${API}/api/${VERSION}/pedidos/restar/${cons_almacen}/${cons_producto}`,
        enable: (cons_almacen, cons_producto) => `${API}/api/${VERSION}/pedidos/habilitar/${cons_almacen}/${cons_producto}`,
    },
    recepcion: {
        list: `${API}/api/${VERSION}/recepcion`, //Listo
        findOne: (consecutivo) => `${API}/api/${VERSION}/recepcion/${consecutivo}`,
        pagination: (page, limit) => `${API}/api/${VERSION}/recepcion/paginar?page=${page}&limit=${limit}`,
        create: `${API}/api/${VERSION}/recepcion`,
        update: (id) => `${API}/api/${VERSION}/recepcion/${id}`,
        delete: (id) => `${API}/api/${VERSION}/recepcion/${id}`
    },
    historial: {
        list: `${API}/api/${VERSION}/historial-movimientos`, //Listo
        findOne: (consecutivo) => `${API}/api/${VERSION}/historial-movimientos/${consecutivo}`,
        filter: (consMovimiento) => `${API}/api/${VERSION}/historial-movimientos/filter?cons_movimiento=${consMovimiento}`,
        generalFilter: `${API}/api/${VERSION}/historial-movimientos/filter`,
        pagination: (page, limit) => `${API}/api/${VERSION}/historial-movimientos/paginar?page=${page}&limit=${limit}`,
        create: `${API}/api/${VERSION}/historial-movimientos`,
        update: (id) => `${API}/api/${VERSION}/historial-movimientos/${id}`,
        delete: (id) => `${API}/api/${VERSION}/historial-movimientos/${id}`
    },
    traslados: {
        list: `${API}/api/${VERSION}/traslados`, //Listo
        findOne: (consecutivo) => `${API}/api/${VERSION}/traslados/${consecutivo}`,
        filter: `${API}/api/${VERSION}/traslados/filter`,
        pagination: (page, limit) => `${API}/api/${VERSION}/traslados/paginar?page=${page}&limit=${limit}`,
        create: `${API}/api/${VERSION}/traslados`,
        execute: `${API}/api/${VERSION}/traslados/ejecutar`,
        crearPendiente: `${API}/api/${VERSION}/traslados/pendiente`,
        listarPendientes: (almacenes, tipo) => `${API}/api/${VERSION}/traslados/pendientes/listar?almacenes=${encodeURIComponent(almacenes)}&tipo=${tipo}`,
        contarPendientes: (almacenes) => `${API}/api/${VERSION}/traslados/pendientes/contar?almacenes=${encodeURIComponent(almacenes)}`,
        aceptar: (id) => `${API}/api/${VERSION}/traslados/${id}/aceptar`,
        rechazar: (id) => `${API}/api/${VERSION}/traslados/${id}/rechazar`,
        listarEvidencias: (id) => `${API}/api/${VERSION}/traslados/${id}/evidencias/listar`,
        listarArticulos: (id) => `${API}/api/${VERSION}/traslados/${id}/articulos/listar`,
        update: (id) => `${API}/api/${VERSION}/traslados/modificar/${id}`,
        delete: (id) => `${API}/api/${VERSION}/traslados/${id}`
    },
    movimientos: {
        list: `${API}/api/${VERSION}/movimientos`, //Listo
        findOne: (consecutivo) => `${API}/api/${VERSION}/movimientos/${consecutivo}`,
        document: `${API}/api/${VERSION}/movimientos/document`,
        pagination: (page, limit) => `${API}/api/${VERSION}/movimientos/paginar?page=${page}&limit=${limit}`,
        create: `${API}/api/${VERSION}/movimientos`,
        update: (id) => `${API}/api/${VERSION}/movimientos/${id}`,
        delete: (id) => `${API}/api/${VERSION}/movimientos/${id}`
    },
    notificaciones: {
        list: `${API}/api/${VERSION}/notificaciones`, //Listo
        findOne: (consecutivo) => `${API}/api/${VERSION}/notificaciones/${consecutivo}`,
        filter: `${API}/api/${VERSION}/notificaciones/filter`,
        pagination: (page, limit) => `${API}/api/${VERSION}/notificaciones/paginar?page=${page}&limit=${limit}`,
        create: `${API}/api/${VERSION}/notificaciones`,
        update: (id) => `${API}/api/${VERSION}/notificaciones/${id}`,
        delete: (id) => `${API}/api/${VERSION}/notificaciones/${id}`
    },
    avisos: {
        list: `${API}/api/${VERSION}/avisos`, //Listo
        findOne: (consecutivo) => `${API}/api/${VERSION}/avisos/${consecutivo}`,
        create: `${API}/api/${VERSION}/avisos`,
        update: (id) => `${API}/api/${VERSION}/avisos/${id}`,
        delete: (id) => `${API}/api/${VERSION}/avisos/${id}`
    },
    document: {
        pedido: `${API}/api/${VERSION}/documentos/pedido`,
        stock: (cons_almacen, cons_categoria) => `${getAppBaseUrl()}/Documento/Stock/${cons_almacen}?cons_categoria=${cons_categoria}`,
        movimientos: (consecutivo) => `${getAppBaseUrl()}/Documento/Movimiento/${consecutivo}`,
        traslados: (consecutivo) => `${getAppBaseUrl()}/Documento/Traslado/${consecutivo}`,
        barcodes: `${getAppBaseUrl()}/Documento/Barcodes`
    },
    seguridad: {
        listarProductos: `${API}/api/${VERSION}/seguridad/listar-articulos`,
        cobertura: `${API}/api/${VERSION}/seguridad/cobertura`,
        coberturaConfig: `${API}/api/${VERSION}/seguridad/cobertura/config`,
        coberturaProducto: `${API}/api/${VERSION}/seguridad/cobertura/producto`,
        sincronizarStock: `${API}/api/${VERSION}/seguridad/sincronizar-stock`,
        verificarSeriales: `${API}/api/${VERSION}/seguridad/verificar-seriales`,
        serialHistorial: `${API}/api/${VERSION}/seguridad/serial-historial`,
        coberturaPedidos: `${API}/api/${VERSION}/seguridad/cobertura/pedidos`,
        coberturaPedidosRecibido: `${API}/api/${VERSION}/seguridad/cobertura/pedidos/recibido`,
        coberturaProveedor: `${API}/api/${VERSION}/seguridad/cobertura/proveedor`,
        listarSeriales: `${API}/api/${VERSION}/seguridad/seriales`,
        listarUsuarios: `${API}/api/${VERSION}/seguridad/usuarios`,
        ActualizarSeriales: `${API}/api/${VERSION}/seguridad/actualizar-seriales`,
        ActualizarSerial: `${API}/api/${VERSION}/seguridad/actualizar-serial`,
        CargarSeriales: `${API}/api/${VERSION}/seguridad/cargar-seriales`,
        DeshacerCargaSeriales: `${API}/api/${VERSION}/seguridad/deshacer-carga-seriales`,
        encontrarSerial: `${API}/api/${VERSION}/seguridad/encontrar-serial`,
        inspeccionAntinarcoticos: `${API}/api/${VERSION}/seguridad/inspeccion-antinarcoticos`,
        aprobarInspeccionLleno: `${API}/api/${VERSION}/seguridad/aprobar-inspeccion-lleno`,
        rechazarInspeccionLleno: `${API}/api/${VERSION}/seguridad/rechazar-inspeccion-lleno`,
        usarSeriales: `${API}/api/${VERSION}/seguridad/usar-seriales`,
        corregirSerial: `${API}/api/${VERSION}/seguridad/corregir-serial`,
        corregirInspeccionContenedor: `${API}/api/${VERSION}/seguridad/corregir-inspeccion-contenedor`,
        inspeccionVacioMasivo: `${API}/api/${VERSION}/seguridad/inspeccion-vacio-masivo`,
        inspeccionVacio: `${API}/api/${VERSION}/seguridad/inspeccion-vacio`,
        revertirSerialesContenedor: `${API}/api/${VERSION}/seguridad/revertir-seriales-contenedor`,
        revertirSerialsMasivo: `${API}/api/${VERSION}/seguridad/revertir-masivo`,
        darDeBajaSerial: `${API}/api/${VERSION}/seguridad/dar-de-baja-serial`,
        transferirContenedor: `${API}/api/${VERSION}/seguridad/transferir-contenedor`
    },
    etiquetas: {
        crearEtiqueta: `${API}/api/${VERSION}/etiquetas`,
        encontrarEtiqueta: (consecutivo) => `${API}/api/${VERSION}/etiquetas/${consecutivo}`,
        listarEtiquetas: `${API}/api/${VERSION}/etiquetas`,
        actualizarEtiqueta: (consecutivo) => `${API}/api/${VERSION}/etiquetas/${consecutivo}`,
    },
    confi: {
        buscarModulo: (modulo) => `${API}/api/${VERSION}/confi/encontrar/${modulo}`,
        actualizarModulo: `${API}/api/${VERSION}/confi/actualizar`,
        encontrarEmpresa: `${API}/api/${VERSION}/empresa/1`,
        actualizarEmpresa: `${API}/api/${VERSION}/empresa/1`,
        encontrarEmail: `${API}/api/${VERSION}/confi/email`,
        actualizarEmail: `${API}/api/${VERSION}/confi/email`,
        exportarDb: `${API}/api/${VERSION}/confi/exportar-db`,
        importarDb: `${API}/api/${VERSION}/confi/importar-db`,
    },
    comunicados: {
        base: `${API}/api/${VERSION}/comunicados`,
        destinatarios: `${API}/api/${VERSION}/comunicados/destinatarios`,
        misMensajes: `${API}/api/${VERSION}/comunicados/mis-mensajes`,
    },
    llenadoPuerto: {
        registrar: `${API}/api/${VERSION}/llenado-puerto/registrar`,
        catalogos: (semanas) => `${API}/api/${VERSION}/llenado-puerto/catalogos${semanas ? `?semanas=${semanas}` : ''}`,
    },
    programacionCorte: {
        list: `${API}/api/${VERSION}/programacion-corte`,
        cargar: `${API}/api/${VERSION}/programacion-corte/cargar`,
        delete: (id) => `${API}/api/${VERSION}/programacion-corte/${id}`,
        comparativa: (semana) => `${API}/api/${VERSION}/programacion-corte/comparativa?semana=${encodeURIComponent(semana)}`,
        listadoRelacionado: (id) => `${API}/api/${VERSION}/programacion-corte/${id}/listado-relacionado`,
    },
    //TRANSPOTER
    ubicaciones: {
        list: `${API}/api/${VERSION}/ubicaciones`,
        findOne: (id) => `${API}/api/${VERSION}/ubicaciones/${id}`,
        pagination: (page, limit, item) => `${API}/api/${VERSION}/ubicaciones/paginar?page=${page}&limit=${limit}&item=${item}`,
        create: `${API}/api/${VERSION}/ubicaciones`,
        update: (id) => `${API}/api/${VERSION}/ubicaciones/${id}`,
        delete: (id) => `${API}/api/${VERSION}/ubicaciones/${id}`,
    },
    tipoMovimientoVehiculos: {
        list: `${API}/api/${VERSION}/tipoMovimientoVehiculos`,
        findOne: (id) => `${API}/api/${VERSION}/tipoMovimientoVehiculos/${id}`,
        pagination: (page, limit, item) => `${API}/api/${VERSION}/tipoMovimientoVehiculos/paginar?page=${page}&limit=${limit}&item=${item}`,
        create: `${API}/api/${VERSION}/tipoMovimientoVehiculos`,
        update: (id) => `${API}/api/${VERSION}/tipoMovimientoVehiculos/${id}`,
        delete: (id) => `${API}/api/${VERSION}/tipoMovimientoVehiculos/${id}`,
    },
    clientes: {
        list: `${API}/api/${VERSION}/clientes`,
        findOne: (id) => `${API}/api/${VERSION}/clientes/${id}`,
        pagination: (page, limit, item) => `${API}/api/${VERSION}/clientes/paginar?page=${page}&limit=${limit}&item=${item}`,
        create: `${API}/api/${VERSION}/clientes`,
        update: (id) => `${API}/api/${VERSION}/clientes/${id}`,
        delete: (id) => `${API}/api/${VERSION}/clientes/${id}`,
        bulkCreate: `${API}/api/${VERSION}/clientes/masivo`,
        bulkUpdate: `${API}/api/${VERSION}/clientes/masivo-actualizar`,
    },
    galonesPorRuta: {
        list: `${API}/api/${VERSION}/galonesPorRuta`,
        findOne: (id) => `${API}/api/${VERSION}/galonesPorRuta/${id}`,
        pagination: (page, limit, item) => `${API}/api/${VERSION}/cliengalonesPorRutates/paginar?page=${page}&limit=${limit}&item=${item}`,
        create: `${API}/api/${VERSION}/galonesPorRuta`,
        update: (id) => `${API}/api/${VERSION}/galonesPorRuta/${id}`,
        delete: (id) => `${API}/api/${VERSION}/galonesPorRuta/${id}`,
        consultar: `${API}/api/${VERSION}/galonesPorRuta/consultar`,
    },
    record_consumo: {
        list: `${API}/api/${VERSION}/record_consumo`,
        findOne: `${API}/api/${VERSION}/record_consumo/encontrar-uno`,
        pagination: (page, limit) => `${API}/api/${VERSION}/record_consumo/paginar?page=${page}&limit=${limit}`,
        create: `${API}/api/${VERSION}/record_consumo`,
        update: (id) => `${API}/api/${VERSION}/record_consumo/${id}`,
        delete: (id) => `${API}/api/${VERSION}/record_consumo/${id}`,
        consultarConsumo: `${API}/api/${VERSION}/record_consumo/sin-liquidar`,
        liquidar: `${API}/api/${VERSION}/record_consumo/liquidar`,
        previewLiquidacionRuta: `${API}/api/${VERSION}/record_consumo/preview-liquidacion-ruta`,
        liquidarRuta: `${API}/api/${VERSION}/record_consumo/liquidar-ruta`,
    },
    programaciones: {
        list: `${API}/api/${VERSION}/programaciones`,
        findOne: (id) => `${API}/api/${VERSION}/programaciones/${id}`,
        pagination: (page, limit) => `${API}/api/${VERSION}/programaciones/paginar?page=${page}&limit=${limit}`,
        vuce: `${API}/api/${VERSION}/programaciones/vuce`,
        vuceUsuarios: `${API}/api/${VERSION}/programaciones/vuce/usuarios`,
        vuceComparar: `${API}/api/${VERSION}/programaciones/vuce/comparar`,
        create: `${API}/api/${VERSION}/programaciones`,
        update: (id) => `${API}/api/${VERSION}/programaciones/${id}`,
        delete: (id) => `${API}/api/${VERSION}/programaciones/${id}`,
        bulkUpdate: `${API}/api/${VERSION}/programaciones/actualizar-masivo`,
        historial: (id) => `${API}/api/${VERSION}/programaciones/${id}/historial`,
        historialPaginar: (page, limit) => `${API}/api/${VERSION}/programaciones/historial/paginar?page=${page}&limit=${limit}`,
    },
    programacionSeriales: {
        list: `${API}/api/${VERSION}/programacion-seriales`,
        pagination: (page, limit) => `${API}/api/${VERSION}/programacion-seriales/paginar?page=${page}&limit=${limit}`,
        create: `${API}/api/${VERSION}/programacion-seriales`,
        bulkCreate: `${API}/api/${VERSION}/programacion-seriales/masivo`,
        update: (id) => `${API}/api/${VERSION}/programacion-seriales/${id}`,
        delete: (id) => `${API}/api/${VERSION}/programacion-seriales/${id}`,
        linkPending: `${API}/api/${VERSION}/programacion-seriales/vincular-contenedores`,
    },
    consumoRutaVehiculo: {
        list: `${API}/api/${VERSION}/consumoRutaVehiculo`,
        create: `${API}/api/${VERSION}/consumoRutaVehiculo`,
        update: (id) => `${API}/api/${VERSION}/consumoRutaVehiculo/${id}`,
        delete: (id) => `${API}/api/${VERSION}/consumoRutaVehiculo/${id}`,
    },
    rutas: {
        list: `${API}/api/${VERSION}/rutas`,
        findOne: (id) => `${API}/api/${VERSION}/rutas/${id}`,
        findWhere: `${API}/api/${VERSION}/rutas/buscar`,
        pagination: (page, limit, item) => `${API}/api/${VERSION}/rutas/paginar?page=${page}&limit=${limit}&item=${item}`,
        create: `${API}/api/${VERSION}/rutas`,
        update: (id) => `${API}/api/${VERSION}/rutas/${id}`,
        delete: (id) => `${API}/api/${VERSION}/rutas/${id}`,
    },
    vehiculos: {
        list: `${API}/api/${VERSION}/vehiculos`,
        findOne: (id) => `${API}/api/${VERSION}/vehiculos/${id}`,
        pagination: (page, limit, item, transportadoraId = '', includeUnassigned = false) => `${API}/api/${VERSION}/vehiculos/paginar?page=${page}&limit=${limit}&item=${item}&transportadoraId=${transportadoraId}&includeUnassigned=${includeUnassigned}`,
        create: `${API}/api/${VERSION}/vehiculos`,
        bulkCreate: `${API}/api/${VERSION}/vehiculos/masivo`,
        bulkUpdate: `${API}/api/${VERSION}/vehiculos/actualizar-masivo`,
        update: (id) => `${API}/api/${VERSION}/vehiculos/${id}`,
        delete: (id) => `${API}/api/${VERSION}/vehiculos/${id}`,
    },
    ProductosViaje: {
        list: `${API}/api/${VERSION}/productos-viaje`,
        findOne: (id) => `${API}/api/${VERSION}/productos-viaje/${id}`,
        findWhere: `${API}/api/${VERSION}/productos-viaje/buscar`,
        pagination: (page, limit) => `${API}/api/${VERSION}/productos-viaje/paginar?page=${page}&limit=${limit}`,
        create: `${API}/api/${VERSION}/productos-viaje`,
        update: (id) => `${API}/api/${VERSION}/productos-viaje/${id}`,
        delete: (id) => `${API}/api/${VERSION}/productos-viaje/${id}`,
    },
    categoriaVehiculos: {
        list: `${API}/api/${VERSION}/categoriaVehiculos`,
        findOne: (id) => `${API}/api/${VERSION}/categoriaVehiculos/${id}`,
        pagination: (page, limit, item) => `${API}/api/${VERSION}/categoriaVehiculos/paginar?page=${page}&limit=${limit}&item=${item}`,
        create: `${API}/api/${VERSION}/categoriaVehiculos`,
        update: (id) => `${API}/api/${VERSION}/categoriaVehiculos/${id}`,
        delete: (id) => `${API}/api/${VERSION}/categoriaVehiculos/${id}`,
        bulkCreate: `${API}/api/${VERSION}/categoriaVehiculos/masivo`,
        bulkUpdate: `${API}/api/${VERSION}/categoriaVehiculos/masivo-actualizar`,
    },
    tanqueo: {
        list: `${API}/api/${VERSION}/tanqueo`,
        findOne: (id) => `${API}/api/${VERSION}/tanqueo/${id}`,
        findAll: `${API}/api/${VERSION}/tanqueo/encontrar`,
        cargarCombustible: `${API}/api/${VERSION}/tanqueo/cargar-combustible`,
        ajustarSaldo: `${API}/api/${VERSION}/tanqueo/ajustar-saldo`,
        pagination: (page, limit, item) => `${API}/api/${VERSION}/tanqueo/paginar?page=${page}&limit=${limit}&item=${item}`,
        create: `${API}/api/${VERSION}/tanqueo`,
        update: (id) => `${API}/api/${VERSION}/tanqueo/${id}`,
        delete: (id) => `${API}/api/${VERSION}/tanqueo/${id}`,
    },
    reporteConsumo: {
        semana: (sem, anho) => `${getAppBaseUrl()}/Documento/ReporteConsumo?anho=${anho}&sem=${sem}`,
        mes: (mes, anho) => `${getAppBaseUrl()}/Documento/ReporteConsumo?mes=${mes}&anho=${anho}`,
        consumoVehiculo: (query) => `${getAppBaseUrl()}/Documento/HistorialConsumo?${query}`,
    },
    email: {
        send: `${API}/api/${VERSION}/email/send`,
        config: `${API}/api/${VERSION}/email/config`,
    },
    //LOGISTICA
    contenedores: {
        create: `${API}/api/${VERSION}/contenedor`,
        filter: `${API}/api/${VERSION}/contenedor/paginar?offset=1&limit=50`,
        findOne: (id) => `${API}/api/${VERSION}/contenedor/${id}`,
        update: (id) => `${API}/api/${VERSION}/contenedor/${id}`,
        delete: (id) => `${API}/api/${VERSION}/contenedor/${id}`,
    },
    //http://localhost:3000/api/v1/listados/paginar?offset=1&limit=4
    listado: {
        create: `${API}/api/${VERSION}/listado`,
        duplicar: (id) => `${API}/api/${VERSION}/listado/duplicar/${id}`,
        findOne: (id) => `${API}/api/${VERSION}/listado/${id}`,
        paginar: (offset, limit) => `${API}/api/${VERSION}/listado/paginar?offset=${offset}&limit=${limit}`,
        contarUnicos: `${API}/api/${VERSION}/listado/contar-unicos`,
        update: (id) => `${API}/api/${VERSION}/listado/${id}`,
        updateMasivo: `${API}/api/${VERSION}/listado/actualizar-masivo`,
        delete: (id) => `${API}/api/${VERSION}/listado/${id}`,
        historial: (id) => `${API}/api/${VERSION}/listado/${id}/historial`,
        historialPaginar: (page, limit) => `${API}/api/${VERSION}/listado/historial/paginar?page=${page}&limit=${limit}`,
    },
    Navieras: {
        list: `${API}/api/${VERSION}/naviera`,
        create: `${API}/api/${VERSION}/naviera`,
        findOne: (id) => `${API}/api/${VERSION}/naviera/${id}`,
        paginar: (offset, limit) => `${API}/api/${VERSION}/naviera/paginar?offset=${offset}&limit=${limit}`,
        update: (id) => `${API}/api/${VERSION}/naviera/${id}`,
        delete: (id) => `${API}/api/${VERSION}/naviera/${id}`,
        cargueMasivo: `${API}/api/${VERSION}/naviera/masivo`,
    },
    Buques: {
        list: `${API}/api/${VERSION}/buque`,
        create: `${API}/api/${VERSION}/buque`,
        findOne: (id) => `${API}/api/${VERSION}/buque/${id}`,
        paginar: (offset, limit, buque) => `${API}/api/${VERSION}/buque/paginar?offset=${offset}&limit=${limit}&buque=${buque}`,
        update: (id) => `${API}/api/${VERSION}/buque/${id}`,
        delete: (id) => `${API}/api/${VERSION}/buque/${id}`,
    },
    Embarques: {
        list: `${API}/api/${VERSION}/embarque`,
        catalogo: `${API}/api/${VERSION}/embarque/catalogo`,
        create: `${API}/api/${VERSION}/embarque`,
        findOne: (id) => `${API}/api/${VERSION}/embarque/${id}`,
        paginar: (offset, limit) => `${API}/api/${VERSION}/embarque/paginar?offset=${offset}&limit=${limit}`,
        update: (id) => `${API}/api/${VERSION}/embarque/${id}`,
        delete: (id) => `${API}/api/${VERSION}/embarque/${id}`,
    },
    Destinos: {
        list: `${API}/api/${VERSION}/destino`,
        create: `${API}/api/${VERSION}/destino`,
        findOne: (id) => `${API}/api/${VERSION}/destino/${id}`,
        paginar: (offset, limit, nombre) => `${API}/api/${VERSION}/destino/paginar?offset=${offset}&limit=${limit}&destino=${nombre}`,
        update: (id) => `${API}/api/${VERSION}/destino/${id}`,
        delete: (id) => `${API}/api/${VERSION}/destino/${id}`,
    },
    Transbordo: {
        list: `${API}/api/${VERSION}/transbordo`,
        create: `${API}/api/${VERSION}/transbordo`,
        findOne: (id) => `${API}/api/${VERSION}/transbordo/${id}`,
        paginar: (offset, limit, filtros = {}) => {
            const params = new URLSearchParams({
                offset: String(offset),
                limit: String(limit),
            });

            if (filtros.contenedor_viejo) params.set("contenedor_viejo", filtros.contenedor_viejo);
            if (filtros.contenedor_nuevo) params.set("contenedor_nuevo", filtros.contenedor_nuevo);
            if (filtros.fecha_inicial) params.set("fecha_inicial", filtros.fecha_inicial);
            if (filtros.fecha_final) params.set("fecha_final", filtros.fecha_final);

            return `${API}/api/${VERSION}/transbordo/paginar?${params.toString()}`;
        },
        update: (id) => `${API}/api/${VERSION}/transbordo/${id}`,
        delete: (id) => `${API}/api/${VERSION}/transbordo/${id}`,
    },
    rechazos: {
        list: `${API}/api/${VERSION}/rechazo`, //Listo
        findOne: (consecutivo) => `${API}/api/${VERSION}/rechazo/${consecutivo}`,
        pagination: (page, limit) => `${API}/api/${VERSION}/rechazo/paginar?page=${page}&limit=${limit}`,
        create: `${API}/api/${VERSION}/rechazo`,
        update: (id) => `${API}/api/${VERSION}/rechazo/${id}`,
        delete: (id) => `${API}/api/${VERSION}/rechazo/${id}`,
        aprobar: (id) => `${API}/api/${VERSION}/rechazo/${id}/aprobar`,
        restaurar: (id) => `${API}/api/${VERSION}/rechazo/${id}/restaurar`,
    },
    motivoDeUso: {
        list: `${API}/api/${VERSION}/motivoDeUso`, //Listo
        findOne: (consecutivo) => `${API}/api/${VERSION}/motivoDeUso/${consecutivo}`,
        pagination: (page, limit, MotivoDeUso) => `${API}/api/${VERSION}/motivoDeUso/paginar?page=${page}&limit=${limit}&MotivoDeUso=${MotivoDeUso}`,
        create: `${API}/api/${VERSION}/motivoDeUso`,
        update: (id) => `${API}/api/${VERSION}/motivoDeUso/${id}`,
        delete: (id) => `${API}/api/${VERSION}/motivoDeUso/${id}`
    },
    motivoDeRechazo: {
        list: `${API}/api/${VERSION}/motivoDeRechazo`, //Listo
        findOne: (consecutivo) => `${API}/api/${VERSION}/motivoDeRechazo/${consecutivo}`,
        pagination: (page, limit, motivoDeRechazo) => `${API}/api/${VERSION}/motivoDeRechazo/paginar?page=${page}&limit=${limit}&motivo_rechazo=${motivoDeRechazo}`,
        create: `${API}/api/${VERSION}/motivoDeRechazo`,
        update: (id) => `${API}/api/${VERSION}/motivoDeRechazo/${id}`,
        delete: (id) => `${API}/api/${VERSION}/motivoDeRechazo/${id}`
    },
    carrusel: {
        porTransportadora: (id) => `${API}/api/${VERSION}/carrusel/por-transportadora/${id}`,
        porContenedor: (contenedorId) => `${API}/api/${VERSION}/carrusel/por-contenedor/${contenedorId}`,
    },
    inspecciones: {
        list: `${API}/api/${VERSION}/inspeccion`, //Listo
        findOne: (consecutivo) => `${API}/api/${VERSION}/inspeccion/${consecutivo}`,
        pagination: (page, limit) => `${API}/api/${VERSION}/inspeccion/paginar?offset=${page}&limit=${limit}`,
        create: `${API}/api/${VERSION}/inspeccion`,
        update: (id) => `${API}/api/${VERSION}/inspeccion/${id}`,
        delete: (id) => `${API}/api/${VERSION}/inspeccion/${id}`,
        exportar: (fechaInicio, fechaFin) => {
            const params = new URLSearchParams();
            if (fechaInicio) params.set('fecha_inicio', fechaInicio);
            if (fechaFin) params.set('fecha_fin', fechaFin);
            return `${API}/api/${VERSION}/inspeccion/exportar?${params.toString()}`;
        },
        estadisticas: (groupBy, anio) => {
            const params = new URLSearchParams();
            if (groupBy?.length) params.set('groupBy', groupBy.join(','));
            if (anio) params.set('anio', anio);
            const query = params.toString();
            return `${API}/api/${VERSION}/inspeccion/estadisticas${query ? `?${query}` : ''}`;
        }
    },
    googleDrive: {
        subirEvidencias: `${API}/api/${VERSION}/googleDrive/subir-evidencias`,
        subirEvidenciaUnica: `${API}/api/${VERSION}/googleDrive/subir-evidencia`,
        listarEvidencias: (carpetaId) => `${API}/api/${VERSION}/googleDrive/listar-evidencias/${carpetaId}`,
        imagen: (fileId) => `${API}/api/${VERSION}/googleDrive/imagen/${fileId}`,
        test: `${API}/api/${VERSION}/googleDrive/test-drive`,
    },
    registroTemperatura: {
        list: `${API}/api/${VERSION}/registro-temperatura`,
        findOne: (id) => `${API}/api/${VERSION}/registro-temperatura/${id}`,
        paginar: `${API}/api/${VERSION}/registro-temperatura/paginar`,
        resumen: `${API}/api/${VERSION}/registro-temperatura/resumen`,
        grafica: (idSerial) => `${API}/api/${VERSION}/registro-temperatura/grafica/${idSerial}`,
        contexto: (idSerial) => `${API}/api/${VERSION}/registro-temperatura/contexto/${idSerial}`,
        create: `${API}/api/${VERSION}/registro-temperatura`,
        update: (id) => `${API}/api/${VERSION}/registro-temperatura/${id}`,
        delete: (id) => `${API}/api/${VERSION}/registro-temperatura/${id}`,
        cargarMasivo: `${API}/api/${VERSION}/registro-temperatura/cargar-masivo`,
        actualizarMasivo: `${API}/api/${VERSION}/registro-temperatura/actualizar-masivo`,
    },

};

export default endPoints;
