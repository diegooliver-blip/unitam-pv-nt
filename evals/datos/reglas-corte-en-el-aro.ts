import {
  aplicarArrastre,
  aplicarZoom,
  cabeEnElAro,
  clampEscala,
  confirmarCorte,
  encuadreInicial,
  escalaMaximaQueCabe,
  medidaDelEncuadre,
  motivoNoCabe,
  pxPorCm,
  type Encuadre,
  type TamanoArte,
} from "@/lib/corte-en-el-aro";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* El corte confirmado en el aro · el eslabón entre el arte ya recortado
 * (`Resultado.lista.png` + `Resultado.anchoCm`/`altoCm`) y todo lo que sigue.
 * Se prueba con un cuadrado de 6×6 cm porque con dos lados iguales la
 * diagonal y la escala máxima salen de una cuenta que se puede verificar a
 * mano: 6·√2 ≈ 8.485 cm de diagonal en un aro de 13 cm. */

const cuadrado6: TamanoArte = { anchoCm: 6, altoCm: 6 };

console.log("\n— La medida crece al agrandar, y se recalcula al vuelo —");

const base = encuadreInicial();
comprobar(
  "a escala 1 la medida es la del arte tal cual",
  (() => {
    const m = medidaDelEncuadre(cuadrado6, base);
    return m.anchoCm === 6 && m.altoCm === 6;
  })(),
);

const doble: Encuadre = { ...base, escala: 2 };
comprobar(
  "al doble de escala, el doble de centímetros",
  (() => {
    const m = medidaDelEncuadre(cuadrado6, doble);
    return m.anchoCm === 12 && m.altoCm === 12;
  })(),
);

const escalaCreciente = [1, 1.2, 1.5, 1.9].map(
  (escala) => medidaDelEncuadre(cuadrado6, { ...base, escala }).anchoCm,
);
comprobar(
  "la medida crece de forma monótona con la escala",
  escalaCreciente.every((v, i) => i === 0 || v > escalaCreciente[i - 1]!),
  escalaCreciente.join(", "),
);

console.log("\n— El truncado es a un decimal, y SE TRUNCA, no se redondea —");

// 10 cm de ancho × 0.745 de escala = 7.45 exacto: redondear subiría a 7.5,
// truncar se queda en 7.4. Es justo la diferencia que importa.
const artePara745: TamanoArte = { anchoCm: 10, altoCm: 10 };
const medida745 = medidaDelEncuadre(artePara745, { ...base, escala: 0.745 });
comprobar(
  "7.45 cm truncados quedan en 7.4, no en 7.5",
  medida745.anchoCm === 7.4,
  String(medida745.anchoCm),
);

console.log("\n— Centrado, la regla es la diagonal contra el diámetro —");

// A escala 1, diagonal = 8.485 cm < 13 cm de aro: cabe.
comprobar("un arte de 6×6 cabe en el aro de 13 cm a escala 1", cabeEnElAro(cuadrado6, 13, base));
comprobar("sin motivo cuando sí cabe", motivoNoCabe(cuadrado6, 13, base) === null);

// A escala 1.5 la caja es 9×9, diagonal 12.73 cm: todavía cabe (por poco).
comprobar(
  "a escala 1.5 (9×9, diagonal 12.73) todavía cabe en el aro de 13",
  cabeEnElAro(cuadrado6, 13, { ...base, escala: 1.5 }),
);

// A escala 1.6 la caja es 9.6×9.6, diagonal 13.576 cm: ya no cabe.
const seSale = { ...base, escala: 1.6 };
comprobar(
  "a escala 1.6 (9.6×9.6, diagonal 13.58) ya no cabe en el aro de 13",
  !cabeEnElAro(cuadrado6, 13, seSale),
);

console.log("\n— Cuando se sale, se dice con todas sus letras —");

const motivo = motivoNoCabe(cuadrado6, 13, seSale);
comprobar("hay un motivo cuando no cabe", motivo !== null);
comprobar("el motivo nombra el aro", !!motivo && motivo.includes("aro de 13 cm"));
comprobar(
  "el motivo trae la medida real, no un genérico",
  !!motivo && motivo.includes("9.6"),
  motivo ?? "",
);

console.log("\n— La escala máxima que cabe, centrado —");

// Centrado: escalaMaxima = 13 / (6·√2) = 13 / 8.485281... = 1.532032...
const escalaMaximaCentrada = escalaMaximaQueCabe(cuadrado6, 13, {
  desplazamientoXCm: 0,
  desplazamientoYCm: 0,
});
comprobar(
  "la escala máxima centrada es ~1.532",
  Math.abs(escalaMaximaCentrada - 13 / (6 * Math.sqrt(2))) < 1e-9,
  String(escalaMaximaCentrada),
);
comprobar(
  "justo en la escala máxima, el encuadre SÍ cabe",
  cabeEnElAro(cuadrado6, 13, { ...base, escala: escalaMaximaCentrada }),
);
comprobar(
  "un poquito más allá de la escala máxima, ya NO cabe",
  !cabeEnElAro(cuadrado6, 13, { ...base, escala: escalaMaximaCentrada * 1.001 }),
);

console.log("\n— La escala máxima baja cuando el logo se corrió del centro —");

const escalaMaximaCorrida = escalaMaximaQueCabe(cuadrado6, 13, {
  desplazamientoXCm: 2,
  desplazamientoYCm: 0,
});
comprobar(
  "corrido 2 cm, la escala máxima es menor que centrado",
  escalaMaximaCorrida < escalaMaximaCentrada,
  `${escalaMaximaCorrida} vs ${escalaMaximaCentrada}`,
);
comprobar(
  "y justo en esa escala máxima corrida, el encuadre sigue cabiendo",
  cabeEnElAro(cuadrado6, 13, {
    escala: escalaMaximaCorrida,
    desplazamientoXCm: 2,
    desplazamientoYCm: 0,
  }),
);

console.log("\n— Desplazado tan lejos que ni el punto más chico cabe —");

comprobar(
  "a 20 cm del centro, en un aro de 13, la escala máxima es 0",
  escalaMaximaQueCabe(cuadrado6, 13, { desplazamientoXCm: 20, desplazamientoYCm: 0 }) === 0,
);

console.log("\n— El gesto de confirmar: entrega el encuadre, o dice por qué no —");

const okCentrado = confirmarCorte(cuadrado6, 13, base);
comprobar("confirma cuando cabe", okCentrado.ok === true);
if (okCentrado.ok) {
  comprobar("entrega la escala", okCentrado.encuadre.escala === 1);
  comprobar("entrega el desplazamiento", okCentrado.encuadre.desplazamientoXCm === 0);
  comprobar(
    "entrega la medida final truncada",
    okCentrado.encuadre.anchoCm === 6 && okCentrado.encuadre.altoCm === 6,
  );
}

const noConfirma = confirmarCorte(cuadrado6, 13, seSale);
comprobar("no confirma cuando no cabe", noConfirma.ok === false);
comprobar(
  "y el rechazo trae el motivo, no un booleano mudo",
  !noConfirma.ok && noConfirma.motivo.length > 0,
);

console.log("\n— Aro que el sistema no conoce: se declara, no se rompe —");

comprobar("un aro de 10 cm (no existe) no cabe nunca", !cabeEnElAro(cuadrado6, 10, base));
comprobar(
  "el motivo nombra los aros que sí existen",
  (motivoNoCabe(cuadrado6, 10, base) ?? "").includes("5.5"),
);
comprobar(
  "y confirmarCorte tampoco confirma con un aro desconocido",
  !confirmarCorte(cuadrado6, 10, base).ok,
);

console.log("\n— El piso de la escala: nunca se agranda hasta cero ni se voltea negativa —");

comprobar("clampEscala no deja bajar del piso", clampEscala(0.001) > 0);
comprobar("clampEscala no deja una escala negativa", clampEscala(-5) > 0);
comprobar(
  "aplicarZoom hacia abajo muchas veces no cruza el piso",
  (() => {
    let e = base;
    for (let i = 0; i < 200; i += 1) e = aplicarZoom(e, 0.5);
    return e.escala > 0;
  })(),
);
comprobar(
  "aplicarZoom con un factor inválido no cambia el encuadre",
  aplicarZoom(base, 0).escala === 1,
);

console.log("\n— Arrastrar es libre: no se frena aunque se vaya a salir —");

const corrido = aplicarArrastre(base, 50, 0);
comprobar("el arrastre no tiene tope: 50 cm se aplican tal cual", corrido.desplazamientoXCm === 50);
comprobar("y ese encuadre, claro, ya no cabe", !cabeEnElAro(cuadrado6, 13, corrido));

console.log("\n— El puente a píxeles para dibujar ─────────────────────────────");

comprobar("pxPorCm da un valor positivo con datos válidos", pxPorCm(13, 240) > 0);
comprobar("a mayor lienzo, más píxeles por centímetro", pxPorCm(13, 480) > pxPorCm(13, 240));
comprobar("con aro 0 no se divide entre cero: da 0", pxPorCm(0, 240) === 0);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
