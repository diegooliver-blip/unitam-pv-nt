# Arquitectura — UNITAM Sucursales

Fuente de verdad narrativa: `00-master-prompt.md` (B.1, B.3, B.6). Este
documento contiene el detalle técnico que se va confirmando/ajustando fase a
fase — el agente `arquitecto` es dueño de mantenerlo actualizado.

## Stack

- **Frontend (kiosko):** React 19 + TypeScript + Vite, Tailwind v4, Framer
  Motion + `motion` (sucesor de framer-motion, usado por componentes de
  KokonutUI), React Router, shadcn/ui (`shadcn@3.8.5` — ver B.3bis del
  master prompt sobre por qué no la 4.x) + registros `@kokonutui`
  (componentes de animación) y `@bklit` (gráficas, panel interno fuera de
  las 5 fases — ver B.3quater) (ver `docs/skills-externas.md`).
  `apps/kiosko/`. PWA (soporte offline con cola local e idempotencia) llega
  en Fase 4.
- **Backend:** Node.js + TypeScript + **Fastify** (decidido en Fase 2, ver
  `decisiones-producto.md`). `apps/api/`. Datos en archivos planos JSON
  (`apps/api/src/data/`) hasta Fase 4, cuando se reemplazan por PostgreSQL +
  Redis/BullMQ.
- **Verificación:** Playwright, `tests/e2e/` (agente `qa-verificacion`).
- **Reportes:** `apps/api/scripts/generar-reporte-panel.mjs` (agente
  `reportes`) agrega exports reales del ERP en `apps/api/src/data/*.seed.json`
  (sin datos identificables), servidos por `GET /api/reportes/*` y
  consumidos por `/panel`. Fuente cruda fuera del repo — ver
  `docs/fuentes-de-datos-externas.md`.

## Backend (Fase 2) — superficie real

```
GET  /api/health
GET  /api/sucursales
GET  /api/productos              -> catalogo completo (via adaptador)
GET  /api/productos/:sku
POST /api/leads                  -> { nombre, whatsappE164, consentimiento }
POST /api/pedidos                -> { sucursalId, leadId, items[] }
GET  /api/pedidos/:id
GET  /api/reportes/pedidos-semanal  -> agregado real por semana (agente `reportes`)
GET  /assets/catalogo/**         -> fotos placeholder por categoria (estatico)
```

Datos de referencia (`*.seed.json`, versionados en git, dueño: agente
`datos`): `sucursales`, `productos`, `variantes`, `logos`. Agregados
reales de solo lectura (`*.seed.json`, versionados en git, dueño: agente
`reportes`): `reporte-pedidos-semanal`. Datos de runtime
(`*.json` sin `.seed`, no versionados): `leads`, `pedidos`,
`envios-simulados-sistema-interno` (log de lo que el adaptador mock
"envió"). Ver `apps/api/src/store.ts`.

## Modelo de datos (Fase 1 — sujeto a migración formal cuando exista ORM/schema tool)

```sql
sucursales(id, nombre, codigo_interno, activa, fecha_alta)
productos(sku, nombre_modelo, genero, categoria, descripcion)
variantes(id, producto_sku, talla, color, precio_lista, es_precio_estimado)
pedidos(id, sucursal_id, folio, estatus, subtotal, iva, total, creado_en, sincronizado_en)
pedido_items(id, pedido_id, producto_sku, talla, color, cantidad, precio_unitario, requiere_bordado)
personalizaciones(id, pedido_item_id, posicion, logo_id, coordenadas_xpct, coordenadas_ypct)
logos(id, cliente_o_empresa, nombre, url_asset, clave_interna_pos)
leads(id, nombre, whatsapp_e164, consentimiento, creado_en)  -- tabla separada de pedidos
```

## Contrato del adaptador de integración (mock honesto desde el día uno)

```
POST /adaptador/pedidos            → envía un pedido al sistema interno (hoy: mock)
GET  /adaptador/logos               → catálogo de logos disponibles (hoy: mock)
GET  /adaptador/catalogo/sync       → sincroniza catálogo/precios (hoy: mock, con timestamp)
```

Aislado detrás de funciones de una sola responsabilidad
(`sincronizarCatalogoDesdeSistemaInterno()`, `obtenerLogosDisponibles()`,
`enviarPedidoASistemaInterno()`) — ningún otro módulo llama directo al
sistema interno ni a su mock. Mismo shape de datos que el sistema interno
real (SKU, talla, color, lista de precios, módulo de "Bordados e
Impresiones" con clave de logo y posición).

## Resiliencia y escala (Fase 4)

- Kiosko: cola local con id único por pedido, sincronización idempotente.
- Backend: nunca escribe síncrono contra el sistema interno — se desacopla
  con Redis + BullMQ.
- Rollout gradual por diseño: activar sucursales sin redeploy.
- Números reales de volumen (pedidos concurrentes/sucursal en hora pico,
  sucursales del primer piloto, latencia aceptable) **pendientes de
  confirmar con Diego** — no se inventan (ver B.6/Fase 4 en el master
  prompt).

## Estado

Este documento se crea vacío de decisiones de implementación reales porque
aún no existe código — se llena conforme el agente `arquitecto` tome
decisiones concretas (ORM, estructura de `apps/`/`packages/`, convención de
migraciones, etc.), cada una reflejada también en `decisiones-producto.md`.
