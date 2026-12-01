/* TROCEAR LA BASE DE CONOCIMIENTO DE RENO (v45 · RAG agéntico).
 *
 * Cada .md se corta por sección (#, ##, ###…) y, si la sección es larga, por
 * párrafo o viñeta, sin pasar de `MAX_CARACTERES`. Cada trozo guarda su
 * FUENTE citable: archivo, línea donde empieza y la ruta de encabezados. Así
 * RENO puede decir «conocimiento/negocio/reglas-de-pedido.md:12» y quien lo lea
 * abre el archivo en esa línea.
 *
 * Puro: sin fs. Lo usan el script del índice (`npm run reno:indice`) y las
 * pruebas. */

export type Trozo = {
  /** `archivo:línea` — lo que RENO cita. */
  fuente: string;
  archivo: string;
  linea: number;
  /** «Encabezado › Subencabezado». */
  seccion: string;
  texto: string;
};

export const MAX_CARACTERES = 700;
const MIN_CARACTERES = 60;

type Bloque = { linea: number; lineas: string[] };

/** Corta `texto` en bloques por línea en blanco o viñeta de primer nivel. */
function bloquesDe(lineas: string[], primera: number): Bloque[] {
  const out: Bloque[] = [];
  let actual: Bloque | null = null;
  lineas.forEach((l, i) => {
    const nueva = l.trim() === "" || /^[-*] |^\d+\. |^\| /.test(l);
    if (l.trim() === "") {
      if (actual) out.push(actual);
      actual = null;
      return;
    }
    /* Una tabla se queda junta: cada renglón es una regla y se corta por tamaño. */
    if (nueva && actual && !(/^\| /.test(l) && /^\| /.test(actual.lineas[0] ?? ""))) {
      out.push(actual);
      actual = null;
    }
    if (!actual) actual = { linea: primera + i, lineas: [] };
    actual.lineas.push(l);
  });
  if (actual) out.push(actual);
  return out;
}

const largo = (b: Bloque) => b.lineas.join("\n").length;

export function trocear(archivo: string, contenido: string): Trozo[] {
  const lineas = contenido.replace(/\r\n/g, "\n").split("\n");
  const trozos: Trozo[] = [];
  const ruta: string[] = [];
  let inicio = 0;
  let enCodigo = false;

  const cerrar = (hasta: number) => {
    const seccion = ruta.filter(Boolean).join(" › ");
    /* Un bloque más largo que el tope (una tabla grande) se parte por renglón. */
    const piezas: Bloque[] = [];
    for (const b of bloquesDe(lineas.slice(inicio, hasta), inicio + 1)) {
      let parte: Bloque = { linea: b.linea, lineas: [] };
      b.lineas.forEach((l, i) => {
        if (parte.lineas.length > 0 && largo(parte) + l.length > MAX_CARACTERES) {
          piezas.push(parte);
          parte = { linea: b.linea + i, lineas: [] };
        }
        parte.lineas.push(l);
      });
      if (parte.lineas.length > 0) piezas.push(parte);
    }
    /* Se juntan bloques chicos seguidos hasta el tope. */
    let grupo: Bloque | null = null;
    const emitir = (g: Bloque | null) => {
      if (!g) return;
      const texto = g.lineas.join("\n").trim();
      if (texto.length < MIN_CARACTERES && trozos.length > 0) return;
      if (texto.length === 0) return;
      trozos.push({ fuente: `${archivo}:${g.linea}`, archivo, linea: g.linea, seccion, texto });
    };
    for (const p of piezas) {
      if (grupo && largo(grupo) + largo(p) > MAX_CARACTERES) {
        emitir(grupo);
        grupo = null;
      }
      if (!grupo) grupo = { linea: p.linea, lineas: [] };
      grupo.lineas.push(...p.lineas, "");
    }
    emitir(grupo);
  };

  lineas.forEach((l, i) => {
    if (/^```/.test(l)) enCodigo = !enCodigo;
    const m = !enCodigo ? /^(#{1,4})\s+(.*)$/.exec(l) : null;
    if (!m) return;
    cerrar(i);
    const nivel = m[1]!.length;
    ruta.length = nivel - 1;
    ruta[nivel - 1] = m[2]!.replace(/[*`_]/g, "").trim();
    inicio = i + 1;
  });
  cerrar(lineas.length);
  return trozos;
}
