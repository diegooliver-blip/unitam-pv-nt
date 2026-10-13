import catalogo from "@/../datos-reales/derivados/erp-telas-de-muestra.json";

/* TELAS DE MUESTRA DEL ALTA DE LOGOTIPO · pvuTipoTela × IV00101, como lo hace
 * Spu_SolLogObtineTelaMuestra(@idTipoLogo) (erp-telas-de-muestra.json).
 *
 * Spu_SolLogInsertaNvoLog recibe @cve_tipotela = Clave y @art = art.
 * AccionesLogotipos.cs:1755-1775 exige art salvo tipoLogo 6 (Pin) y rechaza el
 * par (art, clave) que no esté en la lista del tipo de logotipo: «Articulo para
 * tela de muestra invalida». La lista se filtra por TIPO DE LOGOTIPO, no por
 * prenda, y la cajera ELIGE la tela en la pantalla del alta: es elección
 * humana. Aquí sólo se valida el par y se proponen candidatos (la prenda del
 * propio pedido cuando está en la lista), nunca se elige en silencio. Puro. */

export type TelaDeMuestra = {
  idTipoLogo: number;
  clave: string;
  art: string;
  descripcion: string;
  clase: string;
};

export const TELAS_DE_MUESTRA: readonly TelaDeMuestra[] = catalogo.filas;
export const FUENTE_TELAS: string = catalogo.fuente;

/** El tipo de logotipo que no pide artículo (AccionesLogotipos.cs:1755-1775). */
export const TIPO_LOGO_SIN_ARTICULO = 6;

export const telasDelTipo = (idTipoLogo: number): TelaDeMuestra[] =>
  TELAS_DE_MUESTRA.filter((t) => t.idTipoLogo === idTipoLogo);

/** ¿El par (art, clave) está en la lista del tipo? (la validación del ERP). */
export function parValido(idTipoLogo: number, art: string, clave: string): boolean {
  if (idTipoLogo === TIPO_LOGO_SIN_ARTICULO) return true;
  return telasDelTipo(idTipoLogo).some((t) => t.art === art.trim() && t.clave === clave.trim());
}

/** Candidatos para la prenda del pedido: las telas cuyo artículo es ese modelo
 *  (13 caracteres modelo+color, como el join del SP). */
export function telasDeLaPrenda(idTipoLogo: number, modelo: string): TelaDeMuestra[] {
  const m = modelo.trim().toUpperCase().slice(0, 13);
  if (!m) return [];
  return telasDelTipo(idTipoLogo).filter((t) => t.art.slice(0, 13) === m);
}

/* ── LAS REGLAS DEL NT SOBRE LA TELA DE MUESTRA (revisión 2026-10-13) ─────────
 * Fuente: NT-ventas `Unitam.UI/SolicitudLogotipos/AccionesLogotipos.cs` y
 * `Unitam.Core/SolicitudLogotipos/Models/LogosModel.cs`; catálogo
 * `Spu_SolLogObtineTelaMuestra` (pvuTipoTela × IV00101, por tipo de logotipo,
 * NO por prenda). `Spu_SolLogInsertaNvoLog` no valida la tela: todo lo hace la
 * pantalla del NT, y todo BLOQUEA (MessageBox + return), nada es sólo aviso.
 * Detalle y tabla: conocimiento/logotipo/08-tela-de-muestra.md. */

/** Impreso (pvuCatTipoLogotipo.Id_TipoLogo = 3). */
export const TIPO_LOGO_IMPRESO = 3;
/** Vinil (8): pide tela pero no hilos (AccionesLogotipos.cs:987-995, :1751). */
export const TIPO_LOGO_VINIL = 8;
/** cve_color del blanco en pvcatcolor (LogosModel.cs:300, :307). */
export const COLOR_BLANCO = "01";
/** Tintas NON WOVEN del impreso (AccionesLogotipos.cs:1462-1480, :1599-1606). */
export const TINTAS_NON_WOVEN: readonly string[] = ["B4", "B5"];
/** Las telas de muestra del impreso que SÓLO aceptan tintas non woven
 *  (AccionesLogotipos.cs:1599-1606, artículos fijos en el código del NT). */
export const TELAS_NON_WOVEN: readonly string[] = [
  "CLISMCRD0311U",
  "CLISMCRD0343U",
  "CLISMCRD03A9U",
];
/** El NT pide una clave de tela de al menos 13 caracteres (:1406-1410). */
export const LARGO_MINIMO_ART = 13;

/** ¿La tela es «DRY»? El NT mira `descArt.IndexOf("DRY") > 0` (:1580, :1484):
 *  «DRY» en cualquier lugar MENOS al inicio. `descripcion` es el ITEMDESC del
 *  catálogo; da lo mismo que el descArt del SP en los 206 pares del impreso
 *  (comprobado contra la base viva el 2026-10-13). */
export const esTelaDry = (t: Pick<TelaDeMuestra, "descripcion">): boolean =>
  t.descripcion.toUpperCase().trim().indexOf("DRY") > 0;

/** Cuántos colores admite un IMPRESO sobre esta tela, contando el blanco
 *  (AccionesLogotipos.cs:1580-1595, LogosModel.CantColoresTipoTela :305-320):
 *  tela DRY 5, otra 6; sin blanco, uno menos. `null` = sin tope por tela. */
export function coloresMaximosDeLaTela(
  idTipoLogo: number,
  tela: Pick<TelaDeMuestra, "descripcion">,
): { conBlanco: number; sinBlanco: number } | null {
  if (idTipoLogo !== TIPO_LOGO_IMPRESO) return null;
  const n = esTelaDry(tela) ? 5 : 6;
  return { conBlanco: n, sinBlanco: n - 1 };
}

const esNonWoven = (art: string) => TELAS_NON_WOVEN.includes(art.trim().toUpperCase());

/** La fila del catálogo para el par (o `undefined`). */
export const telaDelPar = (idTipoLogo: number, art: string, clave: string) =>
  telasDelTipo(idTipoLogo).find((t) => t.art === art.trim() && t.clave === clave.trim());

/** Las reglas del IMPRESO que dependen de los colores elegidos. `null` = pasa. */
function reglaDeColores(
  idTipoLogo: number,
  tela: TelaDeMuestra,
  hilos: readonly string[] | undefined,
): { regla: string; motivo: string } | null {
  if (idTipoLogo !== TIPO_LOGO_IMPRESO || !hilos || hilos.length === 0) return null;
  const cves = hilos.map((h) => h.trim().toUpperCase());
  const nw = cves.filter((c) => TINTAS_NON_WOVEN.includes(c));
  if (nw.length > 0 && nw.length < cves.length)
    return {
      regla: "AccionesLogotipos.cs:1462-1480",
      motivo: "Las tintas NON WOVEN (B4, B5) no se combinan con otros colores.",
    };
  if (esNonWoven(tela.art) && nw.length === 0)
    return {
      regla: "AccionesLogotipos.cs:1599-1606",
      motivo: "Esa tela de muestra sólo acepta tintas NON WOVEN (B4, B5).",
    };
  if (!esNonWoven(tela.art) && nw.length > 0)
    return {
      regla: "AccionesLogotipos.cs:1599-1606",
      motivo: "Las tintas NON WOVEN (B4, B5) sólo van con su tela de muestra non woven.",
    };
  const max = coloresMaximosDeLaTela(idTipoLogo, tela)!;
  const tope = cves.includes(COLOR_BLANCO) ? max.conBlanco : max.sinBlanco;
  if (cves.length > tope)
    return {
      regla: "AccionesLogotipos.cs:1580-1595 · LogosModel.cs:305-320",
      motivo: `En esta tela (${esTelaDry(tela) ? "dry" : "no dry"}) caben ${max.conBlanco} colores con blanco o ${max.sinBlanco} sin blanco; el logotipo trae ${cves.length}.`,
    };
  return null;
}

/* ── CONTRATO CON LA PANTALLA (2026-10-13) ───────────────────────────────────
 * Lo que usa el resumen de telas del cierre. Las reglas por tipo de bordado
 * viven DETRÁS de estas tres funciones; la pantalla no decide nada. */

/** Contexto de la prenda donde va el logotipo (opcional para las reglas). */
export type ContextoDeTela = {
  modelo?: string;
  clase?: string;
  /** cve_color (pvcatcolor) de los hilos/tintas del logotipo: deciden qué telas
   *  acepta un IMPRESO (colores máximos, non woven). */
  hilos?: readonly string[];
};

export type VeredictoTela = { ok: true } | { ok: false; regla: string; motivo: string };

/** ¿Este tipo de logotipo pide tela de muestra? */
export function pideTelaDeMuestra(idTipoLogo: number): boolean {
  return idTipoLogo !== TIPO_LOGO_SIN_ARTICULO;
}

/** Las telas que se pueden ofrecer para este tipo de logotipo. La lista es por
 *  TIPO de logotipo, no por prenda (Spu_SolLogObtineTelaMuestra). En el impreso,
 *  con los colores ya elegidos, se quitan las que el NT no dejaría escoger
 *  (AccionesLogotipos.cs:1580-1606). Pin: ninguna (:981-985). */
export function telasPermitidas(idTipoLogo: number, contexto?: ContextoDeTela): TelaDeMuestra[] {
  if (!pideTelaDeMuestra(idTipoLogo)) return [];
  const todas = telasDelTipo(idTipoLogo);
  if (idTipoLogo !== TIPO_LOGO_IMPRESO || !contexto?.hilos?.length) return todas;
  return todas.filter((t) => reglaDeColores(idTipoLogo, t, contexto.hilos) === null);
}

/** ¿La tela elegida vale para este tipo de logotipo? `motivo` en palabras de
 *  mostrador; `regla` cita el origen en el ERP. */
export function validarTelaDeMuestra(
  idTipoLogo: number,
  tela: { cve_tipotela: string; art: string } | null | undefined,
  contexto?: ContextoDeTela,
): VeredictoTela {
  /* Pin: el NT deshabilita el campo (:981-985) y no lo pide al guardar (:1755). */
  if (!pideTelaDeMuestra(idTipoLogo)) return { ok: true };
  if (!tela || !tela.art.trim())
    return {
      ok: false,
      regla: "AccionesLogotipos.cs:1759-1763",
      motivo: "Falta elegir la tela de muestra.",
    };
  if (tela.art.trim().length < LARGO_MINIMO_ART)
    return {
      ok: false,
      regla: "AccionesLogotipos.cs:1406-1410",
      motivo: "La clave de la tela de muestra está incompleta (lleva 13 caracteres o más).",
    };
  const fila = telaDelPar(idTipoLogo, tela.art, tela.cve_tipotela);
  if (!fila)
    return {
      ok: false,
      regla: "AccionesLogotipos.cs:1766-1772",
      motivo: "Esa tela de muestra no se acepta para este tipo de bordado.",
    };
  const colores = reglaDeColores(idTipoLogo, fila, contexto?.hilos);
  if (colores) return { ok: false, ...colores };
  return { ok: true };
}
