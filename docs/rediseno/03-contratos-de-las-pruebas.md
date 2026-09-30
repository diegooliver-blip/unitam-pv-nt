# Rediseño total · 03 · Contratos que usan las pruebas e2e (lectura, 2026-09-30)

48 specs. (C) = crítico, en 5+ specs. Un rediseño que los conserve deja viva la red de seguridad de la lógica.

## Conservar tal cual (nombre accesible / testid)
- Umbral: `button "Toca para empezar el pedido"` (solo en entrar.ts).
- Bienvenida: `button /es la primera vez/i` (C, 30×), `/ya es cliente/i` (3×). `flujo:27` exige que las dos opciones midan > 200 px de alto.
- Alta: placeholders `/nombre, empresa/i` (C) y `"833 123 4567"` (C); `button /venta de mostrador/i` (C); `getByLabel("Clave del cliente")`; textbox `/a nombre de qui/i`.
- Catálogo: placeholder `/Buscar: playera, polo/i` (C). Frágiles CSS (convertir en testid): `img[src*='/prendas/']` (17×), `ul.grid > li button` (8×).
- Hoja de prenda: testid `chip-talla` (C), label `/Cantidad exacta talla/i` (C), `button "Personalizar"` exact (C), `"Al carrito"` (C), `/Ver carrito y continuar/i` (C), `dialog "Carrito del pedido"` (C), `radio "Lleva bordado"` (C).
- Estudio: heading `/personaliza el bordado/i` (C); `paso-1/2/3` con `data-estado="abierto"`; `button "Seguir"` exact; `parte-Pecho-izquierdo` (C), `continuar-posiciones` (C), `de-donde-sale` (C); `button "Un texto"`, label `"Texto que va bordado"`; texto `/este pedido lleva bordado/i`; img `/código para subir el logotipo/i` (C); `/GENERAR MI BORDADO/i` (C); `resultado-del-logotipo` (C), `resultado-seguir` (C), `resultado-corregir`, `"Corregir algo"`; `switch /Aplicar logotipo a todas las familias/`, `aplicar-a-todas-las-familias`.
- Portal /logotipo: `portal-del-logotipo`, `confirmar-recorte`, `confirmar-vector`, `elegir-fondo-quitado`, `fondo-ya-decidido`, `parada-vector`, `seguir-sin-vectorizar`, `caja-del-recorte`, label `Nombre del logotipo`.
- Cierre: heading `/revisa y cierra|revisa tu bordado y cierra/i` (C); `"Revisar y cerrar"` (C); `/Ver desglose y firmar/i` (C); `input[type="date"]` (C); texto `/el cliente aceptó esta fecha/i` (C); `consentimiento-casilla` (C); `firmar-el-pedido` (C); texto `/huella\s+[0-9a-f]{8}/i`; `canvas.touch-none` (frágil); texto `/bordado firmado por el cliente/i`; `button /^Cobrar \$/` + texto `/falta por cubrir \$0\.00/i`; `"Levantar el pedido"` exact (C); heading `/pedido levantado/i` (C); `/siguiente cliente/i`; `ticket-del-pedido`.

## Pruebas que afirman LAYOUT (revisar con el rediseño)
44 px mínimos (`flujo:112`, `momentos:51`, `v37-reglas-erp:124`, portal); burbujas > 200 px (`flujo:17`); ticket con scroll propio (`ticket-scroll-propio`, `aside.lg:rollo-ticket`); «sin tapar el pedido» (`pantalla-completa:24`, `recepcion-logo:171` con `ticket-del-pedido` visible); consentimiento arriba de firmar y lienzo visible (`v36-integracion-enganches:223/250`); rejilla de una columna en vertical (`v36-portal-logotipo:472/501`); zoom (`.ba-zoom`); `flujo:36` y `momentos:18` exigen que NO exista `nav[aria-label="Pasos del pedido"]` (si el rediseño agrega un indicador de pasos, llamarlo distinto o actualizar esas pruebas con el porqué).

## Consolidar helpers en e2e/entrar.ts
`clienteNuevo`/`altaRapida` (~10 copias), `alCarrito` (5), `hastaElPaso3` (3), `pedidoHastaElCierre`, `firmarYLevantar` (~6). Con `entrar`, `pasarPrendas`, `abrirTalla`, `cobrarLoDeHoy` cubren la navegación: si cambia, se cambia en un solo lugar.

## Fallos conocidos previos
Matar :4173 antes de correr. Ya fallaban: `ficha:62`, `momentos:27/40`, `v36-integracion-cliente-sin-rfc:43`. Inestables: `flujo:39/112`, `v37-reglas-erp:135`, `v36-portal-automatico:186`. Fallan por carga (pasan en serie): `flujo:99`, `logotipo:64/118/240`, `pantalla-completa:24`, `recepcion-logo:152`. Todo cambio de flujo se prueba por el camino de Diego (`carrito-a-todas-las-prendas.spec.ts`) contra producción.
