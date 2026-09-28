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
  FOCAL_DE_CELULAR,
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

/** LA ETAPA. `detecciones` = lo que devolvió la red, ya depurado y ordenado;
 *  `null` si no hubo red, con `motivo` diciendo por qué. */
export function localizarYPreAnalizar(
  foto: ImagenRgba,
  detecciones: Deteccion[] | null,
  motivo: MotivoSinRed | null,
  opciones: OpcionesDePreAnalisis = {},
): Localizacion {
  const loc = localizar(foto, detecciones, motivo, opciones);
  return { ...loc, preAnalisis: guardaDeLoOscuroConGrano(loc.preAnalisis) };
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
  const cajaBase = base.diagnostico.logo.caja;
  if (encontro(base) && cajaBase) {
    const confirma = guias.find((g) => coinciden(cajaBase, g.caja));
    if (!confirma) return clasico(foto, "desacuerdo", cajas, opciones, base);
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

  // 5. Nadie lo confirma: se busca por contraste; si tampoco, «volver a tomar».
  const r = porContraste(foto, base, opciones);
  const final = clasico(foto, "desacuerdo", cajas, opciones, r ?? base);
  return final;
}
