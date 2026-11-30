import type { RegistroDeLlave, Scope } from "./llaves";
import type { Salida } from "./servicio";
import { rutas as rutasClientes } from "./consultas-clientes";
import { rutas as rutasCatalogo } from "./consultas-catalogo";
import { rutas as rutasLogotipos } from "./consultas-logotipos";
import { rutas as rutasEntrega } from "./consultas-entrega";

/* RUTAS DE LA API v1 · tipos fijos del contrato (docs/erp/api-v1-contrato.md).
 *
 * Cada módulo de consultas exporta `export const rutas: Ruta[]`; el router
 * (`bridge/api-v1.ts`) las junta con `registroDeRutas()` y las sirve bajo
 * `/api/v1`. La plantilla usa `:clave` para un segmento variable.
 */

export type Peticion = {
  params: Record<string, string>;
  query: URLSearchParams;
  llave: RegistroDeLlave;
  sucursal: string;
  /** Cuerpo JSON ya leído (sólo rutas `metodo: "POST"`). */
  cuerpo?: unknown;
};

export type Ruta = {
  plantilla: string;
  scope: Scope;
  /** GET por omisión. POST sólo para la imagen del logotipo (Diego 2026-10-08). */
  metodo?: "GET" | "POST";
  ttlMs: number;
  manejar(ctx: Peticion): Promise<unknown>;
};

/** Un manejador puede lanzar esto para contestar un error del contrato
 *  (`400 validacion`, `404 no_encontrado`, …) en vez de un 500. */
export class ErrorDeApi extends Error {
  constructor(
    readonly status: number,
    readonly codigo: string,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

/** Un manejador puede devolver una `Salida` ya armada por `bridge/servicio.ts`
 *  (los alias de lo existente); el router la respeta tal cual. */
export class SalidaDirecta {
  constructor(readonly salida: Salida) {}
}

/** Empareja `/clientes/:clave` con `/clientes/ABC` → `{ clave: "ABC" }`; null si no casa.
 *  Segmentos exactos: `/clientes/:clave` no casa con `/clientes/a/listas`. */
export function emparejar(plantilla: string, path: string): Record<string, string> | null {
  const p = plantilla.split("/").filter(Boolean);
  const r = path.split("/").filter(Boolean);
  if (p.length !== r.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    const seg = p[i] as string;
    const val = r[i] as string;
    if (seg.startsWith(":")) {
      let v: string;
      try {
        v = decodeURIComponent(val);
      } catch {
        return null;
      }
      params[seg.slice(1)] = v;
    } else if (seg !== val) return null;
  }
  return params;
}

/** Todas las rutas de los módulos de consultas, más las que el router agregue
 *  (salud y alias). Plantilla repetida = error al arrancar, no una ruta muda. */
export function registroDeRutas(extra: readonly Ruta[] = []): Ruta[] {
  const todas = [...extra, ...rutasClientes, ...rutasCatalogo, ...rutasLogotipos, ...rutasEntrega];
  const vistas = new Set<string>();
  for (const r of todas) {
    const firma = r.plantilla.replace(/:[^/]+/g, ":");
    if (vistas.has(firma)) throw new Error(`Ruta duplicada en la API v1: ${r.plantilla}`);
    vistas.add(firma);
  }
  return todas;
}
