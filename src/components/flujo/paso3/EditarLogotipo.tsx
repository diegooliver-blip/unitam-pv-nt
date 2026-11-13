import { useState } from "react";
import { Crop, RefreshCw, Scan, X } from "lucide-react";
import { MarcaTuLogotipo } from "@/components/erp/bordado/portal/recorte/MarcaTuLogotipo";
import type { Caja } from "@/lib/recorte-manual";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";

/* «EDITAR LOGOTIPO» (Diego, 2026-11-13: «con el logo de BURGER KING no lo
 * recortó correctamente y cuando lo vi hasta el final y quise editarlo, me di
 * cuenta que no tengo cómo hacerlo»). Reabre el ajuste sobre la IMAGEN
 * ORIGINAL que subió el cliente (tablet o QR), no sobre el recorte que salió:
 *   · RECORTAR A MANO: el recuadro de `MarcaTuLogotipo`; lo que entra al
 *     recorte automático es SÓLO lo marcado (sí respeta el corte).
 *   · VOLVER A PASAR EL RECORTE AUTOMÁTICO sobre la foto completa.
 *   · USAR LA IMAGEN DEL CLIENTE tal cual, sin recortar ni quitar fondo.
 * No escribe nada por sí mismo: `Logo` corre la foto y, al guardar, el arte
 * nuevo sustituye al viejo en TODAS las posiciones y prendas, y apaga su
 * «generado» (la firma se cae sola por la huella). */

/** Recorta `src` a la caja (px de la original) y devuelve un PNG. */
export async function recortarAlRecuadro(src: string, caja: Caja): Promise<string> {
  const img = new Image();
  img.decoding = "async";
  await new Promise<void>((ok, mal) => {
    img.onload = () => ok();
    img.onerror = () => mal(new Error("No se pudo leer la imagen"));
    img.src = src;
  });
  const x = Math.max(0, Math.round(caja.x));
  const y = Math.max(0, Math.round(caja.y));
  const w = Math.max(1, Math.min(img.naturalWidth - x, Math.round(caja.ancho)));
  const h = Math.max(1, Math.min(img.naturalHeight - y, Math.round(caja.alto)));
  const lienzo = document.createElement("canvas");
  lienzo.width = w;
  lienzo.height = h;
  lienzo.getContext("2d")?.drawImage(img, x, y, w, h, 0, 0, w, h);
  return lienzo.toDataURL("image/png");
}

export function EditarLogotipo({
  original,
  nombre,
  cajaGuardada,
  generadas,
  onRecortar,
  onAutomatico,
  onTalCual,
  onCerrar,
}: {
  /** La foto tal como la subió el cliente. */
  original: string;
  nombre: string;
  cajaGuardada?: Caja | null | undefined;
  /** Lo ya generado con este arte en TODO el pedido (`generadasConElArte`):
   *  guardar les tira el generado a todas, no sólo a la posición abierta. */
  generadas: { prendas: number; posiciones: number };
  onRecortar: (recortada: string, caja: Caja) => void;
  onAutomatico: () => void;
  onTalCual: () => void;
  onCerrar: () => void;
}) {
  const [marcando, setMarcando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /* UN SOLO AVISO de «ya se generó» (revisor, 2026-11-13): la caja propia de
   * la app, no `window.confirm`, y una vez por edición. `guardarArreglo` ya
   * no vuelve a preguntar cuando el guardado viene de aquí. */
  const [pendiente, setPendiente] = useState<(() => void) | null>(null);
  const generado = generadas.posiciones > 0;
  const cuantas = generadas.prendas === 1 ? "1 prenda" : `${generadas.prendas} prendas`;
  const confirmar = (accion: () => void) => {
    if (!generado) accion();
    else setPendiente(() => accion);
  };

  return (
    <section
      className="pop-in mb-3 rounded-2xl border border-border bg-card p-3"
      data-testid="editar-logotipo-panel"
      aria-label="Editar el logotipo"
    >
      <header className="mb-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wide text-primary">
            Editar logotipo · sobre la imagen original
          </p>
          <p className="truncate text-[13px] text-muted-foreground">{nombre}</p>
        </div>
        <button
          type="button"
          onClick={onCerrar}
          data-testid="editar-logotipo-cerrar"
          className="touch press inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border px-3 text-[13px] font-bold"
        >
          <X className="size-4" aria-hidden />
          Cerrar
        </button>
      </header>

      {marcando ? (
        <div data-testid="editar-logotipo-recorte">
          <MarcaTuLogotipo
            src={original}
            nombre={nombre}
            cajaGuardada={cajaGuardada ?? null}
            onProcesar={(caja) =>
              confirmar(() => {
                setError(null);
                void recortarAlRecuadro(original, caja)
                  .then((r) => onRecortar(r, caja))
                  .catch(() => setError("No se pudo recortar la imagen. Intente otra vez."));
              })
            }
          />
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <figure className="grid min-h-48 place-items-center rounded-xl border border-border bg-white p-2">
            <img
              src={original}
              alt={`Imagen original de ${nombre}`}
              className="max-h-72 w-full object-contain"
              data-testid="editar-logotipo-original"
            />
            <figcaption className="text-[11px] text-muted-foreground">
              Así lo subió el cliente
            </figcaption>
          </figure>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              data-testid="editar-logotipo-recortar"
              onClick={() => setMarcando(true)}
              className="tela-boton-hilo"
            >
              <Crop className="size-4" aria-hidden />
              Recortar a mano
            </button>
            <button
              type="button"
              data-testid="editar-logotipo-automatico"
              onClick={() => confirmar(onAutomatico)}
              className="tela-boton-hilo"
              data-variante="suave"
            >
              <RefreshCw className="size-4" aria-hidden />
              Volver a pasar el recorte automático
            </button>
            <button
              type="button"
              data-testid="editar-logotipo-tal-cual"
              onClick={() => confirmar(onTalCual)}
              className="tela-boton-hilo"
              data-variante="suave"
            >
              <Scan className="size-4" aria-hidden />
              Usar la imagen del cliente tal cual
            </button>
            <p className="text-[12px] leading-relaxed text-muted-foreground">
              El logotipo nuevo sustituye al de antes en todas las posiciones y prendas que lo usan.
              {generado && ` Ya está generado en ${cuantas}: habrá que generar y firmar otra vez.`}
            </p>
          </div>
        </div>
      )}
      {pendiente && (
        <ConfirmarAccion
          titulo={`¿Editar el logotipo? Se volverá${generadas.prendas === 1 ? "" : "n"} a generar ${cuantas}.`}
          detalle={`Este logotipo ya está generado en ${cuantas} del pedido (${generadas.posiciones} ${generadas.posiciones === 1 ? "posición" : "posiciones"}). El nuevo sustituye al de antes en todas las posiciones y prendas, y habrá que generar y firmar otra vez.`}
          seguro="No editar"
          destruir="Editar logotipo"
          testId="editar-logotipo-confirmar"
          destruirTestId="editar-logotipo-confirmar-si"
          seguroTestId="editar-logotipo-confirmar-no"
          onCancelar={() => setPendiente(null)}
          onConfirmar={() => {
            const a = pendiente;
            setPendiente(null);
            a();
          }}
        />
      )}
      {error && (
        <p role="alert" className="mt-2 text-[13px] text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
