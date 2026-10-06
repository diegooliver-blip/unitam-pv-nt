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
  CompraAnterior,
  PedidoDelErp,
  respuesta,
} from "@/lib/erp/contrato-bridge";

/* EL CLIENTE DEL BRIDGE DEL ERP (v41) · cómo la plataforma CONSUME el bridge.
 *
 * Tres estados, y la UI siempre sabe en cuál está:
 *
 *   · SIN ERP — `VITE_ERP_BRIDGE_URL` no está definida. Todo devuelve `null` y
 *     la plataforma se comporta exactamente como antes del bridge (índice de
 *     clientes, Lista de Precios OFICIAL, existencias «sin verificar»).
 *   · VIVO — el bridge contestó dentro de 4 s con una forma que pasa el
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

export const TIMEOUT_DEL_BRIDGE_MS = 4000;
const PREFIJO_COPIA = "unitam:erp:";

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
export type EstadoDelBridge =
  | { modo: "sin-erp" }
  | { modo: "sin-consultar" }
  | { modo: "vivo"; al: string }
  | { modo: "copia"; al: string }
  | { modo: "caido" };

/** La envoltura validada; Zod no infiere `datos` a través del genérico. */
type Envoltura<T> = { datos: T; origen: DelErp<T>["origen"]; al: string };

type Almacen = Pick<Storage, "getItem" | "setItem">;

export type OpcionesDelCliente = {
  /** URL base del bridge; vacía o ausente = modo «sin ERP». */
  base?: string | null | undefined;
  /** Inyectable para pruebas sin red. */
  fetch?: typeof fetch;
  /** Inyectable para pruebas; por omisión `localStorage` (si existe). */
  almacen?: Almacen | null;
  timeoutMs?: number;
};

function almacenPorOmision(): Almacen | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** `/erp/clientes` y `/erp/cliente/:clave` nunca se copian a la tablet. */
const esDeClientes = (ruta: string) =>
  ruta.startsWith("/erp/cliente") || ruta.startsWith("/erp/pedido/");

export function crearClienteDelBridge(op: OpcionesDelCliente = {}) {
  const base = (op.base ?? "").trim().replace(/\/+$/, "");
  const activo = base !== "";
  const almacen = op.almacen === undefined ? almacenPorOmision() : op.almacen;
  const timeout = op.timeoutMs ?? TIMEOUT_DEL_BRIDGE_MS;

  let estado: EstadoDelBridge = activo ? { modo: "sin-consultar" } : { modo: "sin-erp" };
  const oyentes = new Set<() => void>();
  const fijarEstado = (e: EstadoDelBridge) => {
    estado = e;
    oyentes.forEach((f) => f());
  };

  function leerCopia<T extends z.ZodTypeAny>(ruta: string, forma: T): DelErp<z.infer<T>> | null {
    if (esDeClientes(ruta)) return null;
    try {
      const raw = almacen?.getItem(PREFIJO_COPIA + ruta);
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
      almacen?.setItem(PREFIJO_COPIA + ruta, JSON.stringify(valor));
    } catch {
      /* Sin almacén (modo privado, cuota llena): no hay copia, nada más. */
    }
  }

  async function pedir<T extends z.ZodTypeAny>(
    ruta: string,
    forma: T,
  ): Promise<DelErp<z.infer<T>> | null> {
    if (!activo) return null;
    const hacer = op.fetch ?? (typeof fetch === "function" ? fetch : null);
    if (!hacer) return null;
    const corte = new AbortController();
    const reloj = setTimeout(() => corte.abort(), timeout);
    try {
      const res = await hacer(base + ruta, {
        signal: corte.signal,
        headers: { accept: "application/json" },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const crudo: unknown = await res.json();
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
      fijarEstado(
        d.origen === "snapshot" ? { modo: "copia", al: d.al } : { modo: "vivo", al: d.al },
      );
      return salida;
    } catch (err) {
      console.warn(`[erp] ${ruta}: ${err instanceof Error ? err.message : String(err)}`);
      const copia = leerCopia(ruta, forma);
      fijarEstado(copia ? { modo: "copia", al: copia.al } : { modo: "caido" });
      return copia;
    } finally {
      clearTimeout(reloj);
    }
  }

  return {
    activo,
    estado: () => estado,
    suscribir(f: () => void) {
      oyentes.add(f);
      return () => void oyentes.delete(f);
    },
    salud: () => pedir("/erp/health", SaludDelErp),
    clientes: (q: string) =>
      pedir(`/erp/clientes?q=${encodeURIComponent(q.trim())}`, z.array(ClienteDelErp)),
    /** Ficha del cliente elegido (`_Sel` + su fila del `_Lkp`). */
    cliente: (clave: string) =>
      pedir(`/erp/cliente/${encodeURIComponent(clave.trim())}`, FichaClienteDelErp),
    articulo: (sku: string, fresco = false) =>
      pedir(
        `/erp/articulo/${encodeURIComponent(sku.trim().toUpperCase())}${fresco ? "?fresco=1" : ""}`,
        ArticuloDelErp,
      ),
    productos: () => pedir("/erp/productos", z.array(ProductoDelErp)),
    familias: () => pedir("/erp/familias", z.array(FamiliaDelErp)),
    tiposPrenda: () => pedir("/erp/tipos-prenda", z.array(TipoPrendaDelErp)),
    tipoPrenda: (sku: string) =>
      pedir(`/erp/tipo-prenda/${encodeURIComponent(sku.trim().toUpperCase())}`, TipoPrendaDeSku),
    vistas: (c: ConsultaDeVistas) => pedir(`/erp/vistas?${query(c)}`, z.array(VistaDelErp)),
    /** OJO: la respuesta trae ~13 600 medidas (camisa 13); la copia local puede
     *  no caber en `localStorage` (se ignora sin romper). */
    posiciones: (c: ConsultaDePosiciones) => pedir(`/erp/posiciones?${query(c)}`, PosicionesDelErp),
    /** El grid de «agregar posiciones» del NT (spu_Posiciones_Grd): cuántas
     *  prendas usan cada clave + línea + sublínea de la clase. */
    posicionesAgregadas: (clase: string) =>
      pedir(`/erp/posiciones-agregadas?${query({ clase })}`, z.array(PosicionAgregadaDelErp)),
    /** Claves de tamaño (LG001A/C/B…) para un tipo e IdTamaño (Spu_SolLogObtieneTamanoLogo). */
    /** Logotipos que el cliente ya tiene en el ERP (spu_pvCatLogotipos_Grd).
     *  Empieza con /erp/cliente: nunca se copia a la tablet. */
    logotiposDelCliente: (cliente: string, q = "") =>
      pedir(
        `/erp/cliente-logotipos?${new URLSearchParams({ cliente, q }).toString()}`,
        z.array(LogotipoDelCliente),
      ),
    /** v45 · Las últimas N compras del cliente (Spu_Pedidos_Lkp + spu_Pedidos_Sel). */
    pedidosDelCliente: (clave: string, n = 5) =>
      pedir(
        `/erp/cliente/${encodeURIComponent(clave.trim())}/pedidos?n=${n}`,
        z.array(CompraAnterior),
      ),
    /** v45 · El detalle de una compra para «Comprar otra vez». */
    pedido: (serie: string, folio: string) =>
      pedir(
        `/erp/pedido/${encodeURIComponent(serie.trim())}/${encodeURIComponent(folio.trim())}`,
        PedidoDelErp,
      ),
    tamanoLogo: (c: ConsultaDeTamanoLogo) =>
      pedir(`/erp/tamano-logo?${query(c)}`, z.array(TamanoLogoDelErp)),
    /** AUTORIZACIÓN DE SUCURSAL PARA EL FLETE (`ValidarPaqueteria.cs:77+`,
     *  `EditorPedido.cs:2558`). La contraseña viaja UNA vez al bridge, que la
     *  compara con `PassOrig` (`POST /erp/autorizar-flete`); de vuelta llega
     *  sólo sí/no. Aquí no se guarda, no se copia, no se registra, no se
     *  reintenta ni pasa por la caché. `null` = no se pudo preguntar (sin
     *  bridge, caído, respuesta fuera de contrato o modo simulado). */
    async autorizarFlete(sucursal: string, contrasena: string): Promise<boolean | null> {
      if (!activo) return null;
      const hacer = op.fetch ?? (typeof fetch === "function" ? fetch : null);
      if (!hacer) return null;
      const corte = new AbortController();
      const reloj = setTimeout(() => corte.abort(), timeout);
      try {
        const res = await hacer(base + "/erp/autorizar-flete", {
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
      } catch {
        return null;
      } finally {
        clearTimeout(reloj);
      }
    },
  };
}

export type ClienteDelBridge = ReturnType<typeof crearClienteDelBridge>;

/** El cliente de la app. Sin `VITE_ERP_BRIDGE_URL` queda en modo «sin ERP». */
export const bridge: ClienteDelBridge = crearClienteDelBridge({
  base: (import.meta as { env?: Record<string, string | undefined> }).env?.["VITE_ERP_BRIDGE_URL"],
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
const VOLATILES = ["articulo:", "productos"];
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
  });
  return p;
}
/** Expuesto para las pruebas de la política de revalidación. */
export const consultarConCache = consultar;

/** Solo para pruebas: vacía la caché en memoria. */
export const vaciarCacheDelBridge = () => cache.clear();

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

function useConsulta<T>(
  llave: string | null,
  f: () => Promise<DelErp<T> | null>,
  esperaMs = 0,
): { r: DelErp<T> | null; cargando: boolean } {
  const [estado, setEstado] = useState<{ llave: string | null; r: DelErp<T> | null }>({
    llave: null,
    r: null,
  });
  const volatil = !!llave && esVolatil(llave);
  const epocaVista = useEpoca(volatil);
  useEffect(() => {
    if (!llave || !bridge.activo) return;
    let vivo = true;
    const id = setTimeout(() => {
      void consultar(llave, f, volatil ? EDAD_MAXIMA_VOLATIL_MS : undefined).then(
        (r) => vivo && setEstado({ llave, r }),
      );
    }, esperaMs);
    return () => {
      vivo = false;
      clearTimeout(id);
    };
    // `f` cambia en cada render; la llave ya la identifica.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [llave, esperaMs, epocaVista]);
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

/** El texto de la pastilla del pie según el estado del bridge; `null` = no se pinta. */
export function textoDelAviso(e: EstadoDelBridge, ahora: number = Date.now()): string | null {
  if (e.modo === "vivo") return `ERP en vivo · ${haceCuanto(e.al, ahora)}`;
  if (e.modo === "copia")
    return `ERP sin conexión · copia de las ${new Date(e.al).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}`;
  if (e.modo === "caido") return "ERP sin conexión";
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
  const s = (sku ?? "").trim().toUpperCase();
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

/** v45 · Las últimas compras del cliente registrado; `null` = no consultar. */
export function usePedidosDelCliente(cliente: string | null, n = 5) {
  const c = (cliente ?? "").trim().toUpperCase();
  return useConsulta(c ? `cliente-pedidos:${c}:${n}` : null, () =>
    bridge.pedidosDelCliente(c, n),
  );
}

/** Las claves de tamaño que el ERP acepta; `null` = no consultar. */
export function useTamanoLogoDelErp(c: ConsultaDeTamanoLogo | null) {
  const q = c && c.bordado.trim() ? query(c) : null;
  return useConsulta(q ? `tamano-logo:${q}` : null, () =>
    bridge.tamanoLogo(c as ConsultaDeTamanoLogo),
  );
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
  const [agotados, setAgotados] = useState<ReadonlySet<string>>(() => new Set());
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
