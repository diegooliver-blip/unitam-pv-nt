# 04 · Evaluación y robustez: cómo lograr que «siempre» salga un buen resultado, y cómo medirlo

**Fecha:** 2026-10-06 · **Alcance:** sólo investigación; no toca `src/`. · **Lectura previa:**
`evals/laboratorio/{generar-banco,correr-banco,juez,metas,metricas,regresion}.ts`,
`conocimiento/logotipo/11-bitacora-del-laboratorio.md` (hasta v18), `src/lib/vector/confianza.ts`.

## 0. Tesis en tres frases

1. **«Siempre un buen resultado» no puede significar «siempre acierta»**: significa *nunca
   presentar como bueno algo malo* y, cuando la máquina no está segura, *pedir un toque barato*
   en vez de equivocarse en silencio. Eso es predicción selectiva (riesgo vs. cobertura), y hoy
   el laboratorio no lo mide contra la verdad.
2. **El banco actual mide menos de lo que parece**: 140 de 330 casos (42 %) son variantes
   de las mismas 7 fotos que se usan como validación, y esas variantes están en el split de
   calibración. La validación real es de 7 escenas; su intervalo de confianza es enorme.
3. **El mayor salto barato no está en otra regla de píxeles, sino en tres cosas**: medir la
   precisión de «listo» contra la verdad, generar 2–3 candidatos y elegir con un puntaje
   intrínseco calibrado, y usar el desacuerdo entre candidatos como disparador del toque humano.

---

## 1. Diagnóstico del laboratorio actual (lo que se leyó)

| Hecho | Dónde | Consecuencia |
|---|---|---|
| 330 casos: variante 140, sintético 75, baja-resolución 32, sin-logo 28, varios 22, tela oscura 14, a sangre 12, **original 7** | `banco.json` | El 42 % del banco son perturbaciones de 7 escenas. |
| Las variantes de las 7 fotos llevan `split: "calibracion"` | `generar-banco.ts:561` | **Fuga de validación**: se calibra sobre derivados de la validación. Una regla ajustada a `var-02-*` mejora `val-02` por construcción. Es exactamente el sobreajuste por reúso adaptativo que describen Dwork et al. (2015). |
| Validación = 7 fotos | `generar-banco.ts:547` | Con n = 7, un caso = 14.3 pp. 7/7 tiene un límite inferior de Wilson al 95 % de ≈ 65 %. No distingue un pipeline de 70 % de uno de 95 %. |
| `ofrecidoNoFiel` mide «listo» con veredicto ≠ fiel **de la propia compuerta** | `metricas.ts:121` | Es consistencia interna, no corrección. La bitácora (2026-10-04) ya probó que la compuerta, que compara contra el raster limpio, aprueba vectores que contra la verdad no son fieles. Hoy vale 107. |
| `confianza.ts` compara el vector con *el recorte que entró al compilador* | `confianza.ts:1-30` | Si el recorte ya está mal (caja equivocada, color fundido), la confianza puede ser alta. Mide la etapa de trazo, no la cadena completa. |
| Juez con tolerancia 1 pp global y 3 pp por grupo | `metas.ts` | Correcto para un pipeline determinista, pero produjo **cuatro aceptaciones «apartándose del juez»** (it4, 2b, v17, v18). Excepciones repetidas indican que la regla y la decisión real divergen; conviene formalizarlo (§2.5). |
| `META_TEXTO = null`: no hay OCR | `metas.ts` | Texto fino (el error más visible para el cliente: una letra cambiada) no se mide. |
| Metas 97/95/90/90 % | `metas.ts` | Lejanas (hoy 76/66/51/39 %). Útiles como norte, inútiles como meta de una jornada. |

**Lo que está muy bien y hay que conservar:** determinismo con sha256, compuerta de regresión de
33 evals, verdad sintética exacta, juez por familia, bitácora con hipótesis refutadas. Es un
laboratorio más disciplinado que la mayoría; los huecos son de *qué* se mide, no de *cómo*.

---

## 2. Diseño del banco

### 2.1 Cobertura de los casos reales de mostrador

Taxonomía propuesta = **soporte × degradación × contenido**. Hoy `tipo` mezcla el soporte
(papel, tarjeta, pantalla, prenda) con el contenido (varias-marcas, sin-logo). Separarlos
permite ver huecos de un vistazo:

| Eje | Valores | Estado en el banco |
|---|---|---|
| Soporte | prenda bordada, prenda estampada, tarjeta, papel, **pantalla fotografiada (moiré)**, **captura de pantalla**, **empaque brillante/curvo**, letrero, **gorra/superficie curva**, sello/vinil | captura, empaque y curvo no existen como familia (empaque sólo en val-01/02) |
| Degradación | WhatsApp (reescala a ~1600 px + JPEG ~q70–80 + submuestreo 4:2:0, a veces 2 pasadas), borrosa/movida, de noche, contraluz, reflejo, perspectiva, cortada, rotada, baja resolución | WhatsApp sólo como variante de las 7; falta la doble recompresión de «reenviado» |
| Contenido | un color, multicolor plano, degradado, **texto fino/serif**, ® y ™, emblema calado, varios logos, sin logo | un color y texto fino no son familia propia |

Regla práctica de cobertura (al estilo ImageNet-C de Hendrycks y Dietterich, 2019): **cada
degradación con 3–5 severidades y sobre todos los soportes**, no sólo sobre las 7 fotos. Así
el resultado se lee como curva de robustez («a partir de severidad 3 de borroso se cae la
caja») y no como un número suelto.

**Pesar por frecuencia real.** Un promedio plano sobre 330 casos le da a `pantalla` (118 casos,
36 %) un peso que tal vez no tiene en mostrador. Propuesta: reportar dos números, el plano y
uno **ponderado por la mezcla real de mostrador**. La mezcla real es un **hueco declarado**: hay
que pedírsela a Diego (o sacarla del registro de §5). No inventarla.

### 2.2 Taxonomía de fallas (para la bitácora y el registro)

Cada caso fallido se etiqueta con **la primera etapa que falla**, que es como ya razona la
bitácora («dónde muere cada color»):

`F1 no lo vio` · `F2 inventó (sin logo)` · `F3 caja equivocada (otro objeto)` · `F4 caja recortada
(le falta un pedazo)` · `F5 máscara con fondo` · `F6 máscara sin un trazo/letra` · `F7 hilos
fundidos` · `F8 hilo inventado (halo, sombra)` · `F9 contraforma perdida/inventada` · `F10
orilla escalonada/nodos de más` · `F11 texto alterado` · `F12 tiempo`.

Con esto el juez puede decir «v19 convierte 6 F3 en F5», que es mucho más útil que «iouCaja +1.8 pp».

### 2.3 Generación sintética realista

- **Domain randomization** (Tobin et al., 2017): en lugar de buscar fotorealismo, aleatorizar
  fondo, textura, luz, cámara y distractores con amplitud suficiente para que lo real sea
  «una variación más». Para el logotipo: logos propios (ya existe la regla de no usar marcas de
  terceros) × fondo procedural/tela/papel × homografía × iluminación × ruido de sensor ×
  cadena JPEG. Benchmarks posteriores encuentran que la *variedad* de distractores y texturas
  pesa más que el realismo de render (Alghonaim y Johns, 2020).
- **Cadena del celular en el orden físico**: escena → óptica (desenfoque, viñeteo) → ruido
  de disparo → demosaico/nitidez del ISP → JPEG de cámara → **reescala y recompresión de
  WhatsApp** → a veces captura de pantalla de la conversación (con la burbuja del chat) →
  segunda recompresión. Aplicar en otro orden produce artefactos que el pipeline nunca verá.
- **Recrear las fallas de producción como sintéticos** (§5): cuando falla una foto real, se
  reproduce su *mecanismo* con un logo propio (la bitácora ya lo hace: «sobre-empaque»,
  «islas de color»). Ese es el antídoto correcto contra el sobreajuste: se calibra sobre el
  mecanismo, no sobre la foto.

### 2.4 Evitar el sobreajuste al banco

1. **Cortar la fuga**: las variantes de las 7 pasan a `split: "validacion-derivada"` y no
   cuentan para aceptar reglas, o se reemplazan por las mismas degradaciones aplicadas a
   sintéticos. La bitácora ya detectó y rechazó una vez la calibración sobre la validación
   (iteración 0, C19); la fuga por variantes es la misma falla, indirecta.
2. **Un holdout real congelado, de verdad grande**: ≥ 60 fotos de mostrador (anonimizadas,
   fuera del repo como las 7), anotadas una vez, **consultadas sólo en un release**, nunca
   por iteración. Recht et al. (2019) muestran que un set nuevo recolectado igual cae 3–15 pp
   respecto del reusado; esperar esa caída es sano. Con n = 60 y 90 % de acierto, el IC de
   Wilson es ≈ [80 %, 95 %]: ya distingue.
3. **Presupuesto de consultas al holdout** (idea de Thresholdout, Dwork et al., 2015): cada
   consulta gasta información; el juez sólo devuelve «pasa/no pasa» del holdout, no la
   métrica caso por caso, y se cuenta cuántas veces se consultó.
4. **Rotación**: cuando el holdout se gasta (p. ej. tras 10 releases), pasa a calibración y
   se recolecta otro.

### 2.5 El juez: excepciones formalizadas

Cuatro aceptaciones contra el juez en 3 días sugieren añadir al juez (`juez.ts`) una
**lista de excepciones con evidencia** (`excepciones.json`: caso, métrica, motivo, quién la
autorizó) y un **test pareado caso a caso** (McNemar sobre aciertos/fallos del mismo caso) para
las caídas globales. Con pipeline determinista, la pregunta correcta no es «¿bajó la tasa?»
sino «¿qué casos cambiaron de lado y por qué?», y eso ya se hace a mano en cada entrada.

---

## 3. Métricas que se parecen a «útil para bordado»

Una digitalizadora juzga: ¿están todas las piezas y letras?, ¿la orilla es limpia?, ¿son los
hilos correctos, ni fundidos ni de más?, ¿el texto dice lo mismo? IoU de máscara global
premia el relleno grande y castiga poco la letra perdida.

| Métrica | Por qué | Fuente | Estado |
|---|---|---|---|
| **Boundary F-score** con tolerancia en mm a escala de bordado | Precisión/recall de la orilla con tolerancia; correlaciona mejor con el juicio humano que IoU. Convertir la tolerancia a px desde el tamaño de aro/medida (ej. 0.3 mm). | Perazzi et al., 2016 (DAVIS, «F»); MATLAB `bfscore` | Parcial: hay «orilla p95» contra la verdad (sólo un lado de la distancia). Añadir precisión y recall. |
| **Boundary IoU** | Sensible a errores de orilla en objetos grandes sin sobrecastigar los chicos. | Cheng et al., CVPR 2021 | No existe. |
| **IoU por color con emparejamiento** (húngaro sobre ΔE00) | Un hilo fundido se ve como IoU baja en *ese* color aunque la global sea alta. Ya está en `confianza.ts` contra el recorte; falta contra la verdad. | — | Parcial. |
| **ΔE00 de paleta** emparejada | Distingue «color correcto, tono un poco corrido» (ΔE00 < 3, irrelevante: luego se mapea a catálogo de hilos) de «otro color» (ΔE00 > 10). ΔE00 ≈ 1 es la diferencia apenas notable; no es fiable por encima de ~7, así que para el umbral de «mismo hilo» usar el catálogo de hilos, no un ΔE fijo. | CIE 2000; Sharma | No existe. |
| **nColores**: exacto, ±1, y el signo | «Faltó un hilo» (F7) y «sobró uno» (F8) son fallas distintas con costos distintos. Exacto con 39 % esconde cuántos están a uno. | — | Sólo exacto. |
| **Piezas y contraformas** (componentes conexos por color) | Letra perdida = falla dura. | Ya existe (huecos) | Bien. |
| **CER de OCR** sobre el texto del logo | Una letra cambiada es el error más caro ante el cliente. CER = (S+I+D)/N. Con un OCR local (Tesseract vía `tesseract.js`, sin API de pago) leer verdad y vector rasterizado y comparar *el texto leído en ambos*, no contra el OCR ideal. | Definición estándar de CER | Hueco declarado (`META_TEXTO`). |
| **Precisión de «listo» contra la verdad** y **cobertura** | La métrica rectora de «siempre bien»; ver §4.1. | Geifman y El-Yaniv, 2017 | **No existe**. |

Advertencia de la literatura de vectorización: MSE/SSIM premian vectores enormes (LIVE gana
en MSE con SVG de ~18k tokens, mientras humanos prefieren salidas compactas; StarVector,
Rodríguez et al., CVPR 2025). Para bordado esto confirma mantener **nodos** como métrica de
primera clase y no optimizar sólo píxeles.

**Métrica compuesta «útil para bordado» (propuesta).** Un caso *pasa* sólo si pasan todas:
caja IoU ≥ 0.85 **y** ninguna pieza perdida **y** hilos = verdad (±0 para listo) **y**
Boundary-F ≥ 0.9 a 0.3 mm **y** CER = 0 si hay texto. Reportar la tasa de esa conjunción;
las métricas sueltas quedan como diagnóstico. Es más honesta que cinco tasas que mejoran por
separado sin que el caso completo mejore.

---

## 4. Confianza y selección sin verdad conocida

### 4.1 El marco: riesgo vs. cobertura

Predicción selectiva (Geifman y El-Yaniv, 2017; SelectiveNet, 2019): el sistema puede
abstenerse; se mide **riesgo** (fracción de errores entre lo que ofrece) contra **cobertura**
(fracción que ofrece). La curva riesgo-cobertura y su área (AURC) dicen si la confianza ordena
bien los casos. Para el laboratorio:

- `precisionListo` = casos con `listo` que pasan la métrica compuesta de §3 / casos con `listo`.
- `cobertura` = casos con `listo` / casos con logo.
- Meta de producto: **precisión ≥ 95 % a la cobertura que dé**, y subir la cobertura sin bajar
  la precisión. El resto no es «fracaso»: va al toque de §4.4.

Esto reformula el objetivo de «siempre buen resultado» en algo medible y alcanzable.

### 4.2 Señales intrínsecas (sin verdad) que predicen calidad

| Señal | Qué mide | Antecedente |
|---|---|---|
| **Consistencia ante perturbación (TTA)**: correr el pipeline sobre la foto y sobre 2 perturbaciones baratas (re-JPEG q70; escala 0.8) y medir IoU de máscara y acuerdo de hilos entre corridas | Inestabilidad = estar en el filo de una regla. La bitácora ya vio el síntoma: «06 inestable 0/20». | Wang et al., 2019 (TTA para incertidumbre aleatoria) |
| **Acuerdo entre candidatos independientes** (red ONNX vs. localizador clásico; trazo k vs. k±1) | Si dos caminos distintos coinciden, es raro que ambos fallen igual. | Ensembles; *Reverse Classification Accuracy* (Valindria et al., 2017) |
| Nitidez de orilla (gradiente medio sobre la orilla de la máscara en la foto) | Orilla de máscara sobre una orilla real de la imagen vs. cortando por textura | Boundary-F sin verdad |
| Compacidad / número de piezas / nodos por pieza | Fondo o trama tienen muchas piezas pequeñas e irregulares | Ya usado parcialmente (`post-proceso`) |
| Cobertura de color (mancha sin color en el vector) | Ya en `confianza.ts` (`MANCHA_SIN_COLOR_MAXIMA`) | — |
| Fracción de la caja tocando el borde de la foto | Logo cortado | Ya en `contraformas.ts` |

**Calibrar, no adivinar pesos.** Mask Scoring R-CNN (Huang et al., 2019) muestra que el score
de clasificación correlaciona mal con la IoU real de la máscara y que *aprender a predecir la
IoU* corrige el orden. Aquí el equivalente barato: correr el banco, guardar las señales de §4.2
por caso y la verdad, y ajustar una regresión logística pequeña (o un árbol de 2–3 niveles)
que prediga «pasa la métrica compuesta». Se ajusta en calibración sintética, se verifica en el
holdout real. Reportar diagrama de confiabilidad (confianza predicha vs. tasa real por decil).

### 4.3 Múltiples candidatos y elección

Generar 2–4 candidatos baratos y elegir con el puntaje calibrado:

- **Caja**: la de la red y la del localizador clásico (hoy *votan* dentro de
  `localizar-logotipo.ts` y el perdedor se tira; propuesta: los dos siguen hasta el final y se
  elige por puntaje de resultado, no de caja).
- **Hilos**: k elegido, k−1 y k+1 (la bitácora muestra muchas fallas a un hilo de distancia).
- **Modelo de IA** como candidato adicional, sólo si el banco demuestra que gana en alguna
  familia (respeta la decisión de la bitácora: proveedor externo detrás del adaptador).

Regla de decisión: si el mejor candidato supera el umbral **y** le gana al segundo por margen
→ `listo`. Si los dos mejores están cerca y **difieren** (IoU entre ellos < 0.8 o distinto
número de hilos) → no adivinar: mostrar ambos (§4.4). SAM (Kirillov et al., 2023) hace
exactamente esto ante ambigüedad: devuelve 3 máscaras con su IoU predicha en lugar de una.

Costo: TTA ×3 y candidatos ×2 multiplican tiempo. Con p95 actual ≈ 10 s y meta 20 s hay holgura
para ~2×, no para 6×. Correr TTA sólo cuando el primer resultado queda en la franja dudosa.

### 4.4 Fallback de UX: un toque

Evidencia de que una interacción mínima rinde mucho:

- **Un clic sobre el objeto**: SAM supera ampliamente a los métodos previos con *un solo
  punto*; la ventaja se reduce con 3–5 clics, o sea, el primer clic es el que más aporta.
  Los benchmarks de segmentación interactiva reportan rendimientos decrecientes después de
  5–7 clics.
- **Puntos extremos / caja del usuario**: DEXTR (Maninis et al., 2018) obtiene máscaras mejores
  con 4 puntos extremos que con una caja, y en menos tiempo de anotación.
- **Diseño de la falla**: la guía People + AI de Google (cap. *Errors + Graceful Failure*)
  recomienda, ante baja confianza, explicar por qué no hay resultado y ofrecer un camino
  alternativo concreto, no mostrar un número.
- **Aprender a delegar** (Mozannar y Sontag, 2020): el punto óptimo de abstención depende de
  cuánto acierta el humano; aquí el humano (colaboradora + cliente) acierta casi siempre en
  «dónde está el logo» y «cuál de estos dos se parece», y rara vez en «dibújalo».

Escalera propuesta, del toque más barato al más caro: (1) **elegir entre 2–3 candidatos**
(un toque, sólo cuando los candidatos difieren); (2) **tocar el logotipo** (un punto que
entra como semilla/prior al localizador); (3) **encuadrar** con dos dedos; (4) «vuelve a tomar
la foto» con la razón concreta (ya existe).

**Restricción del proyecto:** esto **propone, no aplica**. Por la regla «no cambiar lo
definido» y los 6 toques intocables del flujo con bordado, cualquier toque nuevo lo decide
Diego; además debe vivir *dentro* de «generar» y no fusionarse ni sustituir a ninguno de los 6.

---

## 5. Mejora continua con fallas de producción (sin datos personales)

El patrón es el *data engine* que describió Karpathy en Tesla: publicar → **minar las fallas**
→ etiquetar los casos difíciles → corregir → volver a publicar; el valor está en el bucle,
no en una regla suelta. Adaptado aquí:

1. **Registro anónimo por evento** (sin imagen, sin cliente, sin RFC, sin pedido): versión de
   lógica, `tipo` detectado, señales intrínsecas de §4.2, veredicto, candidatos y margen,
   tiempo, **y la acción humana**: aceptó / eligió el candidato 2 / tocó el logo / pidió otra
   foto / Diseño rechazó el arte después. La acción humana es la etiqueta gratis: «eligió el
   candidato 2» es un error del selector, «Diseño rechazó» es un falso `listo`.
2. **La imagen sólo con consentimiento explícito y fuera del repo** (como las 7 fotos):
   un botón «enviar este caso al laboratorio» para la colaboradora. Sin eso, el registro
   guarda sólo el hash y las señales.
3. **Triage semanal**: las fallas se clasifican con la taxonomía de §2.2; cada mecanismo nuevo
   se **recrea como sintético con logo propio** (no se calibra con la foto del cliente) y la
   foto real, si hay consentimiento, va al holdout siguiente, no a calibración.
4. **Métrica de producción**: tasa de `listo` aceptado sin tocar, tasa de toques, tasa de
   «otra foto» y tasa de rechazo de Diseño, por versión de lógica. Esa es la verdad de campo
   que el banco intenta aproximar; si divergen, el banco está mal ponderado.

Nota de infraestructura: según la memoria del proyecto, sin Supabase no hay funciones de
servidor; el registro necesita un destino (puede empezar como descarga local de un JSON del día
desde la tablet). Es un **hueco declarado**, no una decisión de este informe.

---

## 6. TOP-6 priorizado de cambios concretos

| # | Cambio | Archivos | Por qué primero | Esfuerzo |
|---|---|---|---|---|
| **1** | **Precisión de «listo» contra la verdad + cobertura + AURC**, y la métrica compuesta «útil para bordado»; el juez la acepta como `--objetivo` y no deja que la precisión baje | `metricas.ts`, `metas.ts`, `juez.ts` | Convierte «siempre bueno» en un número; hoy `ofrecidoNoFiel` mide a la compuerta contra sí misma | 1.5 h |
| **2** | **Cortar la fuga de validación**: variantes de las 7 a `split: "validacion-derivada"` (no aceptan reglas); mismas degradaciones sobre sintéticos en calibración; nuevas familias `whatsapp-reenviado`, `captura-de-pantalla`, `empaque`, `un-color`, `texto-fino`, con 3–5 severidades | `generar-banco.ts`, `comun.ts` (tipo de split y eje soporte/degradación) | Sin esto toda mejora en las 7 es sospechosa | 2.5 h |
| **3** | **Señales intrínsecas por caso + confianza calibrada**: guardar en el resultado de cada caso las señales de §4.2 (incluida TTA barata en la franja dudosa), ajustar un predictor pequeño de «pasa», reportar diagrama de confiabilidad | `correr-banco.ts`, `metricas.ts`, `src/lib/vector/confianza.ts` (sólo cuando se implemente) | Base de todo selector y de todo fallback | 2 h |
| **4** | **Dos candidatos hasta el final** (caja red vs. clásica; k vs. k±1) y elección por puntaje; si difieren y están cerca, estado «elegir» en lugar de `listo` | `src/lib/vector/pipeline-logotipo.ts`, `localizar-logotipo.ts` | Ataca F3 y F7, las fallas más frecuentes de la bitácora, sin reglas nuevas de píxel | 2 h |
| **5** | **OCR local y CER** para casos con texto (cierra `META_TEXTO`), más Boundary-F a escala de bordado | `metricas.ts`, `metas.ts`, `banco.json` (texto de referencia ya existe) | Letra alterada = el error más caro; hoy invisible | 1.5 h |
| **6** | **Propuesta a Diego** del toque de rescate (elegir candidato / tocar el logo) y del **registro anónimo de fallas** con su taxonomía; no se implementa sin su visto bueno | documento para Diego; luego `magia-logo-ui` | Cierra el bucle de producción; la decisión es de producto | 0.5 h |

Fuera del TOP pero barato: holdout real de ≥ 60 fotos (depende de que Diego las junte; es la
inversión con más retorno a mediano plazo), y `excepciones.json` + test pareado en el juez.

---

## 7. Meta numérica realista para 10 horas

Supuestos: lógica v18, banco 330, p95 ≈ 10 s, `ofrecidoNoFiel` = 107, `fielSinLogo` = 0 en v18.
Las 10 horas se reparten como el TOP-6 (≈ 10 h). **Son estimaciones razonadas, no
compromisos**: la bitácora muestra que la mitad de las hipótesis se rechazan.

| Métrica | Hoy | Meta 10 h | Razonamiento |
|---|---|---|---|
| Precisión de `listo` contra la verdad (nueva) | sin medir | **medida, y ≥ 90 %** | Se alcanza sobre todo **abstenerse mejor** (ítems 1, 3, 4), no acertando más |
| Vector ofrecido con veredicto ≠ fiel | 107 | **≤ 40** | Pasar a «elegir»/«revisar» los casos con candidatos en desacuerdo |
| Vector «fiel» sin logo / inventados en sin-logo | 0 / 3 | **0 / ≤ 1** | Señales de compacidad y TTA sobre los 3 de tela |
| ¿Hay logo? | 76.1 % | **≥ 80 %** | Candidato de la red que hoy pierde la votación |
| IoU caja ≥ 0.85 | 65.7 % | **≥ 70 %** | Ídem; el resto son mecanismos de foto que piden su propia iteración |
| Hilos exactos / a ±1 | 39.4 % / sin medir | **≥ 45 % / ≥ 75 %** | k±1 como candidato; medir ±1 muestra cuánto está «a un hilo» |
| IoU máscara ≥ 0.90 | 51.1 % | **≥ 53 %** | Sin trabajo dirigido aquí en 10 h: sólo no bajar |
| p95 | 10.0 s | **≤ 15 s** | TTA y candidatos sólo en la franja dudosa |
| Determinismo, compuerta 33 evals, 7 fotos | 100 % / sin regresión | **igual** | Innegociable |
| Holdout real | 7 fotos | **plan + ≥ 30 fotos anotadas** si Diego las provee | Sin él ninguna cifra de arriba vale para producción |

La meta que importa para «siempre un buen resultado» es la primera fila: **que lo que se ofrece
como listo esté bien ≥ 90 % de las veces, medido contra la verdad**, y que lo demás termine en
un toque de la colaboradora en vez de un arte malo en el NT. Las metas de `metas.ts`
(97/95/90 %) siguen como norte de varias semanas, no de 10 horas.

---

## Fuentes

- Perazzi et al., *A Benchmark Dataset and Evaluation Methodology for Video Object Segmentation* (CVPR 2016): [PDF](https://www.cv-foundation.org/openaccess/content_cvpr_2016/papers/Perazzi_A_Benchmark_Dataset_CVPR_2016_paper.pdf)
- Cheng, Girshick, Dollár, Berg, Kirillov, *Boundary IoU* (CVPR 2021): [arXiv 2103.16562](https://arxiv.org/pdf/2103.16562)
- MathWorks, `evaluateSemanticSegmentation` (BF score y correlación con juicio humano): [docs](https://www.mathworks.com/help/vision/ref/evaluatesemanticsegmentation.html)
- Hendrycks y Dietterich, *Benchmarking Neural Network Robustness to Common Corruptions and Perturbations* (ICLR 2019): [arXiv 1903.12261](https://arxiv.org/pdf/1903.12261)
- Tobin et al., *Domain Randomization for Transferring Deep Neural Networks from Simulation to the Real World* (IROS 2017): [Semantic Scholar](https://www.semanticscholar.org/paper/Domain-randomization-for-transferring-deep-neural-Tobin-Fong/32ceb28e45a445df4d89df281bb0e3ab5aab1a2a); revisión: [Lilian Weng](https://lilianweng.github.io/posts/2019-05-05-domain-randomization/); Alghonaim y Johns, *Benchmarking Domain Randomisation for Visual Sim-to-Real Transfer*: [arXiv 2011.07112](https://arxiv.org/pdf/2011.07112)
- Recht et al., *Do ImageNet Classifiers Generalize to ImageNet?* (ICML 2019): [arXiv 1902.10811](https://arxiv.org/pdf/1902.10811)
- Dwork et al., *The reusable holdout* (Science 2015): [Science](https://www.science.org/doi/10.1126/science.aaa9375); *Generalization in Adaptive Data Analysis and Holdout Reuse*: [arXiv 1506.02629](https://arxiv.org/pdf/1506.02629)
- Geifman y El-Yaniv, *Selective Classification for Deep Neural Networks* (NeurIPS 2017): [arXiv 1705.08500](https://arxiv.org/pdf/1705.08500); *SelectiveNet* (ICML 2019): [PMLR](http://proceedings.mlr.press/v97/geifman19a/geifman19a.pdf)
- Huang et al., *Mask Scoring R-CNN* (CVPR 2019): [arXiv 1903.00241](https://arxiv.org/abs/1903.00241)
- Wang et al., *Aleatoric uncertainty estimation with test-time augmentation for medical image segmentation* (Neurocomputing 2019): [Semantic Scholar](https://www.semanticscholar.org/paper/Aleatoric-uncertainty-estimation-with-test-time-for-Wang-Li/41c9bfb05a7c3eeafe3f749eae1acf6afd873194)
- Valindria et al., *Reverse Classification Accuracy: Predicting Segmentation Performance in the Absence of Ground Truth*: [arXiv 1702.03407](https://arxiv.org/pdf/1702.03407)
- Kirillov et al., *Segment Anything* (2023), comparación de 1 clic vs. varios, citada en: [SEEM, arXiv 2304.06718](https://arxiv.org/html/2304.06718); *Order-Aware Interactive Segmentation*: [arXiv 2410.12214](https://arxiv.org/html/2410.12214v2)
- Maninis et al., *Deep Extreme Cut* (CVPR 2018): [arXiv 1711.09081](https://arxiv.org/pdf/1711.09081)
- Mozannar y Sontag, aprender a delegar: [Who Should Predict? (PMLR 2023)](https://proceedings.mlr.press/v206/mozannar23a/mozannar23a.pdf)
- Google PAIR, *People + AI Guidebook — Errors + Graceful Failure*: [pair.withgoogle.com](https://pair.withgoogle.com/chapter/errors-failing/)
- Karpathy / Tesla, *data engine*: [resumen CVPR 2021](https://pharath.github.io/self%20driving/Karpathy-CVPR-2021/); [Scale AI](https://scale.com/blog/no-sleep-edge-cases)
- Rodríguez et al., *StarVector* (CVPR 2025), límites de MSE/SSIM en vectorización: [arXiv 2312.11556](https://arxiv.org/pdf/2312.11556)
- CIEDE2000 y diferencia apenas notable: [Wikipedia, Color difference](https://en.wikipedia.org/wiki/Color_difference); [Datacolor, CIE ΔE 2000](https://techkon.datacolor.com/demystifying-the-cie-delta-e-2000-formula/)
- CER de OCR: [LlamaIndex, Character Error Rate](https://www.llamaindex.ai/glossary/what-is-character-error-rate)
