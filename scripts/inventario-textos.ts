/* Inventario de textos visibles · v44 · P3 (Diego, 2026-11-30).
 *
 * Cruza dos vías:
 *   · ESTÁTICA: el AST de src/ (`evals/datos/textos-visibles.ts`): texto JSX,
 *     atributos visibles, mensajes que llegan a la pantalla o al PDF, y el
 *     conocimiento en texto de RENO.
 *   · EN VIVO: el `innerText` que guardó el recorrido de Playwright
 *     (`e2e/v44-p3-vocabulario.spec.ts` → test-results/vocabulario/*.txt).
 *
 * Escribe docs/inventario-textos-v44.md. Uso:
 *   npx playwright test e2e/v44-p3-vocabulario.spec.ts --project=horizontal-1920x1080
 *   npx tsx scripts/inventario-textos.ts
 */
import fs from "node:fs";
import path from "node:path";
import {
  extraerConocimientoReno,
  extraerTextos,
  type TextoVisible,
} from "../evals/datos/textos-visibles";
import { LISTA_BLANCA } from "../evals/datos/reglas-vocabulario";
import { TERMINOS_OBSOLETOS } from "../src/lib/textos";
import { CAMBIOS_V44_P3 } from "./cambios-vocabulario-v44";

const RAIZ = process.cwd();
const VIVO = path.join(RAIZ, "test-results", "vocabulario");
const SALIDA = path.join(RAIZ, "docs", "inventario-textos-v44.md");

const CONCEPTOS: { concepto: string; patron: RegExp }[] = [
  { concepto: "Pedido (panel)", patron: /(?<![\p{L}])(carrito|pedido)(?![\p{L}])/iu },
  { concepto: "Personalizar logotipo", patron: /personaliz/i },
  { concepto: "Logotipo", patron: /(?<![\p{L}])(logotipos?|logos?)(?![\p{L}])/iu },
  { concepto: "Bordado (técnica)", patron: /bordad|bordar/i },
  { concepto: "Pedido Fast", patron: /(?<![\p{L}])(fast|express|super ?fast)(?![\p{L}])/iu },
  {
    concepto: "Procedencia",
    patron:
      /(?<![\p{L}])(demo|por confirmar|precio estimado|foto de referencia|foto pendiente)(?![\p{L}])/iu,
  },
  {
    concepto: "Momentos (Armar · Cerrar)",
    patron: /(?<![\p{L}])(armar|cerrar|levantar)(?![\p{L}])/iu,
  },
  { concepto: "Inicio", patron: /(?<![\p{L}])(bienvenida|inicio)(?![\p{L}])/iu },
  { concepto: "Atrás", patron: /(?<![\p{L}])atrás(?![\p{L}])/iu },
  { concepto: "Hoja de la prenda", patron: /(?<![\p{L}])(ficha|hoja de la prenda)(?![\p{L}])/iu },
];

function pantallaDe(archivo: string): string {
  const a = archivo;
  if (a.includes("flujo/paso3/") || a.endsWith("Paso3Bordado.tsx"))
    return "Estudio (Personalizar logotipo)";
  if (a.includes("erp/bordado/portal/")) return "Editar logotipo (arreglo)";
  if (a.includes("flujo/cierre/") || a.endsWith("Paso4Cerrar.tsx") || a.includes("momentos/Cerrar"))
    return "Cerrar";
  if (a.endsWith("Paso0Bienvenida.tsx")) return "Inicio";
  if (
    a.endsWith("Paso1Cliente.tsx") ||
    a.includes("momentos/BloqueCliente") ||
    a.endsWith("lib/momentos.ts")
  )
    return "Datos del cliente";
  if (
    a.endsWith("Paso2Prendas.tsx") ||
    a.includes("TarjetaPrenda") ||
    a.includes("components/ficha/")
  )
    return "Prendas · hoja de la prenda";
  if (
    a.endsWith("CarritoHoja.tsx") ||
    a.endsWith("SeleccionBordado.tsx") ||
    a.endsWith("EditorDePartida.tsx")
  )
    return "Pedido (panel)";
  if (a.endsWith("Header.tsx") || a.includes("components/tela/")) return "Encabezado";
  if (a.includes("lib/pdf/") || a.endsWith("DocumentoPedido.tsx")) return "PDF del pedido";
  if (a.includes("lib/reno")) return "RENO";
  if (a.includes("routes/logotipo") || a.includes("routes/subir"))
    return "Subir logotipo (celular / ruta suelta)";
  if (a.includes("alertas/")) return "Avisos";
  if (a.startsWith("src/lib/")) return "Mensaje (lógica)";
  if (a.startsWith("src/server/")) return "Servidor";
  return "Otra";
}

const md = (s: string) => s.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();

function decision(t: TextoVisible): string {
  if (t.archivo === "src/lib/textos.ts") return "glosario (fuente única del término)";
  const cambio = CAMBIOS_V44_P3.find(
    (c) => c.clave !== "" && t.archivo === c.archivo && t.texto.includes(c.clave),
  );
  if (cambio) return `cambiado (antes «${cambio.antes}»)`;
  const o = TERMINOS_OBSOLETOS.find((x) => x.patron.test(t.texto));
  if (o) {
    const e = LISTA_BLANCA.find(
      (l) => t.archivo.startsWith(l.archivo) && (!l.texto || t.texto.includes(l.texto)),
    );
    if (e) return `lista blanca: ${e.porque}`;
    return `CAMBIAR → ${o.usar}`;
  }
  return "se queda";
}

const textos = [...extraerTextos(RAIZ), ...extraerConocimientoReno(RAIZ)];
const conConcepto = textos
  .map((t) => ({ t, c: CONCEPTOS.filter((x) => x.patron.test(t.texto)).map((x) => x.concepto) }))
  .filter((x) => x.c.length > 0 && !x.t.archivo.startsWith("src/server/"));

const porTipo: Record<string, number> = {};
const porPantalla: Record<string, number> = {};
for (const t of textos) {
  porTipo[t.tipo] = (porTipo[t.tipo] ?? 0) + 1;
  const p = pantallaDe(t.archivo);
  porPantalla[p] = (porPantalla[p] ?? 0) + 1;
}
const decisiones: Record<string, number> = {};
for (const { t } of conConcepto) {
  const d = decision(t)
    .replace(/ \(antes.*$/, "")
    .replace(/:.*$/, "");
  decisiones[d] = (decisiones[d] ?? 0) + 1;
}

const vivos = fs.existsSync(VIVO)
  ? fs
      .readdirSync(VIVO)
      .filter((f) => f.endsWith(".txt"))
      .sort()
  : [];
const hallazgosVivo = fs.existsSync(path.join(VIVO, "hallazgos.json"))
  ? (JSON.parse(fs.readFileSync(path.join(VIVO, "hallazgos.json"), "utf8")) as {
      pantalla: string;
      tipo: string;
      detalle: string;
    }[])
  : [];

const l: string[] = [];
l.push("# Inventario de textos visibles · v44 · P3");
l.push("");
l.push(
  "Generado por `scripts/inventario-textos.ts` (no se edita a mano). Orden de Diego del 2026-11-30: " +
    "«Algunos botones y secciones tienen títulos con palabras clave de versiones anteriores, se debe de " +
    "actualizar para que todo el proceso tenga lógica.» Glosario: `docs/glosario.md`; módulo: " +
    "`src/lib/textos.ts`; barandal: `npm run datos:probar:vocabulario`.",
);
l.push("");
l.push("## Cifras");
l.push("");
l.push(
  `- Textos visibles leídos del AST de src/ y de las guías de RENO: **${textos.length}** en ${new Set(textos.map((t) => t.archivo)).size} archivos.`,
);
l.push(
  `- Por tipo: ${Object.entries(porTipo)
    .map(([k, v]) => `${k} ${v}`)
    .join(" · ")}.`,
);
l.push(`- Con un concepto del glosario (tabla de abajo): **${conConcepto.length}**.`);
l.push(
  `- Decisión sobre esos: ${Object.entries(decisiones)
    .map(([k, v]) => `${k} ${v}`)
    .join(" · ")}.`,
);
l.push(
  `- Cambios aplicados en esta entrega (antes → después): **${CAMBIOS_V44_P3.length}** (ver docs/glosario.md).`,
);
l.push(
  `- Recorrido en vivo: ${vivos.length} pantallas guardadas; ${hallazgosVivo.length} hallazgos (${hallazgosVivo.filter((h) => h.pantalla !== "estudio").length} fuera del estudio).`,
);
l.push("");
l.push("| Pantalla | Textos |");
l.push("| --- | ---: |");
for (const [k, v] of Object.entries(porPantalla).sort((a, b) => b[1] - a[1]))
  l.push(`| ${k} | ${v} |`);
l.push("");
l.push("## En vivo (Playwright, 1920 × 1080)");
l.push("");
l.push(
  "Lo que se ve en cada pantalla del recorrido bienvenida → alta → catálogo → hoja de la prenda → " +
    "Pedido → estudio → cierre → comprobante (`e2e/v44-p3-vocabulario.spec.ts`). Cada renglón es una " +
    "línea distinta del `innerText`, con los conceptos del glosario que toca.",
);
for (const f of vivos) {
  const nombre = f.replace(/\.txt$/, "");
  const lineas = [
    ...new Set(
      fs
        .readFileSync(path.join(VIVO, f), "utf8")
        .split(/\r?\n/)
        .map((x) => x.trim())
        .filter((x) => /[A-Za-zÁÉÍÓÚÑáéíóúñ]{2,}/.test(x)),
    ),
  ];
  l.push("");
  l.push(`### ${nombre} · ${lineas.length} líneas`);
  l.push("");
  l.push("| Texto | Conceptos | Obsoleto |");
  l.push("| --- | --- | --- |");
  for (const x of lineas) {
    const c = CONCEPTOS.filter((k) => k.patron.test(x)).map((k) => k.concepto);
    const o = TERMINOS_OBSOLETOS.find((k) => k.patron.test(x));
    l.push(`| ${md(x).slice(0, 140)} | ${c.join(", ") || "—"} | ${o ? `sí → ${o.usar}` : "no"} |`);
  }
}
if (hallazgosVivo.length) {
  l.push("");
  l.push("### Hallazgos del recorrido");
  l.push("");
  for (const h of hallazgosVivo) l.push(`- ${h.pantalla} · ${h.tipo} · ${md(h.detalle)}`);
}
l.push("");
l.push("## Estático: textos con un concepto del glosario");
l.push("");
l.push("| Texto | Pantalla | Tipo | Archivo | Concepto | Decisión |");
l.push("| --- | --- | --- | --- | --- | --- |");
for (const { t, c } of conConcepto) {
  l.push(
    `| ${md(t.texto).slice(0, 120)} | ${pantallaDe(t.archivo)} | ${t.tipo}${t.donde ? `:${t.donde}` : ""} | ${t.archivo}:${t.linea} | ${c.join(", ")} | ${md(decision(t))} |`,
  );
}
l.push("");
fs.writeFileSync(SALIDA, l.join("\n"), "utf8");
console.log(
  `inventario: ${textos.length} textos, ${conConcepto.length} con concepto, ${vivos.length} pantallas en vivo → ${path.relative(RAIZ, SALIDA)}`,
);
