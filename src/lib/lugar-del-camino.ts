/* EL LUGAR DENTRO DEL CAMINO DEL LOGOTIPO (comentario 16, C38 · 2026-12-21).
 *
 * `sessionStorage["unitam:lugar"]` guardaba sólo {momento, modo, bloque}: una
 * recarga a la mitad del recorte, los hilos o el bordado abría el estudio en
 * «logotipo» con la prenda recalculada. Ahora el mismo registro lleva, como
 * campos OPCIONALES, dónde iba el estudio:
 *
 *   partidaId  la prenda que se personaliza (`Paso3Bordado`)
 *   posicion   la posición enfocada (`Editor`)
 *   subpaso    "logotipo" | "donde" | "tamano" | "hilos"
 *   seccion    "donde" | "que" (`Editor`)
 *
 * REGLAS:
 *  · Se ESCRIBE con `anotarLugarDelCamino` (mezcla; no crea el registro: sin
 *    lugar del flujo no hay camino que anotar).
 *  · Se LEE UNA VEZ POR CARGA de la página (`tomarDelLugar`): es para retomar
 *    tras una recarga, no para que volver a entrar al estudio en la misma
 *    sesión abra donde se estuvo antes. Cada campo se entrega una sola vez.
 *  · Quien lo toma VALIDA que el dato siga existiendo (la prenda, la posición);
 *    si no, el comportamiento de siempre.
 *  · Un registro de antes (sin estos campos) se lee igual. */

export const LLAVE_LUGAR = "unitam:lugar";

export type LugarDelCamino = {
  partidaId?: string;
  posicion?: string;
  subpaso?: "logotipo" | "donde" | "tamano" | "hilos";
  seccion?: "donde" | "que";
  /** Qué estudio de un logotipo estaba abierto (`Logo`): sus hilos o su panel
   *  «Editar logotipo», y en qué lugar de la prenda está ese logotipo. */
  /*  «tu-logo» (C22): el paso «Tu logo» (nombre, medida, recorte) antes de los hilos. */
  logoAbierto?: "hilos" | "editar" | "tu-logo";
  logoEn?: string;
};

const CAMPOS = ["partidaId", "posicion", "subpaso", "seccion", "logoAbierto", "logoEn"] as const;
const SUBPASOS: readonly string[] = ["logotipo", "donde", "tamano", "hilos"];

type Almacen = Pick<Storage, "getItem" | "setItem">;
const almacen = (): Almacen | null => {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
};

/** Sólo los campos del camino que se entienden; lo demás se ignora. */
export function caminoDe(crudo: unknown): LugarDelCamino {
  if (!crudo || typeof crudo !== "object") return {};
  const l = crudo as { [K in keyof LugarDelCamino]?: unknown };
  return {
    ...(typeof l.partidaId === "string" && l.partidaId ? { partidaId: l.partidaId } : {}),
    ...(typeof l.posicion === "string" && l.posicion ? { posicion: l.posicion } : {}),
    ...(typeof l.subpaso === "string" && SUBPASOS.includes(l.subpaso)
      ? { subpaso: l.subpaso as NonNullable<LugarDelCamino["subpaso"]> }
      : {}),
    ...(l.seccion === "donde" || l.seccion === "que" ? { seccion: l.seccion } : {}),
    ...((l.logoAbierto === "hilos" || l.logoAbierto === "editar" || l.logoAbierto === "tu-logo") &&
    typeof l.logoEn === "string" &&
    l.logoEn
      ? { logoAbierto: l.logoAbierto, logoEn: l.logoEn }
      : {}),
  };
}

export function leerLugarDelCamino(a: Almacen | null = almacen()): LugarDelCamino {
  try {
    const crudo = a?.getItem(LLAVE_LUGAR);
    return crudo ? caminoDe(JSON.parse(crudo)) : {};
  } catch {
    return {};
  }
}

/** Mezcla `parche` en el lugar guardado. `undefined` borra el campo. Sin lugar
 *  del flujo guardado no escribe nada. */
export function anotarLugarDelCamino(
  parche: { [K in keyof LugarDelCamino]?: LugarDelCamino[K] | undefined },
  a: Almacen | null = almacen(),
): void {
  try {
    const crudo = a?.getItem(LLAVE_LUGAR);
    if (!a || !crudo) return;
    const l = JSON.parse(crudo) as Record<string, unknown>;
    for (const k of CAMPOS) {
      if (!(k in parche)) continue;
      if (parche[k] === undefined) delete l[k];
      else l[k] = parche[k];
    }
    a.setItem(LLAVE_LUGAR, JSON.stringify(l));
  } catch {
    /* Sin storage la recarga abre el estudio como siempre. */
  }
}

/* La foto del lugar tal como estaba AL CARGAR la página, y qué campos ya se
 * entregaron. */
let alCargar: LugarDelCamino | null =
  /* Se toma AL EVALUAR el módulo (lo importa la ruta): antes de que ningún
   * efecto reescriba el registro al restaurar el flujo. */
  typeof window === "undefined" ? null : leerLugarDelCamino();
const entregados = new Set<string>();

/** El campo del lugar con que se cargó la página, UNA sola vez. */
export function tomarDelLugar<K extends keyof LugarDelCamino>(
  campo: K,
): LugarDelCamino[K] | undefined {
  if (alCargar === null) alCargar = leerLugarDelCamino();
  if (entregados.has(campo)) return undefined;
  entregados.add(campo);
  return alCargar[campo];
}

/** Lo del estudio (posición, sub-paso, sección) con que se cargó la página, UNA
 *  vez y sólo si la prenda es la misma que se estaba personalizando. */
export function tomarLugarDelEstudio(partidaId: string): Omit<LugarDelCamino, "partidaId"> {
  if (alCargar === null) alCargar = leerLugarDelCamino();
  if (alCargar.partidaId !== partidaId || entregados.has("estudio")) return {};
  entregados.add("estudio");
  const { partidaId: _p, logoAbierto: _a, logoEn: _e, ...resto } = alCargar;
  return resto;
}

/** El estudio que tenía abierto el logotipo de `lugar` al cargar la página
 *  (sus hilos o «Editar logotipo»), UNA vez y sólo a ESE logotipo: otro `Logo`
 *  que se monte antes no se lo lleva. */
export function tomarEstudioDelLogo(lugar: string): "hilos" | "editar" | "tu-logo" | undefined {
  if (alCargar === null) alCargar = leerLugarDelCamino();
  if (!lugar || alCargar.logoEn !== lugar || entregados.has("logo")) return undefined;
  entregados.add("logo");
  return alCargar.logoAbierto;
}

/** Lo mismo que `tomarEstudioDelLogo` pero SIN entregarlo: para leerlo dentro
 *  de un render (React puede descartar ese render; marcar ahí perdía la entrega
 *  y recargar en Hilos regresaba a «Tu logo», 2026-12-23). Se entrega con
 *  `tomarEstudioDelLogo` desde un efecto. */
export function verEstudioDelLogo(lugar: string): "hilos" | "editar" | "tu-logo" | undefined {
  if (alCargar === null) alCargar = leerLugarDelCamino();
  if (!lugar || alCargar.logoEn !== lugar || entregados.has("logo")) return undefined;
  return alCargar.logoAbierto;
}

/** Sólo para pruebas: como si la página se cargara otra vez. */
export function olvidarLugarAlCargar(): void {
  alCargar = null;
  entregados.clear();
}
