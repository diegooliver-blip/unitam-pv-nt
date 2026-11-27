/* EL CSRF DETRÁS DE IIS (Diego, 2026-11-25: «no me deja ni a mí ni a nadie leer el
 * código QR» en http://172.16.0.17:50797). · puro.
 *
 * La protección CSRF de TanStack Start (`createCsrfMiddleware`) acepta una
 * función de servidor si `Sec-Fetch-Site` es same-origin, o si el `Origin` /
 * `Referer` es el mismo origen que `request.url`. Por `http://` con IP el
 * navegador NO manda `Sec-Fetch-Site` (sólo va en contextos seguros), y detrás
 * del proxy de IIS (ARR sin `preserveHostHeader`) Node ve `http://127.0.0.1:3000`
 * mientras el navegador dice `http://172.16.0.17:50797`: no coinciden → 403
 * «Forbidden» en TODA función de servidor (QR, subida del celular, etc.). En
 * Vercel (https) no pasa: llega `Sec-Fetch-Site: same-origin`.
 *
 * Regla: el origen que dice el navegador vale si es (1) el mismo de la
 * petición, (2) el host que reenvía el proxy (`X-Forwarded-Host`), o (3) la
 * petición llegó a Node por el proxy local (host loopback: Node sólo escucha
 * en 127.0.0.1) y el origen es de la RED INTERNA (10/8, 172.16/12, 192.168/16,
 * 169.254/16, localhost, nombres sin punto y *.local/.lan/.internal/.intranet/.corp/.home.arpa/.test). Una página de internet sigue sin pasar. */

const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

export function esDeRedInterna(host: string): boolean {
  const h = host.toLowerCase();
  if (LOOPBACK.has(h)) return true;
  /* Nombres de la red interna (2026-11-27): un nombre sin punto («servidor-unitam»,
   * como lo resuelve la red de Windows) y los sufijos que no existen en internet. */
  if (h && !h.includes(".") && !h.includes(":")) return true;
  if (
    [".local", ".localhost", ".lan", ".internal", ".intranet", ".corp", ".home.arpa", ".test"].some(
      (s) => h.endsWith(s),
    )
  )
    return true;
  const p = h.split(".").map((n) => Number(n));
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  if (p[0] === 10) return true;
  if (p[0] === 192 && p[1] === 168) return true;
  if (p[0] === 172 && p[1]! >= 16 && p[1]! <= 31) return true;
  if (p[0] === 169 && p[1] === 254) return true;
  return false;
}

const urlDe = (v: string): URL | null => {
  try {
    return new URL(v);
  } catch {
    return null;
  }
};

/** ¿El origen que manda el navegador (`Origin`, o el origen del `Referer`)
 *  corresponde a ESTE sitio? `peticion` = lo que ve Node. */
export function origenDelSitio(
  origen: string,
  peticion: { url: string; headers: { get(nombre: string): string | null } },
): boolean {
  const o = urlDe(origen);
  const r = urlDe(peticion.url);
  if (!o || !r) return false;
  if (o.origin === r.origin) return true;
  const reenviado = peticion.headers.get("x-forwarded-host")?.split(",")[0]?.trim().toLowerCase();
  if (reenviado && o.host.toLowerCase() === reenviado) return true;
  return LOOPBACK.has(r.hostname.toLowerCase()) && esDeRedInterna(o.hostname);
}
