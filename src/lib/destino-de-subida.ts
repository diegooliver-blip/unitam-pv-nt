/* A DÓNDE MANDA EL CÓDIGO QR DEL LOGOTIPO · y por qué no basta con
 * `window.location.origin`.
 *
 * ── POR QUÉ ESTO VIVE APARTE DE `relay-logo.ts` ────────────────────────────
 *
 * Esto es aritmética sobre una cadena de texto: no toca la red, no guarda
 * nada, no depende del servidor. Vivía dentro de `relay-logo.ts`, que sí abre
 * funciones de servidor con `createServerFn`, y eso lo volvía IMPOSIBLE de
 * probar: un eval de `evals/datos/` corre con `tsx` sobre Node pelado, y ahí
 * `@tanstack/react-start` ni siquiera resuelve. La regla más delicada del
 * camino del logotipo era la única sin una sola aserción, y no por descuido
 * sino porque el archivo donde estaba no se dejaba importar.
 *
 * Separada, se prueba. `relay-logo.ts` la vuelve a exportar, así que para
 * quien la usa no cambió nada.
 *
 * ── EL DEFECTO QUE CIERRA ──────────────────────────────────────────────────
 *
 * El QR se pintaba con `${window.location.origin}/subir/${sesion}`, tal cual.
 * Eso es correcto SOLO si la dirección que tiene la tablet en la barra también
 * existe desde el celular del cliente, y casi nunca es así:
 *
 *   · `localhost:8080` —el servidor de desarrollo— es la peor de todas. El
 *     celular escanea, abre `http://localhost:8080/subir/…` y resuelve
 *     `localhost` A SÍ MISMO. No hay error, no hay 404: el teléfono intenta
 *     conectarse a un servidor suyo que no existe y se queda en blanco. Se ve
 *     como «el código no me manda a ningún lado», que es exactamente el
 *     reporte que llegó.
 *   · Una IP de red local (`192.168.x.x`, `10.x.x.x`, `172.16-31.x.x`) sí
 *     funciona, pero solo si el celular está en la MISMA Wi-Fi. En mostrador,
 *     el cliente está en datos móviles.
 *   · Una dirección pública funciona siempre.
 *
 * Esto no se arregla adivinando: se arregla SABIENDO cuál de los tres casos es
 * y diciéndolo. Si hay una dirección pública configurada, se usa esa y punto;
 * si no, se usa la de la barra y la pantalla avisa con todas sus letras qué
 * puede pasar. Un código que no puede funcionar no se pinta como si pudiera.
 */

/* ═══════════════════════════════════════════════════════════════════════════
 * LA SESIÓN
 * ═══════════════════════════════════════════════════════════════════════════ */

/** El formato de id de sesión que acepta el servidor.
 *
 *  Vive aquí, y no dentro del validador de `publicarLogo`, porque quien genera
 *  el id y quien lo acepta tienen que estar de acuerdo. Cuando el patrón y el
 *  generador viven en archivos distintos, un cambio en el generador se
 *  convierte en un rechazo silencioso: el celular sube la imagen, el servidor
 *  la descarta por «Sesión inválida», y la tablet se queda esperando para
 *  siempre. Una sola fuente, y un eval que comprueba que siguen de acuerdo. */
export const PATRON_SESION = /^[a-z0-9]{6,32}$/;

/** `true` si el id tiene la forma que el servidor acepta. */
export const sesionValida = (sesion: string): boolean => PATRON_SESION.test(sesion);

/** Un id de sesión nuevo, aleatorio y de un solo uso.
 *
 *  14 caracteres de base 36 en minúsculas. El aislamiento de la subida depende
 *  de que sea imposible de adivinar: es lo único que separa el arte que sube
 *  un cliente de la tablet de otra sucursal. */
export function nuevaSesion(): string {
  const b = new Uint8Array(8);
  crypto.getRandomValues(b);
  return Array.from(b, (n) => n.toString(36).padStart(2, "0"))
    .join("")
    .slice(0, 14);
}

/* ═══════════════════════════════════════════════════════════════════════════
 * EL DESTINO
 * ═══════════════════════════════════════════════════════════════════════════ */

/** Qué tan lejos llega la dirección que lleva el código. */
export type Alcance =
  /** Cualquier celular, con datos o con Wi-Fi. */
  | "publica"
  /** Solo un celular conectado a la misma red que la tablet. */
  | "red-local"
  /** Ningún celular. La tablet se está viendo a sí misma. */
  | "no-sale-de-la-tablet"
  /** No hay dirección de la cual hablar: el código no lleva a ningún lado. */
  | "sin-direccion";

export type DestinoDeSubida = {
  /** La dirección completa que se codifica en el QR. */
  url: string;
  alcance: Alcance;
  /** Qué hay que saber antes de enseñarle el código al cliente. `null` cuando
   *  no hay nada que advertir. */
  aviso: string | null;
};

/** `true` si el nombre de máquina apunta a la propia máquina. */
const esLaMismaMaquina = (host: string): boolean =>
  host === "localhost" ||
  host === "127.0.0.1" ||
  host === "::1" ||
  host === "[::1]" ||
  host.endsWith(".localhost");

/** `true` si es una IP de las reservadas para redes privadas (RFC 1918). */
function esDeRedLocal(host: string): boolean {
  const p = host.split(".").map((n) => Number(n));
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    /* No es una IPv4: un `.local` de mDNS tampoco sale de la red. */
    return host.endsWith(".local");
  }
  if (p[0] === 10) return true;
  if (p[0] === 192 && p[1] === 168) return true;
  if (p[0] === 172 && p[1]! >= 16 && p[1]! <= 31) return true;
  /* 169.254.x.x es autoconfiguración: tampoco sale. */
  if (p[0] === 169 && p[1] === 254) return true;
  return false;
}

/** A dónde mandar al celular para que suba su logotipo.
 *
 *  `VITE_URL_PUBLICA` manda sobre todo lo demás: es la manera de decirle a una
 *  tablet que corre en `localhost` cuál es su dirección de verdad. Sin ella se
 *  usa la de la barra y se declara hasta dónde llega. */
export function destinoDeSubida(sesion: string, origen?: string): DestinoDeSubida {
  /* DE DÓNDE SALE LA BASE es una cosa; HASTA DÓNDE LLEGA es otra, y se
   * comprueban por separado. La primera versión daba por pública cualquier
   * dirección que viniera de `VITE_URL_PUBLICA`, y en desarrollo esa variable
   * la inyecta Vite con la IP de RED de la máquina: la pantalla habría
   * prometido «funciona con datos móviles» sobre un 172.16.x.x. La base la
   * decide la configuración; el alcance lo decide la dirección. */
  const publica = (import.meta.env?.["VITE_URL_PUBLICA"] as string | undefined)?.trim();
  const base = publica
    ? publica.replace(/\/+$/, "")
    : (origen ?? (typeof window === "undefined" ? "" : window.location.origin));
  const url = `${base}/subir/${sesion}`;

  let host = "";
  try {
    host = new URL(base).hostname;
  } catch {
    host = "";
  }

  /* SIN HOST NO HAY PROMESA QUE HACER. Pasa cuando la página se arma en el
   * servidor —no hay `window` del cual sacar la barra— o cuando lo que llegó
   * no es una dirección. Antes esto caía hasta el final y salía como
   * «publica», con `aviso: null`: la pantalla habría jurado que el código
   * funciona con datos móviles sobre una ruta relativa que no lleva a ningún
   * lado. Un hueco se declara, no se rellena con optimismo. */
  if (host === "") {
    return {
      url,
      alcance: "sin-direccion",
      aviso:
        "Todavía no se sabe por qué dirección se está abriendo el sistema, así que este " +
        "código no lleva a ningún lado. Define VITE_URL_PUBLICA con la dirección pública " +
        "de la sucursal.",
    };
  }

  if (esLaMismaMaquina(host)) {
    return {
      url,
      alcance: "no-sale-de-la-tablet",
      aviso:
        `Este código lleva a «${base}», que para el celular del cliente es él mismo: ` +
        `va a abrir una página en blanco. Abre el sistema por su dirección de red o por la ` +
        `dirección pública de la sucursal, o define VITE_URL_PUBLICA.`,
    };
  }

  if (esDeRedLocal(host)) {
    return {
      url,
      alcance: "red-local",
      aviso:
        `Este código lleva a «${base}», que es una dirección de la red de la sucursal: ` +
        `funciona si el celular del cliente está conectado a la misma Wi-Fi. Con datos ` +
        `móviles no va a abrir.`,
    };
  }

  return { url, alcance: "publica", aviso: null };
}
