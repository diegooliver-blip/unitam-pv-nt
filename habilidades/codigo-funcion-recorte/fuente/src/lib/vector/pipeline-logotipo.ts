/* El pipeline de la foto del logotipo, en una sola pieza · la parte pura.
 *
 *   recibir → pre-análisis → identificar (red + clásico) → recortar →
 *   quitar el fondo → recortar al contorno con margen parejo y centrar →
 *   vectorizar SIEMPRE → (exportar: PNG transparente + SVG, en el navegador)
 *
 * POR QUÉ EXISTE. Hasta el 2026-09-25 cada pantalla armaba su propio camino:
 * `ajustarLogotipo` (logo-imagen.ts) sí pasaba por el pre-análisis y el
 * detector, pero el portal del logotipo recibía la FOTO CRUDA y le proponía
 * como recorte la foto entera (medido: «1400 × 1050 px, el logotipo ocupa
 * casi toda la foto») con su propia máscara, sin enderezar ni ubicar nada.
 * Una sola entrada es la única manera de que dos pantallas no den dos recortes
 * distintos del mismo logotipo.
 *
 * MÓDULO PURO: recibe la localización ya hecha (`localizarYPreAnalizar`) y
 * píxeles; no toca canvas ni runtime. Lo usan igual el navegador
 * (`preparar-logotipo.ts`) y los evals. Costo: cero dólares; se mide el
 * tiempo de cada etapa.
 *
 * NUNCA INVENTA. Si la foto no alcanza, sale `volver-a-tomar` con lo que hay
 * que volver a tomar y NINGÚN arte. Si el trazo falla, sale `sin-vector` con
 * el motivo y el PNG recortado, marcado: el vector no se finge. */

import { separarDelFondoAunChica, sinEmpaqueEnElMarco } from "@/lib/vector/contraformas";
import { sinRayaDeLaOrilla } from "@/lib/vector/sin-reflejo";
import {
  conContraformasDeLetrasAbiertas,
  conInteriorLleno,
  fondoEsLiso,
} from "@/lib/vector/interior-lleno";
import { compilarVector, sinHalo, type Compilado } from "@/lib/vector/compilar";
import { colorDelFondoQuitado } from "@/lib/vector/trazar";
import type { Localizacion } from "@/lib/vector/localizar-logotipo";
import type { IdProblema, PreAnalisis } from "@/lib/vector/pre-analisis";
import { LADO_MINIMO_DEL_LOGO_PX, problema as problemaDeLaFoto } from "@/lib/vector/pre-analisis";
import type { DeteccionDeclarada } from "@/lib/vector/detector-logotipo";
import {
  ajustarAlContorno,
  MARGEN_PAREJO,
  type ArteAlContorno,
  type ImagenRgba,
} from "@/lib/vector/ajuste-al-contorno";

export type IdEtapa =
  "pre-analisis" | "identificar" | "recortar" | "quitar-fondo" | "centrar" | "vectorizar";

export type Etapa = {
  id: IdEtapa;
  estado: "hecha" | "sin-cambios" | "fallo" | "no-corrio";
  /** En palabras de mostrador, corto (≤ `LARGO_MAXIMO_DE_QUE`): se ve en la
   *  animación de la pantalla y en el PDF. */
  que: string;
  /** El texto largo de la bitácora (resumen del pre-análisis, motivo del
   *  trazo), cuando lo hay. No se pierde: sólo no cabe en la pantalla. */
  detalle?: string;
  ms: number;
};

/** Largo máximo de `Etapa.que`: una línea en la tablet y en el PDF. */
export const LARGO_MAXIMO_DE_QUE = 70;

/** Caja normalizada 0..1 sobre la foto ORIGINAL, para dibujarla encima. */
export type CajaNormalizada = { x: number; y: number; w: number; h: number };

/** Lo que el pipeline avisa conforme corre. `empieza` sale ANTES del cálculo
 *  pesado y `termina` DESPUÉS, con la imagen de esa etapa: quien itere puede
 *  ceder el hilo entre uno y otro para que la animación alcance a pintar. */
export type AvisoDelPipeline =
  | {
      tipo: "empieza";
      id: IdEtapa;
      /** Sólo al empezar `vectorizar`: el logotipo YA centrado, sin vector
       *  todavía. Todo lo que no es el trazo (el ajuste del ERP, los hilos, la
       *  imagen de «¿Así está bien?») sale de aquí sin esperar a vtracer. */
      antesDelVector?: LogotipoEnPixeles;
    }
  | {
      tipo: "termina";
      etapa: Etapa;
      /** La imagen que dejó la etapa: recorte, sin fondo o centrado. */
      imagen?: ImagenRgba;
      /** Sólo en `identificar`. */
      caja?: CajaNormalizada | null;
      /** Sólo en `vectorizar`, si hubo trazo. */
      svg?: string;
      /** Sólo en `quitar-fondo`, y sólo si v18 limpió sobre la caja de la
       *  tinta: dónde cae esa zona (px) dentro del recorte con fondo. */
      desde?: ZonaEnElRecorte;
    };

/** Una zona en píxeles del recorte con fondo. */
export type ZonaEnElRecorte = { x: number; y: number; ancho: number; alto: number };

/** La caja del logotipo sobre la foto original, normalizada 0..1. `null` si
 *  no se ubicó (o si la foto venía ya recortada y no hubo caja). */
export function cajaNormalizada(p: PreAnalisis): CajaNormalizada | null {
  const c = p.diagnostico.logo.caja;
  const { anchoPx, altoPx } = p.diagnostico;
  // El arte intacto declara su caja (v10), pero en el mostrador sigue siendo «ya venía recortado».
  if (!c || p.intacto || anchoPx <= 0 || altoPx <= 0) return null;
  const a = (v: number) => Math.min(1, Math.max(0, v));
  const x = a(c.x / anchoPx);
  const y = a(c.y / altoPx);
  return { x, y, w: a((c.x + c.ancho) / anchoPx) - x, h: a((c.y + c.alto) / altoPx) - y };
}

/** El recorte con el fondo TRANSPARENTE según la máscara, para enseñarlo. */
function conFondoTransparente(img: ImagenRgba, mascara: readonly boolean[]): ImagenRgba {
  const data = new Uint8ClampedArray(img.data);
  for (let i = 0; i < mascara.length; i++) if (!mascara[i]) data[i * 4 + 3] = 0;
  return { data, width: img.width, height: img.height };
}

export type EstadoDelLogotipo = "listo" | "sin-vector" | "volver-a-tomar";

/** POR QUÉ «VOLVER A TOMAR», para máquinas (el respaldo de reconstrucción, la
 *  bitácora). Las frases para el cliente siguen en `volverATomar`.
 *    · `logo-no-encontrado`: nada en la foto se pudo ubicar como logotipo.
 *    · `logo-muy-chico`: se ubicó, pero mide menos de `LADO_MINIMO_DEL_LOGO_PX`.
 *    · `borrosa`: orilla más ancha que `SIGMA_BORDE_BORROSO` (movida o sin foco).
 *    · `muy-oscura`: sin señal que aclarar.
 *    · `quemada`, `reflejo`: la luz se comió parte del logotipo.
 *    · `sin-tinta`: se recortó, pero al quitar el fondo no quedó logotipo.
 *    · `confianza-baja`: ningún problema grave solo, pero juntos no alcanzan. */
export type MotivoVolverATomar =
  | "logo-no-encontrado"
  | "logo-muy-chico"
  | "borrosa"
  | "muy-oscura"
  | "quemada"
  | "reflejo"
  | "sin-tinta"
  | "confianza-baja";

const MOTIVO_DEL_PROBLEMA: Partial<Record<IdProblema, MotivoVolverATomar>> = {
  "logo-no-encontrado": "logo-no-encontrado",
  "logo-muy-chico": "logo-muy-chico",
  borrosa: "borrosa",
  "muy-oscura": "muy-oscura",
  quemada: "quemada",
  reflejo: "reflejo",
};

/** Los motivos del pre-análisis, en orden de gravedad (el primero manda).
 *  Vacío si la foto alcanzó. */
export function motivosDeVolverATomar(p: PreAnalisis): MotivoVolverATomar[] {
  if (p.veredicto !== "volver-a-tomar") return [];
  const orden: MotivoVolverATomar[] = [
    "logo-no-encontrado",
    "muy-oscura",
    "borrosa",
    "logo-muy-chico",
    "quemada",
    "reflejo",
  ];
  const hay = new Set(
    p.problemas
      .filter((x) => x.severidad === "alto")
      .map((x) => MOTIVO_DEL_PROBLEMA[x.id])
      .filter((x): x is MotivoVolverATomar => Boolean(x)),
  );
  const lista = orden.filter((m) => hay.has(m));
  return lista.length ? lista : ["confianza-baja"];
}

export type LogotipoEnPixeles = {
  estado: EstadoDelLogotipo;
  preAnalisis: PreAnalisis;
  deteccion: DeteccionDeclarada;
  /** Lo que sale del pre-análisis: enderezado y recortado con fondo. */
  recorte: ImagenRgba;
  /** El logotipo solo, fondo transparente, margen parejo. `null` si no hubo
   *  tinta o la foto no alcanzó. */
  alContorno: ArteAlContorno | null;
  compilado: Compilado | null;
  svg: string | null;
  anchoMm: number | null;
  altoMm: number | null;
  /** Por qué no hay vector, si no lo hay. */
  motivoSinVector: string | null;
  /** Qué volver a tomar, en palabras para el cliente. Vacío si alcanzó. */
  volverATomar: string[];
  /** Por qué «volver a tomar», en código (el primero manda). `null` y `[]` si
   *  el estado no es `volver-a-tomar`. */
  motivoVolverATomar: MotivoVolverATomar | null;
  motivosVolverATomar: MotivoVolverATomar[];
  etapas: Etapa[];
};

export type OpcionesDelPipeline = {
  posicion?: string | null;
  /** La decisión del fondo es de una persona; por omisión se propone quitarlo
   *  (`FONDO_POR_OMISION` del portal). `false` conserva el recorte con fondo. */
  quitarFondo?: boolean;
  margen?: number;
};

const ahora = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** Qué volver a tomar, sacado de los problemas del pre-análisis. */
export function queVolverATomar(p: PreAnalisis): string[] {
  const lista = p.problemas.map((x) => x.volverATomar).filter((x): x is string => Boolean(x));
  if (p.veredicto === "volver-a-tomar" && lista.length === 0) {
    lista.push(
      "Vuelve a tomar la foto del logotipo, de frente, con luz pareja y que se vea completo.",
    );
  }
  return [...new Set(lista)];
}

/** Garantía de largo: ninguna frase de mostrador pasa de una línea. */
function corto(s: string): string {
  return s.length <= LARGO_MAXIMO_DE_QUE ? s : `${s.slice(0, LARGO_MAXIMO_DE_QUE - 1).trimEnd()}…`;
}

/** Lo que dice el pre-análisis, en palabras de mostrador. */
function queDelPreAnalisis(p: PreAnalisis): string {
  if (p.veredicto === "volver-a-tomar") return "La foto no alcanza: hay que volver a tomarla.";
  if (p.veredicto === "con-reservas") return "La foto sirve, aunque no es la mejor.";
  return "La foto sirve: se ve el logotipo.";
}

/** Dónde está el logotipo, en palabras de mostrador. */
function queDeIdentificar(p: PreAnalisis, d: DeteccionDeclarada): string {
  if (p.intacto && p.veredicto !== "volver-a-tomar")
    return "Ya venía recortado: toda la imagen es el logotipo.";
  if (p.diagnostico.logo.caja)
    return d.detector === "red"
      ? "Se encontró el logotipo en la foto (lo confirmó la red)."
      : "Se encontró el logotipo en la foto.";
  if (p.veredicto === "volver-a-tomar") return "No se encontró el logotipo en la foto.";
  return "Ya venía recortado: toda la imagen es el logotipo.";
}

type Termina = Extract<AvisoDelPipeline, { tipo: "termina" }>;

/** EL PIPELINE, ETAPA POR ETAPA. Es la única implementación: la versión
 *  síncrona (`prepararDesdeLaLocalizacion`) lo recorre de un jalón, y el
 *  navegador (`prepararLogotipo`) lo recorre cediendo el hilo entre avisos
 *  para que la animación enseñe cada etapa cuando de verdad termina. */
export function* etapasDelPipeline(
  loc: Localizacion,
  opciones: OpcionesDelPipeline = {},
): Generator<AvisoDelPipeline, LogotipoEnPixeles, void> {
  const { preAnalisis, deteccion } = loc;
  const etapas: Etapa[] = [];
  const quitar = opciones.quitarFondo ?? true;
  const termina = (etapa: Etapa, extra: Omit<Termina, "tipo" | "etapa"> = {}): Termina => {
    etapa.que = corto(etapa.que);
    etapas.push(etapa);
    return { tipo: "termina", etapa, ...extra };
  };

  yield termina(
    {
      id: "pre-analisis",
      estado: preAnalisis.veredicto === "volver-a-tomar" ? "fallo" : "hecha",
      que: queDelPreAnalisis(preAnalisis),
      detalle: preAnalisis.resumen || `Foto ${preAnalisis.veredicto}.`,
      ms: 0,
    },
    { imagen: preAnalisis.imagen },
  );
  yield termina(
    {
      id: "identificar",
      estado:
        preAnalisis.diagnostico.logo.caja && !preAnalisis.intacto
          ? "hecha"
          : preAnalisis.veredicto === "volver-a-tomar"
            ? "fallo"
            : "sin-cambios",
      que: queDeIdentificar(preAnalisis, deteccion),
      detalle: deteccion.resumen,
      ms: 0,
    },
    { caja: cajaNormalizada(preAnalisis) },
  );

  const base = {
    preAnalisis,
    deteccion,
    recorte: preAnalisis.imagen,
    volverATomar: queVolverATomar(preAnalisis),
    motivoVolverATomar: null as MotivoVolverATomar | null,
    motivosVolverATomar: [] as MotivoVolverATomar[],
  };

  if (preAnalisis.veredicto === "volver-a-tomar") {
    for (const id of ["recortar", "quitar-fondo", "centrar", "vectorizar"] as const)
      yield termina({
        id,
        estado: "no-corrio",
        que: "La foto no alcanza: no se inventa un recorte.",
        ms: 0,
      });
    const motivos = motivosDeVolverATomar(preAnalisis);
    return {
      ...base,
      estado: "volver-a-tomar",
      motivoVolverATomar: motivos[0]!,
      motivosVolverATomar: motivos,
      alContorno: null,
      compilado: null,
      svg: null,
      anchoMm: null,
      altoMm: null,
      motivoSinVector: "La foto no alcanza para sacar el logotipo.",
      etapas,
    };
  }

  /* v18 · LA LUZ: una foto subexpuesta o lavada se estira a todo el rango
   * ANTES de quitar el fondo (si no, la inundación se come la tinta que quedó
   * casi del color del fondo). No se toca con alfa, sin logotipo ubicado, ni con
   * un logotipo de menos de LADO_MINIMO_DEL_LOGO_PX en la foto: estirar ruido
   * hacía pasar por «listo» lo que debe pedir otra foto (banco: baja-48-*). Ver
   * `normalizarLuz`. */
  const luz =
    preAnalisis.intacto === "alfa" ||
    preAnalisis.diagnostico.logo.caja === null ||
    preAnalisis.diagnostico.logo.ladoMayorPx < LADO_MINIMO_DEL_LOGO_PX
      ? { imagen: preAnalisis.imagen, ajuste: null }
      : normalizarLuz(preAnalisis.imagen);
  let recorteOriginal = luz.imagen;
  /* El recorte que se entrega es el de la luz ya normalizada: sus colores son
   * los del PNG final. */
  base.recorte = luz.imagen;
  const queDeLaLuz =
    luz.ajuste === "oscura"
      ? "; se aclaró la foto oscura"
      : luz.ajuste === "lavada"
        ? "; se le devolvió el contraste"
        : "";
  yield termina(
    {
      id: "recortar",
      estado: preAnalisis.aplicado || luz.ajuste ? "hecha" : "sin-cambios",
      que: preAnalisis.aplicado
        ? `Recortado y enderezado: ${recorteOriginal.width} × ${recorteOriginal.height} px${queDeLaLuz}.`
        : luz.ajuste
          ? `Ya venía recortado${queDeLaLuz}.`
          : "Ya venía recortado: no se tocó.",
      ...(luz.ajuste
        ? {
            detalle: `Luz: la foto venía ${luz.ajuste} (luminancia p1–p99 ${luz.bajo}–${luz.alto}); se estiró a 0–255 con la misma recta en los tres canales.`,
          }
        : {}),
      ms: 0,
    },
    { imagen: recorteOriginal },
  );

  yield { tipo: "empieza", id: "quitar-fondo" };
  let t = ahora();
  /* Con ruido en la foto, la inundación decide sobre una copia con mediana
   * (los colores trazados siguen siendo los originales). Ver
   * `separarDelFondoRobusto` en contraformas.ts. */
  let separacion = separarDelFondoAunChica(recorteOriginal);
  /* v18 · A LA TINTA ANTES DE LIMPIAR: si la tinta ocupa una parte chica de
   * una foto grande (el logotipo en una esquina de 4 000 px), lo que sigue
   * —halo, raya, empaque, reflejo— corre sobre la caja de la tinta con aire
   * (`AIRE_ANTES_DE_LIMPIAR`), no sobre toda la foto. Medido: 2 400 × 1 800
   * con el logotipo en la esquina, quitar-fondo 54 s → ver la bitácora. La
   * tinta es la misma: sólo se deja de recorrer fondo. */
  let recortadoALaTinta = false;
  let desde = { x: 0, y: 0 };
  if (
    quitar &&
    separacion.metodo !== "alfa" &&
    recorteOriginal.width * recorteOriginal.height >= AREA_MINIMA_PARA_RECORTAR_ANTES
  ) {
    const c = cajaConAire(separacion.mascara, recorteOriginal.width, recorteOriginal.height);
    const area = recorteOriginal.width * recorteOriginal.height;
    if (c && c.ancho * c.alto <= PARTE_PARA_RECORTAR_ANTES * area) {
      const ancho = recorteOriginal.width;
      recorteOriginal = recortarImagen(recorteOriginal, c);
      separacion = { ...separacion, mascara: recortarMascara(separacion.mascara, ancho, c) };
      recortadoALaTinta = true;
      desde = { x: c.x, y: c.y };
    }
  }
  const conHalo = quitar
    ? sinHalo(recorteOriginal, separacion.mascara)
    : new Array<boolean>(recorteOriginal.width * recorteOriginal.height).fill(true);
  /* Solo cuando se separó un fondo de verdad (no alfa, no «conservar»): se
   * quita la raya fina que entra por la orilla y se repinta el reflejo que
   * cruza las letras. Criterios y mediciones en `sin-reflejo.ts`. */
  const limpiar = quitar && separacion.metodo !== "alfa";
  const sinRaya = limpiar
    ? sinRayaDeLaOrilla(recorteOriginal.width, recorteOriginal.height, conHalo).mascara
    : conHalo;
  /* v17: el empaque pegado al marco (brillos largos, empaque encerrado,
   * etiqueta) sale; ver `sinEmpaqueEnElMarco` en contraformas.ts. */
  /* …sólo en una FOTO con fondo de textura. Sobre fondo liso (arte digital,
   * papel) no hay empaque, y lo fino pegado al marco es del logotipo: el aro
   * exterior de Converse salía como «brillo» y se llevaba la «O» (2026-10-26). */
  const fondoLiso = fondoEsLiso(recorteOriginal, sinRaya);
  const mascaraDelBorde =
    limpiar && !fondoLiso ? sinEmpaqueEnElMarco(recorteOriginal, sinRaya) : sinRaya;
  /* Diego, 2026-10-26: dentro del logotipo no se toca nada. El repintado de
   * reflejo (`sinReflejo`) tomaba por brillo todo blanco emparedado entre
   * tinta oscura o saturada —las letras de Supreme, la cara de KFC, «ELEVEN»,
   * la «S» de Starbucks— y lo borraba con el color de sus flancos. Ya no se
   * llama: el recorte conserva los píxeles tal como llegaron. */
  const recorteDelBorde = recorteOriginal;
  /* Diego, 2026-10-26: dentro del logotipo no se recorta nada. Fondo es sólo
   * lo que se conecta con la orilla; lo encerrado vuelve a tinta con sus
   * píxeles ORIGINALES (no los del repintado de reflejo). Ver interior-lleno.ts. */
  /* Diego, 2026-11-16: el hueco de una LETRA (A, R, O, 8…) del color del
   * fondo es fondo; el blanco de diseño de un escudo o una flama se queda.
   * Ver `conContraformasDeLetrasAbiertas` en interior-lleno.ts. */
  const lleno = quitar
    ? conInteriorLleno(
        mascaraDelBorde,
        recorteOriginal.width,
        recorteOriginal.height,
        (i) =>
          // Si el ARCHIVO del cliente ya traía alfa, un hueco transparente del
          // archivo se queda hueco: no hay píxel original que devolver. Si el
          // alfa lo puso la localización (foto opaca), el RGB debajo es el de
          // la foto y se devuelve.
          preAnalisis.intacto === "alfa" ? (recorteOriginal.data[i * 4 + 3] ?? 0) >= 128 : true,
        undefined,
        fondoLiso,
      )
    : null;
  const interior = lleno
    ? conContraformasDeLetrasAbiertas(mascaraDelBorde, lleno, recorteOriginal)
    : null;
  const mascara = interior ? interior.mascara : mascaraDelBorde;
  let recorte = recorteDelBorde;
  if (interior && interior.llenados > 0) {
    const data = new Uint8ClampedArray(recorteDelBorde.data);
    const orig = recorteOriginal.data;
    for (const i of interior.indices) {
      const k = i * 4;
      data[k] = orig[k]!;
      data[k + 1] = orig[k + 1]!;
      data[k + 2] = orig[k + 2]!;
      data[k + 3] = 255;
    }
    recorte = { ...recorteDelBorde, data } as typeof recorteDelBorde;
  }
  const msFondo = ahora() - t;
  yield termina(
    {
      id: "quitar-fondo",
      estado: quitar ? "hecha" : "sin-cambios",
      que: quitar
        ? separacion.metodo === "alfa"
          ? "Ya venía sin fondo."
          : "Se quitó el fondo, sin tocar los claros de adentro."
        : "Se conservó el fondo: así lo decidió una persona.",
      ...(quitar && separacion.metodo !== "alfa"
        ? {
            detalle: `Se quitó el fondo siguiéndolo desde las orillas, sin tocar los claros de adentro, y sin el anillo del antialias.${
              recortadoALaTinta
                ? ` La limpieza corrió sobre la caja de la tinta (${recorteOriginal.width} × ${recorteOriginal.height} px), no sobre toda la foto.`
                : ""
            }`,
          }
        : {}),
      ms: msFondo,
    },
    {
      imagen: quitar ? conFondoTransparente(recorte, mascara) : recorte,
      ...(recortadoALaTinta
        ? {
            desde: {
              x: desde.x,
              y: desde.y,
              ancho: recorteOriginal.width,
              alto: recorteOriginal.height,
            },
          }
        : {}),
    },
  );

  yield { tipo: "empieza", id: "centrar" };
  t = ahora();
  /* La orilla suave (antialias des-mezclado del fondo) sólo cuando se quitó
   * un fondo de verdad: es la imagen que se ENSEÑA y se exporta como PNG; la
   * binaria sigue para trazar, medir y bordar (`ajuste-al-contorno.ts`). */
  const alContorno = ajustarAlContorno(recorte, mascara, opciones.margen ?? MARGEN_PAREJO, {
    orillaSuave: limpiar,
  });
  /* La caja «en la entrada» se declara sobre `recorte` (el del pre-análisis,
   * ya con la luz normalizada), no sobre la caja de limpieza de v18. */
  if (alContorno && recortadoALaTinta)
    alContorno.cajaEnEntrada = {
      ...alContorno.cajaEnEntrada,
      x: alContorno.cajaEnEntrada.x + desde.x,
      y: alContorno.cajaEnEntrada.y + desde.y,
    };
  const msCentrar = ahora() - t;
  yield termina(
    {
      id: "centrar",
      estado: alContorno ? "hecha" : "fallo",
      que: alContorno
        ? `Centrado con ${alContorno.margenPx} px de margen parejo${
            alContorno.fragmentosQuitados
              ? `; sin ${alContorno.fragmentosQuitados} mota(s) de 1–2 px`
              : ""
          }.`
        : "Sin el fondo no quedó tinta: no hay logotipo que recortar.",
      ms: msCentrar,
    },
    alContorno ? { imagen: alContorno.imagenConOrilla ?? alContorno.imagen } : {},
  );

  if (!alContorno) {
    yield termina({
      id: "vectorizar",
      estado: "no-corrio",
      que: "Sin tinta no hay qué trazar.",
      ms: 0,
    });
    return {
      ...base,
      estado: "volver-a-tomar",
      motivoVolverATomar: "sin-tinta",
      motivosVolverATomar: ["sin-tinta"],
      volverATomar: base.volverATomar.length
        ? base.volverATomar
        : ["No se distingue el logotipo del fondo. Vuelve a tomar la foto con más contraste."],
      alContorno: null,
      compilado: null,
      svg: null,
      anchoMm: null,
      altoMm: null,
      motivoSinVector: "Después de quitar el fondo no quedó tinta.",
      etapas,
    };
  }

  /* SIN LOGOTIPO NO HAY VECTOR (v11). La foto entera quedó como «tinta» (no se
   * separó ningún fondo) y el pre-análisis no ubicó un logotipo que la cubra
   * (caja nula, o menos de la mitad del lienzo): lo que se trazaría es la foto
   * —un rectángulo de 4 nodos o la trama de la tela—, no un logotipo. Medido en
   * el banco: baja-48/64/96 (rectángulo «fiel») y baja-sin-logo-0 (tela lisa,
   * 1 123 nodos «fiel»). Se dice, no se traza. */
  /* Se juzga con la máscara de ANTES de llenar el interior: un marco fino que
   * encierra todo el lienzo, lleno, se leería «la tinta llena la foto». */
  if (sinLogotipoQueTrazar(preAnalisis, mascaraDelBorde, quitar)) {
    yield termina({
      id: "vectorizar",
      estado: "no-corrio",
      que: "No encontramos un logotipo en la foto: no hay qué trazar.",
      ms: 0,
    });
    const p = problemaDeLaFoto("logo-no-encontrado");
    return {
      ...base,
      preAnalisis: {
        ...preAnalisis,
        veredicto: "volver-a-tomar",
        problemas: [p, ...preAnalisis.problemas.filter((x) => x.id !== p.id)],
      },
      estado: "volver-a-tomar",
      motivoVolverATomar: "logo-no-encontrado",
      motivosVolverATomar: ["logo-no-encontrado"],
      volverATomar: p.volverATomar ? [p.volverATomar] : [],
      alContorno: null,
      compilado: null,
      svg: null,
      anchoMm: null,
      altoMm: null,
      motivoSinVector:
        "No encontramos un logotipo en la foto: toda la foto quedó como tinta y no hay una caja que la explique.",
      etapas,
    };
  }

  /* VECTORIZAR SIEMPRE. Si el trazo revienta o sale vacío, se DECLARA: el
   * PNG recortado sigue, marcado sin vector, y el motivo viaja. */
  yield {
    tipo: "empieza",
    id: "vectorizar",
    antesDelVector: {
      ...base,
      estado: "sin-vector",
      alContorno,
      compilado: null,
      svg: null,
      anchoMm: null,
      altoMm: null,
      motivoSinVector: null,
      etapas: [...etapas],
    },
  };
  t = ahora();
  let compilado: Compilado | null = null;
  let motivoSinVector: string | null = null;
  try {
    compilado = compilarVector(alContorno.imagen, {
      posicion: opciones.posicion ?? null,
      quitarFondo: true,
      /* v4: el color real del fondo, medido antes del recorte (en el recorte
       * ya es transparente y vale negro). Las mezclas logo↔fondo se funden en él. */
      fondoReal: limpiar ? colorDelFondoQuitado(recorteOriginal, mascara) : null,
    });
    if (!compilado.resultado) motivoSinVector = compilado.motivo;
  } catch (e) {
    motivoSinVector = `El trazo falló: ${e instanceof Error ? e.message : String(e)}. El arte viaja marcado sin vectorizar.`;
  }
  const r = compilado?.resultado ?? null;
  const colores = r?.capas.length ?? 0;
  /* EL RESPALDO DEL TRAZO SE DICE EN LA LÍNEA DE MOSTRADOR (v2 de la lógica
   * de fotos): vtracer se espera antes de trazar; si de verdad no cargó, el
   * vector es de otro motor y la pantalla lo nombra, no sólo la bitácora. */
  const respaldo =
    compilado?.motor === "imagetracerjs-respaldo"
      ? `Trazo con el motor de respaldo: ${compilado.motivoDelRespaldo ?? "vtracer no cargó"}. `
      : "";
  yield termina(
    {
      id: "vectorizar",
      estado: r ? "hecha" : "fallo",
      que: r
        ? respaldo
          ? `Vector de respaldo (vtracer no cargó): ${colores} ${colores === 1 ? "color" : "colores"}.`
          : `Vector listo: ${colores} ${colores === 1 ? "color" : "colores"}.`
        : "No se pudo trazar: se entrega el PNG, marcado.",
      detalle: respaldo + (r ? compilado!.motivo : (motivoSinVector ?? "No se pudo vectorizar.")),
      ms: ahora() - t,
    },
    r ? { svg: r.svg } : {},
  );

  /* SOMBRA DURA NO ES «LISTO» (2026-11-09). La marca del pre-análisis estuvo en
   * 6 de los 15 «listo» malos de la muestra y en ninguno de los 11 buenos. El
   * arte se CONSERVA (lección de I2: no tirarlo): el vector viaja, pero el
   * estado es `sin-vector` con un aviso, y el mostrador va al camino seguro. */
  const conSombraDura = preAnalisis.problemas.some((p) => p.id === "sombra-dura");
  return {
    ...base,
    estado: r && !conSombraDura ? "listo" : "sin-vector",
    alContorno,
    compilado,
    svg: r?.svg ?? null,
    anchoMm: r?.anchoMm ?? null,
    altoMm: r?.altoMm ?? null,
    motivoSinVector:
      r && conSombraDura
        ? "La foto tiene una sombra dura: el recorte puede haberse comido o agregado orilla. Revísalo contra la imagen del cliente antes de usarlo."
        : motivoSinVector,
    etapas,
  };
}

/* ── v18 · luz y recorte previo ───────────────────────────────────────── */

/** Luminancia p99 por debajo de la cual la foto está SUBEXPUESTA: nada en ella
 *  —ni el fondo ni la tinta— llega a un gris medio claro. */
export const ALTO_DE_UNA_FOTO_OSCURA = 150;
/** Luminancia p1 por encima de la cual la foto está LAVADA (lo más oscuro es
 *  gris claro)… */
export const BAJO_DE_UNA_FOTO_LAVADA = 100;
/** …con un rango p1–p99 menor que éste… */
export const RANGO_DE_UNA_FOTO_LAVADA = 120;
/** …y sin color fuerte (croma p99 menor que éste). Un logotipo pastel o
 *  amarillo sobre blanco trae croma alto y NO se toca: es su color, no la luz. */
export const CROMA_DE_UNA_FOTO_LAVADA = 80;
/** Un rango menor que éste no tiene señal que estirar: se deja como está. */
export const RANGO_MINIMO_PARA_ESTIRAR = 12;

export type AjusteDeLuz = {
  imagen: ImagenRgba;
  ajuste: "oscura" | "lavada" | null;
  bajo: number;
  alto: number;
};

/** NORMALIZAR LA LUZ (v18). Mide la luminancia p1 y p99 de lo opaco y, sólo si
 *  la foto está subexpuesta (`ALTO_DE_UNA_FOTO_OSCURA`) o lavada (los tres
 *  umbrales de arriba), estira [p1, p99] → [0, 255] con LA MISMA RECTA en los
 *  tres canales: el tono no cambia, sólo la exposición. Una foto bien expuesta
 *  sale idéntica (el mismo objeto). */
export function normalizarLuz(img: ImagenRgba): AjusteDeLuz {
  const { data, width: W, height: H } = img;
  const hist = new Uint32Array(256);
  const croma = new Uint32Array(256);
  let n = 0;
  for (let p = 0; p < W * H; p += 1) {
    const o = p * 4;
    if (data[o + 3]! < 128) continue;
    const r = data[o]!;
    const g = data[o + 1]!;
    const b = data[o + 2]!;
    hist[Math.round(0.299 * r + 0.587 * g + 0.114 * b)]! += 1;
    croma[Math.max(r, g, b) - Math.min(r, g, b)]! += 1;
    n += 1;
  }
  const sinCambio = (bajo: number, alto: number): AjusteDeLuz => ({
    imagen: img,
    ajuste: null,
    bajo,
    alto,
  });
  if (n === 0) return sinCambio(0, 0);
  const cuantil = (h: Uint32Array, q: number) => {
    const meta = q * n;
    let s = 0;
    for (let v = 0; v < 256; v += 1) {
      s += h[v]!;
      if (s >= meta) return v;
    }
    return 255;
  };
  const bajo = cuantil(hist, 0.01);
  const alto = cuantil(hist, 0.99);
  const rango = alto - bajo;
  if (rango < RANGO_MINIMO_PARA_ESTIRAR) return sinCambio(bajo, alto);
  const ajuste: AjusteDeLuz["ajuste"] =
    alto < ALTO_DE_UNA_FOTO_OSCURA
      ? "oscura"
      : bajo >= BAJO_DE_UNA_FOTO_LAVADA &&
          rango < RANGO_DE_UNA_FOTO_LAVADA &&
          cuantil(croma, 0.99) < CROMA_DE_UNA_FOTO_LAVADA
        ? "lavada"
        : null;
  if (!ajuste) return sinCambio(bajo, alto);
  const k = 255 / rango;
  const salida = new Uint8ClampedArray(data.length);
  for (let o = 0; o < data.length; o += 4) {
    salida[o] = (data[o]! - bajo) * k;
    salida[o + 1] = (data[o + 1]! - bajo) * k;
    salida[o + 2] = (data[o + 2]! - bajo) * k;
    salida[o + 3] = data[o + 3]!;
  }
  return { imagen: { data: salida, width: W, height: H }, ajuste, bajo, alto };
}

/** Se recorta a la tinta antes de limpiar sólo si la caja con aire cubre a lo
 *  más esta parte de la foto. */
export const PARTE_PARA_RECORTAR_ANTES = 0.5;
/** …y sólo en fotos grandes (≥ 3 MP tras el pre-análisis): ahí está el costo. En
 *  una foto chica, limpiar sobre la caja quita el fondo de referencia del halo y
 *  de la reducción de colores: en el banco, val-06 pasaba de 3 a 4 hilos
 *  (verdad 3) y var-04/06-rotada, baja-128-pan-anillo igual. */
export const AREA_MINIMA_PARA_RECORTAR_ANTES = 3_000_000;
/** Aire alrededor de la tinta, en fracción de su lado mayor (piso de 16 px):
 *  el halo y el fondo local se miden con fondo alrededor. */
export const AIRE_ANTES_DE_LIMPIAR = 0.1;

type Caja = { x: number; y: number; ancho: number; alto: number };

function cajaConAire(mascara: readonly boolean[], W: number, H: number): Caja | null {
  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1)
      if (mascara[y * W + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return null;
  const aire = Math.max(16, Math.round(AIRE_ANTES_DE_LIMPIAR * Math.max(x1 - x0, y1 - y0)));
  const x = Math.max(0, x0 - aire);
  const y = Math.max(0, y0 - aire);
  return {
    x,
    y,
    ancho: Math.min(W, x1 + 1 + aire) - x,
    alto: Math.min(H, y1 + 1 + aire) - y,
  };
}

function recortarImagen(img: ImagenRgba, c: Caja): ImagenRgba {
  const data = new Uint8ClampedArray(c.ancho * c.alto * 4);
  for (let y = 0; y < c.alto; y += 1) {
    const desde = ((c.y + y) * img.width + c.x) * 4;
    data.set(img.data.subarray(desde, desde + c.ancho * 4), y * c.ancho * 4);
  }
  return { data, width: c.ancho, height: c.alto };
}

function recortarMascara<T>(mascara: readonly T[], ancho: number, c: Caja): T[] {
  const salida: T[] = new Array<T>(c.ancho * c.alto);
  for (let y = 0; y < c.alto; y += 1)
    for (let x = 0; x < c.ancho; x += 1)
      salida[y * c.ancho + x] = mascara[(c.y + y) * ancho + c.x + x]!;
  return salida;
}

/** Parte del lienzo que tiene que quedar como tinta, tras quitar el fondo,
 *  para decir que «no se separó ningún fondo». */
export const TINTA_DE_TODO_EL_LIENZO = 0.98;
/** Una caja que cubre menos que esto del lienzo no explica una tinta que lo
 *  llena entero: la caja y el trazo hablan de cosas distintas. */
export const CAJA_QUE_EXPLICA_EL_LIENZO = 0.5;
/** Sin recorte, una tinta mayor que este múltiplo de la caja no es lo que la
 *  caja ubicó: es la foto. */
export const TINTA_FUERA_DE_LA_CAJA = 4;

/** ¿Lo que se trazaría es la foto y no un logotipo? Sólo cuando se intentó
 *  quitar el fondo, la imagen no trae alfa, la tinta llena el lienzo
 *  (≥ `TINTA_DE_TODO_EL_LIENZO`) y la caja del pre-análisis es nula o cubre
 *  menos de `CAJA_QUE_EXPLICA_EL_LIENZO`. El arte a sangre opaco declara el
 *  lienzo entero como caja (v10) y no cae aquí. */
export function sinLogotipoQueTrazar(
  p: PreAnalisis,
  mascara: readonly boolean[],
  quitoFondo: boolean,
): boolean {
  if (!quitoFondo || p.intacto === "alfa") return false;
  const { width: W, height: H } = p.imagen;
  if (!W || !H) return false;
  let tinta = 0;
  for (const m of mascara) if (m) tinta += 1;
  /* Sin recorte, la salida ES la foto: manda la caja del diagnóstico (la de
   * la compuerta «¿hay logo?»), no la del arte entero. */
  const c = p.aplicado ? p.cajaEnSalida : p.diagnostico.logo.caja;
  if (!c) return tinta / (W * H) >= TINTA_DE_TODO_EL_LIENZO;
  const areaCaja = c.ancho * c.alto;
  if (areaCaja / (W * H) >= CAJA_QUE_EXPLICA_EL_LIENZO) return false;
  /* Caja chica: sólo si la tinta llena el lienzo o es mucho más que la caja
   * (sin recorte se trazaría la foto entera, no lo que la caja ubicó). */
  return (
    tinta / (W * H) >= TINTA_DE_TODO_EL_LIENZO ||
    (!p.aplicado && tinta > TINTA_FUERA_DE_LA_CAJA * areaCaja)
  );
}

/** El pipeline de un jalón (Node y evals): la misma implementación, sin ceder. */
export function prepararDesdeLaLocalizacion(
  loc: Localizacion,
  opciones: OpcionesDelPipeline = {},
): LogotipoEnPixeles {
  const it = etapasDelPipeline(loc, opciones);
  for (;;) {
    const paso = it.next();
    if (paso.done) return paso.value;
  }
}
