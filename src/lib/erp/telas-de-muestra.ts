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
