/* SVG que se inserta como marcado: lista BLANCA (src/lib/svg-seguro.ts).
 *   npx tsx evals/datos/reglas-svg-seguro.ts
 * Hallazgo de la auditoría del 2026-12-14: el zoom del portal limpiaba con una
 * lista negra (script, foreignObject, on*, «javascript:» al inicio) y dejaba
 * pasar `<style>`, `href="java&#9;script:…"` y xhtml con `iframe srcdoc`.
 * Aquí cada carga hostil se sanea de verdad (con `@xmldom/xmldom`, que ya viene
 * en node_modules; la pantalla usa el DOMParser del navegador) y se revisa lo
 * que quedó SERIALIZADO, que es lo que se inserta. */
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import { readdirSync, readFileSync } from "node:fs";
import {
  ELEMENTOS_DE_GEOMETRIA,
  estiloSeguro,
  expansionDeUse,
  sanearSvg,
  type ElementoSvg,
} from "@/lib/svg-seguro";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const NS = 'xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"';
const leer = (svg: string) =>
  new DOMParser({ onError: () => {} }).parseFromString(svg, "image/svg+xml")
    .documentElement as unknown as ElementoSvg;
const sanear = (svg: string, soloGeometria = false) => {
  const raiz = leer(svg);
  const ok = sanearSvg(raiz, soloGeometria ? { elementos: ELEMENTOS_DE_GEOMETRIA } : {});
  return ok ? new XMLSerializer().serializeToString(raiz as never) : null;
};

/* Nada de esto puede quedar en lo que se inserta, venga como venga. */
const PROHIBIDO =
  /<\s*(script|style|foreignObject|iframe|object|embed|use|image|animate|set|a|text|title|desc|feImage|filter|link|meta|img|body|html|div|video|audio|handler|listener)\b|\son\w+\s*=|href|javascript|j\s*a\s*v\s*a|srcdoc|url\((?!#)|@import|expression|<!\[CDATA\[|<!--|<\?|data:|https?:\/\/(?!www\.w3\.org\/(2000\/svg|1999\/xlink)")/i;

console.log("— CARGAS HOSTILES · nada ejecutable ni externo sobrevive —");
const HOSTILES: Array<[string, string]> = [
  ["<script>", `<svg ${NS}><script>alert(1)</script><path d="M0 0L1 1"/></svg>`],
  [
    "<script> con href externo",
    `<svg ${NS}><script xlink:href="https://x.test/a.js"/><path d="M0 0"/></svg>`,
  ],
  ["onload en la raíz", `<svg ${NS} onload="alert(1)"><path d="M0 0"/></svg>`],
  [
    "onclick / onmouseover / onbegin en figuras",
    `<svg ${NS}><path d="M0 0" onclick="alert(1)" ONMOUSEOVER="alert(2)" onbegin="alert(3)"/></svg>`,
  ],
  ["href javascript:", `<svg ${NS}><a href="javascript:alert(1)"><path d="M0 0"/></a></svg>`],
  [
    "href java&#9;script: (tabulador por entidad)",
    `<svg ${NS}><a href="java&#9;script:alert(1)"><path d="M0 0"/></a></svg>`,
  ],
  [
    "href con salto de línea y mayúsculas",
    `<svg ${NS}><a xlink:href="&#10; JaVa&#x0A;ScRiPt&#58;alert(1)"><rect width="9" height="9"/></a></svg>`,
  ],
  [
    "<style> con url() e @import",
    `<svg ${NS}><style>@import url(https://x.test/a.css); path{fill:url(https://x.test/p)}</style><path d="M0 0"/></svg>`,
  ],
  [
    "<style> que tapa la pantalla",
    `<svg ${NS}><style>*{position:fixed;inset:0;background:red}</style><path d="M0 0"/></svg>`,
  ],
  [
    "style= con url() externa",
    `<svg ${NS}><path d="M0 0" style="fill:url(https://x.test/p.svg#a);background:url(javascript:alert(1))"/></svg>`,
  ],
  [
    "fill= con url() externa",
    `<svg ${NS}><path d="M0 0" fill="url(https://x.test/p.svg#a)"/></svg>`,
  ],
  [
    "<foreignObject> con HTML",
    `<svg ${NS}><foreignObject width="9" height="9"><body xmlns="http://www.w3.org/1999/xhtml"><img src="x" onerror="alert(1)"/></body></foreignObject><path d="M0 0"/></svg>`,
  ],
  [
    "xhtml:iframe srcdoc",
    `<svg ${NS} xmlns:h="http://www.w3.org/1999/xhtml"><h:iframe srcdoc="&lt;script&gt;alert(1)&lt;/script&gt;"/><path d="M0 0"/></svg>`,
  ],
  [
    "iframe srcdoc dentro de foreignObject",
    `<svg ${NS}><foreignObject><iframe xmlns="http://www.w3.org/1999/xhtml" srcdoc="&lt;script&gt;parent.alert(1)&lt;/script&gt;"></iframe></foreignObject><path d="M0 0"/></svg>`,
  ],
  [
    "<use> externo",
    `<svg ${NS}><use href="https://x.test/a.svg#x"/><use xlink:href="//x.test/b.svg#y"/><path d="M0 0"/></svg>`,
  ],
  [
    "<use> a data:",
    `<svg ${NS}><use href="data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=#x"/><path d="M0 0"/></svg>`,
  ],
  [
    "<animate> que reescribe un href",
    `<svg ${NS}><a href="#"><animate attributeName="href" values="javascript:alert(1)" begin="0s"/><path d="M0 0"/></a></svg>`,
  ],
  [
    "<set> con href",
    `<svg ${NS}><a><set attributeName="xlink:href" to="javascript:alert(1)"/><path d="M0 0"/></a></svg>`,
  ],
  [
    "<animate> con onbegin",
    `<svg ${NS}><path d="M0 0"><animate onbegin="alert(1)" attributeName="x" dur="1s"/></path></svg>`,
  ],
  [
    "<image> externa",
    `<svg ${NS}><image href="https://x.test/rastro.png" width="1" height="1"/><path d="M0 0"/></svg>`,
  ],
  [
    "<feImage> en un filtro",
    `<svg ${NS}><filter id="f"><feImage href="https://x.test/a.png"/></filter><path d="M0 0" filter="url(#f)"/></svg>`,
  ],
  [
    "CDATA dentro de <title> (se leería como HTML al insertar)",
    `<svg ${NS}><title><![CDATA[><img src=x onerror=alert(1)>]]></title><path d="M0 0"/></svg>`,
  ],
  [
    "comentario con marcado",
    `<svg ${NS}><!--><img src=x onerror=alert(1)>--><path d="M0 0"/></svg>`,
  ],
  [
    "texto con marcado escapado",
    `<svg ${NS}><g>&lt;img src=x onerror=alert(1)&gt;</g><path d="M0 0"/></svg>`,
  ],
  [
    "<text> y <desc>",
    `<svg ${NS}><desc>hola</desc><text x="1" y="1">hola</text><path d="M0 0"/></svg>`,
  ],
  [
    "class que tomaría estilos de la página",
    `<svg ${NS}><path d="M0 0" class="fixed inset-0 z-50"/></svg>`,
  ],
  [
    "elemento desconocido con atributos desconocidos",
    `<svg ${NS}><loquesea src="https://x.test" formaction="javascript:alert(1)"><path d="M0 0"/></loquesea></svg>`,
  ],
  [
    "path con d que intenta cerrar el atributo",
    `<svg ${NS}><path d='M0 0"&gt;&lt;script&gt;alert(1)&lt;/script&gt;'/><rect width="1" height="1"/></svg>`,
  ],
  [
    "degradado que hereda de fuera",
    `<svg ${NS}><defs><linearGradient id="g" href="https://x.test/a.svg#g"/></defs><path d="M0 0" fill="url(#g)"/></svg>`,
  ],
  [
    "g en el espacio de nombres de xhtml",
    `<svg ${NS}><g xmlns="http://www.w3.org/1999/xhtml" onclick="alert(1)"><path d="M0 0"/></g><path d="M1 1"/></svg>`,
  ],
];
HOSTILES.forEach(([que, svg], i) => {
  for (const soloGeometria of [false, true]) {
    const sale = sanear(svg, soloGeometria);
    comprobar(
      `${i + 1}${soloGeometria ? "g" : ""} · ${que}`,
      sale != null && !PROHIBIDO.test(sale),
      sale ?? "no se saneó",
    );
  }
});

console.log("— LO BUENO SE QUEDA —");
{
  const bueno = `<svg ${NS} viewBox="0 0 100 50" width="100" height="50"><defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="rgb(0, 20, 40)"/></linearGradient><linearGradient id="g2" xlink:href="#g1"/><clipPath id="c"><rect width="50" height="50"/></clipPath></defs><g transform="translate(1,2) scale(0.5)" fill="#1A2B3C" style="fill-rule:evenodd;stroke:#000;stroke-width:1.5"><path d="M0 0L10 10C1.5e1,-3 4 5 6 7Z" fill="url(#g1)" clip-path="url(#c)"/><circle cx="5" cy="5" r="2" stroke="rgba(0,0,0,0.5)"/><polygon points="0,0 1,1 2,0"/></g></svg>`;
  const sale = sanear(bueno) ?? "";
  comprobar(
    "31 · geometría, viewBox, transform, colores, degradados locales y recorte local intactos",
    [
      'viewBox="0 0 100 50"',
      'd="M0 0L10 10C1.5e1,-3 4 5 6 7Z"',
      'fill="url(#g1)"',
      'clip-path="url(#c)"',
      'transform="translate(1,2) scale(0.5)"',
      'stop-color="rgb(0, 20, 40)"',
      'stroke="rgba(0,0,0,0.5)"',
      'points="0,0 1,1 2,0"',
      "fill-rule:evenodd;stroke:#000;stroke-width:1.5",
      'href="#g1"',
    ].every((x) => sale.includes(x)),
    sale,
  );
  const geo = sanear(bueno, true) ?? "";
  comprobar(
    "32 · en modo «sólo geometría» (estación de bordado) no quedan defs ni degradados",
    !/defs|Gradient|clipPath/.test(geo) && geo.includes("<path") && geo.includes("<circle"),
    geo,
  );
  comprobar(
    "33 · lo que no es un SVG no se inserta",
    sanear(`<html xmlns="http://www.w3.org/1999/xhtml"><body/></html>`) == null,
  );
  comprobar(
    "34 · un SVG desmesurado no se inserta",
    !sanearSvg(leer(`<svg ${NS}>${"<g/>".repeat(50)}</svg>`), { maxElementos: 20 }),
  );
  comprobar(
    "35 · estiloSeguro: sólo pintura con valores simples",
    estiloSeguro(
      "fill:#fff; position:fixed; stroke:url(#a); background:url(x); opacity:.5; fill:expression(alert(1)); stroke-width:'1'",
    ) === "fill:#fff;stroke:url(#a);opacity:.5",
    estiloSeguro(
      "fill:#fff; position:fixed; stroke:url(#a); background:url(x); opacity:.5; fill:expression(alert(1)); stroke-width:'1'",
    ),
  );
  const t0 = performance.now();
  sanear(
    `<svg ${NS}><path d="M0 0" transform="translate(1) ${" ".repeat(40_000)}x" fill="rgb(${" ".repeat(40_000)}x"/></svg>`,
  );
  const ms = performance.now() - t0;
  comprobar(
    "36 · un valor hostil larguísimo no traba el saneado (< 300 ms)",
    ms < 300,
    `${ms.toFixed(0)} ms`,
  );
}

console.log("— LA BOMBA DE <use> —");
{
  const niveles = 10;
  let bomba = `<svg ${NS}><defs><path id="a0" d="M0 0"/>`;
  for (let i = 1; i <= niveles; i++)
    bomba += `<g id="a${i}">${`<use href="#a${i - 1}"/>`.repeat(10)}</g>`;
  bomba += `</defs><use href="#a${niveles}"/></svg>`;
  const t0 = performance.now();
  const n = expansionDeUse(leer(bomba), 200_000);
  const ms = performance.now() - t0;
  comprobar(
    "37 · diez niveles de diez <use> (10¹⁰ figuras en 3 KB) pasan del tope, contados sin expandir",
    n > 200_000 && ms < 300,
    `${n} en ${ms.toFixed(0)} ms`,
  );
  comprobar(
    "38 · un ciclo de <use> cuenta como pasarse",
    expansionDeUse(
      leer(`<svg ${NS}><g id="a"><use href="#b"/></g><g id="b"><use xlink:href="#a"/></g></svg>`),
      1000,
    ) > 1000,
  );
  comprobar(
    "39 · un logotipo normal con un par de <use> pasa",
    expansionDeUse(
      leer(
        `<svg ${NS}><defs><path id="p" d="M0 0"/></defs><use href="#p"/><use href="#p" x="5"/></svg>`,
      ),
      1000,
    ) < 20,
  );
}

console.log("— LAS PANTALLAS LO USAN —");
{
  const zoom = readFileSync("src/components/erp/bordado/portal/ZoomExtremo.tsx", "utf8");
  const estacion = readFileSync(
    "src/components/erp/bordado/portal/automatico/EstacionDeBordado.tsx",
    "utf8",
  );
  const entrada = readFileSync("src/lib/entrada-de-imagen.ts", "utf8");
  comprobar(
    "40 · el zoom sanea con la lista blanca antes de insertar",
    /if \(!sanearSvg\(raiz\)\) return null;/.test(zoom) && !/function limpiar\(/.test(zoom),
  );
  comprobar(
    "41 · la estación de bordado sanea con la misma lista",
    /sanearSvg\(svg, \{ elementos: ELEMENTOS_DE_GEOMETRIA \}\)/.test(estacion),
  );
  comprobar(
    "42 · el SVG subido se mide contra la bomba de <use> antes de dibujarlo",
    /expansionDeUse\(/.test(entrada) && /MAX_FIGURAS_DEL_SVG/.test(entrada),
  );
  /* Censo: todo punto de `src/` que inserta marcado. Uno nuevo obliga a
   * pasar por aquí: o sanea con `svg-seguro`, o se justifica en esta lista. */
  const CENSO: Record<string, string> = {
    "src/components/erp/bordado/portal/ZoomExtremo.tsx": "saneado con sanearSvg",
    "src/components/erp/bordado/portal/automatico/EstacionDeBordado.tsx": "saneado con sanearSvg",
    "src/lib/svg-seguro.ts": "el saneador: sólo lo nombra en su comentario",
    "src/components/flujo/vuelo-al-carrito.ts":
      "marcado propio: sólo números de getBoundingClientRect y un id al azar",
  "src/lib/touch/useMantenerPresionado.ts":
    "marcado propio: una cadena literal fija (el anillo de la presión larga), sin datos",
  };
  const conMarcado: string[] = [];
  const andar = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const ruta = `${dir}/${e.name}`;
      if (e.isDirectory()) andar(ruta);
      else if (
        /\.(ts|tsx)$/.test(e.name) &&
        /dangerouslySetInnerHTML|\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML|document\.write\(/.test(
          readFileSync(ruta, "utf8"),
        )
      )
        conMarcado.push(ruta);
    }
  };
  andar("src");
  const sinCensar = conMarcado.filter((r) => !(r in CENSO));
  comprobar(
    "43 · ningún punto nuevo inserta marcado sin estar censado",
    sinCensar.length === 0,
    sinCensar.join(", "),
  );
}

if (fallas > 0) {
  console.error(`\n${fallas} regla(s) rota(s).`);
  process.exit(1);
}
console.log("\nTodo en orden: SVG seguro.");
