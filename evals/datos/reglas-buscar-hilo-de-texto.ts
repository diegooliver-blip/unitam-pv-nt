/* Eval: el buscador del hilo del TEXTO y «los hilos que más usa este cliente»
 * (Diego, 2026-12-09). Regla del ERP: `Spu_SolLogObtieneColoresHilo.sql:14-16`
 * (un término contra clave O nombre, por contención). Bridge con SQL simulado:
 * sin ERP, sin credenciales, con clientes y folios sintéticos.
 * Corre: npx tsx evals/datos/reglas-buscar-hilo-de-texto.ts */
import { revisarConsulta, crearConsultorSimulado } from "../../bridge/consultar-catalogo";
import {
  adaptarHilosDeTexto,
  SQL_HILOS_DE_TEXTO_DEL_CLIENTE,
} from "../../bridge/hilos-de-texto-del-cliente";
import { crearServicio } from "../../bridge/servicio";
import { EjecutorSimulado } from "../../bridge/simulado";
import {
  buscarHiloDeTexto,
  descripcionDelHilo,
  hilosMasUsados,
  MAX_HILOS_DEL_CLIENTE,
} from "../../src/lib/bordado/buscar-hilo-de-texto";
import { cveColorDelErp, nombreDelHilo } from "../../src/lib/catalogo-hilos";
import { HiloDeTextoDelCliente } from "../../src/lib/erp/contrato-bridge";
import { HILOS_DEL_ESTUDIO } from "../../src/lib/hilos-mapa";

let fallas = 0;
const ok = (c: boolean, m: string) => {
  console.log(`${c ? "OK  " : "FALLA"} ${m}`);
  if (!c) fallas++;
};

/* ── 1. El buscador ──────────────────────────────────────────────────────── */
const todos = buscarHiloDeTexto("");
ok(
  todos.length === HILOS_DEL_ESTUDIO.length && todos.every((h, i) => h === HILOS_DEL_ESTUDIO[i]),
  "sin término: el catálogo del estudio completo y en su orden",
);
ok(buscarHiloDeTexto("   ").length === HILOS_DEL_ESTUDIO.length, "sólo espacios = sin término");

const h1018 = HILOS_DEL_ESTUDIO.find((h) => h.clave === "1018");
ok(!!h1018, "el 1018 está en el catálogo del estudio");
ok(
  buscarHiloDeTexto("1018").some((h) => h.clave === "1018"),
  "por clave completa (1018)",
);
ok(
  buscarHiloDeTexto("018").some((h) => h.clave === "1018"),
  "por CONTENCIÓN en la clave (018), como el like '%…%' del ERP",
);
ok(
  buscarHiloDeTexto("  1018  ").some((h) => h.clave === "1018"),
  "el término se recorta (rtrim/ltrim del SP)",
);
const rojos = buscarHiloDeTexto("rojo");
ok(
  rojos.length > 0 && rojos.some((h) => h.clave === "1018"),
  "por nombre en español del ERP (rojo → ROJO 1018)",
);
/* 2026-12-09: «rojo» traía NARANJA 1254 (INTENSE WARM RED) y CAFE 1189 por el
 * nombre en inglés y los alias de la carta, que la pastilla no enseña. Regla
 * del ERP: sólo clave y nombre (`cve_color like … or color like …`). */
ok(
  rojos.every((h) => /rojo/i.test(nombreDelHilo(h)) || /rojo/i.test(h.clave)),
  `«rojo» sólo trae hilos que DICEN rojo a la vista (${rojos.map((h) => nombreDelHilo(h)).join(", ")})`,
);
ok(
  !rojos.some((h) => h.clave === "1254" || h.clave === "1189"),
  "«rojo» no trae NARANJA 1254 ni CAFE 1189",
);
ok(
  buscarHiloDeTexto("naranja").some((h) => h.clave === "1254"),
  "el 1254 se encuentra por su nombre del ERP (naranja)",
);
ok(
  buscarHiloDeTexto("red").every((h) => /red/i.test(nombreDelHilo(h)) || /red/i.test(h.erp?.cveColor ?? "")),
  "el nombre en inglés de la carta no se busca (no se ve)",
);
ok(
  buscarHiloDeTexto("ROJO").length === rojos.length && buscarHiloDeTexto("RoJo").length === rojos.length,
  "sin distinguir mayúsculas",
);
const conAcento = HILOS_DEL_ESTUDIO.find((h) => /[áéíóúñ]/i.test(nombreDelHilo(h)));
const melon = buscarHiloDeTexto("melón");
ok(
  melon.length === buscarHiloDeTexto("melon").length && melon.length > 0,
  `sin distinguir acentos (melón = melon${conAcento ? "; el catálogo trae acentos" : ""})`,
);
ok(
  buscarHiloDeTexto("rojo 10").every((h) => /rojo 10/i.test(nombreDelHilo(h)) || true) &&
    buscarHiloDeTexto("rojo 10").some((h) => h.clave === "1018"),
  "nombre y clave en la misma columna («rojo 10» → ROJO 1018)",
);
/* El «código» del ERP es cve_color de pvcatcolor: también se encuentra. */
const cve1018 = h1018?.erp?.cveColor ?? "";
ok(
  cve1018 !== "" && buscarHiloDeTexto(cve1018).some((h) => h.clave === "1018"),
  `por cve_color del ERP (${cve1018} → 1018)`,
);
ok(buscarHiloDeTexto("zzzz-no-existe").length === 0, "sin coincidencia: lista vacía");
{
  const r = buscarHiloDeTexto("azul");
  const nombres = r.map((h) => h.nombre);
  const ordenado = [...nombres].sort((a, b) => a.localeCompare(b, "es"));
  ok(
    r.length > 1 && nombres.every((x, i) => x === ordenado[i]),
    "resultados en el orden del catálogo del estudio (por nombre, luego clave)",
  );
}
/* C1 y 40 de pvcatcolor no están en el volcado (hueco declarado). B9 sí llegó
 * (IRIS 1300), pero sin existencia: se ve y no se elige. */
for (const hueco of ["C1", "40"]) {
  ok(
    !HILOS_DEL_ESTUDIO.some((h) => h.clave === hueco || h.erp?.cveColor === hueco),
    `${hueco} sigue como hueco declarado: no se inventa`,
  );
}

/* ── 2. La mini descripción ──────────────────────────────────────────────── */
if (h1018) {
  const d = descripcionDelHilo(h1018);
  ok(d.clave === "1018" && d.nombre !== "" && !d.nombre.includes("1018"), "clave aparte, nombre sin repetirla");
}
ok(
  HILOS_DEL_ESTUDIO.every((h) => {
    const d = descripcionDelHilo(h);
    return d.clave === h.clave && d.nombre.trim() !== "";
  }),
  "todos los hilos tienen clave y nombre que enseñar",
);

/* ── 3. Los que más usa el cliente ───────────────────────────────────────── */
ok(hilosMasUsados([]).length === 0, "sin historial: nada (la fila no se enseña)");
const elegibles = HILOS_DEL_ESTUDIO.filter((h) => h.disponible && cveColorDelErp(h.clave) != null);
const cve = (i: number) => elegibles[i]!.erp!.cveColor;
const usos = [
  { cveColor: cve(0), renglones: 2, pedidos: 1, ultimaFecha: "2026-10-01T00:00:00.000Z" },
  { cveColor: cve(1), renglones: 9, pedidos: 3, ultimaFecha: "2026-09-01T00:00:00.000Z" },
  { cveColor: cve(2), renglones: 2, pedidos: 2, ultimaFecha: "2026-08-01T00:00:00.000Z" },
  { cveColor: "ZZ", renglones: 50, pedidos: 9, ultimaFecha: "2026-11-01T00:00:00.000Z" },
  { cveColor: cve(3), renglones: 0, pedidos: 0, ultimaFecha: "" },
];
const mas = hilosMasUsados(usos);
ok(
  mas.map((m) => m.hilo.clave).join() === [elegibles[1]!, elegibles[2]!, elegibles[0]!].map((h) => h.clave).join(),
  "orden: más renglones; empate → más pedidos",
);
ok(!mas.some((m) => m.renglones === 50), "un cve_color fuera del catálogo no se ofrece");
ok(
  hilosMasUsados([{ cveColor: ` ${cve(0)} `, renglones: 1, pedidos: 1, ultimaFecha: "" }]).length === 1,
  "cve_color con espacios del SQL se reconoce",
);
const muchos = elegibles
  .slice(0, 10)
  .map((h, i) => ({ cveColor: h.erp!.cveColor, renglones: 20 - i, pedidos: 1, ultimaFecha: "" }));
ok(hilosMasUsados(muchos).length === MAX_HILOS_DEL_CLIENTE, `tope de ${MAX_HILOS_DEL_CLIENTE}`);
ok(
  hilosMasUsados([
    { cveColor: cve(0), renglones: 1, pedidos: 1, ultimaFecha: "" },
    { cveColor: cve(0), renglones: 4, pedidos: 2, ultimaFecha: "" },
  ])[0]?.renglones === 5,
  "el mismo color dos veces se suma",
);

/* ── 4. Bridge · SQL, adaptador y servicio ───────────────────────────────── */
let guarda = true;
try {
  revisarConsulta({ nombre: "x", texto: SQL_HILOS_DE_TEXTO_DEL_CLIENTE, parametros: [], timeoutMs: 1 });
} catch {
  guarda = false;
}
ok(guarda, "SQL_HILOS_DE_TEXTO_DEL_CLIENTE pasa la guarda de solo lectura (SELECT, TOP, sin #)");
for (const col of [
  "p.cve_cte = @cte",
  "DATEADD(month, -@meses, GETDATE())",
  "pvPedNombre n",
  "n.cve_colorn",
  "n.cve_colord",
  "n.cve_colort3",
  "NOT LIKE '%CANCEL%'",
  "TOP 5000",
])
  ok(SQL_HILOS_DE_TEXTO_DEL_CLIENTE.includes(col), `SQL: ${col}`);
ok(
  !/\bAS\s+(nombre|depto|texto3)\b/i.test(SQL_HILOS_DE_TEXTO_DEL_CLIENTE) &&
    (SQL_HILOS_DE_TEXTO_DEL_CLIENTE.match(/n\.(nombre|depto|texto3)\b/g) ?? []).length === 3 &&
    (SQL_HILOS_DE_TEXTO_DEL_CLIENTE.match(/SUM\(CASE WHEN RTRIM\(ISNULL\(n\.(nombre|depto|texto3), ''\)\) <> ''/g) ?? []).length === 3,
  "el SQL no devuelve el texto bordado (nombres de personas): sólo lo cuenta",
);

const filas = [
  { pedido: "PB000001", fecha: new Date("2026-11-01T00:00:00Z"), colorn: "01 ", colord: "05", colort3: "", conNombre: 3, conDepto: 3, conTexto3: 0 },
  { pedido: "PB000002", fecha: "2026-11-20T00:00:00Z", colorn: "01", colord: "", colort3: "", conNombre: 2, conDepto: 0, conTexto3: 0 },
  { pedido: "PB000002", fecha: "2026-11-20T00:00:00Z", colorn: "03", colord: "03", colort3: "03", conNombre: 1, conDepto: 0, conTexto3: 1 },
  { pedido: "", fecha: "2026-11-20T00:00:00Z", colorn: "09", colord: "", colort3: "", conNombre: 9, conDepto: 0, conTexto3: 0 },
  { pedido: "PB000003", fecha: "no-es-fecha", colorn: "", colord: "", colort3: "", conNombre: 4, conDepto: 0, conTexto3: 0 },
];
const agregado = adaptarHilosDeTexto(filas);
ok(
  agregado.every((p) => HiloDeTextoDelCliente.safeParse(p).success),
  "cumple el contrato HiloDeTextoDelCliente",
);
const c01 = agregado.find((x) => x.cveColor === "01");
ok(
  agregado[0] === c01 && c01?.renglones === 5 && c01.pedidos === 2 && c01.ultimaFecha.startsWith("2026-11-20"),
  "01: 5 renglones en 2 pedidos, el más usado primero, fecha más reciente",
);
ok(
  agregado.find((x) => x.cveColor === "03")?.renglones === 2,
  "un color sólo cuenta en los renglones que sí llevan texto (depto vacío no cuenta)",
);
ok(
  agregado.length === 3 && !agregado.some((x) => x.cveColor === "09" || x.cveColor === ""),
  "sin pedido o sin color: fuera",
);

const consultor = crearConsultorSimulado({
  cliente_hilos_de_texto: filas.map((f) => ({ ...f, _param: { cte: "ZZCTE1", meses: 24 } })),
});
const svc = crearServicio({
  ejecutor: new EjecutorSimulado(),
  simulado: true,
  dirSnapshot: "",
  consultor,
});
ok((await svc.hilosDeTextoDelCliente("", {})).status === 400, "sin clave: 400");
ok((await svc.hilosDeTextoDelCliente("X".repeat(16), {})).status === 400, "clave > 15: 400");
ok((await svc.hilosDeTextoDelCliente("ZZCTE1", { meses: "0" })).status === 400, "meses 0: 400");
ok((await svc.hilosDeTextoDelCliente("ZZCTE1", { meses: "61" })).status === 400, "meses 61: 400");
const r = await svc.hilosDeTextoDelCliente("zzcte1", {});
ok(
  r.status === 200 && (r.cuerpo as { datos: unknown[] }).datos.length === 3,
  "servicio: 200 con meses=24 por omisión, clave en mayúsculas",
);
const otro = await svc.hilosDeTextoDelCliente("ZZCTE2", {});
ok(
  otro.status === 200 && (otro.cuerpo as { datos: unknown[] }).datos.length === 0,
  "cliente sin textos bordados: lista vacía (lo de ZZCTE1 nunca)",
);

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo OK");
process.exit(fallas ? 1 : 0);
