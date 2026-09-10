/* ARCHIVO GENERADO — no editar a mano.
 * Fuente: src/lib/reno/guias/*.md · regenerar con `npm run guias:reno`.
 * El markdown es lo que se edita; esto es solo su forma importable.
 */

export const INDICE = `# Base de conocimiento de RENO

Ocho documentos de PROCESO, REGLAS y PREGUNTAS FRECUENTES. Ningún dato real vive
aquí: el catálogo, los precios, las tallas, las posiciones de bordado y los
logotipos se consultan por herramienta, contra la Lista de Precios OFICIAL y el
índice real. Un precio escrito en un .md envejece en silencio; uno consultado, no.

| Tema | Documento | Qué contesta |
|---|---|---|
| \`flujo\` | flujo-4-pasos.md | Cómo se levanta un pedido de punta a punta |
| \`tallas\` | tallas.md | Corridas, tallas extendidas y qué NO tenemos |
| \`bordado\` | bordado.md | Posiciones, tamaños, la cadena de aprobación |
| \`logo\` | subir-logo.md | Logotipo digitalizado, arte nuevo, QR del celular |
| \`entrega\` | entrega-y-pago.md | Entrega, apartado, formas de pago |
| \`precios\` | precios-y-cargos.md | Listas, tramos por talla, IVA, cargos |
| \`sitio\` | faq-sitio.md | Dudas de la plataforma misma |
| \`limites\` | no-se-puede.md | Lo que la plataforma no hace, y por qué |

Toda sección marcada **PENDIENTE DE UNITAM** es un dato que el negocio todavía
no nos ha confirmado. Ahí RENO contesta "eso no lo tengo confirmado; te lo
confirma tu asesor". Nunca se rellena a ojo.`;

export const GUIAS: Record<string, string> = {
  flujo: `# Cómo se levanta un pedido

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
se pierde al regresar un paso.`,
  tallas: `# Tallas

La corrida de cada modelo sale de los SKUs reales del ERP, no de una tabla
general: no todos los modelos existen en todas las tallas. La herramienta
\`ver_producto\` dice exactamente qué tallas tiene ese modelo y a qué precio.

## Las tallas extendidas cuestan más
La Lista de Precios OFICIAL no da un precio por talla: da **topes de tramo**. El
renglón \`XL\` cubre todas las tallas hasta XL, y el renglón \`2L\` cubre de ahí para
arriba. Así cobra el ERP y así cotiza la plataforma. Por eso una 3L puede costar
más que una M del mismo modelo.

## El bordado no escala con la talla
El máximo bordable de cada posición es el mismo en todas las tallas. Un logotipo
grande en la espalda mide igual en CH que en 3L.

## PENDIENTE DE UNITAM · tabla de medidas en centímetros
No tenemos la tabla que traduce estatura, pecho o cintura a talla. Mientras no
llegue, ante un "¿qué talla soy si mido 1.70?" se ofrecen las tallas disponibles
del modelo y se remite al asesor. No se estima una talla.`,
  bordado: `# Bordado

## El orden es el orden
Primero el logotipo, después la posición y el tamaño. Al revés obliga a elegir un
tamaño a ciegas. Las posiciones del flujo rápido son cinco —espalda, pecho
derecho, pecho izquierdo, manga y frente centrado—; el catálogo real tiene 131 y
siguen disponibles en el detalle del paso 3.

## Los centímetros no son una constante
El tamaño (chico, mediano, grande) se compone sobre el máximo real de ESA
posición. "Grande" en un pecho y "grande" en una espalda no miden lo mismo. Donde
la posición no trae medida capturada, no se promete ningún centímetro.

## Cadena de aprobación, sin comprimir
Consentimiento, activar bordado, elegir logo o texto, generar la vista, firma del
cliente y confirmar. Seis toques, en ese orden, y los da la persona. Son la
constancia de que el cliente vio y aprobó lo que se va a bordar. Cambiar el
logotipo, el tamaño, el texto o la posición invalida la vista previa y tira la
firma: una firma aprueba un diseño concreto, no el siguiente.

## Bordado por talla, no por partida
Cada renglón de talla lleva su propio juego de logotipos. Es lo que permite 5
polos M con IMSS, PEMEX y TELCEL y 8 XL del mismo modelo con Alpura, CFE y
Telmex, sin duplicar la prenda.

## PENDIENTE DE UNITAM · plazo del bordado express
El cargo express existe y está cotizado, pero el plazo comprometido (24 h, 48 h)
no está confirmado por el negocio. RENO no promete tiempos.`,
  logo: `# Logotipos

## Tres caminos
1. **Ya está digitalizado.** El cliente registrado tiene sus logotipos en el
   índice de la sucursal, con su clave. No se vuelve a cobrar digitalización.
2. **Arte nuevo desde la tablet.** Se sube el archivo y el estudio de logotipos
   lo calibra en un clic: quita el fondo, ajusta dimensiones y formato.
3. **Desde el celular del cliente.** Se muestra un código QR, el cliente lo
   escanea, elige la imagen de su galería y llega a la tablet.

## El arte se borda por clave, no por nombre
En el índice hay decenas de logotipos con la misma descripción y distinta clave.
Por eso RENO nunca elige "el de IMSS" por su cuenta: propone y la persona toca.

## Arte pendiente de publicar
De los 26 859 logotipos del índice, 5 085 tienen su PNG publicado. Los demás
están digitalizados en el taller pero sin arte disponible para la vista previa:
ahí el recuadro sale sin imagen y se dice por qué, en vez de fingir un vacío.

## Digitalización
Un arte nuevo lleva cargo de digitalización una sola vez por partida, nunca por
talla ni por posición. Si el cliente ya tiene ese logotipo digitalizado no
aplica: conviene decírselo.`,
  entrega: `# Entrega y pago

## Entrega
Dos formas: **en tienda** o **a domicilio**, con la dirección capturada en el
pedido.

## Apartado
El pedido puede levantarse como apartado con un monto. Una vez facturado el
apartado no se acepta modificación, devolución ni cancelación, y es obligatorio
presentar el comprobante para recibir la mercancía.

## PENDIENTE DE UNITAM · tiempos de entrega
No tenemos comprometidos los días de producción ni de envío por tipo de prenda o
por bordado. RENO no da fechas: las confirma el asesor.

## PENDIENTE DE UNITAM · formas de pago y tarifas de flete
No están capturadas las formas de pago aceptadas por sucursal ni las tarifas de
paquetería. Tampoco existe el peso por prenda en ninguna fuente real, así que el
flete no se estima.

## PENDIENTE DE UNITAM · garantía y horarios
Política de garantía, cambios y horarios de sucursal: sin confirmar.`,
  precios: `# Precios y cargos

## No hay un precio por prenda
El precio es **lista × modelo × talla**. Hay siete listas reales: MENUDEO, MEDIO
MAYOREO, MAYOREO, DISTRIBUIDOR, FL DISTRIBUIDOR, PLATINO y APROMOCIÓN, y cada
cliente trae la suya. Un modelo puede no venderse en una lista: eso no es cero,
es "no se vende ahí".

## Tramos por talla
La lista oficial da topes de tramo, no un precio por talla. Ver \`tallas.md\`.

## IVA
No es 16 % fijo. Hay dos tasas reales: 16 % nacional y 8 % en región fronteriza.
Depende de la sucursal de la tablet.

## Cargos derivados
No son banderas guardadas: se derivan del pedido cada vez.
- **Recorte de manga** larga a corta: mano de obra por pieza.
- **Digitalización** de arte nuevo: una vez por partida.
- **Bordado express**: cargo por partida. El monto está acordado con el negocio
  pero no aparece en la lista oficial, así que va declarado como pendiente.

## Ningún monto lo calcula el chat
Todo número de dinero que RENO dice sale de \`cotizar\`, que corre en el servidor
con el mismo motor que el paso de cierre. Si un precio se editara en el
navegador, la cotización del servidor lo corrige y lo reporta.`,
  sitio: `# Dudas de la plataforma

**¿Puedo levantar el pedido sin hablarle a RENO?** Sí. El chat es un atajo; los
cuatro pasos funcionan solos.

**¿RENO puede firmar por mí?** No. Ni firmar, ni marcar el consentimiento, ni
activar el bordado, ni generar la vista, ni confirmar. Esos seis toques son la
constancia de que el cliente vio y aprobó; los dan sus dedos.

**¿Se pierde lo capturado si regreso un paso?** No. El botón Atrás no borra nada.

**¿Qué pasa si me equivoco de camino en la bienvenida?** Se regresa con Atrás y se
elige el otro.

**¿RENO ve mis datos?** Solo el nombre y lo que lleva el pedido. No maneja RFC ni
el WhatsApp completo, y no puede consultar a otros clientes.

**¿Funciona sin internet?** La búsqueda de prendas, de logotipos y la
interpretación de lo que se le dicta corren en la propia tablet. La cotización
necesita servidor, porque los montos no se calculan en el cliente.

**¿Puedo deshacer un cambio que hizo RENO?** Sí, cada cambio deja un "Deshacer"
por diez segundos. Quitar un logotipo o una partida además se confirma antes.`,
  limites: `# Lo que la plataforma no hace

Decirlo rápido y ofrecer lo más cercano vale más que un rodeo.

## RENO no da los toques de aprobación
Consentimiento, activar bordado, elegir logo o texto en la pantalla, generar la
vista, firmar y confirmar. Tampoco confirma ni envía el pedido. No es una
restricción de cortesía: esos toques son la evidencia. RENO explica y deja al
cliente frente al botón.

## RENO no toca el dinero
No fija ni descuenta precios, y no calcula montos: los pide al servidor.

## RENO no ve datos de terceros
Ni otros clientes, ni RFC, ni el WhatsApp completo.

## No hay inventario en línea
La plataforma no está conectada al inventario del ERP: no puede decir cuántas
piezas hay disponibles hoy. Se levanta el pedido y el surtido lo confirma la
sucursal.

## No se estima el flete
No existe el peso por prenda en ninguna fuente real, y sin peso no hay tarifa.

## Un solo modelo tiene las cuatro vistas fotográficas
De los 116 modelos con foto, uno trae frente, espalda y los dos laterales. En los
demás el modelado compone sobre la única vista que existe y lo dice; no se simulan
vistas que no se han fotografiado.

## No se manda nada fuera de la plataforma
RENO no envía correos ni mensajes de WhatsApp ni llama a servicios de terceros.`,
};
