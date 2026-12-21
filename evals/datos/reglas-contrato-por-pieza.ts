import { readFileSync } from "node:fs";
import type { Eleccion, Partida, RenglonTalla } from "@/lib/calculo";

/* EL CONTRATO POR PIEZA (comentarios 8 y 17, 2026-12-21) · sólo funciones puras.
 *
 *  A. Sin manga por grupo ni combinaciones, firmas, llaves, renglones abiertos
 *     y sufijos de sub-partida salen BYTE A BYTE como en la línea base
 *     (`fixture-linea-base-c16.json`).
 *  B. La manga por grupo separa (no se fusiona, no comparte num_part) y al
 *     quitarla vuelve a fusionar.
 *  C. Combinaciones de hilo: 100 piezas con 1 = 0 cambios; 2 por talla; 100
 *     distintas pasan del tope de 12 renglones y se REPORTA, no revienta.
 *  D. Mover piezas a otra talla y a otra prenda conserva piezas y bordados.
 *  E. Nada muta lo anterior: la foto de «Deshacer» regresa el hash exacto.
 *   npx tsx evals/datos/reglas-contrato-por-pieza.ts */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const G = await import("@/lib/personalizacion/grupos-de-piezas");
const C = await import("@/lib/personalizacion/combinaciones-de-hilo");
const { moverPiezas } = await import("@/lib/personalizacion/mover-piezas");
const { ELECCION_INICIAL } = await import("@/lib/calculo");
const { tallasDelModelo, variantesDelModelo } = await import("@/lib/edicion-pedido");
const { partida, MODELO } = await import("./fixture-pedido-pv");
const hash = (x: unknown) => G.huellaCorta(JSON.stringify(x));
const piezasDe = (ps: readonly Partida[]) =>
  ps.reduce((a, p) => a + p.renglones.reduce((b, r) => b + r.cantidad, 0), 0);

/* ── A · La línea base, byte a byte ───────────────────────────────────── */
const base = JSON.parse(readFileSync("evals/datos/fixture-linea-base-c16.json", "utf8")) as {
  partidas: Partida[];
  firmas: unknown;
  abiertos: RenglonTalla[][];
  sufijos: string[];
};
const firmas = base.partidas.map((p) =>
  p.renglones.map((r) =>
    G.gruposDe(r).map((x) => [G.llaveDeGrupo(r.sku, x.id), x.cantidad, x.firma]),
  ),
);
comprobar(
  "firmas y llaves de grupo: idénticas a la línea base",
  JSON.stringify(firmas) === JSON.stringify(base.firmas),
);
const abiertos = base.partidas.map((p) => G.renglonesPorGrupo(p.renglones));
comprobar(
  "renglones abiertos por grupo: idénticos",
  JSON.stringify(abiertos) === JSON.stringify(base.abiertos),
);
type Fila = {
  partidaOrdinal: number;
  renglonOrdinal: number;
  sku: string;
  manga: string;
  recorte: boolean;
  r: RenglonTalla;
};
const filasDe = (ab: RenglonTalla[][]): Fila[] =>
  ab.flatMap((rs, i) =>
    rs.map((r, j) => ({
      partidaOrdinal: i,
      renglonOrdinal: j,
      sku: r.sku,
      manga: r.manga,
      recorte: r.recorte,
      r,
    })),
  );
const bordados = (f: Fila) =>
  Object.entries(f.r.elecciones).map(([k, e]) => ({
    k,
    logo: e.logo,
    mapaHilos: e.mapaHilos ?? null,
    generado: e.generado,
  }));
const filas = filasDe(abiertos);
const viejo = G.sufijosDeSubpartida(filas, bordados);
const nuevo = G.sufijosDeSubpartida(filas, bordados, G.variantesDeManga(filas));
comprobar(
  "sufijos de sub-partida (num_part): idénticos",
  JSON.stringify(filas.map(viejo)) === JSON.stringify(base.sufijos),
);
comprobar(
  "y con la variante de manga conectada, también",
  JSON.stringify(filas.map(nuevo)) === JSON.stringify(base.sufijos),
);

/* ── B · Manga por grupo ──────────────────────────────────────────────── */
const el = (extra: Partial<Eleccion> = {}): Eleccion => ({
  ...ELECCION_INICIAL,
  logo: "L001",
  logoNombre: "LOGO UNO",
  ...extra,
});
const r0: RenglonTalla = {
  sku: `${MODELO}-40`,
  talla: "40",
  cantidad: 10,
  precio: 100,
  manga: "Original",
  recorte: false,
  elecciones: { PIF: el() },
};
const separado = G.separarPiezas(r0, 3, true);
comprobar("separar 3 con copia: dos grupos iguales (fusionables)", G.hayIguales(separado));
const g2 = G.idDelActivo(separado);
const corta = G.cambiarMangaDeGrupo(separado, g2, { manga: "Corta", recorte: true });
comprobar(
  "con manga propia ya NO son iguales",
  !G.hayIguales(corta) && G.fusionarIguales(corta) === corta,
);
comprobar(
  "la manga de la talla no cambió; la del activo va aparte",
  corta.manga === "Original" && corta.mangaDelActivo === "Corta" && corta.recorteDelActivo === true,
);
const ab = G.renglonesPorGrupo([corta]);
comprobar(
  "al abrir: 7 Original + 3 Corta con recorte",
  ab.length === 2 &&
    ab[0]!.cantidad === 7 &&
    ab[0]!.manga === "Original" &&
    ab[1]!.cantidad === 3 &&
    ab[1]!.manga === "Corta" &&
    ab[1]!.recorte === true,
);
comprobar(
  "los renglones abiertos no arrastran campos de grupo",
  ab.every((r) => !("mangaDelActivo" in r) && !("grupos" in r)),
);
const fB = filasDe([ab]);
const sB = G.sufijosDeSubpartida(fB, bordados, G.variantesDeManga(fB));
comprobar(
  "no comparten num_part (sufijos distintos y estables)",
  sB(fB[0]!) !== sB(fB[1]!) && !sB(fB[0]!).includes("#") && !sB(fB[1]!).includes("#"),
);
const otroActivo = G.activarGrupo(corta, "g1");
comprobar(
  "al cambiar de grupo activo la manga propia se va con su grupo",
  otroActivo.mangaDelActivo === undefined &&
    otroActivo.grupos?.[0]?.manga === "Corta" &&
    JSON.stringify(G.renglonesPorGrupo([otroActivo])) === JSON.stringify(ab),
);
const deVuelta = G.fusionarIguales(
  G.cambiarMangaDeGrupo(otroActivo, g2, { manga: null, recorte: null }),
);
comprobar(
  "quitar la manga propia y fusionar: la talla de antes",
  JSON.stringify({ ...deVuelta, elecciones: 0 }) === JSON.stringify({ ...r0, elecciones: 0 }) &&
    deVuelta.cantidad === 10,
);
const todas = G.cambiarMangaDeGrupo(r0, "g1", { manga: "Corta" });
comprobar(
  "sin grupos, la manga del «grupo» es la de la talla",
  todas.manga === "Corta" && todas.mangaDelActivo === undefined,
);

/* ── C · Combinaciones de hilo ────────────────────────────────────────── */
const p100: Partida = {
  ...partida(false),
  id: "p100",
  renglones: [
    { ...r0, cantidad: 100 },
    { ...r0, sku: `${MODELO}-44`, talla: "44", cantidad: 20 },
  ],
};
const LOGO = C.llaveDelLogotipo(el());
let tabla: import("@/lib/personalizacion/combinaciones-de-hilo").CombinacionesDelPedido = {};
const c1 = C.crearCombinacion(tabla, LOGO, "Marino", { "1": "1900" } as never);
tabla = c1.tabla;
const c2 = C.crearCombinacion(tabla, LOGO, "Blanco", { "1": "1001" } as never);
tabla = c2.tabla;
comprobar("crear da ids c1, c2", c1.id === "c1" && c2.id === "c2");
comprobar(
  "renombrar",
  C.renombrarCombinacion(tabla, LOGO, "c1", "Azul")[LOGO]![0]!.nombre === "Azul",
);
const antes = hash([[p100], tabla]);
const a1 = C.aplicarCombinacion(
  { partidas: [p100], combinaciones: tabla },
  { tipo: "todas" },
  "c1",
  LOGO,
);
comprobar(
  "«todas» con c1: 120 piezas, sin grupos nuevos",
  a1.piezas === 120 && a1.partidas[0]!.renglones.every((r) => !r.grupos) && a1.avisos.length === 0,
);
comprobar(
  "mapaHilos se deriva de la combinación",
  JSON.stringify(a1.partidas[0]!.renglones[0]!.elecciones.PIF!.mapaHilos) === '{"1":"1900"}' &&
    a1.partidas[0]!.renglones[0]!.elecciones.PIF!.combinacionId === "c1",
);
const a1b = C.aplicarCombinacion(
  { partidas: a1.partidas, combinaciones: tabla },
  { tipo: "todas" },
  "c1",
  LOGO,
);
comprobar(
  "100 piezas con UNA combinación, aplicada otra vez = 0 cambios (misma referencia)",
  a1b.partidas === a1.partidas && a1b.piezas === 0,
);
comprobar("y viaja 1 renglón por talla", G.renglonesQueViajan(a1.partidas[0]!) === 2);
const a2 = C.aplicarCombinacion(
  { partidas: a1.partidas, combinaciones: tabla },
  { tipo: "talla", talla: "44" },
  "c2",
  LOGO,
);
const fT = a2.partidas[0]!.renglones.map((r) => G.gruposDe(r).map((g) => g.firma));
comprobar(
  "2 combinaciones por talla: cada talla un grupo, firmas distintas",
  fT[0]!.length === 1 && fT[1]!.length === 1 && fT[0]![0] !== fT[1]![0] && a2.piezas === 20,
);
const a3 = C.aplicarCombinacion(
  { partidas: a2.partidas, combinaciones: tabla },
  { tipo: "rango", partidaId: "p100", sku: `${MODELO}-40`, desde: 1, hasta: 3 },
  "c2",
  LOGO,
);
const gr = G.gruposDe(a3.partidas[0]!.renglones[0]!);
comprobar(
  "rango 1–3: la talla se parte 97 + 3",
  gr.length === 2 && gr[0]!.cantidad === 97 && gr[1]!.cantidad === 3 && a3.piezas === 3,
);
comprobar(
  "quién usa c2",
  C.piezasConCombinacion(a3.partidas, LOGO, "c2").reduce((a, u) => a + u.piezas, 0) === 23,
);
const a4 = C.aplicarCombinacion(
  { partidas: a3.partidas, combinaciones: tabla },
  { tipo: "talla", talla: "40" },
  "c1",
  LOGO,
);
comprobar(
  "regresarlas a c1 fusiona sola: otra vez un grupo de 100",
  !a4.partidas[0]!.renglones[0]!.grupos &&
    a4.partidas[0]!.renglones[0]!.cantidad === 100 &&
    a4.piezas === 3,
);
const borrada = C.borrarCombinacion({ partidas: a4.partidas, combinaciones: tabla }, LOGO, "c2");
comprobar(
  "borrar c2: sale de la tabla y sus 20 piezas vuelven a la base",
  borrada.combinaciones[LOGO]!.length === 1 &&
    borrada.piezas[0]!.piezas === 20 &&
    borrada.partidas[0]!.renglones[1]!.elecciones.PIF!.combinacionId === undefined,
);
const nuevaBase = C.cambiarLaBase(
  { partidas: borrada.partidas, combinaciones: borrada.combinaciones },
  LOGO,
  { "1": "1500" } as never,
);
comprobar(
  "cambiar la base dice qué piezas la usan (las 20 de la 44) y sólo ésas cambian",
  nuevaBase.piezas.length === 1 &&
    nuevaBase.piezas[0]!.talla === "44" &&
    JSON.stringify(nuevaBase.partidas[0]!.renglones[0]) ===
      JSON.stringify(borrada.partidas[0]!.renglones[0]),
);
comprobar(
  "una combinación que no existe se avisa, no revienta",
  C.aplicarCombinacion({ partidas: [p100], combinaciones: tabla }, { tipo: "todas" }, "c99", LOGO)
    .avisos.length === 1,
);
/* 100 distintas */
let t100: typeof tabla = {};
let ps: Partida[] = [{ ...p100, renglones: [p100.renglones[0]!] }];
let avisos: string[] = [];
let revento = false;
try {
  for (let i = 1; i <= 100; i += 1) {
    const c = C.crearCombinacion(t100, LOGO, `Combinación ${i}`, {
      "1": String(1000 + i),
    } as never);
    t100 = c.tabla;
    /* La pieza 1 es siempre la primera del grupo que queda sin combinación. */
    const a = C.aplicarCombinacion(
      { partidas: ps, combinaciones: t100 },
      { tipo: "piezas", partidaId: "p100", sku: `${MODELO}-40`, piezas: [1] },
      c.id,
      LOGO,
    );
    ps = a.partidas;
    avisos = a.avisos;
  }
} catch (e) {
  revento = true;
  console.log(e);
}
const g100 = G.gruposDe(ps[0]!.renglones[0]!);
comprobar(
  "100 piezas con 100 combinaciones distintas: 100 grupos de 1, suma 100",
  !revento &&
    g100.length === 100 &&
    g100.every((g) => g.cantidad === 1) &&
    ps[0]!.renglones[0]!.cantidad === 100,
);
comprobar(
  "el tope de 12 renglones se REPORTA (aviso), no revienta",
  avisos.length === 1 && avisos[0]!.includes("12") && G.motivoPorTopeDeRenglones(ps[0]!) !== null,
  avisos[0]?.slice(0, 60),
);
comprobar("nada mutó el pedido de partida (hash exacto)", hash([[p100], tabla]) === antes);

/* ── D · Mover piezas ─────────────────────────────────────────────────── */
const pm: Partida = { ...partida(false), id: "pm" };
const total = piezasDe([pm]);
const hPm = hash(pm);
const m1 = moverPiezas({ partidas: [pm] }, { partidaId: "pm", sku: `${MODELO}-40` }, 2, {
  talla: "44",
});
const r40 = m1.partidas[0]!.renglones.find((r) => r.talla === "40")!;
const r44 = m1.partidas[0]!.renglones.find((r) => r.talla === "44")!;
comprobar(
  "mover 2 de la 40 a la 44: 14 y 5, mismas piezas en total",
  r40.cantidad === 14 && r44.cantidad === 5 && piezasDe(m1.partidas) === total && m1.movidas === 2,
);
comprobar("con el mismo bordado se fusionan (sin grupos)", !r44.grupos);
const conOtro: Partida = {
  ...pm,
  renglones: pm.renglones.map((r) =>
    r.talla === "40"
      ? { ...r, elecciones: { ...r.elecciones, ZZ: el({ logo: "L777", logoNombre: "OTRO" }) } }
      : r,
  ),
};
const m2 = moverPiezas({ partidas: [conOtro] }, { partidaId: "pm", sku: `${MODELO}-40` }, 2, {
  talla: "44",
});
const g44 = G.gruposDe(m2.partidas[0]!.renglones.find((r) => r.talla === "44")!);
comprobar(
  "con bordado distinto llegan como grupo aparte con su juego",
  g44.length === 2 &&
    g44[1]!.cantidad === 2 &&
    "ZZ" in g44[1]!.elecciones &&
    piezasDe(m2.partidas) === total,
);
const libre = tallasDelModelo(MODELO).find((t) => !pm.renglones.some((r) => r.talla === t));
if (libre) {
  const m3 = moverPiezas({ partidas: [pm] }, { partidaId: "pm", sku: `${MODELO}-40` }, 4, {
    talla: libre,
  });
  const rl = m3.partidas[0]!.renglones.find((r) => r.talla === libre);
  comprobar(
    `mover a una talla que no estaba (${libre}): se agrega con el bordado`,
    rl?.cantidad === 4 && Object.keys(rl.elecciones).length > 0 && piezasDe(m3.partidas) === total,
  );
} else console.log("  --    el modelo de prueba no tiene otra talla: no se probó agregar talla");
comprobar(
  "fuera de rango no mueve nada y lo dice",
  (() => {
    const m = moverPiezas({ partidas: [pm] }, { partidaId: "pm", sku: `${MODELO}-40` }, 99, {
      talla: "44",
    });
    return m.partidas[0] === pm && m.avisos.length === 1;
  })(),
);
const otroColor = variantesDelModelo(MODELO).find((v) => v.sku !== MODELO);
if (otroColor) {
  const m4 = moverPiezas({ partidas: [pm] }, { partidaId: "pm", sku: `${MODELO}-40` }, 3, {
    modelo: otroColor.sku,
  });
  const nueva = m4.partidas.find((p) => p.id !== "pm");
  comprobar(
    `mover 3 a otro color (${otroColor.sku}): partida clonada con el juego copiado`,
    m4.movidas === 0
      ? m4.avisos.length === 1 && m4.partidas[0] === pm
      : nueva?.modelo === otroColor.sku &&
          nueva.renglones.reduce((a, r) => a + r.cantidad, 0) === 3 &&
          piezasDe(m4.partidas) === total &&
          Object.keys(nueva.renglones[0]!.elecciones).length > 0,
    m4.avisos.join(" "),
  );
} else
  console.log(
    "  --    el modelo de prueba no tiene otro color en el catálogo: mover a otra prenda no se probó aquí",
  );
comprobar("mover no mutó la partida de origen (deshacer = hash exacto)", hash(pm) === hPm);

/* ── E · La foto de «Deshacer» ────────────────────────────────────────── */
const foto = { partidas: [p100], digitalizaciones: [{ id: "d1" }], combinaciones: tabla };
const hFoto = hash(foto);
let vivo = { ...foto };
vivo = {
  ...vivo,
  ...C.aplicarCombinacion(
    vivo,
    { tipo: "rango", partidaId: "p100", sku: `${MODELO}-40`, desde: 5, hasta: 9 },
    "c2",
    LOGO,
  ),
};
vivo = {
  ...vivo,
  partidas: moverPiezas(vivo, { partidaId: "p100", sku: `${MODELO}-40` }, 1, { talla: "44" })
    .partidas,
};
vivo = { ...vivo, ...C.borrarCombinacion(vivo, LOGO, "c1") };
comprobar(
  "el pedido sí cambió",
  hash({
    partidas: vivo.partidas,
    digitalizaciones: vivo.digitalizaciones,
    combinaciones: vivo.combinaciones,
  }) !== hFoto,
);
comprobar("y la foto regresa el estado exacto (hash)", hash(foto) === hFoto);

console.log(fallas === 0 ? "\nTodo en orden." : `\n${fallas} falla(s).`);
process.exit(fallas === 0 ? 0 : 1);
