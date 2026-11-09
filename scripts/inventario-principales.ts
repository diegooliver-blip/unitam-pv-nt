import datosPorPrenda from "../datos-reales/derivados/erp-posiciones-por-prenda.json";
import { writeFileSync } from "node:fs";
import { posicionesDelMapa } from "@/lib/mapa-de-posiciones";
import { usosDePosicionEnLaPrenda } from "@/lib/erp/uso-reciente";
import {
  marcasPrincipalesDeLaPrenda,
  tipoDePrenda,
  type PosicionesPorPrenda,
} from "@/lib/erp/posiciones-por-prenda";
import { candidataDe, posicionPrincipal, posicionesDeLaZona } from "@/lib/posicion-principal";
import { PRENDAS } from "@/lib/catalogo-oficial";

/* INVENTARIO v44: por tipo de prenda del ERP y zona, la posición principal que
 * da `posicionPrincipal` y el criterio que la eligió. Las que salieron SIN marca
 * `EnListado` del ERP («por default») van aparte para que Diseño las valide.
 * Correr: `npx tsx scripts/inventario-principales.ts` → docs/v44-principales-por-zona.md */
const datos = datosPorPrenda as unknown as PosicionesPorPrenda;
type Fila = {
  tipo: string;
  zona: string;
  vista: string;
  n: number;
  clave: string | null;
  criterio: string;
  desempate: string;
  descripcion: string;
  skus: number;
};
const porLlave = new Map<string, Fila>();
let zonasPrenda = 0;
for (const sku of [...new Set(PRENDAS.map((p) => p.sku))]) {
  const mapa = posicionesDelMapa(sku);
  if (!mapa.length) continue;
  const tipo = tipoDePrenda(datos, sku);
  const marcas = marcasPrincipalesDeLaPrenda(datos, sku);
  const { usos } = usosDePosicionEnLaPrenda(sku);
  for (const f of mapa) {
    zonasPrenda++;
    const zona = posicionesDeLaZona(f, sku);
    const r = posicionPrincipal(zona.map((x) => candidataDe(x, sku, marcas, usos)));
    const t = tipo ? `${tipo.id} ${tipo.descripcion}` : "(sin tipo en el ERP)";
    const k = `${t}|${f.nombre}|${r.clave}`;
    const ya = porLlave.get(k);
    if (ya) ya.skus++;
    else
      porLlave.set(k, {
        tipo: t,
        zona: f.nombre,
        vista: f.vista,
        n: zona.length,
        clave: r.clave,
        criterio: r.clave ? r.criterio : "sin principal",
        desempate: r.clave ? r.desempate : r.motivo,
        descripcion: zona.find((x) => x.clave === r.clave)?.descripcion ?? "",
        skus: 1,
      });
  }
}
const filas = [...porLlave.values()].sort(
  (a, b) => a.tipo.localeCompare(b.tipo) || a.zona.localeCompare(b.zona),
);
const linea = (f: Fila) =>
  `| ${f.tipo} | ${f.vista} | ${f.zona} | ${f.n} | ${f.clave ?? "—"} | ${f.descripcion.replace(/\|/g, "/")} | ${f.criterio} · ${f.desempate} | ${f.skus} |`;
const cab =
  "| Tipo de prenda (ERP) | Vista | Zona | Posiciones en la zona | Principal | Descripción del ERP | Criterio · desempate | SKUs |\n|---|---|---|---:|---|---|---|---:|";
const porDefault = filas.filter((f) => f.criterio !== "marcada-en-el-erp");
const conteo = (c: string) => filas.filter((f) => f.criterio === c).length;
writeFileSync(
  "docs/v44-principales-por-zona.md",
  `# v44 · Posición principal por zona (generado)

Generado por \`scripts/inventario-principales.ts\` con \`posicionPrincipal\` (\`src/lib/posicion-principal.ts\`)
sobre los datos reales (\`erp-posiciones-por-prenda.json\`, rs1 de \`spu_RegionesPrendaPosic_Sel\`; uso real
\`uso-por-prenda-6m.json\`). ${zonasPrenda} zonas de prenda (SKU × zona) agrupadas en ${filas.length} combinaciones tipo × zona × principal.

- Con marca \`EnListado\` del ERP: **${conteo("marcada-en-el-erp")}**
- Por default (sin marca: la no variante de más uso): **${conteo("no-variante")}** — para que Diseño las valide
- Sin principal (la zona no tiene posición de logotipo): **${conteo("sin principal")}**

## Para validar por Diseño (principal por default)

${cab}
${porDefault.map(linea).join("\n")}

## Todas

${cab}
${filas.map(linea).join("\n")}
`,
);
console.log({
  zonasPrenda,
  combinaciones: filas.length,
  marcadas: conteo("marcada-en-el-erp"),
  porDefault: conteo("no-variante"),
  sinPrincipal: conteo("sin principal"),
});
