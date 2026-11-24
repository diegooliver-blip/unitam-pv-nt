import type { PedidoDelErp, PedidoEnLista } from "@/lib/erp/contrato-bridge";

/* HISTORIAL DE PEDIDOS (Diego, 2026-11-24) · lógica pura.
 *
 * Sustituye las cajas «Última compra / Compras anteriores» del catálogo por un
 * panel con la lista TOTAL. La lista sale ligera de Spu_Pedidos_Lkp (folio,
 * fecha, total; la sucursal por la serie) y el detalle de cada pedido
 * (spu_Pedidos_Sel: estatus, partidas, pvPedKitLog, pvPedNombre) se lee al
 * abrirlo. Aquí: buscar, agrupar y resumir; nada de red ni de pantalla. */

export const llaveDe = (p: { serie: string; folio: string }) => `${p.serie}${p.folio}`;

const quitarAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const normal = (s: string) => quitarAcentos(s).toUpperCase().trim();

export const fechaCorta = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "Sin fecha"
    : d.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
};

/** Filtra por folio (con o sin serie), sucursal, año o mes escrito («oct»).
 *  Cada palabra tiene que aparecer; vacío = todos. */
export function filtrarHistorial<T extends PedidoEnLista>(lista: readonly T[], texto: string): T[] {
  const palabras = normal(texto).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return [...lista];
  return lista.filter((p) => {
    const pajar = normal(
      [llaveDe(p), p.folio, p.sucursal, p.fecha.slice(0, 10), fechaCorta(p.fecha)].join(" "),
    );
    return palabras.every((w) => pajar.includes(w));
  });
}

/** Agrupa por año (desc) conservando el orden de la lista (fecha desc). */
export function agruparPorAnio<T extends PedidoEnLista>(
  lista: readonly T[],
): { anio: string; pedidos: T[] }[] {
  const grupos: { anio: string; pedidos: T[] }[] = [];
  for (const p of lista) {
    const anio = /^\d{4}/.test(p.fecha) ? p.fecha.slice(0, 4) : "Sin fecha";
    const g = grupos.find((x) => x.anio === anio);
    if (g) g.pedidos.push(p);
    else grupos.push({ anio, pedidos: [p] });
  }
  return grupos;
}

/** Mismo criterio que el bridge (`esPrendaDelPedido`): clase PT_ que no sea
 *  CONCEPT. Digitalización, flete y servicios no son prendas. */
export const esPrenda = (clase: string) => /^PT_/.test(clase) && clase !== "PT_CONCEPT";

export type LogoDelResumen = {
  logo: string;
  descripcion: string;
  posiciones: string[];
  piezas: number;
};

export type ResumenDelPedido = {
  prendas: number;
  piezas: number;
  logos: LogoDelResumen[];
  /** Renglones de texto bordado (pvPedNombre), sin repetir. */
  textos: string[];
  servicios: { descripcion: string; cantidad: number }[];
  /** true/false = el ERP lo dijo; null = no lo trae. */
  fast: boolean | null;
  cancelado: boolean;
};

export function resumirPedido(p: PedidoDelErp): ResumenDelPedido {
  const prendas = p.partidas.filter((x) => esPrenda(x.clase));
  const logos = new Map<string, LogoDelResumen>();
  const textos = new Set<string>();
  for (const x of prendas) {
    for (const l of x.logos) {
      const k = l.logo || l.descripcion;
      const r = logos.get(k) ?? {
        logo: l.logo,
        descripcion: l.descripcion,
        posiciones: [],
        piezas: 0,
      };
      const pos = l.descripcionPosicion || l.posicion;
      if (pos && !r.posiciones.includes(pos)) r.posiciones.push(pos);
      r.piezas += x.cantidad;
      logos.set(k, r);
    }
    for (const t of x.textos) {
      const s = t.renglones.map((r) => r.texto).join(" / ");
      if (s) textos.add(s);
    }
  }
  return {
    prendas: prendas.length,
    piezas: prendas.reduce((a, x) => a + x.cantidad, 0),
    logos: [...logos.values()],
    textos: [...textos],
    servicios: p.partidas
      .filter((x) => !esPrenda(x.clase))
      .map((x) => ({ descripcion: x.descripcion || x.clave, cantidad: x.cantidad })),
    fast: p.paquete == null ? null : p.paquete.trim().toUpperCase() === "S",
    cancelado: /cancel/i.test(p.estatus),
  };
}

/** El tono del estatus del ERP (Pvcatestatus) para la píldora. Texto tal cual;
 *  sólo se elige el color. */
export function tonoDeEstatus(estatus: string): "cancelado" | "cerrado" | "abierto" | "sin-dato" {
  const e = normal(estatus);
  if (!e) return "sin-dato";
  if (/CANCEL/.test(e)) return "cancelado";
  if (/ENTREG|FACTUR|SURTID|PAGAD|CERRAD/.test(e)) return "cerrado";
  return "abierto";
}
