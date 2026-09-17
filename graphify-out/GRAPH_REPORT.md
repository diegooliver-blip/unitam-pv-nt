# Graph Report - UNITAM PRUEBA 2 PV-NT (2026-09-09)

## Corpus Check

- Large corpus: 124 files · ~562,070 words. Semantic extraction will be expensive (many Claude tokens). Consider running on a subfolder.

## Summary

- 728 nodes · 1302 edges · 45 communities (39 shown, 6 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 38 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)

- Dependencias de UI
- Integracion Supabase y servidor
- Primitivas de navegacion y tarjetas
- Flujo de 4 pasos del pedido
- Sidebar y layout de la app
- Primitivas de overlay y controles
- Primitivas de alerta y badges
- Router, raiz y manejo de errores
- Dialogos de alerta y botones
- Manifiesto del paquete
- Configuracion de TypeScript
- Auditoria y reglas no negociables
- Configuracion de shadcn
- Command palette y dialogos
- Controles de captura
- Menubar
- Herramientas de desarrollo
- Formularios y validacion
- Carrusel
- Catalogo comercial 2026 y taxonomia SKU
- Ciclo de vida del pedido en el ERP
- Pantallas del ERP y deuda de UX
- Producto, tallas y motor de precios
- Graficas
- Gobierno del proyecto y economia de tokens
- Bordados, logotipos y datos maestros
- Dropdown menu
- Paquete del design system
- Select
- Sheet lateral
- Tokens de diseno
- Captura de Nuevo Pedido y totales
- Scripts de npm
- Sucursales reales y escala
- Configuracion de ESLint
- Accordion
- Tabs
- Configuracion de Vite
- Fotos de producto del borrador
- Notificaciones
- Overrides de dependencias
- Aspect ratio
- Collapsible
- Esquema de Supabase
- robots.txt

## God Nodes (most connected - your core abstractions)

1. `cn()` - 220 edges
2. `react` - 51 edges
3. `compilerOptions` - 22 edges
4. `lucide-react` - 19 edges
5. `Auditoria General del kiosko UNITAM (commit 258a286)` - 17 edges
6. `MASTER de Datos Reales UNITAM PV-NT` - 13 edges
7. `Catalogo UNITAM 2026 (base de conocimiento OCR)` - 13 edges
8. `Prompt maestro: rediseno de la plataforma de levantamiento de pedidos` - 12 edges
9. `usePedido()` - 11 edges
10. `Export del ERP ene-ago 2026 (2 047 255 renglones)` - 11 edges

## Surprising Connections (you probably didn't know these)

- `Cuatro fotos cubren ocho productos, marcadas con fotoGenerica` --semantically_similar_to--> `Vocabulario del proyecto: placeholder honesto, mock honesto, friccion intencional, partida comercial, curva de tallas, adaptador, fallar cerrado, terminado` [INFERRED] [semantically similar]
  src/lib/catalogo.ts → docs/AUDITORIA GENERAL.md
- `Catalogo de demostracion con datos inventados en el borrador` --conceptually_related_to--> `Precio por rango de talla (tallas extendidas mas caras)` [INFERRED]
  src/lib/catalogo.ts → datos-reales/MASTER-DATOS-REALES.md
- `Catalogo de demostracion con datos inventados en el borrador` --conceptually_related_to--> `MASTER de Datos Reales UNITAM PV-NT` [INFERRED]
  src/lib/catalogo.ts → datos-reales/MASTER-DATOS-REALES.md
- `Catalogo de demostracion con datos inventados en el borrador` --references--> `102 sucursales / empresas reales de UNITAM` [EXTRACTED]
  src/lib/catalogo.ts → datos-reales/MASTER-DATOS-REALES.md
- `Preguntas abiertas del ERP (registro, no resueltas)` --conceptually_related_to--> `10 huecos de informacion declarados (no inventar)` [INFERRED]
  docs/ESTRUCTURA INCIAL PV-NT.md → datos-reales/MASTER-DATOS-REALES.md

## Import Cycles

- None detected.

## Hyperedges (group relationships)

- **Las 9 lineas de producto del catalogo 2026** — datos_reales_catalogo_2026_01_portada_empresa_indice_portada_indice, datos_reales_catalogo_2026_02_linea_vestir_ejecutiva_linea_vestir_ejecutiva, datos_reales_catalogo_2026_03_linea_casual_linea_casual, datos_reales_catalogo_2026_04_playeras_y_gorras_linea_playeras_gorras, datos_reales_catalogo_2026_05_industrial_y_vigilancia_linea_industrial_vigilancia, datos_reales_catalogo_2026_06_hoteleria_y_restaurante_linea_hoteleria_restaurante, datos_reales_catalogo_2026_07_hospitales_linea_hospitales, datos_reales_catalogo_2026_08_chamarras_linea_chamarras, datos_reales_catalogo_2026_09_calzado_linea_calzado, datos_reales_catalogo_2026_00_master_index_catalogo_2026 [EXTRACTED 1.00]
- **Cadena de evidencia de los 6 taps intocables** — docs_auditoria_general_seis_taps_intocables, docs_auditoria_general_par_generar_firmar, docs_auditoria_general_riesgos_simplificacion, docs_auditoria_general_decisiones_seguridad, docs_prompt_maestro_aviso_legal_apartado [EXTRACTED 1.00]
- **Brecha entre el catalogo demo del borrador y los datos reales** — src_lib_catalogo_catalogo_demo_inventado, datos_reales_master_datos_reales_master_datos_reales, datos_reales_master_datos_reales_cargos_por_partida, datos_reales_master_datos_reales_102_sucursales_reales, datos_reales_master_datos_reales_39_tamanos_logotipo [INFERRED 0.95]

## Communities (45 total, 6 thin omitted)

### Community 0 - "Dependencias de UI"

Cohesion: 0.04
Nodes (54): dependencies, class-variance-authority, clsx, cmdk, date-fns, embla-carousel-react, @hookform/resolvers, input-otp (+46 more)

### Community 1 - "Integracion Supabase y servidor"

Cohesion: 0.06
Nodes (37): @supabase/supabase-js, @tanstack/react-start, attachSupabaseAuth, createSupabaseFetch(), isNewSupabaseApiKey(), requireSupabaseAuth, createSupabaseClient(), createSupabaseFetch() (+29 more)

### Community 2 - "Primitivas de navegacion y tarjetas"

Cohesion: 0.08
Nodes (39): @radix-ui/react-context-menu, vaul, Breadcrumb, BreadcrumbEllipsis(), BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage (+31 more)

### Community 3 - "Flujo de 4 pasos del pedido"

Cohesion: 0.11
Nodes (33): FirmaCliente(), Props, Paso1Cliente(), Paso2Productos(), Paso3Bordado(), Fila(), nuevoFolio(), Paso4Confirmar() (+25 more)

### Community 4 - "Sidebar y layout de la app"

Cohesion: 0.07
Nodes (32): Button, Separator, Sidebar, SidebarContent, SidebarContext, SidebarContextProps, SidebarFooter, SidebarGroup (+24 more)

### Community 5 - "Primitivas de overlay y controles"

Cohesion: 0.08
Nodes (22): clsx, @radix-ui/react-avatar, @radix-ui/react-hover-card, @radix-ui/react-popover, @radix-ui/react-progress, @radix-ui/react-scroll-area, @radix-ui/react-slider, @radix-ui/react-switch (+14 more)

### Community 6 - "Primitivas de alerta y badges"

Cohesion: 0.09
Nodes (23): class-variance-authority, @radix-ui/react-navigation-menu, @radix-ui/react-toggle, @radix-ui/react-toggle-group, Alert, AlertDescription, AlertTitle, alertVariants (+15 more)

### Community 7 - "Router, raiz y manejo de errores"

Cohesion: 0.10
Nodes (21): @tanstack/react-query, @tanstack/react-router, ErrorHook, reportarError(), Window, getRouter(), Route, ErrorComponent() (+13 more)

### Community 8 - "Dialogos de alerta y botones"

Cohesion: 0.10
Nodes (23): @radix-ui/react-alert-dialog, @radix-ui/react-slot, react-day-picker, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter() (+15 more)

### Community 9 - "Manifiesto del paquete"

Cohesion: 0.08
Nodes (23): description, name, private, sideEffects, type, date-fns, eslint, eslint-config-prettier (+15 more)

### Community 10 - "Configuracion de TypeScript"

Cohesion: 0.08
Nodes (23): compilerOptions, allowImportingTsExtensions, exactOptionalPropertyTypes, jsx, lib, module, moduleResolution, noEmit (+15 more)

### Community 11 - "Auditoria y reglas no negociables"

Cohesion: 0.13
Nodes (22): Reglas duras: cero rastro de terceros, no inventar datos, placeholder honesto, 6 taps intocables, IVA variable, precio por talla, montos en servidor, PII fuera del repo, Regla de fidelidad OCR: marcar lo ambiguo, no adivinarlo, 10 huecos de informacion declarados (no inventar), Datos personales fuera del repositorio, Los 19 endpoints del backend heredado, Auditoria General del kiosko UNITAM (commit 258a286), Plan de 5 etapas (nunca una sexta), Los 5 sumideros de clicks del flujo actual (+14 more)

### Community 12 - "Configuracion de shadcn"

Cohesion: 0.11
Nodes (18): aliases, components, hooks, lib, ui, utils, iconLibrary, registries (+10 more)

### Community 13 - "Command palette y dialogos"

Cohesion: 0.12
Nodes (16): cmdk, @radix-ui/react-dialog, Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList (+8 more)

### Community 14 - "Controles de captura"

Cohesion: 0.11
Nodes (14): input-otp, lucide-react, @radix-ui/react-checkbox, @radix-ui/react-radio-group, react-resizable-panels, Checkbox, InputOTP, InputOTPGroup (+6 more)

### Community 15 - "Menubar"

Cohesion: 0.11
Nodes (12): @radix-ui/react-menubar, Menubar, MenubarCheckboxItem, MenubarContent, MenubarItem, MenubarLabel, MenubarRadioItem, MenubarSeparator (+4 more)

### Community 16 - "Herramientas de desarrollo"

Cohesion: 0.12
Nodes (17): devDependencies, eslint, eslint-config-prettier, @eslint/js, eslint-plugin-prettier, eslint-plugin-react-hooks, eslint-plugin-react-refresh, globals (+9 more)

### Community 17 - "Formularios y validacion"

Cohesion: 0.17
Nodes (14): @radix-ui/react-label, react-hook-form, FormControl, FormDescription, FormFieldContext, FormFieldContextValue, FormItem, FormItemContext (+6 more)

### Community 18 - "Carrusel"

Cohesion: 0.17
Nodes (14): embla-carousel-react, Carousel, CarouselApi, CarouselContent, CarouselContext, CarouselContextProps, CarouselItem, CarouselNext (+6 more)

### Community 19 - "Catalogo comercial 2026 y taxonomia SKU"

Cohesion: 0.24
Nodes (14): Catalogo UNITAM 2026 (base de conocimiento OCR), Taxonomia de prefijos de SKU por familia y linea, Portada, historia de la empresa e indice del catalogo, Linea de vestir y ejecutiva (camisa y blusa gabardina, prefijos CAEJ/BLEJ/CAVS/BLVS), Linea casual (camisa y blusa casual, bermuda, prefijos CACS/BLCS), Linea playeras y gorras (polo performance, prime, dry action, cuello redondo, prefijos PLCS/PLES/PLCCR/GO), Linea industrial y vigilancia (mezclilla, vigilancia, chaleco de seguridad, cinta reflejante), Linea hoteleria y restaurante (filipina, camarista, prefijos BACS/GCCS/CSCS) (+6 more)

### Community 20 - "Ciclo de vida del pedido en el ERP"

Cohesion: 0.16
Nodes (14): Catalogo de 27 estatus con categoria y orden sugerido, 9 etapas del ciclo: Administrativo, Almacen, Produccion, Calidad, Distribucion, Logistica, Entrega, Fin, Excepcion, Diccionario de datos del export de pedidos del ERP, 14 condiciones de pago reales, 27 estatus reales del ciclo de vida del pedido, 5 tipos de documento del ERP (BO, DE, BC, EC), 777 usuarios de captura distintos, Export del ERP ene-ago 2026 (2 047 255 renglones) (+6 more)

### Community 21 - "Pantallas del ERP y deuda de UX"

Cohesion: 0.19
Nodes (13): Captura literal de las 8 pantallas del ERP actual, Modal Nuevo Cliente (Datos Generales / Direcciones de Envio), Patrones de UI detectados en el ERP de escritorio, Preguntas abiertas del ERP (registro, no resueltas), Alta de Cliente con cumplimiento fiscal SAT, Cotizaciones y el ciclo cotizacion -> pedido, Cumplimiento fiscal SAT: RFC, Regimen Fiscal, Uso de CFDI, 8 deudas de UX del ERP actual a corregir (+5 more)

### Community 22 - "Producto, tallas y motor de precios"

Cohesion: 0.21
Nodes (12): Diccionario de datos del catalogo de producto y bordado, Modelos genericos con numero de posiciones y tallas disponibles, Las reglas de bordado cubren solo 'Polo Caballero', 9 tallas reales con etiqueta sugerida (XS, 0S, CH, 0M, 0L, XL, 2L, 3L, 4L), 7 tipos de personalizacion: Bordado, Bordado con Aplicacion, Bordado dry action, Gorra, Impreso, Parche, Vinil, 39 combinaciones tipo/tamano de logotipo con precio, 88 modelos base con genero, material, manga, color y rango de precio, 4 listas de precios reales (MENUDEO, DISTRIBUID, MAYOREO, MED MAYORE) (+4 more)

### Community 23 - "Graficas"

Cohesion: 0.23
Nodes (10): recharts, ChartConfig, ChartContainer, ChartContext, ChartContextProps, ChartLegendContent, ChartTooltipContent, getPayloadConfigFromPayload() (+2 more)

### Community 24 - "Gobierno del proyecto y economia de tokens"

Cohesion: 0.22
Nodes (11): CLAUDE.md: contexto operativo y reglas duras del proyecto, Jerarquia de fuentes de verdad del proyecto, Tokens de marca extraidos en vivo de unitam.com, Arquitectura 2.0: una ruta, cuatro pestanas, un formulario, Clasificacion P0-P3 para economia de tokens, Alcance y fuera de alcance del rediseno de frontend, Meta de taps: piso duro 18, objetivo 11 (hoy 37), Prompt de arranque v27: rediseno 2.0 en 4 pasos, -50 % de clicks minimo (+3 more)

### Community 25 - "Bordados, logotipos y datos maestros"

Cohesion: 0.25
Nodes (11): 131 posiciones de bordado con descripcion e instruccion de taller, 39 tamanos/tipos de logotipo con precio, 9 548 reglas de posicion de bordado (131 combinaciones), 97 productos curados (525 variantes), Cargos de digitalizacion ($160) y express ($140) una vez por partida, Datos sucios reales en el indice de logotipos, Indice de logotipos de Sucursal Norte (26 859 / 5 085 con arte), El logotipo es un articulo con SKU propio (+3 more)

### Community 26 - "Dropdown menu"

Cohesion: 0.18
Nodes (10): @radix-ui/react-dropdown-menu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuShortcut() (+2 more)

### Community 27 - "Paquete del design system"

Cohesion: 0.22
Nodes (8): description, exports, ./css, main, name, private, type, version

### Community 28 - "Select"

Cohesion: 0.22
Nodes (8): @radix-ui/react-select, SelectContent, SelectItem, SelectLabel, SelectScrollDownButton, SelectScrollUpButton, SelectSeparator, SelectTrigger

### Community 29 - "Sheet lateral"

Cohesion: 0.25
Nodes (8): SheetContent, SheetContentProps, SheetDescription, SheetFooter(), SheetHeader(), SheetOverlay, SheetTitle, sheetVariants

### Community 30 - "Tokens de diseno"

Cohesion: 0.25
Nodes (7): color, duration, easing, fontSize, shadow, space, tokens

### Community 31 - "Captura de Nuevo Pedido y totales"

Cohesion: 0.33
Nodes (7): IVA de dos tasas: 16 % y 8 % en region fronteriza, Aviso legal del apartado: sin modificacion, devolucion ni cancelacion tras facturar, Modal Observaciones con aviso legal precargado y direccion de entrega, Pantalla Nuevo Pedido (la mas usada), 8 toggles del pedido (Surtir Parcial, P. Danadas, Todo MC, Recuperar, IVA Desglosado, incluir $ logotipo/cinta, Cambiar Lista Precios), Panel de totales tipo caja registradora, siempre visible, Tabla de partidas del pedido (15 columnas)

### Community 32 - "Scripts de npm"

Cohesion: 0.29
Nodes (7): scripts, build, build:dev, dev, format, lint, preview

### Community 33 - "Sucursales reales y escala"

Cohesion: 0.40
Nodes (6): UNITAM Uniformes: fundada 1956, sede Tampico, +95 sucursales, +1 000 000 de prendas en existencia, Directorio de sucursales del catalogo con domicilio y correo, 674 claves de sucursal/almacen con conteo de apariciones, 102 sucursales / empresas reales de UNITAM, El almacen de archivos planos es el bloqueador a resolver junto con el rediseno, 8 bloqueadores heredados que un rediseno no arregla

### Community 34 - "Configuracion de ESLint"

Cohesion: 0.33
Nodes (5): @eslint/js, eslint-plugin-react-hooks, eslint-plugin-react-refresh, globals, typescript-eslint

### Community 35 - "Accordion"

Cohesion: 0.40
Nodes (4): @radix-ui/react-accordion, AccordionContent, AccordionItem, AccordionTrigger

### Community 36 - "Tabs"

Cohesion: 0.40
Nodes (4): @radix-ui/react-tabs, TabsContent, TabsList, TabsTrigger

### Community 37 - "Configuracion de Vite"

Cohesion: 0.40
Nodes (4): @tailwindcss/vite, vite, vite-tsconfig-paths, @vitejs/plugin-react

### Community 38 - "Fotos de producto del borrador"

Cohesion: 0.40
Nodes (5): Foto de producto: bata medica, Foto de producto: camisa industrial manga larga, Foto de producto: filipina de chef, Foto de producto: pantalon cargo de trabajo, Cuatro fotos cubren ocho productos, marcadas con fotoGenerica

## Knowledge Gaps

- **231 isolated node(s):** `$schema`, `style`, `rsc`, `tsx`, `css` (+226 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 254 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions

_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `Primitivas de overlay y controles` to `Primitivas de navegacion y tarjetas`, `Flujo de 4 pasos del pedido`, `Accordion`, `Sidebar y layout de la app`, `Primitivas de alerta y badges`, `Tabs`, `Dialogos de alerta y botones`, `Manifiesto del paquete`, `Router, raiz y manejo de errores`, `Command palette y dialogos`, `Controles de captura`, `Menubar`, `Formularios y validacion`, `Carrusel`, `Graficas`, `Dropdown menu`, `Select`, `Sheet lateral`?**
  _High betweenness centrality (0.197) - this node is a cross-community bridge._
- **Why does `cn()` connect `Primitivas de navegacion y tarjetas` to `Accordion`, `Sidebar y layout de la app`, `Primitivas de overlay y controles`, `Primitivas de alerta y badges`, `Tabs`, `Dialogos de alerta y botones`, `Command palette y dialogos`, `Controles de captura`, `Menubar`, `Formularios y validacion`, `Carrusel`, `Graficas`, `Dropdown menu`, `Select`, `Sheet lateral`?**
  _High betweenness centrality (0.147) - this node is a cross-community bridge._
- **Why does `dependencies` connect `Dependencias de UI` to `Manifiesto del paquete`?**
  _High betweenness centrality (0.105) - this node is a cross-community bridge._
- **What connects `$schema`, `style`, `rsc` to the rest of the system?**
  _231 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Dependencias de UI` be split into smaller, more focused modules?**
  _Cohesion score 0.037037037037037035 - nodes in this community are weakly interconnected._
- **Should `Integracion Supabase y servidor` be split into smaller, more focused modules?**
  _Cohesion score 0.06377551020408163 - nodes in this community are weakly interconnected._
- **Should `Primitivas de navegacion y tarjetas` be split into smaller, more focused modules?**
  _Cohesion score 0.0797979797979798 - nodes in this community are weakly interconnected._
