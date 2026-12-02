# v46 · e2e que fallan (2-dic, proyecto ipad, con 1 reintento)

Servidor v46: http://localhost:8080 · servidor main (línea base): http://localhost:8090

## Fallan en v46 y PASAN en main (candidatas a regresión) — 15

- `e2e/carrito-bordado.spec.ts` › quitar una prenda del carrito pide confirmación
- `e2e/deteccion-de-hilos.spec.ts` › dos colores → 2 hilo(s)
- `e2e/deteccion-de-hilos.spec.ts` › letras de un solo color, con antialiasing → 1 hilo(s)
- `e2e/deteccion-de-hilos.spec.ts` › tres colores → 3 hilo(s)
- `e2e/deteccion-de-hilos.spec.ts` › un bloque rojo con ventana blanca de diseño → 2 hilo(s)
- `e2e/flujo-automatico.spec.ts` › sube la foto, el sistema hace todo, la prenda la lleva y el PDF trae el proceso
- `e2e/flujo.spec.ts` › la bienvenida ofrece los dos caminos, con blancos de dedo
- `e2e/mejoras-2-editar-logotipos-y-tamano.spec.ts` › cambiar el tamaño recalcula el precio en < 300 ms
- `e2e/quitar-arte.spec.ts` › pedido, paso 3: subir A, quitarlo, subir B y ver B
- `e2e/ticket-scroll-propio.spec.ts` › el hilo del pedido sigue a la vista con un pedido largo
- `e2e/v36-integracion-cliente-sin-rfc.spec.ts` › reconocer al cliente no inventa su RFC, y dice por qué está vacío
- `e2e/v36-paso3-eleccion-de-imagen.spec.ts` › 4.1: una sola imagen; el fondo elegido es el que continúa, sin volver a correr la foto
- `e2e/v43-avisos-se-van.spec.ts` › un aviso aparece, no tapa CARRITO, campana, «Atrás» ni el botón principal, y a los ≤5 s ya no está
- `e2e/v43-calibracion-camisa-bata.spec.ts` › polo + camisa: la espalda se dibuja en la espalda de su foto
- `e2e/v43-calibracion-pantalon-overol.spec.ts` › polo + FICB000L2802U: se dibuja en el área calibrada de su foto

## Fallan igual en main (viejas) — 25

- `e2e/aplicar-a-todas-las-familias.spec.ts` › encender copia el logotipo a todas las prendas; apagar las deja como estaban
- `e2e/bordado-para-todas-familia.spec.ts` › misma familia: se genera una vez, se aplica a todas y se paga sin volver al estudio
- `e2e/bordado-para-todas-familia.spec.ts` › otra familia: recibe el bordado en su posición equivalente; el resumen genera solo su vista previa, sin alarma
- `e2e/carrito-a-todas-las-prendas.spec.ts` › carrito → estudio sin preguntar prendas → las otras se marcan en el carrito → cierre → aplicar a todas las familias
- `e2e/carrito-bordado.spec.ts` › Al carrito agrega varias prendas, y el carrito lleva a pagar
- `e2e/carrito-bordado.spec.ts` › se marca qué lleva bordado, se copia a todas y se paga
- `e2e/carrito-bordado.spec.ts` › un bordado se aplica a todas las familias desde Revisa y cierra
- `e2e/quitar-arte-de-todo-el-pedido.spec.ts` › quitar el arte lo quita de las dos prendas y no vuelve al pagar
- `e2e/reconstruccion-ia.spec.ts` › foto que no alcanza → reconstrucción comparada con la foto → «Usar este»
- `e2e/v36-integracion-prendas-que-llevan-bordado.spec.ts` › el estudio no pregunta qué prendas: abre en la prenda con la que se llegó
- `e2e/v37-pedido-multifamilia.spec.ts` › un pedido de tres familias llega al bordado y lo termina
- `e2e/v37-reglas-erp.spec.ts` › El aviso del express › la hora de corte va aparte y no tumba el veredicto
- `e2e/v40-render-por-prenda.spec.ts` › un render por prenda bordada, y el visor gira entre sus vistas
- `e2e/v41-sin-erp.spec.ts` › sin ERP: el catálogo carga y las tallas no traen leyenda de existencia
- `e2e/v41-sin-erp.spec.ts` › sin ERP: el paso 1 busca en el índice y no hay pastilla del ERP
- `e2e/v42-estudio-logotipo-primero.spec.ts` › logotipo primero, logos flotando, top-5 y atrás exacto
- `e2e/v42-logo-sin-posicion.spec.ts` › el logotipo elegido en 4.1 sigue sin posición al volver al estudio
- `e2e/v43-asignar-no-borra.spec.ts` › tocar el logotipo y una parte que ya lo lleva no la apaga
- `e2e/v43-calibracion-camisa-bata.spec.ts` › polo + bata: el logotipo cae en el pecho izq. calibrado de su foto
- `e2e/v43-calibracion-camisa-bata.spec.ts` › polo + bata: la espalda se dibuja en la espalda de su foto
- `e2e/v43-calibracion-camisa-bata.spec.ts` › polo + blusa: el logotipo cae en el pecho izq. calibrado de su foto
- `e2e/v43-calibracion-camisa-bata.spec.ts` › polo + camisa: el logotipo cae en el pecho izq. calibrado de su foto
- `e2e/v43-calibracion-pantalon-overol.spec.ts` › polo + CHISCAZI6510U: se dibuja en el área calibrada de su foto
- `e2e/v43-calibracion-pantalon-overol.spec.ts` › polo + CLISRG0J6411U: se dibuja en el área calibrada de su foto
- `e2e/v43-calibracion-pantalon-overol.spec.ts` › polo + OVISMLCA6810C: se dibuja en el área calibrada de su foto

## Sin comparar (main no llegó o spec nueva) — 56

- `e2e/v43-calibracion-camisa-bata.spec.ts` › polo + blusa: la espalda se dibuja en la espalda de su foto
- `e2e/v43-calibracion-pantalon-overol.spec.ts` › polo + JQHSCBAB5510C: se dibuja en el área calibrada de su foto
- `e2e/v43-contador-de-logotipos.spec.ts` › sin cuenta ni tira de logotipos; «Agregar otro logotipo» en navy
- `e2e/v43-imagen-una-sola-vez.spec.ts` › una sola corrida, resultado sin esperar la animación y nada se relanza en reposo
- `e2e/v43-imagen-una-sola-vez.spec.ts` › «Saltar» lleva al resultado
- `e2e/v43-todas-las-familias-gorra.spec.ts` › polo + gorra: «aplicar a todas» no le pone bordado a la gorra y lo dice en su ficha
- `e2e/v44-aviso-recodificacion.spec.ts` › H02 · el aviso de recodificación va sin jerga y con el botón a la vista
- `e2e/v44-medida-libre.spec.ts` › medida libre: sugerida llena; la que no cabe se ajusta sola a lo más cercano con mini ventana y la rueda sigue en el aro
- `e2e/v44-p2-un-boton.spec.ts` › cada prenda del carrito: un solo «Personalizar logotipo» que abre el estudio en ella
- `e2e/v44-p3-vocabulario.spec.ts` › el recorrido completo habla con el vocabulario de hoy y cada botón se llama como se ve
- `e2e/v44-p5-tres-posiciones.spec.ts` › al arrastrar: 3 zonas + «Más»; soltar en una coloca exacto; «Más» abre la hoja
- `e2e/v44-p5-tres-posiciones.spec.ts` › sin arrastre: tocar el logotipo y luego la zona coloca igual
- `e2e/v44-p7-aviso-en-estudio.spec.ts` › PROPUESTO: aviso ligero «sin validar», sin bloqueo
- `e2e/v44-p7-aviso-en-estudio.spec.ts` › impide y REAL: no deja seguir y ofrece alternativas
- `e2e/v44-p7-aviso-en-estudio.spec.ts` › importante y REAL: AVISO, zona resaltada y «Ya se lo dije al cliente» queda en el pedido
- `e2e/v44-p7-panel.spec.ts` › dibuja un polígono de 4 puntos, lo publica y la API lo devuelve
- `e2e/v45-alarmas.spec.ts` › FIRMA pendiente en el cierre: «Ir a arreglarlo» enfoca la casilla y se va al firmar
- `e2e/v45-alarmas.spec.ts` › LOGOTIPO SIN POSICIÓN: la campana lleva al estudio de ESA prenda y se va al colocarlo
- `e2e/v45-alarmas.spec.ts` › PEDIDO VACÍO: lleva al buscador del catálogo y se va al agregar una prenda
- `e2e/v45-alarmas.spec.ts` › RESTRICCIÓN que aplicó el sistema: dice qué ajustó, da tip y lleva a la prenda
- `e2e/v45-alarmas.spec.ts` › ZONA DE AVISOS impide: tip «muévelo», lleva a las alternativas y se va al mover
- `e2e/v45-alarmas.spec.ts` › ZONA DE AVISOS importante: tip «díselo al cliente», lleva al botón y se va al confirmar
- `e2e/v46-armazon-capturas.spec.ts` › armazón a 1024×768
- `e2e/v46-armazon-capturas.spec.ts` › armazón a 1366×650
- `e2e/v46-armazon-capturas.spec.ts` › armazón a 1536×698
- `e2e/v46-armazon-capturas.spec.ts` › armazón a 1536×730
- `e2e/v46-armazon-capturas.spec.ts` › armazón a 1920×950
- `e2e/v46-armazon-capturas.spec.ts` › armazón a 2560×1440
- `e2e/v46-armazon-capturas.spec.ts` › armazón a 390×844
- `e2e/v46-armazon-capturas.spec.ts` › armazón a 768×1024
- `e2e/v46-poner-en-todas.spec.ts` › un logotipo en una prenda → «Poner en las otras 2» → 3 de 3 y cobro por las 3
- `e2e/v46-una-tarjeta-por-logo.spec.ts` › [Corregir] abre el arreglo sin perder el logotipo
- `e2e/v46-una-tarjeta-por-logo.spec.ts` › dos logotipos a la vez: rejilla, [Usar todos] y los dos en la tira del estudio
- `e2e/v46-una-tarjeta-por-logo.spec.ts` › la tarjeta cabe entera: [Usar] y [Corregir] sin desplazar, título «Así quedó tu logotipo»
- `e2e/v46-una-tarjeta-por-logo.spec.ts` › llega el logotipo: una tarjeta y [Usar] lleva al estudio en 1 toque
- `e2e/v49-carrusel-del-resumen.spec.ts` › carrito: «Editar logotipo nuevo» bajo la lista; resumen: carrusel con mini pedido y sin editar bordado
- `e2e/v50-logotipo-nuevo-en-el-carrito.spec.ts` › carrito: «Editar logotipo nuevo» en lugar del recuadro, en los tres estados
- `e2e/v50-visor-del-bordado.spec.ts` › visor del bordado: abre a pantalla completa, acerca, mueve y cierra
- `e2e/v50-visor-del-bordado.spec.ts` › visor del bordado: en un alto corto el «+» sigue dentro de la pantalla
- `e2e/v51-dos-logotipos-no-se-pierden.spec.ts` › dos logotipos subidos: ningún toque de 4.2 borra uno sin preguntar
- `e2e/v51-sin-alarma-falsa.spec.ts` › aplicar a todas las familias: el resumen enseña la copia y no pide re-generar
- `e2e/v52-recodificacion.spec.ts` › logotipo de otra sucursal: aviso, cancelar, aceptar y cargo en el carrito
- `e2e/v55-tamano-desplegado-y-logo-sin-imagen.spec.ts` › 4.3 sin scroll, nota abierta, menú a la altura de la prenda y logo sin imagen visible
- `e2e/v56-hoja-del-pedido.spec.ts` › hoja del pedido: cifras, cantidad editable, resumen y JSON al día
- `e2e/v56-mas-posiciones-tres.spec.ts` › cada punto verde trae su menú: 6 más usadas de su región y «Ver todas (N)»
- `e2e/v58-subir-nuevo-bordado.spec.ts` › subir nuevo bordado desde el estudio: se suma, se asigna y se ve
- `e2e/v62-manga-contra-puno.spec.ts` › blusa manga larga: manga en el hombro, puño en la muñeca, cada uno con su nombre
- `e2e/v62-manga-contra-puno.spec.ts` › polo manga corta: manga en el hombro y sin puño
- `e2e/v63-hoja-personalizacion-1-y-2.spec.ts` › la prenda 3 prende la Personalización 2, cambia a la 1 y la apaga
- `e2e/v63-qr-confirmar-logo.spec.ts` › el logo del QR llega directo a la tarjeta «Así quedó», sin «¿Así está bien?»
- `e2e/v64-banco-y-tira-de-prendas.spec.ts` › 4 logotipos en el banco; la prenda 2 lleva otro y la prenda 1 no cambia
- `e2e/v66-hilos-y-estudio-mas-grande.spec.ts` › a 1536×730: hilos manipulables y «Tamaño y ajustes» completo
- `e2e/v66-hilos-y-estudio-mas-grande.spec.ts` › a 1920×950: hilos manipulables y «Tamaño y ajustes» completo
- `e2e/v66-hilos-y-estudio-mas-grande.spec.ts` › hilos del pedido: sin cuenta ni tira, botones navy lisos y «Siguiente» grande
- `e2e/v67-recodificado-y-avanzar-azure.spec.ts` › 4.1 del logotipo de la base: vista grande, sin Ajustar logotipo, + flotante y Siguiente azure
- `e2e/v70-qr-varios-sin-asignar.spec.ts` › tres logotipos por un QR llegan a la bandeja sin posición; «agregar otro» no pide QR

