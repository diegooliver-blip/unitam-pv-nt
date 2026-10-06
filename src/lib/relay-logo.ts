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
 * Ahora el almacén compartido es, en este orden: la tabla `relevo_logo` (ver
 * la migración en `supabase/migrations/`) si hay clave de servicio; un Blob
 * store privado de Vercel si hay BLOB_READ_WRITE_TOKEN (el caso de
 * producción); y el `Map` como respaldo de desarrollo. Cada respuesta lleva
 * `almacen.compartido`; el MOTIVO de no serlo va sólo al log del servidor
 * (`console.warn("[relevo] …")`), nunca a la pantalla del cliente ni de la
 * colaboradora (`docs/DEFINIDO-POR-DIEGO.md`, 2026-10-05).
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
    "El servidor no tiene almacén compartido (ni SUPABASE_SERVICE_ROLE_KEY ni BLOB_READ_WRITE_TOKEN), " +
    "así que el arte se queda en la memoria de esta instancia y solo lo ve quien corra en ella.",
};

const sinBlob = (detalle: string): EstadoDelAlmacen => ({
  compartido: false,
  motivo:
    `Vercel Blob está configurado pero no contestó (${detalle}). ` +
    "Mientras tanto el arte se queda en la memoria de esta instancia.",
});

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
  if (!cliente) return guardarSinSupabase(sesion, g);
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
  if (!cliente) return recogerSinSupabase(sesion);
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

/* ═══════════════════════════════════════════════════════════════════════════
 * EL ALMACÉN COMPARTIDO SOBRE VERCEL BLOB
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * En producción no hay SUPABASE_SERVICE_ROLE_KEY, pero sí un Blob store
 * PRIVADO («unitam-relevo-logo») conectado al proyecto, que deja
 * BLOB_READ_WRITE_TOKEN en el entorno. Orden: Supabase si hay clave de
 * servicio → Blob si hay token → `Map` de proceso.
 *
 * Un objeto por sesión, `relevo/<sesion>.json`, con el mismo `Guardado`
 * (dataUrl, nombre, hora). La sesión ya pasó `sesionValida` (ver
 * `PATRON_SESION`), así que no se puede pedir un pathname arbitrario; aun así
 * se vuelve a comprobar aquí. Volver a subir SOBRESCRIBE (`allowOverwrite`),
 * recoger es leer Y BORRAR, y lo vencido no se entrega aunque el barrido no
 * haya pasado: se mira la hora guardada.
 *
 * `@vercel/blob` se importa DENTRO de la función por la misma razón que el
 * cliente de Supabase: este archivo viaja al navegador y el SDK no. */

const PREFIJO_BLOB = "relevo/";

function hayBlob(): boolean {
  return typeof process !== "undefined" && Boolean(process.env?.["BLOB_READ_WRITE_TOKEN"]?.trim());
}

function rutaEnBlob(sesion: string): string {
  if (!sesionValida(sesion)) throw new Error("sesión inválida para el almacén");
  return `${PREFIJO_BLOB}${sesion}.json`;
}

async function guardarEnBlob(sesion: string, g: Guardado): Promise<void> {
  const { put, list, del } = await import("@vercel/blob");
  await put(rutaEnBlob(sesion), JSON.stringify(g), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
    cacheControlMaxAge: 60,
  });
  /* Barrido de lo vencido, en la publicación (no en el sondeo) y sin que su
   * falla tumbe la subida: lo vencido igual no se entrega. */
  try {
    const corte = Date.now() - TTL_MS;
    const { blobs } = await list({ prefix: PREFIJO_BLOB, limit: 100 });
    const vencidos = blobs.filter((b) => b.uploadedAt.getTime() < corte).map((b) => b.url);
    if (vencidos.length) await del(vencidos);
  } catch (e) {
    console.warn("[relevo] no se pudo barrer lo vencido en Blob:", e);
  }
}

async function recogerDeBlob(sesion: string): Promise<Guardado | null> {
  const { get, del } = await import("@vercel/blob");
  const r = await get(rutaEnBlob(sesion), { access: "private", useCache: false });
  if (!r || r.statusCode !== 200) return null;
  const g = JSON.parse(await new Response(r.stream).text()) as Guardado;
  /* Un solo uso: se borra al recoger. Si el borrado falla se entrega igual
   * (la tablet no tiene la culpa) y lo barre el TTL. */
  try {
    await del(r.blob.url);
  } catch (e) {
    console.warn("[relevo] no se pudo borrar de Blob tras recoger:", e);
  }
  if (typeof g?.dataUrl !== "string" || Date.now() - g.en > TTL_MS) return null;
  return g;
}

/** Sin Supabase: Blob si hay token, y si no —o si Blob falla— el `Map`. */
async function guardarSinSupabase(sesion: string, g: Guardado): Promise<EstadoDelAlmacen> {
  if (hayBlob()) {
    try {
      await guardarEnBlob(sesion, g);
      return COMPARTIDO;
    } catch (e) {
      limpiar();
      almacen.set(sesion, g);
      return sinBlob(e instanceof Error ? e.message : "error desconocido");
    }
  }
  limpiar();
  almacen.set(sesion, g);
  return SIN_ENTORNO;
}

async function recogerSinSupabase(
  sesion: string,
): Promise<{ guardado: Guardado | null; estado: EstadoDelAlmacen }> {
  if (hayBlob()) {
    try {
      return { guardado: await recogerDeBlob(sesion), estado: COMPARTIDO };
    } catch (e) {
      limpiar();
      const g = almacen.get(sesion) ?? null;
      if (g) almacen.delete(sesion);
      return { guardado: g, estado: sinBlob(e instanceof Error ? e.message : "error desconocido") };
    }
  }
  limpiar();
  const g = almacen.get(sesion) ?? null;
  if (g) almacen.delete(sesion);
  return { guardado: g, estado: SIN_ENTORNO };
}

/** LO QUE SE LE DICE A LA PANTALLA. Los motivos del almacén son asunto de
 *  quien opera el servidor, no de la colaboradora ni del cliente (decisión de
 *  Diego, 2026-10-05, `docs/DEFINIDO-POR-DIEGO.md`): el porqué va al log del
 *  servidor y a la respuesta solo viaja si es compartido. */
function paraLaPantalla(estado: EstadoDelAlmacen): EstadoDelAlmacen {
  if (estado.motivo) console.warn(`[relevo] ${estado.motivo}`);
  return { compartido: estado.compartido, motivo: null };
}

/** Si el relevo puede funcionar entre dos aparatos, sin escribir nada.
 *
 *  Se pregunta ANTES de que el cliente elija su foto: enterarse de que no hay
 *  dónde dejarla después de subirla es enterarse tarde. */
async function revisarAlmacen(): Promise<EstadoDelAlmacen> {
  const cliente = await abrirCliente();
  if (!cliente) return hayBlob() ? COMPARTIDO : SIN_ENTORNO;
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
      return {
        ok: false,
        error: "Sesión inválida.",
        almacen: paraLaPantalla(await revisarAlmacen()),
      };
    }
    const error = validar(data.dataUrl);
    if (error) return { ok: false, error, almacen: paraLaPantalla(await revisarAlmacen()) };
    const estado = paraLaPantalla(
      await guardar(data.sesion, {
        dataUrl: data.dataUrl,
        nombre: (data.nombre || "arte-del-cliente").slice(0, 80),
        en: Date.now(),
      }),
    );
    return { ok: true, error: null, almacen: estado };
  });

export const consultarLogo = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaDeConsultar))
  .handler(async ({ data }) => {
    if (!sesionValida(data.sesion)) {
      throw new ErrorDePlataforma("ENTRADA_INVALIDA", "Sesión inválida.");
    }
    const recogido = await recoger(data.sesion);
    const guardado = recogido.guardado;
    const estado = paraLaPantalla(recogido.estado);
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
  .handler(async (): Promise<EstadoDelAlmacen> => paraLaPantalla(await revisarAlmacen()));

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
