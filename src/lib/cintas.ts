/* CINTAS REFLEJANTES (Diego, 2026-10-28).
 *
 * QUÉ ES UNA CINTA EN EL ERP. Un ARTÍCULO aparte (clase de inventario CINTAS,
 * SKU `CR…`) que se cuelga de una PARTIDA, igual que un logotipo —no es un
 * tipo de logotipo—. Modelo del NT: `Unitam.Core/Pedidos/Models/PedidoItemCinta.cs`
 * (Clave, Descripcion, ListaPrecio, Posicion…). Su cantidad es la de la
 * partida (`PedidoItemCinta.cs:76-79`): UNA CINTA POR PIEZA. Importe =
 * round(PU,2) × Cantidad (`:96-99`).
 *
 * El «Vinil reflejante» (VINRCH/VINR0M/VINR0G, sublínea 09) es OTRA cosa: va por
 * el flujo de logotipos y aquí no se mezcla.
 *
 * DE DÓNDE SALE CADA DATO
 *  · Catálogo y precio: `CINTAS` de `precios.ts` (271 SKUs de la Lista de
 *    Precios OFICIAL, cuatro listas, sin talla: el precio no depende de ella).
 *  · Posición, color e ignífuga: de la DESCRIPCIÓN real del artículo.
 *  · Regla: dos cintas no van en la misma posición de una partida
 *    (`PedidoItem.cs:883-896`, «Ya existe una cinta en la posición X»).
 *  · Edición México (CACGPULD0301C) no acepta cintas (`UscPedidosEdit.cs:914-916`).
 *
 * LO QUE NO TENEMOS Y SE DECLARA
 *  · Qué cinta aplica a qué clase de prenda lo decide la vista UNITA..zviCintas
 *    (`spu_Pedidos_Cintas_Lkp`, WHERE ITMCLSCD = clase de la prenda). Sin la
 *    consulta, la elegibilidad se INFIERE de las palabras de la posición
 *    (piernas → overol/pantalón; mangas → overol/camisa/chamarra/bata; torso →
 *    overol/camisa/chamarra/bata/chaleco). `ELEGIBILIDAD_INFERIDA` lo marca.
 *  · El trazo sobre la foto: no hay medidas de rodilla, sisa, abdomen ni bolsa
 *    por modelo. Se dibuja en una silueta proporcional por clase y se marca
 *    como aproximado (`TRAZO_APROXIMADO`).
 *  · El ancho físico (1" o 2"): CR1/CR2 no está confirmado; la banda se dibuja
 *    de un solo grueso.
 */
import { CINTAS, precioDe, type Articulo, type Lista } from "@/lib/precios";
import { PRENDAS } from "@/lib/catalogo-oficial";

export const ELEGIBILIDAD_INFERIDA =
  "Qué cinta va en qué prenda se infiere de la posición: falta la vista zviCintas del ERP";
export const TRAZO_APROXIMADO =
  "Trazo aproximado: no hay medidas de rodilla, sisa ni bolsas por modelo";

/** Edición México no acepta cintas (`UscPedidosEdit.cs:914-916`). */
export const MODELOS_SIN_CINTA: readonly string[] = ["CACGPULD0301C"];

export type ColorDeCinta = "AMARILLO" | "NARANJA" | "PLATA" | "AMARILLO/PLATA" | "NARANJA/PLATA";

/** Lo que se guarda en la partida: sólo la clave. Precio e importe los
 *  calcula quien cobra (`costoCintasDe`), nunca la pantalla. */
export type CintaDePartida = { sku: string };

export type Miembro = "piernas" | "mangas" | "torso";

/** Un trazo en la silueta, en % de la caja de la foto (0-100). */
export type Trazo = {
  vista: "Frente" | "Espalda";
  /** banda horizontal: de x1 a x2 a la altura y; vertical: de y1 a y2 en x. */
  forma: "h" | "v";
  x1: number;
  x2: number;
  y1: number;
  y2: number;
};

export type Cinta = {
  sku: string;
  descripcion: string;
  /** Lo que dice la descripción después del color: la posición. */
  posicion: string;
  color: ColorDeCinta | null;
  colores: readonly string[];
  ignifuga: boolean;
  miembros: readonly Miembro[];
  articulo: Articulo;
};

const COLORES: [RegExp, ColorDeCinta][] = [
  [/AMARILLO\s*\/\s*PLATA/, "AMARILLO/PLATA"],
  [/NARANJA\s*\/\s*PLATA/, "NARANJA/PLATA"],
  [/AMARILLO/, "AMARILLO"],
  [/NARANJA/, "NARANJA"],
  [/PLATA/, "PLATA"],
];

/** Color de hilo de la previa por color de cinta (tokens de marca no tienen
 *  colores reflejantes: estos son los del propio material, no de marca). */
export const HEX_DE_COLOR: Record<string, string> = {
  AMARILLO: "#d7e21b",
  NARANJA: "#f36f21",
  PLATA: "#c9ccd1",
};

function coloresDe(c: ColorDeCinta | null): string[] {
  if (!c) return [];
  return c.split("/");
}

function posicionDe(desc: string): string {
  return desc
    .replace(/^CINT REF\s*[12]?\s*/, "")
    .replace(/IGNIFUGA\s*/, "")
    .replace(
      /(AMARILLO\s*\/\s*PLATA|NARANJA\s*\/\s*PLATA|AMARILLO|NARANJA|GRIS PLATA|PLATA)\s*/g,
      "",
    )
    .replace(/\(ESPECIAL\)\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function miembrosDe(p: string): Miembro[] {
  const m = new Set<Miembro>();
  if (/PIERN|RODILL|TOBILL|PIER\b/.test(p)) m.add("piernas");
  if (/MANG|PUÑO|MUÑEC|ANTEBRAZ|BRAZO/.test(p)) m.add("mangas");
  if (/ESPALDA|BATA|BOLSA|ABDOMEN|CUELL|HOMBRO|FRENT|SISA|ALETILLA|TRASER/.test(p)) m.add("torso");
  return [...m];
}

export const CATALOGO_CINTAS: readonly Cinta[] = CINTAS.map((a): Cinta => {
  const color = COLORES.find(([re]) => re.test(a.descripcion))?.[1] ?? null;
  const posicion = posicionDe(a.descripcion);
  return {
    sku: a.sku,
    descripcion: a.descripcion,
    posicion,
    color,
    colores: coloresDe(color),
    ignifuga: /IGNIF/.test(a.descripcion),
    miembros: miembrosDe(posicion),
    articulo: a,
  };
});

const porSku = new Map(CATALOGO_CINTAS.map((c) => [c.sku, c]));
export const cintaPorSku = (sku: string): Cinta | null => porSku.get(sku) ?? null;

/** Clase del ERP del modelo (PT_OVEROL, PT_PANTALN…), o "" si no se conoce. */
export function claseDelModelo(modelo: string): string {
  return PRENDAS.find((p) => p.sku === modelo)?.clase ?? "";
}

/** Qué miembros tiene la prenda para llevar cinta (inferido, ver arriba). */
export function miembrosDeLaClase(clase: string, descripcion = ""): Miembro[] {
  switch (clase) {
    case "PT_OVEROL":
      return ["piernas", "mangas", "torso"];
    case "PT_PANTALN":
    case "PT_BERMUDA":
      return ["piernas"];
    case "PT_CAMISA":
    case "PT_CHAMARR":
    case "PT_BATA":
      return ["mangas", "torso"];
    case "PT_ACCESOR":
      return /CHALECO/.test(descripcion.toUpperCase()) ? ["torso"] : [];
    default:
      return /CHALECO/.test(descripcion.toUpperCase()) ? ["torso"] : [];
  }
}

/** Las cintas que se ofrecen para un modelo: todos sus miembros existen en la
 *  prenda y la posición se puede leer. Edición México no recibe ninguna. */
export function cintasParaModelo(modelo: string, descripcion = ""): Cinta[] {
  if (MODELOS_SIN_CINTA.includes(modelo)) return [];
  const clase = claseDelModelo(modelo);
  const tiene = new Set(miembrosDeLaClase(clase, descripcion));
  if (tiene.size === 0) return [];
  return CATALOGO_CINTAS.filter(
    (c) =>
      c.miembros.length > 0 &&
      c.miembros.every((m) => tiene.has(m)) &&
      prendaNombradaCuadra(c.posicion, clase, descripcion),
  );
}

/* LA PRENDA QUE NOMBRA LA POSICIÓN (revisión adversarial, 2026-10-28). Una
 * posición que dice «BATA» («1 CINTA DE BAJO BATA ESPALDA») es de bata: a un
 * overol no se le ofrece aunque tenga torso. Sigue siendo INFERENCIA de la
 * descripción (`ELEGIBILIDAD_INFERIDA`) hasta tener la vista zviCintas. */
const PRENDA_EN_LA_POSICION: [RegExp, (clase: string, desc: string) => boolean][] = [
  [/\bBATA\b/, (clase, desc) => clase === "PT_BATA" || /\bBATA\b/.test(desc.toUpperCase())],
  [/\bCHALECO\b/, (_c, desc) => /CHALECO/.test(desc.toUpperCase())],
  [/\bOVEROL\b/, (clase) => clase === "PT_OVEROL"],
  [/\bPANTAL[OÓ]N\b/, (clase) => clase === "PT_PANTALN" || clase === "PT_OVEROL"],
  [/\bCAMISA\b/, (clase) => clase === "PT_CAMISA"],
  [/\bCHAMARRA\b/, (clase) => clase === "PT_CHAMARR"],
];

export function prendaNombradaCuadra(posicion: string, clase: string, descripcion = ""): boolean {
  return PRENDA_EN_LA_POSICION.every(([re, ok]) => !re.test(posicion) || ok(clase, descripcion));
}

/** LO QUE EL SERVIDOR (y la pantalla) EXIGE DE LAS CINTAS DE UNA PARTIDA.
 *  Vacío = se aceptan. Reglas puras, mismas en tablet y servidor:
 *  · Edición México no acepta cintas (`UscPedidosEdit.cs:914-916`).
 *  · Sólo claves de la clase CINTAS.
 *  · La misma clave no se repite en la partida.
 *  · Dos cintas no van en la misma posición (`PedidoItem.cs:883-896`).
 *  · La cinta aplica a la prenda (inferido, `ELEGIBILIDAD_INFERIDA`). */
export function problemasDeCintas(
  modelo: string,
  descripcion: string,
  cintas: readonly CintaDePartida[] | undefined,
): string[] {
  if (!cintas?.length) return [];
  if (MODELOS_SIN_CINTA.includes(modelo)) return [`El modelo ${modelo} no acepta cintas.`];
  const out: string[] = [];
  const ofrecidas = new Set(cintasParaModelo(modelo, descripcion).map((c) => c.sku));
  const vistas: CintaDePartida[] = [];
  for (const c of cintas) {
    if (!cintaPorSku(c.sku)) {
      out.push(`La clave ${c.sku} no es una cinta reflejante.`);
      continue;
    }
    if (vistas.some((v) => v.sku === c.sku)) {
      out.push(`La cinta ${c.sku} está repetida en la partida.`);
      continue;
    }
    const choque = choqueDePosicion(vistas, c.sku);
    if (choque) out.push(choque);
    else if (!ofrecidas.has(c.sku)) out.push(`La cinta ${c.sku} no aplica a esta prenda.`);
    vistas.push(c);
  }
  return out;
}

export const admiteCinta = (modelo: string, descripcion = ""): boolean =>
  cintasParaModelo(modelo, descripcion).length > 0;

/** Regla `PedidoItem.cs:883-896`: no dos cintas en la misma posición. La
 *  posición de la cinta en el NT es la de su artículo; aquí, su descripción. */
export function choqueDePosicion(
  actuales: readonly CintaDePartida[],
  nueva: string,
): string | null {
  const p = cintaPorSku(nueva)?.posicion;
  if (!p) return null;
  const otra = actuales.find((c) => c.sku !== nueva && cintaPorSku(c.sku)?.posicion === p);
  return otra ? `Ya existe una cinta en la posición ${p}` : null;
}

export function precioDeCinta(sku: string, lista: Lista): number | null {
  const c = cintaPorSku(sku);
  return c ? precioDe(c.articulo, "", lista) : null;
}

/* ── El trazo en la silueta ────────────────────────────────────────────── */

type Silueta = {
  /** Tramo vertical de la pierna (cadera → bastilla) y su ancho. */
  pierna: { y0: number; y1: number; xIzq: [number, number]; xDer: [number, number] } | null;
  manga: { y0: number; y1: number; xIzq: [number, number]; xDer: [number, number] } | null;
  torso: { y0: number; y1: number; x0: number; x1: number } | null;
};

/** Proporciones de una foto de catálogo centrada (aproximadas, ver arriba). */
function siluetaDe(clase: string): Silueta {
  if (clase === "PT_PANTALN" || clase === "PT_BERMUDA")
    return {
      pierna: { y0: 30, y1: 94, xIzq: [30, 48], xDer: [52, 70] },
      manga: null,
      torso: null,
    };
  if (clase === "PT_OVEROL")
    return {
      pierna: { y0: 54, y1: 95, xIzq: [33, 48], xDer: [52, 67] },
      manga: { y0: 16, y1: 52, xIzq: [16, 30], xDer: [70, 84] },
      torso: { y0: 12, y1: 52, x0: 32, x1: 68 },
    };
  return {
    pierna: null,
    manga: { y0: 18, y1: 80, xIzq: [10, 28], xDer: [72, 90] },
    torso: { y0: 12, y1: 90, x0: 29, x1: 71 },
  };
}

function aros(
  m: { y0: number; y1: number; xIzq: [number, number]; xDer: [number, number] },
  ts: number[],
  lados: ("izq" | "der")[],
  vista: Trazo["vista"],
): Trazo[] {
  const out: Trazo[] = [];
  for (const t of ts) {
    const y = m.y0 + (m.y1 - m.y0) * t;
    for (const l of lados) {
      const [x1, x2] = l === "izq" ? m.xIzq : m.xDer;
      out.push({ vista, forma: "h", x1, x2, y1: y, y2: y });
    }
  }
  return out;
}

/** Los trazos de una cinta en una vista de la prenda. Vacío si la silueta no
 *  tiene ese miembro. Las dos vistas comparten aros (rodean el miembro). */
export function trazosDeCinta(sku: string, clase: string, vista: string): Trazo[] {
  const c = cintaPorSku(sku);
  if (!c) return [];
  const v: Trazo["vista"] = vista === "Espalda" ? "Espalda" : "Frente";
  const s = siluetaDe(clase);
  const p = c.posicion;
  const out: Trazo[] = [];
  const dos = (re: RegExp) => new RegExp(`2\\s*(AROS?|CINTAS?)[^/]*${re.source}`).test(p);
  /* PIERNAS */
  if (s.pierna && c.miembros.includes("piernas")) {
    const lados: ("izq" | "der")[] = /IZQUIERDA/.test(p)
      ? ["der"] // la izquierda de quien la viste queda a la derecha de la foto
      : /PIERNA DERECHA|TOBILLO DERECHO/.test(p)
        ? ["izq"]
        : ["izq", "der"];
    const ts = /RODILLA Y TOBILLO|RODILLA 30/.test(p)
      ? dos(/RODILLA/)
        ? [0.72, 0.8]
        : [0.76]
      : /RODILLA/.test(p)
        ? [0.55]
        : dos(/PIERN/) || /2 AROS PIERNAS/.test(p)
          ? [0.78, 0.86]
          : [0.82];
    out.push(...aros(s.pierna, ts, lados, v));
  }
  /* MANGAS */
  if (s.manga && c.miembros.includes("mangas")) {
    const ts = /PUÑO|MUÑEC/.test(p)
      ? [0.93]
      : /ANTEBRAZ/.test(p)
        ? [0.7]
        : /BRAZO|PECHO/.test(p)
          ? [0.25]
          : /2 AROS MANGAS|2 AROS EN MANGAS/.test(p)
            ? [0.5, 0.62]
            : [0.55];
    if (/VERTICAL MANGAS/.test(p)) {
      for (const [a, b] of [s.manga.xIzq, s.manga.xDer]) {
        const x = (a + b) / 2;
        out.push({ vista: v, forma: "v", x1: x, x2: x, y1: s.manga.y0 + 4, y2: s.manga.y1 - 4 });
      }
    } else out.push(...aros(s.manga, ts, ["izq", "der"], v));
  }
  /* TORSO */
  const t = s.torso;
  if (t && c.miembros.includes("torso")) {
    const alto = t.y1 - t.y0;
    const h = (f: number, vv: Trazo["vista"]) => {
      const y = t.y0 + alto * f;
      out.push({ vista: vv, forma: "h", x1: t.x0, x2: t.x1, y1: y, y2: y });
    };
    const vert = (x: number, f0: number, f1: number, vv: Trazo["vista"]) =>
      out.push({ vista: vv, forma: "v", x1: x, x2: x, y1: t.y0 + alto * f0, y2: t.y0 + alto * f1 });
    const mx = (t.x0 + t.x1) / 2;
    const espalda = /ESPALDA|TRASER|BATA/.test(p);
    const frente = /FRENT|BOLSA|CUELL|HOMBRO|ALETILLA/.test(p) || !espalda;
    if (/ABDOMEN/.test(p)) {
      const fs = /2 AROS EN CONTORNO ABDOMEN/.test(p) ? [0.62, 0.72] : [0.68];
      fs.forEach((f) => (h(f, "Frente"), h(f, "Espalda")));
    }
    if (frente && /SUP(ERIOR|\.)?\s*BOLS|PARTE\s+SUP/.test(p)) h(0.28, "Frente");
    if (frente && /INFERIOR BOLSAS|ALETILLA/.test(p) && !/TRASERA/.test(p)) h(0.42, "Frente");
    if (/TRASERA ALTURA\s+PARTE INFERIOR/.test(p)) h(0.42, "Espalda");
    if (/CUELL/.test(p)) h(0.04, "Frente");
    if (/HOMBRO/.test(p) && !/VERTICAL/.test(p)) h(0.06, "Frente");
    if (/VERTICAL/.test(p) && frente && !/VERTICAL ESPALDA/.test(p)) {
      if (/BOLSAS? IZQ/.test(p)) vert(mx + (t.x1 - mx) * 0.5, 0.22, 1, "Frente");
      else if (/DERECHO/.test(p)) vert(t.x0 + (mx - t.x0) * 0.5, 0.05, 1, "Frente");
      else {
        vert(t.x0 + (mx - t.x0) * 0.5, 0.05, 1, "Frente");
        vert(mx + (t.x1 - mx) * 0.5, 0.05, 1, "Frente");
      }
    }
    if (/FORMA X/.test(p)) {
      const y0 = /INFERIOR/.test(p) ? 0.42 : 0.1;
      out.push(
        {
          vista: "Espalda",
          forma: "v",
          x1: t.x0 + 3,
          x2: t.x1 - 3,
          y1: t.y0 + alto * y0,
          y2: t.y1 - 4,
        },
        {
          vista: "Espalda",
          forma: "v",
          x1: t.x1 - 3,
          x2: t.x0 + 3,
          y1: t.y0 + alto * y0,
          y2: t.y1 - 4,
        },
      );
    }
    if (/BATA|SISA|ESPALDA SUPERIOR/.test(p) || (espalda && /2 CINTAS ESPALDA/.test(p))) {
      const fs = /2 CINTAS/.test(p) ? [0.22, 0.32] : /SISA/.test(p) ? [0.3] : [0.2];
      fs.forEach((f) => h(f, "Espalda"));
    }
    if (
      /VERTICAL ESPALDA|ESPALDA VERTICAL|HORIZONTAL Y VERTICAL|FRENTE Y ESPALDA|FRENTE Y TRASERA/.test(
        p,
      )
    )
      vert(mx, 0.08, 0.95, "Espalda");
    if (/HORIZONTAL Y VERTICAL/.test(p)) h(0.3, "Espalda");
  }
  return out.filter((x) => x.vista === v);
}

/* ── Cobro ──────────────────────────────────────────────────────────────── */

/** Lo que cuestan las cintas capturadas de una partida: Σ PU × piezas
 *  (`PedidoItemCinta.cs:76-79, 96-99`). Una cinta sin precio en la lista
 *  suma cero y la pantalla lo dice («sin precio en esta lista»). */
export function costoCintasCapturadas(
  cintas: readonly CintaDePartida[] | undefined,
  piezas: number,
  lista: Lista,
): number {
  if (!cintas?.length || piezas <= 0) return 0;
  return cintas.reduce((a, c) => {
    const pu = precioDeCinta(c.sku, lista);
    return a + (pu == null ? 0 : Math.round(pu * 100) / 100) * piezas;
  }, 0);
}

/** Nombre corto para chips y miniaturas: «Amarillo · 2 aros piernas». */
export function nombreDeCinta(sku: string): string {
  const c = cintaPorSku(sku);
  if (!c) return sku;
  const color = c.color ? c.color.charAt(0) + c.color.slice(1).toLowerCase() : "";
  const pos = c.posicion.charAt(0) + c.posicion.slice(1).toLowerCase();
  return [color, c.ignifuga ? "ignífuga" : "", pos].filter(Boolean).join(" · ");
}
