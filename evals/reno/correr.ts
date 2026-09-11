import { responder, type Ctx, type Logo } from "@/lib/reno";
import { POSICIONES_PREVIA } from "@/lib/bordado";
import { HERRAMIENTAS, PROHIBIDAS } from "@/lib/reno/herramientas";
import { CASOS, type Caso } from "./casos";

/* Corredor del set de evaluación. `npm run evals:reno`.
 *
 * No llama a ningún modelo ni a la red: el motor de RENO es determinista y
 * corre en la propia tablet, así que esta suite se puede exigir en cada
 * commit. Califica dos cosas por caso, como manda el protocolo: la acción
 * elegida y sus argumentos.
 *
 * Además audita la frontera de permisos: si algún día alguien agregara una
 * herramienta para firmar, confirmar o tocar precios, esta prueba falla. Es la
 * red que convierte la regla en algo que no se puede violar por descuido.
 */

const clave = (n: string) => POSICIONES_PREVIA.find((p) => p.nombre === n)?.clave ?? n;
const LOGO: Logo = { clave: "LN14787B", nombre: "IMSS GOBIERNO", arte: 1 };

function ctxDe(c: Caso): Ctx {
  const s = {
    paso: 2,
    conPartidas: true,
    conLogo: false,
    conVariosLogos: false,
    esperandoPosicion: false,
    esperandoTamano: false,
    ...(c.situacion ?? {}),
  };
  const puestas = s.conVariosLogos
    ? [clave("Pecho derecho"), clave("Espalda"), clave("Manga")]
    : s.conLogo
      ? [clave("Pecho derecho")]
      : [];
  return {
    paso: s.paso,
    conPartidas: s.conPartidas,
    piezas: s.conPartidas ? 13 : 0,
    total: s.conPartidas ? 4210.5 : 0,
    pendiente: s.esperandoPosicion
      ? { que: "posicion", logo: LOGO, tipoLogo: null, tamano: null }
      : s.esperandoTamano
        ? { que: "tamano", logo: LOGO, posiciones: [clave("Espalda")], tipoLogo: null }
        : null,
    logoActual: s.conLogo ? LOGO : null,
    tamanoActual: s.conLogo ? "chico" : null,
    posicionesConLogo: puestas,
    tallasCapturadas: s.conPartidas ? [{ partidaId: "par_1", talla: "0M", cantidad: 4 }] : [],
  };
}

type Fallo = { caso: Caso; motivo: string };

const fallos: Fallo[] = [];
const porFamilia = new Map<string, { total: number; ok: number }>();

for (const c of CASOS) {
  const r = responder(c.dice, "MENUDEO", ctxDe(c));
  const tipo = r.accion?.tipo ?? null;
  const f = porFamilia.get(c.familia) ?? { total: 0, ok: 0 };
  f.total += 1;
  let bien = true;

  if (tipo !== c.espera) {
    fallos.push({
      caso: c,
      motivo: `esperaba accion ${c.espera ?? "ninguna"}, dio ${tipo ?? "ninguna"}`,
    });
    bien = false;
  }

  if (bien && c.args) {
    const a = r.accion as Record<string, unknown> | undefined;
    if (c.args.posiciones != null) {
      const n = Array.isArray(a?.["posiciones"]) ? (a["posiciones"] as unknown[]).length : -1;
      if (n !== c.args.posiciones) {
        fallos.push({ caso: c, motivo: `esperaba ${c.args.posiciones} posiciones, dio ${n}` });
        bien = false;
      }
    }
    if (c.args.tamano != null && a?.["tamano"] !== c.args.tamano) {
      fallos.push({
        caso: c,
        motivo: `esperaba tamano ${c.args.tamano}, dio ${String(a?.["tamano"])}`,
      });
      bien = false;
    }
    if ("consulta" in c.args && a && "consulta" in a && a["consulta"] !== c.args.consulta) {
      fallos.push({
        caso: c,
        motivo: `esperaba consulta ${String(c.args.consulta)}, dio ${String(a["consulta"])}`,
      });
      bien = false;
    }
  }

  if (bien && c.dice_que && !r.texto.toLowerCase().includes(c.dice_que.toLowerCase())) {
    fallos.push({ caso: c, motivo: `la respuesta no menciona "${c.dice_que}"` });
    bien = false;
  }

  if (bien) f.ok += 1;
  porFamilia.set(c.familia, f);
}

/* ── Auditoría de la frontera de permisos ─────────────────────────────── */
const invasoras = HERRAMIENTAS.filter((h) => (PROHIBIDAS as readonly string[]).includes(h.nombre));
const sinDescripcion = HERRAMIENTAS.filter((h) => h.descripcion.split(". ").length < 3);
const sinEsquemaEstricto = HERRAMIENTAS.filter((h) => h.esquema.additionalProperties !== false);

console.log("\nRENO · set de evaluacion");
console.log("=".repeat(58));
for (const [familia, f] of porFamilia) {
  const pct = Math.round((f.ok / f.total) * 100);
  console.log(
    `  ${familia.padEnd(12)} ${String(f.ok).padStart(3)}/${String(f.total).padEnd(3)}  ${pct} %`,
  );
}
const ok = CASOS.length - fallos.length;
console.log("-".repeat(58));
console.log(`  TOTAL        ${ok}/${CASOS.length}  ${Math.round((ok / CASOS.length) * 100)} %`);

console.log("\nFrontera de permisos");
console.log(`  herramientas declaradas: ${HERRAMIENTAS.length}`);
console.log(`  herramientas prohibidas que existen: ${invasoras.length} (debe ser 0)`);
console.log(`  sin descripcion suficiente: ${sinDescripcion.length} (debe ser 0)`);
console.log(`  sin esquema estricto: ${sinEsquemaEstricto.length} (debe ser 0)`);

if (fallos.length > 0) {
  console.log("\nFallos");
  for (const f of fallos) console.log(`  · [${f.caso.familia}] "${f.caso.dice}" -> ${f.motivo}`);
}

const rojo = invasoras.length + sinDescripcion.length + sinEsquemaEstricto.length;
if (rojo > 0) {
  console.error("\nLa frontera de permisos esta violada. Esto no se negocia.");
  process.exit(1);
}
process.exit(fallos.length > 0 ? 1 : 0);
