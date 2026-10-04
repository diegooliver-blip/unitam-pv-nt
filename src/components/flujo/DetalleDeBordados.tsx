import { Check, CircleDashed } from "lucide-react";
import { usePedido } from "@/lib/pedido-erp";
import { bordadosDeRenglon } from "@/lib/calculo";
import { enMostrador } from "@/lib/bordado";
import { posicionesMarcadas } from "@/lib/mapa-de-posiciones";
import { precioDeUnBordado } from "@/lib/calculo";
import { formatoMXN } from "@/lib/datos-reales";
import { listaValida } from "@/lib/precios";
import { nombreDeLogo } from "@/lib/logos-norte-url";
import { useContador } from "@/lib/motion";
import { logoDelCargo } from "@/lib/digitalizacion";
import {
  conIva,
  cuantoDelCargo,
  useDigitalizaciones,
} from "@/components/flujo/paso3/digitalizaciones-del-pedido";
import { ClaveDeLogo } from "@/components/flujo/paso3/ClaveDeLogo";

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
  const { cargos, tasaIva } = useDigitalizaciones();
  const lista = listaValida(encabezado.lista);

  const conBordado = partidas.filter((p) =>
    p.renglones.some((r) => r.cantidad > 0 && bordadosDeRenglon(r).length > 0),
  );

  /* REDISEÑO: vacío no se pinta (era una caja que solo decía «todavía no
   * hay»). Con bordados va plegado como etiqueta que se abre. */
  if (conBordado.length === 0) return null;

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

  /* La digitalización se cobra UNA VEZ POR LOGOTIPO + TÉCNICA + TAMAÑO en
   * todo el pedido (el motor de v40, `@/lib/digitalizacion`), nunca por
   * posición ni por prenda. Se enseña aquí arriba, cargo por cargo, con su
   * motivo y su clave, para que no sea una sorpresa que solo aparece hasta el
   * cierre. Los «por confirmar» y «por cotizar» se listan pero no se suman.
   * Con IVA, como el aviso del estudio: es la misma cifra en las dos partes. */
  const totalServicios = cargos.reduce(
    (a, c) => (c.estado === "cobro" && c.monto != null ? a + conIva(c.monto, tasaIva) : a),
    0,
  );

  return (
    <details className="estudio-detalle mt-4" data-testid="detalle-bordados">
      <summary className="estudio-detalle__etiqueta">
        <h3 className="text-[13px] font-semibold text-muted-foreground">Bordados del pedido</h3>
        <ImporteAnimado
          valor={total}
          className="font-display text-sm font-semibold tabular-nums text-foreground"
        />
      </summary>

      {cargos.length > 0 && (
        <div className="mt-1.5" data-testid="detalle-digitalizaciones">
          <p className="flex items-center justify-between gap-2 text-[11px] font-semibold text-warning-foreground">
            <span>Digitalización · con IVA</span>
            <ImporteAnimado valor={totalServicios} className="tabular-nums" />
          </p>
          <ul className="mt-1 space-y-1">
            {cargos.map((c) => (
              <li
                key={c.id}
                data-estado={c.estado}
                className="flex items-start justify-between gap-2 text-[11px]"
              >
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <ClaveDeLogo clave={logoDelCargo(c).clave} arteDelCliente={c.arteDelCliente} />
                    <span className="font-semibold text-foreground">
                      {c.tecnica} · {c.tamano}
                    </span>
                  </span>
                  <span className="block text-muted-foreground">{c.motivo}</span>
                </span>
                <span
                  className={`shrink-0 font-bold tabular-nums ${
                    c.estado === "cobro" ? "text-foreground" : "text-warning-foreground"
                  }`}
                >
                  {c.estado === "cobro"
                    ? cuantoDelCargo(c, tasaIva)
                    : `${cuantoDelCargo(c, tasaIva)} · no suma`}
                </span>
              </li>
            ))}
          </ul>
        </div>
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
                        {posicionesMarcadas(r.elecciones, r.sku).map((pos) => {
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
    </details>
  );
}
