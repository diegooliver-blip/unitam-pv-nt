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

console.log(`reglas-ancho-por-largo: ${ok} bien, ${mal} mal`);
if (mal) process.exit(1);
