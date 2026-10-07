"""Máscara de IS-Net cuantizado vs original (onnxruntime CPU).

    <venv>/python -I scripts/modelos-hd/comparar-isnet.py <dir-modelos> <raíz-del-repo>

Mismo preproceso que `aTensorIsnet` (hd-local/nucleo.ts): 1024² bilineal,
/max, menos media. Máscara = salida min-max ≥ 0.5. Criterio de la orden:
IoU medio ≥ 0.98 y ninguno < 0.95. Usa ≤ 12 imágenes: los fixtures del repo
y, para completar, degradaciones tipo WhatsApp (desenfoque, JPEG q15, giro,
oscurecida) de `e2e/fixtures/formatos/logo.png`.
"""

import io
import sys
import time
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageEnhance, ImageFilter

CASOS = [
    "evals/logos-de-prueba/01-recorte.png",
    "e2e/fixtures/formatos/logo.png",
    "e2e/fixtures/formatos/logo.jpg",
    "e2e/fixtures/formatos/logo.webp",
    "e2e/fixtures/formatos/logo-exif-6.jpg",
    "e2e/fixtures/reconstruccion/1203x901.png",
    "e2e/fixtures/reconstruccion-foto-borrosa.png",
    "public/logo-unitam.png",
]


def degradadas(base: Image.Image):
    yield "logo.png+desenfoque", base.filter(ImageFilter.GaussianBlur(3))
    b = io.BytesIO()
    base.save(b, "JPEG", quality=15)
    yield "logo.png+jpeg-q15", Image.open(io.BytesIO(b.getvalue())).convert("RGB")
    yield "logo.png+giro-7", base.rotate(7, expand=True, fillcolor=(235, 235, 230))
    yield "logo.png+oscura", ImageEnhance.Brightness(base).enhance(0.55)


def tensor(img: Image.Image) -> np.ndarray:
    a = np.asarray(img.convert("RGB").resize((1024, 1024), Image.BILINEAR), dtype=np.float32)
    a = a / max(1.0, float(a.max())) - np.array([0.485, 0.456, 0.406], dtype=np.float32)
    return a.transpose(2, 0, 1)[None].astype(np.float32)


def mascara(s: ort.InferenceSession, t: np.ndarray):
    t0 = time.perf_counter()
    o = s.run(None, {s.get_inputs()[0].name: t})[0][0, 0].astype(np.float32)
    ms = (time.perf_counter() - t0) * 1000
    o = (o - o.min()) / ((o.max() - o.min()) or 1)
    return o >= 0.5, ms


def main() -> None:
    d, raiz = Path(sys.argv[1]), Path(sys.argv[2])
    imgs = []
    for c in CASOS:
        p = raiz / c
        try:
            imgs.append((c.split("/")[-1], Image.open(p).convert("RGB")))
        except Exception as e:  # noqa: BLE001
            print(f"  {c}: se omite ({e})")
    base = Image.open(raiz / "e2e/fixtures/formatos/logo.png").convert("RGB")
    imgs += list(degradadas(base))
    imgs = imgs[:12]
    opc = ort.SessionOptions()
    opc.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    ses = {
        k: ort.InferenceSession(str(d / f"isnet-general-use{k}.onnx"), opc, providers=["CPUExecutionProvider"])
        for k in ("", ".int8-dinamico", ".int8", ".fp16")
    }
    res = {k: [] for k in ses if k}
    tms = {k: [] for k in ses}
    print(f"{'imagen':32s} {'ms orig':>8s}" + "".join(f" {'ms '+k[1:]:>14s} {'IoU':>7s}" for k in res))
    for nombre, im in imgs:
        t = tensor(im)
        m0, ms0 = mascara(ses[""], t)
        tms[""].append(ms0)
        fila = f"{nombre:32s} {ms0:8.0f}"
        for k in res:
            m, ms = mascara(ses[k], t)
            u = np.logical_or(m0, m).sum()
            iou = float(np.logical_and(m0, m).sum() / u) if u else 1.0
            res[k].append(iou)
            tms[k].append(ms)
            fila += f" {ms:14.0f} {iou:7.4f}"
        print(fila)
    for k in res:
        v = res[k]
        pasa = np.mean(v) >= 0.98 and min(v) >= 0.95
        print(
            f"{k[1:]}: IoU medio {np.mean(v):.4f}, mínimo {min(v):.4f}, ms medio {np.mean(tms[k]):.0f}"
            f" (original {np.mean(tms['']):.0f}) -> {'PASA' if pasa else 'NO PASA'}"
        )


if __name__ == "__main__":
    main()
