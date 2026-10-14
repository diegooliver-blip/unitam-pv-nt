import { z } from "zod";
import regionesPorPrenda from "@/../datos-reales/derivados/regiones-por-prenda.json";
import { ORDEN_DE_FILAS } from "@/lib/mapa-de-posiciones";

/* EQUIVALENCIAS DE POSICIÓN POR FAMILIA · parser + validación, puro.
 *
 * Fuente editable: `posiciones-por-familia.md` (al lado). Borrador generado el
 * 2026-10-14 desde pvuPosicionPrenda (Estatus = 1) por clase, POR VALIDAR CON
 * BORDADOS (MEJORAS-2026-10-14 §7, D11).
 *
 * SUPOSICIÓN DECLARADA: el ERP NO tiene una tabla de equivalencias entre
 * familias. Su copia de estilo sólo corre dentro de la MISMA `Clasificacion`
 * (`PedidoItemPersonalizacion.cs:32-37`, ver `erp/familia.ts`) y el NT busca la
 * posición por coincidencia exacta de tipo de prenda y talla, sin conversión
 * (`UscPedidosEdit.cs:2415`, `:2469-2489`). Estas equivalencias son, por lo
 * tanto, una regla de mostrador sobre datos del ERP: cada región y cada clave
 * citada tiene que existir en el ERP para esa clase, pero la correspondencia
 * origen → destino la decide Bordados, no el ERP.
 *
 * Cada fila cita regiones del ERP (`Id_Region` → nombre, `regiones-por-prenda.json`)
 * y, opcional, claves de 6. Si una línea está mal, `parsearEquivalencias` lanza
 * un error con su NÚMERO DE LÍNEA. */

export const ORIGENES = ORDEN_DE_FILAS;

const esquemaFila = z.object({
  origen: z.string().refine((o) => ORIGENES.includes(o), {
    message: `el origen tiene que ser una fila del estudio (${ORDEN_DE_FILAS.join(", ")})`,
  }),
  regiones: z.array(z.string().min(1)),
  claves: z.array(
    z.string().regex(/^\d{4}[A-Z0-9]{2}$/, "clave del ERP de 6 (línea+sublínea+clave)"),
  ),
  nota: z.string(),
});

export type FilaDeEquivalencia = z.infer<typeof esquemaFila> & { linea: number };

export type TablaDeClase = {
  clase: string;
  nombre: string;
  linea: number;
  /** Clase sin tabla: el motivo, en palabras de mostrador. */
  sinEquivalencias: string | null;
  filas: Readonly<Record<string, FilaDeEquivalencia>>;
};

export type Equivalencias = {
  borrador: boolean;
  clases: Readonly<Record<string, TablaDeClase>>;
};

/** Lo que el ERP tiene por clase, para validar lo citado. */
export type IndiceDelErp = {
  regionesPorClase: ReadonlyMap<string, readonly string[]>;
  /** Opcional: claves de 6 por clase. Sin él, las claves no se validan aquí. */
  clavesPorClase?: ReadonlyMap<string, ReadonlySet<string>>;
};

export class ErrorDeEquivalencias extends Error {
  constructor(
    readonly linea: number,
    detalle: string,
  ) {
    super(`posiciones-por-familia.md, línea ${linea}: ${detalle}`);
  }
}

/* El volcado escribe los nombres con el acento roto («PU�O», «ATR�S») y
 * con erratas («IZQUIERO»): se compara sin acentos, y el carácter roto vale
 * por cualquier letra. */
const plano = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/\s+/g, " ").trim();

/** ¿El nombre escrito en el .md es el de esta región del ERP? */
export function mismaRegion(escrito: string, delErp: string): boolean {
  const a = plano(escrito);
  const b = plano(delErp);
  if (a === b) return true;
  if (!b.includes("�") || a.length !== b.length) return false;
  return [...b].every((c, i) => c === "�" || c === a[i]);
}

const celdas = (linea: string) =>
  linea
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());

const lista = (c: string) =>
  c === "—" || c === "-" || c === ""
    ? []
    : c
        .split(";")
        .map((x) => x.trim())
        .filter(Boolean);

/** El .md → equivalencias validadas. Lanza `ErrorDeEquivalencias` con la línea. */
export function parsearEquivalencias(texto: string, erp: IndiceDelErp): Equivalencias {
  const lineas = texto.split(/\r?\n/);
  const clases: Record<string, TablaDeClase> = {};
  let actual: TablaDeClase | null = null;
  let encabezado = false;
  const borrador = /por validar con Bordados/i.test(texto);

  lineas.forEach((cruda, i) => {
    const n = i + 1;
    const l = cruda.trim();
    const sec = /^##\s+(\S+)\s*(?:·\s*(.+))?$/.exec(l);
    if (sec) {
      const clase = sec[1]!.toUpperCase();
      if (clases[clase]) throw new ErrorDeEquivalencias(n, `la clase ${clase} ya tiene tabla`);
      actual = {
        clase,
        nombre: sec[2]?.trim() || clase,
        linea: n,
        sinEquivalencias: null,
        filas: {},
      };
      clases[clase] = actual;
      encabezado = false;
      return;
    }
    if (!actual) return;
    const sin = /^Sin equivalencias:\s*(.*)$/i.exec(l);
    if (sin) {
      if (!sin[1]!.trim()) throw new ErrorDeEquivalencias(n, "«Sin equivalencias» sin motivo");
      actual.sinEquivalencias = sin[1]!.trim();
      return;
    }
    if (!l.startsWith("|")) return;
    const c = celdas(l);
    if (!encabezado) {
      if (c[0]?.toLowerCase() !== "origen" || c.length !== 4)
        throw new ErrorDeEquivalencias(
          n,
          "el encabezado tiene que ser | Origen | Regiones del ERP | Claves del ERP | Nota |",
        );
      encabezado = true;
      return;
    }
    if (c.every((x) => /^-+$/.test(x))) return;
    if (c.length !== 4)
      throw new ErrorDeEquivalencias(n, `la fila tiene ${c.length} columnas y deben ser 4`);
    const r = esquemaFila.safeParse({
      origen: c[0],
      regiones: lista(c[1]!),
      claves: lista(c[2]!).map((x) => x.toUpperCase()),
      nota: c[3],
    });
    if (!r.success)
      throw new ErrorDeEquivalencias(n, r.error.issues.map((x) => x.message).join("; "));
    const fila = { ...r.data, linea: n };
    if (actual.filas[fila.origen])
      throw new ErrorDeEquivalencias(
        n,
        `«${fila.origen}» ya tiene equivalencia en ${actual.clase}`,
      );
    if (fila.regiones.length === 0 && fila.claves.length === 0 && !fila.nota)
      throw new ErrorDeEquivalencias(
        n,
        `«${fila.origen}» sin destino necesita una nota que diga por qué`,
      );
    const delErp = erp.regionesPorClase.get(actual.clase);
    if (!delErp)
      throw new ErrorDeEquivalencias(n, `la clase ${actual.clase} no tiene regiones en el ERP`);
    for (const reg of fila.regiones)
      if (!delErp.some((x) => mismaRegion(reg, x)))
        throw new ErrorDeEquivalencias(
          n,
          `la región «${reg}» no existe en el ERP para ${actual.clase}`,
        );
    const claves = erp.clavesPorClase?.get(actual.clase);
    if (erp.clavesPorClase)
      for (const k of fila.claves)
        if (!claves?.has(k))
          throw new ErrorDeEquivalencias(
            n,
            `la clave ${k} no existe en el ERP para ${actual.clase}`,
          );
    (actual.filas as Record<string, FilaDeEquivalencia>)[fila.origen] = fila;
  });

  for (const t of Object.values(clases))
    if (!t.sinEquivalencias && Object.keys(t.filas).length === 0)
      throw new ErrorDeEquivalencias(
        t.linea,
        `la clase ${t.clase} no tiene tabla ni «Sin equivalencias: <motivo>»`,
      );
  return { borrador, clases };
}

/* ── LAS REGIONES DEL ERP ───────────────────────────────────────────────── */

type RegionJson = { idRegion: number; nombreRegion: string };
type PrendaJson = { idClase: string } & Record<string, unknown>;
const prendasJson = (regionesPorPrenda as { prendas: PrendaJson[] }).prendas;

/** `Id_Region` → nombre, del dibujo del ERP (`regiones-por-prenda.json`). */
export const NOMBRE_DE_REGION: ReadonlyMap<number, string> = (() => {
  const m = new Map<number, string>();
  for (const p of prendasJson)
    for (const lado of ["frente", "espalda", "lateral"])
      for (const r of (p[lado] as RegionJson[] | undefined) ?? [])
        m.set(r.idRegion, r.nombreRegion.trim());
  return m;
})();

/** Índice ligero (el que carga la tablet): regiones por clase según el dibujo
 *  del ERP. Las claves se validan en la eval contra pvuPosicionPrenda
 *  (`indiceDesdeTipoPrenda`), que pesa ~0.9 MB y no viaja a la tablet. */
export function indiceDesdeRegiones(): IndiceDelErp {
  const m = new Map<string, string[]>();
  for (const p of prendasJson) {
    const clase = String(p.idClase).trim().toUpperCase();
    const ya = m.get(clase) ?? [];
    for (const lado of ["frente", "espalda", "lateral"])
      for (const r of (p[lado] as RegionJson[] | undefined) ?? []) ya.push(r.nombreRegion.trim());
    m.set(clase, [...new Set(ya)]);
  }
  return { regionesPorClase: m };
}
