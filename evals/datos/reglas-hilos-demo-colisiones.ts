import { CATALOGO_DEMO } from "@/lib/hilos-demo";
import {
  CATALOGO_SUGERENCIA,
  SE_PUEDE_EMPAREJAR,
  CATALOGO_PARA_BUSCAR,
  CLAVES_DEMO_FANTASMA,
  COLISIONES_CON_LA_CARTA,
  avisoDeClaveDemo,
} from "@/lib/catalogo-hilos";

/* Las claves de prueba que se parecen a claves reales · `catalogo-hilos.ts`.
 *
 * El catálogo de prueba existe por una razón legítima: la carta IRIS no trae
 * los RGB, y sin RGB el emparejamiento automático no puede correr. Lo que nadie
 * había dicho es que sus doce claves NO son claves libres — siete existen en la
 * carta real y ahí significan otro color.
 *
 * «Bordar con el 1000» es negro para quien leyó la pantalla y SPECIAL PINK para
 * quien tiene la carta en la mano. Esta batería fija cuáles son, para que la
 * colisión sea un hecho escrito y no un descubrimiento. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\nEl catalogo real SI esta cargado: lo que falta es el color");
/* Desde el 2026-11-04 (orden de Diego) sólo se ofrecen los hilos dados de alta
 * en pvcatcolor: 111, todos con RGB del ERP; ya no los 298 con color estimado. */
comprobar(
  "111 claves pedibles (sólo las de pvcatcolor)",
  CATALOGO_PARA_BUSCAR.length === 111,
  String(CATALOGO_PARA_BUSCAR.length),
);
/* Volcado real de pvcatcolor (2026-10-02): 113 hilos traen RGB, 9 de ellos
 * marcados sospechosos (`criterioRgbSospechoso` en colores-hilo.json) y 1300
 * no disponible. Con eso la sugerencia automatica ya corre sobre la carta real
 * (103 hilos) y el demo deja de ser lo que se propone. Lo que sigue valiendo:
 * sin RGB no se sugiere, y un RGB sospechoso tampoco. */
const buscables = CATALOGO_PARA_BUSCAR as readonly {
  clave: string;
  rgb?: string | null;
  rgbSospechoso?: string | null;
  colorEstimado?: boolean;
}[];
/* Los 185 restantes llevan RGB estimado (orden de Diego 2026-10-07), marcado
 * `colorEstimado`: no cuentan como RGB del ERP. */
const delErp = buscables.filter((h) => h.rgb && !h.colorEstimado);
comprobar("los 111 traen RGB del ERP", delErp.length === 111, String(delErp.length));
comprobar("con eso la sugerencia ya corre sobre el catalogo real", SE_PUEDE_EMPAREJAR);
comprobar(
  "y NO sobre el demo",
  (CATALOGO_SUGERENCIA as readonly unknown[]) !== (CATALOGO_DEMO as readonly unknown[]) &&
    CATALOGO_SUGERENCIA.length === 103,
  String(CATALOGO_SUGERENCIA.length),
);
comprobar(
  "ningun hilo sin RGB se sugiere",
  CATALOGO_SUGERENCIA.every((h) => h.rgb !== ""),
);
const sospechosos = buscables.filter((h) => h.rgbSospechoso).map((h) => h.clave);
/* De los 9 sospechosos de la carta, 7 siguen activos en pvcatcolor. */
comprobar("los RGB sospechosos ofrecidos son 7", sospechosos.length === 7, sospechosos.join(","));
comprobar(
  "y ninguno se sugiere (1254 NARANJA rgb(251,4,4), el de proceso-02, entre ellos)",
  sospechosos.includes("1254") && !CATALOGO_SUGERENCIA.some((h) => sospechosos.includes(h.clave)),
);
comprobar("el catalogo de prueba son 12", CATALOGO_DEMO.length === 12);

console.log("\nSIETE de las doce claves de prueba existen en la carta IRIS");
comprobar(
  "son 7 colisiones",
  COLISIONES_CON_LA_CARTA.length === 7,
  String(COLISIONES_CON_LA_CARTA.length),
);
for (const c of COLISIONES_CON_LA_CARTA) {
  console.log(`        ${c.clave}  demo «${c.enElDemo}»  ·  carta «${c.enLaCarta}»`);
}

console.log("\nLas tres que mienten sobre el color, una por una");
const dice = (clave: string) => COLISIONES_CON_LA_CARTA.find((c) => c.clave === clave);
comprobar(
  "1000 es «Negro» en el demo y SPECIAL PINK en la carta",
  dice("1000")?.enLaCarta === "SPECIAL PINK" && dice("1000")!.enElDemo.includes("Negro"),
);
comprobar(
  "1005 es «Blanco» en el demo y SOFT TAN en la carta",
  dice("1005")?.enLaCarta === "SOFT TAN" && dice("1005")!.enElDemo.includes("Blanco"),
);
comprobar(
  "1147 es «Verde» en el demo y SOFT CHOCOLATE en la carta",
  dice("1147")?.enLaCarta === "SOFT CHOCOLATE" && dice("1147")!.enElDemo.includes("Verde"),
);

console.log("\nLas cuatro que casi aciertan son las del caso real de proceso-02");
/* 1018 y 1254 estan a proposito: reproducen el caso en que el ERP propuso
 * naranja donde el logotipo llevaba rojo. Por eso las claves NO se cambian. */
comprobar("1018 es FOXY RED y el demo la llama Rojo", dice("1018")?.enLaCarta === "FOXY RED");
comprobar(
  "1254 es INTENSE WARM RED y el demo la llama Naranja",
  dice("1254")?.enLaCarta === "INTENSE WARM RED",
);
comprobar("1026 es BABY BLUE 1 y el demo la llama Azul", dice("1026")?.enLaCarta === "BABY BLUE 1");
comprobar(
  "1218 es MEDIUM COOL GREY y el demo la llama Gris",
  dice("1218")?.enLaCarta === "MEDIUM COOL GREY",
);

console.log("\nCINCO claves de prueba no existen en la carta: no hay hilo que pedir");
comprobar("son 5", CLAVES_DEMO_FANTASMA.length === 5, CLAVES_DEMO_FANTASMA.join(","));
comprobar(
  "son 1071, 1311, 1432, 1520 y 1604",
  [...CLAVES_DEMO_FANTASMA].sort().join(",") === "1071,1311,1432,1520,1604",
  CLAVES_DEMO_FANTASMA.join(","),
);
comprobar(
  "las 12 estan cubiertas: o colisionan o son fantasma",
  COLISIONES_CON_LA_CARTA.length + CLAVES_DEMO_FANTASMA.length === CATALOGO_DEMO.length,
);

console.log("\nY se puede AVISAR de cada una, que es el punto");
const n1000 = avisoDeClaveDemo("1000");
comprobar("1000 avisa", n1000 !== null);
comprobar("y nombra lo que dice la carta", n1000!.includes("SPECIAL PINK"), String(n1000));
comprobar("y manda a verificarla", n1000!.includes("verificarla en la carta"));

const fantasma = avisoDeClaveDemo("1604");
comprobar("una clave fantasma tambien avisa", fantasma !== null);
comprobar("y dice que no hay hilo que pedir", fantasma!.includes("no hay hilo que pedir"));

console.log("\nUna clave real que NO esta en el demo no arrastra aviso");
comprobar("1243 (SOFT PINK) no avisa", avisoDeClaveDemo("1243") === null);
comprobar("una clave inventada tampoco", avisoDeClaveDemo("ZZZZ") === null);

console.log("\nEl candado: si alguien arregla las claves demo, esto se vacia solo");
/* No hay numeros escritos a mano en `COLISIONES_CON_LA_CARTA`: se calcula
 * cotejando los dos catalogos. Si un dia las claves de prueba dejan de pisar
 * las reales, estas aserciones fallan y habra que venir a bajarlas a cero —que
 * es exactamente la senal que se quiere. */
comprobar(
  "toda colision declarada existe de verdad en la carta (no es fantasma y tiene nombre)",
  COLISIONES_CON_LA_CARTA.every(
    (c) => c.enLaCarta.trim() !== "" && !CLAVES_DEMO_FANTASMA.includes(c.clave),
  ),
);
comprobar(
  "y toda fantasma de verdad falta",
  CLAVES_DEMO_FANTASMA.every(
    (k) => !(CATALOGO_PARA_BUSCAR as readonly { clave: string }[]).some((h) => h.clave === k),
  ),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
