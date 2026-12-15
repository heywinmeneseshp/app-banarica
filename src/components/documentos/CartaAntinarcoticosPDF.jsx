import React from 'react';
import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer';

import { LOGO_BANARICA } from '@utils/logoBanarica';

// Mismo estilo de la factura proforma: verde Bana Rica, etiquetas en gris claro y bordes finos.
const VERDE = '#198754';
const GRIS_FONDO = '#f1f3f5';
const GRIS_LINEA = '#adb5bd';
const TEXTO = '#212529';

const styles = StyleSheet.create({
  page: {
    paddingTop: 30,
    paddingBottom: 48,
    paddingHorizontal: 42,
    fontSize: 9.5,
    fontFamily: 'Helvetica',
    lineHeight: 1.4,
    color: TEXTO,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 8,
    borderBottomWidth: 1.5,
    borderBottomColor: VERDE,
    marginBottom: 14,
  },
  logo: { width: 100, height: 56, objectFit: 'contain', marginRight: 14 },
  empresa: { flexGrow: 1 },
  fechaBox: {
    borderWidth: 1.2,
    borderColor: VERDE,
    paddingVertical: 6,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  fechaTitulo: { fontSize: 9.5, fontFamily: 'Helvetica-Bold', color: VERDE },
  fechaTexto: { fontSize: 8.5, marginTop: 2 },
  destinatario: { marginBottom: 10 },
  refTitulo: {
    fontFamily: 'Helvetica-Bold',
    fontSize: 10,
    marginBottom: 8,
  },
  paragraph: { marginBottom: 10, textAlign: 'justify' },
  bold: { fontFamily: 'Helvetica-Bold' },
  seccion: {
    backgroundColor: VERDE,
    color: '#ffffff',
    fontFamily: 'Helvetica-Bold',
    fontSize: 8.5,
    paddingVertical: 3,
    paddingHorizontal: 5,
  },
  tabla: {
    borderLeftWidth: 0.6,
    borderRightWidth: 0.6,
    borderColor: GRIS_LINEA,
    marginBottom: 12,
  },
  fila: {
    flexDirection: 'row',
    borderBottomWidth: 0.6,
    borderBottomColor: GRIS_LINEA,
  },
  etiqueta: {
    width: '40%',
    backgroundColor: GRIS_FONDO,
    fontFamily: 'Helvetica-Bold',
    fontSize: 8,
    paddingVertical: 3,
    paddingHorizontal: 5,
    borderRightWidth: 0.6,
    borderRightColor: GRIS_LINEA,
  },
  valor: { width: '60%', fontSize: 8.5, paddingVertical: 3, paddingHorizontal: 5 },
  firma: { marginTop: 40 },
  firmaLinea: { width: 200, borderTopWidth: 0.8, borderTopColor: TEXTO, marginTop: 34, paddingTop: 4 },
  pie: {
    position: 'absolute',
    bottom: 22,
    left: 42,
    right: 42,
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 0.8,
    borderTopColor: VERDE,
    paddingTop: 4,
    fontSize: 7.5,
    color: '#6c757d',
  },
});

const Fila = ({ label, value }) => (
  <View style={styles.fila} wrap={false}>
    <Text style={styles.etiqueta}>{label}</Text>
    <Text style={styles.valor}>{value === undefined || value === null || value === '' ? ' ' : String(value)}</Text>
  </View>
);

const Encabezado = ({ empresa, fechaEmision }) => (
  <View style={styles.header} fixed>
    <Image src={LOGO_BANARICA} style={styles.logo} alt="" />
    <View style={styles.empresa} />
    <View style={styles.fechaBox}>
      <Text style={styles.fechaTitulo}>CARTA DE RESPONSABILIDAD</Text>
      <Text style={styles.fechaTexto}>{empresa?.ciudadEmision}, {fechaEmision}</Text>
    </View>
  </View>
);

const Pie = ({ empresa, embarque }) => (
  <View style={styles.pie} fixed>
    <Text>{empresa?.exportador}{empresa?.nit ? ` · NIT ${empresa.nit}` : ''}</Text>
    <Text render={({ pageNumber, totalPages }) => `${embarque?.bl ? `Booking ${embarque.bl} · ` : ''}Página ${pageNumber} de ${totalPages}`} />
  </View>
);

export default function CartaAntinarcoticosPDF({ carta }) {
  const { empresa, destinatario, signatory, embarque, fechaEmision } = carta || {};

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <Encabezado empresa={empresa} fechaEmision={fechaEmision} />

        <View style={styles.destinatario}>
          <Text>Señores:</Text>
          <Text style={styles.bold}>{destinatario?.destinatarioPrincipal}</Text>
          <Text>{destinatario?.departamento}</Text>
        </View>

        <Text style={styles.refTitulo}>REF: CARTA DE RESPONSABILIDAD</Text>

        <Text style={styles.paragraph}>
          Yo <Text style={styles.bold}>{signatory?.nombreRepresentante}</Text>, identificado con cédula de ciudadanía N°{' '}
          <Text style={styles.bold}>{signatory?.cedula}</Text> expedida en {empresa?.ciudadEmision}, en condición de representante
          de la empresa <Text style={styles.bold}>{empresa?.exportador}</Text> con NIT <Text style={styles.bold}>{empresa?.nit}</Text>,
          certifico que el contenido de la presente carga se ajusta a lo declarado en nuestro despacho así:
        </Text>

        <Text style={styles.seccion}>EXPORTADOR</Text>
        <View style={styles.tabla}>
          <Fila label="NOMBRE DEL EXPORTADOR" value={empresa?.exportador} />
          <Fila label="DIRECCIÓN DEL EXPORTADOR" value={empresa?.direccionExportador} />
          <Fila label="TELÉFONO DEL EXPORTADOR" value={empresa?.telefonoExportador} />
        </View>

        <Text style={styles.seccion}>EMBARQUE</Text>
        <View style={styles.tabla}>
          <Fila label="MOTONAVE Y NÚMERO DE VIAJE" value={[embarque?.motonave, embarque?.viaje].filter(Boolean).join(' - ')} />
          <Fila label="PUERTO DESTINO" value={embarque?.puertoDestino} />
          <Fila label="DESTINO FINAL DE LA MERCANCÍA" value={embarque?.destinoFinal || embarque?.puertoDestino} />
          <Fila label="CIUDAD DE ORIGEN DE LA MERCANCÍA" value={embarque?.ciudadOrigenMercancia} />
          <Fila label="MERCANCÍA Y SU CANTIDAD" value={embarque?.mercanciaCantidad} />
          <Fila label="CANTIDAD DE CAJAS" value={embarque?.cantCajas} />
          <Fila label="CONTENEDORES Y SELLOS" value={`${embarque?.cantContenedores || ''} Uds. Ver listado anexo`} />
          <Fila label="PORCENTAJE VACÍO" value={embarque?.porcentajeVacio} />
          <Fila label="PESO NETO" value={embarque?.pesoNeto} />
          <Fila label="PESO BRUTO" value={embarque?.pesoBruto} />
          <Fila label="NÚMERO DE ANUNCIO" value={embarque?.numAnuncio} />
          <Fila label="NÚMERO DE BOOKING" value={embarque?.bl} />
          <Fila label="VUCE" value={embarque?.vuce} />
        </View>

        <Text style={styles.seccion}>AGENCIA DE ADUANAS E IMPORTADOR</Text>
        <View style={styles.tabla}>
          <Fila label="AGENCIA DE ADUANAS" value={embarque?.agenciaAduanas} />
          <Fila label="NIT AGENCIA DE ADUANAS" value={embarque?.nitAgenciaAduanas} />
          <Fila label="NOMBRE DEL IMPORTADOR" value={embarque?.nombreImportador} />
          <Fila label="DIRECCIÓN DEL IMPORTADOR" value={embarque?.direccionImportador} />
          <Fila label="TELÉFONO DEL IMPORTADOR" value={embarque?.telefonoImportador} />
        </View>

        <Text style={styles.paragraph}>
          Nos hacemos responsables por el contenido de esta carga ante las autoridades colombianas,
          extranjeras y ante el transportador en caso de que se encuentren sustancias o elementos
          narcóticos, explosivos ilícitos o prohibidos, armas o partes de ellas, municiones,
          material de guerra o sus partes u otros elementos que no cumplan con las obligaciones
          legales establecidas para este tipo de carga.
        </Text>

        <Text style={styles.paragraph}>
          Esta responsabilidad aplica siempre que se conserven los empaques, características y
          sellos originales con los que la carga fue entregada al transportador.
        </Text>

        <Text style={styles.paragraph}>
          El embarque ha sido preparado en lugares con óptimas condiciones de seguridad y protegido
          de toda intervención ilícita durante su preparación, embalaje, almacenamiento y transporte
          hacia las instalaciones portuarias, cumpliendo con los requisitos exigidos por la ley.
        </Text>

        <View style={styles.firma} wrap={false}>
          <Text>Atentamente,</Text>
          <View style={styles.firmaLinea}>
            <Text style={styles.bold}>{String(signatory?.nombreRepresentante || '').toUpperCase()}</Text>
            {signatory?.cargo ? <Text>{signatory.cargo}</Text> : null}
            {signatory?.cedula ? <Text>C.C. {signatory.cedula}</Text> : null}
            {signatory?.celular ? <Text>Celular: {signatory.celular}</Text> : null}
          </View>
        </View>

        <Pie empresa={empresa} embarque={embarque} />
      </Page>
    </Document>
  );
}
