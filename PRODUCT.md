# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Primaria: la trabajadora de mostrador de UNITAM (Uniformes de Tampico).** No es un perfil
técnico. Trabaja de pie, en tablet, con el cliente enfrente y alto volumen diario. El pedido se
levanta mientras se conversa, no después: lo que no se capture en la plática se pierde.

Además de ella, y confirmado por el dueño del producto, tres públicos ven lo que sale de aquí:

- **El cliente, sobre el mostrador.** La tablet se gira para que vea su pedido y para que firme.
  Todo lo que aparezca en pantalla es, por lo tanto, material que un tercero va a leer y aprobar:
  no hay pantallas «internas» en el camino del pedido.
- **Producción / Bordados.** El taller recibe lo que decide esta plataforma —clave de posición,
  medida en centímetros, aro, hilos, el JPG y el XML que viajan al NT—. Lo que importa ahí es que
  la instrucción llegue sin ambigüedad: se produce con la clave, no con el nombre.
- **Supervisión y gerencia.** Revisan pedidos y precios desde la misma plataforma.

## Product Purpose

Sustituir al ERP/POS de escritorio en el **levantamiento de pedidos en sucursal**: alta de
cliente, captura de prendas por talla, personalización con bordado, cargos, entrega, cobro y
firma, hasta dejar un pedido que el ERP acepte.

Éxito es un pedido completo —con bordado y firma— levantado en menos de tres minutos, que el ERP
no rechace y que el cliente haya podido leer y aprobar en la misma pantalla.

Va a las **102 sucursales reales**, así que el diseño tiene que absorber la variación entre ellas
sin rehacerse: dos tasas de IVA (16 % nacional y 8 % en región fronteriza), series de folio
distintas por sucursal, y cuatro listas de precios reales.

## Positioning

Lo que un producto vecino no podría copiar de verdad: **esta plataforma está construida sobre los
datos reales de producción de UNITAM, y declara en pantalla lo que no sabe.**

- 2 047 255 renglones de pedido reales (ene–ago 2026) leídos para derivar catálogos: 102
  sucursales, 27 estatus del ciclo, 4 listas de precios, 442 SKUs con precio, 9 548 reglas de
  posición de bordado, 26 859 logotipos del índice.
- Cada dato incompleto viaja marcado en el código y en la interfaz —foto genérica, precio
  estimado, medida pendiente de confirmar— en vez de rellenarse a ojo. Un hueco declarado es
  producto; un hueco disimulado es un pedido firmado sobre algo falso.

## Operating Context

- **Tablet de mostrador**, fija en una sucursal. La sucursal y quién atiende se recuerdan entre
  pedidos: la misma persona levanta veinte seguidos.
- **Entre un cliente y otro la tablet descansa** en una pantalla en reposo; el toque para entrar
  es el saludo del siguiente cliente.
- El pedido **se imprime y se revisa con el cliente** antes de que se vaya.
- El bordado sigue una cadena de evidencia legal que termina en una firma: lo que se firma es un
  diseño concreto, con su medida y su arte.
- El precio nunca es uno solo por prenda: es **lista × SKU × talla**, y las tallas extendidas
  cuestan más en 98 de 128 combinaciones.

## Capabilities and Constraints

Confirmado y no negociable:

- **Los 6 taps intocables** del flujo con bordado no se fusionan, ni se preseleccionan, ni se
  vuelven implícitos: consentimiento → activar bordado → elegir logo/texto → generar → firmar →
  confirmar. Es la cadena de evidencia, no deuda de interacción.
- **Los montos nunca vienen del cliente.** El servidor los calcula, con el mismo código que corre
  en el navegador.
- **El IVA no es 16 % fijo.** Depende de la sucursal.
- **Cumplimiento SAT** (RFC, Régimen Fiscal, Uso de CFDI con catálogos oficiales vigentes) es
  requisito del alta de cliente y de la facturación.
- **Datos personales fuera del repo.** Sin `leads.json`, sin `pedidos.json`, sin el CSV del ERP.
  El RFC no se indexa en la búsqueda de logotipos.
- **Cero rastro de plataformas de terceros de generación de código** en código, dependencias,
  metadatos, documentación o historial de git.
- **No se inventan datos.** Lo que no está en `datos-reales/` es un hueco declarado (§8 de
  `MASTER-DATOS-REALES.md`), se marca como pendiente y no se rellena.

Vocabulario que manda (el de la sucursal, no el del prototipo): _lado izquierdo_, _logotipo
centrado_, _digitalización_, _venta de mostrador_, _aplicar estilo_, _manual de medidas_,
_prospecto_, _surtido logotipo autorizado_.

Explícitamente sin decidir: no hay feed de inventario, así que la existencia en tienda se declara
«sin verificar» en vez de estimarse.

## Brand Commitments

- Nombre y marca **UNITAM · Uniformes de Tampico**, «uniformando a México desde 1996».
- Todos los colores y tipografías salen de `packages/design-system/tokens.css`. No se inventan.
  La tipografía de marca (Geist para interfaz, Playfair Display para títulos) es una decisión de
  marca de UNITAM, no un parámetro de craft.
- El asistente de la plataforma se llama **RENO** y propone; nunca resuelve por su cuenta un
  logotipo, porque el bordado se produce con la clave y hay decenas con la misma descripción.

## Evidence on Hand

- `datos-reales/MASTER-DATOS-REALES.md` — fuente de verdad de todo dato, catálogo, precio y cifra.
  Su §8 lista los huecos que no se pueden inventar.
- `docs/PROMPT MAESTRO.md`, `docs/ESTRUCTURA INCIAL PV-NT.md` — funcionalidad y captura literal de
  las pantallas del ERP actual.
- `docs/AUDITORIA GENERAL.md` — auditoría de PRUEBA 1: los 6 taps, los bloqueadores heredados, los
  tokens de marca reales.
- `conocimiento/` — reglas del ERP leídas del código fuente de `NT-ventas`, con cita de archivo y
  línea.
- `evals/datos/` — 53 módulos y 2 564 aserciones que fijan las reglas contra los datos reales.

**Ausencias que no se deben fabricar:** el catálogo de anchos por carácter de las letras bordadas
(`Usp_ObtieneCatLetrasTam`), cuántos caracteres caben por posición y talla
(`Usp_ObtieneCaracteresTextosPrendas`), el valor de color RGB de los 301 hilos de la carta IRIS, la
existencia en tienda, el peso por SKU, y el monto real del cargo express.

## Product Principles

1. **Un dato incompleto se declara, nunca se disimula.** La marca de «estimado» es parte del
   producto, no una disculpa.
2. **El pedido se arma mientras se platica.** La pantalla acompaña una conversación; no es un
   formulario que se llena en silencio.
3. **Lo que se firma es lo que se vio.** Cambiar el logo, el texto, el tamaño o la posición
   invalida la vista previa y tira la firma.
4. **El mismo cliente ve la misma plataforma**, venga de la base del ERP o se dé de alta hoy. Las
   diferencias de pantalla por cómo se capturó a alguien son defectos, no reglas.
5. **La regla del ERP gana sobre la comodidad de la interfaz**, y se cita con archivo y línea.

## Accessibility & Inclusion

No hay un requisito específico establecido por el negocio (confirmado con el dueño del producto).
Se mantiene el piso general: área de toque de 44 px como mínimo en todo control, contraste AA, y
sin bloquear el zoom —una colaboradora con la vista cansada tiene derecho a acercar la pantalla—.
