# Fuentes de datos externas — no versionadas en este repo

Datos reales/derivados que el agente `reportes` (`.claude/agents/reportes.md`)
usa para alimentar el panel interno (B.3quater/B.3quinquies), pero que
**nunca entran al repo** por tamaño y/o por contener datos identificables
(RFC, id de cliente, folio). Solo los agregados ya reducidos que generan los
scripts de `apps/api/scripts/` se versionan (`apps/api/src/data/*.seed.json`).

## Export de pedidos — snapshot ene-ago 2026

- **Origen:** export real del ERP interno de UNITAM, `pedidos_2026_estatus`
  (2,047,255 filas / 1.4 GB, sin encabezados, un renglón por evento de
  estatus). Diego lo generó y lo dejó en este equipo el 2026-09-02.
- **Ruta local hoy** (de un solo equipo — ver "Pendiente" abajo):
  `C:\Users\SISTEMAS 11\PROCESOS DE BD\`
  - `pedidos_2026_estatus - copia.csv` — el export original completo, 1.4 GB.
  - `base_datos_demo_pedidos\` — ya separado en tablas limpias por Diego:
    - `pedidos.csv` (211,347 filas — un renglón por pedido, con RFC/id_cliente/folio)
    - `pedidos_eventos.csv` (2,047,255 filas — bitácora de estatus por pedido)
    - `catalogo_estatus.csv` (27 filas — catálogo de los 27 estatus posibles, agregado, sin PII)
    - `sucursales.csv` (674 filas — catálogo de sucursales con conteo de apariciones, sin PII)
    - `pedidos_muestra.json` / `.csv` (40 pedidos con eventos anidados, para mockear una API — **sí trae RFC/id_cliente**, no commitear tal cual)
    - `README.md` — diccionario de datos completo (columna por columna), léelo ahí, no se duplica aquí
    - `scripts/generar_base_demo.js`, `scripts/generar_muestra.js` — cómo Diego derivó todo esto del CSV original

## Qué SÍ vive en este repo

- `apps/api/scripts/generar-reporte-panel.mjs` — lee `pedidos.csv` (ruta por
  argumento o `REPORTES_CSV_PEDIDOS`, nunca hardcodeada) y genera
  `apps/api/src/data/reporte-pedidos-semanal.seed.json`: solo
  `{ semana, fecha, pedidos }` por semana — ningún campo identificable.
- Servido por `GET /api/reportes/pedidos-semanal`, consumido por
  `apps/kiosko/src/pages/PanelInterno.tsx`.

## Catálogo real de producto — `catalogo_productos_bordado` (Punto 1, 2026-09-02)

- **Ruta local:** `C:\Users\SISTEMAS 11\PROCESOS DE BD\catalogo_productos_bordado\`
  (mismo patrón que `base_datos_demo_pedidos`). Derivado de
  `SKUsPosicionesTamanosLogos (1).xlsx` — 442 SKUs, 88 modelos
  (`variantes_producto.csv`), 9,548 filas de posiciones de bordado con
  medidas máximas reales en cm, 39 combinaciones de tipo/tamaño de logo
  con precio. Diccionario de datos completo en su propio `README.md`, no
  se duplica aquí.
- **Fotos reales de producto (pendiente de recibir):** Diego tiene acceso
  a las fotos reales de todos los productos de unitam.com (miles de
  archivos, ~800MB). El nombre de archivo SÍ contiene el `modelo_base`
  (confirmado por Diego, 2026-09-02) — se emparejan por ese criterio, sin
  mapeo aparte.
- **Cómo se sirven (nunca copiadas al repo):** `apps/api/src/index.ts`
  registra un mount estático opcional en `/assets/catalogo-real/` apuntando
  a `process.env.FOTOS_REALES_DIR` — si esa variable no está definida, el
  catálogo sigue sirviendo placeholders sin romperse.
- **Script de validación (correr primero contra una muestra pequeña, no
  contra las 800MB de una vez):**
  ```
  node apps/api/scripts/emparejar-fotos-catalogo.mjs <carpeta-de-fotos>
  ```
  Genera `apps/api/src/data/reporte-emparejamiento-fotos.json`
  (gitignorado — es un reporte de trabajo, no un seed) con: productos
  emparejados, productos sin foto, fotos sin producto correspondiente.
  Validado en seco (carpeta vacía, 88 productos leídos correctamente,
  2026-09-02) — falta correrlo contra fotos reales.
- **Hecho (2026-09-02):** Diego dejó 117 fotos en
  `PROCESOS DE BD\fotos_productos_muestra\` (más de lo esperado para una
  muestra — cubre casi todo el catálogo de 88 modelos). Corrido
  `generar-catalogo-real.mjs`: 80/88 productos con foto real, 8 con
  placeholder + punto rojo. Los 88 productos reales se **agregaron** a
  `productos.seed.json`/`variantes.seed.json` (no reemplazaron los 8 de
  Fase 2 — son categorías distintas). Para correr el kiosko con las fotos
  reales: `FOTOS_REALES_DIR="C:\Users\SISTEMAS 11\PROCESOS DE BD\fotos_productos_muestra" npm run dev`
  en `apps/api`.
- **Pendiente:** cuando Diego mande el resto de las ~800MB (fotos
  faltantes de los 8 productos sin match, y de más líneas de producto que
  no cubre este Excel — bata clínica, filipina, industrial), re-correr el
  mismo script contra la carpeta completa. También pendiente: integrar
  `posiciones_bordado.csv`/`catalogo_posiciones.csv` (medidas reales de
  bordado en cm) a `posiciones-bordado.seed.json`, hoy con posiciones
  estimadas en % de Fase 3.

## Pendiente

- **La ruta de origen es local a este equipo.** Si más de una persona
  necesita regenerar reportes, esa carpeta debe moverse a un lugar
  compartido (hay Dropbox instalado en este equipo) antes de que el
  `reportes` agent dependa de una ruta que solo existe aquí.
- Cuando Diego pase un export más reciente (reemplazando este snapshot
  ene-ago 2026), correr de nuevo `generar-reporte-panel.mjs` contra el
  `pedidos.csv` nuevo y documentar el reemplazo en
  `docs/decisiones-producto.md` — no sobreescribir esta sección sin dejar
  rastro de qué cambió.
- Los números reales de este histórico (picos de pedidos/semana, por
  sucursal) son una referencia útil para las 3 cifras de volumen que
  `arquitecto` necesita en Fase 4 — pero no las sustituyen: se confirman
  con Diego antes de dimensionar la cola (B.1, B.6 Fase 4).
