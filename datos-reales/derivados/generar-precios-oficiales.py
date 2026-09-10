# -*- coding: utf-8 -*-
"""Genera src/lib/precios.ts desde la Lista de Precios OFICIAL.

Ejecutar desde la raiz del proyecto:
  python datos-reales/derivados/generar-precios-oficiales.py

Estructura del Excel: una hoja, agrupada por renglones 'Clase: X'. Por cada
SKU hay uno o varios renglones, cada uno con una TALLA que es el tope de un
tramo de precio: el renglon 'XL' cubre todas las tallas hasta XL, el '2L'
cubre de ahi para arriba. Siete listas de precios por renglon.
"""
import openpyxl, io, json, os, re, collections

XL = "datos-reales/excel/ListadePrecios OFICIAL.xlsx"
POS = "datos-reales/catalogo-bordado/tamanos_logotipos.csv"
OUT = "src/lib/precios.ts"

LISTAS = ["MENUDEO", "MEDIO MAYOREO", "MAYOREO", "DISTRIBUIDOR",
          "FL DISTRIBUIDOR", "PLATINO", "APROMOCION"]

# Orden de talla del catalogo real, mas las numericas de pantalon y calzado.
ORDEN = {"XS": 1, "0S": 2, "CH": 3, "S": 3, "0M": 4, "M": 4, "0L": 5, "L": 5,
         "XL": 6, "2L": 7, "2XL": 7, "3L": 8, "3XL": 8, "4L": 9, "UN": 0}

def orden_talla(t):
    t = (t or "").strip().upper()
    if t in ORDEN:
        return ORDEN[t]
    m = re.match(r"^(\d{2,3})$", t)
    if m:  # tallas numericas: 28, 30, 42, 44...
        return 100 + int(m.group(1))
    return 50

S = lambda v: "" if v is None else str(v).strip()

def num(v):
    try:
        f = float(str(v).replace(",", ""))
        return round(f, 2) if f > 0 else None
    except (TypeError, ValueError):
        return None

wb = openpyxl.load_workbook(XL, read_only=True, data_only=True)
filas = list(wb.worksheets[0].iter_rows(values_only=True))
wb.close()

clase = ""
crudo = collections.OrderedDict()  # (clase, sku) -> {desc, tramos}
for r in filas[1:]:
    a = S(r[0])
    if a.lower().startswith("clase"):
        clase = a.split(":", 1)[1].strip()
        continue
    sku = S(r[1])
    if not sku:
        continue
    precios = {}
    for i, lista in enumerate(LISTAS):
        p = num(r[4 + i]) if len(r) > 4 + i else None
        if p is not None:
            precios[lista] = p
    if not precios:
        continue
    k = (clase, sku)
    e = crudo.setdefault(k, {"desc": S(r[2]), "tramos": []})
    e["tramos"].append({"talla": S(r[3]).upper(), "precios": precios})

for e in crudo.values():
    e["tramos"].sort(key=lambda t: orden_talla(t["talla"]))

# ── Fotos: la llave de foto es el modelo largo; el SKU de precios es su
#    prefijo de 10. Se resuelve por prefijo.
fotos_keys = []
if os.path.exists("src/lib/fotos.ts"):
    fotos_keys = re.findall(r'"([A-Z0-9]{8,20})":\{"principal', io.open("src/lib/fotos.ts", encoding="utf-8").read())

def foto_de(sku):
    for k in fotos_keys:
        if k.startswith(sku):
            return k
    return ""

# ── Genero y familia se leen del propio SKU y de la descripcion.
def genero_de(sku, desc):
    d = desc.upper()
    if " DAMA" in d or d.endswith("DAMA"):
        return "Dama"
    if " CAB" in d or "CABALLERO" in d:
        return "Caballero"
    if "UNISEX" in d:
        return "Unisex"
    g = sku[4:5]
    return {"C": "Caballero", "D": "Dama", "S": "Unisex"}.get(g, "")

PRODUCTOS, SERVICIOS, CINTAS = [], [], []
for (cl, sku), e in crudo.items():
    fila = {
        "sku": sku,
        "clase": cl,
        "descripcion": e["desc"],
        "tramos": e["tramos"],
    }
    if cl == "CINTAS":
        CINTAS.append(fila)
    elif cl == "LOGOS":
        SERVICIOS.append(fila)
    else:
        fila["genero"] = genero_de(sku, e["desc"])
        fila["foto"] = foto_de(sku)
        PRODUCTOS.append(fila)

# ── Dimensiones reales de cada tipo/tamano de logotipo, del otro Excel.
dim = {}
if os.path.exists(POS):
    import csv
    for r in csv.DictReader(io.open(POS, encoding="utf-8-sig")):
        dim[r["clave"].strip()] = {"tipo": r["tipo"].strip(), "tamano": r["tamano"].strip()}

for s in SERVICIOS:
    d = dim.get(s["sku"])
    if d:
        s["tipo"] = d["tipo"]
        s["tamano"] = d["tamano"]
    else:
        t = s["descripcion"].upper()
        s["tipo"] = ("Impreso" if "IMPRES" in t else "Vinil" if "VINIL" in t
                     else "Parche" if "PARCHE" in t else "Gorra" if "GORRA" in t
                     else "Digitalizacion" if "DIGITALIZ" in t else "Bordado")
        s["tamano"] = ("Chico" if "CHICO" in t or "CHICA" in t else
                       "Mediano" if "MEDIANO" in t else
                       "Grande" if "GRANDE" in t else "")
    m = re.search(r"(\d{1,3})\s*[Xx]\s*(\d{1,3})", s["descripcion"])
    if m:
        s["anchoCm"] = int(m.group(1))
        s["altoCm"] = int(m.group(2))

def ts(nombre, valor):
    return "export const %s = %s as const;\n\n" % (
        nombre, json.dumps(valor, ensure_ascii=False, separators=(",", ":")))

out = io.StringIO()
out.write('''/* ARCHIVO GENERADO — no editar a mano.
 * Fuente: datos-reales/excel/ListadePrecios OFICIAL.xlsx
 * Regenerar con:
 *   python datos-reales/derivados/generar-precios-oficiales.py
 *
 * Cada SKU trae TRAMOS de precio por talla: el tramo "XL" cubre todas las
 * tallas hasta XL, el "2L" de ahi para arriba. Asi es como el ERP cobra las
 * tallas extendidas, y por eso no existe un precio unico por modelo.
 *
 * Siete listas de precios reales. La lista sin precio en un SKU significa
 * que ese producto no se vende en esa lista — no que valga cero.
 */

export const LISTAS = %s as const;
export type Lista = (typeof LISTAS)[number];

export type Tramo = { talla: string; precios: Partial<Record<Lista, number>> };
export type Articulo = {
  sku: string;
  clase: string;
  descripcion: string;
  tramos: readonly Tramo[];
};
export type Producto = Articulo & { genero: string; foto: string };
export type Servicio = Articulo & {
  tipo: string;
  tamano: string;
  anchoCm?: number;
  altoCm?: number;
};

''' % json.dumps(LISTAS, ensure_ascii=False))
out.write("/** %d prendas del catalogo oficial. */\n" % len(PRODUCTOS))
out.write("export const PRODUCTOS: readonly Producto[] = " +
          json.dumps(PRODUCTOS, ensure_ascii=False, separators=(",", ":")) + ";\n\n")
out.write("/** %d logotipos, bordados, impresos, parches y vinil. */\n" % len(SERVICIOS))
out.write("export const SERVICIOS: readonly Servicio[] = " +
          json.dumps(SERVICIOS, ensure_ascii=False, separators=(",", ":")) + ";\n\n")
out.write("/** %d cintas reflejantes y accesorios de cinta. */\n" % len(CINTAS))
out.write("export const CINTAS: readonly Articulo[] = " +
          json.dumps(CINTAS, ensure_ascii=False, separators=(",", ":")) + ";\n\n")
out.write(ts("CLASES", sorted({p["clase"] for p in PRODUCTOS})))
out.write('''const ORDEN_TALLA: Record<string, number> = %s;

export function ordenTalla(t: string): number {
  const k = (t || "").trim().toUpperCase();
  if (k in ORDEN_TALLA) return ORDEN_TALLA[k]!;
  const n = /^(\\d{2,3})$/.exec(k);
  return n ? 100 + Number(n[1]) : 50;
}

/** Precio de un artículo para una talla y una lista. Devuelve el tramo que
 * cubre esa talla: el primero cuyo tope la alcanza, y si la talla es más
 * grande que todos los tramos, el último. `null` cuando ese artículo no se
 * vende en esa lista. */
export function precioDe(a: Articulo, talla: string, lista: Lista): number | null {
  if (a.tramos.length === 0) return null;
  const o = ordenTalla(talla);
  const tramo =
    a.tramos.find((t) => ordenTalla(t.talla) >= o) ?? a.tramos[a.tramos.length - 1]!;
  return tramo.precios[lista] ?? null;
}

/** Tallas que el artículo cotiza, expandidas del catálogo real de tallas. */
export function tallasDe(a: Articulo): string[] {
  return a.tramos.map((t) => t.talla).filter(Boolean);
}

/** Rango de precio de un artículo en una lista, para pintar "desde–hasta". */
export function rangoDe(a: Articulo, lista: Lista): { min: number; max: number } | null {
  const vs = a.tramos.map((t) => t.precios[lista]).filter((v): v is number => v != null);
  if (vs.length === 0) return null;
  return { min: Math.min(...vs), max: Math.max(...vs) };
}

const porSku = new Map<string, Articulo>(
  [...PRODUCTOS, ...SERVICIOS, ...CINTAS].map((a) => [a.sku, a]),
);
export const articuloPorSku = (sku: string): Articulo | null => porSku.get(sku) ?? null;

/** Digitalización real del ERP: LG012A para bordado, LG013A para impreso. */
export function cargoDigitalizacion(lista: Lista, impreso = false): number {
  const a = porSku.get(impreso ? "LG013A" : "LG012A");
  return (a && precioDe(a, "UN", lista)) ?? 137.93;
}

export const formatoMXN = (n: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
''' % json.dumps(ORDEN, ensure_ascii=False))

io.open(OUT, "w", encoding="utf-8", newline="\n").write(out.getvalue())
print("escrito %s | %.0f KB" % (OUT, os.path.getsize(OUT) / 1024))
print("productos=%d servicios=%d cintas=%d clases=%d" % (
    len(PRODUCTOS), len(SERVICIOS), len(CINTAS), len({p["clase"] for p in PRODUCTOS})))
print("productos con foto=%d" % sum(1 for p in PRODUCTOS if p["foto"]))
print("listas:", ", ".join(LISTAS))
