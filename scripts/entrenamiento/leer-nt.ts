import { cargarEnvLocal, leerConfig } from "../../bridge/config";
import { crearConsultorSql } from "../../bridge/consultar-catalogo";

/* LO QUE GUARDÓ EL NT de un pedido PB, resumido y con las coherencias que el
 * entrenamiento ya aprendió a revisar.   npx tsx scripts/entrenamiento/leer-nt.ts 10605 */
cargarEnvLocal();
const q = crearConsultorSql(leerConfig().sql!);
const folio = Number(process.argv[2]);
const sql = (texto: string) => q({ nombre: "leer", texto, parametros: [], timeoutMs: 60_000 });
const ped = `cve_sucursal='PRUEBAS' AND serie='PB' AND folio=${folio}`;
const t = (v: unknown) => (typeof v === "string" ? v.trim() : v);
type F = Record<string, unknown>;
const [enc] = (await sql(`SELECT TOP 500 * FROM pvpedidos WITH (NOLOCK) WHERE ${ped}`)) as F[];
if (!enc) throw new Error(`No hay PB ${folio}`);
const mod = (await sql(
  `SELECT TOP 500 * FROM pvpedmod WITH (NOLOCK) WHERE ${ped} ORDER BY num_part`,
)) as F[];
const kit = (await sql(
  `SELECT TOP 500 * FROM pvPedKitLog WITH (NOLOCK) WHERE ${ped} ORDER BY num_part`,
)) as F[];
const logos = [...new Set(kit.map((k) => t(k.logo) as string))];
const cat = logos.length
  ? ((await sql(
      `SELECT TOP 500 * FROM pvcatlogotipos WITH (NOLOCK) WHERE cve_sucursal='PRUEBAS' AND cve_logo IN (${logos.map((l) => `'${l}'`).join(",")})`,
    )) as F[])
  : [];
const nom = (await sql(`SELECT TOP 500 * FROM pvpednombre WITH (NOLOCK) WHERE ${ped}`)) as F[];
console.log(
  `PB ${folio} · ${t(enc.cve_cte)} · lista ${t(enc.cve_lp)} · subtotal ${enc.subtotal} · iva ${enc.iva} · total ${enc.total} · apartado ${enc.monto_apartado} · status ${t(enc.status)}`,
);
for (const m of mod)
  console.log(
    `  ${t(m.num_part)} ${t(m.clave)} ${t(m.talla)} ×${m.cantidad} @${m.preciou} = ${m.total} ${t(m.cve_lp)}`,
  );
for (const k of kit)
  console.log(
    `  kit ${t(k.num_part)} ${t(k.logo)} pos ${t(k.cve_posic)} ${t(k.cve_logotipo)} ${t(k.cve_linea)}/${t(k.cve_sublinea)} ×${k.cantidad} @${k.preciou} ${t(k.cve_gpo_gp)}`,
  );
for (const c of cat)
  console.log(
    `  logo ${t(c.cve_logo)} «${t(c.descripcion)}» ${t(c.ancho)}×${t(c.alto)} ${t(c.tipo_Logo)} ${t(c.tamano)} ${t(c.cve_tamano)} hilos ${t(c.num_hilos)} tela ${t(c.cve_tipotela)} item ${t(c.ITEMNMBR)} img ${c.FechaImagen ? "sí" : "NO"}`,
  );
for (const n of nom)
  console.log(
    `  texto ${JSON.stringify(Object.fromEntries(Object.entries(n).map(([a, b]) => [a, t(b)])))}`,
  );

/* Coherencias. */
const malas: string[] = [];
const r2 = (n: number) => Math.round(n * 100) / 100;
const sumaMod = r2(mod.reduce((a, m) => a + Number(m.total), 0));
const sumaKit = r2(kit.reduce((a, k) => a + Number(k.total), 0));
if (Math.abs(r2(sumaMod + sumaKit) - Number(enc.subtotal)) > 0.02)
  malas.push(`subtotal ${enc.subtotal} ≠ prendas ${sumaMod} + bordados ${sumaKit}`);
const ESC: Record<string, string> = { LG001A: "Chico", LG001C: "Mediano", LG001B: "Grande" };
for (const c of cat) {
  const usos = kit.filter((k) => t(k.logo) === t(c.cve_logo));
  const claves = [...new Set(usos.map((k) => t(k.cve_logotipo)))];
  if (claves.length === 1 && t(c.cve_tamano) !== claves[0])
    malas.push(`${t(c.cve_logo)}: alta ${t(c.cve_tamano)} pero el kit cobra ${claves[0]}`);
  const esc = ESC[t(c.cve_tamano) as string];
  if (esc && esc !== t(c.tamano))
    malas.push(`${t(c.cve_logo)}: tamano «${t(c.tamano)}» con clave ${t(c.cve_tamano)}`);
  if (usos.some((k) => t(k.cve_gpo_gp) === "PT_GORRA") && t(c.tipo_Logo) !== "Gorra")
    malas.push(`${t(c.cve_logo)}: va en gorra con técnica «${t(c.tipo_Logo)}» (el NT usa «Gorra»)`);
  if (!c.FechaImagen) malas.push(`${t(c.cve_logo)}: sin imagen`);
}
console.log(
  malas.length ? `INCOHERENCIAS:\n  - ${malas.join("\n  - ")}` : "Coherencias: todo en orden.",
);
process.exit(0);
