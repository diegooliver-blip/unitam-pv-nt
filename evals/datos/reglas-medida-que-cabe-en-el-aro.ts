import { ajustarLogotipo, buscarPosicion, esFallo } from "@/lib/ajuste-logo";
import { ajustarALaMaxima } from "@/lib/ajuste-a-la-maxima";
import {
  aroDeTrabajoDe,
  arteAlAroDeTrabajo,
  revisarContornoParaElNt,
} from "@/lib/erp/aro-de-trabajo";
import { medidaDelCatalogo, type MedidaDeTalla } from "@/lib/erp/medida-de-la-posicion";
import { PRINCIPALES_POR_TIPO, ZONAS_PRINCIPALES } from "@/lib/erp/principales-por-tipo.generado";
import { TIPO_DE_PRENDA_DE_SKU10 } from "@/lib/erp/tipo-de-prenda-por-sku.generado";
import { ajustesAlBastidor, maximoEnElAro, medidaSugerida } from "@/lib/medida-libre";
import { arteParaElNt, contornosQueNoSeEnvian } from "@/lib/erp/aro-del-pedido";
import { ajustesAlAroDelPedido, conAjustesAlAro } from "@/lib/ajuste-al-aro-del-pedido";
import { esAroDelNt, limiteDeLaMedida, medidaNtDe } from "@/lib/erp/aro-del-nt";
import type { Eleccion, Partida } from "@/lib/calculo";
import verdad from "@/lib/erp/aro-del-nt.verdad.json";

/* LO QUE EL ESTUDIO OFRECE NUNCA BLOQUEA EN EL CIERRE.
 *
 * Verificación en pantalla del 2026-12-14 (e2e v116): el estudio proponía por
 * omisión 8.4 × 8.4 en un aro de 8.5 y 9.1 × 9.1 en uno de 11 —sólo miraba la
 * caja— y el cierre, que revisa cada punto contra el círculo como el NT
 * (MME:530-538), lo rechazaba en 13 de 23 pedidos.
 *
 * Aquí se recorre la cadena PURA del estudio: la medida al máximo al subir el
 * arte (`ajustarLogotipo` con `alMaximo`, lo que hace `medidaAlMaximo`), el
 * ajuste solo al colocarlo (`ajustarALaMaxima`, Editor.tsx), el tope del menú
 * (`maximoEnElAro`) y la sugerida (`medidaSugerida`); y cada resultado se pasa
 * por la revisión del cierre (`revisarContornoParaElNt`). 0 bloqueos. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

type P = { x: number; y: number };
const CONTORNOS: { nombre: string; prop: number; forma: P[] }[] = [
  {
    nombre: "cuadrado lleno",
    prop: 1,
    forma: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ],
  },
  {
    nombre: "2:1 lleno",
    prop: 2,
    forma: [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 2, y: 1 },
      { x: 0, y: 1 },
    ],
  },
  {
    nombre: "1:2 lleno",
    prop: 0.5,
    forma: [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 2 },
      { x: 0, y: 2 },
    ],
  },
  {
    nombre: "círculo",
    prop: 1,
    forma: Array.from({ length: 24 }, (_, i) => ({
      x: Math.cos((2 * Math.PI * i) / 24),
      y: Math.sin((2 * Math.PI * i) / 24),
    })),
  },
  {
    nombre: "triángulo",
    prop: 1.5,
    forma: [
      { x: 0, y: 1 },
      { x: 1.5, y: 1 },
      { x: 0.75, y: 0 },
    ],
  },
];

/** ¿El cierre deja pasar esta medida con este contorno en estas tallas? */
function elCierre(
  medida: { anchoCm: number; altoCm: number },
  forma: readonly P[],
  clave: string,
  tallas: readonly string[],
  medidaEnTalla: (t: string) => MedidaDeTalla | null,
) {
  const trabajo = aroDeTrabajoDe([{ clave, tallas, medidaEnTalla }]);
  if (trabajo.bloqueo || trabajo.aroCm == null) return { omitido: true as const };
  const arte = arteAlAroDeTrabajo(
    { aro: null, ...medida, vertices: forma, segmentos: [] },
    trabajo.aroCm,
  );
  const rev = revisarContornoParaElNt(arte, trabajo);
  return {
    omitido: false as const,
    aro: trabajo.aroCm,
    ok: rev.ok,
    leeLoDeclarado:
      rev.medidaDelNt?.anchoCm === medida.anchoCm && rev.medidaDelNt.altoCm === medida.altoCm,
    que: rev.ok ? "" : rev.que,
  };
}

/** La cadena del estudio para un contorno en una posición y sus tallas. */
function loQueOfreceElEstudio(
  c: (typeof CONTORNOS)[number],
  clave: string,
  modelo: string,
  tallas: readonly string[],
  medidaEnTalla: (t: string) => MedidaDeTalla | null,
  /** Dónde se subió el arte (la medida inicial sale de ahí). */
  claveDeSubida: string,
) {
  const out: { cual: string; medida: { anchoCm: number; altoCm: number } }[] = [];
  /* 1 · Al subir: `medidaAlMaximo` → `ajustarLogotipo({ alMaximo: true })`. */
  const r = ajustarLogotipo({
    anchoCm: 10 * c.prop,
    altoCm: 10,
    posicion: claveDeSubida,
    talla: tallas[0]!,
    modelo,
    tipo: 1,
    lista: "MENUDEO" as never,
    alMaximo: true,
  });
  if (!esFallo(r)) {
    /* 2 · Al colocarlo: el ajuste solo del Editor. */
    const inicial = { anchoCm: r.final.anchoCm, altoCm: r.final.altoCm };
    const aj = ajustarALaMaxima({ ...inicial, forma: c.forma }, tallas.map(medidaEnTalla));
    out.push({
      cual: "omisión",
      medida: aj ? { anchoCm: aj.anchoCm, altoCm: aj.altoCm } : inicial,
    });
  }
  /* 3 · El tope del menú de tamaño / medida libre / rueda. */
  const tope = maximoEnElAro(c.prop, tallas, medidaEnTalla, c.forma);
  if (tope) out.push({ cual: "máxima", medida: { anchoCm: tope.anchoCm, altoCm: tope.altoCm } });
  /* 4 · La sugerida de las tarjetas (sin contorno: caja llena). */
  const sug = medidaSugerida("grande", c.prop, "Bordado", tallas, medidaEnTalla);
  if (sug) out.push({ cual: "sugerida", medida: { anchoCm: sug.anchoCm, altoCm: sug.altoCm } });
  return out;
}

console.log("\n— Las posiciones principales de cada tipo de prenda —");

const modeloDelTipo = new Map<number, string[]>();
for (const [sku, tipo] of Object.entries(TIPO_DE_PRENDA_DE_SKU10))
  modeloDelTipo.set(tipo, [...(modeloDelTipo.get(tipo) ?? []), sku]);

let casos = 0;
let omitidos = 0;
const bloqueos: string[] = [];
const noLeeIgual: string[] = [];
const tiposProbados = new Set<number>();
const tiposSinModelo: number[] = [];
for (const [tipoTxt, def] of Object.entries(PRINCIPALES_POR_TIPO)) {
  const tipo = Number(tipoTxt);
  const claves = ZONAS_PRINCIPALES.map((z) => def.zonas[z]).flatMap((z) =>
    z.clave ? [z.clave] : [],
  );
  /* Un modelo real del tipo que tenga esas posiciones en la copia del ERP. */
  const modelo = (modeloDelTipo.get(tipo) ?? []).find((m) =>
    claves.some((k) => buscarPosicion(k, m)?.genericos.includes(m)),
  );
  if (!modelo) {
    tiposSinModelo.push(tipo);
    continue;
  }
  const subida = claves[0]!;
  for (const clave of claves) {
    const pos = buscarPosicion(clave, modelo);
    if (!pos?.genericos.includes(modelo)) continue;
    const todas = Object.keys(pos.medidas);
    if (todas.length === 0) continue;
    const tres = [...new Set([todas[0]!, todas[Math.floor(todas.length / 2)]!, todas.at(-1)!])];
    const medidaEnTalla = (t: string) => medidaDelCatalogo(clave, t, modelo);
    for (const tallas of [...tres.map((t) => [t]), tres]) {
      for (const c of CONTORNOS) {
        for (const o of loQueOfreceElEstudio(c, clave, modelo, tallas, medidaEnTalla, subida)) {
          const r = elCierre(o.medida, c.forma, clave, tallas, medidaEnTalla);
          if (r.omitido) {
            omitidos += 1;
            continue;
          }
          casos += 1;
          tiposProbados.add(tipo);
          const quien = `tipo ${tipo} ${modelo} ${clave} [${tallas.join(",")}] ${c.nombre} ${o.cual} ${o.medida.anchoCm}×${o.medida.altoCm} aro ${r.aro}`;
          if (!r.ok) bloqueos.push(`${quien}: ${r.que}`);
          else if (!r.leeLoDeclarado) noLeeIgual.push(quien);
        }
      }
    }
  }
}
const tiposDelErp = Object.keys(PRINCIPALES_POR_TIPO).length;
comprobar(
  `${casos} propuestas del estudio (omisión, máxima y sugerida; 5 contornos; talla chica, media, grande y las tres juntas) pasan la revisión del cierre: 0 bloqueos`,
  casos > 1000 && bloqueos.length === 0,
  bloqueos.length ? `${bloqueos.length} bloqueos · ${bloqueos.slice(0, 3).join(" | ")}` : "",
);
comprobar(
  "y en todas el NT lee exactamente lo declarado",
  noLeeIgual.length === 0,
  noLeeIgual.slice(0, 3).join(" | "),
);
comprobar(
  `cubre ${tiposProbados.size} de ${tiposDelErp} tipos de prenda con un modelo real`,
  tiposProbados.size >= Math.min(40, tiposDelErp - tiposSinModelo.length),
  `sin modelo con posiciones en la copia: ${tiposSinModelo.join(", ") || "ninguno"} · ${omitidos} propuestas omitidas (posición con aro fuera de catálogo: ahí bloquea «avísale a Bordados»)`,
);

console.log("\n— Los casos exactos de la verificación en pantalla —");

type Muestra = [
  number,
  string,
  string,
  string,
  string | null,
  number | null,
  number | null,
  number | null,
];
const muestra = verdad.muestra as unknown as Muestra[];
const delErp = (tipo: number, clave: string) => (t: string) => {
  const r = muestra.find((x) => x[0] === tipo && x[1] === clave && x[2] === t);
  return r ? { cDiametro: r[3], vDiametro: r[4], ancho: r[5], alto: r[6], diametro: r[7] } : null;
};
const aro = (d: number) => (): MedidaDeTalla => ({
  cDiametro: "S",
  vDiametro: "",
  ancho: null,
  alto: null,
  diametro: d,
});
const [CUADRADO, DOS_A_UNO, , CIRCULO] = CONTORNOS as [
  (typeof CONTORNOS)[number],
  (typeof CONTORNOS)[number],
  (typeof CONTORNOS)[number],
  (typeof CONTORNOS)[number],
];
function caso(
  que: string,
  c: (typeof CONTORNOS)[number],
  clave: string,
  tallas: string[],
  medidaEnTalla: (t: string) => MedidaDeTalla | null,
  inicial: { anchoCm: number; altoCm: number },
  esperado: { anchoCm: number; altoCm: number },
) {
  const aj = ajustarALaMaxima({ ...inicial, forma: c.forma }, tallas.map(medidaEnTalla));
  const omision = aj ? { anchoCm: aj.anchoCm, altoCm: aj.altoCm } : inicial;
  const tope = maximoEnElAro(c.prop, tallas, medidaEnTalla, c.forma);
  const r = elCierre(omision, c.forma, clave, tallas, medidaEnTalla);
  comprobar(
    `${que}: ${inicial.anchoCm} × ${inicial.altoCm} → ${esperado.anchoCm} × ${esperado.altoCm}, y el cierre lo acepta`,
    /* La omisión conserva la proporción de la medida que traía (10.9 ÷ 5.4 no
     * es 2 exacto): puede quedar un décimo abajo de la máxima, nunca arriba. */
    omision.anchoCm === esperado.anchoCm &&
      esperado.altoCm - omision.altoCm >= 0 &&
      esperado.altoCm - omision.altoCm <= 0.1 + 1e-9 &&
      tope?.anchoCm === esperado.anchoCm &&
      tope.altoCm === esperado.altoCm &&
      !r.omitido &&
      r.ok &&
      r.leeLoDeclarado,
    `omisión ${omision.anchoCm}×${omision.altoCm} · máxima ${tope?.anchoCm}×${tope?.altoCm}${r.omitido || r.ok ? "" : ` · ${r.que}`}`,
  );
}
const de13 = { anchoCm: 9.1, altoCm: 9.1 };
caso(
  "Blusa Casual 08011Y CH (aro 8.5), cuadrado",
  CUADRADO,
  "08011Y",
  ["CH"],
  delErp(1, "08011Y"),
  de13,
  { anchoCm: 6, altoCm: 6 },
);
caso(
  "Blusa Casual 08011Y XL (aro 11), cuadrado",
  CUADRADO,
  "08011Y",
  ["XL"],
  delErp(1, "08011Y"),
  de13,
  { anchoCm: 7.7, altoCm: 7.7 },
);
caso(
  "Blusa Casual 08011Y CH + XL (manda 8.5)",
  CUADRADO,
  "08011Y",
  ["CH", "XL"],
  delErp(1, "08011Y"),
  de13,
  { anchoCm: 6, altoCm: 6 },
);
caso(
  "Polo Caballero 08014C CH (aro 11), cuadrado",
  CUADRADO,
  "08014C",
  ["CH"],
  delErp(7, "08014C"),
  de13,
  { anchoCm: 7.7, altoCm: 7.7 },
);
caso(
  "Polo Dama 08014C CH (aro 8.5), cuadrado",
  CUADRADO,
  "08014C",
  ["CH"],
  delErp(5, "08014C"),
  de13,
  { anchoCm: 6, altoCm: 6 },
);
caso("Polo PLCSCPPJ6201C manga (aro 11), cuadrado", CUADRADO, "0803B2", ["CH"], aro(11), de13, {
  anchoCm: 7.7,
  altoCm: 7.7,
});
caso(
  "Polo PLCSCPPJ6201C manga (aro 11), 2:1",
  DOS_A_UNO,
  "0803B2",
  ["CH"],
  aro(11),
  { anchoCm: 10.9, altoCm: 5.4 },
  { anchoCm: 9.8, altoCm: 4.9 },
);
caso("Polo pecho (aro 13), cuadrado: se queda", CUADRADO, "0803A0", ["CH"], aro(13), de13, de13);
caso(
  "Camisa CACSMC0A2203C pecho (aro 13), 2:1",
  DOS_A_UNO,
  "0803O0",
  ["40"],
  aro(13),
  { anchoCm: 12, altoCm: 6 },
  { anchoCm: 11.6, altoCm: 5.8 },
);

const redondo = maximoEnElAro(1, ["CH"], aro(8.5), CIRCULO.forma);
comprobar(
  "con el contorno REAL: un logotipo redondo en aro 8.5 llega a 8.4 × 8.4 (el cuadrado lleno, a 6.0; 8.5 justo son 298 px y el aro mide 297.5)",
  redondo?.anchoCm === 8.4 &&
    redondo.altoCm === 8.4 &&
    elCierre({ anchoCm: 8.4, altoCm: 8.4 }, CIRCULO.forma, "X", ["CH"], aro(8.5)).ok === true,
  `${redondo?.anchoCm} × ${redondo?.altoCm}`,
);

console.log("\n— El ajuste global del BORRADOR: lo firmado es lo enviado —");

/* v116b: camisa CACSMC0A2203C talla 40, pecho izquierdo 0803O0, 2:1 lleno, con
 * 12 × 6 guardado como SUGERIDA y veredicto «cabe» del ERP vivo. Se recorre el
 * camino del pedido con la copia del ERP: una pasada de
 * `ajustesAlAroDelPedido` (lo que corre `AjusteAlBastidor.tsx`), luego el plan
 * (`arteParaElNt`) y el cierre (`contornosQueNoSeEnvian`). */
const eleccionCon = (
  anchoCm: number,
  altoCm: number,
  forma: readonly P[],
  mas: Record<string, unknown> = {},
  masArte: Record<string, unknown> = {},
): Eleccion =>
  ({
    modo: "imagen",
    arteDelCliente: true,
    logo: "data:x",
    logoNombre: "ARTE-CLIENTE",
    tamano: "chico",
    tipo: "Bordado",
    arte: {
      aro: 13,
      anchoCm,
      altoCm,
      vertices: forma,
      segmentos: [],
      claveTamano: "",
      confianza: 1,
      anchoPx: 200,
      altoPx: 100,
      medidaFijada: true,
      medidaSugerida: true,
      ...masArte,
    },
    ...mas,
  }) as unknown as Eleccion;
const pedidoCon = (sku: string, talla: string, clave: string, e: Eleccion): Partida[] => [
  {
    id: "p1",
    modelo: sku.slice(0, 10),
    renglones: [{ sku, talla, cantidad: 1, elecciones: { [clave]: e } }],
  } as unknown as Partida,
];
const SI = () => true;
const medidaDelBorrador = (ps: readonly Partida[], clave: string) => {
  const a = ps[0]!.renglones[0]!.elecciones[clave]!.arte!;
  return `${a.anchoCm}×${a.altoCm}`;
};
/** Una pasada del ajuste global y lo que dicen después el plan y el cierre. */
function pasada(pedido: Partida[], clave: string) {
  const ajustes = ajustesAlAroDelPedido(pedido, SI);
  const despues = conAjustesAlAro(pedido, ajustes);
  const e = despues[0]!.renglones[0]!.elecciones[clave]!;
  const plan = arteParaElNt(despues, e).arte;
  return {
    ajustes,
    despues,
    bloqueos: contornosQueNoSeEnvian(despues),
    planIgual: plan?.anchoCm === e.arte?.anchoCm && plan?.altoCm === e.arte?.altoCm,
    segunda: ajustesAlAroDelPedido(despues, SI).length,
  };
}
{
  const guardadoVivo = {
    bastidor: {
      anchoCm: 12,
      altoCm: 6,
      tallas: ["40"],
      cabe: true,
      origen: "vivo",
      maximo: null,
      que: null,
    },
  };
  const pedido = pedidoCon(
    "CACSMC0A2203C",
    "40",
    "0803O0",
    eleccionCon(12, 6, DOS_A_UNO.forma, guardadoVivo),
  );
  comprobar(
    "LA CAUSA: con el veredicto «cabe» guardado del ERP vivo, el ajuste de siempre (`ajustesAlBastidor`) no lo ve",
    ajustesAlBastidor(pedido, SI).length === 0 && contornosQueNoSeEnvian(pedido).length === 1,
  );
  const r = pasada(pedido, "0803O0");
  comprobar(
    "CACSMC0A2203C talla 40 · 0803O0 · 2:1 lleno en 12 × 6 → el borrador queda en 11.6 × 5.8, con su aviso",
    medidaDelBorrador(r.despues, "0803O0") === "11.6×5.8" &&
      r.ajustes[0]?.aviso ===
        "Ajusté el logotipo de pecho izquierdo de 12 × 6 a 11.6 × 5.8 cm para caber en el aro de 13 cm.",
    `${medidaDelBorrador(r.despues, "0803O0")} · ${r.ajustes[0]?.aviso}`,
  );
  comprobar("(a) el cierre no bloquea", r.bloqueos.length === 0);
  comprobar("(b) el plan envía la medida del borrador, sin cambiarla", r.planIgual);
  comprobar("(d) la segunda pasada no cambia nada", r.segunda === 0);

  /* (c) La medida ESCRITA A MANO que quedó en rojo no se baja sola. */
  const aMano = pedidoCon(
    "CACSMC0A2203C",
    "40",
    "0803O0",
    eleccionCon(
      12,
      6,
      DOS_A_UNO.forma,
      { medidaFueraDeLimite: "No se puede poner 6×12 cm en este bastidor" },
      { medidaSugerida: false },
    ),
  );
  const rc = pasada(aMano, "0803O0");
  comprobar(
    "(c) la medida escrita a mano en rojo no se toca y el cierre la bloquea",
    rc.ajustes.length === 0 &&
      medidaDelBorrador(rc.despues, "0803O0") === "12×6" &&
      rc.bloqueos.length === 1,
  );
  const delErp = pedidoCon(
    "CACSMC0A2203C",
    "40",
    "0803O0",
    eleccionCon(12, 6, DOS_A_UNO.forma, {}, { medidaDelErp: { anchoCm: 12, altoCm: 6 } }),
  );
  comprobar(
    "(c) ni la medida registrada en el ERP, ni la que `puedeCambiar` niega",
    ajustesAlAroDelPedido(delErp, SI).length === 0 &&
      ajustesAlAroDelPedido(pedido, () => false).length === 0,
  );
  comprobar(
    "el plan NUNCA cambia la medida, ni cuando no cabe: 12 × 6 sale 12 × 6 (y el cierre bloquea)",
    (() => {
      const e = aMano[0]!.renglones[0]!.elecciones["0803O0"]!;
      const a = arteParaElNt(aMano, e).arte;
      return a?.anchoCm === 12 && a.altoCm === 6;
    })(),
  );
}

/* Todas las posiciones de BOLSA y de pecho de camisas y blusas de la copia:
 * la medida «de caja» más grande (lo que el estudio dejaba antes), guardada
 * tal cual, tras UNA pasada del ajuste global. */
let deBolsa = 0;
let ajustados = 0;
const malA: string[] = [];
const malB: string[] = [];
const malD: string[] = [];
for (const [sku, tipo] of Object.entries(TIPO_DE_PRENDA_DE_SKU10)) {
  const def = PRINCIPALES_POR_TIPO[tipo];
  if (!def || !/CAMISA|BLUSA/i.test(def.clase)) continue;
  const claves = [
    ...ZONAS_PRINCIPALES.map((z) => def.zonas[z]).flatMap((z) => (z.clave ? [z.clave] : [])),
    ...def.secundarias,
  ];
  for (const clave of claves) {
    const pos = buscarPosicion(clave, sku);
    if (!pos?.genericos.includes(sku) || !/BOLSA|PECHO|LADO (IZQ|DER)/i.test(pos.descripcion))
      continue;
    const tallas = Object.keys(pos.medidas);
    for (const talla of [...new Set([tallas[0], tallas.at(-1)])].filter(Boolean) as string[]) {
      const fila = medidaDelCatalogo(clave, talla, sku);
      const lim = fila ? limiteDeLaMedida(medidaNtDe(fila)!) : null;
      if (!lim || !esAroDelNt(lim.aroCm)) continue;
      for (const c of [CUADRADO, DOS_A_UNO]) {
        /* La más grande que cabe POR LA CAJA con esa proporción. */
        const alto = Math.floor(Math.min(lim.altoMaxCm, lim.anchoMaxCm / c.prop) * 10) / 10;
        const e = eleccionCon(Math.floor(alto * c.prop * 10) / 10, alto, c.forma);
        const r = pasada(pedidoCon(`${sku}03C`, talla, clave, e), clave);
        deBolsa += 1;
        if (r.ajustes.length) ajustados += 1;
        const quien = `${sku} ${clave} ${talla} ${c.nombre}`;
        if (r.bloqueos.length) malA.push(`${quien}: ${r.bloqueos[0]!.que}`);
        if (!r.planIgual) malB.push(quien);
        if (r.segunda) malD.push(quien);
      }
    }
  }
}
comprobar(
  `(a) ${deBolsa} pedidos de pecho y bolsa de camisas y blusas guardados con la medida «de caja» (${ajustados} ajustados en el borrador): 0 bloqueos en el cierre`,
  deBolsa > 100 && ajustados > 0 && malA.length === 0,
  `${malA.length} bloqueos · ${malA.slice(0, 3).join(" | ")}`,
);
comprobar(
  "(b) en todos, el plan envía la medida del borrador",
  malB.length === 0,
  malB.slice(0, 3).join(" | "),
);
comprobar(
  "(d) en todos, la segunda pasada no cambia nada",
  malD.length === 0,
  malD.slice(0, 3).join(" | "),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
