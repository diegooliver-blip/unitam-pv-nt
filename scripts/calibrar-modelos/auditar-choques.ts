/* AUDITORÍA DE CHOQUES DEL LOGOTIPO POR OMISIÓN (Diego, 2026-11-30: «a todo se le ponga el
 * logotipo exactamente en donde debe de ir, no sobre una bolsa de camisa, no sobre un cuello, no
 * empalmado con nada»).
 *
 * Por cada modelo con foto × posición de LOGOTIPO que ofrece el estudio: la caja del logotipo
 * tal como la dibuja la escena (`escenaDeLasVistas`, la misma que el estudio, la hoja y el PDF)
 * al tamaño por omisión (el más grande que existe en la posición, DEFINIDO 2026-11-25) y con el
 * arte cuadrado (el peor caso de alto), contra:
 *   (a) las cajas de obstáculos de esa foto (`medidasDeLaVista(sku, vista).obstaculos`);
 *   (b) la silueta (tela de la foto, `tela.ts`): fracción de la caja fuera de la prenda;
 *   (c) el cuello: de frente, las hojas del cuello medidas; de espalda, el cuello de atrás.
 *
 *   npx tsx scripts/calibrar-modelos/auditar-choques.ts            reporte por familia
 *   npx tsx scripts/calibrar-modelos/auditar-choques.ts --todas    también las secundarias
 *   npx tsx scripts/calibrar-modelos/auditar-choques.ts --json f   guarda el detalle */
import { writeFileSync } from "node:fs";
import { PRENDAS } from "@/lib/catalogo-oficial";
import { FOTOS } from "@/lib/fotos";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { clavesPrincipalesDelTipo, varianteDe } from "@/lib/posicion-principal";
import { medidasDeLaVista, modeloDeLaFoto } from "@/lib/calibracion-por-modelo";
import { puntoPorClave } from "@/lib/calibracion/punto-por-clave";
import { escenaDeLasVistas, VISTAS_DE_LA_ESCENA } from "@/lib/escena-de-prenda";
import type { VistaDeLaPrenda } from "@/lib/mapa-de-posiciones";
import { rectanguloGirado, sat, type Punto } from "@/lib/avisos-prenda/geometria";
import { cajasQueNoSePisan, cuelloDeLaVista } from "@/lib/obstaculos-de-la-prenda";
import { telaDe, type Tela } from "./tela";

const ARCHIVO: Record<VistaDeLaPrenda, string> = {
  Frente: "frente",
  Espalda: "espalda",
  "Lateral derecho": "lado-der",
  "Lateral izquierdo": "lado-izq",
};

export const FAMILIA: Record<string, string> = {
  CA: "camisas",
  BL: "blusas",
  PL: "playeras y polos",
  OV: "overoles",
  FI: "filipinas (restaurante)",
  CS: "casacas (restaurante)",
  JC: "chaquetas chef (restaurante)",
  BA: "batas (hospital, restaurante, hotel)",
  JQ: "quirúrgicos",
  CH: "chamarras",
  SU: "sudaderas",
  CL: "chalecos",
  GO: "gorras",
};

/** Un choque medido. `tipo` = obstáculo, «fuera» (silueta) o «cuello». */
export type Choque = { tipo: string; cuanto: number };
export type Caso = {
  modelo: string;
  sku: string;
  clave: string;
  descripcion: string;
  principal: boolean;
  zona: string;
  vista: VistaDeLaPrenda;
  foto: string;
  caja: { cx: number; cy: number; ancho: number; alto: number; giro: number };
  cm: number;
  parte: string;
  obstaculosMedidos: boolean;
  choques: Choque[];
};

/** Penetración mínima (en % del ancho de la foto) para contar un choque: ~0.4 cm. */
export const TOLERANCIA_PCT = 0.5;
/** Fracción de la caja que puede quedar fuera de la tela (orillas antialias, sombras). */
export const FUERA_TOLERADO = 0.04;

/** Las 4 esquinas del logotipo en el espacio isótropo (% del ANCHO en x y en y). */
function rectDe(c: Caso["caja"]): Punto[] {
  return rectanguloGirado(c.cx, c.cy * (4 / 3), c.ancho, c.alto * (4 / 3), c.giro);
}
const cajaIso = (x0: number, y0: number, x1: number, y1: number): Punto[] => [
  [x0, y0 * (4 / 3)],
  [x1, y0 * (4 / 3)],
  [x1, y1 * (4 / 3)],
  [x0, y1 * (4 / 3)],
];

/** La zona del cuello en la foto (caja en % de la caja 3:4) o null si no se midió. */
export const cuelloDeLaFoto = (sku: string, vista: VistaDeLaPrenda) =>
  cuelloDeLaVista(medidasDeLaVista(sku, vista), vista);

function fueraDeLaTela(tela: Tela, rect: Punto[]): number {
  /* Rejilla 9×9 dentro del rectángulo girado. */
  let fuera = 0;
  let n = 0;
  const [a, b, , d] = rect as [Punto, Punto, Punto, Punto];
  for (let i = 0; i <= 8; i++)
    for (let j = 0; j <= 8; j++) {
      const u = i / 8;
      const v = j / 8;
      const x = a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v;
      const yIso = a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v;
      n += 1;
      if (!tela.es(x, yIso / (4 / 3))) fuera += 1;
    }
  return fuera / n;
}

const telas = new Map<string, Promise<Tela>>();
const telaCache = (foto: string) => {
  let t = telas.get(foto);
  if (!t) telas.set(foto, (t = telaDe(foto)));
  return t;
};

/** Un SKU vendible por modelo con foto (el primero del catálogo). */
export function skusConFoto(
  tallaMayor = false,
): { modelo: string; sku: string; talla: string | null }[] {
  const out = new Map<string, { modelo: string; sku: string; talla: string | null }>();
  for (const p of PRENDAS) {
    const modelo = p.foto || p.sku.slice(0, 13);
    if (!FOTOS[modelo] || out.has(modelo)) continue;
    if (modeloDeLaFoto(p.sku) !== modelo) continue;
    const t = p.tallas ?? [];
    out.set(modelo, {
      modelo,
      sku: p.sku,
      talla: (tallaMayor ? t[t.length - 1] : t[Math.floor(t.length / 2)]) ?? null,
    });
  }
  return [...out.values()];
}

export async function auditar(
  opciones: {
    todas?: boolean;
    modelos?: readonly string[];
    /** alto / ancho del logotipo (1 = cuadrado, el peor caso; 0.5 = horizontal típico). */
    proporcion?: number;
    tallaMayor?: boolean;
  } = {},
) {
  const casos: Caso[] = [];
  for (const { modelo, sku, talla } of skusConFoto(opciones.tallaMayor)) {
    if (opciones.modelos && !opciones.modelos.includes(modelo)) continue;
    if (modelo.startsWith("GO")) continue; // gorra: técnica propia, sin cajas de cuerpo
    const principales = clavesPrincipalesDelTipo(sku);
    const vistas = new Set(FOTOS[modelo]!.vistas.map(([v]) => v));
    const posiciones = posicionesDeLaPrenda(sku, { soloBordado: true }).posiciones;
    const vistas4 = new Set<string>();
    for (const p of posiciones) {
      const clave = `${p.linea}${p.sublinea}${p.clave}`;
      if (vistas4.has(clave)) continue;
      vistas4.add(clave);
      const principal = principales.has(clave);
      if (!principal && !opciones.todas) continue;
      if (
        varianteDe({ clave, descripcion: p.descripcion, especificacion: p.especificacion }) !== null
      )
        continue;
      const esc = escenaDeLasVistas({
        sku,
        modelo: sku,
        talla,
        bordados: [{ tipo: "logo", clave, proporcion: opciones.proporcion ?? 1, tamano: "grande" }],
      });
      let item = null as null | (typeof esc)["Frente"]["items"][number];
      for (const v of VISTAS_DE_LA_ESCENA)
        item ??= esc[v].items.find((i) => i.clave === clave) ?? null;
      if (!item || !vistas.has(item.vista)) continue;
      const foto = `${modelo}-${ARCHIVO[item.vista]}`;
      const caja = { ...item.cajaPct, giro: item.giroGrados };
      const pk = puntoPorClave(modelo, clave, item.vista);
      const parte = pk?.parte ?? "";
      const caso: Caso = {
        modelo,
        sku,
        clave,
        descripcion: p.descripcion.trim(),
        principal,
        zona: item.zona,
        vista: item.vista,
        foto,
        caja,
        cm: item.cajaCm.ancho,
        parte,
        obstaculosMedidos: !!medidasDeLaVista(sku, item.vista)?.obstaculos,
        choques: [],
      };
      const rect = rectDe(caja);
      const zona =
        parte === "bolsa"
          ? "bolsa"
          : parte === "cuello" || parte === "cuello-atras"
            ? "cuello"
            : item.zona;
      const cajas = cajasQueNoSePisan(
        medidasDeLaVista(sku, item.vista),
        item.vista,
        p.descripcion,
        zona,
        false,
      );
      for (const o of cajas) {
        const r = sat(rect, cajaIso(...o.caja));
        if (r.choca && r.penetracion >= TOLERANCIA_PCT)
          caso.choques.push({ tipo: o.tipo, cuanto: Math.round(r.penetracion * 10) / 10 });
      }
      const tela = await telaCache(foto);
      const f = fueraDeLaTela(tela, rect);
      if (f > FUERA_TOLERADO) caso.choques.push({ tipo: "fuera", cuanto: Math.round(f * 100) });
      casos.push(caso);
    }
  }
  return casos;
}

export const nombreFamilia = (m: string) => FAMILIA[m.slice(0, 2)] ?? m.slice(0, 2);

/** Fotos donde el pecho izquierdo y el derecho principales no quedan a la misma altura. */
export function paresDesalineados(casos: readonly Caso[]): string[] {
  const out: string[] = [];
  const porFoto = new Map<string, Caso[]>();
  for (const c of casos) if (c.principal) porFoto.set(c.foto, [...(porFoto.get(c.foto) ?? []), c]);
  for (const [foto, cs] of porFoto) {
    const i = cs.find((c) => c.zona === "pecho-izquierdo");
    const d = cs.find((c) => c.zona === "pecho-derecho");
    if (i && d && Math.abs(i.caja.cy - d.caja.cy) > 2.5)
      out.push(
        `${foto}: ${i.clave} y ${d.clave} (${i.caja.cy.toFixed(1)} vs ${d.caja.cy.toFixed(1)})`,
      );
  }
  return out;
}

export function resumen(casos: readonly Caso[]) {
  const porFam = new Map<
    string,
    {
      casos: number;
      chocan: number;
      modelos: Set<string>;
      malos: Set<string>;
      tipos: Map<string, number>;
    }
  >();
  for (const c of casos) {
    const f = nombreFamilia(c.modelo);
    const r = porFam.get(f) ?? {
      casos: 0,
      chocan: 0,
      modelos: new Set(),
      malos: new Set(),
      tipos: new Map(),
    };
    r.casos += 1;
    r.modelos.add(c.modelo);
    if (c.choques.length) {
      r.chocan += 1;
      r.malos.add(c.modelo);
      for (const ch of c.choques) r.tipos.set(ch.tipo, (r.tipos.get(ch.tipo) ?? 0) + 1);
    }
    porFam.set(f, r);
  }
  return porFam;
}

async function main() {
  const todas = process.argv.includes("--todas");
  const i = process.argv.indexOf("--json");
  const j = process.argv.indexOf("--proporcion");
  const proporcion = j > 0 ? Number(process.argv[j + 1]) : 1;
  const casos = await auditar({
    todas,
    proporcion,
    tallaMayor: process.argv.includes("--talla-mayor"),
  });
  const porFam = resumen(casos);
  console.log(`familia | posiciones | chocan | modelos con choque/modelos | por tipo`);
  let t = 0;
  let m = 0;
  for (const [f, r] of [...porFam].sort()) {
    t += r.casos;
    m += r.chocan;
    console.log(
      `${f} | ${r.casos} | ${r.chocan} | ${r.malos.size}/${r.modelos.size} | ${[...r.tipos].map(([k, v]) => `${k} ${v}`).join(", ")}`,
    );
  }
  console.log(`TOTAL ${t} posiciones, ${m} chocan`);
  const pares = paresDesalineados(casos);
  console.log(`pechos izq/der principales desalineados (> 2.5 %): ${pares.length}`);
  for (const p of pares.slice(0, 20)) console.log(`  ${p}`);
  if (process.argv.includes("--detalle"))
    for (const c of casos.filter((c) => c.choques.length))
      console.log(
        `  ${c.foto} ${c.clave} ${c.principal ? "P" : "s"} [${c.parte}] (${c.caja.cx.toFixed(1)},${c.caja.cy.toFixed(1)}) ${c.caja.ancho.toFixed(1)}x${c.caja.alto.toFixed(1)} ${c.cm}cm · ${c.choques.map((x) => `${x.tipo}:${x.cuanto}`).join(" ")} · ${c.descripcion.slice(0, 60)}`,
      );
  if (i > 0) writeFileSync(process.argv[i + 1]!, JSON.stringify(casos, null, 1));
}

if (process.argv[1]?.includes("auditar-choques")) void main();
