import React from 'react';

// Muestra las respuestas del asistente con formato basico de Markdown: titulos (#), **negritas**,
// `codigo`, listas (- / 1.) y tablas con |. Arma elementos de React (nunca HTML crudo), asi que un
// texto con etiquetas HTML se muestra tal cual y no se ejecuta.

// Solo se vuelven clicables las rutas INTERNAS de la app (empiezan por "/", como /tracecode?token=...
// o /Informes/temperatura?serial=...). Un enlace a otro dominio (p. ej. uno inventado por el modelo)
// se muestra como texto. Se abren en otra pestana para no cerrar la conversacion.
const esRutaInterna = (url) => /^\/(?!\/)[\w\-./?=&%+#~]*$/.test(url);

function Enlace({ url, texto }) {
  if (!esRutaInterna(url)) return <>{texto}{texto !== url ? ` (${url})` : ''}</>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="fw-semibold">
      {texto}
    </a>
  );
}

function enLinea(texto, clave) {
  const partes = [];
  const patron = /(\[[^\]]+\]\([^)\s]+\)|\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g;
  let ultimo = 0;
  let m;
  let i = 0;
  while ((m = patron.exec(texto)) !== null) {
    if (m.index > ultimo) partes.push(texto.slice(ultimo, m.index));
    const t = m[0];
    const enlace = t.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
    if (enlace) partes.push(<Enlace key={`${clave}-${i}`} texto={enlace[1]} url={enlace[2]} />);
    else if (t.startsWith('**')) partes.push(<strong key={`${clave}-${i}`}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith('`')) partes.push(<code key={`${clave}-${i}`}>{t.slice(1, -1)}</code>);
    else partes.push(<em key={`${clave}-${i}`}>{t.slice(1, -1)}</em>);
    ultimo = m.index + t.length;
    i += 1;
  }
  if (ultimo < texto.length) partes.push(texto.slice(ultimo));
  return partes;
}

const esFilaTabla = (l) => /^\s*\|.*\|\s*$/.test(l);
const esSeparadorTabla = (l) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
const celdas = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

export default function TextoFormateado({ texto }) {
  const lineas = String(texto || '').replace(/\r\n/g, '\n').split('\n');
  const bloques = [];
  let i = 0;

  while (i < lineas.length) {
    const linea = lineas[i];

    // Tabla: encabezado | separador | filas
    if (esFilaTabla(linea) && i + 1 < lineas.length && esSeparadorTabla(lineas[i + 1])) {
      const cabecera = celdas(linea);
      const filas = [];
      i += 2;
      while (i < lineas.length && esFilaTabla(lineas[i])) {
        filas.push(celdas(lineas[i]));
        i += 1;
      }
      bloques.push(
        <div key={`t${i}`} className="table-responsive my-2">
          <table className="table table-sm table-bordered mb-0" style={{ fontSize: '0.8rem' }}>
            <thead className="table-light">
              <tr>{cabecera.map((c, k) => <th key={k}>{enLinea(c, `th${i}-${k}`)}</th>)}</tr>
            </thead>
            <tbody>
              {filas.map((f, r) => (
                <tr key={r}>{f.map((c, k) => <td key={k}>{enLinea(c, `td${i}-${r}-${k}`)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Listas
    const vineta = /^\s*[-*•]\s+(.*)$/;
    const numero = /^\s*\d+[.)]\s+(.*)$/;
    if (vineta.test(linea) || numero.test(linea)) {
      const ordenada = numero.test(linea);
      const patron = ordenada ? numero : vineta;
      const items = [];
      while (i < lineas.length && patron.test(lineas[i])) {
        items.push(lineas[i].match(patron)[1]);
        i += 1;
      }
      const Lista = ordenada ? 'ol' : 'ul';
      bloques.push(
        <Lista key={`l${i}`} className="mb-2 ps-3">
          {items.map((it, k) => <li key={k}>{enLinea(it, `li${i}-${k}`)}</li>)}
        </Lista>
      );
      continue;
    }

    // Titulos
    const titulo = linea.match(/^\s*#{1,6}\s+(.*)$/);
    if (titulo) {
      bloques.push(<div key={`h${i}`} className="fw-semibold mt-2 mb-1">{enLinea(titulo[1], `h${i}`)}</div>);
      i += 1;
      continue;
    }

    if (!linea.trim()) {
      i += 1;
      continue;
    }

    // Parrafo: lineas seguidas sin formato especial
    const parrafo = [];
    while (
      i < lineas.length && lineas[i].trim()
      && !esFilaTabla(lineas[i]) && !vineta.test(lineas[i]) && !numero.test(lineas[i]) && !/^\s*#{1,6}\s/.test(lineas[i])
    ) {
      parrafo.push(lineas[i]);
      i += 1;
    }
    bloques.push(
      <p key={`p${i}`} className="mb-2">
        {parrafo.map((l, k) => (
          <React.Fragment key={k}>
            {k > 0 && <br />}
            {enLinea(l, `p${i}-${k}`)}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return <div className="texto-formateado">{bloques}</div>;
}
