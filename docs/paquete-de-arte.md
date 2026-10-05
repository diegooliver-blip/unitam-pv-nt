# El paquete de arte — lo que recibe Diseño

> **Cambio del 2026-10-04 · el arte es el RECORTE, no el vector.** Diego: «el
> vectorizado no nos sirve». Un vector trazado solo desde una foto muerde
> letras, mete halos y pierde blancos (ver la prueba de Burger King). Desde hoy
> la carpeta (`src/lib/paquete-arte/diseno.ts`) lleva, en este orden:
>
> 1. el original del cliente, intacto; si es AI/EPS/PDF/SVG/CDR se renombra
>    `…_VECTOR-DE-ORIGEN_usar-este.<ext>`;
> 2. `logo-recorte.png` — **el arte para trazar en Wilcom**: el recorte enderezado
>    a resolución nativa, sin agrandar, con la medida del ajuste en `pHYs`;
> 3. `logo-limpio.png` — sin fondo, con aviso: puede comerse blancos internos;
> 4. `logo-colores-planos.png` — el limpio llevado a los hilos propuestos;
> 5. `transformacion.png`, `ficha-logotipo.json` y `hoja-de-arte.pdf`;
> 6. `borrador-vectorial-opcional/logo.svg|pdf` **sólo** si la compuerta dijo «fiel».
>
> Ya no van `logo-planos.png` (render del vector a ≥ 8000 px) ni el escalado
> Lanczos `_NO-VECTORIAL`, y el nombre de la carpeta toma la medida del ajuste
> por posición. Lo que sigue describe la carpeta anterior, que se conserva como
> `prepararPaqueteVectorial` para las pruebas de sus derivados. Lo que NO se
> automatiza (underlay, tirón, secuencia, trims, texto chico, gorra) no cambia.

## Qué cambia

Hoy el área de Diseño recibe **una imagen**: el JPEG opaco de 350 px de lado que
guarda el ERP. Con eso abren Wilcom, se van a 2000 % o 3000 % de zoom para
encontrar los límites del logotipo y, en la práctica, lo redibujan. Las primeras
dos horas de su trabajo son recuperar información que el mostrador ya tenía y
tiró.

A partir de aquí reciben **una carpeta**: el vector a tamaño real con una capa
por color, sus derivados, el original intacto, la tira de la transformación, la
ficha completa y una hoja de una página que se puede leer sin abrir nada más.

Lo que **no** cambia: esto no digitaliza el bordado. Ver [Lo que este paquete NO
hace](#lo-que-este-paquete-no-hace). Está escrito también dentro de la hoja de
arte, porque la hoja es lo único que llega hasta la máquina.

## La carpeta

El nombre sale de datos, nunca de la hora:

```
<código>_<cliente>_<técnica>_<ancho>x<alto>mm
25377_TRANSPORTES-DEL-GOLFO-S-A-DE-C-V_BORDADO_77x76mm
```

Dos veces el mismo arte producen el mismo nombre. Eso es lo que permite
encontrar un arte seis meses después sin base de datos, y comparar dos entregas
para saber si de verdad cambió algo. La medida del nombre es la del **vector**,
que es la que Wilcom va a leer. Sin nombre de cliente dice `CLIENTE-PENDIENTE` y
lo levanta como pendiente; no se inventa un cliente para que el nombre se vea
completo.

El contrato vive en `src/lib/paquete-de-arte.ts` (`PaqueteArte`,
`ARCHIVOS_DEL_PAQUETE`, `carpetaDelPaquete`). Quien lo cumple es
`src/lib/paquete-arte/`.

## Qué es cada archivo

| Archivo               | Qué es                                                                                                                                                                                                                                                | Para qué sirve                                                                                                              |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `logo.svg`            | **El vector canónico, encuadrado.** Curvas cúbicas del compilador, en milímetros, a la medida del ajuste, un `<g>` por color, sin transformaciones ni bitmaps. `viewBox` = caja de la tinta + 2 mm parejos. El hilo viaja dentro (`data-hilo-clave`). | Es el archivo que se importa a Wilcom. Todo lo demás es una copia de éste en otro formato.                                  |
| `logo.pdf`            | El mismo vector, en PDF, con las cúbicas como cúbicas (operador `c`). La página mide lo que el SVG: el arte más el margen.                                                                                                                            | Para Illustrator, CorelDRAW o quien no lea SVG. Impreso al 100 % se mide con una regla.                                     |
| `logo.eps`            | **Normalmente no está.** Ver [Los huecos declarados](#los-huecos-declarados).                                                                                                                                                                         | —                                                                                                                           |
| `logo-planos.png`     | El vector renderizado **desde las curvas**, fondo transparente, mismo marco y margen que el SVG, ≥ 8000 px de lado largo y ≥ 1200 ppp. Trae `pHYs`, así que se importa a tamaño real.                                                                 | Para ver el arte sin abrir un editor vectorial y para pegarlo en un correo.                                                 |
| `original.*`          | **El archivo del cliente, intacto**, con su extensión real.                                                                                                                                                                                           | Si algo no cuadra, es contra esto que se compara. No se recorta, no se reencoda.                                            |
| `transformacion.png`  | La tira: original → recorte → fondo elegido → vector, con rótulos.                                                                                                                                                                                    | Es lo que cuenta la historia. Sin ella, la conversación es «esto no se parece»; con ella es «en el paso 3 se fue tal cosa». |
| `ficha-logotipo.json` | La Ficha de Logotipo entera, más la carpeta, la lista de archivos y los pendientes.                                                                                                                                                                   | Para leer los mismos datos de la hoja sin confiar en que la hoja se imprimió completa.                                      |
| `hoja-de-arte.pdf`    | Una página: pendientes en rojo, el logotipo a tamaño real con regla en milímetros, la tabla de hilos con su muestra de color y las advertencias de bordabilidad con su medida.                                                                        | Es lo que se imprime y se lleva a la máquina.                                                                               |

Un archivo que no se pudo generar **no aparece en la lista** y su motivo sube a
`pendientes`. La lista de `archivos` es la lista real de la carpeta; lo que
falta se explica, no se disimula dejándolo en la lista.

## El arte para trabajarlo a 3000–4000 %

Diseño abre el arte a 3000 o 4000 % de zoom. A ese zoom se nota todo: un
lienzo más grande que el logotipo, un margen chueco, un PNG escalado desde
350 px, un halo gris alrededor de cada color. El paquete quita esas cuatro cosas
(`src/lib/paquete-arte/entregable.ts`).

**El marco.** `logo.svg`, `logo.pdf` y `logo-planos.png` tienen el **mismo**
marco: la caja de la tinta, calculada con los extremos exactos de las curvas (no
con los puntos de control, que se salen), más **2 mm** transparentes en las
cuatro orillas. El logotipo queda centrado por construcción. El encuadre **no
toca un solo nodo ni la escala**: sólo cambia el `viewBox` y el `width`/`height`
en mm de la raíz. La medida de la tinta es la que decidió el ajuste. Si no
coincide (±0.1 mm), sube un pendiente y no se corrige.

**La regla de resolución del PNG.** En Wilcom, 100 % es tamaño real (≈ 96 ppp
de pantalla). A 4000 %, un milímetro ocupa ≈ 151 px de pantalla. La regla es:

- lado largo **≥ 8000 px** y **≥ 1200 ppp** al tamaño real, lo que dé más;
- tope de **64 MP** desde el vector. Se pinta por franjas de 64 renglones y se
  comprime mientras se pinta, así que la memoria depende del ancho, no del área:
  cabe en un iPad;
- si el tope manda (logotipos de más de ~20 cm), la resolución real se
  **declara** (`topeAplicado`), en el JSON y en la hoja.

Medido en el emblema de prueba (67.4 × 76 mm de tinta, 71.4 × 80 mm con
margen): **7139 × 8000 px, 2540 ppp, 440 KB, ≈ 2.3 s** de render en Node. A 4000 %
cada píxel del PNG ocupa ≈ 1.6 px de pantalla.

**Sin halo.** Las orillas se componen con alfa recto (no premultiplicado): un
píxel a medio cubrir conserva su color en vez de irse al negro del fondo vacío.

**El manifiesto.** `ficha-logotipo.json → entregables` trae el `viewBox`, las
medidas en mm (con y sin margen), el margen, cúbicas y rectas, y del PNG los
píxeles, los ppp y los px/mm reales, el origen (`vector` o `raster-escalado`),
el tope y el peso. La hoja de arte imprime lo mismo debajo del logotipo.

## De dónde sale cada imagen, y cuál aguanta el zoom

`src/lib/paquete-arte/salidas.ts`. Dos salidas, y ninguna sale del recorte ruidoso de la foto
si hay un vector que pasó la compuerta de fidelidad (`fuenteDelArte`: «fiel» o «no-aplica»).

- **Diseño.** `logo.svg` (evenodd, sólo `M L C Z`, una capa por color, sin metadatos) y
  `logo-planos.png` renderizado desde las curvas, transparente, margen de 2 mm parejo. La regla
  pedida era ≥ 600 ppp y ≥ 4000 px; la del módulo es más alta (≥ 1200 ppp y ≥ 8000 px, tope
  64 MP) y se queda: un pecho de 8 cm sale a ≈ 7100 × 8000 px, ≈ 2500 ppp.
- **Si el vector NO es fiel**, el primer pendiente dice `FUENTE PARA DISEÑO: EL ORIGINAL` y
  `entregables.fuente` = `original`: el vector va como referencia técnica, no para calcar.
- **ERP.** `rgbaDelErpDesdeVector`: 350 px de lado mayor, opaco sobre blanco, 1 px parejo por
  orilla (07-formato-del-arte.md: el arte real viene recortado al píxel, tolerancia 1 px).
  _Pendiente:_ `alta-nt/imagen.ts` y las pantallas que la llaman todavía reducen el recorte; hay
  que pasarles el SVG y la fidelidad. Está fuera de este módulo.
- **Zoom (`pruebaDeZoom`).** Ventana de 256 × 256 px en el borde de una letra: el PNG ampliado por
  vecino más cercano contra el SVG pintado a la escala de pantalla (Wilcom 100 % ≈ 96 ppp). Un
  pecho de 8 cm aguanta 2500 % (0.95 px de pantalla por px del PNG). A 4000 %, o en una espalda
  de 30 cm a 2500 % (el tope de 64 MP deja 672 ppp → 3.6 px por px), ya no. **Para zoom extremo,
  la fuente es el SVG.** El PNG es su render.

## Cuando no hay vector

Si en la parada 3 del portal se rechazó el vector, o el trazo no salió
(`eleccion-del-arte.ts`), el arte que viaja es un ráster. Igual se arma carpeta
(`prepararPaqueteSinVector`, `src/lib/paquete-arte/sin-vector.ts`), pero **no se
parece a la del vector a propósito**:

- el nombre termina en `_NO-VECTORIAL`;
- no hay `logo.svg` ni `logo.pdf`. No se envuelve un ráster en un SVG para que
  parezca vector;
- el PNG se llama `logo-escalado-NO-VECTORIAL.png`. Se recorta a la tinta (si
  trae transparencia), se agranda con **Lanczos-3 por pasos de ×2 como máximo**
  (nunca vecino más cercano), se centra con el mismo margen de 2 mm y lleva
  `pHYs`. Su tope es de **16 MP**, porque el escalado sí necesita la imagen
  entera en memoria y agrandar un ráster no le agrega información;
- la declaración del portal («se rechazó el vector, confianza nn %») es el
  **primer** pendiente, y «no vectorial, escalado» el segundo. Van en rojo en la
  hoja y en el JSON va `vectorial: false`.

La medida sale de la ficha: su `tamano` y, si viene vacío, la `medidaFinal` de
las posiciones. Sin medida, el PNG no declara ppp ni mm, y se dice.

## La hoja de arte, y por qué está en ese orden

1. **Los pendientes, en rojo, hasta arriba.** Antes del logotipo. Si los hilos
   salieron de un catálogo de prueba, si la medida no se validó contra el ERP, si
   la conversión a vector no se pudo declarar fiel: quien va a bordar tiene
   derecho a saberlo **antes de mirar nada**. Enterarse después de montar el aro
   es enterarse tarde. Una hoja que calla lo que no sabe es peor que no tener
   hoja, porque se le cree.
2. El logotipo **a tamaño real**, con regla en milímetros. Si no cabe a tamaño
   real, la hoja dice «REDUCIDO AL nn % · NO medir sobre el papel» en rojo, en vez
   de encoger el logotipo en silencio.
3. Identificación: carpeta, código, técnica, tamaño, tela de muestra,
   digitalización, posiciones con su medida y su «NO VALIDADA» cuando aplica.
4. Hilos por capa, con la muestra de color, el área en mm² y la clave de hilo —o
   `PENDIENTE` con su razón, que es lo que hay hoy.
5. Bordabilidad: cada advertencia con la medida real que la disparó («a 7.7 cm de
   ancho, la parte más delgada queda de 0.5 mm»).
6. La tira de la transformación.
   (Debajo del logotipo, los archivos: marco, margen, px y ppp reales.)
7. Lo que este paquete NO hace.

## Cómo se abre en Wilcom

Wilcom EmbroideryStudio trabaja con dos lados: el de gráficos vectoriales
(CorelDRAW integrado) y el de bordado. El camino es siempre el mismo, aunque los
nombres exactos de menú cambian entre versiones —e3, e4, e4.5— así que aquí va el
camino, no el clic:

1. **Entrar por el lado vectorial**, no por el de bordado. Se importa `logo.svg`
   (o `logo.pdf`) como arte gráfico. Importarlo como imagen de fondo sería volver
   al problema que este paquete resuelve.
2. **El texto ya viene en curvas.** No hay fuentes que falten ni texto que se
   sustituya solo. Lo que era una letra es un contorno.
3. **Los colores ya vienen separados.** Cada `<g id="color-N">` es una región y
   una región es un hilo. Sobre píxeles había que adivinar qué mancha era qué;
   aquí no hay nada que adivinar. El orden de las capas es **por área, de mayor a
   menor** —los fondos grandes primero—; es un punto de partida razonable, **no**
   una secuencia de producción.
4. **Convertir vectores a bordado** con la herramienta de conversión/auto-
   digitalizado, capa por capa, decidiendo relleno o satín según el área que la
   hoja de arte ya trae medida en mm².
5. **No redimensionar después de convertir.** El SVG viene a la medida final a
   propósito: Wilcom aplica densidades de puntada al convertir, y escalar después
   multiplica la densidad contra el archivo. Si la medida tiene que cambiar, se
   cambia **antes** de convertir, o se vuelve a generar el paquete con la medida
   nueva.

## Lo que este paquete NO hace

Esto es lo que se descubre en la primera entrega si se promete de más, así que va
escrito aquí y también impreso en la hoja:

- **Underlay.** No se genera. Lo decide el digitalizador según tela y densidad.
- **Compensación de tirón.** No se aplica. Depende de tela, entretela y máquina.
- **Secuencia de bordado y trims.** El orden de las capas es por área, no es un
  orden de producción. Los saltos y cortes no existen en este paquete.
- **Texto chico.** Las letras por debajo del mínimo bordable se **advierten**, con
  su medida; no se arreglan ni se agrandan.
- **Gorras.** La lógica de gorra —dirección de bordado, arranque desde el centro,
  límites del campo del aro de gorra— no está contemplada en ninguna parte.
- **Un archivo de bordado terminado.** No hay EMB ni DST. Ninguna herramienta de
  2026 los resuelve con calidad de producción sin un digitalizador encima.

Lo que se quita es la parte mecánica —redibujar el logotipo, medirlo, separar los
colores, adivinar la medida—. El oficio se queda donde está.

## Los huecos declarados

Ninguno se rellena a ojo. Todos salen impresos.

- **El EPS nace en `null`.** Escribirlo requiere Ghostscript o Inkscape y en esta
  máquina no hay ninguno; no se entrega un archivo que nadie pudo abrir para
  comprobar. En su lugar va `logo.pdf`. Y no se finge un `.ai`: un `.ai` moderno
  **es** un PDF por dentro, así que renombrar el PDF sería exactamente la clase de
  mentira pequeña que quema la confianza de Diseño en una sola entrega.
- **Los hilos no traen clave.** El catálogo real de hilos (los IRIS del NT) tiene
  el color vacío: no hay un solo RGB con el que emparejar, así que el sistema
  **no propone hilo**. La tabla de la hoja dice `PENDIENTE · lo elige Diseño` y por
  qué; no deja la columna en blanco como si nadie hubiera decidido.
- **Los umbrales de bordabilidad son fuente externa sin confirmar.**
  `datos-reales/negocio/bordabilidad.json` sale de documentación publicada de
  Wilcom y de guías de digitalizadores; **nadie los ha medido en las máquinas de
  UNITAM**. Toda salida lleva esa marca, al pie de la hoja y en las advertencias.
- **No hay borrador de puntadas.** No hay motor de digitalización ni licencia de
  uno. `borradorPuntadas` sale en `null` y el paquete lo dice; no se inventa un
  conteo de puntadas ni un DST que nadie generó. La interfaz
  (`BorradorDePuntadas`) queda descrita en el contrato para el día que haya motor.
- **La medida puede no estar validada.** Cuando la posición no tiene máximo
  capturado en el ERP se usa el lienzo por omisión —el tamaño «chico» real del
  catálogo, 8 × 7.6 cm— y sale `validado: false`, con su pendiente.
- **El canal de entrega no está decidido.** Carpeta compartida, correo o un campo
  del ERP: todavía no se decide. Mientras tanto el paquete se deja en disco y se
  lista; `EntregaDelPaquete` lo contempla y `zipDelPaquete` produce el zip.

## Cómo se arma, desde código

```ts
import { prepararPaquete, zipDelPaquete } from "@/lib/paquete-arte";

const listo = await prepararPaquete({
  ficha, // la Ficha de Logotipo: la ÚNICA fuente
  arte, // el ArteVectorial que salió del compilador
  cliente: "TRANSPORTES DEL GOLFO S.A. DE C.V.",
  original: { nombre: "original.png", bytes },
  imagenesDeLaTira: { original, recorte, fondo },
});

listo.paquete.carpeta; // 25377_TRANSPORTES-..._BORDADO_77x76mm
listo.paquete.pendientes; // lo que va en rojo hasta arriba de la hoja
listo.contenidos; // [{ nombre, mime, bytes }] — la carpeta real
await zipDelPaquete(listo);
```

**Nada se recalcula al empaquetar.** La Ficha es la única fuente de lo que se
sabe del pedido y el vector es la única fuente de la geometría: aquí no se vuelve
a medir, no se vuelve a emparejar un hilo y no se vuelve a decidir un fondo. Se
copia y se declara. Recalcular es como se producen dos verdades del mismo pedido,
y la segunda siempre aparece cuando ya se bordó con la primera. Lo único que se
produce al empaquetar son escrituras del mismo dato en otro formato —y la lista
de las que no se pudieron escribir.

Si la Ficha declara un tamaño y el vector mide más, el paquete **no elige**: sube
un pendiente que dice que no coinciden y que hay que decidir cuál manda.

## Dónde está cada cosa

| Archivo                                   | Qué resuelve                                                                   |
| ----------------------------------------- | ------------------------------------------------------------------------------ |
| `src/lib/paquete-arte/armar.ts`           | Arma el `PaqueteArte`, levanta los pendientes y produce la carpeta completa.   |
| `src/lib/paquete-arte/hoja.ts`            | La hoja de arte de una página, y el orden de sus bloques.                      |
| `src/lib/paquete-arte/derivados.ts`       | PDF y PNG del vector; el acta del EPS que no se pudo escribir.                 |
| `src/lib/paquete-arte/entregable.ts`      | El encuadre del SVG, la regla de resolución y el PNG grande por franjas.       |
| `src/lib/paquete-arte/escalado.ts`        | Lanczos-3 por pasos para el ráster elegido cuando no hay vector.               |
| `src/lib/paquete-arte/sin-vector.ts`      | La carpeta `_NO-VECTORIAL`, con su declaración primero.                        |
| `src/lib/paquete-arte/transformacion.ts`  | La tira de cuatro paneles.                                                     |
| `src/lib/paquete-arte/raster.ts`          | Lee el SVG con sus cúbicas y a su medida física; lo pinta por franjas.         |
| `src/lib/paquete-arte/pdf.ts`             | Escritor de PDF mínimo: sin dependencias nuevas.                               |
| `src/lib/paquete-arte/png.ts`             | PNG y deflate con `CompressionStream`, el mismo código en Node y en la tablet. |
| `src/lib/paquete-arte/zip.ts`             | El zip, determinista: sin la hora adentro.                                     |
| `src/lib/paquete-arte/desde-compilado.ts` | Pega las piezas del compilador en un `ArteVectorial`, sin rellenar huecos.     |
| `evals/datos/reglas-paquete-arte.ts`      | Las reglas de arriba, probadas. `npm run datos:probar:todo`.                   |
