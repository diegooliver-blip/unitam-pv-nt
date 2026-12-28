/* FOTOS PROVISIONALES (Diego, 2026-12-28): ningún modelo del catálogo se queda sin imagen.
 *
 * «Busca en el ERP las fotos de los productos que nos faltan… ponlas de manera PROVISIONAL para que
 * no se queden vacíos los productos sin foto». Para cada modelo que NO está en `src/lib/fotos.ts`
 * (las fotos reales, que no se tocan) se elige, en este orden:
 *
 *  1. «modelo-hermano:<sku>» — la foto real de otro color del MISMO modelo padre (los 10 primeros
 *     caracteres del SKU: mismo corte, misma tela). Se reutilizan sus webp; no se copia nada.
 *  2. «erp-referencia» — el dibujo que el propio NT enseña para ese tipo de prenda:
 *     http://172.16.0.17/POS/ImagenesPrendas/prendas/GruposSolicitud/{Id_Clase}/{vista}.jpg
 *     (VistaGrupoProducto.cs:21; tipo de prenda = pvuTiposPrenda vía skusPadre, vistas =
 *     pvuVistasTiposPrenda.NombreArchivoVista; volcado en datos-reales/derivados/
 *     erp-posiciones-por-prenda.json). Los JPG ya bajados (sólo lectura) viven fuera de git en
 *     datos-reales/derivados/nt-dibujos/{Clase}/{vista}.jpg (scripts/calibrar-modelos/nt/
 *     exportar-dibujos-nt.ts). Se recortan al dibujo y se llevan al encuadre del acervo, igual
 *     que PROYECTO 360 en generar-fotos-sku.mjs, para que los puntos de la familia caigan igual.
 *  3. «modelo-mismo-tipo:<sku>» — la foto real de otro modelo padre del MISMO tipo de prenda del ERP.
 *
 * Lo que no alcanza ninguno se queda sin foto («Foto pendiente», como hasta hoy).
 * Escribe src/lib/fotos-provisionales.ts y public/prendas/referencia/*.webp. Idempotente.
 *
 *   npx tsx scripts/fotos-provisionales.ts
 *
 * NUNCA corre `fotos:generar`. Si una tanda trae la foto real de un modelo, al volver a correr
 * este script ese modelo sale solo de la lista (la real manda).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { FOTOS, type FotoModelo } from "../src/lib/fotos";
import { PRENDAS } from "../src/lib/catalogo-oficial";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIBUJOS =
  process.env.NT_DIBUJOS ??
  join(
    "C:\\Users\\SISTEMAS 11\\Documents\\UNITAM PRUEBA 2 PV-NT",
    "datos-reales",
    "derivados",
    "nt-dibujos",
  );
const DESTINO = join(RAIZ, "public", "prendas", "referencia");
const MODULO = join(RAIZ, "src", "lib", "fotos-provisionales.ts");
const GRANDE = { ancho: 900, alto: 1200, calidad: 78 };
const MINI = { ancho: 420, alto: 560, calidad: 72 };
/* La caja de la prenda en el acervo (la misma CAJA de generar-fotos-sku.mjs). */
const CAJA: Record<string, { w: number; h: number }> = {
  Frente: { w: 0.945, h: 0.818 },
  Espalda: { w: 0.945, h: 0.815 },
  "Lateral derecho": { w: 0.945, h: 0.96 },
  "Lateral izquierdo": { w: 0.945, h: 0.96 },
};

type Tipo = {
  id: number;
  clase: string;
  descripcion: string;
  skusPadre: string[];
  vistas: { archivo: string }[];
};
const POSICIONES = JSON.parse(
  readFileSync(join(RAIZ, "datos-reales", "derivados", "erp-posiciones-por-prenda.json"), "utf8"),
) as { tiposPrenda: Tipo[] };

const vistaDe = (archivo: string): string | null => {
  const a = archivo.toLowerCase();
  if (/espalda|trasera|atras/.test(a)) return "Espalda";
  if (/(lado|lat)[a-z_]*(der)/.test(a)) return "Lateral derecho";
  if (/(lado|lat)[a-z_]*(izq)/.test(a)) return "Lateral izquierdo";
  if (/frente|delantera/.test(a)) return "Frente";
  return null;
};

/* El dibujo, sin su margen blanco, dentro de la caja del acervo y centrado en 3:4. */
async function dibujoEnEncuadre(
  origen: string,
  vista: string,
  ancho: number,
  alto: number,
  calidad: number,
) {
  const recorte = await sharp(origen)
    .flatten({ background: "#ffffff" })
    .trim({ threshold: 18 })
    .toBuffer();
  const caja = CAJA[vista] ?? CAJA.Frente;
  const prenda = await sharp(recorte)
    .resize(Math.round(ancho * caja.w), Math.round(alto * caja.h), { fit: "inside" })
    .toBuffer();
  return sharp({ create: { width: ancho, height: alto, channels: 3, background: "#ffffff" } })
    .composite([{ input: prenda, gravity: "center" }])
    .webp({ quality: calidad })
    .toBuffer();
}

type Entrada = { de: string | null; procedencia: string; tipoErp?: string; foto: FotoModelo };

async function main() {
  mkdirSync(DESTINO, { recursive: true });
  const reales = Object.keys(FOTOS);
  const sinFoto = PRENDAS.filter((p) => p.sku.length === 13 && !FOTOS[p.sku]).map((p) => p.sku);
  const tipoDe = (sku: string) =>
    POSICIONES.tiposPrenda.find((t) => t.skusPadre.includes(sku.slice(0, 10)));
  const masVistas = (a: string, b: string) => FOTOS[b].vistas.length - FOTOS[a].vistas.length;
  const salida: Record<string, Entrada> = {};
  const hechos = new Map<string, string>();
  const sinNada: string[] = [];

  for (const sku of sinFoto) {
    const hermano = reales.filter((k) => k.slice(0, 10) === sku.slice(0, 10)).sort(masVistas)[0];
    if (hermano) {
      salida[sku] = {
        de: hermano,
        procedencia: `modelo-hermano:${hermano}`,
        foto: { ...FOTOS[hermano], acercamiento: undefined, origen: "provisional" },
      };
      continue;
    }
    const tipo = tipoDe(sku);
    const vistas: [string, string][] = [];
    for (const v of tipo?.vistas ?? []) {
      const nombre = vistaDe(v.archivo);
      const jpg = join(DIBUJOS, tipo!.clase, `${v.archivo}.jpg`);
      if (!nombre || vistas.some(([n]) => n === nombre) || !existsSync(jpg)) continue;
      const base = `${tipo!.clase}-${v.archivo}`.replace(/[^A-Za-z0-9_-]/g, "_");
      if (!hechos.has(base)) {
        writeFileSync(
          join(DESTINO, `${base}.webp`),
          await dibujoEnEncuadre(jpg, nombre, GRANDE.ancho, GRANDE.alto, GRANDE.calidad),
        );
        writeFileSync(
          join(DESTINO, `${base}-mini.webp`),
          await dibujoEnEncuadre(jpg, nombre, MINI.ancho, MINI.alto, MINI.calidad),
        );
        hechos.set(base, nombre);
      }
      vistas.push([nombre, `/prendas/referencia/${base}.webp`]);
    }
    const orden = ["Frente", "Espalda", "Lateral derecho", "Lateral izquierdo"];
    vistas.sort((a, b) => orden.indexOf(a[0]) - orden.indexOf(b[0]));
    if (vistas.length && vistas[0][0] === "Frente") {
      salida[sku] = {
        de: null,
        procedencia: "erp-referencia",
        tipoErp: `${tipo!.clase} · ${tipo!.descripcion} (Id_TipoPrenda ${tipo!.id})`,
        foto: {
          principal: vistas[0][1],
          mini: vistas[0][1].replace(/\.webp$/, "-mini.webp"),
          vistas,
          origen: "provisional",
        },
      };
      continue;
    }
    const delTipo = tipo
      ? reales.filter((k) => tipo.skusPadre.includes(k.slice(0, 10))).sort(masVistas)[0]
      : undefined;
    if (delTipo) {
      salida[sku] = {
        de: delTipo,
        procedencia: `modelo-mismo-tipo:${delTipo}`,
        tipoErp: `${tipo!.clase} · ${tipo!.descripcion} (Id_TipoPrenda ${tipo!.id})`,
        foto: { ...FOTOS[delTipo], acercamiento: undefined, origen: "provisional" },
      };
      continue;
    }
    sinNada.push(
      `${sku}${tipo ? ` (tipo ${tipo.id} sin dibujo de frente ni foto)` : " (sin tipo de prenda en el ERP)"}`,
    );
  }

  const cuenta = (p: string) =>
    Object.values(salida).filter((e) => e.procedencia.startsWith(p)).length;
  const resumen = {
    sinFotoReal: sinFoto.length,
    modeloHermano: cuenta("modelo-hermano"),
    erpReferencia: cuenta("erp-referencia"),
    modeloMismoTipo: cuenta("modelo-mismo-tipo"),
    sinNada: sinNada.length,
    dibujosDelErp: hechos.size,
  };
  const texto = `/* ARCHIVO GENERADO — no lo edites a mano. Lo escribe scripts/fotos-provisionales.ts.
 * FOTOS PROVISIONALES (Diego, 2026-12-28): la imagen que se enseña mientras no llega la foto real
 * del modelo. NUNCA pasa por foto real: cada entrada dice de dónde sale (\`procedencia\`) y la
 * pantalla pinta «Foto de referencia» (\`esFotoProvisional\`).
 *   · modelo-hermano:<sku>     foto real de otro color del mismo modelo padre (mismo corte)
 *   · erp-referencia           el dibujo del tipo de prenda que enseña el NT (GruposSolicitud)
 *   · modelo-mismo-tipo:<sku>  foto real de otro modelo del mismo tipo de prenda del ERP
 * \`de\` es el modelo cuya foto (y cuyas medidas de foto) se usan; null en los dibujos del ERP.
 * ${JSON.stringify(resumen)}
 * Sin nada (siguen en «Foto pendiente»): ${sinNada.join(", ") || "ninguno"}
 */
import type { FotoModelo } from "./fotos";

export type FotoProvisional = {
  de: string | null;
  procedencia: string;
  tipoErp?: string;
  foto: FotoModelo;
};

export const FOTOS_PROVISIONALES: Readonly<Record<string, FotoProvisional>> = ${JSON.stringify(salida, null, 2)};

export const RESUMEN_PROVISIONALES = ${JSON.stringify(resumen)} as const;
`;
  writeFileSync(MODULO, texto);
  console.log(resumen);
  if (sinNada.length) console.log("sin nada:", sinNada.join("\n"));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
