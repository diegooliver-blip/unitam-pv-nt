import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Download, FileText, Loader2, QrCode, Share2, TriangleAlert } from "lucide-react";
import type { PedidoPDF } from "@/lib/pedido-pdf";
import { MAX_BYTES_DEL_PDF } from "@/lib/pedido-pdf";
import { descargarArchivo, prepararDescarga } from "@/lib/descargar-archivo";
import { SIN_PUBLICAR, type EntradaDelPdf, type RenderDePrenda } from "@/lib/pdf/entrada";
import {
  nombreDelArchivo,
  OPCIONES_DE_DOCUMENTO,
  puedeDescargar,
  tiposDe,
  type EleccionDeDocumento,
  type TipoDeDocumento,
} from "@/lib/pdf/tipo-de-documento";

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
 * QUÉ DOCUMENTO (punto 1 de docs/MEJORAS-2026-10-14.md). Arriba se elige
 * «Cotización para el cliente» (preseleccionada), «Orden de producción
 * (interna)», sin precios, o «Ambos»; abajo, la miniatura de la 1.ª página
 * (pdf.js, ya dependencia del proyecto; tocarla la amplía) y «Descargar PDF».
 * Del comprobante a la descarga: uno o dos toques. El archivo se llama
 * `UNITAM_{folio}_{tipo}.pdf` (`tipo-de-documento.ts`) y sin folio no se baja.
 *
 * LA PRENDA CON SUS LOGOTIPOS la compone el navegador una sola vez
 * (`render-prenda.ts`, la misma cuenta que `BordadoCompuesto`) y va a los dos
 * documentos.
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

  const [eleccion, setEleccion] = useState<EleccionDeDocumento>("cotizacion");
  const [mini, setMini] = useState<{ tipo: TipoDeDocumento; url: string; paginas: number } | null>(
    null,
  );
  const [ampliada, setAmpliada] = useState(false);
  const archivos = useRef<Partial<Record<TipoDeDocumento, File>>>({});
  const renders = useRef<Promise<RenderDePrenda[]> | null>(null);
  const hayFolio = puedeDescargar(entrada.folio);

  /* POR FOLIO, NO POR IDENTIDAD DE `entrada`: quien la arma la recalcula en
   * cada cambio del pedido (también el que provoca `onGenerado`), y regenerar
   * por identidad sería un ciclo. Se genera con la última entrada (`actual`);
   * otro folio = otro pedido, y lo generado ya no sirve. */
  const actual = useRef(entrada);
  actual.current = entrada;
  useEffect(() => {
    archivos.current = {};
    renders.current = null;
    setMini(null);
    setResultado(null);
  }, [entrada.folio]);

  function prendasCompuestas(): Promise<RenderDePrenda[]> {
    renders.current ??= import("@/lib/pdf/render-prenda")
      .then(({ rasterizarPrendas }) => rasterizarPrendas(actual.current.partidas))
      .catch(() => []);
    return renders.current;
  }

  async function generarTipo(tipo: TipoDeDocumento): Promise<File | null> {
    const ya = archivos.current[tipo];
    if (ya) return ya;
    const nombre = nombreDelArchivo(entrada.folio, tipo);
    if (!nombre) {
      setError("Sin folio no se descarga: el archivo no tendría con qué buscarse.");
      return null;
    }
    setTrabajando(true);
    setError(null);
    try {
      const conRender = { ...actual.current, rendersDePrenda: await prendasCompuestas() };
      let bytes: Uint8Array;
      if (tipo === "cotizacion") {
        /* Diferido a propósito: el generador no entra en el arranque de la app. */
        const { generarPdfDelPedido } = await import("@/lib/pdf/generar");
        const r = await generarPdfDelPedido(conRender);
        bytes = r.bytes;
        setResultado(r.pdf);
        onGenerado?.(r.pdf, r.bytes);
      } else {
        const { generarOrdenDeProduccion } = await import("@/lib/pdf/orden-de-produccion");
        bytes = (await generarOrdenDeProduccion(conRender)).bytes;
      }
      const f = new File([new Uint8Array(bytes) as BlobPart], nombre, {
        type: "application/pdf",
      });
      archivos.current[tipo] = f;
      return f;
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo generar el documento.");
      return null;
    } finally {
      setTrabajando(false);
    }
  }

  /* LA MINIATURA de la 1.ª página del primer documento de la elección. */
  useEffect(() => {
    if (!hayFolio) return;
    const tipo = tiposDe(eleccion)[0]!;
    let vivo = true;
    void (async () => {
      const f = await generarTipo(tipo);
      if (!f || !vivo) return;
      try {
        const m = await miniaturaDe(f);
        if (vivo) setMini({ tipo, ...m });
      } catch {
        /* Sin miniatura se sigue pudiendo descargar. */
      }
    })();
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eleccion, hayFolio, entrada.folio]);

  async function descargar() {
    /* iOS: las pestañas nuevas se abren YA, dentro del toque (v50). */
    const ventanas = tiposDe(eleccion).map(() => prepararDescarga());
    for (const [i, tipo] of tiposDe(eleccion).entries()) {
      const f = await generarTipo(tipo);
      if (!f) {
        for (const w of ventanas) w?.close();
        return;
      }
      /* Con «Ambos», un respiro entre los dos: algunos navegadores tiran el
       * segundo click si llega en el mismo instante. */
      if (i > 0) await new Promise((r) => setTimeout(r, 600));
      descargarArchivo(f, f.name, ventanas[i]);
    }
  }

  async function compartir() {
    const fs: File[] = [];
    for (const tipo of tiposDe(eleccion)) {
      const f = await generarTipo(tipo);
      if (!f) return;
      fs.push(f);
    }
    if (typeof navigator !== "undefined" && navigator.canShare?.({ files: fs })) {
      try {
        await navigator.share({ files: fs, title: `Pedido ${entrada.folio}` });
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
        Los documentos del pedido
      </h3>
      <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
        {/* Para mostrador, no para sistemas (auditoría B11): los nombres de los
         * adjuntos (logo.svg, pedido.json) siguen dentro del PDF y en el
         * resumen de abajo; aquí se dice para qué le sirven al cliente. */}
        Lleva el pedido completo, cómo quedó su logotipo y la firma. Adentro van también, como
        archivos aparte, el dibujo de su logotipo (cuando ya está trazado) y los datos del pedido.
      </p>

      <div
        role="radiogroup"
        aria-label="Qué documento"
        className="mt-3 grid gap-2 sm:grid-cols-3"
        data-testid="selector-documento"
      >
        {OPCIONES_DE_DOCUMENTO.map((o) => (
          <button
            key={o.valor}
            type="button"
            role="radio"
            aria-checked={eleccion === o.valor}
            data-testid={`documento-${o.valor}`}
            onClick={() => setEleccion(o.valor)}
            className={`touch press rounded-xl border px-3 py-2 text-left ${
              eleccion === o.valor
                ? "border-primary bg-primary/10 ring-2 ring-primary/40"
                : "border-border bg-background"
            }`}
          >
            <span className="block text-sm font-bold text-foreground">{o.rotulo}</span>
            <span className="block text-[11px] leading-snug text-muted-foreground">
              {o.detalle}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-3 flex items-start gap-3">
        <button
          type="button"
          onClick={() => mini && setAmpliada((v) => !v)}
          aria-label={ampliada ? "Reducir la miniatura" : "Ampliar la miniatura"}
          data-testid="miniatura-pdf"
          className={`shrink-0 overflow-hidden rounded-md border border-border bg-white ${
            ampliada ? "w-full" : "w-28"
          }`}
          style={{ aspectRatio: "612 / 792" }}
        >
          {mini ? (
            <img src={mini.url} alt="Primera página del documento" className="size-full" />
          ) : (
            <span className="grid size-full place-items-center">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            </span>
          )}
        </button>
        {!ampliada && (
          <div className="min-w-0 text-[11px] leading-snug text-muted-foreground">
            <p className="font-bold text-foreground">
              {OPCIONES_DE_DOCUMENTO.find((o) => o.valor === eleccion)?.rotulo}
            </p>
            {tiposDe(eleccion).map((t) => (
              <p key={t} className="font-mono break-all">
                {nombreDelArchivo(entrada.folio, t) ?? "sin folio"}
              </p>
            ))}
            {mini && <p>{mini.paginas} página(s) · carta · toca la miniatura para ampliarla</p>}
          </div>
        )}
      </div>

      {!hayFolio && (
        <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-snug text-destructive">
          <TriangleAlert className="mt-px size-3.5 shrink-0" />
          Sin folio no se descarga: el archivo no tendría con qué buscarse.
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={descargar}
          disabled={trabajando || !hayFolio}
          data-testid="descargar-pdf"
          className="tela-boton-hilo flex-1"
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
          disabled={trabajando || !hayFolio}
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
              ["Marcas «por confirmar» o «pendiente» impresas", String(resultado.marcasDemo)],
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

/** La 1.ª página en PNG, con pdf.js (ya dependencia: `entrada-de-imagen.ts`). */
async function miniaturaDe(f: File): Promise<{ url: string; paginas: number }> {
  const [pdfjs, { default: urlDelWorker }] = await Promise.all([
    import("pdfjs-dist"),
    import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = urlDelWorker;
  const tarea = pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) });
  const doc = await tarea.promise;
  try {
    const pagina = await doc.getPage(1);
    const vista = pagina.getViewport({ scale: 1.3 });
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(vista.width);
    lienzo.height = Math.round(vista.height);
    const ctx = lienzo.getContext("2d");
    if (!ctx) throw new Error("sin lienzo");
    await pagina.render({ canvas: lienzo, canvasContext: ctx, viewport: vista }).promise;
    return { url: lienzo.toDataURL("image/png"), paginas: doc.numPages };
  } finally {
    void tarea.destroy();
  }
}

function horasQueFaltan(caducaEn: string | undefined): string {
  if (!caducaEn) return "—";
  const falta = Date.parse(caducaEn) - Date.now();
  if (!Number.isFinite(falta) || falta <= 0) return "0 h";
  return `${Math.round(falta / 3_600_000)} h`;
}
