import { POSICIONES_PREVIA, type PosicionPrevia } from "@/lib/bordado";
import { POSICIONES, clavePosicion, type PosicionDelCatalogo } from "@/lib/ajuste-logo";
import { posicionesDeLaPrenda, SUBLINEAS_QUE_NO_SE_BORDAN } from "@/lib/posiciones-de-la-prenda";
import { clasificar, type IdRegion } from "@/lib/regiones-de-bordado";

/* EL MAPA DE POSICIONES · una sola fuente de verdad para «dónde va».
 *
 * ── EL DEFECTO QUE ESTO CIERRA (v39, H5/H6) ────────────────────────────────
 *
 * El estudio ofrecía dos clases de partes: las cinco del flujo rápido
 * (`POSICIONES_PREVIA`, claves de 2 letras como `U4`) y las del catálogo del
 * ERP que el flujo rápido no tenía —cuello, costado, parte baja, puño— con su
 * clave completa de 6 (`0803B3`). Tocar una de las segundas SÍ guardaba la
 * elección en el pedido, pero cada pieza que dibuja —la prenda grande, las
 * miniaturas, el modelado, el desglose, la evidencia de la firma— buscaba la
 * clave SOLO en `POSICIONES_PREVIA`. No la encontraba, y entonces:
 *
 *   · la prenda caía a `POSICION_DEFAULT` y dibujaba el «aquí» en el PECHO
 *     mientras el botón decía «Cuello · Editando aquí»;
 *   · el bordado del cuello no salía en ninguna vista ni en el modelado.
 *
 * Desde la tablet eso se ve exactamente como se reportó: «selecciono el cuello
 * y no se aplica». Y con el pecho y la espalda pasaba algo parecido por otra
 * vía: el botón decía «Con logotipo» en cuanto se tocaba, sin logotipo, y la
 * prenda solo pintaba la posición enfocada, así que marcar la espalda estando
 * en el frente no cambiaba nada a la vista.
 *
 * ── LA REGLA ───────────────────────────────────────────────────────────────
 *
 * Toda clave que pueda vivir en `renglon.elecciones` se resuelve AQUÍ, con su
 * nombre de mostrador, la vista desde la que se ve y sus coordenadas en la
 * foto. Nadie más busca en `POSICIONES_PREVIA` para dibujar.
 *
 * ── LAS COORDENADAS SON DE ENCUADRE, NO DE MEDIDA ──────────────────────────
 *
 * Los % dicen dónde se pinta el marcador sobre la foto 3:4 de catálogo; los cm
 * y el precio siguen saliendo de la medida real de la posición. Igual que las
 * cinco de siempre (`encuadreDe` en `bordado.ts`).
 */

export type VistaDeLaPrenda = "Frente" | "Espalda" | "Lateral derecho" | "Lateral izquierdo";

export type PosicionDelMapa = PosicionPrevia & {
  vista: VistaDeLaPrenda;
  /** «pin»: una zona tan chica en la foto completa que se señala con una
   *  flecha flotante y se acerca la cámara. «punto»: el marcador normal. */
  marcador: "punto" | "pin";
  /** Al activarla, la prenda se acerca a esa zona (cuello). */
  acercar: boolean;
  /** Lo que se lee debajo del nombre en la lista: medida o cuántas hay. */
  nota: string;
  /** Sublínea que se prensa, no se borda (puño). */
  soloImpreso: boolean;
};

type Encuadre = {
  nombre: string;
  vista: VistaDeLaPrenda;
  x: number;
  y: number;
  ancho: number;
  /** Dónde cae en la foto LATERAL, si la vista propia es lateral. */
  lado?: { x: number; y: number; ancho: number };
  marcador?: "punto" | "pin";
  acercar?: boolean;
};

type Lado = "izq" | "der" | "centro";

/* El lado sale del texto del ERP, que abrevia y se equivoca: «LADO IZQ EN EL
 * PICO DEL CUELLO», «CUELLO LADO IZQUIERO» (sic, `0803B3`). `ladoDe` de
 * `regiones-de-bordado.ts` pide la palabra completa y esas dos se le van. */
function ladoDelTexto(descripcion: string): Lado {
  const t = descripcion.toUpperCase();
  const i = t.search(/\bIZQ/);
  const d = t.search(/\bDER/);
  if (i >= 0 && (d < 0 || i < d)) return "izq";
  if (d >= 0) return "der";
  return "centro";
}

/* El lado izquierdo DEL CLIENTE cae a la DERECHA de la foto de frente: es la
 * misma convención que el pecho (`IZQ` en x = 67 de `bordado.ts`). */
function encuadreDe(region: IdRegion, lado: Lado): Encuadre | null {
  switch (region) {
    case "cuello":
      if (lado === "izq")
        return {
          nombre: "Cuello izquierdo",
          vista: "Frente",
          x: 58,
          y: 10,
          ancho: 7,
          marcador: "pin",
          acercar: true,
        };
      if (lado === "der")
        return {
          nombre: "Cuello derecho",
          vista: "Frente",
          x: 42,
          y: 10,
          ancho: 7,
          marcador: "pin",
          acercar: true,
        };
      return {
        nombre: "Cuello",
        vista: "Frente",
        x: 50,
        y: 15,
        ancho: 10,
        marcador: "pin",
        acercar: true,
      };
    case "bajo-frente":
      if (lado === "izq")
        return { nombre: "Parte baja izquierda", vista: "Frente", x: 66, y: 84, ancho: 14 };
      if (lado === "der")
        return { nombre: "Parte baja derecha", vista: "Frente", x: 34, y: 84, ancho: 14 };
      return { nombre: "Parte baja del frente", vista: "Frente", x: 50, y: 80, ancho: 18 };
    case "costado":
      return lado === "der"
        ? {
            nombre: "Costado derecho",
            vista: "Lateral derecho",
            x: 20,
            y: 40,
            ancho: 6,
            lado: { x: 50, y: 36, ancho: 10 },
          }
        : {
            nombre: "Costado izquierdo",
            vista: "Lateral izquierdo",
            x: 80,
            y: 40,
            ancho: 6,
            lado: { x: 50, y: 36, ancho: 10 },
          };
    case "puno":
      return lado === "der"
        ? {
            nombre: "Puño derecho",
            vista: "Lateral derecho",
            x: 13,
            y: 50,
            ancho: 8,
            lado: { x: 50, y: 52, ancho: 12 },
          }
        : {
            nombre: "Puño izquierdo",
            vista: "Lateral izquierdo",
            x: 87,
            y: 50,
            ancho: 8,
            lado: { x: 50, y: 52, ancho: 12 },
          };
    default:
      return null;
  }
}

/** Las cinco de siempre ya están en el flujo rápido: aquí no se repiten. */
const YA_OFRECIDAS: readonly IdRegion[] = ["pecho", "espalda", "manga", "sin-region"];

const VISTA_CLASICA: Record<string, VistaDeLaPrenda> = {
  Espalda: "Espalda",
  Manga: "Lateral derecho",
};

function deLaClasica(p: PosicionPrevia): PosicionDelMapa {
  return {
    ...p,
    vista: VISTA_CLASICA[p.nombre] ?? "Frente",
    marcador: "punto",
    acercar: false,
    nota: p.maxCm != null ? `hasta ${p.maxCm} cm` : "",
    soloImpreso: false,
  };
}

const medidaMaxima = (p: PosicionDelCatalogo): number | null => {
  const primera = Object.values(p.medidas)[0];
  return primera ? (primera.diametro ?? primera.ancho ?? null) : null;
};

function grupoDe(p: PosicionDelCatalogo): { region: IdRegion; lado: Lado } {
  const { region } = clasificar(p.descripcion, p.especificacion ?? "");
  return { region, lado: ladoDelTexto(p.descripcion) };
}

function deCatalogo(
  rep: PosicionDelCatalogo,
  lista: readonly PosicionDelCatalogo[],
): PosicionDelMapa | null {
  const { region, lado } = grupoDe(rep);
  const e = encuadreDe(region, lado);
  if (!e) return null;
  const maxCm = medidaMaxima(rep);
  return {
    clave: clavePosicion(rep),
    nombre: e.nombre,
    descripcion: rep.descripcion,
    xPct: e.x,
    yPct: e.y,
    anchoMaxPct: e.ancho,
    maxCm,
    ...(e.lado ? { enLateral: { xPct: e.lado.x, yPct: e.lado.y, anchoMaxPct: e.lado.ancho } } : {}),
    vista: e.vista,
    marcador: e.marcador ?? "punto",
    acercar: e.acercar ?? false,
    nota: `${lista.length} ${lista.length === 1 ? "posición" : "posiciones"}${maxCm != null ? ` · hasta ${maxCm} cm` : ""}`,
    soloImpreso: lista.every((x) =>
      (SUBLINEAS_QUE_NO_SE_BORDAN as readonly string[]).includes(x.sublinea),
    ),
  };
}

const cache = new Map<string, PosicionDelMapa[]>();

/** Las partes que se ofrecen para ESTA prenda, en el orden de la lista: las
 *  cinco de todos los días y detrás las del catálogo del ERP, cada lado por
 *  separado. Una prenda sin catálogo solo ofrece las cinco. */
export function posicionesDelMapa(sku: string): PosicionDelMapa[] {
  const ya = cache.get(sku);
  if (ya) return ya;
  const clasicas = POSICIONES_PREVIA.map(deLaClasica);
  const grupos = new Map<string, PosicionDelCatalogo[]>();
  for (const p of posicionesDeLaPrenda(sku).posiciones) {
    const { region, lado } = grupoDe(p);
    if (YA_OFRECIDAS.includes(region)) continue;
    if (!encuadreDe(region, lado)) continue;
    const k = encuadreDe(region, lado)!.nombre;
    grupos.set(k, [...(grupos.get(k) ?? []), p]);
  }
  /* La representativa de cada parte es la que tiene más tallas tabuladas:
   * la misma regla de `partesQueFaltan`. */
  const ORDEN = [
    "Cuello izquierdo",
    "Cuello derecho",
    "Cuello",
    "Parte baja izquierda",
    "Parte baja derecha",
    "Parte baja del frente",
    "Costado izquierdo",
    "Costado derecho",
    "Puño izquierdo",
    "Puño derecho",
  ];
  const delCatalogo = ORDEN.flatMap((nombre) => {
    const lista = grupos.get(nombre);
    if (!lista?.length) return [];
    const rep = [...lista].sort(
      (a, b) => Object.keys(b.medidas).length - Object.keys(a.medidas).length,
    )[0]!;
    const p = deCatalogo(rep, lista);
    return p ? [p] : [];
  });
  const todas = [...clasicas, ...delCatalogo];
  cache.set(sku, todas);
  return todas;
}

let porClaveCompleta: Map<string, PosicionDelCatalogo> | null = null;

/** Cualquier clave que pueda estar en `renglon.elecciones`, resuelta. Con el
 *  SKU se busca primero en las de esa prenda; sin él, en el catálogo entero
 *  (una clave de 6 identifica la posición sola). `null` si no existe. */
export function posicionDeClave(clave: string, sku?: string): PosicionDelMapa | null {
  const clasica = POSICIONES_PREVIA.find((p) => p.clave === clave);
  if (clasica) return deLaClasica(clasica);
  if (sku) {
    const propia = posicionesDelMapa(sku).find((p) => p.clave === clave);
    if (propia) return propia;
  }
  if (!porClaveCompleta) {
    porClaveCompleta = new Map();
    for (const p of POSICIONES) {
      const k = clavePosicion(p);
      if (!porClaveCompleta.has(k)) porClaveCompleta.set(k, p);
    }
  }
  const p = porClaveCompleta.get(clave);
  return p ? deCatalogo(p, [p]) : null;
}

/** Las posiciones con elección de un renglón, en el orden del mapa. */
export function posicionesMarcadas(
  elecciones: Readonly<Record<string, unknown>>,
  sku?: string,
): PosicionDelMapa[] {
  const orden = sku ? posicionesDelMapa(sku) : POSICIONES_PREVIA.map(deLaClasica);
  const conocidas = orden.filter((p) => elecciones[p.clave]);
  const resto = Object.keys(elecciones)
    .filter((k) => elecciones[k] && !conocidas.some((p) => p.clave === k))
    .map((k) => posicionDeClave(k, sku))
    .filter((p): p is PosicionDelMapa => p != null);
  return [...conocidas, ...resto];
}

/** El nombre de mostrador de una clave; la clave misma si no se conoce. */
export const nombreDePosicion = (clave: string, sku?: string): string =>
  posicionDeClave(clave, sku)?.nombre ?? clave;

/** Desde qué vista se ve una posición (las de siempre por su nombre). */
export function vistaDeLaPosicion(p: PosicionPrevia): VistaDeLaPrenda {
  return (p as Partial<PosicionDelMapa>).vista ?? VISTA_CLASICA[p.nombre] ?? "Frente";
}
