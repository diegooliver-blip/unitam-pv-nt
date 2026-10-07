# Especificación técnica del pipeline del logotipo — cada corrida, de la foto al alta

**Fecha:** 2026-10-07 · **Lógica vigente:** `v18` (`src/lib/vector/logica-de-fotos.ts:14`,
`LOGICA_DE_FOTOS_VERSION`) · **Fuente de verdad del proceso:**
`conocimiento/logotipo/10-logica-de-tratamiento-de-fotos.md` (en adelante «doc 10»).

Este documento NO cambia la lógica: describe lo que el código de `main` hace hoy, con cada número
citado a su `archivo:línea`. Si algo dice «no definido en el código», no se encontró constante.
Todas las rutas son relativas a `src/lib/` salvo que se diga otra cosa.

---

## 1. Diagrama de la corrida de punta a punta

```
ARCHIVO (bytes, nombre, MIME)
  │ 1. entrada-de-imagen.ts:normalizarImagen  (formatoPorBytes; HEIC→heic/decodificar-heic-worker.ts;
  │    TIFF utif2; SVG a 2000 px; PDF pág. 1 a 300 DPI; EXIF→derecho)        → PNG sRGB data URL ≤ 4000 px
  ▼
  │ 2. vector/preparar-logotipo.ts:prepararLogotipoCon  (orquestador; en paralelo carga vtracer)
  │    └ entorno.prepararFoto → vector/pre-analisis-navegador.ts (lee a ≤ 2400 px)
  │        ├ vector/detector-logotipo-navegador.ts:esperarDetector → detector-logotipo.ts:detectarLogotipos (red SSDlite ONNX)
  │        └ vector/localizar-logotipo.ts:localizarYPreAnalizar
  │             ├ pre-analisis.ts:preAnalizar → analizar  (diagnóstico a 512 px, soporte, homografía,
  │             │    giro, luz/dominante, ruido, recorte con guarda)                  [pasos 2,5,6,10,11]
  │             ├ compuertaHayLogo · elEntero · alMedioSalto · enLaTrama · conLaCajaDelArte  [pasos 3,4]
  │             └ rescate-por-anillo.ts:rescatarPorElAnillo · rescate-forma-cerrada.ts:cajaALaTinta
  ▼                                                     → FotoPreparada {preAnalisis, deteccion, logica}
  │ 3. vector/pipeline-logotipo.ts:etapasDelPipeline (generador, 6 etapas)
  │    pre-analisis → identificar → [¿volver-a-tomar? → FIN sin arte]
  │    → normalizarLuz (v18) → recortar
  │    → quitar-fondo: contraformas.ts:separarDelFondoRobusto → (recorte a la tinta si ≥ 3 MP)
  │         → compilar.ts:sinHalo → sin-reflejo.ts:sinRayaDeLaOrilla
  │         → contraformas.ts:sinEmpaqueEnElMarco → sin-reflejo.ts:sinReflejo
  │    → centrar: ajuste-al-contorno.ts:ajustarAlContorno (margen 4 %, sin motas 1–2 px)
  │    → [sin tinta → volver-a-tomar «sin-tinta»] [sinLogotipoQueTrazar → «logo-no-encontrado»]
  │    → vectorizar: compilar.ts:compilarVector → supermuestreo.ts → trazar.ts (vtracer | imagetracerjs)
  │         → post-proceso.ts:postProcesar → bordabilidad.ts → medida.ts:medidaDelVector
  ▼
  │ 4. compuerta-fidelidad.ts:medirFidelidad  (sólo «fiel» se ofrece; preparar-logotipo.ts:300)
  │ 5. vista con puntada (entorno.conPuntada)
  ▼                                                     → LogotipoPreparado {imagenes, fidelidad, logica, medicion}
  │ 6. preparar-logotipo.ts:ajustarParaElErpDesde → logo-imagen.ts:ajustarLogotipo
  │      (lienzo 350 px, aro, clave de tamaño, contorno logo-trazo.ts:contornoDe ≤ 30 vértices, XML)
  │ 7. preparar-logotipo.ts:leerHilosDelLogotipo → leer-colores.ts:leerColoresDelArte
  │      → hilos-mapa.ts:agruparEnClusters → sugerirHilos → hilosParaElNt
  │    (orquestado por correr-trabajo.ts:ajustarYLeer / correrTrabajo; fila en trabajos-de-logo.ts)
  ▼
  │ 8. formato-para-el-erp.ts:aArchivoDelErp  (JPEG 350 px, q 0.92, aplanado sobre #FFFFFF)
  │ 9. imagen-al-nt.ts:arteAlNtDe  (elección de la imagen que viaja)
  ▼
 ALTA en el NT (contrato: conocimiento/negocio/contrato-logotipo-nt.md) · PDF · paquete de Diseño

 RAMA FUERA DEL PROCESO (sólo tras «volver-a-tomar» y con «Usar este» del cliente):
   vector/reconstruir-logotipo.ts:reconstruirSiHaceFalta → src/server/logotipos/reconstruir*.ts
   → compuerta reconstruccion-fidelidad.ts:medirReconstruccion → normalizarImagen → MISMO pipeline
```

Las seis etapas que emite el generador (`pipeline-logotipo.ts:39`, `IdEtapa`) agrupan los 15 pasos
lógicos del doc 10 §3: `pre-analisis` = 1, 2, 5, 6, 11 · `identificar` = 3, 4 · `recortar` = 7 ·
`quitar-fondo` = 9, 10 · `centrar` = 12 · `vectorizar` = 13 y 15. Los pasos 8 (contorno) y 14
(hilos) corren después, en `ajustarParaElErpDesde` y `leerHilosDelLogotipo`. Además
`preparar-logotipo.ts` agrega la etapa `bordar` (vista con puntada, `:330-346`).

---

## 2. Fichas por etapa

Formato de cada ficha: **Objetivo · Entra → Sale · Parámetros (valor, archivo:línea) ·
Ramas · Tiempo · Fallas conocidas · Qué se registra.**

### 2.1 Entrada y normalización (`recibir-normalizar`)

- **Objetivo:** cualquier archivo → una imagen decodificable, derecha y acotada.
- **Entra → Sale:** bytes + nombre + MIME → PNG sRGB data URL con alfa, lado mayor ≤ 4000 px,
  orientado por EXIF, más `avisos`.
- **Parámetros:** `MAX_BYTES_DE_ENTRADA` = 25 MB (`entrada-de-imagen.ts:49`) · `LADO_MAXIMO` =
  4000 px (`:53`) · `LADO_DEL_SVG` = 2000 px (`:57`) · `DPI_DEL_PDF` = 300 (`:60`). Formatos
  admitidos: `formato-para-el-erp.ts:61` (`FORMATOS_QUE_ENTRAN`), `:82` (extensiones),
  `:108` (`FORMATOS_QUE_VIAJAN` = png, jpeg, webp).
- **Ramas:** el formato se decide por los primeros bytes (`formatoPorBytes`), no por nombre ni
  MIME. HEIC → worker `heic/decodificar-heic-worker.ts` (libheif). PDF → sólo página 1, con aviso.
  Si no se puede leer → `ImagenQueNoEntra` + `motivoNoSePudoLeer` (`formato-para-el-erp.ts:128`)
  y no sigue. Un `data:application/pdf` que llegue a `prepararFoto` sin pasar por aquí se
  rechaza con `MOTIVO_PDF` (`preparar-logotipo.ts:231`).
- **Tiempo:** no medido por separado en el banco.
- **Fallas conocidas:** PDF multipágina sin elegir página; varias fotos del mismo logo no se
  combinan (doc 10 §2).
- **Registro:** `avisos` («venía en HEIC», «primera página del PDF»).
- **Determinismo:** el reescalado lo hace el navegador (`drawImage`, `imageSmoothingQuality =
  "high"`): «mismo resultado» sólo se promete en el mismo navegador (doc 10 §5.1.4).

### 2.2 Diagnóstico / pre-análisis (`diagnostico`, `geometria`, `bordes`, `luz-color`)

- **Objetivo:** medir la foto, decidir si alcanza, enderezar, recortar con guarda y emparejar luz.
- **Entra → Sale:** RGBA leída a lado mayor ≤ `LADO_MAXIMO_DE_ENTRADA` = 2400
  (`pre-analisis-navegador.ts:39`) → `PreAnalisis` {`diagnostico`, `veredicto` `apta |
  con-reservas | volver-a-tomar`, `problemas[]`, `imagen` recortada/enderezada ≤
  `LADO_MAXIMO_DE_SALIDA` = 2400 (`pre-analisis.ts:192`), `hecho[]`, `aplicado`, `intacto`}.
- **Parámetros:** análisis a `LADO_DE_ANALISIS` = 512 (`pre-analisis.ts:164`). Arte digital
  plano, no se toca: `COLORES_DE_ARTE_PLANO` = 16 (`:169`), `COBERTURA_DE_ARTE_PLANO` = 0.95
  (`:170`), `SIGMA_DE_ARCHIVO_DIGITAL` = 1.2 (`:172`). Alfa: `PARTE_CON_ALFA_DEL_ARTE` = 0.02
  (`:269`). Logo: `LADO_MINIMO_DEL_LOGO_PX` = 90 (`:199`), `LADO_JUSTO_DEL_LOGO_PX` = 300
  (`:201`). Nitidez: `SIGMA_BORDE_SUAVE` = 1.15 (`:203`), `SIGMA_BORDE_BORROSO` = 2.5 (`:211`).
  Luz: `P98_SIN_SENAL` = 18 (`:213`), `P98_PARA_ACLARAR` = 70 (`:219`), `ILUMINACION_PAREJA` =
  1.12 (`:227`). Recorte: `MARGEN_DEL_RECORTE` = 0.08 (`:225`), `GUARDA_DEL_RECORTE` = 0.04
  (`:247`). Geometría: `FOCAL_DE_CELULAR` = 1.05 × lado mayor (`:1444`).
  `CONFIANZA_PARA_APLICAR` = 0.35 (`:229`).
- **Veredicto (`pre-analisis.ts:2815-2890`):** confianza multiplicativa: ×0.3 por cada problema
  de logo muy chico / borrosa / muy oscura (`:2822`, `:2830`, `:2844`), ×0.3 si `reflejo` > 0.12
  (`:2849-2851`), ×0.4 si quemada (> 0.3 de la caja quemada, `:2859-2861`). `volver-a-tomar` si
  hay un problema de severidad alta o confianza < 0.35 (`:2886-2888`).
- **Ramas:** arte plano o con alfa → `intacto` (no se toca). Luz/dominante se aplican AQUÍ, antes
  del recorte (no después, como sugiere el orden lógico). Dominante sólo si el soporte es neutro.
  Sin CLAHE (misma ganancia en los tres canales).
- **Tiempo:** no hay tiempo por etapa en los resultados versionados (ver §4.3).
- **Fallas conocidas:** (a) tela oscura con texto claro: la tinta clara se pierde en «niveles»
  (p90 = tela gris, ganancia ×1.5–1.9 funde las letras; bitácora 2026-10-06, I10, corrección
  `TINTA_CLARA_SOBRE_EL_SOPORTE` sólo en rama, NO en `main`); (b) no gira 90°/180° a propósito
  (foto 03: −37° contra 75°); (c) el ×0.3 multiplicativo produce 18 falsos «volver a tomar» con
  caja buena (`docs/investigacion-logotipo/05`, causa D).
- **Registro:** `PreAnalisis.hecho[]` (ids `giro`, `perspectiva`, `balance`, `niveles`,
  `iluminacion`, `ruido`, `ampliado`), `problemas[]` con su `volverATomar`, `resumen`.

### 2.3 Detección y localización (`hay-logo`, `delimitar`)

- **Objetivo:** ¿hay logotipo? y su caja exacta. La red sólo confirma o rescata; el clásico decide.
- **Entra → Sale:** foto + cajas de la red (o `null` + `MotivoSinRed`) → `diagnostico.logo.caja`
  (px de la foto) y `cajaNormalizada` 0..1 (`pipeline-logotipo.ts:84`).
- **Parámetros (red, `detector-logotipo.ts`):** `SCORE_MINIMO_DE_PROPUESTA` = 0.05 (`:90`),
  `IOU_DE_SUPRESION` = 0.45 (`:94`), `SCORE_PARA_GUIAR` = 0.3 (`:103`). Esperas
  (`detector-logotipo-navegador.ts`): `ESPERA_DE_CARGA_MS` = 180 000 (`:43`),
  `ESPERA_DE_INFERENCIA_MS` = 60 000 (`:46`) — son umbral de «colgado», no esperas.
- **Parámetros (`localizar-logotipo.ts`):** `SCORE_PARA_RESCATAR` = 0.6 (`:69`),
  `CONFIANZA_PARA_RESCATAR` = 0.6 (`:70`), `PARTE_DE_UNA_MANCHA` = 0.05 (`:90`),
  `SCORE_DE_LA_MANCHA` = 0.5 (`:91`), `SCORE_EN_LA_TRAMA` = 0.25 (`:627`), `IOU_DE_LA_TRAMA` =
  0.5 (`:628`), compuerta «¿hay logo?»: `PARTE_DE_LA_FOTO_PARA_LISA` = 0.05 (`:687`),
  `RANGO_MINIMO_DE_LUZ` = 24 (`:689`), `ALTO_DE_RENGLON_CHICO` = 0.04 (`:690`),
  `ALARGAMIENTO_DE_RENGLON` = 3.5 (`:691`); `RUIDO_QUE_ENGANA_EN_LO_OSCURO` = 1.5 (`:782`).
  Caja a la tinta: `AIRE_DE_LA_TINTA` = 0.02 por eje (`rescate-forma-cerrada.ts:97`), piso 2 px;
  soporte: `LLENADO_DEL_SOPORTE` = 0.9 (`rescate-forma-cerrada.ts:44`), giro ±20°.
- **Ramas:** clásico por conexión → ventana con aire alrededor de la red → rescate por contraste
  → rescate por anillo (texturas) → `enLaTrama` (grano σ > 1.5 sin acuerdo con la red: ancla la
  red y recorta la tinta de color distinto a la tela). `elEntero` (v11) si el clásico es una
  mancha < 0.05 de la red con score ≥ 0.5 e IoU ≥ 0.6. `alMedioSalto` (v12) si el logo < 90 px.
  Arte `intacto` → la red no lo reabre; la caja es la envolvente del alfa ≥ 128 o el lienzo.
  Si la red no carga → ruta `clasico:<motivo>`, declarada.
- **Tiempo:** los 7 casos > 15 s del banco son todos prenda bordada (`var-03`) con noche/reflejo;
  sospecha sin medir: `enLaTrama` + `rescate-por-anillo` + bilateral (doc 05 §3).
- **Fallas conocidas:** **el modo de falla más grave**: caja equivocada que sale `listo` en
  silencio (54 de 330 casos, doc 05 causa C; fotos 02, 03, 07 del negocio). Varias marcas: toma
  una (02 escoge otro texto de la bolsa). Tela oscura: «caja corta» / unión del rescate que toma
  la pared (iteración F rechazada, bitácora 2026-10-05). La compuerta no distingue textura de tela
  (rango 40–48) de un bordado de noche.
- **Registro:** `deteccion.resumen` (línea que ve la colaboradora), `deteccion.motivo`,
  `logica.ruta` (`red` | `clasico:<motivo>`), `medicion.detector` (msCarga, msInferencia).

### 2.4 Recorte y luz (`extraer`)

- **Objetivo:** entregar el recorte enderezado contra el que mide todo lo demás.
- **Entra → Sale:** `preAnalisis.imagen` → `LogotipoEnPixeles.recorte` (RGBA, luz normalizada).
- **Parámetros (`pipeline-logotipo.ts`):** `normalizarLuz` (`:593`) sólo si subexpuesta (p99 <
  `ALTO_DE_UNA_FOTO_OSCURA` = 150, `:569`) o lavada (p1 ≥ `BAJO_DE_UNA_FOTO_LAVADA` = 100, `:572`;
  rango < `RANGO_DE_UNA_FOTO_LAVADA` = 120, `:574`; croma p99 < `CROMA_DE_UNA_FOTO_LAVADA` = 80,
  `:577`); rango < `RANGO_MINIMO_PARA_ESTIRAR` = 12 (`:579`) no se toca. No corre con alfa, sin
  caja o con logo < 90 px (`:307-312`).
- **Ramas:** `veredicto = volver-a-tomar` → las 4 etapas siguientes salen `no-corrio` y **no se
  entrega ningún arte**, aunque la caja se haya ubicado (`pipeline-logotipo.ts:277-298`).
- **Registro:** `etapas[]` con `que` ≤ `LARGO_MAXIMO_DE_QUE` = 70 caracteres (`:55`) y `detalle`
  (p1–p99 de la luz).

### 2.5 Separar fondo y limpieza (`quitar-fondo`, `limpieza-resolucion`)

- **Objetivo:** máscara de tinta sin fondo, sin halo, sin raya, sin empaque y sin reflejo, sin
  tocar los claros de diseño.
- **Entra → Sale:** recorte RGBA → máscara booleana + PNG con fondo transparente
  (`conFondoTransparente`, `:96`).
- **Orden exacto (`pipeline-logotipo.ts:347-384`):** `separarDelFondoRobusto` → recorte a la
  tinta si el lienzo ≥ `AREA_MINIMA_PARA_RECORTAR_ANTES` = 3 000 000 px (`:655`) y la caja con
  aire (`AIRE_ANTES_DE_LIMPIAR` = 0.1, `:658`) ≤ `PARTE_PARA_RECORTAR_ANTES` = 0.5 (`:650`) →
  `sinHalo` → `sinRayaDeLaOrilla` → `sinEmpaqueEnElMarco` → `sinReflejo`.
- **Parámetros:** `RUIDO_TOLERABLE` = 6 (`contraformas.ts:476`), `ISLA_MAXIMA` = 0.05 (`:668`),
  `RADIO_DEL_BRILLO` = 4 (`:760`), `LARGO_DEL_BRILLO` = 0.08 (`:766`), `DELTA_E_DEL_EMPAQUE` = 20
  (`:771`), `SALTO_DURO` = 200 (`:81`), `FILO_DURO_MAXIMO` = 0.5 (`:83`);
  `PROFUNDIDAD_DEL_HALO` = 3 (`compilar.ts:84`), `PARECIDO_AL_FONDO` = 55 (`compilar.ts:86`).
- **Ramas:** alfa existente → `metodo: "alfa"`, no se limpia. `quitarFondo = false` (decisión de
  una persona) → se conserva el fondo. Raya/empaque/reflejo sólo si se separó un fondo real.
- **Tiempo:** **la etapa más lenta**: p95 22 s en las primeras 15 del banco I1 (bitácora
  2026-10-06); logo en esquina de 4000 px 44 s → 6 s con v18 (doc 10, v18).
- **Fallas conocidas:** **blancos internos** (pan de Burger King, foto 06): huecos de más o de
  menos; iteración «blancos internos» rechazada (máscara 55.6 → 22.2 %). **Reflejos** en papel
  brillante (01): v15 saca la bahía sólo si su filo es suave. **Tela oscura**: anillo de 1–2 px
  de tela y ojos de letra sin abrir (IoU máscara media 0.733). **Empaque**: v17 lo saca; 02(d)
  pierde un hilo. Acoplamiento: 3 de 4 correcciones v17/v18 chocan entre `sinHalo`,
  `sinIslasDeFondo` y `sinEmpaqueEnElMarco` (doc 05 §2). Marcas de agua no se quitan.
- **Registro:** `etapas[quitar-fondo].ms`, `detalle`, `desde` (caja de limpieza en v18).

### 2.6 Centrar y limpiar motas (`centrar-dimensionar`, parte 1)

- **Entra → Sale:** recorte + máscara → `alContorno` {imagen con margen parejo, `margenPx`,
  `fragmentosQuitados`, `cajaEnEntrada`}.
- **Parámetros:** `MARGEN_PAREJO` = 0.04 (`ajuste-al-contorno.ts:33`), `MARGEN_MINIMO_PX` = 4
  (`:35`), `PIXELES_DE_RUIDO` = 2 (`:37`).
- **Ramas:** sin tinta → `volver-a-tomar` / `sin-tinta` (`pipeline-logotipo.ts:449-472`).
  `sinLogotipoQueTrazar` (`:719`; `TINTA_DE_TODO_EL_LIENZO` = 0.98 `:706`,
  `CAJA_QUE_EXPLICA_EL_LIENZO` = 0.5 `:709`, `TINTA_FUERA_DE_LA_CAJA` = 4 `:712`) →
  `logo-no-encontrado`, no se traza.

### 2.7 Colores / paleta y vector (`formatos`, opcional)

- **Objetivo:** SVG a tamaño real en mm con k colores. **Desde el 2026-10-04 el vector NO es el
  producto** (decisión de Diego): el producto es el recorte limpio; el vector sólo se ofrece si
  pasa la compuerta como «fiel».
- **Entra → Sale:** `alContorno.imagen` + `fondoReal` (color del fondo quitado, medido antes del
  recorte) → `Compilado` {resultado {svg, capas, anchoMm, altoMm}, motor, bordabilidad, mascara}.
- **Parámetros:** `K_MINIMO` = 2, `K_MAXIMO` = 8 (`trazar.ts:102-103`), `GANANCIA_MINIMA_DEL_CODO`
  = 0.03 (`:110`), `DELTA_E_GRUPO_DEL_CODO` = `DELTA_E_MISMO_HILO` = 10 CIE76 (`trazar.ts:120`,
  `hilos-mapa.ts:59`); supermuestreo `LADO_OBJETIVO` = 960, `FACTOR_MAXIMO` = 4
  (`supermuestreo.ts:32-33`), `TINTA_COMO_EL_FONDO` = 60 (`:51`), `LADO_GRANDE` = 640 (`:55`);
  post-proceso `AREA_DE_MOTA_MM2` = 0.2 (`post-proceso.ts:40`), `TOLERANCIA_RDP_MM` = 0.15
  (`:53`, mínima 0.1 `:54`), `META_DE_NODOS` = 300 (`:60`).
- **vtracer:** `PARAMETROS_VTRACER` (`trazar-vtracer.ts:82`): cutout, spline, filterSpeckle 0,
  colorPrecision 8, cornerThreshold 60, lengthThreshold 4, spliceThreshold 45, pathPrecision 3;
  versión `1.0.0-alpha.4` (`vtracer-motor.ts:31`). Orden interno: `elegirK` (`trazar.ts:314`) →
  `aplanarAPaleta` (`:543`) → `trazarConVtracer` → `medidaDelVector` → `limpiarRuido`
  (`post-proceso.ts:405`) → `postProcesar` (`:480`) → `bordabilidadDelTrazo` (`bordabilidad.ts:863`).
- **Ramas:** vtracer WASM; si no carga → imagetracerjs, declarado en `motor`,
  `motivoDelRespaldo` y en la línea de mostrador (`pipeline-logotipo.ts:533-545`). Si el trazo
  falla → `sin-vector`: el PNG viaja marcado.
- **Fallas conocidas:** nº de colores mal con caja buena = 62 casos (causa E, doc 05); 38 son
  variantes de fotos de pantalla 04–06. Reducción perceptual I6 rechazada (papel −4.7 pp).
- **Registro:** `compilado.motivo`, `motor`, `logica.ruta` `+<motor>`.

### 2.8 Compuerta de fidelidad del vector (`compuerta-fidelidad`)

- **Entra → Sale:** SVG rasterizado y recorte, ambos ceñidos a la tinta (`alaTinta`,
  `preparar-logotipo.ts:175`, `:289`) → `fiel | revisar | descartado` + motivo.
- **Parámetros:** `UMBRAL_IOU_POR_COLOR` = 0.9, `UMBRAL_PERCEPTUAL` = 0.9
  (`arte-vectorial.ts:114-115`), `MARGEN_DE_DESCARTE` = 0.15 (`compuerta-fidelidad.ts:48`),
  `AREA_MINIMA_PARA_EXIGIR` = 0.005 (`:54`), `LADO_DEL_BLOQUE` = 8 (`:245`),
  `ORILLA_P95_MAXIMA` = {0.006, piso 3 px} (`:478`), `ORILLA_MEDIA_MAXIMA` = {0.003, piso 1.5 px}
  (`:477`), `UMBRAL_HUECOS` = 1 (`:481`), `HUECOS_PARA_DESCARTAR` = 0.5 (`:483`),
  `AREA_MINIMA_DEL_HUECO` = 0.0004 (`:487`), vector trivial `LLENADO_DEL_RECTANGULO_TRIVIAL` = 0.97
  (`:693`), `TINTA_MINIMA_DEL_VECTOR` = 0.001 (`:695`).
- **Ramas:** **sólo «fiel» se ofrece** (`preparar-logotipo.ts:300`). Si no se pudo medir → no se
  ofrece. Sin OCR (`MOTIVO_OCR_PENDIENTE`, `:56`).
- **Fallas conocidas:** 106–107 vectores ofrecidos no fieles contra la verdad del banco (v17/v18).
- **Registro:** `fidelidad` en `LogotipoPreparado`; la etapa `vectorizar` se cierra en `fallo` con
  el motivo, y eso viaja al PDF (`preparar-logotipo.ts:310-321`).

### 2.9 Bordabilidad

- **Objetivo:** semáforo de qué tan bordable es el arte a la medida pedida (sólo sugiere; no cambia
  el recorte). Llamado desde `compilarVector`; viaja en `Compilado.bordabilidad`.
- **Parámetros (`vector/bordabilidad.ts`, estado `ESTADO_DE_LOS_UMBRALES` = «externo, por
  confirmar con Bordados», `:41`):** `TRAZO_ROJO_MM` = 1.0 (`:45`), `TRAZO_SANO_MM` = 1.5 (`:47`),
  `SATIN_MAXIMO_MM` = 10 (`:50`), `SEPARACION_ROJA_MM` = 0.5 (`:54`), `OJO_ROJO_MM` = 0.8 (`:56`),
  `HUECO_SANO_MM` = 1.0 (`:58`), `COSTURA_DE_CAPAS_MM` = 0.15 (`:61`), `HILOS_BLOQUEAN` =
  `MAX_HILOS` = 12 (`:76`; `AccionesLogotipos.cs:46`), `HILOS_AVISO` = 8 (`:78`),
  `PX_POR_MM_JUZGABLE` = 4 (`:84`), `DELTA_E_NO_PLANO` = 8 (`:88`), `FRACCION_DEGRADADO` = 0.08
  (`:90`), `FRACCION_FOTO` = 0.35 (`:92`), `PX_POR_MM_DE_MEDIDA` = 10 (`:96`),
  `LADO_MAXIMO_DE_MEDIDA` = 1000 (`:97`). Altura de letra (hilo 40: rojo < 4, ámbar < 7 mm; hilo
  60: rojo < 3 mm) según bitácora I3.
- **Tiempo:** ~150–200 ms por logo (bitácora 2026-10-06, I3).

### 2.10 Medida (`centrar-dimensionar`, parte 2)

- `medida.ts:medidaDelVector` encaja en el lienzo de la posición; sin tope capturado usa
  `LIENZO_POR_OMISION` = 80 × 76 mm (tamaño «chico» del catálogo, `medida.ts:34`) y lo declara
  (`MOTIVO_LIENZO_POR_OMISION`, `:39`). En el ajuste del ERP (`ajustarParaElErpDesde`,
  `soloElArte: true`, `preparar-logotipo.ts:438`) **la medida la decide el estudio** (posición ×
  talla × tamaño), no esta corrida. Lienzo de medida del ERP: `LADO_DEL_ERP` = 350
  (`logo-imagen.ts:175`; `UscManualMedidas.cs:202`).

### 2.11 Contorno por puntos (`recorte-por-puntos`)

- `logo-trazo.ts:contornoDe` → `contornoParaElErp` → XML. `MAX_VERTICES` = 30
  (`logo-trazo.ts:413`, decisión nuestra, pendiente de confirmar en el ERP). Cuerdas empujadas
  afuera (v14): nunca corta tinta ni agranda la caja. Sin vértices no hay alta.

### 2.12 Hilos (`hilos`)

- **Entra → Sale:** PNG final (si no da áreas: recorte, luego original —
  `preparar-logotipo.ts:454`) → `MapaDeHilos` → `hilosParaElNt` (`hilos-mapa.ts:846`).
- **Parámetros:** `RADIO_DE_BORDE` = 2 (`leer-colores.ts:90`), `DELTA_E_MISMO_HILO` = 10
  (`hilos-mapa.ts:59`), `MINIMO_DEL_DIBUJO` = 0.02 (`:67`), `DELTA_E_ES_FONDO` = 22 (`:105`),
  `DELTA_E_MEZCLA` = 3 (`:146`), `DELTA_E_OTRO_HILO_DEL_LOGO` = 20 ΔE00 enlace completo (`:242`),
  `DELTA_E_OTRO_COLOR` = 10 ΔE00 (`:415`), `PORCION_MINIMA_PARA_REVISAR` = 0.05 (`:873`).
  Máximo 12 hilos, mínimo 1, sin repetir (contrato NT, `Spu_SolLogInsertaHilos`).
- **Fallas conocidas:** el catálogo IRIS (301 filas) no trae RGB: la sugerencia sale de un
  catálogo de prueba, marcado (`MOTIVO_CATALOGO_DEMO`). El respaldo a `imagenes.original` lee la
  foto sin balance.

### 2.13 Formato para el NT y elección de imagen

- `formato-para-el-erp.ts:aArchivoDelErp` (`:287`): `LADO_DEL_ARCHIVO_DEL_ERP` = 350 (`:196`,
  `UscManualMedidas.cs:202`), `MIME_DEL_ERP` = image/jpeg (`:199`, `AccionesLogotipos.cs:742`),
  `CALIDAD_JPEG` = 0.92 (`:207`, **decisión nuestra**), `FONDO_AL_APLANAR` = #FFFFFF (`:215`,
  **decisión nuestra**). `medidaParaElErp` (`:238`) nunca amplía y trunca como el ERP.
  Nombre: `nombreDelArchivoDelErp` (`:259`) = `<sucursal>\<clave>.jpg`.
- `imagen-al-nt.ts:arteAlNtDe` (`:32`) elige qué imagen viaja; `MOTIVO_SIN_PUNTADA` (`:29`).
- **Fila de trabajo:** `trabajos-de-logo.ts` (`nuevoTrabajo :123`, `cuantasCaben :137`,
  `reducirTrabajos :158`) y `correr-trabajo.ts` (`ajustarYLeer :33`, `correrTrabajo :51`).
  Tope de 3 imágenes por logotipo (`trabajos-de-logo.ts:28`); la fila corre de uno en uno
  (`siguienteEnFila :218`). `correrTrabajo`: `prepararLogotipo` → si «volver-a-tomar»,
  `reconstruirEnElNavegador` (`:82`) → si no, `ajustarYLeer` (`:111`). Sin tiempo límite propio;
  el alta al NT corta a 20 000 ms (`alta-nt/puerto.ts:115`). El JPG del alta lo arma
  `alta-nt/imagen.ts:33` con `aArchivoDelErp`.

### 2.14 Rama fuera del proceso: reconstrucción por IA

- **Cuándo:** sólo si `estado = volver-a-tomar` (`reconstruir-logotipo.ts:111`) y con «Usar este»
  del cliente. Servidor `src/server/logotipos/reconstruir-servicio.ts`, modelo por omisión
  `MODELO_GEMINI_POR_OMISION` (`:198`); proveedor externo, no determinista, con costo.
- **Compuerta de fidelidad (`reconstruccion-fidelidad.ts:44`, `UMBRALES_DE_RECONSTRUCCION`):**
  `proporcionMinima` 0.8 · `iouMinimo` 0.62 · `bordesMinimo` 0.6 · `paletaMaximaDeltaE` 25 (ΔE2000)
  · `tintaMinima` 0.004, medidos a `LADO_DE_MEDIDA` = 128 (`:40`). Todos **PENDIENTES DE CALIBRAR
  con reconstrucciones reales** (el código lo dice). Orden: compuerta → `normalizarImagen` → mismo
  pipeline; si éste tampoco acepta → rechazada (`:141-148`).
- **Envío y servidor:** `LADO_A_ENVIAR` = 1536 px (`reconstruir-en-el-navegador.ts:16`), JPEG
  0.9 → 0.8 → 0.65 hasta 4 000 000 de data URL (`relay-logo.ts:99`). Proveedor `IMAGEN_IA_PROVEEDOR`
  = «apagado» por omisión (`src/lib/entorno-servidor.ts:81`); tiempo límite 90 000 ms por intento
  (`reconstruir-servicio.ts:236`, acotable 5 000–280 000 en `entorno-servidor.ts:95`); máximo 2
  intentos sólo ante 5xx/429 con 1 000 ms de espera (`:537-571`); 6 por minuto
  (`src/server/plataforma/limites.ts:168`).
- **Registro:** `procedencia` {proveedor, modelo, marcaDeAgua, sha256 original y reconstruida,
  fidelidad, motivo, fecha}; leyenda `ETIQUETA_RECONSTRUIDO` (`:30`), `NOTA_DE_RECHAZO` (`:34`);
  en servidor una línea JSON por `console.log` (requestId, modelo, ms, resultado, intentos, costo
  estimado), nunca la imagen ni la llave (`reconstruir-servicio.ts:483`).

### 2.15 Segmentador IA (sin cablear)

- `segmentador-ia.ts`: `MODELO_SEGMENTADOR` = efficientsam-ti (`:30`), `LADO_MAXIMO_SEGMENTADOR` =
  1024 (`:33`). **Descartado** (bitácora I5): IoU máscara 0.65 vs 0.90 del pipeline, ~1.9 s/foto.
  No participa en ninguna corrida.

---

## 3. Contratos de salida

| Destino | Qué viaja | Fuente |
| --- | --- | --- |
| **NT, archivo crudo** | JPG opaco, lado mayor 350 px, q 0.92, aplanado sobre blanco, `{cve_sucursal}\{cve_logo}.jpg`, **sólo JPG** | `formato-para-el-erp.ts:196-215`; `AccionesLogotipos.cs:155-202, :742` |
| **NT, alta** | 25 parámetros de `Spu_SolLogInsertaNvoLog` (ancho/alto en cm, `num_hilos` = conteo, `xmlContorno`, `cvetamano`…); hilos `<Hilos><Hilo ClaveHilo NumeroHilo/></Hilos>` 1–12 | `contrato-logotipo-nt.md` §2 |
| **Atomicidad** | La imagen confirma la transacción: commit sólo si el POST de la imagen respondió OK | `AccionesLogotipos.cs:2079-2086` |
| **Arte digitalizado del ERP (medido, 210 PNG)** | PNG con alfa (100 %), mediana 1 440 × 732 px, máx 8 787 × 7 638, 58.1 % transparente, mediana 9 100 colores (textura de puntada), 81.4 % recortado al pixel (tolerancia 1 px), 18.6 % con lienzo de aro sin recortar | `07-formato-del-arte.md` §2 |
| **PDF del pedido** | `etapas[]` (id, estado, que, detalle, ms), incluida la etapa `vectorizar` cerrada en fallo si no fue fiel | `preparar-logotipo.ts:311-321` |
| **Paquete de Diseño** | `<CODIGO>_<CLIENTE>_<TECNICA>_<ancho>x<alto>mm`: `logo.svg` (sólo si fiel), `logo.pdf`, `logo.eps` (no se genera, `MOTIVO_SIN_EPS`), `logo-planos.png`, `original`, `transformacion.png`, `ficha-logotipo.json`, `hoja-de-arte.pdf`; sin vector `logo-escalado-NO-VECTORIAL.png` | doc 10 §6; `paquete-arte/derivados.ts:generarDerivados` |
| **Plan / sello** | `logica` {version, huellaDeEntrada sha256, ruta}; `medicion` {msTotal, dolares 0} | `preparar-logotipo.ts:360-370` |

---

## 4. Métricas de calidad y metas vigentes

### 4.1 Metas (`evals/laboratorio/metas.ts`)

| Métrica | Meta | Línea |
| --- | --- | --- |
| ¿hay logo? correcto | ≥ 97 % | `:4` |
| Logos inventados en sin-logo | 0 | `:6` |
| IoU de caja (acierto ≥ 0.85) | ≥ 95 % de los casos | `:8`, `:11` |
| IoU de detección (caja «tocó» el logo) | 0.5 | `:10` |
| IoU de máscara (acierto ≥ 0.9) | ≥ 90 % | `:13-14` |
| Nº de colores igual a la referencia | ≥ 90 % | `:16` |
| Determinismo (dos corridas, mismo sha256) | 100 % | `:18` |
| p95 de tiempo por caso | ≤ 20 000 ms | `:20` |
| Texto (OCR) | **hueco declarado**, null | `:24` |
| Silueta del vector vs verdad | IoU ≥ 0.9 | `:30` |
| Orilla p95 en tolerancia / huecos exactos / nodos ≤ 300 | ≥ 90 % cada uno | `:32-37` |
| Vector ofrecido no fiel / fiel sin logo | 0 / 0 | `:39-41` |
| **Precisión de «listo»** | ≥ 90 %, caída tolerada 0 pp | `:69`, `:71` |
| Colores «a un hilo» | ΔE00 ≤ 20, ±1 capa | `:74`, `:76` |
| Juez: caída global / por grupo / subida p95 | 1 pp / 3 pp / +20 % | `:47`, `:51`, `:53` |

### 4.2 Cómo se miden

Banco sintético + variantes (`evals/laboratorio/banco.json`, 330 casos) con
`correr-banco.ts`; métricas en `metricas.ts`, juez contra la base en `juez.ts`, regresión en
`regresion.ts`. El vector se mide contra la forma verdadera (no contra el raster limpio) con
`medirVectorEntregado`. Splits: calibración / validación (7 fotos) / validacion-variantes (140).
Latencia: sólo se compara con la misma carga de máquina (corrida controlada, bitácora 2026-10-02).

### 4.3 Estado medido (base `base-i1`, 330 casos, main 0aec0fb; bitácora 2026-10-06)

Precisión de «listo» **58.7 %** (meta 90) · útil para bordar 20.7 % · hayLogo 76.1 % (97) ·
caja 65.7 % (95) · nColores 39.4 % (90) · colores exacto 37.9 % / a un hilo 53.8 % · p95 18.9 s
(20) · determinismo 100 %. Tiempo (cand-v17, doc 05): mediana 1.3 s, p90 5.9 s, p95 10.1 s, máx
31.9 s; IoU de máscara 51.1 %, silueta del vector 36.7 %, orilla y huecos 3.3 %, ofrecido no fiel
106 (`evals/laboratorio/resultados/cand-v17.md`). **No hay tiempos por etapa versionados** en `evals/laboratorio/resultados/` (sólo `ms`
por caso); el dato «quitar-fondo p95 22 s» es de 15 casos.

---

## 5. Huecos y contradicciones código ↔ doc 10 (citados, no resueltos)

1. **Formato del arte al NT.** El pipeline entrega JPG 350 px aplanado (`formato-para-el-erp.ts:196-215`);
   el arte real medido es PNG con alfa, mediana 1 440 px (`07-formato-del-arte.md` §2). El doc 07 §3
   lo explica como dos archivos distintos (crudo de mostrador vs muestra digitalizada); el doc 10 §3.13
   lo declara «contradicción abierta». Calidad 0.92 y fondo blanco son decisiones nuestras.
2. **«Volver a tomar» descarta el arte** aunque el logo se haya ubicado (`pipeline-logotipo.ts:277-298`);
   55 de 65 casos lo ubicaron, 18 con caja buena (doc 05). I8 espera visto bueno de Diego.
3. **«Listo» silencioso con caja equivocada:** el doc 10 §3.4 declara que FALTA la señal; el código
   no la tiene (I2 rechazada). Es lo que hunde la precisión de «listo» a 58.7 %.
4. **Dos ΔE con el mismo nombre de umbral:** `DELTA_E_MISMO_HILO` = 10 es CIE76
   (`hilos-mapa.ts:59`, usado por `trazar.ts:120`) y `DELTA_E_OTRO_COLOR` = 10 es ΔE00
   (`hilos-mapa.ts:415`); difieren en 31 % de los pares (bitácora I3). Además el vector topa en
   `K_MAXIMO` = 8 (`trazar.ts:103`) y el ERP permite 12 hilos (`MAX_HILOS`).
5. **Orden de los pasos:** el doc 10 pone luz/color (11) después de recortar (7); en el código corre
   dentro de `analizar`, antes; y además existe una segunda normalización de luz (`normalizarLuz`,
   v18) en el pipeline. El doc 10 lo advierte en §3 pero la tabla conserva el orden lógico.
6. **`SCORE_PARA_GUIAR`** vive en `detector-logotipo.ts:103`, no en `localizar-logotipo.ts` como
   sugiere la ficha 3.3 del doc 10.
7. **Determinismo prometido sólo en el mismo navegador** (remuestreo del canvas, doc 10 §5.1.4); la
   reconstrucción IA es no determinista por naturaleza.
8. **Umbrales no calibrados con fotos reales:** pre-análisis (banco sintético), compuerta de
   reconstrucción (todos «PENDIENTE DE CALIBRAR»), bordabilidad («por confirmar con Bordados»),
   `MAX_VERTICES` = 30 (pendiente en el ERP).
9. **Hilos:** catálogo IRIS sin RGB → emparejamiento real apagado; regla de «color neutral» no se
   cumple del todo (doc 10 §5.2: sin balance sobre tela de color; `sinReflejo` repinta antes de leer;
   respaldo a la foto original sin balance).
10. **Cambios en rama, no en main:** `TINTA_CLARA_SOBRE_EL_SOPORTE` (I10), `separar-por-tela.ts`
    (I4b, apagado), `crecer-la-caja.ts` (I9). Ninguno corre hoy.
11. **Tiempo límite de la carga de vtracer** (`vtracer-motor.ts:329`, fetch sin tope) y de la fila de
    trabajos: no definidos en el código.
12. **«Listo» no significa vector fiel:** si hay trazo pero la compuerta no da «fiel», el estado
    sigue `listo` con `vectorOfrecible = false` (`pipeline-logotipo.ts:554`,
    `preparar-logotipo.ts:300`). `confianza.ts` (`CONFIANZA_ALTA` 0.85) no está en el camino del
    pipeline: sólo la usa `eleccion-del-arte.ts:46`; el doc 10 §3.15 ya lo advierte.
13. **El paquete de Diseño no lleva la imagen elegida para el NT** (`imagenAlNt` no aparece en
    `paquete-arte/`); el PDF y el plan sí (`pdf/entrada.ts:112-119`, `erp/plan-json.ts:89-92`).

---

## 6. Corrida estándar en 10 pasos

1. **Recibir:** `normalizarImagen`. ¿> 25 MB o ilegible? → rechazar con su motivo. HEIC/PDF/SVG/TIFF
   se convierten y se avisa. Sale PNG sRGB ≤ 4000 px, derecho por EXIF.
2. **Cargar motores:** esperar detector (cuelga a 180 s / 60 s) y vtracer; si fallan, seguir por
   el clásico / imagetracerjs y **declararlo** en `logica.ruta`.
3. **Diagnosticar:** `preAnalizar` a 512 px. Arte plano o con alfa → `intacto`, no se toca.
   Confianza < 0.35 o problema alto → **volver a tomar**, con motivos ordenados; no hay arte.
4. **Localizar:** red + clásico; compuerta «¿hay logo?» (renglón chico, superficie lisa). Revisar a
   ojo la caja: el sistema no avisa si es la equivocada (varias marcas, tela oscura, prenda girada).
5. **Recortar y emparejar luz:** recorte enderezado con guarda 0.04; `normalizarLuz` sólo si oscura
   (p99 < 150) o lavada.
6. **Quitar fondo y limpiar:** inundación robusta → halo → raya → empaque → reflejo. Si no queda
   tinta → volver a tomar «sin-tinta». Revisar blancos internos y reflejos.
7. **Centrar:** margen parejo 4 % (≥ 4 px), sin motas de 1–2 px.
8. **Vector (opcional):** trazar k 2–8, compuerta de fidelidad; **sólo «fiel» se ofrece**. Si no, el
   PNG recortado es el arte. Leer el semáforo de bordabilidad (trazo ≥ 1.5 mm, ≤ 12 hilos).
9. **Ajustar al ERP y leer hilos:** `ajustarParaElErpDesde` (lienzo 350 px, aro, clave, contorno ≤ 30
   vértices) y `leerHilosDelLogotipo` (clusters ΔE00 20, 1–12 hilos). Medida: la del estudio.
10. **Entregar:** JPG 350 px q 0.92 sobre blanco `<sucursal>\<clave>.jpg` + payload de alta + hilos;
    PDF con `etapas[]`; paquete de Diseño (con `logo.svg` sólo si fiel). Conservar el sello
    `logica` {version v18, sha256, ruta} para reproducir la corrida. Si fue «volver a tomar» y el
    cliente acepta, la reconstrucción IA pasa su compuerta y el MISMO pipeline, marcada.
