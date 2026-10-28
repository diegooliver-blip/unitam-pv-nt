import { useMemo, useState } from "react";
import { MarcaDemo } from "@/components/MarcaDemo";
import {
  choqueDePosicion,
  cintasParaModelo,
  ELEGIBILIDAD_INFERIDA,
  HEX_DE_COLOR,
  nombreDeCinta,
  precioDeCinta,
  TRAZO_APROXIMADO,
  type CintaDePartida,
} from "@/lib/cintas";
import { formatoMXN as formatoMoneda, type Lista } from "@/lib/precios";

/* LAS CINTAS REFLEJANTES DE LA PRENDA (Diego, 2026-10-28).
 *
 * Se eligen por COLOR y POSICIÓN; cada combinación es un artículo real del ERP
 * (`CR…`, Lista de Precios OFICIAL) y se cobra por pieza de la partida
 * (`PedidoItemCinta.cs:76-79`). Dos cintas no van en la misma posición
 * (`PedidoItem.cs:883-896`): la segunda se rechaza con el mensaje del NT. */

export function CintaEnLaPosicion({
  modelo,
  descripcion,
  lista,
  piezas,
  cintas,
  onCambiar,
}: {
  modelo: string;
  descripcion: string;
  lista: Lista;
  piezas: number;
  cintas: readonly CintaDePartida[];
  onCambiar: (c: CintaDePartida[]) => void;
}) {
  const ofrecidas = useMemo(() => cintasParaModelo(modelo, descripcion), [modelo, descripcion]);
  const colores = useMemo(
    () => [...new Set(ofrecidas.map((c) => c.color ?? ""))].filter(Boolean),
    [ofrecidas],
  );
  const [color, setColor] = useState<string>(colores[0] ?? "");
  const [aviso, setAviso] = useState<string | null>(null);
  const deColor = ofrecidas.filter((c) => (c.color ?? "") === color);

  if (ofrecidas.length === 0)
    return (
      <p className="text-sm text-muted-foreground" data-testid="cinta-no-aplica">
        Esta prenda no lleva cinta reflejante.
      </p>
    );

  const alternar = (sku: string) => {
    if (cintas.some((c) => c.sku === sku)) {
      setAviso(null);
      onCambiar(cintas.filter((c) => c.sku !== sku));
      return;
    }
    const choque = choqueDePosicion(cintas, sku);
    if (choque) {
      setAviso(choque);
      return;
    }
    setAviso(null);
    onCambiar([...cintas, { sku }]);
  };

  return (
    <div data-testid="cinta-en-la-posicion" className="space-y-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Color de la cinta">
        {colores.map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={color === c}
            data-testid={`cinta-color-${c}`}
            onClick={() => setColor(c)}
            className="press estudio-que-va__burbuja"
            style={{ flex: "0 1 auto", minHeight: 48, padding: "0 16px", fontSize: 14 }}
          >
            <span aria-hidden className="inline-flex overflow-hidden rounded-sm border">
              {c.split("/").map((p) => (
                <span key={p} className="block h-4 w-3" style={{ background: HEX_DE_COLOR[p] }} />
              ))}
            </span>
            {c.charAt(0) + c.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      <ul className="grid max-h-[340px] gap-1.5 overflow-y-auto pr-1" aria-label="Posición">
        {deColor.map((c) => {
          const pu = precioDeCinta(c.sku, lista);
          const elegida = cintas.some((x) => x.sku === c.sku);
          return (
            <li key={c.sku}>
              <button
                type="button"
                aria-pressed={elegida}
                data-testid={`cinta-${c.sku}`}
                onClick={() => alternar(c.sku)}
                className="press flex min-h-[48px] w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm aria-pressed:border-primary aria-pressed:bg-primary/10"
              >
                <span>
                  <span className="font-semibold">{nombreDeCinta(c.sku)}</span>
                  <span className="ml-2 font-mono text-xs text-muted-foreground">{c.sku}</span>
                </span>
                <span className="shrink-0 tabular-nums">
                  {pu == null ? "sin precio en esta lista" : `${formatoMoneda(pu)} c/u`}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {aviso && (
        <p
          role="alert"
          className="text-sm font-semibold text-destructive"
          data-testid="cinta-aviso"
        >
          {aviso}
        </p>
      )}

      {cintas.length > 0 && (
        <p className="text-sm" data-testid="cinta-resumen">
          {cintas.length} cinta{cintas.length > 1 ? "s" : ""} × {piezas} pieza
          {piezas === 1 ? "" : "s"} ={" "}
          <b>
            {formatoMoneda(
              cintas.reduce((a, c) => a + (precioDeCinta(c.sku, lista) ?? 0), 0) * piezas,
            )}
          </b>
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        {ELEGIBILIDAD_INFERIDA}.
        <MarcaDemo que="Cintas por prenda (zviCintas)" /> {TRAZO_APROXIMADO}.
        <MarcaDemo que="Trazo de la cinta" />
      </p>
    </div>
  );
}
