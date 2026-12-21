import { readFileSync } from "node:fs";
import { CATALOGO_PARA_EMPAREJAR } from "@/lib/catalogo-hilos";
import { DELTA_E_SE_PIERDE } from "@/lib/bordado/hilo-contra-prenda";
import { cambiosQueSePintan } from "@/lib/hilo-por-prenda";
import { deltaE2000, historialNuevo, type AreaDelLogo, type MapaDeHilos } from "@/lib/hilos-mapa";
import { leerRgb } from "@/lib/logo-compilador";
import { hilosMasCercanos } from "@/components/erp/bordado/portal/hilos/ficha";
import {
  alertasDeTono,
  conPaso,
  conReciente,
  deshacer,
  guardarReciente,
  hayQueDeshacer,
  leerRecientes,
  LLAVE_RECIENTES,
  mapaActual,
  mapaParaLaPrevia,
  MAX_RECIENTES,
  opcionesDelSelector,
  opcionesQueContrastan,
  ordenarParaElSelector,
  usarEnTodas,
  zonasDelMismoColor,
} from "@/components/erp/bordado/portal/hilos/estudio";

/* EL ESTUDIO DE HILOS (comentario 23, 2026-12-21). Lógica pura del selector,
 * los recientes, «usar en todas», Deshacer, la alerta de tono y la previa.
 *   npx tsx evals/datos/reglas-estudio-de-hilos.ts */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const rgbDe = (s: string) => leerRgb(s)!;
const naranja = hilosMasCercanos({ r: 240, g: 120, b: 20 }, 1)[0]!;
const rojo = hilosMasCercanos({ r: 200, g: 20, b: 30 }, 1)[0]!;
const marino = hilosMasCercanos({ r: 20, g: 30, b: 70 }, 1)[0]!;

const area = (
  id: string,
  color: { r: number; g: number; b: number },
  h: { clave: string; nombre: string; rgb: string } | null,
  origen: "sugerido" | "manual" = "sugerido",
): AreaDelLogo =>
  ({
    id,
    color,
    poblacion: 100,
    hiloClave: h?.clave ?? null,
    hiloNombre: h?.nombre ?? null,
    hiloRgb: h?.rgb ?? null,
    origen,
    confianza: null,
    deltaE: 1,
  }) as unknown as AreaDelLogo;

const mapa: MapaDeHilos = {
  confirmado: false,
  catalogoDemo: false,
  areas: [
    area("a", { r: 240, g: 120, b: 20 }, naranja),
    area("b", { r: 238, g: 118, b: 24 }, naranja),
    area("c", { r: 20, g: 30, b: 70 }, marino),
    area("d", { r: 250, g: 250, b: 250 }, null),
  ],
};

console.log("1 · Selector ordenado por ΔE con «el más parecido» primero");
{
  comprobar("el catálogo para emparejar tiene hilos", CATALOGO_PARA_EMPAREJAR.length > 10);
  const ops = opcionesDelSelector({ color: { r: 240, g: 120, b: 20 } });
  comprobar("trae 5 parecidos", ops.length === 5, String(ops.length));
  comprobar(
    "ordenados por ΔE ascendente",
    ops.every((o, i) => i === 0 || ops[i - 1]!.deltaE <= o.deltaE),
  );
  comprobar("sólo el primero es «el más parecido»", ops.filter((o) => o.masParecido).length === 1 && ops[0]!.masParecido);
  comprobar(
    "ΔE en palabras (Exacto/Cercano/Revisar)",
    ops.every((o) => ["Exacto", "Cercano", "Revisar"].includes(o.enPalabras)),
  );
  const desorden = ordenarParaElSelector([
    { clave: "X", nombre: "x", rgb: "rgb(0,0,0)", deltaE: 9 },
    { clave: "Y", nombre: "y", rgb: "rgb(0,0,0)", deltaE: 1 },
  ]);
  comprobar("reordena una lista desordenada", desorden[0]!.clave === "Y" && desorden[0]!.enPalabras === "Exacto");
}

console.log("2 · Usados recientemente");
{
  const mem = new Map<string, string>();
  const almacen = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  guardarReciente(almacen, "1001");
  guardarReciente(almacen, "1002");
  guardarReciente(almacen, "1001");
  comprobar("la usada va al frente sin repetir", JSON.stringify(leerRecientes(almacen)) === '["1001","1002"]');
  let l: string[] = [];
  for (let i = 0; i < 10; i++) l = conReciente(l, String(i));
  comprobar(`tope de ${MAX_RECIENTES}`, l.length === MAX_RECIENTES && l[0] === "9");
  comprobar("sólo claves: la llave es del equipo", LLAVE_RECIENTES.startsWith("unitam.") && [...mem.values()].every((v) => /^\[("[0-9A-Z-]+",?)*\]$/.test(v)));
  mem.set(LLAVE_RECIENTES, "{roto");
  comprobar("un valor roto no truena", leerRecientes(almacen).length === 0);
}

console.log("3 · Usar este hilo en todas las zonas de este color");
{
  const zonas = zonasDelMismoColor(mapa, "a");
  comprobar("las zonas del mismo hilo", JSON.stringify(zonas) === '["a","b"]', zonas.join(","));
  const r = usarEnTodas(mapa, zonas, rojo);
  comprobar("a y b quedan en rojo", r.areas.filter((x) => x.hiloClave === rojo.clave).length === 2);
  comprobar("ninguna zona queda en naranja", !r.areas.some((x) => x.hiloClave === naranja.clave));
  comprobar("el marino no se toca", r.areas.find((x) => x.id === "c")!.hiloClave === marino.clave);
}

console.log("4 · Deshacer regresa el mapa exacto");
{
  let h = historialNuevo(mapa);
  comprobar("recién abierto no hay que deshacer", !hayQueDeshacer(h));
  const paso1 = usarEnTodas(mapa, ["a"], rojo);
  h = conPaso(h, paso1);
  h = conPaso(h, usarEnTodas(paso1, ["c"], naranja));
  h = deshacer(h);
  comprobar("un Deshacer regresa al paso 1", JSON.stringify(mapaActual(h)) === JSON.stringify(paso1));
  h = deshacer(h);
  comprobar("otro regresa al inicial exacto", JSON.stringify(mapaActual(h)) === JSON.stringify(mapa));
  comprobar("y ya no hay que deshacer", !hayQueDeshacer(h));
}

console.log("5 · Alerta de tono contra la tela (ΔE < 18)");
{
  const tono = rgbDe(marino.rgb);
  const al = alertasDeTono(mapa, { color: "AZUL MARINO", tono });
  comprobar("el hilo marino se pierde sobre tela marino", al.some((a) => a.clave === marino.clave));
  comprobar("el naranja no", !al.some((a) => a.clave === naranja.clave));
  comprobar(
    "lenguaje amable con salida",
    al[0]?.texto === "Este hilo casi no se ve sobre la tela azul marino" && al[0]?.salida === "Ver uno que contraste",
    al[0]?.texto,
  );
  comprobar("sin prenda, sin alerta", alertasDeTono(mapa, null).length === 0);
  const ops = opcionesQueContrastan({ color: { r: 20, g: 30, b: 70 } }, tono);
  comprobar(
    "«Ver uno que contraste» sólo ofrece hilos con ΔE ≥ 18 contra la tela",
    ops.length > 0 && ops.every((o) => deltaE2000(rgbDe(o.rgb), tono) >= DELTA_E_SE_PIERDE),
  );
}

console.log("6 · Lo sugerido se pinta en la previa (y el mapa del pedido no cambia)");
{
  const copia = JSON.stringify(mapa);
  const previa = mapaParaLaPrevia(mapa);
  comprobar("el mapa real no pinta lo sugerido", cambiosQueSePintan(mapa).length === 0);
  comprobar("la previa pinta las 3 zonas sugeridas con hilo", cambiosQueSePintan(previa).length === 3);
  comprobar("la zona sin hilo no se inventa", !cambiosQueSePintan(previa).some((c) => c.area.id === "d"));
  comprobar("el mapa del pedido sigue idéntico", JSON.stringify(mapa) === copia);
}

console.log("7 · La pantalla usa lo de arriba");
{
  const src = readFileSync("src/components/erp/bordado/portal/hilos/SeccionDeHilos.tsx", "utf8");
  for (const t of [
    "mapaParaLaPrevia",
    "SelectorDeHilo",
    "hilos-deshacer",
    "hilos-usar-en-todas",
    "hilos-guardar",
    "hilos-alerta-tono",
    "muestras-de-hilos",
  ])
    comprobar(`SeccionDeHilos usa ${t}`, src.includes(t));
  const css = readFileSync("src/components/erp/bordado/portal/hilos/hilos.css", "utf8");
  comprobar("sin Playfair", !/playfair/i.test(css + src));
  comprobar("reduced-motion cubre las animaciones nuevas", /prefers-reduced-motion[\s\S]*hl-muestra/.test(css));
}

console.log(fallas === 0 ? "\nTodo en orden." : `\n${fallas} falla(s).`);
process.exit(fallas === 0 ? 0 : 1);
