# Prompt para Claude Code v27 — Rediseño 2.0: sitio dinámico high-end en 4 pasos, −50 % de clicks mínimo

> Este prompt parte de la **Auditoría General — Kiosko UNITAM Sucursales** hecha sobre el
> commit `258a286` (fecha 2026-09-09), que ya deja documentado: los 37 taps del pedido
> típico hoy, los 6 taps que NO se pueden quitar (consentimiento, activar bordado, elegir
> logo/texto, generar, firmar, confirmar), los 19 endpoints y 9 adaptadores del backend que
> no cambian, los tokens de marca reales de UNITAM ya extraídos del sitio en vivo, y la
> arquitectura de 4 pestañas que la propia auditoría propone (sección 9). Este prompt **no
> repite esa investigación** — le pide a Claude Code que la use como fuente de verdad y
> ejecute la reconstrucción del frontend sobre ella.
>
> **Antes de pegar este prompt:** guarda el texto completo de la auditoría en el repo, por
> ejemplo en `docs/auditoria-general-2026-09-09.md`, y ábrelo en la misma conversación de
> Claude Code (o pégalo completo justo antes de este prompt) — sin el documento en contexto,
> Claude Code no tiene cómo saber cuáles son los 6 taps intocables ni los tokens de marca
> reales, y va a improvisar donde no debe.
>
> **Decisión pendiente que no resuelve este prompt:** la auditoría (sección 8.1) advierte que
> el almacén de archivos planos (`store.ts`, lectura completa en cada consulta) es un
> bloqueador que conviene resolver _junto con_ el rediseño, no después, porque el 2.0 promete
> autoguardado y estado persistente que hoy releen el archivo entero. Este prompt agrupa
> solo el frontend (pestañas 1–4 de la sección 9). Si quieres que la migración a PostgreSQL
> (E1 de la sección 12) vaya en la misma tanda, dilo explícitamente antes de correr esto —
> si no, queda fuera de alcance y el frontend nuevo sigue leyendo del store actual.

## Prompt

```
Ya tienes en contexto la Auditoría General del kiosko (commit 258a286, 2026-09-09) — no la
repitas de vuelta a mí, y no releas el repo completo para reconstruirla: úsala como fuente
de verdad para todo lo que sigue. Cuando este prompt diga "sección X de la auditoría", es a
ese documento al que me refiero.

REGLA MÁS IMPORTANTE DE ESTE PROMPT: los 6 taps no negociables de la sección 3 de la
auditoría (casilla de consentimiento, activar bordado, elegir logo/texto, "Generar mi
bordado", el trazo de firma, "Confirmar mi bordado") se quedan exactamente donde están en
la cadena de eventos — ninguno se fusiona, se preselecciona ni se vuelve implícito. Reducir
clicks en este proyecto significa eliminar los 26+ taps de fricción NO intencional que la
propia auditoría identifica (uno por pieza en tallas, el rebote personalizar→ficha→carrito,
la paginación, elegir sucursal cada vez, el orden de controles antes del buscador de logo),
nunca los seis que sostienen consentimiento o evidencia.

REGLAS DE EFICIENCIA: implementación incremental y secuencial por pestaña (pestaña 1
completa y verificada antes de empezar la 2, y así sucesivamente) — nunca las cuatro
mezcladas en las mismas ediciones. Reporte corto (≤15 líneas) al cierre de cada pestaña:
archivo(s) tocados + qué cambió + conteo de taps de esa pestaña. Una sola ronda de
verificación final por pestaña con evidencia real (captura + conteo de taps + Playwright),
no loops de capturas repetidas para lo mismo. Toca únicamente `apps/kiosko` — ningún
endpoint, adaptador, ni archivo de `apps/api` cambia como parte de este prompt (ver Alcance).

## 1. Objetivo principal
Reconstruir el frontend del kiosko como una sola ruta de 4 pasos (pestañas), con diseño
dinámico, animado y personalizado a la marca real de UNITAM, de nivel visual "high end"
(barra Linear/Vercel/Stripe, ya usada como referencia en `checklist-requisitos-plataforma-
pedidos-sucursal.md`), que recorta el recorrido típico de compra de 37 a como máximo 18
taps (−50 % piso duro exigido por Diego) con meta declarada de 11 taps (−70 %, la cifra que
la propia auditoría calcula como alcanzable en su sección 9) — sin perder ninguna capacidad,
regla de negocio, dato real o pieza de evidencia ya verificada en producción.

## 2. Objetivos secundarios
1. Fusionar las 7 rutas actuales (`/`, `/catalogo`, `/producto/:sku`, `/producto/:sku/
   personalizar`, `/carrito`, `/confirmacion/:folio`, más el rebote a `/producto/:sku`) en
   una sola ruta con 4 pasos internos, sobre un **estado único del pedido** (sección 9.1 #1
   de la auditoría) — se acabó pasar `seleccionInicial`, `color`, `cantidades`, `express` y
   `firma` por el `state` del router entre pantallas que se montan y desmontan dos veces.
2. **Pestaña 1 · Quién eres** (meta: 2 taps, hoy 4): el único formulario del sistema
   (Nombre, WhatsApp, consentimiento) con `autofocus` en Nombre y avance por `Enter`. La
   sucursal se detecta por la tablet — deja de preguntarse (aprovecha `SUCURSAL_KEY` en
   `localStorage`, que la auditoría confirma que ya existe pero hoy no se usa para esto). El
   consentimiento sigue bloqueando el avance exactamente igual que hoy — no se toca su
   lógica ni su copy.
3. **Pestaña 2 · Qué quieres** (meta: 5 taps, hoy 18): fusiona catálogo + ficha de producto
   en una sola vista — el detalle abre como panel sobre la grilla, sin cambiar de ruta.
   Agrega búsqueda por texto y scroll continuo (se elimina la paginación de 15 en 15 sobre
   97 productos). Conserva el tile `+1` de `CurvaTallas.tsx` para 1–6 piezas (sección 2.1 de
   la auditoría: el propio componente explica por qué existe y sigue siendo correcto para
   ese rango) y le suma, de forma aditiva, teclado numérico y atajos de curva (`+6`, `+12`,
   "docena") para cantidades mayores — nunca reemplaces el `+1`, solo agrega una vía más
   rápida al lado. El chat del catálogo (`/api/chat`) se conserva tal cual, como atajo.
4. **Pestaña 3 · Tu bordado** (meta: 3 taps + firma, hoy 12): invierte el orden actual —
   primero el logo (buscador por nombre/recientes/clave/QR), después ubicación y tamaño
   **viéndolo puesto**, no antes. Reutiliza `unitam:logos-recientes` (6 entradas) tal cual
   existe. La sucursal ya no se pregunta aquí (viene de la pestaña 1 / tablet). El par
   generar → ver → firmar → confirmar (los últimos 4 de los 6 taps intocables) se conserva
   completo y en ese orden exacto — es la cadena de evidencia de v25+v26, no se comprime.
5. **Pestaña 4 · Confirmar** (meta: 1 tap, hoy 3): resumen editable + entrega + confirmación
   en una sola vista. Recoger en sucursal sigue siendo el default; domicilio despliega los 4
   campos validados que ya existen. El folio reemplaza el contenido de esta misma pestaña —
   ya no navega a una ruta `/confirmacion/:folio` aparte. El desglose por talla con su
   precio y los cargos derivados (`lib/cargos.ts`, sin tocar) se muestra íntegro.
6. Elimina el rebote `personalizar → ficha → carrito`: al confirmar el bordado se avanza
   directo a la pestaña 4, nunca de regreso a la pestaña 2.
7. Aplica el sistema de diseño real de UNITAM tal como está documentado en la sección 5.1 de
   la auditoría — colores de marca extraídos en vivo (`--color-unitam-navy`,
   `--color-unitam-azure`), Montserrat de cuerpo, Playfair Display de despliegue, la rampa
   `brand-50…950` derivada, y las cuatro duraciones/tres easings ya nombrados
   (`--duration-*`, `--ease-out-expo`, `--ease-in-out-quart`, `--ease-spring`) — no inventes
   una paleta ni un set de animaciones nuevo, este proyecto ya tiene uno real y verificado.
   Toda animación nueva respeta la variante de `prefers-reduced-motion` ya establecida.
8. Persistencia por tablet para todo lo que no cambia entre clientes: sucursal detectada,
   logos recientes, y ahora también un borrador del pedido en curso (para que un refresh
   accidental no lo pierda) — sección 9.1 #3 de la auditoría.

## 3. Alcance
- Únicamente `apps/kiosko`: las 4 pestañas nuevas, el estado único del pedido, la capa de
  animación/diseño, y la eliminación de las rutas viejas.
- Componentes que se reescriben (sección 10 de la auditoría): `PersonalizarBordado.tsx`
  (partido en buscador de logo / editor de posición / par firma-confirmación), `Catalogo.tsx`
  + `FichaProducto.tsx` (fusionados en la pestaña 2).
- Componentes que se **portan sin reescribir**, porque ya tienen bugs reales resueltos
  adentro (sección 10 de la auditoría): `FirmaCliente.tsx`, `SubirLogoQR.tsx`,
  `CurvaTallas.tsx`. Se mueven de lugar si hace falta, pero su lógica interna no se toca.
- Los 12 specs de Playwright se **adaptan** a las rutas/pasos nuevos — no se reescriben desde
  cero ni se descartan.

## 4. Limitantes / Fuera de alcance
- **Cero cambios en `apps/api`**: los 19 endpoints, los 9 adaptadores, `lib/cargos.ts`,
  `lib/firmas.ts`, `lib/validacion.ts` y el modelo de `types.ts` se consumen exactamente
  igual que hoy. Este es un rediseño del cliente, no del sistema (sección 9.1 #2 de la
  auditoría).
- **No se toca el almacén de datos** (`store.ts`, archivos planos) salvo que Diego haya
  confirmado explícitamente incluir la migración a PostgreSQL en esta misma tanda (ver nota
  de "Decisión pendiente" arriba del prompt).
- **Los 6 taps intocables no se reducen, fusionan ni preseleccionan** — repetido a propósito
  porque es el error más caro posible en este rediseño (sección 3.1 de la auditoría: hasta
  v24 un solo clic generaba y confirmaba el bordado, y se separó a propósito para dejar
  constancia; volver a fusionarlos destruye la cadena de evidencia de v25+v26).
- **No se vuelven silenciosos los placeholders honestos**: las 17 fotos genéricas
  (`fotoEsGenerica`), los 20 precios estimados (`esPrecioEstimado`), el sobreprecio por talla
  extra, el cargo de digitalización/express y el aviso de medida de bordado pendiente siguen
  visibles en la UI nueva — decide dónde van en el nuevo layout ANTES de maquetar cada
  pestaña, no los recortes por limpieza visual (riesgo #2 de la sección 11 de la auditoría).
- **No se toca la validación de firma por bytes** (`lib/firmas.ts`), el origen del nombre de
  archivo de la firma (sale del servidor, nunca del cliente), el aislamiento por sala del QR,
  ni ningún header/CSP/rate-limit de `vercel.json` — si una pantalla nueva necesita un host
  externo nuevo, se declara antes de agregarlo a la CSP, nunca se agrega en silencio.
- **No se inventan colores, tipografías ni curvas de animación nuevas** — todo sale de los
  tokens reales ya documentados en la sección 5.1 de la auditoría.
- **No se excede el máximo de 5 etapas del proyecto** — este prompt cubre el rediseño de
  frontend como una sola tanda de trabajo (equivalente a E2+E3+E4 de la sección 12 de la
  auditoría), no agrega una sexta etapa al plan general.
- Si durante la construcción aparece la necesidad de tocar algo de `apps/api` que hoy no está
  contemplado, se declara como bloqueador y se detiene esa pieza — no se improvisa un cambio
  de contrato sin decisión previa.

## 5. Checklist de cumplimiento de tareas
- [ ] Confirmar que la Auditoría General (commit 258a286) está en contexto/en el repo antes
      de tocar código.
- [ ] Diseñar el estado único del pedido (reemplaza el paso de datos por `state` del router)
      y portar ahí las validaciones que hoy hace cada pantalla al recibir datos (p. ej. la
      ficha filtrando renglones huérfanos si cambia el color — riesgo #4 de la sección 11).
- [ ] Construir Pestaña 1 (Quién eres) sobre el estado único; verificar con Playwright y
      capturar el conteo de taps.
- [ ] Construir Pestaña 2 (Qué quieres): fusión catálogo+ficha, búsqueda, scroll continuo,
      `+1` conservado + atajos de curva nuevos; verificar y contar taps.
- [ ] Construir Pestaña 3 (Tu bordado): orden invertido (logo primero), componentes portados
      sin tocar (`FirmaCliente.tsx`, `SubirLogoQR.tsx`), cadena generar→ver→firmar→confirmar
      intacta; verificar que el documento que sale hacia el NT es idéntico al de v26 (mismo
      `aprobo`, misma firma en base64).
- [ ] Construir Pestaña 4 (Confirmar): resumen, entrega, folio en la misma vista; verificar
      desglose de cargos idéntico al actual.
- [ ] Eliminar las rutas viejas y el rebote; confirmar que no queda código muerto que dependa
      de ellas.
- [ ] Aplicar tokens de marca y sistema de motion de la sección 5.1 en las 4 pestañas;
      verificar `prefers-reduced-motion`.
- [ ] Verificar blancos de toque de 44 pt (Apple HIG, tolerancia 43.9 como ya está
      establecido) en los controles nuevos.
- [ ] Adaptar los 12 specs de Playwright a la ruta/pasos nuevos; correrlos completos.
- [ ] Medir el recorrido típico completo (12 piezas en 3 tallas, logo por nombre, bordado en
      2 posiciones, recoger en sucursal) y confirmar el conteo final de taps contra la meta
      de esta sección.
- [ ] Auditar que los 6 taps intocables siguen presentes, en el mismo orden, sin
      preselección.
- [ ] Auditar que los placeholders honestos (fotos genéricas, precios estimados, avisos de
      medida) siguen visibles en la UI nueva.
- [ ] Reporte corto (≤15 líneas) por pestaña, no uno solo al final de las cuatro.

## 6. Revisión final tipo auditoría + implementación de mejoras

| # | Qué se pidió | Cómo se verificó | Evidencia | Estado |
|---|---|---|---|---|

Pruebas de aceptación obligatorias:
1. Conteo de taps del recorrido típico (12 piezas / 3 tallas / logo por nombre / bordado en
   2 posiciones / recoger en sucursal): documentar el número final y confirmar que es ≤18
   (piso duro de −50 %), reportando qué tan cerca quedó de la meta de 11.
2. Los 6 taps intocables presentes, en orden, sin preselección — captura del recorrido
   completo mostrando cada uno.
3. El documento que se genera para el NT (`documentoPedido.ts`) sale con la misma forma que
   en v26: firma en base64, lista `aprobo` con logo/posición/tamaño — comparar contra un
   pedido de referencia hecho en producción antes del cambio.
4. Los 12 specs de Playwright, adaptados a la ruta nueva, pasan contra la app corriendo (no
   contra código leído).
5. Captura del layout en el dispositivo real del kiosco (tablet/touch), con blancos de toque
   de 44 pt verificados.
6. Captura mostrando los placeholders honestos (foto genérica, precio estimado, aviso de
   medida pendiente) visibles en al menos un caso real de cada uno dentro de la UI nueva.
7. El diseño se revisó contra la barra de Linear/Vercel/Stripe, con `prefers-reduced-motion`
   verificado — mismo criterio que ya usa el proyecto en su checklist de producción.
8. Cero cambios detectados en `apps/api` — diff del directorio como evidencia.

Implementación de mejoras: cualquier hallazgo que obligue a tocar `apps/api` o el almacén de
datos para cumplir lo anterior se reporta como bloqueador, sin implementarlo — es una
decisión de producto (migración a Postgres, contrato del NT) que no toca este prompt.

## 7. Reglas de eficiencia
Implementación incremental y secuencial por pestaña (1→2→3→4), nunca mezcladas. Ediciones
puntuales dentro de cada pestaña — evita reescribir un archivo completo si solo cambia una
sección, salvo en los tres componentes marcados explícitamente como "se reescriben" en el
Alcance. Reporte corto (≤15 líneas) al cierre de cada pestaña. Una sola ronda de
verificación final por pestaña con evidencia real (captura + Playwright + conteo de taps).
El objetivo es cumplir el 100 % del checklist con el menor gasto de tokens/tiempo posible —
no recortar alcance visual o de preservación de reglas, recortar exploración y repetición
innecesarias del resto del repo que esta tanda no necesita.
```

## Notas para Diego (fuera del prompt)

- Este prompt asume que la Auditoría General completa (el documento de 258a286) está
  disponible para Claude Code — guárdala en el repo (`docs/auditoria-general-2026-09-09.md`
  o el nombre que ya use tu convención) antes de correr esto, o pégala completa en la misma
  conversación justo antes del prompt. Sin ella, Claude Code no tiene forma de saber cuáles
  son los 6 taps intocables ni los tokens de marca reales, y el "estilo high-end" se vuelve
  una improvisación en vez de partir de lo ya extraído del sitio real.
- Dejé **fuera de alcance, a propósito**, la migración del almacén de archivos planos a
  PostgreSQL (E1 de la sección 12 de la auditoría), aunque la propia auditoría advierte que
  conviene resolverla junto con el rediseño y no después, porque el 2.0 promete autoguardado
  y borrador persistente que hoy releen el archivo entero cada vez. Si quieres que esta misma
  tanda incluya esa migración, dímelo y te preparo un bloque adicional (o un prompt separado
  que corra antes, como E1 independiente) — no lo até a este prompt para no mezclar un
  cambio de infraestructura con un cambio de interfaz en las mismas ediciones.
- La meta de "−50 % mínimo" la puse como piso duro verificable (37 → ≤18 taps) y la de la
  propia auditoría (37 → 11, −70 %) como meta declarada — así, si algo no permite llegar al
  70 % exacto (por ejemplo, un pedido con más de 6 posiciones de bordado), el prompt no se
  considera fallido mientras sí se cumpla el piso del 50 %.
- Las dos preguntas que la auditoría marca como bloqueantes en su sección 12.1 (sucursales
  reales confirmadas, especificación de campos del NT) no las resuelve este prompt — no
  cambian el diseño de las 4 pestañas, pero si tienes esas respuestas antes de correrlo, vale
  la pena dárselas a Claude Code de una vez para no repetir el mapeo de `documentoPedido.ts`
  más adelante.
- Cuando tengas la siguiente idea o quieras ajustar algo de este rediseño, se convierte en
  v28.
