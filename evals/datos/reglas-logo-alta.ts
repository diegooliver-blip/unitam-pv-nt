import {
  altaBloqueada,
  armarSolicitud,
  aroQueLeQueda,
  faltaParaSolicitar,
  xmlDePosiciones,
  type Revision,
} from "@/lib/logo-alta";
import { type Hilo, type Punto } from "@/lib/logo-compilador";

/* El alta del logotipo · lo que el ERP aceptaría, revisado antes de mandarlo. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/** Un contorno de N × M píxeles, para armar casos. */
const recuadro = (ancho: number, alto: number): Punto[] => [
  { x: 0, y: 0 },
  { x: ancho, y: 0 },
  { x: ancho, y: alto },
  { x: 0, y: alto },
];

const hilo = (clave: string): Hilo => ({
  clave,
  nombre: `color ${clave}`,
  rgb: "rgb(10, 20, 30)",
});

const BASE: Revision = {
  tipo: 1,
  aro: 5.5,
  anchoCm: 4,
  altoCm: 3,
  vertices: recuadro(100, 80),
  hilos: [hilo("1018")],
  descripcion: "MANTENIMIENTO Y MONTAJE",
};

console.log("\n— Lo que el ERP pide antes de aceptar un logotipo —");

comprobar("un logotipo bien armado pasa limpio", faltaParaSolicitar(BASE).length === 0);

comprobar(
  "sin nombre no se da de alta: es como se vuelve a encontrar",
  altaBloqueada(faltaParaSolicitar({ ...BASE, descripcion: "" })),
);
comprobar(
  "y el motivo lo dice con esas palabras",
  faltaParaSolicitar({ ...BASE, descripcion: "" })[0]!.que.includes("encontrar"),
);
comprobar(
  "dos letras no son un nombre",
  altaBloqueada(faltaParaSolicitar({ ...BASE, descripcion: "AB" })),
);

comprobar(
  "sin medida no se da de alta",
  altaBloqueada(faltaParaSolicitar({ ...BASE, anchoCm: null, altoCm: null })),
);
comprobar(
  "y se deja de revisar lo demás: sin medida no hay nada que revisar",
  faltaParaSolicitar({ ...BASE, anchoCm: null, altoCm: null }).length === 1,
);

console.log("\n— El aro: el ERP valida cada punto contra el círculo —");

comprobar(
  "un aro que no existe se rechaza",
  altaBloqueada(faltaParaSolicitar({ ...BASE, aro: 9 })),
  faltaParaSolicitar({ ...BASE, aro: 9 })[0]?.que,
);

/* El aro 5.5 mide 275 px de diámetro. Un contorno de 400 × 300 tiene diagonal
 * 500: no cabe, y el ERP no lo guardaría. */
const noCabe = faltaParaSolicitar({ ...BASE, vertices: recuadro(400, 300) });
comprobar(
  "un logotipo que no cabe en el aro se detiene",
  noCabe.some((f) => f.id === "no-cabe-en-el-aro" && f.bloquea),
  noCabe.find((f) => f.id === "no-cabe-en-el-aro")?.que,
);

console.log("\n— El aro se elige solo, como en el ERP —");

comprobar("para 4 × 3 cm queda el 5.5", aroQueLeQueda(4, 3) === 5.5);
comprobar("para 8 × 5 cm hace falta el 11", aroQueLeQueda(8, 5) === 11);
comprobar("para 20 × 15 cm, el 28", aroQueLeQueda(20, 15) === 28);
comprobar("algo enorme no cabe en ninguno", aroQueLeQueda(30, 30) === null);
comprobar(
  "siempre elige el MÁS CHICO donde cabe, no el primero que sirva",
  aroQueLeQueda(3, 3) === 5.5,
  `diagonal 4.24 → aro ${aroQueLeQueda(3, 3)}`,
);

console.log("\n— Los topes de medida por tamaño —");

/* 14 cm es Mediano en bordado (>13). El tope de Mediano logo/pecho/espalda es
 * 20 × 20, así que 14 × 14 pasa. */
comprobar(
  "un mediano dentro de su tope pasa",
  faltaParaSolicitar({ ...BASE, anchoCm: 14, altoCm: 14, vertices: recuadro(100, 100) }).length ===
    0,
);
/* Razón social (bata) topa el alto en 4 cm: 14 × 14 ya no pasa. */
comprobar(
  "el mismo mediano en razón social no pasa: el alto topa en 4",
  faltaParaSolicitar({
    ...BASE,
    anchoCm: 14,
    altoCm: 14,
    vertices: recuadro(100, 100),
    opcionMediano: "razon-social",
  }).some((f) => f.id === "medida-alto"),
);

console.log("\n— Hilos: doce es tope, y ninguno repetido —");

const trece = Array.from({ length: 13 }, (_, i) => hilo(String(1000 + i)));
comprobar(
  "trece hilos se rechazan",
  faltaParaSolicitar({ ...BASE, hilos: trece }).some((f) => f.id === "muchos-hilos"),
);
comprobar("doce pasan", !faltaParaSolicitar({ ...BASE, hilos: trece.slice(0, 12) }).length);
comprobar(
  "un hilo repetido se rechaza",
  faltaParaSolicitar({ ...BASE, hilos: [hilo("1018"), hilo("1018")] }).some(
    (f) => f.id === "hilo-repetido",
  ),
);

console.log("\n— El 3D avisa al dar de alta, y bloquea al levantar el pedido —");

const tresD = faltaParaSolicitar({ ...BASE, claveTamano: "LG020A", piezas: 4 });
comprobar(
  "con menos de 10 piezas avisa",
  tresD.some((f) => f.id === "3d-sin-volumen"),
);
comprobar(
  "pero NO bloquea el alta: el logotipo existe antes de saber en cuántas piezas va",
  !altaBloqueada(tresD),
);
comprobar(
  "con 10 piezas ya no dice nada",
  !faltaParaSolicitar({ ...BASE, claveTamano: "LG020A", piezas: 10 }).length,
);
comprobar(
  "y un logotipo que no es 3D no se mide con esa vara",
  !faltaParaSolicitar({ ...BASE, claveTamano: "LG014A", piezas: 2 }).length,
);

console.log("\n— El encargo que viaja al servidor —");

const solicitud = armarSolicitud({
  descripcion: "  Mantenimiento y Montaje  ",
  cliente: "ABASTULTRA",
  sucursal: "EJERCITO",
  agente: "ROSA M.",
  tecnica: "Bordado",
  tipo: 1,
  anchoCm: 4,
  altoCm: 3,
  aro: 5.5,
  segmentos: [{ ini: { x: 0, y: 0 }, fin: { x: 100, y: 0 } }],
  hilos: [hilo("1018"), hilo("01")],
  posiciones: [
    {
      idPosicionPrenda: 412,
      clavePosic: "PC",
      lin: "PL",
      subLin: "01",
      idClase: "PT_PLAYERA",
      anchoCm: 4,
      altoCm: 3,
      diametroCm: 0,
      idFormaLogo: 1,
      idTipoPrenda: 7,
      tallaIni: "CH",
      tallaFin: "XG",
      locX: 120,
      locY: 152,
      fondo: 0,
      anchoRect: 96,
      aro: 5.5,
    },
  ],
  celular: "(833) 123-4567",
  claveTamano: "LG001A",
});

/* Los tipos salen del T-SQL, no de la firma en C#. Tres cosas que no se ven
 * desde afuera y que cambian lo que hay que mandar. */
comprobar(
  "la tecnica viaja como TEXTO, con el nombre del catalogo",
  solicitud.tipologo === "Bordado",
);
comprobar(
  "el tamano tambien es texto: la descripcion, no el id",
  solicitud.tamano === "Chico",
  solicitud.tamano,
);
comprobar(
  "ancho y alto van con dos decimales, como el ejemplo del procedimiento",
  solicitud.ancho === "4.00" && solicitud.alto === "3.00",
  `${solicitud.ancho} x ${solicitud.alto}`,
);
comprobar("el numero de hilos es texto de dos posiciones", solicitud.num_hilos === "2");
comprobar("el celular es numero, no cadena", solicitud.celular === 8331234567);
comprobar(
  "sin celular va en cero, no en vacio",
  armarSolicitud({
    descripcion: "X LOGO",
    cliente: "C",
    sucursal: "S",
    agente: "A",
    tecnica: "Bordado",
    tipo: 1,
    anchoCm: 1,
    altoCm: 1,
    aro: 5.5,
    segmentos: [],
    hilos: [],
    posiciones: [],
  }).celular === 0,
);

comprobar("nace como nuevo por omision", solicitud.tipo === "N");
comprobar(
  "el nombre va sin espacios de sobra",
  solicitud.descripcion === "Mantenimiento y Montaje",
);
comprobar(
  "y no se manda en mayusculas: el servidor ya hace UPPER",
  solicitud.descripcion !== solicitud.descripcion.toUpperCase(),
);
comprobar("quien genera es quien atiende", solicitud.qgenera === "ROSA M.");
comprobar("lleva la bandera de que se va a subir imagen", solicitud.tieneImagen === 1);
comprobar("la clave del tamano viaja", solicitud.cvetamano === "LG001A");
comprobar(
  "las posiciones van como <Partidas>/<Partida>, que es lo que el SP lee",
  solicitud.xmlPosiciones.startsWith("<Partidas><Partida "),
);
comprobar(
  "con el nombre de atributo del T-SQL, no uno parecido",
  solicitud.xmlPosiciones.includes('IdPosicionPrenda="412"') &&
    solicitud.xmlPosiciones.includes('ClavePosic="PC"'),
);
comprobar(
  "las medidas van con dos decimales, como numeric(18,2)",
  solicitud.xmlPosiciones.includes('Ancho="4.00"') &&
    solicitud.xmlPosiciones.includes('Aro="5.50"'),
);
comprobar(
  "y los dieciséis extremos de línea van en cero, como los manda el ERP",
  (solicitud.xmlPosiciones.match(/Linea(Ini|Fin)[XY]="0"/g) ?? []).length === 16,
);
comprobar("y el contorno también", solicitud.xmlContorno.startsWith("<Partidas>"));
comprobar(
  "la clave del logotipo NO viaja: la arma el servidor con serie + consecutivo",
  !("cve_logotipo" in solicitud),
  Object.keys(solicitud).length + " parametros",
);
comprobar(
  "lo que no se sabe va vacío, no inventado",
  solicitud.cve_tipotela === "" && solicitud.art === "" && solicitud.colorRibete === "",
);

console.log("\n— Los largos del procedimiento se respetan —");

const largo = armarSolicitud({
  descripcion: "A".repeat(90),
  cliente: "C".repeat(30),
  sucursal: "S".repeat(30),
  agente: "A".repeat(30),
  tecnica: "Bordado",
  tipo: 1,
  anchoCm: 4,
  altoCm: 3,
  aro: 5.5,
  segmentos: [],
  hilos: [],
  posiciones: [],
  colorRibete: "R".repeat(20),
});
comprobar("la descripcion cabe en 60", largo.descripcion.length === 60);
comprobar("la clave del cliente en 15", largo.cve_cte.length === 15);
comprobar("el color de ribete en 8", largo.colorRibete.length === 8);

const conComillas = xmlDePosiciones([
  {
    idPosicionPrenda: 1,
    clavePosic: 'A"B',
    lin: "PL",
    subLin: "01",
    idClase: "G",
    anchoCm: 1,
    altoCm: 1,
    diametroCm: 0,
    idFormaLogo: 0,
    idTipoPrenda: 0,
    tallaIni: "",
    tallaFin: "",
    locX: 0,
    locY: 0,
    fondo: 0,
    anchoRect: 0,
    aro: 0,
  },
]);
comprobar("una posición con comillas no rompe el XML", !conComillas.includes('ClavePosic="A"B"'));
comprobar(
  "sin posiciones el XML queda vacío, no malformado",
  xmlDePosiciones([]) === "<Partidas></Partidas>",
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
