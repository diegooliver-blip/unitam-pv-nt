/* EL PUENTE REMOTO AL ERP · la lógica pura (Diego, 2026-10-28).
 *
 * «Cualquier laptop, en cualquier red, debe poder hacer TODO el flujo contra el
 * ERP» durante las semanas de prueba, hasta que UNITAM instale la
 * infraestructura oficial. Guía completa: `docs/erp/puente-remoto.md`.
 *
 *   laptop ──/api/puente/*──▶ Vercel ──x-puente-llave──▶ túnel rápido de
 *   Cloudflare (*.trycloudflare.com) ──▶ bridge, puerto del puente (8788,
 *   todo con llave) ──▶ SQL por la VPN de la PC SISTEMAS11
 *
 * La URL del túnel cambia en cada arranque de cloudflared: el bridge la anuncia
 * a `/api/puente/registro` (con la llave compartida) y la vuelve a anunciar
 * cada `LATIDO_DEL_PUENTE_MS`; Redis la guarda con `TTL_DEL_PUENTE_S`. Si el
 * latido deja de llegar, el registro caduca solo y la salud lo dice.
 *
 * Este archivo es sólo aritmética: la usan el bridge (`bridge/puente-remoto.ts`),
 * la puerta de Vercel (`src/server/erp/puente.ts`) y el navegador
 * (`src/lib/erp/ruta-al-bridge.ts`). Espejo: `evals/datos/reglas-puente-remoto.ts`. */

import { CABECERA_DE_SESION, leerSesionFirmada } from "./sesion-firmada";

export const RUTA_DEL_PUENTE = "/api/puente";
export const RUTA_REGISTRO_DEL_PUENTE = `${RUTA_DEL_PUENTE}/registro`;
export const RUTA_SALUD_DEL_PUENTE = `${RUTA_DEL_PUENTE}/salud`;
/** La única ruta que el bridge contesta en el puerto del puente sin tocar el SQL:
 *  prueba que el túnel, la puerta y la llave sirven. */
export const RUTA_PING_DEL_PUENTE = "/erp/puente/ping";

/** Cabecera con la llave compartida (Vercel → bridge). Nunca llega al navegador. */
export const CABECERA_LLAVE_DEL_PUENTE = "x-puente-llave";
/** Cabecera con la IP de la laptop, para el límite por IP del bridge (detrás del
 *  túnel todas las peticiones llegan de 127.0.0.1). */
export const CABECERA_CLIENTE_DEL_PUENTE = "x-puente-cliente";
/** Cabecera de diagnóstico que la puerta de Vercel pone en sus propias fallas. */
export const CABECERA_ESTADO_DEL_PUENTE = "x-puente";

export const LLAVE_REDIS_DEL_PUENTE = "pvpuente:vigente";
export const LATIDO_DEL_PUENTE_MS = 60_000;
/** Tres latidos perdidos y el registro caduca. */
export const TTL_DEL_PUENTE_S = 200;
/** Latidos fallidos seguidos tras los que el bridge relanza cloudflared. */
export const LATIDOS_FALLIDOS_PARA_RELANZAR = 3;

/** Sólo túneles rápidos de Cloudflare: la puerta de Vercel jamás reenvía la
 *  llave a otro host, aunque alguien con la llave registrara otra URL. */
const PATRON_TUNEL = /^https:\/\/[a-z0-9]+(?:-[a-z0-9]+)*\.trycloudflare\.com$/;

export function urlDeTunelValida(url: unknown): url is string {
  return typeof url === "string" && url.length <= 200 && PATRON_TUNEL.test(url);
}

/** La URL del túnel en una línea de la salida de cloudflared, o null.
 *  (cloudflared la imprime en un recuadro: `|  https://xxx.trycloudflare.com  |`.) */
export function urlDelTunelEnTexto(texto: string): string | null {
  for (const m of texto.matchAll(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/gi)) {
    const url = m[0].toLowerCase();
    /* `api.trycloudflare.com` es el servicio que reparte túneles, no uno. */
    if (url !== "https://api.trycloudflare.com" && urlDeTunelValida(url)) return url;
  }
  return null;
}

/* ── Lo que la puerta de Vercel deja pasar ─────────────────────────────── */

/** ¿Este método + camino puede viajar por el puente? Lecturas (`GET /erp/…`) y
 *  la autorización del flete (POST, sólo compara). El pedido NO: escribe en el
 *  ERP y ya tiene su camino durable (el buzón, `docs/erp/buzon-pedido-pv.md`). */
export function caminoDelPuentePermitido(metodo: string, camino: string): boolean {
  if (!camino.startsWith("/erp/") || camino.length > 300) return false;
  /* El host es fijo (el túnel); esto sólo cierra rarezas de ruta. `%2F` sí
   * pasa: una clave de cliente puede traer «/» codificada. */
  if (/\.\.|\/\/|\\|%2e%2e|%5c/i.test(camino)) return false;
  if (camino.startsWith("/erp/puente/")) return false;
  /* Las ventas son del informe de negocio, no de la tablet: agregados de años
   * con nombres e importes de clientes (auditoría 2026-11-12). Sólo en la PC
   * del ERP y con llave `ventas:leer` (bridge/servidor.ts). */
  if (/^\/erp\/ventas-/i.test(camino)) return false;
  const m = metodo.toUpperCase();
  if (m === "GET" || m === "HEAD")
    return !/^\/erp\/(pedido-pv|autorizar-flete|iniciar-sesion|cerrar-sesion|vendedores)\/?$/.test(
      camino,
    );
  /* `pedido-pv/revisar` sólo compara (bitácora CIE-02): no llama al SP ni guarda nada. */
  /* `iniciar-sesion` (2026-12-07) también sólo lee y compara. */
  /* `cerrar-sesion` (2026-12-14) revoca en el bridge la firma que se cierra. */
  if (m === "POST")
    return /^\/erp\/(autorizar-flete|iniciar-sesion|cerrar-sesion|vendedores|pedido-pv\/revisar)\/?$/.test(
      camino,
    );
  return false;
}

/* ── La sesión en cada llamada (seguridad, 2026-12-14) ─────────────────────
 *
 * Hasta hoy la puerta no le pedía nada al visitante y ella misma ponía la
 * llave: `GET /api/puente/erp/clientes?q=mar` sin sesión devolvía 50 clientes
 * con RFC. Ahora todo camino con datos exige la sesión firmada que el bridge
 * entregó al iniciar sesión (`bridge/sesion.ts`, `firmarSesion`), en esta
 * cabecera. La pone UN solo lugar del navegador (`ruta-al-bridge.ts`). */

/** Cabecera con la sesión firmada (navegador → puerta → bridge). */
export const CABECERA_SESION = CABECERA_DE_SESION.toLowerCase();
/** Valor de `x-puente` cuando la puerta (o el bridge) rechazan la sesión. */
export const ESTADO_SIN_SESION = "sin-sesion";
/** Lo que el bridge nuevo anuncia en `GET /erp/capacidades`. */
export const CAPACIDAD_SESION_EN_CABECERA = "sesionEnCabecera";
/** Donde el bridge nuevo dice si una sesión sigue vigente (200 / 401). */
export const RUTA_SESION_VIGENTE = "/erp/sesion/vigente";

/** ¿Este camino se puede pedir SIN sesión? Sólo lo que hace falta antes de
 *  entrar (iniciar sesión, capacidades, salud, ping) y las imágenes que carga
 *  un `<img>` (que no puede mandar cabeceras): logotipo, posición y cinta.
 *  Todo lo demás —clientes, ficha, historial, pedidos, hoja, catálogo con
 *  precios y existencias, logotipos, contornos, listas, flete, vendedores— es
 *  PROTEGIDO. Lo que no se reconoce es protegido. */
export function caminoPublicoDelPuente(metodo: string, camino: string): boolean {
  const ruta = (camino.split("?")[0] ?? "").replace(/\/+$/, "");
  const m = metodo.toUpperCase();
  if (m === "POST") return ruta === "/erp/iniciar-sesion";
  if (m !== "GET" && m !== "HEAD") return false;
  if (ruta === "/erp/capacidades" || ruta === "/erp/health" || ruta === "/erp/ping") return true;
  return (
    /^\/erp\/logotipos\/[^/]+\/imagen$/.test(ruta) ||
    /^\/erp\/(posiciones|cintas)\/[^/]+\/imagen$/.test(ruta)
  );
}

/** ¿El cuerpo de `/erp/capacidades` anuncia la sesión en cabecera? */
export function anunciaSesionEnCabecera(cuerpo: unknown): boolean {
  if (!cuerpo || typeof cuerpo !== "object") return false;
  const c = cuerpo as Record<string, unknown>;
  const d = c["datos"];
  return (
    c[CAPACIDAD_SESION_EN_CABECERA] === true ||
    (!!d &&
      typeof d === "object" &&
      (d as Record<string, unknown>)[CAPACIDAD_SESION_EN_CABECERA] === true)
  );
}

export type FormaDeSesion = "ok" | "ausente" | "malformada" | "vencida";

/** La FORMA de una sesión firmada, sin el secreto (que sólo tiene el bridge).
 *  Formato de `firmarSesion` (`bridge/sesion.ts`): `<cuerpo>.<firma>`, los dos
 *  en base64url; el cuerpo es `{"u":"USUARIO","e":<vence en ms>,…}` y la firma
 *  un HMAC-SHA256 (32 bytes = 43 caracteres); 600 caracteres como mucho. El
 *  vencimiento va en claro: una sesión vencida se rechaza aquí mismo. La lee
 *  `leerSesionFirmada` (`sesion-firmada.ts`), la misma de las funciones de
 *  servidor: una sola regla.
 *
 *  OJO: esto NO prueba que la firma sea auténtica —alguien que conozca el
 *  formato puede armar una con forma buena—. Quien de verdad la comprueba es
 *  el bridge. Con un bridge viejo (sin `sesionEnCabecera`) es defensa PARCIAL. */
export function formaDeSesion(firma: unknown, ahora: number): FormaDeSesion {
  const r = leerSesionFirmada(typeof firma === "string" ? firma : null, ahora);
  if (r.ok) return "ok";
  return r.motivo === "ausente" ? "ausente" : r.motivo === "vencida" ? "vencida" : "malformada";
}

/** Cuándo vence una sesión con forma buena (ms), o null. */
export function vencimientoDeSesion(firma: string): number | null {
  const r = leerSesionFirmada(firma, 0);
  return r.ok ? r.sesion.vence : null;
}

/* ── El registro vigente ───────────────────────────────────────────────── */

export type RegistroDelPuente = {
  url: string;
  /** Cuándo arrancó este túnel (ISO). */
  desde: string;
  /** Último latido aceptado (ISO). */
  latido: string;
};

export function leerRegistroDelPuente(crudo: unknown): RegistroDelPuente | null {
  let v: unknown = crudo;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return null;
    }
  }
  if (!v || typeof v !== "object") return null;
  const r = v as Record<string, unknown>;
  if (!urlDeTunelValida(r["url"])) return null;
  if (typeof r["desde"] !== "string" || typeof r["latido"] !== "string") return null;
  if (Number.isNaN(Date.parse(r["desde"])) || Number.isNaN(Date.parse(r["latido"]))) return null;
  return { url: r["url"], desde: r["desde"], latido: r["latido"] };
}

/** El registro que queda tras un latido: si la URL es la misma se conserva su
 *  `desde`; si cambió (cloudflared se relanzó), empieza de nuevo. */
export function registroTrasLatido(
  previo: RegistroDelPuente | null,
  url: string,
  ahora: number,
): RegistroDelPuente {
  const al = new Date(ahora).toISOString();
  return { url, desde: previo && previo.url === url ? previo.desde : al, latido: al };
}

/** Segundos desde el último latido (redondeado). */
export const edadDelLatidoS = (r: RegistroDelPuente, ahora: number) =>
  Math.max(0, Math.round((ahora - Date.parse(r.latido)) / 1000));

/** Un registro cuyo latido pasó del TTL ya no vale aunque Redis lo devolviera. */
export const registroVigente = (r: RegistroDelPuente | null, ahora: number) =>
  !!r && edadDelLatidoS(r, ahora) <= TTL_DEL_PUENTE_S;

/** Llave compartida Vercel ↔ bridge: `ERP_PUENTE_LLAVE`, o la del buzón
 *  (`BUZON_PV_LLAVE`) que ya está en los dos lados. Mínimo 16 caracteres. */
export function llaveDelPuente(env: Record<string, string | undefined>): string | null {
  const v = (env["ERP_PUENTE_LLAVE"] ?? "").trim() || (env["BUZON_PV_LLAVE"] ?? "").trim();
  return v.length >= 16 ? v : null;
}

/* ── La red de la PC del bridge (caso real del 28-oct) ─────────────────────
 * La PC se conectó al Wi-Fi de la oficina (172.16.7.95/16) con la VPN también
 * arriba (empuja 172.16.0.0/16 por 172.17.23.133): las dos rutas pelean, el
 * 1433 de SERVERDB no contesta y el bridge decía «¿VPN conectada?» aunque sí lo
 * estaba. `/erp/puente/red` (puerto del puente) da este veredicto, sin IPs. */

export const RUTA_RED_DEL_PUENTE = "/erp/puente/red";

export type InterfazDeRed = { nombre: string; ip: string; mascara: string; interna: boolean };
export type VeredictoDeRed = "ok" | "vpn-caida" | "conflicto-de-rutas" | "sql-inalcanzable";
export type DiagnosticoDeRed = {
  veredicto: VeredictoDeRed;
  sqlAlcanzable: boolean;
  vpn: boolean;
  /** Una tarjeta que NO es la VPN está en la misma red que el SQL. */
  lanChocaConElSql: boolean;
  remedio: string | null;
};

const aNumero = (ip: string): number | null => {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((x) => !Number.isInteger(x) || x < 0 || x > 255)) return null;
  return ((p[0]! << 24) | (p[1]! << 16) | (p[2]! << 8) | p[3]!) >>> 0;
};
export const mismaRed = (a: string, b: string, mascara: string) => {
  const [x, y, m] = [aNumero(a), aNumero(b), aNumero(mascara)];
  return x !== null && y !== null && m !== null && m !== 0 && (x & m) >>> 0 === (y & m) >>> 0;
};
/** La tarjeta de OpenVPN (TAP/Wintun) o una IP del rango que reparte la VPN. */
export const esInterfazVpn = (i: InterfazDeRed) =>
  /openvpn|tap-windows|\btap\b|wintun|vpn/i.test(i.nombre) ||
  mismaRed(i.ip, "172.17.0.0", "255.255.0.0");

export const REMEDIO_DE_RED: Record<Exclude<VeredictoDeRed, "ok">, string> = {
  "vpn-caida":
    "La VPN de la PC SISTEMAS11 está desconectada: conéctala (el supervisor lo intenta solo).",
  "conflicto-de-rutas":
    "La PC SISTEMAS11 está en la red de la oficina (Wi-Fi/LAN 172.16.x) Y en la VPN: las rutas chocan. " +
    "En la oficina, desconecta la VPN (la LAN ya llega al SQL) o desconecta el Wi-Fi de la oficina; " +
    "o, como administrador, fija rutas /32 al SQL por una sola tarjeta (ver docs/erp/puente-remoto.md).",
  "sql-inalcanzable":
    "La VPN está arriba pero el SQL no contesta: puede ser el servidor o la VPN colgada. Reconecta la VPN.",
};

export function diagnosticoDeRed(
  interfaces: readonly InterfazDeRed[],
  ipDelSql: string | null,
  sqlAlcanzable: boolean,
): DiagnosticoDeRed {
  const externas = interfaces.filter((i) => !i.interna && aNumero(i.ip) !== null);
  const vpn = externas.some(esInterfazVpn);
  const lanChocaConElSql =
    !!ipDelSql && externas.some((i) => !esInterfazVpn(i) && mismaRed(i.ip, ipDelSql, i.mascara));
  const veredicto: VeredictoDeRed = sqlAlcanzable
    ? "ok"
    : vpn && lanChocaConElSql
      ? "conflicto-de-rutas"
      : vpn
        ? "sql-inalcanzable"
        : lanChocaConElSql
          ? "sql-inalcanzable"
          : "vpn-caida";
  return {
    veredicto,
    sqlAlcanzable,
    vpn,
    lanChocaConElSql,
    remedio: veredicto === "ok" ? null : REMEDIO_DE_RED[veredicto],
  };
}

/* ── El aviso honesto ──────────────────────────────────────────────────── */

/** Por qué no hubo ERP, dicho sin culpar a quien está en el mostrador. */
export type MotivoSinErp = "sin-tunel" | "tunel-caido" | "sin-red";

export const TEXTO_DEL_MOTIVO: Record<MotivoSinErp, string> = {
  "sin-tunel": "el enlace con la PC del ERP está apagado; avisa a Sistemas",
  "tunel-caido": "la PC del ERP no contesta; avisa a Sistemas",
  "sin-red": "no hay internet en este equipo",
};

/** El motivo de una respuesta fallida de la puerta de Vercel (cabecera `x-puente`). */
export function motivoDeLaPuerta(status: number, cabecera: string | null): MotivoSinErp | null {
  if (cabecera === "sin-tunel") return "sin-tunel";
  if (cabecera === "tunel-caido") return "tunel-caido";
  if (status === 502 || status === 503 || status === 504) return "tunel-caido";
  return null;
}
