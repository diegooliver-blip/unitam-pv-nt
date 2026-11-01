/* REDIS CON TOPE · el cliente de Upstash que usan el relevo del QR, el buzón
 * al PV y el puente remoto.
 *
 * Por omisión `@upstash/redis` (1.35) reintenta CINCO veces con espera
 * exponencial (≈4 s de esperas) y cada `fetch` va sin tiempo de espera: un
 * Redis colgado deja la función colgada hasta el tope de Vercel. Y su opción
 * `signal` NO sirve para cortar: al abortar, el cliente devuelve el motivo del
 * aborto COMO SI FUERA el resultado del comando (`{ result: "Aborted" }`), o
 * sea, una falla callada. Por eso el tope va por fuera, con `conTope`, que sí
 * rechaza. */

type ClienteRedis = import("@upstash/redis").Redis;

/** Tope por comando hacia Redis (REST de Upstash: normalmente < 100 ms). */
export const TOPE_REDIS_MS = 5_000;

/** Credenciales del entorno (Marketplace de Vercel o Upstash directo). */
export function credencialesRedis(
  env: Record<string, string | undefined> | undefined = typeof process === "undefined"
    ? undefined
    : process.env,
): { url: string; token: string } | null {
  if (!env) return null;
  const url = (env["KV_REST_API_URL"] ?? env["UPSTASH_REDIS_REST_URL"])?.trim();
  const token = (env["KV_REST_API_TOKEN"] ?? env["UPSTASH_REDIS_REST_TOKEN"])?.trim();
  return url && token ? { url, token } : null;
}

/** Cliente con reintentos acotados (uno, a 200 ms). Importación dinámica: el
 *  módulo sólo existe en el servidor. */
export async function clienteRedis(cred: { url: string; token: string }): Promise<ClienteRedis> {
  const { Redis } = await import("@upstash/redis");
  return new Redis({
    ...cred,
    automaticDeserialization: false,
    retry: { retries: 1, backoff: () => 200 },
  });
}

/** Rechaza si `p` no termina en `ms`. No cancela la petición de fondo (Upstash
 *  no lo permite sin mentir, ver arriba), pero la función deja de esperarla. */
export function conTope<T>(p: Promise<T>, que: string, ms = TOPE_REDIS_MS): Promise<T> {
  let reloj: ReturnType<typeof setTimeout> | undefined;
  const corte = new Promise<never>((_, rechazar) => {
    reloj = setTimeout(() => rechazar(new Error(`Redis no contestó en ${ms} ms (${que})`)), ms);
  });
  return Promise.race([p, corte]).finally(() => clearTimeout(reloj));
}
