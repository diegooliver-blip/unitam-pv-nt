import { clasificarMedida } from "@/lib/clasificacion-de-medida";
import type { TipoLogotipo } from "@/lib/logo-compilador";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronRight,
  ClipboardList,
  Maximize2,
  Minus,
  Palette,
  PencilRuler,
  Plus,
  Ruler,
  Sparkles,
  TriangleAlert,
  Wand2,
} from "lucide-react";
import {
  ajustarLogotipo,
  buscarPosicion,
  clavePosicion,
  escalarAlMaximo,
  type Maximo,
  esFallo,
  maximoDe,
  posicionesDelModelo,
  tallasDePosicion,
  type AjusteDeLogotipo,
  type PosicionDelCatalogo,
} from "@/lib/ajuste-logo";
import { encuadreDe } from "@/lib/bordado";
import {
  avisoNoCabe,
  cabeEnLaPosicion,
  logoMedido,
  medidaDelCatalogo,
  queCaben,
} from "@/lib/erp/medida-de-la-posicion";
import { precargarDetector } from "@/lib/vector/detector-logotipo-navegador";
import { fotoDe } from "@/lib/fotos";
import { formatoMXN } from "@/lib/datos-reales";
import { listaValida, type Lista } from "@/lib/precios";
import { aroParaLaPosicion, topeDeLaPosicionElegida } from "@/lib/aro-posicion";
import { areasHuerfanas, hilosParaElNt, type MapaDeHilos as Mapa } from "@/lib/hilos-mapa";
import { useLlaveDeCambio } from "@/lib/motion";
import { BastidorClaro } from "@/components/erp/bordado/portal/BastidorClaro";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { SeccionDeHilos } from "@/components/erp/bordado/portal/hilos/SeccionDeHilos";
import { AjustarLogotipo, tecnicaDelCompilador } from "@/components/erp/AjustarLogotipo";
import { ElRecorte, EnLaPrenda, ProcesoEnImagenes } from "@/components/erp/bordado/PasosDelAjuste";
import {
  PortalDelLogotipo,
  type SalidaDelPortal,
} from "@/components/erp/bordado/portal/PortalDelLogotipo";
import type { EleccionDelArte } from "@/lib/eleccion-del-arte";
import { SIN_VECTORIZAR, type ArteVectorial, type DecisionDeFondo } from "@/lib/arte-vectorial";
/* Del módulo suelto, no del barril de `@/lib/paquete-arte`: importar el barril
 * arrastraría el PDF, el rasterizador y el zip al paquete del estudio, y esta
 * pantalla sólo necesita la constante. */
import { FIDELIDAD_SIN_MEDIR } from "@/lib/paquete-arte/desde-compilado";
import { sha256DeDataUrl, SIN_HUELLA } from "@/lib/evidencia-preview";
import { EnvioAlSistema } from "@/components/erp/EnvioAlSistema";
import { ResumenDelBordado } from "@/components/erp/ResumenDelBordado";
import { SIN_POSICIONES_DEL_MODELO } from "@/components/flujo/ficha-del-pedido";

/* ═══════════════════════════════════════════════════════════════════════════
 * AJUSTE DEL BORDADO · dejar un logotipo listo para la máquina
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * QUÉ ERA. Tres pestañas, y dentro de la primera: un acordeón de retoque
 * ABIERTO POR OMISIÓN con el compilador completo adentro, más dos tarjetas con
 * ocho apartados repartidos —medida a mano, medidas rápidas, lugar,
 * instrucción de taller, veintiuna variantes, talla, bastidor dibujado, previa
 * sin aplicar, bitácora del arte, qué hizo el sistema, pendientes—. Todo
 * legítimo, todo necesario en algún momento, y todo a la vez. El primer paso
 * de la pantalla medía cuatro pantallas de alto en tablet.
 *
 * DE DÓNDE SALE EL REDISEÑO. De separar dos cosas que estaban mezcladas y que
 * son de naturaleza distinta:
 *
 *   · LO QUE SE DECIDE — de qué tamaño, dónde, en qué talla, de qué color.
 *     Son cuatro preguntas y ninguna necesita más de una fila de botones.
 *   · LO QUE SE COMPRUEBA — el dibujo del bastidor, el antes y el después, qué
 *     le hizo el sistema al arte, qué le hizo a la medida, qué no puede
 *     prometer. Es la cadena de evidencia y no se toca: se lee.
 *
 * Ahora son dos columnas con ese reparto. A la izquierda EL ESCENARIO: el
 * logotipo dentro del bastidor, grande y fijo, con su bitácora debajo. A la
 * derecha SOLO LOS CONTROLES del acto en el que vas. La franja de respuesta
 * —cuánto mide, qué bastidor, qué tamaño, cuánto cuesta— cuelga arriba de las
 * dos, porque es la respuesta de mostrador y cambia con cada toque.
 *
 * Y EL RETOQUE DEL ARTE ARRANCA CERRADO. Estaba abierto por omisión y
 * encabezando el paso, por un pedido razonable —«nadie encuentra la
 * herramienta»— resuelto de la forma más cara: poniendo la excepción delante
 * del caso normal. El recorte, el fondo y el contorno YA CORREN SOLOS en
 * cuanto entra la imagen (ver `prepararElArte` en `Paso3Bordado.tsx`); el
 * panel es para cuando eso no salió bien. Lo que hacía falta era que se
 * encontrara, no que estorbara: ahora es una tarjeta con nombre propio, al pie
 * de los controles, con el aviso de que el arte ya viene preparado.
 *
 * TIPOGRAFÍA · las dos voces, igual que en el resto del sistema. Playfair
 * (`font-marca`) dice dónde estás y qué quedó —los tres actos, el nombre de
 * cada pregunta, la medida final—. Geist dice qué tocar. Ninguna cifra en
 * serif, ningún control en serif.
 */

/** UN SOLO FORMATO DE MEDIDA en el ajuste y en el estudio: centímetros con un
 *  decimal, «8.0 × 5.6 cm». Convivían mm con dos decimales, cm sin decimal y
 *  cm con uno, y la misma medida parecía tres distintas. */
const medidaCm = (anchoCm: number, altoCm: number) =>
  `${anchoCm.toFixed(1)} × ${altoCm.toFixed(1)} cm`;

const ACTOS = [
  { id: "donde", n: "1", titulo: "Tamaño y lugar", Icono: Ruler },
  { id: "hilos", n: "2", titulo: "De qué color", Icono: Palette },
  { id: "resumen", n: "3", titulo: "Lo que quedó", Icono: ClipboardList },
] as const;

type Acto = (typeof ACTOS)[number]["id"];

/** Medio centímetro. Por debajo de eso no hay bordado que valga: es el mínimo
 *  con el que el área trabaja una puntada legible. */
const MINIMO_CM = 0.5;

/** Los cinco lugares de la prenda, en el orden en que se piden en mostrador.
 *  Pecho izquierdo primero porque es el de todos los días. */
const LUGARES = ["Pecho izquierdo", "Pecho derecho", "Frente centrado", "Manga", "Espalda"];

/** Un empujón de rueda o de botón, ya redondeado al décimo de centímetro que
 *  se teclea a mano. Si el redondeo se come el cambio —2.0 × 1.04 vuelve a
 *  2.0— se mueve un décimo a la fuerza, porque una rueda que no mueve nada se
 *  siente rota. */
function conLaRueda(cm: number, factor: number): number {
  const v = Math.round(cm * factor * 10) / 10;
  const movido = v !== cm ? v : Math.round((cm + (factor > 1 ? 0.1 : -0.1)) * 10) / 10;
  return Math.max(MINIMO_CM, movido);
}

/* ═══════════════════════════════════════════════════════════════════════════
 * DEL PORTAL AL ARTE QUE RECIBE DISEÑO
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * EL PORTAL ENTREGA `Vectorizado`; el paquete pide `ArteVectorial`. Los dos
 * describen el mismo trazo, pero `ArteVectorial` es más ancho: trae la cadena
 * de custodia —la huella del original, las paradas del arte, la fidelidad, lo
 * que costó— porque es lo que viaja FUERA del mostrador.
 *
 * LA REGLA DE ESTA TRADUCCIÓN: lo que el portal produce se copia tal cual; lo
 * que el portal NO produce no se rellena a ojo. Donde el contrato admite el
 * hueco, va el hueco (`pasos: {}`, `texto: null`, `derivados` en `null`).
 * Donde el contrato exige un número, va el número que de verdad corresponde y
 * la razón queda escrita aquí y en `etiqueta`, que es lo que la hoja de arte
 * imprime. Los pendientes los levanta `pendientesDelPaquete`, y salen en rojo
 * hasta arriba de la hoja: este mapeo no tiene que disimular nada. */

/** Quién produjo este arte. Sin esto, dos artes de distinta época parecen
 *  comparables y no lo son (ver `ArteVectorial.version`). Es el portal de este
 *  estudio, no el compilador suelto: el trazo pasó por tres confirmaciones de
 *  una persona antes de salir. */
const VERSION_DEL_ARTE_DEL_PORTAL = "portal-del-logotipo/1";

/** Lo que se dice de la caja cuando viene del portal. El portal no reenvía el
 *  puntaje de su detector —`SalidaDelPortal` entrega la caja ya confirmada—,
 *  así que la etiqueta dice de dónde salió en vez de dejar que el `1.00` de la
 *  hoja se lea como un puntaje de detección que nadie midió. */
const ETIQUETA_DE_LA_CAJA =
  "Caja confirmada en pantalla por quien atendió, en el portal del logotipo. " +
  "El portal no entrega el puntaje de su detector: la confianza de 1.00 es la confirmación de la persona, no una medición.";

/** El arte del portal, en el contrato que lee el paquete. `null` en la ruta de
 *  escape: con `marca === SIN_VECTORIZAR` no hubo vector, y un `ArteVectorial`
 *  con el vector vacío sería un paquete que promete arte y no lo trae.
 *
 *  OJO CON EL DISCRIMINANTE: es `marca`, no `vector === null`. Un trazo que
 *  salga vacío llega con `capas: []` y `nodos: 0`, y ESO SÍ se entrega: es un
 *  vector real que resultó pobre, y Diseño tiene derecho a verlo. */
function arteDesdeElPortal(
  s: SalidaDelPortal,
  sha256Original: string,
  /** LA MEDIDA QUE SE VA A BORDAR, la del ajuste. El vector no tiene escala
   *  propia: el portal lo mide contra el lienzo de la posición, y en cuanto
   *  alguien mueve el dial esa medida deja de ser la del bordado. Sin esto el
   *  paquete nombraba los archivos a 130 mm mientras la ficha decía 4 cm. */
  medidaFinal: { anchoCm: number; altoCm: number } | null = null,
): ArteVectorial | null {
  if (s.marca === SIN_VECTORIZAR || !s.vector) return null;
  const v = s.vector;
  return {
    sha256Original,
    /* El folio del logotipo lo pone el NT al darlo de alta y aquí todavía no
     * existe. `armarPaquete` cae al código de la ficha; no se inventa uno. */
    codigoLogotipo: null,
    /* SIN HUELLAS DE PASO. El portal corre en el navegador y no escribe cada
     * parada a disco, así que no hay ruta ni sha por paso que declarar. Vacío
     * es el hueco honesto: el contrato lo admite (`Partial`) y la hoja de arte
     * simplemente no imprime la tabla. */
    pasos: {},
    deteccion: {
      caja: s.caja,
      confianza: 1,
      confirmadaPorPersona: true,
      /* Nadie corrió OCR sobre este arte en el portal. */
      texto: null,
      etiqueta: ETIQUETA_DE_LA_CAJA,
      /* Nadie buscó marcas de terceros. `false` es «no se detectó ninguna»,
       * que es literalmente cierto, y es lo único que este campo dispara:
       * `pendientesDelPaquete` sólo avisa cuando es `true`. */
      marcaTerceros: false,
    },
    /* El portal no corrige perspectiva: el vector es el trazo del recorte tal
     * como se confirmó, sin transformación que aproxime. */
    geometria: "exacta",
    fondo: s.fondo,
    /* No hay redibujo generativo en este proyecto: no se ofreció. */
    redibujo: "no-ofrecido",
    vector: {
      /* El `viewBox` se queda; sólo cambia el tamaño físico que declara la
       * raíz, para que el archivo que abre Diseño mida lo que dice la ficha. */
      svg: medidaFinal
        ? v.svg.replace(
            /width="[\d.]+mm" height="[\d.]+mm"/,
            `width="${Math.round(medidaFinal.anchoCm * 100) / 10}mm" height="${Math.round(medidaFinal.altoCm * 100) / 10}mm"`,
          )
        : v.svg,
      anchoMm: medidaFinal ? Math.round(medidaFinal.anchoCm * 100) / 10 : v.anchoMm,
      altoMm: medidaFinal ? Math.round(medidaFinal.altoCm * 100) / 10 : v.altoMm,
      nodos: v.nodos,
      capas: v.capas,
      /* Los derivados los escribe `prepararPaquete` al armar la carpeta, y
       * declara en `pendientes` los que no pudo. Aquí van en `null` porque
       * aquí todavía no existen. */
      derivados: { pdf: null, eps: null, planosPng: null, previewPng: null },
    },
    /* LA FIDELIDAD NO SE PRESUME. Si la compuerta alcanzó a correr, viene
     * medida; si no, `FIDELIDAD_SIN_MEDIR` dice «revisar» y por qué. */
    fidelidad: s.fidelidad ?? FIDELIDAD_SIN_MEDIR,
    advertencias: v.advertencias,
    lienzo: v.lienzo,
    correcciones: s.correcciones,
    /* Todo corrió local, en el navegador de la tablet: no hubo proveedor que
     * cobrara. El cero es real, no un relleno. */
    costoUsd: 0,
    /* El portal no cronometra el trazo. Cero aquí es «sin medir», no «tardó
     * nada»; no se imprime en ninguna hoja y no decide nada. */
    msTotal: 0,
    version: VERSION_DEL_ARTE_DEL_PORTAL,
  };
}

type Props = {
  src: string;
  /** El arte como llegó del cliente, cuando el de arriba ya es otro porque se
   *  preparó para bordar. Sirve para el antes y el después del bastidor. */
  srcOriginal?: string;
  /** La vista con puntada SÓLO cuando es la imagen elegida («Así se va a
   *  bordar», `arteAlNtDe`); con «Así lo dejamos» llega `null` y todo se ve
   *  con el arte tal cual. Nunca para medir: la puntada agrega luces y
   *  sombras por diseño. */
  srcBordado?: string | null;
  modelo: string;
  tecnica: string;
  /** LA LISTA DE PRECIOS DEL PEDIDO, no una constante. Estaba clavada en
   *  MENUDEO y la franja imprimía «Cuesta $X» sin decir de cuál de las cuatro
   *  listas reales salía, en una pantalla que el cliente aprueba. */
  lista: Lista;
  anchoCm: number | null;
  altoCm: number | null;
  posicion: string;
  /** EL LUGAR QUE YA SE CONFIRMÓ en la pregunta «¿en qué parte va?» del
   *  pedido (p. ej. «Pecho izquierdo»). Existe aunque la prenda no tenga
   *  posiciones en el catálogo del ERP: sin él, la previa decía «sin lugar
   *  elegido» debajo de un lugar que la colaboradora acababa de tocar. */
  lugarElegido?: string | null;
  talla: string;
  onPosicion: (clave: string) => void;
  onTalla: (talla: string) => void;
  mapa: Mapa | null;
  onMapa: (m: Mapa) => void;
  /** QUÉ SE DECIDIÓ DEL FONDO DE ESTE ARTE, decidido donde se haya decidido.
   *
   *  Hay dos vías para llegar aquí y las dos preguntan lo mismo: la parada de
   *  la recepción («¿con fondo o sin fondo?», camino corto) y el portal de este
   *  estudio. Escriben el mismo campo, arriba, porque dos vías que producen
   *  fichas distintas del mismo trabajo son peor que no haber preguntado. */
  fondo?: DecisionDeFondo | null;
  onFondo?: (f: DecisionDeFondo) => void;
  /** EL ARTE VECTORIAL, HACIA ARRIBA. Es lo que el equipo de Diseño recibe en
   *  la carpeta, y hasta hoy moría aquí: el portal lo trazaba, el estudio lo
   *  pintaba y al desmontarse la pantalla se perdía. Sube con la MISMA forma
   *  con la que el empaquetador lo pide (`ArteVectorial`), traducido en
   *  `arteDesdeElPortal`.
   *
   *  `null` NO ES «TODAVÍA NO»: es la ruta de escape. Se emite en cuanto se
   *  sabe —con `marca === SIN_VECTORIZAR`— para que el cierre pueda decir que
   *  este arte va sin vector en vez de callarlo. */
  onArteVectorial?: (a: ArteVectorial | null) => void;
  /** La colaboradora fija la medida a mano. Sin esto, el tamaño lo decidía
   *  siempre el sistema y no había forma de decirle «no, este va de 6 × 4». */
  onMedida: (anchoCm: number, altoCm: number) => void;
  /** El arte cambió aquí mismo. `nuevoOriginal` cuando es OTRO arte —un
   *  retoque—, y el portal se tiene que volver a recorrer sobre él; sin eso es
   *  el mismo arte ya decidido en el portal (el recorte con su fondo, o la
   *  alterna elegida). */
  onArte: (dataUrl: string, opciones?: { nuevoOriginal?: boolean }) => void;
  /** LO QUE EL AJUSTE RESOLVIÓ, HACIA EL PEDIDO, cada vez que cambia: medida
   *  final, aro, clave, tamaño y posición. Es lo que la prenda, el carrito, la
   *  ficha y el PDF leen; esta pantalla no se lo guarda para sí. */
  onResuelto?: (ajuste: AjusteDeLogotipo, aro: number | null) => void;
  /** Una persona ya fijó la medida. El portal no la pisa al confirmarse. */
  medidaFijada?: boolean;
  /** Lo que el portal ya entregó para este bordado, si ya se recorrió. Al
   *  volver a abrir el ajuste no se piden otra vez las tres decisiones. */
  salidaPrevia?: SalidaDelPortal | null;
  /** Lo que entregó el portal, hacia arriba. `undefined` al volver a
   *  revisarlo: lo de antes ya no vale. */
  onSalidaDelPortal?: (s: SalidaDelPortal | undefined) => void;
  /** Qué arte se va a bordar, decidido en la parada 3. */
  onEleccionDelArte?: (e: EleccionDelArte | null) => void;
  /** Se terminó con este bordado y se vuelve al pedido. */
  onFinalizar: () => void;
  /** Encuadrar el arte en el bastidor: es como arranca todo logotipo, al
   *  máximo que la posición y la talla admiten. Deja de estar activo en cuanto
   *  alguien fija la medida a mano. */
  alMaximo: boolean;
  /** Lo que el sistema le hizo al arte antes de montarlo: el recorte, sus
   *  límites y el PNG del ERP. Se enseña como desglose. */
  preparacion?: {
    readonly bitacora: readonly string[];
    readonly puntos: number;
    readonly anchoPx: number;
    readonly altoPx: number;
    readonly resultado: import("@/lib/logo-imagen").Resultado;
  } | null;
  sucursal?: string;
  agente?: string;
  cliente?: string;
  /** Dentro del formulario del pedido. Quita todo lo `sticky`: pegado al
   *  viewport de la página, el encabezado del ajuste se sienta encima de sus
   *  propios controles y los clics no llegan. */
  enLinea?: boolean;
  /** La foto real de la prenda del pedido, para «Así va a quedar». */
  fotoDeLaPrenda?: { principal: string } | null;
};

export function AjusteDelBordado({
  src,
  srcOriginal,
  srcBordado,
  modelo,
  tecnica,
  lista,
  anchoCm,
  altoCm,
  posicion,
  lugarElegido = null,
  talla,
  onPosicion,
  onTalla,
  mapa,
  onMapa,
  fondo = null,
  onFondo,
  onArteVectorial,
  onMedida,
  onArte,
  onFinalizar,
  alMaximo,
  onResuelto,
  medidaFijada = false,
  salidaPrevia = null,
  onSalidaDelPortal,
  onEleccionDelArte,
  preparacion = null,
  sucursal = "PRUEBAS",
  agente = "MOSTRADOR",
  cliente = "",
  enLinea = false,
  fotoDeLaPrenda = null,
}: Props) {
  const [acto, setActo] = useState<Acto>("donde");

  /* ── EL PORTAL, PARADA OBLIGATORIA ANTES DEL ACTO 1 ──────────────────────
   *
   * QUÉ SE ARREGLA AQUÍ. `prepararElArte` recortaba Y QUITABA EL FONDO por su
   * cuenta, sin que nadie lo mirara, y el estudio abría con esas dos
   * decisiones ya tomadas sobre el arte de un cliente. El portal las devuelve
   * a quien le tocan: se ve el recorte, se decide el fondo y se confirma el
   * vector, tres toques propios que no se fusionan ni vienen marcados.
   *
   * POR QUÉ ES PARADA Y NO PUERTA. Esto fue una puerta —una tarjeta que decía
   * «el recorte y el fondo se aplicaron solos, toca aquí para revisar»— y no
   * alcanzaba: con una puerta, lo automático sigue siendo el camino por
   * omisión y el único que no cuesta un toque. Lo que se pidió es que la
   * PERSONA decida si se quita el fondo o se deja. Un sistema que decide y
   * luego ofrece revisar no es un sistema que propone y espera. Así que el
   * acto 1 no existe hasta que el arte pasó por aquí.
   *
   * Y NADIE QUEDA ATRAPADO. Si la imagen no se puede leer, el portal lo dice y
   * el panel se cierra por su propio botón «Listo» —el del encabezado, en
   * `Paso3Bordado`—: se sale del estudio sin haber fingido una decisión, con
   * el bordado tal como estaba. Lo que no hay es un atajo que salte la parada
   * y siga al acto 1, porque eso sería la puerta otra vez.
   *
   * Y LA MEDIDA DEJA DE SALIR DE PÍXELES. El portal entrega `anchoMm`/`altoMm`
   * medidos sobre el vector contra el lienzo de la posición; eso es lo que
   * entra al ajuste por `onMedida`, en vez de la proporción que se derivaba de
   * la imagen. Cuando el trazo no salió, `marca` llega en `sin-vectorizar` y
   * se dice en el acto 3 en vez de perderse en el camino. */
  /* ARRANCA CON LO QUE YA SE DECIDIÓ. Este panel se desmonta al tocar
   * «Listo», y como estado propio el portal nacía vacío en cada visita: volver
   * a abrir el ajuste pedía otra vez el recorte, el fondo y el vector de un
   * arte que ya estaba revisado. Lo decidido vive arriba, junto al bordado. */
  const [arteDelPortal, setArteDelPortal] = useState<SalidaDelPortal | null>(salidaPrevia);
  const revisarDeNuevo = () => {
    setArteDelPortal(null);
    onSalidaDelPortal?.(undefined);
  };

  /** El arte tal como llegó del cliente. Es lo que el portal tiene que abrir:
   *  `src` ya viene recortado y aplanado, y mirar un recorte para decidir el
   *  recorte no decide nada. */
  const fuenteDelPortal = srcOriginal || src;

  /* Arte nuevo, portal nuevo. Sin esto, cambiar de logotipo dejaba en pantalla
   * el vector del anterior con su medida puesta. */
  /* Sólo cuando la fuente CAMBIA, no al montarse: al montarse, lo que trae
   * `salidaPrevia` es de este mismo arte y es justo lo que hay que conservar. */
  const fuenteVista = useRef(fuenteDelPortal);
  /* AL ABRIR EL ESTUDIO SE PRECARGAN EL DETECTOR Y VTRACER: el pre-análisis y
   * el trazo los ESPERAN (v2 de la lógica de fotos), así que mientras antes
   * empiecen a bajar, menos se nota. Idempotente y nunca lanza. */
  useEffect(() => {
    precargarDetector();
  }, []);
  /** El último arte que el portal le entregó al pedido. */
  const delPortal = useRef<string | null>(null);
  useEffect(() => {
    if (fuenteVista.current === fuenteDelPortal) return;
    /* Y NO CUANDO EL CAMBIO LO HIZO EL PROPIO PORTAL. Al confirmarse, el
     * pedido pasa a llevar el arte decidido; si quien monta el panel no tiene
     * el original aparte, la fuente ES ese arte, y sin esta guarda el portal
     * se reabría sobre su propio resultado. */
    if (fuenteDelPortal === delPortal.current) {
      fuenteVista.current = fuenteDelPortal;
      return;
    }
    fuenteVista.current = fuenteDelPortal;
    setArteDelPortal(null);
    /* Y SE VUELVE AL PRINCIPIO. Con arte nuevo sin revisar, quedarse en «de qué
     * color» sería mirar los hilos de un logotipo que todavía no existe. */
    setActo("donde");
  }, [fuenteDelPortal]);

  /* ── EL ARTE SUBE, CON LA HUELLA DEL ORIGINAL ─────────────────────────────
   *
   * Va en un efecto y no dentro de `recibirDelPortal` porque `sha256Original`
   * es el hash del ARCHIVO del cliente y hashear es asíncrono. La alternativa
   * —mandar el arte sin huella y corregirlo después— dejaría escrito un
   * `ArteVectorial` con la cadena de custodia rota durante unos milisegundos,
   * y ese es justo el dato con el que seis meses después se comprueba que el
   * vector salió de ESTE archivo.
   *
   * SI EL NAVEGADOR NO DA `crypto.subtle` —contexto inseguro— la huella sale
   * `sin-huella-contexto-inseguro` y viaja así: declarada, no fingida. */
  /* LA HUELLA SE CALCULA UNA VEZ POR ARCHIVO, no una por cada muesca del
   * dial: la medida del vector sigue al ajuste en vivo (ver más abajo), y
   * volver a hashear el original en cada cambio sería trabajo tirado. */
  const [huella, setHuella] = useState<{ de: string; hex: string } | null>(null);
  useEffect(() => {
    let vivo = true;
    void sha256DeDataUrl(fuenteDelPortal)
      .then((h) => vivo && setHuella({ de: fuenteDelPortal, hex: h.hex }))
      .catch(() => vivo && setHuella({ de: fuenteDelPortal, hex: SIN_HUELLA }));
    return () => {
      vivo = false;
    };
  }, [fuenteDelPortal]);

  /** El vector del portal, listo para pintarse. Se usa como arte del bordado
   *  en «Así va a quedar»: es el que se va a producir.
   *
   *  SÓLO SI ALGUIEN LO APROBÓ. Un vector rechazado seguía dibujándose aquí
   *  porque el `svg` viaja igual en la salida; lo que se va a bordar entonces
   *  es la alterna elegida, y eso es lo que se enseña. */
  /* Y SÓLO SI ES «FIEL» (decisión 2026-10-04). Un vector «revisar» no se
   * compone sobre la prenda: va el recorte limpio en raster. */
  const vectorAprobado =
    arteDelPortal?.fidelidad?.veredicto === "fiel" &&
    (arteDelPortal.eleccion == null || arteDelPortal.eleccion.arte === "vector-aprobado");
  const svgDelPortal = useMemo(
    () =>
      arteDelPortal?.svg && vectorAprobado && arteDelPortal.marca !== SIN_VECTORIZAR
        ? `data:image/svg+xml;utf8,${encodeURIComponent(arteDelPortal.svg)}`
        : null,
    [arteDelPortal, vectorAprobado],
  );
  /** Lo que se va a bordar cuando NO es el vector: la alterna elegida, o el
   *  recorte del portal si el trazo no salió. */
  const pngElegido = arteDelPortal
    ? (arteDelPortal.eleccion?.png ?? arteDelPortal.recortePng ?? null)
    : null;
  const declaracionDelArte = arteDelPortal?.eleccion?.declaracion ?? null;

  /* EL RETOQUE DESPUÉS DEL PORTAL. El arte del pedido cambia y «Así va a
   * quedar» tiene que enseñar ESE, no el vector que el portal trazó sobre el de
   * antes. El original del cliente sigue siendo el «antes» del bastidor, y el
   * vector no se da por bueno para el arte nuevo: se dice, y «Volver a
   * revisarlo» lo traza otra vez. */
  const [retocado, setRetocado] = useState<string | null>(null);
  const retocadoEnPantalla = retocado != null && retocado === src;

  /* Lo que el retoque acaba de generar, todavía sin aplicar. El bastidor lo
   * enseña en cuanto se genera: ver el resultado ANTES de aceptarlo es el
   * punto del paso. Sigue sin aplicarse y la pantalla lo dice. */
  const [previa, setPrevia] = useState<{
    png: string;
    anchoCm: number | null;
    altoCm: number | null;
  } | null>(null);

  /* EL FALLO SE GUARDA, NO SE TIRA.
   *
   * Aquí había `return esFallo(r) ? null : r`, y ese `null` era un agujero:
   * `ajustarLogotipo` devuelve un `motivo` escrito para leerse —«la posición X
   * no tiene medida capturada para la talla 4L; tiene para: CH, 0M, 0L, XL,
   * 2L»— y se descartaba entero. Con `ajuste === null` el bastidor se queda sin
   * número Y el renglón que viaja al sistema sale con la medida cruda del
   * archivo, sin posición ni talla. Un pedido mal medido y ni una palabra.
   *
   * No saltaba nunca porque la talla arrancaba clavada en 0L, que todas las
   * posiciones cubren. Al conectar la talla real del pedido, 311 de las 1 179
   * combinaciones (posición × talla) se quedan sin medida tabulada: una de
   * cada cuatro. Ahora se dicen. */
  const resultado = useMemo(() => {
    if (anchoCm == null || altoCm == null || !posicion) return null;
    return ajustarLogotipo({
      anchoCm,
      altoCm,
      posicion,
      talla,
      modelo,
      tipo: 1,
      lista: listaValida(lista),
      alMaximo,
    });
  }, [anchoCm, altoCm, posicion, talla, modelo, lista, alMaximo]);

  const ajuste = resultado && !esFallo(resultado) ? resultado : null;
  /** Por qué no se pudo ajustar, cuando no se pudo. `null` es lo normal. */
  const motivoDelFallo = resultado && esFallo(resultado) ? resultado.motivo : null;

  /* EL BASTIDOR DE LA RESPUESTA, CALCULADO UNA VEZ. Lo comparten la franja de
   * arriba y el renglón que viajaría al sistema: si cada uno lo calculara por
   * su lado, un día dejarían de coincidir —que es exactamente el defecto que
   * esta pantalla ya tuvo—. */
  const aroDeLaRespuesta = useMemo(() => {
    if (!ajuste) return null;
    const diagonal = Math.hypot(ajuste.final.anchoCm, ajuste.final.altoCm);
    return aroParaLaPosicion(topeDeLaPosicionElegida(ajuste.posicion.clave), diagonal).aro;
  }, [ajuste]);

  /* ── LO RESUELTO SUBE AL PEDIDO, EN VIVO ──────────────────────────────────
   *
   * LA CAUSA DEL DEFECTO. El ajuste calculaba medida, aro, clave y tamaño y se
   * los quedaba: la prenda del pedido, el carrito, la ficha y el PDF seguían
   * leyendo lo que había en la elección antes de abrir esta pantalla. Ahora
   * cada resolución se entrega hacia arriba y quien monta el panel la escribe
   * en la elección; todos los demás la derivan de ahí. `ajuste` sale de un
   * `useMemo`, así que sólo cambia cuando cambia de verdad. */
  const avisarResuelto = useRef(onResuelto);
  avisarResuelto.current = onResuelto;
  useEffect(() => {
    if (ajuste) avisarResuelto.current?.(ajuste, aroDeLaRespuesta);
  }, [ajuste, aroDeLaRespuesta]);

  /* ── EL ARTE SUBE, CON LA HUELLA DEL ORIGINAL Y LA MEDIDA DEL AJUSTE ──────
   *
   * Espera a la huella: mandar el arte sin ella y corregirlo después dejaría
   * escrito un `ArteVectorial` con la cadena de custodia rota, y ese es el
   * dato con el que seis meses después se comprueba que el vector salió de
   * ESTE archivo. Si el navegador no da `crypto.subtle` la huella sale
   * `sin-huella-contexto-inseguro`: declarada, no fingida.
   *
   * Y SIGUE AL DIAL: la medida del vector es la del bordado, no la que el
   * portal midió contra el lienzo. */
  const finalAncho = ajuste?.final.anchoCm ?? null;
  const finalAlto = ajuste?.final.altoCm ?? null;
  const avisarVector = useRef(onArteVectorial);
  avisarVector.current = onArteVectorial;
  useEffect(() => {
    const emitir = avisarVector.current;
    if (!emitir || !arteDelPortal) return;
    if (arteDelPortal.marca === SIN_VECTORIZAR || !arteDelPortal.vector) {
      emitir(null);
      return;
    }
    if (!huella || huella.de !== fuenteDelPortal) return;
    const medida =
      finalAncho != null && finalAlto != null ? { anchoCm: finalAncho, altoCm: finalAlto } : null;
    emitir(arteDesdeElPortal(arteDelPortal, huella.hex, medida));
  }, [arteDelPortal, huella, fuenteDelPortal, finalAncho, finalAlto]);

  /* EL RENGLÓN QUE VIAJARÍA AL SISTEMA, con la verdad de esta pantalla.
   * `preparacion.resultado` trae la medida con la que el compilador midió el
   * ARCHIVO, y esa no es la medida del bordado: la del bordado la deciden la
   * posición, la talla y el tamaño elegidos aquí, que son los que se cobran y
   * se firman. Del compilador se conserva lo que solo él sabe —el contorno,
   * sus segmentos, la confianza— y se reemplaza lo que esta pantalla decide. */
  const paraElSistema = useMemo(() => {
    if (!preparacion) return null;
    const r = preparacion.resultado;
    if (!ajuste) return r;
    const hilos = mapa ? hilosParaElNt(mapa) : r.hilos;
    return {
      ...r,
      anchoCm: ajuste.final.anchoCm,
      altoCm: ajuste.final.altoCm,
      aro: aroDeLaRespuesta,
      hilos,
      claveTamano: ajuste.tamano.clave
        ? { ...(r.claveTamano ?? {}), clave: ajuste.tamano.clave }
        : r.claveTamano,
    } as typeof r;
  }, [preparacion, ajuste, mapa, aroDeLaRespuesta]);

  /* QUÉ ACTO ESTÁ DE VERDAD RESUELTO. Son las dos cosas que producción
   * necesita: una medida que quepa, y un hilo por cada área del logotipo.
   *
   * «LO QUE QUEDÓ» NUNCA SE PALOMEA, y eso es deliberado: no es una tarea, es
   * una lectura. Con `true` fijo abría el ajuste con la palomita puesta en un
   * acto que nadie había visto, y una palomita que aparece sola no dice
   * «resuelto», dice «aquí no hace falta entrar». */
  const huerfanas = mapa ? areasHuerfanas(mapa) : [];
  const resuelto: Record<Acto, boolean> = {
    donde: ajuste != null,
    hilos: mapa != null && (mapa.areas?.length ?? 0) > 0 && huerfanas.length === 0,
    resumen: false,
  };

  /* El ajuste de la previa: el dibujo del bastidor tiene que hablar del arte
   * que se está decidiendo, no del que ya tiene el pedido. Sin esto, al
   * generar un retoque la imagen cambiaba pero el DIBUJO seguía calculado con
   * la medida vieja: el logotipo nuevo al tamaño del viejo, en el aro del
   * viejo, en una pantalla que se llama «cómo entra en el bastidor». */
  const ajusteDeLaPrevia = useMemo(() => {
    if (previa?.anchoCm == null || previa.altoCm == null || !posicion) return null;
    const r = ajustarLogotipo({
      anchoCm: previa.anchoCm,
      altoCm: previa.altoCm,
      posicion,
      talla,
      modelo,
      tipo: 1,
      lista: listaValida(lista),
      alMaximo,
    });
    return esFallo(r) ? null : r;
  }, [previa, posicion, talla, modelo, lista, alMaximo]);

  /* LA PRENDA Y EL LUGAR, PARA LA PREVIA DE «ASÍ VA A QUEDAR». La foto es la
   * real del modelo cuando existe; el encuadre son los mismos porcentajes que
   * usa la previa del paso 3, de `encuadreDe`. Ninguno de los dos se inventa:
   * si el modelo no tiene fotografía, `fotoDe` devuelve null y la previa lo
   * dice en vez de pintar una tela imaginaria. */
  /* LA FOTO ES LA DE LA PRENDA DEL PEDIDO cuando quien monta el panel la
   * tiene: `modelo` es el genérico del SKU, y con él «Así va a quedar» decía
   * «este modelo no tiene fotografía» debajo de una prenda que sí la tiene. */
  const fotoDelModelo = useMemo(
    () => fotoDeLaPrenda ?? fotoDe(modelo) ?? null,
    [fotoDeLaPrenda, modelo],
  );
  const encuadreDelLugar = useMemo(() => {
    const p = buscarPosicion(posicion, modelo);
    if (!p) return null;
    const e = encuadreDe(p.descripcion);
    return { x: e.x, y: e.y, ancho: e.ancho };
  }, [posicion, modelo]);
  const nombreDelLugar = useMemo(() => {
    const p = buscarPosicion(posicion, modelo);
    return p ? encuadreDe(p.descripcion).nombre : null;
  }, [posicion, modelo]);

  const ajusteEnElAro = ajusteDeLaPrevia ?? ajuste;

  /** Agrandar o achicar desde el bastidor, con la rueda o con los dos botones.
   *
   *  SE MIDE DESDE LO QUE SE VE, no desde lo que se pidió. Si alguien escribió
   *  20 cm en una posición que topa en 8, lo dibujado son 8: rodar hacia abajo
   *  tiene que achicar desde ahí y no gastar quince muescas bajando de 20 a 8
   *  sin que la pantalla se mueva. La proporción se conserva siempre: un
   *  logotipo deformado es de los errores que se descubren ya bordados. */
  const escalarEnElAro = (factor: number) => {
    if (!ajuste) return;
    const { anchoCm: a, altoCm: b } = ajuste.final;
    const ancho = conLaRueda(a, factor);
    onMedida(ancho, Math.max(MINIMO_CM, Math.round((ancho / (a / b)) * 10) / 10));
  };

  /* LO QUE SALE DEL PORTAL ENTRA AL AJUSTE, no se guarda de adorno. La medida
   * en milímetros se convierte a centímetros —que es la unidad de todo el
   * ajuste y del precio— y se fija como medida a mano: la decidió una persona
   * mirando el vector, así que gana sobre cualquier derivación automática. */
  const recibirDelPortal = (s: SalidaDelPortal) => {
    setArteDelPortal(s);
    onSalidaDelPortal?.(s);
    /* Y LA DECISIÓN DEL FONDO SUBE, no se queda en esta pantalla: es de la
     * ficha del logotipo, y por el camino corto la escribe la recepción. */
    onFondo?.(s.fondo);
    /* QUÉ ARTE SE VA A BORDAR, también hacia arriba: la ficha, el PDF y la
     * entrega a Diseño imprimen su declaración cuando no es un vector. */
    onEleccionDelArte?.(s.eleccion ?? null);
    /* Y EL ARTE DEL PEDIDO PASA A SER EL DECIDIDO. El portal recorta y decide
     * el fondo sobre el original; si el pedido se quedara con el recorte
     * automático, la prenda, el carrito y el PDF enseñarían un fondo que una
     * persona acaba de rechazar. Cuando el vector se rechazó, viaja la alterna
     * elegida. Es el mismo arte ya revisado: no reabre el portal.
     *
     * Con el vector aprobado y el fondo quitado, el arte preparado ya dice lo
     * mismo —recortado y sin fondo— y se conserva: es el que trae el antes y
     * el después del bastidor. */
    const rechazado = s.eleccion != null && s.eleccion.arte !== "vector-aprobado";
    const decidido = rechazado
      ? (s.eleccion!.png ?? s.recortePng)
      : s.fondo.decision === "conservado"
        ? s.recortePng
        : null;
    if (decidido && decidido !== src) {
      delPortal.current = decidido;
      onArte(decidido);
    }
    /* La medida del vector entra sólo si nadie la fijó a mano: volver a
     * revisar el fondo no tiene por qué deshacer los 4 cm que pidió el
     * cliente. */
    if (!medidaFijada && s.anchoMm != null && s.altoMm != null) {
      onMedida(Math.round(s.anchoMm) / 10, Math.round(s.altoMm) / 10);
    }
  };

  /** El portal está ocupando la pantalla, y no sólo el acto 1: mientras el
   *  arte no esté revisado no hay acto ninguno. Lo demás no se dibuja porque
   *  el tamaño y el bastidor hablan de un arte que se está decidiendo en ese
   *  mismo momento, y porque el comparador del portal y el del bastidor son el
   *  mismo bloque —dos a la vez serían dos respuestas a la pregunta «¿se le
   *  movió algo al logotipo?»—. */
  const enElPortal = !arteDelPortal && Boolean(fuenteDelPortal);

  return (
    <div
      className="mx-auto max-w-[1400px]"
      data-testid="estudio-de-bordado"
      data-portal={arteDelPortal ? "confirmado" : enElPortal ? "abierto" : "sin-revisar"}
      data-marca={arteDelPortal?.marca ?? ""}
    >
      {/* ── LOS TRES ACTOS Y LA RESPUESTA, JUNTOS Y PEGADOS ARRIBA ──────
       * Van juntos porque son el encabezado de la pantalla: dónde vas y qué
       * quedó. Antes solo el camino era `sticky` y la franja se iba de la
       * pantalla justo mientras se teclea el ancho o se rueda el aro —el
       * momento en que el cliente pregunta «¿y si lo hago más chico?»—. */}
      <div
        className={
          enLinea
            ? "pb-2"
            : "sticky top-0 z-20 -mx-4 bg-background/94 px-4 pt-1.5 pb-2 backdrop-blur-md"
        }
      >
        {/* EL RAIL SE BLOQUEA MIENTRAS EL ARTE NO ESTÁ REVISADO. Sin esto la
         * parada no sería obligatoria: bastaba tocar «De qué color» para
         * saltársela y seguir con lo que el sistema decidió solo. Se queda a la
         * vista —hace falta saber que son tres actos y que empiezan después—
         * pero no responde. */}
        <Rail acto={acto} onActo={setActo} resuelto={resuelto} bloqueado={enElPortal} />
        {/* Y LA FRANJA DE RESPUESTA TAMPOCO: dice de qué tamaño queda y cuánto
         * cuesta, y las dos cosas salen de una medida que se está decidiendo
         * en la pantalla de abajo. Afirmar un precio mientras se decide el
         * arte es la contradicción que esta pantalla ya tuvo una vez. */}
        {ajuste && !enElPortal && (
          <Respuesta ajuste={ajuste} lista={listaValida(lista)} aro={aroDeLaRespuesta} />
        )}
        {/* SIN POSICIÓN DEL CATÁLOGO NO HAY AJUSTE, y se dice. Antes se caía a
         * la posición de otra prenda y el aviso hablaba de una talla que esa
         * otra prenda no tiene. El ERP no hereda ni convierte tallas. */}
        {!posicion && !enElPortal && (
          <p
            data-testid="sin-posiciones-del-modelo"
            className="mt-2 flex gap-2 rounded-xl border border-warning/50 bg-warning/10 px-3.5 py-2.5 text-[13px] leading-snug text-foreground"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
            {/* Lo que falta es la MEDIDA del catálogo, no el lugar: si ya se
             * eligió, se nombra y se dice sólo lo que de verdad falta. */}
            {lugarElegido
              ? `${lugarElegido}: este modelo no tiene su medida en el catálogo. El tamaño y el precio los confirma Bordados.`
              : SIN_POSICIONES_DEL_MODELO}
          </p>
        )}
      </div>

      {/* ── DOS COLUMNAS, SALVO AL ELEGIR LOS HILOS ──────────────────────────
       * El escenario acompaña al acto 1 y al 3, donde lo que se decide se
       * comprueba CONTRA el dibujo del bastidor: de qué tamaño queda, cómo
       * entra, qué le hizo el sistema.
       *
       * En el acto 2 se va, y no es una excepción de conveniencia. `MapaDeHilos`
       * trae su propio dibujo del logotipo —sobre él se toca para elegir un
       * área—, así que el bastidor de al lado no comprueba nada que no esté ya
       * en pantalla; lo único que hacía era robarle 470 px a sus tres columnas
       * —el dibujo, las áreas y el buscador del catálogo IRIS— y dejarlas a
       * 130 px cada una, con los nombres de los hilos partidos en tres
       * renglones. Elegir un color de hilo contra una carta de 301 es la tarea
       * más fina de esta pantalla y necesita el ancho. */}
      {/* ── PRIMERO LO QUE EL SISTEMA YA HIZO ──────────────────────────────
       * Va ANTES de la rejilla a propósito, no dentro de una de sus columnas.
       * Apilado —que es como se ve dentro del pedido— la columna del escenario
       * cae primero, así que meter esto ahí lo dejaba DEBAJO del bastidor. Y lo
       * que se pidió es lo contrario: al oprimir AJUSTAR LOGOTIPO lo primero
       * que se ve es el recorte, y el bastidor va abajo.
       *
       * Solo en el acto 1: en «de qué color» manda el mapa de hilos, y en «lo
       * que quedó» ya está el resumen. */}
      {/* ── LO QUE DEJÓ EL PORTAL, YA PASADA LA PARADA ─────────────────────
       *
       * Esta tarjeta era la puerta —«el sistema decidió solo, toca aquí para
       * revisar»— y ya no lo es: cuando se dibuja, el arte YA pasó por el
       * portal. Dice qué se decidió y con qué medida se está trabajando, y
       * deja volver a entrar, que es lo que hace falta cuando el cliente
       * cambia de opinión sobre el fondo. */}
      {acto === "donde" && arteDelPortal && (
        <section
          className="mt-4 rounded-2xl border-2 border-azure/45 bg-azure-soft p-4"
          data-testid="revisar-el-arte"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold tracking-[0.14em] text-azure uppercase">
                El arte, revisado
              </p>
              <p className="mt-1 max-w-[62ch] text-[13px] leading-snug text-foreground">
                {declaracionDelArte
                  ? declaracionDelArte
                  : arteDelPortal.marca === SIN_VECTORIZAR
                    ? "El trazo no salió y se siguió con el recorte plano, marcado sin-vectorizar. Diseño lo recibe con esa marca."
                    : `El recorte, el fondo y el vector los confirmó una persona, y la medida sale del vector: ${arteDelPortal.anchoMm != null && arteDelPortal.altoMm != null ? medidaCm(arteDelPortal.anchoMm / 10, arteDelPortal.altoMm / 10) : "sin medida del vector"}.${ajuste ? ` Va a bordarse a ${medidaCm(ajuste.final.anchoCm, ajuste.final.altoCm)}.` : ""}`}
              </p>
              {retocadoEnPantalla && (
                <p
                  data-testid="vector-de-antes-del-retoque"
                  className="mt-1.5 max-w-[62ch] text-[12px] font-semibold leading-snug text-warning-foreground"
                >
                  El arte se retocó después de revisarlo: el vector es del arte de antes. Vuelve a
                  revisarlo para trazar el nuevo.
                </p>
              )}
            </div>
            <button
              type="button"
              data-testid="abrir-portal"
              onClick={revisarDeNuevo}
              className="touch press inline-flex shrink-0 items-center gap-2 rounded-xl bg-navy px-5 text-[13px] font-bold text-white"
            >
              <Wand2 className="size-4" aria-hidden />
              Volver a revisarlo
            </button>
          </div>
        </section>
      )}

      {/* ── LA PARADA OBLIGATORIA ──────────────────────────────────────────
       * El recorte y el fondo son decisiones sobre el arte de un cliente y
       * ninguna es del código —el compilador recibe `quitarFondo` COMO
       * PARÁMETRO justamente por eso—. Aquí es donde vuelven a quien le tocan,
       * antes de que exista una medida que cobrar. */}
      {enElPortal && (
        <div className="mt-4" data-testid="parada-del-arte">
          <p className="text-[11px] font-bold tracking-[0.14em] text-azure uppercase">
            Antes de medir: el arte se revisa
          </p>
          <p className="mt-1 max-w-[70ch] text-[13px] leading-snug text-muted-foreground">
            Son tres decisiones y las tres son de una persona: hasta dónde recorta, si el fondo se
            quita o se queda, y si el trazo quedó fiel. Después se mide y se cobra.
          </p>
          {/* EL ANCHO YA NO SE COMPENSA DESDE AQUÍ. Esto llevaba una clase que
           * apilaba el portal cuando iba dentro de la hoja del pedido, porque
           * su rejilla se partía con una media consulta de VIEWPORT y en la
           * hoja —516 px de los 1 080 de la tablet— al recorte le quedaban
           * 176 px. El portal pasó a consultas de CONTENEDOR y se mide solo. */}
          <div className="mt-3">
            <PortalDelLogotipo
              src={fuenteDelPortal}
              posicion={posicion}
              /* Decidido ya en la recepción: el portal no lo vuelve a pedir. */
              fondoDecidido={fondo?.decision ?? null}
              alConfirmar={recibirDelPortal}
            />
          </div>
        </div>
      )}

      {acto === "donde" && !enElPortal && (
        <div className="mt-4 grid gap-7">
          <ElRecorte
            original={preparacion?.resultado.original ?? null}
            recortado={preparacion?.resultado.lista?.png ?? null}
          />

          {/* «ASÍ SE VE EN TU PRENDA» ES ÉSTA, Y NO HAY UNA SEGUNDA. Lo que
           * cambia es el arte que se dibuja: cuando el portal entregó vector «fiel»,
           * se dibuja el VECTOR —que es lo que se va a producir— y no el PNG
           * con textura de puntada. Si el trazo no salió, se cae al recorte
           * plano del portal, y de ahí al arte preparado de siempre. */}
          <EnLaPrenda
            bordado={
              retocadoEnPantalla
                ? src
                : (svgDelPortal ?? pngElegido ?? preparacion?.resultado.bordado?.png ?? null)
            }
            recorte={preparacion?.resultado.lista?.png ?? src ?? null}
            foto={fotoDelModelo}
            nombreDeLaPosicion={nombreDelLugar ?? lugarElegido ?? "sin lugar elegido"}
            anchoCm={ajuste?.final.anchoCm ?? anchoCm}
            maxCm={ajuste ? (ajuste.maximo.anchoCm ?? ajuste.maximo.aroCm) : null}
            anchoMaxPct={encuadreDelLugar?.ancho ?? 15}
            xPct={encuadreDelLugar?.x ?? 50}
            yPct={encuadreDelLugar?.y ?? 35}
          />

          {preparacion && <ProcesoEnImagenes resultado={preparacion.resultado} />}
        </div>
      )}

      {/* ── DOS COLUMNAS SOLO CUANDO DE VERDAD CABEN ──────────────────────
       *
       * EL DEFECTO, y era de los caros. Estas columnas se pedían con `lg:` y
       * `xl:`, que son medias consultas de VIEWPORT, no de contenedor. En la
       * tablet de mostrador el viewport mide 1 080 px SIEMPRE, así que se
       * partían en dos aunque este panel viviera dentro de la hoja del pedido,
       * que da 516 px: la primera columna se llevaba sus 420 fijos y a la
       * segunda —la de «¿De qué tamaño?», «¿Dónde va en la prenda?» y el botón
       * AJUSTAR LOGOTIPO— le quedaban 76 px. Su contenido se desbordaba hasta
       * x=821 y aterrizaba DEBAJO de la ficha del pedido, que es `sticky` y se
       * comía el toque.
       *
       * Lo que eso significa en mostrador: la vendedora no podía tocar «Pecho
       * derecho» ni generar el ajuste. No fallaba nada —la lógica responde
       * perfecta si el clic llega—, simplemente el dedo no alcanzaba el botón.
       * Tres pruebas de interfaz llevaban días en rojo diciendo exactamente
       * esto y se leían como si fueran pruebas viejas.
       *
       * QUIEN MONTA EL PANEL ES EL ÚNICO QUE SABE CUÁNTO ESPACIO LE ESTÁ
       * DANDO, y por eso se decide con `enLinea` y no con el ancho de la
       * ventana — el mismo criterio que ya usa `amplio` en `MapaDeHilos`. En
       * línea se apila: el escenario arriba, lo que se toca abajo, a todo lo
       * ancho de la hoja. */}
      {/* MIENTRAS EL PORTAL ESTÁ ABIERTO, ESTO NO SE DIBUJA. No es un gusto de
       * composición: el comparador del bastidor y el del portal son el mismo
       * bloque, y dos a la vez son dos respuestas a la misma pregunta. Se
       * esconde con la utilidad `hidden` y no con el atributo HTML, porque las
       * utilidades de display ganan por orden en la hoja. */}
      <div
        className={
          enElPortal
            ? "hidden"
            : acto === "hilos"
              ? "mt-4"
              : enLinea
                ? "mt-4 grid items-start gap-5"
                : "mt-4 grid items-start gap-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,470px)_minmax(0,1fr)]"
        }
      >
        {/* ═══ EL ESCENARIO · lo que se comprueba ═══════════════════════ */}
        {acto !== "hilos" && (
          <Escenario
            enLinea={enLinea}
            ajuste={ajusteEnElAro}
            motivoDelFallo={motivoDelFallo}
            /* LA ELEGIDA (Diego, 2026-10-07): con «Así se va a bordar» el aro
             * enseña esa vista; con «Así lo dejamos», el arte tal cual. */
            src={previa?.png ?? srcBordado ?? src}
            srcOriginal={previa ? src : (srcOriginal ?? null)}
            previa={previa}
            onEscalar={escalarEnElAro}
            preparacion={preparacion}
            cambios={ajuste?.cambios ?? []}
            pendientes={ajuste?.pendientes ?? []}
          />
        )}

        {/* ═══ LO QUE SE TOCA · el acto en el que vas ═══════════════════ */}
        <div className="min-w-0">
          {acto === "donde" && (
            <TamanoYLugar
              modelo={modelo}
              tecnica={tecnica}
              talla={talla}
              posicion={posicion}
              onPosicion={onPosicion}
              onTalla={onTalla}
              onListo={() => setActo("hilos")}
              ajuste={ajuste}
              anchoCm={anchoCm}
              altoCm={altoCm}
              onMedida={onMedida}
              src={src}
              onArte={(d, o) => {
                if (o?.nuevoOriginal) setRetocado(d);
                onArte(d, o);
              }}
              onPrevia={setPrevia}
            />
          )}

          {acto === "hilos" && (
            <section>
              {/* LA SECCIÓN DE HILOS (pedido de Diego) es el único lugar donde
               * se eligen: el acto se queda —cambiar el rail es de Diego— pero
               * monta la misma sección que /logotipo y el paso 3. Se ve el
               * logotipo bordado; el color se lee del arte limpio. */}
              <SeccionDeHilos
                srcVista={srcBordado ?? src}
                srcLimpio={src}
                inicial={mapa}
                contexto={{ tipoLogotipo: null, descripcionTela: null }}
                onMapa={onMapa}
                onContinuar={() => setActo("resumen")}
                onVolver={() => setActo("donde")}
              />
            </section>
          )}

          {acto === "resumen" && (
            <section className="grid gap-4">
              <div>
                <Pregunta>Así quedó</Pregunta>
                <div className="cortina-sube mt-2.5 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)] sm:p-5">
                  <ResumenDelBordado ajuste={ajuste} mapa={mapa} tecnica={tecnica} />
                </div>
              </div>

              {/* ── LO QUE DECIDIÓ UNA PERSONA EN EL PORTAL ──────────────
               * La marca `sin-vectorizar` viaja hasta aquí y se imprime. Si se
               * perdiera en el camino el portal quedaría mintiendo: Diseño
               * recibiría un recorte plano creyendo que es vector. */}
              {arteDelPortal && (
                <div
                  className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)] sm:p-5"
                  data-testid="arte-del-portal"
                  data-marca={arteDelPortal.marca ?? ""}
                >
                  <Pregunta>El arte, como quedó</Pregunta>
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {(
                      [
                        [
                          "Medida del vector",
                          arteDelPortal.anchoMm != null && arteDelPortal.altoMm != null
                            ? medidaCm(arteDelPortal.anchoMm / 10, arteDelPortal.altoMm / 10)
                            : "sin vector: no hay medida del vector",
                        ],
                        [
                          "Fondo",
                          `${arteDelPortal.fondo.decision === "quitado" ? "quitado" : "conservado"}${
                            arteDelPortal.fondo.siguioPropuesta ? "" : " (contra la propuesta)"
                          }`,
                        ],
                        [
                          "Fidelidad",
                          arteDelPortal.fidelidad
                            ? arteDelPortal.fidelidad.veredicto
                            : "no se pudo comparar",
                        ],
                        [
                          "Toques de una persona",
                          `${arteDelPortal.toques}${
                            arteDelPortal.correcciones.length > 0
                              ? ` · ${arteDelPortal.correcciones.length} corrección${arteDelPortal.correcciones.length === 1 ? "" : "es"}`
                              : ""
                          }`,
                        ],
                      ] as const
                    ).map(([k, v], i) => (
                      <li
                        key={k}
                        style={{ ["--i" as string]: String(i) }}
                        className="brota flex items-baseline gap-1.5 rounded-xl border border-border bg-background px-2.5 py-1.5 text-[12px]"
                      >
                        <span className="text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
                          {k}
                        </span>
                        <span className="font-semibold text-foreground">{v}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2.5 text-[12px] leading-relaxed text-muted-foreground">
                    {arteDelPortal.fondo.razon}
                  </p>
                  {arteDelPortal.marca === SIN_VECTORIZAR && (
                    <p
                      data-testid="ficha-sin-vectorizar"
                      className="mt-3 rounded-xl border-2 border-warning/60 bg-background p-3 text-[12px] font-bold text-foreground"
                    >
                      Este arte viaja marcado <span className="font-mono">{SIN_VECTORIZAR}</span>:{" "}
                      {declaracionDelArte ??
                        "no hubo trazo y Diseño recibe el recorte plano. La ficha lo lleva impreso."}
                    </p>
                  )}
                </div>
              )}

              {/* ── EL FONDO, CUANDO SE DECIDIÓ POR EL CAMINO CORTO ──────
               * El mismo dato, en el mismo sitio y con las mismas palabras que
               * cuando lo decide el portal. Si sólo se imprimiera la decisión
               * del portal, el camino corto produciría una ficha muda sobre lo
               * único que este proyecto no deja que decida el sistema. */}
              {!arteDelPortal && fondo && (
                <div
                  className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)] sm:p-5"
                  data-testid="fondo-del-arte"
                  data-decision={fondo.decision}
                >
                  <Pregunta>El arte, como quedó</Pregunta>
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {(
                      [
                        [
                          "Fondo",
                          `${fondo.decision}${fondo.siguioPropuesta ? "" : " (contra la propuesta)"}`,
                        ],
                        ["Quién lo decidió", "una persona, al recibir el arte"],
                      ] as const
                    ).map(([k, v], i) => (
                      <li
                        key={k}
                        style={{ ["--i" as string]: String(i) }}
                        className="brota flex items-baseline gap-1.5 rounded-xl border border-border bg-background px-2.5 py-1.5 text-[12px]"
                      >
                        <span className="text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
                          {k}
                        </span>
                        <span className="font-semibold text-foreground">{v}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2.5 text-[12px] leading-relaxed text-muted-foreground">
                    {fondo.razon}
                  </p>
                </div>
              )}

              {/* ── EL ARCHIVO, Y LO QUE SE LE MANDARÍA AL SISTEMA ────────
               * Este acto cerraba diciendo medida, bastidor, tamaño, clave,
               * precio e hilos — y ni una palabra del ARCHIVO. Para el encargo
               * eso es media respuesta: «asegurándonos que es el formato que
               * el punto de venta necesita» se contesta aquí o no se contesta.
               *
               * `EnvioAlSistema` ya reproducía los tres procedimientos del NT
               * leídos de su T-SQL, pero vivía SOLO en la ruta suelta
               * `/logotipo`: un pedido de tablet nunca corría las reglas de
               * rechazo del ERP contra la medida que sí se cobra. */}
              {preparacion && paraElSistema && (
                <>
                  <div className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)] sm:p-5">
                    <Pregunta>El archivo que sale</Pregunta>
                    <div className="mt-3 flex flex-wrap items-start gap-4">
                      <img
                        src={src}
                        alt="El arte ya preparado para el sistema"
                        data-testid="arte-final"
                        className="w-36 rounded-2xl border border-border bg-[repeating-conic-gradient(#0000_0_25%,#8881_0_50%)_50%/14px_14px] p-1.5"
                      />
                      <ul className="flex min-w-56 flex-1 flex-wrap gap-1.5">
                        {(
                          [
                            ["Formato", `PNG ${preparacion.anchoPx} × ${preparacion.altoPx} px`],
                            ["Fondo", "transparente, canal alfa, margen cero"],
                            [
                              "Contorno",
                              `${preparacion.puntos} ${preparacion.puntos === 1 ? "punto" : "puntos"} · ${preparacion.resultado.segmentos.length} segmentos`,
                            ],
                            /* AQUÍ NO VA EL BASTIDOR. Esta tarjeta habla del
                             * ARCHIVO —formato, fondo, contorno—, y el aro no
                             * es una propiedad del archivo: es del bordado, lo
                             * deciden la posición y el tamaño, y ya lo dice la
                             * franja de arriba. */
                          ] as const
                        ).map(([k, v], i) => (
                          <li
                            key={k}
                            style={{ ["--i" as string]: String(i) }}
                            className="brota flex items-baseline gap-1.5 rounded-xl border border-border bg-background px-2.5 py-1.5 text-[12px]"
                          >
                            <span className="text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
                              {k}
                            </span>
                            <span className="font-semibold text-foreground">{v}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <p className="mt-2.5 text-[12px] leading-relaxed text-muted-foreground">
                      Este es el arte con canal alfa, que es como está el logotipo ya digitalizado
                      que el ERP tiene en producción. Falta confirmar con UNITAM si mostrador además
                      debe subir el JPG aplanado a 350 px — ver la auditoría del bordado.
                    </p>
                  </div>

                  <EnvioAlSistema
                    r={paraElSistema}
                    svg={vectorAprobado ? (arteDelPortal?.svg ?? null) : null}
                    fidelidad={arteDelPortal?.fidelidad ?? null}
                    sucursal={sucursal}
                    agente={agente}
                    cliente={cliente}
                    conDatosDelAlta={!enLinea}
                  />
                </>
              )}
            </section>
          )}
        </div>
      </div>

      {/* ── El final de cada acto ───────────────────────────────────────
       * El rail de arriba dice DÓNDE estás; esto dice qué sigue. Sin un cierre
       * al pie, terminar un acto era subir la pantalla y acordarse de tocar la
       * pestaña de al lado — y en el primero, que trae el lugar de todos los
       * días ya puesto, casi nadie lo tocaba y el avance automático nunca se
       * disparaba. */}
      {!enElPortal && (
        <PieDelActo
          acto={acto}
          onActo={setActo}
          onFinalizar={onFinalizar}
          huerfanas={huerfanas.length}
        />
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
 * EL RAIL DE LOS TRES ACTOS
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Eran tres botones que se repintaban cada uno por su cuenta. Ahora una sola
 * pastilla navy se mide en JS y se DESLIZA de un acto al otro, igual que la
 * barra de categorías de `Paso2Prendas`: el movimiento cuenta la historia
 * —vas del 1 al 2— que tres cambios de color simultáneos no cuentan.
 *
 * HECHO ES HECHO, NO «ESTÁ ANTES». La palomita sale por haberse hecho, no por
 * quedar a la izquierda del actual. Pasar al resumen pintaba «De qué color»
 * como resuelto sin un solo hilo asignado, en una cadena que termina en una
 * firma legal.
 */
function Rail({
  acto,
  onActo,
  resuelto,
  bloqueado = false,
}: {
  acto: Acto;
  onActo: (a: Acto) => void;
  resuelto: Record<Acto, boolean>;
  /** El arte todavía no pasó por el portal: los tres actos se ven, para saber
   *  qué viene, pero ninguno se puede tocar. */
  bloqueado?: boolean;
}) {
  const caja = useRef<HTMLOListElement | null>(null);
  const [pastilla, setPastilla] = useState<{ x: number; w: number } | null>(null);

  useLayoutEffect(() => {
    const medir = () => {
      const cont = caja.current;
      if (!cont) return;
      const activo = cont.querySelector<HTMLElement>('[aria-current="step"]');
      if (!activo) return;
      const c = cont.getBoundingClientRect();
      const a = activo.getBoundingClientRect();
      setPastilla({ x: a.left - c.left, w: a.width });
    };
    medir();
    window.addEventListener("resize", medir);
    /* Y SE VUELVE A MEDIR CUANDO LLEGAN LAS FUENTES. El título de cada acto va
     * en Playfair, que se descarga de Google Fonts con `display=swap`: la
     * primera medición cae sobre Georgia, y al entrar Playfair los botones
     * cambian de ancho y la pastilla se queda corrida del que iluminaba. Solo
     * se notaba en la primera carga y en una red lenta, que es exactamente
     * donde se usa esto. */
    let vivo = true;
    void document.fonts?.ready.then(() => {
      if (vivo) medir();
    });
    return () => {
      vivo = false;
      window.removeEventListener("resize", medir);
    };
  }, [acto]);

  return (
    <nav aria-label="Actos del ajuste del bordado" data-bloqueado={bloqueado ? "true" : "false"}>
      <ol
        ref={caja}
        className={`relative flex items-stretch gap-1.5 ${bloqueado ? "opacity-55" : ""}`}
      >
        {/* LA PASTILLA QUE SE DESLIZA. Va detrás de los botones y es la única
         * superficie oscura del rail: la regla de la sola oscuridad del
         * sistema de diseño —navy quiere decir «este es el paso en el que
         * vas»—. */}
        {pastilla && (
          <span
            aria-hidden
            className="deslizador absolute inset-y-0 rounded-2xl bg-navy shadow-[var(--shadow-soft)]"
            style={{ transform: `translateX(${pastilla.x}px)`, width: pastilla.w }}
          />
        )}
        {ACTOS.map((p) => {
          const activo = p.id === acto;
          const hecho = !activo && resuelto[p.id];
          return (
            <li key={p.id} className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => onActo(p.id)}
                disabled={bloqueado}
                title={bloqueado ? "Primero se revisa el arte con el cliente" : undefined}
                data-testid={`pestana-${p.id}`}
                aria-current={activo ? "step" : undefined}
                className={`press relative z-10 flex min-h-14 w-full items-center gap-2.5 rounded-2xl border-2 px-3 py-2 text-left transition-colors duration-200 sm:px-3.5 ${
                  activo
                    ? "border-transparent text-white"
                    : hecho
                      ? "border-success/45 bg-success/8 text-foreground"
                      : "border-dashed border-border bg-card text-muted-foreground"
                }`}
              >
                <span
                  aria-hidden
                  className={`grid size-8 shrink-0 place-items-center rounded-full text-[13px] font-bold transition-colors duration-200 ${
                    activo
                      ? "bg-white/18 text-white"
                      : hecho
                        ? "bg-success text-white"
                        : "border border-border bg-background text-muted-foreground"
                  }`}
                >
                  {hecho ? <Check className="palomea size-4" strokeWidth={3.5} /> : p.n}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    /* EN DOS RENGLONES, NO CORTADO. Con `truncate`, a 1024 px
                     * y dentro de la hoja del pedido las pestañas decían
                     * «Tam…» y «De q…»: se partía la palabra que dice qué
                     * es cada acto. Se deja partir por palabras. */
                    className={`block font-marca text-[14px] leading-[1.15] font-semibold text-balance break-words ${
                      activo ? "" : "hidden sm:block"
                    }`}
                  >
                    {p.titulo}
                  </span>
                  {!activo && <span className="sr-only sm:hidden">{p.titulo}</span>}
                </span>
                <p.Icono
                  className={`hidden size-4 shrink-0 lg:block ${activo ? "opacity-60" : "opacity-40"}`}
                  aria-hidden
                />
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
 * LA RESPUESTA DE MOSTRADOR
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Cuatro datos que contestan las cuatro preguntas del mostrador: de qué tamaño
 * queda, en qué bastidor se monta, qué tamaño de catálogo es y cuánto cuesta.
 *
 * LO QUE CAMBIA. Los números se movían en silencio. La rueda cambia la medida,
 * la medida cambia el tamaño cobrable y el tamaño cambia el precio: tres cosas
 * a la vez en una franja de cuatro celdas, sin ninguna señal de cuál se movió.
 * Ahora cada cifra sube cuando cambia —`useLlaveDeCambio` rearma la animación
 * al cambiar el valor— así que el cliente que está mirando ve moverse
 * exactamente el dato que se movió.
 */
function Respuesta({
  ajuste,
  lista,
  aro,
}: {
  ajuste: AjusteDeLogotipo;
  lista: Lista;
  /** Ya calculado arriba: la franja y el renglón del sistema dicen el mismo
   *  número porque salen de la misma cuenta, no de dos. */
  aro: number | null;
}) {
  /* El bastidor sale de la MISMA cuenta que el dibujo de al lado. Tenerlo en
   * dos lados con dos cuentas distintas producía lo peor que puede hacer una
   * pantalla: contradecirse a sí misma —«sin aro» arriba y «bastidor de 11 cm»
   * a la derecha—. */
  const diagonal = Math.hypot(ajuste.final.anchoCm, ajuste.final.altoCm);
  const { motivo } = aroParaLaPosicion(topeDeLaPosicionElegida(ajuste.posicion.clave), diagonal);

  /* LA FRANJA NO PUEDE DECIR «CABE SIN CAMBIOS» MIENTRAS EL BASTIDOR DE AL
   * LADO AVISA QUE NO CABE, y hasta aquí lo decía. Son dos reglas distintas,
   * las dos legítimas:
   *
   *   · `ajuste.cabiaSinAjustar` sale de `encajar` en `ajuste-logo.ts`, que usa
   *     el LADO MAYOR contra el diámetro — la regla literal del ERP
   *     (`ManualMedidasEditor.cs`, `ValidaExcedeMedidas`). Para 13.0 × 10.2 cm
   *     en un aro de 13, el lado mayor es 13: pasa.
   *   · `aroParaLaPosicion` elige el bastidor por la DIAGONAL, que es la
   *     condición geométrica de caber DENTRO del círculo. Esa diagonal mide
   *     16.5 cm: no pasa, y devuelve su motivo.
   *
   * Cuál es la buena es una pregunta para UNITAM y está declarada como hueco
   * en `ajuste-logo.ts`. Lo que no se puede hacer mientras tanto es afirmar en
   * grande que cabe y desmentirlo en chico cuatro centímetros a la derecha. */
  const pieDeLaMedida = motivo
    ? "no cabe entero en el bastidor"
    : ajuste.cabiaSinAjustar
      ? "cabe sin cambios"
      : "se redujo para caber";

  const medida = medidaCm(ajuste.final.anchoCm, ajuste.final.altoCm);
  const bastidor = aro != null ? `${aro} cm` : "sin bastidor posible";
  const tamano = ajuste.tamano.nombre ?? "sin tamaño de catálogo";
  const precio =
    ajuste.tamano.precio != null ? formatoMXN(ajuste.tamano.precio) : "sin precio en la lista";

  return (
    <div
      className="mt-2 overflow-hidden rounded-2xl bg-navy shadow-[var(--shadow-glow)]"
      data-testid="respuesta"
    >
      <div className="grid grid-cols-2 gap-px bg-white/12 sm:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <Dato destacado etiqueta="Queda de" valor={medida} pie={pieDeLaMedida} />
        <Dato
          etiqueta="Bastidor"
          valor={bastidor}
          pie={
            ajuste.aroCm != null
              ? "la posición se mide con aro"
              : "la posición se mide en centímetros"
          }
        />
        <Dato etiqueta="Tamaño" valor={tamano} pie={ajuste.tamano.clave ?? "sin clave"} />
        {/* EL PIE DICE LA LISTA, y ya no dice «lo decide la posición» —que era
         * inexacto: el precio es lista × SKU × talla, regla dura del
         * proyecto—. Un monto sin su lista, en la pantalla que el cliente
         * aprueba, era el único dato de aquí que se presentaba como cierto sin
         * serlo. */}
        {/* La lista de precios va SIN IVA: se dice, porque en otras tarjetas
         * los montos salen con IVA y parecían precios distintos. */}
        <Dato
          etiqueta="Cuesta"
          valor={precio}
          pie={ajuste.tamano.precio != null ? `+ IVA · lista ${lista}` : `lista ${lista}`}
        />
      </div>
    </div>
  );
}

/** Un dato de la franja. Los secundarios se tiñen DEL PROPIO NAVY —blanco a
 *  media opacidad sobre él—, no de un gris de paleta: un gris neutro sobre una
 *  superficie azulada se ve sucio y además no seguiría al fondo si el navy
 *  cambiara. */
function Dato({
  etiqueta,
  valor,
  pie,
  destacado = false,
}: {
  etiqueta: string;
  valor: string;
  pie: string;
  destacado?: boolean;
}) {
  /* La llave rearma la animación cada vez que el valor cambia. Sin ella el
   * keyframe corre una sola vez, al montar, y los cambios siguientes —que son
   * los que importan— pasarían en silencio. */
  const llave = useLlaveDeCambio(valor);
  return (
    <div className={`bg-navy px-3.5 ${destacado ? "py-3" : "py-2.5"}`}>
      <p className="text-[10px] font-bold tracking-[0.14em] text-white/70 uppercase">{etiqueta}</p>
      <p
        key={llave}
        className={`cifra-sube mt-0.5 font-display leading-tight font-semibold text-white ${
          destacado ? "text-[26px] tracking-[-0.01em]" : "text-[17px]"
        }`}
      >
        {valor}
      </p>
      <p className="mt-0.5 text-[10px] leading-snug text-white/60">{pie}</p>
    </div>
  );
}

/** El nombre de una pregunta. En Playfair porque es el mapa de la pantalla y
 *  tiene que distinguirse a simple vista del texto de control de al lado, que
 *  se queda en Geist. Lo que separa una pregunta de la siguiente es AIRE,
 *  nunca un marco ni una línea nueva: ya hay bastantes cajas aquí. */
function Pregunta({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <p
      className={`font-marca text-[19px] leading-tight font-semibold text-foreground ${className}`}
    >
      {children}
    </p>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
 * EL ESCENARIO · el bastidor y la cadena de evidencia
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Todo lo que se COMPRUEBA, junto y de un lado: el logotipo dentro del aro, el
 * antes y el después, qué se le hizo al arte, qué se le hizo a la medida y qué
 * no se puede prometer. Estaba repartido entre las dos tarjetas del paso 1,
 * mezclado con los controles que lo cambian.
 *
 * Se queda pegado arriba en pantalla grande: es contra esto que se decide, y
 * bajaba de la vista justo mientras se tocaba la medida.
 */
function Escenario({
  enLinea,
  ajuste,
  motivoDelFallo,
  src,
  srcOriginal,
  previa,
  onEscalar,
  preparacion,
  cambios,
  pendientes,
}: {
  enLinea: boolean;
  ajuste: AjusteDeLogotipo | null;
  /** Por qué no se pudo medir, cuando no se pudo. Viene escrito desde
   *  `ajuste-logo.ts` con la talla y las que sí tienen medida. */
  motivoDelFallo: string | null;
  src: string;
  srcOriginal: string | null;
  previa: { png: string; anchoCm: number | null; altoCm: number | null } | null;
  onEscalar: (factor: number) => void;
  preparacion: Props["preparacion"];
  cambios: AjusteDeLogotipo["cambios"];
  pendientes: AjusteDeLogotipo["pendientes"];
}) {
  return (
    <div className={enLinea ? "" : "lg:sticky lg:top-[172px]"}>
      <div className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-soft)] sm:p-5">
        <div className="flex items-baseline justify-between gap-3">
          <Pregunta>Cómo entra en el bastidor</Pregunta>
          <span className="shrink-0 text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
            a escala
          </span>
        </div>

        {/* NO SE PUDO MEDIR, Y SE DICE POR QUÉ. El motivo viene escrito desde
         * `ajuste-logo.ts` con la talla y las tallas que sí tienen medida. */}
        {motivoDelFallo && (
          <p
            role="alert"
            data-testid="no-se-pudo-medir"
            className="mt-3 flex items-start gap-2 rounded-xl border border-dashed border-[color:var(--tela-aviso)] bg-warning/10 px-3 py-2.5 text-[12px] leading-relaxed font-medium text-warning-foreground"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{motivoDelFallo}</span>
          </p>
        )}

        <div className="mt-3">
          {ajuste ? (
            /* EL BASTIDOR, CLARO: aro a escala, área máxima de ESTA posición en
             * ESTA talla, el logotipo con sus cotas en cm y de dónde sale cada
             * medida (`BastidorClaro`). Mientras hay un ajuste recién generado,
             * el aro enseña ESE; el «antes» es el arte que hoy tiene el pedido. */
            <BastidorClaro
              posicion={ajuste.posicion.clave}
              anchoCm={ajuste.final.anchoCm}
              altoCm={ajuste.final.altoCm}
              src={src}
              srcOriginal={srcOriginal}
              /* `src` ya es la imagen elegida: no se le pinta puntada encima. */
              pintarPuntada={false}
              onEscalar={onEscalar}
              encaje={preparacion?.resultado.encaje ?? null}
              maximo={ajuste.maximo}
              origen={{
                prenda: ajuste.posicion.tipoPrenda || null,
                talla: ajuste.talla,
                posicion: ajuste.posicion.descripcion,
                tamano: ajuste.tamano.nombre,
                medidaSinVerificar: posicionesDeLaPrenda(ajuste.modelo ?? "", { soloBordado: true })
                  .medidaSinVerificar,
              }}
            />
          ) : (
            <p className="rounded-xl border border-dashed border-border bg-background px-3.5 py-6 text-center text-[13px] text-muted-foreground">
              Dale medida al logotipo para poder dibujarlo dentro del aro.
            </p>
          )}
        </div>

        {/* Lo que se ve es el ajuste recién hecho, y todavía no es el del
         * pedido. Decirlo cuesta un renglón; no decirlo cuesta un bordado con
         * el arte que se creyó aplicado. */}
        {previa && (
          <p
            className="mt-3 rounded-xl border border-dashed border-[color:var(--tela-azure)] bg-azure-soft px-3 py-2.5 text-[12px] leading-relaxed font-medium text-foreground"
            data-testid="previa-sin-aplicar"
          >
            Así quedó el arte preparado. <b>Todavía no se aplica</b>: con USAR LOGOTIPO se queda
            este
            {previa.anchoCm != null && previa.altoCm != null
              ? ` y su medida de ${medidaCm(previa.anchoCm, previa.altoCm)}`
              : ""}
            .
          </p>
        )}
      </div>

      {/* ── LA CADENA DE EVIDENCIA, AHORA EN IMÁGENES ──────────────────────
       * Aquí vivía «Qué se le hizo al arte»: seis renglones de texto —«imagen
       * recibida, 300 × 100 px», «se le quitó el fondo siguiéndolo desde las
       * orillas», «contorno trazado con 4 puntos»…— y un pie con los píxeles
       * del recorte.
       *
       * Era cierto y era ilegible. Nadie lee seis renglones de pie frente a un
       * cliente para convencerse de que un recorte salió bien, y el cliente,
       * que está del otro lado del mostrador, menos. Se convence VIÉNDOLO.
       *
       * Lo cuenta ahora `ProcesoEnImagenes`, arriba del todo, con las
       * miniaturas de cada paso que el compilador ya producía. No se perdió
       * nada: la bitácora sigue viva en `Resultado.bitacora` y la sigue
       * consumiendo la ficha del logotipo, que es papel y ahí sí se lee.
       *
       * LO QUE SÍ SE QUEDA es lo de abajo —qué hizo el sistema con la MEDIDA—
       * porque eso no es un paso del archivo: es el porqué del número que el
       * cliente firma, y ese no se puede enseñar con una miniatura. */}

      {cambios.length > 0 && (
        <section className="mt-3.5 rounded-2xl border border-border bg-background p-4">
          <p className="text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
            Qué hizo el sistema con la medida
          </p>
          <ul className="mt-2 grid gap-2" data-testid="que-hizo">
            {cambios.map((c, i) => (
              <li
                key={c.id}
                style={{ ["--i" as string]: String(Math.min(i, 9)) }}
                className="brota text-[12px] leading-snug"
              >
                <span className="font-semibold text-foreground">{c.que}</span>{" "}
                <span className="text-muted-foreground">{c.porQue}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {pendientes.length > 0 && (
        <section className="mt-3.5">
          <p className="text-[11px] font-bold tracking-[0.14em] text-warning-foreground uppercase">
            Lo que no se puede prometer
          </p>
          <ul className="mt-2 grid gap-1.5" data-testid="pendientes-del-ajuste">
            {pendientes.map((p, i) => (
              <li
                key={p}
                style={{ ["--i" as string]: String(Math.min(i, 9)) }}
                className="brota flex gap-2.5 rounded-xl border border-dashed border-[color:var(--tela-aviso)] bg-warning/10 px-3 py-2.5 text-[12px] leading-relaxed font-medium text-warning-foreground"
              >
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <span>{p}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
 * ACTO 1 · DE QUÉ TAMAÑO, DÓNDE Y EN QUÉ TALLA
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Tres preguntas, una fila de controles cada una, y nada más. Todo lo que aquí
 * había de comprobación se fue al escenario de al lado; todo lo que había de
 * detalle —las veintiuna variantes de pecho izquierdo, la instrucción literal
 * del taller, la medida escrita al décimo— está cerrado hasta que se pide.
 *
 * El orden es el del trabajo: primero de qué tamaño —que es lo que el cliente
 * pregunta—, luego dónde, luego para qué talla se está midiendo.
 */
function TamanoYLugar({
  modelo,
  tecnica,
  talla,
  posicion,
  onPosicion,
  onTalla,
  onListo,
  ajuste,
  anchoCm,
  altoCm,
  onMedida,
  src,
  onArte,
  onPrevia,
}: {
  modelo: string;
  tecnica: string;
  talla: string;
  posicion: string;
  onPosicion: (c: string) => void;
  onTalla: (t: string) => void;
  onListo: () => void;
  ajuste: AjusteDeLogotipo | null;
  anchoCm: number | null;
  altoCm: number | null;
  onMedida: (a: number, b: number) => void;
  src: string;
  onArte: (d: string, opciones?: { nuevoOriginal?: boolean }) => void;
  onPrevia: (p: { png: string; anchoCm: number | null; altoCm: number | null } | null) => void;
}) {
  const [verVariantes, setVerVariantes] = useState(false);
  /* EL RETOQUE ARRANCA CERRADO, y ese es el cambio de fondo de este acto.
   * Estaba abierto por omisión y encabezando la pantalla porque nadie
   * encontraba la herramienta; el costo era poner la excepción delante del
   * caso normal, y el caso normal —el recorte automático— ya corrió antes de
   * que esta pantalla abriera. */
  const [retocar, setRetocar] = useState(false);
  /* LAS TRES PREGUNTAS ARRANCAN PLEGADAS. Tamaño, lugar y talla se contestaron
   * en pasos anteriores del pedido; el sistema ya resolvió el ajuste con esas
   * respuestas. Ponerlas otra vez delante es cobrar dos veces la misma
   * decisión. Siguen a un toque para el día que haya que enmendar. */
  const [corregir, setCorregir] = useState(false);

  const cerrarRetoque = () => {
    setRetocar(false);
    onPrevia(null);
  };

  /* POR MEDIDA (Diego, 2026-10-08; UscImagenPrendaPosicion.cs:312-321 →
   * ManualMedidasEditor.cs:2797-2869): con el logo ya medido, ni el lugar ni la
   * variante se ofrecen si el logo no cabe en esta talla; sin medida en la
   * talla, sí. La posición actual se queda y se avisa (`posicion-no-cabe`). */
  const logoDeAqui = logoMedido(anchoCm, altoCm);
  const todas = useMemo(
    () =>
      posicionesDelModelo(modelo).filter(
        (p) =>
          p.sublinea !== "05" &&
          p.sublinea !== "09" &&
          (clavePosicion(p) === posicion ||
            queCaben([{ clave: clavePosicion(p) }], logoDeAqui, [talla], (c, t) =>
              medidaDelCatalogo(c, t, modelo),
            ).length > 0),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [modelo, posicion, talla, logoDeAqui?.anchoCm, logoDeAqui?.altoCm],
  );
  const noCabeAqui = logoDeAqui
    ? cabeEnLaPosicion(logoDeAqui, [talla], (t) => medidaDelCatalogo(posicion, t, modelo))
    : null;
  const porLugar = useMemo(() => {
    const m = new Map<string, PosicionDelCatalogo[]>();
    for (const p of todas) {
      const g = encuadreDe(p.descripcion).nombre;
      if (!m.has(g)) m.set(g, []);
      m.get(g)!.push(p);
    }
    return m;
  }, [todas]);

  const actual = buscarPosicion(posicion, modelo);
  const lugarActual = actual ? encuadreDe(actual.descripcion).nombre : null;
  const hermanas = lugarActual ? (porLugar.get(lugarActual) ?? []) : [];
  const tallas = actual ? tallasDePosicion(actual) : [];

  const medidaDe = (p: PosicionDelCatalogo) => {
    const m = maximoDe(p, talla);
    if (m == null) return `sin medida en ${talla}`;
    if (m.modo === "diametro") return `aro ${m.aroCm} cm`;
    /* Un lado sin capturar se dice, no se escribe «null». */
    return m.anchoCm != null && m.altoCm != null
      ? medidaCm(m.anchoCm, m.altoCm)
      : `${m.anchoCm ?? "sin ancho"} × ${m.altoCm ?? "sin alto"} cm`;
  };

  /** Al cambiar de lugar se toma su primera posición: elegir el lugar es la
   *  decisión, la variante exacta es un detalle que casi nunca se toca. */
  const irALugar = (lugar: string) => {
    const primera = porLugar.get(lugar)?.[0];
    if (!primera) return;
    onPosicion(clavePosicion(primera));
    setVerVariantes(false);
    /* Elegir el lugar NO avanza solo: la colaboradora revisa la medida y la
     * prenda, y pasa a los colores con «Ahora los colores» cuando ella quiere. */
  };

  const proporcion =
    ajuste != null
      ? ajuste.final.anchoCm / ajuste.final.altoCm
      : anchoCm != null && altoCm != null && altoCm > 0
        ? anchoCm / altoCm
        : null;

  const fijarAncho = (cm: number) => {
    if (proporcion == null || !Number.isFinite(cm) || cm <= 0) return;
    const a = Math.max(MINIMO_CM, Math.round(cm * 10) / 10);
    onMedida(a, Math.max(MINIMO_CM, Math.round((a / proporcion) * 10) / 10));
  };

  return (
    <div className="grid gap-7">
      {/* ── CAJAS INTELIGENTES (Diego, 2026-10-13) ─────────────────────────
       * Ancho y alto libres y el tamaño del ERP en que entra, al momento.
       * Fuera del pliegue: la medida se ve y se cambia sin abrir nada. */}
      <section>
        <Pregunta>¿De qué medida?</Pregunta>
        <div className="mt-2">
          <MedidaExacta
            anchoCm={ajuste?.final.anchoCm ?? anchoCm}
            altoCm={ajuste?.final.altoCm ?? altoCm}
            onMedida={onMedida}
            tipo={tecnicaDelCompilador(tecnica)}
            maximo={ajuste?.maximo ?? null}
            pedido={anchoCm != null && altoCm != null ? { anchoCm, altoCm } : null}
          />
        </div>
      </section>
      {/* ── CORREGIR ALGO · las tres preguntas, plegadas ────────────────── */}
      <section>
        <button
          type="button"
          onClick={() => setCorregir((v) => !v)}
          data-testid="corregir-el-ajuste"
          aria-expanded={corregir}
          className={`tarjeta-invita press flex w-full items-center gap-3.5 rounded-2xl border-2 px-4 py-3.5 text-left ${
            corregir ? "border-azure bg-azure-soft" : "border-dashed border-border bg-card"
          }`}
        >
          <span
            aria-hidden
            className={`grid size-11 shrink-0 place-items-center rounded-xl ${
              corregir ? "bg-navy text-white" : "bg-secondary text-muted-foreground"
            }`}
          >
            <PencilRuler className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-marca text-[15px] font-semibold text-foreground">
              ¿Hay que corregir el tamaño o el lugar?
            </span>
            <span className="block text-[12px] leading-snug text-muted-foreground">
              El sistema ya lo resolvió con lo que se eligió antes. Aquí se cambia a mano.
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5 text-[12px] font-bold text-azure">
            {corregir ? "Cerrar" : "Abrir"}
            <ChevronRight
              className={`size-5 transition-transform duration-200 ${corregir ? "rotate-90" : ""}`}
              aria-hidden
            />
          </span>
        </button>

        <div className="disclose" data-abierto={corregir}>
          <div className="min-h-0 overflow-hidden">
            <div className="grid gap-7 pt-4">
              {/* ── 1 · DE QUÉ TAMAÑO ──────────────────────────────────────────── */}
              <section>
                <Pregunta>¿De qué tamaño lo quieres?</Pregunta>
                <p className="mt-1 text-[13px] leading-snug text-muted-foreground">
                  Es la pregunta del mostrador. Si te pasas del máximo de esta posición, el sistema
                  lo reduce y te lo dice ahí al lado.
                </p>

                {ajuste || (anchoCm != null && altoCm != null) ? (
                  <>
                    {/* EL DIAL. Un número enorme entre dos blancos de dedo de 56 px.
                     * La medida estaba en dos campos numéricos de 80 px con rótulos de
                     * 10 px, que es la forma de un formulario y no la de un control
                     * que se usa cien veces al día con el dedo. */}
                    <div className="mt-3 flex items-stretch gap-2.5">
                      <BotonDial
                        etiqueta="Achicar el logotipo"
                        onClick={() =>
                          fijarAncho(conLaRueda(ajuste?.final.anchoCm ?? anchoCm ?? 0, 1 / 1.08))
                        }
                      >
                        <Minus className="size-6" aria-hidden />
                      </BotonDial>

                      <div className="min-w-0 flex-1 rounded-2xl border-2 border-border bg-card px-3 py-2.5 text-center">
                        <p
                          key={`${ajuste?.final.anchoCm ?? anchoCm}x${ajuste?.final.altoCm ?? altoCm}`}
                          className="cifra-sube font-display text-[30px] leading-none font-bold text-foreground sm:text-[34px]"
                        >
                          {(ajuste?.final.anchoCm ?? anchoCm ?? 0).toFixed(1)}
                          <span className="mx-1.5 text-[20px] font-semibold text-muted-foreground">
                            ×
                          </span>
                          {(ajuste?.final.altoCm ?? altoCm ?? 0).toFixed(1)}
                          <span className="ml-1.5 text-[16px] font-semibold text-muted-foreground">
                            cm
                          </span>
                        </p>
                        <p className="mt-1 text-[11px] leading-tight text-muted-foreground">
                          la proporción del logotipo se conserva siempre
                        </p>
                      </div>

                      <BotonDial
                        etiqueta="Agrandar el logotipo"
                        onClick={() =>
                          fijarAncho(conLaRueda(ajuste?.final.anchoCm ?? anchoCm ?? 0, 1.08))
                        }
                      >
                        <Plus className="size-6" aria-hidden />
                      </BotonDial>
                    </div>

                    {/* Las medidas de siempre, de un toque. */}
                    <div className="mt-2.5 flex flex-wrap gap-1.5" data-testid="medidas-rapidas">
                      {[4, 6, 8, 10, 13].map((cm, i) => (
                        <button
                          key={cm}
                          type="button"
                          onClick={() => fijarAncho(cm)}
                          data-testid={`ancho-${cm}`}
                          style={{ ["--i" as string]: String(i) }}
                          className="brota press min-h-11 rounded-xl border border-border bg-card px-3 text-[13px] font-bold text-foreground tabular-nums"
                        >
                          {cm} cm
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          if (!ajuste) return;
                          const m = escalarAlMaximo(
                            ajuste.maximo,
                            ajuste.final.anchoCm / ajuste.final.altoCm,
                          );
                          if (m) onMedida(m.anchoCm, m.altoCm);
                        }}
                        data-testid="al-maximo"
                        style={{ ["--i" as string]: "5" }}
                        className="brota press inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-azure bg-azure-soft px-3 text-[13px] font-bold text-azure"
                      >
                        <Maximize2 className="size-3.5" aria-hidden />
                        Al máximo
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="mt-3 rounded-xl border border-dashed border-border bg-background px-3.5 py-4 text-[13px] text-muted-foreground">
                    Sube y prepara el logotipo para poder darle medida.
                  </p>
                )}
              </section>

              {/* ── 2 · DÓNDE VA ───────────────────────────────────────────────── */}
              <section>
                <Pregunta>¿Dónde va en la prenda?</Pregunta>
                <p className="mt-1 text-[13px] leading-snug text-muted-foreground">
                  El lugar decide el máximo y el bastidor, y con ellos el precio: el mismo arte
                  cuesta distinto en el pecho que en la espalda.
                </p>
                {todas.length === 0 && (
                  <p
                    className="mt-2.5 rounded-xl border border-dashed border-warning/60 bg-background px-3.5 py-3 text-[13px] text-foreground"
                    data-testid="lugares-sin-catalogo"
                  >
                    {SIN_POSICIONES_DEL_MODELO}
                  </p>
                )}
                <div className="mt-2.5 flex flex-wrap gap-2" data-testid="lugares">
                  {LUGARES.filter((l) => porLugar.has(l)).map((l, i) => {
                    const es = l === lugarActual;
                    return (
                      <button
                        key={l}
                        type="button"
                        onClick={() => irALugar(l)}
                        data-testid={`lugar-${l.replace(/\s+/g, "-")}`}
                        aria-pressed={es}
                        style={{ ["--i" as string]: String(i) }}
                        className={`brota touch press flex min-h-14 items-center gap-2 rounded-2xl border-2 px-3.5 text-left text-[13px] font-bold transition-colors duration-200 ${
                          es
                            ? "border-azure bg-azure-soft text-foreground"
                            : "border-border bg-card text-muted-foreground"
                        }`}
                      >
                        {es && (
                          <Check
                            className="palomea size-4 shrink-0 text-azure"
                            strokeWidth={3}
                            aria-hidden
                          />
                        )}
                        {l}
                      </button>
                    );
                  })}
                </div>

                {actual && (
                  <>
                    {/* La instrucción literal que recibe producción, y las veintiuna
                     * formas de bordar en el mismo lugar. Las dos cerradas: son el
                     * detalle de una decisión que ya se tomó arriba. */}
                    <button
                      type="button"
                      onClick={() => setVerVariantes((v) => !v)}
                      aria-expanded={verVariantes}
                      data-testid="ver-variantes"
                      className="press mt-2.5 inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-azure"
                    >
                      <ChevronRight
                        className={`size-4 transition-transform duration-200 ${verVariantes ? "rotate-90" : ""}`}
                        aria-hidden
                      />
                      {verVariantes
                        ? "Ocultar el detalle del taller"
                        : hermanas.length > 1
                          ? `Ver la instrucción del taller y las ${hermanas.length} formas de bordar aquí`
                          : "Ver la instrucción del taller"}
                    </button>

                    <div className="disclose" data-abierto={verVariantes}>
                      <div className="pt-1.5">
                        <p
                          className="rounded-xl border border-border bg-background px-3.5 py-3 text-[13px] leading-snug text-foreground"
                          data-testid="instruccion-posicion"
                        >
                          {actual.especificacion || actual.descripcion}
                        </p>
                        <p className="mt-1.5 font-mono text-[11px] text-muted-foreground">
                          {posicion} · máximo {medidaDe(actual)}
                        </p>
                        {noCabeAqui && !noCabeAqui.cabe && (
                          <p
                            role="status"
                            data-testid="posicion-no-cabe"
                            className="mt-1.5 text-[12px] font-semibold leading-snug text-warning-foreground"
                          >
                            {avisoNoCabe(lugarActual ?? "esta posición", noCabeAqui)}
                          </p>
                        )}

                        {hermanas.length > 1 && (
                          <ul className="mt-2 grid gap-1" data-testid="variantes">
                            {hermanas.map((p) => {
                              const c = clavePosicion(p);
                              const es = c === posicion;
                              return (
                                <li key={c}>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onPosicion(c);
                                    }}
                                    data-testid={`variante-${c}`}
                                    aria-pressed={es}
                                    className={`press w-full rounded-xl px-2.5 py-2 text-left transition-colors duration-200 ${
                                      es ? "bg-azure-soft ring-1 ring-azure" : "hover:bg-secondary"
                                    }`}
                                  >
                                    <span className="block text-[12px] leading-snug text-foreground">
                                      {p.descripcion}
                                    </span>
                                    <span className="block font-mono text-[10px] text-muted-foreground">
                                      {c} · {medidaDe(p)}
                                    </span>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </section>

              {/* ── 3 · EN QUÉ TALLA SE MIDE ───────────────────────────────────── */}
              {actual && (
                <section>
                  <Pregunta>¿Con qué talla se mide?</Pregunta>
                  <p className="mt-1 text-[13px] leading-snug text-muted-foreground">
                    El máximo está tabulado talla por talla. Cambiarla puede cambiar la medida del
                    logotipo.
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5" data-testid="tallas">
                    {tallas.map((t, i) => {
                      const es = t === talla;
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => onTalla(t)}
                          data-testid={`talla-${t}`}
                          aria-pressed={es}
                          style={{ ["--i" as string]: String(Math.min(i, 9)) }}
                          className={`brota press min-h-11 min-w-12 rounded-xl border-2 px-2.5 font-mono text-[13px] font-bold transition-colors duration-200 ${
                            es
                              ? "border-azure bg-azure-soft text-foreground"
                              : "border-border bg-card text-muted-foreground"
                          }`}
                        >
                          {t}
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── EL RETOQUE DEL ARTE · la excepción, con nombre propio ───────────
       * Al pie y cerrado. El recorte, el fondo y el contorno YA CORRIERON
       * solos al recibir la imagen; esto es para cuando eso no salió bien.
       *
       * LA CABECERA ES LA TARJETA; EL PANEL NO VA DENTRO DE OTRA CAJA.
       * `AjustarLogotipo` ya dibuja sus propias secciones con su borde y su
       * papel: meterlas en una tarjeta más sería una caja dentro de otra caja,
       * que es exactamente el ruido que esta pantalla vino a quitar. */}
      <section>
        <button
          type="button"
          onClick={() => (retocar ? cerrarRetoque() : setRetocar(true))}
          data-testid="retocar-arte"
          aria-expanded={retocar}
          className={`tarjeta-invita press flex w-full items-center gap-3.5 rounded-2xl border-2 px-4 py-3.5 text-left ${
            retocar ? "border-azure bg-azure-soft" : "border-dashed border-border bg-card"
          }`}
        >
          <span
            aria-hidden
            className={`grid size-11 shrink-0 place-items-center rounded-xl ${
              retocar ? "bg-navy text-white" : "bg-secondary text-muted-foreground"
            }`}
          >
            <Wand2 className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-marca text-[17px] leading-tight font-semibold text-foreground">
              ¿Salió mal el recorte?
            </span>
            <span className="mt-0.5 block text-[12px] leading-snug text-muted-foreground">
              El fondo y el contorno ya se hicieron solos al recibir la imagen. Aquí se rehacen a
              mano si hace falta.
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-2 text-azure">
            <span className="hidden text-[12px] font-bold sm:inline">
              {retocar ? "Cerrar" : "Abrir"}
            </span>
            <ChevronRight
              className={`size-5 transition-transform duration-200 ${retocar ? "rotate-90" : ""}`}
              aria-hidden
            />
          </span>
        </button>

        {retocar && (
          <div data-testid="compilador-en-linea">
            <AjustarLogotipo
              src={src}
              /* LA POSICIÓN Y LA TÉCNICA LAS DECIDE ESTA PANTALLA, no el panel.
               * Hasta aquí el compilador guardaba las suyas y nadie se lo
               * decía, así que el acto 1 tenía dos respuestas vivas a «¿dónde
               * va?» y USAR LOGOTIPO guardaba como medida definitiva una
               * calculada contra la del panel. */
              posicionFijada={posicion}
              modelo={modelo}
              tecnicaFijada={tecnicaDelCompilador(tecnica)}
              onResultado={(r) =>
                onPrevia(
                  r.lista
                    ? { png: r.lista.png, anchoCm: r.anchoCm, altoCm: r.altoCm }
                    : /* Sin PNG no hay nada que enseñar, y dejar puesta la
                       * previa anterior sería enseñar el ajuste de antes como
                       * si fuera el de ahora. */
                      null,
                )
              }
              onUsar={(r) => {
                /* UN RETOQUE ES OTRO ARTE: lo que se dibuja pasa a ser él. */
                if (r.lista) onArte(r.lista.png, { nuevoOriginal: true });
                if (r.anchoCm != null && r.altoCm != null) onMedida(r.anchoCm, r.altoCm);
                cerrarRetoque();
              }}
            />
          </div>
        )}
      </section>
    </div>
  );
}

/** Un blanco de dedo del dial. 56 px, que es el mínimo de la utilidad `touch`
 *  del proyecto, y no los 28 px que medían los botones de la rueda. */
function BotonDial({
  etiqueta,
  onClick,
  children,
}: {
  etiqueta: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={etiqueta}
      className="press grid size-14 shrink-0 place-items-center rounded-2xl border-2 border-border bg-card text-foreground active:border-azure"
    >
      {children}
    </button>
  );
}

/* ── La medida, escrita a mano ──────────────────────────────────────────────
 *
 * POR QUÉ SIGUE EXISTIENDO. El sistema deriva el tamaño de la posición y del
 * encuadre, y hace falta poder decirle «este va de 6 × 4»: la colaboradora
 * sabe cosas que la tabla no —que el cliente lo quiere chico, que junto a otro
 * logotipo tiene que igualar—.
 *
 * POR QUÉ YA NO ES LO PRIMERO. Es la excepción, no la regla: el dial y las
 * medidas de siempre cubren casi todos los pedidos, y dos campos numéricos con
 * un candado de proporción eran la primera cosa que se veía del acto.
 */
function MedidaExacta({
  anchoCm,
  altoCm,
  onMedida,
  tipo,
  maximo = null,
  pedido = null,
}: {
  anchoCm: number | null;
  altoCm: number | null;
  onMedida: (a: number, b: number) => void;
  /** El tipo de logotipo: decide los rangos de tamaño (`clasificarMedida`). */
  tipo: TipoLogotipo;
  /** El máximo de la posición en la talla: topa la medida (ajuste-logo.ts). */
  maximo?: Maximo | null;
  /** Lo que se escribió, antes de topar en el máximo. */
  pedido?: { anchoCm: number; altoCm: number } | null;
}) {
  const [ligado, setLigado] = useState(true);
  const clasif = clasificarMedida(anchoCm, altoCm, tipo);
  /* LO ESCRITO TOPA EN EL MÁXIMO DE LA POSICIÓN: se dice, no pasa en silencio. */
  const topado =
    pedido != null &&
    anchoCm != null &&
    altoCm != null &&
    (pedido.anchoCm - anchoCm > 0.05 || pedido.altoCm - altoCm > 0.05);
  const textoMaximo = maximo
    ? maximo.modo === "diametro" && maximo.aroCm != null
      ? `aro de ${maximo.aroCm} cm`
      : maximo.anchoCm != null && maximo.altoCm != null
        ? `${maximo.anchoCm} × ${maximo.altoCm} cm`
        : maximo.anchoCm != null
          ? `${maximo.anchoCm} cm de ancho`
          : null
    : null;

  if (anchoCm == null || altoCm == null) {
    return (
      <p className="text-[13px] text-muted-foreground">
        Sube y ajusta el logotipo para poder darle medida.
      </p>
    );
  }

  const proporcion = anchoCm / altoCm;
  const cambiar = (lado: "ancho" | "alto", valor: number) => {
    if (!Number.isFinite(valor) || valor <= 0) return;
    const v = Math.round(valor * 10) / 10;
    if (!ligado) {
      onMedida(lado === "ancho" ? v : anchoCm, lado === "alto" ? v : altoCm);
      return;
    }
    if (lado === "ancho") onMedida(v, Math.round((v / proporcion) * 10) / 10);
    else onMedida(Math.round(v * proporcion * 10) / 10, v);
  };

  return (
    <div
      className="rounded-2xl border border-border bg-background px-3.5 py-3"
      data-testid="cajas-de-medida"
    >
      <div className="flex flex-wrap items-end gap-2.5">
        <Campo etiqueta="Ancho" valor={anchoCm} onCambio={(v) => cambiar("ancho", v)} />
        <span className="pb-3 text-sm text-muted-foreground">×</span>
        <Campo etiqueta="Alto" valor={altoCm} onCambio={(v) => cambiar("alto", v)} />
        <span className="pb-3 text-[13px] text-muted-foreground">cm</span>
        {/* EL TAMAÑO EN QUE ENTRA, al momento: la misma cuenta del ERP que el
         * alta y el precio (`derivarTamano` vía `clasificarMedida`). */}
        <div
          className={`ml-1 flex min-h-11 flex-col justify-center rounded-xl border-2 px-3 py-1 ${
            clasif.idTamano
              ? "border-azure bg-azure-soft"
              : clasif.seElige
                ? "border-border bg-card"
                : "border-warning bg-card"
          }`}
          data-testid="tamano-de-la-medida"
          data-tamano={clasif.nombre ?? ""}
          aria-live="polite"
        >
          <span className="text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
            Tamaño
          </span>
          <span className="text-[15px] leading-tight font-bold text-foreground">
            {clasif.nombre ?? (clasif.seElige ? "Se elige" : "Fuera de rango")}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setLigado((v) => !v)}
          data-testid="ligar-proporcion"
          aria-pressed={ligado}
          className={`press ml-auto min-h-11 rounded-xl border-2 px-3 text-[12px] font-bold transition-colors duration-200 ${
            ligado
              ? "border-azure bg-azure-soft text-foreground"
              : "border-border bg-card text-muted-foreground"
          }`}
        >
          {ligado ? "Proporción ligada" : "Proporción libre"}
        </button>
      </div>
      {clasif.rangos.length > 0 && (
        <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Rangos de tamaño de este tipo">
          {clasif.rangos.map((x) => (
            <li
              key={x.idTamano}
              data-activo={x.idTamano === clasif.idTamano ? "si" : undefined}
              className={`rounded-full border px-2.5 py-1 text-[11px] ${
                x.idTamano === clasif.idTamano
                  ? "border-azure bg-azure text-white"
                  : "border-border bg-card text-muted-foreground"
              }`}
            >
              <span className="font-bold">{x.nombre}</span> · {x.texto}
            </li>
          ))}
        </ul>
      )}
      {textoMaximo && (
        <p className="mt-2 text-[12px] text-muted-foreground" data-testid="maximo-de-la-posicion">
          Máximo en este lugar (talla {maximo!.talla}): <b>{textoMaximo}</b>.
        </p>
      )}
      {topado && (
        <p
          className="mt-1 text-[12px] font-semibold text-warning-foreground"
          data-testid="medida-topada"
        >
          Escribiste {pedido!.anchoCm} × {pedido!.altoCm} cm, pero en este lugar no cabe: se queda
          en {anchoCm} × {altoCm} cm. Para un tamaño más grande, cambia el lugar.
        </p>
      )}
      <p className="mt-2 text-[12px] text-muted-foreground">
        {clasif.aviso && !clasif.idTamano ? (
          <span className="font-semibold text-warning-foreground" data-testid="aviso-de-medida">
            {clasif.aviso}
          </span>
        ) : (
          <>Se clasifica por el lado mayor ({clasif.ladoMayorCm} cm), como en el NT.</>
        )}
      </p>
    </div>
  );
}

function Campo({
  etiqueta,
  valor,
  onCambio,
}: {
  etiqueta: string;
  valor: number;
  onCambio: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="block text-[10px] font-bold tracking-[0.12em] text-muted-foreground uppercase">
        {etiqueta}
      </span>
      <input
        type="number"
        inputMode="decimal"
        min={MINIMO_CM}
        step={0.1}
        value={valor}
        onChange={(e) => onCambio(Number(e.target.value))}
        aria-label={`${etiqueta} en centímetros`}
        data-testid={`medida-${etiqueta.toLowerCase()}`}
        /* 44 px DE ALTO, como todo lo que se toca aquí. El piso global de
         * `styles.css` cubre `button` y `select` — no `input`. Y el borde va a
         * 2 px porque el de 1 px daba 1.34:1 contra el papel, muy lejos del
         * 3:1 que WCAG pide para la frontera de un control. */
        className="mt-1 h-11 w-20 rounded-xl border-2 border-input bg-card px-2 text-center font-mono text-sm outline-none focus:border-azure focus:ring-4 focus:ring-ring/20"
      />
    </label>
  );
}

/* ── El pie de cada acto ────────────────────────────────────────────────── */
function PieDelActo({
  acto,
  onActo,
  onFinalizar,
  huerfanas,
}: {
  acto: Acto;
  onActo: (a: Acto) => void;
  onFinalizar: () => void;
  huerfanas: number;
}) {
  if (acto === "donde") {
    return (
      <div className="mt-6 border-t border-border pt-4">
        <button
          type="button"
          onClick={() => onActo("hilos")}
          data-testid="continuar-donde"
          className="touch press cta-primario inline-flex w-full items-center justify-center gap-2.5 rounded-xl py-3.5 text-[15px] font-bold text-primary-foreground sm:w-auto sm:px-8"
        >
          Ahora los colores
          <ArrowRight className="flecha size-5" aria-hidden />
        </button>
      </div>
    );
  }

  if (acto === "hilos") {
    return (
      <div className="mt-6 border-t border-border pt-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onActo("resumen")}
            data-testid="continuar-hilos"
            className="touch press cta-primario inline-flex items-center justify-center gap-2.5 rounded-xl px-8 py-3.5 text-[15px] font-bold text-primary-foreground"
          >
            Ver lo que quedó
            <ArrowRight className="flecha size-5" aria-hidden />
          </button>
          {huerfanas > 0 && (
            <p className="flex items-center gap-2 text-[13px] font-semibold text-destructive">
              <TriangleAlert className="size-4 shrink-0" aria-hidden />
              Faltan {huerfanas} {huerfanas === 1 ? "hilo" : "hilos"} por elegir.
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mt-6 border-t border-border pt-4">
      <button
        type="button"
        onClick={onFinalizar}
        data-testid="finalizar-bordado"
        className="touch press cta-primario inline-flex w-full items-center justify-center gap-2.5 rounded-xl py-3.5 text-[15px] font-bold text-primary-foreground sm:w-auto sm:px-8"
      >
        <Sparkles className="size-5" aria-hidden />
        Listo, este bordado ya quedó
      </button>
    </div>
  );
}
