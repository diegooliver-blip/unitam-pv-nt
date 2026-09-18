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
      <h2 className="font-marca text-xl font-semibold text-foreground">Lo que quedó</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Una lectura, no un formulario: aquí no se cambia nada.
      </p>
      <table className="mt-3 w-full text-sm">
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
          <h3 className="mt-4 font-marca text-sm font-semibold text-foreground">
            Qué hilo cubre qué
          </h3>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Un hilo puede cubrir varias áreas del logotipo.
          </p>
          <ul className="mt-2 grid gap-1.5" data-testid="hilo-por-area">
            {[...porHilo.entries()].map(([clave, h]) => (
              <li
                key={clave}
                className="flex items-center gap-2.5 rounded-xl border border-border bg-background px-2.5 py-2"
              >
                {h.rgb ? (
                  <span
                    className="size-6 shrink-0 rounded-md border border-border"
                    style={{ background: h.rgb }}
                    aria-hidden
                  />
                ) : (
                  <span
                    className="size-6 shrink-0 rounded-md border border-dashed border-border"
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
        className="w-44 py-1.5 pr-3 text-left align-top text-xs font-normal text-muted-foreground"
      >
        {etiqueta}
      </th>
      <td className="py-1.5 align-top">
        <span className={`font-medium ${malo ? "text-destructive" : "text-foreground"}`}>
          {valor}
        </span>
        {detalle && <span className="ml-1.5 text-[11px] text-muted-foreground">{detalle}</span>}
      </td>
    </tr>
  );
}
