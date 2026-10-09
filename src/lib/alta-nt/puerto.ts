import {
  bytesDeBase64,
  esPendiente,
  REGLA_DEL_NOMBRE,
  validarAlta,
  type AltaDeLogotipoNT,
  type Campo,
  type Validacion,
} from "@/lib/alta-nt/contrato";

/* LA PUERTA AL NT · una interfaz, dos implementaciones.
 *
 * `PuertoSimulado` es lo de hoy: valida, devuelve el payload tal como se
 * mandaría y dice con todas sus letras que no hay endpoint conectado. NO
 * devuelve una `cveLogotipo`: esa la genera el servidor y solo él
 * (`contrato-logotipo-nt.md` §2).
 *
 * `PuertoHttp` es el esqueleto de `POST /logotipos/alta` (§2): multipart, token
 * de servicio, llave de idempotencia, tiempo límite y errores con nombre. No
 * trae ninguna URL: la recibe de `NT_ALTA_URL` en el servidor (`enviar.ts`),
 * y el token nunca pasa por el navegador.
 *
 * OJO (Diego 2026-10-08): esa fachada `/logotipos/alta` NO existe. La imagen
 * va al servicio PHP del ERP (`ServiciosPHP/SolicitudLogotipos.php`) por el
 * bridge, después de `Usp_InsPedidoPv`: `alta-nt/imagen-al-servicio.ts` y
 * `server/erp/imagen-logotipo.server.ts`. `PuertoHttp` queda sólo para el
 * camino ANTERIOR (mostrador) y no se usa sin NT_ALTA_*. */

export type ErrorDelPuerto =
  | { tipo: "sin-configuracion"; mensaje: string }
  | { tipo: "pendientes"; mensaje: string; campos: string[] }
  | { tipo: "tiempo-agotado"; mensaje: string; ms: number }
  | { tipo: "red"; mensaje: string }
  | { tipo: "http"; mensaje: string; status: number }
  | { tipo: "respuesta-invalida"; mensaje: string };

/** Lo que viaja, sin binarios: para enseñarlo y para registrarlo. */
export type PayloadDelAlta = {
  /** Parte 1. Un pendiente va en `null`: no se rellena. */
  parametros: Record<string, string | number | null>;
  /** Parte 2. `null` si las claves siguen pendientes. */
  hilos: string | null;
  /** Parte 3, sin los bytes. */
  imagen: {
    campo: "fileToUpload";
    regla: typeof REGLA_DEL_NOMBRE;
    mime: string;
    anchoPx: number;
    altoPx: number;
    bytes: number;
  } | null;
  formulario: AltaDeLogotipoNT["formularioDeImagen"];
  idempotencia: string;
};

export type ResultadoAlta =
  | { estado: "dado-de-alta"; cveLogotipo: string; imagenGuardada: true }
  | { estado: "no-conectado"; mensaje: string; payload: PayloadDelAlta; validacion: Validacion }
  | { estado: "rechazado"; validacion: Validacion }
  | { estado: "error"; error: ErrorDelPuerto };

export interface PuertoNT {
  alta(a: AltaDeLogotipoNT): Promise<ResultadoAlta>;
}

const plano = (c: Campo<unknown> | null): string | number | null =>
  c === null || esPendiente(c) ? null : (c.valor as string | number | null);

export function payloadDelAlta(a: AltaDeLogotipoNT): PayloadDelAlta {
  const parametros: Record<string, string | number | null> = {};
  for (const [k, c] of Object.entries(a.parametros)) parametros[k] = plano(c as Campo<unknown>);
  const img = esPendiente(a.imagen) ? null : a.imagen.valor;
  return {
    parametros,
    hilos: esPendiente(a.hilos.xml) ? null : a.hilos.xml.valor,
    imagen: img
      ? {
          campo: "fileToUpload",
          regla: REGLA_DEL_NOMBRE,
          mime: img.mime,
          anchoPx: img.anchoPx,
          altoPx: img.altoPx,
          bytes: Math.floor((img.base64.length * 3) / 4),
        }
      : null,
    formulario: a.formularioDeImagen,
    idempotencia: a.contexto.idempotencia,
  };
}

export const MENSAJE_NO_CONECTADO =
  "Endpoint del NT no conectado: el alta se validó y quedó lista, pero no se mandó a ningún sistema.";

/** Hoy. Nunca inventa una clave. */
export class PuertoSimulado implements PuertoNT {
  alta(a: AltaDeLogotipoNT): Promise<ResultadoAlta> {
    const validacion = validarAlta(a);
    if (validacion.errores.length > 0) return Promise.resolve({ estado: "rechazado", validacion });
    return Promise.resolve({
      estado: "no-conectado",
      mensaje: MENSAJE_NO_CONECTADO,
      payload: payloadDelAlta(a),
      validacion,
    });
  }
}

export type ConfigHttp = {
  url: string;
  token: string;
  /** Esquema de `Authorization` («Bearer», …). Vacío u omitido: el token
   *  solo, `Authorization: <token de servicio>`, como lo documenta
   *  `conocimiento/negocio/contrato-logotipo-nt.md` §2. Sale de
   *  `NT_ALTA_ESQUEMA` (`entorno-servidor.ts`). */
  esquema?: string;
  /** 20 s por omisión: la fachada confirma la transacción con la imagen. */
  timeoutMs?: number;
  fetch?: typeof fetch;
};

export const TIEMPO_LIMITE_MS = 20_000;

/** `Authorization` del alta: el token solo (lo documentado) o `<esquema> <token>`. */
export const cabeceraDeAutorizacion = (token: string, esquema?: string): string =>
  esquema?.trim() ? `${esquema.trim()} ${token}` : token;

/** Mañana. Esqueleto: no está enganchado a ninguna URL real. */
export class PuertoHttp implements PuertoNT {
  constructor(private readonly config: ConfigHttp) {}

  async alta(a: AltaDeLogotipoNT): Promise<ResultadoAlta> {
    const { url, token } = this.config;
    if (!url || !token) {
      return {
        estado: "error",
        error: { tipo: "sin-configuracion", mensaje: "Falta NT_ALTA_URL o NT_ALTA_TOKEN." },
      };
    }
    const validacion = validarAlta(a);
    if (validacion.errores.length > 0) return { estado: "rechazado", validacion };
    if (validacion.pendientes.length > 0) {
      return {
        estado: "error",
        error: {
          tipo: "pendientes",
          mensaje: "Un alta con datos pendientes no se manda: el NT los guardaría vacíos o mal.",
          campos: validacion.pendientes.map((p) => p.campo),
        },
      };
    }

    const payload = payloadDelAlta(a);
    const form = new FormData();
    form.append("alta", JSON.stringify(payload.parametros));
    form.append("hilos", payload.hilos ?? "");
    form.append("Sucursal", a.formularioDeImagen.Sucursal);
    form.append("sucursalLogo", a.formularioDeImagen.sucursalLogo);
    form.append("logosOriginal", a.formularioDeImagen.logosOriginal);
    /* `NombreLogo` es parte del formulario de la fachada
     * (`contrato-logotipo-nt.md:98`); la clave aún no existe, va vacío. */
    form.append("NombreLogo", "");
    if (!esPendiente(a.imagen)) {
      const bytes = bytesDeBase64(a.imagen.valor.base64);
      /* La fachada lo renombra a `{cve_sucursal}\{cve_logo}.jpg` cuando el
       * alta le dé la clave: de este lado todavía no existe. */
      form.append(
        "fileToUpload",
        new Blob([new Uint8Array(bytes)], { type: a.imagen.valor.mime }),
        "logotipo.jpg",
      );
    }

    const ms = this.config.timeoutMs ?? TIEMPO_LIMITE_MS;
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), ms);
    let res: Response;
    try {
      res = await (this.config.fetch ?? fetch)(url, {
        method: "POST",
        headers: {
          Authorization: cabeceraDeAutorizacion(token, this.config.esquema),
          "Idempotency-Key": a.contexto.idempotencia,
        },
        body: form,
        signal: control.signal,
      });
    } catch (err: unknown) {
      return control.signal.aborted
        ? {
            estado: "error",
            error: { tipo: "tiempo-agotado", mensaje: `El NT no contestó en ${ms} ms.`, ms },
          }
        : {
            estado: "error",
            error: { tipo: "red", mensaje: err instanceof Error ? err.message : String(err) },
          };
    } finally {
      clearTimeout(reloj);
    }

    let cuerpo: unknown = null;
    try {
      cuerpo = await res.json();
    } catch {
      cuerpo = null;
    }
    if (!res.ok) {
      const mensaje =
        cuerpo && typeof cuerpo === "object" && "mensaje" in cuerpo
          ? String((cuerpo as { mensaje: unknown }).mensaje)
          : `El NT contestó ${res.status}.`;
      return { estado: "error", error: { tipo: "http", mensaje, status: res.status } };
    }
    const r = cuerpo as { cveLogotipo?: unknown; imagenGuardada?: unknown } | null;
    if (
      !r ||
      typeof r.cveLogotipo !== "string" ||
      r.cveLogotipo.trim() === "" ||
      r.cveLogotipo.length > 15 ||
      r.imagenGuardada !== true
    ) {
      return {
        estado: "error",
        error: {
          tipo: "respuesta-invalida",
          mensaje: "La respuesta no trae { cveLogotipo, imagenGuardada: true }.",
        },
      };
    }
    return { estado: "dado-de-alta", cveLogotipo: r.cveLogotipo.trim(), imagenGuardada: true };
  }
}
