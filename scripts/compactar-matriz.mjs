/* LA MATRIZ DE POSICIONES, EMPACADA PARA EL NAVEGADOR.
 *
 * `matriz-posiciones.json` pesa 3.1 MB ya minificado dentro del programa y se
 * baja en la carga inicial de la portada (hallazgo 49). Casi todo es repetición:
 * 5 782 posiciones con sólo 117 listas de genéricos distintas, 1 433 tablas de
 * medidas distintas y 516 medidas talla distintas. Aquí se guardan una sola vez
 * y cada posición apunta a ellas; `src/lib/matriz-compacta.ts` las vuelve a
 * armar, idénticas, al cargar el módulo. El original sigue siendo la fuente.
 *
 * Se corre solo al final de `npm run datos:importar`, o a mano:
 *   node scripts/compactar-matriz.mjs
 * `evals/datos/reglas-matriz-compacta.ts` falla si la compacta no reproduce
 * exactamente la original (por ejemplo, si se importó y no se compactó). */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = join(process.cwd(), "datos-reales", "derivados");
export const ORIGINAL = join(DIR, "matriz-posiciones.json");
export const COMPACTA = join(DIR, "matriz-posiciones.compacta.json");

export function compactar(doc) {
  const tablas = { textos: [], genericos: [], valores: [], tallas: [], medidas: [] };
  const idx = {
    textos: new Map(),
    genericos: new Map(),
    valores: new Map(),
    tallas: new Map(),
    medidas: new Map(),
  };
  const una = (t, llave, valor) => {
    if (!idx[t].has(llave)) {
      idx[t].set(llave, tablas[t].length);
      tablas[t].push(valor);
    }
    return idx[t].get(llave);
  };
  const campos = Object.keys(doc.posiciones[0]);
  const filas = doc.posiciones.map((p) => {
    const ks = Object.keys(p);
    if (ks.join() !== campos.join()) throw new Error(`campos distintos en ${p.idPosicionPrenda}`);
    return campos.map((c) => {
      const v = p[c];
      if (c === "genericos") return una("genericos", JSON.stringify(v), v);
      if (c === "medidas") {
        const plano = Object.entries(v).flatMap(([talla, m]) => {
          const mk = Object.keys(m).join();
          if (mk !== "ancho,alto,diametro") throw new Error(`medida rara en ${p.idPosicionPrenda}`);
          return [
            una("tallas", talla, talla),
            una("valores", JSON.stringify([m.ancho, m.alto, m.diametro]), [
              m.ancho,
              m.alto,
              m.diametro,
            ]),
          ];
        });
        return una("medidas", JSON.stringify(plano), plano);
      }
      // Un texto se guarda como su índice escrito en texto: en la fila, todo
      // texto es índice y todo número, booleano o null es el valor tal cual.
      if (typeof v === "string") return String(una("textos", v, v));
      return v;
    });
  });
  return {
    origen:
      "Compactada de matriz-posiciones.json por scripts/compactar-matriz.mjs; no se edita a mano.",
    cobertura: doc.cobertura,
    hallazgo: doc.hallazgo,
    campos,
    ...tablas,
    filas,
  };
}

export const CATALOGO_NT = join(DIR, "erp-catalogo-posiciones-nt.json");
export const POR_PRENDA = join(DIR, "erp-posiciones-por-prenda.json");

/** EL FILTRO DEL NT, TAL CUAL (plan de calibración v2 §3.3), aplicado a la
 *  matriz con el ERP vivo (`exportar-posiciones-por-prenda.mjs`):
 *   1. Estatus = 1 (el vivo, no el del volcado del 2026-10-02);
 *   2. sublínea ≠ 05/09 en bordado: NO se marca aquí, lo decide la técnica
 *      (`sublineasDeLaTecnica`), porque impreso y vinil sí las usan;
 *   3. la clave existe en pvcatloxlin para la clase (INNER JOIN del SP
 *      `spu_RegionesPrendaPosic_Sel`);
 *   4. descr sin «NO USAR» y ≠ «.» (`spu_pvPosicionesPorTipo_Lkp`).
 *  El 5 (NOM/CARGO/TEXTO fuera del menú de logotipo) es por modo y vive en
 *  `esPosicionDeTexto` (`mapa-de-posiciones.ts`, `UscImagenPrendaPosicion.cs:226`).
 *  `filtroNt` = el motivo por el que el NT NO la muestra, o null si pasa.
 *  La etiqueta (`descripcion`) pasa a ser SIEMPRE `pvcatloxlin.descr` (I12).
 *  Las posiciones vigentes que el volcado no traía (p. ej. Id 11, 080607 de
 *  Blusa Casual) se agregan desde `erp-posiciones-por-prenda.json`. */
export function enriquecerConCatalogoNt(doc, catalogo, porPrenda) {
  const cat = new Map(catalogo.filas.map((r) => [r[0], r]));
  const motivo = (estatus, descr, enCat) =>
    !enCat
      ? "no está en pvuPosicionPrenda del ERP vivo"
      : estatus !== 1
        ? "dada de baja en el ERP (Estatus 2)"
        : descr == null
          ? "la clave no existe en pvcatloxlin para la clase: el NT no la muestra"
          : /NO USAR/i.test(descr)
            ? "pvcatloxlin.descr dice «NO USAR»: el NT no la muestra"
            : descr.trim() === "."
              ? "pvcatloxlin.descr es «.»: el NT no la muestra"
              : null;
  /* LIGA SKU → TIPO DEL ERP VIVO. La única liga es pvuTiposPrendaDetalle
   * (`skusPadre` de cada tipo en erp-posiciones-por-prenda.json). Los
   * `genericos` del volcado del 2026-10-02 quedaban congelados: el ERP pasó
   * JQHSCJFS63 del tipo 8 (Quirúrgico Básico Cab.) al 107 (FOUR-WAY Cab.) y la
   * matriz le seguía ofreciendo las 59 del 8 (`reglas-posiciones-solo-de-la-prenda`).
   * 2026-11-18: 1 003 posiciones cambian de genéricos (−59 ligas, +1 229).
   * Un tipo que el volcado vivo no trae conserva los suyos (hoy 0 posiciones). */
  const skusDelTipo = new Map(porPrenda.tiposPrenda.map((t) => [String(t.id), t.skusPadre]));
  const posiciones = doc.posiciones.map((p) => {
    const r = cat.get(p.idPosicionPrenda);
    const estatus = r ? r[1] : p.estatus;
    const descr = r ? r[2] : null;
    const { filtroNt: _viejo, ...resto } = p;
    const vivos = skusDelTipo.get(String(p.idTipoPrenda));
    return {
      ...resto,
      genericos: vivos ? [...vivos] : p.genericos,
      descripcion: descr ?? p.descripcion,
      estatus,
      filtroNt: motivo(estatus, descr, Boolean(r)),
    };
  });
  const ya = new Set(posiciones.map((p) => p.idPosicionPrenda));
  const agregadas = [];
  for (const tp of porPrenda.tiposPrenda)
    for (const v of tp.vistas)
      for (const reg of v.regiones)
        for (const p of reg.posiciones) {
          if (ya.has(p.id) || !tp.skusPadre.length) continue;
          ya.add(p.id);
          const medidas = {};
          for (const [talla, ancho, alto, diametro] of porPrenda.series[p.medidas] ?? [])
            medidas[talla] = { ancho, alto, diametro };
          const descr = porPrenda.textos[p.descr];
          agregadas.push({
            idPosicionPrenda: p.id,
            linea: p.lin,
            sublinea: p.sublin,
            clave: p.clave,
            descripcion: descr,
            especificacion: porPrenda.textos[p.especificacion] ?? "",
            tipoPrenda: tp.descripcion,
            idClase: tp.clase,
            idRegion: reg.id,
            cDiametro: p.cDiametro ?? (p.mide === "diametro" ? "S" : "N"),
            vDiametro: p.vDiametro ?? "",
            girado: p.girado,
            estatus: 1,
            genericos: [...tp.skusPadre],
            medidas,
            variaPorTalla: new Set(Object.values(medidas).map((m) => JSON.stringify(m))).size > 1,
            idTipoPrenda: String(tp.id),
            filtroNt: motivo(1, descr, true),
          });
        }
  const todas = [...posiciones, ...agregadas].sort(
    (a, b) => a.idPosicionPrenda - b.idPosicionPrenda,
  );
  /* La cobertura declarada es la de lo cargado (no la del volcado viejo). */
  const cobertura = {
    ...doc.cobertura,
    posiciones: todas.length,
    combinacionesPosicionTalla: todas.reduce((n, p) => n + Object.keys(p.medidas).length, 0),
    tiposDePrenda: [...new Set(todas.map((p) => p.tipoPrenda))].sort(),
  };
  return {
    ...doc,
    cobertura,
    esquema: {
      ...doc.esquema,
      descripcion:
        "pvcatloxlin.descr del ERP vivo; la del volcado sólo si la clave no está en pvcatloxlin",
      filtroNt:
        "Motivo por el que el NT NO muestra la posición (Estatus vivo ≠ 1, sin pvcatloxlin, NO USAR, «.»), o null si pasa. La sublínea 05/09 la filtra la técnica. Fuente: erp-catalogo-posiciones-nt.json",
    },
    catalogoNt: {
      fecha: catalogo.fecha,
      fuente: catalogo.fuente,
      agregadasDelErpVivo: agregadas.map((p) => p.idPosicionPrenda),
      noPasanElFiltro: todas.filter((p) => p.filtroNt).length,
    },
    posiciones: todas,
  };
}

export function escribirCompacta() {
  let doc = JSON.parse(readFileSync(ORIGINAL, "utf8"));
  if (existsSync(CATALOGO_NT) && existsSync(POR_PRENDA)) {
    doc = enriquecerConCatalogoNt(
      doc,
      JSON.parse(readFileSync(CATALOGO_NT, "utf8")),
      JSON.parse(readFileSync(POR_PRENDA, "utf8")),
    );
    writeFileSync(ORIGINAL, `${JSON.stringify(doc, null, 1)}\n`, "utf8");
  }
  writeFileSync(COMPACTA, `${JSON.stringify(compactar(doc))}\n`, "utf8");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) escribirCompacta();
