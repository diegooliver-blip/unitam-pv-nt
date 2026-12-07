/* RESTRICCIONES POR SUCURSAL · leídas del ERP en vivo (2026-10-05).
 *
 * Fuente de cada constante: SELECT de solo lectura sobre `pvcatsucursal`,
 * `UNITA..TX00201`, `pvListaPrecioPla`, `PvuPaqueterias` y el EXEC de
 * `Spu_PlazoEntregaPedido_Lkp` (veredicto de `revisarSoloLectura`: ok).
 * Matriz completa: conocimiento/negocio/restricciones-sucursales.md.
 *
 * Este módulo es el «por sucursal». El «por cliente» vive en
 * `listas-del-cliente.ts` y debe intersectar con `listasDeLaSucursal`.
 */

/* ── IVA · pvcatsucursal.TaxSchid → UNITA..TX00201.TXDTLPCT ────────────────
 * El SP del pedido lo calcula así: `@ivaSuc = tx.TXDTLPCT/100 ... left outer
 * join unita..TX00201 tx on tx.TAXDTLID = suc.TaxSchid` (spu_PedidoPartida_Sel,
 * definición viva). Reparto real: 98 sucursales IVA16VENTAS (16 %), 10
 * IVA08VENTAS (8 %), 1 IVA08VENTAS SUR (8 %), 2 sin TaxSchid. */

/** Las 11 sucursales con esquema de 8 % (TXDTLPCT = 8). */
export const SUCURSALES_IVA_8: Readonly<Record<string, string>> = {
  "2MEXICALI": "IVA08VENTAS",
  "3JUAREZ": "IVA08VENTAS",
  BMEXICALI: "IVA08VENTAS",
  BTIJUANA2: "IVA08VENTAS",
  CDJUAREZ: "IVA08VENTAS",
  JUAREZ2: "IVA08VENTAS",
  PIEDRASNEGRAS: "IVA08VENTAS",
  REYNOSA: "IVA08VENTAS",
  TAPACHULA: "IVA08VENTAS SUR",
  TIJUANA: "IVA08VENTAS",
  TJOTAY: "IVA08VENTAS",
};

/** Sin TaxSchid en el ERP: el SP del NT deja `@ivaSuc` en NULL. Hueco
 *  declarado: la plataforma NO cotiza en ellas. */
export const SUCURSALES_SIN_ESQUEMA_IVA: readonly string[] = ["COATZA2", "RENO2"];

/** Las 98 sucursales con esquema IVA16VENTAS (TXDTLPCT = 16). */
export const SUCURSALES_IVA_16: readonly string[] = (
  "2AGUASCALIENTES,2CANCUN,2COYOACAN,2GUADALUPE,2OAXACA,2SALTILLO,2TOLUCA,2ZAAVIACION," +
  "3GUADALAJARA,3QUERETARO,3SANLUIS,3VERACRUZ,5MONTERREY,ACAPULCO,AGUASCALIENTES,APODACA," +
  "BOCADELRIO,CABOS,CABOS2,CANCUN,CATALOGO,CCHIHUAHUA2,CDCARMEN,CELAYA,CHIHUAHUA,COATZACOALCOS," +
  "COLIMA,COYOACAN,CSALTILLO,CTORREON2,CUAUTITLAN,CUERNAVACA,CULIACAN,DURANGO,ECATEPEC,EJERCITO," +
  "ESCOBEDO,FORTLAUDER,GLEON2,GRANITE,GUADALAJARA,HERMOSILLO,IRAPUATO,IZTACALCO,JGUADALAJARA2," +
  "LEON,MATRIZ,MAZATLAN,MCUAUHTEMOC,MERIDA,MEXICHEM,MOCHIS,MONTERREY,MORELIA,MXCOMPUESTOS," +
  "NAUCALPAN,NEZA,NICOLAS,NLGUADALUPE,NORTE,OAXACA,OBREGON,OUTLET,PACHUCA,PLAYADELCARMEN," +
  "POZARICA,PPUEBLA2,PRUEBAS,PUEBLA,QQUERETARO2,QUERETARO,RENO,RYOBI,SANLUIS,SCRUBS," +
  "SHERMOSILLO2,SNCATARINA,SNMIGUEL,SNPEDRO,SSANLUIS2,TEPIC,TLALNEPANTLA,TLCHAPALA,TLRIOJA," +
  "TOLUCA,TORREON,TUXTLA,VALLARTA,VERACRUZ,VICTORIA,VIHERMOSA2,VILLAHERMOSA,WEBVTALINEA," +
  "XALAPA,XALAPA2,YMERIDA2,ZACATECAS,ZAPOPAN"
).split(",");

/** Tasa de IVA REAL de la sucursal según su esquema del ERP, o `null` si el
 *  ERP no la tiene (sin TaxSchid, o clave que no está en pvcatsucursal). */
export function tasaIvaDelErp(clave: string): number | null {
  const c = clave.trim().toUpperCase();
  if (c in SUCURSALES_IVA_8) return 0.08;
  if (SUCURSALES_IVA_16.includes(c)) return 0.16;
  return null;
}

/** Para el cálculo y para lo que se manda al NT: la tasa que el ERP le tiene
 *  a la sucursal DEL PEDIDO (Diego, 2026-12-07; sustituye su orden del
 *  2026-10-06 de 16 % fijo para todas). 8 % en las 11 de `SUCURSALES_IVA_8`,
 *  16 % en las 98 de `SUCURSALES_IVA_16`.
 *
 *  HUECO DECLARADO: si el ERP no le tiene esquema (COATZA2, RENO2 o una clave
 *  que no está en pvcatsucursal) el SP del NT deja `@ivaSuc` en NULL; aquí se
 *  conserva el 16 % que ya se cobraba en ese caso —el esquema de 98 de 111
 *  sucursales— con `inferida: true`, para que `avisoDeTasa` lo diga en
 *  pantalla. Es una SUPOSICIÓN, no un dato del ERP: la decide una persona. */
export function tasaIvaDeSucursal(clave: string): { tasa: number; inferida: boolean } {
  const t = tasaIvaDelErp(clave);
  return t == null ? { tasa: 0.16, inferida: true } : { tasa: t, inferida: false };
}

/** `pvpedidos.cve_iva` (varchar 2): la tasa en por ciento como texto, «16» u
 *  «8». Es lo que escribe el propio ERP: `cve_iva=@iva100`
 *  (spu_Pedidos_Ins_Upd.sql:932-1000) y «'16' si TAXSCHID contiene 16, si no
 *  '8'» (conocimiento/negocio/transacciones-del-pedido.md, W5 · .sql:293-337).
 *  El esquema (IVA16VENTAS / IVA08VENTAS) NO viaja: lo guarda
 *  pvcatsucursal.TaxSchid. */
export function cveIvaDeSucursal(clave: string): string {
  return String(Math.round(tasaIvaDeSucursal(clave).tasa * 100));
}

/* ── LISTAS DE PRECIOS POR SUCURSAL · spu_ListaPrecio_Lkp (definición viva) ──
 *   if @pSucursal = 'OUTLET' → solo APROMOCION, MENUDEO
 *   elif @pSucursal in pvListaPrecioPla → todas
 *   else → todas menos PLATINO y FLDISTRIBU */
export const SUCURSALES_LISTA_PLATINO: readonly string[] = ["FORTLAUDER", "NLGUADALUPE", "PRUEBAS"];
export const LISTAS_OUTLET: readonly string[] = ["APROMOCION", "MENUDEO"];
export const LISTAS_SOLO_PLATINO: readonly string[] = ["PLATINO", "FLDISTRIBU"];

/** Filtra las listas (PRCLEVEL) que la sucursal puede ofrecer. Lo consume
 *  `listas-del-cliente.ts` como intersección con la regla por cliente. */
export function listasDeLaSucursal(sucursal: string, listas: readonly string[]): string[] {
  const s = sucursal.trim().toUpperCase();
  if (s === "OUTLET") return listas.filter((l) => LISTAS_OUTLET.includes(l));
  if (SUCURSALES_LISTA_PLATINO.includes(s)) return [...listas];
  return listas.filter((l) => !LISTAS_SOLO_PLATINO.includes(l));
}

/* ── ALMACÉN / TIENDA · pvcatsucursal.almacengp (live) ─────────────────── */
export const ALMACEN_DE_SUCURSAL: Readonly<Record<string, string>> = {
  NORTE: "C-NORTE",
  PRUEBAS: "C-PRUEBA",
};

/* ── PAQUETERÍAS · spu_PvuPaqueterias_Lkp (PvuPaqueterias, live) ──────────
 * La paquetería por omisión del pedido es 3 «Entrega Local»
 * (EditorPedido.cs:681). DHL (2) no se permite con flete gratis sin partida
 * (ValidarPaqueteria.cs:57-63). */
export const PAQUETERIAS = [
  { id: 0, nombre: "Estafeta Pruebas" },
  { id: 1, nombre: "Estafeta" },
  { id: 2, nombre: "DHL" },
  { id: 3, nombre: "Entrega Local" },
  { id: 4, nombre: "Inbox" },
  { id: 5, nombre: "Vencedor" },
] as const;
export const PAQUETERIA_POR_OMISION = 3;
export const PAQUETERIA_DHL = 2;

/* ── PLAZOS DE ENTREGA · Spu_PlazoEntregaPedido_Lkp(@pCve_Sucursal) ──────
 * pvCatRelSucFecEnt ⨝ pvCatFecEntrega. `cve_entrega` viaja como
 * `@pCve_Entrega` (PedidosCRUDRepository.cs:29). Varía por sucursal. */
export const PLAZOS_DE_ENTREGA: Readonly<
  Record<string, readonly { clave: string; descripcion: string; dias: number }[]>
> = {
  NORTE: [
    { clave: "01", descripcion: "ENTREGA INMEDIATA", dias: 2 },
    { clave: "02", descripcion: "SURTIDO LOGOTIPO AUTORIZADO", dias: 5 },
    { clave: "03", descripcion: "SURTIDO LOGOTIPO NO AUTORIZADO", dias: 7 },
    { clave: "04", descripcion: "PRODUCCION", dias: 21 },
    { clave: "06", descripcion: "LOGOTIPO RECODIFICADO", dias: 4 },
  ],
  PRUEBAS: [
    { clave: "01", descripcion: "ENTREGA INMEDIATA", dias: 2 },
    { clave: "02", descripcion: "SURTIDO LOGOTIPO AUTORIZADO", dias: 4 },
  ],
};

/* ── PARTIDA DE PAQUETERÍA O AUTORIZACIÓN · ValidarPaqueteria.cs ──────────
 * Sin paquetería elegida → error (:32-36). Si no hay flete gratis ni flete sin
 * cobro, el pedido necesita una partida de paquetería (:77+), salvo que
 * `TienePartidasPaqueteria()` dé true por (a) la contraseña de sucursal
 * (EditorPedido.cs:2558, `Password == PassOrig`, de un solo uso) o (b) cuatro
 * RFC fijos (EditorPedido.cs:2566). La contraseña se valida SOLO en el bridge
 * (POST /erp/autorizar-flete); al navegador sólo llega sí/no. */
/* Los cuatro RFC son datos personales y no se versionan (CLAUDE.md; eval
 * `reglas-sin-rfc-en-el-repo`): aquí sólo vive su huella (`huellaRfc`). Para
 * agregar uno: `npx tsx -e "import {huellaRfc} from './src/lib/erp/sucursales-del-erp'; console.log(huellaRfc('RFC'))"`.
 * La comparación es exacta, como en el NT. */
export const HUELLAS_RFC_EXENTOS_DE_PARTIDA_FLETE: readonly string[] = [
  "1q4wa9sv6wt",
  "an2fn1kjq6",
  "1f0u5si8hmq",
  "ltejs47md5",
];

/** Huella de 53 bits (cyrb53) en base 36: síncrona, igual en navegador y Node. */
export function huellaRfc(rfc: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < rfc.length; i++) {
    const c = rfc.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

export interface EntradaPaqueteria {
  idPaqueteria: number | null;
  tienePartidaPaqueteria: boolean;
  fleteGratis: boolean;
  fleteSinCobro: boolean;
  autorizadoConContrasena: boolean;
  cliente: string | null;
}

/** null = pasa; texto = el motivo, para mostrarlo junto al botón de cerrar. */
export function validarPaqueteria(
  e: EntradaPaqueteria,
  huellasExentas: readonly string[] = HUELLAS_RFC_EXENTOS_DE_PARTIDA_FLETE,
): string | null {
  if (e.idPaqueteria == null) return "Elige la paquetería";
  const tiene =
    e.autorizadoConContrasena ||
    (e.cliente != null && huellasExentas.includes(huellaRfc(e.cliente))) ||
    e.tienePartidaPaqueteria;
  if (e.fleteGratis && !tiene && e.idPaqueteria === PAQUETERIA_DHL)
    return "DHL no aplica con flete gratis";
  if (!e.fleteGratis && !e.fleteSinCobro && !tiene)
    return "Agrega la partida de flete o pide autorización";
  return null;
}

/* ── AUTORIZACIONES ESPECIALES POR SUCURSAL (mapa-erp.md R2) ────────────── */
export const AUTORIZACIONES_POR_SUCURSAL = {
  /** PLATINO en partidas y logos: spu_Pedidos_Ins_Upd :373-380, :725-731. */
  platino: ["FORTLAUDER", "PRUEBAS"],
  /** Distribuidor (prioridad 20) exige RFC autorizado en pvDistRFCs:
   *  spu_pvuClientes_Lkp.sql:39-43. */
  distribuidorConRfc: ["TORREON", "CTORREON2"],
} as const;
