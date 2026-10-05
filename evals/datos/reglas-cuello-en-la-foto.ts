import { encuadreDe, encuadreEnVista } from "@/lib/bordado";
import { cuelloDeLaClase, PCT_POR_CM_FRENTE, posicionesDelMapa } from "@/lib/mapa-de-posiciones";

/* EL CUELLO SOBRE LA FOTO · «no se borda correctamente en la posición del
 * cuello» (dueño, 2026-10-05).
 *
 * El bordado del pico del cuello va en la HOJA EXTERIOR del cuello, cerca de su
 * punta, chico y con la inclinación de la hoja. Las cifras salen de medir con
 * rejilla al 1 % tres fotos de camisa ya recortadas a 3:4 (CAEJSMLB5502C,
 * CACSMC0A2203C, CAEJSMCO0101C); ver CALIBRACIÓN DEL CUELLO en
 * `src/lib/mapa-de-posiciones.ts`. Si alguien vuelve a poner el cuello en
 * x 37/63 % y 11 % —fuera de la camisa, sobre el hombro— esto truena. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* La hoja del cuello en la foto, medida: x 39→43.5 % (y 11→23 %) la de la
 * izquierda de la foto; espejo en la otra. */
const HOJA = { xMin: 40, xMax: 45, yMin: 16, yMax: 23 };

for (const sku of ["CAEJSMLB5502C", "CACSMC0A2203C"]) {
  const filas = posicionesDelMapa(sku);
  for (const [nombre, lado] of [
    ["Cuello derecho", -1],
    ["Cuello izquierdo", 1],
  ] as const) {
    const f = filas.find((x) => x.nombre === nombre);
    comprobar(`${sku} ofrece ${nombre}`, Boolean(f));
    if (!f) continue;
    const e = encuadreEnVista(f, "Frente");
    /* En espejo: el izquierdo del cliente cae a la DERECHA de la foto. */
    const x = lado < 0 ? e.xPct : 100 - e.xPct;
    comprobar(
      `${sku} ${nombre}: centro sobre la hoja exterior, cerca del pico`,
      x >= HOJA.xMin && x <= HOJA.xMax && e.yPct >= HOJA.yMin && e.yPct <= HOJA.yMax,
      `x ${e.xPct} %, y ${e.yPct} %`,
    );
    comprobar(
      `${sku} ${nombre}: lado correcto (izquierdo del cliente a la derecha de la foto)`,
      lado > 0 ? e.xPct > 50 : e.xPct < 50,
    );
    comprobar(
      `${sku} ${nombre}: inclinado con la hoja, 16° hacia el centro`,
      e.giroGrados === 16 * lado,
      `${e.giroGrados}°`,
    );
    comprobar(
      `${sku} ${nombre}: el ERP le da medida máxima`,
      f.maxCm != null && f.maxCm <= 5,
      `${f.maxCm} cm`,
    );
    if (f.maxCm != null) {
      comprobar(
        `${sku} ${nombre}: a escala real (maxCm × ${PCT_POR_CM_FRENTE.toFixed(3)} % por cm)`,
        Math.abs(e.anchoMaxPct - f.maxCm * PCT_POR_CM_FRENTE) < 0.01 && e.anchoMaxPct < 6,
        `${e.anchoMaxPct} % para ${f.maxCm} cm`,
      );
    }
    comprobar(
      `${sku} ${nombre}: vista de frente y la cámara se acerca`,
      f.vista === "Frente" && f.acercar,
    );
  }
  /* Lo demás no se inclina. */
  const pecho = filas.find((x) => x.nombre === "Pecho izquierdo")!;
  comprobar(`${sku} el pecho no se inclina`, encuadreEnVista(pecho, "Frente").giroGrados === 0);
}

/* La previa del /logotipo (`encuadreDe`): el pico ya no cae en el pecho. */
comprobar(
  "«LOGOTIPO LADO IZQUIERDO EN EL PICO» es cuello, no pecho izquierdo",
  encuadreDe("LOGOTIPO LADO IZQUIERDO EN EL PICO").nombre === "Cuello izquierdo",
  encuadreDe("LOGOTIPO LADO IZQUIERDO EN EL PICO").nombre,
);
comprobar(
  "«BORDAR LOGO LADO IZQ EN EL PICO DEL CUELLO» también",
  encuadreDe("BORDAR LOGO LADO IZQ EN EL PICO DEL CUELLO").nombre === "Cuello izquierdo",
);
comprobar(
  "«BORDAR LOGOTIPO EN PICO EL CUELLO LADO DERECHO» es cuello derecho",
  encuadreDe("BORDAR LOGOTIPO EN PICO EL CUELLO  LADO DERECHO").nombre === "Cuello derecho",
);
comprobar(
  "«… LADO IZQUIERDO A 15 CM DEL CUELLO» sigue siendo pecho",
  encuadreDe("LOGOTIPO LADO IZQUIERDO A 15 CM DEL CUELLO").nombre === "Pecho izquierdo",
  encuadreDe("LOGOTIPO LADO IZQUIERDO A 15 CM DEL CUELLO").nombre,
);
comprobar(
  "«CENTRADO EN ESPALDA A 9 CM. DEL CUELLO» sigue siendo espalda",
  encuadreDe("BORDAR LOGOTIPO CENTRADO EN ESPALDA A 9 CM. DEL CUELLO").nombre === "Espalda",
);

/* EL CUELLO POR CLASE (polo, 2026-10-05): en PLCSTPCJ6316C la hoja de la
 * izquierda de la foto va de (35, 6.5)–(47.5, 11) % a su pico en (38.5, 14) %;
 * la tapeta empieza en x 43.5–56 %, y 12 %. El logo va en la hoja, no en la
 * tapeta: centro x 38–43 % (espejo 57–62 %), y 10–13 %, giro ±24°. */
for (const [nombre, lado] of [
  ["Cuello derecho", -1],
  ["Cuello izquierdo", 1],
] as const) {
  const f = posicionesDelMapa("PLCSTPCJ6316C").find((x) => x.nombre === nombre);
  comprobar(`polo ofrece ${nombre}`, Boolean(f));
  if (!f) continue;
  const e = encuadreEnVista(f, "Frente");
  const x = lado < 0 ? e.xPct : 100 - e.xPct;
  comprobar(
    `polo ${nombre}: sobre la hoja del cuello, fuera de la tapeta`,
    x >= 38 && x <= 43 && e.yPct >= 10 && e.yPct <= 13 && x + e.anchoMaxPct / 2 < 43.5,
    `x ${e.xPct} %, y ${e.yPct} %, ancho ${e.anchoMaxPct} %`,
  );
  comprobar(
    `polo ${nombre}: inclinado con el borde de la hoja`,
    e.giroGrados === 24 * lado,
    `${e.giroGrados}°`,
  );
}
comprobar(
  "la camisa no cambia por la clase del polo",
  cuelloDeLaClase("CACSMC0A2203C", "Cuello derecho") === null,
);
comprobar(
  "el polo sí tiene su cuello",
  cuelloDeLaClase("PLCSTPCJ6316C", "Cuello izquierdo")?.x === 59.5,
);

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden");
process.exit(fallas ? 1 : 0);
