/* Espejo del buzón del pedido al punto de venta (docs/erp/buzon-pedido-pv.md).
 * Lógica pura de `lib/erp/pedido-pv/buzon.ts` y un ciclo del sondeo del bridge
 * (`bridge/buzon.ts › procesarUno`) contra un Redis de mentira: sin red, sin ERP. */
import {
  debeProcesar,
  detallesEnClaro,
  ESPERA_TABLET_MS,
  MENSAJE_SIN_CONEXION,
  queHacerConElRechazo,
  seArreglaReintentando,
  idDeEnvioValido,
  leerRegistro,
  LLAVE_COLA,
  llaveDeEnvio,
  nuevoRegistro,
  puedeEncolar,
  resultadoDeSalida,
  resumirCuerpo,
  textoDelEstado,
  TOMADO_VENCE_MS,
} from "@/lib/erp/pedido-pv/buzon";
import {
  procesarUno,
  credencialesDelBuzon,
  esEnsayo,
  relevoPorLaPlataforma,
} from "../../bridge/buzon";
import { relevoDelBuzon } from "@/server/pedidos/relevo-buzon";

let fallas = 0;
const ok = (cond: unknown, que: string) => {
  if (!cond) {
    fallas++;
    console.error(`  ✗ ${que}`);
  } else console.log(`  ✓ ${que}`);
};

/* ── Llave, encolar y tomar ── */
ok(idDeEnvioValido("0b9a6c1e-6f1d-4a43-9b8e-5c1f0f7c2a11"), "un UUID es id válido");
ok(!idDeEnvioValido("corta"), "menos de 8 caracteres no");
ok(!idDeEnvioValido("a:b:c:d:e:f"), "dos puntos (rompen la llave de Redis) no");
ok(puedeEncolar(null), "nunca llegó → se encola");
ok(puedeEncolar({ estado: "error" }), "terminó en error → se puede reintentar");
ok(!puedeEncolar({ estado: "enviado" }), "enviado → no se vuelve a encolar");
ok(!puedeEncolar({ estado: "en-cola" }), "en cola → un reintento no duplica");
const ahora = Date.now();
ok(debeProcesar({ estado: "en-cola" }, ahora), "en cola → el bridge lo toma");
ok(
  !debeProcesar({ estado: "tomado", tomadoEn: new Date(ahora - 1000).toISOString() }, ahora),
  "tomado hace 1 s → no se toma otra vez",
);
ok(
  debeProcesar(
    { estado: "tomado", tomadoEn: new Date(ahora - TOMADO_VENCE_MS - 1).toISOString() },
    ahora,
  ),
  "tomado y colgado >10 min → se reintenta",
);
ok(!debeProcesar({ estado: "enviado" }, ahora), "enviado → nunca");

/* ── Resumen sin datos personales ── */
const cuerpo = {
  idempotencia: "llave-de-prueba-0001",
  json: {
    pedidoEnc: { sucursal: "PRUEBAS", total: 1160, nombre: "CLIENTE X", rfc: "XAXX010101000" },
    partidas: [{}, {}],
  },
  imagenes: [{ ref_logo: "L1", jpg: "…" }],
};
const res = resumirCuerpo(cuerpo);
ok(
  res.sucursal === "PRUEBAS" && res.partidas === 2 && res.total === 1160 && res.imagenes === 1,
  "el resumen cuenta sucursal, partidas, total e imágenes",
);
ok(!JSON.stringify(res).includes("XAXX"), "el resumen no lleva RFC ni nombre");

/* ── Respuesta del bridge → resultado ── */
const exito = resultadoDeSalida({
  status: 200,
  cuerpo: { ok: true, serie: "PB", folio: 10601, logos: [] },
});
ok(exito.ok && exito.folio === "10601", "200 ok → folio como texto");
const malo = resultadoDeSalida({
  status: 422,
  cuerpo: { ok: false, error: { tipo: "montos", mensaje: "no cuadran" } },
});
ok(!malo.ok && malo.tipo === "montos" && malo.mensaje === "no cuadran", "422 → causa real");
ok(!resultadoDeSalida({ status: 502, cuerpo: null }).ok, "sin cuerpo → error con HTTP");
const conDetalles = resultadoDeSalida({
  status: 422,
  cuerpo: {
    ok: false,
    error: {
      tipo: "montos",
      mensaje: "no cuadran",
      detalles: ["CAEJ… talla 44: 350 ≠ 380", 7, ""],
    },
  },
});
ok(
  !conDetalles.ok &&
    conDetalles.detalles?.length === 1 &&
    conDetalles.detalles[0]!.includes("CAEJ"),
  "422 con detalles → viajan al resultado (sólo textos)",
);
ok(!("detalles" in malo), "sin detalles → no inventa la lista");
ok(
  detallesEnClaro("x").length === 0 && detallesEnClaro(Array(20).fill("a")).length === 12,
  "detalles: lista sana, tope 12",
);
for (const t of ["montos", "posiciones", "cliente", "validacion", "sucursal"])
  ok(
    !seArreglaReintentando(t) && (queHacerConElRechazo(t) ?? "").includes("Sistemas"),
    `${t}: reintentar no lo arregla y dice a quién avisar`,
  );
for (const t of ["sql", "imagen", "http-502", null])
  ok(seArreglaReintentando(t) && queHacerConElRechazo(t) === null, `${t}: se puede reintentar`);
ok(
  !/fetch|failed|load/i.test(MENSAJE_SIN_CONEXION) && MENSAJE_SIN_CONEXION.includes("Reintentar"),
  "sin red: en español, dice que basta reintentar",
);

/* ── Lo que dice la pantalla ── */
ok(textoDelEstado(null, 0).includes("esperando folio"), "recién encolado: esperando folio");
ok(
  textoDelEstado({ estado: "en-cola" }, ESPERA_TABLET_MS).includes("quedó en cola"),
  "a los 60 s sin bridge: quedó en cola y se enviará",
);
ok(
  textoDelEstado({ estado: "enviado", resultado: exito }, 0).includes("PB 10601"),
  "enviado: el folio real PB",
);
ok(
  textoDelEstado({ estado: "ensayo", resultado: exito }, 0).includes("ENSAYO"),
  "ensayo: lo declara",
);
ok(
  textoDelEstado({ estado: "error", resultado: malo }, 0).includes("no cuadran"),
  "error: la causa real",
);
ok(leerRegistro("no es json") === null && leerRegistro(null) === null, "texto roto → null");

/* ── Entorno del bridge ── */
ok(credencialesDelBuzon({}) === null, "sin KV en el entorno → el sondeo se apaga");
ok(
  credencialesDelBuzon({ KV_REST_API_URL: "https://x", KV_REST_API_TOKEN: "t" }) !== null,
  "con KV → arranca",
);
ok(esEnsayo({ ERP_BUZON_ENSAYO: "1" }) && !esEnsayo({}), "ERP_BUZON_ENSAYO=1 activa el ensayo");

/* ── Un ciclo del sondeo contra un Redis de mentira ── */
class RedisFalso {
  datos = new Map<string, string>();
  listas = new Map<string, string[]>();
  async rpop<T>(k: string) {
    return ((this.listas.get(k) ?? []).pop() ?? null) as T | null;
  }
  async get<T>(k: string) {
    return (this.datos.get(k) ?? null) as T | null;
  }
  async set(k: string, v: string) {
    this.datos.set(k, v);
    return "OK";
  }
}

async function ciclo() {
  const r = new RedisFalso();
  const id = "llave-de-prueba-0001";
  r.datos.set(llaveDeEnvio(id), JSON.stringify(nuevoRegistro(id, cuerpo, new Date())));
  r.listas.set(LLAVE_COLA, [id]);
  const recibidos: unknown[] = [];
  const envio = {
    async manejar(c: unknown) {
      recibidos.push(c);
      return { status: 200, cuerpo: { ok: true as const, serie: "PB", folio: 10601, logos: [] } };
    },
  };
  const base = {
    redis: r as never,
    envio,
    accesoReal: null,
    ensayo: false,
    bridgeSimulado: false,
    log: () => {},
  };
  ok((await procesarUno(base)) === id, "el sondeo toma el envío de la cola");
  ok(
    (recibidos.length === 1 && recibidos[0] === cuerpo) ||
      JSON.stringify(recibidos[0]) === JSON.stringify(cuerpo),
    "el bridge recibe el MISMO cuerpo de POST /erp/pedido-pv",
  );
  const fin = leerRegistro(r.datos.get(llaveDeEnvio(id)));
  ok(fin?.estado === "enviado" && fin.resultado?.ok, "queda «enviado» con su folio");
  ok((await procesarUno(base)) === null, "cola vacía → no hace nada");

  /* Ensayo con un cuerpo que no pasa la forma: el MISMO validador lo rechaza
   * y el envío queda en error con la causa, sin EXEC. */
  const id2 = "llave-de-prueba-0002";
  r.datos.set(
    llaveDeEnvio(id2),
    JSON.stringify(nuevoRegistro(id2, { idempotencia: id2 }, new Date())),
  );
  r.listas.set(LLAVE_COLA, [id2]);
  await procesarUno({ ...base, envio: null, ensayo: true, bridgeSimulado: true });
  const fin2 = leerRegistro(r.datos.get(llaveDeEnvio(id2)));
  ok(
    fin2?.estado === "error" && fin2.resultado && !fin2.resultado.ok,
    "ensayo con forma mala → error con causa",
  );

  /* Sin SQL de escritura y sin ensayo: error que lo explica. */
  const id3 = "llave-de-prueba-0003";
  r.datos.set(llaveDeEnvio(id3), JSON.stringify(nuevoRegistro(id3, cuerpo, new Date())));
  r.listas.set(LLAVE_COLA, [id3]);
  await procesarUno({ ...base, envio: null });
  const fin3 = leerRegistro(r.datos.get(llaveDeEnvio(id3)));
  ok(fin3?.estado === "error", "bridge simulado sin ensayo → error declarado");
}

await ciclo();

/* ── El relevo por la plataforma (2026-10-25): el bridge sin credenciales de
 * Redis pasa por /api/buzon-pv con BUZON_PV_LLAVE. La puerta sólo abre con la
 * llave y sólo para las tres operaciones del sondeo. ── */
async function relevo() {
  process.env["BUZON_PV_LLAVE"] = "llave-de-prueba-del-relevo-1234567890";
  process.env["KV_REST_API_URL"] = "https://redis-de-mentira.example";
  process.env["KV_REST_API_TOKEN"] = "x";
  const pedir = (auth: string | null, cuerpo: unknown) =>
    relevoDelBuzon(
      new Request("https://x/api/buzon-pv", {
        method: "POST",
        headers: auth ? { authorization: auth } : {},
        body: JSON.stringify(cuerpo),
      }),
    );
  ok(
    (await pedir(null, { op: "rpop", llave: LLAVE_COLA })).status === 401,
    "relevo sin llave → 401",
  );
  ok(
    (await pedir("Bearer otra-llave-del-mismo-largo-xxxxxxxxx", { op: "rpop", llave: LLAVE_COLA }))
      .status === 401,
    "relevo con otra llave → 401",
  );
  const buena = "Bearer llave-de-prueba-del-relevo-1234567890";
  ok(
    (await pedir(buena, { op: "get", llave: "pvbuzon:recientes" })).status === 400,
    "relevo no lee claves fuera de pvbuzon:envio:<id>",
  );
  ok(
    (await pedir(buena, { op: "del", llave: LLAVE_COLA })).status === 400,
    "relevo sólo rpop/get/set",
  );
  delete process.env["KV_REST_API_URL"];
  delete process.env["KV_REST_API_TOKEN"];

  /* Un ciclo del sondeo completo a través del relevo, contra el Redis falso. */
  const r = new RedisFalso();
  const id = "llave-de-prueba-0004";
  r.datos.set(llaveDeEnvio(id), JSON.stringify(nuevoRegistro(id, cuerpo, new Date())));
  r.listas.set(LLAVE_COLA, [id]);
  const fetchFalso = (async (_u: unknown, init?: RequestInit) => {
    const b = JSON.parse(String(init?.body)) as { op: string; llave: string; valor?: string };
    const rr = r as unknown as {
      rpop(l: string): Promise<unknown>;
      get(l: string): Promise<unknown>;
      set(l: string, v: string, o: { ex: number }): Promise<unknown>;
    };
    const valor =
      b.op === "rpop" ? await rr.rpop(b.llave) : b.op === "get" ? await rr.get(b.llave) : null;
    if (b.op === "set") await rr.set(b.llave, b.valor!, { ex: 1 });
    return new Response(JSON.stringify({ ok: true, valor }));
  }) as typeof fetch;
  await procesarUno({
    redis: relevoPorLaPlataforma("https://x/api/buzon-pv", "k", fetchFalso),
    envio: {
      async manejar() {
        return { status: 200, cuerpo: { ok: true as const, serie: "PB", folio: 10602, logos: [] } };
      },
    } as never,
    accesoReal: null,
    ensayo: false,
    bridgeSimulado: false,
    log: () => {},
  });
  const fin = leerRegistro(r.datos.get(llaveDeEnvio(id)));
  ok(
    fin?.estado === "enviado" && fin.resultado?.ok,
    "por el relevo también queda «enviado» con folio",
  );
}
await relevo();
if (fallas) {
  console.error(`\n${fallas} falla(s) en el buzón del pedido al PV`);
  process.exit(1);
}
console.log("\nbuzón del pedido al PV: todo en orden");
