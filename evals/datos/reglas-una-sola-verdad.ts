import { bordadosDeRenglon, type Eleccion, type Partida } from "@/lib/calculo";
import {
  cajonParaEstacionar,
  logosSinPosicion,
  parteConOtroLogotipo,
} from "@/lib/logo-sin-posicion";
import { posicionesDelMapa } from "@/lib/mapa-de-posiciones";
import { logosEncimados, motivoEncimados } from "@/lib/logos-encimados";
import { nombreDePosicion } from "@/lib/mapa-de-posiciones";
import { partida } from "./fixture-pedido-pv";

/* UNA SOLA VERDAD (v46 · A1–A2, recorrido del 1-dic en producción).
 *
 * Filipina con 3 logotipos agregados seguidos: los tres cajones «sin
 * posición» caen en claves de Pecho izquierdo (los cajones libres salen en el
 * orden del mapa). Lo que el estudio dice, lo que la previa dibuja y lo que la
 * hoja cobra deben coincidir:
 *  (a) dos logotipos distintos nunca comparten la misma parte en silencio;
 *  (b) el estacionado no se cobra (ni se dibuja); el que se cobra, se dibuja;
 *  (c) el conteo coincide con los renglones del cobro. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const base = partida(true);
const sku0 = base.renglones[0]!.sku;
const plantilla = base.renglones[0]!.elecciones["0803Y1"]!;
/* Los tres primeros cajones libres del mapa de esta prenda: todos de Pecho izquierdo. */
const CAJONES = ["0801MU", "0803Y1", "0801PY"] as const;
const LOGOS = ["ARTE 1", "ARTE 2", "IMSS"] as const;

const logo = (i: number, sinPosicion: boolean): Eleccion => ({
  ...plantilla,
  logo: `L${i}`,
  logoNombre: LOGOS[i]!,
  sinPosicion: sinPosicion || undefined,
});

function conElecciones(el: Record<string, Eleccion>): Partida {
  return { ...base, renglones: base.renglones.map((r) => ({ ...r, elecciones: { ...el } })) };
}
const piezas = base.renglones.reduce((s, r) => s + r.cantidad, 0);
const cobrados = (p: Partida) =>
  p.renglones.reduce((s, r) => s + bordadosDeRenglon(r).length * r.cantidad, 0);

comprobar(
  "los 3 cajones son de la misma parte (por eso las tarjetas decían «Pecho izquierdo» ×3)",
  CAJONES.every((k) => nombreDePosicion(k, sku0) === "Pecho izquierdo"),
  CAJONES.map((k) => nombreDePosicion(k, sku0)).join(" · "),
);

// 1 · Recién agregados: los tres esperan. Nada se cobra; el cierre los pide.
{
  const p = conElecciones(Object.fromEntries(CAJONES.map((k, i) => [k, logo(i, true)])));
  comprobar("estacionados: la hoja no cobra ninguno", cobrados(p) === 0, `${cobrados(p)}`);
  comprobar("estacionados: 3 «sin posición»", logosSinPosicion([p]).length === 3);
  comprobar("estacionados: no cuentan como encimados", logosEncimados([p]).length === 0);
}

// 2 · EL DEFECTO: la marca se quita EN SU LUGAR (tocar la parte donde
//     espera → soltarProvisional) a dos de ellos, y el arte 1 va al cuello.
{
  const p = conElecciones({
    "0805X3": logo(0, false),
    [CAJONES[1]]: logo(1, false),
    [CAJONES[2]]: logo(2, false),
  });
  const enc = logosEncimados([p]);
  comprobar(
    "reproducido: la hoja cobra 3 logotipos por pieza",
    cobrados(p) === 3 * piezas,
    `${cobrados(p)} = 3 × ${piezas}`,
  );
  comprobar(
    "(a) se detectan los dos logotipos en Pecho izquierdo",
    enc.length === 1 && enc[0]!.parte === "Pecho izquierdo" && enc[0]!.nombres.length === 2,
    JSON.stringify(enc.map((e) => [e.parte, e.nombres])),
  );
  const m = enc[0] ? motivoEncimados(enc[0]) : "";
  comprobar(
    "(a) el cierre lo dice: «Falta ponerle lugar a IMSS…»",
    m.startsWith("Falta ponerle lugar a IMSS"),
    m,
  );
}

// 3 · Cada uno en su parte: sin aviso, y la hoja cobra exactamente los 3.
{
  const p = conElecciones({
    "0805X3": logo(0, false),
    [CAJONES[1]]: logo(1, false),
    "0801M8": logo(2, false),
  });
  comprobar("(c) cada uno en su parte: cobra 3 por pieza", cobrados(p) === 3 * piezas);
  comprobar("(a) cada uno en su parte: nada encimado", logosEncimados([p]).length === 0);
}

// 4 · Logotipo + texto en el mismo pecho (DEFINIDO 2026-11-23) no es encimado.
{
  const p = conElecciones({
    [CAJONES[1]]: logo(1, false),
    [CAJONES[0]]: { ...logo(0, false), modo: "texto", texto: { ...plantilla.texto, texto: "ANA" } },
  });
  comprobar("logo + texto en el mismo pecho: permitido", logosEncimados([p]).length === 0);
}

// 5 · El mismo logotipo en dos claves de la parte (una huella) no es encimado.
{
  const p = conElecciones({ [CAJONES[0]]: logo(1, false), [CAJONES[1]]: logo(1, false) });
  comprobar("mismo logotipo dos veces: no se marca", logosEncimados([p]).length === 0);
}

// 6 · LA CAUSA DE FONDO: dónde nace el cajón. Tres logotipos agregados
//     seguidos caen cada uno en una parte DISTINTA (antes: los 3 en Pecho izq.).
{
  const partes = posicionesDelMapa(sku0).map((f) => [...new Set(f.claves)]);
  const el: Record<string, Eleccion> = {};
  const nacidos: string[] = [];
  for (let i = 0; i < 3; i++) {
    const k = cajonParaEstacionar(partes, el);
    if (!k) break;
    el[k] = logo(i, true);
    nacidos.push(nombreDePosicion(k, sku0));
  }
  comprobar(
    "3 logotipos nuevos nacen en 3 partes distintas",
    new Set(nacidos).size === 3,
    nacidos.join(" · "),
  );
  const pi = partes[0]!;
  const dos = { [pi[0]!]: logo(0, false), [pi[1]!]: logo(1, true) };
  comprobar(
    "soltar el estacionado donde ya hay OTRO logotipo: no",
    parteConOtroLogotipo(pi, pi[1]!, dos),
  );
  comprobar(
    "soltar el estacionado en una parte vacía: sí",
    !parteConOtroLogotipo(pi, pi[1]!, { [pi[1]!]: logo(1, true) }),
  );
  comprobar(
    "mismo logotipo en la parte: sí se suelta",
    !parteConOtroLogotipo(pi, pi[1]!, { [pi[0]!]: logo(1, false), [pi[1]!]: logo(1, true) }),
  );
}

console.log(fallas === 0 ? "\nuna sola verdad: todo ok" : `\n${fallas} falla(s)`);
if (fallas > 0) process.exit(1);
