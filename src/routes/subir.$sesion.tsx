import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Check, ImageUp, Loader2, TriangleAlert } from "lucide-react";
import { estadoDelRelevo, publicarLogo, type EstadoDelAlmacen } from "@/lib/relay-logo";
import { ACCEPT_DE_ARCHIVO } from "@/lib/formato-para-el-erp";

export const Route = createFileRoute("/subir/$sesion")({
  head: () => ({
    meta: [
      { title: "UNITAM · Sube tu logotipo" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: Subir,
});

const MAX_LADO = 1400;

/** Reduce la imagen en el propio celular antes de subirla: una foto de galería
 * moderna pesa varios MB y el tope del servidor es 4. */
async function comprimir(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const escala = Math.min(1, MAX_LADO / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * escala);
  const h = Math.round(bitmap.height * escala);
  const lienzo = document.createElement("canvas");
  lienzo.width = w;
  lienzo.height = h;
  const ctx = lienzo.getContext("2d");
  if (!ctx) throw new Error("No se pudo procesar la imagen");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  // PNG conserva la transparencia del arte; si el archivo original es una foto
  // sin canal alfa, JPG pesa mucho menos.
  const conAlfa = file.type === "image/png" || file.type === "image/webp";
  return lienzo.toDataURL(conAlfa ? "image/png" : "image/jpeg", conAlfa ? undefined : 0.86);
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
 *   2. ¿Hay almacén compartido? Si no, la imagen se sube pero puede no llegar
 *      a la pantalla de mostrador. Se dice, antes y después.
 *   3. ¿Se pudo leer ESTA imagen? Eso —y solo eso— es culpa del archivo.
 */
type Servidor = "preguntando" | "vivo" | "no-responde";

function Subir() {
  const { sesion } = Route.useParams();
  const [estado, setEstado] = useState<"inicio" | "subiendo" | "listo" | "error">("inicio");
  const [error, setError] = useState("");
  const [previa, setPrevia] = useState<string | null>(null);
  const [servidor, setServidor] = useState<Servidor>("preguntando");
  const [almacen, setAlmacen] = useState<EstadoDelAlmacen | null>(null);
  const input = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let vivo = true;
    estadoDelRelevo()
      .then((e) => {
        if (!vivo) return;
        setAlmacen(e);
        setServidor("vivo");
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

  async function manejar(file: File | undefined) {
    if (!file) return;
    setEstado("subiendo");
    setError("");

    /* PRIMERO LA IMAGEN, Y SU ERROR ES SUYO. */
    let dataUrl: string;
    try {
      dataUrl = await comprimir(file);
    } catch {
      setError("No se pudo leer esta imagen. Intenta con otra.");
      setEstado("error");
      return;
    }
    setPrevia(dataUrl);

    /* DESPUÉS EL SERVIDOR, Y SU ERROR ES DEL SERVIDOR. */
    try {
      const r = await publicarLogo({ data: { sesion, dataUrl, nombre: file.name } });
      setAlmacen(r.almacen);
      setServidor("vivo");
      if (!r.ok) {
        setError(r.error ?? "No se pudo subir.");
        setEstado("error");
        return;
      }
      setEstado("listo");
    } catch {
      setServidor("no-responde");
      setError(
        "Tu imagen está bien: es el sistema de la sucursal el que no está recibiendo la " +
          "subida. Enséñale esta pantalla a quien te atiende.",
      );
      setEstado("error");
    }
  }

  /* Lo que hay que advertir antes de que el cliente elija su foto. `null`
   * cuando no hay nada que advertir. */
  const advertencia =
    servidor === "no-responde"
      ? "El sistema de la sucursal no está contestando. No es tu celular ni tu imagen: " +
        "avísale a quien te atiende antes de subir nada."
      : almacen && !almacen.compartido
        ? `Esta subida puede no llegar a la pantalla de la sucursal. ${almacen.motivo ?? ""}`
        : null;

  return (
    <main className="grid min-h-screen place-items-center bg-background px-5 py-10">
      <div className="w-full max-w-sm text-center">
        <img
          src="/logo-unitam.png"
          alt="UNITAM"
          width={140}
          height={45}
          className="mx-auto h-10 w-auto"
        />

        {estado === "listo" ? (
          <>
            <span className="animate-pop mx-auto mt-8 grid size-16 place-items-center rounded-full bg-success/15">
              <Check className="size-8 text-success" strokeWidth={3} />
            </span>
            <h1 className="mt-4 font-display text-2xl font-semibold text-foreground">
              {/* «Llegó» sólo cuando el almacén es el que consulta la tablet;
               * sin almacén compartido se envió, pero no se puede afirmar. */}
              {almacen && !almacen.compartido
                ? "Listo, lo enviamos a la tablet"
                : "Listo, tu logo ya llegó a la tablet"}
            </h1>
            {/* EN EL CELULAR NO HAY MÁS QUE HACER: el recorte, el fondo, el
             * vector y la vista bordada los hace la tablet sola, a la vista
             * del cliente. Aquí sólo se confirma la entrega. */}
            <p className="mt-2 text-sm text-muted-foreground">
              Mira la pantalla de la sucursal: ahí se prepara solo para bordar. Puedes cerrar esta
              página; si quieres cambiarlo, sube otra imagen.
            </p>
            {/* SUBIDA CORRECTA NO ES LO MISMO QUE ARTE ENTREGADO. Cuando el
             * servidor no tiene almacén compartido, esto se guardó en la
             * memoria de una instancia que la tablet quizá ni consulta: decir
             * «listo» y callarse es lo que hace que el cliente se vaya
             * creyendo que ya quedó. */}
            {almacen && !almacen.compartido && (
              <p
                className="mt-4 flex items-start gap-2 rounded-xl border border-warning bg-warning/10 px-3 py-2.5 text-left text-xs leading-relaxed font-semibold text-warning-foreground"
                data-testid="relevo-no-compartido"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                <span>
                  Si en unos segundos no aparece en la pantalla de la sucursal, avísale a quien te
                  atiende. {almacen.motivo}
                </span>
              </p>
            )}
            {previa && (
              <img
                src={previa}
                alt="Tu logotipo"
                className="mx-auto mt-5 max-h-52 rounded-xl border border-border bg-card object-contain p-3"
              />
            )}
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="touch mt-5 w-full rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
            >
              Subir otra imagen
            </button>
          </>
        ) : (
          <>
            <h1 className="mt-8 font-display text-2xl leading-tight font-semibold text-foreground">
              Sube tu logotipo
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Elige la imagen de tu galería. Aparecerá al instante en la pantalla de la sucursal.
            </p>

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

            <button
              type="button"
              onClick={() => input.current?.click()}
              disabled={estado === "subiendo"}
              className="touch mt-7 flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-primary/50 bg-brand-50 px-6 py-10 font-bold text-primary disabled:opacity-60"
            >
              {estado === "subiendo" ? (
                <>
                  <Loader2 className="size-8 animate-spin" />
                  Subiendo…
                </>
              ) : (
                <>
                  <ImageUp className="size-8" strokeWidth={1.8} />
                  Elegir de mi galería
                </>
              )}
            </button>

            {estado === "error" && (
              <p className="mt-4 flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/8 px-3 py-2.5 text-left text-xs font-semibold text-destructive">
                <TriangleAlert className="mt-0.5 size-4 shrink-0" />
                {error}
              </p>
            )}

            <p className="mt-5 text-[11px] leading-snug text-muted-foreground">
              PNG, JPG o WEBP, hasta 4 MB. El enlace vence en 10 minutos y solo funciona en esta
              sucursal.
            </p>
          </>
        )}

        <input
          ref={input}
          type="file"
          accept={ACCEPT_DE_ARCHIVO}
          hidden
          onChange={(e) => manejar(e.target.files?.[0])}
        />
      </div>
    </main>
  );
}
