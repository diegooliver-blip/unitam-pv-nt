import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImageOff, Minus, Pencil, Plus, X } from "lucide-react";
import { EditorDePartida } from "@/components/EditorDePartida";
import { ZoomAlCursor } from "@/components/ZoomAlCursor";
import { BordadoCompuesto } from "@/components/flujo/paso3/BordadoCompuesto";
import { bordadosDeRenglon } from "@/lib/calculo";
import { formatoMXN } from "@/lib/datos-reales";
import { cargosDeDigitalizacion } from "@/lib/digitalizacion";
import { AGENTE_FIJO } from "@/lib/erp/hardcodes";
import { fotoDe, type FotoModelo } from "@/lib/fotos";
import {
  cuadraElResumen,
  hojaDelPedido,
  type FilaDePersonalizacion,
  type LogoDeLaHoja,
  type VarianteDeLaHoja,
} from "@/lib/hoja-del-pedido";
import { seRecortaLaManga } from "@/lib/manga-del-renglon";
import { usePedido } from "@/lib/pedido-erp";
import { presentacionDeCobro } from "@/lib/presentacion-de-cobro";
import { vistaDe } from "@/lib/regiones-de-bordado";
import { CuatroVistasDeLaPrenda } from "./CuatroVistasDeLaPrenda";
import { CortarManga, QuitarPrenda } from "./DesglosePartidas";
import { LogotiposPorPrenda } from "./LogotiposPorPrenda";
import "./hoja-del-pedido.css";

/* LA HOJA DEL PEDIDO (Diego, 2026-10-19).
 *
 * El 5.1 «¿Así va tu pedido?» con el formato de la hoja digital de Antonio
 * (vista «Resumen visual multicolor · 127 prendas»), que será la hoja de
 * pedido de UNITAM desde el próximo año:
 *
 *   ENCABEZADO   cliente, fecha, quien atiende, sucursal, RFC, teléfono, correo.
 *   PRODUCTO     clave y nombre + 4 cifras (piezas, prendas $, personalizaciones
 *                $ y el total del producto en navy).
 *   VARIANTE     (cada partida, un color) — a la izquierda la prenda con sus
 *                bordados y el ZOOM AL CURSOR («Ampliar»; tocar abre las 4
 *                vistas); a la derecha Talla/Precio unitario/Cantidad/Subtotal
 *                y Personalización con la miniatura del logotipo (clave, hilos,
 *                medidas, posición), texto y cargos.
 *   RESUMEN      la tabla final de la hoja: prendas, personalizaciones (logos,
 *                textos, cintas), cargos, digitalizaciones, otros, subtotal, IVA
 *                y total.
 *
 * TODO SE SIGUE EDITANDO, con el estilo de la hoja: la cantidad de cada talla
 * con − / + en su renglón, y «Editar esta prenda» abre lo que había (tallas
 * nuevas, listas, logotipo de cada posición, manga, quitar la prenda). Todo
 * escribe en el pedido (`usePedido`), del que salen la nota, el JSON al punto
 * de venta y el PDF: lo que cambia aquí cambia allá solo.
 *
 * Las cifras son las de `presentacionDeCobro` (cuadran contra el servidor):
 * `lib/hoja-del-pedido.ts` sólo las agrupa. Las cintas no se capturan todavía
 * en la plataforma: su renglón aparece sólo si hay monto. */

const n = (x: number) => x.toLocaleString("es-MX");

/** Las vistas de la foto donde caen los bordados de la variante (máx. 2, como
 *  la hoja: frente y espalda lado a lado). Sin bordados, el frente. */
function vistasConBordado(v: VarianteDeLaHoja, foto: FotoModelo | null): string[] {
  const hay = new Set(foto?.vistas.map((x) => x[0]) ?? []);
  const cuenta = new Map<string, number>();
  for (const f of v.personalizaciones) {
    if (!f.posicion) continue;
    const vista = vistaDe(f.posicion).vista;
    const nombre =
      vista === "espalda" ? "Espalda" : vista === "lateral" ? "Lateral izquierdo" : "Frente";
    if (hay.has(nombre)) cuenta.set(nombre, (cuenta.get(nombre) ?? 0) + 1);
  }
  const orden = [...cuenta.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  return orden.length > 0 ? orden.slice(0, 2) : ["Frente"];
}

export function HojaDelPedido() {
  const { partidas, folio, encabezado, opciones, totales, eliminarPartida, actualizarRenglon } =
    usePedido();
  const nota = useMemo(
    () =>
      presentacionDeCobro({
        partidas,
        opciones,
        totales,
        digitalizaciones: cargosDeDigitalizacion(partidas),
      }),
    [partidas, opciones, totales],
  );
  const { productos, resumen } = useMemo(() => hojaDelPedido(partidas, nota), [partidas, nota]);
  const [vistasDe, setVistasDe] = useState<string | null>(null);
  const [logoAbierto, setLogoAbierto] = useState<{
    logo: LogoDeLaHoja;
    posicion: string | null;
  } | null>(null);
  const abierta = partidas.find((x) => x.id === vistasDe) ?? null;
  const fotoAbierta = abierta ? fotoDe(abierta.modelo) : null;
  const variantes = productos.flatMap((p) => p.variantes);
  const editable = !folio;
  const hoy = new Date().toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <article className="hoja-pedido" aria-label="Hoja del pedido" data-testid="hoja-del-pedido">
      {abierta && fotoAbierta && (
        <CuatroVistasDeLaPrenda
          partida={abierta}
          foto={fotoAbierta}
          titulo={abierta.descripcion}
          onCerrar={() => setVistasDe(null)}
        />
      )}
      {logoAbierto && (
        <VerLogotipo
          logo={logoAbierto.logo}
          posicion={logoAbierto.posicion}
          onCerrar={() => setLogoAbierto(null)}
        />
      )}

      {/* ── ENCABEZADO ─────────────────────────────────────────── */}
      <header className="hoja-pedido__cabeza">
        <div>
          <h3 className="hoja-pedido__titulo">
            {encabezado.cliente.trim() || "Cliente sin nombre"}
          </h3>
          <p className="hoja-pedido__sub">Resumen de prendas y personalizaciones</p>
        </div>
        <dl className="hoja-pedido__meta">
          <dt>Fecha</dt>
          <dd>{hoy}</dd>
          <dt>Atiende</dt>
          <dd>{AGENTE_FIJO}</dd>
          <dt>Sucursal</dt>
          <dd>{encabezado.sucursal}</dd>
          <dt>Prendas</dt>
          <dd>{n(resumen.prendas.piezas)}</dd>
        </dl>
        <dl className="hoja-pedido__cliente">
          {encabezado.rfc.trim() && (
            <div>
              <dt>RFC</dt>
              <dd>{encabezado.rfc}</dd>
            </div>
          )}
          {encabezado.telefono.trim() && (
            <div>
              <dt>Teléfono</dt>
              <dd>{encabezado.telefono}</dd>
            </div>
          )}
          {encabezado.correo.trim() && (
            <div>
              <dt>Correo</dt>
              <dd>{encabezado.correo}</dd>
            </div>
          )}
        </dl>
      </header>

      {variantes.length > 1 && <Navegador variantes={variantes} />}

      {/* ── PRODUCTOS ──────────────────────────────────────────── */}
      {productos.map((prod) => (
        <section key={prod.id} className="hoja-producto" aria-label={prod.nombre}>
          <div className="hoja-producto__cabeza">
            <div className="hoja-producto__titulo">
              <span>{prod.clave}</span>
              <h4>{prod.nombre}</h4>
            </div>
            <div className="hoja-producto__cifras">
              <div>
                <span>Total de prendas</span>
                <strong>{n(prod.piezas)}</strong>
              </div>
              <div>
                <span>Prendas</span>
                <strong>{formatoMXN(prod.prendas)}</strong>
              </div>
              <div>
                <span>Personalizaciones</span>
                <strong>{formatoMXN(prod.personalizaciones)}</strong>
              </div>
              <div className="hoja-producto__gran">
                <span>Total del producto</span>
                <strong>{formatoMXN(prod.total)}</strong>
              </div>
            </div>
          </div>

          <ol className="hoja-variantes">
            {prod.variantes.map((v) => {
              const foto = fotoDe(v.partida.modelo);
              const vistas = vistasConBordado(v, foto);
              const renglonConBordado =
                v.partida.renglones.find(
                  (r) => r.cantidad > 0 && bordadosDeRenglon(r).length > 0,
                ) ?? v.partida.renglones[0];
              const renglon = renglonConBordado
                ? { elecciones: renglonConBordado.elecciones, sku: renglonConBordado.sku }
                : { elecciones: {}, sku: v.partida.modelo };
              const conArte = v.personalizaciones.some((f) => f.logo?.arteSrc);
              return (
                <li
                  key={v.partida.id}
                  className="hoja-variante"
                  data-testid="cierre-prenda"
                  data-partida={v.partida.id}
                >
                  <div
                    className={
                      vistas.length > 1 ? "hoja-imagenes hoja-imagenes--par" : "hoja-imagenes"
                    }
                  >
                    {foto ? (
                      vistas.map((vista) => (
                        <ZoomAlCursor
                          key={vista}
                          aria={`${v.partida.descripcion} ${v.color}, ${vista.toLowerCase()}: ver las 4 vistas`}
                          testId="abrir-cuatro-vistas"
                          className="hoja-imagen"
                          onAmpliar={() => setVistasDe(v.partida.id)}
                        >
                          <BordadoCompuesto foto={foto} vista={vista} renglon={renglon} completa />
                        </ZoomAlCursor>
                      ))
                    ) : (
                      <span className="hoja-imagen hoja-imagen--vacia">
                        <ImageOff aria-hidden className="size-6" />
                        Sin foto del modelo
                      </span>
                    )}
                  </div>

                  <div className="hoja-variante__info">
                    <p className="hoja-variante__color">
                      {/* El color, sólo si el pedido lo trae: no se inventa. */}
                      {v.color !== "Sin color" && <>{v.color} · </>}
                      {n(v.piezas)} {v.piezas === 1 ? "prenda" : "prendas"}
                      <span className="hoja-variante__modelo">{v.partida.modelo}</span>
                    </p>

                    <table className="hoja-tabla" data-testid="hoja-tallas">
                      <thead>
                        <tr>
                          <th>Talla</th>
                          <th>Precio unitario</th>
                          <th>Cantidad</th>
                          <th>Subtotal</th>
                        </tr>
                      </thead>
                      <tbody>
                        {v.tallas.map((t) => (
                          <tr key={t.sku}>
                            <td>{t.talla}</td>
                            <td>{formatoMXN(t.unitario)}</td>
                            <td>
                              {editable ? (
                                <Cantidad
                                  valor={t.cantidad}
                                  talla={t.talla}
                                  onCambiar={(c) =>
                                    actualizarRenglon(v.partida.id, t.sku, { cantidad: c })
                                  }
                                />
                              ) : (
                                n(t.cantidad)
                              )}
                            </td>
                            <td>{formatoMXN(t.subtotal)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr>
                          <th colSpan={2}>Subtotal de prendas</th>
                          <td>{n(v.piezas)}</td>
                          <td>{formatoMXN(v.subtotalPrendas)}</td>
                        </tr>
                      </tfoot>
                    </table>

                    {v.personalizaciones.length > 0 && (
                      <table
                        className="hoja-tabla hoja-tabla--personalizacion"
                        data-testid={conArte ? "muestras-en-tela" : undefined}
                      >
                        <thead>
                          <tr>
                            <th>Personalización</th>
                            <th>Precio unitario</th>
                            <th>Cantidad</th>
                            <th>Subtotal</th>
                          </tr>
                        </thead>
                        <tbody>
                          {v.personalizaciones.map((f) => (
                            <FilaPersonalizacion
                              key={f.id}
                              f={f}
                              onVerLogo={(logo) => setLogoAbierto({ logo, posicion: f.posicion })}
                            />
                          ))}
                        </tbody>
                        <tfoot>
                          <tr>
                            <th>Subtotal de personalizaciones</th>
                            <td />
                            <td>{n(v.piezasPersonalizadas)}</td>
                            <td>{formatoMXN(v.subtotalPersonalizaciones)}</td>
                          </tr>
                        </tfoot>
                      </table>
                    )}

                    {editable && (
                      <details className="hoja-editar" data-testid="cierre-prenda-editar">
                        <summary>
                          <Pencil aria-hidden className="size-3.5" />
                          Editar esta prenda
                          <span>tallas, listas, logotipo de cada posición, manga</span>
                        </summary>
                        <div className="hoja-editar__cuerpo">
                          <EditorDePartida partida={v.partida} />
                          {seRecortaLaManga(v.partida.modelo) && (
                            <CortarManga partida={v.partida} />
                          )}
                          <LogotiposPorPrenda partida={v.partida} />
                          <div className="flex justify-end">
                            <QuitarPrenda
                              partida={v.partida}
                              onQuitar={() => eliminarPartida(v.partida.id)}
                            />
                          </div>
                        </div>
                      </details>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}

      {/* ── RESUMEN DEL PEDIDO (la tabla final de la hoja) ─────── */}
      <section
        className="hoja-resumen"
        aria-labelledby="hoja-resumen-titulo"
        data-testid="hoja-resumen"
      >
        <h4 id="hoja-resumen-titulo">Resumen del pedido</h4>
        <table className="hoja-tabla hoja-tabla--resumen">
          <thead>
            <tr>
              <th>Concepto</th>
              <th>Cantidad</th>
              <th>Importe</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Prendas</td>
              <td>{n(resumen.prendas.piezas)}</td>
              <td>{formatoMXN(resumen.prendas.importe)}</td>
            </tr>
            <tr>
              <td>Personalizaciones</td>
              <td />
              <td>{formatoMXN(resumen.personalizaciones)}</td>
            </tr>
            <tr className="hoja-resumen__hijo">
              <td>Total de logos</td>
              <td>{n(resumen.logos.piezas)}</td>
              <td>{formatoMXN(resumen.logos.importe)}</td>
            </tr>
            <tr className="hoja-resumen__hijo">
              <td>Total de textos</td>
              <td>{n(resumen.textos.piezas)}</td>
              <td>{formatoMXN(resumen.textos.importe)}</td>
            </tr>
            {resumen.cintas.importe > 0 && (
              <tr className="hoja-resumen__hijo">
                <td>Total de cintas</td>
                <td>—</td>
                <td>{formatoMXN(resumen.cintas.importe)}</td>
              </tr>
            )}
            {resumen.cargosDePrenda.importe > 0 && (
              <tr>
                <td>Cargos de prenda (Fast, manga)</td>
                <td />
                <td>{formatoMXN(resumen.cargosDePrenda.importe)}</td>
              </tr>
            )}
            <tr>
              <td>
                Digitalizaciones
                {resumen.digitalizaciones.porConfirmar > 0 && (
                  <span className="hoja-resumen__nota">
                    {" "}
                    · {resumen.digitalizaciones.porConfirmar} por confirmar con Diseño
                  </span>
                )}
              </td>
              <td>{n(resumen.digitalizaciones.cantidad)}</td>
              <td>{formatoMXN(resumen.digitalizaciones.importe)}</td>
            </tr>
            {resumen.otros
              .filter((o) => !/cinta/i.test(o.texto) || resumen.cintas.importe === 0)
              .map((o) => (
                <tr key={o.texto}>
                  <td>{o.texto}</td>
                  <td />
                  <td>{formatoMXN(o.importe)}</td>
                </tr>
              ))}
          </tbody>
          <tfoot>
            <tr className="hoja-resumen__subtotal">
              <th>Subtotal</th>
              <td />
              <td>{formatoMXN(resumen.subtotal)}</td>
            </tr>
            <tr>
              <th>{resumen.etiquetaIva}</th>
              <td />
              <td>{formatoMXN(resumen.iva)}</td>
            </tr>
            <tr className="hoja-resumen__total">
              <th>Total</th>
              <td />
              <td data-testid="hoja-total">{formatoMXN(resumen.total)}</td>
            </tr>
            {resumen.anticipo && (
              <>
                <tr>
                  <th>Anticipo hoy</th>
                  <td />
                  <td>{formatoMXN(resumen.anticipo.monto)}</td>
                </tr>
                <tr>
                  <th>Saldo</th>
                  <td />
                  <td>{formatoMXN(resumen.anticipo.saldo)}</td>
                </tr>
              </>
            )}
          </tfoot>
        </table>
        {!cuadraElResumen(resumen) && (
          <p role="alert" className="hoja-resumen__descuadre">
            Los renglones no suman el subtotal: el total que manda es el del servidor.
          </p>
        )}
      </section>
    </article>
  );
}

/* LA CANTIDAD DE UNA TALLA, EN SU RENGLÓN: − / + como en el carrito. Escribe en
 * el pedido; la nota, el total, el JSON y el PDF se recalculan solos. */
function Cantidad({
  valor,
  talla,
  onCambiar,
}: {
  valor: number;
  talla: string;
  onCambiar: (n: number) => void;
}) {
  return (
    <span className="hoja-cantidad">
      <button
        type="button"
        className="press"
        aria-label={`Una pieza menos de talla ${talla}`}
        onClick={() => onCambiar(Math.max(0, valor - 1))}
        disabled={valor <= 0}
      >
        <Minus aria-hidden className="size-3.5" />
      </button>
      <output aria-live="polite" data-testid="hoja-cantidad">
        {valor}
      </output>
      <button
        type="button"
        className="press"
        aria-label={`Una pieza más de talla ${talla}`}
        onClick={() => onCambiar(valor + 1)}
      >
        <Plus aria-hidden className="size-3.5" />
      </button>
    </span>
  );
}

function FilaPersonalizacion({
  f,
  onVerLogo,
}: {
  f: FilaDePersonalizacion;
  onVerLogo: (l: LogoDeLaHoja) => void;
}) {
  return (
    <tr data-tipo={f.tipo}>
      <td>
        {f.logo ? (
          <div className="hoja-logo">
            <div className="hoja-logo__visual">
              <button
                type="button"
                className="hoja-logo__mini press"
                onClick={() => onVerLogo(f.logo!)}
                aria-label={`Ver el logotipo ${f.logo.nombre} en grande`}
              >
                {f.logo.arteSrc ? (
                  <img src={f.logo.arteSrc} alt="" loading="lazy" />
                ) : (
                  <ImageOff aria-hidden className="size-4" />
                )}
              </button>
              {f.posicion && <span className="hoja-logo__posicion">{f.posicion}</span>}
            </div>
            <div className="hoja-logo__datos">
              <span className="hoja-logo__estado">{f.logo.estado}</span>
              <strong>{f.logo.clave ?? "Clave al digitalizar"}</strong>
              <span>{f.titulo}</span>
              {f.logo.hilos.length > 0 && (
                <span>
                  <b>Hilos:</b> {f.logo.hilos.join(" · ")}
                </span>
              )}
              {f.logo.anchoCm != null && f.logo.altoCm != null && (
                <span>
                  <b>Ancho:</b> {f.logo.anchoCm} cm · <b>Alto:</b> {f.logo.altoCm} cm
                </span>
              )}
            </div>
          </div>
        ) : (
          <>
            {f.titulo}
            {f.posicion ? ` · ${f.posicion}` : ""}
          </>
        )}
      </td>
      <td>{f.sinPrecio ? "sin precio" : formatoMXN(f.unitario)}</td>
      <td>{n(f.piezas)}</td>
      <td>{formatoMXN(f.importe)}</td>
    </tr>
  );
}

/* EL LOGOTIPO EN GRANDE (la hoja abre un diálogo al tocar la miniatura). */
function VerLogotipo({
  logo,
  posicion,
  onCerrar,
}: {
  logo: LogoDeLaHoja;
  posicion: string | null;
  onCerrar: () => void;
}) {
  const cerrar = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cerrar.current?.focus();
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [onCerrar]);
  return (
    <div
      className="hoja-dialogo"
      role="dialog"
      aria-modal="true"
      aria-label={`Logotipo ${logo.nombre}`}
      onClick={onCerrar}
    >
      <div className="hoja-dialogo__caja" onClick={(e) => e.stopPropagation()}>
        <div className="hoja-dialogo__cabeza">
          <div>
            <span>{posicion ?? "Logotipo"}</span>
            <h5>{logo.nombre}</h5>
          </div>
          <button
            ref={cerrar}
            type="button"
            className="press"
            onClick={onCerrar}
            aria-label="Cerrar"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>
        <div className="hoja-dialogo__imagen">
          {logo.arteSrc ? (
            <img src={logo.arteSrc} alt={`Logotipo ${logo.nombre}`} />
          ) : (
            <ImageOff aria-hidden />
          )}
        </div>
        <dl className="hoja-dialogo__datos">
          <div>
            <dt>Estado</dt>
            <dd>{logo.estado}</dd>
          </div>
          <div>
            <dt>Clave</dt>
            <dd>{logo.clave ?? "Al digitalizar"}</dd>
          </div>
          <div>
            <dt>Hilos</dt>
            <dd>{logo.hilos.length ? logo.hilos.join(" · ") : "—"}</dd>
          </div>
          <div>
            <dt>Medida</dt>
            <dd>
              {logo.anchoCm != null && logo.altoCm != null
                ? `${logo.anchoCm} × ${logo.altoCm} cm`
                : "—"}
            </dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

/* NAVEGAR ENTRE PRENDAS (conserva lo del 2026-10-18: número y descripción
 * flotando al centro, en azul claro, con flecha izquierda y derecha). Ya no
 * mueve un carrusel: lleva a la prenda en la hoja y sigue a la que se ve. */
function Navegador({ variantes }: { variantes: VarianteDeLaHoja[] }) {
  const [activa, setActiva] = useState(0);
  const [desde, setDesde] = useState<"izq" | "der">("der");
  const total = variantes.length;
  /* LA QUE SE VE: la última cuyo inicio ya pasó la línea de arriba de la vista
   * (como el índice de una hoja larga). Escucha el scroll del contenedor del
   * momento (`.armazon__momento`) y el de la ventana. */
  useEffect(() => {
    const els = () =>
      variantes
        .map((v) =>
          document.querySelector<HTMLElement>(
            `[data-testid="cierre-prenda"][data-partida="${v.partida.id}"]`,
          ),
        )
        .filter((e): e is HTMLElement => !!e);
    const caja = document.querySelector<HTMLElement>(".armazon__momento");
    let cuadro = 0;
    const medir = () => {
      cuadro = 0;
      const lista = els();
      if (lista.length === 0) return;
      const arriba = (caja?.getBoundingClientRect().top ?? 0) + 160;
      let i = 0;
      lista.forEach((el, k) => {
        if (el.getBoundingClientRect().top <= arriba) i = k;
      });
      setActiva((a) => {
        if (a !== i) setDesde(i > a ? "der" : "izq");
        return i;
      });
    };
    const alMover = () => {
      if (!cuadro) cuadro = requestAnimationFrame(medir);
    };
    caja?.addEventListener("scroll", alMover, { passive: true });
    window.addEventListener("scroll", alMover, { passive: true });
    medir();
    return () => {
      caja?.removeEventListener("scroll", alMover);
      window.removeEventListener("scroll", alMover);
      if (cuadro) cancelAnimationFrame(cuadro);
    };
  }, [variantes]);
  const ir = (i: number) => {
    const d = Math.max(0, Math.min(total - 1, i));
    setDesde(d >= activa ? "der" : "izq");
    setActiva(d);
    const v = variantes[d]!;
    document
      .querySelector(`[data-testid="cierre-prenda"][data-partida="${v.partida.id}"]`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const v = variantes[activa]!;
  const tallas = v.tallas.map((t) => `${t.talla}×${t.cantidad}`).join(" · ");
  return (
    <nav
      aria-label="Prenda del pedido que se ve"
      className="sel-partida hoja-navegador"
      data-testid="mini-pedido"
    >
      <button
        type="button"
        className="sel-partida__flecha press"
        onClick={() => ir(activa - 1)}
        disabled={activa === 0}
        aria-label="Partida anterior"
        data-testid="carrusel-anterior"
      >
        <ChevronLeft className="size-7" aria-hidden />
      </button>
      <div
        key={v.partida.id}
        className="sel-partida__pastilla"
        data-desde={desde}
        data-testid="partida-visible"
        aria-live="polite"
        aria-label={`Partida ${activa + 1} de ${total}: ${v.partida.descripcion}, ${v.piezas} ${v.piezas === 1 ? "pieza" : "piezas"}`}
      >
        <span className="sel-partida__num" aria-hidden>
          {activa + 1}
        </span>
        <span className="sel-partida__texto" aria-hidden>
          <span className="sel-partida__desc">
            {v.partida.descripcion}
            {v.color !== "Sin color" ? ` · ${v.color}` : ""}
          </span>
          <span className="sel-partida__tallas">
            {tallas} ·{" "}
            <b>
              {v.piezas} {v.piezas === 1 ? "pza" : "pzas"}
            </b>{" "}
            · {activa + 1} de {total}
          </span>
        </span>
      </div>
      <button
        type="button"
        className="sel-partida__flecha press"
        onClick={() => ir(activa + 1)}
        disabled={activa >= total - 1}
        aria-label="Partida siguiente"
        data-testid="carrusel-siguiente"
      >
        <ChevronRight className="size-7" aria-hidden />
      </button>
    </nav>
  );
}
