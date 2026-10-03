# Lo que NO sabemos todavía

## Contestado por Diego el 2026-10-02 — manda sobre todo lo de abajo

| #           | Pregunta                                  | Respuesta                                                                                                                                                                                                                                                                                                                      |
| ----------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 22 / D2     | ¿8 × 7.6 es fijo o máximo?                | **No hay ningún tamaño fijo.** Hay medidas por tamaño (chico, mediano, grande) y sus dimensiones. Tela, talla y modelo deciden la posición, y la posición decide los tamaños permitidos. Topes en **diámetro de aro**: pecho 13 cm; espalda la del ERP (aro 28, tela 28 × 27). El logo se lleva **siempre al máximo** que admite la posición, aunque haya que agrandarlo, y se avisa si la foto de origen es de baja resolución |
| 25 / D4     | ¿Qué es un "área" para las colaboradoras? | **La posición donde se va a bordar.** No es una zona de color ni una capa del dibujo                                                                                                                                                                                                                                            |
| 26          | ¿Por qué se restringió la tela de muestra? | Porque en **dry action** caben más estilos de bordado: más puntadas y más detalle                                                                                                                                                                                                                                            |
| D3          | ¿Hilo por RGB del ERP o perceptual?       | **El sistema propone su propio hilo, aunque no coincida con el del ERP**, porque el ERP se equivoca mucho. Sigue saliendo del RGB del catálogo, comparado por ΔE00 (ya implementado en `hilos-mapa.ts` desde el 2026-09-27). Sigue dependiendo del RGB de los hilos (#19)                                                      |
| 27, 1–13    | Cuestionario a colaboradoras (108)        | **No se va a hacer.** Sus huecos se cierran con el ERP y con Diego, o quedan declarados                                                                                                                                                                                                                                        |

Esto entra al cuestionario de las colaboradoras
(`procesos-sucursal/cuestionario-colaboradora-barrido-completo-pedidos.md`, 108 preguntas, sin
contestar al 2026-09-11). Hasta que se conteste: **recipiente vacío, no relleno**.

| #   | Lo que falta                                                                                                                                   | Recipiente que ya existe                       |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| 1   | Tabla completa de equivalencia de tallas (solo tenemos caballero S = 36). ¿Y dama? ¿Y unisex?                                                  | datos-reales/negocio/tallas-equivalencias.json |
| 2   | Lista completa de posiciones de logotipo, y si cambian por tipo de prenda                                                                      | datos-reales/negocio/posiciones-bordado.json   |
| 3   | Lista completa de técnicas y qué prendas habilita cada una                                                                                     | datos-reales/negocio/tecnicas.json             |
| 4   | Si los tamaños de logotipo son solo chico y grande, o hay más, y qué los define                                                                | datos-reales/negocio/tamanos-logotipo.json     |
| 5   | ~~Si el mismo logo en dos tamaños son dos digitalizaciones~~ **CERRADO 2026-09-29**: sí, confirmado por el negocio (Diego): chico $160 y el mismo logo en mediano es una segunda digitalización. `evals/datos/reglas-v31.ts` | datos-reales/negocio/servicios.json            |
| 6   | Catálogo de colores de hilo (solo sabemos que tienen nombre + clave numérica)                                                                  | datos-reales/negocio/colores-hilo.json         |
| 7   | De dónde sale la fecha de entrega y cuánto tarda cada tipo de pedido                                                                           | datos-reales/negocio/fechas-entrega.json       |
| 8   | Qué define la compatibilidad de "aplicar estilo"                                                                                               | no hay concepto en el repo                     |
| 9   | Precio de la digitalización y de qué depende                                                                                                   | datos-reales/negocio/servicios.json            |
| 10  | Qué pasa si el cliente no acepta la fecha, no autoriza el logo, o el hilo no se va a ver                                                       | —                                              |
| 11  | Si existen cancelaciones, correcciones, devoluciones, envío a domicilio, cotizaciones, mayoreo, pedidos entre sucursales, pedidos por WhatsApp | —                                              |
| 12  | Si hay convención para nombrar logotipos                                                                                                       | —                                              |
| 13  | Tiempos reales de captura (línea base contra la cual medir la plataforma)                                                                      | —                                              |

## Además, detectado al implementar v31

| #   | Lo que falta                                                                                                                                   | Por qué importa                                                                    |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 14  | **Los dos procesos y el cuestionario no están en el repo.** `procesos-sucursal/` no existe                                                     | Toda la procedencia de v31 apunta a documentos que nadie puede abrir desde el repo |
| 15  | Los factores de escala del bordado (FACTOR_CON_CM_REAL, FACTOR_ESTIMADO en src/lib/bordado.ts) no tienen fuente                                | Deciden de qué tamaño se ve el bordado sobre la prenda                             |
| 16  | CARGO_EXPRESS = 140 no tiene fuente documentada                                                                                                | Es dinero que se le cobra al cliente                                               |
| 17  | Los tamaños de bordado del prototipo son 3 (chico/mediano/grande); el ERP real trae 4 (+ Extra Grande) y la sucursal habló de 2 (chico/grande) | Tres fuentes que no coinciden                                                      |
| 18  | El mapa oficial sucursal → tasa de IVA (16 % / 8 %) se infiere del CSV                                                                         | Es dinero, y la frontera cambia la tasa                                            |

## Pregunta que este prompt agrega al cuestionario

> Cuando el mismo logotipo va en dos tamaños distintos dentro del mismo pedido, ¿se cobran
> dos digitalizaciones o una? (pendiente #5, necesaria para cerrar R25)

## Además, detectado al implementar v33 (2026-09-15)

Todo esto se buscó en el código del ERP antes de anotarlo. Lo que sigue aquí es lo que
**no** está en el código, o lo que solo puede contestar una persona.

| #   | Lo que falta                                                                                                                  | Por qué importa                                                                                                                                                      | Quién lo contesta                               |
| --- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| 19  | **El vaciado de `pvcatcolor`** (cve_color, color, rgb, activo)                                                                | Es el catálogo de hilos. Sin él, toda sugerencia es DEMO y la ficha sale marcada. El esquema y el algoritmo ya están; faltan las filas                               | Sistemas — es una consulta a la base, no código |
| 20  | **El vaciado de `pvuTipoTela`** (cve_tela, ITEMNMBR, Id_TipoLogo)                                                             | Es la lista real de telas de muestra. Hoy solo conocemos los seis artículos dry action que el propio SP nombra                                                       | Sistemas                                        |
| 21  | **El vaciado de `pvuRegionPrenda`** (Id_Region, vista_nombre, Id_Clase, NombreRegion, PoscTop, PoscLeft)                      | Son las 12 casillas de frente y 3 de espalda con sus coordenadas. Sin ellas la previsualización por posición no se puede dibujar donde de verdad va                  | Sistemas                                        |
| 22  | **¿8 × 7.6 es el tamaño FIJO del logotipo chico o su MÁXIMO?**                                                                | Si es fijo, el control de aro no debería poder bajar de ahí. El ERP valida solo por exceso (`Spu_ValMedLogoXPedido`), lo que apunta a máximo, pero eso es inferencia | Diego                                           |
| 23  | **"Cada posición puede tener 10–15 posiciones"** — ¿son sub-posiciones, posiciones por prenda, o por grupo?                   | Si son sub-posiciones, el esquema necesita un nivel más de anidamiento                                                                                               | Diego                                           |
| 24  | **¿El conteo de 12 + 3 es igual para toda prenda** o son 12 en la prenda del ejemplo?                                         | El catálogo que tenemos solo cubre **Polo Caballero**; no sabemos nada de las demás                                                                                  | Diego                                           |
| 25  | **¿Qué es un "área" del bordado para las colaboradoras**: una zona del dibujo, un elemento (letras vs. figura), o una capa?   | Se construyó "región de color" porque el logotipo es un PNG plano y no hay otra cosa que separar. Si ellas piensan en elementos, la herramienta necesita otro paso   | Colaboradoras                                   |
| 26  | **¿Por qué se restringió la tela de muestra?** No hay una sola línea en el ERP que lo justifique: son filas cargadas a medias | v33 quitó esa restricción. Si hubo una razón, hay que conocerla antes de que alguien la descubra en producción                                                       | Producción                                      |
| 27  | **¿Cuántas digitalizaciones extra al mes se hacen solo por la restricción de tela?**                                          | $160 × N es el argumento para defender el cambio de v33 ante producción, o para revertirlo                                                                           | Colaboradoras                                   |
| 28  | **La frase que se cortó:** "se tendrían que digitalizar otros logos por ser…"                                                 | Se asumió "otra técnica / otro tipo de prenda", sin darlo por hecho                                                                                                  | Diego                                           |
| 29  | **Las imágenes de posición del ERP** (`{Lin}{SubLin}{ClavePosic}.jpg`)                                                        | Son la previsualización que ve hoy la colaboradora. Están en el servidor de archivos del ERP, no en el código                                                        | Sistemas                                        |
| 30  | **El catálogo de posiciones de los tipos de prenda que no son Polo Caballero**                                                | Hoy tenemos 9 548 renglones de un solo tipo de prenda                                                                                                                | Sistemas                                        |

### Hallazgo de seguridad, aparte

`Unitam.Utils/ColorDetector/DalColor.cs` trae una **cadena de conexión con usuario `sa` y su
contraseña en texto plano, como valor por omisión de un parámetro**. No se reproduce aquí ni
en ningún archivo de este repo. Es del ERP, no nuestro, pero conviene que sistemas lo sepa.

---

## Estado de los pendientes de v33, al cierre del 2026-09-15

Se trabajaron los doce. **Cuatro quedaron resueltos, cinco quedaron listos para cargarse
solos, y tres son preguntas que solo puede contestar una persona.**

| #   | Pendiente                                            | Estado                                           | Qué pasó                                                                                                                                                                                                                                                                  |
| --- | ---------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 19  | Vaciado de `pvcatcolor` (hilos)                      | **listo para cargar**                            | La consulta está escrita en `datos-reales/importar/README.md` §1 y el importador está probado. En cuanto llegue el CSV, `npm run datos:importar` lo mete y el DEMO desaparece solo                                                                                        |
| 20  | Vaciado de `pvuTipoTela` (telas)                     | **listo para cargar**                            | §2 del README. El importador además conserva qué restringía cada técnica, para poder revertir con datos                                                                                                                                                                   |
| 21  | Vaciado de `pvuRegionPrenda` (las 12 + 3)            | **listo para cargar**                            | §3. El importador avisa si el conteo no da 12 y 3, en vez de aceptarlo callado                                                                                                                                                                                            |
| 22  | ¿8 × 7.6 es fijo o máximo?                           | **abierto — Diego**                              | Se trata como máximo y la pantalla lo dice. La evidencia apunta a máximo: el ERP solo valida por exceso                                                                                                                                                                   |
| 23  | "Cada posición puede tener 10–15 posiciones"         | **RESUELTO**                                     | Era el tercer nivel del modelo del ERP: **vista → región → posición → medida por talla**. Las 12 + 3 son REGIONES del dibujo; cada región agrupa varias de las 131 posiciones del catálogo. No hacen falta sub-posiciones ni rehacer el esquema                           |
| 24  | ¿12 + 3 es igual para toda prenda?                   | **RESUELTO en la forma, abierto en los valores** | `pvuRegionPrenda` está por `vista_nombre` **y** `Id_Clase`: el conteo **es por tipo de prenda**, así que no tiene por qué ser 12 + 3 en todas. Cuántas tiene cada una llega con el volcado #21                                                                            |
| 25  | ¿Qué es un "área" para las colaboradoras?            | **abierto — colaboradoras**                      | Se construyó región de color, que es lo único que un PNG plano permite. Si ellas piensan en elementos del dibujo, hace falta otro paso                                                                                                                                    |
| 26  | ¿Por qué se restringió la tela de muestra?           | **abierto — producción**                         | Se revisó el ERP entero: no hay una sola línea de lógica. Es una columna con filas cargadas a medias. La pregunta sigue siendo por qué se cargaron así                                                                                                                    |
| 27  | ¿Cuántas digitalizaciones extra al mes?              | **abierto — colaboradoras**                      | La bitácora de v33 ya lo empieza a contar sola desde el lado de la plataforma                                                                                                                                                                                             |
| 28  | La frase cortada: "digitalizar otros logos por ser…" | **RESUELTO**                                     | Es por **sublínea**: una posición de Impreso DTF (05) o de Vinil (09) no acepta bordado, y al revés. Cambiar de técnica cambia el juego de posiciones, y por eso hay que digitalizar otra vez. Está implementado: el ajuste avisa cuando la técnica no va con la posición |
| 29  | Las imágenes de posición                             | **listo para cargar**                            | §5 del README: van a `public/posiciones/` con el nombre `{Lin}{SubLin}{ClavePosic}.jpg`. No hacen falta todas: con las diez más usadas ya sirve                                                                                                                           |
| 30  | Posiciones de los demás tipos de prenda              | **listo para cargar**                            | §4 del README. Hoy hay 131 posiciones de **Polo Caballero**; el motor de ajuste ya funciona con cualquier tipo de prenda que entre                                                                                                                                        |

### Pendiente nuevo, detectado al construir el ajuste

| #   | Lo que falta                                 | Por qué importa                                                                                                                                                                                                                 | Quién    |
| --- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| 31  | **`C_Diametro` y `V_Diametro` por posición** | Sin ellas no se distingue "13 cm de aro" de "13 cm de tela". Cuando la posición trae diámetro es aro sin duda; cuando trae ancho y alto, el modo se declara **inferido** y el ajuste lo dice cada vez. Viene con el volcado #30 | Sistemas |

### Lo que se descubrió y no era pendiente de nadie

- **El máximo no depende del modelo.** Los once genéricos comparten la misma regla en las
  868 combinaciones. Se creía que variaba.
- **El máximo casi no depende de la talla.** El ERP sí lo tabula talla por talla, pero en
  los datos que tenemos **una sola posición de 131** lo ejerce.
- **El precio del logotipo lo decide la posición**, por la cadena posición → máximo →
  tamaño → clave → precio. **2.87× entre la posición más restringida y la más generosa.**

### Actualización del #19 — el catálogo de hilos, 2026-09-15 (tarde)

Diego envió la **carta de color física IRIS Poliseda / IRIS Ultrabrite Polyester** de UNITAM,
transcrita: **301 colores con clave de pedido, nombre comercial y referencia Pantone**.

**Quedó comprobado que es el catálogo del ERP.** La carta trae `1018 = FOXY RED` y
`1254 = INTENSE WARM RED`, que son exactamente los dos hilos del caso de proceso-02 donde el
ERP propuso el 1254 y la colaboradora corrigió al 1018. ~~La clave IRIS **es** el `cve_color` de `pvcatcolor`.~~ **FALSO** (volcado real 2026-10-02): `cve_color` es un número interno del ERP y la clave IRIS va dentro del nombre (`ROJO 1018`). Ver «Primer volcado real del ERP».

| Qué                                  | Estado                                |
| ------------------------------------ | ------------------------------------- |
| Clave de pedido (298 usables de 301) | **REAL, cargado**                     |
| Nombre comercial                     | **REAL, cargado**                     |
| Referencia Pantone (289 de 301)      | **REAL, cargado**                     |
| **Valor de color (RGB)**             | **PENDIENTE — es lo único que falta** |
| Disponibilidad (4 tachados a mano)   | PRELIMINAR, confirmar con bordado     |

**Buscar y asignar a mano ya funciona con el catálogo real.** Lo que sigue apagado es el
**emparejamiento automático**, porque necesita el RGB para comparar el arte contra el
catálogo. No se derivó del Pantone: la tabla oficial es propietaria y, sobre todo, el color de
un hilo de poliéster no es el de una tinta impresa. Convertirlo de memoria habría sido
inventar el dato que decide de qué color se borda.

**Tres caminos para cerrarlo, en orden de preferencia:**

1. **`pvcatcolor` del ERP ya tiene una columna `rgb`.** Una consulta lo cierra de golpe, y
   además trae los nombres en español que usa la sucursal. Ver `datos-reales/importar/README.md` §1.
2. Si UNITAM tiene el libro o el software Pantone con licencia, de ahí salen los sRGB oficiales
   para los 289 que sí traen Pantone.
3. Los **12 colores (HI) ORIGINAL** no tienen Pantone impreso y solo pueden salir de
   `pvcatcolor` o de medir el hilo. Entre ellos está el 1018 FOXY RED, que es del caso real.

**Hallazgo nuevo: la carta está en inglés y la sucursal habla en español.** La carta dice
`FOXY RED`; la colaboradora dice _"rojo 1018"_. Sin un puente, buscar "rojo" no encontraba un
solo hilo de los 298. Se agregó un puente de idioma **como ayuda de búsqueda**, no como dato:
no se muestra, no se imprime y no viaja a producción. El nombre en español que guarda el ERP
en `pvcatcolor.color` sigue siendo parte del pendiente #19.

**Incidencias de la transcripción que necesitan la carta física a la mano:**

| Qué                  | Dónde                                | Cómo se trató                                                             |
| -------------------- | ------------------------------------ | ------------------------------------------------------------------------- |
| Clave 1082 duplicada | 5P (PASSION BERRY) y 6U (PEPPERMINT) | 5P quedó como `1082?` y **no se puede elegir**; 6U sí                     |
| Nombre ilegible      | 11S (1188), 12C (1145)               | Se listan con la clave y se marcan para revisión                          |
| Clave ilegible       | 14N (GOLD), 14O (SILVER)             | **Fuera del catálogo usable**: no se puede pedir una clave que no se leyó |
| Pantone sin sufijo   | 1F (1372 PINK, "1905")               | Se conserva tal cual se leyó                                              |

### Primer volcado real del ERP — 2026-10-02

`scripts/exportar-del-erp.ps1` contra la base UNITAM (solo lectura). `npm run datos:importar`:

| #  | Estado nuevo | Qué pasó |
| -- | ------------ | -------- |
| 19 | **PARCIAL, cargado** | 117 filas de `pvcatcolor`. `cve_color` NO es la clave IRIS: es interna (y es la que guarda `pvcatlogohil`, así que la lista que viaja al NT debería llevar `erp.cveColor`, no la IRIS — **verificar en `hilosParaElNt()`**). Se cruzó por la clave IRIS del nombre: **113 de 301** hilos de la carta traen ya `rgb`, nombre en español y `cve_color` (procedencia «ERP pvcatcolor 2026-10-02»); 188 siguen sin RGB, declarado. 4 del ERP no casan: `C1` (Madeira 5823, no IRIS), `B4`/`B5` NON WOVEN (sin clave), `40 VIOLETA OSCURO 1062` (1062 no está en la carta: apoya que la 5P «1082?» PASSION BERRY sea en realidad 1062; no se corrigió). **9 RGB sospechosos** por el criterio «nombre-vs-tono v1 + rgb-repetido» (`colores-hilo.json` → `criterioRgbSospechoso`), fuera del emparejamiento automático: 1042 AZUL MARINO rgb(2,65,235), 1254 NARANJA rgb(251,4,4) — **explica el caso de proceso-02**, 1019/1014/1242 con el mismo rgb, 1022, 1235, 1245, 1268 |
| 20 | **cargado, con efecto colateral** | 399 telas. El importador escribe `clase: null` y `reglas-v33.ts` (R47/R52) truena buscando una tela PT_CAMISA: hay que derivar la clase o ajustar la prueba |
| 21 | **cargado** | 894 regiones únicas en 107 prendas (Id_Clase × modelo de vista). 12 + 3 lo dan 4: PT_PLAYERA polo, PT_CAMISA camisa y linea_oro, PT_HOSPITA bata_larga_doc; las demás tienen su propio conteo (#24 confirmado). Las ranuras de pantalla son las de la Polo con coordenadas reales; todas en `derivados/regiones-por-prenda.json` |
| 30 | **cargado, PARCIAL** | 5 782 posiciones (llave `Id_PosicionPrenda`), 53 466 combinaciones, 113 tipos de prenda. 190 sin SKU quedan declaradas en `matriz-posiciones.json → pendientes` (17 Mezclilla 137, 60 Industrial Dama 35, 57 Mezclilla Dama 18). El «16 de 2915» era un artefacto: el importador juntaba por Lin-SubLin-Clave y mezclaba medidas de tipos distintos (3 770 clave × talla difieren entre tipos) |
| 31 | **cerrado en datos, abierto en código** | Todas traen `C_Diametro` (S aro / N cm libres) y `V_Diametro` (W 96, H 2). Incoherencias del ERP contadas en `cobertura.incoherenciasDelErp`. `ajuste-logo.ts` aún no lee `cDiametro`: sigue diciendo «inferido» |
