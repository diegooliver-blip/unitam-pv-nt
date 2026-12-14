import { type Lista } from "@/lib/precios";
import { type Eleccion } from "@/lib/pedido-erp";
import { type PropsResultadoDelLogotipo } from "@/components/erp/bordado/portal/automatico/ResultadoDelLogotipo";
import {
  ORDEN_DE_ETAPAS,
  type EtapaAutomatica,
} from "@/components/erp/bordado/portal/automatico/tipos";
import { porQueNoAlcanzo } from "@/components/erp/bordado/portal/automatico/desde-el-pipeline";
import { arteConAjuste } from "@/components/flujo/ficha-del-pedido";
import type { AvisoDeEtapa, LogotipoPreparado } from "@/lib/vector/preparar-logotipo";
import { aroDeTrabajoDe, arteAlAroDeTrabajo } from "@/lib/erp/aro-de-trabajo";
import { medidaDelCatalogo, type MedidaDeTalla } from "@/lib/erp/medida-de-la-posicion";
import {
  ajustarLogotipo as ajustarALaPosicion,
  esFallo,
  type AjusteDeLogotipo,
} from "@/lib/ajuste-logo";
import { AVISO_SUGERENCIA } from "@/lib/catalogo-hilos";
import type { MapaDeHilos as Mapa } from "@/lib/hilos-mapa";
import type { ArteAjustado } from "@/lib/calculo";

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
export type ArteRecibido =
  | {
      tipo: "listo";
      arte: ArtePreparado | null;
      /** Puede llegar ANTES del vector (`vectorPendiente`): la imagen, el
       *  ajuste del ERP y los hilos no lo necesitan. */
      logotipo: LogotipoPreparado;
      mapa: Mapa | null;
      /** El logotipo COMPLETO, con su vector (o el motivo de no tenerlo). Lo
       *  espera quien necesita el vector; la pantalla no. */
      completo: Promise<LogotipoPreparado>;
    }
  | { tipo: "volver-a-tomar"; volverATomar: string[]; logotipo: LogotipoPreparado };

export async function prepararElArte(
  src: string,
  posicionClave: string,
  onEtapa?: (a: AvisoDeEtapa) => void,
  /** El aro de la posición en el ERP (`aroDeLaPosicionEnLasTallas`). */
  aroDeLaPosicion: number | null = null,
): Promise<ArteRecibido> {
  /* EL PUNTO DE ENTRADA ÚNICO primero: pre-análisis, detector, recorte, fondo,
   * centrado, vector y puntada, avisando cada etapa EN VIVO a la estación. Si
   * la foto no alcanza, aquí se para y se dice qué repetir. */
  const m = await import("@/lib/vector/preparar-logotipo");
  /* «¿Así está bien?» NO ESPERA AL VECTOR (Diego, 2026-10-21: «menos de 3
   * s»). El ajuste del ERP y los hilos salen del logotipo centrado
   * (`imagenes.final`, `alContorno`), no del trazo: en cuanto el pipeline lo
   * tiene, avisa (`onAntesDelVector`) y se sigue con eso mientras el worker
   * traza. `completo` entrega el resto. */
  let alAntes: (l: LogotipoPreparado) => void = () => {};
  const antes = new Promise<LogotipoPreparado>((r) => (alAntes = r));
  const completo = m.prepararLogotipo(src, {
    posicion: posicionClave || null,
    ...(onEtapa ? { onEtapa } : {}),
    onAntesDelVector: (l) => alAntes(l),
  });
  completo.catch(() => {});
  const logotipo = await Promise.race([antes, completo]);
  if (logotipo.estado === "volver-a-tomar") {
    return { tipo: "volver-a-tomar", volverATomar: logotipo.volverATomar, logotipo };
  }
  /* EL AJUSTE DEL ERP SOBRE EL LOGOTIPO YA RECORTADO, no sobre la foto cruda:
   * aquí corría `ajustarLogotipo(src)` y volvía a recortar la foto entera. Los
   * hilos se leen del mismo final, con el catálogo IRIS. */
  const [r, mapa] = await Promise.all([
    m.ajustarParaElErpDesde(logotipo, posicionClave, aroDeLaPosicion),
    m.leerHilosDelLogotipo(logotipo).catch(() => null),
  ]);
  return { tipo: "listo", arte: r ? artePreparadoDe(r) : null, logotipo, mapa, completo };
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

/* `fondoPorOmision`, `arteVectorialPorOmision` y `eleccionPorOmision` viven en
 * `@/lib/vector/vector-por-omision`: el cierre los corre también, para volver a
 * trazar un vector que se perdió en memoria. */

/** Lo que el ajuste escribe en la elección: medida, aro, clave, posición y,
 *  si el ajuste derivó uno de los tres de mostrador, el tamaño. Lo comparten
 *  el `onResuelto` del ajuste y el camino automático. */
export function parcheDelAjuste(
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
export function medidaAlMaximo(e: {
  proporcion: number;
  posicion: string;
  talla: string;
  modelo: string;
  lista: Lista;
  /** TODAS las tallas del renglón (o del grupo de piezas): el aro es el más
   *  chico entre ellas. Sin esto, sólo `talla`. */
  tallas?: readonly string[];
  /** La medida por talla del estudio (ERP vivo); sin ella, la copia. */
  medidaEnTalla?: (clave: string, talla: string) => MedidaDeTalla | null;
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
  /* EL ARO ES EL DE LA POSICIÓN (tipo de prenda × clave × talla; el más chico
   * entre las tallas), no «el más chico que cubre el logotipo»: MME:736-759 y
   * :899-916, `erp/aro-de-trabajo.ts`. Antes salía de una tabla estática de
   * claves de 2 letras y de la diagonal del arte. */
  return parcheDelAjuste(r, aroDeLaPosicionEnLasTallas(e), e.posicion);
}

/** El aro de trabajo de una posición en las tallas del renglón: la ÚNICA cuenta
 *  del aro en el paso 3 (`aroDeTrabajoDe`). `null` si el ERP no trae medida o
 *  trae un valor que no es aro del NT. */
export function aroDeLaPosicionEnLasTallas(e: {
  posicion: string;
  talla: string;
  modelo: string;
  tallas?: readonly string[];
  medidaEnTalla?: (clave: string, talla: string) => MedidaDeTalla | null;
}): number | null {
  const viva = e.medidaEnTalla;
  return aroDeTrabajoDe([
    {
      clave: e.posicion,
      tallas: e.tallas?.length ? e.tallas : [e.talla],
      medidaEnTalla: (t) =>
        viva ? viva(e.posicion, t) : medidaDelCatalogo(e.posicion, t, e.modelo),
    },
  ]).aroCm;
}

/** EL ARTE DEL PIPELINE CON LA MEDIDA DEL AJUSTE, SIN MEZCLAR ESCALAS. El
 *  pipeline deja `segmentos` a la escala de SU aro; el ajuste trae otra medida
 *  y otro aro. Pegar uno sobre otro declaraba un aro con segmentos hechos a
 *  otra escala (el NT los medía distinto). Aquí el contorno se reescala al aro
 *  y a la medida que quedan declarados. */
export function arteConLaMedidaDelAjuste(
  base: ArteAjustado,
  parche: Partial<ArteAjustado> | null | undefined,
): ArteAjustado {
  const junto: ArteAjustado = { ...base, ...(parche ?? {}) };
  return arteAlAroDeTrabajo(junto, junto.aro);
}

/** POR QUÉ `medidaAlMaximo` no dio medida, en palabras de mostrador (C20: un
 *  «sin calcular» mudo no se puede creer ni corregir). Es el motivo del mismo
 *  `ajustarALaPosicion`, p. ej. la talla sin medida capturada en el ERP real
 *  (volcado 7f0a555: pecho izquierdo del polo no tiene XS). `null` si sí hay. */
export function porQueSinMedida(e: Parameters<typeof medidaAlMaximo>[0]): string | null {
  if (!e.posicion) return "Falta elegir la posición del bordado.";
  if (!(e.proporcion > 0)) return "No hay arte listo que medir.";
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
  return esFallo(r) ? r.motivo : null;
}

const hexDe = (c: { r: number; g: number; b: number }) =>
  `#${[c.r, c.g, c.b].map((n) => n.toString(16).padStart(2, "0")).join("")}`;

/** Lo que enseña `ResultadoDelLogotipo`, con lo que de verdad se calculó. */
export function resultadoDelLogotipo(
  l: LogotipoPreparado,
  etapas: readonly EtapaAutomatica[],
  mapa: Mapa | null,
  medida: { anchoCm?: number | null; altoCm?: number | null } | null,
  motivoSinMedida: string | null = null,
): ResultadoAutomatico {
  const hilos = mapa?.areas.map((a) => ({
    nombre: a.hiloNombre ?? "Sin hilo asignado",
    clave: a.hiloClave ?? "Sin clave",
    hex: a.hiloRgb || hexDe(a.color),
  }));
  return {
    recibida: l.imagenes.original,
    recortada: l.imagenes.final,
    /* El resultado es el recorte rectificado CON fondo (decisión 2026-10-04);
     * el vector sólo va plegado como borrador y sólo si su veredicto es «fiel».
     * Lo mismo que `resultadoDesdeElPipeline` le pasa a /logotipo. */
    recorte: l.imagenes.recorte,
    conPuntada: l.imagenes.conPuntada,
    vectorUrl: l.imagenes.vector,
    veredictoDelVector: l.fidelidad?.veredicto ?? null,
    etapas: [...etapas],
    ...(medida?.anchoCm != null && medida.altoCm != null
      ? { medidaCm: { ancho: medida.anchoCm, alto: medida.altoCm } }
      : motivoSinMedida
        ? { motivoSinMedida }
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
    porQue: porQueNoAlcanzo(l),
  };
}

/** Lo que enseña la pantalla del camino automático mientras trabaja y al acabar. */
export type ResultadoAutomatico = Omit<
  PropsResultadoDelLogotipo,
  "onCorregir" | "onOtraFoto" | "onSeguir"
>;
export type VistaAutomatica = {
  foto: string;
  etapas: EtapaAutomatica[];
  terminado: boolean;
  /** Ya se vio el check final (o se tocó «Saltar»): toca el resultado. */
  alResultado: boolean;
  resultado: ResultadoAutomatico | null;
  /** La foto no alcanzó y se está pidiendo la reconstrucción por IA. */
  reconstruyendo?: boolean;
  /** La reconstrucción pasó la compuerta y el pipeline: espera «Usar este». */
  propuesta?: PropuestaReconstruida | undefined;
};

/** Lo que espera el «Usar este» del cliente: el arte ya preparado sobre la
 *  reconstrucción, sus etapas y la procedencia que se anotará. */
export type PropuestaReconstruida = {
  reconstruida: string;
  recibido: Extract<ArteRecibido, { tipo: "listo" }>;
  etapas: EtapaAutomatica[];
  caja?: import("@/components/erp/bordado/portal/automatico/tipos").CajaNormalizada;
  procedencia: import("@/lib/vector/reconstruir-logotipo").ProcedenciaReconstruida;
};

export const ETAPAS_AL_ARRANCAR = (): EtapaAutomatica[] =>
  ORDEN_DE_ETAPAS.map((id, i) => ({ id, estado: i === 0 ? "empieza" : "pendiente", que: "" }));

/** Lo que de todo el resultado del compilador tiene que sobrevivir al cierre de
 *  la pantalla: lo que el ERP exige para dar de alta el logotipo. Ver
 *  `ArteAjustado` en `calculo.ts`. */
export function arteAjustadoDe(p: ArtePreparado): ArteAjustado {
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
export const ARTE_SIN_CONTORNO: ArteAjustado = {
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
export function arteConMedidaDeTamano(e: Eleccion, cm: number): ArteAjustado {
  const a = arteConAjuste(e) ?? ARTE_SIN_CONTORNO;
  const prop = a.anchoCm && a.altoCm ? a.anchoCm / a.altoCm : 1;
  const r = (v: number) => Math.round(v * 10) / 10;
  /* La medida cambia: el contorno se reescala a ella en su mismo aro. */
  const medido: ArteAjustado = {
    ...a,
    anchoCm: prop >= 1 ? r(cm) : r(cm * prop),
    altoCm: prop >= 1 ? r(cm / prop) : r(cm),
    medidaFijada: true,
  };
  return arteAlAroDeTrabajo(medido, medido.aro);
}
