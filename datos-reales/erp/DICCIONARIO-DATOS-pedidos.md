# Base de datos DEMO — Pedidos y estatus (estática, provisional)

Este paquete es una **base de datos estática** derivada del export real `pedidos_2026_estatus - copia.csv`
(2,047,255 filas / 1.4 GB, sin encabezados). Se generó para que el agente/equipo que está construyendo
la nueva plataforma de pedidos tenga **datos realistas de referencia** durante la fase de DEMO, sin
necesidad de conectarse todavía al ERP real. No es una integración en vivo — es una fotografía fija
(enero–agosto 2026) para diseñar pantallas, probar flujos y definir el esquema de base de datos.

## Qué había en el archivo original

Cada fila del CSV original mezclaba dos cosas en un solo renglón muy ancho (73 columnas):

1. Los **datos del pedido** (cliente, sucursal, montos, fechas) — se repiten idénticos en cada fila del mismo pedido.
2. **Un evento de su historial de estatus** (código, descripción, fecha/hora, área) — esto es lo único que cambia fila a fila.

O sea: es un log de trazabilidad tipo "un pedido tiene muchos eventos", no una tabla plana normal.
Aquí ya viene **separado en tablas limpias** listas para usar.

## Archivos incluidos

| Archivo                | Filas      | Qué es                                                                            |
| ---------------------- | ---------- | --------------------------------------------------------------------------------- |
| `pedidos.csv`          | 211,347    | Un renglón por pedido (folio único), con sus datos generales y su estatus actual. |
| `pedidos_eventos.csv`  | 2,047,255  | El historial completo de estatus de cada pedido (bitácora), uno por evento.       |
| `catalogo_estatus.csv` | 27         | Catálogo de todos los estatus posibles, con categoría y orden sugerido del flujo. |
| `sucursales.csv`       | 674        | Catálogo de todas las sucursales/oficinas y tiendas físicas detectadas.           |
| `pedidos_muestra.json` | 40 pedidos | Subconjunto pequeño, con eventos anidados — ideal para mockear respuestas de API. |
| `pedidos_muestra.csv`  | 40 pedidos | Los mismos 40, en formato plano.                                                  |
| `scripts/`             | —          | Los scripts Node.js que generaron todo esto, por si llega un CSV más nuevo.       |

## Diccionario de datos — `pedidos.csv`

| Columna                                                      | Significado                                                                                                                                                                             |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `folio`                                                      | **Llave única del pedido** (ej. `G-000000000003438`). Úsala como ID en la nueva plataforma.                                                                                             |
| `sucursal`                                                   | Oficina/plaza administrativa que **facturó** el pedido (114 valores, ej. `2AGUASCALIENTES`, `5MONTERREY`).                                                                              |
| `sucursal_destino`                                           | Tienda física real donde se **entrega** el pedido (más granular, ej. `AGSBOSQUES4`, `ACAPULCO3`). Puede coincidir con `sucursal` en pedidos que se venden y entregan en el mismo punto. |
| `rfc_empresa`                                                | RFC del cliente/empresa que hizo el pedido (en muchos casos es una empresa que pide uniformes/mercancía personalizada).                                                                 |
| `terminal_caja`                                              | Punto de venta / caja donde se capturó.                                                                                                                                                 |
| `moneda`                                                     | Siempre `MXP` en la muestra.                                                                                                                                                            |
| `fecha_creacion` / `fecha_confirmacion` / `fecha_compromiso` | Fechas clave del ciclo del pedido (creación, confirmación, promesa de entrega).                                                                                                         |
| `forma_pago`                                                 | `CONTADO`, etc.                                                                                                                                                                         |
| `subtotal` / `iva` / `total` / `descuento` / `tasa_iva`      | Montos.                                                                                                                                                                                 |
| `anio` / `num_pedido`                                        | Año y folio numérico interno.                                                                                                                                                           |
| `num_autorizacion`                                           | Folio de autorización (ligado a la venta).                                                                                                                                              |
| `tipo_venta`                                                 | `MENUDEO`, `MAYOREO`, `MED MAYOREO`, `DISTRIBUIDOR`.                                                                                                                                    |
| `canal`                                                      | Canal de venta (`TIENDA`, etc.).                                                                                                                                                        |
| `almacen`                                                    | Almacén asignado (`PRINCIPAL`, etc.).                                                                                                                                                   |
| `id_cliente`                                                 | ID numérico del cliente.                                                                                                                                                                |
| `folio_interno`                                              | Folio de producción interno (formato tipo `P2AG34382`).                                                                                                                                 |
| `estatus_actual`                                             | Descripción del **último** estatus registrado para ese pedido (calculado).                                                                                                              |
| `fecha_ultima_actualizacion`                                 | Fecha/hora de ese último evento.                                                                                                                                                        |
| `num_eventos`                                                | Cuántos eventos de historial tiene ese pedido (útil para saber qué tan "vivo" está).                                                                                                    |

## Diccionario de datos — `pedidos_eventos.csv`

| Columna               | Significado                                                                                        |
| --------------------- | -------------------------------------------------------------------------------------------------- |
| `folio`               | Referencia al pedido (llave foránea a `pedidos.csv`).                                              |
| `estatus_codigo`      | Código corto interno del ERP (ej. `B`, `O`, `S1`). Ver `catalogo_estatus.csv`.                     |
| `estatus_descripcion` | Texto humano del estatus (ej. `ASIGNADO`, `FACTURADO`, `ENTREGADO AL CLIENTE`).                    |
| `fecha_hora`          | Momento exacto del cambio de estatus.                                                              |
| `area_o_usuario`      | Quién o qué área generó el evento (`ALMACEN`, `BORDADOS`, `DISTRIBUCION`, un usuario, etc.).       |
| `referencia`          | Dato adicional según el tipo de evento (número de guía, folio de retrabajo, etc. — a veces vacío). |

Ordena por `folio` + `fecha_hora` para reconstruir la línea de tiempo de un pedido (como un tracking de paquetería).

## Diccionario de datos — `catalogo_estatus.csv`

Lista los 27 estatus reales encontrados, agrupados en categorías (`Administrativo`, `Almacen`,
`Produccion`, `Distribucion`, `Calidad`, `Logistica`, `Entrega`, `Excepcion`, `Fin`) con un
`orden_sugerido` para pintar una barra de progreso o un stepper en la UI. **No todos los pedidos
pasan por todas las etapas** (por ejemplo, solo los productos personalizados pasan por Bordados/
Serigrafía/Arreglos), así que el stepper debe ser dinámico, no fijo.

Flujo típico observado:

```
ABIERTO/ASIGNADO → FACTURADO → IMPRESO → ENTRO A ALMACEN
        → [ENTRO/SALIÓ A BORDADOS | SERIGRAFIA | ARREGLOS]   (solo si aplica personalización)
        → SURTIDO (o SURTIDO PARCIAL)
        → AUDITADO (o AUDITADO RETRABAJO / AUDITADO DEMP)
        → GUIA GENERADA → ENVIADO A TIENDA → RECIBIDO EN TIENDA
        → ENTREGADO AL CLIENTE
Excepciones en cualquier punto: CANCELADO, BLOQUEADO, DETENIDO CON INCIDENCIA
```

## Diccionario de datos — `sucursales.csv`

Catálogo combinado de todos los nombres de ubicación que aparecen como origen (oficina que
factura) y/o destino (tienda de entrega), con conteo de apariciones de cada uno. Útil para poblar
un selector de sucursal en el formulario de "levantar pedido".

## `pedidos_muestra.json` — para mockear la API

Es un subconjunto de 40 pedidos elegidos a propósito para cubrir variedad de estatus (entregados,
cancelados, bloqueados, en proceso, en bordado, etc.), con sus eventos **ya anidados** en un arreglo
`eventos`. Está pensado para usarse directamente como:

- Respuesta simulada de un endpoint tipo `GET /api/pedidos/:folio`.
- Seed de un mock server (`json-server`, MSW, etc.) mientras no existe el backend real.

## Esquema sugerido para cuando exista base de datos real

```sql
CREATE TABLE pedidos (
  folio               VARCHAR(30) PRIMARY KEY,
  sucursal            VARCHAR(50),
  sucursal_destino    VARCHAR(50),
  rfc_empresa         VARCHAR(20),
  fecha_creacion      TIMESTAMP,
  fecha_compromiso    TIMESTAMP,
  forma_pago          VARCHAR(20),
  subtotal            DECIMAL(12,2),
  iva                 DECIMAL(12,2),
  total               DECIMAL(12,2),
  tipo_venta          VARCHAR(20),
  canal               VARCHAR(20),
  id_cliente          BIGINT,
  estatus_actual      VARCHAR(50),
  fecha_ultima_actualizacion TIMESTAMP
);

CREATE TABLE pedidos_eventos (
  id                  BIGSERIAL PRIMARY KEY,
  folio               VARCHAR(30) REFERENCES pedidos(folio),
  estatus_codigo      VARCHAR(5),
  estatus_descripcion VARCHAR(50),
  fecha_hora          TIMESTAMP,
  area_o_usuario      VARCHAR(50),
  referencia          VARCHAR(50)
);

CREATE TABLE catalogo_estatus (
  estatus_codigo   VARCHAR(5) PRIMARY KEY,
  estatus_descripcion VARCHAR(50),
  categoria        VARCHAR(20),
  orden_sugerido   INT
);

CREATE TABLE sucursales (
  nombre VARCHAR(50) PRIMARY KEY,
  veces_como_origen INT,
  veces_como_destino INT
);
```

Para el demo esto se puede cargar tal cual a SQLite/Postgres/una hoja de cálculo, o dejarse como
CSV/JSON plano si el agente prefiere leerlo directo en memoria.

## Limitaciones a tener presentes (es un snapshot, no la fuente de verdad)

- Es un **extracto estático** (ene–ago 2026). No refleja pedidos nuevos ni cambios posteriores.
- Varias columnas del CSV original no se incluyeron aquí (~40 campos técnicos del ERP sin significado
  claro desde afuera — flags internos, columnas casi siempre `NULL`). Si luego se necesita algo de ahí,
  el CSV original completo sigue existiendo en la carpeta raíz (`pedidos_2026_estatus - copia.csv`).
- `sucursal` vs `sucursal_destino` no es una jerarquía 100% limpia: algunas plazas se usan también
  como tienda de entrega puntual. Validar con el negocio antes de asumir una jerarquía rígida.
- Los nombres de columnas y categorías del catálogo de estatus son una interpretación razonable a
  partir de los datos, no una definición oficial del ERP — conviene confirmarlos con quien conoce el
  sistema origen antes de usarlos como contrato final de API.

## Cómo regenerar esto si llega un CSV más nuevo

```
node scripts/generar_base_demo.js   # regenera pedidos.csv, pedidos_eventos.csv, catalogo_estatus.csv, sucursales.csv
node scripts/generar_muestra.js     # regenera pedidos_muestra.json y pedidos_muestra.csv
```

Requieren Node.js (ya probado con v24) y que el CSV fuente esté un nivel arriba de esta carpeta,
con el mismo nombre `pedidos_2026_estatus - copia.csv`.
