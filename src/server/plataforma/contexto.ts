import { createMiddleware } from "@tanstack/react-start";

import {
  aErrorTipado,
  ESTADO_HTTP,
  ErrorDePlataforma,
  mensajeQueViaja,
  type CodigoDeError,
} from "./errores";

/* EL CONTEXTO DE CADA LLAMADA AL SERVIDOR · quién, cuánto, y qué pasó.
 *
 * Middleware GLOBAL de funciones de servidor (registrado en `src/start.ts`,
 * después de `attachSupabaseAuth`, que es quien pone el bearer del lado del
 * navegador). Corre ANTES del validador y del handler de cada función, así que
 * no hay función que se lo salte por olvido. Hace cuatro cosas:
 *
 *  1. REQUEST ID. Reutiliza `x-request-id` si llega con forma sana (lo pone un
 *     balanceador), si no genera uno. Vuelve en la cabecera de respuesta, en la
 *     línea de log y en todo error que ve la pantalla.
 *  2. AUTENTICACIÓN. Si llega `Authorization: Bearer <jwt>`, se verifica EN EL
 *     SERVIDOR con `supabase.auth.getUser(token)` —la firma, la vigencia y que
 *     el usuario exista—. Nunca se confía en lo que diga el navegador.
 *  3. LÍMITE DE FRECUENCIA por usuario (o por IP si no hay usuario), con el
 *     tope de cada función (`limites.ts`).
 *  4. UNA LÍNEA DE LOG JSON por llamada: función, duración, resultado, código
 *     de error y estado de la autenticación. SIN datos personales: ni IP, ni
 *     correo, ni cuerpo de la petición.
 *
 * Y en la salida, todo error se convierte en `ErrorTipado` (errores.ts): lo
 * que no se lanzó a propósito se registra aquí y al navegador le llega la
 * frase genérica con su número de referencia.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 *  AUTH_MODO  ·  PUNTO #1 PARA LA REVISIÓN DE ARQUITECTURA (AWS)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 *  "registrar" (POR OMISIÓN HOY) → una llamada sin sesión válida PASA, con
 *      `context.usuario = null`, y se registra como `sin-autenticar`. Existe
 *      solo porque todavía NO HAY PANTALLA DE LOGIN: con "obligatorio" la app
 *      entera dejaría de funcionar. Esto significa que hoy
 *      unitam-pv-nt.vercel.app acepta llamadas de cualquiera que tenga la URL
 *      (el CSRF de `start.ts` frena navegadores de otros sitios, NO scripts).
 *
 *  LOGIN PROPIO (2026-10-07): ya existe `/entrar` (PIN de la colaboradora,
 *  cookie firmada `unitam_sesion`, ver `sesion.ts`). Una sesión válida se lee
 *  aquí antes que el JWT de Supabase.
 *
 *  "obligatorio" → sin sesión válida la llamada se rechaza con 401
 *      `NO_AUTENTICADO`. PRODUCCIÓN TIENE QUE PASAR A ESTE MODO EN CUANTO
 *      EXISTA EL LOGIN (Vercel → Settings → Environment Variables →
 *      AUTH_MODO=obligatorio). Un valor mal escrito cae en "obligatorio".
 *
 *  Excepción declarada, en `SIN_CUENTA`: las funciones que llama el CELULAR
 *  DEL CLIENTE al subir su logotipo. Ese celular no tiene cuenta ni la va a
 *  tener; lo que lo autoriza es el id de sesión del QR (≥ 16 caracteres
 *  aleatorios, 10 minutos de vida) más el límite de frecuencia por IP.
 * ═══════════════════════════════════════════════════════════════════════════
 */

export type UsuarioVerificado = {
  /** `sub` del JWT de Supabase, o el usuario de la plataforma (`sesion.ts`). */
  id: string;
  /** `app_metadata.role`, o el rol de la plataforma. Nunca el correo. */
  rol: string | null;
  /** Sucursal del ERP de la colaboradora (sesión propia). Ata la llave del
   *  ERP: una función que consulte el ERP usa ÉSTA, nunca la del navegador.
   *  `null` con JWT de Supabase (no la trae). */
  sucursal: string | null;
  origen: "sesion" | "supabase";
};

export type EstadoDeAuth = "autenticado" | "sin-autenticar" | "token-invalido" | "exento";

export type ContextoDePlataforma = {
  requestId: string;
  /** `null` cuando no hay sesión válida (solo posible en modo "registrar" o
   *  en una función de `SIN_CUENTA`). */
  usuario: UsuarioVerificado | null;
  /** Clave con la que se cuentan límites y presupuestos: `u:<id>` o `ip:<ip>`. */
  actor: string;
  auth: EstadoDeAuth;
};

/** Funciones que se llaman desde un aparato SIN cuenta: el celular del
 *  cliente. Por nombre de la función (`serverFnMeta.name`). Cada entrada
 *  necesita su propia defensa, y aquí se dice cuál. */
export const SIN_CUENTA: ReadonlyMap<string, string> = new Map([
  ["publicarLogo", "sesión del QR (≥16 caracteres aleatorios, TTL 10 min) + límite por IP"],
  ["estadoDelRelevo", "solo lectura, no revela datos + límite por IP"],
  /* La puerta del login (`login.ts`): no puede exigir la sesión que crea. */
  ["entrarAPlataforma", "bloqueo de 5 intentos por usuario e IP (sesion.ts) + límite por IP"],
  ["salirDePlataforma", "sólo borra la cookie propia"],
  ["quienSoy", "sólo describe la sesión que llega; sin sesión contesta null"],
]);

/* ── La sesión propia (cookie firmada, `sesion.ts`) ─────────────────────── */

export async function usuarioDeCookie(
  cabeceras: Headers,
): Promise<{ usuario: UsuarioVerificado } | { invalido: true } | null> {
  const s = await import("./sesion");
  const valor = s.cookieDe(cabeceras.get("cookie"));
  if (!valor) return null;
  const secreto = process.env["SESION_SECRETO"]?.trim();
  if (!s.secretoDeSesionValido(secreto)) return { invalido: true };
  const r = s.leerSesion(valor, secreto);
  if (!r.ok) return { invalido: true };
  return {
    usuario: { id: r.sesion.u, rol: r.sesion.rol, sucursal: r.sesion.suc, origen: "sesion" },
  };
}

const ID_SANO = /^[A-Za-z0-9-]{8,64}$/;

/* ── La verificación del JWT ────────────────────────────────────────────── */

type ResultadoDeToken =
  { usuario: UsuarioVerificado } | { invalido: true } | { sinVerificador: true };

/* Memoria corta de tokens ya verificados: la tablet pregunta por el logotipo
 * cada segundo y medio, y una ida a Supabase por pregunta es gasto puro. Un
 * minuto es menos que la vida de cualquier JWT de Supabase (1 h por omisión);
 * un token revocado sigue valiendo, como mucho, ese minuto. */
const VIDA_DE_LA_MEMORIA_MS = 60_000;
const verificados = new Map<string, { usuario: UsuarioVerificado; hasta: number }>();

type ClienteAuth = {
  auth: {
    getUser(jwt: string): Promise<{
      data: { user: { id: string; app_metadata?: Record<string, unknown> } | null };
      error: unknown;
    }>;
  };
};
let clienteAuth: ClienteAuth | null | undefined;

async function verificarToken(token: string): Promise<ResultadoDeToken> {
  const ahora = Date.now();
  const previo = verificados.get(token);
  if (previo && previo.hasta > ahora) return { usuario: previo.usuario };

  if (clienteAuth === undefined) {
    const { entornoServidor } = await import("@/lib/entorno-servidor");
    let sb: { url: string; claveServicio: string } | null = null;
    try {
      sb = entornoServidor().supabase;
    } catch {
      /* Configuración rota (par incompleto): no hay con qué verificar. Se
       * trata como «sin verificador» —el token no se cree— en vez de tumbar
       * la llamada. `entorno-servidor.ts` ya lo dice fuerte en el log. */
      sb = null;
    }
    if (!sb) clienteAuth = null;
    else {
      const { createClient } = await import("@supabase/supabase-js");
      clienteAuth = createClient(sb.url, sb.claveServicio, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      }) as unknown as ClienteAuth;
    }
  }
  if (!clienteAuth) return { sinVerificador: true };

  const { data, error } = await clienteAuth.auth.getUser(token);
  if (error || !data.user) return { invalido: true };
  const rol = data.user.app_metadata?.["role"];
  const usuario: UsuarioVerificado = {
    id: data.user.id,
    rol: typeof rol === "string" ? rol : null,
    sucursal: null,
    origen: "supabase",
  };
  if (verificados.size > 5_000) verificados.clear();
  verificados.set(token, { usuario, hasta: ahora + VIDA_DE_LA_MEMORIA_MS });
  return { usuario };
}

function tokenDe(cabeceras: Headers): string | null {
  const a = cabeceras.get("authorization");
  const m = a ? /^Bearer\s+(\S{20,4096})$/i.exec(a.trim()) : null;
  return m ? m[1]! : null;
}

/** La puerta, sin servidor (se prueba en `evals/datos/reglas-login.ts`):
 *  con "obligatorio", sin usuario y fuera de `SIN_CUENTA` → `NO_AUTENTICADO`
 *  (401). */
export function decidirAcceso(
  usuario: UsuarioVerificado | null,
  fn: string,
  modo: "obligatorio" | "registrar",
): "pasa" | "NO_AUTENTICADO" {
  if (usuario || SIN_CUENTA.has(fn) || modo === "registrar") return "pasa";
  return "NO_AUTENTICADO";
}

/* ── El log ─────────────────────────────────────────────────────────────── */

type Linea = {
  fn: string;
  requestId: string;
  ms: number;
  resultado: "ok" | "error";
  codigo?: CodigoDeError;
  auth: EstadoDeAuth;
  modo: "obligatorio" | "registrar";
};

function registrar(l: Linea): void {
  console.log(
    JSON.stringify({ nivel: l.resultado === "ok" ? "info" : "warn", evento: "server-fn", ...l }),
  );
}

/* ── El middleware ──────────────────────────────────────────────────────── */

export const contextoDePlataforma = createMiddleware({ type: "function" }).server(
  async ({ next, serverFnMeta }) => {
    /* Todo lo de servidor se importa AQUÍ DENTRO: el compilador de Start quita
     * este `.server(...)` del paquete del navegador, y con él estos imports. */
    const { getRequest, setResponseHeader, setResponseStatus } =
      await import("@tanstack/react-start/server");
    const { authModo } = await import("@/lib/entorno-servidor");
    const { almacenDeLimites, claveDeActor, ipDelCliente, reglaPara } = await import("./limites");

    const t0 = Date.now();
    const fn = serverFnMeta?.name ?? "desconocida";
    const cabeceras = getRequest().headers;
    const entrante = cabeceras.get("x-request-id");
    const requestId = entrante && ID_SANO.test(entrante) ? entrante : crypto.randomUUID();
    setResponseHeader("x-request-id", requestId);

    let auth: EstadoDeAuth = "sin-autenticar";
    let modo: "obligatorio" | "registrar" = "obligatorio";

    try {
      modo = authModo();
      const exenta = SIN_CUENTA.has(fn);

      /* 1 · Quién es. */
      let usuario: UsuarioVerificado | null = null;
      const deCookie = await usuarioDeCookie(cabeceras);
      if (deCookie && "usuario" in deCookie) {
        usuario = deCookie.usuario;
        auth = "autenticado";
      } else if (deCookie) {
        auth = "token-invalido";
      }
      const token = usuario ? null : tokenDe(cabeceras);
      if (token) {
        const r = await verificarToken(token);
        if ("usuario" in r) {
          usuario = r.usuario;
          auth = "autenticado";
        } else if ("invalido" in r) {
          auth = "token-invalido";
        } else {
          /* Llegó un token y no hay con qué verificarlo (sin Supabase en el
           * servidor). No se le cree: cuenta como sin sesión. */
          auth = "sin-autenticar";
        }
      }
      if (!usuario && exenta) auth = "exento";
      if (decidirAcceso(usuario, fn, modo) === "NO_AUTENTICADO") {
        throw new ErrorDePlataforma("NO_AUTENTICADO");
      }

      /* 2 · Cuánto puede pedir. */
      const ip = ipDelCliente(cabeceras);
      const actor = claveDeActor(usuario?.id ?? null, ip);
      const decision = await almacenDeLimites().consumir(`${fn}|${actor}`, reglaPara(fn));
      if (!decision.permitido) {
        const s = Math.ceil(decision.reintentarEnMs / 1000);
        setResponseHeader("retry-after", String(s));
        throw new ErrorDePlataforma(
          "DEMASIADAS_PETICIONES",
          `Se hicieron demasiadas consultas seguidas. Espera ${s} s y vuelve a intentar.`,
          undefined,
          s,
        );
      }

      /* 3 · Adelante, con el contexto a la mano del handler. */
      const contexto: ContextoDePlataforma = { requestId, usuario, actor, auth };
      const resultado = await next({ context: contexto });
      registrar({ fn, requestId, ms: Date.now() - t0, resultado: "ok", auth, modo });
      return resultado;
    } catch (e) {
      /* Lo que ya es una respuesta, un redirect o un notFound sigue su camino:
       * no son fallas, son control de flujo del router. */
      if (e instanceof Response) throw e;
      if (e && typeof e === "object" && ("isNotFound" in e || "statusCode" in e)) throw e;

      const tipado = aErrorTipado(e, requestId);
      if (tipado.codigo === "INTERNO" || tipado.codigo === "SERVICIO_NO_CONFIGURADO") {
        /* El detalle crudo se queda EN EL SERVIDOR, amarrado a su referencia. */
        console.error(`[server-fn ${fn} · ref ${requestId}]`, e);
      }
      registrar({
        fn,
        requestId,
        ms: Date.now() - t0,
        resultado: "error",
        codigo: tipado.codigo,
        auth,
        modo,
      });
      setResponseStatus(ESTADO_HTTP[tipado.codigo]);
      throw new Error(mensajeQueViaja(tipado));
    }
  },
);
