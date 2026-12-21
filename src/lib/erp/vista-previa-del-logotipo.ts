import { z } from "zod";
import { CATALOGO_PARA_BUSCAR, irisDeCveColor, nombreDelHilo } from "@/lib/catalogo-hilos";

/* VISTA PREVIA DEL LOGOTIPO · la lógica pura (comentario 5 de sucursal, 2026-12-21).
 *
 * Tocar un logotipo del buscador ya no lo elige: abre su vista previa, y es el
 * botón «Utilizar este logotipo» el que lo elige. Aquí se decide QUÉ se enseña:
 * sólo lo que el ERP trajo. Un dato que no vino no sale ni vacío ni inventado.
 * En «Enseñar al cliente» sólo viajan el logotipo y su nombre (decisión G-10):
 * ni estatus, ni sucursal, ni clave. */

/** Lo mínimo para abrir la vista previa; el resto llega del renglón o de la ficha. */
export type LogoEnVistaPrevia = {
  clave: string;
  nombre: string;
  /** La sucursal dueña si el renglón ya la trae. */
  dueña?: string | null;
  tipoLogo?: string | null;
  tipoAlta?: string | null;
  estatus?: string | null;
  fechaAlta?: string | null;
};

/** Lo que se lee de la ficha del bridge (`/erp/logotipos/:clave/recodificacion`). */
export const FichaParaLaVistaPrevia = z
  .object({
    cveSucursal: z.string(),
    estatus: z.string(),
    tipoLogo: z.string(),
    tipoAlta: z.string(),
    fechaOriginal: z.string().nullable(),
    logoRecod: z.string().nullable(),
    anchoCm: z.number().nullable(),
    altoCm: z.number().nullable(),
    origenDeLaMedida: z.string().nullable(),
    tamano: z.string(),
    cveTamano: z.string(),
  })
  .partial();
export type FichaParaLaVistaPrevia = z.infer<typeof FichaParaLaVistaPrevia>;

/** Renglón de `GET /erp/logotipos/:clave/hilos` (`pvcatlogohil`). */
export const HiloDelLogotipo = z.object({
  num: z.number(),
  cveColor: z.string(),
  cveSucursal: z.string().optional(),
});
export type HiloDelLogotipo = z.infer<typeof HiloDelLogotipo>;

export type HiloALaVista = {
  num: number;
  /** Lo que se lee: la clave IRIS si el cruce la conoce; si no, la del ERP. */
  clave: string;
  /** Nombre y color sólo cuando el catálogo de hilos los tiene. */
  nombre: string | null;
  rgb: string | null;
};

const limpio = (v: string | null | undefined) => (v ?? "").trim();

/** Los hilos del ERP con el nombre y el color del catálogo cuando existen. */
export function hilosALaVista(
  hilos: readonly HiloDelLogotipo[] | null | undefined,
): HiloALaVista[] {
  const vistos = new Set<string>();
  const out: HiloALaVista[] = [];
  for (const h of [...(hilos ?? [])].sort((a, b) => a.num - b.num)) {
    const cve = limpio(h.cveColor);
    if (!cve || vistos.has(cve)) continue;
    vistos.add(cve);
    const iris = irisDeCveColor(cve);
    const del = iris ? CATALOGO_PARA_BUSCAR.find((x) => x.clave === iris) : undefined;
    out.push({
      num: h.num,
      clave: iris ?? cve,
      nombre: del ? nombreDelHilo(del) : null,
      rgb: del?.rgb ? del.rgb : null,
    });
  }
  return out;
}

const ORIGEN_DE_LA_MEDIDA: Record<string, string> = {
  "observ2-xy": "medida capturada por Diseño",
  "observ2-texto": "medida leída de la observación de Diseño",
  catalogo: "medida del catálogo de logotipos",
};

export type DatoDeLaVistaPrevia = {
  id:
    | "clave"
    | "nombre"
    | "tecnica"
    | "tamano"
    | "medida"
    | "estatus"
    | "fecha"
    | "sucursal"
    | "recodificado";
  etiqueta: string;
  valor: string;
  /** De dónde salió, cuando importa decirlo (la medida). */
  nota?: string;
};

/** Datos que nunca se le enseñan al cliente. */
export const DATOS_INTERNOS: readonly DatoDeLaVistaPrevia["id"][] = [
  "clave",
  "tecnica",
  "tamano",
  "medida",
  "estatus",
  "fecha",
  "sucursal",
  "recodificado",
];

const ESTATUS_DEL_ERP = new Set(["Solicitado", "Autorizado", "Cancelado"]);
const cm = (n: number) => (Math.round(n * 10) / 10).toFixed(1);

/** Los datos que se enseñan, en orden. La clave siempre; lo demás sólo si vino. */
export function datosDeLaVistaPrevia(
  logo: LogoEnVistaPrevia,
  ficha: FichaParaLaVistaPrevia | null,
  opciones: { paraElCliente?: boolean } = {},
): DatoDeLaVistaPrevia[] {
  const out: DatoDeLaVistaPrevia[] = [];
  const nombre = limpio(logo.nombre);
  if (opciones.paraElCliente) {
    if (nombre) out.push({ id: "nombre", etiqueta: "Nombre", valor: nombre });
    return out;
  }
  out.push({ id: "clave", etiqueta: "Clave", valor: limpio(logo.clave).toUpperCase() });
  if (nombre) out.push({ id: "nombre", etiqueta: "Nombre", valor: nombre });

  const tecnica = limpio(ficha?.tipoLogo) || limpio(logo.tipoLogo);
  if (tecnica && tecnica !== ".") out.push({ id: "tecnica", etiqueta: "Técnica", valor: tecnica });

  const tamano = limpio(ficha?.tamano);
  const cveTamano = limpio(ficha?.cveTamano).toUpperCase();
  if (tamano || cveTamano)
    out.push({
      id: "tamano",
      etiqueta: "Tamaño",
      valor: tamano && cveTamano ? `${tamano} · ${cveTamano}` : tamano || cveTamano,
    });

  const ancho = ficha?.anchoCm;
  const alto = ficha?.altoCm;
  if (typeof ancho === "number" && typeof alto === "number" && ancho > 0 && alto > 0) {
    const nota = ORIGEN_DE_LA_MEDIDA[limpio(ficha?.origenDeLaMedida)];
    out.push({
      id: "medida",
      etiqueta: "Medidas",
      valor: `${cm(ancho)} × ${cm(alto)} cm`,
      ...(nota ? { nota } : {}),
    });
  }

  const estatus = limpio(ficha?.estatus) || limpio(logo.estatus);
  if (ESTATUS_DEL_ERP.has(estatus))
    out.push({ id: "estatus", etiqueta: "Autorización", valor: estatus });

  const fecha = limpio(logo.fechaAlta) || limpio(ficha?.fechaOriginal);
  if (fecha) out.push({ id: "fecha", etiqueta: "Fecha de alta", valor: fecha });

  const sucursal = (limpio(ficha?.cveSucursal) || limpio(logo.dueña)).toUpperCase();
  if (sucursal) out.push({ id: "sucursal", etiqueta: "Sucursal", valor: sucursal });

  const raiz = limpio(ficha?.logoRecod).toUpperCase();
  const tipoAlta = (limpio(ficha?.tipoAlta) || limpio(logo.tipoAlta)).toUpperCase();
  if (raiz || tipoAlta === "R")
    out.push({
      id: "recodificado",
      etiqueta: "Recodificado",
      valor: raiz ? `Sí, del logotipo ${raiz}` : "Sí",
    });
  return out;
}

/** Anterior (−1) o siguiente (+1) sin salirse: en los extremos se queda. */
export function vecinoEnLaLista(indice: number, total: number, paso: -1 | 1): number {
  if (total <= 0) return 0;
  return Math.min(total - 1, Math.max(0, indice + paso));
}
export const hayAnterior = (indice: number) => indice > 0;
export const haySiguiente = (indice: number, total: number) => indice < total - 1;

/** Cuánto hay que deslizar (px) para pasar de logotipo, y los topes del zoom. */
export const UMBRAL_DE_DESLIZAR_PX = 56;
export const ZOOM_MINIMO = 1;
export const ZOOM_MAXIMO = 5;
export const acotarZoom = (z: number) => Math.min(ZOOM_MAXIMO, Math.max(ZOOM_MINIMO, z));

/** ¿El gesto de un dedo pasa de logotipo? Sólo sin zoom y más horizontal que vertical. */
export function pasoDelGesto(dx: number, dy: number, zoom: number): -1 | 1 | 0 {
  if (zoom > 1.02 || Math.abs(dx) < UMBRAL_DE_DESLIZAR_PX || Math.abs(dx) < Math.abs(dy) * 1.2)
    return 0;
  return dx < 0 ? 1 : -1;
}

/* ── Lo que se manda al bridge: las mismas reglas que valida `consultas-logotipos.ts` ── */
export const MAX_PALABRAS = 5;
export const MAX_LETRAS = 15;

/** Lo escrito, listo para `/erp/logotipos/buscar`: sin comodines, a lo más 5
 *  palabras de 15 letras (lo que sobra se recorta aquí para no recibir un 400). */
export function terminoParaElBridge(q: string): string {
  return q
    .replace(/[%_[\]]/g, " ")
    .trim()
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, MAX_PALABRAS)
    .map((p) => p.slice(0, MAX_LETRAS))
    .join(" ");
}

export const ETIQUETA_UTILIZAR = "Utilizar este logotipo";
export const ETIQUETA_SIN_PEDIDO = "Editar / Recodificar";
export const AVISO_SIN_PEDIDO =
  "El ajuste sin pedido se manda como solicitud de logotipo: pendiente de que Sistemas instale ese procedimiento.";
