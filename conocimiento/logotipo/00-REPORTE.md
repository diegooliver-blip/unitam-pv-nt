# Compilador de logotipos — reporte técnico de descubrimiento

> **Qué es esto.** La respuesta a "antes de programar más, entrégame un reporte". Sale de leer
> el código del ERP (seis investigaciones paralelas, ~3 750 líneas de hallazgos en los
> documentos 01–06 de esta carpeta) contrastado con los dos procesos reales que narraron las
> colaboradoras el 2026-09-11.
>
> **Regla de este documento:** lo que no se encontró en el código se marca
> `PENDIENTE DE CONFIRMAR`. No hay una sola dimensión, formato, DPI ni algoritmo puesto
> porque sea el estándar común de imágenes.
>
> Fecha: 2026-09-14 · Detalle y evidencia `Archivo.cs:línea` en `01-` … `06-`.

---

## A. Qué sabemos con certeza

### A.1 El formato es JPG, y no es manía de nadie

El ERP impone JPG en cuatro puntos independientes, y **ya se intentó cambiar y se revirtió**.
Debajo del filtro de archivo hay un filtro comentado con la razón escrita
(`AccionesLogotipos.cs:653`): _"Rollback a varios formatos por hardcoding jpg en otras
dependencias."_

Consecuencia inmediata y no negociable: **sin transparencia**. Hay que aplanar.

> ⚠️ Nuestro `src/lib/estudio-logo.ts` entrega hoy **PNG con transparencia a 1024 px** —
> exactamente lo contrario de lo que el ERP consume.

### A.2 La imagen no vive en la base: vive en disco, y su fecha es dato

Convención `<clave_sucursal>\<clave_logotipo>.jpg`, repetida idéntica en cinco DTO. Ningún
procedimiento recibe binario: solo una bandera `tieneImagen`. La subida real es un **POST
multipart a un servicio HTTP interno**.

Y algo que nadie esperaría: el avance de estatus se decide comparando
`FileInfo.LastWriteTime` contra la fecha de solicitud. **La fecha del archivo es parte del
modelo de datos.**

### A.3 Subir alta resolución no sirve: el ERP reescala a ~350 px

`UscManualMedidas.cs:202` llama `NuevoTamanoImg(350, ...)` y eso es lo que se guarda. **El DPI
del archivo es irrelevante**: la conversión cm↔px no sale del DPI.

### A.4 El marcado de puntos construye un POLÍGONO, y el recorte es un rectángulo

Cada clic añade un segmento (`LineaItem` con `PuntoInicial`/`PuntoFinal`). El cierre se detecta
por proximidad al primer punto (±8 px). En todo el ERP **no existe** `Region`, `SetClip`,
`FillPolygon` ni `MakeTransparent`.

El botón _Recortar_ **recorta el bounding box** del polígono
(`ManualMedidasEditor.cs:2495-2522`). O sea: el polígono se marca con precisión y la imagen se
recorta groseramente. **Lo que persiste con valor es el polígono**, no la imagen recortada.

### A.5 El XML que viaja, campo por campo

`spu_pvuPuntContornoImgLogo_Ins(pPartidas, pCveLogotipo)` — un `<Partida>` **por segmento**,
siete atributos: `Logotipo, LinIniX, LinIniY, LinFinX, LinFinY, Aro, Usuario`. Coordenadas en
**píxeles del control**, redondeadas a entero. Cada vértice viaja dos veces. Sin índice de
orden, sin bandera de cerrado, **sin el tamaño del lienzo**.

### A.6 La unidad es el centímetro, y está probada cuatro veces

```
medida_cm = trunc1( (coord_final_px − coord_inicial_px) / holgura(aro) )
```

`holgura` son **píxeles por centímetro**, tabulados a mano:

| Aro            | px/cm                       |
| -------------- | --------------------------- |
| 5.5            | 50                          |
| 8.5            | 35                          |
| 11             | 32                          |
| 13             | 32                          |
| 28             | 17                          |
| cualquier otro | **0 → división entre cero** |

El "6.8" de la vendedora son **6.8 centímetros**, y el truncado a un decimal es exactamente lo
que produce `Truncate(x,1)`.

### A.7 El tamaño NO se captura: se deriva, con umbrales completos

`CalculaTamanoLogotipo` (`ManualMedidasEditor.cs:1828-1899`) sobre `max(ancho, alto)`.
Bordado: ≤13 chico, ≤20 mediano, >20 grande, sin extra grande. Impreso y Vinil tienen sus
propios rangos y sí tienen extra grande. Mapa: `IdTamaño 4=Chico, 3=Mediano, 2=Grande,
1=Extra Grande`.

Los rangos **coinciden clavo con clavo** con las descripciones del catálogo real que ya está en
el repo (`VINRCH … 13X13`, `VINR0G … 27X22`, `LG006B … (38X58)`).

### A.8 "La clave se captura a mano" es media verdad

La clave (`LG001A`, `VINRCH`…) no es del logotipo: es del **renglón de precio tipo × tamaño**.
Sale de `Spu_SolLogObtieneTamanoLogo(tamano, bordado, bordado3D)`. Y **cuando el filtro deja una
sola opción, el ERP ya la pone solo** (`AccionesLogotipos.cs:1361-1367`). Solo se teclea cuando
hay varias para el mismo tipo+tamaño — que es justo el problema de variantes ambiguas que ya
detectamos (`src/lib/variantes-logo.ts`).

### A.9 Sí existe algoritmo de sugerencia de color de hilo

Dos entradas al mismo motor:

- Botón _"AutoCompletar Hilos"_ → `ImageColorDetector.GetColorPalette(bmp, N)`, N entre 1 y 12,
  default 5. Devuelve colores **ya resueltos a claves del catálogo**.
- Clic sobre el arte → `GetPixel` → `ColorHilo.FindClosestColorByRGB(r,g,b)`.

El color sale **solo de los píxeles**: ni histórico del cliente, ni color de prenda.
Formato del `rgb`: la cadena CSS `rgb(R, G, B)` decimal. La clave de hilo **es texto** (`"01"`,
`"B4"`), no entero.

### A.10 La regla del área más pequeña SÍ está en el código — su consecuencia

`ManualMedidasEditor.cs:760-792` elige, para impreso y vinil, el área **más chica** que quepa en
todas las posiciones. Para bordado, `this.aro = listArosPosc.Min()`. Y se revalida tres veces
más, incluso hacia atrás sobre pedidos ya levantados.

Lo que **no** está: elegir la **prenda** de área más pequeña. El ERP abre en `PT_CAMISA` por
omisión. **Ese paso es conocimiento humano** — y es el único lugar de toda la cadena donde
nuestra plataforma haría algo que el ERP no hace.

### A.11 El alta es un solo procedimiento, y la imagen confirma la transacción

`Spu_SolLogInsertaNvoLog` — 24 parámetros, devuelve la clave por parámetro de salida
`varchar(15)` (el "25377"). Pero **el commit ocurre dentro del POST de la imagen**: si el
servicio de imágenes falla, el logotipo recién creado se deshace.

Para nosotros: **alta + subida son una sola operación atómica**, no dos pasos.

### A.12 R24 es real, y el ERP no la tiene

Revisadas las ~30 validaciones de cierre de pedido: **ninguna** exige la línea de digitalización
cuando hay logotipos. Nuestra R24 no copia al ERP: **lo corrige**.

---

## A.13 — LOS TRES BLOQUEOS ESTÁN RESUELTOS (2026-09-14, después del reporte)

El checkout estaba incompleto: se había bajado solo `Unitam.UI/Core/Repositories/DataEntities`.
El repositorio tiene **veintiocho** carpetas de primer nivel.

### Bloqueo 1 — El motor de color · RESUELTO

`Unitam.Utils/ColorDetector/` estaba en el mismo repositorio. El algoritmo completo:

```
ImageColorDetector.GetColorPalette(bitmap, N):
  si ancho > 1200 o alto > 1200  ->  escalar a caber en 700x700 (bicúbico alta calidad)
  ColorThief.GetPalette(img, colorCount: 255, quality: 10, ignoreWhite: false)
  .Distinct()
  .Take(N)
  .Select(c => ColorHilo.FindClosestColorByRGB(c.R, c.G, c.B))
  .GroupBy(RGB).Select(primero)          // dedupe por color de hilo
```

Y la distancia (`ColorHilo.cs:70-78`) es **euclidiana en RGB crudo**, sin espacio perceptual:

```
distancia = raíz( (R1-R2)² + (G1-G2)² + (B1-B2)² )
```

**ColorThief es una librería pública** (cuantización por corte de mediana modificado) **con
puerto de JavaScript**, así que se reproduce idéntico en el navegador. Ya no hay que aproximar
nada: con el catálogo cargado, nuestra sugerencia será **la misma** que la del ERP.

> Detalle que importa: `ignoreWhite: false` — el blanco **sí** compite como color de hilo. Por eso
> el fondo del aplanado cambia el resultado (K3), y ahora se sabe exactamente cómo.

### Bloqueo 2 — El T-SQL · RESUELTO

`BD/Stored Procedures/` tiene **1 578 procedimientos**, incluidos los cuatro que faltaban:
`Spu_SolLogInsertaNvoLog`, `spu_pvuPuntContornoImgLogo_Ins`, `spu_RegionesPrendaPosic_Sel` y
`spu_MedidasAreas_Lkp`. También `BD/Tables/` y `BD/Data/`.

De `spu_pvuPuntContornoImgLogo_Ins` ya se confirmó: el contorno se guarda en
`pvuPuntContornoImgLogo`, **se borra el anterior antes de insertar** (reemplaza, no acumula), y
`Aro` se guarda como `numeric(8,2)`.

### Bloqueo 3 — El tamaño del lienzo · DISUELTO, no resuelto

Deja de importar porque **nosotros generamos, no interpretamos**. La fórmula se invierte:

```
medida_cm = (fin − ini) / holgura      →      (fin − ini) = medida_cm × holgura
```

Si queremos 6.8 cm con aro 5.5 (holgura 50), emitimos puntos separados 340 px. El lienzo solo
haría falta para _leer_ coordenadas ajenas. El único límite real es geométrico y se calcula solo:
el círculo del aro mide `aro × holgura` píxeles de diámetro.

Y el propio procedimiento trae un ejemplo con coordenadas reales en su comentario (X entre 71 y
423, Y entre 152 y 347), que sirve de calibración sin pedirle nada a nadie.

---

## A.14 — EL T-SQL DEL ALTA, LEÍDO (2026-09-14)

Con `BD/Stored Procedures/` descargado se pudo leer `Spu_SolLogInsertaNvoLog.sql`
completo. Cierra dos incógnitas y corrige tres cosas que la firma en C# no decía.

### La clave del logotipo: resuelta (era B4)

```sql
SELECT @inumero = ISNULL(consecutivo+1,1), @serie = serie
  FROM pvcatsucfolio WHERE cve_sucursal=@cve_sucursal AND tipo_docto='L'
UPDATE pvcatsucfolio SET consecutivo=@inumero WHERE …
SET @cve_logotipo = @serie + CONVERT(VARCHAR(15), @inumero)
```

**Serie de la sucursal + consecutivo**, exactamente el mismo mecanismo que el folio del
pedido. El consecutivo vive en `pvcatsucfolio` con `tipo_docto='L'` y es **por sucursal**.
Sigue sin generarse de nuestro lado —lo hace el servidor dentro de la transacción— pero ya
se sabe qué forma va a tener.

### El puente técnica ↔ digitalización: resuelto (era B8)

```sql
SELECT @coddig = digitalizacion FROM pvcatborimp_codigo
 WHERE tipologotipo=@tipologo AND tamano=@tamano
```

El código de digitalización **lo resuelve el servidor solo**, por técnica + tamaño, en la
tabla `pvcatborimp_codigo`. No hay que mandarlo ni deducirlo.

### Tres correcciones al payload

| Parámetro        | Lo que yo tenía     | Lo que es                                                                             |
| ---------------- | ------------------- | ------------------------------------------------------------------------------------- |
| `tipologo`       | número 1–8          | **texto**: `'Bordado'`, `'Gorra'`, `'Bordado con Aplicación'`, `'Bordado dry action'` |
| `tamano`         | `IdTamaño` numérico | **texto**: la descripción, `'Chico'`, `'Mediano'`…                                    |
| `ancho` / `alto` | número              | **`varchar(15)` con dos decimales**: `'2.00'`                                         |

Además: `tipo` es `varchar(1)` y es el **estatus con el que nace** (`N` nuevo, `R`
recodificación); `duplica` es `varchar(15)` y lleva la **clave del logotipo del que se
duplica**, no una bandera; `celular` es `numeric(18,0)`; `idTipoVinil` es `tinyint`.

### Lo que el procedimiento hace además de insertar

No es una sola tabla: `pvcatlogotipos`, `pvcatlogstatus` (el estatus inicial),
**`pvlogoautorizacion` con celular y correo** —de ahí arranca todo el ciclo de autorización,
R21— y `pvlogoobserv` con las observaciones selladas con fecha. Y al final llama a
`spu_GuardaPosicionesSolicitudLogotipo_Ins` y `spu_pvuPuntContornoImgLogo_Ins`: **posiciones
y contorno van en la misma operación**.

El servidor ya hace `UPPER(@descripcion)`: no hay que mandarla en mayúsculas.

### Un detalle desactivado que conviene conocer

Hay un bloque **comentado** que limitaba la clave `LG020A` (la gorra 3D) a once sucursales
—NORTE, EJERCITO, RENO, VILLAHERMOSA, REYNOSA, QUERETARO, CDJUAREZ, MONTERREY,
HERMOSILLO…—. Hoy no aplica, pero dice que el 3D no se hace en todas partes.

---

## B. Qué todavía no sabemos — `PENDIENTE DE CONFIRMAR`

| #   | Incógnita                                                     | Por qué importa                                                                                                                                                                  | Cómo se resuelve                                                                        |
| --- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| B1  | **El criterio de `FindClosestColorByRGB`**                    | Vive en `Unitam.Utils`, ensamblado que **no está en el checkout**. Sin él nuestra sugerencia no será idéntica a la del ERP                                                       | Pedir el proyecto `Unitam.Utils`. **Es la acción de mayor palanca de todo este frente** |
| B2  | **El tamaño del lienzo**                                      | Conviven tres: 667×615 en el diseñador, `500/2` como centro escrito a mano, `400f` para impresos. Las coordenadas guardadas dependen de este número                              | Medir contra una captura real del ERP                                                   |
| B3  | **De dónde salen 50/35/32/32/17**                             | Números mágicos sin procedencia. Un comentario cercano sugiere 26 px/cm, que no coincide con ninguno. Y los aros 11 y 13 comparten holgura: un mismo recorte mide igual en ambos | Preguntar a sistemas o a bordado                                                        |
| B4  | **Cómo se genera el código de logotipo**                      | Se genera en T-SQL; no hay `.sql` en el repositorio. Es la llave del expediente **y del nombre del archivo en disco**                                                            | Pedir el cuerpo de `Spu_SolLogInsertaNvoLog`                                            |
| B5  | **Qué valida el servicio receptor de imágenes**               | Es quien de verdad acepta o rechaza. Tope de bytes, MIME, renombrado: desconocido. Del lado del ERP **no hay ninguna validación de tamaño ni de píxeles**                        | Pedir el endpoint o probarlo                                                            |
| B6  | **El catálogo de áreas por técnica** (`spu_MedidasAreas_Lkp`) | Sin filas no se reproduce el área mínima para impreso ni vinil. Y la escala cm/px de esas técnicas **depende del área elegida**                                                  | Vaciado de la tabla                                                                     |
| B7  | **El filtro de posiciones por técnica**                       | Vive dentro de `spu_RegionesPrendaPosic_Sel`, invisible desde C#. Replicar solo el C# ofrecería posiciones que el ERP jamás ofrecería                                            | Pedir el procedimiento                                                                  |
| B8  | **El puente `Id_TipoLogo` ↔ `EsDupli`**                       | El alta clasifica por uno; la digitalización cobra por el otro. **El puente no está en el código.** Sin él no se puede proponer el SKU de digitalización automáticamente         | Preguntar a sistemas                                                                    |
| B9  | **Quién consume el polígono aguas abajo**                     | Encontramos dos usos (medir y validar). **Ninguna exportación a la bordadora ni a formato de ponchado.** Si alimenta producción fuera del ERP, no está aquí                      | Preguntar a bordado/diseño                                                              |
| B10 | **Nombres de TipoLogo 1, 2 y 7**                              | Confirmados: 3=Impreso, 4=Parche, 5=Gorra, 8=Vinil, 6=Pin (inferencia fuerte). Las tres sin nombre son bordado                                                                   | Vaciado del catálogo                                                                    |
| B11 | **Qué clave elegir cuando hay varias**                        | Bordado Chico tiene tres (`LG001A`, `LG018A` cubrebocas, `LGCBS0` servilleta). La regla es de producto y vive en la cabeza de mostrador                                          | Decisión de Diego / preguntar a mostrador                                               |

---

## C. Módulos que faltan y sí importan para el logo

Prioridad para esta feature, **no** para completar los 230:

| Prioridad | Qué                                                                                                                                | Por qué                                                                                         |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 🔴 1      | **`Unitam.Utils`** (proyecto hermano, fuera del checkout)                                                                          | Contiene `ImageColorDetector` y `ColorHilo.FindClosestColorByRGB`. Es el motor de color del ERP |
| 🔴 2      | **El T-SQL** de `Spu_SolLogInsertaNvoLog`, `spu_pvuPuntContornoImgLogo_Ins`, `spu_RegionesPrendaPosic_Sel`, `spu_MedidasAreas_Lkp` | Toda la lógica que no está en C#                                                                |
| 🟠 3      | **El servicio HTTP de imágenes** (endpoints `Logotipos` / `LogotiposRef`)                                                          | Es quien acepta o rechaza el archivo                                                            |
| 🟡 4      | `DestajoDiseño`, `Produccion`, `Calidad`                                                                                           | Qué hace diseño con el polígono                                                                 |

Todo lo demás del ERP **baja de prioridad**.

---

## D. Lógica del ERP encontrada

| Qué                                        | Dónde                                  | Reutilizable                          |
| ------------------------------------------ | -------------------------------------- | ------------------------------------- |
| `CalculaMedida` / `CalculaMedidasLogotipo` | `ManualMedidasEditor.cs:1335`, `:1760` | Replicable: la fórmula es conocida    |
| `HolguraAro()`                             | `:1351-1356`                           | Replicable, con la advertencia B3     |
| `CalculaTamanoLogotipo`                    | `:1828-1899`                           | **Replicable: umbrales completos**    |
| `Truncate(x,1)`                            | `:1028-1042`                           | Trivial, pero **trunca, no redondea** |
| Área mínima entre posiciones               | `:760-792`, `:899-916`                 | Replicable si llega B6                |
| `ValidaExcedeMedidas`                      | ERP                                    | Replicable                            |
| `ImageColorDetector.GetColorPalette`       | `Unitam.Utils` ❌                      | **No disponible** → B1                |
| `ColorHilo.FindClosestColorByRGB`          | `Unitam.Utils` ❌                      | **No disponible** → B1                |
| `Spu_SolLogInsertaNvoLog`                  | T-SQL ❌                               | Solo el contrato: 24 parámetros       |
| Generación del código                      | T-SQL ❌                               | **No replicar: pedirlo al servidor**  |

---

## E. Qué podemos reutilizar

1. **La fórmula de medida y los umbrales de tamaño** — completos y verificados. Es la parte más
   valiosa y ya la tenemos.
2. **El contrato del XML de contorno** — sabemos exactamente qué mandar.
3. **El contrato del alta** — 24 parámetros conocidos.
4. **La regla del área mínima** entre posiciones.
5. **Nuestro propio `src/lib/medidas-aro.ts`**, que ya implementa holgura, truncado y el rechazo
   del aro desconocido, con 90 aserciones.
6. **Nuestro `src/lib/estudio-logo.ts`**, que ya detecta fondo, transparencia, recorte al
   contenido y tonos dominantes — hay que cambiarle la salida a JPEG opaco.

---

## F. Qué tendremos que implementar

1. **Detección automática del contorno** → generar el polígono que hoy se marca a mano. Es el
   corazón del "un clic".
2. **Aplanado a JPEG opaco** con decisión explícita del color de fondo (⚠️ no es cosmético: la
   selección de hilos lee píxeles con `GetPixel`, así que el fondo cambia los hilos sugeridos).
3. **Mapeo de color a catálogo de hilos** — mientras no llegue B1, el nuestro; con marca de que
   puede diferir del ERP.
4. **Elección de la prenda de área más pequeña** — el único paso que el ERP no hace (A.10).
5. **El expediente y la bitácora** (§G).

---

## G. Arquitectura propuesta — `Logo Processor`

```
        CLIENTE (celular, vía QR)
                 │
                 ▼
         Subida del archivo
                 │
                 ▼
   ┌─────────────────────────────┐
   │  EXPEDIENTE DEL LOGOTIPO    │   nunca se sobrescribe
   │  · original   (tal cual)    │   ← R13
   │  · procesado                │
   │  · listo-para-ERP (JPG)     │
   │  · contorno (polígono)      │
   │  · bitácora                 │
   └─────────────────────────────┘
                 │
                 ▼
          LOGO PROCESSOR
   ┌──────────┬──────────┬──────────┐
   │  Visión  │  Reglas  │ Reglas   │
   │          │  del ERP │ de UNITAM│
   └──────────┴──────────┴──────────┘
                 │
                 ▼
          Confianza del resultado
           ┌─────┴─────┐
           ▼           ▼
        alta         baja
     USAR LOGO   AJUSTAR A MANO (excepción)
```

**Principio rector:** el procesador produce _exactamente_ lo que el ERP sabe consumir, no algo
parecido. Cada salida se valida contra una regla con evidencia, o se marca como no verificable.

---

## H. Pipeline, paso a paso

| #   | Paso                                      | Automatizable       | Base                         |
| --- | ----------------------------------------- | ------------------- | ---------------------------- |
| 1   | Validar el archivo                        | **Sí**              | A.1                          |
| 2   | Normalizar orientación y espacio de color | **Sí**              | genérico                     |
| 3   | Separar logo de fondo                     | **Sí**              | `estudio-logo.ts` ya lo hace |
| 4   | Bounding box del contenido real           | **Sí**              | `estudio-logo.ts`            |
| 5   | **Detectar el contorno → polígono**       | **Sí**              | A.4 · el paso clave          |
| 6   | Elegir aro / área                         | **Sí** con B6       | A.10                         |
| 7   | Calcular ancho y alto en cm               | **Sí**              | A.6 · fórmula conocida       |
| 8   | Derivar el tamaño (chico/mediano/…)       | **Sí**              | A.7 · umbrales conocidos     |
| 9   | Resolver la clave tipo × tamaño           | **Sí** salvo empate | A.8 · B11                    |
| 10  | Aplanar a JPEG opaco a ~350 px            | **Sí**              | A.1, A.3                     |
| 11  | Extraer paleta y mapear a hilos           | **Parcial**         | A.9 · B1                     |
| 12  | Armar el XML del contorno                 | **Sí**              | A.5                          |
| 13  | Armar el payload del alta                 | **Sí** salvo B8     | A.11                         |
| 14  | Validar y medir confianza                 | **Sí**              | —                            |

**Decisión humana irreductible:** confirmar que el hilo se verá sobre la tela (R8) y validar
visualmente el resultado.

---

## I. Datos de entrada y salida

**Entrada:** cualquier imagen razonable de un celular. El cliente no sabe —ni debe saber—
formato, dimensiones, transparencia, recorte, DPI ni reglas del ERP.

**Salida:**

```
listo-para-ERP:
  imagen        JPG opaco, ~350 px           (A.1, A.3)
  contorno      polígono en px del lienzo    (A.4, A.5) · lienzo → B2
  anchoCm       1 decimal truncado           (A.6)
  altoCm        1 decimal truncado           (A.6)
  idTamano      4|3|2|1                       (A.7)
  claveTamano   p.ej. LG001A                 (A.8)
  aro           uno de los cinco             (A.6)
  hilos[]       claves del catálogo          (A.9) · catálogo vacío
  confianza     0..1 + por qué
  bitacora[]    cada transformación
```

Todo campo que no se pueda derivar sale **marcado como no determinado**, nunca con un valor
plausible.

---

## J. Plan de implementación

| Fase     | Qué                                                                                         | Depende de                       |
| -------- | ------------------------------------------------------------------------------------------- | -------------------------------- |
| **1** ✅ | Descubrimiento — _este documento_                                                           | —                                |
| **2**    | Prototipo aislado: subir → procesar → previsualizar → validar. Sin tocar el flujo de pedido | nada                             |
| **3**    | Banco de pruebas con logos reales de las once condiciones (§Fase 4 del encargo)             | imágenes reales                  |
| **4**    | Color de hilo                                                                               | B1 o decisión de usar el nuestro |
| **5**    | Integración con el pedido                                                                   | B8                               |
| **6**    | Fallback manual                                                                             | tras medir la tasa de acierto    |

**Fase 2 se puede arrancar hoy** sin esperar nada de sistemas.

---

## K. Riesgos técnicos

| #   | Riesgo                                                                                                                                                     | Gravedad | Mitigación                                                      |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------- |
| K1  | **El lienzo equivocado** (B2) mete un factor de escala constante en cada medida                                                                            | 🔴       | Calibrar contra una captura real antes de confiar en un solo cm |
| K2  | **Nuestro color ≠ color del ERP** (B1)                                                                                                                     | 🟠       | Marcar la sugerencia como nuestra hasta tener `Unitam.Utils`    |
| K3  | **El fondo del aplanado cambia los hilos**                                                                                                                 | 🟠       | Decisión explícita y registrada, no por omisión                 |
| K4  | **Inventar el código de logotipo** rompe el nombre del archivo en disco                                                                                    | 🔴       | **Nunca generarlo nosotros**: siempre del servidor              |
| K5  | Un aro fuera de los cinco → división entre cero                                                                                                            | 🟡       | Ya resuelto en `medidas-aro.ts`                                 |
| K6  | Heredar los tres fallos silenciosos del ERP (área más grande cuando nada cabe; posiciones que desaparecen sin decir por qué; `catch` vacío en el catálogo) | 🟠       | Documentados como _no replicar_                                 |
| K7  | Detección de contorno con baja confianza presentada como buena                                                                                             | 🔴       | La confianza se muestra siempre; el fallback es visible         |

---

## L. Cómo probamos que el resultado es compatible con el ERP

1. **Contra la fórmula, no contra el ojo.** Toda medida que produzcamos se compara con
   `trunc1((fin−ini)/holgura)`. Ya hay 90 aserciones en `evals/datos/reglas-medidas-aro.ts`.
2. **Contra los umbrales.** El tamaño derivado se compara con los rangos de A.7, y **contra las
   descripciones del catálogo real** (`VINRCH … 13X13`), que son una fuente independiente.
3. **Contra el XML.** Se arma y se valida atributo por atributo (A.5).
4. **Banco de logos reales**, las once condiciones, con la métrica que pediste: _% que llega de
   la subida a listo-para-ERP sin intervención_.
5. **Prueba de ida y vuelta**: dar de alta con `ModoPruebas` cuando se habilite la conexión, y
   comparar lo que regresa el ERP con lo que predijimos. **Es la única prueba definitiva** — y
   queda para cuando Diego decida abrir la conexión.
6. **Ninguna cifra sin fuente.** El validador del build ya rompe si entra un valor de negocio sin
   procedencia; esta feature se somete a la misma regla.

---

## Lo que cambia a partir de hoy

El ERP deja de ser el producto y pasa a ser **la fuente de verdad de las reglas**. Se sigue
leyendo, pero solo lo que acerque a: _cualquier logo de un cliente → ERP-READY con un clic_.

Lo que ya está construido y sigue sirviendo —existencia, cobro, entrega, cotización,
digitalización, las 69 reglas traducidas— se queda como está. No se amplía salvo que apoye esta
feature.
