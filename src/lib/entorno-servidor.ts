import { createServerOnlyFn } from "@tanstack/react-start";

/* EL ENTORNO DEL SERVIDOR, EN UN SOLO LUGAR.
 *
 * Toda variable que solo existe en el servidor se lee aquí, tipada y validada
 * la primera vez que alguien la pide (no al importar el módulo: en Vercel el
 * entorno se inyecta en el proceso de la función y conviene leerlo en la
 * petición, igual que hace `cabeceras-seguridad.ts`).
 *
 * ── LA REGLA DEL PREFIJO ────────────────────────────────────────────────────
 *
 *  · `VITE_*` → Vite la escribe DENTRO del paquete del navegador. Es pública
 *    por definición: nunca una credencial con ese prefijo.
 *  · Sin prefijo → solo existe en `process.env` del servidor. Es lo único que
 *    este archivo expone, y lo expone solo en el servidor: `createServerOnlyFn`
 *    hace que el compilador de Start sustituya `entornoServidor` por una
 *    función que lanza en el bundle del cliente, y además hay un guardia en
 *    tiempo de ejecución por si el módulo se evalúa fuera del compilador.
 *
 * ── REQUERIDA vs. OPCIONAL ──────────────────────────────────────────────────
 *
 * Hoy NINGUNA es requerida para arrancar: el sistema tiene camino honesto sin
 * cada una (puerto simulado del NT, motor local de RENO, relevo en memoria).
 * Lo que sí se valida es que los PARES vengan completos —una URL sin su token
 * es configuración rota, no ausente— y que las URL sean URL. Quien necesite
 * una variable sí o sí la pide con `requerida(...)`, que lanza con un mensaje
 * en español que dice qué falta y dónde se configura.
 *
 * Inventario completo y comentado: `.env.example`.
 */

export type EntornoServidor = {
  /** Supabase del servidor (relevo del logotipo por QR). Ambos o ninguno. */
  supabase: { url: string; claveServicio: string } | null;
  /** Clave publicable de Supabase, respaldo SSR de `VITE_SUPABASE_PUBLISHABLE_KEY`. */
  supabaseClavePublicable: string | undefined;
  /** Endpoint real del alta de logotipos en el NT. Ambos o ninguno. */
  /** Endpoint real del alta de logotipos en el NT. `esquema` (NT_ALTA_ESQUEMA,
   *  opcional) antecede al token en `Authorization`; vacío = el token solo,
   *  que es lo que documenta `contrato-logotipo-nt.md` (§2). */
  nt: { url: string; token: string; esquema: string } | null;
  /** Endpoint real del pedido en el NT (`POST /pedidos/alta`,
   *  `contrato-pedido-nt.md`): NT_PEDIDO_URL + NT_PEDIDO_TOKEN, ambos o
   *  ninguno; NT_PEDIDO_ESQUEMA opcional, igual que el del alta. */
  ntPedido: { url: string; token: string; esquema: string } | null;
  /** RENO con modelo; sin llave contesta el motor local. */
  openai: { llave: string; modelo: string | undefined } | null;
  /** `AUTH_MODO`: qué hace el servidor con una llamada sin sesión válida.
   *  Ver `src/server/plataforma/contexto.ts`. Por omisión "registrar" porque
   *  todavía no hay pantalla de login; producción pasa a "obligatorio" en
   *  cuanto la haya. */
  authModo: "obligatorio" | "registrar";
  /** La reconstrucción del logotipo por un modelo de imagen, cuando la foto
   *  no alcanza. Ver `src/server/logotipos/reconstruir.ts`. Nunca lanza: un
   *  proveedor sin su llave se registra y se contesta «no disponible». */
  imagenIA: ConfigDeImagenIA;
};

export type ProveedorDeImagenIA = "gemini" | "openai" | "simulado" | "apagado";

export type ConfigDeImagenIA = {
  /** `IMAGEN_IA_PROVEEDOR`. Por omisión "apagado": sin él, todo sigue como
   *  antes («Necesitamos otra foto»). Un valor desconocido también apaga. */
  proveedor: ProveedorDeImagenIA;
  /** `GEMINI_API_KEY` + `IMAGEN_IA_MODELO_GEMINI` (opcional). */
  gemini: { llave: string; modelo: string | undefined } | null;
  /** `OPENAI_API_KEY` (la misma de RENO) + `IMAGEN_IA_MODELO_OPENAI`. */
  openai: { llave: string; modelo: string | undefined } | null;
  /** `IMAGEN_IA_TIMEOUT_MS`, por intento. Por omisión 90 s: un modelo de
   *  imagen tarda de 10 a 40 s, y una tablet esperando es mejor que un corte
   *  a medio generar que igual se cobra. Acotado a 5–280 s. */
  timeoutMs: number;
  /** `IMAGEN_IA_SIMULADO_DIR`: sólo pruebas (proveedor "simulado"). */
  simuladoDir: string | undefined;
};

export function leerConfigDeImagenIA(
  env: Record<string, string | undefined> = process.env,
): ConfigDeImagenIA {
  const v = (n: string) => env[n]?.trim() || undefined;
  const bruto = v("IMAGEN_IA_PROVEEDOR")?.toLowerCase();
  let proveedor: ProveedorDeImagenIA = "apagado";
  if (bruto === "gemini" || bruto === "openai" || bruto === "simulado") proveedor = bruto;
  else if (bruto && bruto !== "apagado")
    console.error(
      `[entorno] IMAGEN_IA_PROVEEDOR="${bruto.slice(0, 20)}" no es gemini|openai|apagado: se apaga.`,
    );
  const ms = Number(v("IMAGEN_IA_TIMEOUT_MS"));
  const gemini = v("GEMINI_API_KEY");
  const openai = v("OPENAI_API_KEY");
  return {
    proveedor,
    gemini: gemini ? { llave: gemini, modelo: v("IMAGEN_IA_MODELO_GEMINI") } : null,
    openai: openai ? { llave: openai, modelo: v("IMAGEN_IA_MODELO_OPENAI") } : null,
    timeoutMs: Number.isFinite(ms) && ms > 0 ? Math.min(280_000, Math.max(5_000, ms)) : 90_000,
    simuladoDir: v("IMAGEN_IA_SIMULADO_DIR"),
  };
}

function leerAuthModo(): "obligatorio" | "registrar" {
  const v = leer("AUTH_MODO")?.toLowerCase();
  if (v === undefined || v === "registrar") return "registrar";
  if (v === "obligatorio") return "obligatorio";
  /* Un valor mal escrito NO abre la puerta: se cierra. Es preferible una
   * tablet que pide sesión a un servidor que creyó estar protegido. */
  console.error(
    `[entorno] AUTH_MODO="${v.slice(0, 20)}" no es "obligatorio" ni "registrar": se usa "obligatorio".`,
  );
  return "obligatorio";
}

export class ErrorDeEntorno extends Error {
  override name = "ErrorDeEntorno";
}

const leer = (nombre: string): string | undefined => {
  const v = process.env[nombre]?.trim();
  return v ? v : undefined;
};

function urlValida(nombre: string, valor: string): string {
  try {
    const u = new URL(valor);
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error();
    return valor;
  } catch {
    throw new ErrorDeEntorno(
      `La variable ${nombre} no es una URL válida ("${valor.slice(0, 40)}…"). ` +
        "Corrígela en el entorno del servidor (Vercel → Settings → Environment Variables).",
    );
  }
}

/** Un par que solo sirve completo: los dos o ninguno. */
function par(a: string, b: string): [string, string] | null {
  const va = leer(a);
  const vb = leer(b);
  if (!va && !vb) return null;
  if (!va || !vb) {
    const falta = !va ? a : b;
    const hay = va ? a : b;
    throw new ErrorDeEntorno(
      `Configuración incompleta: está ${hay} pero falta ${falta}. ` +
        "Van en pareja: configura las dos o ninguna.",
    );
  }
  return [va, vb];
}

function avisarSiSeFiltra(): void {
  /* Una credencial con prefijo VITE_ ya viajó al navegador en el último build.
   * No se puede deshacer desde aquí: se avisa fuerte para que se rote. */
  for (const nombre of Object.keys(process.env)) {
    if (/^VITE_.*(SECRET|SERVICE_ROLE|TOKEN|PRIVATE|API_KEY)/i.test(nombre)) {
      console.error(
        `[entorno] ${nombre} lleva prefijo VITE_ y parece una credencial: Vite la ` +
          "incrusta en el paquete del navegador. Quítale el prefijo y rótala.",
      );
    }
  }
}

let memoria: EntornoServidor | undefined;

function construir(): EntornoServidor {
  if (typeof window !== "undefined") {
    throw new ErrorDeEntorno("entorno-servidor.ts se evaluó en el navegador: solo es de servidor.");
  }
  avisarSiSeFiltra();

  const sb = par("SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY");
  const nt = par("NT_ALTA_URL", "NT_ALTA_TOKEN");
  const ntPedido = par("NT_PEDIDO_URL", "NT_PEDIDO_TOKEN");
  const llave = leer("OPENAI_API_KEY");

  return {
    supabase: sb ? { url: urlValida("SUPABASE_URL", sb[0]), claveServicio: sb[1] } : null,
    supabaseClavePublicable: leer("SUPABASE_PUBLISHABLE_KEY"),
    nt: nt
      ? {
          url: urlValida("NT_ALTA_URL", nt[0]),
          token: nt[1],
          esquema: (leer("NT_ALTA_ESQUEMA") ?? "").trim(),
        }
      : null,
    ntPedido: ntPedido
      ? {
          url: urlValida("NT_PEDIDO_URL", ntPedido[0]),
          token: ntPedido[1],
          esquema: (leer("NT_PEDIDO_ESQUEMA") ?? "").trim(),
        }
      : null,
    openai: llave ? { llave, modelo: leer("RENO_MODEL") } : null,
    authModo: leerAuthModo(),
    imagenIA: leerConfigDeImagenIA(),
  };
}

/** El entorno del servidor, validado una vez y memorizado. Lanza
 * `ErrorDeEntorno` si la configuración está rota (par incompleto, URL mala). */
export const entornoServidor = createServerOnlyFn((): EntornoServidor => {
  memoria ??= construir();
  return memoria;
});

/** SÓLO LA LLAVE DEL MODELO DE LENGUAJE (v49, 2-dic). RENO y el lector de
 * pedidos no dependen de Supabase, NT ni nada más: si otra pieza del entorno
 * está rota (p. ej. SUPABASE_URL sin su SERVICE_ROLE_KEY en producción),
 * `entornoServidor()` lanza y antes se llevaba a RENO y al lector con él. Aquí
 * se lee la pareja de siempre (OPENAI_API_KEY + RENO_MODEL) sin validar lo
 * demás. */
export const llaveDeOpenAI = createServerOnlyFn((): EntornoServidor["openai"] => {
  const llave = leer("OPENAI_API_KEY");
  return llave ? { llave, modelo: leer("RENO_MODEL") } : null;
});

/** Para quien no puede funcionar sin la pieza: devuelve el valor o lanza
 * diciendo qué variables configurar. */
export function requerida<K extends keyof EntornoServidor>(
  clave: K,
): NonNullable<EntornoServidor[K]> {
  const valor = entornoServidor()[clave];
  if (valor == null) {
    const variables: Record<keyof EntornoServidor, string> = {
      supabase: "SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY",
      supabaseClavePublicable: "SUPABASE_PUBLISHABLE_KEY",
      nt: "NT_ALTA_URL y NT_ALTA_TOKEN",
      ntPedido: "NT_PEDIDO_URL y NT_PEDIDO_TOKEN",
      openai: "OPENAI_API_KEY",
      authModo: "AUTH_MODO",
      imagenIA: "IMAGEN_IA_PROVEEDOR",
    };
    throw new ErrorDeEntorno(
      `Falta configurar ${variables[clave]} en el entorno del servidor ` +
        "(Vercel → Settings → Environment Variables; en local, `.env`).",
    );
  }
  return valor as NonNullable<EntornoServidor[K]>;
}

let modoMemorizado: EntornoServidor["authModo"] | undefined;

/** Solo `AUTH_MODO`, sin construir lo demás. El middleware global lo lee en
 * CADA llamada: si dependiera de `entornoServidor()`, un par de Supabase mal
 * configurado tumbaría todas las funciones de servidor, no solo las que usan
 * Supabase. */
export const authModo = createServerOnlyFn((): EntornoServidor["authModo"] => {
  modoMemorizado ??= leerAuthModo();
  return modoMemorizado;
});

/** Solo para pruebas: olvida lo memorizado para releer `process.env`. */
export function reiniciarEntornoParaPruebas(): void {
  memoria = undefined;
  modoMemorizado = undefined;
}
