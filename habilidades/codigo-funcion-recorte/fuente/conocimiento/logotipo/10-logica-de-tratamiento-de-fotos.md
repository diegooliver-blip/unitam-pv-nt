# Lógica de tratamiento de fotos — de la foto al logotipo listo para bordar

**Versión:** v20 · **Fecha:** 2026-11-09

> **Qué cambió en v20** («con sombra dura no es listo», 2026-11-09): si el pre-análisis marca `sombra-dura` (`diag.sombraDura > 0.18`), `pipeline-logotipo.ts:prepararDesdeLaLocalizacion` ya no da el resultado por `listo`: sale `sin-vector` con el aviso «La foto tiene una sombra dura…» en `motivoSinVector`, y el arte (recorte, vector, medida) se CONSERVA para el camino seguro (usar la imagen del cliente / editor en vivo). Es la lección de I2: no tirar el arte, convertirlo en aviso. Laboratorio (58 casos del banco, 7 familias): precisión de «listo» 27.5 → 37.9 %, 11 «listo» malos dejan de ofrecerse (10 tela oscura + `var-05-noche-0`) y ningún bueno.

> **Qué cambió en v19** («dentro del logotipo no se recorta nada», Diego, 2026-10-26): al final de `quitar-fondo`, `interior-lleno.ts:conInteriorLleno` inunda lo transparente desde la orilla del lienzo (vecindad 4) y todo transparente que no se alcanza —contraformas, letras blancas, anillos, la mitad del dominó del color del fondo— vuelve a tinta con sus píxeles ORIGINALES (no los del repintado de reflejo). Sustituye la regla de «contraformas abiertas» (`abrirContraformas` sigue corriendo, pero lo que abre adentro se vuelve a cerrar). Lo que se conecta con el fondo de afuera (logotipo abierto) sigue siendo fondo; la orilla exterior y la caja no cambian. Si el archivo del cliente ya traía alfa, un hueco transparente del archivo se queda hueco. Palabras de Diego: «la marcación de los puntos sólo son para los bordes; dentro del logo no debe tomar en cuenta nada».
>
> **Mismo día, entrenamiento con la carpeta demo de Diego (50 logotipos, `evals/laboratorio/carpeta-demo.ts`):** (1) `sinReflejo` YA NO se llama: tomaba por reflejo todo blanco emparedado entre tinta oscura o saturada y lo borraba con el color de sus flancos (las letras de Supreme, la cara de KFC, «ELEVEN», la «S» de Starbucks); el recorte conserva los píxeles tal como llegaron. (2) PUERTAS: sobre fondo liso (`fondoEsLiso`, ruido de luz < 12), un pasillo de fondo más angosto que 2 × 1 % del lado mayor no conecta el interior con el exterior; lo que sólo cierra una puerta se llena si es un CUARTO (algún píxel a más de r de la tinta) — las X de OXXO, el oso de Bimbo, el interior del óvalo de Chili's; la rendija entre dos letras sigue siendo fondo. Sobre fondo con textura (la tela de una prenda) sólo se llena lo encerrado del todo. (3) `sinRayaDeLaOrilla` sólo quita la raya que TOCA la orilla del recorte (el arco de Disney es del logotipo). (4) Detección: la orilla dura de un blanco es tinta, no reflejo; el arte digital tras JPEG (marco liso) y el tablero de transparencia quemado se toman enteros por su borde exterior; una caja de la red ≥ 0.6 no pierde contra una clásica que no la toca; la silueta sobre fondo liso respaldada por la red completa el logotipo (Vans, 7-Eleven, Angela sin los íconos Ai/Eps). (5) Hilos: acento saturado ≥ 0.5 % es hilo; tonos saturados de matiz distinto (> 12°) no se funden; el hilo se elige con ΔE00 1.5/1/0.7 salvo neutros y blancos teñidos (estándar). Resultado: 50/50 «listo», revisados a ojo.
>
> **Qué cambió en v18** («luz pareja y limpieza sobre la caja de la tinta»): en `pipeline-logotipo.ts`, `normalizarLuz` mide la luminancia p1/p99 de lo opaco y, sólo si la foto viene subexpuesta (p99 < `ALTO_DE_UNA_FOTO_OSCURA` = 150) o lavada (p1 ≥ `BAJO_DE_UNA_FOTO_LAVADA` = 100, rango < `RANGO_DE_UNA_FOTO_LAVADA` = 120 y croma p99 < `CROMA_DE_UNA_FOTO_LAVADA` = 80), estira [p1, p99] → [0, 255] con la misma recta en los tres canales (rango < `RANGO_MINIMO_PARA_ESTIRAR` = 12 no se toca; no se toca con alfa, sin logotipo ubicado ni con un logotipo de menos de `LADO_MINIMO_DEL_LOGO_PX` = 90 px en la foto). Si la caja de la tinta con aire (`AIRE_ANTES_DE_LIMPIAR` = 0.1 del lado mayor, piso 16 px) cubre ≤ `PARTE_PARA_RECORTAR_ANTES` = 0.5 de la foto y ésta mide ≥ `AREA_MINIMA_PARA_RECORTAR_ANTES` = 3 MP, halo, raya, empaque y reflejo corren sobre esa caja. Juez: `evals/datos/reglas-vector-estres-pipeline.ts` (14 entradas sintéticas: foto oscura recupera el círculo del logo, proporción 2.77 → 2.49 contra 2.50; logo en esquina de 4000 px 44 s → 6 s; 6400 px 47 s → 23 s; ruido y un solo color siguen diciendo «volver a tomar»). Banco (330, juez vs v17): todo igual o mejor (nColores 39.4 = 39.4 %, p95 10.1 → 10.0 s); excepción declarada: ofrecidoNoFiel 106 → 107. Bitácora 2026-10-05 (v18-robustez).
>
> **Qué cambió en v17** («el empaque pegado al marco sale»): tras `sinRayaDeLaOrilla`, `contraformas.ts:sinEmpaqueEnElMarco` decide por color y forma, no por cuánto marco se toca. La tinta gruesa (apertura de radio `RADIO_DEL_BRILLO` = 4 px dentro de su propio color) se parte en regiones (ΔE76 < `DELTA_E_DE_REGION` = 18); si la mayor toca el marco (arte a sangre, logotipo cortado) no se toca nada. Si no: (2) lo fino que toca el marco y es LARGO —su caja mide ≥ `LARGO_DEL_BRILLO` = 0.08 del lado menor del recorte— es brillo; la punta de una estrella que el marco corta en su tramo fino y la pelusa de la orilla son cortas y se quedan; (3) lo grueso pegado a lo quitado y de un color dominante del fondo del marco (`DELTA_E_DEL_EMPAQUE` = 20, `PARTE_DOMINANTE_DEL_MARCO` = 0.1) es empaque encerrado; (4) lo que toca el marco sin una pieza del mismo color que no lo toque y al menos de su tamaño es etiqueta (el renglón que llega a la orilla se queda); (5) lo rodeado por lo quitado (`PARTE_RODEADA` = 0.5) y lo fino pegado a ello salen. Juez: `evals/datos/reglas-vector-sobre-empaque.ts` (8 empaques, 9 controles con estallido cortado, JPEG q50 y bordado sobre tela con pelusa; sale 1 si falla). 7 fotos: 02 (b) 6.8 → 3.7 %; 03–07 idénticas; 02 (d) pierde el hilo gris de la etiqueta «CONTIENE EDULCORANTES» (3 → 2 hilos, verdad 4). Bitácora 2026-10-05 (v17c).

> **Qué cambió en v16** («el número de hilos lo decide el logotipo, no la frontera del catálogo»): en `leer-colores.ts:leerColoresDeDatos`, tras `fundirMezclas` y `tonosQueImportan`, los tonos se agrupan en clusters perceptuales del propio logotipo (`hilos-mapa.ts:agruparEnClusters`, enlace COMPLETO a ΔE00 ≤ `DELTA_E_OTRO_HILO_DEL_LOGO` = 20) y cada cluster —con el color de su tono más poblado— toma UN hilo del catálogo. Antes cada tono tomaba el hilo más cercano sin margen y un degradado o un cambio de brillo cruzaba la frontera entre dos hilos vecinos. Calibrado en el banco (58 casos con número de colores verdadero × 6 variaciones): exacto 36 → 50/58, mismo número que la base 188 → 312/348. Validado en las 7 fotos: (d) 5/7 → 7/7. Bitácora 2026-10-05.
>
> **Qué cambió en v15** («la bahía de papel brillante sale; el blanco de diseño se queda»): en `contraformas.ts:abrirContraformas`, un claro que toca el fondo de afuera ya no se descarta siempre como halo. Si se parece al fondo local (media ≤ `TOLERANCIA_FONDO`), su radio inscrito pasa de 3 px (más grueso que el halo) y su filo contra la tinta es DURO en a lo más `FILO_DURO_MAXIMO` = 0.5 del perímetro, sale de la máscara (bahía de papel que la inundación no alcanzó por el degradado del reflejo). Filo duro = distancia RGB > `SALTO_DURO` = 200 entre el píxel 1 px dentro del claro y el 2 px dentro de la tinta. Medido: 01 (Kingston, caja brillante) 1–16 % duro en sus 4 bahías; 06 (Burger King, blanco de diseño abierto) 72 %. Prueba: variante `papel-brillante` de `evals/datos/reglas-vector-contraformas.ts`.

> **Qué cambió en v14** («el contorno al ERP no corta tinta»): `logo-trazo.ts:contornoDe` ya no manda las cuerdas de Douglas-Peucker tal cual —cortaban las puntas finas: 04 encerraba 96.7 % de la tinta y 07 97.7 %—, sino que cada cuerda se empuja sobre su normal exterior hasta dejar dentro las cuatro esquinas de cada píxel del tramo que reemplaza, más `HOLGURA_DEL_REDONDEO` = 0.5 (`cuerdasAfuera`); el vértice es el cruce de cuerdas vecinas (chaflán si el cruce se aleja más de 8× el empuje) y ningún vértice sale de la caja del borde, así que ancho y alto declarados no cambian. La tolerancia sube ×1.25 hasta `MAX_VERTICES` = 30; si la silueta no cabe (estrella de 16 puntas), se manda la envolvente cuando deja menos borde afuera. Prueba fija: `evals/datos/reglas-contorno-al-erp-puntas.ts`.
>
> **Qué cambió en v13** («poca tinta en la orilla no siembra el fondo»): `contraformas.ts:separarDelFondoRobusto` pone el marco postizo del color dominante del marco con CUALQUIER tinta en la orilla, no sólo arriba de `FRACCION_TINTA_EN_MARCO` = 0.5 %. Diagnóstico (validación, 07 SUPER COOL!): la punta de la estrella toca la orilla en 0.19 % del marco; sin marco postizo la inundación se sembraba en ese negro y se comía todo el contorno negro conectado (77 % del negro salía fondo, y `sinHalo` se llevaba después la estrella). El umbral se queda sólo para el aviso «tinta-toca-el-marco». Prueba fija: `evals/datos/reglas-vector-marco-con-poca-tinta.ts` (sin el cambio, 0 % del negro se conserva con 0.2 % de orilla).
>
> **Qué cambió en v12** (iteración D, «la orilla al medio salto»): en logotipos de menos de 90 px de lado, `localizar-logotipo.ts:alMedioSalto` recorta cada orilla de la caja hasta donde el contraste contra el fondo de alrededor llega a la mitad del contraste del logotipo (`PARTE_DEL_MEDIO_SALTO` = 0.5, `RECORTE_DEL_MEDIO_SALTO` = 0.15, `ANILLO_DEL_MEDIO_SALTO` = 3). Diagnóstico: a 48–64 px el logotipo SÍ se ubicaba, pero la caja traía 3–5 px de halo por lado (desenfoque + JPEG) y el IoU quedaba en 0.63–0.78. Nunca agranda la caja ni toca la foto; si la compuerta «¿hay logo?» rechaza la caja recortada, se queda la anterior. Medido en `baja-resolucion`: caja ≥ 0.85 a 48 px 0/6 → 4/6 y a 64 px 0/6 → 4/6; 96–160 px idénticos; 0 casos empeoran.

> **Qué cambió en v11** (iteración h3, «una mancha no es el logotipo»): si la caja del clásico es una mancha —menos de `PARTE_DE_UNA_MANCHA` = 0.05 de la caja de la red que la contiene—, `localizar-logotipo.ts:elEntero` intenta el logotipo entero con score de la red ≥ `SCORE_DE_LA_MANCHA` = 0.5 (antes exigía `SCORE_PARA_RESCATAR` = 0.6 en todos los casos). Lo demás no cambia: el entero tiene que dar IoU ≥ `IOU_DEL_ENTERO` = 0.6 con la caja de la red y pasa por la compuerta «¿hay logo?»; el veredicto («logo-muy-chico», «borrosa») se calcula sobre la caja final, no sobre la mancha. Medido: Burger King 2021 a 320 px (red 282 × 279, score 0.598; clásico 14 × 15) pasaba de «volver a tomar · muy chico · borrosa» a «apta», caja 286 × 311. Banco: `baja-resolucion` 32/32 y `--shard 1/11` 26/26 casos idénticos a la línea base.

> **También en v11** (iteración A, «sin logotipo no hay vector»): si se quitó un fondo sin alfa y la tinta llena el lienzo (≥ 98 %) —o, sin recorte, es más de 4 veces la caja—, o la caja es nula o cubre menos de la mitad del lienzo, `pipeline-logotipo.ts:sinLogotipoQueTrazar` no traza y el resultado dice «No encontramos un logotipo en la foto». `compuerta-fidelidad.ts:vectorTrivial` descarta un vector sin tinta o de un solo color liso que llena ≥ 97 % del recorte. Medido: en `baja-resolucion`, «fiel sin logotipo» 5 → 0 y vectores de ≤ 4 nodos 4 → 0; los otros 27 casos, idénticos.
>
> **Y la compuerta geométrica** (desde 260c5bd: silueta, orillas p95, huecos por color, nodos) con el filtro de grano corregido (iteración C): `sinGrano` solo reetiqueta un píxel de color que cayó en otro color; el fondo y la orilla sin juzgar (−1) ni se reemplazan ni votan. Antes borraba tiras finas reales e inventaba orillas (p95 de 24–27 px contra 3 px de tolerancia en poca-luz, reflejo y jpeg-malo) y la confianza de vectores buenos caía a 64 %.

> **Qué cambió en v10** (iteración 8): el arte digital a sangre —el formato más común del arte real (07-formato-del-arte: PNG con alfa, margen 0)— y los 12 casos `sangre-*` del banco. (1) **Compuerta con alfa** (§3.3): si la imagen trae alfa (`pre-analisis.ts:traeAlfa`, ≥ `PARTE_CON_ALFA_DEL_ARTE` = 0.02 de píxeles con alfa < 250, el mismo umbral que ya lo deja sin tocar) la prueba de «superficie lisa» no corre: lee sólo RGB, y un círculo de un color recortado medía rango 0. (2) **Lo intacto no lo reabre la red** (§3.3–3.4, `localizar-logotipo.ts:localizar`): si el pre-análisis dejó el arte sin tocar a propósito (`PreAnalisis.intacto` = `alfa` | `digital`), las cajas de la red —que caen dentro del arte a sangre: el disco de la estrella, la pastilla de la banda— ya no lo recortan, y no se refina. (3) **El arte intacto declara su caja** (`localizar-logotipo.ts:conLaCajaDelArte`): envolvente de los píxeles con alfa ≥ `ALFA_DE_LA_SILUETA` = 128, o el lienzo entero si es opaco **y dentro hay figura** (`porQueNoEsLogo` sobre el lienzo; un lienzo liso, como el PNG todo blanco de `e2e/logotipo.spec.ts`, no declara caja y sigue como en v9 hasta «no se encontró la silueta»); con alfa pasa por la compuerta. En el mostrador sigue diciendo «Ya venía recortado» (`cajaNormalizada` = null con `intacto`). Subconjunto sangre: hayLogo 7/12 → 12/12, caja = lienzo 6/12 (con caja) → 11/12. Abierto: `sangre-placa-con-circulo` (el pre-análisis ubica el círculo sin aplicar y nunca llega a la prueba de digital plano) y nColores de banda-con-barras y estrella-alfa (2 de 3).

> **Qué cambió en v9** (`CAMBIO_DE_LA_VERSION`): iteración 7 del laboratorio. **Un calado no es un soporte** (`pre-analisis.ts`, antes de «el soporte más adentro gana»). En arte digital plano (cobertura de `COLORES_DE_ARTE_PLANO` ≥ `COBERTURA_DE_ARTE_PLANO`), un rectángulo candidato cuyo grupo encerrado es, en su parte que no es del color del rectángulo, al menos `PARTE_CALADA` = 0.5 del color de lo que lo rodea (a menos de `DISTANCIA_DEL_CALADO` = 30 RGB; lo de afuera es la primera región de ≥ `AREA_DE_LO_DE_AFUERA` = 0.0002 del análisis que se cruza al salir en las cuatro direcciones) es una placa con figuras caladas —el logotipo—, no una tarjeta que lo lleve, y deja de ser candidato. Medido en el logotipo de los e2e (`e2e/logo-de-prueba.ts`, placa 1100 × 200 con emblema hueco): cada nivel del emblema (placa → marco → núcleo) descartaba al de afuera y ganaba el hueco del centro, 30 × 30 px, «demasiado chico, borrosa, reflejo»; con v9, 1116 × 216 «apta». Mismo principio que `ORILLA_DE_LA_TELA`. En el banco (362 fotos fuera de val-*) no dispara en ninguna: en foto, una tarjeta blanca con logo negro sobre mesa negra sigue siendo soporte.
>
> **v8**: regresión de la iteración 2b. (1) En `elegirK`, un color casi sin núcleo (< `NUCLEO_MINIMO_DE_UNA_REGION` = 30 %) que sobrevive a las mezclas y queda a menos de 60 (RGB) de otro más poblado es el anillo de ese color —el que deja el JPEG o el reescalado, más oscuro que él, fuera de toda recta de mezcla— y se funde en él como `repetido`. Desde que la v5 agrupa tonos antes del umbral, ese anillo sumaba más del 3 % y salía como hilo propio (jpeg-malo: dos azules; escudo degradado: 514 nodos). (2) La confianza también compara contra la foto: etiquetar el original con la paleta del vector es ciego a un color que el trazo tiró entero («muy-borrosa» salía papel + beige, sin logo, con 100 %). Una mancha contigua de píxeles de la foto lejos de todo color del vector (> `DISTANCIA_SIN_COLOR` = 60, sin ser mezcla) y no más clara que su color más cercano (lo claro es reflejo, que `sinReflejo` omite a propósito) de al menos `MANCHA_SIN_COLOR_MAXIMA` = 0,3 % de la silueta topa la confianza debajo de media. Medido: buenos ≤ 0,09 %, muy-borrosa 0,47 %.
>
> **v7**: regresión del detector (`reglas-detector-logotipo.ts`
> 18/20 → 20/20). (1) La forma cerrada mide el llenado del **soporte** contra el rectángulo girado
> que mejor la ciñe (±`GIRO_DEL_SOPORTE` = 20°), no contra la caja derecha: la tarjeta girada 6° de
> «logo-chico» pasaba por emblema y el recorte se quedaba con la tarjeta (IoU 0.92 → 0.32, desde
> it1). (2) La caja a la tinta no corre sobre lo que el pre-análisis dejó **sin tocar** (arte
> digital, alfa): con el aire por eje (v4) el PNG «limpia» salía recortado y dejaba de estar intacto.
>
> **v6**: con trama de tela (grano σ > `RUIDO_QUE_ENGANA_EN_LO_OSCURO`) la caja la ancla la red y se recorta la tinta de otro color que la tela aprendida en el anillo (§3.4, `enLaTrama`). Iteración 6 del laboratorio.
>
> **v5**: `elegirK` agrupa los tonos de la paleta
> (ΔE ≤ `DELTA_E_GRUPO_DEL_CODO` = 10) y funde las mezclas de borde ANTES del umbral de ganancia;
> k = grupos que pesan, no cajas de ColorThief (iteración 2). El fondo quitado entra a
> `fundirMezclas` como padre virtual con su color REAL: `colorDelFondoQuitado` lo mide sobre la
> imagen de antes del recorte (píxeles de fondo con alfa ≥ `ALFA_MINIMA_DEL_FONDO_REAL` = 128) y
> el pipeline lo pasa a `compilarVector` → `trazar` → `elegirK` (`fondoReal`). En el recorte
> final el fondo es transparente con RGB (0,0,0): la it2 lo promediaba como negro y el halo
> logo↔papel quedaba sin padre y contaba como color propio (iteración 2b).
>
> **v4**: la caja a la tinta (§3.4) devuelve su aire por eje —2 % del ancho a los lados, 2 % del alto arriba y abajo, con piso de 2 px— y no 2 % del lado mayor en los cuatro: un logotipo ancho ya no gana alto de más. Iteración 4 del laboratorio.
>
> **v3**: compuerta «¿hay logo?» (§3.3): rechaza renglones de texto chico y superficies lisas y lo dice en el mostrador. Iteración 3 del laboratorio.
>
> **v2**: el pre-análisis espera al detector y el trazo a
> vtracer (sólo una falla real cambia la ruta, y se declara); caché por sha256 + versión + ruta;
> fecha y tiempos fuera de lo comparable. Algoritmos y umbrales, sin cambio.

> Fuente de verdad del proceso foto → logotipo. Su contraparte en código es
> `src/lib/vector/logica-de-fotos.ts` (`LOGICA_DE_FOTOS_VERSION`, `PASOS_DE_LA_LOGICA`), y
> `evals/datos/reglas-logica-de-fotos.ts` falla si los dos dejan de decir lo mismo: ids, orden,
> versión, y que cada `archivo:función` citado exista. **Si cambias un paso, cambia los tres.**
>
> No es una regla del ERP: el ERP no trata fotos, Diseño lo hace a mano en Wilcom. Lo que viene
> del ERP (lienzo de 350 px, JPG, polígono de puntos, hilos numerados) está en `00-REPORTE.md`,
> `01-` … `07-`; aquí sólo se cita.
>
> Todo lo que se describe corre **en el dispositivo, sin APIs de pago**. La única excepción es
> la reconstrucción por IA del servidor (§7), que es un respaldo fuera del proceso.

---

## 1. Propósito

> «Llegue como llegue la foto… el sistema encuentra el logo, lo saca limpio y listo para bordar,
> siempre de la misma manera, y le enseña al cliente y a Diseño exactamente qué le hizo, paso por
> paso.»

Tres compromisos se desprenden de esa frase y ordenan el documento:

1. **Llegue como llegue** — §2 dice qué entra hoy y qué no.
2. **Siempre de la misma manera** — §5 dice qué es determinista y qué hoy NO lo es.
3. **Enseña qué le hizo** — cada paso de §3 tiene su línea de mostrador; hoy el pipeline la
   emite por etapa (`Etapa.que`, ≤ `LARGO_MAXIMO_DE_QUE` = 70 caracteres) y el pre-análisis
   deja su bitácora en `PreAnalisis.hecho`.

## 2. Entrada aceptada (lo que hace el código HOY)

Puerta única: `src/lib/entrada-de-imagen.ts:normalizarImagen`. La usan la subida de
`/logotipo`, el banco, «De esta tablet» en el pedido, el celular por QR (`/subir/$sesion`) y
la reconstrucción. El formato se decide **por los primeros bytes** (`formatoPorBytes`), no por
el nombre ni el MIME; éstos sólo cuentan si los bytes no dicen nada.

| Entrada                              | Hoy                                                                                               | Constante                       |
| ------------------------------------ | ------------------------------------------------------------------------------------------------- | ------------------------------- |
| PNG, JPEG, WEBP, GIF, BMP, AVIF, ICO | El navegador los decodifica; salen PNG sRGB con alfa, derechos según EXIF.                        | `LADO_MAXIMO` = 4000 px         |
| HEIC/HEIF (iPhone)                   | `libheif-js` en worker propio (`heic/decodificar-heic-worker.ts`); aviso «venía en HEIC».         | —                               |
| TIFF                                 | `utif2`.                                                                                          | —                               |
| SVG                                  | Se dibuja a un lado mayor fijo.                                                                   | `LADO_DEL_SVG` = 2000 px        |
| PDF                                  | `pdfjs-dist`, **sólo la primera página**, con aviso «Se usó la primera página del PDF (tiene N)». | `DPI_DEL_PDF` = 300             |
| Capturas de pantalla                 | Entran como PNG/JPEG normales; no hay rama propia (ver árbol §4, «pantalla»).                     | —                               |
| Tamaño                               | Más de 25 MB se rechaza con `mensajeDeArchivoGrande`.                                             | `MAX_BYTES_DE_ENTRADA` = 25 MB  |
| Lectura para el análisis             | `pre-analisis-navegador.ts` lee a lado mayor ≤ 2400 px.                                           | `LADO_MAXIMO_DE_ENTRADA` = 2400 |

**FALTA:**

- PDF multipágina: no se deja elegir la página; siempre la primera.
- Si un `data:application/pdf` llega a `prepararFoto` sin pasar por `normalizarImagen`, se
  rechaza con `MOTIVO_PDF` en lugar de rasterizarse.
- Varias fotos del mismo logotipo (frente + detalle) no se combinan: cada subida es una foto.

## 3. El proceso — tabla de pasos

Los 15 pasos de v38, en este orden. El id es estable: lo usan el código, la prueba y la
bitácora. **Ojo con el orden real:** en el código, los pasos 2, 5, 6, 10 (ruido) y 11 corren
**dentro** de una sola función (`pre-analisis.ts:preAnalizar` → `analizar`) y la luz/color
(11) se aplica ANTES de recortar (7), no después. El orden de aquí es el lógico; §3.x dice
dónde vive cada uno.

| #   | id                    | Implementa hoy (`archivo:función`)                                                                                                                                                | Estado       |
| --- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 1   | `recibir-normalizar`  | `src/lib/entrada-de-imagen.ts:normalizarImagen`                                                                                                                                   | parcial      |
| 2   | `diagnostico`         | `src/lib/vector/pre-analisis.ts:preAnalizar`                                                                                                                                      | implementado |
| 3   | `hay-logo`            | `src/lib/vector/localizar-logotipo.ts:localizarYPreAnalizar`, `src/lib/vector/pipeline-logotipo.ts:motivosDeVolverATomar`                                                         | parcial      |
| 4   | `delimitar`           | `src/lib/vector/detector-logotipo.ts:detectarLogotipos`, `src/lib/vector/localizar-logotipo.ts:localizarYPreAnalizar`, `src/lib/vector/rescate-por-anillo.ts:rescatarPorElAnillo` | parcial      |
| 5   | `geometria`           | `src/lib/vector/pre-analisis.ts:homografia`, `src/lib/vector/pre-analisis.ts:proporcionReal`                                                                                      | parcial      |
| 6   | `bordes`              | `src/lib/vector/pre-analisis.ts:analizar`                                                                                                                                         | parcial      |
| 7   | `extraer`             | `src/lib/vector/pipeline-logotipo.ts:etapasDelPipeline`                                                                                                                           | implementado |
| 8   | `recorte-por-puntos`  | `src/lib/logo-trazo.ts:contornoDe`, `src/lib/logo-imagen.ts:contornoParaElErp`                                                                                                    | parcial      |
| 9   | `quitar-fondo`        | `src/lib/vector/contraformas.ts:separarDelFondoRobusto`, `src/lib/vector/compilar.ts:sinHalo`, `src/lib/vector/sin-reflejo.ts:sinRayaDeLaOrilla`, `src/lib/vector/contraformas.ts:sinEmpaqueEnElMarco`, `src/lib/vector/interior-lleno.ts:conInteriorLleno` | parcial      |
| 10  | `limpieza-resolucion` | `src/lib/vector/sin-reflejo.ts:sinReflejo`, `src/lib/vector/ajuste-al-contorno.ts:sinFragmentos`, `src/lib/vector/supermuestreo.ts:supermuestrearYAplanar`                        | parcial      |
| 11  | `luz-color`           | `src/lib/vector/pre-analisis.ts:analizar`                                                                                                                                         | implementado |
| 12  | `centrar-dimensionar` | `src/lib/vector/ajuste-al-contorno.ts:ajustarAlContorno`, `src/lib/vector/medida.ts:medidaDelVector`, `src/lib/logo-imagen.ts:ajustarLogotipo`                                    | implementado |
| 13  | `formatos`            | `src/lib/vector/compilar.ts:compilarVector`, `src/lib/formato-para-el-erp.ts:aArchivoDelErp`, `src/lib/paquete-arte/derivados.ts:generarDerivados`                                | parcial      |
| 14  | `hilos`               | `src/lib/leer-colores.ts:leerColoresDelArte`, `src/lib/hilos-mapa.ts:sugerirHilos`                                                                                                | parcial      |
| 15  | `compuerta-fidelidad` | `src/lib/compuerta-fidelidad.ts:medirFidelidad`                                                                                                                                   | parcial      |

**Cuenta v1:** 4 implementado · 11 parcial · 0 falta. Ningún paso falta del todo; ninguno de
los parciales está terminado contra las 7 fotos reales (§8).

**Etapas que ve la pantalla hoy.** El generador `etapasDelPipeline` (tipo `IdEtapa`) emite seis
etapas, que agrupan los 15 pasos así: `pre-analisis` = 1–2, 5, 6, 11 · `identificar` = 3–4 ·
`recortar` = 7 · `quitar-fondo` = 9–10 · `centrar` = 12 · `vectorizar` = 13 (y 15 en
`preparar-logotipo.ts`). 8 y 14 corren después, en `ajustarParaElErpDesde` y
`leerHilosDelLogotipo`. **FALTA:** que la pantalla hable en los 15 ids de este documento.

### 3.1 `recibir-normalizar`

- **Recibe:** el archivo tal cual (bytes, nombre, MIME). **Entrega:** PNG sRGB data URL, lado
  ≤ 4000 px, derecho según EXIF, más `avisos` (HEIC convertido, página del PDF).
- **Motor:** `entrada-de-imagen.ts:normalizarImagen` (`formatoPorBytes`, `detectarFormato`).
- **Constantes:** `MAX_BYTES_DE_ENTRADA` = 25 MB · `LADO_MAXIMO` = 4000 · `LADO_DEL_SVG` = 2000 ·
  `DPI_DEL_PDF` = 300.
- **Éxito:** sale una imagen decodificada. **Si falla:** `ImagenQueNoEntra` con
  `motivoNoSePudoLeer`; la pantalla lo dice y no sigue.
- **Mostrador:** «La foto venía en HEIC (el formato del iPhone) y se convirtió.» / «Se usó la
  primera página del PDF.»
- **Estado:** parcial — multipágina sin elegir página (§2).

### 3.2 `diagnostico`

- **Recibe:** la foto en RGBA (≤ 2400 px). **Entrega:** `Diagnostico` (exposición, contraste,
  ruido Immerkær, σ del borde, dominante, iluminación, sombra dura, reflejo, fondo complejo,
  tamaño del logo, soporte, giro, perspectiva) y `veredicto` `apta | con-reservas | volver-a-tomar`
  con `problemas` (cada uno con su `volverATomar`).
- **Motor:** `pre-analisis.ts:preAnalizar` (análisis a `LADO_DE_ANALISIS` = 512). Arte digital
  plano (≥ `COBERTURA_DE_ARTE_PLANO` = 0.95 en `COLORES_DE_ARTE_PLANO` = 16 colores y σ <
  `SIGMA_DE_ARCHIVO_DIGITAL` = 1.2) **no se toca**.
- **Constantes:** `SIGMA_BORDE_SUAVE` = 1.15 · `SIGMA_BORDE_BORROSO` = 2.5 · `P98_SIN_SENAL` = 18 ·
  `RANGO_MINIMO_EN_LO_OSCURO` = 12 · `ILUMINACION_PAREJA` = 1.12 · `CONFIANZA_PARA_APLICAR` = 0.35 ·
  `RUIDO_QUE_ENGANA_EN_LO_OSCURO` = 1.5 (`localizar-logotipo.ts:guardaDeLoOscuroConGrano`).
- **Éxito:** veredicto distinto de `volver-a-tomar`. **Si falla:** `volver-a-tomar` con los
  motivos ordenados por `motivosDeVolverATomar` (`logo-no-encontrado`, `muy-oscura`, `borrosa`,
  `logo-muy-chico`, `quemada`, `reflejo`, o `confianza-baja`) y NINGÚN arte.
- **Mostrador:** «La foto sirve: se ve el logotipo.» / «La foto sirve, aunque no es la mejor.» /
  «La foto no alcanza: hay que volver a tomarla.»
- **Estado:** implementado. Umbrales calibrados con el banco sintético
  (`evals/logos-de-prueba/fotos-malas/`), no con fotos de mostrador: dato de partida declarado.

### 3.3 `hay-logo`

- **Recibe:** foto + cajas de la red (o `null` con su `MotivoSinRed`). **Entrega:** sí/no, y
  si no, `logo-no-encontrado` / `logo-muy-chico`.
- **Motor:** `localizar-logotipo.ts:localizarYPreAnalizar` — la red sólo confirma o rescata; el
  clásico decide. Una caja de la red **nunca** sale como recorte por sí sola.
- **Constantes:** `SCORE_PARA_GUIAR` = 0.3 · `SCORE_PARA_RESCATAR` = 0.6 · `SCORE_DE_LA_MANCHA` = 0.5 con `PARTE_DE_UNA_MANCHA` = 0.05 (v11: el entero cuando el clásico es una mancha) ·
  `CONFIANZA_PARA_RESCATAR` = 0.6 · `LADO_MINIMO_DEL_LOGO_PX` = 90 · `LADO_JUSTO_DEL_LOGO_PX` = 300 ·
  `PARTE_DE_LA_FOTO_QUE_NO_ES_LOGO` = 0.97.
- **Arte intacto (v10):** con `intacto` la red no reabre el arte y la caja es la del arte (`ALFA_DE_LA_SILUETA` = 128 · lienzo entero si opaco).
- **Compuerta «¿hay logo?» (v2, `localizar-logotipo.ts:compuertaHayLogo`; v10: sin prueba de lisa si `traeAlfa`, `PARTE_CON_ALFA_DEL_ARTE` = 0.02):** la caja ganadora
  se rechaza si es (a) un **renglón de texto chico** — alto < `ALTO_DE_RENGLON_CHICO` = 0.04 del
  lado corto de la foto y ancho ≥ `ALARGAMIENTO_DE_RENGLON` = 3.5 × alto, salvo red ≥
  `SCORE_PARA_RESCATAR` — o (b) una **superficie lisa** — caja ≥ `PARTE_DE_LA_FOTO_PARA_LISA` =
  0.05 de la foto y, quitando `MARGEN_DEL_INTERIOR` = 0.1 por lado, la luminancia p97−p3 del
  interior < `RANGO_MINIMO_DE_LUZ` = 24 niveles. Calibrado sólo con `nada-*`/`var-*`/`sin-*`
  (base-main): las hojas/pantallas vacías dan 3–21, el logotipo real más plano con caja
  grande 26; los renglones miden 14–20 px. No distingue texturas de tela (rango 40–48, como un
  bordado de noche): siguen pasando y se declara.
- **Éxito:** hay caja, o la imagen ya venía recortada (sin caja, sin problemas). **Si falla:**
  `volver-a-tomar`; después puede ofrecerse la reconstrucción (§7).
- **Mostrador:** «Se encontró el logotipo en la foto (lo confirmó la red).» / «No se encontró el
  logotipo en la foto.» / «Ya venía recortado: toda la imagen es el logotipo.» / (compuerta)
  «No encontré un logotipo en esta foto: lo único que se ve es un renglón de texto chico.» /
  «No encontré un logotipo en esta foto: lo que se encuadró es una superficie lisa, sin figura
  adentro.»
- **Estado:** parcial — con varias marcas no se pregunta cuál (`otras-figuras` sólo avisa); en la
  foto 02 se queda con otro texto de la bolsa (§8).

### 3.4 `delimitar`

- **Recibe:** la foto y la decisión de 3.3. **Entrega:** `diagnostico.logo.caja` (px de la foto
  original) y `cajaNormalizada` 0..1 para dibujarla.
- **Motor:** red SSDlite-MobileNetV3 ONNX agnóstica de clase (`detector-logotipo.ts:detectarLogotipos`,
  procedencia en `09-detector-de-logotipos.md`) → clásico por conexión (superficie que encierra
  algo) → ventana con aire alrededor de la caja de la red → rescate por contraste → rescate por
  anillo en fondos de textura (`rescate-por-anillo.ts:rescatarPorElAnillo`) → **en la trama (v4,
  `localizar-logotipo.ts:enLaTrama`)**: si la foto tiene grano de tela (σ > `RUIDO_QUE_ENGANA_EN_LO_OSCURO`)
  y la caja elegida no coincide (IoU < `IOU_DE_LA_TRAMA`) con ninguna caja de la red de score ≥
  `SCORE_EN_LA_TRAMA` y menos de `PARTE_MAXIMA_DEL_CONTRASTE` de la foto, se aprende la tela del anillo
  de esa caja y se recorta la tinta de otro color. El contraste local no sirve en la trama: es
  periódica y tiene contraste en todas partes; el color distinto a la tela, sí.
- **Constantes:** `SCORE_MINIMO_DE_PROPUESTA` = 0.05 · `IOU_DE_SUPRESION` = 0.45 ·
  `MAXIMO_DE_CAJAS` = 20 · `IOU_DE_FUSION` = 0.6 · `CONTENCION_DE_PEDAZO` = 0.85 ·
  `AIRE_DE_LA_VENTANA` = 0.35 · `IOU_DE_ACUERDO` = 0.3 · `CONTENCION_DE_ACUERDO` = 0.8 ·
  `TINTA_MINIMA_DEL_CONTRASTE` = 0.012 · `PARTE_MAXIMA_DEL_CONTRASTE` = 0.4 ·
  `CONFIANZA_DEL_RESCATE` (anillo).
- **Un calado no es un soporte (v9)** (`pre-analisis.ts`, candidatos del clásico): sólo en arte
  digital plano, el rectángulo cuyo grupo encerrado —lo que no es de su color— es al menos
  `PARTE_CALADA` = 0.5 del color de afuera (< `DISTANCIA_DEL_CALADO` = 30 RGB; afuera = primera
  región ≥ `AREA_DE_LO_DE_AFUERA` = 0.0002 del análisis al salir en las 4 direcciones) es el logotipo
  con figuras caladas y deja de ser candidato a soporte. Sin esto, un emblema hueco anidado
  (placa → marco → núcleo) se quedaba con el hueco del centro.
- **Caja a la tinta** (`rescate-forma-cerrada.ts:cajaALaTinta`, sólo sobre fondo claro y neutro):
  quita los renglones y columnas de la orilla sin trazo y devuelve un aire **por eje** (v4):
  `AIRE_DE_LA_TINTA` = 0.02 del ancho a izquierda y derecha, 0.02 del alto arriba y abajo, con
  piso `AIRE_MINIMO_DE_LA_TINTA` = 2 px (el antialias cae bajo `SALTO_DE_TINTA` = 40), sin pasar
  de la caja original. Hasta v3 el aire era 0.02 del lado **mayor** en los cuatro lados: en
  «OBRA 808» (371 × 58 px) eran 7 px arriba y abajo, 24 % de alto de más, IoU 0.78.
  No corre si el pre-análisis dejó la imagen sin tocar (`aplicado` falso: arte digital, alfa) (v7).
- **Forma cerrada** (`rescate-forma-cerrada.ts:formaCerradaAlrededor`): una forma con llenado >
  `LLENADO_DEL_SOPORTE` = 0.9 es soporte, no emblema; desde v7 el llenado se mide contra el
  rectángulo girado que mejor la ciñe (±`GIRO_DEL_SOPORTE` = 20°), así una tarjeta girada no pasa
  por emblema. Un círculo llena 0.785 a cualquier giro.
  `CONFIANZA_DEL_RESCATE` (anillo) · `SCORE_EN_LA_TRAMA` = 0.25 · `IOU_DE_LA_TRAMA` = 0.5.
- **Éxito (contra verdad.json):** IoU ≥ 0.85, cobertura ≥ 0.97 (`reglas-vector-entrenamiento.ts`).
- **Si falla:** hoy NO se detecta solo: una caja equivocada sale `listo` (fotos 02, 03, 07).
  **FALTA** una señal que distinga «caja equivocada» de «caja buena».
- **Mostrador:** el rectángulo sobre la foto + «Buscando el logotipo en la foto…».
- **Estado:** parcial — 3 de 7 fotos reales pasan (§8).

### 3.5 `geometria`

- **Recibe:** caja + soporte. **Entrega:** recorte enderezado con la proporción real.
- **Motor:** cuadrilátero del soporte → `pre-analisis.ts:homografia` → proporción real por Zhang y
  He (`proporcionReal`, focal estimada o `FOCAL_DE_CELULAR` = 1.05 × lado mayor). Giro fino por
  orillas del soporte o, si no hay, por la dirección dominante de los trazos.
- **Constantes:** `DESACUERDO_DE_GIRO` = 10 · `ALCANCE_DEL_SOPORTE` = 24.
- **Éxito:** giro resuelto ±8° del verdadero. **Si falla:** problema `proporcion-aproximada` /
  `sin-referencia` como aviso.
- **Mostrador:** «Se enderezó X° siguiendo las orillas rectas del soporte.» (`hecho` id `giro`,
  `perspectiva`).
- **Estado:** parcial — **a propósito** no gira 90°/180° ni voltea (sin leer texto no sabe cuál
  es el derecho); la foto 03 (75°) sale con −37°.

### 3.6 `bordes`

Que la orilla del recorte **no corte tinta**: el último trazo fino, las puntas, el ™.

- **Recibe:** la caja de 3.4. **Entrega:** la caja crecida lo justo.
- **Motor:** dentro de `pre-analisis.ts:analizar`: juntar migajas cercanas al grupo, barrido de
  letra completa, guarda del recorte.
- **Constantes:** `FONDO_PARA_JUNTAR_MIGAJAS` = 0.2 · `CRECIMIENTO_MAXIMO_DE_LA_CAJA` = 12 ·
  `CONTRASTE_DE_LA_MIGAJA` = 2.5 · `FRANJA_DEL_GRUPO` = 0.25 · `CONTRASTE_DE_LETRA_COMPLETA` = 2.5 ·
  `GUARDA_DEL_RECORTE` = 0.04 · `MARGEN_DEL_RECORTE` = 0.08.
- **Éxito:** cobertura ≥ 0.97. **Si falla:** sin señal propia (mismo hueco que 3.4).
- **Mostrador:** no tiene línea propia hoy. **FALTA.**
- **Estado:** parcial — sin línea de mostrador y calibrado con fotos sintéticas.

### 3.7 `extraer`

- **Recibe:** `preAnalisis.imagen` (enderezado, recortado, con fondo). **Entrega:** el recorte
  (`LogotipoEnPixeles.recorte`), el `01-recorte` contra el que mide la compuerta.
- **Motor:** `pipeline-logotipo.ts:etapasDelPipeline`, etapa `recortar`.
- **Constantes:** `LADO_MAXIMO_DE_SALIDA` = 2400 · `LADO_MINIMO_DE_SALIDA` = `LADO_DEL_ERP` = 350.
- **Éxito:** `preAnalisis.aplicado` o «ya venía recortado». **Si falla:** con `volver-a-tomar`
  la etapa sale `no-corrio`: «La foto no alcanza: no se inventa un recorte.»
- **Mostrador:** «Recortado y enderezado: W × H px.» / «Ya venía recortado: no se tocó.»
- **Estado:** implementado.

### 3.8 `recorte-por-puntos`

El polígono de puntos que el ERP guarda (`01-marcado-de-puntos.md`: un `<Partida>` por segmento).

- **Recibe:** la máscara del logotipo ya en el lienzo de 350 px. **Entrega:** `vertices`,
  `segmentos` y el XML (`contornoParaElErp` → `xmlDeContorno`).
- **Motor:** `logo-trazo.ts:contornoDe` (v14: cuerdas empujadas afuera, `cuerdasAfuera`; nunca corta tinta ni agranda la caja) — una figura se recorre por su borde; varias se rodean con
  envolvente; sube la tolerancia hasta caber.
- **Constantes:** `MAX_VERTICES` = 30 (decisión nuestra, PENDIENTE DE CONFIRMAR en el ERP).
- **Éxito:** polígono cerrado ≤ 30 vértices que rodea todas las figuras. **Si falla:** sin
  vértices no hay alta (`faltaParaSolicitar`).
- **Mostrador:** la animación «recorte por puntos» del portal (`asi-lo-hice.ts`) dibuja los
  vértices del SVG final.
- **Estado:** parcial — no hay en `src/lib` edición manual de los puntos por la colaboradora.

### 3.9 `quitar-fondo`

- **Recibe:** el recorte. **Entrega:** máscara + PNG con fondo transparente.
- **Motor:** inundación desde las orillas sobre copia con mediana si hay ruido
  (`contraformas.ts:separarDelFondoRobusto`), sin el anillo de antialias (`compilar.ts:sinHalo`),
  sin contraformas falsas (`abrirContraformas`, `sinIslasDeFondo`), sin la raya fina de la orilla
  (`sin-reflejo.ts:sinRayaDeLaOrilla`), sin el empaque pegado al marco: brillos largos, empaque
  encerrado y etiqueta (`contraformas.ts:sinEmpaqueEnElMarco`, v17). Alfa existente se respeta (`metodo: "alfa"`). La
  decisión es de una persona: `quitarFondo` (por omisión sí).
- **Constantes:** `RUIDO_TOLERABLE` = 6 · `PARECIDO_AL_FONDO_LOCAL` = 55 · `PARECIDO_AL_FONDO` = 55 ·
  `PROFUNDIDAD_DEL_HALO` = 3 · `SOLIDEZ_DE_CONTRAFORMA` = 0.75 · `ISLA_MAXIMA` = 0.05 ·
  `RADIO_DEL_BRILLO` = 4 · `LARGO_DEL_BRILLO` = 0.08 · `DELTA_E_DE_REGION` = 18 ·
  `DELTA_E_DEL_EMPAQUE` = 20 · `PARTE_DOMINANTE_DEL_MARCO` = 0.1 · `PARTE_RODEADA` = 0.5.
- **Éxito:** queda tinta. **Si falla:** `sin-tinta` → `volver-a-tomar` «No se distingue el
  logotipo del fondo…».
- **Mostrador:** «Se quitó el fondo, sin tocar los claros de adentro.» / «Ya venía sin fondo.» /
  «Se conservó el fondo: así lo decidió una persona.»
- **Estado:** parcial — las marcas de agua encima del logotipo (05 «dreamstime», 07
  «depositphotos») no se quitan.

### 3.10 `limpieza-resolucion`

- **Recibe:** recorte + máscara. **Entrega:** recorte sin reflejo, sin motas, y (al trazar) a
  resolución útil.
- **Motor:** reflejo repintado (`sin-reflejo.ts:sinReflejo`); motas de 1–2 px
  (`ajuste-al-contorno.ts:sinFragmentos`); filtro bilateral y ampliación al lienzo dentro de
  `analizar` (`hecho` `ruido`, `ampliado`); supermuestreo y aplanado antes del trazo
  (`supermuestreo.ts:supermuestrearYAplanar`).
- **Constantes:** `PIXELES_DE_RUIDO` = 2 · `LADO_OBJETIVO` = 960 · `FACTOR_MAXIMO` = 4 ·
  `RUIDO_PARA_MEDIANA` = 3 · `CORRER_MEDIANA` = false · `SUAVIZAR_ESCALERA` = true ·
  `TINTA_COMO_EL_FONDO` = 60 · `LADO_GRANDE` = 640.
- **Si falla:** no falla solo; lo detecta la compuerta (15).
- **Mostrador:** «…sin N mota(s) de 1–2 px.» / «El recorte medía N px… Ampliar no agrega detalle.»
- **Estado:** parcial — no hay superresolución: un logotipo chico (foto 01, 36 % del ancho)
  sigue chico.

### 3.11 `luz-color`

- **Recibe:** la foto y el soporte. **Entrega:** la misma imagen con la luz pareja y sin dominante.
- **Motor:** dentro de `pre-analisis.ts:analizar`: una superficie cuadrática ajustada sólo sobre el
  soporte, **misma ganancia en los tres canales**; dominante quitada sólo si el soporte es neutro
  (blanco/gris); aclarado si p98 < `P98_PARA_ACLARAR` = 70. **No** usa CLAHE (partiría una tinta
  en dos capas).
- **Constantes:** `ILUMINACION_PAREJA` = 1.12 · `P98_PARA_ACLARAR` = 70 · `P98_SIN_SENAL` = 18.
- **v18 · `pipeline-logotipo.ts:normalizarLuz`:** antes de quitar el fondo, una foto subexpuesta o lavada (sin color fuerte) se estira p1–p99 → 0–255, misma recta en los tres canales; un logotipo pastel no se toca.
- **Mostrador:** «Se quitó la dominante de color de la luz, tomando el soporte como blanco o gris.»
  / «Se aclaró la foto (×k, igual en los tres canales)…» / «Se emparejó la luz del soporte…»
- **Estado:** implementado (corre antes de 7; ver §5.2 sobre la regla del color).

### 3.12 `centrar-dimensionar`

- **Recibe:** imagen sin fondo + máscara. **Entrega:** el logotipo solo, margen parejo, centrado;
  y su medida en mm/cm según posición, aro y talla.
- **Motor:** `ajuste-al-contorno.ts:ajustarAlContorno`; medida del vector
  `medida.ts:medidaDelVector` (`encajarEnLienzo`, `LIENZO_POR_OMISION`); encaje en el aro y clave
  de tamaño en `logo-imagen.ts:ajustarLogotipo` (lienzo de `LADO_DEL_ERP` = 350 px,
  `UscManualMedidas.cs:202`; `encajarEnElAro`). Con `soloElArte` la medida la decide el estudio
  (posición × talla × tamaño).
- **Constantes:** `MARGEN_PAREJO` = 0.04 · `MARGEN_MINIMO_PX` = 4 · `LADO_DEL_ERP` = 350.
- **Si falla:** sin tinta → `sin-tinta`; sin aro → `aro: null` y `reparos`.
- **Mostrador:** «Centrado con N px de margen parejo.»
- **Estado:** implementado.

### 3.13 `formatos`

- **Recibe:** el logotipo centrado. **Entrega:** SVG a tamaño real (mm), PNG transparente, JPG
  del ERP, paquete de Diseño.
- **Motor:** `compilar.ts:compilarVector` → `trazar.ts:trazar` (vtracer WASM; respaldo
  imagetracerjs, declarado en `motor`) → `post-proceso.ts:postProcesar` (curvas, RDP en mm,
  sin motas). JPG del ERP: `formato-para-el-erp.ts:aArchivoDelErp`. Derivados (PDF, planos,
  vista): `paquete-arte/derivados.ts:generarDerivados`.
- **Constantes:** `K_MINIMO` = 2 · `K_MAXIMO` = 8 · `GANANCIA_MINIMA_DEL_CODO` = 0.03 (sobre
  grupos, no sobre tonos) · `DELTA_E_GRUPO_DEL_CODO` = 10 (= `DELTA_E_MISMO_HILO`, CIE76; v4) ·
  `DELTA_E_MEZCLA` = 3 · `MEZCLA_MAXIMA_DEL_PADRE` = 0.5 · `ALFA_MINIMA_DEL_FONDO_REAL` = 128 (v4) ·
  `TOLERANCIA_RDP_MM` = 0.15 (0.1–0.2) · `META_DE_NODOS` = 300 · `AREA_DE_MOTA_MM2` = 0.2 ·
  `DECIMALES_MM` = 3 · `LADO_DEL_ARCHIVO_DEL_ERP` = 350 · `MIME_DEL_ERP` = image/jpeg ·
  `CALIDAD_JPEG` = 0.92 · `FONDO_AL_APLANAR` = #FFFFFF.
- **Si falla:** `sin-vector`: el PNG recortado viaja marcado; el vector no se finge. Con
  `sombra-dura` en el pre-análisis también sale `sin-vector` (v20), pero el vector viaja con el aviso.
- **Mostrador:** «Vector listo: N colores.» / «No se pudo trazar: se entrega el PNG, marcado.»
- **Estado:** parcial — `logo.eps` no se genera (`MOTIVO_SIN_EPS`). El arte real del ERP es PNG
  de mediana 1 440 px, no JPG de 350 (`07-formato-del-arte.md`): contradicción abierta.

### 3.14 `hilos`

- **Recibe:** el PNG final. **Entrega:** `MapaDeHilos` (área → hilo) y la lista numerada para el NT
  (`hilosParaElNt`).
- **Motor:** `leer-colores.ts:leerColoresDelArte` (ColorThief del ERP a su tamaño, orilla
  encogida `RADIO_DE_BORDE` = 2, sin el fondo) → clusters del logotipo (`hilos-mapa.ts:agruparEnClusters`,
  enlace completo, v16) → `hilos-mapa.ts:sugerirHilos` con ΔE2000, un hilo por cluster.
- **Constantes:** `DELTA_E_MISMO_HILO` = 10 · `DELTA_E_ES_FONDO` = 22 · `DELTA_E_MEZCLA` = 3 ·
  `MEZCLA_MAXIMA_DEL_PADRE` = 0.5 · `MINIMO_DEL_DIBUJO` = 0.02 · `DELTA_E_IMPERCEPTIBLE` = 2 ·
  `DELTA_E_OTRO_COLOR` = 10 · `PORCION_MINIMA_PARA_REVISAR` = 0.05 · `DELTA_E_OTRO_HILO_DEL_LOGO` = 20.
- **Si falla:** sin áreas → se lee el recorte, luego la foto original.
- **Mostrador:** `MOTIVO_CATALOGO_DEMO`: «El catálogo real de hilos de UNITAM no está cargado…»
- **Estado:** parcial — el catálogo IRIS (301 filas) **no trae RGB**: `SE_PUEDE_EMPAREJAR` es
  falso y la sugerencia sale de un catálogo de prueba, marcado.

### 3.15 `compuerta-fidelidad`

- **Recibe:** el SVG rasterizado y el `01-recorte`. **Entrega:** `fiel | revisar | descartado`
  con motivo.
- **Motor:** `compuerta-fidelidad.ts:medirFidelidad` — IoU por color (peor capa) + parecido
  perceptual por bloques. Lo llama `preparar-logotipo.ts:prepararLogotipoCon` antes de enseñar
  el vector (`vectorOfrecible`).
- **Constantes:** `UMBRAL_IOU_POR_COLOR` = 0.9 · `UMBRAL_PERCEPTUAL` = 0.9 · `MARGEN_DE_DESCARTE` = 0.15 ·
  `AREA_MINIMA_PARA_EXIGIR` = 0.005 · `LADO_DEL_BLOQUE` = 8 · `UMBRAL_DE_ALFA` = 128.
- **Si falla:** `revisar` lo ve una persona; `descartado` no se ofrece. Una prueba que no corrió
  nunca da «fiel».
- **Mostrador:** `MOTIVO_OCR_PENDIENTE`: «El sistema todavía no lee las letras del logotipo:
  compáralas a ojo…»
- **Estado:** parcial — sin OCR (`TEXTO_SIN_MEDIR`). Además existe `confianza.ts`
  (`CONFIANZA_ALTA` = 0.85, `CONFIANZA_MEDIA` = 0.65) para elegir entre artes; no es la compuerta.

## 4. Árbol de decisión por tipo de foto

El código **no clasifica** la foto por tipo: no existe un paso «qué clase de foto es». La ruta
sale de lo que mide el diagnóstico. **FALTA** el clasificador, si se quiere que el árbol sea
explícito.

| Tipo                          | Ruta real hoy                                                                                                             | Lo que falta                                                  |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Arte digital / captura limpia | `preAnalizar` lo reconoce como arte plano y **no lo toca**; fondo por inundación; vector. Fotos 04, 05, 06 identificadas. | Capturas con barras de la app o marco: sin rama propia.       |
| Pantalla (foto a un monitor)  | Soporte rectangular → homografía; el marco negro es «fondo». Moiré: sin tratamiento.                                      | Quitar moiré y brillo de pantalla.                            |
| Tarjeta / papel               | Soporte rectangular → homografía + Zhang-He + luz pareja con el papel como blanco.                                        | Calibrar con fotos reales (hoy sintéticas).                   |
| Prenda bordada                | Superficie de tela; red como pista; rescate por anillo si hay textura. Foto 03: caja equivocada y giro −37° vs 75°.       | Giros grandes; tratar la puntada como textura, no como tinta. |
| Prenda estampada              | Igual que bordada; la dominante sólo se quita si la tela es neutra.                                                       | Arrugas y pliegues: sin desarrugado.                          |
| Letrero                       | Como tarjeta si se ve el rectángulo; si no, perspectiva sin corregir (`proporcion-aproximada`).                           | Perspectiva sin soporte.                                      |
| Varias marcas                 | Se toma una (`otras-figuras` sólo avisa). Foto 02: escoge otro texto de la bolsa (IoU 0.30).                              | Preguntar cuál; enseñar las cajas candidatas.                 |
| Sin logo                      | `logo-no-encontrado` → «volver a tomar», ningún arte; luego la reconstrucción del servidor puede proponer una (§7).       | —                                                             |

## 5. Reglas de determinismo y de color

### 5.1 Misma foto + misma versión = mismo resultado

La parte pura (`pre-analisis.ts`, `localizar-logotipo.ts`, `pipeline-logotipo.ts`, `trazar.ts`,
`post-proceso.ts`, `hilos-mapa.ts`, `compuerta-fidelidad.ts`) **no usa `Math.random`** (buscado en
todo `src/lib`; sólo aparece en comentarios que dicen que no se usa). Los evals usan semilla
fija. Las fuentes de no-determinismo que encontró v1, y qué hizo v2 con cada una:

1. **Si la red ya cargó o no.** v1: con la red todavía bajando, `pre-analisis-navegador.ts`
   corría sólo el clásico («no se le esperó»). **v2:** `prepararFoto` llama
   `esperarDetector()` (`detector-logotipo-navegador.ts`) y SIEMPRE espera a que la carga
   termine; después corre red + clásico. Sólo si la carga **falla** (sin modelo, sin wasm, sin
   red, colgada) sale por el clásico, con el motivo en `deteccion.resumen` (la línea que ve la
   colaboradora) y en `logica.ruta` = `clasico:<motivo>`. La carga se precarga al abrir
   `/logotipo`, «De dónde sale», el relevo por QR y el estudio de bordado (`AjusteDelBordado`),
   así que la espera casi nunca se nota. El motivo `cargando` ya no se produce.
2. **Esperas con `Promise.race` + `setTimeout`.** v1: 30 s de carga / 8 s de inferencia, y
   agotadas la foto seguía sin red. **v2:** dejan de ser esperas y pasan a ser umbral de
   «colgado»: `ESPERA_DE_CARGA_MS` = 180 000, `ESPERA_DE_INFERENCIA_MS` = 60 000. Si se
   agotan es una falla real, declarada (`tiempo-agotado`: «se dio por colgado»).
3. **El trazador.** El pipeline ya esperaba `prepararTrazador()`; v2 también lo espera en el
   portal (`PortalDelLogotipo.tsx`, antes trazaba sin esperar) y lo precarga junto con el
   detector. Si el WASM de vtracer falla de verdad, el respaldo imagetracerjs se declara en la
   línea de mostrador («Vector de respaldo (vtracer no cargó)») además de `motor` /
   `motivoDelRespaldo`, y la ruta del sello lleva `+imagetracerjs-respaldo`.
4. **Decodificar y reescalar en canvas** (`drawImage` con `imageSmoothingQuality = "high"`): el
   remuestreo es del navegador, no del código; dos navegadores pueden dar píxeles distintos.
   **Sin cambio en v2**: «mismo resultado» se promete en el mismo navegador.
5. **Caché por `src`.** v1: la segunda corrida devolvía la primera aunque la red hubiera
   cargado entre tanto. **v2:** la llave es `sha256(entrada) | LOGICA_DE_FOTOS_VERSION | ruta
de carga del detector`; si la ruta cambia, es otra corrida. `sembrarFoto` usa la misma llave.
6. **Marcas de tiempo en el resultado.** `vector-por-omision.ts` (`en`) y
   `reconstruir-logotipo.ts` (`fecha`) siguen existiendo para la bitácora, pero **v2** define lo
   comparable: `comoComparable()` (`logica-de-fotos.ts`) escribe el resultado en JSON canónico
   sin `FUERA_DE_LO_COMPARABLE` (`en`, `fecha`, `ms`, `msTotal`, `msCarga`, `msInferencia`, …).
   Eso es lo que se hashea.
7. **La reconstrucción por IA del servidor** (§7): proveedor externo, no determinista por
   naturaleza. Sólo tras `volver-a-tomar` y sólo con «Usar este» del cliente. Sin cambio.

**Sello.** Cada `FotoPreparada` y cada `LogotipoPreparado` llevan `logica: { version,
huellaDeEntrada, ruta }` (`SelloDeLaLogica`): versión de esta lógica, sha256 de la entrada y la
ruta real (`red` o `clasico:<motivo>`, más `+<motor del trazo>`).

**Prueba:** `evals/datos/reglas-determinismo-fotos.ts` corre la MISMA orquestación
(`prepararLogotipoCon`) 10 veces sobre la misma imagen y exige un solo sha256 de
`comoComparable(resultado)`.

### 5.2 Color: los hilos se toman de la versión con balance neutral, no de la «bonita»

- Hoy **no hay versión «bonita»**: el pipeline produce una sola imagen. El balance (`hecho`
  `balance`, `niveles`, `iluminacion`) se aplica en el pre-análisis con la misma ganancia en los
  tres canales, y todo lo que sigue —incluido el PNG final del que se leen los hilos— sale de
  esa imagen. En ese sentido **se cumple**.
- **No se cumple del todo:** (a) la dominante sólo se quita si el soporte es neutro; sobre tela de
  color no hay balance; (b) `sinReflejo` repinta píxeles antes de leer color; (c) el respaldo de
  `leerHilosDelLogotipo` cae a `imagenes.original` —la foto sin balance— si el final y el
  recorte no dieron áreas; (d) `conTexturaDeBordado` (la vista con puntada) es sólo vista y no se
  usa para hilos: correcto.
- El emparejamiento a claves IRIS está apagado (catálogo sin RGB), así que la regla hoy sólo
  afecta a los tonos leídos, no a claves reales.

## 6. Qué se guarda de cada foto y con qué nombre

| Qué                         | Dónde / nombre                                                                                                                                                                                                                                                                                                                       |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| La foto tal como llegó      | `imagenes.original` (data URL) en `LogotipoPreparado`; viaja como `original` (R13) en el ajuste y como `original` en el paquete.                                                                                                                                                                                                     |
| Recorte / sin fondo / final | `imagenes.recorte`, `imagenes.final` (PNG data URL) en memoria del pedido.                                                                                                                                                                                                                                                           |
| Vector                      | `logo.svg` (mm) en el paquete; `null` + motivo si la compuerta no lo dejó pasar.                                                                                                                                                                                                                                                     |
| Paquete de Diseño           | Carpeta `carpetaDelPaquete`: `<CODIGO>_<CLIENTE>_<TECNICA>_<ancho>x<alto>mm`, con `ARCHIVOS_DEL_PAQUETE` (`logo.svg`, `logo.pdf`, `logo.eps`, `logo-planos.png`, `original`, `transformacion.png`, `ficha-logotipo.json`, `hoja-de-arte.pdf`); sin vector, `logo-escalado-NO-VECTORIAL.png`. El nombre sale de datos, no de la hora. |
| Archivo al ERP              | `nombreDelArchivoDelErp`: `<sucursal>\<clave>.jpg`, 350 px, JPEG 0.92, fondo blanco.                                                                                                                                                                                                                                                 |
| Bitácora                    | `etapas[]` (id, estado, que, detalle, ms) y `preAnalisis.hecho[]`.                                                                                                                                                                                                                                                                   |
| Fotos de calibración        | `evals/logos-de-prueba/entrenamiento-herramienta-logo/fotos/` — **fuera del repo** (`.gitignore`); sólo `verdad.json` se versiona.                                                                                                                                                                                                   |

Desde v2 el identificador estable existe: `logica.huellaDeEntrada` (sha256 de la entrada) junto a
`logica.version` en el resultado.

## 7. Fuera del proceso: la reconstrucción por IA

`reconstruir-logotipo.ts:reconstruirSiHaceFalta` → servidor (`src/server/logotipos/`), proveedor
de imagen externo. Sólo tras `volver-a-tomar`; el resultado vuelve a pasar por
`normalizarImagen` y por **el mismo pipeline**, con leyenda `ETIQUETA_RECONSTRUIDO`. No es parte
de los 15 pasos ni del costo cero.

## 8. Historial de calibración

### Verdad (`evals/logos-de-prueba/entrenamiento-herramienta-logo/verdad.json`, 2026-09-29)

7 fotos reales del negocio, caja anotada a ojo (±3 % del lado mayor), giro esperado. Meta
declarada: de 100 variaciones por foto (WhatsApp, giro ±4°, brillo ±25 %, recorte, reescala,
PNG/WEBP/HEIC), ≥ 99 bien ajustadas.

| Foto | Qué es                       | Dificultad principal                                  |
| ---- | ---------------------------- | ----------------------------------------------------- |
| 01   | Kingston en caja, en la mano | logo chico (36 % del ancho), dedos, reflejo           |
| 02   | Svetia en bolsa de plástico  | blanco sobre verde, brillos, otros textos de la bolsa |
| 03   | Kinenergy bordado en mochila | girado ~75°, puntada real, tela negra                 |
| 04   | Gorila con lentes            | degradados, pelo fino                                 |
| 05   | Venado con luna              | fondo casi del color de la silueta, marca de agua     |
| 06   | Burger King                  | huecos de letras, pan crema sobre blanco              |
| 07   | SUPER COOL!                  | llena la foto, marca de agua repetida                 |

### Rama `origin/wip-entrenamiento-logo` — **NO fusionada**

`git log main..origin/wip-entrenamiento-logo`:

- `63fa3f8` — entrenamiento en curso (NO producción): suavizado de textura, fusión de colores,
  rescates de localización (tela girada, forma cerrada), penalización por nitidez. Rompe
  `reglas-vector-preparar-logotipo` y `reglas-detector-logotipo` y trae lecturas de
  `process.env` de depuración.
- `8800dcc` — estado al 2026-09-30: nitidez en confianza, rescate de forma cerrada, orla tenue,
  Lab con luminosidad a medio peso.

Nada de esto está en `main`; los números de §9 son de `main`.

## 9. Casos que fallan hoy

Corrida del 2026-10-02 sobre `main`, sólo las fotos originales (sin variaciones):
`ENTRENAMIENTO_N=0 npx tsx evals/datos/reglas-vector-entrenamiento.ts` (criterio: IoU ≥ 0.85,
cobertura ≥ 0.97, giro ±8°).

| Foto | Estado | IoU  | Cobertura | Giro (res/ver) | Resultado                      |
| ---- | ------ | ---- | --------- | -------------- | ------------------------------ |
| 01   | listo  | 0.81 | 0.98      | 0 / 0          | FALLA (caja holgada)           |
| 02   | listo  | 0.30 | 0.30      | −2 / 0         | FALLA (otra marca de la bolsa) |
| 03   | listo  | 0.08 | 1.00      | −37 / 75       | FALLA (caja enorme, giro mal)  |
| 04   | listo  | 0.98 | 1.00      | 0 / 0          | ok                             |
| 05   | listo  | 0.98 | 1.00      | 0 / 0          | ok                             |
| 06   | listo  | 0.95 | 1.00      | 0 / 0          | ok                             |
| 07   | listo  | 0.02 | 0.02      | 0 / 0          | FALLA (sólo un pedazo)         |

**4 de 7 fallan, y las 4 salen `listo`**: el sistema no sabe que se equivocó. Ése es el hueco más
grave de v1 (pasos 3, 4 y 6). Las variaciones (meta 99/100) no se corrieron en esta versión.
