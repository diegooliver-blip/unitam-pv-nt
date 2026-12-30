import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ImageOff, Minus, Pencil, Plus, Trash2, X } from "lucide-react";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import { medidaEnTexto as medidaCm } from "@/lib/medida-del-logotipo-cm";
import { AsiSeBordaCadaNombre } from "@/components/flujo/cierre/AsiSeBordaCadaNombre";
import { MiniDeTexto } from "@/components/flujo/cierre/MiniDePersonalizacion";
import { EditorDePartida } from "@/components/EditorDePartida";
import {
  AvisoDelCupoSuperFast,
  BotonSuperFastDeHoy,
  useRevisionSuperFast,
} from "@/components/flujo/BotonSuperFastDeHoy";
import { ZoomAlCursor } from "@/components/ZoomAlCursor";
import { BordadoCompuesto } from "@/components/flujo/paso3/BordadoCompuesto";
import { bordadosDeRenglon, partidasConBordado } from "@/lib/calculo";
import { formatoMXN } from "@/lib/datos-reales";
import { cargosDeDigitalizacion } from "@/lib/digitalizacion";
import { agenteDeLaSesion } from "@/lib/erp/identidad";
import { fotoDe, type FotoModelo } from "@/lib/fotos";
import {
  cuadraElResumen,
  hojaDelPedido,
  importesDelResumen,
  type FilaDePersonalizacion,
  type LogoDeLaHoja,
  type VarianteDeLaHoja,
} from "@/lib/hoja-del-pedido";
import { seRecortaLaManga } from "@/lib/manga-del-renglon";
import {
  previasPorGrupo,
  resumenDeGrupos,
  tieneGrupos,
} from "@/lib/personalizacion/grupos-de-piezas";
import { leyendaDeRestriccion } from "@/lib/bordado-para-todas";
import { usePedido } from "@/lib/pedido-erp";
import { listasParaElSelector } from "@/lib/edicion-pedido";
import { conLista } from "@/lib/precio-de-partida";

type ConListas = Parameters<typeof listasParaElSelector>[0];
import { presentacionDeCobro } from "@/lib/presentacion-de-cobro";
import { vistaDe } from "@/lib/regiones-de-bordado";
import { CuatroVistasDeLaPrenda } from "./CuatroVistasDeLaPrenda";
import { EstudioDeLaPrenda } from "./EstudioDeLaPrenda";
import { BotonPersonalizarPieza } from "@/components/personalizacion/BotonPersonalizarPieza";
import { BotonPersonalizarPartida, EstadoDelLogotipo } from "@/components/SeleccionBordado";
import { TEXTO_PERSONALIZAR_LOGOTIPO } from "@/lib/estado-del-logotipo";
import { CortarManga, QuitarPrenda } from "./DesglosePartidas";
import { LogotiposPorPrenda } from "./LogotiposPorPrenda";
import { HilosDeLaPrenda, QuitarBordados } from "./HilosDeLaPrenda";
import { AvisoHiloContraPrenda } from "@/components/flujo/paso3/AvisoHiloContraPrenda";
import { PersonalizacionesDeLaPrenda } from "./PersonalizacionesDeLaPrenda";
import { personalizacionesDelPedido } from "@/lib/personalizaciones-del-pedido";
import { arteConHilos, useArtesConHilos } from "@/lib/arte-con-hilos";
import "./hoja-del-pedido.css";
import "./recalibrar-prenda.css";
import { BotonRecalibrar, RecalibrarPrenda } from "./RecalibrarPrenda";
import { AgregarAlResumen } from "./AgregarAlResumen";
import { fuenteDeExistenciasDe } from "@/lib/agregar-en-el-resumen";
import { useArticuloDelErp } from "@/lib/erp/bridge-cliente";
import { PasoDeTienda, useSurtido } from "@/components/flujo/SurtidoPorTalla";
import { listaValida } from "@/lib/precios";
import type { Partida } from "@/lib/calculo";

/* Probador de telas (Diego, 2026-11-06): su código sólo baja al abrirlo. */
const ProbadorDeTelas = lazy(() =>
  import("@/components/probador/ProbadorDeTelas").then((m) => ({ default: m.ProbadorDeTelas })),
);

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

/** UNA SOLA IMAGEN: el frente de la prenda con sus bordados (Diego,
 *  2026-10-19). «Ampliar» abre las 4 vistas. */
function vistaFrontal(foto: FotoModelo | null): string[] {
  const vistas = foto?.vistas.map((x) => x[0]) ?? [];
  return [vistas.includes("Frente") ? "Frente" : (vistas[0] ?? "Frente")];
}

export function HojaDelPedido() {
  const {
    partidas,
    digitalizaciones: sueltas,
    folio,
    encabezado,
    opciones,
    totales,
    eliminarPartida,
    actualizarRenglon,
    actualizarPartida,
    setEncabezado,
  } = usePedido();
  const nota = useMemo(
    () =>
      presentacionDeCobro({
        partidas,
        opciones,
        totales,
        /* Con el bordado apagado no se cobran sus digitalizaciones: la nota
         * usa las mismas partidas que el total (`partidasConBordado`). */
        digitalizaciones: cargosDeDigitalizacion(
          partidasConBordado(partidas, opciones.incluirLogo),
          undefined,
          sueltas,
        ),
        sueltas,
      }),
    [partidas, opciones, totales, sueltas],
  );
  const { productos, resumen } = useMemo(() => hojaDelPedido(partidas, nota), [partidas, nota]);
  /* Las PERSONALIZACIONES del pedido (Diego, 2026-10-23). */
  const personalizaciones = useMemo(() => personalizacionesDelPedido(partidas), [partidas]);
  /* «Con IVA / Sin IVA» (Diego, 2026-11-06): SÓLO consulta en la hoja. No toca
   * el pedido: lo guardado y lo que viaja al ERP siguen con el IVA de la sucursal.
   * Sin IVA el total mostrado es el subtotal que ya calcula la hoja. */
  const [conIva, setConIva] = useState(true);
  /* Con Super Fast, ¿queda cupo hoy? (Diego, 2026-12-28). */
  const revisionSuperFast = useRevisionSuperFast();
  /* Los renglones del resumen siguen al interruptor (2026-11-24): con IVA cada
   * uno va con IVA y suman el total; sin IVA, como los trae la hoja. */
  const vista = importesDelResumen(resumen, conIva);
  const [vistasDe, setVistasDe] = useState<string | null>(null);
  /* La prenda abierta en la ventana del estudio (Diego, 2026-10-23). */
  /* «Personalizar esta prenda» abre DIRECTO la ventana del estudio, sin menú
   * de «¿a qué paso?» (Diego, 2026-11-14: «eso no lo quiero ahí»). Los pasos
   * se cambian tocando la tira del estudio (`TiraDeSubpasos`). */
  const [estudioDe, setEstudioDe] = useState<string | null>(null);
  /* La prenda en modo «Recalibrar» (Diego, 2026-12-16): una a la vez, en esta misma hoja. */
  const [recalibrarDe, setRecalibrarDe] = useState<string | null>(null);
  const [logoAbierto, setLogoAbierto] = useState<{
    logo: LogoDeLaHoja;
    posicion: string | null;
    sku?: string | null;
  } | null>(null);
  const abierta = partidas.find((x) => x.id === vistasDe) ?? null;
  const fotoAbierta = abierta ? fotoDe(abierta.modelo) : null;
  const editable = !folio;
  /** La prenda que «Eliminar prenda» está por quitar (se pregunta antes). */
  const [porEliminar, setPorEliminar] = useState<string | null>(null);
  /* La lista que comparten TODAS las prendas; "" si hay varias. */
  const listasUsadas = new Set(partidas.map((p) => p.lista));
  const listaComun = listasUsadas.size === 1 ? [...listasUsadas][0]! : "";
  const hoy = new Date().toLocaleDateString("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  return (
    <article className="hoja-pedido" aria-label="Hoja del pedido" data-testid="hoja-del-pedido">
      {estudioDe && editable && (
        <EstudioDeLaPrenda partidaId={estudioDe} onCerrar={() => setEstudioDe(null)} />
      )}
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
          sku={logoAbierto.sku ?? null}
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
          <dd>{agenteDeLaSesion()}</dd>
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
              const vistas = vistaFrontal(foto);
              const renglonConBordado =
                v.partida.renglones.find(
                  (r) => r.cantidad > 0 && bordadosDeRenglon(r).length > 0,
                ) ?? v.partida.renglones[0];
              const renglon = renglonConBordado
                ? { elecciones: renglonConBordado.elecciones, sku: renglonConBordado.sku }
                : { elecciones: {}, sku: v.partida.modelo };
              const conArte = v.personalizaciones.some((f) => f.logo?.arteSrc);
              /* GRUPOS DE PIEZAS (2026-12-09): una previa por cada
               * personalización distinta, rotulada con sus piezas y tallas. Una
               * sola previa haría creer que todas las piezas van igual, y esto
               * es lo que se firma. Sin grupos: [] y la previa de siempre. */
              const previas = previasPorGrupo(v.partida);
              /* «Recalibrar» mueve todo lo puesto en esta prenda, de todos sus grupos. */
              const paraRecalibrar = {
                elecciones:
                  previas.length > 0
                    ? (Object.assign(
                        {},
                        ...previas.map((g) => g.elecciones),
                      ) as typeof renglon.elecciones)
                    : renglon.elecciones,
                sku: previas[0]?.sku ?? renglon.sku,
              };
              return (
                <li
                  key={v.partida.id}
                  className="hoja-variante"
                  data-testid="cierre-prenda"
                  data-partida={v.partida.id}
                >
                  <div className="hoja-imagenes">
                    {foto && previas.length > 0 ? (
                      previas.map((g) => (
                        <figure
                          key={g.firma}
                          className="m-0 grid gap-1"
                          data-testid="hoja-previa-de-grupo"
                          data-piezas={g.piezas}
                        >
                          <figcaption className="text-xs font-semibold">
                            {g.rotulo}
                            <span className="font-normal text-muted-foreground"> · {g.que}</span>
                          </figcaption>
                          {vistas.map((vista) => (
                            <ZoomAlCursor
                              key={vista}
                              aria={`${v.partida.descripcion} ${v.color}, ${g.rotulo}, ${vista.toLowerCase()}: ver las 4 vistas`}
                              testId="abrir-cuatro-vistas"
                              className="hoja-imagen"
                              onAmpliar={() => setVistasDe(v.partida.id)}
                            >
                              <BordadoCompuesto
                                foto={foto}
                                vista={vista}
                                renglon={{ elecciones: g.elecciones, sku: g.sku }}
                                completa
                              />
                            </ZoomAlCursor>
                          ))}
                        </figure>
                      ))
                    ) : foto ? (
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
                    {/* Grupos de piezas (2026-12-09): qué lleva cada grupo de cada talla. */}
                    {v.partida.renglones.some(tieneGrupos) && (
                      <p
                        className="text-xs text-muted-foreground"
                        data-testid="hoja-resumen-de-grupos"
                      >
                        {resumenDeGrupos(v.partida)}
                      </p>
                    )}

                    <TablaDeTallas
                      v={v}
                      editable={editable}
                      onCantidad={(sku, cantidad) =>
                        actualizarRenglon(v.partida.id, sku, { cantidad })
                      }
                      onTienda={(sku, deTienda) =>
                        actualizarRenglon(v.partida.id, sku, { deTienda })
                      }
                    />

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
                              onVerLogo={(logo) =>
                                setLogoAbierto({
                                  logo,
                                  posicion: f.posicion,
                                  sku: v.partida.modelo,
                                })
                              }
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

                    {/* 2026-12-14 (orden de Diego) · con texto distinto por prenda,
                     * una miniatura bordada POR PIEZA, no sólo la del primer nombre. */}
                    <AsiSeBordaCadaNombre partida={v.partida} />

                    {/* 2026-10-23 · «Personalización N» o sus interruptores. */}
                    <PersonalizacionesDeLaPrenda
                      partida={v.partida}
                      lista={personalizaciones}
                      editable={editable}
                    />

                    {/* 2026-10-23 · Lo que «aplicar a todas» no puso aquí y
                     * por qué (`bordado-para-todas.ts`). Si todo se aplicó,
                     * no sale nada. */}
                    {v.partida.noAplicado && v.partida.noAplicado.length > 0 && (
                      <ul className="hoja-no-aplicado" data-testid="no-se-aplico">
                        {v.partida.noAplicado.map((x, i) => (
                          <li key={`${x.posicion}-${i}`}>{leyendaDeRestriccion(x)}</li>
                        ))}
                      </ul>
                    )}

                    {/* EL BOTÓN AZUL DEL CARRITO EN CADA FICHA (Diego,
                     * 2026-10-23): abre el estudio de ESTA prenda en ventana.
                     * Mismo nombre y misma línea de estado que en el carrito
                     * (Diego, 2026-11-30: un solo botón de logotipo). */}
                    {editable && (
                      <div className="hoja-personalizar">
                        <BotonPersonalizarPartida
                          texto={TEXTO_PERSONALIZAR_LOGOTIPO}
                          testId="hoja-personalizar-prenda"
                          onClick={() => setEstudioDe(v.partida.id)}
                        />
                        <EstadoDelLogotipo partida={v.partida} />
                        {/* Comentario 17 (2026-12-21): personalizar sólo algunas piezas. */}
                        <PersonalizarPiezaConExistencias
                          partida={v.partida}
                          onBordado={setEstudioDe}
                        />
                        {/* «ELIMINAR PRENDA» EN CADA FICHA (Diego, 2026-12-04): a la
                         * vista, no dentro de «Editar esta prenda». Quita la prenda
                         * y todo lo que se le personalizó; pregunta antes. */}
                        <button
                          type="button"
                          className="hoja-eliminar-prenda press"
                          data-testid="hoja-eliminar-prenda"
                          onClick={() => setPorEliminar(v.partida.id)}
                        >
                          <Trash2 aria-hidden className="size-4" />
                          Eliminar prenda
                        </button>
                      </div>
                    )}
                    {/* «RECALIBRAR» ESTA PRENDA (Diego, 2026-12-16): si el logotipo cayó mal
                     * en la foto de ESTE modelo, se corrige aquí con el dedo. Sólo mueve la
                     * vista previa (`ajustes-en-vivo.ts`): no toca el pedido ni la firma,
                     * por eso está también con el pedido ya levantado. */}
                    {foto && (
                      <div className="hoja-recalibrar">
                        <BotonRecalibrar
                          partida={v.partida.id}
                          renglon={paraRecalibrar}
                          onClick={() =>
                            setRecalibrarDe((x) => (x === v.partida.id ? null : v.partida.id))
                          }
                        />
                      </div>
                    )}
                    {foto && recalibrarDe === v.partida.id && (
                      <RecalibrarPrenda
                        partida={v.partida.id}
                        foto={foto}
                        renglon={paraRecalibrar}
                        onCerrar={() => setRecalibrarDe(null)}
                      />
                    )}
                    {/* 9-dic-2026 · hilo que se pierde sobre la prenda: sólo aviso. */}
                    <AvisoHiloContraPrenda partida={v.partida} />

                    {editable && (
                      <details className="hoja-editar" data-testid="cierre-prenda-editar">
                        <summary>
                          <Pencil aria-hidden className="size-3.5" />
                          Editar esta prenda
                          <span>
                            tallas, listas, logotipo de cada posición, color de hilo, manga
                          </span>
                        </summary>
                        <div className="hoja-editar__cuerpo">
                          <EditorDePartida partida={v.partida} />
                          {seRecortaLaManga(v.partida.modelo) && (
                            <CortarManga partida={v.partida} />
                          )}
                          <LogotiposPorPrenda partida={v.partida} />
                          {/* Comentario 20: cada bordado (logo o texto) con su «Quitar». */}
                          <QuitarBordados partida={v.partida} />
                          <HilosDeLaPrenda partida={v.partida} />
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

      {(() => {
        const p = porEliminar ? partidas.find((x) => x.id === porEliminar) : undefined;
        if (!p || !editable) return null;
        const piezas = p.renglones.reduce((s, r) => s + r.cantidad, 0);
        const bordados = p.renglones.reduce((s, r) => s + bordadosDeRenglon(r).length, 0);
        return (
          <ConfirmarAccion
            titulo={`¿Eliminar ${p.descripcion} del pedido?`}
            detalle={`Se quita la prenda completa (${piezas} ${piezas === 1 ? "pieza" : "piezas"})${
              bordados > 0 ? " y todo lo que se le personalizó (logotipos y textos)" : ""
            }. Las demás prendas se quedan igual.`}
            seguro="Conservar la prenda"
            destruir="Eliminar prenda"
            testId="hoja-confirmar-eliminar-prenda"
            seguroTestId="hoja-confirmar-eliminar-prenda-no"
            destruirTestId="hoja-confirmar-eliminar-prenda-si"
            onCancelar={() => setPorEliminar(null)}
            onConfirmar={() => {
              eliminarPartida(p.id);
              setPorEliminar(null);
            }}
          />
        );
      })()}

      {/* «AGREGAR» DESDE EL RESUMEN (comentario 6 de sucursal, 2026-12-21): una
       * prenda o una digitalización sin salir de la hoja. Lo ya capturado no se
       * mueve; la franja dice qué cambió y deja deshacerlo. */}
      {editable && <AgregarAlResumen onAbrirEstudio={setEstudioDe} />}

      {/* ── RESUMEN DEL PEDIDO (la tabla final de la hoja) ─────── */}
      <section
        className="hoja-resumen"
        aria-labelledby="hoja-resumen-titulo"
        data-testid="hoja-resumen"
      >
        <h4 id="hoja-resumen-titulo">Resumen del pedido</h4>
        <div className="hoja-resumen__iva">
          <div className="hoja-resumen__iva-opciones" role="group" aria-label="Ver el total">
            <button
              type="button"
              aria-pressed={conIva}
              data-testid="hoja-con-iva"
              onClick={() => setConIva(true)}
            >
              Con IVA
            </button>
            <button
              type="button"
              aria-pressed={!conIva}
              data-testid="hoja-sin-iva"
              onClick={() => setConIva(false)}
            >
              Sin IVA
            </button>
          </div>
          <p className="hoja-resumen__nota">Sólo para consulta; el pedido se registra con IVA.</p>
        </div>
        {/* SUPER FAST y LISTA PARA TODO (Diego, 2026-11-24): viven aquí, en la
         * hoja final, y aplican al PEDIDO. El Fast suma +$40 por logotipo y
         * +$50 por digitalización (con IVA; `cargoFastDelPedido`); la lista se
         * aplica a todas las prendas y luego cada una se edita como siempre. */}
        <div className="hoja-resumen__ajustes" data-testid="hoja-ajustes-del-pedido">
          <label className="hoja-resumen__fast">
            <input
              type="checkbox"
              data-testid="hoja-pedido-fast"
              checked={partidas.some((p) => p.express)}
              disabled={!editable || partidas.length === 0}
              onChange={(ev) => {
                const activo = ev.target.checked;
                for (const p of partidas) actualizarPartida(p.id, { express: activo });
              }}
            />
            <span>
              <strong>Super Fast</strong>
              <small>+$40 por logotipo · +$50 por digitalización (IVA incluido)</small>
            </span>
          </label>
          {/* Cuánto Super Fast queda hoy en el país (Diego, 2026-12-28). */}
          <BotonSuperFastDeHoy donde="hoja" />
          <label className="hoja-resumen__lista">
            <span>Lista de precios para todo</span>
            <select
              data-testid="hoja-lista-para-todo"
              value={listaComun}
              disabled={!editable || partidas.length === 0}
              onChange={(ev) => {
                const l = ev.target.value;
                setEncabezado({ lista: l });
                /* Aunque la del encabezado ya fuera ésa: TODAS las prendas. */
                for (const p of partidas) actualizarPartida(p.id, conLista([p], l)[0]!);
              }}
            >
              {listaComun === "" && (
                <option value="" disabled>
                  Varias listas
                </option>
              )}
              {[
                ...new Set([encabezado.lista, ...listasParaElSelector(encabezado as ConListas)]),
              ].map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        </div>
        <AvisoDelCupoSuperFast revision={revisionSuperFast} />
        <table className="hoja-tabla hoja-tabla--resumen">
          <thead>
            <tr>
              <th>Concepto</th>
              <th>Cantidad</th>
              <th data-testid="hoja-columna-importe">
                {conIva ? "Importe con IVA" : "Importe sin IVA"}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Prendas</td>
              <td>{n(resumen.prendas.piezas)}</td>
              <td>{formatoMXN(vista.prendas.importe)}</td>
            </tr>
            <tr>
              <td>Personalizaciones</td>
              <td />
              <td>{formatoMXN(vista.personalizaciones)}</td>
            </tr>
            <tr className="hoja-resumen__hijo">
              <td>Total de logotipos</td>
              <td>{n(resumen.logos.piezas)}</td>
              <td>{formatoMXN(vista.logos.importe)}</td>
            </tr>
            {/* El Fast, a la vista junto a los logotipos (2026-11-24, vuelta 2):
             * antes el total subía $40 y el desglose no decía dónde. */}
            {resumen.fast && vista.fast && (
              <tr className="hoja-resumen__hijo" data-testid="hoja-renglon-fast">
                <td>
                  Super Fast · {n(resumen.fast.logotipos)}{" "}
                  {resumen.fast.logotipos === 1 ? "logotipo" : "logotipos"}
                  {resumen.fast.digitalizaciones > 0 &&
                    ` · ${n(resumen.fast.digitalizaciones)} ${
                      resumen.fast.digitalizaciones === 1 ? "digitalización" : "digitalizaciones"
                    }`}
                </td>
                <td />
                <td>+{formatoMXN(vista.fast.importe)}</td>
              </tr>
            )}
            <tr className="hoja-resumen__hijo">
              <td>Total de textos</td>
              <td>{n(resumen.textos.piezas)}</td>
              <td>{formatoMXN(vista.textos.importe)}</td>
            </tr>
            {resumen.cintas.importe > 0 && (
              <tr className="hoja-resumen__hijo">
                <td>Total de cintas</td>
                <td>—</td>
                <td>{formatoMXN(vista.cintas.importe)}</td>
              </tr>
            )}
            {resumen.cargosDePrenda.importe > 0 && (
              <tr>
                <td>Cargos de prenda (manga)</td>
                <td />
                <td>{formatoMXN(vista.cargosDePrenda.importe)}</td>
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
              <td>{formatoMXN(vista.digitalizaciones.importe)}</td>
            </tr>
            {vista.otros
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
              <th>{conIva ? "Subtotal sin IVA" : "Subtotal"}</th>
              <td />
              <td data-testid="hoja-subtotal">{formatoMXN(resumen.subtotal)}</td>
            </tr>
            {conIva && (
              <tr>
                <th>{resumen.etiquetaIva}</th>
                <td />
                <td>{formatoMXN(resumen.iva)}</td>
              </tr>
            )}
            <tr className="hoja-resumen__total">
              <th>{conIva ? "Total" : "Total sin IVA"}</th>
              <td />
              <td data-testid="hoja-total">
                {formatoMXN(conIva ? resumen.total : resumen.subtotal)}
              </td>
            </tr>
            {/* Anticipo y saldo se calculan sobre el total con IVA: sólo ahí. */}
            {conIva && resumen.anticipo && (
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

/* «PERSONALIZAR PIEZA» CON LA EXISTENCIA VIVA (2026-12-21): la misma fuente
 * que la ficha y el editor (`/erp/articulo` + `estadoDeCapturaDeTalla`). Sin ERP
 * en vivo no se pasa nada y la ventana lo dice («sin verificar»). */
function PersonalizarPiezaConExistencias({
  partida,
  onBordado,
}: {
  partida: Partida;
  onBordado: (partidaId: string) => void;
}) {
  const articulo = useArticuloDelErp(partida.modelo).r?.datos ?? null;
  const existencia = useMemo(
    () => fuenteDeExistenciasDe(partida.modelo, articulo, listaValida(partida.lista)),
    [partida.modelo, partida.lista, articulo],
  );
  return <BotonPersonalizarPieza partida={partida} onBordado={onBordado} existencia={existencia} />;
}

/* LAS TALLAS Y DE DÓNDE SALEN (Diego, 2026-12-30: «en el resumen del pedido
 * estaría bien que se pudiera integrar también»). «De tienda» y «De almacén» usan la misma regla
 * que la ficha y que el pedido al ERP (`lib/surtido.ts`). */
function TablaDeTallas({
  v,
  editable,
  onCantidad,
  onTienda,
}: {
  v: VarianteDeLaHoja;
  editable: boolean;
  onCantidad: (sku: string, n: number) => void;
  onTienda: (sku: string, n: number) => void;
}) {
  const { filas, cargando, conErp } = useSurtido(v.partida);
  const de = (sku: string) => filas.find((f) => f.sku === sku);
  const tienda = filas.reduce((a, f) => a + f.tienda, 0);
  const bordadas = filas.reduce((a, f) => a + f.porBordado, 0);
  /* Ya levantado, la existencia de hoy no dice de dónde salió: sólo se enseña
   * lo que se eligió. */
  const seSabe = editable ? conErp : filas.every((f) => f.elegido != null);
  return (
    <>
      <div className="hoja-tallas__marco">
        <table className="hoja-tabla hoja-tabla--tallas" data-testid="hoja-tallas">
          <thead>
            <tr>
              <th>Talla</th>
              <th>Precio unitario</th>
              <th>Cantidad</th>
              <th>De tienda</th>
              <th>De almacén</th>
              <th>Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {v.tallas.map((t) => {
              const f = de(t.sku);
              return (
                <tr key={t.sku}>
                  <td>{t.talla}</td>
                  <td>{formatoMXN(t.unitario)}</td>
                  <td>
                    {editable ? (
                      <Cantidad
                        valor={t.cantidad}
                        talla={t.talla}
                        onCambiar={(c) => onCantidad(t.sku, c)}
                      />
                    ) : (
                      n(t.cantidad)
                    )}
                  </td>
                  <td data-testid="hoja-de-tienda">
                    {!f || !seSabe ? (
                      "—"
                    ) : editable && f.max > f.min ? (
                      <PasoDeTienda
                        talla={t.talla}
                        tienda={f.tienda}
                        min={f.min}
                        max={f.max}
                        onCambiar={(x) => onTienda(t.sku, x)}
                      />
                    ) : (
                      n(f.tienda)
                    )}
                  </td>
                  <td data-testid="hoja-de-almacen">{f && seSabe ? n(f.almacen) : "—"}</td>
                  <td>{formatoMXN(t.subtotal)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={2}>Subtotal de prendas</th>
              <td>{n(v.piezas)}</td>
              <td>{seSabe ? n(tienda) : "—"}</td>
              <td>{seSabe ? n(v.piezas - tienda) : "—"}</td>
              <td>{formatoMXN(v.subtotalPrendas)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {editable && (bordadas > 0 || (!conErp && !cargando)) && (
        <p className="hoja-surtido__nota" data-testid="hoja-surtido-nota">
          {bordadas > 0
            ? "Lo que lleva bordado o cinta sale completo de almacén."
            : "El ERP no contestó cuántas hay en tienda; lo que no se eligió sale de almacén."}
        </p>
      )}
    </>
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
  useArtesConHilos();
  const mini = f.logo ? arteConHilos(f.logo.arteSrc, f.logo.mapa) : null;
  /* RESPALDO DE LA MINIATURA (v46 · A3): si la imagen no llega (logotipo del
   * catálogo del NT sin foto), la celda dice su clave en vez de quedar vacía. */
  const [noCargo, setNoCargo] = useState(false);
  const respaldo = f.logo?.clave || f.logo?.nombre || null;
  return (
    <tr data-tipo={f.tipo}>
      <td>
        {f.logo ? (
          /* SÓLO LA MINIATURA (Diego, 2026-10-19): la descripción del logotipo
           * (estado, clave, hilos, medidas, posición) amontonaba la hoja; al
           * tocarla se abre en grande con sus datos. */
          <button
            type="button"
            className="hoja-logo__mini press"
            onClick={() => onVerLogo(f.logo!)}
            aria-label={`Ver el logotipo ${f.logo.nombre}${f.posicion ? `, ${f.posicion}` : ""}, en grande`}
            title={f.posicion ?? undefined}
          >
            {mini && !noCargo ? (
              <img
                src={mini}
                alt=""
                loading="lazy"
                data-testid="hoja-logo-mini"
                onError={() => setNoCargo(true)}
              />
            ) : respaldo ? (
              <span className="text-[12px] font-bold" data-testid="hoja-logo-clave">
                {respaldo}
              </span>
            ) : (
              <ImageOff aria-hidden className="size-4" />
            )}
          </button>
        ) : f.texto && f.texto.texto.trim() ? (
          /* MINI DEL TEXTO (Diego, 2026-10-28 / 2026-11-14), al nivel de la
           * del logotipo: el texto dibujado con su letra, renglones y hilo. */
          <>
            <MiniDeTexto texto={f.texto} posicion={f.posicion} />
            {f.claveDeTexto && (
              <small className="block text-muted-foreground" data-testid="hoja-clave-texto">
                {f.claveDeTexto}
              </small>
            )}
          </>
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
/* PROBADOR DE TELAS APAGADO PARA EL MOSTRADOR (2026-11-06). La vista completa
 * ya pasa; el acercamiento todavía no se ve como foto y no se presenta así.
 * Se enciende sólo para revisión interna: localStorage «unitam:probador» = "1"
 * (lo pone la e2e v71). Al darlo por bueno, esto regresa `true`. */
function probadorEncendido(): boolean {
  try {
    return globalThis.localStorage?.getItem("unitam:probador") === "1";
  } catch {
    return false;
  }
}

function VerLogotipo({
  logo,
  posicion,
  sku,
  onCerrar,
}: {
  logo: LogoDeLaHoja;
  posicion: string | null;
  /** SKU de la prenda de esa fila: su tela abre primero en el probador. */
  sku: string | null;
  onCerrar: () => void;
}) {
  const cerrar = useRef<HTMLButtonElement>(null);
  const [probando, setProbando] = useState(false);
  useArtesConHilos();
  const grande = arteConHilos(logo.arteSrc, logo.mapa);
  const probadorVisible = useMemo(probadorEncendido, []);
  useEffect(() => {
    cerrar.current?.focus();
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && !probando && onCerrar();
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [onCerrar, probando]);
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
          {grande ? <img src={grande} alt={`Logotipo ${logo.nombre}`} /> : <ImageOff aria-hidden />}
        </div>
        {grande && probadorVisible && (
          <button
            type="button"
            className="press hoja-dialogo__probar"
            onClick={() => setProbando(true)}
            data-testid="ver-en-otras-telas"
          >
            Verlo en otras telas
          </button>
        )}
        {probando && grande && (
          <Suspense fallback={null}>
            <ProbadorDeTelas
              arteSrc={grande}
              nombre={logo.nombre}
              anchoCm={logo.anchoCm}
              altoCm={logo.altoCm}
              skuPrenda={sku}
              onCerrar={() => setProbando(false)}
            />
          </Suspense>
        )}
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
                ? medidaCm({ ancho: logo.anchoCm, largo: logo.altoCm })
                : "—"}
            </dd>
          </div>
          {/* La clave de tamaño que se cobra, igual que el menú del estudio y
           * el PDF (2026-12-21). Sin clave en el catálogo, no se inventa. */}
          <div>
            <dt>Clave de tamaño</dt>
            <dd data-testid="hoja-logo-clave-de-tamano">{logo.claveDeTamano || "—"}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}
