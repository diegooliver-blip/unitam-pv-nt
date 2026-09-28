# PLANO DE LA EXPERIENCIA — lectura profunda y estructura nueva

> **Actualización 2026-09-28.** El resto del documento se deja como se escribió el
> 2026-09-27 (base `a6d6219`); esto es lo que cambió desde entonces, por fase de la §7:
>
> - **Fase 1 (P0 de dinero y SAT) — hecha** en `5c270f2`: centavos con redondeo de .NET
>   (`centavos.ts`), lectura de «1.500,50», el pedido no se levanta sin apartado
>   (`UscPedidosEdit.cs:1474-1479`), re-precio al cambiar de lista, precio del bordado por
>   la lista del renglón, borrador v2 con pagos. Pruebas en `evals/datos/reglas-levantar-pedido.ts`.
> - **Fase 2 (rendimiento) — parcial.**
> - **Fase 3 (partir los gigantes) — hecha:** `Paso3Bordado` quedó en 186 líneas con sus
>   piezas en `src/components/flujo/paso3/`, y `Paso4Cerrar` en 561 con las suyas en
>   `src/components/flujo/cierre/`. Los índices de logotipos pasaron de `src/lib/logos-*`
>   a `src/server/logotipos/`.
> - **Fase 6 (backend) — parcial.** **La §5 ya no es cierta en su primera frase:**
>   `levantarPedido` (`src/server/pedidos/`) RECALCULA en el servidor todo el dinero con el
>   mismo código de la tablet, lo compara con lo firmado, corre los bloqueos, da folio
>   atómico por serie y escribe bitácora append-only. Toda función de servidor pasa por
>   `src/server/plataforma/` (request-id, errores tipados, JWT verificado, límites). Falta:
>   Supabase configurado y la migración `pv_*` aplicada — sin eso el almacén es memoria y
>   lo dice en cada respuesta.
> - Corrección de la §4.3: el detector no pesa ~23 MB sino **8.9 MB de modelo**
>   (`public/modelos/detector-logotipo.onnx`) **+ 14 MB de wasm** del runtime
>   (`ort-wasm-simd-threaded.wasm`).

Fecha: 2026-09-27 · Base: commit `a6d6219` · Grafo actualizado: 5 679 nodos, 12 165 aristas.

Este documento es el mapa para rediseñar la experiencia **sin cambiar lo que el sistema
hace**. Sale de leer completo `src/` en seis frentes (flujo 1-2, paso 3, `/logotipo`,
cierre, estilos, código muerto + bundle). Cada afirmación cita archivo y línea en los
reportes de la sesión; aquí va la síntesis y el orden de trabajo.

---

## 1. Diagnóstico en números

| Qué | Hoy |
| --- | --- |
| Código de pantalla + lógica | ~60 000 líneas (otras ~80 000 son datos generados) |
| Componentes gigantes | `Paso3Bordado` 3 895 · `AjusteDelBordado` 2 373 · `Paso4Cerrar` 1 694 · `AjustarLogotipo` 1 140 |
| Lo que baja `/` antes de pintar | 1 861 kB (477 kB gzip) en 21 archivos |
| Chunk de entrada | 549 kB — ~580 kB de fuente son Supabase, que solo usa el QR |
| Generaciones vivas del mismo pipeline de logotipo | 4 (`AjustarLogotipo`, `PortalDelLogotipo`, `automatico/*`, y el ya borrado `AsiLlego`) |
| Tamaños de letra escritos a mano | 636 usos, 20 valores, ninguno en la escala de tokens |
| Keyframes | 55, con ~6 familias duplicadas |
| Pruebas de reglas | 76 módulos, 3 722 aserciones, 0 fallos |
| tsc / lint | 0 errores / 0 errores |

**Lo que se limpió en esta sesión** (sin cambio de comportamiento):
`AsiLlego.tsx` (865), `ficha-del-archivo.ts` (158), `OrbeReno.tsx` (130),
`lib/voz/index.ts` (26), el componente `Paso` muerto de `Paso3Bordado`, 5 imports y
una variable sin uso en `Paso3Bordado`/`Paso4Cerrar`, y 10 selectores CSS sin ningún uso
(`.aurora`, `.al-entrar`, `.slide-in-*`, `.slider-pill`, `abre-track`, `btn-hero`,
`.ticket-linea`). ~1 300 líneas menos.

---

## 2. La estructura nueva del flujo: tres escenas

Hoy el flujo es Bienvenida → Paso 1 → Paso 2 → Paso 3 (con 4 bloques y una pantalla
Modelado) → Paso 4 (10 secciones apiladas). La sensación de "formulario largo" viene de
**pantallas de paso** (que solo tienen un botón para seguir) y de **cierre apilado**.

La propuesta son tres escenas continuas donde la prenda es el escenario:

```
 ┌──────────── QUIÉN ────────────┐ ┌──────────── QUÉ ─────────────┐ ┌──────── LISTO ────────┐
 │ una sola caja: nombre / RFC / │→│ la prenda a pantalla completa │→│ ticket vivo a la      │
 │ teléfono. Si existe, se elige;│ │ + tallas + bordado encima,    │ │ derecha, firma y      │
 │ si no, el alta se abre en la  │ │ en el mismo lienzo. El pedido │ │ levantar en una barra │
 │ misma caja, una pregunta a la │ │ se arma a la vista.           │ │ fija abajo.           │
 │ vez.                          │ │                               │ │                       │
 └───────────────────────────────┘ └───────────────────────────────┘ └───────────────────────┘
```

### Movimientos concretos (ninguno toca reglas de negocio)

| # | Movimiento | Dónde | Ahorro |
| - | --- | --- | --- |
| 1 | Quitar la bifurcación "Ya es cliente / Es la primera vez": la búsqueda ya cae al alta cuando no hay coincidencia | `Paso0Bienvenida.tsx:121-135`, `Paso1Cliente.tsx:350-365` | 1 tap y una decisión |
| 2 | Una sola coincidencia = elegida (el propio texto ya lo dice) | `Paso1Cliente.tsx:300-303` | 1 tap |
| 3 | Marcar la primera parte del cuerpo avanza sola; "Listo" solo para una segunda posición | `Paso3Bordado.tsx:1504` | 1 tap |
| 4 | `ResultadoDelLogotipo` se pliega solo; queda "Corregir algo" | `Paso3Bordado.tsx:3149` | 1 tap |
| 5 | La pantalla Modelado se funde como cabecera del cierre (Generar sigue siendo su propio tap) | `Paso3Bordado.tsx:494-630` | 1 tap + 1 pantalla |
| 6 | Barra fija abajo en el cierre: total · "faltan N" (salta al primero) · Levantar | `Paso4Cerrar.tsx:1620-1695` | scroll |
| 7 | Cada bloqueo se dice una vez (hoy se dice dos) | `Paso4Cerrar.tsx:1640-1673` | ruido |
| 8 | La evidencia (captura + hashes) se prepara al dar el consentimiento, no al tocar Firmar | `Paso4Cerrar.tsx:272-468` | la espera "Preparando…" |
| 9 | La animación de la estación no retiene si el pipeline ya terminó | `EstacionDeBordado.tsx:32-34` | ~3 s |
| 10 | "Corregir algo" reutiliza el resultado, no re-corre el pipeline | `AjustarLogotipo.tsx:216-222` | 1 tap + espera |

Camino feliz hoy (cliente conocido, una prenda, logo de catálogo en pecho): ~15 toques.
Con los 10 movimientos: ~10, **con los 6 intocables intactos y visibles**.

### Los 6 intocables — dos discrepancias que hay que decidir, no arreglar a ojo

1. **"Activar bordado" nace activado**: `OPCIONES_INICIALES.incluirLogo: true`
   (`pedido-erp.tsx:205`). `CLAUDE.md` prohíbe preseleccionarlo.
2. **El consentimiento va después de Generar** (`Paso4Cerrar.tsx:1478`), no primero.

Las dos cambian la cadena de evidencia legal: son decisión de UNITAM.

---

## 3. Sistema visual unificado (solo tokens existentes)

| Capa | Hoy | Propuesta |
| --- | --- | --- |
| Fuente de trabajo | Geist (no está en `tokens.css`); Montserrat nunca se carga | **Decidir**: o Geist entra a `tokens.css`, o se carga Montserrat. Autohospedar y precargar. |
| Fuente de marca | Playfair vía `--font-marca`, mezclada con `font-display` (Geist) en títulos | Playfair para títulos de escena, siempre por `font-marca` |
| Escala de tipo | 20 tamaños `text-[Npx]` | 6 pasos de `tokens.css` (10.24 · 12.8 · 16 · 20 · 25 · 31.25) registrados en `@theme` |
| Movimiento | tokens 120/200/320/480 vs `styles.css` 140/240/420/700 | una sola escala, en `tokens.css`; 6 keyframes: fade · rise · pop · reveal · spin · pulse |
| Superficies | escena navy + grano con `mix-blend-mode` + vidrio con `backdrop-filter` + hoja | tres niveles: escena · velo · hoja. Sin capa de grano mezclada (lo más caro en tablet). Sombras solo tintadas de navy. |
| Rampa de color | `--brand-200/400/600` beige en `styles.css:85-87` contradicen la rampa azul de `tokens.css` | una rampa: `--color-brand-*` |
| Colores sueltos | `#fffdf8`, `#fbfcfe`, `#f4f7fc`, sombras negras, clases amber/emerald | a token o `--warning`/`--success` |

---

## 4. Arquitectura del frontend

### 4.1 Partir los gigantes (solo mover, sin cambiar lógica)

`src/components/flujo/paso3/` ← `Paso3Bordado.tsx`:
`Paso3Bordado` (152-326) · `vistas.ts` · `BordadoCompuesto` (374-492) · `Modelado`
(494-630) · `LupaDelBordado` (649-761) · `Editor` (765-1909) · `PrendaEnVivo`
(1911-2161) · `Bloque` (2210-2322) · `lib/camino-automatico.ts` (2358-2688, funciones
puras) · `Logo` (2706-3594) · `TextoBordado` (3625-3897).

`src/components/flujo/cierre/` ← `Paso4Cerrar.tsx`:
`useCobro` + `SeccionCobro` · `useEvidenciaFirma` + `SeccionFirma` ·
`armarEntradaDelPdf` (a lib) · `ComprobanteLevantado` · `DesglosePartidas` ·
`SeccionEntrega` · `SeccionTotales` · `BarraCierre`.

### 4.2 Estado

`PedidoProvider` son ~20 `useState` y un objeto `valor` que se reconstruye en cada render
(`pedido-erp.tsx:642-688`): **cada tecla re-renderiza Header, Armar, la ficha, el paso y
el carrito**, y además serializa el pedido entero a `localStorage`.

1. `useMemo` sobre `valor` y acciones estables (`useCallback`) — cambio mínimo, gran efecto.
2. Guardar el borrador con debounce (~400 ms), no por tecla.
3. Después: separar en dos contextos (datos / acciones) o `useSyncExternalStore` con
   selectores, para que cada pantalla solo escuche lo suyo.

### 4.3 Carga

| Qué | Cómo | Ahorro esperado en `/` |
| --- | --- | --- |
| Paso 3 y Paso 4 | `lazy()` desde `Armar`/`Cerrar`, precargados al tocar la primera prenda | ~430 kB |
| Pipeline de vector | que `AjustarLogotipo` y `PortalDelLogotipo` lo importen dinámico (hoy anulan el `import()` de `logotipo.tsx:141`) | ~300 kB |
| Supabase | importarlo solo desde `relay-logo.ts` por `import()` | ~580 kB fuente del entry |
| `qrcode`, `paquete-arte` | dinámicos al abrir QR / entrega a diseño | ~130 kB |
| Detector ONNX (8.9 MB de modelo + 14 MB de wasm) | precargar solo cuando se elige "foto del cliente", no al abrir la ficha | datos móviles de la tablet |
| Pipeline en hilo principal | mover `pre-analisis` + `mascara` + trazo a un Worker (ya existe el patrón en `detector-logotipo-navegador.ts`) | la animación deja de trabarse |

---

## 5. Backend a nivel internacional

**La realidad hoy (2026-09-27; ver la actualización al inicio):** ningún monto se calcula en el servidor. `confirmar`
(`pedido-erp.tsx:557`) arma el folio en la tablet con `Date.now()` y no manda nada a
ningún lado. `cotizar` (`reno/cotizar.ts:89`) existe y nadie lo llama. `supabase/` solo
tiene `config.toml`. Los `inputValidator` son la identidad `(d) => d`.

Estructura objetivo, en capas:

```
src/server/
  contratos/      esquemas de entrada/salida (un validador por función, versionado)
  dominio/        reglas puras: ya existen en src/lib (calculo, cierre, precios, pago…)
  casos/          levantarPedido, cotizar, publicarLogo — orquestan dominio + datos
  datos/          repositorios (Supabase hoy; el NT mañana) detrás de una interfaz
  plataforma/     errores tipados, request-id, bitácora, límites, idempotencia
supabase/migrations/   pedidos, partidas, pagos, evidencia_firma, bitacora, folios (secuencia)
```

| Brecha | Estándar |
| --- | --- |
| Montos del cliente | `levantarPedido` recibe SKUs, tallas, cantidades y sucursal; **recalcula** precio, IVA (16/8 por sucursal) y total con `cotizar`; rechaza si difiere de lo firmado |
| Validación | un esquema por función, rechazo con código (`ENTRADA_INVALIDA`) |
| Idempotencia | llave por pedido generada al firmar; un doble toque devuelve el mismo folio |
| Folio | secuencia en base de datos, por serie/sucursal |
| Evidencia | hashes de la firma y SHA del PDF persistidos en `evidencia_firma`, no en estado de React |
| Bitácora | tabla append-only: quién, qué, cuándo, request-id |
| Errores | `{ ok:false, codigo, mensaje, requestId }`; nunca culpar al cliente en pantalla por un fallo nuestro |
| Observabilidad | request-id en cada llamada, logs estructurados |
| Autorización | RLS en Supabase; hoy el agente es texto libre |
| Esquema | migraciones versionadas; `types.ts` generado de ellas; borrador de `localStorage` con versión |

---

## 6. Bugs encontrados (no se tocaron: cambian comportamiento)

**P0 — dinero, evidencia, SAT**
1. Se puede levantar el pedido **sin ningún pago** (`pago.ts:253-261` marca `bloquea:false`).
2. A un **cliente registrado no se le puede facturar**: no hay dónde capturar RFC/régimen/uso (`Paso1Cliente.tsx:398-450`).
3. **Cambiar la lista de precios no re-precia** lo que ya está en el pedido (`Paso1Cliente.tsx:670`, `BloqueCliente.tsx:840` usan `setEncabezado` en vez de `cambiarListaGlobal`).
4. El precio de bordado por renglón usa `e.lista`, el subtotal `p.lista` (`Paso4Cerrar.tsx:892`).
5. Partes extra del bordado se **cobran pero no se ven** en la previa que se firma (`Paso3Bordado.tsx:801,900`).
6. El RFC de un cliente demo **se ve en la búsqueda** (`clientes-demo.ts:72-77` → `Paso1Cliente.tsx:329`).
7. Venta de mostrador se convierte en "Con factura" al reabrir (`BloqueCliente.tsx:104`).
8. `setState` durante render en la firma (`Paso4Cerrar.tsx:426-433`).
9. IDs de pago repetibles tras "Quitar" (`Paso4Cerrar.tsx:261`) → quita dos pagos.
10. Folio no único (`pedido-erp.tsx:86`).

**P1**
11. Cambiar de cliente arrastra datos del anterior (`Paso1Cliente.tsx:197-212`).
12. Monto a cobrar se queda viejo si cambia el total (`Paso4Cerrar.tsx:209`).
13. Montos en flotante sin redondeo a centavos (`calculo.ts:395`); `"1.500,50"` se lee 1.5005.
14. Borrador recuperado re-procesa el logotipo y tira el "generado" (`Paso3Bordado.tsx:3118`).
15. La firma se desalinea al girar la tablet (`FirmaCliente.tsx:20-34`).
16. "Listo" del camino automático aparece aunque la confianza sea baja (`logotipo.tsx:161-171`).
17. El celular promete "Subir otra imagen" y la tablet ya dejó de escuchar (`logotipo.tsx:823`).
18. Hidratación distinta servidor/cliente por leer `localStorage` al crear estado (`pedido-erp.tsx:232-236`).
19. Botón "Enviar" sin `onClick` (`Paso4Cerrar.tsx:713`).

---

## 7. Orden de trabajo propuesto

| Fase | Qué | Riesgo |
| --- | --- | --- |
| 0 ✅ | Lectura profunda + limpieza de código muerto | nulo |
| 1 | P0 de dinero y SAT (bugs 1-10) con pruebas en `evals/datos` | medio — cambia comportamiento a propósito |
| 2 | Rendimiento: `useMemo` del provider, debounce del borrador, `lazy()` y dinámicos | bajo |
| 3 | Partir los gigantes (mover sin cambiar) | bajo con e2e verde |
| 4 | Sistema visual unificado (tokens, tipo, movimiento, superficies) | bajo — solo estilo |
| 5 | Tres escenas + los 10 movimientos de la §2 | medio — e2e cambia |
| 6 | Backend: `levantarPedido` en servidor, migraciones, bitácora | alto — necesita Supabase configurado |

---

## 8. Cómo leer este código para depurar

- **¿Dónde vive el estado del pedido?** `src/lib/pedido-erp.tsx` → `usePedido()`. Todo
  lo que la pantalla muestra sale de ahí; si un número está mal en pantalla, empieza por
  la acción que lo escribe (`setEncabezado`, `actualizarRenglon`, `setEleccion`…).
- **¿Dónde se calcula el dinero?** `src/lib/calculo.ts` (renglón por renglón) y
  `src/lib/cierre.ts` (qué bloquea el levantar). Precio por talla: `precios.ts`.
- **¿Qué pantalla es cuál?** `routes/index.tsx` → momento `Armar` (pasos 1-3) o
  `Cerrar` (paso 4). `/logotipo` es otra ruta con su propio armazón.
- **Patrón que genera bugs aquí:** el mismo dato calculado en dos sitios. Antes de
  corregir un número, `grep` del nombre del cálculo en todo `src/`.
- **Red de seguridad:** `npm run datos:probar:todo` (reglas) y `npx playwright test` (pantallas).
