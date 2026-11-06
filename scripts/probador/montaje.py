import sys
from PIL import Image
S, col, z = sys.argv[1], sys.argv[2], sys.argv[3]
ts = "pique jersey oxford gabardina mezclilla popelina lino nylon malla foamy".split()
W, H = 640, 400
m = Image.new("RGB", (W * 2, H * 5))
for i, t in enumerate(ts):
    im = Image.open(f"{S}/{t}-{col}-z{z}.png").crop((320, 200, 960, 600))
    m.paste(im, ((i % 2) * W, (i // 2) * H))
m.save(f"{S}/montaje-{col}-z{z}.png")
