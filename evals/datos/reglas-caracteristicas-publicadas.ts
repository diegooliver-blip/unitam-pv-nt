/* CARACTERÍSTICAS PUBLICADAS (v44 P7 · panel interno).
 *
 * 1. Validación: catálogo cerrado, polígono 0–1, REAL sólo con quién y fuente.
 * 2. Versionado: versión global creciente, quién y cuándo, historial de sólo
 *    agregar, retirar es otra versión.
 * 3. Combinación semilla + publicado: por id gana lo publicado y, entre
 *    publicaciones, la versión más alta; la retirada esconde a la semilla.
 * 4. El almacén en disco (el que usan IIS y `npm run dev`) de punta a punta.
 * 5. `caracteristicasVigentes(sku)` con fetch simulado: caché de 5 min, una
 *    sola petición para peticiones simultáneas, semilla si el servidor falla.
 * 6. Lo publicado llega al motor: un doblez REAL publicado produce el aviso
 *    de Roberto.
 *
 *   npm run datos:probar:caracteristicas-publicadas */
import { mkdtempSync, rmSync } from "node:fs";
import {
  _olvidarCacheRemota,
  CABECERA_RELEVO,
  conRespaldoRemoto,
} from "@/server/caracteristicas/remoto";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  aplicarPublicacion,
  combinarCaracteristicas,
  estadoVacio,
  leerArchivoDeCaracteristicas,
  validarCaracteristica,
  type CaracteristicaPublicada,
} from "@/lib/avisos-prenda/publicadas";
import {
  avisosDeLaPrenda,
  CARACTERISTICAS_REGISTRADAS,
  PLANTILLA_CANONICA_ROBERTO,
  vistaPreviaDelMensaje,
  type Caracteristica,
} from "@/lib/avisos-prenda/motor";
import {
  CACHE_CARACTERISTICAS_MS,
  caracteristicasVigentes,
  olvidarCaracteristicasVigentes,
} from "@/lib/avisos-prenda/vigentes";

let fallas = 0;
let pasan = 0;
const comprobar = (nombre: string, cond: boolean, detalle = "") => {
  if (cond) {
    pasan++;
    console.log(`  ok  ${nombre}`);
  } else {
    fallas++;
    console.log(`  FALLA  ${nombre}${detalle ? ` — ${detalle}` : ""}`);
  }
};

const MODELO = "PLCSCCHD1002C";
const cuadro: [number, number][] = [
  [0.3, 0.2],
  [0.7, 0.2],
  [0.7, 0.3],
  [0.3, 0.3],
];
const base = (o: Partial<Caracteristica> = {}): Caracteristica => ({
  id: "prueba:espalda:doblez",
  modelo: MODELO,
  tipo: "doblez",
  vista: "Espalda",
  poligono: cuadro,
  estado: "PROPUESTO",
  ...o,
});

/* ── 1. VALIDAR ─────────────────────────────────────────────────────────── */
console.log("\n1 · validar");
comprobar("una PROPUESTO con 4 puntos es válida", validarCaracteristica(base()).ok);
const sinFuente = validarCaracteristica(base({ estado: "REAL", quien: "Roberto" }));
comprobar(
  "REAL sin fuente no pasa",
  !sinFuente.ok && sinFuente.errores.some((e) => e.includes("fuente")),
);
const sinQuien = validarCaracteristica(base({ estado: "REAL", fuente: "prenda física" }));
comprobar(
  "REAL sin quién no pasa",
  !sinQuien.ok && sinQuien.errores.some((e) => e.includes("quién")),
);
comprobar(
  "REAL con quién y fuente pasa",
  validarCaracteristica(base({ estado: "REAL", quien: "Roberto", fuente: "prenda física" })).ok,
);
comprobar(
  "tipo fuera del catálogo no pasa",
  !validarCaracteristica({ ...base(), tipo: "arruga" }).ok,
);
comprobar(
  "polígono de 2 puntos no pasa",
  !validarCaracteristica(base({ poligono: cuadro.slice(0, 2) })).ok,
);
comprobar(
  "punto fuera de 0–1 no pasa",
  !validarCaracteristica(base({ poligono: [...cuadro.slice(0, 3), [1.2, 0.5]] })).ok,
);
comprobar(
  "modelo de 11 caracteres no pasa",
  !validarCaracteristica(base({ modelo: "PLCSCCHD100" })).ok,
);
comprobar("modelo genérico de 10 pasa", validarCaracteristica(base({ modelo: "PLCSCCHD10" })).ok);
comprobar("«otra» sin nombre no pasa", !validarCaracteristica(base({ tipo: "otra" })).ok);
const limpio = validarCaracteristica({ ...base(), version: 9, publicadoPor: "x", basura: 1 });
comprobar(
  "la validación quita campos de publicación y basura",
  limpio.ok && !("version" in limpio.caracteristica) && !("basura" in limpio.caracteristica),
);
comprobar(
  "el modelo se normaliza a mayúsculas",
  (() => {
    const r = validarCaracteristica(base({ modelo: MODELO.toLowerCase() }));
    return r.ok && r.caracteristica.modelo === MODELO;
  })(),
);

/* ── 2. VERSIONADO ──────────────────────────────────────────────────────── */
console.log("\n2 · versionado");
let s = estadoVacio();
const t1 = "2026-11-30T10:00:00.000Z";
const t2 = "2026-11-30T11:00:00.000Z";
s = aplicarPublicacion(s, base(), { publicadoPor: "Diseño", publicadoEn: t1 }).estado;
s = aplicarPublicacion(s, base({ estado: "REAL", quien: "Roberto", fuente: "prenda física" }), {
  publicadoPor: "Roberto",
  publicadoEn: t2,
}).estado;
s = aplicarPublicacion(s, base({ id: "otra:frente:bolsa", tipo: "bolsa", vista: "Frente" }), {
  publicadoPor: "Diego",
  publicadoEn: t2,
}).estado;
comprobar("la versión global crece de uno en uno", s.version === 3);
comprobar("el historial guarda las tres publicaciones", s.historial.length === 3);
comprobar(
  "el historial dice quién y cuándo",
  s.historial[0]!.publicadoPor === "Diseño" && s.historial[0]!.publicadoEn === t1,
);
comprobar(
  "la vigente del id es la última versión (REAL, v2)",
  s.vigentes["prueba:espalda:doblez"]!.version === 2 &&
    s.vigentes["prueba:espalda:doblez"]!.estado === "REAL",
);
comprobar(
  "la versión anterior sigue en el historial",
  s.historial.some(
    (h) =>
      h.id === "prueba:espalda:doblez" &&
      h.version === 1 &&
      h.caracteristica.estado === "PROPUESTO",
  ),
);
const antes = JSON.stringify(s);
const retiro = aplicarPublicacion(s, base(), { publicadoPor: "Diego", publicadoEn: t2 }, "retirar");
comprobar("aplicarPublicacion no muta el estado anterior", JSON.stringify(s) === antes);
s = retiro.estado;
comprobar(
  "retirar es otra versión con retirada: true",
  s.version === 4 && s.vigentes["prueba:espalda:doblez"]!.retirada === true,
);

/* ── 3. COMBINAR ────────────────────────────────────────────────────────── */
console.log("\n3 · combinar semilla + publicado");
const semilla: Caracteristica[] = [
  base({ id: "s1", estado: "PENDIENTE" }),
  base({ id: "s2", tipo: "bolsa", vista: "Frente" }),
];
const pub = (o: Partial<CaracteristicaPublicada>): CaracteristicaPublicada => ({
  ...base(),
  version: 1,
  publicadoPor: "x",
  publicadoEn: t1,
  ...o,
});
const c1 = combinarCaracteristicas(semilla, [
  pub({ id: "s1", version: 5, estado: "REAL", quien: "R", fuente: "f" }),
  pub({ id: "s1", version: 3, estado: "PROPUESTO" }),
  pub({ id: "n1", version: 4 }),
  pub({ id: "n0", version: 2 }),
]);
comprobar(
  "lo publicado gana a la semilla por id",
  c1.find((c) => c.id === "s1")?.estado === "REAL",
);
comprobar(
  "entre publicaciones del mismo id gana la versión más alta (aunque llegue antes)",
  (c1.find((c) => c.id === "s1") as CaracteristicaPublicada).version === 5,
);
comprobar(
  "la semilla sin publicar se conserva",
  c1.some((c) => c.id === "s2" && !("version" in c)),
);
comprobar(
  "orden: semilla primero, luego las nuevas por versión",
  c1.map((c) => c.id).join(",") === "s1,s2,n0,n1",
  c1.map((c) => c.id).join(","),
);
const c2 = combinarCaracteristicas(semilla, [pub({ id: "s2", version: 7, retirada: true })]);
comprobar("una retirada esconde el id de la semilla", !c2.some((c) => c.id === "s2"));
const c3 = combinarCaracteristicas(semilla, [
  pub({ id: "s2", version: 7, retirada: true }),
  pub({ id: "s2", version: 8 }),
]);
comprobar(
  "republicar después de retirar la revive",
  c3.some((c) => c.id === "s2"),
);
comprobar(
  "sin publicadas, la combinación es la semilla real del repo",
  JSON.stringify(combinarCaracteristicas(CARACTERISTICAS_REGISTRADAS, [])) ===
    JSON.stringify(CARACTERISTICAS_REGISTRADAS),
);

/* Exportar → importar: ida y vuelta. */
const archivo = {
  formato: "unitam-caracteristicas-de-prenda",
  caracteristicas: Object.values(s.vigentes),
};
const leido = leerArchivoDeCaracteristicas(JSON.parse(JSON.stringify(archivo)));
comprobar(
  "importar un exportado: las vivas pasan y la retirada no revive",
  leido.errores.length === 0 &&
    leido.validas.length === 1 &&
    leido.validas[0]!.id === "otra:frente:bolsa",
  JSON.stringify(leido),
);
comprobar(
  "importar un archivo sin lista falla con motivo",
  leerArchivoDeCaracteristicas({ nada: 1 }).errores.length === 1,
);

/* ── 4. ALMACÉN EN DISCO ────────────────────────────────────────────────── */
console.log("\n4 · almacén en disco");
const dir = mkdtempSync(join(tmpdir(), "caracpren-"));
process.env["CARACTERISTICAS_DIR"] = dir;
delete process.env["KV_REST_API_URL"];
delete process.env["UPSTASH_REDIS_REST_URL"];
delete process.env["VERCEL"];
const almacen = await import("@/server/caracteristicas/almacen");
comprobar("sin Redis y fuera de Vercel el almacén es disco", almacen.tipoDeAlmacen() === "disco");
const vacio = await almacen.leerVigentes();
comprobar(
  "un disco nuevo arranca en versión 0",
  vacio.version === 0 && vacio.publicadas.length === 0,
);
/* Dos publicaciones a la vez: la fila de escritura no pierde ninguna. */
await Promise.all([
  almacen.publicar([base()], "Diseño"),
  almacen.publicar([base({ id: "b", tipo: "bolsa" })], "Diego"),
]);
await almacen.publicar(
  [base({ estado: "REAL", quien: "Roberto", fuente: "prenda física" })],
  "Roberto",
);
const v = await almacen.leerVigentes();
comprobar("tres publicaciones → versión 3", v.version === 3, String(v.version));
comprobar("dos ids vigentes", v.publicadas.length === 2);
comprobar(
  "el id republicado quedó en su última versión",
  v.publicadas.find((x) => x.id === base().id)?.version === 3,
);
const h = await almacen.leerHistorial(10);
comprobar("historial: lo más nuevo primero", h[0]!.version === 3 && h.at(-1)!.version === 1);
comprobar(
  "historial filtrado por modelo",
  (await almacen.leerHistorial(10, "XXXXXXXXXX")).length === 0,
);
const api = await import("@/server/caracteristicas/api");
const resp = await api.apiCaracteristicas(
  new Request(`http://local/api/caracteristicas-de-prenda?modelo=${MODELO}`),
);
const cuerpo = (await resp.json()) as { version: number; publicadas: CaracteristicaPublicada[] };
comprobar(
  "GET /api/caracteristicas-de-prenda devuelve lo publicado",
  resp.status === 200 && cuerpo.version === 3 && cuerpo.publicadas.length === 2,
);
const malo = await api.apiCaracteristicas(
  new Request("http://local/api/caracteristicas-de-prenda?modelo=<x>"),
);
comprobar("GET con modelo inválido → 400", malo.status === 400);
const post = await api.apiCaracteristicas(
  new Request("http://local/api/caracteristicas-de-prenda", { method: "POST" }),
);
comprobar("la API pública no escribe (POST → 405)", post.status === 405);
rmSync(dir, { recursive: true, force: true });

/* ── 5. caracteristicasVigentes ─────────────────────────────────────────── */
console.log("\n5 · caracteristicasVigentes(sku)");
let reloj = 1_000_000;
let pedidas = 0;
let responde = true;
const publicadasSim: CaracteristicaPublicada[] = [
  pub({ id: "vig1", version: 1, estado: "REAL", quien: "Roberto", fuente: "prenda física" }),
  pub({ id: "vig2", version: 2, modelo: "XXCSCCHD1002C" }),
];
const fetchSim = (async () => {
  pedidas++;
  await new Promise((r) => setTimeout(r, 5));
  if (!responde) throw new Error("caído");
  return new Response(JSON.stringify({ ok: true, version: 2, publicadas: publicadasSim }), {
    status: 200,
  });
}) as typeof fetch;
const op = { fetch: fetchSim, ahora: () => reloj, semilla: [] };
olvidarCaracteristicasVigentes();
const [a, b] = await Promise.all([
  caracteristicasVigentes(`${MODELO}M`, op),
  caracteristicasVigentes(MODELO, op),
]);
comprobar("dos lecturas simultáneas, una sola petición", pedidas === 1);
comprobar(
  "filtra por modelo (13 + talla)",
  a.caracteristicas.length === 1 &&
    a.caracteristicas[0]!.id === "vig1" &&
    b.caracteristicas.length === 1,
);
comprobar("declara que viene de lo publicado", a.fuente === "publicado" && a.version === 2);
reloj += CACHE_CARACTERISTICAS_MS - 1;
await caracteristicasVigentes(MODELO, op);
comprobar("dentro de 5 min, de la caché", pedidas === 1);
reloj += 2;
await caracteristicasVigentes(MODELO, op);
comprobar("pasados 5 min, vuelve a preguntar", pedidas === 2);
responde = false;
reloj += CACHE_CARACTERISTICAS_MS + 1;
const caida = await caracteristicasVigentes(MODELO, op);
comprobar(
  "servidor caído con caché vieja: usa lo último que llegó",
  caida.fuente === "publicado" && caida.caracteristicas.length === 1,
);
olvidarCaracteristicasVigentes();
const sinNada = await caracteristicasVigentes(MODELO, {
  ...op,
  semilla: [base({ id: "solo-semilla" })],
});
comprobar(
  "servidor caído sin caché: sólo la semilla, y lo dice",
  sinNada.fuente === "semilla" && sinNada.caracteristicas[0]?.id === "solo-semilla",
);
const pedidasAntes = pedidas;
await caracteristicasVigentes(MODELO, op);
comprobar("tras una falla no vuelve a preguntar de inmediato", pedidas === pedidasAntes);
olvidarCaracteristicasVigentes();

/* ── 6. LO PUBLICADO LLEGA AL MOTOR ─────────────────────────────────────── */
console.log("\n6 · lo publicado llega al motor");
const dobleReal = pub({
  id: "pub:espalda:doblez",
  version: 1,
  estado: "REAL",
  quien: "Roberto",
  fuente: "prenda física",
  poligono: [
    [0.2, 0.3],
    [0.8, 0.3],
    [0.8, 0.34],
    [0.2, 0.34],
  ],
});
const vigentes = combinarCaracteristicas(CARACTERISTICAS_REGISTRADAS, [dobleReal]);
const r = avisosDeLaPrenda({
  sku: `${MODELO}M`,
  posicion: { clave: "ESP", nombre: "Espalda centrado", vista: "Espalda", u: 0.5, v: 0.32 },
  logo: { anchoCm: 8, altoCm: 6 },
  escala: { pctPorCm: 15 / 13 },
  caracteristicas: vigentes,
});
comprobar(
  "doblez REAL publicado → el aviso de Roberto letra por letra",
  r.avisos.length === 1 && r.avisos[0]!.mensaje === PLANTILLA_CANONICA_ROBERTO,
  r.avisos[0]?.mensaje,
);
comprobar(
  "la vista previa del panel da el mismo texto que el motor",
  vistaPreviaDelMensaje(dobleReal).mensaje === PLANTILLA_CANONICA_ROBERTO,
);
comprobar(
  "la vista previa de una PROPUESTO es la plantilla «sin validar»",
  vistaPreviaDelMensaje(base()).mensaje.startsWith("Sin validar:"),
);

console.log("\n5 · IIS: respaldo de servidor a servidor (remoto.ts)");
{
  const BASE = "https://publica.example";
  const vacio = { version: 0, almacen: "disco", publicadas: [] as unknown[] };
  const peticion = {
    url: "http://172.16.0.17/api/caracteristicas-de-prenda",
    headers: new Headers(),
  };
  let llamadas = 0;
  let cabecera = "";
  const bien: typeof fetch = async (_u, init) => {
    llamadas += 1;
    cabecera = new Headers(init?.headers).get(CABECERA_RELEVO) ?? "";
    return new Response(
      JSON.stringify({
        ok: true,
        version: 7,
        almacen: "redis",
        publicadas: [{ id: "x", modelo: MODELO }],
      }),
      { status: 200 },
    );
  };
  _olvidarCacheRemota();
  const r1 = await conRespaldoRemoto(vacio, peticion, { base: BASE, fetch: bien });
  comprobar(
    "local vacío en IIS → lee la dirección pública (versión 7, 1 publicada)",
    r1.version === 7 && r1.publicadas.length === 1 && r1.almacen === "remoto:redis",
    JSON.stringify(r1),
  );
  comprobar("la petición reenviada lleva la cabecera de relevo", cabecera === "1");
  await conRespaldoRemoto(vacio, peticion, { base: BASE, fetch: bien });
  comprobar("la segunda lectura sale de la caché (una sola llamada)", llamadas === 1);
  const rel = await conRespaldoRemoto(
    vacio,
    { ...peticion, headers: new Headers({ [CABECERA_RELEVO]: "1" }) },
    { base: BASE, fetch: bien },
  );
  comprobar("una petición que ya es relevo no se reenvía", rel === vacio);
  const misma = await conRespaldoRemoto(
    vacio,
    { url: `${BASE}/api/caracteristicas-de-prenda`, headers: new Headers() },
    { base: BASE, fetch: bien },
  );
  comprobar("no se reenvía a la misma máquina", misma === vacio);
  const conDatos = { version: 3, almacen: "disco", publicadas: [{ id: "l" }] };
  comprobar(
    "con datos locales no se pregunta afuera",
    (await conRespaldoRemoto(conDatos, peticion, { base: BASE, fetch: bien })) === conDatos,
  );
  comprobar(
    "sin dirección pública (Vercel o build normal) → lo local",
    (await conRespaldoRemoto(vacio, peticion, { base: null, fetch: bien })) === vacio,
  );
  _olvidarCacheRemota();
  const colgado: typeof fetch = (_u, init) =>
    new Promise((_ok, mal) =>
      init?.signal?.addEventListener("abort", () =>
        mal(new DOMException("abortado", "AbortError")),
      ),
    );
  const t0 = Date.now();
  const r2 = await conRespaldoRemoto(vacio, peticion, { base: BASE, fetch: colgado, topeMs: 80 });
  comprobar(
    "la pública no contesta → tope corto y responde lo local (vacío) sin romper",
    r2 === vacio && Date.now() - t0 < 1500,
    `${Date.now() - t0} ms`,
  );
  _olvidarCacheRemota();
  const r3 = await conRespaldoRemoto(vacio, peticion, {
    base: BASE,
    fetch: async () => new Response("x", { status: 502 }),
  });
  comprobar("la pública contesta 502 → lo local", r3 === vacio);
  _olvidarCacheRemota();
}

console.log(`\n${pasan} ok · ${fallas} fallas`);
if (fallas) process.exit(1);
