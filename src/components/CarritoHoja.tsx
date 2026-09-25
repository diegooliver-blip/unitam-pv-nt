import { ArrowRight, ImageOff, ShoppingCart, Trash2, X } from "lucide-react";
import {
  bordadosDeRenglon,
  costoBordadoDe,
  importeDe,
  piezasDe,
  subtotalPrendasDe,
} from "@/lib/calculo";
import { marcadasSinBordado } from "@/lib/bordado-para-todas";
import { BordadoParaTodas, InterruptorBordado } from "@/components/SeleccionBordado";
import { fotoDe } from "@/lib/fotos";
import {
  CLAVE_ARTE_DEL_CLIENTE,
  esArteIncrustado,
  nombreDeLogo,
  urlArteLogo,
} from "@/lib/logos-norte-url";
import { useSalida } from "@/lib/motion";
import { usePedido } from "@/lib/pedido-erp";
import { formatoMXN } from "@/lib/precios";
import { SobreLaPantalla } from "@/components/SobreLaPantalla";

/* EL CARRITO, ABIERTO DESDE EL HEADER.
 *
 * QUÉ PROBLEMA RESUELVE. El ícono del carrito llevaba la cuenta de piezas en
 * un globito y no se podía tocar: decía CUÁNTO hay y nunca QUÉ hay. En
 * mostrador esa es la pregunta que el cliente hace en voz alta a media
 * captura —"¿entonces cuántas chicas llevo?"— y la única forma de contestarla
 * era volver al catálogo, que además cierra lo que se estuviera haciendo.
 *
 * POR QUÉ ES UNA HOJA Y NO UNA PANTALLA. Consultar el carrito no es avanzar
 * en el pedido: es asomarse. Una hoja se abre encima, se lee y se cierra sin
 * mover el paso en el que se iba. Por eso tampoco tiene un botón de "seguir":
 * se cierra y se sigue donde se estaba.
 *
 * LO QUE ENSEÑA. El resumen completo de lo capturado —modelo, descripción,
 * color, piezas por talla con su precio, bordados, importe de la partida— y
 * el total del pedido con su IVA, que sale del mismo `calcularTotales` que
 * cobra (la tasa es la de la sucursal: 16 % u 8 % en frontera). Aquí también
 * se decide qué prendas llevan bordado y se copia uno solo a todas
 * (`SeleccionBordado`).
 *
 * «PAGAR AHORA» NO COBRA AQUÍ: lleva al cierre, que es donde se cobra. Si hay
 * prendas marcadas con bordado sin definir, la ruta manda primero al estudio
 * de bordado, sin saltarse ninguno de los seis toques.
 *
 * El importe de cada partida es `importeDe` (prendas + bordado + cargos de la
 * partida). La digitalización es UNA VEZ POR PEDIDO y va en «Cargos», por
 * eso los renglones no suman exactamente el total de abajo.
 */

export function CarritoHoja({
  abierto,
  onCerrar,
  onPagar,
  onPersonalizar,
}: {
  abierto: boolean;
  onCerrar: () => void;
  onPagar?: (() => void) | undefined;
  onPersonalizar?: ((partidaId?: string) => void) | undefined;
}) {
  const { partidas, totales, opciones, eliminarPartida, folio } = usePedido();
  const faltanBordado = marcadasSinBordado(partidas).length;
  /* La hoja vive lo que dura su animación de salida, igual que la ficha de
   * producto: sin esto, cerrar es un corte seco. */
  const { montado, saliendo } = useSalida(abierto);

  if (!montado) return null;

  /* CUELGA DEL BODY, no del header.
   *
   * El header lleva `backdrop-blur`, y un filtro convierte al elemento en el
   * bloque contenedor de sus descendientes `fixed`: sin el portal, este
   * `inset-0` se mediría contra la barra de 64 px de alto y la hoja saldría
   * aplastada dentro del encabezado. Es el mismo motivo por el que existe
   * `SobreLaPantalla` (ahí lo causaba un `transform`, aquí un filtro). */
  return (
    <SobreLaPantalla>
      <div
        className={`fixed inset-0 z-[70] flex items-end justify-center bg-navy/55 backdrop-blur-sm sm:items-center sm:p-4 ${
          saliendo ? "backdrop-out" : "backdrop-in"
        }`}
        /* El fondo cierra. Es el gesto que ya se aprendió con la ficha de
         * producto, y asomarse al carrito no tiene nada que confirmar. */
        onClick={onCerrar}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Carrito del pedido"
          onClick={(ev) => ev.stopPropagation()}
          className={`flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-2xl bg-card shadow-2xl sm:max-w-lg sm:rounded-2xl ${
            saliendo ? "sheet-down" : "sheet-up"
          }`}
        >
          <header className="flex shrink-0 items-center gap-2.5 border-b border-border px-5 py-3.5">
            <ShoppingCart className="size-4 shrink-0 text-primary" />
            <h2 className="font-display text-base font-semibold text-foreground">Carrito</h2>
            {totales.prendas > 0 && (
              <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold tabular-nums text-primary-foreground">
                {totales.partidas} · {totales.prendas} {totales.prendas === 1 ? "pza" : "pzas"}
              </span>
            )}
            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar el carrito"
              className="touch ml-auto grid shrink-0 place-items-center rounded-lg border border-border bg-card text-muted-foreground"
            >
              <X className="size-5" />
            </button>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            {partidas.length === 0 ? (
              /* VACÍO QUE DICE QUÉ HACER. Un carrito en blanco con "no hay
               * nada" deja a quien atiende preguntándose si se le borró algo. */
              <div className="grid place-items-center px-6 py-10 text-center">
                <ShoppingCart className="size-8 text-muted-foreground/50" strokeWidth={1.3} />
                <p className="mt-3 text-sm font-semibold text-foreground">
                  Todavía no hay prendas en el pedido
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Elige una prenda del catálogo y marca cuántas piezas lleva cada talla.
                </p>
              </div>
            ) : (
              <ul className="space-y-2">
                {partidas.map((p) => {
                  const foto = fotoDe(p.modelo);
                  const conPiezas = p.renglones.filter((r) => r.cantidad > 0);
                  /* Los bordados se cuentan por RENGLÓN DE TALLA, que es donde
                   * viven (ver calculo.ts): la misma partida puede llevar IMSS
                   * en las M y CFE en las XL. Se resume por nombre para no
                   * pintar una lista de veinte líneas dentro del carrito. */
                  /* El NOMBRE se lee y la IMAGEN se dibuja: el arte del
                   * cliente viaja como data URL en `logoNombre`, y antes se
                   * imprimía tal cual como nombre (`nombreDeLogo`). */
                  const bordados = new Map<
                    string,
                    { nombre: string; mini: string | null; pzas: number }
                  >();
                  for (const r of conPiezas) {
                    for (const e of bordadosDeRenglon(r)) {
                      const texto = e.modo === "texto";
                      const nombre = texto
                        ? `“${e.texto.texto}”`
                        : nombreDeLogo(e.logo, e.logoNombre, "Logotipo");
                      const mini = texto ? null : miniaturaDeLogo(e.logo, e.logoNombre);
                      const llave = `${nombre}|${mini?.length ?? 0}|${mini?.slice(-24) ?? ""}`;
                      const ya = bordados.get(llave);
                      bordados.set(llave, {
                        nombre,
                        mini,
                        pzas: (ya?.pzas ?? 0) + r.cantidad,
                      });
                    }
                  }

                  return (
                    <li key={p.id} className="rounded-xl border border-border bg-card px-3 py-2.5">
                      <div className="flex items-start gap-3">
                        {foto ? (
                          <img
                            src={foto.mini}
                            alt=""
                            loading="lazy"
                            className="size-12 shrink-0 rounded-lg border border-border object-cover"
                          />
                        ) : (
                          <span className="grid size-12 shrink-0 place-items-center rounded-lg border border-border bg-secondary">
                            <ImageOff className="size-4 text-muted-foreground" />
                          </span>
                        )}

                        <div className="min-w-0 flex-1">
                          <p className="font-mono text-[10px] font-bold text-primary">{p.modelo}</p>
                          <p className="line-clamp-2 text-sm leading-snug font-bold text-foreground">
                            {p.descripcion}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {p.color || "Color sin declarar"} · lista {p.lista} · {piezasDe(p)}{" "}
                            {piezasDe(p) === 1 ? "pza" : "pzas"}
                          </p>
                          <ul className="mt-1 space-y-0.5 text-[11px] tabular-nums">
                            {conPiezas.map((r) => (
                              <li key={r.sku} className="flex justify-between gap-2">
                                <span className="text-foreground">
                                  {r.cantidad} × {r.talla}
                                  {r.recorte ? " · recorte a manga corta" : ""}
                                </span>
                                <span className="text-muted-foreground">
                                  {formatoMXN(r.precio)} c/u
                                </span>
                              </li>
                            ))}
                          </ul>
                          {bordados.size > 0 && (
                            <ul
                              aria-label="Bordados de la prenda"
                              className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] leading-snug text-primary"
                            >
                              {[...bordados].map(([llave, b]) => (
                                <li key={llave} className="flex min-w-0 items-center gap-1.5">
                                  {b.mini && (
                                    <img
                                      src={b.mini}
                                      alt=""
                                      loading="lazy"
                                      onError={(ev) => {
                                        ev.currentTarget.style.display = "none";
                                      }}
                                      className="size-6 shrink-0 rounded border border-border bg-card object-contain"
                                    />
                                  )}
                                  <span className="truncate">
                                    {b.nombre} ({b.pzas} {b.pzas === 1 ? "pza" : "pzas"})
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                          {p.express && (
                            <p className="mt-1 text-[11px] font-semibold text-warning-foreground">
                              Express
                            </p>
                          )}
                          <InterruptorBordado
                            partida={p}
                            onPersonalizar={
                              onPersonalizar
                                ? (id: string) => {
                                    onCerrar();
                                    onPersonalizar(id);
                                  }
                                : undefined
                            }
                          />
                        </div>

                        <div className="shrink-0 text-right">
                          <p className="font-display text-base font-bold tabular-nums text-foreground">
                            {formatoMXN(importeDe(p, opciones))}
                          </p>
                          <p className="text-[10px] text-muted-foreground tabular-nums">
                            prendas {formatoMXN(subtotalPrendasDe(p))}
                          </p>
                          {opciones.incluirLogo && costoBordadoDe(p) > 0 && (
                            <p className="text-[10px] text-muted-foreground tabular-nums">
                              bordado {formatoMXN(costoBordadoDe(p))}
                            </p>
                          )}
                          {/* Un pedido confirmado ya no se edita desde aquí:
                           * tiene folio y su corrección es otra ruta del ERP. */}
                          {!folio && (
                            <button
                              type="button"
                              onClick={() => eliminarPartida(p.id)}
                              aria-label={`Quitar ${p.descripcion} del carrito`}
                              className="press mt-1 inline-grid size-11 place-items-center rounded-lg border border-border bg-card text-muted-foreground"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {partidas.length > 0 && !folio && (
              <div className="mt-3">
                <BordadoParaTodas
                  onPersonalizar={
                    onPersonalizar
                      ? (id?: string) => {
                          onCerrar();
                          onPersonalizar(id);
                        }
                      : undefined
                  }
                />
              </div>
            )}
          </div>

          {partidas.length > 0 && (
            <footer className="shrink-0 border-t border-border px-5 py-3">
              <dl className="space-y-1 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Prendas</dt>
                  <dd className="font-semibold tabular-nums text-foreground">
                    {formatoMXN(totales.subtotalPrendas)}
                  </dd>
                </div>
                {totales.subtotalBordados > 0 && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Bordado</dt>
                    <dd className="font-semibold tabular-nums text-foreground">
                      {formatoMXN(totales.subtotalBordados)}
                    </dd>
                  </div>
                )}
                {totales.cargos > 0 && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Cargos</dt>
                    <dd className="font-semibold tabular-nums text-foreground">
                      {formatoMXN(totales.cargos)}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">
                    IVA {(totales.tasaIva * 100).toFixed(0)} %
                  </dt>
                  <dd className="font-semibold tabular-nums text-foreground">
                    {formatoMXN(totales.iva)}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-3 border-t border-border pt-1.5">
                  <dt className="text-sm font-bold text-foreground">Total</dt>
                  <dd className="font-display text-xl font-bold tabular-nums text-foreground">
                    {formatoMXN(totales.total)}
                  </dd>
                </div>
              </dl>
              {!folio && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onCerrar}
                    className="touch press inline-flex items-center justify-center rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
                  >
                    Seguir agregando
                  </button>
                  {onPagar && (
                    <button
                      type="button"
                      onClick={() => {
                        onCerrar();
                        onPagar();
                      }}
                      className="touch press cta-primario inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-5 text-base font-bold text-primary-foreground"
                    >
                      Pagar ahora
                      <ArrowRight className="flecha size-5" strokeWidth={2.5} />
                    </button>
                  )}
                </div>
              )}
              {!folio && onPagar && faltanBordado > 0 && (
                <p className="mt-1.5 text-[11px] leading-snug text-warning-foreground">
                  Antes del cobro se define el bordado de {faltanBordado}{" "}
                  {faltanBordado === 1 ? "prenda marcada" : "prendas marcadas"}.
                </p>
              )}
            </footer>
          )}
        </div>
      </div>
    </SobreLaPantalla>
  );
}

/** La imagen del logotipo para la miniatura del carrito: el arte incrustado del
 *  cliente, o el PNG del catálogo por su clave. Sin arte ni clave, nada: no se
 *  pinta una imagen de relleno. */
function miniaturaDeLogo(logo: string, logoNombre: string): string | null {
  if (esArteIncrustado(logo)) return logo;
  if (esArteIncrustado(logoNombre)) return logoNombre;
  const clave = (logo || "").trim();
  if (clave === "" || clave === CLAVE_ARTE_DEL_CLIENTE) return null;
  return urlArteLogo(clave);
}
