import sys
from PIL import Image
S, pref = sys.argv[1], sys.argv[2]
casos = [("gabardina","1c2b4a"),("pique","f2f1ec"),("mezclilla","2b3f66"),("jersey","141414")]
W, H = 640, 400
for z in ("1","4"):
    m = Image.new("RGB", (W * 2, H * 2))
    for i, (t, c) in enumerate(casos):
        im = Image.open(f"{S}/{pref}{t}-{c}-z{z}.png").resize((W, H), Image.LANCZOS) if z == "1" else Image.open(f"{S}/{pref}{t}-{c}-z{z}.png").crop((320, 200, 960, 600))
        m.paste(im, ((i % 2) * W, (i // 2) * H))
    m.save(f"{S}/{pref}montaje-z{z}.png")
