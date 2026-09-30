# Rediseño total · 01 · Mapa técnico (lectura, 2026-09-30)

Lo que el equipo de diseño debe saber antes de tocar pantallas. Rutas relativas al repo.

## Navegación
- `/` = todo el pedido (`src/routes/index.tsx`); `/logotipo` tiene su propio armazón; `/subir/$sesion` es el celular.
- La máquina de estados NO usa el router: en `Flujo()` (`index.tsx:49-53`) viven `momento` (`null` bienvenida · `"armar"` · `"cerrar"`), `modo` (`"registrado"`/`"nuevo"`), `bloque` (`"cliente"`/`"prendas"`/`"bordado"`), `abrirEnArmar`. `folio` del store manda sobre todo (comprobante, `:220`).
- Cambios: `irA(m)` `:112` · `irABordar(partida)` `:126` · `pagar()` `:137-161` (copia el bordado generado a las marcadas y va al cierre; si falta, al estudio) · `volverAlInicio()` `:163`. La casita abre «¿Empezar un pedido nuevo?» (`:206`, `:266-296`).
- Bienvenida: `Paso0Bienvenida` (`onElegir(modo)`, `onRetomar(registrado)`). No hay pantalla de reposo (auditoría C1).
- Armar (`momentos/Armar.tsx`): bloque abierto = el tocado; si no, el que sugiere `momentos.ts` (`huecosDe`/`huecoVivo`); el bordado nunca se abre solo. Cliente nuevo = `BloqueCliente` (`onListo`); registrado = `Paso1Cliente`; prendas = `Paso2Prendas` (`onContinuar(partida)`, `onVerCarrito`); bordado = `Paso3Bordado` + `DetalleDeBordados`.
- Ticket derecho = `FichaDelPedido` (`ficha/FichaDelPedido.tsx:120`, `.ticket`) en `<aside class="lg:rollo-ticket lg:sticky">` (`Armar.tsx:250`).
- Cerrar = `Paso4Cerrar` + `flujo/cierre/*`.
- Atrás: `useNivelAtras({profundidad, puede, volver})` (`src/lib/atras.tsx`). Ocupadas: Logo 4, Editor 3, Paso3Bordado 2, Armar 1; de fondo `index.tsx:185`. Pasos nuevos: profundidad 5+ o reordenar con cuidado.
- Header (`Header.tsx`): props `puedeVolver, onAtras, onInicio, sobreEscena, flotante, carritoAbierto, onCarrito, onPagar, onPersonalizar`; `#icono-carrito` es el destino de `volarAlCarrito` (`lib/motion.ts:123`).

## Estado (NO mover)
- `usePedido` (`src/lib/pedido-erp.tsx`): encabezado, opciones (`incluirLogo: true`), partidas, entrega, observaciones, pagos, firma, consentimiento, paramsFirmados, evidencia, folio, levantado… Totales = `calcularTotales`. Las huellas tiran la firma solas. `confirmar()` idempotente.
- localStorage: `unitam:borrador` v2, `unitam:sucursal`, `unitam:agente`, `unitam:logos-recientes`.
- NO mover: `pedido-erp.tsx`, `momentos.ts`, `atras.tsx`, `pagar`/`volverAlInicio`, selección de bloque de `Armar.tsx:76-125`, `prendaElegida`/`orden` de `Paso3Bordado.tsx:26-99`, `useCobro.ts`, `useEvidenciaFirma.ts`, `FirmaCliente.tsx`. `BloqueCliente`, `Paso1Cliente`, `Paso2Prendas`, `paso3/Editor.tsx`, `paso3/Logo.tsx` mezclan lógica y vista: cambiar la piel, no la estructura.
- Rehacer libremente: `Header` (respetando props y `#icono-carrito`), cascarón de `Paso0Bienvenida`, `momentos/Cerrar.tsx`, layout de `Armar` (`:186-252`), `ficha/*`, `SeccionTotales`, `DesglosePartidas`, `BarraCierre`, footer y modal de `index.tsx`.

## Estilos
- Tokens: `packages/design-system/tokens.css` (navy `#081d3e`, azure). `src/styles.css` los importa y redefine duraciones (140/240/420/700). Fuentes cargadas: Geist, Geist Mono, Playfair 600 (`__root.tsx:115`).
- Hojas: `styles.css`, `styles-motion.css`, `styles-escena.css` (escena navy con blur y grano), `styles-bordado.css`.
- `entra-escena` se usa en 7 archivos y no tiene CSS (clase muerta).
- Sin framer-motion/GSAP: movimiento CSS + `lib/motion.ts` (`useSalida`, `useContador`, `useLlaveDeCambio`, `volarAlCarrito`).

## Riesgos
- Hidratación: `leerSucursal`/`leerAgente` en el inicializador de `useState` (`pedido-erp.tsx:259-263`).
- SSR: nada de `window`/`localStorage` en render. Un `transform`/`filter` en un ancestro rompe los `fixed` (por eso `SobreLaPantalla`). El `key` del `<main>` remonta el momento: animar entre pasos sin perder estado.
- CSP (`src/lib/cabeceras-seguridad.ts`): fuentes solo gstatic, CSS solo googleapis, sin `'unsafe-eval'` (nada de librerías con `new Function`), `connect-src` self+Supabase, `img-src` self/data/blob/Azure, sin workers en blob.
- Tablet: los blur a pantalla completa, el grano con blend y el backdrop-filter son lo más caro; el contexto no está memoizado; `/` baja ~1.8 MB.
- Los e2e dependen de nombres visibles (65 usos de «Es la primera vez», «Venta de mostrador», «Personaliza el bordado», «Al carrito», «Levantar el pedido», «Ver carrito y continuar», diálogo «Carrito del pedido», `ticket-del-pedido`).
