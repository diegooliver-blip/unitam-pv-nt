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
export const PATRON_SESION = /^[a-z0-9]{16,32}$/;

/** `true` si el id tiene la forma que el servidor acepta. */
export const sesionValida = (sesion: string): boolean => PATRON_SESION.test(sesion);

/** Largo del id que se genera. */
export const LARGO_SESION = 20;

const ALFABETO = "0123456789abcdefghijklmnopqrstuvwxyz";

/** Un id de sesión nuevo, aleatorio y de un solo uso.
 *
 *  20 caracteres de base 36 en minúsculas, cada uno uniforme (muestreo por
 *  rechazo: sin el sesgo de `byte % 36`) → log2(36^20) ≈ 103 bits. El
 *  aislamiento de la subida depende de que sea imposible de adivinar: es lo
 *  único que separa el arte que sube un cliente de la tablet de otra sucursal,
 *  y lo único que autoriza al celular —que no tiene cuenta— a escribir (ver
 *  `SIN_CUENTA` en `src/server/plataforma/contexto.ts`).
 *
 *  ANTES eran 14 caracteres y el patrón aceptaba 6: un id de 6 caracteres se
 *  adivina por fuerza bruta. El piso de 16 del patrón es el contrato. */
export function nuevaSesion(): string {
  let id = "";
  while (id.length < LARGO_SESION) {
    const b = new Uint8Array(32);
    crypto.getRandomValues(b);
    for (const n of b) {
      /* 252 = 36 × 7: lo que cae arriba se descarta para no sesgar. */
      if (n < 252 && id.length < LARGO_SESION) id += ALFABETO[n % 36];
    }
  }
  return id;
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

/* ═══════════════════════════════════════════════════════════════════════════
 * EL ALMACÉN DEL RELEVO · la segunda manera de que el código no funcione
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Que la dirección LLEGUE al celular es la mitad del problema. La otra mitad
 * es que la imagen que el celular sube tenga dónde caer para que ESTA pantalla
 * la encuentre. Son dos fallas independientes y ninguna tapa a la otra: con
 * una dirección pública perfecta y sin almacén compartido, el cliente sube su
 * logotipo, el celular dice «listo», y la tablet espera para siempre.
 *
 * El almacén compartido es la tabla `relevo_logo` de Supabase (ver
 * `supabase/migrations/…_relevo_logo.sql`). Sin entorno de Supabase,
 * `relay-logo.ts` cae a un `Map` en la memoria del proceso: sigue funcionando
 * en desarrollo —una sola máquina, un solo proceso— y no funciona en la
 * sucursal.
 *
 * ── POR QUÉ SE DICE POR AQUÍ Y NO POR OTRO LADO ────────────────────────────
 *
 * Esta pantalla ya tiene un sitio donde dice hasta dónde llega el código: el
 * `aviso`. Un segundo mecanismo de advertencia sería un segundo sitio que
 * mirar, y el que no se mira es el que miente. Va en el mismo renglón.
 *
 * ── LO QUE ESTE ARCHIVO PUEDE Y NO PUEDE SABER ─────────────────────────────
 *
 * Esto corre en el navegador de la tablet, así que solo ve las variables
 * `VITE_*` que Vite incrusta al compilar. La clave con la que el servidor
 * escribe en la tabla (`SUPABASE_SERVICE_ROLE_KEY`) no se ve desde aquí —ni
 * debe—. La comprobación de aquí se equivoca SIEMPRE hacia el mismo lado:
 * avisa de más si el entorno del servidor está completo y el del navegador no,
 * nunca de menos. La respuesta buena —la del servidor, que sí sabe— viaja en
 * `almacen` en cada respuesta de `relay-logo.ts`, y la pantalla del celular la
 * dice con todas sus letras.
 */

/** Si el arte que suba el celular cae en un almacén que la tablet pueda leer.
 *
 *  `"no-se-sabe"` es el caso en que no hay un entorno de compilación del cual
 *  hablar: un eval sobre Node pelado. La app corriendo —navegador o servidor—
 *  siempre tiene uno. Existe para que una prueba diga el estado en voz alta en
 *  lugar de heredar el de la máquina donde corre. */
export type RelevoCompartido = boolean | "no-se-sabe";

/** Qué almacén va a usar el relevo, hasta donde alcanza a ver el navegador. */
export function relevoEsCompartido(): RelevoCompartido {
  const env = import.meta.env as Record<string, string | undefined> | undefined;
  if (!env) return "no-se-sabe";
  return Boolean(env["VITE_SUPABASE_URL"]?.trim() && env["VITE_SUPABASE_PUBLISHABLE_KEY"]?.trim());
}

/** Lo que hay que decir cuando el arte no tiene dónde caer.
 *
 *  Nombra las dos variables a propósito: quien lee este aviso en mostrador le
 *  va a pasar la foto de la pantalla a quien configura el servidor, y «falta
 *  configurar Supabase» no le sirve a nadie. El build ya avisa de lo mismo por
 *  su lado, con «[seguridad] Sin SUPABASE_URL/VITE_SUPABASE_URL: connect-src
 *  queda en 'self'» (`lib/cabeceras-seguridad.ts`). */
export const AVISO_SIN_ALMACEN_COMPARTIDO =
  "El arte que suba el celular se queda en la memoria del servidor que lo reciba, así que " +
  "solo aparece aquí si el sistema corre en esta misma máquina: en la sucursal no va a " +
  "llegar. Faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en el entorno del servidor " +
  "(VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY para el navegador). El build ya lo " +
  "avisa: «[seguridad] Sin SUPABASE_URL/VITE_SUPABASE_URL: connect-src queda en 'self'».";

/** Junta lo que hay que decir de la dirección con lo que hay que decir del
 *  almacén. Los dos avisos son ciertos a la vez y se leen de corrido. */
function componerAviso(deLaDireccion: string | null, relevo: RelevoCompartido): string | null {
  if (relevo !== false) return deLaDireccion;
  if (!deLaDireccion) return AVISO_SIN_ALMACEN_COMPARTIDO;
  return `${deLaDireccion} Y hay algo más: ${AVISO_SIN_ALMACEN_COMPARTIDO}`;
}

/** A dónde mandar al celular para que suba su logotipo.
 *
 *  `VITE_URL_PUBLICA` manda sobre todo lo demás: es la manera de decirle a una
 *  tablet que corre en `localhost` cuál es su dirección de verdad. Sin ella se
 *  usa la de la barra y se declara hasta dónde llega.
 *
 *  `relevo` dice si el arte va a tener dónde caer. Se detecta solo; se pasa a
 *  mano cuando quien llama ya lo sabe de mejor fuente —o cuando una prueba
 *  quiere fijarlo en lugar de heredarlo. */
export function destinoDeSubida(
  sesion: string,
  origen?: string,
  relevo: RelevoCompartido = relevoEsCompartido(),
): DestinoDeSubida {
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
      aviso: componerAviso(
        "Todavía no se sabe por qué dirección se está abriendo el sistema, así que este " +
          "código no lleva a ningún lado. Define VITE_URL_PUBLICA con la dirección pública " +
          "de la sucursal.",
        relevo,
      ),
    };
  }

  if (esLaMismaMaquina(host)) {
    return {
      url,
      alcance: "no-sale-de-la-tablet",
      aviso: componerAviso(
        `Este código lleva a «${base}», que para el celular del cliente es él mismo: ` +
          `va a abrir una página en blanco. Abre el sistema por su dirección de red o por la ` +
          `dirección pública de la sucursal, o define VITE_URL_PUBLICA.`,
        relevo,
      ),
    };
  }

  if (esDeRedLocal(host)) {
    return {
      url,
      alcance: "red-local",
      aviso: componerAviso(
        `Este código lleva a «${base}», que es una dirección de la red de la sucursal: ` +
          `funciona si el celular del cliente está conectado a la misma Wi-Fi. Con datos ` +
          `móviles no va a abrir.`,
        relevo,
      ),
    };
  }

  /* La dirección llega a cualquier celular. Que el arte llegue de vuelta es
   * otra pregunta, y se contesta aquí mismo: una dirección pública sin almacén
   * compartido es el caso que más engaña, porque todo se ve bien. */
  return { url, alcance: "publica", aviso: componerAviso(null, relevo) };
}

/* ═══════════════════════════════════════════════════════════════════════════
 * LA COLA DEL RELEVO · varias imágenes por sesión (fase F1)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Hasta F1 (`docs/AUDITORIA-VARIOS-LOGOTIPOS.md`) el relevo guardaba UNA
 * imagen por sesión: la segunda pisaba a la primera si la tablet no la había
 * recogido, y se perdía si ya la había recogido. Ahora cada imagen es su
 * propio objeto, con un `id` que manda el celular:
 *
 *   - Blob:     `relevo/<sesion>/<id>.json`
 *   - Map:      llave `<sesion>/<id>`
 *   - Supabase: fila `(sesion, id)`
 *
 * Aquí vive la aritmética de esa cola —qué `id` se acepta, cuál sale primero,
 * cuándo está llena— por la misma razón que el patrón de la sesión: es texto y
 * números, sin `createServerFn` ni SDK, así que el eval la prueba llamándola y
 * el celular importa el MISMO patrón que valida el servidor.
 *
 * COMPATIBILIDAD: un celular con el código de antes no manda `id`. Su imagen
 * cae en `ID_LEGACY` y se porta como siempre: volver a subir REEMPLAZA la
 * anterior mientras la tablet no la haya recogido. */

/** El `id` de cada imagen. Sólo letras, dígitos, `_` y `-`: va dentro de una
 *  ruta de Blob y de una llave, así que ni `/` ni `..` pueden pasar. */
export const PATRON_ID_DE_IMAGEN = /^[A-Za-z0-9_-]{8,40}$/;

/** El `id` de una subida sin `id` (celular con el código anterior). */
export const ID_LEGACY = "legacy";

/** Cuántas imágenes pueden esperar a la vez en una sesión. Acota la memoria de
 *  la tablet y lo que el almacén guarda por sesión (8 × ~4 MB). */
export const MAX_EN_COLA = 8;

export const MENSAJE_COLA_LLENA =
  `Ya hay ${MAX_EN_COLA} logotipos esperando en la sucursal. ` +
  "Espera a que la tablet los reciba y vuelve a intentar con este.";

/* ── LO QUE EL CLIENTE PIDIÓ PARA SU IMAGEN (Diego, 2026-11-06) ──────────
 *
 * Tras subir cada imagen, el celular le pregunta al cliente si UNITAM la limpia
 * y recorta (`automatico`) o si se usa así, como la subió (`tal-cual`). La
 * respuesta viaja con la imagen por el relevo. Retrocompatible: un celular con
 * el código anterior no manda nada, y lo que no se entiende tampoco cuenta —
 * en los dos casos es `automatico`, el comportamiento de siempre. */
export const TRATAMIENTOS = ["automatico", "tal-cual"] as const;
export type TratamientoDelCliente = (typeof TRATAMIENTOS)[number];
export const TRATAMIENTO_POR_OMISION: TratamientoDelCliente = "automatico";

export function tratamientoDelRelevo(x: unknown): TratamientoDelCliente {
  return x === "tal-cual" ? "tal-cual" : TRATAMIENTO_POR_OMISION;
}

export function idDeImagenValido(id: unknown): id is string {
  return typeof id === "string" && PATRON_ID_DE_IMAGEN.test(id);
}

/** El `id` con el que se guarda: el que mandó el celular, `legacy` si no mandó
 *  ninguno, o `null` si mandó uno que no cumple el patrón. No se «arregla» un
 *  id: el reintento tiene que caer en la misma llave. */
export function idParaGuardar(id: string | null | undefined): string | null {
  if (id === undefined || id === null || id === "" || id === ID_LEGACY) return ID_LEGACY;
  return idDeImagenValido(id) ? id : null;
}

/** La llave del `Map` de respaldo. */
export function llaveDeCola(sesion: string, id: string): string {
  return `${sesion}/${id}`;
}

/** El `id` dentro de una ruta `<prefijo><sesion>/<id>.json`, o `null` si la
 *  ruta no es de esa sesión o el `id` no cumple el patrón. */
export function idDesdeRuta(ruta: string, prefijo: string, sesion: string): string | null {
  const base = `${prefijo}${sesion}/`;
  if (!ruta.startsWith(base) || !ruta.endsWith(".json")) return null;
  const id = ruta.slice(base.length, -".json".length);
  return idParaGuardar(id) === id ? id : null;
}

export type EntradaDeCola = { id: string; en: number };

/** Lo que sigue vivo: lo vencido no existe aunque el barrido no haya pasado. */
export function entradasVivas<T extends EntradaDeCola>(
  entradas: readonly T[],
  ahora: number,
  ttlMs: number,
): T[] {
  return entradas.filter((e) => ahora - e.en <= ttlMs);
}

/** La que sale primero: la más vieja; a igual hora, la de `id` menor. El
 *  desempate hace el orden ESTABLE: dos consultas sobre la misma cola apuntan
 *  a la misma imagen, no a una distinta según el orden en que llegó la lista. */
export function masVieja<T extends EntradaDeCola>(
  entradas: readonly T[],
  ahora: number,
  ttlMs: number,
): T | null {
  const v = entradasVivas(entradas, ahora, ttlMs);
  if (v.length === 0) return null;
  return [...v].sort((a, b) => a.en - b.en || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0]!;
}

export type DecisionDePublicar = { ok: true; reemplaza: boolean } | { ok: false; error: string };

/** Si una imagen con ese `id` puede entrar a la cola.
 *
 *  - Si su `id` ya está (reintento del celular, o `legacy`), REEMPLAZA: no
 *    ocupa otro lugar y no cuenta contra el tope.
 *  - Si no, entra mientras haya menos de `MAX_EN_COLA` vivas. */
export function decidirPublicacion(
  entradas: readonly EntradaDeCola[],
  id: string,
  ahora: number,
  ttlMs: number,
): DecisionDePublicar {
  const v = entradasVivas(entradas, ahora, ttlMs);
  if (v.some((e) => e.id === id)) return { ok: true, reemplaza: true };
  if (v.length >= MAX_EN_COLA) return { ok: false, error: MENSAJE_COLA_LLENA };
  return { ok: true, reemplaza: false };
}

/** Un `id` nuevo para una imagen, en el celular: 32 hexadecimales. */
export function nuevoIdDeImagen(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID().replace(/-/g, "");
  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === "function") c.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** El título del celular cuando ya se enviaron. «Enviamos», no «llegó»: el
 *  celular sabe que el servidor lo guardó, no que la tablet ya lo recogió. */
export function tituloDeEnviados(n: number): string {
  return n === 1 ? "Enviamos tu logotipo a la tablet" : `Enviamos ${n} logotipos a la tablet`;
}

/** Tope de la espera entre sondeos cuando el relevo lleva rato fallando. */
export const ESPERA_MAX_DEL_SONDEO_MS = 5_000;

/** UNA PREGUNTA COLGADA NO APAGA EL QR (2026-11-13). La siguiente pregunta
 *  sale cuando contesta la anterior; si una se quedaba colgada en la red (en
 *  producción se midieron respuestas de 11 a 17 s y una que nunca volvió), la
 *  tablet dejaba de escuchar para siempre: el cliente subía su logotipo desde
 *  el celular y en pantalla no pasaba nada. Con este tope se suelta y se
 *  vuelve a preguntar; con el acuse de recibo la imagen no se pierde. */
export const TOPE_DEL_SONDEO_MS = 8_000;

export function conTopeDelSondeo<T>(p: Promise<T>, ms: number = TOPE_DEL_SONDEO_MS): Promise<T> {
  let id: ReturnType<typeof setTimeout> | undefined;
  const tope = new Promise<never>((_, rechazar) => {
    id = setTimeout(() => rechazar(new Error("El sistema tardó en contestar.")), ms);
  });
  return Promise.race([p, tope]).finally(() => clearTimeout(id));
}

/** Cuánto esperar antes del siguiente sondeo de la tablet.
 *
 *  Mientras los fallos seguidos no llegan a `umbral` se sondea al ritmo de
 *  siempre: así el aviso de «lleva N intentos» sale a la misma hora que antes.
 *  Pasado el umbral —el relevo ya no está funcionando y ya se dijo— la espera
 *  se duplica por fallo hasta `ESPERA_MAX_DEL_SONDEO_MS`, para no martillar un
 *  servidor caído cada 800 ms. Al primer sondeo bueno (fallos = 0) vuelve. */
export function esperaDelSondeo(baseMs: number, fallosSeguidos: number, umbral: number): number {
  if (fallosSeguidos < umbral) return baseMs;
  const pasos = Math.min(fallosSeguidos - umbral + 1, 10);
  return Math.min(baseMs * 2 ** pasos, Math.max(baseMs, ESPERA_MAX_DEL_SONDEO_MS));
}
