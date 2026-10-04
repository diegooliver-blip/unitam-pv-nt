import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import {
  ArticuloDelErp,
  ClienteDelErp,
  ProductoDelErp,
  ReglaDeMangas,
  SaludDelErp,
  SucursalDelErp,
  respuesta,
} from "@/lib/erp/contrato-bridge";
import { SUCURSAL_DE_CONSULTA } from "@/lib/erp/hardcodes";
import {
  adaptarArticulo,
  adaptarCliente,
  adaptarClienteSel,
  adaptarProducto,
  adaptarReglaDeMangas,
  adaptarSucursales,
  tablaCon,
} from "./adaptadores";
import { ErrorDeGuarda, ErrorDeParametro, ErrorDeRed, type Ejecutor } from "./sql";

/* EL SERVICIO DEL BRIDGE (v41 · 7-A) · un manejador por endpoint.
 *
 * Camino de cada respuesta: caché → SP (vía el ejecutor: SQL o simulado) →
 * adaptador → envoltura `respuesta(...)` del contrato → Zod → sale. Si el ERP
 * no responde, la última respuesta buena del disco (`snapshot`) con aviso; si
 * no hay, 503. Si una fila llega torcida, 502 con el campo exacto: el bridge
 * no manda nada que no cumpla el contrato.
 *
 * Los clientes NO se guardan en snapshot: son datos personales y no deben
 * quedar en disco (CLAUDE.md, «Datos personales fuera del repo»).
 */

export interface Salida {
  status: number;
  cuerpo: unknown;
  /** Va en el encabezado `X-Erp-Aviso` (p. ej. «sirviendo snapshot»). */
  aviso: string | null;
}

export class ErrorDeContrato extends Error {}

/** Mensaje claro de un fallo de Zod: «datos[0].sku: Expected string…». */
export function explicarZod(e: z.ZodError): string {
  return e.issues
    .slice(0, 5)
    .map((i) => `${i.path.join(".") || "(raíz)"}: ${i.message}`)
    .join("; ");
}

const MIN = 60_000;
export const TTL = { catalogo: 10 * MIN, clientes: MIN, articulo: 15_000 } as const;

const NO_DISPONIBLE = "ERP no disponible (¿VPN conectada?)";

interface Opciones {
  ejecutor: Ejecutor;
  simulado: boolean;
  dirSnapshot: string;
  ahora?: () => Date;
}

export function crearServicio(op: Opciones) {
  const ahora = op.ahora ?? (() => new Date());
  const cache = new Map<string, { vence: number; valor: unknown }>();
  const origen = op.simulado ? "simulado" : "vivo";

  function rutaSnapshot(clave: string) {
    return join(op.dirSnapshot, `${clave.replace(/[^\w.-]+/g, "_")}.json`);
  }
  function guardarSnapshot(clave: string, valor: unknown) {
    try {
      mkdirSync(op.dirSnapshot, { recursive: true });
      const ruta = rutaSnapshot(clave);
      writeFileSync(`${ruta}.tmp`, JSON.stringify(valor));
      renameSync(`${ruta}.tmp`, ruta);
    } catch (e) {
      console.error(`[bridge] no se pudo guardar el snapshot ${clave}: ${(e as Error).message}`);
    }
  }
  function leerSnapshot(clave: string): unknown | null {
    const ruta = rutaSnapshot(clave);
    if (!existsSync(ruta)) return null;
    try {
      return JSON.parse(readFileSync(ruta, "utf8"));
    } catch {
      return null;
    }
  }

  async function servir<T extends z.ZodTypeAny>(
    clave: string,
    ttl: number,
    conSnapshot: boolean,
    esquema: T,
    obtener: () => Promise<z.input<T>>,
  ): Promise<Salida> {
    const previo = cache.get(clave);
    if (previo && previo.vence > Date.now())
      return { status: 200, cuerpo: previo.valor, aviso: null };

    const sobre = respuesta(esquema);
    try {
      const datos = await obtener();
      const r = sobre.safeParse({ datos, origen, al: ahora().toISOString() });
      if (!r.success) throw new ErrorDeContrato(explicarZod(r.error));
      cache.set(clave, { vence: Date.now() + ttl, valor: r.data });
      if (conSnapshot && !op.simulado) guardarSnapshot(clave, r.data);
      return { status: 200, cuerpo: r.data, aviso: null };
    } catch (e) {
      if (e instanceof ErrorDeParametro)
        return { status: 400, cuerpo: { error: e.message }, aviso: null };
      if (e instanceof ErrorDeContrato) {
        console.error(`[bridge] ${clave}: respuesta fuera de contrato: ${e.message}`);
        return {
          status: 502,
          cuerpo: { error: `El ERP devolvió datos fuera del contrato: ${e.message}` },
          aviso: null,
        };
      }
      if (e instanceof ErrorDeGuarda) {
        return { status: 500, cuerpo: { error: e.message }, aviso: null };
      }
      // Red, credenciales o SQL caído: el snapshot, si lo hay.
      const snap = conSnapshot ? leerSnapshot(clave) : null;
      const valido = snap ? sobre.safeParse(snap) : null;
      if (valido?.success) {
        const datosSnap = valido.data as { al: string };
        const aviso = `${NO_DISPONIBLE}: se sirve la última copia buena, del ${datosSnap.al}`;
        return { status: 200, cuerpo: { ...(valido.data as object), origen: "snapshot" }, aviso };
      }
      const detalle =
        e instanceof ErrorDeRed ? "" : " (error del servidor SQL; ver el log del bridge)";
      return { status: 503, cuerpo: { error: `${NO_DISPONIBLE}${detalle}` }, aviso: NO_DISPONIBLE };
    }
  }

  const productos = () =>
    servir("productos", TTL.catalogo, true, z.array(ProductoDelErp), async () => {
      const rs = await op.ejecutor.ejecutar("spu_Productos_Pedidos_Grd", { Modulo: 0 });
      return tablaCon(rs, "SKUaux").map(adaptarProducto);
    });

  return {
    cache,
    /** Expuesto para las pruebas del camino Zod → 502. */
    servir,

    async salud(): Promise<Salida> {
      const inicio = Date.now();
      let version: string | null = null;
      let aviso: string | null = null;
      try {
        version = await op.ejecutor.version();
      } catch (e) {
        aviso =
          e instanceof ErrorDeRed ? NO_DISPONIBLE : `${NO_DISPONIBLE}: ${(e as Error).message}`;
      }
      const sql = version !== null;
      const desdeSnapshot = !sql && existsSync(op.dirSnapshot);
      const datos = SaludDelErp.parse({
        ok: sql,
        sql,
        version,
        latenciaMs: sql ? Date.now() - inicio : null,
        desdeSnapshot,
        revisado: ahora().toISOString(),
        aviso: aviso ?? (op.simulado ? "Modo simulado: datos de ejemplo, no del ERP" : null),
      });
      const cuerpo = respuesta(SaludDelErp).parse({ datos, origen, al: ahora().toISOString() });
      return { status: 200, cuerpo, aviso };
    },

    clientes(q: string, clave?: string): Promise<Salida> {
      if (clave) {
        return servir(`cliente-${clave}`, TTL.clientes, false, z.array(ClienteDelErp), async () => {
          const rs = await op.ejecutor.ejecutar("spu_pvuClientes_Sel", { pCUSTNMBR: clave });
          return tablaCon(rs, "CUSTNMBR").map(adaptarClienteSel);
        });
      }
      const t = q.trim();
      if (t.length < 2) {
        return Promise.resolve({
          status: 400,
          cuerpo: { error: "Escribe al menos 2 letras para buscar un cliente (?q=)" },
          aviso: null,
        });
      }
      return servir(
        `clientes-${t.toUpperCase()}`,
        TTL.clientes,
        false,
        z.array(ClienteDelErp),
        async () => {
          const rs = await op.ejecutor.ejecutar("spu_pvuClientes_Lkp", {
            pTextoBusqueda: t,
            pSucursal: SUCURSAL_DE_CONSULTA,
          });
          return tablaCon(rs, "CUSTNMBR").map(adaptarCliente);
        },
      );
    },

    sucursales: () =>
      servir("sucursales", TTL.catalogo, true, z.array(SucursalDelErp), async () => {
        const rs = await op.ejecutor.ejecutar("spu_pvCatSucursal_Lkp", {});
        return adaptarSucursales(tablaCon(rs, "cve_sucursal"));
      }),

    productos,

    articulo(skuCrudo: string): Promise<Salida> {
      const sku = skuCrudo.trim().toUpperCase();
      if (sku.length < 13 || sku.length > 15) {
        return Promise.resolve({
          status: 400,
          cuerpo: { error: "El SKU debe ser el modelo de 13 caracteres o el SKU de 15 con talla" },
          aviso: null,
        });
      }
      return servir(`articulo-${sku}`, TTL.articulo, true, ArticuloDelErp, async () => {
        const exi = await op.ejecutor.ejecutar("spu_ConsultaArticulo", {
          Articulo: sku,
          Sucursal: SUCURSAL_DE_CONSULTA,
        });
        const pre = await op.ejecutor.ejecutar("spu_PedidoPartida_Sel", {
          pCve_Sucursal: SUCURSAL_DE_CONSULTA,
          pITEMNMBR: sku,
        });
        return adaptarArticulo(
          sku,
          SUCURSAL_DE_CONSULTA,
          tablaCon(exi, "ExiTienda"),
          tablaCon(pre, "lpPrecio"),
          ahora().toISOString(),
        );
      });
    },

    async reglasMangas(skuCrudo: string): Promise<Salida> {
      const sku = skuCrudo.trim().toUpperCase().slice(0, 13);
      if (sku.length < 13) {
        return {
          status: 400,
          cuerpo: { error: "Falta ?sku= (modelo de 13 caracteres)" },
          aviso: null,
        };
      }
      const cat = await productos();
      if (cat.status !== 200) return cat;
      const lista = (cat.cuerpo as { datos: ProductoDelErp[]; origen: string }).datos;
      const r = await servir(`mangas-${sku}`, TTL.catalogo, false, ReglaDeMangas, async () =>
        adaptarReglaDeMangas(
          sku,
          lista.find((p) => p.sku.toUpperCase() === sku),
        ),
      );
      // Si el catálogo salió de snapshot, la regla también.
      if (cat.aviso && r.status === 200) {
        cache.delete(`mangas-${sku}`);
        return { ...r, cuerpo: { ...(r.cuerpo as object), origen: "snapshot" }, aviso: cat.aviso };
      }
      return r;
    },
  };
}

export type Servicio = ReturnType<typeof crearServicio>;
