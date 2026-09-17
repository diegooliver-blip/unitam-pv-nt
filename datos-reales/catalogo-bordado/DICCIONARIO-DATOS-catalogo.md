# Catálogo de productos, tallas y bordado (estático, provisional)

Este paquete viene de `SKUsPosicionesTamanosLogos (1).xlsx` (3 hojas: `SKUs`, `Posiciones`,
`TamañosLogotipos`). Igual que la base de pedidos, es un **snapshot estático** pensado para que
el agente que construye la nueva plataforma tenga **datos reales de producto** (prendas, tallas,
colores, precios, zonas de bordado y precios de personalización) con los que diseñar y poblar el
sitio, sin depender todavía de una conexión en vivo al ERP.

## Qué había en el Excel original

- **`SKUs`** (442 filas): catálogo de playeras/polos con su código, descripción libre y precio.
  La talla y el color venían **embebidos en el texto**, no en columnas separadas.
- **`Posiciones`** (9,548 filas): para la línea "Polo Caballero" (11 modelos genéricos), define
  en qué punto de la prenda se puede bordar un logo, con **medidas máximas reales** (ancho/alto o
  diámetro en cm) según el modelo, la talla y la posición elegida.
- **`TamañosLogotipos`** (39 filas): catálogo de tipos de personalización (Bordado, Bordado con
  Aplicación, Impreso, Parche, Gorra, Bordado dry action, Vinil) por tamaño (Chico/Mediano/
  Grande/Extra Grande), cada uno con su propio precio.

Aquí ya viene **separado, limpio y enriquecido** en tablas listas para consumir.

## Archivos incluidos

| Archivo                             | Filas               | Qué es                                                                                                                                                                                                 |
| ----------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `skus.csv`                          | 442                 | Catálogo plano: 1 fila = 1 SKU (modelo+color+talla), con género, material, manga, color y talla ya separados en columnas.                                                                              |
| `variantes_producto.csv`            | 88                  | 1 fila = 1 producto (modelo+color), con todas sus tallas y su rango de precio. **Ideal para el listado/grid de productos del sitio.**                                                                  |
| `posiciones_bordado.csv`            | 9,548               | Detalle completo: por modelo + talla + posición, la medida máxima de logo que cabe ahí.                                                                                                                |
| `catalogo_posiciones.csv`           | 131                 | Catálogo único de posiciones de bordado (dónde y cómo se ve cada una), para un selector "elige dónde va tu logo".                                                                                      |
| `modelos_bordado.csv`               | 11                  | Los 11 modelos de "Polo Caballero" con bordado configurado, y si ya tienen o no precio de venta en `skus.csv`.                                                                                         |
| `tamanos_logotipos.csv`             | 39                  | Catálogo de personalización: tipo + tamaño + precio.                                                                                                                                                   |
| `tallas.csv`                        | 9                   | Catálogo transversal de códigos de talla con una etiqueta sugerida.                                                                                                                                    |
| `ejemplo_producto_website.json`     | 5 productos         | Mock listo para pintar una página de producto (nombre, color, precio desde/hasta, tallas con SKU y precio).                                                                                            |
| `ejemplo_configurador_bordado.json` | 1 producto completo | Mock de un "configurador": posiciones disponibles con su medida máxima + todos los tipos/tamaños de logo con precio. **Esto es el payload que necesitaría el paso "personaliza tu prenda" del sitio.** |
| `scripts/`                          | —                   | Scripts Node.js que generaron todo, por si llega un Excel más nuevo o con más líneas de producto.                                                                                                      |

## Diccionario de datos — `skus.csv` / `variantes_producto.csv`

| Columna                                                                                        | Significado                                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sku`                                                                                          | Código único de producto (modelo + color + talla). Úsalo como ID de variante en el sitio.                                                                                           |
| `modelo_base`                                                                                  | El SKU sin los 2 últimos caracteres de talla — identifica el producto (modelo+color) sin importar la talla. Llave para agrupar en `variantes_producto.csv`.                         |
| `talla_codigo`                                                                                 | Código real de talla tal como lo usa el ERP (`XS`,`0S`,`CH`,`0M`,`0L`,`XL`,`2L`,`3L`,`4L`). Ver `tallas.csv`.                                                                       |
| `talla_orden`                                                                                  | Orden numérico para ordenar tallas de chica a grande en un selector.                                                                                                                |
| `genero`                                                                                       | `Caballero` / `Dama` / `NA` (extraído del texto; `NA` cuando la prenda es unisex o no lo menciona).                                                                                 |
| `material`                                                                                     | Composición de tela extraída del texto (ej. `100% ALG`, `50P/50A`). Puede venir vacío si no se detectó un patrón reconocible.                                                       |
| `manga`                                                                                        | `Larga` / `Corta` cuando aplica.                                                                                                                                                    |
| `sin_logo`                                                                                     | `S` si la descripción indica explícitamente "sin logo" (`S/LOG`).                                                                                                                   |
| `color_aprox`                                                                                  | Color extraído automáticamente del texto libre. **Es una aproximación, no un catálogo de colores controlado** — revisar antes de usarlo como filtro "oficial" de color en el sitio. |
| `descripcion` / `precio` / `lista_precio`                                                      | Tal como venían en el Excel.                                                                                                                                                        |
| _(en `variantes_producto.csv`)_ `tallas_disponibles`, `num_tallas`, `precio_min`, `precio_max` | Agregados por producto, para tarjetas de catálogo tipo "Desde $131.90".                                                                                                             |

## Diccionario de datos — `posiciones_bordado.csv` / `catalogo_posiciones.csv`

| Columna                          | Significado                                                                                                                                                                                                            |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `generico`                       | Código del modelo de prenda (uno de los 11 en `modelos_bordado.csv`).                                                                                                                                                  |
| `sublinea`                       | Código de "programa" de bordado (`01`,`03`,`05`...). **Importante:** la misma `clave` de posición significa cosas distintas según la `sublinea` — la llave real de significado es `sublinea + clave`, no `clave` sola. |
| `clave`                          | Código corto de la posición de bordado.                                                                                                                                                                                |
| `talla`                          | Talla para la que aplica esa medida máxima.                                                                                                                                                                            |
| `ancho_max_cm` / `alto_max_cm`   | Medida máxima del logo en esa posición, cuando es rectangular.                                                                                                                                                         |
| `diametro_max_cm`                | Medida máxima cuando la posición es circular (ej. gorras, mangas).                                                                                                                                                     |
| `tipo_prenda`                    | Siempre "Polo Caballero" en este extracto (ver limitaciones).                                                                                                                                                          |
| `descripcion` / `especificacion` | Texto de la instrucción de bordado (para producción, no necesariamente para mostrar al cliente tal cual).                                                                                                              |

`catalogo_posiciones.csv` es la versión "catálogo" sin duplicar 9,548 veces la misma descripción:
131 combinaciones únicas de `sublinea+clave`, con cuántas veces se usa cada una.

## Diccionario de datos — `tamanos_logotipos.csv`

| Columna                                   | Significado                                                                                                                   |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `tipo`                                    | Técnica de personalización: `Bordado`, `Bordado con Aplicación`, `Bordado dry action`, `Impreso`, `Parche`, `Gorra`, `Vinil`. |
| `tamano`                                  | `Chico` / `Mediano` / `Grande` / `Extra Grande`.                                                                              |
| `clave`                                   | Código interno del cargo de personalización (para ligarlo a un pedido).                                                       |
| `descripcion` / `precio` / `lista_precio` | Tal como venían en el Excel.                                                                                                  |

## Cómo se conecta esto con el sitio de "levantar pedido"

Flujo sugerido para la pantalla de producto/pedido:

1. **Catálogo de productos** → usar `variantes_producto.csv` (88 productos) para el grid/listado,
   mostrando color, material, género y precio "desde".
2. **Selector de talla** → al elegir un producto, listar sus `tallas_disponibles` y resolver el
   `sku` + precio exacto desde `skus.csv`.
3. **¿Personalizar con logo?** → si el modelo tiene bordado configurado (`modelos_bordado.csv`,
   columna `tiene_skus_con_precio`), mostrar el configurador:
   - Selector de posición → `catalogo_posiciones.csv` (descripción legible).
   - Al elegir posición + talla, validar el tamaño máximo de logo con `posiciones_bordado.csv`
     (`ancho_max_cm`/`alto_max_cm`/`diametro_max_cm`) — esto evita que el cliente pida un logo
     que físicamente no cabe.
   - Selector de tipo y tamaño de logo → `tamanos_logotipos.csv`, filtrando por los tamaños que sí
     quepan según el paso anterior.
4. **Precio final** = precio del SKU (`skus.csv`) + precio del logo elegido (`tamanos_logotipos.csv`).
5. El pedido resultante puede alimentar el mismo modelo de `folio` + eventos de estatus que ya
   armamos en `../base_datos_demo_pedidos/` — ese es el histórico de a dónde va un pedido después
   de creado (bordado, almacén, envío, entrega); este catálogo es lo que existe **antes**, al
   momento de armar el pedido.

Los dos JSON de ejemplo (`ejemplo_producto_website.json` y `ejemplo_configurador_bordado.json`)
están pensados para pegarse directo como mocks de esas dos pantallas mientras no hay backend real.

## Limitaciones a tener presentes

- **Solo cubre "Polo Caballero"**: la hoja `Posiciones` solo trae posiciones de bordado para los
  11 modelos de esa línea. Si el sitio va a vender otras líneas (gorras, chamarras, playeras dama
  sueltas, etc.), va a hacer falta el mismo tipo de export para esas líneas — hoy no existe en este
  Excel.
- **`SKUs` y `Posiciones` no están 100% cruzados**: de los 11 modelos de bordado, solo 2
  (`PLCSCPPJ62`, `PLCSTPCJ63`) tienen coincidencia de precio real en `skus.csv` (columna
  `tiene_skus_con_precio` = `S` en `modelos_bordado.csv`). Los otros 9 modelos tienen definida su
  zona de bordado pero **no tienen un SKU con precio en este extracto** — para venderlos en el
  sitio hace falta pedir ese precio al negocio.
- **`color_aprox`, `genero`, `material` y `manga` son extraídos automáticamente** de texto libre
  con reglas heurísticas (ver `scripts/generar_catalogo.js`), no son catálogos oficiales del ERP.
  Sirven perfecto para armar la demo y los filtros del sitio, pero antes de tratarlos como
  catálogo definitivo (ej. una lista fija de colores de marca) conviene que alguien del negocio
  los revise.
- Las etiquetas de `tallas.csv` (`etiqueta_sugerida`) son una interpretación razonable de los
  códigos (`0S`,`CH`,`0M`,`0L`,...) — confirmar con el negocio el nombre exacto que quieren mostrar
  al cliente final (ej. si "0L" debe decir "Grande" o "L").
- Es un snapshot fijo: si el negocio agrega productos, cambia precios o agrega posiciones nuevas,
  hay que volver a exportar el Excel y regenerar estos archivos.

## Cómo regenerar esto si llega un Excel más nuevo

```
npm install xlsx          # una sola vez, en la carpeta PROCESOS DE BD
node scripts/generar_catalogo.js       # regenera skus, variantes, posiciones, catálogos y tallas
node scripts/generar_muestra_json.js   # regenera los dos JSON de ejemplo
```

Requiere Node.js (probado con v24) y que el Excel fuente esté un nivel arriba de esta carpeta,
con el mismo nombre `SKUsPosicionesTamanosLogos (1).xlsx`.
