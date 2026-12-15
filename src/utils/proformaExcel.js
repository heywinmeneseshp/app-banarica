import ExcelJS from 'exceljs';
import { LOGO_BANARICA } from './logoBanarica';
import { EMPRESA, FIJOS, nombreArchivoProforma } from './proformaPdf';

// Excel de la factura proforma de una linea de Gestion Documental, con el mismo contenido y orden
// del PDF: encabezado (logo, empresa, numero y fecha), datos del cliente, embarque, detalle y firma.

const VERDE = 'FF198754';
const GRIS = 'FFF1F3F5';
const borde = { style: 'thin', color: { argb: 'FFADB5BD' } };
const BORDES = { top: borde, left: borde, bottom: borde, right: borde };

const fechaHoy = () => {
  const d = new Date();
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`;
};

// Imagen en base64 (data URL) -> { base64, extension } para ExcelJS.
const imagen = (dataUrl) => {
  const m = /^data:image\/(png|jpe?g|gif);base64,(.+)$/i.exec(String(dataUrl || ''));
  return m ? { base64: m[2], extension: m[1].toLowerCase() === 'jpg' ? 'jpeg' : m[1].toLowerCase() } : null;
};

export async function crearProformaExcel(fila) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Proforma', {
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 1, margins: { left: 0.5, right: 0.5, top: 0.5, bottom: 0.5, header: 0, footer: 0 } },
    views: [{ showGridLines: false }],
  });
  // 8 columnas (A-H) de igual ancho: las secciones se arman uniendo celdas.
  ws.columns = Array.from({ length: 8 }, () => ({ width: 13 }));

  const unir = (fila1, col1, fila2, col2, valor, est = {}) => {
    ws.mergeCells(fila1, col1, fila2, col2);
    const c = ws.getCell(fila1, col1);
    c.value = valor ?? '';
    c.font = { name: 'Arial', size: est.size || 9, bold: !!est.bold, color: { argb: est.color || 'FF212529' } };
    c.alignment = { vertical: 'middle', horizontal: est.align || 'center', wrapText: true };
    if (est.fill) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: est.fill } };
    if (est.numFmt) c.numFmt = est.numFmt;
    if (est.borde !== false) {
      for (let r = fila1; r <= fila2; r += 1) for (let k = col1; k <= col2; k += 1) ws.getCell(r, k).border = BORDES;
    }
    return c;
  };
  const titulo = (r, texto) => {
    unir(r, 1, r, 8, texto, { bold: true, color: 'FFFFFFFF', fill: VERDE, align: 'left', borde: false });
    ws.getRow(r).height = 18;
  };

  // ── Encabezado ──
  const logo = imagen(LOGO_BANARICA);
  if (logo) ws.addImage(wb.addImage(logo), { tl: { col: 0, row: 0 }, ext: { width: 130, height: 72 } });
  unir(1, 3, 2, 5, EMPRESA.nombre, { bold: true, size: 13, align: 'left', borde: false });
  unir(3, 3, 3, 5, EMPRESA.nit, { size: 10, align: 'left', borde: false });
  unir(1, 6, 1, 8, 'FACTURA PROFORMA', { bold: true, size: 11, color: VERDE });
  unir(2, 6, 2, 8, fila.numero || '', { bold: true, size: 12 });
  unir(3, 6, 3, 8, `Fecha: ${fechaHoy()}`, { size: 9 });
  [1, 2, 3].forEach((r) => { ws.getRow(r).height = 20; });
  ws.getRow(4).height = 10;

  // ── Datos del cliente ──
  let r = 5;
  titulo(r, 'DATOS DEL CLIENTE');
  r += 1;
  const puerto = String(fila.destino || '').split('-')[0].trim();
  [
    ['VENDIDO A', fila.cliente],
    ['NIT', fila.cliente_nit],
    ['DIRECCIÓN', fila.cliente_direccion],
    ['CIUDAD', fila.cliente_pais],
    ['PUERTO ENTRADA', puerto],
    ['TELÉFONO', fila.cliente_telefono],
    ['FAX', FIJOS.fax],
  ].forEach(([k, v]) => {
    unir(r, 1, r, 2, k, { bold: true, fill: GRIS, align: 'left' });
    unir(r, 3, r, 8, v || '', { align: 'left' });
    ws.getRow(r).height = 17;
    r += 1;
  });

  // ── Embarque ──
  r += 1;
  titulo(r, 'EMBARQUE');
  r += 1;
  [
    [['PESO NETO (KG)', Math.round(Number(fila.neto || 0)), '#,##0'], ['PESO BRUTO (KG)', Math.round(Number(fila.bruto || 0)), '#,##0'], ['MOTONAVE', fila.motonave], ['SEMANA', fila.semana]],
    [['BOOKING', fila.booking], ['VIAJE', fila.viaje], ['CONTENEDORES', Number(fila.contenedores || 0), '#,##0.##'], ['CONDICIONES DE PAGO', `FOB ${FIJOS.condiciones}`]],
  ].forEach((grupo) => {
    grupo.forEach(([k], i) => unir(r, i * 2 + 1, r, i * 2 + 2, k, { bold: true, fill: GRIS, size: 8 }));
    ws.getRow(r).height = 16;
    r += 1;
    grupo.forEach(([, v, fmt], i) => unir(r, i * 2 + 1, r, i * 2 + 2, v ?? '', { bold: true, numFmt: fmt }));
    ws.getRow(r).height = 20;
    r += 1;
  });

  // ── Detalle ──
  r += 1;
  titulo(r, 'DETALLE');
  r += 1;
  const cajas = Number(fila.cajas || 0);
  const total = Number(fila.fob || 0);
  const unitario = cajas ? total / cajas : 0;
  // CANTIDAD (A) · UNIDAD (B) · DESCRIPCION (C-E) · US$ UNIDAD (F-G)... -> 5 bloques sobre 8 columnas
  const bloques = [[1, 1], [2, 2], [3, 5], [6, 6], [7, 8]];
  ['CANTIDAD', 'UNIDAD', 'DESCRIPCIÓN', 'US$ UNIDAD', 'US$ TOTAL'].forEach((t, i) => unir(r, bloques[i][0], r, bloques[i][1], t, { bold: true, fill: GRIS }));
  ws.getRow(r).height = 18;
  r += 1;
  [[cajas, 'center', '#,##0'], ['CAJA', 'center'], ['BANANA', 'center'], [unitario, 'right', '#,##0.00'], [total, 'right', '#,##0.00']]
    .forEach(([v, a, fmt], i) => unir(r, bloques[i][0], r, bloques[i][1], v, { align: a, numFmt: fmt }));
  ws.getRow(r).height = 20;
  r += 1;
  unir(r, 1, r, 6, 'TOTAL FRUTA EN US $', { bold: true, fill: GRIS, align: 'right' });
  unir(r, 7, r, 8, total, { bold: true, fill: GRIS, align: 'right', numFmt: '#,##0.00' });
  ws.getRow(r).height = 20;

  // ── Firma ──
  r += 3;
  unir(r, 1, r, 3, 'Atentamente,', { align: 'left', borde: false });
  const firmante = fila.firmante || {};
  const firma = imagen(firmante.firma);
  r += 1;
  if (firma) ws.addImage(wb.addImage(firma), { tl: { col: 0.1, row: r - 1 + 0.2 }, ext: { width: 170, height: 60 } });
  for (let k = 0; k < 4; k += 1) ws.getRow(r + k).height = 16;
  r += 4;
  for (let k = 1; k <= 3; k += 1) ws.getCell(r, k).border = { top: { style: 'thin', color: { argb: 'FF212529' } } };
  [
    [String(firmante.nombre || '').trim().toUpperCase(), true],
    [firmante.cargo, false],
    [firmante.cedula ? `C.C. ${firmante.cedula}` : '', false],
  ].filter(([t]) => t).forEach(([t, b]) => { unir(r, 1, r, 4, t, { bold: b, align: 'left', borde: false }); r += 1; });

  // ── Pie ──
  r += 2;
  unir(r, 1, r, 4, `${EMPRESA.nombre} · ${EMPRESA.nit}`, { size: 8, color: 'FF6C757D', align: 'left', borde: false });
  unir(r, 5, r, 8, `Factura proforma ${fila.numero || ''}`, { size: 8, color: 'FF6C757D', align: 'right', borde: false });
  for (let k = 1; k <= 8; k += 1) ws.getCell(r, k).border = { top: { style: 'thin', color: { argb: VERDE } } };

  return wb;
}

export async function descargarProformaExcel(fila) {
  const wb = await crearProformaExcel(fila);
  const buf = await wb.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${nombreArchivoProforma(fila)}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}
