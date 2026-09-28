import { MarcaDemo } from "@/components/MarcaDemo";
import { InterruptorBordado } from "@/components/SeleccionBordado";
import { ImageOff } from "lucide-react";
import { fotoDe } from "@/lib/fotos";
import { nombreDeLogo, urlArteLogo } from "@/lib/logos-norte-url";
import { formatoMXN } from "@/lib/datos-reales";
import { cargosDe, costoBordadoDe, usePedido } from "@/lib/pedido-erp";
import { precioDeUnBordado } from "@/lib/calculo";
import { subtotalPrendasDe } from "@/lib/calculo";

/* Desglose por partida y por talla */
export function DesglosePartidas({
  onIrBordado,
}: {
  onIrBordado?: ((partidaId?: string) => void) | undefined;
}) {
  const { partidas } = usePedido();
  return (
    <ul className="mt-5 space-y-3 [&>li]:stagger">
      {partidas.map((p, iP) => {
        const prendas = subtotalPrendasDe(p);
        const bordado = costoBordadoDe(p);
        const foto = fotoDe(p.modelo);
        return (
          <li
            key={p.id}
            className="surface rounded-2xl px-4 py-4"
            style={{ ["--i" as string]: String(iP) }}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                {/* La foto real de la prenda: el cliente reconoce lo que
                 * pidió por la imagen, no por el modelo de 13 caracteres. */}
                <span className="block w-14 shrink-0 overflow-hidden rounded-lg border border-border bg-secondary">
                  <span className="block aspect-[3/4]">
                    {foto ? (
                      <img
                        src={foto.mini}
                        alt=""
                        ref={(el) => {
                          if (el?.complete) el.dataset["cargada"] = "true";
                        }}
                        onLoad={(ev) => {
                          (ev.currentTarget as HTMLImageElement).dataset["cargada"] = "true";
                        }}
                        className="foto-lazy size-full object-cover"
                      />
                    ) : (
                      <span className="grid size-full place-items-center">
                        <ImageOff className="size-4 text-muted-foreground/60" />
                      </span>
                    )}
                  </span>
                </span>
                <div className="min-w-0">
                  <p className="font-mono text-[11px] font-bold text-primary">{p.modelo}</p>
                  <p className="text-sm font-bold text-foreground">{p.descripcion}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.color || "—"} · lista {p.lista}
                  </p>
                  {/* Lleva / no lleva: la misma pieza que en el carrito. */}
                  <InterruptorBordado partida={p} onPersonalizar={onIrBordado} />
                </div>
              </div>
              <p className="font-display text-lg font-bold tabular-nums text-foreground">
                {formatoMXN(prendas)}
              </p>
            </div>

            <ul className="mt-3 space-y-1.5">
              {p.renglones
                .filter((r) => r.cantidad > 0)
                .map((r) => {
                  /* CON LA CLAVE DE LA POSICIÓN, no solo con la elección:
                   * de ella sale qué artículo cobra un texto. Ver
                   * `precioDeUnBordado` en calculo.ts. */
                  const bs = Object.entries(r.elecciones).filter(
                    ([, e]) => e.logo || e.texto.texto.trim(),
                  );
                  return (
                    /* SIN CAJA PROPIA: esta partida ya es una tarjeta
                     * (.surface); ponerle un borde y un fondo propio a cada
                     * renglón adentro apilaba tarjeta sobre tarjeta. Un
                     * divisor superior, como en DetalleDeBordados para estos
                     * mismos datos, alcanza para separar un renglón del
                     * siguiente. */
                    <li
                      key={r.sku}
                      className="border-t border-border/60 pt-1.5 text-[11px] first:border-t-0 first:pt-0"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-bold text-foreground">
                          {r.cantidad} × {r.talla}
                          {r.recorte && (
                            <span className="ml-1.5 font-semibold text-warning-foreground">
                              manga recortada
                            </span>
                          )}
                        </span>
                        <span className="tabular-nums text-muted-foreground">
                          {formatoMXN(r.cantidad * r.precio)}
                        </span>
                      </div>
                      {bs.length > 0 && (
                        <ul className="mt-0.5 space-y-0.5 text-muted-foreground">
                          {bs.map(([clave, bo]) => (
                            <li key={clave} className="flex items-center gap-1.5">
                              {bo.modo === "imagen" && bo.logo && (
                                <img
                                  src={
                                    bo.arteDelCliente && bo.logoNombre.startsWith("data:")
                                      ? bo.logoNombre
                                      : urlArteLogo(bo.logo)
                                  }
                                  alt=""
                                  loading="lazy"
                                  onError={(ev) => {
                                    (ev.currentTarget as HTMLImageElement).style.visibility =
                                      "hidden";
                                  }}
                                  className="size-6 shrink-0 rounded border border-border bg-white object-contain p-0.5"
                                />
                              )}
                              <span className="min-w-0 flex-1">
                                {bo.modo === "texto"
                                  ? `“${bo.texto.texto}”`
                                  : nombreDeLogo(bo.logo, bo.logoNombre)}
                                {bo.modo === "texto"
                                  ? ` · ${bo.texto.altoLetraCm} cm de letra`
                                  : ` · ${bo.tipo} ${bo.tamano}`}{" "}
                                ·{" "}
                                <span className="font-semibold">
                                  {/* LA LISTA DE LA PARTIDA, no la del encabezado: es
                                   * con la que cobra `costoBordadoDe`. Con dos
                                   * partidas en listas distintas, el renglón decía
                                   * un precio y el subtotal sumaba otro. */}
                                  {formatoMXN(precioDeUnBordado(bo, clave, p.lista) * r.cantidad)}
                                </span>
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
            </ul>

            {bordado > 0 && (
              <p className="mt-2 flex justify-between border-t border-border pt-2 text-xs">
                <span className="text-muted-foreground">Bordados de esta partida</span>
                <span className="font-bold tabular-nums">{formatoMXN(bordado)}</span>
              </p>
            )}

            {cargosDe(p).map((c) => (
              <div
                key={c.concepto}
                className="mt-1.5 flex justify-between gap-3 text-xs text-warning-foreground"
              >
                <span>
                  {c.concepto}
                  {c.demo && <MarcaDemo que={c.concepto} />}
                </span>
                <span className="font-semibold tabular-nums">{formatoMXN(c.monto)}</span>
              </div>
            ))}
          </li>
        );
      })}
    </ul>
  );
}
