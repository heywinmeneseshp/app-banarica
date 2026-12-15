import React, { useEffect, useState } from 'react';
import { Alert, Badge, Button } from 'react-bootstrap';
import CatalogoCrud from './CatalogoCrud';
import { costosGet, formatoNumero } from './costosApi';
import { listarCombos } from '@services/api/combos';
import { listarClientes } from '@services/api/clientes';
import { listarProductos } from '@services/api/productos';

export function ProveedoresTab({ onCambio }) {
  return (
    <CatalogoCrud
      titulo="Proveedores"
      singular="proveedor"
      endpoint="/proveedores-local"
      claveFila="nit"
      vacio={{ nit: '', nombre: '', razon_social: '' }}
      filtrarTexto={(f) => [f.nit, f.nombre, f.razon_social]}
      columnas={[
        { etiqueta: 'NIT', campo: 'nit' },
        { etiqueta: 'Nombre', campo: 'nombre' },
        { etiqueta: 'Razón social', campo: 'razon_social' },
      ]}
      campos={[
        { clave: 'nit', etiqueta: 'NIT', requerido: true, soloAlCrear: true, placeholder: 'Ej. 900123456' },
        { clave: 'nombre', etiqueta: 'Nombre', requerido: true },
        { clave: 'razon_social', etiqueta: 'Razón social', ancho: 12, placeholder: 'Opcional' },
      ]}
      eliminar={(f) => ({ ruta: '/proveedores-local', cuerpo: { nit: f.nit } })}
      masivo={{
        apiUrl: '/proveedores-local',
        templateName: 'plantilla_proveedores',
        notas: ['NIT y Nombre son obligatorios.', 'Si el NIT ya existe, se actualizan su nombre y razón social; si no, se crea el proveedor.'],
        columns: [
          { key: 'nit', label: 'NIT', required: true, example: '900123456' },
          { key: 'nombre', label: 'Nombre', required: true, example: 'Proveedor Ejemplo' },
          { key: 'razon_social', label: 'Razon Social', required: false, example: 'Proveedor Ejemplo S.A.S' },
        ],
      }}
      onCambio={onCambio}
    />
  );
}

export function ItemsTab({ onCambio }) {
  const [tiposCosto, setTiposCosto] = useState([]);
  const [combos, setCombos] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [articulos, setArticulos] = useState([]);

  useEffect(() => {
    costosGet('/tipos-costo').then(setTiposCosto).catch(() => setTiposCosto([]));
    listarCombos().then((d) => setCombos(Array.isArray(d) ? d : [])).catch(() => setCombos([]));
    listarClientes().then((d) => setClientes(Array.isArray(d) ? d : [])).catch(() => setClientes([]));
    // Solo articulos con serial: son los que quedan registrados como usados en cada contenedor.
    listarProductos().then((d) => setArticulos((Array.isArray(d) ? d : []).filter((a) => Number(a.serial) === 1))).catch(() => setArticulos([]));
  }, []);
  const nombreCombo = (id) => combos.find((c) => Number(c.id) === Number(id))?.nombre || `#${id}`;
  const nombreCliente = (id) => {
    const c = clientes.find((x) => Number(x.id) === Number(id));
    return c ? (c.cod || c.razon_social) : `#${id}`;
  };

  return (
    <CatalogoCrud
      titulo="Maestro de ítems"
      anchoModal="75vw"
      singular="ítem"
      endpoint="/items-catalog"
      vacio={{ codigo: '', nombre: '', descripcion: '', unidad: '', precio_ref: '', tipo_costo_default: '', tipos_caja: [], clientes: [], reparto_articulo: '' }}
      filtrarTexto={(f) => [f.codigo, f.nombre, f.descripcion]}
      columnas={[
        { etiqueta: 'Código', campo: 'codigo' },
        { etiqueta: 'Nombre', campo: 'nombre' },
        { etiqueta: 'Descripción', campo: 'descripcion' },
        { etiqueta: 'Unidad', campo: 'unidad' },
        { etiqueta: 'Precio ref.', render: (f) => (f.precio_ref != null ? formatoNumero(f.precio_ref) : '—') },
        {
          etiqueta: 'Tipo de costo',
          render: (f) => (f.tipo_costo_default
            ? <Badge bg="secondary">{f.tipo_costo_default}</Badge>
            : <Badge bg="warning" text="dark">Sin tipo</Badge>),
        },
        {
          etiqueta: 'Aplica a',
          render: (f) => {
            const tc = f.tipos_caja || [];
            const cl = f.clientes || [];
            const art = f.reparto_articulo ? (articulos.find((a) => a.consecutivo === f.reparto_articulo)?.name || f.reparto_articulo) : null;
            const reparto = art && (
              <Badge bg="warning" className="fw-normal bg-opacity-25 text-dark border border-warning-subtle" title="Se reparte según los seriales usados de este artículo en cada contenedor">
                Por usos: {art}
              </Badge>
            );
            if (!tc.length && !cl.length) return reparto ? <div className="d-flex flex-wrap gap-1 justify-content-center">{reparto}</div> :  <Badge bg="light" text="secondary" className="border fw-normal">Todos</Badge>;
            // Una etiqueta por cliente (azul) y por tipo de caja (verde), centradas.
            return (
              <div className="d-flex flex-wrap gap-1 justify-content-center text-center mx-auto" style={{ maxWidth: 360 }}>
                {reparto}
                {cl.map((id) => (
                  <Badge key={`c${id}`} bg="primary" className="fw-normal bg-opacity-10 text-primary border border-primary-subtle" title="Cliente">
                    {nombreCliente(id)}
                  </Badge>
                ))}
                {tc.map((id) => (
                  <Badge key={`t${id}`} bg="success" className="fw-normal bg-opacity-10 text-success border border-success-subtle" title="Tipo de caja">
                    {nombreCombo(id)}
                  </Badge>
                ))}
              </div>
            );
          },
        },
      ]}
      campos={[
        { clave: 'codigo', etiqueta: 'Código', ancho: 2, placeholder: 'MOV-01' },
        { clave: 'nombre', etiqueta: 'Nombre', ancho: 6, requerido: true },
        { clave: 'unidad', etiqueta: 'Unidad', ancho: 2, placeholder: 'Und' },
        { clave: 'precio_ref', etiqueta: 'Precio de referencia', tipo: 'number', ancho: 2 },
        { clave: 'descripcion', etiqueta: 'Descripción', ancho: 8, placeholder: 'Opcional' },
        {
          clave: 'tipo_costo_default',
          etiqueta: 'Tipo de costo',
          tipo: 'select',
          ancho: 4,
          sinOpcion: '— Sin tipo —',
          opciones: tiposCosto.map((t) => ({ valor: t.codigo, etiqueta: t.nombre })),
        },
        {
          clave: 'reparto_articulo',
          etiqueta: 'Reparto entre contenedores',
          tipo: 'select',
          ancho: 12,
          sinOpcion: 'Partes iguales por contenedor',
          opciones: articulos.map((a) => ({ valor: a.consecutivo, etiqueta: `Por seriales usados de: ${a.name}` })),
          ayuda: 'Para kits y sellos: se suma lo facturado del ítem en el año, se divide por los seriales usados ese año y cada contenedor paga los que usó (llenado + inspección antinarcóticos = 2).',
        },
        {
          clave: 'clientes',
          etiqueta: 'Clientes a los que aplica',
          tipo: 'multi',
          ancho: 4,
          alto: 190,
          opciones: clientes.map((c) => ({ valor: Number(c.id), etiqueta: c.razon_social || c.cod })),
          ayuda: 'Sin marcar = todos los clientes.',
        },
        {
          clave: 'tipos_caja',
          etiqueta: 'Tipos de caja a los que aplica',
          tipo: 'multi',
          ancho: 8,
          alto: 190,
          columnas: 2,
          opciones: combos.map((c) => ({ valor: Number(c.id), etiqueta: c.nombre })),
          ayuda: 'Sin marcar = todos. Solo se reparte entre los contenedores y cajas de estos tipos.',
        },
      ]}
      filtrosExtra={[{
        clave: 'tipo',
        etiqueta: 'Todos los tipos',
        opciones: [{ valor: '__sin_tipo__', etiqueta: 'Sin tipo asignado' }, ...tiposCosto.map((t) => ({ valor: t.codigo, etiqueta: t.nombre }))],
        aplicar: (f, valor) => (valor === '__sin_tipo__' ? !f.tipo_costo_default : f.tipo_costo_default === valor),
      }]}
      renderAviso={({ filas, filtros, setFiltros }) => {
        const sinTipo = filas.filter((f) => !f.tipo_costo_default).length;
        if (!sinTipo) return null;
        return (
          <Alert variant="warning" className="py-2 small d-flex flex-wrap align-items-center gap-2">
            <span><strong>{sinTipo}</strong> ítem(s) sin tipo de costo asignado: el motor de distribución los ignorará.</span>
            {filtros.tipo === '__sin_tipo__'
              ? <Button size="sm" variant="outline-secondary" onClick={() => setFiltros((p) => ({ ...p, tipo: '' }))}>Mostrar todos</Button>
              : <Button size="sm" variant="warning" onClick={() => setFiltros((p) => ({ ...p, tipo: '__sin_tipo__' }))}>Ver solo estos</Button>}
          </Alert>
        );
      }}
      eliminar={(f) => ({ ruta: '/items-catalog', cuerpo: { id: f.id } })}
      masivo={{
        apiUrl: '/items-catalog',
        templateName: 'plantilla_items',
        notas: ['El Nombre es obligatorio.', 'Cada fila crea un ítem nuevo: este cargue no actualiza ítems existentes ni revisa duplicados.', 'Después de cargar, asigne el tipo de costo a cada ítem (el motor de distribución ignora los ítems sin tipo).'],
        columns: [
          { key: 'codigo', label: 'Codigo', required: false, example: 'MOV-01' },
          { key: 'nombre', label: 'Nombre', required: true, example: 'Movilización' },
          { key: 'descripcion', label: 'Descripcion', required: false, example: 'Movilización de contenedor' },
          { key: 'unidad', label: 'Unidad', required: false, example: 'Und' },
          { key: 'precio_ref', label: 'Precio Ref', required: false, example: '150000' },
        ],
      }}
      onCambio={onCambio}
    />
  );
}

export function TiposDocumentoTab({ onCambio }) {
  return (
    <CatalogoCrud
      titulo="Tipos de documento"
      singular="tipo de documento"
      endpoint="/tipos-documento"
      vacio={{ nombre: '', sentido: 'resta', descripcion: '' }}
      filtrarTexto={(f) => [f.nombre, f.descripcion]}
      columnas={[
        { etiqueta: 'Nombre', campo: 'nombre' },
        {
          etiqueta: 'Sentido',
          render: (f) => (f.sentido === 'suma'
            ? <Badge bg="success">↑ Entrada</Badge>
            : <Badge bg="danger">↓ Salida</Badge>),
        },
        { etiqueta: 'Descripción', campo: 'descripcion' },
      ]}
      campos={[
        { clave: 'nombre', etiqueta: 'Nombre', requerido: true, placeholder: 'Ej. Nota Crédito' },
        {
          clave: 'sentido',
          etiqueta: 'Sentido',
          tipo: 'select',
          requerido: true,
          opciones: [{ valor: 'resta', etiqueta: '↓ Salida (resta)' }, { valor: 'suma', etiqueta: '↑ Entrada (suma)' }],
        },
        { clave: 'descripcion', etiqueta: 'Descripción', ancho: 12, placeholder: 'Opcional' },
      ]}
      eliminar={(f) => ({ ruta: `/tipos-documento?id=${f.id}` })}
      onCambio={onCambio}
    />
  );
}

export function EstadosFacturaTab({ onCambio }) {
  return (
    <CatalogoCrud
      titulo="Estados de factura"
      singular="estado"
      endpoint="/estados-factura"
      vacio={{ nombre: '', color: '#6c757d', descripcion: '' }}
      filtrarTexto={(f) => [f.nombre, f.descripcion]}
      columnas={[
        { etiqueta: 'Estado', render: (f) => <span className="badge" style={{ background: f.color }}>{f.nombre}</span> },
        { etiqueta: 'Descripción', campo: 'descripcion' },
      ]}
      campos={[
        { clave: 'nombre', etiqueta: 'Nombre', requerido: true, ancho: 12, placeholder: 'Ej. Pendiente de revisión' },
        { clave: 'color', etiqueta: 'Color', tipo: 'color', ancho: 12 },
        { clave: 'descripcion', etiqueta: 'Descripción', ancho: 12, placeholder: 'Opcional' },
      ]}
      eliminar={(f) => ({ ruta: `/estados-factura?id=${f.id}` })}
      onCambio={onCambio}
    />
  );
}

export function TercerosTab({ onCambio }) {
  const TIPOS = [
    { valor: 'cliente', etiqueta: 'Cliente' },
    { valor: 'finca', etiqueta: 'Finca' },
    { valor: 'proveedor', etiqueta: 'Proveedor' },
    { valor: 'otro', etiqueta: 'Otro' },
  ];
  return (
    <CatalogoCrud
      titulo="Terceros"
      singular="tercero"
      endpoint="/terceros"
      vacio={{ tipo: 'otro', nombre: '', nit: '' }}
      filtrarTexto={(f) => [f.nombre, f.nit, f.tipo]}
      columnas={[
        { etiqueta: 'Nombre', campo: 'nombre' },
        { etiqueta: 'Tipo', render: (f) => <span className="badge bg-secondary">{f.tipo}</span> },
        { etiqueta: 'NIT', campo: 'nit' },
      ]}
      campos={[
        { clave: 'nombre', etiqueta: 'Nombre', requerido: true, ancho: 12, placeholder: 'Ej. Finca La Esperanza' },
        { clave: 'tipo', etiqueta: 'Tipo', tipo: 'select', requerido: true, ancho: 6, opciones: TIPOS },
        { clave: 'nit', etiqueta: 'NIT', ancho: 6, placeholder: 'Opcional' },
      ]}
      eliminar={(f) => ({ ruta: `/terceros?id=${f.id}` })}
      onCambio={onCambio}
    />
  );
}

export function EstadosCobroTab({ onCambio }) {
  return (
    <CatalogoCrud
      titulo="Estados de cobro"
      singular="estado"
      endpoint="/estados-cobro"
      vacio={{ nombre: '', color: '#6c757d', descripcion: '' }}
      filtrarTexto={(f) => [f.nombre, f.descripcion]}
      columnas={[
        { etiqueta: 'Estado', render: (f) => <span className="badge" style={{ background: f.color }}>{f.nombre}</span> },
        { etiqueta: 'Descripción', campo: 'descripcion' },
      ]}
      campos={[
        { clave: 'nombre', etiqueta: 'Nombre', requerido: true, ancho: 12, placeholder: 'Ej. Pendiente por cobrar' },
        { clave: 'color', etiqueta: 'Color', tipo: 'color', ancho: 12 },
        { clave: 'descripcion', etiqueta: 'Descripción', ancho: 12, placeholder: 'Opcional' },
      ]}
      eliminar={(f) => ({ ruta: `/estados-cobro?id=${f.id}` })}
      onCambio={onCambio}
    />
  );
}
