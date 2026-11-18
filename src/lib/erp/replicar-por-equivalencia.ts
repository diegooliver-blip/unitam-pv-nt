import type { Eleccion } from "@/lib/calculo";
import {
  clasificarPosicion,
  mismoNivel,
  type NivelDeLaPosicion,
  type PartePosicion,
} from "@/lib/erp/nivel-de-la-posicion";
import regionesPorPrenda from "@/../datos-reales/derivados/regiones-por-prenda.json";
import { principalesDelTipoDeSku } from "@/lib/posicion-principal";
import { ZONAS_PRINCIPALES, type ZonaPrincipal } from "@/lib/erp/principales-por-tipo.generado";
import { PRENDAS } from "@/lib/catalogo-oficial";
import type { PosicionDelCatalogo } from "@/lib/ajuste-logo";
import { derivarTamano, type TipoLogotipo } from "@/lib/logo-compilador";
import { esPosicionDeTexto, posicionDeClave, usosDeClave } from "@/lib/mapa-de-posiciones";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { normalizarClase } from "@/lib/erp/familia";
import { usosDePosicionEnLaPrenda } from "@/lib/erp/uso-reciente";
import { ladoDeLaDescripcion, lugarEnLaFoto, rangoDeLado } from "@/lib/erp/lugar-en-la-foto";
import {
  NOMBRE_DE_REGION,
  indiceDesdeRegiones,
  mismaRegion,
  parsearEquivalencias,
  type Equivalencias,
} from "@/lib/erp/equivalencias-de-posicion";
import {
  cabeEnLaPosicion,
  excedeLaMedida,
  logoMedido,
  medidaDelCatalogo,
  type MedidaDelLogo,
} from "@/lib/erp/medida-de-la-posicion";

/* «APLICAR LOGOTIPO A TODAS LAS FAMILIAS» SIN COLOCAR A CIEGAS · puro.
 *
 * Cierra el defecto de `bordado-para-todas.ts` rama «misma-posicion»: a otra
 * familia se le copiaban las MISMAS claves de posición (una gorra recibía
 * `0803OO`, pecho de camisa). Aquí cada posición de origen se traduce:
 *
 *   1. clave de origen → su fila del estudio (`posicionDeClave`, con el SKU de
 *      origen);
 *   2. fila → regiones del ERP de la clase destino (`posiciones-por-familia.md`,
 *      SUPOSICIÓN de mostrador por validar con Bordados, ver
 *      `equivalencias-de-posicion.ts`);
 *   3. región → posiciones REALES de la prenda destino (`posicionesDeLaPrenda`,
 *      pvuPosicionPrenda), del tipo del bordado (logotipo sin «TEXTO», texto
 *      sólo «TEXTO», `UscImagenPrendaPosicion.cs`), la más usada primero;
 *   4. medida: tiene que caber en TODAS las tallas de la partida
 *      (`ValidaMedidaPosicionTalla`, `ManualMedidasEditor.cs:2797-2869`). Si no
 *      cabe en ninguna, se propone el mayor tamaño proporcional que sí cabe en
 *      la más usada, y su tamaño del ERP (`CalculaTamanoLogotipo`,
 *      `ManualMedidasEditor.cs:1828-1899`, `derivarTamano`).
 *
 * 2026-11-18 (D1 y D2 de Diego): la equivalencia nunca cambia de parte, vista
 * ni lado (guarda dura con `nivel-de-la-posicion.ts`), busca primero la CELDA
 * del origen (parte, lado y nivel) en toda la prenda, luego la principal de
 * esa zona del tipo destino (`principales-por-tipo.generado.ts`) y luego el
 * orden de uso del tipo. Ver el ORDEN dentro de `traducirBordadoAPrenda`.
 *
 * Sin equivalencia, sin catálogo, o sin medida que quepa: la prenda entera
 * queda «para revisar» con su motivo. No se coloca una parte y se calla la otra.
 * Excepción D3 (Diego, 2026-11-18): la espalda centrada sin equivalente queda
 * para revisar SOLA (`paraRevisar`), y lo demás se aplica. */

export type AjusteDeTamano = {
  clave: string;
  antes: MedidaDelLogo;
  propuesto: MedidaDelLogo;
};

export type ResultadoDePrenda =
  | {
      partidaId: string;
      estado: "aplica";
      elecciones: Record<string, Eleccion>;
      /** origen → destino, para enseñarlo. */
      traducciones: { de: string; a: string; nombre: string }[];
      ajustes: AjusteDeTamano[];
      /** Las que ninguna candidata dejaba en la foto sin tapar nada: se puso la
       *  más usada y se avisa (2026-11-02). */
      fueraDeLaFoto: { clave: string; motivo: string }[];
      /** D3 (Diego, 2026-11-18): la espalda centrada sin equivalente queda «para revisar»
       *  SOLA; pecho y mangas sí se aplican. `de` = clave del origen. */
      paraRevisar: { de: string; motivo: string }[];
    }
  | { partidaId: string; estado: "revisar"; motivo: string };

export type PrendaDestino = { id: string; modelo: string; tallas: readonly string[] };

/* ── CARGA DEL .md ──────────────────────────────────────────────────────── */

function textoDelMd(): string {
  try {
    /* Vite lo resuelve al compilar (app y servidor). */
    const m = import.meta.glob("../../../reglas/posiciones-por-familia.md", {
      query: "?raw",
      import: "default",
      eager: true,
    }) as Record<string, string>;
    const t = Object.values(m)[0];
    if (typeof t === "string") return t;
  } catch {
    /* Fuera de Vite (tsx, evals): se lee del disco. */
  }
  const fs = (
    globalThis as {
      process?: {
        getBuiltinModule?: (n: string) => { readFileSync: (u: URL, e: string) => string };
      };
    }
  ).process?.getBuiltinModule?.("node:fs");
  if (!fs) throw new Error("posiciones-por-familia.md no se pudo cargar");
  return fs.readFileSync(
    new URL("../../../reglas/posiciones-por-familia.md", import.meta.url),
    "utf8",
  );
}

let cargadas: Equivalencias | null = null;
/** Las equivalencias del .md, validadas una vez. Lanza con la línea si está mal. */
export function equivalenciasVigentes(): Equivalencias {
  cargadas ??= parsearEquivalencias(textoDelMd(), indiceDesdeRegiones());
  return cargadas;
}

/* ── TRADUCCIÓN ─────────────────────────────────────────────────────────── */

const claveDe = (p: PosicionDelCatalogo) => `${p.linea}${p.sublinea}${p.clave}`;
const usos = (p: PosicionDelCatalogo) => usosDeClave(`${p.sublinea}${p.clave}`) ?? -1;
const regionDe = (p: PosicionDelCatalogo) =>
  p.idRegion != null ? (NOMBRE_DE_REGION.get(p.idRegion) ?? "") : "";

/** `Id_Region` → `vista_nombre` del dibujo del ERP (`regiones-por-prenda.json`). */
const VISTA_DE_REGION: ReadonlyMap<number, string> = (() => {
  const m = new Map<number, string>();
  type R = { idRegion: number; vistaNombre?: string };
  for (const p of (regionesPorPrenda as { prendas: Record<string, unknown>[] }).prendas)
    for (const lado of ["frente", "espalda", "lateral"])
      for (const r of (p[lado] as R[] | undefined) ?? [])
        if (r.vistaNombre) m.set(r.idRegion, r.vistaNombre.trim());
  return m;
})();

/** Celda de una clave (vista, parte, lado, nivel), leída con el MISMO
 *  clasificador y los mismos datos que `nivel-de-la-posicion.json`: clase,
 *  descripción, obs, región y vista del dibujo del ERP. */
const celdas = new Map<string, NivelDeLaPosicion>();
function celdaDe(p: PosicionDelCatalogo, clase: string): NivelDeLaPosicion {
  const k = `${clase}|${claveDe(p)}|${p.idRegion ?? ""}`;
  let c = celdas.get(k);
  if (!c) {
    const region = regionDe(p);
    const vista = p.idRegion != null ? VISTA_DE_REGION.get(p.idRegion) : undefined;
    c = clasificarPosicion({
      clase,
      cve: claveDe(p),
      descr: p.descripcion,
      obs: p.especificacion,
      regiones: region ? [region] : [],
      vistas: vista ? [vista] : [],
    });
    celdas.set(k, c);
  }
  return c;
}

/** Partes que pueden recibirse una a la otra. El pecho y su bolsa son la misma
 *  zona del mostrador (el overol lleva el pecho en la bolsa, 0803G2); la
 *  espalda y la parte de atrás del cuello son la misma espalda a distinto
 *  NIVEL (D1: cuello, canesú, centro, baja). Ninguna otra mezcla: pecho ↔
 *  pierna, cuello, frente inferior, espalda o manga nunca. */
const GRUPO_DE_PARTE: Partial<Record<PartePosicion, string>> = {
  pecho: "pecho",
  bolsa: "pecho",
  espalda: "espalda",
  "cuello-atras": "espalda",
};
export const grupoDeParte = (p: PartePosicion) => GRUPO_DE_PARTE[p] ?? p;
const lateral = (l: string | null) => l === "izq" || l === "der";

/** Celda (vista, parte, lado, nivel) de una clave en el catálogo de una prenda,
 *  leída igual que en la traducción. `null` si la prenda no la tiene. Para las
 *  evals y la pantalla. */
export function celdaEnLaPrenda(sku: string, clave: string): NivelDeLaPosicion | null {
  const p = posicionesDeLaPrenda(sku, { soloBordado: true }).posiciones.find(
    (x) => claveDe(x) === clave,
  );
  if (!p) return null;
  const prenda = PRENDAS.find((x) => x.sku.trim().toUpperCase() === sku.trim().toUpperCase());
  return celdaDe(p, normalizarClase(prenda?.clase ?? ""));
}

/** La guarda dura: misma parte (o su hermana), misma vista y nunca el lado contrario. */
export function compatibles(o: NivelDeLaPosicion, d: NivelDeLaPosicion): boolean {
  if (!o.parte || !d.parte || grupoDeParte(o.parte) !== grupoDeParte(d.parte)) return false;
  if (o.vista && d.vista && o.vista !== d.vista) return false;
  return !(lateral(o.lado) && lateral(d.lado) && o.lado !== d.lado);
}

/** La principal (D2) de la zona del origen en el tipo de prenda del destino, o null. */
export function principalDeLaZona(o: NivelDeLaPosicion, sku: string): string | null {
  const zona: ZonaPrincipal | null =
    o.parte && grupoDeParte(o.parte) === "espalda"
      ? "espalda"
      : (o.parte === "pecho" || o.parte === "bolsa") && lateral(o.lado)
        ? o.lado === "izq"
          ? "pechoIzq"
          : "pechoDer"
        : o.parte === "manga" && lateral(o.lado)
          ? o.lado === "izq"
            ? "mangaIzq"
            : "mangaDer"
          : null;
  return zona ? (principalesDelTipoDeSku(sku)?.zonas[zona].clave ?? null) : null;
}

/** Posición de cada clave en el orden del tipo de prenda: las principales y
 *  luego `secundarias` (uso 6 m → EnListado → uso general → clave). */
export function ordenDelTipoDe(sku: string): (clave: string) => number {
  const t = principalesDelTipoDeSku(sku);
  const orden = new Map<string, number>();
  if (t) {
    for (const z of ZONAS_PRINCIPALES) {
      const c = t.zonas[z].clave;
      if (c && !orden.has(c)) orden.set(c, orden.size);
    }
    for (const c of t.secundarias) if (!orden.has(c)) orden.set(c, orden.size);
  }
  return (clave) => orden.get(clave) ?? Number.MAX_SAFE_INTEGER;
}

const medidaDe = (e: Eleccion): MedidaDelLogo | null =>
  logoMedido(e.arte?.anchoCm ?? null, e.arte?.altoCm ?? null);

const cabe = (logo: MedidaDelLogo, clave: string, tallas: readonly string[], sku: string) =>
  cabeEnLaPosicion(logo, tallas, (t) => medidaDelCatalogo(clave, t, sku)).cabe;

/** El mayor tamaño proporcional al logotipo que cabe en todas las tallas, a la
 *  décima de cm hacia abajo. `null` si ni a 1 cm cabe. */
export function tamanoQueCabe(
  logo: MedidaDelLogo,
  clave: string,
  tallas: readonly string[],
  sku: string,
): MedidaDelLogo | null {
  const ok = (f: number) =>
    tallas.every((t) => {
      const m = medidaDelCatalogo(clave, t, sku);
      return (
        !m || excedeLaMedida({ anchoCm: logo.anchoCm * f, altoCm: logo.altoCm * f }, m) !== true
      );
    });
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (ok(mid)) lo = mid;
    else hi = mid;
  }
  const abajo = (x: number) => Math.floor(x * 10) / 10;
  const p = { anchoCm: abajo(logo.anchoCm * lo), altoCm: abajo(logo.altoCm * lo) };
  if (Math.max(p.anchoCm, p.altoCm) < 1 || !cabe(p, clave, tallas, sku)) return null;
  return p;
}

/** Motivo de «para revisar» cuando el origen es una espalda centrada y el
 *  destino sólo tiene espaldas laterales en el ERP (Diego, 2026-11-04). */
export const SIN_ESPALDA_CENTRADA =
  "Esta prenda no tiene espalda centrada en el ERP: elige la posición";
/** 2026-11-13 · La prenda sí tiene espalda centrada en el ERP, pero en su foto
 *  ninguna cabe (la filipina de restaurante FICS000B5502U lleva una ventila a
 *  lo largo de la espalda): no se pone donde no se ve; la colaboradora elige. */
export const ESPALDA_CENTRADA_NO_CABE =
  "En la espalda de esta prenda no cabe el logotipo centrado: elige la posición";
const esEspalda = (fila: string) => /espalda|atr[aá]s/i.test(fila);

const TAMANO_DE_ID = { 4: "chico", 3: "mediano", 2: "grande", 1: "grande" } as const;

/** Traduce el juego de bordados del origen a UNA prenda de otra familia. */
export function traducirBordadoAPrenda(
  juego: Readonly<Record<string, Eleccion>>,
  skuOrigen: string,
  destino: PrendaDestino,
  equivalencias: Equivalencias = equivalenciasVigentes(),
): ResultadoDePrenda {
  const revisar = (motivo: string): ResultadoDePrenda => ({
    partidaId: destino.id,
    estado: "revisar",
    motivo,
  });
  const prenda = PRENDAS.find(
    (p) => p.sku.trim().toUpperCase() === destino.modelo.trim().toUpperCase(),
  );
  const clase = normalizarClase(prenda?.clase ?? "");
  const tabla = equivalencias.clases[clase];
  const nombre = prenda?.descripcion ?? destino.modelo;
  if (!tabla)
    return revisar(
      `No hay equivalencias de posición para la familia ${clase || "sin clase"} (${nombre}). Pide a Bordados que la agreguen.`,
    );
  if (tabla.sinEquivalencias) return revisar(`${tabla.nombre}: ${tabla.sinEquivalencias}.`);
  const catalogo = posicionesDeLaPrenda(destino.modelo, { soloBordado: true });
  if (catalogo.origen !== "catalogo-de-la-prenda")
    return revisar(`${nombre}: esta prenda no tiene posiciones dadas de alta en el ERP.`);
  const tallas = [...new Set(destino.tallas.map((t) => t.trim().toUpperCase()).filter(Boolean))];
  const usosDeLaPrenda = usosDePosicionEnLaPrenda(destino.modelo, tallas[0]).usos;
  const usosEnDestino = (clave: string) => usosDeLaPrenda(clave) ?? -1;
  const ordenDelTipo = ordenDelTipoDe(destino.modelo);
  const claseOrigen = normalizarClase(
    PRENDAS.find((p) => p.sku.trim().toUpperCase() === skuOrigen.trim().toUpperCase())?.clase ?? "",
  );

  const elecciones: Record<string, Eleccion> = {};
  const traducciones: { de: string; a: string; nombre: string }[] = [];
  const ajustes: AjusteDeTamano[] = [];
  const fueraDeLaFoto: { clave: string; motivo: string }[] = [];
  const paraRevisar: { de: string; motivo: string }[] = [];
  const catalogoOrigen = posicionesDeLaPrenda(skuOrigen, { soloBordado: true }).posiciones;
  for (const [claveOrigen, e] of Object.entries(juego)) {
    const fila = posicionDeClave(claveOrigen, skuOrigen)?.nombre;
    if (!fila) return revisar(`No se reconoce la posición de origen ${claveOrigen}.`);
    const eq = tabla.filas[fila];
    if (!eq || (eq.regiones.length === 0 && eq.claves.length === 0))
      return revisar(
        `«${fila}» no tiene equivalente en ${tabla.nombre.toLowerCase()}${eq?.nota ? `: ${eq.nota}` : ""}.`,
      );
    const esTexto = !e.logo && !!e.texto.texto.trim();
    /* Sólo lo que el NT ofrece (filtro de §3.3 del plan v2, `filtroNt`): 08015E
     * de la camisa no existe en pvcatloxlin para PT_CAMISA (es de chamarra) y se
     * colaba como «pecho derecho» de la Línea de Oro (2026-11-18). */
    const delTipo = catalogo.posiciones.filter(
      (p) => !p.filtroNt && esPosicionDeTexto(p.descripcion) === esTexto,
    );
    const porClave = delTipo.filter((p) => eq.claves.includes(claveDe(p)));
    const enLaFila = (p: PosicionDelCatalogo) =>
      posicionDeClave(claveDe(p), destino.modelo)?.nombre === fila;
    let candidatas = porClave;
    /* La misma fila del mapa (la clasificación con que la pantalla agrupa sus
     * subposiciones) antes que la región del .md. */
    if (candidatas.length === 0) candidatas = delTipo.filter(enLaFila);
    if (candidatas.length === 0)
      for (const reg of eq.regiones) {
        candidatas = delTipo.filter((p) => mismaRegion(reg, regionDe(p)));
        if (candidatas.length) break;
      }
    /* 2026-10-26 (Diego: «que se apliquen correctamente las clasificaciones y
     * sus subposiciones»). Una región del ERP («Lado izquierdo») junta el pecho
     * y la parte baja de ese lado: un pecho izquierdo caía en «PARTE INFERIOR
     * IZQUIERDA» de la polo. Primero las de la MISMA fila del mapa que el
     * origen en esta prenda; sólo si ninguna lo es, la región entera. */
    const mismaFila = candidatas.filter(enLaFila);
    if (mismaFila.length) candidatas = mismaFila;
    const posOrigen = catalogoOrigen.find((p) => claveDe(p) === claveOrigen);
    const descOrigen = posOrigen?.descripcion ?? "";
    /* GUARDA DURA (2026-11-18) · Una equivalencia nunca cambia de PARTE, de
     * VISTA ni de LADO: el pecho derecho de la camisa (08012S) caía en «PIERNA
     * DER.» del overol (08016Z), el de la blusa pescador en 0803R6 (bastilla) y
     * el de la polo en «PARTE INFERIOR DER.» (08032K), porque la fila del mapa y
     * la región del ERP los juntan. La parte, la vista y el lado salen del texto
     * del ERP (`nivel-de-la-posicion.ts`). Con la parte del origen conocida, las
     * candidatas son TODAS las de la prenda en su misma parte (no sólo las de la
     * fila: la celda del origen puede estar en otra fila del mapa, I6a). Sin
     * parte del origen (hueco declarado del clasificador) queda la fila, como antes. */
    const celdaO = posOrigen ? celdaDe(posOrigen, claseOrigen) : null;
    const celdaD = (p: PosicionDelCatalogo) => celdaDe(p, clase);
    if (celdaO?.parte && porClave.length === 0)
      candidatas = delTipo.filter((p) => compatibles(celdaO, celdaD(p)));
    /* ORDEN (D1 + D2, Diego 2026-11-18), menor = antes:
     *   0. la CELDA del origen: misma parte, lado y nivel (cuello, canesú,
     *      centro, baja), aunque en el destino sea una clave menos usada;
     *   1. misma parte y nivel, centrada donde el origen era lateral;
     *   2. la PRINCIPAL de esa zona del tipo de prenda destino
     *      (`principales-por-tipo.generado.ts`: la más usada del tipo en 6 m);
     *   3. el resto de la misma parte; 4. la parte hermana (pecho ↔ bolsa).
     * Dentro de cada grupo: que se dibuje en la foto sin tapar nada
     * (`lugarEnLaFoto`, 2026-11-02), el lado (`rangoDeLado`), el orden del tipo
     * (uso 6 m → EnListado → uso general → clave, `secundarias`), el uso en esta
     * prenda y la clave menor. Orden total: el mismo resultado con los datos
     * revueltos. */
    const ladoO = ladoDeLaDescripcion(`${fila} ${descOrigen}`);
    const filaD = (p: PosicionDelCatalogo) =>
      posicionDeClave(claveDe(p), destino.modelo)?.nombre ?? "";
    const rango = (p: PosicionDelCatalogo) =>
      rangoDeLado(ladoO, ladoDeLaDescripcion(`${filaD(p)} ${p.descripcion}`));
    const lugar = new Map(
      candidatas.map((p) => [claveDe(p), lugarEnLaFoto(claveDe(p), destino.modelo, e)]),
    );
    const enFoto = (p: PosicionDelCatalogo) => (lugar.get(claveDe(p))!.cabe ? 0 : 1);
    const principal = celdaO ? principalDeLaZona(celdaO, destino.modelo) : null;
    const grupo = (p: PosicionDelCatalogo) => {
      if (!celdaO?.parte) return 0;
      const d = celdaD(p);
      if (mismoNivel(celdaO, d)) return 0;
      if (
        celdaO.parte === d.parte &&
        (celdaO.nivel ?? null) === (d.nivel ?? null) &&
        lateral(celdaO.lado) &&
        !lateral(d.lado)
      )
        return 1;
      if (claveDe(p) === principal) return 2;
      return celdaO.parte === d.parte ? 3 : 4;
    };
    /* Dentro de la CELDA del origen (grupo 0, 2026-11-18): primero la del MISMO
     * ancla y con los cm más cercanos a los del origen, luego la principal de la
     * zona y después el resto del orden. El canesú «en la costura de la bata» de
     * la camisa (0803BP) caía en 0803WK «A 6CM DE LA BATA» de la blusa (y≈31)
     * porque 0801K4 «centrado en la bata», sobre la costura como su origen, se
     * marcaba «sobre costura» en la foto y perdía. `celdaTie` = lo que decide. */
    const celdaTie = (p: PosicionDelCatalogo): [number, number, number] => {
      if (!celdaO?.parte || grupo(p) !== 0) return [0, 0, 0];
      const d = celdaD(p);
      const mismoAncla = d.ancla === celdaO.ancla;
      return [
        mismoAncla ? 0 : 1,
        mismoAncla ? Math.abs((celdaO.cm ?? 0) - (d.cm ?? 0)) : 0,
        claveDe(p) === principal ? 0 : 1,
      ];
    };
    /* Sin la celda del origen en el destino (2026-11-18, cierre ronda 3): lo que
     * cabe en la foto sin tapar cierre/bolsa/costura va ANTES que la principal.
     * La chamarra SUCS702J48xx ponía la principal 0801LF sobre el cierre aunque
     * otra hermana de la fila cabía. Con celda (grupo 0) manda D1. */
    const hayCelda = candidatas.some((p) => {
      if (grupo(p) === 0) return true;
      const d = celdaD(p);
      /* D1: si el destino tiene la parte y el nivel del origen, se respeta. */
      return d.parte === celdaO?.parte && (d.nivel ?? null) === (celdaO?.nivel ?? null);
    });
    const primeroQueCabe = (a: PosicionDelCatalogo, b: PosicionDelCatalogo) =>
      hayCelda ? 0 : enFoto(a) - enFoto(b);
    candidatas = [...candidatas].sort((a, b) => {
      const ta = celdaTie(a);
      const tb = celdaTie(b);
      return (
        primeroQueCabe(a, b) ||
        grupo(a) - grupo(b) ||
        ta[0] - tb[0] ||
        ta[1] - tb[1] ||
        ta[2] - tb[2] ||
        enFoto(a) - enFoto(b) ||
        rango(a) - rango(b) ||
        ordenDelTipo(claveDe(a)) - ordenDelTipo(claveDe(b)) ||
        usosEnDestino(claveDe(b)) - usosEnDestino(claveDe(a)) ||
        usos(b) - usos(a) ||
        claveDe(a).localeCompare(claveDe(b))
      );
    });
    /* Espalda centrada del origen y el destino sin ninguna espalda compatible
     * (el pantalón de camarista sólo tiene «parte trasera»): es el caso del
     * 2026-11-04, y por D3 sólo ESA posición queda para revisar. */
    if (
      candidatas.length === 0 &&
      celdaO?.parte &&
      grupoDeParte(celdaO.parte) === "espalda" &&
      ladoO === "centro"
    ) {
      paraRevisar.push({ de: claveOrigen, motivo: SIN_ESPALDA_CENTRADA });
      continue;
    }
    if (candidatas.length === 0)
      return revisar(
        `${nombre} no tiene en el ERP ${esTexto ? "una posición de texto" : "una posición de logotipo"} en ${eq.regiones.join(" / ") || eq.claves.join(" / ")} (equivale a «${fila}»).`,
      );
    /* 2026-11-04 (Diego) · Un logotipo CENTRADO de espalda no se manda a un
     * lado: si el destino no tiene en el ERP ninguna subposición de espalda
     * centrada (los pantalones de chef sólo tienen «parte trasera izquierda /
     * derecha»), la prenda queda para revisar y la colaboradora elige. */
    /* D3 (2026-11-18): sólo ESA posición queda para revisar; las demás siguen. */
    if (esEspalda(fila) && ladoO === "centro" && !candidatas.some((p) => rango(p) === 0)) {
      paraRevisar.push({ de: claveOrigen, motivo: SIN_ESPALDA_CENTRADA });
      continue;
    }
    if (
      esEspalda(fila) &&
      ladoO === "centro" &&
      !candidatas.some((p) => rango(p) === 0 && lugar.get(claveDe(p))!.cabe)
    ) {
      paraRevisar.push({ de: claveOrigen, motivo: ESPALDA_CENTRADA_NO_CABE });
      continue;
    }
    const logo = medidaDe(e);
    let elegida = candidatas[0]!;
    let copia: Eleccion = { ...e };
    if (logo) {
      /* Que quepa, pero sin salir del grupo de la elegida: un logotipo grande no
       * saca la posición de la celda del origen (D1); se reduce en ella. */
      const queCabe = candidatas.find(
        (p) => grupo(p) === grupo(elegida) && cabe(logo, claveDe(p), tallas, destino.modelo),
      );
      if (queCabe) elegida = queCabe;
      else {
        const prop = tamanoQueCabe(logo, claveDe(elegida), tallas, destino.modelo);
        if (!prop)
          return revisar(
            `El logotipo de «${fila}» no cabe en ${nombre} (tallas ${tallas.join(", ")}) ni reducido.`,
          );
        const id = derivarTamano(prop.anchoCm, prop.altoCm, (Number(e.tipo) || 1) as TipoLogotipo);
        copia = {
          ...e,
          tamano: id ? TAMANO_DE_ID[id] : e.tamano,
          /* La clave de la variante se vuelve a elegir con la medida nueva. */
          ...(e.arte ? { arte: { ...e.arte, ...prop, claveTamano: "" } } : {}),
        };
        ajustes.push({ clave: claveDe(elegida), antes: logo, propuesto: prop });
      }
    }
    const clave = claveDe(elegida);
    if (elecciones[clave])
      return revisar(`Dos posiciones del origen caen en el mismo lugar de ${nombre} (${clave}).`);
    elecciones[clave] = copia;
    const l = lugar.get(clave);
    if (l && !l.cabe) fueraDeLaFoto.push({ clave, motivo: l.motivo });
    traducciones.push({ de: claveOrigen, a: clave, nombre: elegida.descripcion.trim() });
  }
  /* Si lo único del origen era la espalda centrada sin equivalente, la prenda entera
   * queda para revisar, como antes. */
  if (traducciones.length === 0 && paraRevisar.length > 0) return revisar(paraRevisar[0]!.motivo);
  return {
    partidaId: destino.id,
    estado: "aplica",
    elecciones,
    traducciones,
    ajustes,
    fueraDeLaFoto,
    paraRevisar,
  };
}

export type ResumenDeReplica = {
  prendas: number;
  ajustes: number;
  revisar: number;
  /** «Se aplicará en 5 prendas · 1 ajuste de tamaño · 1 para revisar». */
  texto: string;
};

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Lo que el interruptor enseña ANTES de aplicar, para confirmar. */
export function resumenDeReplica(resultados: readonly ResultadoDePrenda[]): ResumenDeReplica {
  const aplica = resultados.filter((r) => r.estado === "aplica");
  const ajustes = aplica.reduce((s, r) => s + (r.estado === "aplica" ? r.ajustes.length : 0), 0);
  const revisar = resultados.length - aplica.length;
  return {
    prendas: aplica.length,
    ajustes,
    revisar,
    texto: `Se aplicará en ${plural(aplica.length, "prenda", "prendas")} · ${plural(
      ajustes,
      "ajuste de tamaño",
      "ajustes de tamaño",
    )} · ${revisar} para revisar`,
  };
}
