import type { Partida } from "@/lib/calculo";
import { MOTIVO_SIN_AGENTE, MOTIVO_SIN_GENERAR, type PasoQueResuelve } from "@/lib/cierre";
import { porVerificar, tieneBordadoSinGenerar } from "@/lib/bordado-para-todas";
import { partidasConPendienteReal } from "@/lib/copias-ya-vistas";
import { logosSinPosicion } from "@/lib/logo-sin-posicion";
import { medidasFueraDelBastidor } from "@/lib/medida-libre";
import { lugarDeTextoIncompleto, textosIncompletos } from "@/lib/textos/texto-incompleto";

/* QUÉ PASO RESUELVE QUÉ ALARMA (Diego, 2026-10-15 noche).
 *
 * «Cuando le dé click a la alarma, que la plataforma me lleve a resolver ese
 * paso y que me regrese hasta el final.» Cada alarma del cierre (la línea
 * «Falta en …» de `BarraCierre`) se traduce aquí a UN destino. La pantalla no
 * decide a dónde ir: pregunta. Pura y sin React, con su eval
 * (`evals/datos/reglas-resolver-alarma.ts`). */

export type DestinoDeAlarma =
  /** El estudio de ESA prenda, en 4.4 «Revisar y confirmar», donde está «Generar».
   *  Con `clave`, enfocada en ESA posición (medida fuera del bastidor). */
  | { a: "bordar"; partida: string; clave?: string }
  /** El bloque de cliente de armar (p. ej. falta quién atiende). */
  | { a: "cliente" }
  /** Un bloque de armar (la campana: prendas o el estudio en general). */
  | { a: "armar"; bloque: "prendas" | "bordado" }
  /** Se resuelve en el mismo cierre (pedido, cobro, firma): no se sale. */
  | { a: "cierre"; paso: PasoQueResuelve };

export type Alarma = {
  paso: PasoQueResuelve;
  que: string;
  /** Sub-paso del cierre desde donde se tocó: ahí se regresa. */
  desde?: SubPasoDelCierre;
};

/** La prenda que trae un bordado sin generar: primero las marcadas por
 *  verificar (otra familia tras «Aplicar a todas»), luego cualquiera. */
export function prendaSinGenerar(partidas: readonly Partida[]): Partida | undefined {
  /* Las copias de un arte ya visto las genera el resumen solo
   * (`copias-ya-vistas.ts`, 2026-10-16): mandar al estudio por ellas era
   * volver a analizar el MISMO logotipo. Sólo se va por un pendiente real. */
  const reales = new Set(partidasConPendienteReal(partidas).map((p) => p.id));
  return (
    porVerificar(partidas).find((p) => reales.has(p.id)) ??
    partidas.find((p) => reales.has(p.id) && tieneBordadoSinGenerar(p))
  );
}

/** LA MEDIDA FUERA DEL BASTIDOR LLEVA AL LUGAR EXACTO (Diego, 2026-11-25: «me
 *  gustaría darle click a esa alarma y que me mande hacia el lugar exacto donde
 *  hay que resolver ese problema»): la prenda y la posición que no caben. */
export function lugarFueraDelBastidor(
  que: string,
  partidas: readonly Partida[],
): { partida: string; clave: string } | null {
  const f = medidasFueraDelBastidor(partidas).find(
    (x) => que.includes(x.que) || x.que.includes(que),
  );
  return f ? { partida: f.partida, clave: f.clave } : null;
}

export function destinoDeAlarma(alarma: Alarma, partidas: readonly Partida[]): DestinoDeAlarma {
  const fuera = lugarFueraDelBastidor(alarma.que, partidas);
  if (fuera) return { a: "bordar", partida: fuera.partida, clave: fuera.clave };
  /* 2026-12-14 · un texto bordado sin terminar lleva al estudio de ESE texto. */
  const texto = lugarDeTextoIncompleto(alarma.que, partidas);
  if (texto) return { a: "bordar", partida: texto.partida, clave: texto.clave };
  if (alarma.que === MOTIVO_SIN_GENERAR) {
    const p = prendaSinGenerar(partidas);
    if (p) return { a: "bordar", partida: p.id };
  }
  if (alarma.que === MOTIVO_SIN_AGENTE || alarma.paso === "cliente") return { a: "cliente" };
  return { a: "cierre", paso: alarma.paso };
}

/** Lo mínimo de una alerta de la campana (`reglas/catalogo.ts`). */
export type AlertaDeCampana = {
  id: string;
  paso: "cliente" | "prendas" | "bordado" | "cerrar";
  que: string;
  porque: string;
};

/** EL SUB-PASO DEL CIERRE donde se resuelve cada punto (`cierre.<id>` en la
 *  campana): firma y cobro tienen el suyo; lo demás, el pedido. */
const PASO_DEL_PUNTO: Record<string, PasoQueResuelve> = {
  firma: "firma",
  cobro: "cobro",
  agente: "cliente",
  cliente: "cliente",
};

/** LA CAMPANA usa la misma ruta que las alarmas del cierre (2026-10-15 noche):
 *  al paso exacto, no al paso general. */
export function destinoDeAlerta(
  alerta: AlertaDeCampana,
  partidas: readonly Partida[],
): DestinoDeAlarma {
  const fuera =
    lugarFueraDelBastidor(alerta.porque, partidas) ?? lugarFueraDelBastidor(alerta.que, partidas);
  if (fuera) return { a: "bordar", partida: fuera.partida, clave: fuera.clave };
  const texto =
    lugarDeTextoIncompleto(alerta.porque, partidas) ?? lugarDeTextoIncompleto(alerta.que, partidas);
  if (texto) return { a: "bordar", partida: texto.partida, clave: texto.clave };
  if (alerta.que === MOTIVO_SIN_GENERAR || alerta.porque === MOTIVO_SIN_GENERAR) {
    const p = prendaSinGenerar(partidas);
    if (p) return { a: "bordar", partida: p.id };
  }
  /* La firma no se puede dar con un bordado sin ver: primero, generarlo. */
  if (alerta.id === "cierre.firma") {
    const p = prendaSinGenerar(partidas);
    if (p) return { a: "bordar", partida: p.id };
  }
  if (alerta.porque === MOTIVO_SIN_AGENTE || alerta.paso === "cliente") return { a: "cliente" };
  if (alerta.paso === "prendas") return { a: "armar", bloque: "prendas" };
  if (alerta.paso === "bordado") {
    const p = prendaSinGenerar(partidas);
    return p ? { a: "bordar", partida: p.id } : { a: "armar", bloque: "bordado" };
  }
  const punto = alerta.id.startsWith("cierre.") ? alerta.id.slice(7) : "";
  return { a: "cierre", paso: PASO_DEL_PUNTO[punto] ?? "pedido" };
}

/** El sub-paso del cierre (pantalla) que resuelve cada `PasoQueResuelve`. */
export type SubPasoDelCierre = "pedido" | "firma" | "levantar";
export function subPasoDelCierre(paso: PasoQueResuelve): SubPasoDelCierre {
  return paso === "firma" ? "firma" : paso === "cobro" ? "levantar" : "pedido";
}

/* DÓNDE ESTABA LA COLABORADORA EN EL CIERRE. El cierre registra su sub-paso
 * vivo; al volver de resolver, el cierre se monta de nuevo y abre en el
 * sub-paso guardado (no en «pedido»). Estado de módulo: una sola pantalla. */
let subPasoVivo: SubPasoDelCierre | null = null;
let subPasoAlVolver: SubPasoDelCierre | null = null;
export const recordarSubPasoDelCierre = (p: SubPasoDelCierre | null) => {
  subPasoVivo = p;
};
export const subPasoDelCierreVivo = () => subPasoVivo;
export const volverAlCierreEn = (p: SubPasoDelCierre | null) => {
  subPasoAlVolver = p;
};
/** Lo lee el cierre al montarse, una sola vez. */
export function tomarSubPasoAlVolver(): SubPasoDelCierre | null {
  const p = subPasoAlVolver;
  subPasoAlVolver = null;
  return p;
}
/** Con el cierre ya montado, saltar a un sub-paso. */
export const IR_AL_SUBPASO = "unitam:ir-al-subpaso-del-cierre";
export function irAlSubPaso(p: SubPasoDelCierre): void {
  window.dispatchEvent(new CustomEvent<SubPasoDelCierre>(IR_AL_SUBPASO, { detail: p }));
}

/** ¿Ya quedó resuelto el destino? Para «bordar»: ESA prenda ya no tiene nada
 *  sin generar (o se quitó del pedido). Los demás no se vigilan solos. */
export function destinoResuelto(d: DestinoDeAlarma, partidas: readonly Partida[]): boolean {
  if (d.a !== "bordar") return false;
  /* Un logotipo o texto que sigue esperando su posición en ESA prenda no está
   * resuelto (2026-12-16): lo estacionado no cuenta como bordado sin generar, y
   * la barra decía «Resuelto» y regresaba sola apenas abría el estudio. */
  if (logosSinPosicion(partidas).some((l) => l.partida === d.partida)) return false;
  if (d.clave) {
    /* Un texto incompleto en ESA posición sigue sin resolver (2026-12-14): antes todo destino
     * con clave que no fuera una medida fuera del bastidor se daba por resuelto, y «Ir a
     * arreglarlo» regresaba solo al resumen sin abrir el texto. */
    if (textosIncompletos(partidas).some((t) => t.partida === d.partida && t.clave === d.clave))
      return false;
    return !medidasFueraDelBastidor(partidas).some(
      (f) => f.partida === d.partida && f.clave === d.clave,
    );
  }
  const x = partidas.find((q) => q.id === d.partida);
  if (!x) return true;
  return !tieneBordadoSinGenerar(x);
}

/** Un toque en una alarma, desde cualquier pantalla: lo escucha la ruta. */
export const RESOLVER_ALARMA = "unitam:resolver-alarma";
export function pedirResolver(alarma: Alarma): void {
  window.dispatchEvent(new CustomEvent<Alarma>(RESOLVER_ALARMA, { detail: alarma }));
}

/* LA ALARMA CAE EN GENERAR, NO EN EL LOGOTIPO (2026-10-16). El estudio abre
 * en 4.1 Logotipo; al resolver «bordado sin generar» ese arte ya está
 * definido, así que la prenda debe abrir donde vive GENERAR (Tamaño en la
 * prenda) y no pedir que se vuelva a escoger o analizar el logotipo. Estado
 * de módulo de un solo uso: lo marca la alarma, lo toma el estudio al montar. */
let generarAlAbrir: string | null = null;
export const abrirEnGenerar = (partida: string | null) => {
  generarAlAbrir = partida;
};
/** Lo lee el estudio de `partida` al montarse, una sola vez. */
export function tomarAbrirEnGenerar(partida: string): boolean {
  if (generarAlAbrir !== partida) return false;
  generarAlAbrir = null;
  return true;
}

/* LA POSICIÓN AL ABRIR (2026-11-25): la alarma de medida fuera del bastidor
 * abre el estudio con ESA posición enfocada. Mismo patrón de un solo uso. */
let claveAlAbrir: { partida: string; clave: string } | null = null;
export const abrirEnClave = (partida: string, clave: string) => {
  claveAlAbrir = { partida, clave };
};
/** Lo lee el estudio de `partida` al montarse, una sola vez. */
export function tomarClaveAlAbrir(partida: string): string | null {
  if (claveAlAbrir?.partida !== partida) return null;
  const c = claveAlAbrir.clave;
  claveAlAbrir = null;
  return c;
}

/* CAMBIAR DE PRENDA DESDE EL ESTUDIO NO REGRESA AL LOGOTIPO (Diego,
 * 2026-10-28: «si cambio de prenda… se está regresando mucho y me vuelve a
 * pedir que analice el logotipo»). El editor se vuelve a montar con la prenda
 * nueva y, si ésta ya tenía logotipos, abría en 4.1. Desde la tira del
 * estudio se abre en «Dónde va», con la bandeja de logotipos ya cargada.
 * Mismo patrón de un solo uso que `abrirEnGenerar`. */
let dondeAlAbrir: string | null = null;
export const abrirEnDonde = (partida: string | null) => {
  dondeAlAbrir = partida;
};
/** Lo lee el estudio de `partida` al montarse, una sola vez. */
export function tomarAbrirEnDonde(partida: string): boolean {
  if (dondeAlAbrir !== partida) return false;
  dondeAlAbrir = null;
  return true;
}

/* LOGOTIPO AL ABRIR (Diego, 2026-11-13; desde el 2026-11-14 lo usa la tira del estudio: «si estoy ya en
 * la hoja del resumen del pedido y selecciono PERSONALIZAR ESTA PRENDA, quiero
 * que me permita seleccionar a qué paso del proceso quiero ir»). LOGOTIPO abre
 * el estudio en 4.1 aunque la prenda ya traiga bordado (antes abría siempre en
 * el tamaño, `abrirEnGenerar`, y no había cómo volver a revisar el recorte).
 * Mismo patrón de un solo uso. */
let logotipoAlAbrir: string | null = null;
export const abrirEnLogotipo = (partida: string | null) => {
  logotipoAlAbrir = partida;
};
/** Lo lee el estudio de `partida` al montarse, una sola vez. */
export function tomarAbrirEnLogotipo(partida: string): boolean {
  if (logotipoAlAbrir !== partida) return false;
  logotipoAlAbrir = null;
  return true;
}

/** Los pasos del estudio en la ventana de «Personalizar esta prenda», en orden. */
export const PASOS_DE_PERSONALIZAR = [
  { id: "logotipo", n: 1, titulo: "Logotipo", que: "Revisar, editar o cambiar el logotipo" },
  { id: "estudio", n: 2, titulo: "Estudio de bordado", que: "Posición, tamaño y ajustes" },
  { id: "revisar", n: 3, titulo: "Revisar y confirmar", que: "Cómo queda bordada la prenda" },
] as const;
export type PasoDePersonalizar = (typeof PASOS_DE_PERSONALIZAR)[number]["id"];
