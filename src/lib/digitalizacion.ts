import reglasJson from "@/../datos-reales/negocio/reglas-digitalizacion.json";
import { nombreDeLogo } from "@/lib/logos-norte-url";
import { articuloPorSku, precioDe, type Lista } from "@/lib/precios";
import type { Eleccion, Partida, RenglonTalla } from "@/lib/calculo";
import { partidasPorGrupos } from "@/lib/personalizacion/grupos-de-piezas";
import type { TamanoBordado } from "@/lib/bordado";
import { escalonCobrado } from "@/lib/escalon-cobrado";
import { eleccionDeSuelta, type DigitalizacionSuelta } from "@/lib/digitalizacion-suelta";

/* EL MOTOR DE COBRO DE DIGITALIZACIÓN (v40) · determinista y explicable.
 *
 * ── DE DÓNDE SALEN LAS REGLAS ──────────────────────────────────────────────
 *
 * No de este archivo: de `datos-reales/negocio/reglas-digitalizacion.json`,
 * cada una con su fuente en el código del ERP (NT-ventas) o en quien la dictó.
 * Aquí solo se APLICAN. Si el ERP cambia, se cambia el dato, no el motor.
 *
 *   D1 · logo nuevo (arte del cliente, sin clave) ............... cobra
 *   D2 · cambio de técnica de un logotipo (H1, y H2: bordado →
 *        estampado) ............................................... cobra
 *   D3 · cambio de tamaño de un logotipo del catálogo ............ avisa, sin monto
 *   D4 · técnica sin artículo de digitalización en la lista ...... avisa, «Por cotizar»
 *
 * ── LA UNIDAD DE COBRO ─────────────────────────────────────────────────────
 *
 * Logotipo + técnica + tamaño, UNA vez por pedido. En el ERP la técnica y el
 * tamaño viven dentro de la clave del logotipo (`pvcatlogotipos`), y el pedido
 * exige una digitalización por clave distinta (`spu_Pedidos_Ins_Upd.sql:437`).
 * Cinco prendas con el mismo logotipo en la misma técnica y tamaño son UNA;
 * el mismo arte en otra técnica u otro tamaño es OTRA.
 *
 * Hasta v39 la llave era logotipo + tamaño, sin técnica: el mismo arte en
 * bordado y en estampado se cobraba una vez y el ERP lo cobraría dos.
 *
 * ── ¿CÓMO SE SABE QUE CAMBIÓ LA TÉCNICA? ───────────────────────────────────
 *
 * Un logotipo del catálogo YA tiene digitalización: su clave es una técnica y
 * un tamaño. Lo que `datos-reales` no trae es CUÁLES (hueco de
 * `pvcatlogotipos`). Así que la referencia es la técnica y el tamaño con que se
 * eligió la clave en este pedido (`origenDeLaClave`, lo anota `setEleccion`).
 * Elegir IMSS y dejarlo así no cobra; elegir IMSS y pasarlo de bordado a
 * impreso, sí. Es la regla que dictó Diego (H1, H2) aplicada a lo que se sabe.
 *
 * ── LO QUE NO SUMA ─────────────────────────────────────────────────────────
 *
 * Un cargo «por confirmar» (D3) o «por cotizar» (D4) se enseña, con su motivo,
 * pero NO entra al total: un monto inventado frente al cliente es peor que un
 * hueco declarado.
 */

type Regla = {
  id: string;
  disparador: "logo-nuevo" | "cambio-de-tecnica" | "cambio-de-tamano" | "sin-sku";
  cobra: boolean;
  motivo: string;
  estado: string;
  fuente?: string;
};
type TecnicaJson = { tecnica: string; sku: string | null; familia: string };

const REGLAS = (reglasJson as { reglas: Regla[] }).reglas;
const TECNICAS = (reglasJson as { tecnicas: TecnicaJson[] }).tecnicas;
const regla = (d: Regla["disparador"]): Regla => REGLAS.find((r) => r.disparador === d)!;

/** Las técnicas que tienen artículo de digitalización en la lista (las que
 *  se ofrecen al vender la digitalización sola, `DigitalizacionDelCatalogo`). */
export const TECNICAS_CON_DIGITALIZACION: readonly string[] = TECNICAS.filter((t) => t.sku).map(
  (t) => t.tecnica,
);

/** La técnica con su artículo de digitalización y su familia. */
export function tecnicaDeDigitalizacion(tipo: string): TecnicaJson {
  return TECNICAS.find((t) => t.tecnica === tipo) ?? { tecnica: tipo, sku: null, familia: "otra" };
}

const NOMBRE_TAMANO: Record<TamanoBordado, string> = {
  chico: "chico",
  mediano: "mediano",
  grande: "grande",
};

/** Dónde se origina un cargo: la prenda y la posición. */
export type OrigenDelCargo = {
  partida: string;
  descripcion: string;
  /** Clave de la posición en `renglon.elecciones`. */
  posicion: string;
};

export type EstadoDelCargo = "cobro" | "por-confirmar" | "por-cotizar";

/** Una digitalización que el pedido genera. */
export type Digitalizacion = {
  /** Llave de deduplicación: logotipo + técnica + tamaño. */
  id: string;
  /** La regla de `reglas-digitalizacion.json` que lo produce (D1…D4). */
  regla: string;
  /** Clave del logotipo, o cadena vacía si el arte todavía no tiene clave. */
  logo: string;
  logoNombre: string;
  arteDelCliente: boolean;
  tecnica: string;
  tamano: TamanoBordado;
  /** Por qué existe, en palabras de mostrador. */
  motivo: string;
  estado: EstadoDelCargo;
  /** Artículo de la Lista de Precios OFICIAL; `null` = no hay. */
  sku: string | null;
  /** Monto SIN IVA. `null` = no se cobra todavía (por confirmar / cotizar). */
  monto: number | null;
  /** Prendas y posiciones que lo comparten (ya deduplicadas). */
  donde: OrigenDelCargo[];
  /** Cuántas posiciones del pedido lo comparten. */
  prendas: number;
};

/* ── LA REFERENCIA DE UNA CLAVE DEL CATÁLOGO ─────────────────────────────── */

/** Lo que `setEleccion` tiene que anotar al escribir una elección: la técnica
 *  y el tamaño con que se ELIGIÓ un logotipo del catálogo. Se reinicia cuando
 *  cambia el logotipo; desaparece si el arte es del cliente o no hay logo. */
export function conOrigenDeLaClave(previa: Eleccion | undefined, siguiente: Eleccion): Eleccion {
  if (!siguiente.logo || siguiente.arteDelCliente || siguiente.modo !== "imagen") {
    if (!siguiente.origenDeLaClave) return siguiente;
    const { origenDeLaClave: _fuera, ...resto } = siguiente;
    void _fuera;
    return resto;
  }
  const mismoLogo = previa && previa.logo === siguiente.logo && !previa.arteDelCliente;
  if (mismoLogo && previa.origenDeLaClave) {
    return { ...siguiente, origenDeLaClave: previa.origenDeLaClave };
  }
  /* El tamaño de origen se anota COBRADO, igual que se compara en `cargoDe`
   * (`escalonCobrado`): tarjeta y medida no se mezclan en la misma regla. */
  return {
    ...siguiente,
    origenDeLaClave: { tipo: siguiente.tipo, tamano: escalonCobrado(siguiente) },
  };
}

/* ── EL MOTOR ────────────────────────────────────────────────────────────── */

const precioSinIva = (sku: string | null, lista: Lista): number | null => {
  if (!sku) return null;
  const a = articuloPorSku(sku);
  return a ? precioDe(a, "UN", lista) : null;
};

/** Huella corta y estable de un texto largo (djb2). Solo distingue artes
 *  dentro de un pedido; no es criptográfica. */
function huella(t: string): string {
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

function plantilla(t: string, de = "", a = ""): string {
  return t.replace("{de}", de).replace("{a}", a);
}

/** Qué genera UNA elección, antes de deduplicar. `null` si nada. */
function cargoDe(e: Eleccion, lista: Lista): Omit<Digitalizacion, "donde" | "prendas"> | null {
  if (e.modo !== "imagen" || (!e.logo && !e.arteDelCliente)) return null;
  const tec = tecnicaDeDigitalizacion(e.tipo);
  /* EL ARTE DEL CLIENTE SE DISTINGUE POR EL ARTE, NO POR SU CLAVE: todos
   * llevan el mismo centinela `ARTE-CLIENTE` en `logo`, y la llave de v39
   * (`logo || nombre`) juntaba dos artes distintos en UNA digitalización. El
   * arte viaja en `logoNombre` (data URL en la tablet, `arte:<huella>` en el
   * servidor): se usa su huella corta. */
  const quien = e.arteDelCliente ? `arte:${huella(e.logoNombre)}` : e.logo;
  /* El tamaño de la clave es el COBRADO (medida con la regla del NT,
   * `escalonCobrado`; Diego, 2026-11-04), no la tarjeta: el mismo arte a 9 y
   * a 25 cm son dos claves del ERP aunque la tarjeta diga Mediano en las dos. */
  const tamano = escalonCobrado(e);
  const id = `${quien}::${e.tipo}::${tamano}`;
  const base = {
    id,
    logo: e.arteDelCliente ? "" : e.logo,
    logoNombre: e.logoNombre,
    arteDelCliente: e.arteDelCliente,
    tecnica: e.tipo,
    tamano,
    sku: tec.sku,
  };

  /* D1 · el arte del cliente no tiene digitalización en ninguna técnica. */
  let r: Regla | null = null;
  let motivo = "";
  if (e.arteDelCliente) {
    r = regla("logo-nuevo");
    motivo = r.motivo;
  } else {
    const o = e.origenDeLaClave;
    if (o && o.tipo !== e.tipo) {
      /* D2 · H1 y H2. Pasar de la familia bordado a la de impreso se dice
       * como lo dice el mostrador: «bordado → estampado». */
      r = regla("cambio-de-tecnica");
      motivo = plantilla(r.motivo, o.tipo, e.tipo);
    } else if (o && o.tamano !== tamano && !e.recodificar?.porCambio) {
      /* Desde el 2026-10-23 (Diego) el cambio de tamaño de un logotipo
       * existente es una NUEVA RECODIFICACIÓN con su cargo
       * (`erp/recodificacion-por-cambio.ts`): D3 sólo queda sin ella. */
      r = regla("cambio-de-tamano");
      motivo = plantilla(r.motivo, NOMBRE_TAMANO[o.tamano], NOMBRE_TAMANO[tamano]);
    }
  }
  if (!r) return null;

  if (!r.cobra) return { ...base, regla: r.id, motivo, estado: "por-confirmar", monto: null };
  const monto = precioSinIva(tec.sku, lista);
  if (monto == null) {
    /* D4 · la regla cobra, pero esa técnica no tiene artículo con precio. */
    const sinSku = regla("sin-sku");
    return {
      ...base,
      regla: `${r.id}+${sinSku.id}`,
      motivo: `${motivo}. ${plantilla(sinSku.motivo, "", e.tipo)}`,
      estado: "por-cotizar",
      monto: null,
    };
  }
  return { ...base, regla: r.id, motivo, estado: "cobro", monto };
}

/** TODOS los cargos de digitalización del pedido, deduplicados por logotipo +
 *  técnica + tamaño: los que cobran y los que solo se avisan. Se recalcula de
 *  cero con cada cambio del pedido, así que si el motivo desaparece, el cargo
 *  también. */
export function cargosDeDigitalizacion(
  partidas: readonly Partida[],
  lista: Lista = "MENUDEO",
  sueltas: readonly DigitalizacionSuelta[] = [],
): Digitalizacion[] {
  const porLlave = new Map<string, Digitalizacion>();
  /* Grupos de piezas (2026-12-09): el logotipo nuevo de un grupo APARTADO
   * también se digitaliza y se cobra. Sin grupos, las mismas partidas. */
  for (const p of partidasPorGrupos(partidas)) {
    for (const r of p.renglones as RenglonTalla[]) {
      if (r.cantidad <= 0) continue;
      for (const [posicion, e] of Object.entries(r.elecciones)) {
        if (e.sinPosicion) continue;
        const c = cargoDe(e, lista);
        if (!c) continue;
        const donde = { partida: p.id, descripcion: p.descripcion, posicion };
        const ya = porLlave.get(c.id);
        if (!ya) {
          porLlave.set(c.id, { ...c, donde: [donde], prendas: 1 });
          continue;
        }
        /* La misma posición en otra talla de la misma prenda no es otro
         * lugar: se cuenta una vez. */
        if (!ya.donde.some((d) => d.partida === p.id && d.posicion === posicion)) {
          ya.donde.push(donde);
          ya.prendas += 1;
        }
        /* Si en un lugar cobra y en otro solo se avisa, manda el cobro: la
         * digitalización se hace una vez y se paga una vez. */
        if (ya.estado !== "cobro" && c.estado === "cobro") Object.assign(ya, c);
      }
    }
  }
  /* LA DIGITALIZACIÓN COMO PRODUCTO (Diego, 2026-11-04,
   * `digitalizacion-suelta.ts`). Una por suelta: SIEMPRE es logo nuevo (D1),
   * aunque el logotipo venga de la base, porque es lo que el cliente compra.
   * Modo logo: misma llave que un logo de prenda (arte + técnica + escalón
   * cobrado); si el pedido ya lo cobra en una prenda, no se cobra dos veces.
   * Modo pendiente: sin arte, la llave es el id de la suelta. */
  for (const s of sueltas) {
    const c = cargoDeSuelta(s);
    if (!c) continue;
    const donde = {
      partida: `suelta:${s.id}`,
      descripcion: "Digitalización",
      posicion: s.posicionPlaneada?.clave ?? "",
    };
    const ya = porLlave.get(c.id);
    if (!ya) {
      porLlave.set(c.id, { ...c, donde: [donde], prendas: 0 });
      continue;
    }
    ya.donde.push(donde);
    if (ya.estado !== "cobro" && c.estado === "cobro") Object.assign(ya, c);
  }
  return [...porLlave.values()];
}

/** Prefijo de la llave de una suelta sin logotipo (modo pendiente). */
export const LLAVE_SUELTA_PENDIENTE = "pendiente:";

/** El cargo de UNA digitalización suelta, antes de deduplicar. */
function cargoDeSuelta(s: DigitalizacionSuelta): Omit<Digitalizacion, "donde" | "prendas"> | null {
  if (!(s.tecnica ?? "").trim()) return null;
  const tec = tecnicaDeDigitalizacion(s.tecnica);
  const r = regla("logo-nuevo");
  const e = eleccionDeSuelta(s);
  if (s.modo === "logo" && !e) return null;
  const tamano = e ? escalonCobrado(e) : s.tamanoPlaneado;
  const quien = !e
    ? `${LLAVE_SUELTA_PENDIENTE}${s.id}`
    : e.arteDelCliente
      ? `arte:${huella(e.logoNombre)}`
      : e.logo;
  const base = {
    id: `${quien}::${s.tecnica}::${tamano}`,
    logo: e && !e.arteDelCliente ? e.logo : "",
    logoNombre: e ? e.logoNombre : "",
    arteDelCliente: e ? e.arteDelCliente : true,
    tecnica: s.tecnica,
    tamano,
    sku: tec.sku,
  };
  const motivo = e ? r.motivo : `${r.motivo}. Logotipo pendiente de subir`;
  const monto = precioSinIva(tec.sku, s.lista);
  if (monto == null) {
    const sinSku = regla("sin-sku");
    return {
      ...base,
      regla: `${r.id}+${sinSku.id}`,
      motivo: `${motivo}. ${plantilla(sinSku.motivo, "", s.tecnica)}`,
      estado: "por-cotizar",
      monto: null,
    };
  }
  return { ...base, regla: r.id, motivo, estado: "cobro", monto };
}

/** Las digitalizaciones que SE COBRAN (las que suman al total). */
export function digitalizacionesDe(
  partidas: readonly Partida[],
  lista: Lista = "MENUDEO",
  sueltas: readonly DigitalizacionSuelta[] = [],
): Digitalizacion[] {
  return cargosDeDigitalizacion(partidas, lista, sueltas).filter((c) => c.estado === "cobro");
}

/** El cargo que corresponde a UNA posición de una prenda, si lo hay. */
export function cargoEnLaPosicion(
  cargos: readonly Digitalizacion[],
  partida: string,
  posicion: string,
): Digitalizacion | undefined {
  return cargos.find((c) => c.donde.some((d) => d.partida === partida && d.posicion === posicion));
}

/** Cómo se nombra el logotipo de un cargo: con su clave cuando la tiene. */
export function logoDelCargo(c: Pick<Digitalizacion, "logo" | "logoNombre" | "arteDelCliente">): {
  clave: string | null;
  nombre: string;
} {
  return {
    clave: c.arteDelCliente || !c.logo ? null : c.logo,
    nombre: nombreDeLogo(c.logo, c.logoNombre, "Arte del cliente"),
  };
}

/* ── R24 · LA VALIDACIÓN DURA (sin cambios de fondo) ─────────────────────── */

export type FaltaDigitalizacion = {
  /** Clave del catálogo, si la tiene. */
  logo: string;
  /** OJO: cuando el arte lo sube el cliente, esto trae la imagen entera como
   *  data URL, no un nombre. Para mostrarlo se pasa por `nombreDeLogo()`. */
  logoNombre: string;
  tamano: TamanoBordado;
};

/** R24 · Compara lo que el pedido requiere contra las líneas de servicio que
 *  efectivamente lleva. Lo que salga de aquí NO es un aviso: mientras tenga
 *  algo dentro, el pedido no puede darse por completo. */
export function faltanDigitalizaciones(
  partidas: Partida[],
  lineas: Digitalizacion[],
): FaltaDigitalizacion[] {
  const presentes = new Set(lineas.map((l) => l.id));
  return digitalizacionesDe(partidas)
    .filter((d) => !presentes.has(d.id))
    .map((d) => ({ logo: d.logo, logoNombre: d.logoNombre, tamano: d.tamano }));
}

/** El texto que se le muestra a quien atiende cuando la validación muerde.
 * Explica la consecuencia real, no "falta un campo". */
export function motivoDigitalizacion(faltan: FaltaDigitalizacion[]): string {
  if (faltan.length === 0) return "";
  const cuales = faltan
    .map((f) => `${nombreDeLogo(f.logo, f.logoNombre)} (${f.tamano})`)
    .join(", ");
  return (
    `Este pedido lleva arte nuevo del cliente y le falta la línea de digitalización de: ${cuales}. ` +
    `Sin esa línea el pedido no recibe seguimiento y nadie se entera: no se puede cerrar así.`
  );
}
