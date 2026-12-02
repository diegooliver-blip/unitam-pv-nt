/* AVISOS DE PRENDA (v44 P7, propuesta de Roberto, Diego 2026-11-30).
 *
 * 1. Geometría por propiedades: logos dentro, fuera, tocando el borde y
 *    girados, generados con semilla fija (mulberry32, SEMILLA). SAT y recorte
 *    tienen que dar lo mismo en convexos; el recorte manda en cóncavos.
 * 2. Casos del motor con FIXTURES (el JSON real no trae ni un doblez):
 *    C1 doblez REAL en la espalda → la plantilla de Roberto letra por letra.
 *    C3 el mismo doblez, logo lejos → sin aviso.
 *    C4 doblez PROPUESTO → aviso ligero «sin validar», no detiene.
 *    C5 cierre REAL → impide, con alternativas y medida máxima.
 *    C6 cola única: deduplica y ordena impide > costo > importante > informativo.
 *    C7 confirmación → la línea de observaciones del pedido PV.
 *
 *   npm run datos:probar:avisos-prenda */
import {
  ALTO_POR_ANCHO,
  areaDeInterseccion,
  esConvexo,
  rectanguloGirado,
  sat,
  seEncima,
  type Punto,
} from "@/lib/avisos-prenda/geometria";
import {
  avisosDeLaPrenda,
  caracteristicasDeObstaculos,
  CARACTERISTICAS_REGISTRADAS,
  medidaMaximaSinChoque,
  PLANTILLA_CANONICA_ROBERTO,
  TIPOS_DE_CARACTERISTICA,
  tiposQueLaPosicionPisa,
  type Caracteristica,
  type EntradaDeAvisos,
  type PosicionDelLogo,
} from "@/lib/avisos-prenda/motor";
import {
  armarCola,
  deAvisosDePrenda,
  deBloqueoDeMedida,
  deDigitalizaciones,
  deFaltaExistencia,
  deRecodificacion,
  deSinVerificar,
  estadoDeLaCola,
} from "@/lib/avisos-prenda/cola";
import {
  lineaDeObservacion,
  lineasParaElCliente,
  observacionesDeAvisos,
  TOPE_LINEA_DE_AVISO,
} from "@/lib/avisos-prenda/registro";
import { bloqueoPorMedida } from "@/lib/limite-de-medida";
import { FRANJA_ALTO_POR_ANCHO } from "@/lib/escena-de-prenda";
import { PCT_POR_CM_FRENTE } from "@/lib/mapa-de-posiciones";
import type { Digitalizacion } from "@/lib/digitalizacion";
import erpPosiciones from "@/../datos-reales/derivados/erp-posiciones-por-prenda.json";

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

/* ── 0. DATOS REALES ────────────────────────────────────────────────────── */
console.log("\n0 · datos reales");
comprobar("el marco del motor es el de la escena (4/3)", ALTO_POR_ANCHO === FRANJA_ALTO_POR_ANCHO);
comprobar(
  "la colección real no trae ninguna característica REAL sin fuente",
  CARACTERISTICAS_REGISTRADAS.every((c) => c.estado !== "REAL" || !!c.fuente),
);
comprobar(
  "ningún doblez REAL en el JSON real (no hay fuente de dobleces)",
  !CARACTERISTICAS_REGISTRADAS.some((c) => c.tipo === "doblez" && c.estado === "REAL"),
);
comprobar("catálogo cerrado: 17 tipos", TIPOS_DE_CARACTERISTICA.length === 17);
const sev = Object.fromEntries(TIPOS_DE_CARACTERISTICA.map((t) => [t.id, t.severidadPorOmision]));
comprobar(
  "severidad por omisión como la dictó Diego",
  [
    "doblez",
    "pliegue",
    "tablon",
    "costura-union",
    "canesu",
    "costura-central",
    "costura-hombro",
  ].every((t) => sev[t] === "importante") &&
    ["bolsa", "etiqueta", "ojillos", "cinta-reflejante"].every((t) => sev[t] === "informativo") &&
    ["cierre", "botonadura"].every((t) => sev[t] === "impide"),
);
const textos = (erpPosiciones as unknown as { textos: string[] }).textos;
comprobar(
  "ERP textos[170] «SELLAR BOLSA» pisa la bolsa a propósito",
  tiposQueLaPosicionPisa(textos[170]).includes("bolsa"),
  textos[170],
);
comprobar(
  "ERP textos[206] «QUEDARA SOBRE LA COSTURA D ELA BATA» pisa costura y canesú",
  (() => {
    const t = tiposQueLaPosicionPisa(textos[206]);
    return t.includes("costura-union") && t.includes("canesu");
  })(),
  textos[206],
);
comprobar(
  "ERP textos[1111] «1CM ABAJO DE LA CINTA» NO la pisa",
  !tiposQueLaPosicionPisa(textos[1111]).includes("cinta-reflejante"),
  textos[1111],
);

/* ── 1. GEOMETRÍA POR PROPIEDADES ───────────────────────────────────────── */
const SEMILLA = 20261130;
function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const azar = mulberry32(SEMILLA);
const entre = (a: number, b: number) => a + (b - a) * azar();
/** Convexo al azar: n puntos sobre una elipse con ángulos ordenados. */
function convexoAlAzar(): Punto[] {
  const cx = entre(0.2, 0.8);
  const cy = entre(0.2, 1.1);
  const rx = entre(0.03, 0.25);
  const ry = entre(0.03, 0.25);
  const n = 3 + Math.floor(azar() * 6);
  const angs = Array.from({ length: n }, () => entre(0, Math.PI * 2)).sort((a, b) => a - b);
  return angs.map((t) => [cx + rx * Math.cos(t), cy + ry * Math.sin(t)] as Punto);
}
const N = 2000;
console.log(`\n1 · geometría (semilla ${SEMILLA}, ${N} casos por propiedad)`);

let dentro = 0;
let fuera = 0;
let coinciden = 0;
let comparables = 0;
let invariantes = 0;
let monotonos = 0;
for (let i = 0; i < N; i++) {
  const pol = convexoAlAzar();
  if (!esConvexo(pol)) continue;
  // Centroide de vértices: siempre interior en un convexo.
  const c: Punto = [
    pol.reduce((s, p) => s + p[0], 0) / pol.length,
    pol.reduce((s, p) => s + p[1], 0) / pol.length,
  ];
  const giro = entre(-90, 90);
  const chico = rectanguloGirado(c[0], c[1], 0.002, 0.002, giro);
  if (seEncima(chico, pol) && areaDeInterseccion(chico, pol) > 0) dentro++;

  // Fuera: más allá de la caja del polígono más la diagonal del logo.
  const maxX = Math.max(...pol.map((p) => p[0]));
  const lejos = rectanguloGirado(maxX + 0.2, c[1], 0.1, 0.1, giro);
  if (!seEncima(lejos, pol) && areaDeInterseccion(lejos, pol) === 0) fuera++;

  // SAT == recorte (girado, posición al azar) cuando no es un roce.
  const r = rectanguloGirado(entre(0, 1), entre(0, 1.33), entre(0.01, 0.3), entre(0.01, 0.3), giro);
  const s = sat(r, pol);
  if (Math.abs(s.penetracion) > 1e-6) {
    comparables++;
    if (s.choca === areaDeInterseccion(r, pol) > 1e-12) coinciden++;
  }

  // Girar TODO alrededor de un punto no cambia el resultado.
  const t = (entre(0, 360) * Math.PI) / 180;
  const rot = (p: Punto): Punto => [
    0.5 + (p[0] - 0.5) * Math.cos(t) - (p[1] - 0.5) * Math.sin(t),
    0.5 + (p[0] - 0.5) * Math.sin(t) + (p[1] - 0.5) * Math.cos(t),
  ];
  if (Math.abs(s.penetracion) <= 1e-6 || seEncima(r.map(rot), pol.map(rot)) === s.choca)
    invariantes++;

  // Crecer desde el mismo centro nunca des-choca.
  const cx = entre(0, 1);
  const cy = entre(0, 1.33);
  const a = rectanguloGirado(cx, cy, 0.05, 0.04, giro);
  const b = rectanguloGirado(cx, cy, 0.1, 0.08, giro);
  if (!seEncima(a, pol) || seEncima(b, pol)) monotonos++;
}
comprobar(`logo dentro del polígono choca (${dentro}/${N})`, dentro === N);
comprobar(`logo fuera no choca (${fuera}/${N})`, fuera === N);
comprobar(
  `SAT y recorte coinciden en convexos girados (${coinciden}/${comparables})`,
  comparables > N * 0.9 && coinciden === comparables,
);
comprobar(`invariante a girar la escena (${invariantes}/${N})`, invariantes === N);
comprobar(`crecer no des-choca (${monotonos}/${N})`, monotonos === N);

// Tocando el borde: rectángulos que comparten un lado o un vértice.
let toques = 0;
for (let i = 0; i < N; i++) {
  const x0 = entre(0, 0.5);
  const y0 = entre(0, 0.8);
  const w = entre(0.02, 0.3);
  const h = entre(0.02, 0.3);
  const pol: Punto[] = [
    [x0, y0],
    [x0 + w, y0],
    [x0 + w, y0 + h],
    [x0, y0 + h],
  ];
  const lw = entre(0.01, 0.2);
  const lh = entre(0.01, 0.2);
  const lado = Math.floor(azar() * 3);
  const r =
    lado === 0
      ? rectanguloGirado(x0 + w + lw / 2, y0 + entre(0, h), lw, lh) // a la derecha, lado común
      : lado === 1
        ? rectanguloGirado(x0 + entre(0, w), y0 - lh / 2, lw, lh) // arriba, lado común
        : rectanguloGirado(x0 + w + lw / 2, y0 + h + lh / 2, lw, lh); // esquina con esquina
  const concavo: Punto[] = [...pol.slice(0, 3), [x0 + w / 2, y0 + h / 2], pol[3]!];
  if (!seEncima(r, pol) && !(areaDeInterseccion(r, concavo) > 1e-12)) toques++;
}
comprobar(`tocar el borde no es chocar (${toques}/${N})`, toques === N);

// Cóncavo: una L. El logo en la muesca no la toca aunque toque su envolvente.
const ele: Punto[] = [
  [0.1, 0.1],
  [0.5, 0.1],
  [0.5, 0.2],
  [0.2, 0.2],
  [0.2, 0.5],
  [0.1, 0.5],
];
const enLaMuesca = rectanguloGirado(0.35, 0.35, 0.1, 0.1, 30);
comprobar("cóncavo: la L no es convexa", !esConvexo(ele));
comprobar("cóncavo: el logo en la muesca no choca", !seEncima(enLaMuesca, ele));
comprobar(
  "cóncavo: SAT sobre la envolvente SÍ chocaría (por eso se recorta)",
  sat(enLaMuesca, [
    [0.1, 0.1],
    [0.5, 0.1],
    [0.5, 0.2],
    [0.2, 0.5],
    [0.1, 0.5],
  ]).choca,
);
comprobar(
  "cóncavo: sobre el brazo sí choca",
  seEncima(rectanguloGirado(0.15, 0.4, 0.05, 0.05, 45), ele),
);

/* ── 2. EL MOTOR CON FIXTURES ───────────────────────────────────────────── */
const SKU = "PLCSTPCJ6316C";
const ESCALA = { pctPorCm: PCT_POR_CM_FRENTE, estimada: false };
const doblezEspalda = (estado: Caracteristica["estado"]): Caracteristica => ({
  id: "fx-doblez-espalda",
  modelo: SKU.slice(0, 10),
  tipo: "doblez",
  vista: "Espalda",
  poligono: [
    [0.25, 0.28],
    [0.75, 0.28],
    [0.75, 0.3],
    [0.25, 0.3],
  ],
  estado,
  quien: "fixture de prueba",
  cuando: "2026-11-30",
  ...(estado === "REAL" ? { fuente: "fixture: no es dato real" } : {}),
});
const espaldaCentrada: PosicionDelLogo = {
  clave: "0801QZ",
  nombre: "Espalda centrada",
  vista: "Espalda",
  region: "espalda",
  u: 0.5,
  v: 0.3,
};
const espaldaBaja: PosicionDelLogo = {
  ...espaldaCentrada,
  clave: "08014L",
  nombre: "Espalda baja",
  v: 0.55,
};
const base = (extra: Partial<EntradaDeAvisos> = {}): EntradaDeAvisos => ({
  sku: SKU,
  talla: "0M",
  posicion: espaldaCentrada,
  logo: { anchoCm: 10, altoCm: 8 },
  escala: ESCALA,
  caracteristicas: [doblezEspalda("REAL")],
  ...extra,
});

console.log("\n2 · motor");
const c1 = avisosDeLaPrenda(base({ otrasPosiciones: [espaldaBaja] }));
const a1 = c1.avisos[0];
comprobar("C1 doblez REAL en espalda centrada → un aviso", c1.avisos.length === 1);
comprobar(
  "C1 severidad importante y pide confirmación",
  a1?.severidad === "importante" && a1.requiereConfirmacion && !a1.bloquea,
);
comprobar(
  "C1 mensaje = plantilla canónica de Roberto, letra por letra",
  a1?.mensaje === PLANTILLA_CANONICA_ROBERTO,
  a1?.mensaje,
);
comprobar(
  "C1 texto exacto del P7",
  a1?.mensaje ===
    "AVISO: Debes mencionarle al cliente que esta prenda cuenta con un doblez en la parte de la espalda, por lo que el bordado quedaría sobrepuesto al doblez de la prenda.",
);
comprobar("C1 trae la línea para el cliente", !!a1?.lineaCliente, a1?.lineaCliente ?? "");
comprobar(
  "C1 alternativa: la espalda baja no choca",
  a1?.alternativas.posiciones.some((p) => p.clave === "08014L") === true,
);
comprobar(
  "C1 zona: polígono y rectángulo del logo en 0–1",
  !!a1?.zona.poligono && a1.zona.logo?.length === 4,
);

const c3 = avisosDeLaPrenda(base({ posicion: espaldaBaja }));
comprobar("C3 mismo doblez, logo en la espalda baja → sin aviso", c3.avisos.length === 0);
const c3b = avisosDeLaPrenda(
  base({ posicion: { ...espaldaCentrada, vista: "Frente", region: "pecho" } }),
);
comprobar("C3 mismo punto en otra vista → sin aviso", c3b.avisos.length === 0);
const c3c = avisosDeLaPrenda(base({ sku: "BACSCC0D0304D" }));
comprobar("C3 otro modelo → sin aviso", c3c.avisos.length === 0);

const c4 = avisosDeLaPrenda(base({ caracteristicas: [doblezEspalda("PROPUESTO")] }));
const a4 = c4.avisos[0];
comprobar(
  "C4 PROPUESTO → aviso ligero: informativo, no bloquea, no pide confirmación",
  a4?.severidad === "informativo" && !a4.bloquea && !a4.requiereConfirmacion && !a4.validado,
);
comprobar(
  "C4 dice «sin validar» y no va al cliente",
  /^Sin validar/.test(a4?.mensaje ?? "") && a4?.lineaCliente === null,
);
comprobar(
  "C4b PENDIENTE no avisa y se declara",
  (() => {
    const r = avisosDeLaPrenda(
      base({ caracteristicas: [{ ...doblezEspalda("PENDIENTE"), poligono: null }] }),
    );
    return r.avisos.length === 0 && r.notas.some((n) => /PENDIENTES/.test(n));
  })(),
);

const cierre: Caracteristica = {
  id: "fx-cierre-frente",
  modelo: SKU,
  tipo: "cierre",
  vista: "Frente",
  poligono: [
    [0.485, 0.2],
    [0.515, 0.2],
    [0.515, 0.95],
    [0.485, 0.95],
  ],
  estado: "REAL",
  quien: "fixture de prueba",
  cuando: "2026-11-30",
  fuente: "fixture: no es dato real",
};
const frenteCentro: PosicionDelLogo = {
  clave: "0801A1",
  nombre: "Frente centrado",
  vista: "Frente",
  region: "pecho",
  u: 0.5,
  v: 0.4,
};
const pechoIzq: PosicionDelLogo = {
  clave: "08032U",
  nombre: "Pecho izquierdo",
  vista: "Frente",
  region: "pecho",
  u: 0.65,
  v: 0.3,
  maxCm: 13,
};
const cercaDelCierre: PosicionDelLogo = {
  clave: "0803XX",
  nombre: "Junto al cierre",
  vista: "Frente",
  region: "pecho",
  u: 0.44,
  v: 0.4,
};
const c5 = avisosDeLaPrenda(
  base({
    caracteristicas: [cierre],
    posicion: frenteCentro,
    otrasPosiciones: [pechoIzq, cercaDelCierre],
  }),
);
const a5 = c5.avisos[0];
comprobar(
  "C5 cierre REAL bajo el logo → impide y bloquea",
  a5?.severidad === "impide" && a5.bloquea,
);
comprobar(
  "C5 alternativa: pecho izquierdo sí, junto al cierre no",
  (() => {
    const k = a5?.alternativas.posiciones.map((p) => p.clave) ?? [];
    return k.includes("08032U") && !k.includes("0803XX");
  })(),
);
comprobar(
  "C5 centrado sobre el cierre no hay medida que libre",
  a5?.alternativas.medidaMaxima === null,
);
const c5b = avisosDeLaPrenda(base({ caracteristicas: [cierre], posicion: cercaDelCierre }));
const m5 = c5b.avisos[0]?.alternativas.medidaMaxima;
comprobar("C5 junto al cierre: hay medida máxima", !!m5, JSON.stringify(m5));
if (m5) {
  const libre = avisosDeLaPrenda(
    base({ caracteristicas: [cierre], posicion: cercaDelCierre, logo: m5 }),
  );
  const pasa = avisosDeLaPrenda(
    base({
      caracteristicas: [cierre],
      posicion: cercaDelCierre,
      logo: { anchoCm: m5.anchoCm + 0.2, altoCm: m5.altoCm + 0.16 },
    }),
  );
  comprobar(`C5 a ${m5.anchoCm}×${m5.altoCm} cm ya no choca`, libre.avisos.length === 0);
  comprobar("C5 2 mm más y vuelve a chocar", pasa.avisos.length === 1);
  comprobar(
    "C5 la medida máxima respeta el margen de 0.5 cm",
    medidaMaximaSinChoque(cierre, cercaDelCierre, { anchoCm: 10, altoCm: 8 }, ESCALA, 0)!.anchoCm >
      m5.anchoCm,
  );
}
const c5c = avisosDeLaPrenda(
  base({
    caracteristicas: [cierre],
    posicion: frenteCentro,
    escala: { ...ESCALA, estimada: true },
  }),
);
comprobar(
  "C5 con escala ESTIMADA no bloquea: pide confirmación",
  c5c.avisos[0]?.severidad === "impide" &&
    !c5c.avisos[0].bloquea &&
    c5c.avisos[0].requiereConfirmacion,
);
comprobar(
  "C5 girado 90°: el logo de 10×2 cm atraviesa el cierre en un caso y no en el otro",
  (() => {
    const p = { ...frenteCentro, u: 0.43 };
    const plano = avisosDeLaPrenda(
      base({ caracteristicas: [cierre], posicion: p, logo: { anchoCm: 10, altoCm: 2 } }),
    );
    const girado = avisosDeLaPrenda(
      base({
        caracteristicas: [cierre],
        posicion: { ...p, giroGrados: 90 },
        logo: { anchoCm: 10, altoCm: 2 },
      }),
    );
    return plano.avisos.length === 1 && girado.avisos.length === 0;
  })(),
);

comprobar(
  "sin escala: no se inventa el choque, se declara PENDIENTE",
  (() => {
    const r = avisosDeLaPrenda(base({ escala: null }));
    return (
      r.avisos.length === 0 && r.sinEscala && r.notas.some((n) => /PENDIENTE: sin escala/.test(n))
    );
  })(),
);
comprobar(
  "tallas: el doblez de la 3L no avisa en 0M",
  avisosDeLaPrenda(base({ caracteristicas: [{ ...doblezEspalda("REAL"), tallas: ["3L"] }] })).avisos
    .length === 0,
);
comprobar(
  "regla por región completa (tablón en toda la espalda) avisa sin escala",
  (() => {
    const r = avisosDeLaPrenda(
      base({
        escala: null,
        caracteristicas: [
          {
            ...doblezEspalda("REAL"),
            id: "fx-tablon",
            tipo: "tablon",
            poligono: null,
            region: "espalda",
          },
        ],
        posicion: espaldaBaja,
      }),
    );
    return r.avisos.length === 1 && r.avisos[0]!.mensaje.includes("un tablón");
  })(),
);
comprobar(
  "la posición del ERP que SELLA la bolsa no avisa la bolsa",
  (() => {
    const bolsa: Caracteristica = {
      ...cierre,
      id: "fx-bolsa",
      tipo: "bolsa",
      poligono: [
        [0.6, 0.25],
        [0.75, 0.25],
        [0.75, 0.38],
        [0.6, 0.38],
      ],
    };
    const sin = avisosDeLaPrenda(base({ caracteristicas: [bolsa], posicion: pechoIzq }));
    const sella = avisosDeLaPrenda(
      base({ caracteristicas: [bolsa], posicion: { ...pechoIzq, especificacion: textos[170] } }),
    );
    return (
      sin.avisos.length === 1 &&
      sin.avisos[0]!.severidad === "informativo" &&
      sella.avisos.length === 0
    );
  })(),
);
comprobar(
  "obstáculos de la calibración → PROPUESTO, sólo aviso ligero",
  (() => {
    const cs = caracteristicasDeObstaculos(SKU, "Frente", [
      { tipo: "cierre", x0: 48.5, y0: 22, x1: 51.5, y1: 96 },
    ]);
    const r = avisosDeLaPrenda(base({ caracteristicas: cs, posicion: frenteCentro }));
    return (
      cs[0]!.estado === "PROPUESTO" &&
      r.avisos.length === 1 &&
      !r.avisos[0]!.bloquea &&
      r.avisos[0]!.severidad === "informativo"
    );
  })(),
);

/* ── 3. LA COLA ─────────────────────────────────────────────────────────── */
console.log("\n3 · cola");
const dig = (id: string, estado: Digitalizacion["estado"], motivo: string) =>
  ({ id, estado, motivo, monto: estado === "cobro" ? 350 : null }) as unknown as Digitalizacion;
const medida = bloqueoPorMedida({ cm: 28, maximosCm: [13], donde: "pecho izquierdo" });
const cola = armarCola(
  deAvisosDePrenda(c4.avisos, SKU), // informativo
  deDigitalizaciones([
    dig("L1|BORDADO|M", "cobro", "Logotipo nuevo"),
    dig("L2|BORDADO|G", "por-confirmar", "Cambio de tamaño"),
  ]),
  deAvisosDePrenda(c1.avisos, SKU), // importante
  deAvisosDePrenda(c1.avisos, SKU), // duplicado: otra talla de la partida
  deBloqueoDeMedida(medida, "08032U"), // impide
  deRecodificacion(
    "Cambiaste la escala de L9: se registra como NUEVA RECODIFICACIÓN, sin costo (la recodificación es gratis siempre).",
    "L9",
  ),
  deFaltaExistencia([{ partida: 1, talla: "0M", pedido: 12, hay: 7, porTienda: false }]),
  deSinVerificar(2),
  deSinVerificar(2), // duplicado
);
const orden = cola.map((a) => a.severidad);
const rango = { impide: 0, costo: 1, importante: 2, informativo: 3 } as const;
comprobar(
  "C6 ordenada impide > costo > importante > informativo",
  orden.every((s, i) => i === 0 || rango[orden[i - 1]!] <= rango[s]),
  orden.join(","),
);
comprobar(
  "C6 sin duplicados (9 listas, 7 avisos: el doblez PROPUESTO y el REAL son el mismo id)",
  cola.length === 7 && new Set(cola.map((a) => a.llave)).size === 7,
  String(cola.length),
);
comprobar(
  "C6 los dos primeros detienen (medida y existencia)",
  cola[0]!.bloquea && cola[1]!.bloquea,
);
comprobar(
  "C6 la medida reutiliza el texto de limite-de-medida",
  cola.some((a) => a.mensaje === "Mide 28 cm; en pecho izquierdo caben hasta 13 cm."),
);
comprobar(
  "C6 un duplicado más severo gana y no afloja la confirmación",
  (() => {
    const leve = {
      ...deAvisosDePrenda(c1.avisos)[0]!,
      severidad: "informativo" as const,
      requiereConfirmacion: true,
    };
    const fuerte = { ...leve, severidad: "impide" as const, requiereConfirmacion: false };
    const r = armarCola([leve], [fuerte]);
    return r.length === 1 && r[0]!.severidad === "impide" && r[0]!.requiereConfirmacion;
  })(),
);

/* ── 4. EL REGISTRO ─────────────────────────────────────────────────────── */
console.log("\n4 · registro");
const soloPrenda = armarCola(deAvisosDePrenda(c1.avisos, SKU));
const antes = estadoDeLaCola(soloPrenda, []);
comprobar(
  "C7 sin confirmar no se puede continuar",
  !antes.puedeContinuar && antes.porConfirmar.length === 1,
);
const conf = {
  avisoId: soloPrenda[0]!.id,
  quien: "MOSTRADOR 3",
  cuando: "2026-11-30T16:05:41.000Z",
};
comprobar(
  "C7 confirmado se puede continuar",
  estadoDeLaCola(soloPrenda, [conf.avisoId]).puedeContinuar,
);
const linea = lineaDeObservacion(soloPrenda[0]!, conf);
comprobar(
  "C7 la línea de observaciones",
  linea ===
    `Aviso al cliente ${SKU} 0801QZ: Se le informó que la prenda tiene un doblez en la espalda y que el bordado queda sobrepuesto al doblez. Informó MOSTRADOR 3, 2026-11-30 16:05.`,
  linea,
);
const obs = observacionesDeAvisos([
  { aviso: soloPrenda[0]!, confirmacion: conf },
  { aviso: soloPrenda[0]!, confirmacion: conf }, // repetida
  { aviso: soloPrenda[0]!, confirmacion: { ...conf, avisoId: "otro" } }, // no es de este aviso
]);
comprobar("C7 sin repetir y sin confirmaciones ajenas", obs.length === 1 && obs[0] === linea);

const largo = {
  ...soloPrenda[0]!,
  id: "largo",
  lineaCliente: "Se le informó que el bordado queda sobre una costura gruesa. ".repeat(10),
};
const lLarga = lineaDeObservacion(largo, { ...conf, avisoId: "largo" });
comprobar(
  "C8 línea larga: cabe en el tope y se recorta con «…» sin perder quién/cuándo",
  lLarga.length <= TOPE_LINEA_DE_AVISO &&
    lLarga.includes("…") &&
    lLarga.endsWith("Informó MOSTRADOR 3, 2026-11-30 16:05."),
  `${lLarga.length}: ${lLarga}`,
);
comprobar("C8 línea corta: sin «…»", !linea.includes("…") && linea.length <= TOPE_LINEA_DE_AVISO);
const pdf = lineasParaElCliente([
  { aviso: soloPrenda[0]!, confirmacion: conf },
  { aviso: soloPrenda[0]!, confirmacion: conf },
]);
comprobar(
  "C9 PDF: una línea para el cliente por aviso, sin quién/cuándo",
  pdf.length === 1 && !pdf[0]!.includes("Informó") && pdf[0]!.length > 0,
  pdf.join(" | "),
);

console.log(`\n${pasan} ok · ${fallas} falla(s).`);
console.log(fallas === 0 ? "Todo en orden.\n" : "");
process.exit(fallas === 0 ? 0 : 1);
