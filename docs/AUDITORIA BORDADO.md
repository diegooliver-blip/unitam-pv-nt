# Auditoría de funcionalidad · sección de bordado

**Fecha:** 21 de septiembre de 2026 · **Commit auditado:** `fbfeb7f`
**Pregunta del encargo:** ¿se ve claro el antes y el después de lo que se le hizo al
arte, desde que lo recibimos hasta que lo ajustamos, y sale en el formato que el punto
de venta necesita?

**Cómo se hizo:** dos frentes. El código contra las reglas del ERP, y la aplicación
corriendo con un PNG real de 1400 × 900 px en pecho izquierdo sobre una bata, recorrida
entera hasta el renglón cobrado. Todo lo que dice "medido" se vio en pantalla.

**Veredicto corto:** el ANTES y el DESPUÉS del arte están, y son honestos. Lo que **no**
está es la otra mitad del encargo: **el pedido nunca dice en qué formato sale el
logotipo, nunca arma lo que el NT espera recibir, y tira el contorno que acaba de
trazar.** Además hay un aviso que le miente a mostrador sobre lo que se está cobrando.

---

## Lo que sí funciona

| Qué                                  | Dónde                                                  | Estado                                                                                                                                                                                                              |
| ------------------------------------ | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| El "antes" es de verdad el crudo     | `RecibimosTuLogo.tsx:104-107`, `Paso3Bordado.tsx:1458` | **Correcto.** `arteComoLlego` se fija antes de llamar a `prepararElArte`. Medido: la ficha dice 1400 × 900 px, 14:9, PNG · 8 KB, "fondo opaco — se quita al ajustar".                                               |
| Los hilos se leen solos al recibir   | `RecibimosTuLogo.tsx`                                  | **Correcto.** 3 colores con su clave IRIS y su confianza, y el aviso de que el catálogo de color es de prueba.                                                                                                      |
| El antes/después dentro del bastidor | `EstudioDeBordado.tsx`                                 | **Correcto.** El botón Antes/Después cambia el arte dentro del aro y rotula "Así lo subió el cliente".                                                                                                              |
| La bitácora de lo que se le hizo     | `logo-imagen.ts`, 7 pasos en pantalla                  | **Correcto y completo.** Lienzo de 350 px, separación de fondo, contorno de 13 puntos, recorte a 140 × 110, PNG de 560 × 440 con alfa, vista con puntada. Cada renglón trae si es regla del ERP o decisión nuestra. |
| `soloElArte` no esconde nada         | `logo-imagen.ts:481,710,736,829`                       | **Verificado limpio.** Suprime solo los tres renglones anunciados (posición, aro, medida) y no toca la separación de fondo, el trazado ni el recorte.                                                               |

---

## Hallazgos, por daño

### 1 · GRAVE — El contorno que se traza nunca sale del estudio

`logo-imagen.ts` mide el arte de verdad: traza el contorno en píxeles, lo encaja en el
aro y produce `vertices`, `segmentos`, `aro`, `claveTamano`, `reparos`, `dudas` y
`confianza`.

`EstudioDeBordado.tsx:770-774` (`onUsar`) se queda con **dos cosas**: el PNG y el
ancho/alto en cm. Todo lo demás se tira.

Esos cm se vuelven a procesar con **otra función que se llama exactamente igual**
—`ajustarLogotipo` de `ajuste-logo.ts`, sin relación con la de `logo-imagen.ts`— y es
ese segundo cálculo el que se muestra en la franja y el que se cobra
(`ajuste-logo.ts:322-361`, `EstudioDeBordado.tsx:469-508`).

**Por qué importa, con la regla citada.** `conocimiento/negocio/reglas-del-erp.md:176`:
el logo debe traer contorno capturado, y si el aro guardado es 0 o mayor al de la
posición, **el ERP borra el contorno**. Hoy no habría contorno que mandar: en
`Paso3Bordado.tsx` nunca se guarda `segmentos` ni `vertices` de un logotipo real del
pedido — solo sobrevive un conteo de puntos para la vista previa (línea 1327).

### 2 · GRAVE — El XML que el NT espera nunca se arma en una venta real

`EnvioAlSistema.tsx` es quien corre `armarSolicitud` y `faltaParaSolicitar`
(`logo-alta.ts`) contra los segmentos, el aro y la clave. Está montado **solo** en
`src/routes/logotipo.tsx:192`, la ruta suelta de demostración.

Medido con grep sobre el flujo real: `EnvioAlSistema` y `FichaDelLogotipo` no se
importan en ningún componente del pedido. **Un pedido levantado en la tablet jamás
ejercita las reglas de rechazo del ERP contra la medida que sí se va a cobrar.**

### 3 · GRAVE — El pedido nunca dice en qué formato sale el logotipo

Medido en pantalla: la pestaña **3 · "Lo que quedó"** —el cierre del estudio— enseña
técnica, dónde va, medida final, máximo de la posición, bastidor, tamaño y clave,
precio e hilos. **No enseña el arte, y no dice una palabra del archivo.** Ni formato, ni
tamaño en píxeles, ni que lleva canal alfa, ni qué viaja al sistema.

La ruta `/logotipo` sí tiene ese renglón ("FORMATO · PNG 560 × 438") y su sección de
envío. El flujo de venta no.

### 4 · MEDIO — Se produce el archivo de Diseño, no el de mostrador

`prepararParaElErp` (`logo-imagen.ts:267-348`) genera únicamente el PNG con alfa, margen
cero, hasta 4000 px: es el formato de la **muestra ya digitalizada**, el `<clave>.png`
que deposita Diseño/Bordados (`conocimiento/logotipo/02-almacenamiento-y-formato.md:294`).

Nunca produce el `<sucursal>\<clave>.jpg` a 350 px aplanado, que la misma tabla
(línea 293) describe como _"la base de TODO: medición, selección de hilos, impresión del
pedido"_ — o sea, el que sube mostrador.

El código declara esto como decisión consciente (`logo-imagen.ts:140-268`), no como
descuido. Pero sigue abierto: **entregamos el archivo de la otra mitad del proceso.**

### 5 · MEDIO — Un aviso que miente sobre lo que se está cobrando

Medido en la app, bata con logo de pecho izquierdo, técnica Bordado dry action, tamaño
Chico. En pantalla:

> Bordado dry action Chico son **3 artículos distintos** en la lista de precios y se
> está cobrando **LOGOTIPO BORDADO CUBREBOCAS PAQ/5**. Confírmalo con tu asesor antes de
> cerrar.

**Es falso.** Comprobado ejecutando las dos rutas de código:

|                           | Artículo                                     | Precio     |
| ------------------------- | -------------------------------------------- | ---------- |
| Lo que dice el aviso      | `LG018A` · LOGOTIPO BORDADO CUBREBOCAS PAQ/5 | —          |
| Lo que de verdad se cobra | `LG001A` · LOGOTIPO BORDADO CHICO            | **$29.31** |

El aviso pinta `articulosDe(tipo, tamaño)[0].descripcion` —el primero de la lista sin
ordenar— mientras el cobro sale de `claveLogotipo`/`precioBordado`
(`bordado.ts:258-270`), que resuelven por `servicioLogo` y aciertan.

Pasa en las seis combinaciones ambiguas:

| Técnica / tamaño   | Dice el aviso     | Cobra de verdad |
| ------------------ | ----------------- | --------------- |
| Bordado Chico      | CUBREBOCAS PAQ/5  | `LG001A` $29.31 |
| Bordado Mediano    | SERVILLETA PAQ/25 | `LG001C` $47.41 |
| Bordado Grande     | SERVILLETA PAQ/25 | `LG001B` $91.38 |
| Dry action Chico   | CUBREBOCAS PAQ/5  | `LG001A` $29.31 |
| Dry action Mediano | SERVILLETA PAQ/25 | `LG001C` $47.41 |
| Dry action Grande  | SERVILLETA PAQ/25 | `LG001B` $91.38 |

**Por qué es peor que un texto mal puesto.** El aviso manda a la vendedora a corregir un
precio que está bien. Si le hace caso y lo "arregla", rompe un cobro correcto. Y el
comentario del código que lo acompaña (`Paso3Bordado.tsx:998-1000`) afirma que "la
plataforma cobra el primero" — que tampoco es cierto.

### 6 · MENOR — La comparación lado a lado está escondida

La comparación antes/después **con el contorno dibujado encima** existe y es la más
clara de todo el flujo (`AjustarLogotipo.tsx:416-539`), pero dentro del estudio vive
cerrada tras el acordeón "Retoca el arte" (`EstudioDeBordado.tsx:797-831`). Hay que
saber que está ahí y abrirla.

---

## Qué haría, en este orden

1. **El aviso (§5).** Es el más barato y el que está mintiendo hoy en mostrador. Que
   diga la clave que devuelve `claveLogotipo`, y que el texto avise de la ambigüedad sin
   afirmar un cobro falso. Corregir también el comentario.
2. **Guardar el contorno (§1).** Que `onUsar` conserve `segmentos`, `vertices`, `aro` y
   `confianza` en la partida. Sin eso, §2 no se puede cerrar.
3. **Montar el envío al sistema en el flujo (§2 y §3).** La pestaña "Lo que quedó" es su
   sitio natural: ahí se cierra el estudio y ahí falta decir qué sale y en qué formato.
4. **Abrir la comparación por omisión (§6).**
5. **Decidir el archivo de mostrador (§4)** con UNITAM. Es la única que no se puede
   resolver desde aquí.

---

## Lo que no se pudo verificar

- Si `Spu_SolLogInsertaNvoLog` aceptaría el XML tal como lo arma `xmlDeContorno`: el
  código del ERP está fuera de este repositorio. Solo se pudo cotejar contra
  `conocimiento/` y las suites de `evals/`.
- Si `confianza` (`logo-imagen.ts:939-949`) llega a algún lado del flujo real. Dado el
  hallazgo 1 es probable que no, pero no se confirmó con búsqueda exhaustiva.
- Queda abierta de antes la discrepancia declarada en `ajuste-logo.ts:452-471`: el
  encaje con aro usa el lado mayor (regla literal del ERP) mientras `escalarAlMaximo`
  inscribe en el círculo. Es pregunta para UNITAM, no defecto de código.
