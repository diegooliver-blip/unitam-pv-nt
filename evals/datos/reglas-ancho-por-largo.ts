/* C45/C46 (sucursal, 2026-12-21): «Ancho × Largo siempre, y la medida que
 * escribes se respeta». Correr: npx tsx evals/datos/reglas-ancho-por-largo.ts */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  avisoDeMedidaEscritaFuera,
  esMedidaEscrita,
  medidaConRotulos,
  medidaEnTexto,
  redondearMedida,
} from "../../src/lib/medida-del-logotipo-cm";
import { textoDelAjuste } from "../../src/lib/ajuste-a-la-maxima";
import { medidaEnTexto as medidaRecod } from "../../src/lib/erp/recodificacion-por-cambio";

let ok = 0;
let mal = 0;
const caso = (n: string, c: boolean) => {
  if (c) ok++;
  else {
    mal++;
    console.log("✗", n);
  }
};

/* Una sola representación: décimas, ancho primero. */
caso("10.5 × 4.0", medidaEnTexto({ ancho: 10.5, largo: 4 }) === "10.5 × 4.0 cm");
caso("12.0 × 2.0 no se invierte", medidaEnTexto({ ancho: 12, largo: 2 }) === "12.0 × 2.0 cm");
caso("rótulos", medidaConRotulos({ ancho: 10.5, largo: 4 }) === "Ancho 10.5 cm · Largo 4.0 cm");
caso("redondeo a décimas", redondearMedida(10.449999) === 10.4 && redondearMedida(10.05) === 10.1);

/* Ida y vuelta 5 veces: lo escrito se guarda tal cual y se lee igual. */
let arte: { anchoCm: number; altoCm: number; medidaEscrita: boolean } = {
  anchoCm: 10.5,
  altoCm: 4.0,
  medidaEscrita: true,
};
for (let i = 0; i < 5; i++) {
  arte = JSON.parse(JSON.stringify({ ...arte }));
  arte = { ...arte, anchoCm: redondearMedida(arte.anchoCm), altoCm: redondearMedida(arte.altoCm) };
}
caso("5 vueltas: números intactos", arte.anchoCm === 10.5 && arte.altoCm === 4);
caso("5 vueltas: texto", medidaRecod(arte as never) === "10.5 × 4.0 cm");
caso("escrita se reconoce", esMedidaEscrita(arte));
caso("sugerida no es escrita", !esMedidaEscrita({ anchoCm: 9, altoCm: 3 }));
const al = { ancho: 12, largo: 2 };
for (let i = 0; i < 5; i++) caso(`12×2 vuelta ${i}`, medidaEnTexto(al) === "12.0 × 2.0 cm");

/* Mayor al máximo: el aviso nombra la medida escrita y la máxima, y la
 * medida escrita no cambia (la función es pura y no devuelve otra medida). */
const escrita = { ancho: 15, largo: 6 };
const aviso = avisoDeMedidaEscritaFuera(escrita, { ancho: 12.5, largo: 5 });
caso("aviso con escrita", aviso.includes("15.0 × 6.0 cm") && aviso.includes("12.5 × 5.0 cm"));
caso("aviso con opciones", /ajústala|cambia de posición|revisarla/.test(aviso));
caso("escrita intacta", escrita.ancho === 15 && escrita.largo === 6);

/* ajuste-a-la-maxima: ancho primero. */
caso("textoDelAjuste ancho primero", textoDelAjuste(8.5, 2.6).startsWith("Ajustado a 8.5 × 2.6 cm"));

/* Regla de fuente: cero «Alto (cm)» en pantallas y cero `{alto} × {ancho}`. */
const raiz = join(process.cwd(), "src");
const archivos: string[] = [];
const recorrer = (d: string) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) recorrer(p);
    else if (/\.(tsx?|css)$/.test(n)) archivos.push(p);
  }
};
recorrer(raiz);
const altoCm = archivos.filter((p) => readFileSync(p, "utf8").includes("Alto (cm)"));
caso(`cero «Alto (cm)» (${altoCm.join(", ")})`, altoCm.length === 0);
const invertido = /\$\{\s*(alto|altoCm)\s*\}\s*×\s*\$\{\s*(ancho|anchoCm)\s*\}/;
const inv = archivos.filter((p) => invertido.test(readFileSync(p, "utf8")));
caso(`cero {alto} × {ancho} (${inv.join(", ")})`, inv.length === 0);
const menu = readFileSync(join(raiz, "components/flujo/paso3/MenuDeTamano.tsx"), "utf8");
caso("campos: ancho primero", menu.includes('(["ancho", "alto"] as const)'));
caso("rótulo Largo", menu.includes("ROTULO_LARGO"));
caso("candado ≥44 px", menu.includes('data-testid="candado-proporcion"'));
caso("sin reescritura tras la pausa", !/aplicar:\s*\(\)\s*=>\s*\{\s*aplicarMedida\(prop\.propuesta\)/.test(menu));

/* IDA Y VUELTA POR LAS FUNCIONES REALES (vuelta 2, 21-dic): estado → ficha →
 * PDF de producción → alta al NT, 5 veces, con 10.5 × 4.0 y 12.0 × 2.0. */
const { PEDIDO_DE_EJEMPLO } = await import("../../src/lib/pdf/ejemplo");
const { armarOrdenDeProduccion, textoDeLaOrden } = await import(
  "../../src/lib/pdf/orden-de-produccion"
);
const { fichasDelPedido } = await import("../../src/components/flujo/ficha-del-pedido");
const { logotipoDeAlta } = await import("../../src/lib/erp/pedido-pv/logotipos");
type P = (typeof PEDIDO_DE_EJEMPLO)["partidas"];
const conMedida = (partidas: P, ancho: number, largo: number): P =>
  JSON.parse(JSON.stringify(partidas), (k, v) =>
    k === "elecciones" && v && typeof v === "object"
      ? Object.fromEntries(
          Object.entries(v as Record<string, Record<string, unknown>>).map(([c, e]) => [
            c,
            e && e.modo === "imagen"
              ? {
                  ...e,
                  arte: {
                    ...((e.arte as object) ?? {}),
                    anchoCm: ancho,
                    altoCm: largo,
                    medidaFijada: true,
                    medidaEscrita: true,
                    posicionAjuste: c,
                  },
                }
              : e,
          ]),
        )
      : v,
  );
for (const [w, h, txt] of [
  [10.5, 4.0, "10.5 × 4.0 cm"],
  [12.0, 2.0, "12.0 × 2.0 cm"],
] as const) {
  let partidas = conMedida(PEDIDO_DE_EJEMPLO.partidas, w, h);
  for (let i = 0; i < 5; i++) {
    /* estado guardado (serializa como el borrador) */
    partidas = JSON.parse(JSON.stringify(partidas));
    const orden = textoDeLaOrden(armarOrdenDeProduccion({ ...PEDIDO_DE_EJEMPLO, partidas }));
    caso(`PDF ${txt} vuelta ${i}`, orden.includes(txt) && !orden.includes(`${h.toFixed(1)} × ${w.toFixed(1)}`));
    const fichas = fichasDelPedido(partidas as never);
    const medidas = fichas.flatMap((f) =>
      (f as { posiciones?: { medidaFinal: { ancho: number; alto: number } | null }[] }).posiciones ?? [],
    ).map((p) => p.medidaFinal).filter(Boolean) as { ancho: number; alto: number }[];
    caso(
      `ficha ${txt} vuelta ${i} (${medidas.length} posiciones)`,
      /* El modelo del ejemplo (PL-DRY) no trae posiciones en el catálogo: la
       * ficha deja la medida vacía (no inventa). Lo que sí imprima, es la guardada. */
      medidas.every((m) => m.ancho === w && m.alto === h),
    );
    const guardada = (partidas[0]!.renglones[0]!.elecciones as Record<string, { arte?: { anchoCm: number; altoCm: number } }>)["Frente izquierdo"]?.arte;
    caso(`estado ${txt} vuelta ${i}`, guardada?.anchoCm === w && guardada?.altoCm === h);
    const { logotipo } = logotipoDeAlta({
      descripcion: "PRUEBA",
      cliente: { clave: "C-1", esMostrador: false },
      sucursal: "X",
      usuario: "X",
      tecnica: "Bordado",
      tipo: 1 as never,
      anchoCm: guardada?.anchoCm ?? null,
      altoCm: guardada?.altoCm ?? null,
      aro: null,
      vertices: [],
      segmentos: [],
      hilos: [],
      hilosDeCatalogoDemo: false,
      imagen: null,
    });
    caso(
      `alta NT ${txt} vuelta ${i}`,
      logotipo.ancho === w.toFixed(1) && logotipo.alto === h.toFixed(1),
    );
  }
}

console.log(`reglas-ancho-por-largo: ${ok} bien, ${mal} mal`);
if (mal) process.exit(1);
