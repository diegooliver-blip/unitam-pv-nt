# Inventario de textos visibles · v44 · P3

Generado por `scripts/inventario-textos.ts` (no se edita a mano). Orden de Diego del 2026-11-30: «Algunos botones y secciones tienen títulos con palabras clave de versiones anteriores, se debe de actualizar para que todo el proceso tenga lógica.» Glosario: `docs/glosario.md`; módulo: `src/lib/textos.ts`; barandal: `npm run datos:probar:vocabulario`.

## Cifras

- Textos visibles leídos del AST de src/ y de las guías de RENO: **8445** en 485 archivos.
- Por tipo: atributo 554 · jsx 1246 · mensaje 6645.
- Con un concepto del glosario (tabla de abajo): **1842**.
- Decisión sobre esos: se queda 1704 · cambiado 52 · lista blanca 43 · glosario (fuente única del término) 43.
- Cambios aplicados en esta entrega (antes → después): **54** (ver docs/glosario.md).
- Recorrido en vivo: 10 pantallas guardadas; 2 hallazgos (0 fuera del estudio).

| Pantalla | Textos |
| --- | ---: |
| Mensaje (lógica) | 3916 |
| Otra | 904 |
| RENO | 674 |
| Estudio (Personalizar logotipo) | 651 |
| PDF del pedido | 638 |
| Editar logotipo (arreglo) | 543 |
| Cerrar | 462 |
| Servidor | 161 |
| Datos del cliente | 149 |
| Subir logotipo (celular / ruta suelta) | 114 |
| Prendas · hoja de la prenda | 89 |
| Pedido (panel) | 80 |
| Encabezado | 33 |
| Inicio | 20 |
| Avisos | 11 |

## En vivo (Playwright, 1920 × 1080)

Lo que se ve en cada pantalla del recorrido bienvenida → alta → catálogo → hoja de la prenda → Pedido → estudio → cierre → comprobante (`e2e/v44-p3-vocabulario.spec.ts`). Cada renglón es una línea distinta del `innerText`, con los conceptos del glosario que toca.

### alta-factura · 29 líneas

| Texto | Conceptos | Obsoleto |
| --- | --- | --- |
| Volver al inicio | Inicio | no |
| Atras | — | no |
| CLIENTE | — | no |
| CLIENTE VOCABULARIO | — | no |
| PRENDAS | — | no |
| Sin prendas | — | no |
| BORDADO | Bordado (técnica) | no |
| Falta: elegir prendas | — | no |
| TOTAL | — | no |
| 1 de 4 pasos cerrados | — | no |
| 2 alertas | — | no |
| PEDIDO | Pedido (panel) | no |
| vacío | — | no |
| ¿Lleva factura? | — | no |
| Si factura, el SAT pide RFC, régimen y uso de CFDI desde el alta. | — | no |
| Sin factura | — | no |
| Venta de mostrador · sin datos fiscales | — | no |
| Con factura | — | no |
| RFC, código postal y régimen. | — | no |
| A NOMBRE DE | — | no |
| CLIENTE VOCABULARIO · CLIENVOCAB | — | no |
| WHATSAPP | — | no |
| CORREO | — | no |
| prueba@ejemplo.com | — | no |
| Revisa en el ERP que el cliente no exista ya. | — | no |
| IVA 16 % · lista MENUDEO | — | no |
| Serie PB | — | no |
| Sucursal PRUEBAS | — | no |
| Atiende JBARRIOS | — | no |

### alta-nombre · 13 líneas

| Texto | Conceptos | Obsoleto |
| --- | --- | --- |
| Volver al inicio | Inicio | no |
| Atras | — | no |
| 3 alertas | — | no |
| PEDIDO | Pedido (panel) | no |
| vacío | — | no |
| ¿A nombre de quién va el pedido? | Pedido (panel) | no |
| Es el nombre que va impreso en el pedido. | Pedido (panel) | no |
| Seguir | — | no |
| Falta el nombre completo del cliente. | — | no |
| IVA 16 % · lista MENUDEO | — | no |
| Serie PB | — | no |
| Sucursal PRUEBAS | — | no |
| Atiende JBARRIOS | — | no |

### alta-whatsapp · 23 líneas

| Texto | Conceptos | Obsoleto |
| --- | --- | --- |
| Volver al inicio | Inicio | no |
| Atras | — | no |
| CLIENTE | — | no |
| CLIENTE VOCABULARIO | — | no |
| PRENDAS | — | no |
| Sin prendas | — | no |
| BORDADO | Bordado (técnica) | no |
| Falta: elegir prendas | — | no |
| TOTAL | — | no |
| 1 de 4 pasos cerrados | — | no |
| 2 alertas | — | no |
| PEDIDO | Pedido (panel) | no |
| vacío | — | no |
| ¿A qué WhatsApp le avisamos? | — | no |
| Es para mandarle el logotipo a autorizar antes de bordarlo. | Logotipo, Bordado (técnica) | no |
| No tiene WhatsApp · usar su correo | — | no |
| A NOMBRE DE | — | no |
| CLIENTE VOCABULARIO · CLIENVOCAB | — | no |
| Revisa en el ERP que el cliente no exista ya. | — | no |
| IVA 16 % · lista MENUDEO | — | no |
| Serie PB | — | no |
| Sucursal PRUEBAS | — | no |
| Atiende JBARRIOS | — | no |

### bienvenida · 13 líneas

| Texto | Conceptos | Obsoleto |
| --- | --- | --- |
| Volver al inicio | Inicio | no |
| Atras | — | no |
| PEDIDO | Pedido (panel) | no |
| vacío | — | no |
| ¿Ya es cliente o es la primera vez? | — | no |
| Ya es cliente | — | no |
| Tres letras de su nombre y trae su lista y sus logotipos. | Logotipo | no |
| Es la primera vez | — | no |
| Cliente nuevo: sus datos, una sola vez. | — | no |
| IVA 16 % · lista MENUDEO | — | no |
| Serie PB | — | no |
| Sucursal PRUEBAS | — | no |
| Atiende JBARRIOS | — | no |

### catalogo · 73 líneas

| Texto | Conceptos | Obsoleto |
| --- | --- | --- |
| Volver al inicio | Inicio | no |
| Atras | — | no |
| CLIENTE | — | no |
| CLIENTE VOCABULARIO | — | no |
| PRENDAS | — | no |
| Sin prendas | — | no |
| BORDADO | Bordado (técnica) | no |
| Falta: elegir prendas | — | no |
| TOTAL | — | no |
| 1 de 4 pasos cerrados | — | no |
| 2 alertas | — | no |
| PEDIDO | Pedido (panel) | no |
| vacío | — | no |
| ¿Qué prendas lleva CLIENTE VOCABULARIO? | — | no |
| Todas | — | no |
| Camisas | — | no |
| Playeras | — | no |
| Blusas | — | no |
| Restaurante | — | no |
| Hospital | — | no |
| Overol | — | no |
| Chamarras | — | no |
| Pantalon | — | no |
| Batas | — | no |
| Gorras | — | no |
| Calzado | — | no |
| Accesorios | — | no |
| Bermuda | — | no |
| Sin clasificar | — | no |
| Todos | — | no |
| Dama | — | no |
| Caballero | — | no |
| Unisex | — | no |
| Más vendidos | — | no |
| DIGITALI­ZACIÓN | — | no |
| SERVICIO · SIN PRENDA | — | no |
| $137.93 + IVA | — | no |
| $160.00 con IVA | — | no |
| MEZCLILLA 7.5 · CAMISA CASUAL ML | — | no |
| CAMISAS | — | no |
| desde | — | no |
| + IVA | — | no |
| CAMISA CASUAL ML GAB LIGERA PAL | — | no |
| 65P/35A C/PUÑO INT · CAMISA CASUAL ML GAB LIGERA PAL | — | no |
| POLY OXFORD · CAMISA CASUAL ML | — | no |
| 90% ALG/10%POL S/LOG GRIS HEATHER CH · PLAY C/RED ML YAZBEK | — | no |
| GRIS HEATHER · PLAYERAS | — | no |
| Sin corte de manga | — | no |
| OVEROL IND ML GAB TEXAS 100%ALG C/CINT REF | — | no |
| OVEROL | — | no |
| 100% ALG S/LOG AZUL MARINO CH · PLAY C/RED ML YAZBEK | — | no |
| AZUL MARINO · PLAYERAS | — | no |
| BR 100% ALG · CAMISA CASUAL ML GAB LIGERA | — | no |
| MC YAZBEK 100% ALG S/LOG MARINO CH · PLAY C/RED | — | no |
| MARINO · PLAYERAS | — | no |
| BLUSA CASUAL ML GAB LIGERA PAL | — | no |
| BLUSAS | — | no |
| 65P/35A C/PUÑO INT · BLUSA CASUAL ML GAB LIGERA PAL | — | no |
| OXFORD1 100% ALG · CAMISA CASUAL ML | — | no |
| LIGERA PAL 65P/35A · CAMISA LINEA EJEC ML | — | no |
| A RAYAS 60A/40P · CAMISA LINEA EJEC ML | — | no |
| POLY OXFORD · BLUSA CASUAL ML | — | no |
| BLUSA LINEA EJEC ML LIGERA PAL 65P/35A | — | no |
| CAMISA IND ML MEZCLILLA 13.75 OZ 2BOL C/TAP C/BOT OCULT | — | no |
| CHEKERS 60A/40P · CAMISA LINEA EJEC ML | — | no |
| Atrás | Atrás | no |
| · Datos del cliente | — | no |
| 1 de 27 · 593 prendas | — | no |
| Ver pedido y continuar | Pedido (panel) | no |
| IVA 16 % · lista MENUDEO | — | no |
| Serie PB | — | no |
| Sucursal PRUEBAS | — | no |
| Atiende JBARRIOS | — | no |

### cierre · 83 líneas

| Texto | Conceptos | Obsoleto |
| --- | --- | --- |
| Volver al inicio | Inicio | no |
| Atras | — | no |
| CLIENTE | — | no |
| CLIENTE VOCABULARIO | — | no |
| PRENDAS | — | no |
| 1 modelo · 1 pza | — | no |
| BORDADO | Bordado (técnica) | no |
| Sin empezar | — | no |
| TOTAL | — | no |
| 3 de 4 pasos cerrados | — | no |
| 2 alertas | — | no |
| PEDIDO | Pedido (panel) | no |
| 1 pieza | — | no |
| Revisa y cierra | — | no |
| ¿Así va tu pedido? | Pedido (panel) | no |
| Editar | — | no |
| Resumen de prendas y personalizaciones | Personalizar logotipo | no |
| Fecha | — | no |
| 30 nov 2026 | — | no |
| Atiende | — | no |
| JBARRIOS | — | no |
| Sucursal | — | no |
| PRUEBAS | — | no |
| Prendas | — | no |
| RFC | — | no |
| XAXX010101000 | — | no |
| Teléfono | — | no |
| Correo | — | no |
| prueba@ejemplo.com | — | no |
| CAVSML0F4301C | — | no |
| Camisa de vestir linea de oro | — | no |
| Total de prendas | — | no |
| Personalizaciones | Personalizar logotipo | no |
| Total del producto | — | no |
| 1 prenda | — | no |
| TALLA PRECIO UNITARIO CANTIDAD SUBTOTAL | — | no |
| SUBTOTAL DE PRENDAS 1 $389.66 | — | no |
| Personalizar logotipo | Personalizar logotipo, Logotipo | no |
| Sin logotipo | Logotipo | no |
| Editar esta prenda | — | no |
| tallas, listas, logotipo de cada posición, color de hilo, manga | Logotipo | no |
| Resumen del pedido | Pedido (panel) | no |
| Con IVA | — | no |
| Sin IVA | — | no |
| Sólo para consulta; el pedido se registra con IVA. | Pedido (panel) | no |
| Pedido Fast | Pedido (panel), Pedido Fast | no |
| +$40 por logotipo · +$50 por digitalización (IVA incluido) | Logotipo | no |
| Lista de precios para todo | — | no |
| MENUDEO | — | no |
| MEDIO MAYOREO | — | no |
| APROMOCION | — | no |
| CONCEPTO CANTIDAD IMPORTE CON IVA | — | no |
| Prendas 1 $452.01 | — | no |
| Personalizaciones $0.00 | Personalizar logotipo | no |
| Total de logotipos 0 $0.00 | Logotipo | no |
| Total de textos 0 $0.00 | — | no |
| Digitalizaciones 0 $0.00 | — | no |
| Subtotal sin IVA $389.66 | — | no |
| IVA 16 % $62.35 | — | no |
| Total $452.01 | — | no |
| Más opciones del total | — | no |
| LISTA MENUDEO | — | no |
| pieza | — | no |
| logotipos | Logotipo | no |
| digitalizaciones | — | no |
| Bordados | Bordado (técnica) | no |
| Digitalización | — | no |
| IVA 16 % | — | no |
| Saldo $0.00 | — | no |
| Desglose | — | no |
| Simular envío al punto de venta | — | no |
| ¿Levantamos el pedido? | Pedido (panel) | no |
| ¿Cómo le avisamos cuando esté listo? | — | no |
| WhatsApp | — | no |
| listo | — | no |
| Ver observaciones y aviso legal | — | no |
| Atrás | Atrás | no |
| · Prendas | — | no |
| Levantar el pedido | Pedido (panel), Momentos (Armar · Cerrar) | no |
| IVA 16 % · lista MENUDEO | — | no |
| Serie PB | — | no |
| Sucursal PRUEBAS | — | no |
| Atiende JBARRIOS | — | no |

### comprobante · 40 líneas

| Texto | Conceptos | Obsoleto |
| --- | --- | --- |
| Volver al inicio | Inicio | no |
| Atras | — | no |
| CLIENTE | — | no |
| CLIENTE VOCABULARIO | — | no |
| PRENDAS | — | no |
| 1 modelo · 1 pza | — | no |
| BORDADO | Bordado (técnica) | no |
| Sin empezar | — | no |
| TOTAL | — | no |
| 3 de 4 pasos cerrados | — | no |
| PEDIDO | Pedido (panel) | no |
| 1 pieza | — | no |
| Pedido · folio | Pedido (panel) | no |
| Asignando folio… | — | no |
| Pedido levantado | Pedido (panel) | no |
| Dale al cliente el folio del pedido para su seguimiento y despáchalo. | Pedido (panel) | no |
| Folio | — | no |
| Cliente | — | no |
| Sucursal | — | no |
| PRUEBAS · serie PB | — | no |
| Piezas | — | no |
| Estatus | — | no |
| ABIERTO | — | no |
| Fecha para el cliente | — | no |
| martes, 8 de diciembre | — | no |
| Fecha del ERP (plazo 01 · ENTREGA INMEDIATA, 2 días hábiles): martes, 1 de diciembre | — | no |
| +5 días hábiles por temporada de diciembre (la entrega cae en temporada) | — | no |
| Dile al cliente esta fecha, no la que marca el NT sin temporada. | — | no |
| Folio de prueba. El servidor no tiene base de datos configurada (faltan SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY): este pedido vive en la me | Pedido (panel) | no |
| Punto de venta (PRUEBAS) | — | no |
| Plazo de entrega | — | no |
| 01 · ENTREGA INMEDIATA (2 d) | — | no |
| 02 · SURTIDO LOGOTIPO AUTORIZADO (4 d) | Logotipo | no |
| Mandar al punto de venta | — | no |
| Siguiente cliente | — | no |
| El pedido quedó en el servidor de prueba, que no lo conserva. | Pedido (panel) | no |
| IVA 16 % · lista MENUDEO | — | no |
| Serie PB | — | no |
| Sucursal PRUEBAS | — | no |
| Atiende JBARRIOS | — | no |

### estudio · 44 líneas

| Texto | Conceptos | Obsoleto |
| --- | --- | --- |
| Volver al inicio | Inicio | no |
| Atras | — | no |
| CLIENTE | — | no |
| CLIENTE VOCABULARIO | — | no |
| PRENDAS | — | no |
| 1 modelo · 1 pza | — | no |
| BORDADO | Bordado (técnica) | no |
| En captura | — | no |
| TOTAL | — | no |
| 1 pendiente | — | no |
| 2 de 4 pasos cerrados | — | no |
| 3 alertas | — | no |
| PEDIDO | Pedido (panel) | no |
| 1 pieza | — | no |
| Personaliza el bordado | Personalizar logotipo, Bordado (técnica) | no |
| Este pedido lleva bordado | Pedido (panel), Bordado (técnica) | no |
| Logotipo | Logotipo | no |
| Estudio de bordado | Bordado (técnica) | no |
| Revisar y confirmar | — | no |
| ¿Qué logotipo lleva? | Logotipo | no |
| Un logotipo —del catálogo o el que traiga el cliente— o un texto bordado. | Logotipo, Bordado (técnica) | no |
| QR, base de datos o esta tablet | — | no |
| Texto | — | no |
| Nombre, departamento o leyenda | — | no |
| ¿Cómo nos pasa su logotipo? | Logotipo | no |
| 1 · Con QR desde su celular | — | no |
| Le apunta la cámara y llega solo | — | no |
| 2 · De los que ya existen | — | no |
| Índice de UNITAM, por nombre o clave | — | no |
| 3 · Desde esta tablet | — | no |
| Archivo de esta computadora o tablet | — | no |
| Este cliente todavía no tiene logotipos | Logotipo | no |
| Pídele su arte: se digitaliza una vez y la próxima ya está aquí. | — | no |
| Buscar un logotipo en el índice de UNITAM | Logotipo | no |
| PRUEBAS tiene 561 logotipos dados de alta. Los de otra sucursal se cobran como recodificación. | Logotipo | no |
| Ver las 109 sucursales | — | no |
| Siguiente: dónde va | — | no |
| Atrás | Atrás | no |
| · Prendas | — | no |
| Elige al menos un logotipo o escribe un texto para continuar. | Logotipo | no |
| IVA 16 % · lista MENUDEO | — | no |
| Serie PB | — | no |
| Sucursal PRUEBAS | — | no |
| Atiende JBARRIOS | — | no |

### hoja-de-la-prenda · 35 líneas

| Texto | Conceptos | Obsoleto |
| --- | --- | --- |
| Volver al inicio | Inicio | no |
| Atras | — | no |
| CLIENTE | — | no |
| CLIENTE VOCABULARIO | — | no |
| PRENDAS | — | no |
| Sin prendas | — | no |
| BORDADO | Bordado (técnica) | no |
| Falta: elegir prendas | — | no |
| TOTAL | — | no |
| 1 de 4 pasos cerrados | — | no |
| 2 alertas | — | no |
| PEDIDO | Pedido (panel) | no |
| vacío | — | no |
| CAMISA DE VESTIR LINEA DE ORO | — | no |
| CAVSML0F4301C · lista MENUDEO | — | no |
| FAMILIA · CAMISAS | — | no |
| Camisa de vestir. | — | no |
| ESTILO | — | no |
| De vestir | — | no |
| por pieza · lista MENUDEO · + IVA · tallas extendidas con costo extra | — | no |
| Actualizar precios | — | no |
| ¿Qué tallas y cuántas? | — | no |
| esa talla cuesta más que $389.66 | — | no |
| Quitar | — | no |
| Curva | — | no |
| Docena | — | no |
| Limpiar | — | no |
| 2 piezas · 1 talla | — | no |
| $779.32 + IVA | — | no |
| Agregar al pedido | Pedido (panel) | no |
| Bordar | Bordado (técnica) | no |
| IVA 16 % · lista MENUDEO | — | no |
| Serie PB | — | no |
| Sucursal PRUEBAS | — | no |
| Atiende JBARRIOS | — | no |

### pedido · 79 líneas

| Texto | Conceptos | Obsoleto |
| --- | --- | --- |
| Volver al inicio | Inicio | no |
| Atras | — | no |
| CLIENTE | — | no |
| CLIENTE VOCABULARIO | — | no |
| PRENDAS | — | no |
| 1 modelo · 1 pza | — | no |
| BORDADO | Bordado (técnica) | no |
| Sin empezar | — | no |
| TOTAL | — | no |
| 1 pendiente | — | no |
| 2 de 4 pasos cerrados | — | no |
| 3 alertas | — | no |
| PEDIDO | Pedido (panel) | no |
| 1 pieza | — | no |
| ¿Qué prendas lleva CLIENTE VOCABULARIO? | — | no |
| Agregado al pedido · CAMISA DE VESTIR LINEA DE ORO · 1 pieza | Pedido (panel) | no |
| Todas | — | no |
| Camisas | — | no |
| Playeras | — | no |
| Blusas | — | no |
| Restaurante | — | no |
| Hospital | — | no |
| Overol | — | no |
| Chamarras | — | no |
| Pantalon | — | no |
| Batas | — | no |
| Gorras | — | no |
| Calzado | — | no |
| Accesorios | — | no |
| Bermuda | — | no |
| Sin clasificar | — | no |
| Todos | — | no |
| Dama | — | no |
| Caballero | — | no |
| Unisex | — | no |
| Más vendidos | — | no |
| CAMISA DE VESTIR LINEA DE ORO | — | no |
| CAMISAS | — | no |
| desde | — | no |
| + IVA | — | no |
| Atrás | Atrás | no |
| · Prendas | — | no |
| Ver pedido y continuar | Pedido (panel) | no |
| IVA 16 % · lista MENUDEO | — | no |
| Serie PB | — | no |
| Sucursal PRUEBAS | — | no |
| Atiende JBARRIOS | — | no |
| Pedido | Pedido (panel) | no |
| 1 · 1 pza | — | no |
| Vaciar pedido | Pedido (panel) | no |
| CAVSML0F4301C | — | no |
| lista MENUDEO · 1 pza | — | no |
| $389.66 c/u + IVA | — | no |
| Agregar talla | — | no |
| Modelo · color | — | no |
| CAVSML0F4301C · clave 01C | — | no |
| CAVSML0F4302C · clave 02C | — | no |
| CAVSML0F4307C · clave 07C | — | no |
| CAVSML0F4318C · clave 18C | — | no |
| CAVSML0F4328C · clave 28C | — | no |
| CAVSML0F4352C · clave 52C | — | no |
| Lista de la prenda | — | no |
| MENUDEO | — | no |
| MEDIO MAYOREO | — | no |
| APROMOCION | — | no |
| Personalizar logotipo | Personalizar logotipo, Logotipo | no |
| Sin logotipo | Logotipo | no |
| prendas $389.66 | — | no |
| Prendas | — | no |
| Logotipos | Logotipo | no |
| Digitalizaciones | — | no |
| Cortes de manga | — | no |
| SuperFast | Pedido Fast | no |
| No | — | no |
| Total con IVA | — | no |
| IVA 16 % | — | no |
| Total | — | no |
| Seguir agregando | — | no |
| Pagar ahora | — | no |

### Hallazgos del recorrido

- estudio · nombre-accesible · se ve «LogotipoQR, base de datos o esta tablet» · se llama «Un logotipo»
- estudio · nombre-accesible · se ve «TextoNombre, departamento o leyenda» · se llama «Un texto»

## Estático: textos con un concepto del glosario

| Texto | Pantalla | Tipo | Archivo | Concepto | Decisión |
| --- | --- | --- | --- | --- | --- |
| Tiempo editando este pedido (control interno) | Otra | atributo:title | src/components/AtencionDeLaTablet.tsx:159 | Pedido (panel) | se queda |
| Tiempo del pedido {…} | Otra | atributo:aria-label | src/components/AtencionDeLaTablet.tsx:160 | Pedido (panel) | se queda |
| Logotipo | Pedido (panel) | mensaje | src/components/CarritoHoja.tsx:227 | Logotipo | se queda |
| Bordados de la prenda | Pedido (panel) | atributo:aria-label | src/components/CarritoHoja.tsx:290 | Bordado (técnica) | se queda |
| Pedido Fast | Pedido (panel) | jsx | src/components/CarritoHoja.tsx:315 | Pedido (panel), Pedido Fast | se queda |
| bordado | Pedido (panel) | jsx | src/components/CarritoHoja.tsx:340 | Bordado (técnica) | se queda |
| Bordado | Pedido (panel) | jsx | src/components/CarritoHoja.tsx:451 | Bordado (técnica) | se queda |
| ¿Quitar {…}? Se pierde{…} del pedido | Pedido (panel) | atributo:titulo | src/components/CarritoHoja.tsx:515 | Pedido (panel) | se queda |
| n sus {…} bordados | Pedido (panel) | mensaje | src/components/CarritoHoja.tsx:514 | Bordado (técnica) | se queda |
| su bordado | Pedido (panel) | mensaje | src/components/CarritoHoja.tsx:514 | Bordado (técnica) | se queda |
| El logotipo, sus posiciones y lo que el cliente ya vio de esta prenda salen del pedido. | Pedido (panel) | atributo:detalle | src/components/CarritoHoja.tsx:519 | Pedido (panel), Logotipo | se queda |
| Sus tallas y cantidades salen del pedido; para recuperarla habrá que capturarla otra vez. | Pedido (panel) | atributo:detalle | src/components/CarritoHoja.tsx:520 | Pedido (panel) | se queda |
| Bordado — | PDF del pedido | jsx | src/components/DocumentoPedido.tsx:180 | Bordado (técnica) | se queda |
| Recodificaciones (logotipo de otra sucursal) | PDF del pedido | jsx | src/components/DocumentoPedido.tsx:210 | Logotipo | se queda |
| Bordados | PDF del pedido | jsx | src/components/DocumentoPedido.tsx:261 | Bordado (técnica) | se queda |
| Este comprobante es obligatorio para la entrega del pedido. | PDF del pedido | jsx | src/components/DocumentoPedido.tsx:318 | Pedido (panel) | se queda |
| Lista del bordado | Pedido (panel) | jsx | src/components/EditorDePartida.tsx:259 | Bordado (técnica) | se queda |
| Lista de precios del bordado | Pedido (panel) | atributo:aria-label | src/components/EditorDePartida.tsx:261 | Bordado (técnica) | se queda |
| su bordado | Pedido (panel) | mensaje | src/components/EditorDePartida.tsx:320 | Bordado (técnica) | se queda |
| sus {…} bordados | Pedido (panel) | mensaje | src/components/EditorDePartida.tsx:320 | Bordado (técnica) | se queda |
| Logotipos | Pedido (panel) | mensaje:etiqueta | src/components/EditorDePartida.tsx:357 | Logotipo | se queda |
| SuperFast | Pedido (panel) | jsx | src/components/EditorDePartida.tsx:377 | Pedido Fast | se queda |
| Empezar un pedido nuevo | Encabezado | atributo:title | src/components/Header.tsx:79 | Pedido (panel) | se queda |
| Volver al inicio | Encabezado | jsx | src/components/Header.tsx:83 | Inicio | se queda |
| Bordado de las prendas | Pedido (panel) | atributo:aria-label | src/components/SeleccionBordado.tsx:255 | Bordado (técnica) | se queda |
| Ninguna prenda lleva bordado | Pedido (panel) | mensaje | src/components/SeleccionBordado.tsx:261 | Bordado (técnica) | se queda |
| {…} de {…} {…} bordado | Pedido (panel) | mensaje | src/components/SeleccionBordado.tsx:262 | Bordado (técnica) | se queda |
| El bordado está apagado en este pedido. Se enciende en el estudio de bordado. | Pedido (panel) | jsx | src/components/SeleccionBordado.tsx:271 | Pedido (panel), Bordado (técnica) | se queda |
| Aplicar bordado a todas las familias de prendas | Pedido (panel) | jsx | src/components/SeleccionBordado.tsx:301 | Bordado (técnica) | se queda |
| Copia el bordado de | Pedido (panel) | jsx | src/components/SeleccionBordado.tsx:304 | Bordado (técnica) | se queda |
| prendas del pedido, con la posición de cada familia. | Pedido (panel) | jsx | src/components/SeleccionBordado.tsx:304 | Pedido (panel) | se queda |
| Genera primero este bordado para que las de su familia queden listas. | Pedido (panel) | mensaje | src/components/SeleccionBordado.tsx:308 | Bordado (técnica) | se queda |
| · posición sin confirmar en el catálogo de esta prenda (la confirma Bordados) | Pedido (panel) | jsx | src/components/SeleccionBordado.tsx:336 | Bordado (técnica) | se queda |
| Bordados por verificar | Pedido (panel) | atributo:aria-label | src/components/SeleccionBordado.tsx:355 | Bordado (técnica) | se queda |
| Verifica este bordado | Pedido (panel) | jsx | src/components/SeleccionBordado.tsx:364 | Bordado (técnica) | se queda |
| Lo que falta o hay que saber de este pedido | Avisos | atributo:title | src/components/alertas/CentroDeAlertas.tsx:188 | Pedido (panel) | se queda |
| Alertas del pedido | Avisos | atributo:aria-label | src/components/alertas/CentroDeAlertas.tsx:209 | Pedido (panel) | se queda |
| Alertas del pedido | Avisos | jsx | src/components/alertas/CentroDeAlertas.tsx:214 | Pedido (panel) | se queda |
| Cerrar alertas | Avisos | atributo:aria-label | src/components/alertas/CentroDeAlertas.tsx:219 | Momentos (Armar · Cerrar) | se queda |
| Cerrar aviso | Avisos | atributo:aria-label | src/components/alertas/CentroDeAlertas.tsx:326 | Momentos (Armar · Cerrar) | se queda |
| Bordado | Otra | mensaje | src/components/erp/AjustarLogotipo.tsx:239 | Bordado (técnica) | se queda |
| Nombre del logotipo | Otra | jsx | src/components/erp/AjustarLogotipo.tsx:378 | Logotipo | se queda |
| Nombre del logotipo | Otra | atributo:aria-label | src/components/erp/AjustarLogotipo.tsx:385 | Logotipo | se queda |
| Dónde va el bordado | Otra | atributo:aria-label | src/components/erp/AjustarLogotipo.tsx:414 | Bordado (técnica) | se queda |
| Bordado | Otra | mensaje | src/components/erp/AjustarLogotipo.tsx:459 | Bordado (técnica) | se queda |
| Ajustar logotipo | Otra | mensaje | src/components/erp/AjustarLogotipo.tsx:477 | Logotipo | se queda |
| Logotipo ajustado | Otra | mensaje | src/components/erp/AjustarLogotipo.tsx:517 | Logotipo | se queda |
| . Aquí abajo solo se revisa el arte: que el recorte siga el logotipo y que el fondo se haya ido. | Otra | jsx | src/components/erp/AjustarLogotipo.tsx:692 | Logotipo | se queda |
| El logotipo pasa limpio: nada de esto lo rechazaría el sistema. | Otra | jsx | src/components/erp/AjustarLogotipo.tsx:848 | Logotipo | se queda |
| No hubo un logotipo que revisar contra el sistema: sin arte preparado no se puede decir si lo aceptaría. | Otra | jsx | src/components/erp/AjustarLogotipo.tsx:855 | Logotipo | se queda |
| Usar logotipo | Otra | jsx | src/components/erp/AjustarLogotipo.tsx:896 | Logotipo | se queda |
| Foto recibida, con la caja del logotipo | Otra | atributo:alt | src/components/erp/AjustarLogotipo.tsx:939 | Logotipo | se queda |
| El logotipo recortado, sin fondo y centrado | Otra | atributo:alt | src/components/erp/AjustarLogotipo.tsx:1162 | Logotipo | se queda |
| Sube el logotipo y ajústalo primero: sin medida en centímetros no hay nada que comparar contra el máximo de la posición. | Otra | jsx | src/components/erp/AjusteDelLogotipo.tsx:167 | Logotipo | se queda |
| El precio no es del logotipo: lo decide la posición. En el catálogo real hay posiciones que solo admiten Chico y otras q | Otra | jsx | src/components/erp/AjusteDelLogotipo.tsx:469 | Logotipo | se queda |
| El logotipo con textura de bordado | Otra | atributo:alt | src/components/erp/BordadoEnLaPrenda.tsx:201 | Logotipo, Bordado (técnica) | se queda |
| Bordado de | Otra | jsx | src/components/erp/BordadoEnLaPrenda.tsx:215 | Bordado (técnica) | se queda |
| Todavía no hay prenda elegida, así que se ve el bordado solo. Sobre la prenda se arma en el paso del pedido, donde ya ha | Otra | jsx | src/components/erp/BordadoEnLaPrenda.tsx:221 | Pedido (panel), Bordado (técnica) | se queda |
| Bordado de | Otra | jsx | src/components/erp/BordadoEnLaPrenda.tsx:271 | Bordado (técnica) | se queda |
| Todavía no hay un arte recortado y confirmado para bordar. | Otra | jsx | src/components/erp/BordadoEnLaPrenda.tsx:280 | Bordado (técnica) | se queda |
| Esta es una foto genérica, no la prenda real que se va a bordar: la posición se ve aproximada. | Otra | jsx | src/components/erp/BordadoEnLaPrenda.tsx:296 | Bordado (técnica) | se queda |
| Logotipo de {…} por {…} centímetros dentro del bastidor de {…} centímetros | Otra | atributo:aria-label | src/components/erp/CorteEnElAro.tsx:246 | Logotipo | se queda |
| Achicar el logotipo | Otra | atributo:aria-label | src/components/erp/CorteEnElAro.tsx:293 | Logotipo | se queda |
| Agrandar el logotipo | Otra | atributo:aria-label | src/components/erp/CorteEnElAro.tsx:302 | Logotipo | se queda |
| Esto no se mandó a ningún lado: todavía no hay conexión con el sistema. Lo que se ve es lo que haría el procedimiento de | Otra | jsx | src/components/erp/EnvioAlSistema.tsx:245 | Logotipo | se queda |
| bordado dry action | Otra | mensaje | src/components/erp/FichaDelLogotipo.tsx:37 | Bordado (técnica) | se queda |
| La prenda en la que quieres que llegue bordada la muestra del logotipo. No es la prenda del pedido. | Otra | jsx | src/components/erp/FichaDelLogotipo.tsx:128 | Pedido (panel), Logotipo, Bordado (técnica) | se queda |
| Ficha del logotipo | Otra | jsx | src/components/erp/FichaDelLogotipo.tsx:220 | Logotipo, Hoja de la prenda | se queda |
| Lo que viaja al área de diseño y lo que se imprime con el pedido. La pantalla y el papel leen de aquí: nada se recalcula | Otra | jsx | src/components/erp/FichaDelLogotipo.tsx:222 | Pedido (panel) | se queda |
| Nada pendiente. Esta ficha está validada. | Otra | jsx | src/components/erp/FichaDelLogotipo.tsx:280 | Hoja de la prenda | se queda |
| Cobertura de los límites de bordado | Otra | jsx | src/components/erp/FichaDelLogotipo.tsx:295 | Bordado (técnica) | se queda |
| Nombre del logotipo para el NT | Otra | jsx | src/components/erp/ListoParaElNT.tsx:35 | Logotipo | se queda |
| Nombre del logotipo para el NT | Otra | atributo:aria-label | src/components/erp/ListoParaElNT.tsx:42 | Logotipo | se queda |
| Leer los colores del logotipo | Otra | mensaje | src/components/erp/MapaDeHilos.tsx:389 | Logotipo | se queda |
| Logotipo. Toca el área que lleva el hilo elegido. | Otra | atributo:aria-label | src/components/erp/MapaDeHilos.tsx:452 | Logotipo | se queda |
| Los tonos que la máquina bordaría con el mismo cono cuentan como uno: un logotipo rojo es un hilo, no ocho. | Otra | jsx | src/components/erp/MapaDeHilos.tsx:494 | Logotipo, Bordado (técnica) | se queda |
| . Toca las áreas del logotipo que lo llevan. | Otra | jsx | src/components/erp/MapaDeHilos.tsx:692 | Logotipo | se queda |
| Logotipo de {…} por {…} centímetros dentro del bastidor | Otra | atributo:aria-label | src/components/erp/PreviaDelAro.tsx:138 | Logotipo | se queda |
| Achicar el logotipo | Otra | atributo:aria-label | src/components/erp/PreviaDelAro.tsx:195 | Logotipo | se queda |
| Agrandar el logotipo | Otra | atributo:aria-label | src/components/erp/PreviaDelAro.tsx:204 | Logotipo | se queda |
| sobre el logotipo | Otra | jsx | src/components/erp/PreviaDelAro.tsx:212 | Logotipo | se queda |
| Así se va a bordar: ya recortado y preparado. | Otra | mensaje | src/components/erp/PreviaDelAro.tsx:237 | Bordado (técnica) | se queda |
| Logotipo | Otra | jsx | src/components/erp/PreviaDelAro.tsx:248 | Logotipo | se queda |
| Este logotipo es de la sucursal {…} | Otra | atributo:titulo | src/components/erp/bordado/AvisoDeRecodificacion.tsx:157 | Logotipo | se queda |
| Sin confirmar en el ERP: la sucursal sale del índice de logotipos. | Otra | jsx | src/components/erp/bordado/AvisoDeRecodificacion.tsx:177 | Logotipo | se queda |
| ¿Cómo nos pasa su logotipo? | Otra | mensaje | src/components/erp/bordado/DeDondeSale.tsx:262 | Logotipo | se queda |
| El último logotipo que usó {…} | Otra | mensaje | src/components/erp/bordado/DeDondeSale.tsx:361 | Logotipo | se queda |
| Logotipo de {…} | Otra | mensaje | src/components/erp/bordado/DeDondeSale.tsx:362 | Logotipo | se queda |
| Este cliente todavía no tiene logotipos | Otra | mensaje | src/components/erp/bordado/DeDondeSale.tsx:363 | Logotipo | se queda |
| Ya está digitalizado: un toque y queda igualito al pedido anterior, | Otra | jsx | src/components/erp/bordado/DeDondeSale.tsx:370 | Pedido (panel) | se queda |
| Ver el logotipo que ha usado | Otra | mensaje | src/components/erp/bordado/DeDondeSale.tsx:447 | Logotipo | se queda |
| Ver los {…} logotipos que ha usado | Otra | mensaje | src/components/erp/bordado/DeDondeSale.tsx:448 | Logotipo | se queda |
| Buscar un logotipo en el índice de UNITAM | Otra | jsx | src/components/erp/bordado/DeDondeSale.tsx:494 | Logotipo | se queda |
| Sin logotipos con ese nombre o clave en esta selección. | Otra | jsx | src/components/erp/bordado/DeDondeSale.tsx:629 | Logotipo | se queda |
| Este logotipo aún no tiene arte publicado | Otra | atributo:title | src/components/erp/bordado/DeDondeSale.tsx:703 | Logotipo | se queda |
| logotipos dados de alta. Los de otra sucursal se cobran como recodificación. | Otra | jsx | src/components/erp/bordado/DigitalizacionesPorSucursal.tsx:47 | Logotipo | se queda |
| logotipos en | Otra | jsx | src/components/erp/bordado/DigitalizacionesPorSucursal.tsx:64 | Logotipo | se queda |
| el logotipo ya llegó, así que aunque el cliente lo haya subido, aquí no va a | Otra | mensaje | src/components/erp/bordado/LlegaDelCelular.tsx:299 | Logotipo | se queda |
| Sube tu logotipo | Otra | jsx | src/components/erp/bordado/LlegaDelCelular.tsx:414 | Logotipo | se queda |
| Cerrar el código sin subir el logotipo | Otra | atributo:aria-label | src/components/erp/bordado/LlegaDelCelular.tsx:427 | Logotipo, Momentos (Armar · Cerrar) | se queda |
| Volver a las otras maneras de traer el logotipo | Otra | atributo:aria-label | src/components/erp/bordado/LlegaDelCelular.tsx:440 | Logotipo | se queda |
| Cerrar sin subir el logotipo | Otra | atributo:aria-label | src/components/erp/bordado/LlegaDelCelular.tsx:441 | Logotipo, Momentos (Armar · Cerrar) | se queda |
| No hace falta escanearlo otra vez: desde la misma página del celular, «Agregar más» manda otro logotipo a este pedido. | Otra | jsx | src/components/erp/bordado/LlegaDelCelular.tsx:494 | Pedido (panel), Logotipo | se queda |
| más, y solo para este pedido. | Otra | jsx | src/components/erp/bordado/LlegaDelCelular.tsx:532 | Pedido (panel) | se queda |
| Elige el logotipo de tu galería | Otra | mensaje | src/components/erp/bordado/LlegaDelCelular.tsx:593 | Logotipo | se queda |
| En esta pantalla, sin tocar nada más. Así lo vamos a bordar. | Otra | mensaje | src/components/erp/bordado/LlegaDelCelular.tsx:599 | Bordado (técnica) | se queda |
| Tu logotipo se digitaliza | Otra | jsx | src/components/erp/bordado/LlegaDelCelular.tsx:663 | Logotipo | se queda |
| El logotipo que acabas de subir | Otra | atributo:alt | src/components/erp/bordado/LlegaDelCelular.tsx:714 | Logotipo | se queda |
| Cada código sirve diez minutos y solo para este pedido. Saca otro y vuelve a apuntar la cámara; no se pierde nada de lo  | Otra | jsx | src/components/erp/bordado/LlegaDelCelular.tsx:736 | Pedido (panel) | se queda |
| Código para subir el logotipo desde el celular: {…} | Otra | atributo:alt | src/components/erp/bordado/LlegaDelCelular.tsx:822 | Logotipo | se queda |
| Llegó otro logotipo del celular (1 en espera). | Otra | mensaje | src/components/erp/bordado/OyenteDelRelevo.tsx:85 | Logotipo | se queda |
| Llegó otro logotipo del celular ({…} en espera). | Otra | mensaje | src/components/erp/bordado/OyenteDelRelevo.tsx:86 | Logotipo | se queda |
| Lo verás con «Agrega otro logotipo». | Otra | jsx | src/components/erp/bordado/OyenteDelRelevo.tsx:88 | Logotipo | se queda |
| Atrás | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/AsiLoHice.tsx:120 | Atrás | se queda |
| Tu foto, con el logotipo encontrado | Editar logotipo (arreglo) | atributo:alt | src/components/erp/bordado/portal/AsiLoHice.tsx:163 | Logotipo | cambiado (antes «Tu foto, con el logo encontrado») |
| El logotipo ya en vectores, a la medida final | Editar logotipo (arreglo) | atributo:alt | src/components/erp/bordado/portal/AsiQuedaLimpio.tsx:165 | Logotipo | se queda |
| ¿Este es el arte que se va a bordar? | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/AsiQuedaLimpio.tsx:250 | Bordado (técnica) | se queda |
| Usar el logotipo preparado | Editar logotipo (arreglo) | mensaje:boton | src/components/erp/bordado/portal/AsiQuedaLimpio.tsx:309 | Logotipo | se queda |
| Medida sin verificar contra el catálogo de esta prenda: confírmala antes de cerrar. | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/BastidorClaro.tsx:280 | Momentos (Armar · Cerrar) | se queda |
| Logotipo de {…} por {…} centímetros dentro del bastidor | Editar logotipo (arreglo) | atributo:aria-label | src/components/erp/bordado/portal/BastidorClaro.tsx:294 | Logotipo | se queda |
| Vista de cómo quedará bordado. No es el archivo que se manda al sistema: ese va limpio, sin esta textura. | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/BastidorClaro.tsx:425 | Bordado (técnica) | se queda |
| Preparando la vista bordada… | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/BastidorClaro.tsx:428 | Bordado (técnica) | se queda |
| Achicar el logotipo | Editar logotipo (arreglo) | atributo:aria-label | src/components/erp/bordado/portal/BastidorClaro.tsx:438 | Logotipo | se queda |
| Agrandar el logotipo | Editar logotipo (arreglo) | atributo:aria-label | src/components/erp/bordado/portal/BastidorClaro.tsx:447 | Logotipo | se queda |
| sobre el logotipo | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/BastidorClaro.tsx:455 | Logotipo | se queda |
| · diagonal del logotipo | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/BastidorClaro.tsx:501 | Logotipo | cambiado (antes «diagonal del logo») |
| Bordar sin fondo | Editar logotipo (arreglo) | mensaje:accion | src/components/erp/bordado/portal/ConFondoOSinFondo.tsx:68 | Bordado (técnica) | se queda |
| Sólo las formas del logotipo; los cuadros son el vacío. | Editar logotipo (arreglo) | mensaje:pie | src/components/erp/bordado/portal/ConFondoOSinFondo.tsx:69 | Logotipo | se queda |
| Bordar con fondo | Editar logotipo (arreglo) | mensaje:accion | src/components/erp/bordado/portal/ConFondoOSinFondo.tsx:80 | Bordado (técnica) | se queda |
| El logotipo se borda tal como está, fondo incluido. | Editar logotipo (arreglo) | mensaje:pie | src/components/erp/bordado/portal/ConFondoOSinFondo.tsx:81 | Logotipo | se queda |
| Mientras no elija, el arte va sin fondo. Elija la versión que se va a bordar. | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/ConFondoOSinFondo.tsx:109 | Bordado (técnica) | se queda |
| Encontré tu logotipo aquí | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/EncontreTuLogo.tsx:131 | Logotipo | cambiado (antes «Encontré tu logo aquí») |
| El logotipo como llegó, completo | Editar logotipo (arreglo) | atributo:alt | src/components/erp/bordado/portal/EncontreTuLogo.tsx:150 | Logotipo | se queda |
| Las cuatro cosas que el sistema hizo con el logotipo, en orden. Aquí solo se ven: lo que decide es el toque de arriba. | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/LoQueSalio.tsx:82 | Logotipo | se queda |
| Antes del bordado | Editar logotipo (arreglo) | atributo:titulo | src/components/erp/bordado/portal/LoQueSalio.tsx:131 | Bordado (técnica) | se queda |
| El logotipo aplanado a la paleta de hilos | Editar logotipo (arreglo) | atributo:alt | src/components/erp/bordado/portal/LoQueSalio.tsx:136 | Logotipo | se queda |
| Así se verá bordado | Editar logotipo (arreglo) | atributo:titulo | src/components/erp/bordado/portal/LoQueSalio.tsx:155 | Bordado (técnica) | se queda |
| Vista del logotipo con efecto de bordado | Editar logotipo (arreglo) | atributo:alt | src/components/erp/bordado/portal/LoQueSalio.tsx:160 | Logotipo, Bordado (técnica) | se queda |
| El logotipo en vectores | Editar logotipo (arreglo) | atributo:alt | src/components/erp/bordado/portal/LoQueSalio.tsx:169 | Logotipo | se queda |
| {…} bordado sobre {…} | Editar logotipo (arreglo) | atributo:alt | src/components/erp/bordado/portal/MuestraEnTela.tsx:190 | Bordado (técnica) | se queda |
| La foto no alcanza para sacar el logotipo. No se inventa un recorte: hay que volver a tomarla. | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/PortalDelLogotipo.tsx:305 | Logotipo | se queda |
| Abriendo el logotipo… | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/PortalDelLogotipo.tsx:757 | Logotipo | se queda |
| : se rechazó el vector y va el logotipo preparado. | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/PortalDelLogotipo.tsx:956 | Logotipo | se queda |
| Cerrar | Editar logotipo (arreglo) | atributo:aria-label | src/components/erp/bordado/portal/ZoomExtremo.tsx:413 | Momentos (Armar · Cerrar) | se queda |
| El logotipo en píxeles, de cerca | Editar logotipo (arreglo) | atributo:aria-label | src/components/erp/bordado/portal/ZoomExtremo.tsx:451 | Logotipo | se queda |
| El trazo del logotipo, de cerca | Editar logotipo (arreglo) | atributo:aria-label | src/components/erp/bordado/portal/ZoomExtremo.tsx:451 | Logotipo | se queda |
| Abriendo el logotipo… | Editar logotipo (arreglo) | atributo:texto | src/components/erp/bordado/portal/ZoomExtremo.tsx:479 | Logotipo | se queda |
| El trazo no salió: el logotipo va a Diseño marcado sin vectorizar. | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/asi-lo-hice.ts:230 | Logotipo | cambiado (antes «… logo … (4 frases)») |
| Encontré tu logotipo con {…} % de seguridad. | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/asi-lo-hice.ts:251 | Logotipo | cambiado (antes «… logo … (4 frases)») |
| Tu imagen ya venía recortada: toda es el logotipo. | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/asi-lo-hice.ts:252 | Logotipo | cambiado (antes «… logo … (4 frases)») |
| Busqué dónde termina el logotipo y empieza el fondo. | Editar logotipo (arreglo) | mensaje:linea | src/components/erp/bordado/portal/asi-lo-hice.ts:276 | Logotipo | cambiado (antes «… logo … (4 frases)») |
| Este trazo no pasó la revisión de fidelidad: Diseño lo revisa antes de bordar. | Editar logotipo (arreglo) | mensaje:nota | src/components/erp/bordado/portal/asi-lo-hice.ts:333 | Bordado (técnica) | se queda |
| Así se vería bordado (vista aproximada). | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/asi-lo-hice.ts:341 | Bordado (técnica) | se queda |
| La vista bordada no se pudo preparar. | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/asi-lo-hice.ts:342 | Bordado (técnica) | se queda |
| Compara: mueve la línea entre tu foto y el logotipo listo. | Editar logotipo (arreglo) | mensaje:linea | src/components/erp/bordado/portal/asi-lo-hice.ts:355 | Logotipo | cambiado (antes «… logo … (4 frases)») |
| Vista simulada de la puntada sobre el logotipo sin fondo. | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/automatico/Demostracion.tsx:95 | Logotipo | se queda |
| Colores leídos del logotipo: falta asignarles hilo del catálogo | Editar logotipo (arreglo) | mensaje:avisoHilos | src/components/erp/bordado/portal/automatico/Demostracion.tsx:142 | Logotipo | se queda |
| Reconstruyendo tu logotipo… | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/automatico/EstacionDeBordado.tsx:374 | Logotipo | se queda |
| Terminando tu logotipo… | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/automatico/EstacionDeBordado.tsx:376 | Logotipo | se queda |
| ¡Listo! Así quedó tu logotipo | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/automatico/EstacionDeBordado.tsx:380 | Logotipo | se queda |
| Tu foto no alcanzó: le pedimos a un modelo de imagen una versión limpia del mismo logotipo. | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/automatico/EstacionDeBordado.tsx:383 | Logotipo | se queda |
| El sistema está preparando tu logotipo | Editar logotipo (arreglo) | atributo:aria-label | src/components/erp/bordado/portal/automatico/EstacionDeBordado.tsx:396 | Logotipo | se queda |
| Preparando tu logotipo | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/automatico/EstacionDeBordado.tsx:399 | Logotipo | se queda |
| Tu logotipo | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/automatico/EstacionDeBordado.tsx:459 | Logotipo | se queda |
| Tu logotipo quedó listo | Editar logotipo (arreglo) | atributo:mensaje | src/components/erp/bordado/portal/automatico/EstacionDeBordado.tsx:544 | Logotipo | se queda |
| No se pudo armar. | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/automatico/ProcesoDelLogotipo.tsx:117 | Momentos (Armar · Cerrar) | se queda |
| Dónde encontramos el logotipo | Editar logotipo (arreglo) | mensaje:titulo | src/components/erp/bordado/portal/automatico/ProcesoDelLogotipo.tsx:238 | Logotipo | se queda |
| Bordes recortados al logotipo | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/automatico/ProcesoDelLogotipo.tsx:257 | Logotipo | se queda |
| clave al levantar | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/automatico/ProcesoDelLogotipo.tsx:330 | Momentos (Armar · Cerrar) | se queda |
| Cerrar | Editar logotipo (arreglo) | atributo:aria-label | src/components/erp/bordado/portal/automatico/ProcesoDelLogotipo.tsx:352 | Momentos (Armar · Cerrar) | se queda |
| ¿Es tu logotipo? | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/automatico/ResultadoDelLogotipo.tsx:146 | Logotipo | se queda |
| El logotipo reconstruido a partir de tu foto | Editar logotipo (arreglo) | atributo:alt | src/components/erp/bordado/portal/automatico/ResultadoDelLogotipo.tsx:164 | Logotipo | se queda |
| Toma la foto de frente, con buena luz y que el logotipo se vea completo. | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/automatico/ResultadoDelLogotipo.tsx:206 | Logotipo | se queda |
| Con esta no alcanzamos a sacar bien tu logotipo. | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/automatico/ResultadoDelLogotipo.tsx:225 | Logotipo | se queda |
| Volver a marcar el logotipo | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/automatico/ResultadoDelLogotipo.tsx:246 | Logotipo | se queda |
| Tu logotipo | Editar logotipo (arreglo) | atributo:alt | src/components/erp/bordado/portal/automatico/ResultadoDelLogotipo.tsx:342 | Logotipo | se queda |
| Agregar otro logotipo | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/automatico/ResultadoDelLogotipo.tsx:375 | Logotipo | se queda |
| Tu logotipo quedó listo: lo encontramos en tu foto y lo recortamos derecho. Con este arte Diseño hace el trazo para la m | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/automatico/ResultadoDelLogotipo.tsx:436 | Logotipo | se queda |
| Tu logotipo recortado | Editar logotipo (arreglo) | atributo:alt | src/components/erp/bordado/portal/automatico/ResultadoDelLogotipo.tsx:487 | Logotipo | se queda |
| Así se verá bordado | Editar logotipo (arreglo) | atributo:alt | src/components/erp/bordado/portal/automatico/ResultadoDelLogotipo.tsx:514 | Bordado (técnica) | se queda |
| Tu logotipo sobre la tela | Editar logotipo (arreglo) | atributo:alt | src/components/erp/bordado/portal/automatico/ResultadoDelLogotipo.tsx:514 | Logotipo | se queda |
| Diseño prepara esta vista cuando trace el logotipo. | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/automatico/ResultadoDelLogotipo.tsx:519 | Logotipo | se queda |
| Así se va a bordar | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/automatico/ResultadoDelLogotipo.tsx:523 | Bordado (técnica) | se queda |
| . Lo aceptaste tú; Diseño lo compara con tu foto antes de bordarlo. | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/automatico/ResultadoDelLogotipo.tsx:571 | Bordado (técnica) | se queda |
| Borrador vectorial del logotipo | Editar logotipo (arreglo) | atributo:alt | src/components/erp/bordado/portal/automatico/ResultadoDelLogotipo.tsx:587 | Logotipo | se queda |
| Encontramos tu logotipo | Editar logotipo (arreglo) | mensaje:titulo | src/components/erp/bordado/portal/automatico/tipos.ts:50 | Logotipo | se queda |
| Recortando tu logotipo | Editar logotipo (arreglo) | mensaje:titulo | src/components/erp/bordado/portal/automatico/tipos.ts:51 | Logotipo | se queda |
| Color por confirmar | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/hilos/BuscadorDeHilos.tsx:120 | Procedencia | se queda |
| Imagen del logotipo: toca una zona para ponerle el hilo activo | Editar logotipo (arreglo) | atributo:aria-label | src/components/erp/bordado/portal/hilos/Gotero.tsx:289 | Logotipo | se queda |
| El logotipo elegido | Editar logotipo (arreglo) | atributo:alt | src/components/erp/bordado/portal/hilos/Gotero.tsx:315 | Logotipo | se queda |
| Fondo del logotipo | Editar logotipo (arreglo) | atributo:aria-label | src/components/erp/bordado/portal/hilos/SeccionDeHilos.tsx:351 | Logotipo | se queda |
| Ficha técnica de hilos | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/hilos/SeccionDeHilos.tsx:396 | Hoja de la prenda | se queda |
| Hilos del logotipo | Editar logotipo (arreglo) | atributo:aria-label | src/components/erp/bordado/portal/hilos/SeccionDeHilos.tsx:407 | Logotipo | se queda |
| Color por confirmar | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/hilos/SeccionDeHilos.tsx:467 | Procedencia | se queda |
| El logotipo tiene un degradado: varios tonos quedan en un solo hilo. | Editar logotipo (arreglo) | mensaje:que | src/components/erp/bordado/portal/hilos/ficha.ts:127 | Logotipo | se queda |
| El logotipo ocupa casi toda la foto. | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/propuesta.ts:157 | Logotipo | se queda |
| El logotipo es una parte chica de la foto: revise bien el encuadre. | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/propuesta.ts:158 | Logotipo | se queda |
| El logotipo quedó encuadrado con un poco de aire alrededor. | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/propuesta.ts:159 | Logotipo | se queda |
| El fondo rodea al logotipo por el {…} % del borde de la foto y es parejo: parece el papel o la tela sobre la que estaba, | Editar logotipo (arreglo) | mensaje:razon | src/components/erp/bordado/portal/propuesta.ts:185 | Logotipo | se queda |
| No se pudo abrir la imagen del logotipo. | Editar logotipo (arreglo) | mensaje | src/components/erp/bordado/portal/propuesta.ts:238 | Logotipo | se queda |
| Marca tu logotipo | Editar logotipo (arreglo) | atributo:aria-label | src/components/erp/bordado/portal/recorte/MarcaTuLogotipo.tsx:116 | Logotipo | se queda |
| Marca tu logotipo | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/recorte/MarcaTuLogotipo.tsx:120 | Logotipo | se queda |
| Ajusta el recuadro sobre el logotipo | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/recorte/MarcaTuLogotipo.tsx:122 | Logotipo | se queda |
| . Se procesa la foto completa y te avisamos si el recuadro corta el logotipo. | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/recorte/MarcaTuLogotipo.tsx:122 | Logotipo | se queda |
| Recuadro del logotipo. Flechas lo mueven; Shift y flechas cambian su tamaño. | Editar logotipo (arreglo) | atributo:aria-label | src/components/erp/bordado/portal/recorte/MarcaTuLogotipo.tsx:148 | Logotipo | se queda |
| Procesar este logotipo | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/recorte/MarcaTuLogotipo.tsx:183 | Logotipo | se queda |
| Logotipo | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/varias/FilaDeEstaciones.tsx:49 | Logotipo | cambiado (antes «Logo N») |
| Logotipos | Editar logotipo (arreglo) | atributo:aria-label | src/components/erp/bordado/portal/varias/FilaDeEstaciones.tsx:76 | Logotipo | cambiado (antes «Logo N») |
| Logotipo | Editar logotipo (arreglo) | jsx | src/components/erp/bordado/portal/varias/FilaDeEstaciones.tsx:91 | Logotipo | cambiado (antes «Logo N») |
| Este pedido sí entra al pedido Fast | Otra | mensaje | src/components/erp/reglas/AvisoDelExpress.tsx:119 | Pedido (panel), Pedido Fast | se queda |
| Este pedido no entra al pedido Fast | Otra | mensaje | src/components/erp/reglas/AvisoDelExpress.tsx:119 | Pedido (panel), Pedido Fast | se queda |
| Es un pedido de pura digitalización, y ésos pasan siempre ( | Otra | jsx | src/components/erp/reglas/AvisoDelExpress.tsx:157 | Pedido (panel) | se queda |
| Marcado como Fast, este pedido ni siquiera se puede guardar: el NT lo rechaza al grabar. | Otra | jsx | src/components/erp/reglas/AvisoDelExpress.tsx:165 | Pedido (panel), Pedido Fast | se queda |
| Quita la marca de Fast o la de prendas dañadas antes de cerrar. | Otra | jsx | src/components/erp/reglas/AvisoDelExpress.tsx:168 | Pedido Fast, Momentos (Armar · Cerrar) | se queda |
| Quita {…} y el pedido vuelve a ser Fast. | Otra | mensaje | src/components/erp/reglas/AvisoDelExpress.tsx:182 | Pedido (panel), Pedido Fast | se queda |
| Quitar las prendas señaladas no alcanza: sin ellas el pedido se queda sin bordado que entre al pedido Fast. | Otra | mensaje | src/components/erp/reglas/AvisoDelExpress.tsx:184 | Pedido (panel), Bordado (técnica), Pedido Fast | se queda |
| Esto no se arregla quitando una prenda: hay algo del pedido completo que lo tumba. | Otra | mensaje | src/components/erp/reglas/AvisoDelExpress.tsx:185 | Pedido (panel) | se queda |
| No es un rechazo: es un dato que todavía no llega del NT. El pedido Fast se puede ofrecer «por confirmar», no prometer. | Otra | jsx | src/components/erp/reglas/AvisoDelExpress.tsx:197 | Pedido (panel), Pedido Fast, Procedencia | se queda |
| Esto no tumba el pedido Fast: el NT tampoco lo tumba. | Otra | jsx | src/components/erp/reglas/AvisoDelExpress.tsx:218 | Pedido (panel), Pedido Fast | se queda |
| El pedido ya no aplica para SuperFast | Otra | jsx | src/components/erp/reglas/AvisoDelExpress.tsx:234 | Pedido (panel), Pedido Fast | se queda |
| ¿Quitar {…} del pedido? Se pierde lo capturado de esa prenda. | Otra | atributo:titulo | src/components/erp/reglas/AvisoDelExpress.tsx:241 | Pedido (panel) | se queda |
| Quitar del pedido | Otra | jsx | src/components/erp/reglas/AvisoDelExpress.tsx:291 | Pedido (panel) | se queda |
| Es del pedido completo: no hay una prenda a la que culpar. | Otra | jsx | src/components/erp/reglas/AvisoDelExpress.tsx:302 | Pedido (panel) | se queda |
| Antes de cortar: los bordados que están en esa zona | Otra | jsx | src/components/erp/reglas/CorteDeManga.tsx:167 | Bordado (técnica) | se queda |
| Quitar el bordado | Otra | jsx | src/components/erp/reglas/CorteDeManga.tsx:188 | Bordado (técnica) | se queda |
| ¿Quitar el bordado «{…}»? Se pierde su logotipo y su posición. | Otra | atributo:titulo | src/components/erp/reglas/CorteDeManga.tsx:196 | Logotipo, Bordado (técnica) | se queda |
| BORDAR LOGOTIPO PECHO IZQUIERDO | Otra | mensaje:descripcionPosicion | src/components/erp/reglas/Demostracion.tsx:111 | Logotipo, Bordado (técnica) | se queda |
| BORDAR LOGOTIPO MANGA DERECHA A 2CM DE LA BASTILLA | Otra | mensaje:descripcionPosicion | src/components/erp/reglas/Demostracion.tsx:117 | Logotipo, Bordado (técnica) | se queda |
| Atrás | Otra | atributo:aria-label | src/components/flujo/BotonAtras.tsx:32 | Atrás | se queda |
| Atrás | Otra | jsx | src/components/flujo/BotonAtras.tsx:36 | Atrás | se queda |
| ) con precios de hoy. Los bordados hay que volver a generarlos y firmarlos. | Otra | jsx | src/components/flujo/ComprasAnteriores.tsx:166 | Bordado (técnica) | se queda |
| que ya hay en el pedido ( | Otra | jsx | src/components/flujo/ComprasAnteriores.tsx:178 | Pedido (panel) | cambiado (antes «que ya hay en el carrito») |
| Cerrar | Otra | jsx | src/components/flujo/ComprasAnteriores.tsx:281 | Momentos (Armar · Cerrar) | se queda |
| Repetir último pedido | Otra | atributo:texto | src/components/flujo/ComprasAnteriores.tsx:328 | Pedido (panel) | se queda |
| Repetir último pedido | Otra | atributo:aria-label | src/components/flujo/ComprasAnteriores.tsx:353 | Pedido (panel) | se queda |
| Cerrar avisos de la copia | Otra | atributo:aria-label | src/components/flujo/ComprasAnteriores.tsx:404 | Momentos (Armar · Cerrar) | se queda |
| El cliente leyó lo de arriba y acepta firmar este pedido de forma electrónica | Otra | jsx | src/components/flujo/Consentimiento.tsx:142 | Pedido (panel) | se queda |
| Se firma la vista del bordado que está en pantalla | Otra | jsx | src/components/flujo/Consentimiento.tsx:148 | Bordado (técnica) | se queda |
| Pedido {…} | Otra | mensaje:title | src/components/flujo/DescargaPdf.tsx:200 | Pedido (panel) | se queda |
| Los documentos del pedido | Otra | jsx | src/components/flujo/DescargaPdf.tsx:219 | Pedido (panel) | se queda |
| Lleva el pedido completo, cómo quedó su logotipo y la firma. Adentro van también, como archivos aparte, el dibujo de su  | Otra | jsx | src/components/flujo/DescargaPdf.tsx:225 | Pedido (panel), Logotipo | se queda |
| Marcas «por confirmar» o «pendiente» impresas | Otra | mensaje | src/components/flujo/DescargaPdf.tsx:342 | Procedencia | cambiado (antes «Marcas DEMO o PENDIENTE impresas») |
| Código QR para descargar el pedido | Otra | atributo:alt | src/components/flujo/DescargaPdf.tsx:366 | Pedido (panel) | se queda |
| Bordado | Otra | mensaje | src/components/flujo/DigitalizacionDelCatalogo.tsx:48 | Bordado (técnica) | se queda |
| Logotipo a digitalizar | Otra | atributo:alt | src/components/flujo/DigitalizacionDelCatalogo.tsx:143 | Logotipo | se queda |
| LOGOTIPO PENDIENTE | Otra | jsx | src/components/flujo/DigitalizacionDelCatalogo.tsx:161 | Logotipo | se queda |
| Se paga hoy; el logotipo se sube después. | Otra | mensaje | src/components/flujo/DigitalizacionDelCatalogo.tsx:208 | Logotipo | se queda |
| Logotipo nuevo, sin prenda. | Otra | mensaje | src/components/flujo/DigitalizacionDelCatalogo.tsx:209 | Logotipo | se queda |
| ¿Quitar esta digitalización del pedido? | Otra | atributo:titulo | src/components/flujo/DigitalizacionDelCatalogo.tsx:264 | Pedido (panel) | se queda |
| Falta la descripción del logotipo (como la quiere el cliente). | Otra | mensaje | src/components/flujo/DigitalizacionDelCatalogo.tsx:387 | Logotipo | se queda |
| Atrás | Otra | jsx | src/components/flujo/DigitalizacionDelCatalogo.tsx:424 | Atrás | se queda |
| ¿Quieres digitalizar un logotipo o sólo pagar la digitalización y dejar pendiente el logotipo? | Otra | jsx | src/components/flujo/DigitalizacionDelCatalogo.tsx:435 | Logotipo | se queda |
| Digitalizar un logotipo | Otra | jsx | src/components/flujo/DigitalizacionDelCatalogo.tsx:449 | Logotipo | se queda |
| Sólo pagar y dejar pendiente el logotipo | Otra | jsx | src/components/flujo/DigitalizacionDelCatalogo.tsx:466 | Logotipo | se queda |
| Se cobra hoy; el pedido dice « | Otra | jsx | src/components/flujo/DigitalizacionDelCatalogo.tsx:469 | Pedido (panel) | se queda |
| PENDIENTE DE SUBIR LOGOTIPO | Otra | jsx | src/components/flujo/DigitalizacionDelCatalogo.tsx:469 | Logotipo | se queda |
| Cambiar logotipo | Otra | jsx | src/components/flujo/DigitalizacionDelCatalogo.tsx:500 | Logotipo | se queda |
| Subir el logotipo ahora | Otra | jsx | src/components/flujo/DigitalizacionDelCatalogo.tsx:513 | Logotipo | se queda |
| Ej: respetar el azul del logotipo; las letras de abajo más gruesas. | Otra | atributo:placeholder | src/components/flujo/DigitalizacionDelCatalogo.tsx:609 | Logotipo | se queda |
| Viaja con el logotipo a Diseño (observaciones del logotipo). | Otra | mensaje | src/components/flujo/DigitalizacionDelCatalogo.tsx:613 | Logotipo | se queda |
| Viaja en las observaciones del pedido. | Otra | mensaje | src/components/flujo/DigitalizacionDelCatalogo.tsx:614 | Pedido (panel) | se queda |
| Agregar al pedido | Otra | mensaje | src/components/flujo/DigitalizacionDelCatalogo.tsx:631 | Pedido (panel) | se queda |
| El ERP ya no tiene este pedido. | Otra | mensaje:texto | src/components/flujo/HistorialDePedidos.tsx:58 | Pedido (panel) | se queda |
| No pude leer el pedido del ERP. | Otra | mensaje:texto | src/components/flujo/HistorialDePedidos.tsx:61 | Pedido (panel) | se queda |
| Cerrar historial | Otra | atributo:aria-label | src/components/flujo/HistorialDePedidos.tsx:188 | Momentos (Armar · Cerrar) | se queda |
| Ningún pedido coincide con « | Otra | jsx | src/components/flujo/HistorialDePedidos.tsx:222 | Pedido (panel) | se queda |
| Leyendo el pedido… | Otra | atributo:texto | src/components/flujo/HistorialDePedidos.tsx:343 | Pedido (panel) | se queda |
| Cerrar | Otra | jsx | src/components/flujo/HistorialDePedidos.tsx:348 | Momentos (Armar · Cerrar) | se queda |
| Pedido Fast | Otra | jsx | src/components/flujo/HistorialDePedidos.tsx:376 | Pedido (panel), Pedido Fast | cambiado (antes «Pedido FAST») |
| Sin logotipos. | Otra | jsx | src/components/flujo/HistorialDePedidos.tsx:409 | Logotipo | se queda |
| Ver hoja de pedido | Otra | jsx | src/components/flujo/HistorialDePedidos.tsx:418 | Pedido (panel) | se queda |
| Sin hoja disponible: no se pudo armar el PDF con los datos del ERP. | Otra | mensaje | src/components/flujo/HistorialDePedidos.tsx:527 | Momentos (Armar · Cerrar) | se queda |
| Hoja del pedido {…} | Otra | atributo:aria-label | src/components/flujo/HistorialDePedidos.tsx:541 | Pedido (panel) | se queda |
| Hoja del pedido | Otra | jsx | src/components/flujo/HistorialDePedidos.tsx:544 | Pedido (panel) | se queda |
| Cerrar la hoja | Otra | atributo:aria-label | src/components/flujo/HistorialDePedidos.tsx:591 | Momentos (Armar · Cerrar) | se queda |
| Armando la hoja del pedido… | Otra | atributo:texto | src/components/flujo/HistorialDePedidos.tsx:599 | Pedido (panel) | se queda |
| El pedido que estabas capturando no quedó guardado en la tablet. Empieza uno nuevo. | Inicio | jsx | src/components/flujo/Paso0Bienvenida.tsx:73 | Pedido (panel) | se queda |
| Pedido a medias | Inicio | atributo:aria-label | src/components/flujo/Paso0Bienvenida.tsx:81 | Pedido (panel) | se queda |
| Quedó un pedido a medias | Inicio | jsx | src/components/flujo/Paso0Bienvenida.tsx:86 | Pedido (panel) | se queda |
| Retomar ese pedido | Inicio | jsx | src/components/flujo/Paso0Bienvenida.tsx:110 | Pedido (panel) | se queda |
| Tres letras de su nombre y trae su lista y sus logotipos. | Inicio | atributo:subtitulo | src/components/flujo/Paso0Bienvenida.tsx:141 | Logotipo | se queda |
| ¿Descartar el pedido a medias{…}? {…} | Inicio | atributo:titulo | src/components/flujo/Paso0Bienvenida.tsx:160 | Pedido (panel) | se queda |
| Empezar otro pedido borra de la tablet el que quedó a medias. Para seguirlo, toca «Conservar» y luego «Retomar ese pedid | Inicio | atributo:detalle | src/components/flujo/Paso0Bienvenida.tsx:171 | Pedido (panel) | se queda |
| Descartar pedido | Inicio | mensaje | src/components/flujo/Paso0Bienvenida.tsx:176 | Pedido (panel) | se queda |
| Falta quién atiende: el ERP no acepta un pedido sin vendedor. | Datos del cliente | mensaje | src/components/flujo/Paso1Cliente.tsx:105 | Pedido (panel) | se queda |
| Lista por confirmar | Datos del cliente | mensaje | src/components/flujo/Paso1Cliente.tsx:451 | Procedencia | se queda |
| Cerrar | Prendas · hoja de la prenda | atributo:aria-label | src/components/flujo/Paso2Prendas.tsx:1156 | Momentos (Armar · Cerrar) | se queda |
| Bordar | Prendas · hoja de la prenda | jsx | src/components/flujo/Paso2Prendas.tsx:1547 | Bordado (técnica) | se queda |
| {…} logotipo{…} | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/Paso3Bordado.tsx:52 | Logotipo | se queda |
| Sin logotipo | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/Paso3Bordado.tsx:55 | Logotipo | se queda |
| ¿Seguro que quiere salir del estudio de bordado? | Estudio (Personalizar logotipo) | atributo:titulo | src/components/flujo/Paso3Bordado.tsx:215 | Bordado (técnica) | se queda |
| Está en el paso {…} · {…}. Si sale o regresa, perderá la personalización avanzada del bordado. | Estudio (Personalizar logotipo) | atributo:detalle | src/components/flujo/Paso3Bordado.tsx:216 | Personalizar logotipo, Bordado (técnica) | se queda |
| Personalizar logotipo | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/Paso3Bordado.tsx:216 | Personalizar logotipo, Logotipo | se queda |
| Tu bordado está listo | Estudio (Personalizar logotipo) | atributo:mensaje | src/components/flujo/Paso3Bordado.tsx:327 | Bordado (técnica) | se queda |
| Personaliza el bordado | Estudio (Personalizar logotipo) | jsx | src/components/flujo/Paso3Bordado.tsx:364 | Personalizar logotipo, Bordado (técnica) | se queda |
| Este pedido lleva bordado | Estudio (Personalizar logotipo) | jsx | src/components/flujo/Paso3Bordado.tsx:373 | Pedido (panel), Bordado (técnica) | se queda |
| ¿Quitar el bordado del pedido? Se {…}. | Estudio (Personalizar logotipo) | atributo:titulo | src/components/flujo/Paso3Bordado.tsx:387 | Pedido (panel), Bordado (técnica) | se queda |
| pierde el bordado ya definido | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/Paso3Bordado.tsx:387 | Bordado (técnica) | se queda |
| pierden los {…} bordados ya definidos | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/Paso3Bordado.tsx:387 | Bordado (técnica) | se queda |
| El pedido se cobra y se levanta sin logotipos ni textos bordados. | Estudio (Personalizar logotipo) | atributo:detalle | src/components/flujo/Paso3Bordado.tsx:388 | Pedido (panel), Logotipo, Bordado (técnica) | se queda |
| Revisar y cerrar | Estudio (Personalizar logotipo) | jsx | src/components/flujo/Paso3Bordado.tsx:408 | Momentos (Armar · Cerrar) | se queda |
| logotipo puesto | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/Paso3Bordado.tsx:518 | Logotipo | se queda |
| logotipos puestos | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/Paso3Bordado.tsx:518 | Logotipo | se queda |
| Al reiniciar, sus logotipos regresan a la bandeja «Sin posición» y los puntos verdes de esa prenda quedan libres. «Conse | Estudio (Personalizar logotipo) | atributo:detalle | src/components/flujo/Paso3Bordado.tsx:519 | Logotipo | se queda |
| Generar mi bordado personalizado | Estudio (Personalizar logotipo) | jsx | src/components/flujo/Paso3Bordado.tsx:590 | Personalizar logotipo, Bordado (técnica) | se queda |
| Elige al menos un logotipo o escribe un texto para continuar. | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/Paso3Bordado.tsx:624 | Logotipo | se queda |
| El pedido no guarda el arte trabajado de este logotipo. | Cerrar | mensaje | src/components/flujo/Paso4Cerrar.tsx:382 | Pedido (panel), Logotipo | se queda |
| Observaciones del pedido | Cerrar | atributo:aria-label | src/components/flujo/Paso4Cerrar.tsx:479 | Pedido (panel) | se queda |
| Todavía no es pedido, pero sí es cotización | Cerrar | jsx | src/components/flujo/Paso4Cerrar.tsx:506 | Pedido (panel) | se queda |
| Todavía no se guarda en el sistema: si regresa, el pedido se vuelve a capturar. | Cerrar | jsx | src/components/flujo/Paso4Cerrar.tsx:519 | Pedido (panel) | se queda |
| Revisa tu bordado y cierra | Cerrar | mensaje | src/components/flujo/Paso4Cerrar.tsx:549 | Bordado (técnica) | se queda |
| ¿Así va tu pedido? | Cerrar | atributo:texto | src/components/flujo/Paso4Cerrar.tsx:565 | Pedido (panel) | se queda |
| Bordado en la manga que se recorta. | Cerrar | jsx | src/components/flujo/Paso4Cerrar.tsx:598 | Bordado (técnica) | se queda |
| ¿Levantamos el pedido? | Cerrar | mensaje | src/components/flujo/Paso4Cerrar.tsx:648 | Pedido (panel) | se queda |
| Foto pendiente | Prendas · hoja de la prenda | jsx | src/components/flujo/TarjetaPrenda.tsx:83 | Procedencia | se queda |
| Levantando el pedido… | Cerrar | mensaje | src/components/flujo/cierre/BarraCierre.tsx:63 | Pedido (panel) | se queda |
| Levantar el pedido | Cerrar | mensaje | src/components/flujo/cierre/BarraCierre.tsx:63 | Pedido (panel), Momentos (Armar · Cerrar) | se queda |
| Pedido · folio | Cerrar | jsx | src/components/flujo/cierre/CodigoDelPedido.tsx:26 | Pedido (panel) | se queda |
| Pedido | Cerrar | jsx | src/components/flujo/cierre/CodigoDelPedido.tsx:35 | Pedido (panel) | se queda |
| · folio al levantar | Cerrar | jsx | src/components/flujo/cierre/CodigoDelPedido.tsx:35 | Momentos (Armar · Cerrar) | se queda |
| Pedido levantado{…} | Cerrar | atributo:mensaje | src/components/flujo/cierre/ComprobanteLevantado.tsx:133 | Pedido (panel) | se queda |
| Pedido levantado | Cerrar | jsx | src/components/flujo/cierre/ComprobanteLevantado.tsx:139 | Pedido (panel) | se queda |
| Dale al cliente el folio del pedido para su seguimiento y despáchalo. | Cerrar | jsx | src/components/flujo/cierre/ComprobanteLevantado.tsx:142 | Pedido (panel) | se queda |
| ¿Salir? Este pedido todavía no llega al punto de venta | Cerrar | atributo:titulo | src/components/flujo/cierre/ComprobanteLevantado.tsx:261 | Pedido (panel) | se queda |
| El pedido ya está en la cola y se enviará solo, pero si sales ya no verás su folio PB ni te enterarás si el punto de ven | Cerrar | atributo:detalle | src/components/flujo/cierre/ComprobanteLevantado.tsx:265 | Pedido (panel) | se queda |
| Si sales, este pedido se pierde: no llegó al punto de venta y habría que levantarlo otra vez. Toca «Seguir aquí» y luego | Cerrar | atributo:detalle | src/components/flujo/cierre/ComprobanteLevantado.tsx:267 | Pedido (panel) | se queda |
| Todavía no sale al punto de venta. Si sales, este pedido se pierde y habría que levantarlo otra vez. Toca «Seguir aquí»  | Cerrar | atributo:detalle | src/components/flujo/cierre/ComprobanteLevantado.tsx:270 | Pedido (panel) | se queda |
| Salir y perder el pedido | Cerrar | mensaje | src/components/flujo/cierre/ComprobanteLevantado.tsx:273 | Pedido (panel) | se queda |
| El pedido ya quedó en el punto de venta con el folio {…}. | Cerrar | mensaje | src/components/flujo/cierre/ComprobanteLevantado.tsx:289 | Pedido (panel) | se queda |
| El pedido y su folio ya quedaron guardados en el servidor. | Cerrar | mensaje | src/components/flujo/cierre/ComprobanteLevantado.tsx:291 | Pedido (panel) | se queda |
| El pedido quedó en el servidor de prueba, que no lo conserva. | Cerrar | mensaje | src/components/flujo/cierre/ComprobanteLevantado.tsx:293 | Pedido (panel) | se queda |
| El pedido viaja al punto de venta: el folio que vale es el PB que contesta el ERP. | Cerrar | mensaje | src/components/flujo/cierre/ComprobanteLevantado.tsx:295 | Pedido (panel) | se queda |
| {…} · 4 vistas con sus logotipos | Cerrar | atributo:aria-label | src/components/flujo/cierre/CuatroVistasDeLaPrenda.tsx:105 | Logotipo | se queda |
| Cerrar las 4 vistas | Cerrar | atributo:aria-label | src/components/flujo/cierre/CuatroVistasDeLaPrenda.tsx:124 | Momentos (Armar · Cerrar) | se queda |
| Esta prenda todavía no lleva bordado: se ve sola. | Cerrar | jsx | src/components/flujo/cierre/CuatroVistasDeLaPrenda.tsx:179 | Bordado (técnica) | se queda |
| Vista para el cliente. Al punto de venta sólo viaja la imagen del logotipo elegido. | Cerrar | jsx | src/components/flujo/cierre/CuatroVistasDeLaPrenda.tsx:183 | Logotipo | se queda |
| Logotipo | Cerrar | jsx | src/components/flujo/cierre/DatosDelAltaEnElCierre.tsx:108 | Logotipo | cambiado (antes «Logo N») |
| Logotipo | Cerrar | jsx | src/components/flujo/cierre/DatosDelAltaEnElCierre.tsx:112 | Logotipo | cambiado (antes «Logo N») |
| Datos del logotipo nuevo | Cerrar | jsx | src/components/flujo/cierre/DatosDelAltaEnElCierre.tsx:162 | Logotipo | se queda |
| Lo pide el NT para dar de alta el logotipo. | Cerrar | jsx | src/components/flujo/cierre/DatosDelAltaEnElCierre.tsx:164 | Logotipo | se queda |
| Solicitud de logotipo | Cerrar | jsx | src/components/flujo/cierre/DatosDelAltaEnElCierre.tsx:204 | Logotipo | se queda |
| Revisa y cierra la solicitud de cada logotipo nuevo antes de levantar el pedido. | Cerrar | jsx | src/components/flujo/cierre/DatosDelAltaEnElCierre.tsx:206 | Pedido (panel), Logotipo, Momentos (Armar · Cerrar) | se queda |
| Logotipo | Cerrar | jsx | src/components/flujo/cierre/DatosDelAltaEnElCierre.tsx:230 | Logotipo | cambiado (antes «Logo N») |
| ¿Reabrir? Tendrás que cerrarla otra vez para levantar. | Cerrar | jsx | src/components/flujo/cierre/DatosDelAltaEnElCierre.tsx:256 | Momentos (Armar · Cerrar) | se queda |
| Cerrar solicitud de logotipo | Cerrar | jsx | src/components/flujo/cierre/DatosDelAltaEnElCierre.tsx:300 | Logotipo, Momentos (Armar · Cerrar) | se queda |
| Descargar PDF del pedido | Cerrar | mensaje | src/components/flujo/cierre/DescargaHojaResumida.tsx:60 | Pedido (panel) | se queda |
| Prendas del pedido | Cerrar | atributo:aria-label | src/components/flujo/cierre/DesglosePartidas.tsx:154 | Pedido (panel) | se queda |
| Ver las 4 vistas de {…} con sus logotipos | Cerrar | mensaje:"aria-label" | src/components/flujo/cierre/DesglosePartidas.tsx:246 | Logotipo | se queda |
| prendas y bordados | Cerrar | jsx | src/components/flujo/cierre/DesglosePartidas.tsx:302 | Bordado (técnica) | se queda |
| Prenda del pedido que se ve | Cerrar | atributo:aria-label | src/components/flujo/cierre/DesglosePartidas.tsx:380 | Pedido (panel) | se queda |
| Sin bordado | Cerrar | jsx | src/components/flujo/cierre/DesglosePartidas.tsx:435 | Bordado (técnica) | se queda |
| Bordado definido | Cerrar | mensaje | src/components/flujo/cierre/DesglosePartidas.tsx:439 | Bordado (técnica) | se queda |
| Falta definir el bordado | Cerrar | mensaje | src/components/flujo/cierre/DesglosePartidas.tsx:439 | Bordado (técnica) | se queda |
| Quitar {…} del pedido | Cerrar | atributo:aria-label | src/components/flujo/cierre/DesglosePartidas.tsx:474 | Pedido (panel) | se queda |
| Lleva bordado en la manga: revisa su posición en el bordado. | Cerrar | jsx | src/components/flujo/cierre/DesglosePartidas.tsx:539 | Bordado (técnica) | se queda |
| El pedido no tiene llave del servidor. | Cerrar | mensaje | src/components/flujo/cierre/EnvioAlNT.tsx:85 | Pedido (panel) | se queda |
| Preparando el JPG de los logotipos… | Cerrar | mensaje | src/components/flujo/cierre/EnvioAlNT.tsx:86 | Logotipo | se queda |
| Logotipo {…}: dado de alta, clave {…}. | Cerrar | mensaje:texto | src/components/flujo/cierre/EnvioAlNT.tsx:226 | Logotipo | se queda |
| Logotipo {…}: armado para el NT, {…}{…}. | Cerrar | mensaje:texto | src/components/flujo/cierre/EnvioAlNT.tsx:230 | Logotipo | se queda |
| Logotipo {…}: {…} | Cerrar | mensaje:texto | src/components/flujo/cierre/EnvioAlNT.tsx:239 | Logotipo | se queda |
| Logotipo {…}: {…} | Cerrar | mensaje:texto | src/components/flujo/cierre/EnvioAlNT.tsx:242 | Logotipo | se queda |
| Pedido levantado en el NT: {…}-{…}. | Cerrar | mensaje:texto | src/components/flujo/cierre/EnvioAlNT.tsx:249 | Pedido (panel) | se queda |
| Pedido armado para el NT, {…}: {…} de {…} campos llenos solos, {…} pendientes. | Cerrar | mensaje:texto | src/components/flujo/cierre/EnvioAlNT.tsx:255 | Pedido (panel) | se queda |
| Pedido: {…} | Cerrar | mensaje:texto | src/components/flujo/cierre/EnvioAlNT.tsx:261 | Pedido (panel) | se queda |
| Pedido: {…} | Cerrar | mensaje:texto | src/components/flujo/cierre/EnvioAlNT.tsx:264 | Pedido (panel) | se queda |
| El pedido no tiene llave del servidor. | Cerrar | mensaje | src/components/flujo/cierre/EnvioAlPuntoDeVenta.tsx:256 | Pedido (panel) | se queda |
| Preparando la imagen de los logotipos… | Cerrar | mensaje | src/components/flujo/cierre/EnvioAlPuntoDeVenta.tsx:258 | Logotipo | se queda |
| El ERP tardó demasiado en contestar. Reintenta: no se duplica el pedido. | Cerrar | mensaje | src/components/flujo/cierre/EnvioAlPuntoDeVenta.tsx:375 | Pedido (panel) | se queda |
| {…} El pedido sigue en esta tablet: reintenta, no se duplica. | Cerrar | mensaje | src/components/flujo/cierre/EnvioAlPuntoDeVenta.tsx:379 | Pedido (panel) | se queda |
| Este pedido no quedó guardado en la tablet: no recargues la página hasta que tenga folio del punto de venta. | Cerrar | jsx | src/components/flujo/cierre/EnvioAlPuntoDeVenta.tsx:433 | Pedido (panel) | se queda |
| Pedido recuperado tras recargar la página: ya estaba en el punto de venta, no se volvió a mandar. | Cerrar | mensaje | src/components/flujo/cierre/EnvioAlPuntoDeVenta.tsx:440 | Pedido (panel) | se queda |
| Pedido recuperado tras recargar la página: faltaba mandarlo al punto de venta. Se manda con la misma llave, no se duplic | Cerrar | mensaje | src/components/flujo/cierre/EnvioAlPuntoDeVenta.tsx:441 | Pedido (panel) | se queda |
| Pedido | Cerrar | jsx | src/components/flujo/cierre/EnvioAlPuntoDeVenta.tsx:449 | Pedido (panel) | se queda |
| Ya se había mandado: es el mismo pedido, no se levantó otro. | Cerrar | jsx | src/components/flujo/cierre/EnvioAlPuntoDeVenta.tsx:454 | Pedido (panel) | se queda |
| Logotipo | Cerrar | jsx | src/components/flujo/cierre/EnvioAlPuntoDeVenta.tsx:461 | Logotipo | se queda |
| Mandando el pedido al punto de venta… | Cerrar | atributo:texto | src/components/flujo/cierre/EnvioAlPuntoDeVenta.tsx:473 | Pedido (panel) | se queda |
| Personalizar el logotipo de {…} | Cerrar | atributo:aria-label | src/components/flujo/cierre/EstudioDeLaPrenda.tsx:192 | Personalizar logotipo, Logotipo | se queda |
| Personalizar logotipo | Cerrar | jsx | src/components/flujo/cierre/EstudioDeLaPrenda.tsx:205 | Personalizar logotipo, Logotipo | se queda |
| Cerrar la ventana del bordado | Cerrar | atributo:aria-label | src/components/flujo/cierre/EstudioDeLaPrenda.tsx:253 | Bordado (técnica), Momentos (Armar · Cerrar) | se queda |
| ¿Cerrar sin guardar los cambios del bordado? | Cerrar | atributo:titulo | src/components/flujo/cierre/EstudioDeLaPrenda.tsx:312 | Bordado (técnica), Momentos (Armar · Cerrar) | se queda |
| Fecha del ERP en vivo (rayito Super Fast{…}): {…} | Cerrar | mensaje | src/components/flujo/cierre/FechaDeEntrega.tsx:24 | Pedido Fast | se queda |
| Esta prenda quedó sin bordado: se quitó su único logotipo. | Cerrar | jsx | src/components/flujo/cierre/HilosDeLaPrenda.tsx:57 | Logotipo, Bordado (técnica) | se queda |
| Color de hilo del bordado | Cerrar | jsx | src/components/flujo/cierre/HilosDeLaPrenda.tsx:84 | Bordado (técnica) | se queda |
| Logotipo · posición | Cerrar | jsx | src/components/flujo/cierre/HilosDeLaPrenda.tsx:87 | Logotipo | se queda |
| Logotipo {…} con sus hilos | Cerrar | atributo:alt | src/components/flujo/cierre/HilosDeLaPrenda.tsx:114 | Logotipo | se queda |
| Quitar el logotipo de {…} | Cerrar | atributo:aria-label | src/components/flujo/cierre/HilosDeLaPrenda.tsx:130 | Logotipo | se queda |
| Este logotipo no trae sus hilos leídos todavía: se eligen en el estudio del logotipo. | Cerrar | jsx | src/components/flujo/cierre/HilosDeLaPrenda.tsx:180 | Logotipo | se queda |
| ¿Quitar el logotipo de {…}? | Cerrar | atributo:titulo | src/components/flujo/cierre/HilosDeLaPrenda.tsx:211 | Logotipo | se queda |
| Es el único logotipo de esta prenda: quedará sin bordado. Los cargos y el pedido al punto de venta se recalculan. | Cerrar | atributo:detalle | src/components/flujo/cierre/HilosDeLaPrenda.tsx:214 | Pedido (panel), Logotipo, Bordado (técnica) | se queda |
| Sale de esta prenda en todas sus tallas. Los cargos y el pedido al punto de venta se recalculan. | Cerrar | atributo:detalle | src/components/flujo/cierre/HilosDeLaPrenda.tsx:215 | Pedido (panel) | se queda |
| · color por confirmar | Cerrar | jsx | src/components/flujo/cierre/HilosDeLaPrenda.tsx:335 | Procedencia | se queda |
| Cerrar | Cerrar | mensaje | src/components/flujo/cierre/HilosDeLaPrenda.tsx:359 | Momentos (Armar · Cerrar) | se queda |
| Hoja del pedido | Cerrar | atributo:aria-label | src/components/flujo/cierre/HojaDelPedido.tsx:147 | Pedido (panel) | se queda |
| Resumen de prendas y personalizaciones | Cerrar | jsx | src/components/flujo/cierre/HojaDelPedido.tsx:174 | Personalizar logotipo | se queda |
| Personalizaciones | Cerrar | jsx | src/components/flujo/cierre/HojaDelPedido.tsx:226 | Personalizar logotipo | se queda |
| Personalización | Cerrar | jsx | src/components/flujo/cierre/HojaDelPedido.tsx:331 | Personalizar logotipo | se queda |
| Subtotal de personalizaciones | Cerrar | jsx | src/components/flujo/cierre/HojaDelPedido.tsx:354 | Personalizar logotipo | se queda |
| tallas, listas, logotipo de cada posición, color de hilo, manga | Cerrar | jsx | src/components/flujo/cierre/HojaDelPedido.tsx:402 | Logotipo | se queda |
| Resumen del pedido | Cerrar | jsx | src/components/flujo/cierre/HojaDelPedido.tsx:435 | Pedido (panel) | se queda |
| Sólo para consulta; el pedido se registra con IVA. | Cerrar | jsx | src/components/flujo/cierre/HojaDelPedido.tsx:455 | Pedido (panel) | se queda |
| Pedido Fast | Cerrar | jsx | src/components/flujo/cierre/HojaDelPedido.tsx:474 | Pedido (panel), Pedido Fast | se queda |
| +$40 por logotipo · +$50 por digitalización (IVA incluido) | Cerrar | jsx | src/components/flujo/cierre/HojaDelPedido.tsx:475 | Logotipo | se queda |
| Personalizaciones | Cerrar | jsx | src/components/flujo/cierre/HojaDelPedido.tsx:523 | Personalizar logotipo | se queda |
| Total de logotipos | Cerrar | jsx | src/components/flujo/cierre/HojaDelPedido.tsx:528 | Logotipo | cambiado (antes «Total de logos») |
| Pedido Fast · | Cerrar | jsx | src/components/flujo/cierre/HojaDelPedido.tsx:537 | Pedido (panel), Pedido Fast | se queda |
| por confirmar con Diseño | Cerrar | jsx | src/components/flujo/cierre/HojaDelPedido.tsx:573 | Procedencia | se queda |
| Ver el logotipo {…}{…}, en grande | Cerrar | atributo:aria-label | src/components/flujo/cierre/HojaDelPedido.tsx:694 | Logotipo | se queda |
| Logotipo {…} | Cerrar | atributo:aria-label | src/components/flujo/cierre/HojaDelPedido.tsx:769 | Logotipo | se queda |
| Logotipo | Cerrar | mensaje | src/components/flujo/cierre/HojaDelPedido.tsx:775 | Logotipo | se queda |
| Cerrar | Cerrar | atributo:aria-label | src/components/flujo/cierre/HojaDelPedido.tsx:783 | Momentos (Armar · Cerrar) | se queda |
| Logotipo {…} | Cerrar | atributo:alt | src/components/flujo/cierre/HojaDelPedido.tsx:789 | Logotipo | se queda |
| Aplicar logotipo a todas las familias | Cerrar | jsx | src/components/flujo/cierre/InterruptorTodasLasFamilias.tsx:175 | Logotipo | se queda |
| Logotipo de cada posición | Cerrar | jsx | src/components/flujo/cierre/LogotiposPorPrenda.tsx:65 | Logotipo | se queda |
| Cambiar el logotipo de {…} | Cerrar | atributo:aria-label | src/components/flujo/cierre/LogotiposPorPrenda.tsx:79 | Logotipo | se queda |
| Logotipos del cliente | Cerrar | jsx | src/components/flujo/cierre/LogotiposPorPrenda.tsx:200 | Logotipo | se queda |
| Sin logotipos a nombre de este cliente. | Cerrar | atributo:titulo | src/components/flujo/cierre/LogotiposPorPrenda.tsx:232 | Logotipo | se queda |
| Usar este logotipo | Cerrar | jsx | src/components/flujo/cierre/LogotiposPorPrenda.tsx:338 | Logotipo | se queda |
| Por confirmar | Cerrar | mensaje | src/components/flujo/cierre/NotaDeCobro.tsx:114 | Procedencia | se queda |
| Una por logotipo, técnica y tamaño en todo el pedido, no por prenda. | Cerrar | jsx | src/components/flujo/cierre/PartidaDigitalizaciones.tsx:26 | Pedido (panel), Logotipo | se queda |
| Personalización | Cerrar | jsx | src/components/flujo/cierre/PersonalizacionesDeLaPrenda.tsx:62 | Personalizar logotipo | se queda |
| Aplicar una personalización a esta prenda | Cerrar | atributo:aria-label | src/components/flujo/cierre/PersonalizacionesDeLaPrenda.tsx:72 | Personalizar logotipo | se queda |
| Aplicar personalización | Cerrar | jsx | src/components/flujo/cierre/PersonalizacionesDeLaPrenda.tsx:101 | Personalizar logotipo | se queda |
| Aviso: del procedimiento Usp_InsPedidoPv del ERP; no impide armar el pedido. | Cerrar | mensaje:nota | src/components/flujo/cierre/PlanAlPuntoDeVenta.tsx:47 | Pedido (panel), Momentos (Armar · Cerrar) | se queda |
| Cerrar | Cerrar | jsx | src/components/flujo/cierre/PlanAlPuntoDeVenta.tsx:99 | Momentos (Armar · Cerrar) | se queda |
| · imágenes de logotipo en el JSON: | Cerrar | jsx | src/components/flujo/cierre/PlanAlPuntoDeVenta.tsx:268 | Logotipo | se queda |
| Después: la imagen de cada logotipo nuevo | Cerrar | jsx | src/components/flujo/cierre/PlanAlPuntoDeVenta.tsx:320 | Logotipo | se queda |
| Cuando el punto de venta conteste con la clave del logotipo, la imagen se manda al servicio de imágenes del ERP con ese  | Cerrar | jsx | src/components/flujo/cierre/PlanAlPuntoDeVenta.tsx:322 | Logotipo | se queda |
| Contadores del pedido | Cerrar | atributo:aria-label | src/components/flujo/cierre/ResumenCostos.tsx:101 | Pedido (panel) | se queda |
| Entrega Super Fast | Cerrar | mensaje | src/components/flujo/cierre/RevisarEntrega.tsx:107 | Pedido Fast | se queda |
| Cerrar la revisión de entrega | Cerrar | atributo:aria-label | src/components/flujo/cierre/RevisarEntrega.tsx:127 | Momentos (Armar · Cerrar) | se queda |
| Fecha por confirmar | Cerrar | jsx | src/components/flujo/cierre/RevisarEntrega.tsx:156 | Procedencia | se queda |
| Al firmar, el cliente aprueba este bordado y este desglose. Si algo cambia después, hay que volver a firmar. | Cerrar | jsx | src/components/flujo/cierre/SeccionFirma.tsx:85 | Bordado (técnica) | se queda |
| Firmar el pedido | Cerrar | mensaje | src/components/flujo/cierre/SeccionFirma.tsx:104 | Pedido (panel) | se queda |
| Bordado firmado por el cliente | Cerrar | jsx | src/components/flujo/cierre/SeccionFirma.tsx:160 | Bordado (técnica) | se queda |
| · pedido | Cerrar | jsx | src/components/flujo/cierre/SeccionFirma.tsx:167 | Pedido (panel) | se queda |
| Bordados | Cerrar | mensaje | src/components/flujo/cierre/SeccionTotales.tsx:17 | Bordado (técnica) | se queda |
| Se marca cuando el pedido lleva prenda de segunda a precio acordado. | Cerrar | mensaje | src/components/flujo/cierre/SeccionTotales.tsx:56 | Pedido (panel) | se queda |
| Logotipo | Cerrar | jsx | src/components/flujo/cierre/TelasDeMuestra.tsx:182 | Logotipo | cambiado (antes «Logo N · logo N») |
| Sugerida · por confirmar | Cerrar | jsx | src/components/flujo/cierre/TelasDeMuestra.tsx:348 | Procedencia | se queda |
| Sobre esta tela se borda la muestra de cada logotipo nuevo. Ya va elegida; para usar otra, toca «Cambiar tela». | Cerrar | jsx | src/components/flujo/cierre/TelasDeMuestra.tsx:446 | Logotipo | cambiado (antes «Logo N · logo N») |
| logotipo {…} | Cerrar | mensaje | src/components/flujo/cierre/TelasDeMuestra.tsx:457 | Logotipo | cambiado (antes «Logo N · logo N») |
| El pedido cambió antes de la firma: vuelve a tocar «Firmar el pedido». | Cerrar | mensaje | src/components/flujo/cierre/useEvidenciaFirma.ts:220 | Pedido (panel) | se queda |
| Este modelo no tiene posiciones de bordado en el catálogo. Consulta a Bordados. | Otra | mensaje | src/components/flujo/ficha-del-pedido.ts:124 | Bordado (técnica) | se queda |
| {…} · talla {…}: el logotipo no trae medida capturada, así que no se ajustó contra el máximo de la posición. | Otra | mensaje | src/components/flujo/ficha-del-pedido.ts:478 | Logotipo | se queda |
| el vector se trazó al armar el pedido y se perdió de la memoria de la tablet (una recarga o un borrador retomado). La fo | Otra | mensaje:motivo | src/components/flujo/ficha-del-pedido.ts:661 | Pedido (panel), Momentos (Armar · Cerrar) | se queda |
| el pedido no guarda el archivo del cliente de este logotipo, así que no hay de dónde volver a trazar el vector. | Otra | mensaje:motivo | src/components/flujo/ficha-del-pedido.ts:667 | Pedido (panel), Logotipo | se queda |
| Personalizar logotipo | Otra | mensaje:"4" | src/components/flujo/navegacion.ts:49 | Personalizar logotipo, Logotipo | se queda |
| Estudio de bordado | Otra | mensaje:"4.2" | src/components/flujo/navegacion.ts:51 | Bordado (técnica) | se queda |
| Así va tu pedido | Otra | mensaje:"5" | src/components/flujo/navegacion.ts:53 | Pedido (panel) | se queda |
| Pedido y firma | Otra | mensaje:"5.1" | src/components/flujo/navegacion.ts:54 | Pedido (panel) | se queda |
| Arreglo del logotipo | Estudio (Personalizar logotipo) | atributo:aria-label | src/components/flujo/paso3/ArregloDelLogotipo.tsx:186 | Logotipo | se queda |
| Logotipo {…} | Estudio (Personalizar logotipo) | atributo:alt | src/components/flujo/paso3/ArregloDelLogotipo.tsx:234 | Logotipo | se queda |
| Cambiar logotipo | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/ArregloDelLogotipo.tsx:390 | Logotipo | se queda |
| Agregar otro logotipo | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/ArregloDelLogotipo.tsx:400 | Logotipo | se queda |
| por confirmar | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/AvisoDigitalizacion.tsx:160 | Procedencia | se queda |
| Este pedido todavía no genera digitalizaciones. | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/AvisoDigitalizacion.tsx:174 | Pedido (panel) | se queda |
| Lo que dice «por confirmar» o «por cotizar» no se suma: no hay monto que inventar. | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/AvisoDigitalizacion.tsx:218 | Procedencia | se queda |
| sin bordado en esta vista | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/BordadoCompuesto.tsx:301 | Bordado (técnica) | se queda |
| Descripción del logotipo | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/DatosDelAltaNt.tsx:83 | Logotipo | se queda |
| Editar el logotipo | Estudio (Personalizar logotipo) | atributo:aria-label | src/components/flujo/paso3/EditarLogotipo.tsx:53 | Logotipo | se queda |
| Editar logotipo · sobre la imagen original | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/EditarLogotipo.tsx:58 | Logotipo | se queda |
| Cerrar | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/EditarLogotipo.tsx:69 | Momentos (Armar · Cerrar) | se queda |
| El logotipo nuevo sustituye al de antes en todas las posiciones y prendas que lo usan. | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/EditarLogotipo.tsx:107 | Logotipo | se queda |
| ¿Editar el logotipo? Se volverá{…} a generar {…}. | Estudio (Personalizar logotipo) | atributo:titulo | src/components/flujo/paso3/EditarLogotipo.tsx:114 | Logotipo | se queda |
| Este logotipo ya está generado en {…} del pedido ({…} {…}). El nuevo sustituye al de antes en todas las posiciones y pre | Estudio (Personalizar logotipo) | atributo:detalle | src/components/flujo/paso3/EditarLogotipo.tsx:115 | Pedido (panel), Logotipo | se queda |
| Ya hay un bordado en esta posición de la prenda: el ERP no la repite. | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Editor.tsx:295 | Bordado (técnica) | se queda |
| Logotipo | Estudio (Personalizar logotipo) | mensaje:titulo | src/components/flujo/paso3/Editor.tsx:317 | Logotipo | se queda |
| Estudio de bordado | Estudio (Personalizar logotipo) | mensaje:titulo | src/components/flujo/paso3/Editor.tsx:318 | Bordado (técnica) | se queda |
| Pasos del bordado | Estudio (Personalizar logotipo) | atributo:aria-label | src/components/flujo/paso3/Editor.tsx:379 | Bordado (técnica) | se queda |
| Generar mi bordado personalizado | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Editor.tsx:462 | Personalizar logotipo, Bordado (técnica) | se queda |
| Generar el bordado | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Editor.tsx:464 | Bordado (técnica) | se queda |
| Aquí no hay vista bordada que revisar. | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Editor.tsx:478 | Bordado (técnica) | se queda |
| Primero ponga un logotipo o texto en una posición. | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Editor.tsx:480 | Logotipo | se queda |
| Hay un logotipo esperando su posición. | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Editor.tsx:481 | Logotipo | se queda |
| Tocar «3» genera el bordado (igual que «{…}») y abre la revisión. | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Editor.tsx:491 | Bordado (técnica) | se queda |
| «3» genera el bordado y abre la revisión. | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Editor.tsx:497 | Bordado (técnica) | se queda |
| Logo de otra sucursal: tamaño e hilos fijos ({…}). | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Editor.tsx:1784 | Logotipo | lista blanca: estudio en reescritura: pendientes en docs/glosario-pendientes-estudio.md |
| arriba del logotipo | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Editor.tsx:1950 | Logotipo | se queda |
| {…} cm abajo del logotipo | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Editor.tsx:1953 | Logotipo | se queda |
| abajo del logotipo | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Editor.tsx:1954 | Logotipo | se queda |
| a 0.5 cm del logotipo | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Editor.tsx:1956 | Logotipo | se queda |
| ¿Quitar el logotipo {…}? Se va a perder el logotipo que subiste. | Estudio (Personalizar logotipo) | mensaje:titulo | src/components/flujo/paso3/Editor.tsx:2157 | Logotipo | se queda |
| Editar logotipo | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Editor.tsx:2879 | Logotipo | se queda |
| ¿Quitar el logotipo {…}? Se va a perder el logotipo que subiste. | Estudio (Personalizar logotipo) | mensaje:titulo | src/components/flujo/paso3/Editor.tsx:3185 | Logotipo | se queda |
| Es un logotipo del catálogo: no hay archivo | Estudio (Personalizar logotipo) | atributo:title | src/components/flujo/paso3/Editor.tsx:3519 | Logotipo | se queda |
| Termine el logotipo con su botón «Siguiente». | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Editor.tsx:3980 | Logotipo | se queda |
| Primero elija o suba el logotipo. | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Editor.tsx:3981 | Logotipo | se queda |
| Estudio de bordado | Estudio (Personalizar logotipo) | atributo:aria-label | src/components/flujo/paso3/Editor.tsx:3991 | Bordado (técnica) | se queda |
| Subir nuevo bordado | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Editor.tsx:4129 | Bordado (técnica) | se queda |
| logotipos en el pedido: es el máximo. | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Editor.tsx:4137 | Pedido (panel), Logotipo | se queda |
| ¿Dónde va el bordado? | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Editor.tsx:4203 | Bordado (técnica) | se queda |
| Posiciones del bordado | Estudio (Personalizar logotipo) | atributo:aria-label | src/components/flujo/paso3/Editor.tsx:4280 | Bordado (técnica) | se queda |
| ¿Quitar el logotipo {…}? Se va a perder el logotipo que subiste. | Estudio (Personalizar logotipo) | atributo:titulo | src/components/flujo/paso3/Editor.tsx:4354 | Logotipo | se queda |
| Se quitó el bordado de | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Editor.tsx:4388 | Bordado (técnica) | se queda |
| Arreglo del logotipo | Estudio (Personalizar logotipo) | atributo:titulo | src/components/flujo/paso3/Editor.tsx:4428 | Logotipo | se queda |
| ¿Qué logotipo lleva? | Estudio (Personalizar logotipo) | atributo:titulo | src/components/flujo/paso3/Editor.tsx:4433 | Logotipo | se queda |
| Un logotipo —del catálogo o el que traiga el cliente— o un texto bordado. | Estudio (Personalizar logotipo) | atributo:ayuda | src/components/flujo/paso3/Editor.tsx:4441 | Logotipo, Bordado (técnica) | se queda |
| ¿Quitar el logotipo {…}? | Estudio (Personalizar logotipo) | mensaje:titulo | src/components/flujo/paso3/Editor.tsx:4483 | Logotipo | se queda |
| Esta prenda no tiene posición de texto libre junto al logotipo: al cambiar a «Texto» esta posición deja el logotipo. | Estudio (Personalizar logotipo) | mensaje:detalle | src/components/flujo/paso3/Editor.tsx:4485 | Logotipo | se queda |
| Al cambiar a «Texto» esta posición deja el logotipo. | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Editor.tsx:4493 | Logotipo | se queda |
| Se apagó «mismo logotipo en todas»: cada posición lleva ahora su propio logotipo. | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Editor.tsx:4772 | Logotipo | se queda |
| Agregar otro logotipo | Estudio (Personalizar logotipo) | atributo:aria-label | src/components/flujo/paso3/Editor.tsx:4794 | Logotipo | se queda |
| Agrega otro logotipo | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Editor.tsx:4801 | Logotipo | se queda |
| logotipos en el pedido: es el máximo. | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Editor.tsx:4809 | Pedido (panel), Logotipo | se queda |
| ¿En qué posición va el logotipo nuevo? | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Editor.tsx:4821 | Logotipo | se queda |
| Al agregar otro logotipo hay que generar y firmar otra vez. | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Editor.tsx:4829 | Logotipo | se queda |
| Toca otra vez para reemplazar su logotipo | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Editor.tsx:4855 | Logotipo | se queda |
| del logotipo · | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Editor.tsx:5420 | Logotipo | se queda |
| {…}: libre. Poner aquí el logotipo tomado | Estudio (Personalizar logotipo) | atributo:aria-label | src/components/flujo/paso3/Editor.tsx:5847 | Logotipo | se queda |
| Esta prenda no admite texto bordado. | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Editor.tsx:6056 | Bordado (técnica) | se queda |
| El logotipo se quedó donde estaba. | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Editor.tsx:6064 | Logotipo | se queda |
| Cerrar aviso | Estudio (Personalizar logotipo) | atributo:aria-label | src/components/flujo/paso3/Editor.tsx:6082 | Momentos (Armar · Cerrar) | se queda |
| El bordado de | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Editor.tsx:6179 | Bordado (técnica) | se queda |
| Bordado de {…} | Estudio (Personalizar logotipo) | atributo:aria-label | src/components/flujo/paso3/Editor.tsx:6210 | Bordado (técnica) | se queda |
| Sin subposiciones para este logotipo en esta talla | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Editor.tsx:6353 | Logotipo | se queda |
| · el logotipo se queda | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Editor.tsx:6463 | Logotipo | se queda |
| Bordado de {…} | Estudio (Personalizar logotipo) | atributo:aria-label | src/components/flujo/paso3/Editor.tsx:6474 | Bordado (técnica) | se queda |
| Cerrar | Estudio (Personalizar logotipo) | atributo:aria-label | src/components/flujo/paso3/Editor.tsx:6502 | Momentos (Armar · Cerrar) | se queda |
| Subir nuevo bordado · se agrega a los logotipos del pedido | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Editor.tsx:6542 | Pedido (panel), Logotipo, Bordado (técnica) | se queda |
| Cerrar | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Editor.tsx:6556 | Momentos (Armar · Cerrar) | se queda |
| Cerrar | Estudio (Personalizar logotipo) | atributo:aria-label | src/components/flujo/paso3/Editor.tsx:6566 | Momentos (Armar · Cerrar) | se queda |
| Este bordado ya se generó. Si cambias la imagen que se manda al sistema habrá que generarlo y firmarlo otra vez. ¿Cambia | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Logo.tsx:281 | Bordado (técnica) | se queda |
| Este bordado ya se generó. Si cambias el fondo del logotipo habrá que generarlo y firmarlo otra vez. ¿Cambiarlo? | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Logo.tsx:302 | Logotipo, Bordado (técnica) | se queda |
| Este bordado ya se generó. Si cambias el logotipo habrá que generarlo y firmarlo otra vez. ¿Cambiarlo? | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Logo.tsx:324 | Logotipo, Bordado (técnica) | se queda |
| Este bordado ya se generó. Si guardas estos cambios habrá que generarlo y firmarlo otra vez. ¿Guardarlos? | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Logo.tsx:377 | Bordado (técnica) | se queda |
| Este bordado ya se generó. Si recortas el logotipo habrá que generarlo y firmarlo otra vez. ¿Recortarlo? | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Logo.tsx:448 | Logotipo, Bordado (técnica) | se queda |
| ¿Quitar el logotipo {…}? Se va a perder el logotipo que subiste. | Estudio (Personalizar logotipo) | atributo:titulo | src/components/flujo/paso3/Logo.tsx:1148 | Logotipo | se queda |
| Este bordado ya se generó: habrá que generarlo y firmarlo otra vez. | Estudio (Personalizar logotipo) | atributo:detalle | src/components/flujo/paso3/Logo.tsx:1151 | Bordado (técnica) | se queda |
| Este bordado ya se generó. Si quitas el arte habrá que generarlo y firmarlo otra vez. ¿Quitarlo? | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Logo.tsx:1187 | Bordado (técnica) | se queda |
| Editar el logotipo | Estudio (Personalizar logotipo) | atributo:aria-label | src/components/flujo/paso3/Logo.tsx:1603 | Logotipo | se queda |
| No guardamos la foto original de este logotipo: vuelve a subirla. | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Logo.tsx:1606 | Logotipo | se queda |
| Cerrar | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Logo.tsx:1615 | Momentos (Armar · Cerrar) | se queda |
| Editar logotipo | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Logo.tsx:1661 | Logotipo | se queda |
| No guardamos la foto original de este logotipo: vuelve a subirla. | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Logo.tsx:1671 | Logotipo | se queda |
| Llegó tu logotipo del celular | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Logo.tsx:1943 | Logotipo | se queda |
| Logotipo recibido del celular | Estudio (Personalizar logotipo) | atributo:alt | src/components/flujo/paso3/Logo.tsx:1953 | Logotipo | se queda |
| Subir otro logotipo | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Logo.tsx:1985 | Logotipo | se queda |
| Llegó 1 logotipo más del celular: lo verás con «Agrega otro logotipo». | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Logo.tsx:2009 | Logotipo | se queda |
| Llegaron {…} logotipos más del celular: los verás con «Agrega otro logotipo». | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/Logo.tsx:2010 | Logotipo | se queda |
| Toca un logotipo para tomarlo, o arrástralo a la prenda. | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/LogotiposParaAsignar.tsx:146 | Logotipo | se queda |
| Logotipos para asignar | Estudio (Personalizar logotipo) | atributo:aria-label | src/components/flujo/paso3/LogotiposParaAsignar.tsx:160 | Logotipo | se queda |
| Todavía no hay logotipos puestos en ninguna posición. | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/MenuDeTamano.tsx:516 | Logotipo | se queda |
| Copia qué va (logotipo o texto). Cada posición conserva su tamaño. | Estudio (Personalizar logotipo) | atributo:title | src/components/flujo/paso3/MenuDeTamano.tsx:539 | Logotipo | se queda |
| Mismo logotipo en todas | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/MenuDeTamano.tsx:542 | Logotipo | se queda |
| Logotipos del pedido | Estudio (Personalizar logotipo) | atributo:aria-label | src/components/flujo/paso3/MenuDeTamano.tsx:553 | Pedido (panel), Logotipo | se queda |
| logo | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/MenuDeTamano.tsx:577 | Logotipo | lista blanca: estudio en reescritura: pendientes en docs/glosario-pendientes-estudio.md |
| En esta posición el logotipo llega a | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/MenuDeTamano.tsx:704 | Logotipo | se queda |
| . Para un logotipo más grande elige otra posición en «Más posiciones». | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/MenuDeTamano.tsx:709 | Logotipo | se queda |
| . Confírmalo con tu asesor antes de cerrar. | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/MenuDeTamano.tsx:989 | Momentos (Armar · Cerrar) | se queda |
| · pedido Fast | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/MenuDeTamano.tsx:1042 | Pedido (panel), Pedido Fast | se queda |
| Pedido Fast · | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/MenuDeTamano.tsx:1051 | Pedido (panel), Pedido Fast | se queda |
| Viaja con el pedido al taller. No cambia la medida ni el precio. | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/MenuDeTamano.tsx:1072 | Pedido (panel) | se queda |
| Tu bordado, generado | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Modelado.tsx:166 | Bordado (técnica) | se queda |
| Esta previsualización compone el arte real sobre la foto real, en la posición y el tamaño que se van a bordar. El acabad | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/Modelado.tsx:268 | Bordado (técnica) | se queda |
| Hola, tu pedido de la | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/PosicionSinLogotipo.tsx:48 | Pedido (panel) | se queda |
| Todavía no hay un logotipo para ponerle. ¿La quitamos? | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/PosicionSinLogotipo.tsx:52 | Logotipo | se queda |
| Logotipo | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/QueVaEnLaPosicion.tsx:29 | Logotipo | se queda |
| Un logotipo | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/QueVaEnLaPosicion.tsx:29 | Logotipo | se queda |
| Texto que va bordado | Estudio (Personalizar logotipo) | atributo:aria-label | src/components/flujo/paso3/TextoBordado.tsx:133 | Bordado (técnica) | se queda |
| . No se cobra en cero: hay que confirmarlo con tu asesor antes de cerrar. | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/TextoBordado.tsx:414 | Momentos (Armar · Cerrar) | se queda |
| Texto que va bordado | Estudio (Personalizar logotipo) | atributo:aria-label | src/components/flujo/paso3/TextoCompleto.tsx:725 | Bordado (técnica) | se queda |
| Texto bordado | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/TextoCompleto.tsx:1001 | Bordado (técnica) | se queda |
| Texto bordado | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/TextoCompleto.tsx:1025 | Bordado (técnica) | se queda |
| ¿Dónde va respecto al logotipo? | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/TextoCompleto.tsx:1073 | Logotipo | se queda |
| Sin elegir: se acomoda como dice la posición del ERP. Va a Bordados como observación. | Estudio (Personalizar logotipo) | jsx | src/components/flujo/paso3/TextoCompleto.tsx:1130 | Bordado (técnica) | se queda |
| Cerrar visor | Estudio (Personalizar logotipo) | atributo:aria-label | src/components/flujo/paso3/VisorDeVistas.tsx:392 | Momentos (Armar · Cerrar) | se queda |
| Acercar al bordado | Estudio (Personalizar logotipo) | atributo:aria-label | src/components/flujo/paso3/VisorDeVistas.tsx:600 | Bordado (técnica) | se queda |
| Pasa el cursor o deja el dedo sobre el logotipo para verlo con la lupa · | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/VisorDeVistas.tsx:619 | Logotipo | se queda |
| Falta elegir la posición del bordado. | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/camino-automatico.ts:194 | Bordado (técnica) | se queda |
| Por confirmar con Diseño | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/digitalizaciones-del-pedido.ts:24 | Procedencia | se queda |
| {…} · {…} del logotipo | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/texto/PrendaDelTexto.tsx:82 | Logotipo | se queda |
| Separación del logotipo (flechas arriba y abajo) | Estudio (Personalizar logotipo) | atributo:aria-label | src/components/flujo/paso3/texto/PrendaDelTexto.tsx:886 | Logotipo | se queda |
| {…} {…} del logotipo | Estudio (Personalizar logotipo) | atributo:aria-valuetext | src/components/flujo/paso3/texto/PrendaDelTexto.tsx:891 | Logotipo | se queda |
| {…} {…} del logotipo | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/texto/PrendaDelTexto.tsx:967 | Logotipo | se queda |
| Arrastra el texto para separarlo del logotipo · rueda o pellizco para acercar | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/texto/PrendaDelTexto.tsx:968 | Logotipo | se queda |
| Todavía sin logotipo | Estudio (Personalizar logotipo) | mensaje | src/components/flujo/paso3/vistas.ts:37 | Logotipo | se queda |
| Impide (detiene el pedido) | Otra | mensaje:nombre | src/components/interno/PanelCaracteristicas.tsx:81 | Pedido (panel) | se queda |
| REAL puede pedir confirmación o detener el pedido: sólo si alguien lo vio en la prenda. | Otra | mensaje | src/components/interno/PanelCaracteristicas.tsx:663 | Pedido (panel) | se queda |
| foto de taller, ficha, prenda física… | Otra | atributo:placeholder | src/components/interno/PanelCaracteristicas.tsx:684 | Hoja de la prenda | se queda |
| Es el nombre que va impreso en el pedido. | Datos del cliente | mensaje:nombre | src/components/momentos/BloqueCliente.tsx:79 | Pedido (panel) | se queda |
| Es para mandarle el logotipo a autorizar antes de bordarlo. | Datos del cliente | mensaje:tel | src/components/momentos/BloqueCliente.tsx:80 | Logotipo, Bordado (técnica) | cambiado (antes «mandarle el logo a autorizar») |
| Por ahí se le manda la autorización del logotipo. | Datos del cliente | mensaje:correo | src/components/momentos/BloqueCliente.tsx:83 | Logotipo | se queda |
| Es su identidad en el ERP: por ahí le cuelgan sus logotipos y su historial. | Datos del cliente | mensaje:clave | src/components/momentos/BloqueCliente.tsx:84 | Logotipo | se queda |
| Todavía no sé a quién se le levanta el pedido. | Datos del cliente | mensaje:nombre | src/components/momentos/BloqueCliente.tsx:95 | Pedido (panel) | se queda |
| ¿A nombre de quién va el pedido? | Datos del cliente | mensaje:nombre | src/components/momentos/BloqueCliente.tsx:625 | Pedido (panel) | se queda |
| Con una letra no alcanza para imprimirlo en el pedido — escribe el nombre completo. | Datos del cliente | mensaje | src/components/momentos/BloqueCliente.tsx:661 | Pedido (panel) | se queda |
| Ese es un correo de UNITAM. Aquí va el del cliente: por ahí se le manda la autorización del logotipo. | Datos del cliente | mensaje | src/components/momentos/BloqueCliente.tsx:1134 | Logotipo | se queda |
| Logotipo {…} sobre {…} | Otra | atributo:alt | src/components/probador/ProbadorDeTelas.tsx:271 | Logotipo | se queda |
| Este equipo no puede dibujar la vista en relieve; te enseñamos tu logotipo sobre el color de la tela. | Otra | mensaje | src/components/probador/ProbadorDeTelas.tsx:274 | Logotipo | se queda |
| No se pudo preparar la vista en relieve; te enseñamos tu logotipo sobre el color de la tela. | Otra | mensaje | src/components/probador/ProbadorDeTelas.tsx:275 | Logotipo | se queda |
| Tu logotipo {…} bordado sobre {…}. Arrastra para mover la luz; pellizca o usa la rueda para acercar; doble toque para vo | Otra | atributo:aria-label | src/components/probador/ProbadorDeTelas.tsx:284 | Logotipo, Bordado (técnica) | se queda |
| Vista ilustrativa del bordado; no cambia tu pedido | Otra | jsx | src/components/probador/ProbadorDeTelas.tsx:292 | Pedido (panel), Bordado (técnica) | se queda |
| Cerrar | Otra | atributo:aria-label | src/components/probador/ProbadorDeTelas.tsx:306 | Momentos (Armar · Cerrar) | se queda |
| Tu logotipo casi no contrasta con esta tela | Otra | jsx | src/components/probador/ProbadorDeTelas.tsx:353 | Logotipo | se queda |
| Bordado | Encabezado | mensaje:titulo | src/components/tela/HiloDelPedido.tsx:79 | Bordado (técnica) | se queda |
| Sin bordado | Encabezado | mensaje | src/components/tela/HiloDelPedido.tsx:82 | Bordado (técnica) | se queda |
| Bordado | Encabezado | mensaje:titulo | src/components/tela/HiloDelPedido.tsx:136 | Bordado (técnica) | se queda |
| Aquí se irá cosiendo el pedido | Encabezado | mensaje | src/components/tela/HiloDelPedido.tsx:228 | Pedido (panel) | se queda |
| Lo que lleva el pedido | Encabezado | atributo:aria-label | src/components/tela/HiloDelPedido.tsx:242 | Pedido (panel) | se queda |
| ¿Quitar el logotipo {…} de {…} de la prenda {…}{…}?{…} | Mensaje (lógica) | mensaje | src/lib/acciones-de-logotipo.ts:33 | Logotipo | cambiado (antes «¿Quitar el logo …?») |
| Falta cargar la lista de quién atiende en {…}. El pedido necesita agente para entrar al sistema. | Mensaje (lógica) | mensaje | src/lib/agente-sucursal.ts:224 | Pedido (panel) | se queda |
| el tipo de logotipo | Mensaje (lógica) | mensaje | src/lib/agente-sucursal.ts:471 | Logotipo | se queda |
| Las banderas por sucursal no están en datos-reales: VerCotPedxAge (si cada quien ve solo sus pedidos), SucLib, SuperFast | Mensaje (lógica) | mensaje | src/lib/agente-sucursal.ts:597 | Pedido Fast | se queda |
| El domicilio de paquetería de la sucursal y su RFC no los tenemos. No son la dirección de mostrador: son campos aparte d | Mensaje (lógica) | mensaje | src/lib/agente-sucursal.ts:598 | Pedido (panel) | se queda |
| El catálogo de clases de artículo no lo tenemos, así que la familia de una regla de clasificación se valida como obligat | Mensaje (lógica) | mensaje | src/lib/agente-sucursal.ts:600 | Momentos (Armar · Cerrar) | se queda |
| Este logotipo es de otra sucursal y su tamaño no se cambia: rebasa la máxima de esta posición. Puedes continuar; Bordado | Mensaje (lógica) | mensaje | src/lib/ajuste-a-la-maxima.ts:48 | Logotipo, Bordado (técnica) | se queda |
| Este modelo no tiene posiciones de bordado en el catálogo del ERP. Consulta a Bordados. | Mensaje (lógica) | mensaje:motivo | src/lib/ajuste-logo.ts:363 | Bordado (técnica) | se queda |
| La posición {…} está dada de baja en el ERP: el pedido no la acepta. Elige otra o consulta a Bordados. | Mensaje (lógica) | mensaje:motivo | src/lib/ajuste-logo.ts:371 | Pedido (panel), Bordado (técnica) | se queda |
| La posición {…} no tiene medida capturada para la talla {…}. Tiene para: {…}. Consulta a Bordados. | Mensaje (lógica) | mensaje:motivo | src/lib/ajuste-logo.ts:379 | Bordado (técnica) | se queda |
| La posición {…} es de bordado y se pidió {…}. El ERP no ofrece esa combinación. | Mensaje (lógica) | mensaje | src/lib/ajuste-logo.ts:396 | Bordado (técnica) | se queda |
| El arte se encuadra en el aro de {…} cm que "{…}" admite en talla {…}: la diagonal del logotipo toca el bastidor y no lo | Mensaje (lógica) | mensaje | src/lib/ajuste-logo.ts:425 | Logotipo | se queda |
| Esta posición se borda en bastidor, así que lo que manda es el LADO MAYOR del logotipo contra el diámetro, no el ancho y | Mensaje (lógica) | mensaje:porQue | src/lib/ajuste-logo.ts:455 | Logotipo | se queda |
| {…} Confírmalo con Bordados. | Mensaje (lógica) | mensaje | src/lib/ajuste-logo.ts:476 | Bordado (técnica) | se queda |
| Esta posición NO mide lo mismo en todas las tallas. Con otra talla el logotipo quedaría de otro tamaño. | Mensaje (lógica) | mensaje:porQue | src/lib/ajuste-logo.ts:487 | Logotipo | se queda |
| El precio no es del logotipo: es de la clave {…}, y la clave la decidió esta posición. En otra posición el mismo arte ca | Mensaje (lógica) | mensaje:porQue | src/lib/ajuste-logo.ts:524 | Logotipo | se queda |
| Bordado | Mensaje (lógica) | mensaje | src/lib/ajuste-logo.ts:670 | Bordado (técnica) | se queda |
| Bordado con Aplicación | Mensaje (lógica) | mensaje | src/lib/ajuste-logo.ts:672 | Bordado (técnica) | se queda |
| Elección humana: el NT pide el artículo de la tela de muestra de entre {…} del tipo de logotipo {…} (Spu_SolLogObtineTel | Mensaje (lógica) | mensaje | src/lib/alta-nt/armar.ts:138 | Logotipo | se queda |
| Candidato: la prenda del pedido ({…} tela(s) con ese artículo). | Mensaje (lógica) | mensaje | src/lib/alta-nt/armar.ts:138 | Pedido (panel) | se queda |
| La prenda del pedido no está en la lista. | Mensaje (lógica) | mensaje | src/lib/alta-nt/armar.ts:138 | Pedido (panel) | se queda |
| Elección humana: tela de muestra (pvuTipoTela.Cve_tela) de entre {…} del tipo de logotipo {…}; se elige junto con el art | Mensaje (lógica) | mensaje | src/lib/alta-nt/armar.ts:145 | Logotipo | se queda |
| El catálogo de telas de muestra no tiene filas para el tipo de logotipo {…}. | Mensaje (lógica) | mensaje | src/lib/alta-nt/armar.ts:148 | Logotipo | se queda |
| El cliente no puede ser mostrador: el logotipo necesita un cliente con clave propia. | Mensaje (lógica) | mensaje:que | src/lib/alta-nt/contrato.ts:440 | Logotipo | se queda |
| El contorno no trae puntos: el logotipo entraría sin figura. | Mensaje (lógica) | mensaje:que | src/lib/alta-nt/contrato.ts:449 | Logotipo | se queda |
| ServiciosPHP/SolicitudLogotiposweb.php (red interna del ERP) por el bridge: POST /api/v1/logotipos/imagen | Mensaje (lógica) | mensaje | src/lib/alta-nt/imagen-al-servicio.ts:24 | Logotipo | se queda |
| con {…} logotipos nuevos, Usp_InsPedidoPv tiene que devolver qué cve_logo le tocó a cada ref_logo para mandar cada image | Mensaje (lógica) | mensaje:motivo | src/lib/alta-nt/imagen-al-servicio.ts:65 | Logotipo | se queda |
| El logotipo {…} quedó dado de alta sin imagen; vuelve a mandarla. | Mensaje (lógica) | mensaje | src/lib/alta-nt/imagen-al-servicio.ts:71 | Logotipo | se queda |
| <cve_logo que devuelva Usp_InsPedidoPv> | Mensaje (lógica) | mensaje | src/lib/alta-nt/imagen-al-servicio.ts:125 | Logotipo | se queda |
| Ningún bastidor del área de bordado se puede montar en esta posición ({…}). | Mensaje (lógica) | mensaje:motivo | src/lib/aro-posicion.ts:183 | Bordado (técnica) | se queda |
| El logotipo no cabe ni en el bastidor más grande ({…} cm). | Mensaje (lógica) | mensaje | src/lib/aro-posicion.ts:195 | Logotipo | se queda |
| En esta posición el bastidor más grande que se puede montar es el de {…} cm ({…}), y el logotipo pide más. Hay que bajar | Mensaje (lógica) | mensaje | src/lib/aro-posicion.ts:196 | Logotipo | se queda |
| Confirma el cargo antes de cerrar el pedido. | Mensaje (lógica) | mensaje | src/lib/arreglos-descuentos.ts:110 | Pedido (panel), Momentos (Armar · Cerrar) | se queda |
| El cliente trajo el logotipo ya en vectores; no hay conversión que verificar. | Mensaje (lógica) | mensaje:motivo | src/lib/arte-vectorial.ts:125 | Logotipo | se queda |
| Elige primero un logotipo de la lista. | Mensaje (lógica) | mensaje:motivo | src/lib/autorizacion-ciclo.ts:108 | Logotipo | se queda |
| ¿Autorizar el logotipo {…}? Autorizado se manda a bordar, y el bordado no se deshace. | Mensaje (lógica) | mensaje | src/lib/autorizacion-ciclo.ts:136 | Logotipo, Bordado (técnica) | se queda |
| Todavía no hay quien valide la contraseña de autorización. El logotipo sigue pendiente: hay que esperar la respuesta del | Mensaje (lógica) | mensaje:aviso | src/lib/autorizacion-ciclo.ts:234 | Logotipo | se queda |
| Contraseña incorrecta. El logotipo sigue sin autorizar. | Mensaje (lógica) | mensaje:aviso | src/lib/autorizacion-ciclo.ts:240 | Logotipo | se queda |
| Surtido logotipo autorizado: ya se bordó y se aprobó antes, no necesita muestra. | Mensaje (lógica) | mensaje:siguiente | src/lib/autorizacion-logo.ts:109 | Logotipo | se queda |
| El cliente ya autorizó el logotipo. | Mensaje (lógica) | mensaje:siguiente | src/lib/autorizacion-logo.ts:113 | Logotipo | se queda |
| Falta la medida real del bordado en centímetros: no se puede escalar. | Mensaje (lógica) | mensaje:motivo | src/lib/bordado-en-prenda.ts:91 | Bordado (técnica) | se queda |
| bordado a su tamaño verdadero. Se ve dónde va, no de qué tamaño queda. | Mensaje (lógica) | mensaje | src/lib/bordado-en-prenda.ts:100 | Bordado (técnica) | se queda |
| datos-reales/negocio/limites-bordado.json están las 15 en PENDIENTE, sin maxAncho | Mensaje (lógica) | mensaje | src/lib/bordado-en-prenda.ts:102 | Bordado (técnica) | se queda |
| El bordado mediría {…} cm sobre una prenda de {…} cm de | Mensaje (lógica) | mensaje | src/lib/bordado-en-prenda.ts:124 | Bordado (técnica) | se queda |
| Logotipo en gorra con técnica «{…}»{…}: el NT da de alta la gorra en técnica «Gorra» (LG014A). | Mensaje (lógica) | mensaje | src/lib/bordado-para-todas.ts:144 | Logotipo | se queda |
| En esta prenda no se aplicó la personalización: {…} | Mensaje (lógica) | mensaje | src/lib/bordado-para-todas.ts:293 | Personalizar logotipo | se queda |
| Logotipo centrado | Mensaje (lógica) | mensaje:"Frente centrado" | src/lib/bordado.ts:240 | Logotipo | se queda |
| bordado tono sobre tono (sin contraste, con grano de tela) | Mensaje (lógica) | mensaje:motivo | src/lib/bordado/clase-de-arte.ts:311 | Bordado (técnica) | se queda |
| motor de bordado HD sin respuesta | Mensaje (lógica) | mensaje | src/lib/bordado/motor-hd/index.ts:123 | Bordado (técnica) | se queda |
| tela pareja y bordado con contraste | Mensaje (lógica) | mensaje | src/lib/bordado/quitar-tela.ts:373 | Bordado (técnica) | se queda |
| la orilla no es tela pareja ({…} % quedó como bordado) | Mensaje (lógica) | mensaje | src/lib/bordado/quitar-tela.ts:376 | Bordado (técnica) | se queda |
| hilo con poco contraste que se perdería ({…} % del bordado en duda) | Mensaje (lógica) | mensaje | src/lib/bordado/quitar-tela.ts:382 | Bordado (técnica) | se queda |
| bordado con poco contraste contra la tela ({…} × umbral) | Mensaje (lógica) | mensaje | src/lib/bordado/quitar-tela.ts:385 | Bordado (técnica) | se queda |
| hilo más claro que una tela ya clara ({…} % del bordado) | Mensaje (lógica) | mensaje | src/lib/bordado/quitar-tela.ts:394 | Bordado (técnica) | se queda |
| hilo oscuro sobre tela oscura al filo del umbral ({…} % del bordado) | Mensaje (lógica) | mensaje | src/lib/bordado/quitar-tela.ts:397 | Bordado (técnica) | se queda |
| Es obligatorio presentar este comprobante para la entrega del pedido. | Mensaje (lógica) | mensaje | src/lib/calculo.ts:378 | Pedido (panel) | se queda |
| Bordado dry action | Mensaje (lógica) | mensaje:tipo | src/lib/calculo.ts:392 | Bordado (técnica) | se queda |
| logotipo pendiente de subir | Mensaje (lógica) | mensaje | src/lib/calculo.ts:581 | Logotipo | se queda |
| Parte de atrás | Mensaje (lógica) | mensaje:zona | src/lib/calibracion-de-dibujo.ts:117 | Atrás | se queda |
| Atrás del cuello | Mensaje (lógica) | mensaje:zona | src/lib/calibracion-de-dibujo.ts:327 | Atrás | se queda |
| Pierna izquierda atrás | Mensaje (lógica) | mensaje:zona | src/lib/calibracion-de-dibujo.ts:342 | Atrás | se queda |
| Atrás del cuello | Mensaje (lógica) | mensaje:zona | src/lib/calibracion-de-dibujo.ts:365 | Atrás | se queda |
| Atrás del cuello | Mensaje (lógica) | mensaje:zona | src/lib/calibracion-de-dibujo.ts:441 | Atrás | se queda |
| Atrás del cuello | Mensaje (lógica) | mensaje:zona | src/lib/calibracion-de-dibujo.ts:512 | Atrás | se queda |
| Atrás del cuello | Mensaje (lógica) | mensaje:zona | src/lib/calibracion-de-dibujo.ts:593 | Atrás | se queda |
| Atrás del cuello | Mensaje (lógica) | mensaje:zona | src/lib/calibracion-de-dibujo.ts:691 | Atrás | se queda |
| Atrás del cuello | Mensaje (lógica) | mensaje:zona | src/lib/calibracion-de-dibujo.ts:775 | Atrás | se queda |
| Atrás del cuello | Mensaje (lógica) | mensaje:cuelloAtras | src/lib/calibracion-por-modelo.ts:80 | Atrás | se queda |
| Falta capturar a quién se le levanta el pedido. | Mensaje (lógica) | mensaje | src/lib/cierre.ts:155 | Pedido (panel) | se queda |
| El pedido está vacío. | Mensaje (lógica) | mensaje | src/lib/cierre.ts:203 | Pedido (panel) | se queda |
| Hay existencia para todo el pedido. | Mensaje (lógica) | mensaje | src/lib/cierre.ts:222 | Pedido (panel) | se queda |
| logotipo nuevo | Mensaje (lógica) | mensaje | src/lib/cierre.ts:241 | Logotipo | se queda |
| logotipos nuevos | Mensaje (lógica) | mensaje | src/lib/cierre.ts:241 | Logotipo | se queda |
| Dónde va el logotipo | Mensaje (lógica) | mensaje:titulo | src/lib/cierre.ts:252 | Logotipo | se queda |
| Sin fecha. Consulta la carga de bordado y acuérdala en voz alta. | Mensaje (lógica) | mensaje | src/lib/cierre.ts:284 | Bordado (técnica) | se queda |
| Bordado posible | Mensaje (lógica) | mensaje:titulo | src/lib/cierre.ts:310 | Bordado (técnica) | se queda |
| {…} Quita el bordado de esa prenda o cámbiala. | Mensaje (lógica) | mensaje | src/lib/cierre.ts:314 | Bordado (técnica) | se queda |
| Firma del bordado | Mensaje (lógica) | mensaje:titulo | src/lib/cierre.ts:351 | Bordado (técnica) | se queda |
| Hay tallas sin existencia en tienda ni en almacén: este pedido se guarda como cotización. | Mensaje (lógica) | mensaje | src/lib/cierre.ts:415 | Pedido (panel) | se queda |
| Falta decir quién atiende: el ERP rechaza un pedido sin vendedor. | Mensaje (lógica) | mensaje | src/lib/cierre.ts:428 | Pedido (panel) | se queda |
| Cambió un logotipo o su tela después de confirmar: confírmala otra vez en «Telas de muestra». | Mensaje (lógica) | mensaje | src/lib/cierre.ts:434 | Logotipo | se queda |
| Hay un bordado sin generar: el cliente todavía no lo ha visto. | Mensaje (lógica) | mensaje | src/lib/cierre.ts:440 | Bordado (técnica) | se queda |
| El pedido está vacío. | Mensaje (lógica) | mensaje | src/lib/cierre.ts:501 | Pedido (panel) | se queda |
| Falta la firma de aprobación del bordado. | Mensaje (lógica) | mensaje | src/lib/cierre.ts:507 | Bordado (técnica) | se queda |
| Falta la línea de digitalización de algún logotipo. | Mensaje (lógica) | mensaje | src/lib/cierre.ts:527 | Logotipo | se queda |
| Hay bordado pedido en una prenda que no lo acepta. | Mensaje (lógica) | mensaje | src/lib/cierre.ts:558 | Pedido (panel), Bordado (técnica) | se queda |
| El bordado 3D no llega al mínimo de piezas. | Mensaje (lógica) | mensaje | src/lib/cierre.ts:560 | Bordado (técnica) | se queda |
| Hay un logotipo cuya variante no está cotizada. | Mensaje (lógica) | mensaje | src/lib/cierre.ts:565 | Logotipo | se queda |
| Hay una prenda o un bordado con una lista de precios que este cliente no tiene habilitada o en la que el bordado no tien | Mensaje (lógica) | mensaje | src/lib/cierre.ts:587 | Bordado (técnica) | se queda |
| Hay una prenda sin piezas en el pedido. | Mensaje (lógica) | mensaje | src/lib/cierre.ts:592 | Pedido (panel) | se queda |
| El apartado no puede exceder el monto total del pedido. | Mensaje (lógica) | mensaje | src/lib/cierre.ts:631 | Pedido (panel) | se queda |
| En este tipo de logotipo el tamaño no sale de la medida: se elige. | Mensaje (lógica) | mensaje:aviso | src/lib/clasificacion-de-medida.ts:92 | Logotipo | se queda |
| {…} × {…} cm no entra en ningún tamaño del ERP para este tipo de logotipo. Ajusta la medida. | Mensaje (lógica) | mensaje | src/lib/clasificacion-de-medida.ts:103 | Logotipo | se queda |
| tela por confirmar | Mensaje (lógica) | mensaje | src/lib/clasificacion-de-prenda.ts:133 | Procedencia | se queda |
| Tela por confirmar | Mensaje (lógica) | mensaje | src/lib/clasificacion-de-prenda.ts:138 | Procedencia | se queda |
| Falta decir si el bordado va en relieve 3D. | Mensaje (lógica) | mensaje | src/lib/clave-tamano.ts:237 | Bordado (técnica) | se queda |
| Logo, pecho, espalda | Mensaje (lógica) | mensaje:"logo-pecho-espalda" | src/lib/clave-tamano.ts:268 | Logotipo | lista blanca: nombre de la clase de tamaño en el catálogo del ERP (pvcatborimp) |
| Sin ancho y alto capturados no se puede saber si es razón social de bata o logo de pecho o espalda. | Mensaje (lógica) | mensaje:mensaje | src/lib/clave-tamano.ts:356 | Logotipo | lista blanca: nombre de la clase de tamaño en el catálogo del ERP (pvcatborimp) |
| {…} no cabe en ninguna de las dos opciones del Mediano (23 × 4 cm en Razón Social, 20 × 20 cm en Logo, pecho, espalda).  | Mensaje (lógica) | mensaje:mensaje | src/lib/clave-tamano.ts:373 | Logotipo | lista blanca: nombre de la clase de tamaño en el catálogo del ERP (pvcatborimp) |
| Con {…} caben las dos. Hay que preguntar si es la razón social de una bata o un logo de pecho o espalda. | Mensaje (lógica) | mensaje:mensaje | src/lib/clave-tamano.ts:399 | Logotipo | lista blanca: nombre de la clase de tamaño en el catálogo del ERP (pvcatborimp) |
| El T-SQL NO trae regla de desempate: cuando quedan varias claves, el ERP abre un popup y una persona elige. No hay crite | Mensaje (lógica) | mensaje:que | src/lib/clave-tamano.ts:462 | Logotipo | se queda |
| El procedimiento exige `activo = 'S'` en pvcatborimp. El derivado `tamanos-logotipos-precios.json` no trae esa columna,  | Mensaje (lógica) | mensaje:que | src/lib/clave-tamano.ts:466 | Logotipo | se queda |
| Bordado, Bordado con Aplicación y Bordado dry action comparten la letra 'B' y por tanto las mismas claves y los mismos p | Mensaje (lógica) | mensaje:que | src/lib/clave-tamano.ts:486 | Bordado (técnica) | se queda |
| Para dar de alta al cliente falta {…}. Sin eso el cliente no entra al sistema, y el pedido que estás levantando se queda | Mensaje (lógica) | mensaje | src/lib/cliente-alta.ts:118 | Pedido (panel) | se queda |
| : precio del ERP pendiente de confirmar; el servidor no puede cobrarlo y el pedido no se levanta con este renglón | Mensaje (lógica) | mensaje | src/lib/comprar-otra-vez.ts:154 | Pedido (panel) | se queda |
| texto bordado en {…}: el pedido no trae el texto; captúralo | Mensaje (lógica) | mensaje:motivo | src/lib/comprar-otra-vez.ts:250 | Pedido (panel), Bordado (técnica) | se queda |
| {…}: era de nombre y el pedido no trae el texto; captúralo | Mensaje (lógica) | mensaje:motivo | src/lib/comprar-otra-vez.ts:282 | Pedido (panel) | se queda |
| trae textos sin logotipo de nombre: vuelve a capturarlos | Mensaje (lógica) | mensaje:motivo | src/lib/comprar-otra-vez.ts:301 | Logotipo | se queda |
| las observaciones del pedido y de cada logotipo no vienen en la consulta del ERP: si hacían falta, escríbelas otra vez | Mensaje (lógica) | mensaje:motivo | src/lib/comprar-otra-vez.ts:488 | Pedido (panel), Logotipo | se queda |
| El sistema todavía no lee las letras del logotipo: compáralas a ojo con el original antes de confirmar. | Mensaje (lógica) | mensaje | src/lib/compuerta-fidelidad.ts:57 | Logotipo | se queda |
| El vector perdió parte del logotipo: el color que peor coincide traslapa {…} % (se exige {…} %) y la forma se parece {…} | Mensaje (lógica) | mensaje | src/lib/compuerta-fidelidad.ts:632 | Logotipo | se queda |
| El vector cambió la forma del logotipo: {…}. No se ofrece; se usa la versión anterior. | Mensaje (lógica) | mensaje | src/lib/compuerta-fidelidad.ts:668 | Logotipo | se queda |
| El vector no tiene tinta: no encontramos un logotipo en la foto. | Mensaje (lógica) | mensaje | src/lib/compuerta-fidelidad.ts:737 | Logotipo | se queda |
| El vector es un rectángulo liso de un color que llena todo el recorte: no encontramos un logotipo en la foto. | Mensaje (lógica) | mensaje | src/lib/compuerta-fidelidad.ts:739 | Logotipo | se queda |
| El logotipo se sale del aro de {…} cm: a {…} × {…} cm y en esta | Mensaje (lógica) | mensaje | src/lib/corte-en-el-aro.ts:191 | Logotipo | se queda |
| No hay banderas de Envío Directo $99: ese pedido se liquida al 100 % y aquí no se sabe cuándo aplica. | Mensaje (lógica) | mensaje | src/lib/cotizacion-vida.ts:96 | Pedido (panel) | se queda |
| Falta decir con qué técnica va el logotipo de {…}. | Mensaje (lógica) | mensaje | src/lib/cotizacion-vida.ts:152 | Logotipo | se queda |
| Hay un logotipo sin precio: {…} | Mensaje (lógica) | mensaje | src/lib/cotizacion-vida.ts:183 | Logotipo | se queda |
| Hay {…} logotipos sin precio. Revisa los bordados e impresiones antes de guardar. | Mensaje (lógica) | mensaje | src/lib/cotizacion-vida.ts:184 | Logotipo, Bordado (técnica) | se queda |
| Antes de pasar a pedido hay que guardar la cotización, y todavía no se puede guardar. | Mensaje (lógica) | mensaje | src/lib/cotizacion-vida.ts:223 | Pedido (panel) | se queda |
| Este pedido salió de una cotización: el prospecto queda fijo para que las dos cuadren. | Mensaje (lógica) | mensaje | src/lib/cotizacion-vida.ts:351 | Pedido (panel) | se queda |
| El pedido ya salió de captura: no se le cambia a quién va. | Mensaje (lógica) | mensaje | src/lib/cotizacion-vida.ts:353 | Pedido (panel) | se queda |
| El apartado no puede pasar del total del pedido. | Mensaje (lógica) | mensaje:que | src/lib/cotizacion-vida.ts:429 | Pedido (panel) | se queda |
| {…} es un prospecto. Para levantar el pedido hay que darlo de alta como cliente. | Mensaje (lógica) | mensaje | src/lib/cotizacion.ts:87 | Pedido (panel), Momentos (Armar · Cerrar) | se queda |
| El pedido siempre va a nombre de un cliente. | Mensaje (lógica) | mensaje | src/lib/cotizacion.ts:88 | Pedido (panel) | se queda |
| El pedido no se levanta sin anticipo; la cotización sí. | Mensaje (lógica) | mensaje:que | src/lib/cotizacion.ts:96 | Pedido (panel) | se queda |
| Ya hay {…} logotipos esperando en la sucursal. | Mensaje (lógica) | mensaje | src/lib/destino-de-subida.ts:322 | Logotipo | se queda |
| Enviamos tu logotipo a la tablet | Mensaje (lógica) | mensaje | src/lib/destino-de-subida.ts:422 | Logotipo | se queda |
| Enviamos {…} logotipos a la tablet | Mensaje (lógica) | mensaje | src/lib/destino-de-subida.ts:422 | Logotipo | se queda |
| PENDIENTE DE SUBIR LOGOTIPO | Mensaje (lógica) | mensaje | src/lib/digitalizacion-suelta.ts:27 | Logotipo | se queda |
| La digitalización «con logotipo» todavía no tiene logotipo. | Mensaje (lógica) | mensaje | src/lib/digitalizacion-suelta.ts:88 | Logotipo | se queda |
| {…}. Logotipo pendiente de subir | Mensaje (lógica) | mensaje | src/lib/digitalizacion.ts:309 | Logotipo | se queda |
| Este pedido lleva arte nuevo del cliente y le falta la línea de digitalización de: {…}. | Mensaje (lógica) | mensaje | src/lib/digitalizacion.ts:385 | Pedido (panel) | se queda |
| Sin esa línea el pedido no recibe seguimiento y nadie se entera: no se puede cerrar así. | Mensaje (lógica) | mensaje | src/lib/digitalizacion.ts:386 | Pedido (panel), Momentos (Armar · Cerrar) | se queda |
| La lista del bordado {…} no sirve para este cliente: elige otra en «Lista del bordado». | Mensaje (lógica) | mensaje | src/lib/edicion-pedido.ts:238 | Bordado (técnica) | se queda |
| El bordado no se puede cobrar en {…}: elige la «Lista del bordado». | Mensaje (lógica) | mensaje | src/lib/edicion-pedido.ts:239 | Bordado (técnica) | se queda |
| Logotipo preparado, sin vectorizar | Mensaje (lógica) | mensaje:"logotipo-paso-2" | src/lib/eleccion-del-arte.ts:89 | Logotipo | se queda |
| El arte NO es un vector aprobado: se rechazó el vector ({…}) y viaja el logotipo como quedó preparado (sin fondo). Diseñ | Mensaje (lógica) | mensaje | src/lib/eleccion-del-arte.ts:105 | Logotipo | se queda |
| El arte llegó con poca resolución para este tamaño ({…} px por cm; se recomiendan al menos {…}): se agrandó igual, pero  | Mensaje (lógica) | mensaje | src/lib/encajar.ts:170 | Bordado (técnica) | se queda |
| El contorno tiene {…} punto{…}: hacen falta al menos 3 para cerrar una figura que se pueda encajar. | Mensaje (lógica) | mensaje | src/lib/encajar.ts:261 | Momentos (Armar · Cerrar) | se queda |
| Hace falta un aro o un área para poder encajar el logotipo, y no llegó ninguno de los dos. | Mensaje (lógica) | mensaje | src/lib/encajar.ts:279 | Logotipo | se queda |
| Ni el aro más grande que se conoce ({…} cm) alcanza: hay que achicar el arte antes de subirlo, o bordarlo en varias piez | Mensaje (lógica) | mensaje | src/lib/encajar.ts:342 | Bordado (técnica) | se queda |
| El logotipo no cabe en {…} sin quedar por debajo de {…} cm, que es la medida mínima legible en bordado: al {…} % quedarí | Mensaje (lógica) | mensaje | src/lib/encajar.ts:346 | Logotipo, Bordado (técnica) | se queda |
| El logotipo no cabe en {…} sin quedar por debajo de {…} cm, que es la medida mínima legible: al {…} % quedaría en {…} ×  | Mensaje (lógica) | mensaje | src/lib/encajar.ts:456 | Logotipo | se queda |
| NT_PEDIDO_URL y NT_PEDIDO_TOKEN | Mensaje (lógica) | mensaje:ntPedido | src/lib/entorno-servidor.ts:217 | Pedido (panel) | se queda |
| Si es una foto, mándala por WhatsApp (la reduce sola) o haz una captura de pantalla del logotipo. | Mensaje (lógica) | mensaje | src/lib/entrada-de-imagen.ts:208 | Logotipo | se queda |
| Haz una captura de pantalla del logotipo y súbela. | Mensaje (lógica) | mensaje | src/lib/entrada-de-imagen.ts:695 | Logotipo | se queda |
| Todavía no sale nada de este pedido. | Mensaje (lógica) | mensaje | src/lib/entrega-parcial.ts:163 | Pedido (panel) | se queda |
| Ya hay {…} registros de {…} en este pedido y el sistema no tiene | Mensaje (lógica) | mensaje | src/lib/entrega-parcial.ts:254 | Pedido (panel) | se queda |
| dónde anotar el siguiente. Junta lo que falte en una sola salida, o cierra este pedido | Mensaje (lógica) | mensaje | src/lib/entrega-parcial.ts:255 | Pedido (panel) | se queda |
| Este es el último registro de {…} que cabe en el pedido (van {…} de | Mensaje (lógica) | mensaje | src/lib/entrega-parcial.ts:266 | Pedido (panel) | se queda |
| Todavía no hay ninguna entrega de este pedido, así que no hay firma que mostrar. | Mensaje (lógica) | mensaje | src/lib/entrega-parcial.ts:405 | Pedido (panel) | se queda |
| el pedido no tiene prendas | Mensaje (lógica) | mensaje | src/lib/entrega/en-vivo.ts:241 | Pedido (panel) | se queda |
| Super Fast necesita al menos una prenda con bordado o impresión (ValidaSuperFast, EditorPedido.cs:3163): se calculó como | Mensaje (lógica) | mensaje | src/lib/entrega/en-vivo.ts:415 | Bordado (técnica), Pedido Fast | se queda |
| El ERP no contestó el calendario Super Fast. Revisa el rayito del NT y captura aquí su fecha. | Mensaje (lógica) | mensaje | src/lib/entrega/en-vivo.ts:515 | Pedido Fast | se queda |
| El calendario Super Fast no tiene cupo para {…} bordado(s) y {…} impresión(es) en los días cargados en el ERP. Ofrece la | Mensaje (lógica) | mensaje | src/lib/entrega/en-vivo.ts:540 | Bordado (técnica), Pedido Fast | se queda |
| Primer día del rayito (Spu_SuperFastInfo) con cupo para {…} bordado(s) y {…} impresión(es){…}. | Mensaje (lógica) | mensaje:procedimiento | src/lib/entrega/en-vivo.ts:558 | Bordado (técnica) | se queda |
| Bordado dry action | Mensaje (lógica) | mensaje | src/lib/erp/codigo-digit.ts:40 | Bordado (técnica) | se queda |
| «{…}» no es una clave de logotipo. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/contorno-del-original.ts:53 | Logotipo | se queda |
| justo donde se va a cortar. Si la prenda se corta, ese bordado se pierde o queda partido. | Mensaje (lógica) | mensaje | src/lib/erp/corte-de-manga.ts:356 | Bordado (técnica) | se queda |
| Un bordado queda | Mensaje (lógica) | mensaje | src/lib/erp/corte-de-manga.ts:368 | Bordado (técnica) | se queda |
| {…} bordados quedan | Mensaje (lógica) | mensaje | src/lib/erp/corte-de-manga.ts:368 | Bordado (técnica) | se queda |
| Muévelos a otra posición o quita el corte antes de cerrar el pedido. | Mensaje (lógica) | mensaje | src/lib/erp/corte-de-manga.ts:376 | Pedido (panel), Momentos (Armar · Cerrar) | se queda |
| Este logotipo no es fotobotón; no se cobra con esa digitalización. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/digitalizacion-del-nt.ts:52 | Logotipo | se queda |
| Es un logotipo duplicado: entra en la digitalización preferencial. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/digitalizacion-del-nt.ts:58 | Logotipo | se queda |
| Sólo los logotipos duplicados de otro entran en la digitalización preferencial. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/digitalizacion-del-nt.ts:63 | Logotipo | se queda |
| Este logotipo no es de gorra 3D; no va en el cobro de 3D. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/digitalizacion-del-nt.ts:68 | Logotipo | se queda |
| Un logotipo de gorra 3D no va en la digitalización normal: lleva la de 3D. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/digitalizacion-del-nt.ts:73 | Logotipo | se queda |
| No sabemos si este logotipo ya se cobró: el catálogo no trajo su tipo ni su estado de cobro. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/digitalizacion-del-nt.ts:112 | Logotipo | se queda |
| No es un logotipo nuevo (recodificación o modificación): no se cobra digitalización. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/digitalizacion-del-nt.ts:123 | Logotipo | se queda |
| Su digitalización ya se cobró en otro pedido. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/digitalizacion-del-nt.ts:126 | Pedido (panel) | se queda |
| Es un logotipo nuevo y su digitalización todavía no se cobra: va en este pedido. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/digitalizacion-del-nt.ts:129 | Pedido (panel), Logotipo | se queda |
| <Item logo="{…}" /> | Mensaje (lógica) | mensaje | src/lib/erp/digitalizacion-xml.ts:32 | Logotipo | lista blanca: XML del NT (<Item logo=…/>) |
| {…}: {…} logo(s) contra {…} digitalización(es) DIGIT% ({…}) | Mensaje (lógica) | mensaje | src/lib/erp/digitalizacion-xml.ts:50 | Logotipo | lista blanca: XML del NT (<Item logo=…/>) |
| Sólo hay {…} en existencia; lo demás se trabaja sobre pedido. | Mensaje (lógica) | mensaje | src/lib/erp/estado-de-talla.ts:241 | Pedido (panel) | se queda |
| La simulación del envío de este pedido al punto de venta (NT). Nada de esto se escribió en el ERP: es lo que se mandaría | Mensaje (lógica) | mensaje:"qué es" | src/lib/erp/explicacion-del-plan.ts:37 | Pedido (panel) | se queda |
| 3. Si «envio.listoParaEnviar» es false, el pedido NO se puede mandar todavía; «envio.pendientes» dice qué falta y «envio | Mensaje (lógica) | mensaje | src/lib/erp/explicacion-del-plan.ts:41 | Pedido (panel) | se queda |
| Sucursal/cuenta del NT donde se escribiría el pedido (hoy fija: PRUEBAS). | Mensaje (lógica) | mensaje:sucursal | src/lib/erp/explicacion-del-plan.ts:53 | Pedido (panel) | se queda |
| El envío oficial: el JSON de Usp_InsPedidoPv, sus pendientes y las imágenes de logotipo. | Mensaje (lógica) | mensaje:envio | src/lib/erp/explicacion-del-plan.ts:55 | Logotipo | se queda |
| El envío oficial al NT (Diego, 2026-10-08): todo el pedido en UN JSON al SP Usp_InsPedidoPv. Si falla cualquier parte, e | Mensaje (lógica) | mensaje:"qué es" | src/lib/erp/explicacion-del-plan.ts:67 | Pedido (panel) | se queda |
| 2. Si «listoParaEnviar» es true, el comprobante lo manda al bridge (POST /erp/pedido-pv). El bridge vuelve a revisar los | Mensaje (lógica) | mensaje | src/lib/erp/explicacion-del-plan.ts:70 | Pedido (panel) | se queda |
| 3. El bridge ejecuta Usp_InsPedidoPv con «json». El SP da de alta los logotipos nuevos, escribe el pedido y regresa el f | Mensaje (lógica) | mensaje | src/lib/erp/explicacion-del-plan.ts:71 | Pedido (panel), Logotipo | se queda |
| Un elemento por logotipo nuevo: qué JPG (350 px, fondo blanco) se sube al ERP después del SP, con qué nombre y a qué ser | Mensaje (lógica) | mensaje:imagenes | src/lib/erp/explicacion-del-plan.ts:88 | Logotipo, Bordado (técnica) | se queda |
| Los datos comunes del envío. El SP los lee UNA vez y valen para todos los logotipos nuevos y para el pedido. | Mensaje (lógica) | mensaje:"qué es" | src/lib/erp/explicacion-del-plan.ts:97 | Pedido (panel), Logotipo | se queda |
| Vendedor del pedido. Hoy fijo: JBARRIOS. | Mensaje (lógica) | mensaje:agente | src/lib/erp/explicacion-del-plan.ts:105 | Pedido (panel) | se queda |
| Los logotipos NUEVOS del pedido (arte que trajo el cliente). Uno por arte distinto: el mismo arte, tamaño y técnica en v | Mensaje (lógica) | mensaje:"qué es" | src/lib/erp/explicacion-del-plan.ts:111 | Pedido (panel), Logotipo | lista blanca: explicación técnica del plan al NT; usa los nombres de campos del ERP |
| Siempre; arreglo vacío [] si el pedido no trae logotipos nuevos. | Mensaje (lógica) | mensaje:"cuándo viaja" | src/lib/erp/explicacion-del-plan.ts:114 | Pedido (panel), Logotipo | se queda |
| Referencia TEMPORAL (máx. 10) que liga este logotipo con sus renglones en «pedidoLogos» y «pedidoDigit». El SP la cambia | Mensaje (lógica) | mensaje:refLogo | src/lib/erp/explicacion-del-plan.ts:117 | Logotipo | se queda |
| Descripción del logotipo que capturó la colaboradora (máx. 60). | Mensaje (lógica) | mensaje:descripcion | src/lib/erp/explicacion-del-plan.ts:118 | Logotipo | se queda |
| Tela de muestra elegida para el logotipo (máx. 16). | Mensaje (lógica) | mensaje:cveTipoTela | src/lib/erp/explicacion-del-plan.ts:125 | Logotipo | se queda |
| Técnica del logotipo (p. ej. bordado), tal como la nombra el ERP. | Mensaje (lógica) | mensaje:tipoLogo | src/lib/erp/explicacion-del-plan.ts:127 | Logotipo, Bordado (técnica) | se queda |
| Quién autoriza el logotipo → pvlogoautorizacion: «celular» (texto, sólo dígitos; «0» si no hay) y «correo» (vacío si no  | Mensaje (lógica) | mensaje:autorizacion | src/lib/erp/explicacion-del-plan.ts:130 | Logotipo | se queda |
| Nota del logotipo → pvlogoobserv. El SP la guarda como «--#-- <observacion> CAPTURADO: PVIA ». | Mensaje (lógica) | mensaje:observacion | src/lib/erp/explicacion-del-plan.ts:134 | Logotipo | se queda |
| El recorte del logotipo → pvuPuntContornoImgLogo (spu_pvuPuntContornoImgLogo_Ins): de 3 a 50 segmentos cerrados (recorte | Mensaje (lógica) | mensaje:contorno | src/lib/erp/explicacion-del-plan.ts:138 | Logotipo | se queda |
| El encabezado del pedido: montos, condiciones y entrega. | Mensaje (lógica) | mensaje:"qué es" | src/lib/erp/explicacion-del-plan.ts:142 | Pedido (panel) | se queda |
| «S» si el pedido es todo manga corta o algún renglón lleva manga corta; si no, «N». | Mensaje (lógica) | mensaje:mc | src/lib/erp/explicacion-del-plan.ts:146 | Pedido (panel) | se queda |
| Tipo de pedido, no una dirección: BO = con logotipo, BC = logotipo y cinta, DE = sin logotipo, EC = sin logotipo con cin | Mensaje (lógica) | mensaje:idDireccion | src/lib/erp/explicacion-del-plan.ts:152 | Pedido (panel), Logotipo | se queda |
| Lista de precios de las prendas en el ERP (la del bordado no decide aquí). | Mensaje (lógica) | mensaje:cveLp | src/lib/erp/explicacion-del-plan.ts:153 | Bordado (técnica) | se queda |
| Fecha de entrega, AAAAMMDD. Si viene null, `npm run pedido:enviar` pone la de --fechaent o hoy + 2 días. | Mensaje (lógica) | mensaje:fechaEnt | src/lib/erp/explicacion-del-plan.ts:157 | Pedido (panel) | se queda |
| «S» = pedido SuperFast (pvpedidos.paquete). Sólo marca: no cambia precios. | Mensaje (lógica) | mensaje:superFast | src/lib/erp/explicacion-del-plan.ts:160 | Pedido (panel), Pedido Fast | se queda |
| Las prendas del pedido, un renglón por modelo + talla. También van aquí los cargos que el NT cobra como artículo (p. ej. | Mensaje (lógica) | mensaje:"qué es" | src/lib/erp/explicacion-del-plan.ts:165 | Pedido (panel) | se queda |
| Cada bordado (logotipo o texto) que se cobra, ligado a la partida de la prenda que lo lleva. | Mensaje (lógica) | mensaje:"qué es" | src/lib/erp/explicacion-del-plan.ts:186 | Logotipo, Bordado (técnica) | se queda |
| Siempre; arreglo vacío [] si el pedido no lleva bordados. | Mensaje (lógica) | mensaje:"cuándo viaja" | src/lib/erp/explicacion-del-plan.ts:188 | Pedido (panel), Bordado (técnica) | se queda |
| SKU de la prenda que lleva el bordado. | Mensaje (lógica) | mensaje:clave | src/lib/erp/explicacion-del-plan.ts:190 | Bordado (técnica) | se queda |
| Piezas bordadas. | Mensaje (lógica) | mensaje:cantidad | src/lib/erp/explicacion-del-plan.ts:191 | Bordado (técnica) | se queda |
| Lista de precios con la que se cobra el bordado. | Mensaje (lógica) | mensaje:cveLp | src/lib/erp/explicacion-del-plan.ts:192 | Bordado (técnica) | se queda |
| Precio unitario del bordado sin IVA. | Mensaje (lógica) | mensaje:precioU | src/lib/erp/explicacion-del-plan.ts:193 | Bordado (técnica) | se queda |
| Si el logotipo es NUEVO: su «refLogo» de «logotipos». Si no, null. | Mensaje (lógica) | mensaje:refLogo | src/lib/erp/explicacion-del-plan.ts:196 | Logotipo | se queda |
| Si el logotipo YA EXISTE en el NT: su clave. Si es nuevo: null. En un texto bordado: la misma clave que «cveLogotipo» (L | Mensaje (lógica) | mensaje:logo | src/lib/erp/explicacion-del-plan.ts:197 | Logotipo, Bordado (técnica) | se queda |
| Sublínea de la posición: dice la técnica (p. ej. 03 bordado, 05 impreso, 09 vinil). | Mensaje (lógica) | mensaje:cveSublinea | src/lib/erp/explicacion-del-plan.ts:201 | Bordado (técnica) | se queda |
| Clave del TAMAÑO del bordado (LG00xx), que es lo que se cobra. En texto: LG006A = un renglón, LG007A = dos. | Mensaje (lógica) | mensaje:cveLogotipo | src/lib/erp/explicacion-del-plan.ts:203 | Bordado (técnica) | se queda |
| La partida de la prenda en «pedidoPartidas» que lleva este bordado. | Mensaje (lógica) | mensaje:num_part | src/lib/erp/explicacion-del-plan.ts:205 | Bordado (técnica) | se queda |
| Sucursal dueña del «logo» que se recodifica (p. ej. REYNOSA). Vacío si no se recodifica. | Mensaje (lógica) | mensaje:sucursalLogo | src/lib/erp/explicacion-del-plan.ts:209 | Logotipo | lista blanca: explicación técnica del plan al NT; usa los nombres de campos del ERP |
| Sólo en texto bordado: qué renglones de «pedidoNombres» cobra («1», «12», «23»…). Vacío en un logotipo. | Mensaje (lógica) | mensaje:ruta | src/lib/erp/explicacion-del-plan.ts:210 | Logotipo, Bordado (técnica) | se queda |
| Las observaciones del pedido y el domicilio de entrega. | Mensaje (lógica) | mensaje:"qué es" | src/lib/erp/explicacion-del-plan.ts:216 | Pedido (panel) | se queda |
| Notas del pedido para el taller (incluye la posición de cada nota). | Mensaje (lógica) | mensaje:observaciones | src/lib/erp/explicacion-del-plan.ts:221 | Pedido (panel) | se queda |
| Los textos bordados (nombre, departamento y un tercer renglón), uno por texto DISTINTO: el mismo nombre en varias tallas | Mensaje (lógica) | mensaje:"qué es" | src/lib/erp/explicacion-del-plan.ts:242 | Bordado (técnica) | se queda |
| La liga entre el cargo de digitalización y el logotipo que se digitaliza. | Mensaje (lógica) | mensaje:"qué es" | src/lib/erp/explicacion-del-plan.ts:272 | Logotipo | se queda |
| Si el logotipo es NUEVO: su «refLogo»; el SP guarda la clave real. | Mensaje (lógica) | mensaje:refLogo | src/lib/erp/explicacion-del-plan.ts:278 | Logotipo | se queda |
| Si el logotipo ya existe: su clave (si se recodificó, el SP guarda la nueva). | Mensaje (lógica) | mensaje:logo | src/lib/erp/explicacion-del-plan.ts:279 | Logotipo | se queda |
| 1. «logotipos»: da de alta cada logotipo nuevo con su clave real, sus hilos, su autorización, su observación y sus posic | Mensaje (lógica) | mensaje | src/lib/erp/explicacion-del-plan.ts:291 | Logotipo | se queda |
| 2. «pedidoLogos» con recodificar = 1: recodifica a la sucursal del pedido cada logotipo de otra sucursal. | Mensaje (lógica) | mensaje | src/lib/erp/explicacion-del-plan.ts:292 | Pedido (panel), Logotipo | se queda |
| 3. «pedidoEnc»: crea el pedido (pvpedidos) con el siguiente folio de la sucursal. | Mensaje (lógica) | mensaje | src/lib/erp/explicacion-del-plan.ts:293 | Pedido (panel) | se queda |
| 5. «pedidoLogos»: escribe los bordados (pvPedKitLog), ya con la clave real de cada logotipo. | Mensaje (lógica) | mensaje | src/lib/erp/explicacion-del-plan.ts:295 | Logotipo, Bordado (técnica) | se queda |
| 7. «pedidoNombres» y «pedidoNombresPartidas»: escribe los textos bordados y su liga a las partidas (pvpednombre, pvpedno | Mensaje (lógica) | mensaje | src/lib/erp/explicacion-del-plan.ts:297 | Bordado (técnica) | se queda |
| 8. «pedidoDigit»: liga la digitalización con su logotipo (pvpeddigit). | Mensaje (lógica) | mensaje | src/lib/erp/explicacion-del-plan.ts:298 | Logotipo | se queda |
| 9. Confirma todo (COMMIT) y regresa: serie y folio del pedido, las claves de los logotipos nuevos (refLogo → clave) y lo | Mensaje (lógica) | mensaje | src/lib/erp/explicacion-del-plan.ts:299 | Pedido (panel), Logotipo | se queda |
| Alta de la solicitud de un logotipo nuevo (Spu_SolLogInsertaNvoLog): descripción, tela, medida, técnica, posiciones y co | Mensaje (lógica) | mensaje:solicitud | src/lib/erp/explicacion-del-plan.ts:313 | Logotipo | se queda |
| Los colores de hilo del logotipo de arriba y su imagen (Spu_SolLogInsertaHilos). | Mensaje (lógica) | mensaje:hilos | src/lib/erp/explicacion-del-plan.ts:314 | Logotipo | se queda |
| Solicitud de recodificación de un logotipo de otra sucursal para usarlo en esta (Spu_SolLogGeneraRecodificacion). | Mensaje (lógica) | mensaje:recodificacion | src/lib/erp/explicacion-del-plan.ts:316 | Logotipo | se queda |
| El pedido completo como lo guarda el mostrador (spu_Pedidos_Ins_Upd). | Mensaje (lógica) | mensaje:pedido | src/lib/erp/explicacion-del-plan.ts:317 | Pedido (panel) | se queda |
| A qué logotipo pertenece el paso. | Mensaje (lógica) | mensaje:logotipo | src/lib/erp/explicacion-del-plan.ts:329 | Logotipo | se queda |
| y el NT solo copia bordados entre prendas de la misma familia. | Mensaje (lógica) | mensaje | src/lib/erp/familia.ts:281 | Bordado (técnica) | se queda |
| Captura el bordado a mano en la otra prenda, o pide a Sistemas la clase del modelo. | Mensaje (lógica) | mensaje:queHacer | src/lib/erp/familia.ts:283 | Bordado (técnica) | se queda |
| {…}. El NT solo copia bordados dentro de la misma familia. | Mensaje (lógica) | mensaje | src/lib/erp/familia.ts:294 | Bordado (técnica) | se queda |
| Copia el bordado entre prendas de la misma familia, o captúralo a mano. | Mensaje (lógica) | mensaje:queHacer | src/lib/erp/familia.ts:295 | Bordado (técnica) | se queda |
| {…} es edición México: ese modelo no acepta bordados. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/familia.ts:312 | Bordado (técnica) | se queda |
| Elige otro modelo si el cliente quiere el logotipo bordado. | Mensaje (lógica) | mensaje:queHacer | src/lib/erp/familia.ts:313 | Logotipo, Bordado (técnica) | se queda |
| {…} es de un tipo de prenda que solo admite un tipo de logotipo, | Mensaje (lógica) | mensaje | src/lib/erp/familia.ts:331 | Logotipo | se queda |
| uno de los bordados no es | Mensaje (lógica) | mensaje | src/lib/erp/familia.ts:332 | Bordado (técnica) | se queda |
| {…} de los bordados no son | Mensaje (lógica) | mensaje | src/lib/erp/familia.ts:332 | Bordado (técnica) | se queda |
| Aplica en esta prenda solo el logotipo que sí admite, o captúralo a mano. | Mensaje (lógica) | mensaje:queHacer | src/lib/erp/familia.ts:333 | Logotipo | se queda |
| es el bordado | Mensaje (lógica) | mensaje | src/lib/erp/familia.ts:344 | Bordado (técnica) | se queda |
| son los bordados | Mensaje (lógica) | mensaje | src/lib/erp/familia.ts:344 | Bordado (técnica) | se queda |
| Confirma con Bordados antes de prometer la copia. | Mensaje (lógica) | mensaje:queHacer | src/lib/erp/familia.ts:345 | Bordado (técnica) | se queda |
| El NT todavía no tiene cargadas las medidas de bordado de {…}. | Mensaje (lógica) | mensaje | src/lib/erp/familia.ts:362 | Bordado (técnica) | se queda |
| logotipo quede igual en esta prenda. | Mensaje (lógica) | mensaje | src/lib/erp/familia.ts:365 | Logotipo | se queda |
| Captura el bordado a mano y confirma la medida con Bordados antes de cerrar. | Mensaje (lógica) | mensaje:queHacer | src/lib/erp/familia.ts:366 | Bordado (técnica), Momentos (Armar · Cerrar) | se queda |
| Elige otra posición para esos logotipos, o consulta a Bordados. | Mensaje (lógica) | mensaje:queHacer | src/lib/erp/familia.ts:379 | Logotipo, Bordado (técnica) | se queda |
| 1 pedido | Mensaje (lógica) | mensaje | src/lib/erp/historial-de-logotipos.ts:128 | Pedido (panel) | se queda |
| LOGOTIPO AUTORIZADO: SI | Mensaje (lógica) | mensaje | src/lib/erp/hoja-rpt.ts:347 | Logotipo | se queda |
| LOGOTIPO AUTORIZADO: NO | Mensaje (lógica) | mensaje | src/lib/erp/hoja-rpt.ts:349 | Logotipo | se queda |
| el bordado no tiene precio en {…} en el ERP | Mensaje (lógica) | mensaje | src/lib/erp/listas-del-cliente.ts:172 | Bordado (técnica) | se queda |
| Está en la lista de logotipos que no se recodifican (LogosNoRecod). | Mensaje (lógica) | mensaje:motivo | src/lib/erp/logotipos-por-sucursal.ts:90 | Logotipo | se queda |
| Sin SuperFast o sin bordados, el NT no revisa este precio. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/marca-super-fast.ts:62 | Bordado (técnica), Pedido Fast | se queda |
| Marcado SuperFast, el sistema rechaza bordados cobrados al precio normal («Favor de actualizar SuperFast»). Falta el pre | Mensaje (lógica) | mensaje:motivo | src/lib/erp/marca-super-fast.ts:70 | Bordado (técnica), Pedido Fast | se queda |
| No tenemos el precio de lista de algún bordado: no se sabe si el sistema lo rechazará por SuperFast. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/marca-super-fast.ts:77 | Bordado (técnica), Pedido Fast | se queda |
| Ningún bordado va al precio normal de su lista. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/marca-super-fast.ts:79 | Bordado (técnica) | se queda |
| Pedido marcado SuperFast: el NT rechaza los bordados a precio normal (spu_Pedidos_Ins_Upd.sql:775-793) y el precio Super | Mensaje (lógica) | mensaje | src/lib/erp/marca-super-fast.ts:83 | Pedido (panel), Bordado (técnica), Pedido Fast | se queda |
| Spu_SolLogInsertaNvoLog.cs:12-36; contrato-logotipo-nt.md §2 | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:51 | Logotipo | se queda |
| AccionesLogotipos.cs:1969-2005; UscMarcarPuntos; limites-logo | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:67 | Logotipo | lista blanca: matriz de reglas leída del código del ERP (checkout, logo=… son del NT); no la ve el mostrador |
| contrato-logotipo-nt.md §2 | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:75 | Logotipo | se queda |
| Archivo del arte = {cve_sucursal}\{cve_logo}.jpg | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:106 | Logotipo | se queda |
| Logotipo.cs:24-27; LogotipoGridItem.cs:19-23 | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:107 | Logotipo | se queda |
| Orden de transacciones: alta (TRAN 1) antes del pedido (TRAN 2); cve_logo alimenta pvPedKitLog.logo | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:114 | Pedido (panel), Logotipo | lista blanca: matriz de reglas leída del código del ERP (checkout, logo=… son del NT); no la ve el mostrador |
| Catálogos de ribete y de vinil; hoy salen PENDIENTE en alta-nt/armar.ts. | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:139 | Momentos (Armar · Cerrar) | se queda |
| contrato-logotipo-nt.md §4 | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:144 | Logotipo | se queda |
| Unidad de cobro = la clave: una digitalización por logotipo + técnica + tamaño en el pedido | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:157 | Pedido (panel), Logotipo | se queda |
| Logotipo con arte nuevo sin digitalización no se levanta (validación dura de la plataforma) | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:165 | Logotipo | se queda |
| Sólo se cobra la digitalización de un logotipo nuevo (Tipo N), de la sucursal y no cobrado | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:207 | Logotipo | se queda |
| pDigitalizaciones al NT (<Digit><Item logo=…/>) | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:244 | Logotipo | lista blanca: matriz de reglas leída del código del ERP (checkout, logo=… son del NT); no la ve el mostrador |
| Saber si el NT exige la digitalización amarrada al logo; hoy pendiente en pedido-nt/armar.ts. | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:246 | Pedido (panel), Logotipo, Momentos (Armar · Cerrar) | lista blanca: matriz de reglas leída del código del ERP (checkout, logo=… son del NT); no la ve el mostrador |
| Aviso de logo existente sin imagen o con tamaño fuera de catálogo (IdTamano 0) | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:266 | Logotipo | lista blanca: matriz de reglas leída del código del ERP (checkout, logo=… son del NT); no la ve el mostrador |
| No se puede elegir un logotipo de otra sucursal | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:282 | Logotipo | se queda |
| Validaciones al aplicar: logo, posición, edición México, propiedad de cliente, tipo×prenda | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:290 | Logotipo | lista blanca: matriz de reglas leída del código del ERP (checkout, logo=… son del NT); no la ve el mostrador |
| Lista del bordado: DISTRIBUID con prendas dañadas, la del cliente, si no MENUDEO | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:306 | Bordado (técnica) | se queda |
| Ningún bordado sin precio al cerrar | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:314 | Bordado (técnica), Momentos (Armar · Cerrar) | se queda |
| XML pLogotipos con POS, Clave = cve_logo, Tamanio = LG00xx | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:322 | Logotipo | se queda |
| Texto bordado: cabe si (tamaño+espacios)/10 ≤ ancho (13 cm por omisión); letras de sólo inicial mayúscula | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:338 | Bordado (técnica) | se queda |
| Validación tipo de logo × tipo de prenda | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:354 | Logotipo | lista blanca: matriz de reglas leída del código del ERP (checkout, logo=… son del NT); no la ve el mostrador |
| La respuesta del SP por bridge; hoy `null` = no se preguntó (personalizacion-partida.ts). | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:356 | Personalizar logotipo | se queda |
| Precio del bordado por LG00xx × lista | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:360 | Bordado (técnica) | se queda |
| Exportación de precios de bordado (CATALOGO_PRECIOS_BORDADO está vacío, PENDIENTE). | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:362 | Bordado (técnica) | se queda |
| Estatus de autorización y AutCliente del logo existente | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:366 | Logotipo | lista blanca: matriz de reglas leída del código del ERP (checkout, logo=… son del NT); no la ve el mostrador |
| Ningún código leído los interpreta. (id_personalizado > 0 ya no es hueco: Diego confirmó el 2026-10-08 que es el texto/n | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:374 | Personalizar logotipo, Bordado (técnica) | se queda |
| SuperFast es del pedido: 'S' / 'N' a @pSuperFast | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:380 | Pedido (panel), Pedido Fast | se queda |
| Marcado SuperFast, el NT rechaza bordados al precio normal («Favor de actualizar SuperFast») | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:398 | Bordado (técnica), Pedido Fast | se queda |
| Prendas dañadas + SuperFast no se puede grabar | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:407 | Pedido Fast | se queda |
| Qué tumba el SuperFast: cintas, corte de manga, tamaño 0, propiedad de cliente (salvo EJERCITO/RENO/NORTE), topes BT/IT | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:415 | Pedido Fast | se queda |
| Precio SuperFast de bordados y digitalización | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:423 | Bordado (técnica), Pedido Fast | se queda |
| SELECT de pvPrecioSF. Por mandato NO se calcula: sin él, un pedido marcado con bordados lo rechaza el NT. | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:425 | Pedido (panel), Bordado (técnica) | se queda |
| Topes del día y sucursales que ofrecen SuperFast | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:429 | Pedido Fast | se queda |
| TOPES_DEL_DIA y SUCURSALES_CON_SUPER_FAST vacíos en super-fast.ts (PENDIENTE). | Mensaje (lógica) | mensaje | src/lib/erp/matriz-reglas-logotipos.ts:431 | Pedido Fast | se queda |
| Con este tamaño el logotipo ya no cabe en {…} (talla{…} {…}). Hazlo más chico o escoge otra posición. | Mensaje (lógica) | mensaje | src/lib/erp/medida-de-la-posicion.ts:142 | Logotipo | se queda |
| el renglón {…}.{…} se guardó sin el precio de sus bordados (registro anterior al 2026-10-06) | Mensaje (lógica) | mensaje | src/lib/erp/pedido-nt/armar.ts:331 | Bordado (técnica) | se queda |
| el logotipo «{…}» ({…}, {…}) no tiene clave en el NT: primero el alta del logotipo, luego el pedido | Mensaje (lógica) | mensaje | src/lib/erp/pedido-nt/armar.ts:383 | Pedido (panel), Logotipo | se queda |
| el servidor no guardó precio para el bordado en {…} | Mensaje (lógica) | mensaje | src/lib/erp/pedido-nt/armar.ts:472 | Bordado (técnica) | se queda |
| {…} es la clave que devolverá el alta del logotipo (primero el alta, luego el pedido) | Mensaje (lógica) | mensaje | src/lib/erp/pedido-nt/armar.ts:541 | Pedido (panel), Logotipo | se queda |
| Logotipos: {…}. | Mensaje (lógica) | mensaje | src/lib/erp/pedido-nt/armar.ts:656 | Logotipo | se queda |
| El NT no guarda un pedido con IVA en cero. | Mensaje (lógica) | mensaje:que | src/lib/erp/pedido-nt/contrato.ts:292 | Pedido (panel) | se queda |
| El NT no guarda un pedido sin clave de cliente. | Mensaje (lógica) | mensaje:que | src/lib/erp/pedido-nt/contrato.ts:301 | Pedido (panel) | se queda |
| El NT no guarda un pedido sin agente. | Mensaje (lógica) | mensaje:que | src/lib/erp/pedido-nt/contrato.ts:310 | Pedido (panel) | se queda |
| El logotipo «{…}» todavía no tiene clave en el NT: primero su alta, luego el pedido. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/pedido-nt/contrato.ts:328 | Pedido (panel), Logotipo | se queda |
| Endpoint de pedidos del NT no conectado: el pedido se armó y validó, pero no se mandó a ningún sistema. | Mensaje (lógica) | mensaje | src/lib/erp/pedido-nt/puerto.ts:64 | Pedido (panel) | se queda |
| Falta NT_PEDIDO_URL o NT_PEDIDO_TOKEN. | Mensaje (lógica) | mensaje:mensaje | src/lib/erp/pedido-nt/puerto.ts:101 | Pedido (panel) | se queda |
| Un pedido con datos pendientes no se manda: el NT los guardaría vacíos o mal. | Mensaje (lógica) | mensaje:mensaje | src/lib/erp/pedido-nt/puerto.ts:111 | Pedido (panel) | se queda |
| NT_PEDIDO_URL no es http(s). | Mensaje (lógica) | mensaje | src/lib/erp/pedido-nt/puerto.ts:203 | Pedido (panel) | se queda |
| «{…}» (${…}) no tiene artículo de servicio en el ERP (IV00101 sin SKU de Pedido Fast ni de recorte de manga, consultado  | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/armar.ts:147 | Pedido (panel), Pedido Fast, Procedencia | cambiado (antes «SKU de express … monto es de demostración») |
| el SP fallaría al escribir el pedido | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/armar.ts:587 | Pedido (panel) | se queda |
| el SP lo cortaría y podría ligarlo a otro logotipo | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/armar.ts:593 | Logotipo | se queda |
| el SP fallaría al escribir el pedido | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/armar.ts:595 | Pedido (panel) | se queda |
| el SP fallaría al escribir el pedido | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/armar.ts:600 | Pedido (panel) | se queda |
| Reintentar no lo arregla: los precios del pedido no coinciden con los del ERP. Avisa a Sistemas y enséñales esta lista;  | Mensaje (lógica) | mensaje:montos | src/lib/erp/pedido-pv/buzon.ts:201 | Pedido (panel), Momentos (Armar · Cerrar) | se queda |
| Reintentar no lo arregla: hay un bordado en una posición que el ERP no acepta para esa prenda. Avisa a Sistemas y enséña | Mensaje (lógica) | mensaje:posiciones | src/lib/erp/pedido-pv/buzon.ts:203 | Bordado (técnica) | se queda |
| Reintentar no lo arregla: el pedido salió incompleto hacia el punto de venta. Avisa a Sistemas y enséñales esta lista. | Mensaje (lógica) | mensaje:validacion | src/lib/erp/pedido-pv/buzon.ts:207 | Pedido (panel) | se queda |
| Reintentar no lo arregla: la sucursal del pedido no es la que acepta el punto de venta. Avisa a Sistemas. | Mensaje (lógica) | mensaje:sucursal | src/lib/erp/pedido-pv/buzon.ts:209 | Pedido (panel) | se queda |
| Sin conexión con el servidor. Revisa el internet de la tablet y toca Reintentar: no se duplica el pedido. | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/buzon.ts:234 | Pedido (panel) | se queda |
| Pedido enviado al punto de venta · esperando folio… | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/buzon.ts:241 | Pedido (panel) | se queda |
| El pedido quedó en cola: se enviará al punto de venta en cuanto el enlace con el ERP esté encendido. No hace falta volve | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/buzon.ts:246 | Pedido (panel) | se queda |
| Pedido enviado al punto de venta · esperando folio… | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/buzon.ts:247 | Pedido (panel) | se queda |
| Pedido {…} {…} en el punto de venta{…} | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/buzon.ts:251 | Pedido (panel) | se queda |
| Pedido enviado al punto de venta. | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/buzon.ts:252 | Pedido (panel) | se queda |
| El punto de venta no aceptó el pedido: {…} | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/buzon.ts:255 | Pedido (panel) | se queda |
| El punto de venta no aceptó el pedido. | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/buzon.ts:256 | Pedido (panel) | se queda |
| Sin condición de pago del cliente (RM00101.PYMTRMID): la ficha del ERP no la trajo. | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/encabezado.ts:80 | Hoja de la prenda | se queda |
| El pedido no tiene renglones de prenda. | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/encabezado.ts:101 | Pedido (panel) | se queda |
| Las prendas vienen en {…} listas ({…}) y el pedido no trae la lista del cliente para el encabezado. | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/encabezado.ts:105 | Pedido (panel) | se queda |
| Hay renglones guardados sin el precio de sus bordados (registro anterior al 2026-10-06): el subtotal no se puede cuadrar | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/encabezado.ts:149 | Bordado (técnica) | se queda |
| El subtotal del servidor ({…}) no es Σ prendas ({…}) + Σ bordados ({…}) + cargos ({…}). | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/encabezado.ts:154 | Bordado (técnica) | se queda |
| Sin descripción del logotipo: la escribe quien atiende. | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/logotipos.ts:179 | Logotipo | se queda |
| Sin técnica no hay tipo de logotipo. | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/logotipos.ts:201 | Logotipo | se queda |
| Sin contorno: el NT pedirá marcar los puntos a mano (UscPersonalizacion.cs:779). | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/logotipos.ts:296 | Personalizar logotipo | se queda |
| El alta es del cliente «{…}» y el pedido de «{…}»: el SP usa uno solo. | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/logotipos.ts:369 | Pedido (panel) | se queda |
| ref_logo «{…}» repetido: es la llave primaria de @mapLogos; el mismo logotipo va una sola vez. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/pedido-pv/logotipos.ts:379 | Logotipo | se queda |
| La posición {…} ({…}) está dada de baja en el ERP para {…}: elige otra en el estudio de bordado | Mensaje (lógica) | mensaje:motivo | src/lib/erp/pedido-pv/partidas.ts:195 | Bordado (técnica) | se queda |
| La posición {…}{…} no está dada de alta en el ERP para {…}: vuelve a elegirla en el estudio de bordado | Mensaje (lógica) | mensaje:motivo | src/lib/erp/pedido-pv/partidas.ts:204 | Bordado (técnica) | se queda |
| ({…}). Vuelve a elegirla en «Personalizar logotipo» | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/partidas.ts:277 | Personalizar logotipo, Logotipo | cambiado (antes «Vuelve a elegirla en el paso 3») |
| Bordado | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/partidas.ts:479 | Bordado (técnica) | se queda |
| el servidor no guardó precio para el bordado en {…} (partida {…}) | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/partidas.ts:558 | Bordado (técnica) | se queda |
| el logotipo «{…}» no tiene clave ni ref de alta | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/partidas.ts:577 | Logotipo | se queda |
| el bordado en {…}{…}{…} de {…} tiene precios distintos entre tallas ({…}) | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/partidas.ts:620 | Bordado (técnica) | se queda |
| Σ totales del kit ({…}) no es el subtotal de bordados del servidor ({…}){…} | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/partidas.ts:632 | Bordado (técnica) | se queda |
| + Fast ({…}) | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/partidas.ts:632 | Pedido Fast | se queda |
| la digitalización de «{…}» no se liga a un logotipo | Mensaje (lógica) | mensaje | src/lib/erp/pedido-pv/partidas.ts:723 | Logotipo | se queda |
| Así se va a bordar | Mensaje (lógica) | mensaje | src/lib/erp/plan-json.ts:237 | Bordado (técnica) | se queda |
| logotipo nuevo {…} | Mensaje (lógica) | mensaje | src/lib/erp/plan-json.ts:260 | Logotipo | se queda |
| Así se va a bordar | Mensaje (lógica) | mensaje | src/lib/erp/plan-json.ts:261 | Bordado (técnica) | se queda |
| logotipo nuevo {…} | Mensaje (lógica) | mensaje | src/lib/erp/plan-json.ts:333 | Logotipo | se queda |
| No se sabe de qué sucursal es el logotipo. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/recodificacion.ts:114 | Logotipo | se queda |
| El logotipo es de esta sucursal. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/recodificacion.ts:115 | Logotipo | se queda |
| No es posible recodificar el logotipo, tiene estatus de Cancelado. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/recodificacion.ts:120 | Logotipo | se queda |
| No es posible recodificar el logotipo, tiene estatus de Solicitado (es de otra sucursal). | Mensaje (lógica) | mensaje:motivo | src/lib/erp/recodificacion.ts:126 | Logotipo | se queda |
| Decisión de Diego (2026-11-24): la recodificación de otra sucursal es GRATIS siempre, con o sin Fast (sustituye el cobro | Mensaje (lógica) | mensaje | src/lib/erp/recodificacion.ts:146 | Pedido Fast | se queda |
| No es posible recodificar el logotipo, tiene estatus de Cancelado. | Mensaje (lógica) | mensaje | src/lib/erp/recodificacion.ts:319 | Logotipo | se queda |
| No es posible usar el logotipo: es de esta sucursal y no tiene imagen. | Mensaje (lógica) | mensaje | src/lib/erp/recodificacion.ts:323 | Logotipo | se queda |
| El logotipo es de esta sucursal. | Mensaje (lógica) | mensaje | src/lib/erp/recodificacion.ts:326 | Logotipo | se queda |
| No es posible recodificar el logotipo: es de la sucursal {…} y sigue Solicitado (Diseño no lo ha terminado). | Mensaje (lógica) | mensaje | src/lib/erp/recodificacion.ts:336 | Logotipo | se queda |
| No es posible recodificar el logotipo: {…} está en la lista de logotipos que no se recodifican (LogosNoRecod). | Mensaje (lógica) | mensaje | src/lib/erp/recodificacion.ts:341 | Logotipo | se queda |
| Este logotipo es de la sucursal {…}. Se tomará como RECODIFICACIÓN y se cobrará la digitalización. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/recodificacion.ts:357 | Logotipo | se queda |
| OpcionTamano del original: no viaja en el índice de logotipos. | Mensaje (lógica) | mensaje | src/lib/erp/recodificacion.ts:395 | Logotipo | se queda |
| Falta el tipo de logotipo: sin él no se sabe si aplican las reglas de impresión ni si puede ir sin hilos. | Mensaje (lógica) | mensaje | src/lib/erp/reglas-hilos.ts:54 | Logotipo | se queda |
| El hilo {…} ({…}) no tiene clave en el NT: se puede elegir, pero el alta del logotipo queda PENDIENTE. | Mensaje (lógica) | mensaje | src/lib/erp/reglas-hilos.ts:61 | Logotipo | se queda |
| El hilo {…} ya está en este logotipo. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/reglas-hilos.ts:103 | Logotipo | se queda |
| En la espalda de esta prenda no cabe el logotipo centrado: elige la posición | Mensaje (lógica) | mensaje | src/lib/erp/replicar-por-equivalencia.ts:274 | Logotipo | se queda |
| No hay equivalencias de posición para la familia {…} ({…}). Pide a Bordados que la agreguen. | Mensaje (lógica) | mensaje | src/lib/erp/replicar-por-equivalencia.ts:299 | Bordado (técnica) | se queda |
| una posición de logotipo | Mensaje (lógica) | mensaje | src/lib/erp/replicar-por-equivalencia.ts:463 | Logotipo | se queda |
| El logotipo de «{…}» no cabe en {…} (tallas {…}) ni reducido. | Mensaje (lógica) | mensaje | src/lib/erp/replicar-por-equivalencia.ts:496 | Logotipo | se queda |
| SURTIDO LOGOTIPO AUTORIZADO | Mensaje (lógica) | mensaje:descripcion | src/lib/erp/sucursales-del-erp.ts:118 | Logotipo | se queda |
| SURTIDO LOGOTIPO NO AUTORIZADO | Mensaje (lógica) | mensaje:descripcion | src/lib/erp/sucursales-del-erp.ts:119 | Logotipo | se queda |
| LOGOTIPO RECODIFICADO | Mensaje (lógica) | mensaje:descripcion | src/lib/erp/sucursales-del-erp.ts:121 | Logotipo | se queda |
| SURTIDO LOGOTIPO AUTORIZADO | Mensaje (lógica) | mensaje:descripcion | src/lib/erp/sucursales-del-erp.ts:125 | Logotipo | se queda |
| El pedido se valida contra el tope completo del día: ni la hora ni lo ya vendido cuentan aquí. | Mensaje (lógica) | mensaje | src/lib/erp/super-fast.ts:163 | Pedido (panel) | se queda |
| La sucursal {…} no trabaja Pedido Fast. | Mensaje (lógica) | mensaje:que | src/lib/erp/super-fast.ts:351 | Pedido (panel), Pedido Fast | cambiado (antes «express (10 avisos)») |
| No sabemos si esta sucursal trabaja Pedido Fast: confírmalo antes de prometerlo. | Mensaje (lógica) | mensaje:que | src/lib/erp/super-fast.ts:359 | Pedido (panel), Pedido Fast | cambiado (antes «express (10 avisos)») |
| El pedido lleva prenda del cliente. En {…} eso no entra al Pedido Fast. | Mensaje (lógica) | mensaje:que | src/lib/erp/super-fast.ts:402 | Pedido (panel), Pedido Fast | cambiado (antes «express (10 avisos)») |
| Un bordado es | Mensaje (lógica) | mensaje | src/lib/erp/super-fast.ts:430 | Bordado (técnica) | se queda |
| {…} bordados son | Mensaje (lógica) | mensaje | src/lib/erp/super-fast.ts:430 | Bordado (técnica) | se queda |
| El pedido lleva {…} {…} y hoy el cupo es de {…}. | Mensaje (lógica) | mensaje:que | src/lib/erp/super-fast.ts:468 | Pedido (panel) | se queda |
| , Sobrepasa el Tope de Bordados por día ({…}) | Mensaje (lógica) | mensaje | src/lib/erp/super-fast.ts:473 | Bordado (técnica) | se queda |
| El Pedido Fast es para pedidos con bordado; en este no hay ninguno que entre. | Mensaje (lógica) | mensaje:que | src/lib/erp/super-fast.ts:488 | Pedido (panel), Bordado (técnica), Pedido Fast | cambiado (antes «express (10 avisos)») |
| Un pedido de prendas dañadas no se puede guardar como Pedido Fast: el NT lo rechaza al grabar. | Mensaje (lógica) | mensaje:que | src/lib/erp/super-fast.ts:501 | Pedido (panel), Pedido Fast | cambiado (antes «express (10 avisos)») |
| Son más de las {…}:00. El NT lo va a aceptar como Pedido Fast, pero el cupo del día ya está en cero: confirma con Bordad | Mensaje (lógica) | mensaje:que | src/lib/erp/super-fast.ts:513 | Pedido (panel), Bordado (técnica), Pedido Fast | cambiado (antes «express (10 avisos)») |
| Con este cambio el pedido deja de ser Pedido Fast y se recotiza a tarifa normal. {…} | Mensaje (lógica) | mensaje:aviso | src/lib/erp/super-fast.ts:571 | Pedido (panel), Pedido Fast | cambiado (antes «express (10 avisos)») |
| En esta tela ({…}) caben {…} colores con blanco o {…} sin blanco; el logotipo trae {…}. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/telas-de-muestra.ts:125 | Logotipo | se queda |
| Esa tela de muestra no se acepta para este tipo de bordado. | Mensaje (lógica) | mensaje:motivo | src/lib/erp/telas-de-muestra.ts:187 | Bordado (técnica) | se queda |
| El texto {…}({…}) sobrepasa el número de caracteres permitidos para la posición; cualquier aclaración, con el Dpto. de B | Mensaje (lógica) | mensaje | src/lib/erp/textos-bordados.ts:140 | Bordado (técnica) | se queda |
| Renglón {…}: la letra «{…}» no está activa o no tiene caracteres para bordar en prenda. | Mensaje (lógica) | mensaje | src/lib/erp/textos-bordados.ts:252 | Bordado (técnica) | se queda |
| El texto {…}({…}) del articulo {…}{…} en la posición ({…}) {…} sobrepasan el número de caracteres permitidos, cualquier  | Mensaje (lógica) | mensaje | src/lib/erp/textos-bordados.ts:472 | Bordado (técnica) | se queda |
| «{…}» es posición de logotipo; el texto va en una que diga «TEXTO». | Mensaje (lógica) | mensaje | src/lib/erp/textos-bordados.ts:679 | Logotipo | se queda |
| Logotipo sin medida ni tamaño: se dibuja al tamaño mediano de la posición. | Mensaje (lógica) | mensaje | src/lib/escena-de-prenda.ts:338 | Logotipo | se queda |
| Logotipo sin medida y la posición no trae máximo: se dibuja a 5 cm (estimado). | Mensaje (lógica) | mensaje | src/lib/escena-de-prenda.ts:343 | Logotipo | se queda |
| El logotipo mide {…} cm y la posición admite {…} cm en esta talla: se dibuja al máximo. | Mensaje (lógica) | mensaje | src/lib/escena-de-prenda.ts:348 | Logotipo | se queda |
| Sin la proporción del arte: el alto del logotipo es estimado (cuadrado). | Mensaje (lógica) | mensaje | src/lib/escena-de-prenda.ts:357 | Logotipo | se queda |
| El logotipo | Mensaje (lógica) | mensaje | src/lib/escena-de-prenda.ts:467 | Logotipo | se queda |
| Logotipo | Mensaje (lógica) | mensaje | src/lib/estado-del-logotipo.ts:21 | Logotipo | se queda |
| Sin logotipo | Mensaje (lógica) | mensaje | src/lib/estado-del-logotipo.ts:35 | Logotipo | se queda |
| El arte mide {…}×{…} px y para {…} cm el taller pide unos {…} px. Bordado así, el contorno sale sucio. | Mensaje (lógica) | mensaje:detalle | src/lib/estudio-logo.ts:303 | Bordado (técnica) | se queda |
| El fondo se va a bordar como si fuera parte del logotipo, en forma de recuadro. Quítalo para que el arte quede libre sob | Mensaje (lógica) | mensaje:detalle | src/lib/estudio-logo.ts:319 | Logotipo, Bordado (técnica) | se queda |
| Hay espacio de sobra en la orilla. Recortado al contenido, el logotipo se ve más grande sin cambiar la medida bordada. | Mensaje (lógica) | mensaje:detalle | src/lib/estudio-logo.ts:362 | Logotipo, Bordado (técnica) | se queda |
| Quité el fondo desde las orillas hacia dentro, así los blancos internos del logotipo no se agujeran. Si quedó borde, súb | Mensaje (lógica) | mensaje:respuesta | src/lib/estudio-logo.ts:398 | Logotipo | se queda |
| Subí la tolerancia a {…}. Si empieza a comerse el logotipo, bájala. | Mensaje (lógica) | mensaje:respuesta | src/lib/estudio-logo.ts:404 | Logotipo | se queda |
| Recorté al contenido. Ahora el logotipo llena la medida bordada en vez de dejar aire alrededor. | Mensaje (lógica) | mensaje:respuesta | src/lib/estudio-logo.ts:411 | Logotipo, Bordado (técnica) | se queda |
| Subí el contraste a +{…}. En bordado el contraste alto define mejor el contorno. | Mensaje (lógica) | mensaje:respuesta | src/lib/estudio-logo.ts:427 | Bordado (técnica) | se queda |
| Toca GENERAR CAMBIOS y el arte retocado queda como el logotipo de esta posición. | Mensaje (lógica) | mensaje:respuesta | src/lib/estudio-logo.ts:468 | Logotipo | se queda |
| Trabajo el arte que ya subiste: quitar el fondo, recortar márgenes, pasarlo a un solo hilo, ajustar contraste, brillo, s | Mensaje (lógica) | mensaje:respuesta | src/lib/estudio-logo.ts:474 | Logotipo | se queda |
| Quité el fondo sólido: bordado se vería como un recuadro alrededor del logotipo. | Mensaje (lógica) | mensaje | src/lib/estudio-logo.ts:522 | Logotipo, Bordado (técnica) | se queda |
| Recorté los márgenes vacíos para que el logotipo llene la medida bordada. | Mensaje (lógica) | mensaje | src/lib/estudio-logo.ts:527 | Logotipo, Bordado (técnica) | se queda |
| El logotipo trae {…} tonos, y cada uno es un cambio de hilo. Se puede bordar así; en un solo hilo saldría más limpio y m | Mensaje (lógica) | mensaje | src/lib/estudio-logo.ts:547 | Logotipo, Bordado (técnica) | se queda |
| El logotipo es muy alargado: al ajustarlo al ancho de la posición, el detalle fino se ve chico. | Mensaje (lógica) | mensaje | src/lib/estudio-logo.ts:553 | Logotipo | se queda |
| (ni https ni localhost), así que no entrega la función de huella digital. El pedido se | Mensaje (lógica) | mensaje | src/lib/evidencia-preview.ts:71 | Pedido (panel) | se queda |
| el pedido | Mensaje (lógica) | mensaje | src/lib/evidencia-preview.ts:548 | Pedido (panel) | se queda |
| El pedido cambió después de firmar y el sistema no puede decir exactamente en qué. | Mensaje (lógica) | mensaje | src/lib/evidencia-preview.ts:557 | Pedido (panel) | se queda |
| Se cambió el bordado después de que el cliente firmó. Esa firma ya no vale: | Mensaje (lógica) | mensaje | src/lib/evidencia-preview.ts:975 | Bordado (técnica) | se queda |
| el cliente aprobó otra cosa. Vuelve a generar el bordado y pídele que firme otra vez. | Mensaje (lógica) | mensaje | src/lib/evidencia-preview.ts:976 | Bordado (técnica) | se queda |
| Nadie decidió si el fondo del logotipo se quita o se deja: el arte se procesó sin pasar por esa pregunta. | Mensaje (lógica) | mensaje:que | src/lib/ficha-logotipo.ts:198 | Logotipo | se queda |
| Logotipo | Mensaje (lógica) | mensaje:etiqueta | src/lib/ficha-logotipo.ts:342 | Logotipo | se queda |
| exporta la página del logotipo como PNG o JPG y vuelve a subirla. | Mensaje (lógica) | mensaje | src/lib/formato-para-el-erp.ts:155 | Logotipo | se queda |
| Pide que te lo manden otra vez, o prueba con una captura de pantalla del logotipo. | Mensaje (lógica) | mensaje | src/lib/formato-para-el-erp.ts:173 | Logotipo | se queda |
| AccionesLogotipos.cs:155-202 — {cve_sucursal}\{cve_logo}.jpg | Mensaje (lógica) | mensaje:nombre | src/lib/formato-para-el-erp.ts:221 | Logotipo | se queda |
| Todavía no se leyeron los colores del logotipo. | Mensaje (lógica) | mensaje:que | src/lib/hilos-mapa.ts:801 | Logotipo | se queda |
| Falta el hilo de un área del logotipo. | Mensaje (lógica) | mensaje | src/lib/hilos-mapa.ts:810 | Logotipo | se queda |
| Faltan los hilos de {…} áreas del logotipo. | Mensaje (lógica) | mensaje | src/lib/hilos-mapa.ts:811 | Logotipo | se queda |
| Un logotipo admite hasta {…} colores de hilo. Van {…}. | Mensaje (lógica) | mensaje:que | src/lib/hilos-mapa.ts:818 | Logotipo | se queda |
| Logotipo nuevo · por digitalizar | Mensaje (lógica) | mensaje | src/lib/hoja-del-pedido.ts:148 | Logotipo | se queda |
| Logotipo del catálogo | Mensaje (lógica) | mensaje | src/lib/hoja-del-pedido.ts:151 | Logotipo | se queda |
| Se eligió «Así se va a bordar», pero el pedido ya no guarda la vista con puntada (por ejemplo, se retomó de un borrador) | Mensaje (lógica) | mensaje | src/lib/imagen-al-nt.ts:30 | Pedido (panel), Bordado (técnica) | se queda |
| DTO/Reporte/Pedido.cs:128-134 — `this.Serie + this.Folio` | Mensaje (lógica) | mensaje:evidencia | src/lib/impresion-pedido.ts:95 | Pedido (panel) | se queda |
| Sin folio nadie puede volver a encontrar el pedido. | Mensaje (lógica) | mensaje:seRompe | src/lib/impresion-pedido.ts:97 | Pedido (panel) | se queda |
| DTO/Reporte/Pedido.cs:12-14 — `Sucursal`, `NombreSuc`, `NumeroSuc` | Mensaje (lógica) | mensaje:evidencia | src/lib/impresion-pedido.ts:103 | Pedido (panel) | se queda |
| DTO/Reporte/Pedido.cs:20-22,30 — `NombreCliente`, `IdCliente`, `RFC` | Mensaje (lógica) | mensaje:evidencia | src/lib/impresion-pedido.ts:111 | Pedido (panel) | se queda |
| El papel no dice de quién es el pedido. | Mensaje (lógica) | mensaje:seRompe | src/lib/impresion-pedido.ts:113 | Pedido (panel) | se queda |
| DTO/Reporte/Pedido.cs:23 — `FechaEntrega` | Mensaje (lógica) | mensaje:evidencia | src/lib/impresion-pedido.ts:119 | Pedido (panel) | se queda |
| DTO/Reporte/Pedido.cs:43 — `Observaciones` | Mensaje (lógica) | mensaje:evidencia | src/lib/impresion-pedido.ts:135 | Pedido (panel) | se queda |
| DTO/Reporte/Pedido.cs:24 — `OrdenCompra` | Mensaje (lógica) | mensaje:evidencia | src/lib/impresion-pedido.ts:145 | Pedido (panel) | se queda |
| el pedido llega a su área de cuentas y nadie sabe a qué compra pertenece. | Mensaje (lógica) | mensaje | src/lib/impresion-pedido.ts:149 | Pedido (panel) | se queda |
| DTO/Reporte/Pedido.cs:46 — `AtencionA` | Mensaje (lógica) | mensaje:evidencia | src/lib/impresion-pedido.ts:156 | Pedido (panel) | se queda |
| DTO/Reporte/Pedido.cs:31-37,44 — `ADDRESS1..3`, `Ciudad`, `CP`, `Estado`, | Mensaje (lógica) | mensaje | src/lib/impresion-pedido.ts:166 | Pedido (panel) | se queda |
| DTO/Reporte/Pedido.cs:42,48,50 — `Paqueteria`, `IdPaqueteria`, `IMGPaqueteria` | Mensaje (lógica) | mensaje:evidencia | src/lib/impresion-pedido.ts:178 | Pedido (panel) | se queda |
| DTO/Reporte/PersonalizacionDetalle.cs:23,27,31 — `Posicion`, `ObsPosicion`, | Mensaje (lógica) | mensaje | src/lib/impresion-pedido.ts:188 | Personalizar logotipo | se queda |
| `renglon.elecciones`— y la hoja la tira: solo imprime 'talla: nombre del logo'. | Mensaje (lógica) | mensaje | src/lib/impresion-pedido.ts:194 | Logotipo | lista blanca: registro de fallas del papel de producción, para desarrollo |
| Bordado recibe un papel que dice qué logo va y no dónde. Un logo bordado en el | Mensaje (lógica) | mensaje | src/lib/impresion-pedido.ts:195 | Logotipo, Bordado (técnica) | lista blanca: registro de fallas del papel de producción, para desarrollo |
| DTO/Reporte/PersonalizacionDetalle.cs:34 — `ClaveTamLogotipo` | Mensaje (lógica) | mensaje:evidencia | src/lib/impresion-pedido.ts:208 | Personalizar logotipo | se queda |
| El mismo logo a dos tamaños son dos trabajos distintos y dos precios distintos. | Mensaje (lógica) | mensaje:seRompe | src/lib/impresion-pedido.ts:210 | Logotipo | lista blanca: registro de fallas del papel de producción, para desarrollo |
| DTO/Reporte/PersonalizacionDetalle.cs:33,35 — `SerigrafiaVinil`, `TipoLogotipo` | Mensaje (lógica) | mensaje:evidencia | src/lib/impresion-pedido.ts:217 | Personalizar logotipo | se queda |
| Cada técnica la hace un área distinta. Sin ella, el pedido no se encamina. | Mensaje (lógica) | mensaje:seRompe | src/lib/impresion-pedido.ts:219 | Pedido (panel) | se queda |
| DTO/Reporte/Pedido.cs:25 — `SurtirParcial` | Mensaje (lógica) | mensaje:evidencia | src/lib/impresion-pedido.ts:239 | Pedido (panel) | se queda |
| DTO/Reporte/Pedido.cs:27 — `PrendasDanadas` | Mensaje (lógica) | mensaje:evidencia | src/lib/impresion-pedido.ts:249 | Pedido (panel) | se queda |
| DTO/Reporte/Pedido.cs:144-150 — `NumeroImpresion + " a. vez"` | Mensaje (lógica) | mensaje:evidencia | src/lib/impresion-pedido.ts:261 | Pedido (panel) | se queda |
| Dos papeles idénticos del mismo pedido circulando a la vez: el taller no sabe cuál | Mensaje (lógica) | mensaje | src/lib/impresion-pedido.ts:264 | Pedido (panel) | se queda |
| DTO/Reporte/Pedido.cs:269-275 — `Serie + NumeroPedido + "-" + NumeroImpresion` | Mensaje (lógica) | mensaje:evidencia | src/lib/impresion-pedido.ts:271 | Pedido (panel) | se queda |
| Todo el seguimiento del pedido en el taller se hace escaneando ese código. Sin él, | Mensaje (lógica) | mensaje | src/lib/impresion-pedido.ts:274 | Pedido (panel) | se queda |
| DTO/Reporte/Pedido.cs:19 — `FechaGen` | Mensaje (lógica) | mensaje:evidencia | src/lib/impresion-pedido.ts:281 | Pedido (panel) | se queda |
| Nuestra hoja estampa la fecha del momento de imprimir. Una reimpresión de un pedido | Mensaje (lógica) | mensaje | src/lib/impresion-pedido.ts:284 | Pedido (panel) | se queda |
| El papel del ERP es también la lista de surtido. El nuestro solo dice lo pedido, | Mensaje (lógica) | mensaje | src/lib/impresion-pedido.ts:296 | Pedido (panel) | se queda |
| Un pedido escolar de 200 prendas lleva 200 nombres. Sin la lista impresa, bordado no | Mensaje (lógica) | mensaje | src/lib/impresion-pedido.ts:317 | Pedido (panel), Bordado (técnica) | se queda |
| tiene de dónde leerlos y el cliente no puede revisar la ortografía antes de bordar. | Mensaje (lógica) | mensaje | src/lib/impresion-pedido.ts:318 | Bordado (técnica) | se queda |
| DTO/Reporte/PersonalizacionDetalle.cs:29 — `Autorizado` | Mensaje (lógica) | mensaje:evidencia | src/lib/impresion-pedido.ts:324 | Personalizar logotipo | se queda |
| Se manda a bordar un arte que el cliente todavía no aprobó. | Mensaje (lógica) | mensaje:seRompe | src/lib/impresion-pedido.ts:326 | Bordado (técnica) | se queda |
| DTO/Reporte/Pedido.cs:192-236 — `"Complemento del pedido " + Complementos` | Mensaje (lógica) | mensaje:evidencia | src/lib/impresion-pedido.ts:332 | Pedido (panel) | se queda |
| Se entrega el complemento como si fuera el pedido entero y falta lo demás. | Mensaje (lógica) | mensaje:seRompe | src/lib/impresion-pedido.ts:334 | Pedido (panel) | se queda |
| DTO/Reporte/Pedido.cs:238-265 — `ArregloDesc` | Mensaje (lógica) | mensaje:evidencia | src/lib/impresion-pedido.ts:340 | Pedido (panel) | se queda |
| DTO/Reporte/Pedido.cs:21 — `NombreAgente` | Mensaje (lógica) | mensaje:evidencia | src/lib/impresion-pedido.ts:368 | Pedido (panel) | se queda |
| DTO/Reporte/Pedido.cs:49 — `Cajas` | Mensaje (lógica) | mensaje:evidencia | src/lib/impresion-pedido.ts:376 | Pedido (panel) | se queda |
| Este pedido tiene datos que el papel todavía no imprime: {…}. | Mensaje (lógica) | mensaje | src/lib/impresion-pedido.ts:403 | Pedido (panel) | se queda |
| El logo de este pedido todavía no está autorizado, así que el papel no puede salir. | Mensaje (lógica) | mensaje | src/lib/impresion-pedido.ts:480 | Pedido (panel), Logotipo | lista blanca: registro de fallas del papel de producción, para desarrollo |
| Un bordado que el cliente no aprobó no se quita de la prenda. | Mensaje (lógica) | mensaje | src/lib/impresion-pedido.ts:481 | Bordado (técnica) | se queda |
| Este pedido está en un estatus que no admite impresión. Consúltalo antes de seguir. | Mensaje (lógica) | mensaje | src/lib/impresion-pedido.ts:484 | Pedido (panel) | se queda |
| No se puede reimprimir: el pedido tiene logotipos sin autorizar. | Mensaje (lógica) | mensaje | src/lib/impresion-pedido.ts:502 | Pedido (panel), Logotipo | se queda |
| El pedido está abierto ahora mismo. Ciérralo y vuelve a intentar la impresión. | Mensaje (lógica) | mensaje | src/lib/impresion-pedido.ts:505 | Pedido (panel) | se queda |
| Complemento del pedido {…} | Mensaje (lógica) | mensaje | src/lib/impresion-pedido.ts:575 | Pedido (panel) | se queda |
| El pedido no ha entrado a {…} | Mensaje (lógica) | mensaje | src/lib/impresion-pedido.ts:689 | Pedido (panel) | se queda |
| El pedido no ha salido de {…} | Mensaje (lógica) | mensaje | src/lib/impresion-pedido.ts:690 | Pedido (panel) | se queda |
| prendas sin bordar y el pedido regresa completo. | Mensaje (lógica) | mensaje | src/lib/impresion-pedido.ts:700 | Pedido (panel), Bordado (técnica) | se queda |
| El color {…} ya está en este logotipo. | Mensaje (lógica) | mensaje:motivo | src/lib/limites-logo.ts:37 | Logotipo | se queda |
| Un logotipo admite hasta {…} colores de hilo distintos. Ya van {…}. | Mensaje (lógica) | mensaje:motivo | src/lib/limites-logo.ts:40 | Logotipo | se queda |
| El arte trae {…} tonos y un logotipo admite hasta {…} hilos distintos. Hay que reducir la paleta antes de mandarlo a bor | Mensaje (lógica) | mensaje | src/lib/limites-logo.ts:49 | Logotipo, Bordado (técnica) | se queda |
| Mediano · Logo, pecho, espalda | Mensaje (lógica) | mensaje:etiqueta | src/lib/limites-logo.ts:100 | Logotipo | lista blanca: nombre de la clase de tamaño en el catálogo del ERP (pvcatborimp) |
| El bordado 3D pide mínimo {…} piezas del mismo logotipo en todo el pedido: {…}. Producción no monta el bastidor por meno | Mensaje (lógica) | mensaje | src/lib/limites-logo.ts:215 | Pedido (panel), Logotipo, Bordado (técnica) | se queda |
| Es edición México: no acepta logotipos, ni cintas, ni personalización por estilo. | Mensaje (lógica) | mensaje | src/lib/limites-logo.ts:231 | Personalizar logotipo, Logotipo | se queda |
| Falta ponerle nombre al logotipo. Es como lo va a encontrar la que atienda la próxima vez. | Mensaje (lógica) | mensaje:que | src/lib/logo-alta.ts:72 | Logotipo | se queda |
| No se pudo medir el logotipo, así que no se puede dar de alta. | Mensaje (lógica) | mensaje:que | src/lib/logo-alta.ts:79 | Logotipo | se queda |
| El logotipo no cabe en el aro de {…} cm. Hay que montarlo en uno más grande o achicarlo. | Mensaje (lógica) | mensaje:que | src/lib/logo-alta.ts:99 | Logotipo | se queda |
| Un logotipo admite hasta {…} colores de hilo. Van {…}. | Mensaje (lógica) | mensaje:que | src/lib/logo-alta.ts:127 | Logotipo | se queda |
| El bordado 3D pide mínimo 10 piezas del mismo logotipo; van {…}. | Mensaje (lógica) | mensaje:que | src/lib/logo-alta.ts:144 | Logotipo, Bordado (técnica) | se queda |
| formato de cve_logotipo | Mensaje (lógica) | mensaje | src/lib/logo-alta.ts:436 | Logotipo | se queda |
| El que manda un diseñador. El canal alfa ya dice qué es logotipo. | Mensaje (lógica) | mensaje:porQue | src/lib/logo-banco.ts:60 | Logotipo | se queda |
| Trae barras y bordes alrededor del logotipo, como la del proceso real. | Mensaje (lógica) | mensaje:porQue | src/lib/logo-banco.ts:99 | Logotipo | se queda |
| Probablemente viene cortado. Hay que avisarlo antes de bordar. | Mensaje (lógica) | mensaje:porQue | src/lib/logo-banco.ts:164 | Bordado (técnica) | se queda |
| No hay logotipo que separar. Es el caso que DEBE caer al ajuste manual. | Mensaje (lógica) | mensaje:porQue | src/lib/logo-banco.ts:173 | Logotipo | se queda |
| Aro="{…}" Logotipo="{…}" Usuario="{…}"/> | Mensaje (lógica) | mensaje | src/lib/logo-compilador.ts:255 | Logotipo | se queda |
| No se pudo determinar el área del logotipo con seguridad. | Mensaje (lógica) | mensaje | src/lib/logo-compilador.ts:362 | Logotipo | se queda |
| Falta la medida del logotipo. | Mensaje (lógica) | mensaje | src/lib/logo-compilador.ts:363 | Logotipo | se queda |
| Logotipo de {…} × {…} cm{…}. | Mensaje (lógica) | mensaje | src/lib/logo-compilador.ts:364 | Logotipo | se queda |
| Vuelve a tomar la foto del logotipo. | Mensaje (lógica) | mensaje:que | src/lib/logo-imagen.ts:657 | Logotipo | se queda |
| Se separó el logotipo del fondo por color de las esquinas | Mensaje (lógica) | mensaje | src/lib/logo-imagen.ts:754 | Logotipo | se queda |
| El logotipo no cabe en ninguno de los aros del área de bordado. | Mensaje (lógica) | mensaje | src/lib/logo-imagen.ts:947 | Logotipo, Bordado (técnica) | se queda |
| Vista con efecto de bordado: {…} × {…} px, para revisar la puntada | Mensaje (lógica) | mensaje | src/lib/logo-imagen.ts:1036 | Bordado (técnica) | se queda |
| Falta elegir dónde va el logotipo {…} ({…}): en el estudio, 4.2 Dónde va. | Mensaje (lógica) | mensaje | src/lib/logo-sin-posicion.ts:77 | Logotipo | se queda |
| No se encontró la silueta del logotipo en la imagen. | Mensaje (lógica) | mensaje:que | src/lib/logo-trazo.ts:534 | Logotipo | se queda |
| No se distingue el fondo del logotipo. Puede ser una fotografía. | Mensaje (lógica) | mensaje:que | src/lib/logo-trazo.ts:548 | Logotipo | se queda |
| La imagen llena el cuadro por los cuatro lados: no se distingue el logotipo del fondo. Puede ser una fotografía. | Mensaje (lógica) | mensaje:que | src/lib/logo-trazo.ts:557 | Logotipo | se queda |
| El logotipo llega hasta la orilla: puede venir cortado. | Mensaje (lógica) | mensaje:que | src/lib/logo-trazo.ts:563 | Logotipo | se queda |
| La digitalización de este logotipo ya se pagó. No se vuelve a cobrar. | Mensaje (lógica) | mensaje:porQue | src/lib/logotipo-catalogo.ts:148 | Logotipo | se queda |
| Este logotipo todavía no tiene la digitalización pagada. Va en el pedido. | Mensaje (lógica) | mensaje:porQue | src/lib/logotipo-catalogo.ts:155 | Pedido (panel), Logotipo | se queda |
| Este logotipo es de antes de que se cobrara la digitalización. No se cobra; si el caso es dudoso, pregunta antes de cobr | Mensaje (lógica) | mensaje:porQue | src/lib/logotipo-catalogo.ts:162 | Logotipo | se queda |
| Este logotipo ya está listo para bordarse. | Mensaje (lógica) | mensaje:motivo | src/lib/logotipo-catalogo.ts:247 | Logotipo, Bordado (técnica) | se queda |
| Este logotipo no tiene observaciones capturadas, y sin ellas no se puede marcar el contorno. Captúralas primero. | Mensaje (lógica) | mensaje:motivo | src/lib/logotipo-catalogo.ts:253 | Logotipo | se queda |
| El arte de este logotipo no cargó, y el contorno se marca sobre la imagen. Vuelve a intentarlo o repórtalo. | Mensaje (lógica) | mensaje:motivo | src/lib/logotipo-catalogo.ts:273 | Logotipo | se queda |
| Eliminar el logotipo | Mensaje (lógica) | mensaje | src/lib/logotipo-catalogo.ts:317 | Logotipo | se queda |
| Se va a ELIMINAR el logotipo completo. No se puede deshacer. | Mensaje (lógica) | mensaje | src/lib/logotipo-catalogo.ts:317 | Logotipo | se queda |
| Cancelar el logotipo | Mensaje (lógica) | mensaje | src/lib/logotipo-catalogo.ts:318 | Logotipo | se queda |
| El logotipo queda cancelado y deja de poder usarse en pedidos. | Mensaje (lógica) | mensaje | src/lib/logotipo-catalogo.ts:318 | Logotipo | se queda |
| Desautorizar el logotipo | Mensaje (lógica) | mensaje | src/lib/logotipo-catalogo.ts:321 | Logotipo | se queda |
| Borrar la fecha de diseño y bordado | Mensaje (lógica) | mensaje | src/lib/logotipo-catalogo.ts:325 | Bordado (técnica) | se queda |
| Se borran las fechas de diseño y de bordado. | Mensaje (lógica) | mensaje | src/lib/logotipo-catalogo.ts:325 | Bordado (técnica) | se queda |
| Corregir la fecha de bordado | Mensaje (lógica) | mensaje | src/lib/logotipo-catalogo.ts:331 | Bordado (técnica) | se queda |
| Se cambia la fecha de bordado de esta solicitud. | Mensaje (lógica) | mensaje | src/lib/logotipo-catalogo.ts:331 | Bordado (técnica) | se queda |
| Elige una sucursal, o escribe la clave del logotipo si la traes. | Mensaje (lógica) | mensaje | src/lib/logotipo-catalogo.ts:389 | Logotipo | se queda |
| {…} logotipos se llaman igual ({…}). Pide ver el arte antes de elegir. | Mensaje (lógica) | mensaje:aviso | src/lib/logotipo-catalogo.ts:448 | Logotipo | se queda |
| Esta manga se recorta: el bordado quedaría en la parte que se corta. Elige otra posición o no recortes la manga. | Mensaje (lógica) | mensaje | src/lib/manga-del-renglon.ts:95 | Bordado (técnica) | se queda |
| Pendiente: que Bordados dé de alta el tipo de prenda en el ERP. | Mensaje (lógica) | mensaje | src/lib/mapa-de-posiciones.ts:745 | Bordado (técnica) | se queda |
| No se encontró fondo que quitar: el arte llega pintado hasta las cuatro orillas, así que se tomó la imagen completa como | Mensaje (lógica) | mensaje:que | src/lib/mascara.ts:440 | Logotipo | se queda |
| No se pudo separar el logotipo del fondo: la imagen entera es de un solo tono, sin nada dibujado que se distinga. Convie | Mensaje (lógica) | mensaje:que | src/lib/mascara.ts:454 | Logotipo | se queda |
| Casi no se distingue el logotipo en la imagen: puede venir muy chico o muy parecido al fondo. Conviene revisarlo antes d | Mensaje (lógica) | mensaje:que | src/lib/mascara.ts:672 | Logotipo | se queda |
| Lo único que se le quitó a la imagen fue la orilla: no se encontró un fondo de verdad que separar. Suele pasar con fotog | Mensaje (lógica) | mensaje:que | src/lib/mascara.ts:705 | Logotipo | se queda |
| El logotipo salió en muchos pedazos sueltos: puede ser polvo o ruido de la foto, no el logotipo real. Conviene revisar e | Mensaje (lógica) | mensaje:que | src/lib/mascara.ts:713 | Logotipo | se queda |
| Ajusté el logotipo de {…} de {…} × {…} a {…} × {…} cm (ancho × alto): en talla {…} el máximo del bastidor es {…}. | Mensaje (lógica) | mensaje:aviso | src/lib/medida-libre.ts:590 | Logotipo | se queda |
| Ajustado al aro de {…} talla {…}: máx {…} ({…} × {…} cm con la proporción del logotipo). | Mensaje (lógica) | mensaje | src/lib/medida-libre.ts:598 | Logotipo | se queda |
| No se puede sacar la medida con un aro de {…} cm: el sistema solo sabe convertir los aros de {…} cm. Hay que preguntar a | Mensaje (lógica) | mensaje | src/lib/medidas-aro.ts:62 | Bordado (técnica) | se queda |
| Ese logotipo se dio de alta en {…} y este pedido es de {…}. La ponchada está en la máquina de {…}: aquí no se puede bord | Mensaje (lógica) | mensaje | src/lib/medidas-aro.ts:183 | Pedido (panel), Logotipo, Bordado (técnica) | se queda |
| Primero hay que hacer el cobro del {…} en la personalización de la partida. El bordado del nombre es mano de obra: sin l | Mensaje (lógica) | mensaje | src/lib/medidas-aro.ts:269 | Personalizar logotipo, Bordado (técnica) | se queda |
| Posición de cada logotipo | Mensaje (lógica) | mensaje:titulo | src/lib/menu-de-tamano.ts:297 | Logotipo | se queda |
| Precio del bordado | Mensaje (lógica) | mensaje:titulo | src/lib/menu-de-tamano.ts:311 | Bordado (técnica) | se queda |
| Bordado posible en la prenda | Mensaje (lógica) | mensaje:titulo | src/lib/menu-de-tamano.ts:317 | Bordado (técnica) | se queda |
| Generar y ver el bordado | Mensaje (lógica) | mensaje:titulo | src/lib/menu-de-tamano.ts:331 | Bordado (técnica) | se queda |
| Todavía no sé a quién se le levanta el pedido. | Datos del cliente | mensaje | src/lib/momentos.ts:133 | Pedido (panel) | se queda |
| Es el nombre que va impreso en el pedido. | Datos del cliente | mensaje:motivo | src/lib/momentos.ts:135 | Pedido (panel) | se queda |
| Es para mandarle el logotipo a autorizar antes de bordarlo. | Datos del cliente | mensaje | src/lib/momentos.ts:166 | Logotipo, Bordado (técnica) | cambiado (antes «mandarle el logo a autorizar») |
| Es para avisarle cuando el pedido esté listo. | Datos del cliente | mensaje | src/lib/momentos.ts:167 | Pedido (panel) | se queda |
| El pedido está vacío. | Datos del cliente | mensaje | src/lib/momentos.ts:231 | Pedido (panel) | se queda |
| Bordado | Datos del cliente | mensaje:titulo | src/lib/momentos.ts:244 | Bordado (técnica) | se queda |
| Sin bordado | Datos del cliente | mensaje | src/lib/momentos.ts:253 | Bordado (técnica) | se queda |
| Falta generar el bordado para que el cliente lo vea y lo firme. | Datos del cliente | mensaje | src/lib/momentos.ts:263 | Bordado (técnica) | se queda |
| Bordado | Datos del cliente | mensaje | src/lib/momentos.ts:310 | Bordado (técnica) | se queda |
| Bordado | Mensaje (lógica) | mensaje | src/lib/nt-simulacro.ts:337 | Bordado (técnica) | se queda |
| Bordado con Aplicación | Mensaje (lógica) | mensaje | src/lib/nt-simulacro.ts:338 | Bordado (técnica) | se queda |
| Bordado dry action | Mensaje (lógica) | mensaje | src/lib/nt-simulacro.ts:340 | Bordado (técnica) | se queda |
| Todavía no se registra ningún pago: toca «Cobrar» o «Registrar pago». Sin apartado el pedido no se levanta. | Mensaje (lógica) | mensaje:que | src/lib/pago.ts:282 | Pedido (panel) | se queda |
| Se está cobrando digitalización y no hay ni un logotipo relacionado. | Mensaje (lógica) | mensaje:que | src/lib/pago.ts:302 | Logotipo | se queda |
| Un pedido con digitalización no se puede dejar a crédito. El diseño se paga al levantarlo. | Mensaje (lógica) | mensaje:que | src/lib/pago.ts:309 | Pedido (panel) | se queda |
| Este pedido lleva digitalización: el ERP no permite dejarlo a crédito. | Mensaje (lógica) | mensaje | src/lib/pago.ts:345 | Pedido (panel) | se queda |
| No se pudo armar la tira de la transformación: sin ella, Diseño no tiene cómo ver de dónde salió el vector. | Mensaje (lógica) | mensaje | src/lib/paquete-arte/armar.ts:41 | Momentos (Armar · Cerrar) | se queda |
| La ficha no trae técnica. No es lo mismo bordar que estampar, y el nombre de la carpeta lo declara como pendiente. | Mensaje (lógica) | mensaje | src/lib/paquete-arte/armar.ts:89 | Bordado (técnica), Hoja de la prenda | se queda |
| El logotipo venía sobre tela curva o en ángulo y la corrección de perspectiva es aproximada: las proporciones pueden no  | Mensaje (lógica) | mensaje | src/lib/paquete-arte/armar.ts:107 | Logotipo | se queda |
| Nadie confirmó en pantalla la caja del logotipo: el recorte puede estar mal. | Mensaje (lógica) | mensaje | src/lib/paquete-arte/armar.ts:111 | Logotipo | se queda |
| El vector mide {…} × {…} mm y la ficha declara {…} × {…} cm: no coinciden. Antes de bordar hay que decidir cuál manda. | Mensaje (lógica) | mensaje | src/lib/paquete-arte/armar.ts:141 | Bordado (técnica), Hoja de la prenda | se queda |
| y no se entrega un archivo que nadie pudo abrir para comprobar. En su lugar va logo.pdf, que Wilcom | Mensaje (lógica) | mensaje | src/lib/paquete-arte/derivados.ts:29 | Logotipo | lista blanca: paquete para Diseño (archivos logo.svg, logo.pdf…): nombres de archivo, no vocabulario |
| el PDF saldría incompleto, así que no se entrega. Abrir logo.svg. | Mensaje (lógica) | mensaje | src/lib/paquete-arte/derivados.ts:86 | Logotipo | lista blanca: paquete para Diseño (archivos logo.svg, logo.pdf…): nombres de archivo, no vocabulario |
| Logotipo vectorial | Mensaje (lógica) | mensaje:titulo | src/lib/paquete-arte/derivados.ts:93 | Logotipo | se queda |
| El PNG no se pudo renderizar desde el vector ({…}). Abrir logo.svg o logo.pdf. | Mensaje (lógica) | mensaje:motivo | src/lib/paquete-arte/derivados.ts:111 | Logotipo | lista blanca: paquete para Diseño (archivos logo.svg, logo.pdf…): nombres de archivo, no vocabulario |
| No se puede afirmar que el vector sea fiel al logotipo del cliente. | Mensaje (lógica) | mensaje | src/lib/paquete-arte/desde-compilado.ts:34 | Logotipo | se queda |
| Arte para trazar en Wilcom: logo-recorte.png. El vector, si viene, es solo un borrador. | Mensaje (lógica) | mensaje | src/lib/paquete-arte/diseno.ts:53 | Logotipo | lista blanca: paquete para Diseño (archivos logo.svg, logo.pdf…): nombres de archivo, no vocabulario |
| logo-limpio.png · revisar: el fondo quitado puede comerse blancos internos (contornos, brillos, separadores entre letras | Mensaje (lógica) | mensaje | src/lib/paquete-arte/diseno.ts:57 | Logotipo | lista blanca: paquete para Diseño (archivos logo.svg, logo.pdf…): nombres de archivo, no vocabulario |
| logo-colores-planos.png · cada pixel del limpio se llevó al hilo propuesto más cercano: un color que no está en la palet | Mensaje (lógica) | mensaje | src/lib/paquete-arte/diseno.ts:59 | Logotipo | lista blanca: paquete para Diseño (archivos logo.svg, logo.pdf…): nombres de archivo, no vocabulario |
| {…} queda a {…} ppp al tamaño de bordado: sirve de fondo para trazar a mano, no para auto-digitize. No se agrandó: agran | Mensaje (lógica) | mensaje | src/lib/paquete-arte/diseno.ts:274 | Bordado (técnica) | se queda |
| {…}: el pedido no trae el recorte enderezado (logotipo del catálogo o pedido retomado del borrador). Trazar sobre el ori | Mensaje (lógica) | mensaje | src/lib/paquete-arte/diseno.ts:284 | Pedido (panel), Logotipo | se queda |
| {…}: la ficha no trae hilos con color, así que no hay paleta a la que reducir. La reducción la hace Diseño en Wilcom (Pr | Mensaje (lógica) | mensaje | src/lib/paquete-arte/diseno.ts:315 | Hoja de la prenda | se queda |
| No se pudo armar transformacion.png (la tira de qué se le hizo a la foto). | Mensaje (lógica) | mensaje | src/lib/paquete-arte/diseno.ts:327 | Momentos (Armar · Cerrar) | se queda |
| La ficha no trae medida por posición: los PNG van sin ppp ni milímetros y la carpeta dice 0x0mm. La medida la decide Dis | Mensaje (lógica) | mensaje | src/lib/paquete-arte/diseno.ts:373 | Hoja de la prenda | se queda |
| · {…} ppp al tamaño de bordado | Mensaje (lógica) | mensaje | src/lib/paquete-arte/diseno.ts:415 | Bordado (técnica) | se queda |
| {…}/ · logo.svg y logo.pdf: borrador automático, opcional | Mensaje (lógica) | mensaje | src/lib/paquete-arte/diseno.ts:419 | Logotipo | lista blanca: paquete para Diseño (archivos logo.svg, logo.pdf…): nombres de archivo, no vocabulario |
| Logotipo a tamano real: {…} x {…} mm con margen de {…} mm. Renderizado desde el vector. | Mensaje (lógica) | mensaje:Description | src/lib/paquete-arte/entregable.ts:316 | Logotipo | se queda |
| Secuencia de bordado y trims: el orden de las capas del SVG es por área, NO es una secuencia de producción. | Mensaje (lógica) | mensaje | src/lib/paquete-arte/hoja.ts:34 | Bordado (técnica) | se queda |
| Este paquete NO es un archivo de bordado terminado. Es el punto de partida que hoy se redibuja a mano. | Mensaje (lógica) | mensaje | src/lib/paquete-arte/hoja.ts:37 | Bordado (técnica) | se queda |
| Fuente para zoom extremo: logo.svg (se vuelve a pintar a cualquier escala). El PNG es su render. | Mensaje (lógica) | mensaje | src/lib/paquete-arte/hoja.ts:111 | Logotipo | lista blanca: paquete para Diseño (archivos logo.svg, logo.pdf…): nombres de archivo, no vocabulario |
| logo.svg · {…} × {…} mm: arte de {…} × {…} mm, | Mensaje (lógica) | mensaje | src/lib/paquete-arte/hoja.ts:116 | Logotipo | lista blanca: paquete para Diseño (archivos logo.svg, logo.pdf…): nombres de archivo, no vocabulario |
| Sin logo.svg: el arte de esta carpeta NO es vectorial. | Mensaje (lógica) | mensaje | src/lib/paquete-arte/hoja.ts:120 | Logotipo | lista blanca: paquete para Diseño (archivos logo.svg, logo.pdf…): nombres de archivo, no vocabulario |
| sin ppp: la ficha no trae medida | Mensaje (lógica) | mensaje | src/lib/paquete-arte/hoja.ts:125 | Hoja de la prenda | se queda |
| PENDIENTES · LEER ANTES DE BORDAR ({…}) | Mensaje (lógica) | mensaje:titulo | src/lib/paquete-arte/hoja.ts:147 | Bordado (técnica) | se queda |
| El logotipo, a tamaño real | Mensaje (lógica) | mensaje:titulo | src/lib/paquete-arte/hoja.ts:169 | Logotipo | se queda |
| Arte vectorial para digitalización de bordado | Mensaje (lógica) | mensaje:asunto | src/lib/paquete-arte/hoja.ts:294 | Bordado (técnica) | se queda |
| EL LOGOTIPO | Mensaje (lógica) | mensaje | src/lib/paquete-arte/hoja.ts:346 | Logotipo | se queda |
| Arte NO vectorial para digitalización de bordado | Mensaje (lógica) | mensaje:asunto | src/lib/paquete-arte/hoja.ts:505 | Bordado (técnica) | se queda |
| PENDIENTES · LEER ANTES DE BORDAR ({…}) | Mensaje (lógica) | mensaje | src/lib/paquete-arte/hoja.ts:532 | Bordado (técnica) | se queda |
| logo.svg y logo-planos.png van como referencia técnica, sin verificar: no calcar de ellos. | Mensaje (lógica) | mensaje | src/lib/paquete-arte/salidas.ts:72 | Logotipo | lista blanca: paquete para Diseño (archivos logo.svg, logo.pdf…): nombres de archivo, no vocabulario |
| Las posiciones de la ficha piden {…} medidas distintas; el PNG se escaló a la de {…} ({…} × {…} cm). | Mensaje (lógica) | mensaje | src/lib/paquete-arte/sin-vector.ts:92 | Hoja de la prenda | se queda |
| La ficha no trae medida: el PNG no declara ppp ni milímetros, sólo píxeles. La medida la decide Diseño. | Mensaje (lógica) | mensaje | src/lib/paquete-arte/sin-vector.ts:163 | Hoja de la prenda | se queda |
| PANELES 1 A 3: ARCHIVO DEL CLIENTE. PANEL 4: VECTOR CANONICO (LOGO.SVG), LA MEDIDA QUE MANDA. | Mensaje (lógica) | mensaje | src/lib/paquete-arte/transformacion.ts:202 | Logotipo | lista blanca: paquete para Diseño (archivos logo.svg, logo.pdf…): nombres de archivo, no vocabulario |
| {…} prendas del pedido | Mensaje (lógica) | mensaje | src/lib/paqueteria.ts:221 | Pedido (panel) | se queda |
| Falta el peso del pedido: sin él no se sabe cuántas cajas salen ni cuántos fletes se cobran. | Mensaje (lógica) | mensaje:aviso | src/lib/paqueteria.ts:294 | Pedido (panel) | se queda |
| Confírmalo con la paquetería antes de cerrar el pedido: si se pasa de peso, la caja regresa. | Mensaje (lógica) | mensaje | src/lib/paqueteria.ts:302 | Pedido (panel), Momentos (Armar · Cerrar) | se queda |
| Al pedido {…} le faltan {…} por surtir y va a domicilio del cliente. | Mensaje (lógica) | mensaje | src/lib/paqueteria.ts:567 | Pedido (panel) | se queda |
| Todavía no se surte {…} {…} de este pedido. | Mensaje (lógica) | mensaje | src/lib/paqueteria.ts:579 | Pedido (panel) | se queda |
| Cómo queda bordada · {…} · tallas {…} | PDF del pedido | mensaje | src/lib/pdf/bloques-render.ts:22 | Bordado (técnica) | se queda |
| Cómo queda con sus logotipos · tallas {…} | PDF del pedido | mensaje | src/lib/pdf/bloques-render.ts:23 | Logotipo | se queda |
| LOGO DEL CLIENTE | PDF del pedido | mensaje:logoNombre | src/lib/pdf/ejemplo.ts:68 | Logotipo | lista blanca: pedido de ejemplo para las pruebas del PDF |
| Bordado dry action | PDF del pedido | mensaje:tipo | src/lib/pdf/ejemplo.ts:71 | Bordado (técnica) | se queda |
| el pedido | PDF del pedido | mensaje:etiqueta | src/lib/pdf/ejemplo.ts:103 | Pedido (panel) | se queda |
| logotipo sobre fondo claro | PDF del pedido | mensaje:etiqueta | src/lib/pdf/ejemplo.ts:143 | Logotipo | se queda |
| El fondo es blanco liso y rodea al logotipo por los cuatro lados. | PDF del pedido | mensaje:razon | src/lib/pdf/ejemplo.ts:150 | Logotipo | se queda |
| Estas advertencias se midieron con umbrales que todavía no confirma Bordado. | PDF del pedido | mensaje:mensaje | src/lib/pdf/ejemplo.ts:192 | Bordado (técnica) | se queda |
| Bordado dry action | PDF del pedido | mensaje:tecnica | src/lib/pdf/ejemplo.ts:204 | Bordado (técnica) | se queda |
| Acepto que el bordado se hará tal como lo vi en pantalla y con las cantidades revisadas. | PDF del pedido | mensaje:texto | src/lib/pdf/ejemplo.ts:298 | Bordado (técnica) | se queda |
| logotipo sobre playera oscura | PDF del pedido | mensaje:etiqueta | src/lib/pdf/ejemplo.ts:342 | Logotipo | se queda |
| Bordado clásico | PDF del pedido | mensaje:tecnica | src/lib/pdf/ejemplo.ts:388 | Bordado (técnica) | se queda |
| Sin bordado | PDF del pedido | mensaje | src/lib/pdf/escena-del-pdf.ts:131 | Bordado (técnica) | se queda |
| POR CONFIRMAR | PDF del pedido | mensaje | src/lib/pdf/generar.ts:84 | Procedencia | cambiado (antes «marca impresa DEMO») |
| Pedido {…} | PDF del pedido | mensaje | src/lib/pdf/generar.ts:528 | Pedido (panel) | se queda |
| Comprobante de pedido de {…} | PDF del pedido | mensaje | src/lib/pdf/generar.ts:530 | Pedido (panel) | se queda |
| El logotipo {…} de {…} del cliente, en vectores, en milímetros y a la medida final. Cada <g> es un color y lleva su hilo | PDF del pedido | mensaje:description | src/lib/pdf/generar.ts:567 | Logotipo | se queda |
| El pedido completo y canónico: cliente, partidas, montos del servidor, la ficha y el arte de CADA logotipo, y la evidenc | PDF del pedido | mensaje:description | src/lib/pdf/generar.ts:582 | Pedido (panel), Logotipo, Hoja de la prenda | se queda |
| Por medio del presente, hago constar que he leído y revisado todos y cada uno de los conceptos que se describen y ampara | PDF del pedido | mensaje | src/lib/pdf/hoja-de-pedido-erp.ts:165 | Pedido (panel), Personalizar logotipo, Logotipo | se queda |
| Pedido {…} | PDF del pedido | mensaje | src/lib/pdf/hoja-de-pedido-erp.ts:299 | Pedido (panel) | se queda |
| SUPER FAST | PDF del pedido | mensaje | src/lib/pdf/hoja-de-pedido-erp.ts:310 | Pedido Fast | se queda |
| Pedido | PDF del pedido | mensaje | src/lib/pdf/hoja-de-pedido-erp.ts:334 | Pedido (panel) | se queda |
| Sin imagen del logotipo | PDF del pedido | mensaje | src/lib/pdf/hoja-de-pedido-erp.ts:417 | Logotipo | se queda |
| IMPORTE TOTAL DEL PEDIDO | PDF del pedido | mensaje | src/lib/pdf/hoja-de-pedido-erp.ts:486 | Pedido (panel) | se queda |
| Pedido: | PDF del pedido | mensaje | src/lib/pdf/hoja-de-pedido-erp.ts:502 | Pedido (panel) | se queda |
| Rastrea el avance del envío de tu pedido en | PDF del pedido | mensaje | src/lib/pdf/hoja-de-pedido-erp.ts:505 | Pedido (panel) | se queda |
| Pedido {…} | PDF del pedido | mensaje | src/lib/pdf/hoja-de-pedido-erp.ts:575 | Pedido (panel) | se queda |
| SUPER FAST | PDF del pedido | mensaje | src/lib/pdf/hoja-de-pedido-erp.ts:590 | Pedido Fast | se queda |
| Pedido | PDF del pedido | mensaje | src/lib/pdf/hoja-de-pedido-erp.ts:624 | Pedido (panel) | se queda |
| Complemento del pedido {…} | PDF del pedido | mensaje | src/lib/pdf/hoja-de-pedido-erp.ts:648 | Pedido (panel) | se queda |
| IMPORTE TOTAL DEL PEDIDO | PDF del pedido | mensaje | src/lib/pdf/hoja-de-pedido-erp.ts:769 | Pedido (panel) | se queda |
| Pedido: | PDF del pedido | mensaje | src/lib/pdf/hoja-de-pedido-erp.ts:785 | Pedido (panel) | se queda |
| Rastrea el avance del envío de tu pedido en | PDF del pedido | mensaje | src/lib/pdf/hoja-de-pedido-erp.ts:787 | Pedido (panel) | se queda |
| UNITAM_hoja_del_pedido_{…}_{…}.pdf | PDF del pedido | mensaje | src/lib/pdf/hoja-resumida.ts:41 | Pedido (panel) | se queda |
| Hoja del pedido · {…} | PDF del pedido | mensaje | src/lib/pdf/hoja-resumida.ts:84 | Pedido (panel) | se queda |
| Hoja del pedido firmada | PDF del pedido | mensaje | src/lib/pdf/hoja-resumida.ts:88 | Pedido (panel) | se queda |
| Hoja del pedido (resumen) | PDF del pedido | mensaje | src/lib/pdf/hoja-resumida.ts:95 | Pedido (panel) | se queda |
| Bordados | PDF del pedido | mensaje | src/lib/pdf/hoja-resumida.ts:203 | Bordado (técnica) | se queda |
| Huellas de la evidencia · imagen {…} · pedido {…} | PDF del pedido | mensaje | src/lib/pdf/hoja-resumida.ts:268 | Pedido (panel) | se queda |
| Los del logotipo {…} en el catálogo del NT | PDF del pedido | mensaje:valor | src/lib/pdf/orden-de-produccion.ts:85 | Logotipo | se queda |
| Ver «Hilos por logotipo» al final de esta orden | PDF del pedido | mensaje:valor | src/lib/pdf/orden-de-produccion.ts:87 | Logotipo | se queda |
| No aplica: el logotipo ya está en el NT | PDF del pedido | mensaje:valor | src/lib/pdf/orden-de-produccion.ts:93 | Logotipo | se queda |
| El pedido no trae sucursal. | PDF del pedido | mensaje | src/lib/pdf/orden-de-produccion.ts:114 | Pedido (panel) | se queda |
| El pedido no trae partidas. | PDF del pedido | mensaje:texto | src/lib/pdf/orden-de-produccion.ts:126 | Pedido (panel) | se queda |
| Logotipo | PDF del pedido | mensaje | src/lib/pdf/orden-de-produccion.ts:191 | Logotipo | se queda |
| Así se va a bordar | PDF del pedido | mensaje | src/lib/pdf/orden-de-produccion.ts:198 | Bordado (técnica) | se queda |
| El pedido no guarda la imagen que viaja al NT. | PDF del pedido | mensaje | src/lib/pdf/orden-de-produccion.ts:206 | Pedido (panel) | se queda |
| Bordado {…} · {…} | PDF del pedido | mensaje:titulo | src/lib/pdf/orden-de-produccion.ts:215 | Bordado (técnica) | se queda |
| Esta partida no lleva bordado. | PDF del pedido | mensaje:texto | src/lib/pdf/orden-de-produccion.ts:218 | Bordado (técnica) | se queda |
| · logotipo {…} de {…} | PDF del pedido | mensaje | src/lib/pdf/orden-de-produccion.ts:229 | Logotipo | se queda |
| Hilos{…}{…}: el mapa de hilos no está en el pedido. | PDF del pedido | mensaje:texto | src/lib/pdf/orden-de-produccion.ts:237 | Pedido (panel) | se queda |
| Hilos por logotipo | PDF del pedido | mensaje:titulo | src/lib/pdf/orden-de-produccion.ts:253 | Logotipo | se queda |
| Por confirmar | PDF del pedido | mensaje:"por-confirmar" | src/lib/pdf/partida-digitalizaciones.ts:54 | Procedencia | se queda |
| Los cargos marcados «Por confirmar» o «Por cotizar» no suman al total: Diseño confirmará el monto antes de producir. | PDF del pedido | mensaje | src/lib/pdf/partida-digitalizaciones.ts:61 | Procedencia | se queda |
| {…}, Así se va a bordar | PDF del pedido | mensaje | src/lib/pdf/pedido-json.ts:70 | Bordado (técnica) | se queda |
| Así se va a bordar | PDF del pedido | mensaje | src/lib/pdf/pedido-json.ts:78 | Bordado (técnica) | se queda |
| El pedido no trae parámetros firmados, así que no consta de dónde salió el total. | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:159 | Pedido (panel) | se queda |
| Lo que va impreso arriba es la huella del adjunto pedido.json. La huella del PDF se calcula | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:191 | Pedido (panel) | se queda |
| sobre el archivo ya cerrado y se guarda junto al pedido. | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:192 | Pedido (panel) | se queda |
| Adjuntos recuperables desde el panel del visor: {…}pedido.json (el pedido completo, para volver a procesarlo sin nosotro | PDF del pedido | mensaje:texto | src/lib/pdf/secciones.ts:204 | Pedido (panel) | se queda |
| Comprobante de pedido | PDF del pedido | mensaje:titulo | src/lib/pdf/secciones.ts:221 | Pedido (panel) | se queda |
| {…} (el vector de cada logotipo, en milímetros y a la medida final) y | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:233 | Logotipo | se queda |
| SHA-256 de pedido.json | PDF del pedido | mensaje:etiqueta | src/lib/pdf/secciones.ts:245 | Pedido (panel) | se queda |
| SHA-256 de pedido.json | PDF del pedido | mensaje:etiqueta | src/lib/pdf/secciones.ts:247 | Pedido (panel) | se queda |
| El pedido se levantó sin clave de cliente. | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:261 | Pedido (panel) | se queda |
| El pedido se levantó sin nombre de cliente. | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:262 | Pedido (panel) | se queda |
| No quedó registrado quién levantó el pedido. | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:274 | Pedido (panel) | se queda |
| El pedido no trae partidas. | PDF del pedido | mensaje:texto | src/lib/pdf/secciones.ts:289 | Pedido (panel) | se queda |
| Tela por confirmar | PDF del pedido | mensaje:valor | src/lib/pdf/secciones.ts:308 | Procedencia | se queda |
| Transformación del logotipo | PDF del pedido | mensaje:titulo | src/lib/pdf/secciones.ts:378 | Logotipo | se queda |
| Este pedido no lleva arte del cliente: no hay logotipo que transformar. | PDF del pedido | mensaje:texto | src/lib/pdf/secciones.ts:382 | Pedido (panel), Logotipo | se queda |
| Logotipo | PDF del pedido | mensaje:etiqueta | src/lib/pdf/secciones.ts:398 | Logotipo | se queda |
| El arte lo trajo el cliente y todavía no tiene folio en el catálogo de logotipos del ERP. | PDF del pedido | mensaje:porque | src/lib/pdf/secciones.ts:408 | Logotipo | se queda |
| La ficha de este logotipo no trae técnica. | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:411 | Logotipo, Hoja de la prenda | se queda |
| La ficha de este logotipo no trae tamaño. | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:416 | Logotipo, Hoja de la prenda | se queda |
| Este logotipo no llegó al documento con vector, así que no hay qué adjuntar. | PDF del pedido | mensaje:porque | src/lib/pdf/secciones.ts:430 | Logotipo | se queda |
| El proceso de la imagen no quedó registrado en este pedido. | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:438 | Pedido (panel) | se queda |
| {…} Pasa, por ejemplo, cuando el pedido se retomó de un borrador de la tablet: esas imágenes no se guardan en el borrado | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:465 | Pedido (panel) | se queda |
| {…} Este logotipo salió del catálogo y no pasó por el procesamiento de imagen. | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:466 | Logotipo | se queda |
| Así lo dejamos · el logotipo recortado y limpio{…} | PDF del pedido | mensaje:pie | src/lib/pdf/secciones.ts:485 | Logotipo | se queda |
| Así se va a bordar · la simulación con puntada{…} | PDF del pedido | mensaje:pie | src/lib/pdf/secciones.ts:491 | Bordado (técnica) | se queda |
| Así se va a bordar | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:509 | Bordado (técnica) | se queda |
| Así se va a bordar: la simulación con puntada no se generó para este logotipo. | PDF del pedido | mensaje:texto | src/lib/pdf/secciones.ts:522 | Logotipo, Bordado (técnica) | se queda |
| Cuál logotipo es éste ({…} de {…}) | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:552 | Logotipo | se queda |
| Cuál logotipo es éste | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:552 | Logotipo | se queda |
| De este logotipo no llegó ni el arte compilado ni la ficha: no hay transformación que contar. | PDF del pedido | mensaje:texto | src/lib/pdf/secciones.ts:562 | Logotipo, Hoja de la prenda | se queda |
| 00-original: no se conservó la imagen original en la ficha. | PDF del pedido | mensaje:texto | src/lib/pdf/secciones.ts:583 | Hoja de la prenda | se queda |
| 01-recorte · el logotipo encuadrado y enderezado. Es la referencia contra la que se mide la fidelidad | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:594 | Logotipo | se queda |
| 01-recorte: no se conservó el recorte en la ficha. | PDF del pedido | mensaje:texto | src/lib/pdf/secciones.ts:600 | Hoja de la prenda | se queda |
| Detección del logotipo dentro de la foto | PDF del pedido | mensaje:titulo | src/lib/pdf/secciones.ts:608 | Logotipo | se queda |
| aproximada (el logotipo venía sobre tela curva) | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:636 | Logotipo | se queda |
| El sello de fidelidad no dice "fiel", dice "{…}". Revisar el vector antes de mandarlo a bordar. | PDF del pedido | mensaje:texto | src/lib/pdf/secciones.ts:711 | Bordado (técnica) | se queda |
| Ficha de logotipo | PDF del pedido | mensaje:titulo | src/lib/pdf/secciones.ts:781 | Logotipo, Hoja de la prenda | se queda |
| Lo que la ficha del logotipo {…} NO da por validado | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:792 | Logotipo, Hoja de la prenda | se queda |
| Lo que la ficha NO da por validado | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:793 | Hoja de la prenda | se queda |
| Transformación del logotipo {…} de {…} | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:814 | Logotipo | se queda |
| Transformación del logotipo | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:815 | Logotipo | se queda |
| Este pedido no lleva bordado. | PDF del pedido | mensaje:texto | src/lib/pdf/secciones.ts:868 | Pedido (panel), Bordado (técnica) | se queda |
| Qué va bordado, en qué prenda, en qué talla y DÓNDE | PDF del pedido | mensaje:titulo | src/lib/pdf/secciones.ts:872 | Bordado (técnica) | se queda |
| Logotipo o texto | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:873 | Logotipo | se queda |
| Hay arte del cliente en este pedido: dispara digitalización y pasa por el compilador. | PDF del pedido | mensaje:texto | src/lib/pdf/secciones.ts:886 | Pedido (panel) | se queda |
| · logotipo {…} de {…} | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:896 | Logotipo | se queda |
| Bordado | PDF del pedido | mensaje:titulo | src/lib/pdf/secciones.ts:923 | Bordado (técnica) | se queda |
| Logotipo | PDF del pedido | mensaje | src/lib/pdf/secciones.ts:1083 | Logotipo | se queda |
| «{…}» es un cargo por confirmar: su tarifa todavía no sale de una fuente de UNITAM. | PDF del pedido | mensaje:texto | src/lib/pdf/secciones.ts:1114 | Procedencia | cambiado (antes ««…» es un cargo DEMO: su tarifa no sale de ninguna fuente documentada de UNITAM.») |
| Bordados | PDF del pedido | mensaje:etiqueta | src/lib/pdf/secciones.ts:1124 | Bordado (técnica) | se queda |
| Logotipos bordados | PDF del pedido | mensaje:etiqueta | src/lib/pdf/secciones.ts:1136 | Logotipo, Bordado (técnica) | se queda |
| Peso del pedido | PDF del pedido | mensaje:etiqueta | src/lib/pdf/secciones.ts:1140 | Pedido (panel) | se queda |
| Peso del pedido | PDF del pedido | mensaje:etiqueta | src/lib/pdf/secciones.ts:1145 | Pedido (panel) | se queda |
| SuperFast | PDF del pedido | mensaje:etiqueta | src/lib/pdf/secciones.ts:1179 | Pedido Fast | se queda |
| Este pedido no trae firma. | PDF del pedido | mensaje:texto | src/lib/pdf/secciones.ts:1273 | Pedido (panel) | se queda |
| Parámetros del pedido | PDF del pedido | mensaje:etiqueta | src/lib/pdf/secciones.ts:1309 | Pedido (panel) | se queda |
| Este pedido no trae evidencia de firma armada. | PDF del pedido | mensaje:texto | src/lib/pdf/secciones.ts:1331 | Pedido (panel) | se queda |
| El pedido con precios, el logotipo y la firma. | PDF del pedido | mensaje:detalle | src/lib/pdf/tipo-de-documento.ts:25 | Pedido (panel), Logotipo | se queda |
| Prendas, tallas, bordados e hilos. Sin precios. | PDF del pedido | mensaje:detalle | src/lib/pdf/tipo-de-documento.ts:30 | Bordado (técnica) | se queda |
| Vaciar pedido | Mensaje (lógica) | mensaje:que | src/lib/pedido-erp.tsx:571 | Pedido (panel) | cambiado (antes «Vaciar carrito (deshacer)») |
| {…} El pedido no se levantó y no hay folio. | Mensaje (lógica) | mensaje:mensaje | src/lib/pedido-solicitud.ts:290 | Pedido (panel) | se queda |
| Folio de ese pedido: {…}. | Mensaje (lógica) | mensaje | src/lib/pedido-solicitud.ts:309 | Pedido (panel) | se queda |
| El pedido trae prendas dañadas. | Mensaje (lógica) | mensaje:motivo | src/lib/personalizacion-partida.ts:297 | Pedido (panel) | se queda |
| El artículo es edición México: no acepta logotipos. | Mensaje (lógica) | mensaje:que | src/lib/personalizacion-partida.ts:369 | Logotipo | se queda |
| Falta elegir el logotipo. | Mensaje (lógica) | mensaje:que | src/lib/personalizacion-partida.ts:374 | Logotipo | se queda |
| No se puede elegir un logotipo de otra sucursal. | Mensaje (lógica) | mensaje:que | src/lib/personalizacion-partida.ts:382 | Logotipo | se queda |
| El logotipo no trae ancho o alto: no se puede revisar si cabe en la posición. | Mensaje (lógica) | mensaje:que | src/lib/personalizacion-partida.ts:399 | Logotipo | se queda |
| Favor de verificar las impresiones y bordados: algunos logotipos no tienen precio asignado. | Mensaje (lógica) | mensaje | src/lib/personalizacion-partida.ts:434 | Logotipo, Bordado (técnica) | se queda |
| Quitar este logotipo quita el estilo {…} completo: se van también {…} elemento(s) más de esta partida. | Mensaje (lógica) | mensaje | src/lib/personalizacion-partida.ts:469 | Logotipo | se queda |
| Partida {…}: el logotipo {…} en {…} no tiene lista de precios. | Mensaje (lógica) | mensaje | src/lib/personalizacion-partida.ts:545 | Logotipo | se queda |
| No tenemos el catálogo de precios de bordado por tamaño, así que el precio del logotipo no se puede prometer todavía. | Mensaje (lógica) | mensaje | src/lib/personalizacion-partida.ts:559 | Logotipo, Bordado (técnica) | se queda |
| UscManualMedidas.cs:202 — NuevoTamanoImg(350, ...); ver conocimiento/logotipo/00-REPORTE.md §A.3 y el comentario de cabe | Mensaje (lógica) | mensaje:cita | src/lib/porque-del-ajuste.ts:70 | Logotipo | se queda |
| El ERP no separa el fondo por sí solo: el contorno se marca a mano, clic por clic, sobre la foto — en todo su código no  | Mensaje (lógica) | mensaje:porque | src/lib/porque-del-ajuste.ts:83 | Logotipo | se queda |
| El polígono del contorno se calcula solo, siguiendo el borde de la máscara. En el ERP ese mismo polígono se construye a  | Mensaje (lógica) | mensaje:porque | src/lib/porque-del-ajuste.ts:94 | Logotipo | se queda |
| ManualMedidasEditor.cs:2495-2522 — el botón Recortar recorta el bounding box del polígono; ver conocimiento/logotipo/00- | Mensaje (lógica) | mensaje:cita | src/lib/porque-del-ajuste.ts:105 | Logotipo | se queda |
| La posición manda sobre la medida: un bordado no puede pedir más aro —o más centímetros— de los que esa posición admite  | Mensaje (lógica) | mensaje:porque | src/lib/porque-del-ajuste.ts:115 | Logotipo, Bordado (técnica) | se queda |
| Se elige el aro más chico donde el logotipo cabe, no el más grande disponible: es la misma regla que usa el ERP al queda | Mensaje (lógica) | mensaje:porque | src/lib/porque-del-ajuste.ts:127 | Logotipo, Bordado (técnica) | se queda |
| ManualMedidasEditor.cs:760-792 — this.aro = listArosPosc.Min(); ver conocimiento/logotipo/00-REPORTE.md §A.10. | Mensaje (lógica) | mensaje:cita | src/lib/porque-del-ajuste.ts:128 | Logotipo | se queda |
| El ERP nunca achica un logotipo: cuando el arte pide más espacio del que hay en el aro o en la posición elegida, se deti | Mensaje (lógica) | mensaje:porque | src/lib/porque-del-ajuste.ts:139 | Logotipo, Bordado (técnica) | se queda |
| No hay tamaño fijo de logotipo: la posición pone el tope —pecho, aro de 13 cm; manga, 11; espalda, el aro 28 del ERP— y  | Mensaje (lógica) | mensaje:porque | src/lib/porque-del-ajuste.ts:151 | Logotipo | se queda |
| El arte llegó más chico que el tope de su posición y se agrandó hasta llenarlo, conservando la proporción: el logotipo v | Mensaje (lógica) | mensaje:porque | src/lib/porque-del-ajuste.ts:162 | Logotipo | se queda |
| Al agrandar, cada píxel del archivo original se estira sobre más tela. Se agranda igual —así lo decidió Diego el 2026-10 | Mensaje (lógica) | mensaje:porque | src/lib/porque-del-ajuste.ts:172 | Bordado (técnica) | se queda |
| El umbral de 30 px/cm (≈ 76 ppp) es criterio nuestro, derivado de la línea más fina bordable (1 mm, bordabilidad.json):  | Mensaje (lógica) | mensaje:pendiente | src/lib/porque-del-ajuste.ts:174 | Bordado (técnica) | se queda |
| La medida se corta a un decimal, no se redondea, porque redondear hacia arriba agrandaría el logotipo una décima que nad | Mensaje (lógica) | mensaje:porque | src/lib/porque-del-ajuste.ts:184 | Logotipo, Bordado (técnica) | se queda |
| La clave se pone sola solo cuando el catálogo deja una única combinación posible de técnica y tamaño: es lo mismo que ha | Mensaje (lógica) | mensaje:porque | src/lib/porque-del-ajuste.ts:195 | Bordado (técnica) | se queda |
| AccionesLogotipos.cs:1361-1367 — cuando el filtro deja una sola opción, el ERP la pone solo (Spu_SolLogObtieneTamanoLogo | Mensaje (lógica) | mensaje:cita | src/lib/porque-del-ajuste.ts:196 | Logotipo | se queda |
| Los colores de hilo salen del mismo algoritmo que usa el botón AutoCompletar Hilos del ERP —ColorThief con corte de medi | Mensaje (lógica) | mensaje:porque | src/lib/porque-del-ajuste.ts:206 | Logotipo | se queda |
| ImageColorDetector.GetColorPalette(bmp, N); ver conocimiento/logotipo/00-REPORTE.md §A.9 y el puerto en src/lib/colorthi | Mensaje (lógica) | mensaje:cita | src/lib/porque-del-ajuste.ts:207 | Logotipo | se queda |
| El arte sale como PNG con canal alfa, fondo transparente y recortado al contenido, porque así es como está el arte ya di | Mensaje (lógica) | mensaje:porque | src/lib/porque-del-ajuste.ts:220 | Logotipo, Bordado (técnica) | se queda |
| Medición directa de 210 archivos del blob de producción (urlArteLogo en src/lib/logos-norte-url.ts): PNG colorType 6 con | Mensaje (lógica) | mensaje:cita | src/lib/porque-del-ajuste.ts:221 | Logotipo | lista blanca: cita la ruta de un archivo del repositorio |
| Al arte ya recortado se le aplica una textura de puntada para poder elegir los hilos —y firmar— viendo algo que se parec | Mensaje (lógica) | mensaje:porque | src/lib/porque-del-ajuste.ts:232 | Bordado (técnica) | se queda |
| La textura es una SIMULACIÓN nuestra, no el resultado de una máquina de bordar: la puntada definitiva la produce el tall | Mensaje (lógica) | mensaje:pendiente | src/lib/porque-del-ajuste.ts:234 | Bordado (técnica) | se queda |
| LOGOTIPO ESPALDA CENTRADO | Mensaje (lógica) | mensaje | src/lib/posicion-principal.ts:123 | Logotipo | se queda |
| El ERP no tiene una posición de logotipo en esta zona para esta prenda. | Mensaje (lógica) | mensaje | src/lib/posicion-principal.ts:181 | Logotipo | se queda |
| La posición {…} no tiene medida configurada para la talla {…}. Hay que elegir otra posición o preguntar a Bordados antes | Mensaje (lógica) | mensaje:porQueNo | src/lib/posicion-talla.ts:323 | Bordado (técnica) | se queda |
| El logotipo mide {…} cm de su lado más largo y en esta posición solo entra un aro de {…} cm. | Mensaje (lógica) | mensaje:que | src/lib/posicion-talla.ts:375 | Logotipo | se queda |
| El logotipo mide {…} cm de ancho y el aro de esta posición es de {…} cm. | Mensaje (lógica) | mensaje:que | src/lib/posicion-talla.ts:382 | Logotipo | se queda |
| El logotipo mide {…} cm de alto y en esta posición caben {…} cm. | Mensaje (lógica) | mensaje:que | src/lib/posicion-talla.ts:386 | Logotipo | se queda |
| El logotipo mide {…} cm de ancho y en esta posición caben {…} cm. | Mensaje (lógica) | mensaje:que | src/lib/posicion-talla.ts:392 | Logotipo | se queda |
| El logotipo mide {…} cm de alto y el aro de esta posición es de {…} cm. | Mensaje (lógica) | mensaje:que | src/lib/posicion-talla.ts:396 | Logotipo | se queda |
| El logotipo mide {…} cm de ancho y en esta posición caben {…} cm. | Mensaje (lógica) | mensaje:que | src/lib/posicion-talla.ts:402 | Logotipo | se queda |
| El logotipo mide {…} cm de alto y en esta posición caben {…} cm. | Mensaje (lógica) | mensaje:que | src/lib/posicion-talla.ts:406 | Logotipo | se queda |
| El texto «{…}» lleva {…} que este tipo de letra no puede bordar: {…}. Hay que quitarlo o elegir otro tipo de letra. | Mensaje (lógica) | mensaje | src/lib/posicion-talla.ts:475 | Bordado (técnica) | se queda |
| No hay texto que bordar. | Mensaje (lógica) | mensaje:porQueNo | src/lib/posicion-talla.ts:525 | Bordado (técnica) | se queda |
| Todavía no tenemos el catálogo de letras, así que no se puede decir cuánto va a medir el texto. Hay que preguntarlo a Bo | Mensaje (lógica) | mensaje:porQueNo | src/lib/posicion-talla.ts:530 | Bordado (técnica) | se queda |
| El texto {…} lleva caracteres que ese tipo de letra no puede bordar. | Mensaje (lógica) | mensaje | src/lib/posicion-talla.ts:608 | Bordado (técnica) | se queda |
| Todavía no tenemos la lista de hilos que admite este producto. Hay que confirmarla con Bordados antes de comprometer un  | Mensaje (lógica) | mensaje | src/lib/posicion-talla.ts:683 | Bordado (técnica) | se queda |
| Todavía no tenemos las medidas de esta posición talla por talla. No se promete un tamaño: hay que confirmarlo con Bordad | Mensaje (lógica) | mensaje | src/lib/posicion-talla.ts:716 | Pedido (panel), Bordado (técnica), Momentos (Armar · Cerrar) | se queda |
| La medida que se calcule aquí NO está verificada contra esta prenda: confírmala antes de cerrar. | Mensaje (lógica) | mensaje | src/lib/posiciones-de-la-prenda.ts:147 | Momentos (Armar · Cerrar) | se queda |
| El ERP exige al menos una posición de gorra para un logotipo de esta técnica, y | Mensaje (lógica) | mensaje | src/lib/posiciones-de-la-prenda.ts:208 | Logotipo | se queda |
| Este logotipo se rechazaría al darlo de alta. | Mensaje (lógica) | mensaje | src/lib/posiciones-de-la-prenda.ts:210 | Logotipo | se queda |
| Logotipo nuevo (su arte) | Mensaje (lógica) | mensaje | src/lib/presentacion-de-cobro.ts:135 | Logotipo | se queda |
| Su logotipo | Mensaje (lógica) | mensaje | src/lib/presentacion-de-cobro.ts:136 | Logotipo | cambiado (antes «logo CLAVE») |
| Logotipo «{…}» | Mensaje (lógica) | mensaje | src/lib/presentacion-de-cobro.ts:136 | Logotipo | se queda |
| Posición por confirmar | Mensaje (lógica) | mensaje | src/lib/presentacion-de-cobro.ts:148 | Procedencia | se queda |
| Texto bordado · {…} · «{…}» ({…} cm de letra) · sobre {…} | Mensaje (lógica) | mensaje | src/lib/presentacion-de-cobro.ts:154 | Bordado (técnica) | se queda |
| logotipo {…} | Mensaje (lógica) | mensaje | src/lib/presentacion-de-cobro.ts:201 | Logotipo | cambiado (antes «logo CLAVE») |
| logotipo {…} | Mensaje (lógica) | mensaje | src/lib/presentacion-de-cobro.ts:250 | Logotipo | cambiado (antes «logo CLAVE») |
| Ese logotipo ya está digitalizado en esa técnica y tamaño. | Mensaje (lógica) | mensaje:motivo | src/lib/presentacion-de-cobro.ts:280 | Logotipo | cambiado (antes «logo CLAVE») |
| Pedido Fast ({…} logotipo{…} · {…} digitalizaci{…}) · + IVA | Mensaje (lógica) | mensaje:texto | src/lib/presentacion-de-cobro.ts:319 | Pedido (panel), Logotipo, Pedido Fast | cambiado (antes «logo CLAVE») |
| Por confirmar | Mensaje (lógica) | mensaje | src/lib/presentacion-de-cobro.ts:386 | Procedencia | se queda |
| Reglas de posición de bordado (131, CSV de PRUEBA 1) | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:110 | Bordado (técnica) | se queda |
| Tamaños y precios de logotipo (39) | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:117 | Logotipo | se queda |
| Índice de logotipos (26 859) | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:124 | Logotipo | se queda |
| Arte publicado de logotipos (5 085) | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:131 | Logotipo | se queda |
| Volcado logos_norte del ERP · 2026-09-09 (el Excel vive fuera del repo) | Mensaje (lógica) | mensaje:fuente | src/lib/procedencia.ts:147 | Logotipo | se queda |
| Estatus del ciclo de pedido (27) | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:167 | Pedido (panel) | se queda |
| Tamaños de logotipo como los nombra la sucursal | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:257 | Logotipo | se queda |
| Si dos tamaños del mismo logo son dos digitalizaciones | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:308 | Logotipo | lista blanca: censo interno de procedencia (estado DEMO es su categoría); lo lee /datos |
| Prospecto y autorización de logotipo | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:337 | Logotipo | se queda |
| Factores de escala del bordado | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:360 | Bordado (técnica) | se queda |
| De ellos depende de qué tamaño se ve el bordado | Mensaje (lógica) | mensaje:bloquea | src/lib/procedencia.ts:364 | Bordado (técnica) | se queda |
| Tamaños de bordado (chico/mediano/grande) | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:367 | Bordado (técnica) | se queda |
| Cargo del pedido Fast $140 (hoy $0, sin artículo en el ERP) | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:388 | Pedido (panel), Pedido Fast | se queda |
| Medida del logotipo chico: 8 × 7.6 cm | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:423 | Logotipo | se queda |
| Claves por tamaño de logotipo (LG001A/C/B) | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:430 | Logotipo | se queda |
| Áreas de medida por tipo de logotipo (impreso y vinil) | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:444 | Logotipo | se queda |
| Las seis telas de muestra de bordado dry action | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:458 | Bordado (técnica) | se queda |
| Declarado en pantalla y en la ficha impresa; se retira al cargar pvcatcolor | Mensaje (lógica) | mensaje:bloquea | src/lib/procedencia.ts:483 | Hoja de la prenda | se queda |
| Máximo de bordado por posición y talla (5 782 posiciones, 53 466 combinaciones, 113 tipos) | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:486 | Bordado (técnica) | se queda |
| Telas de muestra por tipo de logotipo (1 689 pares art × clave, 8 tipos) | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:512 | Logotipo | se queda |
| El ERP filtra por tipo de logotipo, no por prenda; 3 filas con Cve_tela vacía | Mensaje (lógica) | mensaje:bloquea | src/lib/procedencia.ts:516 | Logotipo | se queda |
| Precios de logotipo LG* por lista (244 = 49 SKU × 6 listas) | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:548 | Logotipo | se queda |
| Posiciones de bordado por prenda: 120 tipos, 4 337 posiciones activas, medida por talla (41 272 filas) | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:555 | Bordado (técnica) | se queda |
| Textos bordados: 16 letras para prenda con su alto (7–22 mm) y el ancho de cada carácter (1 474 filas); colores de hilo  | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:564 | Bordado (técnica) | se queda |
| Cobro del texto bordado: LG006A $31.90 (1 texto) y LG007A $50.00 (textos 1 y 2) por pieza; FL DISTRIBUIDOR $0 | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:573 | Bordado (técnica) | se queda |
| son de Wilcom y de guías de digitalizadores, no del área de Bordado de UNITAM: | Mensaje (lógica) | mensaje | src/lib/procedencia.ts:625 | Bordado (técnica) | se queda |
| Resolución mínima del arte de origen (30 px por cm bordado, ≈ 76 ppp) | Mensaje (lógica) | mensaje:dato | src/lib/procedencia.ts:635 | Bordado (técnica) | se queda |
| El aviso de «puede verse borroso» al agrandar un logotipo sale de un umbral | Mensaje (lógica) | mensaje | src/lib/procedencia.ts:640 | Logotipo | se queda |
| propio, no del área de Bordado de UNITAM: avisa, nunca bloquea | Mensaje (lógica) | mensaje | src/lib/procedencia.ts:641 | Bordado (técnica) | se queda |
| para conservar la proporción del logotipo. | Mensaje (lógica) | mensaje | src/lib/propuesta-de-medida.ts:73 | Logotipo | se queda |
| Tu recuadro corta el logotipo; se usó el logotipo completo | Mensaje (lógica) | mensaje:corta | src/lib/recorte-manual.ts:119 | Logotipo | se queda |
| El sistema encontró el logotipo en otro lugar de la foto | Mensaje (lógica) | mensaje:"otro-lugar" | src/lib/recorte-manual.ts:120 | Logotipo | se queda |
| Toca para ir al estudio de bordado. | Mensaje (lógica) | mensaje:bordado | src/lib/reglas/catalogo.ts:80 | Bordado (técnica) | se queda |
| Resuélvelo en «¿Así va tu pedido?». | Mensaje (lógica) | mensaje:cerrar | src/lib/reglas/catalogo.ts:81 | Pedido (panel) | se queda |
| Lo que una edición dejó inválido en una línea: sin piezas, talla, corte, existencia, precio y lista no habilitada (prend | Mensaje (lógica) | mensaje:descripcion | src/lib/reglas/catalogo.ts:132 | Bordado (técnica) | se queda |
| Listas del cliente que sirven para la prenda pero no para el bordado (el bordado no tiene precio ahí). | Mensaje (lógica) | mensaje:descripcion | src/lib/reglas/catalogo.ts:177 | Bordado (técnica) | se queda |
| Elige otra lista para cobrar el bordado (por ejemplo MENUDEO) en el pedido. | Mensaje (lógica) | mensaje:como | src/lib/reglas/catalogo.ts:208 | Pedido (panel), Bordado (técnica) | cambiado (antes «… en el carrito.») |
| Tu logotipo no llegó a la tablet. Intenta de nuevo en un momento; si sigue igual, pide que lo suban desde la tablet. | Mensaje (lógica) | mensaje | src/lib/relay-logo.ts:753 | Logotipo | se queda |
| Bordado | RENO | mensaje | src/lib/reno.ts:213 | Bordado (técnica) | se queda |
| ¿Le pongo otro logotipo o te lo muestro ya puesto? | RENO | mensaje | src/lib/reno.ts:447 | Logotipo | se queda |
| Otro logotipo | RENO | mensaje | src/lib/reno.ts:452 | Logotipo | se queda |
| Cerrar el pedido | RENO | mensaje | src/lib/reno.ts:452 | Pedido (panel), Momentos (Armar · Cerrar) | se queda |
| Bordado | RENO | mensaje | src/lib/reno.ts:465 | Bordado (técnica) | se queda |
| Va, lo dejamos. ¿Otro logotipo o cerramos el pedido? | RENO | mensaje:texto | src/lib/reno.ts:473 | Pedido (panel), Logotipo | se queda |
| Otro logotipo | RENO | mensaje | src/lib/reno.ts:474 | Logotipo | se queda |
| Cerrar el pedido | RENO | mensaje | src/lib/reno.ts:474 | Pedido (panel), Momentos (Armar · Cerrar) | se queda |
| Listo, dupliqué el pedido: misma prenda, misma curva y los mismos bordados. Si era solo una prenda, dime cuál y lo ajust | RENO | mensaje:texto | src/lib/reno.ts:541 | Pedido (panel), Bordado (técnica) | se queda |
| El pedido completo no lo borro yo: eso se hace con el boton de inicio, que avisa lo que se pierde. Lo que si puedo es qu | RENO | mensaje:texto | src/lib/reno.ts:597 | Pedido (panel), Bordado (técnica), Inicio | se queda |
| Quita un logotipo | RENO | mensaje | src/lib/reno.ts:598 | Logotipo | se queda |
| Ahora mismo no hay ningún bordado puesto que quitar. | RENO | mensaje:texto | src/lib/reno.ts:608 | Bordado (técnica) | se queda |
| Otro logotipo | RENO | mensaje | src/lib/reno.ts:609 | Logotipo | se queda |
| Cerrar el pedido | RENO | mensaje | src/lib/reno.ts:609 | Pedido (panel), Momentos (Armar · Cerrar) | se queda |
| Quito los {…} bordados: {…}. La prenda queda limpia. | RENO | mensaje:texto | src/lib/reno.ts:614 | Bordado (técnica) | se queda |
| Otro logotipo | RENO | mensaje | src/lib/reno.ts:616 | Logotipo | se queda |
| Cerrar el pedido | RENO | mensaje | src/lib/reno.ts:616 | Pedido (panel), Momentos (Armar · Cerrar) | se queda |
| Quito el bordado de {…}. Lo demás queda como está. | RENO | mensaje:texto | src/lib/reno.ts:622 | Bordado (técnica) | se queda |
| Otro logotipo | RENO | mensaje | src/lib/reno.ts:624 | Logotipo | se queda |
| En {…} no hay bordado puesto. Los que hay están en {…}: toca el que quieras quitar. | RENO | mensaje:texto | src/lib/reno.ts:629 | Bordado (técnica) | se queda |
| ¿Cuál bordado quito? Toca la posición que sale. | RENO | mensaje:texto | src/lib/reno.ts:634 | Bordado (técnica) | se queda |
| Todavía no hay nada en el pedido que quitar. ¿Empezamos con una prenda? | RENO | mensaje:texto | src/lib/reno.ts:641 | Pedido (panel) | se queda |
| Claro. ¿Cuál quito? Toca la que sobra y la saco del pedido. | RENO | mensaje:texto | src/lib/reno.ts:646 | Pedido (panel) | se queda |
| Te llevo a la prenda. Cuando esté como lo quiere el cliente, toca GENERAR MI BORDADO PERSONALIZADO y la ves vista por vi | RENO | mensaje:texto | src/lib/reno.ts:753 | Personalizar logotipo, Bordado (técnica) | se queda |
| Vamos a revisar y cerrar. Ahí está el desglose con la foto de cada prenda, el IVA de la sucursal y la firma. | RENO | mensaje:texto | src/lib/reno.ts:766 | Momentos (Armar · Cerrar) | se queda |
| Perfecto. ¿Este pedido lleva bordado? | RENO | mensaje:texto | src/lib/reno.ts:772 | Pedido (panel), Bordado (técnica) | se queda |
| Entendido, sin bordado. Pasamos a revisar y cerrar el pedido. | RENO | mensaje:texto | src/lib/reno.ts:792 | Pedido (panel), Bordado (técnica), Momentos (Armar · Cerrar) | se queda |
| Para el bordado necesito primero la prenda: el tamaño y la posición se ven sobre ella. Dime qué prenda y de qué color, y | RENO | mensaje:texto | src/lib/reno.ts:801 | Logotipo, Bordado (técnica) | se queda |
| Reusé el logotipo que ya traía el pedido. | RENO | mensaje | src/lib/reno.ts:816 | Pedido (panel), Logotipo | se queda |
| Va: bordado en {…}. ¿Cuál logotipo quieres? Tócalo de la lista y lo dejo puesto en {…} de una vez. | RENO | mensaje | src/lib/reno.ts:825 | Logotipo, Bordado (técnica) | se queda |
| ¿Cuál logotipo quieres? Toca uno y en seguida te pregunto dónde va y de qué tamaño. | RENO | mensaje | src/lib/reno.ts:826 | Logotipo | se queda |
| Va. Te llevo a personalizar el logotipo. | RENO | mensaje:texto | src/lib/reno.ts:838 | Personalizar logotipo, Logotipo | se queda |
| No te entendí. En el bordado puedo: poner otro logotipo, cambiarlo de posición o de tamaño, quitar una prenda o llevarte | RENO | mensaje:texto | src/lib/reno.ts:898 | Logotipo, Bordado (técnica) | se queda |
| Otro logotipo | RENO | mensaje | src/lib/reno.ts:899 | Logotipo | se queda |
| Cerrar el pedido | RENO | mensaje | src/lib/reno.ts:899 | Pedido (panel), Momentos (Armar · Cerrar) | se queda |
| No te entendí. Aquí en el cierre puedo decirte el total, quitar una prenda, agregar otra o regresarte al bordado. | RENO | mensaje:texto | src/lib/reno.ts:905 | Bordado (técnica) | se queda |
| Estamos en el catálogo y llevas {…} piezas. Dime otra prenda o pasamos al bordado. | RENO | mensaje | src/lib/reno.ts:928 | Bordado (técnica) | se queda |
| Ya estamos en el bordado. Dime qué logotipo va y te pregunto dónde y de qué tamaño; o dímelo de corrido: «logotipo de IM | RENO | mensaje:texto | src/lib/reno.ts:936 | Logotipo, Bordado (técnica) | cambiado (antes ««logo de IMSS en espalda, grande»») |
| Ver sus logotipos | RENO | mensaje | src/lib/reno.ts:937 | Logotipo | se queda |
| No lleva bordado | RENO | mensaje | src/lib/reno.ts:937 | Bordado (técnica) | se queda |
| Estamos en revisar y cerrar. Aquí puedo decirte el total, quitar una prenda o agregar otra. La firma y el confirmar son  | RENO | mensaje:texto | src/lib/reno.ts:943 | Momentos (Armar · Cerrar) | se queda |
| No hay logotipos a nombre de {…} en el índice. | RENO | mensaje | src/lib/reno/cerebro.ts:186 | Logotipo | se queda |
| el pedido | RENO | mensaje:etiqueta | src/lib/reno/cerebro.ts:279 | Pedido (panel) | se queda |
| Cotizar no cambia el pedido ni consume folio. | RENO | mensaje:aviso | src/lib/reno/cerebro.ts:295 | Pedido (panel) | se queda |
| Bordado | RENO | mensaje | src/lib/reno/cerebro.ts:368 | Bordado (técnica) | se queda |
| Bordado | RENO | mensaje | src/lib/reno/cerebro.ts:368 | Bordado (técnica) | se queda |
| Quitar el bordado de {…} en {…} | RENO | mensaje:eco | src/lib/reno/cerebro.ts:381 | Bordado (técnica) | se queda |
| Quitar logotipo | RENO | mensaje:etiquetaSi | src/lib/reno/cerebro.ts:382 | Logotipo | se queda |
| Quitar {…}, {…} piezas, del pedido | RENO | mensaje:eco | src/lib/reno/cerebro.ts:392 | Pedido (panel) | se queda |
| ; bordados: {…} | RENO | mensaje | src/lib/reno/cerebro.ts:525 | Bordado (técnica) | se queda |
| ; sin bordado | RENO | mensaje | src/lib/reno/cerebro.ts:525 | Bordado (técnica) | se queda |
| personalizar logotipo | RENO | mensaje | src/lib/reno/cerebro.ts:551 | Personalizar logotipo, Logotipo | se queda |
| PEDIDO AHORA MISMO | RENO | mensaje | src/lib/reno/cerebro.ts:553 | Pedido (panel) | se queda |
| POSICIONES DE BORDADO (clave · nombre · máximo real) | RENO | mensaje | src/lib/reno/cerebro.ts:556 | Bordado (técnica) | se queda |
| LO QUE FALTA O HAY QUE SABER (reglas del pedido; guía al cliente para resolverlo, una a la vez) | RENO | mensaje | src/lib/reno/cerebro.ts:559 | Pedido (panel) | se queda |
| Lo que acabas de leer YA ES el pedido: no llames resumen_pedido para saber qué lleva ni qué ids usar. Llama resumen_pedi | RENO | mensaje | src/lib/reno/cerebro.ts:562 | Pedido (panel) | se queda |
| Ya quedó en el pedido y el cliente tiene Deshacer. Las lecturas de este mismo turno ya lo reflejan: pide resumen_pedido  | RENO | mensaje:nota | src/lib/reno/cerebro.ts:756 | Pedido (panel) | se queda |
| No pude identificar el objetivo. Usa resumen_pedido para ver los ids de partida y las posiciones, y vuelve a intentarlo. | RENO | mensaje:error | src/lib/reno/cerebro.ts:761 | Pedido (panel) | se queda |
| Busca en el índice de logotipos de la sucursal y devuelve clave, nombre y si su arte está publicado. Úsala para ofrecerl | RENO | mensaje:descripcion | src/lib/reno/herramientas.ts:102 | Logotipo, Bordado (técnica) | se queda |
| Nombre o clave del logotipo. Vacío significa «los del cliente actual». | RENO | mensaje | src/lib/reno/herramientas.ts:109 | Logotipo | se queda |
| Lee la base de conocimiento de la plataforma: proceso, reglas y preguntas frecuentes. Úsala cuando la duda sea de «cómo  | RENO | mensaje:descripcion | src/lib/reno/herramientas.ts:122 | Logotipo, Bordado (técnica) | se queda |
| Devuelve el pedido tal como está: partidas, tallas con cantidades, bordados con su posición y tamaño, cargos y totales d | RENO | mensaje:descripcion | src/lib/reno/herramientas.ts:155 | Pedido (panel), Bordado (técnica) | se queda |
| Cotiza en el servidor una o varias configuraciones hipotéticas y devuelve subtotal, IVA, total y desglose de cada una, s | RENO | mensaje:descripcion | src/lib/reno/herramientas.ts:164 | Pedido (panel) | se queda |
| Configuraciones a cotizar. Una sola con el pedido actual contesta «en cuánto va»; varias arman una tabla comparativa. | RENO | mensaje:description | src/lib/reno/herramientas.ts:175 | Pedido (panel) | se queda |
| Id de la partida, tal como lo devuelve resumen_pedido. | RENO | mensaje | src/lib/reno/herramientas.ts:195 | Pedido (panel) | se queda |
| Saca una partida completa del pedido, con sus tallas y sus bordados. ÁMBAR: antes de llamarla tienes que estar seguro de | RENO | mensaje:descripcion | src/lib/reno/herramientas.ts:215 | Pedido (panel), Bordado (técnica) | se queda |
| Duplica el pedido completo o una partida: misma prenda, misma curva, mismos bordados. Úsala para «quiero otro igual» o « | RENO | mensaje:descripcion | src/lib/reno/herramientas.ts:229 | Pedido (panel), Bordado (técnica) | se queda |
| Id de una partida. Si se omite, se duplica el pedido entero. | RENO | mensaje | src/lib/reno/herramientas.ts:236 | Pedido (panel) | se queda |
| Pone o cambia un bordado: qué logotipo, en qué posiciones y de qué tamaño, sobre las tallas de una partida. Úsala en cua | RENO | mensaje:descripcion | src/lib/reno/herramientas.ts:245 | Pedido (panel), Logotipo, Bordado (técnica) | se queda |
| Clave del logotipo, de buscar_logo. | RENO | mensaje | src/lib/reno/herramientas.ts:253 | Logotipo | se queda |
| Nombre del logotipo, para poder decirlo en voz alta. | RENO | mensaje | src/lib/reno/herramientas.ts:254 | Logotipo | se queda |
| Tamaño del bordado. | RENO | mensaje:description | src/lib/reno/herramientas.ts:263 | Bordado (técnica) | se queda |
| Técnica: Bordado, Impreso, Vinil, Parche. | RENO | mensaje | src/lib/reno/herramientas.ts:265 | Bordado (técnica) | se queda |
| Quita el bordado de una o varias posiciones de una partida. ÁMBAR: primero desambigua. Si el pedido trae más de un borda | RENO | mensaje:descripcion | src/lib/reno/herramientas.ts:274 | Pedido (panel), Logotipo, Bordado (técnica) | lista blanca: cita lo que dice el cliente, no lo que dice la pantalla |
| Claves de posición cuyo bordado sale. | RENO | mensaje:description | src/lib/reno/herramientas.ts:285 | Bordado (técnica) | se queda |
| Lleva la pantalla a donde corresponde: inicio (`bienvenida`), datos del cliente (`cliente`), prendas (`prendas`), person | RENO | mensaje:descripcion | src/lib/reno/herramientas.ts:319 | Personalizar logotipo, Logotipo, Bordado (técnica), Momentos (Armar · Cerrar), Inicio | cambiado (antes «bienvenida, cliente, prendas, bordado o cerrar · Quito el logo») |
| Eres RENO, el asistente de la plataforma de pedidos de UNITAM. Vives en el chat de la tablet del mostrador. Le hablas al | RENO | mensaje | src/lib/reno/sistema.ts:15 | Pedido (panel), Logotipo, Bordado (técnica) | se queda |
| Este pedido no genera digitalización: los logotipos son del catálogo, en su técnica y tamaño. | RENO | mensaje | src/lib/reno/situaciones.ts:85 | Pedido (panel), Logotipo | se queda |
| el logotipo {…} | RENO | mensaje | src/lib/reno/situaciones.ts:89 | Logotipo | se queda |
| Va en {…} lugares del pedido y se cobra una vez. | RENO | mensaje | src/lib/reno/situaciones.ts:97 | Pedido (panel) | se queda |
| Este pedido trae {…}: {…} | RENO | mensaje | src/lib/reno/situaciones.ts:100 | Pedido (panel) | se queda |
| viene de su registro. Este pedido va en {…}. Si me confirmas que le toca otra, la cambio y | RENO | mensaje | src/lib/reno/situaciones.ts:164 | Pedido (panel) | se queda |
| Listo, cambio el pedido a {…} y recalculo todo. Si algún modelo no se vende en esa lista te lo digo | RENO | mensaje | src/lib/reno/situaciones.ts:187 | Pedido (panel) | se queda |
| Los cargos que existen son tres, y todos se derivan del pedido: digitalización | RENO | mensaje | src/lib/reno/situaciones.ts:214 | Pedido (panel) | se queda |
| {…} + IVA una sola vez por logotipo, técnica y tamaño en todo el | RENO | mensaje | src/lib/reno/situaciones.ts:215 | Logotipo | se queda |
| pedido, no por prenda —un logotipo del catálogo en su misma técnica y tamaño no la paga; un arte | RENO | mensaje | src/lib/reno/situaciones.ts:216 | Pedido (panel), Logotipo | se queda |
| nuevo o un cambio de técnica (también de bordado a estampado) sí, y un cambio de tamaño lo confirma | RENO | mensaje | src/lib/reno/situaciones.ts:217 | Bordado (técnica) | se queda |
| Diseño—. El recorte de manga es gratis: se anota para producción, {…}. El pedido Fast | RENO | mensaje | src/lib/reno/situaciones.ts:218 | Pedido (panel), Pedido Fast | se queda |
| Puedo decirte cuáles trae este pedido. | RENO | mensaje | src/lib/reno/situaciones.ts:220 | Pedido (panel) | se queda |
| No tengo el inventario conectado, así que no puedo decirte cuántas piezas hay hoy. El pedido se levanta | RENO | mensaje | src/lib/reno/situaciones.ts:279 | Pedido (panel) | se queda |
| Ver sus logotipos | RENO | mensaje | src/lib/reno/situaciones.ts:299 | Logotipo | se queda |
| en «Personalizar logotipo» se ven todas las de la prenda elegida. Se pueden usar varias en la misma | RENO | mensaje | src/lib/reno/situaciones.ts:311 | Personalizar logotipo, Logotipo | se queda |
| Ver sus logotipos | RENO | mensaje | src/lib/reno/situaciones.ts:313 | Logotipo | se queda |
| ¿Cuánto cuesta cada bordado? | RENO | mensaje | src/lib/reno/situaciones.ts:313 | Bordado (técnica) | se queda |
| Sí se puede bordar texto en vez de logotipo: se escribe, se elige la fuente y el color de hilo, y se ve | RENO | mensaje | src/lib/reno/situaciones.ts:321 | Logotipo, Bordado (técnica) | se queda |
| sobre la prenda antes de firmar. Se hace en «Personalizar logotipo», en la posición que elijas. | RENO | mensaje | src/lib/reno/situaciones.ts:322 | Personalizar logotipo, Logotipo | se queda |
| Llévame al bordado | RENO | mensaje | src/lib/reno/situaciones.ts:323 | Bordado (técnica) | se queda |
| Ver sus logotipos | RENO | mensaje | src/lib/reno/situaciones.ts:323 | Logotipo | se queda |
| Si el logotipo es nuevo se sube desde la tablet o desde el celular del cliente con el código QR, y el | RENO | mensaje | src/lib/reno/situaciones.ts:332 | Logotipo | se queda |
| + IVA una sola vez por logotipo, técnica y tamaño en todo el pedido, no por prenda. | RENO | mensaje | src/lib/reno/situaciones.ts:334 | Pedido (panel), Logotipo | se queda |
| Subir el logotipo | RENO | mensaje | src/lib/reno/situaciones.ts:335 | Logotipo | se queda |
| Ver sus logotipos | RENO | mensaje | src/lib/reno/situaciones.ts:335 | Logotipo | se queda |
| Lo que sí existe es el pedido Fast, {…} | RENO | mensaje | src/lib/reno/situaciones.ts:347 | Pedido (panel), Pedido Fast | se queda |
| , y te lo puedo activar en este pedido | RENO | mensaje | src/lib/reno/situaciones.ts:348 | Pedido (panel) | se queda |
| Actívalo Fast | RENO | mensaje | src/lib/reno/situaciones.ts:350 | Pedido Fast | se queda |
| Va, marco la partida como pedido Fast, {…}: se anota para producción y no suma | RENO | mensaje | src/lib/reno/situaciones.ts:360 | Pedido (panel), Pedido Fast | se queda |
| Si el cliente es nuevo se piden ahí mismo; si ya está registrado vienen en su ficha. Yo no manejo el RFC | RENO | mensaje | src/lib/reno/situaciones.ts:373 | Hoja de la prenda | se queda |
| pedido que estamos capturando, dime qué corrijo y lo arreglo al instante. | RENO | mensaje | src/lib/reno/situaciones.ts:400 | Pedido (panel) | se queda |
| Para cambiar de cliente se regresa con Atrás a «Datos del cliente» y se busca el correcto. Lo capturado no | RENO | mensaje | src/lib/reno/situaciones.ts:411 | Atrás | se queda |
| se pierde. Si el pedido ya era de otra persona, mejor empezar de cero con el botón de inicio: te avisa | RENO | mensaje | src/lib/reno/situaciones.ts:412 | Pedido (panel), Inicio | se queda |
| Eso lo hace el botón de inicio, arriba a la izquierda: avisa qué se pierde antes de borrar. No lo hago | RENO | mensaje | src/lib/reno/situaciones.ts:461 | Inicio | se queda |
| yo por el chat porque un pedido capturado no se tira con una frase mal entendida. | RENO | mensaje | src/lib/reno/situaciones.ts:462 | Pedido (panel) | se queda |
| El pedido lleva dos banderas para eso: surtir parcial —si no está la corrida completa, se entrega lo que | RENO | mensaje | src/lib/reno/situaciones.ts:472 | Pedido (panel) | se queda |
| Busco prendas con su precio real, capturo cantidades, pongo y quito bordados, duplico el pedido, te digo | RENO | mensaje | src/lib/reno/situaciones.ts:487 | Pedido (panel), Bordado (técnica) | se queda |
| Aquí en el bordado, dime el logotipo y dónde va. | RENO | mensaje | src/lib/reno/situaciones.ts:490 | Logotipo, Bordado (técnica) | se queda |
| Ver sus logotipos | RENO | mensaje | src/lib/reno/situaciones.ts:491 | Logotipo | se queda |
| Dímelo con tus palabras y yo lo hago: «12 polos negras», «que sean 8 de la M», «pon el logotipo en la espalda», | RENO | mensaje | src/lib/reno/situaciones.ts:499 | Logotipo | se queda |
| Sin internet sigo buscando prendas y logotipos: eso corre en la propia tablet. Lo único que necesita red | RENO | mensaje | src/lib/reno/situaciones.ts:509 | Logotipo | se queda |
| es la cuenta final, porque los montos los calcula el servidor. Y lo capturado no se pierde: el pedido | RENO | mensaje | src/lib/reno/situaciones.ts:510 | Pedido (panel) | se queda |
| {…} bordados; el tope es {…}. | RENO | mensaje:detalle | src/lib/reno/validacion.ts:72 | Bordado (técnica) | se queda |
| Logotipo | Mensaje (lógica) | mensaje:titulo | src/lib/resolver-alarma.ts:229 | Logotipo | se queda |
| Revisar, editar o cambiar el logotipo | Mensaje (lógica) | mensaje:que | src/lib/resolver-alarma.ts:229 | Logotipo | se queda |
| Estudio de bordado | Mensaje (lógica) | mensaje:titulo | src/lib/resolver-alarma.ts:230 | Bordado (técnica) | se queda |
| Cómo queda bordada la prenda | Mensaje (lógica) | mensaje:que | src/lib/resolver-alarma.ts:231 | Bordado (técnica) | se queda |
| Cambió el logotipo después de cerrar su solicitud: revísala y ciérrala otra vez. | Mensaje (lógica) | mensaje | src/lib/solicitud-de-logotipo.ts:102 | Logotipo, Momentos (Armar · Cerrar) | se queda |
| Logotipo {…}: la solicitud de logotipo se reabrió porque cambió; ciérrala otra vez. | Mensaje (lógica) | mensaje | src/lib/solicitud-de-logotipo.ts:114 | Logotipo | cambiado (antes «Logo N: …») |
| Logotipo {…}: falta cerrar la solicitud de logotipo. | Mensaje (lógica) | mensaje | src/lib/solicitud-de-logotipo.ts:115 | Logotipo, Momentos (Armar · Cerrar) | cambiado (antes «Logo N: …») |
| Bordado | Mensaje (lógica) | mensaje:nombre | src/lib/tecnica-del-compilador.ts:8 | Bordado (técnica) | se queda |
| El catálogo real de telas de muestra (pvuTipoTela) no está cargado. Las opciones marcadas «por confirmar» son clases rea | Mensaje (lógica) | mensaje | src/lib/telas-muestra.ts:64 | Procedencia | cambiado (antes «marcadas DEMO») |
| UNITAM no tiene escrito un alto mínimo de letra. Si el texto va muy chico, confírmalo con Bordados antes de cerrar. | Mensaje (lógica) | mensaje | src/lib/texto-bordado.ts:195 | Bordado (técnica), Momentos (Armar · Cerrar) | se queda |
| La medida sale de la tipografía de la vista previa, no del catálogo de letras de la máquina. Confírmala con Bordados ant | Mensaje (lógica) | mensaje | src/lib/texto-bordado.ts:219 | Bordado (técnica), Momentos (Armar · Cerrar) | se queda |
| Falta escribir el texto que va bordado. | Mensaje (lógica) | mensaje | src/lib/texto-bordado.ts:372 | Bordado (técnica) | se queda |
| El pedido lleva {…} renglones como máximo y hay {…} de más: {…}. | Mensaje (lógica) | mensaje | src/lib/texto-bordado.ts:377 | Pedido (panel) | se queda |
| ese renglón no se va a bordar | Mensaje (lógica) | mensaje | src/lib/texto-bordado.ts:377 | Bordado (técnica) | se queda |
| esos renglones no se van a bordar | Mensaje (lógica) | mensaje | src/lib/texto-bordado.ts:377 | Bordado (técnica) | se queda |
| Todavía no tenemos el catálogo de letras del ERP, así que no se puede confirmar que todos los caracteres se puedan borda | Mensaje (lógica) | mensaje | src/lib/texto-bordado.ts:385 | Bordado (técnica) | se queda |
| Cuántos caracteres caben en esta posición y esta talla lo decide el ERP al guardar el pedido; aquí no se puede anticipar | Mensaje (lógica) | mensaje | src/lib/texto-bordado.ts:410 | Pedido (panel) | se queda |
| La posición {…} «{…}» es de logotipo; el texto va en una posición que diga «TEXTO». | Mensaje (lógica) | mensaje:mensaje | src/lib/texto-bordado.ts:671 | Logotipo | se queda |
| Texto 3: el NT marca el código «123» en la personalización (UscEstilos.cs:259-330), pero en IV00101 no hay artículo de t | Mensaje (lógica) | mensaje | src/lib/texto-bordado.ts:805 | Personalizar logotipo | se queda |
| El texto no se digitaliza: no existe artículo de digitalización de texto en IV00101 (sólo LG012A/LG013A de logotipo). Es | Mensaje (lógica) | mensaje | src/lib/texto-bordado.ts:808 | Logotipo | se queda |
| arriba del logotipo | Mensaje (lógica) | mensaje | src/lib/texto-lado-del-logo.ts:103 | Logotipo | se queda |
| abajo del logotipo | Mensaje (lógica) | mensaje | src/lib/texto-lado-del-logo.ts:103 | Logotipo | se queda |
| El ERP no tiene posición «{…}» para esta clave: va en {…} y Bordados lee «{…}» en la observación. | Mensaje (lógica) | mensaje | src/lib/texto-lado-del-logo.ts:106 | Bordado (técnica) | se queda |
| arriba del logotipo | Mensaje (lógica) | mensaje | src/lib/texto-separacion.ts:29 | Logotipo | se queda |
| abajo del logotipo | Mensaje (lógica) | mensaje | src/lib/texto-separacion.ts:29 | Logotipo | se queda |
| arriba del logotipo | Mensaje (lógica) | mensaje | src/lib/texto-separacion.ts:49 | Logotipo | se queda |
| abajo del logotipo | Mensaje (lógica) | mensaje | src/lib/texto-separacion.ts:51 | Logotipo | se queda |
| respecto al logotipo | Mensaje (lógica) | mensaje | src/lib/texto-separacion.ts:52 | Logotipo | se queda |
| Bordados {…} {…}: {…} | Mensaje (lógica) | mensaje | src/lib/texto-separacion.ts:85 | Bordado (técnica) | se queda |
| Pedido | Mensaje (lógica) | mensaje:nombre | src/lib/textos.ts:22 | Pedido (panel) | glosario (fuente única del término) |
| Ver el pedido | Mensaje (lógica) | mensaje:abrir | src/lib/textos.ts:23 | Pedido (panel) | glosario (fuente única del término) |
| Cerrar el pedido | Mensaje (lógica) | mensaje:cerrar | src/lib/textos.ts:24 | Pedido (panel), Momentos (Armar · Cerrar) | glosario (fuente única del término) |
| Vaciar pedido | Mensaje (lógica) | mensaje:vaciar | src/lib/textos.ts:25 | Pedido (panel) | glosario (fuente única del término) |
| Se vació el pedido. | Mensaje (lógica) | mensaje:vaciado | src/lib/textos.ts:26 | Pedido (panel) | glosario (fuente única del término) |
| Agregar al pedido | Mensaje (lógica) | mensaje:agregar | src/lib/textos.ts:27 | Pedido (panel) | glosario (fuente única del término) |
| Ver pedido y continuar | Mensaje (lógica) | mensaje:verYContinuar | src/lib/textos.ts:28 | Pedido (panel) | glosario (fuente única del término) |
| Quitar {…} del pedido | Mensaje (lógica) | mensaje | src/lib/textos.ts:30 | Pedido (panel) | glosario (fuente única del término) |
| Agregado al pedido · {…} · {…} {…} | Mensaje (lógica) | mensaje | src/lib/textos.ts:32 | Pedido (panel) | glosario (fuente única del término) |
| Todavía no hay prendas en el pedido | Mensaje (lógica) | mensaje:vacioTitulo | src/lib/textos.ts:33 | Pedido (panel) | glosario (fuente única del término) |
| Logotipo | Mensaje (lógica) | mensaje:nombre | src/lib/textos.ts:37 | Logotipo | glosario (fuente única del término) |
| Personalizar logotipo | Mensaje (lógica) | mensaje:personalizar | src/lib/textos.ts:38 | Personalizar logotipo, Logotipo | glosario (fuente única del término) |
| Personalizar logotipo ({…} {…}) | Mensaje (lógica) | mensaje | src/lib/textos.ts:41 | Personalizar logotipo, Logotipo | glosario (fuente única del término) |
| Logotipo {…} | Mensaje (lógica) | mensaje | src/lib/textos.ts:42 | Logotipo | glosario (fuente única del término) |
| Pedido Fast | Mensaje (lógica) | mensaje:nombre | src/lib/textos.ts:46 | Pedido (panel), Pedido Fast | glosario (fuente única del término) |
| {…}: dato por confirmar, todavía sin fuente de UNITAM. | Mensaje (lógica) | mensaje | src/lib/textos.ts:52 | Procedencia | glosario (fuente única del término) |
| Pedido | Mensaje (lógica) | mensaje:concepto | src/lib/textos.ts:78 | Pedido (panel) | glosario (fuente única del término) |
| Pedido | Mensaje (lógica) | mensaje:concepto | src/lib/textos.ts:79 | Pedido (panel) | glosario (fuente única del término) |
| «Cerrar» / «Pagar ahora» | Mensaje (lógica) | mensaje:usar | src/lib/textos.ts:79 | Momentos (Armar · Cerrar) | glosario (fuente única del término) |
| Personalizar logotipo | Mensaje (lógica) | mensaje:concepto | src/lib/textos.ts:81 | Personalizar logotipo, Logotipo | glosario (fuente única del término) |
| personalizar (?:el )?bordado | Mensaje (lógica) | mensaje | src/lib/textos.ts:82 | Personalizar logotipo, Bordado (técnica) | glosario (fuente única del término) |
| «Personalizar logotipo» | Mensaje (lógica) | mensaje:usar | src/lib/textos.ts:83 | Personalizar logotipo, Logotipo | glosario (fuente única del término) |
| Personalizar logotipo | Mensaje (lógica) | mensaje:concepto | src/lib/textos.ts:86 | Personalizar logotipo, Logotipo | glosario (fuente única del término) |
| editar (?:el \|un )?(?:bordado\|logotipo nuevo) | Mensaje (lógica) | mensaje | src/lib/textos.ts:87 | Logotipo, Bordado (técnica) | glosario (fuente única del término) |
| «Personalizar logotipo» | Mensaje (lógica) | mensaje:usar | src/lib/textos.ts:88 | Personalizar logotipo, Logotipo | glosario (fuente única del término) |
| Personalizar logotipo | Mensaje (lógica) | mensaje:concepto | src/lib/textos.ts:91 | Personalizar logotipo, Logotipo | glosario (fuente única del término) |
| personaliza con tu logo | Mensaje (lógica) | mensaje | src/lib/textos.ts:92 | Personalizar logotipo, Logotipo | glosario (fuente única del término) |
| «Personalizar logotipo» | Mensaje (lógica) | mensaje:usar | src/lib/textos.ts:93 | Personalizar logotipo, Logotipo | glosario (fuente única del término) |
| Logotipo | Mensaje (lógica) | mensaje:concepto | src/lib/textos.ts:95 | Logotipo | glosario (fuente única del término) |
| Pedido Fast | Mensaje (lógica) | mensaje:concepto | src/lib/textos.ts:96 | Pedido (panel), Pedido Fast | glosario (fuente única del término) |
| «Pedido Fast» | Mensaje (lógica) | mensaje:usar | src/lib/textos.ts:96 | Pedido (panel), Pedido Fast | glosario (fuente única del término) |
| Pedido Fast | Mensaje (lógica) | mensaje:concepto | src/lib/textos.ts:97 | Pedido (panel), Pedido Fast | glosario (fuente única del término) |
| pedido FAST | Mensaje (lógica) | mensaje | src/lib/textos.ts:97 | Pedido (panel), Pedido Fast | glosario (fuente única del término) |
| «Pedido Fast» | Mensaje (lógica) | mensaje:usar | src/lib/textos.ts:97 | Pedido (panel), Pedido Fast | glosario (fuente única del término) |
| DEMO\|demo | Mensaje (lógica) | mensaje | src/lib/textos.ts:98 | Procedencia | glosario (fuente única del término) |
| «por confirmar» | Mensaje (lógica) | mensaje:usar | src/lib/textos.ts:98 | Procedencia | glosario (fuente única del término) |
| «por confirmar» | Mensaje (lógica) | mensaje:usar | src/lib/textos.ts:99 | Procedencia | glosario (fuente única del término) |
| Inicio | Mensaje (lógica) | mensaje:concepto | src/lib/textos.ts:100 | Inicio | glosario (fuente única del término) |
| Hoja de la prenda | Mensaje (lógica) | mensaje:concepto | src/lib/textos.ts:102 | Hoja de la prenda | glosario (fuente única del término) |
| volver a la ficha | Mensaje (lógica) | mensaje | src/lib/textos.ts:103 | Hoja de la prenda | glosario (fuente única del término) |
| «Atrás · Prendas» | Mensaje (lógica) | mensaje:usar | src/lib/textos.ts:104 | Atrás | glosario (fuente única del término) |
| Editar logotipo | Mensaje (lógica) | mensaje:concepto | src/lib/textos.ts:106 | Logotipo | glosario (fuente única del término) |
| «Editar logotipo» | Mensaje (lógica) | mensaje:usar | src/lib/textos.ts:106 | Logotipo | glosario (fuente única del término) |
| externo, por confirmar con Bordados | Mensaje (lógica) | mensaje | src/lib/vector/bordabilidad.ts:41 | Bordado (técnica), Procedencia | se queda |
| Hay una línea de {…} mm (color {…}); el bordado pide {…} mm{…}. | Mensaje (lógica) | mensaje | src/lib/vector/bordabilidad.ts:539 | Bordado (técnica) | se queda |
| Si no alcanza el tamaño, ese renglón puede bordarse aparte como texto. | Mensaje (lógica) | mensaje | src/lib/vector/bordabilidad.ts:594 | Bordado (técnica) | se queda |
| Lleva {…} hilos; más de {…} encarece y alarga el bordado. | Mensaje (lógica) | mensaje | src/lib/vector/bordabilidad.ts:628 | Bordado (técnica) | se queda |
| Tiene degradado: se bordará en {…} franja(s) de hilo, sin transición suave. | Mensaje (lógica) | mensaje | src/lib/vector/bordabilidad.ts:652 | Bordado (técnica) | se queda |
| Conviene impreso, o un arte plano del logotipo. | Mensaje (lógica) | mensaje | src/lib/vector/bordabilidad.ts:654 | Logotipo | se queda |
| La imagen trae {…} px/mm a esta medida; el bordado pide {…} (300 dpi). | Mensaje (lógica) | mensaje | src/lib/vector/bordabilidad.ts:673 | Bordado (técnica) | se queda |
| Pide el archivo original del logotipo. | Mensaje (lógica) | mensaje | src/lib/vector/bordabilidad.ts:674 | Logotipo | se queda |
| Para bordarse tendría que medir {…} cm de ancho y la posición admite {…} cm: simplifica ese detalle o elige una posición | Mensaje (lógica) | mensaje | src/lib/vector/bordabilidad.ts:739 | Bordado (técnica) | se queda |
| No se pudo vectorizar: el trazo no encontró una sola forma. El pedido sigue, pero el arte viaja marcado como sin vectori | Mensaje (lógica) | mensaje:motivo | src/lib/vector/compilar.ts:210 | Pedido (panel) | se queda |
| El recorte no tiene logotipo dentro de la caja del arte. | Mensaje (lógica) | mensaje | src/lib/vector/confianza.ts:515 | Logotipo | se queda |
| Sólo {…} de los píxeles del logotipo quedaron del mismo color. | Mensaje (lógica) | mensaje | src/lib/vector/confianza.ts:630 | Logotipo | se queda |
| {…} del logotipo trae un color que el vector no tiene. | Mensaje (lógica) | mensaje | src/lib/vector/confianza.ts:640 | Logotipo | se queda |
| Una mancha de {…} de la foto no tiene color en el vector: falta un pedazo del logotipo. | Mensaje (lógica) | mensaje | src/lib/vector/confianza.ts:643 | Logotipo | se queda |
| El logotipo toca la orilla de la imagen: puede venir cortado. Conviene volver a tomar la foto con margen alrededor. | Mensaje (lógica) | mensaje:que | src/lib/vector/contraformas.ts:664 | Logotipo | se queda |
| El detector todavía se estaba descargando y el localizador clásico ya había encontrado el logotipo con seguridad: no se  | Mensaje (lógica) | mensaje:cargando | src/lib/vector/detector-logotipo.ts:418 | Logotipo | se queda |
| La red no encontró un logotipo con confianza suficiente; se usó el localizador clásico. | Mensaje (lógica) | mensaje:"sin-detecciones" | src/lib/vector/detector-logotipo.ts:420 | Logotipo | se queda |
| El logotipo llena la foto: se extendió el fondo liso de la orilla para aprenderlo y se recortó la tinta entera, {…} × {… | Mensaje (lógica) | mensaje:que | src/lib/vector/localizar-logotipo.ts:162 | Logotipo | se queda |
| Nadie ubicó el logotipo; se recortó lo que se distingue del fondo aprendido en la orilla de la foto. | Mensaje (lógica) | mensaje:resumen | src/lib/vector/localizar-logotipo.ts:280 | Logotipo | se queda |
| El detector ubicó el logotipo en una zona de {…} × {…} px de la foto; el pre-análisis trabajó ahí. | Mensaje (lógica) | mensaje:que | src/lib/vector/localizar-logotipo.ts:344 | Logotipo | se queda |
| juntó el logotipo entero, no sólo un pedazo | Mensaje (lógica) | mensaje | src/lib/vector/localizar-logotipo.ts:374 | Logotipo | se queda |
| El detector de logotipos ubicó el logotipo sobre la trama de la tela (score {…}). | Mensaje (lógica) | mensaje:resumen | src/lib/vector/localizar-logotipo.ts:667 | Logotipo | se queda |
| No encontré un logotipo en esta foto: {…}. | Mensaje (lógica) | mensaje:que | src/lib/vector/localizar-logotipo.ts:772 | Logotipo | se queda |
| No encontré un logotipo en esta foto: {…}. | Mensaje (lógica) | mensaje:resumen | src/lib/vector/localizar-logotipo.ts:775 | Logotipo | se queda |
| El detector de logotipos {…} (score {…}{…}). | Mensaje (lógica) | mensaje:resumen | src/lib/vector/localizar-logotipo.ts:845 | Logotipo | se queda |
| ubicó el logotipo que el localizador clásico tomó en otra parte | Mensaje (lógica) | mensaje | src/lib/vector/localizar-logotipo.ts:879 | Logotipo | se queda |
| juntó la tinta del bordado alrededor de su caja y la enderezó | Mensaje (lógica) | mensaje | src/lib/vector/localizar-logotipo.ts:895 | Bordado (técnica) | se queda |
| vio varios logotipos y se tomó el de más confianza | Mensaje (lógica) | mensaje | src/lib/vector/localizar-logotipo.ts:905 | Logotipo | se queda |
| juntó en un solo recorte los pedazos del logotipo | Mensaje (lógica) | mensaje | src/lib/vector/localizar-logotipo.ts:930 | Logotipo | se queda |
| confirmó dónde está el logotipo | Mensaje (lógica) | mensaje | src/lib/vector/localizar-logotipo.ts:933 | Logotipo | se queda |
| vio el logotipo, pero la foto no alcanza | Mensaje (lógica) | mensaje | src/lib/vector/localizar-logotipo.ts:947 | Logotipo | se queda |
| ubicó el logotipo que el localizador clásico no encontró | Mensaje (lógica) | mensaje | src/lib/vector/localizar-logotipo.ts:974 | Logotipo | se queda |
| ubicó el logotipo que el localizador clásico no encontró | Mensaje (lógica) | mensaje | src/lib/vector/localizar-logotipo.ts:982 | Logotipo | se queda |
| ubicó el logotipo sobre una textura que el localizador clásico no puede separar | Mensaje (lógica) | mensaje | src/lib/vector/localizar-logotipo.ts:1000 | Logotipo | se queda |
| vio el logotipo, pero la foto no alcanza | Mensaje (lógica) | mensaje | src/lib/vector/localizar-logotipo.ts:1001 | Logotipo | se queda |
| vio un logotipo que llena la foto y se recortó entero | Mensaje (lógica) | mensaje | src/lib/vector/localizar-logotipo.ts:1012 | Logotipo | se queda |
| El detector ubicó el logotipo sobre tela oscura; se aprendió el fondo alrededor y la caja creció uniendo {…} piezas de t | Mensaje (lógica) | mensaje:que | src/lib/vector/localizar-logotipo.ts:1347 | Logotipo | se queda |
| Bordado sobre tela oscura: lo ubicó la red, se juntó la tinta cercana y se enderezó por su eje. | Mensaje (lógica) | mensaje:resumen | src/lib/vector/localizar-logotipo.ts:1374 | Bordado (técnica) | se queda |
| v20: con sombra dura no es «listo». Si el pre-análisis marca `sombra-dura`, `pipeline-logotipo.ts:prepararDesdeLaLocaliz | Mensaje (lógica) | mensaje | src/lib/vector/logica-de-fotos.ts:18 | Logotipo | lista blanca: notas técnicas del compilador del logotipo (logo.eps, versiones del pipeline) |
| Las marcas de agua encima del logotipo (fotos 05 y 07) no se quitan. | Mensaje (lógica) | mensaje:falta | src/lib/vector/logica-de-fotos.ts:163 | Logotipo | se queda |
| No se genera logo.eps (MOTIVO_SIN_EPS). | Mensaje (lógica) | mensaje:falta | src/lib/vector/logica-de-fotos.ts:201 | Logotipo | lista blanca: notas técnicas del compilador del logotipo (logo.eps, versiones del pipeline) |
| Esta posición todavía no tiene máximo capturado: se usó el lienzo del tamaño chico de bordado (8 × 7.6 cm) y la medida N | Mensaje (lógica) | mensaje | src/lib/vector/medida.ts:40 | Bordado (técnica) | se queda |
| Llegó un PDF, y el pre-análisis trabaja con fotos o imágenes (JPG, PNG, WEBP). Pide al cliente una captura de pantalla d | Mensaje (lógica) | mensaje | src/lib/vector/motivo-pdf.ts:4 | Logotipo | se queda |
| Se canceló la preparación del logotipo. | Mensaje (lógica) | mensaje | src/lib/vector/pipeline-en-worker.ts:268 | Logotipo | se queda |
| Se canceló la preparación del logotipo. | Mensaje (lógica) | mensaje | src/lib/vector/pipeline-en-worker.ts:319 | Logotipo | se queda |
| Vuelve a tomar la foto del logotipo, de frente, con luz pareja y que se vea completo. | Mensaje (lógica) | mensaje | src/lib/vector/pipeline-logotipo.ts:205 | Logotipo | se queda |
| La foto sirve: se ve el logotipo. | Mensaje (lógica) | mensaje | src/lib/vector/pipeline-logotipo.ts:220 | Logotipo | se queda |
| Ya venía recortado: toda la imagen es el logotipo. | Mensaje (lógica) | mensaje | src/lib/vector/pipeline-logotipo.ts:226 | Logotipo | se queda |
| Se encontró el logotipo en la foto (lo confirmó la red). | Mensaje (lógica) | mensaje | src/lib/vector/pipeline-logotipo.ts:229 | Logotipo | se queda |
| Se encontró el logotipo en la foto. | Mensaje (lógica) | mensaje | src/lib/vector/pipeline-logotipo.ts:230 | Logotipo | se queda |
| No se encontró el logotipo en la foto. | Mensaje (lógica) | mensaje | src/lib/vector/pipeline-logotipo.ts:231 | Logotipo | se queda |
| Ya venía recortado: toda la imagen es el logotipo. | Mensaje (lógica) | mensaje | src/lib/vector/pipeline-logotipo.ts:232 | Logotipo | se queda |
| La foto no alcanza para sacar el logotipo. | Mensaje (lógica) | mensaje:motivoSinVector | src/lib/vector/pipeline-logotipo.ts:308 | Logotipo | se queda |
| Sin el fondo no quedó tinta: no hay logotipo que recortar. | Mensaje (lógica) | mensaje | src/lib/vector/pipeline-logotipo.ts:508 | Logotipo | se queda |
| No se distingue el logotipo del fondo. Vuelve a tomar la foto con más contraste. | Mensaje (lógica) | mensaje | src/lib/vector/pipeline-logotipo.ts:528 | Logotipo | se queda |
| No encontramos un logotipo en la foto: no hay qué trazar. | Mensaje (lógica) | mensaje:que | src/lib/vector/pipeline-logotipo.ts:551 | Logotipo | se queda |
| No encontramos un logotipo en la foto: toda la foto quedó como tinta y no hay una caja que la explique. | Mensaje (lógica) | mensaje:motivoSinVector | src/lib/vector/pipeline-logotipo.ts:572 | Logotipo | se queda |
| Hay líneas más finas de lo que se puede bordar. | Mensaje (lógica) | mensaje:grosor | src/lib/vector/post-proceso.ts:119 | Bordado (técnica) | se queda |
| El contorno quedó en {…} nodos; la meta para un logotipo típico son {…}. Se puede abrir igual, pero conviene revisar si  | Mensaje (lógica) | mensaje:mensaje | src/lib/vector/post-proceso.ts:685 | Logotipo | se queda |
| Límites de bordado parciales: todavía no los confirma el área de Bordado de UNITAM. Estas advertencias avisan, no bloque | Mensaje (lógica) | mensaje | src/lib/vector/post-proceso.ts:740 | Bordado (técnica) | se queda |
| No se encontró el logotipo en la foto: no hay una superficie pareja que lo rodee. | Mensaje (lógica) | mensaje:que | src/lib/vector/pre-analisis.ts:1401 | Logotipo | se queda |
| Toma la foto de frente, con el logotipo al centro ocupando al menos un tercio de la foto y con aire alrededor, sin que t | Mensaje (lógica) | mensaje:volverATomar | src/lib/vector/pre-analisis.ts:1403 | Logotipo | se queda |
| El logotipo sale demasiado chico en la foto: no hay píxeles suficientes para distinguir las letras. | Mensaje (lógica) | mensaje:que | src/lib/vector/pre-analisis.ts:1407 | Logotipo | se queda |
| Acércate hasta que el logotipo llene casi toda la pantalla del celular. | Mensaje (lógica) | mensaje:volverATomar | src/lib/vector/pre-analisis.ts:1408 | Logotipo | se queda |
| El logotipo sale chico en la foto; se amplió, pero ampliar no agrega detalle. | Mensaje (lógica) | mensaje:que | src/lib/vector/pre-analisis.ts:1412 | Logotipo | se queda |
| Si puedes, acércate más: que el logotipo ocupe la mitad de la foto. | Mensaje (lógica) | mensaje:volverATomar | src/lib/vector/pre-analisis.ts:1413 | Logotipo | se queda |
| Apoya el celular o los codos, toca la pantalla sobre el logotipo para enfocar y espera a que se vea nítido antes de disp | Mensaje (lógica) | mensaje:volverATomar | src/lib/vector/pre-analisis.ts:1419 | Logotipo | se queda |
| Si el logotipo tiene letras chicas, vuelve a tomarla enfocando sobre él. | Mensaje (lógica) | mensaje:volverATomar | src/lib/vector/pre-analisis.ts:1424 | Logotipo | se queda |
| Hay partes quemadas por la luz: el blanco se comió parte del logotipo. | Mensaje (lógica) | mensaje:que | src/lib/vector/pre-analisis.ts:1438 | Logotipo | se queda |
| Un reflejo de luz tapa parte del logotipo. | Mensaje (lógica) | mensaje:que | src/lib/vector/pre-analisis.ts:1443 | Logotipo | se queda |
| Inclina un poco la tarjeta o el celular para que el brillo no caiga sobre el logotipo, y apaga el flash. | Mensaje (lógica) | mensaje:volverATomar | src/lib/vector/pre-analisis.ts:1445 | Logotipo | se queda |
| Hay un reflejo cerca del logotipo; se trabajó, pero revisa que no falte una parte. | Mensaje (lógica) | mensaje:que | src/lib/vector/pre-analisis.ts:1449 | Logotipo | se queda |
| El logotipo casi no se distingue del fondo donde está. | Mensaje (lógica) | mensaje:que | src/lib/vector/pre-analisis.ts:1454 | Logotipo | se queda |
| Si tienes el logotipo sobre otro fondo (una tarjeta blanca, una hoja), fotografía ése. | Mensaje (lógica) | mensaje:volverATomar | src/lib/vector/pre-analisis.ts:1456 | Logotipo | se queda |
| Hay una sombra marcada sobre el logotipo; se emparejó la luz, pero una sombra con orilla no se quita del todo. | Mensaje (lógica) | mensaje:que | src/lib/vector/pre-analisis.ts:1460 | Logotipo | se queda |
| Muévete para que tu sombra o la del celular no caiga sobre el logotipo. | Mensaje (lógica) | mensaje:volverATomar | src/lib/vector/pre-analisis.ts:1461 | Logotipo | se queda |
| Hay otras figuras sobre el mismo soporte que quedaron fuera del recorte. Si son parte del logotipo, recórtalo a mano. | Mensaje (lógica) | mensaje:que | src/lib/vector/pre-analisis.ts:1470 | Logotipo | se queda |
| El logotipo está sobre tela, sin un rectángulo que sirva de referencia: el giro se corrigió, pero si la foto se tomó en  | Mensaje (lógica) | mensaje:que | src/lib/vector/pre-analisis.ts:1475 | Logotipo | se queda |
| Toma la foto de frente, con el celular paralelo a la tela; si puedes, pon una tarjeta junto al logotipo. | Mensaje (lógica) | mensaje:volverATomar | src/lib/vector/pre-analisis.ts:1477 | Logotipo | se queda |
| El localizador clásico no encontró el logotipo; lo ubicó el detector de logotipos y el recorte salió de ahí. Revisa que  | Mensaje (lógica) | mensaje:que | src/lib/vector/pre-analisis.ts:1481 | Logotipo | se queda |
| Si no es el logotipo, vuelve a tomar la foto de frente, con el logotipo al centro y aire alrededor. | Mensaje (lógica) | mensaje:volverATomar | src/lib/vector/pre-analisis.ts:1483 | Logotipo | se queda |
| La foto está oscura y con grano: el recorte puede no ser el logotipo completo, y un recorte equivocado es peor que volve | Mensaje (lógica) | mensaje:que | src/lib/vector/pre-analisis.ts:1487 | Logotipo | se queda |
| Ni el localizador clásico ni el detector encontraron el logotipo; se ubicó por lo que se distingue del fondo que lo rode | Mensaje (lógica) | mensaje:que | src/lib/vector/pre-analisis.ts:1493 | Logotipo | se queda |
| Si no es el logotipo, vuelve a tomar la foto de frente, con el logotipo al centro y aire alrededor. | Mensaje (lógica) | mensaje:volverATomar | src/lib/vector/pre-analisis.ts:1495 | Logotipo | se queda |
| La perspectiva se corrigió, pero la proporción ancho/alto es aproximada: revisa que el logotipo no se vea estirado. | Mensaje (lógica) | mensaje:que | src/lib/vector/pre-analisis.ts:1499 | Logotipo | se queda |
| No se encontró el logotipo en la foto; sigue la foto sin tocar. | Mensaje (lógica) | mensaje:resumen | src/lib/vector/pre-analisis.ts:2004 | Logotipo | se queda |
| Lo único que se encontró llena la foto de orilla a orilla: es la escena, no un logotipo. | Mensaje (lógica) | mensaje:resumen | src/lib/vector/pre-analisis.ts:2215 | Logotipo | se queda |
| El logotipo ocupaba poco de la foto: se volvió a analizar de cerca, en la zona de {…} × {…} px donde está. | Mensaje (lógica) | mensaje:que | src/lib/vector/pre-analisis.ts:2301 | Logotipo | se queda |
| Se enderezó {…}° siguiendo la dirección de los trazos del propio logotipo (no hay soporte rectangular que lo confirme).  | Mensaje (lógica) | mensaje:que | src/lib/vector/pre-analisis.ts:2542 | Logotipo | se queda |
| Se ubicó el logotipo sobre {…} y se recortó con margen: {…} px de lado en la foto de {…} × {…}. | Mensaje (lógica) | mensaje:que | src/lib/vector/pre-analisis.ts:3022 | Logotipo | se queda |
| no se pudo ubicar el logotipo con seguridad. | Mensaje (lógica) | mensaje | src/lib/vector/pre-analisis.ts:3118 | Logotipo | se queda |
| Se canceló la preparación del logotipo. | Mensaje (lógica) | mensaje | src/lib/vector/preparar-logotipo.ts:329 | Logotipo | se queda |
| Llegó un PDF: hace falta una foto o imagen del logotipo. | Mensaje (lógica) | mensaje | src/lib/vector/preparar-logotipo.ts:366 | Logotipo | se queda |
| El vector no quedó fiel al logo: se entrega el PNG. | Mensaje (lógica) | mensaje | src/lib/vector/preparar-logotipo.ts:488 | Logotipo | lista blanca: notas técnicas del compilador del logotipo (logo.eps, versiones del pipeline) |
| Así se vería bordado. | Mensaje (lógica) | mensaje:que | src/lib/vector/preparar-logotipo.ts:509 | Bordado (técnica) | se queda |
| Sin logotipo no hay puntada que enseñar. | Mensaje (lógica) | mensaje:que | src/lib/vector/preparar-logotipo.ts:516 | Logotipo | se queda |
| Buscando el logotipo en la foto… | Mensaje (lógica) | mensaje:identificar | src/lib/vector/preparar-logotipo.ts:549 | Logotipo | se queda |
| Recortando el logotipo… | Mensaje (lógica) | mensaje:recortar | src/lib/vector/preparar-logotipo.ts:550 | Logotipo | se queda |
| Centrando el logotipo… | Mensaje (lógica) | mensaje:centrar | src/lib/vector/preparar-logotipo.ts:552 | Logotipo | se queda |
| La reconstrucción no trae logotipo que medir. | Mensaje (lógica) | mensaje | src/lib/vector/reconstruccion-fidelidad.ts:408 | Logotipo | se queda |
| Reconstruido por IA a partir de tu foto — revisa que sea tu logotipo | Mensaje (lógica) | mensaje | src/lib/vector/reconstruir-logotipo.ts:31 | Logotipo | se queda |
| Intentamos reconstruirlo y no salió igual a tu logotipo. | Mensaje (lógica) | mensaje | src/lib/vector/reconstruir-logotipo.ts:34 | Logotipo | se queda |
| El fondo es liso: el logotipo es su silueta; se recortó para dejar fuera lo que está suelto lejos de él. | Mensaje (lógica) | mensaje | src/lib/vector/rescate-forma-cerrada.ts:768 | Logotipo | se queda |
| El fondo es liso: el logotipo es la silueta entera por su borde exterior, {…} × {…} px, derecho; lo suelto lejos de él q | Mensaje (lógica) | mensaje | src/lib/vector/rescate-forma-cerrada.ts:769 | Logotipo | se queda |
| La tinta está dentro de una forma clara y cerrada: el logotipo es la forma entera con lo que le cuelga, {…} × {…} px, de | Mensaje (lógica) | mensaje:que | src/lib/vector/rescate-forma-cerrada.ts:802 | Logotipo | se queda |
| El detector ubicó el logotipo; el fondo se aprendió del anillo alrededor ({…} colores de la textura) y se recortó la tin | Mensaje (lógica) | mensaje:que | src/lib/vector/rescate-por-anillo.ts:340 | Logotipo | se queda |
| Logotipo sobre una textura: lo ubicó la red y se recortó la tinta contra el fondo aprendido alrededor. | Mensaje (lógica) | mensaje:resumen | src/lib/vector/rescate-por-anillo.ts:357 | Logotipo | se queda |
| Listo, el pedido va a nombre de {…}. | Mensaje (lógica) | mensaje | src/lib/voz/narracion.ts:46 | Pedido (panel) | se queda |
| Listo, anoté el bordado: {…}. | Mensaje (lógica) | mensaje | src/lib/voz/narracion.ts:49 | Bordado (técnica) | se queda |
| Ya tengo {…}. La ficha está completa. | Mensaje (lógica) | mensaje | src/lib/voz/narracion.ts:120 | Hoja de la prenda | se queda |
| La ficha todavía está en blanco. | Mensaje (lógica) | mensaje | src/lib/voz/narracion.ts:138 | Hoja de la prenda | se queda |
| Me falta a nombre de quién va el pedido. | Mensaje (lógica) | mensaje:"a nombre de" | src/lib/voz/narracion.ts:148 | Pedido (panel) | se queda |
| Falta dejar listo el bordado. | Mensaje (lógica) | mensaje:bordado | src/lib/voz/narracion.ts:153 | Bordado (técnica) | se queda |
| Entendí {…}. Tócalo para dejarlo en el pedido. | Mensaje (lógica) | mensaje | src/lib/voz/narracion.ts:161 | Pedido (panel) | se queda |
| Entendí eso. Tócalo para dejarlo en el pedido. | Mensaje (lógica) | mensaje | src/lib/voz/narracion.ts:162 | Pedido (panel) | se queda |
| Con bordado · {…} | Mensaje (lógica) | mensaje | src/lib/voz/propuesta.ts:275 | Bordado (técnica) | se queda |
| Con bordado | Mensaje (lógica) | mensaje | src/lib/voz/propuesta.ts:275 | Bordado (técnica) | se queda |
| Bordado | Mensaje (lógica) | mensaje:titulo | src/lib/voz/propuesta.ts:322 | Bordado (técnica) | se queda |
| La dirección no lleva a ninguna pantalla del sistema. Regresa al inicio para seguir levantando pedidos. | Otra | jsx | src/routes/__root.tsx:75 | Inicio | se queda |
| Volver al inicio | Otra | jsx | src/routes/__root.tsx:80 | Inicio | se queda |
| Algo falló al abrir esta pantalla. Toca «Reintentar»; si se repite, regresa al inicio y avisa a sistemas. | Otra | jsx | src/routes/__root.tsx:105 | Inicio | se queda |
| Volver al inicio | Otra | jsx | src/routes/__root.tsx:120 | Inicio | se queda |
| Del pedido en borrador de esta tablet. | Otra | jsx | src/routes/datos.tsx:115 | Pedido (panel) | se queda |
| Plataforma de mostrador de Uniformes de Tampico: levanta un pedido completo, con bordado y firma, en menos de tres minut | Otra | mensaje:content | src/routes/index.tsx:69 | Pedido (panel), Bordado (técnica) | se queda |
| Inicio | Otra | mensaje:etiqueta | src/routes/index.tsx:322 | Inicio | se queda |
| ¿Descartar el pedido?{…} | Otra | atributo:titulo | src/routes/index.tsx:665 | Pedido (panel) | se queda |
| y {…} bordado{…} | Otra | mensaje | src/routes/index.tsx:669 | Bordado (técnica) | se queda |
| UNITAM · Ajustar logotipo | Subir logotipo (celular / ruta suelta) | mensaje:title | src/routes/logotipo.tsx:116 | Logotipo | se queda |
| Ir al pedido | Subir logotipo (celular / ruta suelta) | atributo:title | src/routes/logotipo.tsx:506 | Pedido (panel) | se queda |
| Volver al inicio | Subir logotipo (celular / ruta suelta) | jsx | src/routes/logotipo.tsx:508 | Inicio | se queda |
| Logotipo del cliente | Subir logotipo (celular / ruta suelta) | jsx | src/routes/logotipo.tsx:513 | Logotipo | se queda |
| Ajuste del bordado | Subir logotipo (celular / ruta suelta) | jsx | src/routes/logotipo.tsx:514 | Bordado (técnica) | se queda |
| Subir el logotipo | Subir logotipo (celular / ruta suelta) | atributo:aria-label | src/routes/logotipo.tsx:542 | Logotipo | se queda |
| ¿Cómo nos pasa su logotipo? | Subir logotipo (celular / ruta suelta) | atributo:texto | src/routes/logotipo.tsx:590 | Logotipo | se queda |
| Prepáralo para bordar a mano. Al usarlo, sigue el tamaño y el color. | Subir logotipo (celular / ruta suelta) | atributo:ayuda | src/routes/logotipo.tsx:662 | Bordado (técnica) | se queda |
| ¿Cómo queda bordado? | Subir logotipo (celular / ruta suelta) | atributo:texto | src/routes/logotipo.tsx:730 | Bordado (técnica) | se queda |
| Listo. Este logotipo ya se puede usar en el pedido. | Subir logotipo (celular / ruta suelta) | jsx | src/routes/logotipo.tsx:737 | Pedido (panel), Logotipo | se queda |
| cm. Esta es la medida que sigue al bordado. | Subir logotipo (celular / ruta suelta) | jsx | src/routes/logotipo.tsx:790 | Bordado (técnica) | se queda |
| Así se va a ver bordado | Subir logotipo (celular / ruta suelta) | atributo:titulo | src/routes/logotipo.tsx:802 | Bordado (técnica) | se queda |
| Volver al logotipo | Subir logotipo (celular / ruta suelta) | jsx | src/routes/logotipo.tsx:862 | Logotipo | se queda |
| Elige el logotipo de tu galería | Subir logotipo (celular / ruta suelta) | mensaje | src/routes/logotipo.tsx:948 | Logotipo | se queda |
| Logotipo recibido | Subir logotipo (celular / ruta suelta) | atributo:alt | src/routes/logotipo.tsx:983 | Logotipo | cambiado (antes «Logo recibido correctamente») |
| Logotipo recibido correctamente | Subir logotipo (celular / ruta suelta) | jsx | src/routes/logotipo.tsx:990 | Logotipo | cambiado (antes «Logo recibido correctamente») |
| el logotipo ya llegó, así que aunque el cliente lo haya subido, aquí no va a | Subir logotipo (celular / ruta suelta) | mensaje | src/routes/logotipo.tsx:1066 | Logotipo | se queda |
| Esta instalación no tiene el servidor que recibe el logotipo del celular. Súbelo desde la tablet. | Subir logotipo (celular / ruta suelta) | mensaje | src/routes/logotipo.tsx:1205 | Logotipo | se queda |
| Código para subir el logotipo desde el celular: {…} | Subir logotipo (celular / ruta suelta) | atributo:alt | src/routes/logotipo.tsx:1213 | Logotipo | se queda |
| Que lo escanee y suba su logotipo. Aparece aquí solo. | Subir logotipo (celular / ruta suelta) | jsx | src/routes/logotipo.tsx:1267 | Logotipo | se queda |
| UNITAM · Banco de logotipos | Subir logotipo (celular / ruta suelta) | mensaje:title | src/routes/logotipo_.banco.tsx:37 | Logotipo | se queda |
| LOGOTIPO DE PRUEBA | Subir logotipo (celular / ruta suelta) | mensaje:descripcion | src/routes/logotipo_.banco.tsx:48 | Logotipo | se queda |
| Banco de logotipos | Subir logotipo (celular / ruta suelta) | jsx | src/routes/logotipo_.banco.tsx:100 | Logotipo | se queda |
| De cada cien logotipos que llegan, cuántos pasan de la subida a listo para el sistema sin que nadie los toque. Once cond | Subir logotipo (celular / ruta suelta) | jsx | src/routes/logotipo_.banco.tsx:102 | Logotipo | se queda |
| ms por logotipo | Subir logotipo (celular / ruta suelta) | jsx | src/routes/logotipo_.banco.tsx:129 | Logotipo | se queda |
| Con logotipos de verdad | Subir logotipo (celular / ruta suelta) | jsx | src/routes/logotipo_.banco.tsx:204 | Logotipo | se queda |
| Logotipos reales | Subir logotipo (celular / ruta suelta) | atributo:aria-label | src/routes/logotipo_.banco.tsx:214 | Logotipo | se queda |
| Mapas de EJEMPLO, no un logotipo real. Arrastra para mover la luz, rueda para acercar, mayús + arrastrar para mover la v | Otra | jsx | src/routes/probador.tsx:79 | Logotipo | se queda |
| UNITAM · Sube tu logotipo | Subir logotipo (celular / ruta suelta) | mensaje:title | src/routes/subir.$sesion.tsx:17 | Logotipo | se queda |
| Mira la pantalla de la sucursal: ahí se prepara cada uno para bordar. Puedes cerrar esta página o agregar más. | Subir logotipo (celular / ruta suelta) | jsx | src/routes/subir.$sesion.tsx:296 | Bordado (técnica), Momentos (Armar · Cerrar) | se queda |
| Tu logotipo | Subir logotipo (celular / ruta suelta) | atributo:alt | src/routes/subir.$sesion.tsx:302 | Logotipo | se queda |
| Sube tu logotipo | Subir logotipo (celular / ruta suelta) | jsx | src/routes/subir.$sesion.tsx:309 | Logotipo | se queda |
| Le quitamos el fondo y la dejamos lista para bordar. | Subir logotipo (celular / ruta suelta) | jsx | src/routes/subir.$sesion.tsx:514 | Bordado (técnica) | se queda |
| Bordado | Otra | mensaje:titulo | src/routes/tela.tsx:33 | Bordado (técnica) | se queda |
| Toca una burbuja para empezar el pedido. | Otra | atributo:ayuda | src/routes/tela.tsx:77 | Pedido (panel) | se queda |
| Pedido levantado (ejemplo) | Otra | atributo:mensaje | src/routes/tela.tsx:176 | Pedido (panel) | se queda |
| aquí: el catálogo, los precios, las tallas, las posiciones de bordado y los | RENO | mensaje:reno-md | src/lib/reno/guias/INDEX.md:4 | Bordado (técnica) | se queda |
| logotipos se consultan por herramienta, contra la Lista de Precios OFICIAL y el | RENO | mensaje:reno-md | src/lib/reno/guias/INDEX.md:5 | Logotipo | se queda |
| \| `flujo` \| flujo-4-pasos.md \| Cómo se levanta un pedido de punta a punta \| | RENO | mensaje:reno-md | src/lib/reno/guias/INDEX.md:10 | Pedido (panel) | se queda |
| \| `bordado` \| bordado.md \| Posiciones, tamaños, la cadena de aprobación \| | RENO | mensaje:reno-md | src/lib/reno/guias/INDEX.md:12 | Bordado (técnica) | se queda |
| \| `logo` \| subir-logo.md \| Logotipo digitalizado, arte nuevo, QR del celular \| | RENO | mensaje:reno-md | src/lib/reno/guias/INDEX.md:13 | Logotipo | lista blanca: `logo` es la clave del tema en guias-reno.mjs (identificador) |
| # Bordado | RENO | mensaje:reno-md | src/lib/reno/guias/bordado.md:1 | Bordado (técnica) | se queda |
| Primero el logotipo, después la posición y el tamaño. Al revés obliga a elegir un | RENO | mensaje:reno-md | src/lib/reno/guias/bordado.md:5 | Logotipo | se queda |
| siguen disponibles en «Personalizar logotipo». | RENO | mensaje:reno-md | src/lib/reno/guias/bordado.md:8 | Personalizar logotipo, Logotipo | se queda |
| Consentimiento, activar bordado, elegir logotipo o texto, generar la vista (opcional), firma del | RENO | mensaje:reno-md | src/lib/reno/guias/bordado.md:18 | Logotipo, Bordado (técnica) | se queda |
| constancia de que el cliente vio y aprobó lo que se va a bordar. Cambiar el | RENO | mensaje:reno-md | src/lib/reno/guias/bordado.md:20 | Bordado (técnica) | se queda |
| logotipo, el tamaño, el texto o la posición invalida la vista previa y tira la | RENO | mensaje:reno-md | src/lib/reno/guias/bordado.md:21 | Logotipo | se queda |
| ## Bordado por talla, no por partida | RENO | mensaje:reno-md | src/lib/reno/guias/bordado.md:24 | Bordado (técnica) | se queda |
| Cada renglón de talla lleva su propio juego de logotipos. Es lo que permite 5 | RENO | mensaje:reno-md | src/lib/reno/guias/bordado.md:26 | Logotipo | se queda |
| ## PENDIENTE DE UNITAM · plazo del pedido Fast | RENO | mensaje:reno-md | src/lib/reno/guias/bordado.md:30 | Pedido (panel), Pedido Fast | se queda |
| El pedido Fast existe (sin costo por ahora), pero el plazo comprometido (24 h, 48 h) | RENO | mensaje:reno-md | src/lib/reno/guias/bordado.md:32 | Pedido (panel), Pedido Fast | se queda |
| pedido. | RENO | mensaje:reno-md | src/lib/reno/guias/entrega-y-pago.md:6 | Pedido (panel) | se queda |
| El pedido puede levantarse como apartado con un monto. Una vez facturado el | RENO | mensaje:reno-md | src/lib/reno/guias/entrega-y-pago.md:10 | Pedido (panel) | se queda |
| por bordado. RENO no da fechas: las confirma el asesor. | RENO | mensaje:reno-md | src/lib/reno/guias/entrega-y-pago.md:17 | Bordado (técnica) | se queda |
| **¿Puedo levantar el pedido sin hablarle a RENO?** Sí. El chat es un atajo; la | RENO | mensaje:reno-md | src/lib/reno/guias/faq-sitio.md:3 | Pedido (panel), Momentos (Armar · Cerrar) | se queda |
| activar el bordado, ni generar la vista, ni confirmar. Esos seis toques son la | RENO | mensaje:reno-md | src/lib/reno/guias/faq-sitio.md:7 | Bordado (técnica) | se queda |
| **¿Se pierde lo capturado si regreso un paso?** No. El botón Atrás no borra nada. | RENO | mensaje:reno-md | src/lib/reno/guias/faq-sitio.md:10 | Atrás | se queda |
| **¿Qué pasa si me equivoco de camino en Inicio?** Se regresa con Atrás y se | RENO | mensaje:reno-md | src/lib/reno/guias/faq-sitio.md:12 | Inicio, Atrás | se queda |
| **¿RENO ve mis datos?** Solo el nombre y lo que lleva el pedido. No maneja RFC ni | RENO | mensaje:reno-md | src/lib/reno/guias/faq-sitio.md:15 | Pedido (panel) | se queda |
| **¿Funciona sin internet?** La búsqueda de prendas, de logotipos y la | RENO | mensaje:reno-md | src/lib/reno/guias/faq-sitio.md:18 | Logotipo | se queda |
| por diez segundos. Quitar un logotipo o una partida además se confirma antes. | RENO | mensaje:reno-md | src/lib/reno/guias/faq-sitio.md:23 | Logotipo | se queda |
| # Cómo se levanta un pedido | RENO | mensaje:reno-md | src/lib/reno/guias/flujo-4-pasos.md:1 | Pedido (panel) | se queda |
| Dos momentos: **Armar** (cliente, prendas y logotipo) y **Cerrar** (revisar, firmar y | RENO | mensaje:reno-md | src/lib/reno/guias/flujo-4-pasos.md:3 | Logotipo, Momentos (Armar · Cerrar) | cambiado (antes «Cuatro pasos, más una bienvenida…») |
| levantar). Se empieza en **Inicio**, que pregunta si el cliente ya está registrado. | RENO | mensaje:reno-md | src/lib/reno/guias/flujo-4-pasos.md:4 | Momentos (Armar · Cerrar), Inicio | se queda |
| su lista de precios, su condición de pago, su crédito y sus logotipos ya | RENO | mensaje:reno-md | src/lib/reno/guias/flujo-4-pasos.md:7 | Logotipo | se queda |
| agrega al **Pedido** (el panel de arriba a la derecha). | RENO | mensaje:reno-md | src/lib/reno/guias/flujo-4-pasos.md:12 | Pedido (panel) | se queda |
| 3. **Personalizar logotipo.** Desde el Pedido, cada prenda tiene su botón | RENO | mensaje:reno-md | src/lib/reno/guias/flujo-4-pasos.md:13 | Pedido (panel), Personalizar logotipo, Logotipo | se queda |
| «Personalizar logotipo». Primero el logotipo, después dónde va y de qué tamaño, | RENO | mensaje:reno-md | src/lib/reno/guias/flujo-4-pasos.md:14 | Personalizar logotipo, Logotipo | se queda |
| viéndolo sobre la prenda. Generar la vista bordada es opcional. | RENO | mensaje:reno-md | src/lib/reno/guias/flujo-4-pasos.md:15 | Bordado (técnica) | se queda |
| 4. **Cerrar.** «¿Así va tu pedido?»: desglose con la foto de cada prenda, el IVA, | RENO | mensaje:reno-md | src/lib/reno/guias/flujo-4-pasos.md:16 | Pedido (panel), Momentos (Armar · Cerrar) | se queda |
| el consentimiento, la firma y «Levantar el pedido», que da el folio. | RENO | mensaje:reno-md | src/lib/reno/guias/flujo-4-pasos.md:17 | Pedido (panel), Momentos (Armar · Cerrar) | se queda |
| El botón **Atrás** del encabezado acompaña todo el proceso. Nada de lo capturado | RENO | mensaje:reno-md | src/lib/reno/guias/flujo-4-pasos.md:24 | Atrás | se queda |
| se pierde al regresar; en cada pantalla dice a dónde lleva («Atrás · Prendas»). | RENO | mensaje:reno-md | src/lib/reno/guias/flujo-4-pasos.md:25 | Atrás | se queda |
| No hay ficha de composición, gramaje ni instrucciones de lavado por modelo. Es | RENO | mensaje:reno-md | src/lib/reno/guias/giros-y-recomendaciones.md:24 | Hoja de la prenda | se queda |
| Consentimiento, activar bordado, elegir logotipo o texto en la pantalla, generar la | RENO | mensaje:reno-md | src/lib/reno/guias/no-se-puede.md:7 | Logotipo, Bordado (técnica) | cambiado (antes «elegir logo o texto») |
| vista, firmar y confirmar. Tampoco confirma ni envía el pedido. No es una | RENO | mensaje:reno-md | src/lib/reno/guias/no-se-puede.md:8 | Pedido (panel) | se queda |
| piezas hay disponibles hoy. Se levanta el pedido y el surtido lo confirma la | RENO | mensaje:reno-md | src/lib/reno/guias/no-se-puede.md:23 | Pedido (panel) | se queda |
| 3. **Menos posiciones de bordado.** Cada posición se cobra por prenda: pasar de | RENO | mensaje:reno-md | src/lib/reno/guias/objeciones-y-dinero.md:14 | Bordado (técnica) | se queda |
| tres a una baja el pedido sin cambiar la prenda. | RENO | mensaje:reno-md | src/lib/reno/guias/objeciones-y-dinero.md:15 | Pedido (panel) | se queda |
| 4. **Logotipo ya digitalizado.** Si el cliente ya lo tiene en el índice, no se | RENO | mensaje:reno-md | src/lib/reno/guias/objeciones-y-dinero.md:16 | Logotipo | se queda |
| Se derivan del pedido, no son banderas que alguien active a mano: | RENO | mensaje:reno-md | src/lib/reno/guias/objeciones-y-dinero.md:29 | Pedido (panel) | se queda |
| digitalización (una vez por logotipo + técnica + tamaño en todo el pedido: arte | RENO | mensaje:reno-md | src/lib/reno/guias/objeciones-y-dinero.md:30 | Pedido (panel), Logotipo | se queda |
| nuevo o cambio de técnica, incluido bordado → estampado; un cambio de tamaño lo | RENO | mensaje:reno-md | src/lib/reno/guias/objeciones-y-dinero.md:31 | Bordado (técnica) | se queda |
| confirma Diseño). El recorte de manga es gratis siempre y el pedido Fast (por | RENO | mensaje:reno-md | src/lib/reno/guias/objeciones-y-dinero.md:32 | Pedido (panel), Pedido Fast | se queda |
| pedido para ese logotipo, con su clave y su monto. Los montos exactos los da el sistema; | RENO | mensaje:reno-md | src/lib/reno/guias/objeciones-y-dinero.md:35 | Pedido (panel), Logotipo | se queda |
| No son banderas guardadas: se derivan del pedido cada vez. | RENO | mensaje:reno-md | src/lib/reno/guias/precios-y-cargos.md:21 | Pedido (panel) | se queda |
| - **Digitalización**: una vez por logotipo + técnica + tamaño en todo el | RENO | mensaje:reno-md | src/lib/reno/guias/precios-y-cargos.md:25 | Logotipo | se queda |
| pedido, no por prenda. La generan un arte nuevo del cliente o un cambio de | RENO | mensaje:reno-md | src/lib/reno/guias/precios-y-cargos.md:26 | Pedido (panel) | se queda |
| técnica de un logotipo (también bordado → estampado). Un cambio de tamaño de | RENO | mensaje:reno-md | src/lib/reno/guias/precios-y-cargos.md:27 | Logotipo, Bordado (técnica) | se queda |
| un logotipo del catálogo se confirma con Diseño y no suma mientras tanto. El | RENO | mensaje:reno-md | src/lib/reno/guias/precios-y-cargos.md:28 | Logotipo | se queda |
| - **Pedido Fast**: se marca por partida y se anota para producción, sin costo | RENO | mensaje:reno-md | src/lib/reno/guias/precios-y-cargos.md:31 | Pedido (panel), Pedido Fast | se queda |
| mal contestado cuesta más que el pedido. | RENO | mensaje:reno-md | src/lib/reno/guias/problemas-y-correcciones.md:8 | Pedido (panel) | se queda |
| Lo que sí se puede resolver en el momento es lo del pedido que se está | RENO | mensaje:reno-md | src/lib/reno/guias/problemas-y-correcciones.md:10 | Pedido (panel) | se queda |
| capturando: quitar una prenda, corregir cantidades, cambiar un bordado. | RENO | mensaje:reno-md | src/lib/reno/guias/problemas-y-correcciones.md:11 | Bordado (técnica) | se queda |
| - **De cliente:** se regresa con Atrás a «Datos del cliente» y se busca el correcto. Nada se | RENO | mensaje:reno-md | src/lib/reno/guias/problemas-y-correcciones.md:15 | Atrás | cambiado (antes «Atrás al paso 1») |
| pierde. Si el pedido entero era de otra persona, conviene empezar de cero con | RENO | mensaje:reno-md | src/lib/reno/guias/problemas-y-correcciones.md:16 | Pedido (panel) | se queda |
| el botón de inicio, que avisa qué se pierde. | RENO | mensaje:reno-md | src/lib/reno/guias/problemas-y-correcciones.md:17 | Inicio | se queda |
| - **De lista de precios:** se cambia y todo el pedido se recalcula. Si un modelo | RENO | mensaje:reno-md | src/lib/reno/guias/problemas-y-correcciones.md:20 | Pedido (panel) | se queda |
| - **De bordado:** cambiar logotipo, posición o tamaño invalida la vista previa y | RENO | mensaje:reno-md | src/lib/reno/guias/problemas-y-correcciones.md:22 | Logotipo, Bordado (técnica) | se queda |
| La búsqueda de prendas, la de logotipos y la interpretación de lo que se dicta | RENO | mensaje:reno-md | src/lib/reno/guias/problemas-y-correcciones.md:27 | Logotipo | se queda |
| porque los montos los calcula el servidor. El pedido capturado queda guardado en | RENO | mensaje:reno-md | src/lib/reno/guias/problemas-y-correcciones.md:29 | Pedido (panel) | se queda |
| levanta el pedido y el surtido lo confirma la sucursal. El pedido lleva dos | RENO | mensaje:reno-md | src/lib/reno/guias/problemas-y-correcciones.md:35 | Pedido (panel) | se queda |
| # Logotipos | RENO | mensaje:reno-md | src/lib/reno/guias/subir-logo.md:1 | Logotipo | se queda |
| 1. **Ya está digitalizado.** Si en el índice de la sucursal hay logotipos a | RENO | mensaje:reno-md | src/lib/reno/guias/subir-logo.md:5 | Logotipo | se queda |
| 2. **Arte nuevo desde la tablet.** Se sube el archivo y el estudio de logotipos | RENO | mensaje:reno-md | src/lib/reno/guias/subir-logo.md:9 | Logotipo | se queda |
| En el índice hay decenas de logotipos con la misma descripción y distinta clave. | RENO | mensaje:reno-md | src/lib/reno/guias/subir-logo.md:16 | Logotipo | se queda |
| De los 26 859 logotipos del índice, 5 085 tienen su PNG publicado. Los demás | RENO | mensaje:reno-md | src/lib/reno/guias/subir-logo.md:21 | Logotipo | se queda |
| La digitalización se cobra una sola vez por **logotipo + técnica + tamaño** en | RENO | mensaje:reno-md | src/lib/reno/guias/subir-logo.md:27 | Logotipo | se queda |
| todo el pedido, nunca por prenda, por talla ni por posición: el mismo logotipo | RENO | mensaje:reno-md | src/lib/reno/guias/subir-logo.md:28 | Pedido (panel), Logotipo | se queda |
| - Un logotipo del catálogo en su técnica y tamaño no la lleva: conviene decírselo. | RENO | mensaje:reno-md | src/lib/reno/guias/subir-logo.md:32 | Logotipo | se queda |
| - Cambiar la técnica de un logotipo es otra digitalización, y se cobra; también | RENO | mensaje:reno-md | src/lib/reno/guias/subir-logo.md:33 | Logotipo | se queda |
| pasar de bordado a estampado. | RENO | mensaje:reno-md | src/lib/reno/guias/subir-logo.md:34 | Bordado (técnica) | se queda |
| - Cambiar el tamaño de un logotipo del catálogo puede ser otra digitalización: | RENO | mensaje:reno-md | src/lib/reno/guias/subir-logo.md:35 | Logotipo | se queda |
| El motivo de cada cargo lo dice el pedido (`digitalizaciones` en el resumen): | RENO | mensaje:reno-md | src/lib/reno/guias/subir-logo.md:38 | Pedido (panel) | se queda |
| ## El bordado no escala con la talla | RENO | mensaje:reno-md | src/lib/reno/guias/tallas.md:14 | Bordado (técnica) | se queda |
| El máximo bordable de cada posición es el mismo en todas las tallas. Un logotipo | RENO | mensaje:reno-md | src/lib/reno/guias/tallas.md:16 | Logotipo | se queda |
