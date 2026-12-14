import React, { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Form } from 'react-bootstrap';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine,
} from 'recharts';
import { FaBoxes, FaCalendarAlt, FaChartLine, FaGlobeAmericas, FaShip, FaUserTie } from 'react-icons/fa';
import endPoints from '@services/api';

// Informe "Exportado": cajas exportadas por semana del año (Listado habilitado, por la semana del
// embarque), totales por semestre (el primero termina en la ultima semana de junio), porcentaje de
// contenedores llenados en puerto / finca y desglose por cliente, destino y naviera.

const fmt = (n) => Number(n || 0).toLocaleString('es-CO');
const COLOR = { s1: '#0d6efd', s2: '#6f42c1', total: '#198754', puerto: '#0d6efd', finca: '#20c997' };

function Kpi({ titulo, subtitulo, datos, color, icono }) {
  return (
    <div className="col-12 col-md-4">
      <div className="card border-0 shadow-sm h-100 overflow-hidden">
        <div style={{ height: 4, background: color }} />
        <div className="card-body py-3">
          <div className="d-flex align-items-start justify-content-between">
            <div>
              <div className="text-uppercase text-muted fw-semibold" style={{ fontSize: '0.7rem', letterSpacing: '0.04em' }}>{titulo}</div>
              <div className="fw-bold lh-1 mt-1" style={{ fontSize: '1.9rem' }}>
                {fmt(datos?.cajas)} <span className="fs-6 fw-normal text-muted">cajas</span>
              </div>
              <div className="small text-muted mt-1">{fmt(datos?.contenedores)} contenedores · {subtitulo}</div>
            </div>
            <div className="rounded-3 d-flex align-items-center justify-content-center" style={{ width: 40, height: 40, background: `${color}1a`, color }}>
              {icono}
            </div>
          </div>
          {Number(datos?.contenedores) > 0 && (
            <div className="mt-3">
              <div className="progress" style={{ height: 10 }}>
                <div className="progress-bar" style={{ width: `${datos.porcentaje_puerto}%`, background: COLOR.puerto }} title={`Puerto ${datos.porcentaje_puerto}%`} />
                <div className="progress-bar" style={{ width: `${datos.porcentaje_finca}%`, background: COLOR.finca }} title={`Finca ${datos.porcentaje_finca}%`} />
              </div>
              <div className="d-flex justify-content-between small mt-1">
                <span>
                  <span className="d-inline-block rounded-circle me-1" style={{ width: 8, height: 8, background: COLOR.puerto }} />
                  Puerto <b>{datos.porcentaje_puerto}%</b> <span className="text-muted">({fmt(datos.contenedores_puerto)})</span>
                </span>
                <span>
                  <span className="d-inline-block rounded-circle me-1" style={{ width: 8, height: 8, background: COLOR.finca }} />
                  Finca <b>{datos.porcentaje_finca}%</b> <span className="text-muted">({fmt(datos.contenedores_finca)})</span>
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Ranking (cliente, destino o naviera): porcentaje de cajas, cajas y contenedores.
function Ranking({ titulo, icono, filas = [], color }) {
  return (
    <div className="col-12 col-lg-4">
      <div className="card border-0 shadow-sm h-100">
        <div className="card-header bg-white border-0 pt-3 pb-1 d-flex align-items-center gap-2">
          <span style={{ color }}>{icono}</span>
          <span className="fw-semibold small">{titulo}</span>
          <span className="badge text-bg-light border ms-auto fw-normal">{filas.length}</span>
        </div>
        <div className="card-body pt-2" style={{ maxHeight: 250, overflowY: 'auto' }}>
          {filas.length === 0 && <div className="small text-muted">Sin datos.</div>}
          {filas.map((f, i) => (
            <div key={f.nombre} className="d-flex align-items-center gap-2 mb-2">
              <span className="text-muted text-end" style={{ width: 18, fontSize: '0.72rem' }}>{i + 1}</span>
              <div className="flex-grow-1" style={{ minWidth: 0 }}>
                <div className="d-flex justify-content-between align-items-baseline" style={{ fontSize: '0.8rem' }}>
                  <span className="text-truncate me-2" title={f.nombre}>{f.nombre}</span>
                  <span className="fw-bold">{f.porcentaje}%</span>
                </div>
                <div className="progress mt-1" style={{ height: 5, background: '#eef1f4' }}>
                  <div className="progress-bar" style={{ width: `${f.porcentaje}%`, background: color }} />
                </div>
                <div className="text-muted" style={{ fontSize: '0.7rem' }}>{fmt(f.cajas)} cajas · {fmt(f.contenedores)} contenedores</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function TooltipSemana({ active, payload }) {
  if (!active || !payload?.length) return null;
  const s = payload[0].payload;
  return (
    <div className="bg-white border shadow-sm px-3 py-2 small">
      <div className="fw-semibold">Semana {s.semana}</div>
      <div className="text-muted" style={{ fontSize: '0.72rem' }}>{String(s.fecha_inicio || '').slice(0, 10)} a {String(s.fecha_fin || '').slice(0, 10)}</div>
      <div className="mt-1"><b>{fmt(s.cajas)}</b> cajas</div>
      <div>{fmt(s.contenedores)} contenedores <span className="text-muted">({fmt(s.contenedores_puerto)} puerto)</span></div>
    </div>
  );
}

export default function InfoExportado() {
  const anhoActual = new Date().getFullYear();
  const [anho, setAnho] = useState(2026);
  const [data, setData] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    setCargando(true);
    setError('');
    try {
      const res = await axios.get(endPoints.informes.exportado(anho));
      setData(res.data);
    } catch (e) {
      setError(e?.response?.data?.message || 'No fue posible cargar el informe.');
      setData(null);
    } finally {
      setCargando(false);
    }
  }, [anho]);

  useEffect(() => { cargar(); }, [cargar]);

  const semanas = useMemo(() => data?.semanas || [], [data]);
  const s1 = semanas.filter((s) => s.semestre === 1);
  const s2 = semanas.filter((s) => s.semestre === 2);
  const rango = (s) => (s.length ? `semanas ${s[0].semana} a ${s[s.length - 1].semana}` : 'sin semanas');
  const promedio = semanas.length ? Math.round(semanas.reduce((a, s) => a + s.cajas, 0) / semanas.length) : 0;
  const maxima = semanas.reduce((m, s) => (s.cajas > (m?.cajas || 0) ? s : m), null);
  const corte = s2.length ? s2[0].semana : null;
  const anhos = [];
  for (let a = Math.max(anhoActual, 2026); a >= 2022; a -= 1) anhos.push(a);

  return (
    <div className="exportado-plano container-fluid py-3 px-4" >
      <style>{'.exportado-plano .card, .exportado-plano .card-header, .exportado-plano .progress, .exportado-plano .progress-bar, .exportado-plano .form-select, .exportado-plano .badge { border-radius: 0 !important; }'}</style>
      <div className="d-flex flex-wrap align-items-center gap-3 mb-3">
        <div>
          <h4 className="mb-0 fw-bold">Exportado</h4>
          <div className="small text-muted">Cajas exportadas por semana de embarque</div>
        </div>
        <div className="ms-auto d-flex align-items-center gap-2">
          {cargando && <span className="spinner-border spinner-border-sm text-secondary" role="status" />}
          <FaCalendarAlt className="text-muted" />
          <Form.Select size="sm" className="rounded-3" style={{ width: '7rem' }} value={anho} onChange={(e) => setAnho(Number(e.target.value))}>
            {anhos.map((a) => <option key={a} value={a}>{a}</option>)}
          </Form.Select>
        </div>
      </div>
      {error && <div className="alert alert-danger py-2 small">{error}</div>}

      {data && (
        <>
          <div className="row g-3 mb-3">
            <Kpi titulo="Primer semestre" subtitulo={rango(s1)} datos={data.primerSemestre} color={COLOR.s1} icono={<FaBoxes />} />
            <Kpi titulo="Segundo semestre" subtitulo={rango(s2)} datos={data.segundoSemestre} color={COLOR.s2} icono={<FaBoxes />} />
            <Kpi titulo={`Total ${data.anho}`} subtitulo={`${semanas.length} semanas`} datos={data.total} color={COLOR.total} icono={<FaChartLine />} />
          </div>

          {semanas.length > 0 && (
            <div className="card border-0 shadow-sm mb-3">
              <div className="card-header bg-white border-0 pt-3 pb-0 d-flex flex-wrap align-items-center gap-3">
                <span className="fw-semibold">Cajas por semana</span>
                <span className="small text-muted">
                  Promedio <b className="text-dark">{fmt(promedio)}</b>
                  {maxima && <> · Máxima <b className="text-dark">{fmt(maxima.cajas)}</b> (sem. {maxima.semana})</>}
                </span>
              </div>
              <div className="card-body pt-2">
                <div style={{ width: '100%', height: 'calc(100vh - 660px)', minHeight: 240 }}>
                  <ResponsiveContainer>
                    <AreaChart data={semanas} margin={{ top: 10, right: 16, left: 6, bottom: 0 }}>
                      <defs>
                        <linearGradient id="gradExportado" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={COLOR.total} stopOpacity={0.28} />
                          <stop offset="100%" stopColor={COLOR.total} stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e9ecef" />
                      <XAxis dataKey="semana" tick={{ fontSize: 11, fill: '#6c757d' }} tickLine={false} axisLine={{ stroke: '#dee2e6' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#6c757d' }} tickFormatter={(v) => fmt(v)} width={64} tickLine={false} axisLine={false} />
                      <Tooltip content={<TooltipSemana />} />
                      <ReferenceLine y={promedio} stroke="#adb5bd" strokeDasharray="4 4" label={{ value: 'Promedio', position: 'insideTopRight', fontSize: 10, fill: '#6c757d' }} />
                      {corte && (
                        <ReferenceLine x={corte} stroke={COLOR.s2} strokeDasharray="3 3" label={{ value: '2.º semestre', position: 'insideTopLeft', fontSize: 10, fill: COLOR.s2 }} />
                      )}
                      <Area type="monotone" dataKey="cajas" stroke={COLOR.total} strokeWidth={2.5} fill="url(#gradExportado)"
                        dot={{ r: 2.5, strokeWidth: 1.5, fill: '#fff' }} activeDot={{ r: 5 }} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          <div className="row g-3">
            <Ranking titulo="Por cliente" icono={<FaUserTie />} filas={data.porCliente} color="#0d6efd" />
            <Ranking titulo="Por destino" icono={<FaGlobeAmericas />} filas={data.porDestino} color="#fd7e14" />
            <Ranking titulo="Por naviera" icono={<FaShip />} filas={data.porNaviera} color="#6f42c1" />
          </div>
        </>
      )}
    </div>
  );
}
