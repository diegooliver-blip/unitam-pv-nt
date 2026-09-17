# DESGLOSE v33 — todas las tareas, separadas, con objetivo y checklist

> Análisis del prompt v33 (_hilos por área, posiciones reales y tela de muestra libre_)
> contra el estado real del repo, 2026-09-15.
> **No es el prompt reescrito: es el prompt auditado.** El prompt declara 6 tareas;
> aquí salen **41 tareas atómicas** en 5 bloques, porque hay trabajo enterrado en
> frases sueltas, en los anexos y en el checklist que nunca se enunció como tarea.

---

## BLOQUE 0 — Correcciones de premisa (leer antes de tocar nada)

v33 se apoya en seis cosas que el repo contradice. Si se implementa tal cual, se
destruye dato real que ya existe y se reconstruye código que ya está hecho.

### P1 — Sí tenemos acceso al ERP

El prompt repite en cuatro lugares _"ni yo ni Claude Code tenemos acceso al ERP"_ y
construye el Anexo C entero sobre esa base.

`ESTADO-Y-SIGUIENTE.md:24-46` dice lo contrario: el código fuente del ERP está
descargado por SVN en `~/Documents/NT-ventas` desde el 2026-09-11 — **61 módulos, 4
capas, 1 578 stored procedures**, más `UNITAM.Autorizaciones.LogoRender`.
`datos-reales/negocio/colores-hilo.json` ya cita el archivo exacto del catálogo de
hilos: `Unitam.Repositories/ColoresHilos/CatColorRepository.cs:36-39`, tabla
`pvcatcolor` (`cve_color`, `color`, `rgb`, `activo`).

**Consecuencia:** el Anexo C (tres caminos de extracción, "preguntar a sistemas") queda
obsoleto. El catálogo de hilos **no es un PENDIENTE indefinido: es una extracción de
una tarde**, y con RGB real — o sea que el emparejamiento automático de T4 no necesita
aproximar nada.

### P2 — Las posiciones y sus límites ya están en el repo, y no son 15

El prompt ordena crear _"12 ranuras de frente y 3 de espalda con todos sus máximos en
`null`"_ y prohíbe cargar valores.

`datos-reales/catalogo-bordado/posiciones_bordado.csv` tiene **9 548 filas**, **124
claves de posición distintas** (22 mencionan ESPALDA), con `ancho_max_cm`,
`alto_max_cm`, `diametro_max_cm`, `talla`, `tipo_prenda` — 5 225 filas traen ancho y
alto reales, 4 323 traen diámetro de aro (11 y 13 cm).

Las "12 de frente y 3 de espalda" que describió Diego **no son el catálogo**: son las
casillas del _dibujo de previsualización_ del ERP. Son dos niveles distintos, y el repo
ya avisa de esa confusión (`posiciones-bordado.json`, campo `nota`).

**Consecuencia:** escribir 15 ranuras vacías sin reconciliarlas con las 124 claves
reales crearía una segunda fuente de verdad que contradice la primera. Hay que
reconciliar antes de escribir (ver T1.2).

### P3 — T4 ya está construido, y con fidelidad al ERP

El prompt plantea la asignación automática de hilos como función nueva.

Ya existe:

- `src/lib/colorthief.ts` — la cuantización del ERP reproducida constante por constante
  (`COLOR_COUNT_DEL_ERP = 255`, `QUALITY_DEL_ERP = 10`, `IGNORE_WHITE_DEL_ERP = false`),
  con `paletaDelErp()` e `hilosDelErp()`.
- `src/lib/logo-compilador.ts:289-330` — `hiloMasCercano()` (`ColorHilo.FindClosestColorByRGB`
  del ERP) e `hilosDePaleta()`, que además **deduplica hilos repetidos**.
- `src/lib/limites-logo.ts:20-46` — `MAX_HILOS = 12`, `revisarHilo()`, `avisoDeTonos()`.

**Consecuencia:** T4 no es "construir", es **envolver lo que existe** con confianza,
origen y confirmación. Y aparece un conflicto de reglas que el prompt no vio (ver D3).

### P4 — El modelo de hilos ya es una lista, no un color único

La "REGLA MÁS IMPORTANTE" de v33 ordena reemplazar un supuesto campo único de color.
`src/lib/logo-alta.ts:43` ya declara `hilos: readonly Hilo[]`, con tope de 12, validación
de repetidos y `num_hilos` en el payload del NT.

**Consecuencia:** la migración real **no es** `color → lista`. Es `lista de hilos →
mapa de áreas`, que es más chica pero toca el payload del NT y la impresión.

### P5 — v32 no está implementado, y v33 lo da por hecho en una sola frase

No existen `limites-bordado.json`, `maximoPara()`, ni `taxonomia-prendas.json`.
`conocimiento/negocio/reglas-de-pedido.md` llega a **R27**; v33 cita R28, R36, R42 y R48
como si existieran y arranca en R43.

**Consecuencia:** _"si algo de v32 no está implementado, impleméntalo primero"_ es, en
la práctica, **un prompt entero escondido en un renglón** (nueve tareas). Y hay un hueco
de numeración de 15 reglas (R28–R42) que hay que cerrar o renumerar antes de cargar nada.

### P6 — Rutas equivocadas en el prompt

v33 dice `datos/negocio/…`; el repo usa **`datos-reales/negocio/…`**. Aplica a
`colores-hilo.json`, `tamanos-logotipo.json`, `telas-muestra.json` y `limites-bordado.json`.

---

## BLOQUE 1 — Prerrequisitos (lo que hay que hacer antes de T1)

### T0.1 — Reconciliar la numeración de reglas R28–R42

**Objetivo.** Que R43–R52 se puedan cargar sin dejar un hueco de 15 números que
nadie pueda resolver después.

- [ ] Determinar si R28–R42 existen en `reglas-del-erp.md` o en algún prompt v32 no aplicado
- [ ] Decidir: cerrar el hueco documentándolo, o renumerar R43–R52 a R28–R37
- [ ] La decisión queda escrita en `reglas-de-pedido.md`, no solo en el commit
- [ ] Ninguna regla nueva referencia un número inexistente

### T0.2 — Fase 0: inventario (los 7 puntos del prompt), ≤30 líneas

**Objetivo.** Delimitar los archivos que se van a tocar y responder la pregunta que
decide la mitad de T5, sin escribir código.

- [ ] Cómo se guarda hoy el color de un bordado — ruta exacta _(esperado: `logo-alta.ts:43`, lista)_
- [ ] Catálogo de hilos en el repo — cuántos, qué forma, de dónde _(esperado: `colores-hilo.json`, esquema sin filas)_
- [ ] Extracción de colores existente — qué librería, qué devuelve _(esperado: `colorthief.ts`, propio, réplica del ERP)_
- [ ] **Cómo se representa hoy el logo: bitmap plano, SVG o capas** — decide el modo de T5
- [ ] Estado de v32 — lista de lo que falta _(esperado: falta todo)_
- [ ] Cómo se elige hoy la tela de muestra _(esperado: `logo-alta.ts:364`, `cve_tipotela`)_
- [ ] Qué se guarda hoy como output del logotipo — un objeto o disperso
- [ ] El reporte cabe en 30 líneas y cita rutas reales, no descripciones

### T0.3 — Implementar v32 (bloqueante, nueve tareas)

**Objetivo.** Que exista el piso sobre el que v33 apoya cinco de sus seis tareas.

- [ ] Las nueve tareas de v32 implementadas o explícitamente diferidas con razón escrita
- [ ] `limites-bordado.json` existe con su esquema
- [ ] `maximoPara()` existe y es la única vía para leer un máximo
- [ ] `taxonomia-prendas.json` existe
- [ ] El reporte de cobertura de v32 corre y emite salida
- [ ] Reporte aparte: qué de v32 quedó fuera y por qué

> **Si v32 no se implementa, T1, T2, T6 y la prueba de aceptación 9 no se pueden
> verificar.** Eso, o se recorta v33 a T3+T4+T5, que sí son autónomas.

### T0.4 — Capturar la línea base de la prueba del contraste ANTES de T3

**Objetivo.** No perder la evidencia del "antes", que T3 destruye al ejecutarse.

- [ ] Conteo de telas de muestra con **bordado normal**, capturado y fechado
- [ ] Conteo de telas de muestra con **dry action**, capturado y fechado
- [ ] Ambos guardados como evidencia antes de tocar `tecnicas.json`
- [ ] Nota del hallazgo: hoy `tecnicas.json` ya trae `"bordado dry" → limitaA: ["playera"]`

> El orden de eficiencia del prompt (§7) pone T3 al final. La prueba 6 exige cuatro
> conteos, dos de ellos previos al cambio. **Contradicción real: esta captura va primero.**

### T0.5 — Extraer del ERP lo que el prompt daba por inalcanzable

**Objetivo.** Convertir tres PENDIENTE en REAL usando el código que ya está descargado.

- [ ] `pvcatcolor` volcada a `colores-hilo.json` — clave, nombre, RGB
- [ ] Las claves por tamaño cargadas desde `catalogo-bordado/tamanos_logotipos.csv`
      (LG001A chico, LG001C mediano, LG001B grande, LG006B extra grande — **son REAL, no PENDIENTE**)
- [ ] Reglas de tela de muestra localizadas en el código del ERP (`cve_tipotela`), o declarado que no se hallaron
- [ ] Nada del código del ERP entra a este repo (regla de `ESTADO-Y-SIGUIENTE.md:31`)
- [ ] Anexo C marcado como obsoleto en el registro

---

## BLOQUE 2 — Las seis tareas del prompt, desglosadas

### T1 — Cargar los valores reales que ya tenemos

#### T1.1 · Tamaño chico 8 × 7.6 cm como REAL

**Objetivo.** Que la medida del logotipo chico salga de un dato con procedencia y no de
una constante en un componente.

- [ ] `tamanos-logotipo.json`, entrada `chico`: `ancho: 8`, `alto: 7.6`, `unidad: "cm"`
- [ ] Con `fuente` y `fecha` (Diego, 2026-09-15)
- [ ] Mediano, grande y extra grande siguen PENDIENTE en medida
- [ ] **Una sola ocurrencia de 8 y 7.6 en el repo**, en el archivo de datos (prueba 8)
- [ ] `grep -rn "7\.6" src/` no devuelve nada

#### T1.2 · Las posiciones: reconciliar, no inventar

**Objetivo.** Registrar el conteo que dictó Diego sin contradecir las 124 claves reales
que ya están en el repo.

- [ ] Escrito qué son las 12+3: casillas del dibujo de previsualización, **no** claves de catálogo
- [ ] Las 15 ranuras se crean como **capa de previsualización**, con `posicion` numerada y máximos en `null`
- [ ] Documentado el mapeo pendiente: ranura de dibujo → clave(s) del catálogo
- [ ] Ninguna ranura vacía sobrescribe ni oculta una fila de `posiciones_bordado.csv`
- [ ] Anotado que el catálogo real trae 124 claves / 22 de espalda para Polo Caballero

#### T1.3 · Campo `claveTamano`

**Objetivo.** Que la clave por tamaño exista en el esquema **y traiga su valor real**.

- [ ] Campo `claveTamano` agregado al esquema de tamaños
- [ ] Poblado desde `tamanos_logotipos.csv` por técnica × tamaño (no PENDIENTE — ver T0.5)
- [ ] Si se decide dejarlo PENDIENTE, queda escrito por qué, habiendo el dato

#### T1.4 · La nota fijo-vs-máximo

**Objetivo.** Que la ambigüedad viaje en el dato, no en la cabeza de quien lo cargó.

- [ ] Nota escrita en `tamanos-logotipo.json`: no se sabe si 8 × 7.6 es fijo o máximo
- [ ] El sistema lo trata como **máximo** hasta confirmación
- [ ] El placeholder en pantalla lo dice
- [ ] Pregunta agregada a `pendientes.md`
- [ ] Anotado: 8 × 7.6 **no aparece** como par de máximos en `posiciones_bordado.csv`, lo que
      apoya que es tamaño de logotipo y no límite de posición

#### T1.5 · Cobertura honesta

**Objetivo.** Que el reporte diga la verdad sobre lo que sabemos.

- [ ] El reporte de v32 imprime el conteo de posiciones conocidas y el % de restricciones cargadas
- [ ] Si se reconcilió con el catálogo, el denominador refleja **las dos capas**, no solo 15
- [ ] Salida del reporte guardada como evidencia

---

### T2 — Previsualización por posición con sus especificaciones

#### T2.1 · Previsualización por posición

**Objetivo.** Que la colaboradora vea **dónde queda** el logo, no que lea el nombre de una posición.

- [ ] Tocar un punto muestra la vista previa del logo en esa posición concreta de esa prenda
- [ ] Dos posiciones distintas producen **dos vistas distintas** de la misma prenda (prueba 7)
- [ ] La previsualización usa la medida real del logo, no un ícono fijo
- [ ] Sin cambios en el menú de v32; esto se suma

#### T2.2 · Ficha de especificaciones, siempre pegada a la previsualización

**Objetivo.** Que no exista una previsualización sin sus números al lado.

- [ ] Muestra los cinco campos de v32: grupo, tipo, descripción, talla, máximo por posición y pieza
- [ ] Muestra el aro compatible cuando se conozca (el CSV ya trae diámetros 11 y 13)
- [ ] **Nunca aparece la ficha sin previsualización ni la previsualización sin ficha**
- [ ] Verificado en viewport de iPad

#### T2.3 · Comparación de dos posiciones sin perder configuración

**Objetivo.** Que comparar no cueste rehacer el trabajo.

- [ ] Se pueden ver dos posiciones seguidas y volver, sin perder lo configurado
- [ ] El estado del bordado sobrevive al cambio de posición
- [ ] Ningún tap de los seis intocables se dispara al comparar

#### T2.4 · Marcado de "no validada"

**Objetivo.** Que una previsualización sin máximo cargado no afirme que el logo cabe.

- [ ] Con máximo PENDIENTE, la previsualización se ve marcada como **no validada**
- [ ] El marcado se distingue de un error y de una advertencia de producción
- [ ] Ese estado viaja a `pendientes[]` de la ficha (T6.2)

---

### T3 — Tela de muestra libre

#### T3.1 · Sacar la restricción del código a un archivo de datos

**Objetivo.** Que la regla se pueda cambiar sin tocar código.

- [ ] `datos-reales/negocio/telas-muestra.json` creado, con matriz de compatibilidad
- [ ] Por defecto **abierta**: cualquier logo en cualquier tela
- [ ] Estructura lista para reintroducir restricciones específicas
- [ ] Ninguna restricción tela ↔ prenda queda cableada en componentes

#### T3.2 · La técnica deja de filtrar la tela

**Objetivo.** Que elegir dry deje de costar opciones de muestra.

- [ ] Elegir _dry action_ ya no reduce la lista a playeras
- [ ] La lista de referencia es **la que hoy aparece con bordado normal**, no una inventada
- [ ] `tecnicas.json`: `"bordado dry" → limitaA: ["playera"]` deja de gobernar la tela de muestra
- [ ] Si la lista de bordado normal no está completa en el repo, se declara PENDIENTE con esquema

#### T3.3 · Separar los dos ejes

**Objetivo.** Deshacer el amarre que causó el problema de fondo.

- [ ] `telasCompatibles` — dónde se puede pedir la muestra — campo propio de la técnica
- [ ] `prendasAplicables` — dónde se puede usar el logo digitalizado — campo propio
- [ ] Cambiar uno **no altera** el otro (verificado)
- [ ] El `limitaA` actual se migra al campo correcto, no se duplica

#### T3.4 · Advertencia en vez de bloqueo

**Objetivo.** Que producción pueda marcar una combinación sin obligar a digitalizar de más.

- [ ] Combinación problemática → advertencia visible, **continuable**
- [ ] La advertencia se guarda en `telaMuestra.advertencias[]` de la ficha (T6)
- [ ] Ningún camino queda bloqueado por la matriz

#### T3.5 · Bitácora de combinaciones antes restringidas

**Objetivo.** Tener el dato para defender o revertir el cambio ante producción.

- [ ] Cada elección de una combinación antes restringida queda registrada
- [ ] La bitácora **no guarda datos personales** (regla dura del proyecto)
- [ ] Se puede leer el conteo sin abrir la base

#### T3.6 · Reversión por configuración

**Objetivo.** Que revertir tome minutos, no un despliegue de código.

- [ ] Cambiar la matriz a restringida en el JSON devuelve el comportamiento anterior
- [ ] Verificado corriendo, no leído
- [ ] Procedimiento de reversión escrito en el reporte

#### T3.7 · La nota obligatoria en el reporte

**Objetivo.** Dejar constancia de que se quitó una regla que alguien puso por algo.

- [ ] El reporte de T3 dice, con esas palabras, que se quita una restricción cuya razón no está documentada
- [ ] La reversión queda a un solo cambio de configuración
- [ ] Pregunta a `pendientes.md`: por qué existía esa restricción

#### T3.8 · La prueba del contraste

**Objetivo.** Convertir "que salgan más" en una prueba binaria.

- [ ] Los **cuatro conteos** capturados: normal antes, dry antes, normal después, dry después
- [ ] Después del cambio, **normal y dry tienen el mismo número de opciones**
- [ ] Elegir dry muestra telas que no son playeras, con captura

---

### T4 (P0) — Asignación automática de hilos

#### T4.1 · Extracción de paleta con agrupación nombrada

**Objetivo.** Que un degradado no produzca 40 hilos.

- [ ] Se extrae la paleta de la imagen **ya recortada** (T8 de v32)
- [ ] Tonos casi iguales se agrupan
- [ ] El umbral es una **constante con nombre**, no un número suelto
- [ ] Logo con degradado → agrupación razonable, verificada con captura
- [ ] Se reutiliza `colorthief.ts` / `paletaDelErp()`; no se escribe una segunda cuantización

#### T4.2 · Emparejamiento contra el catálogo

**Objetivo.** Que cada color del logo reciba su hilo candidato **con su distancia**.

- [ ] Cada color recibe candidato más cercano del catálogo y su distancia
- [ ] **Decisión D3 resuelta y escrita** (RGB del ERP vs. espacio perceptual — ver Bloque 4)
- [ ] Se reutiliza `hiloMasCercano()`; si se cambia el espacio de color, se conserva el
      resultado del ERP como comparación, no se borra
- [ ] Nunca se inventa un hilo que no esté en el catálogo

#### T4.3 · Todo llega como sugerencia

**Objetivo.** Que el sistema proponga sin afirmar.

- [ ] Cada asignación muestra: color del logo, hilo propuesto, clave, y **confianza**
- [ ] Las de baja confianza quedan marcadas para revisión
- [ ] Logo de tres colores → **tres** sugerencias, no una (prueba 1)
- [ ] Ninguna sugerencia se presenta como hecho

#### T4.4 · Confirmación explícita del conjunto

**Objetivo.** Que una persona firme el mapa, y una sola vez.

- [ ] El mapa no se da por bueno hasta un tap de confirmación
- [ ] Es **un tap del conjunto**, no uno por color
- [ ] Estado antes y después capturado (prueba 2)
- [ ] **Confirmar el mapa no confirma ni genera el bordado** — los seis taps intactos

#### T4.5 · Catálogo DEMO declarado

**Objetivo.** Que nadie confunda un catálogo de desarrollo con el de UNITAM.

- [ ] `colores-hilo.json` conserva su esquema: nombre + clave numérica + valor de color
- [ ] Si se usa catálogo de prueba, está marcado **DEMO** en el dato
- [ ] **La UI dice que el catálogo real no está cargado**
- [ ] El estado DEMO viaja a `pendientes[]` de la ficha y se imprime
- [ ] Contado en `REGISTRO-DE-DATOS.md`
- [ ] _(Preferible: hacer T0.5 y que esto no haga falta)_

---

### T5 (P0) — Herramienta manual de asignación por área

#### T5.1 · Buscador de hilo tolerante

**Objetivo.** Que ella encuentre el hilo como lo tenga en la cabeza.

- [ ] Busca por **clave o por nombre**
- [ ] Tolerante a parcial, sin acentos, sin importar mayúsculas (mismo criterio que v31)
- [ ] Muestra **el color** junto al resultado, no solo texto
- [ ] "1018", "rojo" y "ROJO 10" encuentran lo mismo (prueba 5)
- [ ] El RFC sigue sin indexarse (regla dura)

#### T5.2 · Definir qué es un "área" — y construir solo ese modo

**Objetivo.** No inventar un tercer modo.

- [ ] Reportado cuál aplica, con evidencia de la Fase 0
- [ ] Si hay capas o vector → el área es la capa o el trazo
- [ ] Si es PNG plano → el área es una región de color de la cuantización de T4
- [ ] **No se construye un modo que no corresponda**
- [ ] La ambigüedad de Diego (Anexo B #5) queda en `pendientes.md`

#### T5.3 · Asignación tocando

**Objetivo.** Invertir la carga: ella dice el hilo y dónde va.

- [ ] Con un hilo seleccionado, tocar un área la asigna
- [ ] Varias áreas pueden recibir el mismo hilo
- [ ] Asignar a dos áreas y ver ambas marcadas (prueba 3)
- [ ] Funciona con el dedo en viewport de iPad

#### T5.4 · Sugerido vs. manual, distinguible

**Objetivo.** Que diseño sepa en qué confiar.

- [ ] Cada área muestra si su hilo vino **sugerido** o **asignado a mano**
- [ ] Un área corregida se distingue visualmente de una sugerida
- [ ] La distinción **se conserva hasta la ficha impresa** (T6.3)
- [ ] La herramienta **corrige** el mapa de T4, no lo reemplaza

#### T5.5 · Sin áreas huérfanas

**Objetivo.** Que no salga a producción un logo con un área sin hilo.

- [ ] Con un área visible sin hilo, **no se puede confirmar el mapa**
- [ ] Las áreas faltantes se señalan en la previsualización
- [ ] Se ve **cuál** falta, no solo que falta (prueba 4)

#### T5.6 · Deshacer por asignación

**Objetivo.** Que un toque equivocado cueste un toque.

- [ ] Deshacer va asignación por asignación, con el patrón de v30
- [ ] Deshacer devuelve el área a su estado previo (sugerido o vacío), no la borra

---

### T6 — La Ficha de Logotipo

#### T6.1 · El objeto único

**Objetivo.** Que todo lo decidido viaje junto y nada se recalcule al imprimir.

- [ ] `FichaLogotipo` existe con los diez campos del prompt
- [ ] La impresión, el resumen en pantalla y lo que recibe diseño **leen de aquí**
- [ ] **Nada se recalcula al imprimir**
- [ ] Resumen en pantalla e impreso muestran exactamente lo mismo (prueba 10)
- [ ] Un logotipo completo produce **una sola ficha** con todos los campos poblados

#### T6.2 (P0) · `pendientes` obligatorio y honesto

**Objetivo.** Que nadie en producción reciba una ficha que parezca validada sin serlo.

- [ ] El campo `pendientes` es obligatorio
- [ ] Medida no validada por máximo PENDIENTE → aparece ahí
- [ ] Hilos de catálogo DEMO → aparece ahí
- [ ] Tela con advertencia → aparece ahí
- [ ] **Se imprime en el papel**, con captura de evidencia
- [ ] Una ficha con catálogo DEMO y máximos PENDIENTE **dice ambas cosas impresas**

#### T6.3 · `origen` por hilo hasta el papel

**Objetivo.** Que la distinción sugerido/manual no muera en la pantalla.

- [ ] Cada renglón de `mapaHilos` lleva `origen` y `confianza`
- [ ] Ambos se imprimen
- [ ] El payload al NT los conserva, o se documenta por qué no

#### T6.4 · Enlace automático al cobro de digitalización

**Objetivo.** Eliminar el enlace manual (R42).

- [ ] `digitalizacion: { requerida, tamanoAmarrado, enlazadaAlCobro }` poblado
- [ ] La ficha se enlaza sola al cobro; el enlace manual desaparece
- [ ] **El monto lo calcula el servidor vía cotizar** — `lib/cargos.ts` sin cambios
- [ ] Depende de T9.3 de v32: si no está, se reporta como bloqueado

---

## BLOQUE 3 — Tareas transversales (están en el prompt, pero nunca como tarea)

### T7 — Cargar R43–R52

- [ ] Las diez reglas en `conocimiento/negocio/reglas-de-pedido.md`
- [ ] **Separadas**: observadas (R43–R48, describen el ERP) vs. requisitos nuevos (R49–R52, cambian cómo se trabaja)
- [ ] R47.1, R47.2 y R47.3 incluidas como sub-reglas
- [ ] Cada una con fuente y fecha
- [ ] Numeración resuelta según T0.1

### T8 — Actualizar `REGISTRO-DE-DATOS.md`

- [ ] Conteo nuevo de REAL / PENDIENTE / DEMO (hoy 17/13/8 al 2026-09-11)
- [ ] Los datos nuevos de v33 clasificados
- [ ] Si T0.5 corre, varios PENDIENTE pasan a REAL y el conteo lo refleja

### T9 — Formato de importación del Anexo C

- [ ] `posiciones`: grupo, tipoPrenda, descripcion, talla, posicion, maxAncho, maxAlto, maxPorPieza, aro, claveTamano
- [ ] `hilos`: clave, nombre, valorColor
- [ ] `telas`: clave, nombre, prendasCompatibles
- [ ] Carga sin tocar código
- [ ] **Reconciliado con los CSV que ya existen** en `datos-reales/catalogo-bordado/`, no en paralelo

### T10 — Specs de Playwright de las 12 pruebas de aceptación

- [ ] Las 12 pruebas del §6 con spec propio
- [ ] Contra la app corriendo, viewport de iPad
- [ ] Los diez specs de `e2e/` existentes siguen pasando (prueba 12)
- [ ] La prueba 6 usa los cuatro conteos de T0.4 + T3.8

### T11 — RENO sin cambios de comportamiento

- [ ] Los evals de v29 y v30 pasan **idénticos** (prueba 11)
- [ ] Si RENO pregunta por hilos, **lee del mapa**
- [ ] **No se le agregan herramientas en este prompt**
- [ ] `src/lib/reno/guias/bordado.md` actualizada solo si el contrato de lectura cambió

### T12 — Regresión cero en lo intocable

- [ ] Los seis taps del flujo con bordado, intactos
- [ ] Flujo de cuatro pasos sin cambios
- [ ] `lib/cargos.ts`, `lib/firmas.ts`, CSP y rate limits **sin tocar**
- [ ] Los montos siguen viniendo del servidor
- [ ] `git diff --stat` confirma que esos archivos no aparecen

### T13 — Protocolo de reporte y entrega

- [ ] Reporte corto (≤12 líneas) **al cierre de cada tarea**, no uno solo al final
- [ ] Tabla de auditoría final con evidencia real, nunca "ya quedó" por haber leído el código
- [ ] Hallazgos fuera de alcance → **bloqueador con propuesta, sin implementar**
- [ ] Cada dato faltante → `pendientes.md` con la pregunta que lo resolvería
- [ ] Commit, push, deploy y **link del sitio** al cerrar (ciclo de entrega del proyecto)

---

## BLOQUE 4 — Decisiones que bloquean, y quién las contesta

Las seis del Anexo B siguen abiertas; agrego cuatro que salieron de leer el repo.
Ninguna se resuelve inventando.

| #   | Decisión                                                                  | Quién          | Qué rompe si se elige mal                                                                                                                                                                       |
| --- | ------------------------------------------------------------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | _"1 puede tener 10–15 posiciones"_: ¿prenda, sub-posición o grupo?        | Diego          | Si son sub-posiciones, **hay que rehacer el esquema de v32**                                                                                                                                    |
| D2  | 8 × 7.6: ¿fijo o máximo?                                                  | Diego          | Decide si el control de aro puede bajar de ahí                                                                                                                                                  |
| D3  | **Emparejamiento: RGB del ERP o espacio perceptual**                      | Diego / equipo | El prompt exige perceptual; el repo replica `FindClosestColorByRGB` a propósito. Cambiarlo **rompe la paridad con el ERP** — el NT propondría un hilo distinto al que propone el sistema actual |
| D4  | ¿Qué es un "área" para ellas: zona, elemento o capa?                      | Colaboradoras  | Define la herramienta entera de T5                                                                                                                                                              |
| D5  | ¿Las 12 de frente son el dibujo de previsualización o claves de catálogo? | Diego          | Decide si T1.2 crea 15 ranuras o mapea contra 124 claves                                                                                                                                        |
| D6  | ¿Las 12 son iguales para toda prenda, o son 12 en la del ejemplo?         | Diego          | El CSV solo cubre **Polo Caballero**; no sabemos del resto                                                                                                                                      |
| D7  | ¿Se implementa v32 completo, o se recorta v33 a T3+T4+T5?                 | Diego          | Cinco de seis tareas dependen de v32                                                                                                                                                            |
| D8  | _"se tendrían que digitalizar otros logos por ser…"_ — frase cortada      | Diego          | Se asume "otra técnica / otro tipo de prenda", sin darlo por hecho                                                                                                                              |
| D9  | ¿Cuántas digitalizaciones extra al mes por la restricción de tela?        | Colaboradoras  | **$160 × N** es el argumento económico de T3 ante producción                                                                                                                                    |
| D10 | _"máximo de cinco etapas del proyecto"_ — ¿qué son las etapas?            | Diego          | No se puede respetar un límite que no está definido                                                                                                                                             |

---

## BLOQUE 5 — Orden recomendado (corrige el §7 del prompt)

El prompt propone T1 → T4 → T5 → T6 → T2 → T3. Ese orden pierde la evidencia del
"antes" de T3 y arranca por lo que más depende de v32.

| Paso | Qué                                       | Por qué aquí                                                     |
| ---- | ----------------------------------------- | ---------------------------------------------------------------- |
| 1    | T0.2 Fase 0                               | Delimita todo y contesta D4                                      |
| 2    | T0.4 Línea base del contraste             | **Se pierde si se hace después de T3**                           |
| 3    | D1–D10 a Diego                            | Cuatro de ellas cambian el esquema                               |
| 4    | T0.1 Numeración + T0.5 Extracción del ERP | Convierte PENDIENTE en REAL antes de escribir recipientes vacíos |
| 5    | T0.3 v32 (o recorte de alcance, según D7) | Piso de T1, T2, T6                                               |
| 6    | **T4 → T5** (P0)                          | Son autónomas de v32 y son la función que pidió Diego            |
| 7    | **T3** (autónoma, alto valor, medible)    | Ya hay línea base; se paga sola en digitalizaciones              |
| 8    | T1 → T2                                   | Dependen de v32                                                  |
| 9    | T6                                        | Consume la salida de todas                                       |
| 10   | T7–T13                                    | Cierre, reglas, registro, specs, entrega                         |

---

## Resumen

| Bloque                          | Tareas      |
| ------------------------------- | ----------- |
| 0 · Correcciones de premisa     | 6 hallazgos |
| 1 · Prerrequisitos              | 5           |
| 2 · Las seis tareas desglosadas | 29          |
| 3 · Transversales               | 7           |
| 4 · Decisiones bloqueantes      | 10          |
| **Total de tareas atómicas**    | **41**      |

**Lo más importante de todo el análisis:** v33 ordena dejar en `null` datos que el repo
**ya tiene en 9 548 filas**, y ordena construir una función que **ya está construida con
fidelidad al ERP**. Resolver D3, D5 y D7 antes de escribir una línea evita destruir
trabajo real.
