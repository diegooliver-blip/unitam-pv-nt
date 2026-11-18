import { esPosicionDeTexto } from "@/lib/mapa-de-posiciones";
import { posicionDelCatalogo, regionDeLaClave } from "@/lib/menu-del-punto";
import { usosRecientesDePosicion } from "@/lib/erp/uso-reciente";
import {
  PRINCIPALES_POR_TIPO,
  TIPO_DE_SKU_PADRE,
  ZONAS_PRINCIPALES,
  type PrincipalesDeUnTipo,
} from "@/lib/erp/principales-por-tipo.generado";
import { genericoDeSku } from "@/lib/posiciones-de-la-prenda";

/* LA POSICIÓN PRINCIPAL DE UNA ZONA · una sola regla (v44, C35 · R2 · R3).
 *
 * Diego, 2026-11-09, en uso en sucursal: arrastrar el logotipo al pecho derecho
 * a veces lo dejaba en una SUBposición que no era la que se quería, y esa
 * subposición traía restricciones que no dejaban editarlo frente al cliente.
 * Lo que espera: soltar en el lado derecho del pecho → «Pecho derecho», la 1.
 *
 * CAUSA RAÍZ (bitácora v44): `claveDeOmision` (Editor.tsx, 2026-10-30) escogía
 * entre TODAS las subposiciones de la fila, filtradas por «que quepa el
 * logotipo medido»: con un logotipo más grande que el aro de la principal, la
 * principal salía del filtro y caía en la subposición de aro más grande que
 * hubiera (cargada al costado, hombro frontal…), con su máximo y su
 * descripción. Los puntos de puño y de espalda tenían su propia copia de «la
 * más usada», sin quitar variantes. Ahora todo lo que pone un logotipo
 * tocando o nombrando una zona pasa por `posicionPrincipal`.
 *
 * EL CRITERIO (fijo, sobre los datos; el orden de llegada no decide nada):
 *  1. Sólo las del tipo de bordado: un logotipo nunca cae en una posición de
 *     «TEXTO» (`UscImagenPrendaPosicion.cs:297-310`); un texto, sólo en ésas.
 *  2. Fuera las VARIANTES: 3D (`obs LIKE '%3D%'`, el filtro `@pBordado3D` de
 *     `spu_RegionesPrendaPosic_Sel`) y girada (`Girado` del rs1 del SP, o
 *     «GIRAD» en su descripción).
 *  3. (D2, Diego 2026-11-18; sustituye al filtro por `EnListado` del
 *     2026-11-09) Si la zona trae la PRINCIPAL DEL TIPO DE PRENDA del modelo
 *     (`principales-por-tipo.generado.ts`: la posición de logotipo más usada
 *     del tipo en 6 meses, calculada con el ERP vivo por
 *     `scripts/generar-principales-por-tipo.ts`), ésa. `EnListado` ya NO
 *     filtra: admite hasta 5 por lista (`UscPosicionesEdit.cs:72,
 *     1165-1175`), el NT no decide nada con ella, y como filtro mandaba a una
 *     subposición rara en 15 zonas (blusa pecho derecho → 08034F, 192 usos,
 *     en vez de 0803O2, 2 975). Queda sólo como desempate.
 *  4. Si no, la de más uso real en ESTA prenda (pvPedKitLog 6 meses,
 *     `uso-por-prenda-6m.json`); luego el uso real en todas las prendas (la
 *     prenda que no se bordó en la ventana); luego `EnListado`; luego
 *     `num_usos` del catálogo; luego la clave completa más baja. Orden total:
 *     mismo resultado con los datos revueltos.
 *
 * Por qué no «la ClavePosic más baja» a secas (el default del prompt v44): el
 * ERP no numera sus posiciones y la marca `EnListado` no es única (pecho
 * derecho de la camisa trae 4). La ClavePosic más baja de esas 4 es 08039D
 * «LOGOTIPO LADO DER ARRIBA DEL PRIMER LOGOTIPO», que es justo una
 * subposición; la de más uso es 0803O2 «LOGOTIPO LADO DERECHO» (360 usos), la
 * que Diego llama «Pecho derecho 1» y el número 1 de «Más posiciones». La
 * clave más baja queda sólo como desempate final.
 *
 * 0. (Diego, 2026-11-13) En la espalda, «LOGOTIPO ESPALDA CENTRADO» gana
 *    sobre todo lo demás cuando la zona la trae (`esEspaldaCentrado`).
 *
 * R4: si la principal no está disponible (se recorta, técnica), NO se cae a
 * una variante por descarte: regresa `clave: null` con el motivo.
 *
 * DEPURAR: `evals/datos/reglas-posicion-principal.ts`. */

export type CandidataPrincipal = {
  /** Clave completa del ERP (línea + sublínea + ClavePosic). */
  clave: string;
  descripcion: string;
  /** `obs` del ERP (pvcatloxlin): ahí dice «TEXTO» o «3D» el SP. */
  especificacion?: string | null;
  /** `EnListado` del rs1 de `spu_RegionesPrendaPosic_Sel` (null o > 0). */
  enListado?: number | null;
  /** `Girado` del rs1 del SP, si vino. */
  girado?: boolean | null;
  /** Uso real en esta prenda (6 meses); null = sin dato. */
  usos?: number | null;
  /** Uso real en TODAS las prendas (6 meses, pvPedKitLog): desempata cuando
   *  esta prenda no se ha bordado en la ventana. */
  usosGenerales?: number | null;
  /** `num_usos` del catálogo; null = sin dato. */
  usosCatalogo?: number | null;
  /** Es la principal de alguna zona del TIPO de prenda del modelo
   *  (`principalesDelTipoDeSku`, D2 2026-11-18). */
  principalDelTipo?: boolean | null;
};

export type Variante = "texto" | "3D" | "girada";

export type PrincipalDeLaZona =
  | {
      clave: string;
      /** Por qué ésta: la centrada de espalda, la principal del tipo de
       *  prenda (uso real del ERP) o, sin ella, la no variante más usada. */
      criterio: "espalda-centrado" | "principal-del-tipo" | "no-variante";
      /** Qué la separó de las demás candidatas de su grupo. */
      desempate:
        | "unica"
        | "uso-de-la-prenda"
        | "uso-general"
        | "en-listado"
        | "uso-del-catalogo"
        | "clave-mas-baja";
    }
  | { clave: null; motivo: string; principal: string | null };

const normal = (t: string | null | undefined) =>
  (t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

/** ¿Qué variante es esta posición (para un LOGOTIPO)? `null` = no es variante. */
export function varianteDe(c: CandidataPrincipal): Variante | null {
  const t = `${normal(c.descripcion)} ${normal(c.especificacion)}`;
  if (esPosicionDeTexto(c.descripcion) || /TEXTO/.test(normal(c.especificacion))) return "texto";
  if (/(^|[^0-9A-Z])3D([^0-9A-Z]|$)/.test(t)) return "3D";
  if (c.girado === true || /GIRAD/.test(t)) return "girada";
  return null;
}

/** ESPALDA → «LOGOTIPO ESPALDA CENTRADO» (Diego, 2026-11-13: «cuando arrastre
 *  hacia ESPALDA un logo, que automáticamente se ponga en LOGOTIPO ESPALDA
 *  CENTRADO, no en el número 1»). Se busca por DESCRIPCIÓN, no por clave ni
 *  número: si la zona la trae (y no es variante), es la principal de un
 *  logotipo; si no, manda el criterio de siempre. */
export const DESCRIPCION_ESPALDA_CENTRADO = "LOGOTIPO ESPALDA CENTRADO";
export const esEspaldaCentrado = (descripcion: string | null | undefined) => {
  const d = normal(descripcion).replace(/\s+/g, " ").trim();
  if (d === DESCRIPCION_ESPALDA_CENTRADO) return true;
  /* La polo la nombra distinto («BORDAR LOGOTIPO CENTRADO EN ESPALDA A 4 CM…»):
   * logotipo + espalda + centrado, sin variante 3D ni girada. */
  return (
    d.includes("LOGOTIPO") &&
    d.includes("ESPALDA") &&
    /CENTRAD[OA]/.test(d) &&
    !/3D|GIRAD|TEXTO/.test(d) &&
    /* 2026-11-18: «LOGOTIPO LADO IZQUIERDO CENTRADO EN LA COSTURA DEL COSTADO
     * ABARCANDO LA ESPALDA» (0801I2, polo manga larga) es de PECHO: no cuenta. */
    !/LADO|COSTAD|IZQ|DER/.test(d)
  );
};

const numero = (n: number | null | undefined) => (n != null && Number.isFinite(n) ? n : -1);

/** La posición principal de una zona (región del ERP). Pura y sin DOM.
 *  `noDisponible(clave)` dice por qué una clave no se puede usar (R4). */
export function posicionPrincipal(
  candidatas: readonly CandidataPrincipal[],
  opciones: {
    modo?: "imagen" | "texto" | null;
    noDisponible?: (clave: string) => string | null;
  } = {},
): PrincipalDeLaZona {
  /* Una sola por clave (el ERP repite clave con dos Id_PosicionPrenda: 0801WJ
   * = 493 y 511): se juntan sus marcas y usos, sin depender del orden. */
  const porClave = new Map<string, CandidataPrincipal>();
  for (const c of candidatas) {
    const ya = porClave.get(c.clave);
    porClave.set(
      c.clave,
      ya
        ? {
            ...ya,
            enListado: Math.max(numero(ya.enListado), numero(c.enListado)),
            girado: ya.girado === true || c.girado === true,
            principalDelTipo: ya.principalDelTipo === true || c.principalDelTipo === true,
            usos: Math.max(numero(ya.usos), numero(c.usos)),
            usosGenerales: Math.max(numero(ya.usosGenerales), numero(c.usosGenerales)),
            usosCatalogo: Math.max(numero(ya.usosCatalogo), numero(c.usosCatalogo)),
          }
        : c,
    );
  }
  const todas = [...porClave.values()];
  const texto = opciones.modo === "texto";
  const delTipo = todas.filter((c) => (varianteDe(c) === "texto") === texto);
  const base = texto ? delTipo : delTipo.filter((c) => varianteDe(c) === null);
  if (base.length === 0)
    return {
      clave: null,
      principal: null,
      motivo: texto
        ? "El ERP no tiene posición de texto en esta zona para esta prenda."
        : "El ERP no tiene una posición de logotipo en esta zona para esta prenda.",
    };
  const centrado0 = texto ? [] : base.filter((c) => esEspaldaCentrado(c.descripcion));
  /* Desempate (Diego, 2026-11-14): si varias casan (0803R2 «LOGOTIPO ESPALDA
   * CENTRADO» y 0803WI «SM: LOGOTIPO ESPALDA CENTRADO A 8.5CM…»), gana la
   * descripción EXACTA; el uso decide sólo entre las que empatan en eso. */
  const exactas = centrado0.filter(
    (c) => normal(c.descripcion).replace(/\s+/g, " ").trim() === DESCRIPCION_ESPALDA_CENTRADO,
  );
  const centrado = exactas.length > 0 ? exactas : centrado0;
  /* D2 (2026-11-18): la principal del tipo de prenda; un texto no la usa
   * (la tabla es de posiciones de logotipo). */
  const delTipoDePrenda = texto ? [] : base.filter((c) => c.principalDelTipo === true);
  const grupo =
    centrado.length > 0 ? centrado : delTipoDePrenda.length > 0 ? delTipoDePrenda : base;
  const criterio =
    centrado.length > 0
      ? "espalda-centrado"
      : delTipoDePrenda.length > 0
        ? "principal-del-tipo"
        : "no-variante";
  const marca = (c: CandidataPrincipal) => (numero(c.enListado) > 0 ? 1 : 0);
  const orden = [...grupo].sort(
    (a, b) =>
      numero(b.usos) - numero(a.usos) ||
      numero(b.usosGenerales) - numero(a.usosGenerales) ||
      marca(b) - marca(a) ||
      numero(b.usosCatalogo) - numero(a.usosCatalogo) ||
      (a.clave < b.clave ? -1 : a.clave > b.clave ? 1 : 0),
  );
  const [p, s] = orden as [CandidataPrincipal, CandidataPrincipal | undefined];
  const desempate = !s
    ? "unica"
    : numero(p.usos) !== numero(s.usos)
      ? "uso-de-la-prenda"
      : numero(p.usosGenerales) !== numero(s.usosGenerales)
        ? "uso-general"
        : marca(p) !== marca(s)
          ? "en-listado"
          : numero(p.usosCatalogo) !== numero(s.usosCatalogo)
            ? "uso-del-catalogo"
            : "clave-mas-baja";
  const motivo = opciones.noDisponible?.(p.clave) ?? null;
  if (motivo) return { clave: null, principal: p.clave, motivo };
  return { clave: p.clave, criterio, desempate };
}

/* ── LA PRINCIPAL POR TIPO DE PRENDA (D2, plan de calibración v2 §3.1) ───── */

/** La tabla de principales del tipo de prenda del modelo, o `null` si el SKU
 *  padre no está en `pvuTiposPrendaDetalle` (hueco: manda el criterio 4). */
export function principalesDelTipoDeSku(sku: string): PrincipalesDeUnTipo | null {
  const tipo = TIPO_DE_SKU_PADRE[genericoDeSku(sku)];
  return tipo == null ? null : (PRINCIPALES_POR_TIPO[tipo] ?? null);
}
const clavesPrincipalesPorSku = new Map<string, ReadonlySet<string>>();
/** Las claves principales (una por zona, sin huecos) del tipo de prenda del SKU. */
export function clavesPrincipalesDelTipo(sku: string): ReadonlySet<string> {
  let s = clavesPrincipalesPorSku.get(sku);
  if (!s) {
    const t = principalesDelTipoDeSku(sku);
    s = new Set(
      t ? ZONAS_PRINCIPALES.flatMap((z) => (t.zonas[z].clave ? [t.zonas[z].clave] : [])) : [],
    );
    clavesPrincipalesPorSku.set(sku, s);
  }
  return s;
}

/* ── DE LA FILA DEL ESTUDIO A LAS CANDIDATAS (lo único que la pantalla arma) ── */

type Especifica = { clave: string; descripcion: string; usos?: number | null };
type FilaConRegiones = {
  especificas: readonly Especifica[];
  grupos?: readonly { nombre: string; especificas: readonly Especifica[] }[];
};
const esPuno = (nombre: string) => /^Pu.o/i.test(nombre);

/** Las posiciones de la ZONA de una fila del estudio: su región propia (el
 *  primer grupo de su familia, sin el puño, que tiene su punto); sin grupos,
 *  sus específicas. Con `exacta` (punto de espalda o de puño, «Fila#clave»),
 *  sólo las de la región del ERP de esa clave. */
export function posicionesDeLaZona(
  fila: FilaConRegiones,
  sku: string,
  exacta?: string | null,
  extra: readonly Especifica[] = [],
): Especifica[] {
  const todas = [...(fila.grupos?.flatMap((g) => g.especificas) ?? fila.especificas), ...extra];
  if (exacta) {
    const region = regionDeLaClave(exacta, sku);
    const misma =
      region == null ? [] : todas.filter((x) => regionDeLaClave(x.clave, sku) === region);
    return misma.length > 0 ? misma : todas.filter((x) => x.clave === exacta);
  }
  const propio = fila.grupos?.[0] && !esPuno(fila.grupos[0].nombre) ? fila.grupos[0] : null;
  if (propio) return [...propio.especificas];
  const delPuno = new Set(
    fila.grupos
      ?.filter((g) => esPuno(g.nombre))
      .flatMap((g) => g.especificas.map((x) => x.clave)) ?? [],
  );
  return todas.filter((x) => !delPuno.has(x.clave));
}

/** Una candidata con lo que dice el ERP de ella: su `obs`, su marca
 *  `EnListado` y su uso real en esta prenda. */
export function candidataDe(
  x: Especifica & { especificacion?: string | null },
  sku: string,
  marcas: ReadonlyMap<string, number> | null,
  usos: (clave: string) => number | null | undefined,
): CandidataPrincipal {
  const general = usosRecientesDePosicion(x.clave);
  return {
    clave: x.clave,
    descripcion: x.descripcion,
    especificacion: x.especificacion ?? posicionDelCatalogo(x.clave, sku)?.especificacion ?? null,
    enListado: marcas?.get(x.clave) ?? null,
    usos: usos(x.clave) ?? null,
    usosGenerales: general,
    usosCatalogo: x.usos ?? null,
    principalDelTipo: clavesPrincipalesDelTipo(sku).has(x.clave),
  };
}

/** La principal de una fila del estudio, sin pantalla: la que usan RENO y la
 *  voz al nombrar una zona («en el pecho derecho»). Misma regla que soltar. */
export function principalDeLaFila(
  fila: FilaConRegiones & { clave: string },
  sku: string,
  marcas: ReadonlyMap<string, number> | null,
  usos: (clave: string) => number | null | undefined,
  modo: "imagen" | "texto" = "imagen",
): string | null {
  return posicionPrincipal(
    posicionesDeLaZona(fila, sku).map((x) => candidataDe(x, sku, marcas, usos)),
    { modo },
  ).clave;
}
