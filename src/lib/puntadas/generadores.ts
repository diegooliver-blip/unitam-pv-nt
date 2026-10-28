/* Generadores de puntada: de una forma a los trazos que la cubren.
 *
 * Cada forma se resuelve con UN tipo de puntada, decidido por su geometría y
 * no por gusto, con la escalera de `03-requisitos-de-bordado.md` §2.1:
 *
 *   - más angosta que `corridaMaxAnchoMm` → corrida (no hay columna que cubra);
 *   - un anillo angosto (orla, contorno con hueco) → satín que sigue el anillo;
 *   - si existe un ángulo en el que ninguna fila pasa de `satinMaxMm` → satín
 *     a ese ángulo (la franja, el palo de la letra);
 *   - lo demás → tatami (Wilcom hace lo mismo con su «Auto Split»).
 *
 * Un generador NO decide el orden entre bloques: entrega cada bloque con sus
 * variantes (empezar arriba o abajo, a la izquierda o a la derecha) y el
 * ensamblador (`diseno.ts`) escoge la que queda más cerca de donde está la
 * aguja. Así se minimizan saltos sin que cada generador tenga que saberlo.
 *
 * La compensación de tirón se aplica SÓLO a la cara: se alarga cada puntada
 * por sus dos puntas en la dirección de la fila. La base va metida. */

import type { ConfigDePuntadas } from "@/lib/puntadas/config";
import {
  aSegmento,
  areaDeForma,
  barrer,
  bloquesDe,
  dist,
  girar,
  meterAnillo,
  perimetro,
  remuestrear,
  remuestrearUniforme,
  rutaInterior,
  tramoMasLargo,
  type Bloque,
  type Forma,
  type Pt,
} from "@/lib/puntadas/geometria";

export type CapaDePuntada = "base" | "cara" | "traslado";
export type PuntoDeTrazo = Pt & { capa: CapaDePuntada };

/** Un bloque que se borda de corrido, con sus maneras de empezarlo. */
export type BloqueDeTrazo = { variantes: PuntoDeTrazo[][] };
/** Los bloques de un grupo se bordan todos antes de pasar al grupo siguiente
 *  (primero toda la base, luego toda la cara). */
export type GrupoDeTrazos = BloqueDeTrazo[];

export type TipoDeObjeto = "tatami" | "satin" | "satin-anillo" | "corrida";

export type ObjetoGenerado = {
  tipo: TipoDeObjeto;
  anguloGrados: number | null;
  /** Ancho que decidió el tipo: el grosor medio o el tramo más largo. */
  anchoMm: number;
  base: string;
  grupos: GrupoDeTrazos[];
};

const marcar = (pts: readonly Pt[], capa: CapaDePuntada): PuntoDeTrazo[] =>
  pts.map((p) => ({ x: p.x, y: p.y, capa }));

/** Grosor medio de una forma: 2·área / perímetro total. Para una franja de
 *  ancho w y largo L ≫ w da w; para un círculo de radio r da r. */
export function grosorMedio(f: Forma): number {
  const p = perimetro(f.exterior) + f.huecos.reduce((s, h) => s + perimetro(h), 0);
  return p > 0 ? (2 * areaDeForma(f)) / p : 0;
}

/* ── Filas del tatami ───────────────────────────────────────────────────── */

/** Las perforaciones de una fila, en el marco girado. La rejilla es global
 *  (múltiplos del largo, corrida `desfase` por fila) para que filas vecinas
 *  no perforen en la misma columna y no se abra un surco. */
function filaTatami(
  idxFila: number,
  a: number,
  b: number,
  aLaDerecha: boolean,
  largo: number,
  desfase: number,
  minimo: number,
): number[] {
  if (b - a < minimo) return [(a + b) / 2];
  const off = (((idxFila * desfase) % 1) + 1) % 1;
  const hueco = Math.min(largo * 0.3, 1.2);
  const xs: number[] = [a];
  for (let n = Math.ceil(a / largo - off); (n + off) * largo < b; n += 1) {
    const x = (n + off) * largo;
    if (x > a + hueco && x < b - hueco) xs.push(x);
  }
  xs.push(b);
  return aLaDerecha ? xs : xs.reverse();
}

/** Un bloque de tatami de ida y vuelta, en las dos órdenes y los dos lados. */
function variantesTatami(
  bloque: Bloque,
  deshacer: (p: Pt) => Pt,
  o: {
    largo: number;
    desfase: number;
    minimo: number;
    extender: number;
    metida: number;
    espaciado: number;
  },
  capa: CapaDePuntada,
  forma: Forma,
  rehacer: (p: Pt) => Pt,
): PuntoDeTrazo[][] {
  const filas = bloque.filas
    .map((f) => ({ y: f.y, a: f.a - o.extender + o.metida, b: f.b + o.extender - o.metida }))
    .filter((f) => f.b > f.a);
  if (filas.length === 0) return [];
  const variantes: PuntoDeTrazo[][] = [];
  for (const orden of [filas, [...filas].reverse()])
    for (const derechaPrimero of [true, false]) {
      const pts: Pt[] = [];
      orden.forEach((f, k) => {
        /* El índice de desfase sale de la `y` de la fila, no de su posición en
         * el bloque: dos bloques que se tocan siguen la misma trama. */
        const fila = filaTatami(
          Math.round(f.y / o.espaciado - 0.5),
          f.a,
          f.b,
          k % 2 === 0 ? derechaPrimero : !derechaPrimero,
          o.largo,
          o.desfase,
          o.minimo,
        ).map((x) => ({ x, y: f.y }));
        /* El paso de una fila a la siguiente va por la orilla; si la orilla
         * se inclina mucho, ese paso se parte para no pasar del largo. Y si
         * la orilla es cóncava (filas de base a 2 mm), la recta se saldría
         * de la forma: entonces se rodea por la orilla. */
        const ultimo = pts[pts.length - 1];
        const primero = fila[0]!;
        if (ultimo && dist(ultimo, primero) > 1) {
          const ruta = rutaInterior(deshacer(ultimo), deshacer(primero), forma);
          if (ruta && ruta.length > 2)
            pts.push(...remuestrear(ruta, o.largo).slice(1, -1).map(rehacer));
          else if (dist(ultimo, primero) > o.largo)
            pts.push(...remuestrear([ultimo, primero], o.largo).slice(1, -1));
        }
        pts.push(...fila);
      });
      variantes.push(marcar(pts.map(deshacer), capa));
    }
  return variantes;
}

/* ── Tatami ─────────────────────────────────────────────────────────────── */

function tatami(f: Forma, cfg: ConfigDePuntadas, ancho: number): ObjetoGenerado {
  const ang = (cfg.tatamiAnguloGrados * Math.PI) / 180;
  const grupos: GrupoDeTrazos[] = [];

  /* BASE 1 · corrida de orilla, metida, para fijar el contorno antes de que
   * la cara jale. */
  const orilla = meterAnillo(f.exterior, f, cfg.baseMetidaMm);
  if (orilla.length >= 3) {
    /* El anillo metido puede cortar por fuera en una muesca cóncava (dos
     * vértices metidos que se ven a través del hueco): ese tramo se rodea por
     * dentro o, si no hay cómo, se omite el vértice. */
    const limpio: Pt[] = [orilla[0]!];
    for (const p of [...orilla.slice(1), orilla[0]!]) {
      const q = limpio[limpio.length - 1]!;
      const ruta = rutaInterior(q, p, f);
      if (!ruta) continue;
      limpio.push(...ruta.slice(1));
    }
    const lazo = remuestrear(limpio, cfg.corridaLargoMm);
    const variantes: PuntoDeTrazo[][] = [];
    for (let r = 0; r < 8; r += 1) {
      const i = Math.floor((r * lazo.length) / 8);
      const giro = [...lazo.slice(i, -1), ...lazo.slice(0, i + 1)];
      variantes.push(marcar(giro, "base"), marcar([...giro].reverse(), "base"));
    }
    grupos.push([{ variantes }]);
  }

  /* BASE 2 · tatami abierto, perpendicular a la cara. */
  const angBase = ang + Math.PI / 2;
  const barridoBase = barrer(f, angBase, cfg.baseTatamiEspaciadoMm);
  const deshacerBase = (p: Pt) => girar(p, barridoBase.c, -barridoBase.s);
  grupos.push(
    bloquesDe(barridoBase.filas, cfg.baseTatamiEspaciadoMm)
      .map((b) => ({
        variantes: variantesTatami(
          b,
          deshacerBase,
          {
            largo: cfg.baseLargoMm,
            desfase: 0,
            minimo: cfg.puntadaMinimaMm,
            extender: 0,
            metida: cfg.baseMetidaMm,
            espaciado: cfg.baseTatamiEspaciadoMm,
          },
          "base",
          f,
          (p: Pt) => girar(p, barridoBase.c, barridoBase.s),
        ),
      }))
      .filter((b) => b.variantes.length > 0),
  );

  /* CARA · el tatami, compensado. */
  const barrido = barrer(f, ang, cfg.tatamiEspaciadoMm);
  const deshacer = (p: Pt) => girar(p, barrido.c, -barrido.s);
  grupos.push(
    bloquesDe(barrido.filas, cfg.tatamiEspaciadoMm)
      .map((b) => ({
        variantes: variantesTatami(
          b,
          deshacer,
          {
            largo: cfg.tatamiLargoMm,
            desfase: cfg.tatamiDesfase,
            minimo: cfg.puntadaMinimaMm,
            extender: cfg.compensacionMm,
            metida: 0,
            espaciado: cfg.tatamiEspaciadoMm,
          },
          "cara",
          f,
          (p: Pt) => girar(p, barrido.c, barrido.s),
        ),
      }))
      .filter((b) => b.variantes.length > 0),
  );

  return {
    tipo: "tatami",
    anguloGrados: cfg.tatamiAnguloGrados,
    anchoMm: ancho,
    base: "corrida de orilla + tatami perpendicular",
    grupos,
  };
}

/* ── Satín a un ángulo ──────────────────────────────────────────────────── */

function satinPorAngulo(
  f: Forma,
  anguloGrados: number,
  ancho: number,
  cfg: ConfigDePuntadas,
): ObjetoGenerado {
  const ang = (anguloGrados * Math.PI) / 180;
  /* El espaciado del satín se mide entre perforaciones del MISMO lado (pico a
   * pico): las filas del zigzag van a la mitad. */
  const fila = cfg.satinEspaciadoMm / 2;
  const barrido = barrer(f, ang, fila);
  const deshacer = (p: Pt) => girar(p, barrido.c, -barrido.s);
  const comp = cfg.compensacionMm;
  const met = cfg.baseMetidaMm;
  const cadaCuantas = Math.max(1, Math.round(cfg.corridaLargoMm / fila));
  const cadaZig = Math.max(1, Math.round(cfg.baseZigzagEspaciadoMm / fila));
  let baseUsada = "";

  const bloques: BloqueDeTrazo[] = bloquesDe(barrido.filas, fila).map((bloque) => {
    const w = Math.max(...bloque.filas.map((r) => r.b - r.a));
    const variantes: PuntoDeTrazo[][] = [];
    for (const filas of [bloque.filas, [...bloque.filas].reverse()]) {
      const muestreo = filas.filter((_, k) => k % cadaCuantas === 0 || k === filas.length - 1);
      const dentro = (r: { a: number; b: number }, lado: "a" | "b") =>
        r.b - r.a > 2 * met + 0.2 ? (lado === "a" ? r.a + met : r.b - met) : (r.a + r.b) / 2;
      let base: Pt[];
      let caraAlReves: boolean;
      if (w <= cfg.baseCentroHastaMm) {
        /* Columna angosta: una corrida al centro, de ida; la cara regresa. */
        base = muestreo.map((r) => ({ x: (r.a + r.b) / 2, y: r.y }));
        caraAlReves = true;
        baseUsada = "corrida al centro";
      } else if (w <= cfg.baseOrillaHastaMm) {
        /* Media: corrida por una orilla de ida y por la otra de vuelta; la
         * cara arranca donde empezó la base. */
        base = [
          ...muestreo.map((r) => ({ x: dentro(r, "a"), y: r.y })),
          ...[...muestreo].reverse().map((r) => ({ x: dentro(r, "b"), y: r.y })),
        ];
        caraAlReves = false;
        baseUsada = "corrida de orilla";
      } else {
        /* Ancha: zigzag abierto de ida; la cara regresa. */
        base = filas
          .filter((_, k) => k % cadaZig === 0 || k === filas.length - 1)
          .map((r, k) => ({ x: dentro(r, k % 2 === 0 ? "a" : "b"), y: r.y }));
        caraAlReves = true;
        baseUsada = "zigzag";
      }
      const filasCara = caraAlReves ? [...filas].reverse() : filas;
      const cara = filasCara.map((r, k) => ({ x: k % 2 === 0 ? r.a - comp : r.b + comp, y: r.y }));
      variantes.push([
        ...marcar(base.map(deshacer), "base"),
        ...marcar(cara.map(deshacer), "cara"),
      ]);
    }
    return { variantes };
  });

  return {
    tipo: "satin",
    anguloGrados,
    anchoMm: ancho,
    base: baseUsada || "corrida al centro",
    grupos: [bloques],
  };
}

/* ── Satín que sigue un anillo (orla, contorno con un hueco) ────────────── */

function satinDeAnillo(f: Forma, cfg: ConfigDePuntadas): ObjetoGenerado | null {
  const hueco = f.huecos[0];
  if (!hueco || f.huecos.length !== 1) return null;
  /* Los pares se toman finos (cada 0.05 mm de la orilla exterior) y luego se
   * escogen para que sus PUNTOS MEDIOS queden a medio pico de distancia: el
   * espaciado del satín se mide en el centro de la columna, no en la orilla
   * de afuera, que en una orla curva es más larga. */
  const finos: { p: Pt; q: Pt; d: number }[] = [];
  let ancho = 0;
  for (const p of remuestrearUniforme([...f.exterior, f.exterior[0]!], 0.05)) {
    let mejor: Pt = hueco[0]!;
    let dm = Infinity;
    for (let i = 0, j = hueco.length - 1; i < hueco.length; j = i, i += 1) {
      const r = aSegmento(p, hueco[j]!, hueco[i]!);
      if (r.d < dm) {
        dm = r.d;
        mejor = r.q;
      }
    }
    finos.push({ p, q: mejor, d: dm });
    ancho = Math.max(ancho, dm);
  }
  /* EL SATÍN DE ANILLO SÓLO SI EL ANILLO TIENE UN ANCHO PAREJO. En un óvalo
   * grueso (la «O» de BIMBO: costados de 6 mm, arriba y abajo de 2.5) las
   * puntadas que van de la orilla de afuera al punto más cercano del hueco
   * se abren en abanico y la letra se ve radial. Si el ancho de la columna
   * cambia más de `anilloVariacionMaxima` veces (percentil 90 contra 10, para
   * no hacerle caso a una esquina), la forma no es una orla: va en tatami. */
  const anchos = finos.map((k) => k.d).sort((a, b) => a - b);
  const p10 = anchos[Math.floor(anchos.length * 0.1)] ?? 0;
  const p90 = anchos[Math.floor(anchos.length * 0.9)] ?? 0;
  if (p10 <= 0 || p90 / p10 > cfg.anilloVariacionMaxima) return null;
  /* Y SÓLO SI LA PARED ES DELGADA PARA SU CURVA. Con la orilla de adentro
   * mucho más corta que la de afuera, las puntadas convergen hacia el hueco
   * (abanico) aunque el ancho sea parejo: la «O» de BIMBO (18 × 22 mm, pared
   * de 5.5, orilla de adentro al 63 %) salía como rueda. Una «o» de texto
   * (pared de 1.5 mm) sigue en satín: ahí el abanico no se ve. */
  if (
    p90 > cfg.anilloAnchoLibreMm &&
    perimetro(hueco) < cfg.anilloRazonMinima * perimetro(f.exterior)
  )
    return null;
  const medio = (k: { p: Pt; q: Pt }): Pt => ({ x: (k.p.x + k.q.x) / 2, y: (k.p.y + k.q.y) / 2 });
  const pares: { p: Pt; q: Pt }[] = [];
  for (const k of finos) {
    const ultimo = pares[pares.length - 1];
    if (!ultimo || dist(medio(ultimo), medio(k)) >= cfg.satinEspaciadoMm / 2) pares.push(k);
  }
  if (ancho > cfg.satinMaxMm || pares.length < 4) return null;
  const comp = cfg.compensacionMm;
  const alargar = (de: Pt, hacia: Pt, d: number): Pt => {
    const L = dist(de, hacia) || 1;
    return { x: hacia.x + ((hacia.x - de.x) * d) / L, y: hacia.y + ((hacia.y - de.y) * d) / L };
  };
  const n = pares.length;
  const paso = Math.max(1, Math.round(cfg.corridaLargoMm / (cfg.satinEspaciadoMm / 2)));
  const variantes: PuntoDeTrazo[][] = [];
  for (let r = 0; r < 8; r += 1) {
    const i0 = Math.floor((r * n) / 8);
    for (const sentido of [1, -1]) {
      const idx = Array.from({ length: n + 1 }, (_, k) => (((i0 + sentido * k) % n) + n) % n);
      const base = idx
        .filter((_, k) => k % paso === 0 || k === n)
        .map((i) => ({
          x: (pares[i]!.p.x + pares[i]!.q.x) / 2,
          y: (pares[i]!.p.y + pares[i]!.q.y) / 2,
        }));
      const cara = idx.map((i, k) => {
        const { p, q } = pares[i]!;
        return k % 2 === 0 ? alargar(q, p, comp) : alargar(p, q, comp);
      });
      variantes.push([...marcar(base, "base"), ...marcar(cara, "cara")]);
    }
  }
  return {
    tipo: "satin-anillo",
    anguloGrados: null,
    anchoMm: ancho,
    base: "corrida al centro",
    grupos: [[{ variantes }]],
  };
}

/* ── Corrida ────────────────────────────────────────────────────────────── */

function corrida(f: Forma, cfg: ConfigDePuntadas, ancho: number): ObjetoGenerado {
  const bloques: BloqueDeTrazo[] = [f.exterior, ...f.huecos].map((anillo) => {
    let lazo = remuestrear([...anillo, anillo[0]!], cfg.corridaLargoMm);
    if (cfg.corridaFrijol) {
      /* Frijol: cada puntada se hace ida, vuelta e ida: tres hilos en la
       * misma línea. */
      const triple: Pt[] = [lazo[0]!];
      for (let i = 1; i < lazo.length; i += 1) triple.push(lazo[i]!, lazo[i - 1]!, lazo[i]!);
      lazo = triple;
    }
    return { variantes: [marcar(lazo, "cara"), marcar([...lazo].reverse(), "cara")] };
  });
  return {
    tipo: "corrida",
    anguloGrados: null,
    anchoMm: ancho,
    base: "sin base",
    grupos: [bloques],
  };
}

/** Decide el tipo de puntada de una forma y genera sus trazos. */
export function generarObjeto(f: Forma, cfg: ConfigDePuntadas): ObjetoGenerado {
  const grosor = grosorMedio(f);
  if (grosor < cfg.corridaMaxAnchoMm) return corrida(f, cfg, grosor);
  const anillo = satinDeAnillo(f, cfg);
  if (anillo) return anillo;
  /* El ángulo de satín es el que deja el tramo más largo más corto. Se mide
   * con filas ralas (0.5 mm): sólo se busca el ancho, no la puntada. */
  let mejor = { ang: 0, ancho: Infinity };
  for (let g = 0; g < 180; g += 15) {
    const w = tramoMasLargo(f, (g * Math.PI) / 180, 0.5);
    if (w < mejor.ancho) mejor = { ang: g, ancho: w };
  }
  if (mejor.ancho <= cfg.satinMaxMm) return satinPorAngulo(f, mejor.ang, mejor.ancho, cfg);
  return tatami(f, cfg, mejor.ancho);
}
