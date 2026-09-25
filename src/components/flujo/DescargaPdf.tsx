import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Download, FileText, Loader2, QrCode, Share2, TriangleAlert } from "lucide-react";
import type { PedidoPDF } from "@/lib/pedido-pdf";
import { MAX_BYTES_DEL_PDF } from "@/lib/pedido-pdf";
import { SIN_PUBLICAR, type EntradaDelPdf } from "@/lib/pdf/entrada";

/* El botón por el que el cliente se lleva el documento.
 *
 * DÓNDE VIVE. En la pantalla de confirmación del folio, junto a «Imprimir».
 * Imprimir saca la hoja de la sucursal; esto entrega el archivo del cliente.
 * No son lo mismo y por eso son dos botones.
 *
 * POR QUÉ SE GENERA EN LA TABLET Y NO EN EL SERVIDOR. Porque meter un
 * navegador sin cabeza dentro del servidor de la aplicación está prohibido por
 * contrato —memoria, arranque en frío y builds frágiles— y porque `pdf-lib` es
 * JavaScript puro que corre igual en el Safari del iPad. El módulo entra por
 * `import()` diferido: quien nunca toque el botón no se descarga el generador.
 *
 * TRES SALIDAS, Y LAS TRES SON REALES EN MOSTRADOR:
 *  · Descargar, que es lo que hace la colaboradora para adjuntarlo a un correo.
 *  · Compartir, que en el iPad abre la hoja del sistema y manda el archivo por
 *    WhatsApp sin pasar por ningún servidor nuestro. Por eso importa el tope de
 *    peso de `MAX_BYTES_DEL_PDF`.
 *  · El QR, para que el cliente se lo lleve a su celular. **Solo aparece cuando
 *    de verdad hay un enlace publicado.** Un QR que apunta a ninguna parte se
 *    ve igual de bien que uno que funciona, y eso es peor que no tenerlo.
 */

export function DescargaPdf({
  entrada,
  onGenerado,
}: {
  entrada: EntradaDelPdf;
  /** Para que quien orquesta guarde el `sha256Pdf` junto al pedido: el
   *  documento no puede contener su propia huella, así que vive fuera. */
  onGenerado?: (pdf: PedidoPDF, bytes: Uint8Array) => void;
}) {
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<PedidoPDF | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const archivo = useRef<File | null>(null);

  const urlPublicada =
    entrada.publicacion && entrada.publicacion.urlFirmada !== SIN_PUBLICAR
      ? entrada.publicacion.urlFirmada
      : null;

  useEffect(() => {
    if (!urlPublicada) {
      setQr(null);
      return;
    }
    let vivo = true;
    QRCode.toDataURL(urlPublicada, {
      width: 420,
      margin: 0,
      errorCorrectionLevel: "M",
      color: { dark: "#081d3e", light: "#ffffff" },
    })
      .then((d) => vivo && setQr(d))
      .catch(() => vivo && setQr(null));
    return () => {
      vivo = false;
    };
  }, [urlPublicada]);

  const nombre = `pedido-${entrada.folio}.pdf`;

  async function generar(): Promise<File | null> {
    setTrabajando(true);
    setError(null);
    try {
      /* Diferido a propósito: el generador no entra en el arranque de la app. */
      const { generarPdfDelPedido } = await import("@/lib/pdf/generar");
      const { bytes, pdf } = await generarPdfDelPedido(entrada);
      const copia = new Uint8Array(bytes);
      const f = new File([copia as BlobPart], nombre, { type: "application/pdf" });
      archivo.current = f;
      setResultado(pdf);
      onGenerado?.(pdf, bytes);
      return f;
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo generar el documento.");
      return null;
    } finally {
      setTrabajando(false);
    }
  }

  async function descargar() {
    const f = archivo.current ?? (await generar());
    if (!f) return;
    const url = URL.createObjectURL(f);
    const a = document.createElement("a");
    a.href = url;
    a.download = nombre;
    a.click();
    /* El navegador necesita el objeto vivo el instante del click. */
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  async function compartir() {
    const f = archivo.current ?? (await generar());
    if (!f) return;
    if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [f] })) {
      try {
        await navigator.share({ files: [f], title: `Pedido ${entrada.folio}` });
        return;
      } catch {
        /* El usuario canceló la hoja de compartir. No es un error. */
        return;
      }
    }
    setError("Este navegador no puede compartir archivos. Descárgalo y adjúntalo a mano.");
  }

  const pesado = resultado != null && resultado.bytes > MAX_BYTES_DEL_PDF;

  return (
    <section
      className="entra-escena mt-5 rounded-xl border border-border bg-card p-4 text-left"
      style={{ ["--i" as string]: "2" }}
    >
      <h3 className="flex items-center gap-2 font-display text-base font-semibold text-foreground">
        <FileText className="size-4" />
        El documento del cliente
      </h3>
      <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
        {/* Para mostrador, no para sistemas (auditoría B11): los nombres de los
         * adjuntos (logo.svg, pedido.json) siguen dentro del PDF y en el
         * resumen de abajo; aquí se dice para qué le sirven al cliente. */}
        Lleva el pedido completo, cómo quedó su logotipo y la firma. Adentro van también, como
        archivos aparte, el dibujo de su logotipo (cuando ya está trazado) y los datos del pedido.
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={descargar}
          disabled={trabajando}
          data-testid="descargar-pdf"
          className="touch press cta-primario inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-primary-foreground disabled:opacity-60"
        >
          {trabajando ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Download className="size-4" />
          )}
          {trabajando ? "Generando…" : "Descargar PDF"}
        </button>
        <button
          type="button"
          onClick={compartir}
          disabled={trabajando}
          data-testid="compartir-pdf"
          className="touch press inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-background px-4 text-sm font-bold text-foreground disabled:opacity-60"
        >
          <Share2 className="size-4" />
          Compartir
        </button>
      </div>

      {error && (
        <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-snug text-destructive">
          <TriangleAlert className="mt-px size-3.5 shrink-0" />
          {error}
        </p>
      )}

      {resultado && (
        <dl
          data-testid="pdf-generado"
          className="mt-3 space-y-1 border-t border-border pt-3 text-[11px]"
        >
          {(
            [
              ["Peso", `${(resultado.bytes / 1024).toFixed(0)} KB`],
              ["Generado en", `${resultado.msGeneracion} ms`],
              ["Adjuntos", resultado.adjuntos.map((a) => a.nombre).join(" · ")],
              ["Marcas DEMO o PENDIENTE impresas", String(resultado.marcasDemo)],
              ["Conformidad", resultado.estandar],
              ["SHA-256 del archivo", resultado.sha256Pdf],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3">
              <dt className="shrink-0 text-muted-foreground">{k}</dt>
              <dd className="truncate font-mono font-semibold text-foreground">{v}</dd>
            </div>
          ))}
        </dl>
      )}

      {pesado && (
        <p className="mt-2 text-[11px] leading-snug text-warning-foreground">
          El archivo pasó de {(MAX_BYTES_DEL_PDF / 1024 / 1024).toFixed(0)} MB. Por WhatsApp puede
          rebotar: mándalo por correo.
        </p>
      )}

      {/* El QR solo cuando hay a dónde apuntar. Ver el encabezado. */}
      <div className="mt-3 border-t border-border pt-3">
        {qr && urlPublicada ? (
          <div className="flex items-center gap-3">
            <img src={qr} alt="Código QR para descargar el pedido" className="size-24 rounded-md" />
            <div>
              <p className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                <QrCode className="size-3.5" />
                Que lo escanee con su celular
              </p>
              <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
                El enlace caduca en {horasQueFaltan(entrada.publicacion?.caducaEn)}. Se renueva
                desde mostrador.
              </p>
            </div>
          </div>
        ) : (
          <p className="flex items-start gap-1.5 text-[11px] leading-snug text-warning-foreground">
            <TriangleAlert className="mt-px size-3.5 shrink-0" />
            Sin QR: todavía no hay dónde publicar el archivo con un enlace que caduque. Compártelo
            desde la tablet.
          </p>
        )}
      </div>
    </section>
  );
}

function horasQueFaltan(caducaEn: string | undefined): string {
  if (!caducaEn) return "—";
  const falta = Date.parse(caducaEn) - Date.now();
  if (!Number.isFinite(falta) || falta <= 0) return "0 h";
  return `${Math.round(falta / 3_600_000)} h`;
}
