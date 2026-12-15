import React, { useEffect, useRef, useState } from 'react';
import { pdf } from '@react-pdf/renderer';

import CartaAntinarcoticosPDF from '@components/documentos/CartaAntinarcoticosPDF';
import useCartaAntinarcoticos from '@hooks/useCartaAntinarcoticos';

const EMBARQUE_FIELDS = [
  ['agenciaAduanas', 'Agencia de aduanas'],
  ['nitAgenciaAduanas', 'NIT agencia de aduanas'],
  ['vuce', 'VUCE'],
  ['ciudadOrigenMercancia', 'Ciudad origen mercancia']
];

const CartaAntinarcoticosForm = () => {
  const {
    empresa,
    destinatario,
    signatory,
    embarque,
    urlLogo,
    logoDataUrl,
    guardarConfiguracion,
    loading,
    isInitialized,
    error
  } = useCartaAntinarcoticos();

  const [formState, setFormState] = useState({
    empresa: {},
    destinatario: {},
    signatory: {},
    embarque: {},
    urlLogo: '',
    logoDataUrl: ''
  });
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const previewUrlRef = useRef('');

  useEffect(() => {
    if (!isInitialized) {
      return;
    }

    setFormState({
      empresa: empresa || {},
      destinatario: destinatario || {},
      signatory: signatory || {},
      embarque: embarque || {},
      urlLogo: urlLogo || '',
      logoDataUrl: logoDataUrl || ''
    });
  }, [empresa, destinatario, signatory, embarque, urlLogo, logoDataUrl, isInitialized]);

  useEffect(() => () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
  }, []);

  const updateSection = (section, name, value) => {
    setFormState((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        [name]: value
      }
    }));
  };

  const handleChangeEmpresa = (e) => {
    const { name, value } = e.target;
    updateSection('empresa', name, value);
  };

  const handleChangeDestinatario = (e) => {
    const { name, value } = e.target;
    updateSection('destinatario', name, value);
  };

  const handleChangeSignatory = (e) => {
    const { name, value } = e.target;
    updateSection('signatory', name, value);
  };

  const handleChangeEmbarque = (e) => {
    const { name, value } = e.target;
    updateSection('embarque', name, value);
  };

  const buildCartaData = async () => {
    const fechaEmision = new Date().toLocaleDateString('es-ES', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });

    return {
      fechaEmision,
      empresa: formState.empresa,
      destinatario: formState.destinatario,
      signatory: formState.signatory,
      urlLogo: formState.logoDataUrl || formState.urlLogo || '',
      logoDataUrl: formState.logoDataUrl,
      embarque: {
        ...formState.embarque,
        destinoFinal: formState.embarque?.puertoDestino,
        porcentajeVacio: 'cero porcentajes vacios',
        direccionImportador: formState.embarque?.direccionImportador || '[Direccion del Importador - Pendiente de ingreso]',
        telefonoImportador: formState.embarque?.telefonoImportador || '[Telefono del Importador - Pendiente de ingreso]',
        vuce: formState.embarque?.vuce || '[Pendiente]'
      }
    };
  };

  const generarCarta = async () => {
    const carta = await buildCartaData();
    const blob = await pdf(<CartaAntinarcoticosPDF carta={carta} />).toBlob();
    const nextUrl = URL.createObjectURL(blob);

    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }

    previewUrlRef.current = nextUrl;
    setPdfPreviewUrl(nextUrl);
  };

  // Vista previa automatica al abrir: se genera una vez, cuando ya cargo la configuracion guardada.
  const vistaInicialRef = useRef(false);
  useEffect(() => {
    // Espera a que el formulario tenga los datos cargados (se copian en otro efecto).
    if (!isInitialized || vistaInicialRef.current || !Object.keys(formState.empresa || {}).length) return;
    vistaInicialRef.current = true;
    generarCarta().catch((previewError) => console.error('Error generando vista previa PDF:', previewError));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInitialized, formState]);

  const handleSaveConfig = async () => {
    try {
      setSaving(true);
      await guardarConfiguracion(formState);
      await generarCarta();
      window.alert('Configuracion guardada correctamente.');
    } catch (saveError) {
      console.error('Error guardando configuracion de carta:', saveError);
      window.alert(saveError?.message || 'No fue posible guardar la configuracion.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerate = async (e) => {
    e.preventDefault();

    try {
      await generarCarta();
    } catch (previewError) {
      console.error('Error generando vista previa PDF:', previewError);
      window.alert('No fue posible generar la vista previa en PDF.');
    }
  };

  const handlePrint = () => {
    if (!pdfPreviewUrl) return;

    const printWindow = window.open(pdfPreviewUrl, '_blank');
    if (printWindow) {
      printWindow.focus();
    }
  };

  return (
    <div className="row g-3 plantilla-form">
      <style>{'.plantilla-form .plantilla-seccion{font-size:.75rem;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#198754;border-bottom:1px solid #e9ecef;padding-bottom:.25rem;margin-bottom:.5rem}'}</style>
      {loading && !isInitialized && (
        <div className="col-12 text-muted">Cargando configuracion...</div>
      )}

      {error && (
        <div className="col-12">
          <div className="alert alert-warning mb-0" role="alert">
            {error}
          </div>
        </div>
      )}

      <div className="col-12 col-xl-6">
        <form onSubmit={handleGenerate}>
          <div className="mb-3">
            <div>
              <div className="plantilla-seccion">Datos de la empresa exportadora</div>
              
              <div className="row g-2">
                <div className="col-12">
                  <label htmlFor="exportador" className="form-label small text-muted mb-0">Nombre de la empresa</label>
                  <input type="text" className="form-control form-control-sm" id="exportador" name="exportador" value={formState.empresa?.exportador || ''} onChange={handleChangeEmpresa} required />
                </div>
                <div className="col-md-6">
                  <label htmlFor="nit" className="form-label small text-muted mb-0">NIT</label>
                  <input type="text" className="form-control form-control-sm" id="nit" name="nit" value={formState.empresa?.nit || ''} onChange={handleChangeEmpresa} required />
                </div>
                <div className="col-md-6">
                  <label htmlFor="telefonoExportador" className="form-label small text-muted mb-0">Telefono</label>
                  <input type="text" className="form-control form-control-sm" id="telefonoExportador" name="telefonoExportador" value={formState.empresa?.telefonoExportador || ''} onChange={handleChangeEmpresa} required />
                </div>
                <div className="col-md-7">
                  <label htmlFor="direccionExportador" className="form-label small text-muted mb-0">Direccion</label>
                  <input type="text" className="form-control form-control-sm" id="direccionExportador" name="direccionExportador" value={formState.empresa?.direccionExportador || ''} onChange={handleChangeEmpresa} required />
                </div>
                <div className="col-md-5">
                  <label htmlFor="ciudadEmision" className="form-label small text-muted mb-0">Ciudad de emision</label>
                  <input type="text" className="form-control form-control-sm" id="ciudadEmision" name="ciudadEmision" value={formState.empresa?.ciudadEmision || ''} onChange={handleChangeEmpresa} required />
                </div>
              </div>
            </div>
          </div>

          <div className="mb-3">
            <div>
              <div className="plantilla-seccion">Datos del destinatario</div>
              <div className="row g-2">
                <div className="col-md-6">
                  <label htmlFor="destinatarioPrincipal" className="form-label small text-muted mb-0">Destinatario principal</label>
                  <input type="text" className="form-control form-control-sm" id="destinatarioPrincipal" name="destinatarioPrincipal" value={formState.destinatario?.destinatarioPrincipal || ''} onChange={handleChangeDestinatario} required />
                </div>
                <div className="col-md-6">
                  <label htmlFor="departamento" className="form-label small text-muted mb-0">Departamento o compania</label>
                  <input type="text" className="form-control form-control-sm" id="departamento" name="departamento" value={formState.destinatario?.departamento || ''} onChange={handleChangeDestinatario} required />
                </div>
              </div>
            </div>
          </div>

          <div className="mb-3">
            <div>
              <div className="plantilla-seccion">Datos del firmante</div>
              <div className="row g-2">
                <div className="col-md-6">
                  <label htmlFor="nombreRepresentante" className="form-label small text-muted mb-0">Nombre del representante</label>
                  <input type="text" className="form-control form-control-sm" id="nombreRepresentante" name="nombreRepresentante" value={formState.signatory?.nombreRepresentante || ''} onChange={handleChangeSignatory} required />
                </div>
                <div className="col-md-3">
                  <label htmlFor="cedula" className="form-label small text-muted mb-0">Cedula</label>
                  <input type="text" className="form-control form-control-sm" id="cedula" name="cedula" value={formState.signatory?.cedula || ''} onChange={handleChangeSignatory} required />
                </div>
                <div className="col-md-3">
                  <label htmlFor="celular" className="form-label small text-muted mb-0">Celular</label>
                  <input type="text" className="form-control form-control-sm" id="celular" name="celular" value={formState.signatory?.celular || ''} onChange={handleChangeSignatory} />
                </div>
                <div className="col-12">
                  <label htmlFor="cargo" className="form-label small text-muted mb-0">Cargo</label>
                  <input type="text" className="form-control form-control-sm" id="cargo" name="cargo" value={formState.signatory?.cargo || ''} onChange={handleChangeSignatory} required />
                </div>
              </div>
            </div>
          </div>

          <div className="mb-3">
            <div>
              <div className="plantilla-seccion">Datos base del embarque</div>
              <div className="row g-2">
                {EMBARQUE_FIELDS.map(([field, label]) => (
                  <div key={field} className={field === 'mercanciaCantidad' ? 'col-12' : 'col-md-6'}>
                    <label htmlFor={field} className="form-label small text-muted mb-0">{label}</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      id={field}
                      name={field}
                      value={formState.embarque?.[field] || ''}
                      onChange={handleChangeEmbarque}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="border-top pt-2">
            <div>
              <div className="d-flex flex-column flex-md-row gap-2 justify-content-end">
                <button type="button" className="btn btn-sm btn-outline-primary" onClick={handleSaveConfig} disabled={saving}>
                  {saving ? 'Guardando...' : 'Guardar configuracion'}
                </button>
                <button type="submit" className="btn btn-sm btn-primary">
                  Generar vista previa
                </button>
                <button type="button" onClick={handlePrint} className="btn btn-sm btn-success" disabled={!pdfPreviewUrl}>
                  Imprimir / PDF
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>

      <div className="col-12 col-xl-6">
        <div className="h-100">
          <div>
            <div className="plantilla-seccion">Vista previa de la carta antinarcoticos</div>
            {pdfPreviewUrl ? (
              <div className="border rounded overflow-hidden bg-white" style={{ minHeight: '75vh' }}>
                <iframe
                  title="Vista previa PDF carta antinarcoticos"
                  src={pdfPreviewUrl}
                  className="w-100 border-0"
                  style={{ minHeight: '75vh' }}
                />
              </div>
            ) : (
              <div className="text-center text-muted py-5">
                <p>La pagina carga la configuracion guardada. Cuando hagas cambios, puedes guardarlos y luego generar la vista previa.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CartaAntinarcoticosForm;
