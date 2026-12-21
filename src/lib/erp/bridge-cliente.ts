import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { z } from "zod";
import {
  estadoDeTalla,
  ArticuloDelErp,
  ClienteDelErp,
  FichaClienteDelErp,
  PosicionesDelErp,
  PosicionAgregadaDelErp,
  FamiliaDelErp,
  ProductoDelErp,
  SaludDelErp,
  TipoPrendaDelErp,
  TipoPrendaDeSku,
  VistaDelErp,
  TamanoLogoDelErp,
  LogotipoDelCliente,
  UsoDeLogotipo,
  CompraAnterior,
  PedidoDelErp,
  PedidoEnLista,
  PrendaCompradaDelErp,
  HiloDeTextoDelCliente,
  VentasAcumuladasDelCliente,
  respuesta,
} from "@/lib/erp/contrato-bridge";
import { fuenteDeServerFns, type FuenteDelErp, type RecursoDelErp } from "@/lib/erp/fuente-del-erp";
import { HojaDelPedidoRpt } from "@/lib/erp/hoja-rpt";
import { modoDeConexion, type ModoDeConexion } from "@/lib/erp/modo-de-conexion";
import { firmaDeLaSesion, sesionRechazada, sucursalDeConsulta } from "@/lib/erp/identidad";
import { rfcUtilDeLaLista } from "@/lib/erp/rfc-enmascarado";
import { SUCURSAL_DE_CONSULTA } from "@/lib/erp/hardcodes";
import { TEXTO_DEL_MOTIVO, type MotivoSinErp } from "@/lib/erp/puente-remoto";
import {
  listaErp,
  tablaDeLasRespuestas,
  type TablaDePreciosVivos,
} from "@/server/pedidos/precio-vivo";
import {
  crearRutaAlBridge,
  ErrorDeRuta,
  rutaAlBridge,
  type RutaAlBridge,
} from "@/lib/erp/ruta-al-bridge";
import { esServicioSinConfigurar, leerError } from "@/server/plataforma/errores";
import { aplanarPrendas, comprasDesdeResumenes, type CompraDePrenda } from "@/lib/habituales";

/* EL CLIENTE DEL BRIDGE DEL ERP (v41) · cómo la plataforma CONSUME el bridge.
 *
 * Tres estados, y la UI siempre sabe en cuál está:
 *
 *   · SIN ERP — modo `sin-erp` (ver MODOS DE CONEXIÓN). Todo devuelve `null` y
 *     la plataforma se comporta exactamente como antes del bridge (índice de
 *     clientes, Lista de Precios OFICIAL, existencias «sin verificar»).
 *   · VIVO — el bridge contestó a tiempo (timeout por recurso) con una forma que pasa el
 *     contrato (`contrato-bridge.ts`). Esa respuesta se guarda como la última
 *     buena de su endpoint.
 *   · COPIA — el bridge no contestó (VPN caída, timeout, forma torcida): se
 *     sirve la última respuesta buena guardada en esta tablet, MARCADA como
 *     snapshot con su hora. Si no hay copia, `null`: lo mismo que sin ERP.
 *
 * Una respuesta que no cumple el contrato NUNCA llega a la UI: se trata como
 * si el bridge no hubiera contestado (error claro en consola, no en pantalla).
 *
 * DEPURAR: en la consola del navegador, `localStorage` con prefijo
 * `unitam:erp:` guarda la última copia por endpoint; la pastilla del pie del
 * armazón (`AvisoDelErp`) dice si se está sirviendo copia y de qué hora.
 */

/* DE 2 EN 2 (2026-11-30, «¿por qué está tan lenta?»): el catálogo pedía 24
 * `/erp/articulo` a la vez para marcar las agotadas. Por http el navegador sólo
 * abre 6 conexiones: esas consultas (~2 s cada una en el ERP) las ocupaban y las
 * fotos de las tarjetas esperaban detrás. Con 2 a la vez las fotos pasan primero
 * y las marcas de «Agotada» llegan después. */
const ARTICULOS_A_LA_VEZ = 2;
let articulosEnCurso = 0;
const filaDeArticulos: (() => void)[] = [];
function enFila<T>(f: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolver, rechazar) => {
    const correr = () => {
      articulosEnCurso++;
      f()
        .then(resolver, rechazar)
        .finally(() => {
          articulosEnCurso--;
          filaDeArticulos.shift()?.();
        });
    };
    if (articulosEnCurso < ARTICULOS_A_LA_VEZ) correr();
    else filaDeArticulos.push(correr);
  });
}

export const TIMEOUT_DEL_BRIDGE_MS = 4000;
const PREFIJO_COPIA = "unitam:erp:";

/* MODOS DE CONEXIÓN (api v1, 2026-10-07 · `docs/erp/api-v1-contrato.md`):
 *
 *   · `servidor` — cada recurso se pide a su server fn (`src/server/erp/*.ts`,
 *     vía `fuente-del-erp.ts`); el servidor guarda la key y habla con el
 *     bridge. El navegador NO conoce la URL del bridge. Es el modo por omisión
 *     si `VITE_ERP_MODO=servidor` o si no hay `VITE_ERP_BRIDGE_URL`.
 *   · `directo` — el navegador hace `fetch(VITE_ERP_BRIDGE_URL + /erp/…)` como
 *     hasta v45. Respaldo durante la migración (`VITE_ERP_MODO=directo`, o hay
 *     URL y no se dijo modo).
 *   · `sin-erp` — `VITE_ERP_MODO=sin-erp`: todo `null`, como antes del bridge.
 *
 * En los tres, la copia local, los avisos y la regla de clientes son iguales.
 * La decisión vive en `modo-de-conexion.ts` (también la usa la CSP). */
export { modoDeConexion, type ModoDeConexion };

/** Lo que contesta `POST /erp/iniciar-sesion` (`bridge/sesion.ts`). */
const SucursalDeSesionZ = z.object({
  clave: z.string().min(1).max(15),
  nombre: z.string().max(80),
  serie: z.string().max(4),
  almacen: z.string().max(20),
});
const VendedorZ = z.object({ clave: z.string().min(1).max(15), nombre: z.string().max(80) });
const RespuestaDeInicioDelBridge = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    usuario: z.object({
      clave: z.string().min(1).max(15),
      nombre: z.string().max(80),
      puesto: z.string().max(4),
      nombrePuesto: z.string().max(40),
      idPerfil: z.number().int().nullable(),
      perfil: z.string().max(100),
      esAgente: z.boolean(),
    }),
    sucursal: SucursalDeSesionZ,
    sucursales: z.array(SucursalDeSesionZ).max(200),
    permisos: z.array(z.string().max(30)).max(500),
    /** La sesión firmada por el bridge: autoriza cada pedido. */
    sesion: z.string().min(20).max(600),
    /** ¿El ERP ya guarda el pedido en la sucursal que se le manda (v4.8)? */
    envioReal: z.boolean(),
    /** Vendedores de la sucursal, si quien entra no es vendedor. */
    vendedores: z.array(VendedorZ).max(400),
  }),
  z.object({
    ok: z.literal(false),
    motivo: z.enum(["credenciales", "baja", "sin_sucursales", "sucursal"]),
    sucursales: z.array(SucursalDeSesionZ).max(200).optional(),
    /** La sucursal que le toca (`bridge/sesion.ts`, `sucursalSugerida`). */
    sugerida: z.string().max(15).optional(),
  }),
]);
export type RespuestaDeInicio =
  | z.infer<typeof RespuestaDeInicioDelBridge>
  | { ok: false; motivo: "sin_erp" | "demasiados_intentos"; sucursales?: undefined };

/** Timeout por recurso (ms). Cada uno = el tope de la server fn
 *  (`TIMEOUTS_MS` de `src/server/erp/cliente-api.server.ts`: búsqueda 6 s,
 *  detalle 8 s, catálogo 15 s, artículo 45 s) + 1,5 s de margen para el viaje
 *  tablet→servidor; así el navegador no corta antes que el servidor. La
 *  salud y la búsqueda fallan rápido para no colgar la pantalla. */
const BUSQUEDA = 7500;
const DETALLE = 9500;
const CATALOGO = 16500;
const ARTICULO = 46500;
export const TIMEOUT_POR_RECURSO_MS: Record<RecursoDelErp, number> = {
  salud: 4000,
  configurado: 4000,
  clientes: BUSQUEDA,
  cliente: DETALLE,
  listasDelCliente: DETALLE,
  listas: CATALOGO,
  precios: DETALLE,
  familias: CATALOGO,
  modelos: CATALOGO,
  modelo: ARTICULO,
  existencias: DETALLE,
  sucursales: CATALOGO,
  hilos: CATALOGO,
  articulo: ARTICULO,
  productos: CATALOGO,
  tiposPrenda: CATALOGO,
  tipoPrenda: DETALLE,
  vistas: DETALLE,
  /* ~13 600 medidas en la camisa 13. */
  posiciones: CATALOGO,
  posicionesAgregadas: CATALOGO,
  logotiposDelCliente: DETALLE,
  usoDeLogotiposDelCliente: DETALLE,
  pedidosDelCliente: DETALLE,
  historialDelCliente: DETALLE,
  prendasDelCliente: DETALLE,
  hilosDeTextoDelCliente: DETALLE,
  /* Dos SELECT sobre pvventas (rama y ventas por mes). */
  ventasAcumuladasDelCliente: CATALOGO,
  pedido: DETALLE,
  /* Siete SELECT en paralelo (~1,2 s medido en PRUEBAS). */
  hojaDelPedido: CATALOGO,
  tamanoLogo: DETALLE,
  fichaRecodificacion: DETALLE,
  hilosDeLogotipo: DETALLE,
  logotiposEnSucursales: CATALOGO,
  digitalizacionesPorSucursal: CATALOGO,
};

/** Parámetros de /erp/vistas. Los que no vienen los pone el bridge con los
 *  valores PROVISIONALES de `hardcodes.ts`. */
export type ConsultaDeVistas = {
  clase: string;
  idTipoPrenda: number;
  girado?: number;
  bordado3d?: number;
};
/** Parámetros de /erp/posiciones (mismo criterio de omisión). `girado` es
 *  texto: en el SP es VARCHAR(1). */
export type ConsultaDePosiciones = {
  vista: string;
  clase: string;
  idTipoPrenda: number;
  tipoMediano?: number;
  idTipoLogo?: number;
  girado?: string;
  bordado3d?: number;
};

/** Parámetros de /erp/tamano-logo: `tamano` = IdTamaño (4 Chico, 3 Mediano,
 *  2 Grande, 1 Extra Grande), `bordado` = 1.ª letra del tipo («N» si Pin),
 *  `bordado3d` 1/0; ausente = 3 (no filtrar), como el default del SP. */
export type ConsultaDeTamanoLogo = {
  tamano: number;
  bordado: string;
  bordado3d?: number;
};

/** `?a=1&b=x` con los campos definidos, en orden estable (también es la llave
 *  de la caché y de la copia local). */
function query(p: Record<string, string | number | undefined>): string {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== "") u.set(k, String(v));
  return u.toString();
}

/** Una respuesta del bridge ya validada, con su procedencia. */
export type DelErp<T> = {
  datos: T;
  /** `vivo`/`simulado` los manda el bridge; `snapshot` puede venir del bridge
   *  (su propia copia) o de esta tablet (`copiaLocal`). */
  origen: "vivo" | "snapshot" | "simulado";
  /** Cuándo se obtuvieron los datos (ISO). */
  al: string;
  /** true = el bridge no contestó y esto es la copia guardada en la tablet. */
  copiaLocal: boolean;
};

/** Lo que la pastilla del pie necesita saber. */
/** El bridge contestó con un código que no es 2xx. `esDeLaPeticion`: el dato
 *  pedido no existe o el parámetro no vale; el bridge está vivo. */
export class ErrorHttpDelBridge extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
    this.name = "ErrorHttpDelBridge";
  }
  get esDeLaPeticion(): boolean {
    return [400, 404, 410, 422].includes(this.status);
  }
}

export type EstadoDelBridge =
  | { modo: "sin-erp" }
  | { modo: "sin-consultar" }
  | { modo: "vivo"; al: string }
  | { modo: "copia"; al: string; motivo?: MotivoSinErp }
  | { modo: "caido"; motivo?: MotivoSinErp };

/** La envoltura validada; Zod no infiere `datos` a través del genérico. */
type Envoltura<T> = { datos: T; origen: DelErp<T>["origen"]; al: string };

type Almacen = Pick<Storage, "getItem" | "setItem">;

export type OpcionesDelCliente = {
  /** Por omisión: `directo` si hay `base`, si no `sin-erp` (compatibilidad). */
  modo?: ModoDeConexion;
  /** URL base del bridge (sólo modo `directo`). */
  base?: string | null | undefined;
  /** Modo `servidor`: cómo se llama a la server fn de cada recurso. */
  fuente?: FuenteDelErp;
  /** Base del puente remoto (`/api/puente`) para cuando el local no contesta. */
  puente?: string | null;
  /** La ruta ya armada (la app comparte `rutaAlBridge`); gana a base/puente. */
  ruta?: RutaAlBridge;
  /** Inyectable para pruebas sin red. */
  fetch?: typeof fetch;
  /** Inyectable para pruebas; por omisión `localStorage` (si existe). */
  almacen?: Almacen | null;
  /** Fuerza un timeout único para todo (pruebas); por omisión, por recurso. */
  timeoutMs?: number;
  /** Cada cuánto se vuelve a preguntar la salud mientras el ERP está caído o
   *  en copia. Por omisión 15 s en el navegador y nunca fuera de él; `null`
   *  lo apaga. */
  revisarCaidoMs?: number | null;
};

/** Mientras el ERP está caído, la barra se vuelve a revisar sola cada 15 s. */
export const REVISAR_CAIDO_MS = 15_000;

function almacenPorOmision(): Almacen | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** v44 · Recursos cuyo fallo no cambia el estado del bridge (la pastilla):
 *  tienen respaldo propio. «Lo que suele comprar» cae a los resúmenes. */
const RECURSOS_OPCIONALES: ReadonlySet<RecursoDelErp> = new Set([
  "prendasDelCliente",
  /* 2026-12-09 · un bridge sin la ruta (404) sólo deja la fila sin mostrar. */
  "hilosDeTextoDelCliente",
  /* 2026-12-09 · «Ventas acumuladas»: la hoja dice «No se pudo consultar el
   * ERP» y ofrece reintentar; un bridge sin la ruta no tumba la pastilla. */
  "ventasAcumuladasDelCliente",
]);

/** `/erp/clientes` y `/erp/cliente/:clave` nunca se copian a la tablet. El
 *  buscador de logotipos tampoco: hasta 300 renglones por término llenarían el
 *  `localStorage`; sin bridge cae al índice del servidor (`DeDondeSale`). */
export const esDeClientes = (ruta: string) =>
  ruta.startsWith("/erp/cliente") ||
  ruta.startsWith("/erp/pedido/") ||
  ruta.startsWith("/api/v1/clientes") ||
  ruta.startsWith("/erp/logotipos/buscar");

export function crearClienteDelBridge(op: OpcionesDelCliente = {}) {
  const base = (op.base ?? "").trim().replace(/\/+$/, "");
  const modo: ModoDeConexion = op.modo ?? (base ? "directo" : "sin-erp");
  const activo = modo === "servidor" || (modo === "directo" && base !== "");
  const almacen = op.almacen === undefined ? almacenPorOmision() : op.almacen;
  const fuente = op.fuente ?? fuenteDeServerFns;
  const tiempo = (r: RecursoDelErp) => op.timeoutMs ?? TIMEOUT_POR_RECURSO_MS[r];
  /* Por dónde se llega al bridge en modo directo: local y, si hay, el puente. */
  const via: RutaAlBridge =
    op.ruta ??
    crearRutaAlBridge({
      local: base || null,
      puente: op.puente ?? null,
      ...(op.fetch ? { fetch: op.fetch } : {}),
      almacen,
      sesion: firmaDeLaSesion,
      alRechazar: sesionRechazada,
    });

  let estado: EstadoDelBridge = activo ? { modo: "sin-consultar" } : { modo: "sin-erp" };
  /* Modo `servidor` sin ERP configurado en el servidor (sin `ERP_API_URL`):
   * nunca hubo ERP, así que es `sin-erp` —no «ERP sin conexión»— y no se le
   * vuelve a preguntar. Una llave rechazada sí cuenta como caída. */
  let sinConfigurar = false;
  let revisado: Promise<void> | null = null;
  /** Una vez por sesión: pregunta al servidor si tiene ERP. Sólo un `false`
   *  explícito apaga; si la pregunta falla se sigue como siempre. */
  const revisarConfiguracion = () =>
    /* Con tope: si la pregunta se cuelga, se sigue como si hubiera fallado.
     * Sin él, toda consulta en modo servidor esperaba para siempre detrás de
     * esta y nunca llegaba a su propio timeout. */
    (revisado ??= Promise.race([
      fuente("configurado", {}),
      new Promise<never>((_, rechazar) =>
        setTimeout(() => rechazar(new Error("tiempo agotado")), tiempo("configurado")),
      ),
    ])
      .then((r) => {
        if (r === false) {
          sinConfigurar = true;
          fijarEstado({ modo: "sin-erp" });
        }
      })
      .catch((e: unknown) => {
        console.warn(
          `[erp] no se pudo preguntar si hay ERP: ${e instanceof Error ? e.message : String(e)}`,
        );
      }));
  const oyentes = new Set<() => void>();
  /* EL AVISO SE RECUPERA SOLO (2026-11-13). La VPN se cayó de 8:23 a 8:25;
   * el supervisor la levantó y el bridge quedó sano, pero la barra siguió en
   * «ERP sin conexión» porque el estado sólo cambiaba con la siguiente
   * consulta de quien atiende. Ahora, caído o en copia, se pregunta la salud
   * cada `REVISAR_CAIDO_MS` y en cuanto la tablet vuelve a tener red o la
   * pestaña vuelve al frente; con la primera respuesta buena vuelve a «en vivo». */
  const revisarCaidoMs =
    op.revisarCaidoMs !== undefined
      ? op.revisarCaidoMs
      : typeof window === "undefined"
        ? null
        : REVISAR_CAIDO_MS;
  let vigia: ReturnType<typeof setTimeout> | null = null;
  const caido = () => estado.modo === "caido" || estado.modo === "copia";
  const revisarYa = () => {
    if (vigia) clearTimeout(vigia);
    vigia = null;
    void pedir("/erp/health", SaludDelErp, "salud");
  };
  const vigilarRegreso = () => {
    if (vigia || revisarCaidoMs == null || !activo) return;
    vigia = setTimeout(revisarYa, revisarCaidoMs);
  };
  if (revisarCaidoMs != null && typeof window !== "undefined") {
    window.addEventListener("online", () => caido() && revisarYa());
    document.addEventListener(
      "visibilitychange",
      () => document.visibilityState === "visible" && caido() && revisarYa(),
    );
  }
  const fijarEstado = (e: EstadoDelBridge) => {
    estado = e;
    if (caido()) vigilarRegreso();
    else if (vigia) {
      clearTimeout(vigia);
      vigia = null;
    }
    oyentes.forEach((f) => f());
  };

  /* LA SUCURSAL DE LA CUENTA VIAJA EN CADA CONSULTA (2026-12-07): existencias,
   * precios, clientes y lo demás se leen de la sucursal de quien inició sesión
   * (`identidad.ts`), ya no de una fija. La copia local se guarda por sucursal,
   * para que lo de una no se enseñe como de otra; la del piloto conserva su
   * llave de siempre. */
  const llaveDeCopia = (ruta: string) => {
    const suc = sucursalDeConsulta();
    return suc === SUCURSAL_DE_CONSULTA ? ruta : `${ruta}#${suc}`;
  };
  const conSucursal = (camino: string) =>
    /[?&]sucursal=/.test(camino)
      ? camino
      : `${camino}${camino.includes("?") ? "&" : "?"}sucursal=${encodeURIComponent(sucursalDeConsulta())}`;

  function leerCopia<T extends z.ZodTypeAny>(ruta: string, forma: T): DelErp<z.infer<T>> | null {
    if (esDeClientes(ruta)) return null;
    try {
      const raw = almacen?.getItem(PREFIJO_COPIA + llaveDeCopia(ruta));
      if (!raw) return null;
      const r = respuesta(forma).safeParse(JSON.parse(raw));
      if (!r.success) return null;
      const d = r.data as Envoltura<z.infer<T>>;
      return { datos: d.datos, origen: "snapshot", al: d.al, copiaLocal: true };
    } catch {
      return null;
    }
  }

  function guardarCopia(ruta: string, valor: unknown): void {
    /* Clientes (búsqueda y ficha): datos personales, solo en tránsito. */
    if (esDeClientes(ruta)) return;
    try {
      almacen?.setItem(PREFIJO_COPIA + llaveDeCopia(ruta), JSON.stringify(valor));
    } catch {
      /* Sin almacén (modo privado, cuota llena): no hay copia, nada más. */
    }
  }

  /** Trae el cuerpo crudo del recurso por el modo vigente; lanza si falla. */
  async function traer(
    ruta: string,
    recurso: RecursoDelErp,
    entrada: Record<string, unknown>,
    corte: AbortController,
  ): Promise<unknown> {
    if (modo === "servidor") {
      const cancelado = new Promise<never>((_, rechazar) =>
        corte.signal.addEventListener("abort", () => rechazar(new Error("tiempo agotado"))),
      );
      return Promise.race([fuente(recurso, entrada, corte.signal), cancelado]);
    }
    /* La v1 exige llave y el navegador no la tiene: en directo viaja por el
     * alias `/erp/v1/*` del bridge (sin llave, sólo lectura). Sin esto, cada
     * precio daba 401 y la barra decía «ERP sin conexión» (2026-10-27). */
    const camino = ruta.startsWith("/api/v1/") ? `/erp/v1/${ruta.slice(8)}` : ruta;
    /* Local primero; en otra laptop, el puente remoto (`ruta-al-bridge.ts`). */
    const res = await via.pedir(conSucursal(camino), {
      signal: corte.signal,
      headers: { accept: "application/json" },
    });
    if (!res.ok) throw new ErrorHttpDelBridge(res.status);
    return (await res.json()) as unknown;
  }

  /** `ruta` es la ruta del bridge en modo directo y, en los dos modos, la
   *  llave de la copia local (y de la regla «clientes nunca a copia»). */
  async function pedir<T extends z.ZodTypeAny>(
    ruta: string,
    forma: T,
    recurso: RecursoDelErp,
    entrada: Record<string, unknown> = {},
  ): Promise<DelErp<z.infer<T>> | null> {
    if (!activo || sinConfigurar) return null;
    if (modo === "servidor") {
      await revisarConfiguracion();
      if (sinConfigurar) return null;
    }
    if (modo === "directo" && !op.fetch && typeof fetch !== "function") return null;
    const corte = new AbortController();
    const reloj = setTimeout(() => corte.abort(), tiempo(recurso));
    try {
      const crudo = await traer(ruta, recurso, entrada, corte);
      /* La server fn devuelve `null` cuando el ERP dice 404 («no existe»):
       * es una respuesta buena, no una caída. `datos: null` = no existe. */
      if (crudo === null && modo === "servidor") {
        const al = new Date().toISOString();
        fijarEstado({ modo: "vivo", al });
        return { datos: null as z.infer<T>, origen: "vivo", al, copiaLocal: false };
      }
      const r = respuesta(forma).safeParse(crudo);
      if (!r.success) {
        throw new Error(`forma fuera de contrato en ${ruta}: ${r.error.issues[0]?.message ?? ""}`);
      }
      const d = r.data as Envoltura<z.infer<T>>;
      guardarCopia(ruta, d);
      const salida: DelErp<z.infer<T>> = {
        datos: d.datos,
        origen: d.origen,
        al: d.al,
        copiaLocal: false,
      };
      /* El bridge contesta pero sin SQL (la VPN sigue caída): no es «en vivo». */
      const sinSql = recurso === "salud" && (d.datos as { sql?: unknown } | null)?.sql === false;
      fijarEstado(
        sinSql
          ? { modo: "caido" }
          : d.origen === "snapshot"
            ? { modo: "copia", al: d.al }
            : { modo: "vivo", al: d.al },
      );
      return salida;
    } catch (err) {
      if (modo === "servidor" && esServicioSinConfigurar(leerError(err))) {
        sinConfigurar = true;
        fijarEstado({ modo: "sin-erp" });
        return null;
      }
      console.warn(`[erp] ${ruta}: ${err instanceof Error ? err.message : String(err)}`);
      /* v44 · Un recurso OPCIONAL que falla (p. ej. el bridge aún no tiene la
       * ruta) no pinta «ERP caído»: su pantalla cae a su respaldo y ya. */
      if (RECURSOS_OPCIONALES.has(recurso)) return null;
      const copia = leerCopia(ruta, forma);
      const motivo = err instanceof ErrorDeRuta ? err.motivo : undefined;
      /* Un 4xx del bridge (400 parámetro, 404 no existe) lo contestó un bridge
       * VIVO: el dato falta, pero no se pinta «ERP sin conexión» (V8). */
      if (err instanceof ErrorHttpDelBridge && err.esDeLaPeticion) return copia;
      /* 401 = la sesión no vale o no hay (2026-12-14): lo contestó un bridge o
       * una puerta VIVOS. No es «ERP sin conexión» y sin sesión no se enseña ni
       * la copia; `ruta-al-bridge.ts` ya cerró la sesión si era la vigente. */
      if (err instanceof ErrorHttpDelBridge && err.status === 401) return null;
      fijarEstado(
        copia
          ? { modo: "copia", al: copia.al, ...(motivo ? { motivo } : {}) }
          : { modo: "caido", ...(motivo ? { motivo } : {}) },
      );
      return copia;
    } finally {
      clearTimeout(reloj);
    }
  }

  return {
    activo,
    modo,
    estado: () => estado,
    suscribir(f: () => void) {
      oyentes.add(f);
      return () => void oyentes.delete(f);
    },
    salud: () => pedir("/erp/health", SaludDelErp, "salud"),
    /** LA LISTA NO TRAE EL RFC COMPLETO (2026-12-14): la puerta y el bridge
     *  nuevo lo enmascaran (`XAX…000`). Una máscara no es un RFC: aquí se
     *  entrega `null` y la pantalla toma el completo de la FICHA del cliente
     *  elegido (`cliente()`, protegida por sesión; `encabezadoDesdeFicha`). Con
     *  un bridge de antes, en directo, el RFC completo sigue llegando igual. */
    clientes: async (q: string) => {
      const r = await pedir(
        `/erp/clientes?q=${encodeURIComponent(q.trim())}`,
        z.array(ClienteDelErp),
        "clientes",
        { q: q.trim() },
      );
      return r?.datos
        ? { ...r, datos: r.datos.map((c) => ({ ...c, rfc: rfcUtilDeLaLista(c.rfc) })) }
        : r;
    },
    /** Ficha del cliente elegido (`_Sel` + su fila del `_Lkp`). */
    cliente: (clave: string) =>
      pedir(`/erp/cliente/${encodeURIComponent(clave.trim())}`, FichaClienteDelErp, "cliente", {
        clave: clave.trim(),
      }),
    articulo: (sku: string, fresco = false) =>
      enFila(() =>
        pedir(
          `/erp/articulo/${encodeURIComponent(sku.trim().toUpperCase())}${fresco ? "?fresco=1" : ""}`,
          ArticuloDelErp,
          "articulo",
          fresco
            ? { sku: sku.trim().toUpperCase(), fresco: true }
            : { sku: sku.trim().toUpperCase() },
        ),
      ),
    productos: () => pedir("/erp/productos", z.array(ProductoDelErp), "productos"),
    familias: () => pedir("/erp/familias", z.array(FamiliaDelErp), "familias"),
    tiposPrenda: () => pedir("/erp/tipos-prenda", z.array(TipoPrendaDelErp), "tiposPrenda"),
    tipoPrenda: (sku: string) =>
      pedir(
        `/erp/tipo-prenda/${encodeURIComponent(sku.trim().toUpperCase())}`,
        TipoPrendaDeSku,
        "tipoPrenda",
        { sku: sku.trim().toUpperCase() },
      ),
    vistas: (c: ConsultaDeVistas) =>
      pedir(`/erp/vistas?${query(c)}`, z.array(VistaDelErp), "vistas", { ...c }),
    /** OJO: la respuesta trae ~13 600 medidas (camisa 13); la copia local puede
     *  no caber en `localStorage` (se ignora sin romper). */
    posiciones: (c: ConsultaDePosiciones) =>
      pedir(`/erp/posiciones?${query(c)}`, PosicionesDelErp, "posiciones", { ...c }),
    /** El grid de «agregar posiciones» del NT (spu_Posiciones_Grd): cuántas
     *  prendas usan cada clave + línea + sublínea de la clase. */
    posicionesAgregadas: (clase: string) =>
      pedir(
        `/erp/posiciones-agregadas?${query({ clase })}`,
        z.array(PosicionAgregadaDelErp),
        "posicionesAgregadas",
        { clase },
      ),
    /** Logotipos que el cliente ya tiene en el ERP (spu_pvCatLogotipos_Grd).
     *  Empieza con /erp/cliente: nunca se copia a la tablet. */
    logotiposDelCliente: (cliente: string, q = "") =>
      pedir(
        `/erp/cliente-logotipos?${new URLSearchParams({ cliente, q }).toString()}`,
        z.array(LogotipoDelCliente),
        "logotiposDelCliente",
        { cliente, q },
      ),
    /** 2026-10-15 · Último uso y número de pedidos por logotipo del cliente
     *  (pvPedKitLog ⋈ pvpedidos.fechagen). Empieza con /erp/cliente. */
    usoDeLogotiposDelCliente: (cliente: string) =>
      pedir(
        `/erp/cliente-logotipos-uso?${new URLSearchParams({ cliente }).toString()}`,
        z.array(UsoDeLogotipo),
        "usoDeLogotiposDelCliente",
        { cliente },
      ),
    /** v45 · Las últimas N compras del cliente (Spu_Pedidos_Lkp + spu_Pedidos_Sel). */
    pedidosDelCliente: (clave: string, n = 5) =>
      pedir(
        `/erp/cliente/${encodeURIComponent(clave.trim())}/pedidos?n=${n}`,
        z.array(CompraAnterior),
        "pedidosDelCliente",
        { clave: clave.trim(), n },
      ),
    /** 2026-11-24 · La lista TOTAL de pedidos del cliente (ligera). */
    historialDelCliente: (clave: string) =>
      pedir(
        `/erp/cliente/${encodeURIComponent(clave.trim())}/pedidos?todos=1`,
        z.array(PedidoEnLista),
        "historialDelCliente",
        { clave: clave.trim() },
      ),
    /** v44 · «Lo que suele comprar»: lo comprado por modelo y talla. */
    prendasDelCliente: (clave: string, meses = 24) =>
      pedir(
        `/erp/cliente/${encodeURIComponent(clave.trim())}/prendas?meses=${meses}`,
        z.array(PrendaCompradaDelErp),
        "prendasDelCliente",
        { clave: clave.trim(), meses },
      ),
    /** 2026-12-09 · «Hilos que más usa este cliente»: colores de sus textos. */
    hilosDeTextoDelCliente: (clave: string, meses = 24) =>
      pedir(
        `/erp/cliente/${encodeURIComponent(clave.trim())}/hilos-de-texto?meses=${meses}`,
        z.array(HiloDeTextoDelCliente),
        "hilosDeTextoDelCliente",
        { clave: clave.trim(), meses },
      ),
    /** 2026-12-09 · «Ventas acumuladas»: las ventas del cliente por mes, 6 meses. */
    ventasAcumuladasDelCliente: (clave: string) =>
      pedir(
        `/erp/cliente/${encodeURIComponent(clave.trim())}/ventas-acumuladas`,
        VentasAcumuladasDelCliente,
        "ventasAcumuladasDelCliente",
        { clave: clave.trim() },
      ),
    /** v45 · El detalle de una compra para «Comprar otra vez». */
    pedido: (serie: string, folio: string) =>
      pedir(
        `/erp/pedido/${encodeURIComponent(serie.trim())}/${encodeURIComponent(folio.trim())}`,
        PedidoDelErp,
        "pedido",
        { serie: serie.trim(), folio: folio.trim() },
      ),
    /** 2026-11-25 · La hoja del pedido como «Vista previa» del NT (lecturas de
     *  spu_Pedidos_Rpt sin su INSERT). Trae datos personales: `/erp/pedido/`
     *  está en `esDeClientes`, nunca se copia a la tablet. En modo
     *  «servidor» va por su server fn (`alias.ts`); sin dato (null o
     *  `datos: null`) la hoja usa el detalle. */
    hojaDelPedido: (serie: string, folio: string) =>
      pedir(
        `/erp/pedido/${encodeURIComponent(serie.trim())}/${encodeURIComponent(folio.trim())}/hoja`,
        HojaDelPedidoRpt,
        "hojaDelPedido",
        { serie: serie.trim(), folio: folio.trim() },
      ),
    /** Claves de tamaño (LG001A/C/B…) para un tipo e IdTamaño (Spu_SolLogObtieneTamanoLogo). */
    tamanoLogo: (c: ConsultaDeTamanoLogo) =>
      pedir(`/erp/tamano-logo?${query(c)}`, z.array(TamanoLogoDelErp), "tamanoLogo", { ...c }),

    /* ── api v1 (recursos nuevos) ─────────────────────────────────────────
     * Sus esquemas viven en `src/lib/erp/api-v1/*.ts` (los valida el servidor
     * a la salida); aquí sólo se exige la envoltura y `datos` llega `unknown`.
     * La ruta `/api/v1/…` es la del bridge y la llave de la copia local. */
    /** Listas que el cliente puede usar: `{habilitadas[], preferida, motivos}`.
     *  Empieza con /api/v1/clientes: nunca se copia a la tablet. */
    listasDelCliente: (clave: string) =>
      pedir(
        `/api/v1/clientes/${encodeURIComponent(clave.trim())}/listas`,
        z.unknown(),
        "listasDelCliente",
        { clave: clave.trim() },
      ),
    listas: () => pedir("/api/v1/listas", z.unknown(), "listas"),
    /** Precio por talla y color de un modelo (10 o 13) en una lista. */
    precios: (modelo: string, lista: string) =>
      pedir(`/api/v1/precios?${query({ modelo, lista })}`, z.unknown(), "precios", {
        modelo,
        lista,
      }),
    modelos: (clase: string) =>
      pedir(`/api/v1/catalogo/modelos?${query({ clase })}`, z.unknown(), "modelos", { clase }),
    modelo: (sku13: string) =>
      pedir(`/api/v1/catalogo/modelos/${encodeURIComponent(sku13)}`, z.unknown(), "modelo", {
        sku13,
      }),
    existencias: (sku13: string) =>
      pedir(`/api/v1/existencias/${encodeURIComponent(sku13)}`, z.unknown(), "existencias", {
        sku13,
      }),
    sucursales: () => pedir("/api/v1/sucursales", z.unknown(), "sucursales"),
    hilos: () => pedir("/api/v1/hilos", z.unknown(), "hilos"),
    /** Ficha para decidir la recodificación (`bridge/consultas-logotipos.ts`).
     *  Los tres de logotipos van por `/erp/logotipos/*` (alias sin llave del
     *  modo directo); en modo servidor la ruta sólo nombra la copia local. */
    fichaRecodificacion: (clave: string, sucursal: string) =>
      pedir(
        `/erp/logotipos/${encodeURIComponent(clave)}/recodificacion?${new URLSearchParams({ sucursal }).toString()}`,
        z.unknown(),
        "fichaRecodificacion",
        { clave },
      ),
    /** 2026-12-21 · Hilos de un logotipo que ya existe (`pvcatlogohil`). Un
     *  bridge sin la ruta contesta 404 y la vista previa no enseña hilos. */
    hilosDeLogotipo: (clave: string) =>
      pedir(
        `/erp/logotipos/${encodeURIComponent(clave)}/hilos`,
        z.unknown(),
        "hilosDeLogotipo",
        { clave },
      ),
    /** 2026-10-18 · Logotipos de todas las sucursales con su dueña
     *  (`Spu_solLogObtieneLogos` acción 3 en SELECT). «sucursal» = sólo los de esa. */
    logotiposEnSucursales: (q: string, sucursal: string, alcance: "todas" | "sucursal") =>
      pedir(
        `/erp/logotipos/buscar?${query({ q, sucursal, alcance, de: alcance === "sucursal" ? sucursal : undefined })}`,
        z.unknown(),
        "logotiposEnSucursales",
        alcance === "sucursal" ? { q, alcance, de: sucursal } : { q, alcance },
      ),
    /** 2026-10-18 · Cuántas digitalizaciones tiene cada sucursal. */
    digitalizacionesPorSucursal: () =>
      pedir("/erp/logotipos/por-sucursal", z.unknown(), "digitalizacionesPorSucursal"),

    /** AUTORIZACIÓN DE SUCURSAL PARA EL FLETE (`ValidarPaqueteria.cs:77+`,
     *  `EditorPedido.cs:2558`). La contraseña viaja UNA vez al bridge, que la
     *  compara con `PassOrig` (`POST /erp/autorizar-flete`); de vuelta llega
     *  sólo sí/no. Aquí no se guarda, no se copia, no se registra, no se
     *  reintenta ni pasa por la caché. `null` = no se pudo preguntar (sin
     *  bridge, caído, respuesta fuera de contrato o modo simulado).
     *  FUERA DEL MODO SERVIDOR por orden de Diego (2026-10-07, «Flete déjalo
     *  fuera por ahora»): sigue exactamente como en 92ec65d, directo al bridge
     *  y sólo si hay URL del bridge; sin server fn. */
    async autorizarFlete(sucursal: string, contrasena: string): Promise<boolean | null> {
      if (!base) return null;
      const corte = new AbortController();
      const reloj = setTimeout(() => corte.abort(), op.timeoutMs ?? TIMEOUT_DEL_BRIDGE_MS);
      try {
        const res = await via.pedir("/erp/autorizar-flete", {
          method: "POST",
          signal: corte.signal,
          headers: { accept: "application/json", "content-type": "application/json" },
          body: JSON.stringify({ sucursal, contrasena }),
        });
        if (!res.ok) return null;
        /* Modo simulado del bridge: no hay ERP que pregunte, no es un «no». */
        if (decodeURIComponent(res.headers.get("x-erp-aviso") ?? "") === "simulado") return null;
        const r = z.object({ autorizado: z.boolean() }).safeParse(await res.json());
        return r.success ? r.data.autorizado : null;
      } catch (e) {
        /* Sólo el motivo técnico: la contraseña nunca va al log. */
        console.warn(`[erp] autorizar flete: ${e instanceof Error ? e.name : "error"}`);
        return null;
      } finally {
        clearTimeout(reloj);
      }
    },

    /** INICIO DE SESIÓN (2026-12-07 · `bridge/sesion.ts`). Usuario y contraseña
     *  viajan UNA vez al bridge (`POST /erp/iniciar-sesion`), que los valida
     *  contra `pvCatUsuarios` y contesta el perfil y las sucursales; la
     *  contraseña no vuelve, no se guarda, no se copia ni se registra aquí.
     *  `sucursal` vacía = sólo se pide la lista de sucursales del usuario.
     *  `sin_erp` = no se pudo preguntar (sin bridge, caído o simulado): sin el
     *  ERP no hay con qué validar a nadie, y no se deja pasar. */
    async iniciarSesion(d: {
      usuario: string;
      contrasena: string;
      sucursal: string;
    }): Promise<RespuestaDeInicio> {
      if (!base) return { ok: false, motivo: "sin_erp" };
      const corte = new AbortController();
      const reloj = setTimeout(() => corte.abort(), 12_000);
      try {
        const res = await via.pedir("/erp/iniciar-sesion", {
          method: "POST",
          signal: corte.signal,
          headers: { accept: "application/json", "content-type": "application/json" },
          body: JSON.stringify(d),
        });
        if (res.status === 429) return { ok: false, motivo: "demasiados_intentos" };
        if (!res.ok) return { ok: false, motivo: "sin_erp" };
        if (decodeURIComponent(res.headers.get("x-erp-aviso") ?? "") === "simulado")
          return { ok: false, motivo: "sin_erp" };
        const r = RespuestaDeInicioDelBridge.safeParse(await res.json());
        return r.success ? r.data : { ok: false, motivo: "sin_erp" };
      } catch (e) {
        /* Sólo el motivo técnico: ni usuario ni contraseña van al log. */
        console.warn(`[erp] iniciar sesión: ${e instanceof Error ? e.name : "error"}`);
        return { ok: false, motivo: "sin_erp" };
      } finally {
        clearTimeout(reloj);
      }
    },

    /** Los vendedores de una sucursal (`POST /erp/vendedores`, con la sesión
     *  firmada): para que quien no es vendedor elija uno. `null` = no se pudo. */
    async vendedores(sucursal: string): Promise<{ clave: string; nombre: string }[] | null> {
      if (!base) return null;
      try {
        const res = await via.pedir("/erp/vendedores", {
          method: "POST",
          headers: { accept: "application/json", "content-type": "application/json" },
          body: JSON.stringify({ sesion: firmaDeLaSesion(), sucursal }),
        });
        if (!res.ok) return null;
        const r = z.object({ vendedores: z.array(VendedorZ).max(400) }).safeParse(await res.json());
        return r.success ? r.data.vendedores : null;
      } catch {
        return null;
      }
    },

    /** ¿El ERP ya guarda el pedido en la sucursal de la cuenta? `null` = no se
     *  pudo preguntar (se queda lo que se sabía). */
    async envioReal(): Promise<boolean | null> {
      if (!base) return null;
      try {
        const res = await via.pedir("/erp/capacidades", {
          headers: { accept: "application/json" },
        });
        if (!res.ok) return null;
        const r = z.object({ envioReal: z.boolean() }).safeParse(await res.json());
        return r.success ? r.data.envioReal : null;
      } catch {
        return null;
      }
    },
  };
}

export type ClienteDelBridge = ReturnType<typeof crearClienteDelBridge>;

const ENV = (import.meta as { env?: Record<string, string | undefined> }).env ?? {};

/** El modo de esta app (`VITE_ERP_MODO`, `VITE_ERP_BRIDGE_URL`). */
export const MODO_DEL_ERP: ModoDeConexion = modoDeConexion({
  VITE_ERP_MODO: ENV["VITE_ERP_MODO"],
  VITE_ERP_BRIDGE_URL: ENV["VITE_ERP_BRIDGE_URL"],
});

/** La URL del bridge cuando el navegador le habla directo (modo `directo`);
 *  null en los otros modos. La usa el envío del pedido (`EnvioAlPuntoDeVenta`). */
export const URL_DEL_BRIDGE: string | null =
  MODO_DEL_ERP === "directo"
    ? (ENV["VITE_ERP_BRIDGE_URL"] ?? "").replace(/\/+$/, "") || null
    : null;

/** El cliente de la app. */
export const bridge: ClienteDelBridge = crearClienteDelBridge({
  modo: MODO_DEL_ERP,
  base: MODO_DEL_ERP === "directo" ? ENV["VITE_ERP_BRIDGE_URL"] : null,
  ruta: rutaAlBridge,
});

/* ── HOOKS ─────────────────────────────────────────────────────────────────
 * Caché en memoria por llave: la misma consulta en la misma sesión no vuelve
 * a pegarle al bridge (la ficha se abre y se cierra muchas veces).
 *
 * POLÍTICA DE REVALIDACIÓN (v44) · lo que cambia durante el día —existencias y
 * precios (`articulo:`) y el catálogo de productos— es VOLÁTIL: su copia en
 * memoria vale `EDAD_MAXIMA_VOLATIL_MS`. Se vuelve a pedir:
 *   · al abrir una prenda (el hook se monta y su copia ya es vieja),
 *   · al volver a la ventana (focus/visibilitychange; como mucho 1 vez cada
 *     `EDAD_MAXIMA_VOLATIL_MS`),
 *   · antes de cerrar el pedido (`revalidarExistencias` pide `?fresco=1`).
 * La geometría (vistas, posiciones) y los catálogos no se revalidan: el
 * bridge los guarda 10-60 min y casi no cambian. */

export const EDAD_MAXIMA_VOLATIL_MS = 30_000;
/* «cliente-pedidos:» (2026-11-12): el historial se revalida; si no, el pedido
 * recién levantado no salía como la última compra en toda la sesión. */
const VOLATILES = [
  "articulo:",
  "productos",
  "precios:",
  "existencias:",
  "modelo:",
  "cliente-pedidos:",
];
export const esVolatil = (llave: string) => VOLATILES.some((p) => llave.startsWith(p));

const cache = new Map<string, { p: Promise<DelErp<unknown> | null>; t: number }>();

function consultar<T>(
  llave: string,
  f: () => Promise<DelErp<T> | null>,
  edadMaximaMs = Number.POSITIVE_INFINITY,
  reloj: () => number = Date.now,
) {
  const previo = cache.get(llave);
  if (previo && reloj() - previo.t <= edadMaximaMs) return previo.p as Promise<DelErp<T> | null>;
  const p = f();
  cache.set(llave, { p: p as Promise<DelErp<unknown> | null>, t: reloj() });
  /* Un fallo no se queda en caché: la siguiente vez se reintenta. */
  void p.then((r) => {
    if ((!r || r.copiaLocal) && cache.get(llave)?.p === p) cache.delete(llave);
    if (r) resueltos.set(llave, r);
  });
  return p;
}

/* LO YA RESUELTO, SIN ESPERAR (Diego, 2026-10-21: «al llegar no se vea ese
 * jalón»). La caché guarda promesas, y una promesa resuelta igual se lee un
 * cuadro después: el catálogo se pintaba con las 512 curadas y luego saltaba
 * al catálogo vivo. Aquí queda la última respuesta de cada llave para que el
 * hook la entregue YA en su primer render; la revalidación sigue igual. */
const resueltos = new Map<string, DelErp<unknown> | null>();

/** Lo consultado es de UNA cuenta y UNA sucursal: al entrar otra persona,
 *  salir o cambiar de sucursal, se olvida todo lo que hay en memoria para que
 *  las existencias de una sucursal no se enseñen como de otra. */
export function olvidarConsultas(): void {
  cache.clear();
  resueltos.clear();
}
const yaResuelto = <T>(llave: string | null): { llave: string | null; r: DelErp<T> | null } =>
  llave && resueltos.has(llave)
    ? { llave, r: resueltos.get(llave) as DelErp<T> | null }
    : { llave: null, r: null };

/** PRECARGA DEL CATÁLOGO EN SEGUNDO PLANO (Diego, 2026-10-21). Se llama desde
 *  que empieza el pedido (`Armar`): pide `/erp/productos` y, si se le dan, los
 *  artículos de la primera página (para saber cuáles están agotados). Con la
 *  misma caché que los hooks: al entrar al catálogo ya está resuelto. Sin
 *  bridge no hace nada. */
export function precargarProductos(): Promise<DelErp<ProductoDelErp[]> | null> {
  if (!bridge.activo) return Promise.resolve(null);
  return consultar("productos", () => bridge.productos(), EDAD_MAXIMA_VOLATIL_MS);
}
export function precargarArticulos(skus: readonly string[]): void {
  if (!bridge.activo) return;
  for (const s of skus.map((x) => x.trim().toUpperCase()).filter(Boolean))
    void consultar(`articulo:${s}`, () => bridge.articulo(s), EDAD_MAXIMA_VOLATIL_MS);
}
/** Expuesto para las pruebas de la política de revalidación. */
export const consultarConCache = consultar;

/** Solo para pruebas: vacía la caché en memoria. */
export const vaciarCacheDelBridge = () => {
  cache.clear();
  resueltos.clear();
};

/* Época de revalidación: al subir, los hooks de llaves volátiles vuelven a
 * pedir si su copia pasó la edad máxima. */
let epoca = 0;
let ultimaRevalidacion = 0;
const oyentesDeEpoca = new Set<() => void>();
export function revalidarVolatiles(forzar = false, reloj: () => number = Date.now): boolean {
  if (!forzar && reloj() - ultimaRevalidacion < EDAD_MAXIMA_VOLATIL_MS) return false;
  ultimaRevalidacion = reloj();
  if (forzar) for (const k of [...cache.keys()]) if (esVolatil(k)) cache.delete(k);
  epoca += 1;
  oyentesDeEpoca.forEach((f) => f());
  return true;
}
function useEpoca(activa: boolean): number {
  return useSyncExternalStore(
    (f) => {
      oyentesDeEpoca.add(f);
      return () => void oyentesDeEpoca.delete(f);
    },
    () => (activa ? epoca : 0),
    () => 0,
  );
}
if (typeof window !== "undefined" && bridge.activo) {
  const alVolver = () => {
    if (typeof document === "undefined" || document.visibilityState !== "hidden")
      revalidarVolatiles();
  };
  window.addEventListener("focus", alVolver);
  document.addEventListener("visibilitychange", alVolver);
}

/* EL ERP VOLVIÓ: LO QUE FALLÓ SE VUELVE A PEDIR (V8). Los reintentos de una
 * consulta duran ≈1 min; en una caída más larga la pantalla se quedaba con la
 * copia hasta salir y volver a entrar. Cuando el bridge pasa de caído/copia a
 * vivo tras `CAIDA_LARGA_MS` o más, sube esta época y los hooks cuya última
 * respuesta fue una falla piden de nuevo. El umbral evita un ciclo: un recurso
 * que falla solo (fuera de contrato) marca «caído» y la salud lo regresa a
 * «vivo» en segundos; eso no es una caída y no rearma nada. */
export const CAIDA_LARGA_MS = 20_000;
let epocaDeRegreso = 0;
const oyentesDeRegreso = new Set<() => void>();
/** Para las pruebas: la regla pura de cuándo rearmar. */
export function crearVigiaDeRegreso(alRegresar: () => void, reloj: () => number = Date.now) {
  let caidoDesde: number | null = null;
  return (modo: EstadoDelBridge["modo"]) => {
    if (modo === "caido" || modo === "copia") caidoDesde ??= reloj();
    else if (modo === "vivo") {
      const desde = caidoDesde;
      caidoDesde = null;
      if (desde !== null && reloj() - desde >= CAIDA_LARGA_MS) alRegresar();
    }
  };
}
if (typeof window !== "undefined" && bridge.activo) {
  const vigia = crearVigiaDeRegreso(() => {
    epocaDeRegreso += 1;
    oyentesDeRegreso.forEach((f) => f());
  });
  bridge.suscribir(() => vigia(bridge.estado().modo));
}
function useEpocaDeRegreso(activa: boolean): number {
  return useSyncExternalStore(
    (f) => {
      oyentesDeRegreso.add(f);
      return () => void oyentesDeRegreso.delete(f);
    },
    () => (activa ? epocaDeRegreso : 0),
    () => 0,
  );
}

/** Esperas entre reintentos de una consulta fallida (≈1 min en total). */
export const REINTENTOS_DE_CONSULTA_MS: readonly number[] = [1500, 3000, 6000, 12000, 20000, 20000];

function useConsulta<T>(
  llave: string | null,
  f: () => Promise<DelErp<T> | null>,
  esperaMs = 0,
): { r: DelErp<T> | null; cargando: boolean } {
  const [estado, setEstado] = useState<{ llave: string | null; r: DelErp<T> | null }>(() =>
    yaResuelto<T>(llave),
  );
  const volatil = !!llave && esVolatil(llave);
  const epocaVista = useEpoca(volatil);
  const regreso = useEpocaDeRegreso(!!llave);
  useEffect(() => {
    if (!llave || !bridge.activo) return;
    let vivo = true;
    let id: ReturnType<typeof setTimeout>;
    /* UNA CONSULTA QUE FALLA SE VUELVE A PEDIR SOLA (V8, 2026-12-03). Antes un
     * solo tropiezo (429, tiempo agotado, un corte de red de segundos) dejaba
     * el dato en `null` hasta salir y volver a entrar a la pantalla: en el
     * estudio de bordado eso eran las posiciones —los puntos verdes— perdidas.
     * Ahora, mientras la pantalla siga abierta, se reintenta con espera
     * creciente; la copia local se sigue enseñando entre intentos. */
    const pedir = (intento: number) => {
      void consultar(llave, f, volatil ? EDAD_MAXIMA_VOLATIL_MS : undefined).then((r) => {
        if (!vivo) return;
        setEstado({ llave, r });
        const fallo = !r || r.copiaLocal;
        if (fallo && intento < REINTENTOS_DE_CONSULTA_MS.length)
          id = setTimeout(() => pedir(intento + 1), REINTENTOS_DE_CONSULTA_MS[intento]);
      });
    };
    id = setTimeout(() => pedir(0), esperaMs);
    return () => {
      vivo = false;
      clearTimeout(id);
    };
    // `f` cambia en cada render; la llave ya la identifica.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [llave, esperaMs, epocaVista, regreso]);
  const listo = estado.llave === llave;
  return {
    r: listo ? estado.r : null,
    cargando: !!llave && bridge.activo && !listo,
  };
}

/** «hace 12 s», «hace 3 min», «hace 2 h»: la edad de un dato del ERP. */
export function haceCuanto(alIso: string, ahora: number = Date.now()): string {
  const s = Math.max(0, Math.round((ahora - new Date(alIso).getTime()) / 1000));
  if (!Number.isFinite(s)) return "hora desconocida";
  if (s < 60) return `hace ${s} s`;
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  return `hace ${Math.floor(s / 3600)} h`;
}

/** «EN VIVO» SÓLO SI ES RECIENTE (auditoría 2026-11-14): la pastilla decía
 *  «ERP en vivo · hace 11 min» —y en naranja aun con «hace 0 s»—. La edad es
 *  la de la última respuesta buena; pasado `VIVO_RECIENTE_MS` ya no se llama
 *  «en vivo» (la pastilla vuelve a preguntar la salud para refrescarla), y el
 *  tono de advertencia queda para lo que de verdad está viejo o caído. */
export const VIVO_RECIENTE_MS = 2 * 60_000;
export const DATO_VIEJO_MS = 10 * 60_000;

function edadMs(alIso: string, ahora: number): number {
  const t = new Date(alIso).getTime();
  return Number.isFinite(t) ? Math.max(0, ahora - t) : Number.POSITIVE_INFINITY;
}

/** «ok» = conectado y sin pasar de `DATO_VIEJO_MS`; «aviso» = viejo, copia o caído. */
export function tonoDelAviso(
  e: EstadoDelBridge,
  ahora: number = Date.now(),
): "ok" | "aviso" | null {
  if (e.modo === "vivo") return edadMs(e.al, ahora) > DATO_VIEJO_MS ? "aviso" : "ok";
  if (e.modo === "copia" || e.modo === "caido") return "aviso";
  return null;
}

/** El texto de la pastilla del pie según el estado del bridge; `null` = no se pinta. */
export function textoDelAviso(e: EstadoDelBridge, ahora: number = Date.now()): string | null {
  if (e.modo === "vivo")
    return edadMs(e.al, ahora) <= VIVO_RECIENTE_MS
      ? `ERP en vivo · ${haceCuanto(e.al, ahora)}`
      : `ERP conectado · último dato ${haceCuanto(e.al, ahora)}`;
  if (e.modo === "copia")
    return `ERP sin conexión · copia de las ${new Date(e.al).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}`;
  /* Con el puente remoto se sabe por qué: se dice, sin culpar a quien atiende. */
  if (e.modo === "caido")
    return e.motivo ? `ERP sin conexión · ${TEXTO_DEL_MOTIVO[e.motivo]}` : "ERP sin conexión";
  return null;
}

export function useEstadoDelBridge(): EstadoDelBridge {
  return useSyncExternalStore(bridge.suscribir, bridge.estado, bridge.estado);
}

export function useSaludDelErp() {
  return useConsulta("salud", () => bridge.salud());
}

/** Clientes del ERP; espera 250 ms entre teclas y pide desde tres letras. */
export function useClientesDelErp(q: string) {
  const t = q.trim();
  return useConsulta(
    t.length >= 3 ? `clientes:${t.toLowerCase()}` : null,
    () => bridge.clientes(t),
    250,
  );
}

export function useArticuloDelErp(sku: string | null | undefined) {
  const s = (sku ?? "").trim().toUpperCase();
  return useConsulta(s ? `articulo:${s}` : null, () => bridge.articulo(s));
}

/** «Actualizar precios» (UscConsultaPedido.cs:629-667, EditorPedido.cs:2500-2508):
 *  vuelve a leer el artículo en vivo —el bridge salta su caché con `?fresco=1`—.
 *  Nada se recalcula aquí: los montos los calcula el servidor. */
export function useArticuloDelErpActualizable(sku: string | null | undefined) {
  const s = (sku ?? "").trim().toUpperCase();
  const [vuelta, setVuelta] = useState(0);
  const llave = s ? (vuelta ? `articulo:${s}#${vuelta}` : `articulo:${s}`) : null;
  const r = useConsulta(llave, () => bridge.articulo(s, vuelta > 0));
  const actualizar = useCallback(() => setVuelta((v) => v + 1), []);
  return { ...r, actualizar };
}

export function useProductosDelErp() {
  return useConsulta("productos", () => bridge.productos());
}

/** El tipo de prenda de un SKU (padre de 10, padre+color o completo).
 *  `r.datos === null` = el ERP no tiene ese SKU padre; `r === null` = sin ERP. */
export function useTipoPrendaDelErp(sku: string | null | undefined) {
  /* Sin la talla pegada («GOCSTP0A2801U-UN»): el bridge sólo acepta 10–15
   * caracteres y daba 400, y la prenda se quedaba sin posiciones vivas. */
  const s = (sku ?? "").trim().toUpperCase().split("-")[0]!;
  return useConsulta(s.length >= 10 ? `tipo-prenda:${s}` : null, () => bridge.tipoPrenda(s));
}

/** Las vistas de un tipo de prenda; `null` como consulta = no consultar. */
export function useVistasDelErp(c: ConsultaDeVistas | null) {
  const q = c && c.clase.trim() ? query(c) : null;
  return useConsulta(q ? `vistas:${q}` : null, () => bridge.vistas(c as ConsultaDeVistas));
}

/** Regiones, posiciones y medidas por talla de una vista; `null` = no consultar. */
export function usePosicionesDelErp(c: ConsultaDePosiciones | null) {
  const q = c && c.vista.trim() && c.clase.trim() ? query(c) : null;
  return useConsulta(q ? `posiciones:${q}` : null, () =>
    bridge.posiciones(c as ConsultaDePosiciones),
  );
}

/** Cuántas prendas usan cada posición de la clase («agregar posiciones»). */
export function usePosicionesAgregadasDelErp(clase: string | null) {
  const c = (clase ?? "").trim();
  return useConsulta(c ? `posiciones-agregadas:${c}` : null, () => bridge.posicionesAgregadas(c));
}

/** Los logotipos del cliente en el ERP; `null` = no consultar. */
export function useLogotiposDelCliente(cliente: string | null) {
  const c = (cliente ?? "").trim().toUpperCase();
  return useConsulta(c ? `cliente-logotipos:${c}` : null, () => bridge.logotiposDelCliente(c));
}

/** 2026-10-15 · El historial de uso de los logotipos del cliente; `null` = no consultar. */
export function useUsoDeLogotiposDelCliente(cliente: string | null) {
  const c = (cliente ?? "").trim().toUpperCase();
  return useConsulta(c ? `cliente-logotipos-uso:${c}` : null, () =>
    bridge.usoDeLogotiposDelCliente(c),
  );
}

/** v45 · Las últimas compras del cliente registrado; `null` = no consultar. */
export function usePedidosDelCliente(cliente: string | null, n = 5) {
  const c = (cliente ?? "").trim().toUpperCase();
  /* «Reintentar» (hallazgo 93): una vuelta nueva es otra llave, no la caída
   * que quedó en memoria. */
  const [vuelta, setVuelta] = useState(0);
  const base = c ? `cliente-pedidos:${c}:${n}` : null;
  const r = useConsulta(base && vuelta ? `${base}#${vuelta}` : base, () =>
    bridge.pedidosDelCliente(c, n),
  );
  const reintentar = useCallback(() => setVuelta((v) => v + 1), []);
  return { ...r, reintentar };
}

/** 2026-11-24 · La lista TOTAL de pedidos del cliente («Historial de
 *  pedidos»). Se pide al identificar al cliente (precarga) y se comparte por
 *  llave con el panel. */
export function useHistorialDelCliente(cliente: string | null) {
  const c = (cliente ?? "").trim().toUpperCase();
  const [vuelta, setVuelta] = useState(0);
  const base = c ? `cliente-pedidos:todos:${c}` : null;
  const r = useConsulta(base && vuelta ? `${base}#${vuelta}` : base, () =>
    bridge.historialDelCliente(c),
  );
  const reintentar = useCallback(() => setVuelta((v) => v + 1), []);
  return { ...r, reintentar };
}

/** v44 · «LO QUE SUELE COMPRAR» (Diego, 2026-11-30). Lo comprado por el
 *  cliente en 24 meses (`/clientes/:clave/prendas`), en renglones planos para
 *  `calcularHabituales`. Caché de 10 min por cliente. Si la ruta no contesta
 *  (bridge sin la ruta nueva), RESPALDO: los modelos de sus últimos 5
 *  resúmenes (`?n=5`, la misma llave que el historial; `?todos=1` no trae
 *  modelos). El estado está ATADO a la clave: con otro cliente, lo del
 *  anterior no se entrega nunca (ni un cuadro). `null` = no consultar. */
export const CACHE_HABITUALES_MS = 10 * 60_000;
export type HabitualesDelErp = {
  compras: CompraDePrenda[];
  origen: "prendas" | "resumenes";
  /** Cuándo se leyó (ms): el «ahora» de la afinidad, fijo mientras dura la caché. */
  ahora: number;
};
export function cargarComprasDelCliente(
  clave: string,
  reloj: () => number = Date.now,
): Promise<HabitualesDelErp | null> {
  const c = clave.trim().toUpperCase();
  return consultar(
    `cliente-prendas:${c}`,
    async (): Promise<DelErp<HabitualesDelErp> | null> => {
      const r = await bridge.prendasDelCliente(c);
      if (r?.datos)
        return {
          ...r,
          datos: { compras: aplanarPrendas(r.datos), origen: "prendas", ahora: reloj() },
        };
      const res = await consultar(
        `cliente-pedidos:${c}:5`,
        () => bridge.pedidosDelCliente(c, 5),
        EDAD_MAXIMA_VOLATIL_MS,
      );
      if (!res?.datos) return null;
      return {
        ...res,
        datos: { compras: comprasDesdeResumenes(res.datos), origen: "resumenes", ahora: reloj() },
      };
    },
    CACHE_HABITUALES_MS,
    reloj,
  ).then((r) => r?.datos ?? null);
}
export function useComprasDelCliente(cliente: string | null): {
  datos: HabitualesDelErp | null;
  cargando: boolean;
} {
  const c = (cliente ?? "").trim().toUpperCase();
  const llave = c && bridge.activo ? c : null;
  const [estado, setEstado] = useState<{ llave: string; datos: HabitualesDelErp | null } | null>(
    null,
  );
  useEffect(() => {
    if (!llave) return;
    let vivo = true;
    void cargarComprasDelCliente(llave).then((datos) => vivo && setEstado({ llave, datos }));
    return () => {
      vivo = false;
    };
  }, [llave]);
  const listo = !!llave && estado?.llave === llave;
  return { datos: listo ? estado.datos : null, cargando: !!llave && !listo };
}

/** 2026-12-09 · «Hilos que más usa este cliente» (Diego): los colores de sus
 *  textos bordados, por `cve_color`. Caché de 10 min por cliente, atada a la
 *  clave. Sin bridge, sin la ruta (bridge viejo: 404) o sin historial, `[]`:
 *  la pantalla simplemente no enseña la fila. `null` = no consultar. */
export function useHilosDeTextoDelCliente(cliente: string | null): HiloDeTextoDelCliente[] {
  const c = (cliente ?? "").trim().toUpperCase();
  const llave = c && bridge.activo ? c : null;
  const [estado, setEstado] = useState<{ llave: string; datos: HiloDeTextoDelCliente[] } | null>(
    null,
  );
  useEffect(() => {
    if (!llave) return;
    let vivo = true;
    void consultar(
      `cliente-hilos-de-texto:${llave}`,
      () => bridge.hilosDeTextoDelCliente(llave),
      CACHE_HABITUALES_MS,
    )
      .then((r) => vivo && setEstado({ llave, datos: r?.datos ?? [] }))
      .catch(() => vivo && setEstado({ llave, datos: [] }));
    return () => {
      vivo = false;
    };
  }, [llave]);
  return llave && estado?.llave === llave ? estado.datos : SIN_HILOS_DE_TEXTO;
}
const SIN_HILOS_DE_TEXTO: HiloDeTextoDelCliente[] = [];

/** 2026-12-09 · «Ventas acumuladas» (Diego): las ventas del cliente por mes en
 *  los últimos 6 meses. Se pide SÓLO al abrir la hoja (`null` = no consultar).
 *  `datos` null con `cargando` false = el ERP no contestó: la hoja lo dice y
 *  ofrece `reintentar` (una vuelta nueva es otra llave, como el historial). */
export function useVentasAcumuladasDelCliente(cliente: string | null) {
  const c = (cliente ?? "").trim().toUpperCase();
  const [vuelta, setVuelta] = useState(0);
  const base = c ? `cliente-ventas-acumuladas:${c}` : null;
  const r = useConsulta(base && vuelta ? `${base}#${vuelta}` : base, () =>
    bridge.ventasAcumuladasDelCliente(c),
  );
  const reintentar = useCallback(() => setVuelta((v) => v + 1), []);
  return { ...r, reintentar };
}

/** Las claves de tamaño que el ERP acepta; `null` = no consultar. */
export function useTamanoLogoDelErp(c: ConsultaDeTamanoLogo | null) {
  const q = c && c.bordado.trim() ? query(c) : null;
  return useConsulta(q ? `tamano-logo:${q}` : null, () =>
    bridge.tamanoLogo(c as ConsultaDeTamanoLogo),
  );
}

/* ── api v1 · hooks de los recursos nuevos ────────────────────────────────
 * `r.datos` llega `unknown`: el esquema lo fija `src/lib/erp/api-v1/*.ts` y
 * la pantalla lo estrecha con él. `null` como argumento = no consultar. */

/** Listas habilitadas, preferida y motivos del cliente. Nunca a copia. */
export function useListasDelCliente(clave: string | null) {
  const c = (clave ?? "").trim().toUpperCase();
  return useConsulta(c ? `cliente-listas:${c}` : null, () => bridge.listasDelCliente(c));
}

/** Precio por talla y color de un modelo (SKU 10 o 13) en una lista. Volátil.
 *  Es la MISMA ruta con que cobra el servidor (`precio-vivo.server.ts`); Paso 2
 *  enseña este precio. `actualizar` vuelve a leerlo («Actualizar precios»). */
export function usePreciosDelModelo(modelo: string | null, lista: string | null) {
  const m = (modelo ?? "").trim().toUpperCase();
  const l = (lista ?? "").trim();
  const [vuelta, setVuelta] = useState(0);
  const base = m && l ? `precios:${m}:${l}` : null;
  const r = useConsulta(base && vuelta ? `${base}#${vuelta}` : base, () => bridge.precios(m, l));
  const actualizar = useCallback(() => setVuelta((v) => v + 1), []);
  return { ...r, actualizar };
}

/** El precio vivo de TODO el pedido: una lectura de `/precios` por modelo ×
 *  lista, con las MISMAS llaves de caché que `usePreciosDelModelo` (Paso 2) y
 *  la misma ruta con que cobra el servidor. `null` mientras no llega o sin
 *  bridge; lo que no contestó no entra en la tabla (se queda la copia). */
export function usePreciosVivosDelPedido(
  pares: ReadonlyArray<{ modelo: string; lista: string }>,
): TablaDePreciosVivos | null {
  const pedir = pares
    .map((p) => ({ ...p, m: p.modelo.trim().toUpperCase(), l: listaErp(p.lista) }))
    .filter((p) => p.m);
  const llave = [...new Set(pedir.map((p) => `${p.m}:${p.l}|${p.lista}`))].sort().join(",");
  const epocaVista = useEpoca(true);
  const [estado, setEstado] = useState<{ llave: string; tabla: TablaDePreciosVivos } | null>(null);
  useEffect(() => {
    if (!llave || !bridge.activo) return;
    let vivo = true;
    void Promise.all(
      pedir.map((p) =>
        consultar(`precios:${p.m}:${p.l}`, () => bridge.precios(p.m, p.l), EDAD_MAXIMA_VOLATIL_MS)
          .catch(() => null)
          .then((respuesta) => ({ modelo: p.modelo, lista: p.lista, respuesta })),
      ),
    ).then((rs) => vivo && setEstado({ llave, tabla: tablaDeLasRespuestas(rs) }));
    return () => {
      vivo = false;
    };
    // `pedir` cambia en cada render; la llave ya lo identifica.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [llave, epocaVista]);
  return estado && estado.llave === llave ? estado.tabla : null;
}

/** Modelos de una clase (familia) del catálogo. */
export function useModelos(clase: string | null) {
  const c = (clase ?? "").trim();
  return useConsulta(c ? `modelos:${c}` : null, () => bridge.modelos(c));
}

/** Un modelo de 13: tallas, precio × lista y existencia de la sucursal. Volátil. */
export function useModelo(sku13: string | null) {
  const s = (sku13 ?? "").trim().toUpperCase();
  return useConsulta(s.length === 13 ? `modelo:${s}` : null, () => bridge.modelo(s));
}

/** Existencias de un SKU 13 en todas las sucursales. Volátil. */
export function useExistencias(sku13: string | null) {
  const s = (sku13 ?? "").trim().toUpperCase();
  return useConsulta(s.length === 13 ? `existencias:${s}` : null, () => bridge.existencias(s));
}

/** Catálogo de hilos activos del ERP (pvcatcolor: clave, nombre, RGB). */
export function useHilosDelErp() {
  return useConsulta("hilos", () => bridge.hilos());
}

/** Sucursales del ERP (sin contraseñas). */
/** 2026-10-16 · Ficha de recodificación de un logotipo (dueña, estatus, lista
 *  negra, ya recodificado aquí). `null` = no consultar. */
export function useFichaDeRecodificacion(clave: string | null, sucursal: string) {
  const c = (clave ?? "").trim().toUpperCase();
  return useConsulta(c ? `logotipo-recod:${c}:${sucursal}` : null, () =>
    bridge.fichaRecodificacion(c, sucursal),
  );
}

/** 2026-12-21 · Hilos de un logotipo existente; `null` = no consultar. */
export function useHilosDeLogotipo(clave: string | null) {
  const c = (clave ?? "").trim().toUpperCase();
  return useConsulta(c ? `logotipo-hilos:${c}` : null, () => bridge.hilosDeLogotipo(c));
}

/** 2026-10-18 · Buscador de logotipos de todas las sucursales; `null` = no consultar. */
export function useLogotiposEnSucursales(
  q: string | null,
  sucursal: string,
  alcance: "todas" | "sucursal" = "todas",
) {
  const t = q === null ? null : q.trim().toUpperCase();
  const s = sucursal.trim().toUpperCase();
  return useConsulta(t !== null && s ? `logotipos-suc:${alcance}:${s}:${t}` : null, () =>
    bridge.logotiposEnSucursales(t ?? "", s, alcance),
  );
}

/** 2026-10-18 · Digitalizaciones por sucursal (vivo; la copia la pone `resumenPorSucursal`). */
export function useDigitalizacionesPorSucursal(activo = true) {
  return useConsulta(activo ? "logotipos-por-sucursal" : null, () =>
    bridge.digitalizacionesPorSucursal(),
  );
}

export function useSucursales() {
  return useConsulta("sucursales", () => bridge.sucursales());
}

/** ¿Todas las tallas del modelo están agotadas (ni tienda ni almacén)? Un
 *  artículo sin tallas NO cuenta como agotado: no se sabe. */
export function modeloAgotado(art: Pick<ArticuloDelErp, "tallas"> | null | undefined): boolean {
  /* Regla del NT (estado-de-talla.ts R10/R11): una vigente cuya familia no
   * está en pvValidaExiClase se pide sobre producción aunque no haya pieza,
   * así que NO cuenta como agotada. */
  return (
    !!art &&
    art.tallas.length > 0 &&
    art.tallas.every(
      (t) =>
        estadoDeTalla(t) === "agotada" &&
        (t.traspasos ?? 0) <= 0 &&
        (t.descontinuada || t.tipo === 2 || t.validaExistencia !== false),
    )
  );
}

/** Los modelos (SKU de 13) de esta página del catálogo que el ERP da por
 *  completamente agotados. Sin ERP, el conjunto vacío. */
export function useAgotadosDelErp(skus: readonly string[]): ReadonlySet<string> {
  const llave = skus.map((s) => s.trim().toUpperCase()).join(",");
  /* Si la precarga ya trajo los artículos, el primer render ya sabe cuáles
   * están agotados: la tarjeta no cambia después de pintarse. */
  const [agotados, setAgotados] = useState<ReadonlySet<string>>(() => {
    if (!llave) return new Set();
    const lista = llave.split(",");
    return new Set(
      lista.filter((s) =>
        modeloAgotado((resueltos.get(`articulo:${s}`) as DelErp<ArticuloDelErp> | null)?.datos),
      ),
    );
  });
  useEffect(() => {
    if (!llave || !bridge.activo) return;
    let vivo = true;
    const lista = llave.split(",");
    void Promise.all(
      lista.map((s) =>
        consultar(`articulo:${s}`, () => bridge.articulo(s), EDAD_MAXIMA_VOLATIL_MS),
      ),
    ).then((rs) => {
      if (!vivo) return;
      setAgotados(new Set(lista.filter((_, i) => modeloAgotado(rs[i]?.datos))));
    });
    return () => {
      vivo = false;
    };
  }, [llave]);
  return agotados;
}
