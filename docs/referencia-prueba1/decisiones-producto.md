# Decisiones de producto

Registro cronológico de decisiones tomadas durante el proyecto, con fecha y
motivo. Se actualiza al cierre de cada fase (checklist B.7) y cada vez que
se toma una decisión no trivial.

## 2026-09-02 — Kickoff / Fase 1

- Se adopta el "Master Prompt Final" (`00-master-prompt.md`) como fuente de
  verdad única del proyecto, fusionando las versiones v3 y v4 previas.
- Decisiones de producto ya validadas en el intento anterior y heredadas sin
  re-discutir (ver B.8 del master prompt): fricción intencional del lead
  (nombre + WhatsApp + consentimiento bloqueando "Continuar"); bordado por
  partida activado por elección del cliente, nunca por defecto; datos de
  leads almacenados separados de los datos operativos del pedido desde el
  día uno; teléfono normalizado a E.164 en frontend y backend;
  previsualización de bordado en 2D (no 3D, no IA generativa).
- Pendiente de decidir: Fastify vs. NestJS para el backend (B.1 deja ambos
  como opción).
- Pendiente de confirmar con Diego antes de la Fase 4 (no se inventan):
  pedidos concurrentes esperados por sucursal en hora pico, número de
  sucursales del primer piloto, latencia aceptable.
- Pendiente: acceso real al sistema interno, presupuesto de fotografía real
  de catálogo (ver B.9).

## 2026-09-02 — Cierre Fase 2 (Núcleo de producto)

- **Backend: Fastify, no NestJS.** Decisión tomada (quedaba pendiente arriba).
  Motivo: el kiosko no necesita el andamiaje de NestJS (DI, módulos,
  decoradores) para el alcance actual; Fastify es más simple y arranca más
  rápido — coherente con el principio 1 (empezar por lo más simple).
- **Datos en archivos planos (`apps/api/src/data/*.json`), no PostgreSQL
  todavía.** El propio agente `qa-verificacion` (B.5) ya anticipaba este caso
  ("si el backend usa archivos planos en esta etapa..."). Postgres + Redis/
  BullMQ llegan en la Fase 4 (resiliencia y escala), cuando además se
  confirmen los números reales de volumen.
- Se construyó de punta a punta: bienvenida (captura de lead con fricción
  intencional), catálogo (8 productos de prueba / 6 categorías / 79
  variantes, ver `apps/api/src/data/generar-variantes.mjs`), ficha de
  producto (chips talla/color con indicador deslizante), carrito, y
  confirmación con folio — verificado con Playwright contra la app real
  corriendo (`tests/e2e/specs/flujo-completo.spec.ts`, 3 specs, todas en
  verde), no solo revisado por código.
- **Fotos de catálogo: 6 placeholders genéricos por categoría** (SVG
  generados, `assets/catalogo/placeholders/`), marcados explícitamente en UI
  ("Foto de categoría, no del SKU exacto") — no hay fotos reales de producto
  todavía (ver B.9, presupuesto de fotografía pendiente).
- **Precios de pantalón y chamarra industrial marcados `esPrecioEstimado`**
  — el resto son precios de referencia sin confirmar con el negocio; ninguno
  está validado contra una lista de precios real todavía.
- **Gap conocido, no resuelto en esta fase:** el lead y el carrito viven en
  memoria de React (`SesionContext`) — un refresh de página o navegación
  dura (no vía la SPA) los pierde y regresa a Bienvenida. La Fase 4 ya
  contempla persistencia local con id único e idempotencia para tolerar
  conexión inestable; este gap se cierra ahí, no antes.
- **Alcance de diseño reducido a propósito frente a B.3:** se implementaron
  fondo aurora animado, kinetic typography en el título de bienvenida, chips
  con indicador `layoutId`, números animados (folio/total), y transiciones
  de página con `AnimatePresence` — todo con variante `prefers-reduced-motion`
  real (verificado con Playwright). **No** se implementó el efecto magnético
  en botones, GSAP/ScrollTrigger, Lenis, ni la transición de elemento
  compartido (`layoutId`) entre la tarjeta del catálogo y la foto de la
  ficha de producto (requiere que ambas vistas coexistan brevemente en el
  DOM, lo cual no encaja bien con `AnimatePresence mode="wait"` sin más
  trabajo dedicado). Esto se retoma en la Fase 5 (pasada de pulido de
  diseño), que es literalmente donde B.6 la programa — no es deuda técnica
  silenciosa.
- Rama de trabajo: `feat/frontend/nucleo-producto-fase2` — cubrió en
  conjunto datos + integración + frontend porque para un primer slice
  vertical están fuertemente acoplados; unidades de trabajo futuras e
  independientes sí usan una rama por agente/área (B.4).

## 2026-09-02 — Registro de componentes shadcn/KokonutUI (ver B.3bis)

- Se agregó `shadcn/ui` a `apps/kiosko` (pinneado a `shadcn@3.8.5` por un bug
  real de la serie 4.x en este entorno — ver B.3bis del master prompt para
  el detalle, no repetirlo aquí).
- Se agregó un `package.json` raíz con `workspaces` (`apps/*`, `packages/*`,
  `tests/*`) — no existía ninguno antes. Necesario para que `shadcn` (y en
  general las herramientas que detectan monorepos) resuelvan bien el
  proyecto; también es una mejora estructural real (permite `npm install`
  una sola vez desde la raíz).
- Se instalaron 3 componentes de `@kokonutui` (evaluado y aprobado, ver
  B.3bis): `attract-button`, `mouse-effect-card`, `shimmer-text`. Cada uno
  se editó para soportar `prefers-reduced-motion` (ninguno lo traía de
  fábrica) antes de integrarlo — verificado con Playwright.
- Cambios visibles: el botón "Continuar" de Bienvenida ahora usa el efecto
  de atracción de partículas al tacto/hover; el titular de Bienvenida usa
  shimmer en vez del stagger por palabra que tenía la Fase 2 (se descarta
  esa técnica, no coexisten); el Catálogo suma un teaser de "Personaliza con
  tu logo" (bordado, Fase 3) con CTA deshabilitado a propósito.
- Pendiente: Diego va a pasar 2 registros de componentes más, uno por uno —
  se documentan aquí y en B.3bis en cuanto lleguen sus nombres.

## 2026-09-02 — Motion AI Kit (ver B.3ter)

- Segunda de las "3 cosas" pedidas por Diego. Distinta en naturaleza a
  KokonutUI: no agrega componentes visuales, agrega una **skill de Claude
  Code + subagente + dos servidores MCP** (`motion`, `motion-plus`,
  hospedados en `mcp.motion.dev` por el mismo equipo que publica el paquete
  `motion` que ya usamos en B.3) — ayuda a este agente a escribir/auditar
  mejores animaciones, no es código que corra en el kiosko.
- No se corrió `npx motion-ai` directo: es interactivo (requiere TTY) y
  ofrece 6 agentes que este proyecto no usa (Cursor, Amp, OpenCode, Gemini
  CLI, Copilot). Se leyó el código fuente real del instalador
  (`motiondivision/ai-kit`, MIT) y se replicó a mano solo lo que aplica a
  Claude Code en scope `project`: contenido descargado y verificado byte a
  byte contra GitHub antes de escribirlo en el repo.
- Sin API key. Motion+ (auditorías avanzadas, código fuente de ejemplos) es
  opcional vía login desde el MCP — no se activó, no se necesita para el
  uso básico del skill.
- Pendiente: Diego va a pasar 1 registro/librería más — se documenta aquí y
  en B.3bis o donde corresponda en cuanto llegue su nombre.

## 2026-09-02 — Bklit UI (`@bklit`, ver B.3quater)

- Tercera y última de las "3 cosas" pedidas por Diego. Verificado igual que
  las anteriores: `github.com/bklit/bklit-ui`, 1,593 estrellas, MIT,
  registro real (`https://ui.bklit.com/r/registry.json`, ~25 tipos de
  gráfica).
- **Decisión de alcance:** `@bklit` es una librería de gráficas/datos, sin
  hogar en el flujo transaccional del kiosko. Diego decidió usarla para un
  **panel interno** de sucursal — explícitamente no una "Fase 6" (B.1 #6),
  sino una herramienta paralela a las 5 fases. No se inventaron las
  métricas reales que mostrará (pendiente de que Diego las confirme,
  mismo patrón que otros pendientes de B.9).
- Se instaló el registro completo en `components.json` y un solo
  componente de prueba (`area-chart`) en una ruta borrador `/panel`, con
  datos de ejemplo marcados explícitamente en la UI como placeholder
  (B.1 #3) — no el catálogo completo, que se instala bajo demanda cuando
  el panel real se defina.
- **Bug de registro encontrado y corregido:** una ruta de import relativa
  rota en `chart-loading-label.tsx` tras el remapeo de `target` de shadcn
  — detalle en B.3quater.
- **Decisión sobre duplicidad `shimmer-text`:** Diego eligió mantener solo
  `@kokonutui/shimmer-text` para uso general (ya en el titular de
  Bienvenida). El `shimmering-text` de Bklit se conserva pero queda
  encapsulado como dependencia interna del label de carga de las
  gráficas — nunca se usa en una pantalla de cliente.
- A diferencia de KokonutUI, los componentes de Bklit ya traen
  `prefers-reduced-motion` resuelto de fábrica en todos sus hooks de
  animación — no hizo falta parchear nada.
- Verificado: `tsc -b --force` limpio, Playwright contra la app real
  (`/panel` carga, aviso de placeholder visible, `<svg>` de la gráfica
  renderiza) — 5/5 specs en verde.
- Con esto, las 3 librerías de diseño pedidas por Diego quedan instaladas,
  documentadas y verificadas.

## 2026-09-02 — Nuevo departamento `reportes` + primer agregado real en el panel (ver B.3quinquies)

- Diego agregó un export real del ERP (`pedidos_2026_estatus`, snapshot
  ene-ago 2026, 2,047,255 filas) ya separado en tablas limpias en
  `C:\Users\SISTEMAS 11\PROCESOS DE BD\base_datos_demo_pedidos\` (fuera del
  repo — ver `docs/fuentes-de-datos-externas.md` para la ruta completa,
  diccionario de datos, y qué no se commitea).
- Se creó el agente `reportes` (`.claude/agents/reportes.md`): ingiere estos
  exports cuando Diego los pase (dijo que los irá generando y pasando), y
  produce agregados seguros — nunca el archivo crudo ni columnas
  identificables (folio, RFC, id_cliente, sucursal individual).
- Primer agregado real: `apps/api/scripts/generar-reporte-panel.mjs` leyó
  `pedidos.csv` (211,347 filas, por streaming) y generó pedidos-por-semana
  (36 semanas). Servido por `GET /api/reportes/pedidos-semanal`, reemplaza
  el placeholder ficticio de `/panel` (B.3quater) — la gráfica de `@bklit`
  ahora muestra volumen real de pedidos, y el aviso en UI pasó de "datos de
  ejemplo" a "snapshot histórico estático, no conectado en vivo".
- Verificado: `tsc` limpio en `apps/api` y `apps/kiosko`, Playwright 5/5
  (spec del panel actualizado), revisión visual de la gráfica con datos
  reales.
- Pendiente: la ruta de origen es local a un solo equipo — migrar a un
  lugar compartido si más de una persona necesita regenerar reportes. Los
  números de este histórico son referencia útil para las 3 cifras de
  volumen de Fase 4, pero se siguen confirmando con Diego antes de
  dimensionar la cola (no se asumen ciegamente).

## 2026-09-02 — Fase 3: personalización y previsualización del bordado (prototipo)

- Overlay 2D con coordenadas `{xPct, yPct}` fijas y conocidas de antemano
  sobre la foto de categoría (B.8) — nunca 3D ni IA generativa, técnica
  heredada y validada del intento anterior.
- **Simplificación deliberada del flujo, no inventada a ciegas:** el cliente
  elige un logo (no una posición) — la posición viene dada por el
  `claveInternaPos` del logo, igual que el módulo real "Bordados e
  Impresiones" del sistema interno (B.8). Esto evita construir un selector
  de posición que no reflejaría cómo funciona el sistema real.
- **Solo 2 posiciones por categoría** (pecho izquierdo/derecho) porque las
  fotos placeholder son de frente únicamente — no se inventa una posición
  de espalda que no se puede previsualizar honestamente.
- **Bordado no disponible en pantalones** (`pantalon-quirurgico`,
  `pantalon-industrial`): decisión de alcance, no se definieron posiciones
  para esas categorías — el toggle de personalización no aparece ahí.
- 3 logos placeholder sembrados (`apps/api/src/data/logos.seed.json`,
  antes vacío) — marcados explícitamente como ejemplo
  (`clienteOEmpresa: "Cliente de ejemplo A/B/C (placeholder...)"`), porque
  no hay ningún logo real de cliente registrado en el sistema todavía.
- Bordado sigue siendo opt-in, nunca por defecto (B.8) — el interruptor
  arranca apagado en cada producto.
- **Bug encontrado y corregido:** faltaba el proxy de Vite para
  `/assets/logos` (solo existía para `/assets/catalogo`), causaba 404
  silencioso en los thumbnails de logo — agregado a `vite.config.ts`.
- `TeaserBordado.tsx` (Catálogo) se actualizó: ya no dice "Próximamente"
  — placeholder honesto significa también no dejar un aviso obsoleto una
  vez que la función existe de verdad (B.8).
- Verificado con Playwright contra la app real: toggle apagado por
  defecto, selector de logo oculto hasta activarlo, overlay visible tras
  elegir logo, y el carrito refleja "Bordado · [nombre del logo]" — 6/6
  specs en verde.
- Pendiente para cerrar Fase 3 formalmente (checklist B.7): precio de
  bordado (no se inventó ningún cargo adicional — se agrega gratis por
  ahora, confirmar con Diego si debe tener costo); fotos reales por SKU
  siguen pendientes (B.9); logos reales de cliente siguen pendientes de
  que el sistema interno los provea.

## 2026-09-02 — Prompt de Diego: catálogo real, rediseño vs. unitam.com, IA de bordado + chatbot

Diego pasó un prompt con 3 puntos de trabajo. Se procesa por prioridad —
no todo cabe en una sesión, y se documenta explícitamente qué se hizo y
qué queda pendiente, en vez de fingir que se completó todo.

**Regla transversal adoptada:** cada cambio se registra en `CHANGELOG.md`
(nuevo, índice corto y fechado) además de en este archivo (detalle del
porqué) — ambos se actualizan juntos desde ahora.

**Punto 3 (el que Diego marcó como prioridad más alta) — decisión clave
sobre IA generativa:**

- El punto 3.1.3 original pedía una API de generación de imágenes con IA
  para renderizar el bordado — esto choca directo con B.8 (descartado ahí
  con evidencia: ~29% de fidelidad de logo). Se le presentó el conflicto a
  Diego explícitamente antes de tocar código.
- **Respuesta de Diego:** tiene acceso próximo a una API que reporta ~95%
  de fidelidad (a confirmar cuando la pase). Mientras tanto: **no
  construir el "modelado" (la llamada de generación) todavía** — construir
  todo lo demás alrededor: la experiencia de entrada a la
  personalización, animada, rápida, clara, y con identidad visual real de
  UNITAM ("todo debe estar personalizado para unitam").
- **Lo que se construyó:** `PersonalizadorBordado.tsx` — un panel modal
  premium que se abre desde un CTA con efecto magnético
  (`@kokonutui/attract-button`), con colores/tipografía reales leídos de
  `unitam.com` (navy `#081D3E`, azul `#4A9EFF`, "Playfair Display" para
  encabezados, mismo lenguaje visual que su propio link
  "✨ Personalización en línea" del menú real) — ver
  `packages/design-system/tokens.css`. La vista previa dentro del panel
  sigue siendo el overlay 2D de Fase 3 (coordenadas fijas, sin IA) — el
  panel está diseñado para que, cuando la API de IA llegue, solo cambie
  lo que hay _adentro_ de la vista previa, no la experiencia completa.
- **Adaptador preparado, no mockeado con éxito falso:**
  `generarImagenBordadoIA()` en `apps/api/src/adaptador/integracion.ts`
  devuelve `{ disponible: false, motivo: "..." }` — honesto sobre que no
  hay API real todavía (B.1 principio 3), aislado desde el día uno (B.1
  principio 2) para que sea el único lugar que cambie cuando Diego la
  pase.
- **Nota para cuando llegue la API:** cuando esto pase, sí se vuelve una
  discusión consciente de B.8 (no una que se ignoró) — se debe actualizar
  B.8 del master prompt explícitamente citando la nueva evidencia de
  fidelidad, no solo cablear la API en silencio.

**Punto 1 (catálogo real — `catalogo_productos_bordado`) — pendiente,
siguiente en la cola:** Diego ya proveyó el archivo real (442 SKUs, 9,548
filas de posiciones de bordado con medidas máximas reales en cm, 39
combinaciones de tipo/tamaño de logo con precio) en
`C:\Users\SISTEMAS 11\PROCESOS DE BD\catalogo_productos_bordado\` (mismo
patrón que `base_datos_demo_pedidos`: fuera del repo, con su propio
README/diccionario de datos). Es un upgrade real y no trivial de lo que
sembramos a mano en Fase 2/3 (8 productos de prueba, posiciones
estimadas en %) — trae precios reales, medidas de bordado reales en cm
(no estimaciones), y un catálogo real de precios de personalización por
tipo/tamaño. Próximo paso: script repetible en `apps/api/scripts/`
(mismo patrón que `reportes`) que lo convierta a los seeds del catálogo,
con reporte de SKUs huérfanos, documentado como pidió Diego.

**Punto 2 (rediseño completo vs. unitam.com) — auditoría inicial hecha,
rollout completo pendiente:** se inspeccionó unitam.com en vivo (colores
computados, tipografía, estructura de nav) para nutrir el Punto 3 — ver
tokens nuevos arriba. La auditoría exhaustiva completa (banners,
nomenclatura, footer, iconografía, fotografía de producto) y su rollout a
_todas_ las pantallas existentes sigue pendiente como tarea aparte, del
agente `diseno`.

**Punto 3.2/3.3 (chatbox diseñador digital + asistente conversacional de
pedidos) — no iniciado.** Es una pieza nueva y grande (NLU, slot-filling
de producto/talla/género/cantidad/logo, decisión de ubicación con
pros/contras) — se trata como un departamento nuevo (como `reportes`), no
una sexta fase (B.1 #6), pendiente de secuenciar con Diego.

## 2026-09-02 — Auditoría de 7 puntos sobre Catálogo/Bienvenida (post-referencia)

Diego pidió una pasada de 7 puntos sobre la experiencia de Catálogo y la
pantalla de entrada, verificando primero contra la app corriendo con
Playwright (no contra el código leído), autónoma salvo decisiones de
producto no tomadas o assets reales inexistentes.

1. **Se quita "Personaliza con tu logo" del catálogo.** Se eliminó
   `TeaserBordado` (componente y uso en `Catalogo.tsx`) — el bordado se
   activa únicamente desde la ficha de producto (`AttractButton`
   "Personaliza con tu logo"), nunca como bloque suelto en la grilla. Se
   borró el test que verificaba el fallback estático de `TeaserBordado`
   bajo `prefers-reduced-motion` (probaba un componente que ya no existe
   en esa pantalla).
2. **Cero tarjetas sin imagen — auditado, ya cumplía.** Las 96 fotos de
   producto (`productos.seed.json`) resuelven a un archivo real en disco
   (0 rotas, 0 archivos sospechosamente pequeños) y se confirmó con
   Playwright contra el catálogo renderizado (incluyendo scroll completo
   para forzar la carga de las imágenes `loading="lazy"`, ver punto 6).
   Desglose real vs. placeholder honesto (punto rojo, ya eran así antes de
   esta sesión): `bata-clinica` 0/2 reales, `filipina` 0/2,
   `pantalon-quirurgico` 0/1, `pantalon-industrial` 0/1,
   `chamarra-industrial` 0/1, `playera-industrial` 0/1, `playera-polo`
   80/88 reales (8 placeholder). No se generó ningún placeholder nuevo —
   no hizo falta.
3. **Motion del catálogo.** Chips de filtro con indicador deslizante real
   (`layoutId="chip-filtro-activo"`, antes eran botones planos con
   `bg-neutral-900` condicional sin transición); tarjetas con
   tilt+scale+shadow-lift al hover/tap (`whileHover`/`whileTap` con
   `rotate`, `scale`, `boxShadow`); transición de grilla entre filtros con
   `AnimatePresence mode="popLayout"` (antes solo un remount con stagger,
   sin fundido de salida); scroll suave global (`scroll-behavior: smooth`
   en `index.css`, dentro de `@media (prefers-reduced-motion: no-preference)`).
   Variante reducida real: el hover-tilt se reemplaza por solo
   `boxShadow` (sin movimiento) y `whileTap` se omite del todo bajo
   `useReducedMotion()` — no es opcional, ya existía el hook y se
   reutilizó (B.9).
4. **Hero con imágenes reales de unitam.com.** Se agregó un hero de dos
   columnas en `Bienvenida.tsx` (mensaje + CTA que sigue siendo el mismo
   flujo de captura de lead con fricción intencional, B.8 — no se creó una
   pantalla ni un botón que evite nombre/WhatsApp/consentimiento) con 2
   fotos reales descargadas en vivo de `unitam.com`:
   - `https://www.unitam.com/media/wysiwyg/Crea_tu_cuenta_en_unitam.jpg`
     → `assets/hero/unitam-hero-blusa-oficina.jpg` (foto principal, modelo
     con blusa de oficina).
   - `https://www.unitam.com/media/wysiwyg/uniformes-filipina-chef-mahi-mahi-mexico-unitam-bq.jpg`
     → `assets/hero/unitam-hero-filipina-chef.jpg` (foto secundaria,
     chef con filipina).
     **Limitación honesta:** ambas son de **280×420px** — es la resolución
     de catálogo web que `unitam.com` expone públicamente hoy, no
     fotografía de banner en alta resolución (no se encontró un slider/hero
     de mayor resolución en el HTML servido). Se usaron a tamaño de tarjeta
     (no estiradas a banner completo) para que no se vean pixeladas. Se
     descartó una tercera imagen encontrada
     (`https://www.unitam.com/media/Personalizado-04.jpg`) por ser un ícono
     pequeño (16KB), no una foto de producto/modelo. Nuevo mount estático
     `/assets/hero/` (backend, proxy de Vite, rewrite de Vercel) — mismo
     patrón que `/assets/catalogo-real/`.
5. **Profundidad de contenido.** Ficha técnica por categoría (material +
   cuidados, `apps/kiosko/src/lib/fichaTecnica.ts`) en `FichaProducto.tsx`
   — es información **genérica por categoría de prenda**, no una
   especificación exacta por SKU (el catálogo real de UNITAM no trae esa
   ficha por producto todavía; declarar precisión que no tenemos violaría
   B.8). Tiempo estimado de bordado (copy fijo, marcado "estimado").
   Microcopy revisado en estados de carga/vacío/error del catálogo y de
   `PersonalizarBordado` (ya no decían genéricamente "Cargando..."/mensaje
   plano). Sección de Ayuda/FAQ (`AyudaFAQ.tsx`) accesible desde
   `HeaderKiosko` en Catálogo/Producto/Carrito (5 preguntas reales:
   cómo personalizar, tiempo de bordado, IVA, cambios antes de confirmar,
   seguimiento por WhatsApp).
6. **Performance y navegación.** `loading="lazy"` + `decoding="async"` en
   las imágenes de tarjeta del catálogo. Bundle de producción de
   `apps/kiosko`: **197KB gzip** (186KB JS + 11KB CSS) — bajo el
   presupuesto de 250KB gzip de B.3. Navegación catálogo→ficha→carrito ya
   era SPA sin recarga (confirmado, sin cambios). **Pendiente, no
   implementado:** transición de layout compartida (`layoutId`) entre la
   miniatura de la tarjeta y la foto de la ficha de producto — requeriría
   cambiar `AnimatePresence mode="wait"` de `App.tsx` (que hoy espera a
   que la página saliente termine su fade antes de montar la entrante) a
   un modo que mantenga ambas fotos montadas un frame para poder
   interpolar entre ellas; el riesgo de romper la transición de página ya
   verificada (fade + slide entre las 7 rutas) no se consideró justificado
   sin poder probarlo con más margen — queda como tarea aparte del agente
   `frontend`.
7. **Verificación real.** Contra la app corriendo (`npm run dev` en
   `apps/api` y `apps/kiosko`), con Playwright: hero con foto real
   (`naturalWidth` > 0), catálogo sin `TeaserBordado`, 0 imágenes rotas
   (grid completo + después de filtrar, forzando el scroll para las
   `loading="lazy"`), Ayuda abre desde el header. Se corrió también la
   suite existente completa: 6/6 pasan (el 7mo test, sobre el fallback
   reducido de `TeaserBordado`, se eliminó porque probaba un componente
   removido). No se implementó un profiler real de tareas largas de JS
   (>50ms) — proxy honesto en su lugar: todas las animaciones nuevas
   solo animan `opacity`/`transform`/`boxShadow` (GPU-friendly, sin
   layout thrashing) y los `onClick` de tarjeta/chip son solo
   `navigate()`/`setState`, sin trabajo síncrono pesado.

**Decisión de producto pendiente para Diego:** la transición de layout
compartida entre tarjeta y ficha (punto 6) — si se prioriza, hay que
decidir si vale la pena tocar el `AnimatePresence` global de `App.tsx`
(afecta la transición de las 7 rutas, no solo catálogo→producto) o si se
prefiere una alternativa más acotada (p.ej. solo un "grow" direccional en
la ficha, sin interpolar la posición exacta de la tarjeta).

## 2026-09-03 — Auditoría de 7 puntos (fotos, logos, API real de estampado, un-solo-paso, marca real, género)

Todo verificado con Playwright contra la app corriendo (`npm run dev` en
`apps/api`/`apps/kiosko`), nunca contra código leído — capturas, DOM
(`naturalWidth`/`complete` de imágenes), y estilos computados reales.

**Punto 1 — fotos del catálogo, auditado producto por producto (96/96).**
Se extrajo, vía DOM en vivo (`main div.grid > button`, forzando scroll
completo para las imágenes `loading="lazy"`), el nombre + categoría + src +
`naturalWidth` de los 96 productos: **0 rotas**. Los que no tienen foto
real (8 de 96, todos en `playera-polo`) ya usaban el placeholder honesto
existente (fondo lavanda consistente con el resto del catálogo, nombre del
producto, "FOTO PENDIENTE — `<SKU>`", punto rojo) — confirmado visualmente
en captura. No se generó ningún asset nuevo: los 96 ya resolvían a un
archivo real en disco (mismo resultado que la auditoría de la sesión
anterior); esta vez la verificación fue contra el DOM renderizado, no
contra el filesystem.

**Punto 2 — logos rediseñados con acabado de bordado real.** Se
reescribió `assets/logos/placeholders/generar-lote-bordado.mjs`: cada
logo ahora tiene degradado tipo satín (`linearGradient` con banda de brillo
diagonal) tanto en la insignia como en el ícono, líneas de puntada finas
clipeadas a la silueta del ícono (`clip-path` + líneas diagonales,
simulando columnas de hilo real) y relieve real vía `feDropShadow`
(separación entre ícono y tela). Regenerados los 97 `.svg` (idempotente,
no tocó `logos.seed.json`). Verificado en dos capas: renderizado standalone
con `sharp` (el mismo motor de producción) y — más importante — un
compositing real sobre una foto real de producto
(`PLCCRMLA3710U` + `logo-050`, vía `POST /api/personalizacion/generar`):
el resultado se ve como un parche bordado real, sin artefactos de doble
sombra. Sigue siendo placeholder de **estilo** (nunca un logo de cliente
real, B.8) — se mantiene la etiqueta `Cliente de ejemplo NNN (placeholder)`
en cada entrada de `logos.seed.json`.

**Punto 3 — API real de estampado: integrada, probada, con un bloqueador
real y concreto.** Nuevo adaptador aislado
`apps/api/src/adaptador/integracionEstampadoReal.ts`
(`llamarApiEstampadoReal()`), llamado desde `generarImagenBordadoIA()`
(el mismo seam de siempre, B.1 principio 2) cuando la categoría del
producto tiene un mapeo confirmado en `mapeoCategoriaEstampado`. La API
key vive en `STAMPING_API_URL`/`STAMPING_API_KEY` (`apps/api/.env`,
gitignorado; `.env.example` documenta las variables) — nunca en el
bundle del frontend, cargada vía `tsx --env-file-if-exists=.env` en
`dev`/`start`.

- **Prueba real exitosa, con el ejemplo que trajo Diego:** `POST` real a
  `https://prod.unitam.therocketcode.com/api/stamping` con el payload
  exacto (SKU `BLEJSMLE06F6D`, `category: PT_BLUSA`, `position: Pecho
Lado Izquierdo`) regresó `200` y una URL real de S3 con la prenda
  estampada — se descargó y se revisó la imagen (blusa real con el logo
  "GET GREEN" en el pecho). El script de humo
  `apps/api/scripts/probar-estampado-real.mjs` prueba lo mismo pero
  **a través de nuestro adaptador**, no con `curl` suelto — mismo
  resultado.
- **Bloqueador real (no un "pendiente" genérico):** ese SKU/categoría no
  existe en nuestro catálogo — es del prototipo de referencia, no de los
  96 productos propios. Al probar con un SKU real nuestro
  (`PLCCRMLA3710U`, categoría `playera-polo`), se confirmó por prueba y
  error contra la API real (12 llamadas) que `category: "PT_PLAYERA"` y
  `area: "Frente"` SÍ son valores válidos para esa categoría — pero
  **ningún valor de `position` probado funcionó**: se intentó "Pecho Lado
  Izquierdo/Derecho", "Frente", "Pecho", "Pecho Derecho", "Lado Derecho" y
  "PECHO_DER" (nuestra clave interna) — los 6 regresan
  `{"message":"position not found!"}`. La API no publica un catálogo de
  valores válidos en el error. **Se necesita la documentación real de la
  API (enum de `position` por categoría) de RocketCode/UNITAM** — no se
  siguió adivinando para no seguir golpeando un endpoint de producción de
  un tercero sin necesidad.
- **Por eso `mapeoCategoriaEstampado` queda vacío hoy** (con el comentario
  de qué se probó, para que quien lo retome no repita las 12 llamadas).
  Mientras tanto, `generarImagenBordadoIA()` sigue con el compositing
  local (sharp) como fallback — **nunca silencioso**: la UI en
  `PersonalizarBordado.tsx` muestra un badge "Vista previa aproximada"
  (gris) vs. "Estampado real" (verde) según de dónde vino la imagen
  (`esEstampadoReal` viaja desde el backend hasta el componente).

**Punto 4 — un solo paso, ya cumplía.** Verificado contra la app: en
`/producto/:sku/personalizar`, entre elegir logo y ver la imagen generada
solo hay **un botón** ("Generar visualizaciones") — no hay pantalla ni
paso de verificación intermedio. La posición y el tamaño se eligen antes
(son configuración, no una confirmación separada), tal como describe el
punto 4 del prompt ("cliente elige posición y logo → botón 'Generar
personalización'"). No hizo falta ningún cambio de flujo.

**Punto 5 — tokens reales de unitam.com, extraídos con `getComputedStyle`
en vivo (no aproximados) y aplicados a nivel de sistema de diseño, no solo
a una vista:**

- Fuente de cuerpo real: **Montserrat** (`getComputedStyle(body).fontFamily`
  en unitam.com) — reemplaza a "Inter" como `--font-family-base` en
  `packages/design-system/tokens.css` (afecta toda la app, ya estaba
  cargada vía Google Fonts desde una sesión anterior, solo no se usaba
  como base).
- Azul de marca real: `rgb(25,121,195)` = `#1979c3` (color real de los
  links de navegación) — corrige `--color-unitam-azure`, que antes era
  `#4a9eff`, marcado explícitamente como "aproximación visual por
  captura de pantalla" (ya no lo es).
- Navy de marca real: `rgb(8,29,62)` = `#081d3e` (backgroundColor real de
  los botones "Agregar"/"Regístrate" en unitam.com) — **coincide
  exactamente** con el `--color-unitam-navy` que ya se había extraído en
  la sesión del Punto 3 original; se confirma independiente.
- **La rampa `--brand-hue`/`--brand-saturation`** (usada en TODA la app:
  `BotonPrimario`, chips activos, textos de categoría) pasó de un hue
  índigo placeholder (231°/62%, explícitamente marcado "provisional" en
  el propio archivo) al hue/saturación real del navy (217°/77%, derivado
  matemáticamente de `#081d3e`) — esto es lo que hace que el cambio sea
  "de sistema" y no solo de la vista de catálogo: cualquier componente
  que ya usaba `bg-brand-*`/`text-brand-*` cambió de color automáticamente
  sin tocarlo. Además se corrigieron 3 botones que usaban `bg-neutral-900`
  (negro puro) en vez de la rampa de marca: el botón "Carrito" del header,
  "Reintentar" en estados de error, y el indicador de chip activo del
  catálogo.
- Verificado: `getComputedStyle(document.body).fontFamily` en la app
  corriendo → `"Montserrat, ..."`; `getComputedStyle(botónCarrito).
backgroundColor` → `rgb(25,88,190)` (`#1958be`, `brand-600` derivado).
- **No verificado / limitación honesta:** la escala de espaciado. Se
  midió el padding real de botones de unitam.com (`14px 17px` en CTAs de
  header, `10px 15px` en "Agregar") — está en el mismo rango que nuestra
  escala modular existente (`--space-3`/`--space-4`, 12–16px), pero el
  resto del sitio (contenedores, tarjetas de producto) usa una estructura
  de markup muy anidada donde los selectores genéricos no devolvieron
  padding propio (vive en hijos más profundos) — no se forzó un número
  sin evidencia clara. Queda la escala modular actual, no una copiada de
  unitam.com.

**Punto 7 — selector de género, implementado y verificado.** Chips
"Todos"/"Mujer"/"Hombre" en el catálogo (`role="radiogroup"`, mismo
patrón de indicador deslizante del punto 3 de la sesión anterior); los
productos `unisex` se muestran tanto en "Mujer" como en "Hombre" (no se
ocultan). Verificado contra la app: 96 "Todos", 59 "Mujer" (36 `dama` +
23 `unisex`), 60 "Hombre" (37 `caballero` + 23 `unisex`) — la aritmética
confirma que el filtro realmente combina género propio + unisex, no que
esté mostrando cualquier cosa.

**Punto 7 — controles de configuración faltantes (identificados, NO
implementados — cada uno depende de una decisión de producto que no está
tomada, ver `docs/checklist finales.md` Bloque 2 y Bloque 4):**

1. **Ticket impreso vs. solo folio en pantalla** al confirmar un pedido
   (checklist 2.1, Bloque 4 pregunta 3) — hoy solo hay folio en pantalla,
   no hay opción de imprimir ni está decidido si debería haberla.
2. **Cancelar/corregir un pedido** después de confirmado pero antes de
   sincronizado (checklist 2.2, Bloque 4 pregunta 6) — no existe ese
   flujo; hoy un pedido confirmado es definitivo del lado del cliente.
3. **Panel para el personal de sucursal** con los pedidos del día de SU
   sucursal (checklist 2.2, Bloque 4 pregunta 5) — el `/panel` que existe
   hoy es un dashboard agregado histórico para oficinas centrales
   (`.claude/agents/reportes.md`), no una vista operativa por sucursal en
   tiempo real.
4. **Selector de sucursal / catálogo que varía por sucursal** (checklist
   2.3, Bloque 4 pregunta 7) — hoy el catálogo es único y global; no hay
   ningún concepto de "sucursal actual" en el modelo de datos ni en la UI.
   Esto es más grande que un control de UI: si el catálogo varía por
   sucursal, cambia el modelo de datos de Fase 1 completo.
5. **Visibilidad de pedidos entrando desde sucursales para oficinas
   centrales** (checklist 2.4, Bloque 4 pregunta 8) — quién y con qué
   detalle, no está definido.
   No se implementó ninguno de estos cinco — están listados para que Diego
   priorice, tal como pidió, no construidos sobre una suposición.

## 2026-09-03 (v3) — Ronda 2 de fotos, tallas estándar, cm reales, selector compacto

Continuación de la auditoría de 7 puntos. Todo verificado con Playwright
contra la app corriendo.

**Punto 1 — las 8 prendas confirmadas por Diego, resueltas individualmente.**
Las 8 son: `BC-001` (Bata Clínica Manga Larga), `BATA-008` (Bata de
Laboratorio Clásica), `FIL-002` (Filipina Clásica Dama), `FIL-003`
(Filipina Ejecutiva Caballero), `PANT-004` (Pantalón Quirúrgico Cargo),
`PANT-005` (Pantalón Industrial Reforzado), `CHAM-006` (Chamarra
Industrial Alta Visibilidad), `PLAY-007` (Playera Polo Industrial) — los
8 productos de prueba de Fase 2 (no del catálogo real de 442 SKUs), sin
foto real en ningún lado del repo ni en `PROCESOS DE
BD/fotos_productos_muestra` (117 archivos, todos con prefijo `PL...` de
playera/polo — cero coincidencias con bata/filipina/pantalón/chamarra,
confirmado por búsqueda exhaustiva). No hay asset real disponible para
ninguna de las 8 — se cumple la regla de v2 en su segunda mitad
("placeholder consistente marcado"): se rediseñó
`generar-placeholders-por-producto.mjs` para dibujar una **silueta de la
prenda** (bata, filipina cruzada con botones, pantalón, chamarra con
franjas reflejantes) en vez de solo texto sobre un rectángulo de color —
sigue con el punto rojo y "FOTO PENDIENTE — SKU", pero ahora se lee como
"hay una prenda, falta la foto real" en vez de "no hay nada". Verificado
por Playwright: las 8 SKUs, una por una, confirmadas visibles con su
`<path>` de silueta presente en el SVG servido (no solo texto) — ver
captura del catálogo completo. Se regeneraron también las otras 8
placeholder de `playera-polo` que no fueron mencionadas por Diego esta
vez, con el mismo estilo (mismo script, corre sobre las 16 en un solo
paso).

**Punto 2 — tallas estandarizadas a XS/S/M/L/XL(/XXL/3XL/4XL),
verificado con un producto real.** Nuevo
`apps/kiosko/src/lib/tallas.ts`: `etiquetaTalla()` normaliza el código
real (`0S`,`CH`,`0M`,`0L`,`2L`,`3L`,`4L`, más los alias `G`/`S`/`M`/`L` que
ya traía el seed de prueba) a la etiqueta estándar, y `compararTallas()`
ordena de chico a grande. **Decisión de diseño explícita:** el código
real se conserva tal cual en `Variante.talla` — es la llave que conecta
con las medidas reales de bordado por talla (Punto 3/6) — la
normalización es solo de **visualización** (chips de talla, línea del
carrito), no una migración del modelo de datos; migrar el dato en sí
habría colapsado `2L`/`3L`/`4L` en un solo "XXL" perdiendo información
real (0 colisiones al verificar, pero igual se prefirió no arriesgar
la trazabilidad con `posiciones_bordado.csv`). Verificado: producto real
`PLCCRMLA3710U` (antes mostraba `0S,0M,0L,XL,2L` sin orden claro) ahora
muestra, en orden, `S, M, L, XL, XXL`.

**Punto 3 — dimensionar logos con el documento de SKUs: encontrado, usado,
y con un hallazgo que contradice la premisa del prompt.** El documento
existe en `PROCESOS DE BD/catalogo_productos_bordado/posiciones_bordado.csv`
(9,548 filas, ya se usaba desde antes para las posiciones). Se verificó
explícitamente, antes de asumir nada, si la medida máxima de logo cambia
por talla para las 3 posiciones estándar de Punto 6: **no cambia** — las
88 filas de "Pecho Lado Izquierdo/Derecho" (clave 95) dan `13cm` de
diámetro máximo para las 8 tallas (XS a 3L/XXL) sin excepción; lo mismo
para "Espalda" (clave 98, `27x27cm` fijo) y "Manga derecha" (clave 4C,
`11cm` fijo). Es decir: UNITAM fabrica con un tamaño máximo de bordado
fijo por posición, independiente de si la prenda es XS o XXL — no hay una
relación talla→tamaño de logo que aplicar, porque en los datos reales no
existe. Se documenta aquí en vez de inventar una curva de escalado falsa.

**Punto 6 — posiciones estándar por prenda + tamaño en cm: implementado
para `playera-polo` (única categoría con datos reales), bloqueador de
`position` de la API reportado explícitamente (no resuelto).**

- Paso previo (obligatorio según el prompt): se intentó de nuevo resolver
  el bloqueador de v2. Se probaron endpoints `GET` sobre la API
  (`/positions`, `/categories`, `/api-docs`, `/swagger.json`, `/docs`, la
  raíz del dominio) buscando que la API se autodocumentara — los 6
  regresan `404`. Se revisó de nuevo la carpeta de datos externa por si
  Diego había agregado algo nuevo — no hay archivos nuevos. **No tengo
  una vía para "contactar a RocketCode" directamente (no hay canal de
  soporte/email en este entorno) — sigue bloqueado, reportado como tal,
  no como "no se pudo" genérico.**
- Lo que SÍ se pudo hacer sin ese valor: estandarizar posición y tamaño
  **del lado de nuestro sistema** (independiente de la API externa).
  `playera-polo` ahora tiene 2 posiciones estándar reales en
  `posiciones-bordado.seed.json`: **Pecho derecho** (clave real `95`,
  13cm, ya existía) y **Manga derecha** (clave real `4C`, 11cm, nueva).
  Cada una trae `diametroMaxCm` real. **No se agregó "Espalda"** (clave
  `98`, 27x27cm, también con datos reales): las fotos del catálogo son
  solo de frente — mostrar un logo "en la espalda" sobre una foto de
  frente sería mostrarlo en el lugar equivocado (B.8, se prefiere no
  ofrecer la opción a ofrecerla mal). Esto es un bloqueador de **fotografía**,
  no de código — si UNITAM tiene fotos de espalda en algún momento, agregar
  esa posición es inmediato.
  El selector "Tamaño" (chico/mediano/grande) ya no puede exceder el
  máximo real: antes "grande" llegaba a ~22cm en una posición cuyo tope
  real es 13cm (bug real corregido) — ahora "grande" = exactamente el
  máximo real, "chico"/"mediano" son fracciones de ese máximo (65%/82%).
  El cm real también se manda como `configuration_size.width` a la API
  real de estampado (en vez del `7` fijo anterior) para que, en cuanto el
  bloqueador de `position` se resuelva, la llamada ya esté armada con la
  medida correcta. Verificado en la UI: al elegir "Pecho derecho" en un
  producto real, se muestra "Medida máxima real de UNITAM para esta
  posición: 13cm de diámetro."
- Para las demás categorías (filipina, bata, pantalones, chamarra) sigue
  sin existir un documento de medidas reales — se mantienen las
  posiciones estimadas ya documentadas (marcadas `fuente: "estimado"`),
  sin agregar un número de cm inventado.

**Punto 5 — selector de logos rediseñado, verificado con altura de
scroll real.** El grid de logos (antes 3 columnas SIN altura acotada —
con ~100 logos eran ~34 filas empujando toda la página hacia abajo) ahora
vive en su propio contenedor (`grid-cols-4 sm:grid-cols-5`,
`max-h-[360px] overflow-y-auto`): scroll interno acotado, no scroll de
página completa. Verificado: `scrollHeight` del contenido real (1798px)
vs. `clientHeight` visible (358px) — confirma que el contenido excedente
queda contenido dentro de esos 358px con su propio scroll, en vez de
sumarse a la altura de toda la pantalla. No se capturó una métrica
"antes" exacta (el cambio de layout se hizo directo, no A/B) — la
evidencia es que el patrón actual (contenedor acotado) es estructuralmente
incompatible con el problema reportado ("se scrollea demasiado"),
verificado en la app renderizada.

**Punto 7 — vista 360°: NO implementada, evaluada como propuesta.**
Bloqueador real de fotografía, no de esfuerzo de código: una vista 360°
necesita entre 8 y 24 fotos por producto desde ángulos distintos (o un
render 3D del producto, que B.8 ya descartó con evidencia para el
bordado — mismo argumento aplicaría aquí). Hoy el catálogo tiene **una
sola foto de frente** por producto (0 fotos de perfil/espalda en todo el
repo). Estimación SI UNITAM provee fotografía multi-ángulo: 1-2 días de
frontend (librería de secuencia de imágenes tipo "product 360", ya
existen componentes React maduros para esto) por cada set de fotos que
llegue — el trabajo real y caro es la sesión de fotografía, no el código.
No se fuerza una versión falsa (CSS 3D rotando la única foto de frente
se vería roto, no "premium").

**Punto 8 — más motion en Carrito y Confirmación.** Carrito: cantidad con
bump animado al cambiar, botones +/-/Quitar con `whileTap`, tarjeta de
totales con entrada. Confirmación: encabezado y mensaje con entrada
escalonada, tarjeta de folio con entrada — se suma al check ✓ (bounce) y
al total animado (`NumeroAnimado`) que ya existían. Todo con
`prefers-reduced-motion` real (ya usaba `useReducedMotion()` en ambas
pantallas).

**Punto 4 — logos reales reconocibles (Alpura/Pemex/CFE): resuelto con
marcas ficticias de alta fidelidad, decisión confirmada por Diego.**
Antes de reproducir las marcas reales pedidas, se revisó explícitamente
si unitam.com ya publica una relación con esas empresas (sección de
clientes/casos de éxito) — **no la publica**: la página no tiene ninguna
sección de clientes corporativos ni menciona Pemex, CFE o Alpura en
ningún lado. Se le presentó el riesgo a Diego (marca registrada + sugerir
una relación comercial no confirmada, dos de las empresas pedidas son
entidades del Estado) con 3 opciones — **eligió "Marcas ficticias de alta
fidelidad"**.

- Se creó `assets/logos/marcas-ficticias/generar-marcas-ficticias.mjs`:
  8 marcas **inventadas** (nombre, color y wordmark propios, ninguno
  copiado de una empresa real) cubriendo los mismos rubros típicos de
  cliente industrial que Diego mencionó — energía (Nortek Energía,
  Refinería del Golfo), utilities (Eléctrica Nacional), lácteos/alimentos
  (Lácteos del Valle), logística (Transportes Altamira), construcción
  (Grupo Sierra Construcciones), minería (Minera del Norte), agroindustria
  (Agroindustrias Santa Fe). Mismo tratamiento de bordado del Punto 2
  (satín + puntada + relieve) pero para wordmark en vez de ícono.
  Etiquetadas explícitamente en `logos.seed.json`:
  `"Marca ficticia de ejemplo — <rubro> (inventada para la demo, NO es
un cliente real de UNITAM)"`.
- **Prueba real pedida por Diego ("verlas bordadas sobre una prenda
  real"):** compositing real vía `POST /api/personalizacion/generar` con
  el SKU real `PLCCRMLA3710U` y el logo `marca-01` (Nortek Energía) — el
  resultado se descargó e inspeccionó: el wordmark se ve como un parche
  corporativo bordado real sobre la playera navy, sin artefactos.

## 2026-09-03 (v4) — Orden del catálogo: hombre con foto real arriba, sin foto al final

Diego compartió una captura del catálogo en vivo mostrando las 8 prendas
sin foto (Punto 1 de v3) mezcladas en las primeras dos filas — pidió
reordenar, no ocultar ni borrar nada.

**Regla implementada** (`apps/kiosko/src/lib/ordenCatalogo.ts`,
`ordenarCatalogo()`), aplicada una sola vez al recibir el catálogo en
`Catalogo.tsx`, antes de cualquier filtro de género/categoría — así el
orden base es consistente sin importar qué filtro esté activo:

1. Camisa/playera (`categoria` empieza con `"playera"`) de la línea de
   **hombre** (`genero === "caballero"`) **con foto real** — prioridad 0.
2. Cualquier otro producto **con foto real** — prioridad 1.
3. Producto **sin foto real** (`fotoEsGenerica`) — prioridad 2, al
   final, siempre visible.

Es una regla, no una lista de SKUs a mano — usa `Array.prototype.sort`
(estable desde ES2019, no reordena dentro del mismo nivel de prioridad
sin motivo) sobre 3 números de prioridad calculados de `categoria`,
`genero` y `fotoEsGenerica`. Si mañana llega una foto real de, por
ejemplo, `BC-001`, su prioridad pasa de 2 a 1 automáticamente la próxima
vez que se sincronice el catálogo — no hay que tocar este archivo.

**Verificado con Playwright contra la app corriendo** (no contra el
código): se extrajo el SKU de cada una de las 96 tarjetas en el orden
real del DOM.

- Primera tarjeta: `PLAYERA DRY ACTION CAB.-NEGRO-0L`, categoría
  "playera polo" — confirma que la posición 0 es playera de caballero
  con foto real (captura del catálogo, fila superior: 4 polos con foto
  real, ninguno con placeholder).
- Las 8 prendas que Diego señaló por nombre (`BC-001`, `BATA-008`,
  `FIL-002`, `FIL-003`, `PANT-004`, `PANT-005`, `CHAM-006`, `PLAY-007`)
  aparecen, en ese orden, exactamente en las posiciones **80 a 87 de
  96** — muy por debajo de las primeras dos filas (posiciones 0-7) donde
  Diego las vio mezcladas en la captura. Las posiciones 88-95 (las
  últimas 8 de todas) son los otros 8 productos sin foto real de
  `playera-polo` (no señalados por Diego esta vez, pero correctamente
  también al final por la misma regla).
- Suite Playwright existente completa: 6/6 sin regresiones.

| #   | Qué se pidió                                        | Cómo se verificó                                                                                                                   | Evidencia                                                                                                                       | Estado        |
| --- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| 1   | Las 8 prendas al final, no ocultas                  | Extracción del SKU de las 96 tarjetas en orden real del DOM                                                                        | Las 8 en posiciones 80-87 de 96 (visibles, con su placeholder de siempre)                                                       | ✅ Verificado |
| 2   | Camisa/playera de hombre con foto real hasta arriba | Lectura de la primera tarjeta renderizada                                                                                          | `PLAYERA DRY ACTION CAB.-NEGRO-0L` (categoría playera polo) en la posición 0; captura muestra 4 polos reales en la primera fila | ✅ Verificado |
| 3   | Regla reutilizable, no lista de SKUs a mano         | Revisión de `ordenCatalogo.ts`: 3 niveles de prioridad calculados de `categoria`/`genero`/`fotoEsGenerica`, ningún SKU hardcodeado | Código + comportamiento verificado en punto 1/2                                                                                 | ✅ Verificado |
| —   | Regresión general                                   | Suite Playwright completa                                                                                                          | 6/6 pasan                                                                                                                       | ✅ Verificado |

## 2026-09-03 — Refresco de datos con el catálogo real 2026 (`docs/UNITAM_Catalogo_2026_Claude/`)

Diego agregó 11 markdown (~2500 líneas, OCR del PDF "Catálogo 2026" real de
UNITAM: modelos, telas, tallas por línea, tecnologías). Cruce contra
`productos.seed.json`/`variantes.seed.json`:

- **Precios: sin cambios.** El catálogo 2026 real (documento de venta/OCR)
  NO trae precios en ninguna de sus 11 secciones — es un catálogo de
  producto, no una lista de precios. No hay fuente mejor que la ya
  cargada para corregir `precioLista`/`esPrecioEstimado`; se deja tal
  cual estaba, honesto (no se inventa un precio "real" que no existe en
  esta fuente).
- **Nuevo campo real `Producto.destacados?: string[]`** (leyendas/badges
  de característica) — derivado por keyword-matching de la propia
  `descripcion` YA vetada como real de cada producto (nunca un dato nuevo
  sin verificar por SKU): antifluidos, stretch, reflejante, alta
  visibilidad, etc. Solo 3/96 productos existentes tenían suficiente
  detalle en su descripción para generar un badge — la mayoría de las 88
  playeras-polo reales tienen descripciones muy terse ("100% ALG manga
  larga") sin claims de tecnología verificables por SKU específico, así
  que NO se les inventó UPF30/quick-dry aunque el catálogo 2026 sí
  describe esas tecnologías para la línea "Performance" — no hay forma de
  saber cuáles de nuestras 88 fotos reales corresponden a esa sub-línea
  específica vs. Prime/Dry Action, y adivinarlo violaría B.8.
- **Nuevo producto real: `BATA-DOC-009` "Bata Larga de Doctor"**
  (categoría `bata-clinica`, unisex, tallas CH/M/G/XL, color Blanco,
  $420 heredado de BC-001 marcado `esPrecioEstimado:true` ya que esta
  fuente no trae precio) — del catálogo 2026 real, con la leyenda real
  "no encoge ni decolora, no requiere plancha, no se arruga con el uso"
  como `destacados`. `fotoEsGenerica:true`, placeholder generado con el
  script ya existente (silueta de bata). El PDF describe versiones
  separadas dama/caballero; se modela unisex por simplicidad, igual que
  BC-001/BATA-008 ya existentes (mismo patrón, no una desviación nueva).
- **Badges visibles en FichaProducto.tsx**, debajo de la descripción,
  antes del selector de talla — refuerza sensación premium sin agregar
  un paso más al flujo de compra.
- Verificado: `tsc --noEmit` limpio en `apps/api` y `apps/kiosko`.

## 2026-09-07 — v20: bordado de TEXTO (motor nuevo e independiente)

**Hallazgo principal: la API de estampado de RocketCode SÍ borda texto nativo.**
El campo `isText` viajaba en `false` desde v2 y nadie lo había probado en
`true`. No hay documentación del contrato, así que se descubrió caminándolo
con llamadas reales (la API valida un campo a la vez y nombra el que falta):

| Payload enviado               | Respuesta                                     |
| ----------------------------- | --------------------------------------------- |
| `isText:true` a secas         | `nameText is required!`                       |
| `+ nameText`                  | `configuration_nameText is required!`         |
| `+ configuration_nameText:{}` | `font is required! in configuration_nameText` |
| `+ font:"Arial"`              | `font not found! in nameText`                 |
| `+ font:"Cursiva"`            | **HTTP 200 + URL de la prenda bordada**       |

Contrato confirmado en modo texto:
`{ isText:true, nameText, position, configuration_nameText:{ font, color } }`.
`configuration_size` e `image` NO se mandan (la API los rechaza explícitamente
en modo texto). Rastro reproducible en `apps/api/scripts/probar-estampado-texto.mjs`
y `probar-estampado-texto-contrato.mjs`.

**Catálogo de fuentes: CERRADO y de 2 entradas.** Se probaron 92 nombres
contra el endpoint real (`scripts/descubrir-fuentes-estampado.mjs`); solo
`"Cursiva"` y `"Normal"` devuelven 200. Distinguen mayúsculas (`"cursiva"`
falla). La API no expone la lista en ningún endpoint (7 rutas hermanas
probadas, todas 404). No es un catálogo inventado: es el real.

**Color de hilo: PENDIENTE DE DIEGO.** La API acepta cualquier valor sin
validarlo (`#D4AF37`, `#E11D48` y hasta la palabra `"azul"` devolvieron 200),
y el proyecto no tiene en ningún documento la lista de hilos que la fábrica
puede bordar. Se dejó un placeholder de 6 colores de la paleta de marca,
marcado como tal en código (`CATALOGO_HILOS_ES_PLACEHOLDER`) y en pantalla
("Colores de muestra... el catálogo real de hilos está pendiente"). **No están
igualados a códigos Madeira/Isacord reales — eso es lo que falta.**

**Por qué el motor local y no la API para la previsualización.** El texto que
devuelve RocketCode es tipográficamente correcto y respeta el color exacto,
pero sale PLANO: sin relieve, sin puntada, sin brillo de satín — el mismo
problema que Diego reportó para imágenes en v18. Además tarda ~5.6 s por
llamada. El motor determinista nuevo (`adaptador/bordadoTexto.ts`) tarda
~0.15 s, cuesta $0 y sí produce puntada. La API queda cableada como camino
"estampado real" para cuando haya un `position` confirmado para nuestras
categorías — hoy `mapeoCategoriaEstampado` sigue vacío (bloqueador de v2 sin
resolver), así que en producción se usa el motor local, marcado honestamente
como "Vista previa aproximada".

**Por qué el motor de texto NO reutiliza el de imágenes.** No es separación por
trámite. `bordadoDeterminista.ts` deriva la dirección del satín de las
fronteras de COLOR del logo y cae a relleno tatami en áreas grandes: correcto
para un escudo multicolor, inútil para una palabra de un solo color, donde ese
campo solo detecta el contorno (texto con borde brillante y centro plano). El
bordado de texto real es satín columnar: el campo sale del ALFA de la letra,
cuyo máximo cae en el eje del trazo. Rutas de código separadas de punta a
punta, incluida la ruta HTTP (`/api/personalizacion/texto/*`).

**Fuentes de la previsualización local.** Se versionaron `Montserrat.ttf` y
`DancingScript.ttf` (OFL) en `assets/fuentes/` y se cargan por archivo, no por
nombre de familia: el contenedor de producción solo trae `fonts-liberation`, y
depender de fontconfig daría una letra distinta en local y en prod. Son las
caras que el kiosko ya usa; NO son las que borda RocketCode (su catálogo
tipográfico no es público) — otra razón por la que la vista previa se marca
como aproximada.

**Límite de 24 caracteres**: decisión de producto, no técnica. La API aceptó 33
caracteres sin quejarse, pero una posición de pecho de 13 cm no da para más sin
volverse ilegible.

- Verificado: `tsc --noEmit` limpio en `apps/api` y `apps/kiosko`.

## 2026-09-07 — v21: logos por clave (Azure Blob) + subida por QR + cargo de digitalización

- **URL base (fuente única, `apps/kiosko/src/lib/logosPos.ts`)**:
  `https://azureblobunitamadmin.blob.core.windows.net/unitamblobcontaineraz/`
- **Acceso público: CONFIRMADO, no supuesto.** `GET` directo a `AC2723.png`,
  `AC2708A.png` y `AC2673.png` → `200 image/png` sin token ni SAS; clave
  inexistente → `404`. Por eso el `<img>` del kiosko apunta directo y **no hay
  proxy por backend**. Si algún día la cuenta activa autenticación, la URL
  directa se rompe: en ese caso NO se pone un SAS en el bundle — se cambia
  `urlLogoPorClave()` por una llamada al backend (por eso está aislada).
- **Cero enumeración**: nunca se hace `list blobs`. Se resuelve una sola imagen
  por convención de nombre. El grid de placeholders de v3 (Alpura/Pemex/CFE) se
  eliminó de esta pantalla; `/api/logos` sigue existiendo pero ya no se consume.
- **TTL de sesión QR: 10 minutos.** Un cliente tarda 1-2 min en este paso;
  10 min deja margen al que se traba y garantiza que un QR abandonado deje de
  aceptar imágenes mucho antes de que la tablet lleve rato con otro cliente.
- **Socket.IO va montado sobre `app.server`** (el http server que Fastify ya
  expone). No se instaló `fastify-socket.io` ni se levantó un Express paralelo.
- **SUPUESTO PENDIENTE DE DIEGO (punto 18): el cargo de $160 es UNO POR
  PARTIDA, no uno por posición bordada.** Se eligió así porque es lo natural en
  el modelo actual: el cargo vive al mismo nivel que `precioUnitario * cantidad`
  (el item del carrito), y `personalizaciones` es un arreglo DENTRO de ese item.
  Cobrar por posición exigiría un concepto de cargo por personalización que hoy
  no existe. Si Diego confirma que es por logo subido, se cambia el `.some()`
  por `.filter().length` en `SesionContext.tsx` y `pedidos.ts`, y nada más.
- **El monto lo recalcula el backend** (`pedidos.ts`) a partir de
  `personalizacion.origen`; el frontend solo declara el origen, nunca el precio.
- Corrección de premisa: **no existe un "modal" de selección de logo de v12** —
  es una reja inline en pantalla propia (`/producto/:sku/personalizar`). El
  buscador y el QR se construyeron ahí.

## v22 — Desglose de precios, bordado express y pedidos a domicilio (2026-09-07)

- **Cargos por partida, confirmado con Diego (ya no es supuesto).** Tanto la
  digitalización de logo ($160) como el bordado express ($140) se cobran **una
  vez por partida (prenda)**, sin importar cuántas posiciones bordadas lleve.
  Esto cierra el punto 18 de v21, que estaba abierto como supuesto.
- **Fuente de verdad única de los cargos: `apps/api/src/lib/cargos.ts`.** Antes
  el cargo de digitalización vivía suelto dentro de `routes/pedidos.ts`. Ahora
  hay una sola función (`calcularCargosExtra`) que, dada una partida, devuelve
  sus líneas. `apps/kiosko/src/lib/cargos.ts` es un **espejo declarado** que
  existe solo para anticipar el monto en pantalla: el monto que se guarda y se
  cobra siempre lo calcula el backend, y el kiosko nunca manda montos.
- **PENDIENTE DE DIEGO — plazo real del bordado express.** No está definido
  cuánto más rápido es ni en cuántos días se entrega. La UI **no promete ningún
  tiempo**: dice "Producción prioritaria · cargo único por prenda" y remite a
  sucursal. En cuanto Diego dé el plazo (ej. "24-48 h"), se cambia ese texto en
  `PersonalizarBordado.tsx` y en `lib/cargos.ts`, y nada más.
- **Dirección de envío: estructura nueva, opcional, colgada del pedido.** Se
  eligió `Pedido.direccionEnvio?: DireccionEnvio` (`calle`, `cp`, `municipio`,
  `estado`) en vez de una tabla `direcciones_envio` aparte: hoy la relación es
  1-a-1 con el pedido, no hay direcciones reutilizables entre pedidos (no hay
  cuentas de cliente) y el pedido ya viaja completo al adaptador. Si más
  adelante aparece una libreta de direcciones por cliente, se extrae a tabla.
- **NO se mezcla con `leads`.** La dirección es dato personal sensible
  (identifica un domicilio) y se trata con el mismo cuidado que los datos de
  lead (Bloque 1.5, LFPDPPP), pero en una estructura distinta: la separación
  entre `leads` (nombre + WhatsApp) y `pedidos` es una decisión de privacidad ya
  tomada y v22 no la toca. Los pedidos de "recoger en sucursal" simplemente no
  traen el campo.
- **Fuera de alcance a propósito**: costo de envío, selección de paquetería,
  tracking y validación del CP contra un servicio real. v22 solo captura y
  guarda la dirección; el CP se valida solo como 5 dígitos.
- **BLOQUEADOR DECLARADO — el sistema interno real no tiene lugar para la
  dirección.** El contrato conocido del sistema interno de UNITAM solo cubre
  pedidos de mostrador; no hay campo definido para envío a domicilio. Se
  extendió el **mock** (`adaptador/integracion.ts`) para registrar
  `entrega: "sucursal" | "domicilio"` y `direccionEnvioMock`, marcado como mock
  honesto. Cuando exista la integración real hay que mapearlo a lo que el
  sistema interno defina — hoy no se sabe cuál es ese campo.

## 2026-09-08 — v25: curva de tallas por partida + firma de aceptación del bordado

Dos cambios pedidos por Diego en la misma pasada. Son independientes entre sí,
pero el primero destapó un cobro incorrecto que se corrige aquí.

### 1. Curva de tallas (`CurvaTallas.tsx`, `lib/partidas.ts`)

**Problema real:** el cliente no pide "una M", pide "4 XL, 3 S y 8 M". Hasta
v24 la ficha tenía un chip de talla única + un contador global, así que un
pedido de tres tallas obligaba a agregar al carrito tres veces.

**Decisión:** la ficha muestra una reja con una casilla por talla, cada una con
su propio contador (tocar la casilla suma 1; el − corrige). Todo se agrega en
un solo "Agregar al carrito".

**Por qué la curva vive DENTRO de una partida y no como N partidas sueltas:**
los cargos de digitalización ($160) y express ($140) son **uno por partida**
(confirmado con Diego en v22). Partir el pedido en una partida por talla los
habría cobrado tantas veces como tallas llevara: "4 XL + 3 S + 8 M" bordado con
logo propio y express habría cobrado $900 de cargos en vez de $300. Por eso
`ItemCarrito` gana `tallas: RenglonTalla[]` y la talla sale de la llave de
fusión del carrito.

**Por qué el precio va por renglón y no por partida:** verificado contra
`variantes.seed.json` — **98 de 128 combinaciones sku+color cobran distinto en
tallas extra** (BC-001 Blanco: $420 en CH/M/G, $450 en XL). Un
`precioUnitario × cantidad` por partida cobraba mal en cuanto hubiera dos
tallas de precios distintos. El sobreprecio se dice en la casilla de la talla
("+$30.00"), no se descubre en el carrito (principio 3).

**Orden de la ficha invertido — color primero, tallas después:** el precio y la
disponibilidad de cada talla salen de la variante (talla + color), así que sin
color no se puede decir cuánto cuesta un XL ni si existe en ese color.

**En el backend:** una partida se expande a un `PedidoItem` por talla (la
fábrica necesita el desglose y el precio es por talla), todos con el mismo
`grupoId`, y los cargos van SOLO en el primer renglón del grupo. El precio
nunca viene del cliente: sale de `variantes` en el servidor, como siempre.

### 2. Firma de aceptación del bordado (`FirmaCliente.tsx`, `lib/firmas.ts`)

**Problema real (palabras de Diego):** "de esta manera nosotros ya podemos
aclarar qué bordamos, con el consentimiento del cliente". La sucursal necesita
poder demostrar QUÉ diseño se aprobó, no sólo que alguien pidió un bordado.

**Decisión:** en la pantalla de personalización, después de generar las
imágenes y antes de confirmar, aparece un recuadro en blanco donde el cliente
firma con el dedo. Sin trazo, "Confirmar mi bordado" no se habilita — misma
fricción intencional que el consentimiento del lead bloqueando "Continuar"
(B.8): un consentimiento que se puede saltar no sirve de evidencia.

**Cambio de flujo aceptado a propósito:** v11 había unificado generar +
confirmar en un solo clic con avance automático. v25 lo vuelve a partir en dos
pasos, porque avanzar solo sería confirmar sin consentimiento. También se quita
el avance automático al cerrar el zoom: mirar de cerca no puede equivaler a
aprobar.

**La firma se invalida si cambia el diseño.** Si después de firmar el cliente
cambia el logo, el tamaño, el texto o la posición, la firma se cae y hay que
volver a firmar (`invalidar()` en `PersonalizarBordado.tsx`). Una firma
heredada de un diseño anterior sería evidencia falsa.

**Persistencia:** el PNG del trazo se guarda como archivo en
`assets/generado/firmas/` y el pedido guarda `{ imagenUrl, firmadoEn }` — no el
data URL dentro de `pedidos.json`, que se lee completo en cada consulta (mismo
criterio que las imágenes de bordado generadas). El backend valida prefijo
`data:image/png;base64,`, la firma binaria real del PNG y un tope de 512 KB; si
la firma no se puede guardar, el pedido se **rechaza** en vez de guardarse sin
ella. La marca de tiempo de la tablet se usa sólo si es válida y no está en el
futuro; si no, manda el reloj del servidor.

**Alcance:** la firma es por partida (una prenda + su juego de bordados), no por
talla ni por posición, y sólo existe cuando la partida lleva bordado.

**Verificación:** `tests/e2e/specs/curva-tallas-firma-v25.spec.ts` — 3 pruebas
contra la app corriendo (curva de 3 tallas con precios mixtos como una sola
partida y su aritmética; bloqueo de "Confirmar" sin firma + firma que llega al
pedido; firma invalidada al cambiar el tamaño del bordado).

**PENDIENTE REAL (no resuelto en v25), para Diego:** `assets/generado/` está en
`.gitignore` y vive en el disco del contenedor, igual que las imágenes de
bordado. Para una imagen regenerable eso está bien; para una **firma de
consentimiento no lo está** — un redeploy en un host sin disco persistente la
pierde, y esa firma es precisamente lo que se querría poder mostrar meses
después. Las opciones son almacenamiento persistente (volumen o blob, mismo
contenedor de Azure donde ya viven los logos) o guardar el PNG en el propio
registro del pedido. Se deja explícito en vez de dar por resuelta la
retención: el mecanismo de captura y validación ya está, el de conservación a
largo plazo no.

## 2026-09-08 — v26: el output del pedido hacia el NT, con la firma dentro

### Lo que se descubrió al empezar

Diego pidió "que la firma se mande como elemento del output que va hacia el
NT". Al revisar el adaptador resultó que **ese output detallado no existía**:
`enviarPedidoASistemaInterno()` registraba únicamente `pedidoId`, la hora y si
el pedido era de sucursal o domicilio. **No viajaba ningún desglose de piezas
ni de precios.** No era un olvido: el adaptador siempre fue un mock honesto y
nadie había necesitado el contenido todavía.

Así que v26 no es "agregar la firma al output", es **construir el output** y
que la firma sea parte de él desde el primer día.

### El documento (`adaptador/documentoPedido.ts`)

Un `DocumentoPedido` por pedido, con: folio, sucursal, cliente, modo de
entrega, y una **partida por producto+color** que lleva su curva de tallas
(código real + etiqueta de UI, piezas, precio unitario e importe por renglón),
los bordados a producir, los cargos (uno por partida), el importe de la partida
y la **aceptación firmada del cliente**.

**Se DERIVA del pedido guardado, no se persiste aparte.** Un documento
guardado puede quedar desfasado del pedido real; este se reconstruye al
enviarlo o al consultarlo, así que siempre dice lo mismo que `pedidos.json`.

**Los `PedidoItem` se reagrupan por `grupoId`** para reconstruir las partidas
comerciales: en la base viven como un item por talla (la fábrica necesita el
desglose y el precio cambia por talla), pero comercialmente son una sola cosa.
Los pedidos anteriores a v25 no traen `grupoId` y ahí cada item es su propio
grupo — se comportan exactamente como antes.

**El documento lleva las dos formas de la talla:** el código real del catálogo
(`CH`, `M`, `XL`) porque es la llave que conecta con las medidas de bordado, y
la etiqueta estandarizada que vio el cliente (`S`, `M`, `XL`) porque es la que
reconoce quien lee el reporte. Normalizar a una sola perdería información.

### La firma va en base64, no como enlace

`aceptacionCliente` incluye `firmadoEn`, `firmaUrl`, **`firmaPng` (el PNG
completo como data URI)** y `aprobo` — la lista de qué exactamente aprobó el
cliente (logo o texto, posición, tamaño).

Dos decisiones aquí:

1. **`firmaPng` incrustado.** Un enlace obligaría al NT a alcanzar nuestro host
   y a que el archivo siguiera existiendo dentro de meses — que es justo el
   riesgo que quedó anotado en v25. Incrustado, el documento es autocontenido:
   el reporte del NT puede pintar la firma para siempre sin depender de
   nosotros. **Esto resuelve la retención para la copia que se manda al NT**;
   la retención de nuestra copia local sigue pendiente (ver v25).
2. **`aprobo` acompaña siempre a la firma.** Sin eso la firma sería un trazo
   sin objeto. Lo que le da valor como evidencia es poder decir "firmó ESTE
   logo, en ESTA posición, a ESTE tamaño".

Si una partida lleva bordado y **no** tiene firma (pedido anterior a v25, o
creado fuera de la tablet), el documento lo dice en `avisos` y el reporte lo
marca en rojo — nunca se simula estar firmado (principio 3).

### El reporte imprimible (`adaptador/reportePedidoHtml.ts`)

La cara legible del **mismo** documento. **No hace aritmética de dinero**:
recibe los importes ya calculados. Si el número del reporte y el del payload
difirieran, sería porque alguien duplicó un cálculo — por eso este módulo solo
pinta. Es HTML autocontenido, sin CSS ni imágenes externas, con la firma
incrustada: se puede guardar, adjuntar o imprimir años después.

Se escribe a `assets/generado/pedidos-nt/<folio>.html` **al enviar**, no bajo
demanda: es la copia de lo que se le mandó al NT en ese momento.

### Consulta (`routes/documentoPedido.ts`)

- `GET /api/pedidos/:folio/documento` → el JSON tal cual se manda al NT.
- `GET /api/pedidos/:folio/reporte` → ese documento pintado, imprimible.

**Acceso restringido** con el mismo `PANEL_ACCESS_TOKEN` que `/api/reportes`, y
con la misma regla de fallar cerrado: aquí hay nombre y WhatsApp del cliente,
precios y la imagen de su firma. Estaría mal dejarlo abierto.

### Privacidad

El documento incluye `cliente: { leadId, nombre, whatsappE164 }`. **Se deriva
de la tabla `leads` al construirlo; nunca se copia dentro de `pedidos.json`.**
La separación de almacenamiento de B.8 se mantiene intacta — esto es un
artefacto de salida, no un registro. Un reporte de pedido que no puede decir de
quién es no sirve en el mostrador.

### PENDIENTE DE CONCILIAR — no resuelto

**Los nombres de campo de este documento NO son los del NT real.** Diego
confirmó que la especificación existe pero no la tenía a mano. El contrato va
versionado (`unitam-sucursales/pedido@provisional-1`) y declarado como
provisional en el código, en el propio documento (`avisos`) y en el reporte.
Cuando llegue la especificación real, **lo único que cambia es el mapeo de
`documentoPedido.ts`** — el resto de la app no se entera, que es exactamente
para lo que existe el adaptador (B.1 principio 2).

**Verificación:** `tests/e2e/specs/documento-nt-v26.spec.ts` — 3 pruebas contra
la app corriendo con un pedido real de 3 tallas de precios mixtos: el desglose
y la aritmética del documento, la firma incrustada en el JSON y renderizada en
el reporte, y que el output no se entrega sin token.
