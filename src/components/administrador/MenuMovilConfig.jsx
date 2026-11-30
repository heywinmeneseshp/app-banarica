import React, { useEffect, useState } from 'react';
import { Button, Form } from 'react-bootstrap';
import { FaWifi } from 'react-icons/fa';
import { actualizarModulo, encontrarModulo } from '@services/api/configuracion';
import { menuCompleto } from '@utils/configMenu';
import { MODULO_MENU_MOVIL, ITEMS_OFFLINE } from '@utils/menuMovil';

// Configuracion > Vista movil: que items del menu se muestran en el celular (o en la app instalada).
// Solo cambia lo que se ve en el movil; los permisos de cada usuario siguen igual.
const TITULOS = {
  maestros: 'Maestros', transporte: 'Transporte', seguridad: 'Seguridad', costos: 'Costos', almacen: 'Almacen', informes: 'Informes',
};

export default function MenuMovilConfig() {
  const [seleccion, setSeleccion] = useState(new Set());
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState('');

  useEffect(() => {
    encontrarModulo(MODULO_MENU_MOVIL)
      .then((res) => {
        const detalles = JSON.parse(res?.[0]?.detalles || '{}');
        setSeleccion(new Set(Array.isArray(detalles.items) ? detalles.items : []));
      })
      .catch(() => setSeleccion(new Set()))
      .finally(() => setCargando(false));
  }, []);

  const alternar = (clave) => setSeleccion((prev) => {
    const nuevo = new Set(prev);
    if (nuevo.has(clave)) nuevo.delete(clave); else nuevo.add(clave);
    return nuevo;
  });
  const alternarGrupo = (menu, marcar) => setSeleccion((prev) => {
    const nuevo = new Set(prev);
    (menuCompleto[menu] || []).forEach(([clave]) => {
      const k = `${menu}:${clave}`;
      if (marcar) nuevo.add(k); else nuevo.delete(k);
    });
    return nuevo;
  });

  const guardar = async () => {
    setGuardando(true);
    setMensaje('');
    try {
      await actualizarModulo({ modulo: MODULO_MENU_MOVIL, detalles: JSON.stringify({ items: [...seleccion] }) });
      setMensaje(seleccion.size ? 'Menu movil guardado.' : 'Guardado: sin items marcados, en el movil se ve el menu completo.');
    } catch {
      setMensaje('No fue posible guardar el menu movil.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="border rounded p-3 mb-3">
      <div className="d-flex justify-content-between align-items-center mb-2">
        <h6 className="mb-0">Vista movil</h6>
        <Button size="sm" variant="success" onClick={guardar} disabled={guardando || cargando}>
          {guardando ? 'Guardando...' : 'Guardar menu movil'}
        </Button>
      </div>
      <p className="small text-muted mb-2">
        Items del menu que se muestran en el celular o en la app instalada. Si no marcas ninguno, se ve el menu completo.
        Cada usuario sigue viendo solo lo que tiene permitido. <FaWifi className="text-success" /> = permite guardar sin internet.
      </p>
      {cargando ? <div className="small text-muted">Cargando...</div> : (
        <div className="row g-2">
          {Object.keys(TITULOS).filter((m) => menuCompleto[m]).map((menu) => {
            const items = menuCompleto[menu];
            const todos = items.every(([clave]) => seleccion.has(`${menu}:${clave}`));
            return (
              <div key={menu} className="col-12 col-md-6 col-xl-4">
                <div className="border rounded p-2 h-100">
                  <Form.Check
                    type="checkbox"
                    id={`movil-${menu}`}
                    className="fw-semibold small mb-1"
                    label={TITULOS[menu]}
                    checked={todos}
                    onChange={(e) => alternarGrupo(menu, e.target.checked)}
                  />
                  {items.map(([clave, etiqueta]) => {
                    const k = `${menu}:${clave}`;
                    return (
                      <Form.Check
                        key={k}
                        type="checkbox"
                        id={`movil-${k}`}
                        className="small ms-3"
                        checked={seleccion.has(k)}
                        onChange={() => alternar(k)}
                        label={(
                          <span className="d-inline-flex align-items-center gap-1">
                            {etiqueta}
                            {ITEMS_OFFLINE.includes(k) && <FaWifi className="text-success" size={11} title="Permite guardar sin internet" />}
                          </span>
                        )}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {mensaje && <div className="small mt-2 text-success">{mensaje}</div>}
    </div>
  );
}
