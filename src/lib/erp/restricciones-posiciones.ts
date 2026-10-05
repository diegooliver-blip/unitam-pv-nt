import type { MedidaDelErp, PosicionDelErp } from "./contrato-bridge";

/* RESTRICCIONES DE «¿DÓNDE VA?» LEÍDAS DEL NT Y DE LA BASE (2026-10-05).
 *
 * Cada regla cita su fuente. Las del SP vienen de la definición viva
 * (`sys.sql_modules`) de `spu_RegionesPrendaPosic_Sel` y `spu_VistasClase_Lkp`;
 * las de la pantalla, de `NT-ventas/Unitam.UI/SolicitudLogotipos/
 * UscImagenPrendaPosicion.cs` y `Unitam.Core/Pedidos/Models/PedidoItem.cs`.
 * Matriz completa: conocimiento/negocio/restricciones-posiciones.md.
 */

/** `pvuCatTipoLogotipo` (base viva). OJO: el 6 es «Pin», no bordado; el
 *  default viejo de `hardcodes.ts` pedía las posiciones de un pin. */
export const TIPO_LOGO = {
  bordado: 1,
  bordadoConAplicacion: 2,
  impreso: 3,
  parche: 4,
  gorra: 5,
  pin: 6,
  bordadoDryAction: 7,
  vinil: 8,
} as const;

/** Lo que del logotipo del pedido decide qué posiciones ofrece el NT. */
export type LogoDelPedido = {
  /** `IdTipoLogotipo` (`TIPO_LOGO`). */
  idTipoLogo: number;
  /** `logo.DescripcionTamanio` contiene «3D». */
  es3D: boolean;
  /** Alguna posición del logo va girada, o `logo.Girado == 1`. */
  girado: boolean;
};

/** Sin logotipo elegido: bordado plano, sin girar (el caso del mostrador). */
export const LOGO_POR_OMISION: LogoDelPedido = {
  idTipoLogo: TIPO_LOGO.bordado,
  es3D: false,
  girado: false,
};

const sinGiro = (idTipoLogo: number) =>
  idTipoLogo === TIPO_LOGO.impreso || idTipoLogo === TIPO_LOGO.vinil;

/** Parámetros de `spu_VistasClase_Lkp` en el pedido
 *  (UscImagenPrendaPosicion.cs:125-131 y 152-162): girado 3 = no filtrar
 *  (impreso/vinil); 1 si va girado; 0 si no. 3D: 1 si el tamaño dice «3D»,
 *  si no 0 (no filtrar). */
export function parametrosDeVistas(logo: LogoDelPedido = LOGO_POR_OMISION) {
  return {
    girado: sinGiro(logo.idTipoLogo) ? 3 : logo.girado ? 1 : 0,
    bordado3d: logo.es3D ? 1 : 0,
  };
}

/** Parámetros de `spu_RegionesPrendaPosic_Sel` en el pedido
 *  (UscImagenPrendaPosicion.cs:255-276): `@pTipoMediano` siempre 0;
 *  `@pIdTipoLogo` el del logo; `@pGirado` VARCHAR «3» (impreso/vinil, no
 *  filtrar), «1» girado, «2» no girado; `@pBordado3D` 1 si es 3D, si no 2
 *  (solo posiciones cuya especificación NO dice 3D). */
export function parametrosDePosiciones(logo: LogoDelPedido = LOGO_POR_OMISION) {
  return {
    tipoMediano: 0,
    idTipoLogo: logo.idTipoLogo,
    girado: sinGiro(logo.idTipoLogo) ? "3" : logo.girado ? "1" : "2",
    bordado3d: logo.es3D ? 1 : 2,
  };
}

/** Sublíneas que el SP saca del bordado: 05 impreso, 09 vinil
 *  (spu_RegionesPrendaPosic_Sel, rama «Si es Bordado»: `sblin NOT IN
 *  ('05','09')`). */
export const SUBLINEAS_FUERA_DEL_BORDADO = ["05", "09"] as const;

/** `Estatus` de `pvuPosicionPrenda`: 1 activa, 2 BAJA. El SP solo da
 *  `Estatus = 1`; esto es la segunda red por si llega una copia vieja. */
export const ESTATUS_ACTIVA = 1;

/** ¿Se ofrece esta posición para un bordado? (`estatus` solo viaja en las
 *  medidas; en la posición, la sublínea). */
export function seOfrece(p: Pick<PosicionDelErp, "subLin">): boolean {
  return !(SUBLINEAS_FUERA_DEL_BORDADO as readonly string[]).includes(p.subLin.trim());
}

/** EL RESULT SET DE MEDIDAS TRAE TODA LA CLASE. Su join es por clase + línea
 *  + sublínea + clave, sin `Id_TipoPrenda` ni `Girado`: la camisa tipo 13
 *  recibe 13 632 renglones de todos los tipos de camisa. La medida de una
 *  posición en ESTA prenda son solo los renglones de su tipo, activos
 *  (`Estatus = 1`) y del mismo giro que el logo. Si el filtro deja vacío, se
 *  devuelve vacío: nunca se cae a la medida de otra prenda. */
export function medidasDeLaPrenda(
  medidas: readonly MedidaDelErp[],
  idTipoPrenda: number | null | undefined,
  girado = false,
): MedidaDelErp[] {
  return medidas.filter(
    (m) =>
      (idTipoPrenda == null || m.idTipoPrenda == null || m.idTipoPrenda === idTipoPrenda) &&
      (m.estatus == null || m.estatus === ESTATUS_ACTIVA) &&
      (m.girado == null || m.girado === girado),
  );
}

/** Una posición no se repite en la misma partida: el NT compara línea +
 *  sublínea + clave (PedidoItem.cs:1019-1031, `ExistePersonalizacion`) y
 *  avisa «Ya existe un elemento en la posición …» (UscLogotipoEdit.cs:844).
 *  `ocupadas` son las claves completas ya elegidas en la prenda. */
export function yaOcupada(ocupadas: Iterable<string>, claveCompleta: string): boolean {
  const k = claveCompleta.trim().toUpperCase();
  for (const o of ocupadas) if (o.trim().toUpperCase() === k) return true;
  return false;
}

/** Lo que el NT NO tiene (buscado en NT-ventas y en la base el 2026-10-05):
 *  ni máximo de posiciones por prenda, ni regiones incompatibles entre sí.
 *  Se declara para que nadie lo invente. */
export const SIN_REGLA_EN_EL_NT = {
  maximoDePosicionesPorPrenda: null,
  regionesIncompatibles: null,
} as const;

/** Regiones del ERP que la foto no sabe dibujar (de `filasDelErp`). La
 *  pantalla las dice en vez de callarlas: «N lugares del ERP sin vista». */
export function avisoDeRegionesSinVista(regionesSinFila: readonly string[]): string | null {
  const unicas = [...new Set(regionesSinFila.map((r) => r.trim()))].filter(Boolean);
  if (unicas.length === 0) return null;
  return `Sin vista para: ${unicas.join(", ")}`;
}

/** La técnica del pedido (`Eleccion.tipo`, los nombres de la Lista de
 *  Precios OFICIAL) → `IdTipoLogotipo` de `pvuCatTipoLogotipo`. Una técnica
 *  que no se reconoce cae en bordado (el caso del mostrador). */
export function idTipoLogoDeTecnica(tipo: string | null | undefined): number {
  const t = (tipo ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
  if (t.includes("aplicacion")) return TIPO_LOGO.bordadoConAplicacion;
  if (t.includes("dry")) return TIPO_LOGO.bordadoDryAction;
  if (t.startsWith("impreso")) return TIPO_LOGO.impreso;
  if (t.startsWith("vinil")) return TIPO_LOGO.vinil;
  if (t.startsWith("parche")) return TIPO_LOGO.parche;
  if (t.startsWith("gorra")) return TIPO_LOGO.gorra;
  return TIPO_LOGO.bordado;
}

/** El `LogoDelPedido` de UNA elección: la técnica que eligió la colaboradora
 *  y, si el logotipo es uno del cliente en el ERP, su tipo, su «3D» (en
 *  `DescripcionTamanio`) y su giro (UscImagenPrendaPosicion.cs:125-131 y
 *  255-276). Sin elección, `LOGO_POR_OMISION`. */
export function logoDelPedidoDe(
  tipo: string | null | undefined,
  delErp?: { idTipoLogo: number; descripcionTamano: string; girado: boolean } | null,
): LogoDelPedido {
  if (!tipo && !delErp) return LOGO_POR_OMISION;
  return {
    idTipoLogo: delErp && delErp.idTipoLogo > 0 ? delErp.idTipoLogo : idTipoLogoDeTecnica(tipo),
    es3D: Boolean(delErp && /3D/i.test(delErp.descripcionTamano)),
    girado: Boolean(delErp?.girado),
  };
}
