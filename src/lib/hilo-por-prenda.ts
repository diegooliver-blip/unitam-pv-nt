import { asignarHilo, type AreaDelLogo, type MapaDeHilos } from "@/lib/hilos-mapa";
import { bordadosDeRenglon, type Eleccion, type Partida } from "@/lib/calculo";
import { leerRgb, type Hilo, type Rgb } from "@/lib/logo-compilador";
import { conTodosLosJuegos, renglonesPorGrupo } from "@/lib/personalizacion/grupos-de-piezas";

/* COLOR DE HILO DEL BORDADO, POR PRENDA (Diego, 2026-10-21).
 *
 * «En la hoja del resumen (5.1), en cada ficha de cada prenda, en EDITAR ESTA
 * PRENDA: si el cliente escoge otro color de hilo, que del CATÁLOGO DE HILOS
 * escojan uno nuevo y se especifique cuál es; la imagen se actualiza».
 *
 * Dónde se guarda: en el MISMO `mapaHilos` de la elección —el campo que ya
 * leen el alta del NT (`hilosParaElNt` / `hilosDeMapa`), el plan JSON, el PDF
 * y la ficha—. No hay un segundo campo de hilos. Sólo se toca la partida que
 * se edita: el mismo logotipo en otra prenda conserva su mapa.
 *
 * Qué NO cambia: ningún monto. El precio del bordado es lista × técnica ×
 * tamaño (calculo.ts); el hilo no entra en la cuenta. */

/** Los bordados de logotipo de la partida, una vez por posición, con el mapa
 *  de hilos que hoy tienen (el primero que lo traiga, como `plan-json.ts`). */
export type BordadoConHilos = {
  posicion: string;
  eleccion: Eleccion;
  mapa: MapaDeHilos | null;
};

export function bordadosConHilos(p: Partida): BordadoConHilos[] {
  const out = new Map<string, BordadoConHilos>();
  /* Grupos de piezas (2026-12-09): se ven los logotipos de TODOS los grupos.
   * Dos grupos pueden llevar logotipos distintos en la misma posición: cada
   * uno sale (la llave suma el logotipo sólo en ese caso). Sin grupos, los
   * mismos renglones y una entrada por posición, como siempre. */
  for (const r of renglonesPorGrupo(p.renglones)) {
    if (r.cantidad <= 0) continue;
    const cuentan = new Set(bordadosDeRenglon(r));
    for (const [posicion, e] of Object.entries(r.elecciones)) {
      if (!cuentan.has(e) || e.modo !== "imagen" || !e.logo) continue;
      const primero = out.get(posicion);
      const llave =
        primero && primero.eleccion.logo !== e.logo ? `${posicion}\u0000${e.logo}` : posicion;
      const ya = out.get(llave);
      if (!ya) out.set(llave, { posicion, eleccion: e, mapa: e.mapaHilos ?? null });
      else if (!ya.mapa && e.mapaHilos) ya.mapa = e.mapaHilos;
    }
  }
  return [...out.values()];
}

/** Cambia el hilo de UN área y anota cuál traía. Volver al hilo original
 *  quita la marca. La confirmación del mapa se conserva: el cambio lo hace
 *  quien atiende, a propósito, con el hilo nombrado. */
export function cambiarHiloDelArea(mapa: MapaDeHilos, areaId: string, hilo: Hilo): MapaDeHilos {
  const a = mapa.areas.find((x) => x.id === areaId);
  if (!a || a.hiloClave === hilo.clave) return mapa;
  const antes = a.cambioEnHoja ?? { clave: a.hiloClave, nombre: a.hiloNombre, rgb: a.hiloRgb };
  const m = asignarHilo(mapa, areaId, hilo);
  return {
    ...m,
    confirmado: mapa.confirmado,
    areas: m.areas.map((x) => {
      if (x.id !== areaId) return x;
      const { cambioEnHoja: _, ...resto } = x;
      return antes.clave === hilo.clave ? resto : { ...resto, cambioEnHoja: antes };
    }),
  };
}

/** La partida con el mapa nuevo en TODAS sus tallas para esa posición (el
 *  mismo logotipo). Las demás partidas no se tocan: esto recibe una sola. */
export function conMapaEnLaPartida(
  p: Partida,
  posicion: string,
  logo: string,
  mapa: MapaDeHilos,
  /** Comentario 8 (2026-12-21): la elección que se edita. Sólo se escriben
   *  las piezas de SU combinación de hilos; sin ella, las de la BASE. Las de
   *  otra combinación conservan los suyos. Con una sola combinación (ninguna
   *  pieza trae `combinacionId`) es lo mismo de siempre. */
  referencia?: Pick<Eleccion, "combinacionId">,
): Partida {
  const combinacion = referencia?.combinacionId ?? "";
  return {
    ...p,
    /* El mapa es del LOGOTIPO: queda en todas sus apariciones de la partida,
     * también en los grupos apartados (2026-12-09). */
    renglones: p.renglones.map((r) =>
      conTodosLosJuegos(r, (juego) => {
        const e = juego[posicion];
        if (!e || e.logo !== logo) return juego;
        if ((e.combinacionId ?? "") !== combinacion) return juego;
        return { ...juego, [posicion]: { ...e, mapaHilos: mapa } };
      }),
    ),
  };
}

/** Las áreas que se pintan con otro color: las cambiadas en la hoja y con
 *  RGB del catálogo. Un hilo sin RGB (color no capturado en el ERP) no se
 *  pinta: se nombra, pero no se inventa su color. */
export function cambiosQueSePintan(
  mapa: MapaDeHilos | null | undefined,
): { de: Rgb; a: Rgb; area: AreaDelLogo }[] {
  if (!mapa) return [];
  const out: { de: Rgb; a: Rgb; area: AreaDelLogo }[] = [];
  for (const area of mapa.areas) {
    if (!hiloElegido(area) || area.poblacion <= 0 || !area.hiloRgb) continue;
    const a = leerRgb(area.hiloRgb);
    if (a) out.push({ de: area.color, a, area });
  }
  return out;
}

/** EL HILO QUE ESCOGIÓ UNA PERSONA MANDA SOBRE EL COLOR DEL ARTE (Diego,
 *  2026-11-16: «el color del hilo no se actualiza en la previsualización»).
 *  Dos caminos lo eligen: la hoja 5.1 (`cambioEnHoja`) y el estudio de hilos
 *  «Hilos y fondo» (`asignarHilo` → origen "manual"). Antes sólo contaba la
 *  hoja, y el hilo puesto en el estudio no se veía en la prenda. El sugerido
 *  por el sistema no recolorea: el arte se ve como se subió. */
export function hiloElegido(area: AreaDelLogo): boolean {
  return Boolean(area.cambioEnHoja) || area.origen === "manual";
}

/** Los colores con los que se VE cada área (la paleta del motor HD y del
 *  bordado realista): el del hilo elegido si se pinta, si no el del arte.
 *  Ningún color nuevo: sólo arte o RGB del catálogo de hilos. */
export function coloresQueSeVen(mapa: MapaDeHilos | null | undefined): Rgb[] | undefined {
  if (!mapa?.areas.length) return undefined;
  const pintadas = new Map(cambiosQueSePintan(mapa).map((c) => [c.area.id, c.a]));
  return mapa.areas.map((a) => pintadas.get(a.id) ?? a.color);
}

/** Huella corta de los cambios: llave de caché y data-atributo de la imagen. */
export function huellaDeCambios(mapa: MapaDeHilos | null | undefined): string {
  return cambiosQueSePintan(mapa)
    .map((c) => `${c.area.id}:${c.area.hiloClave}:${c.a.r},${c.a.g},${c.a.b}`)
    .join("|");
}

/** RECOLOREA LOS PÍXELES, en su lugar. Cada píxel visible se asigna al color
 *  más cercano entre las áreas del arte (y el fondo, si lo hay); si esa área
 *  cambió de hilo, se desplaza por la diferencia (hilo nuevo − color del
 *  área): así se conservan sombras y bordes suaves del dibujo. */
export function recolorearPixeles(
  d: Uint8ClampedArray,
  areas: readonly AreaDelLogo[],
  mapa: MapaDeHilos,
  fondo: Rgb | null,
): number {
  const cambios = new Map(cambiosQueSePintan(mapa).map((c) => [c.area.id, c]));
  if (cambios.size === 0) return 0;
  const refs = areas.filter((a) => a.poblacion > 0);
  /* Un arte recortado al ras trae la tinta en las esquinas: ahí el «fondo» es
   * un color del logotipo y no se aparta. */
  const f0 = fondo;
  if (
    f0 &&
    refs.some(
      (a) => (a.color.r - f0.r) ** 2 + (a.color.g - f0.g) ** 2 + (a.color.b - f0.b) ** 2 < 900,
    )
  )
    fondo = null;
  let tocados = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3]! === 0) continue;
    const r = d[i]!,
      g = d[i + 1]!,
      b = d[i + 2]!;
    let mejor: AreaDelLogo | null = null;
    let dist = fondo ? (fondo.r - r) ** 2 + (fondo.g - g) ** 2 + (fondo.b - b) ** 2 : Infinity;
    for (const a of refs) {
      const x = (a.color.r - r) ** 2 + (a.color.g - g) ** 2 + (a.color.b - b) ** 2;
      if (x < dist) {
        dist = x;
        mejor = a;
      }
    }
    const c = mejor ? cambios.get(mejor.id) : undefined;
    if (!c) continue;
    d[i] = Math.max(0, Math.min(255, r + c.a.r - c.de.r));
    d[i + 1] = Math.max(0, Math.min(255, g + c.a.g - c.de.g));
    d[i + 2] = Math.max(0, Math.min(255, b + c.a.b - c.de.b));
    tocados++;
  }
  return tocados;
}
