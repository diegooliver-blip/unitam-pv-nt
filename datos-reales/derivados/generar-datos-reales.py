# -*- coding: utf-8 -*-
"""Genera src/lib/datos-reales.ts desde los archivos reales de datos-reales/.
Ejecutar desde la raiz del proyecto:
  python datos-reales/derivados/generar-datos-reales.py
"""
import csv, json, io, os, collections

BASE = "datos-reales"
OUT = "src/lib/datos-reales.ts"

def rows(path):
    with io.open(path, encoding="utf-8-sig", newline="") as fh:
        for r in csv.DictReader(fh):
            yield {k: (v.strip() if isinstance(v, str) else v) for k, v in r.items() if k}

def head(path):
    with io.open(path, encoding="utf-8-sig", newline="") as fh:
        return next(csv.reader(fh))

for f in ("catalogo-bordado/skus.csv", "catalogo-bordado/posiciones_bordado.csv",
          "catalogo-bordado/variantes_producto.csv"):
    print("HDR", f, "=", head(os.path.join(BASE, f)))

# ---- ERP: catalogos del CSV de 1.49 GB ----
erp = json.load(io.open(os.path.join(BASE, "derivados/erp-catalogos-reales.json"), encoding="utf-8"))
cat = erp["catalogos"]
def vals(k, drop_null=True):
    out = []
    for x in cat[k]["top"]:
        v = x["valor"]
        if drop_null and (not v or v.upper() == "NULL"):
            continue
        out.append({"valor": v, "n": x["renglones"]})
    return out

series = {x["valor"]: x["renglones"] for x in cat["serie_documento"]["top"]}
sucursales = vals("empresa_sucursal")
# empareja sucursal con su serie por volumen de renglones (misma cuenta en ambas columnas)
por_n = collections.defaultdict(list)
for s, n in series.items():
    por_n[n].append(s)
SUCURSALES = []
for s in sucursales:
    cands = por_n.get(s["n"], [])
    SUCURSALES.append({"clave": s["valor"], "serie": cands[0] if len(cands) == 1 else "",
                       "renglones": s["n"]})

FRONTERA = ["TIJUANA", "BTIJUANA2", "2MEXICALI", "BMEXICALI", "CDJUAREZ", "JUAREZ2", "3JUAREZ",
            "REYNOSA", "PIEDRASNEGRAS", "MATAMOROS", "NOGALES", "CABOS", "FORTLAUDER"]

ESTATUS = [{"codigo": r["estatus_codigo"], "nombre": r["estatus_descripcion"],
            "etapa": r["categoria"], "orden": int(r["orden_sugerido"]),
            "n": int(r["num_ocurrencias"])}
           for r in rows(os.path.join(BASE, "erp/catalogo_estatus.csv"))]
ESTATUS.sort(key=lambda e: (e["orden"], -e["n"]))

TALLAS = [{"codigo": r["codigo"], "orden": int(r["orden"]), "etiqueta": r["etiqueta_sugerida"]}
          for r in rows(os.path.join(BASE, "catalogo-bordado/tallas.csv"))]

TAMANOS_LOGO = [{"tipo": r["tipo"], "tamano": r["tamano"], "clave": r["clave"],
                 "descripcion": r["descripcion"], "precio": float(r["precio"]),
                 "lista": r["lista_precio"]}
                for r in rows(os.path.join(BASE, "catalogo-bordado/tamanos_logotipos.csv"))]

POSICIONES = [{"sublinea": r["sublinea"], "clave": r["clave"], "descripcion": r["descripcion"],
               "usos": int(r["num_usos"])}
              for r in rows(os.path.join(BASE, "catalogo-bordado/catalogo_posiciones.csv"))]
POSICIONES.sort(key=lambda p: -p["usos"])

MODELOS = []
for r in rows(os.path.join(BASE, "catalogo-bordado/variantes_producto.csv")):
    MODELOS.append({
        "modelo": r["modelo_base"], "genero": r.get("genero") or "",
        "material": r.get("material") or "", "manga": r.get("manga") or "",
        "color": r.get("color_aprox") or "", "descripcion": r.get("descripcion_ejemplo") or "",
        "tallas": [t for t in (r.get("tallas_disponibles") or "").split("|") if t],
        "precioMin": float(r["precio_min"]) if r.get("precio_min") else 0.0,
        "precioMax": float(r["precio_max"]) if r.get("precio_max") else 0.0,
    })

SKUS = []
for r in rows(os.path.join(BASE, "catalogo-bordado/skus.csv")):
    SKUS.append({"sku": r["sku"], "modelo": r["modelo_base"], "talla": r["talla_codigo"],
                 "tallaOrden": int(r["talla_orden"]) if r.get("talla_orden") else 0,
                 "genero": r.get("genero") or "", "material": r.get("material") or "",
                 "manga": r.get("manga") or "", "color": r.get("color_aprox") or "",
                 "descripcion": r.get("descripcion") or "",
                 "precio": float(r["precio"]), "lista": r.get("lista_precio") or ""})
SKUS.sort(key=lambda x: (x["modelo"], x["tallaOrden"]))

# ---- Medidas maximas de bordado por posicion (de las 9 548 reglas) ----
med = {}
for r in rows(os.path.join(BASE, "catalogo-bordado/posiciones_bordado.csv")):
    k = r.get("clave") or r.get("CLave") or ""
    if not k:
        continue
    def num(x):
        try:
            return float(x)
        except (TypeError, ValueError):
            return None
    d, a, al = num(r.get("diametro_max_cm")), num(r.get("ancho_max_cm")), num(r.get("alto_max_cm"))
    cur = med.setdefault(k, {"diametro": None, "ancho": None, "alto": None})
    for campo, v in (("diametro", d), ("ancho", a), ("alto", al)):
        if v is not None and (cur[campo] is None or v > cur[campo]):
            cur[campo] = v
for p in POSICIONES:
    p.update(med.get(p["clave"], {"diametro": None, "ancho": None, "alto": None}))

def ts(name, value, tipo=None):
    ann = ": " + tipo if tipo else ""
    return "export const %s%s = %s as const;\n\n" % (name, ann, json.dumps(value, ensure_ascii=False, indent=1))

out = io.StringIO()
out.write("""/* ARCHIVO GENERADO — no editar a mano.
 * Fuente: datos-reales/ · Regenerar con:
 *   python datos-reales/derivados/generar-datos-reales.py
 * Cada catalogo de aqui sale de un archivo real medido. Ver
 * datos-reales/MASTER-DATOS-REALES.md para el origen de cada cifra.
 */

""")
out.write(ts("SUCURSALES", SUCURSALES))
out.write(ts("SUCURSALES_FRONTERA", FRONTERA))
out.write("/** IVA real: 16 % nacional, 8 % en region fronteriza (264 070 renglones del ERP). */\n")
out.write("export const IVA_NACIONAL = 0.16;\nexport const IVA_FRONTERA = 0.08;\n")
out.write("export function ivaDeSucursal(clave: string): number {\n"
          "  return (SUCURSALES_FRONTERA as readonly string[]).includes(clave)\n"
          "    ? IVA_FRONTERA\n    : IVA_NACIONAL;\n}\n\n")
out.write(ts("ESTATUS", ESTATUS))
out.write(ts("LISTAS_PRECIOS", vals("lista_precios")))
out.write(ts("CONDICIONES_PAGO", vals("condicion_pago")))
out.write(ts("TIPOS_DOCUMENTO", vals("tipo_documento")))
out.write(ts("PAQUETERIAS", vals("almacen_tipo")))
out.write(ts("TALLAS", TALLAS))
out.write(ts("TAMANOS_LOGOTIPO", TAMANOS_LOGO))
out.write(ts("TIPOS_PERSONALIZACION", sorted({t["tipo"] for t in TAMANOS_LOGO})))
out.write(ts("POSICIONES_BORDADO", POSICIONES))
out.write(ts("MODELOS", MODELOS))
out.write(ts("SKUS", SKUS))
out.write("""export type Sucursal = (typeof SUCURSALES)[number];
export type Estatus = (typeof ESTATUS)[number];
export type Talla = (typeof TALLAS)[number];
export type TamanoLogotipo = (typeof TAMANOS_LOGOTIPO)[number];
export type PosicionBordado = (typeof POSICIONES_BORDADO)[number];
export type Modelo = (typeof MODELOS)[number];
export type Sku = (typeof SKUS)[number];

export const formatoMXN = (n: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(n);
""")
io.open(OUT, "w", encoding="utf-8", newline="\n").write(out.getvalue())
print("\nescrito %s | %.0f KB" % (OUT, os.path.getsize(OUT) / 1024))
print("sucursales=%d (con serie=%d) estatus=%d tallas=%d tamanos=%d posiciones=%d modelos=%d skus=%d"
      % (len(SUCURSALES), sum(1 for s in SUCURSALES if s["serie"]), len(ESTATUS), len(TALLAS),
         len(TAMANOS_LOGO), len(POSICIONES), len(MODELOS), len(SKUS)))
print("posiciones con medida:", sum(1 for p in POSICIONES if p["diametro"] or p["ancho"]))
