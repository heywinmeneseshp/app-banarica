import { jsPDF } from "jspdf";
import { LOGO_BANARICA } from "./logoBanarica";

// PDF de la factura proforma de un embarque (una linea del formato Proforma), con el diseno del
// modelo: encabezado con numero, empresa y logo; datos del cliente; pesos/motonave/condiciones;
// detalle (cantidad, unidad, descripcion, US$ unidad, US$ total) y firma.

export const EMPRESA = { nombre: "C.I. Bana Rica S.A", nit: "NIT 900261404-6" };
export const FIJOS = {
    condiciones: "30 DÍAS",
    fax: "000",
};

const entero = (v) => Math.round(Number(v || 0)).toLocaleString("es-CO");
const dinero = (v) => Number(v || 0).toLocaleString("es-CO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fechaHoy = () => {
    const d = new Date();
    return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}/${d.getFullYear()}`;
};

const VERDE = [25, 135, 84];
const GRIS_FONDO = [241, 243, 245];
const GRIS_LINEA = [173, 181, 189];

// Celda con borde y texto, con salto de linea si no cabe. fill: color de fondo opcional.
function celda(doc, x, y, w, h, texto, { bold = false, align = "center", size = 8.5, fill = null, color = [33, 37, 41] } = {}) {
    if (fill) {
        doc.setFillColor(...fill);
        doc.rect(x, y, w, h, "FD");
    } else {
        doc.rect(x, y, w, h);
    }
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(...color);
    const lineas = doc.splitTextToSize(String(texto ?? ""), w - 4);
    const paso = size * 0.4;
    const yTexto = y + h / 2 - ((lineas.length - 1) * paso) / 2 + size * 0.13;
    lineas.forEach((l, i) => {
        if (align === "left") doc.text(l, x + 2, yTexto + i * paso);
        else if (align === "right") doc.text(l, x + w - 2, yTexto + i * paso, { align: "right" });
        else doc.text(l, x + w / 2, yTexto + i * paso, { align: "center" });
    });
    doc.setTextColor(33, 37, 41);
}

function titulo(doc, x, y, w, texto) {
    doc.setFillColor(...VERDE);
    doc.rect(x, y, w, 6, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text(texto, x + 2, y + 4.1);
    doc.setTextColor(33, 37, 41);
}

export function crearProformaPdf(fila) {
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const X = 15;
    const ANCHO = 180;
    doc.setLineWidth(0.2);
    doc.setDrawColor(...GRIS_LINEA);

    // ── Encabezado: logo, empresa y recuadro con el numero ──
    try {
        doc.addImage(LOGO_BANARICA, "JPEG", X, 12, 36, 20);
    } catch {
        // sin logo: el documento sigue igual
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text(EMPRESA.nombre, X + 42, 20);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(EMPRESA.nit, X + 42, 26);

    const xBox = X + ANCHO - 62;
    doc.setDrawColor(...VERDE);
    doc.setLineWidth(0.5);
    doc.rect(xBox, 12, 62, 21);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...VERDE);
    doc.text("FACTURA PROFORMA", xBox + 31, 19, { align: "center" });
    doc.setTextColor(33, 37, 41);
    doc.setFontSize(12);
    doc.text(fila.numero || "", xBox + 31, 26, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.text(`Fecha: ${fechaHoy()}`, xBox + 31, 31, { align: "center" });
    doc.setLineWidth(0.2);
    doc.setDrawColor(...GRIS_LINEA);

    doc.setDrawColor(...VERDE);
    doc.setLineWidth(0.6);
    doc.line(X, 37, X + ANCHO, 37);
    doc.setLineWidth(0.2);
    doc.setDrawColor(...GRIS_LINEA);

    // ── Datos del cliente ──
    let y = 42;
    titulo(doc, X, y, ANCHO, "DATOS DEL CLIENTE");
    y += 6;
    const puerto = String(fila.destino || "").split("-")[0].trim();
    const datos = [
        ["VENDIDO A", fila.cliente],
        ["NIT", fila.cliente_nit],
        ["DIRECCIÓN", fila.cliente_direccion],
        ["CIUDAD", fila.cliente_pais],
        ["PUERTO ENTRADA", puerto],
        ["TELÉFONO", fila.cliente_telefono],
        ["FAX", FIJOS.fax],
    ];
    datos.forEach(([k, v]) => {
        celda(doc, X, y, 45, 6.5, k, { bold: true, align: "left", fill: GRIS_FONDO });
        celda(doc, X + 45, y, ANCHO - 45, 6.5, v, { align: "left" });
        y += 6.5;
    });

    // ── Embarque ──
    y += 6;
    titulo(doc, X, y, ANCHO, "EMBARQUE");
    y += 6;
    // Dos filas de 4 columnas iguales: etiqueta arriba (gris) y valor debajo.
    const w4 = ANCHO / 4;
    const filasEmbarque = [
        [["PESO NETO (KG)", entero(fila.neto)], ["PESO BRUTO (KG)", entero(fila.bruto)], ["MOTONAVE", fila.motonave], ["SEMANA", String(fila.semana || "")]],
        [["BOOKING", fila.booking], ["VIAJE", fila.viaje], ["CONTENEDORES", String(fila.contenedores ?? "")], ["CONDICIONES DE PAGO", `FOB ${FIJOS.condiciones}`]],
    ];
    filasEmbarque.forEach((grupo) => {
        const w = grupo.length === 4 ? w4 : ANCHO / grupo.length;
        grupo.forEach(([k], i) => celda(doc, X + i * w, y, w, 6, k, { bold: true, fill: GRIS_FONDO, size: 7.5 }));
        y += 6;
        grupo.forEach(([, v], i) => celda(doc, X + i * w, y, w, 8, v, { bold: true, size: 9 }));
        y += 8;
    });

    // ── Detalle ──
    y += 6;
    titulo(doc, X, y, ANCHO, "DETALLE");
    y += 6;
    const cajas = Number(fila.cajas || 0);
    const total = Number(fila.fob || 0);
    const unitario = cajas ? total / cajas : 0;
    const anchos = [30, 25, 55, 35, 35];
    const xs = anchos.reduce((a, w, i) => [...a, i ? a[i - 1] + anchos[i - 1] : X], []);
    ["CANTIDAD", "UNIDAD", "DESCRIPCIÓN", "US$ UNIDAD", "US$ TOTAL"]
        .forEach((t, i) => celda(doc, xs[i], y, anchos[i], 7, t, { bold: true, fill: GRIS_FONDO }));
    y += 7;
    [[entero(cajas), "center"], ["CAJA", "center"], ["BANANA", "center"], [dinero(unitario), "right"], [dinero(total), "right"]]
        .forEach(([t, a], i) => celda(doc, xs[i], y, anchos[i], 8, t, { align: a }));
    y += 8;
    celda(doc, X, y, anchos[0] + anchos[1] + anchos[2] + anchos[3], 8, "TOTAL FRUTA EN US $", { bold: true, align: "right", fill: GRIS_FONDO });
    celda(doc, xs[4], y, anchos[4], 8, dinero(total), { bold: true, align: "right", fill: GRIS_FONDO });

    // ── Firma ── mismo diseño de la carta antinarcoticos: "Atentamente,", espacio para la firma
    // (imagen del firmante si la cargo), linea, y debajo nombre, cargo y cedula.
    y += 16;
    const firmante = fila.firmante || {};
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.text("Atentamente,", X, y);
    y += 22;
    if (firmante.firma) {
        try {
            const props = doc.getImageProperties(firmante.firma);
            const alto = Math.min(18, (60 * props.height) / props.width);
            const ancho = (alto * props.width) / props.height;
            doc.addImage(firmante.firma, props.fileType || "PNG", X + 2, y - alto - 1, ancho, alto);
        } catch {
            // imagen invalida: queda el espacio en blanco
        }
    }
    doc.setDrawColor(33, 37, 41);
    doc.setLineWidth(0.3);
    doc.line(X, y, X + 70, y);
    const lineas = [
        [String(firmante.nombre || "").trim().toUpperCase(), true],
        [firmante.cargo, false],
        [firmante.cedula ? `C.C. ${firmante.cedula}` : "", false],
    ].filter(([txt]) => txt);
    lineas.forEach(([txt, negrita], k) => {
        doc.setFont("helvetica", negrita ? "bold" : "normal");
        doc.text(String(txt), X, y + 5 + k * 4.6);
    });
    doc.setFont("helvetica", "normal");

    // ── Pie ──
    doc.setDrawColor(...VERDE);
    doc.setLineWidth(0.4);
    doc.line(X, 282, X + ANCHO, 282);
    doc.setFontSize(7.5);
    doc.setTextColor(108, 117, 125);
    doc.text(`${EMPRESA.nombre} · ${EMPRESA.nit}`, X, 287);
    doc.text(`Factura proforma ${fila.numero || ""}`, X + ANCHO, 287, { align: "right" });
    doc.setTextColor(33, 37, 41);

    return doc;
}

// Nombre del archivo (PDF o Excel): numero de proforma y luego semana, embarque, lugar y booking.
export function nombreArchivoProforma(fila) {
    const nombre = [fila.numero, fila.semana, fila.embarque, fila.lugar, fila.booking]
        .filter((v) => v !== undefined && v !== null && String(v).trim() !== "")
        .map((v) => String(v).trim().replace(/\s+/g, " ").replace(/[\\/:*?"<>|]+/g, "-"))
        .join(" - ");
    return nombre || "Factura proforma";
}

export function descargarProformaPdf(fila) {
    crearProformaPdf(fila).save(`${nombreArchivoProforma(fila)}.pdf`);
}

// Abre el PDF en una pestana nueva (sin descargarlo).
export function verProformaPdf(fila) {
    const url = crearProformaPdf(fila).output("bloburl");
    window.open(url, "_blank", "noopener");
}
