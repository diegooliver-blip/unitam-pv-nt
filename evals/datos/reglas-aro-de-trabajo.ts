import { readFileSync } from "node:fs";
import {
  PX_POR_CM_DEL_ARO,
  contornoCabe,
  esAroDelNt,
  limiteDeLaMedida,
  medidaNtDe,
  medidaQueLeeElNt,
  type FilaDeMedidaDeLaApp,
} from "@/lib/erp/aro-del-nt";
import {
  BLOQUEAR_TALLA_SIN_MEDIDA,
  aroDeTrabajoDe,
  arteAlAroDeTrabajo,
  contornoAlAro,
  revisarContornoParaElNt,
  type UsoDelLogotipo,
} from "@/lib/erp/aro-de-trabajo";
import { arteParaElNt, contornosQueNoSeEnvian, usosDelLogoNuevo } from "@/lib/erp/aro-del-pedido";
import { comoSegmentos, contornoParaElNt } from "@/lib/erp/contorno-nt";
import { encajarEnElAro } from "@/lib/encajar";
import { medidasDe } from "@/lib/logo-compilador";
import type { Eleccion, Partida } from "@/lib/calculo";
import verdad from "@/lib/erp/aro-del-nt.verdad.json";

/* EL ARO DEL CONTORNO ES EL DE LA POSICIÓN, Y EL CONTORNO VA A SU ESCALA.
 *
 * Reporte del Ing. Matías (2026-12-14) y orden de Diego: replicar el Manual de
 * Medidas del NT. `reglas-erp-aro-del-nt.ts` prueba la regla del NT fila por
 * fila; ésta prueba que la PLATAFORMA la use de punta a punta:
 *   1. aro del contorno = aro de la posición por tipo de prenda y talla;
 *   2. varias tallas (o posiciones) → el más chico;
 *   3. el contorno medido en su aro = anchoCm × altoCm declarados;
 *   4. cambiar la talla que cambia el aro reescala el contorno;
 *   5. invariante roto → no se envía.
 * Verdad: `src/lib/erp/aro-del-nt.verdad.json` (exportación viva, sólo SELECT). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

type Muestra = [
  number,
  string,
  string,
  string,
  string | null,
  number | null,
  number | null,
  number | null,
  number,
  number,
  number,
];
const muestra = verdad.muestra as unknown as Muestra[];
const filaDe = (tipo: number, clave: string, talla: string): FilaDeMedidaDeLaApp | null => {
  const r = muestra.find((x) => x[0] === tipo && x[1] === clave && x[2] === talla);
  return r ? { cDiametro: r[3], vDiametro: r[4], ancho: r[5], alto: r[6], diametro: r[7] } : null;
};
const uso = (tipo: number, clave: string, tallas: readonly string[]): UsoDelLogotipo => ({
  clave,
  tallas,
  medidaEnTalla: (t) => filaDe(tipo, clave, t),
});
const aroEn = (tipo: number, clave: string, ...tallas: string[]) =>
  aroDeTrabajoDe([uso(tipo, clave, tallas)]).aroCm;

console.log("\n— 1 · El aro del contorno es el de la posición por tipo y talla —");

comprobar("Blusa Casual (1) 08011Y talla CH → 8.5", aroEn(1, "08011Y", "CH") === 8.5);
comprobar("Blusa Casual (1) 08011Y talla 0M → 11", aroEn(1, "08011Y", "0M") === 11);
comprobar("Polo Caballero (7) 08014C CH → 11", aroEn(7, "08014C", "CH") === 11);
comprobar(
  "Polo Dama (5) 08014C CH → 8.5 (misma clave, otro tipo)",
  aroEn(5, "08014C", "CH") === 8.5,
);
comprobar("0803R4 (S/W 13 × 6) → 13, no por el alto", aroEn(1, "0803R4", "CH") === 13);
comprobar("0803Q6 (S/W 11 × 1.5) → 11", aroEn(13, "0803Q6", "0M") === 11);
comprobar("0803BA rompevientos (N 8.5 × 3.5) → 8.5", aroEn(34, "0803BA", "32") === 8.5);
const dryDama = muestra.find((r) => r[0] === 4 && r[1] === "0801EX" && r[2] === "CH");
comprobar(
  "Dry Action Dama (4) 0801EX CH → 8.5",
  dryDama ? aroEn(4, "0801EX", "CH") === 8.5 : aroEn(4, "08014C", "CH") === 8.5,
  dryDama ? "" : "0801EX no viene en la muestra: probado con 08014C del mismo tipo",
);
comprobar(
  "el tamaño del logotipo NO entra: la función no recibe medida del arte",
  aroDeTrabajoDe.length <= 2,
);

/* Todos los (tipo, clave) de la muestra: el aro de cada talla sola es el del ERP. */
const porPosicion = new Map<string, Muestra[]>();
for (const r of muestra) {
  const k = `${r[0]}|${r[1]}`;
  porPosicion.set(k, [...(porPosicion.get(k) ?? []), r]);
}
let casos = 0;
const mal: string[] = [];
for (const filas of porPosicion.values())
  for (const r of filas) {
    if (!esAroDelNt(r[8])) continue;
    casos += 1;
    if (aroEn(r[0], r[1], r[2]) !== r[8]) mal.push(`${r[0]} ${r[1]} ${r[2]}`);
  }
comprobar(
  `${casos} casos reales (tipo × clave × talla) de ${new Set(muestra.map((r) => r[0])).size} tipos de prenda dan el aro del ERP`,
  casos >= 40 && mal.length === 0,
  mal.slice(0, 5).join("; "),
);

console.log("\n— 2 · Varias tallas o varias posiciones → el más chico —");

comprobar(
  "08011Y CH + 0M + 2L → 8.5 (manda la chica)",
  aroEn(1, "08011Y", "CH", "0M", "2L") === 8.5,
);
comprobar("08011Y 0M + 2L → 11", aroEn(1, "08011Y", "0M", "2L") === 11);
let variasMal = 0;
let variasCasos = 0;
for (const filas of porPosicion.values()) {
  const buenas = filas.filter((r) => esAroDelNt(r[8]));
  if (buenas.length < 2 || buenas.length !== filas.length) continue;
  variasCasos += 1;
  const esperado = Math.min(...buenas.map((r) => r[8]));
  const t = aroDeTrabajoDe([
    uso(
      buenas[0]![0],
      buenas[0]![1],
      buenas.map((r) => r[2]),
    ),
  ]);
  if (t.aroCm !== esperado || t.bloqueo) variasMal += 1;
}
comprobar(
  `en ${variasCasos} posiciones con todas sus tallas juntas sale el menor de sus aros`,
  variasCasos >= 10 && variasMal === 0,
  `${variasMal} distintas`,
);
const dosPosiciones = aroDeTrabajoDe([uso(1, "0803R4", ["CH"]), uso(1, "08011Y", ["CH"])]);
comprobar(
  "el mismo logotipo en pecho (8.5) y en 0803R4 (13) se trabaja en 8.5 (MME:899-916)",
  dosPosiciones.aroCm === 8.5 && dosPosiciones.limite?.anchoMaxCm === 8.5,
);

console.log("\n— 3 · El contorno medido en su aro = lo declarado —");

/* Logotipos sintéticos de distinta proporción (polígonos en px cualesquiera). */
const elipse = (rx: number, ry: number, n = 24) =>
  Array.from({ length: n }, (_, i) => ({
    x: 500 + rx * Math.cos((2 * Math.PI * i) / n),
    y: 300 + ry * Math.sin((2 * Math.PI * i) / n),
  }));
const LOGOS = [
  { nombre: "redondo 1:1", forma: elipse(120, 120) },
  { nombre: "ancho 2:1", forma: elipse(160, 80) },
  { nombre: "alto 1:3", forma: elipse(50, 150) },
  { nombre: "letrero 6:1", forma: elipse(180, 30, 16) },
];
const POSICIONES: [number, string, string][] = [
  [1, "08011Y", "CH"],
  [1, "08011Y", "0M"],
  [7, "08014C", "CH"],
  [1, "0803R4", "CH"],
  [34, "0803BA", "32"],
  [13, "0803Q6", "0M"],
];
const trunc1 = (n: number) => Math.floor(n * 10 + 1e-7) / 10;
const cajaDe = (s: readonly { ini: { x: number; y: number } }[]) => {
  const xs = s.map((p) => p.ini.x);
  const ys = s.map((p) => p.ini.y);
  return { ancho: Math.max(...xs) - Math.min(...xs), alto: Math.max(...ys) - Math.min(...ys) };
};
let medidos = 0;
const medidosMal: string[] = [];
for (const [tipo, clave, talla] of POSICIONES) {
  const t = aroDeTrabajoDe([uso(tipo, clave, [talla])]);
  const lim = t.limite!;
  for (const logo of LOGOS) {
    const xs = logo.forma.map((p) => p.x);
    const ys = logo.forma.map((p) => p.y);
    const prop = (Math.max(...xs) - Math.min(...xs)) / (Math.max(...ys) - Math.min(...ys));
    /* La medida más grande que cabe: se baja de a 2 % hasta que el NT la acepte. */
    let f = Math.min(lim.anchoMaxCm / prop, lim.altoMaxCm);
    let arte = null as ReturnType<
      typeof arteAlAroDeTrabajo<{
        aro: number | null;
        anchoCm: number | null;
        altoCm: number | null;
        vertices: { x: number; y: number }[];
        segmentos: { ini: { x: number; y: number }; fin: { x: number; y: number } }[];
      }>
    > | null;
    for (let i = 0; i < 80; i += 1) {
      const medida = { anchoCm: trunc1(f * prop), altoCm: trunc1(f) };
      if (medida.anchoCm < 0.1 || medida.altoCm < 0.1) break;
      const a = arteAlAroDeTrabajo(
        { aro: null, ...medida, vertices: logo.forma, segmentos: [] },
        t.aroCm,
      );
      if (revisarContornoParaElNt(a, t).ok) {
        arte = a;
        break;
      }
      f *= 0.98;
    }
    medidos += 1;
    if (!arte) {
      medidosMal.push(`${clave} ${logo.nombre}: no encajó`);
      continue;
    }
    const leida = medidaQueLeeElNt(cajaDe(arte.segmentos), arte.aro!);
    if (leida.anchoCm !== arte.anchoCm || leida.altoCm !== arte.altoCm || arte.aro !== t.aroCm)
      medidosMal.push(`${clave} ${logo.nombre}: ${leida.anchoCm}×${leida.altoCm}`);
  }
}
comprobar(
  `${medidos} contornos (4 logotipos × ${POSICIONES.length} posiciones): lo que lee el NT = anchoCm × altoCm, en el aro de la posición`,
  medidos === 24 && medidosMal.length === 0,
  medidosMal.slice(0, 4).join("; "),
);

/* El encaje REAL del pipeline (`encajarEnElAro`) y su colocación en el lienzo
 * del NT (`contornoParaElNt`), que es lo que deja `logo-imagen.ts`. */
let encajados = 0;
const encajadosMal: string[] = [];
for (const [tipo, clave, talla] of POSICIONES) {
  const t = aroDeTrabajoDe([uso(tipo, clave, [talla])]);
  for (const logo of LOGOS) {
    /* El arte llega al lienzo de trabajo de 350 px. */
    const k = 350 / 360;
    const enLienzo = logo.forma.map((p) => ({ x: (p.x - 320) * k, y: (p.y - 120) * k }));
    const e = encajarEnElAro({ vertices: enLienzo, aro: t.aroCm!, maximo: null });
    const vertices = e.vertices.length >= 3 ? e.vertices : enLienzo;
    const m = medidasDe(vertices, t.aroCm!);
    if (!m) continue;
    const delPipeline = {
      aro: t.aroCm as number | null,
      anchoCm: m.anchoCm as number | null,
      altoCm: m.altoCm as number | null,
      vertices,
      segmentos: comoSegmentos(contornoParaElNt(vertices, t.aroCm)),
    };
    const a = arteAlAroDeTrabajo(delPipeline, t.aroCm);
    encajados += 1;
    const leida = medidaQueLeeElNt(cajaDe(a.segmentos), a.aro!);
    if (leida.anchoCm !== m.anchoCm || leida.altoCm !== m.altoCm)
      encajadosMal.push(
        `${clave} ${logo.nombre}: ${leida.anchoCm}×${leida.altoCm} ≠ ${m.anchoCm}×${m.altoCm}`,
      );
  }
}
comprobar(
  `${encajados} contornos del encaje real (encajarEnElAro + contornoParaElNt): medida intacta al pasar por el aro de trabajo`,
  encajados >= 20 && encajadosMal.length === 0,
  encajadosMal.slice(0, 4).join("; "),
);

comprobar(
  "el aro declarado y la escala de los segmentos cambian juntos (no hay forma de cambiar uno solo)",
  (() => {
    const a = arteAlAroDeTrabajo(
      { aro: 13, anchoCm: 5, altoCm: 5, vertices: elipse(100, 100), segmentos: [] },
      8.5,
    );
    return a.aro === 8.5 && cajaDe(a.segmentos).ancho === 5 * PX_POR_CM_DEL_ARO[8.5];
  })(),
);

console.log("\n— El caso del reporte: rompevientos CHISR00G45 en 0803BA —");

const rompe = aroDeTrabajoDe([uso(34, "0803BA", ["32", "34", "36"])]);
/* ANTES: el pipeline dejaba el contorno a la escala del aro de 13 (32 px/cm) y
 * `Logo.tsx` pisaba `aro` con el de la medida sin tocar los segmentos. */
const formaRompe = elipse(160, 108);
const aLaEscalaDel13 = contornoAlAro(formaRompe, { anchoCm: 9.1, altoCm: 6.1 }, 13);
const antes = {
  aro: 8.5 as number | null,
  anchoCm: 5.2 as number | null,
  altoCm: 3.5 as number | null,
  vertices: formaRompe,
  segmentos: comoSegmentos(aLaEscalaDel13),
};
const revAntes = revisarContornoParaElNt(antes, rompe);
comprobar(
  "ANTES: declarado 5.2 × 3.5 en aro 8.5 y el NT lo mediría ~8.3 × 5.5 → NO se envía",
  !revAntes.ok &&
    revAntes.id === "medida-distinta" &&
    revAntes.medidaDelNt?.anchoCm === 8.3 &&
    revAntes.medidaDelNt.altoCm === 5.6,
  revAntes.ok
    ? ""
    : `${revAntes.medidaDelNt?.anchoCm} × ${revAntes.medidaDelNt?.altoCm} · ${revAntes.que}`,
);
const despues = arteAlAroDeTrabajo(antes, rompe.aroCm);
const revDespues = revisarContornoParaElNt(despues, rompe);
comprobar(
  "DESPUÉS: el contorno reescalado al aro 8.5 mide 5.2 × 3.5 y cabe en 8.5 × 3.5",
  rompe.aroCm === 8.5 &&
    revDespues.ok &&
    revDespues.medidaDelNt.anchoCm === 5.2 &&
    revDespues.medidaDelNt.altoCm === 3.5,
  revDespues.ok
    ? `${cajaDe(despues.segmentos).ancho} × ${cajaDe(despues.segmentos).alto} px`
    : revDespues.que,
);

console.log("\n— 4 · Cambiar la talla que cambia el aro reescala el contorno —");

const forma = elipse(150, 100);
const enGrande = arteAlAroDeTrabajo(
  { aro: null, anchoCm: 6, altoCm: 4, vertices: forma, segmentos: [] },
  aroEn(1, "08011Y", "0M"),
);
const enChica = arteAlAroDeTrabajo(enGrande, aroEn(1, "08011Y", "0M", "CH"));
comprobar(
  "talla 0M: aro 11, 6 cm = 192 px",
  enGrande.aro === 11 && cajaDe(enGrande.segmentos).ancho === 192,
);
comprobar(
  "se agrega la CH: aro 8.5, los mismos 6 cm = 210 px",
  enChica.aro === 8.5 && cajaDe(enChica.segmentos).ancho === 210,
  `${cajaDe(enChica.segmentos).ancho} px`,
);
comprobar(
  "y en los dos el NT lee 6.0 × 4.0",
  [enGrande, enChica].every((a) => {
    const m = medidaQueLeeElNt(cajaDe(a.segmentos), a.aro!);
    return m.anchoCm === 6 && m.altoCm === 4;
  }),
);
comprobar(
  "el contorno viejo (aro 11) declarado en 8.5 sin reescalar lo detecta el invariante",
  !revisarContornoParaElNt({ ...enGrande, aro: 8.5 }, null).ok,
);

/* Lo mismo por el pedido: el plan toma TODAS las tallas del renglón. */
const eleccion = (arte: unknown): Eleccion =>
  ({
    modo: "imagen",
    arteDelCliente: true,
    logo: "data:x",
    logoNombre: "ARTE-CLIENTE",
    tamano: "chico",
    tipo: "Bordado",
    arte,
  }) as unknown as Eleccion;
const partida = (tallas: string[], clave: string, arte: unknown): Partida =>
  ({
    id: "p1",
    modelo: "BLUSA",
    renglones: tallas.map((talla) => ({
      sku: "BLUSACASUAL",
      talla,
      cantidad: 1,
      elecciones: { [clave]: eleccion(arte) },
    })),
  }) as unknown as Partida;
const medidaDe = (tipo: number) => (clave: string, talla: string) => filaDe(tipo, clave, talla);
const arteDelEstudio = { ...enGrande, claveTamano: "", confianza: 1, anchoPx: 300, altoPx: 200 };
const soloGrande = [partida(["0M", "2L"], "08011Y", arteDelEstudio)];
const conChica = [partida(["0M", "2L", "CH"], "08011Y", arteDelEstudio)];
const e0 = soloGrande[0]!.renglones[0]!.elecciones["08011Y"]!;
comprobar(
  "pedido con 0M y 2L: el plan manda el contorno en aro 11",
  arteParaElNt(soloGrande, e0, medidaDe(1)).arte?.aro === 11,
);
const planChica = arteParaElNt(conChica, e0, medidaDe(1)).arte;
comprobar(
  "se agrega una CH al pedido: el plan manda el contorno reescalado al aro 8.5",
  planChica?.aro === 8.5 && cajaDe(planChica.segmentos).ancho === 210,
);
comprobar(
  "los usos del logotipo llevan todas las tallas del renglón",
  usosDelLogoNuevo(conChica, "ARTE-CLIENTE::chico::Bordado", medidaDe(1))[0]?.tallas.join() ===
    "0M,2L,CH",
);
comprobar(
  "y ese pedido se puede enviar",
  contornosQueNoSeEnvian(conChica, medidaDe(1)).length === 0,
);

console.log("\n— 5 · Invariante roto → no se envía —");

/* EL PLAN NO CAMBIA MEDIDAS: lo firmado es lo enviado. Lo que no cabe se
 * corrige antes, en el borrador (`ajuste-al-aro-del-pedido.ts`, regla
 * `reglas-medida-que-cabe-en-el-aro.ts`); lo que llegue aquí sin caber, bloquea. */
const grande = { ...arteDelEstudio, anchoCm: 10, altoCm: 6 };
const pedidoGrande = [partida(["CH"], "08011Y", grande)];
const noCabe = contornosQueNoSeEnvian(pedidoGrande, medidaDe(1));
comprobar(
  "10 × 6 cm en una posición de aro 8.5 no se envía, y dice qué hacer",
  noCabe.length === 1 && /Tamaño e hilos/.test(noCabe[0]!.que) && /8\.5/.test(noCabe[0]!.que),
  noCabe[0]?.que ?? "",
);
const enElPlan = arteParaElNt(
  pedidoGrande,
  pedidoGrande[0]!.renglones[0]!.elecciones["08011Y"]!,
  medidaDe(1),
).arte;
comprobar(
  "y el plan no le cambia la medida: sigue 10 × 6",
  enElPlan?.anchoCm === 10 && enElPlan.altoCm === 6,
);
const esquinas = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
  { x: 0, y: 100 },
];
const cuadrado = arteAlAroDeTrabajo(
  { aro: null, anchoCm: 8.5, altoCm: 8.5, vertices: esquinas, segmentos: [] },
  8.5,
);
const revCuadrado = revisarContornoParaElNt(cuadrado, aroDeTrabajoDe([uso(1, "08011Y", ["CH"])]));
comprobar(
  "un cuadrado de 8.5 × 8.5 en aro 8.5: la caja cabe pero las esquinas salen del círculo (MME:530-538)",
  !revCuadrado.ok && revCuadrado.id === "no-cabe" && /aro redondo/.test(revCuadrado.que),
  revCuadrado.ok ? "" : revCuadrado.que,
);
comprobar(
  "en rectángulo libre (N) sólo se exige la caja, como el pedido del NT (MME:584-594)",
  revisarContornoParaElNt(
    arteAlAroDeTrabajo(
      { aro: null, anchoCm: 8.5, altoCm: 3.5, vertices: esquinas, segmentos: [] },
      8.5,
    ),
    rompe,
  ).ok,
);
comprobar(
  "un aro que no es del NT no se envía",
  !revisarContornoParaElNt({ aro: 9, anchoCm: 5, altoCm: 5, segmentos: cuadrado.segmentos }, null)
    .ok,
);

console.log("\n— Valores «S» que no son aro del catálogo —");

const caribe = aroDeTrabajoDe([uso(15, "0803Q6", ["28", "30"])]);
comprobar(
  "0803Q6 en Camisa Caribe (15), S/W ancho 9: no hay aro de trabajo y bloquea",
  caribe.aroCm === null &&
    caribe.fueraDeCatalogo.length === 2 &&
    caribe.bloqueo ===
      "El ERP tiene una medida que el punto de venta no acepta en esta posición (aro de 9 cm): avísale a Bordados.",
  caribe.bloqueo ?? "",
);
const pedidoCaribe = contornosQueNoSeEnvian(
  [partida(["28"], "0803Q6", { ...arteDelEstudio, anchoCm: 5, altoCm: 1.5 })],
  medidaDe(15),
);
comprobar(
  "y el pedido con esa posición no se envía",
  pedidoCaribe.length === 1 && /avísale a Bordados/.test(pedidoCaribe[0]!.que),
);
comprobar("no se redondea al aro vecino: nunca sale 8.5 ni 11 de un 9", caribe.limite === null);

console.log("\n— Tallas sin fila de medida (decisión pendiente de Diego) —");

const conHueco = [uso(1, "08011Y", ["CH", "9X"])];
const deja = aroDeTrabajoDe(conHueco, false);
comprobar(
  "BLOQUEAR_TALLA_SIN_MEDIDA = false: avisa, no bloquea, y el aro sale de las tallas con fila",
  deja.aroCm === 8.5 &&
    deja.bloqueo === null &&
    deja.aviso === "La talla 9X no tiene medida en el ERP para esta posición.",
  deja.aviso ?? "",
);
const frena = aroDeTrabajoDe(conHueco, true);
comprobar(
  "BLOQUEAR_TALLA_SIN_MEDIDA = true: bloquea con el mismo aviso",
  frena.bloqueo !== null && /La talla 9X no tiene medida en el ERP/.test(frena.bloqueo),
  frena.bloqueo ?? "",
);
comprobar("hoy la constante está en false (lo decide Diego)", BLOQUEAR_TALLA_SIN_MEDIDA === false);

console.log("\n— La tabla estática ya no decide el aro en producción —");

const fuente = (ruta: string) => readFileSync(ruta, "utf8");
const SIN_TABLA = [
  "src/lib/logo-imagen.ts",
  "src/components/flujo/paso3/camino-automatico.ts",
  "src/components/flujo/paso3/Logo.tsx",
  "src/lib/erp/plan-json.ts",
  "src/lib/erp/aro-de-trabajo.ts",
  "src/lib/erp/aro-del-pedido.ts",
];
const conTabla = SIN_TABLA.filter((f) =>
  /topeDeLaPosicionElegida|topePorClave|POSICIONES_BORDADO|aroMaximoDe/.test(
    fuente(f).replace(/\/\*[\s\S]*?\*\//g, ""),
  ),
);
comprobar(
  "ni el pipeline, ni el paso 3, ni el plan consultan POSICIONES_BORDADO para el aro",
  conTabla.length === 0,
  conTabla.join(", "),
);
comprobar(
  "`Logo.tsx` ya no pega la medida del ajuste encima del arte del pipeline",
  !/\.\.\.\(medida\?\.arte \?\? \{\}\)/.test(fuente("src/components/flujo/paso3/Logo.tsx")),
);
comprobar(
  "el plan pasa cada logotipo nuevo por `arteParaElNt` y el cierre por `contornosQueNoSeEnvian`",
  /arteParaElNt\(partidas, cruda\)/.test(fuente("src/lib/erp/plan-json.ts")) &&
    /contornosQueNoSeEnvian\(c\.partidas\)/.test(fuente("src/lib/cierre.ts")),
);

/* Para que no quede sin uso: la regla del NT sobre los puntos, directa. */
const l85 = limiteDeLaMedida(medidaNtDe(filaDe(1, "08011Y", "CH"))!);
comprobar(
  "un punto a 4.25 cm del centro cabe en el aro de 8.5 y a 4.3 no",
  contornoCabe(
    [
      { x: 4.25, y: 0 },
      { x: -4.25, y: 0 },
      { x: 0, y: 1 },
    ],
    l85,
  ).cabe &&
    !contornoCabe(
      [
        { x: 0, y: 4.3 },
        { x: 0, y: -4.2 },
        { x: 1, y: 0 },
      ],
      l85,
    ).cabe,
);

/* Una medida con más de un decimal se declara TRUNCADA (`cmDelErp`) y el
 * contorno tiene que medir eso mismo en el NT, no lo redondeado (2026-12-15). */
{
  const { cmDelErp } = await import("@/lib/alta-nt/armar");
  const cuadro = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
  const malas: string[] = [];
  for (const aro of [5.5, 8.5, 11, 13, 28])
    for (const cm of [3.98, 4.35, 5.05, 5.49, 7.77, 8.45]) {
      const seg = contornoAlAro(cuadro, { anchoCm: cm, altoCm: cm }, aro);
      const xs = seg.map((s) => s.LinIniX);
      const leido = medidaQueLeeElNt(
        { ancho: Math.max(...xs) - Math.min(...xs), alto: Math.max(...xs) - Math.min(...xs) },
        aro,
      );
      if (leido.anchoCm.toFixed(1) !== cmDelErp(cm)) malas.push(`${cm}@${aro}→${leido.anchoCm}`);
    }
  comprobar(
    "medida con dos decimales: el contorno mide lo que el alta declara (truncado)",
    malas.length === 0,
    malas.join(", "),
  );
}

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
