# Revisión visual DESPUÉS · «El pedido se cose» (dev :8110, 2026-09-30)

58 capturas de viewport (29 pantallas × h- 1180×820 y v- 820×1180), página en posición inicial salvo 14b y 20 (lienzo a la vista).
Scroll = `documentElement.scrollHeight / innerHeight`. «panel» = el mayor contenedor interno con scroll propio (overflow auto/scroll, ≥ 200 px de alto), cuando pasa de 1.00: el documento ya no crece, el scroll se mudó adentro.
Botón = el control principal de avance de esa pantalla, con su caja entera dentro del viewport.
Spec y medidas crudas: scratchpad `rediseno/review/` (`review.spec.cjs`, `medidas/*.json`).

| Archivo (h- / v-) | Pantalla | Scroll H | Scroll V | Botón H | Botón V |
|---|---|---|---|---|---|
| 01-bienvenida.png | Bienvenida | 1.00 | 1.00 | sí | sí |
| 02-nuevo-nombre.png | Cliente nuevo · nombre | 1.00 | 1.00 | sí | sí |
| 03-nuevo-whatsapp.png | Cliente nuevo · WhatsApp | 1.00 (panel 1.11 · armazon__momento) | 1.00 | sí | sí |
| 04-nuevo-factura.png | Cliente nuevo · ¿lleva factura? | 1.00 | 1.00 | sí | sí |
| 05-registrado-busqueda.png | Cliente registrado · búsqueda con sugerencia | 1.00 | 1.00 | sí | sí |
| 05a-registrado-vacio.png | Cliente registrado · búsqueda vacía | 1.00 | 1.00 | sí | sí |
| 06-registrado-expediente.png | Cliente registrado · expediente / después de elegir | 1.00 | 1.00 | sí | sí |
| 07-catalogo.png | Catálogo | 1.00 | 1.00 | sí | sí |
| 08-hoja-prenda-talla.png | Hoja de prenda · talla abierta | 1.00 | 1.00 | sí | sí |
| 09-carrito.png | Carrito | 1.00 (panel 1.03 · min-h-0 flex-1 overflow-y-auto px-4 py-3) | 1.00 | sí | sí |
| 10-bordado-que-prendas.png | Bordado · ¿qué prendas? (2 en carrito) | 1.00 | 1.00 | sí | sí |
| 11-bordado-donde-va.png | Bordado · ¿dónde va? | 1.00 (panel 1.13 · armazon__momento) | 1.00 | sí | sí |
| 12-bordado-que-va.png | Bordado · ¿qué va? / de dónde sale | 1.00 (panel 1.10 · armazon__momento) | 1.00 | sí | sí |
| 13-bordado-qr-esperando.png | Bordado · QR del celular esperando | 1.00 (panel 1.59 · armazon__momento) | 1.00 (panel 1.14 · armazon__momento) | sí | sí |
| 14-bordado-tamano-mas-opciones.png | Bordado · tamaño con «Más opciones» (arriba) | 1.00 (panel 1.17 · armazon__momento) | 1.00 | sí (barra al pie) | sí |
| 14b-bordado-tamano-mas-opciones-abierto.png | Bordado · «Más opciones» a la vista | 1.00 (panel 1.17 · armazon__momento) | 1.00 | sí (barra al pie) | sí |
| 15-bordado-asi-van-a-quedar.png | Bordado · así van a quedar | 1.00 (panel 1.08 · armazon__momento) | 1.00 | sí | sí |
| 16-cierre-1-pedido.png | Cierre 1 · pedido | 1.00 (lista de partidas 2.01, total y botón a la vista) | 1.00 (lista 1.44) | sí | sí |
| 17-cierre-2-entrega.png | Cierre 2 · entrega | 1.00 | 1.00 | sí | sí |
| 18-cierre-3-cobro.png | Cierre 3 · cobro | 1.00 | 1.00 | sí | sí |
| 19-cierre-4-consentimiento-sin-aceptar.png | Cierre 4 · consentimiento sin aceptar | 1.00 (panel 1.07 · cierre-tela__lista) | 1.00 | sí | sí |
| 20-cierre-4-lienzo-con-trazo.png | Cierre 4 · lienzo con trazo (vista en el lienzo) | 1.00 (panel 1.07 · cierre-tela__lista) | 1.00 (panel 1.21 · cierre-tela__lista) | n/a | n/a |
| 21-cierre-4-firmado.png | Cierre 4 · firmado | 1.00 (panel 1.07 · cierre-tela__lista) | 1.00 (panel 1.28 · cierre-tela__lista) | sí | sí |
| 22-cierre-5-levantar.png | Cierre 5 · levantar | 1.00 | 1.00 | sí | sí |
| 23-comprobante-levantado.png | Comprobante levantado | 1.00 (la caja de 10 px del NT: 3.01) | 1.00 (ídem) | sí (barra al pie) | sí (barra al pie) |
| 30-logotipo-entrada.png | /logotipo · entrada | 1.00 | 1.00 | sí | sí |
| 31-logotipo-estacion.png | /logotipo · estación a medio proceso | 1.00 | 1.00 | n/a | n/a |
| 32-logotipo-resultado.png | /logotipo · ¿Así está bien? («Listo, seguir») | 1.00 (panel 1.08 · armazon__momento) | 1.00 | sí | sí |
| 33-logotipo-zoom.png | /logotipo · Ver de cerca | 1.00 (panel 1.08 · armazon__momento) | 1.00 | sí | sí |


Notas: 32 «no está» = el botón de confirmar el resultado no se encontró por nombre (/así está bien|sí|usar este/); con la página a 6.76/5.23 pantallas queda en todo caso bajo el pliegue. 23 = «Siguiente cliente» cae bajo el pliegue (y=1163 / 1243); su «panel 3.01» es la caja de 10 px del envío al NT, no la pantalla. 31 se toma sin asentar (la estación es una animación).

Re-medido en :8112 (2026-09-30, compactación de bordado/cierre): filas 12, 13, 14, 14b, 16, 19–21 y 23.

## Contra la línea base (docs/rediseno/06-inventario-antes.md)

| Pantalla | Antes H / V | Después H / V (documento) | Scroll interno que queda |
|---|---|---|---|
| Bienvenida | 1.04 / 1.00 | 1.00 / 1.00 | — |
| Cliente existente | 1.14 / 1.33 | 1.00 / 1.00 | — |
| Cliente nuevo | 1.00 / 1.00 | 1.00 / 1.00 | WhatsApp H panel 1.11 |
| Catálogo | 2.39 / 2.74 | 1.00 / 1.00 | — |
| Hoja de la prenda | 2.39 / 2.74 | 1.00 / 1.00 | — |
| Carrito | 2.56 / 2.95 | 1.00 / 1.00 | H panel 1.03 |
| ¿Qué prendas llevan bordado? | 2.04 | 1.00 / 1.00 | — |
| Posiciones | 1.88 | 1.00 / 1.00 | H panel 1.13 |
| De dónde sale el logo | 2.31 | 1.00 / 1.00 | H panel 1.28 |
| QR | 2.43 | 1.00 / 1.00 | panel 1.64 / 1.17 |
| Tamaño · Más opciones | (no medida) | 1.00 / 1.00 | H panel 1.34 y «Generar» fuera (y=861) |
| Así van a quedar | (no medida) | 1.00 / 1.00 | H panel 1.08 |
| Cierre (5 pasos) | (no medido) | 1.00 / 1.00 | pedido H 2.59 / V 1.44; firma H 1.42–1.96 / V 1.23–1.29 |
| Estación trabajando (/logotipo) | 2.25 / 2.30 | 1.00 / 1.00 | — |
| Resultado del logotipo | 3.36 / 3.17 | 1.00 / 1.00 | H panel 1.08 |
| /logotipo entrada | 2.69 / 2.84 | 1.00 / 1.00 | botón de subir visible |

El flujo del pedido llega a 1.00 en documento en todas sus pantallas y orientaciones; la ruta /logotipo no se tocó (o empeoró) y sigue siendo lo pendiente.
