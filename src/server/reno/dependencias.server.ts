import { z } from "zod";

import { ExistenciaEnSucursal } from "@/lib/erp/api-v1/catalogo";
import { PedidoDelErp, PrendaCompradaDelErp } from "@/lib/erp/contrato-bridge";
import { SUCURSAL_DE_CONSULTA, SUCURSAL_DEL_ENVIO } from "@/lib/erp/hardcodes";
import { consultaConSucursal } from "@/lib/erp/sucursal-de-consulta";
import {
  buscar,
  cargarIndice,
  type IndiceEnDisco,
  type IndiceEnMemoria,
} from "@/lib/reno/conocimiento/recuperar";
import indiceCrudo from "@/lib/reno/conocimiento/indice.json";
import type {
  DependenciasRag,
  PuertoConocimiento,
  PuertoErp,
  RespuestaErp,
} from "@/lib/reno/herramientas-rag";

/* LOS PUERTOS DE PRODUCCIÓN DEL RAG DE RENO (v45). SÓLO SERVIDOR.
 *
 * ERP: los MISMOS endpoints del bridge que ya usan la tablet y el panel de
 * entrega, con la misma llave (`llamarApi` firma con la del servidor), los
 * mismos timeouts y la misma sucursal de consulta (`hardcodes.ts`). Nada de
 * SQL nuevo. La fecha sale del servicio único de entrega (`servicio.ts`).
 *
 * Conocimiento: el índice de `npm run reno:indice`, en memoria al primer uso.
 * La pregunta se embebe con el mismo modelo que el índice; si el modelo no
 * carga (no viene en el despliegue, falta onnxruntime), la búsqueda sigue en
 * léxico y lo dice en `modo`. Un fallo del modelo no se reintenta en cada
 * turno: se recuerda 5 minutos. */

const motivo = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 200);

async function envolver<T>(f: () => Promise<T | null>): Promise<RespuestaErp<T>> {
  try {
    return { ok: true, datos: await f() };
  } catch (e) {
    return { ok: false, motivo: motivo(e) };
  }
}

const Contactos = z.array(
  z.object({
    clave: z.string(),
    nombre: z.string(),
    telefono1: z.string().nullable(),
    telefono2: z.string().nullable(),
  }),
);

function puertoErp(): PuertoErp {
  const api = () => import("@/server/erp/cliente-api.server");
  return {
    existencias: (sku13) =>
      envolver(async () => {
        const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
        const r = await llamarApi(`/existencias/${seg(sku13)}`, {
          query: consultaConSucursal("existencias"),
          esquema: sobre(z.array(ExistenciaEnSucursal)),
          timeoutMs: TIMEOUTS_MS.catalogo,
          nullSi404: true,
        });
        return r ? r.datos : null;
      }),
    contactos: () =>
      envolver(async () => {
        const { llamarApi, sobre, TIMEOUTS_MS } = await api();
        const r = await llamarApi("/sucursales/contacto", {
          query: consultaConSucursal("existencias"),
          esquema: sobre(Contactos),
          timeoutMs: TIMEOUTS_MS.detalle,
        });
        return r ? r.datos : null;
      }),
    revisarEntrega: async (e) => {
      const { servicioDeProduccion } = await import("@/server/entrega/revisar-entrega");
      /* RENO corre en el servidor, sin sesión: las sucursales del piloto
       * (límite declarado del modo servidor, `sucursal-de-consulta.ts`). */
      return (await servicioDeProduccion(SUCURSAL_DE_CONSULTA, SUCURSAL_DEL_ENVIO))(e);
    },
    prendasDelCliente: (clave) =>
      envolver(async () => {
        const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
        const r = await llamarApi(`/clientes/${seg(clave)}/prendas`, {
          query: { meses: 24, ...consultaConSucursal("pedidosDelCliente") },
          esquema: sobre(z.array(PrendaCompradaDelErp)),
          timeoutMs: TIMEOUTS_MS.detalle,
          nullSi404: true,
        });
        return r ? r.datos : null;
      }),
    pedido: (serie, folio) =>
      envolver(async () => {
        const { llamarApi, sobre, seg, TIMEOUTS_MS } = await api();
        const r = await llamarApi(`/pedidos/${seg(serie)}/${seg(folio)}`, {
          query: consultaConSucursal("pedido"),
          esquema: sobre(PedidoDelErp),
          timeoutMs: TIMEOUTS_MS.detalle,
          nullSi404: true,
        });
        return r ? r.datos : null;
      }),
  };
}

/* ── Conocimiento ────────────────────────────────────────────────────────── */

type Embebedor = (texto: string) => Promise<Float32Array>;

let indice: IndiceEnMemoria | null = null;
let embebedor: Promise<Embebedor | null> | null = null;
let fallaDelModelo = 0;
const REINTENTO_MS = 5 * 60_000;

function elIndice(): IndiceEnMemoria {
  indice ??= cargarIndice(indiceCrudo as unknown as IndiceEnDisco);
  return indice;
}

async function elEmbebedor(): Promise<Embebedor | null> {
  const d = indiceCrudo as unknown as IndiceEnDisco;
  if (!d.modelo) return null;
  if (fallaDelModelo && Date.now() - fallaDelModelo < REINTENTO_MS) return null;
  embebedor ??= (async () => {
    try {
      const m = await import("@/server/catalogo/modelo-embeddings.server");
      if (m.NOMBRE_MODELO !== d.modelo) return null;
      const carpeta = m.carpetaDeModelos();
      if (!carpeta) throw new Error("sin modelo en modelos/embeddings");
      const ext = await m.cargarExtractor(carpeta);
      return async (t: string) => (await m.embeber(ext, [t], "query: "))[0]!;
    } catch {
      fallaDelModelo = Date.now();
      embebedor = null;
      return null;
    }
  })();
  return embebedor;
}

const puertoConocimiento: PuertoConocimiento = {
  async buscar(pregunta, k, soloDe) {
    const emb = await elEmbebedor();
    let vector: Float32Array | null = null;
    if (emb) {
      try {
        vector = await emb(pregunta);
      } catch {
        vector = null;
      }
    }
    return buscar(elIndice(), pregunta, { k, vector, ...(soloDe ? { soloDe } : {}) });
  },
};

let dependencias: DependenciasRag | null = null;

export function dependenciasRag(): DependenciasRag {
  dependencias ??= { erp: puertoErp(), conocimiento: puertoConocimiento };
  return dependencias;
}
