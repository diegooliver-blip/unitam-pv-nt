import { useEffect, useState } from "react";
import { genericoDeSku, SUBLINEAS_QUE_NO_SE_BORDAN } from "@/lib/posiciones-de-la-prenda";
import type { PosicionDelErp } from "@/lib/erp/contrato-bridge";
import {
  ordenarPosicionesDelErp,
  ordenPorOmision,
  type CriterioDeOrden,
} from "@/lib/erp/posiciones-del-erp";

/* LA ESPALDA DE ESTA PRENDA, EN ESTA TALLA (Diego, 2026-10-07) · funciones puras
 * + el hook de la pantalla.
 *
 * «+posiciones» de la fila «Espalda» ofrece TODAS las regiones de espalda que
 * la prenda tiene en el ERP (3, 2 o 1 según modelo y talla) y, dentro de cada
 * una, todas sus posiciones exactas, con la medida de la talla del renglón.
 *
 * FUENTE: `datos-reales/derivados/erp-posiciones-por-prenda.json` (REAL, base
 * viva, 2026-10-07; SP spu_RegionesPrendaPosic_Sel + Spu_VistasClase_Lkp).
 * SKU → Id_TipoPrenda por `skusPadre` (los 10 primeros caracteres del SKU,
 * `genericoDeSku`). Región de espalda = `esEspalda` del volcado (NombreRegion
 * contiene ESPALDA) o cualquier región de la vista de atrás del ERP.
 *
 * REGLA DE TALLA (Diego, 2026-10-07: «como el NT»): el NT no bloquea una
 * posición sin medida para la talla — ManualMedidasEditor.cs:2851-2861 junta
 * la talla en `tallasNoEnc`, el aviso está comentado y solo se salta la
 * validación de medida de esa talla. Aquí igual: toda región de espalda del
 * tipo de prenda se ofrece y toda posición es elegible; la que no tiene
 * medida en la talla lleva la NOTA «sin medida del ERP en talla X» (dato, no
 * bloqueo). `conMedidaEnTalla` dice qué regiones sí la tienen. Sin talla,
 * todas con su rango de tallas.
 *
 * CARGA: el JSON pesa 1.6 MB; va en un chunk aparte (import dinámico), se
 * pide una vez y queda en memoria. Mientras carga, la fila es la de antes.
 *
 * DEPURAR: la eval `reglas-espalda-por-prenda.ts` (casos reales del ERP). */

export type PosicionJson = {
  id: number;
  lin: string;
  sublin: string;
  clave: string;
  claveCompleta: string;
  descr: number;
  especificacion: number;
  enListado: number | null;
  mide: "diametro" | "anchoAlto";
  medidas: number;
};
type RegionJson = { id: number; nombre: string; esEspalda: boolean; posiciones: PosicionJson[] };
type TipoJson = {
  id: number;
  descripcion: string;
  skusPadre: string[];
  vistas: { id: number; descripcion: string; archivo?: string; regiones: RegionJson[] }[];
};
/** [talla, ancho, alto, diametro] en cm, en el orden del ERP. */
export type FilaDeMedida = [string, number | null, number | null, number | null];
export type PosicionesPorPrenda = {
  textos: string[];
  series: FilaDeMedida[][];
  tiposPrenda: TipoJson[];
};

/** NOMBRE DE MOSTRADOR de cada región de espalda del ERP (NombreRegion de
 *  pvuRegionPrenda; se compara sin acentos, mayúsculas ni dobles espacios).
 *  La que no esté aquí se enseña con su nombre del ERP en minúsculas. */
export const NOMBRE_DE_MOSTRADOR: Readonly<Record<string, string>> = {
  "CUELLO ESPALDA": "Cuello espalda",
  "BATA ESPALDA": "Espalda alta",
  "ESPALDA ARRIBA": "Espalda alta",
  ESPALDA: "Espalda",
  "BAJO DE LA BATA ESPALDA": "Espalda baja",
  "ESPALDA ABAJO": "Espalda baja",
  "INFERIOR ESPALDA": "Inferior espalda",
  "ESPALDA VISERA": "Visera espalda",
  "PRETINA ESPALDA DERECHO": "Pretina espalda derecha",
  // Regiones de la vista de atrás que no dicen «espalda» en su nombre.
  "CUELLO ATRAS": "Cuello espalda",
  BATA: "Espalda alta",
  "BAJO DE LA BATA": "Espalda baja",
  "DEBAJO DE LA BATA": "Espalda baja",
  "ABAJO DE LA BATA": "Espalda baja",
};
/** Orden de los grupos: de arriba hacia abajo de la prenda. */
const ORDEN_DE_REGION = [
  "Cuello espalda",
  "Espalda alta",
  "Espalda",
  "Espalda baja",
  "Inferior espalda",
];

const normal = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toUpperCase();
const legible = (t: string) => {
  const s = t.replace(/\s+/g, " ").trim().toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};
export const nombreDeMostrador = (nombreErp: string) =>
  NOMBRE_DE_MOSTRADOR[normal(nombreErp)] ?? legible(nombreErp);

export type SubPosicionDeEspalda = {
  /** La clave completa que viaja al NT (`0803C3`). */
  clave: string;
  descripcion: string;
  especificacion: string;
  /** Lado mayor en cm en la talla (diámetro o ancho), o `null`. */
  maxCm: number | null;
  /** «sin medida del ERP en talla X» (nota honesta, NO bloquea), o `null`. */
  nota: string | null;
  /** «CH–2L»: de la primera a la última talla que el ERP tiene medida. */
  rango: string;
  medidas: FilaDeMedida[];
};
export type RegionDeEspalda = {
  idRegion: number;
  nombreErp: string;
  nombre: string;
  /** ¿Alguna de sus posiciones tiene medida en la talla? (sin talla: `true`). */
  conMedidaEnTalla: boolean;
  posiciones: SubPosicionDeEspalda[];
};
export type EspaldaDeLaPrenda = {
  idTipoPrenda: number | null;
  regiones: RegionDeEspalda[];
  /** Regiones de la vista de atrás que el ERP no nombra «espalda» (p. ej.
   *  «Bata», «Bajo de la Bata»): se dicen, no se callan. */
  otrasDeAtras: string[];
};

/** El tipo de prenda del SKU, por su SKU padre. `null` si el ERP no lo tiene. */
export function tipoDePrenda(datos: PosicionesPorPrenda, sku: string): TipoJson | null {
  const padre = genericoDeSku(sku);
  if (!padre) return null;
  return datos.tiposPrenda.find((t) => t.skusPadre.includes(padre)) ?? null;
}

const deTalla = (t: string | null | undefined) => (t ?? "").trim().toUpperCase();
const conMedida = (f: FilaDeMedida) => f[1] != null || f[3] != null;

/** Lado mayor de una fila: diámetro si la posición se mide así; si no, ancho
 *  (la misma lectura que `ladoMayorCm`). */
function ladoMayor(f: FilaDeMedida | undefined, mide: PosicionJson["mide"]): number | null {
  if (!f) return null;
  return mide === "diametro" ? (f[3] ?? f[1]) : (f[1] ?? f[3]);
}

export function medidaEnTalla(
  datos: PosicionesPorPrenda,
  p: PosicionJson,
  talla: string,
): number | null {
  const fila = (datos.series[p.medidas] ?? []).find((f) => deTalla(f[0]) === deTalla(talla));
  return ladoMayor(fila, p.mide);
}

const tieneMedida = (datos: PosicionesPorPrenda, p: PosicionJson, talla: string) =>
  (datos.series[p.medidas] ?? []).some((f) => deTalla(f[0]) === deTalla(talla) && conMedida(f));

/** Al formato del bridge, para ordenar con el MISMO criterio de «más usadas». */
const comoDelErp = (p: PosicionJson) =>
  ({ lin: p.lin, subLin: p.sublin, clave: p.clave, enListado: p.enListado }) as PosicionDelErp;

/** Las regiones de espalda de la prenda y sus posiciones exactas en la talla. */
export function espaldaDeLaPrenda(
  datos: PosicionesPorPrenda,
  sku: string,
  talla?: string | null,
  criterio: CriterioDeOrden = ordenPorOmision,
): EspaldaDeLaPrenda {
  const tipo = tipoDePrenda(datos, sku);
  if (!tipo) return { idTipoPrenda: null, regiones: [], otrasDeAtras: [] };
  const t = deTalla(talla);
  const regiones: RegionDeEspalda[] = [];
  const otrasDeAtras: string[] = [];
  for (const v of tipo.vistas) {
    for (const r of v.regiones) {
      /* Espalda = la región lo dice en su nombre O vive en la vista de atrás
       * del ERP (Diego, 2026-10-07: «con base en las reglas del ERP»; el NT la
       * dibuja sobre la vista espalda: «Bata» y «Bajo de la Bata» de la vista
       * de atrás son espalda real, p. ej. Polo Prime 83 «BORDAR LOGOTIPO
       * ESPALDA CENTRADO»). `otrasDeAtras` queda para lo que no se borda. */
      const deAtras = /ESPALDA/.test(normal(`${v.descripcion} ${v.archivo ?? ""}`));
      if (!r.esEspalda && !deAtras) continue;
      const bordables = r.posiciones.filter(
        (p) => !(SUBLINEAS_QUE_NO_SE_BORDAN as readonly string[]).includes(p.sublin.trim()),
      );
      if (bordables.length === 0) continue;
      const porClave = new Map<string, PosicionJson>();
      for (const p of bordables)
        if (!porClave.has(p.claveCompleta)) porClave.set(p.claveCompleta, p);
      const ordenadas = ordenarPosicionesDelErp([...porClave.values()].map(comoDelErp), criterio)
        .map((x) => porClave.get(`${x.lin}${x.subLin}${x.clave}`))
        .filter((p): p is PosicionJson => Boolean(p));
      regiones.push({
        idRegion: r.id,
        nombreErp: r.nombre,
        nombre: nombreDeMostrador(r.nombre),
        conMedidaEnTalla: !t || bordables.some((p) => tieneMedida(datos, p, t)),
        posiciones: ordenadas.map((p) => {
          const medidas = datos.series[p.medidas] ?? [];
          const medidas_ = medidas.filter(conMedida);
          const rango =
            medidas_.length === 0
              ? "sin medidas"
              : medidas_.length === 1
                ? medidas_[0]![0]
                : `${medidas_[0]![0]}–${medidas_[medidas_.length - 1]![0]}`;
          const sinMedida = Boolean(t) && !tieneMedida(datos, p, t);
          return {
            clave: p.claveCompleta,
            descripcion: legible(datos.textos[p.descr] ?? ""),
            especificacion: (datos.textos[p.especificacion] ?? "").trim(),
            maxCm: t ? medidaEnTalla(datos, p, t) : null,
            nota: sinMedida ? `sin medida del ERP en talla ${t}` : null,
            rango,
            medidas,
          };
        }),
      });
    }
  }
  const lugar = (n: string) => {
    const i = ORDEN_DE_REGION.indexOf(n);
    return i < 0 ? ORDEN_DE_REGION.length : i;
  };
  regiones.sort((a, b) => lugar(a.nombre) - lugar(b.nombre));
  return { idTipoPrenda: tipo.id, regiones, otrasDeAtras };
}

/** LAS MARCAS «PRINCIPAL» DEL ERP DE ESTA PRENDA (v44): clave completa →
 *  `EnListado` (> 0), de todas sus vistas y regiones (rs1 de
 *  `spu_RegionesPrendaPosic_Sel`). Las entiende `posicionPrincipal`. */
export function marcasPrincipalesDeLaPrenda(
  datos: PosicionesPorPrenda,
  sku: string,
): Map<string, number> {
  const m = new Map<string, number>();
  const tipo = tipoDePrenda(datos, sku);
  for (const v of tipo?.vistas ?? [])
    for (const r of v.regiones)
      for (const p of r.posiciones)
        if (p.enListado != null && p.enListado > 0)
          m.set(p.claveCompleta, Math.max(m.get(p.claveCompleta) ?? 0, p.enListado));
  return m;
}
const marcasPorSku = new Map<string, Map<string, number>>();
/** Las marcas, si el JSON ya cargó (lo pide `useEspaldaDeLaPrenda`); si no, `null`. */
export function marcasPrincipalesCargadas(sku: string): Map<string, number> | null {
  if (!cargados) return null;
  let m = marcasPorSku.get(sku);
  if (!m) marcasPorSku.set(sku, (m = marcasPrincipalesDeLaPrenda(cargados, sku)));
  return m;
}

/* ── CARGA PEREZOSA (una vez, en chunk aparte) ───────────────────────────── */

let promesa: Promise<PosicionesPorPrenda> | null = null;
let cargados: PosicionesPorPrenda | null = null;
export function cargarPosicionesPorPrenda(): Promise<PosicionesPorPrenda> {
  promesa ??= import("@/../datos-reales/derivados/erp-posiciones-por-prenda.json").then((m) => {
    cargados = ((m as { default?: unknown }).default ?? m) as PosicionesPorPrenda;
    return cargados;
  });
  return promesa;
}

/** El hook de la pantalla: `null` mientras carga (la fila queda como hoy). */
export function useEspaldaDeLaPrenda(sku: string, talla?: string | null): EspaldaDeLaPrenda | null {
  const [datos, setDatos] = useState<PosicionesPorPrenda | null>(cargados);
  useEffect(() => {
    if (datos) return;
    let vivo = true;
    cargarPosicionesPorPrenda()
      .then((d) => {
        if (vivo) setDatos(d);
      })
      .catch((e) => console.warn("[espalda-por-prenda] no cargó el JSON", e));
    return () => {
      vivo = false;
    };
  }, [datos]);
  const [r, setR] = useState<EspaldaDeLaPrenda | null>(null);
  useEffect(() => {
    setR(datos && sku ? espaldaDeLaPrenda(datos, sku, talla) : null);
  }, [datos, sku, talla]);
  return r;
}
