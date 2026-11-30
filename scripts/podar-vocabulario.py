"""Poda del vocabulario de un modelo XLM-R/E5 en ONNX (v45, búsqueda semántica).

Uso: python -I scripts/podar-vocabulario.py <dir_original> <tokens.json> <dir_destino>

Deja sólo las filas de `embeddings.word_embeddings.weight_quantized` cuyos ids
vienen en tokens.json (ordenados), y reescribe tokenizer.json y config.json con
los ids nuevos. Las demás capas del modelo no se tocan. Lo llama
`scripts/modelo-embeddings.ts`; no se corre a mano.
"""

import json
import os
import sys

import numpy as np
import onnx
from onnx import numpy_helper

origen, ruta_tokens, destino = sys.argv[1:4]
quedan = json.load(open(ruta_tokens, encoding="utf8"))
nuevo = {viejo: i for i, viejo in enumerate(quedan)}

modelo = onnx.load(os.path.join(origen, "onnx", "model_quantized.onnx"))
NOMBRE = "embeddings.word_embeddings.weight_quantized"
for k, ini in enumerate(modelo.graph.initializer):
    if ini.name == NOMBRE:
        tabla = numpy_helper.to_array(ini)
        recortada = np.ascontiguousarray(tabla[np.array(quedan, dtype=np.int64)])
        modelo.graph.initializer[k].CopyFrom(numpy_helper.from_array(recortada, NOMBRE))
        print(f"  {NOMBRE}: {tabla.shape} -> {recortada.shape}")
        break
else:
    raise SystemExit(f"no encontré {NOMBRE}")

os.makedirs(os.path.join(destino, "onnx"), exist_ok=True)
onnx.save(modelo, os.path.join(destino, "onnx", "model_quantized.onnx"))

tk = json.load(open(os.path.join(origen, "tokenizer.json"), encoding="utf8"))
vocab = tk["model"]["vocab"]
tk["model"]["vocab"] = [vocab[i] for i in quedan]
tk["model"]["unk_id"] = nuevo[tk["model"]["unk_id"]]
for a in tk["added_tokens"]:
    a["id"] = nuevo[a["id"]]
for esp in tk["post_processor"]["special_tokens"].values():
    esp["ids"] = [nuevo[i] for i in esp["ids"]]
json.dump(tk, open(os.path.join(destino, "tokenizer.json"), "w", encoding="utf8"), ensure_ascii=False)

cfg = json.load(open(os.path.join(origen, "config.json"), encoding="utf8"))
cfg["vocab_size"] = len(quedan)
json.dump(cfg, open(os.path.join(destino, "config.json"), "w", encoding="utf8"), indent=2)
print(f"  vocabulario: {len(vocab)} -> {len(quedan)}")
