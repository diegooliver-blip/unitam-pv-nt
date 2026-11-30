# Glosario del mostrador · v44

Orden de Diego del 2026-11-30: «Algunos botones y secciones tienen títulos con palabras clave de
versiones anteriores, se debe de actualizar para que todo el proceso tenga lógica.»

Un concepto, un término. Los textos de estos conceptos viven en `src/lib/textos.ts` (`TEXTOS`) y
los componentes los leen de ahí. Los términos obsoletos están en `TERMINOS_OBSOLETOS` del mismo
módulo, y `npm run datos:probar:vocabulario` falla si uno vuelve a un texto visible de `src/`
(lista blanca fechada en `evals/datos/reglas-vocabulario.ts`). El recorrido de Playwright
`e2e/v44-p3-vocabulario.spec.ts` comprueba lo mismo sobre la pantalla viva y que el nombre accesible
de cada botón contenga su texto visible. Inventario completo: `docs/inventario-textos-v44.md`.

## Reglas de redacción

- Tuteo cortés («Elige una prenda», no «Elija»).
- Frases cortas; una idea por frase.
- Botones: verbo + objeto («Agregar al pedido», «Vaciar pedido», «Personalizar logotipo»).
- Los títulos dicen dónde estás («¿Así va tu pedido?», «Pedido»).
- Mayúscula sólo al inicio («Pedido Fast» es nombre propio del servicio).
- Lo que no tiene fuente se dice en lenguaje de mostrador: «por confirmar», «precio estimado»,
  «foto de referencia». Nunca «DEMO» frente al cliente.
- Los identificadores, testids y claves de datos no cambian (`carrito-partida`, `vaciar-carrito`,
  `Partida.express`, la acción `express` de RENO): no se ven.
- Los textos de los 6 taps intocables sólo cambian si traen una palabra obsoleta; se conserva el
  significado y se anota.

## Conceptos

| Concepto | Término único | Definición | Obsoletos prohibidos | Ejemplo |
| --- | --- | --- | --- | --- |
| El panel donde se juntan las prendas | **Pedido** | La hoja que abre el botón del encabezado; lista las prendas, sus logotipos y el total. | «Carrito», «Ir al carrito», «Checkout» | «Agregar al pedido», «Ver pedido y continuar», «Vaciar pedido», «Atrás · Pedido» |
| El elemento que se borda | **Logotipo** | El arte (del catálogo del ERP o el que trae el cliente) o el texto que va en una posición. | «Logo», «logos» | «Logotipo 2», «Total de logotipos», «¿Quitar el logotipo IMSS…?» |
| La técnica | **bordado** | Cómo se aplica el logotipo a la prenda. Se usa para hablar de la técnica, del precio del bordado y del estudio. | — (no es sinónimo de «logotipo») | «Lista del bordado», «Bordado firmado por el cliente» |
| La acción de poner logotipos | **Personalizar logotipo** | Abre el estudio en una prenda: elegir el logotipo o el texto, la posición y el tamaño. | «Personalizar el bordado», «Personalizar bordado», «Editar bordado», «Editar logotipo nuevo», «Personaliza con tu logo» | En cada prenda del pedido: «Personalizar logotipo»; al pie: «Personalizar logotipo (2 faltan)» |
| La entrega rápida | **Pedido Fast** | La marca que viaja al ERP como `@pSuperFast='S'` (`pvpedidos.paquete`). DEFINIDO 2026-10-08 y 2026-11-24. «Super Fast» sólo cuando se cita el calendario o el mensaje del ERP. | «express», «Pedido FAST» | «Pedido Fast · N logotipos», «Este pedido no entra al Pedido Fast» |
| Procedencia de un dato sin fuente | **por confirmar** · **precio estimado** · **foto de referencia** | Lo que todavía no sale de una fuente de UNITAM se marca, en pantalla y en el PDF. | «DEMO», «demo», «dato de demostración» | Marca «por confirmar» junto a un cargo; «POR CONFIRMAR» en el PDF |
| Los dos momentos | **Armar** · **Cerrar** | Armar: cliente, prendas y logotipos. Cerrar: revisar, firmar y levantar. | «Paso 1…4», «Cliente → Prendas → Bordado → Cerrar» como pasos numerados | Guía de RENO «Dos momentos: Armar y Cerrar» |
| La primera pantalla | **Inicio** | «¿Ya es cliente o es la primera vez?» | «Bienvenida» | «Atrás · Inicio», «Volver al inicio» |
| Las pantallas del flujo | **Datos del cliente · Prendas · Personalizar logotipo · Cerrar** | Los nombres que dice «Atrás · …» (`PASOS_DEL_FLUJO`). | «paso 1», «paso 3» | «Vuelve a elegirla en «Personalizar logotipo»» |
| El arreglo del arte | **Editar logotipo** (recortar) | Donde la persona recorta la imagen del cliente. Sus etapas no tienen número. | «Portal», «paso 1/paso 2» del arreglo | «Usar el recorte original», «Usar el logotipo preparado» |
| La hoja de una prenda | **hoja de la prenda** | La hoja que abre una tarjeta del catálogo (tallas, piezas, «Agregar al pedido»). | «Volver a la ficha» | «Cerrar» (regresa al catálogo) |
| Lo que se ve en inglés | — | Todo texto visible va en español. | «preview», «loading», «submit», «cart», «step» | «Simulación sobre la prenda» (antes «Simulación (preview)») |
| Versiones internas | — | El número de versión nunca se ve. | «v36», «v44»… | — |

## Cambios aplicados (antes → después)

| Dónde | Antes | Después |
| --- | --- | --- |
| Encabezado (botón del panel) | Carrito · «Ver lo que llevas en el carrito» | **Pedido** · «Ver el pedido» |
| Panel (título y nombre del diálogo) | Carrito · «Carrito del pedido» | **Pedido** |
| Panel | Vaciar carrito · Cerrar el carrito · Se vació el carrito. · Quitar X del carrito | Vaciar pedido · Cerrar el pedido · Se vació el pedido. · Quitar X del pedido |
| Panel, pie | Personalizar el bordado (N faltan) | **Personalizar logotipo (N faltan)** |
| Panel, pie (sin pendientes) | Editar logotipo nuevo | **Personalizar logotipo** |
| Hoja de la prenda | Al carrito | **Agregar al pedido** |
| Catálogo | Ver carrito y continuar · «Agregado al carrito · …» | **Ver pedido y continuar** · «Agregado al pedido · …» |
| Atrás con el panel abierto | Atrás · Carrito | Atrás · Pedido |
| Copiar compra anterior | …que ya hay en el carrito | …que ya hay en el pedido |
| Marca de dato sin fuente (pantalla) | demo | **por confirmar** |
| Marca de dato sin fuente (PDF) | DEMO | **POR CONFIRMAR** |
| PDF | «… es un cargo DEMO …» · Simulación (preview) | «… es un cargo por confirmar …» · Simulación sobre la prenda |
| Avisos del Pedido Fast (10) | «… pedidos express», «deja de ser express»… | «… Pedido Fast», «deja de ser Pedido Fast»… |
| Aviso del Pedido Fast (rótulo) | Pedido Fast · Super Fast | Pedido Fast |
| Historial de pedidos | Pedido FAST | Pedido Fast |
| Hoja del pedido (cierre) | Total de logos | Total de logotipos |
| Cierre: alta y telas de muestra | Logo 1 · «Falta una tela válida en logo 1» | Logotipo 1 · «… en logotipo 1» |
| Solicitud de logotipo | Logo 1: falta cerrar… | Logotipo 1: falta cerrar… |
| Quitar un logotipo (confirmación) | ¿Quitar el logo X…? | ¿Quitar el logotipo X…? |
| Alta del cliente (WhatsApp) | …mandarle el logo a autorizar | …mandarle el logotipo a autorizar |
| Editar logotipo (arreglo) | Encontré tu logo aquí · Logo 1 · diagonal del logo | Encontré tu logotipo aquí · Logotipo 1 · diagonal del logotipo |
| Editar logotipo (vector rechazado) | Como quedó en el paso 1 · Usar el logotipo del paso 2 | Como quedó al recortarlo · Usar el logotipo preparado |
| Plan al punto de venta | Vuelve a elegirla en el paso 3 | Vuelve a elegirla en «Personalizar logotipo» |
| Subir logotipo (ruta /logotipo) | Logo recibido correctamente | Logotipo recibido correctamente |
| Encabezado, etiqueta «Total» (nombre accesible) | «Total: $X. Ir a este paso» (se veía «1 pendiente») | «Total: $X 1 pendiente. Ir a este paso» |
| RENO (guías y respuestas) | Cuatro pasos, más una bienvenida · paso 1 · paso 3 · elegir logo o texto | Dos momentos (Armar · Cerrar), Inicio · Datos del cliente · «Personalizar logotipo» · elegir logotipo o texto |

El estudio (`Paso3Bordado.tsx`, `flujo/paso3/`) se reescribe en otra rama: sus cambios están en
`docs/glosario-pendientes-estudio.md` y se aplican al integrar.
