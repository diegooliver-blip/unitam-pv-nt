import type { DomicilioDelCliente, FichaClienteDelErp } from "./contrato-bridge";
import { REGIMENES } from "@/lib/sat";
import { nombrePropio } from "@/lib/nombre-propio";

/* RECONOCER AL CLIENTE ANTES DE ARMAR EL PEDIDO (Diego, 2026-12-28).
 *
 * «Búsqueda de cliente: quiero que se agregue dónde fue registrado el cliente,
 * el nombre de la sucursal; también, al encontrar al cliente, que jale más
 * información: información fiscal tipo código postal, direcciones registradas,
 * etc., para que las compañeras en sucursal puedan ver si ese sí es su cliente
 * o no, antes de armar el pedido.»
 *
 * DE DÓNDE SALE CADA DATO (leído en vivo, sólo SELECT, 2026-12-28):
 *  · Sucursal del alta: `RM00101.SALSTERR`. `spu_GuardaCliente` la escribe con
 *    la `@sucursal` de quien registra y su rama de edición no la vuelve a tocar
 *    en RM00101. El nombre, `pvcatsucursal.sucursal`.
 *  · Fecha del alta: `RM00101.CREATDDT`.
 *  · RFC: `RM00101.TXRGNNUM` (el de la ficha; la búsqueda NO lo indexa).
 *  · C.P. fiscal: `RM00101.ZIP` (el `@cp` del alta, domicilio PRINCIPAL).
 *  · Régimen: `pvcatclientes.regimen` (0 = sin capturar).
 *  · Direcciones: `RM00102` (PRINCIPAL + las de `spu_DireccionCliente_Ins`).
 *
 * Aquí sólo se decide CÓMO SE DICE: un dato que el ERP no trae se escribe
 * «Sin dato en el ERP», nunca se rellena; si la ficha no se pudo leer, se dice
 * eso y no «sin dato» (sería afirmar que el ERP no lo tiene). */

export const SIN_DATO = "Sin dato en el ERP";
export const SIN_CONSULTAR = "No pude consultarlo en el ERP";

type Sucursal = { clave: string; nombre: string | null } | null | undefined;

/** El nombre legible de la sucursal: «Norte» y no «NORTE»; sin nombre en el
 *  catálogo, la clave tal cual; `null` del ERP → «Sin dato en el ERP»;
 *  `undefined` (la fuente no la consulta) → `null`, para no pintar nada. */
export function textoDeSucursal(s: Sucursal): string | null {
  if (s === undefined) return null;
  if (s === null || !s.clave.trim()) return SIN_DATO;
  const nombre = s.nombre?.trim();
  return nombre ? nombrePropio(nombre) : s.clave.trim().toUpperCase();
}

/** «2019-03-07» → «7 mar 2019». Lo que no es fecha → null. */
export function fechaCorta(iso: string | null | undefined): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso?.trim() ?? "");
  if (!m) return null;
  const meses = [
    "ene",
    "feb",
    "mar",
    "abr",
    "may",
    "jun",
    "jul",
    "ago",
    "sep",
    "oct",
    "nov",
    "dic",
  ];
  const mes = meses[Number(m[2]) - 1];
  const anio = Number(m[1]);
  /* GP pone 1900-01-01 cuando no hay fecha. */
  if (!mes || anio < 1990) return null;
  return `${Number(m[3])} ${mes} ${anio}`;
}

/** «612» → «612 · Actividades Empresariales y…»; clave fuera del
 *  catálogo vigente → la clave con aviso; vacío → «Sin dato en el ERP». */
export function textoDeRegimen(clave: string | null | undefined): string {
  const c = clave?.trim() ?? "";
  if (!c || c === "0") return SIN_DATO;
  const r = REGIMENES.find((x) => x.clave === c);
  return r ? `${r.clave} · ${r.nombre}` : `${c} · fuera del catálogo vigente del SAT`;
}

export type DomicilioVisto = {
  alias: string;
  principal: boolean;
  /** «Calle 1 #2, Col. Centro». */
  renglon1: string;
  /** «Tampico, Tamaulipas · C.P. 89000». */
  renglon2: string;
  /** Sucursal que capturó la dirección, legible; null si no viene. */
  sucursal: string | null;
};

const unir = (partes: (string | null | undefined)[], sep: string) =>
  partes
    .map((p) => p?.trim() ?? "")
    .filter(Boolean)
    .join(sep);

/** El C.P. sólo si son 5 dígitos (GP guarda char con relleno). */
function cp(v: string | null | undefined): string | null {
  const t = (v ?? "").replace(/\s/g, "");
  return /^\d{4,5}$/.test(t) ? t.padStart(5, "0") : t || null;
}

export function domicilioVisto(d: DomicilioDelCliente): DomicilioVisto {
  const colonia = d.colonia.trim();
  const ciudad = d.ciudad.trim() || d.municipio.trim();
  const codigo = cp(d.codigoPostal);
  const renglon1 = unir(
    [d.calle, colonia ? `Col. ${colonia.replace(/^COL\.?\s+/i, "")}` : ""],
    ", ",
  );
  const renglon2 = unir([unir([ciudad, d.estado], ", "), codigo ? `C.P. ${codigo}` : ""], " · ");
  return {
    alias: d.alias.trim() || "Sin alias",
    principal: d.alias.trim().toUpperCase() === "PRINCIPAL",
    renglon1: renglon1 || "Sin calle registrada",
    renglon2: renglon2 || SIN_DATO,
    sucursal:
      d.sucursal || d.sucursalNombre
        ? textoDeSucursal({ clave: d.sucursal ?? "", nombre: d.sucursalNombre })
        : null,
  };
}

export type ReconocimientoDelCliente = {
  sucursal: string;
  desde: string | null;
  rfc: string;
  codigoPostal: string;
  regimen: string;
  /** null = no se pudieron leer (o la fuente no las consulta). */
  domicilios: DomicilioVisto[] | null;
  masDomicilios: boolean;
};

/** La ficha del ERP → lo que la tarjeta enseña para reconocer al cliente. */
export function reconocerCliente(f: FichaClienteDelErp): ReconocimientoDelCliente {
  return {
    sucursal: textoDeSucursal(f.sucursalAlta ?? null) ?? SIN_DATO,
    desde: fechaCorta(f.fechaAlta),
    rfc: f.rfc?.trim().toUpperCase() || SIN_DATO,
    codigoPostal: cp(f.codigoPostalFiscal ?? f.direccion?.codigoPostal) ?? SIN_DATO,
    regimen: textoDeRegimen(f.regimen),
    domicilios: f.domicilios ? f.domicilios.map(domicilioVisto) : null,
    masDomicilios: f.masDomicilios === true,
  };
}
