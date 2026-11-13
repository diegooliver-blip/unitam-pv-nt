/* Eval: historial de logotipos del cliente (Diego, 2026-10-15).
 * Orden por último uso, agrupado por clave, claves de tamaño fuera, fechas
 * dd/mmm/aaaa y «Sin uso registrado» para los que nunca viajaron.
 * Datos sintéticos: ninguna clave ni cliente real. */
import { revisarConsulta, crearConsultorSimulado } from "../../bridge/consultar-catalogo";
import { crearServicio, SQL_USO_DE_LOGOTIPOS } from "../../bridge/servicio";
import { EjecutorSimulado } from "../../bridge/simulado";
import { UsoDeLogotipo } from "../../src/lib/erp/contrato-bridge";
import {
  adaptarUsoDeLogotipos,
  esClaveDeTamano,
  fechaDeUso,
  ordenarPorUltimoUso,
  textoDeUso,
  ultimoALaVista,
} from "../../src/lib/erp/historial-de-logotipos";

let fallas = 0;
const ok = (c: boolean, m: string) => {
  console.log(`${c ? "OK  " : "FALLA"} ${m}`);
  if (!c) fallas++;
};

// 1. El SELECT pasa la guarda (SELECT, TOP, sin escritura) y es parametrizado.
let guarda = true;
try {
  revisarConsulta({ nombre: "x", texto: SQL_USO_DE_LOGOTIPOS, parametros: [], timeoutMs: 1 });
} catch {
  guarda = false;
}
ok(guarda, "SQL_USO_DE_LOGOTIPOS pasa la guarda de solo lectura");
ok(
  SQL_USO_DE_LOGOTIPOS.includes("@cte") && /TOP 200/.test(SQL_USO_DE_LOGOTIPOS),
  "parámetro @cte y TOP 200",
);
ok(/pvpedidos\.fechagen|p\.fechagen/.test(SQL_USO_DE_LOGOTIPOS), "la fecha es pvpedidos.fechagen");

// 2. Adaptador: LG006A (texto) fuera, agrupa por clave, ordena.
const filas = [
  {
    logo: "ZZ001 ",
    ultimoUso: new Date("2026-08-01T10:00:00Z"),
    primerUso: new Date("2026-01-02T10:00:00Z"),
    pedidos: 3,
  },
  {
    logo: "LG006A",
    ultimoUso: new Date("2026-10-07T10:00:00Z"),
    primerUso: new Date("2026-06-01T10:00:00Z"),
    pedidos: 6,
  },
  {
    logo: "ZZ002",
    ultimoUso: "2026-10-06T18:52:11.430Z",
    primerUso: "2026-10-06T18:52:11.430Z",
    pedidos: 1,
  },
  {
    logo: "zz001",
    ultimoUso: "2026-09-01T10:00:00Z",
    primerUso: "2025-12-01T10:00:00Z",
    pedidos: 1,
  },
  { logo: "", ultimoUso: "2026-10-10T10:00:00Z", primerUso: "2026-10-10T10:00:00Z", pedidos: 1 },
  { logo: "ZZ003", ultimoUso: null, primerUso: null, pedidos: 0 },
];
const usos = adaptarUsoDeLogotipos(filas);
ok(
  usos.every((u) => UsoDeLogotipo.safeParse(u).success),
  "cumple el contrato",
);
ok(esClaveDeTamano("LG006A") && !esClaveDeTamano("VC162B"), "LG006A es clave de tamaño, VC162B no");
ok(!usos.some((u) => u.clave === "LG006A"), "el texto (LG006A) no cuenta como logotipo");
ok(!usos.some((u) => u.clave === "" || u.clave === "ZZ003"), "sin clave o sin fecha: fuera");
ok(
  usos.map((u) => u.clave).join(",") === "ZZ002,ZZ001",
  "del más reciente al más viejo; ZZ001/zz001 en uno",
);

// 3. Unir con los logotipos del cliente: los sin uso al final, en su orden.
const logos = [{ clave: "AA9" }, { clave: "ZZ001" }, { clave: "BB1" }, { clave: "ZZ002" }];
const unidos = ordenarPorUltimoUso(logos, usos);
ok(
  unidos.map((l) => l.clave).join(",") === "ZZ002,ZZ001,AA9,BB1",
  "usados primero; sin uso en su orden",
);
ok(
  unidos[0].esElMasReciente && unidos.filter((l) => l.esElMasReciente).length === 1,
  "un solo «Último que usó»",
);
ok(unidos.find((l) => l.clave === "ZZ001")?.pedidos === 4, "ZZ001 y zz001 se suman (4 pedidos)");
const sinNada = ordenarPorUltimoUso(logos, null);
ok(
  sinNada.every((l) => !l.esElMasReciente && l.ultimoUso === null),
  "sin ERP: nadie es el más reciente",
);

// 4. Textos.
ok(
  fechaDeUso("2026-10-07T23:46:16.230Z") === "07/oct/2026",
  "dd/mmm/aaaa en UTC (sin correr el día)",
);
ok(
  textoDeUso({ ultimoUso: "2026-10-06T18:52:11.430Z", pedidos: 1 }) ===
    "Último uso: 06/oct/2026 · 1 pedido",
  "singular",
);
ok(
  textoDeUso({ ultimoUso: "2026-08-01T10:00:00Z", pedidos: 6 }) ===
    "Último uso: 01/ago/2026 · 6 pedidos",
  "plural",
);
ok(textoDeUso({ ultimoUso: null, pedidos: 0 }) === "Sin uso registrado", "placeholder honesto");

// 5. Servicio del bridge con consultor inyectado.
const consultor = crearConsultorSimulado({
  cliente_logotipos_uso: filas.map((f) => ({ ...f, _param: { cte: "CTE-PRUEBA" } })),
});
const svc = crearServicio({
  ejecutor: new EjecutorSimulado(),
  simulado: true,
  dirSnapshot: "",
  consultor,
});
ok((await svc.usoDeLogotiposDelCliente({})).status === 400, "sin cliente: 400");
ok(
  (await svc.usoDeLogotiposDelCliente({ cliente: "X".repeat(16) })).status === 400,
  "cliente > 15: 400",
);
const r = await svc.usoDeLogotiposDelCliente({ cliente: "cte-prueba" });
const datos = (r.cuerpo as { datos: { clave: string }[] }).datos;
ok(
  r.status === 200 && datos.length === 2 && datos[0].clave === "ZZ002",
  "servicio: 200, 2 logotipos, el más reciente primero",
);
const otro = await svc.usoDeLogotiposDelCliente({ cliente: "OTRO" });
ok(
  (otro.cuerpo as { datos: unknown[] }).datos.length === 0,
  "otro cliente: lista vacía, sin inventar",
);

// El único a la vista en 4.1: nunca «todavía no tiene» con usados en la lista.
{
  const usadosSinte = [
    { clave: "ZZ010", descripcion: "" },
    { clave: "ZZ011", descripcion: "" },
  ];
  const v = ultimoALaVista([] as { clave: string }[], usadosSinte);
  ok(
    v !== null && v.logo.clave === "ZZ010" && v.de === "usados" && v.cuantos === 2,
    "a la vista: índice vacío y usados → el último usado, no «todavía no tiene»",
  );
  const s = ultimoALaVista([{ clave: "ZZ001" }], usadosSinte);
  ok(
    s?.logo.clave === "ZZ001" && s.de === "suyos" && s.cuantos === 3,
    "a la vista: los suyos ganan",
  );
  const rep = ultimoALaVista([{ clave: "ZZ010" }], [{ clave: "zz010 " }]);
  ok(rep?.cuantos === 1, "a la vista: la misma clave en las dos fuentes cuenta una vez");
  ok(ultimoALaVista([], []) === null, "a la vista: ninguna fuente trae uno → null");
}

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo OK");
process.exit(fallas ? 1 : 0);
