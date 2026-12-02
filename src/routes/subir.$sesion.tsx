import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Check, ImageUp, Loader2, Sparkles, TriangleAlert } from "lucide-react";
import { estadoDelRelevo, MAX_BYTES_DEL_RELEVO, publicarLogo } from "@/lib/relay-logo";
import {
  MAX_EN_COLA,
  nuevoIdDeImagen,
  tituloDeEnviados,
  type TratamientoDelCliente,
} from "@/lib/destino-de-subida";
import { ACCEPT_DE_ARCHIVO } from "@/lib/formato-para-el-erp";
import { MarcaUnitam } from "@/components/MarcaUnitam";
import { SubirFotoDelPedido } from "@/components/flujo/pedido-desde-archivo/SubirFotoDelPedido";

export const Route = createFileRoute("/subir/$sesion")({
  head: () => ({
    meta: [
      { title: "UNITAM · Sube tu logotipo" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  /* v49 · `?modo=pedido`: el mismo relevo, para la foto del pedido. */
  validateSearch: (s: Record<string, unknown>): { modo?: "pedido" } =>
    s["modo"] === "pedido" ? { modo: "pedido" } : {},
  component: PaginaDeSubida,
});

function PaginaDeSubida() {
  const { sesion } = Route.useParams();
  const { modo } = Route.useSearch();
  return modo === "pedido" ? <SubirFotoDelPedido sesion={sesion} /> : <Subir />;
}

/** El tope del relevo, importado de `relay-logo.ts` (no escrito a mano: antes
 *  eran dos números que podían separarse), con 3 % de margen para que el
 *  redondeo del base64 nunca lo rebase. El servidor corta el data URL en
 *  4 000 000 caracteres para caber en los ~4.5 MB de una función de Vercel. */
const TOPE_DEL_RELEVO = Math.floor(MAX_BYTES_DEL_RELEVO * 0.97);

/** Prepara la imagen EN EL CELULAR antes de subirla.
 *
 *  Antes la reducía a 1 400 px y la mandaba en PNG, que con una foto de
 *  galería rebasaba los 4 MB del servidor sin avisar, y con un HEIC ni
 *  siquiera abría. Ahora pasa por la MISMA puerta que la tablet
 *  (la de `normalizarImagen`: HEIC, PDF, SVG, TIFF, rotación EXIF…) y después se
 *  codifica para caber: PNG si cabe, si no WEBP o JPEG según tenga o no
 *  transparencia, bajando de tamaño hasta que quepa. */
async function prepararParaSubir(file: File): Promise<{ dataUrl: string; nombre: string }> {
  /* Una sola pasada a `LADO_DEL_RELEVO` (2 400 px, lo que lee el pipeline):
   * antes se hacía un PNG de 12 MP para tirarlo enseguida. Ver
   * `prepararParaElRelevo` para los tiempos medidos. */
  const { prepararParaElRelevo } = await import("@/lib/entrada-de-imagen");
  const viaje = await prepararParaElRelevo(file, TOPE_DEL_RELEVO);
  return { dataUrl: viaje.dataUrl, nombre: file.name };
}

/* ── LO QUE SE LE PREGUNTA AL SERVIDOR ANTES DE PEDIRLE NADA AL CLIENTE ─────
 *
 * Esta pantalla tenía UN mensaje de error para TODO: «No se pudo leer la
 * imagen. Intenta con otra.» Y eso hizo perder media hora más de una vez,
 * porque el mensaje culpa al archivo del cliente cuando el problema era del
 * servidor: sin las variables de Supabase, `attachSupabaseAuth` —middleware
 * GLOBAL de funciones de servidor— lanzaba, y NINGUNA función de servidor
 * llegaba a ejecutarse. El celular decía «prueba con otra foto», el cliente
 * probaba con otras tres, y las tres fallaban igual.
 *
 * Ahora son tres preguntas distintas con tres respuestas distintas:
 *
 *   1. ¿Arrancan las funciones de servidor? Se comprueba al abrir, con una
 *      llamada que no escribe nada. Si no contesta, el problema es de la
 *      sucursal y se dice así.
 *   2. ¿Hay almacén compartido? Eso es asunto del servidor: lo anota en su
 *      log y no se le enseña al cliente (DEFINIDO-POR-DIEGO, 2026-10-05).
 *   3. ¿Se pudo leer ESTA imagen? Eso —y solo eso— es culpa del archivo.
 */
type Servidor = "preguntando" | "vivo" | "no-responde";

/* ── VARIAS IMÁGENES, EN SERIE (fase F2, `docs/AUDITORIA-VARIOS-LOGOTIPOS.md`) ─
 *
 * El cliente puede elegir varias de su galería. Se procesan UNA POR UNA —la
 * preparación decodifica a 2 400 px y dos a la vez ahogan a un celular de
 * gama baja—, cada una con su `id` (`nuevoIdDeImagen`), y cada una con su
 * renglón: en espera, preparando, subiendo, enviado o error con «Reintentar».
 * Reintentar reusa el MISMO `id` y la imagen ya preparada: si la primera vez
 * sí llegó al servidor, el reintento la reemplaza, no la duplica.
 *
 * Con UN solo archivo la pantalla es la de siempre: el botón grande dice
 * «Subiendo…», y al terminar sale la vista previa grande.
 *
 * ¿LA LIMPIAMOS O ASÍ? (Diego, 2026-11-06): ya preparada, y ANTES de subirla,
 * cada imagen se detiene en `eligiendo` y sale una ventanita con su miniatura:
 * «Que UNITAM la limpie y recorte» o «Usarla así, como la subí». Ninguna va
 * marcada: hasta que el cliente toca una, esa imagen no sube y la siguiente
 * espera. La respuesta viaja con la imagen (`tratamiento`); «Reintentar» no
 * vuelve a preguntar. */
type EstadoDeArchivo = "en-espera" | "preparando" | "eligiendo" | "subiendo" | "enviado" | "error";

type ArchivoDelCliente = {
  id: string;
  file: File;
  estado: EstadoDeArchivo;
  /** La imagen ya preparada: se guarda para que «Reintentar» no la rehaga. */
  dataUrl: string | null;
  error: string;
  /** Lo que eligió el cliente en la ventanita; `null` = aún no responde. */
  tratamiento: TratamientoDelCliente | null;
};

const ETIQUETA: Record<EstadoDeArchivo, string> = {
  "en-espera": "En espera",
  preparando: "Preparando…",
  eligiendo: "Esperando tu respuesta",
  subiendo: "Subiendo…",
  enviado: "Enviado",
  error: "No se envió",
};

const ERROR_DEL_SERVIDOR =
  "Tu imagen está bien: es el sistema de la sucursal el que no está recibiendo la " +
  "subida. Enséñale esta pantalla a quien te atiende.";

/** Lo más que se espera a que termine una subida antes de ofrecer reintentar. */
const TOPE_DE_SUBIDA_MS = 45_000;
const SE_TARDO_EN_SUBIR = "No terminó de subir. Revisa tu señal y toca «Reintentar».";

function Subir() {
  const { sesion } = Route.useParams();
  const [archivos, setArchivos] = useState<ArchivoDelCliente[]>([]);
  const [servidor, setServidor] = useState<Servidor>("preguntando");
  /** Se eligieron más de las que caben en una tanda. */
  const [recortados, setRecortados] = useState(0);
  const [vuelta, setVuelta] = useState(0);
  const input = useRef<HTMLInputElement | null>(null);
  const ocupado = useRef(false);
  /** Una selección de la galería es un lote; sólo agrupa, no decide nada. */
  const lote = useRef(nuevoIdDeImagen());

  useEffect(() => {
    let vivo = true;
    estadoDelRelevo()
      .then(() => {
        if (vivo) setServidor("vivo");
      })
      .catch(() => {
        /* No contestó. No se sabe por qué —configuración, red, despliegue a
         * medias—, y da igual: lo que importa es que no es la imagen del
         * cliente, y que quien atiende tiene que enterarse. */
        if (vivo) setServidor("no-responde");
      });
    return () => {
      vivo = false;
    };
  }, []);

  function actualizar(id: string, cambio: Partial<ArchivoDelCliente>) {
    setArchivos((xs) => xs.map((a) => (a.id === id ? { ...a, ...cambio } : a)));
  }

  /* EL TRABAJADOR EN SERIE: toma la siguiente en espera sólo cuando la
   * anterior terminó. `vuelta` lo despierta al soltar el turno. */
  useEffect(() => {
    if (ocupado.current) return;
    /* Con la ventanita abierta no avanza nadie: una pregunta a la vez. */
    if (archivos.some((a) => a.estado === "eligiendo")) return;
    const siguiente = archivos.find((a) => a.estado === "en-espera");
    if (!siguiente) return;
    ocupado.current = true;
    void procesar(siguiente).finally(() => {
      ocupado.current = false;
      setVuelta((v) => v + 1);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `procesar` lee sólo refs y setters
  }, [archivos, vuelta]);

  async function procesar(a: ArchivoDelCliente) {
    actualizar(a.id, { estado: "preparando", error: "" });

    /* PRIMERO LA IMAGEN, Y SU ERROR ES SUYO. */
    let dataUrl = a.dataUrl;
    if (!dataUrl) {
      try {
        dataUrl = (await prepararParaSubir(a.file)).dataUrl;
      } catch (e) {
        /* `ImagenQueNoEntra` ya trae la frase para el cliente (pesa de más,
         * está dañada, es un HEIC raro…). Cualquier otra cosa es la genérica. */
        actualizar(a.id, {
          estado: "error",
          error:
            e instanceof Error && e.name === "ImagenQueNoEntra"
              ? e.message
              : "No se pudo leer esta imagen. Intenta con otra.",
        });
        return;
      }
    }
    /* LA PREGUNTA, con la imagen ya preparada para enseñarla. Al responder,
     * vuelve a la cola con su respuesta y aquí sigue a subir. */
    if (!a.tratamiento) {
      actualizar(a.id, { estado: "eligiendo", dataUrl });
      return;
    }
    actualizar(a.id, { estado: "subiendo", dataUrl });

    /* DESPUÉS EL SERVIDOR, Y SU ERROR ES DEL SERVIDOR. */
    /* NUNCA «SUBIENDO…» PARA SIEMPRE (auditoría 2026-11-12): con mala señal
     * la petición puede quedarse colgada minutos. A los `TOPE_DE_SUBIDA_MS`
     * se suelta y se ofrece «Reintentar»; el reintento lleva el mismo `id`,
     * así que si la primera sí llegó, la segunda la reemplaza y no duplica. */
    let tope = 0;
    try {
      const r = await Promise.race([
        publicarLogo({
          data: {
            sesion,
            dataUrl,
            nombre: a.file.name,
            id: a.id,
            lote: lote.current,
            tratamiento: a.tratamiento,
          },
        }),
        new Promise<"tope">((resolver) => {
          tope = window.setTimeout(() => resolver("tope"), TOPE_DE_SUBIDA_MS);
        }),
      ]);
      window.clearTimeout(tope);
      if (r === "tope") {
        actualizar(a.id, { estado: "error", error: SE_TARDO_EN_SUBIR });
        return;
      }
      setServidor("vivo");
      if (!r.ok) {
        actualizar(a.id, { estado: "error", error: r.error ?? "No se pudo subir." });
        return;
      }
      actualizar(a.id, { estado: "enviado" });
    } catch {
      window.clearTimeout(tope);
      setServidor("no-responde");
      actualizar(a.id, { estado: "error", error: ERROR_DEL_SERVIDOR });
    }
  }

  function agregar(files: File[]) {
    if (files.length === 0) return;
    const caben = files.slice(0, MAX_EN_COLA);
    setRecortados(files.length - caben.length);
    lote.current = nuevoIdDeImagen();
    setArchivos((xs) => [
      ...xs,
      ...caben.map((file): ArchivoDelCliente => ({
        id: nuevoIdDeImagen(),
        file,
        estado: "en-espera",
        dataUrl: null,
        error: "",
        tratamiento: null,
      })),
    ]);
  }

  const enviados = archivos.filter((a) => a.estado === "enviado").length;
  const trabajando = archivos.some(
    (a) =>
      a.estado === "en-espera" ||
      a.estado === "preparando" ||
      a.estado === "eligiendo" ||
      a.estado === "subiendo",
  );
  const preguntando = archivos.find((a) => a.estado === "eligiendo" && a.dataUrl) ?? null;
  const listo = enviados > 0 && !trabajando;
  const unico = archivos.length === 1 ? archivos[0]! : null;
  /* Con un archivo que va bien, la pantalla de siempre; el renglón aparece
   * cuando hay varios o cuando ese único necesita «Reintentar». */
  const conLista = archivos.length > 1 || unico?.estado === "error";

  /* Lo que hay que advertir antes de que el cliente elija su foto. `null`
   * cuando no hay nada que advertir. */
  const advertencia =
    servidor === "no-responde"
      ? "El sistema de la sucursal no está contestando. No es tu celular ni tu imagen: " +
        "avísale a quien te atiende antes de subir nada."
      : null;

  return (
    <main className="tela-mundo subir grid min-h-screen place-items-center px-5 py-10">
      <div className="subir__hoja w-full max-w-sm text-center">
        {/* La página que abre el cliente al escanear: lo primero que ve es
         * a quién le está mandando su logotipo (Diego, 2026-10-23). */}
        <MarcaUnitam tamano="portada" />

        {listo ? (
          <>
            <span className="subir__listo animate-pop mx-auto mt-8 grid size-16 place-items-center rounded-full">
              <Check className="size-8 text-success" strokeWidth={3} />
            </span>
            <h1 className="subir__titulo mt-4">
              {/* «Enviamos», no «llegó»: el celular sabe que el servidor lo
               * guardó, no que la tablet ya lo recogió. */}
              {tituloDeEnviados(enviados)}
            </h1>
            {/* EN EL CELULAR NO HAY MÁS QUE HACER: el recorte, el fondo, el
             * vector y la vista bordada los hace la tablet sola, a la vista
             * del cliente. Aquí sólo se confirma la entrega. */}
            <p className="subir__ayuda mt-2">
              Mira la pantalla de la sucursal: ahí se prepara cada uno para bordar. Puedes cerrar
              esta página o agregar más.
            </p>
            {!conLista && unico?.dataUrl && (
              <img
                src={unico.dataUrl}
                alt="Tu logotipo"
                className="subir__papel mx-auto mt-5 max-h-52 object-contain p-3"
              />
            )}
          </>
        ) : (
          <>
            <h1 className="subir__titulo mt-8">Sube tu logotipo</h1>
            <p className="subir__ayuda mt-2">
              Elige una o varias imágenes de tu galería. Aparecerán en la pantalla de la sucursal.
            </p>
          </>
        )}

        {/* LO QUE NO VA A FUNCIONAR SE DICE ANTES, no después de que el
         * cliente busque su logotipo en la galería. */}
        {advertencia && (
          <p
            className="mt-5 flex items-start gap-2 rounded-xl border border-warning bg-warning/10 px-3 py-2.5 text-left text-xs leading-relaxed font-semibold text-warning-foreground"
            data-testid="aviso-del-relevo"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            <span>{advertencia}</span>
          </p>
        )}

        {conLista && (
          <ul className="mt-5 space-y-2 text-left" data-testid="lista-de-logotipos">
            {archivos.map((a) => (
              <li
                key={a.id}
                data-testid="logotipo-del-cliente"
                data-estado={a.estado}
                className="subir__papel p-2"
              >
                <div className="flex items-center gap-3">
                  {a.dataUrl ? (
                    <img
                      src={a.dataUrl}
                      alt=""
                      className="size-12 shrink-0 rounded-lg border border-border bg-background object-contain"
                    />
                  ) : (
                    <span className="grid size-12 shrink-0 place-items-center rounded-lg border border-border bg-background">
                      <ImageUp className="size-5 text-muted-foreground" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-foreground">{a.file.name}</p>
                    <p
                      className={
                        "mt-0.5 flex items-center gap-1 text-[11px] font-semibold " +
                        (a.estado === "enviado"
                          ? "text-success"
                          : a.estado === "error"
                            ? "text-destructive"
                            : "text-muted-foreground")
                      }
                    >
                      {(a.estado === "preparando" || a.estado === "subiendo") && (
                        <Loader2 className="size-3 animate-spin" />
                      )}
                      {a.estado === "enviado" && <Check className="size-3" strokeWidth={3} />}
                      {ETIQUETA[a.estado]}
                    </p>
                  </div>
                  {a.estado === "error" && (
                    <button
                      type="button"
                      onClick={() => actualizar(a.id, { estado: "en-espera", error: "" })}
                      className="touch shrink-0 rounded-lg border border-border bg-background px-3 text-xs font-bold text-foreground"
                    >
                      Reintentar
                    </button>
                  )}
                </div>
                {a.estado === "error" && a.error && (
                  <p className="mt-2 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/8 px-2.5 py-2 text-xs font-semibold text-destructive">
                    <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                    {a.error}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}

        {recortados > 0 && (
          <p className="mt-3 text-xs font-semibold text-muted-foreground">
            Se envían hasta {MAX_EN_COLA} a la vez: {recortados} no entraron en esta tanda.
            Agrégalas cuando terminen estas.
          </p>
        )}

        {listo ? (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="tela-boton-hilo mt-5 w-full"
            data-variante="suave"
          >
            Agregar más
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => input.current?.click()}
              disabled={trabajando}
              className="subir__elegir touch mt-7 flex w-full flex-col items-center gap-3 px-6 py-10 disabled:opacity-60"
            >
              {trabajando ? (
                <>
                  <Loader2 className="size-8 animate-spin" />
                  Subiendo…
                </>
              ) : (
                <>
                  <span className="subir__icono" aria-hidden="true">
                    <ImageUp className="size-7" strokeWidth={1.8} />
                  </span>
                  {archivos.length > 0 ? "Agregar más" : "Elegir de mi galería"}
                </>
              )}
            </button>

            <p className="subir__pie mt-5">
              Foto o archivo: JPG, PNG, HEIC, WEBP, PDF, SVG y más, hasta 25 MB cada uno y hasta{" "}
              {MAX_EN_COLA} a la vez. El enlace vence en 10 minutos y solo funciona en esta
              sucursal.
            </p>
          </>
        )}

        {preguntando && (
          <VentanitaDeTratamiento
            key={preguntando.id}
            imagen={preguntando.dataUrl!}
            nombre={preguntando.file.name}
            onElegir={(tratamiento) =>
              actualizar(preguntando.id, { tratamiento, estado: "en-espera" })
            }
          />
        )}

        <input
          ref={input}
          type="file"
          accept={ACCEPT_DE_ARCHIVO}
          multiple
          hidden
          onChange={(e) => {
            const elegidos = Array.from(e.target.files ?? []);
            /* Para que «Agregar más» acepte también el mismo archivo. */
            e.target.value = "";
            agregar(elegidos);
          }}
        />
      </div>
    </main>
  );
}

/** LA VENTANITA (Diego, 2026-11-06): pequeña, clara y para el pulgar. Las dos
 *  opciones pesan lo mismo y ninguna va marcada; no se cierra tocando fuera,
 *  porque cerrarla sin responder sería elegir en silencio. */
function VentanitaDeTratamiento({
  imagen,
  nombre,
  onElegir,
}: {
  imagen: string;
  nombre: string;
  onElegir: (t: TratamientoDelCliente) => void;
}) {
  /* El foco va a la ventanita, no a un botón: enfocar uno lo marcaría. */
  const caja = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    caja.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/40 p-3 sm:items-center"
      data-testid="ventanita-de-tratamiento"
    >
      <div
        ref={caja}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tratamiento-titulo"
        className="subir__papel w-full max-w-sm bg-card p-4 text-center outline-none"
      >
        <img
          src={imagen}
          alt={`Tu imagen: ${nombre}`}
          className="mx-auto max-h-36 w-auto max-w-full rounded-lg border border-border bg-background object-contain p-2"
        />
        <h2 id="tratamiento-titulo" className="subir__titulo mt-3 text-lg">
          ¿Cómo usamos esta imagen?
        </h2>
        <div className="mt-4 grid gap-2.5">
          <button
            type="button"
            data-testid="tratamiento-automatico"
            className="touch flex min-h-14 w-full items-center gap-3 rounded-xl border-2 border-border bg-background px-4 text-left text-[15px] font-semibold text-foreground"
            onClick={() => onElegir("automatico")}
          >
            <Sparkles className="size-5 shrink-0 text-primary" />
            <span>
              Que UNITAM la limpie y recorte
              <span className="block text-xs font-normal text-muted-foreground">
                Le quitamos el fondo y la dejamos lista para bordar.
              </span>
            </span>
          </button>
          <button
            type="button"
            data-testid="tratamiento-tal-cual"
            className="touch flex min-h-14 w-full items-center gap-3 rounded-xl border-2 border-border bg-background px-4 text-left text-[15px] font-semibold text-foreground"
            onClick={() => onElegir("tal-cual")}
          >
            <ImageUp className="size-5 shrink-0 text-primary" />
            <span>
              Usarla así, como la subí
              <span className="block text-xs font-normal text-muted-foreground">
                No le cambiamos nada.
              </span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
