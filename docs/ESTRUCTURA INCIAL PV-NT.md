# Estructuración IA UNITAM — Captura de pantallas del sistema actual (memoria de trabajo)

> Documento vivo. Se va llenando con CADA screenshot que el usuario envía, con el mayor detalle posible (campos, botones, checkboxes, columnas, textos exactos, jerarquías de menú, estados).

## Contexto general del proyecto

- Sistema actual: ERP/POS de escritorio (Windows, look Office 2013) llamado **UNITAM**, usado en sucursal por las trabajadoras para levantar pedidos. Empresa detrás: parece ser "Uniformes de Tampico" (dominio visto: uniformesdetampico.com.mx).
- Problema: sistema viejo, lento, complicado.
- Objetivo: diseñar una app/web nueva, rediseñada, más rápida y simple, que sea una réplica funcional (misma información, opciones y funcionalidades) pero modernizada — para trabajadoras en sucursal, enfocada en levantamiento de pedidos.
- El usuario ya solicitó **BUILD PROMPT** el 2026-09-09 — se generó el prompt maestro (ver documento separado `claude/PROMPT-MAESTRO-UNITAM.md`). Este documento de captura sigue vivo por si se agregan más pantallas después y hay que regenerar el prompt.

---

## Imagen 1 — Modal "Observaciones" (dentro de Nuevo Pedido)

**Tipo de componente:** Modal/ventana emergente.

- Header: título "Observaciones", botón "✓ Aceptar" (icono check verde), botón cerrar (X rojo, esquina sup. derecha).
- Sección "Observaciones": textarea grande con texto precargado (aparece resaltado/seleccionado en azul), texto por default:
  1. "Una vez facturado el apartado no se aceptará ningún tipo de modificación, devolución o cancelación."
  2. "Es obligatorio presentar este comprobante para la entrega del pedido."
  3. "Favor de firmar de conformidad este apartado."
     (Es decir, el sistema precarga un texto legal/aviso editable por línea.)
- Sección "Dirección de Entrega" (subformulario dentro del mismo modal):
  - Dirección (dropdown/selector, aparece "[EditValue is null]" cuando vacío — bug/placeholder visual del sistema viejo)
  - Núm. Ext. (input texto)
  - Núm. Int. (input texto)
  - Calle (input texto, ancho completo)
  - Código Postal (input texto)
  - (un campo de texto ancho debajo de Calle, sin label visible — posible "Colonia" duplicado o "Referencia")
  - Atención a (input texto)
  - Colonia (input texto)
  - Teléfono (input texto)
  - Celular (input texto)
  - Municipio / Deleg. (input texto)
  - Paquetería (dropdown, valor default "Entrega Local")
  - Sucursal (dropdown, valor default "PRUEBAS")
  - Estado (input texto)
  - Peso máx. por paquete (input numérico, unidad Kg, deshabilitado/gris — probablemente calculado)
  - Peso total de este pedido (input numérico, unidad Kg, deshabilitado/gris — calculado)
  - Fletes a cobrar (input numérico, deshabilitado/gris — calculado)

## Imagen 2 — Modal "Productos" (selector de productos dentro de Nuevo Pedido) — versión vacía

**Tipo de componente:** Modal/ventana emergente grande.

- Header: título "Productos", botón "✓ Aceptar", botón cerrar (X rojo).
- Sección "Producto":
  - Filtros: checkbox "Incluir Descontinuados"
  - Género: radio buttons — Todos (seleccionado default), Dama, Caballero, Unisex
  - Color: dropdown, valor "Todos" (resaltado en amarillo — posible indicador de campo activo/filtro aplicado)
  - Producto: campo buscador/dropdown combinado (input + selector)
  - SKU: input deshabilitado (se llena al seleccionar producto)
  - Descripción: input deshabilitado
  - Color: input deshabilitado (duplica el filtro de arriba, aquí es de solo lectura del producto seleccionado)
  - Género: input deshabilitado
  - Lista de Precios: dropdown ("[EditValue is null]" cuando vacío)
  - Botón pequeño con icono de guardar/disco junto a Lista de Precios
- Tabla de tallas/existencias (centro), columnas:
  - Talla | $ s/IVA | $ c/IVA | Exi.Alm. (existencia almacén) | Trasp. (traspaso) | Ctd.Alm. (cantidad almacén) | Exi.Tda. (existencia tienda) | Ctd.Tda. (cantidad tienda) | Progr. (programado) | Máx | Trá... (tránsito, truncado) | Plan... (planeado, truncado) | Vta. (venta) | F Tda. (¿fecha tienda?)
- Panel derecho: "Imagen" — preview de imagen del producto (vacío en el screenshot).
- Sección inferior "Impresiones" (tabla, para bordados/impresiones ligadas al producto):
  - Columnas: Descripción | Estilo | Texto | Cant. | Lista de Precios | P. Unitario | Importe | IVA | Subtotal

## Imagen 3 — Menú lateral de navegación "Ventas" (sidebar)

**Tipo de componente:** Sidebar colapsable (flecha "<" para contraer), sección "Ventas".
Ítems, en orden, con sus iconos:

1. Cotizaciones
2. Pedidos
3. Facturas
4. Consulta de Pedido
5. Pedidos Mensuales
6. Pedidos PickUp
   — separador —
7. Solicitud de Logotipos
8. Autorizaciones de Logotipos
   — separador —
9. Diario Ventas
10. Cierre Diario
11. Centralizador de Ventas
12. Venta por Sucursal
13. Vendedor Personalizado
14. Comisiones
15. Venta Concentrado
    — separador —
16. Top 10 CEDIS
17. Top Ventas Domicilio
18. Top Ciudad en $
19. Top Ciudad en Pzas.
20. Top Supervisor
21. Calendario de Ventas
22. Cancelaciones por Supervisor
23. Liquidaciones por Supervisor
24. Venta por Lista (tiene flecha ▾, submenú desplegable, contenido cortado)

## Imagen 4 — Pantalla completa "Nuevo Pedido" (módulo Pedidos → Nuevo Pedido)

**Tipo:** Vista principal de captura de pedido, estilo ribbon (Office 2013).

- Título de ventana: "UNITAM". Tabs superiores: "Pedidos" (activo) y "Nuevo Pedido" (sub-tab activo).

### Ribbon / Toolbar (agrupado por secciones)

**Grupo "Pedido":** Guardar (icono disco), Vista Previa, Enviar Correo, Observ. (abre modal Observaciones), Cancelar (icono X)

**Grupo "Partidas":** Super Fast (icono rayo), Agregar Prenda, Agregar Servicio, Complemento, Cotización, Editar, Duplicar, Reutilizar, Expander, Contraer, Eliminar

**Grupo "Opciones" (checkboxes):** Surtir Parcial ✅ (default), P. Dañadas ⬜, Todo MC ⬜, Recuperar ⬜, IVA Desglosado ✅ (default), Incluir $ logotipo ⬜, Incluir $ cinta ⬜, Cambiar Lista Precios (botón)

**Grupo "Información":** Agente (dropdown), Estatus (deshabilitado en pedido nuevo), Fletes (dropdown con flecha)

### Encabezado del pedido

- Cliente (input con búsqueda 🔍, botón + agregar cliente nuevo — abre modal "Nuevo Cliente", Imagen 8 —, botón adicional icono tarjeta/perfil)
- Cliente (línea secundaria con datos del cliente seleccionado)
- RFC (input)
- Prospecto (input con búsqueda 🔍)
- Ord. Compra (input)
- Entrega (dropdown)
- Botón pequeño icono calendario/camión junto a Entrega
- Paquetería: NA (texto informativo)

### Panel de información/totales (esquina superior derecha)

Fecha, Sub Total, Monto Apartado, IVA, Total Prendas / Peso Kg, Total Logotipos / Total MC, Total (display grande fondo negro texto verde estilo "caja registradora")

### Tabla principal de partidas del pedido

Columnas: (checkbox) | POS | SKU | Modelo / Sku Relacionado | MC | Grupo | Lista de Precios | Cant. | P. Unitario | Prendas | Bordado | Cintas | Importe | IVA | Subtotal

### Sección inferior "Bordados e Impresiones"

Botones: Agregar, Editar, Eliminar, Convertir en estilo. Tabla: Clave | Descripción | Estilo | Texto | Cant. | Lista de Precios | P. Unitario | Importe | IVA | Subtotal. Paneles derecho "Logotipo" y "Posición" (Cve lin, Cve slin, Cve pos)

### Tabs inferiores del documento

Resumen del Pedido, Cintas, Entregas

### Sidebar lateral izquierdo

Secciones de menú principal: Ventas (ver Imagen 3), CRM, Distribución, Compras (contraídas, pendiente detalle)

### Barra de estado (parte inferior de la ventana)

"Conectado a 172.16.0.12 | SISTEMAS11", dropdown "Office 2013" (selector de skin/tema visual), icono "Aut Logos" badge (9), icono "Prospectos" badge (15), icono rayo, "Separar PDF", "PRUEBAS" (sucursal activa), "USUARIO DE PRUEBAS" (usuario logueado)

## Imagen 5 — Tab "Cotizaciones" (listado, dentro de Pedidos)

**Tipo:** Vista de listado/grid con toolbar ribbon.

- Tabs superiores: "Pedidos", "Nuevo Pedido", "Cotizaciones" (activo).
- Grupo "Edición": Agregar (+ icono), Editar (icono documento)
- Grupo "Búsqueda": Sucursal (dropdown, "PRUEBAS"), Año (dropdown, "2026"), Mes (dropdown, "Septiembre"), Actualizar (icono refresh circular)
- Grupo "Herramientas": Exportar a Excel (icono verde Excel), Buscar Cotizaciones (icono lupa/documento), checkbox "Corte por Fecha"
- Barra de búsqueda de texto libre: "Enter text to search..." sobre la tabla (filtro instantáneo tipo grid)
- Tabla de resultados, columnas: Fecha | Cotización | Agente | Nombre Agente | Cliente | Prospecto C... (truncado) | Total | $ Perdida | Contacto | Estatus | Comentario | Fecha Mod.
- Fila de ejemplo: 04-sep.-2026 14:27 | PB000000000000244 | PRUEBAS | USUARIO DE PRUEBAS | MARTHA URIBE | (vacío) | $383.99 | (vacío) | MARTHA | EN_PEDIDO | (vacío) | 01-ene.-0001... (fecha placeholder rara, posible bug de fecha nula del sistema viejo)
- Estatus visto: "EN_PEDIDO" (formato con guión bajo, estilo enum de base de datos expuesto directo en UI — a corregir/humanizar en el rediseño).
- Sidebar "Ventas" visible a la izquierda con "Cotizaciones" resaltado como item activo.

## Imagen 6 — Tab "Pedidos" (listado principal)

**Tipo:** Vista de listado/grid con toolbar ribbon, la más completa en cuanto a filtros/acciones.

- Tabs superiores: "Pedidos" (activo), "Nuevo Pedido", "Cotizaciones"
- Grupo "Edición": Nuevo (+ icono, crea Nuevo Pedido), Generar Factura (icono código QR/factura), Unificar Pedidos (icono documentos combinados)
- Grupo "Filtros": Sucursal (dropdown "PRUEBAS"), Año (dropdown "2026"), Mes (dropdown "Septiembre"), Exportar (icono Excel), Fecha Inicial (date picker "01-sep-20..."), Fecha Final (date picker "09-sep-20..."), Fletes sin cobro (icono etiqueta/impresora), checkbox "Sin Cobro de Flete", checkbox "B2B Distribuidores", Actualizar (icono refresh)
- Grupo "Consultas y Reportes": Vista Previa (icono ojo), Detalle (icono lupa), Rastreo (icono ubicación/pin — tracking de envío), Bloqueados (icono candado), "NA Logos Sin Autorizar" (icono etiqueta, con badge "NA"), Buscar Pedidos (icono lupa grande), Año/Mes (repetidos, filtros de reportes), Entregados al Cliente (icono check con camión)
- Barra de búsqueda: "Enter text to search..."
- Tabla de resultados, columnas: Fecha | Pedido | Agente | Clave | Cliente | RFC | Total | Saldo | Estatus | Recibido Tda | Días en Tda | Entregado Cte | Enviar por
- Filas de ejemplo (5 pedidos reales, todos Estatus "ELABORADO", Saldo $0.00):
  - 08-sep.-2026 | PB000000000000010509 | USUARIO DE P... | GERMANCASTIL... | GERMAN CASTILLO | XAXX010101000 | $852.99 | Entrega Local
  - 04-sep.-2026 | PB000000000000010508 | USUARIO DE P... | MARTHAU | MARTHA URIBE | XAXX010101000 | $310.00 | Estafeta (punto rojo — posible "pendiente de envío")
  - 04-sep.-2026 | PB000000000000010507 | USUARIO DE P... | MARTHA URIBE | MARTHA URIBE | $1,307.29 | Estafeta (punto verde — posible "enviado/completo")
  - 03-sep.-2026 | PB000000000000010506 | USUARIO DE P... | MARTHA URIBE | MARTHA URIBE | $286.00 | Entrega Local
  - 01-sep.-2026 | PB000000000000010505 | USUARIO DE P... | F-DEM010101AB2 | INNOVA SPORT | XAXX010101000 | $45,465.10 | Entrega Local
- Nota: columna "Enviar por" usa un semáforo de color (punto rojo/verde/gris) junto al método de envío — patrón de estatus visual a conservar/mejorar en rediseño.
- Columnas "Recibido Tda", "Días en Tda", "Entregado Cte" vacías en los ejemplos — corresponden al ciclo de vida logístico del pedido (recepción en tienda, días en tienda, entrega al cliente).

## Imagen 7 — Modal "Productos" con datos reales cargados (mismo modal de Imagen 2, ahora con producto seleccionado)

- Producto buscado/seleccionado: "CAMISA CASUAL ML GAB LIGERA PAL VINO PC RAYAS MNO"
- SKU: CACSML0B55
- Descripción: CAMISA CASUAL ML GAB LIGERA PAL
- Color: VINO PC RAYAS MNO
- Género: Caballero
- Lista de Precios: DISTRIBUID (valor seleccionado en dropdown)
- Tabla de tallas con datos reales:
  | Talla                                        | $ s/IVA | $ c/IVA | Exi.Alm. | Ctd.Alm. | Exi.Tda. | Ctd.Tda. | Progr. | Máx | Trans | Planea. | Vta. | F Tda. |
  | -------------------------------------------- | ------- | ------- | -------- | -------- | -------- | -------- | ------ | --- | ----- | ------- | ---- | ------ |
  | 32                                           | $276.72 | $321.00 | 170      | 0        | 0        | 0        | 54     | 0   | 0     | 0       | ✅   | ⬜     |
  | 34                                           | $276.72 | $321.00 | 224      | 0        | 0        | 0        | 108    | 0   | 0     | 0       | ⬜   | ⬜     |
  | 38                                           | $276.72 | $321.00 | 601      | 0        | 0        | 0        | 108    | 0   | 0     | 0       | ✅   | ⬜     |
  | 40                                           | $276.72 | $321.00 | 624      | 0        | 0        | 0        | 108    | 0   | 0     | 0       | ⬜   | ⬜     |
  | 42 (fila seleccionada, resaltada azul claro) | $276.72 | $321.00 | 421      | 0        | 0        | 0        | 108    | 0   | 0     | 0       | ✅   | ⬜     |
  | 44                                           | $276.72 | $321.00 | 222      | 0        | 0        | 0        | 0      | 0   | 0     | 0       | ⬜   | ⬜     |
  | 46                                           | $293.97 | $341.01 | 87       | 0        | 0        | 0        | 0      | 0   | 0     | 0       | ⬜   | ⬜     |
  | 48                                           | $293.97 | $341.01 | 21       | 0        | 0        | 0        | 0      | 0   | 0     | 0       | ⬜   | ⬜     |
  | 50                                           | $293.97 | $341.01 | 27       | 0        | 0        | 0        | 0      | 0   | 0     | 0       | ⬜   | ⬜     |
  | 52                                           | $293.97 | $341.01 | 17       | 0        | 0        | 0        | 0      | 0   | 0     | 0       | ⬜   | ⬜     |
  - Cada fila de talla tiene un icono "+" (expandible, probablemente detalle por color/lote/almacén específico).
  - Columnas Ctd.Alm. y Ctd.Tda. muestran una barra/corchete visual de color (verde para almacén, azul para tienda) — posible indicador visual de nivel de inventario/rango editable, entre el número de existencia y cantidad a surtir.
  - Columna "Vta." (checkbox) marca qué tallas se están agregando/vendiendo en este pedido — es el control real de selección de talla+cantidad.
  - Nota: precio sube de $276.72/$321.00 a $293.97/$341.01 en tallas grandes (46-52) — pricing por rango de talla (tallas extendidas cuestan más), dato de negocio importante a replicar.
  - Panel derecho "Imagen": foto real del producto (camisa manga larga color vino/guinda con rayas, en gancho).

## Imagen 8 — Modal "Nuevo Cliente" (alta de cliente, accesible desde botón "+" junto a Cliente en Nuevo Pedido)

**Tipo:** Modal de captura, dos tabs.

- Header: título "Nuevo Cliente", botón "💾 Guardar", botón cerrar (X).
- Tabs: "Datos Generales" (activo), "Direcciones de Envío" (segundo tab, contenido no visto aún).

**Columna izquierda — Sección "Cliente":**

- Clave (input texto)
- Nombre (input texto)
- Nombre Corto (input texto) + dos botones icono junto al campo: uno de "ojo" (👁 vista previa) y uno de documento/exportar
- Tipo de Cliente: radio buttons — "Venta mostrador", "Persona Física (13)", "Persona Moral (12)" (los números entre paréntesis parecen claves de catálogo SAT/régimen, no cantidades)
- RFC (input texto)
- Régimen Fiscal (dropdown, valor default "Sin obligaciones fiscales")
- Uso de CFDI (dropdown, valor default "Sin efectos fiscales.")
- Correo 1 (input texto, vacío)
- Correo 2 (input texto, con valor de ejemplo "sistemas@uniformesdetampico.com.mx")
- Vendedor (dropdown, vacío)
- Captura (input deshabilitado, "PRUEBAS" — usuario que da de alta)
- Lista Precio (dropdown, vacío)
- Sucursal (input deshabilitado, "PRUEBAS")

**Columna derecha — Sección "Dirección Fiscal":**

- Dirección Principal (input deshabilitado, "PRINCIPAL" — nombre fijo de la dirección default)
- Contacto (input texto)
- Calle y Núm. (input texto)
- Colonia (input texto)
- Municipio / Deleg. (input texto)
- Ciudad (input texto)
- Estado (dropdown)
- C.P. (input texto)
- País (input texto, valor default "MEXICO")
- Teléfono 1 (input texto)
- Teléfono 2 (input texto)

**Debajo de ambas columnas:** "Observaciones" — textarea libre (vacío)

- Dato de negocio: el sistema maneja facturación fiscal mexicana (RFC, Régimen Fiscal, Uso de CFDI, CFDI) — el rediseño debe soportar cumplimiento fiscal SAT México (catálogos oficiales de Régimen Fiscal y Uso de CFDI).
- Patrón UI: "Captura" y "Sucursal" siempre se autocompletan con el usuario/sucursal en sesión y quedan bloqueados — trazabilidad de quién dio de alta cada registro.

---

## Notas de patrones de UI detectados (para tener en cuenta al rediseñar)

- Uso extensivo de modales para sub-tareas (Observaciones, Productos, Nuevo Cliente) en vez de flujos in-line o wizards.
- Ribbon estilo Office con grupos etiquetados — mucha densidad de botones/iconos pequeños, curva de aprendizaje alta.
- Muchos campos calculados quedan deshabilitados/grises (peso, fletes, totales, Captura, Sucursal).
- Bug visual recurrente: dropdowns vacíos muestran literalmente "[EditValue is null]" en vez de placeholder — a evitar en el rediseño.
- Estatus de pedido expuestos como enum crudo de BD ("EN_PEDIDO", "ELABORADO") en vez de etiquetas humanas con color — oportunidad de mejora de UX clara.
- Semáforo de color (punto rojo/verde) para estatus de envío por paquetería (Estafeta) junto al método — patrón de estatus visual a conservar y mejorar (chips/badges modernos).
- Fechas placeholder inválidas ("01-ene.-0001...") cuando el campo está vacío en BD — bug a corregir (mostrar "—" o vacío real).
- Cada listado (Cotizaciones, Pedidos) tiene: filtros de Sucursal/Año/Mes, exportar a Excel, buscador de texto libre sobre el grid, y botones de reporte/consulta específicos del módulo.
- Textos largos truncados en headers de tabla (ej. "Trá...", "Plan...", "Prospecto C...") por espacio insuficiente — grid muy denso, típico ERP de escritorio.
- Sistema maneja variantes por talla con múltiples niveles de inventario (almacén, tienda, tránsito, programado, planeado) por color/SKU — funcionalidad crítica de inventario en tiempo real por sucursal.
- Pricing dinámico por rango de talla (tallas grandes cuestan más) y por "Lista de Precios" (ej. DISTRIBUID vs. otras listas) — el motor de precios debe soportar listas de precio + reglas por talla.
- Barra de estado inferior con badges de notificación (Aut Logos, Prospectos) — importante para flujo de trabajo diario de la trabajadora.
- Totales "tipo caja registradora" (fondo negro/texto verde) como elemento visual distintivo del monto total.
- Cumplimiento fiscal mexicano integrado (RFC, Régimen Fiscal, Uso de CFDI) en alta de cliente — requisito no negociable a preservar.
- Trazabilidad automática de usuario/sucursal en captura de registros (campos Captura/Sucursal autocompletados y bloqueados).

---

## Pendiente / preguntas abiertas (registro, no resueltas)

- Qué hace cada botón de "Partidas" exactamente (Reutilizar, Super Fast, Complemento) — esperar más screenshots o flujo.
- Contenido completo de menús CRM, Distribución, Compras.
- Resto del submenú "Venta por Lista" y qué hay debajo (cortado en Imagen 3).
- Flujo completo de Cintas y Entregas (tabs inferiores del pedido).
- Contenido del tab "Direcciones de Envío" en modal Nuevo Cliente.
- Significado exacto de columnas Trasp., Progr., Máx, Trans, Planea. en tabla de tallas (inventario) — se infiere por nombre pero falta confirmación funcional exacta.
