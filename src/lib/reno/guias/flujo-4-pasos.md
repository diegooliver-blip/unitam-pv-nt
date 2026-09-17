# Cómo se levanta un pedido

Cuatro pasos, más una bienvenida que pregunta si el cliente ya está registrado.

1. **Cliente.** Se busca por nombre en la base real. Si ya está, se completa solo:
   su lista de precios, su condición de pago, su crédito y sus logotipos ya
   digitalizados. Si es nuevo, se capturan sus datos una vez, incluido lo que el
   SAT pide para facturar (RFC, régimen fiscal, uso de CFDI).
2. **Prendas.** Se elige el modelo y se captura la curva: cuántas piezas de cada
   talla. El precio depende de la lista del cliente Y de la talla.
3. **Bordado.** Primero el logotipo, después dónde va y de qué tamaño, viéndolo
   sobre la prenda. Se genera la vista, el cliente la ve, la firma, y se confirma.
4. **Revisar y cerrar.** Desglose completo con la foto de cada prenda, el IVA de
   la sucursal, la firma y el folio.

El chat es un atajo sobre esta pantalla, no un reemplazo: todo se puede terminar
sin hablarle a RENO, y RENO nunca da los toques de aprobación por nadie.

## Se puede regresar

El botón **Atrás** del encabezado acompaña todo el proceso. Nada de lo capturado
se pierde al regresar un paso.
