/* Eval: «Lo que suele comprar» (Diego, 2026-11-30).
 * Afinidad por pedido con decaimiento, color habitual, curva de tallas,
 * descontinuadas al reporte, agotadas al final, el respaldo con los
 * resúmenes y la ruta del bridge con SQL simulado (sin ERP, sin credenciales).
 * Datos sintéticos: ningún cliente ni folio real.
 * Corre: npm run datos:probar:habituales */
import { revisarConsulta, crearConsultorSimulado } from "../../bridge/consultar-catalogo";
import { adaptarPrendasCompradas, SQL_PRENDAS_DEL_CLIENTE } from "../../bridge/historial";
import { crearServicio } from "../../bridge/servicio";
import { EjecutorSimulado } from "../../bridge/simulado";
import { PrendaCompradaDelErp, type CompraAnterior } from "../../src/lib/erp/contrato-bridge";
import type { Prenda } from "../../src/lib/catalogo-oficial";
import {
  aplanarPrendas,
  calcularHabituales,
  comprasDesdeResumenes,
  desempateHabitual,
  haceCuantoCompro,
  MAX_EN_SECCION,
  pesoDePedido,
  rangoDeTallas,
  razonBreve,
  razonDeHabitual,
  type CompraDePrenda,
} from "../../src/lib/habituales";
import { compararPrendas } from "../../src/lib/vitrinas-del-catalogo";

let fallas = 0;
const ok = (c: boolean, m: string) => {
  console.log(`${c ? "OK  " : "FALLA"} ${m}`);
  if (!c) fallas++;
};

const AHORA = Date.parse("2026-11-30T12:00:00Z");
const DIA = 86_400_000;
const hace = (dias: number) => new Date(AHORA - dias * DIA).toISOString();

const prenda = (sku: string, color: string, extra: Partial<Prenda> = {}): Prenda => ({
  sku,
  skuPrecio: sku.slice(0, 10),
  clase: "PT_PLAYERA",
  descripcion: `PRENDA ${sku}`,
  genero: "Unisex",
  color,
  material: "",
  manga: "",
  foto: "",
  tallas: ["0S", "0M", "0L", "XL"],
  vistas: 0,
  cotizable: true,
  motivoSinPrecio: "",
  corridaSinConfirmar: false,
  ...extra,
});
/* ZZPOLO0001 en dos colores (01 azul marino, 02 blanco); ZZCAMI0001 en uno. */
const CATALOGO: Prenda[] = [
  prenda("ZZPOLO000101C", "AZUL MARINO"),
  prenda("ZZPOLO000102C", "BLANCO"),
  prenda("ZZCAMI000101C", "GRIS"),
  prenda("ZZFILI000101C", "VINO"),
  prenda("ZZPANT000101C", "NEGRO"),
];
const c = (
  modelo: string,
  talla: string,
  pedido: string,
  dias: number,
  piezas = 1,
): CompraDePrenda => ({ modelo, talla, pedido, fecha: hace(dias), piezas });

// 1. El peso decae por pedido: 1 hoy, 0.5 a los 180 días, 0.25 al año.
ok(pesoDePedido(0) === 1, "peso de hoy = 1");
ok(Math.abs(pesoDePedido(180) - 0.5) < 1e-12, "peso a 180 días = 0.5");
ok(Math.abs(pesoDePedido(360) - 0.25) < 1e-12, "peso a 360 días = 0.25");

// 2. Por PEDIDO, no por pieza: 3 pedidos chicos de la polo ganan a 1 enorme.
{
  const compras = [
    c("ZZPOLO000101C", "0M", "PB1", 10, 2),
    c("ZZPOLO000101C", "0L", "PB1", 10, 3),
    c("ZZPOLO000101C", "0M", "PB2", 40, 1),
    c("ZZPOLO000101C", "0M", "PB3", 70, 1),
    c("ZZCAMI000101C", "0M", "PB4", 5, 300),
  ];
  const { habituales } = calcularHabituales(compras, CATALOGO, { ahora: AHORA });
  ok(habituales[0]?.estilo === "ZZPOLO0001", "3 pedidos de la polo > 1 pedido de 300 camisas");
  ok(habituales[0]?.pedidos === 3, "la polo: 3 pedidos distintos (2 tallas en PB1 cuentan uno)");
  ok(habituales[0]?.piezas === 7, "la polo: 7 piezas");
  ok(habituales[0]?.motivo === "seguido", "≥ 2 pedidos → «Lo compra seguido»");
  ok(habituales[1]?.motivo === "ultima", "1 pedido → «Compró la última vez»");
  const esperado = pesoDePedido(10) + pesoDePedido(40) + pesoDePedido(70);
  ok(Math.abs((habituales[0]?.puntaje ?? 0) - esperado) < 1e-9, "puntaje = Σ 0.5^(días/180)");
}

// 3. Ventana de 24 meses: lo de hace 25 meses no cuenta.
{
  const { habituales } = calcularHabituales(
    [c("ZZPOLO000101C", "0M", "PB1", 25 * 30.5), c("ZZCAMI000101C", "0M", "PB2", 30)],
    CATALOGO,
    { ahora: AHORA },
  );
  ok(
    habituales.length === 1 && habituales[0]!.estilo === "ZZCAMI0001",
    "fuera de 24 meses: no entra",
  );
}

// 4. Desempate: mismo puntaje → más piezas; mismas piezas → la más reciente.
{
  const r = calcularHabituales(
    [c("ZZCAMI000101C", "0M", "PB1", 30, 2), c("ZZFILI000101C", "0M", "PB1", 30, 5)],
    CATALOGO,
    { ahora: AHORA },
  );
  ok(r.habituales[0]?.estilo === "ZZFILI0001", "empate de puntaje: gana la de más piezas");
  const s = calcularHabituales(
    [c("ZZCAMI000101C", "0M", "PB1", 30, 2), c("ZZFILI000101C", "0M", "PB1", 30, 2)],
    CATALOGO,
    { ahora: AHORA },
  );
  ok(
    s.habituales.map((h) => h.estilo).join(",") === "ZZCAMI0001,ZZFILI0001",
    "empate total: orden estable por clave",
  );
}

// 5. Color habitual = el de mayor puntaje; tallas = la curva de la compra más reciente.
{
  const compras = [
    c("ZZPOLO000102C", "XL", "PB9", 3, 1), // blanco: 1 pedido reciente
    c("ZZPOLO000101C", "0S", "PB1", 20, 2), // azul: 3 pedidos
    c("ZZPOLO000101C", "0M", "PB1", 20, 2),
    c("ZZPOLO000101C", "0M", "PB2", 50, 2),
    c("ZZPOLO000101C", "0L", "PB3", 80, 2),
  ];
  const h = calcularHabituales(compras, CATALOGO, { ahora: AHORA }).habituales[0]!;
  ok(h.prenda.sku === "ZZPOLO000101C", "color habitual: azul marino (más puntaje), no el último");
  ok(
    h.colores.map((p) => p.sku).join(",") === "ZZPOLO000101C,ZZPOLO000102C",
    "los colores que ha comprado, del de más puntaje al de menos",
  );
  ok(h.tallas.join(",") === "XL", "tallas: la curva de su compra más reciente (PB9)");
  const h2 = calcularHabituales(compras.slice(1), CATALOGO, { ahora: AHORA }).habituales[0]!;
  ok(h2.tallas.join(",") === "0S,0M", "curva ordenada de chica a grande (0S, 0M)");
  ok(
    razonDeHabitual(h2, AHORA) === "3 pedidos · último hace 20 días · azul marino, 0S a 0M",
    `razón en una línea: «${razonDeHabitual(h2, AHORA)}»`,
  );
  ok(razonBreve(h2) === "3 pedidos · 0S a 0M", `razón breve de la tarjeta: «${razonBreve(h2)}»`);
}

// 6. Color habitual SIN tarjeta: se propone el siguiente que sí está.
{
  const compras = [
    c("ZZPOLO000109C", "0M", "PB1", 10),
    c("ZZPOLO000109C", "0M", "PB2", 20),
    c("ZZPOLO000102C", "0M", "PB3", 300),
  ];
  const h = calcularHabituales(compras, CATALOGO, { ahora: AHORA }).habituales[0]!;
  ok(h.prenda.sku === "ZZPOLO000102C", "color 09 no está en catálogo: se propone el 02");
}

// 7. Descontinuada (sin equivalente en el catálogo): no se muestra, va al reporte.
{
  const r = calcularHabituales(
    [c("ZZVIEJ000101C", "0M", "PB1", 5), c("ZZVIEJ000101C", "0M", "PB2", 9)],
    CATALOGO,
    { ahora: AHORA },
  );
  ok(r.habituales.length === 0, "descontinuada: no sale en la sección");
  ok(
    r.descontinuadas.length === 1 &&
      r.descontinuadas[0]!.estilo === "ZZVIEJ0001" &&
      r.descontinuadas[0]!.pedidos === 2,
    "descontinuada: en el reporte con su modelo y sus pedidos",
  );
}

// 8. Tarjeta curada de 10 (sin color) también es equivalente.
{
  const cat = [...CATALOGO, prenda("ZZCURA0001", "")];
  const r = calcularHabituales([c("ZZCURA000105C", "0M", "PB1", 5)], cat, { ahora: AHORA });
  ok(r.habituales[0]?.prenda.sku === "ZZCURA0001", "modelo de 13 → tarjeta curada de 10");
}

// 9. Agotada: al final y marcada (la tarjeta del catálogo la deshabilita).
{
  const compras = [
    c("ZZPOLO000101C", "0M", "PB1", 5),
    c("ZZPOLO000101C", "0M", "PB2", 9),
    c("ZZCAMI000101C", "0M", "PB3", 300),
  ];
  const r = calcularHabituales(compras, CATALOGO, {
    ahora: AHORA,
    agotados: new Set(["ZZPOLO000101C"]),
  });
  ok(
    r.habituales.map((h) => h.estilo).join(",") === "ZZCAMI0001,ZZPOLO0001" &&
      r.habituales[1]!.agotada &&
      !r.habituales[0]!.agotada,
    "agotada: al final aunque tenga más puntaje",
  );
}

// 10. Sin compras: no hay nada (la sección no existe).
ok(
  calcularHabituales([], CATALOGO, { ahora: AHORA }).habituales.length === 0,
  "sin compras: lista vacía",
);
ok(MAX_EN_SECCION === 8, "hasta 8 tarjetas a la vista");

// 11. Textos.
ok(haceCuantoCompro(hace(0.2), AHORA) === "hoy", "«hoy»");
ok(haceCuantoCompro(hace(1), AHORA) === "hace 1 día", "«hace 1 día»");
ok(haceCuantoCompro(hace(95), AHORA) === "hace 3 meses", "«hace 3 meses»");
ok(haceCuantoCompro(hace(35), AHORA) === "hace 1 mes", "«hace 1 mes»");
ok(rangoDeTallas([]) === "" && rangoDeTallas(["0M"]) === "0M", "rango: vacío y una talla");
ok(
  razonDeHabitual(
    { pedidos: 1, ultimaFecha: hace(10), tallas: [], prenda: prenda("ZZX0000001C", "") },
    AHORA,
  ) === "1 pedido · hace 10 días",
  "razón sin color ni tallas (respaldo): no inventa",
);

// 12. Respaldo: los resúmenes de ?n=5 (sin canceladas, sin tallas).
{
  const res = (folio: string, dias: number, modelos: string[], estatus = "Surtido") =>
    ({
      serie: "PB",
      folio,
      sucursal: "PRUEBAS",
      fecha: hace(dias),
      total: 100,
      status: "1",
      estatus,
      piezas: 2,
      modelos,
    }) satisfies CompraAnterior;
  const compras = comprasDesdeResumenes([
    res("1", 5, ["ZZPOLO000101C", "ZZPOLO000101C"]),
    res("2", 9, ["ZZPOLO000101C", "ZZCORTO"]),
    res("3", 2, ["ZZCAMI000101C"], "CANCELADO"),
  ]);
  ok(
    compras.length === 2 && compras.every((x) => x.modelo === "ZZPOLO000101C" && x.talla === ""),
    "respaldo: sin canceladas, sin modelos de menos de 13, un renglón por pedido y modelo",
  );
  const h = calcularHabituales(compras, CATALOGO, { ahora: AHORA }).habituales;
  ok(h.length === 1 && h[0]!.pedidos === 2 && h[0]!.tallas.length === 0, "respaldo: 2 pedidos");
}

// 13. Búsqueda: entre iguales, las habituales suben; lo cotizable sigue mandando.
{
  const puntajes = new Map([["ZZFILI0001", 2]]);
  const lista = [
    CATALOGO[2]!,
    CATALOGO[3]!,
    prenda("ZZFILI000102C", "", { cotizable: false }),
  ].sort(compararPrendas(() => 0, desempateHabitual(puntajes)));
  ok(lista[0]!.sku === "ZZFILI000101C", "la habitual sube entre las de igual relevancia");
  ok(lista[2]!.sku === "ZZFILI000102C", "la no cotizable sigue al final aunque sea del estilo");
  const sinCliente = [CATALOGO[2]!, CATALOGO[3]!].sort(compararPrendas(() => 0));
  ok(sinCliente[0]!.sku === "ZZCAMI000101C", "sin cliente: el orden de siempre");
}

// 14. Bridge · el SELECT pasa la guarda y usa las columnas reales del historial.
let guarda = true;
try {
  revisarConsulta({ nombre: "x", texto: SQL_PRENDAS_DEL_CLIENTE, parametros: [], timeoutMs: 1 });
} catch {
  guarda = false;
}
ok(guarda, "SQL_PRENDAS_DEL_CLIENTE pasa la guarda de solo lectura (SELECT, TOP, sin #)");
for (const col of [
  "p.cve_cte = @cte",
  "DATEADD(month, -@meses, GETDATE())",
  "Pvcatestatus e ON p.[status] = e.clave",
  "e.Descripcion",
  "pvPedMod m",
  "ITMCLSCD",
  "'PT_CONCEPT'",
  "TOP 5000",
])
  ok(SQL_PRENDAS_DEL_CLIENTE.includes(col), `SQL: ${col}`);

// 15. Adaptador: agrega por modelo de 13 y talla; pedidos distintos; última fecha.
const filas = [
  {
    modelo: "ZZPOLO000101C ",
    talla: "0M ",
    pedido: "PB000001",
    fecha: new Date(hace(10)),
    piezas: 2,
  },
  { modelo: "ZZPOLO000101C", talla: "0M", pedido: "PB000002", fecha: hace(40), piezas: 1 },
  { modelo: "ZZPOLO000101C", talla: "0L", pedido: "PB000001", fecha: hace(10), piezas: 3 },
  { modelo: "ZZCORTO", talla: "0M", pedido: "PB000003", fecha: hace(3), piezas: 1 },
  { modelo: "ZZPOLO000101C", talla: "0M", pedido: "", fecha: hace(3), piezas: 1 },
  { modelo: "ZZPOLO000101C", talla: "0M", pedido: "PB000004", fecha: "no-es-fecha", piezas: 1 },
];
const agregado = adaptarPrendasCompradas(filas);
ok(
  agregado.every((p) => PrendaCompradaDelErp.safeParse(p).success),
  "cumple el contrato PrendaCompradaDelErp",
);
const m0M = agregado.find((p) => p.talla === "0M");
ok(
  agregado.length === 2 && m0M?.pedidos === 2 && m0M.piezas === 3 && m0M.ultimaFecha === hace(10),
  "0M: 2 pedidos, 3 piezas, última fecha la más reciente",
);
ok(
  !agregado.some((p) => p.modelo === "ZZCORTO"),
  "modelo de menos de 13, sin pedido o sin fecha legible: fuera",
);
const plano = aplanarPrendas(agregado);
ok(plano.length === 3, "aplanar: un renglón por modelo, talla y pedido");
const h = calcularHabituales(plano, CATALOGO, { ahora: AHORA }).habituales[0]!;
ok(h.pedidos === 2 && h.tallas.join(",") === "0M,0L", "del bridge a la sección, de punta a punta");

// 16. Servicio con consultor simulado: parámetros, 400 y aislamiento por cliente.
const consultor = crearConsultorSimulado({
  cliente_prendas: filas.map((f) => ({ ...f, _param: { cte: "ZZCTE1", meses: 24 } })),
});
const svc = crearServicio({
  ejecutor: new EjecutorSimulado(),
  simulado: true,
  dirSnapshot: "",
  consultor,
});
ok((await svc.prendasDelCliente("", {})).status === 400, "sin clave: 400");
ok((await svc.prendasDelCliente("X".repeat(16), {})).status === 400, "clave > 15: 400");
ok((await svc.prendasDelCliente("ZZCTE1", { meses: "0" })).status === 400, "meses 0: 400");
ok((await svc.prendasDelCliente("ZZCTE1", { meses: "61" })).status === 400, "meses 61: 400");
ok(
  (await svc.prendasDelCliente("ZZCTE1", { meses: "dos" })).status === 400,
  "meses no entero: 400",
);
const r = await svc.prendasDelCliente("zzcte1", {});
const datos = (r.cuerpo as { datos: PrendaCompradaDelErp[] }).datos;
ok(
  r.status === 200 && datos.length === 2,
  "servicio: 200 con meses=24 por omisión, clave en mayúsculas",
);
const otro = await svc.prendasDelCliente("ZZCTE2", {});
ok(
  otro.status === 200 && (otro.cuerpo as { datos: unknown[] }).datos.length === 0,
  "otro cliente: lista vacía (lo de ZZCTE1 nunca)",
);
const doce = await svc.prendasDelCliente("ZZCTE1", { meses: "12" });
ok(
  (doce.cuerpo as { datos: unknown[] }).datos.length === 0,
  "meses=12 viaja como parámetro @meses (el simulado filtra por él)",
);

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo OK");
process.exit(fallas ? 1 : 0);
