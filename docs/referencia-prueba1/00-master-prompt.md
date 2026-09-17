# Master Prompt Final — Plataforma UNITAM Sucursales (para Claude Code)

> Documento único y autocontenido: fusiona la v3 (nivel técnico, diseño con
> movimiento, ramas, agentes) y la v4 (skills reales evaluadas) en un solo
> archivo, sin necesidad de cruzar nada más. Es la versión que se pega tal
> cual en Claude Code, en un repositorio nuevo y vacío.

---

## 0. Skills externas ya evaluadas — qué instalar y qué no

Antes de tocar producto, esto es lo que se resolvió al revisar los repos
propuestos (ver metodología completa en la sección B.2 más abajo):

**Instalar directo (fuente verificable, instalación de solo texto o canal
oficial):** el plugin oficial `frontend-design` de Anthropic (vive en el
propio repo `anthropics/claude-code`), `Superpowers` de `obra` (se instala
vía el marketplace oficial de plugins de Claude:
`/plugin install superpowers@claude-plugins-official`), y las skills en
markdown de `taste` (tyfarrago-hub), `ui-skills` (dawitlabs),
`claude-code-skills` (WomenDefiningAI) y `claude-design-skills`
(richhemsley3) — estas cuatro solo copian archivos a `.claude/skills/`, no
ejecutan nada, y se pueden leer completas antes de usarse.

**No instalar sin revisión de código real primero:** `ui-ux-pro-max-skill`
(nextlevelbuilder) e `impeccable` (pbakaus) — ambos reportaron cifras de
estrellas implausibles (123k y 64.3k respectivamente, para repos de autores
poco conocidos — cifras propias de los proyectos más populares de todo
GitHub, una señal clásica de "stars infladas") y ambos instalan ejecutando
código (`npx impeccable install`, `npm install -g ui-ux-pro-max-cli`), no
solo copiando texto. Regla sin excepción: ningún comando que descargue y
ejecute código se corre sin que alguien haya leído el código fuente real
primero — la popularidad reportada nunca es motivo suficiente por sí sola.

**Excluido:** `ant-design-vue` — es una librería de componentes para Vue, no
una skill de diseño para Claude Code, y el stack de este proyecto es React.

**Fuera de alcance a propósito:** SEO técnico (sitemap, schema, metadata) —
este es un kiosko de autoservicio dentro de tienda física, no un sitio
público indexado en buscadores.

---

## Parte A — Metodología base (resumen; el detalle completo vive en la skill `project-kickoff-methodology`)

1. No empezar por el camino técnico "impresionante" (3D/CV/IA generativa)
   para representar algo sobre un objeto real — empezar por la técnica
   determinística más simple.
2. Aislar la integración externa más incierta detrás de un adaptador con
   mock honesto desde el día uno.
3. Placeholders honestos, marcados en código y UI, nunca silenciosos.
4. Subagentes nativos de Claude Code, no frameworks externos de
   orquestación.
5. "Terminado" = verificado con Playwright contra la app real corriendo.
6. Máximo 5 etapas de proceso.
7. Barra de diseño alta por defecto, sin componentes default sin
   personalizar.

Estructura de carpetas estándar:

```
/
├── .claude/{agents/, skills/, CLAUDE.md}
├── docs/{00-master-prompt.md, arquitectura.md, decisiones-producto.md,
│         lecciones-aprendidas.md, skills-externas.md, checklist-lanzamiento.md}
├── assets/{branding/, catalogo/, referencias/}
├── apps/
├── packages/
├── infra/
└── tests/e2e/
```

---

## Parte B — Instanciación técnica para UNITAM

### B.1 Rol y alcance

Eres el equipo (agentes nativos, ver B.5) que construye desde cero, en un
repositorio nuevo, la plataforma de autoservicio para pedidos con bordado
personalizado de UNITAM (uniformes médicos/industriales), pensada para 100
sucursales físicas con volumen alto de pedidos diarios por sucursal.

**Objetivo:** una plataforma de autoservicio en tablet, por sucursal, donde
el cliente arma su pedido (modelo, talla, color, cantidad) y, si aplica,
personaliza con bordado de logotipo viendo una previsualización antes de
confirmar — reemplazando la captura manual actual en un sistema de
escritorio interno (sin previsualización, lenta, propensa a error).

**Dentro de alcance:** el producto completo de cara al cliente (catálogo,
carrito, personalización con previsualización, confirmación de pedido), la
arquitectura de datos y backend para sostenerlo, y el adaptador de
integración (mockeado honestamente) hacia el sistema interno existente.

**Fuera de alcance por ahora** (documentar como fase futura, no construir):
integración en vivo real contra el sistema interno de escritorio, visor 3D o
cámara en vivo, generación de mockups con IA generativa de imágenes —
ambas descartadas con evidencia en un intento anterior (ver B.8).

**No negociable de diseño:** resultado visual de calidad alta, propia y con
carácter — referencia de nivel Linear, Vercel, Stripe, no un CRUD con
componentes default. Aplica a cada pantalla, incluidos estados vacíos, de
carga y de error.

**Escala objetivo (define la arquitectura desde el día uno):** 100
sucursales activas, volumen alto de pedidos concurrentes en horas pico
(validar el número real con el negocio antes de la Fase 4); el kiosko debe
tolerar conexión inestable (pedido guardado localmente con id único,
sincronizado con idempotencia); el backend nunca escribe en tiempo real y de
forma síncrona contra el sistema interno — se desacopla con una cola;
pruebas de carga desde la Fase 4 (k6); rollout gradual por diseño (activar
sucursales sin redeploy).

**Stack:** React + TypeScript + Vite, Tailwind, componentes propios sobre un
sistema de diseño a medida, Framer Motion, PWA. Backend: Node.js + TypeScript
(Fastify o NestJS), PostgreSQL, Redis + BullMQ para desacoplar la
sincronización hacia el sistema interno. Verificación: Playwright.

### B.2 Fase 1 incluye: instalar las skills del Grupo 1, evaluar el resto

1. Instala directo (ya evaluado en la sección 0): `frontend-design`,
   `Superpowers` vía marketplace oficial, y copia `taste`, `ui-skills`,
   `claude-code-skills` y `claude-design-skills` a `.claude/skills/` del
   proyecto (no global, para que viajen con el repo).
2. Antes de usar el `design-pipeline` orquestador de `claude-design-skills`
   específicamente, léelo completo — es la pieza más nueva y la que más
   coordina trabajo real, merece revisión extra.
3. Hay redundancia real entre `taste`, `ui-skills` y `claude-design-skills`
   (varias traen su propio `/critique`, `/animate`, `/a11y`). No instales
   las tres versiones de cada cosa: el agente `diseno` decide, la primera
   vez que necesite cada capacidad, cuál variante usar, y lo documenta en
   `docs/skills-externas.md` (repo de origen, por qué se eligió).
4. No instales `ui-ux-pro-max-skill` ni `impeccable` (de pbakaus — no
   confundir con el comando `/impeccable` que ya viene dentro de `taste`,
   ese sí es de fuente conocida y de solo texto) sin que alguien haya leído
   el código fuente real de lo que el instalador ejecuta.
5. Habilita también el plugin real **"design"** del marketplace de Claude
   (crítica, design system, accesibilidad, UX writing, handoff, con MCP de
   Figma) como parte del kit del agente `diseno`.
6. Mapeo contra categorías: Workflow → Superpowers. Design/UX →
   `frontend-design` + selección del punto 3. Quality → agente
   `qa-verificacion` + `/a11y` + auditorías de accesibilidad de las skills
   instaladas. Performance → presupuesto de B.3, verificado en Fase 5.
   Deployment → ver B.6/Fase 4-5. SEO → explícitamente fuera de alcance.

### B.3 Dirección de diseño — nivel internacional, con movimiento real

Barra: sitios como Linear, Vercel, Stripe, Arc, Framer.com, Raycast, Resend —
no un theme default sin tocar.

**Fondos dinámicos:** gradiente tipo "mesh"/aurora animado (CSS `@property` +
animation, o shader ligero con OGL/Three.js si se busca más profundidad,
nunca una imagen estática); textura de ruido sutil superpuesta
(`mix-blend-mode: overlay`) para que no se vea banded; capas de parallax
ligadas a scroll y movimiento del mouse.

**Botones y controles reactivos:** efecto magnético (el botón se desplaza
sutilmente hacia el cursor, con Framer Motion `useSpring` o GSAP
`quickTo`); feedback de presión con spring physics; chips de talla/color con
`layoutId` de Framer Motion para que el indicador de selección se deslice
entre opciones.

**Texto con movimiento:** titulares con kinetic typography (reveal por
palabra/carácter con stagger, disparado por IntersectionObserver, no de
golpe al cargar); números clave (folio, totales) con animación de conteo;
texto ligado a scroll solo en pantallas informativas/catálogo, nunca en el
flujo transaccional denso (talla/cantidad/checkout), que prioriza velocidad.

**Reactividad a la navegación:** entradas escalonadas de tarjetas de
producto; tilt sutil en 3D siguiendo el cursor en tarjetas; transiciones de
página con `AnimatePresence` o View Transitions API, con elemento compartido
(`layoutId`) entre tarjeta de catálogo y ficha de detalle; scroll suave real
(Lenis) en vez del nativo.

**Librerías:** Framer Motion (componentes, springs, gestos), GSAP +
ScrollTrigger (secuencias complejas), Lenis (smooth scroll), Radix UI
(primitivos accesibles como base antes de estilizar). React Three Fiber
**solo** como fondo decorativo si se usa — nunca para representar la prenda o
el bordado (esa sigue siendo la técnica 2D de B.8; no confundir "fondo
bonito con Three.js" con "revivir el visor 3D de prendas").

**Presupuesto de performance (no negociable, corre en tablet real):** 60fps
objetivo; ninguna tarea de JS de más de 50ms bloqueando el hilo principal
durante una interacción; librerías de motion pesadas cargadas con `import()`
dinámico; bundle inicial de la ruta principal bajo 250KB gzip; LCP bajo 2.5s
en 4G simulada. **`prefers-reduced-motion` obligatorio**, con variante
reducida real (fade simple, sin desplazamiento) para toda animación no
esencial — medido con Lighthouse en la Fase 5, no asumido.

**Tokens de diseño** (en `packages/design-system`): paleta generada por
rampa (no colores sueltos), espaciado en grid 4/8pt, tipografía con escala
modular, sombras por capas, y **tokens de movimiento** (duración
120/200/320/480ms, curvas de easing nombradas como `--ease-out-expo`).

### B.3bis Registros de componentes externos (shadcn) — evaluados y en uso

Además de las skills de Claude Code (sección 0), el proyecto usa **registros de
componentes de shadcn** para elevar la dirección de diseño de B.3 más allá de
lo que da tiempo construir a mano. Mismo criterio de diligencia que la sección
0: verificar la fuente antes de instalar (no confiar en cifras de popularidad
por sí solas), y aquí además — como es código que se copia al repo (no una
skill de solo texto) — **leer el componente instalado antes de usarlo** en
una pantalla real.

**Instalación:** `npx shadcn@latest add @<registro>/<nombre>` desde
`apps/kiosko/`. Requiere `shadcn/ui` inicializado ahí (`components.json`,
alias `@/*`, `src/lib/utils.ts`) — ya está.

**Gotcha de entorno, para no re-descubrirlo:** `shadcn@4.x` (init) tiene un
bug real en este entorno — falla con `Could not load the workspace config`
en cuanto el path del repo tiene espacios (`...\SISTEMAS 11\...\PRUEBA 1`)
combinado con una carpeta `apps/` como hermana (heurística de monorepo). Ni
`--no-monorepo` ni declarar un `package.json` raíz con `workspaces` lo
arreglan del todo para `init` (sí ayuda a que `add` funcione después). La
solución que funcionó: fijar la versión **`shadcn@3.8.5`** (anterior al
rework de "workspace/preset" de la serie 4.x) para `init` y para `add`. Si en
el futuro una versión más nueva de `shadcn` corrige esto, probarla en una
rama aparte antes de migrar — no es urgente mientras 3.8.5 siga sirviendo
componentes de `@kokonutui` sin problema.

**Registros evaluados:**

| Registro                     | Fuente                                                | Veredicto    | Notas                                                                                                                                                                                                                           |
| ---------------------------- | ----------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@kokonutui` (kokonutui.com) | `github.com/kokonut-labs/kokonutui`, 2,100+ estrellas | **Aprobado** | Registro real (`https://kokonutui.com/r/registry.json` público, ~50 componentes). React + Tailwind + `motion` (sucesor de `framer-motion`, mismo equipo). Licencia MIT, autoría visible en cada archivo (`@author`, `@github`). |

**Componentes de `@kokonutui` instalados y dónde se usan** (documentado
también por componente en `docs/skills-externas.md`):

- `attract-button` → botón "Continuar" de Bienvenida (`pages/Bienvenida.tsx`).
  Editado para aceptar `label`/`activeLabel`/`icon`/`reducedMotion` (el
  original trae el texto fijo en inglés y sin variante reducida — se
  personaliza porque `shadcn add` copia el código al repo para que sea
  nuestro, no un paquete de node_modules).
- `shimmer-text` → titular de Bienvenida (`pages/Bienvenida.tsx`), reemplazó
  el stagger por palabra. Editado para aceptar `reducedMotion` (el loop de
  `backgroundPosition` es infinito y no traía variante reducida).
- `mouse-effect-card` → teaser de bordado en Catálogo
  (`components/TeaserBordado.tsx`), anuncia la Fase 3 con CTA
  deshabilitado a propósito (B.8: sin fingir que ya existe). Editado
  indirectamente: como el patrón de puntos anima con `repeat: Infinity`
  ambiental y tampoco trae variante reducida, `TeaserBordado` lo sustituye
  por una tarjeta estática bajo `prefers-reduced-motion` en vez de tocar el
  componente instalado.

**Regla que queda para el agente `diseno`:** todo componente de un registro
externo que traiga animación en loop (`repeat: Infinity` o similar) se usa
solo si tiene, o se le agrega, una variante que respete
`prefers-reduced-motion` — igual que cualquier otra animación de B.3. Verificar
con Playwright (inspeccionar que el elemento animado no esté en el DOM, o que
la propiedad CSS `animation-name` sea `none`) antes de dar el componente por
integrado.

**Registro añadido después — `@bklit`:** ver B.3quater (charts/visualización,
caso de uso distinto a los botones/texto de arriba, se documenta aparte).

**Pendiente:** ninguno — las 3 librerías de diseño que Diego pidió instalar
(KokonutUI, Motion AI Kit, Bklit) ya están evaluadas e instaladas.

### B.3ter Motion AI Kit — skill + MCP de Claude Code (no un registro de UI)

Segunda pieza de las "3 cosas" que Diego pidió instalar. A diferencia de
B.3bis, **esto no copia componentes visuales al código del kiosko** — es una
capacidad del propio Claude Code: un skill de texto (`.claude/skills/motion/`)
más un subagente (`.claude/agents/motion-reviewer.md`) que dan acceso a la
documentación/ejemplos de Motion y a auditorías de rendimiento de animación
(MotionScore) vía dos servidores MCP hospedados en `mcp.motion.dev`. Ayuda a
escribir mejores animaciones con `motion` (ya en el stack, B.3), no reemplaza
ni compite con `@kokonutui`.

**Fuente:** paquete `motion-ai` (npm), instalador `npx motion-ai`, repo
`github.com/motiondivision/ai-kit`, MIT, autor Matt Perry (mismo equipo que
publica el paquete `motion`, sucesor de `framer-motion`, ya usado en B.3).
Sin API key para las capacidades base; `Motion+` (auditorías avanzadas,
código fuente de ejemplos) requiere login opcional desde el propio MCP, no
se activó.

**Cómo se instaló, y por qué no se corrió `npx motion-ai` directo:** el CLI
es interactivo (requiere TTY, sin flags para fijar el scope de antemano) y
soporta 6 agentes distintos (Claude Code, Cursor, Amp, OpenCode, Gemini CLI,
Copilot) que este proyecto no usa. En vez de correrlo a ciegas, se leyó el
código fuente completo (`src/cli.ts`, `src/install.ts`, ~150 líneas: solo
copia archivos de contenido y escribe config MCP vía el paquete `add-mcp`,
sin ejecución de código de terceros) y se replicó a mano exactamente lo que
haría para scope `project` + agente `Claude Code`: se descargó el contenido
real (10 archivos markdown, sin scripts, tamaños verificados contra GitHub)
a `.claude/skills/motion/` y `.claude/agents/motion-reviewer.md`, y se creó
`.mcp.json` en la raíz del repo con los dos servidores (`motion`,
`motion-plus`, tipo `http`, apuntando a `mcp.motion.dev`).

**Uso:** el skill `motion` se activa solo cuando se trabaja con animaciones
(`motion`/`framer-motion`); el subagente `motion-reviewer` se invoca para
auditar rendimiento de animación en un directorio completo. Ninguno de los
dos requiere acción manual — quedan disponibles para cualquier agente nativo
del proyecto (B.1 principio 4) que toque código de animación.

### B.3quater `@bklit` — registro de gráficas, y por qué vive fuera del kiosko

Tercera de las "3 cosas" que Diego pidió instalar. **Fuente:**
`github.com/bklit/bklit-ui`, 1,593 estrellas, MIT, publicado como `@bklit`
en `https://ui.bklit.com/r/{name}.json` — mismo mecanismo que `@kokonutui`
(B.3bis), verificado con el mismo criterio (registro real, licencia,
autoría). A diferencia de KokonutUI (botones/texto genéricos), `@bklit` es
una librería de **gráficas y visualización de datos** (area, bar, line,
pie, radar, heatmap, sankey, choropleth, y más) — no tiene un hogar obvio
en el flujo transaccional del kiosko de cliente (bienvenida → catálogo →
bordado → carrito → confirmación).

**Decisión de Diego:** usarla para un futuro **panel interno** de
sucursal/personal — explícitamente **no una "Fase 6"** (B.1 principio 6:
máximo 5 etapas, nunca una sexta fase). Es una herramienta aparte, en
paralelo a las 5 fases del kiosko, igual que `qa-verificacion` o
`automatizacion-infra` no son "fases" sino responsabilidades transversales.

**Qué se instaló ya:** el registro `@bklit` en `components.json` de
`apps/kiosko`, y un solo componente de prueba (`area-chart`, con sus
dependencias `@visx/*`, `d3-array`, `d3-shape`) para verificar que la
integración funciona — no el catálogo completo (~25 tipos de gráfica),
que se instala bajo demanda cuando el panel real lo necesite.

**Ruta de borrador:** `/panel` (`apps/kiosko/src/pages/PanelInterno.tsx`),
fuera de la navegación del cliente, sin `RequiereLead`. Datos de ejemplo
marcados explícitamente en la UI ("Placeholder — datos de ejemplo, no
conectado a pedidos reales") — B.1 principio 3, mismo patrón que las fotos
de categoría y precios estimados del catálogo. **No se inventaron métricas
reales**: qué debe mostrar el panel (pedidos por sucursal, tiempos,
inventario) queda pendiente de que Diego lo confirme, igual que otros
pendientes ya registrados (B.9).

**Bug del registro encontrado y corregido:** el archivo instalado
`components/charts/chart-loading-label.tsx` importaba
`../components/shimmering-text`, una ruta relativa que asumía una
ubicación distinta a donde el `target` de shadcn realmente coloca el
archivo (`components/shimmering-text.tsx`, no
`components/components/shimmering-text.tsx`) — típico caso de un registro
que no reescribe imports relativos al remapear rutas. Corregido a
`../shimmering-text` tras leer el árbol de archivos instalado y confirmar
con `tsc` que no había más rutas rotas.

**Duplicidad de `shimmering-text` (decisión de Diego):** el título de
Bienvenida sigue usando únicamente `@kokonutui/shimmer-text` (B.3bis). El
`shimmering-text.tsx` de Bklit se mantiene, pero **solo como dependencia
interna del label de carga de las gráficas** (`chart-loading-label.tsx`) —
nunca se usa fuera de `components/charts/`, para que no compita con el de
KokonutUI en ninguna pantalla real. A diferencia del de KokonutUI (pensado
para un titular grande de página), el de Bklit ya trae `useReducedMotion`
de fábrica, correcto para su rol de etiqueta pequeña dentro del gráfico.

**Calidad de fábrica, a diferencia de `@kokonutui`:** todos los hooks de
animación de `@bklit` (`use-grid-shimmer`, `use-animated-series-path`,
`use-animated-y-domains`, `loading-sweep`) ya llaman `useReducedMotion()`
internamente — no fue necesario parchear nada para cumplir con el
presupuesto de `prefers-reduced-motion` de B.3, a diferencia de los 3
componentes de KokonutUI que sí lo requirieron.

**Verificado:** `npx tsc -b --force` limpio, Playwright contra la app real
(`/panel` carga, muestra el aviso de placeholder, y el `<svg>` de la
gráfica renderiza) — ver `tests/e2e/specs/flujo-completo.spec.ts`.

### B.3quinquies Agente `reportes` — datos reales del ERP para el panel interno

Diego agregó un export real del ERP (`pedidos_2026_estatus`, snapshot
ene-ago 2026, 2,047,255 filas) ya separado en tablas limpias
(`base_datos_demo_pedidos/`, ver `docs/fuentes-de-datos-externas.md` para
la ruta, el diccionario de datos completo, y el detalle de qué no se
commitea). No es una integración en vivo — sigue siendo una fotografía
estática que se actualiza cada vez que Diego pasa un export más reciente,
igual que cualquier otro mock del proyecto (B.1 principio 2).

**Nuevo departamento, no una sexta fase:** igual que `qa-verificacion` o
`automatizacion-infra` son responsabilidades transversales y no etapas de
B.6, `reportes` (ver `.claude/agents/reportes.md`) es un departamento que
ingiere estos exports cuando llegan y produce agregados seguros — nunca una
fase nueva del kiosko de cliente (B.1 principio 6).

**Regla dura:** el archivo crudo, y cualquier columna identificable (folio,
RFC, id_cliente, sucursal individual), **nunca se commitea al repo** — vive
fuera de él (ruta documentada, hoy local a un equipo). Solo agregados ya
reducidos (conteos/sumas) entran a `apps/api/src/data/*.seed.json`.

**Primer agregado construido:** `apps/api/scripts/generar-reporte-panel.mjs`
lee `pedidos.csv` (211,347 filas, por streaming, nunca cargado entero) y
genera pedidos-por-semana (36 semanas, ene 2026–ago 2026) sin ningún dato
identificable. Servido por `GET /api/reportes/pedidos-semanal`, reemplaza el
placeholder ficticio que tenía `/panel` (B.3quater) por una gráfica de
`@bklit` con datos reales — el aviso en UI se actualizó de "datos de
ejemplo" a "snapshot histórico estático, no conectado en vivo" (B.1
principio 3: honesto sobre lo que sí es y lo que no).

**Relación con Fase 4:** este histórico es una referencia útil para
proponerle a Diego las 3 cifras de volumen que `arquitecto` necesita
(pedidos/sucursal en hora pico, sucursales del piloto, latencia aceptable)
— pero no las sustituye, se siguen confirmando con él antes de dimensionar
la cola (B.1, B.6 Fase 4). No se asumen ciegamente solo porque ahora hay
números reales de un año distinto/snapshot parcial.

### B.4 Estrategia de ramas

`main` protegida. Una rama corta por unidad de trabajo, con prefijo por
agente/área para que agentes en paralelo nunca choquen en los mismos
archivos: `feat/diseno/<slug>`, `feat/frontend/<slug>`,
`feat/integracion/<slug>`, `feat/datos/<slug>`, `feat/qa/<slug>`,
`chore/infra/<slug>`. Conventional Commits (`feat:`, `fix:`, `chore:`,
`docs:`, `test:`). PR obligatorio incluso trabajando solo, con el checklist
de B.7 como criterio de aprobación. Squash-merge a `main`. Tag `v0-fase{N}`
al cerrar cada fase, para poder volver a un punto conocido.

### B.5 Estructura de agentes (orquestador + departamentos + sub-tareas efímeras)

Jerarquía: un orquestador al frente, agentes de departamento dueños de un
área, con autoridad para lanzar subagentes efímeros propios dentro de su
área cuando hay trabajo paralelizable — no se predefinen decenas de archivos
de subagentes sin usar.

| Agente                 | Dueño de                                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------------------- |
| `arquitecto`           | Modelo de datos, contratos de integración, decisiones de escalabilidad                                  |
| `diseno`               | Sistema de diseño, dirección visual, estados, accesibilidad                                             |
| `frontend`             | Implementación de UI sobre el sistema de diseño aprobado                                                |
| `integracion`          | Adaptadores hacia el sistema interno, con mocks honestos                                                |
| `datos`                | Modelado y seed de catálogo, convención de placeholders honestos                                        |
| `automatizacion-infra` | Despliegue, seed, CI, entornos, pruebas de carga, checklist de producción                               |
| `qa-verificacion`      | Suite Playwright, verificación real antes de marcar algo listo                                          |
| `reportes`             | Ingesta de exports reales del ERP (Excel/CSV que Diego provee), agregados seguros para el panel interno |

### B.6 Las 5 fases, con objetivos técnicos concretos

**Fase 1 — Fundación.** Carpetas (Parte A), `.claude/agents/` (B.5),
`.claude/CLAUDE.md` con los principios + restricciones de B.8, `docs/` con
este prompt y `lecciones-aprendidas.md` pegado completo, skills externas
instaladas/evaluadas (B.2), sistema de diseño (tokens, sin pantallas
todavía), modelo de datos y contrato de integración:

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

```
POST /adaptador/pedidos            → envía un pedido al sistema interno (hoy: mock)
GET  /adaptador/logos               → catálogo de logos disponibles (hoy: mock)
GET  /adaptador/catalogo/sync       → sincroniza catálogo/precios (hoy: mock, con timestamp)
```

**Fase 2 — Núcleo de producto.** Bienvenida (captura de lead: nombre +
WhatsApp con consentimiento, fricción intencional — ver B.8), catálogo,
ficha de producto, carrito, resumen y confirmación, de punta a punta con 8-10
productos de prueba (varias tallas/colores) — sin personalización todavía.

**Fase 3 — Personalización y previsualización del bordado.** La pieza
diferenciadora: overlay 2D con coordenadas porcentuales fijas conocidas de
antemano (técnica validada en el intento anterior, ver B.8) — no 3D, no IA
generativa. Pasa por el agente `diseno` con el mismo nivel de detalle que el
resto del producto (sombra, blend mode, textura de bordado en el asset
base).

**Fase 4 — Resiliencia y escala.** Cola local en el kiosko con idempotencia,
desacople hacia el adaptador de integración vía cola de backend (Redis +
BullMQ), arnés de prueba de carga (k6), configuración para activar
sucursales de forma gradual. Antes de dimensionar esto, pregunta a Diego:
pedidos concurrentes esperados por sucursal en hora pico, número de
sucursales del primer piloto, y latencia aceptable — no se inventan estos
tres números.

**Fase 5 — QA, pulido y checklist de salida.** Suite Playwright verificando
cada flujo contra la app real corriendo, pasada de pulido de diseño contra
la barra de B.1/B.3, checklist de producción (variables de entorno por
ambiente, headers de seguridad, rate limiting básico, monitoreo de errores,
health check), y cierre con el checklist y conclusiones de B.7.

### B.7 Checklist de salida (Definition of Done)

- [ ] Existe una verificación real (Playwright: captura + inspección de
      píxeles/DOM) de cada flujo entregado, no solo código escrito.
- [ ] Ningún placeholder está sin marcar (código + UI).
- [ ] La integración con el sistema interno sigue aislada detrás del
      adaptador — ningún otro módulo lo llama directo.
- [ ] El diseño fue revisado contra la barra de B.1/B.3, no contra "se ve
      como el componente default de la librería".
- [ ] Toda animación no esencial tiene variante reducida verificada con
      `prefers-reduced-motion` simulado, y ninguna tarea de JS bloquea el
      hilo principal más de 50ms durante una interacción clave (medido).
- [ ] El bundle inicial de la ruta principal está bajo el presupuesto de B.3.
- [ ] Cualquier skill externa usada/vendorizada está documentada en
      `docs/skills-externas.md` con fuente y por qué se eligió.
- [ ] La rama de la unidad de trabajo sigue la convención de B.4 y no tocó
      archivos fuera del área del agente responsable.
- [ ] Se actualizó `docs/decisiones-producto.md` con cualquier decisión
      nueva tomada durante la fase.
- [ ] Al cierre de la fase, un resumen breve: qué se construyó, qué quedó
      pendiente/mockeado a propósito, y qué riesgo vigilar en la siguiente.

### B.8 Restricciones del intento anterior (no se re-descubren, se aplican)

- **Previsualización del bordado en 2D, no 3D ni IA generativa:** foto real
  de la prenda (una por categoría) + logo superpuesto sobre coordenadas
  `{xPct, yPct}` conocidas de antemano. El 3D se descartó por fragilidad de
  fotogrametría en tela y falta de vía nativa de Apple para cámara frontal
  en vivo; la IA generativa se descartó con evidencia (~29% de fidelidad
  exacta de logo en el mejor caso reportado, inaceptable cuando el cliente
  paga por SU logo exacto).
  **Actualización 2026-09-02, sin resolver todavía:** Diego pidió retomar
  la IA generativa (Punto 3 de su prompt), citando una API distinta con
  ~95% de fidelidad reportada — todavía no tiene acceso a ella. Se acordó
  no re-discutir esta restricción hasta que esa API exista de verdad: el
  hueco queda aislado en `generarImagenBordadoIA()`
  (`apps/api/src/adaptador/integracion.ts`), que hoy devuelve
  `disponible: false` — ver `docs/decisiones-producto.md`. Cuando la API
  llegue, esta viñeta se actualiza citando la evidencia nueva de fidelidad
  antes de cablearla, no se cambia en silencio.
- **Aísla la integración con el sistema interno** detrás de funciones de una
  sola responsabilidad (`sincronizarCatalogoDesdeSistemaInterno()`,
  `obtenerLogosDisponibles()`, `enviarPedidoASistemaInterno()`) con mock
  honesto desde el día uno, mismo shape de datos que el sistema interno
  (visto en capturas: SKU, talla, color, lista de precios, módulo de
  "Bordados e Impresiones" con clave de logo y posición).
- **Placeholders honestos siempre marcados**: foto real de categoría si no
  hay foto real de SKU, documentado en el propio archivo de datos; precios
  no confirmados marcados `esEstimado: true` + señal visual discreta.
- **Decisiones de producto ya validadas:** fricción intencional del lead
  (nombre + WhatsApp + consentimiento bloqueando "Continuar"); bordado por
  partida activado por elección del cliente, nunca por defecto; datos de
  leads almacenados separados de los datos operativos del pedido desde el
  día uno; teléfono normalizado a E.164 en frontend y backend.
- **Gotchas técnicos:** si se retoma cualquier pieza 3D en el futuro, un
  elemento pintado por `polygonOffset` sigue geométricamente detrás para un
  raycaster (detectar por proximidad, no por raycast contra su propia
  malla), y usar `updateWorldMatrix(true, true)` si el render es bajo
  demanda. Filtros `ctx.filter` en canvas tienen soporte inconsistente en
  Safari/iOS — ajustar saturación/contraste manipulando `ImageData`
  directamente si el objetivo son iPads. Un script de seed que solo siembra
  "si el archivo no existe" obliga a un paso manual extra tras cada
  redeploy si el catálogo cambió — documentarlo en el script mismo.

> Pega aquí también, en `docs/lecciones-aprendidas.md`, el documento completo
> de lecciones aprendidas del intento anterior (historial de commits
> `b310f5a`..`20c99d7`), sin resumir — esto de arriba es el resumen
> accionable, el documento completo debe vivir en el repo con el detalle
> completo de las 5 sesiones de captura fotográfica que fallaron y por qué.

### B.9 Conclusión esperada al cierre de la Fase 5

Un resumen que responda: qué se construyó y qué quedó explícitamente
mockeado (y por qué), qué dirección de diseño se eligió y por qué, qué se
verificó realmente (no solo se escribió), qué riesgos de escala siguen
abiertos antes de un piloto en sucursales reales, y qué decisión requiere a
Diego antes de avanzar (acceso real al sistema interno, número de sucursales
del primer piloto, presupuesto de fotografía real de catálogo, los tres
números de volumen de B.6/Fase 4 si aún no se dieron).
