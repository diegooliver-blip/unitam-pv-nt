# PROMPT MAESTRO — Rediseño de plataforma UNITAM (Levantamiento de Pedidos en Sucursal)

## 0. Instrucción para quien use este prompt (IA de diseño/desarrollo)

Actúa como un equipo de producto + diseño UX/UI + desarrollo frontend senior. Tu tarea es **diseñar y construir una nueva plataforma web/app** que reemplace al sistema actual de UNITAM (Uniformes de Tampico): un ERP/POS de escritorio, estilo Windows/Office 2013, que las trabajadoras de sucursal usan a diario para levantar pedidos, cotizaciones, dar de alta clientes y consultar inventario.

El sistema actual es funcionalmente completo pero **viejo, lento y complicado**. La misión NO es reinventar el negocio: es **trasladar el 100% de la funcionalidad e información existente** (todos los campos, botones, validaciones, datos que se capturan) a una interfaz **moderna, rápida, simple e intuitiva**, pensada para uso diario intensivo por trabajadoras de sucursal (no perfiles técnicos), en jornadas de alto volumen de pedidos.

No omitas ningún campo, botón o columna listado abajo: cada uno representa una función real que el negocio usa hoy. Donde el sistema viejo tiene un patrón malo de UX (ver sección 6), consérvalo funcionalmente pero resuélvelo visualmente.

---

## 1. Contexto de negocio

- Empresa: Uniformes de Tampico (sistema interno "UNITAM").
- Usuario final principal: trabajadoras en sucursal (venta mostrador / levantamiento de pedidos), no personal de TI.
- Producto vendido: uniformes/prendas (camisas, etc.) con variantes de **talla, color y género** (Dama, Caballero, Unisex), con posibilidad de **bordados/impresiones/logotipos personalizados** por prenda.
- El negocio maneja: venta mostrador, pedidos a domicilio/paquetería, apartados, cotizaciones, facturación fiscal mexicana (RFC, CFDI), manejo de inventario multi-nivel por sucursal/almacén, y estructura de agentes/vendedores con comisiones.
- Ambiente actual de prueba: servidor "172.16.0.12", usuario "USUARIO DE PRUEBAS", sucursal "PRUEBAS" — son datos de entorno de desarrollo, no de producción.
- Cumplimiento fiscal mexicano (SAT) es un requisito **no negociable**: RFC, Régimen Fiscal, Uso de CFDI deben usar catálogos oficiales vigentes.

## 2. Objetivo del rediseño

1. Reemplazar la experiencia de escritorio (ribbon estilo Office, ventanas modales pesadas, grids densos) por una **web app moderna**, responsiva, rápida (percepción de velocidad: transiciones instantáneas, sin recargas de pantalla completa, autoguardado/estados optimistas donde aplique).
2. Simplificar sin perder poder: reducir la carga cognitiva (menos botones simultáneos, agrupación clara, jerarquía visual), pero mantener acceso a **todas** las funciones actuales.
3. Priorizar el flujo más usado: **levantar un pedido nuevo** de principio a fin (buscar/crear cliente → agregar productos con talla/color → agregar bordados/logotipos → definir entrega/dirección → observaciones → guardar/facturar) debe poder hacerse en el menor número de clics y sin salir de contexto siempre que sea posible (preferir paneles laterales/inline sobre modales bloqueantes cuando la tarea es corta).
4. Corregir bugs de UX heredados (ver sección 6) sin perder ninguna funcionalidad.
5. Mantener trazabilidad (usuario y sucursal que capturó cada registro) de forma automática y visible pero no intrusiva.

## 3. Mapa de navegación (a preservar, reorganizar visualmente)

Sidebar principal con secciones (algunas detectadas completas, otras a completar cuando el usuario aporte más capturas):

### Sección "Ventas" (completamente mapeada)

- Cotizaciones
- Pedidos
- Facturas
- Consulta de Pedido
- Pedidos Mensuales
- Pedidos PickUp
- Solicitud de Logotipos
- Autorizaciones de Logotipos
- Diario Ventas
- Cierre Diario
- Centralizador de Ventas
- Venta por Sucursal
- Vendedor Personalizado
- Comisiones
- Venta Concentrado
- Top 10 CEDIS
- Top Ventas Domicilio
- Top Ciudad en $
- Top Ciudad en Pzas.
- Top Supervisor
- Calendario de Ventas
- Cancelaciones por Supervisor
- Liquidaciones por Supervisor
- Venta por Lista (submenú desplegable, contenido pendiente de más detalle)

### Otras secciones del sidebar (nombres confirmados, contenido pendiente)

- CRM
- Distribución
- Compras

> Nota para el diseñador: agrupa estos ítems por frecuencia de uso real (una trabajadora de sucursal usa a diario Pedidos, Nuevo Pedido, Cotizaciones, Consulta de Pedido; usa rara vez los reportes tipo "Top Ciudad en $"). Propone una navegación de dos niveles: accesos directos frecuentes arriba, reportes/administrativo colapsado abajo.

## 4. Módulos y pantallas detalladas (funcionalidad exacta a replicar)

### 4.1 Pedidos → Nuevo Pedido (pantalla principal, la más usada)

**Encabezado / metadatos del pedido:**

- Cliente: campo de búsqueda con autocompletado + botón para agregar cliente nuevo (abre alta de cliente, ver 4.5) + botón de acceso a detalle/perfil del cliente.
- Línea secundaria mostrando los datos del cliente ya seleccionado.
- RFC (se autocompleta del cliente, editable).
- Prospecto: búsqueda alterna a Cliente (para ventas a prospectos no convertidos aún en cliente).
- Orden de Compra (referencia del cliente, opcional).
- Entrega: selector de tipo de entrega (con acceso a más detalle, icono calendario/camión).
- Paquetería: indicador de método de envío asociado (se actualiza según selección de entrega/dirección).

**Panel de totales (siempre visible, tipo resumen fijo):**

- Fecha del pedido.
- Sub Total, IVA, Total (IVA desglosado).
- Monto Apartado (para pedidos con anticipo).
- Total de prendas, peso total en Kg.
- Total de logotipos, total MC (multi-color / mano de obra, confirmar con negocio).
- Total general destacado visualmente (mantener el concepto de "monto final siempre visible y prominente", inspirado en el display tipo caja registradora del sistema viejo, pero con estética moderna).

**Tabla de partidas del pedido** (línea por línea de productos agregados):

- Columnas: posición, SKU, modelo/SKU relacionado, MC, grupo, lista de precios aplicada, cantidad, precio unitario, número de prendas, costo de bordado, costo de cintas, importe, IVA, subtotal.
- Acciones por partida: editar, duplicar, reutilizar (copiar configuración a nueva línea), expandir/contraer (ver detalle de tallas/colores dentro de una misma línea agregada), eliminar.
- Acción global "Agregar Prenda" → abre el selector de Productos (4.3).
- Acción "Agregar Servicio" → agrega conceptos de servicio (no prenda física) al pedido.
- Acción "Complemento" y "Cotización" (convertir pedido desde/hacia cotización) — flujo a confirmar con negocio, documentar como pendiente si no hay más info.
- Acción "Super Fast": modo de captura acelerada (probablemente por código/SKU directo sin abrir modal completo) — proponer como atajo de teclado/captura rápida por código de barras en el rediseño.

**Opciones del pedido (toggles):**

- Surtir Parcial (permite entregar el pedido incompleto).
- Prendas Dañadas.
- Todo MC.
- Recuperar (recuperar partidas eliminadas o pedido previo).
- IVA Desglosado (mostrar IVA separado en el total).
- Incluir costo de logotipo en el total.
- Incluir costo de cinta en el total.
- Cambiar Lista de Precios (aplicar otra lista de precios a todo el pedido).

**Información de agente/estatus:**

- Agente que realiza la venta (para comisiones).
- Estatus del pedido (solo lectura hasta que avanza el flujo).
- Fletes (detalle de costo de envío, con submenú).

**Sección "Bordados e Impresiones":**

- Tabla independiente para personalización de prendas: clave, descripción, estilo, texto a bordar/imprimir, cantidad, lista de precios, precio unitario, importe, IVA, subtotal.
- Selector de Logotipo (imagen/diseño a aplicar).
- Datos de Posición del bordado en la prenda (claves de línea, sub-línea y posición — catálogo interno de dónde va el bordado en la prenda, ej. pecho, manga, espalda).
- Acciones: agregar, editar, eliminar, "convertir en estilo" (guardar esta combinación como estilo reutilizable).

**Tabs inferiores del pedido (tratar como sub-secciones del mismo documento, no pantallas separadas):**

- Resumen del Pedido (vista actual descrita arriba).
- Cintas (gestión de cintas/detalles adicionales de empaque o identificación — pendiente detalle exacto).
- Entregas (probablemente desglose de fechas/sucursal de entrega si el pedido se entrega en partes — pendiente detalle exacto).

**Modal "Observaciones" (accesible desde botón Observ.):**

- Textarea de observaciones con texto legal precargado por default (editable), ejemplo real capturado:
  - "Una vez facturado el apartado no se aceptará ningún tipo de modificación, devolución o cancelación."
  - "Es obligatorio presentar este comprobante para la entrega del pedido."
  - "Favor de firmar de conformidad este apartado."
- Formulario de Dirección de Entrega dentro del mismo modal: dirección (selector de direcciones guardadas del cliente), número exterior, número interior, calle, código postal, colonia, atención a (nombre de quien recibe), teléfono, celular, municipio/delegación, estado, paquetería (selector, ej. "Entrega Local"), sucursal de despacho.
- Campos calculados de solo lectura: peso máximo por paquete (Kg), peso total del pedido (Kg), fletes a cobrar — se calculan automáticamente según productos y no deben ser editables manualmente en el rediseño (mantener como solo lectura, pero mostrar claramente que son calculados, no vacíos/deshabilitados sin explicación).

**Acciones generales del pedido:** Guardar, Vista Previa (preview de documento/ticket), Enviar Correo (mandar el pedido/cotización por email al cliente), Cancelar.

### 4.2 Selector de Productos (modal/panel "Productos")

Este es el componente crítico de captura de línea de pedido. Debe permitir:

- Búsqueda de producto por nombre/SKU con autocompletado.
- Filtros: incluir descontinuados (checkbox), género (Todos / Dama / Caballero / Unisex — radio/segmented control), color (selector), lista de precios a aplicar.
- Al seleccionar un producto se muestran de solo lectura: SKU, descripción, color, género.
- **Tabla de tallas** — el corazón de la captura: por cada talla disponible del producto/color seleccionado se muestra:
  - Precio sin IVA y con IVA (el precio puede variar por rango de talla — ejemplo real: tallas 32-44 a un precio, tallas 46-52 a precio superior; el motor de precios debe soportar reglas de precio por rango de talla).
  - Existencia en almacén, cantidad a traspasar, cantidad en almacén.
  - Existencia en tienda, cantidad en tienda.
  - Programado, máximo, en tránsito, planeado (niveles de disponibilidad/planeación de inventario — mostrar como indicador visual de disponibilidad, ej. barra o semáforo, no solo números).
  - Checkbox "Vta." para marcar qué talla(s) se están agregando al pedido (y su cantidad).
  - Cada fila de talla es expandible (para ver detalle adicional, ej. por lote/color específico).
  - Imagen real del producto visible en panel lateral al seleccionar.
- Sub-sección "Impresiones" dentro del mismo selector: permite añadir bordado/impresión directamente al producto que se está agregando (descripción, estilo, texto, cantidad, lista de precios, precio unitario, importe, IVA, subtotal).
- Botón para guardar la lista de precios usada como favorita/default (icono de disco junto a Lista de Precios).

**Rediseño sugerido:** convertir este modal denso en un panel de búsqueda con tarjetas de producto (imagen + nombre + rango de precio) y, al seleccionar, una vista de tallas tipo "selector de talla" con disponibilidad visual clara (in stock / bajo stock / agotado / en tránsito) — mucho más rápido de escanear visualmente que la tabla actual.

### 4.3 Pedidos → Listado "Pedidos"

- Filtros: sucursal, año, mes, rango de fecha inicial/final, checkbox "Sin Cobro de Flete", checkbox "B2B Distribuidores".
- Acciones: Nuevo (crear pedido), Generar Factura (facturar uno o varios pedidos seleccionados), Unificar Pedidos (combinar varios pedidos en uno).
- Herramientas de consulta/reporte: Exportar a Excel, Vista Previa, Detalle, Rastreo (tracking de envío), Bloqueados (pedidos bloqueados por algún motivo, ej. crédito), Logos Sin Autorizar (pedidos con logotipos pendientes de autorización), Buscar Pedidos (búsqueda avanzada), Entregados al Cliente (marcar/filtrar pedidos ya entregados).
- Buscador de texto libre sobre la tabla.
- Columnas de la tabla: fecha, número de pedido, agente, clave de cliente, nombre de cliente, RFC, total, saldo pendiente, estatus, recibido en tienda, días en tienda, entregado al cliente, método de envío (con indicador de color/estado, ej. Estafeta con punto rojo=pendiente / verde=completado, o Entrega Local).
- Estatus reales observados: "ELABORADO" (pedido capturado, en proceso). Mostrar como badge/chip de color, no como texto plano de base de datos.

### 4.4 Ventas → Cotizaciones

- Filtros: sucursal, año, mes.
- Acciones: Agregar (nueva cotización), Editar.
- Herramientas: Exportar a Excel, Buscar Cotizaciones, checkbox "Corte por Fecha".
- Buscador de texto libre.
- Columnas: fecha, folio de cotización, agente (clave), nombre de agente, cliente, prospecto (si aplica), total, monto perdido (si la cotización no se concretó), contacto, estatus, comentario, fecha de modificación.
- Estatus reales observados: "EN_PEDIDO" (la cotización ya se convirtió en pedido) — mostrar como badge de color, con trazabilidad clara del ciclo cotización → pedido.
- Una cotización debe poder convertirse directamente en pedido (flujo cotización → pedido, visible en el estatus).

### 4.5 Alta de Cliente ("Nuevo Cliente")

Modal/formulario con dos secciones (tabs): **Datos Generales** y **Direcciones de Envío** (contenido de este segundo tab pendiente de captura).

**Datos Generales:**

- Clave, Nombre, Nombre Corto (con acciones de vista previa y exportar/documento junto al campo).
- Tipo de Cliente: Venta mostrador / Persona Física / Persona Moral (con sus claves de catálogo fiscal SAT).
- RFC.
- Régimen Fiscal (catálogo oficial SAT, default "Sin obligaciones fiscales").
- Uso de CFDI (catálogo oficial SAT, default "Sin efectos fiscales").
- Correo 1, Correo 2.
- Vendedor asignado.
- Lista de Precios asignada al cliente (para que sus pedidos usen automáticamente su lista de precios).
- Captura y Sucursal: autocompletados con el usuario y sucursal en sesión, de solo lectura (trazabilidad).
- Dirección Fiscal: nombre de la dirección (default "PRINCIPAL"), contacto, calle y número, colonia, municipio/delegación, ciudad, estado, código postal, país (default México), teléfono 1 y 2.
- Observaciones (texto libre).

**Requisito crítico:** el formulario debe validar RFC y usar los catálogos oficiales vigentes del SAT para Régimen Fiscal y Uso de CFDI (México), ya que el sistema factura fiscalmente (CFDI).

## 5. Reglas de negocio detectadas (preservar en el rediseño)

- El pedido, una vez facturado/apartado, no admite modificación, devolución ni cancelación (regla de negocio explícita, mostrada como aviso legal en el pedido) — debe traducirse en validaciones reales del sistema, no solo texto.
- Comprobante de apartado obligatorio para entrega del pedido, con firma de conformidad — considerar firma digital/checkbox de aceptación en el rediseño.
- Precios varían por rango de talla (tallas extendidas más caras) y por lista de precios asignada al cliente/canal (ej. "DISTRIBUID" para distribuidores vs. lista pública).
- Inventario se maneja en múltiples niveles por sucursal: existencia en almacén central, existencia en tienda, cantidades en tránsito, programadas y planeadas — el motor de disponibilidad debe combinar estos niveles para decir "se puede vender esta talla hoy sí/no" de forma clara para la trabajadora.
- Ciclo de vida logístico de un pedido: elaborado → recibido en tienda → días en tienda → entregado al cliente, con método de envío (entrega local o paquetería tipo Estafeta) y estado de rastreo.
- Ciclo cotización → pedido: una cotización puede "perderse" (monto perdido registrado) o convertirse en pedido.
- Trazabilidad automática: todo registro (cliente, pedido, cotización) guarda quién (usuario) y dónde (sucursal) lo capturó.
- Existen procesos de autorización para logotipos/bordados (badge "Aut Logos" con contador de pendientes) — flujo de aprobación antes de producir la prenda personalizada.
- Existen "Prospectos" como entidad separada de "Clientes" (badge con contador) — permite vender/cotizar a alguien que aún no es cliente formal.

## 6. Deuda de UX del sistema actual (corregir en el rediseño, sin perder funcionalidad)

- Placeholders rotos: campos vacíos muestran literalmente "[EditValue is null]" → usar placeholders reales ("Selecciona una opción", campo vacío estilizado).
- Estatus mostrados como enum crudo de base de datos ("EN_PEDIDO", "ELABORADO") → usar etiquetas humanas + color (badges/chips): ej. "En pedido" (azul), "Elaborado" (verde), etc.
- Fechas nulas mostradas como "01-ene.-0001" → mostrar vacío o "—".
- Exceso de modales bloqueantes para tareas simples → usar paneles laterales (drawers) o inline edit cuando la tarea es corta; reservar modales de pantalla completa solo para flujos complejos (ej. selector de productos con tabla de tallas).
- Ribbon con decenas de iconos pequeños sin agrupar por prioridad → rediseñar con jerarquía clara (acciones primarias grandes y visibles, acciones secundarias en menú "más opciones").
- Tablas muy densas con encabezados truncados ("Trá...", "Plan...") → repensar qué columnas se muestran por default vs. bajo demanda (columnas configurables / vista compacta vs. detallada).
- Indicadores de inventario solo numéricos → agregar indicadores visuales (semáforo/barra) de disponibilidad real para decisión rápida en mostrador.
- Sistema pensado para mouse+teclado de escritorio → el rediseño debe funcionar también en tablet (uso probable en mostrador de sucursal), con targets táctiles grandes y buen soporte de teclado numérico para captura rápida de cantidades.

## 7. Prioridades de diseño visual

- Estética moderna, limpia, con alto contraste y tipografía legible a distancia de mostrador.
- Color como lenguaje de estado (verde=completo/disponible, amarillo=parcial/pendiente, rojo=bloqueado/agotado/vencido) consistente en toda la app.
- El total del pedido debe seguir siendo el elemento más prominente de la pantalla en todo momento durante la captura (heredar el concepto del display "caja registradora" pero con estética moderna, ej. tarjeta fija sticky con el total).
- Feedback inmediato: al agregar una prenda, tocar una talla, o cambiar cantidad, el total y el resumen deben actualizarse sin fricción visible.
- Priorizar velocidad de captura: búsqueda de producto por código/SKU con escaneo de código de barras si es posible, atajos de teclado para el flujo más común (agregar prenda → talla → cantidad → siguiente).

## 8. Alcance de este prompt / próximos pasos

Este documento refleja **todo lo capturado hasta la fecha** a partir de screenshots del sistema actual (pantallas: Nuevo Pedido, modal Observaciones, modal Productos —vacío y con datos reales—, sidebar Ventas, listado Cotizaciones, listado Pedidos, modal Nuevo Cliente). Quedan pendientes de documentar (marcar como "no definido, no inventar" si se construye antes de tener esa info):

- Contenido de menús CRM, Distribución, Compras.
- Resto de módulo "Venta por Lista" y reportes tipo Top/Comisiones (solo se conocen los nombres, no el contenido de pantalla).
- Flujo completo de tabs "Cintas" y "Entregas" dentro del pedido.
- Tab "Direcciones de Envío" del modal Nuevo Cliente.
- Detalle funcional exacto de botones "Super Fast", "Complemento", "Reutilizar", "Todo MC".

Cuando se disponga de más capturas, este prompt debe actualizarse antes de tomarse como definitivo para desarrollo.
