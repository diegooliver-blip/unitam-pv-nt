import { z } from "zod";

import { ErrorDePlataforma } from "@/server/plataforma/errores";

/* EL CLIENTE DE LA API v1 DEL ERP · del servidor de Vercel al bridge, por el túnel.
 *
 * Contrato: `docs/erp/api-v1-contrato.md`. Guía del túnel: `docs/erp/tunel.md`.
 *
 *   función de servidor (src/server/erp/*.ts)
 *     ──Authorization: Bearer <ERP_API_KEY>  [+ CF-Access-Client-Id/Secret]──▶
 *   Cloudflare Tunnel ──▶ bridge `/api/v1/*` (PC de UNITAM) ──▶ SQL
 *
 * ── POR QUÉ `.server.ts` ───────────────────────────────────────────────────
 * El sufijo hace que el build FALLE si algo del navegador lo importa (igual
 * que `src/server/clientes/indice.server.ts`). Las funciones de servidor lo
 * cargan con `import()` DENTRO del handler.
 *
 * ── LO QUE NUNCA SALE DE AQUÍ ──────────────────────────────────────────────
 * Ni la key, ni la URL del túnel, ni el cuerpo crudo del bridge. Todo fallo se
 * convierte en un `ErrorDePlataforma` con frase fija; el detalle técnico que
 * sirve para depurar (ruta-plantilla, status, ms) va a UNA línea de log JSON
 * sin host ni cabeceras. `reglas-erp-proxy.ts` lo verifica con un fetch falso.
 *
 * ── TRADUCCIÓN DE ESTADOS DEL BRIDGE ───────────────────────────────────────
 *   400        → ENTRADA_INVALIDA (la entrada ya se validó aquí; si el bridge
 *                la rechaza, es desajuste de contrato y se dice genérico)
 *   401 / 403  → SERVICIO_NO_CONFIGURADO: la key falta, venció, se revocó o no
 *                tiene el scope/sucursal. La colaboradora no lo puede arreglar;
 *                Sistemas sí, con la referencia. Mismo mensaje para ambos.
 *   404        → `null` si la llamada lo permite (`nullSi404`), si no INTERNO
 *   429        → DEMASIADAS_PETICIONES con los segundos de `Retry-After`
 *   5xx, red, tiempo agotado → INTERNO con la frase «el ERP no responde»
 *   respuesta que no pasa el esquema → INTERNO «forma inesperada»
 */

/* ── Tiempos por recurso ────────────────────────────────────────────────── */

/** Tope de cada llamada, en ms. Salen del contrato del encargo:
 *  búsqueda 6 s, detalle 8 s, catálogo 15 s, artículo 45 s (tallas × listas ×
 *  existencias de todas las sucursales es la consulta más pesada). */
export const TIMEOUTS_MS = {
  busqueda: 6_000,
  detalle: 8_000,
  catalogo: 15_000,
  articulo: 45_000,
} as const;

export type ClaseDeTimeout = keyof typeof TIMEOUTS_MS;

/* ── La envoltura del contrato ──────────────────────────────────────────── */

/** `{ datos, origen, al }` (contrato §Interfaces). Las páginas traen además
 *  `total` y `mas`, que se conservan. */
export function sobre<T extends z.ZodType>(datos: T) {
  /* Sin `.loose()`: lo que el contrato no nombra se descarta, y así tampoco
   * viaja al navegador algo que el bridge haya agregado por error. */
  return z.object({
    datos,
    origen: z.enum(["vivo", "snapshot", "simulado"]),
    al: z.string(),
    total: z.number().int().nonnegative().optional(),
    mas: z.boolean().optional(),
  });
}

/* ── Configuración (sólo process.env, nunca VITE_) ──────────────────────── */

export type EntornoApiErp = {
  url: string;
  key: string;
  accesoId: string | null;
  accesoSecreto: string | null;
};

const MENSAJE_SIN_ERP =
  "El ERP no responde en este momento. Intenta de nuevo en un minuto; si sigue, avísale a Sistemas con el número de referencia.";
const MENSAJE_FORMA =
  "El ERP contestó algo que no se esperaba. Avísale a Sistemas con el número de referencia.";
const MENSAJE_LLAVE =
  "La conexión con el ERP no está autorizada en el servidor. Avísale a Sistemas con el número de referencia.";

/** Lee y valida la configuración. Lanza SERVICIO_NO_CONFIGURADO (sin nombrar
 *  variables ni valores) si falta algo o la URL no es segura. */
export function leerEntornoApiErp(
  env: Record<string, string | undefined> = process.env,
): EntornoApiErp {
  const url = env["ERP_API_URL"]?.trim() ?? "";
  const key = env["ERP_API_KEY"]?.trim() ?? "";
  if (!url || !key) throw new ErrorDePlataforma("SERVICIO_NO_CONFIGURADO");
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new ErrorDePlataforma("SERVICIO_NO_CONFIGURADO");
  }
  /* La key viaja en una cabecera: por http en claro sólo hacia la propia
   * máquina (pruebas con el bridge local). */
  const local = u.hostname === "127.0.0.1" || u.hostname === "localhost";
  if (u.protocol !== "https:" && !(u.protocol === "http:" && local)) {
    throw new ErrorDePlataforma("SERVICIO_NO_CONFIGURADO");
  }
  const base = u.origin + u.pathname.replace(/\/+$/, "").replace(/\/api\/v1$/, "");
  const accesoId = env["CF_ACCESS_CLIENT_ID"]?.trim() || null;
  const accesoSecreto = env["CF_ACCESS_CLIENT_SECRET"]?.trim() || null;
  /* El par va completo o no va. */
  if (!!accesoId !== !!accesoSecreto) throw new ErrorDePlataforma("SERVICIO_NO_CONFIGURADO");
  return { url: base, key, accesoId, accesoSecreto };
}

/* ── La llamada ─────────────────────────────────────────────────────────── */

export type OpcionesDeLlamada<S extends z.ZodType> = {
  query?: Record<string, string | number | boolean | undefined | null>;
  esquema: S;
  timeoutMs: number;
  /** El 404 es una respuesta válida («no existe») y se devuelve `null`. */
  nullSi404?: boolean;
  /** Cuerpo JSON (POST). Hoy ningún recurso lo usa: el flete quedó fuera del
   *  modo servidor (orden de Diego 2026-10-07). Un POST no se
   *  reintenta: no es idempotente a ojos del bridge (bitácora, límite). */
  cuerpo?: Record<string, unknown>;
};

export type DependenciasDelCliente = {
  fetch: typeof fetch;
  env: Record<string, string | undefined>;
  registrar: (linea: Record<string, unknown>) => void;
  /** La sesión de la tablet en esta petición (cabecera X-Unitam-Sesion). */
  firma: () => string | null;
};

/** La firma de la sesión que trae la petición en curso, o `null` fuera de una. */
async function firmaDeLaPeticion(): Promise<string | null> {
  try {
    const [{ getRequest }, { CABECERA_DE_SESION }] = await Promise.all([
      import("@tanstack/react-start/server"),
      import("@/lib/erp/sesion-firmada"),
    ]);
    return getRequest().headers.get(CABECERA_DE_SESION);
  } catch {
    return null;
  }
}

const RUTA_SANA = /^\/[A-Za-z0-9/_\-.%]*$/;

function logPorOmision(l: Record<string, unknown>) {
  console.log(JSON.stringify({ nivel: "info", evento: "erp-api", ...l }));
}

/** Arma un cliente con dependencias inyectables (el eval pasa un fetch falso). */
export function crearClienteApi(dep: Partial<DependenciasDelCliente> = {}) {
  const f = dep.fetch ?? globalThis.fetch;
  const registrar = dep.registrar ?? logPorOmision;

  return async function llamarApi<S extends z.ZodType>(
    /** Ruta bajo `/api/v1`, con los segmentos ya codificados. */
    ruta: string,
    op: OpcionesDeLlamada<S>,
  ): Promise<z.output<S> | null> {
    if (!RUTA_SANA.test(ruta) || ruta.includes("..")) {
      throw new ErrorDePlataforma("INTERNO");
    }
    /* EL SERVIDOR DE IIS NO TIENE API CON LLAVE (2026-12-28, V12). Ahí el bridge vive
     * en la misma máquina (ERP_BRIDGE_URL_INTERNA, la escribe INSTALAR) y valida la
     * sesión de la tablet. Sin este camino, cada función de servidor nueva que usaba
     * `llamarApi` contestaba SERVICIO_NO_CONFIGURADO sólo en la sucursal (el cupo
     * Super Fast y las existencias nacionales de la V12, reproducido en el simulador
     * de IIS); en Vercel y en las pruebas sí servían. Sólo consultas (GET): un POST
     * no se desvía. Con la API configurada no cambia nada. */
    const envDelCliente = dep.env ?? process.env;
    if (op.cuerpo === undefined) {
      const B = await import("./bridge-interno.server");
      if (!B.hayApiConLlave(envDelCliente) && B.baseDelBridgeInterno(envDelCliente)) {
        const firma = dep.firma ? dep.firma() : await firmaDeLaPeticion();
        if (firma) {
          const query: Record<string, string> = {};
          for (const [k, v] of Object.entries(op.query ?? {}))
            if (v !== undefined && v !== null && v !== "") query[k] = String(v);
          const t0 = Date.now();
          try {
            const r = await B.leerDelBridgeInterno(
              ruta,
              {
                query,
                esquema: op.esquema,
                timeoutMs: op.timeoutMs,
                ...(op.nullSi404 ? { nullSi404: true } : {}),
                firma,
              },
              { env: envDelCliente, ...(dep.fetch ? { fetch: dep.fetch } : {}) },
            );
            registrar({
              ruta: ruta.replace(/\/[^/]*\d[^/]*/g, "/:id"),
              camino: "bridge-local",
              ms: Date.now() - t0,
            });
            return r;
          } catch (e) {
            registrar({
              ruta: ruta.replace(/\/[^/]*\d[^/]*/g, "/:id"),
              camino: "bridge-local",
              fallo: e instanceof Error ? e.message.slice(0, 80) : "desconocido",
              ms: Date.now() - t0,
            });
            throw new ErrorDePlataforma("INTERNO", MENSAJE_SIN_ERP);
          }
        }
      }
    }
    const entorno = leerEntornoApiErp(envDelCliente);
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(op.query ?? {})) {
      if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
    }
    const destino = `${entorno.url}/api/v1${ruta}${qs.size ? `?${qs}` : ""}`;
    const cabeceras: Record<string, string> = {
      authorization: `Bearer ${entorno.key}`,
      accept: "application/json",
    };
    const esPost = op.cuerpo !== undefined;
    if (esPost) cabeceras["content-type"] = "application/json";
    if (entorno.accesoId && entorno.accesoSecreto) {
      cabeceras["cf-access-client-id"] = entorno.accesoId;
      cabeceras["cf-access-client-secret"] = entorno.accesoSecreto;
    }
    /* La plantilla para el log: sin query (puede traer un nombre de cliente). */
    const plantilla = ruta.replace(/\/[^/]*\d[^/]*/g, "/:id");

    const t0 = Date.now();
    let respuesta: Response | null = null;
    let intentos = 0;
    let fallo: "red" | "tiempo" | null = null;

    /* Un solo reintento, y sólo por fallo de RED (conexión rechazada,
     * reinicio del túnel), y sólo en GET (idempotente). Un tiempo agotado NO se
     * reintenta: duplicaría la espera de la colaboradora. */
    /* El reintento cabe DENTRO del mismo tope (hallazgo 41): antes cada
     * intento tenía el suyo y la llamada podía durar 2 × tope, más de lo que
     * espera el navegador (`TIMEOUT_POR_RECURSO_MS` = tope + 1,5 s), que
     * cortaba y daba por caída una respuesta que sí iba a llegar. */
    const limite = t0 + op.timeoutMs;
    while (intentos < (esPost ? 1 : 2)) {
      const resta = limite - Date.now();
      if (intentos > 0 && resta < Math.min(500, op.timeoutMs / 4)) break;
      intentos += 1;
      const control = new AbortController();
      const reloj = setTimeout(() => control.abort(), Math.max(1, resta));
      try {
        respuesta = await f(destino, {
          method: esPost ? "POST" : "GET",
          headers: cabeceras,
          ...(esPost ? { body: JSON.stringify(op.cuerpo) } : {}),
          signal: control.signal,
          redirect: "error",
        });
        fallo = null;
        break;
      } catch {
        fallo = control.signal.aborted ? "tiempo" : "red";
        if (fallo === "tiempo") break;
      } finally {
        clearTimeout(reloj);
      }
    }

    const status = respuesta?.status ?? 0;
    registrar({ ruta: plantilla, status, fallo, intentos, ms: Date.now() - t0 });

    if (!respuesta) throw new ErrorDePlataforma("INTERNO", MENSAJE_SIN_ERP);

    if (status === 404 && op.nullSi404) return null;
    if (status === 400) throw new ErrorDePlataforma("ENTRADA_INVALIDA");
    if (status === 401 || status === 403) {
      throw new ErrorDePlataforma("SERVICIO_NO_CONFIGURADO", MENSAJE_LLAVE);
    }
    if (status === 429) {
      const s = Math.min(300, Math.max(1, Number(respuesta.headers.get("retry-after")) || 5));
      throw new ErrorDePlataforma(
        "DEMASIADAS_PETICIONES",
        `El ERP está recibiendo demasiadas consultas. Espera ${s} s y vuelve a intentar.`,
        undefined,
        s,
      );
    }
    if (status >= 500 || status === 0) throw new ErrorDePlataforma("INTERNO", MENSAJE_SIN_ERP);
    if (status < 200 || status >= 300) throw new ErrorDePlataforma("INTERNO", MENSAJE_FORMA);

    let cuerpo: unknown;
    try {
      cuerpo = await respuesta.json();
    } catch {
      throw new ErrorDePlataforma("INTERNO", MENSAJE_FORMA);
    }
    const r = op.esquema.safeParse(cuerpo);
    if (!r.success) {
      registrar({
        ruta: plantilla,
        validacion: r.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.code}`),
      });
      throw new ErrorDePlataforma("INTERNO", MENSAJE_FORMA);
    }
    return r.data;
  };
}

/** El cliente de producción: `fetch` global y `process.env`. */
export const llamarApi = crearClienteApi();

/** Codifica un segmento de ruta (clave de cliente, SKU). */
export const seg = (v: string): string => encodeURIComponent(v);
