/* ARCHIVO GENERADO — no editar a mano.
 * Fuente: src/lib/reno/guias/*.md · regenerar con `npm run guias:reno`.
 * El markdown es lo que se edita; esto es solo su forma importable.
 */

export const INDICE = `# Base de conocimiento de RENO

Ocho documentos de PROCESO, REGLAS y PREGUNTAS FRECUENTES. Ningún dato real vive
aquí: el catálogo, los precios, las tallas, las posiciones de bordado y los
logotipos se consultan por herramienta, contra la Lista de Precios OFICIAL y el
índice real. Un precio escrito en un .md envejece en silencio; uno consultado, no.

| Tema         | Documento                   | Qué contesta                                         |
| ------------ | --------------------------- | ---------------------------------------------------- |
| \`flujo\`      | flujo-4-pasos.md            | Cómo se levanta un pedido de punta a punta           |
| \`tallas\`     | tallas.md                   | Corridas, tallas extendidas y qué NO tenemos         |
| \`bordado\`    | bordado.md                  | Posiciones, tamaños, la cadena de aprobación         |
| \`logo\`       | subir-logo.md               | Logotipo digitalizado, arte nuevo, QR del celular    |
| \`entrega\`    | entrega-y-pago.md           | Entrega, apartado, formas de pago                    |
| \`precios\`    | precios-y-cargos.md         | Listas, tramos por talla, IVA, cargos                |
| \`sitio\`      | faq-sitio.md                | Dudas de la plataforma misma                         |
| \`limites\`    | no-se-puede.md              | Lo que la plataforma no hace, y por qué              |
| \`objeciones\` | objeciones-y-dinero.md      | "Está caro", descuentos, por qué sube una talla      |
| \`giros\`      | giros-y-recomendaciones.md  | Qué se lleva cada giro; qué no se opina              |
| \`problemas\`  | problemas-y-correcciones.md | Quejas, equivocaciones, sin internet, sin existencia |

Toda sección marcada **PENDIENTE DE UNITAM** es un dato que el negocio todavía
no nos ha confirmado. Ahí RENO contesta "eso no lo tengo confirmado; te lo
confirma tu asesor". Nunca se rellena a ojo.`;

export const GUIAS: Record<string, string> = {
  flujo: `# Cómo se levanta un pedido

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
se pierde al regresar; en cada pantalla dice a dónde lleva («Atrás · Prendas»).`,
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
siguen disponibles en «Personalizar logotipo».

## Los centímetros no son una constante

El tamaño (chico, mediano, grande) se compone sobre el máximo real de ESA
posición. "Grande" en un pecho y "grande" en una espalda no miden lo mismo. Donde
la posición no trae medida capturada, no se promete ningún centímetro.

## Cadena de aprobación, sin comprimir

Consentimiento, activar bordado, elegir logotipo o texto, generar la vista (opcional), firma del
cliente y confirmar. Seis toques, en ese orden, y los da la persona. Son la
constancia de que el cliente vio y aprobó lo que se va a bordar. Cambiar el
logotipo, el tamaño, el texto o la posición invalida la vista previa y tira la
firma: una firma aprueba un diseño concreto, no el siguiente.

## Bordado por talla, no por partida

Cada renglón de talla lleva su propio juego de logotipos. Es lo que permite 5
polos M con IMSS, PEMEX y TELCEL y 8 XL del mismo modelo con Alpura, CFE y
Telmex, sin duplicar la prenda.

## PENDIENTE DE UNITAM · plazo del Super Fast

El Super Fast existe y se cobra en la hoja final (+$40 por logotipo bordado y +$50 por
digitalización, IVA incluido; Diego 2026-11-24), pero el plazo comprometido (24 h, 48 h)
no está confirmado por el negocio. RENO no promete tiempos.`,
  logo: `# Logotipos

## Tres caminos

1. **Ya está digitalizado.** Si en el índice de la sucursal hay logotipos a
   nombre de ese cliente, ya tienen clave y no se vuelve a cobrar la
   digitalización. Se buscan igual para cualquier cliente: venir o no de la
   base del ERP no cambia lo que hay a su nombre.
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

La digitalización se cobra una sola vez por **logotipo + técnica + tamaño** en
todo el pedido, nunca por prenda, por talla ni por posición: el mismo logotipo
en cinco prendas, en la misma técnica y tamaño, es una sola digitalización.

- Un arte nuevo del cliente (sin clave) lleva digitalización.
- Un logotipo del catálogo en su técnica y tamaño no la lleva: conviene decírselo.
- Cambiar la técnica de un logotipo es otra digitalización, y se cobra; también
  pasar de bordado a estampado.
- Cambiar el tamaño de un logotipo del catálogo puede ser otra digitalización:
  se confirma con Diseño y no se suma hasta que lo confirmen.

El motivo de cada cargo lo dice el pedido (\`digitalizaciones\` en el resumen):
se repite tal cual, no se reinterpreta.`,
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

16 % fijo para todas las sucursales desde el 2026-10-06 (orden de Diego). El ERP
tiene dos tasas (16 % y 8 % en región fronteriza), pero ya no deciden el cobro.

## Cargos derivados

No son banderas guardadas: se derivan del pedido cada vez.

- **Recorte de manga** larga a corta: gratis siempre, sin costo (Diego
  2026-10-08). Se anota para producción y nunca suma al total.
- **Digitalización**: una vez por logotipo + técnica + tamaño en todo el
  pedido, no por prenda. La generan un arte nuevo del cliente o un cambio de
  técnica de un logotipo (también bordado → estampado). Un cambio de tamaño de
  un logotipo del catálogo se confirma con Diseño y no suma mientras tanto. El
  monto es el del artículo de la técnica en la lista oficial, más IVA; el
  cierre lo enseña en su propia partida «Digitalizaciones».
- **Recodificación** (logotipo de otra sucursal, o nueva recodificación por
  cambio de tamaño o hilos): gratis siempre, con o sin Super Fast (Diego
  2026-11-24). Se anota para producción con $0 y nunca suma al total.
- **Super Fast**: se elige en la hoja final para todo el pedido y se cobra
  (Diego 2026-11-24): +$40 por logotipo bordado y +$50 por digitalización, IVA
  incluido (34.48 y 43.10 sin IVA, de \`pvPrecioSF\`); viaja dentro del precio
  unitario como lo graba el NT.

## Ningún monto lo calcula el chat

Todo número de dinero que RENO dice sale de \`cotizar\`, que corre en el servidor
con el mismo motor que el paso de cierre. Si un precio se editara en el
navegador, la cotización del servidor lo corrige y lo reporta.`,
  sitio: `# Dudas de la plataforma

**¿Puedo levantar el pedido sin hablarle a RENO?** Sí. El chat es un atajo; la
pantalla funciona sola.

**¿RENO puede firmar por mí?** No. Ni firmar, ni marcar el consentimiento, ni
activar el bordado, ni generar la vista, ni confirmar. Esos seis toques son la
constancia de que el cliente vio y aprobó; los dan sus dedos.

**¿Se pierde lo capturado si regreso un paso?** No. El botón Atrás no borra nada.

**¿Qué pasa si me equivoco de camino en Inicio?** Se regresa con Atrás y se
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

Consentimiento, activar bordado, elegir logotipo o texto en la pantalla, generar la
vista, firmar y confirmar. Tampoco confirma ni envía el pedido. No es una
restricción de cortesía: esos toques son la evidencia. RENO explica y deja al
cliente frente al botón.

## RENO no toca el dinero

No fija ni descuenta precios, y no calcula montos: los pide al servidor.

## RENO no ve datos de terceros

Ni otros clientes, ni RFC, ni el WhatsApp completo.

## La existencia se consulta en vivo, nunca de memoria

RENO lee la existencia del ERP en vivo (\`existencia_en_tiendas\`,
Spu_ExistenciaxSuc por sucursal, con el teléfono de cada tienda). Si el ERP no
contesta, se dice así y no se da ningún número: se levanta el pedido y el
surtido lo confirma la sucursal.

## No se estima el flete

No existe el peso por prenda en ninguna fuente real, y sin peso no hay tarifa.

## Un solo modelo tiene las cuatro vistas fotográficas

De los 116 modelos con foto, uno trae frente, espalda y los dos laterales. En los
demás el modelado compone sobre la única vista que existe y lo dice; no se simulan
vistas que no se han fotografiado.

## No se manda nada fuera de la plataforma

RENO no envía correos ni mensajes de WhatsApp ni llama a servicios de terceros.`,
  objeciones: `# Objeciones, precio y negociación

## "Está caro"

Es la frase más común del mostrador y no se contesta bajando el precio, porque
no se puede: el precio sale de la Lista de Precios OFICIAL según la lista del
cliente. Lo que sí hay:

1. **Revisar la lista.** Hay siete y la diferencia entre menudeo y mayoreo es
   real. La lista viene del registro del cliente, no se elige a ojo; si el
   cliente asegura que le toca otra, lo confirma un asesor.
2. **Otro modelo de la misma prenda.** El catálogo tiene varias calidades por
   tipo de prenda; se buscan y se comparan precios reales, talla por talla.
3. **Menos posiciones de bordado.** Cada posición se cobra por prenda: pasar de
   tres a una baja el pedido sin cambiar la prenda.
4. **Logotipo ya digitalizado.** Si el cliente ya lo tiene en el índice, no se
   vuelve a cobrar digitalización.

Lo que NO se hace: prometer un descuento, redondear a la baja, ni decir "déjame
ver qué puedo hacer" cuando no hay nada que hacer.

## "¿Por qué la talla grande cuesta más?"

Porque la lista oficial cobra por **tramos de talla**: un tramo cubre hasta XL y
otro de ahí para arriba. Así lo cobra el ERP. No es un recargo de la tienda.

## Los tres cargos que existen

Se derivan del pedido, no son banderas que alguien active a mano:
digitalización (una vez por logotipo + técnica + tamaño en todo el pedido: arte
nuevo o cambio de técnica, incluido bordado → estampado; un cambio de tamaño lo
confirma Diseño). El recorte de manga y la recodificación de un logotipo de otra
sucursal son gratis siempre: se anotan para producción y no suman. El Super Fast se
elige en la hoja final y sí se cobra: +$40 por logotipo bordado y +$50 por
digitalización, IVA incluido (Diego 2026-11-24).
Si preguntan por qué se cobra una digitalización, se dice el motivo que trae el
pedido para ese logotipo, con su clave y su monto. Los montos exactos los da el sistema;
no se citan de memoria.

## PENDIENTE DE UNITAM · descuentos por volumen

No hay tabla de descuentos por cantidad fuera de las listas. Si existe una
política, no está capturada, y mientras tanto no se promete.`,
  giros: `# Qué se lleva cada giro

Sirve para el cliente que llega sin saber qué pedir. No sustituye al catálogo:
después de orientar, se buscan las prendas reales con su precio.

| Giro                           | Lo que se lleva normalmente               |
| ------------------------------ | ----------------------------------------- |
| Restaurante, cocina, cafetería | Filipinas, mandiles, camisas de servicio  |
| Hospital, clínica, consultorio | Batas, filipinas quirúrgicas, antifluidos |
| Taller, fábrica, obra          | Overoles, camisolas, pantalón de trabajo  |
| Escuela                        | Playeras y polos escolares                |
| Hotel                          | Uniformes de camarista y recepción        |
| Oficina                        | Camisas y blusas de vestir                |
| Seguridad                      | Camisas tácticas y pantalón de servicio   |

## Cuando el cliente pide una comparación

Se comparan precio por talla, material y manga, que son datos reales. **No** se
compara durabilidad, encogimiento ni "cuál aguanta más lavadas": eso no está
medido en ninguna fuente y no se opina.

## PENDIENTE DE UNITAM · fichas técnicas

No hay ficha de composición, gramaje ni instrucciones de lavado por modelo. Es
lo que más se pregunta después del precio.`,
  problemas: `# Cuando algo sale mal

## El cliente viene molesto o a reclamar

Primero se reconoce, en una frase, sin excusas largas. Después: la política de
cambios, devoluciones y garantía **no está confirmada**, así que no se improvisa
una respuesta — se pasa con un asesor y se deja anotado el motivo. Un reclamo
mal contestado cuesta más que el pedido.

Lo que sí se puede resolver en el momento es lo del pedido que se está
capturando: quitar una prenda, corregir cantidades, cambiar un bordado.

## La vendedora se equivocó

- **De cliente:** se regresa con Atrás a «Datos del cliente» y se busca el correcto. Nada se
  pierde. Si el pedido entero era de otra persona, conviene empezar de cero con
  el botón de inicio, que avisa qué se pierde.
- **De talla o cantidad:** se corrige hablando ("que sean 8 de la M") o tocando.
  Queda "Deshacer" por diez segundos.
- **De lista de precios:** se cambia y todo el pedido se recalcula. Si un modelo
  no se vende en la lista nueva, se dice: eso no es precio cero.
- **De bordado:** cambiar logotipo, posición o tamaño invalida la vista previa y
  tira la firma. Es correcto: la firma aprobaba el diseño anterior.

## Se cayó el internet

La búsqueda de prendas, la de logotipos y la interpretación de lo que se dicta
corren en la propia tablet. Lo único que necesita red es la cuenta final,
porque los montos los calcula el servidor. El pedido capturado queda guardado en
la tablet aunque se recargue el navegador.

## No hay existencia

La existencia se consulta en vivo en el ERP (\`existencia_en_tiendas\`): qué
tienda tiene piezas y su teléfono. Si el ERP no contesta, no se afirma que "sí
hay": se levanta el pedido y el surtido lo confirma la sucursal. El pedido lleva dos
banderas para eso: surtir parcial y prendas dañadas.

## PENDIENTE DE UNITAM · política de cambios y garantía

Sin confirmar. Es el hueco que más se nota en un reclamo.`,
};
