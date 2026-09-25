import { expect, test } from "@playwright/test";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";
import path from "node:path";

/* LO QUE DECIDE EL AJUSTE DEL BORDADO LLEGA A LA FICHA, y una prenda sin
 * posiciones no hereda las de otra.
 *
 * Lógica pura, sin navegador: la ficha es lo que imprime el PDF y lo que recibe
 * Diseño, y tiene que medir lo mismo que la pantalla del ajuste.
 *
 * Regla del ERP: la medida se busca exacta por tipo de prenda y talla, sin
 * convertir numérica↔letra y sin heredar (UscPedidosEdit.cs:2415); si falta,
 * no deja guardar y manda a Bordados (:2469-2489).
 *
 * Se empaqueta con esbuild por lo mismo que `v36-pdf-descarga`: la cadena de
 * `@/lib/calculo` arrastra los JSON de `datos-reales/`, y el cargador de
 * Playwright pide atributos de importación para JSON. Lo que se prueba es el
 * código del repo. */

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const ENTRADA = `
import { PRENDAS } from "@/lib/catalogo-oficial";
import { ELECCION_INICIAL } from "@/lib/calculo";
import { POSICION_DEFAULT } from "@/lib/bordado";
import { clavePosicion } from "@/lib/ajuste-logo";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import {
  fichasDelPedido,
  medidaDelAjuste,
  SIN_POSICIONES_DEL_MODELO,
} from "@/components/flujo/ficha-del-pedido";

const propiasDe = (sku) => posicionesDeLaPrenda(sku, { soloBordado: true }).posiciones;
const conPosiciones = PRENDAS.find((p) => propiasDe(p.sku).length > 0);
const numerica = PRENDAS.find(
  (p) => propiasDe(p.sku).length === 0 && p.tallas.some((t) => /^\\d+$/.test(t)),
);
const ARTE = {
  aro: 10, anchoCm: 6, altoCm: 2, vertices: [], segmentos: [],
  claveTamano: "", confianza: 0, anchoPx: 0, altoPx: 0,
};
function pedidoCon(p, talla, arte) {
  const el = { ...ELECCION_INICIAL, logo: "ARTE-CLIENTE", logoNombre: "data:image/png;base64,AAAA", arteDelCliente: true, arte };
  return [{
    id: "p-" + p.sku, grupo: "g", modelo: p.sku, descripcion: p.descripcion, color: p.color,
    genero: p.genero, material: p.material, mangaBase: p.manga, lista: "MENUDEO", mc: false,
    express: false, costoCintas: 0,
    renglones: [{ sku: p.sku, talla, cantidad: 1, precio: 100, manga: "Original", recorte: false,
      elecciones: { [POSICION_DEFAULT.clave]: el } }],
  }];
}
const propias = propiasDe(conPosiciones.sku);
const talla = conPosiciones.tallas.find((t) => propias.some((p) => p.medidas[t.trim().toUpperCase()]));
const pos = propias.find((p) => p.medidas[talla.trim().toUpperCase()]);
const decidido = { ...ARTE, posicionAjuste: clavePosicion(pos), medidaFijada: true };
const tallaNumerica = numerica.tallas.find((t) => /^\\d+$/.test(t));

export const r = {
  leida: medidaDelAjuste({ arte: decidido }),
  conPosiciones: fichasDelPedido(pedidoCon(conPosiciones, talla, decidido))[0],
  claveDelAjuste: pos.clave,
  numerica: fichasDelPedido(pedidoCon(numerica, tallaNumerica, ARTE))[0],
  heredada: fichasDelPedido(pedidoCon(numerica, tallaNumerica, { ...ARTE, posicionAjuste: clavePosicion(pos) }))[0],
  aviso: SIN_POSICIONES_DEL_MODELO,
};
`;

type Ficha = {
  posiciones: {
    posicion: string;
    medidaFinal: { ancho: number; alto: number } | null;
    validada: boolean;
  }[];
  pendientes: { que?: string; texto?: string }[] | string[];
};
type Resultado = {
  leida: { anchoCm: number } | null;
  conPosiciones: Ficha;
  claveDelAjuste: string;
  numerica: Ficha;
  heredada: Ficha;
  aviso: string;
};

let resultado: Resultado | null = null;
async function correr(): Promise<Resultado> {
  if (resultado) return resultado;
  const b = await build({
    stdin: { contents: ENTRADA, resolveDir: RAIZ, loader: "ts" },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "AJUSTE",
    platform: "node",
    target: "es2022",
    alias: { "@": path.join(RAIZ, "src") },
    logLevel: "silent",
  });
  resultado = (new Function(`${b.outputFiles[0]!.text}; return AJUSTE;`)() as { r: Resultado }).r;
  return resultado;
}

test("la ficha mide lo que decidió el ajuste, contra la posición del ajuste", async () => {
  const r = await correr();
  expect(r.leida?.anchoCm).toBe(6);
  const f = r.conPosiciones.posiciones[0]!;
  expect(f.medidaFinal).toEqual({ ancho: 6, alto: 2 });
  /* La ficha escribe `línea+sublínea+clave · descripción`. */
  expect(f.posicion.split(" · ")[0]!.endsWith(r.claveDelAjuste), f.posicion).toBe(true);
});

test("una prenda de tallas numéricas sin posiciones declara el hueco", async () => {
  const r = await correr();
  const f = r.numerica.posiciones[0]!;
  expect(f.medidaFinal).toBeNull();
  expect(f.validada).toBe(false);
  expect(JSON.stringify(r.numerica.pendientes)).toContain(r.aviso);
});

test("la posición resuelta en otra prenda no se hereda", async () => {
  const r = await correr();
  expect(r.heredada.posiciones[0]!.medidaFinal).toBeNull();
});
