import {
  ajustarLogotipo,
  buscarPosicion,
  escalarAlMaximo,
  esFallo,
  maximoDe,
  maximoParaElArte,
} from "@/lib/ajuste-logo";
let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* El logotipo arranca encuadrado en el bastidor.
 *
 * Es la regla que el mostrador pidió con todas sus letras: el arte del cliente
 * se recorta y se escala al máximo del aro de la posición elegida, sin pasarse
 * nunca del tope de esa posición en esa talla. Lo que se comprueba aquí es que
 * el resultado TOCA el bastidor y no lo pasa, en los dos modos de medida del
 * ERP, y que la proporción del arte sobrevive intacta.
 */

const ARO13 = {
  modo: "diametro",
  aroCm: 13,
  anchoCm: null,
  altoCm: null,
  talla: "0L",
  modoConfirmado: true,
} as const;
const LIBRE = {
  modo: "ancho-y-alto",
  aroCm: null,
  anchoCm: 28,
  altoCm: 27,
  talla: "0L",
  modoConfirmado: false,
} as const;

/* ── Con aro: la diagonal toca el bastidor ───────────────────────────────── */

const ancho3a1 = escalarAlMaximo(ARO13, 3)!;
comprobar("con aro se devuelve una medida", ancho3a1 != null);
const diagonal = Math.sqrt(ancho3a1.anchoCm ** 2 + ancho3a1.altoCm ** 2);
comprobar(
  `la diagonal (${diagonal.toFixed(2)}) toca el aro de 13 sin pasarlo`,
  diagonal <= 13 && diagonal > 12.8,
);
comprobar(
  "la proporción 3:1 del arte sobrevive",
  Math.abs(ancho3a1.anchoCm / ancho3a1.altoCm - 3) < 0.05,
);
comprobar(
  "y el lado mayor tampoco pasa el tope del ERP",
  Math.max(ancho3a1.anchoCm, ancho3a1.altoCm) <= 13,
);

const cuadrado = escalarAlMaximo(ARO13, 1)!;
comprobar(
  "un logotipo cuadrado queda inscrito, no del ancho del aro",
  Math.abs(cuadrado.anchoCm - 13 / Math.SQRT2) < 0.1,
);

/* ── En centímetros libres: topa el lado que topa primero ────────────────── */

const apaisado = escalarAlMaximo(LIBRE, 4)!;
comprobar("28 × 27 con arte 4:1 topa por el ancho", apaisado.anchoCm === 28);
comprobar("y el alto sale de la proporción", Math.abs(apaisado.altoCm - 7) < 0.1);

const vertical = escalarAlMaximo(LIBRE, 0.5)!;
comprobar("un arte vertical topa por el alto", vertical.altoCm === 27);
comprobar("y su ancho no pasa el máximo", vertical.anchoCm <= 28);

/* ── Sin dato no se inventa una medida ───────────────────────────────────── */

comprobar("proporción inválida no devuelve medida", escalarAlMaximo(ARO13, 0) === null);
comprobar("proporción no finita tampoco", escalarAlMaximo(ARO13, Number.NaN) === null);
comprobar(
  "un máximo sin ningún número tampoco",
  escalarAlMaximo(
    {
      modo: "ancho-y-alto",
      aroCm: null,
      anchoCm: null,
      altoCm: null,
      talla: "0L",
      modoConfirmado: false,
    },
    2,
  ) === null,
);

/* ── Entrando por la clave de la posición, como lo hace la pantalla ──────── */

const pecho = buscarPosicion("0801DZ");
comprobar("la posición de pecho izquierdo existe en el catálogo", pecho !== null);
if (pecho) {
  const talla = Object.keys(pecho.medidas)[0]!;
  const porClave = maximoParaElArte("0801DZ", talla, 3);
  comprobar("maximoParaElArte resuelve por clave y talla", porClave !== null);
  const directo = escalarAlMaximo(maximoDe(pecho, talla)!, 3);
  comprobar(
    "y da lo mismo que escalarAlMaximo con el máximo de esa talla",
    porClave!.medida.anchoCm === directo!.anchoCm,
  );
  comprobar(
    "una talla sin medida capturada no hereda la de otra",
    maximoParaElArte("0801DZ", "ZZ", 3) === null,
  );
}

/* ── El ajuste completo lo declara en su output ──────────────────────────── */

const r = ajustarLogotipo({
  anchoCm: 2,
  altoCm: 0.7,
  posicion: "0801DZ",
  talla: "0L",
  modelo: "PLCGCCFJ62",
  tipo: 1,
  lista: "MENUDEO",
  alMaximo: true,
});
comprobar("el ajuste al máximo no falla", !esFallo(r));
if (!esFallo(r)) {
  comprobar("agrandó un arte que llegaba chico", r.final.anchoCm > 2);
  comprobar(
    "y lo dice en los cambios",
    r.cambios.some((c) => c.id === "escalado-al-maximo"),
  );
  comprobar(
    "sin contradecirse con un «no se cambió la medida»",
    !r.cambios.some((c) => c.id === "cabia-tal-cual"),
  );
  const d = Math.sqrt(r.final.anchoCm ** 2 + r.final.altoCm ** 2);
  comprobar(
    `el resultado (diagonal ${d.toFixed(2)}) sigue dentro del aro`,
    d <= r.maximo.aroCm! + 0.05,
  );
}

/* Sin `alMaximo` NO se amplía: la medida que llega dada se respeta. */
const sinTocar = ajustarLogotipo({
  anchoCm: 2,
  altoCm: 0.7,
  posicion: "0801DZ",
  talla: "0L",
  modelo: "PLCGCCFJ62",
  tipo: 1,
  lista: "MENUDEO",
});
comprobar(
  "sin alMaximo el arte chico se queda chico",
  !esFallo(sinTocar) && sinTocar.final.anchoCm === 2,
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
