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
  const cajas = detecciones ?? [];
  const guias = cajas.filter((d) => d.score >= SCORE_PARA_GUIAR);
  if (!detecciones || guias.length === 0) {
    return clasico(foto, detecciones ? "sin-detecciones" : (motivo ?? "sin-red"), cajas, opciones);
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

  // 5. Nadie lo confirma: «volver a tomar», con lo que dijo el clásico.
  return clasico(foto, "desacuerdo", cajas, opciones, base);
}
