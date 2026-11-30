/* EL MOTOR DE ESCENA DE LA PRENDA (paquete P1 de la previa, 2026-11-23).
 *
 * QUÉ ESTABA MAL. Cuatro caminos (lente del estudio, `BordadoCompuesto`, PDF,
 * evidencia) resolvían cada uno el punto, la escala cm→% y el anclaje del texto
 * a su manera: el logo y el texto del mismo pecho podían salir con escalas
 * distintas (I1/C5), la talla sólo se aplicaba en el estudio (I3), la caja del
 * logo sin medida era un cuadrado (I5/C4) y el texto se buscaba su logo por
 * `nombre` (C3). Mapa completo: `previa-arquitectura.md` §2.5 y §4.
 *
 * QUÉ HACE. Con la prenda (SKU/modelo), la talla, la vista y la lista de
 * bordados (logos y textos con su clave ERP), devuelve por bordado su caja en
 * cm y en % del marco de la vista, su z-orden, su zona, su escala declarada y
 * sus avisos en español. Puro: sin React ni DOM. Eval espejo:
 * `evals/datos/reglas-escena-de-prenda.ts`.
 *
 * DECISIONES
 *  1. UNA fuente de punto: `posicionesParaDibujar` (`calibracion-de-dibujo.ts`),
 *     la que ya usan `BordadoCompuesto` (Modelado, Visor, Cuatro vistas, Hoja,
 *     Lupa), el PDF y las miniaturas: mapa de posiciones + familia + modelo +
 *     punto por clave del NT + `calibradasSueltas`. El estudio usaba
 *     `posicionesMarcadas + dibujarEnSuFamilia` SIN `calibradasSueltas` (I2):
 *     es la misma cadena menos el texto de gorra, así que la mayoría manda.
 *     Las constantes definidas (`BAJADA_DEL_PECHO`, cuello +1.5 cm) viven en esa
 *     cadena y no se tocan aquí.
 *  2. La talla SIEMPRE: el máximo de la posición sale de `topeDeLaPosicion`
 *     (catálogo del ERP por talla). Cambia el tope del tamaño, nunca el punto.
 *  3. UNA escala cm→% por vista y zona: la de la foto (la misma regla de
 *     `escalaDelCm` de `paso3/vistas.ts`, aquí sin React), con el torso de la
 *     familia aunque la posición venga del punto por clave (corrige I1). La
 *     zona hereda la escala de su primer logotipo; el texto nunca trae la suya.
 *     Sin torso medido se dice (`estimada: true`), no se inventa en silencio.
 *  4. Anclaje: `relacionConElLogo` + `cajaDelTextoJuntoAlLogo`
 *     (`texto-junto-al-logo.ts`), por ZONA normalizada (fila del mapa), no por
 *     nombre. La separación es la de la descripción (0.5 CM) o la que eligió la
 *     colaboradora (`separacionCm`, viaja como observación: la clave ERP no
 *     cambia). Los logotipos NUNCA se mueven: su punto es del NT.
 *  5. Choques: cajas alineadas en la unidad isótropa (% del ANCHO del marco en
 *     x y en y); un texto que choca se aparta del lado de su punto (o de su
 *     anclaje). Lo que siga encimado o se salga, se avisa.
 */

import { posicionesParaDibujar, escalaDelTorso } from "@/lib/calibracion-de-dibujo";
import { TORSO_MEDIDO_PCT } from "@/lib/torso-medido.generado";
import {
  filaDeLaFamilia,
  PCT_POR_CM_FRENTE,
  vistaDeLaPosicion,
  type VistaDeLaPrenda,
} from "@/lib/mapa-de-posiciones";
import {
  cmPorOmision,
  encuadreEnVista,
  type TextoBordado,
  type TamanoBordado,
} from "@/lib/bordado";
import { renglonesDeTexto } from "@/lib/texto-bordado";
import {
  cajaDelTextoJuntoAlLogo,
  medirBloquePorRenglon,
  relacionConElLogo,
  SEPARACION_MINIMA_ESTIMADA_CM,
  type Caja,
} from "@/lib/texto-junto-al-logo";
import { topeDeLaPosicion } from "@/components/erp/bordado/posiciones-del-bordado";

/* ── CONSTANTES ─────────────────────────────────────────────────────────── */

/** EL tamaño del punto verde (una sola fuente, I11). `px` es el punto visible,
 *  `toque` el blanco táctil que no se achica (accesibilidad). Verdes y latiendo
 *  es DEFINIDO (2026-10-23); el tamaño no. */
export const PUNTO_VERDE = { px: 10, borde: 2, toque: 44 } as const;

/** Alto/ancho de la franja de coordenadas (`.prenda-coordenadas`, 3:4). */
export const FRANJA_ALTO_POR_ANCHO = 4 / 3;

export const VISTAS_DE_LA_ESCENA: readonly VistaDeLaPrenda[] = [
  "Frente",
  "Espalda",
  "Lateral derecho",
  "Lateral izquierdo",
];

/* ── TIPOS ──────────────────────────────────────────────────────────────── */

export type OrigenDeLaEscala =
  | "torso-medido" // torso medido en la foto de ESE modelo (o polo/camisa de referencia)
  | "torso-familia" // mediana de su familia: estimada
  | "torso-mediano" // mediana de todas las fotos: estimada
  | "polo" // escala de la polo sin torso de familia: estimada fuera de la polo
  | "encuadre"; // regla de tres contra el encuadre de la posición: estimada

export type EscalaDeLaVista = {
  /** % del ANCHO del marco por cm (en x y, por isotropía, en y). */
  pctPorCm: number;
  origen: OrigenDeLaEscala;
  estimada: boolean;
};

export type OrigenDelPuntoEscena = "clave-nt" | "modelo" | "familia" | "fila+offset" | "fila";

/** Una posición ya resuelta para la escena. */
export type PosicionDeEscena = {
  clave: string;
  descripcion: string;
  /** Fila del mapa normalizada («pecho-izquierdo»): la zona física. */
  zona: string;
  vista: VistaDeLaPrenda;
  /** Centro en % del ancho (x) y del alto (y) del marco 3:4. */
  xPct: number;
  yPct: number;
  giroGrados: number;
  /** Máximo de la posición EN LA TALLA (cm), o `null` si el catálogo no lo da. */
  maxCm: number | null;
  /** `false` si la talla no tiene medida y se usa la del flujo rápido. */
  maxDeLaTalla: boolean;
  /** Canesú de blusa (2026-11-30): el lado mayor por omisión que cabe en SU foto. */
  ladoPorOmisionCm?: number | null;
  escala: EscalaDeLaVista;
  origenDelPunto: OrigenDelPuntoEscena;
};

export type LogoDeEscena = {
  tipo: "logo";
  clave: string;
  /** Medida del ajuste o del arte, si existe. */
  anchoCm?: number | null;
  altoCm?: number | null;
  /** alto/ancho del arte (contorno real), para un logo sin medida. */
  proporcion?: number | null;
  /** Tamaño de mostrador, cuando no hay medida. */
  tamano?: TamanoBordado | null;
};

export type TextoDeEscena = {
  tipo: "texto";
  clave: string;
  texto: TextoBordado;
  /** Separación elegida por la colaboradora respecto a su logotipo, en cm
   *  («5 cm arriba»). Ajuste fino: la clave ERP no cambia. */
  separacionCm?: number | null;
  /** Lado elegido por la colaboradora; sin él, el de la descripción ERP. */
  lado?: "arriba" | "abajo" | null;
};

export type BordadoDeEscena = LogoDeEscena | TextoDeEscena;

export type EntradaEscena = {
  sku: string;
  /** Modelo (genérico) para el tope por talla; sin él, el SKU. */
  modelo?: string | null;
  talla: string | null;
  vista: VistaDeLaPrenda;
  bordados: readonly BordadoDeEscena[];
};

export type CajaEscena = { cx: number; cy: number; ancho: number; alto: number };

export type AnclajeEscena = {
  /** Clave del logotipo al que se ancló. */
  a: string;
  lado: "arriba" | "abajo";
  separacionCm: number;
  /** `true` si es `SEPARACION_MINIMA_ESTIMADA_CM` (ni el ERP ni la colaboradora la dieron). */
  separacionEstimada: boolean;
  /** `true` si la separación la eligió la colaboradora (viaja como observación). */
  deLaColaboradora: boolean;
};

export type ItemDeEscena = {
  clave: string;
  tipo: "logo" | "texto";
  zona: string;
  vista: VistaDeLaPrenda;
  /** 1 = el de más abajo. Logotipos primero, textos encima. */
  z: number;
  /** Caja en cm: centro medido desde la esquina superior izquierda del marco
   *  con la escala de su zona; ancho y alto, la medida física dibujada. */
  cajaCm: CajaEscena;
  /** Caja en % del marco: cx/ancho del ANCHO, cy/alto del ALTO. */
  cajaPct: CajaEscena;
  giroGrados: number;
  escala: EscalaDeLaVista;
  /** `true` si alguna medida (ancho, alto o proporción) no es real. */
  medidaEstimada: boolean;
  origenDelPunto: OrigenDelPuntoEscena;
  anclaje: AnclajeEscena | null;
  /** Claves con las que se encima tras resolver. */
  choques: string[];
  avisos: string[];
  /** Ancho real en mm, para el grosor del hilo del motor HD. */
  anchoMm: number;
};

export type Escena = {
  vista: VistaDeLaPrenda;
  items: ItemDeEscena[];
  /** `true` si alguna zona de esta vista se pinta con escala estimada. */
  escalaEstimada: boolean;
  /** Avisos de la escena (posiciones sin lugar en la prenda…). */
  avisos: string[];
};

/* ── ESCALA ─────────────────────────────────────────────────────────────── */

const ESCALA_FIJA = /^(PLCS|CACSMC)/;

/** La escala cm→% de una posición en una vista. Frente y espalda: el torso de
 *  la familia si la zona es del torso (aunque el punto venga del NT: I1); si
 *  no, la polo cuando la posición no trae calibración propia. Laterales y
 *  zonas propias de la familia (manga, cuello, puño): regla de tres contra el
 *  encuadre de la posición, declarada estimada. */
export function escalaDeLaPosicion(
  pos: {
    nombre: string;
    calibradaPara?: string | null;
    maxCm: number | null;
    anchoMaxPct: number;
    xPct: number;
    yPct: number;
    clave: string;
    descripcion: string;
  },
  sku: string,
  vista: VistaDeLaPrenda,
): EscalaDeLaVista {
  if (vista === "Frente" || vista === "Espalda") {
    const f = escalaDelTorso(pos.calibradaPara ?? pos.nombre, sku);
    if (f != null) {
      const s = sku.trim().toUpperCase();
      const medido = ESCALA_FIJA.test(s) || TORSO_MEDIDO_PCT[s] != null;
      return {
        pctPorCm: PCT_POR_CM_FRENTE * f,
        origen: medido ? "torso-medido" : "torso-familia",
        estimada: !medido,
      };
    }
    if (pos.calibradaPara == null)
      return { pctPorCm: PCT_POR_CM_FRENTE, origen: "polo", estimada: !/^PLCS/i.test(sku.trim()) };
  }
  const enc = encuadreEnVista(pos as never, vista);
  if (pos.maxCm != null && pos.maxCm > 0 && enc.anchoMaxPct > 0)
    return { pctPorCm: enc.anchoMaxPct / pos.maxCm, origen: "encuadre", estimada: true };
  return { pctPorCm: PCT_POR_CM_FRENTE, origen: "polo", estimada: true };
}

/* ── POSICIONES ─────────────────────────────────────────────────────────── */

const normalZona = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().replace(/\s+/g, "-");

/** Las posiciones de estas claves en esta prenda y talla, de la fuente única
 *  (`posicionesParaDibujar`). Las que la prenda no tiene no vuelven. */
export function resolverPosiciones(
  claves: readonly string[],
  sku: string,
  talla: string | null,
  modelo?: string | null,
): Map<string, PosicionDeEscena> {
  const elecciones: Record<string, true> = {};
  for (const c of claves) elecciones[c] = true;
  const out = new Map<string, PosicionDeEscena>();
  for (const p of posicionesParaDibujar(elecciones, sku)) {
    const q = p as typeof p & {
      puntoPorClave?: string;
      medidaEnLaFoto?: string;
      origenDelPunto?: string;
    };
    const vista = vistaDeLaPosicion(p);
    const enc = encuadreEnVista(p, vista);
    const tope = topeDeLaPosicion(p, talla ?? "", modelo ?? sku);
    const origenDelPunto: OrigenDelPuntoEscena = q.puntoPorClave
      ? "clave-nt"
      : q.medidaEnLaFoto
        ? "modelo"
        : q.calibradaPara
          ? "familia"
          : q.origenDelPunto && q.origenDelPunto !== "fila"
            ? "fila+offset"
            : "fila";
    out.set(p.clave, {
      clave: p.clave,
      descripcion: p.descripcion,
      zona: normalZona(filaDeLaFamilia(p.nombre)),
      vista,
      xPct: enc.xPct,
      yPct: enc.yPct,
      giroGrados: enc.giroGrados,
      maxCm: tope.cm,
      maxDeLaTalla: tope.deLaTalla,
      ladoPorOmisionCm: (p as { ladoPorOmisionCm?: number }).ladoPorOmisionCm ?? null,
      /* La escala se mide con el máximo del CATÁLOGO (el del encuadre), no el de
       * la talla: la talla cambia el tope del bordado, no la foto. */
      escala: escalaDeLaPosicion(p, sku, vista),
      origenDelPunto,
    });
  }
  return out;
}

/* ── NÚCLEO PURO ────────────────────────────────────────────────────────── */

type Trabajo = {
  b: BordadoDeEscena;
  p: PosicionDeEscena;
  anchoCm: number;
  altoCm: number;
  estimada: boolean;
  avisos: string[];
  escala: EscalaDeLaVista;
  caja: Caja; // unidad isótropa: % del ANCHO del marco
  anclaje: AnclajeEscena | null;
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const seEnciman = (a: Caja, b: Caja) =>
  Math.abs(a.cx - b.cx) * 2 < a.ancho + b.ancho - 1e-9 &&
  Math.abs(a.cy - b.cy) * 2 < a.alto + b.alto - 1e-9;

function medidaDelLogo(b: LogoDeEscena, p: PosicionDeEscena) {
  const avisos: string[] = [];
  let estimada = false;
  const prop =
    b.anchoCm != null && b.altoCm != null && b.anchoCm > 0 && b.altoCm > 0
      ? b.altoCm / b.anchoCm
      : b.proporcion != null && b.proporcion > 0
        ? b.proporcion
        : null;
  let ancho = b.anchoCm != null && b.anchoCm > 0 ? b.anchoCm : null;
  if (ancho == null) {
    /* El cm del tamaño es el LADO MAYOR (`ManualMedidasEditor.cs:1831`). */
    /* Tres medidas (2026-11-25): un tamaño que no existe en la posición se
     * pinta como el más grande que sí (`cmQueSePinta`). */
    /* Canesú de blusa (Diego, 2026-11-30): por omisión, del alto del canesú
     * (`cmPorOmision`); el máximo del ERP no cambia. */
    const cm = cmPorOmision(
      { maxCm: p.maxCm, descripcion: p.descripcion, ladoPorOmisionCm: p.ladoPorOmisionCm },
      b.tamano ?? "mediano",
    );
    if (cm != null) {
      ancho = prop != null && prop > 1 ? cm / prop : cm;
      if (!b.tamano) {
        estimada = true;
        avisos.push("Logotipo sin medida ni tamaño: se dibuja al tamaño mediano de la posición.");
      }
    } else {
      ancho = 5;
      estimada = true;
      avisos.push("Logotipo sin medida y la posición no trae máximo: se dibuja a 5 cm (estimado).");
    }
  }
  if (p.maxCm != null && ancho > p.maxCm + 1e-9) {
    avisos.push(
      `El logotipo mide ${r2(ancho)} cm y la posición admite ${p.maxCm} cm en esta talla: se dibuja al máximo.`,
    );
    ancho = p.maxCm;
  }
  let alto: number;
  if (prop != null) alto = ancho * prop;
  else {
    alto = ancho;
    estimada = true;
    avisos.push("Sin la proporción del arte: el alto del logotipo es estimado (cuadrado).");
  }
  return { anchoCm: ancho, altoCm: alto, estimada, avisos };
}

function medidaDelTexto(b: TextoDeEscena, p: PosicionDeEscena) {
  const avisos: string[] = [];
  const bloque = medirBloquePorRenglon(b.texto, renglonesDeTexto(b.texto.texto));
  if (bloque.renglones.length === 0) avisos.push("El texto está vacío.");
  if (p.maxCm != null && bloque.anchoCm > p.maxCm + 1e-9)
    avisos.push(
      `El texto mide ${r2(bloque.anchoCm)} cm de ancho y la posición admite ${p.maxCm} cm.`,
    );
  return { anchoCm: bloque.anchoCm, altoCm: bloque.altoCm, estimada: bloque.estimado, avisos };
}

/** El núcleo: compone una vista con posiciones YA resueltas. Puro y
 *  determinista; lo usa `escenaDePrenda` y lo prueban los evals con
 *  posiciones sintéticas. */
export function componerEscena(
  vista: VistaDeLaPrenda,
  colocados: readonly { bordado: BordadoDeEscena; posicion: PosicionDeEscena }[],
): Escena {
  const enVista = colocados.filter((c) => c.posicion.vista === vista);
  const trabajos: Trabajo[] = enVista.map(({ bordado: b, posicion: p }) => {
    const m = b.tipo === "logo" ? medidaDelLogo(b, p) : medidaDelTexto(b, p);
    return {
      b,
      p,
      ...m,
      escala: p.escala,
      caja: { cx: 0, cy: 0, ancho: 0, alto: 0 },
      anclaje: null,
    };
  });

  /* UNA ESCALA POR ZONA: la del primer logotipo; sin logotipo, la del primer bordado. */
  const escalaDeZona = new Map<string, EscalaDeLaVista>();
  for (const t of trabajos)
    if (t.b.tipo === "logo" && !escalaDeZona.has(t.p.zona)) escalaDeZona.set(t.p.zona, t.p.escala);
  for (const t of trabajos) if (!escalaDeZona.has(t.p.zona)) escalaDeZona.set(t.p.zona, t.p.escala);
  for (const t of trabajos) {
    t.escala = escalaDeZona.get(t.p.zona)!;
    const k = t.escala.pctPorCm;
    t.caja = {
      cx: t.p.xPct,
      cy: t.p.yPct * FRANJA_ALTO_POR_ANCHO,
      ancho: t.anchoCm * k,
      alto: t.altoCm * k,
    };
  }

  /* LOS LOGOTIPOS NO SE MUEVEN. Los textos, en orden de entrada. */
  const colocadas: Trabajo[] = trabajos.filter((t) => t.b.tipo === "logo");
  for (const t of trabajos) {
    if (t.b.tipo !== "texto") continue;
    const b = t.b;
    const k = t.escala.pctPorCm;
    const logo = colocadas.find((o) => o.b.tipo === "logo" && o.p.zona === t.p.zona) ?? null;
    const rel = relacionConElLogo(t.p.descripcion);
    const deLaColaboradora = b.separacionCm != null && b.separacionCm >= 0;
    const relacion = {
      ...rel,
      lado: b.lado ?? rel.lado,
      separacionCm: deLaColaboradora ? b.separacionCm! : rel.separacionCm,
    };
    const r = cajaDelTextoJuntoAlLogo({
      punto: { x: t.caja.cx, y: t.caja.cy },
      anchoTexto: t.caja.ancho,
      altoTexto: t.caja.alto,
      logo: logo ? logo.caja : null,
      unidadesPorCm: k,
      relacion,
    });
    t.caja = r.caja;
    if (r.anclado && logo && r.lado && r.separacionCm != null)
      t.anclaje = {
        a: logo.b.clave,
        lado: r.lado,
        separacionCm: r.separacionCm,
        separacionEstimada: r.separacionEstimada,
        deLaColaboradora,
      };
    /* Choque con lo ya colocado (otro texto en el mismo lado, el logo de otra
     * zona): se aparta, del lado de su anclaje o de su punto. */
    const sep = (t.anclaje?.separacionCm ?? SEPARACION_MINIMA_ESTIMADA_CM) * k;
    for (let i = 0; i < colocadas.length + 1; i++) {
      const otro = colocadas.find((o) => seEnciman(t.caja, o.caja));
      if (!otro) break;
      const arriba = t.anclaje
        ? t.anclaje.lado === "arriba"
        : t.p.yPct * FRANJA_ALTO_POR_ANCHO < otro.caja.cy;
      const medio = otro.caja.alto / 2 + sep + t.caja.alto / 2;
      t.caja = { ...t.caja, cy: arriba ? otro.caja.cy - medio : otro.caja.cy + medio };
    }
    colocadas.push(t);
  }

  /* Z-ORDEN: logotipos abajo, textos encima, en orden de entrada. */
  const ordenados = [
    ...trabajos.filter((t) => t.b.tipo === "logo"),
    ...trabajos.filter((t) => t.b.tipo === "texto"),
  ];
  const altoMarco = 100 * FRANJA_ALTO_POR_ANCHO;
  const items: ItemDeEscena[] = ordenados.map((t, i) => {
    const k = t.escala.pctPorCm;
    const choques = ordenados
      .filter((o) => o !== t && seEnciman(t.caja, o.caja))
      .map((o) => o.b.clave);
    const avisos = [...t.avisos];
    const nombre = t.b.tipo === "logo" ? "El logotipo" : "El texto";
    for (const c of choques) avisos.push(`${nombre} ${t.b.clave} se encima con ${c}.`);
    const c = t.caja;
    if (
      c.cx - c.ancho / 2 < 0 ||
      c.cx + c.ancho / 2 > 100 ||
      c.cy - c.alto / 2 < 0 ||
      c.cy + c.alto / 2 > altoMarco
    )
      avisos.push(`${nombre} ${t.b.clave} se sale de la foto de la prenda.`);
    if (t.escala.estimada)
      avisos.push(
        `La escala de esta zona es estimada (${t.escala.origen}): la medida en la foto es aproximada.`,
      );
    return {
      clave: t.b.clave,
      tipo: t.b.tipo,
      zona: t.p.zona,
      vista,
      z: i + 1,
      cajaCm: { cx: c.cx / k, cy: c.cy / k, ancho: t.anchoCm, alto: t.altoCm },
      cajaPct: {
        cx: c.cx,
        cy: c.cy / FRANJA_ALTO_POR_ANCHO,
        ancho: c.ancho,
        alto: c.alto / FRANJA_ALTO_POR_ANCHO,
      },
      giroGrados: t.p.giroGrados,
      escala: t.escala,
      medidaEstimada: t.estimada,
      origenDelPunto: t.p.origenDelPunto,
      anclaje: t.anclaje,
      choques,
      avisos,
      anchoMm: Math.round(t.anchoCm * 10),
    };
  });
  return { vista, items, escalaEstimada: items.some((i) => i.escala.estimada), avisos: [] };
}

/* ── ENTRADA DE ALTO NIVEL ──────────────────────────────────────────────── */

/** La escena de UNA vista de la prenda. */
export function escenaDePrenda(e: EntradaEscena): Escena {
  return escenaDeLasVistas(e)[e.vista];
}

/** Las cuatro vistas con la MISMA resolución: cada bordado cae en una sola
 *  vista y su caja es la misma la pida quien la pida. */
export function escenaDeLasVistas(
  e: Omit<EntradaEscena, "vista"> & { vista?: VistaDeLaPrenda },
): Record<VistaDeLaPrenda, Escena> {
  const pos = resolverPosiciones(
    e.bordados.map((b) => b.clave),
    e.sku,
    e.talla,
    e.modelo,
  );
  const colocados = e.bordados.flatMap((b) => {
    const p = pos.get(b.clave);
    return p ? [{ bordado: b, posicion: p }] : [];
  });
  const sinLugar = e.bordados
    .filter((b) => !pos.has(b.clave))
    .map((b) => `La posición ${b.clave} no tiene lugar en esta prenda: no se dibuja.`);
  const out = {} as Record<VistaDeLaPrenda, Escena>;
  for (const v of VISTAS_DE_LA_ESCENA) {
    const esc = componerEscena(v, colocados);
    out[v] = { ...esc, avisos: [...sinLugar, ...esc.avisos] };
  }
  return out;
}
