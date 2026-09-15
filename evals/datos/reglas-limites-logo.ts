import {
  avisoDeTonos,
  bordadosImposibles,
  esEdicionMexico,
  esVariante3D,
  falta3D,
  limiteDe,
  MAX_HILOS,
  MINIMO_PIEZAS_3D,
  motivo3D,
  motivoSinBordado,
  revisarHilo,
  revisarMedida,
  SKU_EDICION_MEXICO,
} from "@/lib/limites-logo";
import { articulosDe, varianteAmbigua, variantesAmbiguas } from "@/lib/variantes-logo";
import { ELECCION_INICIAL, type Partida, type RenglonTalla } from "@/lib/calculo";

/* Los límites físicos del logotipo · SolicitudLogotipos, Bordados y Pedidos. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\n— Hilos: tope de 12 y sin repetidos —");

const hilo = (nombre: string, clave: string) => ({ nombre, clave });
const doce = Array.from({ length: 12 }, (_, i) => hilo(`color${i}`, String(1000 + i)));

comprobar("el tope es el del ERP", MAX_HILOS === 12);
comprobar("con once, el doce entra", revisarHilo(doce.slice(0, 11), hilo("rojo", "1018")) === null);
const trece = revisarHilo(doce, hilo("rojo", "1018"));
comprobar("con doce, el trece se rechaza", trece !== null, trece?.motivo);
comprobar(
  "el mismo color por clave no entra dos veces",
  revisarHilo([hilo("naranja", "1254")], hilo("naranja de otro nombre", "1254")) !== null,
);
comprobar(
  "ni por nombre, aunque cambie la clave",
  revisarHilo([hilo("naranja", "1254")], hilo("NARANJA", "9999")) !== null,
);
comprobar(
  "y el aviso del arte con demasiados tonos sale con 13, no con 12",
  avisoDeTonos(12) === null && avisoDeTonos(13) !== null,
  avisoDeTonos(18) ?? "",
);

console.log("\n— Medidas: cada tamaño tiene su tope —");

comprobar("chico no pasa de 13 cm de ancho", revisarMedida("Chico", 13.5, 5).length === 1);
comprobar("chico en 13 exactos pasa", revisarMedida("Chico", 13, 13).length === 0);
comprobar("chico no pasa de 13 cm de alto", revisarMedida("Chico", 5, 14).length === 1);

comprobar(
  "mediano razón social no pasa de 23 de ancho ni 4 de alto",
  revisarMedida("Mediano", 24, 5, "razon-social").length === 2,
);
comprobar(
  "mediano razón social con 23 x 4 pasa",
  revisarMedida("Mediano", 23, 4, "razon-social").length === 0,
);
comprobar(
  "mediano logo/pecho/espalda sí acepta 20 de alto, que el otro no",
  revisarMedida("Mediano", 20, 20, "logo-pecho-espalda").length === 0 &&
    revisarMedida("Mediano", 20, 20, "razon-social").length > 0,
);

comprobar(
  "extra grande exige ancho MAYOR a 27: 27 exactos no pasa",
  revisarMedida("Extra Grande", 27, 2).some((f) => f.campo === "ancho"),
);
comprobar("extra grande con 28 pasa", revisarMedida("Extra Grande", 28, 2).length === 0);
comprobar("extra grande no pasa de 60 de ancho", revisarMedida("Extra Grande", 61, 2).length === 1);
comprobar(
  "extra grande es una tira: 2.54 de alto es el tope",
  revisarMedida("Extra Grande", 40, 2.54).length === 0 &&
    revisarMedida("Extra Grande", 40, 3).length === 1,
);

comprobar("grande no tiene tope inventado", limiteDe("Grande") === null);
comprobar("una medida en cero todavía no se juzga", revisarMedida("Chico", 0, 0).length === 0);

console.log("\n— Bordado 3D: mínimo 10 piezas del mismo logotipo —");

comprobar("el mínimo es el del ERP", MINIMO_PIEZAS_3D === 10);
comprobar("LG020A es la clave 3D", esVariante3D("LG020A") && !esVariante3D("LG014A"));

const renglon = (sku: string, cantidad: number, logo: string, tipo: string): RenglonTalla => ({
  sku,
  talla: "M",
  cantidad,
  precio: 100,
  manga: "Original",
  recorte: false,
  elecciones: {
    frente: { ...ELECCION_INICIAL, logo, logoNombre: logo, tipo, tamano: "chico", generado: true },
  },
});

const partida = (renglones: RenglonTalla[]): Partida => ({
  id: "p1",
  grupo: "p1",
  modelo: "MOD",
  descripcion: "PLAYERA",
  color: "AZUL",
  genero: "U",
  material: "ALGODON",
  mangaBase: "Corta",
  lista: "MENUDEO",
  mc: false,
  renglones,
  express: false,
  costoCintas: 0,
});

// Con la técnica Gorra, hoy la clave que resuelve es LG014A (no la 3D): la
// regla no dispara, y eso es EXACTAMENTE el hueco declarado en el módulo.
const gorras = [partida([renglon("SKU1", 3, "IMSS", "Gorra")])];
comprobar(
  "la regla no dispara porque la variante 3D todavía no se puede elegir",
  falta3D(gorras).length === 0,
  "hueco declarado, no defecto",
);
comprobar("y sin faltantes el motivo es vacío", motivo3D([]) === "");
comprobar(
  "el motivo dice el logotipo y las piezas",
  motivo3D([{ logo: "IMSS", piezas: 3 }]).includes("IMSS va en 3"),
);

console.log("\n— Prendas que no aceptan logotipo —");

comprobar("la edición México se reconoce por SKU", esEdicionMexico(`ABC${SKU_EDICION_MEXICO}09`));
comprobar("otra prenda sí acepta", motivoSinBordado("PLCSCTPD0310C") === null);
comprobar(
  "y el motivo nombra las tres cosas que no acepta",
  (motivoSinBordado(SKU_EDICION_MEXICO) ?? "").includes("cintas"),
  motivoSinBordado(SKU_EDICION_MEXICO) ?? "",
);

const conEdicionMexico = [partida([renglon(`X${SKU_EDICION_MEXICO}`, 5, "IMSS", "Bordado")])];
comprobar(
  "un bordado sobre edición México se detecta",
  bordadosImposibles(conEdicionMexico).length === 1,
);
comprobar("y sobre una prenda normal no", bordadosImposibles(gorras).length === 0);

console.log("\n— Técnica × tamaño no identifica el artículo —");

const ambiguas = variantesAmbiguas();
comprobar(
  "hay combinaciones con más de un artículo en la lista oficial",
  ambiguas.length > 0,
  ambiguas.map((a) => `${a.tipo}/${a.tamano || "—"}=${a.skus.length}`).join(" "),
);
/* Cambió el 2026-09-15: los artículos ya no salen de leer descripciones de la
 * lista de precios sino del catálogo del ERP. Parche/Grande tenía tres porque
 * se le colaban el de franquicia (LG002D) y el de 50-75 mil puntadas (LG005D),
 * que son otras variantes. La ambigüedad de verdad está en el bordado, donde
 * el ERP sí acepta tres claves para la misma técnica y tamaño. */
comprobar(
  "Parche/Grande tiene un solo artículo",
  articulosDe("Parche", "Grande").length === 1,
  articulosDe("Parche", "Grande")
    .map((a) => a.sku)
    .join(" "),
);
comprobar(
  "y Bordado/Chico sí tiene tres",
  articulosDe("Bordado", "Chico").length === 3,
  articulosDe("Bordado", "Chico")
    .map((a) => a.sku)
    .join(" "),
);
comprobar("Bordado/Chico es ambigua", varianteAmbigua("Bordado", "Chico"));
comprobar("Gorra/Mediano no lo es", !varianteAmbigua("Gorra", "Mediano"));

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
