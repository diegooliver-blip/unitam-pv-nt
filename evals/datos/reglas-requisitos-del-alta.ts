import { readFileSync } from "node:fs";
import { darDeAltaAntesDelPedido, type AccesoAltaCliente } from "../../bridge/alta-cliente";
import {
  COLUMNAS_DE_REQUISITOS,
  REQUISITOS_DEL_ALTA,
  requisitosFaltantes,
} from "../../bridge/requisitos-del-alta";
import { SQL_SALUD_ESCRITURA } from "../../bridge/pool-firme";

/* EL ALTA DE CLIENTE NUEVO NO SE ROMPE EN SILENCIO (Diego, 2026-12-30: «haga lo
 * que haga, no sirve… que no vuelva a pasar NUNCA un error así»). Causa: faltaba
 * permiso en SEGURIDAD..pvClienteSAT, la salud decía «sí puede» y la revisión
 * previa aprobaba; el rechazo salía ya cobrado y firmado. */
let fallas = 0;
const ok = (que: string, cond: boolean, det = "") => {
  console.log(`${cond ? "  ok   " : " FALLA "} ${que}${!cond && det ? ` — ${det}` : ""}`);
  if (!cond) fallas++;
};

/* 1 · La lista cubre TODO lo que el SP vivo toca en otra base. */
const sp = readFileSync("docs/erp/spu_GuardaCliente.vivo.sql", "utf8").replace(/--.*$/gm, "");
const usos: [RegExp, string][] = [
  [/insert\s+(?:into\s+)?(unita|seguridad)\.(?:dbo)?\.(\w+)/gi, "INSERT"],
  [/delete\s+from\s+(seguridad)\.(?:dbo)?\.(\w+)/gi, "DELETE"],
  [/exec\s+(unita|seguridad)\.(?:dbo)?\.(\w+)/gi, "EXECUTE"],
];
const lista = new Set(REQUISITOS_DEL_ALTA.map((r) => `${r.permiso} ${r.objeto}`.toUpperCase()));
let vistos = 0;
for (const [re, permiso] of usos)
  for (const m of sp.matchAll(re)) {
    vistos++;
    const u = `${permiso} ${m[1]}.dbo.${m[2]}`.toUpperCase();
    ok(`el SP usa ${u}: está en la lista`, lista.has(u));
  }
ok("se leyó de verdad el SP (≥ 8 usos en otras bases)", vistos >= 8, String(vistos));

/* 2 · Sin comprobar = falta; y la salud pregunta por la MISMA lista. */
const todo = Object.fromEntries(REQUISITOS_DEL_ALTA.map((_, i) => [`r${i}`, 1]));
ok("con todos los permisos no falta nada", requisitosFaltantes(todo).length === 0);
ok("sin fila, faltan todos", requisitosFaltantes(undefined).length === REQUISITOS_DEL_ALTA.length);
ok(
  "la salud de escritura usa la lista completa",
  SQL_SALUD_ESCRITURA.includes(COLUMNAS_DE_REQUISITOS),
);

/* 3 · Sin permiso se rechaza sin EXEC; con permiso, revisar no escribe. */
let guardados = 0;
const acceso = (faltan: string[]): AccesoAltaCliente => ({
  claveExiste: async () => false,
  clientesConRfc: async () => [],
  cpDeSucursal: async () => "89000",
  permisosFaltantes: async () => faltan,
  guardar: async () => (guardados++, { error: 0, mensaje: "" }),
});
const alta = {
  idcliente: "JUANAPEREZLOPEZ",
  nombre: "JUANA PEREZ LOPEZ",
  sucursal: "PRUEBAS",
  nomcorto: "",
  contacto: "",
  iva: "",
  calle: "",
  colonia: "",
  municipio: "",
  pais: "MEXICO",
  ciudad: "",
  estado: "",
  cp: "",
  tel1: "8331234567",
  tel2: "",
  fax: "",
  agente: "JBARRIOS",
  ctavta: null,
  ctactovta: null,
  rfc: "XAXX010101000",
  susuario: "JBARRIOS",
  usocfdi: "S01",
  correo: "",
  correo2: "",
  observac: "",
  listaPrecio: "",
  observaciones: "",
  Categoria: 8,
  Regimen: 616,
  Constancia: null,
};
const correr = (faltan: string[], soloRevisar: boolean, hechas = new Map<string, string>()) =>
  darDeAltaAntesDelPedido(
    "x",
    alta,
    alta.idcliente,
    { acceso: acceso(faltan), real: true, hechas },
    soloRevisar,
  );
for (const revisar of [true, false]) {
  const r = await correr(["DELETE en SEGURIDAD.dbo.pvClienteSAT"], revisar);
  ok(
    `sin permiso, ${revisar ? "revisar" : "enviar"} rechaza y dice cuál`,
    !r.ok && r.status === 503 && !!r.detalles?.[0]?.includes("SEGURIDAD") && guardados === 0,
    JSON.stringify(r),
  );
}
const hechas = new Map<string, string>();
const rev = await correr([], true, hechas);
ok(
  "con permiso, revisar aprueba sin escribir ni recordar",
  rev.ok && guardados === 0 && hechas.size === 0,
);
const env = await correr([], false, hechas);
ok("con permiso, enviar da de alta una vez", env.ok && Number(guardados) === 1);

/* 4 · El envío y la revisión pasan por el mismo código. */
const pv = readFileSync("bridge/pedido-pv.ts", "utf8");
ok("`revisar` revisa el alta antes de cobrar", /await revisarAlta\(p\.data\.json/.test(pv));

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nRequisitos del alta: todo pasa.");
process.exit(fallas ? 1 : 0);
