# Pruebas que solo se pueden hacer con el aparato en la mano

Hay cosas que ningún agente puede verificar desde una terminal: si un celular
real lee el QR estando en otra red, si el Safari del iPad más viejo de la flota
aguanta, si el vector se abre bien en la Wilcom de Diseño. Playwright puede
imitar un iPad; no puede ser uno.

Este documento existe para que esas pruebas no se den por buenas. **Una prueba
de esta lista que nadie corrió se reporta como "pendiente en dispositivo", nunca
como hecha.** Cada una tiene su sustituto automatizable, que se corre *además*,
no *en lugar de*.

Cómo se usa: se corre la prueba, se llena la columna de resultado con la fecha y
quién la hizo, y eso se pega en la tabla de auditoría de la etapa.

---

## D1 · El QR desde un celular de verdad, en otra red

**Por qué no se puede automatizar:** el fallo que buscamos es exactamente el que
no aparece en una sola máquina. El almacén del relevo vive en la memoria del
proceso; en producción el celular y la tablet pueden hablar con instancias
distintas. Una prueba local siempre pasa, y por eso engaña.

**Qué hace falta:** un iPad o una laptop con la aplicación abierta en
producción, y un celular con **los datos móviles encendidos y el WiFi apagado**
— tiene que estar en otra red, ese es el punto de la prueba.

### Antes de salir al mostrador: el almacén compartido

Desde el 2026-10-05 el almacén del relevo en producción es el **Blob store
privado de Vercel «unitam-relevo-logo»** (variable `BLOB_READ_WRITE_TOKEN`,
ya creada en Production/Preview/Development). Supabase sólo se usa si algún día
existe `SUPABASE_SERVICE_ROLE_KEY` con la migración `..._relevo_logo.sql`.

Las pantallas **ya no avisan** de la configuración (decisión de Diego,
`docs/DEFINIDO-POR-DIEGO.md`). Para saber si falta algo, mira los logs de
funciones del despliegue en Vercel y busca líneas `[relevo]`: «no tiene almacén
compartido» o «Vercel Blob está configurado pero no contestó». Si salen, es
configuración y no hay nada que depurar en el código. El pre-chequeo completo
está en el encabezado de `e2e/v36-qr-relevo.spec.ts`.

**Pasos**

1. En la tablet, abre un pedido y llega a la parte del bordado hasta que aparezca
   el QR.
2. Anota la hora exacta.
3. Con el celular en datos móviles, apunta la cámara al QR y abre el enlace.
4. Comprueba que la página de subida carga y dice a qué sucursal pertenece.
5. Toma una foto de un logotipo cualquiera, o elige una de la galería, y súbela.
6. **Sin tocar la tablet**, mira cuántos segundos tarda en aparecer la imagen ahí.
7. Repítelo **tres veces**, con tres imágenes distintas. Una sola vez no prueba
   nada: el fallo por instancias es intermitente por naturaleza. Y **deja pasar
   un par de minutos entre la segunda y la tercera**: el servidor tiene que
   enfriarse para que la tercera caiga en una instancia nueva, que es
   exactamente el caso que rompía.
8. Una cuarta, distinta: abre el QR, **espera más de diez minutos** y recién
   entonces sube la imagen. Tiene que **fallar** diciendo que la sesión caducó.
   Si en vez de eso la acepta, el TTL no está mordiendo y una sesión vieja
   podría recibir arte ajeno.

**Pasa si:** las tres primeras llegaron a la tablet en menos de 15 segundos, y
la cuarta fue rechazada por caducidad con un mensaje claro.

**Falla si:** una sola de las tres no llegó, o tardó más de 15 segundos, o la
tablet se quedó esperando para siempre sin decir nada, o la cuarta fue aceptada.

**Qué anotar si falla:** cuál de las tres, cuánto esperaste, y qué decía la
pantalla del celular al terminar de subir.

**Sustituto automatizable:** los evals del relevo y una prueba e2e que simula dos
procesos distintos. Cubren la lógica, no la red.

| Fecha | Quién | Resultado | Notas |
| --- | --- | --- | --- |
| | | | |

---

## D2 · El iPad más viejo de la flota

**Por qué no se puede automatizar:** Playwright corre Chromium en una máquina de
escritorio. Ni es Safari ni es el procesador de una tablet de 2019.

**Pasos**

1. Busca el iPad más viejo que esté en uso en alguna sucursal. No el mejor: el
   peor.
2. Abre la aplicación en producción y levanta un pedido completo con bordado, de
   principio a fin.
3. Cronometra el recorrido entero, desde que tocas la pantalla hasta que sale el
   folio.
4. Fíjate en tres momentos y anota si algo se siente lento o se traba: al cargar
   el catálogo, al procesar el logotipo, y al firmar.

**Pasa si:** el recorrido termina, nada se queda congelado más de dos segundos, y
el tiempo total no es peor que el de capturar el pedido a mano.

**Qué anotar:** el modelo del iPad, su versión de iOS, y el tiempo total.

**Sustituto automatizable:** Playwright en viewport de iPad con la regresión
completa. Cubre que las cosas estén donde deben; no cubre que se sientan bien.

| Fecha | Quién | Resultado | Notas |
| --- | --- | --- | --- |
| | | | |

---

## D3 · El vector abierto en la Wilcom de Diseño

**Por qué no se puede automatizar:** no tenemos Wilcom aquí, y es el único juez
que importa. Todo el trabajo del vector existe para este momento.

**Qué hace falta:** la máquina de Diseño con EmbroideryStudio, y un paquete de
arte generado por la plataforma.

**Pasos**

1. Pásale a Diseño la carpeta del paquete completa, sin explicarles nada de
   antemano. Si necesita explicación, ya falló.
2. Pide que abran el `logo.svg` y que comprueben cuatro cosas:
   - que el logotipo entra a la medida correcta, sin tener que reescalarlo;
   - que cada color es una capa separada y seleccionable;
   - que el texto ya está en curvas, no como texto editable;
   - que al acercarse al 2000 % los bordes siguen limpios.
3. Pregunta, con estas palabras: **¿esto te ahorra trabajo o te lo da?**
4. Pide que abran también el `logo.pdf` y digan cuál de los dos prefieren.

**Pasa si:** Diseño puede empezar a digitalizar sin redibujar el logotipo.

**Falla si:** tienen que reescalar, separar colores a mano, o volver a trazar.

**Qué anotar:** qué archivo abrieron primero, qué tuvieron que corregir, y su
respuesta literal a la pregunta 3. Esa frase vale más que cualquier métrica que
podamos calcular aquí.

**Sustituto automatizable:** un analizador que cuenta capas, nodos y comprueba
las unidades en milímetros. Verifica la forma del archivo, no su utilidad.

| Fecha | Quién | Resultado | Notas |
| --- | --- | --- | --- |
| | | | |

---

## D4 · Sin red, en modo avión

**Por qué no se puede automatizar del todo:** se puede simular la falta de red en
Playwright, pero no el comportamiento real del almacenamiento de Safari, que
borra datos de sitios que llevan tiempo sin abrirse.

**Pasos**

1. Abre la aplicación en el iPad y usa el catálogo un rato, para que guarde lo
   que tenga que guardar.
2. Activa el modo avión.
3. Intenta levantar un pedido completo.
4. Apaga el iPad, espera un día, vuelve a encenderlo **todavía en modo avión**, y
   comprueba si lo guardado sigue ahí.

**Pasa si:** el pedido se puede levantar sin red, y lo que estaba guardado
sobrevive al día siguiente.

**Qué anotar:** qué dejó de funcionar sin red, y si el aviso en pantalla lo
explicaba bien.

| Fecha | Quién | Resultado | Notas |
| --- | --- | --- | --- |
| | | | |

---

## D5 · El PDF en el iPad

**Por qué no se puede automatizar:** descargar y compartir en Safari de iOS
depende de gestos reales y del sistema de archivos del aparato.

**Pasos**

1. Termina un pedido con bordado hasta el folio.
2. Toca "Descargar PDF" y comprueba que aparece en la aplicación Archivos.
3. Ábrelo ahí mismo y comprueba tres cosas: que la sección de la transformación
   del logotipo se ve; que al acercarte al 800 % el logotipo sigue nítido; y que
   en el panel de adjuntos del visor aparecen `logo.svg` y `pedido.json`.
4. Toca "Compartir" y mándalo por WhatsApp a tu propio número.
5. Ábrelo desde WhatsApp y comprueba que llegó completo.

**Pasa si:** el archivo se descarga, se abre, se ve nítido y se puede mandar.

**Qué anotar:** el peso del archivo y cuánto tardó en generarse.

| Fecha | Quién | Resultado | Notas |
| --- | --- | --- | --- |
| | | | |

---

## Lo que hace falta y no depende de programar

Tres cosas bloquean trabajo real y ninguna se resuelve escribiendo código.
Están aquí porque es donde se van a buscar.

1. **El color de los hilos.** Los 301 hilos IRIS del catálogo no traen RGB: la
   carta física no lo incluye. Sin un valor de color medible no hay forma
   honesta de emparejar un color del logotipo con un hilo, ni de pintar el hilo
   real en una simulación. Se resuelve midiendo la carta física con un
   colorímetro — es una tarde de trabajo y desbloquea dos funciones completas.
2. **Los logotipos de prueba.** Para saber si el vectorizador mejora o empeora
   hace falta un conjunto de casos reales: la foto fea tal como llegó por
   WhatsApp, junto a la versión limpia que produjo Diseño. Con treinta pares ya
   se puede medir. Sin ellos solo se puede opinar.
3. **Qué telas admiten qué técnica.** No está en ninguna tabla del ERP; se
   buscó. Es una pregunta para el área de Bordado, no para Sistemas.
