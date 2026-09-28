import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { ErrorDePlataforma, validarCon } from "@/server/plataforma/errores";
import { sesionValida } from "./destino-de-subida";
import { FORMATOS_QUE_VIAJAN } from "./formato-para-el-erp";

/* Relevo del arte que el cliente sube desde su celular.
 *
 * La tablet abre una sesión, muestra el QR, y el celular publica la imagen
 * contra la misma sesión. La tablet pregunta por esa sesión hasta que aparece.
 *
 * Aislamiento por sesión: el id es aleatorio y de un solo uso, así que la
 * imagen no puede filtrarse a la tablet de otra sucursal. TTL de 10 minutos.
 * El límite de 4 MB se revalida en el servidor, no solo en el celular.
 * El MIME se valida contra lista blanca: aceptar cualquier `data:` permitiría
 * colar un SVG con script.
 *
 * ── LO QUE CAMBIÓ, Y POR QUÉ NO LLEGABA EN PRODUCCIÓN ──────────────────────
 *
 * Esto guardaba la imagen en un `Map` de la memoria del proceso. En desarrollo
 * hay un solo proceso y funciona perfecto; en producción el POST del celular y
 * el GET de la tablet pueden caer en INSTANCIAS DISTINTAS, y las instancias se
 * reciclan. El arte se subía, el celular decía «listo», y la tablet esperaba
 * para siempre. No era la red, ni los permisos, ni el formato: era que el
 * almacén no se compartía.
 *
 * Ahora el almacén es la tabla `relevo_logo` (ver la migración en
 * `supabase/migrations/`), que las dos instancias sí comparten. El `Map` sigue
 * existiendo como respaldo para cuando no hay Supabase configurado —que es el
 * caso normal en una máquina de desarrollo—, PERO NUNCA EN SILENCIO: cada
 * respuesta de estas funciones lleva `almacen`, y quien la recibe lo dice en
 * pantalla. Un relevo que no puede funcionar no se comporta como si pudiera.
 *
 * El contrato no cambió en nada: misma sesión, mismo TTL, mismo tope, misma
 * lista de formatos, y volver a subir desde el mismo celular sigue
 * reemplazando el arte anterior MIENTRAS la tablet no lo haya recogido.
 *
 * ── UN SOLO USO, DE VERDAD (auditoría M6) ──────────────────────────────────
 *
 * Al recogerlo, la fila SE BORRA. La tablet ya trataba la recogida como final
 * —deja de preguntar en cuanto contesta `listo`—, así que lo único que
 * cambia es que el arte deja de quedarse diez minutos en la tabla al alcance
 * de quien conozca el id. Si el cliente vuelve a subir después, esa segunda
 * imagen ya no tiene quién la recoja y vence sola a los diez minutos: es el
 * mismo comportamiento que había (la tablet ya no preguntaba), ahora sin copia
 * de sobra. `consultarLogo` además valida la forma de la sesión, igual que
 * `publicarLogo`.
 *
 * ── QUIÉN PUEDE LLAMAR ─────────────────────────────────────────────────────
 *
 * `publicarLogo` y `estadoDelRelevo` las llama el CELULAR DEL CLIENTE, que no
 * tiene cuenta: están en `SIN_CUENTA` (`src/server/plataforma/contexto.ts`) y
 * las protege el id de sesión (≥16 caracteres aleatorios) más el límite por
 * IP (`limites.ts`: 20 publicaciones por minuto). `consultarLogo` la llama la
 * tablet y sigue la regla general de `AUTH_MODO`.
 */

const TTL_MS = 10 * 60 * 1000;
/* ── EL TOPE CABE EN LA PETICIÓN DE UNA FUNCIÓN DE VERCEL ────────────────────
 *
 * Una función de Vercel rechaza CUALQUIER cuerpo de petición de más de ~4.5 MB
 * (413 FUNCTION_PAYLOAD_TOO_LARGE), antes de que llegue a zod. Antes el tope
 * era 4 MB de imagen, que en base64 son ~5.6 M caracteres: una subida grande
 * moría en la plataforma con un error que nadie de aquí escribió.
 *
 * Ahora el tope se fija sobre lo que VIAJA: el data URL completo no pasa de
 * 4 000 000 caracteres (ASCII: un byte cada uno). Con el sobre JSON de la
 * función de servidor (sesión ≤64, nombre ≤255, llaves y comillas: <1 KB) la
 * petición queda en ~4.0 MB, medio mega por debajo del límite. El tope de
 * bytes de imagen se deriva de ese número, no al revés, y el celular codifica
 * contra el MISMO número (`subir.$sesion.tsx` importa `MAX_BYTES_DEL_RELEVO`). */
export const MAX_DATA_URL_DEL_RELEVO = 4_000_000;
/** Bytes de imagen que caben en ese texto (base64: 4 caracteres por 3 bytes),
 *  descontando 64 caracteres de cabecera `data:…;base64,`. ~2.86 MiB. */
export const MAX_BYTES_DEL_RELEVO = Math.floor(((MAX_DATA_URL_DEL_RELEVO - 64) * 3) / 4);
const MAX_BYTES = MAX_BYTES_DEL_RELEVO;
/** Tope del TEXTO que llega, para que zod lo corte antes de cualquier trabajo. */
const MAX_DATA_URL = MAX_DATA_URL_DEL_RELEVO;
/* La lista vive en `formato-para-el-erp.ts`. Es la de lo que VIAJA, no la de
 * lo que entra: el celular ya normalizó el HEIC, el PDF o el SVG del cliente
 * (`entrada-de-imagen.ts`) y manda solo PNG, WEBP o JPEG. El servidor se queda
 * estricto con esos tres: un SVG aquí sería un archivo con script. */
const MIME_PERMITIDOS = FORMATOS_QUE_VIAJAN;

const TABLA = "relevo_logo";

type Guardado = { dataUrl: string; nombre: string; en: number };

/** Lo que el servidor sabe de su propio almacén. Viaja en CADA respuesta.
 *
 *  Es la única fuente que no se puede equivocar: el navegador solo ve las
 *  variables `VITE_*`, el servidor ve las suyas Y sabe si la tabla contestó. */
export type EstadoDelAlmacen = {
  /** `true` si dos instancias distintas ven lo mismo. */
  compartido: boolean;
  /** Por qué no, en palabras que se puedan enseñar. `null` cuando sí. */
  motivo: string | null;
};

const COMPARTIDO: EstadoDelAlmacen = { compartido: true, motivo: null };

const SIN_ENTORNO: EstadoDelAlmacen = {
  compartido: false,
  motivo:
    "El servidor no tiene Supabase configurado (faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY), " +
    "así que el arte se queda en la memoria de esta instancia y solo lo ve quien corra en ella.",
};

const sinTabla = (detalle: string): EstadoDelAlmacen => ({
  compartido: false,
  motivo:
    `Supabase está configurado pero la tabla «${TABLA}» no contestó (${detalle}). ` +
    "Aplica la migración de supabase/migrations/. Mientras tanto el arte se queda en la " +
    "memoria de esta instancia.",
});

/* ═══════════════════════════════════════════════════════════════════════════
 * EL RESPALDO EN MEMORIA
 * ═══════════════════════════════════════════════════════════════════════════ */

/** Almacén de proceso. Es efímero a propósito: el arte se materializa en el
 * pedido cuando se confirma, y esta copia solo vive el tiempo de la subida.
 * Ya no es el almacén principal — es lo que queda cuando no hay Supabase. */
const almacen = new Map<string, Guardado>();

function limpiar() {
  const ahora = Date.now();
  for (const [k, v] of almacen) if (ahora - v.en > TTL_MS) almacen.delete(k);
}

/* ═══════════════════════════════════════════════════════════════════════════
 * EL ALMACÉN COMPARTIDO
 * ═══════════════════════════════════════════════════════════════════════════ */

type FilaDelRelevo = { sesion: string; data_url: string; nombre: string; creado_en: string };
type RespuestaPg<T> = { data: T | null; error: { message: string } | null };

/** La forma MÍNIMA del cliente que este archivo usa.
 *
 *  `integrations/supabase/types.ts` ya declara `relevo_logo` (escrito a mano
 *  desde la migración, sin CLI). Describir aquí las cuatro llamadas que se
 *  hacen sigue siendo más honesto que un `any`: si mañana se le cambia el
 *  nombre a una columna, esto no compila. */
type ClienteDelRelevo = {
  from(tabla: string): {
    upsert(
      fila: FilaDelRelevo,
      opciones?: { onConflict: string },
    ): PromiseLike<RespuestaPg<unknown>>;
    select(columnas: string): {
      eq(
        columna: string,
        valor: string,
      ): {
        gte(
          columna: string,
          valor: string,
        ): { maybeSingle(): PromiseLike<RespuestaPg<FilaDelRelevo>> };
        limit(n: number): PromiseLike<RespuestaPg<FilaDelRelevo[]>>;
      };
    };
    delete(): {
      lt(columna: string, valor: string): PromiseLike<RespuestaPg<unknown>>;
      eq(columna: string, valor: string): PromiseLike<RespuestaPg<unknown>>;
    };
  };
};

/** El cliente del servidor, o `null` si no hay entorno.
 *
 *  LA IMPORTACIÓN ES DINÁMICA A PROPÓSITO. `client.server.ts` lleva la clave de
 *  servicio; este archivo lo importan rutas que SÍ viajan al navegador
 *  (`routes/logotipo.tsx`, `routes/subir.$sesion.tsx`), así que un import de
 *  arriba sería la clave de servicio dentro del paquete del cliente. Dentro del
 *  handler no: el handler solo existe en el servidor.
 *
 *  `supabaseAdmin` es un Proxy que construye el cliente al PRIMER acceso y
 *  lanza si falta el entorno. Por eso se toca aquí dentro del `try`. */
async function abrirCliente(): Promise<ClienteDelRelevo | null> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const cliente = supabaseAdmin as unknown as ClienteDelRelevo;
    /* El acceso que dispara la construcción — y el throw, si falta el entorno. */
    if (typeof cliente.from !== "function") return null;
    return cliente;
  } catch {
    return null;
  }
}

const corteDelTtl = () => new Date(Date.now() - TTL_MS).toISOString();

/** Deja el arte donde la otra instancia pueda encontrarlo. */
async function guardar(sesion: string, g: Guardado): Promise<EstadoDelAlmacen> {
  const cliente = await abrirCliente();
  if (!cliente) {
    limpiar();
    almacen.set(sesion, g);
    return SIN_ENTORNO;
  }
  try {
    const { error } = await cliente.from(TABLA).upsert(
      {
        sesion,
        data_url: g.dataUrl,
        nombre: g.nombre,
        creado_en: new Date(g.en).toISOString(),
      },
      { onConflict: "sesion" },
    );
    if (error) throw new Error(error.message);
    /* El barrido va en la publicación, no en el sondeo: la tablet pregunta cada
     * segundo y medio y un DELETE por pregunta es gasto puro. Y aunque este
     * borrado falle, lo vencido NO se entrega: `recoger` filtra por fecha. */
    await cliente.from(TABLA).delete().lt("creado_en", corteDelTtl());
    return COMPARTIDO;
  } catch (e) {
    limpiar();
    almacen.set(sesion, g);
    return sinTabla(e instanceof Error ? e.message : "error desconocido");
  }
}

/** Busca el arte de esa sesión y, si estaba, LO BORRA: la recogida es de un
 *  solo uso. Lo vencido no existe. */
async function recoger(
  sesion: string,
): Promise<{ guardado: Guardado | null; estado: EstadoDelAlmacen }> {
  const cliente = await abrirCliente();
  if (!cliente) {
    limpiar();
    const g = almacen.get(sesion) ?? null;
    if (g) almacen.delete(sesion);
    return { guardado: g, estado: SIN_ENTORNO };
  }
  try {
    const { data, error } = await cliente
      .from(TABLA)
      .select("sesion,data_url,nombre,creado_en")
      .eq("sesion", sesion)
      .gte("creado_en", corteDelTtl())
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return { guardado: null, estado: COMPARTIDO };
    /* Si el borrado falla, el arte se entrega igual (la tablet no tiene la
     * culpa) y lo barre el TTL; se deja constancia en el log. */
    const borrado = await cliente.from(TABLA).delete().eq("sesion", sesion);
    if (borrado.error)
      console.error("[relevo] no se pudo borrar tras recoger:", borrado.error.message);
    return {
      guardado: {
        dataUrl: data.data_url,
        nombre: data.nombre,
        en: new Date(data.creado_en).getTime(),
      },
      estado: COMPARTIDO,
    };
  } catch (e) {
    limpiar();
    const g = almacen.get(sesion) ?? null;
    if (g) almacen.delete(sesion);
    return {
      guardado: g,
      estado: sinTabla(e instanceof Error ? e.message : "error desconocido"),
    };
  }
}

/** Si el relevo puede funcionar entre dos aparatos, sin escribir nada.
 *
 *  Se pregunta ANTES de que el cliente elija su foto: enterarse de que no hay
 *  dónde dejarla después de subirla es enterarse tarde. */
async function revisarAlmacen(): Promise<EstadoDelAlmacen> {
  const cliente = await abrirCliente();
  if (!cliente) return SIN_ENTORNO;
  try {
    const { error } = await cliente
      .from(TABLA)
      .select("sesion")
      .eq("sesion", "no-existe-y-no-pasa-nada")
      .limit(1);
    if (error) throw new Error(error.message);
    return COMPARTIDO;
  } catch (e) {
    return sinTabla(e instanceof Error ? e.message : "error desconocido");
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
 * LA VALIDACIÓN
 * ═══════════════════════════════════════════════════════════════════════════ */

function validar(dataUrl: string): string | null {
  const m = /^data:([a-z/+.-]+);base64,/i.exec(dataUrl);
  if (!m) return "Formato no reconocido.";
  if (!(MIME_PERMITIDOS as readonly string[]).includes(m[1]!.toLowerCase())) {
    return "Solo se aceptan imágenes PNG, JPG o WEBP.";
  }
  const base64 = dataUrl.slice(m[0].length);
  const bytes = Math.floor((base64.length * 3) / 4);
  if (bytes > MAX_BYTES) {
    return `La imagen pesa más de ${(MAX_BYTES / (1024 * 1024)).toFixed(1)} MB.`;
  }
  return null;
}

/* ═══════════════════════════════════════════════════════════════════════════
 * LAS FUNCIONES DE SERVIDOR
 * ═══════════════════════════════════════════════════════════════════════════ */

export type ResultadoDePublicar = {
  ok: boolean;
  /** Qué salió mal, si salió. */
  error: string | null;
  almacen: EstadoDelAlmacen;
};

/* La forma de la sesión se revisa DENTRO del handler (y no en el esquema)
 * para que el celular reciba «Sesión inválida.» como respuesta y no como
 * falla del sistema. El esquema solo pone topes de tamaño. */
const EntradaDePublicar = z.object({
  sesion: z.string().max(64),
  dataUrl: z.string().max(MAX_DATA_URL),
  nombre: z.string().max(255),
});

const EntradaDeConsultar = z.object({ sesion: z.string().max(64) });

export const publicarLogo = createServerFn({ method: "POST" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaDePublicar))
  .handler(async ({ data }): Promise<ResultadoDePublicar> => {
    if (!sesionValida(data.sesion)) {
      return { ok: false, error: "Sesión inválida.", almacen: await revisarAlmacen() };
    }
    const error = validar(data.dataUrl);
    if (error) return { ok: false, error, almacen: await revisarAlmacen() };
    const estado = await guardar(data.sesion, {
      dataUrl: data.dataUrl,
      nombre: (data.nombre || "arte-del-cliente").slice(0, 80),
      en: Date.now(),
    });
    return { ok: true, error: null, almacen: estado };
  });

export const consultarLogo = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaDeConsultar))
  .handler(async ({ data }) => {
    if (!sesionValida(data.sesion)) {
      throw new ErrorDePlataforma("ENTRADA_INVALIDA", "Sesión inválida.");
    }
    const { guardado, estado } = await recoger(data.sesion);
    if (!guardado) return { listo: false as const, almacen: estado };
    return {
      listo: true as const,
      dataUrl: guardado.dataUrl,
      nombre: guardado.nombre,
      almacen: estado,
    };
  });

/** Pregunta suelta: ¿este relevo puede funcionar entre dos aparatos?
 *
 *  Vale por dos cosas a la vez. La respuesta dice si hay almacén compartido; y
 *  que la llamada CONTESTE dice que las funciones de servidor arrancan. Eso
 *  segundo no es paranoia: `attachSupabaseAuth` es middleware GLOBAL de
 *  funciones de servidor, y cuando lanzaba —porque `client.ts` lanza sin
 *  entorno— se llevaba por delante TODA función de servidor del sistema, esta
 *  incluida. Hoy ese middleware ya sigue sin token en vez de tumbar la
 *  petición (`integrations/supabase/auth-attacher.ts`), pero la pantalla del
 *  celular no da por hecho que arrancó: lo comprueba y, si no, lo dice —y no
 *  culpa a la imagen del cliente, que es lo que hacía antes. */
export const estadoDelRelevo = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .handler(async (): Promise<EstadoDelAlmacen> => await revisarAlmacen());

/* La forma del id de sesión, cómo se genera uno, y a dónde manda el código que
 * lo lleva, viven en `destino-de-subida.ts`: es aritmética sobre texto, y
 * separada de este archivo —que abre funciones de servidor— por fin se deja
 * probar. Se vuelven a exportar aquí para que nadie tenga que cambiar su
 * import. */
export {
  AVISO_SIN_ALMACEN_COMPARTIDO,
  destinoDeSubida,
  nuevaSesion,
  PATRON_SESION,
  relevoEsCompartido,
  sesionValida,
  type Alcance,
  type DestinoDeSubida,
  type RelevoCompartido,
} from "./destino-de-subida";
