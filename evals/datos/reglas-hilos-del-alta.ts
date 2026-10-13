import type { Partida } from "@/lib/calculo";
import type { MapaDeHilos } from "@/lib/hilos-mapa";
import { altasDeLasPartidas, logosNuevosDelPedido } from "@/lib/erp/plan-json";
import { encabezado, nuevo, partidas } from "./fixture-plan-al-nt";

/* LOS HILOS LLEGAN AL ALTA aunque se hayan leído en otro uso del arte.
 *
 * Caso real (PB408, 2026-10-12): el mismo logotipo nuevo en cinco prendas; los
 * hilos se leyeron en el portal de una sola. El plan tomaba la elección del
 * PRIMER uso y mandaba `hilos: []` / `num_hilos: null` al NT. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok   " : " FALLA "} ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas++;
}

const mapa = {
  catalogoDemo: false,
  areas: [
    { hiloClave: "1160", hiloNombre: "BLANCO", hiloRgb: "#ffffff" },
    { hiloClave: "1042", hiloNombre: "AZUL MARINO", hiloRgb: "#02138b" },
  ],
} as unknown as MapaDeHilos;

/* Primer uso sin mapa; segundo uso (otra prenda, mismo arte) con el mapa. */
const conMapa = { ...nuevo, mapaHilos: mapa };
const segunda = structuredClone(partidas[0]!) as Partida;
segunda.id = "p3";
segunda.modelo = "CAMISA0000003";
for (const r of segunda.renglones) r.elecciones = { "0101PI": conMapa };
const pedido: Partida[] = [partidas[0]!, segunda];

const nuevos = logosNuevosDelPedido(pedido);
comprobar("un solo logotipo nuevo para los dos usos", nuevos.length === 1, String(nuevos.length));
comprobar(
  "la elección del alta trae el mapa del segundo uso",
  nuevos[0]?.eleccion.mapaHilos === mapa,
);

const altas = altasDeLasPartidas(encabezado, pedido, () => "Bordado" as never);
const hilos = altas[0]?.entrada.hilos ?? [];
comprobar("el alta lleva los 2 hilos", hilos.length === 2, JSON.stringify(hilos));

/* Sin mapa en ningún uso sigue vacío: no se inventan hilos. */
const sinMapa = altasDeLasPartidas(encabezado, [partidas[0]!], () => "Bordado" as never);
comprobar("sin mapa en ningún uso: hilos vacíos", (sinMapa[0]?.entrada.hilos ?? []).length === 0);

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden.");
if (fallas) process.exit(1);
