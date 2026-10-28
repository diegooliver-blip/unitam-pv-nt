import type { BordadoPreparado } from "@/components/erp/bordado/portal/realista/bordado-realista";

/* ── El cosido: el bordado entra a la prenda puntada por puntada ─────────
 *
 * Al tocar «Generar mi bordado personalizado» (uno de los 6 taps
 * intocables: el toque se queda igual) la vista bordada no aparece de golpe:
 * cada color entra a la tela barriendo en la dirección de su relleno, primero
 * la base (underlay) tenue y luego el hilo con su brillo, con un punto de luz
 * donde va la aguja. Al terminar queda EXACTAMENTE la imagen estática.
 *
 * APROXIMACIÓN DECLARADA: el orden real de colores sale del archivo de
 * máquina (DST/EMB), que no llega al PV. Aquí se cose por población del
 * color (el que más ocupa, primero), que es como suele digitalizarse, pero
 * no es el dato del digitalizador. Sólo visual: el arte al NT no cambia.
 */

/** Duración del cosido (= --duration-celebration de tokens.css). */
export const DURACION_COSIDO_MS = 2400;
/** Pasado este tiempo desde que el bordado QUEDÓ LISTO, ya no se re-cose
 *  (volver a la pantalla no repite la animación). */
const VIGENCIA_MS = 4000;
/** El toque deja de valer pasado esto (otro pedido, otra sesión). */
const VIGENCIA_TOQUE_MS = 10 * 60_000;

let selloDelToque = 0;
/** Cuándo quedó listo para pintar cada bordado de este toque (por llave). */
const inicios = new Map<string, number>();

/** Lo llama `generar()` en el mismo toque. Sólo sella el toque: el reloj del
 *  cosido arranca cuando el lienzo realista ya está preparado (en tablet
 *  preparar puede tardar más que la animación entera). */
export function marcarCosido(): void {
  selloDelToque = Date.now();
  inicios.clear();
}

/** El sello del último toque, o `undefined` si no hubo o ya caducó. */
export function cosidoVigente(ahora = Date.now()): number | undefined {
  return selloDelToque && ahora - selloDelToque < VIGENCIA_TOQUE_MS ? selloDelToque : undefined;
}

/** ¿Este bordado todavía se va a coser (o se está cosiendo)? Sólo lee. */
export function cosidoPendiente(sello: number, llave: string, ahora = Date.now()): boolean {
  if (sello !== selloDelToque) return false;
  const ya = inicios.get(llave);
  return ya === undefined || ahora - ya < VIGENCIA_MS;
}

/**
 * El instante en que empieza el cosido de `llave` para el toque `sello`: la
 * primera vez que se pide (el lienzo acaba de quedar listo) es AHORA; si se
 * vuelve a montar dentro de VIGENCIA_MS, sigue donde iba; después, o con un
 * toque viejo, `undefined` (no se re-cose).
 */
export function inicioDelCosido(
  sello: number,
  llave: string,
  ahora = Date.now(),
): number | undefined {
  if (sello !== selloDelToque) return undefined;
  const ya = inicios.get(llave);
  if (ya === undefined) {
    inicios.set(llave, ahora);
    return ahora;
  }
  return ahora - ya < VIGENCIA_MS ? ya : undefined;
}

export function prefiereSinMovimiento(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/**
 * Orden de cosido por píxel, 0..1 (−1 fuera del arte). Cada color ocupa una
 * ventana del tiempo proporcional a su área (orden por población, mayor
 * primero) y dentro de ella el hilo avanza a lo largo de un eje propio
 * (35° + 50°·k, el mismo ángulo de su relleno tatami), con 1 px de ruido.
 */
export function ordenDeCosido(p: BordadoPreparado): Float32Array {
  const { ancho: w, alto: h, base } = p;
  const n = w * h;
  const orden = new Float32Array(n).fill(-1);
  /* Cuantiza el color a 4 bits por canal: las regiones del arte. */
  const llaveDe = new Int32Array(n).fill(-1);
  const area = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (base[o + 3]! < 128) continue;
    const k = ((base[o]! >> 4) << 8) | ((base[o + 1]! >> 4) << 4) | (base[o + 2]! >> 4);
    llaveDe[i] = k;
    area.set(k, (area.get(k) ?? 0) + 1);
  }
  const total = [...area.values()].reduce((s, a) => s + a, 0) || 1;
  /* Colores con menos de 0.5 % del área se cosen junto con el borde (al final). */
  const colores = [...area.entries()].sort((a, b) => b[1] - a[1]);
  const ventana = new Map<number, { ini: number; largo: number; eje: [number, number] }>();
  let acumulado = 0;
  const chicos = colores.filter(([, a]) => a / total < 0.005);
  const grandes = colores.filter(([, a]) => a / total >= 0.005);
  grandes.forEach(([k, a], idx) => {
    const largo = (a / total) * 0.9;
    const ang = ((35 + 50 * idx) * Math.PI) / 180;
    ventana.set(k, { ini: acumulado, largo, eje: [Math.cos(ang), Math.sin(ang)] });
    acumulado += largo;
  });
  for (const [k] of chicos)
    ventana.set(k, { ini: acumulado, largo: 1 - acumulado, eje: [0.7071, 0.7071] });
  /* Rango de la proyección por color, para normalizar el barrido. */
  const minP = new Map<number, number>();
  const maxP = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    const k = llaveDe[i]!;
    if (k < 0) continue;
    const v = ventana.get(k)!;
    const pr = (i % w) * v.eje[0] + Math.floor(i / w) * v.eje[1];
    if (pr < (minP.get(k) ?? Infinity)) minP.set(k, pr);
    if (pr > (maxP.get(k) ?? -Infinity)) maxP.set(k, pr);
  }
  for (let i = 0; i < n; i++) {
    const k = llaveDe[i]!;
    if (k < 0) {
      if (base[i * 4 + 3]! > 0) orden[i] = 0.999; // borde suave: al final
      continue;
    }
    const v = ventana.get(k)!;
    const pr = (i % w) * v.eje[0] + Math.floor(i / w) * v.eje[1];
    const rango = Math.max(1, maxP.get(k)! - minP.get(k)!);
    const ruido = (((i * 2654435761) >>> 0) % 1000) / 1000 / rango; // ≈ 1 px
    const local = Math.min(1, (pr - minP.get(k)!) / rango + ruido);
    orden[i] = Math.min(0.999, v.ini + local * v.largo);
  }
  return orden;
}

/**
 * Pinta un cuadro del cosido en `salida` a partir del hilo final.
 * progreso ≥ 1 → copia exacta del final (la animación termina en la estática).
 */
export function cuadroDeCosido(
  final: Uint8ClampedArray,
  orden: Float32Array,
  progreso: number,
  salida: Uint8ClampedArray,
): void {
  if (progreso >= 1) {
    salida.set(final);
    return;
  }
  const base = 0.06; // la base (underlay) va un poco delante del hilo
  for (let i = 0; i < orden.length; i++) {
    const o = i * 4;
    const t = orden[i]!;
    if (t < 0) {
      salida[o + 3] = 0;
      continue;
    }
    salida[o] = final[o]!;
    salida[o + 1] = final[o + 1]!;
    salida[o + 2] = final[o + 2]!;
    if (t <= progreso) {
      /* Recién puesto: un destello que se apaga (la aguja y el hilo tenso). */
      const d = progreso - t;
      const brillo = d < 0.015 ? 1 - d / 0.015 : 0;
      if (brillo > 0) {
        salida[o] = final[o]! + (255 - final[o]!) * brillo * 0.7;
        salida[o + 1] = final[o + 1]! + (255 - final[o + 1]!) * brillo * 0.7;
        salida[o + 2] = final[o + 2]! + (255 - final[o + 2]!) * brillo * 0.7;
      }
      salida[o + 3] = final[o + 3]!;
    } else if (t <= progreso + base) {
      salida[o + 3] = final[o + 3]! * 0.3; // underlay tenue
    } else {
      salida[o + 3] = 0;
    }
  }
}

/* ── El cosido incremental ──────────────────────────────────────────────
 *
 * `cuadroDeCosido` recorre TODOS los píxeles en cada cuadro: a 2048 px (el
 * visor) son 4 M por cuadro en el hilo principal. El plan ordena los píxeles
 * por su turno UNA vez por bordado y cada cuadro toca sólo la franja que
 * cambia (el destello y la base, ≈ 7 % del arte); lo ya cosido se escribe una
 * sola vez. El resultado es el mismo cuadro que `cuadroDeCosido`. */

const CUBETAS = 1024;
const DESTELLO = 0.015;
const BASE = 0.06;

export type PlanDeCosido = {
  orden: Float32Array;
  /** Índices de píxel ordenados por turno (sólo los del arte). */
  indices: Uint32Array;
  /** Inicio de cada cubeta de turno en `indices` (CUBETAS + 1). */
  cortes: Uint32Array;
};

const PLANES = new WeakMap<BordadoPreparado, PlanDeCosido>();

/** El plan del bordado (se calcula una vez por bordado preparado). */
export function planDeCosido(p: BordadoPreparado): PlanDeCosido {
  const hay = PLANES.get(p);
  if (hay) return hay;
  const orden = ordenDeCosido(p);
  const cortes = new Uint32Array(CUBETAS + 1);
  for (let i = 0; i < orden.length; i++) {
    const t = orden[i]!;
    if (t >= 0) cortes[Math.min(CUBETAS - 1, Math.floor(t * CUBETAS)) + 1]!++;
  }
  for (let c = 1; c <= CUBETAS; c++) cortes[c] = cortes[c]! + cortes[c - 1]!;
  const indices = new Uint32Array(cortes[CUBETAS]!);
  const cursor = cortes.slice(0, CUBETAS);
  for (let i = 0; i < orden.length; i++) {
    const t = orden[i]!;
    if (t >= 0) indices[cursor[Math.min(CUBETAS - 1, Math.floor(t * CUBETAS))]!++] = i;
  }
  const plan = { orden, indices, cortes };
  PLANES.set(p, plan);
  return plan;
}

/** Un pintor de cuadros sobre `salida` (que empieza transparente). El
 *  progreso sólo avanza; con progreso ≥ 1 deja la copia exacta del final. */
export function pintorDeCosido(
  plan: PlanDeCosido,
  salida: Uint8ClampedArray,
): (final: Uint8ClampedArray, progreso: number) => void {
  const { orden, indices, cortes } = plan;
  let hecho = 0; // cubetas ya escritas en su color final
  const cubeta = (t: number) => Math.max(0, Math.min(CUBETAS, Math.floor(t * CUBETAS)));
  return (final, progreso) => {
    if (progreso >= 1) {
      salida.set(final);
      hecho = CUBETAS;
      return;
    }
    /* Lo que ya pasó el destello: color final, una sola vez. */
    const fin = cubeta(progreso - DESTELLO);
    for (let k = cortes[hecho]!; k < cortes[fin]!; k++) {
      const o = indices[k]! * 4;
      salida[o] = final[o]!;
      salida[o + 1] = final[o + 1]!;
      salida[o + 2] = final[o + 2]!;
      salida[o + 3] = final[o + 3]!;
    }
    hecho = Math.max(hecho, fin);
    /* La franja viva: destello de la aguja y la base tenue por delante. */
    const hasta = Math.min(CUBETAS, cubeta(progreso + BASE) + 1);
    for (let k = cortes[hecho]!; k < cortes[hasta]!; k++) {
      const i = indices[k]!;
      const o = i * 4;
      const t = orden[i]!;
      if (t <= progreso) {
        const d = progreso - t;
        const brillo = d < DESTELLO ? (1 - d / DESTELLO) * 0.7 : 0;
        salida[o] = final[o]! + (255 - final[o]!) * brillo;
        salida[o + 1] = final[o + 1]! + (255 - final[o + 1]!) * brillo;
        salida[o + 2] = final[o + 2]! + (255 - final[o + 2]!) * brillo;
        salida[o + 3] = final[o + 3]!;
      } else if (t <= progreso + BASE) {
        salida[o] = final[o]!;
        salida[o + 1] = final[o + 1]!;
        salida[o + 2] = final[o + 2]!;
        salida[o + 3] = final[o + 3]! * 0.3;
      }
    }
  };
}

/** Curva del avance (ease-out-expo suave): rápido al empezar, asienta al final. */
export function avance(ms: number, duracion = DURACION_COSIDO_MS): number {
  const x = Math.max(0, Math.min(1, ms / duracion));
  return x >= 1 ? 1 : 1 - Math.pow(2, -8 * x) * (1 - x * 0.2);
}
