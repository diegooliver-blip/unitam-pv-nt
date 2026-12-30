import { TEXTO_INICIAL } from "@/lib/bordado";
import { ELECCION_INICIAL, type Partida, type RenglonTalla } from "@/lib/calculo";
import { conModeloNuevo, tallasQueSeOfrecenDelModelo } from "@/lib/edicion-pedido";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { repartoTiendaAlmPt, soloDeAlmPt } from "@/lib/erp/pedido-pv/partidas";
import {
  deTiendaPorGrupo,
  hayDeLaTalla,
  limitesDeTienda,
  repartir,
  surtidoDeLaPartida,
  tiendaYaTomada,
  type HayDeLaTalla,
} from "@/lib/surtido";
import { EsquemaRenglon } from "@/server/pedidos/contrato";

/* DE DÓNDE SALE CADA PIEZA (Diego, 2026-12-30): la colaboradora decide, por
 * talla de cada modelo, cuántas de tienda y cuántas de almacén.
 *   npx tsx evals/datos/reglas-surtido-tienda-almacen.ts */
let fallas = 0;
function comprobar(que: string, ok: boolean) {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}`);
  if (!ok) fallas += 1;
}
const es = (r: { tienda: number; almacen: number }, t: number, a: number) =>
  r.tienda === t && r.almacen === a;
const hay = (tienda: number, almacen = 100, descontinuada = false): HayDeLaTalla => ({
  tienda,
  almacen,
  descontinuada,
});
const SIN = { incluirLogo: true, incluirCinta: false };

/* 1 · El reparto. */
comprobar("sin elegir: de tienda lo que alcance", es(repartir(50, undefined, hay(8)), 8, 42));
comprobar("lo elegido manda", es(repartir(50, 5, hay(8)), 5, 45));
comprobar("0 de tienda es una elección, no un vacío", es(repartir(3, 0, hay(8)), 0, 3));
comprobar("nunca más de lo que hay en tienda", es(repartir(50, 20, hay(8)), 8, 42));
comprobar("nunca más de lo que se pide", es(repartir(3, 9, hay(20)), 3, 0));
comprobar("sin ERP y sin elegir: todo a almacén", es(repartir(3, undefined, null), 0, 3));
comprobar("sin ERP, lo ya elegido se respeta", es(repartir(3, 2, null), 2, 1));
comprobar("existencia negativa cuenta como cero", es(repartir(3, 2, hay(-4)), 0, 3));
const l = limitesDeTienda(10, hay(8, 4, true));
comprobar("descontinuada: a almacén sólo lo que tiene", l.min === 6 && l.max === 8);
for (let c = 0; c <= 12; c++)
  for (let t = 0; t <= 14; t++)
    for (const h of [null, hay(0), hay(5), hay(5, 3, true)]) {
      const r = repartir(c, t, h);
      if (r.tienda + r.almacen !== c || r.tienda < 0 || r.almacen < 0)
        comprobar(`tienda + almacén = cantidad (${c}, ${t})`, false);
    }

/* 2 · La partida: bordado, cinta y el mismo modelo dos veces. */
const texto = {
  ...ELECCION_INICIAL,
  modo: "texto" as const,
  texto: { ...TEXTO_INICIAL, texto: "ANA" },
};
const r = (talla: string, cantidad: number, extra: Partial<RenglonTalla> = {}): RenglonTalla => ({
  sku: `M-${talla}`,
  talla,
  cantidad,
  precio: 100,
  manga: "Original",
  recorte: false,
  elecciones: {},
  ...extra,
});
const p = (id: string, renglones: RenglonTalla[]) =>
  ({ id, grupo: id, modelo: "M", renglones }) as unknown as Partida;
const hayDe = (t: string) => (t === "M" ? hay(4) : hay(2));
const uno = p("a", [r("M", 3), r("L", 50), r("2XL", 3, { deTienda: 1 })]);
const f = surtidoDeLaPartida([uno], "a", SIN, hayDe);
comprobar(
  "3 M, 50 L, 3 2XL: cada talla con su reparto",
  es(f[0]!, 3, 0) && es(f[1]!, 2, 48) && es(f[2]!, 1, 2),
);
const bordada = p("a", [r("M", 3, { deTienda: 3, elecciones: { X: texto } })]);
const b = surtidoDeLaPartida([bordada], "a", SIN, hayDe)[0]!;
comprobar("con texto bordado: todo de almacén", es(b, 0, 3) && b.porBordado === 3 && b.max === 0);
comprobar(
  "con el bordado apagado vuelve lo elegido",
  es(
    surtidoDeLaPartida([bordada], "a", { incluirLogo: false, incluirCinta: false }, hayDe)[0]!,
    3,
    0,
  ),
);
comprobar(
  "con cinta: todo de almacén",
  es(surtidoDeLaPartida([uno], "a", { incluirLogo: true, incluirCinta: true }, hayDe)[2]!, 0, 3),
);
const dos = [p("a", [r("M", 3)]), p("b", [r("M", 3)])];
comprobar(
  "el mismo modelo dos veces no toma dos veces la pieza",
  es(surtidoDeLaPartida(dos, "b", SIN, hayDe)[0]!, 1, 2),
);
comprobar("lo ya tomado de tienda se suma", tiendaYaTomada(dos, "M", SIN, hayDe).get("M") === 4);

/* 3 · Los grupos de una talla viajan aparte: la elección se reparte sin crecer. */
const g = deTiendaPorGrupo([
  r("M", 5, { deTienda: 4, elecciones: { X: texto } }),
  r("M", 3, { deTienda: 4 }),
]);
comprobar("primero los que van sin bordado", g[1]!.deTienda === 3 && g[0]!.deTienda === 1);
comprobar(
  "sin elección no se inventa una",
  deTiendaPorGrupo([r("M", 5)])[0]!.deTienda === undefined,
);

/* 4 · Lo que llega al ERP. */
const erp = repartoTiendaAlmPt(50, 8, false, 5);
comprobar(
  "cant_tienda y cant_almpt salen de la elección",
  erp.cant_tienda === 5 && erp.cant_almpt === 45,
);
comprobar(
  "con bordado, cant_tienda 0",
  repartoTiendaAlmPt(5, 8, soloDeAlmPt(true, false), 5).cant_tienda === 0,
);
const forma = {
  sku: "M-M",
  talla: "M",
  cantidad: 3,
  manga: "Original",
  recorte: false,
  bordados: [],
};
comprobar(
  "el servidor acepta deTienda, y un pedido viejo sin él",
  EsquemaRenglon.safeParse({ ...forma, deTienda: 2 }).success &&
    EsquemaRenglon.safeParse(forma).success &&
    !EsquemaRenglon.safeParse({ ...forma, deTienda: -1 }).success,
);

/* 5 · Otra prenda, otra existencia. */
const prenda = PRENDAS.find((x) => tallasQueSeOfrecenDelModelo(x.sku).length > 0)!;
const talla = tallasQueSeOfrecenDelModelo(prenda.sku)[0]!;
const cambiada = conModeloNuevo(
  { ...p("a", [r(talla, 3, { deTienda: 2 })]), lista: "MENUDEO" } as Partida,
  prenda,
);
comprobar(
  "al cambiar de modelo se olvida lo elegido",
  cambiada.partida.renglones.length === 1 && cambiada.partida.renglones[0]!.deTienda === undefined,
);
comprobar("talla que el ERP no trae: no se sabe", hayDeLaTalla([], "M") === null);

console.log(fallas ? `\n${fallas} fallas` : "\nTodo bien");
process.exit(fallas ? 1 : 0);
