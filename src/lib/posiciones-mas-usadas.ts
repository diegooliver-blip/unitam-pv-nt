/* LAS 3 POSICIONES MÁS USADAS + «MÁS» (v44 P5, Diego 30-nov-2026: «al arrastrar
 * un logotipo, que me salgan solo las 3 posiciones MÁS usadas, las demás,
 * agregar un botón de "MÁS" y ahí dentro esconder TODAS las demás»).
 *
 * Módulo PURO. Ordena SÓLO las posiciones válidas que el estudio ya ofrece para
 * la prenda/técnica/talla (`validas`): nunca agrega una que no venga, ni las
 * del cliente que no estén ahí. El ranking es un DATO con procedencia:
 *
 *   1. CLIENTE — las claves que el cliente identificado ya bordó en esta
 *      prenda (su historial del ERP, `posicionesQueUsaElCliente`), con la
 *      marca «La usa este cliente».
 *   2. MODELO — COUNT(*) de pvPedKitLog por modelo (+talla si hay) y luego por
 *      genérico de 10, 6 meses, REAL (`usosDePosicionEnLaPrenda`,
 *      uso-por-prenda-talla-6m.json / uso-por-prenda-6m.json).
 *   3. CLASE — la suma de los usos de todos los genéricos del catálogo con la
 *      misma `clase` (`PRENDAS[].clase`, la clase del catálogo oficial); un
 *      genérico que el catálogo no conoce usa los 2 primeros caracteres del SKU
 *      como clase (la familia: PL, CA, BA…), y se dice en `origen`.
 *   4. ORDEN DEL ERP — el orden en que llegaron (`validas`), marcado así.
 *
 * Una posición con 0 usos en un nivel cae al siguiente. Empates: orden del ERP. */
import porPrendaJson from "../../datos-reales/derivados/uso-por-prenda-6m.json";
import porModeloJson from "../../datos-reales/derivados/uso-por-prenda-talla-6m.json";
import { PRENDAS } from "@/lib/catalogo-oficial";
import type { PedidoDelErp } from "@/lib/erp/contrato-bridge";

export type RegionDelEstudio = "Frente" | "Espalda" | "Mangas" | "Cuello" | "Otras";
export const REGIONES_DEL_ESTUDIO: readonly RegionDelEstudio[] = [
  "Frente",
  "Espalda",
  "Mangas",
  "Cuello",
  "Otras",
];

export type OrigenDelRanking = "cliente" | "modelo" | "clase" | "orden del ERP";
export const MARCA_DEL_CLIENTE = "La usa este cliente" as const;

export type PosicionRankeada = {
  clave: string;
  nombre: string;
  region: RegionDelEstudio;
  /** Usos en la ventana del nivel que la ordenó; null = orden del ERP o cliente sin conteo. */
  usos: number | null;
  marca: typeof MARCA_DEL_CLIENTE | null;
  origen: OrigenDelRanking;
};

export type ProcedenciaDelRanking = {
  fuente: string;
  /** El nivel que ordenó la PRIMERA posición del top. */
  nivel: "cliente" | "modelo" | "clase" | "erp";
  desde: string | null;
  hasta: string | null;
  /** Fecha de corte (cuándo se leyó el ERP). */
  corte: string | null;
  meses: number;
};

export type EntradaDelRanking = {
  sku: string;
  talla?: string | null;
  validas: readonly { clave: string; nombre: string; region?: string }[];
  /** Claves que el cliente identificado ya bordó en esta prenda. */
  delCliente?: readonly string[];
};

export type RankingDePosiciones = {
  top: PosicionRankeada[];
  resto: PosicionRankeada[];
  porRegion: { region: RegionDelEstudio; posiciones: PosicionRankeada[] }[];
  procedencia: ProcedenciaDelRanking;
};

export const TOPE_DEL_TOP = 3;

type Usos = Record<string, Record<string, number>>;
type Meta = {
  fuente: string;
  desde: string | null;
  hasta: string | null;
  generado: string | null;
  pendiente: boolean;
};
const META_PRENDA = porPrendaJson._meta as Meta;
const META_MODELO = porModeloJson._meta as Meta;
const POR_GENERICO = porPrendaJson.usos as Usos;
const POR_MODELO = porModeloJson.porModelo as Usos;
const POR_MODELO_TALLA = porModeloJson.porModeloTalla as Usos;

/** La clase del catálogo de un genérico de 10 o modelo de 13; sin catálogo,
 *  la familia (2 primeros caracteres). */
let claseDeGenerico: Map<string, string> | null = null;
function claseDe(sku: string): string {
  if (!claseDeGenerico) {
    claseDeGenerico = new Map();
    for (const p of PRENDAS) {
      const g = p.sku.slice(0, 10).toUpperCase();
      if (p.clase && !claseDeGenerico.has(g)) claseDeGenerico.set(g, p.clase.trim().toUpperCase());
    }
  }
  const g = sku.trim().toUpperCase().slice(0, 10);
  return claseDeGenerico.get(g) ?? `FAMILIA:${g.slice(0, 2)}`;
}

/** Usos por clase: suma de todos los genéricos de la misma clase. */
let usosPorClase: Map<string, Record<string, number>> | null = null;
function usosDeLaClase(clase: string): Record<string, number> {
  if (!usosPorClase) {
    usosPorClase = new Map();
    for (const [g, usos] of Object.entries(POR_GENERICO)) {
      const c = claseDe(g);
      const m = usosPorClase.get(c) ?? {};
      for (const [k, n] of Object.entries(usos)) m[k] = (m[k] ?? 0) + n;
      usosPorClase.set(c, m);
    }
  }
  return usosPorClase.get(clase) ?? {};
}

/** Usos a nivel MODELO: talla → modelo de 13 → genérico de 10 (lo primero que exista). */
function usosDelModelo(sku: string, talla?: string | null): Record<string, number> | null {
  if (META_MODELO.pendiente && META_PRENDA.pendiente) return null;
  const S = sku.trim().toUpperCase();
  const T = (talla ?? "").trim().toUpperCase();
  if (!META_MODELO.pendiente) {
    const t = T ? POR_MODELO_TALLA[`${S.slice(0, 13)}|${T}`] : undefined;
    if (t) return t;
    const m = S.length >= 13 ? POR_MODELO[S.slice(0, 13)] : undefined;
    if (m) return m;
  }
  if (!META_PRENDA.pendiente) return POR_GENERICO[S.slice(0, 10)] ?? null;
  return null;
}

/** Nombre de región del ERP (o descripción) → región del estudio. */
export function regionDelEstudio(region?: string | null, nombre?: string): RegionDelEstudio {
  const t = `${region ?? ""} ${region ? "" : (nombre ?? "")}`
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
  if (/espalda|trasero|nuca/.test(t)) return "Espalda";
  if (/manga|puno|hombro|brazo/.test(t)) return "Mangas";
  if (/cuello|solapa/.test(t)) return "Cuello";
  if (/pecho|frente|abdomen|frontal|bolsa|delantero|plaqueta/.test(t)) return "Frente";
  return "Otras";
}

const ABREVIA: [RegExp, string][] = [
  [/\bizquierd[oa]\b/gi, "izq."],
  [/\bderech[oa]\b/gi, "der."],
  [/\bsuperior\b/gi, "sup."],
  [/\binferior\b/gi, "inf."],
  [/\bcentro\b/gi, "centro"],
];

/** Etiqueta corta para la zona de soltar (≤ 18 caracteres): «Pecho izq.»,
 *  «Espalda», «Manga der.». */
export function nombreCorto(nombre: string): string {
  let s = nombre.replace(/\s+/g, " ").trim();
  if (!s) return "Posición";
  s = s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  if (s.length <= 18) return s;
  for (const [re, r] of ABREVIA) s = s.replace(re, r);
  if (s.length <= 18) return s;
  const palabras = s.split(" ");
  let out = "";
  for (const p of palabras) {
    if ((out ? `${out} ${p}` : p).length > 17) break;
    out = out ? `${out} ${p}` : p;
  }
  return `${(out || s.slice(0, 17)).replace(/[.,]$/, "")}…`;
}

export function rankingDePosiciones(entrada: EntradaDelRanking): RankingDePosiciones {
  const vistas = new Set<string>();
  const validas = entrada.validas.filter((v) =>
    vistas.has(v.clave) ? false : (vistas.add(v.clave), true),
  );
  const delCliente = new Set((entrada.delCliente ?? []).map((c) => c.trim().toUpperCase()));
  const modelo = usosDelModelo(entrada.sku, entrada.talla);
  const clase = usosDeLaClase(claseDe(entrada.sku));

  const filas = validas.map((v, i) => {
    const base = { clave: v.clave, nombre: v.nombre, region: regionDelEstudio(v.region, v.nombre) };
    const nM = modelo?.[v.clave] ?? 0;
    const nC = clase[v.clave] ?? 0;
    let p: PosicionRankeada;
    let nivel: number;
    let n: number;
    if (delCliente.has(v.clave.trim().toUpperCase())) {
      nivel = 0;
      n = nM;
      p = { ...base, usos: nM || null, marca: MARCA_DEL_CLIENTE, origen: "cliente" };
    } else if (nM > 0) {
      nivel = 1;
      n = nM;
      p = { ...base, usos: nM, marca: null, origen: "modelo" };
    } else if (nC > 0) {
      nivel = 2;
      n = nC;
      p = { ...base, usos: nC, marca: null, origen: "clase" };
    } else {
      nivel = 3;
      n = 0;
      p = { ...base, usos: null, marca: null, origen: "orden del ERP" };
    }
    return { p, nivel, n, i };
  });
  filas.sort((a, b) => a.nivel - b.nivel || b.n - a.n || a.i - b.i);
  const ordenadas = filas.map((f) => f.p);
  const top = ordenadas.slice(0, TOPE_DEL_TOP);
  const resto = ordenadas.slice(TOPE_DEL_TOP);
  const porRegion = REGIONES_DEL_ESTUDIO.map((region) => ({
    region,
    posiciones: resto.filter((p) => p.region === region),
  })).filter((g) => g.posiciones.length > 0);

  const primero = top[0]?.origen;
  const nivel: ProcedenciaDelRanking["nivel"] =
    primero === "cliente"
      ? "cliente"
      : primero === "modelo"
        ? "modelo"
        : primero === "clase"
          ? "clase"
          : "erp";
  const meta = nivel === "clase" ? META_PRENDA : META_MODELO.pendiente ? META_PRENDA : META_MODELO;
  const procedencia: ProcedenciaDelRanking =
    nivel === "erp"
      ? {
          fuente: "Orden del ERP (sin usos registrados para estas posiciones en la ventana)",
          nivel,
          desde: META_PRENDA.desde,
          hasta: META_PRENDA.hasta,
          corte: META_PRENDA.generado,
          meses: 6,
        }
      : {
          fuente:
            (nivel === "cliente" ? "Historial del cliente en el ERP; después " : "") +
            "REAL: COUNT(*) de pvPedKitLog por prenda y posición, 6 meses " +
            "(datos-reales/derivados/uso-por-prenda-talla-6m.json, uso-por-prenda-6m.json)",
          nivel,
          desde: meta.desde,
          hasta: meta.hasta,
          corte: meta.generado,
          meses: 6,
        };
  return { top, resto, porRegion, procedencia };
}

/** Las claves de posición (línea+sublínea+posición, 6) que el cliente ya bordó
 *  en ESTA prenda: sus pedidos del ERP ya cargados (`/erp/pedido`, los mismos
 *  de «Comprar otra vez»), por modelo de 13 o, si no hay, por genérico de 10.
 *  Más recientes primero y sin repetir. Un logotipo sin posición en el ERP
 *  (línea/sublínea/posición vacías) no se cuenta: nada se inventa. */
export function posicionesQueUsaElCliente(
  historial: readonly Pick<PedidoDelErp, "fecha" | "partidas">[],
  sku: string,
): string[] {
  const S = sku.trim().toUpperCase();
  const porFecha = [...historial].sort((a, b) => (b.fecha ?? "").localeCompare(a.fecha ?? ""));
  const juntar = (n: number) => {
    const out: string[] = [];
    for (const ped of porFecha)
      for (const p of ped.partidas) {
        const k = p.clave.trim().toUpperCase();
        if (k.length < n || k.slice(0, n) !== S.slice(0, n)) continue;
        for (const l of p.logos ?? []) {
          const c = `${l.linea.trim()}${l.sublinea.trim()}${l.posicion.trim()}`.toUpperCase();
          if (c.length === 6 && !out.includes(c)) out.push(c);
        }
      }
    return out;
  };
  const delModelo = S.length >= 13 ? juntar(13) : [];
  return delModelo.length > 0 ? delModelo : juntar(10);
}
