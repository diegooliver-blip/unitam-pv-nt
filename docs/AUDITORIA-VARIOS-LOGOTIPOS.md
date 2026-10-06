# Auditoría: varios logotipos desde el celular y «Personalizar todo»

Pedido de Diego (2026-10-06): subir VARIAS imágenes desde el celular del cliente y, con un solo
botón, personalizar todos los logotipos en las prendas seleccionadas, asignando cada logo ya
trabajado en las posiciones que el cliente indique, sin romper el proceso. Auditoría de solo
lectura del repositorio, 2026-10-06.

## Resumen ejecutivo

1. Hoy el relevo guarda **una sola imagen por sesión**. Si el cliente sube una segunda antes de
   que la tablet recoja la primera, **la reemplaza**. Si la sube después, **nadie la recoge** y
   vence a los 10 minutos, pero el celular le dice «Listo, tu logo ya llegó a la tablet»: falso.
2. El modelo del pedido **ya admite varios artes distintos** por prenda, talla y posición.
   Digitalización, PDF, ficha, alta al NT y plan JSON ya los agrupan por arte. Falta la entrada de
   varias imágenes, procesarlas en tanda y repartirlas en un solo paso.
3. Dos riesgos ocultos que el cambio agrandaría:
   - El borrador copia el PNG completo del arte en cada posición, talla y prenda. Puede rebasar la
     cuota de localStorage y entonces queda guardado **en silencio el borrador viejo**.
   - Al abrir el estudio de otra prenda se puede **volver a procesar** un arte ya trabajado: cambia
     el PNG y su huella y duplicaría la digitalización.
4. Plan en 6 fases, cada una publicable sola sin romper lo existente: F1 cola en el servidor
   (compatible con una imagen) · F2 el celular sube varias · F3 bandeja de logotipos en la tablet
   con el mismo pipeline · F4 el borrador guarda cada arte una vez · F5 «Personalizar todo» (función
   pura + matriz logo × posición × prendas) · F6 carrito, cierre, PDF y plan al NT.
5. Los 6 toques no cambian. «Personalizar todo» equivale a «elegir logo» en tanda: **nunca** marca
   `generado: true`, siempre tira la firma y exige que el bordado ya esté activado.

## 1. El camino actual de la subida por QR

### 1.1 Celular: `src/routes/subir.$sesion.tsx`
- El `<input type="file">` **no tiene `multiple`** (línea 244).
- `manejar(file)`: `prepararParaElRelevo` deja la imagen a 2 400 px bajo `MAX_BYTES_DEL_RELEVO`
  (~2.86 MiB) y llama `publicarLogo({ sesion, dataUrl, nombre })`.
- Con `ok` muestra «Listo, tu logo ya llegó a la tablet» (164-166) y «Subir otra imagen» (187).

### 1.2 Servidor: `src/lib/relay-logo.ts`
- Almacén: Supabase (`relevo_logo`, llave `sesion`, upsert) → Vercel Blob privado
  (`relevo/<sesion>.json`, `allowOverwrite`) → `Map`.
- `recoger` lee **y borra**. TTL 10 min. `consultarLogo` devuelve **una** imagen.
- Topes: data URL de 4 000 000 caracteres (función de Vercel ≤ 4.5 MB). PNG/WEBP/JPEG.
- Límites por IP (`src/server/plataforma/limites.ts`): `publicarLogo` 20/min, `consultarLogo` 600/min.

### 1.3 Tablet: dos lugares que reciben
- Pedido (Paso 3): `src/components/flujo/paso3/Logo.tsx:1094-1110` monta `LlegaDelCelular enLinea`;
  sondeo secuencial cada 800 ms; al recibir se detiene y llama `trabajarLaFoto(dataUrl, "celular")`.
- `/logotipo`: `DesdeElCelular` usa `setInterval` de 1 500 ms **sin esperar la respuesta anterior**.

### 1.4 Qué pasa hoy si el cliente sube 2 imágenes seguidas

| Momento de la 2.ª subida | Resultado |
|---|---|
| Antes de que la tablet recoja la 1.ª | La **pisa** en los tres almacenes: llega solo la 2.ª |
| Después de que la tablet recogió | **Se pierde**; vence a los 10 min; el celular dice «ya llegó»: falso |
| Varias a la vez desde la galería | Imposible: el input no tiene `multiple` |

Defecto menor: en `/logotipo`, el `setInterval` sin espera más leer-y-borrar permite que dos
consultas simultáneas entreguen la misma imagen dos veces.

## 2. Pipeline y arte en el pedido

- Entrada única: `prepararElArte(src, posicionClave, onEtapa)` en
  `src/components/flujo/paso3/camino-automatico.ts:75`. La posición solo sirve para medir; el arte
  limpio no depende de ella: se procesa una vez y se mide después con `medidaAlMaximo` (:150).
  Ya es asíncrona sin React: **reutilizable en tanda**, **en serie** (un solo worker del detector).
- En `Eleccion` (`src/lib/calculo.ts:95-144`): `logo = "ARTE-CLIENTE"` (marcador igual para todos),
  `logoNombre` = **PNG completo como data URL**, `arteDelCliente = true`, `arte: ArteAjustado`,
  `fondo`, `mapaHilos`. El bordado vive por renglón de talla.
- Identidad del arte: tres llaves salen del texto de la data URL — digitalización
  (`src/lib/digitalizacion.ts:156`), ficha/PDF (`claveDeArte`, `ficha-del-pedido.ts:304`), servidor
  y NT (`pedido-solicitud.ts:53`, `pedido-nt/armar.ts:38`). **El mismo logotipo tiene que ser
  exactamente la misma cadena** en todas partes.
- Borrador (`src/lib/borrador.ts`): `logoNombre` se guarda una vez por posición × talla × partida;
  el error de cuota se atrapa en silencio y queda la versión anterior (desactualizada).

## 3. Estudio, «bordar en todas» y reutilización

- Dentro de una prenda: `Editor.tsx`, `mismoLogo` (351-386) con `copiaDelBordado`
  (`posiciones-del-bordado.ts:103`), pura y reutilizable.
- Entre prendas: `replicarBordado` (`bordado-para-todas.ts:204`) copia **un solo diseño** (el de la
  primera partida con bordado). No existe «logo A en el pecho y logo B en la espalda»: es justo lo
  que pide Diego.
- Inconsistencia (se reporta, no se toca): el encabezado de `bordado-para-todas.ts` (46-51) y
  `SeleccionBordado.tsx:162` dicen que las copias en otra familia nacen sin «generado»; el código
  (línea 288) hereda en todas.
- Riesgo de volver a procesar: `Logo.tsx:577-581` corre `trabajarLaFoto(arteSrc)` si el arte no
  está en `saludados`, que vive por prenda (`Paso3Bordado.tsx:143`, `key={partida.id}`).
- Reutilizable: `copiaDelBordado`, `posicionEnLaTalla`, `medidaAlMaximo`, `arteAjustadoDe`,
  `fondoPorOmision`, `eleccionPorOmision`, `quitarArteDelPedido`, `respaldar`/`deshacer`,
  `cargosDeDigitalizacion`.

## 4. Restricciones del ERP

| Regla | Fuente | Para «Personalizar todo» |
|---|---|---|
| Una posición no se repite en la partida | `PedidoItem.cs:1019-1031`; `yaOcupada` | Una celda (prenda, posición) = a lo más un logo; dos piden la misma → conflicto, no se aplica |
| Posiciones por tipo de prenda | `UscPedidosEdit.cs:2415,2469-2489`; `posicionesQueNoCaben` | Fuera de catálogo → aviso «la confirma Bordados», nunca otra posición |
| Sublíneas 05 y 09 fuera del bordado | `spu_RegionesPrendaPosic_Sel` | Solo posiciones de bordado |
| Medida máxima por posición × talla × prenda × giro | `posiciones-y-aros.md` | Se calcula por partida y talla |
| Aro 0 o mayor → el ERP borra el contorno | `reglas-del-erp.md:176` | Se conserva el aro del pipeline |
| Máximo 12 hilos por logo | `src/lib/limites-logo.ts:21` | Ya lo valida el pipeline |
| Una digitalización por clave de logo distinta (técnica y tamaño cuentan) | `spu_Pedidos_Ins_Upd.sql:437`; `digitalizacion.md` | El mismo arte en dos tamaños cobra 2; se muestra antes de aplicar |
| Cada arte nuevo es una alta con su `descripcion` | `03-dimensiones-y-clave.md:269-276` | Sin valor por omisión |
| Estilo solo dentro de la misma Clasificación | `PedidoItemPersonalizacion.cs:32-37` | Agrupa por familia y avisa al cruzar |

## 5. Plan por fases

- **F0 · Medir y blindar.** Peso de `listo.png` y del borrador con N × P × T; e2e del riesgo de
  reprocesar (`test.fail` hasta F3).
- **F1 · Relevo con cola por sesión.** Un objeto por imagen (`relevo/<sesion>/<id>.json`); `id` del
  celular (`[A-Za-z0-9_-]{8,40}`), reintento seguro; sin `id` → `legacy` (comportamiento de hoy);
  tope 8 por sesión; `consultarLogo` sigue devolviendo **una** imagen (la más vieja) más `id` y
  `pendientes`. Nuevo `src/lib/relevo-cola.ts` puro; migración de Supabase `(sesion,id)`.
- **F2 · El celular sube varias.** `<input multiple>`, procesado en serie con `id` por archivo,
  lista con estado y «Reintentar»; el título pasa a «Enviamos N logotipos». Con un archivo, todo igual.
- **F3 · Bandeja en la tablet.** `src/lib/bandeja-de-logotipos.ts` (en memoria), proveedor dentro de
  `PedidoProvider`, trabajador en serie que llama `prepararElArte`; `LlegaDelCelular` con `varios`;
  `Logo.tsx` no reprocesa artes ya trabajados (`artes-trabajados`); `DeDondeSale` ofrece «De los
  logotipos del cliente (N)» (toque 3 de siempre).
- **F4 · Borrador v3 (antes de F5).** Los artes se guardan una vez en una tabla `artes` con
  referencia `@arte:<n>` y se restauran a la misma cadena exacta; si no cabe, se borra la llave
  vieja en vez de dejar un borrador viejo.
- **F5 · «Personalizar todo».** `src/lib/personalizar-todo.ts`:
  `planDePersonalizacion(partidas, bandeja, asignaciones, { pisar })` → partidas, celdas
  (aplicado / conflicto / ya-tiene-otro / sin-catalogo / no-cabe-en-talla) y digitalizaciones.
  `generado: false` siempre; solo partidas con bordado activado; misma referencia de `logoNombre`.
  Acción `aplicarPersonalizacion` con respaldo y firma caída. Pantalla `PersonalizarTodo.tsx` con
  chips de posición y prendas por familia, vista previa en vivo y «Deshacer».
- **F6 · Carrito, cierre, PDF, NT.** Ya agrupan por arte. Solo falta una etiqueta de pantalla
  «Arte del cliente 1/2/3 (archivo)», sin tocar `descripcion`.

## 6. Pruebas
Evals nuevas: `reglas-relevo-cola.ts`, `reglas-personalizar-todo.ts` (sin «generado», conflictos,
no pisa, avisos, misma cadena, digitalizaciones exactas, prendas sin bordado intactas, quitar un
arte, idempotencia), `reglas-borrador-artes.ts`. E2E nuevos: `relevo-varias-imagenes`,
`personalizar-todo`, `arte-no-se-reprocesa`. Regresión: `v36-qr-relevo`, `recepcion-logo`,
`aplicar-a-todas-las-familias`, `quitar-arte-de-todo-el-pedido`, `v36-firma-*`, `borrador`,
`envio-al-nt`.

## 7. Riesgos y qué no tocar
Riesgos: huella del arte (no recodificar nunca un PNG asignado), cuota del borrador (F4 antes de
F5), memoria de la tablet (serie, tope 8), respuesta ≤ 4.5 MB (una imagen por consulta), despliegue
desfasado (`legacy`), límite por IP, cadena legal (nunca `generado`), nombres ambiguos.
No se toca: todo `docs/DEFINIDO-POR-DIEGO.md`, los 6 toques, `replicarBordado`,
`aplicarBordadoATodas`, `InterruptorTodasLasFamilias`, el motor de digitalización, el pipeline y los
nombres exportados del relevo.

Para que Diego decida: (1) si las copias de «aplicar a todas» en otra familia heredan el «generado»;
(2) ocultar el interruptor del cierre cuando haya más de un arte del cliente (comparte el marcador
`ARTE-CLIENTE`); (3) tope de imágenes por sesión (propuesta: 8).
