/* Deriva top6-posiciones.json de crudo-uso.json / crudo-tipos.json / crudo-regiones.json / crudo-cm.json
 * (salidas de consulta-posiciones.mts). Sin datos personales: claves, regiones, conteos. */
import { readFileSync, writeFileSync } from "node:fs";
const L = (n: string) => JSON.parse(readFileSync(new URL(`crudo-${n}.json`, import.meta.url), "utf8"));
type Uso = { tipo: number; clase: string; reg: number; region: string; archivo: string; cl: string; descr: string | null; tk: "logo" | "texto"; n: number };
const uso = L("uso") as Uso[];
const tipos = new Map((L("tipos") as { tipo: number; clase: string; descripcion: string }[]).map((t) => [t.tipo, t]));
const esTextoDescr = (d: string | null) => /TEXTO/i.test(d ?? "");

/* Duplicados: una (tipo, clave) dada de alta en mas de una region. */
const regsDe = new Map<string, Set<number>>();
for (const u of uso) {
  const k = `${u.tipo}|${u.cl}`;
  (regsDe.get(k) ?? regsDe.set(k, new Set()).get(k)!).add(u.reg);
}
const multi = [...regsDe.values()].filter((s) => s.size > 1).length;

/* Coherencia logo/texto: un cobro de texto sobre posicion sin «TEXTO» y viceversa. */
let tTxtEnTexto = 0, tTxtFuera = 0, tLogoEnTexto = 0, tLogoFuera = 0;
for (const u of uso) {
  if (u.tk === "texto") esTextoDescr(u.descr) ? (tTxtEnTexto += u.n) : (tTxtFuera += u.n);
  else esTextoDescr(u.descr) ? (tLogoEnTexto += u.n) : (tLogoFuera += u.n);
}

const grupos = new Map<string, { tipo: number; clase: string; reg: number; region: string; archivo: string; tk: string; items: Map<string, { cl: string; descr: string; n: number }> }>();
for (const u of uso) {
  const k = `${u.tipo}|${u.reg}|${u.tk}`;
  let g = grupos.get(k);
  if (!g) grupos.set(k, (g = { tipo: u.tipo, clase: u.clase, reg: u.reg, region: u.region, archivo: u.archivo, tk: u.tk, items: new Map() }));
  const it = g.items.get(u.cl) ?? { cl: u.cl, descr: (u.descr ?? "").trim(), n: 0 };
  it.n += u.n;
  g.items.set(u.cl, it);
}
const porTipo = [...grupos.values()]
  .map((g) => {
    const items = [...g.items.values()].sort((a, b) => b.n - a.n || a.cl.localeCompare(b.cl));
    return {
      grupo: g.clase,
      tipo: g.tipo,
      tipoDescripcion: tipos.get(g.tipo)?.descripcion ?? null,
      idRegion: g.reg,
      region: g.region,
      vista: g.archivo,
      bordado: g.tk,
      usosRegion: items.reduce((s, x) => s + x.n, 0),
      posicionesConUso: items.length,
      top6: items.slice(0, 6).map((x) => ({ clave: x.cl, descripcion: x.descr, usos: x.n })),
    };
  })
  .sort((a, b) => a.grupo.localeCompare(b.grupo) || a.tipo - b.tipo || a.vista.localeCompare(b.vista) || a.idRegion - b.idRegion || a.bordado.localeCompare(b.bordado));

/* Respaldo por GRUPO (clase) + nombre de region, para tipos sin historial. */
const gc = new Map<string, Map<string, { cl: string; descr: string; n: number }>>();
for (const u of uso) {
  const k = `${u.clase}|${u.region.toUpperCase()}|${u.tk}`;
  const m = gc.get(k) ?? gc.set(k, new Map()).get(k)!;
  const it = m.get(u.cl) ?? { cl: u.cl, descr: (u.descr ?? "").trim(), n: 0 };
  it.n += u.n;
  m.set(u.cl, it);
}
const porGrupo = [...gc.entries()].map(([k, m]) => {
  const [grupo, region, bordado] = k.split("|");
  const items = [...m.values()].sort((a, b) => b.n - a.n);
  return { grupo, region, bordado, top6: items.slice(0, 6).map((x) => ({ clave: x.cl, descripcion: x.descr, usos: x.n })) };
}).sort((a, b) => a.grupo!.localeCompare(b.grupo!) || a.region!.localeCompare(b.region!));

/* «N CM ARRIBA/ABAJO» en el catalogo. */
const cm = L("cm") as { cl: string; clase: string; descr: string; obs: string; status: string; tiposActivos: number }[];
const re5 = /(^|[^0-9.])5\s*CM/i;
const cm5 = cm.filter((x) => re5.test(x.descr));
const usoDe = new Map<string, number>();
for (const u of uso) usoDe.set(u.cl, (usoDe.get(u.cl) ?? 0) + u.n);

const salida = {
  _meta: {
    fuente:
      "REAL: SELECT al ERP vivo (base UNITAM, " + new Date().toISOString().slice(0, 10) + "). pvPedKitLog x pvpedidos (12 meses, sin PRUEBAS, cve_posic no vacia) -> Id_TipoPrenda por pvuTiposPrendaDetalle (SKU de 10) -> Id_Region por pvuPosicionPrenda (Estatus=1, mismo tipo y lin+sublin+clave) -> pvuRegionPrenda. bordado: texto = cve_logotipo LG006A/LG007A; logo = el resto. Consulta exacta: consulta-posiciones.mts (SQL_USO).",
    renglonesUso: uso.length,
    clavesTipoEnMasDeUnaRegion: multi,
    coherencia: { textoEnPosicionTexto: tTxtEnTexto, textoEnPosicionSinTexto: tTxtFuera, logoEnPosicionTexto: tLogoEnTexto, logoEnPosicionSinTexto: tLogoFuera },
    nota: "Una (tipo, clave) dada de alta en varias regiones cuenta en cada una. Regiones sin uso no aparecen: completar con el orden del SP (por clave).",
  },
  porTipo,
  porGrupoYRegion: porGrupo,
  catalogoCmArribaAbajo: {
    total: cm.length,
    conAltaActiva: cm.filter((x) => x.tiposActivos > 0).length,
    con5cm: cm5.length,
    con5cmActivas: cm5.filter((x) => x.tiposActivos > 0).length,
    ejemplos5cm: cm5.slice(0, 40).map((x) => ({ clave: x.cl, grupo: x.clase, descripcion: x.descr, tiposActivos: x.tiposActivos, usos12m: usoDe.get(x.cl) ?? 0 })),
  },
};
writeFileSync(new URL("top6-posiciones.json", import.meta.url), JSON.stringify(salida, null, 1));
console.log(JSON.stringify(salida._meta), porTipo.length, porGrupo.length, JSON.stringify({ ...salida.catalogoCmArribaAbajo, ejemplos5cm: undefined }));
