import {
  ACCIONES_SOBRE_LA_IMAGEN,
  AROS_CONOCIDOS,
  aroConocido,
  confirmacionDeImagen,
  faltaCobroDeTexto,
  FORMA_AL_LIMPIAR,
  hayAlgoQuePerder,
  HOLGURA_POR_ARO,
  holguraDeAro,
  manualLimpio,
  manualTrasTocarLaImagen,
  medidaEnCm,
  medidasDelLogotipo,
  motivoAroDesconocido,
  motivoCobroTexto,
  motivoLogoDeOtraSucursal,
  revisarMedidasDelAro,
  SUCURSAL_DEL_INDICE_DE_LOGOTIPOS,
  SUCURSAL_SIN_ORDEN_DE_COBRO,
  truncarUnDecimal,
  type ManualDeMedidas,
  type RenglonConTexto,
} from "@/lib/medidas-aro";

/* El aro manda la medida · Bordados, Pedidos y SolicitudLogotipos del ERP. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/** El centímetro que sale del aro, o NaN si no se pudo calcular. */
const cm = (aro: number, inicio: number, fin: number): number => {
  const m = medidaEnCm(aro, inicio, fin);
  return m.calculada ? m.cm : NaN;
};

console.log("\n— Los cinco aros del ERP, y solo esos —");

comprobar("son cinco", HOLGURA_POR_ARO.length === 5, AROS_CONOCIDOS.join(" "));
comprobar("5.5 va a 50 px por cm", holguraDeAro(5.5) === 50);
comprobar("8.5 va a 35", holguraDeAro(8.5) === 35);
comprobar("11 va a 32", holguraDeAro(11) === 32);
comprobar("13 va a 32, igual que el 11", holguraDeAro(13) === 32);
comprobar("28 va a 17", holguraDeAro(28) === 17);
comprobar("los cinco se reconocen", AROS_CONOCIDOS.every(aroConocido));

console.log("\n— Un aro que no está en la lista no se aproxima: se declara —");

for (const raro of [0, 6, 10, 12, 28.5, 40, -5.5]) {
  comprobar(`aro ${raro} no tiene holgura`, holguraDeAro(raro) === null);
}
comprobar("y no se calcula nada con él", !medidaEnCm(10, 0, 500).calculada);
comprobar(
  "el motivo nombra el aro y los que sí sirven",
  motivoAroDesconocido(10).includes("10 cm") && motivoAroDesconocido(10).includes("5.5"),
);
comprobar(
  "el aro 0 tampoco se aproxima al más chico",
  holguraDeAro(0) === null && !medidaEnCm(0, 0, 500).calculada,
);

console.log("\n— La misma cantidad de píxeles mide distinto en cada aro —");

// 286 px de ancho, el mismo trazo, los cinco bastidores.
comprobar("286 px en el aro 5.5 son 5.7 cm", cm(5.5, 0, 286) === 5.7, String(cm(5.5, 0, 286)));
comprobar("286 px en el aro 8.5 son 8.1 cm", cm(8.5, 0, 286) === 8.1, String(cm(8.5, 0, 286)));
comprobar("286 px en el aro 11 son 8.9 cm", cm(11, 0, 286) === 8.9, String(cm(11, 0, 286)));
comprobar("286 px en el aro 13 miden lo mismo que en el 11", cm(13, 0, 286) === cm(11, 0, 286));
comprobar("286 px en el aro 28 son 16.8 cm", cm(28, 0, 286) === 16.8, String(cm(28, 0, 286)));

console.log("\n— Se mide del punto inicial al final, no desde cero —");

comprobar("de 100 a 386 en el aro 5.5 son los mismos 5.7", cm(5.5, 100, 386) === 5.7);
comprobar("un recuadro sin ancho mide cero", cm(11, 240, 240) === 0);
comprobar(
  "el recuadro al revés no da medida negativa: no da medida",
  !medidaEnCm(11, 386, 100).calculada,
);

console.log("\n— Se TRUNCA a un decimal; redondear daría otro número —");

comprobar("12.98 se queda en 12.9 (redondeado sería 13)", truncarUnDecimal(12.98) === 12.9);
comprobar("12.95 se queda en 12.9 (redondeado sería 13)", truncarUnDecimal(12.95) === 12.9);
comprobar("12.99 se queda en 12.9", truncarUnDecimal(12.99) === 12.9);
comprobar("2.25 se queda en 2.2 (redondeado sería 2.3)", truncarUnDecimal(2.25) === 2.2);
comprobar("0.09 se queda en 0 (redondeado sería 0.1)", truncarUnDecimal(0.09) === 0);
comprobar("0.99 se queda en 0.9", truncarUnDecimal(0.99) === 0.9);
comprobar("8.1 no se recorta a 8", truncarUnDecimal(8.1) === 8.1);
comprobar("13 exacto se queda en 13", truncarUnDecimal(13) === 13);
comprobar("y no aparece un cero negativo", Object.is(truncarUnDecimal(-0.04), 0));
comprobar("hacia cero también por abajo: -12.98 es -12.9", truncarUnDecimal(-12.98) === -12.9);

console.log("\n— Y se trunca con los píxeles reales, aro por aro —");

// Cada uno cae arriba de 12.9 y abajo de 13: redondeando los cinco darían 13.
comprobar("649 px en el aro 5.5 son 12.9, no 13", cm(5.5, 0, 649) === 12.9, String(649 / 50));
comprobar("454 px en el aro 8.5 son 12.9, no 13", cm(8.5, 0, 454) === 12.9, String(454 / 35));
comprobar("415 px en el aro 11 son 12.9, no 13", cm(11, 0, 415) === 12.9, String(415 / 32));
comprobar("415 px en el aro 13 son 12.9, no 13", cm(13, 0, 415) === 12.9, String(415 / 32));
comprobar("220 px en el aro 28 son 12.9, no 13", cm(28, 0, 220) === 12.9, String(220 / 17));

console.log("\n— Ancho y alto salen del mismo recuadro —");

const RECUADRO = { xIzquierda: 100, xDerecha: 749, yArriba: 50, yAbajo: 300 };
const medidas = medidasDelLogotipo(5.5, RECUADRO);
comprobar("se calculan los dos", medidas.calculada);
comprobar("el ancho trunca a 12.9", medidas.calculada && medidas.ancho === 12.9);
comprobar("el alto es 5 cm", medidas.calculada && medidas.alto === 5);
comprobar(
  "con un aro desconocido no hay ancho ni alto",
  !medidasDelLogotipo(12, RECUADRO).calculada,
);

console.log("\n— La medida calculada se compara contra el tope del tamaño —");

comprobar("12.9 cm entra en Chico", revisarMedidasDelAro("CHICO", medidas).length === 0);
const grandote = medidasDelLogotipo(5.5, { ...RECUADRO, xDerecha: 800 });
comprobar(
  "14 cm de ancho no entran en Chico",
  revisarMedidasDelAro("CHICO", grandote).length === 1,
);
comprobar(
  "sin medida calculada no se inventa un rechazo",
  revisarMedidasDelAro("CHICO", medidasDelLogotipo(12, RECUADRO)).length === 0,
);

console.log("\n— Un logotipo de otra sucursal no se puede usar —");

comprobar("el mismo dueño pasa", motivoLogoDeOtraSucursal("NORTE", "NORTE") === null);
comprobar(
  "con espacios y minúsculas también",
  motivoLogoDeOtraSucursal(" norte ", "NORTE") === null,
);
const otra = motivoLogoDeOtraSucursal("NORTE", "MATRIZ");
comprobar("otra sucursal se bloquea", otra !== null);
comprobar(
  "y el aviso nombra a las dos",
  !!otra && otra.includes("NORTE") && otra.includes("MATRIZ"),
);
comprobar("y dice por qué: la ponchada está allá", !!otra && otra.includes("ponchada"));
comprobar(
  "sin dueño conocido no se bloquea a ciegas",
  motivoLogoDeOtraSucursal("", "MATRIZ") === null,
);
comprobar(
  "el índice que trae la plataforma es el de Norte",
  SUCURSAL_DEL_INDICE_DE_LOGOTIPOS === "NORTE",
);

console.log("\n— Primero el cobro del texto, después el texto —");

const RENGLON: RenglonConTexto = {
  sucursal: "NORTE",
  mangaCorta: false,
  textos: { texto1: "", texto2: "", texto3: "" },
  cobros: [],
};

comprobar("sin textos capturados no falta nada", faltaCobroDeTexto(RENGLON).length === 0);

const conNombre = { ...RENGLON, textos: { texto1: "MARISOL", texto2: "", texto3: "" } };
comprobar("el texto 1 sin su cobro se bloquea", faltaCobroDeTexto(conNombre).length === 1);
comprobar(
  "y es el texto 1",
  faltaCobroDeTexto(conNombre).some((f) => f.numero === 1),
);
comprobar(
  "con la partida de cobro capturada pasa",
  faltaCobroDeTexto({ ...conNombre, cobros: ["TEXTO 1"] }).length === 0,
);
comprobar(
  "el cobro del texto 2 no sirve para el texto 1",
  faltaCobroDeTexto({ ...conNombre, cobros: ["TEXTO 2"] }).length === 1,
);

const losTres = {
  ...RENGLON,
  textos: { texto1: "MARISOL", texto2: "URGENCIAS", texto3: "TURNO A" },
};
comprobar("los tres textos sin cobro son tres faltantes", faltaCobroDeTexto(losTres).length === 3);
comprobar(
  "con los tres cobros capturados pasan los tres",
  faltaCobroDeTexto({ ...losTres, cobros: ["TEXTO 1", "TEXTO 2", "TEXTO 3"] }).length === 0,
);
comprobar(
  "un texto en blanco no pide cobro",
  faltaCobroDeTexto({ ...losTres, textos: { ...losTres.textos, texto2: "   " } }).length === 2,
);

console.log("\n— Las dos excepciones son las del ERP, no otras —");

comprobar(
  `${SUCURSAL_SIN_ORDEN_DE_COBRO} no lleva ese orden`,
  faltaCobroDeTexto({ ...losTres, sucursal: SUCURSAL_SIN_ORDEN_DE_COBRO }).length === 0,
);
comprobar(
  "el corte de manga tampoco",
  faltaCobroDeTexto({ ...losTres, mangaCorta: true }).length === 0,
);
comprobar(
  "pero cualquier otra sucursal sí",
  faltaCobroDeTexto({ ...losTres, sucursal: "EJERCITO" }).length === 3,
);

const motivo = motivoCobroTexto(faltaCobroDeTexto(losTres));
comprobar("el motivo nombra los tres", motivo.includes("texto 1, texto 2 y texto 3"));
comprobar("y dice qué se pierde", motivo.includes("no se cobra"));
comprobar("sin faltantes no dice nada", motivoCobroTexto([]) === "");

console.log("\n— Tocar la imagen borra el manual de medidas —");

const CAPTURADO: ManualDeMedidas = {
  posiciones: ["PECHO IZQ", "ESPALDA"],
  ancho: 8.4,
  alto: 3.2,
  forma: 1,
};
const VACIO: ManualDeMedidas = { posiciones: [], ancho: 0, alto: 0, forma: 1 };

comprobar("son cuatro las acciones que lo borran", ACCIONES_SOBRE_LA_IMAGEN.length === 4);
comprobar("con posiciones capturadas hay algo que perder", hayAlgoQuePerder(CAPTURADO));
comprobar("sin posiciones no hay nada que perder", !hayAlgoQuePerder(VACIO));

for (const accion of ACCIONES_SOBRE_LA_IMAGEN) {
  const aviso = confirmacionDeImagen(CAPTURADO, accion);
  comprobar(`${accion}: se pide confirmación`, aviso !== null);
  comprobar(`${accion}: el aviso dice qué se pierde`, !!aviso && aviso.includes("2 posiciones"));
  comprobar(
    `${accion}: sin nada capturado no se pregunta`,
    confirmacionDeImagen(VACIO, accion) === null,
  );
}

const despues = manualTrasTocarLaImagen(CAPTURADO);
comprobar("se van las posiciones", despues.posiciones.length === 0);
comprobar("se va el ancho", despues.ancho === 0);
comprobar("y el alto también, que el ERP se lo deja puesto", despues.alto === 0);
comprobar("la forma regresa a la de arranque", despues.forma === FORMA_AL_LIMPIAR);
comprobar("no queda ningún número heredado del arte anterior", despues.ancho + despues.alto === 0);
comprobar(
  "un manual vacío se deja como estaba",
  manualTrasTocarLaImagen(VACIO).forma === VACIO.forma,
);
comprobar(
  "el manual limpio no trae nada",
  manualLimpio().posiciones.length === 0 && manualLimpio().ancho === 0,
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
