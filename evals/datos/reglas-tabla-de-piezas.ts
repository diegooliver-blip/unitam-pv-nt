import { ELECCION_INICIAL, type Eleccion, type Partida, type RenglonTalla } from "@/lib/calculo";
import { POSICION_DEFAULT } from "@/lib/bordado";
import {
  gruposDe,
  renglonesPorGrupo,
  renglonesQueViajan,
  TOPE_DE_RENGLONES_POR_PARTIDA,
} from "@/lib/personalizacion/grupos-de-piezas";
import {
  aplicarTabla,
  filasAgrupadas,
  filasDeLaPartida,
  igualParaTodas,
  listaPorPieza,
  opcionesDeLogo,
  rellenarHaciaAbajo,
  repartirPegado,
} from "@/lib/personalizacion/tabla-de-piezas";

/* LA TABLA DE PIEZAS (comentarios 5, 6 y 11 de Diego, 2026-12-28): 10 piezas,
 * 3 renglones distintos cada una, 2 logotipos. Lo que viaja al ERP es la
 * estructura de siempre: `nombresPorPieza` por grupo y un grupo por logotipo. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const POS_LOGO = POSICION_DEFAULT;
const POS_TEXTO = "0806TX";
const logo = (clave: string): Eleccion => ({ ...ELECCION_INICIAL, logo: clave, logoNombre: clave });
const texto = (t: string): Eleccion => ({
  ...ELECCION_INICIAL,
  modo: "texto",
  texto: { ...ELECCION_INICIAL.texto, texto: t, hiloClave: "H1", tipoLetra: "BLOCK" },
});
const renglon = (
  talla: string,
  cantidad: number,
  elecciones: Record<string, Eleccion>,
): RenglonTalla => ({
  sku: `MOD${talla}`,
  talla,
  cantidad,
  precio: 100,
  manga: "Original",
  recorte: false,
  elecciones,
});
const partida = (renglones: RenglonTalla[]): Partida =>
  ({
    id: "p1",
    grupo: "p1",
    modelo: "MOD",
    descripcion: "Camisa",
    color: "",
    genero: "",
    material: "",
    mangaBase: "",
    lista: "MENUDEO",
    mc: false,
    express: false,
    costoCintas: 0,
    renglones,
  }) as Partida;

const juego = { [POS_LOGO]: logo("LOGO-A"), [POS_TEXTO]: texto("NOMBRE") };
const p = partida([renglon("CH", 6, juego), renglon("XL", 4, juego)]);
const otra = partida([renglon("M", 1, { [POS_LOGO]: logo("LOGO-B") })]);

/* 1. Una fila por pieza. */
let filas = filasDeLaPartida(p, POS_TEXTO);
comprobar("10 piezas → 10 filas", filas.length === 10, String(filas.length));
comprobar(
  "las filas leen el texto común",
  filas.every((f) => f.textos[0] === "NOMBRE"),
);

/* 2. Pegar desde Excel: 3 columnas × 10 renglones, fila por fila. */
const excel =
  Array.from({ length: 10 }, (_, i) => `PERSONA ${i + 1}\tDEPTO ${i + 1}\tTURNO ${i + 1}`).join(
    "\r\n",
  ) + "\r\n";
const peg = repartirPegado(filas, excel, 0, 0);
comprobar("Excel: 30 celdas escritas", peg.escritas === 30, String(peg.escritas));
comprobar("Excel: renglón 3 de la pieza 10", peg.filas[9]!.textos[2] === "TURNO 10");
comprobar("Excel: nada sobra", peg.sobran.length === 0);
filas = peg.filas;

/* 3. Pegar desde WhatsApp en la columna 2, con numeración del chat. */
const wa = repartirPegado(filas, "1. Ventas\n2. Almacén\n3. Caja", 8, 1);
comprobar(
  "WhatsApp: se limpia la numeración",
  wa.filas[8]!.textos[1] === "Ventas",
  wa.filas[8]!.textos[1],
);
comprobar("WhatsApp: no cabe la 3a (sólo 10 filas) → sobra", wa.sobran.length === 1);

/* 4. Igual para todas / rellenar hacia abajo / agrupar. */
const iguales = igualParaTodas(filas, 0, 1);
comprobar(
  "igual para todas: columna 2",
  iguales.every((f) => f.textos[1] === "DEPTO 1"),
);
const abajo = rellenarHaciaAbajo(filas, 5, 2);
comprobar(
  "rellenar hacia abajo no toca las de arriba",
  abajo[4]!.textos[2] === "TURNO 5" && abajo[9]!.textos[2] === "TURNO 6",
);
comprobar("agrupar: 10 distintas = 10 grupos", filasAgrupadas(filas).length === 10);
comprobar(
  "listaPorPieza junta idénticas",
  listaPorPieza([filas[0]!, filas[0]!]).length === 1 &&
    listaPorPieza([filas[0]!, filas[0]!])[0]!.cantidad === 2,
);

/* 5. Dos logotipos: piezas 1-3 de CH y 1-2 de XL con el B. */
const opciones = opcionesDeLogo(p, [otra]);
comprobar(
  "opciones: A de la prenda y B del pedido",
  opciones.map((o) => o.llave).join(",") === "LOGO-A,LOGO-B",
);
filas = filas.map((f, i) => ({ ...f, logo: i < 3 || (i >= 6 && i < 8) ? "LOGO-B" : "LOGO-A" }));
const { renglones, avisos } = aplicarTabla(p, filas, POS_TEXTO, opciones);
comprobar("sin avisos", avisos.length === 0, avisos.join(" | "));
const salida = renglonesPorGrupo(renglones);
comprobar(
  "viajan 4 renglones (2 tallas × 2 logotipos)",
  salida.length === 4,
  String(salida.length),
);
comprobar("Σ piezas = 10", salida.reduce((a, r) => a + r.cantidad, 0) === 10);
comprobar(
  "cabe en el tope del pedido",
  renglonesQueViajan({ renglones }) <= TOPE_DE_RENGLONES_POR_PARTIDA,
);
for (const r of salida) {
  const l = r.elecciones[POS_LOGO]!;
  const t = r.elecciones[POS_TEXTO]!;
  const lista = t.texto.nombresPorPieza ?? [];
  const n = lista.filter((x) => x.talla === r.talla).reduce((a, x) => a + x.cantidad, 0);
  comprobar(
    `${r.talla} ${l.logo}: la lista cuadra con sus ${r.cantidad} piezas`,
    n === r.cantidad,
    `${n}`,
  );
  comprobar(
    `${r.talla} ${l.logo}: 3 renglones por pieza`,
    lista.every((x) => x.textos.length === 3 && x.textos.every((s) => s !== "")),
  );
}
const chB = salida.find((r) => r.talla === "CH" && r.elecciones[POS_LOGO]!.logo === "LOGO-B")!;
comprobar(
  "CH con B lleva las personas 1-3",
  chB.elecciones[POS_TEXTO]!.texto.nombresPorPieza!.map((x) => x.textos[0]).join(",") ===
    "PERSONA 1,PERSONA 2,PERSONA 3",
);

/* 6. Vuelta: leer la tabla de lo aplicado da las mismas filas (por talla y grupo). */
const p2 = partida(renglones);
const vuelta = filasDeLaPartida(p2, POS_TEXTO);
const clave = (f: (typeof filas)[number]) => `${f.sku}|${f.logo}|${f.textos.join("/")}`;
comprobar(
  "ida y vuelta: mismas piezas",
  [...vuelta].map(clave).sort().join() === [...filas].map(clave).sort().join(),
);
comprobar("grupos por talla: 2", gruposDe(renglones[0]!).length === 2);

/* 7. Un solo logotipo y el mismo texto para todas → sin grupos ni lista. */
const una = aplicarTabla(p, filasDeLaPartida(p, POS_TEXTO), POS_TEXTO, opciones).renglones;
comprobar(
  "todo igual: sin grupos",
  una.every((r) => !r.grupos),
);
comprobar(
  "todo igual: texto común, sin lista",
  una.every((r) => !r.elecciones[POS_TEXTO]!.texto.nombresPorPieza),
);

/* 8. Sin logo distinto por talla → la lista COMPLETA en cada talla (costumbre del estudio). */
const soloTextos = aplicarTabla(p, peg.filas, POS_TEXTO, opciones).renglones;
comprobar(
  "sin grupos: cada talla lleva la lista completa",
  soloTextos.every(
    (r) =>
      r.elecciones[POS_TEXTO]!.texto.nombresPorPieza!.reduce((a, x) => a + x.cantidad, 0) === 10,
  ),
);

/* 9. Filas que no cuadran: la talla no se toca y se dice. */
const mal = aplicarTabla(p, filas.slice(0, 9), POS_TEXTO, opciones);
comprobar(
  "filas de menos: aviso y talla intacta",
  mal.avisos.length === 1 && mal.renglones[1] === p.renglones[1],
);

console.log(fallas === 0 ? "\nTabla de piezas: todo bien." : `\n${fallas} falla(s).`);
if (fallas > 0) process.exit(1);
