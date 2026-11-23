import { SEPARACION_MAX_CM, SEPARACION_MIN_CM, SEPARACION_PASO_CM } from "@/lib/texto-separacion";

/* LO PURO DEL ARRASTRE DEL TEXTO (2026-11-23). Sin React: el centro del texto
 * que se arrastra (en % del alto de la prenda) contra la caja del logotipo da
 * el lado (arriba/abajo: cruza el centro del logo y cambia) y la separación en
 * cm con imán a 0.5, dentro de 0.5–10. Eval: evals/datos/reglas-arrastre-del-texto.ts. */

export type Caja = { cx: number; cy: number; ancho: number; alto: number };

export function separacionDelArrastre({
  centroPct,
  texto,
  logo,
  cmPorPct,
}: {
  centroPct: number;
  texto: Caja;
  logo: Caja;
  /** cm reales por cada 1 % del alto de la prenda. */
  cmPorPct: number;
}): { lado: "arriba" | "abajo"; separacionCm: number } {
  const lado = centroPct < logo.cy ? "arriba" : "abajo";
  const hueco =
    lado === "arriba"
      ? logo.cy - logo.alto / 2 - (centroPct + texto.alto / 2)
      : centroPct - texto.alto / 2 - (logo.cy + logo.alto / 2);
  const cm = Math.round((hueco * cmPorPct) / SEPARACION_PASO_CM) * SEPARACION_PASO_CM;
  return { lado, separacionCm: Math.min(SEPARACION_MAX_CM, Math.max(SEPARACION_MIN_CM, cm)) };
}

/** El acercamiento al grupo de cajas (en % de la prenda 3:4) dentro de un marco
 *  4:3: `z` veces el ancho, márgenes en % del ancho del marco (como VistaEnVivo). */
export function encuadreDelGrupo(
  cajas: readonly Caja[],
  maximo = 2.4,
  /** Ancho/alto del marco (4:3 por omisión; la prenda del texto usa 3:2). */
  aspecto = 4 / 3,
): { z: number; izquierda: number; arriba: number } {
  if (!cajas.length) return { z: 1, izquierda: 0, arriba: 0 };
  const x0 = Math.min(...cajas.map((c) => c.cx - c.ancho / 2));
  const x1 = Math.max(...cajas.map((c) => c.cx + c.ancho / 2));
  const y0 = Math.min(...cajas.map((c) => c.cy - c.alto / 2));
  const y1 = Math.max(...cajas.map((c) => c.cy + c.alto / 2));
  /* Aire para arrastrar hasta 10 cm: el grupo ocupa a lo más 84 % del ancho. */
  const z = Math.max(
    1,
    Math.min(
      maximo,
      84 / Math.max(x1 - x0, 1),
      (0.75 * (100 / aspecto)) / (4 / 3) / Math.max(y1 - y0, 1),
    ),
  );
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const izquierda = Math.min(0, Math.max(100 - 100 * z, 50 - cx * z));
  const arriba = Math.min(
    0,
    Math.max(100 / aspecto - 100 * z * (4 / 3), 50 / aspecto - cy * z * (4 / 3)),
  );
  return { z, izquierda, arriba };
}
