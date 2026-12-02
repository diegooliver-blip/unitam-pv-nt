import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { usePedido } from "@/lib/pedido-erp";
import { lineasParaElCliente } from "@/lib/avisos-prenda/registro";
import { descargarArchivo, prepararDescarga } from "@/lib/descargar-archivo";

/* «DESCARGAR PDF DEL PEDIDO» EN 5.2 (Diego, 21-oct). La hoja de 5.1 resumida
 * (`lib/pdf/hoja-resumida.ts`). Antes de firmar baja marcada «Sin firmar ·
 * vista previa»; después, con la firma. Sólo LEE el pedido: no marca el
 * consentimiento ni firma, y el generador entra diferido. */
export function DescargaHojaResumida() {
  const { encabezado, partidas, opciones, totales, firma, evidencia, avisosConfirmados } =
    usePedido();
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function descargar() {
    /* iOS: la pestaña nueva se abre YA, dentro del toque (v50). */
    const ventana = prepararDescarga();
    setTrabajando(true);
    setError(null);
    try {
      const { generarHojaResumida, nombreHojaResumida } = await import("@/lib/pdf/hoja-resumida");
      const bytes = await generarHojaResumida({
        encabezado,
        partidas,
        opciones,
        totales,
        firmaPng: firma,
        huellas:
          firma && evidencia
            ? { posicion: evidencia.hashCortoPosicion, params: evidencia.hashCortoParams }
            : null,
        emitidoEn: new Date(),
        avisos: lineasParaElCliente(avisosConfirmados),
      });
      const f = new File(
        [new Uint8Array(bytes) as BlobPart],
        nombreHojaResumida(encabezado.cliente, firma != null),
        { type: "application/pdf" },
      );
      descargarArchivo(f, f.name, ventana);
    } catch (e) {
      ventana?.close();
      setError(e instanceof Error ? e.message : "No se pudo generar el PDF.");
    } finally {
      setTrabajando(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
      <button
        type="button"
        data-testid="descargar-hoja-resumida"
        onClick={() => void descargar()}
        disabled={trabajando}
        className="tela-boton-hilo"
        data-variante="suave"
      >
        {trabajando ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
        {trabajando ? "Generando…" : "Descargar PDF del pedido"}
      </button>
      <p className="text-[11px] text-muted-foreground" data-testid="hoja-resumida-estado">
        {firma ? "Con la firma del cliente." : "Sin firmar · vista previa"}
      </p>
      {error && (
        <p role="alert" className="text-[11px] text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
