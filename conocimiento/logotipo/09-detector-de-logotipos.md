# El detector de logotipos — de dónde sale y qué se puede decir de él

> No es una regla del ERP: el ERP no ubica logotipos en fotos, Diseño lo hace a mano. Es la
> procedencia de la red que propone la caja del logotipo antes del pre-análisis
> (`src/lib/vector/detector-logotipo.ts`), para que nadie tenga que volver a averiguarla.
> Pruebas: `evals/datos/reglas-detector-logotipo.ts` (`npm run datos:probar:detector`).

## 1. Qué es

- **Arquitectura:** torchvision `ssdlite320_mobilenet_v3_large`, pesos iniciales COCO, ajustada
  a 2 clases (fondo, **logotipo**). Agnóstica de marca: no reconoce _qué_ logotipo es, sólo
  _dónde_ hay uno.
- **Archivo:** `public/modelos/detector-logotipo.onnx` (ONNX opset 17, float32, 8.9 MB).
  Contrato de entrada y salida: `CONTRATO_DEL_DETECTOR` en `detector-logotipo.ts`.
- **Corre en el dispositivo** con onnxruntime-web (wasm, un hilo, en un worker) y en los evals
  con onnxruntime-node. Costo por foto: cero dólares.
- **Sólo propone.** La caja de la red guía al pre-análisis clásico, que es el que recorta,
  endereza y decide «volver a tomar». Medido: en fotos inservibles la red da score 0.38–0.45,
  así que su score no decide nada sobre la calidad de la foto.

## 2. De dónde sale

| Pieza                                                               | Licencia / términos                                                                                                                          | Qué implica                                                                                                                                                                                                       |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **DeepLogo** (satojkovic, <https://github.com/satojkovic/DeepLogo>) | MIT, © 2016 satojkovic                                                                                                                       | Se tomó el enfoque (SSD sobre FlickrLogos-27) y la limpieza de anotaciones de `preproc_annot.py`. No se usa su código ni su modelo (TF1, 27 marcas). Si algún día se copia código suyo, se conserva su aviso MIT. |
| **torchvision** 0.29                                                | BSD-3-Clause                                                                                                                                 | Arquitectura y pesos iniciales. Se conserva el aviso.                                                                                                                                                             |
| **Pesos COCO** de torchvision                                       | BSD de torchvision; COCO: anotaciones CC BY 4.0, imágenes de Flickr con sus propias licencias                                                | Los pesos pueden heredar términos de sus datos. **No revisado por abogado: hueco declarado.**                                                                                                                     |
| **FlickrLogos-27** (Kalantidis et al.)                              | Sin licencia abierta. Sus términos: _«Use of these images must respect the corresponding terms of use»_ de Flickr, y piden citar el artículo | Las imágenes **no se redistribuyen**: no van al repo ni al bundle; el `.onnx` sólo tiene pesos. Riesgo residual de pesos derivados de imágenes de Flickr: **hueco legal declarado, decidir antes de producción.** |

Cita requerida:

> Y. Kalantidis, L. G. Pueyo, M. Trevisiol, R. van Zwol, Y. Avrithis. _Scalable
> Triangulation-based Logo Recognition._ ACM International Conference on Multimedia Retrieval
> (ICMR 2011), Trento, Italia, abril de 2011.

No se usó Ultralytics/YOLO (AGPL-3.0).

## 3. Con qué se entrenó y cuánto vale

- 1 258 cajas en 808 imágenes del `training_set` oficial de FlickrLogos-27, todas como clase
  «logotipo», tras quitar 5 cajas vacías y 3 273 duplicadas. Separación **por imagen** (semilla
  42): 646 de entrenamiento, 162 de prueba. 15 épocas en CPU: es un modelo corto.
- Prueba (162 imágenes nunca vistas, IoU 0.5): AP 0.570; precisión / recall 0.647 / 0.578 con
  el umbral de uso 0.3.
- Banco sintético de fotos malas (16 casos, 2026-09-25, fp32): la caja cruda de la red acierta
  (IoU ≥ 0.5) en 9 de 15 fotos; se equivoca con score alto (0.64–0.72) en la pantalla y en la
  tarjeta de ladito, y da 0.38–0.45 en las fotos que deben rechazarse. Por eso la red sólo
  confirma o rescata y nunca contradice al localizador clásico: red + clásico 16/16 aciertos,
  IoU medio 0.923, igual que el clásico solo (16/16, 0.923); la red confirmó en 11 de 16. En
  este banco el clásico ya acierta todo, así que la ganancia de la red no se puede ver aquí:
  hace falta un banco con logotipos sin soporte que los rodee. Inferencia ≈ 100–200 ms en
  Node, un hilo.
- Los logotipos de UNITAM no son marcas de FlickrLogos-27: lo que la red acierta es
  generalización, no memoria.

## 4. Lo que NO está en el repo

El dataset (el `.tar.gz` de FlickrLogos-27 y sus imágenes), los puntos de control `.pt` y los
scripts de entrenamiento. Nada de eso se sube.
