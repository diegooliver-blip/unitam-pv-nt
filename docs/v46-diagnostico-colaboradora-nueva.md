# v46 · Diagnóstico: una colaboradora recién contratada levanta un pedido industrial

Recorrido hecho a mano el 2026-12-01 contra producción (`main f98e2522`), en Chrome a
1536×744 CSS (la pantalla real de Diego es ≈1536×730), ERP vivo, como alguien que nunca
ha visto el sistema. Pedido: cliente nuevo «RESTAURANTE PRUEBA INDUSTRIAL», filipina
(0M 5, 0L 4, 2L 2), overol azul (36 6, 40 6, 48 3), camisa negra (36 5, 40 5); 4
logotipos (QR, laptop, catálogo del NT) y 3 textos con nombres distintos.

## Veredicto

**No se levanta en menos de 5 minutos.** A los 5:03 iban 2½ logotipos, cero textos,
cero posiciones y nada firmado. A los 7:38, con 3 logotipos y 1 texto, sólo la filipina
llevaba bordado. Para el pedido completo, una colaboradora entrenada tardaría unos 12–15
minutos y una nueva más de 20, y se trabaría en al menos 4 puntos sin saber salir.

| Tramo | Reloj | Observación |
|---|---|---|
| Cliente nuevo (nombre, WhatsApp, correo, factura) | 0:00–0:28 | Fluido. |
| 3 prendas con tallas | 0:28–2:02 | Fluido; la rejilla de tallas salta al agregar una talla. |
| Encontrar «Personalizar logotipo» | 2:02–2:19 | Escondido al final de la hoja del pedido. |
| Logotipo 1 por QR | 2:19–3:47 | El QR llegó en ~10 s; buena experiencia en el celular. |
| Logotipo 2 desde la laptop | 3:47–4:28 | Bien. |
| Logotipo 3 del catálogo del NT | 4:28–5:23 | Resultados escondidos bajo las barras fijas. |
| Arrastre al estudio + texto 1 | 5:23–7:10 | Varias trampas (ver abajo). |
| Generar → revisar | 7:10–7:38 | La previa no coincide con el estudio. |

## Hallazgos, por gravedad

### A. Exactitud (lo que se firma ≠ lo que se vio)
1. **Logotipo cobrado que no se ve.** Los logotipos 1, 2 y 3 nacen TODOS en «Pecho
   izquierdo» (las tarjetas del paso 1 lo dicen). En el estudio, «Arte del cliente 2» e
   «IMSS» aparecen «Sin posición»; el arrastre del 1 cae en «Cuello izquierdo». La previa
   final pone el IMSS en el pecho izquierdo, el arte 1 en el cuello y **el arte 2 no se
   ve**, pero la hoja cobra **3 logotipos × 11** ($426.69 c/u). El cliente firmaría algo
   que no corresponde al cobro.
2. Las tarjetas del paso 1 y la lista del estudio no cuentan lo mismo (paso 1: dos en
   «Pecho izquierdo» y uno en «Cuello izquierdo»; estudio: «4 posiciones» y lista 2).
3. En la hoja del pedido, los renglones de personalización no dicen ni qué logotipo ni
   dónde (columna vacía), sólo el precio.

### B. Se traba o se pierde
4. **La rueda del ratón sobre la prenda acerca la foto** (hasta 205 %) en vez de bajar la
   página: queda atrapada en un acercamiento negro.
5. **«+ Texto en el pecho» saca del estudio** al paso 1 sin avisar.
6. **«¿Qué texto lleva?» no deja escribir el texto**: el campo mide 0×0 hasta elegir
   antes «dónde va».
7. El bloqueo para generar dice «Favor de verificar los textos 1 ya que algunos no tienen
   asignado la letra o el color (y 1 más)» (lenguaje del ERP). Nunca se pidió elegir el
   hilo, y en una filipina negra la paleta visible no trae blanco.
8. En la hoja del pedido, con 3 prendas y 0 logotipos, el botón grande es **«Pagar
   ahora»**; «Personalizar logotipo» queda al final de la lista, del mismo azul.
9. El teclado numérico del WhatsApp ignora el teclado físico hasta tocar el campo.
10. Tres maneras distintas de «agregar otro logotipo» (botón, círculo «+» con globo,
    tarjeta), cada una en otra pantalla.
11. Dos botones que hacen lo mismo («Sí, continuar al estudio» y «Siguiente: dónde va»),
    y «¿Así está bien?» se pregunta dos veces por el mismo logotipo.

### C. Se ve roto (pantalla de Diego, 1536×730)
12. **Las barras fijas de abajo tapan el contenido**: la franja «Siguiente: dónde va»
    (blanca, a todo lo ancho) y la de «Atrás» tapan la liga del QR, los botones de
    «¿Así está bien?», los resultados de la búsqueda de logotipos y la previa del texto.
13. **«Tamaño y ajustes» desfasado**: el aviso de digitalización se monta sobre el
    renglón del logotipo; «Ch · 11 pz» choca con el borde; el panel oscuro sigue por
    debajo de la barra inferior y del botón «Generar»; el título queda fuera del panel;
    hay texto cortado detrás del panel. El panel oscuro no pertenece al resto (claro).
14. Estudio: «Atrás» se encima con el botón «Zoom»; la prenda queda cortada por la barra;
    hay una caja blanca vacía bajo «Posición»; la miniatura del IMSS se queda en blanco.
15. Paso 1 del bordado: «1 Logotipo» a la izquierda y «2 / 3» centrados, desalineados;
    «¿Qué lleva esta posición?» antes de que exista una posición.
16. «¿Lleva factura?»: las dos opciones tienen anchos distintos y no se alinean.
17. La campana arranca con 3 alertas en cuanto se elige «cliente nuevo» (asusta).
18. Al agregar/quitar tallas, el contenido de la hoja se recorre y el siguiente toque cae
    en otro lado.

### D. Adaptación a otras pantallas
19. La cuadrícula está pensada para 1536–1920 de ancho. Falta un sistema que ajuste
    tamaño de letra, márgenes, barras fijas y paneles a celular (390), tablet (768/1024),
    laptop chica (1366×650), la de Diego (1536×730), 1920×950 y monitor grande (2560×1440).

## Lo que SÍ funciona y no se toca
- Alta de cliente nuevo y catálogo: rápidos y claros.
- Relevo por QR: ~10 s del celular a la tablet; la página del celular es clara.
- Recorte automático de un logotipo limpio (FIRESA): bueno.
- Mensaje de error del texto dentro del panel del texto: claro.
