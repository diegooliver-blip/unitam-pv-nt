import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  AREA_MAXIMA_DEL_LIENZO,
  LADO_MINIMO_DEL_RECORTE,
  acotarCaja,
  arrastrarCaja,
  cajaDeLaTinta,
  medidaTrasRecorte,
  tamanoDeSalida,
} from "../../src/lib/recorte-del-logotipo";

/* 2026-11-30 · SÓLO RECORTAR (Diego: «no quiero que las personas puedan editar
 * la imagen en la plataforma, solo permíteles RECORTAR la imagen, y que
 * REALMENTE se guarde la imagen con el recorte que hizo el usuario»).
 *
 * Fija las reglas puras del recorte (caja, arrastre, mínimo, medida, tope del
 * lienzo) y, leyendo el código, que no vuelve ningún control de edición de
 * imagen al kiosko y que el recorte se escribe en todo lo de aguas abajo. */
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const leer = (r: string) => readFileSync(path.join(RAIZ, r), "utf8");
/** Sin comentarios: lo que cuenta es el código, no la historia que lo explica. */
const sinComentarios = (t: string) =>
  t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
let fallas = 0;
const ok = (q: string, b: boolean, d = "") => {
  console.log(`${b ? "  ok  " : " FALLA"}  ${q}${d ? " — " + d : ""}`);
  if (!b) fallas++;
};
const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/* ── Reglas puras ─────────────────────────────────────────────────────── */
ok("lado mínimo 32 px", LADO_MINIMO_DEL_RECORTE === 32);
ok(
  "acotar mete la caja en la imagen, en enteros",
  igual(acotarCaja({ x: -5.4, y: 190, ancho: 50.6, alto: 40 }, 300, 200), {
    x: 0,
    y: 160,
    ancho: 51,
    alto: 40,
  }),
);
ok(
  "acotar respeta el mínimo de 32 px",
  igual(acotarCaja({ x: 10, y: 10, ancho: 3, alto: 5 }, 300, 200), {
    x: 10,
    y: 10,
    ancho: 32,
    alto: 32,
  }),
);
const c0 = { x: 20, y: 24, ancho: 260, alto: 152 };
ok(
  "esquina no: mueve x0,y0 y deja fijo el lado opuesto",
  igual(arrastrarCaja(c0, "no", 60, 40, 300, 200), { x: 80, y: 64, ancho: 200, alto: 112 }),
);
ok(
  "lado e: sólo cambia el ancho",
  igual(arrastrarCaja(c0, "e", -50, 30, 300, 200), { x: 20, y: 24, ancho: 210, alto: 152 }),
);
ok(
  "lado s: sólo cambia el alto",
  igual(arrastrarCaja(c0, "s", 40, -20, 300, 200), { x: 20, y: 24, ancho: 260, alto: 132 }),
);
ok(
  "mover: la caja entera, sin salirse",
  igual(arrastrarCaja(c0, "mover", 500, -500, 300, 200), { x: 40, y: 0, ancho: 260, alto: 152 }),
);
ok(
  "no se puede achicar por debajo de 32 px arrastrando",
  arrastrarCaja(c0, "o", 1000, 0, 300, 200).ancho === 32,
);
/* La caja de la tinta: rectángulo navy 30..269 × 30..169 sobre blanco. */
const w = 300;
const h = 200;
const rgba = new Uint8ClampedArray(w * h * 4).fill(255);
for (let y = 30; y < 170; y++)
  for (let x = 30; x < 270; x++) {
    const i = (y * w + x) * 4;
    rgba[i] = 8;
    rgba[i + 1] = 29;
    rgba[i + 2] = 62;
  }
ok("la caja de la tinta propone el recorte inicial", igual(cajaDeLaTinta(rgba, w, h), c0));
ok(
  "sin tinta, toda la imagen",
  igual(cajaDeLaTinta(new Uint8ClampedArray(16 * 16 * 4).fill(255), 16, 16), {
    x: 0,
    y: 0,
    ancho: 16,
    alto: 16,
  }),
);
ok(
  "medida a la misma escala (lo recortado deja de medir)",
  igual(medidaTrasRecorte(9, 6, { ancho: 300, alto: 200 }, { ancho: 200, alto: 112 }), {
    anchoCm: 6,
    altoCm: 3.4,
  }),
);
ok(
  "sin medida, no se inventa",
  medidaTrasRecorte(null, 6, { ancho: 1, alto: 1 }, { ancho: 1, alto: 1 }) === null,
);
ok(
  "un recorte normal sale del tamaño exacto del rectángulo",
  igual(tamanoDeSalida(c0), { ancho: 260, alto: 152 }),
);
const grande = tamanoDeSalida({ x: 0, y: 0, ancho: 6000, alto: 4000 });
ok(
  "un recorte de 24 MP se reduce a ≤ 16 MP en proporción (iPad)",
  grande.ancho * grande.alto <= AREA_MAXIMA_DEL_LIENZO &&
    Math.abs(grande.ancho / grande.alto - 1.5) < 0.01,
  `${grande.ancho}×${grande.alto}`,
);

/* ── El kiosko sólo recorta ──────────────────────────────────────────── */
const arreglo = sinComentarios(leer("src/components/flujo/paso3/ArregloDelLogotipo.tsx"));
const editar = sinComentarios(leer("src/components/flujo/paso3/EditarLogotipo.tsx"));
const logo = leer("src/components/flujo/paso3/Logo.tsx");
const recorte = sinComentarios(leer("src/components/flujo/paso3/RecorteDelLogotipo.tsx"));
ok("arreglo-local.ts ya no existe", !existsSync(path.join(RAIZ, "src/lib/arreglo-local.ts")));
for (const [nombre, src] of [
  ["arreglo", arreglo],
  ["editar logotipo", editar],
  ["recorte", recorte],
] as const) {
  ok(
    `${nombre}: sin brillo/contraste/girar/voltear/quitar fondo/filtros`,
    !/brillo|contraste|girar|voltear|quitarFondoClaro|Quitar fondo blanco|brightness\(|contrast\(|saturat|rotate\(|type="range"/i.test(
      src,
    ),
  );
}
ok(
  "«Editar logotipo» ya no tiene «Recortar a mano»",
  !/Recortar a mano|MarcaTuLogotipo/.test(editar),
);
ok("el arreglo abre la única herramienta de recorte", /<RecorteDelLogotipo\b/.test(arreglo));
ok(
  "la herramienta: Restablecer, Aplicar recorte, cuadrícula de tercios y 8 asas",
  /Restablecer/.test(recorte) &&
    /Aplicar recorte/.test(recorte) &&
    /recorte__tercios/.test(recorte) &&
    /\["no", "n", "ne", "e", "se", "s", "so", "o"\]/.test(recorte),
);

/* ── Y se guarda de verdad, aguas abajo ──────────────────────────────── */
const cuerpo = /const guardarRecorte = async[\s\S]*?\n {2}};\n/.exec(logo)?.[0] ?? "";
ok("Logo.guardarRecorte existe", cuerpo.length > 0);
ok(
  "el recorte es la imagen de trabajo (fondoBase + logoNombre)",
  /fondoBase: r\.src/.test(cuerpo) && /logoNombre: nueva/.test(cuerpo),
);
ok(
  "se recorta siempre el respaldo intacto",
  /const respaldo = el\.arte\?\.sinRecortar \?\? actual/.test(cuerpo),
);
ok("la medida sigue la escala", /medidaTrasRecorte\(/.test(cuerpo));
ok(
  "el proceso (transformación, Diseño) lleva el recorte",
  /recortada: r\.src, recorte: nueva, conPuntada: null/.test(cuerpo),
);
ok(
  "la elección del arte de Diseño lleva el PNG recortado",
  /png: nueva/.test(cuerpo) && /setArteVectorial\(null\)/.test(cuerpo),
);
ok(
  "la vía HD no pisa un recorte",
  (logo.match(/if \(el\.arte\?\.recorteDelUsuario\) return;/g) ?? []).length >= 2,
);
ok(
  "un arte recortado no vuelve al pipeline al recargar",
  /el\.arte\?\.recorteDelUsuario \|\|\s*el\.mapaHilos/.test(logo),
);
ok(
  "el respaldo no viaja en pedido.json",
  /sinRecortar: _respaldo/.test(leer("src/lib/pdf/pedido-json.ts")),
);

console.log(fallas ? `\n${fallas} falla(s)` : "\nRecorte del logotipo: todo en orden");
process.exit(fallas ? 1 : 0);
