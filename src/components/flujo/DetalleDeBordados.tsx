import { Check, CircleDashed } from "lucide-react";
import { usePedido } from "@/lib/pedido-erp";
import { bordadosDeRenglon } from "@/lib/calculo";
import { POSICIONES_PREVIA, enMostrador, precioBordado } from "@/lib/bordado";
import { formatoMXN } from "@/lib/datos-reales";
import { listaValida } from "@/lib/precios";
import { nombreDeLogo } from "@/lib/logos-norte-url";

/* Todos los bordados del pedido, en un solo lugar.
 *
 * DE DÓNDE VIENE. Esto vivía dentro del paso 3 como "Cómo va quedando",
 * apretado entre los controles y mostrando solo la partida que se estaba
 * editando. Quedaba fuera de la vista justo cuando se necesita —al comparar dos
 * tallas, al revisar antes de cerrar— y competía por el ancho con el trabajo.
 *
 * Aquí vive al lado de RENO, que es la columna donde se mira sin tocar: es una
 * LECTURA del pedido completo, partida por partida y talla por talla, con lo
 * que cuesta cada bordado. No se edita nada desde aquí a propósito; editar
 * estando en otra partida es como se mueve el bordado equivocado.
 */

export function DetalleDeBordados() {
  const { partidas, encabezado } = usePedido();
  const lista = listaValida(encabezado.lista);

  const conBordado = partidas.filter((p) =>
    p.renglones.some((r) => r.cantidad > 0 && bordadosDeRenglon(r).length > 0),
  );

  if (conBordado.length === 0) {
    return (
      <section
        className="surface mt-4 rounded-2xl border border-border p-4"
        data-testid="detalle-bordados"
      >
        <h3 className="text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
          Bordados del pedido
        </h3>
        <p className="mt-1.5 text-xs text-muted-foreground">
          Todavía no hay ningún bordado. En cuanto pongas el primero, aquí se listan todos.
        </p>
      </section>
    );
  }

  const total = conBordado.reduce(
    (a, p) =>
      a +
      p.renglones.reduce(
        (b, r) =>
          b +
          bordadosDeRenglon(r).reduce(
            (c, e) => c + precioBordado(e.tipo, e.tamano, lista) * r.cantidad,
            0,
          ),
        0,
      ),
    0,
  );

  return (
    <section
      className="surface mt-4 rounded-2xl border border-border p-4"
      data-testid="detalle-bordados"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
          Bordados del pedido
        </h3>
        <span className="font-display text-sm font-semibold tabular-nums text-foreground">
          {formatoMXN(total)}
        </span>
      </div>

      <div className="mt-2 space-y-3">
        {conBordado.map((p) => (
          <div key={p.id}>
            <p className="truncate text-xs font-bold text-foreground">{p.descripcion}</p>
            <p className="truncate text-[11px] text-muted-foreground">
              {p.color || "—"} · {p.material || "—"}
            </p>

            <ul className="mt-1.5 space-y-2">
              {p.renglones
                .filter((r) => r.cantidad > 0 && bordadosDeRenglon(r).length > 0)
                .map((r) => {
                  const bs = bordadosDeRenglon(r);
                  const importe = bs.reduce(
                    (a, e) => a + precioBordado(e.tipo, e.tamano, lista) * r.cantidad,
                    0,
                  );
                  return (
                    <li key={r.sku} className="rounded-xl border border-border bg-background p-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[11px] font-bold text-foreground">
                          {r.cantidad} × talla {r.talla}
                        </span>
                        <span className="text-[11px] font-bold tabular-nums text-foreground">
                          {formatoMXN(importe)}
                        </span>
                      </div>

                      <ul className="mt-1 space-y-1">
                        {POSICIONES_PREVIA.filter((pos) => r.elecciones[pos.clave]).map((pos) => {
                          const e = r.elecciones[pos.clave]!;
                          const listo = Boolean(e.logo || e.texto.texto.trim());
                          return (
                            <li key={pos.clave} className="flex items-start gap-1.5 text-[11px]">
                              {listo ? (
                                <Check
                                  className="mt-0.5 size-3 shrink-0 text-success"
                                  strokeWidth={3}
                                  aria-hidden
                                />
                              ) : (
                                <CircleDashed
                                  className="mt-0.5 size-3 shrink-0 text-warning-foreground"
                                  aria-hidden
                                />
                              )}
                              <span className="min-w-0 flex-1">
                                <span className="block font-semibold text-foreground">
                                  {enMostrador(pos.nombre)}
                                </span>
                                <span className="block truncate text-muted-foreground">
                                  {e.modo === "texto"
                                    ? `“${e.texto.texto || "falta el texto"}”`
                                    : e.logo
                                      ? nombreDeLogo(e.logo, e.logoNombre, "Arte del cliente")
                                      : "falta el logotipo"}{" "}
                                  · {e.tipo} {e.tamano}
                                </span>
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
