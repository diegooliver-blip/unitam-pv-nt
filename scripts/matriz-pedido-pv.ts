import { readFileSync, writeFileSync } from "node:fs";
import { armarPedidoPv } from "@/lib/erp/pedido-pv/armar";
import { JsonPedidoPvZ } from "@/lib/erp/pedido-pv/tipos";
import { llaveDeLogo } from "@/lib/erp/pedido-nt/armar";
import type { EntradaDelAlta } from "@/lib/alta-nt/armar";
import { MODELO, registroDe } from "../evals/datos/fixture-pedido-pv";

/* MATRIZ DE LAS 68 COLUMNAS DE DIEGO → docs/erp/matriz-columnas-pedido-pv.json
 *
 *   npx tsx scripts/matriz-pedido-pv.ts
 *
 * Las 68 columnas son las VERDES de «Mapeo columnas1.xlsx» (Diego, «¿Mapear
 * desde app? Sí»); la lista de abajo es esa selección, nada más. El ESTADO no
 * se escribe a mano: sale de correr `armarPedidoPv` sobre el pedido sintético
 * de las evals (logo nuevo + existencias) y de leer la definición del SP
 * (`docs/erp/Usp_InsPedidoPv.vivo.sql`, la viva del 2026-10-08):
 *   viaja        la plataforma lo arma (no null) y el SP lee esa llave
 *   pendiente    el SP lo lee, pero la plataforma lo deja null o con Pendiente
 *   falta-en-sp  el SP no lee esa llave (o la toma de otro lado)
 * Y aparte, `bloqueSp`: activo o comentado (hoy 2.1–2.6 están comentados). */

type Col = { tabla: string; columna: string; nota?: string };
const VERDES: Col[] = [
  ...[
    "cve_cte",
    "agente",
    "ancho",
    "alto",
    "qgenera",
    "cve_sucursal",
    "tamano",
    "cve_tamano",
    "codigo_digit",
  ].map((c) => ({ tabla: "pvcatlogotipos", columna: c })),
  { tabla: "pvcatlogstatus", columna: "Sucursal" },
  { tabla: "pvlogoautorizacion", columna: "Sucursal" },
  { tabla: "pvlogoautorizacion", columna: "Celular" },
  { tabla: "pvlogoautorizacion", columna: "Correo" },
  { tabla: "pvlogoobserv", columna: "cve_sucursal" },
  ...[
    "cve_sucursal",
    "cve_cte",
    "agente",
    "mc",
    "qgenera",
    "plazo",
    "subtotal",
    "iva",
    "total",
    "cve_lp",
    "facturado",
    "monto_apartado",
  ].map((c) => ({ tabla: "pvpedidos", columna: c })),
  ...[
    "cve_sucursal",
    "clave",
    "talla",
    "cantidad",
    "preciou",
    "cve_lp",
    "xsurtir",
    "cant_almpt",
  ].map((c) => ({ tabla: "pvpedmod", columna: c })),
  ...[
    "cve_sucursal",
    "clave",
    "cantidad",
    "cve_lp",
    "preciou",
    "total",
    "cve_logotipo",
    "cve_posic",
    "cve_linea",
    "cve_sublinea",
  ].map((c) => ({ tabla: "pvPedKitLog", columna: c })),
  ...[
    "cve_sucursal",
    "nombre",
    "depto",
    "cve_colorn",
    "cve_letran",
    "cve_colord",
    "cve_letrad",
    "texto3",
    "cve_colort3",
    "cve_letrat3",
  ].map((c) => ({ tabla: "pvpednombre", columna: c })),
  ...[
    "cve_sucursal",
    "codigo_postal",
    "DDireccion1",
    "DDireccion2",
    "DNumExterior",
    "DNumInterior",
    "DCiudad",
    "DColonia",
    "DEstado",
    "Telefono",
    "Celular",
    "AtencionA",
    "Sucursal",
  ].map((c) => ({ tabla: "pvpedobserv", columna: c })),
  { tabla: "pvpeddigit", columna: "cve_sucursal" },
];

/* ── Lo que arma la plataforma ── */
const reg = await registroDe(true);
const b = reg.solicitud.partidas[0]!.renglones[0]!.bordados[0]!;
const alta: EntradaDelAlta = {
  descripcion: "Logo de prueba",
  cliente: { clave: "C000123", esMostrador: false },
  sucursal: "PRUEBAS",
  usuario: "JBARRIOS",
  tecnica: "Bordado",
  tipo: 1,
  anchoCm: 5.75,
  altoCm: 5.6,
  aro: 1,
  vertices: [],
  segmentos: [],
  hilos: [{ clave: "1160", nombre: "", rgb: [0, 0, 0] }] as EntradaDelAlta["hilos"],
  hilosDeCatalogoDemo: false,
  claveTamano: "LG001A",
  celular: "833 123 4567",
  correo: "compras@empresa-ejemplo.com",
  imagen: null,
  tela: { cve_tipotela: "TEALG100BORUARE", art: "BLCSML0A2238D" },
  llaveDeLogo: llaveDeLogo(b),
};
const r = armarPedidoPv(
  { registro: reg, altas: [alta] },
  { existenciasAlmPt: { [`${MODELO}40`]: 5, [`${MODELO}44`]: 9, [`${MODELO}46`]: 9 } },
);
const j = r.json as unknown as Record<string, unknown>;

/** De dónde sale la columna en el JSON: [sección, llave]. Las tablas del logo
 *  toman sucursal/cliente/agente del nodo `general`. */
function origen(c: Col): { ruta: string; valor: unknown } {
  const general = j.general as Record<string, unknown>;
  const primero = (k: string) => {
    const v = j[k];
    return (Array.isArray(v) ? v[0] : v) as Record<string, unknown> | undefined;
  };
  if (
    c.tabla === "pvcatlogotipos" &&
    ["cve_cte", "agente", "qgenera", "cve_sucursal"].includes(c.columna)
  )
    return { ruta: `general.${c.columna}`, valor: general[c.columna] };
  if (
    ["pvcatlogstatus", "pvlogoautorizacion", "pvlogoobserv"].includes(c.tabla) &&
    /sucursal/i.test(c.columna)
  )
    return { ruta: "general.cve_sucursal", valor: general.cve_sucursal };
  if (c.tabla === "pvlogoautorizacion") {
    const a = (
      primero("pvcatlogotipos")?.pvlogoautorizacion as Record<string, unknown>[] | undefined
    )?.[0];
    return { ruta: `pvcatlogotipos[].pvlogoautorizacion[].${c.columna}`, valor: a?.[c.columna] };
  }
  const fila = primero(c.tabla);
  const arreglo = Array.isArray(j[c.tabla]);
  return { ruta: `${c.tabla}${arreglo ? "[]" : ""}.${c.columna}`, valor: fila?.[c.columna] };
}

/* ── Lo que lee el SP ── */
const sp = readFileSync("docs/erp/Usp_InsPedidoPv.vivo.sql", "utf8");
const lineas = sp.split(/\r?\n/);
const BLOQUE: Record<string, string> = {
  pvpedidos: "2.1",
  pvpedobserv: "2.2",
  pvpedmod: "2.3",
  pvPedKitLog: "2.4",
  pvpednombre: "2.5",
  pvpeddigit: "2.6",
};
function leeElSp(c: Col, ruta: string): { lee: boolean; activo: boolean; linea: number | null } {
  const llave = ruta.split(".").pop()!;
  const seccion = ruta.split(/[.[]/)[0]!;
  const patron =
    seccion === "general"
      ? `$.general.${llave}`
      : c.tabla === "pvlogoautorizacion"
        ? `'$.${llave}'`
        : BLOQUE[c.tabla]
          ? null
          : `'$.${llave}'`;
  let desde = 0;
  let hasta = lineas.length;
  if (BLOQUE[c.tabla]) {
    desde = lineas.findIndex((l) => l.includes(`${BLOQUE[c.tabla]} `));
    const sig = lineas.findIndex((l, i) => i > desde && /-- 2\.\d |COMMIT TRAN/.test(l));
    hasta = sig < 0 ? lineas.length : sig;
  }
  for (let i = desde; i < hasta; i++) {
    const l = lineas[i]!;
    const ok = patron
      ? l.includes(patron)
      : l.includes(`$.${c.tabla}.${llave}'`) || l.includes(`'$.${llave}'`);
    if (ok) return { lee: true, activo: !l.trim().startsWith("--"), linea: i + 1 };
  }
  return { lee: false, activo: false, linea: null };
}

function enElContrato(c: Col): boolean {
  const forma = JsonPedidoPvZ.shape[c.tabla as keyof typeof JsonPedidoPvZ.shape] as unknown as {
    unwrap?: () => unknown;
    element?: { shape: Record<string, unknown> };
    shape?: Record<string, unknown>;
  };
  if (!forma) return false;
  const base = (forma.unwrap ? forma.unwrap() : forma) as typeof forma;
  const campos = base.element?.shape ?? base.shape ?? {};
  return c.columna in campos;
}

const pendientesPorCampo = new Set(r.pendientes.map((p) => p.campo));
const filas = VERDES.map((c) => {
  const o = origen(c);
  const s = leeElSp(c, o.ruta);
  const campo = `${c.tabla}.${c.columna}`;
  /* Sin renglón en el pedido sintético (no lleva texto ni domicilio): manda
   * el contrato Zod de la sección. `facturado` va null por decisión de Diego. */
  const sinRenglon = o.valor === undefined && enElContrato(c);
  const nullDecidido = campo === "pvpedidos.facturado";
  const estado = !s.lee
    ? "falta-en-sp"
    : pendientesPorCampo.has(campo) || (o.valor == null && !sinRenglon && !nullDecidido)
      ? "pendiente"
      : "viaja";
  return {
    tabla: c.tabla,
    columna: c.columna,
    enLaPlataforma: o.ruta,
    estado,
    bloqueSp: s.lee ? (s.activo ? "activo" : "comentado") : null,
    lineaSp: s.linea,
    motivo:
      estado === "pendiente"
        ? (r.pendientes.find((p) => p.campo === campo)?.motivo ?? "la plataforma lo deja null")
        : estado === "falta-en-sp"
          ? "Usp_InsPedidoPv no lee esa llave del JSON"
          : null,
  };
});

const cuenta = (e: string) => filas.filter((f) => f.estado === e).length;
const salida = {
  generado: "scripts/matriz-pedido-pv.ts (no editar a mano)",
  fuente:
    "Mapeo columnas1.xlsx (verdes de Diego) + armarPedidoPv sobre el pedido sintético + Usp_InsPedidoPv.vivo.sql",
  total: filas.length,
  viaja: cuenta("viaja"),
  pendiente: cuenta("pendiente"),
  faltaEnSp: cuenta("falta-en-sp"),
  bloquesComentados: filas.filter((f) => f.bloqueSp === "comentado").length,
  filas,
};
writeFileSync("docs/erp/matriz-columnas-pedido-pv.json", `${JSON.stringify(salida, null, 2)}\n`);
console.log(
  `68 verdes → ${salida.total}: viaja ${salida.viaja} · pendiente ${salida.pendiente} · falta en el SP ${salida.faltaEnSp} · en bloque comentado ${salida.bloquesComentados}`,
);
