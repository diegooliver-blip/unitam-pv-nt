/* El candado de los textos bordados (src/lib/textos/texto-incompleto.ts; orden
 * de Diego, 2026-12-14: «no dejes avanzar si no se han seleccionado los textos
 * completos o si no se seleccionan los hilos del texto»).
 *   npx tsx evals/datos/reglas-texto-incompleto.ts
 * Datos SINTÉTICOS sobre una prenda real del catálogo. */
import { PRENDAS } from "@/lib/catalogo-oficial";
import { ELECCION_INICIAL, type Eleccion, type Partida, type RenglonTalla } from "@/lib/calculo";
import { POSICION_DEFAULT, type TextoBordado } from "@/lib/bordado";
import { HILOS_DISPONIBLES } from "@/lib/catalogo-hilos";
import { alarmaDeBloqueo } from "@/lib/alarmas/adaptadores";
import { destinoDeAlarma } from "@/lib/resolver-alarma";
import { separarPiezas } from "@/lib/personalizacion/grupos-de-piezas";
import {
  lugarDeTextoIncompleto,
  motivosDeTextoIncompleto,
  textosIncompletos,
} from "@/lib/textos/texto-incompleto";
import { readFileSync } from "node:fs";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const prenda = PRENDAS.find((p) => ["CH", "XL"].every((t) => p.tallas.includes(t)));
if (!prenda) throw new Error("Ninguna prenda del catálogo tiene CH y XL");
const HILO = HILOS_DISPONIBLES[0]!.clave;
const POS = POSICION_DEFAULT.clave;

const texto = (t: Partial<TextoBordado>): Eleccion => ({
  ...ELECCION_INICIAL,
  modo: "texto",
  texto: { ...ELECCION_INICIAL.texto, ...t },
});
const logo = (clave: string): Eleccion => ({ ...ELECCION_INICIAL, logo: clave, logoNombre: clave });
const renglon = (talla: string, cantidad: number, elecciones = {}): RenglonTalla => ({
  sku: `${prenda.sku}${talla}`,
  talla,
  cantidad,
  precio: 100,
  manga: "Original",
  recorte: false,
  elecciones,
});
const partida = (renglones: RenglonTalla[], id = "p1"): Partida => ({
  id,
  grupo: id,
  modelo: prenda.sku,
  descripcion: prenda.descripcion,
  color: prenda.color,
  genero: prenda.genero,
  material: prenda.material,
  mangaBase: prenda.manga,
  lista: "MENUDEO",
  mc: false,
  express: false,
  costoCintas: 0,
  renglones,
});
/** La misma elección en todas las tallas, como la deja el estudio. */
const pedido = (e: Eleccion, tallas: Record<string, number> = { CH: 2, XL: 1 }) => [
  partida(Object.entries(tallas).map(([t, n]) => renglon(t, n, { [POS]: e }))),
];
const que = (ps: Partida[]) => motivosDeTextoIncompleto(ps);
const piezas = (porTalla: Record<string, string[]>) =>
  Object.entries(porTalla).flatMap(([talla, nombres]) =>
    nombres.map((n) => ({ talla, cantidad: 1, textos: [n] })),
  );

console.log("— COMPLETO: no frena —");
comprobar(
  "1 · un pedido sin bordado no tiene nada que frenar",
  que(pedido(ELECCION_INICIAL)).length === 0,
);
comprobar("2 · un logotipo no es asunto de este candado", que(pedido(logo("LOGO-A"))).length === 0);
comprobar(
  "3 · texto escrito con su hilo: completo",
  que(pedido(texto({ texto: "CHEF MARIO", hiloClave: HILO }))).length === 0,
  que(pedido(texto({ texto: "CHEF MARIO", hiloClave: HILO }))).join(" | "),
);
comprobar(
  "4 · dos renglones, cada uno con su hilo (porRenglon): completo",
  que(
    pedido(
      texto({
        texto: "MARIO\nCOCINA",
        clave: "LG007A",
        porRenglon: [
          { hiloClave: HILO, tipoLetra: null },
          { hiloClave: HILO, tipoLetra: null },
        ],
      }),
    ),
  ).length === 0,
);
comprobar(
  "5 · texto distinto por prenda con todas las piezas y su hilo: completo",
  que(
    pedido(
      texto({
        texto: "ANA",
        hiloClave: HILO,
        nombresPorPieza: piezas({ CH: ["ANA", "LUIS"], XL: ["EVA"] }),
      }),
    ),
  ).length === 0,
);
comprobar(
  "6 · una talla en 0 piezas no pide textos",
  que(
    pedido(
      texto({ texto: "ANA", hiloClave: HILO, nombresPorPieza: piezas({ CH: ["ANA", "LUIS"] }) }),
      {
        CH: 2,
        XL: 0,
      },
    ),
  ).length === 0,
);
comprobar(
  "7 · un texto estacionado sin lugar es de `logo-sin-posicion`, no de aquí",
  que(pedido({ ...texto({ texto: "" }), sinPosicion: true })).length === 0,
);

console.log("— INCOMPLETO: frena y dice qué, dónde y en qué prenda —");
{
  const r = textosIncompletos(pedido(texto({ texto: "" })));
  comprobar(
    "8 · texto puesto y vacío",
    r.length === 1 &&
      r[0]!.falta === "vacio" &&
      r[0]!.que.startsWith("Falta escribir el texto de ") &&
      r[0]!.que.includes(prenda.descripcion) &&
      r[0]!.que.includes(r[0]!.posicion),
    r.map((x) => x.que).join(" | "),
  );
  comprobar("9 · un solo motivo aunque la prenda tenga varias tallas", r.length === 1);
}
{
  const r = textosIncompletos(pedido(texto({ texto: "CHEF MARIO" })));
  comprobar(
    "10 · texto escrito sin hilo: nombra el texto",
    r.length === 1 && r[0]!.falta === "hilo" && r[0]!.que.includes("«CHEF MARIO»"),
    r.map((x) => x.que).join(" | "),
  );
}
{
  const r = textosIncompletos(
    pedido(
      texto({
        texto: "MARIO\nCOCINA",
        clave: "LG007A",
        porRenglon: [
          { hiloClave: HILO, tipoLetra: null },
          { hiloClave: null, tipoLetra: null },
        ],
      }),
    ),
  );
  comprobar(
    "11 · el renglón 2 sin hilo frena aunque el 1 lo tenga",
    r.length === 1 && r[0]!.que.includes("«COCINA»"),
    r.map((x) => x.que).join(" | "),
  );
}
{
  const r = textosIncompletos(pedido(texto({ texto: "MARIO", clave: "LG007A", hiloClave: HILO })));
  comprobar(
    "12 · la clave de 2 renglones con uno solo escrito",
    r.length === 1 && r[0]!.falta === "renglon" && r[0]!.que.includes("renglón 2"),
    r.map((x) => x.que).join(" | "),
  );
}
{
  const r = textosIncompletos(
    pedido(
      texto({
        texto: "ANA",
        hiloClave: HILO,
        nombresPorPieza: piezas({ CH: ["ANA", ""], XL: [""] }),
      }),
    ),
  );
  comprobar(
    "13 · piezas sin su texto: cuántas de cuántas y cuáles, con su talla",
    r.length === 1 &&
      r[0]!.falta === "piezas" &&
      r[0]!.que.startsWith("Faltan 2 de 3 textos por pieza en ") &&
      r[0]!.que.includes("pieza 2 (talla CH)") &&
      r[0]!.que.includes("pieza 3 (talla XL)"),
    r.map((x) => x.que).join(" | "),
  );
}
{
  const r = textosIncompletos(
    pedido(texto({ texto: "", nombresPorPieza: piezas({ CH: ["", ""], XL: [""] }) })),
  );
  comprobar(
    "14 · lista por pieza recién prendida, sin nada: faltan las piezas Y el hilo",
    r.length === 2 &&
      r.some((x) => x.falta === "piezas" && x.que.startsWith("Faltan 3 de 3")) &&
      r.some((x) => x.falta === "hilo" && x.que.includes("textos por pieza")),
    r.map((x) => x.que).join(" | "),
  );
}
{
  const muchas = Array.from({ length: 9 }, () => "");
  const r = textosIncompletos(
    pedido(texto({ texto: "", hiloClave: HILO, nombresPorPieza: piezas({ CH: muchas }) }), {
      CH: 9,
    }),
  );
  comprobar(
    "15 · con muchas piezas nombra las primeras y dice cuántas más",
    r.length === 1 && r[0]!.que.includes("pieza 4 (talla CH) y 5 más"),
    r.map((x) => x.que).join(" | "),
  );
}
{
  /* Subieron las piezas en el paso 2 y la lista no se ajustó. */
  const r = textosIncompletos(
    pedido(texto({ texto: "ANA", hiloClave: HILO, nombresPorPieza: piezas({ CH: ["ANA"] }) }), {
      CH: 3,
    }),
  );
  comprobar(
    "16 · menos renglones que piezas: faltan y manda a «Ajustar»",
    r.length === 1 && r[0]!.que.startsWith("Faltan 2 de 3") && r[0]!.que.includes("«Ajustar»"),
    r.map((x) => x.que).join(" | "),
  );
}
{
  /* Bajaron las piezas en el carrito y la lista se quedó larga (2026-12-15):
   * al ERP viajaban los 5 nombres para una partida de 3. */
  const cinco = ["ANA", "LUIS", "EVA", "RAUL", "SOL"];
  const r = textosIncompletos(
    pedido(texto({ texto: "ANA", hiloClave: HILO, nombresPorPieza: piezas({ CH: cinco }) }), {
      CH: 3,
    }),
  );
  comprobar(
    "16b · más renglones que piezas: sobran, se frena y manda a «Ajustar»",
    r.length === 1 && r[0]!.que.startsWith("Sobran 2 textos") && r[0]!.que.includes("«Ajustar»"),
    r.map((x) => x.que).join(" | "),
  );
  const justo = textosIncompletos(
    pedido(texto({ texto: "ANA", hiloClave: HILO, nombresPorPieza: piezas({ CH: cinco }) }), {
      CH: 5,
    }),
  );
  comprobar("16c · tantos renglones como piezas: nada que frenar", justo.length === 0);
}
{
  /* Grupos de piezas (2026-12-09): 5 CH, 2 separadas con SU texto sin hilo. */
  const completo = { [POS]: texto({ texto: "VENTAS", hiloClave: HILO }) };
  const partido = {
    ...separarPiezas(renglon("CH", 5, completo), 2),
    elecciones: { [POS]: texto({ texto: "CAJA" }) },
  };
  const r = textosIncompletos([partida([partido])]);
  comprobar(
    "17 · con grupos de piezas se revisa cada grupo, no sólo el que se edita",
    r.length === 1 && r[0]!.que.includes("«CAJA»"),
    r.map((x) => x.que).join(" | "),
  );
}
{
  const dos = [
    ...pedido(texto({ texto: "MARIO", hiloClave: HILO })),
    partida([renglon("CH", 1, { [POS]: texto({ texto: "LUPITA" }) })], "p2"),
  ];
  const r = textosIncompletos(dos);
  comprobar("18 · dice de qué prenda es (partida)", r.length === 1 && r[0]!.partida === "p2");
  const lugar = lugarDeTextoIncompleto(r[0]!.que, dos);
  comprobar(
    "19 · el motivo trae su lugar: prenda y posición",
    lugar?.partida === "p2" && lugar.clave === POS,
  );
  const destino = destinoDeAlarma({ paso: "pedido", que: r[0]!.que }, dos);
  comprobar(
    "20 · la alarma lleva al estudio de ESA prenda y ESA posición",
    destino.a === "bordar" && destino.partida === "p2" && destino.clave === POS,
    JSON.stringify(destino),
  );
  const alarma = alarmaDeBloqueo({ paso: "pedido", que: r[0]!.que }, dos);
  comprobar(
    "21 · «Falta en…»: bloquea, con tip y con el control del texto",
    alarma.severidad === "bloquea" &&
      alarma.destino.pantalla === "estudio" &&
      alarma.destino.partidaId === "p2" &&
      alarma.destino.control === "texto-completo" &&
      /hilo/.test(alarma.tip ?? ""),
    JSON.stringify(alarma.destino),
  );
}

console.log("— ENGANCHADO al cierre; lo demás, intacto —");
{
  const cierre = readFileSync("src/lib/cierre.ts", "utf8");
  comprobar(
    "22 · `bloqueosConPaso` frena «Levantar» por cada texto incompleto",
    /for \(const t of textosIncompletos\(conLogos\)\) falta\("pedido", t\.que\);/.test(cierre),
  );
  comprobar(
    "23 · «generar» sigue opcional: no hay bloqueo por bordado sin generar",
    !/falta\([^)]*MOTIVO_SIN_GENERAR/.test(cierre),
  );
  const paso4 = readFileSync("src/components/flujo/Paso4Cerrar.tsx", "utf8");
  comprobar(
    "24 · con un texto incompleto la firma no se abre y dice por qué",
    /textosSinTerminar\.length > 0 \?/.test(paso4) && /firma-espera-textos/.test(paso4),
  );
}

if (fallas > 0) {
  console.error(`\n${fallas} regla(s) rota(s).`);
  process.exit(1);
}
console.log("\nTodo en orden: candado de textos.");
