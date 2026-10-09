/* MATRIZ DE COBERTURA · reglas de logotipos del ERP contra la plataforma.
 *
 * Mandato de Diego (2026-10-06): logotipos NUEVOS, NUEVAS SOLICITUDES,
 * logotipos EXISTENTES y SUPERFAST (sólo marcarlo). Cada renglón trae su
 * origen en el ERP (ruta relativa a ~/Documents/NT-ventas, o el SP), dónde
 * vive aquí (archivo + símbolo) y la prueba que lo cubre. `hueco` = el
 * conocimiento/ no alcanza o el dato vive en la base: se declara, no se
 * rellena. La eval `reglas-erp-matriz-logotipos.ts` comprueba que cada
 * archivo, símbolo y prueba citados existan de verdad. */

export type Grupo = "nuevo" | "solicitud" | "existente" | "superfast";
export type Estado = "implementada" | "nueva" | "hueco";

export type ReglaDeLaMatriz = {
  grupo: Grupo;
  regla: string;
  origen: string;
  estado: Estado;
  /** archivo de src/ y símbolo exportado; null en un hueco. */
  donde: { archivo: string; simbolo: string } | null;
  /** eval de evals/datos/ que la cubre; null en un hueco. */
  prueba: string | null;
  /** Para el hueco: qué hace falta para cerrarlo. */
  falta?: string;
};

const I = (
  grupo: Grupo,
  regla: string,
  origen: string,
  archivo: string,
  simbolo: string,
  prueba: string,
  estado: Estado = "implementada",
): ReglaDeLaMatriz => ({ grupo, regla, origen, estado, donde: { archivo, simbolo }, prueba });
const H = (grupo: Grupo, regla: string, origen: string, falta: string): ReglaDeLaMatriz => ({
  grupo,
  regla,
  origen,
  estado: "hueco",
  donde: null,
  prueba: null,
  falta,
});

export const MATRIZ_REGLAS_LOGOTIPOS: readonly ReglaDeLaMatriz[] = [
  /* ── 1. LOGOTIPO NUEVO (alta: Spu_SolLogInsertaNvoLog) ─────────────────── */
  I(
    "nuevo",
    "Los 25 parámetros del alta con su tipo y largo",
    "Spu_SolLogInsertaNvoLog.cs:12-36; contrato-logotipo-nt.md §2",
    "src/lib/alta-nt/contrato.ts",
    "CONTRATO_DEL_ALTA",
    "evals/datos/reglas-alta-nt.ts",
  ),
  I(
    "nuevo",
    "El cliente no puede ser mostrador",
    "AccionesLogotipos.cs:1954-1959",
    "src/lib/alta-nt/contrato.ts",
    "validarAlta",
    "evals/datos/reglas-alta-nt.ts",
  ),
  I(
    "nuevo",
    "Descripción obligatoria, medida, aro conocido, cabe en el aro, tamaño del catálogo, topes de medida, ≤ 12 hilos sin repetir",
    "AccionesLogotipos.cs:1969-2005; UscMarcarPuntos; limites-logo",
    "src/lib/logo-alta.ts",
    "faltaParaSolicitar",
    "evals/datos/reglas-logo-alta.ts",
  ),
  I(
    "nuevo",
    "El servidor vuelve a correr las reglas del ERP sobre la propia alta",
    "contrato-logotipo-nt.md §2",
    "src/lib/alta-nt/entrada.ts",
    "reglasDelServidor",
    "evals/datos/reglas-alta-nt.ts",
  ),
  I(
    "nuevo",
    "Clave de tamaño LG001A/C/B sale de tipo + IdTamaño con precio vigente",
    "Spu_SolLogObtieneTamanoLogo.sql:19-35; AccionesLogotipos.cs:1331-1366",
    "src/lib/clave-tamano.ts",
    "claveDeTamano",
    "evals/datos/reglas-clave-tamano.ts",
  ),
  I(
    "nuevo",
    "Hilos: un renglón por hilo con cve_color (pvcatlogohil)",
    "Spu_SolLogInsertaHilos.sql:19-21; AccionesLogotipos.cs:2058-2061",
    "src/lib/alta-nt/armar.ts",
    "xmlDeHilos",
    "evals/datos/reglas-alta-nt.ts",
  ),
  I(
    "nuevo",
    "Ancho/alto en cm truncados a un decimal como el ERP",
    "medidas-aro (UscMarcarPuntos)",
    "src/lib/alta-nt/armar.ts",
    "cmDelErp",
    "evals/datos/reglas-alta-nt.ts",
  ),
  I(
    "nuevo",
    "Archivo del arte = {cve_sucursal}\\{cve_logo}.jpg",
    "Logotipo.cs:24-27; LogotipoGridItem.cs:19-23",
    "src/lib/alta-nt/contrato.ts",
    "nombreDelArchivo",
    "evals/datos/reglas-alta-nt.ts",
  ),
  I(
    "nuevo",
    "Orden de transacciones: alta (TRAN 1) antes del pedido (TRAN 2); cve_logo alimenta pvPedKitLog.logo",
    "AccionesLogotipos.cs:2040-2100; UscPedidosEdit.cs:1641-1658",
    "src/lib/erp/plan-json.ts",
    "planDelEnvio",
    "evals/datos/reglas-transacciones-del-pedido.ts",
  ),
  I(
    "nuevo",
    "Contacto para autorizar: SMS exige celular ≠ 0 y 10 dígitos y fuera de lista negra; correo no vacío y no interno",
    "AccionesLogotipos.cs:1906-1951",
    "src/lib/erp/contacto-del-alta.ts",
    "faltaDeContacto",
    "evals/datos/reglas-erp-logotipos-faltantes.ts",
    "nueva",
  ),
  H(
    "nuevo",
    "Lista negra de celulares",
    "Spu_ListaNegra (LogosModel.cs:321-324)",
    "Exportación o lectura de Spu_ListaNegra en el bridge; hoy el resultado es «no se sabe».",
  ),
  H(
    "nuevo",
    "Color de ribete (tipo 4) y tipo de vinil (tipo 8) obligatorios",
    "AccionesLogotipos.cs:2008-2027",
    "Catálogos de ribete y de vinil; hoy salen PENDIENTE en alta-nt/armar.ts.",
  ),
  H(
    "nuevo",
    "Agente, tela de muestra, art y xmlPosiciones del alta",
    "contrato-logotipo-nt.md §4",
    "Catálogos de agentes por sucursal, telas, (art, clave) y posiciones por tipo de prenda.",
  ),
  H(
    "nuevo",
    "tipologo y tamano viajan como TEXTO de pantalla",
    "AccionesLogotipos.cs:2040-2056",
    "Textos exactos de los combos del ERP (pvcattipologo / tamaños).",
  ),

  /* ── 2. NUEVA SOLICITUD (digitalización y solicitud al NT) ─────────────── */
  I(
    "solicitud",
    "Unidad de cobro = la clave: una digitalización por logotipo + técnica + tamaño en el pedido",
    "spu_Pedidos_Ins_Upd.sql:422,437-439",
    "src/lib/digitalizacion.ts",
    "cargosDeDigitalizacion",
    "evals/datos/reglas-digitalizacion-v40.ts",
  ),
  I(
    "solicitud",
    "Logotipo con arte nuevo sin digitalización no se levanta (validación dura de la plataforma)",
    "R24; UscVentaMostrador.cs:592-606 (al revés en el ERP)",
    "src/lib/digitalizacion.ts",
    "faltanDigitalizaciones",
    "evals/datos/reglas-digitalizacion-v40.ts",
  ),
  I(
    "solicitud",
    "Tres estados de cobro S / N / vacío (ANTIGUO)",
    "LogosGeneral.cs:44",
    "src/lib/logotipo-catalogo.ts",
    "estadoDeCobro",
    "evals/datos/reglas-logotipo-catalogo.ts",
  ),
  I(
    "solicitud",
    "Tipo de solicitud N / R / M y su fecha",
    "ImpresionLogotipos/DTO/LogotipoItem.cs:56-67",
    "src/lib/logotipo-catalogo.ts",
    "nombreTipoSolicitud",
    "evals/datos/reglas-logotipo-catalogo.ts",
  ),
  I(
    "solicitud",
    "EsDupli: duplicado 1, fotobotón LGF* 2, gorra 3D LG020A 3, normal 0",
    "Spu_solLogObtieneLogos.sql:16",
    "src/lib/erp/digitalizacion-del-nt.ts",
    "esDupliDe",
    "evals/datos/reglas-erp-logotipos-faltantes.ts",
    "nueva",
  ),
  I(
    "solicitud",
    "SKU DIGIT* contra EsDupli (FOTST exige 2, PREFE exige 1, C3DST exige 3, normal prohíbe 3)",
    "UscServicioEdit.cs:337-365; Facturas/UscLogos.cs:126-155",
    "src/lib/erp/digitalizacion-del-nt.ts",
    "skuAdmiteLogo",
    "evals/datos/reglas-erp-logotipos-faltantes.ts",
    "nueva",
  ),
  I(
    "solicitud",
    "Sólo se cobra la digitalización de un logotipo nuevo (Tipo N), de la sucursal y no cobrado",
    "Spu_solLogObtieneLogos.sql:21",
    "src/lib/erp/digitalizacion-del-nt.ts",
    "deudaDeDigitalizacion",
    "evals/datos/reglas-erp-logotipos-faltantes.ts",
    "nueva",
  ),
  I(
    "solicitud",
    "Mantenimiento del catálogo: 12 operaciones, perfiles 1 y 11; incidencia 1/11/18 con ventana",
    "UscLogotipos.cs:62-144, :217-490",
    "src/lib/logotipo-catalogo.ts",
    "puedeEnviarIncidencia",
    "evals/datos/reglas-logotipo-catalogo.ts",
  ),
  I(
    "solicitud",
    "Listo para producción = contorno + ancho > 0 + alto > 0",
    "UscGridLogosSinContorno.cs:53-59",
    "src/lib/logotipo-catalogo.ts",
    "listoParaProducir",
    "evals/datos/reglas-logotipo-catalogo.ts",
  ),
  H(
    "solicitud",
    "Descuento de 50 % a la 2.ª digitalización (partida aparte, umbral $100)",
    "UscPedidosEdit.cs:2286-2308",
    "Decisión de Diego (digitalizacion.md §5 #6): es discrecional en el ERP.",
  ),
  H(
    "solicitud",
    "Monto real de los 4 SKU DIGIT* y mapeo LG012A/LG013A → DIGITALIZACION",
    "IV00108; spu_Pedidos_Ins_Upd.sql:429",
    "SELECT de IV00108 WHERE ITEMNMBR LIKE 'DIGIT%' y decisión de Diego (#5).",
  ),
  H(
    "solicitud",
    "pDigitalizaciones al NT (<Digit><Item logo=…/>)",
    "PedidosCRUDRepository.cs:421-440",
    "Saber si el NT exige la digitalización amarrada al logo; hoy pendiente en pedido-nt/armar.ts.",
  ),
  H(
    "solicitud",
    "Recodificación / modificación (acciones 2, 3, 5, 6, 7)",
    "ListadoSolicitudLogotipos.cs:119-781; Spu_SolLogGeneraRecodificacion",
    "La plataforma sólo da altas nuevas; no hay pantalla ni contrato de esos SP.",
  ),

  /* ── 3. LOGOTIPO EXISTENTE (uso en pedido, spu_pvCatLogotipos_Grd) ────── */
  I(
    "existente",
    "El grid del cliente excluye sólo status C; S sale igual que A",
    "spu_pvCatLogotipos_Grd (base viva)",
    "src/lib/restricciones-logotipo.ts",
    "ESTATUS_QUE_EXCLUYE_EL_GRID",
    "evals/datos/reglas-restricciones-logotipos.ts",
  ),
  I(
    "existente",
    "Aviso de logo existente sin imagen o con tamaño fuera de catálogo (IdTamano 0)",
    "spu_pvCatLogotipos_Grd (ExistePNG, IdTamano)",
    "src/lib/restricciones-logotipo.ts",
    "avisoDeLogoExistente",
    "evals/datos/reglas-restricciones-logotipos.ts",
  ),
  I(
    "existente",
    "Identidad = clave + sucursal; búsqueda sin clave exige sucursal",
    "Spu_PvCatLogotipos_Grd.cs:12-17; UscLogotipos.cs:178-185",
    "src/lib/logotipo-catalogo.ts",
    "faltaParaBuscar",
    "evals/datos/reglas-logotipo-catalogo.ts",
  ),
  I(
    "existente",
    "No se puede elegir un logotipo de otra sucursal",
    "UscLogotipoEdit.cs:724-728",
    "src/lib/medidas-aro.ts",
    "motivoLogoDeOtraSucursal",
    "evals/datos/reglas-medidas-aro.ts",
  ),
  I(
    "existente",
    "Validaciones al aplicar: logo, posición, edición México, propiedad de cliente, tipo×prenda",
    "UscLogotipoEdit.cs:693-756; UscPedidosEdit.cs:932-947",
    "src/lib/personalizacion-partida.ts",
    "faltaParaAplicar",
    "evals/datos/reglas-personalizacion-partida.ts",
  ),
  I(
    "existente",
    "Posición no ocupada en la partida",
    "PedidoItem.cs:1020-1032; UscLogotipoEdit.cs:844",
    "src/lib/personalizacion-partida.ts",
    "posicionOcupada",
    "evals/datos/reglas-personalizacion-partida.ts",
  ),
  I(
    "existente",
    "Lista del bordado: DISTRIBUID con prendas dañadas, la del cliente, si no MENUDEO",
    "UscLogotipoEdit.cs:805-841",
    "src/lib/personalizacion-partida.ts",
    "listaDePreciosDelLogotipo",
    "evals/datos/reglas-personalizacion-partida.ts",
  ),
  I(
    "existente",
    "Ningún bordado sin precio al cerrar",
    "UscPedidosEdit.cs:1602-1607",
    "src/lib/personalizacion-partida.ts",
    "logotiposSinPrecio",
    "evals/datos/reglas-personalizacion-partida.ts",
  ),
  I(
    "existente",
    "XML pLogotipos con POS, Clave = cve_logo, Tamanio = LG00xx",
    "PedidosCRUDRepository.cs:357-391; EditorPedido.cs:2173-2203",
    "src/lib/personalizacion-partida.ts",
    "xmlDeLogotipos",
    "evals/datos/reglas-personalizacion-partida.ts",
  ),
  I(
    "existente",
    "Ruta del arte con la bandera ExistePNG invertida",
    "LogotipoGridItem.cs:19-23",
    "src/lib/logotipo-catalogo.ts",
    "rutaArteLogotipo",
    "evals/datos/reglas-logotipo-catalogo.ts",
  ),
  I(
    "existente",
    "Texto bordado: cabe si (tamaño+espacios)/10 ≤ ancho (13 cm por omisión); letras de sólo inicial mayúscula",
    "Usp_ObtieneCaracteresTextosPrendas (vivo)",
    "src/lib/restricciones-logotipo.ts",
    "textoCabe",
    "evals/datos/reglas-restricciones-logotipos.ts",
  ),
  I(
    "existente",
    "Gorra 3D: mínimo 10 piezas",
    "EditorPedido.cs:3239",
    "src/lib/limites-logo.ts",
    "falta3D",
    "evals/datos/reglas-limites-logo.ts",
  ),
  H(
    "existente",
    "Validación tipo de logo × tipo de prenda",
    "spu_ValTipoLogoXTipoPrenda",
    "La respuesta del SP por bridge; hoy `null` = no se preguntó (personalizacion-partida.ts).",
  ),
  H(
    "existente",
    "Precio del bordado por LG00xx × lista",
    "Spu_LogotiposListaPrecios_Sel",
    "Exportación de precios de bordado (CATALOGO_PRECIOS_BORDADO está vacío, PENDIENTE).",
  ),
  H(
    "existente",
    "Estatus de autorización y AutCliente del logo existente",
    "pvlogoautorizacion",
    "Un SP de lectura en la lista blanca; el grid no lo devuelve.",
  ),
  H(
    "existente",
    "Significado de Girado e IdTamano del renglón",
    "LogotiposRepository.cs:47-50",
    "Ningún código leído los interpreta. (id_personalizado > 0 ya no es hueco: Diego confirmó el 2026-10-08 que es el texto/nombre bordado.)",
  ),

  /* ── 4. SUPERFAST (sólo marcarlo) ──────────────────────────────────────── */
  I(
    "superfast",
    "SuperFast es del pedido: 'S' / 'N' a @pSuperFast",
    "EditorPedido.cs:304, :2048; PedidosCRUDRepository.cs:66; spu_Pedidos_Ins_Upd.sql:63, :985, :1046",
    "src/lib/erp/marca-super-fast.ts",
    "superFastDelPedido",
    "evals/datos/reglas-erp-logotipos-faltantes.ts",
    "nueva",
  ),
  I(
    "superfast",
    "La marca viaja en el plan al NT (pSuperFast)",
    "spu_Pedidos_Ins_Upd.sql:63",
    "src/lib/erp/pedido-nt/armar.ts",
    "armarPedidoNT",
    "evals/datos/reglas-erp-logotipos-faltantes.ts",
    "nueva",
  ),
  I(
    "superfast",
    "Marcado SuperFast, el NT rechaza bordados al precio normal («Favor de actualizar SuperFast»)",
    "spu_Pedidos_Ins_Upd.sql:775-793",
    "src/lib/erp/marca-super-fast.ts",
    "rechazoPorPrecioNormal",
    "evals/datos/reglas-erp-logotipos-faltantes.ts",
    "nueva",
  ),
  I(
    "superfast",
    "Prendas dañadas + SuperFast no se puede grabar",
    "spu_Pedidos_Ins_Upd.sql:368-371",
    "src/lib/erp/super-fast.ts",
    "veredictoSuperFast",
    "evals/datos/reglas-erp-super-fast.ts",
  ),
  I(
    "superfast",
    "Qué tumba el SuperFast: cintas, corte de manga, tamaño 0, propiedad de cliente (salvo EJERCITO/RENO/NORTE), topes BT/IT",
    "EditorPedido.cs:3026-3077 (ValidaSuperFast)",
    "src/lib/erp/super-fast.ts",
    "veredictoSuperFast",
    "evals/datos/reglas-erp-super-fast.ts",
  ),
  H(
    "superfast",
    "Precio SuperFast de bordados y digitalización",
    "pvPrecioSF; CambioListaPrecio.cs:204-215; EditorPedido.cs:3140-3147",
    "SELECT de pvPrecioSF. Por mandato NO se calcula: sin él, un pedido marcado con bordados lo rechaza el NT.",
  ),
  H(
    "superfast",
    "Topes del día y sucursales que ofrecen SuperFast",
    "EditorPedido.cs (BT/IT); configuración de sucursal",
    "TOPES_DEL_DIA y SUCURSALES_CON_SUPER_FAST vacíos en super-fast.ts (PENDIENTE).",
  ),
  H(
    "superfast",
    "≤ 6 000 puntadas y gorra 3D por sucursal",
    "spu_Pedidos_Ins_Upd.sql:742-767",
    "Está COMENTADO (/* :734-768 */) en el checkout; confirmar contra la base viva con OBJECT_DEFINITION.",
  ),
];

export function conteoPorGrupo(): Record<Grupo, Record<Estado, number>> {
  const base = (): Record<Estado, number> => ({ implementada: 0, nueva: 0, hueco: 0 });
  const out: Record<Grupo, Record<Estado, number>> = {
    nuevo: base(),
    solicitud: base(),
    existente: base(),
    superfast: base(),
  };
  for (const r of MATRIZ_REGLAS_LOGOTIPOS) out[r.grupo][r.estado] += 1;
  return out;
}
