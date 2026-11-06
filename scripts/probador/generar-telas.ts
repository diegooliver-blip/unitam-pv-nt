/* PROBADOR DE TELAS · pieza 3 · el catálogo REAL de telas.
 *
 *   npx tsx scripts/probador/generar-telas.ts
 *
 * Escribe datos-reales/derivados/probador-telas.json. Nada se inventa:
 *  - el TEJIDO sale de la tela que el ERP le asigna al SKU padre
 *    (`erp-tela-por-sku.json`, viTelasArticulo) con la tabla `REGLAS_TELA` de
 *    abajo; si el SKU no tiene tela en el ERP, del tipo de prenda del ERP
 *    (`REGLAS_TIPO_PRENDA`), y lo que no cae en ninguna se EXCLUYE y se lista;
 *  - el COLOR se MIDE en la foto real de catálogo (`public/prendas/<SKU13>-frente.webp`):
 *    mediana de una ventana de tela plana (pecho del lado contrario a la tapeta,
 *    lejos de cuello, botones y orillas), descartando el fondo casi blanco
 *    cuando la ventana no es toda blanca y las sombras/brillos fuertes (se
 *    quedan los píxeles entre el percentil 25 y 75 de luminancia);
 *  - colores casi iguales del mismo tejido (ΔE00 < 4) se funden en uno, y el
 *    fundido conserva la lista de SKUs que lo comparten.
 * Determinista: mismo insumo, mismo JSON (orden fijo, sin fechas de corrida).
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { PRENDAS } from "@/lib/catalogo-oficial";
import type { Tejido } from "@/lib/probador-telas/tipos";
import { deltaE00 } from "@/lib/probador-telas/color";

const RAIZ = process.cwd();
const ERP = JSON.parse(
  fs.readFileSync(path.join(RAIZ, "datos-reales/derivados/erp-tela-por-sku.json"), "utf8"),
) as {
  tipos: Record<string, [string, string, string, string]>;
  sku: Record<string, number>;
  telas: Record<string, [string, string, number][]>;
};
const MUESTRA = JSON.parse(
  fs.readFileSync(path.join(RAIZ, "datos-reales/derivados/erp-telas-de-muestra.json"), "utf8"),
) as { tiposTela: { clave: string; tipoTela: string }[] };

/* ── 1. Tela del ERP (nombre de viTelasArticulo) → tejido ───────────────────
 * Se evalúan en orden; la primera que casa gana. `null` = no es tela de
 * cuerpo (avío: entretela, cuello/puño tejido) o no hay tejido que la dibuje. */
type Regla = { patron: RegExp; tejido: Tejido | null; razon: string };
export const REGLAS_TELA: Regla[] = [
  {
    patron: /TERMOFLEX|INTERPLUS|PELLON|PRETINA|ENTRETELA/,
    tejido: null,
    razon: "avío (entretela/pretina), no es la cara de la prenda",
  },
  { patron: /CARDIGAN/, tejido: null, razon: "cuello/puño tejido de la playera, no el cuerpo" },
  { patron: /PIQUE|POQUETIN/, tejido: "pique", razon: "piqué de playera polo" },
  {
    patron: /DEPORTIVO|DRY/,
    tejido: "jersey",
    razon: "poliéster deportivo = dry action, punto liso",
  },
  { patron: /INTERLOCK|JERSEY/, tejido: "jersey", razon: "punto liso de playera" },
  { patron: /MEZCLILLA|DENIM/, tejido: "mezclilla", razon: "sarga de algodón índigo" },
  {
    patron:
      /GABARDINA|GAB[ .]|BORUS|LIVERPOOL|TWILL|LINCOLN|LONDON|CONQUERER|DALLAS|ORLEANS|EVERTON|MISSOURI/,
    tejido: "gabardina",
    razon: "gabardina / sarga (Borus y Liverpool son gabardinas en pvcattiptela 04 y 05)",
  },
  {
    patron: /OXF|OXFORD|HOBART|PIN POINT|POLIOXF|POLO 100%/,
    tejido: "oxford",
    razon: "oxford de camisa (pvcattiptela 01 POLO OXFORD, 02 POLYOXFORD, 06 SUPEROXFORD)",
  },
  { patron: /LINO/, tejido: "lino", razon: "lino (pvcattiptela 08 LINO TAMPA, 15 INDOLINO)" },
  { patron: /NYLON|PVC|PLASTIF/, tejido: "nylon", razon: "nylon / plastificado (pvcattiptela 14)" },
  { patron: /MALLA/, tejido: "malla", razon: "malla" },
  { patron: /FOAMY/, tejido: "foamy", razon: "foamy de gorra" },
  {
    patron:
      /TERGAL|POLIESTER|POLYESTER|DIAMANTE|TAFETAN|POPELINA|MINI MASCOTA|MASCOTA|LANCASTER|ATENAS|APOLO|GRECIA|ROYAL|AMBASS|CAMBRIDGE|SENEGAL|GALILEO|CALI |CENTURY|MANCHESTER|MONTEVIDEO|JAGGER|MACK/,
    tejido: "popelina",
    razon: "tafetán liso de poliéster o mezcla (pvcattiptela 07 TERGAL, 12 DIAMANTE, 13 POLIESTER)",
  },
];

/* ── 2. Si el SKU no tiene tela en el ERP: el tipo de prenda del ERP ────── */
export const REGLAS_TIPO_PRENDA: Regla[] = [
  {
    patron: /FOAMY/,
    tejido: "foamy",
    razon: "GORRA Foamy con Malla: el frente donde va el logotipo es foamy",
  },
  { patron: /CHALECO DE MALLA/, tejido: "malla", razon: "chaleco de malla" },
  {
    patron: /PLASTIFICADO|ROMPEVIENTOS|RAIN/,
    tejido: "nylon",
    razon: "chamarra plastificada / rompevientos",
  },
  { patron: /DRY ACTION|CUELLO REDONDO/, tejido: "jersey", razon: "playera de punto liso" },
  { patron: /POLO/, tejido: "pique", razon: "playera / gorra tipo polo (pvcattiptela 16 y 18)" },
];

/* ── 3. Los 22 tipos de pvcattiptela → tejido (la tabla que se reporta) ── */
const TIPO_PVCAT: Record<string, { tejido: Tejido | null; razon: string }> = {
  "POLO OXFORD": { tejido: "oxford", razon: "oxford" },
  POLYOXFORD: { tejido: "oxford", razon: "oxford poliéster/algodón" },
  MEZCLILLA: { tejido: "mezclilla", razon: "mezclilla" },
  "GABARDINA BORUS": { tejido: "gabardina", razon: "gabardina" },
  "GABARDINA LIVERPOOL": { tejido: "gabardina", razon: "gabardina" },
  "LINEA DE ORO SUPEROXFORD": { tejido: "oxford", razon: "superoxford" },
  "TERGAL CATALAN": { tejido: "popelina", razon: "tergal: tafetán liso de poliéster" },
  "LINO TAMPA": { tejido: "lino", razon: "lino" },
  TIBURON: { tejido: null, razon: "el ERP no dice qué tejido es «Tiburón»; no se adivina" },
  GABARDINAS: { tejido: "gabardina", razon: "gabardina" },
  "GABARDINA IGNIFUGA": { tejido: "gabardina", razon: "gabardina" },
  "DIAMANTE 80/20": { tejido: "popelina", razon: "tafetán 80/20" },
  POLIESTER: { tejido: "popelina", razon: "tafetán de poliéster" },
  "100 % NYLON": { tejido: "nylon", razon: "nylon" },
  INDOLINO: { tejido: "lino", razon: "lino" },
  "PLAYERA TIPO POLO": { tejido: "pique", razon: "piqué de polo" },
  "PLAYERA CUELLO REDONDO": { tejido: "jersey", razon: "punto liso" },
  "GORRAS TIPO POLO": { tejido: "pique", razon: "gorra de piqué" },
  "GORRAS TIPO SANWICH": {
    tejido: null,
    razon: "el sándwich es la visera, no la tela del frente; no se adivina",
  },
  "GORRA ALGODON PEINADO SIN REF.": {
    tejido: null,
    razon: "algodón peinado de gorra: ningún tejido del render lo representa",
  },
  "GORRA ALGODON PEINADO COMBINADA": {
    tejido: null,
    razon: "algodón peinado de gorra: ningún tejido del render lo representa",
  },
};

/* Por qué un tejido puede quedar sin colores: se declara, no se rellena. */
const MOTIVO_VACIO: Partial<Record<Tejido, string>> = {
  nylon:
    "ninguna prenda de nylon / plastificado tiene foto real de catálogo (los modelos sin foto no se ofrecen, ESCONDER_SIN_FOTO)",
  malla:
    "ninguna prenda de malla tiene foto real con tejido en el ERP: las gorras no están en pvuTiposPrendaDetalle o viTelasArticulo no les da tela",
  foamy:
    "ninguna gorra foamy tiene foto real con tipo de prenda en el ERP (pvuTiposPrendaDetalle no la trae)",
};

const ORDEN_TEJIDO: Tejido[] = [
  "pique",
  "jersey",
  "oxford",
  "gabardina",
  "mezclilla",
  "popelina",
  "lino",
  "nylon",
  "malla",
  "foamy",
];

const hex = (c: number[]) =>
  "#" +
  c
    .map((v) => Math.round(v).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();

/* Ventana de tela plana, en fracción de la foto de frente (900×1200 máx.). */
const ZONA = { x0: 0.56, x1: 0.72, y0: 0.36, y1: 0.56 };

async function medir(archivo: string): Promise<number[] | null> {
  const { data, info } = await sharp(archivo)
    .removeAlpha()
    .resize(180, 240, { fit: "fill" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const px: number[][] = [];
  for (let y = Math.floor(ZONA.y0 * info.height); y < ZONA.y1 * info.height; y++)
    for (let x = Math.floor(ZONA.x0 * info.width); x < ZONA.x1 * info.width; x++) {
      const i = (y * info.width + x) * 3;
      px.push([data[i], data[i + 1], data[i + 2]]);
    }
  const blanco = (p: number[]) => Math.min(...p) > 238;
  const tela = px.filter((p) => !blanco(p));
  const usar = tela.length >= px.length * 0.5 ? tela : px; // prenda blanca: la ventana es toda tela
  if (usar.length < 50) return null;
  const lum = (p: number[]) => 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];
  const ord = [...usar].sort((a, b) => lum(a) - lum(b));
  const medio = ord.slice(Math.floor(ord.length * 0.25), Math.ceil(ord.length * 0.75));
  const med = (k: number) => {
    const v = medio.map((p) => p[k]).sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)];
  };
  return [med(0), med(1), med(2)];
}

const titulo = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase());

async function main() {
  const tipoDe = (padre: string) => ERP.tipos[String(ERP.sku[padre])] ?? null;
  type Fila = {
    sku: string;
    tejido: Tejido;
    colorHex: string;
    rgb: number[];
    tipoTelaErp: string | null;
    origenTejido: string;
    prenda: string;
    color: string;
    foto: string;
  };
  const filas: Fila[] = [];
  const excluidos: { sku: string; motivo: string }[] = [];
  const usadas = new Map<string, { tejido: Tejido | null; razon: string; skus: number }>();

  const conFoto = PRENDAS.filter((p) => p.foto && p.sku.length === 13).sort((a, b) =>
    a.sku.localeCompare(b.sku),
  );
  for (const p of conFoto) {
    const padre = p.sku.slice(0, 10);
    const telas = ERP.telas[padre] ?? [];
    let tejido: Tejido | null = null;
    let tipoTelaErp: string | null = null;
    let origenTejido = "";
    const cuerpo: { nombre: string; regla: Regla }[] = [];
    for (const [, nombre] of telas) {
      const regla = REGLAS_TELA.find((r) => r.patron.test(nombre));
      const u = usadas.get(nombre) ?? {
        tejido: regla?.tejido ?? null,
        razon: regla?.razon ?? "ninguna regla la reconoce: no se adivina",
        skus: 0,
      };
      u.skus++;
      usadas.set(nombre, u);
      if (regla?.tejido) cuerpo.push({ nombre, regla });
    }
    const tejidos = [...new Set(cuerpo.map((c) => c.regla.tejido))];
    if (tejidos.length === 1) {
      tejido = tejidos[0];
      tipoTelaErp =
        cuerpo.length === 1
          ? cuerpo[0].nombre
          : cuerpo
              .map((c) => c.nombre)
              .sort()
              .join(" | ");
      origenTejido = `viTelasArticulo del SKU padre ${padre}: ${cuerpo[0].regla.razon}`;
    } else if (tejidos.length > 1) {
      /* Varias telas de cuerpo de tejidos distintos (el ERP las da por color y
       * no dice cuál es de qué color): sólo se resuelve si el tipo de prenda
       * del ERP señala uno de ellos (p. ej. «PLAYERA Polo» → piqué). */
      const tipo = tipoDe(padre);
      const desc = tipo ? `${tipo[1]} ${tipo[2]}`.toUpperCase() : "";
      const porTipo = desc ? REGLAS_TIPO_PRENDA.find((r) => r.patron.test(desc))?.tejido : null;
      /* Si no, manda el tejido que usa la gran mayoría de los artículos de
       * ese SKU padre (tercer dato de viTelasArticulo, ≥ 2/3). */
      const peso = new Map<Tejido, number>();
      for (const [, nombre, n] of telas) {
        const t = REGLAS_TELA.find((r) => r.patron.test(nombre))?.tejido;
        if (t) peso.set(t, (peso.get(t) ?? 0) + n);
      }
      const totalPeso = [...peso.values()].reduce((x, y) => x + y, 0);
      const [mayor, pesoMayor] = [...peso.entries()].sort((x, y) => y[1] - x[1])[0] ?? [null, 0];
      if (porTipo && tejidos.includes(porTipo)) {
        const deEse = cuerpo.filter((c) => c.regla.tejido === porTipo);
        tejido = porTipo;
        tipoTelaErp = deEse
          .map((c) => c.nombre)
          .sort()
          .join(" | ");
        origenTejido = `viTelasArticulo del SKU padre ${padre} trae ${tejidos.join(" y ")}; el tipo de prenda del ERP «${desc}» decide ${porTipo}`;
      } else if (mayor && pesoMayor >= (totalPeso * 2) / 3) {
        const deEse = cuerpo.filter((c) => c.regla.tejido === mayor);
        tejido = mayor;
        tipoTelaErp = [...new Set(deEse.map((c) => c.nombre))].sort().join(" | ");
        origenTejido = `viTelasArticulo del SKU padre ${padre} trae ${tejidos.join(" y ")}; ${mayor} lo usan ${pesoMayor} de ${totalPeso} artículos (≥ 2/3)`;
      } else {
        excluidos.push({
          sku: p.sku,
          motivo: `el SKU padre ${padre} trae telas de tejidos distintos (${tejidos.join(", ")}); no se elige una`,
        });
        continue;
      }
    } else {
      const tipo = tipoDe(padre);
      const desc = tipo ? `${tipo[1]} ${tipo[2]}`.toUpperCase() : "";
      const regla = desc ? REGLAS_TIPO_PRENDA.find((r) => r.patron.test(desc)) : undefined;
      if (!regla?.tejido) {
        excluidos.push({
          sku: p.sku,
          motivo: telas.length
            ? `telas del ERP sin tejido del render: ${telas.map((t) => t[1]).join(" | ")}`
            : tipo
              ? `sin tela en el ERP y el tipo «${desc}» no dice el tejido`
              : `el SKU padre ${padre} no está en pvuTiposPrendaDetalle`,
        });
        continue;
      }
      tejido = regla.tejido;
      origenTejido = `tipo de prenda del ERP «${desc}» (sin tela en viTelasArticulo): ${regla.razon}`;
    }
    const foto = `public/prendas/${p.sku}-frente.webp`;
    if (!fs.existsSync(path.join(RAIZ, foto))) {
      excluidos.push({ sku: p.sku, motivo: "sin foto de frente en public/prendas" });
      continue;
    }
    const rgb = await medir(path.join(RAIZ, foto));
    if (!rgb) {
      excluidos.push({ sku: p.sku, motivo: "la ventana de tela no dio píxeles suficientes" });
      continue;
    }
    filas.push({
      sku: p.sku,
      tejido: tejido!,
      colorHex: hex(rgb),
      rgb,
      tipoTelaErp,
      origenTejido,
      prenda: p.descripcion,
      color: p.color,
      foto: foto.replace(/^public/, ""),
    });
  }

  /* Deduplicar por tejido: ΔE00 < 4 se funde con el primero (orden por SKU). */
  const telas: Record<string, unknown>[] = [];
  const porTejido: Record<string, { colores: number; skus: number }> = {};
  const vacios: Record<string, string> = {};
  for (const t of ORDEN_TEJIDO) {
    const grupo: (Fila & { mismos: string[] })[] = [];
    for (const f of filas.filter((x) => x.tejido === t)) {
      const igual = grupo.find((g) => deltaE00(g.rgb, f.rgb) < 4);
      if (igual) igual.mismos.push(f.sku);
      else grupo.push({ ...f, mismos: [] });
    }
    porTejido[t] = { colores: grupo.length, skus: filas.filter((x) => x.tejido === t).length };
    if (!grupo.length)
      vacios[t] = MOTIVO_VACIO[t] ?? "ninguna prenda con foto real cae en este tejido";
    for (const g of grupo)
      telas.push({
        id: `${t}-${g.sku}`,
        tejido: g.tejido,
        colorHex: g.colorHex,
        colorNombre: g.color ? titulo(g.color) : null,
        prenda: g.prenda,
        procedencia: {
          sku: g.sku,
          tipoTelaErp: g.tipoTelaErp,
          foto: g.foto,
          tejidoPorque: g.origenTejido,
          zonaMedida: ZONA,
        },
        mismoColorEn: g.mismos,
      });
  }

  const salida = {
    estado: "REAL",
    fuente: {
      tejido:
        "datos-reales/derivados/erp-tela-por-sku.json (viTelasArticulo por SKU padre; pvuTiposPrenda si no hay tela)",
      color:
        "medido con sharp en public/prendas/<SKU13>-frente.webp (fotos reales de catálogo, src/lib/fotos.ts)",
      prendas: "src/lib/catalogo-oficial.ts PRENDAS con foto",
      generador: "scripts/probador/generar-telas.ts",
    },
    regla: {
      color: `mediana RGB de la ventana x ${ZONA.x0}–${ZONA.x1}, y ${ZONA.y0}–${ZONA.y1} de la foto de frente reducida a 180×240; fuera fondo casi blanco (min canal > 238) salvo prenda blanca; sólo píxeles entre el percentil 25 y 75 de luminancia`,
      dedup:
        "por tejido, ΔE00 < 4 se funde con el primero en orden de SKU; los fundidos quedan en mismoColorEn",
      nombre:
        "colorNombre es el color del catálogo; vacío en el ERP = null (hueco declarado), la pantalla nombra la tela por la prenda",
    },
    conteo: {
      prendasConFoto: conFoto.length,
      conTejido: filas.length,
      excluidas: excluidos.length,
      colores: telas.length,
      porTejido,
    },
    tablaPvcattiptela: MUESTRA.tiposTela.map((x) => ({
      clave: x.clave,
      tipoTela: x.tipoTela,
      ...(TIPO_PVCAT[x.tipoTela] ?? { tejido: null, razon: "sin regla" }),
    })),
    reglasTela: REGLAS_TELA.map((r) => ({
      patron: r.patron.source,
      tejido: r.tejido,
      razon: r.razon,
    })),
    reglasTipoPrenda: REGLAS_TIPO_PRENDA.map((r) => ({
      patron: r.patron.source,
      tejido: r.tejido,
      razon: r.razon,
    })),
    telasDelErpSinTejido: [...usadas.entries()]
      .filter(([, u]) => !u.tejido)
      .map(([nombre, u]) => ({ nombre, razon: u.razon, skusPadre: u.skus }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre)),
    tejidosSinColor: vacios,
    /* SKU padre → tejido, para la prenda de un color sin foto: el probador abre
     * en su tejido con el color medido más parecido y lo dice. */
    tejidoPorPadre: Object.fromEntries(
      [...new Map(filas.map((f) => [f.sku.slice(0, 10), f.tejido])).entries()].sort((x, y) =>
        x[0].localeCompare(y[0]),
      ),
    ),
    excluidos,
    telas,
  };
  fs.writeFileSync(
    path.join(RAIZ, "datos-reales/derivados/probador-telas.json"),
    JSON.stringify(salida, null, 1) + "\n",
  );
  console.log(JSON.stringify(salida.conteo, null, 1));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
