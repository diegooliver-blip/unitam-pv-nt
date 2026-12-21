import { FichasDeDigitalizacion } from "@/components/flujo/DigitalizacionDelCatalogo";
import { recodificacionesDelPedido, textoDelCargo } from "@/lib/erp/recodificacion";
import { marcadasSinBordado, tieneBordadoDefinido } from "@/lib/bordado-para-todas";
import { MarcaDemo } from "@/components/MarcaDemo";
import {
  ArrowRight,
  ChevronDown,
  ImageOff,
  Palette,
  Plus,
  Ruler,
  ShoppingCart,
  Sparkles,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import {
  bordadosDeRenglon,
  costoBordadoDe,
  importeDe,
  importeDeRenglon,
  partidasConBordado,
  piezasDe,
  recodificacionesConPrecio,
  subtotalPrendasDe,
} from "@/lib/calculo";
import {
  renglonesPorGrupo,
  resumenDeGrupos,
  tieneGrupos,
} from "@/lib/personalizacion/grupos-de-piezas";
import {
  BordadoParaTodas,
  BotonEditarLogotipoNuevo,
  BotonPersonalizarElBordado,
  BordadoDeLaPartida,
} from "@/components/SeleccionBordado";
import { fotoDe } from "@/lib/fotos";
import {
  CLAVE_ARTE_DEL_CLIENTE,
  esArteIncrustado,
  nombreDeLogo,
  urlArteLogo,
} from "@/lib/logos-norte-url";
import { useSalida } from "@/lib/motion";
import "./flujo/catalogo-alta-costura.css";
import { usePedido } from "@/lib/pedido-erp";
import { formatoMXN } from "@/lib/precios";
import { SobreLaPantalla } from "@/components/SobreLaPantalla";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import { EditorDePartida } from "@/components/EditorDePartida";
import { useEffect, useState } from "react";
import "@/components/flujo/prendas-tela.css";
import "./carrito-tabla.css";
import { EstadoVacio } from "./estados/EstadoVacio";
import { TEXTOS } from "@/lib/textos";
import { pedirEnElEstudio, type IntencionDelEstudio } from "@/lib/intencion-del-estudio";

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
 * partida). La digitalización es una vez por logotipo + técnica + tamaño en
 * todo el pedido y va en «Cargos», por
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
  const {
    partidas,
    digitalizaciones,
    totales,
    opciones,
    eliminarPartida,
    folio,
    vaciarPartidas,
    deshacer,
  } = usePedido();
  /* «Vaciar carrito» (Diego, 2026-11-24): «Deshacer» unos segundos. Desde la
   * bitácora del 4-dic-2026 (NV-8: se tocó por error y hubo que elegir todo
   * otra vez) ANTES se pide confirmación; el «Deshacer» se conserva. */
  const [vaciado, setVaciado] = useState(false);
  const [confirmarVaciar, setConfirmarVaciar] = useState(false);
  useEffect(() => {
    if (!vaciado) return;
    const t = setTimeout(() => setVaciado(false), 6000);
    return () => clearTimeout(t);
  }, [vaciado]);
  const faltanBordado = marcadasSinBordado(partidas).length;
  /* v46 · hallazgo 8: con prendas y CERO logotipos, lo siguiente del pedido es
   * personalizar, no cobrar. «Personalizar logotipo» sube al pie (siempre a la
   * vista) como el único azul; «Pagar ahora» queda secundario con «Sin bordado». */
  const sinNingunLogotipo = partidas.length > 0 && !partidas.some(tieneBordadoDefinido);
  /* La hoja vive lo que dura su animación de salida, igual que la ficha de
   * producto: sin esto, cerrar es un corte seco. */
  const { montado, saliendo } = useSalida(abierto);
  /* La partida que se va a quitar. SIEMPRE se pregunta (Diego, 2026-10-16:
   * «dobles verificaciones antes de borrar algo por error… para TODO el
   * website»): antes sólo la que traía bordado, pero una sin bordado también
   * lleva tallas y cantidades capturadas que un toque de más tiraba. */
  const [porQuitar, setPorQuitar] = useState<{
    id: string;
    descripcion: string;
    bordados: number;
    piezas: number;
  } | null>(null);

  /* TARJETAS + RESUMEN FIJO (Diego, 2026-12-14; sustituye la tabla del 9-dic):
   * una tarjeta por prenda. Las piezas por talla se cambian en la tarjeta; lo
   * demás de la edición (agregar o quitar talla, modelo/color, listas) se
   * despliega con «Más opciones». Lo que la colaboradora abra o cierre a mano
   * se respeta. */
  const [plegado, setPlegado] = useState<Record<string, boolean>>({});
  /* TARJETAS (Diego, 2026-12-14): lo secundario nace plegado; con UNA sola
   * prenda sobra lugar y nace abierto. */
  const abiertaPorOmision = partidas.length <= 1;
  /* «Tamaño e hilos»: el menú de una prenda a la vez. Tamaño e hilos se cambian
   * con los controles del estudio, que se abre EN esa prenda con el recado de
   * qué se quiere cambiar (`intencion-del-estudio.ts`). */
  const [menuDe, setMenuDe] = useState<string | null>(null);
  const editarBordado = (partidaId: string, que: IntencionDelEstudio["que"]) => {
    setMenuDe(null);
    if (!onPersonalizar) return;
    pedirEnElEstudio({ partidaId, que });
    onCerrar();
    onPersonalizar(partidaId);
  };
  /* Quitar con colapso suave: la fila se cierra y LUEGO sale del pedido. Con
   * movimiento reducido sale al instante. */
  const [saliendoId, setSaliendoId] = useState<string | null>(null);
  const quitarConColapso = (id: string) => {
    const quieto =
      typeof window === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (quieto) {
      eliminarPartida(id);
      return;
    }
    setSaliendoId(id);
    window.setTimeout(() => {
      eliminarPartida(id);
      setSaliendoId(null);
    }, 280);
  };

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
        /* CENTRADO (sucursal, 2026-12-21): el pedido ya no sube pegado al borde
         * de abajo; es un panel al centro de la pantalla, con su medida en
         * `carrito-tabla.css` y el desplazamiento por dentro. */
        className={`prendas-velo carrito-velo fixed inset-0 z-[70] flex items-center justify-center ${
          saliendo ? "backdrop-out pointer-events-none" : "backdrop-in"
        }`}
        /* El fondo cierra. Es el gesto que ya se aprendió con la ficha de
         * producto, y asomarse al carrito no tiene nada que confirmar. */
        onClick={onCerrar}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={TEXTOS.pedido.nombre}
          data-testid="panel-del-pedido"
          onClick={(ev) => ev.stopPropagation()}
          className={`prendas-hoja flex flex-col overflow-hidden carrito-hoja carrito-tabla vidrio-menu ${
            saliendo ? "sheet-down" : "sheet-up"
          }`}
        >
          <header className="flex shrink-0 items-center gap-2.5 border-b border-dashed border-[var(--tela-papel-borde)] px-5 py-2">
            <ShoppingCart className="size-5 shrink-0 text-[var(--tela-azure)]" />
            <h2 className="prendas-hoja__titulo text-xl">{TEXTOS.pedido.nombre}</h2>
            {totales.prendas > 0 && (
              /* La cuenta voltea al cambiar (sólo opacidad y desplazamiento). */
              <span
                key={`${totales.partidas}-${totales.prendas}`}
                className="flip-num rounded-full bg-[var(--tela-navy)] px-2.5 py-0.5 text-xs font-bold tabular-nums text-white"
              >
                {/* NV-7 (bitácora 4-dic-2026): el «1» solo no decía qué contaba. */}
                {totales.partidas} {totales.partidas === 1 ? "prenda" : "prendas"} ·{" "}
                {totales.prendas} {totales.prendas === 1 ? "pza" : "pzas"}
              </span>
            )}
            {partidas.length > 0 && !folio && (
              <button
                type="button"
                data-testid="vaciar-carrito"
                onClick={() => setConfirmarVaciar(true)}
                className="ml-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[var(--tela-papel-borde)] px-3.5 text-sm font-semibold text-destructive hover:bg-destructive/5"
              >
                <Trash2 className="size-4" aria-hidden /> {TEXTOS.pedido.vaciar}
              </button>
            )}
            <button
              type="button"
              onClick={onCerrar}
              aria-label={TEXTOS.pedido.cerrar}
              data-testid="cerrar-pedido"
              className={`prendas-flecha shrink-0 ${partidas.length > 0 && !folio ? "" : "ml-auto"}`}
              style={{ width: 44, height: 44 }}
            >
              <X className="size-5" />
            </button>
          </header>

          {confirmarVaciar && (
            <ConfirmarAccion
              testId="confirmar-vaciar-pedido"
              titulo={`¿Vaciar el pedido? Se quitan ${totales.partidas === 1 ? "la prenda" : `las ${totales.partidas} prendas`} con sus tallas y bordados`}
              detalle="Habría que elegir todo otra vez. Justo después aparece «Deshacer» unos segundos, por si fue un error."
              seguro="No, dejarlo como está"
              destruir="Sí, vaciar el pedido"
              seguroTestId="vaciar-pedido-cancelar"
              destruirTestId="vaciar-pedido-confirmar"
              onCancelar={() => setConfirmarVaciar(false)}
              onConfirmar={() => {
                setConfirmarVaciar(false);
                vaciarPartidas();
                setVaciado(true);
              }}
            />
          )}
          {vaciado && (
            <div
              role="status"
              data-testid="carrito-vaciado"
              className="mov-entra mx-4 mt-3 flex items-center gap-3 rounded-2xl bg-[var(--tela-navy)] px-4 py-2.5 text-sm text-white"
            >
              <span className="flex-1">{TEXTOS.pedido.vaciado}</span>
              <button
                type="button"
                data-testid="deshacer-vaciar"
                onClick={() => {
                  deshacer();
                  setVaciado(false);
                }}
                className="min-h-[40px] rounded-full bg-white px-4 font-bold text-[var(--tela-navy)]"
              >
                Deshacer
              </button>
            </div>
          )}
          <div
            className="carrito-plano"
            data-con-resumen={partidas.length > 0 || digitalizaciones.length > 0 ? "si" : undefined}
          >
            <div className="carrito-tabla__cuerpo min-h-0 overflow-x-hidden overflow-y-auto">
              {partidas.length === 0 && digitalizaciones.length === 0 ? (
                /* VACÍO QUE DICE QUÉ HACER. Un carrito en blanco con "no hay
                 * nada" deja a quien atiende preguntándose si se le borró algo. */
                <div className="px-4 py-3">
                  <EstadoVacio
                    icono={ShoppingCart}
                    titulo={TEXTOS.pedido.vacioTitulo}
                    detalle="Elige una prenda del catálogo y marca cuántas piezas lleva cada talla."
                    accion={{ texto: "Ir al catálogo", onClick: onCerrar }}
                  />
                </div>
              ) : (
                <>
                  {partidas.length > 0 && !folio && (
                    <p className="carrito-lista__nota">Precio por pieza, más IVA</p>
                  )}
                  <ul className="carrito-tabla__lista">
                    {partidas.map((p, i) => {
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
                      let llevaLogotipo = false;
                      /* Con grupos de piezas (9-dic-2026) cada grupo cuenta SUS piezas. */
                      for (const r of renglonesPorGrupo(conPiezas)) {
                        for (const e of bordadosDeRenglon(r)) {
                          const texto = e.modo === "texto";
                          if (!texto) llevaLogotipo = true;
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
                      const abierta = !folio && !(plegado[p.id] ?? !abiertaPorOmision);
                      const importe = formatoMXN(importeDe(p, opciones));
                      const conMenuDeBordado = !folio && !!onPersonalizar && bordados.size > 0;
                      const menuAbierto = conMenuDeBordado && menuDe === p.id;

                      return (
                        <li
                          key={p.id}
                          data-testid="carrito-partida"
                          data-partida={p.id}
                          data-abierta={abierta ? "si" : undefined}
                          data-saliendo={saliendoId === p.id ? "si" : undefined}
                          className="carrito-fila mov-entra"
                          style={{ "--mov-i": Math.min(i, 12) } as React.CSSProperties}
                        >
                          <div className="carrito-fila__cuerpo">
                            <span className="carrito-fila__foto">
                              {foto ? (
                                <img
                                  src={foto.mini}
                                  alt=""
                                  loading="lazy"
                                  className="carrito-renglon__foto"
                                />
                              ) : (
                                <span className="carrito-fila__sin-foto">
                                  <ImageOff className="size-5 text-muted-foreground" />
                                </span>
                              )}
                            </span>

                            <div className="carrito-fila__centro">
                              {/* Dos renglones: nombre e importe; datos y desglose. El
                               * desglose va abajo para no robarle ancho al nombre. */}
                              <div className="carrito-fila__cabeza">
                                <div className="carrito-fila__linea">
                                  {/* Una línea con elipsis; completo en `title`. */}
                                  <p className="carrito-fila__nombre" title={p.descripcion}>
                                    {p.descripcion}
                                  </p>
                                  {/* La cifra «rueda» al cambiar: la llave la monta de nuevo. */}
                                  <p
                                    key={importe}
                                    className="carrito-renglon__importe carrito-fila__importe carrito-rueda tabular-nums"
                                  >
                                    {importe}
                                  </p>
                                </div>
                                <div className="carrito-fila__linea">
                                  <p className="carrito-fila__datos">
                                    <span className="carrito-renglon__clave font-mono font-bold">
                                      {p.modelo}
                                    </span>
                                    {/* Sin color no se dice nada (Diego, 2026-10-16). */}
                                    {" · "}
                                    {p.color ? `${p.color} · ` : ""}lista {p.lista} · {piezasDe(p)}{" "}
                                    {piezasDe(p) === 1 ? "pza" : "pzas"}
                                    {p.express && (
                                      <span className="carrito-fila__fast">
                                        <Zap className="size-3" aria-hidden /> Super Fast
                                      </span>
                                    )}
                                  </p>
                                  {/* El desglose sólo cuando dice algo que el importe
                                   * no: sin bordado ni cargos repetiría la misma cifra. */}
                                  {formatoMXN(subtotalPrendasDe(p)) !== importe && (
                                    <p className="carrito-fila__desglose tabular-nums">
                                      prendas {formatoMXN(subtotalPrendasDe(p))}
                                      {opciones.incluirLogo && costoBordadoDe(p) > 0 && (
                                        <> · bordado {formatoMXN(costoBordadoDe(p))}</>
                                      )}
                                    </p>
                                  )}
                                </div>
                                {/* Grupos de piezas (2026-12-09): sólo si la prenda los tiene. */}
                                {p.renglones.some(tieneGrupos) && (
                                  <p
                                    className="carrito-fila__datos"
                                    data-testid="carrito-resumen-de-grupos"
                                    title={resumenDeGrupos(p)}
                                  >
                                    {resumenDeGrupos(p)}
                                  </p>
                                )}
                              </div>

                              {/* 7-C · sin folio, cada línea se edita aquí mismo. */}
                              {!folio && <EditorDePartida partida={p} conImporte />}
                              {folio && (
                                <ul className="carrito-fila__tallas-fijas tabular-nums">
                                  {conPiezas.map((r) => (
                                    /* Las mismas cuatro columnas del pedido editable. */
                                    <li key={r.sku} className="ep-talla">
                                      <span className="ep-talla__nombre">{r.talla}</span>
                                      <span className="ep-cant" data-piezas={r.cantidad}>
                                        {r.cantidad}
                                      </span>
                                      <span className="ep-precio">
                                        {formatoMXN(r.precio)} c/u
                                        {r.recorte ? " · recorte a manga corta" : ""}
                                      </span>
                                      <span className="ep-importe" data-testid="importe-de-talla">
                                        {formatoMXN(importeDeRenglon(r))}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              )}

                              <div className="carrito-fila__pie">
                                <div className="carrito-fila__bordado min-w-0">
                                  {bordados.size > 0 && (
                                    <ul
                                      aria-label="Bordados de la prenda"
                                      className="carrito-fila__bordados"
                                    >
                                      {[...bordados].map(([llave, b]) => (
                                        <li
                                          key={llave}
                                          className="flex min-w-0 items-center gap-1.5"
                                        >
                                          {b.mini ? (
                                            <img
                                              src={b.mini}
                                              alt=""
                                              loading="lazy"
                                              onError={(ev) => {
                                                ev.currentTarget.style.display = "none";
                                              }}
                                              className="size-6 shrink-0 rounded border border-border bg-card object-contain"
                                            />
                                          ) : (
                                            <Sparkles className="size-3.5 shrink-0" aria-hidden />
                                          )}
                                          <span className="truncate">
                                            {b.nombre} ({b.pzas} {b.pzas === 1 ? "pza" : "pzas"})
                                          </span>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                  <BordadoDeLaPartida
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

                                {/* Un pedido confirmado ya no se edita desde aquí:
                                 * tiene folio y su corrección es otra ruta del ERP. */}
                                <div className="carrito-fila__acciones">
                                  {conMenuDeBordado && (
                                    /* «Tamaño e hilos» (Diego, 2026-12-14): tamaño e
                                     * hilos siempre a la mano, escondidos tras un botón. */
                                    <button
                                      type="button"
                                      aria-expanded={menuAbierto}
                                      aria-controls={`editar-bordado-${p.id}`}
                                      data-testid="carrito-editar-bordado"
                                      onClick={() => setMenuDe(menuAbierto ? null : p.id)}
                                      className="carrito-fila__boton carrito-fila__boton--texto"
                                    >
                                      <Sparkles className="size-4" aria-hidden />
                                      Tamaño e hilos
                                      <ChevronDown
                                        className="carrito-fila__giro size-4"
                                        aria-hidden
                                      />
                                    </button>
                                  )}
                                  {!folio && (
                                    <>
                                      <button
                                        type="button"
                                        aria-expanded={abierta}
                                        aria-label={`Más opciones de ${p.descripcion}: tallas, color y listas`}
                                        data-testid="carrito-mas-opciones"
                                        onClick={() =>
                                          setPlegado((v) => ({ ...v, [p.id]: abierta }))
                                        }
                                        className="carrito-fila__boton carrito-fila__boton--texto"
                                      >
                                        Más opciones
                                        <ChevronDown
                                          className="carrito-fila__giro size-4"
                                          aria-hidden
                                        />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const bordados = p.renglones.reduce(
                                            (n, r) => n + bordadosDeRenglon(r).length,
                                            0,
                                          );
                                          const piezas = p.renglones.reduce(
                                            (n, r) => n + r.cantidad,
                                            0,
                                          );
                                          setPorQuitar({
                                            id: p.id,
                                            descripcion: p.descripcion,
                                            bordados,
                                            piezas,
                                          });
                                        }}
                                        aria-label={TEXTOS.pedido.quitar(p.descripcion)}
                                        className="carrito-fila__boton carrito-fila__boton--quitar"
                                      >
                                        <Trash2 className="size-4" aria-hidden />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>

                              {menuAbierto && (
                                <div
                                  id={`editar-bordado-${p.id}`}
                                  role="group"
                                  aria-label={`Tamaño e hilos del bordado de ${p.descripcion}`}
                                  data-testid="carrito-menu-bordado"
                                  className="carrito-fila__menu"
                                >
                                  {llevaLogotipo && (
                                    <button
                                      type="button"
                                      data-testid="carrito-cambiar-tamano"
                                      onClick={() => editarBordado(p.id, "tamano")}
                                      className="carrito-fila__opcion"
                                    >
                                      <Ruler className="size-4" aria-hidden />
                                      Cambiar tamaño del logotipo
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    data-testid="carrito-cambiar-hilos"
                                    onClick={() => editarBordado(p.id, "hilos")}
                                    className="carrito-fila__opcion"
                                  >
                                    <Palette className="size-4" aria-hidden />
                                    Cambiar hilos
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
              <div className="carrito-tabla__resto px-4 empty:hidden">
                {/* «EDITAR LOGOTIPO NUEVO» donde estaba el recuadro «Ninguna prenda
                 * lleva bordado» (Diego, 2026-10-16, segunda vuelta): debajo de la
                 * lista, un solo botón. Sólo sin bordados pendientes; con
                 * pendientes el pie manda «Personalizar el bordado (N faltan)» y
                 * no hay dos azules que hagan lo mismo. */}
                {/* La digitalización como producto (Diego, 2026-11-04). */}
                <FichasDeDigitalizacion />
                {partidas.length > 0 &&
                  !folio &&
                  onPersonalizar &&
                  faltanBordado === 0 &&
                  !sinNingunLogotipo && (
                    <div className="mt-3 flex justify-center">
                      <BotonEditarLogotipoNuevo
                        onPersonalizar={(id?: string) => {
                          onCerrar();
                          onPersonalizar(id);
                        }}
                      />
                    </div>
                  )}
                {partidas.length > 0 && !folio && (
                  <div className="mt-3 empty:hidden">
                    <BordadoParaTodas
                      sinRecuadro
                      conBoton={false}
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
            </div>

            {(partidas.length > 0 || digitalizaciones.length > 0) && (
              <footer className="carrito-pie">
                <h3 className="carrito-pie__titulo">Resumen</h3>
                {/* «Personalizar el bordado» fuera del scroll, arriba de los
                 * totales: a 1920 quedaba debajo de la lista y había que
                 * bajar dentro del carrito para verlo (Diego, 2026-10-15). */}
                {/* UN solo botón según el estado (Diego, 2026-10-15): mientras
                 * falte definir algún bordado sólo se ve «Personalizar el
                 * bordado (N falta)»; sin faltantes aparece «Pagar ahora». */}
                {!folio && onPersonalizar && faltanBordado > 0 && (
                  <div className="carrito-pie__personalizar">
                    <BotonPersonalizarElBordado
                      onPersonalizar={(id?: string) => {
                        onCerrar();
                        onPersonalizar(id);
                      }}
                    />
                  </div>
                )}
                {/* v48 (Diego 2026-12-02): sin los contadores «Prendas · Logotipos ·
                 * Digitalizaciones»; la lista de prendas se queda con el alto. */}
                <dl className="carrito-pie__cuenta">
                  {recodificacionesConPrecio(
                    partidasConBordado(partidas, opciones.incluirLogo),
                  ).map((c) => (
                    <div
                      key={c.cveLogo}
                      className="flex justify-between gap-3"
                      data-testid="carrito-recodificacion"
                    >
                      <dt className="text-muted-foreground">{textoDelCargo(c)}</dt>
                      <dd className="font-semibold tabular-nums">{formatoMXN(c.monto ?? 0)}</dd>
                    </div>
                  ))}
                  <div className="flex justify-between gap-3" data-testid="carrito-prendas">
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
                  <div className="flex justify-between gap-3" data-testid="carrito-subtotal">
                    <dt className="text-muted-foreground">Subtotal</dt>
                    <dd className="font-semibold tabular-nums text-foreground">
                      {formatoMXN(totales.subtotal)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3" data-testid="carrito-iva">
                    <dt className="text-muted-foreground">
                      IVA {(totales.tasaIva * 100).toFixed(0)} %
                    </dt>
                    <dd className="font-semibold tabular-nums text-foreground">
                      {formatoMXN(totales.iva)}
                    </dd>
                  </div>
                  <div
                    className="carrito-pie__total flex items-baseline justify-between gap-3"
                    data-testid="carrito-total"
                  >
                    <dt className="text-sm font-bold text-foreground">Total</dt>
                    <dd className="prendas-hoja__titulo text-2xl tabular-nums">
                      <span key={totales.total} className="carrito-rueda inline-block">
                        {formatoMXN(totales.total)}
                      </span>
                    </dd>
                  </div>
                </dl>
                {/* v46 · hallazgo 8: sin ningún logotipo, «Personalizar logotipo»
                 * vive en el pie, fijo y a la vista sin desplazar. v48 (Diego
                 * 2026-12-02): más chico y abajo, justo encima de las acciones. */}
                {!folio && onPersonalizar && faltanBordado === 0 && sinNingunLogotipo && (
                  <div className="carrito-pie__logotipo">
                    <BotonEditarLogotipoNuevo
                      onPersonalizar={(id?: string) => {
                        onCerrar();
                        onPersonalizar(id);
                      }}
                    />
                  </div>
                )}
                {!folio && (
                  <div className="carrito-pie__acciones">
                    <button
                      type="button"
                      onClick={onCerrar}
                      className="tela-boton-hilo"
                      data-variante="suave"
                    >
                      <Plus className="size-4" aria-hidden /> Seguir agregando
                    </button>
                    {onPagar && !(onPersonalizar && faltanBordado > 0) && (
                      <button
                        type="button"
                        onClick={() => {
                          onCerrar();
                          onPagar();
                        }}
                        data-avanza={sinNingunLogotipo && onPersonalizar ? undefined : "si"}
                        data-variante={sinNingunLogotipo && onPersonalizar ? "suave" : undefined}
                        data-testid="pagar-ahora"
                        className="tela-boton-hilo flex-1 flex-col !gap-0"
                      >
                        <span className="inline-flex items-center gap-2">
                          Pagar ahora
                          <ArrowRight className="size-5" strokeWidth={2.5} />
                        </span>
                        {sinNingunLogotipo && onPersonalizar && (
                          <span className="text-[11px] font-normal">Sin bordado</span>
                        )}
                      </button>
                    )}
                  </div>
                )}
              </footer>
            )}
          </div>
        </div>
      </div>
      {porQuitar && (
        <ConfirmarAccion
          titulo={
            porQuitar.bordados > 0
              ? `¿Quitar ${porQuitar.descripcion}? Se pierde${porQuitar.bordados > 1 ? `n sus ${porQuitar.bordados} bordados` : " su bordado"}`
              : `¿Quitar ${porQuitar.descripcion}? Se pierde${porQuitar.piezas === 1 ? " 1 pieza" : `n ${porQuitar.piezas} piezas`} del pedido`
          }
          detalle={
            porQuitar.bordados > 0
              ? "El logotipo, sus posiciones y lo que el cliente ya vio de esta prenda salen del pedido."
              : "Sus tallas y cantidades salen del pedido; para recuperarla habrá que capturarla otra vez."
          }
          seguro="Conservar"
          destruir="Quitar prenda"
          onCancelar={() => setPorQuitar(null)}
          onConfirmar={() => {
            quitarConColapso(porQuitar.id);
            setPorQuitar(null);
          }}
        />
      )}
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
