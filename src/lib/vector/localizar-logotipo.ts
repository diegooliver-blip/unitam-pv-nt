/* Localizar el logotipo · la red propone, el pre-análisis refina y decide.
 *
 * Es la costura entre `detector-logotipo.ts` (dónde cree la red que está el
 * logotipo) y `pre-analisis.ts` (soporte, perspectiva, luz, recorte con margen
 * y el veredicto honesto). Puro: sin canvas ni runtime; lo usan igual el
 * navegador y los evals.
 *
 * EL ORDEN, Y POR QUÉ ÉSE. Medido sobre el banco de fotos malas: cuando la red
 * se equivoca, se equivoca con score alto (0.64–0.72 en una pantalla o una
 * tarjeta de ladito, encuadrando otra cosa). Si su caja mandara, el clásico
 * —que ahí sí acertaba— perdería el caso. Así que la red NO puede contradecir
 * al clásico; sólo puede confirmarlo o rescatar lo que él no encontró.
 *   1. Sin cajas con score ≥ `SCORE_PARA_GUIAR` (o sin red): el pre-análisis de
 *      siempre, y se declara por qué no hubo red.
 *   2. El pre-análisis de siempre corre primero. Si ubica el logotipo y alguna
 *      caja de la red coincide, la red lo confirma (y si quedaron pedazos
 *      fuera del recorte, su caja los junta). Si ninguna coincide, manda el
 *      clásico y se declara el desacuerdo.
 *   3. Si el clásico ubicó el logotipo pero la foto no alcanza (borrosa,
 *      diminuta, quemada), se queda «volver a tomar»: el score de la red no
 *      decide la calidad de la foto (en fotos inservibles da 0.38–0.45).
 *   4. Si el clásico NO lo encontró, se le da cada caja de la red como pista:
 *      primero sobre la foto entera (conserva la tarjeta y su perspectiva) y
 *      luego sobre la zona de la red con aire alrededor, donde la orilla de la
 *      ventana se vuelve «fondo». El centro óptico sigue siendo el de la foto.
 *   4b. Si el fondo es una textura (ladrillo), se aprende del anillo que rodea
 *      la caja de la red y se recorta la tinta (`rescate-por-anillo.ts`).
 *   5. Si tampoco, «volver a tomar». Una caja de la red NUNCA sale como recorte
 *      por sí sola: el recorte lo hace el pre-análisis o no se hace. */

import {
  preAnalizar,
  problema,
  MARGEN_DEL_RECORTE,
  FOCAL_DE_CELULAR,
  traeAlfa,
  LADO_MINIMO_DEL_LOGO_PX,
  type Caja,
  type Esquinas,
  type ImagenRgba,
  type OpcionesDePreAnalisis,
  type PreAnalisis,
} from "@/lib/vector/pre-analisis";
import {
  CONTRATO_DEL_DETECTOR,
  QUE_DICE_EL_MOTIVO,
  SCORE_PARA_GUIAR,
  contencion,
  iou,
  type Deteccion,
  type DeteccionDeclarada,
  type MotivoSinRed,
} from "@/lib/vector/detector-logotipo";
import { rescatarPorElAnillo } from "@/lib/vector/rescate-por-anillo";
import { refinarLaCajaGanadora } from "@/lib/vector/rescate-forma-cerrada";

/** Aire alrededor de la caja de la red para el segundo intento, en fracción de
 *  su lado mayor. Con menos, la ventana corta la tinta fina que la red no
 *  abarcó; con más, vuelve a entrar el fondo revuelto que la hizo fallar. */
export const AIRE_DE_LA_VENTANA = 0.35;
/** La caja del pre-análisis y la de la red hablan del mismo logotipo si se
 *  traslapan al menos esto, o si una cae casi entera en la otra. */
export const IOU_DE_ACUERDO = 0.3;
export const CONTENCION_DE_ACUERDO = 0.8;
/** RESCATAR es más delicado que confirmar: no hay un segundo localizador que
 *  diga que sí. Se pide score de la red por encima de lo que da en fotos
 *  inservibles (0.38–0.45 medido) y un pre-análisis seguro de sí mismo. Aun
 *  así sale «con reservas» y con el aviso `ubicado-por-la-red`. */
export const SCORE_PARA_RESCATAR = 0.6;
export const CONFIANZA_PARA_RESCATAR = 0.6;

/** La caja del clásico que ocupa menos que esto de una caja segura de la red
 *  que la contiene es un pedazo (el hueco de una letra, una palabra dentro
 *  del emblema). El pedazo de «SUPER COOL!» ocupó 0.02 de la caja de la red;
 *  el umbral queda holgado para no tocar logotipos bien ubicados. */
export const PARTE_MINIMA_DE_LA_RED = 0.35;
const area = (c: Caja) => c.ancho * c.alto;
/** Lo que sale con la pista de la red se toma sólo si se parece a ella de
 *  verdad. Con «mejor que el pedazo» bastaba y en Svetia salía una caja de
 *  997 × 553 que se comía la bolsa (IoU 0.52 con la red, peor que antes). */
export const IOU_DEL_ENTERO = 0.6;
/** UNA MANCHA NO ES EL LOGOTIPO (iteración h3). Si la caja del clásico es una
 *  mancha —menos de `PARTE_DE_UNA_MANCHA` de la caja de la red que la
 *  contiene—, la red no necesita `SCORE_PARA_RESCATAR` para que se intente el
 *  entero: basta `SCORE_DE_LA_MANCHA`, arriba de lo que da en fotos
 *  inservibles (0.38–0.45). Medido: Burger King 2021 a 320 px, red 282 × 279
 *  con score 0.598, clásico 14 × 15 (0.003 de la caja de la red): salía
 *  «logo-muy-chico · borrosa» sobre un PNG nítido. El entero sigue pidiendo
 *  IoU ≥ `IOU_DEL_ENTERO` con la red y pasa por `compuertaHayLogo`. */
export const PARTE_DE_UNA_MANCHA = 0.05;
export const SCORE_DE_LA_MANCHA = 0.5;

/* EL LOGOTIPO LLENA LA FOTO. Un arte descargado («SUPER COOL!», 1024 × 791)
 * llega hasta 10 px de la orilla: no hay anillo alrededor para aprender el
 * fondo (el rescate por el anillo se niega) y el clásico se queda con el hueco
 * de una letra, porque lo único «encerrado» que ve es eso. Si la red lo ve
 * con una caja que ocupa al menos `PARTE_DE_FOTO_LLENA` de la foto y la
 * orilla de la foto es un fondo liso (`ORILLA_LISA` de sus píxeles a menos de
 * `DISTANCIA_DE_ORILLA_LISA` de su mediana), se EXTIENDE ese fondo alrededor
 * de la foto y se aprende del anillo como siempre: la tinta sale entera, con
 * las puntas, y la caja nunca cae fuera de la foto. */
export const PARTE_DE_FOTO_LLENA = 0.5;
export const ORILLA_LISA = 0.8;
export const DISTANCIA_DE_ORILLA_LISA = 30;
function rescateDeLaFotoLlena(foto: ImagenRgba, caja: Caja, base: PreAnalisis): PreAnalisis | null {
  const { width: W, height: H, data } = foto;
  if (area(caja) < PARTE_DE_FOTO_LLENA * W * H) return null;
  const franja = Math.max(2, Math.round(0.01 * Math.max(W, H)));
  const orilla: number[][] = [];
  for (let y = 0; y < H; y += 1)
    for (let x = 0; x < W; x += 1) {
      if (x >= franja && y >= franja && x < W - franja && y < H - franja) continue;
      const o = (y * W + x) * 4;
      orilla.push([data[o]!, data[o + 1]!, data[o + 2]!]);
    }
  const mediana = [0, 1, 2].map((c) => {
    const v = orilla.map((p) => p[c]!).sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)]!;
  });
  const lisos = orilla.filter(
    (p) =>
      Math.hypot(p[0]! - mediana[0]!, p[1]! - mediana[1]!, p[2]! - mediana[2]!) <
      DISTANCIA_DE_ORILLA_LISA,
  ).length;
  if (lisos < ORILLA_LISA * orilla.length) return null;
  const pad = Math.round(0.4 * Math.max(W, H));
  const PW = W + 2 * pad;
  const PH = H + 2 * pad;
  const pd = new Uint8ClampedArray(PW * PH * 4);
  for (let i = 0; i < PW * PH; i += 1) {
    pd[i * 4] = mediana[0]!;
    pd[i * 4 + 1] = mediana[1]!;
    pd[i * 4 + 2] = mediana[2]!;
    pd[i * 4 + 3] = 255;
  }
  for (let y = 0; y < H; y += 1)
    pd.set(data.subarray(y * W * 4, (y + 1) * W * 4), ((y + pad) * PW + pad) * 4);
  const r = rescatarPorElAnillo(
    { data: pd, width: PW, height: PH },
    { ...caja, x: caja.x + pad, y: caja.y + pad },
    base,
  );
  const c = r?.diagnostico.logo.caja ?? null;
  if (!r || !c || !r.aplicado) return null;
  const x0 = Math.max(0, c.x - pad);
  const y0 = Math.max(0, c.y - pad);
  const x1 = Math.min(W, c.x - pad + c.ancho);
  const y1 = Math.min(H, c.y - pad + c.alto);
  const cf: Caja = { x: x0, y: y0, ancho: x1 - x0, alto: y1 - y0 };
  return {
    ...r,
    diagnostico: {
      ...r.diagnostico,
      anchoPx: W,
      altoPx: H,
      logo: { ...r.diagnostico.logo, caja: cf, parteDeLaFoto: area(cf) / (W * H) },
    },
    hecho: [
      {
        id: "foto-llena",
        que: `El logotipo llena la foto: se extendió el fondo liso de la orilla para aprenderlo y se recortó la tinta entera, ${Math.round(cf.ancho)} × ${Math.round(cf.alto)} px.`,
      },
      ...r.hecho.filter((h) => h.id !== "zona-de-la-red"),
    ],
  };
}

export type Localizacion = { preAnalisis: PreAnalisis; deteccion: DeteccionDeclarada };

/** El último recurso sin red: la foto sin esta parte de cada orilla es la
 *  «caja», y el fondo se aprende de la orilla. */
export const ORILLA_DEL_CONTRASTE = 0.1;
/** Tinta mínima en esa caja: un logotipo de trazo delgado que ocupa el 8 % de
 *  la foto deja ~1.5 % de tinta en ella. */
export const TINTA_MINIMA_DEL_CONTRASTE = 0.012;
/** La caja de lo que se distingue no pasa de esta parte de la foto. */
export const PARTE_MAXIMA_DEL_CONTRASTE = 0.4;
/** Y su tinta llena entre tanto y tanto de su caja (ni revoltijo ni bloque). */
export const LLENADO_DEL_CONTRASTE: readonly [number, number] = [0.08, 0.85];
/** Parte de la tinta que es orilla o cambio fuerte de color por dentro. */
export const ESTRUCTURA_MINIMA_DEL_CONTRASTE = 0.04;

/** 6. NADIE LO UBICÓ: se busca lo que se distingue del fondo. El fondo se
 *  aprende de la orilla de la foto (k-medias, `rescate-por-anillo.ts`) y es
 *  logotipo lo que no se le parece Y no toca la orilla. Si lo hay, se le da
 *  al pre-análisis como pista (para enderezar con soporte si lo hay); si el
 *  pre-análisis tampoco lo toma, sale el recorte de la tinta. Siempre «con
 *  reservas» y con el aviso `ubicado-por-contraste`. `null` si no hay nada
 *  encerrado que se distinga: entonces sí, «volver a tomar». */
function porContraste(
  foto: ImagenRgba,
  base: PreAnalisis,
  opciones: OpcionesDePreAnalisis,
): PreAnalisis | null {
  const o = ORILLA_DEL_CONTRASTE;
  const caja: Caja = {
    x: o * foto.width,
    y: o * foto.height,
    ancho: (1 - 2 * o) * foto.width,
    alto: (1 - 2 * o) * foto.height,
  };
  const r = rescatarPorElAnillo(foto, caja, base, {
    soloLoEncerrado: true,
    tintaMinima: TINTA_MINIMA_DEL_CONTRASTE,
  });
  const c = r?.diagnostico.logo.caja ?? null;
  if (!r || !c) return null;
  if (r.veredicto === "volver-a-tomar") return r;
  /* LO QUE SE DISTINGUE NO SIEMPRE ES UN LOGOTIPO. Medido en el banco: sobre
   * una mesa sin logotipo, los lápices sueltos se juntaban en una «caja» de
   * 974 × 480 con 3 % de tinta; una tarjeta lisa sale como un bloque lleno. Un
   * logotipo es compacto: ni ocupa media foto ni es un rectángulo macizo, y su
   * tinta llena una parte razonable de su caja. */
  const { data, width, height } = r.imagen;
  let tinta = 0;
  /* Estructura: orilla de la tinta más cambios fuertes de color DENTRO de
   * ella. Un logotipo tiene trazos o letras; una tarjeta en blanco o una
   * mancha lisa, casi nada. */
  let estructura = 0;
  const op = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < width && y < height && data[(y * width + x) * 4 + 3]! > 0;
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      if (!op(x, y)) continue;
      tinta += 1;
      if (!op(x - 1, y) || !op(x + 1, y) || !op(x, y - 1) || !op(x, y + 1)) {
        estructura += 1;
        continue;
      }
      const o = (y * width + x) * 4;
      for (const q of [o + 4, o + width * 4]) {
        const d = Math.max(
          Math.abs(data[o]! - data[q]!),
          Math.abs(data[o + 1]! - data[q + 1]!),
          Math.abs(data[o + 2]! - data[q + 2]!),
        );
        if (d > 40) {
          estructura += 1;
          break;
        }
      }
    }
  const conEstructura = estructura / Math.max(1, tinta);
  const cs = r.cajaEnSalida;
  const llena = cs ? tinta / Math.max(1, cs.ancho * cs.alto) : 0;
  const parte = (c.ancho * c.alto) / (foto.width * foto.height);
  opciones.depurar?.(
    `por contraste: caja ${Math.round(c.ancho)}×${Math.round(c.alto)} (${(parte * 100).toFixed(1)} % de la foto), tinta ${(llena * 100).toFixed(1)} % de su caja, estructura ${(conEstructura * 100).toFixed(1)} %`,
  );
  if (
    parte > PARTE_MAXIMA_DEL_CONTRASTE ||
    llena < LLENADO_DEL_CONTRASTE[0] ||
    llena > LLENADO_DEL_CONTRASTE[1] ||
    conEstructura < ESTRUCTURA_MINIMA_DEL_CONTRASTE
  )
    return null;
  const aviso = (x: PreAnalisis): PreAnalisis => ({
    ...x,
    veredicto: "con-reservas",
    confianza: Math.min(x.confianza, 0.6),
    problemas: [
      ...x.problemas.filter((p) => p.id !== "ubicado-por-la-red"),
      problema("ubicado-por-contraste"),
    ],
  });
  const conPista = preAnalizar(foto, { ...opciones, pista: c });
  const cp = conPista.diagnostico.logo.caja;
  if (encontro(conPista) && conPista.aplicado && cp && coinciden(cp, c)) return aviso(conPista);
  return aviso({
    ...r,
    hecho: [
      {
        id: "por-contraste",
        que: `Se aprendió el fondo de la orilla de la foto y se recortó lo que se distingue de él, ${Math.round(c.ancho)} × ${Math.round(c.alto)} px.`,
      },
      ...r.hecho.filter((h) => h.id !== "zona-de-la-red"),
    ],
    resumen:
      "Nadie ubicó el logotipo; se recortó lo que se distingue del fondo aprendido en la orilla de la foto.",
  });
}

function coinciden(a: Caja, b: Caja): boolean {
  return (
    iou(a, b) >= IOU_DE_ACUERDO ||
    contencion(a, b) >= CONTENCION_DE_ACUERDO ||
    contencion(b, a) >= CONTENCION_DE_ACUERDO
  );
}

const encontro = (r: PreAnalisis): boolean =>
  r.veredicto !== "volver-a-tomar" && r.diagnostico.logo.caja !== null;

function recortar(foto: ImagenRgba, v: { x: number; y: number; ancho: number; alto: number }) {
  const data = new Uint8ClampedArray(v.ancho * v.alto * 4);
  for (let y = 0; y < v.alto; y += 1) {
    const o = ((y + v.y) * foto.width + v.x) * 4;
    data.set(foto.data.subarray(o, o + v.ancho * 4), y * v.ancho * 4);
  }
  return { data, width: v.ancho, height: v.alto };
}

/** El segundo intento: la zona de la red con aire, y el diagnóstico devuelto a
 *  coordenadas de la foto entera. `null` si la ventana no tiene sentido. */
function enLaVentana(
  foto: ImagenRgba,
  caja: Caja,
  opciones: OpcionesDePreAnalisis,
): PreAnalisis | null {
  const aire = AIRE_DE_LA_VENTANA * Math.max(caja.ancho, caja.alto);
  const x = Math.max(0, Math.floor(caja.x - aire));
  const y = Math.max(0, Math.floor(caja.y - aire));
  const ancho = Math.min(foto.width, Math.ceil(caja.x + caja.ancho + aire)) - x;
  const alto = Math.min(foto.height, Math.ceil(caja.y + caja.alto + aire)) - y;
  if (ancho < 32 || alto < 32 || ancho * alto > 0.8 * foto.width * foto.height) return null;
  const r = preAnalizar(recortar(foto, { x, y, ancho, alto }), {
    ...opciones,
    pista: { ...caja, x: caja.x - x, y: caja.y - y },
    camara: {
      centro: { x: foto.width / 2 - x, y: foto.height / 2 - y },
      focal: FOCAL_DE_CELULAR * Math.max(foto.width, foto.height),
    },
  });
  const d = r.diagnostico;
  d.anchoPx = foto.width;
  d.altoPx = foto.height;
  if (d.logo.caja) {
    d.logo = {
      ...d.logo,
      caja: { ...d.logo.caja, x: d.logo.caja.x + x, y: d.logo.caja.y + y },
      parteDeLaFoto: (d.logo.caja.ancho * d.logo.caja.alto) / (foto.width * foto.height),
    };
  }
  if (d.soporte.esquinas) {
    d.soporte.esquinas = d.soporte.esquinas.map((p) => ({
      x: p.x + x,
      y: p.y + y,
    })) as unknown as Esquinas;
  }
  if (r.aplicado) {
    r.hecho.unshift({
      id: "zona-de-la-red",
      que: `El detector ubicó el logotipo en una zona de ${ancho} × ${alto} px de la foto; el pre-análisis trabajó ahí.`,
    });
  }
  // Sin recorte aplicado, lo que sigue es la foto entera, no la ventana.
  return r.aplicado ? r : { ...r, imagen: foto, cajaEnSalida: null };
}

/* UN PEDAZO NO ES EL LOGOTIPO. `coinciden` acepta que una caja caiga entera
 * dentro de la otra, y eso deja pasar al clásico cuando se queda con un
 * pedazo. Medido en ENTRENAMIENTO HERRAMIENTA LOGO: en «SUPER COOL!» (el
 * logotipo llena la foto) el clásico tomó el hueco de una O, 109 × 127 px,
 * dentro de la caja de la red de 978 × 724 (score 0.91): IoU 0.02 contra la
 * verdad. Si la caja del clásico ocupa menos de `PARTE_MINIMA_DE_LA_RED` de
 * una caja segura de la red, se prueba (1) la caja de la red como pista, (2)
 * su ventana, (3) la foto llena; se toma lo primero que se parezca de verdad
 * a la caja de la red (`IOU_DEL_ENTERO`). Si nada, se queda lo del clásico. */
function elEntero(
  foto: ImagenRgba,
  cajaBase: Caja,
  guia: Deteccion,
  base: PreAnalisis,
  opciones: OpcionesDePreAnalisis,
): { r: PreAnalisis; como: string } | null {
  const esMancha = area(cajaBase) < PARTE_DE_UNA_MANCHA * area(guia.caja);
  if (guia.score < (esMancha ? SCORE_DE_LA_MANCHA : SCORE_PARA_RESCATAR)) return null;
  if (area(cajaBase) >= PARTE_MINIMA_DE_LA_RED * area(guia.caja)) return null;
  const vale = (r: PreAnalisis | null): r is PreAnalisis => {
    const c = r?.diagnostico.logo.caja ?? null;
    return r !== null && encontro(r) && c !== null && iou(c, guia.caja) >= IOU_DEL_ENTERO;
  };
  const como = "juntó el logotipo entero, no sólo un pedazo";
  const entero = preAnalizar(foto, { ...opciones, pista: guia.caja });
  if (vale(entero)) return { r: entero, como };
  const ventana = enLaVentana(foto, guia.caja, opciones);
  if (vale(ventana)) return { r: ventana, como };
  const lleno = rescateDeLaFotoLlena(foto, guia.caja, base);
  if (vale(lleno))
    return { r: lleno, como: "vio un logotipo que llena la foto y se recortó entero" };
  return null;
}

function clasico(
  foto: ImagenRgba,
  motivo: MotivoSinRed,
  cajas: Deteccion[],
  opciones: OpcionesDePreAnalisis,
  previo?: PreAnalisis,
): Localizacion {
  const preAnalisis = previo ?? preAnalizar(foto, opciones);
  return {
    preAnalisis,
    deteccion: {
      detector: "clasico",
      score: null,
      caja: preAnalisis.diagnostico.logo.caja,
      cajas,
      motivo,
      resumen: QUE_DICE_EL_MOTIVO[motivo],
      contrato: CONTRATO_DEL_DETECTOR.version,
    },
  };
}

/* ── I12 · ENTRADA YA RECORTADA POR LA PERSONA («Marca tu logotipo») ─────
 * Con la bandera `entradaRecortada` el recuadro que marcó la persona ES la
 * caja: no corre el detector (lo salta quien llama), ni el refinado de la caja
 * ganadora, ni `elEntero`, ni `compuertaHayLogo`. El pre-análisis corre con la
 * imagen entera como pista; si elige una caja y la foto alcanza, se respeta
 * (trae luz y perspectiva). Si sólo duda de la CAJA («logo-no-encontrado» o
 * confianza baja sin ningún problema alto de la foto), no se manda a «volver
 * a tomar»: toda la imagen es el logotipo. Borrosa, oscura, quemada, reflejo
 * y logo muy chico siguen mandando. Sin la bandera nada de esto corre. */
export type OpcionesDeLocalizacion = OpcionesDePreAnalisis & {
  entradaRecortada?: boolean;
  /** I13: el recuadro de «Marca tu logotipo» en px de la FOTO COMPLETA. */
  cajaDelUsuario?: Caja;
  /** I14b: con `cajaDelUsuario`, la REGLA ESTRICTA: corre el camino de hoy
   *  (red + localizador) y sólo si su caja no coincide con el recuadro
   *  (IoU < `IOU_DETECTOR_CON_EL_RECUADRO`) el recuadro pasa a ser la caja
   *  (pista sobre la foto completa, nunca recorte como entrada). */
  guiaEstricta?: boolean;
};

/** I14b: la caja del detector se respeta si su IoU con el recuadro llega aquí. */
export const IOU_DETECTOR_CON_EL_RECUADRO = 0.5;

/* ── I13 · LA FOTO COMPLETA CON EL RECUADRO DE LA PERSONA COMO GUÍA ───────
 * I12 midió que el recuadro como ENTRADA pierde el fondo (anillo, soporte) y
 * el pre-análisis deja de separar la tinta. Aquí la foto entra completa y el
 * recuadro sólo dice DÓNDE: el localizador no busca. (1) El pre-análisis de la
 * foto entera con el recuadro (+ `MARGEN_DE_LA_CAJA_DEL_USUARIO`) como pista;
 * (2) si no, su ventana con aire (`enLaVentana`); se toma lo primero que
 * `coinciden` con el recuadro. Como la pista admite 10 % de holgura, la tinta
 * que el recuadro corta se recupera, y se declara (`recuadro-ampliado`).
 * (3) Si nada coincide, el recuadro (+ margen) se recorta y se trata como en
 * I12 (`recortadaPorLaPersona`), devuelto a coordenadas de la foto. */
export const MARGEN_DE_LA_CAJA_DEL_USUARIO = 0.05;
/** Lo hallado vale si cae casi entero (`CONTENCION_EN_EL_RECUADRO`) dentro del
 *  recuadro con `HOLGURA_DEL_RECUADRO` por orilla (lo que el recuadro cortó) y
 *  no es un pedazo (IoU ≥ `IOU_DE_ACUERDO`). `coinciden` era demasiado laxo: en
 *  val-01 tomó la tarjeta entera (el recuadro cabía en ella). */
export const HOLGURA_DEL_RECUADRO = 0.15;
export const CONTENCION_EN_EL_RECUADRO = 0.9;

function conMargen(foto: ImagenRgba, c: Caja, f: number): Caja {
  const mx = f * c.ancho, my = f * c.alto;
  const x = Math.max(0, Math.floor(c.x - mx)), y = Math.max(0, Math.floor(c.y - my));
  return {
    x,
    y,
    ancho: Math.min(foto.width, Math.ceil(c.x + c.ancho + mx)) - x,
    alto: Math.min(foto.height, Math.ceil(c.y + c.alto + my)) - y,
  };
}

function guiadaPorLaPersona(
  foto: ImagenRgba,
  recuadro: Caja,
  motivo: MotivoSinRed,
  opciones: OpcionesDePreAnalisis,
  siNadaCoincide?: () => Localizacion,
): Localizacion {
  const guia = conMargen(foto, recuadro, MARGEN_DE_LA_CAJA_DEL_USUARIO);
  const holgado = conMargen(foto, recuadro, HOLGURA_DEL_RECUADRO);
  const alRecuadro = (c: Caja) => contencion(c, holgado) >= CONTENCION_EN_EL_RECUADRO && iou(c, recuadro) >= IOU_DE_ACUERDO;
  const vale = (r: PreAnalisis | null): r is PreAnalisis => {
    const c = r?.diagnostico.logo.caja ?? null;
    return r !== null && encontro(r) && c !== null && alRecuadro(c);
  };
  let p: PreAnalisis | null = preAnalizar(foto, { ...opciones, pista: guia });
  if (!vale(p)) p = enLaVentana(foto, guia, opciones);
  if (vale(p)) {
    const refinado = refinarLaCajaGanadora(foto, p, [guia]);
    const c = refinado.diagnostico.logo.caja;
    const r = alMedioSalto(foto, guardaDeLoOscuroConGrano(c && alRecuadro(c) ? refinado : p));
    const f = r.diagnostico.logo.caja;
    const sale = f && (f.x < recuadro.x - 1 || f.y < recuadro.y - 1 || f.x + f.ancho > recuadro.x + recuadro.ancho + 1 || f.y + f.alto > recuadro.y + recuadro.alto + 1);
    if (sale) r.hecho.push({ id: "recuadro-ampliado", que: "Tu recuadro corta el logotipo: se amplió hasta el fondo." });
    return clasico(foto, motivo, [], opciones, r);
  }
  if (siNadaCoincide) return siNadaCoincide();
  // (3) Nada coincide: el recuadro es el logotipo (I12), en px de la foto.
  const ventana = recortar(foto, guia);
  const q = recortadaPorLaPersona(ventana, motivo, opciones).preAnalisis;
  const d = q.diagnostico;
  const c = d.logo.caja;
  const enFoto = c ? { ...c, x: c.x + guia.x, y: c.y + guia.y } : null;
  const s: PreAnalisis = {
    ...q,
    diagnostico: {
      ...d,
      anchoPx: foto.width,
      altoPx: foto.height,
      logo: { ...d.logo, caja: enFoto, parteDeLaFoto: enFoto ? area(enFoto) / (foto.width * foto.height) : 0 },
    },
    ...(q.aplicado || !c ? {} : { aplicado: true, cajaEnSalida: c }),
  };
  return clasico(foto, motivo, [], opciones, s);
}

function recortadaPorLaPersona(foto: ImagenRgba, motivo: MotivoSinRed, opciones: OpcionesDePreAnalisis): Localizacion {
  const toda = { x: 0, y: 0, ancho: foto.width, alto: foto.height };
  const p = preAnalizar(foto, { ...opciones, pista: toda });
  if (p.intacto && p.veredicto !== "volver-a-tomar") return clasico(foto, motivo, [], opciones, conLaCajaDelArte(p));
  if (p.veredicto !== "volver-a-tomar") return clasico(foto, motivo, [], opciones, p);
  const deLaCaja = (id: string) => id === "logo-no-encontrado";
  if (p.problemas.some((x) => x.severidad === "alto" && !deLaCaja(x.id))) return clasico(foto, motivo, [], opciones, p);
  const problemas = p.problemas.filter((x) => !deLaCaja(x.id));
  return clasico(foto, motivo, [], opciones, {
    ...p,
    diagnostico: { ...p.diagnostico, logo: { caja: toda, ladoMayorPx: Math.max(foto.width, foto.height), parteDeLaFoto: 1 } },
    veredicto: "con-reservas",
    confianza: Math.max(p.confianza, 0.5),
    hecho: [],
    problemas,
    aplicado: false,
    imagen: foto,
    cajaEnSalida: null,
    resumen: "La persona marcó el logotipo: se toma todo el recuadro.",
  });
}

/** LA ETAPA. `detecciones` = lo que devolvió la red, ya depurado y ordenado;
 *  `null` si no hubo red, con `motivo` diciendo por qué. */
export function localizarYPreAnalizar(
  foto: ImagenRgba,
  detecciones: Deteccion[] | null,
  motivo: MotivoSinRed | null,
  opciones: OpcionesDeLocalizacion = {},
): Localizacion {
  if (opciones.entradaRecortada) {
    const { entradaRecortada: _, ...resto } = opciones;
    return recortadaPorLaPersona(foto, motivo ?? "sin-red", resto);
  }
  if (opciones.cajaDelUsuario && opciones.guiaEstricta) {
    const { cajaDelUsuario, guiaEstricta: _g, ...resto } = opciones;
    const hoy = localizarYPreAnalizar(foto, detecciones, motivo, resto);
    const c = hoy.preAnalisis.diagnostico.logo.caja;
    if (c && encontro(hoy.preAnalisis) && iou(c, cajaDelUsuario) >= IOU_DETECTOR_CON_EL_RECUADRO) return hoy;
    /* Sin acuerdo: el recuadro como caja guía; si ni así aparece, lo de hoy. */
    return guiadaPorLaPersona(foto, cajaDelUsuario, motivo ?? "sin-red", resto, () => hoy);
  }
  if (opciones.cajaDelUsuario) {
    const { cajaDelUsuario, guiaEstricta: _g, ...resto } = opciones;
    return guiadaPorLaPersona(foto, cajaDelUsuario, motivo ?? "sin-red", resto);
  }
  const loc = enLaTrama(foto, localizar(foto, detecciones, motivo, opciones), detecciones ?? []);
  /* El arte intacto no se refina (no es una foto: v7 ya no lo recortaba a la
   * tinta) y DECLARA su caja (v10): la envolvente del alfa, o el lienzo entero
   * si es opaco. Hasta v9 salía «listo» con caja null y nadie podía decir qué
   * se tomó por logotipo. Con alfa la caja siempre se declara (la silueta es
   * la figura). OPACO, sólo si dentro hay figura (`porQueNoEsLogo` sobre el
   * lienzo): un lienzo liso —el PNG todo blanco de e2e/logotipo.spec.ts— no
   * declara caja y sigue como en v9, a que el trazo diga «no se encontró la
   * silueta» y ofrezca hacerlo a mano. */
  if (loc.preAnalisis.intacto && loc.preAnalisis.veredicto !== "volver-a-tomar") {
    const p = conLaCajaDelArte(loc.preAnalisis);
    const c = p.diagnostico.logo.caja;
    const score = loc.deteccion.detector === "red" ? (loc.deteccion.score ?? 0) : 0;
    if (!c || (p.intacto === "digital" && porQueNoEsLogo(foto, c, score))) return loc;
    return { ...loc, preAnalisis: compuertaHayLogo(foto, p, score) };
  }
  // Refina la caja ganadora: forma cerrada entera o caja a la tinta (rescate-forma-cerrada.ts).
  const refinado = refinarLaCajaGanadora(
    foto,
    loc.preAnalisis,
    (detecciones ?? [])
      .filter((d) => d.score >= SCORE_PARA_RESCATAR)
      .slice(0, 3)
      .map((d) => d.caja),
  );
  const guardado = guardaDeLoOscuroConGrano(refinado);
  const final = alMedioSalto(foto, guardado);
  const score = loc.deteccion.detector === "red" ? (loc.deteccion.score ?? 0) : 0;
  const juzgado = compuertaHayLogo(foto, final, score);
  /* v12: si la caja al medio salto la rechaza la compuerta (p. ej. queda
   * «renglón chico») y la de antes no, se queda la de antes: el medio salto
   * sólo afina la orilla, no decide si hay logotipo. */
  if (final !== guardado && juzgado.problemas.some((x) => x.id === "logo-no-encontrado"))
    return { ...loc, preAnalisis: compuertaHayLogo(foto, guardado, score) };
  return { ...loc, preAnalisis: juzgado };
}

/* ── v12: la orilla al medio salto (logotipos chicos) ─────────────────────
 * Diagnóstico itD (banco `baja-resolucion`, 640 × 480): a 48–64 px el
 * logotipo SÍ se ubica (el clásico lo encuentra; la red lo ve con score
 * 0.23–0.65 y caja mala, IoU 0.18–0.63), pero la caja trae 3–5 px de más por
 * lado —el halo del desenfoque y del JPEG que «tinta junto a la caja» suma—.
 * A 48 px eso son 4/48 por lado: IoU 0.63–0.78 aunque la ubicación es exacta.
 * El borde de una figura desenfocada está donde el contraste contra el fondo
 * cruza la MITAD del contraste de la figura (ancho a media altura): se recorta
 * cada orilla hasta el primer renglón/columna que lo alcanza. Sólo por debajo
 * de `LADO_MINIMO_DEL_LOGO_PX` (no hay arte que entregar a ese tamaño: sale
 * «logo-muy-chico») y a lo más `RECORTE_DEL_MEDIO_SALTO` del lado por orilla.
 * Nunca agranda la caja ni toca la foto: sólo la caja declarada. */
export const PARTE_DEL_MEDIO_SALTO = 0.5;
export const RECORTE_DEL_MEDIO_SALTO = 0.15;
export const ANILLO_DEL_MEDIO_SALTO = 3;

export function alMedioSalto(foto: ImagenRgba, p: PreAnalisis): PreAnalisis {
  const c = p.diagnostico.logo.caja;
  if (!c || p.intacto || p.diagnostico.logo.ladoMayorPx >= LADO_MINIMO_DEL_LOGO_PX) return p;
  const { width: W, height: H, data } = foto;
  const x0 = Math.max(0, Math.round(c.x)),
    y0 = Math.max(0, Math.round(c.y));
  const x1 = Math.min(W, Math.round(c.x + c.ancho)),
    y1 = Math.min(H, Math.round(c.y + c.alto));
  const cw = x1 - x0,
    ch = y1 - y0;
  if (cw < 8 || ch < 8) return p;
  // El fondo: mediana por canal del anillo de afuera.
  const anillo: number[][] = [[], [], []];
  const g = ANILLO_DEL_MEDIO_SALTO;
  for (let y = Math.max(0, y0 - g); y < Math.min(H, y1 + g); y += 1)
    for (let x = Math.max(0, x0 - g); x < Math.min(W, x1 + g); x += 1) {
      if (x >= x0 && x < x1 && y >= y0 && y < y1) continue;
      const o = (y * W + x) * 4;
      for (let k = 0; k < 3; k += 1) anillo[k]!.push(data[o + k]!);
    }
  if (anillo[0]!.length < 16) return p;
  const fondo = anillo.map((v) => v.sort((a, b) => a - b)[v.length >> 1]!);
  const d = new Float32Array(cw * ch);
  const todos: number[] = [];
  for (let y = 0; y < ch; y += 1)
    for (let x = 0; x < cw; x += 1) {
      const o = ((y + y0) * W + x + x0) * 4;
      const v = Math.hypot(
        data[o]! - fondo[0]!,
        data[o + 1]! - fondo[1]!,
        data[o + 2]! - fondo[2]!,
      );
      d[y * cw + x] = v;
      todos.push(v);
    }
  todos.sort((a, b) => a - b);
  const figura = todos[Math.floor(0.95 * (todos.length - 1))]!;
  // El anillo debe ser fondo: si su propio p90 llega al medio salto, no hay orilla que leer.
  const ruidoDelAnillo = (() => {
    const r: number[] = [];
    for (let i = 0; i < anillo[0]!.length; i += 1)
      r.push(
        Math.hypot(
          anillo[0]![i]! - fondo[0]!,
          anillo[1]![i]! - fondo[1]!,
          anillo[2]![i]! - fondo[2]!,
        ),
      );
    r.sort((a, b) => a - b);
    return r[Math.floor(0.9 * (r.length - 1))]!;
  })();
  const umbral = PARTE_DEL_MEDIO_SALTO * figura;
  if (ruidoDelAnillo >= umbral) return p;
  const fila = (y: number) => {
    let m = 0;
    for (let x = 0; x < cw; x += 1) m = Math.max(m, d[y * cw + x]!);
    return m;
  };
  const col = (x: number) => {
    let m = 0;
    for (let y = 0; y < ch; y += 1) m = Math.max(m, d[y * cw + x]!);
    return m;
  };
  const tx = Math.floor(RECORTE_DEL_MEDIO_SALTO * cw),
    ty = Math.floor(RECORTE_DEL_MEDIO_SALTO * ch);
  let a = 0,
    b = ch - 1,
    l = 0,
    r = cw - 1;
  while (a < ty && fila(a) < umbral) a += 1;
  while (b > ch - 1 - ty && fila(b) < umbral) b -= 1;
  while (l < tx && col(l) < umbral) l += 1;
  while (r > cw - 1 - tx && col(r) < umbral) r -= 1;
  if (a === 0 && b === ch - 1 && l === 0 && r === cw - 1) return p;
  const nueva: Caja = { x: x0 + l, y: y0 + a, ancho: r - l + 1, alto: b - a + 1 };
  // La caja del recorte se mueve igual (misma escala), para que caja ↔ recorte sigan casados.
  const s = p.cajaEnSalida;
  const kx = s ? s.ancho / c.ancho : 1,
    ky = s ? s.alto / c.alto : 1;
  const enSalida = s
    ? {
        x: s.x + (nueva.x - c.x) * kx,
        y: s.y + (nueva.y - c.y) * ky,
        ancho: nueva.ancho * kx,
        alto: nueva.alto * ky,
      }
    : s;
  return {
    ...p,
    cajaEnSalida: enSalida,
    diagnostico: {
      ...p.diagnostico,
      logo: {
        caja: nueva,
        ladoMayorPx: Math.max(nueva.ancho, nueva.alto),
        parteDeLaFoto: (nueva.ancho * nueva.alto) / (W * H),
      },
    },
  };
}

/** Alfa desde la que un píxel del arte con transparencia es tinta y entra a
 *  la caja del arte (la mitad: el antialias de la orilla cae a ambos lados). */
export const ALFA_DE_LA_SILUETA = 128;

/** La caja del arte que se dejó intacto: la envolvente de los píxeles con alfa
 *  ≥ `ALFA_DE_LA_SILUETA` si trae alfa, o el lienzo entero si es opaco. La
 *  imagen de salida ES la foto, así que `cajaEnSalida` es la misma caja. */
export function conLaCajaDelArte(p: PreAnalisis): PreAnalisis {
  const { width: W, height: H, data } = p.imagen;
  let x0 = 0,
    y0 = 0,
    x1 = W - 1,
    y1 = H - 1;
  if (p.intacto === "alfa") {
    x0 = W;
    y0 = H;
    x1 = -1;
    y1 = -1;
    for (let y = 0; y < H; y += 1)
      for (let x = 0; x < W; x += 1)
        if (data[(y * W + x) * 4 + 3]! >= ALFA_DE_LA_SILUETA) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
    if (x1 < 0) return p; // todo transparente: no hay caja que declarar
  }
  const caja: Caja = { x: x0, y: y0, ancho: x1 - x0 + 1, alto: y1 - y0 + 1 };
  return {
    ...p,
    diagnostico: {
      ...p.diagnostico,
      logo: {
        caja,
        ladoMayorPx: Math.max(caja.ancho, caja.alto),
        parteDeLaFoto: (caja.ancho * caja.alto) / (W * H),
      },
    },
    cajaEnSalida: caja,
  };
}

/* ── LA TRAMA DE LA TELA NO ES EL LOGOTIPO (lógica v4) ───────────────────
 *
 * EL CASO (laboratorio, iteración 6, calibración): en prenda bordada y
 * estampada sobre tela tejida, el clásico elige por contraste local, y la
 * trama (grano σ > `RUIDO_QUE_ENGANA_EN_LO_OSCURO`) tiene contraste en todas
 * partes: su caja cae en la tela o abarca la prenda (IoU 0–0.35 en 13 de 13
 * casos diagnosticados), mientras la red, aun con poco score (0.26–0.81), ya
 * apuntaba al logotipo (IoU 0.27–0.57). Con trama, cuando la caja elegida no
 * coincide con una caja de la red (`IOU_DE_LA_TRAMA`), se aprende la tela del
 * anillo alrededor de esa caja (`rescate-por-anillo.ts`: la trama es el fondo,
 * por periódica que sea) y se recorta la tinta de color distinto. Sólo cajas
 * de la red con score ≥ `SCORE_EN_LA_TRAMA` y de menos de
 * `PARTE_MAXIMA_DEL_CONTRASTE` de la foto (la caja que toma la prenda entera
 * no sirve de ancla). Sin trama (val-03, bordado real) no corre. La guarda de
 * lo oscuro con grano sigue después: sale «volver a tomar», pero con la caja
 * en el logotipo. */
export const SCORE_EN_LA_TRAMA = 0.25;
export const IOU_DE_LA_TRAMA = 0.5;
function enLaTrama(foto: ImagenRgba, loc: Localizacion, detecciones: Deteccion[]): Localizacion {
  const p = loc.preAnalisis;
  if (!(p.diagnostico.ruido > RUIDO_QUE_ENGANA_EN_LO_OSCURO)) return loc;
  const c = p.diagnostico.logo.caja;
  const anclas = detecciones
    .filter((d) => d.score >= SCORE_EN_LA_TRAMA)
    .filter((d) => area(d.caja) <= PARTE_MAXIMA_DEL_CONTRASTE * foto.width * foto.height)
    .slice(0, 3);
  if (c && anclas.some((d) => iou(c, d.caja) >= IOU_DE_LA_TRAMA)) return loc;
  for (const guia of anclas) {
    const r = rescatarPorElAnillo(foto, guia.caja, p);
    const cr = r?.diagnostico.logo.caja ?? null;
    if (!r || !cr || r.veredicto === "volver-a-tomar" || !coinciden(cr, guia.caja)) continue;
    return {
      preAnalisis: {
        ...r,
        hecho: [
          {
            id: "en-la-trama",
            que: "La trama de la tela se leía como contraste en todas partes; se aprendió la tela alrededor de la zona del detector y se recortó la tinta de otro color.",
          },
          ...r.hecho,
        ],
      },
      deteccion: {
        ...loc.deteccion,
        detector: "red",
        score: guia.score,
        caja: guia.caja,
        motivo: null,
        resumen: `El detector de logotipos ubicó el logotipo sobre la trama de la tela (score ${guia.score.toFixed(2)}).`,
      },
    };
  }
  return loc;
}

/* ── LA COMPUERTA DE «¿HAY LOGO?» ────────────────────────────────────────
 *
 * EL CASO (laboratorio, banco de calibración, base-main): de 28 fotos SIN
 * logotipo, el pipeline inventó uno en 19. Dos señales lo dejaban pasar:
 *   1. SUPERFICIE LISA: la red con poca seguridad (0.31–0.39) encuadra la
 *      hoja, la pantalla o la tela entera (51–77 % de la foto) y el
 *      pre-análisis la confirma porque la hoja SÍ tiene orilla. Por dentro no
 *      hay nada: del 3 % al 97 % de la luminancia del interior (10 % de margen)
 *      caben 3–21 niveles. El logotipo real más plano con caja grande
 *      (≥ `PARTE_DE_LA_FOTO_PARA_LISA` de la foto) tiene 26 (estampado de
 *      noche); los de 10–24 son cajas diminutas, y a esas no se aplica.
 *   2. RENGLÓN DE TEXTO CHICO: el clásico (o la red a 0.33) toma una línea
 *      de 14–20 px («Lavar a mano agua fría»): alto < 4 % del lado corto de la
 *      foto y 3.5 veces o más ancho que alto. Ningún logotipo real con caja
 *      correcta tiene esa forma en el banco (el único que cae, var-02-borrosa-1,
 *      ya tenía la caja equivocada: IoU 0). La red segura
 *      (≥ `SCORE_PARA_RESCATAR`) lo salva: un logotipo-palabra lejano sí existe.
 * NO DISTINGUE (declarado): texturas de tela o prenda (nada-02, -09, -27)
 * tienen tanto rango de luz como un bordado de noche; siguen pasando.
 * Lo que se rechaza se dice en el mostrador: «No encontré un logotipo en esta
 * foto», nunca en silencio. */
export const PARTE_DE_LA_FOTO_PARA_LISA = 0.05;
export const MARGEN_DEL_INTERIOR = 0.1;
export const RANGO_MINIMO_DE_LUZ = 24;
export const ALTO_DE_RENGLON_CHICO = 0.04;
export const ALARGAMIENTO_DE_RENGLON = 3.5;

function rangoDeLuzInterior(foto: ImagenRgba, c: Caja): number {
  const W = foto.width,
    H = foto.height;
  const x0 = Math.max(0, Math.round(c.x + MARGEN_DEL_INTERIOR * c.ancho));
  const x1 = Math.min(W, Math.round(c.x + (1 - MARGEN_DEL_INTERIOR) * c.ancho));
  const y0 = Math.max(0, Math.round(c.y + MARGEN_DEL_INTERIOR * c.alto));
  const y1 = Math.min(H, Math.round(c.y + (1 - MARGEN_DEL_INTERIOR) * c.alto));
  const hist = new Uint32Array(256);
  let n = 0;
  for (let y = y0; y < y1; y += 1)
    for (let x = x0; x < x1; x += 1) {
      const i = (y * W + x) * 4;
      const d = foto.data;
      hist[Math.round(0.299 * d[i]! + 0.587 * d[i + 1]! + 0.114 * d[i + 2]!)]! += 1;
      n += 1;
    }
  if (!n) return 0;
  const q = (p: number) => {
    const meta = Math.floor(p * n);
    let s = 0;
    for (let v = 0; v < 256; v += 1) if ((s += hist[v]!) > meta) return v;
    return 255;
  };
  return q(0.97) - q(0.03);
}

/** `null` si la caja pasa; si no, por qué no es un logotipo. */
export function porQueNoEsLogo(foto: ImagenRgba, c: Caja, scoreDeLaRed: number): string | null {
  const lado = Math.min(foto.width, foto.height);
  if (
    c.alto < ALTO_DE_RENGLON_CHICO * lado &&
    c.ancho >= ALARGAMIENTO_DE_RENGLON * c.alto &&
    scoreDeLaRed < SCORE_PARA_RESCATAR
  )
    return "lo único que se ve es un renglón de texto chico";
  /* CON ALFA, LA SILUETA ES LA FIGURA (v10, iteración 8). La prueba de luz lee
   * sólo RGB: un círculo de un color recortado con transparencia mide rango 0
   * por dentro y salía «superficie lisa» (sangre-circulo-alfa). Una superficie
   * fotografiada no trae alfa; el arte que sí (`traeAlfa`, el mismo umbral con
   * que el pre-análisis lo deja sin tocar) ya lo recortó alguien contra lo
   * transparente: su forma es el logotipo aunque sea de un solo color. */
  if (
    !traeAlfa(foto) &&
    (c.ancho * c.alto) / (foto.width * foto.height) >= PARTE_DE_LA_FOTO_PARA_LISA &&
    rangoDeLuzInterior(foto, c) < RANGO_MINIMO_DE_LUZ
  )
    return "lo que se encuadró es una superficie lisa, sin figura adentro";
  return null;
}

export function compuertaHayLogo(
  foto: ImagenRgba,
  p: PreAnalisis,
  scoreDeLaRed: number,
): PreAnalisis {
  const c = p.diagnostico.logo.caja;
  if (!c) return p;
  const motivo = porQueNoEsLogo(foto, c, scoreDeLaRed);
  if (!motivo) return p;
  return {
    ...p,
    diagnostico: { ...p.diagnostico, logo: { ...p.diagnostico.logo, caja: null } },
    veredicto: "volver-a-tomar",
    confianza: 0,
    hecho: [],
    aplicado: false,
    imagen: foto,
    cajaEnSalida: null,
    problemas: [
      {
        ...problema("logo-no-encontrado"),
        que: `No encontré un logotipo en esta foto: ${motivo}.`,
      },
    ],
    resumen: `No encontré un logotipo en esta foto: ${motivo}.`,
  };
}

/* LO OSCURO CON GRANO NO SE ENTREGA COMO BUENO. Medido en el banco duro (30) y
 * en el subconjunto de regresión (30): las 3 fotos «poca luz + ruido» salían
 * `listo` con el recorte EQUIVOCADO (IoU contra la verdad 0.35–0.66): el grano
 * se lee como orilla nítida (σ del borde 0.56–0.58) y el localizador se pega a
 * él. Ni la caja de la red las separa (IoU recorte↔red 0.15–0.35 también en
 * fotos buenas). Lo que sí las separa es el grano medido: σ 2.3–8.7 en las 3
 * contra ≤ 0.58 en las 13 fotos oscuras que salen bien (y 0.2 en la foto real
 * de Kingston, que además no es oscura). El umbral queda en medio, con margen
 * ×2.6 sobre las buenas y ×1.5 bajo las malas. Un recorte equivocado
 * presentado como bueno es peor que pedir otra: «volver a tomar», y la
 * reconstrucción por IA la toma de ahí. */
export const RUIDO_QUE_ENGANA_EN_LO_OSCURO = 1.5;
/** Lo mismo que el pre-análisis llama `oscura` (p98 < 120 o media < 55). */
const esOscura = (p: PreAnalisis): boolean =>
  p.diagnostico.exposicion.p98 < 120 || p.diagnostico.exposicion.media < 55;

export function guardaDeLoOscuroConGrano(p: PreAnalisis): PreAnalisis {
  if (p.veredicto === "volver-a-tomar" || !p.diagnostico.logo.caja) return p;
  if (!esOscura(p) || !(p.diagnostico.ruido > RUIDO_QUE_ENGANA_EN_LO_OSCURO)) return p;
  return {
    ...p,
    veredicto: "volver-a-tomar",
    confianza: Math.min(p.confianza, 0.3),
    problemas: [...p.problemas, problema("oscura-con-grano")],
  };
}

function localizar(
  foto: ImagenRgba,
  detecciones: Deteccion[] | null,
  motivo: MotivoSinRed | null,
  opciones: OpcionesDePreAnalisis,
): Localizacion {
  const cajas = detecciones ?? [];
  const guias = cajas.filter((d) => d.score >= SCORE_PARA_GUIAR);
  if (!detecciones || guias.length === 0) {
    const sinRed = clasico(
      foto,
      detecciones ? "sin-detecciones" : (motivo ?? "sin-red"),
      cajas,
      opciones,
    );
    const p = sinRed.preAnalisis;
    if (
      !p.problemas.every((x) => x.id === "logo-no-encontrado") ||
      p.veredicto !== "volver-a-tomar"
    )
      return sinRed;
    const r = porContraste(foto, p, opciones);
    return r
      ? {
          ...sinRed,
          preAnalisis: r,
          deteccion: { ...sinRed.deteccion, caja: r.diagnostico.logo.caja },
        }
      : sinRed;
  }

  const conRed = (preAnalisis: PreAnalisis, guia: Deteccion, como: string): Localizacion => ({
    preAnalisis,
    deteccion: {
      detector: "red",
      score: guia.score,
      caja: guia.caja,
      cajas,
      motivo: null,
      resumen: `El detector de logotipos ${como} (score ${guia.score.toFixed(2)}${
        cajas.length > 1 ? `, ${cajas.length} cajas propuestas` : ""
      }).`,
      contrato: CONTRATO_DEL_DETECTOR.version,
    },
  });

  // 2. El pre-análisis de siempre, primero.
  const base = preAnalizar(foto, opciones);
  /* LO QUE NO ES FOTO NO LO RECORTA LA RED (v10, iteración 8). Si el
   * pre-análisis dejó el arte sin tocar a propósito (alfa o digital plano), la
   * red no lo reabre: sus cajas caen DENTRO del arte a sangre —el disco de la
   * estrella, el círculo de la placa, la pastilla dorada de la banda— y los
   * rescates las tomaban por el logotipo (sangre-estrella-alfa 140 × 140 de
   * 400 × 380; banda-con-barras, la pastilla lisa, rechazada). El arte entero es
   * el logotipo: es lo que el ERP guarda (07-formato-del-arte: margen 0). */
  if (base.intacto && base.veredicto !== "volver-a-tomar")
    return conRed(
      base,
      guias[0]!,
      "vio el arte, pero viene intacto (no es una foto): no se recortó",
    );
  const cajaBase = base.diagnostico.logo.caja;
  if (encontro(base) && cajaBase) {
    const confirma = guias.find((g) => coinciden(cajaBase, g.caja));
    if (!confirma) return clasico(foto, "desacuerdo", cajas, opciones, base);
    /* AL REVÉS DEL PEDAZO: la caja de la red cae dentro de una del clásico
     * que la triplica o más (media mochila en la foto 03). Si la tela es
     * oscura, se junta la tinta alrededor de la caja de la red y se endereza
     * por su eje (`rescateGiradoEnTela`). Se toma si su caja sigue cubriendo
     * la mayor parte de la de la red y es mucho menor que la del clásico. */
    if (area(cajaBase) > 3 * area(confirma.caja)) {
      const t = rescateGiradoEnTela(foto, confirma.caja, base);
      const ct = t?.diagnostico.logo.caja ?? null;
      if (t && ct && contencion(confirma.caja, ct) >= 0.6 && area(ct) < area(cajaBase) / 2)
        return conRed(t, confirma, "juntó la tinta del bordado alrededor de su caja y la enderezó");
    }
    /* VARIOS LOGOTIPOS: si el clásico eligió uno que la red ve con menos score,
     * se le pide el de más score. Sólo se toma si el pre-análisis lo confirma
     * ahí mismo; si no, se queda el que el clásico ya había encontrado. */
    const mejor = guias[0]!;
    if (confirma !== mejor) {
      const otro = preAnalizar(foto, { ...opciones, pista: mejor.caja });
      const co = otro.diagnostico.logo.caja;
      if (encontro(otro) && co && coinciden(co, mejor.caja)) {
        return conRed(otro, mejor, "vio varios logotipos y se tomó el de más confianza");
      }
    }
    /* UN PEDAZO NO ES EL LOGOTIPO. `coinciden` acepta que una caja caiga
     * entera dentro de la otra, y eso deja pasar al clásico cuando se queda
     * con un pedazo. Medido en ENTRENAMIENTO HERRAMIENTA LOGO: en «SUPER
     * COOL!» (el logotipo llena la foto) el clásico tomó el hueco de una O,
     * 109 × 127 px, dentro de la caja de la red de 978 × 724 (score 0.91):
     * IoU 0.02 contra la verdad. En la bolsa Svetia tomó sólo la palabra
     * dentro del círculo (score 0.95). Si la caja del clásico ocupa menos de
     * `PARTE_MINIMA_DE_LA_RED` de una caja segura de la red, se le da la de la
     * red como pista y se toma lo que salga si se parece más a ella. */
    const entero = elEntero(foto, cajaBase, confirma, base, opciones);
    if (entero) return conRed(entero.r, confirma, entero.como);
    /* Pedazos del logotipo fuera del recorte: la caja de la red los junta, si
     * el pre-análisis con esa pista los toma sin dejar ninguno afuera. */
    if (base.problemas.some((p) => p.id === "otras-figuras")) {
      const junto = preAnalizar(foto, { ...opciones, pista: confirma.caja });
      const cj = junto.diagnostico.logo.caja;
      if (
        encontro(junto) &&
        cj &&
        !junto.problemas.some((p) => p.id === "otras-figuras") &&
        iou(cj, confirma.caja) > iou(cajaBase, confirma.caja)
      ) {
        return conRed(junto, confirma, "juntó en un solo recorte los pedazos del logotipo");
      }
    }
    return conRed(base, confirma, "confirmó dónde está el logotipo");
  }

  // 3. Ubicado pero la foto no alcanza: se queda así.
  const soloNoLoEncontro = base.problemas.every((p) => p.id === "logo-no-encontrado");
  if (!soloNoLoEncontro) {
    const confirma = cajaBase ? guias.find((g) => coinciden(cajaBase, g.caja)) : undefined;
    /* «No alcanza» por un PEDAZO no es de la foto: el hueco de una O sale
     * «logo-chico» aunque el logotipo llene la foto. OJO: en las variaciones
     * de «SUPER COOL!» que siguen saliendo «volver a tomar» esto todavía no
     * alcanza (4/10); la causa no está aislada. */
    const entero = confirma && cajaBase ? elEntero(foto, cajaBase, confirma, base, opciones) : null;
    if (confirma && entero) return conRed(entero.r, confirma, entero.como);
    return confirma
      ? conRed(base, confirma, "vio el logotipo, pero la foto no alcanza")
      : clasico(foto, "desacuerdo", cajas, opciones, base);
  }

  // 4. El clásico no lo encontró: cada caja segura de la red, como pista.
  const rescatado = (r: PreAnalisis | null, guia: Deteccion): r is PreAnalisis => {
    const c = r?.diagnostico.logo.caja ?? null;
    return (
      r !== null &&
      encontro(r) &&
      r.aplicado &&
      r.confianza >= CONFIANZA_PARA_RESCATAR &&
      c !== null &&
      coinciden(c, guia.caja)
    );
  };
  const conAviso = (r: PreAnalisis): PreAnalisis => ({
    ...r,
    veredicto: "con-reservas",
    problemas: [...r.problemas, problema("ubicado-por-la-red")],
  });
  for (const guia of guias.filter((g) => g.score >= SCORE_PARA_RESCATAR).slice(0, 3)) {
    const entera = preAnalizar(foto, { ...opciones, pista: guia.caja });
    if (rescatado(entera, guia)) {
      return conRed(
        conAviso(entera),
        guia,
        "ubicó el logotipo que el localizador clásico no encontró",
      );
    }
    const ventana = enLaVentana(foto, guia.caja, opciones);
    if (rescatado(ventana, guia)) {
      return conRed(
        conAviso(ventana),
        guia,
        "ubicó el logotipo que el localizador clásico no encontró",
      );
    }
  }

  /* 4b. EL FONDO ES UNA TEXTURA (ladrillo, mezclilla gruesa): el clásico no
   *     puede aislar nada, ni con pista. Se aprende el fondo del anillo que
   *     rodea la caja de la red y se recorta la TINTA que no se le parece.
   *     Ver `rescate-por-anillo.ts`: se niega si la tinta no está encerrada
   *     o no coincide con la caja. */
  for (const guia of guias.filter((g) => g.score >= SCORE_PARA_RESCATAR).slice(0, 3)) {
    const r = rescatarPorElAnillo(foto, guia.caja, base);
    const c = r?.diagnostico.logo.caja ?? null;
    if (!r || !c || !coinciden(c, guia.caja)) continue;
    return conRed(
      r,
      guia,
      r.aplicado
        ? "ubicó el logotipo sobre una textura que el localizador clásico no puede separar"
        : "vio el logotipo, pero la foto no alcanza",
    );
  }

  /* 4c. EL LOGOTIPO LLENA LA FOTO y el clásico no vio nada (ni un pedazo):
   *     medido en «SUPER COOL!» girado 2–4° y reescalado, el clásico da
   *     «no encontrado» y el anillo no existe. Mismo rescate que en el paso 2. */
  for (const guia of guias.filter((g) => g.score >= SCORE_PARA_RESCATAR).slice(0, 3)) {
    const r = rescateDeLaFotoLlena(foto, guia.caja, base);
    const c = r?.diagnostico.logo.caja ?? null;
    if (r && c && iou(c, guia.caja) >= IOU_DEL_ENTERO)
      return conRed(r, guia, "vio un logotipo que llena la foto y se recortó entero");
  }

  // 5. Nadie lo confirma: se busca por contraste; si tampoco, «volver a tomar».
  const r = porContraste(foto, base, opciones);
  const final = clasico(foto, "desacuerdo", cajas, opciones, r ?? base);
  return final;
}

/* ── EL BORDADO GIRADO SOBRE TELA OSCURA ─────────────────────────────────
 *
 * EL CASO (ENTRENAMIENTO HERRAMIENTA LOGO, foto 03): Kinenergy bordado en una
 * mochila negra, girado ~75°. El clásico toma media mochila (1175 × 1150 px) y
 * la red, con poca seguridad (0.31), la caja del triángulo y «ENERGY». Como la
 * caja de la red cae DENTRO de la del clásico, `coinciden` los daba por
 * acuerdo. El rescate por el anillo separa bien la tinta, pero se queda con
 * lo que la red encuadró: deja fuera «KIN» y el renglón blanco de abajo. Y
 * el enderezado del pre-análisis se detiene en ±30°.
 *
 * CÓMO: (1) el fondo es la mediana de un anillo ancho alrededor de la caja de
 * la red, y es tinta lo que se aleja de él; (2) la caja CRECE uniendo las
 * piezas de tinta que quedan a menos de `ALCANCE_DE_UNION` del lado mayor de
 * lo ya unido, y se niega si lo unido llega a la orilla de la ventana (eso ya
 * es escena, no bordado); (3) la orientación sale de los momentos de la tinta
 * (eje mayor, como el rectángulo mínimo) y sólo se usa si la tinta es
 * alargada; (4) de los dos sentidos del eje, se toma el que deja el símbolo
 * de color ANTES o ENCIMA del texto. Si no se distinguen, se declara
 * la duda en la bitácora y baja la confianza. */
export const ALCANCE_DE_UNION = 0.12;
export const DISTANCIA_DE_TINTA_EN_TELA = 70;
/** Medido en 03: la tinta sin color (el texto) da ×1.63. */
export const ALARGAMIENTO_PARA_GIRAR = 1.5;
export const PIEZA_MINIMA_EN_TELA = 12;
export const FRANJA_TENUE = 0.08;
/** Medido en 03: con 40, IoU 0.85 y cobertura 0.95 (crece por el lado que no
 *  falta); con 60, igual que sin orla (0.90 / 0.92). Queda en 60 hasta medir
 *  la orla por lado; NO resuelve todavía la cobertura de 03. */
export const DISTANCIA_TENUE = 60;
/** En fracción del largo de la fila/columna: con 3 puntos fijos la textura
 *  de la tela empujaba la orilla hasta el tope (IoU 0.73 en 03). */
export const PUNTOS_TENUES = 0.03;

export function rescateGiradoEnTela(
  foto: ImagenRgba,
  caja: Caja,
  base: PreAnalisis,
): PreAnalisis | null {
  const { width: W, height: H, data } = foto;
  const lado = Math.max(caja.ancho, caja.alto);
  const aire = 0.7 * lado;
  const vx = Math.max(0, Math.floor(caja.x - aire));
  const vy = Math.max(0, Math.floor(caja.y - aire));
  const vw = Math.min(W, Math.ceil(caja.x + caja.ancho + aire)) - vx;
  const vh = Math.min(H, Math.ceil(caja.y + caja.alto + aire)) - vy;
  // 1. Fondo: mediana del anillo (la ventana menos la caja de la red con holgura).
  const h = 0.25 * lado;
  const anillo: number[][] = [];
  for (let y = vy; y < vy + vh; y += 2)
    for (let x = vx; x < vx + vw; x += 2) {
      if (
        x > caja.x - h &&
        x < caja.x + caja.ancho + h &&
        y > caja.y - h &&
        y < caja.y + caja.alto + h
      )
        continue;
      const o = (y * W + x) * 4;
      anillo.push([data[o]!, data[o + 1]!, data[o + 2]!]);
    }
  if (anillo.length < 1000) return null;
  const fondo = [0, 1, 2].map((c) => {
    const v = anillo.map((p) => p[c]!).sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)]!;
  });
  // Tela OSCURA: es el caso medido. Sobre fondo claro este rescate no se usa.
  if (0.299 * fondo[0]! + 0.587 * fondo[1]! + 0.114 * fondo[2]! > 90) return null;
  const N = vw * vh;
  const tinta = new Uint8Array(N);
  for (let y = 0; y < vh; y += 1)
    for (let x = 0; x < vw; x += 1) {
      const o = ((y + vy) * W + x + vx) * 4;
      if (
        Math.hypot(data[o]! - fondo[0]!, data[o + 1]! - fondo[1]!, data[o + 2]! - fondo[2]!) >
        DISTANCIA_DE_TINTA_EN_TELA
      )
        tinta[y * vw + x] = 1;
    }
  // Piezas conexas (4-vecinos).
  const pieza = new Int32Array(N).fill(-1);
  const info: { area: number; x0: number; y0: number; x1: number; y1: number }[] = [];
  const pila: number[] = [];
  for (let s = 0; s < N; s += 1) {
    if (!tinta[s] || pieza[s] !== -1) continue;
    const f = { area: 0, x0: vw, y0: vh, x1: -1, y1: -1 };
    const id = info.length;
    pieza[s] = id;
    pila.push(s);
    while (pila.length) {
      const p = pila.pop()!;
      const x = p % vw;
      const y = (p - x) / vw;
      f.area += 1;
      if (x < f.x0) f.x0 = x;
      if (x > f.x1) f.x1 = x;
      if (y < f.y0) f.y0 = y;
      if (y > f.y1) f.y1 = y;
      const vecinos = [x > 0 ? p - 1 : -1, x < vw - 1 ? p + 1 : -1, p - vw, p + vw];
      for (const q of vecinos) {
        if (q < 0 || q >= N) continue;
        if (tinta[q] && pieza[q] === -1) {
          pieza[q] = id;
          pila.push(q);
        }
      }
    }
    info.push(f);
  }
  // 2. Semilla: piezas cuyo centro cae en la caja de la red; luego, crecer.
  const cx0 = caja.x - vx;
  const cy0 = caja.y - vy;
  const cx1 = cx0 + caja.ancho;
  const cy1 = cy0 + caja.alto;
  const unidas = new Set<number>();
  info.forEach((f, i) => {
    if (f.area < PIEZA_MINIMA_EN_TELA) return;
    const mx = (f.x0 + f.x1) / 2;
    const my = (f.y0 + f.y1) / 2;
    if (mx >= cx0 && mx <= cx1 && my >= cy0 && my <= cy1) unidas.add(i);
  });
  if (unidas.size === 0) return null;
  let b = { x0: vw, y0: vh, x1: -1, y1: -1 };
  const recalcular = () => {
    b = { x0: vw, y0: vh, x1: -1, y1: -1 };
    for (const i of unidas) {
      const f = info[i]!;
      b = {
        x0: Math.min(b.x0, f.x0),
        y0: Math.min(b.y0, f.y0),
        x1: Math.max(b.x1, f.x1),
        y1: Math.max(b.y1, f.y1),
      };
    }
  };
  recalcular();
  for (let vuelta = 0; vuelta < 6; vuelta += 1) {
    const alcance = ALCANCE_DE_UNION * Math.max(b.x1 - b.x0, b.y1 - b.y0);
    let crecio = false;
    info.forEach((f, i) => {
      if (unidas.has(i) || f.area < PIEZA_MINIMA_EN_TELA) return;
      const dx = Math.max(0, b.x0 - f.x1, f.x0 - b.x1);
      const dy = Math.max(0, b.y0 - f.y1, f.y0 - b.y1);
      if (Math.hypot(dx, dy) <= alcance) {
        unidas.add(i);
        crecio = true;
      }
    });
    if (!crecio) break;
    recalcular();
    if (b.x0 <= 0 || b.y0 <= 0 || b.x1 >= vw - 1 || b.y1 >= vh - 1) return null;
  }
  /* 2b. LA ORLA TENUE. El hilo gris claro de «CONSULTORÍA · INGENIERÍA» y
   *     la orilla de «KIN» quedan bajo `DISTANCIA_DE_TINTA_EN_TELA` (medido en
   *     03: cobertura 0.92, faltaban ~16 px arriba y ~12 a la derecha). Bajar
   *     el umbral para todo hace que la unión se coma la tela (con 55 y 45 lo
   *     unido llegó a la orilla y el rescate se negó). Así que sólo en una
   *     franja de `FRANJA_TENUE` alrededor de lo ya unido, cada orilla se
   *     empuja hacia afuera mientras la fila/columna vecina tenga al menos
   *     `PUNTOS_TENUES` de su largo en puntos a más de `DISTANCIA_TENUE` del fondo, y se
   *     detiene en el primer hueco de 3. */
  const lb = Math.max(b.x1 - b.x0, b.y1 - b.y0);
  const franja = Math.round(FRANJA_TENUE * lb);
  /* El fondo de la franja se mide EN la franja: junto al bordado la tela
   * es más clara que en el anillo lejano (con la mediana del anillo, toda la
   * franja salía «tenue» y la caja crecía hasta el tope: IoU 0.73). */
  const lum = (x: number, y: number) => {
    const o = ((y + vy) * W + x + vx) * 4;
    return 0.299 * data[o]! + 0.587 * data[o + 1]! + 0.114 * data[o + 2]!;
  };
  const enFranja: number[] = [];
  for (let y = Math.max(0, b.y0 - franja); y <= Math.min(vh - 1, b.y1 + franja); y += 2)
    for (let x = Math.max(0, b.x0 - franja); x <= Math.min(vw - 1, b.x1 + franja); x += 2)
      if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) enFranja.push(lum(x, y));
  enFranja.sort((a, c) => a - c);
  const fondoDeFranja = enFranja[Math.floor(enFranja.length / 2)] ?? 0;
  const tenue = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < vw && y < vh && lum(x, y) > fondoDeFranja + DISTANCIA_TENUE;
  const empujar = (lado: "x0" | "x1" | "y0" | "y1") => {
    const paso = lado === "x0" || lado === "y0" ? -1 : 1;
    const inicio = b[lado];
    let ultimo = inicio;
    let hueco = 0;
    for (let k = 1; k <= franja && hueco < 3; k += 1) {
      const v = inicio + paso * k;
      let cuenta = 0;
      if (lado === "x0" || lado === "x1") {
        for (let y = b.y0; y <= b.y1; y += 1) if (tenue(v, y)) cuenta += 1;
      } else {
        for (let x = b.x0; x <= b.x1; x += 1) if (tenue(x, v)) cuenta += 1;
      }
      const largo = lado === "x0" || lado === "x1" ? b.y1 - b.y0 + 1 : b.x1 - b.x0 + 1;
      if (cuenta >= Math.max(3, PUNTOS_TENUES * largo)) {
        ultimo = v;
        hueco = 0;
      } else hueco += 1;
    }
    return ultimo;
  };
  const antes = { ...b };
  const nuevo = { x0: empujar("x0"), y0: empujar("y0"), x1: empujar("x1"), y1: empujar("y1") };
  b = {
    x0: Math.max(0, nuevo.x0),
    y0: Math.max(0, nuevo.y0),
    x1: Math.min(vw - 1, nuevo.x1),
    y1: Math.min(vh - 1, nuevo.y1),
  };
  const enOrla = (x: number, y: number) =>
    (x < antes.x0 || x > antes.x1 || y < antes.y0 || y > antes.y1) && tenue(x, y);
  // 3. Orientación por los momentos de la tinta unida.
  let n = 0;
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  let cn = 0;
  let csx = 0;
  let csy = 0; // la tinta de COLOR (saturada): el símbolo
  let todo = 0;
  let tsx = 0;
  let tsy = 0;
  for (let y = b.y0; y <= b.y1; y += 1)
    for (let x = b.x0; x <= b.x1; x += 1) {
      const p = y * vw + x;
      if (!tinta[p] || !unidas.has(pieza[p]!)) continue;
      todo += 1;
      tsx += x;
      tsy += y;
      const o = ((y + vy) * W + x + vx) * 4;
      const ma = Math.max(data[o]!, data[o + 1]!, data[o + 2]!);
      const mi = Math.min(data[o]!, data[o + 1]!, data[o + 2]!);
      if (ma - mi > 0.45 * ma && ma > 80) {
        cn += 1;
        csx += x;
        csy += y;
        continue;
      }
      /* El EJE se mide sobre la tinta sin color (el texto): el símbolo es
       * compacto y, junto con el texto, da una mancha casi redonda. Medido en
       * 03: con toda la tinta, eje a 94° y alargamiento 1.37 (no se giraba). */
      n += 1;
      sx += x;
      sy += y;
      sxx += x * x;
      syy += y * y;
      sxy += x * y;
    }
  if (n < 200) return null;
  const mx = sx / n;
  const my = sy / n;
  const a = sxx / n - mx * mx;
  const c = syy / n - my * my;
  const bxy = sxy / n - mx * my;
  const tr = a + c;
  const det = a * c - bxy * bxy;
  const raiz = Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
  const l1 = tr / 2 + raiz;
  const l2 = tr / 2 - raiz;
  const alarg = Math.sqrt(l1 / Math.max(1e-6, l2));
  let theta = (0.5 * Math.atan2(2 * bxy, a - c) * 180) / Math.PI; // eje mayor, y hacia abajo
  // 4. Sentido: el símbolo de color va antes (a la izquierda) del texto.
  let duda = true;
  if (cn > 0.05 * todo && cn < 0.9 * todo) {
    const t = (theta * Math.PI) / 180;
    const ex = csx / cn - tsx / todo;
    const ey = csy / cn - tsy / todo;
    /* Derecho, el símbolo va ANTES del texto (a lo largo del eje) o ENCIMA
     * de él (perpendicular, hacia abajo es +). Manda la componente mayor.
     * Medido en 03: el triángulo queda encima de «KINENERGY», no a su izquierda. */
    const alo = ex * Math.cos(t) + ey * Math.sin(t);
    const per = -ex * Math.sin(t) + ey * Math.cos(t);
    const proy = Math.abs(alo) > Math.abs(per) ? alo : per;
    if (Math.abs(proy) > 0.15 * Math.sqrt(l1)) {
      duda = false;
      if (proy > 0) theta += 180;
    }
  }
  theta = ((theta + 540) % 360) - 180;
  /* Sólo los giros grandes: hasta ±30° ya los endereza el pre-análisis. */
  const girar = alarg >= ALARGAMIENTO_PARA_GIRAR && Math.abs(theta) > 30;
  const cajaTinta: Caja = {
    x: b.x0 + vx,
    y: b.y0 + vy,
    ancho: b.x1 - b.x0 + 1,
    alto: b.y1 - b.y0 + 1,
  };
  // 5. El recorte, girado alrededor del centro de la tinta, DESPUÉS de juntarla.
  const g = girar ? (-theta * Math.PI) / 180 : 0;
  const cos = Math.cos(g);
  const sin = Math.sin(g);
  const ccx = cajaTinta.x + cajaTinta.ancho / 2;
  const ccy = cajaTinta.y + cajaTinta.alto / 2;
  const esq = [
    [cajaTinta.x, cajaTinta.y],
    [cajaTinta.x + cajaTinta.ancho, cajaTinta.y],
    [cajaTinta.x, cajaTinta.y + cajaTinta.alto],
    [cajaTinta.x + cajaTinta.ancho, cajaTinta.y + cajaTinta.alto],
  ].map(([x, y]) => [(x! - ccx) * cos - (y! - ccy) * sin, (x! - ccx) * sin + (y! - ccy) * cos]);
  const ladoT = Math.max(cajaTinta.ancho, cajaTinta.alto);
  const m = Math.round(MARGEN_DEL_RECORTE * ladoT);
  const ox = Math.min(...esq.map((p) => p[0]!)) - m;
  const oy = Math.min(...esq.map((p) => p[1]!)) - m;
  const rw = Math.ceil(Math.max(...esq.map((p) => p[0]!)) - ox + m);
  const rh = Math.ceil(Math.max(...esq.map((p) => p[1]!)) - oy + m);
  const out = new Uint8ClampedArray(rw * rh * 4);
  for (let y = 0; y < rh; y += 1)
    for (let x = 0; x < rw; x += 1) {
      const u = x + ox;
      const v = y + oy;
      const X = Math.round(u * cos + v * sin + ccx);
      const Y = Math.round(-u * sin + v * cos + ccy);
      if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      const o = (Y * W + X) * 4;
      const d = (y * rw + x) * 4;
      out[d] = data[o]!;
      out[d + 1] = data[o + 1]!;
      out[d + 2] = data[o + 2]!;
      const wx = X - vx;
      const wy = Y - vy;
      const p = wy * vw + wx;
      const dentro = wx >= b.x0 && wy >= b.y0 && wx <= b.x1 && wy <= b.y1;
      out[d + 3] = dentro && ((tinta[p] && unidas.has(pieza[p]!)) || enOrla(wx, wy)) ? 255 : 0;
    }
  const hecho = [
    {
      id: "tinta-en-tela",
      que: `El detector ubicó el logotipo sobre tela oscura; se aprendió el fondo alrededor y la caja creció uniendo ${unidas.size} piezas de tinta cercanas, ${cajaTinta.ancho} × ${cajaTinta.alto} px.`,
    },
  ];
  if (girar)
    hecho.push({
      id: "giro",
      que: `Se enderezó ${theta.toFixed(0)}° siguiendo el eje de la tinta (alargada ×${alarg.toFixed(1)})${duda ? "; el sentido (0° o 180°) no se pudo distinguir: revisa que no quede de cabeza" : ", con el símbolo de color antes o encima del texto"}.`,
    });
  return {
    diagnostico: {
      ...base.diagnostico,
      logo: {
        caja: cajaTinta,
        ladoMayorPx: ladoT,
        parteDeLaFoto: (cajaTinta.ancho * cajaTinta.alto) / (W * H),
      },
      soporte: { tipo: "superficie", esquinas: null },
      giroGrados: girar ? theta : 0,
    },
    veredicto: "con-reservas",
    confianza: duda ? 0.45 : 0.6,
    hecho,
    problemas: [problema("ubicado-por-la-red"), problema("sin-referencia")],
    aplicado: true,
    imagen: { data: out, width: rw, height: rh },
    cajaEnSalida: { x: m, y: m, ancho: rw - 2 * m, alto: rh - 2 * m },
    resumen:
      "Bordado sobre tela oscura: lo ubicó la red, se juntó la tinta cercana y se enderezó por su eje.",
  };
}
