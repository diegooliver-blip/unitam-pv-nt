# 01 · Modelos de IA para detectar y segmentar logotipos

> Investigación del 2026-10-06. Sólo informe: no se tocó `src/`. Cada cifra trae su fuente; lo
> que no se pudo verificar dice **«no verificado»**. Las latencias publicadas son de GPU de
> escritorio o de hardware no declarado: **ninguna está medida en la tablet**. Esa medición es
> la fase 0 del plan (§7).

## 0. El problema y la vara

Entrada: cualquier imagen (playera bordada, tarjeta, captura de WhatsApp, PNG, empaque).
Salida: PNG limpio del logotipo, recortado y enderezado, que Diseño digitaliza en Wilcom
(memoria «el vector no es el producto»: lo que se entrega es un **recorte limpio**).

Lo que ya existe y no se reemplaza a ciegas:

| Etapa (`IdEtapa`, `pipeline-logotipo.ts`) | Hoy                                                                                                                                       |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `pre-analisis` / `identificar`            | `localizar-logotipo.ts`: localizador clásico + red SSDLite-MobileNetV3 propia (8.9 MB, 2 clases; AP 0.570 en FlickrLogos-27; ver `conocimiento/logotipo/09-detector-de-logotipos.md`). La red sólo confirma o rescata. |
| `recortar` / `quitar-fondo`               | `separarDelFondoRobusto` (`contraformas.ts:510`), `sinEmpaqueEnElMarco`, `sinReflejo`, `normalizarLuz`.                                     |
| `centrar` / `vectorizar`                  | `ajuste-al-contorno.ts`, `compilar.ts`.                                                                                                   |

Vara de medición: el banco `evals/laboratorio/` (≈168 casos con `.mask.png` / `.verdad.png`,
categorías `original`, `variante`, `sintetico`, `sin-logo`, `varios`, `digital-a-sangre`,
`baja-resolucion`, `bordado-tela-oscura`) y su juez (`juez.ts`), con métricas globales
`hayLogo`, `iouCaja`, `recallLogos`, `nLogos`, `iouMascara`, `nColores`, `determinismo`,
`vectorSilueta`, `vectorOrilla`, `vectorHuecos`, `vectorNodos`, más `inventados` y `p95`.

## 1. Método

- **Fuentes:** fichas de Hugging Face (archivos ONNX y tamaños), repos oficiales (licencia,
  métricas), búsqueda web para licencias y ports a navegador.
- **Criterios de inclusión** (los cinco son eliminatorios salvo el 4, que es de preferencia):
  1. Licencia de **pesos y código** que permita uso comercial cerrado (MIT, Apache-2.0, BSD).
     GPL/AGPL y CC-BY-NC quedan fuera del camino obligatorio.
  2. Exportable a ONNX y ejecutable en onnxruntime-web (WASM o WebGPU) **y** onnxruntime-node
     (mismo `.onnx` en tablet y en banco: determinismo comparable).
  3. Sin envío de la imagen del cliente a terceros.
  4. Tamaño ≲ 50 MB descargado y latencia ≲ 10 s en tablet.
  5. Aporta algo que el pipeline clásico no tiene (semántica: «esto es el logotipo»).
- **Comparación cuantitativa:** tamaño de archivo publicado, parámetros, métrica oficial del
  autor; la comparación **en nuestro dominio** sólo la puede dar el banco (§7).

## 2. Quitar fondo / segmentación de primer plano

Advertencia de dominio, la más importante del informe: estos modelos segmentan **el objeto
saliente**. En la foto de una playera el objeto saliente es la playera (o la persona), no el
logotipo. Sólo sirven **dentro de la caja** que ya da el localizador. Y aun dentro de la caja
tienden a **rellenar las contraformas** (interior de «O», «A», «B») y a tratar la tela bordada
como textura del primer plano; por eso su máscara entra como **prior**, no como verdad.

| Modelo | Licencia | Tamaño ONNX | Métrica / velocidad publicada | Veredicto |
| --- | --- | --- | --- | --- |
| **BiRefNet** (general, Swin-L) | MIT ([repo](https://github.com/ZhengPeng7/BiRefNet)) | ~900 MB fp32 (no verificado) | DIS-VD S 0.927 / wF 0.894; 1024² en RTX 4090 95.8 ms fp32 | Mejor calidad de orilla del grupo; imposible en tablet. Sólo banco/Node o estación de Diseño. |
| **BiRefNet_lite** (Swin-T, 44.4 M params) | MIT ([HF](https://huggingface.co/ZhengPeng7/BiRefNet_lite)) | 224 MB fp32 / 115 MB fp16 ([onnx-community](https://huggingface.co/onnx-community/BiRefNet_lite-ONNX/tree/main/onnx)); export 512² 183 MB ([camclo](https://huggingface.co/camclo/birefnet-lite-512)) | 512²: 0.6 s, 1.3 GB pico; 1024²: 2.4 s ([senty-au](https://huggingface.co/senty-au/BiRefNet_lite-ONNX-dynamic), hardware no declarado). El 1024² da OOM en onnxruntime-web; INT8 dinámico «no vale la pena». | Fuera del presupuesto de tablet (×2–4 en tamaño, 1.3 GB RAM). Candidato fuerte para **juez/maestro offline** y para Node. |
| **RMBG-1.4** (44.1 M) / **RMBG-2.0** (BiRefNet re-entrenado) | **CC BY-NC 4.0**; comercial requiere contrato con BRIA ([1.4](https://huggingface.co/briaai/RMBG-1.4), [2.0](https://huggingface.co/briaai/RMBG-2.0)) | ~176 MB fp32 (1.4) | Calidad alta | **Excluido** (criterio 1). Sólo con contrato de pago. |
| **IS-Net / DIS** (`isnet-general-use`) | Apache-2.0 (Xuebin Qin) | 170 MB fp32 ([HF](https://huggingface.co/chillenow/isnet-general-use-onnx)); fp16 ~44 MB, quint8 ~22 MB (cifras de imgly) | Diseñado para estructuras finas (DIS5K) | **Sirve**: el quint8 cabe. Ojo: el paquete `@imgly/background-removal` es **AGPL** ([licencia](https://github.com/imgly/background-removal-js/blob/main/LICENSE.md)); se usa el `.onnx` de Apache cuantizado por nosotros, **no** el paquete. |
| **U²-Net / U²-Netp** | Apache-2.0 ([repo](https://github.com/xuebinqin/U-2-Net)) | 176.3 MB / **4.7 MB** | 30 / 40 FPS en GTX 1080Ti (paper) | U²-Netp es el más barato posible (4.7 MB). Calidad de orilla baja, pero como **prior grueso** dentro de la caja puede bastar. |
| **InSPyReNet** | MIT ([LICENSE](https://github.com/plemeri/InSPyReNet/blob/main/LICENSE)) | Swin-B: >300 MB (no verificado) | Muy buena en alta resolución (pirámide) | Demasiado grande para tablet; alternativa a BiRefNet como maestro offline. |
| **MODNet** | Apache-2.0 ([repo](https://github.com/ZHKKKe/MODNet)) | ~25 MB (no verificado) | Matting de **retrato** en tiempo real | **No sirve**: entrenado para personas; un logo no es un retrato. |

## 3. Segmentación promptable (caja o punto → máscara)

Encaja exactamente con lo que ya tenemos: el detector da una **caja**; un SAM con prompt de
caja devuelve 3 máscaras candidatas con su score. A diferencia de §2, no busca «lo saliente»
sino «lo que está en la caja», y respeta mejor huecos y piezas separadas si se le dan
puntos negativos. Limitación conocida: la máscara sale a 256² y se reescala, así que la orilla
es gruesa (lo corrige HQ-SAM, o nuestra propia orilla por color).

| Modelo | Licencia | Tamaño ONNX | Velocidad publicada | Veredicto |
| --- | --- | --- | --- | --- |
| SAM (ViT-H/L/B) | Apache-2.0 | 375 MB (B) a 2.5 GB | lento | Fuera. |
| **SAM 2 / 2.1 tiny** | Apache-2.0 | 148 MB; fp16 ~95 MB ([referencias](https://huggingface.co/vietanhdev/segment-anything-2-onnx-models)) | Necesita WebGPU (Chrome/Edge recientes) | Mejor calidad de la familia ligera, pero ×2 el presupuesto y depende de WebGPU. Opción B. |
| **MobileSAM** (TinyViT 5 M + decoder SAM) | Apache-2.0 ([repo](https://github.com/ChaoningZhang/MobileSAM)) | encoder ~28 MB + decoder ~16 MB (no verificado al byte) | 12 ms/img en GPU (8 + 4) | **Sirve.** Cabe, port ONNX completo existe ([MobileSamONNX](https://github.com/awarebayes/MobileSamONNX)). |
| **SlimSAM-77** | Apache-2.0 | encoder 8.9 MB + decoder 4.9 MB **cuantizados** (13.8 MB total) ([Xenova](https://huggingface.co/Xenova/slimsam-77-uniform/tree/main/onnx)) | — | **El más barato con soporte directo en transformers.js.** Calidad menor que MobileSAM. |
| **EfficientSAM-Ti** | Apache-2.0 ([repo](https://github.com/yformer/EfficientSAM)) | encoder 24.8 MB + decoder 16.5 MB | — | **Sirve.** Mejor mIoU que MobileSAM según su paper; ONNX oficial. |
| **EdgeSAM** | Licencia **S-Lab** del repo oficial (no MIT; un mirror de HF dice MIT): **verificar antes de usar** | ~40 MB (no verificado) | 81 + 11 ms fp16 en NPU móvil ([onnxsim #1876](https://github.com/onnxsim/onnxsim/pull/1876)) | El más rápido en móvil, pero licencia dudosa → no entra hasta aclararla. |
| **SAM-HQ** (Light, TinyViT) | Apache-2.0 ([repo](https://github.com/SysCV/sam-hq)) | 42.5 MB `.pth` | «tiempo real» | **Sirve y es el que mejor orilla da** en la familia ligera (token HQ). Export ONNX hay que hacerlo nosotros. |

## 4. Detección open-vocabulary («logo»)

Todos son demasiado grandes para la tablet. Su valor está en **otro lugar**: como maestros
offline que etiquetan fotos para re-entrenar nuestro detector de 8.9 MB (destilación), sin
anotar a mano y sin usar datasets con licencia dudosa.

| Modelo | Licencia | Tamaño ONNX | Veredicto |
| --- | --- | --- | --- |
| OWL-ViT / **OWLv2** base-16 | Apache-2.0 | 614 MB fp32 … 128 MB q4f16 ([Xenova](https://huggingface.co/Xenova/owlv2-base-patch16/tree/main/onnx)) | Buen detector de «logo» zero-shot y de **imagen-consulta** (one-shot: «busca algo como este logo»). Maestro offline. |
| **Grounding DINO tiny** | Apache-2.0 | 719 MB fp32 … 151 MB q4f16 ([onnx-community](https://huggingface.co/onnx-community/grounding-dino-tiny-ONNX)) | Maestro offline; con SAM forma el clásico «Grounded-SAM» para etiquetar máscaras. |
| **YOLO-World** | **GPL-3.0** ([repo](https://github.com/AILab-CVC/YOLO-World)) | ~50–100 MB | **Excluido** (copyleft; además el ecosistema Ultralytics es AGPL, ya descartado en `09-detector`). |
| **Florence-2** base | MIT | encoder visual 94 MB int8 + decoder + embeddings ≈ 250 MB+ ([onnx-community](https://huggingface.co/onnx-community/Florence-2-base-ft/tree/main/onnx)) | Hace detección, OCR y «región→texto». Útil offline para **OCR del texto del logo** (verificar letras); en tablet no. |

## 5. Detectores entrenados y datasets de logos

| Dataset | Tamaño | Licencia | ¿Usable? |
| --- | --- | --- | --- |
| **LogoDet-3K** | 158 652 imágenes, 3 000 clases, ~194 k cajas ([arXiv](https://arxiv.org/pdf/2008.05359)) | Mirrors dicen CC BY 4.0 ([Dataset Ninja](https://datasetninja.com/logodet-3k)); las imágenes son de la web con marcas de terceros. **No verificado en la fuente original.** | El mejor para un detector agnóstico «logotipo sí/no»; uso sólo tras revisar licencia (hueco legal, igual que FlickrLogos hoy). |
| **QMUL-OpenLogo** | 27 083 imágenes, 352 clases | **Sólo investigación académica** ([sitio](https://hangsu0730.github.io/qmul-openlogo/)) | **Excluido.** |
| **FlickrLogos-27/32** | 32 marcas, 8 240 imgs (32) | Términos de Flickr ([Augsburg](https://www.uni-augsburg.de/en/fakultaet/fai/informatik/prof/mmc/research/datensatze/flickrlogos/)) | Ya en uso (27); hueco legal declarado en `09-detector`. |

Lo que cambia el juego no es otro dataset público: es **nuestro propio dominio**. Ninguno de
estos datasets tiene bordado sobre tela, capturas de WhatsApp ni tarjetas fotografiadas de
ladito; `09-detector` ya documenta que la red falla con score alto justo en «pantalla» y
«tarjeta de ladito». La fuente legal y más pertinente son los 210 artes reales de producción
(`logotipo/07-formato-del-arte.md`) compuestos sintéticamente sobre tela/papel/pantalla con
`evals/laboratorio/generar-banco.ts`, más fotos propias etiquetadas por un maestro de §4.

## 6. Correr en navegador y en Node

- **onnxruntime-web** (MIT, ya en `package.json` ^1.30): WASM (un hilo hoy; multihilo exige
  COOP/COEP → `SharedArrayBuffer`) o **WebGPU** (Chrome/Edge ≥ 113; en Android depende del
  GPU; Safari iPad recién lo trae). Siempre con **respaldo WASM**. Para SAM: el encoder pesa
  y corre una vez; el decoder es barato y se puede re-correr con más puntos.
- **transformers.js** (`@huggingface/transformers`, Apache-2.0): pipelines listos para
  `background-removal`/`image-segmentation` (BiRefNet, IS-Net), `mask-generation` (SlimSAM,
  SAM) y `zero-shot-object-detection` (OWLv2, Grounding DINO). Útil para **prototipar**; en
  producción conviene llamar al `.onnx` directo con el `onnxruntime-web` que ya usa
  `detector-logotipo-worker.ts`, para no meter dos runtimes ni descargar desde el CDN de HF
  (la CSP y la privacidad lo prefieren: el modelo se sirve desde `public/modelos/`).
- **onnxruntime-node** (ya en devDeps): mismo `.onnx` en el banco. Para comparar tablet vs
  banco, el banco debe correr el **mismo archivo y la misma precisión** (fp32 vs int8 cambian
  máscaras y rompen `determinismo` entre plataformas).
- **Caché:** los modelos > 10 MB deben guardarse en Cache Storage / IndexedDB tras la primera
  descarga y precargarse en el worker (como hace `precargarDetector()`), no al tocar «generar».
- **API externa (opcional, nunca obligatoria):** BRIA RMBG-2.0 vía API, remove.bg, Photoroom
  cobran por imagen (centavos de dólar a ~$0.20 por imagen según plan, no verificado) y **la
  foto del cliente sale de UNITAM**. Sólo como botón explícito de Diseño, con aviso, y con
  un contrato de tratamiento de datos.

## 7. TOP-5 recomendado

| # | Modelo | Rol en la cadena | Por qué | Riesgo principal |
| --- | --- | --- | --- | --- |
| 1 | **EfficientSAM-Ti** (o **MobileSAM**; ~41–44 MB, Apache) | caja del detector → máscara del logo dentro de la caja | Aporta lo que falta: «qué píxeles son el logo» sin depender del contraste. Prompt de caja = lo que ya producimos. 3 candidatas se pueden rankear con nuestras métricas. | Orilla gruesa (256²) y relleno de contraformas → usar como prior, no como máscara final. |
| 2 | **IS-Net general-use int8** (~22 MB, Apache) | prior de primer plano dentro de la caja, alternativa sin prompt | Hecho para estructuras finas (texto delgado). Una sola pasada, sin decoder. | Salience: en recortes con mucha tela segmenta la tela. Cuantizar nosotros sin pasar por el paquete AGPL. |
| 3 | **SAM-HQ Light** (~42 MB, Apache) | igual que #1 cuando la orilla importa (bordado fino, letras) | Mejor orilla de la familia ligera. | Export ONNX propio (no hay oficial para web); validar ops en onnxruntime-web. |
| 4 | **OWLv2 / Grounding DINO** (Apache) — **offline**, no en tablet | maestro que etiqueta fotos propias para re-entrenar el SSDLite de 8.9 MB | Ataca la debilidad medida del detector (pantallas, tarjetas de lado) sin pagar ni subir fotos, y sin licencias académicas. | Etiquetas del maestro con error → revisar una muestra a mano; no deja de ser un detector «corto». |
| 5 | **BiRefNet (general / lite)** (MIT) — **Node/banco/estación de Diseño** | juez de referencia y generador de pseudo-verdad para casos del banco sin `.mask.png` | Mejor calidad abierta y comercial; sirve para medir el techo y para destilar. | 115–900 MB y GB de RAM: jamás en la tablet; si se le ofrece a Diseño, en su máquina, no en la nube. |

Descartes firmes: RMBG-1.4/2.0 (CC BY-NC), YOLO-World (GPL-3), `@imgly/background-removal`
(AGPL), QMUL-OpenLogo (académico), MODNet (retratos), EdgeSAM hasta aclarar licencia S-Lab.

## 8. Plan de integración por fases

Regla de oro (memoria «no cambiar lo definido»): **ningún modelo reemplaza una etapa**. Cada
uno entra detrás de una bandera, como prior o desempate, y sólo se activa si el juez aprueba.

**Fase 0 — arnés y banco (sin tocar la tablet).**
- Nuevo módulo puro `src/lib/vector/segmentador-ia.ts` con un contrato tipo
  `CONTRATO_DEL_DETECTOR`: `segmentar(img: ImagenRgba, caja: Caja, prompt?) → { mascara: Float32Array; score; ms; modelo }`,
  y dos ejecutores como hoy (`-navegador`/`-worker` para web; Node para el banco).
- `evals/laboratorio/correr-banco.ts --segmentador <id>` para correr el banco con y sin IA.
- Ampliar el banco con la categoría que `09-detector` dice que falta: **logotipos sin soporte
  que los rodee** y fotos reales de playeras bordadas / tarjetas / capturas (con permiso, fuera
  del repo si son de clientes). Sin esto no se puede ver la ganancia.
- Medir en la **tablet real**: ms de carga, ms por foto, RAM pico, WASM vs WebGPU.

**Fase 1 — prior de máscara dentro de la caja (#1 o #2).**
- Dónde: `pipeline-logotipo.ts`, etapa `quitar-fondo`, justo después de
  `separarDelFondoRobusto(recorteOriginal)`. La máscara IA **dilatada** recorta la máscara
  clásica (mata tela, sombras, reflejos fuera del logo); la orilla fina y las contraformas
  siguen saliendo de `contraformas.ts` (`abrirContraformas`, `sinIslasDeFondo`).
- No se aplica a `digital-a-sangre` ni a imágenes con alfa (`traeAlfa`): ahí el clásico ya es
  exacto y la IA sólo puede empeorar.
- Desempate: si IA y clásico discrepan mucho (IoU < umbral con nombre en el módulo), el aviso
  se declara en `AvisoDelPipeline`, no se elige en silencio.
- Juez: `npx tsx evals/laboratorio/juez.ts --base base-main --candidato ia-prior --objetivo iouMascara`;
  además vigilar `vectorHuecos` (contraformas), `vectorOrilla`, `inventados` (sin-logo) y
  `p95` (la latencia sube).

**Fase 2 — caja más justa y rescate (#1/#3 en `localizar-logotipo.ts`).**
- Caja de la red (o del clásico) → SAM → caja ajustada a la máscara. Útil en
  `rescateDeLaFotoLlena` y `porContraste` cuando no hay contraste suficiente (bordado tono
  sobre tono).
- Juez con `--objetivo iouCaja` y luego `recallLogos` / `nLogos` (categoría `varios`).
- Si se quiere «toca el logo» en pantalla, se **propone** a Diego; no se agrega UI sin pedido.

**Fase 3 — re-entrenar el detector con maestro offline (#4).**
- OWLv2 / Grounding DINO (en Python o Node, fuera del repo) etiquetan composiciones sintéticas
  de los 210 artes reales + fotos propias; revisión manual de una muestra; re-entrenar el mismo
  SSDLite (misma arquitectura, mismo contrato, mismo tamaño ~9 MB).
- Sustituir `public/modelos/detector-logotipo.onnx` sólo si
  `npm run datos:probar:detector` y el juez (`--objetivo hayLogo` / `iouCaja`) aprueban;
  actualizar `09-detector-de-logotipos.md` con la nueva procedencia (y quitar el hueco de
  FlickrLogos si ya no se usa).

**Fase 4 — techo de calidad (#5), opcional.**
- BiRefNet en Node para generar pseudo-verdad de los casos sin `.mask.png` y para medir cuánto
  le falta a la tablet. Si Diseño lo quiere como «limpieza de alta calidad», corre en su
  estación, nunca en un servicio externo sin aviso.

## 9. Riesgos transversales

- **Licencias de pesos ≠ licencia del código**: revisar ambas en la ficha de cada `.onnx`
  descargado (un mirror de HF puede re-etiquetar mal, como EdgeSAM).
- **Determinismo**: WebGPU no garantiza resultados bit a bit iguales entre GPUs; la métrica
  `determinismo` del juez puede caer. Fijar WASM para el banco y medir la deriva WebGPU aparte.
- **Peso de la página**: 40 MB extra en la primera carga sobre la red de sucursal; precargar en
  segundo plano y cachear.
- **Fidelidad**: una máscara IA puede comerse un trazo fino o inventar uno. El
  `revisor-fidelidad` y `reconstruccion-fidelidad.ts` siguen siendo la última palabra; el IA
  nunca firma solo.
- **Placeholder honesto**: si el resultado usa IA, el `paso`/aviso lo dice («máscara
  sugerida por modelo»); no se presenta como medido.
