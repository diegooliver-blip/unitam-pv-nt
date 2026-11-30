# Cómo se levanta un pedido

Dos momentos: **Armar** (cliente, prendas y logotipo) y **Cerrar** (revisar, firmar y
levantar). Se empieza en **Inicio**, que pregunta si el cliente ya está registrado.

1. **Datos del cliente.** Se busca por nombre en la base real. Si ya está, se completa solo:
   su lista de precios, su condición de pago, su crédito y sus logotipos ya
   digitalizados. Si es nuevo, se capturan sus datos una vez, incluido lo que el
   SAT pide para facturar (RFC, régimen fiscal, uso de CFDI).
2. **Prendas.** Se elige el modelo y se captura la curva: cuántas piezas de cada
   talla. El precio depende de la lista del cliente Y de la talla. Cada prenda se
   agrega al **Pedido** (el panel de arriba a la derecha).
3. **Personalizar logotipo.** Desde el Pedido, cada prenda tiene su botón
   «Personalizar logotipo». Primero el logotipo, después dónde va y de qué tamaño,
   viéndolo sobre la prenda. Generar la vista bordada es opcional.
4. **Cerrar.** «¿Así va tu pedido?»: desglose con la foto de cada prenda, el IVA,
   el consentimiento, la firma y «Levantar el pedido», que da el folio.

El chat es un atajo sobre esta pantalla, no un reemplazo: todo se puede terminar
sin hablarle a RENO, y RENO nunca da los toques de aprobación por nadie.

## Se puede regresar

El botón **Atrás** del encabezado acompaña todo el proceso. Nada de lo capturado
se pierde al regresar; en cada pantalla dice a dónde lleva («Atrás · Prendas»).
