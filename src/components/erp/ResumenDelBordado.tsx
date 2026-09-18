import { Check, TriangleAlert } from "lucide-react";
import { describirMaximo, type AjusteDeLogotipo } from "@/lib/ajuste-logo";
import { areasHuerfanas, type MapaDeHilos as Mapa } from "@/lib/hilos-mapa";
import { formatoMXN } from "@/lib/datos-reales";

/* Todo lo que quedó elegido, en un solo lugar y en una sola pantalla.
 *
 * POR QUÉ HACE FALTA. Hasta aquí cada decisión vivía en su propio panel: la
 * posición en uno, el aro en otro, los hilos en otro. Nadie podía contestar de
 * un vistazo "¿qué le quedó a este logotipo?" sin recorrer los tres, y esa es
 * exactamente la pregunta que hace la clienta en el mostrador.
 *
 * Es una lectura, no un formulario: aquí no se cambia nada. Lo que sale mal
 * sale en rojo, con lo que falta dicho por su nombre.
 */

type Props = {
  ajuste: AjusteDeLogotipo | null;
  mapa: Mapa | null;
  tecnica: string;
};

export function ResumenDelBordado({ ajuste, mapa, tecnica }: Props) {
  const huerfanas = mapa ? areasHuerfanas(mapa) : [];
  const areas = mapa?.areas ?? [];
  /* Un hilo puede cubrir varias áreas: eso es lo que diseño necesita saber. */
  const porHilo = new Map<
    string,
    { nombre: string; rgb: string | null; areas: string[]; manual: boolean }
  >();
  for (const a of areas) {
    if (a.hiloClave == null) continue;
    const y = porHilo.get(a.hiloClave) ?? {
      nombre: a.hiloNombre ?? a.hiloClave,
      rgb: a.hiloRgb,
      areas: [],
      manual: false,
    };
    y.areas.push(a.id.replace("area-", "Área "));
    if (a.origen === "manual") y.manual = true;
    porHilo.set(a.hiloClave, y);
  }

  return (
    <section data-testid="resumen-del-bordado">
      {/* TÍTULO DE MARCA. Esta pestaña no tenía ningún título propio: se
       * entraba y se caía directo en una tabla, sin decir en qué zona de la
       * pantalla se estaba parado. */}
      <h2 className="font-marca text-2xl leading-tight font-semibold text-foreground">
        Lo que quedó
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Una lectura, no un formulario: aquí no se cambia nada.
      </p>
      {/* LA TABLA SE QUEDA SIENDO UNA TABLA. Son pares etiqueta-valor de
       * verdad, y un lector de pantalla los anuncia emparejados —«Medida
       * final, 8.5 × 5.2 cm»— que es justo lo que se quiere oír aquí.
       * Cambiarla por una rejilla de divs se vería igual y diría menos. */}
      <table className="mt-4 w-full text-sm">
        <tbody>
          <Renglon etiqueta="Técnica" valor={tecnica} />
          <Renglon
            etiqueta="Dónde va"
            valor={ajuste ? `${ajuste.posicion.descripcion}` : "—"}
            detalle={ajuste ? `${ajuste.posicion.clave} · talla ${ajuste.talla}` : undefined}
          />
          <Renglon
            etiqueta="Medida final"
            valor={
              ajuste
                ? `${ajuste.final.anchoCm.toFixed(1)} × ${ajuste.final.altoCm.toFixed(1)} cm`
                : "—"
            }
            detalle={
              ajuste
                ? ajuste.cabiaSinAjustar
                  ? "cabía tal cual"
                  : `reducido al ${Math.round(ajuste.factorDeEscala * 100)} % para caber`
                : undefined
            }
          />
          <Renglon
            etiqueta="Máximo de la posición"
            valor={ajuste ? describirMaximo(ajuste.maximo) : "—"}
          />
          <Renglon
            etiqueta="Bastidor"
            valor={ajuste?.aroCm != null ? `${ajuste.aroCm} cm` : "sin aro (centímetros libres)"}
          />
          <Renglon
            etiqueta="Tamaño y clave"
            valor={ajuste?.tamano.nombre ?? "—"}
            detalle={ajuste?.tamano.clave ?? undefined}
          />
          <Renglon
            etiqueta="Precio del bordado"
            valor={ajuste?.tamano.precio != null ? formatoMXN(ajuste.tamano.precio) : "—"}
            detalle="lo decide la posición, no el logotipo"
          />
          <Renglon
            etiqueta="Hilos"
            valor={`${porHilo.size} ${porHilo.size === 1 ? "hilo" : "hilos"} en ${areas.length} ${areas.length === 1 ? "área" : "áreas"}`}
            detalle={huerfanas.length > 0 ? `${huerfanas.length} sin asignar` : undefined}
            malo={huerfanas.length > 0}
          />
        </tbody>
      </table>

      {porHilo.size > 0 && (
        <>
          {/* TÍTULO DE APARTADO, EN FONT-MARCA. Antes era una etiqueta chica
           * en mayúsculas: correcta como separador, pero perdida al lado de
           * la tabla de arriba, ya con más peso visual. */}
          <h3 className="mt-7 font-marca text-base leading-tight font-semibold text-foreground">
            Qué hilo cubre qué
          </h3>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Un hilo puede cubrir varias áreas del logotipo.
          </p>
          {/* LAS MUESTRAS DE COLOR CRECEN. Eran cuadritos de 24 px al lado de
           * dos renglones de texto: el color —que es de lo que trata esta
           * lista— pesaba menos que su propio nombre. A 36 px el carrete se
           * reconoce sin leer, que es como se revisa un mapa de hilos.
           *
           * El hilo sin valor de color no se rellena con un gris cualquiera:
           * se deja en contorno punteado, que dice «no lo tenemos» en vez de
           * enseñar un color que nadie eligió. */}
          <ul className="mt-2.5 grid gap-1.5" data-testid="hilo-por-area">
            {[...porHilo.entries()].map(([clave, h]) => (
              <li
                key={clave}
                className="flex items-center gap-3 rounded-xl border border-border bg-background px-3 py-2.5"
              >
                {h.rgb ? (
                  <span
                    className="size-9 shrink-0 rounded-lg border border-border shadow-[inset_0_1px_0_rgb(255_255_255/0.28)]"
                    style={{ background: h.rgb }}
                    aria-hidden
                  />
                ) : (
                  <span
                    className="size-9 shrink-0 rounded-lg border border-dashed border-border"
                    aria-hidden
                  />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-foreground">
                    {h.nombre}{" "}
                    <span className="font-mono text-xs text-muted-foreground">{clave}</span>
                  </span>
                  <span className="block text-[11px] text-muted-foreground">
                    {h.areas.join(", ")} ·{" "}
                    {h.manual ? "elegido a mano" : "propuesto por el sistema"}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      {ajuste && ajuste.pendientes.length > 0 && (
        <ul
          className="mt-4 grid gap-1 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200"
          data-testid="resumen-pendientes"
        >
          {ajuste.pendientes.map((p) => (
            <li key={p} className="flex gap-1.5">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>{p}</span>
            </li>
          ))}
        </ul>
      )}

      {mapa?.confirmado && huerfanas.length === 0 && (
        <p
          className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
          data-testid="resumen-confirmado"
        >
          <Check className="size-3.5" aria-hidden />
          Los hilos ya los confirmó una persona.
        </p>
      )}
    </section>
  );
}

function Renglon({
  etiqueta,
  valor,
  detalle,
  malo = false,
}: {
  etiqueta: string;
  valor: string;
  detalle?: string | undefined;
  malo?: boolean;
}) {
  return (
    <tr className="border-b border-border/60 last:border-0">
      <th
        scope="row"
        className="w-40 py-2.5 pr-4 text-left align-baseline text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase sm:w-48"
      >
        {etiqueta}
      </th>
      <td className="py-2.5 align-baseline">
        {/* El valor y su detalle en RENGLONES distintos y no en la misma
         * línea: pegados, el detalle —«reducido al 84 % para caber»— se leía
         * como parte del dato y alargaba la fila hasta partirla en dos de todas
         * formas, pero partida por donde cayera. */}
        <span
          className={`block font-display text-[15px] leading-tight font-semibold ${
            malo ? "text-destructive" : "text-foreground"
          }`}
        >
          {valor}
        </span>
        {detalle && (
          <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
            {detalle}
          </span>
        )}
      </td>
    </tr>
  );
}
