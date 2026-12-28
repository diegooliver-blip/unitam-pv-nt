import type { ExistenciaEnSucursal } from "@/lib/erp/api-v1/catalogo";

/* EXISTENCIAS A NIVEL NACIONAL (comentario 8 de Diego, 2026-12-28):
 * «una tablita súper bonita y bien estructurada para ver a nivel nacional
 * dónde está la prenda que busca … estas son las sucursales con disponibilidad
 * de esa prenda».
 *
 * Fuente, toda del ERP:
 *  - `GET /existencias/:sku13`  ← Spu_ExistenciaxSuc (resultado 1): por SKU de 15
 *    y almacén de sucursal, existencia − asignado − traspasos A/E1 pendientes;
 *    0 si la sucursal está en conteo físico (`bridge/consultas-catalogo.ts`).
 *  - `GET /sucursales/contacto` ← pvcatsucursal.telefono1/2.
 *  - `GET /sucursales/ubicacion`← pvcatsucursal.ciudadyedo (bridge 2026-12-28; un
 *    bridge sin la ruta contesta 404 y la columna dice «sin dato del ERP»).
 *
 * Orden: la sucursal propia arriba (aunque no tenga), luego de más a menos
 * disponible en la talla elegida (o en total), y por nombre al empatar.
 * Lo que el ERP no mandó viaja `null`, nunca se rellena. */

export type ContactoNacional = {
  clave: string;
  nombre: string;
  telefono1: string | null;
  telefono2: string | null;
};
export type UbicacionNacional = { clave: string; ciudad: string | null };

export type FilaNacional = {
  clave: string;
  nombre: string;
  /** «Tampico, Tamaulipas». `null` = el ERP no la tiene (o el bridge no la manda). */
  ciudad: string | null;
  telefonos: string[];
  /** Disponible por talla (2 caracteres del SKU), sin negativos. */
  porTalla: Record<string, number>;
  /** Suma de todas las tallas. */
  total: number;
  /** Disponible de la talla filtrada (= total si no hay filtro). */
  enFoco: number;
  enConteo: boolean;
  propia: boolean;
};

export type TablaNacional = {
  sku13: string;
  /** Tallas con alguna existencia en el país, en el orden del catálogo. */
  tallas: string[];
  talla: string | null;
  filas: FilaNacional[];
  /** Sucursales (sin contar la propia) con disponibilidad > 0 en el foco. */
  conDisponibilidad: number;
  totalNacional: number;
  /** ¿Se supo la ciudad de alguna? false = la ruta no contestó. */
  hayCiudades: boolean;
};

const TALLA = (sku: string) => sku.slice(13, 15).trim();

/** «C.P. 89359 Tampico,Tamaulipas, México» → «Tampico, Tamaulipas».
 *  Basura de captura («XXXXXXXX», vacío) → null. */
export function limpiarCiudad(v: string | null | undefined): string | null {
  if (!v) return null;
  let s = v.replace(/C\.?\s*P\.?\s*\d{4,5}/i, "").trim();
  s = s.replace(/[,\s]*M[eé]xico\.?\s*$/i, "").trim();
  s = s.replace(/^[,.\s]+|[,.\s]+$/g, "");
  s = s.replace(/\s*,\s*/g, ", ").replace(/\s{2,}/g, " ");
  if (!/[a-záéíóúñ]/i.test(s) || /^(.)\1{3,}$/i.test(s.replace(/\s/g, ""))) return null;
  return s.slice(0, 60);
}

export function tablaNacional(e: {
  sku13: string;
  filas: readonly ExistenciaEnSucursal[];
  contactos: readonly ContactoNacional[] | null;
  ubicaciones: readonly UbicacionNacional[] | null;
  sucursalPropia: string | null;
  talla?: string | null;
  ordenDeTalla?: (t: string) => number | undefined;
}): TablaNacional {
  const propia = e.sucursalPropia?.trim().toUpperCase() ?? null;
  const talla = e.talla?.trim() || null;
  const por = new Map<string, FilaNacional>();
  const tallas = new Set<string>();
  const contacto = new Map((e.contactos ?? []).map((c) => [c.clave.trim().toUpperCase(), c]));
  const ubic = new Map(
    (e.ubicaciones ?? []).map((u) => [u.clave.trim().toUpperCase(), limpiarCiudad(u.ciudad)]),
  );
  const fila = (clave: string, nombre: string): FilaNacional => {
    const k = clave.trim().toUpperCase();
    const hecha = por.get(k);
    if (hecha) return hecha;
    const c = contacto.get(k);
    const nueva: FilaNacional = {
      clave: k,
      nombre: (nombre || c?.nombre || k).trim(),
      ciudad: ubic.get(k) ?? null,
      telefonos: [c?.telefono1, c?.telefono2].filter((t): t is string => Boolean(t)),
      porTalla: {},
      total: 0,
      enFoco: 0,
      enConteo: false,
      propia: k === propia,
    };
    por.set(k, nueva);
    return nueva;
  };
  for (const f of e.filas) {
    if (f.sku.slice(0, 13) !== e.sku13) continue;
    const t = TALLA(f.sku);
    const d = Math.max(0, f.disponible);
    const s = fila(f.sucursal, f.nombreSucursal);
    s.enConteo ||= f.enConteo;
    if (d <= 0) continue;
    tallas.add(t);
    s.porTalla[t] = (s.porTalla[t] ?? 0) + d;
    s.total += d;
  }
  /* La propia siempre aparece, aunque el ERP no la traiga (no tiene existencia). */
  if (propia && !por.has(propia)) fila(propia, contacto.get(propia)?.nombre ?? propia);
  for (const s of por.values()) s.enFoco = talla ? (s.porTalla[talla] ?? 0) : s.total;

  const orden = e.ordenDeTalla ?? (() => undefined);
  const listaTallas = [...tallas].sort(
    (a, b) => (orden(a) ?? 999) - (orden(b) ?? 999) || a.localeCompare(b),
  );
  const filas = [...por.values()]
    .filter((s) => s.propia || s.enFoco > 0)
    .sort(
      (a, b) =>
        Number(b.propia) - Number(a.propia) ||
        b.enFoco - a.enFoco ||
        a.nombre.localeCompare(b.nombre, "es"),
    );
  return {
    sku13: e.sku13,
    tallas: listaTallas,
    talla,
    filas,
    conDisponibilidad: filas.filter((s) => !s.propia && s.enFoco > 0).length,
    totalNacional: filas.reduce((n, s) => n + s.enFoco, 0),
    hayCiudades: [...ubic.values()].some(Boolean),
  };
}

/* SOLICITAR TRASPASO · AÚN NO SE INTEGRA (Diego, 2026-12-28: «ESO de la
 * comunicación entre tiendas y la solicitud de traspaso AÚN NO se integra,
 * sólo dejarlo indicado para el futuro»). Diseño: docs/futuro/traspasos-entre-sucursales.md. */
export const TRASPASO_INTEGRADO = false as const;

/** El aviso que le llegará a la sucursal destino (texto de Diego). */
export function avisoDeTraspaso(persona: string, sucursalQuePide: string): string {
  return `Hola ${persona}, la sucursal ${sucursalQuePide} está solicitando un traspaso, favor de revisar la solicitud en el ERP.`;
}
