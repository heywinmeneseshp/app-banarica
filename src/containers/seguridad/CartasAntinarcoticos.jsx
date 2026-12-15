import React, { useEffect, useMemo, useState } from 'react';
import { pdf } from '@react-pdf/renderer';
import JSZip from 'jszip';
import { Badge, Button, Col, Form, Modal, Row } from 'react-bootstrap';
import { FaCog, FaFileAlt, FaPaperPlane, FaSearch } from 'react-icons/fa';
import { FiDownload } from 'react-icons/fi';
import { IoEyeSharp } from 'react-icons/io5';

import CartaAntinarcoticosPDF from '@components/documentos/CartaAntinarcoticosPDF';
import CartaAntinarcoticosForm from '@components/documentos/CartaAntinarcoticosForm';
import { actualizarModulo, encontrarModulo } from '@services/api/configuracion';
import { paginarEmbarques } from '@services/api/embarques';
import { paginarListado } from '@services/api/listado';
import { listarSemanas } from '@services/api/semanas';
import { enviarCorreo } from '@services/api/email';
import { listarProductosSeguridad } from '@services/api/seguridad';
import { filterActiveContainerRows } from '@utils/contenedorEstado';
import {
  buildCartaAntinarcoticosData,
  buildCartaAntinarcoticosMailHtml,
  buildCartaAntinarcoticosMailSubject,
  buildCartaListadoRows,
  buildCartaZipBaseName,
  normalizeCartaConfig,
} from '@utils/cartaAntinarcoticos';
import { generateCartaAntinarcoticosExcelBuffer } from '@utils/generateCartaAntinarcoticosExcel';
import { useAuth } from '@hooks/useAuth';
import { getAppBaseUrl } from '@utils/appUrl';

const ENVIO_MODULE = 'cartaAntinarcoticosEnvio';
const CARTA_MODULE = 'cartaAntinarcoticos';

const blobToArrayBuffer = async (blob) => new Uint8Array(await blob.arrayBuffer());

const fileToDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

const resolveLogoForPdf = async (url) => {
  const source = String(url || '').trim();
  if (!source) {
    return '';
  }

  if (source.startsWith('data:')) {
    return source;
  }

  const absoluteSource = /^https?:\/\//i.test(source)
    ? source
    : `${getAppBaseUrl()}${source.startsWith('/') ? source : `/${source}`}`;

  try {
    const response = await fetch(absoluteSource);
    if (!response.ok) {
      throw new Error(`No se pudo cargar el logo: ${response.status}`);
    }

    const blob = await response.blob();
    return await fileToDataUrl(blob);
  } catch (error) {
    console.warn('No fue posible incrustar el logo para el PDF, se usara la URL original.', error);
    return absoluteSource;
  }
};

const normalizeEnvioConfig = (value) => {
  if (!value) {
    return { destinatarios: '', selloProducto: '' };
  }

  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    return {
      destinatarios: parsed?.destinatarios || '',
      selloProducto: String(parsed?.selloProducto || ''),
    };
  } catch (error) {
    return {
      destinatarios: typeof value === 'string' ? value : '',
      selloProducto: '',
    };
  }
};

const parseRecipients = (value) =>
  String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

const normalizeWeekKey = (value) => String(value || '').trim().toUpperCase();

const buildGroupKey = (embarque) =>
  String(
    embarque?.id
      || embarque?.anuncio
      || embarque?.sae
      || embarque?.booking
      || embarque?.bl
      || Math.random()
  );

const buildFallbackEmbarquesFromRows = (listados = []) => {
  const groupedRows = new Map();

  (Array.isArray(listados) ? listados : []).forEach((row) => {
    const embarque = row?.Embarque;
    const groupKey = buildGroupKey({
      id: row?.id_embarque || embarque?.id,
      anuncio: embarque?.anuncio,
      sae: embarque?.sae,
      booking: embarque?.booking,
      bl: embarque?.bl,
    });

    if (!groupedRows.has(groupKey)) {
      groupedRows.set(groupKey, embarque ? {
        ...embarque,
        id: embarque?.id || row?.id_embarque || null,
      } : {
        id: row?.id_embarque || null,
        anuncio: null,
        sae: null,
        booking: null,
        bl: null,
        Buque: null,
        Destino: null,
      });
    }
  });

  return Array.from(groupedRows.values());
};

const buildShipmentGroups = (embarques = [], listados = []) => {
  const rows = Array.isArray(listados) ? listados : [];

  return (Array.isArray(embarques) ? embarques : []).map((embarque) => {
    const matchedRows = rows.filter((row) => {
      const rowShipment = row?.Embarque;

      return (
        row?.id_embarque === embarque?.id
        || rowShipment?.id === embarque?.id
        || (embarque?.anuncio && rowShipment?.anuncio === embarque?.anuncio)
        || (embarque?.booking && (rowShipment?.booking === embarque?.booking || rowShipment?.bl === embarque?.booking))
        || (embarque?.bl && (rowShipment?.bl === embarque?.bl || rowShipment?.booking === embarque?.bl))
      );
    });

    const uniqueContainers = [...new Set(
      matchedRows.map((item) => item?.Contenedor?.contenedor).filter(Boolean)
    )];
    const totalBoxes = matchedRows.reduce((acc, item) => acc + Number(item?.cajas_unidades || 0), 0);

    return {
      key: buildGroupKey(embarque),
      embarque,
      listados: matchedRows,
      uniqueContainers,
      totalBoxes,
    };
  }).filter((group) => group.listados.length > 0);
};

export default function CartasAntinarcoticos() {
  const { getUser } = useAuth();
  const user = getUser();
  const isSuperAdmin = user?.id_rol === 'Super administrador';

  const [weeks, setWeeks] = useState([]);
  const [selectedWeek, setSelectedWeek] = useState('');
  const [weekInput, setWeekInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [groups, setGroups] = useState([]);
  const [selectedGroups, setSelectedGroups] = useState({});
  const [templateConfig, setTemplateConfig] = useState(normalizeCartaConfig());
  const [openPlantilla, setOpenPlantilla] = useState(false);
  const [envioConfig, setEnvioConfig] = useState({ destinatarios: '', selloProducto: '' });
  const [securityProducts, setSecurityProducts] = useState([]);
  const [draftDestinatarios, setDraftDestinatarios] = useState('');
  const [draftSelloProducto, setDraftSelloProducto] = useState('');
  const [openConfig, setOpenConfig] = useState(false);
  const [sendMode, setSendMode] = useState('attachments');

  const recipients = useMemo(
    () => parseRecipients(envioConfig.destinatarios),
    [envioConfig.destinatarios]
  );

  const selectedShipmentGroups = useMemo(
    () => groups.filter((group) => selectedGroups[group.key]),
    [groups, selectedGroups]
  );

  const serialProducts = useMemo(
    () => (Array.isArray(securityProducts) ? securityProducts : []).filter((item) => Boolean(item?.serial)),
    [securityProducts]
  );

  const selectedSelloProductName = useMemo(() => {
    const selectedProduct = serialProducts.find(
      (item) => String(item?.consecutivo || '') === String(envioConfig.selloProducto || '')
    );

    return selectedProduct?.name || selectedProduct?.nombre || '';
  }, [envioConfig.selloProducto, serialProducts]);

  useEffect(() => {
    const loadInitialData = async () => {
      try {
        const [weeksRes, cartaRes, envioRes, productsRes] = await Promise.all([
          listarSemanas(),
          encontrarModulo(CARTA_MODULE).catch(() => []),
          encontrarModulo(ENVIO_MODULE).catch(() => []),
          listarProductosSeguridad().catch(() => []),
        ]);

        const sortedWeeks = [...(weeksRes || [])].sort((a, b) =>
          String(b?.consecutivo || '').localeCompare(String(a?.consecutivo || ''))
        );

        const normalizedTemplate = normalizeCartaConfig(cartaRes?.[0]?.detalles);
        const normalizedEnvio = normalizeEnvioConfig(envioRes?.[0]?.detalles || envioRes?.[0]?.email_reporte);

        setWeeks(sortedWeeks);
        setTemplateConfig(normalizedTemplate);
        setEnvioConfig(normalizedEnvio);
        setSecurityProducts(Array.isArray(productsRes) ? productsRes : []);
        setDraftDestinatarios(normalizedEnvio.destinatarios || '');
        setDraftSelloProducto(normalizedEnvio.selloProducto || '');
      } catch (error) {
        console.error('Error cargando configuración de cartas:', error);
        window.alert('No fue posible cargar la configuración inicial de las cartas.');
      }
    };

    loadInitialData();
  }, []);

  useEffect(() => {
    if (!selectedWeek) {
      setGroups([]);
      setSelectedGroups({});
      return;
    }

    const loadWeekData = async () => {
      try {
        setLoading(true);
        const listadoRes = await paginarListado(1, 5000, {
          semana: selectedWeek,
          habilitado: true,
          includeSeriales: false,
        });

        const normalizedSelectedWeek = normalizeWeekKey(selectedWeek);
        const activeRows = filterActiveContainerRows(listadoRes?.data || []).filter(
          (item) => normalizeWeekKey(item?.Embarque?.semana?.consecutivo) === normalizedSelectedWeek
        );
        const embarquesResponse = await paginarEmbarques(1, 1000, { semana: selectedWeek }).catch((error) => {
          console.warn('No fue posible paginar embarques; se usara la informacion disponible en listado.', error);
          return null;
        });

        const embarquesSource = Array.isArray(embarquesResponse?.data) && embarquesResponse.data.length > 0
          ? embarquesResponse.data
          : buildFallbackEmbarquesFromRows(activeRows);
        const grouped = buildShipmentGroups(embarquesSource, activeRows);

        setGroups(grouped);
        setSelectedGroups(
          grouped.reduce((acc, group) => {
            acc[group.key] = true;
            return acc;
          }, {})
        );
      } catch (error) {
        console.error('Error cargando embarques de la semana:', error);
        setGroups([]);
        setSelectedGroups({});
        window.alert(
          error?.response?.data?.message
          || error?.message
          || 'No fue posible cargar los embarques de la semana seleccionada.'
        );
      } finally {
        setLoading(false);
      }
    };

    loadWeekData();
  }, [selectedWeek]);

  const handleSearchWeek = () => {
    const normalizedWeek = String(weekInput || '').trim();

    if (!normalizedWeek) {
      setSelectedWeek('');
      setGroups([]);
      setSelectedGroups({});
      return;
    }

    const matchedWeek = weeks.find(
      (week) => normalizeWeekKey(week?.consecutivo) === normalizeWeekKey(normalizedWeek)
    );

    if (!matchedWeek) {
      window.alert('Selecciona una semana valida de la lista.');
      return;
    }

    setWeekInput(matchedWeek.consecutivo || normalizedWeek.toUpperCase());
    setSelectedWeek(matchedWeek.consecutivo || normalizedWeek.toUpperCase());
  };

  const handleToggleAll = (checked) => {
    setSelectedGroups(
      groups.reduce((acc, group) => {
        acc[group.key] = checked;
        return acc;
      }, {})
    );
  };

  const handleSaveDestinatarios = async () => {
    try {
      await actualizarModulo({
        modulo: ENVIO_MODULE,
        detalles: JSON.stringify({
          destinatarios: draftDestinatarios,
          selloProducto: draftSelloProducto,
        }),
      });
      setEnvioConfig({
        destinatarios: draftDestinatarios,
        selloProducto: draftSelloProducto,
      });
      setOpenConfig(false);
      window.alert('La configuracion de envio se guardo correctamente.');
    } catch (error) {
      console.error('Error guardando destinatarios de cartas:', error);
      window.alert('No fue posible guardar la configuracion de envio.');
    }
  };

  // Genera el PDF de la carta de un embarque (el mismo que se envia por correo).
  const generarCartaPdf = async (group) => {
    const cartaBase = buildCartaAntinarcoticosData({ config: templateConfig, embarque: group.embarque, listados: group.listados });
    const carta = { ...cartaBase, urlLogo: await resolveLogoForPdf(cartaBase?.urlLogo) };
    const blob = await pdf(<CartaAntinarcoticosPDF carta={carta} />).toBlob();
    return { blob, carta };
  };

  // Ver: abre el PDF en una pestana nueva. La pestana se abre antes de generar para que el
  // navegador no la bloquee como ventana emergente.
  const verCarta = async (group) => {
    const ventana = window.open('', '_blank');
    try {
      const { blob } = await generarCartaPdf(group);
      const url = URL.createObjectURL(blob);
      if (ventana) ventana.location.href = url;
      else window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      if (ventana) ventana.close();
      console.error('Error generando la carta:', error);
      window.alert('No fue posible generar la carta.');
    }
  };

  const descargarCarta = async (group) => {
    try {
      const { blob, carta } = await generarCartaPdf(group);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${buildCartaZipBaseName({ semana: selectedWeek, embarque: carta.embarque })}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      console.error('Error generando la carta:', error);
      window.alert('No fue posible generar la carta.');
    }
  };

  // Al cerrar el modal de plantilla se recarga la configuracion para usar los cambios guardados.
  const cerrarPlantilla = async () => {
    setOpenPlantilla(false);
    try {
      const cartaRes = await encontrarModulo(CARTA_MODULE);
      setTemplateConfig(normalizeCartaConfig(cartaRes?.[0]?.detalles));
    } catch {
      // se conserva la configuracion anterior
    }
  };

  const handleSend = async () => {
    if (!selectedWeek) {
      window.alert('Selecciona una semana antes de enviar.');
      return;
    }

    if (selectedShipmentGroups.length === 0) {
      window.alert('Selecciona al menos un embarque para enviar.');
      return;
    }

    if (recipients.length === 0) {
      window.alert('Configura los destinatarios antes de enviar.');
      return;
    }

    try {
      setSending(true);
      const results = [];

      for (const group of selectedShipmentGroups) {
        const cartaBase = buildCartaAntinarcoticosData({
          config: templateConfig,
          embarque: group.embarque,
          listados: group.listados,
        });
        const carta = {
          ...cartaBase,
          urlLogo: await resolveLogoForPdf(cartaBase?.urlLogo),
        };

        const pdfBlob = await pdf(<CartaAntinarcoticosPDF carta={carta} />).toBlob();
        const pdfBytes = await blobToArrayBuffer(pdfBlob);
        const excelRows = buildCartaListadoRows({
          carta,
          listados: group.listados,
          selloProducto: envioConfig.selloProducto,
        });
        const excelBuffer = await generateCartaAntinarcoticosExcelBuffer(excelRows);
        const baseName = buildCartaZipBaseName({ semana: selectedWeek, embarque: carta.embarque });
        let correoPayload = {
          destinatario: recipients.join(','),
          asunto: buildCartaAntinarcoticosMailSubject({
            semana: selectedWeek,
            embarque: carta.embarque,
          }),
          cuerpo: buildCartaAntinarcoticosMailHtml({
            semana: selectedWeek,
            carta,
          }),
        };

        if (sendMode === 'zip') {
          const zip = new JSZip();
          zip.file(`${baseName}.pdf`, pdfBytes);
          zip.file(`Listado_${baseName}.xlsx`, excelBuffer);

          const zipBase64 = await zip.generateAsync({ type: 'base64' });
          correoPayload = {
            ...correoPayload,
            archivo: {
              nombre: `${baseName}.zip`,
              contenido: zipBase64,
              tipo: 'application/zip',
            },
          };
        } else {
          const pdfBase64 = btoa(
            Array.from(pdfBytes).map((byte) => String.fromCharCode(byte)).join('')
          );
          const excelBase64 = btoa(
            new Uint8Array(excelBuffer).reduce((acc, byte) => acc + String.fromCharCode(byte), '')
          );

          correoPayload = {
            ...correoPayload,
            archivos: [
              {
                nombre: `${baseName}.pdf`,
                contenido: pdfBase64,
                tipo: 'application/pdf',
              },
              {
                nombre: `Listado_${baseName}.xlsx`,
                contenido: excelBase64,
                tipo: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
              },
            ],
          };
        }

        const response = await enviarCorreo(correoPayload);

        results.push({
          anuncio: carta.embarque.numAnuncio,
          booking: carta.embarque.bl,
          success: Boolean(response?.success),
        });
      }

      const successCount = results.filter((item) => item.success).length;
      const failCount = results.length - successCount;

      if (failCount === 0) {
        window.alert(`Se enviaron ${successCount} correos correctamente.`);
        return;
      }

      const failedItems = results
        .filter((item) => !item.success)
        .map((item) => `Anuncio ${item.anuncio || 'N/A'} / Booking ${item.booking || 'N/A'}`)
        .join('\n');

      window.alert(
        `Se enviaron ${successCount} correos correctamente y ${failCount} fallaron.\n${failedItems}`
      );
    } catch (error) {
      console.error('Error enviando cartas antinarcóticos:', error);
      window.alert(`No fue posible completar el envío: ${error?.message || 'Error desconocido.'}`);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <div className="container-fluid px-0">
        <div className="mb-2">
          <h5 className="mb-0">Cartas antinarcóticos</h5>
          <div className="small text-muted">
            Selecciona una semana y envía un correo por embarque con la carta y el listado de contenedores.
          </div>
        </div>

        {/* Barra de acciones compacta: semana + buscar, formato + enviar, y a la derecha la configuracion */}
        <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
          <Form.Control
            size="sm"
            type="text"
            list="cartas-antinarcoticos-semanas"
            value={weekInput}
            onChange={(event) => setWeekInput(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') handleSearchWeek(); }}
            placeholder="Semana (Sxx-yyyy)"
            aria-label="Semana"
            style={{ width: '11rem' }}
          />
          <datalist id="cartas-antinarcoticos-semanas">
            {weeks.map((week) => (
              <option key={week.id || week.consecutivo} value={week.consecutivo}>
                {week.consecutivo}
              </option>
            ))}
          </datalist>
          <Button size="sm" variant="outline-primary" style={{ width: '6.5rem' }} onClick={handleSearchWeek} disabled={loading}>
            <FaSearch className="me-1" />Buscar
          </Button>

          <div className="vr mx-1" />

          <Form.Select
            size="sm"
            value={sendMode}
            onChange={(event) => setSendMode(event.target.value)}
            aria-label="Formato de envío"
            title="Formato de envío"
            style={{ width: '11rem' }}
          >
            <option value="zip">Envío en ZIP</option>
            <option value="attachments">Adjuntos separados</option>
          </Form.Select>
          <Button
            size="sm"
            onClick={handleSend}
            disabled={sending || loading || selectedShipmentGroups.length === 0}
          >
            <FaPaperPlane className="me-1" />
            {sending ? 'Enviando...' : `Enviar seleccionados${selectedShipmentGroups.length ? ` (${selectedShipmentGroups.length})` : ''}`}
          </Button>

          <div className="ms-auto d-flex gap-2">
            {isSuperAdmin && (
              <Button variant="outline-secondary" size="sm" onClick={() => setOpenConfig(true)}>
                <FaCog className="me-1" />Destinatarios
              </Button>
            )}
            <Button variant="outline-secondary" size="sm" onClick={() => setOpenPlantilla(true)}>
              <FaFileAlt className="me-1" />Plantilla
            </Button>
          </div>
        </div>

        <div className="small text-muted mb-2 d-flex flex-wrap align-items-center gap-1">
          <span className="me-1">Destinatarios:</span>
          {recipients.length > 0 ? (
            recipients.map((email) => (
              <Badge bg="light" text="dark" key={email} className="fw-normal border">{email}</Badge>
            ))
          ) : (
            <span>No hay destinatarios configurados.</span>
          )}
          <span className="ms-3">Sello: <span className="fw-semibold text-dark">{selectedSelloProductName || 'Último serial disponible'}</span></span>
        </div>

        <div>
          <div>
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-1">
              <div className="small fw-semibold">Embarques encontrados</div>
              <div className="d-flex align-items-center gap-3 small">
                <span className="text-muted">
                  {groups.length} embarques | {selectedShipmentGroups.length} seleccionados
                </span>
                <Form.Check
                  type="checkbox"
                  id="select-all-cartas"
                  className="mb-0"
                  label="Seleccionar todos"
                  checked={groups.length > 0 && selectedShipmentGroups.length === groups.length}
                  onChange={(event) => handleToggleAll(event.target.checked)}
                />
              </div>
            </div>

            <style>{'.proforma-accion{background:none;border:0;padding:0;line-height:1;color:#9aa0a6;cursor:pointer}.proforma-accion:hover{color:#343a40}'}</style>
            <div className="table-responsive">
              <table className="table table-striped table-bordered table-sm text-center align-middle mb-0">
                <thead className="align-middle">
                  <tr>
                    <th className="text-custom-small text-center align-middle">Sel</th>
                    <th className="text-custom-small text-center align-middle">Semana</th>
                    <th className="text-custom-small text-center align-middle">Anuncio</th>
                    <th className="text-custom-small text-center align-middle">Booking</th>
                    <th className="text-custom-small text-center align-middle">Buque</th>
                    <th className="text-custom-small text-center align-middle">Destino</th>
                    <th className="text-custom-small text-center align-middle">Contenedores</th>
                    <th className="text-custom-small text-center align-middle">Cajas</th>
                    <th className="text-custom-small text-center align-middle">PDF</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && (
                    <tr>
                      <td colSpan={9} className="text-custom-small py-4 text-muted">Cargando embarques...</td>
                    </tr>
                  )}

                  {!loading && groups.length === 0 && (
                    <tr>
                      <td colSpan={9} className="text-custom-small py-4 text-muted">
                        {selectedWeek
                          ? 'No se encontraron embarques con listado para esa semana.'
                          : 'Busca una semana para cargar la información.'}
                      </td>
                    </tr>
                  )}

                  {!loading && groups.map((group) => (
                    <tr key={group.key}>
                      <td className="text-custom-small text-center align-middle text-nowrap">
                        <Form.Check
                          className="d-flex justify-content-center m-0"
                          type="checkbox"
                          checked={Boolean(selectedGroups[group.key])}
                          onChange={(event) => {
                            const checked = event.target.checked;
                            setSelectedGroups((prev) => ({ ...prev, [group.key]: checked }));
                          }}
                        />
                      </td>
                      <td className="text-custom-small text-center align-middle text-nowrap">{selectedWeek}</td>
                      <td className="text-custom-small text-center align-middle text-nowrap">{group.embarque?.anuncio || group.embarque?.sae || 'N/A'}</td>
                      <td className="text-custom-small text-center align-middle text-nowrap">{group.embarque?.booking || group.embarque?.bl || 'N/A'}</td>
                      <td className="text-custom-small text-center align-middle text-nowrap">{group.embarque?.Buque?.buque || 'No registrado'}</td>
                      <td className="text-custom-small text-center align-middle text-nowrap">{group.embarque?.Destino?.destino || group.embarque?.Destino?.cod || 'No registrado'}</td>
                      <td className="text-custom-small text-center align-middle text-nowrap">{group.uniqueContainers.length}</td>
                      <td className="text-custom-small text-center align-middle text-nowrap">{group.totalBoxes}</td>
                      <td className="text-custom-small">
                        <div className="d-flex justify-content-center gap-3">
                          <button type="button" className="proforma-accion" title="Ver carta" onClick={() => verCarta(group)}>
                            <IoEyeSharp size={16} />
                          </button>
                          <button type="button" className="proforma-accion" title="Descargar carta" onClick={() => descargarCarta(group)}>
                            <FiDownload size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <Modal show={openConfig} onHide={() => setOpenConfig(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title>Configuracion de envio</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Row className="g-3">
            <Col xs={12}>
              <Form.Group>
                <Form.Label>Correos separados por coma</Form.Label>
                <Form.Control
                  as="textarea"
                  rows={4}
                  value={draftDestinatarios}
                  onChange={(event) => setDraftDestinatarios(event.target.value)}
                  placeholder="correo1@empresa.com, correo2@empresa.com"
                />
              </Form.Group>
            </Col>
            <Col xs={12}>
              <Form.Group>
                <Form.Label>Articulo para la columna SELLO</Form.Label>
                <Form.Select
                  value={draftSelloProducto}
                  onChange={(event) => setDraftSelloProducto(event.target.value)}
                >
                  <option value="">Ultimo serial disponible</option>
                  {serialProducts.map((product) => (
                    <option key={product.consecutivo} value={product.consecutivo}>
                      {product.name || product.nombre}
                    </option>
                  ))}
                </Form.Select>
                <Form.Text className="text-muted">
                  Si eliges un articulo, el Excel usara el ultimo serial actualizado de ese producto.
                </Form.Text>
              </Form.Group>
            </Col>
          </Row>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={() => setOpenConfig(false)}>
            Cancelar
          </Button>
          <Button onClick={handleSaveDestinatarios}>Guardar</Button>
        </Modal.Footer>
      </Modal>
      <Modal show={openPlantilla} onHide={cerrarPlantilla} size="xl" dialogClassName="modal-plantilla-carta" scrollable>
        <style>{".modal-plantilla-carta{max-width:min(1400px,95vw)}"}</style>
        <Modal.Header closeButton className="py-2">
          <Modal.Title className="h6 mb-0">Plantilla de la carta antinarcóticos</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {openPlantilla && <CartaAntinarcoticosForm />}
        </Modal.Body>
      </Modal>
    </>
  );
}
