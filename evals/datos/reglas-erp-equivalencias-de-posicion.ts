import { readFileSync } from "node:fs";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { ELECCION_INICIAL, type Eleccion } from "@/lib/calculo";
import { posicionesDelMapa } from "@/lib/mapa-de-posiciones";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { POSICIONES_POR_TIPO } from "@/lib/erp/posiciones-por-tipo-prenda";
import {
  ErrorDeEquivalencias,
  NOMBRE_DE_REGION,
  indiceDesdeRegiones,
  parsearEquivalencias,
  type IndiceDelErp,
} from "@/lib/erp/equivalencias-de-posicion";
import {
  equivalenciasVigentes,
  resumenDeReplica,
  traducirBordadoAPrenda,
} from "@/lib/erp/replicar-por-equivalencia";

/* Equivalencias de posición por familia (MEJORAS-2026-10-14 §7): ninguna gorra
 * recibe una posición que no sea de gorra; cada clase tiene tabla o aviso; el
 * .md manda; un .md roto dice su línea. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const RUTA = "reglas/posiciones-por-familia.md";
const MD = readFileSync(RUTA, "utf8");

/* Índice COMPLETO desde pvuPosicionPrenda (erp-posiciones-por-tipo-prenda.json). */
const regiones = new Map<string, string[]>();
const claves = new Map<string, Set<string>>();
for (const p of POSICIONES_POR_TIPO) {
  const r = p.region != null ? NOMBRE_DE_REGION.get(p.region) : undefined;
  if (r) regiones.set(p.clase, [...new Set([...(regiones.get(p.clase) ?? []), r])]);
  const s = claves.get(p.clase) ?? new Set<string>();
  s.add(`${p.linea}${p.sublinea}${p.posicion}`);
  claves.set(p.clase, s);
}
const COMPLETO: IndiceDelErp = { regionesPorClase: regiones, clavesPorClase: claves };

/* 1. El .md del repo pasa contra los dos índices. */
let eq = equivalenciasVigentes();
comprobar("el .md del repo carga contra el índice de regiones (tablet)", true);
try {
  eq = parsearEquivalencias(MD, COMPLETO);
  comprobar("el .md del repo valida contra pvuPosicionPrenda (regiones y claves)", true);
} catch (e) {
  comprobar("el .md del repo valida contra pvuPosicionPrenda", false, String(e));
}
comprobar("el borrador se declara «por validar con Bordados»", eq.borrador);

/* 2. Cada clase del catálogo tiene tabla o aviso explícito. */
const clasesDelCatalogo = [...new Set(PRENDAS.map((p) => p.clase.trim().toUpperCase()))];
for (const c of clasesDelCatalogo) {
  const t = eq.clases[c];
  comprobar(
    `clase ${c}: equivalencias o aviso`,
    !!t && (Object.keys(t.filas).length > 0 || !!t.sinEquivalencias),
    t?.sinEquivalencias ?? "",
  );
}

/* 3. Ninguna gorra recibe una posición que no sea de gorra. */
const camisa = PRENDAS.find((p) => p.clase === "PT_CAMISA" && posicionesDelMapa(p.sku).length > 0)!;
const filaCamisa = (n: string) => posicionesDelMapa(camisa.sku).find((f) => f.nombre === n)!.clave;
const logo = (anchoCm: number, altoCm: number): Eleccion => ({
  ...ELECCION_INICIAL,
  logo: "data:image/png;base64,AA==",
  tipo: "1",
  arte: {
    aro: null,
    anchoCm,
    altoCm,
    vertices: [],
    segmentos: [],
    claveTamano: "X",
    confianza: 1,
    anchoPx: 1,
    altoPx: 1,
  },
});
const gorras = PRENDAS.filter((p) => p.sku.toUpperCase().startsWith("GO"));
/* 2026-12-04 · PRE-01: una tarjeta por artículo vigente de IV00101 (antes 13). */
comprobar("27 SKU de gorra en el catálogo", gorras.length === 27, String(gorras.length));
const clavesGorra = claves.get("PT_GORRA")!;
const juegos: [string, Record<string, Eleccion>][] = [
  ["pecho izquierdo", { [filaCamisa("Pecho izquierdo")]: logo(7, 5) }],
  [
    "pecho izquierdo + espalda",
    { [filaCamisa("Pecho izquierdo")]: logo(7, 5), [filaCamisa("Espalda")]: logo(25, 20) },
  ],
  [
    "pecho izquierdo + manga",
    { [filaCamisa("Pecho izquierdo")]: logo(7, 5), [filaCamisa("Manga derecha")]: logo(7, 5) },
  ],
  ["logo de 30 cm al pecho", { [filaCamisa("Pecho izquierdo")]: logo(30, 20) }],
];
const resultados = [];
for (const [nombre, juego] of juegos) {
  let malas = 0;
  let aplica = 0;
  for (const g of gorras) {
    const r = traducirBordadoAPrenda(
      juego,
      camisa.sku,
      { id: g.sku, modelo: g.sku, tallas: g.tallas },
      eq,
    );
    resultados.push(r);
    if (r.estado === "aplica") {
      aplica += 1;
      const propias = new Set(
        posicionesDeLaPrenda(g.sku).posiciones.map((p) => `${p.linea}${p.sublinea}${p.clave}`),
      );
      for (const k of Object.keys(r.elecciones))
        if (!clavesGorra.has(k) || !propias.has(k)) malas += 1;
    } else if (!r.motivo.trim()) malas += 1;
  }
  comprobar(
    `${nombre}: ninguna gorra con posición ajena, y la que no aplica dice por qué`,
    malas === 0,
    `${aplica} aplican`,
  );
}
const r0 = traducirBordadoAPrenda(
  juegos[0]![1],
  camisa.sku,
  { id: "g", modelo: "GOCSTP0A2801U", tallas: ["UN"] },
  eq,
);
comprobar(
  "pecho izquierdo de camisa → gorra: frente lado izquierdo 0803M1",
  r0.estado === "aplica" && Object.keys(r0.elecciones)[0] === "0803M1",
  JSON.stringify(r0.estado === "aplica" ? r0.traducciones : r0.motivo),
);
const rManga = traducirBordadoAPrenda(
  juegos[2]![1],
  camisa.sku,
  { id: "g", modelo: "GOCSTP0A2801U", tallas: ["UN"] },
  eq,
);
comprobar(
  "manga a gorra: para revisar, nunca a ciegas",
  rManga.estado === "revisar" && /manga/i.test(rManga.motivo),
  rManga.estado === "revisar" ? rManga.motivo : "",
);
const rSin = traducirBordadoAPrenda(
  juegos[0]![1],
  camisa.sku,
  { id: "g", modelo: "GOCSSR0A2845U", tallas: ["UN"] },
  eq,
);
comprobar(
  "gorra sin posiciones en el ERP: para revisar",
  rSin.estado === "revisar",
  rSin.estado === "revisar" ? rSin.motivo : "",
);
const rGrande = traducirBordadoAPrenda(
  juegos[3]![1],
  camisa.sku,
  { id: "g", modelo: "GOCSTP0A2801U", tallas: ["UN"] },
  eq,
);
comprobar(
  "logo de 30 cm: propone el tamaño del ERP que cabe (o queda para revisar)",
  (rGrande.estado === "aplica" &&
    rGrande.ajustes.length === 1 &&
    Math.max(rGrande.ajustes[0]!.propuesto.anchoCm, rGrande.ajustes[0]!.propuesto.altoCm) < 30) ||
    rGrande.estado === "revisar",
  JSON.stringify(rGrande.estado === "aplica" ? rGrande.ajustes : rGrande.motivo),
);
const calzado = PRENDAS.find((p) => p.clase === "PT_CALZADO")!;
const rCal = traducirBordadoAPrenda(
  juegos[0]![1],
  camisa.sku,
  { id: "c", modelo: calzado.sku, tallas: calzado.tallas },
  eq,
);
comprobar(
  "calzado: el aviso del .md viaja como motivo",
  rCal.estado === "revisar" && /calzado/i.test(rCal.motivo),
);

/* 4. El resumen antes de aplicar. */
const res = resumenDeReplica([r0, rGrande, rManga]);
comprobar(
  "resumen «Se aplicará en N prendas · M ajustes de tamaño · K para revisar»",
  /^Se aplicará en \d+ prendas? · \d+ ajustes? de tamaño · \d+ para revisar$/.test(res.texto) &&
    res.revisar >= 1,
  res.texto,
);

/* 5. Cambiar el .md cambia el resultado, sin tocar código. */
const otro = parsearEquivalencias(
  MD.replace(
    "| Pecho izquierdo | Frente izquierdo; Lado izquierdo | 0803M1 |",
    "| Pecho izquierdo | Frente derecho | 0803M2 |",
  ),
  COMPLETO,
);
const r1 = traducirBordadoAPrenda(
  juegos[0]![1],
  camisa.sku,
  { id: "g", modelo: "GOCSTP0A2801U", tallas: ["UN"] },
  otro,
);
comprobar(
  "con el .md de prueba, pecho izquierdo va a 0803M2",
  r1.estado === "aplica" && Object.keys(r1.elecciones)[0] === "0803M2",
);
const sinGorra = parsearEquivalencias(
  MD.replace(/## PT_GORRA[\s\S]*?(?=## PT_BATA)/, ""),
  COMPLETO,
);
const r2 = traducirBordadoAPrenda(
  juegos[0]![1],
  camisa.sku,
  { id: "g", modelo: "GOCSTP0A2801U", tallas: ["UN"] },
  sinGorra,
);
comprobar(
  "sin la tabla de gorra, la gorra queda para revisar",
  r2.estado === "revisar" && /PT_GORRA/.test(r2.motivo),
);

/* 6. Un .md roto dice su línea. */
function lineaDelError(texto: string, indice: IndiceDelErp = COMPLETO): number | null {
  try {
    parsearEquivalencias(texto, indice);
    return null;
  } catch (e) {
    return e instanceof ErrorDeEquivalencias ? e.linea : -1;
  }
}
const lineas = MD.split("\n");
const iGorra = lineas.findIndex((l) => l.startsWith("| Pecho izquierdo | Frente izquierdo"));
const roto = (sustituta: string) => lineas.map((l, i) => (i === iGorra ? sustituta : l)).join("\n");
comprobar(
  "fila con 3 columnas → error en su línea",
  lineaDelError(roto("| Pecho izquierdo | Frente izquierdo | 0803M1")) === iGorra + 1,
);
comprobar(
  "región que no existe en el ERP → error en su línea",
  lineaDelError(roto("| Pecho izquierdo | Manga izquierda | | |")) === iGorra + 1,
);
comprobar(
  "clave que no existe en el ERP → error en su línea",
  lineaDelError(roto("| Pecho izquierdo | Frente izquierdo | 0803ZZ | |")) === iGorra + 1,
);
comprobar(
  "origen que no es fila del estudio → error en su línea",
  lineaDelError(roto("| Ombligo | Frente | | |")) === iGorra + 1,
);
comprobar(
  "sin destino ni nota → error en su línea",
  lineaDelError(roto("| Pecho izquierdo | — | | |")) === iGorra + 1,
);
comprobar(
  "el mensaje dice «línea N»",
  (() => {
    try {
      parsearEquivalencias(roto("| x |"), COMPLETO);
      return false;
    } catch (e) {
      return String(e).includes(`línea ${iGorra + 1}`);
    }
  })(),
);
comprobar(
  "el índice ligero también rechaza una región ajena",
  lineaDelError(roto("| Pecho izquierdo | Manga izquierda | | |"), indiceDesdeRegiones()) ===
    iGorra + 1,
);

console.log(fallas === 0 ? "\nTodo en verde." : `\n${fallas} falla(s).`);
process.exit(fallas === 0 ? 0 : 1);
