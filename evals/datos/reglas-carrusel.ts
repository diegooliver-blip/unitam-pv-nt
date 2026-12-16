import {
  INERCIA_MS,
  RADIO,
  SALTO_MAXIMO,
  VELOCIDAD_DE_GESTO,
  caminoCorto,
  destinoConInercia,
  indiceCircular,
  lugarDelSlot,
  medidasDelEscenario,
  pasoDeResorte,
  ventana,
  vistaGuardada,
} from "@/lib/catalogo/carrusel";

/* EL CARRUSEL DEL CATÁLOGO (Diego, 2026-12-16: «una prenda única al centro y
 * si arrastro hacia la izquierda se va cambiando la siguiente y la siguiente,
 * y regresando a la derecha, rotativo»). La lógica pura: índice circular,
 * camino corto, dónde se asienta al soltar, el resorte y dónde se pinta cada
 * lugar. Correr: `npx tsx evals/datos/reglas-carrusel.ts`. */

let fallas = 0;
const comprobar = (nombre: string, ok: boolean, detalle = "") => {
  console.log(`${ok ? "ok " : "FALLA"}  ${nombre}${detalle ? ` · ${detalle}` : ""}`);
  if (!ok) fallas++;
};

/* ── La vista guardada ───────────────────────────────────────────────────── */
comprobar("sin nada guardado → carrusel", vistaGuardada(null) === "carrusel");
comprobar("«cuadricula» guardada → cuadrícula", vistaGuardada("cuadricula") === "cuadricula");
comprobar("un valor que no se entiende → carrusel", vistaGuardada("lista") === "carrusel");

/* ── Rotativo ────────────────────────────────────────────────────────────── */
comprobar("la posición 0 es la primera", indiceCircular(0, 608) === 0);
comprobar("antes de la primera está la última", indiceCircular(-1, 608) === 607);
comprobar("después de la última está la primera", indiceCircular(608, 608) === 0);
comprobar("varias vueltas atrás", indiceCircular(-1217, 608) === 607);
comprobar("a medio arrastre cuenta la más cercana", indiceCircular(4.6, 608) === 5);
comprobar("sin prendas no truena", indiceCircular(3, 0) === 0);
comprobar("el índice nunca es -0", Object.is(indiceCircular(-608, 608), 0));

comprobar(
  "de la última a la primera es un paso adelante",
  caminoCorto(607, 0, 608) === 608,
  String(caminoCorto(607, 0, 608)),
);
comprobar("de la primera a la última es un paso atrás", caminoCorto(0, 607, 608) === -1);
comprobar("a una cercana, directo", caminoCorto(10, 14, 608) === 14);
comprobar(
  "tras dar vueltas, el camino sigue siendo el corto",
  caminoCorto(1216 + 3, 5, 608) === 1216 + 5,
);
comprobar("a la misma prenda no se mueve", caminoCorto(42, 42, 608) === 42);

/* ── Dónde se asienta al soltar ──────────────────────────────────────────── */
const n = 86;
comprobar("soltar quieto a 0.3 → regresa a la de salida", destinoConInercia(0.3, 0, 0, n) === 0);
comprobar("soltar quieto a 0.6 → la siguiente (imán)", destinoConInercia(0.6, 0, 0, n) === 1);
comprobar("soltar quieto a -0.6 → la anterior", destinoConInercia(-0.6, 0, 0, n) === -1);
comprobar(
  "gesto corto y decidido avanza una",
  destinoConInercia(0.08, VELOCIDAD_DE_GESTO * 1.2, 0, n) === 1,
);
comprobar(
  "gesto corto hacia atrás regresa una",
  destinoConInercia(-0.08, -VELOCIDAD_DE_GESTO * 1.2, 0, n) === -1,
);
comprobar(
  "un temblor del dedo no cambia de prenda",
  destinoConInercia(0.05, VELOCIDAD_DE_GESTO * 0.5, 0, n) === 0,
);
const rapido = destinoConInercia(1.2, 0.012, 0, n);
comprobar("un arrastre rápido salta varias", rapido >= 4, String(rapido));
comprobar(
  "por rápido que sea, no pasa del tope",
  destinoConInercia(2, 1, 0, n) === SALTO_MAXIMO &&
    destinoConInercia(-2, -1, 0, n) === -SALTO_MAXIMO,
);
comprobar(
  "arrastrar atrás y soltar hacia adelante vuelve a la de salida",
  destinoConInercia(-0.6, VELOCIDAD_DE_GESTO * 1.5, 0, n) === 0,
);
comprobar(
  "soltar con velocidad hacia adelante nunca asienta atrás de donde va",
  destinoConInercia(1.4, VELOCIDAD_DE_GESTO, 0, n) === 2,
);
comprobar("siempre se asienta en una prenda entera", Number.isInteger(rapido));
comprobar("con una sola prenda no hay a dónde ir", destinoConInercia(0.9, 0.02, 0, 1) === 0);
comprobar(
  "desde la última, avanzar da la vuelta a la primera",
  indiceCircular(destinoConInercia(85.6, 0, 85, n), n) === 0,
);
comprobar("la inercia dura lo declarado", INERCIA_MS > 0 && INERCIA_MS <= 500);

/* ── El resorte ──────────────────────────────────────────────────────────── */
{
  let x = 0;
  let v = 0;
  let cuadros = 0;
  let pasado = 0;
  let reposo = false;
  while (!reposo && cuadros < 600) {
    const e = pasoDeResorte(x, v, 1, 1000 / 60);
    x = e.x;
    v = e.v;
    reposo = e.reposo;
    pasado = Math.max(pasado, x - 1);
    cuadros++;
  }
  comprobar("el resorte llega y se detiene", reposo && x === 1, `${cuadros} cuadros`);
  comprobar("en menos de un segundo", cuadros <= 60, `${cuadros} cuadros`);
  comprobar("sin pasarse de forma visible", pasado < 0.01, pasado.toFixed(4));
}
{
  const e = pasoDeResorte(0, 0, 1, 5000);
  comprobar(
    "un cuadro larguísimo (pestaña dormida) no lo dispara",
    Number.isFinite(e.x) && e.x >= 0 && e.x <= 1.01,
    String(e.x),
  );
}
{
  let x = 0;
  let v = 12;
  let reposo = false;
  for (let i = 0; i < 600 && !reposo; i++) ({ x, v, reposo } = pasoDeResorte(x, v, 3, 1000 / 60));
  comprobar("con la velocidad del dedo también se asienta en el destino", reposo && x === 3);
}

/* ── Lo montado ──────────────────────────────────────────────────────────── */
comprobar("con 608 prendas se montan 7, no 608", ventana(608).length === 2 * RADIO + 1);
comprobar("con una, sólo el centro", ventana(1).join() === "0");
comprobar("con dos, ninguna repetida", ventana(2).join() === "0,1");
comprobar("con tres, una a cada lado", ventana(3).join() === "-1,0,1");
comprobar("sin prendas, nada", ventana(0).length === 0);
comprobar(
  "nunca se repite una prenda en la ventana",
  [1, 2, 3, 4, 5, 6, 7, 8, 608].every((k) => {
    const idx = ventana(k).map((o) => indiceCircular(o, k));
    return new Set(idx).size === idx.length;
  }),
);

/* ── Dónde se pinta cada lugar ───────────────────────────────────────────── */
const { centro, paso, pasoLejano } = medidasDelEscenario(1720, 520);
const c = lugarDelSlot(0, paso, pasoLejano);
const v1 = lugarDelSlot(1, paso, pasoLejano);
const v2 = lugarDelSlot(2, paso, pasoLejano);
const v3 = lugarDelSlot(3, paso, pasoLejano);
comprobar(
  "el centro: en su sitio, entero y enfocado",
  c.x === 0 && c.escala === 1 && c.opacidad === 1 && c.foco === 1,
);
comprobar(
  "la vecina: más chica, atenuada y sin sombra",
  v1.escala < 0.8 && v1.opacidad < 1 && v1.opacidad > 0.3 && v1.foco === 0,
);
comprobar(
  "más lejos, más chica y más apagada (profundidad)",
  v2.escala < v1.escala && v2.opacidad < v1.opacidad && v3.opacidad === 0,
);
comprobar("el centro queda encima de sus vecinas", c.capa > v1.capa && v1.capa > v2.capa);
comprobar(
  "simétrico: izquierda y derecha se ven igual",
  lugarDelSlot(-1, paso, pasoLejano).x === -v1.x &&
    lugarDelSlot(-1, paso, pasoLejano).escala === v1.escala,
);
comprobar(
  "el centro sigue al dedo 1:1 (un paso de arrastre = una prenda)",
  Math.abs(lugarDelSlot(0.25, paso, pasoLejano).x - 0.25 * paso) < 1e-9,
);
comprobar(
  "la vecina no se encima en la del centro",
  v1.x - (centro * v1.escala) / 2 >= centro / 2,
  `${(v1.x - (centro * v1.escala) / 2).toFixed(0)} ≥ ${(centro / 2).toFixed(0)}`,
);
comprobar(
  "a 1920×1080 la vecina asoma completa dentro del escenario",
  v1.x + (centro * v1.escala) / 2 <= 1720 / 2,
);
{
  const iPad = medidasDelEscenario(968, 380);
  const vecina = lugarDelSlot(1, iPad.paso, iPad.pasoLejano);
  comprobar(
    "en el iPad (1080×810) la vecina también cabe",
    vecina.x + (iPad.centro * vecina.escala) / 2 <= 968 / 2,
    `${(vecina.x + (iPad.centro * vecina.escala) / 2).toFixed(0)} ≤ 484`,
  );
}
comprobar(
  "la foto del centro ocupa la mayor parte del alto (3:4)",
  centro >= 520 * 0.75,
  `${centro.toFixed(0)} px de ancho para 520 de alto`,
);

if (fallas > 0) {
  console.error(`\n${fallas} regla(s) del carrusel fallaron.`);
  process.exit(1);
}
console.log("\nreglas-carrusel: todo en orden.");
