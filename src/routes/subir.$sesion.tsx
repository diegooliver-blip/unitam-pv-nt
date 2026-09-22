import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { Check, ImageUp, Loader2, TriangleAlert } from "lucide-react";
import { publicarLogo } from "@/lib/relay-logo";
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

function Subir() {
  const { sesion } = Route.useParams();
  const [estado, setEstado] = useState<"inicio" | "subiendo" | "listo" | "error">("inicio");
  const [error, setError] = useState("");
  const [previa, setPrevia] = useState<string | null>(null);
  const input = useRef<HTMLInputElement | null>(null);

  async function manejar(file: File | undefined) {
    if (!file) return;
    setEstado("subiendo");
    setError("");
    try {
      const dataUrl = await comprimir(file);
      setPrevia(dataUrl);
      const r = await publicarLogo({ data: { sesion, dataUrl, nombre: file.name } });
      if (!r.ok) {
        setError(r.error ?? "No se pudo subir.");
        setEstado("error");
        return;
      }
      setEstado("listo");
    } catch {
      setError("No se pudo leer la imagen. Intenta con otra.");
      setEstado("error");
    }
  }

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
              Listo, ya se ve en la pantalla
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Puedes cerrar esta página. Si quieres cambiarlo, sube otra imagen.
            </p>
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
