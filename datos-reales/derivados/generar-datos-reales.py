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

# ---- Medidas de bordado por posicion (de las 9 548 reglas) ----
#
# DOS DEFECTOS VIVIAN AQUI, Y LOS DOS INFLABAN LA MEDIDA.
#
# 1. SE AGRUPABA SOLO POR `clave`, ignorando la sublinea. Siete claves existen
#    en DOS sublineas —una de bordado y otra de impreso DTF— y quedaban
#    fusionadas: la posicion de bordado `01-DZ` (solo diametro 13) acababa
#    cargando el `ancho 6, alto 36` del impreso `05-DZ`. Doce posiciones de 131
#    terminaban con una medida que no existe en ninguna fila del CSV.
#
# 2. SE TOMABA EL MAXIMO entre todas las tallas. `03-CV` mide 11 cm de aro en
#    CH, 0M, 0L, XL y 2L, y 13 solo en 3L; se guardaba 13 para todas. Dos
#    centimetros de mas en manga para cinco tallas de seis.
#
# Una medida inflada no es un detalle: pasa una validacion que el ERP
# rechazaria, y el logotipo no cabe en el aro.
#
# AHORA: la llave es (sublinea, clave) —que es la llave de negocio real, la
# misma que usa `PosicionCompleta = IdLinea + IdSubLinea + Posc` en el ERP— y
# la medida se guarda POR TALLA. `POSICIONES_BORDADO` conserva su forma para no
# romper a quien la consume, pero su medida es ahora la MENOR de las tallas
# —la unica que se puede prometer sin saber la talla— y el detalle completo
# viaja aparte en `MEDIDAS_POR_TALLA`.
def num(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None

med = {}          # (sublinea, clave) -> talla -> medidas
for r in rows(os.path.join(BASE, "catalogo-bordado/posiciones_bordado.csv")):
    k = r.get("clave") or r.get("CLave") or ""
    sub = r.get("sublinea") or ""
    talla = r.get("talla") or ""
    if not k or not sub or not talla:
        continue
    med.setdefault((sub, k), {})[talla] = {
        "diametro": num(r.get("diametro_max_cm")),
        "ancho": num(r.get("ancho_max_cm")),
        "alto": num(r.get("alto_max_cm")),
    }

MEDIDAS_POR_TALLA = []
for (sub, k), portalla in sorted(med.items()):
    MEDIDAS_POR_TALLA.append({"sublinea": sub, "clave": k, "tallas": portalla})

def menor(portalla, campo):
    """La medida que se puede prometer sin saber la talla: la mas chica de las
    tabuladas. Prometer la mayor es prometer un bordado que en la talla del
    cliente no cabe."""
    vs = [m[campo] for m in portalla.values() if m[campo] is not None]
    return min(vs) if vs else None

for p in POSICIONES:
    portalla = med.get((p["sublinea"], p["clave"]))
    if portalla:
        p.update({c: menor(portalla, c) for c in ("diametro", "ancho", "alto")})
        p["variaPorTalla"] = any(
            len({m[c] for m in portalla.values()}) > 1 for c in ("diametro", "ancho", "alto")
        )
        p["tallas"] = sorted(portalla)
    else:
        p.update({"diametro": None, "ancho": None, "alto": None})
        p["variaPorTalla"] = False
        p["tallas"] = []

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
out.write("/** La medida de cada posicion TALLA POR TALLA. POSICIONES_BORDADO trae la menor,\n"
          " *  que es la unica que se puede prometer sin saber la talla; esta es la completa. */\n")
out.write(ts("MEDIDAS_POR_TALLA", MEDIDAS_POR_TALLA))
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

# EL ARCHIVO SE FORMATEA AQUI, Y NO A MANO DESPUES.
#
# `json.dumps` no escribe como escribe prettier, asi que el generado entraba en
# conflicto con el lint del proyecto. Con los catalogos chicos eran cinco
# errores que alguien arreglaba a mano y volvian en la siguiente corrida; al
# entrar `MEDIDAS_POR_TALLA` se volvieron catorce mil, y el archivo dejo de
# poder pasar `npm run lint`.
#
# Un archivo generado que no cumple las reglas del repo obliga a elegir entre
# regenerar y tener el lint limpio, y esa eleccion no deberia existir. Se
# formatea como parte de generarlo. Si prettier no esta, se avisa y se sigue:
# el dato ya quedo escrito, que es lo que importa.
try:
    import subprocess
    subprocess.run(["npx", "prettier", "--write", OUT], check=True,
                   shell=(os.name == "nt"), capture_output=True)
    print("formateado con prettier")
except Exception as e:  # noqa: BLE001 - es un aviso, no un fallo del generador
    print("AVISO: no se pudo correr prettier (%s). Correlo a mano sobre %s" % (e, OUT))

print("\nescrito %s | %.0f KB" % (OUT, os.path.getsize(OUT) / 1024))
print("sucursales=%d (con serie=%d) estatus=%d tallas=%d tamanos=%d posiciones=%d modelos=%d skus=%d"
      % (len(SUCURSALES), sum(1 for s in SUCURSALES if s["serie"]), len(ESTATUS), len(TALLAS),
         len(TAMANOS_LOGO), len(POSICIONES), len(MODELOS), len(SKUS)))
print("posiciones con medida:", sum(1 for p in POSICIONES if p["diametro"] or p["ancho"]))
