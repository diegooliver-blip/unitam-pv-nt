import { createServerFn } from "@tanstack/react-start";
import {
  CABECERA_DE_SESION,
  CABECERA_LLAVE_DEL_RELEVO,
  llaveDelRelevo,
  llaveDelRelevoValida,
} from "@/lib/erp/sesion-firmada";
import { z } from "zod";

import { contextoDePlataforma } from "@/server/plataforma/contexto";
import { ErrorDePlataforma, validarCon } from "@/server/plataforma/errores";
import { clienteRedis, conTope, credencialesRedis } from "@/server/plataforma/redis";
import {
  decidirPublicacion,
  entradasVivas,
  idDeImagenValido,
  idDesdeRuta,
  idParaGuardar,
  llaveDeCola,
  masVieja,
  sesionValida,
  tratamientoDelRelevo,
  type EntradaDeCola,
  type TratamientoDelCliente,
} from "./destino-de-subida";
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
 * lista de formatos.
 *
 * ── UNA COLA POR SESIÓN (fase F1, `docs/AUDITORIA-VARIOS-LOGOTIPOS.md`) ────
 *
 * Cada imagen es su propio objeto, con el `id` que manda el celular
 * (`PATRON_ID_DE_IMAGEN`): Blob `relevo/<sesion>/<id>.json`, `Map` con llave
 * `<sesion>/<id>`, Supabase `(sesion, id)`. Hasta `MAX_EN_COLA` por sesión.
 * `consultarLogo` sigue devolviendo UNA imagen por respuesta —la más vieja—,
 * más su `id` y cuántas quedan (`pendientes`): una respuesta con ocho
 * imágenes no cabría en los ~4.5 MB de una función de Vercel.
 *
 * Un celular con el código anterior no manda `id`: cae en `legacy` y se porta
 * como siempre —volver a subir REEMPLAZA el arte anterior mientras la tablet
 * no lo haya recogido—. Un reintento con el mismo `id` también reemplaza, así
 * que reintentar nunca duplica. La aritmética de la cola (patrón, orden,
 * tope) vive en `destino-de-subida.ts`, que se deja probar sin servidor.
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

type Guardado = {
  /** El `id` de la imagen dentro de la cola de su sesión (`legacy` si el
   *  celular no mandó ninguno). */
  id: string;
  dataUrl: string;
  nombre: string;
  en: number;
  /** El lote del celular (una selección de varias imágenes), si lo mandó. */
  lote?: string | null;
  /** Lo que pidió el cliente para esta imagen (Diego, 2026-11-06). Viaja
   *  dentro del JSON en Redis, Blob y memoria; sin él, `automatico`. La tabla
   *  de Supabase (sin uso por orden) no tiene columna: ahí cae a `automatico`. */
  tratamiento?: TratamientoDelCliente;
};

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

const motivoSinTabla = (detalle: string) =>
  `Supabase está configurado pero la tabla «${TABLA}» no contestó con la llave (sesion, id) ` +
  `(${detalle}). Aplica las migraciones de supabase/migrations/. Mientras tanto el relevo usa ` +
  "el siguiente almacén (Blob si hay token; si no, la memoria de esta instancia).";

const sinTabla = (detalle: string): EstadoDelAlmacen => ({
  compartido: false,
  motivo: motivoSinTabla(detalle),
});

const detalleDe = (e: unknown) => (e instanceof Error ? e.message : "error desconocido");

/** Lo que devuelve guardar: el estado del almacén, y el rechazo de la cola si
 *  lo hubo (llena). */
type ResultadoDeGuardar = { estado: EstadoDelAlmacen; rechazo: string | null };

/** Lo que devuelve recoger: UNA imagen —la más vieja— y cuántas quedan. */
type Recogido = { guardado: Guardado | null; pendientes: number };

const NADA: Recogido = { guardado: null, pendientes: 0 };

/* ═══════════════════════════════════════════════════════════════════════════
 * EL RESPALDO EN MEMORIA
 * ═══════════════════════════════════════════════════════════════════════════ */

/** Almacén de proceso, con llave `<sesion>/<id>`. Es efímero a propósito: el
 * arte se materializa en el pedido cuando se confirma, y esta copia solo vive
 * el tiempo de la subida. Ya no es el almacén principal — es lo que queda
 * cuando no hay Supabase ni Blob. */
const almacen = new Map<string, Guardado>();

function limpiar() {
  const ahora = Date.now();
  for (const [k, v] of almacen) if (ahora - v.en > TTL_MS) almacen.delete(k);
}

function colaEnMemoria(sesion: string): Guardado[] {
  const base = `${sesion}/`;
  const r: Guardado[] = [];
  for (const [k, v] of almacen) if (k.startsWith(base)) r.push(v);
  return r;
}

function guardarEnMemoria(sesion: string, g: Guardado): string | null {
  limpiar();
  const d = decidirPublicacion(colaEnMemoria(sesion), g.id, Date.now(), TTL_MS);
  if (!d.ok) return d.error;
  almacen.set(llaveDeCola(sesion, g.id), g);
  return null;
}

function recogerDeMemoria(sesion: string, conservar = false): Recogido {
  limpiar();
  const cola = colaEnMemoria(sesion);
  const g = masVieja(cola, Date.now(), TTL_MS);
  if (!g) return NADA;
  if (!conservar) almacen.delete(llaveDeCola(sesion, g.id));
  return { guardado: g, pendientes: cola.length - 1 };
}

function acusarEnMemoria(sesion: string, ids: readonly string[]): void {
  for (const id of ids) almacen.delete(llaveDeCola(sesion, id));
}

/* ═══════════════════════════════════════════════════════════════════════════
 * EL ALMACÉN COMPARTIDO
 * ═══════════════════════════════════════════════════════════════════════════ */

type FilaDelRelevo = {
  sesion: string;
  id: string;
  data_url: string;
  nombre: string;
  creado_en: string;
  lote: string | null;
};
type RespuestaPg<T> = { data: T | null; error: { message: string } | null };

/** Una consulta encadenable de PostgREST: se filtra y se espera. */
type Consulta<T> = PromiseLike<RespuestaPg<T>> & {
  eq(columna: string, valor: string): Consulta<T>;
  gte(columna: string, valor: string): Consulta<T>;
  lt(columna: string, valor: string): Consulta<T>;
  in(columna: string, valores: string[]): Consulta<T>;
  limit(n: number): Consulta<T>;
  maybeSingle(): PromiseLike<RespuestaPg<T extends (infer F)[] ? F : T>>;
};

/** La forma MÍNIMA del cliente que este archivo usa.
 *
 *  `integrations/supabase/types.ts` declara `relevo_logo` (escrito a mano
 *  desde la migración, sin CLI). Describir aquí las llamadas que se hacen
 *  sigue siendo más honesto que un `any`. */
type ClienteDelRelevo = {
  from(tabla: string): {
    upsert(
      fila: FilaDelRelevo,
      opciones?: { onConflict: string },
    ): PromiseLike<RespuestaPg<unknown>>;
    select(columnas: string): Consulta<FilaDelRelevo[]>;
    delete(): Consulta<unknown>;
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

/** La cola viva de una sesión en la tabla: sólo `id` y hora, sin las imágenes. */
async function colaEnTabla(cliente: ClienteDelRelevo, sesion: string): Promise<EntradaDeCola[]> {
  const { data, error } = await cliente
    .from(TABLA)
    .select("id,creado_en")
    .eq("sesion", sesion)
    .gte("creado_en", corteDelTtl());
  if (error) throw new Error(error.message);
  return (data ?? []).map((f) => ({ id: f.id, en: new Date(f.creado_en).getTime() }));
}

/** Deja el arte donde la otra instancia pueda encontrarlo.
 *
 *  SI LA TABLA NO TIENE LA LLAVE (sesion, id) —la migración de la cola no se
 *  ha aplicado— el `select` de `id` o el upsert fallan. Entonces se avisa en
 *  el log y se usa el SIGUIENTE almacén (Blob, o el `Map`), no se tira la
 *  subida: `recoger` falla igual y busca en el mismo sitio. */
async function guardar(sesion: string, g: Guardado): Promise<ResultadoDeGuardar> {
  const cliente = await abrirCliente();
  if (!cliente) return guardarSinSupabase(sesion, g);
  try {
    const d = decidirPublicacion(await colaEnTabla(cliente, sesion), g.id, Date.now(), TTL_MS);
    if (!d.ok) return { estado: COMPARTIDO, rechazo: d.error };
    const { error } = await cliente.from(TABLA).upsert(
      {
        sesion,
        id: g.id,
        data_url: g.dataUrl,
        nombre: g.nombre,
        creado_en: new Date(g.en).toISOString(),
        lote: g.lote ?? null,
      },
      { onConflict: "sesion,id" },
    );
    if (error) throw new Error(error.message);
    /* El barrido va en la publicación, no en el sondeo: la tablet pregunta cada
     * segundo y un DELETE por pregunta es gasto puro. Y aunque este borrado
     * falle, lo vencido NO se entrega: `recoger` filtra por fecha. */
    await cliente.from(TABLA).delete().lt("creado_en", corteDelTtl());
    return { estado: COMPARTIDO, rechazo: null };
  } catch (e) {
    console.warn(`[relevo] ${motivoSinTabla(detalleDe(e))}`);
    return guardarSinSupabase(sesion, g);
  }
}

/** Busca la imagen MÁS VIEJA de esa sesión y, si estaba, LA BORRA: la
 *  recogida es de un solo uso. Lo vencido no existe. */
async function recoger(
  sesion: string,
  conservar = false,
): Promise<Recogido & { estado: EstadoDelAlmacen }> {
  const cliente = await abrirCliente();
  if (!cliente) return recogerSinSupabase(sesion, conservar);
  try {
    const cola = await colaEnTabla(cliente, sesion);
    const primera = masVieja(cola, Date.now(), TTL_MS);
    if (!primera) return { ...NADA, estado: COMPARTIDO };
    const { data, error } = await cliente
      .from(TABLA)
      .select("sesion,id,data_url,nombre,creado_en,lote")
      .eq("sesion", sesion)
      .eq("id", primera.id)
      .gte("creado_en", corteDelTtl())
      .maybeSingle();
    if (error) throw new Error(error.message);
    const pendientes = Math.max(0, cola.length - 1);
    if (!data) return { guardado: null, pendientes, estado: COMPARTIDO };
    const borrado = conservar
      ? { error: null }
      : await cliente.from(TABLA).delete().eq("sesion", sesion).eq("id", primera.id);
    /* Si el borrado falla, el arte se entrega igual (la tablet no tiene la
     * culpa) y lo barre el TTL; se deja constancia en el log. */
    if (borrado.error)
      console.error("[relevo] no se pudo borrar tras recoger:", borrado.error.message);
    return {
      guardado: {
        id: data.id,
        dataUrl: data.data_url,
        nombre: data.nombre,
        en: new Date(data.creado_en).getTime(),
        lote: data.lote,
      },
      pendientes,
      estado: COMPARTIDO,
    };
  } catch (e) {
    console.warn(`[relevo] ${motivoSinTabla(detalleDe(e))}`);
    return recogerSinSupabase(sesion, conservar);
  }
}

/** EL ACUSE DE RECIBO (auditoría 2026-11-12). La tablet que pregunta con
 *  `acuse` recoge SIN borrar y, en su siguiente pregunta, dice qué ids ya
 *  tiene: sólo entonces se borran. Así una respuesta perdida en la red, o que
 *  llega con la pantalla ya cerrada, no se lleva el logotipo: la imagen se
 *  vuelve a entregar y la tablet la descarta por `id` si ya la tenía. Se
 *  borra en todos los almacenes posibles: borrar lo que no está no cuesta. */
async function acusar(sesion: string, ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  acusarEnMemoria(sesion, ids);
  const cliente = await abrirCliente();
  if (cliente) {
    try {
      await cliente
        .from(TABLA)
        .delete()
        .eq("sesion", sesion)
        .in("id", [...ids]);
    } catch (e) {
      console.warn("[relevo] no se pudo acusar en la tabla:", detalleDe(e));
    }
  }
  if (hayRedis()) {
    try {
      const r = await abrirRedis();
      const p = r.pipeline();
      p.hdel(llavesRedis(sesion).indice, ...ids);
      for (const id of ids) p.del(llavesRedis(sesion, id).imagen);
      await conTope(p.exec(), "pipeline");
    } catch (e) {
      console.warn("[relevo] no se pudo acusar en Redis:", detalleDe(e));
    }
  }
  if (hayBlob()) {
    try {
      const { del } = await import("@vercel/blob");
      const urls = (await colaEnBlob(sesion)).filter((c) => ids.includes(c.id)).map((c) => c.url);
      if (urls.length) await del(urls);
    } catch (e) {
      console.warn("[relevo] no se pudo acusar en Blob:", e);
    }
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
 * Un objeto por IMAGEN, `relevo/<sesion>/<id>.json`, con el `Guardado`. La
 * sesión ya pasó `sesionValida` y el `id` `idDeImagenValido`, así que no se
 * puede pedir un pathname arbitrario; aun así se vuelve a comprobar aquí. El
 * mismo `id` SOBRESCRIBE (`allowOverwrite`: reintento y `legacy`), la cola se
 * lee con `list({ prefix })`, recoger es leer Y BORRAR la más vieja, y lo
 * vencido no se entrega aunque el barrido no haya pasado: se mira la hora.
 *
 * API verificada contra `@vercel/blob` 2.8.0 instalado: `list({ prefix,
 * limit })` → `blobs[]` con `pathname`, `url`, `uploadedAt: Date`;
 * `get(pathname, { access: "private", useCache: false })` → `{ statusCode,
 * stream, blob }` o `null`; `del(url | url[])`.
 *
 * `@vercel/blob` se importa DENTRO de la función por la misma razón que el
 * cliente de Supabase: este archivo viaja al navegador y el SDK no. */

const PREFIJO_BLOB = "relevo/";

function hayBlob(): boolean {
  return typeof process !== "undefined" && Boolean(process.env?.["BLOB_READ_WRITE_TOKEN"]?.trim());
}

function rutaEnBlob(sesion: string, id: string): string {
  if (!sesionValida(sesion)) throw new Error("sesión inválida para el almacén");
  if (idParaGuardar(id) !== id) throw new Error("id de imagen inválido para el almacén");
  return `${PREFIJO_BLOB}${sesion}/${id}.json`;
}

/** La cola de la sesión en Blob: `id`, hora de subida y url de cada objeto. */
async function colaEnBlob(sesion: string): Promise<(EntradaDeCola & { url: string })[]> {
  if (!sesionValida(sesion)) throw new Error("sesión inválida para el almacén");
  const { list } = await import("@vercel/blob");
  const { blobs } = await list({ prefix: `${PREFIJO_BLOB}${sesion}/`, limit: 100 });
  const cola: (EntradaDeCola & { url: string })[] = [];
  for (const b of blobs) {
    const id = idDesdeRuta(b.pathname, PREFIJO_BLOB, sesion);
    if (id) cola.push({ id, en: b.uploadedAt.getTime(), url: b.url });
  }
  return cola;
}

async function guardarEnBlob(sesion: string, g: Guardado): Promise<string | null> {
  const { put, list, del } = await import("@vercel/blob");
  const d = decidirPublicacion(await colaEnBlob(sesion), g.id, Date.now(), TTL_MS);
  if (!d.ok) return d.error;
  await put(rutaEnBlob(sesion, g.id), JSON.stringify(g), {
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
    const { blobs } = await list({ prefix: PREFIJO_BLOB, limit: 1000 });
    const vencidos = blobs.filter((b) => b.uploadedAt.getTime() < corte).map((b) => b.url);
    if (vencidos.length) await del(vencidos);
  } catch (e) {
    console.warn("[relevo] no se pudo barrer lo vencido en Blob:", e);
  }
  return null;
}

async function recogerDeBlob(sesion: string, conservar = false): Promise<Recogido> {
  const { get, del } = await import("@vercel/blob");
  const cola = await colaEnBlob(sesion);
  const vivas = entradasVivas(cola, Date.now(), TTL_MS);
  const primera = masVieja(vivas, Date.now(), TTL_MS);
  if (!primera) return NADA;
  const pendientes = vivas.length - 1;
  const r = await get(rutaEnBlob(sesion, primera.id), { access: "private", useCache: false });
  if (!r || r.statusCode !== 200) return { guardado: null, pendientes };
  const g = JSON.parse(await new Response(r.stream).text()) as Guardado;
  /* Un solo uso: se borra al recoger. Si el borrado falla se entrega igual
   * (la tablet no tiene la culpa) y lo barre el TTL. */
  try {
    if (!conservar) await del(r.blob.url);
  } catch (e) {
    console.warn("[relevo] no se pudo borrar de Blob tras recoger:", e);
  }
  if (typeof g?.dataUrl !== "string" || Date.now() - g.en > TTL_MS) {
    return { guardado: null, pendientes };
  }
  return { guardado: { ...g, id: primera.id }, pendientes };
}

/* ═══════════════════════════════════════════════════════════════════════════
 * EL ALMACÉN COMPARTIDO SOBRE REDIS (Upstash, Marketplace de Vercel)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * POR QUÉ EXISTE (2026-10-14). El Blob se suspendió por cuota: la tablet
 * sondea cada 1.5 s y cada sondeo era un `list()`, operación AVANZADA del
 * plan Hobby. Con el store suspendido el `list()` seguía contestando vacío
 * pero el `put()` fallaba: el celular decía «Enviamos» y la imagen se quedaba
 * en la memoria de una instancia que la tablet nunca consultaba.
 *
 * Aquí el sondeo vacío cuesta UN comando (`HGETALL` del índice). Dos llaves por
 * sesión, las dos con TTL de diez minutos:
 *   relevo:<sesion>        hash  id → hora de subida (el índice de la cola)
 *   relevo:<sesion>:<id>   texto el `Guardado` en JSON
 * Mismo `id` sobrescribe (reintento y `legacy`), recoger es leer Y BORRAR la
 * más vieja, y lo vencido no se entrega aunque siga ahí: se mira la hora. */

type ClienteRedis = import("@upstash/redis").Redis;

const hayRedis = () => credencialesRedis() !== null;

/** Importación dinámica por la misma razón que Blob y Supabase. Reintentos
 *  acotados y cada comando con tope (`conTope`): el sondeo de la tablet no
 *  puede quedarse colgado de un Redis que no contesta. */
async function abrirRedis(): Promise<ClienteRedis> {
  const cred = credencialesRedis();
  if (!cred) throw new Error("sin credenciales de Redis");
  return clienteRedis(cred);
}

const TTL_S = Math.ceil(TTL_MS / 1000);

function llavesRedis(sesion: string, id?: string) {
  if (!sesionValida(sesion)) throw new Error("sesión inválida para el almacén");
  if (id !== undefined && idParaGuardar(id) !== id)
    throw new Error("id de imagen inválido para el almacén");
  return { indice: `relevo:${sesion}`, imagen: `relevo:${sesion}:${id ?? ""}` };
}

async function colaEnRedis(r: ClienteRedis, sesion: string): Promise<EntradaDeCola[]> {
  /* Sin deserialización automática, `hgetall` contesta la lista PLANA de
   * Redis —[id, hora, id, hora…]—, no un objeto (comprobado 2026-10-14). */
  const h: unknown = await conTope(r.hgetall(llavesRedis(sesion).indice), "hgetall");
  const pares: [string, unknown][] = [];
  if (Array.isArray(h)) {
    for (let i = 0; i + 1 < h.length; i += 2) pares.push([String(h[i]), h[i + 1]]);
  } else if (h && typeof h === "object") {
    pares.push(...Object.entries(h));
  }
  return pares.map(([id, en]) => ({ id, en: Number(en) }));
}

async function guardarEnRedis(sesion: string, g: Guardado): Promise<string | null> {
  const r = await abrirRedis();
  const d = decidirPublicacion(await colaEnRedis(r, sesion), g.id, Date.now(), TTL_MS);
  if (!d.ok) return d.error;
  const { indice, imagen } = llavesRedis(sesion, g.id);
  /* La imagen ANTES que el índice: quien lea el índice siempre la encuentra. */
  await conTope(r.set(imagen, JSON.stringify(g), { ex: TTL_S }), "set");
  const p = r.pipeline();
  p.hset(indice, { [g.id]: String(g.en) });
  p.expire(indice, TTL_S);
  await conTope(p.exec(), "pipeline");
  return null;
}

async function recogerDeRedis(sesion: string, conservar = false): Promise<Recogido> {
  const r = await abrirRedis();
  const cola = await colaEnRedis(r, sesion);
  if (cola.length === 0) return NADA;
  const vivas = entradasVivas(cola, Date.now(), TTL_MS);
  const primera = masVieja(vivas, Date.now(), TTL_MS);
  const { indice } = llavesRedis(sesion);
  const vencidas = cola.filter((c) => !vivas.includes(c)).map((c) => c.id);
  if (!primera) {
    if (vencidas.length) await conTope(r.hdel(indice, ...vencidas), "hdel");
    return NADA;
  }
  const { imagen } = llavesRedis(sesion, primera.id);
  const texto = await conTope(r.get<string>(imagen), "get");
  /* Un solo uso: se borra al recoger (o, con acuse, cuando la tablet avise). */
  if (!conservar) {
    const p = r.pipeline();
    p.hdel(indice, primera.id, ...vencidas);
    p.del(imagen);
    await conTope(p.exec(), "pipeline");
  } else if (vencidas.length) {
    await conTope(r.hdel(indice, ...vencidas), "hdel");
  }
  const pendientes = vivas.length - 1;
  if (!texto) return { guardado: null, pendientes };
  const g = JSON.parse(texto) as Guardado;
  if (typeof g?.dataUrl !== "string" || Date.now() - g.en > TTL_MS) {
    return { guardado: null, pendientes };
  }
  return { guardado: { ...g, id: primera.id }, pendientes };
}

const sinRedis = (detalle: string): EstadoDelAlmacen => ({
  compartido: false,
  motivo:
    `Redis está configurado pero no contestó (${detalle}). ` +
    "Mientras tanto el arte se queda en la memoria de esta instancia.",
});

/** Sin Supabase: Redis si hay credenciales, si no Blob si hay token, y si
 *  no —o si el almacén falla— el `Map`. */
async function guardarSinSupabase(sesion: string, g: Guardado): Promise<ResultadoDeGuardar> {
  if (hayRedis()) {
    try {
      return { estado: COMPARTIDO, rechazo: await guardarEnRedis(sesion, g) };
    } catch (e) {
      return { estado: sinRedis(detalleDe(e)), rechazo: guardarEnMemoria(sesion, g) };
    }
  }
  if (hayBlob()) {
    try {
      return { estado: COMPARTIDO, rechazo: await guardarEnBlob(sesion, g) };
    } catch (e) {
      return { estado: sinBlob(detalleDe(e)), rechazo: guardarEnMemoria(sesion, g) };
    }
  }
  return { estado: SIN_ENTORNO, rechazo: guardarEnMemoria(sesion, g) };
}

async function recogerSinSupabase(
  sesion: string,
  conservar = false,
): Promise<Recogido & { estado: EstadoDelAlmacen }> {
  if (hayRedis()) {
    try {
      return { ...(await recogerDeRedis(sesion, conservar)), estado: COMPARTIDO };
    } catch (e) {
      return { ...recogerDeMemoria(sesion, conservar), estado: sinRedis(detalleDe(e)) };
    }
  }
  if (hayBlob()) {
    try {
      return { ...(await recogerDeBlob(sesion, conservar)), estado: COMPARTIDO };
    } catch (e) {
      return { ...recogerDeMemoria(sesion, conservar), estado: sinBlob(detalleDe(e)) };
    }
  }
  return { ...recogerDeMemoria(sesion, conservar), estado: SIN_ENTORNO };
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
 *  dónde dejarla después de subirla es enterarse tarde. Si la tabla no tiene
 *  la llave de la cola, el relevo cae a Blob: eso sigue siendo compartido. */
async function revisarAlmacen(): Promise<EstadoDelAlmacen> {
  const cliente = await abrirCliente();
  if (!cliente) return hayRedis() || hayBlob() ? COMPARTIDO : SIN_ENTORNO;
  try {
    const { error } = await cliente
      .from(TABLA)
      .select("sesion,id")
      .eq("sesion", "no-existe-y-no-pasa-nada")
      .limit(1);
    if (error) throw new Error(error.message);
    return COMPARTIDO;
  } catch (e) {
    if (!hayRedis() && !hayBlob()) return sinTabla(detalleDe(e));
    console.warn(`[relevo] ${motivoSinTabla(detalleDe(e))}`);
    return COMPARTIDO;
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
  /** El `id` con el que quedó en la cola (`legacy` si no se mandó). */
  id?: string;
};

/* La forma de la sesión —y la del `id`— se revisa DENTRO del handler (y no en
 * el esquema) para que el celular reciba «Sesión inválida.» como respuesta y
 * no como falla del sistema. El esquema solo pone topes de tamaño. `id` y
 * `lote` son opcionales: un celular con el código anterior no los manda. */
const EntradaDePublicar = z.object({
  sesion: z.string().max(64),
  dataUrl: z.string().max(MAX_DATA_URL),
  nombre: z.string().max(255),
  id: z.string().max(64).optional(),
  lote: z.string().max(64).optional(),
  /* Lo que pidió el cliente; lo que no se entiende es `automatico`. */
  tratamiento: z.string().max(16).optional(),
});

/* `acuse` presente (aunque vacío) = recogida en dos fases: no se borra al
 * leer, se borra lo que la tablet ya confirmó. Sin `acuse` (/logotipo, una
 * tablet con el código anterior) sigue el borrado al leer de siempre. */
const EntradaDeConsultar = z.object({
  sesion: z.string().max(64),
  acuse: z.array(z.string().max(64)).max(16).optional(),
});

const enVercel = () => typeof process !== "undefined" && Boolean(process.env?.["VERCEL"]);

/** No culpa a la imagen ni habla del almacén (DEFINIDO-POR-DIEGO 2026-10-05). */
const NO_LLEGO_A_LA_TABLET =
  "Tu logotipo no llegó a la tablet. Intenta de nuevo en un momento; si sigue igual, pide que lo suban desde la tablet.";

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
    const id = idParaGuardar(data.id);
    if (!id) {
      return {
        ok: false,
        error: "Identificador de imagen inválido.",
        almacen: paraLaPantalla(await revisarAlmacen()),
      };
    }
    const error = validar(data.dataUrl);
    if (error) return { ok: false, error, almacen: paraLaPantalla(await revisarAlmacen()) };
    /* SÓLO UN QR REGISTRADO Y VIGENTE ACEPTA SUBIDAS (seguridad, 2026-12-14).
     * Antes cualquier id con forma válida guardaba 4 MB en el almacén
     * compartido. Lo registra la tablet CON SESIÓN al sondear (`consultarLogo`
     * o `/api/relevo-logo`), y cada QR tiene tope de subidas. Las e2e
     * (`AUTH_MODO=pruebas`) abren `/subir/<sesion>` sin tablet: ahí no se exige. */
    const B = await import("@/server/plataforma/sesion-del-bridge.server");
    const { qrAceptaPublicacion, MENSAJE_QR_SIN_REGISTRO, modoDeAuth } =
      await import("@/lib/erp/sesion-firmada");
    if (modoDeAuth(process.env) !== "pruebas") {
      const [registrado, publicadas] = await Promise.all([
        B.qrRegistrado(data.sesion),
        B.publicacionesDelQr(data.sesion),
      ]);
      if (!qrAceptaPublicacion(registrado, publicadas))
        return {
          ok: false,
          error: MENSAJE_QR_SIN_REGISTRO,
          almacen: paraLaPantalla(await revisarAlmacen()),
          id,
        };
      await B.contarPublicacionDelQr(data.sesion);
    }
    const guardado = await guardar(data.sesion, {
      id,
      dataUrl: data.dataUrl,
      nombre: (data.nombre || "arte-del-cliente").slice(0, 80),
      en: Date.now(),
      /* Un lote mal formado no tumba la subida: sólo agrupa, y se descarta. */
      lote: idDeImagenValido(data.lote) ? data.lote : null,
      tratamiento: tratamientoDelRelevo(data.tratamiento),
    });
    const estado = paraLaPantalla(guardado.estado);
    if (guardado.rechazo) return { ok: false, error: guardado.rechazo, almacen: estado, id };
    /* En Vercel la memoria de una instancia NO llega a la tablet: decir
     * «Enviamos» sería mentirle al cliente (pasó el 2026-10-13/14 con el Blob
     * suspendido). En desarrollo hay un solo proceso y la memoria sí sirve. */
    if (!estado.compartido && enVercel()) {
      return { ok: false, error: NO_LLEGO_A_LA_TABLET, almacen: estado, id };
    }
    return { ok: true, error: null, almacen: estado, id };
  });

/** Lo que contesta una consulta del relevo (función de servidor y `/api/relevo-logo`). */
async function consultaLocal(sesion: string, acuse: readonly string[] | undefined) {
  /* UNA imagen por respuesta —la más vieja de la cola— y cuántas quedan
   * detrás. Quien sondea vuelve a preguntar para la siguiente. */
  const conAcuse = acuse !== undefined;
  if (conAcuse) {
    const ids = acuse.filter((id) => idParaGuardar(id) === id);
    await acusar(sesion, ids);
  }
  const recogido = await recoger(sesion, conAcuse);
  const guardado = recogido.guardado;
  const estado = paraLaPantalla(recogido.estado);
  if (!guardado) return { listo: false as const, almacen: estado, pendientes: recogido.pendientes };
  return {
    listo: true as const,
    id: guardado.id,
    dataUrl: guardado.dataUrl,
    nombre: guardado.nombre,
    lote: guardado.lote ?? null,
    /* Una imagen guardada antes de este campo no lo trae: `automatico`. */
    tratamiento: tratamientoDelRelevo(guardado.tratamiento),
    pendientes: recogido.pendientes,
    almacen: estado,
  };
}
type ConsultaDelRelevo = Awaited<ReturnType<typeof consultaLocal>>;

/* EL QR DESDE CUALQUIER RED (Diego, 2026-11-25: «necesito que el código QR
 * funcione sin importar la red en la que esté el celular»). En el servidor de
 * IIS la tablet abre por una IP de la red de servidores (172.16.0.x) que NINGÚN
 * celular alcanza. Ahí el QR lleva a la dirección pública (`VITE_URL_PUBLICA`),
 * el celular sube a ese servidor (Vercel, con almacén compartido) y ESTE
 * servidor, si su memoria no tiene nada, se lo pide por `/api/relevo-logo`
 * (de servidor a servidor: sin CSRF ni CSP del navegador). En Vercel no aplica. */
export const RUTA_RELEVO_LOGO = "/api/relevo-logo";

function baseRemota(): string | null {
  if (enVercel()) return null;
  const v =
    (typeof process !== "undefined" ? process.env?.["RELEVO_REMOTO_URL"]?.trim() : "") ||
    ((import.meta.env?.["VITE_URL_PUBLICA"] as string | undefined)?.trim() ?? "");
  return /^https:\/\//.test(v) ? v.replace(/\/+$/, "") : null;
}

/* LA CONSULTA REMOTA NO SE AMONTONA NI CUELGA LA TABLET (2026-11-27).
 *  · Tope 6 s, POR DEBAJO del tope del sondeo de la tablet (8 s,
 *    `TOPE_DEL_SONDEO_MS`): con 12 s la tablet soltaba la pregunta, volvía a
 *    preguntar a los 800 ms y el servidor seguía colgado de la anterior —dos,
 *    tres peticiones a la vez al servidor público por cada tablet.
 *  · Una sola en vuelo por (sesión, acuse): la pregunta repetida se sube a la
 *    que ya va en camino en vez de abrir otra.
 *  · Si el servidor público falla seguido, se deja de preguntarle un rato
 *    (5 s, doblando hasta 60 s) y se contesta con lo local; el primer acierto
 *    lo reabre. Lo que subió el celular no se pierde: sigue allá con su acuse. */
const TOPE_REMOTO_MS = 6_000;
const FALLOS_PARA_PAUSAR = 3;
const PAUSA_MIN_MS = 5_000;
const PAUSA_MAX_MS = 60_000;
const enVueloRemoto = new Map<string, Promise<ConsultaDelRelevo | null>>();
let fallosRemotos = 0;
let pausaRemotaHasta = 0;

function anotarRemoto(ok: boolean): void {
  if (ok) {
    fallosRemotos = 0;
    pausaRemotaHasta = 0;
    return;
  }
  fallosRemotos += 1;
  if (fallosRemotos >= FALLOS_PARA_PAUSAR) {
    const pausa = Math.min(PAUSA_MAX_MS, PAUSA_MIN_MS * 2 ** (fallosRemotos - FALLOS_PARA_PAUSAR));
    pausaRemotaHasta = Date.now() + pausa;
  }
}

function consultaRemota(
  base: string,
  sesion: string,
  acuse: readonly string[] | undefined,
  firma = "",
): Promise<ConsultaDelRelevo | null> {
  if (Date.now() < pausaRemotaHasta) return Promise.resolve(null);
  const q = new URLSearchParams({ sesion });
  if (acuse !== undefined) q.set("acuse", acuse.join(","));
  const llave = q.toString();
  const previa = enVueloRemoto.get(llave);
  if (previa) return previa;
  const p = (async () => {
    const control = new AbortController();
    const reloj = setTimeout(() => control.abort(), TOPE_REMOTO_MS);
    try {
      /* La sesión de la tablet viaja al servidor público: sin ella no
       * registra el QR ni entrega nada (2026-12-14). */
      /* Y este servidor se presenta con SU llave (2026-12-15): la firma de la
       * tablet es del bridge de aquí y allá no la pueden comprobar. */
      const llave = llaveDelRelevo(process.env);
      const r = await fetch(`${base}${RUTA_RELEVO_LOGO}?${q}`, {
        signal: control.signal,
        headers: {
          ...(firma ? { [CABECERA_DE_SESION]: firma } : {}),
          ...(llave ? { [CABECERA_LLAVE_DEL_RELEVO]: llave } : {}),
        },
      });
      if (!r.ok) {
        anotarRemoto(false);
        return null;
      }
      const cuerpo = (await r.json()) as ConsultaDelRelevo;
      anotarRemoto(true);
      return cuerpo;
    } catch (e) {
      anotarRemoto(false);
      if (fallosRemotos <= FALLOS_PARA_PAUSAR)
        console.warn(`[relevo] El servidor público no contestó (${detalleDe(e)}).`);
      return null;
    } finally {
      clearTimeout(reloj);
      enVueloRemoto.delete(llave);
    }
  })();
  enVueloRemoto.set(llave, p);
  return p;
}

/** `/api/relevo-logo?sesion=…&acuse=a,b` · la misma consulta que la función de
 *  servidor, para que otro servidor (IIS) recoja lo que subió el celular aquí.
 *  La sesión es la llave (aleatoria, 10 min), igual que `/subir/<sesion>`. */
export async function relevoPorApi(request: Request): Promise<Response> {
  const u = new URL(request.url);
  const sesion = u.searchParams.get("sesion") ?? "";
  const json = (status: number, cuerpo: unknown, extra: Record<string, string> = {}) =>
    new Response(JSON.stringify(cuerpo), {
      status,
      headers: { "content-type": "application/json", "cache-control": "no-store", ...extra },
    });
  if (request.method !== "GET" || !sesionValida(sesion))
    return json(400, { error: "Sesión inválida." });
  /* LÍMITE DE FRECUENCIA Y SESIÓN (seguridad, 2026-12-14). Quien llama es otro
   * servidor (IIS) que sondea por todas sus tablets: 900/min por IP. Y trae
   * la sesión firmada de la tablet que preguntó; sin ella no hay respuesta. */
  const { almacenDeLimites, ipDelCliente } = await import("@/server/plataforma/limites");
  const paso = await almacenDeLimites().consumir(
    `relevoPorApi|ip:${ipDelCliente(request.headers)}`,
    { maximo: 900, ventanaMs: 60_000 },
  );
  if (!paso.permitido)
    return json(
      429,
      { error: "Demasiadas consultas." },
      { "retry-after": String(Math.ceil(paso.reintentarEnMs / 1000)) },
    );
  const B = await import("@/server/plataforma/sesion-del-bridge.server");
  /* Pasa la sesión que ESTE servidor puede comprobar, o el servidor de IIS con
   * la llave compartida (su tablet ya la validó su bridge; 2026-12-15). */
  const deServidor = llaveDelRelevoValida(
    request.headers.get(CABECERA_LLAVE_DEL_RELEVO),
    process.env,
  );
  if (!deServidor && !(await B.sesionDeLaPeticion(request.headers)).ok)
    return json(401, { error: "Sin sesión." });
  await B.registrarQr(sesion);
  const crudo = u.searchParams.get("acuse");
  const acuse = crudo === null ? undefined : crudo.split(",").filter(Boolean).slice(0, 16);
  const r = await consultaLocal(sesion, acuse);
  return new Response(JSON.stringify(r), {
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

export const consultarLogo = createServerFn({ method: "GET" })
  .middleware([contextoDePlataforma])
  .inputValidator(validarCon(EntradaDeConsultar))
  .handler(async ({ data, context }) => {
    if (!sesionValida(data.sesion)) {
      throw new ErrorDePlataforma("ENTRADA_INVALIDA", "Sesión inválida.");
    }
    /* La tablet (con sesión: esta función es protegida) REGISTRA su QR al
     * sondear: sólo un QR registrado acepta la subida del celular. */
    if (!context.sesion) throw new ErrorDePlataforma("NO_AUTENTICADO");
    const B = await import("@/server/plataforma/sesion-del-bridge.server");
    await B.registrarQr(data.sesion);
    const local = await consultaLocal(data.sesion, data.acuse);
    const base = baseRemota();
    if (local.listo || !base) return local;
    /* Lo que subió el celular a la dirección pública. */
    const { getRequest } = await import("@tanstack/react-start/server");
    const firma = getRequest().headers.get(CABECERA_DE_SESION) ?? "";
    const remota = await consultaRemota(base, data.sesion, data.acuse, firma);
    return remota?.listo ? remota : local;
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
  ID_LEGACY,
  MAX_EN_COLA,
  nuevaSesion,
  nuevoIdDeImagen,
  PATRON_ID_DE_IMAGEN,
  PATRON_SESION,
  relevoEsCompartido,
  sesionValida,
  TRATAMIENTO_POR_OMISION,
  tratamientoDelRelevo,
  type Alcance,
  type TratamientoDelCliente,
  type DestinoDeSubida,
  type RelevoCompartido,
} from "./destino-de-subida";
