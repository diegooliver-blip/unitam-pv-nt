import { z } from "zod";
import { claveValida } from "@/lib/clave-cliente";
import { SUCURSAL_DEL_ENVIO } from "@/lib/erp/hardcodes";
import { agenteDeLaSesion, usuarioDeLaSesion } from "@/lib/erp/identidad";
import { correoCompleto, CP_VALIDO, RFC_MOSTRADOR } from "@/lib/sat";
import type { Pendiente, TipoDePendiente } from "@/lib/erp/pedido-pv/tipos";

/* EL CLIENTE NUEVO, DADO DE ALTA EN EL NT ANTES DE SU PEDIDO.
 *
 * `Usp_InsPedidoPv` NO crea clientes: lee `$.general.cveCte` y lo escribe tal
 * cual en pvpedidos.cve_cte (docs/erp/Usp_InsPedidoPv.v4.5.sql:46,380). Así que
 * un pedido con cliente nuevo necesita, antes, el alta del NT:
 *
 *   EXEC spu_GuardaCliente  (NT-ventas/BD/Stored Procedures/spu_GuardaCliente.sql,
 *   idéntico a la definición viva leída el 2026-10-25 con OBJECT_DEFINITION).
 *
 * Lo que hace el SP, en una transacción (:86-311):
 *   pvCatClientes (:98) · UNITA..RM00101 con PYMTRMID 'CONTADO' y PRCLEVEL
 *   'MENUDEO' fijos (:107-115) · RM00103 (:124) · RM00106 correos (:131-151) ·
 *   z_Pkv_CteHistorico_Insert (:154) · RM00102 dirección 'PRINCIPAL' (:173) ·
 *   SEGURIDAD..pvClienteSAT constancia (:185-199). Devuelve `@error` y `Mensaje`.
 *
 * LA CLAVE NO LA GENERA EL NT: la teclea quien captura (`uiId`,
 * UscClientesEdit.cs:366, letras/números/-/_ :620-633) y el SP la usa tal cual
 * (en mayúsculas, :43). La plataforma la propone y la comprueba
 * (`clave-cliente.ts › sugerirClave`, BloqueCliente.tsx).
 *
 * ¡OJO! Si la clave YA EXISTE, el SP no falla: ACTUALIZA la ficha existente
 * (:202-302, rama Else). El NT lo evita preguntando antes
 * (EditorClientes.cs:353-359 «Ya existe un cliente con clave X»). El bridge
 * hace la misma pregunta antes de ejecutar (`bridge/alta-cliente.ts`).
 *
 * VALORES POR OMISIÓN, los del NT para un cliente nuevo (EditorClientes.cs:190-216):
 *   régimen 616 y uso de CFDI S01 (:199-200) — sin factura es exactamente eso,
 *     y es lo que tienen 103 900 de los clientes XAXX dados de alta desde 2025;
 *   país 'MEXICO' (:213); categoría 8 «Otros» (:216); dirección 'PRINCIPAL' (:202).
 *   @iva vacío → el SP toma TaxSchid y cuentas de pvcatsucursal (:51-52).
 *   Vendedor / usuario: los hardcodes del piloto (AGENTE_FIJO / USUARIO_DEL_ERP).
 *
 * CÓDIGO POSTAL: el NT lo exige siempre (UscClientesEdit.cs:470-474). Con
 * factura es el del cliente. Sin factura (XAXX, público en general) el SAT pide
 * el del lugar de expedición: si la tablet no lo capturó, el bridge pone el de
 * la sucursal (`pvcatsucursal.PaqCodigoPostal`), nunca uno inventado. */

export const SP_ALTA_CLIENTE = "spu_GuardaCliente";

/** Los parámetros de `spu_GuardaCliente`, con sus nombres y largos del SP (:2-31). */
export const AltaClienteNtZ = z.strictObject({
  idcliente: z.string().regex(/^[A-Z0-9_-]{1,15}$/, "clave del NT: letras, números, - y _ (15)"),
  nombre: z.string().trim().min(1).max(500),
  sucursal: z.string().trim().min(1).max(15),
  nomcorto: z.string().max(15),
  contacto: z.string().max(61),
  iva: z.string().max(15),
  calle: z.string().max(61),
  colonia: z.string().max(61),
  municipio: z.string().max(61),
  pais: z.string().max(61),
  ciudad: z.string().max(35),
  estado: z.string().max(29),
  /** Vacío sólo con RFC genérico: el bridge pone el CP de la sucursal. */
  cp: z.string().regex(/^(\d{5})?$/, "código postal de cinco dígitos"),
  tel1: z.string().regex(/^(\d{10})?$/, "teléfono de diez dígitos o vacío"),
  tel2: z.string().max(21),
  fax: z.string().max(21),
  agente: z.string().trim().min(1).max(15),
  ctavta: z.number().int().nullable(),
  ctactovta: z.number().int().nullable(),
  rfc: z.string().regex(/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/, "RFC de 12 o 13 caracteres"),
  susuario: z.string().trim().min(1).max(15),
  usocfdi: z.string().regex(/^[A-Z]\d{2}$/, "clave de uso de CFDI del SAT"),
  correo: z.string().max(81),
  correo2: z.string().max(81),
  observac: z.string().max(3000),
  listaPrecio: z.string().max(20),
  observaciones: z.string(),
  Categoria: z.number().int(),
  Regimen: z.number().int().min(601).max(699),
  Constancia: z.null(),
});
export type AltaClienteNt = z.infer<typeof AltaClienteNtZ>;

/** Lo que el armado necesita del cliente de la solicitud. */
export type ClienteDeLaSolicitud = {
  nombre: string;
  clave: string;
  registrado: boolean;
  rfc: string;
  regimenFiscal: string;
  usoCfdi: string;
  correo: string;
  telefono: string;
};

/** PYMTRMID que el SP le pone a todo cliente nuevo (spu_GuardaCliente.sql:113). */
export const PLAZO_CLIENTE_NUEVO = "CONTADO";
/** Defaults del NT para el alta (EditorClientes.cs:199-216). */
export const REGIMEN_DEL_ALTA = 616;
export const USO_CFDI_DEL_ALTA = "S01";
export const PAIS_DEL_ALTA = "MEXICO";
export const CATEGORIA_DEL_ALTA = 8;

/** La clave con la que el pedido cuelga del cliente: la registrada, o la del
 *  alta si es nuevo y la clave cumple el formato del NT. null = no hay. */
export function claveDelPedido(c: { clave: string; registrado: boolean }): string | null {
  const clave = c.clave.trim();
  if (!clave) return null;
  if (c.registrado) return clave;
  return claveValida(clave) ? clave.toUpperCase() : null;
}

const claveSat = (etiqueta: string): string => (etiqueta.split("·")[0] ?? "").trim().toUpperCase();
const soloDigitos = (s: string) => s.replace(/\D/g, "");
/** El WhatsApp a 10 dígitos: sin lada de país (52 / 521) si viene con ella. */
export function telefonoDelAlta(t: string): string {
  const d = soloDigitos(t);
  if (d.length === 12 && d.startsWith("52")) return d.slice(2);
  if (d.length === 13 && d.startsWith("521")) return d.slice(3);
  return d;
}

/** spValidaRFC (definición viva, 2026-10-25), en puro: fecha y homoclave.
 *  Lo llama `ClientesCRUDRepository.Guardar` antes del SP (:18-21). */
export function validarRfcComoElNt(rfc: string): { ok: true } | { ok: false; motivo: string } {
  const r = rfc.trim().toUpperCase();
  if (r === RFC_MOSTRADOR) return { ok: true };
  const com = r.length === 12 ? 3 : 4; // índice 0-based de @Comz (4 / 5)
  const anio = r.slice(com, com + 2);
  const mes = r.slice(com + 2, com + 4);
  const dia = r.slice(com + 4, com + 6);
  if (!/^\d{2}$/.test(anio))
    return { ok: false, motivo: `El año del RFC (${anio}) no es numérico.` };
  if (!/^\d{2}$/.test(mes) || +mes < 1 || +mes > 12)
    return { ok: false, motivo: `El mes del RFC (${mes}) no es válido (01 a 12).` };
  if (!/^\d{2}$/.test(dia) || +dia < 1 || +dia > 31)
    return { ok: false, motivo: `El día del RFC (${dia}) no es válido (01 a 31).` };
  const ultimo = r.slice(com + 8, com + 9);
  if (!/^[0-9A]$/.test(ultimo))
    return {
      ok: false,
      motivo: "El último carácter de la homoclave del RFC debe ser un número o la letra A.",
    };
  return { ok: true };
}

/** Los parámetros del alta para un cliente nuevo, o null si es registrado.
 *  Cada hueco es un pendiente de captura: con uno, el pedido no sale. */
export function altaDelClienteNuevo(
  c: ClienteDeLaSolicitud,
  codigoPostal: string,
): { datos: AltaClienteNt | null; pendientes: Pendiente[] } {
  const pendientes: Pendiente[] = [];
  if (c.registrado) return { datos: null, pendientes };
  const falta = (campo: string, motivo: string, tipo: TipoDePendiente = "captura") =>
    pendientes.push({ campo: `clienteNuevo.${campo}`, motivo, tipo });

  const clave = claveDelPedido(c);
  if (!clave)
    falta(
      "idcliente",
      c.clave.trim()
        ? `La clave «${c.clave.trim()}» no cabe en el NT: letras, números, - y _, hasta 15.`
        : "El cliente nuevo no tiene clave: el NT la exige para darlo de alta.",
    );
  const nombre = c.nombre.trim().toUpperCase();
  if (!nombre) falta("nombre", "Falta el nombre del cliente.");
  /* TELÉFONO O CORREO, UNO DE LOS DOS (Diego, 2026-11-13). Es la regla del
   * propio ERP para los prospectos: «Capture por lo menos un teléfono o un
   * correo» (UscProspectosEdit.cs:272-277). Un teléfono a medias sigue sin
   * servir; vacío, si hay correo, va vacío. */
  const tel1 = telefonoDelAlta(c.telefono);
  const conCorreo = correoCompleto(c.correo);
  if (tel1.length > 0 && tel1.length !== 10)
    falta("tel1", "El WhatsApp del cliente va con diez dígitos.");
  else if (tel1.length === 0 && !conCorreo)
    falta("tel1", "Falta un contacto del cliente: su WhatsApp o su correo.");

  const rfc = c.rfc.trim().toUpperCase() || RFC_MOSTRADOR;
  const mostrador = rfc === RFC_MOSTRADOR;
  const vr = validarRfcComoElNt(rfc);
  if (!vr.ok) falta("rfc", vr.motivo);

  let regimen = REGIMEN_DEL_ALTA;
  let usocfdi = USO_CFDI_DEL_ALTA;
  const cp = codigoPostal.trim();
  if (!mostrador) {
    const reg = Number(claveSat(c.regimenFiscal));
    if (!(reg >= 601 && reg <= 699)) falta("Regimen", "Falta el régimen fiscal del cliente.");
    else regimen = reg;
    const uso = claveSat(c.usoCfdi);
    if (!/^[A-Z]\d{2}$/.test(uso)) falta("usocfdi", "Falta el uso de CFDI del cliente.");
    else usocfdi = uso;
    if (!CP_VALIDO(cp)) falta("cp", "Para facturar falta el código postal fiscal (5 dígitos).");
  } else if (cp && !CP_VALIDO(cp)) falta("cp", "El código postal debe tener 5 dígitos.");

  if (pendientes.length || !clave) return { datos: null, pendientes };
  const datos: AltaClienteNt = {
    idcliente: clave,
    nombre,
    sucursal: SUCURSAL_DEL_ENVIO,
    nomcorto: "",
    contacto: "",
    iva: "",
    calle: "",
    colonia: "",
    municipio: "",
    pais: PAIS_DEL_ALTA,
    ciudad: "",
    estado: "",
    cp: CP_VALIDO(cp) ? cp : "",
    tel1,
    tel2: "",
    fax: "",
    agente: agenteDeLaSesion(),
    ctavta: null,
    ctactovta: null,
    rfc,
    susuario: usuarioDeLaSesion(),
    usocfdi,
    correo: c.correo.trim(),
    correo2: "",
    observac: "",
    listaPrecio: "",
    observaciones: "",
    Categoria: CATEGORIA_DEL_ALTA,
    Regimen: regimen,
    Constancia: null,
  };
  const p = AltaClienteNtZ.safeParse(datos);
  if (!p.success) {
    for (const i of p.error.issues) falta(String(i.path[0] ?? "?"), i.message, "plataforma");
    return { datos: null, pendientes };
  }
  return { datos: p.data, pendientes };
}
