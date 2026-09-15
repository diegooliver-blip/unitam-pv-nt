import { esArteIncrustado, nombreDeLogo } from "@/lib/logos-norte-url";
import { faltanDigitalizaciones, motivoDigitalizacion } from "@/lib/digitalizacion";
import { serviciosDe, type Partida } from "@/lib/calculo";
import { falta3D, motivo3D } from "@/lib/limites-logo";

/* Que la imagen no se cuele donde va el nombre.
 *
 * EL DEFECTO QUE ESTO IMPIDE. Cuando el arte lo sube el cliente, `logoNombre` no
 * trae un nombre: trae la imagen entera como data URL, miles de caracteres de
 * base64. Ese campo se estaba imprimiendo tal cual en el desglose del pedido, y
 * cada logotipo agregado reventaba el formato del renglón. Se veía en pantalla,
 * en el papel que se lleva el cliente, en el concepto del cargo de
 * digitalización y en boca de RENO.
 *
 * La imagen se dibuja; el nombre se lee. `nombreDeLogo()` es la única puerta por
 * la que un logotipo sale como texto, y estas pruebas la cierran.
 *
 *   npm run datos:probar:nombrelogo
 */

let fallas = 0;
function comprobar(que: string, cierto: boolean, detalle = "") {
  console.log(`${cierto ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!cierto) fallas += 1;
}

/* Un data URL real, recortado: lo que de verdad llega en `logoNombre`. */
const ARTE = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEU";
const limpio = (v: string) => !esArteIncrustado(v) && !v.includes("base64");

console.log("\nLa imagen nunca sale como nombre");
comprobar("un data URL se reconoce como arte incrustado", esArteIncrustado(ARTE));
comprobar("un nombre normal no", !esArteIncrustado("MANTENIMIENTO Y MONTAJE"));
comprobar("ni una clave del catálogo", !esArteIncrustado("PB4329"));
comprobar("null y vacío no revientan", !esArteIncrustado(null) && !esArteIncrustado(""));
comprobar("con data URL en el nombre, se usa la clave", nombreDeLogo("PB4329", ARTE) === "PB4329");
comprobar(
  "sin clave y con data URL, se dice qué es",
  nombreDeLogo("", ARTE) === "Arte del cliente",
);
comprobar(
  "si hasta la clave viene contaminada, tampoco pasa",
  limpio(nombreDeLogo(ARTE, ARTE)),
  nombreDeLogo(ARTE, ARTE),
);
comprobar(
  "un nombre de verdad se respeta",
  nombreDeLogo("PB4329", "MANTENIMIENTO Y MONTAJE") === "MANTENIMIENTO Y MONTAJE",
);
comprobar(
  "el texto por omisión se puede cambiar",
  nombreDeLogo("", "", "Sin descripción") === "Sin descripción",
);

/* ── Y en los caminos donde se escapaba ─────────────────────────────────── */

const eleccion = {
  modo: "imagen" as const,
  logo: "",
  logoNombre: ARTE,
  arteDelCliente: true,
  tipo: "Bordado",
  tamano: "chico" as const,
  texto: { texto: "", fuente: "Normal" as const, colorHex: "#081D3E" },
  generado: true,
};

const partida = {
  id: "p1",
  grupo: "Playeras",
  modelo: "PLCGCCFJ62",
  descripcion: "Polo Caballero",
  color: "AZUL",
  genero: "NA",
  material: "100% ALG",
  mangaBase: "Corta",
  lista: "MENUDEO",
  mc: false,
  express: false,
  costoCintas: 0,
  renglones: [
    {
      sku: "PLCGCCFJ620L",
      talla: "0L",
      cantidad: 5,
      precio: 100,
      manga: "Original" as const,
      recorte: false,
      elecciones: { "08014C": eleccion },
    },
  ],
} as unknown as Partida;

console.log("\nEn el cobro");
const conceptos = serviciosDe([partida], "MENUDEO").map((s) => s.concepto);
comprobar(
  "ningún concepto del cobro trae la imagen",
  conceptos.every(limpio),
  conceptos.find((c) => !limpio(c))?.slice(0, 60) ?? `${conceptos.length} conceptos, todos limpios`,
);
comprobar(
  "y el de digitalización dice de qué logotipo es",
  conceptos.some((c) => /[Dd]igitalizaci/.test(c)),
  conceptos.find((c) => /[Dd]igitalizaci/.test(c)),
);

console.log("\nEn el aviso de digitalización faltante");
const faltan = faltanDigitalizaciones([partida], []);
comprobar("se detecta que falta la línea de digitalización", faltan.length > 0);
if (faltan.length > 0) {
  const motivo = motivoDigitalizacion(faltan);
  comprobar("y el aviso no trae la imagen", limpio(motivo), motivo.slice(0, 90));
}

console.log("\nEn el aviso de bordado 3D");
/* Que la regla 3D dispare o no es de `reglas-limites-logo`; lo que se comprueba
 * aquí es el invariante que el defecto rompía: si saca un nombre, ese nombre
 * nunca puede ser la imagen. La variante 3D se deriva de tipo × tamaño, no de
 * `logo`, así que se arma el caso con la técnica que la produce. */
const partida3D = {
  ...partida,
  renglones: [
    {
      ...partida.renglones[0]!,
      cantidad: 1,
      elecciones: { "08014C": { ...eleccion, tipo: "Gorra" } },
    },
  ],
} as unknown as Partida;
const nombres3D = falta3D([partida3D]).map((f) => f.logo);
comprobar(
  "ningún nombre del aviso de 3D trae la imagen",
  nombres3D.every(limpio),
  nombres3D.length === 0 ? "no dispara con este pedido" : nombres3D.join(", "),
);
comprobar(
  "y el motivo tampoco",
  limpio(motivo3D(falta3D([partida3D]))),
  motivo3D(falta3D([partida3D])).slice(0, 70) || "sin motivo",
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
