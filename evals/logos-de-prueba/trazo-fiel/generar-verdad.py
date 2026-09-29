"""La verdad del eval de trazo fiel: palabras convertidas a CONTORNOS con
fontTools (Arial = sans, Georgia = serif, de C:/Windows/Fonts), escritas como
SVG de trayectos puros. Así la verdad no depende de qué fuentes tenga el
rasterizador y se conoce el número de nodos del ideal (M + un nodo por tramo).

  python evals/logos-de-prueba/trazo-fiel/generar-verdad.py
"""
import json, os
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import RecordingPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

AQUI = os.path.dirname(os.path.abspath(__file__))
FUENTES = {"sans": "C:/Windows/Fonts/arialbd.ttf", "serif": "C:/Windows/Fonts/georgia.ttf"}
CASOS = [("bordado-sans", "sans", "BORDADO", "#1a1a1a"), ("obra808-sans", "sans", "OBRA 808", "#0b3d91"),
         ("texas-serif", "serif", "TEXAS", "#1a1a1a"), ("apego-serif", "serif", "apego", "#b01c2e"),
         ("bordado-serif", "serif", "BORDADO", "#0b3d91")]
indice = []
for id_, fam, texto, color in CASOS:
    f = TTFont(FUENTES[fam]); gs = f.getGlyphSet(); cmap = f.getBestCmap(); upm = f["head"].unitsPerEm
    s = 100.0 / upm  # 100 unidades de alto de em
    x = 0.0; rec = RecordingPen(); svg = SVGPathPen(gs)
    for ch in texto:
        g = cmap[ord(ch)]
        t = (s, 0, 0, -s, x, 80)
        gs[g].draw(TransformPen(svg, t)); gs[g].draw(TransformPen(rec, t))
        x += gs[g].width * s
    nodos = 0
    for op, args in rec.value:
        if op == "moveTo": nodos += 1
        elif op == "lineTo": nodos += 1
        elif op == "qCurveTo": nodos += len(args) - 1 if args[-1] is not None else len(args)
        elif op == "curveTo": nodos += 1
    xs = [p[0] for op, a in rec.value for p in a if p]; ys = [p[1] for op, a in rec.value for p in a if p]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    m = 8
    vb = (x0 - m, y0 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m)
    cuerpo = f'<path fill="{color}" fill-rule="nonzero" d="{svg.getCommands()}"/>'
    open(os.path.join(AQUI, id_ + ".svg"), "w").write(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb[0]:.3f} {vb[1]:.3f} {vb[2]:.3f} {vb[3]:.3f}">{cuerpo}</svg>')
    indice.append({"id": id_, "texto": texto, "familia": fam, "colores": [color], "nodosIdeal": nodos})
# El escudo: dos colores, un hueco real (el ojo del anillo) y esquinas vivas.
escudo = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 -8 116 136">'
  '<path fill="#0b3d91" fill-rule="evenodd" d="M0 0 L100 0 L100 70 C100 95 75 112 50 120 C25 112 0 95 0 70 Z '
  'M50 30 C63.8 30 75 41.2 75 55 C75 68.8 63.8 80 50 80 C36.2 80 25 68.8 25 55 C25 41.2 36.2 30 50 30 Z"/>'
  '<path fill="#e3b21b" d="M10 8 L90 8 L90 20 L10 20 Z"/></svg>')
open(os.path.join(AQUI, "escudo.svg"), "w").write(escudo)
indice.append({"id": "escudo", "texto": "escudo", "familia": "forma", "colores": ["#0b3d91", "#e3b21b"], "nodosIdeal": 5 + 5 + 5})
json.dump(indice, open(os.path.join(AQUI, "indice.json"), "w"), indent=1)
print(json.dumps(indice))
