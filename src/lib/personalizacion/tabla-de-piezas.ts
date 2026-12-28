import type { Eleccion, Partida, RenglonTalla } from "@/lib/calculo";
import { leerLista } from "@/lib/textos/pegar-lista";
import {
  fusionarIguales,
  gruposDe,
  letrasDeLogos,
  llaveDelLogo,
  renglonConGrupos,
  type GrupoDePiezas,
} from "@/lib/personalizacion/grupos-de-piezas";

/* LA TABLA DE PIEZAS (comentarios 5, 6 y 11 de Diego, 2026-12-28) · puro.
 *
 * «10 prendas con 2-3 renglones de textos diferentes cada una», «5, 6, 7
 * prendas del MISMO modelo, cada una con diferentes logotipos». Una FILA por
 * pieza física (talla incluida) con su logotipo y sus 3 renglones.
 *
 * NO HAY ESTRUCTURA NUEVA HACIA EL ERP. La tabla se traduce a lo que ya viaja:
 *   · Textos  → `texto.nombresPorPieza` [{talla, cantidad, textos[0..2]}] del
 *               texto de la posición elegida (pvPedNomMod; armar.ts los abre
 *               uno por persona, renglón 1/2/3 = nombre/depto/texto3).
 *               Filas idénticas de la misma talla se agrupan (cantidad n).
 *   · Logotipo → GRUPOS DE PIEZAS de la talla (`renglonConGrupos`): las piezas
 *               de una talla con el mismo logotipo forman UN grupo; cada grupo
 *               viaja como su propia sub-partida (un logotipo por num_part,
 *               `sufijosDeSubpartida`). Al final `fusionarIguales`.
 * Máximo 3 renglones: `MAX_RENGLONES_TEXTO` del ERP (nombre, depto, texto3).
 * Los montos NO se tocan aquí: el cálculo de siempre cobra cada grupo.
 * DEPURAR: evals/datos/reglas-tabla-de-piezas.ts. */

export const RENGLONES_POR_PIEZA = 3;

export type FilaDePieza = {
  sku: string;
  talla: string;
  /** Llave del logotipo de la posición principal (`llaveDelLogo`); null = sin. */
  logo: string | null;
  textos: [string, string, string];
};

export type OpcionDeLogo = {
  llave: string;
  /** «A», «B»… como en el resumen de grupos. */
  letra: string;
  nombre: string;
  eleccion: Eleccion;
  clave: string;
};

const cuenta = (e: Eleccion | undefined): e is Eleccion =>
  Boolean(e && !e.sinPosicion && (e.logo || e.texto.texto.trim()));
const esLogo = (e: Eleccion | undefined): e is Eleccion => cuenta(e) && e.modo !== "texto";
const entero = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);

/** La posición del logotipo PRINCIPAL de un juego: la primera con logotipo. */
export function claveDelLogoPrincipal(elecciones: Record<string, Eleccion>): string | null {
  return Object.keys(elecciones).find((k) => esLogo(elecciones[k])) ?? null;
}

/** Las posiciones con texto en la prenda (la tabla escribe en UNA de ellas). */
export function clavesDeTexto(p: Pick<Partida, "renglones">): string[] {
  const out: string[] = [];
  for (const r of p.renglones)
    for (const g of gruposDe(r))
      for (const [k, e] of Object.entries(g.elecciones))
        if (e && e.modo === "texto" && !e.sinPosicion && !out.includes(k)) out.push(k);
  return out;
}

/** Los logotipos que la tabla ofrece: los de ESTA prenda primero y luego los
 *  de las demás prendas del pedido; uno por logotipo (no por posición). */
export function opcionesDeLogo(
  activa: Pick<Partida, "renglones">,
  pedido: readonly Pick<Partida, "renglones">[] = [],
): OpcionDeLogo[] {
  const out: OpcionDeLogo[] = [];
  const letras = letrasDeLogos(activa);
  for (const p of [activa, ...pedido])
    for (const r of p.renglones)
      for (const g of gruposDe(r))
        for (const [clave, e] of Object.entries(g.elecciones)) {
          if (!esLogo(e)) continue;
          const llave = llaveDelLogo(e);
          if (out.some((o) => o.llave === llave)) continue;
          const letra = letras.get(llave) ?? String.fromCharCode(65 + out.length);
          out.push({ llave, letra, nombre: e.logoNombre || e.logo, eleccion: e, clave });
        }
  return out;
}

const tres = (xs: readonly string[]): [string, string, string] => [
  xs[0] ?? "",
  xs[1] ?? "",
  xs[2] ?? "",
];

/** Una fila por pieza física, en el orden de tallas y grupos de la prenda,
 *  leída de lo que ya tiene: su logotipo principal y sus 3 renglones (los de
 *  su lista por pieza o, si no hay, los del texto común). */
export function filasDeLaPartida(
  p: Pick<Partida, "renglones">,
  claveTexto: string | null,
): FilaDePieza[] {
  const filas: FilaDePieza[] = [];
  for (const r of p.renglones) {
    if (entero(r.cantidad) === 0) continue;
    for (const g of gruposDe(r)) {
      const principal = claveDelLogoPrincipal(g.elecciones);
      const logo = principal ? llaveDelLogo(g.elecciones[principal]!) : null;
      const t = claveTexto ? g.elecciones[claveTexto] : undefined;
      const base = t && t.modo === "texto" ? tres(t.texto.texto.split(/\r?\n/)) : tres([]);
      const lista = t?.modo === "texto" ? (t.texto.nombresPorPieza ?? []) : [];
      let puestas = 0;
      for (const n of lista) {
        if (n.talla !== r.talla) continue;
        for (let i = 0; i < n.cantidad && puestas < g.cantidad; i += 1, puestas += 1)
          filas.push({
            sku: r.sku,
            talla: r.talla,
            logo,
            textos: [n.textos[0] ?? "", n.textos[1] || base[1], n.textos[2] || base[2]],
          });
      }
      for (; puestas < g.cantidad; puestas += 1)
        filas.push({
          sku: r.sku,
          talla: r.talla,
          logo,
          textos: lista.length > 0 ? ["", base[1], base[2]] : [...base],
        });
    }
  }
  return filas;
}

/* ── Pegar desde Excel o WhatsApp ──────────────────────────────────────── */

export type ResultadoDePegado = {
  filas: FilaDePieza[];
  /** Celdas escritas. */
  escritas: number;
  /** Renglones pegados que no tuvieron fila (se dicen, no se tiran callados). */
  sobran: string[];
};

/** Reparte lo pegado FILA POR FILA desde (`fila`, `columna` 0..2): con
 *  tabuladores (Excel) cada celda va a su columna; sin ellos (WhatsApp) un
 *  renglón por pieza, limpiado como la lista de v115 (`leerLista`). */
export function repartirPegado(
  filas: readonly FilaDePieza[],
  pegado: string,
  fila: number,
  columna: number,
): ResultadoDePegado {
  const renglones = pegado
    .split(/\r\n|[\r\n\u2028\u2029]/)
    .filter((l, i, xs) => !(l.trim() === "" && i === xs.length - 1));
  const conTabs = renglones.some((l) => l.includes("\t"));
  const limpio = (c: string) => leerLista(c).nombres[0]?.nombre ?? "";
  const celdas: string[][] = conTabs
    ? renglones.map((l) => l.split("\t").map(limpio))
    : leerLista(pegado).nombres.map((n) => [n.nombre]);
  const out = filas.map((f) => ({ ...f, textos: [...f.textos] as [string, string, string] }));
  const sobran: string[] = [];
  let escritas = 0;
  celdas.forEach((cs, i) => {
    const f = out[fila + i];
    if (!f) {
      sobran.push(cs.join(" · "));
      return;
    }
    cs.forEach((c, j) => {
      const col = columna + j;
      if (col >= RENGLONES_POR_PIEZA) return;
      f.textos[col] = c;
      escritas += 1;
    });
  });
  return { filas: out, escritas, sobran };
}

/** «Igual para todas»: la columna de la fila `de` se copia a todas. */
export function igualParaTodas(
  filas: readonly FilaDePieza[],
  de: number,
  columna: number | "logo",
): FilaDePieza[] {
  const f = filas[de];
  if (!f) return [...filas];
  return filas.map((x) =>
    columna === "logo"
      ? { ...x, logo: f.logo }
      : {
          ...x,
          textos: x.textos.map((t, j) =>
            j === columna ? f.textos[j] : t,
          ) as FilaDePieza["textos"],
        },
  );
}

/** «Rellenar hacia abajo»: desde la fila `de`, las de abajo toman su valor. */
export function rellenarHaciaAbajo(
  filas: readonly FilaDePieza[],
  de: number,
  columna: number | "logo",
): FilaDePieza[] {
  return [...filas.slice(0, de + 1), ...igualParaTodas(filas.slice(de), 0, columna).slice(1)];
}

/** Las filas idénticas juntas: «4 piezas CH · ANA / VENTAS». */
export function filasAgrupadas(
  filas: readonly FilaDePieza[],
): { fila: FilaDePieza; piezas: number; indices: number[] }[] {
  const out: { fila: FilaDePieza; piezas: number; indices: number[] }[] = [];
  filas.forEach((f, i) => {
    const k = JSON.stringify([f.sku, f.logo, f.textos.map((t) => t.trim())]);
    const ya = out.find(
      (x) => JSON.stringify([x.fila.sku, x.fila.logo, x.fila.textos.map((t) => t.trim())]) === k,
    );
    if (ya) {
      ya.piezas += 1;
      ya.indices.push(i);
    } else out.push({ fila: f, piezas: 1, indices: [i] });
  });
  return out;
}

/* ── Aplicar la tabla a la prenda ──────────────────────────────────────── */

type ListaPorPieza = { textos: string[]; talla: string; cantidad: number }[];

/** Filas → `nombresPorPieza` (idénticas de la misma talla, juntas). */
export function listaPorPieza(filas: readonly FilaDePieza[]): ListaPorPieza {
  const out: ListaPorPieza = [];
  for (const f of filas) {
    const textos = f.textos.map((t) => t.trim());
    const ya = out.find((x) => x.talla === f.talla && x.textos.every((t, j) => t === textos[j]));
    if (ya) ya.cantidad += 1;
    else out.push({ textos, talla: f.talla, cantidad: 1 });
  }
  return out;
}

const sinRenglonesVacios = (xs: readonly string[]) => {
  const ls = [...xs];
  while (ls.length > 1 && (ls[ls.length - 1] ?? "").trim() === "") ls.pop();
  return ls.join("\n");
};

/** El texto de la posición con ESTAS filas: si todas dicen lo mismo, texto
 *  común sin lista; si no, lista por pieza. null = todas vacías (sin texto). */
function textoConFilas(
  base: Eleccion,
  filas: readonly FilaDePieza[],
  todas: readonly FilaDePieza[],
): Eleccion | null {
  if (filas.every((f) => f.textos.every((t) => t.trim() === ""))) return null;
  const distintas = new Set(todas.map((f) => JSON.stringify(f.textos.map((t) => t.trim()))));
  const t = base.texto;
  if (distintas.size === 1)
    return {
      ...base,
      generado: false,
      texto: {
        ...t,
        texto: sinRenglonesVacios(filas[0]!.textos.map((x) => x.trim())),
        nombresPorPieza: undefined,
        piezaEnVista: undefined,
        textoAntesDePorPieza: undefined,
      },
    } as Eleccion;
  const lista = listaPorPieza(todas);
  const primero = lista.find((n) => n.textos[0] !== "")?.textos ?? ["", "", ""];
  return {
    ...base,
    generado: false,
    texto: {
      ...t,
      texto: sinRenglonesVacios(primero),
      nombresPorPieza: lista,
      piezaEnVista: undefined,
      textoAntesDePorPieza: undefined,
    },
  } as Eleccion;
}

/** El logotipo de la opción puesto en la posición principal del juego (con
 *  su clave, tamaño y arte); sin posición principal, en la de la opción. */
function conLogo(
  base: Record<string, Eleccion>,
  opcion: OpcionDeLogo | undefined,
): Record<string, Eleccion> {
  const principal = claveDelLogoPrincipal(base);
  const out = { ...base };
  if (principal) delete out[principal];
  if (!opcion) return out;
  const clave = principal ?? opcion.clave;
  const o = opcion.eleccion;
  out[clave] = {
    ...(principal ? base[principal]! : o),
    modo: o.modo,
    logo: o.logo,
    logoNombre: o.logoNombre,
    arteDelCliente: o.arteDelCliente,
    arte: o.arte,
    tamano: o.tamano,
    tipo: o.tipo,
    origenDeLaClave: o.origenDeLaClave,
    fondo: o.fondo,
    mapaHilos: o.mapaHilos,
    generado: false,
  } as Eleccion;
  return out;
}

export type ResultadoDeTabla = {
  renglones: RenglonTalla[];
  /** Tallas que no se tocaron y por qué (filas que no cuadran con piezas). */
  avisos: string[];
};

/** APLICA la tabla: cada talla queda con un grupo por logotipo, y el texto de
 *  `claveTexto` con la lista por pieza de sus filas. El resto del juego (las
 *  demás posiciones) sale del grupo activo de la talla. Nunca muta. */
export function aplicarTabla(
  p: Pick<Partida, "renglones">,
  filas: readonly FilaDePieza[],
  claveTexto: string | null,
  opciones: readonly OpcionDeLogo[],
): ResultadoDeTabla {
  const avisos: string[] = [];
  /* La lista COMPLETA va en cada talla sólo si nadie queda partido en grupos
   * (la costumbre del estudio sin grupos); con grupos, cada grupo la suya. */
  const tallasConVarios = new Set(
    p.renglones
      .filter((r) => new Set(filas.filter((f) => f.sku === r.sku).map((f) => f.logo)).size > 1)
      .map((r) => r.sku),
  );
  const listaCompleta = tallasConVarios.size === 0;
  const renglones = p.renglones.map((r) => {
    const suyas = filas.filter((f) => f.sku === r.sku);
    if (entero(r.cantidad) === 0) return r;
    if (suyas.length !== entero(r.cantidad)) {
      avisos.push(`Talla ${r.talla}: ${r.cantidad} piezas y ${suyas.length} filas; no se tocó.`);
      return r;
    }
    const { grupos: _g, grupoActivo: _a, mangaDelActivo: _m, recorteDelActivo: _c, ...limpio } = r;
    const base = r.elecciones;
    const textoBase = claveTexto ? base[claveTexto] : undefined;
    const llaves = [...new Set(suyas.map((f) => f.logo))];
    const grupos: GrupoDePiezas[] = llaves.map((llave, i) => {
      const delGrupo = suyas.filter((f) => f.logo === llave);
      let elecciones = conLogo(
        base,
        opciones.find((o) => o.llave === llave),
      );
      if (claveTexto && textoBase && textoBase.modo === "texto") {
        const t = textoConFilas(textoBase, delGrupo, listaCompleta ? filas : delGrupo);
        elecciones = { ...elecciones };
        if (t) elecciones[claveTexto] = t;
        else delete elecciones[claveTexto];
      }
      return { id: `g${i + 1}`, cantidad: delGrupo.length, elecciones };
    });
    if (grupos.length === 1)
      return { ...limpio, elecciones: grupos[0]!.elecciones } as RenglonTalla;
    return fusionarIguales(renglonConGrupos(limpio as RenglonTalla, grupos, "g1"));
  });
  return { renglones, avisos };
}
