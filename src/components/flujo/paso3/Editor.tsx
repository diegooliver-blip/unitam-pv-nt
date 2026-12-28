import { claveComprobadaDelCliente } from "@/lib/cliente-nuevo-al-final";
import { anotarLugarDelCamino, tomarLugarDelEstudio } from "@/lib/lugar-del-camino";
import {
  Fragment,
  startTransition,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { gruposDe, idDelActivo, tallaEnEdicion } from "@/lib/personalizacion/grupos-de-piezas";
import { useRanuraPrincipal } from "./useRanuraPrincipal";
import type { PointerEvent as PunteroReact, ReactNode } from "react";
import { createPortal } from "react-dom";
import { META_USO_RECIENTE, usosDePosicionEnLaPrenda } from "@/lib/erp/uso-reciente";
import { regionDeLaClave, renglonesDelMenuDelPunto, textoDelRenglon } from "@/lib/menu-del-punto";
import { claveDelLado } from "@/lib/texto-lado-del-logo";
import { seisMasUsadas, sirvePara, type ModoDelPunto } from "@/lib/puntos-por-region";
import {
  ArrowRight,
  Check,
  Image as IconoImagen,
  ImageOff,
  Crop,
  MapPin,
  Maximize2,
  Minus,
  ZoomIn,
  Move,
  PenLine,
  Plus,
  Ruler,
  TriangleAlert,
  Type,
  Upload,
  X,
  Zap,
} from "lucide-react";
import "./estudio-de-bordado.css";
import "./estudio-ola24.css";
import "./estudio-v47.css";
import "./logotipo-guiado.css";
import { NombreDeLaPrenda } from "./NombreDeLaPrenda";
import { PosicionSinLogotipo } from "./PosicionSinLogotipo";
import { logotipoParaAsignar } from "@/lib/posiciones-vacias";
import {
  AVISO_SIN_POSICIONES,
  genericoDeSku,
  posicionesDeLaPrenda,
} from "@/lib/posiciones-de-la-prenda";
import { nombreDelLogotipo, textoParaQuitarLogotipo } from "@/lib/acciones-de-logotipo";
import { useMapaDelErp } from "@/lib/erp/use-mapa-del-erp";
import {
  avisoNoCabe,
  cabeEnLaPosicion,
  logoMedido,
  medidaDelCatalogo,
  queCaben,
} from "@/lib/erp/medida-de-la-posicion";
import { marcasPrincipalesCargadas, useEspaldaDeLaPrenda } from "@/lib/erp/posiciones-por-prenda";
import {
  candidataDe,
  esEspaldaCentrado,
  posicionPrincipal,
  posicionesDeLaZona,
  type PrincipalDeLaZona,
} from "@/lib/posicion-principal";
import { ajustarALaMaxima, AVISO_FIJO_REBASA } from "@/lib/ajuste-a-la-maxima";
import { ajusteAlAroDeTrabajo, aroDeTrabajoDe, arteAlAroDeTrabajo } from "@/lib/erp/aro-de-trabajo";
import { notificar } from "@/lib/notificaciones";
import {
  avisoFueraDeLimite,
  formaDeLaEleccion,
  revisarMedidaLibre,
  veredictoDelBastidor,
} from "@/lib/medida-libre";
import { avisoDeMedidaEscritaFuera, esMedidaEscrita } from "@/lib/medida-del-logotipo-cm";
import { conLaMedidaDelErp, edicionDelLogo } from "@/lib/erp/recodificacion-por-cambio";
import { tecnicasQueLaPartidaNoAcepta } from "@/lib/erp/familia";
import { useLogotiposDelCliente } from "@/lib/erp/bridge-cliente";
import { usePosicionesDelCliente } from "./usePosicionesDelCliente";
import { rankingDePosiciones } from "@/lib/posiciones-mas-usadas";
import { HojaDeMasPosiciones, PARTE_MAS, ZonasRapidas, claveDeParteTop } from "./PosicionesRapidas";
import { useAlarmaDePosicion } from "./AlarmaDePosicion";
import { tresAlSoltar } from "@/lib/bordado/posicion-poco-usada";
import { logoDelPedidoDe, yaOcupada } from "@/lib/erp/restricciones-posiciones";
import { ladoMayorCm as maxCmDeLaMedida } from "@/lib/erp/posiciones-del-erp";
import { OrigenDelErp } from "@/components/AvisoDelErp";
import {
  claveEncendida,
  delTipoDeBordado,
  FILAS_PRINCIPALES,
  lugarDeLaFila,
  masPosicionesDeLaFila,
  nombreDePosicion,
  topeDeLaFila,
  posicionDeClave,
  posicionesDelMapa,
  posicionesMarcadas,
  vistaDeLaPosicion,
  type PosicionDelMapa,
} from "@/lib/mapa-de-posiciones";
import { AVISO_CORTE_EN_POSICION, posicionEnZonaDeCorte } from "@/lib/manga-del-renglon";
import { dibujarEnSuFamilia } from "@/lib/calibracion-de-dibujo";
import { medidasDeLaVista, zonaDeLaPosicion } from "@/lib/calibracion-por-modelo";
import { formatoMXN, listaValida } from "@/lib/precios";
import { fotoDe } from "@/lib/fotos";
import { MarcaFotoReferencia } from "../MarcaFotoReferencia";
import { SIN_COSTO_POR_AHORA } from "@/lib/calculo";
import {
  cajonParaEstacionar,
  claveSinPosicion,
  nombreDelEstacionado,
  parteConOtroLogotipo,
} from "@/lib/logo-sin-posicion";
import {
  cmDeTamano,
  encuadreEnVista,
  POSICION_DEFAULT,
  precioBordado,
  claveLogotipo,
} from "@/lib/bordado";
import { bordadosDe, usePedido, type Eleccion, type Partida } from "@/lib/pedido-erp";
import { eleccionInicialDe } from "@/lib/bordado-para-todas";
import { bancoDelPedido, MAX_LOGOTIPOS_POR_PEDIDO } from "@/lib/banco-de-logotipos";
import { urlArteLogo, nombreDeLogo } from "@/lib/logos-norte-url";
import { ImagenConRespaldo, LogotipoSinImagen } from "@/components/ImagenConRespaldo";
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
  medidaDelAjuste,
  moverDecisiones,
  recordarArteVectorial,
  recordarEleccionDelArte,
  recordarFondo,
  recordarMapa,
  recordarSalidaDelPortal,
} from "@/components/flujo/ficha-del-pedido";
import type { PosicionPrevia } from "@/lib/bordado";
import { anchoTextoPct, TextoEnLaPrenda } from "@/components/erp/TextoEnLaPrenda";
import type { MapaDeHilos as Mapa } from "@/lib/hilos-mapa";
import type { DecisionDeFondo } from "@/lib/arte-vectorial";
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
import {
  arteDeEleccion,
  queLlevaDe,
  medidaEnTexto,
  anchoDelBordadoPct,
  anchoRealMm,
  pctPorCm,
  escalaDelCm,
} from "./vistas";
import { escenaDeLasVistas, type BordadoDeEscena, type ItemDeEscena } from "@/lib/escena-de-prenda";
import { encimadosDelRenglon, motivoEncimado } from "@/lib/bordados-sin-encimar";
import { LogoBordadoHD } from "./LogoBordadoHD";
import { arteConHilos, useArtesConHilos } from "@/lib/arte-con-hilos";
import { coloresQueSeVen } from "@/lib/hilo-por-prenda";
import { tecnicaDelTipo } from "@/components/erp/bordado/portal/realista/bordado-realista";
import { BordadoCompuesto } from "./BordadoCompuesto";
import { CalibrarConFoto } from "./CalibrarConFoto";
import { SobreLaPantalla } from "@/components/SobreLaPantalla";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import { Bloque, DireccionDelEstudio } from "./Bloque";
import { ARTE_SIN_CONTORNO, arteConMedidaDeTamano } from "./camino-automatico";
import { Logo } from "./Logo";
import { TextoCompleto } from "./TextoCompleto";
import { ClaveDelTexto } from "./ClaveDelTexto";
import { DondeVaElTexto, FantasmaDelTexto, type UbicandoTexto } from "./texto/DondeVaElTexto";
import { lugaresDelTexto, textoDeMuestra, type DestinoDelTexto } from "@/lib/posicion-del-texto";
import {
  MAX_RENGLONES_POR_PRENDA,
  clavesQueCaben,
  opcionesDeClaveDeTexto,
  posicionesDeTextoPermitidas,
  relacionConLogo,
  renglonesDeClave,
  repartoDeTextos,
  type ClaveDeTexto,
  type PosicionDeTextoPermitida,
} from "@/lib/texto-reparto";
import { cambioATexto } from "@/lib/texto-sobre-logo";
import { bloqueoPorMedida } from "@/lib/limite-de-medida";
import { ZonaDeAvisos, type PosicionParaAvisos } from "./ZonaDeAvisos";
import { AvisoHiloContraPrenda } from "./AvisoHiloContraPrenda";
import {
  deBloqueoDeMedida,
  deDigitalizaciones,
  deRecodificacion,
  type AvisoEnCola,
} from "@/lib/avisos-prenda/cola";
import { avisoDeNuevaRecodificacion } from "@/lib/erp/recodificacion-por-cambio";
import { escalaDeLaPosicion } from "@/lib/escena-de-prenda";
import { SEPARACION_MINIMA_ESTIMADA_CM } from "@/lib/texto-junto-al-logo";
import { medirBloquePorRenglon } from "@/lib/texto-junto-al-logo";
import { renglonesDeTexto } from "@/lib/texto-bordado";
import { enMostrador as nombreEnMostrador } from "@/lib/bordado";
import { AvisoDigitalizacion, PuntoDeCargo } from "./AvisoDigitalizacion";
import { MenuDeTamano, type AroDeLaFila } from "./MenuDeTamano";
import {
  LogotiposParaAsignar,
  cuadrosDeAterrizaje,
  cuadrosDeRegreso,
} from "./LogotiposParaAsignar";
import { BotonDeLupa, InterruptorDeLupa, LupaQueSigue, useLupaEncendida } from "./LupaQueSigue";
import { useArrastreDelLogo } from "./useArrastreDelLogo";
import { useMantenerPresionado } from "@/lib/touch/useMantenerPresionado";
import {
  aplicarEnFila,
  medidaEnTextoDelTamano,
  posicionConMedidaDelErp,
} from "@/lib/menu-de-tamano";
import { useDigitalizaciones } from "./digitalizaciones-del-pedido";
import { ClaveDeLogo } from "./ClaveDeLogo";
import { GuiasDeLaPrenda } from "./GuiasDeLaPrenda";
import { QueVaEnLaPosicion, type QueVa } from "./QueVaEnLaPosicion";
import {
  ANCHO_POR_OMISION_CM,
  bloqueosDeTextos,
  textosDeLaPosicion,
} from "@/lib/erp/textos-bordados";
import { proponerMedidaDeTexto, type PropuestaDeTexto } from "@/lib/propuesta-de-medida";
import { AvisoDeAjuste } from "./AvisoDeAjuste";
import { descripcionSugerida } from "@/lib/erp/sugerir-tela-de-muestra";
import { cargoEnLaPosicion } from "@/lib/digitalizacion";
import {
  abrirEnDonde,
  tomarAbrirEnDonde,
  tomarAbrirEnGenerar,
  tomarAbrirEnLogotipo,
  tomarClaveAlAbrir,
} from "@/lib/resolver-alarma";
import { tomarIntencionDelEstudio } from "@/lib/intencion-del-estudio";
import { claveDelLogotipoPuesto } from "@/lib/personalizacion/prenda-en-el-estudio";

/* ── Editor ──────────────────────────────────────────────────────────────── */

/** Cuánto se acerca la prenda a una parte chica (cuello). */
const LENTE = 2.1;
/** El acercamiento al soltar un logotipo: más suave que la lente del cuello
 *  (se ve la posición con su alrededor) y cuánto dura antes de regresar. */
const LENTE_AL_SOLTAR = 1.7;
const PULSO_DE_LENTE_MS = 1600;
/** El acercamiento al pecho de un texto: la letra se dibuja a escala real y
 *  sólo de cerca se lee (tope de la cámara: 400 %). */
const LENTE_TEXTO = 3.6;

/** LA CÁMARA DE LA PREVISUALIZACIÓN (Diego, 2026-10-30: «permíteme agregar algo
 *  para hacer zoom in, zoom out, arrastrar la vista»). `x`/`y` en % de la caja
 *  de la foto; con el origen al centro, a escala `s` la foto sobra (s − 1)·50 %
 *  por lado, y el arrastre se topa ahí para no enseñar su borde. */
type Camara = { s: number; x: number; y: number };
/** Centímetros a la décima, sin ceros de sobra («7.5», «8»). */
const fmtCm = (v: number) => String(Math.round(v * 10) / 10);
const CAMARA_QUIETA: Camara = { s: 1, x: 0, y: 0 };
const CAMARA_MAX = 4;
const CAMARA_PASO = 1.25;
function encuadrar(s: number, x: number, y: number): Camara {
  const z = Math.min(CAMARA_MAX, Math.max(1, s));
  const m = (z - 1) * 50;
  const tope = (v: number) => Math.min(m, Math.max(-m, v));
  return { s: z, x: tope(x), y: tope(y) };
}
/** Otra escala sin mover el centro de lo que se ve. */
function conEscala(c: Camara, s: number): Camara {
  const z = Math.min(CAMARA_MAX, Math.max(1, s));
  return encuadrar(z, (c.x * z) / c.s, (c.y * z) / c.s);
}
/** Otra escala dejando QUIETO el punto (px, py) —en % desde el centro de la
 *  caja— bajo el cursor o los dedos: la rueda y el doble toque acercan ahí. */
function haciaPunto(c: Camara, s: number, px: number, py: number): Camara {
  const z = Math.min(CAMARA_MAX, Math.max(1, s));
  return encuadrar(z, px - (z * (px - c.x)) / c.s, py - (z * (py - c.y)) / c.s);
}
/** Dónde cae un punto de la pantalla, en % desde el centro de la caja de la foto. */
function puntoEnLaCaja(el: Element, x: number, y: number) {
  const r = el.getBoundingClientRect();
  return { px: ((x - r.left) / r.width - 0.5) * 100, py: ((y - r.top) / r.height - 0.5) * 100 };
}
/** La caja 3:4 de las coordenadas dentro de la caja 2:3 de la foto: su borde
 *  de arriba y su alto, en % del alto de la 2:3 (1/12 ÷ 1.5 y 4/3 ÷ 1.5). */
const FRANJA_ARRIBA = 100 / 18;
const FRANJA_ALTO = 800 / 9;

/** La miniatura REAL de un logotipo elegido: el PNG del arte del cliente (su
 *  `logoNombre` es el data URL) o el arte del catálogo. Sin imagen, "" — nunca
 *  una de relleno. */
function srcDeMiniatura(e: Pick<Eleccion, "arteDelCliente" | "logo" | "logoNombre">): string {
  if (e.arteDelCliente) return e.logoNombre.startsWith("data:") ? e.logoNombre : "";
  return urlArteLogo(e.logo);
}

/** UNA MINIATURA QUE SÓLO EXISTE SI SU IMAGEN EXISTE (2026-10-15).
 *
 * El índice de Sucursal Norte (`indice.server.ts`) sólo tiene el PNG publicado
 * en el blob para 5 085 de 26 859 logotipos (columna `arte`); `urlArteLogo`
 * arma la URL por convención aunque el archivo no exista. IMSS GOBIERNO
 * `LN14787` responde 404 (sus variantes `A`/`B` sí, ~400 KB): el `<img>` roto
 * quedaba como un cuadro blanco con borde. Aquí la caja no se pinta hasta que
 * el navegador confirma `onLoad`, y un 404 la deja fuera: la tarjeta enseña
 * sólo el nombre (placeholder honesto, nunca un cuadro vacío). */
function MiniaturaSiCarga({
  src,
  className,
  testId,
}: {
  src: string;
  className: string;
  testId: string;
}) {
  const [estado, setEstado] = useState<"cargando" | "lista" | "sin-imagen">("cargando");
  if (estado === "sin-imagen") return null;
  return (
    <img
      src={src}
      alt=""
      data-testid={testId}
      data-estado={estado}
      onLoad={() => setEstado("lista")}
      onError={() => setEstado("sin-imagen")}
      className={className}
      style={estado === "cargando" ? { display: "none" } : undefined}
    />
  );
}

/** UscLogotipoEdit.cs:844 · «Ya existe un elemento en la posición …». */
const MOTIVO_OCUPADA = "Ya hay un bordado en esta posición de la prenda: el ERP no la repite.";

/* «¿EN CUÁL VAS A BORDAR?» SE FUE (v39, 6-B). Era el paso 1 de esta
 * entrevista: tarjetas de prenda con «Bordar en esta» debajo, mientras arriba
 * ya decía en cuál se estaba bordando. Preguntaba dos veces lo mismo, y la
 * pregunta de verdad —qué prendas llevan bordado— se contesta al cerrar, con
 * el pedido completo a la vista (`InterruptorTodasLasFamilias`). El estudio
 * abre directo en «¿Dónde va el bordado?» sobre la prenda con la que se llegó,
 * o la primera marcada (`Paso3Bordado`). */
/** Los sub-pasos del estudio, en orden: una sección a la vez. Desde el
 *  2026-10-15 (orden de Diego, sustituye la del 2026-10-05) lo primero es el
 *  logotipo; luego dónde va, el tamaño y revisar. «Revisar» es la vista bordada (`Modelado`), que se
 *  abre con el toque de GENERAR en `Paso3Bordado`. */
export type SubpasoDelEstudio = "logotipo" | "donde" | "tamano";
/** Evento con el que «Generar» pide colocar los logotipos que esperan posición. */
export const COLOCAR_LOS_QUE_ESPERAN = "unitam:colocar-los-que-esperan";
/* EL ESTUDIO DE BORDADO (Diego, 2026-10-20): «Dónde va» y «Tamaño» son UN
 * solo sub-paso, «Estudio de bordado», con la prenda en grande y un menú de
 * dos pestañas (Posición · Tamaño y ajustes). Por dentro siguen siendo las
 * dos secciones de siempre (`seccion` «donde» / «que»), con sus reglas
 * bloqueadas intactas; sólo cambia cómo se presentan. */
export const SUBPASOS_DEL_ESTUDIO = [
  { id: "logotipo", n: 1, titulo: "Logotipo" },
  { id: "estudio", n: 2, titulo: "Estudio de bordado" },
  { id: "revisar", n: 3, titulo: "Revisar y confirmar" },
] as const;

export type IdDelSubpaso = (typeof SUBPASOS_DEL_ESTUDIO)[number]["id"];

/** La tira de sub-pasos. SE PUEDE TOCAR (Diego, 2026-11-14: «sólo quería que
 *  los botones de esas 3 partes se puedan dar clic»): con `onIr`, cada número
 *  lleva a su sub-paso si ya está disponible. El que no lo está se ve apagado
 *  y, al tocarlo, dice por qué en texto (`motivos`); nunca se salta un toque
 *  de los 6 intocables: si falta generar, «Revisar y confirmar» es el mismo
 *  toque explícito que «Generar mi bordado personalizado» (2026-11-14). Sin
 *  `onIr`, sólo indica. */
export function TiraDeSubpasos({
  actual,
  onIr,
  motivos = {},
  pistas = {},
}: {
  actual: SubpasoDelEstudio | "revisar";
  onIr?: (id: IdDelSubpaso) => void;
  /** Qué hace tocarlo, cuando no es sólo «ir» (texto del `title`). */
  pistas?: Partial<Record<IdDelSubpaso, string | null>>;
  /** Por qué no se puede ir a ese sub-paso todavía (null/ausente = sí se puede). */
  motivos?: Partial<Record<IdDelSubpaso, string | null>>;
}) {
  const id = actual === "donde" || actual === "tamano" ? "estudio" : actual;
  const i = SUBPASOS_DEL_ESTUDIO.findIndex((x) => x.id === id);
  const [motivo, setMotivo] = useState<string | null>(null);
  useEffect(() => setMotivo(null), [id]);
  /* LA PÍLDORA QUE SE DESLIZA (alta costura, ola 2): se mide el paso actual y
   * la píldora de vidrio (`::before`, styles-alta-costura.css) viaja hasta él
   * por transform. Las columnas no miden lo mismo en el iPad: se mide, no se
   * calcula. Sólo escribe variables CSS; la píldora no recibe toques. */
  const tira = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    const ol = tira.current;
    if (!ol) return;
    const medir = () => {
      const el = ol.querySelector<HTMLElement>('.estudio-subpasos__paso[aria-current="step"]');
      if (!el) return ol.removeAttribute("data-pildora");
      const a = ol.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      ol.style.setProperty("--pildora-x", `${b.left - a.left}px`);
      ol.style.setProperty("--pildora-y", `${b.top - a.top}px`);
      ol.style.setProperty("--pildora-w", `${b.width}px`);
      ol.style.setProperty("--pildora-h", `${b.height}px`);
      /* La primera medida aparece en su lugar; desde la segunda, se desliza. */
      ol.setAttribute("data-pildora", ol.hasAttribute("data-pildora") ? "viaja" : "puesta");
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(ol);
    return () => ro.disconnect();
  }, [id]);
  return (
    <ol
      ref={tira}
      className="estudio-subpasos"
      data-testid="subpasos-del-estudio"
      data-navegable={onIr ? "si" : undefined}
      aria-label="Pasos del bordado"
    >
      {SUBPASOS_DEL_ESTUDIO.map((x, k) => {
        const estado = k < i ? "hecho" : k === i ? "actual" : "pendiente";
        const dentro = (
          <>
            <span className="estudio-subpasos__n" aria-hidden>
              {x.n}
            </span>
            <span className="estudio-subpasos__titulo">{x.titulo}</span>
          </>
        );
        if (!onIr)
          return (
            <li
              key={x.id}
              className="estudio-subpasos__paso"
              data-estado={estado}
              aria-current={k === i ? "step" : undefined}
            >
              {dentro}
            </li>
          );
        const porQue = k === i ? null : (motivos[x.id] ?? null);
        /* ESTUDIO LIMPIO (v44 · P6): el paso en que se está no es un botón
         * (tocarlo no hacía nada); se lee igual y conserva su marca. */
        if (k === i)
          return (
            <li key={x.id} className="estudio-subpasos__item">
              <span
                className="estudio-subpasos__paso"
                data-estado={estado}
                data-testid={`subpaso-ir-${x.id}`}
                aria-current="step"
              >
                {dentro}
              </span>
            </li>
          );
        return (
          <li key={x.id} className="estudio-subpasos__item">
            <button
              type="button"
              className="estudio-subpasos__paso touch press"
              data-estado={estado}
              data-testid={`subpaso-ir-${x.id}`}
              aria-current={k === i ? "step" : undefined}
              aria-disabled={porQue ? true : undefined}
              title={porQue ?? (k === i ? undefined : (pistas[x.id] ?? undefined))}
              onClick={() => {
                if (k === i) return;
                if (porQue) return setMotivo(porQue);
                setMotivo(null);
                onIr(x.id);
              }}
            >
              {dentro}
            </button>
          </li>
        );
      })}
      {motivo && (
        <li className="estudio-subpasos__motivo" role="status" data-testid="subpaso-motivo">
          {motivo}
        </li>
      )}
      {/* EN TABLET NO HAY CURSOR (revisor, 2026-11-14): lo que hace «3» sin
       * generar se dice en texto visible junto a la tira, no sólo en `title`. */}
      {!motivo && onIr && id !== "revisar" && pistas.revisar && !motivos.revisar && (
        <li className="estudio-subpasos__motivo" data-testid="subpaso-pista">
          {PISTA_REVISAR_CORTA}
        </li>
      )}
    </ol>
  );
}

/** Lo que impide GENERAR esta prenda: un texto que el NT rechazaría (reglas
 *  del ERP, `textos-bordados.ts`, y lo que `revisarTextoBordado` encontró con
 *  la medida viva). Es lo mismo que apaga «Generar mi bordado personalizado». */
export function bloqueosParaGenerar(partida: Partida | undefined): string[] {
  if (!partida) return [];
  const b = bordadosDe(partida);
  return [
    ...new Set([
      ...bloqueosDeTextos(b),
      ...b.flatMap((e) => (e.modo === "texto" ? (e.texto.fallosDelErp ?? []) : [])),
      /* v44 · P7: un detalle REAL de la prenda que no se puede bordar. */
      ...b.flatMap((e) => (e.avisoQueImpide ? [e.avisoQueImpide] : [])),
      /* Prueba 6 · BOR-01 (2026-12-04): `spu_ValTipoLogoXTipoPrenda`. */
      ...tecnicasQueLaPrendaNoAcepta(partida),
    ]),
  ];
}

/** Los logotipos de la prenda cuya técnica el ERP no acepta en ese modelo
 *  (`spu_ValTipoLogoXTipoPrenda`, `erp/familia.ts`): «El modelo no acepta este
 *  tipo de logotipo». Los textos no entran (su clave es LG006A/LG007A). */
export function tecnicasQueLaPrendaNoAcepta(partida: Partida | undefined): string[] {
  return tecnicasQueLaPartidaNoAcepta(partida, TIPOS_LOGO);
}

/** El nombre del botón de generar según lo que lleva la prenda (Prueba 5 ·
 *  BOR-03, 2026-12-04): «bordado» sólo si algo es bordado o texto; si todo es
 *  impreso, vinil o parche dice «diseño». */
export const BOTON_GENERAR_DISENO = "Generar mi diseño personalizado";
export function nombreDelBotonGenerar(partida: Partida | undefined): string {
  const b = partida ? bordadosDe(partida).filter((e) => !e.sinPosicion) : [];
  if (b.length === 0) return BOTON_GENERAR_FLUJO;
  const hayBordado = b.some((e) => e.modo === "texto" || /bordado|gorra/i.test(e.tipo));
  return hayBordado ? BOTON_GENERAR_FLUJO : BOTON_GENERAR_DISENO;
}

/** ¿Todo el bordado de la prenda ya está generado? */
export function todoGenerado(partida: Partida | undefined): boolean {
  const b = partida ? bordadosDe(partida) : [];
  return b.length > 0 && b.every((e) => e.generado);
}

/** Nombre del botón de generar en el flujo (Paso3Bordado). */
/* LAS 3 ZONAS + «MÁS» AL ARRASTRAR, APAGADAS (Diego, 30-nov noche): «no me
 * gusta… me salen botones grandes… debería de ser como estaba antes: la
 * soltaba en un punto verde y ahí me preguntaba la posición específica».
 * Regresa el arrastre a los puntos verdes de todas las vistas (espalda
 * incluida). El código queda por si se retoma; no se pinta ni recibe nada. */
const ZONAS_RAPIDAS_AL_ARRASTRAR = false;
export const BOTON_GENERAR_FLUJO = "Generar mi bordado personalizado";
/** Nombre del botón de generar en la ventana de la hoja (EstudioDeLaPrenda). */
export const BOTON_GENERAR_VENTANA = "Generar el bordado";

/** Por qué «3 Revisar y confirmar» todavía no abre (null = sí abre).
 *  GENERAR ES OPCIONAL (Diego, 2026-11-14): si el bordado no está generado,
 *  tocar «3» hace LO MISMO que el botón «Generar mi bordado personalizado»
 *  —un toque explícito de quien atiende, nunca uno solo— y abre la revisión.
 *  Sólo no abre si no hay qué generar o si generar está bloqueado. */
export function motivoParaRevisar(
  partida: Partida | undefined,
  hayAdonde = true,
  /** El nombre del botón de generar EN ESTE CONTEXTO: «Generar mi bordado
   *  personalizado» en el flujo, «Generar el bordado» en la ventana. */
  boton: string = BOTON_GENERAR_FLUJO,
): string | null {
  if (!hayAdonde) return "Aquí no hay vista bordada que revisar.";
  const b = partida ? bordadosDe(partida) : [];
  if (b.length === 0) return "Primero ponga un logotipo o texto en una posición.";
  if (b.some((e) => e.sinPosicion)) return "Hay un logotipo esperando su posición.";
  if (!todoGenerado(partida)) {
    const bloqueo = bloqueosParaGenerar(partida)[0];
    if (bloqueo) return `«${boton}» está detenido: corrija el texto (${bloqueo}).`;
  }
  return null;
}

/** Lo que dice «3» cuando abre generando (texto visible junto a la tira). */
export const PISTA_REVISAR_GENERA = (boton: string = BOTON_GENERAR_FLUJO) =>
  `Tocar «3» genera el bordado (igual que «${boton}») y abre la revisión.`;

/** La misma pista, corta, para el texto visible: vive en la 4.ª columna de la
 *  tira (vacía con 3 pasos) y NO agrega renglón. Como renglón propio empujaba
 *  el estudio ~20 px y la bandeja de logotipos quedaba bajo la barra de
 *  «Generar»: soltar en el cuello dejó de asignar (v72, 2026-11-14). */
export const PISTA_REVISAR_CORTA = "«3» genera el bordado y abre la revisión.";

/** Ver `saludados` en `Editor`. */
const SALUDADOS_DE_LA_SESION = new Set<string>();

export function Editor({
  partida,
  onSubpaso,
  skuVisto,
  onSkuVisto,
  onRevisar,
  nombreGenerar = BOTON_GENERAR_FLUJO,
}: {
  partida: Partida;
  /** Cómo se llama el botón de generar donde está montado el estudio. */
  nombreGenerar?: string | undefined;
  /** «3 Revisar y confirmar» de la tira: abre la vista bordada; si falta
   *  generar, genera primero (mismo toque que el botón). Sin él, ese número no
   *  lleva a ningún lado (Diego, 2026-11-14). */
  onRevisar?: (() => void) | undefined;
  /** La talla (SKU del renglón) que se previsualiza, elegida en la tira del
   *  estudio (Diego, 2026-10-28). Sin ella, la primera talla de la partida. */
  skuVisto?: string | undefined;
  onSkuVisto?: ((sku: string) => void) | undefined;
  /** Avisa en qué sub-paso está, para que `Paso3Bordado` enseñe GENERAR solo
   *  en «Tamaño en la prenda». */
  onSubpaso?: (s: SubpasoDelEstudio) => void;
}) {
  const {
    encabezado,
    partidas: partidasDelPedido,
    setEleccion,
    quitarPosicion: quitarDelPedido,
    actualizarPartida,
    copiarBordadosA,
    avisosConfirmados,
    confirmarAviso,
  } = usePedido();
  /* El hilo elegido en «Hilos y fondo» se ve en la marca HD (2026-11-16). */
  useArtesConHilos();
  const lista = listaValida(encabezado.lista);
  const renglones = partida.renglones.filter((r) => r.cantidad > 0);
  const [skuPropio, setSkuPropio] = useState(renglones[0]?.sku ?? "");
  /* LO QUE SE VE ES DONDE SE ESCRIBE (auditoría 2026-12-09). Con una talla en
   * edición por grupos, ESA es la que se previsualiza: al volver de otra prenda
   * el estudio enseñaba la primera talla y escribía en la del candado. Y elegir
   * otra talla aquí mueve el candado con ella. */
  const candado = tallaEnEdicion(partida);
  const sku =
    candado ?? (skuVisto && renglones.some((r) => r.sku === skuVisto) ? skuVisto : skuPropio);
  const setSku = (s: string) => {
    setSkuPropio(s);
    onSkuVisto?.(s);
    if (candado && s !== candado && renglones.some((r) => r.sku === s)) {
      /* El estudio se vuelve a montar (`claveDeEdicion`): que abra en «Dónde va». */
      abrirEnDonde(partida.id);
      actualizarPartida(partida.id, { grupoEnEdicion: s });
    }
  };
  const renglon = renglones.find((r) => r.sku === sku) ?? renglones[0];
  /* QUÉ POSICIONES ADMITE ESTA PRENDA, y si su medida está respaldada por el
   * catálogo del ERP. Ver `posiciones-de-la-prenda.ts`: hasta hoy el estudio
   * medía toda prenda contra un Polo Caballero escrito a mano. */
  const cobertura = useMemo(() => posicionesDeLaPrenda(sku, { soloBordado: true }), [sku]);
  /* TODAS LAS PARTES, DE UNA SOLA FUENTE: las cinco de siempre y las del
   * catálogo del ERP (cuello izquierdo y derecho, parte baja, costado, puño).
   * Antes eran dos listas y solo una se sabía dibujar: ver
   * `mapa-de-posiciones.ts`. */
  /* CON EL BRIDGE DEL ERP (v42), las partes y sus posiciones exactas salen
   * del ERP en vivo (`use-mapa-del-erp.ts`); sin bridge, la copia de siempre.
   * El encuadre en la foto es SIEMPRE el calibrado de `mapa-de-posiciones.ts`. */
  /* LOS LOGOTIPOS DEL CLIENTE EN EL ERP (spu_pvCatLogotipos_Grd): se ofrecen
   * primero en «¿Qué va?» y deciden tipo / 3D / giro de los SP de abajo. */
  /* Por la CLAVE del cliente, no por su nombre: con el nombre el bridge daba
   * 400 y nunca llegaban sus logotipos (entrenamiento de pedidos, 2026-10-27).
   * Sin atarlo a la bandera de cliente de la base (afe106e6): la clave de un
   * cliente nuevo ya viene comprobada contra el directorio y no trae nada. */
  /* 2026-12-21 (comentario 14): SÓLO del cliente registrado. La clave de un
   * cliente nuevo es una base propuesta que puede ser la de OTRO cliente del
   * ERP, y enseñaría sus logotipos. */
  const claveRegistrada = claveComprobadaDelCliente(encabezado);
  const logosDelCliente = useLogotiposDelCliente(claveRegistrada).r?.datos ?? null;
  /* v44 · P5: lo que el cliente identificado ya bordó (sus últimos pedidos con
   * partidas y logotipos, la misma consulta de «Comprar otra vez»); sus
   * posiciones van primero en las 3 más usadas. */
  const posicionesDelCliente = usePosicionesDelCliente(claveRegistrada, renglon?.sku ?? null);
  /* EL LOGO REAL DEL PEDIDO PARA LOS SP (restricciones-posiciones.ts): la
   * elección que ya lleva logotipo, o la primera; su técnica, y si es un logo
   * del cliente en el ERP, su tipo, su «3D» y su giro. Sin elección, el
   * bordado plano sin girar de siempre. */
  /* LO QUE SE PIDIÓ DESDE EL CARRITO (Diego, 2026-12-14; «Tamaño e hilos» de la
   * prenda, `intencion-del-estudio.ts`): el estudio abre EN el logotipo ya
   * puesto de esta prenda y directo en su tamaño o en sus hilos. Se toma una
   * sola vez; sin logotipo puesto, el estudio abre como siempre. */
  /* TRAS UNA RECARGA (C38, 2026-12-21) el estudio retoma donde iba: la
   * posición, la sección y —si estaba en el tamaño o en los hilos de un
   * logotipo puesto— el mismo camino de la intención del carrito. Se toma una
   * sola vez y sólo si el dato sigue existiendo (`lugar-del-camino.ts`). */
  const [delLugar] = useState(() => tomarLugarDelEstudio(partida.id));
  const [intencion] = useState(() => {
    const i = tomarIntencionDelEstudio(partida.id);
    const clave = i && renglon ? claveDelLogotipoPuesto(renglon.elecciones) : null;
    if (i && clave) return { que: i.que, clave };
    const pos = delLugar.posicion;
    const e = pos ? renglon?.elecciones[pos] : undefined;
    return (delLugar.subpaso === "hilos" || delLugar.subpaso === "tamano") &&
      pos &&
      e?.logo &&
      !e.sinPosicion
      ? { que: delLugar.subpaso, clave: pos }
      : null;
  });
  const [hilosPorAbrir, setHilosPorAbrir] = useState(intencion?.que === "hilos");
  /* La posición que trae la alarma (medida fuera del bastidor, texto incompleto). Se
   * toma una sola vez, al montar. */
  const [claveDeLaAlarma] = useState(() => {
    const c = tomarClaveAlAbrir(partida.id);
    return c && renglon?.elecciones[c] ? c : null;
  });
  const [enfocada, setEnfocada] = useState<string>(
    () =>
      intencion?.clave ??
      /* La alarma «medida fuera del bastidor» abre en ESA posición (2026-11-25). */
      claveDeLaAlarma ??
      (delLugar.posicion && renglon?.elecciones[delLugar.posicion]
        ? delLugar.posicion
        : undefined) ??
      (renglon && posicionesMarcadas(renglon.elecciones, renglon.sku)[0]?.clave) ??
      /* La primera posición REAL del ERP (lado izquierdo si la prenda lo
       * tiene); la clave corta de siempre sólo si la prenda no tiene ninguna. */
      (
        posicionesDelMapa(sku).find((f) => f.nombre === POSICION_DEFAULT.nombre) ??
        posicionesDelMapa(sku)[0]
      )?.clave ??
      POSICION_DEFAULT.clave,
  );
  /* CON VARIOS LOGOTIPOS EN LA PRENDA (2026-10-07) manda el de la posición
   * enfocada: antes era siempre el primero, y el tipo / 3D / giro de un logo
   * decidía las posiciones del ERP del otro. */
  const eleccionGuia = renglon
    ? renglon.elecciones[enfocada]?.logo
      ? renglon.elecciones[enfocada]
      : (Object.values(renglon.elecciones).find((e) => e?.logo) ??
        Object.values(renglon.elecciones)[0])
    : undefined;
  /* SÓLO POSICIONES DEL ERP para esta prenda y esta técnica (Diego,
   * 2026-10-08; `posicionesDelMapa`). Sin catálogo, la lista va vacía y el
   * aviso «Esta prenda no tiene posiciones dadas de alta en el ERP» lo dice. */
  const tecnicaGuia = eleccionGuia?.tipo ?? null;
  const copiaDelMapa = useMemo(() => posicionesDelMapa(sku, tecnicaGuia), [sku, tecnicaGuia]);
  const logoDelPedido = useMemo(() => {
    const clave = eleccionGuia?.logo?.trim();
    const delErp = clave ? logosDelCliente?.find((l) => l.clave.trim() === clave) : null;
    return logoDelPedidoDe(eleccionGuia?.tipo, delErp);
  }, [eleccionGuia?.tipo, eleccionGuia?.logo, logosDelCliente]);
  const delErp = useMapaDelErp(sku, copiaDelMapa, renglon?.talla, logoDelPedido);
  const mapa = delErp.filas;
  /* LA ESPALDA DE ESTA PRENDA EN ESTA TALLA (Diego, 2026-10-07): todas sus
   * regiones y posiciones exactas del ERP, para «+posiciones» de la fila
   * «Espalda» (`src/lib/erp/posiciones-por-prenda.ts`). `null` mientras carga su chunk. */
  const espalda = useEspaldaDeLaPrenda(sku, renglon?.talla);
  /* LA POPULARIDAD DE ESTA PRENDA (Diego, 2026-10-23), no la de la polo:
   * pvPedKitLog de 6 meses por genérico (`uso-por-prenda-6m.json`). */
  const popularidad = useMemo(
    () => usosDePosicionEnLaPrenda(sku, renglon?.talla),
    [sku, renglon?.talla],
  );
  /* La leyenda roja de medida máxima por fila (Diego, 2026-10-23 mañana) se
   * QUITÓ por orden suya del mismo día: no se alcanzaba a leer. El ajuste a la
   * máxima y su aviso a la campana siguen vivos. */

  const [zoom, setZoom] = useState(false);
  const [masAbierto, setMasAbierto] = useState(false);
  const posDeLaCopia: PosicionDelMapa =
    posicionDeClave(enfocada, sku) ?? posicionDeClave(POSICION_DEFAULT.clave)!;
  /* La medida máxima de ESTA talla según el ERP, si la tiene tabulada; si no,
   * la de siempre. */
  const maxCmDelErp = maxCmDeLaMedida(delErp.medidaDe(posDeLaCopia.clave));
  const pos: PosicionDelMapa = useMemo(
    /* En el lugar de SU familia y SU modelo (`calibracion-de-dibujo.ts`): la
     * vista que se abre y la marca que se pinta son las mismas que el PDF. */
    () => posicionConMedidaDelErp(dibujarEnSuFamilia(posDeLaCopia, sku), maxCmDelErp),
    [posDeLaCopia, maxCmDelErp, sku],
  );
  const el = renglon?.elecciones[enfocada];
  /* COMPUERTA «¿QUÉ LLEVA?» (Diego, 2026-10-28 / 2026-11-14): una posición en
   * la que todavía no se tocó Logotipo · Texto sólo enseña esas dos opciones.
   * Una posición que ya trae logotipo, arte o el modo texto ya se contestó. */
  const [queVaElegido, setQueVaElegido] = useState<Record<string, true>>({});
  /* COMENTARIO 26 (C44, Diego 2026-12-21): TODO QUITAR BORRA TAMBIÉN LO
   * CONTESTADO EN «¿QUÉ LLEVA?». Sin esto, la elección que el efecto de
   * `sinPosicion` recrea en la misma llave heredaba la respuesta vieja y la
   * pestaña logo/texto saltaba sola. */
  const quitarPosicion = (pid: string, sku: string, clave: string, soloEsta?: boolean) => {
    quitarDelPedido(pid, sku, clave, soloEsta);
    const llave = `${pid}:${sku}:${clave}`;
    setQueVaElegido((m) => {
      if (!m[llave]) return m;
      const { [llave]: _quitada, ...resto } = m;
      return resto;
    });
  };
  const llaveQueVa = `${partida.id}:${renglon?.sku ?? ""}:${enfocada}`;
  const pendienteQueVa =
    !!el && !queVaElegido[llaveQueVa] && el.modo === "imagen" && !el.logo && !el.arteDelCliente;
  const foto = fotoDe(partida.modelo);
  /* LO QUE ESTE PEDIDO DIGITALIZA (v40, 6-B): el motor se recalcula con cada
   * cambio; aquí solo se pregunta cuál toca a cada posición. */
  const { cargos, tasaIva } = useDigitalizaciones();
  const cargoDe = (clave: string) => cargoEnLaPosicion(cargos, partida.id, clave);
  const cargoEnfocado = cargoDe(enfocada);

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
  const clavesConLogo = (renglon ? posicionesMarcadas(renglon.elecciones, renglon.sku) : [])
    .filter((x) => renglon?.elecciones[x.clave]?.logo)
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
  const enfocadaSinPosicion = Boolean(renglon?.elecciones[enfocada]?.sinPosicion);

  const { vistaFoto, vistaMostrada } = useMemo(() => {
    if (!foto) return { vistaFoto: "", vistaMostrada: "Frente" };
    /* UN CAJÓN «SIN POSICIÓN» NO TIENE LUGAR (barrido 25-nov noche 3): su clave
     * es la primera libre del ERP (a veces una manga) y el estudio abría de
     * lado con los logotipos esperando en la tira. Enfocado uno así, Frente. */
    const quiere = vistaAMano ?? (enfocadaSinPosicion ? "Frente" : vistaDeLaPosicion(pos));
    const propia = foto.vistas.find((v) => v[0] === quiere)?.[1];
    return {
      vistaFoto: propia ?? foto.principal,
      vistaMostrada: propia ? quiere : "Frente",
    };
  }, [foto, pos, vistaAMano, enfocadaSinPosicion]);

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
    ? (foto.vistas.find((v) => v[0] === vistaDeLaPosicion(pos))?.[0] ?? "Frente") === vistaMostrada
    : true;

  /* ── LAS POSICIONES MARCADAS, TODAS A LA VEZ ─────────────────────────────
   *
   * REPORTADO: con dos, tres o cuatro posiciones marcadas, la prenda sólo
   * pintaba la enfocada; las demás eran un punto verde, y las miniaturas de
   * las cuatro vistas eran la foto lisa. Tampoco había dónde decir qué tamaño
   * lleva cada una. Ahora cada posición se dibuja en su vista y a su medida, en
   * la foto grande y en las miniaturas, y tiene su propia fila de tamaño. */
  const marcadas = renglon
    ? posicionesMarcadas(renglon.elecciones, renglon.sku).map((p) =>
        dibujarEnSuFamilia(p, renglon.sku),
      )
    : [];
  const enTalla = (p: PosicionPrevia) => posicionEnLaTalla(p, renglon?.talla ?? "", partida.modelo);
  /** La vista desde la que se ve una posición en ESTA prenda (sin la vista
   *  propia, el frente). La misma cuenta que `seVeDesdeAqui`. */
  const vistaDe = (p: PosicionPrevia) =>
    foto ? (foto.vistas.find((v) => v[0] === vistaDeLaPosicion(p))?.[0] ?? "Frente") : "Frente";
  /* La que la prenda no tiene (puño en manga corta) no se pinta: la lista lo dice. */
  const enEstaVista = marcadas.filter((p) => vistaDe(p) === vistaMostrada && !p.sinLugarEnElModelo);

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

  /* LA DESCRIPCIÓN SUGERIDA SE GUARDA (Diego, 2026-10-08): en cuanto hay un
   * arte del cliente sin descripción (`undefined`: nadie la ha tocado), se
   * escribe el nombre del cliente en mayúsculas en TODAS sus tallas, aunque no
   * se abra el sub-paso «Logotipo». Borrarla a mano (`""`) no la vuelve a
   * llenar. La tela NO: sigue esperando «Confirmar». */
  const sinDescripcion = partida.renglones
    .flatMap((r) =>
      Object.entries(r.elecciones)
        .filter(([, e]) => e.arteDelCliente && e.modo === "imagen" && e.descripcion === undefined)
        .map(([clave]) => `${r.sku}\u0000${clave}`),
    )
    .join("|");
  useEffect(() => {
    const d = descripcionSugerida(encabezado.cliente);
    if (!d || !sinDescripcion) return;
    for (const k of sinDescripcion.split("|")) {
      const [sku, clave] = k.split("\u0000");
      if (sku && clave) setEleccion(partida.id, sku, clave, { descripcion: d }, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sinDescripcion, encabezado.cliente]);

  /* «MISMO LOGOTIPO EN TODAS LAS POSICIONES». Encendido, lo que lleva la
   * posición enfocada se copia a las demás marcadas —cada una con su tamaño y
   * su posición—, y se sigue copiando mientras se edite. Si la enfocada todavía
   * está vacía (se acaba de marcar), manda la primera que ya lleve algo: así la
   * nueva se llena en vez de vaciar a las otras. La vista previa y la firma se
   * caen solas en `setEleccion` en cuanto cambia lo que el cliente vio. */
  const [mismoLogo, setMismoLogo] = useState(false);
  /* OTRO LOGOTIPO (2026-10-07): el selector «¿En qué posición va?», la
   * posición ocupada que espera el segundo toque para reemplazarse y el aviso
   * de que «mismo logotipo en todas» se apagó. */
  const [selector, setSelector] = useState<
    null | { modo: "agregar" } | { modo: "mover"; desde: string }
  >(null);
  const [porReemplazar, setPorReemplazar] = useState<string | null>(null);
  /* ACCIONES POR LOGOTIPO (MEJORAS-2026-10-14 §2): «Reemplazar archivo» pide a
   * `Logo` de esa posición que quite su arte (`quitarElArte`); «Eliminar» espera
   * la confirmación que nombra el logotipo, la prenda y la posición. */
  const [reemplazo, setReemplazo] = useState<{ clave: string; n: number } | null>(null);
  /* «Editar logotipo» desde el menú del logo (2026-11-13): abre su `Logo` con
   * el panel de edición sobre la foto original. */
  const [editarEn, setEditarEn] = useState<{ clave: string; n: number } | null>(null);
  const [porQuitar, setPorQuitar] = useState<{
    texto: string;
    logo: string;
    subido: boolean;
    nombre: string;
    claves: string[];
  } | null>(null);
  const [avisoMismoLogo, setAvisoMismoLogo] = useState(false);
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
  /* LÍMITE QUE DETIENE (Diego, 2026-11-24): el texto que no cabe en la
   * posición en alguna talla del pedido ya no deja continuar
   * (`limite-de-medida.ts`); el máximo es el mismo que pinta «No cabe». */
  const limiteDelTexto =
    el && el.modo === "texto" && el.texto.texto.trim()
      ? bloqueoPorMedida({
          cm: medirBloquePorRenglon(el.texto, renglonesDeTexto(el.texto.texto)).anchoCm,
          maximosCm: renglones.map((r) => {
            if (!delErp.origen) return pos.maxCm ?? null;
            const m = delErp.medidaEnTalla(enfocada, r.talla);
            return m?.ancho ?? m?.diametro ?? ANCHO_POR_OMISION_CM;
          }),
          donde: (
            mapa.find(
              (p) =>
                p.claves.includes(enfocada) ||
                p.especificas.some((x) => x.clave === enfocada) ||
                (p.grupos ?? []).some((g) => g.especificas.some((x) => x.clave === enfocada)),
            )?.nombre ?? nombreEnMostrador(pos.nombre)
          ).toLowerCase(),
        })
      : null;
  /* AJUSTE AUTOMÁTICO DEL TEXTO (Diego, 2026-11-24, vuelta 3): si el texto no
   * cabe, tras una pausa se baja a la letra más grande de su familia que sí
   * cabe (se aplica sola) o, si no basta y la clave admite 2 textos, se SUGIERE
   * partirlo (cambia lo que se cobra). La mini ventana dice por qué. Lógica en
   * `lib/propuesta-de-medida.ts`. */
  const [avisoTexto, setAvisoTexto] = useState<
    (PropuestaDeTexto & { clave: string; pidio: string; renglonN: number }) | null
  >(null);
  const firmaLimiteTexto =
    limiteDelTexto?.bloquea && el?.modo === "texto"
      ? JSON.stringify([enfocada, el.texto.texto, el.texto.tipoLetra, el.texto.porRenglon])
      : "";
  useEffect(() => {
    if (!firmaLimiteTexto || !el || el.modo !== "texto") return;
    const t = setTimeout(() => {
      const desc = candidatasDeTexto().find((c) => c.clave === enfocada)?.descripcion ?? "";
      const maximosCm = renglones.map((r) => {
        if (!delErp.origen) return pos.maxCm ?? null;
        const m = delErp.medidaEnTalla(enfocada, r.talla);
        return m?.ancho ?? m?.diametro ?? ANCHO_POR_OMISION_CM;
      });
      const prop = proponerMedidaDeTexto({
        texto: el.texto,
        maximosCm,
        textosPermitidos: textosDeLaPosicion(desc),
        donde:
          limiteDelTexto?.motivo?.match(/en (.+?) caben/)?.[1] ?? nombreEnMostrador(pos.nombre),
      });
      if (!prop) return;
      const pidio = `${prop.pedidoCm} cm de ancho`;
      if (prop.tipo === "letra")
        setEleccion(partida.id, renglon.sku, enfocada, { texto: prop.texto });
      /* El renglón cuya letra se bajó: la mini ventana se abre junto a SU
       * medida (pulido 24-nov), no al pie de la pantalla. */
      const antes = el.texto;
      const k =
        prop.tipo === "letra"
          ? (prop.texto.porRenglon ?? []).findIndex(
              (r, i) => (r?.tipoLetra ?? null) !== (antes.porRenglon?.[i]?.tipoLetra ?? null),
            )
          : -1;
      setAvisoTexto({ ...prop, clave: enfocada, pidio, renglonN: k >= 0 ? k + 1 : 1 });
    }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firmaLimiteTexto]);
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
  /* UN SOLO BOTÓN DE AVANZAR (Diego, 2026-10-07). Con el resultado del logo o
   * Hilos a la vista, ellos traen su botón; el «Siguiente» de la barra se
   * esconde para que no haya dos que digan lo mismo. */
  const [logoConBotonPropio, setLogoConBotonPropio] = useState(false);
  /* v46 · LA TARJETA DEL LOGOTIPO A LA VISTA (Diego, 2026-12-01 noche): la
   * pantalla se llama «Así quedó tu logotipo» y la tira de posiciones no ocupa
   * espacio; «Arreglo del logotipo» es sólo después de [Corregir]. */
  const [tarjetaDelLogo, setTarjetaDelLogo] = useState(false);
  /* UNA SOLA BARRA ABAJO (DEFINIDO 2026-12-01 noche): la ranura del botón
   * principal vive en la barra de «Atrás» (Paso3Bordado, hermana posterior);
   * se busca tras cada render porque la barra se monta y desmonta sola. Sin
   * ranura (estudio de hilos), el botón se queda en su lugar. */
  const enLaBarra = useRanuraPrincipal();
  /* «LISTO, SEGUIR» A LA VISTA (v44 R3): al terminar de procesar, el botón del
   * resultado quedaba bajo el pie en el iPad horizontal. Se trae a la vista
   * sólo si está fuera; con movimiento reducido, sin animar. */
  useEffect(() => {
    if (!logoConBotonPropio) return;
    let vueltas = 0;
    const t = window.setInterval(() => {
      const b = document.querySelector<HTMLElement>('[data-testid="resultado-seguir"]');
      if (!b) {
        if (++vueltas > 20) window.clearInterval(t);
        return;
      }
      window.clearInterval(t);
      const r = b.getBoundingClientRect();
      if (r.top >= 0 && r.bottom <= window.innerHeight) return;
      const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      b.scrollIntoView({ block: "center", behavior: quieto ? "auto" : "smooth" });
    }, 200);
    return () => window.clearInterval(t);
  }, [logoConBotonPropio]);
  /* EN QUÉ VA EL LOGOTIPO, subido desde `Logo`. Con la posición a la que
   * pertenece, porque la misma prenda lleva varias y el renglón de una no dice
   * nada de la otra. */
  const [enQueVa, setEnQueVa] = useState<{ pos: string; texto: string } | null>(null);
  /* QUÉ ARTES YA SE SALUDARON. Vive aquí y no en `Logo` porque `Logo` se monta
   * y se desmonta con la pregunta 3: en una ref suya, la memoria nacía vacía
   * cada vez que se volvía al paso y el mismo logotipo se recibía otra vez.
   * Y DURA LA SESIÓN, NO EL ESTUDIO (Diego, 2026-10-18): el estudio también se
   * desmonta al ir al cierre, y al regresar con «atrás» volvía a escanear el
   * arte ya recibido. Una recarga la vacía (el borrador se reprocesa, como
   * siempre); las subidas nuevas se procesan siempre (`trabajarLaFoto`). */
  const saludados = useRef<Set<string>>(SALUDADOS_DE_LA_SESION);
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
  /* «¿Dónde va?» (2) ya no es un paso que se abre y se cierra: está siempre a
   * la vista. Lo que avanza es lo de la posición enfocada: qué va (3) y su
   * tamaño (4). Los números se conservan porque los usan las pruebas y el
   * estilo (`data-paso-abierto`). */
  /* SUB-PASOS (2026-10-05): contestar el logotipo ya no salta solo al tamaño.
   * El logotipo se queda en pantalla —con su ajuste automático a la vista—
   * hasta que quien atiende toca «Siguiente». Se recuerda por posición. */
  /* Desde la alarma «bordado sin generar» se entra ya en el tamaño, donde
   * está GENERAR (`abrirEnGenerar`, resolver-alarma.ts). */
  const [alTamano, setAlTamano] = useState<Record<string, boolean>>(() =>
    /* «Cambiar tamaño» desde el carrito abre igual: en el tamaño de ESE logotipo. */
    (el && tomarAbrirEnGenerar(partida.id)) || intencion?.que === "tamano"
      ? { [enfocada]: true }
      : {},
  );
  const primerPendiente = !el ? 2 : !contestado3 || !alTamano[enfocada] ? 3 : 4;
  /** El texto que se escribe en el panel del estudio (v46, 1-dic): con él enfocado el
   *  paso es el estudio (4) aunque el texto aún esté vacío. */
  /* «Ir a arreglarlo» de un texto (2026-12-15): la alarma abre el editor de ESE
   * texto, no «Tamaño y ajustes» con el texto por abrir. */
  const [textoEnEstudio, setTextoEnEstudio] = useState<string | null>(() =>
    claveDeLaAlarma && renglon?.elecciones[claveDeLaAlarma]?.modo === "texto"
      ? claveDeLaAlarma
      : null,
  );
  /** «¿Dónde va el texto?» (Diego, 2026-12-09): el texto nuevo de «Subir LOGOTIPO o
   *  TEXTO» no se coloca solo; tras la clave se pregunta el lugar y, si ahí hay
   *  logotipo, arriba o abajo. Sólo entonces se escribe. `texto/DondeVaElTexto`. */
  const [ubicandoTexto, setUbicandoTexto] = useState<UbicandoTexto | null>(null);
  /** El lado («arriba»/«abajo») cuyo botón se señala: la previa resalta su caja. */
  const [ladoSenalado, setLadoSenalado] = useState<"arriba" | "abajo" | null>(null);
  /** De dónde sale la marca real del texto que se acaba de cambiar de lugar. */
  const viajeDelTexto = useRef<{ clave: string; cx: number; cy: number; hasta: number } | null>(
    null,
  );
  /* DOS SECCIONES, NO UNA (pedido de Diego, 2026-10-04): primero «¿Dónde va
   * el bordado?» —las partes y su posición exacta— y, al tocar «Listo», «¿Qué
   * va?» en su propia pantalla. Juntas en una sola columna obligaban a bajar
   * para llegar a la segunda pregunta y se leían como un solo paso. Se entra
   * directo a «¿Qué va?» solo si la prenda ya trae algo bordado (se volvió a
   * editar desde el carrito o el cierre). */
  /* LOGOTIPO PRIMERO (Diego, 2026-10-15): el estudio siempre abre en «¿Qué
   * va?» (4.1 Logotipo). «Dónde va» (4.2) llega después, con los logotipos ya
   * elegidos flotando junto a la prenda. */
  /* UNA PRENDA SIN LOGOTIPO EN UN PEDIDO QUE YA TIENE BANCO (Diego,
   * 2026-10-23) abre directo en «Dónde va»: los logotipos ya están subidos y
   * sólo falta decidir a qué puntos de ESTA prenda van. */
  const [seccion, setSeccion] = useState<"donde" | "que">(() => {
    const b = bancoDelPedido(partidasDelPedido);
    /* Tamaño o hilos pedidos desde el carrito: ambos viven en esta sección. */
    if (intencion) return "que";
    /* La sección en que se recargó la página. */
    if (delLugar.seccion === "que") return "que";
    if (delLugar.seccion === "donde" && b.length > 0) return "donde";
    /* «Personalizar esta prenda» → LOGOTIPO (Diego, 2026-11-13): siempre 4.1. */
    if (tomarAbrirEnLogotipo(partida.id)) return "que";
    /* Llegó desde la tira de prendas del estudio (`abrirEnDonde`). */
    if (tomarAbrirEnDonde(partida.id) && b.length > 0) return "donde";
    return b.length > 0 && !b.some((x) => x.partidas.includes(partida.id)) ? "donde" : "que";
  });
  useEffect(() => {
    anotarLugarDelCamino({ posicion: enfocada, seccion });
  }, [enfocada, seccion]);
  /* LA POSICIÓN DE TRABAJO DEL 4.1. `Logo` guarda el arte en una posición;
   * mientras nadie haya dicho dónde va, se usa la primera del ERP como
   * cajón y se marca aquí: en 4.2 el logotipo se ve «sin posición» hasta que
   * quien atiende toca una. No se da por elegida.
   * LA MARCA VIVE EN EL PEDIDO (`Eleccion.sinPosicion`, 2026-10-15), no en el
   * estado de este componente: salir del estudio y volver (o retomar el
   * borrador) la conserva, y el cierre la bloquea (`logo-sin-posicion.ts`). */
  const provisional = renglon ? claveSinPosicion(renglon.elecciones) : null;
  /* VARIOS LOGOTIPOS ESPERANDO POSICIÓN (Diego, 2026-10-19): «Agregar otro
   * logotipo» ya no pregunta la posición; el nuevo también nace «sin posición»
   * en su propio cajón. `provisional` sigue siendo el primero (el que bloquea
   * «Siguiente: tamaño»); `estacionadas` son todos, y ninguno se pinta en la
   * prenda ni ocupa una parte. */
  const estacionadas = new Set(
    renglon
      ? Object.keys(renglon.elecciones).filter((k) => renglon.elecciones[k]?.sinPosicion)
      : [],
  );
  /** Quitar la marca: el logotipo ya tiene posición elegida. */
  const soltarProvisional = (clave: string | null = provisional): boolean => {
    if (!renglon || !clave) return false;
    /* v46 · A1: si la parte del cajón ya lleva OTRO logotipo, soltarlo aquí lo
     * encimaría (la hoja cobra los dos y la previa dibuja uno). Se queda «sin
     * posición» y se pide una parte libre. */
    const fila = filaDeClave(clave);
    const claves = fila ? [...deLaFila(fila).claves, ...clavesDe(fila)] : [];
    if (parteConOtroLogotipo(claves, clave, renglon.elecciones)) {
      const e = renglon.elecciones[clave];
      notificar({
        tipo: "restriccion",
        texto: `${fila?.nombre ?? "Esa parte"} ya lleva otro logotipo: toca una parte libre para ${e ? nombreDelEstacionado(e) : "este logotipo"}.`,
      });
      return false;
    }
    setEleccion(partida.id, renglon.sku, clave, { sinPosicion: undefined });
    return true;
  };
  /** El logotipo tocado en 4.2 (su huella), para asignarlo a una posición. */
  const [logoSel, setLogoSel] = useState<string | null>(null);
  /* v44 · P5 · LAS 3 MÁS USADAS + «MÁS»: qué logotipo va con el dedo desde la
   * tira, cuál se tomó con un toque (alternativa sin arrastre) y la hoja de
   * «Más» abierta (para un logotipo de la tira o para mover uno ya puesto). */
  const [arrastrandoTira, setArrastrandoTira] = useState<string | null>(null);
  const [zonasPara, setZonasPara] = useState<string | null>(null);
  const [hojaMas, setHojaMas] = useState<{
    huella?: string | undefined;
    desde?: string | undefined;
  } | null>(null);
  /** El orden en que llegaron los logotipos (sus huellas). Ver `logotipos`. */
  const ordenDeLlegada = useRef<string[]>([]);
  /* Las posiciones de cada huella en la vuelta anterior (ver abajo, «LA TIRA NO
   * SE REACOMODA»): sirven para reconocer al mismo logotipo cuando su imagen
   * mejora y la huella cambia. */
  const clavesDeLaHuella = useRef(new Map<string, string[]>());
  /** Huella vieja → nueva del mismo logotipo, para que el «tomado» la siga. */
  const huellaQueMejoro = useRef(new Map<string, string>());
  /* El logotipo tomado sigue tomado cuando su imagen mejora (2026-12-28, v58):
   * el «tomado» se guarda por huella y la huella cambia con la imagen. */
  useEffect(() => {
    const mapa = huellaQueMejoro.current;
    if (!mapa.size) return;
    let n = logoSel;
    while (n && mapa.has(n)) n = mapa.get(n)!;
    mapa.clear();
    if (n !== logoSel) setLogoSel(n);
  });
  /** El cajón que abrió «Agregar otro logotipo» y la posición de donde se vino. */
  const antesDeOtro = useRef<{ clave: string; enfocada: string } | null>(null);
  /* Lo que se pinta en la prenda: sin el cajón provisional del 4.1 (ver
   * `clavesElegidas`). Un logotipo «sin posición» no está en ningún lugar. */
  const enLaPrenda = enEstaVista.filter((p) => !estacionadas.has(p.clave));
  const renglonEnLaPrenda =
    renglon && estacionadas.size > 0
      ? {
          ...renglon,
          elecciones: Object.fromEntries(
            Object.entries(renglon.elecciones).filter(([c]) => !estacionadas.has(c)),
          ),
        }
      : renglon;
  useEffect(() => {
    if (!renglon || marcadas.length > 0) return;
    setEleccion(partida.id, renglon.sku, enfocada, {
      ...eleccionInicialDe(partida),
      sinPosicion: true,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renglon?.sku, marcadas.length]);
  useEffect(() => {
    /* Cada sección empieza arriba: quien toca «Listo» no tiene que buscar la
     * pregunta nueva. El que hace scroll es el momento del armazón. */
    document.querySelector(".armazon__momento")?.scrollTo({ top: 0 });
  }, [seccion]);
  const paso = reteniendo
    ? 3
    : (aMano ?? (textoEnEstudio === enfocada && el?.modo === "texto" ? 4 : primerPendiente));
  /* Del logotipo al tamaño. Suelta el resultado del logo (regla ffc6395): lo
   * usan el «Siguiente» de la barra y el «Siguiente» de Hilos, que es el mismo
   * botón en el momento en que está a la vista. */
  /* 2026-10-15: el «Siguiente» del logotipo ya no va al tamaño sino a «Dónde
   * va» (4.2); el tamaño (4.3) se abre desde ahí. Se conserva el nombre. */
  const irAlTamano = () => {
    setRegresoALaTarjeta(0);
    setAjustesCerrados(false);
    setReteniendo(false);
    setLogoConBotonPropio(false);
    setAlTamano((m) => ({ ...m, [enfocada]: true }));
    setAMano(null);
    setSeccion("donde");
  };
  /* LA POSICIÓN MARCADA SIN LOGOTIPO PREGUNTA (Diego, 2026-10-24): si el 4.1
   * se abre para una posición encendida y vacía y la prenda ya lleva un
   * logotipo, una mini ventana ofrece ponérselo. Sí → se asigna y se sigue al
   * estudio; No → la posición se ignora (se quita, no tenía nada) y se sigue.
   * Una vez por posición. Con «Agregar otro logotipo» (`sinPosicion`) o sin
   * logotipo en la prenda no pregunta. `PosicionSinLogotipo.tsx`. */
  const [preguntadas, setPreguntadas] = useState<ReadonlySet<string>>(() => new Set());
  const llaveVacia = renglon ? `${renglon.sku}:${enfocada}` : "";
  const fuenteVacia =
    renglon &&
    paso === 3 &&
    el &&
    el.modo === "imagen" &&
    !el.sinPosicion &&
    !(conContenido(el) as boolean)
      ? logotipoParaAsignar(partida, renglon.sku)
      : null;
  const preguntaVacia = Boolean(fuenteVacia) && !preguntadas.has(llaveVacia);
  const contestarVacia = (asignar: boolean) => {
    if (!renglon) return;
    setPreguntadas((s) => new Set(s).add(llaveVacia));
    if (asignar && fuenteVacia)
      setEleccion(partida.id, renglon.sku, enfocada, {
        ...fuenteVacia,
        tamano: el?.tamano ?? fuenteVacia.tamano,
        sinPosicion: undefined,
      });
    else quitarPosicion(partida.id, renglon.sku, enfocada, true);
    /* C44 (2026-12-21): contestar ya no salta a «Dónde va» (sustituye el
     * «se sigue al estudio» del 24-oct); se queda en la misma sección. */
  };
  const subpaso: SubpasoDelEstudio =
    seccion === "donde" ? "donde" : paso === 3 ? "logotipo" : "tamano";
  /* TODO DENTRO DEL ESTUDIO (Diego, 2026-10-20: «quiero que TODO se pueda
   * hacer SIN salir de esta pantalla»). `ventanaLogo`: la posición cuyo archivo
   * se reemplaza; el mismo 4.1 (QR, índice de UNITAM o subir) se abre en una
   * ventana encima del estudio y, al terminar, regresa a los ajustes de esa
   * posición. `ventanaMover`: elegir a qué posición libre se muda un bordado.
   * `menuCtx`: el mini menú del clic derecho sobre un bordado de la prenda. */
  const [ventanaLogo, setVentanaLogo] = useState<string | null>(null);
  const [ventanaMover, setVentanaMover] = useState<string | null>(null);
  /** «Subir nuevo bordado» (2026-10-21): el cajón nuevo y de dónde se vino. */
  const [nuevoBordado, setNuevoBordado] = useState<{
    clave: string;
    enfocada: string;
    seccion: "donde" | "que";
    aMano: number | null;
  } | null>(null);
  const [menuCtx, setMenuCtx] = useState<{ clave: string; x: number; y: number } | null>(null);
  /** El menú del clic derecho sobre un PUNTO VERDE libre (Diego, 2026-10-26):
   *  las subposiciones de esa región, como en el punto de venta. */
  const [menuPunto, setMenuPunto] = useState<{
    parte: string;
    nombre: string;
    x: number;
    y: number;
    /** El bordado YA PUESTO sobre el que se hizo clic derecho (Diego, 2026-11-24:
     *  «si selecciono pecho derecho 5cm arriba, el punto verde se mueva a ese
     *  lugar»): elegir un renglón MUEVE ese bordado; sin él, se coloca. */
    desde?: string | undefined;
    /** Abierto AL SOLTAR (Diego, 2026-11-25 noche): sólo la pregunta «¿en cuál
     *  posición exacta?», sin las acciones del bordado. */
    soltado?: "logo" | "texto" | undefined;
  } | null>(null);
  /* ESCAPE CIERRA EL MENÚ DEL PUNTO AUNQUE EL FOCO SE HAYA IDO (2026-12-15): al
   * tocar «Ver todas» el botón enfocado se desmonta, el foco sale del menú y su
   * `onKeyDown` ya no oía la tecla. */
  const menuPuntoAbierto = menuPunto !== null;
  useEffect(() => {
    if (!menuPuntoAbierto) return;
    const tecla = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setMenuPunto(null);
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [menuPuntoAbierto]);
  /** LA LUPA SE APAGA DESDE EL CLIC DERECHO (Diego, 2026-11-24 noche). `menuLupa`
   *  es el menú del clic derecho sobre la prenda (fuera de puntos y bordados). */
  const [lupaEncendida, alternarLupa] = useLupaEncendida();
  const [menuLupa, setMenuLupa] = useState<{ x: number; y: number } | null>(null);
  /* LOS MENÚS NO SE SALEN DE LA PANTALLA (pantalla táctil, 2026-12-16): se
   * anclan a la marca o al punto y, ya pintados, se recorren con su tamaño
   * REAL (antes se suponían 392 × 420 px). */
  const hayMenuFlotante = menuPunto !== null || menuCtx !== null || menuLupa !== null;
  useLayoutEffect(() => {
    if (!hayMenuFlotante) return;
    for (const m of document.querySelectorAll<HTMLElement>(".estudio-ctx")) {
      const r = m.getBoundingClientRect();
      /* `offset*`: el tamaño sin la escala de la animación de entrada. */
      const x = Math.max(8, Math.min(r.left, window.innerWidth - m.offsetWidth - 8));
      const y = Math.max(8, Math.min(r.top, window.innerHeight - m.offsetHeight - 8));
      if (Math.abs(x - r.left) > 0.5) m.style.left = `${x}px`;
      if (Math.abs(y - r.top) > 0.5) m.style.top = `${y}px`;
    }
  });
  /** «Ver todas (N)» del menú del punto (Diego, 2026-11-24: las 6 más usadas). */
  const [menuTodas, setMenuTodas] = useState(false);
  /** Alarma de posición poco usada (Diego, 9-dic-2026): freno extra, aparte de
   *  los 6 taps. `AlarmaDePosicion.tsx` + `lib/bordado/posicion-poco-usada.ts`. */
  const {
    conAlarma,
    darPorBuena,
    alarma: alarmaDePosicion,
  } = useAlarmaDePosicion(`${partida.id}:${sku}`, sku);
  /** El nombre de la posición para la alarma: la descripción del ERP. */
  const nombreParaAlarma = (clave: string, respaldo = "") =>
    posicionDeClave(clave, sku)?.descripcion?.trim() || respaldo;
  /** Mantener presionado con el dedo = clic derecho, en cualquier pantalla
   *  táctil (`useMantenerPresionado`: 450 ms, 12 px, anillo que se llena). Un
   *  solo gesto para la prenda, los puntos verdes y los bordados puestos; el
   *  `contextmenu` que el navegador mande por esa misma presión es eco. */
  const presion = useMantenerPresionado();
  /** La posición cuya vista de acercamiento se cerró con «Ver prenda completa». */
  const [verCompleta, setVerCompleta] = useState<string | null>(null);
  /* ACERCAMIENTO AL SOLTAR (Diego, 2026-10-24): «cuando el cliente arrastre un
   * logo, que haga una animación de acercamiento hacia el logo para verlo en
   * esa posición, y que la misma animación le quite el enfoque». Al soltar en
   * un punto la lente se acerca a la posición recién puesta y, pasado
   * `PULSO_DE_LENTE_MS`, regresa sola a la prenda entera. Es la misma lente de
   * cuello y mangas (`.prenda-lente`, sólo `transform`); con movimiento
   * reducido no hay transición. */
  const [pulsoDeLente, setPulsoDeLente] = useState(0);
  /* MANGA Y PUÑO TAMBIÉN REGRESAN (Diego, 2026-10-30: «si arrastro algo a puño
   * derecho, se queda marcado… me está trabando la previsualización»). Soltar
   * en una zona chica dejaba la cámara fija en ella y en la vista lateral hasta
   * tocar «Ver prenda completa». Ahora el pulso es igual en todas: se acerca,
   * y al terminar regresa a la prenda entera y a la vista en que se soltó.
   * «Acercar a …» sigue a la mano para volver a verla de cerca. */
  const pulsoRef = useRef({ enfocada: "", zonaChica: false, vista: "", vistaQuieta: "" });
  const [camara, setCamara] = useState<Camara>(CAMARA_QUIETA);
  /* ESTUDIO LIMPIO (v44 · P6): acercar/alejar y «Ver de cerca» se pliegan en
   * un solo botón «Zoom»; la rueda y el pellizco siguen acercando. */
  const [camaraAbierta, setCamaraAbierta] = useState(false);
  /* Cambiar de vista (frente, lados, espalda) regresa la cámara a la prenda
   * completa con su transición: la vista nueva entra entera. */
  useEffect(() => setCamara(CAMARA_QUIETA), [vistaMostrada]);
  /** Mientras hay dedos moviendo la cámara no hay transición (la sigue al instante). */
  const [gestoVivo, setGestoVivo] = useState(false);
  /** El % reaparece un momento cada vez que cambia el acercamiento. */
  const [nivelVisible, setNivelVisible] = useState(false);
  useEffect(() => {
    if (camara.s === 1 && !nivelVisible) return;
    setNivelVisible(true);
    const t = window.setTimeout(() => setNivelVisible(false), 1400);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camara.s]);
  useEffect(() => setCamara(CAMARA_QUIETA), [sku]);
  /** Los dedos (o el ratón) que mueven la cámara, y cómo estaba al empezar. */
  const dedosCamara = useRef(new Map<number, { x: number; y: number }>());
  const gestoCamara = useRef<{
    x: number;
    y: number;
    d: number;
    c: Camara;
    w: number;
    h: number;
  } | null>(null);
  /* LA RUEDA SOBRE EL LOGOTIPO (Diego, 2026-11-06): en 4.3, con el puntero
   * sobre el logotipo enfocado (`data-rueda-medida`), la rueda lo agranda o
   * achica en pasos finos SIEMPRE dentro del aro de esa posición, talla y
   * modelo (`MenuDeTamano` deja la función en `ruedaMedidaRef`). Fuera del
   * logotipo, la rueda sigue acercando la cámara. `aroFila`: el contorno del
   * aro que se dibuja sobre el logotipo; `aroActivo`: resaltado al ajustar. */
  const ruedaMedidaRef = useRef<((pasos: number) => void) | null>(null);
  const [aroFila, setAroFila] = useState<AroDeLaFila | null>(null);
  const [aroActivo, setAroActivo] = useState(0);
  useEffect(() => {
    if (!aroActivo) return;
    const t = window.setTimeout(() => setAroActivo(0), 1200);
    return () => window.clearTimeout(t);
  }, [aroActivo]);
  /* RUEDA: BAJA LA PÁGINA; CTRL+RUEDA ACERCA (DEFINIDO 2026-12-01, sustituye
   * 2026-11-23 «zoom por rueda»): una colaboradora nueva quedó atrapada al
   * 205 % queriendo bajar. La rueda sola sigue de largo y desplaza la página;
   * con Ctrl (o el pellizco del touchpad, que el navegador manda con Ctrl)
   * acerca hacia el cursor. `passive: false` para frenar el zoom del navegador.
   * La rueda sobre el logotipo enfocado (2026-11-06) sigue midiendo. */
  const quitarRueda = useRef<(() => void) | null>(null);
  const refCamara = useCallback((el: HTMLDivElement | null) => {
    quitarRueda.current?.();
    quitarRueda.current = null;
    if (!el) return;
    const rueda = (ev: WheelEvent) => {
      const sobreLogo = (ev.target as Element | null)?.closest?.('[data-rueda-medida="si"]');
      if (sobreLogo && ruedaMedidaRef.current) {
        ev.preventDefault();
        if (ev.deltaY !== 0) ruedaMedidaRef.current(ev.deltaY < 0 ? 1 : -1);
        setAroActivo(Date.now());
        return;
      }
      if (!ev.ctrlKey && !ev.metaKey) return;
      ev.preventDefault();
      /* Centrada en el cursor (Diego, 2026-11-23: «con el puro zoom está bien»). */
      const f = Math.exp(-ev.deltaY * 0.0015);
      const { px, py } = puntoEnLaCaja(el.parentElement ?? el, ev.clientX, ev.clientY);
      setCamara((c) => haciaPunto(c, c.s * f, px, py));
    };
    el.addEventListener("wheel", rueda, { passive: false });
    quitarRueda.current = () => el.removeEventListener("wheel", rueda);
  }, []);
  useEffect(() => {
    if (!pulsoDeLente) return;
    const t = window.setTimeout(() => {
      setPulsoDeLente(0);
      const r = pulsoRef.current;
      if (!r.zonaChica) return;
      setVerCompleta(r.enfocada);
      if (r.vistaQuieta && r.vistaQuieta !== r.vista) setVistaAMano(r.vistaQuieta);
    }, PULSO_DE_LENTE_MS);
    return () => window.clearTimeout(t);
  }, [pulsoDeLente]);
  /* EL TEXTO SE LEE DE CERCA (Diego, 2026-11-23). El texto se dibuja a su
   * escala física real (una letra de 7 mm es chica en la prenda completa y
   * NO se agranda: la previa es lo que se firma). Al capturar, colocar o
   * enfocar un texto, la lente se acerca sola a su pecho (`LENTE_TEXTO`) con el
   * mismo pulso que la manga, y regresa sola a la prenda completa al dejar de
   * escribir. */
  const textoQueSeCaptura =
    el?.modo === "texto" ? `${subpaso}|${enfocada}|${el.texto.clave ?? ""}|${el.texto.texto}` : "";
  /* EL GRUPO DE LA ZONA (previa 2026-11-23, D4): seleccionar o colocar un texto
   * encuadra su pecho completo (logotipo + texto, los dos en cuadro) y la lente
   * NO regresa sola mientras siga seleccionado; «Ver prenda completa» la cierra. */
  const [lenteGrupo, setLenteGrupo] = useState<string | null>(null);
  /** El texto que se está arrastrando respecto a su logotipo: lado y cm en vivo. */
  const [arrastreTexto, setArrastreTexto] = useState<{
    clave: string;
    lado: "arriba" | "abajo";
    sep: number;
  } | null>(null);
  const textoRecienArrastrado = useRef(0);
  /* `y` y `raf`: el último puntero y el cuadro pendiente. El arrastre se aplica
   * una vez por cuadro (requestAnimationFrame), no en cada pointermove. */
  const arrastreTextoRef = useRef<{
    lado0: string | null;
    id: number;
    y0: number;
    cy0: number;
    movio: boolean;
    y: number;
    raf: number;
    x0: number;
    x: number;
  } | null>(null);
  const aplicarArrastreRef = useRef<
    (clave: string, g: { y0: number; cy0: number; movio: boolean; y: number }) => void
  >(() => {});
  /** Al soltar un texto arrastrado al OTRO lado del logotipo: su clave ERP
   *  sigue al lado (`claveDelLado`, ola 24-nov vuelta 2). */
  const finArrastreTextoRef = useRef<(clave: string, lado0: string | null) => void>(() => {});
  /** El bordado bajo el puntero o recién tocado: su etiqueta mínima (posición · cm). */
  const [etiquetaHover, setEtiquetaHover] = useState<string | null>(null);
  useEffect(() => {
    if (!etiquetaHover) return;
    const t = window.setTimeout(() => setEtiquetaHover(null), 2200);
    return () => window.clearTimeout(t);
  }, [etiquetaHover]);
  useEffect(() => {
    if (!textoQueSeCaptura) return;
    setVerCompleta(null);
    setLenteGrupo(enfocada);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textoQueSeCaptura]);
  useEffect(() => {
    if (lenteGrupo && lenteGrupo !== enfocada) setLenteGrupo(null);
  }, [enfocada, lenteGrupo]);
  /* «TAMAÑO Y AJUSTES» ENSEÑA LA POSICIÓN QUE SE AJUSTA (barrido v44,
   * 2026-11-16). Elegir la espalda desde «Más posiciones» con la prenda de
   * frente gira a la espalda y, pasado el pulso, regresa al frente (regla del
   * 2026-10-30, sigue igual en 4.2). Al entrar a 4.3 con esa posición enfocada
   * la prenda se quedaba de frente: el logotipo que se medía no se veía y el
   * aro de la posición (2026-11-06) no se dibujaba. Al entrar a 4.3 la vista
   * vuelve a la de la posición enfocada; si el pulso seguía corriendo, se cierra
   * aquí (prenda completa) sin regresar a la vista de antes. */
  useEffect(() => {
    if (subpaso !== "tamano") return;
    setVistaAMano(null);
    if (!pulsoDeLente) return;
    /* EL PULSO QUE ACABA DE NACER SE QUEDA (24-nov noche): colocar abre «Tamaño
     * y ajustes» por omisión, así que 4.3 llega en el MISMO toque que pone el
     * logotipo; cerrar aquí el pulso dejaba el acercamiento al cuello o al puño
     * en un parpadeo de ~120 ms en vez de los 1.6 s (DEFINIDO 2026-10-30). Se
     * deja correr y regresa como en 4.2 (prenda completa, vista en que se soltó). */
    if (Date.now() - pulsoDeLente < 400) return;
    if (pulsoRef.current.zonaChica) setVerCompleta(pulsoRef.current.enfocada);
    setPulsoDeLente(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sólo al entrar a 4.3
  }, [subpaso]);
  /* 5b · LAS POSICIONES LIBRES DE ESTA VISTA, como puntos discretos sobre la
   * prenda en «Tamaño en la prenda» (Diego, 2026-10-14). Sólo las del ERP de
   * esta prenda (`mapa`); tocar una lleva a «Dónde va» para encenderla. */
  /* En 4.2 también (Diego, 2026-10-19): son los destinos de tocar o arrastrar
   * el logotipo tomado. */
  const libresEnEstaVista =
    subpaso === "tamano" || subpaso === "donde"
      ? mapa
          /* LOS OCUPADOS NO SE ESCONDEN (Diego, 2026-10-23: «cuando ya subí un
           * logotipo a espalda se desactivan los puntos verdes»). Antes se
           * quitaban las filas ya marcadas, y con «Espalda» puesta se iban
           * los 3 puntos de atrás. Ahora todo punto principal de la vista se
           * pinta; el ocupado cambia de aspecto (`puestaEnParte`) y su
           * logotipo se puede arrastrar a otro punto. */
          /* TODOS LOS PUNTOS PRINCIPALES (Diego, 2026-10-23: «no me estás
           * activando todos los puntos verdes»). Dos causas: (1) el punto se
           * pintaba en la coordenada genérica de la fila (la de la polo) y el
           * logotipo caía en la del MODELO (`dibujarEnSuFamilia`), así que el
           * cuello «se acomodaba mal»: ahora el punto es donde cae; (2) mangas
           * y puños viven en la vista lateral y de frente no salían: si la
           * foto de frente de ESTE modelo los midió
           * (`calibracion-por-modelo.generado.ts`), de frente también. La
           * parte que el modelo no tiene (puño en manga corta) no se pinta. */
          .flatMap((p) => {
            const d = dibujarEnSuFamilia(p, sku);
            if (d.sinLugarEnElModelo) return [];
            if (vistaDe(d) === vistaMostrada) return [d];
            const zona = vistaMostrada === "Frente" ? zonaDeLaPosicion(p) : null;
            const m = zona ? medidasDeLaVista(sku, "Frente")?.[zona] : null;
            return m
              ? [{ ...d, vista: "Frente" as const, xPct: m.x, yPct: m.y, giroGrados: m.giro ?? 0 }]
              : [];
          })
          /* PUNTOS VERDES POR DEFECTO (Diego, 2026-10-23): de frente, todos;
           * de espalda, sólo las 3 principales (en el orden de importancia
           * de `FILAS_PRINCIPALES`). */
          .sort((a, b) => lugarDeLaFila(a.nombre) - lugarDeLaFila(b.nombre))
          .slice(0, /espalda/i.test(vistaMostrada) ? 3 : undefined)
      : [];
  /* ESPALDA, 3 PUNTOS (Diego, 2026-10-23): atrás no basta la fila «Espalda»
   * (un solo punto). Se toman las regiones de atrás del ERP de ESTA prenda
   * (pvuRegionPrenda, `useEspaldaDeLaPrenda`) con su posición más usada en
   * esta prenda; si son menos de 3, se completan con las subposiciones de
   * espalda más usadas. La coordenada sale del encuadre que ya existe
   * (`posicionDeClave` + `dibujarEnSuFamilia`); la que no tiene punto propio
   * (cae encima de otra) se declara pendiente, no se inventa. */
  const filaEspalda = mapa.find((p) => p.nombre === "Espalda");
  const puntosDeEspalda = (() => {
    if (!filaEspalda || !espalda || espalda.regiones.length === 0) return null;
    if (!libresEnEstaVista.some((p) => p.nombre === "Espalda")) return null;
    /* v44 (C35): cada punto es UNA región de atrás y lleva SU principal
     * (`posicionPrincipal`). Ya no se rellena hasta 3 con subposiciones sueltas:
     * soltar en un punto así dejaba el logotipo en una subposición sin pedirla.
     * Las subposiciones siguen en «+ posiciones» y en el menú del punto. */
    const marcas = marcasPrincipalesCargadas(sku);
    const elegidas: { clave: string; nombre: string }[] = [];
    for (const r of espalda.regiones) {
      const x = posicionPrincipal(
        r.posiciones.map((y) => candidataDe(y, sku, marcas, popularidad.usos)),
      );
      if (x.clave && elegidas.length < 3) elegidas.push({ clave: x.clave, nombre: r.nombre });
    }
    /* Si dos puntos caen en el mismo lugar, se queda el de la centrada (Diego,
     * 2026-11-14: en la camisa el de «Bajo de la Bata» quedaba escondido). */
    const centrada = (c: string) => esEspaldaCentrado(posicionDeClave(c, sku)?.descripcion);
    elegidas.sort((a, b) => Number(centrada(b.clave)) - Number(centrada(a.clave)));
    const vistos = new Set<string>();
    /* `encimadas`: las claves de los puntos que caen en el MISMO lugar que éste
     * (Diego, 2026-11-14): al asignar, se apaga este punto y los encimados con
     * él; los demás puntos vacíos de atrás siguen (un punto libre agrega). */
    const puntos: {
      clave: string;
      nombre: string;
      xPct: number;
      yPct: number;
      encimadas: string[];
    }[] = [];
    const pendientes: { clave: string; nombre: string }[] = [];
    const porLlave = new Map<string, (typeof puntos)[number]>();
    for (const e of elegidas) {
      const pos = posicionDeClave(e.clave, sku);
      const dib = pos ? dibujarEnSuFamilia(pos, sku) : null;
      const enc = dib ? encuadreEnVista(dib, vistaMostrada) : null;
      const llave = enc ? `${Math.round(enc.xPct)}:${Math.round(enc.yPct)}` : "";
      if (!enc || vistos.has(llave)) {
        pendientes.push(e);
        porLlave.get(llave)?.encimadas.push(e.clave);
      } else {
        vistos.add(llave);
        const punto = { ...e, xPct: enc.xPct, yPct: enc.yPct, encimadas: [] as string[] };
        porLlave.set(llave, punto);
        puntos.push(punto);
      }
    }
    return { puntos, pendientes };
  })();
  /* PUÑOS COMO PUNTOS PRINCIPALES (Diego, 2026-10-23). El puño no es fila:
   * vive en el «+posiciones» de su Manga (`FAMILIA_DE`, grupo «Puño …»). En
   * manga larga con puño medido en la foto, cada lado lleva su punto verde con
   * la subposición de puño MÁS USADA de esta prenda; el punto cae donde cae el
   * bordado (`dibujarEnSuFamilia`), o en el frente medido si se mira de
   * frente. En manga corta el modelo no tiene puño (`sinLugarEnElModelo`) y
   * no se pinta. */
  const puntosDePuno =
    subpaso === "tamano" || subpaso === "donde"
      ? mapa.flatMap((fila) => {
          if (!/^Manga (derecha|izquierda)$/.test(fila.nombre)) return [];
          const grupo = fila.grupos?.find((g) => /^Pu.o/i.test(g.nombre));
          if (!grupo) return [];
          /* v44 (C35): la PRINCIPAL del puño, la misma regla que todo punto. */
          const marcas = marcasPrincipalesCargadas(sku);
          const clave = posicionPrincipal(
            grupo.especificas.map((y) => candidataDe(y, sku, marcas, popularidad.usos)),
          ).clave;
          const x = clave ? { clave } : null;
          /* Con el puño ya puesto el punto SE QUEDA, ocupado (Diego, 2026-10-23:
           * «que no se escondan»); el estado lo pinta `puestaEnParte`. */
          if (!x) return [];
          const p0 = posicionDeClave(x.clave, sku);
          const d = p0 ? dibujarEnSuFamilia(p0, sku) : null;
          if (!d || d.sinLugarEnElModelo || !zonaDeLaPosicion(d)) return [];
          let enc: { xPct: number; yPct: number } | null = null;
          if (vistaDe(d) === vistaMostrada) enc = encuadreEnVista(d, vistaMostrada);
          else if (vistaMostrada === "Frente") {
            const zona = zonaDeLaPosicion(d);
            const m = zona ? medidasDeLaVista(sku, "Frente")?.[zona] : null;
            if (m) enc = { xPct: m.x, yPct: m.y };
          }
          return enc
            ? [{ parte: `${fila.nombre}#${x.clave}`, nombre: grupo.nombre, enc, clave: x.clave }]
            : [];
        })
      : [];
  /* PRENDA Y PANEL A LA MISMA ALTURA (Diego, 2026-10-07). En «Tamaño en la
   * prenda» la prenda bajaba sola hasta arriba de la columna y el panel del
   * tamaño quedaba ~206 px más abajo, detrás de la tira y los renglones ya
   * contestados. Se mide dónde empieza el panel y la prenda arranca ahí. Sólo
   * en dos columnas (≥768 px); apilado, cada uno va en su renglón. */
  const editorRef = useRef<HTMLDivElement>(null);
  /* EL NOMBRE DE LA PRENDA NUNCA BAJO LAS PASTILLAS (prod 24-nov: «CAMISA CASUAL
   * ML GAB LIGERA BR 100…» quedaba tapado por la tira de sub-pasos). El título y
   * la tira comparten renglón; se mide la tira y el título se trunca con «…»
   * antes de ella (`--ancho-subpasos`, estudio-ola24.css). */
  useLayoutEffect(() => {
    const ed = editorRef.current;
    const tira = ed?.querySelector<HTMLElement>(".estudio-subpasos");
    if (!ed || !tira || typeof ResizeObserver === "undefined") return;
    const medir = () =>
      ed.style.setProperty(
        "--ancho-subpasos",
        `${Math.ceil(tira.getBoundingClientRect().width)}px`,
      );
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(tira);
    return () => ro.disconnect();
  }, [subpaso]);
  useLayoutEffect(() => {
    const ed = editorRef.current;
    if (!ed) return;
    const medir = () => {
      const panel = ed.querySelector<HTMLElement>('[data-testid="paso-4"]');
      const prenda = ed.querySelector<HTMLElement>(".estudio-prenda-grande");
      const enColumnas = window.matchMedia("(min-width: 768px)").matches;
      if (subpaso !== "tamano" || !panel || !prenda || !enColumnas) {
        ed.style.removeProperty("--tope-prenda");
        ed.style.removeProperty("--alto-caja-prenda");
        return;
      }
      /* El menú del tamaño mide por lo menos lo que la prenda (styles-bordado.css). */
      ed.style.setProperty("--alto-caja-prenda", `${Math.round(prenda.offsetHeight)}px`);
      /* Contra donde arranca la prenda SIN su margen (no contra el editor): en la
       * cuadrícula del tamaño (2026-10-14) la prenda empieza en la fila 2, no
       * arriba del todo. */
      const margenActual = parseFloat(getComputedStyle(prenda).marginTop) || 0;
      const tope =
        panel.getBoundingClientRect().top - (prenda.getBoundingClientRect().top - margenActual);
      ed.style.setProperty("--tope-prenda", `${Math.max(0, Math.round(tope))}px`);
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(ed);
    const entrevista = ed.querySelector(".estudio-entrevista");
    if (entrevista) ro.observe(entrevista);
    /* La prenda crece después (foto y vistas cargan; 2026-10-19 más grande):
     * se vuelve a medir cuando ella cambia, no sólo el editor. */
    const prendaGrande = ed.querySelector(".estudio-prenda-grande");
    if (prendaGrande) ro.observe(prendaGrande);
    window.addEventListener("resize", medir);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", medir);
    };
  }, [subpaso]);
  useEffect(() => {
    /* Con la ventana del archivo abierta, el estudio sigue siendo el estudio
     * (4.2): el encabezado no cambia a 4.1. */
    onSubpaso?.(ventanaLogo ? "tamano" : subpaso);
    document.querySelector(".armazon__momento")?.scrollTo({ top: 0 });
  }, [subpaso, onSubpaso, ventanaLogo]);
  /* Contestar avanza: se suelta el paso abierto a mano para que mande otra vez
   * el primero que falte. */
  const contestado = () => setAMano(null);
  /* Hacia dónde entra la pregunta nueva (rediseño): se deriva del paso, con el
   * patrón de «valor anterior» en estado, sin leer refs durante el render. */
  const [pasoPrevio, setPasoPrevio] = useState(paso);
  const [direccion, setDireccion] = useState<"adelante" | "atras">("adelante");
  if (pasoPrevio !== paso) {
    setDireccion(paso > pasoPrevio ? "adelante" : "atras");
    setPasoPrevio(paso);
  }

  /* DEL ESTUDIO SE REGRESA A LA TARJETA DEL LOGOTIPO (Diego, 2026-12-04: «le
   * doy para atrás y me SACA del estudio; quisiera regresar al paso donde subí
   * la imagen y me la recortó, eso YA forma parte del estudio»). «Atrás» caía
   * en «Arreglo del logotipo» (la pantalla de corregir), que se leía como otra
   * cosa. Ahora vuelve a «Así quedó tu logotipo» —la tarjeta con [Usar] y
   * [Corregir] que se vio al subirlo— y entra de lado. Si la posición enfocada
   * no lleva un arte subido, se enfoca la primera que sí; sin ninguno, el 4.1
   * de siempre. `Logo` lee el contador (`volverALaTarjeta`). */
  const [regresoALaTarjeta, setRegresoALaTarjeta] = useState(0);
  const volverAlLogotipo = () => {
    const conArte = (c: string) => {
      const e = renglon?.elecciones[c];
      return !!e && e.modo === "imagen" && !!e.logo && !!e.arteDelCliente;
    };
    const destino = conArte(enfocada)
      ? enfocada
      : (Object.keys(renglon?.elecciones ?? {}).find(conArte) ?? enfocada);
    if (destino !== enfocada) setEnfocada(destino);
    setVistoAntes((v) => ({ ...v, bajo: false }));
    setRegresoALaTarjeta((n) => n + 1);
    setReteniendo(false);
    setAMano(null);
    setAlTamano((m) => ({ ...m, [destino]: false }));
    setSeccion("que");
  };
  /* QUITAR NO SACA DEL ESTUDIO (Diego, 2026-12-04: «cuando elimino todos los
   * logotipos me SACA automáticamente, eso no debería de pasar»). Al quitar un
   * bordado el enfoque pasa a una posición sin tamaño contestado (o al cajón
   * vacío) y la entrevista regresaba sola a «1 Logotipo». Si el estudio estaba
   * abierto y lo que cambió fue que hay MENOS bordados, se queda en el estudio,
   * en «Posición», con la prenda y sus puntos. Volver a Logotipo sigue siendo
   * «Atrás» o la tira de pasos (ésos no quitan nada). */
  const cuantosBordados = renglon
    ? Object.values(renglon.elecciones).filter((e) => conContenido(e)).length
    : 0;
  /* `bajo`: acaba de quitarse algo. Dura lo que tarda el estudio en asentarse:
   * al quitar el ÚLTIMO, primero se queda sin posición enfocada y un render
   * después nace el cajón vacío, que es el que abría «1 Logotipo» (por eso no
   * basta comparar contra el render anterior). Una navegación pedida («Atrás»,
   * «Editar», la tira) la apaga; si no, se apaga sola en medio segundo. */
  const [vistoAntes, setVistoAntes] = useState({ subpaso, n: cuantosBordados, bajo: false });
  if (vistoAntes.subpaso !== subpaso || vistoAntes.n !== cuantosBordados) {
    const bajo =
      cuantosBordados < vistoAntes.n || (vistoAntes.bajo && cuantosBordados === vistoAntes.n);
    setVistoAntes({ subpaso, n: cuantosBordados, bajo });
    /* Comentario 26 (2026-12-21): «Quitar posición» no cambia de pestaña. Antes,
     * al quitar la última se saltaba a «Dónde va»; ahora la sección se queda
     * donde estaba (en «Qué lleva» queda la pregunta de la posición vacía). */
  }
  useEffect(() => {
    if (!vistoAntes.bajo) return;
    const t = window.setTimeout(() => setVistoAntes((v) => ({ ...v, bajo: false })), 500);
    return () => window.clearTimeout(t);
  }, [vistoAntes.bajo, vistoAntes.n]);

  /* LA FLECHA RETROCEDE EN LA ENTREVISTA. Estando en el tamaño, atrás abre
   * «qué va»; desde «qué va», vuelve a «¿Dónde va?». Desde ahí ya no hay nada
   * que abrir aquí y manda el bloque de arriba, que lleva al catálogo.
   *
   * Retroceder NO borra: el paso al que se vuelve se abre con su respuesta
   * puesta, y los de abajo siguen contestados. Es moverse por la escalera, no
   * deshacer lo hecho. */
  /* ATRÁS EXACTO (2026-10-15): 4.3 Tamaño → 4.2 Dónde va → 4.1 Logotipo; en
   * 4.1 no hay nivel aquí y manda el de arriba (sale al paso 3). */
  useNivelAtras({
    profundidad: 3,
    puede: () => ventanaLogo !== null || seccion === "donde" || subpaso === "tamano",
    /* ESTUDIO DE BORDADO (2026-10-20): Posición y Tamaño son un solo sub-paso,
     * así que «Atrás» desde cualquiera de sus pestañas regresa a 4.1 Logotipo. */
    volver: () => {
      if (ventanaLogo) return cerrarVentanaLogo();
      volverAlLogotipo();
    },
  });
  /* LO ELEGIDO SE PLIEGA (Diego, 2026-12-02: «lo que ya se escogió va
   * desapareciendo y solo se muestra lo que falta; si le doy atrás, regresa»).
   * Con «Logotipo» tocado y todavía sin arte, la pregunta Logotipo · Texto se
   * pliega y quedan sólo las tres maneras de pasarlo. «Atrás» (flecha o el del
   * navegador) la vuelve a abrir: un nivel más adentro que el del estudio. */
  const queVaPlegada =
    !!el && !pendienteQueVa && el.modo === "imagen" && !el.logo && !el.arteDelCliente;
  useNivelAtras({
    profundidad: 3.5,
    /* v51: también dentro de la ventana de «Subir nuevo bordado», que empieza
     * en la pregunta: «Atrás» regresa a Logotipo · Texto antes de cerrarla. */
    puede: () =>
      queVaPlegada &&
      seccion === "que" &&
      (ventanaLogo === null || nuevoBordado?.clave === ventanaLogo),
    volver: () =>
      setQueVaElegido((m) => {
        const { [llaveQueVa]: _fuera, ...resto } = m;
        return resto;
      }),
  });

  const [masPartes, setMasPartes] = useState(false);
  /** La fila con «+posiciones» desplegado (una a la vez). */
  const [desplegada, setDesplegada] = useState<string | null>(null);

  /* ── EL ESTUDIO DE BORDADO (Diego, 2026-10-20) ───────────────────────────
   * «Dónde va» y «Tamaño» se presentan como UN sub-paso: la prenda en grande y
   * un menú con dos pestañas. Cambiar de pestaña es lo mismo que hacían
   * «Siguiente: tamaño» y «Atrás»: ninguna regla de asignar cambia. */
  const enEstudio = subpaso !== "logotipo" || ventanaLogo !== null;
  /* LA BARRA DEL PIE NO TAPA LOS CONTROLES (2026-11-23, reproducido a 1536×730):
   * «Generar mi bordado personalizado» + «Atrás» (sticky al pie del momento) se
   * sienta sobre el borde de abajo del escenario. El escenario NO se encoge (la
   * prenda conserva su alto, Diego: «la prenda se ve chica»): se mide cuánto
   * del escenario queda bajo la barra (`--bajo-la-barra`, alto REAL de la barra
   * con ResizeObserver) y los controles flotantes (zoom, «Ver prenda completa»,
   * «Arte del cliente») suben eso (estudio-de-bordado.css). */
  useLayoutEffect(() => {
    const ed = editorRef.current;
    if (!ed || !enEstudio) return;
    let padre: HTMLElement | null = ed.parentElement;
    while (padre && !/(auto|scroll)/.test(getComputedStyle(padre).overflowY))
      padre = padre.parentElement;
    const medir = () => {
      const esc = ed.querySelector<HTMLElement>(".estudio-prenda-grande");
      const barra = document.querySelector<HTMLElement>(".estudio-acciones");
      if (!esc || esc.hidden || !barra) {
        ed.style.removeProperty("--bajo-la-barra");
        ed.style.removeProperty("--hasta-la-barra");
        return;
      }
      /* El pie del escenario sin scroll contra el tope de la barra pegada. */
      const corrido = padre ? padre.scrollTop : window.scrollY;
      const pieEscena = esc.getBoundingClientRect().bottom + corrido;
      const pie = Math.min(padre?.getBoundingClientRect().bottom ?? Infinity, window.innerHeight);
      const topeBarra = Math.min(barra.getBoundingClientRect().top, pie - barra.offsetHeight + 12);
      const bajo = Math.max(0, Math.ceil(pieEscena - topeBarra));
      /* UNA SOLA BARRA ABAJO (DEFINIDO 2026-12-01 noche: «ningún contenido
       * queda debajo de la barra»): ajusta 2026-11-23 «el escenario no se
       * encoge». El escenario termina sobre la barra; la prenda, el texto
       * («CHEF MARIO») y su pie quedan enmarcados en lo visible. */
      const cabePrenda = `${Math.max(240, Math.floor(topeBarra - 8 - (esc.getBoundingClientRect().top + corrido)))}px`;
      if (ed.style.getPropertyValue("--prenda-hasta-la-barra") !== cabePrenda)
        ed.style.setProperty("--prenda-hasta-la-barra", cabePrenda);
      /* Sólo si cambió: escribir el estilo en cada medida re-disparaba el
       * observador durante el arrastre (la página se trababa). */
      if (ed.style.getPropertyValue("--bajo-la-barra") !== `${bajo}px`)
        ed.style.setProperty("--bajo-la-barra", `${bajo}px`);
      /* «TAMAÑO Y AJUSTES» NUNCA BAJO LA BARRA (v46, diagnóstico 1-dic, hallazgo
       * 13): el alto que hay entre el tope de la hoja y el tope de la barra
       * pegada. El piso de la hoja no pasa de ahí (estudio-ola24.css §19): ya
       * no se estira vacía por debajo de la barra. */
      const hoja = ed.querySelector<HTMLElement>(
        ":scope > .estudio-entrevista > [data-testid='paso-4']",
      );
      /* CONTRA LO VISIBLE, NO CONTRA LA PÁGINA SIN DESPLAZAR (2026-12-28): la
       * barra va pegada al pie de la VENTANA, así que el alto que le toca a la
       * hoja es el de su tope en pantalla hasta la barra. Sumarle `corrido` le
       * quitaba a la hoja justo lo desplazado: a 1536×730, con el momento corrido
       * 79 px, la hoja medía 271 con 350 libres y se desplazaba por dentro
       * (v110-5, v51, v52, v73). Se vuelve a medir al desplazar. */
      const cabe = hoja
        ? `${Math.max(0, Math.floor(topeBarra - 8 - hoja.getBoundingClientRect().top))}px`
        : "";
      if (ed.style.getPropertyValue("--hasta-la-barra") !== cabe)
        if (cabe) ed.style.setProperty("--hasta-la-barra", cabe);
        else ed.style.removeProperty("--hasta-la-barra");
    };
    medir();
    const raf = requestAnimationFrame(medir);
    const ro = new ResizeObserver(medir);
    const barra = document.querySelector<HTMLElement>(".estudio-acciones");
    if (barra) ro.observe(barra);
    if (padre) ro.observe(padre);
    /* La hoja aparece y cambia de alto al cambiar de pestaña o de logotipo. */
    const entrevista = ed.querySelector<HTMLElement>(":scope > .estudio-entrevista");
    if (entrevista) ro.observe(entrevista);
    window.addEventListener("resize", medir);
    const alDesplazar = () => requestAnimationFrame(medir);
    (padre ?? window).addEventListener("scroll", alDesplazar, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", medir);
      (padre ?? window).removeEventListener("scroll", alDesplazar);
      ed.style.removeProperty("--bajo-la-barra");
      ed.style.removeProperty("--hasta-la-barra");
      ed.style.removeProperty("--prenda-hasta-la-barra");
    };
  }, [subpaso]);
  /** Pestaña «Tamaño y ajustes»: lo que hacía «Siguiente: tamaño» (4.2 → 4.3). */
  const alAjustes = () => {
    /* SUBIR NO ES ASIGNAR (Diego, 2026-10-26: «cuando subo un nuevo logotipo,
     * SOLO SE SUBE, no se le asigna ninguna posición automática; son dos
     * procesos completamente diferentes»). Abrir «Tamaño y ajustes» ya no
     * coloca solos los logotipos que esperan en la bandeja; sustituye la
     * colocación automática del 2026-10-23. */
    const prim = marcadas.find((x) => x.clave === enfocada) ?? marcadas[0];
    /* EL TOQUE RESPONDE PRIMERO (v44 R9): abrir «Tamaño y ajustes» era la
     * interacción más lenta del estudio (≈160–208 ms). Como transición, React
     * pinta el toque de inmediato y arma el menú en trozos; se muestra y se
     * calcula exactamente lo mismo. */
    setAjustesCerrados(false);
    startTransition(() => {
      if (prim) {
        setEnfocada(prim.clave);
        setAlTamano((m) => ({ ...m, [prim.clave]: true }));
      }
      setAMano(null);
      setDesplegada(null);
      setSeccion("que");
    });
  };
  /** Pestaña «Posición»: lo que hacía «Atrás» desde el tamaño. */
  const aPosiciones = () => {
    /* Cerrar «Tamaño y ajustes» a mano se respeta (abierto por omisión, 24-nov). */
    setAjustesCerrados(true);
    setAMano(null);
    setSeccion("donde");
  };
  /* LA RESTRICCIÓN LA AJUSTA EL SISTEMA, NO DETIENE (Diego, 2026-10-23): antes
   * la pestaña se apagaba mientras un logotipo esperaba posición, sólo con un
   * `title`. Ahora siempre abre: el que espera se coloca solo en la primera
   * parte libre (en el orden de importancia) y se dice en una línea. */
  const puedeAjustar = marcadas.length > 0;
  /* SIN SALTO AUTOMÁTICO A «TAMAÑO Y AJUSTES»: el logotipo tomado se queda
   * tomado para ponerlo en varias posiciones (Diego, 2026-10-19, bloqueado).
   * La pestaña se enciende sola en cuanto hay una posición puesta. */
  /* QUITAR NO SE CONFIRMA, PERO TAMPOCO SE PIERDE (v39, 6-D). Apagar una
   * posición es un gesto de todos los días y la regla es no confirmarlo; si ya
   * llevaba logotipo o texto, se ofrece «Deshacer» unos segundos en lugar de
   * un diálogo. Cero toques extra y nada se va sin vuelta. */
  const [deshacer, setDeshacer] = useState<{
    nombre: string;
    /** Todas las posiciones que se quitaron juntas (la «Espalda» quita todas
     *  las de atrás de un toque); la primera es la que vuelve al foco. */
    quitadas: { clave: string; e: Eleccion }[];
    /** C47 · «Reemplazar logo»: la franja dice «se reemplazó» y devuelve el anterior. */
    reemplazo?: boolean;
  } | null>(null);
  /* C47 · los encimados a tamaño real de esta talla (misma escena que la previa). */
  const encimadosAqui = useMemo(
    () =>
      renglon
        ? encimadosDelRenglon({
            sku: renglon.sku,
            talla: renglon.talla,
            modelo: partida.modelo,
            elecciones: renglon.elecciones,
          })
        : [],
    [renglon?.sku, renglon?.talla, partida.modelo, renglon?.elecciones],
  );
  useEffect(() => {
    if (!deshacer) return;
    const id = window.setTimeout(() => setDeshacer(null), 6000);
    return () => window.clearTimeout(id);
  }, [deshacer]);
  /* C44 · COMENTARIO 26 (2026-12-21): quitar una posición (tachita, «Quitar»
   * del inspector, «Cancelar» del texto vacío) guarda la elección ANTES de
   * quitarla y ofrece «Deshacer»; no cambia de sección ni de pestaña. */
  const quitarConDeshacer = (clave: string, nombre: string) => {
    const e = renglon?.elecciones[clave];
    if (!renglon || !e) return;
    quitarPosicion(partida.id, renglon.sku, clave);
    setDeshacer({ nombre, quitadas: [{ clave, e }] });
  };
  /* UN LOGOTIPO SUBIDO NO SE PIERDE SIN PREGUNTAR (Diego, 2026-10-16). Toda
   * acción del estudio que dejaría el pedido sin un arte que subió el cliente
   * (apagar la única parte que lo lleva, «Eliminar», «Reemplazar archivo»,
   * reemplazarlo desde el selector, cambiar a «Un texto») pasa antes por esta
   * pregunta. «Cancelar» es lo de por omisión (foco); el «Deshacer» de después
   * se queda donde ya estaba. */
  const [confirmar, setConfirmar] = useState<{
    titulo: string;
    detalle?: string | undefined;
    accion: () => void;
  } | null>(null);
  /* «Generar» (Paso3Bordado) pide colocar lo que espera posición por este
   * evento; la función vive abajo (`colocarLosQueEsperan`). */
  const colocarRef = useRef<() => void>(() => {});
  const [colocadosSolos, setColocadosSolos] = useState<string | null>(null);
  useEffect(() => {
    const oir = () => colocarRef.current();
    window.addEventListener(COLOCAR_LOS_QUE_ESPERAN, oir);
    return () => window.removeEventListener(COLOCAR_LOS_QUE_ESPERAN, oir);
  }, []);
  /* LA MEDIDA MÁXIMA SE AJUSTA SOLA (Diego, 2026-10-23; `lib/ajuste-a-la-maxima.ts`).
   * Al encender o cambiar posición, tamaño o talla: si el logotipo rebasa la
   * máxima de esa posición (la misma de la leyenda roja) en alguna talla de la
   * partida, se escala conservando proporción y el tamaño se reclasifica. De
   * otra sucursal no se toca: sólo se avisa. Nada bloquea. */
  const [ajustesSolos, setAjustesSolos] = useState<Record<string, string>>({});
  const tallasDeLaPartida = renglones.map((r) => r.talla);
  const firmaDeMedidas = renglon
    ? marcadas
        .map((p) => {
          const a = renglon.elecciones[p.clave]?.arte;
          return `${p.clave}:${a?.anchoCm ?? ""}x${a?.altoCm ?? ""}`;
        })
        .join("|") + `@${tallasDeLaPartida.join(",")}`
    : "";
  useEffect(() => {
    if (!renglon) return;
    for (const p of marcadas) {
      const e = renglon.elecciones[p.clave];
      const logo = logoMedido(e?.arte?.anchoCm, e?.arte?.altoCm);
      if (!e || e.sinPosicion || !logo) continue;
      /* La medida ESCRITA que no cabe no se baja sola (Diego, 2026-11-24,
       * orden 11): se queda en rojo y «Generar» se apaga hasta corregirla
       * (`MenuDeTamano`, `medidaFueraDeLimite`). */
      const medidaDe = (t: string) => delErp.medidaEnTalla(p.clave, t);
      /* C46 (sucursal, 2026-12-21): la medida que ESCRIBIÓ la persona no la baja
       * esta red. Se revisa con LA MISMA función y la MISMA fuente que el menú
       * (`veredictoDelBastidor` con el ERP vivo); la copia del catálogo sólo si
       * el ERP no contestó, y el aviso lo dice. Si no cabe, queda FUERA DE
       * LÍMITE (no bloquea «Continuar»; es candado del cierre); la medida intacta. */
      if (esMedidaEscrita(e.arte)) {
        const modelo = genericoDeSku(renglon.sku);
        const hayVivo = tallasDeLaPartida.some((t) => medidaDe(t) != null);
        const deTalla = hayVivo ? medidaDe : (t: string) => medidaDelCatalogo(p.clave, t, modelo);
        const bastidor = veredictoDelBastidor(
          logo,
          e.tipo,
          tallasDeLaPartida,
          deTalla,
          hayVivo ? "vivo" : "local",
          p.nombre,
          formaDeLaEleccion(e),
        );
        const aviso = bastidor.cabe
          ? undefined
          : `${avisoDeMedidaEscritaFuera({ ancho: logo.anchoCm, largo: logo.altoCm }, null)}${hayVivo ? "" : " (Revisado con la copia del catálogo: el ERP no contestó.)"}`;
        if (e.medidaFueraDeLimite !== aviso)
          setEleccion(partida.id, renglon.sku, p.clave, { bastidor, medidaFueraDeLimite: aviso });
        continue;
      }
      if (e.medidaFueraDeLimite) continue;
      /* EL ARO DEL BORRADOR ES EL DE TRABAJO (2026-12-14): tipo de prenda ×
       * clave × tallas del renglón, y el contorno a su escala. Antes se quedaba
       * el de la posición donde se subió el arte (13) y sólo el plan lo corregía. */
      const forma = formaDeLaEleccion(e);
      const aroDeTrabajo = e.arteDelCliente
        ? aroDeTrabajoDe([{ clave: p.clave, tallas: tallasDeLaPartida, medidaEnTalla: medidaDe }])
            .aroCm
        : null;
      const alAro = <T extends NonNullable<typeof e.arte>>(a: T): T =>
        aroDeTrabajo != null ? arteAlAroDeTrabajo(a, aroDeTrabajo) : a;
      const ajVivo = ajustarALaMaxima({ ...logo, forma }, tallasDeLaPartida.map(medidaDe));
      /* RED DE SEGURIDAD AL GUARDAR (2026-12-14): lo que quede se revisa con
       * la MISMA cuenta del cierre —la copia del ERP por modelo— y, si no cabe
       * en el aro, se baja a la más grande que cabe y se dice. Así el estudio y
       * el cierre no pueden dar distinto aunque el ERP vivo no traiga la fila. */
      const queda = ajVivo ?? logo;
      const delCierre = e.arte
        ? (() => {
            const modelo = genericoDeSku(renglon.sku);
            const t = aroDeTrabajoDe([
              {
                clave: p.clave,
                tallas: tallasDeLaPartida,
                medidaEnTalla: (x) => medidaDelCatalogo(p.clave, x, modelo),
              },
            ]);
            return t.bloqueo
              ? null
              : ajusteAlAroDeTrabajo(
                  { ...e.arte, anchoCm: queda.anchoCm, altoCm: queda.altoCm },
                  t,
                );
          })()
        : null;
      const aj = delCierre ? { ...delCierre.despues, aviso: delCierre.aviso } : ajVivo;
      if (!aj) {
        if (e.arte && aroDeTrabajo != null && e.arte.aro !== aroDeTrabajo)
          setEleccion(partida.id, renglon.sku, p.clave, { arte: alAro(e.arte) });
        continue;
      }
      /* LA MEDIDA REGISTRADA EN EL ERP NO SE ENCOGE SOLA (bitácora REV-7,
       * 2026-12-04; `ValidaMedidaPosicionTalla`, UscPedidosEdit.cs:2793 y
       * :1654-1657): un logotipo existente mide lo que mide (PB326 = 8 × 4.5).
       * Si rebasa la posición en alguna talla CON medida, se queda en rojo con
       * la talla y por cuánto, y no deja generar ni levantar. Tallas sin medida
       * siguen permitidas con aviso (BOR-02). */
      if (conLaMedidaDelErp(e.arte)) {
        const bastidor = veredictoDelBastidor(
          logo,
          e.tipo,
          tallasDeLaPartida,
          medidaDe,
          "local",
          p.nombre,
          forma,
        );
        const aviso = avisoFueraDeLimite(bastidor);
        if (aviso && e.medidaFueraDeLimite !== aviso)
          setEleccion(partida.id, renglon.sku, p.clave, { bastidor, medidaFueraDeLimite: aviso });
        continue;
      }
      if (!edicionDelLogo(e).tamano) {
        setAjustesSolos((m) => ({ ...m, [p.clave]: AVISO_FIJO_REBASA }));
        continue;
      }
      const medida = { anchoCm: aj.anchoCm, altoCm: aj.altoCm };
      const clase = revisarMedidaLibre(
        aj.anchoCm,
        aj.altoCm,
        e.tipo,
        tallasDeLaPartida,
        medidaDe,
        forma,
      ).tamano;
      const bastidor = veredictoDelBastidor(
        medida,
        e.tipo,
        tallasDeLaPartida,
        medidaDe,
        "local",
        p.clave,
        forma,
      );
      setEleccion(partida.id, renglon.sku, p.clave, {
        arte: alAro({ ...e.arte!, ...medida, medidaFijada: true, medidaSugerida: false }),
        bastidor,
        medidaFueraDeLimite: avisoFueraDeLimite(bastidor),
        ...(clase ? { tamano: clase } : {}),
      });
      setAjustesSolos((m) => ({ ...m, [p.clave]: aj.aviso }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firmaDeMedidas]);
  /* Lo que se ajustó o colocó solo, también a la campana (Diego, 2026-10-23;
   * `lib/notificaciones.ts` no repite el mismo aviso). */
  useEffect(() => {
    for (const [clave, aviso] of Object.entries(ajustesSolos)) {
      const donde = nombreDePosicion(clave);
      notificar({
        tipo: "restriccion",
        clave: `ajuste:${partida.id}:${clave}:${aviso}`,
        destino: { pantalla: "estudio", partidaId: partida.id, clave, control: "panel-del-tamano" },
        texto:
          aviso === AVISO_FIJO_REBASA
            ? `Logotipo de otra sucursal: tamaño e hilos fijos (${donde}).`
            : aviso.replace("de esta posición", `de ${donde}`),
      });
    }
  }, [ajustesSolos, partida.id]);
  useEffect(() => {
    if (colocadosSolos)
      notificar({ tipo: "restriccion", texto: `${colocadosSolos.split(";")[0]}.` });
  }, [colocadosSolos]);
  /* MOVER UN LOGOTIPO YA PUESTO (Diego, 2026-10-23: «quisiera poderlo agarrar
   * y arrastrar hacia la nueva posición»). El gesto es el MISMO de la tira
   * (`useArrastreDelLogo`, v44); `aterrizaMov` es el vuelo del dedo al punto
   * destino al soltar. Aquí no se decide la posición: `moverAlPunto` →
   * `principalDeLaZona`. */
  const movimiento = useArrastreDelLogo<string>({
    /* R5: su propia zona no cuenta; soltar ahí lo regresa sin cambiar nada. */
    excluir: (clave) => (parte) => Boolean(puntoDeParte(parte)?.claves.includes(clave)),
    /* R5 (Diego, 25-nov: «sólo se puede poner en pecho izquierdo y derecho y sus
     * variaciones de altura»): arrastrando un TEXTO, toda zona sin posición de
     * texto del pecho se ve «no disponible» y soltar ahí lo regresa. */
    noDisponible: (clave) => (parte) =>
      renglon?.elecciones[clave]?.modo === "texto" && textoDeLaZona(parte) == null,
    alSoltar: (clave, destino, x, y, origen) => {
      const src = arteDeEleccion(renglon!.elecciones[clave]!) ?? "";
      const r = origen.getBoundingClientRect();
      const vuelve = !destino || !destino.disponible;
      setAterrizaMov({
        src,
        x,
        y,
        hx: vuelve ? r.left + r.width / 2 : destino.cx,
        hy: vuelve ? r.top + r.height / 2 : destino.cy,
        n: Date.now(),
        vuelve,
      });
      if (destino) moverAlPunto(clave, destino.parte, { x, y });
    },
  });
  /** R4 (v44): la zona donde se soltó no tiene principal disponible. */
  const [sinPrincipal, setSinPrincipal] = useState<{
    parte: string;
    zona: string;
    motivo: string;
  } | null>(null);
  /** La caja 3:4 de coordenadas de la foto: mide los `cqw` del bordado. */
  const cajaCoordRef = useRef<HTMLDivElement>(null);
  const [aterrizaMov, setAterrizaMov] = useState<{
    src: string;
    x: number;
    y: number;
    hx: number;
    hy: number;
    n: number;
    vuelve?: boolean;
  } | null>(null);
  const aterrizaMovRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = aterrizaMovRef.current;
    if (!aterrizaMov || !el) return;
    const quieto = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (quieto || typeof el.animate !== "function") {
      setAterrizaMov(null);
      return;
    }
    const dx = aterrizaMov.hx - aterrizaMov.x;
    const dy = aterrizaMov.hy - aterrizaMov.y;
    const a = el.animate(
      aterrizaMov.vuelve ? cuadrosDeRegreso(dx, dy) : cuadrosDeAterrizaje(dx, dy),
      { duration: 380, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" },
    );
    a.onfinish = () => setAterrizaMov(null);
    return () => a.cancel();
  }, [aterrizaMov]);

  /* «TAMAÑO Y AJUSTES» ABIERTO POR OMISIÓN (Diego, 2026-11-24 noche: «el menú
   * de tamaño y ajustes habilitado y abierto por omisión»). Restituye lo
   * DEFINIDO el 2026-10-20 («al colocarlo el menú pasa solo a sus ajustes»),
   * que se había perdido: al entrar al estudio, al colocar en un punto verde o
   * al tomar un logotipo, si lo enfocado ya tiene posición la pestaña abierta
   * es «Tamaño y ajustes». Se puede cerrar: tocar «Posición» la deja cerrada
   * hasta que se tome otro logotipo o se vuelva a abrir. */
  const [ajustesCerrados, setAjustesCerrados] = useState(false);
  useEffect(() => setAjustesCerrados(false), [logoSel]);
  const enfocadaPuesta =
    Boolean(renglon?.elecciones[enfocada]) &&
    !estacionadas.has(enfocada) &&
    enfocada !== provisional;
  const primeraPuesta = marcadas.find((x) => !estacionadas.has(x.clave))?.clave ?? null;
  const abrirAjustesSolo =
    seccion === "donde" && !ventanaLogo && !ventanaMover && !ajustesCerrados
      ? enfocadaPuesta
        ? enfocada
        : primeraPuesta
      : null;
  /** `abrirTamanoEn` se declara más abajo (después del retorno temprano). */
  const abrirTamanoRef = useRef<((clave: string) => void) | null>(null);
  useEffect(() => {
    if (abrirAjustesSolo) abrirTamanoRef.current?.(abrirAjustesSolo);
  }, [abrirAjustesSolo]);
  if (!renglon) return null;

  /* ¿EL ERP TIENE MEDIDAS PARA ESTA TALLA EN ALGUNA PARTE? Si en ninguna,
   * no se declara «sin medida» en todas: lo más probable es que la talla se
   * llame distinto en el ERP o que no haya datos, y apagar la prenda entera
   * sería peor que el aviso de siempre. */
  const clavesDe = (p: PosicionDelMapa) =>
    [p.clave, ...p.especificas.map((x) => x.clave)].filter(Boolean);
  const hayMedidasEnLaTalla =
    delErp.origen != null &&
    Boolean(renglon.talla) &&
    mapa.some((p) => clavesDe(p).some((c) => delErp.medidaDe(c) != null));
  /* SIN MEDIDA EN LA TALLA NO BLOQUEA (Diego, 2026-10-07, «como el NT»):
   * ManualMedidasEditor.cs:2851-2861 solo junta la talla en `tallasNoEnc` (el
   * aviso está comentado) y se salta la validación de medida. Aquí: nota en la
   * fila, la parte se puede encender. */
  const sinMedidaDeParte = (p: PosicionDelMapa) =>
    hayMedidasEnLaTalla && clavesDe(p).every((c) => delErp.medidaDe(c) == null);
  /** La fila «Espalda» cuenta como encendida con cualquier posición de espalda
   *  de la prenda (todas se eligen desde su «+posiciones»). */
  const clavesDeEspalda = espalda?.regiones.flatMap((r) => r.posiciones.map((x) => x.clave)) ?? [];
  const deLaFila = (p: PosicionDelMapa): PosicionDelMapa =>
    p.nombre === "Espalda" && clavesDeEspalda.length > 0
      ? { ...p, claves: [...new Set([...p.claves, ...clavesDeEspalda])] }
      : p;
  /* EL CAJÓN DEL 4.1 NO ES UNA POSICIÓN ELEGIDA (2026-10-15). `Logo` guarda el
   * arte en la primera posición del ERP mientras nadie diga dónde va
   * (`provisional`). En 4.2 esa posición no se ve encendida, no se pinta en la
   * prenda ni ocupa lugar: el logotipo dice «Sin posición» y eso es lo que se
   * ve. */
  const clavesElegidas = Object.keys(renglon.elecciones).filter((c) => !estacionadas.has(c));
  /* La clave elegida de la parte SALTANDO el cajón del 4.1: con el cajón y
   * otro logotipo ya colocado en la misma parte (2026-10-16), `claveEncendida`
   * devolvía el cajón, la parte se veía APAGADA aunque llevaba un logotipo, y
   * el siguiente toque la «encendía» encima de ese logotipo y lo borraba. */
  const encendidaElegida = (p: PosicionDelMapa) =>
    p.claves.find((k) => renglon.elecciones[k] && !estacionadas.has(k));
  /* TEXTOS DE LA PRENDA (Diego, 2026-11-23): clave elegida (LG006A/LG007A),
   * tope de 3 renglones por prenda y LOGOTIPO + TEXTO EN EL MISMO PECHO, en
   * claves de posición distintas. Excepción explícita de Diego a «una celda =
   * un logotipo», sólo para texto: el texto entra en una clave de TEXTO del
   * pecho y el logotipo de esa zona se queda. Logotipo con logotipo, igual. */
  const textosEnLaPrenda = Object.entries(renglon.elecciones)
    .filter(([, e]) => e?.modo === "texto" && e.texto.clave)
    .map(([posicion, e]) => ({ posicion, clave: (e!.texto.clave ?? null) as ClaveDeTexto | null }));
  const repartoDeLaPrenda = repartoDeTextos(textosEnLaPrenda);
  const usadosSinEsta = repartoDeTextos(
    textosEnLaPrenda.filter((t) => t.posicion !== enfocada),
  ).usados;
  type CandidataDeTexto = { clave: string; descripcion: string; fila: string };
  /** Todas las posiciones de la prenda con su fila (para el filtro del pecho). */
  const candidatasDeTexto = (): CandidataDeTexto[] => {
    const vistas = new Map<string, CandidataDeTexto>();
    for (const p0 of mapa) {
      const p = deLaFila(p0);
      const xs = [...p.especificas, ...(p.grupos ?? []).flatMap((g) => g.especificas)];
      for (const x of xs)
        if (x.clave && !vistas.has(x.clave))
          vistas.set(x.clave, { clave: x.clave, descripcion: x.descripcion, fila: p.nombre });
    }
    return [...vistas.values()];
  };
  /** «Pecho izquierdo · arriba del logotipo», leído de la descripción del ERP. */
  const etiquetaDeTexto = (p: PosicionDeTextoPermitida<CandidataDeTexto>) => {
    const d = p.descripcion.toUpperCase();
    const rel =
      p.relacionConLogo === "arriba"
        ? "arriba del logotipo"
        : p.relacionConLogo === "abajo"
          ? p.separacionCm
            ? `${p.separacionCm} cm abajo del logotipo`
            : "abajo del logotipo"
          : p.relacionConLogo === "separacion05"
            ? "a 0.5 cm del logotipo"
            : /ARRIBA/.test(d)
              ? "arriba"
              : /ABAJO/.test(d)
                ? "abajo"
                : "texto en el pecho";
    return `${p.fila} · ${rel}`;
  };
  /** Lleva el texto enfocado a otra clave de texto (no toca el logotipo). */
  const moverTextoA = (hacia: string) => {
    const desde = enfocada;
    const e = renglon.elecciones[desde];
    if (!e || hacia === desde || renglon.elecciones[hacia]) return;
    setEleccion(partida.id, renglon.sku, hacia, { ...e, sinPosicion: undefined });
    quitarPosicion(partida.id, renglon.sku, desde);
    moverDecisiones(partida.id, desde, hacia);
    setQueVaElegido((m) => ({ ...m, [`${partida.id}:${renglon.sku}:${hacia}`]: true }));
    setEnfocada(hacia);
    setAMano(3);
  };
  /** «+ Texto»: un texto nuevo en una clave de TEXTO libre del pecho, de
   *  preferencia el pecho del logotipo enfocado. El logotipo no se toca. */
  /* Se pregunta POR CLAVE (2026-12-15): con clave `null` contaba como libre
   * una posición «TEXTO 1 Y TEXTO 2» que sólo sirve a LG007A, y el botón seguía
   * encendido aunque «¿Dónde va el texto?» ya no ofreciera ningún lugar. */
  const hayTextoLibreEnElPecho = () =>
    (["LG006A", "LG007A"] as const)
      .filter((c) => repartoDeLaPrenda.libres >= (c === "LG007A" ? 2 : 1))
      .some((c) =>
        posicionesDeTextoPermitidas(candidatasDeTexto(), c).some(
          (p) => !conContenido(renglon.elecciones[p.clave]),
        ),
      );
  const agregarTextoEnElPecho = () => {
    const filaActual = mapa.find((p0) => deLaFila(p0).claves.includes(enfocada))?.nombre;
    const libres = posicionesDeTextoPermitidas(candidatasDeTexto(), null).filter(
      (p) => !renglon.elecciones[p.clave],
    );
    const destino = libres.find((p) => p.fila === filaActual) ?? libres[0];
    if (!destino) return;
    setEleccion(partida.id, renglon.sku, destino.clave, {
      ...eleccionInicialDe(partida),
      modo: "texto",
    });
    setQueVaElegido((m) => ({ ...m, [`${partida.id}:${renglon.sku}:${destino.clave}`]: true }));
    setVistaAMano(null);
    setLogoSel(null);
    /* v46 (Diego, 1-dic): desde el estudio el texto se escribe en su panel.
     * 2026-12-09: «+ Texto en el pecho» no dice cuál pecho ni el lado del
     * logotipo: `destino` es sólo la casilla interna y el lugar se PREGUNTA,
     * igual que desde «Subir LOGOTIPO o TEXTO». */
    if (paso === 4) {
      setUbicandoTexto({ clave: destino.clave, puesto: false, fila: null });
      return escribirEnElEstudio(destino.clave);
    }
    abrirLogotipoEn(destino.clave);
    setAMano(3);
  };
  /** Enfoca el texto `clave` y abre su editor en el panel del estudio. */
  const escribirEnElEstudio = (clave: string) => {
    setReteniendo(false);
    setAlTamano((m) => ({ ...m, [clave]: true }));
    setEnfocada(clave);
    setAMano(null);
    setTextoEnEstudio(clave);
  };
  /** El texto que se está ubicando, si es el enfocado (2026-12-09). */
  const ubicando: UbicandoTexto | null =
    el?.modo !== "texto"
      ? null
      : ubicandoTexto && ubicandoTexto.clave === enfocada
        ? ubicandoTexto
        : /* Un texto YA escrito que se edita en el estudio: «Va en … · Cambiar». */
          textoEnEstudio === enfocada && el.texto.texto.trim() && !el.sinPosicion
          ? { clave: enfocada, puesto: true, fila: null }
          : /* SIN UBICAR SALE DEL DATO (auditoría 2026-12-09): un texto VACÍO es
             * uno que se dejó a medias. `ubicandoTexto` es estado local y se
             * pierde al volver al estudio: antes se escribía sin contestar
             * «¿Dónde va?». Vacío = se vuelve a preguntar. */
            !el.texto.texto.trim()
            ? { clave: enfocada, puesto: false, fila: null }
            : null;
  /* LA MARCA REAL VIAJA (2026-12-09): al cambiar de lugar un texto ya escrito,
   * su marca en la previa va de donde estaba a donde queda (left/top, a escala
   * real), no salta. `prefers-reduced-motion` la deja sin viaje. */
  const llegaElTexto = (nodo: HTMLButtonElement | null) => {
    const v = viajeDelTexto.current;
    if (!nodo || !v || nodo.dataset["clave"] !== v.clave) return;
    if (Date.now() > v.hasta) {
      viajeDelTexto.current = null;
      return;
    }
    const cx = parseFloat(nodo.style.left);
    const cy = parseFloat(nodo.style.top);
    /* Aún pintada donde estaba (misma clave, el lado todavía no llega). */
    if (Math.abs(cx - v.cx) < 0.01 && Math.abs(cy - v.cy) < 0.01) return;
    viajeDelTexto.current = null;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    nodo.animate?.(
      [
        { left: `${v.cx}%`, top: `${v.cy}%` },
        { left: nodo.style.left, top: nodo.style.top },
      ],
      { duration: 520, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  };
  /** Contestado «¿Dónde va el texto?»: el texto se muda a la clave del ERP de ese
   *  lugar (y lado del logotipo). Nunca pisa otra posición. */
  const ubicarTextoEn = (d: DestinoDelTexto) => {
    const desde = enfocada;
    const e = renglon.elecciones[desde];
    if (!e || e.modo !== "texto") return;
    if (d.clave !== desde && renglon.elecciones[d.clave]) return;
    const antes = e.texto.texto.trim() ? escenaEstudio.get(desde) : undefined;
    viajeDelTexto.current = antes
      ? { clave: d.clave, cx: antes.cajaPct.cx, cy: antes.cajaPct.cy, hasta: Date.now() + 1500 }
      : null;
    setEleccion(partida.id, renglon.sku, d.clave, {
      ...e,
      sinPosicion: undefined,
      texto: {
        ...e.texto,
        lado: d.lado ?? undefined,
        separacionCm: d.separacionCm ?? undefined,
      },
    });
    if (d.clave !== desde) {
      quitarPosicion(partida.id, renglon.sku, desde);
      moverDecisiones(partida.id, desde, d.clave);
    }
    setQueVaElegido((m) => ({ ...m, [`${partida.id}:${renglon.sku}:${d.clave}`]: true }));
    setUbicandoTexto({ clave: d.clave, puesto: true, fila: null });
    escribirEnElEstudio(d.clave);
  };
  /* EL TEXTO EN EL MENÚ Y EL ARRASTRE DE LA ZONA (Diego, 2026-11-23). La zona
   * ya no es una sola celda para el texto: en un pecho con logotipo el texto
   * entra en SU clave de texto de ese pecho y el logotipo se queda (excepción
   * de Diego sólo para texto). Fuera del pecho el texto no se ofrece (R5). */
  /** Las posiciones de texto del pecho de esa parte («Pecho izquierdo#…»), o
   *  `null` si la parte no es pecho. Con logotipo en la zona, «arriba» primero. */
  const textoDeLaZona = (parte: string, clave: ClaveDeTexto | null = null) => {
    const nombre = parte.split("#")[0]!;
    const todas = posicionesDeTextoPermitidas(candidatasDeTexto(), null).filter(
      (p) => p.fila === nombre,
    );
    if (todas.length === 0) return null;
    const orden = { arriba: 0, separacion05: 1, abajo: 2, ninguna: 3 } as const;
    return posicionesDeTextoPermitidas(
      candidatasDeTexto().filter((p) => p.fila === nombre),
      clave,
    ).sort((a, b) => orden[a.relacionConLogo] - orden[b.relacionConLogo]);
  };
  /** ¿La zona lleva un logotipo (imagen) ya puesto? Su clave, o `null`. */
  const logoDeLaZona = (parte: string) => {
    const nombre = parte.split("#")[0]!;
    const p0 = mapa.find((x) => x.nombre === nombre);
    return (
      (p0 &&
        deLaFila(p0).claves.find(
          (c) =>
            !estacionadas.has(c) &&
            renglon.elecciones[c]?.modo === "imagen" &&
            conContenido(renglon.elecciones[c]),
        )) ??
      null
    );
  };
  /** Pone el texto `e` (que venía de `desde`, si venía de algún lado) en una
   *  clave de texto LIBRE del pecho de `parte`, o en `exacta`. Nunca pisa el
   *  logotipo; fuera del pecho avisa y no hace nada. */
  const colocarTextoEnZona = (
    parte: string,
    e: Eleccion,
    desde: string | null,
    exacta?: string,
    /** Soltado con el dedo en (x, y): con más de una posición de texto libre en
     *  la zona, se PREGUNTA ahí mismo cuál (Diego, 2026-11-25 noche). */
    alSoltar?: { x: number; y: number },
  ) => {
    const nombre = parte.split("#")[0]!;
    const zona = textoDeLaZona(parte, e.modo === "texto" ? (e.texto.clave ?? null) : null);
    if (!zona) {
      setSinPrincipal({
        parte,
        zona: nombre,
        motivo: "El texto sólo va en el pecho izquierdo o el pecho derecho.",
      });
      return;
    }
    /* UN TEXTO NUNCA BORRA NI REEMPLAZA A UN LOGOTIPO (Diego, 2026-11-25 noche:
     * «si arrastro un texto donde está un logo, me ELIMINA el logo»). Soltado
     * sobre el punto del logotipo, `exacta` era LA CLAVE DEL LOGOTIPO (también
     * es posición de texto en el ERP) y se escribía encima. Sólo cuenta una
     * clave vacía, un cajón «sin posición» (se desaloja) o la suya. */
    const libreParaTexto = (c: string) =>
      c === desde || !conContenido(renglon.elecciones[c]) || estacionadas.has(c);
    const libres = zona.filter((p) => libreParaTexto(p.clave));
    const exactaLibre = exacta ? libres.find((p) => p.clave === exacta) : undefined;
    /* 2026-12-28 (comentario 10): un texto YA PUESTO que se mueve SIEMPRE pregunta
     * la posición exacta (con al menos una libre); uno nuevo, como antes. */
    const otrasLibres = libres.filter((p) => p.clave !== desde).length;
    if (alSoltar && (desde ? otrasLibres >= 1 : !exactaLibre && otrasLibres > 1)) {
      setSinPrincipal(null);
      setMenuCtx(null);
      setMenuLupa(null);
      setMenuTodas(false);
      setMenuPunto({
        parte: nombre,
        nombre,
        x: alSoltar.x,
        y: alSoltar.y,
        desde: desde ?? undefined,
        soltado: "texto",
      });
      return;
    }
    const destino =
      exactaLibre || zona.find((p) => p.clave === desde) || libres.find((p) => p.clave !== desde);
    if (!destino) {
      setSinPrincipal({
        parte,
        zona: nombre,
        motivo: `${nombre} ya no tiene posición de texto libre para esta clave.`,
      });
      return;
    }
    setSinPrincipal(null);
    /* SOLTADO EN EL ESTUDIO, SE QUEDA EN EL ESTUDIO (Diego, 25-nov: «lo arrastro
     * pero realmente no jala el texto»). La clave nueva no estaba marcada «al
     * tamaño» y el editor regresaba a «¿Dónde va el texto?» como si fuera un
     * texto sin lugar; y sin `lado` volvía a preguntar. El lado sale de la
     * clave del ERP donde cayó (arriba/abajo del logotipo). */
    setAlTamano((m) => ({ ...m, [destino.clave]: true }));
    const ladoDeLaClave =
      destino.relacionConLogo === "arriba" || destino.relacionConLogo === "abajo"
        ? destino.relacionConLogo
        : undefined;
    const conLado =
      e.modo === "texto" && ladoDeLaClave && !e.texto.lado
        ? { ...e, texto: { ...e.texto, lado: ladoDeLaClave } }
        : e;
    if (destino.clave !== desde) {
      if (!desalojarCajon(destino.clave, desde)) return;
      setEleccion(partida.id, renglon.sku, destino.clave, { ...conLado, sinPosicion: undefined });
      if (desde) {
        quitarPosicion(partida.id, renglon.sku, desde);
        moverDecisiones(partida.id, desde, destino.clave);
      }
    }
    setQueVaElegido((m) => ({ ...m, [`${partida.id}:${renglon.sku}:${destino.clave}`]: true }));
    setEnfocada(destino.clave);
    setVistaAMano(null);
    setAMano(null);
    setPulsoDeLente(Date.now());
    return destino.clave;
  };
  /** «+ Texto arriba del logotipo» del menú de la zona: un texto nuevo en esa
   *  clave; el logotipo de la zona se queda. */
  const agregarTextoEn = (parte: string, clave: string) => {
    const puesta = colocarTextoEnZona(
      parte,
      { ...eleccionInicialDe(partida), modo: "texto" },
      null,
      clave,
    );
    setLogoSel(null);
    if (paso === 4) {
      /* El gesto ya dijo la posición exacta (clave del ERP, con su lado del
       * logotipo): no se vuelve a preguntar; queda «Va en … · Cambiar». */
      if (puesta) {
        setUbicandoTexto({ clave: puesta, puesto: true, fila: null });
        escribirEnElEstudio(puesta);
      }
      return;
    }
    abrirLogotipoEn(clave);
    setAMano(3);
  };
  /* «Quitar este texto» salió del flujo del texto (Diego, 2026-11-23): quitar
   * vive en la × de la tira de posiciones. */
  /** La huella de un logotipo (la misma que agrupa `logotipos`). */
  const huellaDe = (e: Eleccion | undefined) =>
    e && e.modo === "imagen" && e.logo ? (e.arteDelCliente ? `arte:${e.logoNombre}` : e.logo) : "";
  /** Los logotipos SUBIDOS que se perderían si se quitan estas claves: los que
   *  no quedan en ninguna otra posición de la prenda. */
  const subidosQueSePierden = (claves: readonly string[]): Eleccion[] => {
    const fuera = new Set(claves);
    const quedan = new Set(
      Object.entries(renglon.elecciones)
        .filter(([c]) => !fuera.has(c))
        .map(([, e]) => huellaDe(e)),
    );
    const vistos = new Set<string>();
    return claves
      .map((c) => renglon.elecciones[c])
      .filter((e): e is Eleccion => Boolean(e && e.modo === "imagen" && e.arteDelCliente && e.logo))
      .filter((e) => {
        const h = huellaDe(e);
        if (quedan.has(h) || vistos.has(h)) return false;
        vistos.add(h);
        return true;
      });
  };
  /** Pregunta antes si la acción pierde un logotipo subido; si no, la hace. */
  const siNoSePierde = (claves: readonly string[], accion: () => void, detalle?: string) => {
    const perdidos = subidosQueSePierden(claves);
    if (perdidos.length === 0) return accion();
    const nombre = perdidos.map((e) => nombreDelLogotipo(e)).join(" y ");
    setConfirmar({
      titulo: `¿Quitar el logotipo ${nombre}? Se va a perder el logotipo que subiste.`,
      detalle,
      accion,
    });
  };
  /** Por qué una parte APAGADA no se puede encender, o `null`. */
  const bloqueoDeParte = (p: PosicionDelMapa): { chip: string; motivo: string } | null => {
    if (renglon.recorte && posicionEnZonaDeCorte(p.clave))
      return { chip: "se recorta", motivo: AVISO_CORTE_EN_POSICION };
    if (p.clave && yaOcupada(clavesElegidas, p.clave))
      return { chip: "ya ocupada", motivo: MOTIVO_OCUPADA };
    return null;
  };
  /** Un renglón de «Más posiciones» de la fila `p0`: tocarlo asigna esa
   *  posición exacta a la fila (mueve el logotipo, no lo pierde) y pliega. La
   *  ocupada por otra elección se ve bloqueada. */
  const botonSub = (
    p0: PosicionDelMapa,
    kf: string | null | undefined,
    x: { clave: string; descripcion: string; nota: string | null; especificacion?: string | null },
    testid: string,
    i?: number,
  ) => {
    const ocupada = x.clave !== kf && yaOcupada(clavesElegidas, x.clave);
    /* «BATA» EN UNA CAMISA (Diego, 2026-10-26): el ERP llama «bata» al canesú
     * de la camisa («Logo lado izquierdo de la bata»). No se renombra el dato
     * del ERP; debajo va su especificación, que dice de qué prenda es
     * («CAMISA: BORDAR LOGOTIPO… EN LA BATA DE LA CAMISA»). */
    const aclaraBata =
      /\bBATA\b/i.test(x.descripcion) && x.especificacion ? x.especificacion : null;
    return (
      <button
        key={x.clave}
        type="button"
        role="radio"
        aria-checked={kf === x.clave}
        onClick={() => {
          const poner = () => {
            elegirEspecifica(p0, x.clave);
            setDesplegada(null);
          };
          /* Poco usada = se confirma dos veces (9-dic-2026); la lista sigue
           * abierta si se contesta «Cambiar posición». El texto no pasa por aquí. */
          if (x.clave === kf || (kf && renglon.elecciones[kf]?.modo === "texto")) poner();
          else conAlarma(x.clave, x.descripcion, poner);
        }}
        disabled={ocupada}
        title={ocupada ? MOTIVO_OCUPADA : undefined}
        data-testid={testid}
        data-clave={x.clave}
        data-fila={p0.nombre}
        data-rango={i != null ? i + 1 : undefined}
        data-ocupada={ocupada ? "si" : undefined}
        className="press estudio-especifica disabled:cursor-not-allowed disabled:opacity-60"
      >
        {i != null ? (
          <span className="estudio-especifica__rango" aria-hidden>
            {i + 1}
          </span>
        ) : (
          <span className="estudio-especifica__punto" aria-hidden />
        )}
        <span className="min-w-0 flex-1">
          <span className="estudio-especifica__texto">{x.descripcion}</span>
          {aclaraBata && (
            <span
              className="block text-[11px] leading-snug text-muted-foreground"
              data-testid="especificacion-del-erp"
            >
              {aclaraBata}
            </span>
          )}
          <span
            className={`estudio-especifica__marca${ocupada || x.nota ? " text-warning-foreground" : ""}`}
          >
            {ocupada ? "ya ocupada" : (x.nota ?? "")}
          </span>
        </span>
      </button>
    );
  };
  /** Las sub-posiciones que ofrece la parte, ya filtradas por TEXTO y por
   *  medida (las mismas que daba su «+ posiciones» de antes). */
  const subsDeLaFila = (
    p0: PosicionDelMapa,
  ): {
    clave: string;
    descripcion: string;
    usos: number | null;
    nota: string | null;
    especificacion: string | null;
  }[] => {
    const p = deLaFila(p0);
    const k = encendidaElegida(p);
    const e = k ? renglon.elecciones[k] : undefined;
    const logo = logoMedido(e?.arte?.anchoCm, e?.arte?.altoCm);
    const tallas = renglones.map((r) => r.talla);
    const cabe = (x: { clave: string }) =>
      x.clave === k || queCaben([x], logo, tallas, delErp.medidaEnTalla).length > 0;
    const deUna = <T extends { clave: string; descripcion: string }>(xs: readonly T[]) =>
      delTipoDeBordado(xs, e?.modo).filter(cabe);
    const norm = (x: { clave: string; descripcion: string }) => ({
      clave: x.clave,
      descripcion: x.descripcion,
      usos: (x as { usos?: number | null }).usos ?? null,
      nota: (x as { nota?: string | null }).nota || null,
      especificacion: (x as { especificacion?: string }).especificacion?.trim() || null,
    });
    if (p.nombre === "Espalda" && espalda) {
      const de = espalda.regiones.flatMap((r) => deUna(r.posiciones));
      if (de.length > 0) return de.map(norm);
    }
    const grupos = (p.grupos ?? []).map((g) => deUna(g.especificas)).filter((g) => g.length > 0);
    return (grupos.length > 1 ? grupos.flat() : deUna(p.especificas)).map(norm);
  };
  /** LA POSICIÓN PRINCIPAL DE LA ZONA (v44, Diego 2026-11-09: «soltar el logo
   *  en el lado derecho del pecho → Pecho derecho, la 1»). Sustituye a la
   *  «subposición más usada que quepa» del 2026-10-30, que con un logotipo
   *  grande caía en una subposición de otra altura (polo pecho izquierdo
   *  14 × 10 → «parte inferior izquierda»). UNA regla para soltar, tocar el
   *  punto, encender la fila, RENO y voz: `posicionPrincipal`
   *  (`lib/posicion-principal.ts`). `exacta`: el punto de puño o de espalda,
   *  que es UNA región del ERP. */
  /** Las posiciones de atrás SIN el cuello (el cuerpo de la espalda, una sola
   *  zona para quien atiende), o null si el ERP no dio regiones de atrás. */
  const posicionesDelCuerpoDeAtras = () => {
    if (!espalda) return null;
    const cuerpo = espalda.regiones
      .filter((r) => !/cuello/i.test(`${r.nombre} ${r.nombreErp}`))
      .flatMap((r) => r.posiciones);
    return cuerpo.length > 0 ? cuerpo : null;
  };
  const principalDeLaZona = (
    p0: PosicionDelMapa,
    exacta?: string | null,
    modo?: "imagen" | "texto" | null,
  ): PrincipalDeLaZona => {
    const p = deLaFila(p0);
    /* ESPALDA = «LOGOTIPO ESPALDA CENTRADO» (Diego, 2026-11-14, tercera vez).
     * Reproducido en producción con el ERP vivo: en la camisa la centrada
     * (0803R2) vive en la región «Bajo de la Bata», cuyo punto cae encima del
     * de «Bata» y no se pinta; soltar en la espalda caía en el punto de la Bata
     * y su principal (0803R1), nunca en la centrada. La espalda (sin el cuello)
     * es UNA zona: cualquier punto de atrás que no sea el cuello cae en la
     * centrada si la prenda la trae. */
    if (p0.nombre === "Espalda" && (modo ?? "imagen") !== "texto" && espalda) {
      const cuerpo = posicionesDelCuerpoDeAtras();
      if (cuerpo && (!exacta || cuerpo.some((x) => x.clave === exacta))) {
        const marcas0 = marcasPrincipalesCargadas(sku);
        const r = posicionPrincipal(
          cuerpo.map((x) => candidataDe(x, sku, marcas0, popularidad.usos)),
          {
            modo: "imagen",
            noDisponible: (c) => bloqueoDeParte({ ...p, clave: c })?.motivo ?? null,
          },
        );
        const centrada = (c: string | null) =>
          c != null && cuerpo.some((x) => x.clave === c && esEspaldaCentrado(x.descripcion));
        if (r.clave != null ? r.criterio === "espalda-centrado" : centrada(r.principal)) return r;
      }
    }
    const extra =
      exacta && p0.nombre === "Espalda" && espalda
        ? espalda.regiones.flatMap((r) => r.posiciones)
        : [];
    const marcas = marcasPrincipalesCargadas(sku);
    return posicionPrincipal(
      posicionesDeLaZona(p, sku, exacta, extra).map((x) =>
        candidataDe(x, sku, marcas, popularidad.usos),
      ),
      {
        modo: modo ?? "imagen",
        /* R4: «se recorta» u «ocupada» no se esquiva con una variante. */
        noDisponible: (c) => bloqueoDeParte({ ...p, clave: c })?.motivo ?? null,
      },
    );
  };
  const claveDeOmision = (p0: PosicionDelMapa, e?: Eleccion | null): string | null =>
    principalDeLaZona(p0, null, e?.modo).clave;
  /** La principal de la zona de un punto por su nombre de fila (o `null` si
   *  no es fila del mapa). */
  const principalDeLaZonaDe = (parte: string): PrincipalDeLaZona | null => {
    const p0 = mapa.find((x) => x.nombre === parte);
    return p0 ? principalDeLaZona(p0, null, logoActivo?.e?.modo) : null;
  };
  /** LA BOLSA ES SU PROPIO PUNTO (ola 24-nov, defecto de la camisa: el menú
   *  del pecho mezclaba renglones «Bolsa Derecho»). El NT dibuja un `Tile` por
   *  región `pvuRegionPrenda` (`UscImagenPrendaPosicion.cs:281-371`) y la camisa
   *  trae «Bolsa Izquierdo/Derecho» (82/83) aparte de «Arriba de la Bolsa»
   *  (78/79). Si la región de la bolsa no es la de la principal del pecho y su
   *  bordado cae en otro lugar de la foto, lleva punto propio
   *  (`Pecho …#<su más usada>`) con sólo sus renglones; el del pecho ya no los
   *  ofrece. Sin lugar propio en la foto, se quedan en el menú del pecho. */
  const puntosDeBolsa = (() => {
    if (subpaso !== "tamano" && subpaso !== "donde") return [];
    const fuera: {
      parte: string;
      nombre: string;
      enc: { xPct: number; yPct: number };
      clave: string;
      region: number;
      fila: string;
    }[] = [];
    for (const p0 of mapa) {
      if (!/^Pecho (derecho|izquierdo)$/.test(p0.nombre)) continue;
      const kp = claveDeOmision(p0);
      const rp = kp ? regionDeLaClave(kp, sku) : null;
      const qp = kp ? posicionDeClave(kp, sku) : null;
      const dp = qp ? dibujarEnSuFamilia(qp, sku) : null;
      if (!dp || dp.sinLugarEnElModelo || vistaDe(dp) !== vistaMostrada) continue;
      const ep = encuadreEnVista(dp, vistaMostrada);
      const filas = renglonesDelMenuDelPunto(subsDeLaFila(p0), popularidad.usos, sku);
      const regiones = new Map<number, (typeof filas)[number]>();
      for (const r of filas)
        if (
          r.region &&
          /^Bolsa\b/i.test(r.region.nombre) &&
          r.region.id !== rp &&
          !regiones.has(r.region.id)
        )
          regiones.set(r.region.id, r);
      for (const [id, r] of regiones) {
        if (!sirvePara("logo", r.descripcion)) continue;
        const q = posicionDeClave(r.clave, sku);
        const d = q ? dibujarEnSuFamilia(q, sku) : null;
        if (!d || d.sinLugarEnElModelo || vistaDe(d) !== vistaMostrada) continue;
        const enc = encuadreEnVista(d, vistaMostrada);
        if (Math.abs(enc.xPct - ep.xPct) < 4 && Math.abs(enc.yPct - ep.yPct) < 4) continue;
        fuera.push({
          parte: `${p0.nombre}#${r.clave}`,
          nombre: r.region!.nombre,
          enc,
          clave: r.clave,
          region: id,
          fila: p0.nombre,
        });
      }
    }
    return fuera;
  })();
  /** Las regiones del ERP que tienen punto propio de bolsa en esa fila. */
  const regionesDeBolsa = (nombre: string) =>
    new Set(puntosDeBolsa.filter((x) => x.fila === nombre).map((x) => x.region));
  /** ¿La clave cae en una región que tiene su propio punto de bolsa? */
  const enBolsaAparte = (nombre: string, clave: string) => {
    const rs = regionesDeBolsa(nombre);
    if (rs.size === 0) return false;
    const r = regionDeLaClave(clave, sku);
    return r != null && rs.has(r);
  };
  /** R6 (v44): el bordado enfocado está en una SUBposición de su región (la
   *  escogió alguien en el menú, o la dejó el error en un pedido abierto). No
   *  se cambia sola: se dice y se ofrece pasarlo a la principal en un toque. */
  const subposicionDe = (clave: string) => {
    const e = renglon.elecciones[clave];
    const p0 = filaDeClave(clave);
    if (!e || !p0 || estacionadas.has(clave)) return null;
    const r = principalDeLaZona(p0, clave, e.modo);
    if (!r.clave || r.clave === clave) return null;
    const zona = p0.grupos?.find((g) => g.especificas.some((x) => x.clave === clave))?.nombre;
    const nombreZona = zona && /^Pu.o/i.test(zona) ? zona : p0.nombre;
    return {
      principal: r.clave,
      zona: nombreZona,
      descripcion: posicionDeClave(clave, sku)?.descripcion ?? clave,
      maxCm: maxCmDeLaMedida(delErp.medidaDe(clave)),
      maxPrincipal: maxCmDeLaMedida(delErp.medidaDe(r.clave)),
    };
  };
  /** R4: la zona no tiene principal disponible. El logotipo no se mueve y una
   *  línea dice por qué, con el botón para ver las posiciones que sí hay. */
  const avisarSinPrincipal = (parte: string, zona: string, r: PrincipalDeLaZona) => {
    if (r.clave !== null) return;
    setSinPrincipal({ parte, zona, motivo: r.motivo });
  };

  /** EL CAJÓN NO ES UN LUGAR OCUPADO (Diego, 2026-10-26). Si `clave` guarda a
   *  OTRO logotipo «sin posición», se estaciona en otra clave libre del ERP
   *  (sigue sin posición) y `clave` queda vacía para lo que llega. `false` =
   *  no hay dónde estacionarlo: no se asigna, porque asignar nunca borra. */
  const desalojarCajon = (clave: string, tambienEvita: string | null = null): boolean => {
    if (!estacionadas.has(clave) || !renglon.elecciones[clave]) return true;
    const libre = cajonParaEstacionar(mapa.map(clavesDe), renglon.elecciones, [
      clave,
      tambienEvita,
    ]);
    if (!libre) return false;
    setEleccion(partida.id, renglon.sku, libre, {
      ...renglon.elecciones[clave]!,
      sinPosicion: true,
    });
    /* La clave queda vacía: `setEleccion` mezcla, y lo que el nuevo no trae
     * (descripción, decisiones) se quedaba del que se fue. */
    quitarPosicion(partida.id, renglon.sku, clave);
    moverDecisiones(partida.id, clave, libre);
    setMapas((m) => ({ ...m, [libre]: m[clave] ?? null }));
    setFondos((f) => ({ ...f, [libre]: f[clave] ?? null }));
    return true;
  };
  /** Encender una parte: se crea su elección con la posición de siempre (o la
   *  exacta que se eligió en «+posiciones») y queda enfocada. */
  /* LA ALARMA EN EL PASO OBLIGADO (9-dic-2026, cierre): todo camino que deja un
   * LOGOTIPO en una posición nueva termina aquí (`activar`) o en `moverA`:
   * soltar directo en un punto, la zona de una sola subposición, «+ posiciones»,
   * el interruptor de la fila, las zonas rápidas. Si la posición es poco usada
   * se confirma antes de escribir nada; lo ya confirmado (p. ej. en el menú del
   * punto) pasa derecho. Un TEXTO tomado no pasa por esta alarma, y una clave
   * que ya lleva algo tampoco (asignar nunca pisa: sólo se enfoca). */
  const activar = (
    p: PosicionDelMapa,
    claveExacta?: string,
    tomado: (typeof logotipos)[number] | null = logoActivo,
  ) => {
    const clave = claveExacta ?? principalDeLaZona(p, null, tomado?.e?.modo)?.clave ?? null;
    /* Sin clave exacta, la posición la puso la PANTALLA (la principal de la
     * zona): lo que la pantalla propone sola no se marca como raro, igual que
     * las 3 resaltadas del menú. La alarma queda para lo que la persona elige. */
    if (
      !clave ||
      !claveExacta ||
      tomado?.e?.modo === "texto" ||
      (!estacionadas.has(clave) && conContenido(renglon.elecciones[clave]))
    )
      return activarYa(p, claveExacta, tomado);
    conAlarma(clave, nombreParaAlarma(clave, p.nombre), () => activarYa(p, clave, tomado));
  };
  const activarYa = (
    p: PosicionDelMapa,
    claveExacta?: string,
    tomado: (typeof logotipos)[number] | null = logoActivo,
  ) => {
    /* Sin posición exacta, la PRINCIPAL de la zona (v44, C35). */
    const principal = claveExacta ? null : principalDeLaZona(p, null, tomado?.e?.modo);
    const clave = claveExacta ?? principal?.clave ?? null;
    if (!clave) return principal && avisarSinPrincipal(p.nombre, p.nombre, principal);
    setSinPrincipal(null);
    /* ASIGNAR NUNCA PISA (2026-10-16): si la clave ya lleva un logotipo o un
     * texto colocado, encender es enfocarla, nunca escribir encima. */
    if (!estacionadas.has(clave) && conContenido(renglon.elecciones[clave])) {
      return asignarEnEncendida(clave);
    }
    /* «TAL LOGOTIPO, EN TAL POSICIÓN» (2026-10-15): con un logotipo tocado en
     * 4.2, la posición nueva lo lleva. Si ese logotipo seguía en su cajón
     * «sin posición», se muda; si no, se copia (el mismo arte en dos
     * posiciones).
     * EL LOGOTIPO TOMADO SE QUEDA TOMADO (Diego, 2026-10-19, «no me deja
     * asignar un mismo logotipo a diferentes posiciones»): después de ponerlo
     * no se suelta, así el siguiente toque lo pone en otra posición más. Se
     * suelta con «Soltar» o tomando otro. */
    const g = tomado;
    /* De qué cajón sale: el del logotipo tomado o, sin logotipo tomado (p. ej.
     * el 4.1 fue un texto), el primero que espera. */
    const origen = g
      ? (g.posiciones.find((x) => estacionadas.has(x.clave))?.clave ?? null)
      : provisional;
    /* ASIGNAR NUNCA BORRA, TAMBIÉN AL MUDAR (Diego, 2026-10-26: «no me deja
     * arrastrar hacia pecho izquierdo» y el primer logotipo desaparecía). El
     * cajón del primer logotipo «sin posición» suele ser justo la clave de
     * Pecho izquierdo; mudar ahí el SEGUNDO escribía encima y lo borraba. El
     * que espera se estaciona antes en otra clave libre y sigue sin posición. */
    if (clave !== origen && !desalojarCajon(clave, origen)) return;
    if (origen && renglon.elecciones[origen]) {
      const e = renglon.elecciones[origen]!;
      /* Con posición elegida deja de estar estacionado. */
      setEleccion(partida.id, renglon.sku, clave, { ...e, sinPosicion: undefined });
      if (clave !== origen) {
        quitarPosicion(partida.id, renglon.sku, origen);
        moverDecisiones(partida.id, origen, clave);
        setMapas((m) => ({ ...m, [clave]: m[origen] ?? null }));
        setFondos((f) => ({ ...f, [clave]: f[origen] ?? null }));
      }
      setAlTamano((m) => ({ ...m, [clave]: true }));
      setEnfocada(clave);
      setVistaAMano(null);
      setAMano(null);
      setPulsoDeLente(Date.now());
      return;
    }
    /* ASIGNAR NUNCA BORRA (Diego, 2026-10-15 tarde): el cajón de OTRO
     * logotipo «sin posición» ya se estacionó en otra clave libre, arriba. */
    setEleccion(
      partida.id,
      renglon.sku,
      clave,
      g
        ? { ...g.e, sinPosicion: undefined }
        : { ...eleccionInicialDe(partida), sinPosicion: undefined },
    );
    if (g) setAlTamano((m) => ({ ...m, [clave]: true }));
    setEnfocada(clave);
    setVistaAMano(null);
    setAMano(null);
    /* ELEGIR DESDE EL MENÚ TAMBIÉN LLEVA A VERLA (Diego, 2026-10-26): la
     * prenda gira a la vista de la posición, se acerca y regresa sola, igual
     * que al soltar un logotipo arrastrado (`pulsoDeLente`). */
    setPulsoDeLente(Date.now());
  };
  /** Con un logotipo tocado, tocar una parte YA encendida con OTRO logotipo es
   *  enfocarla, no apagarla: nunca se borra lo que esa parte lleva. El
   *  logotipo tomado sigue tomado (2026-10-19). */
  const asignarEnEncendida = (k: string) => {
    setEnfocada(k);
    setVistaAMano(null);
    setAMano(null);
    setPulsoDeLente(Date.now());
  };
  /** ¿Esta clave lleva el logotipo tomado? Tocarla otra vez lo quita de ahí. */
  const llevaElTomado = (k: string | undefined) =>
    Boolean(k && logoActivo && logoActivo.posiciones.some((x) => x.clave === k));
  /** EL TOQUE DE UNA PARTE ENCENDIDA. ASIGNAR NUNCA BORRA (Diego,
   *  2026-10-16, bloqueado; e2e v43-asignar-no-borra): con un logotipo tomado,
   *  tocar una parte encendida —lleve ese logotipo u otro— sólo la enfoca. Para
   *  quitar, se suelta el logotipo (se vuelve a tocar, o «Soltar») y se toca la
   *  parte: sin logotipo tomado se apaga como siempre. */
  const tocarEncendida = (p: PosicionDelMapa, k: string) => {
    if (k === provisional) {
      soltarProvisional(k);
      return;
    }
    if (logoSel) return asignarEnEncendida(k);
    return desactivar(p);
  };
  /** Apagar una parte la quita del pedido, con la posición exacta que tuviera.
   *  Si era la enfocada, el foco pasa a la siguiente encendida. */
  /* «ESPALDA» ES UNA SOLA FILA (Diego, 2026-10-07): apagarla quita TODAS sus
   * posiciones de atrás (cuello, alta, baja, inferior…), no solo la primera. */
  const desactivar = (p: PosicionDelMapa) => {
    /* El cajón del 4.1 no es de esta parte: el logotipo «sin posición» que
     * espera ahí no se va al apagarla (2026-10-16: se iba con ella). */
    const quitadas = [...new Set(p.claves)]
      .filter((k) => renglon.elecciones[k] && !estacionadas.has(k))
      .map((k) => ({ clave: k, e: renglon.elecciones[k]! }));
    if (quitadas.length === 0) return;
    siNoSePierde(
      quitadas.map((q) => q.clave),
      () => apagar(p, quitadas),
      `Se quita de ${p.nombre.toLowerCase()}.`,
    );
  };
  const apagar = (p: PosicionDelMapa, quitadas: { clave: string; e: Eleccion }[]) => {
    for (const q of quitadas) quitarPosicion(partida.id, renglon.sku, q.clave);
    const conArte = quitadas.filter((q) => conContenido(q.e));
    setDeshacer(conArte.length ? { nombre: p.nombre, quitadas: conArte } : null);
    if (quitadas.some((q) => q.clave === enfocada)) {
      const fuera = new Set(quitadas.map((q) => q.clave));
      const resto = marcadas.filter((x) => !fuera.has(x.clave));
      const siguiente = resto[0]?.clave ?? POSICION_DEFAULT.clave;
      setEnfocada(siguiente);
      /* Quitar no saca del estudio (v100, comentario del servidor): si la
       * posición que recibe el foco ya lleva su bordado, se queda en el estudio
       * aunque en esta visita no haya pasado por «Tamaño» (2026-12-23). */
      const sigue = renglon.elecciones[siguiente];
      if (resto.length && sigue && conContenido(sigue))
        setAlTamano((m) => ({ ...m, [siguiente]: true }));
      /* Sin ningún bordado que quede, «Dónde va» con los puntos libres, no
       * «¿Qué logotipo lleva?». */ else if (
        !resto.some((x) => conContenido(renglon.elecciones[x.clave]))
      )
        setSeccion("donde");
    }
    setAMano(null);
  };
  /** Elegir la posición EXACTA de una parte (lo de «+posiciones»). Si la parte
   *  ya estaba encendida, lo que llevaba se muda a la posición nueva: cambiar
   *  de «lado izquierdo» a «lado izquierdo a 1 cm de la plaqueta» no borra el
   *  logotipo. */
  const elegirEspecifica = (p: PosicionDelMapa, clave: string) => {
    const k = encendidaElegida(p) ?? claveEncendida(p, renglon.elecciones);
    if (!k) return activar(p, clave);
    /* La posición exacta ya lleva OTRA elección (otro logotipo, o el del
     * cajón): no se muda nada encima. */
    if (clave !== k && renglon.elecciones[clave]) {
      return estacionadas.has(clave) ? undefined : asignarEnEncendida(clave);
    }
    /* CON UN LOGOTIPO TOCADO (2026-10-15 tarde) la posición exacta es para
     * ESE logotipo: si la parte lleva otro, no se muda ni se pisa (asignar
     * nunca borra); si sólo tiene el cajón del 4.1 de otro logotipo, el
     * tocado se coloca y el otro sigue esperando. */
    const g = logoSel ? logoActivo : null;
    if (g && !g.posiciones.some((x) => x.clave === k)) {
      if (estacionadas.has(k)) return activar(p, clave);
      return asignarEnEncendida(k);
    }
    /* Tocar una posición exacta de la parte donde está el cajón del 4.1 es
     * elegirla: el logotipo deja de estar «sin posición». */
    if (estacionadas.has(k)) {
      if (!soltarProvisional(k)) return;
      setAlTamano((m) => ({ ...m, [clave]: true }));
    }
    if (k === clave) return;
    const e = renglon.elecciones[k]!;
    setEleccion(partida.id, renglon.sku, clave, { ...e, sinPosicion: undefined });
    quitarPosicion(partida.id, renglon.sku, k);
    moverDecisiones(partida.id, k, clave);
    setMapas((m) => ({ ...m, [clave]: m[k] ?? null }));
    setFondos((f) => ({ ...f, [clave]: f[k] ?? null }));
    setEnfocada(clave);
    setPulsoDeLente(Date.now());
  };
  const enfocar = (clave: string) => {
    setEnfocada(clave);
    setAMano(null);
  };
  /** Tocar (o clic derecho) un bordado SOBRE LA PRENDA del estudio lo enfoca SIN
   *  sacar del estudio (24-nov, e2e v73): el «Logotipo» de la tira apaga
   *  `alTamano` de la posición que estaba enfocada, y al volver a tocarla en la
   *  prenda `primerPendiente` regresaba a 4.1 («Arreglo del logotipo»). Un logo
   *  sin contestar sigue pidiendo 4.1 (`contestado3`). */
  const enfocarEnLaPrenda = (clave: string) => {
    enfocar(clave);
    if (enEstudio) setAlTamano((m) => (m[clave] ? m : { ...m, [clave]: true }));
  };
  /** La «×» sobre un bordado de la prenda (Estudio de bordado, Diego
   *  2026-10-20): quita ESA posición con la misma regla que apagar su parte —
   *  pregunta si se pierde un logotipo subido y ofrece «Deshacer». */
  const quitarDeLaPrenda = (clave: string) => {
    const e = renglon.elecciones[clave];
    if (!e) return;
    const nombre =
      marcadas.find((x) => x.clave === clave)?.nombre ?? filaDeClave(clave)?.nombre ?? "";
    siNoSePierde(
      [clave],
      () => apagar({ nombre } as PosicionDelMapa, [{ clave, e }]),
      `Se quita de ${nombre.toLowerCase()}.`,
    );
  };

  /* ── OTRO LOGOTIPO EN LA MISMA PRENDA (Diego, 2026-10-07) ────────────────
   * Cada posición ya guarda su propio arte completo (`Eleccion`), y todo lo de
   * abajo —digitalización, alta al NT, PDF— agrupa por huella del arte. Un
   * logotipo nuevo es una posición más del catálogo con OTRO arte: no hay
   * biblioteca aparte. Tope: 3 logotipos distintos por prenda. */
  const logotipos = (() => {
    const grupos = new Map<
      string,
      { huella: string; e: Eleccion; posiciones: { clave: string; nombre: string }[] }
    >();
    for (const p of marcadas) {
      const e = renglon.elecciones[p.clave];
      if (!e || e.modo !== "imagen" || !e.logo) continue;
      /* El arte del cliente se distingue por el arte, no por su clave: todos
       * llevan el centinela `ARTE-CLIENTE` (igual que `digitalizacion.ts`). */
      const huella = e.arteDelCliente ? `arte:${e.logoNombre}` : e.logo;
      const g = grupos.get(huella) ?? { huella, e, posiciones: [] };
      g.posiciones.push({ clave: p.clave, nombre: p.nombre });
      grupos.set(huella, g);
    }
    /* LA TIRA NO SE REACOMODA AL ASIGNAR (producción, 2026-10-27; e2e v71).
     * `marcadas` va en el orden de las partes de la prenda, así que poner un
     * logotipo en Pecho izquierdo lo cambiaba de lugar en la tira —y con él su
     * nombre «Arte del cliente · N»—: quien atiende tocaba el 1, lo ponía, y
     * veía al 1 «sin posición» y al 2 «en Pecho izquierdo», tomado. El orden
     * es el de llegada: cada logotipo conserva su lugar y su número. */
    const orden = ordenDeLlegada.current;
    /* LA IMAGEN QUE MEJORA NO CAMBIA EL NÚMERO (2026-12-28, e2e v58 a 1920).
     * La huella del arte del cliente es su imagen, y la imagen se reemplaza
     * cuando llega la versión mejorada (HD, recorte aplicado). La huella nueva
     * se iba al final: si el 1 mejoraba después de subir el 2, el 1 pasaba a
     * ser «· 2». Ahora la huella nueva toma el lugar de la que dejó de estar en
     * esas mismas posiciones: es el mismo logotipo. */
    const vistas = clavesDeLaHuella.current;
    for (const [h, g] of grupos) {
      if (orden.includes(h)) continue;
      const claves = new Set(g.posiciones.map((x) => x.clave));
      const i = orden.findIndex(
        (o) => !grupos.has(o) && (vistas.get(o) ?? []).some((c) => claves.has(c)),
      );
      if (i >= 0) {
        huellaQueMejoro.current.set(orden[i]!, h);
        orden[i] = h;
      } else orden.push(h);
    }
    for (const [h, g] of grupos)
      vistas.set(
        h,
        g.posiciones.map((x) => x.clave),
      );
    /* Sin acumular imágenes viejas: sólo lo que sigue en el orden. */
    for (const h of [...vistas.keys()]) if (!orden.includes(h)) vistas.delete(h);
    return [...grupos.values()].sort((a, b) => orden.indexOf(a.huella) - orden.indexOf(b.huella));
  })();
  /* EL BANCO DEL PEDIDO (Diego, 2026-10-23; `banco-de-logotipos.ts`). La
   * bandeja es la misma para todas las prendas: los logotipos que viven en
   * OTRAS prendas y aún no en ésta también se arrastran a sus puntos. El tope
   * (10) cuenta los logotipos distintos de TODO el pedido. */
  const banco = bancoDelPedido(partidasDelPedido);
  const bancoAjeno = banco
    .filter((b) => !logotipos.some((g) => g.huella === b.huella))
    .map((b) => ({
      huella: b.huella,
      e: { ...b.e, sinPosicion: undefined } as Eleccion,
      posiciones: [] as { clave: string; nombre: string }[],
    }));
  /* EL TEXTO QUE ESPERA POSICIÓN TAMBIÉN VA EN LA TIRA (Diego, 2026-11-16: «no
   * me deja asignar el texto que acabo de generar, no puedo arrastrarlo ni
   * verlo»). El texto nace en el cajón «sin posición», igual que un logotipo
   * nuevo; estacionado no se pinta en la prenda, y la tira sólo juntaba
   * logotipos: no quedaba nada que tocar ni arrastrar. Se toma y se suelta con
   * la misma regla que un logotipo (`ponerEnParte`); puesto, sale de aquí. */
  const textosEsperando = Object.entries(renglon.elecciones).flatMap(([clave, e]) =>
    e && estacionadas.has(clave) && e.modo === "texto" && e.texto.texto.trim()
      ? [{ huella: `texto:${clave}`, e, posiciones: [{ clave, nombre: "" }] }]
      : [],
  );
  const caben = banco.length < MAX_LOGOTIPOS_POR_PEDIDO;
  /** El logotipo listo para asignar en 4.2: el tocado, o el único que hay. */
  const logoActivo =
    logotipos.find((g) => g.huella === logoSel) ??
    bancoAjeno.find((g) => g.huella === logoSel) ??
    textosEsperando.find((g) => g.huella === logoSel) ??
    (logotipos.length === 1
      ? logotipos[0]!
      : (logotipos.find((g) => g.posiciones.some((x) => estacionadas.has(x.clave))) ?? null));
  /* «AGREGAR OTRO LOGOTIPO» SIN PREGUNTAR LA POSICIÓN (Diego, 2026-10-19: «que no
   * me pregunte la posición; eso se deberá especificar después»). El logotipo
   * nuevo nace en un cajón libre del ERP marcado `sinPosicion`, igual que el
   * del 4.1, y su lugar se elige en 4.2. El cierre ya bloquea uno sin posición
   * (`logo-sin-posicion.ts`). Sin cajón libre, no se agrega. */
  /** La fila de «Dónde va» a la que pertenece una clave (para soltar sobre un
   *  bordado ya puesto en la prenda). */
  const filaDeClave = (clave: string) =>
    mapa.find((x) => deLaFila(x).claves.includes(clave) || clavesDe(x).includes(clave));
  /** TOCAR O SOLTAR SOBRE UNA PARTE CON UN LOGOTIPO (2026-10-19): la misma
   *  regla que el interruptor de su fila. `g0` es el logotipo arrastrado (el
   *  estado de «tomado» todavía no llegó cuando se suelta). */
  const ponerEnParte = (
    parte: string,
    g0: (typeof logotipos)[number] | null = logoActivo,
    /** Una subposición escogida a propósito (menú del punto) no se redirige. */
    literal = false,
  ) => {
    /* «Espalda#<clave>»: uno de los 3 puntos de espalda (2026-10-23) lleva
     * su posición exacta del ERP. */
    setZonasPara(null);
    const [nombre, exacta] = parte.split("#") as [string, string | undefined];
    const p0 = mapa.find((x) => x.nombre === nombre);
    if (!p0) return;
    /* El texto tomado va a una clave de texto del pecho; no pisa el logotipo. */
    if (g0 && g0.e.modo === "texto")
      return colocarTextoEnZona(nombre, g0.e, g0.posiciones[0]?.clave ?? null, exacta);
    const p1 = deLaFila(p0);
    /* MANGA Y PUÑO SON DOS LUGARES (Diego, 2026-10-23). El puño vive en el
     * «+posiciones» de su manga, pero el hombro y la muñeca son posiciones
     * distintas: soltar en el punto del puño lo pone en el puño aunque la
     * manga ya lleve logotipo, y viceversa. Cada punto mira sólo sus claves. */
    const delPuno = new Set(
      p1.grupos?.find((g) => /^Pu.o/i.test(g.nombre))?.especificas.map((x) => x.clave) ?? [],
    );
    let p =
      delPuno.size === 0
        ? p1
        : exacta && delPuno.has(exacta)
          ? { ...p1, claves: p1.claves.filter((c) => delPuno.has(c)) }
          : { ...p1, claves: p1.claves.filter((c) => !delPuno.has(c)) };
    /* La bolsa con punto propio mira sólo sus claves; el pecho, las demás. */
    const enBolsa = exacta != null && enBolsaAparte(nombre, exacta);
    if (regionesDeBolsa(nombre).size > 0)
      p = {
        ...p,
        claves: p.claves.filter((c) =>
          enBolsa
            ? regionDeLaClave(c, sku) === regionDeLaClave(exacta!, sku)
            : !enBolsaAparte(nombre, c),
        ),
      };
    /* El texto de la zona no la ocupa para un logotipo (2026-11-23). */
    const k = p.claves.find(
      (c) =>
        renglon.elecciones[c] && !estacionadas.has(c) && renglon.elecciones[c]!.modo !== "texto",
    );
    if (!k) {
      /* El punto de puño o de espalda ya trae SU principal (`Fila#clave`). */
      if (exacta) {
        /* Espalda: el destino del punto (la centrada, si la prenda la trae). */
        const destino = literal ? exacta : (puntoDeParte(parte)?.destino ?? exacta);
        if (bloqueoDeParte({ ...p1, clave: destino })) return;
        return activar(p1, destino, g0);
      }
      const r = principalDeLaZona(p0, null, g0?.e?.modo);
      if (!r.clave) return avisarSinPrincipal(parte, nombre, r);
      return activar(p1, r.clave, g0);
    }
    /* MARCADA PERO VACÍA (Diego, 2026-10-24: «no me deja arrastrar un logotipo
     * hacia pecho izquierdo»): la parte estaba encendida sin logotipo y sólo se
     * enfocaba. Ahora recibe el logotipo tomado; conserva su tamaño. Asignar
     * sigue sin pisar: una parte con logotipo o texto sólo se enfoca. */
    const actual = renglon.elecciones[k];
    const conAlgo: boolean = conContenido(actual);
    if (g0 && actual && !conAlgo) {
      setEleccion(partida.id, renglon.sku, k, {
        ...g0.e,
        tamano: actual.tamano ?? g0.e.tamano,
        sinPosicion: undefined,
      });
      setAlTamano((m) => ({ ...m, [k]: true }));
    }
    /* Ya lleva algo: si es ese logotipo, se enfoca; si es otro, también
     * (asignar nunca pisa). */
    return asignarEnEncendida(k);
  };
  /** LAS ACCIONES DE UN BORDADO PUESTO (clic derecho, Diego 2026-10-20). Las usa
   *  el menú del bordado (textos) y, al final, el menú de las 6 más usadas que
   *  abre un logotipo puesto (2026-11-24). */
  const cerrarMenus = () => {
    setMenuCtx(null);
    setMenuPunto(null);
    setMenuLupa(null);
  };
  /** El renglón «Lupa» al pie de cada menú del clic derecho del estudio. */
  const renglonDeLupa = (
    <div className="estudio-ctx__pie">
      <InterruptorDeLupa
        encendida={lupaEncendida}
        onAlternar={() => {
          alternarLupa();
          cerrarMenus();
        }}
      />
    </div>
  );
  const accionesDelBordado = (clave: string, nombre: string, foco: boolean) => {
    const e = renglon.elecciones[clave];
    if (!e) return null;
    return (
      <>
        <button
          type="button"
          role="menuitem"
          autoFocus={foco}
          data-testid="ctx-ajustar"
          onClick={() => {
            cerrarMenus();
            abrirTamanoEn(clave);
          }}
        >
          <Ruler className="size-4" aria-hidden />
          Tamaño y ajustes
        </button>
        <button
          type="button"
          role="menuitem"
          data-testid="ctx-mover"
          onClick={() => {
            cerrarMenus();
            moverLogotipoDesde(clave);
          }}
        >
          <MapPin className="size-4" aria-hidden />
          Cambiar posición
        </button>
        {/* LOGOTIPO + TEXTO EN EL MISMO PECHO (R6, 2026-11-23): la zona
         * ofrece sus posiciones de texto; elegir una agrega el texto y el
         * logotipo se queda. Sólo pecho izquierdo/derecho (R5). */}
        {e.modo === "imagen" &&
          (() => {
            const zona = filaDeClave(clave)?.nombre ?? "";
            const libres = (textoDeLaZona(zona) ?? []).filter(
              (o) => !renglon.elecciones[o.clave] || estacionadas.has(o.clave),
            );
            const sinLugar = repartoDeLaPrenda.usados >= MAX_RENGLONES_POR_PRENDA;
            return libres.map((o) => (
              <button
                key={`ctx-texto-${o.clave}`}
                type="button"
                role="menuitem"
                disabled={sinLugar}
                title={sinLugar ? "Ya van 3 de 3 renglones en esta prenda" : undefined}
                data-testid="ctx-agregar-texto"
                data-clave={o.clave}
                data-relacion={o.relacionConLogo}
                onClick={() => {
                  cerrarMenus();
                  conAlarma(o.clave, `Texto ${etiquetaDeTexto(o).split(" · ")[1] ?? ""}`, () =>
                    agregarTextoEn(zona, o.clave),
                  );
                }}
              >
                <PenLine className="size-4" aria-hidden />+ Texto{" "}
                {etiquetaDeTexto(o).split(" · ")[1] ?? ""}
                <small className="ml-1 text-muted-foreground">
                  {o.textosDeLaPosicion === 2 ? "2 renglones" : "1 renglón"}
                </small>
              </button>
            ));
          })()}
        {e.arteDelCliente && (
          <button
            type="button"
            role="menuitem"
            data-testid="ctx-editar-logotipo"
            onClick={() => {
              cerrarMenus();
              editarLogotipoEn(clave);
            }}
          >
            <Crop className="size-4" aria-hidden />
            Editar logotipo
          </button>
        )}
        {e.arteDelCliente && (
          <button
            type="button"
            role="menuitem"
            data-testid="ctx-reemplazar"
            onClick={() => {
              cerrarMenus();
              reemplazarArchivoEn(clave);
            }}
          >
            <PenLine className="size-4" aria-hidden />
            Reemplazar archivo
          </button>
        )}
        <button
          type="button"
          role="menuitem"
          data-testid="quitar-en-la-prenda"
          className="estudio-ctx__quitar"
          onClick={() => {
            cerrarMenus();
            quitarDeLaPrenda(clave);
          }}
        >
          <X className="size-4" aria-hidden />
          Quitar de {nombre.toLowerCase()}
        </button>
      </>
    );
  };
  /** EL MENÚ DEL PUNTO VERDE (Diego, 2026-10-26). Las subposiciones salen de
   *  `subsDeLaFila`, la MISMA fuente que «Más posiciones» del estudio (prenda,
   *  tipo de bordado y medida en la talla); un punto con posición exacta
   *  («Espalda#…», el puño) es una sola región del ERP, como el `Tile` del PV
   *  (`UscImagenPrendaPosicion.cs:281-371`). Ver `lib/menu-del-punto.ts`. */
  const renglonesDelPunto = (parte: string) => {
    const [nombre, exacta] = parte.split("#") as [string, string | undefined];
    const p0 = mapa.find((x) => x.nombre === nombre);
    if (!p0) return [];
    const region = exacta ? regionDeLaClave(exacta, sku) : null;
    let subs = subsDeLaFila(p0);
    /* El punto de la manga no ofrece el puño: el puño tiene su punto propio. */
    if (!exacta && puntosDePuno.some((x) => x.parte.startsWith(`${nombre}#`))) {
      const delPuno = new Set(
        deLaFila(p0)
          .grupos?.find((g) => /^Pu.o/i.test(g.nombre))
          ?.especificas.map((x) => x.clave) ?? [],
      );
      subs = subs.filter((x) => !delPuno.has(x.clave));
    }
    /* La bolsa con punto propio sale del menú del pecho. */
    if (!exacta) subs = subs.filter((x) => !enBolsaAparte(nombre, x.clave));
    return renglonesDelMenuDelPunto(subs, popularidad.usos, sku, region);
  };
  /** LOGO O TEXTO DECIDE LOS PUNTOS (Diego, 2026-11-24; `UscImagenPrendaPosicion.cs:295-309,
   *  355-357`): lo que se asigna es texto si el tomado es un texto; si no, logotipo. */
  const modoDeLosPuntos: ModoDelPunto = logoActivo?.e?.modo === "texto" ? "texto" : "logo";
  /** ¿Este punto tiene ≥1 posición para lo que se asigna? Con texto: las de
   *  texto del pecho (R5, `textoDeLaZona`); con logotipo: alguna de su región
   *  que no sea de «TEXTO» (`sirvePara`, `lib/puntos-por-region.ts`). Si no,
   *  el punto no se dibuja, como en el NT. */
  const puntoAdmite = (parte: string, modo: ModoDelPunto = modoDeLosPuntos) => {
    if (modo === "texto")
      return (
        !puntosDeBolsa.some((x) => x.parte === parte) && (textoDeLaZona(parte) ?? []).length > 0
      );
    const [nombre, exacta] = parte.split("#") as [string, string | undefined];
    if (exacta) return sirvePara("logo", posicionDeClave(exacta, sku)?.descripcion ?? "");
    const p0 = mapa.find((x) => x.nombre === nombre);
    if (!p0) return false;
    const p = deLaFila(p0);
    return [...p.especificas, ...(p.grupos ?? []).flatMap((g) => g.especificas)].some((x) =>
      sirvePara("logo", x.descripcion),
    );
  };
  /** Dónde se ancla un menú abierto con el dedo: a un lado de la marca o del
   *  punto, no debajo de la mano. */
  const alLadoDe = (el: Element) => {
    const r = el.getBoundingClientRect();
    return { x: r.right + 6, y: r.top };
  };
  type ManejadoresDePuntero = {
    onPointerDown: (ev: PunteroReact<HTMLElement>) => void;
    onPointerMove: (ev: PunteroReact<HTMLElement>) => void;
    onPointerUp: (ev: PunteroReact<HTMLElement>) => void;
    onPointerCancel: (ev: PunteroReact<HTMLElement>) => void;
  };
  /** Suma la presión larga a los manejadores de arrastre de un bordado puesto:
   *  o se arrastra o se mantiene, nunca los dos. */
  const conPresionLarga = <M extends ManejadoresDePuntero>(
    m: M,
    alMantener: ((el: HTMLElement) => void) | null,
    tolerancia?: number,
  ): M =>
    alMantener
      ? {
          ...m,
          onPointerDown: (ev: PunteroReact<HTMLElement>) => {
            const el = ev.currentTarget;
            if (ev.isPrimary)
              presion.alBajar(ev, () => alMantener(el), tolerancia != null ? { tolerancia } : {});
            m.onPointerDown(ev);
          },
          onPointerMove: (ev: PunteroReact<HTMLElement>) => {
            presion.alMover(ev);
            m.onPointerMove(ev);
          },
          onPointerUp: (ev: PunteroReact<HTMLElement>) => {
            presion.alSoltar();
            m.onPointerUp(ev);
          },
          onPointerCancel: (ev: PunteroReact<HTMLElement>) => {
            presion.alSoltar();
            m.onPointerCancel(ev);
          },
        }
      : m;
  const abrirMenuDelPunto = (
    parte: string,
    nombre: string,
    x: number,
    y: number,
    desde?: string,
  ) => {
    setMenuCtx(null);
    setMenuLupa(null);
    setMenuTodas(false);
    setMenuPunto({ parte, nombre, x, y, desde });
  };
  /** Escoger un renglón: el bordado queda en ESA subposición y el punto se
   *  mueve (`posicionDeClave` → `conLaEspecifica` / `desplazamientoDeLaPosicion`),
   *  como `TileMenuItemClick` (`UscLogotipoEdit.cs:680-690`). */
  const elegirDelMenuDelPunto = (parte: string, clave: string) => {
    setMenuPunto(null);
    const [nombre, exacta] = parte.split("#") as [string, string | undefined];
    const p0 = mapa.find((x) => x.nombre === nombre);
    if (!p0) return;
    /* Un punto de UNA región (espalda, puño) lo resuelve `ponerEnParte`, que ya
     * separa manga y puño; la parte encendida muda su bordado. */
    if (!exacta && encendidaElegida(deLaFila(p0))) return elegirEspecifica(deLaFila(p0), clave);
    ponerEnParte(`${nombre}#${clave}`, logoActivo, true);
    setSeccion("donde");
  };
  /** ¿Cuántas subposiciones de LOGOTIPO libres tiene esa zona? Con más de una,
   *  soltar pregunta cuál (Diego, 2026-11-25 noche). */
  const logoLibresDelPunto = (parte: string, desde: string | null = null) =>
    renglonesDelPunto(parte).filter(
      (r) =>
        r.clave !== desde &&
        (!conContenido(renglon.elecciones[r.clave]) || estacionadas.has(r.clave)),
    );
  /** «CAMBIAR POSICIÓN EXACTA» del panel (2026-12-01): abre el MISMO menú
   *  («¿En cuál posición exacta?») con la actual marcada; elegir otra la mueve
   *  (`moverA`). Desde el 2-dic soltar vuelve a preguntar (`preguntarAlSoltar`). */
  const exactaPorCambiar = (clave: string) => {
    const e = renglon.elecciones[clave];
    if (!clave || e?.modo !== "imagen" || estacionadas.has(clave)) return null;
    const zona = filaDeClave(clave)?.nombre;
    if (!zona || logoLibresDelPunto(zona, clave).length === 0) return null;
    return { clave, zona };
  };
  const abrirCambiarExacta = (clave: string, x: number, y: number) => {
    const ex = exactaPorCambiar(clave);
    if (!ex) return;
    const { zona } = ex;
    setSinPrincipal(null);
    setMenuCtx(null);
    setMenuLupa(null);
    setMenuTodas(false);
    setMenuPunto({ parte: zona, nombre: zona, x, y, desde: clave, soltado: "logo" });
  };
  /** SOLTAR = PREGUNTAR LA POSICIÓN EXACTA (Diego, 2026-12-02; vuelve la regla
   *  del 25-nov y sustituye «soltar pone sola la principal» del 1-dic). En una
   *  zona sin logotipo con varias subposiciones de logotipo, el menú del punto
   *  (las 6 más usadas, DEFINIDO 24-nov) se abre donde cayó el dedo. «Cambiar
   *  posición exacta» del panel sigue para cambiarla después. */
  const preguntarAlSoltar = (
    parte: string,
    al: { x: number; y: number } | undefined,
    desde: string | null = null,
  ) => {
    const [nombre, exacta] = parte.split("#") as [string, string | undefined];
    if (!al || logoEnParte(parte) || soloTextoEnParte(parte)) return false;
    /* SIEMPRE QUE SE MUEVE, SE PREGUNTA LA POSICIÓN EXACTA (Diego, 2026-12-28,
     * comentario 10: «SIEMPRE que se mueva un texto, bordado, logo o lo que sea a
     * otra posición, preguntar exactamente qué posición»). Un bordado YA PUESTO
     * (`desde`) que se suelta en otra zona abre el menú de posiciones aunque haya
     * una sola libre o se haya soltado sobre un punto exacto. Desde la bandeja
     * (logotipo nuevo) sigue como antes: pregunta con dos o más libres. */
    const libres = logoLibresDelPunto(parte, desde);
    if (desde ? libres.length < 1 : exacta || libres.length < 2) return false;
    setSinPrincipal(null);
    setMenuCtx(null);
    setMenuLupa(null);
    setMenuTodas(false);
    setMenuPunto({ parte, nombre, x: al.x, y: al.y, desde: desde ?? undefined, soltado: "logo" });
    return true;
  };
  const soltarLogotipoEn = (huella: string, parte: string, x?: number, y?: number) => {
    const al = x != null && y != null ? { x, y } : undefined;
    setZonasPara(null);
    const g =
      logotipos.find((x) => x.huella === huella) ??
      bancoAjeno.find((x) => x.huella === huella) ??
      textosEsperando.find((x) => x.huella === huella) ??
      null;
    setLogoSel(huella);
    /* Un TEXTO arrastrado no reemplaza al logotipo de la zona (2026-11-23):
     * entra en una clave de texto libre de ese pecho; fuera del pecho, no. */
    if (g && g.e.modo === "texto") {
      const [nombre, exacta] = parte.split("#") as [string, string | undefined];
      return colocarTextoEnZona(nombre, g.e, g.posiciones[0]?.clave ?? null, exacta, al);
    }
    if (g && preguntarAlSoltar(parte, al)) return;
    /* LA REGLA DEL ARRASTRE DESDE LA BANDEJA (Diego, 2026-10-23):
     *  - a un punto LIBRE: AGREGA esa posición, aunque el mismo logotipo ya
     *    esté en otro punto de la prenda (o de la misma fila, p. ej. espalda);
     *  - a un punto OCUPADO: REEMPLAZA el logotipo del destino.
     * (Mover uno ya puesto es `moverAlPunto`: muda o intercambia.) */
    const q = puntoDeParte(parte);
    /* D2: en un pecho con sólo texto el logotipo se AGREGA, no reemplaza. */
    if (g && q && soloTextoEnParte(parte)) {
      const c = claveDeLogoLibre(parte);
      const p0 = filaDeClave(c ?? "") ?? mapa.find((x) => x.nombre === parte.split("#")[0]);
      setPulsoDeLente(Date.now());
      if (c && p0 && !bloqueoDeParte({ ...deLaFila(p0), clave: c }))
        return activar(deLaFila(p0), c, g);
      return;
    }
    const otra = q ? logoEnParte(parte) : null;
    /* La lente se acerca a donde cayó (y regresa sola, ver `pulsoDeLente`). */
    setPulsoDeLente(Date.now());
    if (g && otra) {
      if (!g.posiciones.some((x) => x.clave === otra))
        setEleccion(partida.id, renglon.sku, otra, { ...g.e, sinPosicion: undefined });
      setAlTamano((m) => ({ ...m, [otra]: true }));
      setEnfocada(otra);
      setVistaAMano(null);
      setAMano(null);
      return;
    }
    const [nombre, exacta] = parte.split("#") as [string, string | undefined];
    const p0 = exacta && q ? mapa.find((x) => x.nombre === nombre) : undefined;
    if (p0 && exacta) {
      const p1 = deLaFila(p0);
      /* El destino del punto, no su clave (Diego, 2026-11-14): en la espalda el
       * fantasma ya mostraba la centrada y el logotipo caía en la del punto. */
      const destino = q?.destino ?? exacta;
      if (!bloqueoDeParte({ ...p1, clave: destino })) return activar(p1, destino, g);
    }
    ponerEnParte(parte, g);
    /* El foco (y con él la vista y el acercamiento) se queda donde se soltó. */
    const destino = q ? (puestaEnParte(parte) ?? q.destino) : null;
    if (destino) window.setTimeout(() => setEnfocada(destino), 0);
  };
  /** «AGREGAR OTRO» / «SUBIR NUEVO BORDADO» YA CONTESTAN LA COMPUERTA (2026-11-14):
   *  el botón dice «logotipo», así que la posición nueva entra como Logotipo y
   *  el QR que sigue escuchando (DEFINIDO 2026-10-26) no queda tapado por
   *  «Logotipo · Texto». Es la misma elección del tap 3, hecha con ese botón. */
  const marcarComoLogotipo = (clave: string) =>
    setQueVaElegido((m) => ({ ...m, [`${partida.id}:${renglon?.sku ?? ""}:${clave}`]: true }));
  const agregarOtroLogotipo = (contestada = true) => {
    const libre = cajonParaEstacionar(mapa.map(clavesDe), renglon.elecciones);
    if (!libre) return;
    if (contestada) marcarComoLogotipo(libre);
    if (mismoLogo) {
      setMismoLogo(false);
      setAvisoMismoLogo(true);
    }
    antesDeOtro.current = { clave: libre, enfocada };
    setEleccion(partida.id, renglon.sku, libre, {
      ...eleccionInicialDe(partida),
      sinPosicion: true,
    });
    setVistaAMano(null);
    setLogoSel(null);
    abrirLogotipoEn(libre);
  };
  /* CERRAR EL QR SIN MANDAR NADA NO DEJA UN CAJÓN VACÍO (Diego, 2026-10-26).
   * «Agregar otro» crea un cajón «sin posición»; si el código se cierra sin
   * que llegue nada, ese cajón vacío bloqueaba «Siguiente: dónde va» («Elige
   * al menos un logotipo…»). Se quita y se regresa a donde se estaba. Dentro
   * de la ventana de «Subir nuevo bordado» lo hace `cerrarVentanaLogo`. */
  const cancelarOtroLogotipo = () => {
    if (ventanaLogo) return cerrarVentanaLogo();
    const antes = antesDeOtro.current;
    antesDeOtro.current = null;
    if (!antes || antes.clave !== enfocada) return;
    const e = renglon.elecciones[antes.clave];
    if (e && conContenido(e)) return;
    if (e) quitarPosicion(partida.id, renglon.sku, antes.clave);
    abrirLogotipoEn(antes.enfocada);
  };
  /** Coloca SOLO cada logotipo que sigue «sin posición» en la primera parte
   *  libre que se puede pedir (orden de importancia de las filas). Lo usan la
   *  pestaña «Tamaño y ajustes» y «Generar» (por el evento de abajo). */
  function colocarLosQueEsperan() {
    if (!renglon || estacionadas.size === 0) return;
    const usadas = new Set(
      Object.keys(renglon.elecciones).filter(
        (c) => !estacionadas.has(c) && conContenido(renglon.elecciones[c]),
      ),
    );
    const filas = [...mapa].sort((a, b) => lugarDeLaFila(a.nombre) - lugarDeLaFila(b.nombre));
    const puestas: string[] = [];
    for (const origen of estacionadas) {
      const e = renglon.elecciones[origen];
      if (!e) continue;
      /* La clave que esa fila le ofrece a este modo (TEXTO sólo a textos). */
      const claveDe = (p0: PosicionDelMapa): string | null => {
        const p = deLaFila(p0);
        if (encendidaElegida(p) || bloqueoDeParte(p)) return null;
        const ofrecidas =
          p.especificas.length > 0
            ? delTipoDeBordado(p.especificas, e.modo).map((x) => x.clave)
            : [p.clave];
        return ofrecidas.find((c) => c && !usadas.has(c) && c !== origen) ?? null;
      };
      const fila = filas.find((p0) => claveDe(p0) !== null);
      /* Sin parte libre se queda en su cajón, que ya es una posición del ERP. */
      const destino = (fila && claveDe(fila)) || origen;
      usadas.add(destino);
      setEleccion(partida.id, renglon.sku, destino, { ...e, sinPosicion: undefined });
      if (destino !== origen) {
        quitarPosicion(partida.id, renglon.sku, origen);
        moverDecisiones(partida.id, origen, destino);
        setMapas((m) => ({ ...m, [destino]: m[origen] ?? null }));
        setFondos((f) => ({ ...f, [destino]: f[origen] ?? null }));
      }
      setAlTamano((m) => ({ ...m, [destino]: true }));
      puestas.push(`${nombreDelLogotipo(e)} en ${fila?.nombre ?? "su posición del ERP"}`);
    }
    if (puestas.length > 0)
      setColocadosSolos(
        `Coloqué ${puestas.join(" y ")}; si va en otro lado, cámbialo en «Posición».`,
      );
  }
  colocarRef.current = colocarLosQueEsperan;
  const yaGenerado = Object.values(renglon.elecciones).some((e) => e?.generado);
  /** Las filas de «¿Dónde va?» para el selector: libres primero. */
  const filasDelSelector = mapa
    .map((p) => {
      const k = claveEncendida(deLaFila(p), renglon.elecciones);
      const e = k ? renglon.elecciones[k] : undefined;
      return {
        p,
        k,
        ocupada: Boolean(e && conContenido(e)),
        logoNombre: e?.arteDelCliente ? "Arte del cliente" : (e?.logo ?? ""),
        bloqueo: k ? null : bloqueoDeParte(p),
      };
    })
    .sort((a, b) => Number(a.ocupada) - Number(b.ocupada));
  /** Enfoca una posición y abre su `Logo` («Logotipo» del estudio). */
  const abrirLogotipoEn = (clave: string) => {
    /* «Editar», «Reemplazar», «Agregar otro»: abren el 4.1 de siempre, no la
     * tarjeta del regreso. */
    setRegresoALaTarjeta(0);
    setVistoAntes((v) => ({ ...v, bajo: false }));
    setReteniendo(false);
    setEnfocada(clave);
    setSeccion("que");
    setAMano(null);
    setAlTamano((m) => ({ ...m, [clave]: false }));
  };
  /** «Cambiar tamaño»: enfoca la posición y abre «Tamaño en la prenda». */
  const abrirTamanoEn = (clave: string) => {
    setReteniendo(false);
    setEnfocada(clave);
    setSeccion("que");
    setAMano(null);
    setAlTamano((m) => ({ ...m, [clave]: true }));
  };
  abrirTamanoRef.current = abrirTamanoEn;
  /** «Reemplazar archivo»: abre su `Logo` y le pide quitar el arte actual. */
  const reemplazarArchivoEn = (clave: string) => {
    const e = renglon.elecciones[clave];
    const nombre = e ? nombreDelLogotipo(e) : "";
    setConfirmar({
      titulo: `¿Quitar el logotipo ${nombre}? Se va a perder el logotipo que subiste.`,
      detalle: "Para reemplazar el archivo se quita el arte actual y se sube otro.",
      accion: () => {
        setMenuCtx(null);
        marcarComoLogotipo(clave);
        abrirLogotipoEn(clave);
        setReemplazo((r) => ({ clave, n: (r?.n ?? 0) + 1 }));
        /* En el estudio, el 4.1 se abre en su ventana (2026-10-20). */
        if (enEstudio) setVentanaLogo(clave);
      },
    });
  };
  /** «Editar logotipo»: su `Logo` (en la ventana, en el estudio) con el panel
   *  de edición sobre la foto original del cliente (2026-11-13). Sin foto
   *  guardada, el panel dice por qué en vez de desaparecer el botón. */
  const editarLogotipoEn = (clave: string) => {
    setMenuCtx(null);
    marcarComoLogotipo(clave);
    abrirLogotipoEn(clave);
    setEditarEn((r) => ({ clave, n: (r?.n ?? 0) + 1 }));
    if (enEstudio) setVentanaLogo(clave);
  };
  /** «Cambiar posición»: la ventana del estudio con las posiciones libres. */
  const moverLogotipoDesde = (clave: string) => {
    setMenuCtx(null);
    setVentanaMover(clave);
  };
  /** Muda el bordado de `desde` a la posición libre `hacia` (lo mismo que el
   *  selector «mover» y `onMoverLugar` del ajuste). */
  const moverA = (desde: string, hacia: string) => {
    const e = renglon.elecciones[desde];
    if (!e || hacia === desde) return;
    /* Mudar un LOGOTIPO a una posición poco usada se confirma (9-dic-2026); el
     * texto lleva su propia alarma en sus caminos. */
    if (e.modo === "texto") return moverAYa(desde, hacia);
    conAlarma(hacia, nombreParaAlarma(hacia), () => moverAYa(desde, hacia));
  };
  const moverAYa = (desde: string, hacia: string) => {
    const e = renglon.elecciones[desde];
    if (!e || hacia === desde) return;
    /* El cajón de un logotipo «sin posición» no es ocupado: se desaloja. */
    if (renglon.elecciones[hacia] && !(estacionadas.has(hacia) && desalojarCajon(hacia, desde)))
      return;
    setEleccion(partida.id, renglon.sku, hacia, { ...e, sinPosicion: undefined });
    quitarPosicion(partida.id, renglon.sku, desde);
    moverDecisiones(partida.id, desde, hacia);
    setMapas((m) => ({ ...m, [hacia]: m[desde] ?? null }));
    setFondos((f) => ({ ...f, [hacia]: f[desde] ?? null }));
    setEnfocada(hacia);
    setAlTamano((m) => ({ ...m, [hacia]: true }));
    setVistaAMano(null);
    setPulsoDeLente(Date.now());
  };
  /** Las claves del ERP que cubre un punto verde (`parte`) y la clave exacta a
   *  la que se muda un logotipo soltado ahí. Misma regla que `ponerEnParte`:
   *  «Fila#clave» es esa clave (puño: cualquiera de su grupo cuenta como
   *  ocupado); la fila sola es su clave sin las del puño. */
  const puntoDeParte = (parte: string) => {
    const [nombre, exacta] = parte.split("#") as [string, string | undefined];
    const p0 = mapa.find((x) => x.nombre === nombre);
    if (!p0) return null;
    const p1 = deLaFila(p0);
    const delPuno = new Set(
      p1.grupos?.find((g) => /^Pu.o/i.test(g.nombre))?.especificas.map((x) => x.clave) ?? [],
    );
    /* PUNTO DE ESPALDA = UNA REGIÓN DEL ERP (Diego, 2026-11-13: «le asigné a la
     * espalda un logotipo y NO se quitó el punto verde»). El punto cubría sólo
     * SU clave; si el logotipo quedaba en otra posición de la misma región
     * (otra principal, la de siempre antes de «ESPALDA CENTRADO», o el menú del
     * punto), el punto seguía libre. Cuenta como ocupado con cualquier clave
     * puesta de su región, como el puño con su grupo. */
    if (exacta && nombre === "Espalda" && !delPuno.has(exacta)) {
      /* EL CUERPO DE LA ESPALDA ES UNA ZONA (Diego, 2026-11-14): soltar en
       * cualquiera de sus puntos cae en la centrada (`principalDeLaZona`), así
       * que con un logotipo puesto en cualquier posición del cuerpo de atrás
       * TODOS sus puntos verdes se apagan; el del cuello sigue siendo suyo. */
      /* v2 (Diego, 2026-11-14): ya no se apagan TODOS los puntos del cuerpo
       * (la camisa tiene un segundo logotipo legítimo de espalda, 0801XB, y un
       * punto libre AGREGA, regla del 23-oct). El punto cubre SU clave, las de
       * los puntos encimados con él (`encimadas`) y lo puesto en esas mismas
       * regiones. Su destino es la centrada mientras esté libre; ya puesta, el
       * punto agrega en su propia posición. */
      const cuerpo = posicionesDelCuerpoDeAtras();
      if (cuerpo?.some((x) => x.clave === exacta)) {
        const aqui = [
          exacta,
          ...(puntosDeEspalda?.puntos.find((x) => x.clave === exacta)?.encimadas ?? []),
        ];
        const regiones = new Set(
          aqui.map((c) => regionDeLaClave(c, sku)).filter((r): r is number => r != null),
        );
        const misma = clavesElegidas.filter((c) => {
          if (aqui.includes(c)) return false;
          const r = regionDeLaClave(c, sku);
          return r != null && regiones.has(r);
        });
        return {
          claves: [...aqui, ...misma],
          get destino() {
            const c = principalDeLaZona(p0, exacta).clave;
            const puesta = c != null && !estacionadas.has(c) && conContenido(renglon.elecciones[c]);
            return c && !puesta ? c : exacta;
          },
        };
      }
      const region = regionDeLaClave(exacta, sku);
      const misma =
        region == null
          ? []
          : clavesElegidas.filter((c) => c !== exacta && regionDeLaClave(c, sku) === region);
      return { claves: [exacta, ...misma], destino: exacta };
    }
    if (exacta && enBolsaAparte(nombre, exacta)) {
      const region = regionDeLaClave(exacta, sku);
      const misma = clavesElegidas.filter(
        (c) => c !== exacta && regionDeLaClave(c, sku) === region,
      );
      return { claves: [exacta, ...misma], destino: exacta };
    }
    if (exacta) return { claves: delPuno.has(exacta) ? [...delPuno] : [exacta], destino: exacta };
    /* El destino se calcula sólo al pedirlo: los puntos piden `claves` en cada render. */
    return {
      claves: p1.claves.filter((c) => !delPuno.has(c) && !enBolsaAparte(nombre, c)),
      get destino() {
        return claveDeOmision(p0);
      },
    };
  };
  /** La clave con logotipo en ese punto, o null si está libre. */
  /* El cajón de un logotipo «sin posición» NO cuenta (Diego, 2026-10-26: el
   * punto de Pecho izquierdo se veía ocupado y soltar ahí REEMPLAZABA al
   * logotipo que esperaba). */
  const puestaEnParte = (parte: string) =>
    puntoDeParte(parte)?.claves.find(
      (c) => !estacionadas.has(c) && conContenido(renglon.elecciones[c]),
    ) ?? null;
  /** El punto verde (parte) que ocupa un bordado puesto: el del puño, la bolsa
   *  o la espalda si tiene punto propio; si no, el de su fila. */
  const parteDelBordado = (clave: string): string | null => {
    const propios = [
      ...puntosDePuno.map((x) => x.parte),
      ...puntosDeBolsa.map((x) => x.parte),
      ...(puntosDeEspalda?.puntos ?? []).map((x) => `Espalda#${x.clave}`),
    ];
    return propios.find((x) => puestaEnParte(x) === clave) ?? filaDeClave(clave)?.nombre ?? null;
  };
  /* LOGOTIPO Y TEXTO CONVIVEN EN EL PECHO (previa 2026-11-23, D2). Un logotipo
   * soltado o movido a una zona que sólo tiene TEXTO se AGREGA en una clave de
   * logotipo de esa zona: no reemplaza ni intercambia el texto. Logo sobre logo
   * sigue la regla del 23-oct. */
  const logoEnParte = (parte: string) =>
    puntoDeParte(parte)?.claves.find((c) => {
      const e = renglon.elecciones[c];
      return !estacionadas.has(c) && conContenido(e) && e?.modo !== "texto";
    }) ?? null;
  const soloTextoEnParte = (parte: string) => {
    const cs = puntoDeParte(parte.split("#")[0]!)?.claves ?? [];
    const puestas = cs.filter((c) => !estacionadas.has(c) && conContenido(renglon.elecciones[c]));
    return puestas.length > 0 && puestas.every((c) => renglon.elecciones[c]?.modo === "texto");
  };
  /** La clave de LOGOTIPO libre de la zona: la principal si está libre; si no,
   *  la primera libre de la fila que no sea de texto. */
  const claveDeLogoLibre = (parte: string): string | null => {
    const nombre = parte.split("#")[0]!;
    const p0 = mapa.find((x) => x.nombre === nombre);
    if (!p0) return null;
    const libre = (c: string | null | undefined): c is string =>
      Boolean(c) && !conContenido(renglon.elecciones[c!]);
    const desc = new Map(candidatasDeTexto().map((x) => [x.clave, x.descripcion]));
    const deTexto = (c: string) => {
      const d = desc.get(c) ?? "";
      return /TEXTO/i.test(d) || relacionConLogo(d).relacion !== "ninguna";
    };
    const r = principalDeLaZona(p0, null, "imagen");
    if (libre(r.clave) && !deTexto(r.clave)) return r.clave;
    return puntoDeParte(nombre)?.claves.find((c) => libre(c) && !deTexto(c)) ?? null;
  };
  /** MOVER SOBRE LA PRENDA (2026-10-23). Libre: se muda con todo (`moverA`).
   *  Ocupado: los dos INTERCAMBIAN lugar, cada uno con sus decisiones —lo más
   *  simple: nada se pierde y no hay pregunta—. */
  /* ═══ v44 · P5 · LAS 3 POSICIONES MÁS USADAS + «MÁS» ═══════════════════
   * Sólo se ordenan las posiciones que el estudio YA ofrece para esta prenda,
   * técnica y talla (`renglonesDelPunto`, la misma fuente del menú del punto);
   * nunca se agrega una que el ERP no dio. El orden es dato con procedencia
   * (`rankingDePosiciones`: cliente → modelo → clase → orden del ERP). Se
   * recalcula en cada render: cambiar talla, técnica o prenda lo cambia. */
  const descripcionRapida = new Map<string, string>();
  const parteRapida = new Map<string, string>();
  const rapidas = (() => {
    if (!ZONAS_RAPIDAS_AL_ARRASTRAR) return null;
    if (!enEstudio || (logotipos.length + bancoAjeno.length === 0 && !hojaMas)) return null;
    const validas: { clave: string; nombre: string; region: string }[] = [];
    const partes = [
      ...mapa.map((x) => x.nombre),
      ...puntosDePuno.map((x) => x.parte),
      ...puntosDeBolsa.map((x) => x.parte),
    ];
    for (const parte of partes) {
      const fila = parte.split("#")[0]!;
      for (const r of renglonesDelPunto(parte)) {
        if (parteRapida.has(r.clave) || !sirvePara("logo", r.descripcion)) continue;
        parteRapida.set(r.clave, fila);
        descripcionRapida.set(r.clave, r.descripcion || "Sin descripción en el ERP");
        validas.push({ clave: r.clave, nombre: fila, region: fila });
      }
    }
    if (validas.length === 0) return null;
    return rankingDePosiciones({
      sku: renglon.sku,
      talla: renglon.talla,
      validas,
      delCliente: posicionesDelCliente,
    });
  })();
  const ocupadaRapida = (clave: string): "aqui" | "otra" | null => {
    const e = renglon.elecciones[clave];
    if (!conContenido(e) || estacionadas.has(clave)) return null;
    const quien = hojaMas?.desde ?? movimiento.activo?.id ?? null;
    if (quien === clave) return "aqui";
    const h = hojaMas?.huella ?? arrastrandoTira ?? zonasPara;
    const g = h ? [...logotipos, ...bancoAjeno].find((x) => x.huella === h) : null;
    return g?.posiciones.some((x) => x.clave === clave) ? "aqui" : "otra";
  };
  const zonasVisibles = Boolean(
    arrastrandoTira || movimiento.activo || (zonasPara && zonasPara === logoSel),
  );
  /** Coloca en ESA clave: el logotipo de la tira (`huella`) o el bordado ya
   *  puesto que se mueve (`desde`). Igual que escoger en el menú del punto. */
  const colocarEnClave = (
    clave: string,
    de: { huella?: string | undefined; desde?: string | undefined },
  ) => {
    setHojaMas(null);
    setZonasPara(null);
    const fila = parteRapida.get(clave);
    if (!fila || ocupadaRapida(clave) === "otra") return;
    if (de.desde) {
      if (de.desde !== clave) moverA(de.desde, clave);
      return;
    }
    const g =
      [...logotipos, ...bancoAjeno].find((x) => x.huella === de.huella) ??
      (logoActivo && logoActivo.e.modo !== "texto" ? logoActivo : null);
    if (!g) return;
    const p0 = mapa.find((x) => x.nombre === fila);
    if (!p0) return;
    const p1 = deLaFila(p0);
    if (bloqueoDeParte({ ...p1, clave })) return;
    setLogoSel(g.huella);
    setPulsoDeLente(Date.now());
    /* EXACTA: la clave escogida, nunca la principal de su zona. */
    activar(p1, clave, g);
    window.setTimeout(() => setEnfocada(clave), 0);
  };
  /* ═══ v44 · P7 · LO QUE ENTRA A LA ZONA DE AVISOS ═══════════════════════
   * Cada bordado puesto (con su medida) va al motor de la prenda; por sus
   * adaptadores entran la digitalización que cobra, la medida máxima de la
   * posición y el costo de recodificar. Existencia no vive en el estudio (la
   * revisa el cierre). */
  const posicionesParaAvisos: PosicionParaAvisos[] = marcadas.flatMap((p) => {
    const e = renglon.elecciones[p.clave];
    if (!conContenido(e) || estacionadas.has(p.clave) || p.sinLugarEnElModelo) return [];
    const m = medidaDelAjuste(e);
    if (!m) return [];
    const vista = vistaDe(p) as PosicionParaAvisos["vista"];
    return [
      {
        clave: p.clave,
        nombre: p.nombre,
        vista,
        u: p.xPct / 100,
        v: p.yPct / 100,
        maxCm: p.maxCm ?? null,
        logo: { anchoCm: m.anchoCm, altoCm: m.altoCm },
        escala: escalaDeLaPosicion(p, renglon.sku, vista),
      },
    ];
  });
  const avisosAdaptados: AvisoEnCola[] = [
    ...posicionesParaAvisos.flatMap((p) =>
      deBloqueoDeMedida(
        bloqueoPorMedida({
          cm: Math.max(p.logo.anchoCm, p.logo.altoCm),
          maximosCm: [p.maxCm],
          donde: p.nombre.toLowerCase(),
        }),
        `${renglon.sku}:${p.clave}`,
      ),
    ),
    ...deDigitalizaciones(
      posicionesParaAvisos.flatMap((p) => {
        const c = cargoDe(p.clave);
        return c ? [c] : [];
      }),
    ),
    ...posicionesParaAvisos.flatMap((p) => {
      const r = renglon.elecciones[p.clave]?.recodificar;
      return r ? deRecodificacion(avisoDeNuevaRecodificacion(r), r.cveLogo) : [];
    }),
  ];
  /** Un aviso REAL que impide apaga «Generar» para ESA posición; al dejar de
   *  impedir (otra posición, medida menor), se limpia. */
  const marcarImpedidas = (impiden: readonly { clave: string; mensaje: string }[]) => {
    const por = new Map(impiden.map((x) => [x.clave, x.mensaje]));
    for (const [clave, e] of Object.entries(renglon.elecciones)) {
      if (!e) continue;
      const quiere = por.get(clave);
      if ((e.avisoQueImpide ?? undefined) === quiere) continue;
      setEleccion(partida.id, renglon.sku, clave, { ...e, avisoQueImpide: quiere });
    }
  };
  const moverAlPunto = (desde: string, parte: string, al?: { x: number; y: number }) => {
    /* v44 · P5: un bordado puesto, soltado en una de las 3 o en «Más». */
    const top = claveDeParteTop(parte);
    if (top) return colocarEnClave(top, { desde });
    if (parte === PARTE_MAS) return setHojaMas({ desde });
    const q = puntoDeParte(parte);
    const eDesde = renglon.elecciones[desde];
    /* Mover un texto: a su pecho, sin intercambiar con el logotipo. */
    if (eDesde?.modo === "texto") {
      const [nombre, exacta] = parte.split("#") as [string, string | undefined];
      return colocarTextoEnZona(nombre, eDesde, desde, exacta, al);
    }
    if (!q || q.claves.includes(desde)) return;
    if (preguntarAlSoltar(parte, al, desde)) return;
    /* D2: a un pecho con sólo texto, el logotipo se muda a su clave de logotipo. */
    if (soloTextoEnParte(parte)) {
      const c = claveDeLogoLibre(parte);
      if (c) moverA(desde, c);
      return;
    }
    const otra = logoEnParte(parte);
    if (!otra) {
      /* Mover también cae en la PRINCIPAL de la zona (v44, R3). */
      const [nombre, exacta] = parte.split("#") as [string, string | undefined];
      if (exacta) return moverA(desde, q.destino ?? exacta);
      const p0 = mapa.find((x) => x.nombre === nombre);
      if (!p0) return;
      const r = principalDeLaZona(p0, null, renglon.elecciones[desde]?.modo);
      if (!r.clave) return avisarSinPrincipal(parte, nombre, r);
      return moverA(desde, r.clave);
    }
    const eA = renglon.elecciones[desde];
    const eB = renglon.elecciones[otra];
    if (!eA || !eB) return;
    quitarPosicion(partida.id, renglon.sku, desde);
    quitarPosicion(partida.id, renglon.sku, otra);
    setEleccion(partida.id, renglon.sku, otra, { ...eA, sinPosicion: undefined });
    setEleccion(partida.id, renglon.sku, desde, { ...eB, sinPosicion: undefined });
    const tmp = `${desde}~intercambio`;
    moverDecisiones(partida.id, desde, tmp);
    moverDecisiones(partida.id, otra, desde);
    moverDecisiones(partida.id, tmp, otra);
    setMapas((m) => ({ ...m, [otra]: m[desde] ?? null, [desde]: m[otra] ?? null }));
    setFondos((f) => ({ ...f, [otra]: f[desde] ?? null, [desde]: f[otra] ?? null }));
    setEnfocada(otra);
    setVistaAMano(null);
  };
  /** EL FANTASMA A ESCALA (Diego, 2026-10-23: «arrastrando el logotipo se ve
   *  muy mal escalado»). Ancho en px de pantalla que tendría el bordado `e` en
   *  la posición `clave`: la misma cuenta que pinta `.prenda-marca` (`--arte`,
   *  en cqw de la caja de coordenadas), medida con la caja tal como se ve. */
  const anchoEnPantallaPx = (clave: string | null, e: Eleccion | undefined): number | null => {
    const caja = cajaCoordRef.current;
    if (!caja || !e || !clave) return null;
    const p = posicionDeClave(clave, renglon.sku);
    if (!p) return null;
    const pt = enTalla(p);
    const pct =
      (e.modo === "texto" ? anchoTextoPct(pt, e.texto, vistaMostrada) : null) ??
      anchoDelBordadoPct(pt, e, vistaMostrada);
    const w = (pct / 100) * caja.getBoundingClientRect().width;
    return Number.isFinite(w) && w > 0 ? w : null;
  };
  /* «SUBIR NUEVO BORDADO» DESDE EL ESTUDIO (Diego, 2026-10-21). El mismo camino
   * que «Agregar otro logotipo» (cajón libre del ERP, `sinPosicion`), pero con
   * el 4.1 en la ventana de «Reemplazar archivo». Se agrega: no reemplaza a
   * ninguno. `nuevoBordado` recuerda de dónde se vino para que cerrar sin subir
   * nada regrese tal cual; un logotipo ya subido nunca se quita al cerrar.
   * (El estado vive junto a `ventanaLogo`, antes de los retornos tempranos.) */
  const subirNuevoBordado = () => {
    const libre = cajonParaEstacionar(mapa.map(clavesDe), renglon.elecciones);
    if (!libre || !caben) return;
    setPorReemplazar(null);
    setSelector(null);
    setMenuCtx(null);
    setNuevoBordado({ clave: libre, enfocada, seccion, aMano });
    /* 2026-12-09 · el cajón libre puede ser el MISMO donde nació un logotipo
     * que ya se movió a su posición: su «Logotipo» de entonces no cuenta como
     * respuesta de ahora (la ventana abría directo en las 3 maneras del
     * logotipo, sin ofrecer «Texto»). La pregunta empieza sin contestar. */
    setQueVaElegido((m) => {
      const { [`${partida.id}:${renglon.sku}:${libre}`]: _antes, ...resto } = m;
      return resto;
    });
    /* v51(Diego, 2026-12-02: «nunca me pregunta si es logotipo o texto»): la
     * ventana EMPIEZA en «¿Qué lleva?». El botón dice «bordado», no
     * «logotipo»: aquí la compuerta no se contesta sola. */
    agregarOtroLogotipo(false);
    setVentanaLogo(libre);
  };
  /** «Texto» en la ventana de «Subir nuevo bordado» (v51): el cajón vacío se
   *  va, la ventana se cierra y el texto nuevo entra en una clave de texto libre
   *  del pecho (el del bordado de donde se vino, de preferencia) y se escribe
   *  en el panel del estudio, como el «+ Texto» del estudio. */
  const textoDesdeLaVentana = () => {
    const nuevo = nuevoBordado;
    const c = ventanaLogo;
    if (!nuevo || !c) return;
    const filaActual = mapa.find((p0) => deLaFila(p0).claves.includes(nuevo.enfocada))?.nombre;
    const libres = posicionesDeTextoPermitidas(candidatasDeTexto(), null).filter(
      (p) => p.clave === c || !renglon.elecciones[p.clave],
    );
    const destino =
      repartoDeLaPrenda.libres > 0
        ? (libres.find((p) => p.fila === filaActual) ?? libres[0])
        : null;
    if (!destino) {
      notificar({
        tipo: "restriccion",
        texto: "Esta prenda ya no tiene lugar para otro texto en el pecho.",
      });
      return;
    }
    if (destino.clave !== c) quitarPosicion(partida.id, renglon.sku, c);
    setEleccion(partida.id, renglon.sku, destino.clave, {
      ...eleccionInicialDe(partida),
      modo: "texto",
      sinPosicion: undefined,
    });
    setQueVaElegido((m) => ({ ...m, [`${partida.id}:${renglon.sku}:${destino.clave}`]: true }));
    setNuevoBordado(null);
    setVentanaLogo(null);
    setVistaAMano(null);
    setLogoSel(null);
    setSeccion("que");
    /* 2026-12-09: `destino` es sólo la casilla donde vive el texto mientras se
     * pregunta; vacío no se pinta, no se cobra ni viaja. El lugar se PREGUNTA. */
    setUbicandoTexto({ clave: destino.clave, puesto: false, fila: null });
    escribirEnElEstudio(destino.clave);
  };
  /** Cierra la ventana del archivo y regresa a los ajustes de esa posición. */
  const cerrarVentanaLogo = () => {
    const c = ventanaLogo;
    setVentanaLogo(null);
    setReteniendo(false);
    setLogoConBotonPropio(false);
    const nuevo = nuevoBordado && nuevoBordado.clave === c ? nuevoBordado : null;
    setNuevoBordado(null);
    if (nuevo && c) {
      const e = renglon.elecciones[c];
      /* EL TEXTO NUEVO YA TIENE LUGAR (v46, 2-dic): en la ventana, elegir «dónde
       * va» mueve el texto del cajón a su clave (`moverTextoA`) y el cajón queda
       * vacío. Eso no es «cerró sin subir nada»: el estudio se queda en el texto
       * (antes volvía al enfoque anterior y la cámara seguía en otra zona). */
      const movido = enfocada !== c && enfocada !== nuevo.enfocada ? enfocada : null;
      const em = movido ? renglon.elecciones[movido] : undefined;
      if ((!e || !conContenido(e)) && movido && em && conContenido(em)) {
        setVerCompleta(null);
        abrirTamanoEn(movido);
        return;
      }
      if (!e || !conContenido(e)) {
        /* Se cerró sin subir nada: el cajón vacío se va y todo queda como estaba. */
        if (e) quitarPosicion(partida.id, renglon.sku, c);
        setEnfocada(nuevo.enfocada);
        setSeccion(nuevo.seccion);
        setAMano(nuevo.aMano);
        return;
      }
      /* El logotipo nuevo se suma a los del pedido, queda TOMADO en la tira y
       * espera su posición en «Dónde va» (4.2). */
      setAlTamano((m) => ({ ...m, [c]: true }));
      setAMano(null);
      setSeccion("donde");
      if (e.modo === "imagen" && e.logo)
        setLogoSel(e.arteDelCliente ? `arte:${e.logoNombre}` : e.logo);
      return;
    }
    if (c) abrirTamanoEn(c);
  };
  /** El 4.1 terminó (resultado → hilos → «Siguiente»): dentro de la ventana,
   *  de vuelta al estudio; fuera, como siempre. */
  const alTerminarElLogo = () => (ventanaLogo ? cerrarVentanaLogo() : irAlTamano());
  /** «Eliminar»: primero se pregunta, nombrando qué logo y dónde. */
  const pedirQuitarLogotipo = (g: (typeof logotipos)[number]) =>
    setPorQuitar({
      texto: textoParaQuitarLogotipo({
        logo: nombreDelLogotipo(g.e),
        posiciones: g.posiciones.map((x) => x.nombre),
        prenda: partida.descripcion,
        talla: renglon.talla,
        generado: g.posiciones.some((x) => renglon.elecciones[x.clave]?.generado),
      }),
      logo: nombreDelLogotipo(g.e),
      subido: Boolean(g.e.arteDelCliente),
      nombre: g.posiciones.map((x) => x.nombre).join(", "),
      claves: g.posiciones.map((x) => x.clave),
    });
  /** Quita el logotipo confirmado; «Deshacer» lo devuelve, como al apagar. */
  const quitarLogotipoConfirmado = () => {
    if (!porQuitar) return;
    const quitadas = porQuitar.claves
      .filter((k) => renglon.elecciones[k])
      .map((k) => ({ clave: k, e: renglon.elecciones[k]! }));
    for (const q of quitadas) quitarPosicion(partida.id, renglon.sku, q.clave);
    setDeshacer(quitadas.length ? { nombre: porQuitar.nombre, quitadas } : null);
    if (quitadas.some((q) => q.clave === enfocada)) {
      const fuera = new Set(quitadas.map((q) => q.clave));
      const resto = marcadas.filter((x) => !fuera.has(x.clave));
      const siguiente = resto[0]?.clave ?? POSICION_DEFAULT.clave;
      setEnfocada(siguiente);
      /* Quitar no saca del estudio (v100, comentario del servidor): si la
       * posición que recibe el foco ya lleva su bordado, se queda en el estudio
       * aunque en esta visita no haya pasado por «Tamaño» (2026-12-23). */
      const sigue = renglon.elecciones[siguiente];
      if (resto.length && sigue && conContenido(sigue))
        setAlTamano((m) => ({ ...m, [siguiente]: true }));
      /* Sin ningún bordado que quede, «Dónde va» con los puntos libres, no
       * «¿Qué logotipo lleva?». */ else if (
        !resto.some((x) => conContenido(renglon.elecciones[x.clave]))
      )
        setSeccion("donde");
    }
    setAMano(null);
    setPorQuitar(null);
  };
  /** Las acciones de un logotipo, iguales en la lista y en el panel del tamaño
   *  (en el panel, «Cambiar tamaño» son los botones de arriba). */
  const accionesDelLogotipo = (g: (typeof logotipos)[number], donde: "lista" | "tamano") => {
    const clave = g.posiciones[0]!.clave;
    const enEste = g.posiciones.some((x) => x.clave === enfocada);
    const editando = donde === "lista" && enEste && paso === 3;
    const boton =
      "touch press inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-[13px] font-bold text-foreground disabled:opacity-50";
    return (
      <div className="flex flex-wrap gap-1.5" data-testid={`acciones-del-logotipo-${donde}`}>
        <button
          type="button"
          data-testid="editar-logotipo"
          disabled={editando}
          onClick={() => abrirLogotipoEn(enEste ? enfocada : clave)}
          className={boton}
        >
          <PenLine className="size-4" aria-hidden />
          {editando ? "Editando" : "Editar"}
        </button>
        <button
          type="button"
          data-testid="reemplazar-archivo-logotipo"
          disabled={!g.e.arteDelCliente}
          title={g.e.arteDelCliente ? undefined : "Es un logotipo del catálogo: no hay archivo"}
          onClick={() => reemplazarArchivoEn(enEste ? enfocada : clave)}
          className={boton}
        >
          Reemplazar archivo
        </button>
        <button
          type="button"
          data-testid="cambiar-posicion-logotipo"
          onClick={() => moverLogotipoDesde(enEste ? enfocada : clave)}
          className={boton}
        >
          Cambiar posición
        </button>
        {donde === "lista" && (
          <button
            type="button"
            data-testid="cambiar-tamano-logotipo"
            onClick={() => abrirTamanoEn(enEste ? enfocada : clave)}
            className={boton}
          >
            Cambiar tamaño
          </button>
        )}
        {donde === "lista" && (
          <button
            type="button"
            data-testid="eliminar-logotipo"
            onClick={() => pedirQuitarLogotipo(g)}
            className={`${boton} text-destructive`}
          >
            Eliminar
          </button>
        )}
      </div>
    );
  };
  const cerrarSelector = () => {
    setSelector(null);
    setPorReemplazar(null);
  };
  const elegirEnSelector = (fila: (typeof filasDelSelector)[number]) => {
    if (!selector) return;
    if (selector.modo === "agregar") {
      /* Una celda = un logotipo: una posición ocupada se reemplaza, con un
       * segundo toque que lo confirma. */
      if (fila.ocupada && porReemplazar !== fila.p.clave) {
        setPorReemplazar(fila.p.clave);
        return;
      }
      /* Con «mismo logotipo en todas» encendido, el logo nuevo se
       * sobrescribiría con el de las demás: se apaga y se avisa. */
      if (mismoLogo) {
        setMismoLogo(false);
        setAvisoMismoLogo(true);
      }
      /* C47 · «Reemplazar logo» (comentario 18, 2026-12-21): el anterior se
       * guarda para la franja «Deshacer». */
      const anterior = fila.k && fila.ocupada ? renglon.elecciones[fila.k] : undefined;
      const conDeshacer = () => {
        if (fila.k && anterior)
          setDeshacer({
            nombre: fila.p.nombre,
            quitadas: [{ clave: fila.k, e: anterior }],
            reemplazo: true,
          });
      };
      if (fila.k && fila.ocupada) {
        const k = fila.k;
        if (subidosQueSePierden([k]).length > 0) {
          siNoSePierde([k], () => {
            quitarPosicion(partida.id, renglon.sku, k);
            setEleccion(partida.id, renglon.sku, k, { ...eleccionInicialDe(partida) });
            setVistaAMano(null);
            marcarComoLogotipo(k);
            abrirLogotipoEn(k);
            setSelector(null);
            setPorReemplazar(null);
            conDeshacer();
          });
          return;
        }
        quitarPosicion(partida.id, renglon.sku, fila.k);
      }
      const clave = fila.k ?? fila.p.clave;
      /* El logotipo NUEVO entra vacío en su posición. No pasa por `activar`:
       * desde el 2026-10-15 `activar` muda el logotipo de la posición de
       * trabajo del 4.1 (o copia el tocado en 4.2), y aquí eso movía el
       * logo 1 a la posición elegida para el logo 2 sin abrir su origen. */
      if (!fila.k || fila.ocupada) {
        setEleccion(partida.id, renglon.sku, clave, { ...eleccionInicialDe(partida) });
        setVistaAMano(null);
      }
      conDeshacer();
      marcarComoLogotipo(clave);
      abrirLogotipoEn(clave);
    } else {
      /* Mover: lo mismo que `onMoverLugar` del ajuste, sólo a una posición libre. */
      const desde = selector.desde;
      const e = renglon.elecciones[desde];
      const hacia = fila.p.clave;
      if (!e || fila.k || hacia === desde) return;
      setEleccion(partida.id, renglon.sku, hacia, { ...e, sinPosicion: undefined });
      quitarPosicion(partida.id, renglon.sku, desde);
      moverDecisiones(partida.id, desde, hacia);
      setMapas((m) => ({ ...m, [hacia]: m[desde] ?? null }));
      setFondos((f) => ({ ...f, [hacia]: f[desde] ?? null }));
      setEnfocada(hacia);
    }
    cerrarSelector();
  };

  /* ¿Se acerca la cámara? Solo con una parte de cuello ENCENDIDA y enfocada,
   * y en la vista de frente, que es donde están sus coordenadas. */
  /* ZONAS CHICAS (Diego, 2026-10-23: «me acomodas pésimo mangas, puños y
   * cuello»): manga y puño también acercan la cámara a SU zona del modelo, a
   * escala real; «Ver prenda completa» la regresa (`verCompleta`, se olvida
   * al cambiar de posición). */
  /** El centro de los dedos sobre la cámara y su separación (pellizco). */
  const centroDeLosDedos = () => {
    const d = [...dedosCamara.current.values()];
    const n = Math.max(1, d.length);
    const cx = d.reduce((a, p) => a + p.x, 0) / n;
    const cy = d.reduce((a, p) => a + p.y, 0) / n;
    const sep = d.length > 1 ? Math.hypot(d[0]!.x - d[1]!.x, d[0]!.y - d[1]!.y) : 0;
    return { cx, cy, d: sep };
  };
  /* El gesto vuelve a empezar cada vez que entra o sale un dedo: pasar de
   * pellizcar a arrastrar no da un salto. La caja medida ya viene escalada por
   * la propia cámara; se guarda sin la escala. */
  const empezarGestoCamara = (r: DOMRect) => {
    setGestoVivo(true);
    const { cx, cy, d } = centroDeLosDedos();
    gestoCamara.current = {
      x: cx,
      y: cy,
      d,
      c: camara,
      w: r.width / camara.s,
      h: r.height / camara.s,
    };
  };
  const soltarDedoCamara = (id: number, el: HTMLDivElement) => {
    if (!dedosCamara.current.delete(id)) return;
    if (dedosCamara.current.size > 0 && gestoCamara.current)
      empezarGestoCamara(el.getBoundingClientRect());
    else {
      gestoCamara.current = null;
      setGestoVivo(false);
    }
  };
  /* «+ TEXTO» JUNTO AL LOGOTIPO (Diego, 2026-11-23): un texto en el mismo pecho, en su clave
   * de TEXTO, sin reemplazar el logotipo. Tope de 3 renglones por prenda. En 4.1 y en el
   * estudio, como antes del v44 (el v44 · P6 lo dejó sólo en el estudio y ahí lo tapaba
   * «Tamaño y ajustes»: ninguna capacidad se pierde, v45); con «Tamaño y ajustes» abierto
   * vive DENTRO del panel. */
  const textoEnElPecho =
    el && conContenido(el) && (el.modo === "imagen" || el.texto.clave) ? (
      <div className="mt-3" data-testid="texto-junto-al-logotipo">
        <button
          type="button"
          data-testid="agregar-texto"
          /* Renglón libre sin lugar libre para su clave (2026-12-16): tampoco se
           * ofrece; antes abría «¿Dónde va el texto?» con todo «Ya ocupada». */
          disabled={repartoDeLaPrenda.libres <= 0 || !hayTextoLibreEnElPecho()}
          onClick={agregarTextoEnElPecho}
          className="press touch inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-dashed border-primary px-3 text-sm font-bold text-primary disabled:opacity-50"
        >
          <Plus className="size-4" aria-hidden /> Texto en el pecho
        </button>
        {/* La cuenta sólo cuando ya no cabe (v44 · P6): antes era una
         * leyenda fija «0 de 3 renglones…». */}
        {repartoDeLaPrenda.libres <= 0 && (
          <p
            role="status"
            data-testid="tope-de-renglones"
            data-usados={repartoDeLaPrenda.usados}
            className="mt-1 text-[12px] text-muted-foreground"
          >
            {`Ya van ${MAX_RENGLONES_POR_PRENDA} de ${MAX_RENGLONES_POR_PRENDA} renglones de texto en esta prenda: no cabe otro texto.`}
          </p>
        )}
        {repartoDeLaPrenda.libres > 0 && !hayTextoLibreEnElPecho() && (
          <p
            role="status"
            data-testid="sin-lugar-para-texto"
            className="mt-1 text-[12px] text-muted-foreground"
          >
            Ya no queda un lugar de texto libre en esta prenda.
          </p>
        )}
      </div>
    ) : null;
  /* EL EDITOR DEL TEXTO, UNO SOLO (v46, Diego 1-dic: «el texto se escribe dentro del
   * estudio»): la clave, los renglones, la letra y el hilo. Lo usan el paso «¿Qué texto
   * lleva?» (con la prenda que elige el lugar) y el panel del estudio, donde el lugar ya
   * está elegido y la prenda del estudio es la vista en vivo (`enEstudio`). */
  const editorDeTexto = (enEstudio: boolean) =>
    el?.modo === "texto" ? (
      <>
        <ClaveDelTexto
          opciones={opcionesDeClaveDeTexto(listaValida(lista))}
          caben={clavesQueCaben(textosEnLaPrenda, enfocada)}
          usados={usadosSinEsta}
          valor={el.texto.clave ?? null}
          onElegir={(clave) => {
            const n = renglonesDeClave(clave);
            const texto = el.texto.texto.split("\n").slice(0, n).join("\n");
            setEleccion(partida.id, renglon.sku, enfocada, {
              texto: { ...el.texto, clave, texto },
            });
            /* C44 (Diego, 2026-12-21): elegir 1 o 2 renglones ya NO mueve el
             * foco a «Texto 1» (sustituye v46, 1-dic): la persona lo toca. */
          }}
        />
        {!enEstudio &&
          el.texto.clave &&
          (() => {
            const opciones = posicionesDeTextoPermitidas(candidatasDeTexto(), el.texto.clave);
            const actual = opciones.some((o) => o.clave === enfocada);
            return (
              <div
                className="mt-3 space-y-1.5"
                role="group"
                aria-label="¿Dónde va el texto?"
                data-testid="donde-va-el-texto"
                data-en-su-lugar={actual ? "si" : "no"}
              >
                {/* LA PRENDA ES EL CONTROL (23-nov tarde): las
                 * posiciones se tocan sobre la foto en
                 * `TextoCompleto` → `texto/PrendaDelTexto`. Aquí
                 * sólo queda el hueco declarado y «Quitar». */}
                {opciones.length === 0 ? (
                  <p
                    className="text-[12px] text-warning-foreground"
                    data-testid="sin-posicion-de-texto"
                  >
                    Esta prenda no trae en el ERP una posición de texto en el pecho para{" "}
                    {el.texto.clave}.
                  </p>
                ) : (
                  /* Respaldo para lector de pantalla y teclado. */
                  <ul className="sr-only">
                    {opciones.map((o) => {
                      const ocupada = o.clave !== enfocada && Boolean(renglon.elecciones[o.clave]);
                      return (
                        <li key={o.clave}>
                          <button
                            type="button"
                            data-testid="posicion-del-texto"
                            data-clave={o.clave}
                            data-lado={o.lado}
                            data-relacion={o.relacionConLogo}
                            aria-pressed={o.clave === enfocada}
                            disabled={ocupada}
                            onClick={() => moverTextoA(o.clave)}
                            className="press touch flex min-h-11 w-full flex-col items-start rounded-xl border border-border bg-card px-3 py-2 text-left aria-pressed:border-primary aria-pressed:bg-primary/10 disabled:opacity-50"
                          >
                            <span className="text-[13px] font-bold text-foreground">
                              {etiquetaDeTexto(o)}
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              {ocupada ? "Ya ocupada · " : ""}
                              {o.descripcion.trim()} · {o.clave}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })()}
        {/* «¿DÓNDE VA EL TEXTO?» (Diego, 2026-12-09): tras la clave se pregunta el
         * lugar y, con logotipo ahí, arriba o abajo. Hasta contestar no se escribe. */}
        {enEstudio &&
          ubicando &&
          el.texto.clave &&
          (() => {
            const zonas = posicionesDeTextoPermitidas(candidatasDeTexto(), el.texto.clave).map(
              (o) => ({
                clave: o.clave,
                descripcion: o.descripcion,
                fila: o.fila,
                lado: o.lado,
                relacion: o.relacionConLogo,
                /* Una casilla con un texto vacío (abandonado) NO está ocupada. */
                ocupada: o.clave !== enfocada && conContenido(renglon.elecciones[o.clave]),
              }),
            );
            return (
              <DondeVaElTexto
                zonas={zonas}
                lugares={lugaresDelTexto(zonas, logoDeLaZona, enfocada)}
                estado={ubicando}
                ladoActual={el.texto.lado ?? null}
                separacionActualCm={el.texto.separacionCm ?? null}
                usos={popularidad.usos}
                onFila={(fila) => setUbicandoTexto({ clave: enfocada, puesto: false, fila })}
                /* Poco usada = se confirma dos veces (9-dic-2026). */
                onUbicar={(d) => conAlarma(d.clave, d.nombre, () => ubicarTextoEn(d))}
                onCambiar={() => setUbicandoTexto({ clave: enfocada, puesto: false, fila: null })}
                onSenalar={setLadoSenalado}
              />
            );
          })()}
        {el.texto.clave && !(enEstudio && ubicando && !ubicando.puesto) && (
          <TextoCompleto
            asignacion={repartoDeLaPrenda.asignaciones.find((a) => a.posicion === enfocada) ?? null}
            usadosEnLaPrenda={repartoDeLaPrenda.usados}
            /* En el estudio la prenda del estudio es la vista en vivo y el
             * lugar ya está elegido: sin prenda propia ni zonas. */
            zonas={
              enEstudio
                ? undefined
                : posicionesDeTextoPermitidas(candidatasDeTexto(), el.texto.clave).map((o) => ({
                    clave: o.clave,
                    descripcion: o.descripcion,
                    lado: o.lado,
                    relacion: o.relacionConLogo,
                    ocupada: o.clave !== enfocada && conContenido(renglon.elecciones[o.clave]),
                  }))
            }
            onMover={enEstudio ? undefined : moverTextoA}
            sinVista={enEstudio}
            el={el}
            pos={pos}
            lista={lista}
            /* Con grupos (9-dic-2026), los nombres por pieza son del grupo que
             * se edita: se piden tantos como piezas tiene ESE grupo, no la talla. */
            piezasPorTalla={Object.fromEntries(
              renglones.map((r) => [
                r.talla,
                gruposDe(r).find((g) => g.id === idDelActivo(r))?.cantidad ?? r.cantidad,
              ]),
            )}
            anchoPorTallaCm={Object.fromEntries(
              renglones.map((r) => {
                const m = delErp.origen ? delErp.medidaEnTalla(enfocada, r.talla) : null;
                /* W3 (Usp_ObtieneCaracteresTextosPrendas:37): con la
                 * posición del ERP, sin ancho ni diámetro en la talla
                 * el SP mide contra 13 cm, no contra el tope del
                 * logotipo. Sin datos del ERP, el de siempre. */
                return [
                  r.talla,
                  delErp.origen
                    ? (m?.ancho ?? m?.diametro ?? ANCHO_POR_OMISION_CM)
                    : (pos.maxCm ?? null),
                ];
              }),
            )}
            onCambiar={(texto) => setEleccion(partida.id, renglon.sku, enfocada, { texto })}
          />
        )}
      </>
    ) : null;
  /* EL TEXTO EN EL PANEL DEL ESTUDIO (v46 · hallazgos 5 y 6): «+ Texto en el pecho», el
   * punto verde y «Editar» abren aquí el editor; nunca sale del estudio. «Listo» lo
   * pliega; sin nada escrito, «Cancelar» quita el texto vacío. */
  const textoEnElEstudio =
    el?.modo === "texto" ? (
      <div className="menu-tam__texto mt-1" data-testid="texto-en-el-estudio">
        <div className="menu-tam__cabeza">
          <span className="menu-tam__etiqueta">
            {ubicando && !ubicando.puesto ? "Texto nuevo" : `Texto · ${pos.nombre}`}
          </span>
          <button
            type="button"
            className="tela-boton-hilo"
            data-variante="suave"
            data-testid="texto-listo"
            onClick={() => {
              if (!el.texto.texto.trim()) {
                quitarConDeshacer(enfocada, pos.nombre);
                setUbicandoTexto(null);
              }
              setTextoEnEstudio(null);
            }}
          >
            {el.texto.texto.trim() ? "Listo" : "Cancelar"}
          </button>
        </div>
        {editorDeTexto(true)}
      </div>
    ) : null;
  const zonaChica = pos.acercar || Boolean(zonaDeLaPosicion(pos));
  pulsoRef.current = {
    enfocada,
    zonaChica,
    vista: vistaMostrada,
    /* La vista de antes del pulso: la del render en que aún no había pulso. */
    vistaQuieta: pulsoDeLente ? pulsoRef.current.vistaQuieta : vistaMostrada,
  };
  const acercarZona =
    Boolean(el) && zonaChica && vistaMostrada === pos.vista && verCompleta !== enfocada;
  /** El acercamiento breve tras soltar un logotipo (sólo donde no hay ya lente). */
  const acercarAlSoltar =
    !acercarZona && pulsoDeLente > 0 && Boolean(el) && vistaMostrada === pos.vista;
  /* LA ESCENA DEL ESTUDIO (previa 2026-11-23, D1): las cajas de cada bordado
   * —logotipo y texto del mismo pecho, a escala real y sin encimarse— salen del
   * motor de escena, el mismo de revisar, las 4 vistas y la hoja. */
  const escenaEstudio = (() => {
    const m = new Map<string, ItemDeEscena>();
    if (!renglon) return m;
    const bordados: BordadoDeEscena[] = [];
    for (const p of enLaPrenda) {
      const e = renglon.elecciones[p.clave];
      if (!e) continue;
      if (e.modo === "texto") {
        /* El texto que se está ubicando (2026-12-09) entra a la escena con una
         * muestra aunque aún no se escriba: de ahí sale la caja del fantasma. */
        const deMuestra =
          !e.texto.texto.trim() && ubicando?.clave === p.clave && e.texto.clave != null;
        if (e.texto.texto.trim() || deMuestra)
          bordados.push({
            tipo: "texto",
            clave: p.clave,
            texto: deMuestra
              ? { ...e.texto, texto: textoDeMuestra(renglonesDeClave(e.texto.clave!)) }
              : e.texto,
            lado: e.texto.lado ?? null,
            separacionCm: e.texto.separacionCm ?? null,
          });
        continue;
      }
      if (!arteDeEleccion(e)) continue;
      const med = medidaDelAjuste(e);
      const prop = proporcionDe(e);
      bordados.push({
        tipo: "logo",
        clave: p.clave,
        anchoCm: med?.anchoCm ?? e.arte?.anchoCm ?? null,
        altoCm: med?.altoCm ?? e.arte?.altoCm ?? null,
        proporcion: prop ? 1 / prop : null,
        tamano: e.tamano ?? null,
      });
    }
    try {
      const vistas = escenaDeLasVistas({
        sku: renglon.sku,
        modelo: partida.modelo,
        talla: renglon.talla ?? null,
        bordados,
      });
      for (const it of vistas[vistaMostrada as keyof typeof vistas]?.items ?? [])
        m.set(it.clave, it);
    } catch {
      /* Sin escena, cada marca cae a su punto de siempre. */
    }
    return m;
  })();
  /* ARRASTRAR EL TEXTO RESPECTO A SU LOGOTIPO (Diego, 2026-11-23): sustituye la
   * mini-barra. Sólo para un texto con logotipo en su misma zona (anclado): el
   * gesto es vertical, el lado sale de si el centro del texto quedó arriba o
   * abajo del centro del logotipo y la separación, del hueco en cm (imán 0.5,
   * 0.5–10). Lado y cm se guardan en el texto (D3); la clave ERP no cambia. */
  const textoAnclado = (clave: string) => {
    const it = escenaEstudio.get(clave);
    if (!it || it.tipo !== "texto") return null;
    const logo = [...escenaEstudio.values()].find((o) => o.zona === it.zona && o.tipo === "logo");
    return logo ? { it, logo } : null;
  };
  /** El arrastre de un texto anclado va de lado (a otro lugar), no arriba/abajo. */
  const aOtroLugar = (g: { x0: number; x: number; y0: number; y: number }) =>
    Math.abs(g.x - g.x0) > 40 && Math.abs(g.x - g.x0) > Math.abs(g.y - g.y0);
  const manejadoresTexto = (clave: string) => ({
    onPointerDown: (ev: PunteroReact<HTMLElement>) => {
      const a = textoAnclado(clave);
      if (!a || ev.button > 0) return;
      ev.stopPropagation();
      ev.currentTarget.setPointerCapture?.(ev.pointerId);
      arrastreTextoRef.current = {
        lado0: renglon?.elecciones[clave]?.texto.lado ?? null,
        id: ev.pointerId,
        y0: ev.clientY,
        cy0: a.it.cajaPct.cy,
        movio: false,
        y: ev.clientY,
        raf: 0,
        x0: ev.clientX,
        x: ev.clientX,
      };
    },
    /* UN CÁLCULO POR CUADRO (2026-11-23, medido: ~110 ms por pointermove). Cada
     * movimiento re-pintaba el Editor completo (escena de las vistas incluida)
     * aunque los cm no cambiaran. Ahora el movimiento sólo guarda la `y`; el
     * cálculo corre una vez por cuadro y sólo toca el estado si cambió el lado
     * o los cm. */
    onPointerMove: (ev: PunteroReact<HTMLElement>) => {
      const g = arrastreTextoRef.current;
      if (!g || g.id !== ev.pointerId) return;
      g.y = ev.clientY;
      g.x = ev.clientX;
      /* De lado (hacia el otro pecho) no es «arriba/abajo del logotipo». */
      if (aOtroLugar(g)) return;
      if (g.raf) return;
      g.raf = requestAnimationFrame(() => {
        g.raf = 0;
        if (arrastreTextoRef.current === g) aplicarArrastreRef.current(clave, g);
      });
    },
    onPointerUp: (ev: PunteroReact<HTMLElement>) => {
      const g = arrastreTextoRef.current;
      if (!g || g.id !== ev.pointerId) return;
      if (g.raf) {
        cancelAnimationFrame(g.raf);
        g.raf = 0;
        aplicarArrastreRef.current(clave, g);
      }
      arrastreTextoRef.current = null;
      /* UN TEXTO JUNTO AL LOGOTIPO TAMBIÉN SE MUDA (barrido 25-nov noche 3): el
       * arrastre vertical sólo lo pasa arriba/abajo de su logotipo; arrastrado
       * de lado cae en el punto bajo el dedo como cualquier bordado
       * (`moverAlPunto` → selector de texto, «no disponible» fuera del pecho). */
      if (aOtroLugar(g)) {
        setArrastreTexto(null);
        textoRecienArrastrado.current = Date.now();
        const bajo = document
          .elementsFromPoint(ev.clientX, ev.clientY)
          .map((n) => (n as HTMLElement).closest<HTMLElement>("[data-soltar-parte]"))
          .find((n) => n && n !== ev.currentTarget && n.dataset["soltarParte"]);
        const parte = bajo?.dataset["soltarParte"];
        if (parte) moverAlPunto(clave, parte, { x: ev.clientX, y: ev.clientY });
        return;
      }
      if (g.movio) {
        textoRecienArrastrado.current = Date.now();
        window.setTimeout(() => setArrastreTexto(null), 900);
        /* Tras pintar el último lado (el ref ya trae el render nuevo). */
        window.setTimeout(() => finArrastreTextoRef.current(clave, g.lado0), 0);
      }
    },
    onPointerCancel: () => {
      const g = arrastreTextoRef.current;
      if (g?.raf) cancelAnimationFrame(g.raf);
      arrastreTextoRef.current = null;
      setArrastreTexto(null);
    },
  });
  aplicarArrastreRef.current = (
    clave: string,
    g: { y0: number; cy0: number; movio: boolean; y: number },
  ) => {
    const caja = cajaCoordRef.current?.getBoundingClientRect();
    const a = textoAnclado(clave);
    const e = renglon?.elecciones[clave];
    if (!caja || !a || !e || e.modo !== "texto") return;
    if (!g.movio && Math.abs(g.y - g.y0) < 6) return;
    g.movio = true;
    const ty = g.cy0 + ((g.y - g.y0) / caja.height) * 100;
    const { it, logo } = a;
    const cmPorPct = it.cajaPct.alto > 0 ? it.cajaCm.alto / it.cajaPct.alto : 0;
    if (!cmPorPct) return;
    const lado: "arriba" | "abajo" = ty < logo.cajaPct.cy ? "arriba" : "abajo";
    const hueco =
      lado === "arriba"
        ? logo.cajaPct.cy - logo.cajaPct.alto / 2 - (ty + it.cajaPct.alto / 2)
        : ty - it.cajaPct.alto / 2 - (logo.cajaPct.cy + logo.cajaPct.alto / 2);
    const sep = Math.min(10, Math.max(0.5, Math.round(hueco * cmPorPct * 2) / 2));
    /* Mismo objeto si nada cambió: React no vuelve a pintar. */
    setArrastreTexto((p) =>
      p && p.clave === clave && p.lado === lado && p.sep === sep ? p : { clave, lado, sep },
    );
    if (e.texto.lado !== lado || e.texto.separacionCm !== sep)
      setEleccion(partida.id, renglon!.sku, clave, {
        ...e,
        texto: { ...e.texto, lado, separacionCm: sep },
      });
  };
  finArrastreTextoRef.current = (clave, lado0) => {
    const e = renglon?.elecciones[clave];
    if (!e || e.modo !== "texto" || !e.texto.lado || e.texto.lado === lado0) return;
    const zona = filaDeClave(clave)?.nombre;
    if (!zona) return;
    const zonas = (textoDeLaZona(zona, (e.texto.clave ?? null) as ClaveDeTexto | null) ?? []).map(
      (o) => ({
        clave: o.clave,
        descripcion: o.descripcion,
        relacion: o.relacionConLogo,
        ocupada:
          o.clave !== clave &&
          conContenido(renglon.elecciones[o.clave]) &&
          !estacionadas.has(o.clave),
      }),
    );
    const sel = claveDelLado(zonas, e.texto.lado, clave);
    if (sel && sel.zona.clave !== clave) moverA(clave, sel.zona.clave);
  };
  /** El grupo (logotipo + textos) de la zona de `clave`, en % de la caja 2:3. */
  const grupoDeZona = (clave: string | null) => {
    const it = clave ? escenaEstudio.get(clave) : undefined;
    if (!it) return null;
    const del = [...escenaEstudio.values()].filter((o) => o.zona === it.zona);
    const x0 = Math.min(...del.map((o) => o.cajaPct.cx - o.cajaPct.ancho / 2));
    const x1 = Math.max(...del.map((o) => o.cajaPct.cx + o.cajaPct.ancho / 2));
    const enCaja = (y: number) => FRANJA_ARRIBA + (y * FRANJA_ALTO) / 100;
    const y0 = Math.min(...del.map((o) => enCaja(o.cajaPct.cy - o.cajaPct.alto / 2)));
    const y1 = Math.max(...del.map((o) => enCaja(o.cajaPct.cy + o.cajaPct.alto / 2)));
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
  };
  const grupo =
    lenteGrupo && lenteGrupo === enfocada && verCompleta !== enfocada
      ? grupoDeZona(lenteGrupo)
      : null;
  const acercarGrupo = grupo != null && vistaMostrada === pos.vista;
  const acercar = acercarGrupo || acercarZona || acercarAlSoltar;
  const escalaLente =
    el?.modo === "texto" && !pos.acercar ? LENTE_TEXTO : acercarAlSoltar ? LENTE_AL_SOLTAR : LENTE;
  /* El grupo entra completo: ~70 % del ancho y ~45 % del alto de la foto, con
   * el centro al 58 % del alto: arriba queda lugar para la mini-barra y abajo no
   * lo tapa la barra de «Generar» (cierre 23-nov: con «Arriba 5 cm» la lente
   * encuadraba de más y la mini-barra quedaba fuera del cuadro). */
  const sGrupo = grupo
    ? Math.min(5, Math.max(1.2, Math.min(70 / Math.max(grupo.w, 1), 45 / Math.max(grupo.h, 1))))
    : escalaLente;
  const sLente = acercarGrupo ? sGrupo : escalaLente;
  /** De la caja 3:4 de las coordenadas a la caja 2:3 de la foto completa. */
  const yEnLaCaja = (y: number) => FRANJA_ARRIBA + (y * FRANJA_ALTO) / 100;
  /** Lleva el punto (x, y)% hacia el centro de la foto y acerca, sin dejar
   *  ver el borde de la foto: el desplazamiento se topa en los bordes. */
  const lenteHacia = (x: number, y: number, s: number = escalaLente) => {
    const tope = (v: number) => Math.min(0, Math.max(100 - s * 100, v));
    return `translate(${tope(50 - s * x)}%, ${tope(45 - s * y)}%) scale(${s})`;
  };
  /* Con los dos lados del cuello encendidos la lente se centra ENTRE ellos:
   * centrada en uno, el otro quedaba fuera de la foto. */
  const conLente = enLaPrenda.filter((p) => p.acercar);
  const centroX =
    pos.acercar && conLente.length > 1
      ? conLente.reduce((a, p) => a + p.xPct, 0) / conLente.length
      : pos.xPct;
  const transformLente =
    acercarGrupo && grupo
      ? lenteHacia(grupo.cx, grupo.cy - 13 / sGrupo, sGrupo)
      : lenteHacia(centroX, yEnLaCaja(pos.yPct));
  /** El desplazamiento vertical (en %) que aplica la lente: el mismo de `lenteHacia`. */
  const tyLente = (() => {
    const yObj = acercarGrupo && grupo ? grupo.cy - 13 / sGrupo : yEnLaCaja(pos.yPct);
    return Math.min(0, Math.max(100 - sLente * 100, 45 - sLente * yObj));
  })();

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
    <div
      ref={editorRef}
      className="estudio-editor mt-2"
      data-paso-abierto={seccion === "donde" ? 2 : paso}
      data-seccion={seccion}
      data-subpaso={subpaso}
      data-estudio={enEstudio ? "si" : undefined}
      data-ventana={ventanaLogo ? "si" : undefined}
      data-con-prenda="si"
    >
      {/* El nombre de la prenda que se edita (Diego, 2026-11-24): título del
       * escenario, ARRIBA de él y nunca encima de la prenda. */}
      {enEstudio && <NombreDeLaPrenda partida={partida} tallaVista={renglon?.talla} />}
      {preguntaVacia && (
        <PosicionSinLogotipo
          partida={partida}
          vacia={{ sku: renglon.sku, talla: renglon.talla, clave: enfocada }}
          hayLogotipo
          onSi={() => contestarVacia(true)}
          onNo={() => contestarVacia(false)}
        />
      )}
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
      <DireccionDelEstudio.Provider value={direccion}>
        <div className="estudio-entrevista">
          <TiraDeSubpasos
            actual={subpaso}
            onIr={(id) => {
              if (id === "logotipo") {
                /* Lo mismo que el «Atrás» del estudio: vuelve a 4.1 sin borrar. */
                if (ventanaLogo) cerrarVentanaLogo();
                volverAlLogotipo();
              } else if (id === "estudio") irAlTamano();
              else onRevisar?.();
            }}
            motivos={{
              /* Lo mismo que pide «Siguiente: dónde va». */
              estudio:
                subpaso === "logotipo" && limiteDelTexto?.bloquea
                  ? limiteDelTexto.motivo
                  : subpaso === "logotipo" && !ventanaLogo && (!contestado3 || logoConBotonPropio)
                    ? logoConBotonPropio
                      ? "Termine el logotipo con su botón «Siguiente»."
                      : "Primero elige o sube el logotipo."
                    : null,
              revisar: motivoParaRevisar(partida, Boolean(onRevisar), nombreGenerar),
            }}
            pistas={{ revisar: todoGenerado(partida) ? null : PISTA_REVISAR_GENERA(nombreGenerar) }}
          />
          {enEstudio && (
            <div
              className="estudio-pestanas"
              role="tablist"
              aria-label="Estudio de bordado"
              data-testid="pestanas-del-estudio"
            >
              <button
                type="button"
                role="tab"
                aria-selected={seccion === "donde"}
                onClick={aPosiciones}
                data-testid="pestana-posicion"
                className="estudio-pestana"
              >
                <MapPin className="size-3.5" aria-hidden />
                Posición
              </button>
              {/* LA PISTA DE LOS PUNTOS, CHICA (Diego, 2026-11-24 noche: «en otro
               * lado o más chica, como en 2 renglones»). Era el estado vacío de
               * «Posición» en letra grande; ahora son dos renglones en la fila de
               * las pestañas, a la vista en las dos. Fuera del escenario: ahí no
               * van leyendas (DEFINIDO 2026-10-20). */}
              {/* ESTUDIO LIMPIO (v44 · P6): UNA línea de ayuda que cambia según
               * el paso, en vez de dos renglones fijos. */}
              {libresEnEstaVista.length > 0 && (
                <p className="estudio-pista-puntos ayuda-del-estudio" data-testid="ayuda-puntos">
                  <span>
                    {logoSel || seccion === "donde"
                      ? "Toca o arrastra a un punto verde · mantén para ver todas"
                      : "Ajusta la medida · toca el bordado para moverlo o quitarlo"}
                  </span>
                </p>
              )}
              <button
                type="button"
                role="tab"
                aria-selected={subpaso === "tamano"}
                disabled={!puedeAjustar}
                onClick={alAjustes}
                /* El contrato de las pruebas: era «Siguiente: tamaño» (4.2 → 4.3). */
                data-testid="continuar-posiciones"
                title={marcadas.length === 0 ? "Enciende al menos una parte" : undefined}
                className="estudio-pestana"
              >
                <Ruler className="size-3.5" aria-hidden />
                Tamaño y ajustes
              </button>
              <span
                className="estudio-pestanas__marca"
                data-en={subpaso === "tamano" ? "ajustes" : "posicion"}
                aria-hidden
              />
            </div>
          )}
          {/* LA FILA DEL ARTE (ola 24-nov, 2.ª vuelta de diseño): los logotipos para
           * asignar y «Subir nuevo bordado» salen del escenario y encabezan el panel
           * derecho; la prenda queda sola. Mismos componentes y handlers. */}
          {enEstudio && (
            <div className="estudio-arte-fila">
              {(seccion === "donde" || subpaso === "tamano") &&
                logotipos.length + bancoAjeno.length + textosEsperando.length > 0 && (
                  <LogotiposParaAsignar
                    logotipos={[...logotipos, ...bancoAjeno]
                      .map((g, i) => {
                        const sinPos = g.posiciones.some((x) => estacionadas.has(x.clave));
                        const src = srcDeMiniatura(g.e);
                        const puestas = g.posiciones.filter((x) => !estacionadas.has(x.clave));
                        return {
                          huella: g.huella,
                          nombre: g.e.arteDelCliente
                            ? `Arte del cliente${logotipos.length > 1 ? ` · ${i + 1}` : ""}`
                            : g.e.logoNombre || g.e.logo,
                          detalle:
                            i >= logotipos.length
                              ? /* 2026-12-09 · grupos de piezas: el logotipo de OTRO
                                 * grupo de esta misma prenda se reutiliza igual. */
                                banco
                                  .find((b) => b.huella === g.huella)
                                  ?.partidas.includes(partida.id)
                                ? "De otro grupo · tócalo y elige dónde va"
                                : "De otra prenda · no va en ésta"
                              : puestas.length === 0
                                ? "Sin posición"
                                : `${puestas.length === 1 ? "En" : `En ${puestas.length}:`} ${puestas
                                    .map((x) => x.nombre)
                                    .join(" · ")}`,
                          sinPosicion: sinPos,
                          miniatura: src ? (
                            <MiniaturaSiCarga
                              key={src}
                              src={src}
                              testId="miniatura-logotipo-para-asignar"
                              className="size-full rounded-md bg-white object-contain p-0.5"
                            />
                          ) : null,
                        };
                      })
                      .concat(
                        /* El texto que espera posición, con su propio texto por miniatura. */
                        textosEsperando.map((g) => {
                          const t = g.e.texto.texto.trim();
                          return {
                            huella: g.huella,
                            nombre: `Texto «${t}»`,
                            detalle: "Sin posición",
                            sinPosicion: true,
                            miniatura: (
                              <span
                                className="flex size-full items-center justify-center overflow-hidden rounded-md bg-white px-0.5 text-center text-[9px] leading-tight font-bold break-words text-foreground"
                                aria-hidden
                              >
                                {t}
                              </span>
                            ),
                          };
                        }),
                      )}
                    /* Se ve tomado sólo el que se tocó (o arrastró): el que la pantalla
                     * sugiere sola —uno solo, o el que espera posición— no se marca, para
                     * que soltarlo se vea y tocar una parte encendida la apague (2026-10-19). */
                    tomado={logoSel}
                    /* Tocar el logotipo tomado lo suelta (2026-10-19). */
                    onTomar={(h) => {
                      setLogoSel((s) => (s === h ? null : h));
                      setZonasPara((s) => (s === h ? null : h));
                    }}
                    onArrastrando={(h) => {
                      setArrastrandoTira(h);
                      /* Arrastrar también «toma»: al soltar, las zonas se van. */
                      if (!h) setZonasPara(null);
                    }}
                    onSoltar={() => setLogoSel(null)}
                    onSoltarEn={(h, parte, x, y) => {
                      const c = claveDeParteTop(parte);
                      if (c) return colocarEnClave(c, { huella: h });
                      if (parte === PARTE_MAS) return setHojaMas({ huella: h });
                      soltarLogotipoEn(h, parte, x, y);
                    }}
                    /* El fantasma a la escala con que caerá (Diego, 2026-10-23). */
                    anchoAlSoltar={(huella, parte) => {
                      const g = [...logotipos, ...bancoAjeno, ...textosEsperando].find(
                        (x) => x.huella === huella,
                      );
                      if (!g) return null;
                      const puesta = g.posiciones.find((x) => !estacionadas.has(x.clave))?.clave;
                      const clave = parte
                        ? (puntoDeParte(parte)?.destino ?? null)
                        : (puesta ?? enfocada);
                      return anchoEnPantallaPx(clave, g.e);
                    }}
                  />
                )}
              {/* «SUBIR NUEVO BORDADO» (Diego, 2026-10-21): junto a la tira, abre el 4.1
               * en su ventana y el logotipo nuevo se suma a los del pedido. */}
              {enEstudio && !ventanaLogo && (
                <div className="estudio-subir-nuevo mt-2 flex justify-center">
                  {caben && mapa.flatMap((x) => clavesDe(x)).some((c) => !renglon.elecciones[c]) ? (
                    <button
                      type="button"
                      data-testid="subir-nuevo-bordado"
                      data-variante="suave"
                      className="tela-boton-hilo"
                      onClick={subirNuevoBordado}
                    >
                      <Upload className="size-4" aria-hidden />
                      Subir LOGOTIPO o TEXTO
                    </button>
                  ) : (
                    !caben && (
                      <p
                        className="text-[12px] text-muted-foreground"
                        data-testid="tope-nuevo-bordado"
                      >
                        Ya van {MAX_LOGOTIPOS_POR_PEDIDO} logotipos en el pedido: es el máximo.
                      </p>
                    )
                  )}
                </div>
              )}
            </div>
          )}
          {enEstudio && colocadosSolos && (
            <p
              role="status"
              data-testid="colocado-solo"
              className="mt-1 text-[12px] font-semibold text-muted-foreground"
            >
              {colocadosSolos}
            </p>
          )}
          {enEstudio && ajustesSolos[enfocada] && (
            <p
              role="status"
              data-testid="ajustado-a-la-maxima"
              className="mt-1 text-[12px] font-semibold text-muted-foreground"
            >
              {ajustesSolos[enfocada]}
            </p>
          )}
          {/* EL RECUADRO «ESTE BORDADO VA EN LAS N TALLAS» SE FUE (Diego,
           * 2026-10-15). El bordado sigue yendo en todas las tallas de la
           * partida (`setEleccion`). La talla sí importa para la medida (tope
           * de la posición por talla, `topeDeLaPosicion`): «Ver en talla» vivió
           * en el menú de tamaño hasta el 2026-12-21 (sucursal, comentario 2);
           * hoy manda la talla más restrictiva (`topeMasChicoCm`). */}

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

          {/* ═══ ¿DÓNDE VA EL BORDADO? · SIEMPRE ABIERTO (v39, 6-E) ═══════════
           *
           * Era un paso del acordeón: se encogía en cuanto había una posición y
           * para marcar otra había que tocar «cambiar». Y era una rejilla de
           * botones donde «puesta», «enfocada» y «vacía» se distinguían por un
           * tono de borde; desde el mostrador no se sabía qué estaba encendido.
           *
           * Ahora es una lista de interruptores: verde y a la derecha es que esa
           * parte lleva bordado, gris y a la izquierda que no. Toda la fila se
           * toca. Las filas tienen siempre el mismo alto —el renglón de abajo
           * dice la medida o lo que lleva, nunca aparece ni desaparece—, así que
           * encender una no mueve a las demás. */}
          {seccion === "donde" && (
            <section
              className="estudio-posiciones"
              data-testid="paso-2"
              data-estado="abierto"
              aria-labelledby="titulo-posiciones"
            >
              <h3 id="titulo-posiciones" className="estudio-pregunta__texto">
                ¿Dónde va el bordado?
                <OrigenDelErp origen={delErp.origen} />
              </h3>
              {/* ── ESTA PRENDA NO TIENE POSICIONES PROPIAS ─────────────────────
               * Va pegado a las partes: es justo al elegir dónde va el bordado
               * cuando importa saber que el máximo no sale de esta prenda. */}
              {cobertura.medidaSinVerificar && (
                <p
                  role="alert"
                  data-testid="prenda-sin-posiciones"
                  className="mt-2.5 flex items-start gap-2 rounded-xl border border-dashed border-[var(--tela-aviso)] bg-warning/10 px-3 py-2.5 text-[12px] leading-relaxed font-medium text-warning-foreground"
                >
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>{cobertura.aviso}</span>
                </p>
              )}
              {!cobertura.medidaSinVerificar && mapa.length === 0 && (
                <p
                  role="alert"
                  data-testid="prenda-sin-posiciones"
                  className="mt-2.5 flex items-start gap-2 rounded-xl border border-dashed border-[var(--tela-aviso)] bg-warning/10 px-3 py-2.5 text-[12px] leading-relaxed font-medium text-warning-foreground"
                >
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span>
                    {AVISO_SIN_POSICIONES}
                    {tecnicaGuia ? ` No hay ninguna para ${tecnicaGuia.toLowerCase()}.` : ""}
                  </span>
                </p>
              )}
              {/* LA BOTONERA DE POSICIONES SE FUE (Diego, 2026-11-24, orden 9): el punto
               * verde es la única forma. Toque = su posición más usada; clic
               * derecho (PC) o mantener presionado (tablet) = las 6 más usadas de
               * esa región para lo que se asigna, logo o texto; arrastrar mueve. */}
              {/* La instrucción de los puntos se mudó al escenario (24-nov noche):
               * `ayuda-puntos`, pista chica de 2 renglones bajo la prenda. */}
              {/* REGIONES DEL ERP QUE LA FOTO NO SABE DIBUJAR: se dicen en una
               * línea gris en vez de callarlas (restricciones-posiciones.ts). */}
              {delErp.sinVista && (
                <p
                  className="mt-1.5 text-[11px] leading-snug text-muted-foreground"
                  data-testid="regiones-sin-vista"
                >
                  {delErp.sinVista}
                </p>
              )}
              {/* LAS PARTES DE TODOS LOS DÍAS, A LA VISTA; LAS DEMÁS, A UN TOQUE.
               * Con las catorce abiertas la lista empujaba «¿qué va?» fuera de la
               * pantalla. Una parte poco usada que ya está encendida se queda a
               * la vista aunque esto esté plegado. */}
              {renglon.recorte &&
                [enfocada, ...Object.keys(renglon.elecciones)].some(posicionEnZonaDeCorte) && (
                  <p
                    role="alert"
                    data-testid="aviso-corte-de-manga-posicion"
                    className="mt-2.5 flex items-start gap-2 rounded-xl border border-dashed border-[var(--tela-aviso)] bg-warning/10 px-3 py-2.5 text-[12px] leading-relaxed font-medium text-warning-foreground"
                  >
                    <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span>{AVISO_CORTE_EN_POSICION}</span>
                  </p>
                )}
              {/* «SIGUIENTE: TAMAÑO» SE FUE (2026-10-20): la pestaña «Tamaño y ajustes»
               * del estudio hace lo mismo y lleva su `data-testid`. */}
            </section>
          )}

          {/* ═══ ¿QUÉ VA? · SU PROPIA SECCIÓN ════════════════════════════════
           * Arriba, las partes encendidas como pestañas —se toca una para
           * trabajarla. «← Posiciones» se quitó (Diego, 2026-10-15 noche): el
           * «Atrás» de la barra ya regresa un sub-paso exacto. En 4.3 la tira
           * no se pinta: la lista logotipo × posición del menú la cubre. */}
          {/* En 4.1 sin ningún logotipo todavía no se pinta (v44 H15): la
           * posición se decide en 4.2 y «Todavía sin logotipo» adelantaba un paso. */}
          {seccion === "que" &&
            paso !== 4 &&
            !tarjetaDelLogo &&
            !(paso === 3 && !marcadas.some((x) => conContenido(renglon.elecciones[x.clave]))) && (
              <nav
                className="estudio-que__posiciones"
                aria-label="Posiciones del bordado"
                data-testid="tira-de-posiciones"
              >
                {marcadas.map((x) => {
                  const e = renglon.elecciones[x.clave]!;
                  /* LA TACHITA (Diego, 2026-11-23: «le piqué por error a agregar un
                   * texto más y no me deja regresar»). Vacía se quita de un toque
                   * (no se pierde nada); con algo puesto, pide confirmar. */
                  const quitarEsta = () => {
                    const hacer = () => {
                      const otra = marcadas.find((m) => m.clave !== x.clave)?.clave;
                      quitarConDeshacer(x.clave, x.nombre);
                      /* Sólo si la enfocada ya no existe (C44). */
                      if (otra && enfocada === x.clave) setEnfocada(otra);
                    };
                    if (!conContenido(e)) return hacer();
                    setConfirmar({
                      titulo: `¿Quitar ${x.nombre}?`,
                      detalle: `Se quita lo que lleva esta posición (${queLlevaDe(e)}); las demás se quedan.`,
                      accion: hacer,
                    });
                  };
                  return (
                    <span key={x.clave} className="relative inline-flex">
                      <button
                        aria-label={`Quitar ${x.nombre}`}
                        data-testid="quitar-posicion-de-la-tira"
                        type="button"
                        onClick={quitarEsta}
                        className="press absolute -right-2 -top-2 z-10 grid size-7 place-items-center rounded-full border border-border bg-background text-sm font-bold text-foreground shadow"
                      >
                        ×
                      </button>
                      <button
                        type="button"
                        onClick={() => enfocar(x.clave)}
                        aria-pressed={x.clave === enfocada}
                        aria-label={`Editar ${x.nombre}`}
                        data-listo={conContenido(e) ? "si" : undefined}
                        className="press estudio-que__chip"
                      >
                        <span className="estudio-que__nombre">
                          {x.nombre}
                          <PuntoDeCargo cargo={cargoDe(x.clave)} />
                        </span>
                        <span className="estudio-que__estado">{queLlevaDe(e)}</span>
                        {/* Puño en manga corta: la prenda no tiene dónde llevarlo
                         * (`calibracion-por-modelo.ts`); no se pinta y se dice. */}
                        {x.sinLugarEnElModelo && (
                          <span
                            className="estudio-que__estado"
                            data-testid="sin-lugar-en-la-prenda"
                          >
                            {x.sinLugarEnElModelo}
                          </span>
                        )}
                        {/* LA CLAVE DEL LOGOTIPO EN LA PESTAÑA (v40, 6-D). */}
                        {e.modo === "imagen" && (e.logo || e.arteDelCliente) && (
                          <ClaveDeLogo
                            clave={e.arteDelCliente ? null : e.logo}
                            arteDelCliente={e.arteDelCliente}
                            className="estudio-que__clave"
                          />
                        )}
                      </button>
                    </span>
                  );
                })}
              </nav>
            )}

          {porQuitar && (
            <ConfirmarAccion
              titulo={
                porQuitar.subido
                  ? `¿Quitar el logotipo ${porQuitar.logo}? Se va a perder el logotipo que subiste.`
                  : porQuitar.texto
              }
              detalle={porQuitar.subido ? porQuitar.texto : undefined}
              seguro="Cancelar"
              destruir="Sí, quitar"
              onCancelar={() => setPorQuitar(null)}
              onConfirmar={quitarLogotipoConfirmado}
              testId="confirmar-quitar-logotipo"
              seguroTestId="no-quitar-logotipo"
              destruirTestId="si-quitar-logotipo"
            />
          )}
          {confirmar && (
            <ConfirmarAccion
              titulo={confirmar.titulo}
              detalle={confirmar.detalle}
              seguro="Cancelar"
              destruir="Sí, quitar"
              onCancelar={() => setConfirmar(null)}
              onConfirmar={() => {
                const a = confirmar.accion;
                setConfirmar(null);
                a();
              }}
              testId="confirmar-perder-logotipo"
              seguroTestId="no-perder-logotipo"
              destruirTestId="si-perder-logotipo"
            />
          )}
          {/* C47 · UNA POSICIÓN, UN BORDADO (comentario 18, 2026-12-21): dos
           * bordados que se enciman a tamaño real se dicen aquí, con las salidas
           * del menú del punto (reducir o mover al tocarlo; otra posición con el
           * selector de mover). No avanza nada solo (C44). */}
          {encimadosAqui.length > 0 && (
            <div role="alert" className="estudio-deshacer" data-testid="aviso-encimado">
              <span>{motivoEncimado(encimadosAqui[0]!)}</span>
              <button
                type="button"
                className="estudio-deshacer__boton"
                data-testid="encimado-reducir-o-mover"
                onClick={() => enfocar(encimadosAqui[0]!.b)}
              >
                Reducir o mover
              </button>
              <button
                type="button"
                className="estudio-deshacer__boton"
                data-testid="encimado-otra-posicion"
                onClick={() => setSelector({ modo: "mover", desde: encimadosAqui[0]!.b })}
              >
                Otra posición
              </button>
            </div>
          )}
          {deshacer && (
            <SobreLaPantalla>
              <div role="status" className="estudio-deshacer" data-testid="deshacer-posicion">
                <span>
                  Se {deshacer.reemplazo ? "reemplazó" : "quitó"} el bordado de{" "}
                  <b>{deshacer.nombre.toLowerCase()}</b>.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    for (const q of deshacer.quitadas) {
                      /* Un reemplazo vuelve EXACTO: se quita el nuevo antes de
                       * devolver el anterior (setEleccion mezcla). */
                      if (deshacer.reemplazo) quitarPosicion(partida.id, renglon.sku, q.clave);
                      setEleccion(partida.id, renglon.sku, q.clave, q.e);
                    }
                    /* Regresa también lo contestado en «¿Qué lleva?» (C44). */
                    setQueVaElegido((m) => {
                      const n = { ...m };
                      for (const q of deshacer.quitadas)
                        n[`${partida.id}:${renglon.sku}:${q.clave}`] = true;
                      return n;
                    });
                    enfocar(deshacer.quitadas[0]!.clave);
                    setDeshacer(null);
                  }}
                  className="estudio-deshacer__boton"
                >
                  Deshacer
                </button>
              </div>
            </SobreLaPantalla>
          )}

          {seccion === "que" && el && (
            <>
              {/* RESUMEN: la ayuda ya no repite las dos opciones de abajo
               * ("Un logotipo del catálogo, el arte del cliente, o un texto
               * bordado" vs. los botones "Un logotipo"/"Un texto"); solo
               * agrega lo que los botones no dicen —que "Un logotipo" cubre
               * tanto el catálogo como el arte que trae el cliente—. El aviso
               * de que el estudio limpia el arte del cliente se quita: es una
               * ayuda que se lee una vez en la vida y el propio botón AJUSTAR
               * LOGOTIPO, cuando aplica, ya lleva ahí a esa pantalla. */}
              {/* EN «TAMAÑO EN LA PRENDA» EL LOGOTIPO QUEDA COMO RENGLÓN CONTESTADO
               * (con hilos, digitalización y fondo en `estado-logo`): el sub-paso
               * no debe esconder en qué va el arte. Tocarlo regresa a «Logotipo». */}
              {/* En 4.3 el «Qué va» contestado ya no se pinta aparte: el logotipo
               * vive en la lista y el inspector del menú único (2026-10-15 noche). */}
              {(paso === 3 || (contestado3 && paso !== 4)) && (
                <Bloque
                  n={3}
                  /* Con el arte del cliente ya subido el paso ES el estudio de
                   * arreglo (Diego, 2026-10-23): la pregunta ya se contestó. */
                  titulo={
                    tarjetaDelLogo && el.modo === "imagen"
                      ? "Así quedó tu logotipo"
                      : el.modo === "imagen" && el.arteDelCliente && !!el.logo
                        ? "Arreglo del logotipo"
                        : pendienteQueVa
                          ? "¿Qué lleva esta posición?"
                          : el.modo === "texto"
                            ? "¿Qué texto lleva?"
                            : "¿Qué logotipo lleva?"
                  }
                  corto="Qué va"
                  ayuda={
                    tarjetaDelLogo && el.modo === "imagen"
                      ? undefined
                      : el.modo === "imagen" && el.arteDelCliente && !!el.logo
                        ? "Cambia el fondo, la medida o el recorte; se guarda hasta el cierre."
                        : !pendienteQueVa && el.modo === "texto"
                          ? "Escribe el texto; la letra y el hilo salen del catálogo del ERP."
                          : "Elige logotipo o texto."
                  }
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
                  {!(el.modo === "imagen" && el.arteDelCliente && !!el.logo) && (
                    /* «¿QUÉ LLEVA?» ESTRICTA (Diego, 2026-10-28 y 2026-11-14):
                     * Logotipo · Texto, grandes y animadas; nada elegido por
                     * omisión. Al pasar de logotipo a texto se sigue pidiendo
                     * confirmación de pérdida. */
                    <QueVaEnLaPosicion
                      plegada={queVaPlegada}
                      valor={pendienteQueVa ? null : el.modo}
                      onElegir={(q: QueVa) => {
                        if (
                          q === "texto" &&
                          ventanaLogo &&
                          nuevoBordado?.clave === ventanaLogo &&
                          !conContenido(el)
                        )
                          return textoDesdeLaVentana();
                        setQueVaElegido((m) => ({ ...m, [llaveQueVa]: true }));
                        if (q === el.modo) return;
                        /* 2026-11-24 · «Texto» sobre un logotipo (copiado o
                         * de catálogo) ya no lo borra: el texto entra junto a
                         * él en su pecho (`texto-sobre-logo.ts`). */
                        const cambio =
                          q === "texto" && el.modo === "imagen"
                            ? cambioATexto({
                                llevaLogotipo: conContenido(el),
                                hayTextoLibre: hayTextoLibreEnElPecho(),
                              })
                            : "cambiar";
                        if (cambio === "agregar-junto") agregarTextoEnElPecho();
                        else if (cambio === "confirmar-reemplazo")
                          setConfirmar({
                            titulo: `¿Quitar el logotipo ${nombreDelLogotipo(el)}?`,
                            detalle:
                              "Esta prenda no tiene posición de texto libre junto al logotipo: al cambiar a «Texto» esta posición deja el logotipo.",
                            accion: () =>
                              setEleccion(partida.id, renglon.sku, enfocada, { modo: q }),
                          });
                        else if (q === "texto" && el.modo === "imagen")
                          siNoSePierde(
                            [enfocada],
                            () => setEleccion(partida.id, renglon.sku, enfocada, { modo: q }),
                            "Al cambiar a «Texto» esta posición deja el logotipo.",
                          );
                        else setEleccion(partida.id, renglon.sku, enfocada, { modo: q });
                      }}
                    />
                  )}
                  {/* Mientras la compuerta esté cerrada no se enseña nada más.
                   * SIN `key` en la envoltura: el `<Logo>` no se desmonta al
                   * contestar y su flujo (QR en curso, camino, mapa) sigue vivo. */}
                  {!pendienteQueVa && (
                    <div className="que-va__panel mt-3" data-que={el.modo}>
                      {el.modo === "imagen" ? (
                        <Logo
                          /* Un `Logo` por posición: con varios logotipos en la
                           * prenda, su estado interno (camino automático, mapa
                           * leído) no se cruza de uno a otro. */
                          key={`${renglon.sku}:${enfocada}`}
                          /* «Cambiar hilos» del carrito (2026-12-14): una sola vez. */
                          abrirEnHilos={hilosPorAbrir && enfocada === intencion?.clave}
                          onHilosAbiertos={() => setHilosPorAbrir(false)}
                          pedirReemplazo={reemplazo?.clave === enfocada ? reemplazo.n : 0}
                          pedirEditar={editarEn?.clave === enfocada ? editarEn.n : 0}
                          onEditarAtendido={() => setEditarEn(null)}
                          /* Quitar de esta posición (Diego, 2026-11-13): la misma
                           * regla que la «×» sobre la prenda, también para un
                           * logotipo copiado de «Comprar otra vez». */
                          onQuitarDeLaPosicion={() => quitarDeLaPrenda(enfocada)}
                          {...(el?.logo && caben
                            ? {
                                onAgregarOtro: () => {
                                  setPorReemplazar(null);
                                  setSelector(null);
                                  agregarOtroLogotipo();
                                },
                              }
                            : {})}
                          {...(!ventanaLogo && hayTextoLibreEnElPecho()
                            ? { onAgregarTexto: agregarTextoEnElPecho }
                            : {})}
                          onReemplazoAtendido={() => setReemplazo(null)}
                          el={el}
                          sku={renglon.sku}
                          talla={renglon.talla}
                          cliente={encabezado.cliente}
                          onRetener={setReteniendo}
                          onAlTamano={alTerminarElLogo}
                          onAvanceEnPantalla={setLogoConBotonPropio}
                          onTarjetaEnPantalla={setTarjetaDelLogo}
                          volverALaTarjeta={ventanaLogo ? 0 : regresoALaTarjeta}
                          saludados={saludados}
                          /* La elección es la fuente; el registro de la pantalla, respaldo. */
                          mapaLeido={el.mapaHilos ?? mapas[enfocada] ?? null}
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
                          fondoDelArte={el.fondo ?? fondos[enfocada] ?? null}
                          setFondoDelArte={(f) => {
                            setFondos((p) => ({ ...p, [enfocada]: f }));
                            recordarFondo(partida.id, enfocada, f);
                            setEleccion(partida.id, renglon.sku, enfocada, { fondo: f });
                          }}
                          setSalidaDelPortal={(s) =>
                            recordarSalidaDelPortal(partida.id, enfocada, s)
                          }
                          setEleccionDelArte={(x) =>
                            recordarEleccionDelArte(partida.id, enfocada, x)
                          }
                          onAjusteDelBordado={(parche) =>
                            setEleccion(partida.id, renglon.sku, enfocada, parche)
                          }
                          lugarElegido={enfocadaSinPosicion ? "Sin posición" : pos.nombre}
                          onSinLogotipo={cancelarOtroLogotipo}
                          /* EL VECTOR TAMBIÉN SE ANOTA CONTRA EL ARTE. Es lo que va
                           * dentro de la carpeta de Diseño, y sin esto se quedaba en
                           * el estudio: se trazaba, se enseñaba y se perdía al
                           * cerrar. No vive en el estado de este componente porque
                           * nadie de esta pantalla lo pinta —lo pinta el cierre—. */
                          setArteVectorial={(a) => recordarArteVectorial(partida.id, enfocada, a)}
                          onEstado={(texto) => setEnQueVa(texto ? { pos: enfocada, texto } : null)}
                          cmDestino={cmDeTamano(pos, el.tamano)}
                          onElegir={(
                            logo,
                            logoNombre,
                            arteDelCliente,
                            arte,
                            recodificar,
                            delOriginal,
                          ) =>
                            setEleccion(partida.id, renglon.sku, enfocada, {
                              logo,
                              logoNombre,
                              arteDelCliente,
                              /* Recodificado de otra tienda (PB 10609, 2026-10-27): la
                               * técnica y el escalón del original; la medida viene en `arte`. */
                              ...(delOriginal?.tipo ? { tipo: delOriginal.tipo } : {}),
                              ...(delOriginal?.tamano ? { tamano: delOriginal.tamano } : {}),
                              /* Recodificación de otra sucursal (2026-10-16); otro logo la quita. */
                              recodificar: recodificar ?? null,
                              /* Del catálogo y de esta sucursal: de cuál (2026-12-09). */
                              logoDeSucursal:
                                !arteDelCliente && !recodificar && delOriginal?.deSucursal
                                  ? { clave: logo, sucursal: delOriginal.deSucursal }
                                  : null,
                              /* El contorno solo se escribe cuando de verdad hubo uno.
                               * Un logotipo del catálogo no lo trae, y sobrescribir
                               * con `undefined` borraría el del arte anterior. */
                              ...(arte ? { arte } : {}),
                            })
                          }
                        />
                      ) : (
                        <>{editorDeTexto(false)}</>
                      )}
                    </div>
                  )}
                </Bloque>
              )}

              {/* «AGREGAR OTRO LOGOTIPO» (2026-10-07). Sin el apartado «Logotipos de
               * este pedido» ni sus datos del alta (descripción y tela de muestra):
               * Diego, 2026-10-15 tarde, eso sólo va en el resumen del pedido
               * (cierre/DatosDelAltaEnElCierre.tsx, cierre/TelasDeMuestra.tsx). Los
               * logotipos elegidos se ven en 4.2, flotando junto a la prenda.
               * Navegar y elegir posición: no es uno de los 6 toques. */}
              {/* «+ TEXTO» JUNTO AL LOGOTIPO (Diego, 2026-11-23): un texto en el
               * mismo pecho, en su clave de TEXTO, sin reemplazar el logotipo.
               * Tope de 3 renglones por prenda, con su aviso fijo. */}
              {/* Sólo en el estudio (v44 · P6): en el resultado y los hilos del
               * logotipo era un botón fuera de lugar. */}
              {/* Con «Tamaño y ajustes» abierto (paso 4) el botón vive DENTRO del
               * panel (v45): aquí lo tapaba la hoja en iPad 1180×820 y 1536×730. */}
              {/* v51: con la tarjeta del logotipo a la vista, «+ Texto» vive en
               * ella, junto a «Agregar otro logotipo» (un solo lugar). */}
              {paso !== 4 && !tarjetaDelLogo && textoEnElPecho}
              {paso === 3 && logotipos.length > 0 && (
                <div className="mt-3" data-testid="otro-logotipo">
                  {/* SIN CUENTA NI TIRA (Diego, 2026-10-24): «quita lo de abajo que dice
                   * 1 de 10 logotipos del pedido y el arte del cliente». La cuenta y las
                   * miniaturas (2026-10-15) se fueron; los logotipos del pedido se ven
                   * en la bandeja del Estudio de bordado. */}
                  {avisoMismoLogo && (
                    <p className="mt-2 text-[12px] text-warning-foreground" role="status">
                      Se apagó «mismo logotipo en todas»: cada posición lleva ahora su propio
                      logotipo.
                    </p>
                  )}
                  {/* En la tablet la barra fija de «Atrás» tapaba este «+» y el toque
                   * no le llegaba (Diego, 2026-10-29). Con «¿Así está bien?» o el
                   * arreglo a la vista, «Agregar otro logotipo» vive DENTRO de esa
                   * pantalla (`Logo`) y este no se dibuja; el arreglo lo esconde
                   * por CSS (`.agregar-otro`). */}
                  {el?.logo &&
                    !logoConBotonPropio &&
                    (caben ? (
                      <button
                        type="button"
                        data-testid="agregar-otro-logotipo"
                        onClick={() => {
                          setPorReemplazar(null);
                          setSelector(null);
                          agregarOtroLogotipo();
                        }}
                        /* UN «+» CON LEYENDA FLOTANTE (Diego, 2026-10-24): en lugar del
                         * botón a lo ancho. El nombre accesible sigue siendo el mismo. */
                        aria-label="Agregar otro logotipo"
                        className="agregar-otro press"
                      >
                        <span className="agregar-otro__mas" aria-hidden>
                          <Plus className="size-6" strokeWidth={2.5} />
                        </span>
                        <span className="agregar-otro__leyenda" aria-hidden>
                          Agrega otro logotipo
                        </span>
                      </button>
                    ) : (
                      <p
                        className="mt-2 text-[12px] text-muted-foreground"
                        data-testid="tope-de-logotipos"
                      >
                        Ya van {MAX_LOGOTIPOS_POR_PEDIDO} logotipos en el pedido: es el máximo.
                      </p>
                    ))}
                  {selector && (
                    <div
                      className="mt-3 rounded-xl border border-primary bg-background p-3"
                      data-testid="selector-de-posicion"
                      role="dialog"
                      aria-label="¿En qué posición va?"
                    >
                      <p className="text-[14px] font-bold text-foreground">
                        {selector.modo === "agregar"
                          ? "¿En qué posición va el logotipo nuevo?"
                          : "¿A qué posición se mueve?"}
                      </p>
                      {selector.modo === "agregar" && yaGenerado && (
                        <p
                          className="mt-1 text-[12px] text-warning-foreground"
                          data-testid="aviso-regenerar"
                        >
                          Al agregar otro logotipo hay que generar y firmar otra vez.
                        </p>
                      )}
                      <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                        {filasDelSelector
                          .filter((f) => selector.modo === "agregar" || !f.k)
                          .map((f) => (
                            <li key={f.p.nombre}>
                              <button
                                type="button"
                                data-testid="posicion-para-logotipo"
                                data-nombre={f.p.nombre}
                                data-ocupada={f.ocupada ? "si" : "no"}
                                disabled={Boolean(f.bloqueo)}
                                title={f.bloqueo?.motivo}
                                onClick={() => elegirEnSelector(f)}
                                className="touch press flex min-h-11 w-full flex-col items-start rounded-xl border border-border bg-card px-3 py-2 text-left disabled:opacity-50"
                              >
                                <span className="text-[13px] font-bold text-foreground">
                                  {f.p.nombre}
                                </span>
                                <span className="text-[11px] text-muted-foreground">
                                  {f.bloqueo
                                    ? f.bloqueo.chip
                                    : f.ocupada
                                      ? porReemplazar === f.p.clave
                                        ? `«Reemplazar logotipo»: toca otra vez y ${f.logoNombre} sale (con Deshacer)`
                                        : `Ya lleva: ${f.logoNombre}`
                                      : "Libre"}
                                </span>
                              </button>
                            </li>
                          ))}
                      </ul>
                      <button
                        type="button"
                        onClick={cerrarSelector}
                        data-variante="suave"
                        className="tela-boton-hilo mt-2"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* SIGUIENTE: del logotipo al tamaño sobre la prenda. Es navegar,
               * no uno de los 6 toques: elegir el logotipo ya fue su toque. */}
              {paso === 3 && (
                <div className="estudio-subpasos__acciones" data-testid="acciones-logotipo">
                  {avisoTexto && avisoTexto.clave === enfocada && el?.modo === "texto" && (
                    <div className="relative w-full">
                      <AvisoDeAjuste
                        arriba={avisoTexto.tipo !== "letra"}
                        ancla={[
                          `[data-testid="medida-${avisoTexto.renglonN}"]`,
                          `[data-testid="texto-renglon-${avisoTexto.renglonN}"]`,
                        ]}
                        titulo={
                          avisoTexto.tipo === "letra"
                            ? "Ajustamos el tamaño de la letra"
                            : "El texto no cabe en esta posición"
                        }
                        razon={avisoTexto.razon}
                        pidio={avisoTexto.pidio}
                        quedo={
                          avisoTexto.tipo === "letra"
                            ? `${avisoTexto.quedaCm} cm · ${avisoTexto.a}`
                            : null
                        }
                        testid="texto-ajustado"
                        onAceptar={() => setAvisoTexto(null)}
                        extra={
                          avisoTexto.tipo === "renglones" ? (
                            <button
                              type="button"
                              className="aviso-ajuste__extra"
                              data-testid="texto-ajustado-partir"
                              onClick={() => {
                                setEleccion(partida.id, renglon.sku, enfocada, {
                                  texto: avisoTexto.texto,
                                });
                                setAvisoTexto(null);
                              }}
                            >
                              Partir en 2 renglones
                            </button>
                          ) : undefined
                        }
                      />
                    </div>
                  )}
                  {/* Se esconde mientras el resultado o Hilos están a la vista:
                   * ahí el único botón de avanzar es el suyo (Diego 2026-10-07).
                   * UNA SOLA BARRA ABAJO (DEFINIDO 2026-12-01 noche): el botón y su
                   * motivo se pintan DENTRO de la barra de «Atrás» (ranura
                   * `data-ranura-principal` de Paso3Bordado), no en bandeja aparte. */}
                  {!logoConBotonPropio &&
                    enLaBarra(
                      <>
                        {limiteDelTexto?.motivo && (
                          <p
                            role={limiteDelTexto.bloquea ? "alert" : "status"}
                            data-testid="limite-de-medida"
                            data-bloquea={limiteDelTexto.bloquea ? "si" : "no"}
                            className="estudio-acciones__motivo text-[13px] font-semibold text-destructive"
                          >
                            {limiteDelTexto.motivo}
                          </p>
                        )}
                        <button
                          type="button"
                          disabled={!contestado3 || Boolean(limiteDelTexto?.bloquea)}
                          title={limiteDelTexto?.motivo ?? undefined}
                          onClick={irAlTamano}
                          data-testid="siguiente-al-tamano"
                          data-avanza="si"
                          className="tela-boton-hilo estudio-siguiente-grande"
                        >
                          Siguiente: dónde va
                          <ArrowRight className="flecha size-5" strokeWidth={2.5} />
                        </button>
                      </>,
                    )}
                </div>
              )}

              {/* RESUMEN: la ayuda decía "el tamaño en centímetros es el real
               * de esa parte de la prenda", pero cada botón de tamaño ya
               * enseña su cm justo debajo de la etiqueta: quitarla no calla
               * ningún dato, lo deja en un solo lugar. */}
              {/* ═══ 4.3 · EL MENÚ DE TAMAÑO (Diego, 2026-10-15) ═══════════════
               * Un solo menú: lista de logotipos × posición arriba, inspector de
               * la fila abajo. Sincronizado con la prenda: tocar un logotipo en
               * la prenda enfoca su posición (`enfocar`) y el menú selecciona su
               * fila; elegir una fila cambia talla y posición enfocadas, y la
               * prenda la resalta. «Ver en talla» se quitó el 2026-12-21.
               * Lógica en `lib/menu-de-tamano.ts`; pantalla en `MenuDeTamano.tsx`. */}
              {paso === 4 && (
                <section
                  className="tela-escena__paso vidrio-menu"
                  data-testid="paso-4"
                  data-estado="abierto"
                  data-paso={4}
                >
                  {/* 9-dic-2026 · hilo que se pierde sobre la prenda: sólo aviso. */}
                  {/* Mientras se contesta «¿Dónde va el texto?» va en un renglón
                   * plegable: la pregunta cabe sin scroll a 1536×730. */}
                  <AvisoHiloContraPrenda
                    partida={partida}
                    compacto={Boolean(ubicando && !ubicando.puesto)}
                  />
                  {/* v44 · P7 · LA ZONA ÚNICA DE AVISOS: un aviso a la vez, por prioridad. */}
                  {enEstudio && (
                    <ZonaDeAvisos
                      partidaId={partida.id}
                      sku={renglon.sku}
                      modelo={partida.modelo}
                      talla={renglon.talla}
                      posiciones={posicionesParaAvisos}
                      otras={mapa.flatMap((p0) => {
                        const d = dibujarEnSuFamilia(p0, renglon.sku);
                        if (d.sinLugarEnElModelo) return [];
                        return [
                          {
                            clave: d.clave,
                            nombre: d.nombre,
                            vista: vistaDe(d) as PosicionParaAvisos["vista"],
                            u: d.xPct / 100,
                            v: d.yPct / 100,
                            maxCm: d.maxCm ?? null,
                          },
                        ];
                      })}
                      adaptados={avisosAdaptados}
                      confirmados={new Set(avisosConfirmados.map((x) => x.confirmacion.avisoId))}
                      capa={cajaCoordRef.current}
                      vistaMostrada={vistaMostrada}
                      onConfirmar={(a) =>
                        confirmarAviso({
                          id: a.id,
                          donde: a.donde,
                          lineaCliente: a.lineaCliente,
                          mensaje: a.mensaje,
                        })
                      }
                      onAlternativa={(de, a) => {
                        if (conContenido(renglon.elecciones[a]) && !estacionadas.has(a)) return;
                        moverA(de, a);
                      }}
                      onReducir={(clave, m) => {
                        const e = renglon.elecciones[clave];
                        if (!e) return;
                        const base = e.arte ?? ARTE_SIN_CONTORNO;
                        setEleccion(partida.id, renglon.sku, clave, {
                          ...e,
                          arte: {
                            ...base,
                            anchoCm: Math.round(m.anchoCm * 10) / 10,
                            altoCm: Math.round(m.altoCm * 10) / 10,
                            medidaFijada: true,
                            medidaSugerida: false,
                            posicionAjuste: base.posicionAjuste ?? clave,
                          },
                        });
                      }}
                      onImpide={marcarImpedidas}
                    />
                  )}
                  {/* «+ TEXTO EN EL PECHO» DENTRO DEL PANEL (v45, 30-nov): fuera de él
                   * quedaba tapado por «Tamaño y ajustes». Ninguna capacidad se pierde. */}
                  {textoEnEstudio === enfocada && el?.modo === "texto"
                    ? textoEnElEstudio
                    : textoEnElPecho}
                  {textoEnEstudio === enfocada && el?.modo === "texto" ? null : (
                    <MenuDeTamano
                      partidas={[partida]}
                      lista={lista}
                      resolverPosicion={(f) =>
                        f.partidaId === partida.id &&
                        f.clave === enfocada &&
                        f.skus.includes(renglon.sku)
                          ? pos
                          : posicionDeClave(f.clave, f.skus[0])
                      }
                      seleccion={{ partidaId: partida.id, clave: enfocada, sku: renglon.sku }}
                      onSeleccion={(s) => {
                        setSku(s.sku);
                        setEnfocada(s.clave);
                      }}
                      onCambiar={(fila, parche) =>
                        aplicarEnFila(fila, parche).forEach((l) =>
                          setEleccion(l.id, l.sku, l.posicion, l.parche, l.soloEsta),
                        )
                      }
                      arteConMedidaDeTamano={arteConMedidaDeTamano}
                      medidaEnTalla={delErp.medidaEnTalla}
                      medidaViva={delErp.medidaViva}
                      ruedaRef={ruedaMedidaRef}
                      onAro={setAroFila}
                      /* 2026-11-24 · El pedido Fast se marca en la hoja final (CarritoHoja), no aquí. */
                      accionesDelInspector={(() => {
                        const g = logotipos.find((x) =>
                          x.posiciones.some((y) => y.clave === enfocada),
                        );
                        return g ? accionesDelLogotipo(g, "tamano") : null;
                      })()}
                      avisoDelInspector={(() => {
                        /* «Pasar a Pecho izquierdo 1» es de LOGOTIPOS: con un texto
                         * mandaba el texto a la clave del logotipo y lo pisaba
                         * (Diego, 25-nov: «elimina el logotipo que ya había»). */
                        if (renglon.elecciones[enfocada]?.modo === "texto") return null;
                        const sub = subposicionDe(enfocada);
                        /* «PECHO IZQUIERDO · CAMBIAR POSICIÓN EXACTA» (Diego, 2026-12-01
                         * noche): soltar puso la principal; aquí se elige otra con el
                         * mismo menú del punto que antes se abría al soltar. */
                        const ex = exactaPorCambiar(enfocada);
                        const cambiar = ex ? (
                          <button
                            type="button"
                            className="estudio-cambiar-exacta"
                            data-testid="cambiar-exacta"
                            data-clave={ex.clave}
                            data-zona={ex.zona}
                            onClick={(ev) => {
                              const r = ev.currentTarget.getBoundingClientRect();
                              abrirCambiarExacta(ex.clave, r.left, r.bottom + 4);
                            }}
                          >
                            {ex.zona} · cambiar posición exacta
                          </button>
                        ) : null;
                        if (!sub) return cambiar;
                        return (
                          <>
                            {cambiar}
                            {
                              /* COMPACTO (prod 24-nov: el aviso de 5 renglones empujaba
                               * «Tamaño y ajustes» a desplazarse a 1536×730): el tope en
                               * letra chica y el botón de un toque a la derecha; la
                               * descripción del ERP va en el `title` (y en el menú del
                               * punto, donde se eligió). Regla del tope:
                               * `ManualMedidasEditor.cs:599-683`. */
                              <p
                                className="estudio-subposicion estudio-subposicion--linea"
                                role="status"
                                data-testid="aviso-subposicion"
                                data-principal={sub.principal}
                                title={sub.descripcion}
                              >
                                <span>
                                  <b>Subposición</b>
                                  {sub.maxCm != null &&
                                    ` · máx. ${sub.maxCm} cm${
                                      sub.maxPrincipal != null && sub.maxPrincipal !== sub.maxCm
                                        ? ` (${sub.zona} 1: ${sub.maxPrincipal} cm)`
                                        : ""
                                    }`}
                                </span>
                                <button
                                  type="button"
                                  className="tela-boton-hilo"
                                  data-variante="suave"
                                  data-testid="pasar-a-la-principal"
                                  onClick={() => moverA(enfocada, sub.principal)}
                                >
                                  Pasar a {sub.zona} 1
                                </button>
                              </p>
                            }
                          </>
                        );
                      })()}
                      inspectorDeTexto={(() => {
                        const et = renglon.elecciones[enfocada];
                        if (et?.modo !== "texto") return null;
                        const op = opcionesDeClaveDeTexto(listaValida(lista)).find(
                          (o) => o.clave === et.texto.clave,
                        );
                        const lineas = et.texto.texto.split("\n").filter((x) => x.trim());
                        return (
                          <div className="menu-tam__texto" data-testid="inspector-del-texto">
                            <div className="menu-tam__cabeza">
                              <span className="menu-tam__etiqueta">Texto</span>
                              <span
                                className="menu-tam__medida"
                                data-testid="clave-y-precio-del-texto"
                              >
                                {op
                                  ? `${op.renglones} ${op.renglones === 1 ? "renglón" : "renglones"} · ${op.clave} · ${
                                      op.precio != null
                                        ? `$${op.precio.toFixed(2)}/pza`
                                        : "sin precio"
                                    }`
                                  : "Sin clave"}
                              </span>
                            </div>
                            {/* Compacto (1536×730): renglones y acciones en una fila,
                             * así nada queda bajo la barra «Generar». */}
                            <div className="menu-tam__texto-fila">
                              <ol className="menu-tam__texto-lineas">
                                {lineas.length ? (
                                  lineas.map((l, i) => <li key={i}>{l}</li>)
                                ) : (
                                  <li className="menu-tam__texto-vacio">Sin escribir todavía</li>
                                )}
                              </ol>
                              <div className="menu-tam__texto-acciones">
                                <button
                                  type="button"
                                  className="tela-boton-hilo"
                                  data-variante="suave"
                                  data-testid="editar-texto"
                                  onClick={() => setTextoEnEstudio(enfocada)}
                                >
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  className="tela-boton-hilo"
                                  data-variante="suave"
                                  data-testid="quitar-texto"
                                  onClick={() =>
                                    quitarConDeshacer(
                                      enfocada,
                                      filaDeClave(enfocada)?.nombre ?? nombreDePosicion(enfocada),
                                    )
                                  }
                                >
                                  Quitar
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                      plegadoDelInspector={
                        <div className="empty:hidden">
                          <AvisoDigitalizacion
                            key={`${renglon.sku}:${enfocada}`}
                            cargo={cargoEnfocado}
                            tasaIva={tasaIva}
                            compacto
                          />
                        </div>
                      }
                      resumen={`${marcadas.length} ${marcadas.length === 1 ? "posición" : "posiciones"} · talla ${renglon.talla}`}
                      mismoLogo={
                        marcadas.length > 1
                          ? { activo: mismoLogo, onCambiar: () => setMismoLogo(!mismoLogo) }
                          : undefined
                      }
                    />
                  )}
                </section>
              )}
              {paso !== 3 && paso !== 4 && (
                <Bloque
                  n={4}
                  titulo="¿Así está bien el tamaño?"
                  corto="Tamaño"
                  abierto={false}
                  hecho={contestado3}
                  onAbrir={() => setAMano(4)}
                  resumen={`${NOMBRE_TAMANO[el.tamano]} · ${medidaEnTextoDelTamano(el, pos)} · ${el.tipo}${el.nota?.trim() ? " · con nota" : ""}`}
                >
                  {null}
                </Bloque>
              )}

              {/* «Autorización del logotipo» (R6/R21) FUERA del estudio por orden
               * de Diego (2026-10-15 noche): era informativo —no bloquea el
               * cierre ni viaja al NT—. La regla sigue en `lib/autorizacion-logo.ts`. */}
            </>
          )}
        </div>
      </DireccionDelEstudio.Provider>

      {/* ═══ LA PRENDA · al centro y grande, que es lo que se mira ═══
       *
       * Estaba a la derecha, en una columna de 600 px que en tablet se
       * encogía a 520. Es la única pieza que el cliente mira por encima del
       * mostrador —"¿así me va a quedar?"— y competía por el ancho con siete
       * preguntas. Ahora las preguntas van arriba, una a la vez, y la prenda
       * se queda con el centro entero.
       *
       * LA VISTA PREVIA VIVA EXISTE DESDE «¿DÓNDE VA?» HASTA «TAMAÑO».
       * El rediseño «El pedido se cose» la había dejado SOLO en el paso 2
       * (`hidden={paso !== 2}`): reportado desde tablet, «antes de GENERAR no se
       * muestra la prenda, sus 4 vistas ni los logos actualizados». Al elegir el
       * logotipo (3) y el tamaño (4) es justo cuando el cliente necesita verlo
       * sobre la prenda. Ahora se pinta en los pasos 2, 3 y 4, junto a la
       * pregunta, con todas las posiciones marcadas y sus miniaturas bordadas.
       * En el paso 1 (elegir prendas) se queda oculta: ahí la pregunta es otra.
       * «Generar» sigue siendo su propio toque en `Paso3Bordado`. */}
      {/* En «Logotipo» la prenda no se pinta: primero el arte y su ajuste;
       * la previsualización sobre la prenda es el sub-paso siguiente. */}
      <div className="estudio-prenda-grande" hidden={subpaso === "logotipo" && !ventanaLogo}>
        {/* EL ESCENARIO SE MUEVE (Diego, 2026-10-20): dos luces que derivan
         * despacio, un brillo que gira y un hilo que corre por el fondo. Sólo
         * transform/opacity; quieto con movimiento reducido y con la pestaña
         * oculta (styles-acabado.css). */}
        {enEstudio && (
          <span className="estudio-escenario" aria-hidden>
            <span className="estudio-escenario__luz" data-n="1" />
            <span className="estudio-escenario__luz" data-n="2" />
            <span className="estudio-escenario__giro" />
            <span className="estudio-escenario__hilo" data-n="1" />
            <span className="estudio-escenario__hilo" data-n="2" />
          </span>
        )}
        {/* LOS LOGOTIPOS ELEGIDOS, A LA MANO (Diego, 2026-10-15): flotan AL LADO de
         * la prenda (columna pegada a su borde, `.estudio-logos-flotando`); se toca
         * uno y luego la posición: «tal logotipo, en tal posición». Con
         * uno solo, va tocado de entrada (no es uno de los 6 toques). */}
        {/* LOS LOGOTIPOS PARA ASIGNAR van DEBAJO de la prenda (Diego, 2026-10-19):
         * ver `tiraParaAsignar` y `LogotiposParaAsignar.tsx`. */}
        <div
          /* EL ANCHO SALE DEL ALTO DE LA PANTALLA, no al revés.
           *
           * La foto es 3:4, así que un `max-w` de 640 px la deja de 853 de
           * alto: con las opciones encima había que bajar para verle el pecho
           * a la prenda, que es justo donde va el bordado. Fijando el ancho en
           * `56vh × 0.75` el alto queda en 56 vh —la prenda entera, con sus
           * opciones arriba, sin mover la pantalla— y la proporción no se
           * toca, que es lo que mantiene válidas las coordenadas del bordado. */
          data-testid="prenda-activa"
          data-partida={partida.id}
          data-descripcion={partida.descripcion}
          /* LA PRENDA PROTAGONISTA (Diego, 2026-11-23: «lo más real posible»): en
           * el estudio sin marco blanco ni borde que la achique; la prenda flota
           * sobre el fondo de estudio con su sombra de piso (`.estudio-plato`). */
          data-estudio-plato={enEstudio ? "si" : undefined}
          className={
            enEstudio
              ? "estudio-plato relative mx-auto w-full"
              : "relative mx-auto w-full max-w-[min(560px,calc(44vh*2/3))] overflow-hidden rounded-3xl border border-border bg-secondary shadow-[var(--shadow-soft)]"
          }
        >
          {/* LA FOTO COMPLETA (2026-10-15). La caja es 2:3, la de la foto
           * (800×1200): con 3:4 y `object-cover` se recortaba la bastilla.
           * Las coordenadas de los bordados siguen en % de la caja 3:4 de
           * siempre (`BordadoCompuesto`), que es la franja central de ésta
           * (`.prenda-coordenadas`): el logotipo cae en el mismo punto. */}
          <div
            className="relative aspect-[2/3] w-full"
            /* Sólo el zoom A MANO apaga los puntos (ola 24-nov, defecto de la
             * camisa: tras elegir del menú del punto la lente automática se
             * acercaba y ningún otro punto verde se veía). La lente que se
             * acerca sola enseña el bordado, pero los demás destinos siguen. */
            data-zoom-alto={camara.s > 1.5 ? "si" : undefined}
          >
            {enEstudio && foto && (
              <span
                className="estudio-zoom-nivel tabular-nums"
                data-visible={nivelVisible ? "si" : undefined}
                data-testid="zoom-nivel"
                aria-live="polite"
              >
                {Math.round(camara.s * 100)} %
              </span>
            )}
            {/* LA CÁMARA (2026-10-30): envuelve las dos lentes; acercar, alejar y
             * arrastrar mueven foto, bordados y puntos juntos. Un toque sobre un
             * bordado o un punto sigue siendo suyo: la cámara sólo toma el fondo. */}
            <div
              ref={refCamara}
              className="estudio-camara__vista absolute inset-0"
              data-testid="camara-vista"
              data-escala={camara.s.toFixed(2)}
              data-gesto={gestoVivo ? "si" : undefined}
              onDoubleClick={(ev) => {
                /* DOBLE TOQUE: acerca al punto (o al grupo logotipo + texto si cae
                 * sobre un bordado); otro doble toque regresa a la prenda completa. */
                if ((ev.target as Element).closest("input, [data-punto-parte]")) return;
                const caja = ev.currentTarget.parentElement ?? ev.currentTarget;
                if (camara.s > 1.05) return setCamara(CAMARA_QUIETA);
                const marca = (ev.target as Element).closest(".prenda-marca");
                const g = marca ? grupoDeZona(marca.getAttribute("data-clave")) : null;
                if (g) {
                  const s = Math.min(CAMARA_MAX, Math.max(2, 55 / Math.max(g.w, g.h * 0.66)));
                  return setCamara(encuadrar(s, -(g.cx - 50) * s, -(g.cy - 50) * s));
                }
                const { px, py } = puntoEnLaCaja(caja, ev.clientX, ev.clientY);
                setCamara(haciaPunto(camara, 2.5, px, py));
              }}
              style={{
                transform:
                  camara.s > 1
                    ? `translate(${camara.x}%, ${camara.y}%) scale(${camara.s})`
                    : undefined,
                /* EL PELLIZCO ES DE LA CÁMARA, NUNCA DEL NAVEGADOR (bug 24-nov
                 * noche, «hice zoom y se quedó la imagen como bugueada»): sin
                 * `touch-action` a 100 % el pellizco lo tomaba el navegador y
                 * acercaba la PÁGINA entera (visualViewport.scale = 4); el estudio
                 * quedaba agrandado, recortado y sin controles a la vista, y
                 * «−»/«100 %» no lo regresaban. A 100 % se deja desplazar con un
                 * dedo; el pellizco llega siempre a `onPointerMove`. */
                touchAction: camara.s > 1 ? "none" : "pan-x pan-y",
                cursor: camara.s > 1 ? "grab" : undefined,
              }}
              /* CLIC DERECHO SOBRE LA PRENDA (fuera de puntos y bordados, que
               * abren su propio menú): el interruptor de la lupa. */
              onContextMenu={(ev) => {
                if (!enEstudio || ev.defaultPrevented) return;
                ev.preventDefault();
                /* El eco de una presión larga que ya abrió su menú. */
                if (presion.esEco()) return;
                setMenuCtx(null);
                setMenuPunto(null);
                setMenuLupa({ x: ev.clientX, y: ev.clientY });
              }}
              onPointerDown={(ev) => {
                if ((ev.target as Element).closest("button, a, input, [data-punto-parte]")) {
                  /* UN DEDO SOBRE UN PUNTO VERDE TAMBIÉN PELLIZCA (v45, 30-nov): con
                   * los puntos verdes de todas las vistas (f1c72919) y el escenario
                   * del iPad 30 px más bajo (d920dcac), el primer dedo del pellizco
                   * caía casi siempre en un punto y este `return` lo dejaba fuera:
                   * con un solo dedo contado no había pellizco. El dedo se cuenta
                   * (el toque del punto sigue siendo del punto) y el segundo dedo,
                   * en la foto, arranca el gesto con los dos. */
                  if (ev.pointerType === "touch") {
                    if (ev.isPrimary) dedosCamara.current.clear();
                    dedosCamara.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
                    /* Y si el SEGUNDO dedo es el que cae en el punto (v46, 2-dic: con
                     * el escenario más alto los puntos quedan bajo los dedos), el
                     * pellizco arranca aquí mismo; antes sólo arrancaba si el
                     * segundo dedo caía en la foto y la cámara no se acercaba. */
                    if (dedosCamara.current.size > 1) {
                      presion.cancelar();
                      ev.currentTarget.setPointerCapture?.(ev.pointerId);
                      empezarGestoCamara(ev.currentTarget.getBoundingClientRect());
                    }
                  }
                  return;
                }
                /* PRESIÓN LARGA con un dedo = clic derecho (`useMantenerPresionado`);
                 * moverse, soltar o un segundo dedo la cancela. */
                if (!ev.isPrimary) presion.cancelar();
                else if (enEstudio && !(ev.target as Element).closest(".prenda-marca"))
                  presion.alBajar(ev, (x, y) => {
                    if (dedosCamara.current.size > 1) return;
                    setMenuCtx(null);
                    setMenuPunto(null);
                    setMenuLupa({ x, y });
                  });
                /* Un dedo que se soltó fuera de la vista (a 100 % no hay captura)
                 * no debe quedarse contando en el próximo pellizco. */
                if (ev.isPrimary) dedosCamara.current.clear();
                dedosCamara.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
                if (dedosCamara.current.size === 1 && camara.s <= 1) return;
                ev.currentTarget.setPointerCapture?.(ev.pointerId);
                empezarGestoCamara(ev.currentTarget.getBoundingClientRect());
              }}
              onPointerMove={(ev) => {
                presion.alMover(ev);
                if (!dedosCamara.current.has(ev.pointerId)) return;
                dedosCamara.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
                const g = gestoCamara.current;
                if (!g) return;
                const { cx, cy, d } = centroDeLosDedos();
                const s = g.d > 0 && d > 0 ? (g.c.s * d) / g.d : g.c.s;
                setCamara(
                  encuadrar(
                    s,
                    (g.c.x * s) / g.c.s + ((cx - g.x) / g.w) * 100,
                    (g.c.y * s) / g.c.s + ((cy - g.y) / g.h) * 100,
                  ),
                );
              }}
              /* Sin el arrastre nativo de la foto: cancelaría el de la cámara. */
              onDragStart={(ev) => ev.preventDefault()}
              onPointerUp={(ev) => {
                presion.alSoltar();
                soltarDedoCamara(ev.pointerId, ev.currentTarget);
              }}
              onPointerCancel={(ev) => {
                presion.alSoltar();
                soltarDedoCamara(ev.pointerId, ev.currentTarget);
              }}
            >
              {/* LA LENTE · la foto y sus marcas se acercan JUNTAS al cuello
               * (v39, 6-G): en la foto completa el cuello mide un par de dedos y
               * un logotipo ahí no se distingue. Solo `transform`, sin reflujo;
               * al apagar el cuello o enfocar otra parte vuelve a la vista
               * entera. Las señales (punto y flecha) se contra-escalan para
               * conservar su tamaño; el arte sí crece, que es lo que se quiere
               * ver. */}
              {/* Foto PROVISIONAL (2026-12-28): fuera de la lente, para que no crezca al acercar. */}
              {foto && <MarcaFotoReferencia modelo={partida.modelo} />}
              <div
                className="prenda-lente absolute inset-0"
                data-acercada={acercar ? "si" : undefined}
                data-al-soltar={acercarAlSoltar ? "si" : undefined}
                style={{
                  transform: acercar ? transformLente : undefined,
                  transformOrigin: "0 0",
                  ["--contra" as string]: String((acercar ? 1 / sLente : 1) / camara.s),
                }}
              >
                {foto ? (
                  <img
                    /* La vista nueva entra con un fundido, no de golpe: al
                     * encender la espalda la prenda se voltea sola. */
                    key={vistaFoto}
                    src={vistaFoto}
                    alt={`${partida.descripcion} — ${pos.nombre}`}
                    className="prenda-foto absolute inset-0 size-full object-cover"
                  />
                ) : (
                  <div className="absolute inset-0 grid place-items-center px-5 text-center">
                    <div>
                      <ImageOff
                        className="mx-auto size-7 text-muted-foreground/60"
                        strokeWidth={1.2}
                      />
                      <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
                        Foto real pendiente. La posición y el tamaño sí son los reales.
                      </p>
                    </div>
                  </div>
                )}

                <div ref={cajaCoordRef} className="prenda-coordenadas">
                  {/* Guías de centro y pecho con sub-líneas en cm: debajo de las
                   * marcas, sin toque; ver `GuiasDeLaPrenda.tsx`. */}
                  {foto && <GuiasDeLaPrenda />}

                  {/* CADA PARTE ENCENDIDA, EN SU LUGAR. Con arte, el arte a su
                   * medida; sin arte todavía, un punto que late (o la flecha «Logo
                   * aquí» en el cuello). Tocar una marca enfoca esa parte y su fila
                   * de la lista se ilumina: la prenda y la lista son el mismo mapa. */}
                  {/* SIN MINI-BARRA (Diego, 2026-11-23: «No me gusta eso de ACERCAR y
                   * QUITAR, elimínalo, con el puro zoom está bien»). Quitar vive en la ×
                   * de la tira de posiciones; arriba/abajo y la separación se eligen
                   * ARRASTRANDO el texto respecto a su logotipo (imán de 0.5 cm, cruza el
                   * logotipo para cambiar de lado). Mientras se arrastra, la etiqueta
                   * flotante dice el lado y los cm. */}
                  {arrastreTexto &&
                    (() => {
                      const it = escenaEstudio.get(arrastreTexto.clave);
                      if (!it) return null;
                      const arriba = arrastreTexto.lado === "arriba";
                      const logo = [...escenaEstudio.values()].find(
                        (o) => o.zona === it.zona && o.tipo === "logo",
                      );
                      /* En el HUECO entre texto y logotipo: la medida, donde se mide. */
                      const borde = (o: typeof it, abajo: boolean) =>
                        o.cajaPct.cy + ((abajo ? 1 : -1) * o.cajaPct.alto) / 2;
                      const top = logo
                        ? arriba
                          ? (borde(it, true) + borde(logo, false)) / 2
                          : (borde(it, false) + borde(logo, true)) / 2
                        : it.cajaPct.cy;
                      return (
                        <span
                          className="estudio-cm-flotante"
                          data-testid="texto-separacion-flotante"
                          data-lado={arrastreTexto.lado}
                          role="status"
                          style={{
                            left: `${it.cajaPct.cx}%`,
                            top: `${top}%`,
                          }}
                        >
                          {arriba ? "Arriba" : "Abajo"} del logotipo · {arrastreTexto.sep} cm
                        </span>
                      );
                    })()}
                  {etiquetaHover &&
                    !arrastreTexto &&
                    movimiento.activo === null &&
                    (() => {
                      const it = escenaEstudio.get(etiquetaHover);
                      const p = enLaPrenda.find((q) => q.clave === etiquetaHover);
                      if (!it || !p) return null;
                      return (
                        <span
                          key={etiquetaHover}
                          className="estudio-etiqueta-bordado"
                          data-testid="etiqueta-del-bordado"
                          style={{
                            left: `${it.cajaPct.cx}%`,
                            top: `${it.cajaPct.cy + it.cajaPct.alto / 2}%`,
                          }}
                        >
                          {p.nombre} · {fmtCm(it.cajaCm.ancho)} × {fmtCm(it.cajaCm.alto)} cm
                        </span>
                      );
                    })()}
                  {/* EL TEXTO VIAJA A SU LUGAR (Diego, 2026-12-09): una sola caja, con las
                   * coordenadas de la escena, que se mueve al elegir pecho y arriba/abajo. */}
                  {ubicandoTexto &&
                    ubicando &&
                    el &&
                    (() => {
                      const it = escenaEstudio.get(ubicando.clave);
                      if (!it) return null;
                      const logo =
                        !ubicando.puesto && ubicando.fila ? logoDeLaZona(ubicando.fila) : null;
                      const sobre = logo ? escenaEstudio.get(logo) : undefined;
                      const escrito = el.texto.texto.trim();
                      /* Las dos candidatas: la caja REAL del texto, arriba y abajo
                       * del logotipo, con el hueco de la escena (el de la
                       * colaboradora si ya lo dio; si no, el mínimo estimado). */
                      const porCm = it.cajaCm.alto > 0 ? it.cajaPct.alto / it.cajaCm.alto : 0;
                      const hueco =
                        (el.texto.separacionCm ?? SEPARACION_MINIMA_ESTIMADA_CM) * porCm;
                      const junto = (signo: 1 | -1) =>
                        sobre
                          ? {
                              ...it.cajaPct,
                              cx: sobre.cajaPct.cx,
                              cy:
                                sobre.cajaPct.cy +
                                signo * (sobre.cajaPct.alto / 2 + hueco + it.cajaPct.alto / 2),
                            }
                          : null;
                      return (
                        <FantasmaDelTexto
                          definitiva={it.cajaPct}
                          arriba={junto(-1)}
                          abajo={junto(1)}
                          senalado={ladoSenalado}
                          estado={
                            sobre
                              ? "preguntando"
                              : !ubicando.puesto
                                ? "oculto"
                                : escrito
                                  ? "llego"
                                  : "puesto"
                          }
                        />
                      );
                    })()}
                  {enLaPrenda.map((p) => {
                    const e = renglon.elecciones[p.clave]!;
                    const pt = enTalla(p);
                    const src = arteDeEleccion(e);
                    const conTexto = e.modo === "texto" && e.texto.texto.trim().length > 0;
                    const vacio = !src && !conTexto;
                    const foco = p.clave === enfocada;
                    /* D1: la caja sale de la escena (logotipo y texto del mismo
                     * pecho en su lugar real); sin escena, el punto de siempre. */
                    const it = escenaEstudio.get(p.clave);
                    const enc0 = encuadreEnVista(p, vistaMostrada);
                    const enc = it
                      ? {
                          ...enc0,
                          xPct: it.cajaPct.cx,
                          yPct: it.cajaPct.cy,
                          giroGrados: it.giroGrados,
                        }
                      : enc0;
                    const ancho =
                      it?.cajaPct.ancho ??
                      (e.modo === "texto" ? anchoTextoPct(pt, e.texto, vistaMostrada) : null) ??
                      anchoDelBordadoPct(pt, e, vistaMostrada);
                    /* EL TEXTO QUE SE ESTÁ UBICANDO, AÚN SIN ESCRIBIR (2026-12-09): su
                     * casilla es interna; en la previa sólo se ve el fantasma, nunca
                     * un punto verde donde todavía no se eligió nada. */
                    if (
                      vacio &&
                      e.modo === "texto" &&
                      ubicando?.clave === p.clave &&
                      (!ubicando.puesto || it)
                    )
                      return null;
                    /* EL MENÚ DE ESTE BORDADO (clic derecho, mantener presionado o
                     * TOCARLO con el dedo). UN LOGOTIPO PUESTO abre las 6 más usadas
                     * de SU región y elegir una lo MUEVE (Diego, 2026-11-24); sus
                     * acciones (tamaño, quitar…) van al final del mismo menú. UN
                     * TEXTO PUESTO abre sus subposiciones de TEXTO de su pecho
                     * (Diego, 2026-11-25 noche) y sus acciones al final. */
                    const abrirSuMenu = (x: number, y: number) => {
                      enfocarEnLaPrenda(p.clave);
                      const parte =
                        e?.modo !== "texto"
                          ? parteDelBordado(p.clave)
                          : (() => {
                              /* La clave de un texto «abajo del logotipo» (p. ej.
                               * 080701) no está en las claves de la fila: su pecho
                               * sale de las posiciones de texto del ERP (barrido
                               * 25-nov noche 3). */
                              const fila =
                                candidatasDeTexto().find((t) => t.clave === p.clave)?.fila ??
                                filaDeClave(p.clave)?.nombre ??
                                null;
                              return fila && textoDeLaZona(fila) ? fila : null;
                            })();
                      if (parte) abrirMenuDelPunto(parte, p.nombre, x, y, p.clave);
                      else {
                        setMenuPunto(null);
                        setMenuLupa(null);
                        setMenuCtx({ clave: p.clave, x, y });
                      }
                    };
                    return (
                      <Fragment key={p.clave}>
                        <button
                          type="button"
                          ref={e.modo === "texto" ? llegaElTexto : undefined}
                          onClick={(ev) => {
                            /* El clic que cierra una presión larga o un arrastre no
                             * es un toque. */
                            if (presion.consumirClick()) return;
                            if (movimiento.fueArrastre()) return;
                            if (Date.now() - textoRecienArrastrado.current < 400) return;
                            /* TOCAR CON EL DEDO UN BORDADO PUESTO ABRE SU MENÚ (pantalla
                             * táctil, 2026-12-16: «lo que hacía con clic derecho ya no lo
                             * puedo usar»). El toque lo enfoca como siempre y además abre,
                             * anclado a la marca, el mismo menú del clic derecho (quitar,
                             * posición exacta, tamaño…). Con ratón el clic sigue siendo
                             * sólo enfocar. */
                            const conDedo =
                              (ev.nativeEvent as Partial<PointerEvent>).pointerType === "touch" ||
                              (ev.nativeEvent as Partial<PointerEvent>).pointerType === "pen";
                            const ancla =
                              conDedo && enEstudio && !vacio ? alLadoDe(ev.currentTarget) : null;
                            enfocarEnLaPrenda(p.clave);
                            setEtiquetaHover(p.clave);
                            if (ancla) abrirSuMenu(ancla.x, ancla.y);
                            /* Tocar un TEXTO (D4/D5) encuadra su grupo aunque ya
                             * estuviera seleccionado y la lente se hubiera cerrado. */
                            if (renglon.elecciones[p.clave]?.modo === "texto") {
                              setVerCompleta(null);
                              setLenteGrupo(p.clave);
                            }
                          }}
                          /* AGARRAR Y ARRASTRAR a otro punto de la vista (2026-10-23),
                           * con el gesto único de v44 (`useArrastreDelLogo`). */
                          data-se-mueve={!vacio ? "si" : undefined}
                          {...(vacio
                            ? {}
                            : enEstudio && textoAnclado(p.clave)
                              ? conPresionLarga(
                                  manejadoresTexto(p.clave),
                                  (el) => {
                                    /* El menú ya abrió: mover el dedo no arrastra. */
                                    arrastreTextoRef.current = null;
                                    setArrastreTexto(null);
                                    const a = alLadoDe(el);
                                    abrirSuMenu(a.x, a.y);
                                  },
                                  /* El texto empieza a deslizarse a los 6 px. */
                                  6,
                                )
                              : conPresionLarga(
                                  movimiento.manejadores(p.clave),
                                  enEstudio
                                    ? (el) => {
                                        movimiento.cancelar();
                                        const a = alLadoDe(el);
                                        abrirSuMenu(a.x, a.y);
                                      }
                                    : null,
                                ))}
                          onPointerEnter={vacio ? undefined : () => setEtiquetaHover(p.clave)}
                          data-arrastre-texto={
                            enEstudio && !vacio && textoAnclado(p.clave) ? "si" : undefined
                          }
                          /* CLIC DERECHO: el mini menú de este bordado (Diego,
                           * 2026-10-20). Con el dedo lo abren el toque y la presión
                           * larga; el `contextmenu` de esa misma presión es eco. */
                          onContextMenu={
                            enEstudio && !vacio
                              ? (ev) => {
                                  ev.preventDefault();
                                  if (presion.esEco()) return;
                                  abrirSuMenu(ev.clientX, ev.clientY);
                                }
                              : undefined
                          }
                          aria-haspopup={enEstudio && !vacio ? "menu" : undefined}
                          aria-label={`${p.nombre}: ${queLlevaDe(e)}`}
                          data-testid={
                            foco ? "posicion-enfocada-en-la-prenda" : "bordado-en-la-prenda"
                          }
                          data-posicion={p.nombre}
                          data-clave={p.clave}
                          data-enfocada={foco ? "si" : undefined}
                          data-vacia={vacio ? "si" : undefined}
                          data-texto={!src && conTexto ? "si" : undefined}
                          data-rueda-medida={
                            foco && !vacio && subpaso === "tamano" && aroFila?.clave === p.clave
                              ? "si"
                              : undefined
                          }
                          /* En las dos pestañas (antes sólo en «Posición»). */
                          data-soltar-parte={filaDeClave(p.clave)?.nombre}
                          className="prenda-marca"
                          style={{
                            left: `${enc.xPct}%`,
                            top: `${enc.yPct}%`,
                            /* El ancho es el del ARTE (en % de la caja 3:4); el botón
                             * crece a 44×44 como blanco de toque sin estirar el dibujo
                             * (`.prenda-marca` en styles-bordado.css). */
                            ["--arte" as string]: vacio ? undefined : `${ancho}cqw`,
                            /* El pico del cuello va inclinado: el bordado sigue la
                             * hoja (ver CALIBRACIÓN DEL CUELLO en el mapa). */
                            transform:
                              vacio || !enc.giroGrados
                                ? undefined
                                : `translate(-50%, -50%) rotate(${enc.giroGrados}deg)`,
                          }}
                          data-giro={enc.giroGrados || undefined}
                        >
                          {vacio ? (
                            <span className="prenda-marca__senal">
                              <span className="prenda-marca__punto" />
                            </span>
                          ) : src ? (
                            /* Logotipo del catálogo sin imagen publicada: su clave
                             * en su lugar y tamaño, no un hueco (Diego, 2026-10-18). */
                            <ImagenConRespaldo
                              src={e.arteDelCliente ? "" : src}
                              respaldo={
                                <LogotipoSinImagen
                                  clave={e.logo}
                                  proporcion={
                                    e.arte?.anchoCm && e.arte.altoCm
                                      ? e.arte.anchoCm / e.arte.altoCm
                                      : null
                                  }
                                />
                              }
                            >
                              {tecnicaDelTipo(e.tipo) === "bordado" ? (
                                /* EL ESTUDIO EN HD (Diego, 2026-11-13): la marca sobre la foto
                                 * es lo que más se ve. El HD va encima del arte de siempre, que
                                 * se queda debajo invisible (caja, medidas y data-testid). Mientras
                                 * se arrastra no se piden renders nuevos. */
                                <LogoBordadoHD
                                  encima
                                  src={arteConHilos(src, e.mapaHilos) ?? src}
                                  pausa={movimiento.activo !== null}
                                  /* I-HD: nítido bajo la lente y la cámara. */
                                  aumento={(acercar ? sLente : 1) * camara.s}
                                  anchoMm={it?.anchoMm || anchoRealMm(pt, e, vistaMostrada)}
                                  paleta={coloresQueSeVen(e.mapaHilos)}
                                  alterno={
                                    <img
                                      key={src}
                                      src={src}
                                      alt=""
                                      data-testid={foco ? "logo-sobre-la-prenda" : undefined}
                                      data-medida={
                                        e.arte?.anchoCm != null && e.arte.altoCm != null
                                          ? `${e.arte.anchoCm}x${e.arte.altoCm}`
                                          : ""
                                      }
                                      onError={(ev) => {
                                        (ev.currentTarget as HTMLImageElement).style.visibility =
                                          "hidden";
                                      }}
                                      className="pop-in w-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
                                    />
                                  }
                                />
                              ) : (
                                <img
                                  key={src}
                                  src={src}
                                  alt=""
                                  data-testid={foco ? "logo-sobre-la-prenda" : undefined}
                                  data-medida={
                                    e.arte?.anchoCm != null && e.arte.altoCm != null
                                      ? `${e.arte.anchoCm}x${e.arte.altoCm}`
                                      : ""
                                  }
                                  onError={(ev) => {
                                    (ev.currentTarget as HTMLImageElement).style.visibility =
                                      "hidden";
                                  }}
                                  className="pop-in w-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
                                />
                              )}
                            </ImagenConRespaldo>
                          ) : (
                            <TextoEnLaPrenda
                              texto={e.texto}
                              relieve="fuerte"
                              /* Nítido bajo la lente y la cámara, como el logotipo. */
                              aumento={(acercar ? sLente : 1) * camara.s}
                              /* La caja ya viene resuelta por la escena (D1). */
                            />
                          )}
                        </button>
                        {/* EL ARO DE ESTA POSICIÓN (Diego, 2026-11-06), como en el NT:
                         * el máximo de la talla más restrictiva, a la escala de la
                         * foto. Círculo si el aro es por diámetro; si no, el
                         * rectángulo ancho × alto que compara `ValidaMedida`. */}
                        {foco &&
                          !vacio &&
                          e.modo !== "texto" &&
                          subpaso === "tamano" &&
                          aroFila?.clave === p.clave &&
                          (() => {
                            const k = pctPorCm(pt, vistaMostrada);
                            const m = aroFila.medida;
                            const c = (m.cDiametro ?? "").trim().toUpperCase();
                            const v = (m.vDiametro ?? "").trim().toUpperCase();
                            const circulo = c === "S" && v === "" && m.diametro != null;
                            const w = circulo ? m.diametro : m.ancho;
                            const h = circulo ? m.diametro : m.alto;
                            if (k == null || w == null || h == null) return null;
                            return (
                              <span
                                aria-hidden
                                className="prenda-aro"
                                data-testid="aro-de-la-posicion"
                                data-forma={circulo ? "circulo" : "rectangulo"}
                                data-talla={aroFila.talla}
                                data-activo={aroActivo ? "si" : undefined}
                                style={{
                                  left: `${enc.xPct}%`,
                                  top: `${enc.yPct}%`,
                                  width: `${w * k}cqw`,
                                  height: `${h * k}cqw`,
                                  borderRadius: circulo ? "50%" : undefined,
                                  transform: enc.giroGrados
                                    ? `translate(-50%, -50%) rotate(${enc.giroGrados}deg)`
                                    : undefined,
                                }}
                              />
                            );
                          })()}
                      </Fragment>
                    );
                  })}
                </div>
              </div>

              {/* Los puntos libres van en la MISMA lente que la foto y los
               * bordados (2026-10-23): con el acercamiento se mueven juntos y
               * los que salen del encuadre quedan fuera, no flotando en el fondo. */}
              <div
                className="prenda-lente pointer-events-none absolute inset-0"
                style={{
                  transform: acercar ? transformLente : undefined,
                  transformOrigin: "0 0",
                  ["--contra" as string]: String((acercar ? 1 / sLente : 1) / camara.s),
                }}
              >
                {/* NADA ENCIMA DE LA FOTO (Diego, 2026-10-23): el punto sin
                 * coordenada propia no se pinta y su nombre queda sólo aquí, como
                 * dato (`data-espalda-pendiente`), no como letrero sobre la prenda. */}
                <div
                  className="prenda-coordenadas"
                  data-espalda-pendiente={
                    puntosDeEspalda?.pendientes.map((x) => x.nombre).join(" · ") || undefined
                  }
                >
                  {[
                    ...libresEnEstaVista
                      .filter((p) => !(puntosDeEspalda && p.nombre === "Espalda"))
                      .map((p) => {
                        /* v44: el punto va donde CAE la principal de la zona (no en la
                         * posición de muestra de la fila), para que soltar ahí la deje
                         * justo debajo del dedo. */
                        const k = claveDeOmision(p);
                        const q = k && k !== p.clave ? posicionDeClave(k, sku) : null;
                        const dq = q ? dibujarEnSuFamilia(q, sku) : null;
                        const enc =
                          dq && !dq.sinLugarEnElModelo && vistaDe(dq) === vistaMostrada
                            ? encuadreEnVista(dq, vistaMostrada)
                            : encuadreEnVista(p, vistaMostrada);
                        return {
                          parte: p.nombre,
                          nombre: p.nombre,
                          enc,
                          clave: undefined as string | undefined,
                        };
                      }),
                    ...puntosDePuno,
                    ...puntosDeBolsa,
                    ...(puntosDeEspalda?.puntos ?? []).map((x) => ({
                      parte: `Espalda#${x.clave}`,
                      nombre: x.nombre,
                      enc: { xPct: x.xPct, yPct: x.yPct },
                      clave: x.clave as string | undefined,
                    })),
                  ].map((p) => {
                    const enc = p.enc;
                    /* OCUPADO: el punto se queda (anillo, sin latir) y no tapa el
                     * logotipo, que es el que se agarra para moverlo. */
                    const puesta = puestaEnParte(p.parte);
                    /* Sólo los puntos con posición para lo que se asigna (logo o
                     * texto); el ocupado se queda para poder mover su bordado. */
                    if (!puesta && !puntoAdmite(p.parte)) return null;
                    if (puesta)
                      return (
                        <span
                          key={`ocupada-${p.parte}`}
                          data-testid="posicion-ocupada-en-la-prenda"
                          data-posicion={p.nombre}
                          data-punto-parte={p.parte}
                          /* TAMBIÉN RECIBE EL ARRASTRE (Diego, 2026-10-24: «no me deja arrastrar
                           * un logotipo hacia pecho izquierdo»): sin esto el imán sólo veía
                           * los puntos libres y soltar en una posición ocupada o marcada sin
                           * logotipo no hacía nada. Soltar aquí reemplaza (regla del 23-oct). */
                          data-soltar-parte={p.parte}
                          data-clave={p.clave}
                          data-puesta={puesta}
                          title={`${p.nombre} · ocupada`}
                          className="prenda-libre prenda-libre--ocupada"
                          style={{ left: `${enc.xPct}%`, top: `${enc.yPct}%` }}
                          aria-hidden
                        >
                          <span className="prenda-libre__punto" />
                        </span>
                      );
                    return (
                      <button
                        data-punto-parte={p.parte}
                        key={`libre-${p.parte}`}
                        type="button"
                        /* CLIC DERECHO (o mantener presionado) SOBRE EL PUNTO VERDE
                         * (Diego, 2026-10-26): las subposiciones de su región, con el
                         * formato del punto de venta. El del BORDADO puesto es otro
                         * menú (`menuCtx`, 2026-10-20). */
                        onContextMenu={(ev) => {
                          ev.preventDefault();
                          if (presion.esEco()) return;
                          abrirMenuDelPunto(p.parte, p.nombre, ev.clientX, ev.clientY);
                        }}
                        onPointerDown={(ev) => {
                          if (!ev.isPrimary) return;
                          const el = ev.currentTarget;
                          presion.alBajar(ev, () => {
                            if (dedosCamara.current.size > 1) return;
                            const a = alLadoDe(el);
                            abrirMenuDelPunto(p.parte, p.nombre, a.x, a.y);
                          });
                        }}
                        onPointerMove={(ev) => presion.alMover(ev)}
                        onPointerUp={() => presion.alSoltar()}
                        onPointerCancel={() => presion.alSoltar()}
                        aria-haspopup="menu"
                        onClick={(ev) => {
                          if (presion.consumirClick()) return;
                          /* En el estudio la prenda es el mapa: con un logotipo a la
                           * mano, tocar un punto libre lo pone ahí también desde
                           * «Tamaño y ajustes» (activar lo enfoca con su tamaño). */
                          if (seccion === "donde" || logoActivo) {
                            /* TOCAR PREGUNTA IGUAL QUE SOLTAR (Diego, 2026-12-04: «cuando
                             * le doy CLICK a un punto verde no me pregunta en qué
                             * posición exactamente, como pasa cuando lo arrastro; ambas
                             * deberían preguntarme»). El mismo menú «¿En cuál posición
                             * exacta?», abierto donde se tocó (con teclado, en el punto). */
                            const caja = ev.currentTarget.getBoundingClientRect();
                            const al =
                              ev.detail > 0
                                ? { x: ev.clientX, y: ev.clientY }
                                : { x: caja.left + caja.width / 2, y: caja.top + caja.height / 2 };
                            if (logoActivo?.e?.modo === "texto") {
                              const [zona, exacta] = p.parte.split("#") as [
                                string,
                                string | undefined,
                              ];
                              setZonasPara(null);
                              colocarTextoEnZona(
                                zona,
                                logoActivo.e,
                                logoActivo.posiciones[0]?.clave ?? null,
                                exacta,
                                al,
                              );
                              return;
                            }
                            if (preguntarAlSoltar(p.parte, al)) return;
                            return ponerEnParte(p.parte);
                          }
                          setAMano(null);
                          setSeccion("donde");
                        }}
                        /* ARRASTRAR (Diego, 2026-10-23): todo punto verde recibe el
                         * logotipo arrastrado desde la tira, en cualquier sección. */
                        data-soltar-parte={p.parte}
                        /* R4 (v44): sin principal disponible, la zona se ve no
                         * disponible al arrastrar y soltar ahí regresa el logotipo. */
                        data-soltar-no-disponible={
                          !p.clave && principalDeLaZonaDe(p.parte)?.clave === null
                            ? "si"
                            : undefined
                        }
                        data-clave={p.clave}
                        aria-label={
                          seccion === "donde"
                            ? `${p.nombre}: libre. Poner aquí el logotipo tomado`
                            : `${p.nombre}: libre. Ir a «Dónde va» para encenderla`
                        }
                        title={`${p.nombre} · libre`}
                        data-testid="posicion-libre-en-la-prenda"
                        data-posicion={p.nombre}
                        className="prenda-libre"
                        style={{ left: `${enc.xPct}%`, top: `${enc.yPct}%` }}
                      >
                        <span className="prenda-libre__punto" aria-hidden />
                        {/* «+ AGREGAR AQUÍ» sobre el punto se QUITÓ (Diego, 2026-10-23:
                         * nada encima de la previsualización). */}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            {/* El logotipo que se mueve va con el dedo, en el <body> (un
             * `position: fixed` dentro de la lente transformada se desplaza). */}
            {movimiento.activo &&
              (() => {
                const { id: clave, sobre } = movimiento.activo;
                const e = renglon.elecciones[clave];
                const src = e ? arteDeEleccion(e) : null;
                const ancho = anchoEnPantallaPx(
                  sobre ? (puntoDeParte(sobre.parte)?.destino ?? clave) : clave,
                  e,
                );
                return createPortal(
                  <span
                    ref={movimiento.refFantasma}
                    className="logo-mini__fantasma"
                    data-testid="logotipo-moviendose"
                    data-sobre={sobre ? (sobre.disponible ? "si" : "no-disponible") : undefined}
                    data-a-escala={ancho ? "si" : undefined}
                    style={{
                      left: 0,
                      top: 0,
                      ["--fantasma" as string]: ancho ? `${ancho}px` : undefined,
                    }}
                    aria-hidden
                  >
                    <span className="grid place-items-center overflow-hidden p-1">
                      {src ? <img src={src} alt="" className="max-h-full" /> : null}
                    </span>
                    {/* R7: el nombre de la zona arriba del dedo. */}
                    {sobre && (
                      <span className="logo-mini__zona" data-testid="zona-bajo-el-dedo">
                        {sobre.disponible ? sobre.nombre : `${sobre.nombre} · no disponible`}
                      </span>
                    )}
                  </span>,
                  document.body,
                );
              })()}
            {aterrizaMov &&
              createPortal(
                <span
                  key={aterrizaMov.n}
                  ref={aterrizaMovRef}
                  className="logo-mini__fantasma logo-mini__aterriza"
                  style={{ left: aterrizaMov.x, top: aterrizaMov.y }}
                  aria-hidden
                >
                  <span className="grid place-items-center overflow-hidden p-1">
                    {aterrizaMov.src ? (
                      <img src={aterrizaMov.src} alt="" className="max-h-full" />
                    ) : null}
                  </span>
                </span>,
                document.body,
              )}
            {/* SIN ETIQUETAS SOBRE LA FOTO (Diego, 2026-10-23): «48 · Pecho izquierdo»
             * y las medidas sólo tapaban la prenda; esa información vive en el
             * panel derecho («Tamaño y ajustes»). */}
            {/* ACERCAMIENTO A LA ZONA CHICA (Diego, 2026-10-23): la cámara ya
             * está en el cuello, la manga o el puño; un toque regresa a la
             * prenda entera y otro vuelve a acercar. */}
            {/* También desde otra vista (2026-10-30): tras soltar en manga o puño
             * la prenda regresa a la vista en que se soltó, y «Acercar a …» lleva
             * a la de la zona y se acerca. */}
            {/* En el estudio vive en la barra de la cámara (abajo a la
             * izquierda), no flotando sobre la prenda (auditoría 2026-11-14). */}
            {Boolean(el) && zonaChica && !(enEstudio && foto) && (
              <button
                type="button"
                data-testid={acercar ? "ver-prenda-completa" : "acercar-a-la-zona"}
                data-zona={pos.nombre}
                onClick={() => {
                  if (acercar) return setVerCompleta(enfocada);
                  setVerCompleta(null);
                  setVistaAMano(null);
                }}
                className="press absolute right-2.5 bottom-24 z-[5] rounded-full bg-navy/85 px-3 py-1.5 text-xs font-bold text-white shadow-sm"
              >
                {acercar ? "Ver prenda completa" : `Acercar a ${pos.nombre.toLowerCase()}`}
              </button>
            )}
            {/* LA LUPA DEL 4.3 (Diego, 2026-10-19): sigue al cursor o al dedo y
             * enseña la prenda y los bordados ×2.5, con los ajustes del menú en
             * tiempo real. Ver `LupaQueSigue.tsx`. */}
            {foto && subpaso === "tamano" && !acercar && camara.s <= 1 && lupaEncendida && (
              <LupaQueSigue
                foto={foto}
                vista={vistaMostrada}
                renglon={renglonEnLaPrenda!}
                ajustar={enTalla}
              />
            )}
            {foto && (
              <button
                type="button"
                onClick={() => setZoom(true)}
                hidden={enEstudio && !camaraAbierta && camara.s <= 1}
                aria-label="Ver de cerca"
                /* BLANCO DE DEDO: size-9 medía 36 px, por debajo del mínimo de
                 * 44 px con el que un dedo acierta sin mirar. */
                className="press absolute top-2 right-2 grid size-11 place-items-center rounded-full bg-white/90 text-navy shadow-md"
              >
                <Maximize2 className="size-4" />
              </button>
            )}
            {/* v44 · P5: las 3 más usadas + «Más», junto a la prenda. */}
            {enEstudio && rapidas && (
              <ZonasRapidas
                ranking={rapidas}
                visible={zonasVisibles}
                ocupada={ocupadaRapida}
                onElegir={(c) => colocarEnClave(c, { huella: zonasPara ?? logoSel ?? undefined })}
                onMas={() => setHojaMas({ huella: zonasPara ?? logoSel ?? undefined })}
              />
            )}
            {hojaMas && rapidas && (
              <HojaDeMasPosiciones
                ranking={rapidas}
                ocupada={ocupadaRapida}
                detalle={(c) => descripcionRapida.get(c) ?? ""}
                onElegir={(c) => colocarEnClave(c, hojaMas)}
                onCerrar={() => setHojaMas(null)}
              />
            )}
          </div>
        </div>
        {/* ACERCAR, ALEJAR Y MOVER LA VISTA (Diego, 2026-10-30), abajo de la
         * previsualización. El porcentaje regresa a la prenda completa; la rueda
         * del ratón y el pellizco también acercan. */}
        {enEstudio && foto && (
          <div
            className="estudio-camara"
            role="group"
            aria-label="Acercar y mover la vista de la prenda"
            data-testid="camara-de-la-prenda"
          >
            {!camaraAbierta && camara.s <= 1 ? (
              <button
                type="button"
                className="estudio-camara__nivel press inline-flex items-center gap-1"
                onClick={() => setCamaraAbierta(true)}
                title="Ctrl + rueda o pellizco para acercar"
                data-testid="camara-abrir"
              >
                <ZoomIn className="size-4" aria-hidden /> Zoom
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="estudio-camara__boton press"
                  onClick={() => setCamara((c) => conEscala(c, c.s / CAMARA_PASO))}
                  disabled={camara.s <= 1}
                  aria-label="Alejar"
                  data-testid="camara-alejar"
                >
                  <Minus className="size-4" aria-hidden />
                </button>
                <button
                  type="button"
                  className="estudio-camara__nivel press tabular-nums"
                  onClick={() => {
                    setCamara(CAMARA_QUIETA);
                    setCamaraAbierta(false);
                  }}
                  title="Ver la prenda completa"
                  aria-label={`${Math.round(camara.s * 100)} %. Ver la prenda completa`}
                  data-testid="camara-restablecer"
                >
                  {Math.round(camara.s * 100)} %
                </button>
                <button
                  type="button"
                  className="estudio-camara__boton press"
                  onClick={() => setCamara((c) => conEscala(c, c.s * CAMARA_PASO))}
                  disabled={camara.s >= CAMARA_MAX}
                  aria-label="Acercar"
                  data-testid="camara-acercar"
                >
                  <Plus className="size-4" aria-hidden />
                </button>
              </>
            )}
            {/* «ACERCAR A …» SIGUE A LA MANO (DEFINIDO 2026-10-30), pero ya no
             * flota sobre la prenda tapándola: tras soltar en manga o puño la
             * vista regresa a la prenda completa y aquí queda el atajo para ver
             * de cerca lo recién puesto (auditoría 2026-11-14, pcA-20). */}
            {/* ENCIMA DE LA BARRA, NO A SU LADO (auditoría 2026-11-14): a 1536×730
             * la barra crecía a la derecha y «Acercar a …» quedaba bajo el chip
             * «Arte del cliente». La columna sale hacia arriba, a la izquierda de
             * la prenda, y no toca el muelle ni la foto. */}
            {((Boolean(el) && zonaChica) || acercarGrupo || camara.s > 1) && (
              <div className="estudio-camara__extra">
                {((Boolean(el) && zonaChica) || acercarGrupo) && (
                  <button
                    type="button"
                    data-testid={acercar ? "ver-prenda-completa" : "acercar-a-la-zona"}
                    data-zona={pos.nombre}
                    onClick={() => {
                      if (acercar) {
                        setLenteGrupo(null);
                        return setVerCompleta(enfocada);
                      }
                      setVerCompleta(null);
                      setVistaAMano(null);
                    }}
                    className="estudio-camara__zona press"
                  >
                    {acercar ? "Ver prenda completa" : `Acercar a ${pos.nombre.toLowerCase()}`}
                  </button>
                )}
                {camara.s > 1 && (
                  <span className="estudio-camara__ayuda">
                    <Move className="size-3.5" aria-hidden />
                    Arrastra para mover
                  </span>
                )}
              </div>
            )}
          </div>
        )}
        {/* PRENDA SIN POSICIONES DE TEXTO (ola 24-nov, el mandil): con un texto
         * tomado no se dibuja ningún punto (R5, `puntoAdmite`); sin esta línea
         * la pantalla se quedaba muda. */}
        {(subpaso === "donde" || subpaso === "tamano") &&
          modoDeLosPuntos === "texto" &&
          posicionesDeTextoPermitidas(candidatasDeTexto(), null).length === 0 && (
            <p className="estudio-subposicion" role="status" data-testid="prenda-sin-texto">
              <span>Esta prenda no admite texto bordado.</span>
            </p>
          )}
        {/* R4 (v44): se soltó en una zona sin posición principal disponible. El
         * logotipo regresó; aquí dice por qué y deja ver las que sí hay. */}
        {sinPrincipal && (
          <p className="estudio-subposicion" role="status" data-testid="zona-sin-principal">
            <span>
              <b>{sinPrincipal.zona}</b>: {sinPrincipal.motivo} El logotipo se quedó donde estaba.
            </span>
            <button
              type="button"
              className="tela-boton-hilo"
              data-variante="suave"
              data-testid="ver-posiciones-de-la-zona"
              onClick={(ev) => {
                const r = ev.currentTarget.getBoundingClientRect();
                abrirMenuDelPunto(sinPrincipal.parte, sinPrincipal.zona, r.left, r.top);
                setSinPrincipal(null);
              }}
            >
              Ver las posiciones de {sinPrincipal.zona}
            </button>
            <button
              type="button"
              className="estudio-subposicion__cerrar"
              aria-label="Cerrar aviso"
              onClick={() => setSinPrincipal(null)}
            >
              <X className="size-4" aria-hidden />
            </button>
          </p>
        )}
        {/* LAS CUATRO VISTAS. La que corresponde a la posición viene marcada;
         * tocar otra la enseña sin mover el bordado de sitio. */}
        {foto && foto.vistas.length > 1 && (
          <div className="mt-2 flex justify-center gap-1.5" data-testid="vistas-de-la-prenda">
            {foto.vistas.map(([nombre]) => {
              const act = nombre === vistaMostrada;
              /* LO PUESTO EN OTRA VISTA SE NOTA DESDE AQUÍ (auditoría 2026-11-14):
               * en la miniatura de 56 px el logotipo de la manga casi no se veía,
               * y desde el frente no había señal de que ahí iba algo. */
              const puestasAqui = marcadas.filter((p) => {
                const e = renglon?.elecciones[p.clave];
                return (
                  vistaDe(p) === nombre &&
                  !p.sinLugarEnElModelo &&
                  !estacionadas.has(p.clave) &&
                  !!e &&
                  (!!e.logo || !!e.texto.texto.trim())
                );
              });
              return (
                <button
                  key={nombre}
                  type="button"
                  onClick={() => {
                    /* LA VISTA ELEGIDA A MANO GANA AL PULSO (v65): si el
                     * acercamiento de lo recién puesto seguía corriendo, su
                     * regreso a «la vista de antes» (1.6 s) le quitaba la vista a
                     * quien acababa de tocar otra. Se cierra el pulso aquí. */
                    if (pulsoDeLente) {
                      if (pulsoRef.current.zonaChica) setVerCompleta(pulsoRef.current.enfocada);
                      setPulsoDeLente(0);
                    }
                    setVistaAMano(nombre);
                  }}
                  aria-pressed={act}
                  title={nombre}
                  aria-label={
                    puestasAqui.length > 0
                      ? `${nombre}: ${puestasAqui.map((p) => p.nombre.toLowerCase()).join(", ")}`
                      : nombre
                  }
                  data-con-bordado={puestasAqui.length > 0 ? "si" : undefined}
                  className={`press relative overflow-hidden rounded-xl border-2 bg-secondary ${
                    act ? "border-primary" : "border-transparent opacity-65"
                  }`}
                >
                  {/* LA MINIATURA TAMBIÉN VA BORDADA: cada vista con los
                   * bordados que le tocan, a su medida. Era la foto lisa. */}
                  <span
                    className="block h-[84px] w-14"
                    data-testid={`miniatura-${nombre.replace(/\s+/g, "-")}`}
                  >
                    <BordadoCompuesto
                      completa
                      foto={foto}
                      vista={nombre}
                      renglon={renglonEnLaPrenda!}
                      mini
                      ajustar={enTalla}
                    />
                  </span>
                  {puestasAqui.length > 0 && !act && (
                    <span
                      className="absolute top-1 right-1 grid size-[18px] place-items-center rounded-full bg-success text-[10px] font-bold text-white shadow-sm ring-2 ring-white"
                      data-testid={`marca-vista-${nombre.replace(/\s+/g, "-")}`}
                      aria-hidden
                    >
                      {puestasAqui.length}
                    </span>
                  )}
                  <span className="sr-only">
                    {nombre}
                    {puestasAqui.length > 0
                      ? ` (lleva ${puestasAqui.map((p) => p.nombre.toLowerCase()).join(", ")})`
                      : ""}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {/* «CALIBRAR» CON LA FOTO DE ESTA VISTA (comentario 13) y, en la misma fila, LA
         * LUPA apagada por omisión (comentario 7): una sola fila, la prenda no se achica. */}
        {foto && renglonEnLaPrenda ? (
          <CalibrarConFoto
            foto={foto}
            vista={vistaMostrada}
            renglon={renglonEnLaPrenda}
            junto={
              subpaso === "tamano" ? (
                <BotonDeLupa encendida={lupaEncendida} onAlternar={alternarLupa} />
              ) : null
            }
          />
        ) : (
          foto &&
          subpaso === "tamano" && (
            <div className="mt-2 flex justify-center">
              <BotonDeLupa encendida={lupaEncendida} onAlternar={alternarLupa} />
            </div>
          )
        )}
        <p className="mt-2 text-center text-[11px] leading-snug text-muted-foreground">
          {el && !seVeDesdeAqui && enLaPrenda.length > 0 ? (
            <>
              Desde {vistaMostrada.toLowerCase()} se ve{enLaPrenda.length > 1 ? "n" : ""}{" "}
              {enLaPrenda.map((p) => p.nombre.toLowerCase()).join(" y ")}. El de{" "}
              {pos.nombre.toLowerCase()} sigue puesto.
            </>
          ) : el && !seVeDesdeAqui ? (
            <>
              El bordado de {pos.nombre.toLowerCase()} no se ve desde {vistaMostrada.toLowerCase()}.
              Sigue puesto.
            </>
          ) : /* Sin «Así se va a ver el bordado en las {talla}. Va igual en las
           * demás tallas.» (Diego, 2026-10-15 tarde: fuera todo texto de en
           * cuántas tallas va el bordado). */
          vistaAMano ? (
            <>Viendo {vistaMostrada.toLowerCase()}.</>
          ) : null}
        </p>
      </div>

      {/* EL MINI MENÚ DEL CLIC DERECHO (Diego, 2026-10-20). */}
      {menuCtx &&
        renglon.elecciones[menuCtx.clave] &&
        (() => {
          const e = renglon.elecciones[menuCtx.clave]!;
          const nombre = marcadas.find((x) => x.clave === menuCtx.clave)?.nombre ?? menuCtx.clave;
          return (
            <SobreLaPantalla>
              <div
                className="estudio-ctx-velo"
                /* El dedo que abrió el menú, al levantarse, no lo cierra. */
                onClick={() => !presion.esEco() && setMenuCtx(null)}
                onContextMenu={(ev) => {
                  ev.preventDefault();
                  if (!presion.esEco()) setMenuCtx(null);
                }}
                aria-hidden
              />
              <div
                role="menu"
                aria-label={`Bordado de ${nombre}`}
                data-testid="menu-del-bordado"
                className="estudio-ctx vidrio-menu"
                style={{
                  left: Math.min(menuCtx.x, window.innerWidth - 248),
                  top: Math.min(menuCtx.y, window.innerHeight - 240),
                }}
                onKeyDown={(ev) => ev.key === "Escape" && setMenuCtx(null)}
              >
                <p className="estudio-ctx__titulo">
                  {nombreDelLogotipo(e)}
                  <small>{nombre}</small>
                </p>
                {accionesDelBordado(menuCtx.clave, nombre, true)}
                {renglonDeLupa}
              </div>
            </SobreLaPantalla>
          );
        })()}

      {/* EL CLIC DERECHO SOBRE LA PRENDA (Diego, 2026-11-24 noche): la lupa. */}
      {menuLupa && (
        <SobreLaPantalla>
          <div
            className="estudio-ctx-velo"
            onClick={() => !presion.esEco() && setMenuLupa(null)}
            onContextMenu={(ev) => {
              ev.preventDefault();
              if (!presion.esEco()) setMenuLupa(null);
            }}
            aria-hidden
          />
          <div
            role="menu"
            aria-label="Vista de la prenda"
            data-testid="menu-de-la-prenda"
            className="estudio-ctx estudio-ctx--prenda vidrio-menu"
            style={{
              left: Math.max(8, Math.min(menuLupa.x, window.innerWidth - 248)),
              top: Math.max(8, Math.min(menuLupa.y, window.innerHeight - 120)),
            }}
            onKeyDown={(ev) => ev.key === "Escape" && setMenuLupa(null)}
          >
            <p className="estudio-ctx__titulo">
              Vista de la prenda
              <small>La lupa ×2.5 sigue al cursor sobre la prenda</small>
            </p>
            <InterruptorDeLupa
              encendida={lupaEncendida}
              onAlternar={() => {
                alternarLupa();
                setMenuLupa(null);
              }}
            />
          </div>
        </SobreLaPantalla>
      )}

      {alarmaDePosicion}
      {/* EL MENÚ DEL PUNTO VERDE (Diego, 2026-10-26): como el clic derecho del
       * punto de venta, las subposiciones de la región, la más usada primero. */}
      {menuPunto &&
        (() => {
          /* Con un TEXTO tomado el menú sólo ofrece posiciones de texto del
           * pecho (R5); con un logotipo puesto en un pecho ofrece además
           * «+ Texto arriba del logotipo»… sin quitar el logotipo (R6). */
          const textoTomado = logoActivo?.e?.modo === "texto" ? logoActivo : null;
          /* UN TEXTO PUESTO (clic derecho o soltado): sus subposiciones de TEXTO
           * válidas para esta prenda, su tipo y su talla (Diego, 2026-11-25 noche). */
          const textoPuesto =
            menuPunto.desde && renglon.elecciones[menuPunto.desde]?.modo === "texto"
              ? menuPunto.desde
              : null;
          const soloTexto = Boolean(textoTomado || textoPuesto || menuPunto.soltado === "texto");
          const todosLosRenglones = soloTexto ? [] : renglonesDelPunto(menuPunto.parte);
          /* LAS 6 MÁS USADAS de esa región para ese tipo de prenda (12 meses del
           * ERP, `top-posiciones.generado.ts`), ya filtradas por técnica, logo y
           * medida; «Ver todas (N)» trae el resto (el NT ofrece todas). */
          const region0 = todosLosRenglones[0]?.region ?? null;
          const top = seisMasUsadas(todosLosRenglones, {
            tipo: delErp.tipo?.idTipoPrenda,
            grupo: delErp.tipo?.clase,
            idRegion: region0?.id,
            region: region0?.nombre,
            modo: "logo",
          });
          const ordenTodas = top.fuente === "clave" ? todosLosRenglones : top.todas;
          /* AL SOLTAR UN LOGOTIPO, SÓLO LAS 3 PRIMERAS (Diego, 9-dic-2026), en
           * azul claro; el resto tras «Más posiciones», que se vuelve a plegar.
           * Nace desplegado si la posición actual está entre las ocultas. */
          const alSoltar =
            menuPunto.soltado === "logo" ? tresAlSoltar(ordenTodas, menuPunto.desde) : null;
          const renglones = alSoltar
            ? alSoltar.visibles
            : top.fuente === "clave"
              ? todosLosRenglones.slice(0, 6)
              : top.seis;
          const desplegado = menuTodas !== (alSoltar?.naceDesplegado ?? false);
          const aLaVista = desplegado ? ordenTodas : renglones;
          /* El TEXTO también por uso (Diego, 2026-11-24): las 6 de texto más usadas
           * de esa región para ese tipo de prenda; sin historial, el orden de la zona. */
          const eTextoPuesto = textoPuesto ? renglon.elecciones[textoPuesto] : undefined;
          const zonaCompleta =
            textoDeLaZona(
              menuPunto.parte,
              eTextoPuesto?.modo === "texto" ? (eTextoPuesto.texto.clave ?? null) : null,
            ) ?? [];
          const topTexto = seisMasUsadas(zonaCompleta, {
            tipo: delErp.tipo?.idTipoPrenda,
            grupo: delErp.tipo?.clase,
            idRegion: zonaCompleta[0] ? regionDeLaClave(zonaCompleta[0].clave, sku) : null,
            modo: "texto",
          });
          const zonaDeTexto =
            topTexto.fuente === "clave" ? zonaCompleta : menuTodas ? topTexto.todas : topTexto.seis;
          const conLogo = logoDeLaZona(menuPunto.parte);
          /* Desde un logotipo puesto, «+ Texto» ya va en sus acciones (al final). */
          const desde =
            menuPunto.desde && renglon.elecciones[menuPunto.desde] ? menuPunto.desde : null;
          const deTexto = textoPuesto || (!desde && (textoTomado || conLogo)) ? zonaDeTexto : [];
          const cerrar = () => setMenuPunto(null);
          return (
            <SobreLaPantalla>
              <div
                className="estudio-ctx-velo"
                /* EL MISMO TOQUE QUE LO ABRIÓ NO LO CIERRA (pantalla táctil,
                 * 2026-12-16): Chrome en Windows manda el `contextmenu` de la
                 * presión larga AL LEVANTAR el dedo, y cae en este velo. */
                onClick={() => !presion.esEco() && cerrar()}
                onContextMenu={(ev) => {
                  ev.preventDefault();
                  if (!presion.esEco()) cerrar();
                }}
                aria-hidden
              />
              <div
                role="menu"
                aria-label={`Subposiciones de ${menuPunto.nombre}`}
                data-testid="menu-del-punto"
                data-parte={menuPunto.parte}
                className="estudio-ctx estudio-ctx--punto vidrio-menu"
                style={{
                  left: Math.max(8, Math.min(menuPunto.x, window.innerWidth - 392)),
                  top: Math.max(8, Math.min(menuPunto.y, window.innerHeight - 420)),
                }}
                onKeyDown={(ev) => ev.key === "Escape" && cerrar()}
              >
                <p className="estudio-ctx__titulo">
                  {menuPunto.nombre}
                  <small>
                    {menuPunto.soltado
                      ? "¿En cuál posición exacta? · toca una"
                      : soloTexto
                        ? deTexto.length === 0
                          ? "El texto sólo va en el pecho izquierdo o el pecho derecho"
                          : "Posiciones de texto de este pecho"
                        : renglones.length === 0
                          ? "Sin subposiciones para este logotipo en esta talla"
                          : `${aLaVista.length} de ${ordenTodas.length} · de la más usada a la menos`}
                  </small>
                </p>
                <div className="estudio-ctx__lista">
                  {aLaVista.map((r, i) => {
                    const t = textoDelRenglon(r);
                    /* Moviendo un bordado: su clave actual va marcada y una ocupada
                     * por otro bordado no se puede elegir (`moverA` no pisa). */
                    const actual = desde === r.clave;
                    const ocupadaPorOtro =
                      (desde != null || menuPunto.soltado === "logo") &&
                      !actual &&
                      conContenido(renglon.elecciones[r.clave]) &&
                      !estacionadas.has(r.clave);
                    return (
                      <button
                        key={r.clave}
                        type="button"
                        role="menuitem"
                        autoFocus={i === 0}
                        disabled={ocupadaPorOtro}
                        aria-current={actual ? "true" : undefined}
                        data-testid="menu-del-punto-renglon"
                        data-clave={r.clave}
                        data-actual={actual ? "si" : undefined}
                        data-mas-usada={i === 0 ? "si" : undefined}
                        data-resaltada={alSoltar && i < alSoltar.visibles.length ? "si" : undefined}
                        title={
                          top.usos(r.clave) != null
                            ? `${top.usos(r.clave)} usos en 12 meses`
                            : r.usos != null
                              ? `${r.usos} usos en 6 meses`
                              : undefined
                        }
                        onClick={() => {
                          const poner = () => {
                            if (!desde) return elegirDelMenuDelPunto(menuPunto.parte, r.clave);
                            cerrar();
                            moverA(desde, r.clave);
                          };
                          /* Poco usada = se confirma dos veces (9-dic-2026). */
                          /* Las 3 resaltadas al soltar son la recomendación de la
                           * pantalla: no suenan, y quedan dadas por buenas. */
                          const resaltada = Boolean(alSoltar && i < alSoltar.visibles.length);
                          if (resaltada) darPorBuena(r.clave);
                          if (actual || resaltada) poner();
                          else conAlarma(r.clave, t.nombre, poner);
                        }}
                      >
                        <span className="estudio-ctx__renglon">
                          <span className="estudio-ctx__nombre">{t.nombre}</span>
                          <small className="estudio-ctx__ficha">
                            {actual ? "Aquí está · " : ocupadaPorOtro ? "Ya ocupada · " : ""}
                            {t.ficha}
                          </small>
                        </span>
                      </button>
                    );
                  })}
                  {(alSoltar ? alSoltar.ocultas.length > 0 : !menuTodas) &&
                    ordenTodas.length > renglones.length && (
                      <button
                        type="button"
                        role="menuitem"
                        aria-expanded={alSoltar ? desplegado : undefined}
                        data-mas-posiciones={
                          alSoltar ? (desplegado ? "abierto" : "plegado") : undefined
                        }
                        data-testid={
                          alSoltar && desplegado
                            ? "menu-del-punto-menos-posiciones"
                            : "menu-del-punto-ver-todas"
                        }
                        onClick={() => (alSoltar ? setMenuTodas((v) => !v) : setMenuTodas(true))}
                      >
                        <span className="estudio-ctx__renglon">
                          <span className="estudio-ctx__nombre">
                            {!alSoltar
                              ? `Ver todas (${ordenTodas.length})`
                              : desplegado
                                ? "Menos posiciones"
                                : `Más posiciones (${alSoltar.ocultas.length})`}
                          </span>
                        </span>
                      </button>
                    )}
                  {deTexto.map((o, i) => {
                    /* Un logotipo (o un texto) puesto nunca se pisa: ocupada. */
                    const actual = textoPuesto === o.clave;
                    const ocupada =
                      !actual &&
                      conContenido(renglon.elecciones[o.clave]) &&
                      !estacionadas.has(o.clave) &&
                      !textoTomado?.posiciones.some((x) => x.clave === o.clave);
                    const rel = etiquetaDeTexto(o).split(" · ")[1] ?? "texto";
                    return (
                      <button
                        key={`texto-${o.clave}`}
                        type="button"
                        role="menuitem"
                        autoFocus={renglones.length === 0 && i === 0}
                        disabled={ocupada}
                        aria-current={actual ? "true" : undefined}
                        data-actual={actual ? "si" : undefined}
                        data-testid="menu-del-punto-texto"
                        data-clave={o.clave}
                        data-relacion={o.relacionConLogo}
                        onClick={() => {
                          /* Poco usada = se confirma dos veces (9-dic-2026). */
                          const poner = () => {
                            cerrar();
                            if (textoPuesto && eTextoPuesto) {
                              if (!actual)
                                colocarTextoEnZona(
                                  menuPunto.parte,
                                  eTextoPuesto,
                                  textoPuesto,
                                  o.clave,
                                );
                            } else if (textoTomado)
                              colocarTextoEnZona(
                                menuPunto.parte,
                                textoTomado.e,
                                textoTomado.posiciones[0]?.clave ?? null,
                                o.clave,
                              );
                            else agregarTextoEn(menuPunto.parte, o.clave);
                          };
                          if (actual) poner();
                          else conAlarma(o.clave, `Texto ${rel}`, poner);
                        }}
                      >
                        <span className="estudio-ctx__renglon">
                          <span className="estudio-ctx__nombre">
                            {textoTomado || textoPuesto ? "Texto" : "+ Texto"} {rel}
                          </span>
                          <small className="estudio-ctx__ficha">
                            {actual ? "Aquí está · " : ocupada ? "Ya ocupada · " : ""}
                            {o.textosDeLaPosicion === 2 ? "2 renglones" : "1 renglón"} · {o.clave}
                            {conLogo ? " · el logotipo se queda" : ""}
                          </small>
                        </span>
                      </button>
                    );
                  })}
                  {desde && !menuPunto.soltado && (
                    <div
                      className="estudio-ctx__acciones"
                      data-testid="menu-del-bordado"
                      role="group"
                      aria-label={`Bordado de ${menuPunto.nombre}`}
                    >
                      {accionesDelBordado(desde, menuPunto.nombre, renglones.length === 0)}
                    </div>
                  )}
                </div>
                {renglonDeLupa}
              </div>
            </SobreLaPantalla>
          );
        })()}

      {/* «CAMBIAR POSICIÓN» SIN SALIR: las posiciones libres de la prenda. */}
      {ventanaMover && renglon.elecciones[ventanaMover] && (
        <SobreLaPantalla>
          <div className="estudio-ventana-velo" onClick={() => setVentanaMover(null)} aria-hidden />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Cambiar posición"
            data-testid="ventana-cambiar-posicion"
            className="estudio-ventana estudio-ventana--chica"
            onKeyDown={(ev) => ev.key === "Escape" && setVentanaMover(null)}
          >
            <header className="estudio-ventana__cabeza">
              <h3>Cambiar posición</h3>
              <button
                type="button"
                aria-label="Cerrar"
                className="estudio-ventana__cerrar"
                onClick={() => setVentanaMover(null)}
                autoFocus
              >
                <X className="size-4" aria-hidden />
              </button>
            </header>
            <ul className="estudio-ventana__lista">
              {filasDelSelector
                .filter((f) => !f.k && !f.bloqueo)
                .map((f) => (
                  <li key={f.p.nombre}>
                    <button
                      type="button"
                      data-testid="mover-a"
                      data-posicion={f.p.nombre}
                      onClick={() => {
                        const desde = ventanaMover;
                        setVentanaMover(null);
                        moverA(desde, f.p.clave);
                      }}
                    >
                      <MapPin className="size-4" aria-hidden />
                      {f.p.nombre}
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        </SobreLaPantalla>
      )}

      {/* «REEMPLAZAR ARCHIVO» SIN SALIR: la barra de la ventana que envuelve al
       * 4.1 (QR, índice o subir). El 4.1 vive en su lugar de siempre y el CSS
       * lo presenta como ventana (`[data-ventana]`, estudio-de-bordado.css). */}
      {ventanaLogo && (
        <div className="estudio-ventana-logo__barra" data-testid="ventana-reemplazar-archivo">
          {nuevoBordado?.clave === ventanaLogo ? (
            <span data-testid="ventana-subir-nuevo-bordado">
              Subir LOGOTIPO o TEXTO · se agrega a los logotipos del pedido
            </span>
          ) : (
            <span>
              Reemplazar archivo ·{" "}
              {marcadas.find((x) => x.clave === ventanaLogo)?.nombre ?? ventanaLogo}
            </span>
          )}
          <button
            type="button"
            className="tela-boton-hilo"
            data-variante="suave"
            onClick={cerrarVentanaLogo}
          >
            {contestado3 ? "Listo" : "Cerrar"}
          </button>
        </div>
      )}

      {zoom && foto && (
        <button
          type="button"
          onClick={() => setZoom(false)}
          className="backdrop-in fixed inset-0 z-[60] grid place-items-center bg-navy/85 p-4 backdrop-blur"
          aria-label="Cerrar"
        >
          {/* 5a · LA VISTA AMPLIADA LLEVA LOS LOGOTIPOS (Diego, 2026-10-14). Antes
           * pintaba sólo la foto: los bordados no se veían en grande. Ahora es
           * la MISMA composición que las miniaturas y las 4 vistas
           * (`BordadoCompuesto`, caja 3:4 y coordenadas en %), así que cada
           * logotipo cae donde en la vista normal, a su proporción. */}
          <span className="pop-in block w-[min(92vw,calc(88vh*2/3))]" data-testid="prenda-ampliada">
            <BordadoCompuesto
              completa
              foto={foto}
              vista={vistaMostrada}
              renglon={renglonEnLaPrenda!}
              ajustar={enTalla}
            />
          </span>
        </button>
      )}
    </div>
  );
}
