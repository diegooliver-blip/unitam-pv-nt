import {
  encuadreDelGrupo,
  separacionDelArrastre,
} from "@/components/flujo/paso3/texto/arrastre-del-texto";

/* EL ARRASTRE DEL TEXTO SOBRE LA PRENDA (2026-11-23): lado por el centro del
 * logotipo, separación con imán a 0.5 cm y dentro de 0.5–10; encuadre sin cortar. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  if (!ok) fallas++;
  console.log(`${ok ? "ok   " : "FALLA"} ${que}${detalle ? ` — ${detalle}` : ""}`);
}
const logo = { cx: 65, cy: 40, ancho: 10, alto: 10 }; // de 35 a 45 %
const texto = { cx: 65, cy: 30, ancho: 10, alto: 2 };
const k = 0.5; // cm por %

const a = separacionDelArrastre({ centroPct: 24, texto, logo, cmPorPct: k });
comprobar("arriba del logo a 5 cm", a.lado === "arriba" && a.separacionCm === 5, JSON.stringify(a));
const b = separacionDelArrastre({ centroPct: 47, texto, logo, cmPorPct: k });
comprobar(
  "cruza el centro: abajo, imán al mínimo",
  b.lado === "abajo" && b.separacionCm === 0.5,
  JSON.stringify(b),
);
const c = separacionDelArrastre({ centroPct: 33.3, texto, logo, cmPorPct: k });
comprobar("encimado: 0.5 cm, nunca menos", c.separacionCm === 0.5, JSON.stringify(c));
const d = separacionDelArrastre({ centroPct: 95, texto, logo, cmPorPct: k });
comprobar("tope de 10 cm", d.lado === "abajo" && d.separacionCm === 10, JSON.stringify(d));
const e = separacionDelArrastre({ centroPct: 27.3, texto, logo, cmPorPct: k });
comprobar("imán a 0.5 (3.35 cm → 3.5)", e.separacionCm === 3.5, JSON.stringify(e));

const f = encuadreDelGrupo([logo, texto]);
comprobar("encuadre acerca", f.z > 1 && f.z <= 2.4, JSON.stringify(f));
comprobar("encuadre sin cajas = prenda entera", encuadreDelGrupo([]).z === 1);
const g = encuadreDelGrupo([logo]);
comprobar(
  "el grupo queda dentro del marco",
  65 * g.z + g.izquierda < 100 && 65 * g.z + g.izquierda > 0,
);

console.log(fallas ? `\n${fallas} falla(s)` : "\ntodo bien");
process.exit(fallas ? 1 : 0);
