import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BadgeCheck,
  ArrowRight,
  Check,
  Image as IconoImagen,
  ImageOff,
  Maximize2,
  PenLine,
  Sparkles,
  Trash2,
  Minus,
  Plus,
  Search,
  TriangleAlert,
  Type,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import { servicioLogo } from "@/lib/catalogo-oficial";
import { motivoNoSePudoLeer } from "@/lib/formato-para-el-erp";
import {
  genericoDeSku,
  partesQueFaltan,
  posicionesDeLaPrenda,
} from "@/lib/posiciones-de-la-prenda";
import { formatoMXN, listaValida, type Lista } from "@/lib/precios";
import { fotoDe } from "@/lib/fotos";
import {
  anchoPreviaPct,
  cargoDigitalizacionConIva,
  CARGO_EXPRESS,
  cmDeTamano,
  FUENTES_TEXTO,
  AVISA_PASANDO_CARACTERES,
  enMostrador,
  encuadreEnVista,
  POSICION_DEFAULT,
  encuadreDe,
  POSICIONES_PREVIA,
  precioBordado,
  claveLogotipo,
} from "@/lib/bordado";
import {
  bordadosDe,
  bordadosDeRenglon,
  ELECCION_INICIAL,
  usePedido,
  type Eleccion,
  type Partida,
} from "@/lib/pedido-erp";
import { urlArteLogo, nombreDeLogo } from "@/lib/logos-norte-url";
import { EstudioLogo } from "@/components/erp/EstudioLogo";
import { AjustarLogotipo } from "@/components/erp/AjustarLogotipo";
/* EL AJUSTE DEL BORDADO, REDISEÑADO · `components/erp/bordado/`.
 *
 * Los cuatro momentos de la cadena del logotipo viven ahora en su propia
 * carpeta y con su propia capa de movimiento (`styles-bordado.css`): de dónde
 * sale, cómo llega del celular, qué recibimos y cómo se ajusta. Lo que
 * cambió de cada uno está contado en la cabecera de su archivo. */
import { DeDondeSale } from "@/components/erp/bordado/DeDondeSale";
import { LlegaDelCelular } from "@/components/erp/bordado/LlegaDelCelular";
/* EL CAMINO AUTOMÁTICO · la estación que se ve mientras el sistema trabaja y
 * el resultado que queda a la vista. Sustituyen a `AsiLlego`: ya no hay nada
 * que confirmar para seguir; corregir es un enlace. */
import { EstacionDeBordado } from "@/components/erp/bordado/portal/automatico/EstacionDeBordado";
import {
  ResultadoDelLogotipo,
  type PropsResultadoDelLogotipo,
} from "@/components/erp/bordado/portal/automatico/ResultadoDelLogotipo";
import {
  ORDEN_DE_ETAPAS,
  type CajaNormalizada,
  type EtapaAutomatica,
} from "@/components/erp/bordado/portal/automatico/tipos";
import { AjusteDelBordado } from "@/components/erp/bordado/AjusteDelBordado";
import {
  PosicionesDelBordado,
  type FilaDePosicion,
} from "@/components/erp/bordado/PosicionesDelBordado";
import {
  arteConLadoMayor,
  copiaDelBordado,
  ladoMayorCm,
  posicionEnLaTalla,
  proporcionDelArte,
  tamanoDeCm,
  topeDeLaPosicion,
} from "@/components/erp/bordado/posiciones-del-bordado";
import {
  arteConAjuste,
  decisionesDe,
  medidaDelAjuste,
  moverDecisiones,
  recordarArteVectorial,
  recordarEleccionDelArte,
  recordarFondo,
  recordarMapa,
  recordarSalidaDelPortal,
} from "@/components/flujo/ficha-del-pedido";
import type { SalidaDelPortal } from "@/components/erp/bordado/portal/PortalDelLogotipo";
import { declaracionDelArte, type EleccionDelArte } from "@/lib/eleccion-del-arte";
import type { AvisoDeEtapa, LogotipoPreparado } from "@/lib/vector/preparar-logotipo";
import { aroParaLaPosicion, topeDeLaPosicionElegida } from "@/lib/aro-posicion";
import { sha256DeDataUrl } from "@/lib/evidencia-preview";
import { confirmarMapa } from "@/lib/hilos-mapa";
import {
  ajustarLogotipo as ajustarALaPosicion,
  buscarPosicion,
  clavePosicion,
  esFallo,
  posicionesDelModelo,
  type AjusteDeLogotipo,
} from "@/lib/ajuste-logo";
import type { PosicionPrevia } from "@/lib/bordado";
import { HILOS_DISPONIBLES, AVISO_BUSQUEDA, AVISO_SUGERENCIA } from "@/lib/catalogo-hilos";
import { anchoTextoPct, TextoEnLaPrenda } from "@/components/erp/TextoEnLaPrenda";
import {
  altoQueEntra,
  ALTO_LETRA_MAX,
  ALTO_LETRA_MIN,
  ALTOS_DE_LETRA,
  articuloDeTexto,
  cuantosTextosDe,
  MAX_RENGLONES_TEXTO,
  MOTIVO_SIN_ALTO_MINIMO,
  precioTexto,
  renglonesDeTexto,
  revisarTexto,
} from "@/lib/texto-bordado";
import type { MapaDeHilos as Mapa } from "@/lib/hilos-mapa";
import type { ArteVectorial, DecisionDeFondo } from "@/lib/arte-vectorial";
import type { ArteAjustado } from "@/lib/calculo";
import { useNivelAtras } from "@/lib/atras";
import {
  articulosDe,
  opcionesTamanoDe,
  sinPrecio,
  tamanosNoOfrecidos,
  TIPOS_LOGO,
  varianteAmbigua,
} from "@/lib/variantes-logo";
import { NOMBRE_TAMANO } from "@/lib/variantes-logo";
import { situacion as situacionAutorizacion } from "@/lib/autorizacion-logo";

/* Estructura: todas las opciones a la izquierda, la prenda grande a la
 * derecha. El bordado se elige TALLA POR TALLA: las 5 M pueden llevar IMSS,
 * PEMEX y TELCEL, y las 8 XL del mismo modelo Alpura, CFE y Telmex. */

export function Paso3Bordado({
  onContinuar,
  onAtras,
  partidaInicial,
}: {
  onContinuar: () => void;
  onAtras: () => void;
  /** La prenda con la que se entra, cuando se llega desde el carrito o el
   *  cierre a bordar una prenda concreta. */
  partidaInicial?: string | undefined;
}) {
  const { partidas, opciones, toggle, marcarGenerado } = usePedido();
  const [activa, setActiva] = useState(
    (partidaInicial && partidas.some((p) => p.id === partidaInicial) ? partidaInicial : null) ??
      partidas[0]?.id ??
      "",
  );
  /* YA SE CONTESTÓ «¿QUÉ PRENDA VAS A BORDAR?», y vive AQUÍ, no en `Editor`.
   *
   * EL CALLEJÓN QUE ESTO CIERRA. `Editor` se monta con `key={partida.id}`: cada
   * vez que se toca otra prenda se desmonta y nace de cero. Su estado
   * `prendaLista` nacía en `false` siempre que el pedido tuviera más de una
   * partida —y nada lo ponía nunca en `true`—, así que la entrevista se quedaba
   * clavada en el paso 1: se elegía la prenda, el paso 1 seguía abierto, y el
   * paso 2 («¿en qué parte va?») es un renglón pendiente que A PROPÓSITO no se
   * puede tocar. Resultado: en un pedido de dos prendas o más NO HABÍA MANERA
   * de ponerle un bordado a ninguna, y el botón de generar se quedaba apagado
   * para siempre. Con una sola prenda no se notaba, porque entonces no hay
   * pregunta que hacer y el paso 1 nace contestado.
   *
   * Vive en este componente porque tiene que sobrevivir al remonte de `Editor`:
   * quien ya eligió prenda no vuelve a la casilla de salida por cambiar de
   * prenda. */
  /* Llegar con la prenda ya dicha (desde el carrito o el cierre) ES haberla
   * elegido: no se vuelve a preguntar. */
  const [prendaElegida, setPrendaElegida] = useState(Boolean(partidaInicial));
  const [vista, setVista] = useState<"editor" | "modelado">("editor");
  const partida = partidas.find((p) => p.id === activa) ?? partidas[0];

  /* Del modelado se vuelve al editor, no al momento anterior: el modelado es
   * un paso de esta pantalla, no una pantalla aparte. */
  useNivelAtras({
    profundidad: 2,
    puede: () => vista === "modelado",
    volver: () => setVista("editor"),
  });

  const conBordado = partidas.filter((p) => bordadosDe(p).length > 0);
  const listos = conBordado.length > 0 && bordadosDe(partida ?? partidas[0]!).length > 0;

  if (!partida) return null;

  /* Del modelado se pasa DIRECTO al cierre. Antes había una pantalla más
   * —"Revisa tu bordado"— que repetía el desglose y pedía firma, y después el
   * paso 4 volvía a pedir leer y confirmar: dos lecturas del mismo pedido y
   * dos toques finales. Ahora el desglose, la entrega, la firma y el confirmar
   * viven juntos en una sola pantalla. La cadena de aprobación no se comprime:
   * los seis toques siguen ahí, solo que sin una pantalla de tránsito. */
  if (vista === "modelado") {
    return <Modelado onVolver={() => setVista("editor")} onContinuar={onContinuar} />;
  }

  return (
    <div className="mx-auto w-full max-w-6xl">
      {/* TIPOGRAFÍA DE MARCA EN EL TÍTULO: font-marca es Playfair Display, el
       * mismo token --font-family-display leído en vivo de unitam.com. El
       * contraste con el Geist de todo lo demás es la señal de "esto es un
       * título", sin depender solo del tamaño. El texto de apoyo que había
       * aquí ("sigue los cuatro puntos...") se quita: los números 1,2,3,4 de
       * abajo, ahora grandes, ya dicen por sí solos que hay una secuencia. */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="mt-1 font-marca text-[28px] leading-[1.15] font-semibold tracking-[-0.01em] text-foreground sm:text-[32px]">
            Personaliza el bordado
          </h2>
        </div>
        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-card px-3.5 py-2.5">
          <input
            type="checkbox"
            checked={opciones.incluirLogo}
            onChange={() => toggle("incluirLogo")}
            className="size-4 accent-[var(--primary)]"
          />
          <span className="text-xs font-bold text-foreground">Este pedido lleva bordado</span>
        </label>
      </header>

      {!opciones.incluirLogo ? (
        <>
          <p className="mt-6 px-5 py-10 text-center text-sm text-muted-foreground">
            Sin bordado. El pedido pasa directo a revisión.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onAtras}
              className="touch press inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
            >
              <ArrowLeft className="size-4" />
              Atrás
            </button>
            <button
              type="button"
              onClick={onContinuar}
              className="touch press cta-primario inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)]"
            >
              Revisar y cerrar
              <ArrowRight className="flecha size-5" strokeWidth={2.5} />
            </button>
          </div>
        </>
      ) : (
        <>
          {/* LA TIRA DE PARTIDAS SE FUE AL PASO 1 DEL EDITOR. Vivía aquí
           * arriba, en chips de 7 px de foto, fuera de la secuencia y sin
           * número: se leía como un filtro, no como la primera pregunta. Ahora
           * "¿qué prenda vas a bordar?" es el paso 1, con la foto del tamaño
           * que merece una prenda que hay que reconocer. */}
          <Editor
            key={partida.id}
            partida={partida}
            partidas={partidas}
            onPartida={(id) => {
              setPrendaElegida(true);
              setActiva(id);
            }}
            prendaElegida={prendaElegida}
          />

          <div className="mt-6">
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onAtras}
                className="touch press inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
              >
                <ArrowLeft className="size-4" />
                Atrás
              </button>
              <button
                type="button"
                disabled={!listos}
                onClick={() => {
                  // El toque de generar se queda (es uno de los 6 intocables),
                  // pero ya no finge una espera: la vista bordada se arma al
                  // instante con lo que ya esta en pantalla.
                  marcarGenerado();
                  setVista("modelado");
                  window.scrollTo({ top: 0 });
                }}
                className="touch press cta-primario inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)] disabled:cursor-not-allowed disabled:bg-muted disabled:bg-none disabled:text-muted-foreground disabled:shadow-none"
              >
                <Sparkles className="size-5" />
                Generar mi bordado personalizado
              </button>
            </div>
            {!listos && (
              <p
                role="status"
                className="mt-2 text-center text-xs font-semibold text-muted-foreground"
              >
                Elige al menos un logotipo o escribe un texto para continuar.
              </p>
            )}
            {listos && (
              <p className="mt-2 text-center text-xs text-muted-foreground">
                Vas a ver la prenda ya bordada, vista por vista, antes de firmar.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ── Modelado: la prenda ya bordada, vista por vista ──────────────────────
 *
 * El bordado se compone en el navegador sobre la foto real, en las mismas
 * coordenadas y con la misma escala que usa el editor. El acabado de hilo se
 * consigue con capas CSS (relieve, saturación y trama de puntada) en vez de
 * tocar los píxeles: el arte vive en otro dominio y leerlo desde un canvas lo
 * contaminaría. Es 2D con coordenadas fijas, la misma técnica ya aprobada.
 */

const VISTAS_ORDEN = ["Frente", "Espalda", "Lateral derecho", "Lateral izquierdo"] as const;

function vistaDePosicion(nombre: string): string {
  if (nombre === "Espalda") return "Espalda";
  if (nombre === "Manga") return "Lateral derecho";
  return "Frente";
}

/** El arte que se dibuja de un bordado: el del cliente (data URL) o el del
 *  índice de UNITAM. `null` para un texto o una posición todavía vacía. */
function arteDeEleccion(e: Eleccion): string | null {
  if (e.modo !== "imagen" || !e.logo) return null;
  if (e.arteDelCliente) return e.logoNombre.startsWith("data:") ? e.logoNombre : null;
  return urlArteLogo(e.logo);
}

/** Qué lleva una posición, en palabras de mostrador. */
function queLlevaDe(e: Eleccion): string {
  if (e.modo === "texto") {
    const t = e.texto.texto.trim();
    return t ? `Texto: “${t}”` : "Texto todavía vacío";
  }
  if (!e.logo) return "Todavía sin logotipo";
  return e.arteDelCliente ? "Arte del cliente" : nombreDeLogo(e.logo, e.logoNombre);
}

/** La medida que se enseña de un bordado: ancho × alto cuando se conoce la
 *  proporción real del arte, si no el cm del tamaño. Nunca un alto inventado. */
function medidaEnTexto(pos: PosicionPrevia, e: Eleccion): string {
  const a = e.arte;
  if (a?.anchoCm != null && a.altoCm != null && (a.posicionAjuste || a.medidaFijada)) {
    return `${a.anchoCm.toFixed(1)} × ${a.altoCm.toFixed(1)} cm`;
  }
  const cm = cmDeTamano(pos, e.tamano);
  return cm != null ? `${cm} cm` : "sin medida";
}

function BordadoCompuesto({
  foto,
  vista,
  renglon,
  escala = 1,
  mini = false,
  ajustar = (p) => p,
}: {
  foto: { principal: string; vistas: ReadonlyArray<readonly [string, string]> } | null;
  vista: string;
  renglon: { elecciones: Record<string, Eleccion> };
  escala?: number;
  /** Miniatura de la tira de vistas: sin marco propio ni letrero. */
  mini?: boolean;
  /** La posición con el máximo de la talla que se está viendo. */
  ajustar?: (p: PosicionPrevia) => PosicionPrevia;
}) {
  const propia = foto?.vistas.find((v) => v[0] === vista)?.[1];
  const src = foto ? (propia ?? foto.principal) : "";
  /* Si de este modelo no existe la vista que toca, se compone sobre el frente:
   * las coordenadas tienen que ser las del frente, no las de la vista que no
   * llegó. Es lo que dejaba el logotipo de la manga volando. */
  const vistaMostrada = propia ? vista : "Frente";
  const enEstaVista = POSICIONES_PREVIA.filter(
    (p) => renglon.elecciones[p.clave] && vistaDePosicion(p.nombre) === vista,
  ).map(ajustar);

  return (
    <div
      data-bordados={enEstaVista.length}
      className={`relative aspect-[3/4] w-full overflow-hidden bg-secondary ${
        mini ? "" : "reveal-y rounded-xl border border-border"
      }`}
    >
      {src ? (
        <img src={src} alt="" className="absolute inset-0 size-full object-cover" />
      ) : (
        <div className="absolute inset-0 grid place-items-center px-4 text-center">
          <p className="text-[11px] text-muted-foreground">Foto real pendiente</p>
        </div>
      )}

      {enEstaVista.map((pos) => {
        const e = renglon.elecciones[pos.clave]!;
        const arte =
          e.modo === "imagen" && e.logo
            ? e.arteDelCliente
              ? e.logoNombre.startsWith("data:")
                ? e.logoNombre
                : null
              : urlArteLogo(e.logo)
            : null;
        /* EL TEXTO NO SE MIDE COMO UN LOGOTIPO. Un logotipo ocupa el ancho
         * de su tamaño —chico, mediano, grande—; un texto ocupa lo que midan
         * sus letras. `anchoTextoPct` hace la regla de tres contra la medida
         * real de la posición; devuelve `null` en las posiciones sin medida
         * capturada, y ahí se cae al ancho de la posición y se declara. */
        const anchoTexto = e.modo === "texto" ? anchoTextoPct(pos, e.texto, vistaMostrada) : null;
        return (
          <div
            key={pos.clave}
            data-testid={mini ? "bordado-en-miniatura" : undefined}
            data-posicion={pos.nombre}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${encuadreEnVista(pos, vistaMostrada).xPct}%`,
              top: `${encuadreEnVista(pos, vistaMostrada).yPct}%`,
              width: `${(anchoTexto ?? anchoDelBordadoPct(pos, e, vistaMostrada)) * escala}%`,
            }}
          >
            <div className="relative">
              {arte ? (
                <img
                  src={arte}
                  alt=""
                  onError={(ev) => {
                    (ev.currentTarget as HTMLImageElement).style.visibility = "hidden";
                  }}
                  className="w-full"
                  style={{
                    // Relieve de puntada: sombra interior clara arriba y oscura
                    // abajo, más saturación, como el hilo sobre la tela.
                    filter:
                      "saturate(1.25) contrast(1.08) drop-shadow(0 1px 0 rgba(255,255,255,0.55)) drop-shadow(0 -1px 0 rgba(0,0,0,0.35)) drop-shadow(0 2px 3px rgba(0,0,0,0.35))",
                  }}
                />
              ) : e.modo === "texto" && e.texto.texto.trim() ? (
                <TextoEnLaPrenda texto={e.texto} />
              ) : (
                <span className="grid aspect-square w-full place-items-center rounded border-2 border-dashed border-white/80 bg-navy/20 text-[11px] font-bold text-white">
                  sin arte
                </span>
              )}

              {/* Trama de puntada sobre el arte */}
              {arte && (
                <span
                  aria-hidden
                  className="absolute inset-0 mix-blend-overlay opacity-40"
                  style={{
                    backgroundImage:
                      "repeating-linear-gradient(52deg, rgba(255,255,255,0.55) 0 1px, rgba(0,0,0,0.35) 1px 2px)",
                    backgroundSize: "3px 3px",
                  }}
                />
              )}
            </div>
          </div>
        );
      })}

      {enEstaVista.length === 0 && !mini && (
        <span className="absolute right-2 bottom-2 rounded-full bg-navy/70 px-2 py-0.5 text-[11px] font-bold text-white">
          sin bordado en esta vista
        </span>
      )}
    </div>
  );
}

function Modelado({ onVolver, onContinuar }: { onVolver: () => void; onContinuar: () => void }) {
  const { partidas } = usePedido();
  const conBordado = partidas.filter((p) => bordadosDe(p).length > 0);
  const [zoom, setZoom] = useState<{
    foto: ReturnType<typeof fotoDe>;
    vista: string;
    renglon: { elecciones: Record<string, Eleccion> };
  } | null>(null);

  return (
    <div className="mx-auto w-full max-w-5xl">
      <header className="text-center">
        <p className="text-[11px] font-bold tracking-[0.14em] text-primary uppercase">
          Tu bordado, generado
        </p>
        <h2 className="mt-1 font-display text-3xl font-semibold text-foreground sm:text-4xl">
          Así van a quedar tus prendas
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
          Cada vista muestra los bordados que le tocan. Enséñaselo al cliente antes de seguir.
        </p>
      </header>

      {conBordado.map((p) => {
        const foto = fotoDe(p.modelo);
        /* Solo las vistas que LLEVAN algo. Enseñar la espalda vacía de una
         * prenda que solo lleva logotipo al pecho no informa: obliga a mirar
         * cuatro fotos para encontrar la que importa, y en mostrador eso es
         * tiempo del cliente. */
        const vistasDelRenglon = (r: { elecciones: Record<string, Eleccion> }) => {
          const conAlgo = POSICIONES_PREVIA.filter((pos) => r.elecciones[pos.clave]).map((pos) =>
            vistaDePosicion(pos.nombre),
          );
          const hay = new Set(conAlgo);
          const posibles =
            foto && foto.vistas.length > 0
              ? VISTAS_ORDEN.filter((v) => foto.vistas.some((x) => x[0] === v))
              : (["Frente"] as const);
          const filtradas = posibles.filter((v) => hay.has(v));
          /* Si la vista que toca no existe para este modelo, el compuesto cae
           * al frente: enseñarlo es mejor que no enseñar nada. */
          return filtradas.length > 0 ? filtradas : (["Frente"] as const);
        };
        return (
          <section key={p.id} className="mt-6">
            <h3 className="text-sm font-bold text-foreground">{p.descripcion}</h3>
            <p className="text-xs text-muted-foreground">
              {p.color || "sin color capturado"} · {p.material || "sin material capturado"}
            </p>

            {p.renglones
              .filter((r) => r.cantidad > 0 && bordadosDeRenglon(r).length > 0)
              .map((r) => {
                const vistas = vistasDelRenglon(r);
                return (
                  <div key={r.sku} className="mt-3">
                    <p className="mb-2 inline-flex items-center gap-2 rounded-full bg-navy px-3 py-1 text-[11px] font-bold text-white">
                      {r.cantidad} piezas · talla {r.talla}
                      {r.recorte && " · manga recortada"}
                    </p>
                    {/* LO QUE APRUEBA EL CLIENTE, A UN TAMAÑO EN QUE SE VE. En
                     * cuatro columnas cada vista medía 236 px y el logotipo del
                     * pecho quedaba de una uña. Como sólo salen las vistas que
                     * llevan algo, casi siempre son una o dos: una va sola y
                     * grande, y más de una van de dos en dos. */}
                    <ul
                      className={`grid gap-4 ${
                        vistas.length === 1
                          ? "mx-auto max-w-xl grid-cols-1"
                          : "grid-cols-1 sm:grid-cols-2"
                      }`}
                    >
                      {vistas.map((v, iV) => (
                        <li key={v} className="stagger" style={{ ["--i" as string]: String(iV) }}>
                          <button
                            type="button"
                            onClick={() => setZoom({ foto, vista: v, renglon: r })}
                            className="press block w-full text-left"
                            aria-label={`Ver de cerca ${v}`}
                          >
                            <BordadoCompuesto foto={foto} vista={v} renglon={r} />
                            <span className="mt-1.5 block text-center text-[13px] font-semibold text-muted-foreground">
                              {v}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                    {foto && foto.vistas.length <= 1 && (
                      <p className="mt-1.5 text-[11px] leading-snug text-warning-foreground">
                        De este modelo solo hay una vista fotográfica. Las demás quedan pendientes
                        de recibir, así que no se simulan.
                      </p>
                    )}
                  </div>
                );
              })}
          </section>
        );
      })}

      <p className="mt-6 rounded-xl border border-warning bg-warning/12 px-4 py-3 text-[11px] leading-snug text-warning-foreground">
        Esta previsualización compone el arte real sobre la foto real, en la posición y el tamaño
        que se van a bordar. El acabado de hilo es una simulación: la puntada definitiva la produce
        el taller.
      </p>

      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onVolver}
          className="touch press inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
        >
          <ArrowLeft className="size-4" />
          Cambiar algo
        </button>
        <button
          type="button"
          onClick={onContinuar}
          className="touch press cta-primario inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)]"
        >
          Ver desglose y firmar
          <ArrowRight className="flecha size-5" strokeWidth={2.5} />
        </button>
      </div>

      {zoom && (
        <LupaDelBordado
          foto={zoom.foto}
          vista={zoom.vista}
          renglon={zoom.renglon}
          onCerrar={() => setZoom(null)}
        />
      )}
    </div>
  );
}

/* LA LUPA · acercarse al bordado, no a la prenda.
 *
 * POR QUE NO BASTABA CON LO QUE HABIA. Tocar una vista ya abria la prenda en
 * grande, y eso sirve para ver DONDE queda el bordado. Pero la pregunta que se
 * hace el cliente frente al mostrador es otra: "como se va a ver bordado". Para
 * contestarla hay que acercarse al logotipo, no a la playera — a 1x el bordado
 * ocupa un par de centimetros de pantalla y la puntada no se distingue.
 *
 * EL ACERCAMIENTO VA CENTRADO EN EL BORDADO, no en el medio de la foto. La
 * posicion sale de `encuadreEnVista`, la MISMA cuenta con la que se dibuja el
 * logotipo encima de la prenda: acercarse al centro geometrico de la imagen
 * dejaria el bordado fuera de cuadro justo al ampliar, que es cuando mas falta
 * hace tenerlo enfrente.
 *
 * A PARTIR DE 2x SE PUEDE ARRASTRAR, porque ahi ya no cabe todo. Con un dedo,
 * que es como se usa en la tablet; el raton hace lo mismo.
 */
function LupaDelBordado({
  foto,
  vista,
  renglon,
  onCerrar,
}: {
  foto: { principal: string; vistas: ReadonlyArray<readonly [string, string]> } | null;
  vista: string;
  renglon: { elecciones: Record<string, Eleccion> };
  onCerrar: () => void;
}) {
  const [lupa, setLupa] = useState(1);
  const [mov, setMov] = useState({ x: 0, y: 0 });
  const arrastre = useRef<{ x: number; y: number } | null>(null);

  /* Donde esta el bordado en esta vista, en porcentaje sobre la foto. Si la
   * vista no trae ninguno -no deberia pasar, porque solo se ofrecen vistas con
   * bordado-, se cae al centro en vez de tronar. */
  const propia = foto?.vistas.find((v) => v[0] === vista)?.[1];
  const vistaMostrada = propia ? vista : "Frente";
  const primera = POSICIONES_PREVIA.find(
    (p) => renglon.elecciones[p.clave] && vistaDePosicion(p.nombre) === vista,
  );
  const foco = primera ? encuadreEnVista(primera, vistaMostrada) : { xPct: 50, yPct: 50 };

  const puedeArrastrar = lupa > 1;
  const cambiar = (d: number) => {
    setLupa((v) => {
      const nuevo = Math.min(6, Math.max(1, +(v + d).toFixed(2)));
      if (nuevo === 1) setMov({ x: 0, y: 0 });
      return nuevo;
    });
  };

  return (
    <div
      className="backdrop-in fixed inset-0 z-[60] grid place-items-center bg-navy/85 p-4 backdrop-blur"
      role="dialog"
      aria-modal="true"
      aria-label={`Bordado de cerca · ${vista}`}
      data-testid="lupa-del-bordado"
    >
      <div className="w-full max-w-md">
        <div
          className={`overflow-hidden rounded-xl ${puedeArrastrar ? "cursor-grab touch-none" : ""}`}
          onPointerDown={(e) => {
            if (!puedeArrastrar) return;
            arrastre.current = { x: e.clientX - mov.x, y: e.clientY - mov.y };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!arrastre.current) return;
            setMov({ x: e.clientX - arrastre.current.x, y: e.clientY - arrastre.current.y });
          }}
          onPointerUp={() => {
            arrastre.current = null;
          }}
        >
          <div
            style={{
              transform: `translate(${mov.x}px, ${mov.y}px) scale(${lupa})`,
              transformOrigin: `${foco.xPct}% ${foco.yPct}%`,
              transition: arrastre.current ? "none" : "transform 200ms var(--ease-out-expo)",
            }}
          >
            <BordadoCompuesto foto={foto} vista={vista} renglon={renglon} />
          </div>
        </div>

        <div className="mt-3 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => cambiar(-0.5)}
            aria-label="Alejar"
            data-testid="lupa-alejar"
            className="touch press grid place-items-center rounded-xl border border-white/30 bg-white/10 px-4 text-white"
          >
            <Minus className="size-5" />
          </button>
          <span
            className="min-w-16 text-center text-sm font-bold text-white tabular-nums"
            data-testid="lupa-nivel"
          >
            {lupa.toFixed(1)}×
          </span>
          <button
            type="button"
            onClick={() => cambiar(0.5)}
            aria-label="Acercar al bordado"
            data-testid="lupa-acercar"
            className="touch press grid place-items-center rounded-xl border border-white/30 bg-white/10 px-4 text-white"
          >
            <Plus className="size-5" />
          </button>
          <button
            type="button"
            onClick={onCerrar}
            className="touch press ml-2 rounded-xl bg-white px-5 text-sm font-bold text-navy"
          >
            Cerrar
          </button>
        </div>

        <p className="mt-2 text-center text-[11px] text-white/75">
          {vista}
          {puedeArrastrar
            ? " · arrastra para moverte por la prenda"
            : " · acércate para ver la puntada"}
        </p>
      </div>
    </div>
  );
}

/* ── Editor ──────────────────────────────────────────────────────────────── */

function Editor({
  partida,
  partidas,
  onPartida,
  prendaElegida,
}: {
  partida: Partida;
  /** Todas las del pedido: la primera pregunta es cuál se va a bordar. */
  partidas: readonly Partida[];
  onPartida: (id: string) => void;
  /** Alguien ya contestó el paso 1. Llega de arriba porque este componente se
   *  remonta al cambiar de prenda y perdería la respuesta. */
  prendaElegida: boolean;
}) {
  const { encabezado, setEleccion, quitarPosicion, actualizarPartida, copiarBordadosA } =
    usePedido();
  const lista = listaValida(encabezado.lista);
  const renglones = partida.renglones.filter((r) => r.cantidad > 0);
  const [sku, setSku] = useState(renglones[0]?.sku ?? "");
  const renglon = renglones.find((r) => r.sku === sku) ?? renglones[0];
  /* QUÉ POSICIONES ADMITE ESTA PRENDA, y si su medida está respaldada por el
   * catálogo del ERP. Ver `posiciones-de-la-prenda.ts`: hasta hoy el estudio
   * medía toda prenda contra un Polo Caballero escrito a mano. */
  const cobertura = useMemo(() => posicionesDeLaPrenda(sku, { soloBordado: true }), [sku]);
  /* LAS PARTES QUE EL FLUJO RAPIDO NO OFRECIA. Cuello, puño, costado y parte
   * baja existen en el catálogo del ERP con su medida, y en la pantalla no se
   * podían ni tocar: los cinco encuadres de `POSICIONES_PREVIA` se las comían.
   * Si alguien pedía un bordado en el cuello, no había dónde decirlo. */
  const otrasPartes = useMemo(() => partesQueFaltan(sku), [sku]);

  const [enfocada, setEnfocada] = useState<string>(
    () =>
      (renglon && POSICIONES_PREVIA.find((p) => renglon.elecciones[p.clave])?.clave) ??
      POSICION_DEFAULT.clave,
  );
  const [zoom, setZoom] = useState(false);
  const pos = POSICIONES_PREVIA.find((p) => p.clave === enfocada) ?? POSICION_DEFAULT;
  const el = renglon?.elecciones[enfocada];
  const foto = fotoDe(partida.modelo);

  /* LA POSICIÓN YA NO SE PONE SOLA, y eso es el rediseño, no un descuido.
   *
   * Aquí se creaba una elección en el pecho izquierdo en cuanto se abría la
   * pantalla, para que "nadie tuviera que adivinar que hay que tocar algo".
   * Con los cuatro bloques abiertos a la vez tenía sentido. Con la entrevista
   * paso a paso ya no: dejaba el paso 2 contestado antes de preguntarlo, así
   * que la pantalla abría en el paso 3 hablando de una posición que nadie
   * eligió. Ahora el paso 2 ES la pregunta, y se contesta tocando. */

  /* Si el bordado lo puso RENO por voz mientras esta pantalla ya estaba
   * abierta, el foco se mueve a la posición que acaba de recibir el logotipo.
   * Sin esto la vendedora sigue viendo el pecho derecho vacío y cree que el
   * dictado no se aplicó. Solo se mueve cuando el número de logotipos crece,
   * nunca cuando ella misma abre una posición vacía para poner el siguiente. */
  const clavesConLogo = POSICIONES_PREVIA.filter((x) => renglon?.elecciones[x.clave]?.logo)
    .map((x) => x.clave)
    .join("|");
  const antesConLogo = useRef(clavesConLogo);
  useEffect(() => {
    const ahora = clavesConLogo ? clavesConLogo.split("|") : [];
    const antes = antesConLogo.current ? antesConLogo.current.split("|") : [];
    /* Con «mismo logotipo en todas» encendido, los logotipos que aparecen
     * son copias, no un dictado nuevo: el foco se queda donde está. */
    if (ahora.length > antes.length && !mismoLogo) {
      const ultima = ahora[ahora.length - 1];
      if (ultima) setEnfocada(ultima);
    }
    antesConLogo.current = clavesConLogo;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- el interruptor no mueve el foco al cambiar
  }, [clavesConLogo]);

  /* La foto que se muestra y la vista que representa de verdad. Si el modelo
   * no tiene la vista que toca, se cae al frente Y las coordenadas se calculan
   * para el frente: dibujar la manga con las coordenadas del lateral sobre una
   * foto de frente la dejaba flotando fuera de la prenda. */
  /* LAS CUATRO VISTAS, Y QUIÉN MANDA.
   *
   * Por omisión la vista la elige la POSICIÓN: si el bordado va en la manga se
   * enseña el lateral, porque dibujar la manga sobre una foto de frente la deja
   * flotando fuera de la prenda. Eso no cambia.
   *
   * Lo que se agrega es poder verlas las cuatro a mano. Las 261 prendas tienen
   * frente, espalda y los dos laterales (`fotos.ts`), y hasta aquí tres de esas
   * cuatro no se podían ver: la pantalla decidía por ti. Ahora hay una tira de
   * miniaturas debajo, y lo que se elija ahí manda.
   *
   * SE SUELTA AL CAMBIAR DE POSICIÓN. Si alguien está viendo la espalda y se
   * pasa a pecho izquierdo, seguir en la espalda sería enseñar un bordado que
   * no se ve desde ahí. La elección a mano dura lo que dura la posición. */
  const [vistaAMano, setVistaAMano] = useState<string | null>(null);
  useEffect(() => setVistaAMano(null), [pos.clave]);

  const { vistaFoto, vistaMostrada } = useMemo(() => {
    if (!foto) return { vistaFoto: "", vistaMostrada: "Frente" };
    const quiere = vistaAMano ?? vistaDePosicion(pos.nombre);
    const propia = foto.vistas.find((v) => v[0] === quiere)?.[1];
    return {
      vistaFoto: propia ?? foto.principal,
      vistaMostrada: propia ? quiere : "Frente",
    };
  }, [foto, pos.nombre, vistaAMano]);
  const enc = encuadreEnVista(pos, vistaMostrada);

  /* ¿SE VE ESTE BORDADO DESDE LA VISTA QUE SE ESTÁ MIRANDO?
   *
   * Salió al probar la tira de vistas: con la espalda en pantalla, el logotipo
   * del PECHO seguía dibujándose encima —`encuadreEnVista` solo cambia las
   * coordenadas de la manga—, así que la prenda enseñaba un bordado en la
   * espalda que no existe. Mentir sobre dónde va el bordado es exactamente lo
   * que esta pantalla no puede hacer.
   *
   * Mientras la vista la elija la posición esto siempre es cierto; solo puede
   * dejar de serlo cuando alguien mira otra vista a mano, y entonces se dice
   * en vez de dibujar. */
  const seVeDesdeAqui = foto
    ? (foto.vistas.find((v) => v[0] === vistaDePosicion(pos.nombre))?.[0] ?? "Frente") ===
      vistaMostrada
    : true;

  const arte =
    el && el.modo === "imagen" && el.logo
      ? el.arteDelCliente
        ? el.logoNombre.startsWith("data:")
          ? el.logoNombre
          : null
        : urlArteLogo(el.logo)
      : null;

  /* ── LAS POSICIONES MARCADAS, TODAS A LA VEZ ─────────────────────────────
   *
   * REPORTADO: con dos, tres o cuatro posiciones marcadas, la prenda sólo
   * pintaba la enfocada; las demás eran un punto verde, y las miniaturas de
   * las cuatro vistas eran la foto lisa. Tampoco había dónde decir qué tamaño
   * lleva cada una. Ahora cada posición se dibuja en su vista y a su medida, en
   * la foto grande y en las miniaturas, y tiene su propia fila de tamaño. */
  const marcadas = renglon ? POSICIONES_PREVIA.filter((p) => renglon.elecciones[p.clave]) : [];
  const enTalla = (p: PosicionPrevia) => posicionEnLaTalla(p, renglon?.talla ?? "");
  /** La vista desde la que se ve una posición en ESTA prenda (sin la vista
   *  propia, el frente). La misma cuenta que `seVeDesdeAqui`. */
  const vistaDe = (p: PosicionPrevia) =>
    foto
      ? (foto.vistas.find((v) => v[0] === vistaDePosicion(p.nombre))?.[0] ?? "Frente")
      : "Frente";
  const enEstaVista = marcadas.filter((p) => vistaDe(p) === vistaMostrada);

  /* LA PROPORCIÓN DE LOS LOGOTIPOS DEL CATÁLOGO. No traen medida: sin saber
   * cuánto miden de alto por cada cm de ancho, la regla de centímetros no puede
   * escribir una medida sin inventar el alto. Se mide la imagen real. */
  const [proporciones, setProporciones] = useState<Record<string, number>>({});
  const urlsSinMedida = marcadas
    .map((p) => renglon?.elecciones[p.clave])
    .filter((e): e is Eleccion => Boolean(e && e.modo === "imagen" && e.logo && !e.arte))
    .map((e) => arteDeEleccion(e))
    .filter((u): u is string => Boolean(u))
    .join("|");
  useEffect(() => {
    let vivo = true;
    for (const u of urlsSinMedida ? urlsSinMedida.split("|") : []) {
      if (proporciones[u]) continue;
      const img = new Image();
      img.onload = () => {
        if (vivo && img.naturalHeight > 0) {
          setProporciones((p) => ({ ...p, [u]: img.naturalWidth / img.naturalHeight }));
        }
      };
      img.src = u;
    }
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlsSinMedida]);
  const proporcionDe = (e: Eleccion): number | null => {
    const deArte = proporcionDelArte(e.arte);
    if (deArte) return deArte;
    const u = arteDeEleccion(e);
    return u ? (proporciones[u] ?? null) : null;
  };

  /* «MISMO LOGOTIPO EN TODAS LAS POSICIONES». Encendido, lo que lleva la
   * posición enfocada se copia a las demás marcadas —cada una con su tamaño y
   * su posición—, y se sigue copiando mientras se edite. Si la enfocada todavía
   * está vacía (se acaba de marcar), manda la primera que ya lleve algo: así la
   * nueva se llena en vez de vaciar a las otras. La vista previa y la firma se
   * caen solas en `setEleccion` en cuanto cambia lo que el cliente vio. */
  const [mismoLogo, setMismoLogo] = useState(false);
  const conContenido = (e: Eleccion | undefined): e is Eleccion =>
    Boolean(e && (e.modo === "imagen" ? e.logo : e.texto.texto.trim()));
  const origenDelLogo = conContenido(el)
    ? enfocada
    : marcadas.find((p) => conContenido(renglon?.elecciones[p.clave]))?.clave;
  const origenEl = origenDelLogo ? renglon?.elecciones[origenDelLogo] : undefined;
  const textoDelOrigen = JSON.stringify(origenEl?.texto ?? null);
  const clavesMarcadas = marcadas.map((p) => p.clave).join("|");
  useEffect(() => {
    if (!mismoLogo || !renglon || !origenDelLogo || !origenEl) return;
    for (const p of marcadas) {
      if (p.clave === origenDelLogo) continue;
      const d = renglon.elecciones[p.clave];
      if (!d) continue;
      const parche = copiaDelBordado(origenEl, d, enTalla(p));
      if (parche) setEleccion(partida.id, renglon.sku, p.clave, parche);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    mismoLogo,
    origenDelLogo,
    origenEl?.modo,
    origenEl?.logo,
    origenEl?.logoNombre,
    origenEl?.arteDelCliente,
    origenEl?.tipo,
    textoDelOrigen,
    clavesMarcadas,
  ]);

  /** Un tamaño para UNA posición: el precio y la clave salen de `el.tamano`
   *  (`calculo.ts`); si el arte ya tiene medida, se lleva al cm del tamaño. */
  const cambiarTamano = (clave: string, t: Eleccion["tamano"]) => {
    const p = POSICIONES_PREVIA.find((x) => x.clave === clave);
    const e = renglon?.elecciones[clave];
    if (!p || !e || !renglon) return;
    const cm = cmDeTamano(enTalla(p), t);
    const prop = proporcionDelArte(e.arte);
    setEleccion(partida.id, renglon.sku, clave, {
      tamano: t,
      ...(e.arte && cm != null && prop != null
        ? {
            arte: {
              ...arteConLadoMayor(e.arte, cm, prop),
              claveTamano: claveLogotipo(e.tipo, t),
            },
          }
        : {}),
    });
  };
  /** Una medida en cm para UNA posición, dentro de su máximo. El tamaño se
   *  deriva con las mismas bandas que enseñan los botones. */
  const cambiarCm = (clave: string, cm: number) => {
    const p = POSICIONES_PREVIA.find((x) => x.clave === clave);
    const e = renglon?.elecciones[clave];
    const prop = e ? proporcionDe(e) : null;
    if (!p || !e || !renglon || prop == null) return;
    const pt = enTalla(p);
    const t =
      tamanoDeCm(
        pt,
        cm,
        opcionesTamanoDe(e.tipo).map((o) => o.valor),
      ) ?? e.tamano;
    setEleccion(partida.id, renglon.sku, clave, {
      tamano: t,
      arte: {
        ...arteConLadoMayor(e.arte ?? ARTE_SIN_CONTORNO, cm, prop),
        claveTamano: claveLogotipo(e.tipo, t),
      },
    });
  };
  const filasDePosicion: FilaDePosicion[] = marcadas.map((p) => {
    const e = renglon!.elecciones[p.clave]!;
    const pt = enTalla(p);
    const tope = topeDeLaPosicion(p, renglon!.talla);
    return {
      clave: p.clave,
      nombre: p.nombre,
      enfocada: p.clave === enfocada,
      tamano: e.tamano,
      medidaCm: ladoMayorCm(pt, e),
      topeCm: e.modo === "texto" || proporcionDe(e) == null ? null : tope.cm,
      topeDeLaTalla: tope.deLaTalla,
      opciones: opcionesTamanoDe(e.tipo).map((t) => ({
        valor: t.valor,
        etiqueta: t.etiqueta,
        cm: cmDeTamano(pt, t.valor),
        precio: sinPrecio(e.tipo, t.etiqueta)
          ? "sin precio"
          : formatoMXN(precioBordado(e.tipo, t.valor, lista)),
      })),
      queLleva: queLlevaDe(e),
    };
  });

  /* ── LA ENTREVISTA · una pregunta a la vez ───────────────────────────────
   *
   * Qué está contestado se deriva del pedido, no de un contador: si alguien
   * vuelve atrás y borra el logotipo, el paso 3 se vuelve a abrir solo. Lo
   * único que se guarda en la pantalla es qué paso abrió a mano quien
   * atiende, para poder volver a uno ya contestado sin perder el resto. */
  const contestado3 = el
    ? el.modo === "imagen"
      ? Boolean(el.logo)
      : el.texto.texto.trim().length > 0
    : false;
  /* Con una sola prenda y una sola talla no hay nada que preguntar: el paso 1
   * nace contestado y se queda encogido diciendo cuál es. Preguntar lo que no
   * tiene alternativa es el ruido que esta pantalla vino a quitar. */
  const preguntarPrenda = partidas.length > 1;
  /* No es estado propio: lo guarda `Paso3Bordado`, que no se remonta al cambiar
   * de prenda. Ver el comentario de `prendaElegida` allá arriba. */
  const prendaLista = !preguntarPrenda || prendaElegida;
  const [aMano, setAMano] = useState<number | null>(null);
  /* ── LA ENTREVISTA SE ESTABA COMIENDO LA RECEPCIÓN DEL LOGOTIPO ───────────
   *
   * EL DEFECTO, tal cual: se sube el arte del cliente → `onElegir` lo escribe
   * en la partida → `contestado3` pasa a `true` → `primerPendiente` salta al 4
   * → el paso 3 se cierra → `Bloque` no pinta lo cerrado → `Logo` se DESMONTA
   * → y con él se van «¡Recibimos tu logo!» y el ajuste del bordado, que son
   * hijos suyos.
   *
   * Consecuencia: el cliente sube su logotipo y NO LO VE. La pantalla salta a
   * «¿de qué tamaño?» sin haber enseñado nunca el arte que acaba de llegar, ni
   * los hilos que el sistema leyó solo, ni haberle pedido a nadie que confirme
   * que esos son. La cadena entera —recibir, enseñar, confirmar, ajustar— era
   * inalcanzable desde el pedido; el único sitio donde todavía se veía era la
   * ruta suelta `/logotipo`.
   *
   * Así se explica también que los dieciséis casos de `recepcion-logo.spec.ts`
   * estuvieran en rojo: no es que la recepción se rompiera, es que ya no había
   * manera de llegar a ella.
   *
   * LA REGLA: mientras el sistema está recibiendo un logotipo o hay una
   * pantalla suya encima, la entrevista NO AVANZA. Avanzar es lo correcto en
   * cuanto una pregunta se contesta; recibir un arte no es contestar una
   * pregunta, es abrir otra conversación. */
  const [reteniendo, setReteniendo] = useState(false);
  /* EN QUÉ VA EL LOGOTIPO, subido desde `Logo`. Con la posición a la que
   * pertenece, porque la misma prenda lleva varias y el renglón de una no dice
   * nada de la otra. */
  const [enQueVa, setEnQueVa] = useState<{ pos: string; texto: string } | null>(null);
  /* QUÉ ARTES YA SE SALUDARON. Vive aquí y no en `Logo` porque `Logo` se monta
   * y se desmonta con la pregunta 3: en una ref suya, la memoria nacía vacía
   * cada vez que se volvía al paso y el mismo logotipo se recibía otra vez. */
  const saludados = useRef<Set<string>>(new Set());
  /* LOS HILOS LEÍDOS, POR POSICIÓN. Vive aquí y no en `Logo` por lo mismo:
   * `Logo` se desmonta con la pregunta 3 y se llevaba la lectura consigo. Por
   * posición porque la misma prenda lleva varios bordados y el mapa de uno no
   * dice nada del otro. */
  const [mapas, setMapas] = useState<Record<string, Mapa | null>>({});
  /* LO QUE SE DECIDIÓ DEL FONDO, POR POSICIÓN. Vive junto a los hilos y por la
   * misma razón: es de la ficha del logotipo, no de la pantalla que la preguntó.
   *
   * Y ES UN SOLO CAMPO PARA LAS DOS VÍAS. Lo escribe el camino corto —la parada
   * de «¿con fondo o sin fondo?» de la recepción— y lo escribe el estudio
   * cuando el portal termina. Dos campos serían dos fichas del mismo trabajo, y
   * eso es peor que no haber preguntado. */
  const [fondos, setFondos] = useState<Record<string, DecisionDeFondo | null>>({});
  const primerPendiente = !prendaLista ? 1 : !el ? 2 : !contestado3 ? 3 : 4;
  const paso = reteniendo ? 3 : (aMano ?? primerPendiente);
  /* Contestar avanza: se suelta el paso abierto a mano para que mande otra vez
   * el primero que falte. */
  const contestado = () => setAMano(null);
  const piezasDeRenglones = renglones.reduce((a, r) => a + r.cantidad, 0);

  /* LA FLECHA RETROCEDE EN LA ENTREVISTA. Estando en el paso 3, atrás abre el
   * 2; estando en el 2, abre el 1. Desde el 1 ya no hay nada que deshacer aquí
   * y manda el bloque de arriba, que lleva al catálogo de prendas.
   *
   * Retroceder NO borra: el paso al que se vuelve se abre con su respuesta
   * puesta, y los de abajo siguen contestados. Es moverse por la escalera, no
   * deshacer lo hecho. */
  useNivelAtras({
    profundidad: 3,
    puede: () => paso > 1,
    volver: () => setAMano(paso - 1),
  });

  if (!renglon) return null;

  return (
    /* ═══ UNA SOLA COLUMNA, Y LA PRENDA AL CENTRO ══════════════════════════
     *
     * REPORTADO, y van varias veces: "no me gusta, se tienen que hacer muchos
     * clicks, por qué no sale la imagen de la prenda en el centro en pantalla
     * grande y arriba las opciones, que vayan apareciendo y desapareciendo".
     *
     * Estaba en dos columnas —todas las preguntas a la izquierda, la prenda
     * arrinconada a la derecha—, y esa forma obliga a las dos cosas que se
     * reclaman: la prenda sale chica aunque sea lo único que el cliente mira, y
     * las preguntas se apilan en vertical, así que hay que bajar para llegar a
     * la siguiente.
     *
     * Ahora manda la prenda. Arriba, una tira con los cuatro pasos —dónde vas y
     * qué llevas contestado, de un vistazo— y debajo SOLO la pregunta abierta,
     * en horizontal. Al contestar, esa pregunta se va y entra la siguiente: las
     * opciones aparecen y desaparecen sobre la prenda, que no se mueve. */
    <div className="mt-4">
      {/* EL TOPE DE ALTO SE FUE, Y ERA MIO.
       *
       * Puse `lg:max-h-[46vh] overflow-y-auto` para que las opciones no
       * empujaran la prenda. No lo conseguia —la pagina seguia desplazandose
       * igual, porque la prenda no estaba anclada— y cobraba tres peajes:
       * dos ejes de desplazamiento superpuestos sin ninguna señal visual, un
       * `overscroll-contain` que mataba el arrastre al llegar al tope, y unos
       * 400 px recortados sin avisar que incluian la tarjeta de autorizacion
       * del logotipo, que es un eslabon de la cadena de evidencia.
       *
       * Lo que de verdad hacia falta era quitarle bulto a las opciones —el SKU
       * de auditoria, los apartados que no pertenecen al paso— y eso es lo que
       * se hizo. */}
      <div>
        {/* ═══ LAS TALLAS, SIEMPRE A LA VISTA Y DICIENDO LA VERDAD ═══════
         *
         * REPORTADO: "no sé cuándo estoy escogiendo las de cierta talla, y por
         * default me las pone las dos como una sola".
         *
         * Las dos mitades del reclamo eran ciertas, y la segunda destapó algo
         * peor que un problema de diseño:
         *
         *   · La talla vivía DENTRO del paso 1, así que al contestarlo el paso
         *     se encogía y la talla desaparecía de la pantalla. Seguías
         *     eligiendo posición, logotipo y tamaño sin nada que dijera para
         *     cuál, y el botón de cambiarla quedaba detrás de un "Cambiar" que
         *     hablaba de la prenda.
         *
         *   · Y LA PANTALLA MENTÍA. Decía "cada talla lleva sus propios
         *     bordados", contaba bordados por talla y ofrecía un botón para
         *     "poner lo mismo en las demás". Nada de eso era verdad:
         *     `setEleccion` (`pedido-erp.tsx`) escribe el bordado en TODOS los
         *     renglones de la partida salvo que se le pida lo contrario. Poner
         *     un logotipo en la 44 lo ponía también en la 48, y el contador de
         *     la 48 se encendía solo. Quien atendía veía aparecer un bordado
         *     que no había puesto: exactamente lo que se reportó.
         *
         * Se corrige diciendo lo que el sistema hace: el bordado va en todas
         * las tallas de esta prenda. Las tallas siguen aquí, visibles y
         * tocables, pero para lo que de verdad cambia entre ellas —cómo se ve
         * y cuántas piezas son—, no como cajones de bordados separados.
         *
         * Con una sola talla no se pinta: no hay nada que aclarar. */}
        {renglones.length > 1 && (
          <div
            data-testid="barra-de-tallas"
            className="mb-4 rounded-2xl border-2 border-primary/25 bg-brand-50 p-3"
          >
            <p className="text-[11px] font-bold tracking-wider text-primary uppercase">
              Este bordado va en las {renglones.length} tallas
            </p>
            <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">
              Lo que elijas aquí se aplica a las {piezasDeRenglones} piezas de esta prenda. Toca una
              talla para verla.
            </p>

            <div className="mt-2 flex flex-wrap gap-2">
              {renglones.map((r) => {
                const act = r.sku === renglon.sku;
                return (
                  <button
                    key={r.sku}
                    type="button"
                    onClick={() => {
                      setSku(r.sku);
                      const prim = POSICIONES_PREVIA.find((p) => r.elecciones[p.clave]);
                      setEnfocada(prim?.clave ?? enfocada);
                      setAMano(null);
                    }}
                    aria-pressed={act}
                    className={`press min-h-14 min-w-[5.5rem] rounded-xl border-2 px-3.5 py-2 text-left ${
                      act
                        ? "border-primary bg-brand-50 text-primary shadow-[var(--shadow-soft)]"
                        : "border-border bg-card"
                    }`}
                  >
                    {/* LA TALLA NO VA EN PLAYFAIR. Es un control y ademas una
                     * cifra: las dos cosas que la regla de las dos voces
                     * prohibe expresamente poner en la serif. Geist 700 a
                     * 18 px la deja igual de legible y devuelve a Playfair su
                     * trabajo, que es decir donde estas parado. */}
                    <span className="block text-[18px] leading-none font-bold tabular-nums">
                      {r.talla}
                    </span>
                    <span
                      className={`mt-1 block text-[11px] leading-tight font-semibold ${
                        act ? "text-primary/70" : "text-muted-foreground"
                      }`}
                    >
                      {r.cantidad} pzas
                    </span>
                    <span
                      className={`block text-[11px] leading-tight ${
                        act ? "text-primary/60" : "text-muted-foreground/80"
                      }`}
                    >
                      {act ? "viéndola" : "ver"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* LA TIRA DE PASTILLAS SE FUE, y el acordeón ocupa su lugar.
         *
         * Existía para decir «dónde estoy» y «qué llevo» mientras los pasos
         * contestados desaparecían de la pantalla. Ahora cada pregunta
         * contestada se queda en su sitio, con su respuesta y su «cambiar»,
         * así que la tira repetía el mismo dato en una pastilla de 120 px
         * —y era el ÚNICO lugar donde se podía corregir, lejos de donde se
         * había contestado—. El formulario es el mapa. */}

        {/* RESUMEN: la ayuda que traía este bloque ("cada talla puede llevar
         * logotipos distintos") ya la dice cada botón de abajo —"N
         * logotipos" / "sin logotipos" por talla—; repetirla arriba era el
         * mismo dato dos veces. */}
        {/* CON VARIAS POSICIONES, ARRIBA Y SIEMPRE A LA VISTA: el tamaño de
         * cada una y el interruptor de «mismo logotipo en todas». Con una sola
         * posición no se pinta: el paso 4 ya dice su tamaño. */}
        {marcadas.length > 1 && (
          <PosicionesDelBordado
            talla={renglon.talla}
            filas={filasDePosicion}
            mismoLogo={mismoLogo}
            onMismoLogo={setMismoLogo}
            onEnfocar={setEnfocada}
            onTamano={cambiarTamano}
            onCm={cambiarCm}
          />
        )}

        <Bloque
          n={1}
          titulo="¿Qué prenda vas a bordar?"
          corto="Prenda"
          ayuda="Cada prenda del pedido lleva sus propios bordados."
          abierto={paso === 1}
          hecho={prendaLista}
          onAbrir={() => setAMano(1)}
          resumen={partida.descripcion}
        >
          {/* LA PRENDA, CON SU FOTO. Estaba arriba en chips de miniatura, fuera
           * de la secuencia; aquí es la primera pregunta y se contesta
           * reconociendo la prenda, que es como la reconoce quien atiende. */}
          {partidas.length > 1 && (
            <div className="mb-3 grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-2">
              {partidas.map((pa) => {
                const n = bordadosDe(pa).length;
                const f = fotoDe(pa.modelo);
                const act = pa.id === partida.id;
                return (
                  <button
                    key={pa.id}
                    type="button"
                    onClick={() => {
                      onPartida(pa.id);
                      /* Tocar la prenda CONTESTA el paso, también cuando es la
                       * que ya estaba activa: ahí `Editor` no se remonta, así
                       * que si el paso 1 se abrió a mano hay que soltarlo desde
                       * aquí o la entrevista se queda mirando la misma
                       * pregunta. */
                      contestado();
                    }}
                    aria-pressed={act}
                    className={`press overflow-hidden rounded-xl border text-left ${
                      act ? "border-primary ring-2 ring-primary/35" : "border-border"
                    }`}
                  >
                    <span className="block aspect-[3/4] w-full bg-secondary">
                      {f ? (
                        <img src={f.mini} alt="" className="size-full object-cover" />
                      ) : (
                        <span className="grid size-full place-items-center">
                          <ImageOff className="size-5 text-muted-foreground/60" />
                        </span>
                      )}
                    </span>
                    <span className="block px-2 py-1.5">
                      <span className="line-clamp-2 text-[11px] leading-tight font-bold text-foreground">
                        {pa.descripcion}
                      </span>
                      <span
                        className={`mt-0.5 block text-[11px] font-semibold ${
                          n > 0 ? "text-success" : "text-muted-foreground"
                        }`}
                      >
                        {n > 0 ? `${n} bordado${n > 1 ? "s" : ""}` : "sin bordados"}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {partidas.length === 1 && (
            <p className="text-sm text-muted-foreground">
              Es la única prenda del pedido. La talla se elige en la barra de arriba.
            </p>
          )}
        </Bloque>

        {/* RESUMEN: "toca una parte para trabajar en ella" se quita de la
         * ayuda porque el propio grid de posiciones, de botones, ya invita a
         * tocarlo. Se queda solo el dato que el grid no dice: se puede
         * repetir posición. */}
        <Bloque
          n={2}
          titulo="¿En qué parte va?"
          corto="Lugar"
          ayuda="Toca la parte de la prenda. Puedes poner varios logotipos en la misma prenda."
          abierto={paso === 2}
          hecho={Boolean(el)}
          onAbrir={() => setAMano(2)}
          resumen={
            el
              ? `${pos.nombre}${
                  POSICIONES_PREVIA.filter((p) => renglon.elecciones[p.clave]).length > 1
                    ? ` · ${POSICIONES_PREVIA.filter((p) => renglon.elecciones[p.clave]).length} posiciones en esta talla`
                    : ""
                }`
              : undefined
          }
        >
          {/* EL RENGLÓN "TRABAJANDO EN X" SE FUE. Existía porque los pasos 3
           * y 4 cambiaban según esta posición y, con todo abierto a la vez, la
           * pantalla parecía cambiar sola. Con la entrevista paso a paso lo
           * dice el título del paso 3 —"¿Qué va en pecho izquierdo?"— y el
           * resumen de este cuando se encoge. Decirlo tres veces era ruido. */}
          {/* ── ESTA PRENDA NO TIENE POSICIONES PROPIAS ─────────────────────
           * Va AQUI, pegado a las opciones de parte, y no mas adentro: es
           * justo al elegir dónde va el bordado cuando importa saber que el
           * maximo con el que se va a medir no sale de esta prenda.
           *
           * El catalogo del ERP cubre un tipo de prenda de ocho —alcanza para
           * 18 de las 512—, y hasta hoy las otras 494 se median contra un Polo
           * Caballero escrito a mano, en silencio. */}
          {cobertura.medidaSinVerificar && (
            <p
              role="alert"
              data-testid="prenda-sin-posiciones"
              className="mb-2.5 flex items-start gap-2 rounded-xl border border-warning border-l-[5px] border-l-warning bg-warning/10 px-3 py-2.5 text-[12px] leading-relaxed font-medium text-warning-foreground"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{cobertura.aviso}</span>
            </p>
          )}

          <div className="grid grid-cols-[repeat(auto-fit,minmax(168px,1fr))] gap-2">
            {[
              ...POSICIONES_PREVIA.map((p) => ({
                clave: p.clave,
                nombre: p.nombre,
                nota: p.maxCm != null ? `hasta ${p.maxCm} cm` : "",
                soloImpreso: false,
              })),
              /* Y DETRAS, LAS QUE FALTABAN. Van después a propósito: las cinco
               * de siempre son las de todos los días y no se mueven de sitio.
               * Cada una trae cuántas posiciones tiene esta prenda de verdad. */
              ...otrasPartes.map((p) => ({
                clave: p.clave,
                nombre: p.nombre,
                nota: `${p.cuantas} ${p.cuantas === 1 ? "posición" : "posiciones"}${
                  p.maxCm != null ? ` · hasta ${p.maxCm} cm` : ""
                }`,
                soloImpreso: p.soloImpreso,
              })),
            ].map((p, i) => {
              const act = p.clave === enfocada;
              const puesta = Boolean(renglon.elecciones[p.clave]);
              return (
                <button
                  key={p.clave}
                  type="button"
                  onClick={() => {
                    setEnfocada(p.clave);
                    if (!puesta) {
                      setEleccion(partida.id, renglon.sku, p.clave, { ...ELECCION_INICIAL });
                    }
                    /* Tocar NO avanza: se pueden marcar varias posiciones a la
                     * vez. Se pasa a «¿qué va?» con el botón de abajo.
                     * El paso abierto se DERIVA (`primerPendiente`): en cuanto
                     * existe una elección, saltaría solo al 3. Retenerlo a
                     * mano en el 2 es lo que deja marcar la segunda. */
                    setAMano(2);
                  }}
                  aria-pressed={act}
                  /* El gancho de prueba lleva el NOMBRE de mostrador, no la
                   * clave del catálogo: lo que una prueba afirma es «se toca
                   * pecho izquierdo», no «se toca 08014C». */
                  data-testid={`parte-${p.nombre.replace(/\s+/g, "-")}`}
                  style={{ ["--i" as string]: String(i) }}
                  className={`press stagger relative flex min-h-14 flex-col justify-center gap-0.5 overflow-hidden rounded-xl border pl-3.5 pr-2.5 py-2 text-left text-xs font-bold ${
                    act
                      ? "border-primary bg-brand-50 text-primary shadow-[var(--shadow-soft)]"
                      : puesta
                        ? "border-success bg-success/10 text-success"
                        : "border-border bg-card text-muted-foreground"
                  }`}
                >
                  {/* Barra a la izquierda en la posición activa: se distingue de
                   * un tirón, incluso de reojo y con la tablet en la mano. */}
                  {act && (
                    <span className="absolute inset-y-0 left-0 w-1.5 bg-primary-foreground/70" />
                  )}
                  <span className="flex items-center gap-1.5 truncate">
                    <span className="truncate">{p.nombre}</span>
                    {puesta && !act && <Check className="size-3.5 shrink-0" strokeWidth={3} />}
                  </span>
                  <span
                    className={`block text-[11px] font-semibold tracking-wide uppercase ${
                      act
                        ? "text-primary/70"
                        : puesta
                          ? "text-success/80"
                          : "text-muted-foreground/70"
                    }`}
                  >
                    {act ? "Editando aquí" : puesta ? "Con logotipo" : (p.nota ?? "Vacía")}
                  </span>
                  {/* SOLO IMPRESO NO ES BORDADO. Las tres posiciones de puño
                   * son de sublínea 05: se prensan, no llevan bastidor. Quien
                   * atiende tiene que saberlo ANTES de prometer un bordado
                   * ahí, no cuando el taller lo rechace. */}
                  {p.soloImpreso && (
                    <span className="block text-[10px] font-bold tracking-wide text-warning-foreground uppercase">
                      solo impreso
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {el && (
            <button
              type="button"
              onClick={() => {
                quitarPosicion(partida.id, renglon.sku, enfocada);
                const resto = POSICIONES_PREVIA.filter(
                  (p) => p.clave !== enfocada && renglon.elecciones[p.clave],
                );
                setEnfocada(resto[0]?.clave ?? POSICION_DEFAULT.clave);
              }}
              className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold text-destructive"
            >
              <Trash2 className="size-3" />
              Quitar el bordado de {pos.nombre.toLowerCase()}
            </button>
          )}
          {el && (
            <div className="mt-3">
              <button
                type="button"
                onClick={contestado}
                data-testid="continuar-posiciones"
                className="touch press cta-primario inline-flex items-center justify-center gap-2 rounded-xl px-6 text-sm font-bold text-primary-foreground"
              >
                Listo, ¿qué va en{" "}
                {(() => {
                  const n = [...POSICIONES_PREVIA, ...otrasPartes].filter(
                    (x) => renglon.elecciones[x.clave],
                  ).length;
                  return n > 1 ? `las ${n} posiciones` : pos.nombre.toLowerCase();
                })()}
                ?
              </button>
            </div>
          )}
        </Bloque>

        {el && (
          <>
            {/* RESUMEN: la ayuda ya no repite las dos opciones de abajo
             * ("Un logotipo del catálogo, el arte del cliente, o un texto
             * bordado" vs. los botones "Un logotipo"/"Un texto"); solo
             * agrega lo que los botones no dicen —que "Un logotipo" cubre
             * tanto el catálogo como el arte que trae el cliente—. El aviso
             * de que el estudio limpia el arte del cliente se quita: es una
             * ayuda que se lee una vez en la vida y el propio botón AJUSTAR
             * LOGOTIPO, cuando aplica, ya lleva ahí a esa pantalla. */}
            <Bloque
              n={3}
              titulo={`¿Qué va en ${pos.nombre.toLowerCase()}?`}
              corto="Qué va"
              ayuda="Un logotipo —del catálogo o el que traiga el cliente— o un texto bordado."
              abierto={paso === 3}
              hecho={contestado3}
              onAbrir={() => setAMano(3)}
              resumen={
                el.modo === "texto"
                  ? `Texto: “${el.texto.texto.trim()}”`
                  : el.arteDelCliente
                    ? "Arte del cliente"
                    : nombreDeLogo(el.logo, el.logoNombre)
              }
              /* EN QUÉ VA, en el propio renglón contestado: cuántos hilos trae
               * el arte y cuánto cuesta digitalizarlo. Vivía dentro de `Logo`,
               * que se desmonta al contestar, así que para saberlo había que
               * volver a abrir el paso. */
              detalle={enQueVa && enQueVa.pos === enfocada ? enQueVa.texto : null}
              detalleTestId="estado-logo"
            >
              <div className="flex gap-1.5">
                {(
                  [
                    ["imagen", "Un logotipo", IconoImagen],
                    ["texto", "Un texto", Type],
                  ] as const
                ).map(([modo, etiqueta, Icono]) => (
                  <button
                    key={modo}
                    type="button"
                    onClick={() => setEleccion(partida.id, renglon.sku, enfocada, { modo })}
                    aria-pressed={el.modo === modo}
                    className={`press inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold ${
                      el.modo === modo
                        ? "border-primary bg-brand-50 text-primary"
                        : "border-border bg-card text-muted-foreground"
                    }`}
                  >
                    <Icono className="size-3.5" />
                    {etiqueta}
                  </button>
                ))}
              </div>
              <div className="mt-3">
                {el.modo === "imagen" ? (
                  <Logo
                    el={el}
                    sku={renglon.sku}
                    talla={renglon.talla}
                    cliente={encabezado.cliente}
                    onRetener={setReteniendo}
                    saludados={saludados}
                    mapaLeido={mapas[enfocada] ?? el.mapaHilos ?? null}
                    /* Y SE ANOTA CONTRA EL ARTE, no sólo en esta pantalla: al
                     * pasar a cerrar, este componente se desmonta y con él se
                     * iban los hilos leídos y la decisión del fondo. Son de la
                     * Ficha de Logotipo —lo que recibe Diseño—, así que tienen
                     * que llegar al cierre. Ver `ficha-del-pedido.ts`. */
                    setMapaLeido={(m) => {
                      setMapas((p) => ({ ...p, [enfocada]: m }));
                      recordarMapa(partida.id, enfocada, m);
                      /* Y EN LA ELECCIÓN, que es el pedido: sobrevive a una
                       * recarga y la leen la ficha y el PDF. */
                      setEleccion(partida.id, renglon.sku, enfocada, { mapaHilos: m });
                    }}
                    fondoDelArte={fondos[enfocada] ?? el.fondo ?? null}
                    setFondoDelArte={(f) => {
                      setFondos((p) => ({ ...p, [enfocada]: f }));
                      recordarFondo(partida.id, enfocada, f);
                      setEleccion(partida.id, renglon.sku, enfocada, { fondo: f });
                    }}
                    salidaDelPortal={decisionesDe(partida.id, enfocada).salida ?? null}
                    setSalidaDelPortal={(s) => recordarSalidaDelPortal(partida.id, enfocada, s)}
                    setEleccionDelArte={(x) => recordarEleccionDelArte(partida.id, enfocada, x)}
                    onAjusteDelBordado={(parche) =>
                      setEleccion(partida.id, renglon.sku, enfocada, parche)
                    }
                    /* EL LUGAR QUE SE ELIGE EN EL AJUSTE MUEVE EL BORDADO EN LA
                     * PRENDA. Antes el ajuste medía contra el pecho derecho y
                     * el pedido seguía dibujándolo, cobrándolo e imprimiéndolo
                     * en el izquierdo. Si el lugar de destino ya tiene su
                     * propio bordado no se pisa: se queda donde está. */
                    fotoDeLaPrenda={foto ?? null}
                    lugarElegido={pos.nombre}
                    onMoverLugar={(hacia, parche) => {
                      if (hacia === enfocada || renglon.elecciones[hacia]) return false;
                      setEleccion(partida.id, renglon.sku, hacia, { ...el, ...parche });
                      quitarPosicion(partida.id, renglon.sku, enfocada);
                      moverDecisiones(partida.id, enfocada, hacia);
                      const desde = enfocada;
                      setMapas((p) => ({ ...p, [hacia]: p[desde] ?? null }));
                      setFondos((p) => ({ ...p, [hacia]: p[desde] ?? null }));
                      setEnfocada(hacia);
                      return true;
                    }}
                    /* EL VECTOR TAMBIÉN SE ANOTA CONTRA EL ARTE. Es lo que va
                     * dentro de la carpeta de Diseño, y sin esto se quedaba en
                     * el estudio: se trazaba, se enseñaba y se perdía al
                     * cerrar. No vive en el estado de este componente porque
                     * nadie de esta pantalla lo pinta —lo pinta el cierre—. */
                    setArteVectorial={(a) => recordarArteVectorial(partida.id, enfocada, a)}
                    onEstado={(texto) => setEnQueVa(texto ? { pos: enfocada, texto } : null)}
                    cmDestino={cmDeTamano(pos, el.tamano)}
                    onElegir={(logo, logoNombre, arteDelCliente, arte) =>
                      setEleccion(partida.id, renglon.sku, enfocada, {
                        logo,
                        logoNombre,
                        arteDelCliente,
                        /* El contorno solo se escribe cuando de verdad hubo uno.
                         * Un logotipo del catálogo no lo trae, y sobrescribir
                         * con `undefined` borraría el del arte anterior. */
                        ...(arte ? { arte } : {}),
                      })
                    }
                  />
                ) : (
                  <Texto
                    el={el}
                    pos={pos}
                    lista={lista}
                    onCambiar={(texto) => setEleccion(partida.id, renglon.sku, enfocada, { texto })}
                  />
                )}
              </div>
            </Bloque>

            {/* RESUMEN: la ayuda decía "el tamaño en centímetros es el real
             * de esa parte de la prenda", pero cada botón de tamaño ya
             * enseña su cm justo debajo de la etiqueta: quitarla no calla
             * ningún dato, lo deja en un solo lugar. */}
            <Bloque
              n={4}
              titulo="¿De qué tamaño?"
              corto="Tamaño"
              ayuda="La técnica y, si hace falta, una instrucción escrita para el taller."
              abierto={paso === 4}
              hecho={paso !== 4 && contestado3}
              onAbrir={() => setAMano(4)}
              resumen={`${NOMBRE_TAMANO[el.tamano]}${
                medidaDelAjuste(el)
                  ? ` · ${medidaDelAjuste(el)!.anchoCm.toFixed(1)} × ${medidaDelAjuste(el)!.altoCm.toFixed(1)} cm`
                  : cmDeTamano(pos, el.tamano) != null
                    ? ` · ${cmDeTamano(pos, el.tamano)} cm`
                    : ""
              } · ${el.tipo}${el.nota?.trim() ? " · con nota" : ""}`}
            >
              <p className="mb-1.5 text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
                Tamaño
              </p>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(176px,1fr))] gap-2">
                {opcionesTamanoDe(el.tipo).map((t, i) => {
                  const cm = cmDeTamano(pos, t.valor);
                  return (
                    <button
                      key={t.valor}
                      type="button"
                      onClick={() =>
                        setEleccion(partida.id, renglon.sku, enfocada, {
                          tamano: t.valor,
                          /* SI EL AJUSTE YA DIO MEDIDA, EL BOTÓN LA MUEVE. Sin
                           * esto la prenda seguía dibujando la medida del ajuste
                           * y el botón parecía no hacer nada. Una persona eligió
                           * un tamaño: queda como medida fijada. */
                          ...(medidaDelAjuste(el) && cm != null
                            ? { arte: arteConMedidaDeTamano(el, cm) }
                            : {}),
                        })
                      }
                      style={{ ["--i" as string]: String(i) }}
                      className={`touch press stagger rounded-xl border px-1.5 py-3 text-center ${
                        el.tamano === t.valor
                          ? "border-primary bg-brand-50"
                          : "border-border bg-card"
                      }`}
                    >
                      <span className="block text-xs font-bold text-foreground">{t.etiqueta}</span>
                      <span className="block text-[11px] tabular-nums text-muted-foreground">
                        {cm != null ? `${cm} cm` : "sin medida"}
                      </span>
                      <span className="block text-[11px] font-bold tabular-nums text-primary">
                        {sinPrecio(el.tipo, t.etiqueta)
                          ? "sin precio"
                          : formatoMXN(precioBordado(el.tipo, t.valor, lista))}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* R3 · Los tamanos salen del catalogo real y son distintos por
               * tecnica: una gorra no existe en Grande, y el impreso y el
               * vinil si tienen Extra Grande. Lo que el catalogo tiene y este
               * flujo todavia no sabe componer, se declara en vez de
               * desaparecerlo. */}
              {tamanosNoOfrecidos(el.tipo).length > 0 && (
                <p className="mt-2 text-[11px] leading-snug text-warning-foreground">
                  {el.tipo} también existe en{" "}
                  <span className="font-bold">{tamanosNoOfrecidos(el.tipo).join(" y ")}</span>, que
                  todavía no se puede componer en la vista previa. Pídelo con tu asesor.
                </p>
              )}

              {/* Tecnica x tamano NO identifica el articulo: hay combinaciones
               * con dos y tres articulos distintos y precios distintos. Se dice
               * cual se esta cobrando, en vez de cobrarlo en silencio.
               *
               * ESTE AVISO MENTIA, y mentia hacia el lado peor.
               *
               * Decia "se esta cobrando LOGOTIPO BORDADO CUBREBOCAS PAQ/5"
               * sobre un logo de pecho en una bata. No era verdad: pintaba
               * `articulosDe(...)[0]` —el primero de una lista sin ordenar—
               * mientras el cobro sale de `claveLogotipo`/`precioBordado`
               * (`bordado.ts`), que resuelven por `servicioLogo` y aciertan con
               * LOGOTIPO BORDADO CHICO, $29.31. Pasaba en las seis
               * combinaciones ambiguas del catalogo.
               *
               * El daño no es el texto: es que mandaba a la vendedora a
               * corregir un precio que estaba bien. Si le hacia caso, rompia un
               * cobro correcto.
               *
               * Ahora el aviso pregunta por la MISMA clave que se cobra, y las
               * otras candidatas se enseñan como lo que son -las otras
               * opciones-, no como el cargo. */}
              {varianteAmbigua(el.tipo, NOMBRE_TAMANO[el.tamano]) &&
                (() => {
                  const tam = NOMBRE_TAMANO[el.tamano];
                  const todas = articulosDe(el.tipo, tam);
                  const cobrada = claveLogotipo(el.tipo, el.tamano);
                  const cobrado = todas.find((a) => a.sku === cobrada);
                  const otras = todas.filter((a) => a.sku !== cobrada);
                  return (
                    <p className="mt-2 rounded-xl border border-warning bg-warning/10 px-2.5 py-1.5 text-[11px] leading-snug text-warning-foreground">
                      {el.tipo} {tam} son{" "}
                      <span className="font-bold">{todas.length} artículos distintos</span> en la
                      lista de precios. Se está cobrando{" "}
                      <span className="font-bold">
                        {cobrado
                          ? `${cobrado.sku} · ${cobrado.descripcion}`
                          : cobrada || "ningún artículo todavía"}
                      </span>
                      {otras.length > 0 && (
                        <>
                          {" "}
                          y no{" "}
                          {otras.map((a, i) => (
                            <span key={a.sku}>
                              {i > 0 ? " ni " : ""}
                              {a.descripcion}
                            </span>
                          ))}
                        </>
                      )}
                      . Confírmalo con tu asesor antes de cerrar.
                    </p>
                  );
                })()}

              <p className="mt-6 mb-2 text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
                Técnica
              </p>
              <div className="flex flex-wrap gap-1.5">
                {TIPOS_LOGO.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setEleccion(partida.id, renglon.sku, enfocada, { tipo: t })}
                    /* LA TÉCNICA ELEGIDA TIENE QUE ANUNCIARSE, y no lo hacía.
                     * Siete botones donde uno está seleccionado y la única
                     * señal era el color: para un lector de pantalla los siete
                     * eran idénticos, y ninguna prueba podía afirmar cuál está
                     * puesta sin mirarle las clases de Tailwind. Es el mismo
                     * `aria-pressed` que ya llevan los chips de tamaño, de
                     * lugar y de talla. */
                    aria-pressed={el.tipo === t}
                    className={`press rounded-xl border px-2.5 py-1.5 text-[11px] font-bold ${
                      el.tipo === t
                        ? "border-primary bg-brand-50 text-primary"
                        : "border-border bg-card text-muted-foreground"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <label className="mt-6 flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={partida.express}
                  onChange={() => actualizarPartida(partida.id, { express: !partida.express })}
                  className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
                />
                <span>
                  <span className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                    <Zap className="size-3.5 text-warning" />
                    Producción prioritaria · {formatoMXN(CARGO_EXPRESS)}
                  </span>
                  <span className="block text-[11px] leading-snug text-muted-foreground">
                    Una vez por partida. Da prioridad en el taller; no promete un plazo.
                  </span>
                </span>
              </label>

              {/* ── LO QUE NO CABE EN NINGÚN BOTÓN ───────────────────────────
               * Pedido desde mostrador: "un cuadro de texto por si se necesita
               * hacer un ajuste más específico". Los botones cubren lo que el
               * catálogo sabe medir —tamaño, técnica, posición—; no cubren "que
               * quede un dedo arriba de la bolsa" ni "el azul como la muestra
               * que trajo". Eso se apuntaba en un papel y se perdía entre la
               * caja y el taller.
               *
               * NO TOCA NINGÚN CÁLCULO, y el pie lo dice: ni la medida, ni el
               * aro, ni el precio. Es una instrucción para quien borda. */}
              <label className="mt-6 block">
                <span className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
                  <PenLine className="size-3.5" />
                  ¿Algo más específico?
                </span>
                <textarea
                  value={el.nota ?? ""}
                  onChange={(ev) =>
                    setEleccion(partida.id, renglon.sku, enfocada, { nota: ev.target.value })
                  }
                  rows={2}
                  maxLength={240}
                  placeholder="Ej: que quede 2 cm arriba de la bolsa, alineado con el del otro lado."
                  data-testid="nota-del-bordado"
                  className="w-full resize-y rounded-xl border border-input bg-card px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-ring/15"
                />
                <span className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-[11px] text-muted-foreground">
                    Viaja con el pedido al taller. No cambia la medida ni el precio.
                  </span>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {(el.nota ?? "").length}/240
                  </span>
                </span>
              </label>
            </Bloque>

            {/* R6 y R21 · Como se va a autorizar este logotipo.
             * El modo NO se pregunta: sale de si el cliente dejo por donde
             * avisarle. Si hay celular o correo es remota --se le manda el
             * link--; si no, se autoriza aqui en mostrador. Un logotipo del
             * catalogo ya se bordo y aprobo antes: se salta la muestra. */}
            {el?.logo &&
              (() => {
                const a = situacionAutorizacion(
                  { celular: encabezado.telefono, correo: encabezado.correo },
                  "sin-respuesta",
                  !el.arteDelCliente,
                );
                return (
                  <div
                    className={`rounded-2xl border px-4 py-3 ${
                      a.estado === "autorizado"
                        ? "border-success/40 bg-success/8"
                        : a.modo === "remota"
                          ? "border-border bg-card"
                          : "border-warning bg-warning/10"
                    }`}
                  >
                    <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
                      <BadgeCheck className="size-3.5" />
                      Autorización del logotipo
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-foreground">
                      {a.siguiente}
                    </p>
                  </div>
                );
              })()}
          </>
        )}
      </div>

      {/* ═══ LA PRENDA · al centro y grande, que es lo que se mira ═══
       *
       * Estaba a la derecha, en una columna de 600 px que en tablet se
       * encogía a 520. Es la única pieza que el cliente mira por encima del
       * mostrador —"¿así me va a quedar?"— y competía por el ancho con siete
       * preguntas. Ahora las preguntas van arriba, una a la vez, y la prenda
       * se queda con el centro entero. */}
      <div className="mt-6">
        <div
          /* EL ANCHO SALE DEL ALTO DE LA PANTALLA, no al revés.
           *
           * La foto es 3:4, así que un `max-w` de 640 px la deja de 853 de
           * alto: con las opciones encima había que bajar para verle el pecho
           * a la prenda, que es justo donde va el bordado. Fijando el ancho en
           * `56vh × 0.75` el alto queda en 56 vh —la prenda entera, con sus
           * opciones arriba, sin mover la pantalla— y la proporción no se
           * toca, que es lo que mantiene válidas las coordenadas del bordado. */
          className="relative mx-auto w-full max-w-[min(560px,calc(70vh*0.75))] overflow-hidden rounded-3xl border border-border bg-secondary shadow-[var(--shadow-soft)]"
        >
          <div className="relative aspect-[3/4] w-full">
            {foto ? (
              <img
                src={vistaFoto}
                alt={`${partida.descripcion} — ${pos.nombre}`}
                className="absolute inset-0 size-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 grid place-items-center px-5 text-center">
                <div>
                  <ImageOff className="mx-auto size-7 text-muted-foreground/60" strokeWidth={1.2} />
                  <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
                    Foto real pendiente. La posición y el tamaño sí son los reales.
                  </p>
                </div>
              </div>
            )}

            {el && seVeDesdeAqui && (
              <div
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-[transform,width] duration-[420ms] ease-[cubic-bezier(0.76,0,0.24,1)]"
                style={{
                  left: `${enc.xPct}%`,
                  top: `${enc.yPct}%`,
                  /* Mismo criterio que la tira de arriba: el texto ocupa lo
                   * que midan sus letras, no lo que mida su tamaño. */
                  width: `${
                    (el.modo === "texto"
                      ? anchoTextoPct(enTalla(pos), el.texto, vistaMostrada)
                      : null) ?? anchoDelBordadoPct(enTalla(pos), el, vistaMostrada)
                  }%`,
                }}
              >
                {/* EL MARCADOR LATE MIENTRAS SE ELIGE: el bordado todavía no
                 * está generado ni firmado, así que la prenda tiene que seguir
                 * diciendo "aquí se está decidiendo", tenga ya arte puesto o
                 * no. Deja de latir hasta Modelado, donde ya es definitivo. */}
                <span className="pulse-ring relative block">
                  {arte ? (
                    <img
                      key={arte}
                      src={arte}
                      alt=""
                      data-testid="logo-sobre-la-prenda"
                      data-medida={
                        el.arte?.anchoCm != null && el.arte.altoCm != null
                          ? `${el.arte.anchoCm}x${el.arte.altoCm}`
                          : ""
                      }
                      className="pop-in w-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
                    />
                  ) : el.modo === "texto" && el.texto.texto.trim() ? (
                    <TextoEnLaPrenda texto={el.texto} relieve="fuerte" />
                  ) : (
                    <span className="grid aspect-square w-full place-items-center rounded-xl border-2 border-dashed border-white/85 bg-navy/25 px-1 text-center text-[11px] leading-tight font-bold text-white backdrop-blur-[1px]">
                      aquí
                    </span>
                  )}
                </span>
              </div>
            )}

            {/* LAS DEMÁS POSICIONES DE ESTA VISTA, BORDADAS Y A SU MEDIDA. Antes
             * eran un punto verde: con tres logotipos la prenda enseñaba uno.
             * Siguen siendo un blanco de toque que enfoca esa posición. */}
            {enEstaVista
              .filter((p) => p.clave !== enfocada)
              .map((p) => {
                const e = renglon.elecciones[p.clave]!;
                const pt = enTalla(p);
                const src = arteDeEleccion(e);
                const ancho =
                  (e.modo === "texto" ? anchoTextoPct(pt, e.texto, vistaMostrada) : null) ??
                  anchoDelBordadoPct(pt, e, vistaMostrada);
                return (
                  <button
                    key={p.clave}
                    type="button"
                    onClick={() => setEnfocada(p.clave)}
                    aria-label={`Ver ${p.nombre}`}
                    data-testid="bordado-en-la-prenda"
                    data-posicion={p.nombre}
                    className="press absolute -translate-x-1/2 -translate-y-1/2"
                    style={{
                      left: `${encuadreEnVista(p, vistaMostrada).xPct}%`,
                      top: `${encuadreEnVista(p, vistaMostrada).yPct}%`,
                      width: `${ancho}%`,
                    }}
                  >
                    {src ? (
                      <img
                        key={src}
                        src={src}
                        alt=""
                        onError={(ev) => {
                          (ev.currentTarget as HTMLImageElement).style.visibility = "hidden";
                        }}
                        className="pop-in w-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
                      />
                    ) : e.modo === "texto" && e.texto.texto.trim() ? (
                      <TextoEnLaPrenda texto={e.texto} relieve="fuerte" />
                    ) : (
                      <span className="grid aspect-square w-full place-items-center rounded-xl border-2 border-dashed border-white/85 bg-navy/25 px-1 text-center text-[11px] leading-tight font-bold text-white">
                        aquí
                      </span>
                    )}
                  </button>
                );
              })}

            {/* LA ETIQUETA DICE LO QUE SE VE EN ESTA VISTA. Decía siempre la
             * posición enfocada, así que en la espalda seguía diciendo «pecho
             * izquierdo». Ahora nombra los bordados de la vista, y debajo va el
             * tamaño y la medida de cada uno. */}
            <div className="absolute top-2.5 left-2.5 flex max-w-[calc(100%-4.5rem)] flex-col items-start gap-1">
              <span
                key={`${renglon.talla}-${vistaMostrada}-${enEstaVista.map((p) => p.clave).join()}`}
                data-testid="etiqueta-de-la-vista"
                className="animate-fade rounded-full bg-navy/85 px-2.5 py-1 text-[11px] font-bold text-white"
              >
                {renglon.talla} ·{" "}
                {marcadas.length === 0
                  ? pos.nombre
                  : enEstaVista.length > 0
                    ? enEstaVista.map((p) => p.nombre).join(" · ")
                    : `${vistaMostrada} · sin bordado`}
              </span>
              {enEstaVista.length > 0 && (
                <ul data-testid="datos-de-la-vista" className="flex flex-col items-start gap-1">
                  {enEstaVista.map((p) => {
                    const e = renglon.elecciones[p.clave]!;
                    return (
                      <li
                        key={p.clave}
                        data-posicion={p.nombre}
                        className="animate-fade rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold text-navy tabular-nums shadow-sm"
                      >
                        <span className="font-bold">{p.nombre}</span> · {NOMBRE_TAMANO[e.tamano]} ·{" "}
                        {medidaEnTexto(enTalla(p), e)}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            {foto && (
              <button
                type="button"
                onClick={() => setZoom(true)}
                aria-label="Ver de cerca"
                /* BLANCO DE DEDO: size-9 medía 36 px, por debajo del mínimo de
                 * 44 px con el que un dedo acierta sin mirar. */
                className="press absolute top-2 right-2 grid size-11 place-items-center rounded-full bg-white/90 text-navy shadow-md"
              >
                <Maximize2 className="size-4" />
              </button>
            )}
          </div>
        </div>
        {/* LAS CUATRO VISTAS. La que corresponde a la posición viene marcada;
         * tocar otra la enseña sin mover el bordado de sitio. */}
        {foto && foto.vistas.length > 1 && (
          <div className="mt-2 flex justify-center gap-1.5" data-testid="vistas-de-la-prenda">
            {foto.vistas.map(([nombre]) => {
              const act = nombre === vistaMostrada;
              return (
                <button
                  key={nombre}
                  type="button"
                  onClick={() => setVistaAMano(nombre)}
                  aria-pressed={act}
                  title={nombre}
                  className={`press overflow-hidden rounded-xl border-2 bg-secondary ${
                    act ? "border-primary" : "border-transparent opacity-65"
                  }`}
                >
                  {/* LA MINIATURA TAMBIÉN VA BORDADA: cada vista con los
                   * bordados que le tocan, a su medida. Era la foto lisa. */}
                  <span
                    className="block h-20 w-15"
                    data-testid={`miniatura-${nombre.replace(/\s+/g, "-")}`}
                  >
                    <BordadoCompuesto
                      foto={foto}
                      vista={nombre}
                      renglon={renglon}
                      mini
                      ajustar={enTalla}
                    />
                  </span>
                  <span className="sr-only">{nombre}</span>
                </button>
              );
            })}
          </div>
        )}
        <p className="mt-2 text-center text-[11px] leading-snug text-muted-foreground">
          {el && !seVeDesdeAqui && enEstaVista.length > 0 ? (
            <>
              Desde {vistaMostrada.toLowerCase()} se ve{enEstaVista.length > 1 ? "n" : ""}{" "}
              {enEstaVista.map((p) => p.nombre.toLowerCase()).join(" y ")}. El de{" "}
              {pos.nombre.toLowerCase()} sigue puesto.
            </>
          ) : el && !seVeDesdeAqui ? (
            <>
              El bordado de {pos.nombre.toLowerCase()} no se ve desde {vistaMostrada.toLowerCase()}.
              Sigue puesto.
            </>
          ) : (
            <>
              Así se va a ver el bordado en las {renglon.talla}
              {vistaAMano ? ` · viendo ${vistaMostrada.toLowerCase()}` : ""}.
              {renglones.length > 1 ? " Va igual en las demás tallas." : ""}
            </>
          )}
        </p>
      </div>

      {zoom && foto && (
        <button
          type="button"
          onClick={() => setZoom(false)}
          className="backdrop-in fixed inset-0 z-[60] grid place-items-center bg-navy/85 p-4 backdrop-blur"
          aria-label="Cerrar"
        >
          <img
            src={vistaFoto}
            alt=""
            className="pop-in max-h-full max-w-full rounded-xl object-contain"
          />
        </button>
      )}
    </div>
  );
}

/* UN PASO DE LA ENTREVISTA · abierto cuando toca, encogido cuando ya se
 * contestó.
 *
 * POR QUÉ CAMBIÓ. Los cuatro bloques se pintaban ABIERTOS A LA VEZ: talla,
 * posiciones, qué va ahí, tamaño y técnica, más la autorización. De golpe, la
 * pantalla entera. Reportado desde mostrador con todas sus letras: "está súper
 * difícil". Y lo estaba: no por lo que pide, sino por pedirlo todo junto sin
 * decir por dónde empezar.
 *
 * Ahora se pregunta de una en una. El paso abierto es el único que se ve
 * entero; los que ya se contestaron se encogen a un renglón que dice la
 * respuesta y se vuelve a abrir con un toque; los que todavía no tocan quedan
 * apagados, visibles —para que se sepa cuánto falta— pero sin nada que leer.
 *
 * NO ES UN ASISTENTE DE PANTALLAS. Todo sigue en la misma hoja y se puede
 * volver a cualquier paso con un toque, sin perder lo que viene después: el
 * orden es una sugerencia, no un riel.
 */
/* UN RENGLÓN DE LA ENTREVISTA · tres estados, y los tres se ven
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * QUÉ ERA, y por qué se rehace. `if (!abierto) return null`: un paso contestado
 * DESAPARECÍA. La idea era que la tira de pastillas de arriba dijera «dónde
 * estoy» y «qué llevo», y que la pregunta abierta se quedara sola con la
 * prenda. Dos consecuencias, y las dos se reportaron:
 *
 *   · Para corregir una respuesta había que reconocerla en una pastilla de
 *     120 px, arriba, fuera del sitio donde se contestó.
 *   · Y lo que quedaba en pantalla no era el formulario: era un hueco con una
 *     pregunta flotando. No se veía cuánto falta ni qué se lleva.
 *
 * QUÉ ES AHORA. Un renglón por pregunta, siempre, y su forma dice en qué estado
 * está — que es la petición literal: todo en el mismo formulario, presentado
 * poco a poco.
 *
 *   CONTESTADO   ✓  Lugar        Pecho izquierdo          [cambiar]
 *   ABIERTO      la pregunta grande, con sus controles
 *   PENDIENTE    ○  De qué color
 *
 * El contestado es un botón entero, así que corregir es un toque sobre la
 * respuesta misma. El pendiente NO es tocable a propósito: enseña el camino que
 * viene sin invitar a saltárselo, porque las preguntas de abajo dependen de las
 * de arriba —el bastidor depende del lugar, el precio del tamaño—.
 */
function Bloque({
  n,
  titulo,
  corto,
  ayuda,
  children,
  abierto = true,
  hecho = false,
  resumen,
  detalle,
  detalleTestId,
  onAbrir,
}: {
  n: number;
  titulo: string;
  /** El nombre corto, para el renglón ya contestado. La pregunta entera no cabe
   *  en la columna de la etiqueta y empuja la respuesta. */
  corto: string;
  ayuda?: string;
  children: React.ReactNode;
  /** El único que se pinta entero. */
  abierto?: boolean;
  /** Ya tiene respuesta: se encoge a un renglón con ella. */
  hecho?: boolean;
  /** La respuesta, en una línea, para el estado encogido. */
  resumen?: React.ReactNode;
  /** Un segundo renglón del encogido, para lo que el sistema averiguó solo
   *  —cuántos hilos trae el arte, cuánto cuesta digitalizarlo—. */
  detalle?: React.ReactNode;
  /** Su gancho de prueba, cuando ese detalle es un dato que se comprueba desde
   *  fuera. Sin esto llevaría uno genérico por número de paso. */
  detalleTestId?: string;
  onAbrir?: () => void;
}) {
  /* ── CONTESTADO ─────────────────────────────────────────────────────── */
  if (!abierto && hecho) {
    return (
      <button
        type="button"
        onClick={onAbrir}
        data-testid={`paso-${n}`}
        data-estado="hecho"
        className="press flex w-full items-center gap-3 rounded-2xl border-2 border-success/40 bg-success/8 px-3.5 py-3 text-left transition-colors duration-200"
      >
        <Check className="palomea size-4 shrink-0 text-success" strokeWidth={3.5} aria-hidden />
        <span className="w-20 shrink-0 text-[11px] font-bold tracking-[0.12em] text-success uppercase">
          {corto}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold text-foreground">
            {resumen ?? "sin respuesta"}
          </span>
          {detalle && (
            <span
              className="block truncate text-[12px] text-muted-foreground"
              data-testid={detalleTestId ?? `detalle-paso-${n}`}
            >
              {detalle}
            </span>
          )}
        </span>
        <span className="shrink-0 text-[11px] font-bold tracking-[0.12em] text-azure uppercase">
          cambiar
        </span>
      </button>
    );
  }

  /* ── PENDIENTE ──────────────────────────────────────────────────────── */
  if (!abierto) {
    return (
      <div
        data-testid={`paso-${n}`}
        data-estado="pendiente"
        className="flex items-center gap-3 rounded-2xl border border-dashed border-border px-3.5 py-3"
      >
        <span
          aria-hidden
          className="size-4 shrink-0 rounded-full border-2 border-dashed border-muted-foreground/50"
        />
        <span className="text-[13px] font-semibold text-muted-foreground/80">{corto}</span>
      </div>
    );
  }

  /* ── ABIERTO · la pregunta, sola y grande ────────────────────────────
   *
   * Sin el círculo del número —el renglón de arriba ya dice cuántas van— y con
   * el título al tamaño que le toca a lo único que hay que contestar. La
   * tipografía de marca (Playfair) separa la PREGUNTA de las opciones, que van
   * en Geist: el contraste entre las dos es la señal de jerarquía, no el tamaño
   * solo. */
  return (
    <section
      className="entra-escena rounded-2xl border-2 border-azure/45 bg-card p-4 shadow-[var(--shadow-soft)] sm:p-5"
      data-paso={n}
      data-testid={`paso-${n}`}
      data-estado="abierto"
    >
      <h3 className="font-marca text-[19px] leading-tight font-semibold text-balance text-foreground sm:text-[22px]">
        {titulo}
      </h3>
      {/* La ayuda se topa en 64 caracteres: heredaba el ancho de la hoja y
       * llegaba a 176 por renglon, casi el triple del limite de lectura. */}
      {ayuda && (
        <p className="mt-1 max-w-[64ch] text-[13px] leading-relaxed text-muted-foreground">
          {ayuda}
        </p>
      )}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/* ── Logotipo: dos caminos, IGUALES PARA TODO EL MUNDO ─────────────────────
 * 1. Los logotipos que ya existen a nombre de ese cliente: se listan.
 * 2. El índice completo, o el arte que trae (celular o tablet).
 *
 * El primer camino ya no depende de por dónde se capturó al cliente. Ver
 * `logotiposANombreDe` en `@/lib/logos-busqueda`, que es donde está contado
 * por qué esa diferencia era un defecto y no una regla.
 */

/** Los centímetros del arte, para poder compararlo contra el máximo.
 *
 * El tamaño elegido dice cuánto debe medir el LADO MAYOR en esa posición
 * (`cmDeTamano`); la imagen dice en qué proporción. De las dos sale el
 * rectángulo real, que es lo que el aro tiene que aguantar. Sin imagen cargada
 * no se inventa una proporción: se devuelve null y quien llama lo dice. */
/** El arte del cliente, ya recortado y listo para el bastidor.
 *
 * El recorte NO es opcional y no vive detrás de un botón. Un arte que llega del
 * celular trae fondo, margen y cuadro; montado así en el aro, lo que se tensa y
 * se borda incluye el aire de alrededor, y el logotipo sale chico y descentrado
 * dentro de un bastidor que se creía lleno. El ERP lo resuelve a mano —captura,
 * Paint, recortar al contorno, marcar los puntos del manual de medidas— y eso
 * es justo lo que aquí tiene que pasar solo, en cuanto entra la imagen.
 *
 * Lo que devuelve es el PNG con alfa, sus píxeles —de donde sale la proporción
 * real, ya sin margen— y la bitácora de lo que se le hizo, que es lo que
 * después se enseña como desglose.
 *
 * DECIA «EL JPG DEL SISTEMA» Y HACE TIEMPO QUE NO LO ES. El pipeline entrega
 * PNG con canal alfa desde que se midieron los 210 logotipos reales del blob
 * (`logo-imagen.ts:140-199`). Dejar escrito «JPG» aquí hacía creer que el
 * formato que el ERP recibe ya estaba resuelto, y no lo está: el archivo que
 * sube mostrador es un JPG de 350 px y lo arma `formato-para-el-erp.ts`, que
 * todavía no tiene a dónde mandarlo. */
export type ArtePreparado = {
  png: string;
  /* EL RESULTADO COMPLETO, no solo la imagen.
   *
   * Aquí se devolvían el PNG, sus píxeles y la bitácora, y el resto del trabajo
   * del compilador —contorno, aro, clave de tamaño, confianza— se perdía en
   * cuanto la función devolvía. Ese contorno es lo que el ERP exige recibir, y
   * es lo que arma el XML del alta: sin él no hay nada que mandar. Ahora viaja
   * entero, y de aquí lo toman la partida (`Eleccion.arte`) y la pantalla de
   * envío al sistema. */
  resultado: import("@/lib/logo-imagen").Resultado;
  /** El mismo arte con efecto de bordado, para ENSEÑARLO. Nunca para medirlo:
   *  la puntada agrega luces y sombras por diseño. `null` si no se pudo
   *  calcular. Ver `conTexturaDeBordado` en `logo-imagen.ts`. */
  bordado: string | null;
  anchoPx: number;
  altoPx: number;
  bitacora: readonly string[];
  /** Los puntos del contorno que marcaron los límites del logotipo. */
  puntos: number;
};

/** Lo que sale de preparar el arte: o el arte listo con las etapas del
 *  pipeline en imagen y los hilos leídos, o la lista de qué volver a tomar. En
 *  «volver a tomar» NO hay arte: no se inventa un recorte de una foto que no
 *  alcanza. */
type ArteRecibido =
  | {
      tipo: "listo";
      arte: ArtePreparado | null;
      logotipo: LogotipoPreparado;
      mapa: Mapa | null;
    }
  | { tipo: "volver-a-tomar"; volverATomar: string[]; logotipo: LogotipoPreparado };

async function prepararElArte(
  src: string,
  posicionClave: string,
  onEtapa?: (a: AvisoDeEtapa) => void,
): Promise<ArteRecibido> {
  /* EL PUNTO DE ENTRADA ÚNICO primero: pre-análisis, detector, recorte, fondo,
   * centrado, vector y puntada, avisando cada etapa EN VIVO a la estación. Si
   * la foto no alcanza, aquí se para y se dice qué repetir. */
  const m = await import("@/lib/vector/preparar-logotipo");
  const logotipo = await m.prepararLogotipo(src, {
    posicion: posicionClave || null,
    ...(onEtapa ? { onEtapa } : {}),
  });
  if (logotipo.estado === "volver-a-tomar") {
    return { tipo: "volver-a-tomar", volverATomar: logotipo.volverATomar, logotipo };
  }
  /* EL AJUSTE DEL ERP SOBRE EL LOGOTIPO YA RECORTADO, no sobre la foto cruda:
   * aquí corría `ajustarLogotipo(src)` y volvía a recortar la foto entera. Los
   * hilos se leen del mismo final, con el catálogo IRIS. */
  const [r, mapa] = await Promise.all([
    m.ajustarParaElErpDesde(logotipo, posicionClave),
    m.leerHilosDelLogotipo(logotipo).catch(() => null),
  ]);
  return { tipo: "listo", arte: r ? artePreparadoDe(r) : null, logotipo, mapa };
}

/** El resultado del compilador, en la forma que guarda la pantalla. */
function artePreparadoDe(r: import("@/lib/logo-imagen").Resultado): ArtePreparado | null {
  if (!r.lista) return null;
  return {
    resultado: r,
    png: r.lista.png,
    bordado: r.bordado?.png ?? null,
    anchoPx: r.lista.ancho,
    altoPx: r.lista.alto,
    bitacora: r.bitacora,
    puntos: r.vertices.length,
  };
}

/* ═══ EL CAMINO AUTOMÁTICO · lo que el sistema decide solo, y cómo lo dice ══
 *
 * El cliente sólo sube su logotipo. Fondo, hilos, vector y medida salen de la
 * propuesta del sistema y se ANOTAN COMO TALES —«propuesta aceptada por
 * omisión»—, nunca como si una persona las hubiera revisado. «Corregir algo»
 * abre el ajuste de siempre y cualquiera de las cuatro se cambia ahí. */

/** El fondo: se aplica lo que propuso el pipeline y se dice que fue así. */
function fondoPorOmision(l: LogotipoPreparado): DecisionDeFondo {
  const e = l.etapas.find((x) => x.id === "quitar-fondo");
  const quitado = e?.estado === "hecha";
  const que = e?.que || (quitado ? "Se quitó el fondo." : "No había fondo que quitar.");
  return {
    decision: quitado ? "quitado" : "conservado",
    propuesta: quitado ? "quitar" : "dejar",
    razon: `Propuesta del sistema aceptada por omisión: ${que}`,
    siguioPropuesta: true,
  };
}

/** Lo que el ajuste escribe en la elección: medida, aro, clave, posición y,
 *  si el ajuste derivó uno de los tres de mostrador, el tamaño. Lo comparten
 *  el `onResuelto` del ajuste y el camino automático. */
function parcheDelAjuste(
  r: AjusteDeLogotipo,
  aro: number | null,
  posicion: string,
): { arte: Partial<ArteAjustado>; tamano: Eleccion["tamano"] | undefined } {
  return {
    arte: {
      anchoCm: r.final.anchoCm,
      altoCm: r.final.altoCm,
      aro,
      claveTamano: r.tamano.clave ?? "",
      posicionAjuste: posicion,
    },
    tamano: TAMANO_DE_NOMBRE[r.tamano.nombre ?? ""],
  };
}

/** La medida al máximo de la posición: la MISMA cuenta que hace el ajuste del
 *  bordado al abrir (`ajustarLogotipo` de `ajuste-logo.ts` con `alMaximo`), y
 *  el mismo parche que escribe su `onResuelto`. `null` si la posición o la
 *  talla no tienen medida capturada: la pantalla lo enseña como pendiente. */
function medidaAlMaximo(e: {
  proporcion: number;
  posicion: string;
  talla: string;
  modelo: string;
  lista: Lista;
}): ReturnType<typeof parcheDelAjuste> | null {
  if (!e.posicion || !(e.proporcion > 0)) return null;
  const r = ajustarALaPosicion({
    anchoCm: 10 * e.proporcion,
    altoCm: 10,
    posicion: e.posicion,
    talla: e.talla,
    modelo: e.modelo,
    tipo: 1,
    lista: e.lista,
    alMaximo: true,
  });
  if (esFallo(r)) return null;
  const diagonal = Math.hypot(r.final.anchoCm, r.final.altoCm);
  const aro = aroParaLaPosicion(topeDeLaPosicionElegida(r.posicion.clave), diagonal).aro;
  return parcheDelAjuste(r, aro, e.posicion);
}

/** Versión de quien produjo el arte vectorial del camino automático. */
const VERSION_DEL_ARTE_AUTOMATICO = "preparar-logotipo/1";

/** El vector que pasó la compuerta, como `ArteVectorial` para Diseño. `null`
 *  si no pasó: entonces viaja «sin vectorizar» y Diseño lo traza. */
async function arteVectorialPorOmision(
  l: LogotipoPreparado,
  fondo: DecisionDeFondo,
  caja: CajaNormalizada | undefined,
  medida: { anchoCm?: number | null; altoCm?: number | null } | null,
): Promise<ArteVectorial | null> {
  if (!l.vectorOfrecible || !l.compilado) return null;
  const { arteDesdeCompilado } = await import("@/lib/paquete-arte/desde-compilado");
  const huella = await sha256DeDataUrl(l.imagenes.original);
  const arte = arteDesdeCompilado(l.compilado, {
    sha256Original: huella.hex,
    codigoLogotipo: null,
    deteccion: {
      caja: caja ?? { x: 0, y: 0, w: 1, h: 1 },
      confianza: l.deteccion.score ?? l.preAnalisis.confianza,
      /* NADIE LA CONFIRMÓ: la encontró el sistema y se aceptó por omisión. */
      confirmadaPorPersona: false,
      texto: null,
      etiqueta: caja
        ? `Caja encontrada por el sistema (${l.deteccion.detector === "red" ? "detector de red" : "localizador clásico"}) y aceptada por omisión, sin confirmación en pantalla.`
        : "El sistema no reportó caja: se declara la foto completa, sin confirmación en pantalla.",
      marcaTerceros: false,
    },
    fondo,
    ...(l.fidelidad ? { fidelidad: l.fidelidad } : {}),
    costoUsd: 0,
    msTotal: Math.round(l.medicion.msTotal),
    version: VERSION_DEL_ARTE_AUTOMATICO,
  });
  const ancho = medida?.anchoCm;
  const alto = medida?.altoCm;
  if (!arte || ancho == null || alto == null) return arte;
  /* La medida del vector es la del bordado, igual que en el portal. */
  const mm = (cm: number) => Math.round(cm * 100) / 10;
  return {
    ...arte,
    vector: {
      ...arte.vector,
      svg: arte.vector.svg.replace(
        /width="[\d.]+mm" height="[\d.]+mm"/,
        `width="${mm(ancho)}mm" height="${mm(alto)}mm"`,
      ),
      anchoMm: mm(ancho),
      altoMm: mm(alto),
    },
  };
}

/** La elección del arte que corresponde al vector (o a su falta). */
function eleccionPorOmision(l: LogotipoPreparado, conVector: boolean): EleccionDelArte {
  const en = new Date().toISOString();
  return conVector
    ? {
        /* Aprobado POR OMISIÓN: pasó la compuerta de fidelidad y nadie lo
         * rechazó. «Corregir algo» lo revisa en el portal. */
        arte: "vector-aprobado",
        confianzaDelVector: null,
        veredictoDelVector: null,
        vectorRechazado: false,
        png: null,
        declaracion: null,
        en,
      }
    : {
        arte: "trazo-fallido",
        confianzaDelVector: null,
        veredictoDelVector: null,
        vectorRechazado: false,
        png: l.imagenes.final,
        declaracion: declaracionDelArte("trazo-fallido", null),
        en,
      };
}

const hexDe = (c: { r: number; g: number; b: number }) =>
  `#${[c.r, c.g, c.b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;

/** Lo que enseña `ResultadoDelLogotipo`, con lo que de verdad se calculó. */
function resultadoDelLogotipo(
  l: LogotipoPreparado,
  etapas: readonly EtapaAutomatica[],
  mapa: Mapa | null,
  medida: { anchoCm?: number | null; altoCm?: number | null } | null,
): ResultadoAutomatico {
  const hilos = mapa?.areas.map((a) => ({
    nombre: a.hiloNombre ?? "Sin hilo asignado",
    clave: a.hiloClave ?? "Sin clave",
    hex: a.hiloRgb || hexDe(a.color),
  }));
  return {
    recibida: l.imagenes.original,
    recortada: l.imagenes.final,
    conPuntada: l.imagenes.conPuntada,
    vectorUrl: l.imagenes.vector,
    etapas: [...etapas],
    ...(medida?.anchoCm != null && medida.altoCm != null
      ? { medidaCm: { ancho: medida.anchoCm, alto: medida.altoCm } }
      : {}),
    ...(hilos?.length ? { hilos } : {}),
    ...(mapa?.catalogoDemo
      ? { avisoHilos: AVISO_SUGERENCIA || "Hilos de un catálogo de prueba" }
      : {}),
    confianza: {
      porcentaje: l.preAnalisis.confianza * 100,
      veredicto: l.preAnalisis.veredicto,
    },
    estado:
      l.estado === "volver-a-tomar" ? "volver-a-tomar" : l.vectorOfrecible ? "listo" : "sin-vector",
    volverATomar: l.volverATomar,
  };
}

/** Lo que enseña la pantalla del camino automático mientras trabaja y al acabar. */
type ResultadoAutomatico = Omit<
  PropsResultadoDelLogotipo,
  "onCorregir" | "onOtraFoto" | "onSeguir"
>;
type VistaAutomatica = {
  foto: string;
  etapas: EtapaAutomatica[];
  terminado: boolean;
  /** Ya se vio el check final (o se tocó «Saltar»): toca el resultado. */
  alResultado: boolean;
  resultado: ResultadoAutomatico | null;
};

const ETAPAS_AL_ARRANCAR = (): EtapaAutomatica[] =>
  ORDEN_DE_ETAPAS.map((id, i) => ({ id, estado: i === 0 ? "empieza" : "pendiente", que: "" }));

/** Lo que de todo el resultado del compilador tiene que sobrevivir al cierre de
 *  la pantalla: lo que el ERP exige para dar de alta el logotipo. Ver
 *  `ArteAjustado` en `calculo.ts`. */
function arteAjustadoDe(p: ArtePreparado): ArteAjustado {
  const r = p.resultado;
  return {
    aro: r.aro,
    anchoCm: r.anchoCm,
    altoCm: r.altoCm,
    vertices: r.vertices,
    segmentos: r.segmentos,
    claveTamano: r.claveTamano?.clave ?? "",
    confianza: r.confianza,
    anchoPx: p.anchoPx,
    altoPx: p.altoPx,
  };
}

/** El arte de la elección antes de que el compilador deje un contorno: sin
 *  vértices y con confianza cero, que es lo que de verdad se sabe. */
const ARTE_SIN_CONTORNO: ArteAjustado = {
  aro: null,
  anchoCm: null,
  altoCm: null,
  vertices: [],
  segmentos: [],
  claveTamano: "",
  confianza: 0,
  anchoPx: 0,
  altoPx: 0,
};

/** El nombre de tamaño que deriva el ajuste, en el tamaño que cobra el
 *  pedido. «Extra Grande» no tiene botón en mostrador y no se traduce a otro:
 *  el tamaño se queda como estaba y el ajuste lo dice con su clave. */
const TAMANO_DE_NOMBRE: Readonly<Record<string, Eleccion["tamano"]>> = {
  Chico: "chico",
  Mediano: "mediano",
  Grande: "grande",
};

/** La misma proporción del arte, con el lado mayor a `cm`: lo que hace un
 *  botón de tamaño sobre un logotipo que el ajuste ya midió. */
function arteConMedidaDeTamano(e: Eleccion, cm: number): ArteAjustado {
  const a = arteConAjuste(e) ?? ARTE_SIN_CONTORNO;
  const prop = a.anchoCm && a.altoCm ? a.anchoCm / a.altoCm : 1;
  const r = (v: number) => Math.round(v * 10) / 10;
  return {
    ...a,
    anchoCm: prop >= 1 ? r(cm) : r(cm * prop),
    altoCm: prop >= 1 ? r(cm / prop) : r(cm),
    medidaFijada: true,
  };
}

/** Qué tanto del encuadre de la posición ocupa el bordado sobre la foto.
 *
 *  LA MEDIDA DEL AJUSTE MANDA cuando existe: el encuadre mide el máximo de la
 *  posición, y el bordado ocupa de él lo que su medida ocupa del máximo en
 *  centímetros. Sin ajuste, el factor del tamaño elegido, como siempre. */
function anchoDelBordadoPct(pos: PosicionPrevia, e: Eleccion, vistaMostrada: string): number {
  /* Sin posición del catálogo el ajuste no resuelve, pero la medida que una
   * persona fijó sí se dibuja: sin validar, y el ajuste lo dice. */
  const a = arteConAjuste(e);
  const cm = medidaDelAjuste(e)?.anchoCm ?? (a?.medidaFijada ? a.anchoCm : null);
  if (cm != null && pos.maxCm != null && pos.maxCm > 0) {
    return encuadreEnVista(pos, vistaMostrada).anchoMaxPct * Math.min(1, cm / pos.maxCm);
  }
  return anchoPreviaPct(pos, e.tamano, vistaMostrada);
}

function useMedidaDelArte(src: string, cmDestino: number | null) {
  const [prop, setProp] = useState<number | null>(null);
  useEffect(() => {
    let vivo = true;
    if (!src) {
      setProp(null);
      return;
    }
    const img = new Image();
    img.onload = () => {
      if (vivo && img.naturalHeight > 0) setProp(img.naturalWidth / img.naturalHeight);
    };
    img.src = src;
    return () => {
      vivo = false;
    };
  }, [src]);
  if (cmDestino == null || prop == null) return { anchoCm: null, altoCm: null };
  const redondear = (v: number) => Math.round(v * 10) / 10;
  return prop >= 1
    ? { anchoCm: redondear(cmDestino), altoCm: redondear(cmDestino / prop) }
    : { anchoCm: redondear(cmDestino * prop), altoCm: redondear(cmDestino) };
}

function Logo({
  el,
  sku,
  talla,
  cliente,
  cmDestino,
  onElegir,
  onEstado,
  onRetener,
  saludados,
  mapaLeido,
  setMapaLeido,
  fondoDelArte,
  setFondoDelArte,
  setArteVectorial,
  salidaDelPortal,
  setSalidaDelPortal,
  setEleccionDelArte,
  onAjusteDelBordado,
  onMoverLugar,
  fotoDeLaPrenda,
  lugarElegido,
}: {
  /** El lugar que ya se confirmó en «¿en qué parte va?». */
  lugarElegido: string;
  /** La foto real de la prenda de la partida. */
  fotoDeLaPrenda: { principal: string } | null;
  /** El ajuste eligió otro lugar de la prenda: el bordado se muda a él.
   *  Devuelve `false` si no se pudo (ese lugar ya tiene su bordado). */
  onMoverLugar: (clavePrevia: string, parche: Partial<Eleccion>) => boolean;
  /** Lo que el portal ya entregó para este bordado, y cómo anotarlo. Vive
   *  fuera de `Logo` porque `Logo` se desmonta con la pregunta 3. */
  salidaDelPortal: SalidaDelPortal | null;
  setSalidaDelPortal: (s: SalidaDelPortal | undefined) => void;
  setEleccionDelArte: (e: EleccionDelArte | null) => void;
  /** ESCRIBE EN LA ELECCIÓN lo que decide el ajuste: medida, aro, clave,
   *  posición y tamaño. Es la única fuente: la prenda, el carrito, la ficha y
   *  el PDF lo derivan de ahí. */
  onAjusteDelBordado: (parche: Partial<Eleccion>) => void;
  el: Eleccion;
  /** EL SKU REAL DE LA PARTIDA, no un modelo de ejemplo.
   *
   *  Aquí iba `modelo="PLCGCCFJ62"` escrito a mano —un Polo Caballero— y el
   *  ajuste del bordado salía SIEMPRE de las posiciones de ese polo: daba igual
   *  que el cliente hubiera pedido una bata, una filipina o una gorra. La
   *  medida máxima, el aro, la clave de tamaño y el PRECIO se calculaban contra
   *  la prenda equivocada, y nada en pantalla lo decía.
   *
   *  El catálogo del ERP solo cubre Polo Caballero —18 de 512 prendas—, así que
   *  con el SKU real la mayoría se queda sin posiciones. Eso no es una
   *  regresión: es el hueco que estaba tapado. `posicionesDeLaPrenda` lo
   *  declara y la pantalla lo enseña. */
  sku: string;
  /** LA TALLA REAL DE LA PARTIDA, no una de ejemplo.
   *
   *  Aquí el estudio arrancaba en `"0L"` escrito a mano y nada lo sincronizaba
   *  con la talla vendida. El máximo de bordado está tabulado TALLA POR TALLA,
   *  así que un pedido de 4L se medía, se encajaba, se le derivaba el tamaño y
   *  se le ponía precio con la regla de 0L —y el precio del logotipo va de
   *  $38.79 a $111.21 según el tamaño que salga—.
   *
   *  Se notaba poco porque 0L es una de las cinco tallas que TODAS las
   *  posiciones cubren: el camino de error nunca fallaba, solo contestaba la
   *  pregunta equivocada. */
  talla: string;
  cliente: string;
  cmDestino: number | null;
  onElegir: (clave: string, nombre: string, arteDelCliente: boolean, arte?: ArteAjustado) => void;
  /** EN QUÉ VA EL LOGOTIPO, en un renglón, hacia arriba.
   *
   * Los hilos que se leyeron y el cargo de digitalización viven en el estado de
   * este componente, y este componente se desmonta en cuanto la entrevista pasa
   * al paso 4. El dato se iba con él: para saber cuántos hilos trae el logotipo
   * había que volver a abrir el paso 3, o el estudio. Se sube a la tira de
   * pasos, que es lo único de esta pantalla que siempre está a la vista. */
  onEstado: (texto: string | null) => void;
  /** Qué artes ya se saludaron, incluido lo que preparamos nosotros. Lo tiene
   *  `Editor` porque sobrevive al desmontaje de este componente. */
  saludados: React.RefObject<Set<string>>;
  /** Los hilos que el sistema leyó de este arte, y cómo avisar que cambiaron.
   *  También los guarda `Editor`, por la misma razón. */
  mapaLeido: Mapa | null;
  setMapaLeido: (m: Mapa | null) => void;
  /** QUÉ SE DECIDIÓ DEL FONDO DE ESTE ARTE, y cómo avisar que cambió. Lo
   *  guarda `Editor` por lo mismo que los hilos: es de la ficha del logotipo y
   *  tiene que sobrevivir a que la entrevista pase al paso 4. Lo escriben las
   *  dos vías —la parada de la recepción y el portal del estudio— en el mismo
   *  campo. */
  fondoDelArte: DecisionDeFondo | null;
  setFondoDelArte: (f: DecisionDeFondo | null) => void;
  /** EL ARTE VECTORIAL QUE SALIÓ DEL PORTAL DEL ESTUDIO, hacia el cierre. Sube
   *  sin pasar por el estado de este componente: aquí no se pinta, y guardarlo
   *  sólo serviría para tener dos copias del mismo trazo.
   *
   *  `null` es la ruta de escape —se siguió sin vectorizar—, y se anota: el
   *  cierre lo dice con esas palabras en vez de callar que no hay carpeta. */
  setArteVectorial: (a: ArteVectorial | null | undefined) => void;
  /** Hay una pantalla de este componente encima, o un arte a medio preparar:
   *  la entrevista de arriba tiene que quedarse quieta hasta que se suelte. Sin
   *  esto, contestar la pregunta 3 desmonta este componente y se lleva consigo
   *  la recepción del logotipo y el ajuste del bordado. */
  onRetener: (reteniendo: boolean) => void;
}) {
  /* La sucursal decide la tasa de IVA, y la tasa decide lo que se le dice al
   * cliente que cuesta la digitalización. 16 % nacional, 8 % en frontera. */
  const { encabezado } = usePedido();
  const sucursalDelPedido = encabezado.sucursal;
  /* La lista del pedido, no una constante: el estudio cotizaba siempre en
   * MENUDEO y enseñaba el monto sin decir de cuál de las cuatro listas reales
   * salía, en la pantalla que el cliente aprueba sobre el mostrador. */
  const listaDelPedido = listaValida(encabezado.lista);
  const arteSrc = el.arteDelCliente && el.logoNombre.startsWith("data:") ? el.logoNombre : "";
  const derivada = useMedidaDelArte(arteSrc, cmDestino);
  /* La medida que escribió una persona gana sobre la que deriva el sistema.
   * Se suelta al cambiar de arte: el tamaño era de aquel logotipo. */
  /* NO ES ESTADO DE ESTA PANTALLA: se lee de la elección. Como `useState`
   * vivía aquí, la medida que se fijaba en el ajuste nunca llegaba a la
   * partida —la prenda, el precio, la ficha y el PDF seguían con la de
   * antes— y se perdía en cuanto este componente se desmontaba. */
  const arteDelBordado = arteConAjuste(el);
  const medidaAMano =
    arteDelBordado?.medidaFijada && arteDelBordado.anchoCm != null && arteDelBordado.altoCm != null
      ? { ancho: arteDelBordado.anchoCm, alto: arteDelBordado.altoCm }
      : null;
  const anchoDelArte = medidaAMano?.ancho ?? derivada.anchoCm;
  const altoDelArte = medidaAMano?.alto ?? derivada.altoCm;
  /** Escribe en el arte de la elección, sobre lo que ya tiene. */
  const escribirArte = (parche: Partial<ArteAjustado>, extra: Partial<Eleccion> = {}) => {
    const arte: ArteAjustado = { ...(arteDelBordado ?? ARTE_SIN_CONTORNO), ...parche };
    onAjusteDelBordado({ ...extra, arte });
  };
  /* LA BÚSQUEDA Y LOS LOGOTIPOS DEL CLIENTE YA NO VIVEN AQUÍ. Los tiene
   * `DeDondeSale`, que es la pantalla que los enseña: tenerlos también en este
   * componente significaba dos copias del mismo estado y dos importaciones
   * dinámicas del índice de 28 000 logotipos por cada render de la pregunta 3. */
  const [qr, setQr] = useState(false);
  const [estudio, setEstudio] = useState(false);
  /* El mapa de hilos por área. Se abre desde aquí porque es donde ya está el
   * arte del cliente: mandarla a otra pantalla a decir de qué color va el
   * bordado sería partir en dos una sola decisión. */
  const [hilos, setHilos] = useState(false);
  /* La foto recién recibida: la estación trabaja a la vista y, al acabar, el
   * resultado se queda en pantalla. Nada que confirmar: el sistema ya decidió
   * fondo, hilos, vector y medida, y «Corregir algo» los cambia. */
  const [recepcion, setRecepcion] = useState(false);
  const [auto, setAuto] = useState<VistaAutomatica | null>(null);
  /* Cada foto es una corrida; una más nueva (u «otra foto», o quitar el
   * logotipo) deja a la anterior sin permiso de escribir en el pedido. */
  const corrida = useRef(0);
  useEffect(
    () => () => {
      corrida.current += 1;
    },
    [],
  );
  /* Por que el arte del cliente no se pudo preparar, cuando pasa. `null` es
   * lo normal. Ver el `catch` de `trabajarLaFoto` mas abajo. */
  const [noSePudoPreparar, setNoSePudoPreparar] = useState<string | null>(null);
  /* El mapa que salió de esa lectura. Se pasa al estudio para no volver a
   * leer lo mismo ni pedirle a nadie que toque un botón para repetirlo.
   *
   * VIVE EN `Editor`, no aquí, y por la misma razón que `saludados`: este
   * componente se desmonta al contestar la pregunta 3, así que como estado
   * propio los hilos leídos se perdían al cerrar la recepción y el ajuste
   * abría el acto de los colores en blanco. */
  /* QUÉ ARTE YA SE SALUDÓ. Existe para que la recepción se dispare por el ARTE
   * y no por el botón que lo trajo: hay cuatro caminos —tablet, celular por QR,
   * el compilador de medidas y el estudio de diseño— y cablear cada uno era
   * garantía de olvidar alguno. De hecho se olvidó el del celular. Lo que
   * cambia es el logotipo; eso es lo que hay que escuchar.
   *
   * ES UNA REF Y NO UN ESTADO a propósito. Como estado entraba en las
   * dependencias del efecto, y anotarlo ahí mismo hacía que el efecto se
   * limpiara y volviera a correr: la segunda pasada salía por la guarda y la
   * primera quedaba cancelada a media preparación, con la recepción sin abrir
   * nunca. No es un dato que la pantalla dibuje; es memoria del efecto.
   *
   * Y NO VIVE AQUÍ, VIVE EN `Editor`: una ref nace vacía en cada montaje, y
   * este componente se monta y se desmonta con la pregunta 3. Al volver a ella
   * la memoria estaba en blanco y el mismo logotipo se recibía otra vez, con su
   * preparación entera y su «¡Recibimos tu logo!» encima.
   *
   * El conjunto guarda también el arte que preparamos NOSOTROS —el recorte, el
   * aplanado, el contorno—, porque tampoco es arte nuevo del cliente: es el
   * mismo logotipo listo para bordar. Sin eso, retocarlo dentro del estudio
   * reabría la recepción encima y tiraba la medida que el retoque acababa de
   * fijar. */
  /* El arte COMO LLEGÓ, guardado aparte para poder enseñar el antes y el
   * después dentro del bastidor. `el.logoNombre` solo guarda uno, y el que
   * guarda es el que se va a bordar. */
  const [arteComoLlego, setArteComoLlego] = useState("");
  /* El recorte automático y su bitácora: el desglose de lo que se le hizo al
   * arte antes de montarlo en el bastidor. */
  const [preparado, setPreparado] = useState<ArtePreparado | null>(null);
  /* Lo que devolvió el pipeline de la foto: la original contra el recorte
   * limpio y centrado, para que la recepción ENSEÑE lo que hizo el sistema. */
  const [logotipo, setLogotipo] = useState<LogotipoPreparado | null>(null);
  /* Qué volver a tomar, cuando la foto no alcanza. Vacío es lo normal. */
  const [volverATomar, setVolverATomar] = useState<string[]>([]);
  /* La posición y la talla del estudio viven aquí porque las comparten dos
   * paneles: el mapa de posiciones del frente y el ajuste. Tocar una posición
   * en el mapa tiene que mover el ajuste, y al revés. */
  /* Arranca en la posición más común de UNITAM —lado izquierdo, R4— y no en la
   * primera del catálogo, que resultaba ser una manga. Que la que viene puesta
   * sea la de todos los días es lo que ahorra el toque en la mayoría de los
   * pedidos. */
  const posicionPropuesta = useMemo(() => {
    /* Lado izquierdo (R4) y DE BORDADO. La clave representativa del encuadre
     * salía de la sublínea 05 —Impreso DTF—, así que el estudio abría con una
     * posición de impreso mientras la técnica era bordado, y el propio motor
     * avisaba de la incompatibilidad. */
    /* DE LA PRENDA DE LA PARTIDA, no de un polo escrito a mano. Si esta prenda
     * no tiene posiciones en el catálogo del ERP, `deBordado` viene vacío y se
     * cae a `POSICION_DEFAULT` — que es lo honesto: no hay posición propia que
     * proponer, y el aviso de abajo lo dice. */
    const deBordado = posicionesDeLaPrenda(sku, { soloBordado: true }).posiciones;
    const izquierdo = deBordado.find(
      (x) => encuadreDe(x.descripcion).nombre === POSICION_DEFAULT.nombre,
    );
    const elegida = izquierdo ?? deBordado[0];
    /* SIN POSICIONES PROPIAS NO HAY POSICIÓN. Aquí se caía a
     * `POSICION_DEFAULT`, que es una posición de Polo Caballero, y el ajuste
     * de una bata o de un pantalón talla 44 salía contra ella: «no tiene
     * medida capturada para la talla 44». El ERP no hereda posiciones ni
     * convierte tallas (UscPedidosEdit.cs:2415): se deja vacía y se dice. */
    return elegida ? clavePosicion(elegida) : "";
  }, [sku]);
  /* LA POSICIÓN DEL ESTUDIO SE DERIVA: la que ya resolvió el ajuste para esta
   * prenda, o la propuesta. Como copia en estado no seguía a un cambio de
   * prenda y se perdía al desmontarse. Una posición ajena —copiada de otra
   * familia con «el mismo bordado para todas»— no se hereda. */
  const posicionGuardada = arteDelBordado?.posicionAjuste;
  const posEstudio = useMemo(() => {
    const propias = posicionesDeLaPrenda(sku, { soloBordado: true }).posiciones;
    return posicionGuardada && propias.some((x) => clavePosicion(x) === posicionGuardada)
      ? posicionGuardada
      : posicionPropuesta;
  }, [posicionGuardada, sku, posicionPropuesta]);
  const setPosEstudio = (clave: string) => {
    const arte: ArteAjustado = { ...(arteDelBordado ?? ARTE_SIN_CONTORNO), posicionAjuste: clave };
    const p = buscarPosicion(clave);
    const lugar = p ? encuadreDe(p.descripcion).nombre : null;
    const destino = POSICIONES_PREVIA.find((x) => x.nombre === lugar)?.clave;
    if (destino && onMoverLugar(destino, { arte })) return;
    onAjusteDelBordado({ arte });
  };
  /* LA TALLA VENDIDA, no una de ejemplo. El estudio deja MIRAR otra talla sin
   * cambiar el pedido; esa mirada se olvida en cuanto cambia la talla vendida,
   * en vez de quedarse pegada como copia. */
  const [tallaVista, setTallaVista] = useState<{ de: string; talla: string } | null>(null);
  const tallaEstudio = tallaVista && tallaVista.de === talla ? tallaVista.talla : talla;
  const setTallaEstudio = (t: string) => setTallaVista({ de: talla, talla: t });

  /* ═══ LA FOTO DEL CLIENTE, DE PUNTA A PUNTA, SOLA ═══════════════════════
   *
   * La tablet o el celular entregan la foto y aquí se hace TODO: la estación
   * enseña cada etapa cuando termina de verdad (`onEtapa`), y al acabar quedan
   * decididos —por omisión y dicho así— el fondo, los hilos, el vector y la
   * medida al máximo de la posición. La prenda y el precio se actualizan solos
   * porque todo se escribe en la elección, que es de donde leen.
   *
   * LA FOTO CRUDA NO SE PONE EN LA PRENDA. Desde la tablet y el QR la foto se
   * trabaja antes de elegirla, así que lo primero que llega a la prenda es el
   * logotipo recortado. Por el efecto de abajo sólo entra el arte que llegó por
   * otro camino y nadie saludó.
   *
   * Lo que NO se vuelve automático: «Generar mi bordado» y la firma. Son dos de
   * los seis toques intocables y siguen siendo de la persona. */
  function trabajarLaFoto(src: string) {
    const mia = ++corrida.current;
    const vigente = () => corrida.current === mia;
    saludados.current.add(src);
    setArteComoLlego(src);
    setMapaLeido(null);
    setPreparado(null);
    setLogotipo(null);
    setVolverATomar([]);
    setNoSePudoPreparar(null);
    /* Lo que el portal decidió era de aquel arte. */
    setSalidaDelPortal(undefined);
    /* Arte nuevo, fondo por decidir: la decisión era de aquel logotipo. */
    setFondoDelArte(null);
    /* `undefined` y no `null`: «todavía no hay vector», no «se siguió sin
     * vectorizar». El cierre las dice con palabras distintas. */
    setArteVectorial(undefined);
    setHilos(false);

    const etapas = ETAPAS_AL_ARRANCAR();
    let caja: CajaNormalizada | undefined;
    setAuto({
      foto: src,
      etapas: [...etapas],
      terminado: false,
      alResultado: false,
      resultado: null,
    });
    setRecepcion(true);
    const onEtapa = (a: AvisoDeEtapa) => {
      if (!vigente()) return;
      const i = etapas.findIndex((e) => e.id === a.id);
      if (i < 0) return;
      etapas[i] = {
        id: a.id,
        estado: a.estado,
        que: a.que,
        ...(a.imagen ? { imagen: a.imagen } : {}),
        ...(a.caja ? { caja: a.caja } : {}),
      };
      if (a.caja) caja = a.caja;
      setAuto((v) => (v ? { ...v, etapas: [...etapas] } : v));
    };
    const terminar = (resultado: ResultadoAutomatico) =>
      setAuto((v) => (v ? { ...v, etapas: [...etapas], terminado: true, resultado } : v));

    void (async () => {
      try {
        const recibido = await prepararElArte(src, posEstudio, onEtapa);
        if (!vigente()) return;
        const l = recibido.logotipo;
        setLogotipo(l);
        if (recibido.tipo === "volver-a-tomar") {
          /* LA FOTO NO ALCANZA: se dice qué repetir y no se monta arte. */
          setVolverATomar(recibido.volverATomar);
          terminar(resultadoDelLogotipo(l, etapas, null, null));
          return;
        }
        const listo = recibido.arte;
        const png = listo?.png ?? l.imagenes.final;
        const fondo = fondoPorOmision(l);
        const mapa = recibido.mapa ? confirmarMapa(recibido.mapa) : null;
        const proporcion = listo ? listo.anchoPx / Math.max(1, listo.altoPx) : 0;
        const medida = medidaAlMaximo({
          proporcion,
          posicion: posEstudio,
          talla: tallaEstudio,
          modelo: genericoDeSku(sku),
          lista: listaDelPedido,
        });
        const vector = await arteVectorialPorOmision(l, fondo, caja, medida?.arte ?? null);
        if (!vigente()) return;
        if (png) {
          const proceso =
            l.imagenes.final != null
              ? {
                  recibida: l.imagenes.original,
                  recortada: l.imagenes.final,
                  conPuntada: l.imagenes.conPuntada,
                  etapas: etapas.filter((e) => e.que).map((e) => e.que),
                  confianza: l.preAnalisis.confianza,
                }
              : undefined;
          if (listo) setPreparado(listo);
          saludados.current.add(png);
          setFondoDelArte(fondo);
          setMapaLeido(mapa);
          setArteVectorial(vector);
          setEleccionDelArte(eleccionPorOmision(l, vector != null));
          onElegir("ARTE-CLIENTE", png, true, {
            ...(listo ? arteAjustadoDe(listo) : ARTE_SIN_CONTORNO),
            ...(medida?.arte ?? {}),
            ...(proceso ? { proceso } : {}),
          });
          if (medida?.tamano && medida.tamano !== el.tamano) {
            onAjusteDelBordado({ tamano: medida.tamano });
          }
        }
        terminar(resultadoDelLogotipo(l, etapas, mapa, medida?.arte ?? null));
      } catch {
        /* NO SE PUDO ABRIR EL ARCHIVO. El caso de todos los días es un HEIC de
         * iPhone. No se inventa un recorte: se dice y se pide otra foto. */
        if (!vigente()) return;
        const motivo = motivoNoSePudoLeer();
        setNoSePudoPreparar(motivo);
        terminar({
          recibida: src,
          recortada: null,
          conPuntada: null,
          vectorUrl: null,
          etapas: [...etapas],
          estado: "volver-a-tomar",
          volverATomar: [motivo],
        });
      }
    })();
  }

  /* El arte que llegó por otro camino —un borrador retomado, un arte puesto
   * desde fuera— y nadie saludó pasa por el mismo camino automático. */
  useEffect(() => {
    if (!arteSrc || saludados.current.has(arteSrc)) return;
    trabajarLaFoto(arteSrc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arteSrc]);

  /** Otra foto: se olvida esta corrida y se vuelve a preguntar de dónde sale. */
  function otraFoto() {
    corrida.current += 1;
    setAuto(null);
    setRecepcion(false);
    soltar();
    if (el.logo) onElegir("", "", false);
  }

  /** La vista del camino automático: la estación y, al terminar, el resultado. */
  const vistaAutomatica =
    auto && recepcion ? (
      <div className="mt-3" data-testid="camino-automatico">
        {auto.alResultado && auto.resultado ? (
          <ResultadoDelLogotipo
            {...auto.resultado}
            onOtraFoto={otraFoto}
            {...(el.logo && auto.resultado.estado !== "volver-a-tomar"
              ? {
                  /* «Corregir algo» abre el ajuste de siempre: fondo, hilos,
                   * vector, medida y lugar se cambian ahí. */
                  onCorregir: () => {
                    setRecepcion(false);
                    setHilos(true);
                  },
                  onSeguir: () => {
                    setRecepcion(false);
                    soltar();
                  },
                }
              : {})}
          />
        ) : (
          <EstacionDeBordado
            foto={auto.foto}
            etapas={auto.etapas}
            terminado={auto.terminado}
            onSaltar={() => setAuto((v) => (v ? { ...v, alResultado: true } : v))}
            onListo={() => setAuto((v) => (v ? { ...v, alResultado: true } : v))}
          />
        )}
      </div>
    ) : null;
  /* El compilador es el camino normal; el estudio manual es la excepcion. */
  const [compilador, setCompilador] = useState(false);

  /* ── LA REJA DE LA ENTREVISTA ─────────────────────────────────────────────
   *
   * Mientras haya una pantalla de este componente encima, la entrevista de
   * arriba no avanza. Ver el comentario de `reteniendo` en `Editor`: sin esto,
   * contestar la pregunta 3 desmonta este componente y se lleva consigo la
   * recepción del logotipo y el ajuste del bordado.
   *
   * SE CIERRA Y SE SUELTA A MANO, NO CON UN EFECTO, y la primera versión de
   * esto lo intentó con un efecto: no funciona. `onElegir` desmonta este
   * componente en el mismo commit, y los efectos de lo que se desmonta NO
   * CORREN, así que la reja se ponía cuando ya no había nada que retener. Desde
   * el manejador, las dos actualizaciones del padre entran en el mismo lote y
   * el paso se queda abierto. */
  const retener = () => onRetener(true);
  const soltar = () => onRetener(false);
  const hayAlgoEncima = recepcion || hilos || compilador || estudio || qr;
  /* Y por si acaso: al desmontarse se suelta. Un cambio de talla o de posición
   * con una pantalla abierta dejaría la entrevista clavada en el paso 3. */
  const avisar = useRef(onRetener);
  avisar.current = onRetener;
  useEffect(() => () => avisar.current(false), []);

  const avisarEstado = useRef(onEstado);
  avisarEstado.current = onEstado;

  /** En qué va el logotipo, en un renglón. Es el texto que se sube a la tira de
   *  pasos: cuántos hilos trae y cuánto cuesta digitalizarlo, o el nombre del
   *  logotipo del catálogo. */
  const enQueVa = !el.logo
    ? null
    : el.arteDelCliente
      ? `${
          mapaLeido
            ? `${mapaLeido.areas.length} ${mapaLeido.areas.length === 1 ? "hilo" : "hilos"}`
            : "leyendo los hilos…"
        } · digitalización ${formatoMXN(cargoDigitalizacionConIva(sucursalDelPedido))} con IVA${
          /* Y QUÉ SE DECIDIÓ DEL FONDO, en el mismo renglón: es lo que se
           * borda, y hasta ahora había que abrir una pantalla para saberlo. */
          fondoDelArte ? ` · fondo ${fondoDelArte.decision}` : ""
        }`
      : nombreDeLogo(el.logo, el.logoNombre, "Sin descripción");
  useEffect(() => {
    avisarEstado.current(enQueVa);
  }, [enQueVa]);

  /* ── ATRÁS CIERRA LA PANTALLA QUE ESTÁ ENCIMA ──────────────────────────────
   *
   * Hace falta por la reja de arriba. Mientras hay una pantalla abierta la
   * entrevista se queda clavada en el paso 3, así que el nivel de la entrevista
   * —profundidad 3— dejaba de tener efecto visible y la flecha se sentía
   * muerta justo donde más se usa: dentro del ajuste del bordado.
   *
   * Profundidad 4 porque estas capas están MÁS ADENTRO que la entrevista, y el
   * registro de `atras.tsx` contesta del número más alto al más bajo. Se
   * cierran en el orden en que se abrieron una sobre otra. */
  useNivelAtras({
    profundidad: 4,
    puede: () => hayAlgoEncima,
    volver: () => {
      if (hilos) setHilos(false);
      else if (compilador) setCompilador(false);
      else if (estudio) setEstudio(false);
      else if (recepcion) setRecepcion(false);
      else if (qr) setQr(false);
    },
  });

  /* Elegir del catálogo: `DeDondeSale` se encarga de recordar la clave en esta
   * tablet, así que aquí solo queda escribirla en la partida. */
  function elegirCatalogo(clave: string, nombre: string) {
    onElegir(clave, nombre, false);
  }

  function desdeArchivo(f: File | undefined) {
    if (!f) return;
    const lector = new FileReader();
    lector.onload = () => {
      /* PRIMERO SE RETIENE, DESPUÉS SE CONTESTA. Al revés, `onElegir` cierra el
       * paso 3 y desmonta esta pantalla antes de que el arte se enseñe. La foto
       * no se elige cruda: la trabaja el camino automático y elige el recorte. */
      retener();
      trabajarLaFoto(String(lector.result));
    };
    lector.readAsDataURL(f);
  }

  if (el.logo) {
    const src = el.arteDelCliente
      ? el.logoNombre.startsWith("data:")
        ? el.logoNombre
        : ""
      : urlArteLogo(el.logo);
    return (
      <div>
        <div className="pop-in flex items-center gap-2.5 rounded-xl border border-success bg-success/10 px-3 py-2.5">
          {src ? (
            <img
              src={src}
              alt=""
              onError={(ev) => {
                (ev.currentTarget as HTMLImageElement).style.visibility = "hidden";
              }}
              className="size-11 shrink-0 rounded-xl border border-border bg-white object-contain p-0.5"
            />
          ) : (
            <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-white">
              <IconoImagen className="size-4 text-muted-foreground" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[11px] font-bold text-foreground">
              {el.arteDelCliente ? "Arte del cliente" : el.logo}
            </p>
            {/* UN RENGLÓN QUE DICE EN QUÉ VA, no tres datos sueltos. Los hilos
             * ya se leyeron y la digitalización ya se sabe: decirlo aquí evita
             * abrir el estudio solo para enterarse. */}
            <p
              className="truncate text-[11px] text-muted-foreground"
              data-testid="estado-logo-detalle"
            >
              {enQueVa}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              corrida.current += 1;
              setAuto(null);
              setRecepcion(false);
              onElegir("", "", false);
            }}
            aria-label="Cambiar logotipo"
            className="press grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-card text-muted-foreground"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* UN SOLO BOTÓN. Eran tres, luego dos, y las tres pantallas hablaban
         * del mismo logotipo. Ahora hay una: dentro está la medida a mano, el
         * retoque del arte, el lugar, el bastidor y los hilos. */}
        {/* EL ARTE DEL CLIENTE YA NO SE «AJUSTA» PARA SEGUIR: el sistema lo
         * dejó listo. Lo que queda es un enlace discreto para corregir, el
         * mismo «Corregir algo» del resultado, y se esconde mientras el
         * resultado está a la vista (que trae el suyo). Un logotipo del
         * catálogo conserva su botón: ahí no corrió nada automático. */}
        {src && el.arteDelCliente && !recepcion && !hilos && (
          <button
            type="button"
            onClick={() => {
              retener();
              setHilos(true);
            }}
            data-testid="abrir-hilos"
            className="touch press mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl py-2 text-[13px] font-semibold text-primary underline underline-offset-4"
          >
            Corregir algo
          </button>
        )}
        {src && !el.arteDelCliente && (
          <button
            type="button"
            onClick={() => {
              retener();
              setHilos(true);
            }}
            data-testid="abrir-hilos"
            className="touch press cta-primario mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-primary-foreground"
          >
            <Sparkles className="size-4" />
            Ajustar logotipo
          </button>
        )}

        {!el.arteDelCliente && (
          <button
            type="button"
            onClick={() => {
              retener();
              setEstudio(true);
            }}
            className="press mt-1.5 inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary/50 bg-brand-50 py-2.5 text-[11px] font-bold text-primary"
          >
            <Wand2 className="size-3.5" />
            Ver por qué no se puede retocar
          </button>
        )}

        {noSePudoPreparar && (
          <p
            role="alert"
            data-testid="no-se-pudo-preparar"
            className="mb-3 flex items-start gap-2 rounded-xl border border-warning/45 bg-warning/10 px-3 py-2.5 text-[13px] leading-relaxed text-foreground"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning-foreground" aria-hidden />
            <span>{noSePudoPreparar} Se sigue con el arte tal como llegó, sin recortar.</span>
          </p>
        )}

        {vistaAutomatica}

        {hilos && src && (
          <section
            className="entra-escena mt-3 rounded-2xl border-2 border-azure/45 bg-card p-4 shadow-[var(--shadow-soft)]"
            data-testid="hilos-pantalla-completa"
            data-en-linea="true"
          >
            <header className="flex shrink-0 items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold tracking-[0.16em] text-azure uppercase">
                  Ajuste del bordado
                </p>
                <p className="truncate text-[13px] font-semibold text-foreground">
                  {nombreDeLogo(el.logo, el.logoNombre, "Arte del cliente")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setHilos(false);
                  soltar();
                }}
                className="touch press inline-flex shrink-0 items-center gap-2 rounded-xl border border-border bg-card px-4 text-[13px] font-bold text-foreground"
              >
                <X className="size-4" />
                Listo
              </button>
            </header>
            <div className="mt-3">
              <AjusteDelBordado
                enLinea
                fotoDeLaPrenda={fotoDeLaPrenda}
                lugarElegido={lugarElegido}
                src={src}
                srcOriginal={arteComoLlego}
                /* La vista con puntada la calculo el pipeline al ajustar, asi
                 * que llega hecha y no hay que recalcularla por pantalla. */
                srcBordado={preparado?.bordado ?? null}
                modelo={genericoDeSku(sku)}
                tecnica={el.tipo}
                lista={listaDelPedido}
                anchoCm={anchoDelArte}
                altoCm={altoDelArte}
                /* Sin medida escrita a mano, el arte arranca encuadrado en
                 * el bastidor. En cuanto alguien fija una medida, manda esa. */
                alMaximo={medidaAMano == null}
                preparacion={preparado}
                /* Para el renglón que se le mandaría al sistema: sucursal,
                 * agente y cliente del pedido, no valores de relleno. */
                sucursal={encabezado.sucursal}
                agente={encabezado.agente}
                cliente={encabezado.clienteClave || encabezado.cliente}
                posicion={posEstudio}
                talla={tallaEstudio}
                onPosicion={setPosEstudio}
                onTalla={setTallaEstudio}
                mapa={mapaLeido}
                onMapa={setMapaLeido}
                /* El portal del estudio escribe en el MISMO campo que la parada
                 * de la recepción, y lo que ya se decidió se enseña aunque el
                 * portal no haya corrido en esta visita. */
                fondo={fondoDelArte}
                onFondo={setFondoDelArte}
                onArteVectorial={setArteVectorial}
                onMedida={(a, b) => escribirArte({ anchoCm: a, altoCm: b, medidaFijada: true })}
                medidaFijada={medidaAMano != null}
                onResuelto={(r, aro) => {
                  /* Sólo si cambió algo: cada escritura repinta el pedido. */
                  const a = arteDelBordado;
                  const { arte: parche, tamano } = parcheDelAjuste(r, aro, posEstudio);
                  if (
                    a &&
                    a.anchoCm === parche.anchoCm &&
                    a.altoCm === parche.altoCm &&
                    a.aro === parche.aro &&
                    a.claveTamano === parche.claveTamano &&
                    a.posicionAjuste === parche.posicionAjuste &&
                    (!tamano || tamano === el.tamano)
                  ) {
                    return;
                  }
                  escribirArte(parche, tamano && tamano !== el.tamano ? { tamano } : {});
                }}
                salidaPrevia={salidaDelPortal}
                onSalidaDelPortal={setSalidaDelPortal}
                onEleccionDelArte={setEleccionDelArte}
                /* El original sigue siendo el del cliente aunque se retoque:
                 * es el «antes» del bastidor. El ajuste avisa que el vector
                 * quedó del arte de antes. */
                onArte={(d) => {
                  saludados.current.add(d);
                  onElegir("ARTE-CLIENTE", d, true);
                }}
                onFinalizar={() => {
                  setHilos(false);
                  soltar();
                }}
              />
            </div>
          </section>
        )}

        {compilador && src && (
          <section
            className="entra-escena mt-3 rounded-2xl border-2 border-azure/45 bg-card p-4 shadow-[var(--shadow-soft)]"
            data-testid="retoque-en-linea"
          >
            <div className="w-full">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-marca text-[17px] font-semibold text-foreground">
                  Ajustar el logotipo
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setCompilador(false);
                    soltar();
                  }}
                  aria-label="Cerrar"
                  /* BLANCO DE DEDO: 40 px, bajo el mínimo de 44 px. */
                  className="press grid size-11 place-items-center rounded-xl border border-border bg-card text-muted-foreground"
                >
                  <X className="size-4" />
                </button>
              </div>
              <AjustarLogotipo
                src={src}
                onUsar={(r) => {
                  /* Lo que se guarda en la partida es el JPG listo para el
                   * sistema, no el arte como llego. Y es arte NUESTRO: se
                   * anota como saludado para que no reabra la recepción. */
                  if (r.lista) {
                    saludados.current.add(r.lista.png);
                    onElegir("ARTE-CLIENTE", r.lista.png, true);
                  }
                  setCompilador(false);
                  soltar();
                }}
                onAjustarAMano={() => {
                  setCompilador(false);
                  setEstudio(true);
                }}
              />
            </div>
          </section>
        )}

        {estudio && (
          <EstudioLogo
            src={src || urlArteLogo(el.logo)}
            nombre={el.arteDelCliente ? "Arte del cliente" : el.logo}
            cmDestino={cmDestino}
            onCerrar={() => {
              setEstudio(false);
              soltar();
            }}
            onAplicar={(dataUrl) => {
              saludados.current.add(dataUrl);
              onElegir("ARTE-CLIENTE", dataUrl, true);
              setEstudio(false);
              soltar();
            }}
          />
        )}
      </div>
    );
  }

  /* ═══ EL ESTADO VACÍO · ¿DE DÓNDE SALE EL LOGOTIPO? ══════════════════════
   *
   * Los tres caminos —los que ya son suyos, el celular del cliente y esta
   * tablet— y el índice de la casa viven en `DeDondeSale`. Se sacaron de aquí
   * porque eran 190 líneas de marcado dentro de un componente que además
   * orquesta el recorte automático, la recepción, el estudio y el retoque: la
   * pregunta «¿de dónde sale?» es una pantalla propia y ahora lo es.
   *
   * Lo que este componente conserva es lo que de verdad es suyo: qué hacer con
   * el arte cuando llega, venga por donde venga. */
  /* ═══ EL ESTADO VACÍO · ¿DE DÓNDE SALE EL LOGOTIPO? ══════════════════════
   *
   * EL CÓDIGO DEL CELULAR YA NO ABRE UNA VENTANA ENCIMA. Se pidió expresamente:
   * nada externo al proceso del bordado, todo en el mismo formulario y
   * presentado poco a poco. Así que el código SUSTITUYE a las tres maneras de
   * traer el logotipo, aquí mismo, y «Otra manera» las devuelve. Es el mismo
   * sitio de la pantalla contestando la misma pregunta, no un salto a otra.
   *
   * Antes era `fixed inset-0`: tapaba el pedido entero —el cliente, las
   * prendas, el total— justo en el momento en que hay que enseñárselo al
   * cliente que está enfrente esperando para escanear. */
  /* La foto ya llegó y se está trabajando (o no alcanzó): la estación y el
   * resultado ocupan el lugar de la pregunta. */
  if (vistaAutomatica) return <div>{vistaAutomatica}</div>;

  if (qr) {
    return (
      <LlegaDelCelular
        enLinea
        onCerrar={() => {
          setQr(false);
          soltar();
        }}
        onRecibido={(dataUrl) => {
          /* La reja ya está cerrada desde que se abrió el código: lo que pasa
           * aquí es el relevo, no la apertura. La foto del celular entra por
           * el mismo camino automático que la de la tablet. */
          setQr(false);
          trabajarLaFoto(dataUrl);
        }}
      />
    );
  }

  return (
    <DeDondeSale
      cliente={cliente}
      sucursal={sucursalDelPedido}
      onDelCatalogo={elegirCatalogo}
      onDelCelular={() => {
        retener();
        setQr(true);
      }}
      onDeLaTablet={desdeArchivo}
    />
  );
}

/* LA HERRAMIENTA DE TEXTO · el bordado que no es un logotipo.
 *
 * QUÉ ERA. Un campo de 24 caracteres, dos botones de fuente y una rueda de
 * color. Nada de eso tocaba al ERP: el texto se superponía sobre la foto con
 * un tamaño fijo, no se medía, no se validaba contra la posición, y —lo más
 * caro— se cobraba como si fuera un logotipo de imagen, porque el precio
 * pasaba por la matriz técnica × tamaño y el texto no vive ahí.
 *
 * QUÉ ES AHORA, con las reglas reales (ver `src/lib/texto-bordado.ts` para las
 * citas de cada una):
 *
 *   1. SE MIDE. El alto de letra en centímetros es el parámetro que maneja la
 *      máquina y el único que se elige; el ancho SIEMPRE se deriva del texto.
 *   2. SE VALIDA CONTRA LA POSICIÓN. El ancho resultante se compara con la
 *      medida máxima real de esa posición, y si no cabe se dice y se ofrece
 *      el ajuste —que REDUCE, nunca amplía, como manda el ERP—.
 *   3. SON HASTA TRES RENGLONES, porque el ERP imprime tres y no hay dónde
 *      poner un cuarto.
 *   4. EL HILO SALE DEL CATÁLOGO REAL IRIS, con su clave —que es la misma con
 *      la que se pide—, no de una rueda de color que no corresponde a ningún
 *      hilo que exista.
 *   5. EL PRECIO ES EL DEL ARTÍCULO DE TEXTO, LG006A o LG007A según la
 *      posición, y se enseña con su SKU para que se pueda rastrear.
 *
 * LO QUE SIGUE SIENDO ESTIMADO VA MARCADO. El ancho por carácter lo tabula el
 * ERP en `CatLetrasTamanios` y ese vaciado no ha llegado; mientras tanto la
 * medida sale de la tipografía de la vista previa y lo dice en pantalla. No se
 * afirma que un texto cabe: se afirma que no se encontró impedimento.
 */
function Texto({
  el,
  pos,
  lista,
  onCambiar,
}: {
  el: Eleccion;
  pos: PosicionPrevia;
  lista: Lista;
  onCambiar: (t: Eleccion["texto"]) => void;
}) {
  const t = el.texto;
  const [buscaHilo, setBuscaHilo] = useState("");

  const renglones = renglonesDeTexto(t.texto);
  const revision = revisarTexto({
    texto: t.texto,
    altoLetraCm: t.altoLetraCm,
    tipoLetra: t.tipoLetra ?? "",
    anchoDisponibleCm: pos.maxCm,
  });
  const cabe = altoQueEntra(renglones, t.altoLetraCm, pos.maxCm ?? 0, t.tipoLetra ?? "");
  const noCabe = pos.maxCm != null && cabe < t.altoLetraCm;

  const cuantos = cuantosTextosDe(pos.descripcion);
  const articulo = articuloDeTexto(cuantos);
  const precio = precioTexto(cuantos, lista);

  const hilo = t.hiloClave ? HILOS_DISPONIBLES.find((h) => h.clave === t.hiloClave) : undefined;
  const sugeridos = useMemo(() => {
    const q = buscaHilo.trim().toLowerCase();
    if (q === "") return [];
    return HILOS_DISPONIBLES.filter(
      (h) =>
        h.clave.toLowerCase().includes(q) ||
        h.nombre.toLowerCase().includes(q) ||
        h.alias.some((a) => a.includes(q)),
    ).slice(0, 6);
  }, [buscaHilo]);

  const largoDelMasLargo = Math.max(0, ...renglones.map((r) => r.length));

  return (
    <div>
      {/* EL CAMPO ES UN TEXTAREA Y NO UN INPUT porque el bordado de un uniforme
       * casi nunca es una sola línea: es el nombre y debajo el puesto. Con un
       * input, el segundo renglón no existía y la vendedora lo metía con un
       * guion en la misma línea, que es lo que después sale mal bordado. */}
      <textarea
        value={t.texto}
        rows={2}
        onChange={(e) => onCambiar({ ...t, texto: e.target.value })}
        placeholder={"Nombre\nPuesto"}
        aria-label="Texto que va bordado"
        className="w-full resize-none rounded-xl border border-input bg-card px-3 py-2.5 text-base leading-snug font-semibold outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
      />
      <p className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span>
          Enter para otro renglón · hasta {MAX_RENGLONES_TEXTO}
          {renglones.length > 0 &&
            ` · ${renglones.length} ${renglones.length === 1 ? "renglón" : "renglones"}`}
        </span>
        {/* Los 24 caracteres dejan de ser un candado y pasan a ser lo que
         * siempre fueron: el punto donde conviene avisar. El tope de verdad lo
         * decide la posición y la talla, y lo decide el ERP al guardar. */}
        {largoDelMasLargo > AVISA_PASANDO_CARACTERES && (
          <span className="font-semibold tabular-nums text-warning-foreground">
            {largoDelMasLargo} caracteres en un renglón
          </span>
        )}
      </p>

      {/* ── El alto de letra ─────────────────────────────────────────────── */}
      <p className="mt-3 mb-1.5 text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
        Alto de letra
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        {ALTOS_DE_LETRA.map((cm) => (
          <button
            key={cm}
            type="button"
            onClick={() => onCambiar({ ...t, altoLetraCm: cm })}
            className={`press min-h-11 rounded-xl border px-3 text-[13px] font-bold tabular-nums ${
              Math.abs(t.altoLetraCm - cm) < 0.001
                ? "border-primary bg-brand-50 text-primary"
                : "border-border bg-card text-muted-foreground"
            }`}
          >
            {cm} cm
          </button>
        ))}
        <label className="flex items-center gap-1.5">
          <span className="sr-only">Alto de letra exacto en centímetros</span>
          <input
            type="number"
            inputMode="decimal"
            step={0.1}
            min={ALTO_LETRA_MIN}
            max={ALTO_LETRA_MAX}
            value={t.altoLetraCm}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v))
                onCambiar({
                  ...t,
                  altoLetraCm: Math.min(ALTO_LETRA_MAX, Math.max(ALTO_LETRA_MIN, v)),
                });
            }}
            aria-label="Alto de letra exacto en centímetros"
            className="h-11 w-20 rounded-xl border border-border bg-card px-2 text-center text-sm font-bold tabular-nums outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
          />
          <span className="text-[11px] text-muted-foreground">cm</span>
        </label>
      </div>

      {/* LA MEDIDA, EN VIVO. Es el dato que el flujo nunca dio: cuánto va a
       * medir el bordado y cuánto cabe ahí. */}
      {renglones.length > 0 && (
        <p className="mt-2 text-[11px] leading-snug text-foreground">
          <span className="font-bold tabular-nums">
            {revision.medida.anchoCm.toFixed(1)} × {revision.medida.altoCm.toFixed(1)} cm
          </span>
          {pos.maxCm != null && (
            <span className="text-muted-foreground">
              {" "}
              · en {enMostrador(pos.nombre).toLowerCase()} caben {pos.maxCm} cm
            </span>
          )}
        </p>
      )}

      {/* EL AJUSTE QUE SOLO REDUCE. Regla del ERP: un arte que se pasa se baja;
       * nunca se amplía para que llene bonito. */}
      {noCabe && (
        <button
          type="button"
          onClick={() => onCambiar({ ...t, altoLetraCm: cabe })}
          className="press mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-primary bg-brand-50 px-3 text-xs font-bold text-primary"
        >
          <Maximize2 className="size-3.5" />
          Bajar la letra a {cabe.toFixed(2)} cm para que quepa
        </button>
      )}

      {/* ── El hilo ──────────────────────────────────────────────────────── */}
      <p className="mt-3 mb-1.5 text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
        Hilo
      </p>
      {hilo ? (
        <div className="flex items-center gap-2 rounded-xl border border-primary bg-brand-50 px-3 py-2">
          <span className="font-mono text-[11px] font-bold tabular-nums text-primary">
            {hilo.clave}
          </span>
          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">
            {hilo.nombre}
          </span>
          <button
            type="button"
            onClick={() => onCambiar({ ...t, hiloClave: null })}
            aria-label="Cambiar el hilo"
            className="press grid size-9 shrink-0 place-items-center rounded-xl text-muted-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={buscaHilo}
              onChange={(e) => setBuscaHilo(e.target.value)}
              placeholder="Busca por clave o color: 1018, rojo, navy…"
              aria-label="Buscar el hilo en el catálogo"
              className="h-11 w-full rounded-xl border border-input bg-card pr-3 pl-8 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
            />
          </div>
          {sugeridos.length > 0 && (
            <ul className="mt-1.5 divide-y divide-border overflow-hidden rounded-xl border border-border">
              {sugeridos.map((h) => (
                <li key={h.clave}>
                  <button
                    type="button"
                    onClick={() => {
                      onCambiar({ ...t, hiloClave: h.clave });
                      setBuscaHilo("");
                    }}
                    className="press flex min-h-11 w-full items-center gap-2 bg-card px-3 text-left"
                  >
                    <span className="font-mono text-[11px] font-bold tabular-nums text-primary">
                      {h.clave}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs text-foreground">
                      {h.nombre}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{AVISO_BUSQUEDA}</p>
      {/* EL HILO ELEGIDO NO PINTA LA PREVIA, Y SE DICE. La carta IRIS trae la
       * clave y el Pantone de cada hilo, no su valor de color, y del Pantone no
       * se deriva el RGB (`datos-reales/negocio/colores-hilo.json`). Así que el
       * texto se sigue dibujando en el color de marca: la clave que viaja al
       * taller es la real, el color de la pantalla es solo para leerlo. */}
      {hilo && !hilo.rgb && (
        <p className="mt-1 text-[11px] leading-snug text-warning-foreground">
          La carta IRIS no trae el valor de color de {hilo.clave}, así que la vista previa no puede
          pintarlo: el texto se dibuja en el color de marca. Lo que se pide al taller es la clave.
        </p>
      )}

      {/* ── Cómo se ve en la previa ──────────────────────────────────────── */}
      <p className="mt-3 mb-1.5 text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
        Letra de la vista previa
      </p>
      <div className="flex gap-1.5">
        {FUENTES_TEXTO.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => onCambiar({ ...t, fuente: f })}
            className={`press min-h-11 flex-1 rounded-xl border text-xs font-bold ${
              t.fuente === f
                ? "border-primary bg-brand-50 text-primary"
                : "border-border bg-card text-muted-foreground"
            }`}
            style={f === "Cursiva" ? { fontFamily: "cursive" } : undefined}
          >
            {f}
          </button>
        ))}
      </div>

      {/* ── El precio, con su artículo ───────────────────────────────────── */}
      <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-t border-border pt-2.5 text-xs">
        <span className="font-bold tabular-nums text-foreground">
          {precio != null ? formatoMXN(precio) : "sin precio en esta lista"}
        </span>
        <span className="font-mono text-[11px] text-muted-foreground">{articulo.sku}</span>
        <span className="text-[11px] text-muted-foreground">{articulo.descripcion}</span>
      </p>
      {precio == null && (
        <p className="mt-1 text-[11px] leading-snug text-warning-foreground">
          El artículo de texto no cotiza en la lista {lista}. No se cobra en cero: hay que
          confirmarlo con tu asesor antes de cerrar.
        </p>
      )}

      {/* ── Lo que hay que corregir y lo que no se puede afirmar ─────────── */}
      {revision.problemas.length > 0 && (
        <ul className="mt-2 space-y-1 rounded-xl border border-warning bg-warning/10 px-2.5 py-2">
          {revision.problemas.map((m) => (
            <li key={m} className="text-[11px] leading-snug text-warning-foreground">
              {m}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
        {revision.medida.porQueEstimada} {MOTIVO_SIN_ALTO_MINIMO}
      </p>
      <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
        Las dos letras de arriba son las de la vista previa, no las de la máquina: el catálogo de
        tipos de letra del ERP todavía no llega, así que el bordado se pide con el tipo de letra que
        confirme Bordados.
      </p>
    </div>
  );
}

/** Un bloque del estudio: número, título y por qué existe.
 *
 * El estudio tenía tres cosas distintas apiladas sin jerarquía y se leía como
 * un muro. Numerarlas y decir para qué sirve cada una es la diferencia entre
 * una pantalla que se recorre y una que se entiende. */
function Paso({
  titulo,
  ayuda,
  children,
}: {
  titulo: string;
  ayuda: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-5 first:mt-3 rounded-2xl border border-border bg-card p-4">
      <h3 className="font-display text-base font-semibold text-foreground">{titulo}</h3>
      <p className="mt-0.5 mb-3 text-xs text-muted-foreground">{ayuda}</p>
      {children}
    </section>
  );
}
