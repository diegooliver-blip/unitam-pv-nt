/* ENTREGA A DOMICILIO · reglas del ERP para pvpedobserv (Diego, 2026-10-06).
 *
 * Módulo puro: sin React, sin red. Cada regla cita de dónde salió.
 *   SP  = spu_Pedidos_Ins_Upd, texto de la BASE VIVA leído el 2026-10-06
 *         (sys.sql_modules; sus números de línea difieren del .sql del SVN).
 *   UCE = NT-ventas/Unitam.UI/Pedidos/UscComentariosEdit.cs
 *   PD  = NT-ventas/Unitam.Core/Pedidos/Models/PedidoDireccion.cs
 *   PCR = NT-ventas/Unitam.Repositories/Pedidos/PedidosCRUDRepository.cs
 *
 * Qué manda la app (Excel de Diego, columnas verdes de pvpedobserv):
 * codigo_postal, DDireccion1, DDireccion2, DNumExterior, DNumInterior, DCiudad,
 * DColonia, DEstado, Telefono, Celular, AtencionA y Sucursal (fija). Las rojas
 * (serie, folio, observaciones, dir_entrega, Id_Paqueteria) «las pone el SP»:
 * serie/folio sí (SP:932-1000); Id_Paqueteria y dir_entrega en realidad llegan
 * como parámetro (@pId_Paqueteria, @pDir_entrega, SP:1082-1085), así que la app
 * manda 3 y la dirección con el formato exacto del ERP (PD:32-89).
 */
import type { Entrega } from "@/lib/calculo";
import { sucursalDelEnvio } from "@/lib/erp/identidad";

/* ── Constantes ───────────────────────────────────────────────────────── */

/** pvuPaqueterias (base viva 2026-10-06): 3 = «Entrega Local». Excel de Diego:
 *  Id_Paqueteria = '3'. Es la paquetería de 1.32 M de los 1.64 M renglones de
 *  pvpedobserv. Catálogo completo en datos-reales/negocio/paqueterias-del-erp.json. */
export const ID_PAQUETERIA_ENTREGA_LOCAL = 3;

/** Sucursal de la columna pvpedobserv.Sucursal (@pSucursalEnvia, SP:54,
 *  SP:1085). Excel de Diego: «hardcodeado desde app» = `SUCURSAL_DEL_ENVIO`
 *  (hardcodes.ts, PRUEBAS). El ERP de escritorio manda "" cuando la sucursal
 *  elegida es la de la sesión o la paquetería no es 3 (UCE:284-291); aquí
 *  manda Diego. */
export const sucursalDelEnvioLocal = (): string => sucursalDelEnvio();

/** Largos de los PARÁMETROS del SP (SP:31-44), que mandan sobre las columnas
 *  de pvpedobserv (más anchas: DDireccion1 140, AtencionA 100): SQL Server
 *  trunca en silencio al parámetro, así que el tope real es éste. */
export const LARGOS = {
  codigoPostal: 10, // @pCodigoPostal varchar(10)  SP:32
  calle: 30, //        @pCalle1 varchar(30)        SP:33
  calle2: 50, //       @pCalle2 varchar(50)        SP:34
  numExt: 10, //       @pNumExt varchar(10)        SP:35
  numInt: 10, //       @pNumInt varchar(10)        SP:36
  municipio: 50, //    @pCiudad varchar(50)        SP:37
  colonia: 50, //      @pColonia varchar(50)       SP:38
  estado: 50, //       @pEstado varchar(50)        SP:39
  telefono: 20, //     @pTelefono varchar(20)      SP:40
  celular: 20, //      @pCelular varchar(20)       SP:41
  atencionA: 30, //    @pAtencionA varchar(30)     SP:42; además UCE:392-395
} as const;

/** UCE:385-390: Calle1 + Calle2 + NumExt no pasan de 45 caracteres (la guía
 *  de la paquetería no imprime más). */
export const MAX_CALLE_Y_NUMERO = 45;

/** UCE:115-146 (`llenaEstadoMx`), idéntico a CatGuiasEstados de la base. */
export const ESTADOS_DEL_ERP: readonly string[] = [
  "AGUASCALIENTES",
  "BAJA CALIFORNIA",
  "BAJA CALIFORNIA SUR",
  "CAMPECHE",
  "COAHUILA",
  "COLIMA",
  "CHIAPAS",
  "CHIHUAHUA",
  "CIUDAD DE MEXICO",
  "DURANGO",
  "GUANAJUATO",
  "GUERRERO",
  "HIDALGO",
  "JALISCO",
  "ESTADO DE MEXICO",
  "MICHOACAN",
  "MORELOS",
  "NAYARIT",
  "NUEVO LEON",
  "OAXACA",
  "PUEBLA",
  "QUERETARO",
  "QUINTANA ROO",
  "SAN LUIS POTOSI",
  "SINALOA",
  "SONORA",
  "TABASCO",
  "TAMAULIPAS",
  "TLAXCALA",
  "VERACRUZ",
  "YUCATAN",
  "ZACATECAS",
];

/** Campos obligatorios con paquetería ≠ 3 (UCE:302-355). Con Entrega Local el
 *  ERP no los exige; DECISIÓN DE DIEGO (2026-10-06): en «a domicilio» la app
 *  los exige todos, porque la vendedora lleva el pedido a esa dirección. */
export const OBLIGATORIOS = [
  ["atencionA", "a quién se entrega (Atención a)"], // UCE:304
  ["calle", "la calle"], // UCE:309
  ["codigoPostal", "el código postal"], // UCE:314
  ["colonia", "la colonia"], // UCE:319
  ["estado", "el estado"], // UCE:324
  ["municipio", "el municipio o ciudad"], // UCE:329
  ["numExt", "el número exterior"], // UCE:334
  ["telefono", "el teléfono"], // UCE:346
  ["celular", "el celular"], // UCE:351
] as const;

export type CampoDomicilio = keyof typeof LARGOS;

export type FaltaEnvio = { campo: CampoDomicilio | "estadoCp"; que: string };

/* ── Catálogo de códigos postales (pvuCodigosPostales) ─────────────────── */

export type InfoCp = { estado: string; municipio: string; ciudad: string; colonias: string[] };
export type ConsultaCp = (cp: string) => InfoCp | null;

let consultaRegistrada: ConsultaCp | null = null;
/** La pantalla carga datos-reales/derivados/codigos-postales-erp.json bajo
 *  demanda (3.4 MB, no va en el bundle principal) y lo registra aquí. Sin
 *  catálogo cargado, el CP se valida sólo por forma, y se dice. */
export function registrarCatalogoCp(c: ConsultaCp | null): void {
  consultaRegistrada = c;
}
export function hayCatalogoCp(): boolean {
  return consultaRegistrada !== null;
}
/** Consulta con el catálogo registrado; null si no hay catálogo o no existe. */
export function consultarCp(cp: string): InfoCp | null {
  return consultaRegistrada ? consultaRegistrada(cp.trim().padStart(5, "0")) : null;
}

type CatalogoCompacto = {
  estados: string[];
  municipios: string[];
  ciudades: string[];
  codigos: Record<string, [number, number, number, string[], number]>;
};
/** Arma la consulta desde el JSON compacto de pvuCodigosPostales. */
export function consultaDesdeCatalogo(cat: CatalogoCompacto): ConsultaCp {
  return (cp) => {
    const r = cat.codigos[cp];
    if (!r) return null;
    return {
      estado: estadoDelErp(cat.estados[r[0]] ?? ""),
      municipio: cat.municipios[r[1]] ?? "",
      ciudad: cat.ciudades[r[2]] ?? "",
      colonias: r[3],
    };
  };
}

/** Nombre Sepomex («Coahuila de Zaragoza», «México») → nombre del ERP
 *  («COAHUILA», «ESTADO DE MEXICO»). Mayúsculas y sin acentos (UCE:368). */
export function estadoDelErp(nombre: string): string {
  const n = nombre.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().trim();
  if (n === "MEXICO") return "ESTADO DE MEXICO";
  if (n.startsWith("COAHUILA")) return "COAHUILA";
  if (n.startsWith("MICHOACAN")) return "MICHOACAN";
  if (n.startsWith("VERACRUZ")) return "VERACRUZ";
  return n;
}

/* ── Reglas ────────────────────────────────────────────────────────────── */

const vacio = (s: string | undefined) => !String(s ?? "").trim();
const TELEFONO = /^[0-9 +()-]*$/;

/** Teléfono y celular de pvpedobserv: sólo dígitos y exactamente 10 (número
 *  nacional; Diego, pedido por Usp_InsPedidoPv 2026-10-08). Se aceptan los
 *  separadores de captura («833-123-4567», «(833) 123 4567») y se quitan; null
 *  si no quedan 10 dígitos o trae letras. */
export function telefonoDelErp(s: string | undefined): string | null {
  const t = String(s ?? "").trim();
  if (!TELEFONO.test(t)) return null;
  const d = t.replace(/\D/g, "");
  return d.length === 10 ? d : null;
}

/** Colonia normalizada para compararla con pvuCodigosPostales: sin acentos,
 *  mayúsculas, sin el prefijo «COL.»/«COL » (PD:57-65) y espacios colapsados. */
export function normalizarColonia(c: string): string {
  return c
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .trim()
    .replace(/^COL(ONIA)?\.?\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** ¿La colonia pertenece al CP? (pvuCodigosPostales trae sus colonias). */
export function coloniaDelCp(colonia: string, info: Pick<InfoCp, "colonias">): boolean {
  const n = normalizarColonia(colonia);
  return info.colonias.some((c) => normalizarColonia(c) === n);
}

/** UCE:375-383: CP de 5 caracteres; en CIUDAD DE MEXICO también de 4 (el
 *  cero a la izquierda perdido). La app además exige que sean dígitos. */
export function cpConForma(cp: string, estado: string): boolean {
  const c = cp.trim();
  if (!/^\d+$/.test(c)) return false;
  return estadoDelErp(estado) === "CIUDAD DE MEXICO"
    ? c.length === 4 || c.length === 5
    : c.length === 5;
}

/** Revisa el domicilio de una entrega. Vacío = listo para el NT. En TIENDA no
 *  hay nada que revisar (el plan manda los campos vacíos). */
export function faltasDeEnvio(
  e: Entrega,
  consulta: ConsultaCp | null = consultaRegistrada,
): FaltaEnvio[] {
  if (e.tipo !== "DOMICILIO") return [];
  const out: FaltaEnvio[] = [];
  const valor = (k: CampoDomicilio): string => String((e as Record<string, unknown>)[k] ?? "");

  for (const [k, que] of OBLIGATORIOS) if (vacio(valor(k))) out.push({ campo: k, que });

  for (const k of Object.keys(LARGOS) as CampoDomicilio[]) {
    if (valor(k).trim().length > LARGOS[k])
      out.push({ campo: k, que: `${etiqueta(k)} de máximo ${LARGOS[k]} caracteres` });
  }

  const largoDireccion = (valor("calle") + valor("calle2") + valor("numExt")).length;
  if (largoDireccion > MAX_CALLE_Y_NUMERO)
    out.push({
      campo: "calle",
      que: `calle y número de máximo ${MAX_CALLE_Y_NUMERO} caracteres juntos (hoy ${largoDireccion})`,
    });

  const estado = estadoDelErp(valor("estado"));
  if (!vacio(estado) && !ESTADOS_DEL_ERP.includes(estado))
    out.push({ campo: "estado", que: "un estado de la lista del ERP" });

  const cp = valor("codigoPostal").trim();
  if (cp && !cpConForma(cp, estado))
    out.push({ campo: "codigoPostal", que: "un código postal de cinco dígitos" });
  else if (cp && consulta) {
    const info = consulta(cp.padStart(5, "0"));
    if (!info)
      out.push({
        campo: "codigoPostal",
        que: `un código postal que exista (el ${cp} no está en el catálogo del ERP)`,
      });
    else {
      if (info.estado && estado && info.estado !== estado)
        out.push({
          campo: "estadoCp",
          que: `que el estado coincida con el código postal (el ${cp} es de ${info.estado})`,
        });
      const colonia = valor("colonia");
      if (!vacio(colonia) && info.colonias.length > 0 && !coloniaDelCp(colonia, info))
        out.push({
          campo: "colonia",
          que: `una colonia del código postal ${cp} (${info.colonias.slice(0, 5).join(", ")}${info.colonias.length > 5 ? "…" : ""})`,
        });
    }
  }

  for (const k of ["telefono", "celular"] as const)
    if (!vacio(valor(k)) && !telefonoDelErp(valor(k)))
      out.push({
        campo: k,
        que: TELEFONO.test(valor(k))
          ? `${etiqueta(k)} de 10 dígitos`
          : `${etiqueta(k)} sólo con números`,
      });

  return out;
}

export function etiqueta(k: CampoDomicilio): string {
  return {
    codigoPostal: "el código postal",
    calle: "la calle",
    calle2: "la segunda línea",
    numExt: "el número exterior",
    numInt: "el número interior",
    municipio: "el municipio",
    colonia: "la colonia",
    estado: "el estado",
    telefono: "el teléfono",
    celular: "el celular",
    atencionA: "«Atención a»",
  }[k];
}

/** Una línea por falta, para la lista del botón final (cierre.ts). */
export function motivosDeEnvio(f: readonly FaltaEnvio[]): string[] {
  return f.map((x) => `Envío a domicilio: falta ${x.que}.`);
}

/** pvpedobserv.dir_entrega con el formato EXACTO de PedidoDireccion.ToString()
 *  (PD:32-89): «Calle Calle2 NumExt NumInt COL Colonia C.P. 89000. Ciudad,
 *  Estado.»; quita el prefijo «COL »/«COL. » de la colonia (PD:57-65). */
export function direccionDelErp(e: Entrega): string {
  const t = (s: string | undefined) => String(s ?? "").trim();
  let sb = "";
  if (t(e.calle)) sb += t(e.calle);
  if (t(e.calle2)) sb += ` ${t(e.calle2)}`;
  if (t(e.numExt)) sb += ` ${t(e.numExt)}`;
  if (t(e.numInt)) sb += ` ${t(e.numInt)}`;
  if (t(e.colonia)) {
    let col = t(e.colonia);
    if (col.toUpperCase().startsWith("COL. ")) col = col.slice(5);
    else if (col.toUpperCase().startsWith("COL ")) col = col.slice(4);
    sb += ` COL ${col}`;
  }
  if (t(e.codigoPostal)) sb += ` C.P. ${t(e.codigoPostal)}.`;
  const ciudad = t(e.municipio);
  const estado = t(e.estado);
  if (ciudad && estado) sb += ` ${ciudad}, ${estado}.`;
  else if (ciudad) sb += ` ${ciudad}.`;
  else if (estado) sb += ` ${estado}.`;
  return sb;
}

/** @pRecogeEnSucural = Direccion.TipoEnvio: «S» recoge en sucursal (uiCheckRS),
 *  «N» se le entrega al cliente (uiCheckEC) (UCE:281-282, PCR:68). OJO: el SP
 *  IGNORA el parámetro: graba su variable local, 'S' por omisión (SP:165) y
 *  'N' sólo si la sucursal es de EnvioDirecto y (EnvioDirecto='S' o paquetería
 *  ≠ 3) (SP:1057-1061). PRUEBAS y NORTE son EnvioDirecto=1; con paquetería 3
 *  el renglón queda 'S'. Se manda igual, por fidelidad al C#. */
export function recogeEnSucursal(e: Pick<Entrega, "tipo">): "S" | "N" {
  return e.tipo === "DOMICILIO" ? "N" : "S";
}

/** Fletes con Entrega Local = 0 (UCE:216-218 y :466-470): sin caja de
 *  paquetería no hay flete. El costo con otra paquetería depende del peso por
 *  SKU y de pvPaqueteriaPeso (UCE:495-514), que la app no usa: hueco declarado,
 *  no aplica mientras la paquetería sea 3. */
export function fletesCalculados(idPaqueteria: number): number | null {
  return idPaqueteria === ID_PAQUETERIA_ENTREGA_LOCAL ? 0 : null;
}

/** pvpedidos.id_direccion lo calcula el SP al final (SP:1342-1379) y NO es una
 *  dirección: BO = con logotipo, BC = logotipo y cinta, DE = sin logotipo,
 *  EC = sin logotipo con cinta. La app no lo manda; se replica para mostrarlo. */
export function idDireccionDelPedido(
  hayLogo: boolean,
  hayCinta: boolean,
): "BO" | "BC" | "DE" | "EC" {
  if (hayLogo) return hayCinta ? "BC" : "BO";
  return hayCinta ? "EC" : "DE";
}

/** Cobertura «Ocurre» (pvCPAreaRemota.ocurre=1) sólo rechaza con Estafeta
 *  (SP:919-923) y Estafeta/Inbox en pantalla (UCE:430-439). Con Entrega Local
 *  no aplica; si algún día cambia la paquetería, hay que consultarla. */
export const APLICA_COBERTURA_OCURRE = (idPaqueteria: number) =>
  idPaqueteria === 1 || idPaqueteria === 4;

/** Precarga del domicilio de envío desde el del cliente: sólo llena lo vacío,
 *  nunca pisa lo que la colaboradora ya corrigió. */
export function precargarDesdeCliente(
  e: Entrega,
  cliente: Partial<
    Pick<
      Entrega,
      | "calle"
      | "numExt"
      | "numInt"
      | "colonia"
      | "codigoPostal"
      | "municipio"
      | "estado"
      | "atencionA"
      | "telefono"
      | "celular"
    >
  >,
): Partial<Entrega> {
  const out: Partial<Entrega> = {};
  for (const [k, v] of Object.entries(cliente) as [keyof typeof cliente, string | undefined][]) {
    if (v && vacio((e as unknown as Record<string, string | undefined>)[k]))
      (out as Record<string, string>)[k] = v;
  }
  return out;
}
