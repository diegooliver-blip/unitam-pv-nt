import { readFileSync } from "node:fs";
/* Espejo del buzón del pedido al punto de venta (docs/erp/buzon-pedido-pv.md).
 * Lógica pura de `lib/erp/pedido-pv/buzon.ts` y un ciclo del sondeo del bridge
 * (`bridge/buzon.ts › procesarUno`) contra un Redis de mentira: sin red, sin ERP. */
import {
  debeProcesar,
  destinoDelRescate,
  detallesEnClaro,
  ESPERA_TABLET_MS,
  MENSAJE_SIN_CONEXION,
  queHacerConElRechazo,
  seArreglaReintentando,
  avisoDeImagenesSinSubir,
  avisoDeResueltoPorLectura,
  logotiposSinImagenSubida,
  idDeEnvioValido,
  leerRegistro,
  LLAVE_COLA,
  LLAVE_PROCESO,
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
  rescatar,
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
const hace = (ms: number) => new Date(ahora - ms).toISOString();
ok(
  !puedeEncolar({ estado: "en-cola", creadoEn: hace(1000) }, ahora),
  "en cola hace 1 s → el reintento no lo vuelve a meter",
);
ok(
  puedeEncolar({ estado: "en-cola", creadoEn: hace(TOMADO_VENCE_MS + 1) }, ahora),
  "en cola >10 min (pudo perderse) → el reintento lo vuelve a meter",
);
ok(
  puedeEncolar({ estado: "tomado", creadoEn: hace(0), tomadoEn: hace(TOMADO_VENCE_MS + 1) }, ahora),
  "tomado y colgado >10 min → el reintento lo vuelve a meter",
);
ok(
  !puedeEncolar({ estado: "enviado", creadoEn: hace(TOMADO_VENCE_MS * 9) }, ahora),
  "enviado viejo → nunca se vuelve a encolar",
);
ok(destinoDelRescate(null, ahora) === "quitar", "rescate: sin registro → se quita");
ok(destinoDelRescate({ estado: "en-cola" }, ahora) === "reencolar", "rescate: en cola → vuelve");
ok(
  destinoDelRescate({ estado: "tomado", tomadoEn: hace(1000) }, ahora) === "esperar",
  "rescate: tomado reciente → se espera",
);
ok(
  destinoDelRescate({ estado: "tomado", tomadoEn: hace(TOMADO_VENCE_MS + 1) }, ahora) ===
    "reencolar",
  "rescate: tomado >10 min → vuelve a la cola (TOMADO_VENCE_MS ya no es código muerto)",
);
ok(destinoDelRescate({ estado: "enviado" }, ahora) === "quitar", "rescate: enviado → se quita");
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
  /* Las llaves REALES del JSON (`JsonPedidoPvZ`): `general.cve_sucursal` y
   * `PedidoPartidas` (2026-12-09; antes la regla usaba llaves que no existen). */
  json: {
    general: { cve_sucursal: "REYNOSA", nombre: "CLIENTE X", rfc: "XAXX010101000" },
    pedidoEnc: { total: 1160 },
    PedidoPartidas: [{}, {}],
  },
  imagenes: [{ ref_logo: "L1", jpg: "…" }],
};
const res = resumirCuerpo(cuerpo);
ok(
  res.sucursal === "REYNOSA" && res.partidas === 2 && res.total === 1160 && res.imagenes === 1,
  "el resumen cuenta sucursal, partidas, total e imágenes (llaves reales del JSON)",
);
{
  const viejo = resumirCuerpo({ json: { pedidoEnc: { sucursal: "X" }, partidas: [{}] } });
  ok(viejo.sucursal === "?" && viejo.partidas === 0, "sin las llaves reales no inventa nada");
}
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
/* «dudoso» (2026-12-09): el bridge contesta 409 siempre; no se ofrece Reintentar. */
ok(
  !seArreglaReintentando("dudoso") &&
    /NT/.test(queHacerConElRechazo("dudoso") ?? "") &&
    /volver a capturarlo/.test(queHacerConElRechazo("dudoso") ?? ""),
  "dudoso: no se reintenta; dice revisar en el NT antes de volver a capturarlo",
);
/* La imagen de un logotipo que no subió se dice (2026-12-09). */
ok(
  avisoDeImagenesSinSubir([
    { cve_logo: "PB408", imagen: "subida" },
    { cve_logo: "PB409", imagen: "sin-imagen" },
  ]) === null,
  "imágenes subidas o logotipo sin imagen: la caja sigue en silencio",
);
{
  const aviso = avisoDeImagenesSinSubir([
    { cve_logo: "PB408", imagen: "subida" },
    { cve_logo: "PB410", imagen: "error" },
    { cve_logo: "PB411", imagen: "simulada" },
  ]);
  ok(
    !!aviso && aviso.includes("PB410") && aviso.includes("PB411") && !aviso.includes("PB408"),
    "imagen en error o simulada: dice qué logotipos y que el pedido sí quedó",
  );
  ok(
    !!aviso && /quedó/.test(aviso) && /no se levanta otro pedido/.test(aviso),
    "el aviso ofrece reintentar sin duplicar el pedido",
  );
  ok(
    logotiposSinImagenSubida([{ imagen: "error" }, { imagen: "subida" }]).length === 1,
    "cuenta sólo las que no subieron",
  );
  /* La forma real del armado: el resumen la lee del JSON que arma `armar.ts`. */
  ok(
    readFileSync("src/lib/erp/pedido-pv/tipos.ts", "utf8").includes("cve_sucursal: texto") &&
      /PedidoPartidas: z\.array/.test(readFileSync("src/lib/erp/pedido-pv/tipos.ts", "utf8")),
    "las llaves que lee el resumen existen en JsonPedidoPvZ",
  );
}
{
  const caja = readFileSync("src/components/flujo/cierre/EnvioAlPuntoDeVenta.tsx", "utf8");
  ok(
    caja.includes("avisoDeImagenesSinSubir") && caja.includes("envio-pv-imagen-sin-subir"),
    "la caja del envío usa el aviso y lo enseña",
  );
  ok(
    /enSilencio =[\s\S]{0,200}!avisoDeImagen/.test(caja),
    "con una imagen sin subir la caja NO va en silencio",
  );
}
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
  /** Falla a propósito la siguiente operación con ese nombre. */
  romper = new Set<string>();
  private lista(k: string) {
    if (!this.listas.has(k)) this.listas.set(k, []);
    return this.listas.get(k)!;
  }
  private quizaRomper(op: string) {
    if (this.romper.delete(op)) throw new Error(`${op}: Redis no contestó (prueba)`);
  }
  async rpop<T>(k: string) {
    return ((this.listas.get(k) ?? []).pop() ?? null) as T | null;
  }
  async lmove<T>(o: string, d: string) {
    this.quizaRomper("lmove");
    const v = this.lista(o).pop();
    if (v === undefined) return null;
    this.lista(d).unshift(v);
    return v as T;
  }
  async lrange<T>(k: string) {
    return [...this.lista(k)] as T[];
  }
  async lrem(k: string, _n: number, v: string) {
    this.quizaRomper("lrem");
    this.listas.set(
      k,
      this.lista(k).filter((x) => x !== v),
    );
    return 1;
  }
  async rpush(k: string, v: string) {
    this.lista(k).push(v);
    return 1;
  }
  async get<T>(k: string) {
    this.quizaRomper("get");
    return (this.datos.get(k) ?? null) as T | null;
  }
  async set(k: string, v: string) {
    this.quizaRomper("set");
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
  ok((r.listas.get(LLAVE_PROCESO) ?? []).length === 0, "lo terminado sale de «procesando»");

  /* Redis falla justo después de sacar el id: NO se pierde (hallazgo del RPOP). */
  const id5 = "llave-de-prueba-0005";
  r.datos.set(llaveDeEnvio(id5), JSON.stringify(nuevoRegistro(id5, cuerpo, new Date())));
  r.listas.set(LLAVE_COLA, [id5]);
  r.romper.add("set");
  let lanzo = false;
  try {
    await procesarUno(base);
  } catch {
    lanzo = true;
  }
  ok(
    lanzo && (r.listas.get(LLAVE_PROCESO) ?? []).includes(id5),
    "falla tras sacarlo → sigue en «procesando»",
  );
  ok(
    (await rescatar(base)) === 1 && r.listas.get(LLAVE_COLA)?.[0] === id5,
    "el rescate lo devuelve a la cola",
  );
  ok((r.listas.get(LLAVE_PROCESO) ?? []).length === 0, "y lo quita de «procesando»");
  recibidos.length = 0;
  await procesarUno(base);
  ok(
    recibidos.length === 1 && leerRegistro(r.datos.get(llaveDeEnvio(id5)))?.estado === "enviado",
    "al siguiente sondeo llega al ERP",
  );

  /* El bridge se cae con el pedido «tomado»: a los 10 min el rescate lo reintenta. */
  const id6 = "llave-de-prueba-0006";
  const tomado6 = { ...nuevoRegistro(id6, cuerpo, new Date()), estado: "tomado" as const };
  r.datos.set(
    llaveDeEnvio(id6),
    JSON.stringify({ ...tomado6, tomadoEn: new Date().toISOString() }),
  );
  r.listas.set(LLAVE_PROCESO, [id6]);
  ok(
    (await rescatar(base)) === 0 && r.listas.get(LLAVE_PROCESO)?.[0] === id6,
    "tomado reciente: se espera",
  );
  ok(
    (await rescatar(base, Date.now() + TOMADO_VENCE_MS + 1)) === 1 &&
      r.listas.get(LLAVE_COLA)?.[0] === id6,
    "tomado >10 min: vuelve a la cola",
  );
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
    "relevo sólo las operaciones del sondeo",
  );
  ok(
    (await pedir(buena, { op: "lmove", llave: "pvbuzon:recientes" })).status === 400,
    "relevo: lmove sólo desde la cola",
  );
  ok(
    (await pedir(buena, { op: "lrem", llave: LLAVE_PROCESO, valor: "a:b" })).status === 400,
    "relevo: lrem sólo con un id válido",
  );
  ok(
    (await pedir(buena, { op: "rpush", llave: "pvbuzon:otra", valor: "llave-de-prueba-0009" }))
      .status === 400,
    "relevo: rpush sólo a la cola",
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
    const valor =
      b.op === "lmove"
        ? await r.lmove(b.llave, LLAVE_PROCESO)
        : b.op === "lrange"
          ? await r.lrange(b.llave)
          : b.op === "get"
            ? await r.get(b.llave)
            : null;
    if (b.op === "set") await r.set(b.llave, b.valor!);
    if (b.op === "lrem") await r.lrem(b.llave, 0, b.valor!);
    if (b.op === "rpush") await r.rpush(b.llave, b.valor!);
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
  ok(
    (r.listas.get(LLAVE_PROCESO) ?? []).length === 0,
    "por el relevo también sale de «procesando»",
  );
}
await relevo();

/* ── Rechazos nuevos del bridge y pedido cerrado por lectura (2026-12-09) ── */
{
  const bridge = readFileSync("bridge/pedido-pv.ts", "utf8");
  for (const tipo of ["logotipo", "existencia"]) {
    ok(bridge.includes(`| "${tipo}"`), `el bridge declara el rechazo «${tipo}»`);
    ok(!seArreglaReintentando(tipo), `«${tipo}» no se arregla reintentando`);
    ok(
      (queHacerConElRechazo(tipo) ?? "").includes("Regresa al pedido"),
      `«${tipo}» dice qué hacer en el pedido`,
    );
  }
  const leido = resultadoDeSalida({
    status: 200,
    cuerpo: {
      ok: true,
      repetido: false,
      serie: "RY",
      folio: 5012,
      logos: [],
      resueltoPorLectura: true,
    },
  });
  ok(
    leido.ok && leido.resueltoPorLectura === true && leido.logos.length === 0,
    "resueltoPorLectura sobrevive al paso por el buzón",
  );
  const normal = resultadoDeSalida({
    status: 200,
    cuerpo: { ok: true, serie: "RY", folio: 1, logos: [] },
  });
  ok(normal.ok && !("resueltoPorLectura" in normal), "un envío normal no lo trae");
  const aviso = leido.ok ? avisoDeResueltoPorLectura(leido, 2) : null;
  ok(
    !!aviso &&
      aviso.includes("SÍ quedó") &&
      aviso.includes("RY 5012") &&
      aviso.includes("Sistemas"),
    "la caja dice que el pedido SÍ quedó con ese folio y que las imágenes van con Sistemas",
  );
  const sinLogos = leido.ok ? avisoDeResueltoPorLectura(leido, 0) : null;
  ok(
    !!sinLogos && sinLogos.includes("RY 5012") && !sinLogos.includes("imágenes"),
    "sin logotipos nuevos no habla de imágenes",
  );
  ok(normal.ok && avisoDeResueltoPorLectura(normal, 3) === null, "un envío normal no avisa nada");
  const caja = readFileSync("src/components/flujo/cierre/EnvioAlPuntoDeVenta.tsx", "utf8");
  ok(
    caja.includes("resueltoPorLectura: z.literal(true).optional()") &&
      caja.includes('data-testid="envio-pv-resuelto-por-lectura"') &&
      caja.includes("...(res.resueltoPorLectura ? { resueltoPorLectura: true as const } : {})"),
    "la caja de envío acepta el campo (directo y por el buzón) y enseña el aviso",
  );
}
if (fallas) {
  console.error(`\n${fallas} falla(s) en el buzón del pedido al PV`);
  process.exit(1);
}
console.log("\nbuzón del pedido al PV: todo en orden");
