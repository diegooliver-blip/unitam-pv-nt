import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { z } from "zod";
import { ProductoDelErp, respuesta } from "@/lib/erp/contrato-bridge";
import { adaptarCliente, adaptarProducto, adaptarSucursales } from "../../bridge/adaptadores";
import { sanearMensaje } from "../../bridge/config";
import { GuardaDeSoloLectura, revisarSoloLectura } from "../../bridge/guarda";
import { crearServicio, explicarZod } from "../../bridge/servicio";
import { crearServidor } from "../../bridge/servidor";
import { EjecutorSimulado } from "../../bridge/simulado";
import { ErrorDeRed, validarValores, type Ejecutor } from "../../bridge/sql";

/* v41 · 7-A · El bridge de solo lectura al ERP, probado en modo simulado
 * (sin VPN ni credenciales): adaptadores, guarda de solo lectura, Zod,
 * snapshot y los 6 endpoints por HTTP. NADA de esto toca el SQL real. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* ── Adaptadores ───────────────────────────────────────────────────────────── */
const sucs = adaptarSucursales([
  { cve_sucursal: "NORTE", sucursal: "NORTE", PassOrig: "secreto-de-prueba" },
  { cve_sucursal: "PRUEBAS", sucursal: "PRUEBAS", PassOrig: "secreto-de-prueba" },
  { cve_sucursal: "OTRA", sucursal: "OTRA", PassOrig: "secreto-de-prueba" },
]);
comprobar(
  "sucursales: solo las del piloto",
  sucs.map((s) => s.clave).join() === "NORTE,PRUEBAS",
  sucs.map((s) => s.clave).join(),
);
comprobar(
  "sucursales: PassOrig no sale del adaptador",
  !JSON.stringify(sucs).includes("secreto") && !JSON.stringify(sucs).includes("PassOrig"),
);
const cli = adaptarCliente({
  CUSTNMBR: "PRUEBA0001",
  CUSTNAME: "CLIENTE DE PRUEBA",
  txrgnnum: "",
  ListaPrecio: "MED MAYORE",
  Distribuidor: false,
  Mayoreo: true,
});
comprobar(
  "cliente: ID de lista del ERP traducido",
  cli.listaPreferida === "MEDIO MAYOREO",
  String(cli.listaPreferida),
);
comprobar("cliente: RFC vacío viaja null, no ''", cli.rfc === null);
comprobar(
  "cliente: prioridad 19 desde la bandera Mayoreo",
  cli.prioridad === 19 && cli.tipo === "Mayoreo",
);
comprobar(
  "cliente: FLDISTRIBU no cae a MENUDEO",
  adaptarCliente({ CUSTNMBR: "X", CUSTNAME: "X", ListaPrecio: "FLDISTRIBU" }).listaPreferida ===
    "FL DISTRIBUIDOR",
);
comprobar(
  "cliente: sin bandera, prioridad null (el Lkp no la distingue)",
  adaptarCliente({ CUSTNMBR: "X", CUSTNAME: "X" }).prioridad === null,
);
const prod = adaptarProducto({
  SKUaux: "EJEMPLO001BLD",
  DescripcionAux: "X",
  Clasificacion: "PT_PLAYERA",
  Descontinuado: 1,
  PermiteMC: 7,
});
comprobar("producto: descontinuado se marca, no se quita", prod.descontinuado === true);
comprobar("producto: PermiteMC fuera de 0/1/2 viaja null", prod.permiteMC === null);
comprobar(
  "producto: columna ausente viaja null",
  prod.color === null && prod.precioMaximo === null,
);

/* ── Guarda de solo lectura ────────────────────────────────────────────────── */
const conUpdate = `CREATE PROCEDURE spu_x AS BEGIN
  SELECT * FROM pvCatSucursal
  UPDATE pvcatclientes SET ListaPrecio = 'MENUDEO' WHERE id_cte = @c
END`;
const v1 = revisarSoloLectura(conUpdate);
comprobar("guarda: UPDATE a tabla real se rechaza", !v1.ok, v1.motivo ?? "");
const conTemp = `CREATE PROCEDURE spu_y(@Articulo VarChar(20)) AS BEGIN
  -- un comentario que dice DELETE FROM pvCatSucursal no cuenta
  Create Table #ValidaExi_1 (SKU VarChar(20))
  Insert Into #ValidaExi_1 Select distinct ITEMNMBR From UNITA..iv10301
  Declare @t Table (a int)
  INSERT @t VALUES (1)
  Update a Set Ctd = x.Cantidad From #Plan a CROSS APPLY DBO.fncPlaneado(a.SKU) as x
  DROP TABLE IF EXISTS #ValidaExi_1
  SELECT 'UPDATE pvCatSucursal' AS texto
END`;
const v2 = revisarSoloLectura(conTemp);
comprobar(
  "guarda: #temp INSERT / UPDATE con alias a #Plan / @tabla se aceptan",
  v2.ok,
  v2.motivo ?? "",
);
comprobar(
  "guarda: SELECT ... INTO tabla real se rechaza",
  !revisarSoloLectura("CREATE PROC p AS SELECT * INTO dbo.Copia FROM t").ok,
);
comprobar("guarda: SQL dinámico se rechaza", !revisarSoloLectura("CREATE PROC p AS EXEC(@sql)").ok);
comprobar(
  "guarda: UPDATE con alias a tabla real se rechaza",
  !revisarSoloLectura("CREATE PROC p AS UPDATE a SET x=1 FROM pvCatSucursal a").ok,
);
// spu_ConsultaArticulo tal como está en el checkout (spu_ConsultaArticulo.sql:21-40), si existe.
try {
  const real = readFileSync(
    "C:/Users/SISTEMAS 11/Documents/NT-ventas/BD/Stored Procedures/spu_ConsultaArticulo.sql",
    "latin1",
  );
  const def = real.slice(real.search(/Create\s+Procedure/i));
  const v = revisarSoloLectura(def);
  comprobar("guarda: spu_ConsultaArticulo del checkout pasa", v.ok, v.motivo ?? "");
} catch {
  console.log("  --    spu_ConsultaArticulo del checkout no está en esta máquina (se omite)");
}
// Anidados y caché del veredicto.
const lecturas: string[] = [];
const defs: Record<string, string> = {
  sp_a: "CREATE PROC sp_a AS BEGIN CREATE TABLE #s (x int) INSERT INTO #s EXEC sp_b END",
  sp_b: "CREATE PROC sp_b AS DELETE FROM pvConteExist",
};
const guarda = new GuardaDeSoloLectura(async (sp) => {
  lecturas.push(sp);
  return defs[sp] ?? null;
});
const va = await guarda.revisar("sp_a");
comprobar("guarda: un SP que llama a otro que escribe se rechaza", !va.ok, va.motivo ?? "");
await guarda.revisar("sp_a");
comprobar(
  "guarda: el veredicto se cachea (cada definición se lee una vez)",
  lecturas.join() === "sp_a,sp_b",
  lecturas.join(),
);
comprobar("guarda: sin definición legible, no se ejecuta", !(await guarda.revisar("sp_c")).ok);
let fueraDeLista = false;
try {
  validarValores("spu_Borrar" as never, {});
} catch {
  fueraDeLista = true;
}
comprobar("lista blanca: un SP fuera de ella no se ejecuta", fueraDeLista);
let largo = false;
try {
  validarValores("spu_ConsultaArticulo", { Articulo: "X".repeat(21), Sucursal: "NORTE" });
} catch {
  largo = true;
}
comprobar("parámetros: VarChar(20) con 21 se rechaza (no se trunca)", largo);
comprobar(
  "errores saneados: ni usuario ni IP",
  !/sa_prueba|172\.16/.test(
    sanearMensaje("Login failed for user 'sa_prueba' at 172.16.0.12", null),
  ),
);

/* ── Zod ───────────────────────────────────────────────────────────────────── */
const torcida = respuesta(z.array(ProductoDelErp)).safeParse({
  datos: [
    {
      ...adaptarProducto({
        SKUaux: "EJEMPLO000AZC",
        DescripcionAux: "X",
        Clasificacion: "PT_CAMISA",
      }),
      descontinuado: "no",
    },
  ],
  origen: "vivo",
  al: new Date().toISOString(),
});
const msg = torcida.success ? "" : explicarZod(torcida.error);
comprobar(
  "zod: una fila torcida falla con el campo exacto",
  !torcida.success && msg.includes("datos.0.descontinuado"),
  msg,
);
const servicioTorcido = crearServicio({
  ejecutor: new EjecutorSimulado(),
  simulado: true,
  dirSnapshot: mkdtempSync(join(tmpdir(), "bridge-")),
});
const t = await servicioTorcido.servir("torcida", 0, false, z.array(ProductoDelErp), async () => [
  { sku: 1234567890123, descripcion: "X" } as never,
]);
comprobar(
  "zod: el servicio no deja salir datos fuera de contrato (502)",
  t.status === 502,
  JSON.stringify(t.cuerpo).slice(0, 120),
);

/* ── Snapshot ──────────────────────────────────────────────────────────────── */
const dir = mkdtempSync(join(tmpdir(), "bridge-snap-"));
let caido = false;
const sim = new EjecutorSimulado();
const inestable: Ejecutor = {
  version: async () => {
    if (caido) throw new ErrorDeRed("socket");
    return "x";
  },
  ejecutar: async (sp, v) => {
    if (caido) throw new ErrorDeRed("socket");
    return sim.ejecutar(sp, v);
  },
};
const svc = crearServicio({ ejecutor: inestable, simulado: false, dirSnapshot: dir });
const vivo = await svc.sucursales();
comprobar(
  "snapshot: la respuesta buena sale como vivo",
  (vivo.cuerpo as { origen: string }).origen === "vivo",
);
comprobar("snapshot: se guarda en disco", readdirSync(dir).includes("sucursales.json"));
comprobar(
  "snapshot: PassOrig tampoco llega al disco",
  !readFileSync(join(dir, "sucursales.json"), "utf8").includes("PassOrig"),
);
caido = true;
svc.cache.clear();
const deSnap = await svc.sucursales();
comprobar(
  "snapshot: con el ERP caído sirve la copia con origen snapshot y aviso",
  deSnap.status === 200 &&
    (deSnap.cuerpo as { origen: string }).origen === "snapshot" &&
    !!deSnap.aviso,
  deSnap.aviso ?? "",
);
const sinSnap = await svc.productos();
comprobar(
  "snapshot: sin copia, 503 «ERP no disponible (¿VPN conectada?)»",
  sinSnap.status === 503 && JSON.stringify(sinSnap.cuerpo).includes("VPN"),
);
const cliCaido = await svc.clientes("PRUEBA");
comprobar(
  "snapshot: los clientes no se guardan (datos personales): 503",
  cliCaido.status === 503 && !readdirSync(dir).some((f) => f.startsWith("clientes")),
);
const salud = await svc.salud();
comprobar(
  "health: con el ERP caído, sql=false y aviso de VPN",
  (salud.cuerpo as { datos: { sql: boolean; aviso: string } }).datos.sql === false,
);

/* ── Los 6 endpoints por HTTP, en modo simulado ────────────────────────────── */
const servicio = crearServicio({
  ejecutor: new EjecutorSimulado(),
  simulado: true,
  dirSnapshot: mkdtempSync(join(tmpdir(), "bridge-")),
});
const servidor = crearServidor(servicio, { origenes: ["http://localhost:8080"], sql: null });
await new Promise<void>((r) => servidor.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
async function get(ruta: string) {
  const r = await fetch(base + ruta, { headers: { Origin: "http://localhost:8080" } });
  return {
    status: r.status,
    cors: r.headers.get("access-control-allow-origin"),
    json: (await r.json()) as { origen?: string; datos?: unknown },
  };
}
try {
  const h = await get("/erp/health");
  comprobar(
    "GET /erp/health 200 simulado, con CORS",
    h.status === 200 && h.json.origen === "simulado" && h.cors === "http://localhost:8080",
  );
  const c = await get("/erp/clientes?q=prueba%20uno");
  const cs = c.json.datos as { clave: string; listaPreferida: string }[];
  comprobar(
    "GET /erp/clientes?q= filtra y traduce la lista",
    c.status === 200 && cs.length === 1 && cs[0]?.listaPreferida === "DISTRIBUIDOR",
    JSON.stringify(cs),
  );
  const s = await get("/erp/sucursales");
  comprobar(
    "GET /erp/sucursales: NORTE y PRUEBAS, sin PassOrig",
    s.status === 200 &&
      (s.json.datos as unknown[]).length === 2 &&
      !JSON.stringify(s.json).includes("PassOrig"),
  );
  const p = await get("/erp/productos");
  const ps = p.json.datos as { descontinuado: boolean }[];
  comprobar(
    "GET /erp/productos: los descontinuados vienen marcados",
    p.status === 200 && ps.length === 3 && ps.filter((x) => x.descontinuado).length === 1,
  );
  const a = await get("/erp/articulo/EJEMPLO000AZC");
  const tallas = (
    a.json.datos as {
      tallas: {
        talla: string;
        tienda: number;
        precios: Record<string, number>;
        descontinuada: boolean;
      }[];
    }
  ).tallas;
  const ch = tallas.find((x) => x.talla === "CH");
  const xg = tallas.find((x) => x.talla === "XG");
  comprobar(
    "GET /erp/articulo/:sku: existencias y precio sin IVA por lista y talla",
    a.status === 200 &&
      ch?.tienda === 3 &&
      ch.precios["MEDIO MAYOREO"] === 90 &&
      ch.precios["DISTRIBUIDOR"] === 80,
    JSON.stringify(ch),
  );
  comprobar(
    "GET /erp/articulo/:sku: negativo acotado a 0 y talla descontinuada marcada",
    xg?.tienda === 0 && xg.descontinuada === true,
  );
  const m = await get("/erp/reglas/mangas?sku=EJEMPLO001BLD");
  comprobar(
    "GET /erp/reglas/mangas?sku=: PermiteMC del producto",
    m.status === 200 && (m.json.datos as { permiteMC: number }).permiteMC === 0,
  );
  const m2 = await get("/erp/reglas/mangas?sku=NOEXISTE00000");
  comprobar(
    "GET /erp/reglas/mangas: modelo sin regla → null",
    (m2.json.datos as { permiteMC: unknown }).permiteMC === null,
  );
  const post = await fetch(`${base}/erp/productos`, { method: "POST" });
  comprobar("POST se rechaza (405): el bridge no escribe", post.status === 405);
} finally {
  await new Promise((r) => servidor.close(r));
}

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nBridge del ERP (simulado): todas pasan.");
process.exit(fallas ? 1 : 0);
