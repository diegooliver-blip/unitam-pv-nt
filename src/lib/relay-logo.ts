import { createServerFn } from "@tanstack/react-start";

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
 * reemplazando el arte anterior.
 */

const TTL_MS = 10 * 60 * 1000;
const MAX_BYTES = 4 * 1024 * 1024;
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
 *  `integrations/supabase/types.ts` lo genera Supabase y solo declara
 *  `pedidos`; no es de este agente y regenerarlo con la tabla nueva queda
 *  pedido al orquestador. Mientras tanto, describir aquí las cuatro llamadas
 *  que se hacen es más honesto que un `any`: si mañana se le cambia el nombre
 *  a una columna, esto no compila. */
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
    delete(): { lt(columna: string, valor: string): PromiseLike<RespuestaPg<unknown>> };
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

/** Busca el arte de esa sesión. Lo vencido no existe. */
async function recoger(
  sesion: string,
): Promise<{ guardado: Guardado | null; estado: EstadoDelAlmacen }> {
  const cliente = await abrirCliente();
  if (!cliente) {
    limpiar();
    return { guardado: almacen.get(sesion) ?? null, estado: SIN_ENTORNO };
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
    return {
      guardado: almacen.get(sesion) ?? null,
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
  if (bytes > MAX_BYTES) return "La imagen pesa más de 4 MB.";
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

export const publicarLogo = createServerFn({ method: "POST" })
  .inputValidator((d: { sesion: string; dataUrl: string; nombre: string }) => d)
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
  .inputValidator((d: { sesion: string }) => d)
  .handler(async ({ data }) => {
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
export const estadoDelRelevo = createServerFn({ method: "GET" }).handler(
  async (): Promise<EstadoDelAlmacen> => await revisarAlmacen(),
);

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
