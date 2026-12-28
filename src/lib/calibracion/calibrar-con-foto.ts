/* «CALIBRAR» CON LA FOTO DEL MODELO (Diego, 2026-12-28, comentario 13: «"calibrar" debe ser una
 * skill que la plataforma tenga, para hacer un análisis de la foto individual del modelo que
 * están trabajando y asignar CORRECTAMENTE las posiciones del texto y logos con respecto a ESA
 * foto»). Código puro, sin I/O: entra la imagen RGBA de la vista, salen puntos.
 *
 * CADENA: imagen → máscara de la prenda (`silueta-prenda.ts`: canal alfa o fondo casi blanco
 * conectado al borde) → puntos de referencia (eje, base del cuello, hombros, axilas, mangas,
 * bastilla) → cada posición del ERP puesta en esa vista se reubica con la regla de SU zona.
 *
 * ESCALA. Los centímetros se pasan a % con el torso de ESA foto: ancho bajo las axilas ↔
 * `TORSO_CM` (51.4 cm, el mismo supuesto declarado de `PCT_POR_CM_FRENTE` = 15/13 %/cm sobre el
 * torso de la polo de referencia, 59.3 %; no hay medida de prenda en cm en `datos-reales/`).
 *
 * DISTANCIAS DE COLOCACIÓN (SUPUESTO DECLARADO): la costumbre del bordado de uniforme —pecho a
 * media distancia entre el eje y el costado y ~18 cm bajo el punto alto del hombro; manga ~9 cm bajo la costura del
 * hombro; puño ~5 cm antes del borde—. El ERP sólo trae medidas máximas por posición, no la
 * distancia al cuello: hueco declarado. La MEDIDA del ERP (ancho/alto en cm, precio, clave) no
 * se toca: sólo se mueve dónde se dibuja.
 *
 * LO QUE NO SE LEE NO SE INVENTA: sin hombros/axilas legibles una regla no aplica y el punto se
 * queda donde estaba (`regla: "sin-cambio"` con su motivo). Zonas sin regla propia (bolsa,
 * espalda baja, pierna…) sólo se alinean al eje real de la foto y se meten a la silueta. */

import {
  aCaja34,
  landmarksDeMascara,
  mascaraDePrenda,
  detectarModo,
  type ImagenRGBA,
  type Landmarks,
  type Punto,
} from "./silueta-prenda";

export const TORSO_CM = 59.3 / (15 / 13);
/** El pecho va a media distancia entre el eje y el costado: en proporción a ESA silueta. */
export const PECHO_FRACCION_DEL_MEDIO_TORSO = 0.5;
export const PECHO_BAJO_HOMBRO_CM = 18;
export const MANGA_BAJO_HOMBRO_CM = 9;
export const PUNO_ANTES_DEL_BORDE_CM = 5;

export type VistaCalibrable = "Frente" | "Espalda" | "Lateral derecho" | "Lateral izquierdo";

export type RolDeZona =
  | "pechoIzq"
  | "pechoDer"
  | "espaldaCentro"
  | "nuca"
  | "cuelloIzq"
  | "cuelloDer"
  | "mangaIzq"
  | "mangaDer"
  | "punoIzq"
  | "punoDer"
  | "otro";

/** El papel de una posición por su nombre/zona del ERP. Izq/der = de QUIEN USA la prenda. */
export function rolDeZona(texto: string): RolDeZona {
  const t = texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const izq = /izq/.test(t);
  const der = /der/.test(t);
  if (/puno/.test(t)) return izq ? "punoIzq" : der ? "punoDer" : "otro";
  if (/manga/.test(t)) return izq ? "mangaIzq" : der ? "mangaDer" : "otro";
  if (/atras del cuello|nuca/.test(t)) return "nuca";
  if (/cuello/.test(t)) return izq ? "cuelloIzq" : der ? "cuelloDer" : "otro";
  if (/pecho|frente lado/.test(t) && !/centr/.test(t))
    return izq ? "pechoIzq" : der ? "pechoDer" : "otro";
  if (/espalda( alta| centrada)?$|parte de atras|espalda centrada|espalda alta/.test(t))
    return "espaldaCentro";
  return "otro";
}

export type Analisis = {
  L: Landmarks;
  mascara: Uint8Array;
  ancho: number;
  alto: number;
  /** Ancho del torso en % del ancho de la foto (null si no se leyó). */
  torsoPct: number | null;
  torsoDe: "axilas" | null;
  /** % del ancho de la foto por cm (null si el torso no se leyó). */
  pctPorCmX: number | null;
};

export function analizarFoto(img: ImagenRGBA): Analisis {
  const modo = detectarModo(img);
  const mascara = mascaraDePrenda(img, modo);
  const L = landmarksDeMascara(mascara, img.width, img.height, modo);
  /* Torso: SÓLO bajo las axilas. Si la manga larga cae pegada y tapa la axila, no se mide: la
   * bastilla se probó como respaldo y en la camisa ejecutiva CAEJSCBS67S4C (faldón curvo) dio
   * 35.8 % contra ~60 % real; sin torso, pecho y manga sólo se alinean al eje (honesto). */
  const axilas =
    L.anchoTorsoAxilas ??
    (L.axilas.imgIzq && L.axilas.imgDer ? L.axilas.imgDer.x - L.axilas.imgIzq.x : null);
  const torso = axilas && axilas > 5 ? axilas : null;
  return {
    L,
    mascara,
    ancho: img.width,
    alto: img.height,
    torsoPct: torso,
    torsoDe: torso == null ? null : "axilas",
    pctPorCmX: torso ? torso / TORSO_CM : null,
  };
}

/* ── caja 3:4 de la pantalla ↔ foto ─────────────────────────────────────── */

export function deCaja34(p: Punto, W: number, H: number): Punto {
  const altoCaja = Math.round((W * 4) / 3);
  if (altoCaja >= H) return p;
  const top = Math.round((H - altoCaja) / 2);
  return { x: p.x, y: (((p.y / 100) * altoCaja + top) / H) * 100 };
}

export function dentroDeLaSilueta(a: Analisis, p: Punto): boolean {
  const x = Math.round((p.x / 100) * a.ancho);
  const y = Math.round((p.y / 100) * a.alto);
  if (x < 0 || y < 0 || x >= a.ancho || y >= a.alto) return false;
  return a.mascara[y * a.ancho + x] === 1;
}

/** Si el punto cayó fuera de la tela, lo acerca al eje (y si no basta, hacia el centro de la
 *  caja) hasta quedar dentro con un margen de ~1.5 % del ancho. */
function meterALaSilueta(a: Analisis, p: Punto): Punto {
  const margen = 1.5;
  const objetivo: Punto = { x: a.L.eje, y: p.y };
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const q = { x: p.x + (objetivo.x - p.x) * t, y: p.y };
    const haciaEje = Math.sign(a.L.eje - q.x) || 1;
    const conMargen = { x: q.x + haciaEje * margen, y: q.y };
    if (dentroDeLaSilueta(a, q) && dentroDeLaSilueta(a, conMargen)) return q;
  }
  return p;
}

export type Recalibrado = {
  rol: RolDeZona;
  antes: Punto;
  despues: Punto;
  /** «referencias»: con hombros/axilas/mangas. «eje»: sólo centrado y metido a la tela. */
  regla: "referencias" | "eje" | "sin-cambio";
  motivo: string;
};

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Reubica UN punto (en % de la caja 3:4 de la pantalla) según la foto de su vista. */
export function recalibrarPunto(
  a: Analisis,
  vista: VistaCalibrable,
  zona: string,
  antesCaja: Punto,
): Recalibrado {
  const rol = rolDeZona(zona);
  const { L, ancho: W, alto: H } = a;
  const antes = deCaja34(antesCaja, W, H);
  const fuera = (despues: Punto, regla: Recalibrado["regla"], motivo: string): Recalibrado => {
    const c = aCaja34(despues, W, H);
    return {
      rol,
      antes: antesCaja,
      despues: { x: r1(c.x), y: r1(c.y) },
      regla,
      motivo,
    };
  };
  if (L.forma === "no-leida" || L.forma === "no-es-torso" || L.area === 0)
    return fuera(antes, "sin-cambio", `silueta no leída (${L.avisos[0] ?? L.forma})`);

  const deLado = vista === "Lateral derecho" || vista === "Lateral izquierdo";
  if (deLado) {
    const p = meterALaSilueta(a, antes);
    return fuera(p, p === antes ? "sin-cambio" : "eje", "vista lateral: sólo se mete a la tela");
  }

  const kx = a.pctPorCmX;
  const ky = kx != null ? (kx * W) / H : null;
  /* Lado de la imagen hacia donde queda la IZQUIERDA de quien usa: de frente, a la derecha
   * de la imagen; de espalda, a la izquierda. */
  const signoIzq = vista === "Frente" ? 1 : -1;
  const yHombroAlto = L.cuello?.abajo?.y ?? L.cuello?.arriba.y ?? null;

  const pecho = (lado: 1 | -1): Recalibrado => {
    if (kx == null || ky == null || yHombroAlto == null || a.torsoPct == null)
      return conEje("sin torso/cuello legible para medir el pecho");
    const p = meterALaSilueta(a, {
      x: L.eje + lado * signoIzq * PECHO_FRACCION_DEL_MEDIO_TORSO * (a.torsoPct / 2),
      y: yHombroAlto + PECHO_BAJO_HOMBRO_CM * ky,
    });
    return fuera(
      p,
      "referencias",
      `a media distancia entre el eje y el costado (torso por ${a.torsoDe}), hombro alto + 18 cm`,
    );
  };
  const manga = (lado: 1 | -1, puno: boolean): Recalibrado => {
    const ladoImg = lado * signoIzq > 0 ? "imgDer" : "imgIzq";
    const m = L.mangas[ladoImg];
    if (!m || kx == null) return conEje("manga no leída en esta foto");
    // largo hombro→punta en px reales; los cm se pasan con la escala horizontal
    const hx = (m.hombro.x / 100) * W;
    const hy = (m.hombro.y / 100) * H;
    const px = (m.punta.x / 100) * W;
    const py = (m.punta.y / 100) * H;
    const largoPx = Math.hypot(px - hx, py - hy);
    const cmPx = (kx / 100) * W;
    const d = puno
      ? Math.max(0, largoPx - PUNO_ANTES_DEL_BORDE_CM * cmPx)
      : Math.min(largoPx * 0.6, MANGA_BAJO_HOMBRO_CM * cmPx);
    const p = meterALaSilueta(a, {
      x: ((hx + m.eje.x * d) / W) * 100,
      y: ((hy + m.eje.y * d) / H) * 100,
    });
    return fuera(
      p,
      "referencias",
      puno
        ? "punta de la manga − 5 cm sobre su eje"
        : "costura del hombro + 9 cm sobre el eje de la manga",
    );
  };
  function conEje(motivo: string): Recalibrado {
    /* Sin regla propia: el punto se alinea al eje REAL de esta foto (las calibraciones de
     * familia suponen el eje en 50) y se mete a la tela. */
    const p = meterALaSilueta(a, { x: antes.x + (L.eje - 50), y: antes.y });
    return fuera(p, "eje", motivo);
  }

  switch (rol) {
    case "pechoIzq":
      return vista === "Frente" ? pecho(1) : conEje("pecho fuera del frente");
    case "pechoDer":
      return vista === "Frente" ? pecho(-1) : conEje("pecho fuera del frente");
    case "espaldaCentro":
    case "nuca":
      return fuera(
        meterALaSilueta(a, { x: L.eje, y: antes.y }),
        "eje",
        "al eje real de la espalda, misma altura",
      );
    case "cuelloIzq":
    case "cuelloDer": {
      const dist = Math.abs(antes.x - 50);
      const lado = rol === "cuelloIzq" ? 1 : -1;
      return fuera(
        meterALaSilueta(a, { x: L.eje + lado * signoIzq * dist, y: antes.y }),
        "eje",
        "simétrico al eje real del cuello",
      );
    }
    case "mangaIzq":
      return manga(1, false);
    case "mangaDer":
      return manga(-1, false);
    case "punoIzq":
      return manga(1, true);
    case "punoDer":
      return manga(-1, true);
    default:
      return conEje("zona sin regla propia: sólo eje y silueta");
  }
}

/** ¿El punto quedó del lado que le toca (izq/der de quien usa) respecto al eje de la foto? */
export function enSuLado(a: Analisis, vista: VistaCalibrable, r: Recalibrado): boolean | null {
  const izq = /Izq$/.test(r.rol);
  const der = /Der$/.test(r.rol);
  if ((!izq && !der) || vista.startsWith("Lateral")) return null;
  const p = deCaja34(r.despues, a.ancho, a.alto);
  const signoIzq = vista === "Frente" ? 1 : -1;
  const lado = Math.sign(p.x - a.L.eje) * signoIzq;
  return izq ? lado > 0 : lado < 0;
}
