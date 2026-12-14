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
import {
  Circuito,
  FallosDeFlete,
  LimiteDePeticiones,
  Metricas,
  percentil,
} from "../../bridge/resiliencia";
import {
  configurarConsultorCatalogo,
  crearConsultorSimulado,
} from "../../bridge/consultar-catalogo";
import { TOPE_VENTAS_MS, unaALaVez } from "../../bridge/consultas-ventas";
import type { RegistroDeLlave, Scope } from "../../bridge/llaves";
import { rutaParaLog } from "../../bridge/servidor";
import { gunzipSync } from "node:zlib";
import { request as pedirHttp } from "node:http";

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
// PassOrig no es cadena de conexión (EditorPedido.cs:2558); aun así, una vez
// leída queda registrada y ningún error del bridge la puede citar.
comprobar(
  "sucursales: PassOrig leída se tacha de cualquier mensaje de error",
  !sanearMensaje("Fallo con secreto-de-prueba en la fila 3", null).includes("secreto-de-prueba"),
);
comprobar(
  "sucursales: el adaptador no expone servidor/instancia/base ni usuario",
  sucs.every((s) => Object.keys(s).sort().join() === "clave,nombre"),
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
/* Desde la API v1 los /erp/* exigen llave: una llave de prueba inyectada. */
const LLAVE_PRUEBA = "Bearer llave-de-prueba";
const servidor = crearServidor(
  servicio,
  { origenes: ["http://localhost:8080"], sql: null },
  undefined,
  {
    bitacora: null,
    verificar: (c) =>
      c === LLAVE_PRUEBA
        ? {
            id: "prueba",
            nombre: "prueba",
            scopes: ["salud:leer"],
            sucursales: [],
            creada: "2026-10-07T00:00:00Z",
            expira: "2099-01-01T00:00:00Z",
            revocada: false,
            rpm: 1000,
          }
        : null,
  },
);
await new Promise<void>((r) => servidor.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
async function get(ruta: string) {
  const r = await fetch(base + ruta, {
    headers: { Origin: "http://localhost:8080", Authorization: LLAVE_PRUEBA },
  });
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
  const f = await get("/erp/cliente/prueba0001");
  const fd = f.json.datos as {
    prioridad: number;
    listaPreferida: string;
    regimen: string;
    usoCfdi: string;
    distribuidorED: boolean;
    hold: boolean;
    direccion: { codigoPostal: string } | null;
  };
  comprobar(
    "GET /erp/cliente/:clave: _Sel (prioridad, fiscal) + fila del _Lkp (lista, dirección)",
    f.status === 200 &&
      fd.prioridad === 20 &&
      fd.listaPreferida === "DISTRIBUIDOR" &&
      fd.regimen === "601" &&
      fd.usoCfdi === "G03" &&
      fd.distribuidorED === true &&
      fd.hold === false &&
      fd.direccion?.codigoPostal === "89000",
    JSON.stringify(fd),
  );
  comprobar(
    "GET /erp/cliente/:clave inexistente → 404",
    (await get("/erp/cliente/NOEXISTE")).status === 404,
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
  const pn = p.json.datos as { clase: string; nombreClase: string | null; tipo: number | null }[];
  comprobar(
    "GET /erp/productos: Modulo=0 trae la clasificación con su nombre oficial y el tipo",
    pn.some((x) => x.clase === "PT_CAMISA" && x.nombreClase === "CAMISAS" && x.tipo === 1),
  );
  const fa = await get("/erp/familias");
  comprobar(
    "GET /erp/familias: 13 clases PT_* con nombre (sin relleno CHAR)",
    fa.status === 200 &&
      (fa.json.datos as { clase: string; nombre: string }[]).length === 13 &&
      (fa.json.datos as { clase: string; nombre: string }[]).every(
        (x) => x.clase === x.clase.trim() && x.nombre === x.nombre.trim(),
      ),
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
  /* v42 · tipos de prenda, vistas y posiciones (fixtures recortados del ERP real). */
  const tp = await get("/erp/tipos-prenda");
  const tps = tp.json.datos as { skuPadre: string; idTipoPrenda: number; clase: string }[];
  comprobar(
    "GET /erp/tipos-prenda: catálogo completo, SKU padre de 10",
    tp.status === 200 && tps.length === 5 && tps.every((x) => x.skuPadre.length === 10),
    String(tps?.length),
  );
  for (const sku of ["CACSMC0A22", "CACSMC0A2203C", "CACSMC0A2203CCH"]) {
    const r = await get(`/erp/tipo-prenda/${sku}`);
    const d = r.json.datos as { idTipoPrenda: number; descripcion: string; clase: string } | null;
    comprobar(
      `GET /erp/tipo-prenda/${sku} → 13 «Casual» PT_CAMISA`,
      r.status === 200 &&
        d?.idTipoPrenda === 13 &&
        d.descripcion === "Casual" &&
        d.clase === "PT_CAMISA",
      JSON.stringify(d),
    );
  }
  const dup = await get("/erp/tipo-prenda/PLCGTPMA44");
  comprobar(
    "GET /erp/tipo-prenda: SKU padre repetido en el ERP declara las otras coincidencias",
    (dup.json.datos as { otrasCoincidencias: unknown[] } | null)?.otrasCoincidencias.length === 1,
  );
  const nada = await get("/erp/tipo-prenda/NOEXISTE00");
  comprobar("GET /erp/tipo-prenda: SKU padre ausente → datos null", nada.json.datos === null);
  comprobar(
    "GET /erp/tipo-prenda: SKU de 9 → 400",
    (await get("/erp/tipo-prenda/CACSMC0A2")).status === 400,
  );
  const vs = await get("/erp/vistas?clase=PT_CAMISA&idTipoPrenda=13");
  const vl = vs.json.datos as { descripcion: string; archivo: string }[];
  comprobar(
    "GET /erp/vistas (girado/bordado3d por omisión): Vista Frente → vista_frente_camisa",
    vs.status === 200 &&
      vl.some((x) => x.descripcion === "Vista Frente" && x.archivo === "vista_frente_camisa"),
    JSON.stringify(vl),
  );
  comprobar(
    "GET /erp/vistas: entero inválido → 400 (no se convierte)",
    (await get("/erp/vistas?clase=PT_CAMISA&idTipoPrenda=13x")).status === 400,
  );
  comprobar(
    "GET /erp/vistas: sin idTipoPrenda → 400",
    (await get("/erp/vistas?clase=PT_CAMISA")).status === 400,
  );
  const ps2 = await get(
    "/erp/posiciones?vista=vista_frente_camisa&clase=PT_CAMISA&idTipoPrenda=13",
  );
  const pd = ps2.json.datos as {
    regiones: { nombre: string; top: number }[];
    posiciones: { clave: string; descripcion: string; enListado: number | null; girado: unknown }[];
    medidas: { talla: string; ancho: number | null; diametro: number | null }[];
  };
  comprobar(
    "GET /erp/posiciones: los 3 result sets (regiones, posiciones, medidas)",
    ps2.status === 200 &&
      pd.regiones.length === 2 &&
      pd.posiciones.length === 3 &&
      pd.medidas.length === 5,
    JSON.stringify([pd?.regiones.length, pd?.posiciones.length, pd?.medidas.length]),
  );
  comprobar(
    "GET /erp/posiciones: strings con trim, nulls y booleanos tal cual",
    pd.posiciones.every((p) => p.descripcion === p.descripcion.trim()) &&
      pd.posiciones.some((p) => p.enListado === null && p.girado === null) &&
      pd.posiciones.some((p) => p.girado === false) &&
      pd.medidas.some((m) => m.ancho === null && m.diametro !== null) &&
      pd.medidas.some((m) => m.ancho !== null && m.diametro === null),
  );
  comprobar(
    "GET /erp/posiciones: girado es VARCHAR(1); «22» → 400",
    (
      await get(
        "/erp/posiciones?vista=vista_frente_camisa&clase=PT_CAMISA&idTipoPrenda=13&girado=22",
      )
    ).status === 400,
  );
  comprobar(
    "GET /erp/posiciones: sin vista → 400",
    (await get("/erp/posiciones?clase=PT_CAMISA&idTipoPrenda=13")).status === 400,
  );

  /* «Agregar posiciones» · spu_Posiciones_Grd (fixture: recorte real PT_CAMISA). */
  const pa = await get("/erp/posiciones-agregadas?clase=pt_camisa");
  const pal = pa.json.datos as { lin: string; subLin: string; clave: string; agregado: number }[];
  comprobar(
    "GET /erp/posiciones-agregadas: P5 con Agregado 17",
    pa.status === 200 && pal.some((f) => f.clave === "P5" && f.agregado === 17),
    JSON.stringify(pal),
  );
  comprobar(
    "GET /erp/posiciones-agregadas: clase fuera de PT_* → 400 (no entra al XML)",
    (await get("/erp/posiciones-agregadas?clase=%22%2F%3E%3Cx")).status === 400,
  );

  /* v43 · Spu_SolLogObtieneTamanoLogo (fixture: respuesta real, Bordado chico). */
  const tl = await get("/erp/tamano-logo?tamano=4&bordado=b");
  const tll = tl.json.datos as { clave: string; descripcion: string }[];
  comprobar(
    "GET /erp/tamano-logo: Bordado chico → LG001A (y servilleta/cubrebocas aparte)",
    tl.status === 200 && tll[0]?.clave === "LG001A" && tll.length === 3,
    JSON.stringify(tll),
  );
  comprobar(
    "GET /erp/tamano-logo: sin tamano → 400",
    (await get("/erp/tamano-logo?bordado=B")).status === 400,
  );
  comprobar(
    "GET /erp/tamano-logo: bordado de más de una letra → 400",
    (await get("/erp/tamano-logo?tamano=4&bordado=BO")).status === 400,
  );
  let firmaOk = true;
  try {
    validarValores("Spu_SolLogObtieneTamanoLogo", { tamano: 4, bordado: "BO", bordado3D: 3 });
    firmaOk = false;
  } catch {
    /* @bordado es varchar(1): se rechaza, no se trunca */
  }
  comprobar("Spu_SolLogObtieneTamanoLogo: @bordado varchar(1) rechaza 2 letras", firmaOk);

  /* ── v44 · gzip, talla, health por SP, CORS, logs ── */
  const crudo = await new Promise<{ enc: string | undefined; cuerpo: Buffer }>((ok, mal) => {
    const rq = pedirHttp(
      `${base}/erp/posiciones?vista=vista_frente_camisa&clase=PT_CAMISA&idTipoPrenda=13`,
      {
        headers: {
          "accept-encoding": "gzip",
          origin: "http://localhost:8080",
          authorization: LLAVE_PRUEBA,
        },
      },
      (rs) => {
        const partes: Buffer[] = [];
        rs.on("data", (d: Buffer) => partes.push(d)).on("end", () =>
          ok({ enc: rs.headers["content-encoding"], cuerpo: Buffer.concat(partes) }),
        );
      },
    );
    rq.on("error", mal).end();
  });
  let gzOk = false;
  try {
    gzOk =
      crudo.enc === "gzip" &&
      Array.isArray(JSON.parse(gunzipSync(crudo.cuerpo).toString()).datos.medidas);
  } catch {
    gzOk = false;
  }
  comprobar(
    "gzip: /erp/posiciones sale comprimida si el cliente la acepta",
    gzOk,
    String(crudo.enc),
  );
  const todas = await get(
    "/erp/posiciones?vista=vista_frente_camisa&clase=PT_CAMISA&idTipoPrenda=13",
  );
  const unaTalla = await get(
    "/erp/posiciones?vista=vista_frente_camisa&clase=PT_CAMISA&idTipoPrenda=13&talla=ch,xl",
  );
  const medT = (todas.json.datos as { medidas: { talla: string }[] }).medidas;
  const medU = (unaTalla.json.datos as { medidas: { talla: string }[] }).medidas;
  comprobar(
    "posiciones ?talla=CH,XL: solo esas tallas, y las mismas regiones",
    unaTalla.status === 200 &&
      medU.every((m) => ["CH", "XL"].includes(m.talla.trim().toUpperCase())) &&
      medU.length <= medT.length,
    `${medU.length}/${medT.length}`,
  );
  const hs = await get("/erp/health");
  const hd = hs.json.datos as { circuito?: string; porSp?: { sp: string; p95Ms: number | null }[] };
  comprobar(
    "health: circuito y métricas por SP (sin parámetros ni datos)",
    hd.circuito === "cerrado" &&
      !!hd.porSp?.some((m) => m.sp === "Spu_RegionesPrendaPosic_Sel" && m.p95Ms !== null) &&
      !JSON.stringify(hd.porSp).includes("PRUEBA0001"),
  );
  const pre = await fetch(`${base}/erp/productos`, {
    method: "OPTIONS",
    headers: { Origin: "https://ajeno.example" },
  });
  comprobar("CORS: preflight de un origen fuera de la lista → 403", pre.status === 403);
  comprobar(
    "log: la clave de cliente y el SKU no salen en la ruta registrada",
    rutaParaLog("/erp/cliente/PRUEBA0001") === "/erp/cliente/:clave" &&
      rutaParaLog("/erp/articulo/ABC1234567890") === "/erp/articulo/:sku",
  );
  const nf = await get("/erp/nada-<script>");
  comprobar(
    "404 no repite la ruta pedida",
    nf.status === 404 && !JSON.stringify(nf.json).includes("script"),
  );

  const sinLlave = await fetch(`${base}/erp/sucursales`);
  comprobar("/erp/* sin llave → 401 (API v1)", sinLlave.status === 401);
  const post = await fetch(`${base}/erp/productos`, {
    method: "POST",
    headers: { Authorization: LLAVE_PRUEBA },
  });
  comprobar("POST se rechaza (405): el bridge no escribe", post.status === 405);
} finally {
  await new Promise((r) => servidor.close(r));
}

/* ── v44 · resiliencia sin red ── */
{
  let t = 0;
  const c = new Circuito(3, 30_000, () => t);
  c.falloDeRed();
  c.falloDeRed();
  comprobar("circuito: 2 fallos de red aún cerrado", c.estado() === "cerrado");
  c.falloDeRed();
  comprobar("circuito: 3 fallos seguidos lo abren", c.estado() === "abierto" && !c.permitir());
  t = 30_001;
  comprobar("circuito: tras el enfriamiento deja pasar UNA prueba", c.permitir() && !c.permitir());
  c.exito();
  comprobar("circuito: la prueba buena lo cierra", c.estado() === "cerrado");

  let n = 0;
  const caido: Ejecutor = {
    version: () => Promise.reject(new ErrorDeRed("ESOCKET")),
    ejecutar: () => {
      n += 1;
      return Promise.reject(new ErrorDeRed("ESOCKET"));
    },
  };
  const svcC = crearServicio({
    ejecutor: caido,
    simulado: false,
    dirSnapshot: mkdtempSync(join(tmpdir(), "bridge-c-")),
    circuito: new Circuito(2, 60_000),
  });
  await svcC.familias();
  await svcC.sucursales();
  const antes = n;
  const r3 = await svcC.familias();
  comprobar(
    "circuito abierto: no se le pega al SQL y se contesta 503 al instante",
    n === antes && r3.status === 503 && svcC.circuito.estado() === "abierto",
    `llamadas ${n}`,
  );
  const m = svcC.metricas.resumen().find((x) => x.sp === "spu_FamiliasDisponibles_Grd");
  comprobar(
    "métricas: errores contados con su clase, sin mensaje",
    m?.errores === 2 && m.ultimaClaseDeError === "red",
    JSON.stringify(m),
  );
  const cien = [...Array(100).keys()].map((i) => i + 1);
  comprobar("percentil p95 de 1..100 = 95", percentil(cien, 95) === 95);
  const met = new Metricas();
  met.exito("x", 10);
  comprobar("métricas: p50 de una muestra", met.resumen()[0]?.p50Ms === 10);

  let reloj = 0;
  const lim = new LimiteDePeticiones(3, 1000, () => reloj);
  const pasan = [1, 2, 3, 4].map(() => lim.permitir("1.2.3.4"));
  comprobar("rate limit: la 4.ª en la ventana se frena", pasan.join() === "true,true,true,false");
  comprobar("rate limit: otra IP no se ve afectada", lim.permitir("5.6.7.8"));
  reloj = 1000;
  comprobar("rate limit: la ventana se reinicia", lim.permitir("1.2.3.4"));
}

/* ── Ventas y flete con /erp/* sin llave (auditoría 2026-11-12) ─────────────── */
{
  configurarConsultorCatalogo(crearConsultorSimulado({}));
  const llaveCon = (scopes: Scope[]): RegistroDeLlave => ({
    id: "p",
    nombre: "p",
    scopes,
    sucursales: [],
    creada: "2026-11-12T00:00:00Z",
    expira: "2099-01-01T00:00:00Z",
    revocada: false,
    rpm: 1000,
  });
  const verificarV = (c: string | undefined) =>
    c === "Bearer ventas"
      ? llaveCon(["ventas:leer"])
      : c === "Bearer otra"
        ? llaveCon(["salud:leer"])
        : null;
  let rel = 0;
  const fallos = new FallosDeFlete(3, 100, 1000, () => rel);
  const svcV = crearServicio({
    ejecutor: new EjecutorSimulado(),
    simulado: true,
    dirSnapshot: mkdtempSync(join(tmpdir(), "bridge-v-")),
  });
  const abrir = async (op: Parameters<typeof crearServidor>[3]) => {
    const s = crearServidor(svcV, { origenes: [], sql: null }, undefined, {
      bitacora: null,
      verificar: verificarV,
      fallosDeFlete: fallos,
      ...op,
    });
    await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
    return { s, url: `http://127.0.0.1:${(s.address() as AddressInfo).port}` };
  };
  const local = await abrir({ legadoSinLlave: true });
  /* Por el puente el flete pide sesión firmada (auditoría 2026-12-14). */
  const SECRETO_V = "secreto-de-sesiones-de-prueba-0123456789";
  const { firmarSesion: firmarV } = await import("../../bridge/sesion");
  const sesionV = firmarV("ANA", SECRETO_V);
  const remoto = await abrir({
    legadoSinLlave: true,
    llaveDelPuente: "secreto-del-puente",
    secretoDeSesion: SECRETO_V,
  });
  try {
    const st = async (u: string, h: Record<string, string> = {}) =>
      (await fetch(u, { headers: h })).status;
    comprobar(
      "ventas sin llave (aunque /erp/* vaya sin llave): 401",
      (await st(`${local.url}/erp/ventas-resumen?seccion=mensual`)) === 401,
    );
    comprobar(
      "ventas con llave sin ventas:leer: 401",
      (await st(`${local.url}/erp/ventas-por-modelo`, { Authorization: "Bearer otra" })) === 401,
    );
    comprobar(
      "ventas con llave ventas:leer en la PC del ERP: 200",
      (await st(`${local.url}/erp/ventas-resumen?seccion=mensual`, {
        Authorization: "Bearer ventas",
      })) === 200,
    );
    comprobar(
      "ventas por el puerto del puente: 401 aun con llave ventas:leer",
      (await st(`${remoto.url}/erp/ventas-resumen?seccion=mensual`, {
        "x-puente-llave": "secreto-del-puente",
        Authorization: "Bearer ventas",
      })) === 401,
    );
    comprobar(
      "/erp/* de siempre sigue sin llave en modo legado",
      (await st(`${local.url}/erp/health`)) === 200,
    );
    const flete = async (ip: string) =>
      (
        await fetch(`${remoto.url}/erp/autorizar-flete`, {
          method: "POST",
          headers: {
            "x-puente-llave": "secreto-del-puente",
            "x-puente-cliente": ip,
            "x-unitam-sesion": sesionV,
            "content-type": "application/json",
          },
          body: JSON.stringify({ sucursal: "PRUEBAS", contrasena: "mala" }),
        })
      ).status;
    const intentos = [];
    for (let i = 0; i < 4; i++) intentos.push(await flete("9.9.9.9"));
    comprobar(
      "flete: tras 3 fallos de la misma IP, 429 sin preguntar al ERP",
      intentos.join() === "200,200,200,429",
      intentos.join(),
    );
    comprobar("flete: otra IP sigue pudiendo", (await flete("8.8.8.8")) === 200);
    rel = 1000;
    comprobar("flete: vencida la ventana, se vuelve a poder", (await flete("9.9.9.9")) === 200);
  } finally {
    local.s.close();
    remoto.s.close();
  }
  const porSuc = new FallosDeFlete(100, 2, 1000, () => 0);
  porSuc.anotar("a", "pruebas", false);
  porSuc.anotar("b", "PRUEBAS", false);
  comprobar("flete: el tope por sucursal junta a todas las IP", !porSuc.permitir("c", "Pruebas"));
  const acierto = new FallosDeFlete(2, 100, 1000, () => 0);
  acierto.anotar("a", "X", false);
  acierto.anotar("a", "X", true);
  acierto.anotar("a", "X", false);
  comprobar("flete: un acierto limpia la cuenta de esa IP", acierto.permitir("a", "X"));

  let soltar: () => void = () => {};
  const primera = unaALaVez(() => new Promise<string>((r) => (soltar = () => r("hecho"))));
  const segunda = await unaALaVez(async () => "no debió correr");
  soltar();
  comprobar(
    "ventas: una sola consulta a la vez (la segunda, 429)",
    typeof segunda === "object" && segunda.status === 429 && (await primera) === "hecho",
  );
  comprobar("ventas: el tope de tiempo es el del pool (60 s)", TOPE_VENTAS_MS === 60_000);
  configurarConsultorCatalogo(null);
}

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nBridge del ERP (simulado): todas pasan.");
process.exit(fallas ? 1 : 0);
