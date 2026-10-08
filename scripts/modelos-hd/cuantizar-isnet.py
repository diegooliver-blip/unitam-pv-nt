"""Cuantiza IS-Net general-use (178.6 MB) para la vía HD local.

    python -m venv <venv> && <venv>/python -m pip install onnx onnxruntime onnxconverter-common numpy pillow
    <venv>/python -I scripts/modelos-hd/cuantizar-isnet.py <dir-de-salida>

1. Descarga el original OFICIAL (release v0.0.0 de rembg) si no está en <dir>,
   y verifica su sha256 al byte; si no coincide, se detiene.
2. Poda las 11 salidas auxiliares y genera `isnet-general-use.int8.onnx`
   (INT8 sólo en pesos, por canal, con DequantizeLinear),
   `isnet-general-use.int8-dinamico.onnx` (quantize_dynamic, sólo evidencia) y
   `isnet-general-use.fp16.onnx` (pesos y activaciones en float16, entrada y
   salida siguen en float32 para no tocar `nucleo.ts`).
3. Imprime tamaño y sha256 de cada archivo (los que van a `hd-local/modelos.ts`).

Los .onnx NO van a git. La comparación de máscaras está en `comparar-isnet.py`.
"""

import copy
import hashlib
import sys
import urllib.request
from pathlib import Path

import numpy as np
import onnx
from onnx import numpy_helper
from onnxconverter_common import float16
from onnxruntime.quantization import QuantType, quantize_dynamic

URL_OFICIAL = "https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx"
SHA_OFICIAL = "60920e99c45464f2ba57bee2ad08c919a52bbf852739e96947fbb4358c0d964a"


def sha256(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def solo_pesos_int8(m: onnx.ModelProto) -> onnx.ModelProto:
    """INT8 sólo en PESOS: cada peso de Conv se guarda int8 simétrico por canal
    de salida y un `DequantizeLinear` (opset 13, axis 0) lo devuelve a float32
    antes del Conv. Las activaciones siguen en float32: la máscara casi no se
    mueve y el archivo baja ~4×. `DequantizeLinear` existe en wasm y en WebGPU,
    a diferencia de ConvInteger/DynamicQuantizeLinear."""
    m = copy.deepcopy(m)
    pesos = {n.input[1] for n in m.graph.node if n.op_type == "Conv"}
    nuevos, nodos = [], []
    for ini in list(m.graph.initializer):
        if ini.name not in pesos or ini.data_type != onnx.TensorProto.FLOAT:
            continue
        w = numpy_helper.to_array(ini)
        esc = np.abs(w.reshape(w.shape[0], -1)).max(axis=1) / 127.0
        esc[esc == 0] = 1.0
        q = np.clip(np.round(w / esc.reshape(-1, *([1] * (w.ndim - 1)))), -127, 127).astype(np.int8)
        m.graph.initializer.remove(ini)
        nuevos += [
            numpy_helper.from_array(q, ini.name + "_q"),
            numpy_helper.from_array(esc.astype(np.float32), ini.name + "_escala"),
            numpy_helper.from_array(np.zeros(w.shape[0], np.int8), ini.name + "_cero"),
        ]
        nodos.append(
            onnx.helper.make_node(
                "DequantizeLinear",
                [ini.name + "_q", ini.name + "_escala", ini.name + "_cero"],
                [ini.name],
                name=ini.name + "_dq",
                axis=0,
            )
        )
    m.graph.initializer.extend(nuevos)
    for i, n in enumerate(nodos):
        m.graph.node.insert(i, n)
    onnx.checker.check_model(m)
    return m


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit("uso: cuantizar-isnet.py <dir-de-salida>")
    d = Path(sys.argv[1])
    d.mkdir(parents=True, exist_ok=True)
    orig = d / "isnet-general-use.onnx"
    if not orig.exists():
        print(f"descargando {URL_OFICIAL}")
        urllib.request.urlretrieve(URL_OFICIAL, orig)
    s = sha256(orig)
    if s != SHA_OFICIAL:
        sys.exit(f"sha256 no coincide con la publicación oficial: {s}")
    print(f"original verificado: {orig.stat().st_size:,} B  sha256 {s}")

    # El export de DIS declara 12 salidas (las 6 laterales y 6 tensores
    # intermedios); `nucleo.ts` sólo lee la primera (`output_image`). Las demás
    # se podan: con ellas el convertidor fp16 deja Conv mixtos (float/float16)
    # y el navegador copiaría 11 tensores que nadie usa.
    m = onnx.load(str(orig))
    del m.graph.output[1:]
    for n in m.graph.node:
        n.doc_string = ""
    m = onnx.utils.Extractor(m).extract_model(["input_image"], ["output_image"])
    podado = d / "isnet-general-use.podado.onnx"
    onnx.save(m, str(podado))

    # INT8 dinámico (lo que pidió la orden): activaciones cuantizadas por tensor
    # en cada Conv. Se conserva como evidencia; en IS-Net destruye la máscara.
    dinamico = d / "isnet-general-use.int8-dinamico.onnx"
    quantize_dynamic(str(podado), str(dinamico), weight_type=QuantType.QUInt8)

    int8 = d / "isnet-general-use.int8.onnx"
    onnx.save(solo_pesos_int8(m), str(int8))

    fp16 = d / "isnet-general-use.fp16.onnx"
    onnx.save(float16.convert_float_to_float16(m, keep_io_types=True), str(fp16))
    podado.unlink()

    for p in (orig, dinamico, int8, fp16):
        print(f"{p.name:34s} {p.stat().st_size:>12,} B  {p.stat().st_size / 1e6:6.1f} MB  sha256 {sha256(p)}")


if __name__ == "__main__":
    main()
