import { Check, CircleDashed } from "lucide-react";
import { usePedido } from "@/lib/pedido-erp";
import { bordadosDeRenglon, serviciosDe } from "@/lib/calculo";
import { POSICIONES_PREVIA, enMostrador } from "@/lib/bordado";
import { precioDeUnBordado } from "@/lib/calculo";
import { formatoMXN } from "@/lib/datos-reales";
import { listaValida } from "@/lib/precios";
import { nombreDeLogo } from "@/lib/logos-norte-url";
import { useContador } from "@/lib/motion";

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

/** Un importe que cuenta hasta su valor en vez de saltar de golpe.
 *
 * El pedido cambia en vivo mientras RENO conversa —esto es una LECTURA, no
 * una foto fija— y un número que salta sin aviso se siente como que la
 * pantalla no se enteró de nada. */
function ImporteAnimado({ valor, className }: { valor: number; className?: string }) {
  const animado = useContador(valor);
  return <span className={className}>{formatoMXN(animado)}</span>;
}

export function DetalleDeBordados() {
  const { partidas, encabezado } = usePedido();
  const lista = listaValida(encabezado.lista);

  const conBordado = partidas.filter((p) =>
    p.renglones.some((r) => r.cantidad > 0 && bordadosDeRenglon(r).length > 0),
  );

  if (conBordado.length === 0) {
    return (
      /* SIN CAJA PROPIA: esto ya vive dentro de la hoja de papel del pedido,
       * justo debajo del editor de bordado; un borde superior alcanza para
       * separarlo sin apilar otra tarjeta encima. */
      <section className="mt-6 border-t border-border pt-4" data-testid="detalle-bordados">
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
          Object.entries(r.elecciones).reduce(
            (c, [clave, e]) =>
              e.logo || e.texto.texto.trim()
                ? c + precioDeUnBordado(e, clave, lista) * r.cantidad
                : c,
            0,
          ),
        0,
      ),
    0,
  );

  /* La digitalización se cobra UNA VEZ POR TAMAÑO DE LOGOTIPO EN TODO EL
   * PEDIDO (serviciosDe, en @/lib/calculo), nunca por posición ni por
   * prenda. Se enseña aquí arriba para que no sea una sorpresa que solo
   * aparece hasta el cierre. */
  const servicios = serviciosDe(partidas);
  const totalServicios = servicios.reduce((a, s) => a + s.monto, 0);

  return (
    <section className="mt-6 border-t border-border pt-4" data-testid="detalle-bordados">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
          Bordados del pedido
        </h3>
        <ImporteAnimado
          valor={total}
          className="font-display text-sm font-semibold tabular-nums text-foreground"
        />
      </div>

      {totalServicios > 0 && (
        <p className="mt-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-warning-foreground">
          <span>
            Digitalización · {servicios.length} logotipo{servicios.length > 1 ? "s" : ""} del
            cliente
          </span>
          <ImporteAnimado valor={totalServicios} className="tabular-nums" />
        </p>
      )}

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
                  /* Con la CLAVE de la posición, no solo con la elección: de
                   * ella sale si el texto se cobra como «1 BORDADO TEXTO» o
                   * como «TEXTO 1 Y TEXTO 2». Ver `precioDeUnBordado`. */
                  const importe = Object.entries(r.elecciones).reduce(
                    (a, [clave, e]) =>
                      e.logo || e.texto.texto.trim()
                        ? a + precioDeUnBordado(e, clave, lista) * r.cantidad
                        : a,
                    0,
                  );
                  return (
                    <li
                      key={r.sku}
                      className="border-t border-border/60 pt-2 first:border-t-0 first:pt-0"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[11px] font-bold text-foreground">
                          {r.cantidad} × talla {r.talla}
                        </span>
                        <ImporteAnimado
                          valor={importe}
                          className="text-[11px] font-bold tabular-nums text-foreground"
                        />
                      </div>

                      <ul className="mt-1 space-y-1">
                        {POSICIONES_PREVIA.filter((pos) => r.elecciones[pos.clave]).map((pos) => {
                          const e = r.elecciones[pos.clave]!;
                          const listo = Boolean(e.logo || e.texto.texto.trim());
                          return (
                            <li
                              key={pos.clave}
                              className="flex items-start justify-between gap-2 text-[11px]"
                            >
                              <span className="flex min-w-0 flex-1 items-start gap-1.5">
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
                                    {e.modo === "texto"
                                      ? ` · ${e.texto.altoLetraCm} cm de letra`
                                      : ` · ${e.tipo} ${e.tamano}`}
                                  </span>
                                  {/* EL SOBREPRECIO POR TAMAÑO se ve línea por línea,
                                   * no solo sumado al final: "grande" no cuesta lo
                                   * mismo que "chico" y hay que poder verlo aquí. */}
                                  {e.arteDelCliente && (
                                    <span className="mt-0.5 inline-block rounded-full bg-warning/15 px-1.5 py-0.5 text-[9px] font-bold text-warning-foreground">
                                      incluye digitalización
                                    </span>
                                  )}
                                </span>
                              </span>
                              {listo && (
                                <ImporteAnimado
                                  valor={precioDeUnBordado(e, pos.clave, lista)}
                                  className="shrink-0 font-bold tabular-nums text-foreground"
                                />
                              )}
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
