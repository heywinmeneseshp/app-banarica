// Utilidades del formulario "Nuevo movimiento" del programador (compartidas con sus componentes).
export const normalizarTexto = (valor) => String(valor || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
export const esMovimientoPuerto = (movimiento) => String(movimiento || "").trim().toLowerCase() === "puerto";
export const getEmbarqueClienteId = (item) => String(item?.id_cliente || item?.clientes?.id || item?.cliente?.id || "");
export const getEmbarqueNavieraId = (item) => String(item?.id_naviera || item?.Naviera?.id || item?.naviera?.id || "");
export const getEmbarqueDestinoId = (item) => String(item?.id_destino || item?.Destino?.id || item?.destino?.id || "");
export const getEmbarqueBuqueId = (item) => String(item?.id_buque || item?.Buque?.id || item?.buque?.id || "");
export const getEmbarqueNavieraNombre = (item) => item?.Naviera?.navieras || item?.Naviera?.cod || item?.naviera?.navieras || item?.naviera?.cod || "";
export const getEmbarqueDestinoNombre = (item) => item?.Destino?.destino || item?.Destino?.cod || item?.destino?.destino || item?.destino?.cod || "";
export const getEmbarqueBuqueNombre = (item) => item?.Buque?.buque || item?.Buque?.cod || item?.buque?.buque || item?.buque?.cod || "";
