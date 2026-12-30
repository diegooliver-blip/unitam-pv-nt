# Definido por Diego — BLOQUEADO

Todo lo que está en esta lista lo decidió Diego. **Ningún agente lo cambia, lo "mejora",
lo compacta ni lo revierte por su cuenta.** Sólo se modifica cuando Diego lo pide
explícitamente, y en ese caso se actualiza esta lista en el mismo commit.

Si una auditoría o un agente ve una mejora sobre algo de esta lista, la **propone en su
reporte** y no la aplica.

Formato: fecha · qué quedó definido · dónde vive (commit de referencia).

## Carrito y hoja de prenda

- 2026-10-05 · El carrito es editable en todo momento y muestra **todos** sus contadores
  (piezas, bordados, digitalizaciones, SuperFast, total). El desglose de costos por prenda
  va **sólo en el cierre**. (`35f2b2f`)
- 2026-10-05 · Hoja de prenda tal como quedó en `1a96035`: descripción, «Curva» visible,
  botón «Bordar» (antes «Personalizar»), familias en tarjetas. Aceptado por Diego el
  2026-10-05. *Los «chips de existencias» se quitaron a pedido suyo el 2026-10-06 (abajo).*
- 2026-10-06 · **Tallas limpias y avisos de existencia.** En la hoja de prenda y el
  selector de tallas no se ven el precio del ERP, «En almacén», conteos ni tabla de
  existencias: sólo la talla, el precio de la lista del cliente y el campo de cantidad.
  La existencia (tienda + almacén + traspasos) manda avisos (`estado-de-talla.ts` R12):
  - cantidad mayor que la existencia → «Sólo hay N en existencia; lo demás se trabaja
    sobre pedido» (avisa, no bloquea; la descontinuada sigue topada a lo que hay);
  - existencia de 1 a 10 → «Quedan N en stock» en rojo bajo la talla (umbral 10);
  - existencia 0 en una vigente → la talla se ve apagada pero se elige; avisa «se trabaja
    sólo como cotización», el renglón lo dice en carrito y cierre, y el cierre la guarda
    como cotización en vez de levantarla;
  - mayoreo por cantidad: **PENDIENTE de Diego** — el ERP no tiene regla de piezas (el
    mayoreo es por monto: `fncClasifCli`, ≥ 35 000 prioridad 19); `CANTIDAD_MAYOREO = null`.
  - sin ERP no se muestra nada de esto y nada se bloquea.

## Cierre y cobro

- 2026-10-05 · Cobro y Levantar en **una sola pantalla**; «Editar» regresa al carrito;
  total, IVA y lista se muestran una sola vez. (`ce7ecdb`, aceptado por Diego el 2026-10-05)
- 2026-10-06 · **«¿Así va tu pedido?»** (reemplaza el «Pedido en sólo lectura» del 5-oct):
  - cada prenda trae **desplegadas sus opciones de edición** como en el carrito (tallas y
    piezas, Agregar talla, modelo, lista, Lleva/Sin bordado, Cortar manga, quitar), con su
    nota de cobro debajo; tarjetas más grandes;
  - las prendas corren con el **scroll normal de la pantalla**, sin scroll propio;
  - el **único scroll independiente** es el panel del total, que se queda a la vista,
    desplaza con la rueda del mouse y no arrastra la página; el bloque TOTAL queda fijo
    arriba del panel y la palabra «TOTAL» se ve completa;
  - «Sí, así va» vive en la columna del total, visible desde el primer momento.
- 2026-10-05 · Nota de cobro formal por prenda, con bordados desglosados y la
  digitalización como cargo único. (`c44b722`)
- 2026-10-05 · El cierre no exige partida de flete ni autorización de sucursal; botón
  «Simular envío al punto de venta» en el panel de costos. (`d992d98`)
- 2026-10-05 · «Editar» del pedido nunca queda bajo el panel de costos. (`ffc6395`)

## Estudio de bordado (/logotipo)

- ~~2026-10-05 · El estudio va en sub-pasos: Dónde va → Logotipo → Tamaño en la prenda →
  Revisar y generar. (`af102ae`)~~ **Sustituida el 2026-10-15** por «Estudio: Logotipo → Dónde
  va → Tamaño → Revisar y confirmar» (al final de esta lista).
- 2026-10-05 · El cuello va en el pico de la hoja exterior, a escala real y con su
  inclinación; el encuadre del pico depende de la clase de prenda (polo sobre su hoja, no en
  la tapeta). (`af102ae`, `5c218ec`)
- 2026-10-05 · El renglón del logotipo (hilos, digitalización, fondo) sigue visible en
  «Tamaño en la prenda». (`c0b5581`)
- 2026-10-05 · Tira del proceso con miniaturas reales (recibida, recortada, sin fondo, así
  queda, así viaja al NT); «Qué hizo el sistema» va **cerrado por defecto desde el
  2026-10-07** (orden de Diego; antes desplegado al llegar el logo); la miniatura
  «Así se envía al NT» es el mismo PNG que viaja al alta. (`54585da`, `ba8c298`)
- 2026-10-07 · **El cliente elige la imagen que viaja al NT.** «Así lo dejamos» y «Así se va
  a bordar» llevan un circulito en la esquina superior; tocar la imagen lo activa con
  animación (se llena con palomita y anillo, la otra se atenúa). La elegida es la que se
  manda al NT; por defecto, «Así lo dejamos» (lo que viajaba antes). Vale igual en
  /logotipo y en el **paso 3 del pedido**; la elegida es también la que marcan el **PDF**
  («SE ENVÍA AL NT») y el **plan JSON**, y de la que sale el JPG del alta (una sola
  fuente: `arteAlNtDe`). Cambiarla después de generar pide generar y firmar otra vez.
- 2026-10-05 · «Siguiente» suelta el resultado del logo. (`ffc6395`)

## Logotipo (producto)

- 2026-10-04 · El producto es el **recorte limpio**, no el vector. El vector sólo como
  borrador opcional y sólo si pasa la prueba de fidelidad; nunca se presenta un vector
  «revisar» como listo.
- 2026-10-05 · Proceso del ajuste: recibir imagen → analizar → identificar logotipo →
  recortarlo → editar (centrar, resolución, brillo, quitar fondo) → recortar bordes →
  entregar la imagen final, cumpliendo el contrato de formato del NT
  (`conocimiento/negocio/contrato-logotipo-nt.md`, `conocimiento/logotipo/07-formato-del-arte.md`).

## Subida desde el celular (QR)

- 2026-10-05 · La subida por QR **no muestra avisos de Supabase** ni de «almacén no
  compartido» a la colaboradora ni al cliente.
- 2026-11-06 · **¿La limpiamos o así?** El celular pregunta por cada imagen «Que UNITAM la limpie y
  recorte» (`automatico`) o «Usarla así, como la subí» (`tal-cual`), sin opción marcada; con varias,
  una por una. La respuesta viaja con la imagen por el relevo (`tratamiento`); sin respuesta o
  ilegible = `automatico`. En la tablet la marca sigue a la imagen en la cola del pedido. Con
  `tal-cual`, «¿Así está bien?» avisa «El cliente pidió usarla tal cual» con «Limpiarla y recortarla
  de todos modos» (sólo quita la marca). El estudio corre igual (de él salen la medida y el
  contorno) y al terminar se aplica una vez «Usar la imagen del cliente»; si sale «volver a tomar»
  no se fuerza nada. En /logotipo, «Así lo dejamos» queda en la imagen del cliente. Con
  `automatico`, el flujo de siempre (incluido «Marca tu logotipo»).

## Quién atiende

- 2026-10-06 · **Quién atiende es SIEMPRE JBARRIOS.** Fijo en `src/lib/erp/hardcodes.ts`
  (`AGENTE_FIJO`) y forzado en `src/lib/pedido-erp.tsx`: no se elige ni se escribe; el campo
  en «Más opciones» es de sólo lectura y la tablet ignora lo que tuviera guardado. Va como
  agente en el plan al NT; desde el 2026-10-06 el usuario que captura es PRUEBAS (ver abajo).

## Control de tiempos y perfil del piloto

- 2026-10-06 · **Cronómetro del pedido** en el pie, lado derecho, junto a «Atiende
  JBARRIOS» (`AtencionDeLaTablet.tsx`, `RelojDelPedido`): mm:ss / h:mm:ss. Arranca con el
  primer dato del pedido (primera prenda o cliente capturado), se detiene al levantar, se
  borra con «Siguiente cliente» y sobrevive a recargar (sessionStorage). Herramienta de
  control interna previa al lanzamiento.
- 2026-10-06 · **Registro de tiempos SIEMPRE que se levanta un pedido**
  (`src/server/pedidos/tiempos.ts`): {folio, inicio, fin, duracionSegundos, piezas,
  partidas, sucursal, agente, usuario, origen «levantado»|«simulado»}, sin datos personales.
  El inicio lo manda la tablet; el fin lo sella el servidor. Un JSON privado por pedido en
  Vercel Blob bajo `tiempos/`, más una línea `[tiempos]` en la bitácora del servidor. Si
  Blob falla, el pedido se levanta igual. Lectura: `listarTiemposDePedidos`
  (`panel-tiempos.ts`), protegida con `PANEL_INTERNO_CLAVE`.
- 2026-10-06 · **Todo se hace desde el perfil de PRUEBAS, consultando existencias en
  NORTE.** `hardcodes.ts`: `USUARIO_DEL_ERP = "PRUEBAS"` (`@pCve_Usuario`, `qgenera` del plan
  al NT), `AGENTE_FIJO = "JBARRIOS"` sigue como agente (`@pAgente`, `agente`),
  `SUCURSAL_DE_CONSULTA = "NORTE"` para toda consulta de existencias y precios del bridge.

## Plan al NT, SuperFast y estudio de bordado (2026-10-06)

- 2026-10-06 · **«Simular envío al punto de venta» muestra SIEMPRE JSON** (así lo pide el NT):
  todas las variables de cada SP con su valor, PENDIENTE como texto, con «Copiar JSON»
  (`src/lib/erp/plan-json.ts`, `PlanAlPuntoDeVenta.tsx`; eval `reglas-plan-json`).
- 2026-10-22 · **El JSON copiado explica cada proceso, sin cambiar su estructura.** Cada objeto
  que es un proceso (raíz, `envio`, `envio.json`, cada transacción) lleva `_explicacion` como
  primera llave: qué es, a qué tabla del NT va, el proceso en orden y qué significa cada campo.
  Es sólo para leer: el SP lee rutas fijas y `sinExplicaciones` la quita al enviar
  (`src/lib/erp/explicacion-del-plan.ts`; eval `reglas-plan-json` exige texto para cada campo).
- 2026-10-06 · **SuperFast: sólo marcarlo.** Una partida marcada basta para que el pedido viaje
  con `@pSuperFast='S'` (`marca-super-fast.ts`); el contador del carrito dice Sí/No y el PDF
  lleva el renglón, sin monto ni plazo propio.
- 2026-10-06 · **El logotipo del cuello sube 1.5 cm** (`SUBIDA_DEL_CUELLO_CM`,
  `mapa-de-posiciones.ts`): polo y 10.2 %, camisa/blusa y 17.2 %. Pantalla y PDF leen la misma
  coordenada.
- 2026-10-06 · **Guías en la prenda, siempre visibles y minimalistas**
  (`paso3/GuiasDeLaPrenda.tsx`): línea central y línea de pecho con marcas cada 1 cm (largas
  cada 5 cm), sub-líneas punteadas cada 5 cm, navy de los tokens a baja opacidad; bajo los
  logos, sin toque, fuera del PDF y del arte al NT.

## 2026-10-06 · Hacia el NT

- **Existencias y precios se consultan en NORTE** (`SUCURSAL_DE_CONSULTA`). **Todo lo que se
  ESCRIBE en el NT va a la cuenta PRUEBAS** (`SUCURSAL_DEL_ENVIO`, `hardcodes.ts`): «PRUEBAS es
  la cuenta donde estaremos viendo que realmente se manda el OUTPUT de esta plataforma hacia el
  punto de venta». `cve_sucursal` del alta y de sus hilos, `Sucursal` del formulario de la
  imagen y `@pCve_Sucursal` del pedido (partidas, pvPedKitLog, nombres, observaciones,
  digitalizaciones). Nunca la sucursal de la tablet.
- **qgenera = agente JBARRIOS.** `@pCve_Usuario`, `qgenera` del alta, `Usuario` del xmlContorno
  y `@pAgente`/`agente` son JBARRIOS (`USUARIO_DEL_ERP = AGENTE_FIJO`). Ya no salen del usuario
  de la sesión ni del agente tecleado.
- **facturado y monto_apartado: no se tocan.**
- **codigo_digit lo calcula el SP** (`Spu_SolLogInsertaNvoLog`: `pvcatborimp_codigo` por
  tipologotipo + tamano). Antes de mandar, el par (`@tipologo`, `@tamano` texto exacto) tiene
  que existir en `datos-reales/derivados/pvcatborimp-codigo.json` (SELECT de solo lectura,
  2026-10-06; `codigo-digit.ts`); si no, el alta sale PENDIENTE con motivo y no se manda.
- **IVA 16 % fijo para todas las sucursales** (`IVA_FIJO`), en el cálculo y en lo que se manda.
- **Un solo plan.** El JSON de «Simular envío al punto de venta» (`plan-json.ts`,
  `planDelEnvio`) se arma con los mismos armadores del envío real (`armarAltaDelLogotipo`,
  `solicitudSinFirma` → `calcularPedido` → `armarPedidoNT`). `transacciones-del-pedido.ts` se
  retiró. Lo que el JSON muestra es lo que se manda; sin `nombre_cliente` ni `cve_logotipo`
  (OUTPUT) como entrada.
- **«Extrae todo lo que puedas de cada punto».** Con los catálogos de la base viva
  (`datos-reales/derivados/erp-*.json`, módulos en `src/lib/erp/`): el servidor guarda el precio
  de cada bordado por renglón (`calculado.renglones[].bordados`, igual a IV00108) y de ahí salen
  CostoLogo (0 con IncluirCostoLogo='N'), PrecioUnitario/Importe/Clasificacion de pvPedKitLog y
  pPesoCalculado (Entrega Local: Σ kg × almacén, `PedidoItem.cs:396`). pMangaCorta = 'S' si
  cualquier renglón lleva corte. Siguen PENDIENTE con motivo: pCve_Entrega (sin omisión en el NT,
  candidato «01», lo decide Diego), pDigitalizaciones (falta la partida DIGIT% en pPartidas),
  cve_tipotela/art (elección humana, candidatos) y xmlPosiciones (falta modelo → Id_TipoPrenda).
## 2026-10-06 · Textos bordados

- 2026-10-06 · **Textos bordados con todas las reglas del ERP y su catálogo de letras.** Tres
  renglones = `nombre`/`depto`/`texto3` de `pvpednombre`, cada uno con su color (`cve_color` de
  `pvcatcolor`, traducido desde la IRIS) y su tipo de letra (`cve_letra`). Catálogo descargado de
  la base viva (sólo SELECT): `datos-reales/derivados/erp-catalogo-letras.json` (35 letras, 22
  activas, 16 para prenda; 1 474 caracteres; 121 filas de detalle), validado en
  `datos:validar`. Reglas citadas en `src/lib/erp/textos-bordados.ts` (eval
  `reglas-textos-bordados`): 50 caracteres por renglón (bloquea), letra y color obligatorios por
  renglón, caracteres sólo del catálogo de la letra, sólo inicial mayúscula en cursiva/especial/
  script (`dbo.InitCap`), ancho del ERP contra la posición, longitud de la letra como aviso (en
  el ERP el bloqueo está comentado), «MANGA CORTA» y `pNombres` en `armar.ts` con PENDIENTE
  honesto. El cobro LG006A/LG007A no cambió. `cve_sucursal`, `serie`, `folio`, `num_part` y
  `Disena` los pone el SP.
## 2026-10-06 · Entrega a domicilio

- 2026-10-06 · **En «Cobro y levantar» se elige otra vez TIENDA / DOMICILIO**
  (`cierre/SeccionEntrega.tsx`, montada en `Paso4Cerrar.tsx`), **sin fecha**: la fecha la
  sigue acordando el NT (bf2b9a5). Con domicilio se capturan las columnas verdes de
  `pvpedobserv` (CP, calle, 2ª línea, núm. ext./int., ciudad, colonia, estado, teléfono,
  celular, atención a), precargadas con el domicilio del cliente y validadas en vivo; cada
  dato que falta aparece en la lista del botón final (`cierre.ts`).
- 2026-10-06 · **Reglas en `src/lib/erp/entrega-domicilio.ts`** (eval
  `reglas-entrega-domicilio`): obligatorios y largos del ERP (UscComentariosEdit.cs:302-395,
  parámetros de `spu_Pedidos_Ins_Upd`), estados del ERP, CP contra `pvuCodigosPostales`
  (`datos-reales/derivados/codigos-postales-erp.json`), `dir_entrega` con el formato de
  `PedidoDireccion.ToString()`.
- 2026-10-06 · **Plan al NT**: paquetería **siempre 3 (Entrega Local)**, flete 0,
  `@pSucursalEnvia = "PRUEBAS"` fija; en tienda los campos de domicilio van vacíos.
## 2026-10-06 · Logotipos por prenda y recodificación

- 2026-10-06 · **En «¿Así va tu pedido?» cada bordado con logotipo trae una ×**
  (`cierre/LogotiposPorPrenda.tsx`, agregado bajo las opciones desplegadas de la prenda; no
  se quitó nada). Abre un selector con dos pestañas: «Logotipos del cliente» y «Buscar en
  todos los digitalizados». El elegido se aplica a la posición y a las prendas × posiciones
  que se marquen; una celda = un logotipo (se reemplaza, no se agregan posiciones fuera del
  catálogo de la prenda); nunca marca `generado: true` y la firma cae.
- 2026-10-06 · **Logotipo de otra sucursal = recodificación** (`src/lib/erp/recodificacion.ts`,
  eval `reglas-recodificacion`). «Otra sucursal» = `pvcatlogotipos.cve_sucursal` ≠ la que pide
  (`LogosRepository.cs:355-363`). Aviso «sí se puede usar, pero es de la sucursal X: hay que
  recodificarlo», con «Recodificar y usar» / «Cancelar». La elección lleva
  `recodificar: {deSucursal, cveLogo}`; el cargo aparece en carrito, cierre, hoja impresa, PDF y
  en el plan JSON (`Spu_SolLogGeneraRecodificacion`, `MismaTienda=0`, `@Sucursal=PRUEBAS`).
- **Sucursal del pedido para esta regla: `SUCURSAL_DEL_ENVIO` (PRUEBAS)**, porque la
  recodificación es escritura y nace en la sucursal que pide. El índice de logotipos es el de
  NORTE: en el piloto todo logotipo elegido en este selector pide recodificar.
- **El cargo NO tiene SKU ni precio en el ERP** (no hay artículo de recodificación; el SP la
  deja `cobrar_digit=''` o `cobrado='S'`, `Spu_SolLogGeneraRecodificacionv2.sql:142-172`). Va
  PENDIENTE con `<MarcaDemo>` y no suma al total hasta que Diego defina SKU y monto.

## 2026-10-06 · Historial de compras y Comprar otra vez

- 2026-10-06 · **En «¿Qué prendas lleva …?» (`Paso2Prendas.tsx`), sólo con cliente
  registrado y ERP conectado**, el bloque «Compras anteriores» (`ComprasAnteriores.tsx`)
  enseña las últimas 5 compras (fecha, folio, piezas, total, miniaturas) con **un botón
  «Comprar otra vez» por compra** que agrega TODO el pedido al carrito actual
  (`agregarPartidas` en `pedido-erp.tsx`: respaldo para «Deshacer» y tira la firma). Sin ERP
  el bloque no aparece; si el bridge no contesta dice «sin conexión». El resto de la
  pantalla no cambia.
- 2026-10-06 · **SP del NT** (lista blanca, pasan la guarda en vivo): `Spu_Pedidos_Lkp`
  (buscador de Consulta pedido, `BuscadorPedidosRepository.cs:17-20`), `spu_Pedidos_Sel`
  (abrir pedido; llama a `spu_PesoComplemento`) y `spu_pvCatSucursal_Usuario_Lkp` (serie →
  sucursal). Usuario = `USUARIO_DEL_ERP`. Endpoints `/erp/cliente/:clave/pedidos?n=5` y
  `/erp/pedido/:serie/:folio`; sin RFC, dirección ni correos, nunca en snapshot ni en la
  tablet.
- 2026-10-06 · **Reglas de la copia** (`src/lib/comprar-otra-vez.ts`, eval
  `reglas-comprar-otra-vez`): modelo de 13 + talla contra el catálogo; **precio y lista de
  hoy**; logotipo por `logo` (LN…), posición por línea+sublínea+posición, tamaño por
  `cve_logotipo` en la matriz de variantes; textos al logotipo de nombre con letra y color
  por renglón. Lo que no se puede (descontinuado, talla o posición que ya no existe, tamaño
  fuera del catálogo, sin precio) queda como aviso por renglón. **Nunca `generado`**: el
  cliente vuelve a generar y a firmar (6 toques intocables). Los servicios (digitalización,
  flete) no se copian: el pedido de hoy los vuelve a calcular.
- 2026-10-06 · **Fix (Diego: «Se agregaron 0 prendas … CACSML0A2273C ya no está en el
  catálogo (descontinuado)»)**. Estar fuera de las 512 de la plataforma NO es estar
  descontinuado: CACSPMLB5502C (N-106904) está vigente en el ERP. Ahora el modelo fuera del
  catálogo se consulta en el ERP (`/erp/articulo`, fresco) y se aplica la regla del NT por
  talla (`topeDelNt`): **vigente** entra con la descripción del pedido viejo («no está en el
  catálogo de la plataforma; se tomó del ERP»); **descontinuada** sólo hasta tienda + almacén
  + traspasos (`UscSelectorProducto.cs:379-392`, `TallaPropertyDescriptor.cs:88`) — con 0
  «descontinuado en el ERP y sin existencia: el ERP no permite venderlo»
  (`ProductosPedido.cs:177`), parcial «se agregaron N de M por existencia»; ERP sin respuesta
  → no entra y se dice. El aviso se separa en «Para revisar» (entró) y «No se pudo copiar».
- 2026-10-06 · **Precio de servidor de esos artículos** (decisión): el servidor no alcanza el
  bridge, así que se cobra lo que ya calcula `calcular.ts` — `precioOficialDe`, la Lista
  OFICIAL por SKU de 13 **o su prefijo de 10** (CACSPMLB55 está en la Lista OFICIAL: talla 36
  MENUDEO $531.90, igual que el ERP). La tablet copia ESE precio, no el del ERP; si difieren,
  aviso. Si la Lista OFICIAL no cotiza el modelo, el renglón entra en $0 con «precio del ERP
  pendiente de confirmar» y el cierre lo frena («Así saldría regalado»). Nunca un monto del
  cliente. Prueba real: `npx tsx scripts/probar-comprar-otra-vez.ts`.
- 2026-10-07 · **Clasificación de la prenda en el pedido** (orden de Diego: «la clasificación
  de cada prenda debe usarse en el pedido para especificar el tipo de tela sobre la que va el
  bordado»). El resumen de cobro (`NotaDeCobro.tsx`, bajo las tallas) y el PDF (`prendas()`)
  dicen tela, género y modelo del ERP («Tela: ambass 70/30 pol/alg. blanco · Dama · Modelo:
  Línea de oro»), y cada bordado dice «sobre <tela>». Tela única del SKU padre o la que lleva
  el color; si no, «Tela por confirmar» sin elegir. Fuente `erp-tela-por-sku.json`, lógica
  `src/lib/clasificacion-de-prenda.ts`, eval `reglas-clasificacion-de-prenda.ts`.
  `cve_tipotela` del alta NO se llena con esto (es la tela de muestra) y sigue PENDIENTE.
- 2026-10-07 · **Espalda completa en «+posiciones»** (orden de Diego). La fila «Espalda»
  despliega TODAS las regiones de espalda que la prenda tiene en el ERP (las que dicen
  «espalda» y las de la vista de atrás: cuello, espalda alta, espalda baja, inferior…), cada
  una con todas sus sub-posiciones, sin el tope de 5, por Id_TipoPrenda del SKU y con la
  medida de la talla del renglón. Una sub-posición sin medida en la talla **sí se puede
  escoger** (como el NT, `ManualMedidasEditor.cs:2851-2861`) y lleva la nota «sin medida
  del ERP en talla X». Fuente `erp-posiciones-por-prenda.json`; lógica
  `src/lib/erp/posiciones-por-prenda.ts`; eval `reglas-espalda-por-prenda.ts`.
- 2026-10-07 · **Todo hilo de la carta muestra un color** (orden de Diego: «necesito que sí
  muestren un color esos 185; con base en su descripción asígnales un color, nada más deja un
  aviso de que algunos colores pueden variar un poco [...] ya lo verá después en el NT cuando
  se haga la confirmación»). Los 185 hilos pedibles sin RGB en `pvcatcolor` llevan un RGB
  ESTIMADO (Pantone impreso o nombre) marcado `colorEstimado` en `colores-hilo.json`, generado
  por `datos-reales/negocio/estimar-color-hilo.mjs`; la pantalla dice `AVISO_COLOR_ESTIMADO`
  («Algunos colores pueden variar un poco: se confirman en el NT.»). Un RGB real del ERP nunca
  se pisa y un estimado no entra al emparejamiento automático.
- 2026-10-07 · **Sección «Hilos» propia** (orden de Diego). Después de elegir la imagen que
  viaja al NT, «Continuar» abre la sección de hilos (en /logotipo y en el paso 3): imagen con
  gotero (lupa con el color, la zona y el hilo; tocar asigna el hilo activo), «Hilos
  identificados» proyectados por el sistema (miniatura, código, nombre, n/12), quitar,
  agregar y asignar con buscador del catálogo con miniaturas, reglas del ERP en vivo
  (`src/lib/erp/reglas-hilos.ts`: tope 12, sin repetir, mínimo 1 salvo tipos 8 y 3, NON
  WOVEN, DRY). Los hilos ya no se extraen ni se editan en ninguna otra pantalla; la ficha y
  el resumen sólo muestran la paleta final. El alta al NT sale del mismo mapa de hilos.

## 2026-10-07 · Otro logotipo en la misma prenda

- En el sub-paso «Logotipo», con el resumen del arte a la vista: «Agregar otro logotipo»
  (máx. 3 logotipos distintos por prenda, «Logo N de 3»). Pregunta «¿En qué posición va?»
  con las posiciones del catálogo de la prenda, libres primero; una ocupada muestra su logo y
  se reemplaza sólo con un segundo toque (una celda = un logotipo). El logo nuevo pasa por el
  proceso completo (archivo o QR, escáner, elección de imagen, Hilos). Si ya se generó, avisa
  que hay que generar y firmar otra vez. «Logotipos de este pedido» lista cada uno con sus
  posiciones, «Editar» y «Cambiar posición», en cualquier momento. Cada posición guarda su
  propio arte (`Eleccion`): no hay biblioteca aparte. Los 6 taps no cambian.
- **2026-10-07 · Varias imágenes por logotipo (hasta 3).** Desde la selección de la foto se
  suben hasta 3 imágenes (archivo con `multiple` o varias desde el celular); la 4.ª y
  siguientes se avisan: «Sólo se toman 3 imágenes». Cada imagen pasa por EXACTAMENTE el
  mismo proceso (escáner en vivo, recorte, fondo, resultado con «Así lo dejamos» / «Así se
  va a bordar», Hilos, alta al NT) y cada una guarda SU elección, SUS hilos y SU alta
  (`src/lib/trabajos-de-logo.ts`, `MAX_IMAGENES = 3`). El pipeline corre de una en una
  (el detector es único) pero se ven todas: fila de estaciones (en vivo / en fila / listo)
  y, al terminar, pestañas «Logo 1 · 2 · 3». Con una sola imagen todo se ve como antes.

## 2026-10-07 · Tamaño alineado y un solo botón de avanzar

- **«Tamaño en la prenda»: prenda y panel a la misma altura.** La previsualización de la
  prenda arranca en el mismo borde superior que el panel «¿Así está bien el tamaño?» (antes
  206 px más arriba), en tablet horizontal y vertical. `Editor.tsx` mide el panel y fija
  `--tope-prenda`; prueba `e2e/v41-tamano-alineado-y-un-solo-siguiente.spec.ts`.
- *(Texto del botón sustituido el 2026-10-15 · Limpieza del flujo: ahora «Siguiente: dónde va».)* **Un solo botón de avanzar en el sub-paso Logotipo.** Con el resultado del logo a la vista
  sólo está «Listo, seguir» (lleva a Hilos); en Hilos sólo su botón, que dice «Siguiente:
  tamaño en la prenda» y lleva directo al sub-paso Tamaño soltando el resultado (regla
  ffc6395). El «Siguiente: tamaño en la prenda» de la barra se esconde mientras el resultado
  o Hilos están abiertos; vuelve cuando el logo ya está listo. /logotipo no cambia.
- *(Los chips del paso 1 y «Otras listas» se sustituyen el 2026-10-15 · Limpieza del flujo: queda sólo «Listas por elemento»; el precio vivo sigue.)* 2026-10-07 · **Listas por cliente y precio vivo del SQL** (orden de Diego: «todas las listas
  de precios realmente mostradas… extrae todo del SQL»). El paso 1 muestra como chips SÓLO las
  listas que el SQL habilita a ese cliente (`GET /clientes/:clave/listas`: 2, 3, 4 o 5), con la
  preferida marcada, y plegadas «Otras listas» con el motivo de cada una. El servidor cobra con
  el precio VIVO de IV00108 (`/api/v1/precios`, caché 60 s, `src/server/pedidos/precio-vivo.ts`);
  la copia del 2026-09-10 sólo entra si el ERP no contesta, marcada `origenDelPrecio: "copia
  2026-09-10"` y con aviso en el cierre. «No se vende en esa lista» sólo si el ERP lo dice. En
  el paso 2 (orden de Diego 2026-10-07, «no quiero que se muestre ahí el precio del ERP, sólo
  como el precio unitario de ese modelo… sólo 1 vez para todas las tallas»): UNA línea «Precio
  unitario $X» por modelo/lista encima de las tallas, sin la palabra ERP ni «hace N min», con
  «Actualizar precios» discreto al lado (*quitado por Diego el 2026-12-30*). $X es el precio base (el menor de sus tallas); sólo la
  caja de la talla que cuesta distinto lleva «+$N», y si todas cuestan igual ninguna lleva marca.
  Sin ERP, «Precio de la lista del 10-sep» en ámbar. Sigue sin conteos ni tabla en las tallas.
- 2026-10-07 · **Sin login por ahora: JBARRIOS / PRUEBAS, existencias de NORTE; posiciones,
  logotipos del cliente e historial por el servidor; flete fuera** (orden de Diego: «No creo que
  sea necesario integrar el inicio de sesión, quítalo…» y «Esas rutas SÍ pasen por el servidor…
  Flete déjalo fuera por ahora»). Sin `/entrar`, sin botón «Salir», sin cookie de sesión; las
  server fns usan `hardcodes.ts`: usuario `JBARRIOS`, listas y candados con `PRUEBAS`
  (`SUCURSAL_DEL_ENVIO`), existencias, artículo y lo demás con `NORTE` (`SUCURSAL_DE_CONSULTA`),
  en `src/lib/erp/sucursal-de-consulta.ts`. En modo servidor, vistas, tipos de prenda,
  posiciones, posiciones agregadas, tamaño de logo, logotipos del cliente e historial van por
  las server fns de `src/server/erp/alias.ts`. El flete sigue como en 92ec65d: directo a
  `POST /erp/autorizar-flete`, sin server fn ni ruta en `/api/v1`. `AUTH_MODO` sin cambio.
- 2026-10-07 · **Espalda es una sola fila (cuello, alta, baja, inferior viven en su
  +posiciones); apagarla quita todas sus posiciones.** Sin filas «Cuello espalda» ni «Espalda
  baja» en «¿Dónde va?»: toda región de atrás cae en «Espalda» (`filaDeRegion` en
  `src/lib/mapa-de-posiciones.ts`, que también usa `filasDelErp`). Las claves ya guardadas
  resuelven a «Espalda» con la descripción exacta del ERP. Apagar «Espalda» (`desactivar` en
  `Editor.tsx`) quita todas sus claves de atrás, con «Deshacer» si alguna llevaba arte.
- 2026-10-07 · **«Marca tu logotipo» antes del escáner: la imagen sube, se ve completa y
  quien atiende marca el logotipo; sólo eso se procesa** (orden de Diego: «Cuando suba la
  imagen, no quiero que arranque de manera inmediata… con la opción de yo recortar la imagen y
  seleccionar el logotipo, y ya que el sistema sólo haga la edición de la imagen dentro de
  eso»). En `/logotipo` y en el paso 3, cada imagen (archivo o QR; con varias, una por una)
  muestra un recuadro ajustable (tiradores de 44 px, mover, flechas; Shift+flechas cambia el
  tamaño) pre-sugerido con la caja del detector más 15 % de aire; si la persona ya lo tocó, la
  sugerencia no lo mueve. **El recuadro se marca y se guarda; el proceso usa la foto
  completa porque mide mejor**: «Procesar este logotipo» y «Usar toda la imagen» mandan los dos
  la foto completa normalizada al pipeline (salida idéntica a la de antes de esta etapa). El
  laboratorio midió que pasar el recorte como entrada EMPEORA el resultado —útil para bordar
  26.9 % → 19.2 %— y que el recuadro como caja guía tampoco ayuda (bitácora I12 e I13). La caja
  queda en `cajaDelUsuario` (px de la original; trabajo y `arte`) como evidencia y «Volver a
  marcar» reabre la etapa con ella. Al terminar, si la caja que encontró el pipeline se sale
  del recuadro > 3 % por algún lado, el resultado avisa sin bloquear «Tu recuadro corta el
  logotipo; se usó el logotipo completo»; si está en otro lugar (IoU < 0.3), «El sistema
  encontró el logotipo en otro lugar de la foto» con «Volver a marcar» (`avisoDelRecuadro`).
  `src/lib/recorte-manual.ts`, `portal/recorte/MarcaTuLogotipo.tsx`.

- **2026-10-07 · La vía HD del logotipo en la pantalla (`src/lib/logo-hd.ts`).** Diseño recibe
  SIEMPRE la mejor calidad. Tras «Marca tu logotipo» el pipeline corre igual y, en paralelo, la
  cascada HD: servidor `procesarLogotipoHD` → si delega y hay WebGPU real (`requestAdapter`), el
  modelo local → si no, sharp («versión rápida»). Sin WebGPU nunca se corre el modelo local en CPU
  ni se precarga. Avisos exactos: «Optimizando detalles con IA…» / «Usando la versión rápida».
  Compuerta: blanco interno eliminado ≤ 2 % del logotipo e IoU de silueta ≥ 0.90; si pasa, la HD
  ES «Así lo dejamos» (sello «HD ×4 · IA» / «Versión rápida») y viaja al NT, al PDF y al paquete
  de Diseño; si no, se ofrece aparte como «Versión HD (revisar)». `arte.hd` guarda proveedor,
  tipo, tamaño, pasos y compuerta, sin la imagen. Nunca bloquea el resultado.

## 2026-10-08 · Pedido al NT por `Usp_InsPedidoPv`

- **Único destino:** todo el pedido (logotipos nuevos, encabezado, partidas, bordados, textos y entrega) viaja en UN
  JSON a `Usp_InsPedidoPv` (`src/lib/erp/pedido-pv/armar.ts`). El armado para `spu_Pedidos_Ins_Upd` queda como
  referencia marcada «anterior» en el plan (`plan-json.ts`).
- **PRUEBAS en todo:** `cve_sucursal` = PRUEBAS en `general`, `pvpedidos`, `pvpedmod`, `pvPedKitLog`, `pvpednombre`,
  `pvpedobserv`, `pvpeddigit` y las tablas del logotipo.
- **JBARRIOS:** `agente` = `qgenera` = JBARRIOS.
- **`pvpedidos.facturado` = null** (lo llena el ERP al facturar).
- **Sucursal de entrega:** `pvpedobserv.Sucursal` = PRUEBAS fijo.
- **IVA a 4 decimales** en `pvpedidos.iva`; subtotal, total y monto apartado a 2.

- ~~**2026-10-08 · Descripción y tela de muestra del logotipo nuevo en el paso 3.**~~ **Sustituida el 2026-10-15 (tarde)**: el apartado «Logotipos de este pedido» y sus datos del alta salen del estudio; descripción y tela se capturan sólo en el resumen del pedido (paso 5). Lo que sigue es el texto original. En «Logotipos de este pedido», cada arte del cliente lleva «Descripción del logotipo» (prellenada con el nombre del cliente en mayúsculas, ≤ 60, editable; `Eleccion.descripcion`) y «Tela de muestra» con buscador sobre `Spu_SolLogObtineTelaMuestra` del tipo de logotipo. Se sugiere la tela que comparte clave con la de la prenda (viTelasArticulo), luego el artículo de la prenda, luego el mismo tejido; marcada «sugerida — confirma» y sólo viaja confirmada (`arte.telaMuestra` → `EntradaDelAlta.tela`). Sin coincidencia queda vacía. No agrega toques a los 6 intocables. `src/lib/erp/sugerir-tela-de-muestra.ts`, `paso3/DatosDelAltaNt.tsx`.

- **2026-10-08 · Express (pedido Fast) sin cobro hasta que exista artículo en el ERP.** No
  existe como artículo en el ERP y su precio era demo: `cargosDe` (`src/lib/calculo.ts`) lo
  sigue anotando como DATO del pedido para producción, con monto $0 y la leyenda «sin costo por
  ahora» (`SIN_COSTO_POR_AHORA`, `CARGOS_SIN_COBRO`); no entra a subtotal ni total en la tablet,
  el servidor, el cierre, el PDF ni Reno, y el armado al NT ya no genera su pendiente
  `pvpedmod.cargo`. La digitalización SÍ se sigue cobrando. (El recorte de manga estaba aquí;
  desde la entrada siguiente es gratis para siempre, no «por ahora».)

- **2026-10-08 · Tres órdenes de Diego: sin login en el contrato, «pedido Fast» y recorte
  gratis.**
  1. **Sin inicio de sesión** también en `docs/erp/api-v1-contrato.md`: el «login obligatorio»
     se quitó (Diego lo revirtió el 2026-10-07). Agente JBARRIOS en la sucursal PRUEBAS fijos
     (`src/lib/erp/hardcodes.ts`), existencias de NORTE.
  2. **El pedido express se llama «pedido Fast».** Todo texto visible para la colaboradora o el
     cliente dice «pedido Fast»/«Fast» (paso 3 «Pedido Fast · sin costo por ahora», carrito,
     aviso del Super Fast, concepto del cargo en cierre y PDF, Reno y sus guías). Los
     identificadores de código, testids y claves de datos (`Partida.express`,
     `aviso-del-express`, acción `express` de Reno) se quedan igual a propósito, y lo del ERP
     «SuperFast» (`super-fast.ts`, `marca-super-fast.ts`, contador «SuperFast») no cambia. El
     cobro del Fast sigue igual: $0 hasta que exista artículo en el ERP.
  3. **El corte/recorte de manga es gratis, NUNCA lleva costo.** `CARGO_RECORTE_MANGA` = 0 y
     `costoRecorteDe` = 0 fijos (`src/lib/calculo.ts`), el concepto dice «Recorte de manga (N
     pzas) · sin costo» (`SIN_COSTO`), sin «por ahora», sin «hasta que exista artículo» y sin
     `<MarcaDemo>` en el resumen del cierre; `procedencia.ts` lo censa como REAL (orden de
     Diego). Reno (`precios-y-cargos.md`, `objeciones-y-dinero.md`) dice «gratis siempre».

- **2026-10-08 · Los datos del alta del logotipo nuevo se capturan también en el cierre.** La
  descripción sugerida (nombre del cliente en mayúsculas) se GUARDA en `Eleccion.descripcion` de
  todas las tallas en cuanto hay arte del cliente, aunque no se abra el sub-paso «Logotipo»
  (`Editor.tsx`); se puede cambiar y borrarla no la vuelve a llenar. La tela sugerida sigue
  esperando «Confirmar». En el cierre, cada prenda con un logo nuevo pendiente muestra «Datos del
  logotipo nuevo» antes de simular, y en «Simular envío al punto de venta» el bloque «Falta
  capturar» dice «Logo 1: falta la descripción» / «Logo 1: falta elegir la tela de muestra» con
  los MISMOS campos (`DatosDelAltaNt`) para capturarlo ahí; guarda con `setEleccion` en todas las
  tallas y prendas con ese logo y el plan se recalcula. El texto técnico va plegado en «Detalle
  para Sistemas». `cierre/DatosDelAltaEnElCierre.tsx`, `PlanAlPuntoDeVenta.tsx`.

- **2026-10-08 · El estudio sólo ofrece las posiciones del ERP.** Toda lista de «¿Dónde va?»
  (paso 3 `Editor.tsx`/`Logo.tsx`, el selector de `AjustarLogotipo.tsx` y las posiciones que
  RENO ofrece y entiende) sale de las posiciones dadas de alta en el ERP para ESA prenda y ESA
  técnica (`posicionesDelMapa(sku, tecnica)` en `src/lib/mapa-de-posiciones.ts`; en vivo,
  `filasDelErp`). Cada fila —también pecho, espalda y manga— se enciende con la posición REAL
  más usada; la clave corta de `POSICIONES_PREVIA` («98», «NX», «EX», «U4»…) ya no se ofrece
  ni se guarda: lo que ve la colaboradora es lo que viaja al NT. Sin catálogo para la prenda (o
  la técnica): lista vacía y el aviso «Esta prenda no tiene posiciones dadas de alta en el
  ERP». Pedidos guardados antes con clave corta: la traducción por encuadre (600a6e8) queda
  sólo como respaldo y el cierre la marca pendiente de captura «Confirma la posición: …»
  (`posicionCompletaDe`, `pedido-pv/partidas.ts`). Siguen vigentes «Espalda» en una sola fila y
  las posiciones sin medida seleccionables. Evals `reglas-posiciones-del-erp.ts` y
  `reglas-pedido-pv-partidas.ts`.
- **2026-10-08 · «+posiciones» es el clic derecho del ERP, y el punto verde sigue a la posición
  escogida.** El clic derecho sobre un punto del dibujo del ERP abre las posiciones de ESA región
  (`UscImagenPrendaPosicion.cs:281-371`: un `TileMenuItem` por posición de su `Id_Region`;
  `TileMenuItemClick` en `UscLogotipoEdit.cs:680-690`). «+posiciones» de cada fila enseña
  **todas** esas posiciones (sin el tope de 5), la más usada primero. *Ajustada el 2026-10-15:
  cada parte enseña su top-5 por usos y «Más posiciones… (N)» despliega todas. Sustituido ese
  ajuste el mismo 2026-10-15 por «+ posiciones (N)» plegado con top-5 (ver abajo).* Al escoger una, el punto
  verde se mueve a ESA posición (`conLaEspecifica` / `desplazamientoDeLaPosicion` en
  `src/lib/mapa-de-posiciones.ts`): en «Espalda» por la región del ERP (cuello atrás < bata <
  bajo de la bata, el orden de `pvuRegionPrenda.PoscTop`), y dentro de una región por el texto
  de la descripción (arriba, bastilla, lado/costado izq/der), declarado en `origenDelPunto`: el
  ERP no guarda coordenadas por posición. La clave escogida es la que viaja al NT. Eval
  `reglas-punto-de-la-posicion.ts`.
- **2026-10-08 · «+posiciones» filtra «TEXTO» igual que el ERP.** Para un logotipo, el ERP quita
  del menú de cada punto las posiciones cuya descripción dice «TEXTO»; para el bordado
  personalizado (texto/nombres) ofrece sólo ésas, y la región sin ninguna no se dibuja
  (`UscImagenPrendaPosicion.cs:297-310`, `:355`). Igual aquí, con catálogo local y con el ERP
  vivo: `delTipoDeBordado` / `esPosicionDeTexto` (`src/lib/mapa-de-posiciones.ts`) según el modo
  de la elección de la fila (paso 3 `Editor.tsx`, también en la espalda por región); la fila del
  logotipo nunca se enciende en una de «TEXTO» y `/logotipo` (`AjustarLogotipo.tsx`) no ofrece la
  parte que sólo tiene posiciones de texto. En la polo, «Pecho izquierdo» (región 24) pasa de 12 a
  8 para el logotipo; 03-A5 «texto 1» se va aunque sea sublínea 03. **No replicado**: el filtro
  por medida de `:312-321` (`ValidaMedidaPosicionTalla`, sólo con el logo medido por puntos).
  **17 vs 12 en la región 24 de la polo**: las 5 de más en la base viva son impreso (sublínea 05:
  U4, X5, A1, JP) y vinil (09: PJ); la rama de bordado de `spu_RegionesPrendaPosic_Sel` las
  descarta (`lin.sblin NOT IN ('05','09')`) y sólo salen con `@pIdTipoLogo` 3/8. El derivado es
  correcto y no se regeneró (cuadra región por región con la base en polo, blusa y camisa).
  Evals `reglas-posiciones-del-erp.ts` y `reglas-punto-de-la-posicion.ts`.
- **2026-10-08 · «+posiciones» filtra por medida igual que el ERP.** Con el logotipo ya medido en
  cm, no se ofrece la posición donde no cabe en alguna talla de la partida
  (`UscImagenPrendaPosicion.cs:312-321` → `ValidaMedidaPosicionTalla`,
  `ManualMedidasEditor.cs:2797-2869`; comparación de `ValidaMedida`, `:599-683`: aro solo →
  lado mayor > Diámetro; aro en el ancho «W» → lado mayor > Ancho o alto > Alto; aro en el alto
  «H» → lado mayor > Alto o ancho > Ancho; «N» → ancho > Ancho o alto > Alto; estricto, sin
  tolerancia). **Una posición sin medida en la talla SÍ se sigue ofreciendo** (regla del
  2026-10-07, `tallasNoEnc`). La región sin ninguna no se ofrece. La posición ya elegida no se
  cambia sola: si con el tamaño nuevo ya no cabe, se avisa en la fila («Con este tamaño el
  logotipo ya no cabe en … (talla …). Hazlo más chico o escoge otra posición.»). Vive en
  `src/lib/erp/medida-de-la-posicion.ts`; paso 3 `Editor.tsx` (ERP vivo vía
  `useMapaDelErp().medidaEnTalla`, catálogo local sin bridge, todas las tallas de la partida) y
  `/logotipo` (`AjusteDelBordado.tsx`, lugar y variantes, con la talla elegida). **No
  replicado**: la revisión punto por punto del contorno dentro del aro (`HolguraAro`), porque
  aquí no viajan los puntos del ERP; sólo se compara la caja. Eval
  `reglas-medida-de-la-posicion.ts` (polo PLCSTPCJ63 y blusa BLCG00DA27, verificados por SQL).
- **2026-10-08 · Confirmado: «logotipo personalizado» del ERP = textos/nombres bordados.** El
  `id_personalizado > 0` del ERP es nuestro modo «texto»; deja de ser supuesto en el filtro
  «TEXTO» (`delTipoDeBordado`) y en la matriz de huecos.
- **2026-10-08 · La imagen del logotipo nuevo va al servicio PHP del ERP.** Destino:
  `http://172.16.0.17/ServiciosPHP/SolicitudLogotipos.php` (red interna; sólo desde el bridge por
  VPN/túnel, nunca desde Vercel directo). El bridge la reenvía (`POST /api/v1/logotipos/imagen`,
  scope `logotipos:imagen`) con los campos exactos de `GuardaImagen` (`AccionesLogotipos.cs:132-163`:
  `fileToUpload` = `<cve_logo>.jpg`, `Sucursal`, `sucursalLogo` = "", `NombreLogo` = `<cve_logo>`,
  `logosOriginal` = ""), después de que `Usp_InsPedidoPv` dé la clave. **Simulado por omisión**
  (`ERP_LOGOTIPOS_SIMULAR`): no se escribe en el PHP real sin otra orden de Diego. Con 2+ logos nuevos y
  sin el mapa ref_logo→cve_logo del SP: Pendiente de Sistemas, no se adivina. Si la imagen no entra tras
  el reintento: «El logotipo PB370 quedó dado de alta sin imagen; vuelve a mandarla». La fachada
  `/logotipos/alta` de `PuertoHttp` no existe. `bridge/logotipos-imagen.ts`,
  `src/lib/alta-nt/imagen-al-servicio.ts`, `src/server/erp/imagen-logotipo.server.ts`.
- **2026-10-09 · Estructura de salida del JSON del pedido (ejemplo de Diego en el chat).** Cinco
  secciones, en este orden y con estas llaves: `general` (cve_sucursal, cve_cte, agente, qgenera) ·
  `logotipos[]` (ref_logo … ITEMNMBR, `autorizacion {Celular, Correo}` como objeto, `hilos[]
  {cve_color, num}` con `num` texto; ancho/alto texto) · `pedidoEnc` (mc, plazo, subtotal, iva, total,
  id_direccion, cve_lp, cve_iva, monto_apartado, fechaent `yyyymmdd`, cve_entrega) ·
  `PedidoPartidas[]` (clave, talla, cantidad, preciou, iva, total, cve_lp; total = cantidad × preciou
  sin IVA, iva = total × 0.16 a 4 decimales) · `Pedlogos[]` (clave, cantidad, cve_lp, preciou, total,
  iva, ref_logo, cve_posic, cve_linea, cve_sublinea, cve_logotipo, cve_gpo_gp = clase de la prenda).
  `id_direccion` replica `spu_Pedidos_Ins_Upd:1342-1379` (BO/BC/DE/EC); `cve_iva` = «16» (IVA fijo).
  Sin decisión: `cve_entrega` va `null` con pendiente (el NT no tiene plazo por omisión). Fuera de la
  estructura (se avisa si el pedido los trae): domicilio, textos bordados y liga de la digitalización.
  Las reglas de cada dato no cambian; sólo la forma. `src/lib/erp/pedido-pv/{tipos,armar}.ts`;
  eval `reglas-pedido-pv.ts` (`MOSTRAR_JSON=1` imprime la salida).
- **2026-10-09 · `cant_tienda` y `cant_almpt` en cada renglón de `PedidoPartidas`** (Diego los
  agregó al `OPENJSON` de `Usp_InsPedidoPv`, definición viva del 2026-10-09, copia en
  `docs/erp/Usp_InsPedidoPv.vivo.sql`): lo que se toma de tienda y lo que se pide a ALM PT;
  `cant_tienda + cant_almpt = cantidad`. Regla del ERP (`spu_Pedidos_Ins_Upd:1381-1405`): un renglón
  con logotipo (o pedido con cinta) no sale de tienda, todo va a ALM PT. Sin logotipo se toma de tienda
  lo que alcance (existencia del almacén de la sucursal de consulta, NORTE) y el resto se pide a ALM PT;
  si ALM PT no tiene suficiente, aviso de Sistemas (en mostrador el excedente iba a producción y el SP
  nuevo deja `cant_aprod` en 0). Sin existencias del ERP: `null` + pendiente. DIGITALIZACIO: 0 y 0.
  `src/lib/erp/pedido-pv/partidas.ts` (`repartoTiendaAlmPt`, `soloDeAlmPt`),
  `src/server/pedidos/existencia-almpt.ts`.
- **2026-10-09 · Cliente registrado y hoja de la prenda.**
  - «¿A nombre de quién?» ya **no dice cuántos clientes hay** en la base; lleva texto que explica qué
    escribir (nombre, apellido o razón social; con tres letras salen coincidencias; tocar la suya para
    ver y confirmar sus datos). El «no está en la base» tampoco da el número.
  - Elegir al cliente **no avanza solo**: se queda su resumen bajo «¿Son sus datos?» hasta
    «Sí, son sus datos · Elegir prendas» (`momentos/Armar.tsx`, `registradoConfirmado`).
  - Sin el botón **«Incluir descontinuados»**: el catálogo ofrece sólo lo vigente.
  - **Sin la franja «Precio de la lista del 10-sep» ni el chip «Corrida sin confirmar»** en la hoja de la
    prenda (el dato sigue en `corridaSinConfirmar` y `procedencia.ts`, no se ve).
  - **Ficha de venta desplegada** (`src/lib/ficha-de-la-prenda.ts`): frase y atributos (tela,
    composición, manga, para quién, estilo) y acabados, traducidos SÓLO de la descripción del ERP; nada
    que el ERP no diga.
  - **Precio grande, una vez**: «$344.83 por pieza · lista MENUDEO · + IVA».
  - **Botones de talla**: el número centrado, sin huecos reservados; «+$N» como etiqueta en el borde
    superior si la talla cuesta más, «Quedan N» en rojo con pulso en el borde inferior (sigue R12 del
    2026-10-06), piezas elegidas arriba a la derecha y una leyenda sólo de lo que la prenda trae.
    Ajusta la entrada «Tallas limpias» del 2026-10-06 en lo visual; sus reglas de existencia no cambian.
    E2E `e2e/v46-cliente-y-ficha.spec.ts`.
- **2026-10-10 · Fotos de prenda desde el Drive de mercadotecnia.** Diego pidió bajar la carpeta de
  Drive del equipo de mercadotecnia, asignar cada foto a su SKU y, donde el SKU ya tenía fotos,
  **quitar las actuales y poner las nuevas**. Regla (`scripts/generar-fotos-sku.mjs`, copia local
  del Drive en `UNITAM Agente Marketing/05-DRIVE-MERCADOTECNIA`):
  - Drive manda sobre el acervo anterior. Dentro de Drive, **PROYECTO 360** (la sesión nueva, una
    carpeta por modelo) gana a **«Fotos productos para bordados»**; un modelo de PROYECTO 360 no se
    mezcla con la otra sesión. El acervo anterior sólo cubre la vista que Drive no trae o trae vacía.
  - La llave es el modelo de 13 caracteres; la talla del nombre se descarta. «Der»/«Lateral 1» es el
    costado derecho de quien la viste. Lo que el nombre no dice se decidió viendo la foto y está en
    `scripts/fotos-drive-manual.json`; las fotos sin SKU en el nombre (chamarras, polos, chalecos)
    **no se asignan**.
  - Los laterales de PROYECTO 360 se agrandan al encuadre del acervo para que el bordado caiga en el
    mismo lugar (`encuadreEnVista` trabaja en porcentajes).
  - El **acercamiento** de mercadotecnia es la última miniatura de la galería de la hoja de prenda
    (`Paso2Prendas.tsx`); no entra en la vuelta de 4 vistas.
  - Huecos (60 archivos de 0 bytes en el propio Drive, modelos con menos de 4 vistas o sin frente) en
    `datos-reales/fotos-reporte.md`.
- **2026-10-11 · Estados de vacío, de carga y de hover en todo el sitio.** Diego pidió los tres en
  todas las pantallas. Piezas compartidas, no copias por pantalla:
  - **Vacío** — `<EstadoVacio>` (`src/components/estados/EstadoVacio.tsx`): qué está vacío, qué hacer
    y, si aplica, el toque que lo resuelve; `compacto` dentro de listas. Lo usan el carrito (con
    «Ir al catálogo», que sólo cierra la hoja), el catálogo sin resultados, logotipos por prenda,
    índice de logotipos, hilos y telas de la ficha. Los textos de antes no cambiaron.
  - **Carga** — `<CargandoEnLinea>`, `<Esqueleto>` y `<Girando>` (`src/components/estados/Cargando.tsx`);
    `<Espera>` (la aguja) sigue para las esperas largas. Todo botón que espera lleva `aria-busy`: el
    CSS le pone el círculo y le quita el toque (no se manda dos veces). Pantalla que tarda >400 ms en
    abrir: «Abriendo la pantalla…» (`src/router.tsx`).
  - **Hover** — `src/styles-estados.css`, en `@layer components` (pierde contra cualquier `hover:`
    escrito en el componente): cursor de mano, velo leve en todo control sin hover propio, sólo con
    mouse (`hover: hover`); en la tablet, acuse al presionar.
- **2026-10-12 · El logotipo existente viaja en `Pedlogos[].logo`.** En la primera prueba de envío a
  PRUEBAS (cliente ANTONIOSANPE, logotipos LN20523 y LN21279) el pedido habría llegado sin sus 10
  bordados: la sección 2.4 de `Usp_InsPedidoPv` liga sólo por `ref_logo` (logos nuevos del mismo JSON).
  Diego eligió «arreglar y luego enviar»:
  - La plataforma agrega `logo` (clave LNxxxxx del NT, null si es nuevo) a cada renglón de `Pedlogos`,
    entre `ref_logo` y `cve_posic`. Ajusta la estructura del 2026-10-09; lo demás no cambia.
  - Cambio propuesto al SP en `docs/erp/Usp_InsPedidoPv.logo-existente.sql` (LEFT JOIN + COALESCE,
    sólo la sección 2.4; sintaxis verificada con PARSEONLY). Lo aplica Sistemas/Diego; hasta entonces
    el pendiente «sistemas» sigue avisando.
  - Para esta prueba: entrega **01 ENTREGA INMEDIATA**, fecha 2026-10-14 (sólo esta prueba; el
    tipo de entrega por omisión sigue siendo hueco declarado).
  - **Aplicado 2026-10-12 15:33** con la orden de Diego («aplica tú el ALTER y envía»). Copia viva en
    `docs/erp/Usp_InsPedidoPv.vivo.sql`; la anterior en `docs/erp/Usp_InsPedidoPv.2026-10-09.sql`. El aviso
    «sistemas» del logotipo existente ya no sale. Primer pedido de la plataforma con bordados: **PB 10558**
    (ANTONIOSANPE, $16,026, 8 prendas, 10 bordados LN20523/LN21279).
- **2026-10-13 · El pedido levantado se manda solo al punto de venta (PRUEBAS).** Diego: «a, o la que
  más recomiendes» → envío automático + imagen real + `FechaImagen` sólo con imagen.
  - **Tablet → bridge → ERP.** El comprobante (`EnvioAlPuntoDeVenta.tsx`, en lugar de `EnvioAlNT`) arma
    el JSON de «Simular envío» y los JPG y los manda a `POST /erp/pedido-pv` del bridge
    (`bridge/pedido-pv.ts`). Sale solo una vez si está listo; si faltan datos, los enseña y deja
    «Mandar al punto de venta». Idempotente por la llave del pedido. En navegador automatizado
    (`navigator.webdriver`, las e2e) nunca sale solo.
  - **El bridge no cree los montos:** precio de cada prenda y de cada bordado contra
    `UNITA..IV00108` (lista del renglón) y la aritmética de renglón, subtotal, IVA 16 % y total; si no
    cuadra, 422 y no ejecuta. Sólo sucursal PRUEBAS (403 otra).
  - **Partida del NT (`num_part`)**: agrupa las tallas del mismo modelo, precio y lista; la talla
    extendida con otro precio es otra partida; los bordados llevan la partida de su prenda con sus
    piezas (verificado en N- 110526 de NORTE). `cve_entrega` por omisión **01** en PRUEBAS, elegible 01/02.
  - **SP v3 aplicado 2026-10-13 09:09** (`docs/erp/Usp_InsPedidoPv.vivo.sql`; anterior en `.v2.sql`):
    `num_part` del JSON y `FechaImagen` sólo si `logotipos[].tieneImagen = 1`.
  - **Imagen real**: `ERP_LOGOTIPOS_SIMULAR=0`, con guarda en código: sólo PRUEBAS. Un aviso de PHP en
    una respuesta 200 cuenta como fallo (el servicio contestó 200 sin guardar el archivo).
  - Los hilos del alta salen del primer uso del arte que los tenga (no sólo del primero).
- **2026-10-13 · «+posiciones» por familia: cada fila trae SUS sub-regiones.** Diego: «si selecciono
  espalda, que solo salgan las de espalda; si selecciono manga, las de puño; si selecciono pecho
  derecho, todas sus sub-posiciones». Como «Espalda» (2026-10-07), el «+posiciones» de cada fila se
  agrupa por región del ERP, la propia primero (`FAMILIA_DE` en `src/lib/mapa-de-posiciones.ts`):
  - Pecho izquierdo: arriba de la bolsa · bolsa · bajo la bolsa · inferior izquierdo.
  - Pecho derecho: arriba de la bolsa · bolsa · inferior derecho.
  - Manga izquierda / derecha: la manga · su puño.
  Bolsa, bajo la bolsa, inferior y puño ya no son filas sueltas en «Más partes». La fila se
  enciende con una posición de SU región. Se corrigió además que en la camisa «Puño Izquierdo/Derecho»
  (sin la palabra «Manga») no caía en ninguna fila y sus 14 posiciones no se ofrecían. Vivo
  (`filasDelErp`, nombre de la región del ERP) y copia (`posicionesDelMapa`) agrupan igual.
- **2026-10-13 · Lo que no tiene foto no se ofrece, por ahora.** Diego: «deja esos SKUs sin foto como
  escondidos; ya que tenga las otras fotos ya los integramos». Revisado: 251 de 593 modelos sin foto y
  **ninguno sin registros** (los 251 tienen precio en la Lista OFICIAL): nada se borró.
  `ESCONDER_SIN_FOTO` / `seOfrece` (`src/lib/catalogo-oficial.ts`) los quita del catálogo de Prendas, del
  buscador, de los chips de familia, de las sugerencias de RENO y del selector de color (el color que
  ya trae una partida se queda). `PRENDAS` sigue entero: precios, montos del servidor, «Comprar otra
  vez», edición y envío al ERP. Familias que se quedan sin nada: **pantalón (19), calzado (7) y bermuda
  (3)**; RENO dice que están escondidas hasta que lleguen sus fotos. Un modelo reaparece solo en
  cuanto `npm run fotos:generar` le encuentra foto.
- **2026-10-13 · `cant_tienda` y `cant_almpt` nunca van en null; `codigo_digit` fijo en «N».** Diego:
  «CANT_TIENDA es la venta de mostrador, CANT_ALMPT la de pedido; que no se pasen NULL. Hardcodea
  codigo_digit como N».
  - Sin existencia conocida del ERP, el renglón va completo a ALM PT (`cant_tienda` 0, `cant_almpt` =
    cantidad) con aviso; con existencia, la regla del 2026-10-09 (con logotipo o cinta todo a ALM PT;
    sin logotipo, de tienda lo que alcance). Siempre suman la cantidad.
  - DIGITALIZACIO: `cant_tienda` 1, `cant_almpt` 0, como la guarda el ERP (113 831 partidas así).
  - El bridge rechaza un renglón con null o que no sume la cantidad (400, antes del EXEC).
  - `codigo_digit` = `CODIGO_DIGIT_FIJO` («N», `src/lib/erp/hardcodes.ts`) en todo logotipo nuevo; ya
    no sale de `pvcatborimp_codigo` (LG012A…, que no cabe en el CHAR(1) del SP).
- **2026-10-13 · Función premium del resumen: la foto abre las 4 vistas con los logotipos.** En «¿Así va
  tu pedido?» (`DesglosePartidas.tsx`), la foto de cada prenda lleva la marca «4 vistas»; al tocarla se
  abren frente, lateral izquierdo, espalda y lateral derecho A LA VEZ, con los logotipos elegidos o
  subidos puestos con `BordadoCompuesto` (la composición del editor). Tocar una vista la abre en grande
  (`VisorDeVistas`). Si las tallas no llevan los mismos bordados, se elige cuáles ver. Componente
  `src/components/flujo/cierre/CuatroVistasDeLaPrenda.tsx`; e2e `v48-cuatro-vistas.spec.ts`.
  **Sólo se ve**: estas composiciones no se guardan ni se mandan; al punto de venta sólo viaja la
  imagen del logotipo elegido.
- **2026-10-13 · Tela de muestra: reglas del NT por tipo de bordado y elección al final del resumen.**
  - **Reglas** (`validarTelaDeMuestra` / `telasPermitidas` en `src/lib/erp/telas-de-muestra.ts`, citas en
    `conocimiento/logotipo/08-tela-de-muestra.md`, eval `reglas-telas-de-muestra.ts`): Pin no lleva tela;
    todos los demás la exigen, con clave de ≥ 13 caracteres y el par artículo+clave de la lista DE SU
    TIPO (AccionesLogotipos.cs:1399-1410, :1755-1772); Impreso: tela DRY hasta 5 colores con blanco / 4
    sin blanco, otra tela 6 / 5 (:1579-1595), y las tintas NON WOVEN B4/B5 sólo con sus 3 telas y
    viceversa (:1462-1480, :1599-1606); Vinil pide tela aunque no lleve hilos. Todo bloquea, como en el
    NT. El catálogo local coincide con el SP vivo (1 689 pares). El Pin ya no queda pendiente de tela.
  - **Pantalla**: la tela se elige en una sección «Telas de muestra» al final del resumen «Pedido»
    (`TelasDeMuestra.tsx`), una tarjeta por logotipo nuevo con su tela y estado, botón azul «Confirmar
    tela», «Usar esta tela para todas» (sólo donde las reglas la aceptan; dice dónde no) y «Cambiar
    tela» con buscador de las telas permitidas. La sugerida no viaja hasta confirmarla. Dentro de cada
    prenda queda la descripción del logotipo y un enlace a la sección.
- **2026-10-13 · Cajas inteligentes de medida del logotipo.** En el ajuste del logotipo, «¿De qué medida?»
  queda siempre a la vista (ya no detrás de «Escribir la medida exacta»): ancho y alto libres, con
  proporción ligada o libre, y el tamaño del ERP en que entra al momento (`clasificarMedida`, sobre la
  MISMA `derivarTamano` del alta y del precio; bordado ≤13 Chico, ≤20 Mediano, más Grande; impreso y
  vinil con sus rangos; parche y pin se eligen). Muestra los rangos del tipo, el máximo del lugar y
  avisa cuando lo escrito no cabe ahí. Eval `reglas-clasificacion-de-medida.ts`.
- **2026-10-13 · El precio por talla sale del ERP (`IV00108`).** El bridge frenó PB 10566: la
  plataforma cobraba de más (blusa XL / 2L al precio de 4L). Medido contra el ERP: 749 de 2 466
  precios por talla distintos (tramos de la Lista OFICIAL leídos al revés en blusas y lista del 10-sep
  ya no vigente). `precioPrenda` / `rangoPrenda` usan primero `datos-reales/derivados/precios-iv00108.json`
  (5 638 SKU, `npm run precios:erp`, sólo SELECT) y la Lista OFICIAL queda de respaldo. Tras el cambio:
  0 de 2 466 distintos. Volver a correr `npm run precios:erp` cuando cambien precios en el ERP.
- **2026-10-13 · Imagen del logotipo: la falla es del servicio del ERP, no de la plataforma.**
  `SolicitudLogotipos.php` (172.16.0.17) responde 200 con «Warning: rename(): Cannot rename a file
  across wrapper types … línea 53» y no guarda el archivo, aun con el formulario idéntico byte a byte
  al del NT de escritorio (`AccionesLogotipos.cs:132-163`). Es el único servicio de subida que existe
  en el servidor. Lo arregla Sistemas (mover con copy()/move_uploaded_file a su destino real) o nos da
  la carpeta destino para que el bridge escriba el JPG directo.
- **2026-10-13 · El SP vivo lee las llaves en camelCase (cambio de Sistemas, 15:50).** `Usp_InsPedidoPv`
  ahora lee `general.cveCte`, `qGenera`, `refLogo`, `cveTamano`, `pedidoPartidas`, `pedidoLogos`,
  `precioU`, `cantTienda`, `cvePosic`… (sólo `num_part` igual) y regresa `refLogo`. Con las llaves
  viejas PB 10567 quedó con cabecera sin cliente, prendas ni bordados. La plataforma sigue armando con
  los nombres del NT y `aLlavesDelSp` (`src/lib/erp/pedido-pv/llaves-del-sp.ts`) es la única frontera:
  la usan el bridge antes del EXEC y el JSON de «Simular envío». Re-enviado como PB 10568, completo.
  Copia viva en `docs/erp/Usp_InsPedidoPv.vivo.sql`.
- **2026-10-13 · Por qué no llegaba la imagen del logotipo, y el arreglo.** Análisis de todos los
  envíos (bitácora del bridge): (1) **ningún pedido de prueba llevó imagen** — los JSON copiados de
  «Simular envío» no traían el JPG (sólo se armaba en el comprobante) y salieron con `imagenes: []`;
  (2) el envío automático **nunca llegó al bridge** — la tablet/laptop lo busca en `127.0.0.1:8787`, que
  sólo existe en la PC del bridge; (3) `SolicitudLogotipos.php` no guarda (rename, línea 53).
  Arreglo: el cierre publica el JPG de cada logotipo nuevo (`imagenes-del-pedido.ts`) y «Simular
  envío» lo mete en el JSON copiado (`envio.imagenes[].jpg`, `tieneImagen: 1`); `npm run pedido:enviar
  <archivo>` (`scripts/enviar-plan.ts`) manda ese JSON tal cual al bridge, que sube el JPG a
  `SolicitudLogotiposweb.php` con la clave que devuelve el SP. Probado: PB 10571 → logotipo PB416,
  imagen «subida», FechaImagen puesta. Hallazgo aparte: la polo PLCSTPCJ6316C se ofrece en XS y el
  ERP no tiene precio para esa talla (el bridge la frena).
- **2026-10-14 · El QR del logotipo viaja por Redis (Upstash, plan gratuito).** El Blob privado
  «unitam-relevo-logo» quedó suspendido por cuota (el sondeo de la tablet hacía un `list()`, operación
  avanzada, cada 1.5 s): el celular decía «Enviamos» y la tablet nunca lo recibía. Diego eligió Redis
  gratuito del Marketplace de Vercel (`unitam-relevo-qr`, iad1) sobre cambiar de cuenta o pagar Pro.
  Orden del relevo: Supabase → Redis → Blob → memoria (`relay-logo.ts`). En producción, si la imagen
  no queda en un almacén compartido, el celular dice «Tu logotipo no llegó a la tablet…» en vez de
  «Enviamos».
- **2026-10-14 · El JSON del pedido se alinea con el de German (Sistemas).** Misma estructura y
  llaves; se adopta `autorizacion.celular` como TEXTO («8331234567», «0» sin celular) — el SP lo
  lee con `NUMERIC` y convierte igual (probado con OPENJSON). Diego confirmó: (1) las tallas del
  mismo modelo y precio se agrupan en una partida como en el NT (2 848 de 3 104 pedidos reales);
  (3) las partidas DIGITALIZACIO viajan cuando el logotipo es nuevo. (2) clave del bordado
  (`pedidoLogos.cveLogotipo`) vs clave de tamaño del logotipo: son campos distintos, pero en el NT
  real llevan el mismo valor en 38 553 de 38 559 bordados; el `LG003D` del ejemplo de German
  (parche chico) con logotipo `LG001A` no se adopta sin confirmarlo con él. No se adoptan del
  ejemplo: una partida por talla, la cantidad 1 con total de 2 piezas del bordado L2, ni sus montos.
- **2026-10-14 · Cada cliente sólo usa las listas que el ERP le habilita.** Diego: «no todos los
  clientes tienen permiso para usar listas de DISTRIBUIDOR». No hay tabla de listas por cliente
  (revisado en la base viva y en NT-ventas): el permiso es `UNITA..RM00101.CUSTPRIORITY`
  (0 = MENUDEO/MEDIO MAYOREO/APROMOCION; 19 + MAYOREO; 20 + DISTRIBUIDOR), recalculado cada noche
  por `spClasificaClientes` y exigido al guardar (`spu_Pedidos_Ins_Upd:432-444`). Producción no
  alcanza el ERP, así que la prioridad de las 1 482 claves del índice viaja en una copia
  (`src/server/clientes/prioridad.server.ts`, `node scripts/generar-prioridad-clientes.mjs`, sólo
  SELECT; 9 con prioridad 20 al 2026-10-14). El buscador la entrega con cada cliente, el selector
  sólo enseña sus listas, el cierre frena una prenda con lista no habilitada y el servidor rechaza
  levantar con ella (`levantar.ts`, `listasFueraDelCliente`). Cliente sin clave o nuevo = prioridad 0.
- **2026-10-14 · Listas por elemento y sin PLATINO/FL DISTRIBUIDOR para todos.** Diego: «no todos
  deben tener PLATINO y FL DISTRIBUIDOR»; «desde que busco al cliente… que me salgan las listas que
  tiene habilitadas para ese cliente y para cada elemento… DISTRIBUIDOR para la prenda, pero ¿y para el
  bordado?».
  - **Las listas se juzgan en `SUCURSAL_DE_LISTAS` = NORTE** (`hardcodes.ts`), no en PRUEBAS (que está en
    `pvListaPrecioPla` y daba PLATINO y FL DISTRIBUIDOR a todos). Ajusta, sólo para las listas, la entrada
    del 2026-10-07 «listas y candados con PRUEBAS». El pedido se sigue mandando a PRUEBAS.
  - **Prenda vs bordado:** mismo permiso por prioridad, pero el bordado sólo en listas donde sus claves LG
    tienen precio en IV00108 (`LISTAS_CON_PRECIO_DE_BORDADO`: MENUDEO, MEDIO MAYOREO, MAYOREO,
    DISTRIBUIDOR; no APROMOCION ni PLATINO). Prioridad 0: prendas MENUDEO/MEDIO MAYOREO/APROMOCION,
    bordados MENUDEO/MEDIO MAYOREO.
  - **Pantalla:** el resumen «¿Son sus datos?» enseña «Listas habilitadas para este cliente» — Prendas y
    Bordados — y lo que no tiene con su motivo (`ListasPorElemento.tsx`). El selector «Lista del bordado»
    sólo ofrece las de bordado.
  - **Avisos:** la línea del carrito marca la lista de prenda o de bordado que no sirve, el cierre frena
    y el servidor rechaza levantar (`listasFueraDelPedido`). Entran al catálogo de reglas de la Fase B.
- **2026-10-14 · «Tamaño en la prenda» reestructurado (puntos 5a y 5b).** Diego: «te pedí que hicieras
  una reestructuración completa a toda esta sección».
  - **Disposición (≥ 768 px):** la tira de sub-pasos arriba a todo el ancho; la prenda grande a la
    izquierda (≈ 55 %); a la derecha el panel, en este orden: «¿Así está bien el tamaño?» → **Tamaño**
    (los del ERP con cm y precio, siempre a la vista, medida en mono) → aviso de digitalización →
    **Técnica** → **lo que cuesta esta posición por pieza** → «Nota para el taller · pedido Fast»
    (lo único plegado) → logotipo («Qué va», renglón con hilos) → autorización → chips de las
    posiciones → «Logotipo» (atrás). En vertical/teléfono, apilado como antes.
  - Ya no hay «Más opciones · tamaño, técnica y nota»: tamaño y técnica no se esconden.
  - Se conserva: sub-pasos, un solo botón de avanzar, los 6 toques, el renglón del logotipo visible y
    prenda y panel alineados arriba (`--tope-prenda`, ahora medido contra la fila de la prenda).
  - **5a:** la vista ampliada («Ver de cerca») pinta la prenda CON sus logotipos (`BordadoCompuesto`,
    la misma composición de las miniaturas y las 4 vistas); medido: mismo centro y ancho en % que la
    vista normal. `Editor.tsx`, `styles-bordado.css`.
- **2026-10-14 · Las 10 mejoras aplicadas** (Diego: «aplica todo»; especificación en `docs/MEJORAS-2026-10-14.md`).
  - **1 · PDF al terminar.** En el comprobante: «Cotización para el cliente» / «Orden de producción
    (interna)» SIN precios (D2) / «Ambos», miniatura de la 1.ª página y «Descargar PDF»; archivo
    `UNITAM_{folio}_{tipo}.pdf` (sin nombre del cliente), sin folio no se descarga; la prenda con sus
    logotipos dibujada en los dos documentos; hoja carta (`src/lib/pdf/`, `DescargaPdf.tsx`).
  - **3 · Ficha técnica de hilos.** Muestra circular con hebra, clave en mono, cobertura y confianza
    Exacto (ΔE00 < 2) · Cercano (2–5) · Revisar (> 5); tocar un hilo resalta sus zonas; 2 parecidos
    sólo de la carta con RGB real. El color de cada zona se relee de sus píxeles (colores planos de la
    carta dan Exacto, ΔE 0.00). Avisos sólo medibles: degradado y más de 12 colores. Sin aviso de
    mínimo en mm (D8 abierta).
  - **4 y 9 · Catálogo único de reglas y centro de alertas** (`src/lib/reglas/catalogo.ts`,
    `components/alertas/CentroDeAlertas.tsx`): campana con contador, panel por paso (qué · por qué ·
    cómo; tocar lleva al paso), avisos «info» que se van solos, «N pendientes» en cada etiqueta del
    hilo *(sustituido el 2026-10-15: las etiquetas sólo regresan a un paso ya pasado; el carrito enseña un solo botón según el estado)*; «Pagar ahora» no avanza con un bloqueo de Cliente o Prendas; sin ERP «Inventario sin
    verificar» (aviso, nada se congela). RENO recibe las alertas en su contexto (su chat no está
    montado hoy). Crédito y vigencia de listas no están conectados (D9).
  - **6 · Sin «Datos del logotipo nuevo» en el resumen** (ajusta la entrada del 2026-10-08): se
    capturan en el paso 3, «Telas de muestra» y «Falta capturar».
  - **7 · Posiciones por familia.** `reglas/posiciones-por-familia.md` (editable, validado al compilar
    con línea de error; borrador «por validar con Bordados», D11). «Aplicar logotipo a todas las
    familias» traduce cada posición a la equivalente DEL ERP de cada prenda, revisa que quepa en todas
    sus tallas (o propone el tamaño que cabe) y lo que no, queda «para revisar» con motivo; enseña el
    plan y pide confirmar. La copia con otra clave no hereda «generado». Ajusta la decisión del
    2026-09-29 («mismas posiciones en cualquier familia»).
  - **8 · Un solo «CONFIRMAR TELA DE MUESTRA»** (ajusta el 2026-10-13): lista de sólo lectura, un
    botón que guarda quién y cuándo, la confirmación se cae si cambia un logotipo o su tela, y sin ella
    no se levanta (D5).
  - **10 · Bordado realista** al «Generar mi bordado personalizado»: puntada por región (satín /
    tatami), brillo según la luz (control que se arrastra), relieve y fruncido; impreso, vinil y parche
    con su acabado; «Comparar con el original». Sólo visual: la imagen al NT no cambia.
- **2026-10-14 · Editar logotipos, tamaños y listas (MEJORAS §2; D1: sin login ni roles).**
  - Cada logotipo aplicado tiene, en «Logotipos de este pedido» y al pie del panel del tamaño, las
    mismas acciones: Editar · Reemplazar archivo (sólo arte del cliente; reusa `quitarElArte`) ·
    Cambiar posición · Cambiar tamaño (en el panel, los botones de arriba) · Eliminar.
  - «Eliminar» pregunta nombrando logotipo, posición y prenda («¿Quitar el logo IMSS GOBIERNO de
    pecho izquierdo de la prenda POLO … · talla M?»; si ya se generó, avisa generar y firmar otra
    vez) y conserva «Deshacer». Apagar una posición en la rejilla sigue sin confirmarse (v39).
  - El precio del tamaño se recalcula en local: < 300 ms medido en e2e
    (`e2e/mejoras-2-editar-logotipos-y-tamano.spec.ts`).
  - Cambiar la lista (chips del paso 1, «Lista de la prenda», «Lista del bordado») con prendas ya
    capturadas enseña «Total anterior $X → nuevo $Y» (`calcularTotales`, la cuenta del carrito) y
    anota en `encabezado.bitacoraListas` quién (`AGENTE_FIJO`), cuándo, de cuál a cuál y motivo
    opcional: «Cambió de MENUDEO a MAYOREO · 14 oct 12:40». No se frena: las listas ya vienen
    recortadas por cliente. `src/lib/bitacora-de-listas.ts`, `src/components/BitacoraDeListas.tsx`.
- **2026-10-15 · Estudio: Logotipo → Dónde va → Tamaño → Revisar y confirmar** (orden de Diego,
  `docs/FLUJO-2026-10-15.md`; sustituye la de 2026-10-05 «Dónde va → Logotipo…»).
  - **4.1 Logotipo** primero, con los tres orígenes en este orden: (1) subirlo con QR desde el
    celular, (2) escoger de los logotipos que ya existen en la base de datos, (3) subir desde
    esta computadora/tablet (`DeDondeSale.tsx`). El arte se guarda en una posición de trabajo
    marcada como no elegida. **La marca vive en el pedido** (`Eleccion.sinPosicion`,
    `src/lib/logo-sin-posicion.ts`), no en el estado del estudio: salir y volver la conserva;
    marcada no se cobra, no se pinta ni viaja al NT/PDF/plan (`cuentaComoBordado`), y el
    cierre BLOQUEA con «Falta elegir dónde va el logotipo X… 4.2 Dónde va». Se quita al
    asignar posición en 4.2. `evals/datos/reglas-logo-sin-posicion.ts`,
    `e2e/v42-logo-sin-posicion.spec.ts`.
  - **4.2 Dónde va**: los logotipos elegidos flotan en una tira pegada
    (`logotipos-para-asignar`) con su miniatura real (sin imagen, sólo el nombre); con uno solo
    va preseleccionado. Se toca el logotipo y luego la posición. ~~Cada parte enseña su top-5 de
    posiciones por usos del ERP + «Más posiciones… (N)».~~ **Sustituida el 2026-10-15** por
    «+posiciones plegado con top-5» (abajo).
  - *(Sustituida el 2026-10-21 por «Posiciones del estudio»: principales primero, «Más posiciones» con las 3 más usadas en 6 meses y «Más sub posiciones».)*
  - **2026-10-15 · «+posiciones» plegado con top-5** (orden de Diego: «regresa el botón de
    +POSICIONES… no me gusta que estén todas las sub-posiciones ya desplegadas… que se
    desplieguen desde el botón… y que me indique cuáles son las 5 más utilizadas… y que el
    logotipo se acomode»). Cada parte se ve compacta: interruptor, estado y «+ posiciones (N)»,
    plegada por omisión. Al abrir: «Las más usadas» numeradas 1–5 por usos del ERP (la 1.ª
    marcada «Más usada») y debajo «Las demás (N)» por región. Elegir una asigna el logotipo
    tocado ahí (asignar nunca borra), cierra el desplegable y la parte enseña la elegida. El
    logotipo se dibuja en el punto de ESA sub-posición: en el pecho, por región del ERP (arriba
    de la bolsa < bolsa < bajo la bolsa < inferior) más la altura del texto
    (`desplazamientoDeLaPosicion`, `src/lib/mapa-de-posiciones.ts`). Filtros TEXTO, por
    medida, sólo posiciones del ERP y familias del 2026-10-13 intactos. `Editor.tsx` (4.2),
    eval `reglas-punto-de-la-posicion.ts`, `e2e/v44-mas-posiciones.spec.ts`.
  - Fuera el recuadro «Este bordado va en las N tallas»; el bordado sigue yendo en todas las
    tallas de la partida. En 4.3 queda un selector discreto «Ver en talla» porque la medida
    (tope de la posición) depende de la talla.
  - Atrás exacto: 4.3 → 4.2 → 4.1 → paso anterior. `e2e/v42-estudio-logotipo-primero.spec.ts`.
- **2026-10-15 · Todo ajustado a 1920 × 1080 horizontal** (orden de Diego: «tanto imágenes como
  botones y escalonamiento»). Las fotos de prenda se ven **completas** (`object-contain`) en la
  tarjeta del catálogo, la hoja de prenda y sus miniaturas, el carrito y el desglose del cierre;
  «+1»/«+6» de la curva miden ≥ 44 px; el aviso «info» baja a `top-28` para no tapar CARRITO.
  - **Se usa el ancho** (mismo día): desde 1600 px de ancho el contenedor de cliente, catálogo y
    cierre pasa de 1180 px (`max-w-[1180px]` / `max-w-6xl`) a 1720 px
    (`min-[1600px]:max-w-[1720px]` en `momentos/Armar.tsx`, `momentos/Cerrar.tsx`,
    `Paso2Prendas.tsx`, `Paso4Cerrar.tsx`). El catálogo mide la rejilla y, con tarjeta mínima
    de 160 px desde 1600 px, mete más tarjetas por fila y por página sin scroll. Cliente
    (`Paso1Cliente.tsx`, `BloqueCliente.tsx`) y bienvenida se ensanchan (coincidencias en tres
    columnas). El estudio del bordado (bloque `bordado` de Armar, `paso3/**`) conserva su
    ancho: lo decide su propio dueño. Debajo de 1600 px (iPad 1080 × 810) no cambia nada.

## 2026-10-15 (tarde) · Carrito y limpieza

- **«Personalizar el bordado» del carrito, grande, centrado y en azul fuerte.** En
  `SeleccionBordado.tsx` (`BordadoParaTodas`, el bloque «Ninguna prenda lleva bordado») el
  botón va solo, centrado, de 60 px de alto y hasta 26 rem de ancho, en el azure de la marca
  (`--color-unitam-azure` vía `--tela-azure`), texto claro e icono; clase `.boton-personalizar`
  en `src/styles-tela.css`. El de cada partida («Personalizar bordado» / «Editar bordado»;
  **desde el 2026-11-30 «Personalizar logotipo»**, ver esa fecha) usa
  la misma clase en versión de renglón (44 px). «Pagar ahora» se queda en navy con su flecha:
  no compiten.
- **Fuera de «¿Así va tu pedido?» no hay «Este bordado va en las N tallas», «Logotipos de este
  pedido» ni «Confirmar tela de muestra».** Recorrido a 1920 × 1080 (catálogo → carrito →
  estudio → cierre) sin ninguno de esos textos en pantalla; la tela de muestra y su botón único
  «CONFIRMAR TELA DE MUESTRA» (que frena Levantar, 2026-10-14) viven sólo en
  `cierre/TelasDeMuestra.tsx`, al final del resumen.
- **Carrito a 1920: más ancho y «Personalizar el bordado» siempre a la vista** (segunda vuelta,
  misma orden). Desde 1600 px la hoja del carrito mide 960 px (`.prendas-hoja.carrito-hoja`
  en `src/styles-tela.css`; antes 576). El botón grande ya no vive al fondo de la lista: está
  pegado arriba de los totales, fuera del scroll (`BotonPersonalizarElBordado` en
  `SeleccionBordado.tsx`, puesto por `CarritoHoja.tsx`), 64 px de alto y hasta 30 rem, centrado,
  azure. El de cada partida ocupa todo el ancho de su bloque, 54 px. Antes la regla global
  `button:not(.sin-minimo)` (44 px) le ganaba a la clase y el botón medía 44. «Pagar ahora»
  sigue en navy con flecha, solo en la barra de abajo. iPad 1080 × 810: hoja igual que antes.
- **Dentro del pedido, el estudio no enseña «Descripción del logotipo» ni «Tela de muestra».**
  `EnvioAlSistema` (que `AjusteDelBordado` monta en el estudio) recibe `conDatosDelAlta={!enLinea}`:
  en el pedido no pinta `DatosDelAltaNt` (era una copia local que no viajaba al pedido; nada se
  pierde, se captura en el resumen). La ruta suelta `/logotipo` conserva su ficha
  (`FichaDelLogotipo`, «Tela de muestra»): no es el flujo del pedido. Recorrido a 1920 con logo
  subido y con logo del índice: ninguno de esos textos ni «va en las N tallas» antes del resumen.
- **El velo del carrito ya no se traga toques al cerrarse** (`pointer-events-none` mientras
  sale). Abrir prenda → «Al carrito» → CARRITO llega al primer toque.
- **2026-10-15 (tarde) · Asignar nunca borra; fuera recuadros de tallas y «Logotipos de este
  pedido» del estudio** (órdenes de Diego tras probar producción).
  1. **Asignar no borra.** En 4.2, con un logotipo tocado, tocar una parte YA encendida es
     asignar, no apagar: se enfoca y no se quita nada (antes caía en `desactivar` y el logotipo
     ya colocado se borraba). Tampoco se pisa el cajón de otro logotipo «sin posición» (se
     estaciona en otra posición libre del ERP) ni se muda el logotipo de otra parte al elegir
     una posición exacta. Un logotipo sólo se quita apagando ESA parte sin logotipo tocado
     (con «Deshacer») o con «Eliminar». `paso3/Editor.tsx` (`activar`, `asignarEnEncendida`,
     `elegirEspecifica`); `e2e/v43-asignar-no-borra.spec.ts`.
  2. **Fuera todo texto de en cuántas tallas va el bordado**: bajo la prenda ya no dice «Así se
     va a ver el bordado en las {talla}. Va igual en las demás tallas.». «Ver en talla» de 4.3 se
     queda (decide la medida máxima).
  3. **Fuera «Logotipos de este pedido» del estudio (4.1)**, con su «Descripción del logotipo» y
     «Tela de muestra». Eso va SÓLO en el resumen del pedido (paso 5:
     `cierre/DatosDelAltaEnElCierre.tsx`, `cierre/TelasDeMuestra.tsx`). La descripción por
     omisión (nombre del cliente en mayúsculas) se sigue guardando en `Eleccion.descripcion` sin
     recuadro (`Editor.tsx`). «Agregar otro logotipo · Logo N de 3» se queda en 4.1, solo.

- **2026-10-15 · La imagen se edita una sola vez** (orden de Diego: «NO CORRER LA DOBLE
  VERIFICACIÓN… lo más importante es el tiempo»). Al subir o elegir la imagen en 4.1 el
  pipeline corre UNA vez por imagen + parámetros (caché en `prepararLogotipo`,
  `src/lib/vector/preparar-logotipo.ts`); la versión HD aceptada es el mismo logotipo y no
  vuelve a pasar por el pipeline (`saludados` en `paso3/Logo.tsx`), así que nada se relanza
  en reposo. La estación (`EstacionDeBordado.tsx`) salta al final y entrega el resultado en
  cuanto el pipeline termina —la animación nunca lo retrasa— y «Saltar» recorta la escena y
  enseña el resultado apenas esté. Prueba `e2e/v43-imagen-una-sola-vez.spec.ts`.

- **2026-10-15 (noche) · 4.3 Tamaño en un solo menú** (orden de Diego: «los 2 menús… júntalos y
  arma un menú súper pro y minimalista… manteniendo SIEMPRE la previsualización a un lado. Quita
  el recuadro de "AUTORIZACIÓN DEL LOGOTIPO"»). En 4.3 sólo queda `MenuDeTamano` a la derecha de
  la prenda: lista logotipo × posición (sincronizada con la prenda) y el inspector de la fila
  con Posición + acciones del arte en una fila (Editar · Reemplazar · Cambiar posición ·
  Eliminar), Tamaño del ERP (cm y precio, «Ver en talla»), Técnica, precio por pieza y
  **«Para levantar»**: una línea listo/falta por cada obligatorio del bordado, de las mismas
  reglas que bloquean el cierre (posición, precio del bordado, bordado posible, digitalización
  si aplica, generar) — `paraLevantarDelEstudio` en `src/lib/menu-de-tamano.ts`, eval
  `evals/datos/reglas-menu-de-tamano.ts`. Nota del taller, Fast y aviso de digitalización van
  plegados; el aviso de «N artículos distintos» se pliega a una línea. Fuera del estudio el
  renglón «Qué va … cambiar» en 4.3 y el recuadro «Autorización del logotipo» (informativo: no
  bloquea el cierre ni viaja al NT; la regla sigue en `lib/autorizacion-logo.ts`).
  **Un solo panel** (segunda orden, misma noche: «los dos menús… deben ser UNO SOLO… con la
  previsualización SIEMPRE a un lado»): el bloque aparte «N posiciones · talla X / Mismo logotipo
  en todas» (`PosicionesDelBordado`) se fundió en la cabecera del `MenuDeTamano` (resumen +
  interruptor compacto `mismo-logo-en-todas`, sólo con 2+ posiciones); los chips de posiciones
  no se pintan en 4.3 (la lista logotipo × posición los cubre) y «← Posiciones» / «← Logotipo»
  se quitaron (el «Atrás» de la barra regresa un sub-paso exacto). A 1920×1080 el panel entero
  (lista, inspector, «Para levantar») cabe sin desplazar la página; con muchas filas sólo la
  lista se desplaza y trae a la vista la fila seleccionada. 4.2 «Dónde va» a 1920: la rejilla de
  partes se desplaza dentro de su columna y «Continuar» queda a la vista, nada detrás de la barra.

## 2026-10-15 (noche) · Avisos con tiempo y alarmas que llevan a resolver

- Todo aviso emergente se va solo a los 4 s (`DURACION_DEL_AVISO_MS`, CentroDeAlertas), se pausa con el dedo/cursor encima y se cierra a mano; vive abajo a la izquierda, nunca sobre el CARRITO ni la barra de arriba. La alerta sigue en la campana con su contador.
- Cada alarma del cierre («Falta en …») es tocable y lleva al paso que la resuelve (`src/lib/resolver-alarma.ts`); «bordado sin generar» abre el estudio de ESA prenda. Barra «Resolviendo: … · Volver al resumen»; al generar regresa solo al resumen, y Atrás también regresa.
- La alarma también se toca en el sub-paso de FIRMA del cierre («Falta en Firma: …», ya no sólo el punto) y regresa a la firma, no al inicio del cierre. Las alertas de la campana van por la misma ruta (`destinoDeAlerta`): al paso exacto —«sin generar» o la firma pendiente con un bordado sin ver, al estudio de ESA prenda— y con regreso a donde estaba la colaboradora al tocarla («Volver al resumen» o «Volver a donde estaba»).

## 2026-10-15 (noche) · Aplicar a todas, familia por familia

- **«Aplicar logotipo a todas las familias» identifica la familia de cada prenda del carrito y
  NO pone lo mismo en todas.** Selección: cada familia recibe la posición equivalente de SU
  catálogo del ERP (`replicar-por-equivalencia.ts` + `reglas/posiciones-por-familia.md`); la
  gorra, su frente (región 415 «frente lado izquierdo» para un pecho izquierdo). Si una familia
  no tiene equivalente, no se aplica a ciegas: queda «elige posición» con su motivo, en el plan
  y después de aplicar.
- **Cada familia se dibuja sobre SU foto.** La gorra ya no se pinta como camisa (logotipo
  flotando donde iría el pecho). `src/lib/calibracion-de-dibujo.ts`: clase → región del ERP →
  vista y {x, y, ancho} en % de la caja 3:4, medido sobre las fotos reales de
  `public/prendas/`. Es calibración visual, no dato del ERP (declarada en `procedencia.ts`).
  Calibrada: PT_GORRA (frente der./izq./centro, lados, atrás). Sin calibración, una familia se
  dibuja como hasta hoy (medidas de la polo).
- **La carga del interruptor dice el trabajo real**, una línea por familia en cascada
  («Gorras: Frente lado izquierdo», «…: elige posición»), sin alargar el tiempo ni bloquear
  «Aplicar». Pruebas: `evals/datos/reglas-calibracion-por-familia.ts`
  (`npm run datos:probar:calibracion-por-familia`) y `e2e/v43-todas-las-familias-gorra.spec.ts`.
- **Calibración de dibujo por familia, completa hasta donde hay foto** (`src/lib/calibracion-de-dibujo.ts`,
  medida sobre las fotos reales de `public/prendas/`, declarada en `procedencia.ts` como dato visual,
  no del ERP): gorra, camisa, blusa, bata, chamarra (con sudadera y capucha), overol, chaleco
  rescatista, restaurante (filipina, casaca, camarista), hospital (filipina quirúrgica) y el cuello
  de la polo. **Mangas y puños, una sola regla:** se dibujan en el frente, donde se midió la manga
  colgando; si el modelo tiene foto lateral y la manga se midió ahí, gana la lateral (`tieneVista`).
  **Sin calibrar, declarado:** pantalón y mandil (no tienen foto propia), el pantalón quirúrgico,
  los puños de la bata médica (sólo hay modelo blanco) y las regiones del ERP cuyo texto no se puede
  ubicar en la foto sin adivinar. Eval `datos:probar:calibracion-por-familia`; e2e
  `v43-todas-las-familias-gorra`, `v43-calibracion-camisa-bata`, `v43-calibracion-pantalon-overol`.

## 2026-10-15 · Código del pedido siempre visible en el resumen

- **Arriba del cierre («¿Así va tu pedido?»), en todos sus sub-pasos, sin scroll a 1920×1080 ni en
  iPad**, va el código del pedido en mono y cifras tabulares (`CodigoDelPedido.tsx`).
- **Antes de levantar** no hay folio del ERP (lo pone la base al guardar): se enseña «Pedido
  {serie de la sucursal} · folio al levantar» y el código provisional `EV…` marcado
  **provisional**. Ese código vive en el pedido (`folioProvisional` en `pedido-erp.tsx`) y es el
  MISMO que sella la evidencia de la firma: una sola fuente. Se renueva con «Siguiente cliente».
- **Después de levantar** se enseña el folio que dio el servidor, también en el comprobante.
- e2e `v43-codigo-del-pedido` (ipad y 1920×1080).

## 2026-10-15 (noche) · La cuenta de logotipos dice los que hay

> **Sustituido el 2026-10-24:** la cuenta y la tira se quitaron por orden de Diego (ver al final).

- En 4.1, «N de 3 logotipos» cuenta los logotipos YA elegidos en la prenda (subir el primero
  dice «1 de 3 logotipos»), y junto va la tira de sus miniaturas reales (1, 2 o 3), cada una con
  su nombre; tocar una la selecciona. Sin imagen de relleno. El botón queda «Agregar otro
  logotipo», sin número: el viejo «Logo N de 3» era el número del siguiente y se leía como
  «subidos». `Editor.tsx`; e2e `v43-contador-de-logotipos`.

## 2026-10-15 · Limpieza del flujo

Orden de Diego: limpieza profunda, quitar lo innecesario o duplicado, que el flujo guíe paso a
paso. Ningún dato que viaja al NT se pierde.

- **Quitado · paso 1** (`Paso1Cliente.tsx`): «Una sola coincidencia: es tu respuesta», la
  insignia «Cliente UNITAM», pedidos/saldo/crédito de demo, la leyenda «Con el nombre basta…»,
  el aviso sin agente (el agente queda de sólo lectura, JBARRIOS), el selector de sucursal (queda
  el del pie) y los chips «lista / Otras listas»: **queda sólo «Listas por elemento»** (decisión
  de Diego del 15-oct); la lista sigue saliendo de la prioridad del ERP.
- **Movido**: «¿Cómo le avisamos?» (WhatsApp / correo) pasa al paso 5 «Cobro y levantar»
  (`cierre/ComoLeAvisamos.tsx`); escribe el mismo `telefono` / `correo` del encabezado.
- **Alta nueva** (`BloqueCliente.tsx`): sin «Más opciones» de sucursal y lista; marca el paso
  1/2 en el encabezado. El cierre marca 5.1 Pedido · 5.2 Firma · 5.3 Cobro y levantar.
- **4.1**: título «¿Qué logotipo lleva?»; fuera el botón «← Dónde va» y la lista duplicada
  «Logotipos del cliente» (vive en «De dónde sale»); un solo avanzar, que ahora dice
  **«Siguiente: dónde va»** (decisión de Diego del 15-oct; sustituye el texto del 07-oct), más el
  «Atrás» de la barra. Fuera el aviso de cargo de digitalización, «Ver por qué no se puede
  retocar», la pastilla de digitalizaciones y la ayuda «Termina este paso con «Siguiente»…».
- **Estudio**: «Bordados del pedido» ya no va abajo; el desglose por prenda vive sólo en el cierre.
- **Sin bordado** (regla 4 de FLUJO): de 3 se pasa directo a 5 y de 5 se regresa a 3; ya no hay
  pantalla «Sin bordado… pasa directo» (si se apaga el bordado dentro del estudio, quedan
  «Atrás» / «Revisar y cerrar»).
- **Carrito**: fuera «Aplicar el mismo bordado a todas las prendas» (lo hace «Pagar ahora») y el
  aviso «Antes del cobro se define el bordado de N». **Un solo botón según el estado** (decisión
  de Diego del 15-oct): mientras falte un bordado sólo «Personalizar el bordado (N falta)»; sin
  faltantes, «Pagar ahora». **Qué prenda abre «Personalizar el bordado»**: la ÚLTIMA que la
  colaboradora marcó «Lleva bordado» y que sigue sin bordado (p. ej. la bata), aunque marcarla
  haya abierto el estudio y se vuelva al carrito; si no hay tal, la primera pendiente. El botón
  «Personalizar bordado» (desde el 2026-11-30 «Personalizar logotipo») de cada partida sigue abriendo la suya (`ultimaMarcada` ·
  `BotonPersonalizarElBordado`, `SeleccionBordado.tsx`).
- **Hilo de arriba**: fuera la etiqueta «Entrega»; ~~las etiquetas sólo regresan a un paso ya
  pasado; hacia adelante se ven sin acción (decisión de Diego del 15-oct).~~ **Sustituido el 2026-10-21:**
  regresan y adelantan a toda etapa alcanzada o cuyos requisitos ya se cumplen; las demás, apagadas con «Falta: …». Fuera el ámbar
  «Sucursal PRUEBAS · sin confirmar» del pie y su aviso «Cámbiala a tu sucursal» (todo es
  PRUEBAS desde el 06-oct). Bienvenida sin «¿Quién atiende?».
- **Cierre**: fuera el aviso duplicado «Existencia sin verificar» (sigue en la lista del cierre).
  **«Guardar como cotización» se queda**: es la regla protegida del 2026-10-06 (existencia 0).
- **Corregido · D5**: la tela de muestra sin confirmar ahora frena «Levantar el pedido»
  (`bloqueosConPaso`, paso 5 · Pedido), no sólo la campana. El servidor no la juzga porque la
  solicitud no trae la confirmación (`telaDeMuestraNoViaja`). Eval `reglas-confirmacion-de-telas`.
- Código muerto fuera: `CheckDibujado` (Header), resumen de recorte de manga (Paso2Prendas),
  `DetalleDeBordados.tsx`.

## 2026-10-15 · Historial de logotipos del cliente

- **Orden de Diego:** «cuando ya es un cliente registrado y tiene digitalizaciones de logotipos
  previos, quiero que así como el historial de compras, me salga cuál fue el logotipo que utilizó
  por última vez y así consecutivamente, con las fechas de uso de cada logotipo».
- **De dónde sale la fecha:** `pvPedKitLog.logo` (= `cve_logo`) unido a `pvpedidos` por
  sucursal+serie+folio, filtrado por `pvpedidos.cve_cte`; último uso = MAX(`pvpedidos.fechagen`),
  más el número de pedidos distintos. SELECT parametrizado de solo lectura (`SQL_USO_DE_LOGOTIPOS`,
  `bridge/servicio.ts`); rutas `/erp/cliente-logotipos-uso?cliente=` y `/api/v1/logotipos/uso`.
  El texto bordado (`logo = LG006A`) no cuenta como logotipo.
- **4.1 «De los que ya existen»** (`DeDondeSale.tsx`): del más reciente al más viejo, cada uno con
  «Último uso: dd/mmm/aaaa · N pedidos»; el más reciente dice «Último que usó». El que nunca viajó
  en un pedido dice «Sin uso registrado» (nunca una fecha inventada).
- **Historial del cliente** (`ComprasAnteriores.tsx`): sección «Logotipos que ha usado» con la
  misma lista y fechas. Lógica pura en `src/lib/erp/historial-de-logotipos.ts`; eval
  `npm run datos:probar:historial-de-logotipos`.

## 2026-10-15 (noche) · Medida libre del logotipo con límite del bastidor

- **2026-10-15 · Medida libre del logotipo con límite del bastidor** (orden de Diego, pedida
  varias veces: «que en ese menú puedan definir LIBREMENTE un ALTO y ANCHO para cada logo y que
  automáticamente se clasifique… si están sobrepasando los límites de esa posición, ese tipo de
  tela y talla, que no se permita: leyenda en texto ROJO… y no dejar continuar»). En el inspector
  de 4.3 (`MenuDeTamano`) van «Alto (cm)» y «Ancho (cm)» (teclado decimal, punto o coma; la
  proporción del arte sólo rellena el campo vacío). Al escribir: se clasifica con `clasificarMedida`
  → `derivarTamano` (`ManualMedidasEditor.cs:1828-1899`; bordado ≤13 Chico, ≤20 Mediano, más
  Grande), el botón del tamaño se marca solo y el precio cambia; se valida en TODAS las tallas de
  la fila con `cabeEnLaPosicion` (`ValidaMedidaPosicionTalla`, `:2797-2869`; `ValidaMedida`,
  `:599-683`, estricto). Fuera de límite: «No se puede poner {alto}×{ancho} cm en este bastidor: el
  máximo en {posición} talla {talla} es {X}» en `--color-danger-500`, campos en error, «Generar mi
  bordado personalizado» deshabilitado con el motivo, «Para levantar · Medida dentro del bastidor»
  en falta y el cierre BLOQUEA («Medida fuera del bastidor», `cierre.ts`). Talla sin medida del
  ERP: se permite y se marca. La medida se guarda en `arte` (`anchoCm`/`altoCm`, `medidaFijada`,
  `posicionAjuste`), la prenda la dibuja y viaja donde ya viajaba. Lógica en
  `src/lib/medida-libre.ts`; eval `reglas-medida-libre.ts`; e2e `v44-medida-libre`.
  **Una sola fuente (cerrado el mismo 2026-10-15):** el veredicto dentro/fuera se calcula una
  vez con la mejor medida (ERP vivo si contestó; si no, catálogo local) y se guarda en
  `Eleccion.bastidor` con su origen y su máximo (`veredictoDelBastidor`); menú 4.3, «Generar»,
  «Para levantar» y cierre leen ese mismo. Si la viva llega después, el menú lo recalcula
  (`veredictosPorActualizar`) y todo cambia junto. Sólo una medida sin veredicto vigente (p. ej.
  fijada fuera del menú y nunca abierta en 4.3) se revisa contra el catálogo local. Sin revisión
  punto por punto del contorno dentro del aro (`HolguraAro`), igual que el 2026-10-08.

## 2026-10-16 · Catálogo, 4.1, 4.3, carrito y resumen

- **Catálogo: la foto llena su tarjeta sin franjas laterales**, como en la vista ampliada.
  `.prendas-tarjeta__foto` con fondo `var(--tela-fondo)` y `object-fit: contain` (no recorta la
  prenda), `src/components/flujo/prendas-tela.css`; el ancho de columna sale del alto de la foto
  (≈ 0.8 × alto) en `medir` de `Paso2Prendas.tsx`: a 1920×1080, 11 columnas × 2 filas.
- **Sin «Color sin registrar» / «Color sin declarar»** en la tarjeta del catálogo, la hoja de la
  prenda y el renglón del carrito: sin color no se muestra nada ni quedan «·» sueltos.
- **4.1 · sólo el último logotipo.** Con cliente registrado se enseña SÓLO el logotipo usado más
  recientemente (primero de `ordenarPorUltimoUso`) con «Último uso: … · N pedidos»; sin uso, el
  primero de su lista. Nada de lista completa; los demás se encuentran en «De los que ya
  existen» (`DeDondeSale.tsx`).
- **4.3 Tamaño sin «Para levantar · N/M».** El bloqueo por medida fuera del bastidor se queda
  (leyenda roja, «Generar» deshabilitado, el cierre bloquea). 4.3 cabe completo a 1920×1080 sin
  desplazar; menú de 880 px; hover, presión, foco visible, tamaño elegido con barra de acento,
  precio que entra suave; sin movimiento con prefers-reduced-motion.
- **«Editar un logotipo nuevo» al pie del carrito**, fuera del scroll, azul claro fuerte (azure de
  la marca aclarado con blanco al 55 %, borde azure, texto navy; `.boton-logotipo-nuevo`); abre
  el estudio (4.1) como «Personalizar el bordado» (`BotonEditarLogotipoNuevo`,
  `SeleccionBordado.tsx`). Con bordados pendientes manda «Personalizar el bordado (N faltan)»:
  nunca dos azules a la vez.
- **En «¿Así va tu pedido?» no se edita el bordado**: sale `InterruptorBordado` de cada partida
  (`cierre/DesglosePartidas.tsx`); editar el bordado vive sólo en el carrito.
- **Las partidas del resumen van en carrusel**: una a la vez, flechas, deslizar, puntos
  «N / total». Arriba, el mini pedido (prenda, tallas×piezas) con un resaltado que se desliza a
  la partida vista; tocar una la abre. Sólo presentación, montos intactos.
  `e2e/v49-carrusel-del-resumen.spec.ts`.

## 2026-10-16 (segunda vuelta) · Carrito, resultado del logotipo, visor y resumen rápido

- **Carrito: «Editar logotipo nuevo» en lugar del recuadro «Ninguna prenda lleva bordado».**
  Sale el recuadro y su renglón «N de M prendas llevan bordado» (`BordadoParaTodas sinRecuadro`).
  Debajo de la lista, un solo botón «Editar logotipo nuevo»: azure de la marca con 15 % de
  blanco, letras blancas 600, contraste ≥ 3:1 (`.boton-logotipo-nuevo`). Sustituye la entrada de
  la primera vuelta (botón al pie). Con bordados pendientes manda «Personalizar el bordado
  (N faltan)»; nunca dos azules que hagan lo mismo. `e2e/v50-logotipo-nuevo-en-el-carrito.spec.ts`.
- **Resultado del logotipo (4.1), sólo las tres imágenes.** Se quedan «Así llegó / Así lo
  dejamos / Así se va a bordar», más grandes y centradas; se elige tocando la imagen. Fuera:
  «Usando la versión rápida» (y su sello), «Qué hizo el sistema», «No tienes que hacer nada
  más…», «Se manda al sistema…» y el recuadro «Medida» (la medida sigue en la lógica). El zoom al
  2500 % se queda como botón chico «Zoom» con lupa (`ResultadoDelLogotipo.tsx`).
- **Visor de la prenda bordada (4.4 y resumen) a pantalla completa**: pellizco, rueda, doble
  toque y arrastre, zoom hasta 600 %; −, %, + y restablecer flotan dentro de la imagen y siempre
  quedan en pantalla con cualquier alto; vistas dentro del visor; cierra con X o Esc. Sólo para
  mirar: no cambia pedido, arte ni lo que se firma (`paso3/VisorDeVistas.tsx`,
  `e2e/v50-visor-del-bordado.spec.ts`).
- **El resumen «¿Así va tu pedido?» debe abrir y deslizar fluido**: cada partida se repinta sólo
  cuando cambian sus datos; las fuera de vista no se maquetan (`content-visibility`); lo pesado de
  las demás se arma en tiempo libre (`DesglosePartidas.tsx`). Medido con CPU 4× más lenta: abrir
  1.8–3.8 s → 0.8–2.1 s; flecha del carrusel 70–150 ms → 30–60 ms.

## 2026-10-16 (tercera vuelta) · No perder logotipos, confirmar antes de borrar, medida sugerida, sin alarma falsa

- **Con dos logotipos subidos, 4.2 no pierde ninguno.** Apagar una parte no se lleva el logotipo
  «sin posición» que espera en ella; una parte con logotipo colocado siempre se ve encendida;
  encender o elegir una posición exacta nunca escribe encima de otra elección (`paso3/Editor.tsx`:
  `encendidaElegida`, `activar`, `desactivar`, `elegirEspecifica`).
  `e2e/v51-dos-logotipos-no-se-pierden.spec.ts`.
- **Todo el sitio pregunta antes de perder captura** (`ConfirmarAccion`, «Cancelar/Conservar» por
  omisión y la acción en rojo diciendo qué se pierde): perder un logotipo SUBIDO (apagar su única
  parte, «Eliminar», «Reemplazar archivo», reemplazarlo en el selector, «Un texto», «Quitar este
  arte», «X», «Otra foto»: «¿Quitar el logotipo X? Se va a perder el logotipo que subiste»), quitar
  una prenda del carrito (siempre), quitar una talla, descartar el pedido a medias. Bajar con «−» no
  pregunta (no borra el renglón). El «Deshacer» existente se queda.
- **4.3 · medida sugerida y aviso en vez de bloqueo** (sustituye el «bloquea» del 15-oct). Alto y
  Ancho llegan LLENOS con la medida más grande que cabe en el tamaño elegido según su tarjeta
  (`cmDeTamano`) y en el bastidor de todas las tallas, con la proporción real del arte
  (`medidaSugerida`, `lib/medida-libre.ts`); cambiar de tamaño la recalcula mientras nadie escriba.
  Fuera de límite YA NO BLOQUEA: «Generar» habilitado y el cierre no frena «Levantar»; aviso
  persistente «… Puedes continuar, pero Bordados deberá revisarlo» junto a los campos y a Generar,
  que viaja en `Eleccion.medidaFueraDeLimite`.
- ~~**«Entra en X» y el cobro se clasifican por las tarjetas de la posición** (`tamanoPorTarjetas`;
  elección de Diego el 16-oct: 10×6 en pecho izquierdo XS = Mediano). `derivarTamano` sólo si la
  posición no trae cm del ERP (sustituye «clasifica con `derivarTamano`» del 15-oct).~~
  **REEMPLAZADA el 2026-11-04** por «El escalón cobrado sale de la medida con la regla del NT» (al
  final de este archivo).
- **El mini pedido del resumen sólo lleva números**: número de partida + tallas×piezas; el nombre de
  la prenda va en `aria-label`/`title`.
- **Sin alarma falsa de «bordados sin generar».** Tras «Aplicar logotipo a todas las familias», las
  copias de un diseño que el cliente ya vio generado se generan solas en el resumen con el arte ya
  procesado (nunca se re-analiza) y se enseñan antes de firmar (`copias-ya-vistas.ts`,
  `CopiasYaVistas.tsx`). La alarma sólo sale para un arte que nadie ha generado y su toque lleva a
  generarlo. El tap «Generar» del original se conserva; la firma amarra lo mostrado.
- **También preguntan**: desmarcar «Este pedido lleva bordado» con bordados definidos, borrar la
  firma (con trazo), «Quitar del pedido» del express, «Quitar el bordado» del corte de manga, quitar
  un hilo en Hilos (sin Deshacer) y quitar el arte o «Empezar de nuevo» en `/logotipo`. Con
  Deshacer (`MapaDeHilos`) o sin nada que perder, no se pregunta.
- **Tocar la alarma «bordado sin generar»** abre el estudio de esa prenda en «Tamaño», donde está
  GENERAR, nunca en 4.1 Logotipo (`resolver-alarma.ts`, `abrirEnGenerar`).

## 2026-10-16 (cuarta vuelta) · «Al carrito» no te saca de la prenda

- **«Al carrito» se queda en la ficha de la prenda** (sustituye «Al carrito se queda en el
  catálogo»). Agrega, vuela al carrito, limpia las cantidades y confirma ahí mismo («Agregado al
  carrito · N piezas», aria-live, sin robar el foco); no cierra la ficha ni mueve la página. Se
  vuelve al catálogo sólo con «Cerrar» (`Paso2Prendas.tsx`; e2e `carrito-bordado.spec.ts`).
- **El catálogo se queda donde estaba**: al cerrar la ficha regresa con la misma búsqueda, página y
  scroll (ventana y `.armazon__momento`) de antes de abrirla.

## 2026-10-16 (quinta vuelta) · Recodificaciones y textos bordados

- **Logotipo de otra sucursal = recodificación, avisada antes de usarlo.** Al elegirlo del índice
  (4.1): «Este logotipo es de la sucursal X. Se tomará como RECODIFICACIÓN y se cobrará la
  digitalización…», con «Cancelar» / «Usar y recodificar» y si sale autorizado al momento (original
  2017+) o pasa por Diseño (`AvisoDeRecodificacion.tsx`, `evaluarRecodificacion` en
  `lib/erp/recodificacion.ts`; bridge `GET /api/v1/logotipos/:clave/recodificacion`, sólo SELECT).
  En el índice, etiqueta «Otra sucursal».
- **La recodificación se cobra como digitalización** (decisión de Diego; el ERP no la cobra:
  `conocimiento/negocio/recodificacion.md`): LG012A si es bordado, LG013A si es impreso, a precio de
  lista, una vez por logotipo por pedido. Carrito y resumen: «Recodificación de LNxxxx (de sucursal
  X) · digitalización LG012A $…».
- **No se recodifica** un logotipo Cancelado, uno Solicitado de otra sucursal, uno sin imagen ni uno
  de la lista negra `LogosNoRecod`; se dice por qué. Si la sucursal ya tiene la recodificación de ese
  original, se usa esa clave y no se cobra otra vez.
- **Textos bordados: la letra es una de las 16 fuentes reales del ERP para prenda**; el alto sale de
  la fuente (7, 8.5, 10, 10.5, 13, 15, 22 mm). Se QUITA el alto libre 0.4–10 cm (sustituye lo
  definido el 2026-10-06). Validación en el orden del ERP (`revisarTextoBordado`): caracteres de la
  fuente, ancho real Σ anchos + 1 mm ≤ ancho de la posición, mayúscula inicial en fuentes script.
- **Sí hay nombre por pieza**: lista de nombres repartida por talla/pieza que cuadra con las piezas
  de la partida; viaja como pNombres + pNombresPartidas (pvPedNomMod), una fila por pieza.
- **Cobro del texto por pieza**: LG006A (1 texto) / LG007A (textos 1 y 2) con la lista del cliente;
  el Texto 3 queda sin precio declarado (`HUECO_TEXTO_3`) hasta que Sistemas diga con qué se cobra.

## 2026-10-18 · De qué sucursal es cada logotipo

- **La dueña de un logotipo es `pvcatlogotipos.cve_sucursal` en vivo**, no el índice de NORTE. En
  4.1 «De los que ya existen» busca en las 108 sucursales como el NT (`Spu_solLogObtieneLogos`
  acción 3: 200 de esta sucursal + 100 de las demás) y cada renglón dice «De esta sucursal», «De X
  · recodificación», «Cancelado», «En Diseño» o «No recodificable», con filtro Todas / De esta
  sucursal / De otras (`DeDondeSale.tsx`, `lib/erp/logotipos-por-sucursal.ts`). Sin bridge, el
  índice de NORTE de siempre.
- **Digitalizaciones por sucursal**: «N logotipos dados de alta» de la sucursal del pedido y la
  tabla de las 109 sucursales (total, nuevos, recodificados, autorizados, no recodificables, última
  alta), vivo o copia con fecha (`DigitalizacionesPorSucursal.tsx`,
  `npm run datos:logotipos-por-sucursal`); tocar una sucursal enseña sus digitalizaciones.
- **Recodificación de otra sucursal: sólo color, no medidas** (`Usp_VerificaModRecos`): se avisa en
  el aviso de recodificación y en 4.3; NO bloquea la medida libre.
  *(Sustituida el 2026-10-23: tamaño, medida libre e hilos quedan BLOQUEADOS para logos de otra
  sucursal; ver «Recodificación de otra sucursal: sin tamaño ni hilos» abajo.)*

## 2026-10-18 (segunda vuelta) · Atrás desde la firma y la partida que se ve

- **Atrás desde el cierre regresa paso a paso**: 5.2 Firma → 5.1 Pedido → 4.4 Revisar y confirmar →
  4.3 Tamaño. Antes, salir del resumen abría 4.1 y volvía a escanear el arte ya recibido
  (`volverDelCierre` → `enRevision`; la memoria de artes recibidas dura la sesión,
  `SALUDADOS_DE_LA_SESION` en `Editor.tsx`). e2e `v54-atras-desde-la-firma.spec.ts`.
- **El resumen enseña UNA partida flotando al centro** (sustituye «arriba, el mini pedido… con un
  resaltado» y los puntos del 2026-10-16): flecha izquierda · número + descripción + tallas×piezas ·
  flecha derecha; tocar una flecha cambia la partida y su resumen. Pastilla en azul claro intenso
  (azure de marca mezclado con blanco), entra desde el lado de la flecha y flota; sin movimiento con
  «movimiento reducido» (`SelectorDePartida` en `cierre/DesglosePartidas.tsx`). Deslizar el carrusel
  sigue funcionando. e2e `v49-carrusel-del-resumen.spec.ts`.

## 2026-10-18 (tercera vuelta) · 4.3 desplegado y logotipos del catálogo sin imagen

- **4.3 Tamaño sin scroll en la lista de posiciones**: todas las prendas y sus posiciones
  desplegadas por omisión (se pliega sólo la que se cierre a mano); sin tope de alto. La prenda se
  queda a la vista (sticky) y el menú mide por lo menos lo que ella (`--alto-caja-prenda`).
- **«Nota para el taller · pedido Fast» desplegada por omisión**, Fast y la nota lado a lado.
- **Un logotipo del catálogo sin imagen publicada se ve en la prenda** como un recuadro con su clave,
  en su lugar y tamaño (`ImagenConRespaldo` / `LogotipoSinImagen`); antes desaparecía. En el
  buscador, miniatura si existe; si no, el ícono de imagen pendiente.
- **PENDIENTE (Diego lo pide a Sistemas):** la URL del servidor de imágenes del NT (`framework.config`,
  sección «ImagenesPV», `ObtenerRutaLogotipo` → `<sucursal>\<clave>.jpg`). Sin ella no hay imagen
  real de los logotipos de otras sucursales ni de PRUEBAS; el blob de Azure sólo tiene ~5 000 de NORTE.

## 2026-10-19 · Catálogo, logotipos del cliente y cierre

- **«Al carrito» cierra la ficha de la prenda** (sustituye «"Al carrito" se queda en la ficha de
  la prenda» del 2026-10-16; orden de Diego: «cuando le agregue un producto al carrito, que se
  cierre esa ficha automáticamente»). El catálogo vuelve con la misma búsqueda, página y scroll; el
  aviso «Agregado al carrito · prenda · N piezas» lo da el catálogo (aria-live, se apaga solo).
  `Paso2Prendas.tsx` (`catalogo-agregado`).
- **«Logotipos que ha usado» vive en 4.1, no en el catálogo** (sustituye la sección de
  `ComprasAnteriores.tsx` del 2026-10-15). En «¿Cómo nos pasa su logotipo?» se sigue viendo sólo el
  último que usó (2026-10-16); debajo, «Ver los N logotipos que ha usado» plegado, y tocar uno lo
  elige. `DeDondeSale.tsx`.
- **Filtro de género más chico**: Todos / Dama / Caballero / Unisex como píldora chica; el botón
  conserva 40 px de alto. `.prendas-genero`.
- **Sin vistas previas de las copias en el resumen** (sustituye «se enseñan antes de firmar» del
  2026-10-16): tras «Aplicar logotipo a todas las familias», las copias de un arte ya generado se
  marcan generadas solas sin pintar nada (`useCopiasYaVistas`). El plan previo a aplicar
  (2026-10-14) se conserva.

## 2026-10-19 · 4.1 Logotipo: sin recorte y estudio de hilos nuevo

- **La imagen subida en 4.1 (tablet o celular por QR) entra directo al camino automático con sus
  animaciones; no aparece «Marca tu logotipo»** («como quiera ni respeta el corte»). El recorte
  sigue sólo en /logotipo. Sustituye, para 4.1, la entrada del 2026-10-07 «Marca tu logotipo» antes
  del escáner.
- **El estudio de hilos ya no muestra cuatro avisos**: degradado; falta el tipo de logotipo; el NT
  pide la tela de muestra antes de elegir hilos; no se puede revisar el mismo tono que la prenda.
  Las reglas siguen en `src/lib` (alta al NT, evals); sólo dejan de mostrarse. De «Avisos sólo
  medibles» queda el de más de 12 colores.
- **Estudio de hilos rediseñado** en el lenguaje «tela»: medidor animado de hilos identificados,
  espectro de cobertura por hilo (tocar activa, pasar encima resalta), barra de herramientas
  (acercar 1×/1.5×/2× y fondo transparente/claro/navy), renglones escalonados y carrete que gira;
  respeta movimiento reducido. `portal/hilos/SeccionDeHilos.tsx`, `hilos.css`.

## 2026-10-19 · Estudio de bordado: otro logotipo, 4.2 y 4.3

- **«Agregar otro logotipo» NO pregunta la posición**: nace «sin posición» y se coloca en 4.2.
  Sustituye la entrada 2026-10-07 «Agregar otro logotipo → ¿En qué posición va?».
- **4.2 «Dónde va»**: los logotipos van en una tira mini DEBAJO de la prenda; la prenda es la
  protagonista y el panel de partes va compacto. Tocar un logotipo lo toma y se queda tomado: cada
  toque en una parte o punto de la prenda lo pone ahí (un mismo logotipo en varias posiciones).
  Tocar una parte encendida con el logotipo tomado sólo la enfoca: asignar NUNCA borra (regla del
  2026-10-16, se conserva). Para quitar: se suelta el logotipo (tocándolo otra vez o «Soltar») y se
  toca la parte. También se arrastra (dedo o ratón)
  de la tira a la prenda o a una fila. Sustituye la entrada 2026-10-15 «los logotipos flotan al lado
  de la prenda». `LogotiposParaAsignar.tsx`.
- **4.3 Tamaño**: prenda más grande, las 4 vistas en columna a la izquierda (también en iPad) y una
  lupa ×2.5 que sigue al cursor/dedo con los ajustes en tiempo real (`LupaQueSigue.tsx`). Se
  conserva lo del 18-oct (menú sin scroll interno, al menos tan alto como la prenda).

## 2026-10-19 (segunda vuelta) · Imágenes de logotipos de todas las sucursales

- **Se ven las imágenes de los logotipos de PRUEBAS y de las 108 sucursales** (cierra el PENDIENTE
  del 2026-10-18). Fuente: el servidor de imágenes del NT, `http://172.16.0.17/POS/logos/
  <sucursal>/<clave>.jpg` (framework.config «ImagenesPV», dato de Diego), servido por el bridge
  (`GET /erp/logotipos/:clave/imagen`). El PNG limpio del blob de Azure se sigue usando primero
  cuando existe; si no, la del NT, en el buscador, la prenda, la tira del 4.2, el carrito y el resumen
  (`src/lib/erp/imagen-del-nt.ts`, un solo respaldo para toda la app). Sin bridge, sólo el blob y el
  recuadro con la clave (`LogotipoSinImagen`).

## 2026-10-19 (tercera vuelta) · La hoja del pedido (formato de Antonio)

- **El 5.1 «¿Así va tu pedido?» es la HOJA DEL PEDIDO** con el formato de la hoja digital de Antonio
  (`Hoja_Pedido_Digital_UNITAM_S62698`, vista «Resumen visual multicolor · 127 prendas»), que será la
  hoja de UNITAM desde el próximo año. Sustituye el carrusel de partidas del 2026-10-16
  (`DesglosePartidas`); conserva el navegador flotante del 2026-10-18 (número + descripción, flechas,
  azul claro), que ahora lleva a cada prenda en la hoja (`HojaDelPedido.tsx`, `lib/hoja-del-pedido.ts`).
  - Encabezado: cliente, fecha, quien atiende, sucursal, RFC, teléfono, correo.
  - Un bloque por producto (misma descripción): clave, nombre y 4 cifras (total de prendas, prendas $,
    personalizaciones $, total del producto en navy). Cada partida es una variante.
  - Variante: la prenda con sus bordados (frente y espalda lado a lado si lleva en los dos) con el
    **zoom al cursor** de la hoja de Antonio (×1.6 donde está el cursor, «Ampliar»; tocar abre las
    4 vistas); tabla Talla / Precio unitario / Cantidad / Subtotal con **− / + editable** en el
    renglón; tabla Personalización con la miniatura del logotipo (estado, clave, hilos, ancho × alto,
    posición; tocarla la abre en grande), textos y cargos; «Editar esta prenda» con todo lo de antes
    (tallas, listas, logotipo de cada posición, manga, quitar).
  - Tabla final **«Resumen del pedido»**: prendas, personalizaciones (logos, textos, cintas si hay
    monto), cargos de prenda, digitalizaciones, otros, subtotal, IVA y total (+ anticipo/saldo).
  - Cifras de `presentacionDeCobro` (cuadran con el servidor); todo cambio escribe en el pedido y el
    total, el JSON al punto de venta y el PDF se recalculan solos (e2e `v56-hoja-del-pedido`).
  - Colores y letra de la marca (`--tela-*`), no los hex de Antonio. Las cintas no se capturan todavía:
    su presentación queda para cuando exista la captura con el catálogo del ERP.

## 2026-10-19 (cuarta vuelta) · Sin pastilla flotante y todo dimensionado a 1920×1080

- **Se quita la pastilla flotante «1 · descripción» con flechas** (sustituye la del 2026-10-18 y su
  uso como navegador de la hoja): la hoja del pedido ya enseña cada prenda en su sección.
- **Todo cabe a 1920×1080, medido** (auditoría de desbordes, imágenes deformadas y textos cortados en
  catálogo, ficha, índice, resultado, hilos, 4.1–4.4, hoja y carrito): la prenda de la hoja cabe
  entera en su cuadro (2:3 por el alto); la de 4.2 y 4.3 termina arriba de la barra de «Generar»
  (`--alto-prenda-*: calc(100vh - 430px)`); una clave de producto se enseña como es; los nombres del
  catálogo se parten en vez de cortarse.

## 2026-10-19 (quinta vuelta) · La hoja sin nada amontonado

- **El panel del total es angosto y a lo largo** (220–248 px en vez de 280–340): cada concepto de la
  lista arriba y su cifra abajo; los contadores (piezas, logotipos, digitalizaciones) en columna.
  El ancho que suelta es de la hoja de cada prenda.
- **La prenda de la hoja ocupa lo que mide** (columna de 300 px; 240 px entre 1100 y 1400) y las
  tablas se quedan con el resto.
- **La celda del logotipo respira**: miniatura de 132×88, la posición en el renglón de los datos (bajo
  la miniatura se partía en seis renglones). Probado con «Aplicar logotipo a todas las familias».

## 2026-10-19 (sexta vuelta) · Hoja limpia y la cinta de cobro

- **El logotipo en la hoja es SÓLO su miniatura** (156×104, la imagen entera con `contain`; antes se
  cortaba). Sin estado, clave, hilos, medidas ni posición: al tocarla se abre en grande con sus datos.
- **Una sola imagen por prenda: el frente**, con los logotipos como los dejó el cliente. «Ampliar»
  abre las 4 vistas.
- **El desglose de precios es una cinta fija al pie, a todo lo ancho** (sustituye la columna derecha
  del 2026-10-06 y la angosta de la quinta vuelta): lista y contadores, barra de composición del
  total (prendas · bordados · digitalización · IVA, cada tramo crece animado con su monto; señalar
  uno apaga los demás), el TOTAL grande con el saldo, «Desglose» (se abre hacia arriba con subtotal,
  total, anticipo y saldo) y «Simular envío». «Sí, así va» va junto a la cinta. La hoja del pedido
  se queda con todo el ancho.
- **(séptima vuelta) La cinta de cobro va HASTA ABAJO de la hoja y NO sigue al scroll** («no quiero
  que me esté siguiendo por todos lados, es incómodo»). Mismo acomodo; «Sí, así va» junto a ella.
- **(octava vuelta) La miniatura del logotipo abraza al logo**: 60 px de alto y el ancho del propio
  logo (máx. 150), sin aire de sobra. Al tocarla, una ficha compacta (420 px, imagen de 200 px
  ajustada entera) con estado, clave, hilos y medida.

## 2026-10-20 · Upgrade estético (sólo piel, punto de regreso `pre-upgrade-estetico`)

Diego aprobó la auditoría `docs/rediseno/07-auditoria-upgrade.md` y sus cuatro decisiones:
- **D1 · Los montos siguen sin animarse** (regla de DESIGN.md): al cambiar, la cifra sólo se
  resalta un instante; los dígitos no ruedan.
- **D2 · Clima por paso, sutil**: el paso del flujo tiñe apenas la tela y la puntada, siempre con
  navy/azure de marca; ningún color nuevo.
- **D3 · La letra de trabajo es Geist en `tokens.css`** (`--font-family-base`); Montserrat nunca se
  cargó y queda sólo como alias.
- **D4 · Avisos y éxito con los tokens de estado** (`--color-warning-500`, `--color-success-500`,
  `--color-estimado-*`), no con la paleta cruda de Tailwind.
- **Una sola rampa de marca**: las variables de `src/styles.css` (`--primary`, `--azure`, `--ring`,
  `--brand-*`, `--muted-*`…) son mezclas de los tokens; `--azure`/`--ring` son el azure real
  `#1979c3`. Escala única de duraciones (100/140/240/420/700/620 escena/2400 celebración),
  elevación `--elevation-1/2/3` y radios `--radius-control/card/panel/pill` en `tokens.css`.

## 2026-10-20 · Estudio de bordado y posiciones correctas al NT

- **«Dónde va» y «Tamaño» son UN solo sub-paso: «4.2 · Estudio de bordado»** (sustituye 4.2 Dónde
  va y 4.3 Tamaño del 2026-10-15; «Revisar y confirmar» pasa a 4.3). Primero se sube el logotipo
  (4.1) y luego se entra al estudio, con interfaz propia: la prenda en grande sobre un escenario
  navy con luz, las vistas en columna, el muelle de logotipos flotando bajo la prenda y un menú
  compacto con dos pestañas, **Posición** y **Tamaño y ajustes** (indicador que se desliza). Con un
  solo logotipo, al colocarlo el menú pasa solo a sus ajustes. Un indicador en el escenario dice
  **logotipo → posición → tamaño y medida** de lo que se edita. Sin leyendas de explicación;
  GENERAR vive en todo el estudio y se apaga mientras un logotipo espera posición; «Atrás» desde
  el estudio regresa a 4.1. Las reglas del 15/16/19-oct (asignar nunca borra, el logotipo tomado
  se queda tomado, medida libre con aviso, menú sin «Para levantar») no cambian.
  `paso3/Editor.tsx`, `paso3/estudio-de-bordado.css`, `Paso3Bordado.tsx`.
- **Una posición de otra prenda no viaja al NT.** PB 10572 llevó claves de camisa a bata, playera,
  gorra, overol y filipina («Aplicar a todas las familias» antes de 77f8cd8). Ahora
  `posicionCompletaDe` (`claveDeOtraPrenda`) la vuelve pendiente de captura y frena el envío, y el
  bridge revisa cada posición contra `pvuPosicionPrenda` de la clase del modelo antes de ejecutar
  `Usp_InsPedidoPv` (422 «posiciones»). Eval `reglas-posicion-completa`.
  **Pendiente:** el NT filtra también por `Id_TipoPrenda` (el bridge, por clase), y `0803OO`
  «IMPRESO … LADO IZQUIERDO» vive en la sublínea 03 (bordado): decisión de producto.
- **(segunda vuelta) El estudio, vivo y centrado.** El escenario navy se mueve: dos luces que
  derivan, un brillo que gira y dos hilos discontinuos que corren por el fondo (sólo transform /
  opacity; quieto con movimiento reducido). La prenda va centrada de verdad (dos orillas iguales;
  vistas a la izquierda, indicador a la derecha). **La prenda es el mapa:** cada bordado puesto
  trae una «×» (al pasar o en el enfocado) que lo quita con la regla de apagar su parte —pregunta
  si se pierde un logotipo subido— y «Deshacer»; cada posición libre, al acercarse, enseña «+
  Agregar aquí · {posición}» con el logotipo tomado y su punto marcado, y tocarla lo pone ahí.
  e2e `v57-estudio-prenda-interactiva`.
- **(tercera vuelta) Estudio de hilos sencillo y formal** (sustituye el rediseño del 2026-10-19:
  «no me gusta nada… mantenlo lo más simple pero high end»). Fuera la costura animada del borde de
  arriba, el punto que late, el medidor grande, el espectro de cobertura, la barra y los
  porcentajes por hilo y el carrete que gira. Queda: título, la cuenta n/12 del ERP, la imagen con
  sus herramientas y la ficha de hilos (muestra, clave, nombre y nivel Exacto/Cercano/Revisar/A
  mano) con el catálogo para agregar.
- **2026-10-20 · «4.3 Revisar y confirmar», las prendas al frente.** Fuera de 4.3 el control
  «Arrastra la luz para ver el brillo del hilo» y el botón «Comparar con el original» (la luz queda
  fija y se ve el bordado realista). La prenda recién editada es lo grande y va centrada: con una,
  una tarjeta al centro con la foto a todo el alto; con varias, rejilla centrada (2 → dos columnas,
  3 → tres, 4 → 2×2, más → automáticas), cada foto tan grande como quepa a 1920×1080 sin scroll de
  página y con la barra «Cambiar algo» / «Ver desglose y firmar» siempre visible. El aviso «Esta
  previsualización compone…» se queda (placeholder honesto), en una línea discreta.
  `Modelado.tsx`, `revisar-y-confirmar.css`.
- **2026-10-20 · «Aplicar logotipo a todas las familias» sin doble verificación** (sustituye el
  plan previo a aplicar del 2026-10-14/15: «quita la doble verificación; si le pico, que se
  aplique a todas y correctamente, y rápido, sin trabar la pantalla»). Un toque aplica directo,
  sin plan ni «Aplicar» que confirmar. La lógica por familia NO cambia: cada familia recibe la
  posición equivalente de SU catálogo del ERP y la que no tiene equivalente queda «elige
  posición» con su motivo. El pedido se escribe en una sola actualización (`aplicarBordadoATodas`)
  y ya no se replica dos veces (plan + aplicar). Lo que decía el plan sale DESPUÉS como resultado
  («Aplicado en N prendas · …» y una línea por familia), en un renglón reservado, sin cascada
  animada y sin bloquear. `cierre/InterruptorTodasLasFamilias.tsx`.
- **2026-10-20 (cuarta vuelta) · Todo dentro del Estudio de bordado.** La «×» ya no se ve sobre la
  prenda: el **clic derecho** (o mantener presionado en la tablet) sobre un bordado abre un mini
  menú —Tamaño y ajustes · Cambiar posición · Reemplazar archivo (arte del cliente) · Quitar—.
  «Cambiar posición» abre una ventana con las posiciones libres de la prenda; «Reemplazar archivo»
  abre el mismo 4.1 (QR, índice de UNITAM o subir) en una ventana encima del estudio y al terminar
  regresa a los ajustes de esa posición. «Eliminar» sale del inspector (vive en el clic derecho).
  En el menú del tamaño, **Posición** (sus acciones) y **Técnica** van plegadas por omisión. Fuera
  el indicador «logotipo → posición → tamaño» del escenario (el muelle de abajo ya lo dice).
- **2026-10-20 · 4.1: una sola imagen y su fondo** (sustituye, en el pedido, «el cliente elige la
  imagen que viaja al NT» del 07-oct y «sólo las tres imágenes» del 16-oct). Al terminar el ajuste se
  enseña UNA imagen, siempre sin fondo, y arriba los fondos del estudio de hilos: Transparente ·
  Claro · Oscuro. El elegido es el arte que continúa (prenda, PDF, alta al NT): claro y oscuro
  componen el logotipo sobre blanco o el navy de la marca (`arte.fondoFinal`, `arte.fondoBase`,
  `Logo.tsx`). La ruta suelta /logotipo conserva su pantalla.

## 2026-10-21 · Tallas que se ofrecen

- **2026-10-21 · Una talla sin precio por talla en el ERP no se ofrece** (Diego aprobó «continúa con
  todo lo que propones», que incluía «quitar tallas sin precio IV00108»; caso PLCSTPCJ6316C en XS).
  Si el modelo tiene SKU en IV00108, sólo se ofrecen las tallas con su propio SKU ahí (modelo de 13
  caracteres, o su prefijo de 10). Un modelo sin ningún SKU en IV00108 conserva todas sus tallas
  (cobra con la Lista OFICIAL). La talla no se borra del catálogo: sigue para el historial, «Comprar
  otra vez» y el aviso «La talla X no existe en este modelo». Aplica en Prendas, su hoja de
  cantidades, «Agregar talla» y al cambiar de modelo. 573 combinaciones escondidas en 274 prendas.
  `tallaSeOfrece` / `tallasQueSeOfrecen` en `catalogo-oficial.ts`; eval `reglas-talla-sin-precio-erp`.

## 2026-10-21 · Catálogo, estudio, buscador, etapas y firma

- **2026-10-21 · El catálogo llega ya cargado.** «Cuando apenas se muestra, se jala la pantalla, se
  actualizan los modelos disponibles; ese proceso se hace antes y en background, para que al llegar
  al catálogo no se vea ese jalón ni cómo se actualizan los modelos.»
- **2026-10-21 · «TODOS» empieza por lo más vendido, y hay más clasificaciones.** «En "TODOS" que ahí
  se encuentren las piezas más vendidas… MÁS VENDIDOS, y otras clasificaciones que inciten al cliente
  a conocer más sobre los productos, como un marketing pasivo.» El ranking sale de las ventas reales
  de los últimos 6 meses en el ERP (`uso-reciente-6m.json`); sin dato no hay ranking (placeholder
  honesto). Ninguna clasificación sin dato real detrás.
- *(Corregida el mismo 2026-10-21, ver «Más posiciones dentro de cada principal» abajo.)*
- **2026-10-21 · Posiciones del estudio** (sustituye el «top-5 + Más posiciones…» del 2026-10-15).
  PRIMERO las posiciones principales: espalda, pecho derecho, mangas, cuellos, puños, etc. SEGUNDO,
  «Más posiciones» enseña SÓLO las 3 sub-posiciones más utilizadas en los últimos 6 meses. TERCERO,
  hasta abajo, después de esas 3, el renglón «Más sub posiciones»: al tocarlo salen todas las demás
  sub-posiciones de cada posición principal.
- **2026-10-21 · Buscador de logotipos de UNITAM más grande.** «Haz un poco más grande la
  previsualización de cada logotipo; la barra para darle abajo se ve muy chiquita y se batalla para
  ver los logotipos.»
- **2026-10-21 · La barra de etapas lleva hacia atrás y hacia adelante.** «Si le pico a una etapa,
  que nos regrese o nos adelante hacia ese punto… para poder navegar por todo el proceso más fácil.»
  Adelantar nunca da por hechos el consentimiento, la firma ni la confirmación (6 taps intocables).
- **2026-10-21 · Firma minimalista y PDF del pedido.** *(La parte del PDF —«hasta arriba, la opción de descargar el PDF del pedido»— quedó **sustituida el 2026-10-23**: ya no se descarga desde la pantalla; la casilla → firma → continuar sigue.)* «Que se vea más minimalista y acomodado: la
  casilla arriba, luego abajo la firma y luego ya continuar; hasta arriba, la opción de descargar el
  PDF del pedido con la hoja del pedido resumida.» Antes de firmar, el PDF dice «Sin firmar».

## 2026-10-21 (segunda vuelta) · Posiciones por principal, subir en el estudio, rapidez e hilo por prenda

- **2026-10-21 · «Más posiciones» dentro de cada posición principal** (corrige el botón único de la
  mañana). «Como en el punto de venta con el clic derecho»: cada principal (Espalda, Pecho derecho,
  Pecho izquierdo, Manga derecha, Manga izquierda, Cuello derecho, Cuello izquierdo) con su botón de
  encendido; debajo, SU botón «Más posiciones» con las más usadas de ESA principal —**6 en Espalda,
  3 en las demás**— y ahí mismo «Más sub posiciones», que despliega TODAS las de esa principal.
  *(Cantidades sustituidas el 2026-10-23: 2 por posición y luego «Más subposiciones».)*
- **2026-10-21 · «Subir nuevo bordado» en el estudio:** subir desde ahí un logotipo nuevo y ponerlo
  en la prenda para verlo, sin reemplazar a los que ya están.
- **2026-10-21 · Menos de 3 segundos** desde que se sube la imagen hasta entregarla tratada; las
  animaciones se aceleran si hace falta.
- **2026-10-21 · Color de hilo del bordado por prenda**, en «Editar esta prenda» de la hoja del
  resumen: escoger del catálogo de hilos un hilo nuevo, ver la imagen con ese color y dejar dicho
  qué hilo es (nombre y clave).

## 2026-10-21 (tercera vuelta) · El pedido llega fiel al NT

- **2026-10-21 · «Que todo, TODO, llegue correctamente al NT»**, con orden de probar en el NT y corregir
  sin parar por autorizaciones. `Usp_InsPedidoPv` pasó a v4.3 (respaldo de cada paso en `docs/erp/`) y
  ahora recibe SuperFast (`paquete`), observaciones del pedido y nota para el taller, domicilio de
  entrega, observación del logotipo, texto bordado con su cobro (LG006A/LG007A, `ruta`), nombres
  (`pvpednombre` + `pvpednommod`), digitalización ligada (`pvpeddigit`), recodificación de otra
  sucursal (`Spu_SolLogGeneraRecodificacion`, clave nueva e imagen copiada) y posiciones del logotipo.
  Fecha de entrega = hoy + días hábiles del plazo. Verificado: PB 10583, 133 de 133 campos iguales
  (`docs/erp/AUDITORIA-PEDIDO-NT-2026-10-21.md`).

## 2026-10-23 · Junta con Sistemas: contorno de 8 puntos, partidas, estudio de bordado

- **2026-10-23 · Contorno del logotipo en ≤8 puntos, idéntico en pantalla y en el NT.** El recorte
  que ve el cliente es el mismo polígono de máximo 8 puntos (`spu_LimitePuntosManualMed_Sel`) que
  llega a `pvuPuntContornoImgLogo`, en el lienzo de 500 del NT (centro 250,250, px/cm por aro), por
  `Usp_InsPedidoPv` v4.4 → `spu_pvuPuntContornoImgLogo_Ins`. Las recodificaciones llevan los puntos
  del original. Tabla de coordenadas visible bajo el resultado. `conocimiento/logotipo/12-contorno-del-nt.md`.
- **2026-10-23 · Digitalización = UNA partida** DIGITALIZACIO en pvpedmod (cantidad = logos), como
  el NT; pvpeddigit sigue listando cada logo.
- **2026-10-23 · Partidas = modelo + precio unitario** (se confirma lo vigente; otro precio = otra
  partida); cada bordado/texto lleva el num_part de su partida.
- **2026-10-23 · `_explicacion` en cada nodo del JSON** y diccionario del JSON
  (`docs/erp/diccionario-json-pedido-pv.md`): qué es cada dato, obligatorio u opcional, máximo de
  caracteres, columna del NT. El armado avisa y bloquea si un dato no cabe (agente 15, refLogo 10,
  cveIva/cveEntrega 2).
- **2026-10-23 · Observaciones como el NT:** leyenda primero, notas después tras línea en blanco.
- ~~**2026-10-23 · Solicitud de logotipo antes de finalizar:**~~ **(Sustituido el 2026-10-24: se quitó, «fue error, no va».)** con logo nuevo, «Levantar el pedido»
  queda bloqueado hasta cerrar la solicitud (resumen + botón); si el logo cambia, se reabre.
- **2026-10-23 · Alarma al salir del estudio de bordado** («¿Seguro que quiere salir…?», con el paso
  y que se pierde la personalización); el atrás regresa un subpaso, nunca un proceso de más.
- **2026-10-23 · La lupa se queda sobre el logo**; las opciones del logo se abren sólo al tocar.
- **2026-10-23 · Recodificación por cambio:** cambiar escala o hilos de un logo existente es una
  NUEVA recodificación (y se cobra como tal).
- **2026-10-23 · Recodificación de otra sucursal: sin tamaño ni hilos.** Las opciones se ven pero
  deshabilitadas en gris con el motivo (si cambiaran, sería digitalización nueva).
- **2026-10-23 · Puntos verdes activos por defecto:** todos los del frente; en espalda las 3
  principales, animados. Se puede arrastrar el logo desde la bandeja a cada punto.
- ~~**2026-10-23 · «Más posiciones»:** por posición, sus 2 subposiciones más usadas y un tercer renglón
  «Más subposiciones» con todas las de esa posición en ESA prenda, por popularidad real de la prenda
  (pvPedKitLog, 6 meses). Sustituye «6 en Espalda, 3 en las demás» del 2026-10-21.~~
  **Sustituida el 2026-10-26** (abajo): una sola subposición.
- **2026-10-26 · «Más posiciones» = la subposición más usada.** «En "Más posiciones" solo quiero ver
  la subposición más popular o más usada, tomándolo del registro histórico de prendas y ventas: cuál
  es la posición que más se utiliza para esa prenda, en esa talla, de ese modelo y ese tipo de tela.»
  Cada posición principal enseña UNA (`TOPE_MAS_POSICIONES = 1`); «Más subposiciones» sigue plegado
  con todas. Popularidad: pvPedKitLog 6 meses por modelo + talla → modelo de 13 → genérico de 10 →
  general (`usosDePosicionEnLaPrenda`). Hueco declarado: `pvPedKitLog.clave` no trae talla (13
  caracteres), así que hoy el nivel más fino con dato es el modelo de 13.
- **2026-10-26 · Sólo las posiciones de ESE tipo de prenda.** «Personalizando una CAMISA me salió una
  posición para BATA.» Revisado: no se cuela ninguna de otro tipo (`reglas-posiciones-solo-de-la-prenda.ts`);
  en la camisa el ERP llama «bata» al canesú. El nombre del ERP no se toca; bajo la subposición con
  «bata» se enseña su especificación del ERP («CAMISA: … EN LA BATA DE LA CAMISA»).
- ~~**2026-10-23 · Leyenda roja de medida máxima** por posición según modelo y talla
  (pvuPosicionPrendaDetalle); sin dato, «pendiente».~~ **SUSTITUIDA** el mismo día por «Estudio limpio» (abajo).
- **2026-10-23 · Estudio de arreglo de bordado:** con el logo ya subido, regresar a 4.1 o «Corregir algo»
  abre una sola pantalla sin scroll: logo grande a la izquierda; a la derecha FONDO primero (sin fondo /
  blanco / oscuro), recortar o girar, medida, hilos; «Guardar cambios y volver al estudio» y «Subir otro
  logotipo». Lo guardado se queda en la elección hasta el cierre; salir con cambios pregunta.

## 2026-10-23 (segunda vuelta) · Catálogo, arrastre y restricciones que se ajustan solas

- **2026-10-23 · Catálogo sin «Tallas 2X a 4X», «Manga larga» ni «Manga corta»;** queda «Más
  vendidos». La manga se busca escribiéndola.
- **2026-10-23 · Las restricciones las ajusta el sistema, nunca detienen.** «Tamaño y ajustes» y
  «Generar» siempre abren y avanzan; un logotipo sin posición se coloca solo en la primera parte
  libre y se dice dónde. Si el logotipo rebasa la medida máxima de la posición, se ajusta solo al
  máximo (conservando proporción) y lo dice en una línea; de otra sucursal no se toca y sólo avisa.
  Ningún botón apagado sin su motivo a la vista.
- **2026-10-23 · Todos los puntos verdes principales** visibles por defecto (pechos, cuellos,
  mangas y, en manga larga, puños), cada uno donde realmente cae el logo en ese modelo.
- **2026-10-23 · Arrastre visible:** el logo sigue al dedo, el punto destino reacciona y al soltar
  el logo aterriza en el punto.
- **2026-10-23 · Acercamiento en posiciones chicas** (cuello, manga, puño): la cámara va a la zona,
  el logo queda de frente sobre la tela a su escala, y «Ver prenda completa» regresa.
  *(Ajustada el 2026-10-30, abajo: al SOLTAR en manga o puño la cámara se acerca y regresa sola.)*
- **2026-10-23 · Manga no es puño:** la MANGA va a la altura del hombro y el PUÑO en la muñeca;
  cada uno con su punto, su nombre («Puño derecho», nunca «Manga derecha») y su posición del ERP.
  Soltar en el puño lo pone en el puño aunque la manga ya lleve logo, y viceversa (e2e v62).
- **2026-10-23 · Notificaciones de restricciones:** cuando el sistema ajusta o coloca algo solo
  (medida máxima, logo de otra sucursal, colocación automática, «aplicar a todas»), sale un aviso
  breve (~1.8 s) «Restricción identificada · …» y queda guardado en la lista de la campana, sin
  repetirse. Una sola API: `notificar({ tipo: "restriccion", texto })` en `src/lib/notificaciones.ts`.
- **2026-10-23 · Sin números de paso:** se quitó el chip «4.1 · Logotipo» / «5.1 · Pedido» junto al
  logo de unitam en todas las pantallas. Se quedan la tira de subpasos del estudio y
  `<html data-paso-del-flujo>`.
- **2026-10-23 · Hoja del pedido, «Editar esta prenda»:** el color de hilo de cada logotipo es una
  tabla con el formato de las de arriba (logotipo · posición, color, clave IRIS, cambiar); cada
  logotipo se puede quitar con confirmación (si era el único, la prenda queda sin bordado y lo dice).
- **2026-10-23 · «Aplicar a todas»:** bajo el interruptor no sale texto; lo que no se aplicó o se
  ajustó en cada prenda sale en SU ficha, en rojo pequeño (p. ej. «En esta prenda no se aplicó
  Puño derecho: es de manga corta»). Un puño no se pone en manga corta ni sin manga.
- **2026-10-23 · Atrás = un paso, esté donde esté:** el atrás (navegador, flecha o «Atrás») regresa
  exactamente al paso anterior o cierra la capa abierta; con una pregunta «¿seguro?» abierta, atrás
  la cancela (e2e v62-atras-un-paso).
- **2026-10-23 · El logo del QR se confirma antes del estudio:** cuando llega por el relevo del
  QR, sale «¿Así está bien?» con el logo en grande y dos botones: «Sí, continuar al estudio» y
  «Subir otro logotipo» (vuelve al código sin perder nada más). No es un toque de la cadena legal
  (`paso3/Logo.tsx`, e2e v63-qr-confirmar-logo).
- **2026-10-23 · Gorra fuera de «aplicar a todas»:** una gorra (clase `PT_GORRA`) no recibe
  bordados de «aplicar a todas»; su ficha dice en rojo «En esta prenda no se aplicó la
  personalización: es gorra» y el aviso va a la campana (`esGorra` en `bordado-para-todas.ts`,
  e2e v43-todas-las-familias-gorra). Sustituye a la regla del 2026-10-15 de darle su frente.

## 2026-10-23 · Hoja de cierre del pedido

- **2026-10-23 · Sin descarga del PDF del pedido en el cierre.** Se quitó el botón «Descargar PDF
  del pedido» de arriba de la firma (5.2). El generador (`DescargaHojaResumida.tsx`, `src/lib/pdf/`)
  se conserva en el código, sin montar; el PDF del comprobante tras levantar no cambia.
- **2026-10-23 · Sin «¿Dónde se entrega?».** Por ahora sólo es venta en sucursal: se quitó
  TIENDA/DOMICILIO de «Cobro y levantar». El pedido viaja al NT como recoger en sucursal
  (`entrega.tipo = "TIENDA"`, `recogerEnSucursal = "S"`, sin domicilio); un borrador que traiga
  domicilio se regresa a sucursal al entrar al cierre, y ninguna validación pide domicilio.
- **2026-10-23 · «¿Cuánto deja hoy?», «¿Cómo le avisamos cuando esté listo?» y «Qué se cobra hoy»
  más chicos:** pregunta al tamaño de la de la firma, cobro en dos renglones (anticipo/total, tarjeta,
  queda a deber) y campos de WhatsApp/correo de 48 px. Misma función. Las «Solicitudes de
  logotipo» no se tocan.

## 2026-10-23 · La marca de UNITAM, más grande y en más lugares

- **2026-10-23 · Logo de unitam más grande y presente** (orden de Diego: «Haz más uso del logo de
  unitam… MÁS GRANDE… esta es SU página y quiero que se sienta así»). Un solo componente,
  `MarcaUnitam.tsx`, con el mismo `logo-unitam.png` recortado a su tinta
  (`public/logo-unitam-ajustado.png`, sin redibujar ni recolorear). Encabezado de la tablet: 52 px
  de tinta (antes ~15). Va grande en la bienvenida (sin pedido a medias) y en la página del celular
  que abre el QR; firma al pie del QR de la tablet (`/logotipo` y `LlegaDelCelular`), encabeza el
  comprobante tras levantar y las pantallas de error/404. Sólo existe la versión navy: sobre fondo
  oscuro va en placa clara (`sobreOscuro`), nunca una versión clara inventada.
## 2026-10-23 · Hoja «¿Así va tu pedido?» (cierre)

- El resumen de arriba que va tejiendo el pedido (cliente · prendas · bordado · total) se ve, en el cierre, con el formato de las cifras de la ficha de cada prenda: tabla con líneas, rótulos en versalitas tenues, cifra navy y el total en su celda navy (`hoja-del-pedido.css`, bajo `.armazon[data-clima="cierre"]`). Mismos datos y la misma navegación.
- Salen del cierre la pastilla «Pedido PB · folio al levantar EV… PROVISIONAL» y las pestañas «Pedido · Firma · Cobro y levantar». Se avanza con «Sí, así va»/«Continuar» y se regresa con «Atrás» o la flecha; firmar y levantar siguen siendo sub-pasos propios. El folio provisional sigue sellando la evidencia.
- **2026-10-23 · Los puntos verdes no se esconden y el logotipo puesto se arrastra.** En cada vista
  (frente, espalda, laterales) se ven SIEMPRE todos los puntos principales que esa prenda tiene en
  esa vista (mangas, puños, espaldas, pechos), ocupados o no: libre = verde latiendo; ocupado = anillo
  verde quieto bajo su logotipo. Un logotipo ya puesto se agarra sobre la prenda y se arrastra a otro
  punto de la misma vista: se muda con todas sus decisiones (tamaño, hilos, fondo) a la posición
  exacta del ERP de ese punto, con la misma animación que el arrastre desde la tira. Si el destino ya
  tiene logotipo, los dos intercambian lugar. Manga = hombro y puño = muñeca se conservan.
- **2026-10-23 · Banco de logotipos y tira de prendas en el estudio.** El tope de logotipos pasa de 3
  por prenda a **10 por pedido** (`MAX_LOGOTIPOS_POR_PEDIDO` en `src/lib/banco-de-logotipos.ts`, único
  lugar). Los logotipos subidos (subir, QR —con su «¿Así está bien?»— o índice del NT) forman una sola
  bandeja para todo el pedido: en el estudio se ven todos, los de otra prenda con «De otra prenda · no
  va en ésta», y se arrastran o tocan hacia los puntos de la prenda que se edita. Arriba del estudio va
  la tira de las prendas que llevan bordado (miniatura, nombre corto, cuántos logotipos lleva); tocar
  una cambia la prenda que se edita sin perder lo de las demás. Una prenda sin logotipo en un pedido
  que ya tiene banco abre directo en «Dónde va». «Aplicar a todas» sigue como opción, nunca
  automática. Entrada directa: `abrirEstudioEn(partidaId)` abre el estudio en esa prenda desde
  cualquier pantalla. El JSON al NT no cambia de forma.
- **2026-10-23 · El botón azul del carrito en cada ficha de la hoja.** Cada ficha de prenda de
  «¿Así va tu pedido?» lleva el mismo botón azul del carrito (`BotonPersonalizarPartida`),
  «Personalizar esta prenda» (desde el 2026-11-30 «Personalizar logotipo», ver esa fecha). Abre una ventana casi a pantalla completa con el estudio de bordado de
  ESA prenda nada más (`cierre/EstudioDeLaPrenda.tsx`). «Listo» cierra y se queda en la hoja, en la
  misma ficha; la X, Escape y el atrás del navegador cierran también y, si hubo cambios, preguntan
  («Descartar» deja la prenda como estaba). Totales del servidor y firma caída como en todo cambio de
  bordado. «Generar» sigue siendo un toque explícito. El «Editar» general del resumen no cambia.
- **2026-10-23 · El estudio de bordado a 1920×1080.** (1) El logotipo que sigue al dedo (desde la
  tira o moviendo uno puesto) se ve a la escala con la que caerá en la prenda —cm → px de la foto en
  ese momento—, sin marco ni deformarse (`--fantasma`, `anchoEnPantallaPx` en `Editor.tsx`). La foto
  de la prenda llena el alto del escenario (orillas de 20 → 8 px). (2) Sobre la foto ya no va ninguna
  etiqueta: ni «talla · posición» ni «posición · tamaño · medida»; esa información vive en el panel
  derecho. Se quedan pantalla completa y «Ver prenda completa». (3) «Tamaño y ajustes» cabe entero
  sin tapar «Generar»: espacios compactos y avisos en una línea (el texto completo al tocarlo); si aun
  así no cabe, la hoja del panel se desplaza por dentro. Esto sustituye, sólo como último recurso,
  «menú sin scroll interno» del 18-oct. e2e `v64-estudio-a-escala.spec.ts`.
- **2026-10-23 · Los hilos a escala de 1920×1080.** «Todos los elementos se ven muy grandes y no
  caben en la página.» El estudio de hilos (subir el logotipo → hilos, el mismo en el ajuste y el
  paso 3) cabe completo en la laptop sin desplazar la página: imagen del logotipo y sus colores a la
  vez, ficha técnica, catálogo y «Continuar» visibles. Tipografía y espacios de la escala del
  sistema (títulos `lg`/`base`, textos `sm`/`xs`), muestras de 32 px en la ficha y 24 px en el
  catálogo, catálogo de seis por renglón; la ficha (hasta 12 hilos) y el catálogo desplazan por
  dentro. Blancos de toque en 44 px. Bloque «A ESCALA DE 1920×1080» al final de `hilos.css`.
  e2e `v65-hilos-caben-1920.spec.ts`.
- **2026-10-23 · Estudio limpio, imán y panel completo (1920×1080):** sin leyenda roja por fila (el ajuste
  automático a la máxima y su aviso a la campana se quedan); NADA encima de la previsualización salvo pantalla
  completa, «Ver prenda completa» y los puntos verdes (el punto sin coordenada no se pinta; queda como dato en
  `data-espalda-pendiente`); arrastre con imán: soltar a ≤ 60 px del punto cae en él, el punto se ilumina al
  entrar a su radio, soltar lejos regresa con animación, sin arrastre nativo de <img> ni selección de texto;
  «Tamaño y ajustes» se recorre completo de arriba a abajo.
- **2026-10-23 · Regla del arrastre:** desde la bandeja, a un punto libre AGREGA esa posición aunque el mismo
  logotipo ya esté en otro punto (también de la misma fila); a un punto ocupado REEMPLAZA el logotipo del
  destino. Arrastrar un logotipo ya puesto lo MUEVE; a un punto ocupado, los dos se intercambian.
- **2026-10-23 · Ventana real de Diego ≈ 1536×730 (Windows al 125 %):** «Tamaño y ajustes» arranca arriba y se
  recorre completo; foto, bandeja y menú caben sin quedar detrás de «Generar» (v65 a 1920×1080, 1920×950,
  1600×780 y 1536×730).
- **2026-10-23 · Personalización 1, 2… en la hoja final.** Cada prenda personalizada a mano con un
  juego distinto (logos + posiciones + tamaño + medida + hilos) es una PERSONALIZACIÓN, numerada por
  aparición en el pedido; dos prendas con el mismo juego son la misma. Las prendas sin personalización
  propia muestran interruptores excluyentes «Aplicar personalización N» con la miniatura de sus logos:
  prender aplica ese juego con las reglas de familia (reparto, manga corta sin puño, gorra excluida,
  ajuste a la medida), cambiar lo sustituye, apagar lo quita. Las personalizadas a mano sólo dicen
  «Personalización N» y no se tocan. «Aplicar logotipo a todas las familias» aplica la Personalización 1
  sólo a las que no tienen propia. Se recalculan cargos y JSON, se tira la firma, leyendas rojas a la
  campana. `personalizaciones-del-pedido.ts`, `PersonalizacionesDeLaPrenda.tsx`, e2e
  `v63-hoja-personalizacion-1-y-2.spec.ts`.

## 2026-10-23 · El resumen de arriba, con el formato de la hoja en todo el proceso

- «El estilo del encabezado con el resumen del pedido que se iba cosiendo, pero que sustituiste en la
  hoja del resumen del pedido: así ponla SIEMPRE, a lo largo de todo el proceso, desde el inicio; que
  sea igual que esa del final.» El hilo del encabezado (Cliente · Prendas · Bordado · Total) es, en
  todas las pantallas (bienvenida, cliente, catálogo, carrito, estudio, cierre, comprobante), la tabla
  con líneas del cierre: rótulos en versalitas tenues, cifra navy, Total en su celda navy y el paso en
  curso con línea azure; sin cuerda, ojales ni balanceo. Una sola hoja de estilos (`styles-tela.css`);
  salió la copia que vivía sólo en el cierre (`hoja-del-pedido.css`). Mismos datos y botones.
- En la bienvenida, sin pedido, «Aquí se irá cosiendo el pedido» va en el mismo marco (línea
  punteada) con el rótulo en versalitas tenues.

## 2026-10-23 (noche) · Recorte automático preciso al NT (opción B)

- **2026-10-23 · Opción B del recorte, sin esperar a Sistemas.** La plataforma manda el recorte
  preciso del logotipo de 3 a 50 segmentos (antes, 8 envolventes) por `spu_pvuPuntContornoImgLogo_Ins`
  vía `Usp_InsPedidoPv` v4.5. Ancho y alto salen de ese recorte con la regla del NT; AnchoX/AltoY
  (Diseño) no se tocan. El aro sigue la regla del 2026-10-02. Respuestas de Diego: el límite de 8
  fue por las colaboradoras (no técnico); los puntos no llegan a Wilcom; se permite reescribir el
  contorno del original al recodificar. Recodificados: se re-recortan desde la imagen del original
  sólo si su recorte es malo (sin puntos, < 4 segmentos o caja > 0.5 cm fuera del catálogo).
  Bandera `CONTORNO_PRECISO` (apagada = 8 envolventes). Probado: PB 10591 (PB445 20/20, PB446 5/5).
  `conocimiento/logotipo/13-estrategia-recorte-automatico.md`.

## 2026-10-24 · Hilos más chicos, estudio más grande y acercamiento al soltar

- **Estudio de hilos del pedido (4.1), más chico:** el estudio se centra (1 280 px), el logotipo y
  las listas bajan de alto y la ficha y el catálogo van lado a lado, para que todo —incluido
  «Siguiente: dónde va»— quepa a 1920×1080 sin desplazar. Sólo en el pedido; `/logotipo` conserva su
  escala. `hilos.css` (bloque «EN EL PEDIDO, MÁS CHICO»).
- **Botones navy lisos, sin degradado:** «Agregar ####» y «Siguiente: dónde va» del estudio de hilos
  y «Agregar otro logotipo» son el navy de los demás botones (`.tela-boton-hilo`).
- **«Siguiente: dónde va» grande:** 56 px de alto y 300 px de ancho mínimo, como el botón grande del
  sitio.
- **Sin «N de 10 logotipos del pedido» ni la tira «Arte del cliente»** debajo del 4.1. Sustituye la
  entrada «La cuenta de logotipos dice los que hay» (2026-10-15 noche). `Editor.tsx`.
- **Estudio de bordado:** la previsualización es más alta (+32 px) y más ancha (escenario de 1 060
  px), centrada; el menú de Posición y Tamaño y ajustes mide 620 px y crece con el escenario.
- **«Tamaño y ajustes» completo:** ningún aviso va en una línea con «…» (sustituye esa parte del
  2026-10-23) y los textos chicos suben a la letra mínima del sistema; Fast y nota siguen lado a lado.
  `estudio-de-bordado.css` (bloque 2026-10-24).
- **Acercamiento al soltar:** al arrastrar un logotipo a un punto, la vista se acerca a esa posición
  (×1.7) y, a los 1.6 s, la misma animación regresa a la prenda entera. Con movimiento reducido no hay
  animación. `Editor.tsx` (`pulsoDeLente`). e2e `v66-hilos-y-estudio-mas-grande.spec.ts`.

## 2026-10-24 (tarde) · A la pantalla real de Diego (1536×730 y 1920×950)

- **Lo de la mañana valía sólo de 1600×900 para arriba**; la laptop de Diego al 125 % le da al
  navegador ≈ 1536×730 y no le llegaba. Ahora todo vale desde 1200 px de ancho y en ventanas bajas.
- **«Tamaño y ajustes» completo, sin desplazar:** el menú se ensancha (hasta 820 px a 1536, 800 a
  1920) y acomoda sus dos bloques lado a lado: lista y tamaño a la izquierda; técnica, precio,
  digitalización, Fast y nota a la derecha. `MenuDeTamano.tsx` (`menu-tam__inspector-izq/-der`),
  `estudio-de-bordado.css` (bloque «A LA PANTALLA REAL DE DIEGO»).
- **El estudio usa todo el ancho** de la ventana (antes se topaba en 1 180 px hasta los 1 600).
- **Previsualización más grande en lo bajo:** el escenario gana alto y la bandeja se compacta; a
  1536×730 la foto pasa de 182×273 a ≈ 218×328 px.
- **Estudio de hilos:** un poco más grande (1 360 px), la ficha técnica crece con su columna, y
  **«Siguiente: dónde va» en azure sólido** (`--color-unitam-azure`, el de «Personalizar el
  bordado»). Al abrirse se desplaza lo justo para verse entero con «Siguiente» y «Agregar otro
  logotipo» fuera del desvanecido de la barra.
- **El logotipo se manipula:** rueda del mouse (hacia el puntero), pellizco y botones − / + (1× a
  4×); acercado, arrastrar lo mueve. Un toque quieto sigue pintando la zona; arrastrar no pinta.
  `hilos/EscenarioDelLogo.tsx`, `Gotero.tsx`. e2e `v66-hilos-y-estudio-mas-grande.spec.ts` (1536×730
  y 1920×950).

## 2026-10-24 (noche) · Logotipo de la base, avanzar en azure, posición vacía y buzón al NT

- **4.1 con logotipo de la base (recodificado):** la vista del logotipo elegido es grande (224×160);
  **«Cambiar logotipo» se quitó** y en su lugar va **«Ajustar logotipo» en azure** (el de abajo, a
  lo ancho, también se quitó). `Logo.tsx`.
- **«Agregar otro logotipo» es un «+»** con la leyenda «Agrega otro logotipo» flotando a su lado
  (animación suave; quieta con movimiento reducido). `Editor.tsx`, `estudio-de-bordado.css`.
- **Todo botón de avanzar a la siguiente etapa es azure** (`data-avanza="si"`, `styles-tela.css`):
  Ver carrito y continuar, Seguir (cliente), Listo · seguir, Seguir al tamaño y el color
  (/logotipo), Siguiente: dónde va (grande, 64 px), Siguiente de los hilos, Generar mi bordado
  personalizado, Ver desglose y firmar, Pagar ahora, Continuar y Levantar el pedido. Sustituye
  «Pagar ahora se queda con el navy» (2026-10-15).
- **Arrastrar a una posición ocupada o marcada sin logotipo funciona** (antes sólo los puntos libres
  recibían el arrastre, y una posición marcada pero vacía sólo se enfocaba): la vacía recibe el
  logotipo; la ocupada lo reemplaza (regla del 23-oct). Tras soltar, el foco y el acercamiento se
  quedan donde se soltó.
- **Círculos verdes sólo donde no hay logotipo:** el de una posición ocupada se apaga; reaparece
  como blanco sólo mientras se suelta un logotipo encima. `styles-bordado.css`.
- **Tamaño y ajustes:** alto y ancho más chicos (68 px); «¿Algo más específico?» más grande.
- **Posición marcada sin logotipo pregunta** en una mini ventana: «Hola, tu pedido de la [prenda]
  modelo [modelo] indica que lleva posición en el [posición]. ¿Se lo quieres asignar?» Sí → se le
  pone el logotipo que ya lleva la prenda y se sigue; No → la posición se ignora (se quita: no
  tenía nada). Sale al abrirse el 4.1 para esa posición y al tocar «Generar». Sin logotipo en la
  prenda, ofrece quitarla. `PosicionSinLogotipo.tsx`, `lib/posiciones-vacias.ts`.
- **«Solicitud de logotipo» se quitó** del cierre: ya no aparece ni bloquea «Levantar el pedido»
  («fue error, no va»). Sustituye la entrada del 2026-10-23.
- **«Levantar el pedido» manda el pedido al NT (demo):** sin Supabase, el JSON del pedido viaja a un
  buzón (Redis de Vercel) y el bridge de la PC de Sistemas lo toma cada 3 s y lo manda a
  `Usp_InsPedidoPv` (sólo PRUEBAS, montos contra IV00108); el comprobante muestra el folio PB. Desde
  la PC del bridge va directo; desde otra máquina, por el buzón. `docs/erp/buzon-pedido-pv.md`.
- **El desvanecido sobre la barra de abajo** baja de 40 a 14 px: ya no hace ver con degradado a los
  botones que quedan junto a ella.

## 2026-10-25 · El buzón queda funcionando sin pasos manuales

- «Necesito que todo lo hagas tú, para que ya funcione y empezar a hacer pruebas con 2 pedidos
  diferentes.» El bridge ya no necesita las credenciales de Redis (sensibles en Vercel, nadie
  las puede bajar): recoge el buzón por `/api/buzon-pv` de la plataforma con la llave
  `BUZON_PV_LLAVE`, que vive en Vercel y en el `.env.local` del bridge. Envío REAL a PRUEBAS
  (`ERP_BUZON_ENSAYO=0`). `docs/erp/buzon-pedido-pv.md`.
- «También necesito que funcione agregando un nuevo cliente.» El pedido con cliente nuevo da de
  alta al cliente en el NT (`spu_GuardaCliente`, en el bridge, idempotente por la llave del pedido)
  y luego manda el pedido con esa clave. Sin factura: RFC XAXX010101000, régimen 616, uso S01 (lo
  que el NT pone por omisión). Clave existente o RFC ya registrado → no se ejecuta (409). El alta
  REAL queda apagada hasta que Diego la autorice (`ERP_ALTA_CLIENTE_REAL=1`).
- «En la parte final de ¿CUÁNTO DEJA HOY?, ahí pregunta si se va a facturar o no; si sí, solicitas
  esa información, si no, continúas y levantas el pedido.» El RFC que trae del ERP un cliente
  registrado ya no se lee como «factura»: en el cobro se pregunta «¿Va a facturar?»
  (`PreguntaFactura`, `facturaDe` en `src/lib/sat.ts`). «No» levanta sin datos fiscales; «Sí» pide
  RFC (si no tiene uno válido), régimen y uso de CFDI. Sin respuesta no se levanta. Al cliente
  nuevo se le sigue preguntando en su alta y aquí aparece ya contestado.
- Pedidos y altas de prueba en PRUEBAS sin tope de cantidad hasta la presentación del
  2026-10-26 a las 9:00 (la sucursal es para pruebas).

## 2026-10-26 · Estudio de bordado: arrastre, posiciones y pedido levantado

- «Si agrego un segundo logo y lo quiero arrastrar o asignar desde los botones […] tampoco me deja
  arrastrar el segundo logo»; «no me está dejando arrastrar hacia pecho izquierdo». Asignar o
  arrastrar un logotipo a la posición donde espera OTRO «sin posición» ya no lo reemplaza: el que
  espera se estaciona en otra clave libre y siguen los dos (`desalojarCajon`, `puestaEnParte` sin
  cajones, `Editor.tsx`). e2e `v69-segundo-logo-al-pecho`.
- «Si selecciono una posición, ya sea desde el menú o arrastrándole un logo, que me lleve a ver
  esa posición en la previsualización»: elegir, mover o enfocar una posición gira la prenda a su
  vista, se acerca y regresa sola (`pulsoDeLente`), igual que al soltar.
- «Se desborda el marcador azul, como que no está bien dimensionado»: el recuadro azul de la
  posición elegida va por dentro de su tarjeta, con un solo fondo para toda la tarjeta.
- «Si escojo espalda y el menú de tamaño y ajustes, se desfasa»: el escenario ocupa sólo los dos
  renglones de la cuadrícula (pestañas y menú); antes `span 30` sumaba ~300 px vacíos y la pantalla
  se desplazaba descuadrando prenda y menú.
- En «Pedido levantado» no se muestra la entrega a Diseño (fichas, posiciones, mapa de hilos,
  pendientes, alta para el NT, nombre del logotipo) ni el resultado del envío al punto de venta
  cuando sale bien. El envío sigue saliendo solo; sólo se ve si falla (con «Reintentar»).
- (2026-10-26) La recodificación de un logotipo impreso (LG013A) viaja al punto de venta como
  DIGITALIZACION, igual que la de bordado (LG012A): ya no bloquea el pedido
  (`pedido-pv/partidas.ts`).
- (2026-10-26) «Quita todo bloqueo del levantamiento del pedido y mándalo igual que ayer, directo
  el JSON»: los pendientes del plan ya no detienen el envío al punto de venta
  (`EnvioAlPuntoDeVenta.tsx`); se siguen listando.
- (2026-10-26) **Logotipo: dentro del logo no se recorta ni se quita nada.** «La marcación de los
  puntos sólo son para los bordes; dentro del logo no debe tomar en cuenta nada; sólo debe recortar
  el logo como va, identificar los bordes del logotipo bien y recortarlo bien». Fondo es sólo lo
  conectado al exterior; lo encerrado (letras blancas, contraformas, anillos) queda con sus píxeles
  originales; nada se repinta adentro (`interior-lleno.ts`, `pipeline-logotipo.ts`). Carpeta de
  entrenamiento: `Pictures/IMAGENES ESCANEO DE PRENDAS VERSION DEMO` (50 logotipos), arnés
  `evals/laboratorio/carpeta-demo.ts`.

## 2026-10-26 · El clic derecho del punto verde, como en el punto de venta

- **2026-10-26 · Clic derecho sobre un punto verde = el menú del punto de venta.** «Que las
  colaboradoras puedan ver EXACTAMENTE con el formato que les sale en el punto de venta. A ellas, si
  le dan clic derecho en un punto del modelo (lo que son los puntos verdes de nuestra plataforma), les
  salen los nombres de las subposiciones y sus coordenadas. Quiero que salga igual acá.» Clic derecho
  (o mantener presionado en la tablet) sobre un punto verde LIBRE abre las subposiciones de esa región
  para esa prenda y talla (la misma lista de «Más posiciones»), de la más usada a la menos (6 meses);
  cada renglón: descripción del ERP, clave línea-sublínea-posición, medida máxima y la región con sus
  coordenadas del ERP (PoscLeft/PoscTop). Al escoger una, el bordado queda ahí y el punto se mueve. El
  clic derecho sobre un BORDADO puesto sigue siendo el mini menú del 2026-10-20. Fuente:
  `UscImagenPrendaPosicion.cs:281-371`, `UscLogotipoEdit.cs:680-690`; cómo pinta el renglón el
  control `TileMenuItem` no está en el checkout (declarado en `src/lib/menu-del-punto.ts`).
## 2026-10-26 · Subir no es asignar, y el QR sigue escuchando

- **2026-10-26 · Subir NO es asignar.** «Cuando subo un nuevo logotipo, SOLO SE SUBE, no se le
  asigna ninguna posición automática. Son dos procesos completamente diferentes: primero subo todos
  los logotipos que quiera y luego los asigno a posiciones.» Todo logotipo nuevo (QR, archivo o
  índice) entra a la bandeja «Sin posición»; sólo el arrastre o el toque a un punto lo asigna.
  *(Sustituye, en lo que dice «ponerlo en la prenda», la entrada del 2026-10-21 «Subir nuevo
  bordado».)* e2e `v70-qr-varios-sin-asignar`.
- **2026-10-26 · El borde azul del QR va justo alrededor del código.** «El borde azul del código QR
  se sale del margen, se extiende de más hacia abajo.» La costura vive en su propio marco
  (`.lt-etiqueta-qr__marco`, `logotipo-tela.css`), sin bajar a la marca de la etiqueta.
- **2026-10-26 · Varios logotipos por el mismo QR, y sigue escuchando.** «Si le pico "agregar otro
  logotipo", NO me pida leer otra vez el código QR; que solo me indique que el código QR sigue
  escuchando por si se suben más logotipos con ese mismo registro del QR.» El celular elige y sube
  varias; la tablet las recibe todas por la misma sesión (`relevo-del-pedido.ts`), cada una con su
  «¿Así está bien?», y «Agrega otro logotipo» abre la siguiente que ya llegó o el mismo código con
  el aviso «El código QR sigue escuchando».
## 2026-10-28 · Portada sin logo y credencial del cliente

- **2026-10-28 · Sin logo grande en la bienvenida.** «El logo de unitam en la pantalla principal de
  inicio, quítalo, el que está arriba de "¿Ya es cliente o es la primera vez?"». *(Sustituye, sólo en
  la bienvenida, «va grande en la bienvenida» de la entrada del 2026-10-23; el encabezado y los demás
  lugares de la marca no cambian.)*
- **2026-10-28 · «¿Son sus datos?» sin listas habilitadas, con credencial.** «Quita todo lo de
  LISTAS HABILITADAS PARA ESTE CLIENTE y todo lo de abajo… a la información que queda sobre el
  cliente identificado, dale mejor una ficha tipo credencial para identificarlo más rápido».
  Se quitó el bloque Prendas/Bordados y su texto de motivos (`ListasPorElemento.tsx` eliminado).
  *(Sustituye, en lo que dice «Pantalla», la entrada del 2026-10-14; las listas se siguen
  decidiendo, guardando y vigilando igual en el carrito, el cierre y el servidor.)* La credencial:
  banda navy «Cliente UNITAM» con la clave, iniciales en círculo, nombre y tipo de persona, «No es
  él», RFC/Régimen/Uso de CFDI/Dirección fiscal y al pie lista · condición de pago.
## 2026-10-28 · Sin pantalla de cobro; el aviso y «Levantar» bajo la firma

- **2026-10-28 · «¿Cuánto deja hoy?» salió completa.** «Quitémosla por completo, todo lo de: qué se
  cobra hoy, anticipo, pago total, con tarjeta, ¿va a facturar? etc.» Sin `SeccionCobro` ni
  `PreguntaFactura`. El apartado se sigue asentando solo (anticipo mínimo, tarjeta, `useCobro`) y caja
  lo ajusta en el NT; la falta de respuesta de factura ya no frena el levantar (`pago.ts`), la
  factura se resuelve en caja. *(Sustituye la entrada del 2026-10-25 «¿Va a facturar? se pregunta
  en ¿Cuánto deja hoy?» y la del 2026-10-23 «¿Cuánto deja hoy? más chico».)*
- **2026-10-28 · «¿Cómo le avisamos cuando esté listo?» va en la pantalla de la firma.** «Intégrala
  en la pantalla donde hace la firma el cliente, para eliminar esta pantalla o este paso.» Con
  bordado el cierre queda en dos pantallas: Pedido → Firma (firma, aviso, observaciones y «Levantar
  el pedido»). Firmar y levantar siguen siendo dos toques distintos (6 taps). Sin bordado no hay
  firma y queda la pantalla «¿Levantamos el pedido?» con el aviso.
- **2026-10-28 · Sin el recuadro «Aquí se irá cosiendo el pedido» en la portada.** «Solo quítalo de
  la pantalla principal, no necesariamente la función.» El hilo vacío no se pinta; las etiquetas
  (cliente, prendas, bordado, total) salen igual al llenarse.
## 2026-10-28 · La tela de muestra, plegada y ya elegida

- **2026-10-28 · Sin la restricción de la tela de muestra.** «Quita lo de la restricción de la tela de
  muestra, muestra escondido ese menú y por default ya selecciona siempre una tela, y ya si la
  quieren cambiar entrarán a ese menú.» «Telas de muestra» va plegada al final del resumen; la tela
  sugerida (o, sin sugerida válida, la primera permitida para esa técnica y prenda) se guarda y se
  confirma sola, y se vuelve a confirmar sola si alguien la cambia con «Cambiar tela». Sin botón
  «CONFIRMAR TELA DE MUESTRA». Sólo frena «Levantar» si el contrato no permite ninguna tela o la
  elegida no vale (el NT la rechazaría). *(Sustituye el botón único y el freno D5 del 2026-10-14.)*
## 2026-10-28 · Cambiar de prenda en el estudio, con los logotipos guardados

- **2026-10-28 · Cambiar la prenda que se previsualiza.** «Que pudiéramos cambiar de prenda… que se
  mantengan los logotipos que ya subí y si cambio de prenda que se reinicie la asignación… y que los
  puntos verdes se actualicen para cada prenda.» La tira de prendas de arriba del estudio enseña
  TODAS las prendas del carrito (y la talla, si tiene varias). Al cambiar: los logotipos subidos se
  quedan en la bandeja «Sin posición»; si la prenda a la que se llega ya tenía logotipos puestos se
  pregunta «Reiniciar asignación» / «Conservar lo asignado» (nada se borra sin preguntar; un
  logotipo que sólo vivía ahí queda en la bandeja). La prenda que se deja conserva lo suyo. Los
  puntos verdes salen del modelo (SKU), su familia/tipo de prenda y la talla
  (`posiciones-de-la-prenda.ts`, `use-mapa-del-erp.ts`). **Hueco declarado:** la tela no es dato de
  entrada de las posiciones ni en el ERP ni en el catálogo local; no se inventó. Los textos
  bordados no se reinician, sólo los logotipos. *(Ajusta la entrada del 2026-10-23 de la tira de
  prendas.)*
## 2026-10-28 · Pedido levantado: centrado, folio real, sin documentos; siguiente cliente de cero

- **2026-10-28 · Folio real del sistema.** «El folio EV00000… es un folio falso, ya utiliza el número
  de pedido que corresponde conforme al sistema.» El comprobante enseña el folio que contesta el
  punto de venta (serie + número, p. ej. «PB 10630»); mientras no contesta dice «Asignando folio…».
  El provisional EV sigue sellando la evidencia de la firma, pero ya no se enseña como folio.
- **2026-10-28 · Comprobante centrado.** «El resumen de PEDIDO LEVANTADO se ve cargado hacia la
  izquierda.» Una sola columna al centro.
- **2026-10-28 · Sin «Los documentos del pedido», imprimir ni enviar.** Sólo queda «Siguiente
  cliente». *(Sustituye los botones Imprimir/Enviar y la descarga del PDF en el comprobante.)*
- **2026-10-28 · «Siguiente cliente» empieza de cero.** «Que me mande realmente al inicio, con
  carrito limpio y todo nuevo.» Reinicia el pedido, olvida lo que recuerda la pestaña (lugar,
  borrador, envío) y recarga la portada.
- **2026-10-28 · Posiciones dadas de baja no se ofrecen.** El PV rechazó «0803O9 … no está dada de
  alta en el ERP para CAEJSMLB5502C»: la posición es de la camisa ejecutiva pero está de baja
  (estatus 2) y el ERP vivo la seguía ofreciendo. El estudio ya no la ofrece y el aviso dice «dada
  de baja», no «de otra prenda».
- **2026-10-28 · Textos y cintas en pausa por Dirección.** «Aún no quieren aplicado todo lo de
  cintas y textos… regresa el estado a como estaba antes… ni restricciones ni botones ni nada».
  La app se queda como en `340cd0dd`: sin la compuerta Logotipo · Texto · Cinta, sin cintas, sin
  miniaturas de texto y cinta, sin bordado cosido y sin la recalibración nueva. El avance vive en
  la rama `pausa/textos-cintas-bordado` y se documenta en `docs/pausado/textos-cintas-bordado.md`.
  No se retoma hasta que Diego lo pida.
- **2026-10-28 · Conexión «evergreen» desde cualquier laptop durante las pruebas.** «Quiero asegurarme que pueda
  entrar al website desde cualquier otra laptop y que desde cualquier otra laptop puedo mandar solicitudes de pedidos
  hacia el NT… arma tú una infraestructura para este periodo de pruebas que durará unas cuantas semanas y al final te
  instalaremos todas las conexiones oficiales de UNITAM». Puente temporal: túnel vigilado desde la PC SISTEMAS11,
  `/api/puente/*` en Vercel y ruta local-primero en el navegador; el pedido sigue por el buzón
  (`docs/erp/puente-remoto.md`). Se reemplaza cuando UNITAM instale la infraestructura oficial.
- **2026-10-28 · Motor propio de bordado en lugar de la Web API de Wilcom.** Diego: copiar lo que hace la API de
  Wilcom (auto-digitalizar, vista TrueView 3D, archivo de máquina) personalizado para UNITAM y sin su costo, para que
  el logotipo llegue a Diseño (o a las máquinas) ya digitalizado y Diseño pase de 20–30 a ~5 personas que verifican
  y ajustan; el bordado debe verse «PEGADO o PLASMADO» en la prenda, como ya bordado. Investigación en
  `docs/investigacion-bordado/01-wilcom-api-y-motor-propio.md`; prototipo en `src/lib/puntadas/` (aún no
  enganchado a pantallas). Material de Wilcom en `INV. WILCOM/` (fuera de git).
- **2026-10-28 · La tira de prendas vive sólo dentro del Estudio de bordado.** «Sólo se activa cuando entres al
  estudio de bordado… y sólo se debe de mostrar en esa sección»; en 4.1 Logotipo no aparece. Cambiar de prenda desde
  la tira abre la otra prenda en el estudio («Dónde va», con sus puntos verdes y la bandeja), sin regresar a pedir
  que se analice el logotipo otra vez («se está regresando mucho»).
- **2026-10-28 · La vista bordada conserva el logotipo exacto y sintetiza hilo, relieve y luz encima; nunca se
  re-digitaliza para la vista.** Al «Generar mi bordado personalizado» todos los logotipos puestos se ven ya
  bordados (4.3 y visor de 4 vistas): la forma y el color salen del arte que la app ya enseña (IoU de la máscara
  = 1) y encima se calcula satín que cruza los trazos angostos, tatami en lo ancho, relieve, brillo del hilo y la
  sombra sobre la tela (`bordado-realista.ts`, en un worker). Un intento que vectorizaba y volvía a dibujar el
  arte con puntadas deformó letras y ensució colores y se rechazó. Sólo visual: la imagen al NT, el PDF, los
  montos y el motor de puntadas (`src/lib/puntadas/`) no cambian.
- **2026-10-28 · En la vista bordada el hilo se ve grueso y con mucho relieve, legible sin acercar.** «El hilo se
  tiene que ver más grueso, con más relieve… desde lejos parece una imagen normal sobrepuesta a la prenda; necesito
  que se vea BORDADO SOBRE LA MISMA TELA». El hilo de la vista mide `PASO_HILO_VISTA_MM` (0.8 mm, exagerado a
  propósito; el motor de puntadas conserva su densidad real), el domo y los surcos son más altos, la orilla se
  hunde en la tela y la sombra y el fruncido alrededor son más marcados (`bordado-realista.ts`). La forma sigue
  exacta (IoU = 1).
- **2026-10-28 (segunda vuelta) · Hilo ×3 y lupa en el cursor.** «Se distorsiona mucho viéndolo desde lejos, se
  le tiene que hacer mucho zoom todavía… hazlo de nuevo pero ahora como ×3 y habilita que cuando el usuario dé
  click sobre la previsualización, que automáticamente se le ponga la lupa en el cursor». El hilo de la vista
  pasa de 0.8 a 2.4 mm (`PASO_HILO_VISTA_MM`); el satín corre en rayas continuas de orilla a orilla (coordenada
  integrada a lo largo del trazo, no ruido de fase). Las capas se enseñan como imagen y no como canvas: Chrome
  achicaba el canvas sin suavizar y eso era la distorsión de lejos (`BordadoRealista.tsx`). Al dar clic en la
  prenda de «Así van a quedar tus prendas» se abre el visor de 4 vistas con la lupa ×3 ya en el cursor; sigue al
  ratón, con el dedo sale dejándolo quieto, y el botón «Lupa» la apaga (`VisorDeVistas.tsx`).
- **2026-10-29 · Bordado en todo, hilo de 3.5 mm, un solo cálculo y lupa sólo sobre el logotipo.** «La función
  de la lupa SOLO debe de activarse cuando se ponga el cursor sobre el logotipo… tarda en cargar 5 segundos…
  debes de aplicar el efecto de bordado para TODOS LOS BORDADOS y especialmente en la hoja del resumen del
  pedido, en las 4 vistas… que ahora mida 3.5… haces el trabajo de renderizarlo solo 1 vez… SIN alentar la
  página». La lupa del visor sale sólo con el cursor (o el dedo) sobre un bordado (`VisorDeVistas.tsx`). El hilo
  de la vista mide 3.5 mm (`PASO_HILO_VISTA_MM`). El bordado realista es lo de omisión de `BordadoCompuesto`
  (`REALISTA`): tarjeta, visor, hoja del pedido, sus 4 vistas, estudio y lupas. La capa se calcula UNA vez por
  logotipo y medida (no por tamaño en pantalla ni por vista), en un worker, y se guarda en memoria y en el
  almacén del navegador (`BordadoRealista.tsx`); el cálculo bajó de ≈5 s a ≈0.5 s. La forma sigue exacta
  (IoU = 1). El PDF y lo que viaja al NT no cambian.
- **2026-10-29 (tarde) · Arreglo del logotipo nuevo, editor en vivo y sin el pop-up viejo.** «En la pantalla de
  ARREGLO DE LOGOTIPO el logotipo se ve muy enfocado… que se le haga un poco de zoom out y además alarga el menú
  de altura… agrega un chatbot que será el editor en vivo… con opciones predefinidas (quitar el fondo entre
  secciones, volver a escanear el límite del logotipo, convertir imagen a una nueva)… elimina completamente el
  pop up ESTUDIO DE LOGOTIPOS… revisa que AGREGAR OTRO LOGOTIPO… y todos los botones del proceso… TODA esta
  sección debe REESTRUCTURARSE COMPLETAMENTE… CARO… efectos tipo glass… minimalista HIGH END… agrega CONTINUAR
  CON IMAGEN SUBIDA DEL CLIENTE… en ¿ASÍ ESTÁ BIEN? agrega también al chatbot… y funciones básicas rápidas de
  edición… siempre MEJORÁNDOLA». Lo que quedó:
  - `ArregloDelLogotipo.tsx` sustituye al «Estudio de arreglo de bordado»: lámina de vidrio (receta `.vidrio`,
    sólo tokens), el logotipo COMPLETO al 82 % con acercar/alejar y «Antes / Ahora», panel alto con fondo,
    medida, hilos, el editor en vivo, «Guardar cambios», «Usar la imagen del cliente», «Cambiar logotipo»,
    «Agregar otro logotipo» y «Salir sin cambios». Cabe entero en 1920×1080.
  - El EDITOR EN VIVO (`EditorEnVivo.tsx` + `lib/editor-en-vivo.ts`) está en el arreglo y en «¿Así está bien?»:
    habilidades de un toque (quitar fondo entre secciones, volver a escanear el límite, mejorar luz, más
    nitidez, recortar orillas, quitar manchas, más contraste, colores más vivos, girar, espejo, convertir en una
    imagen nueva) y chat en español que encadena peticiones; Deshacer y Volver al original. Nada inventa
    dibujo. «Convertir en una imagen nueva» vuelve a trabajar la foto pidiendo la reconstrucción.
  - El pop-up «Estudio de logotipos» (`EstudioLogo.tsx`) y el «Ajustar el logotipo» que ya nadie abría se
    borraron, también del laboratorio `/logotipo`.
  - «Agregar otro logotipo» no funcionaba en la tablet: la barra fija de «Atrás» tapaba el «+». Ahora vive
    dentro del arreglo y de «¿Así está bien?», y el «+» de los logotipos del catálogo va encima de la barra.

- **2026-10-30 · Subposición más usada al soltar, manga y puño que regresan, y cámara de la
  previsualización.** «En la previsualización de la prenda, si arrastro algo a puño derecho, se queda
  marcado… cuando yo arrastro hacia una posición, quiero que me seleccione por DEFAULT la sub posición
  más utilizada… luego me pone la sub posición número 8 o 7… revisa todo ese funcionamiento de puños
  porque me está trabando la previsualización mucho… en la parte de abajo de la previsualización,
  permíteme agregar algo para hacer zoom in, zoom out, arrastrar la vista». Lo que quedó (`Editor.tsx`):
  - Soltar, tocar un punto o encender una fila elige la subposición MÁS USADA de esa prenda
    (pvPedKitLog 6 meses, la misma de «Más posiciones»), de su región, que quepa el logotipo y libre
    (`claveDeOmision`). Antes salía la del orden del grid de la clase del ERP. Camisa: pecho derecho
    0803O2 (360 usos), manga derecha 0801YZ (339).
    *(Sustituida el 2026-11-09 por «Arrastrar cae en la posición principal», abajo: el filtro «que quepa
    el logotipo» mandaba el logotipo grande a una subposición.)*
  - Soltar en manga o puño ya no deja la cámara fija en la zona ni en la vista lateral: se acerca y, a
    los 1.6 s, regresa a la prenda completa y a la vista en que se soltó (como las demás posiciones).
    «Acercar a …» sigue a la mano, también desde otra vista.
  - Abajo a la izquierda del escenario: «−», el porcentaje (regresa a la prenda completa) y «+», hasta
    400 %; acercada, se arrastra la vista. La rueda del ratón y el pellizco también acercan. Los puntos
    conservan su tamaño de toque y la lupa del cursor se apaga mientras la vista está acercada.

- **2026-11-04 · Espalda centrada sin equivalente centrado: «para revisar», no a un lado.** En «aplicar
  logotipo a todas las familias», cuando el origen es un logotipo CENTRADO de espalda y la prenda destino no
  tiene en el ERP ninguna subposición de espalda centrada (los pantalones de chef sólo tienen «parte trasera
  izquierda / derecha»), esa prenda no se coloca: queda «para revisar» con el motivo «Esta prenda no tiene
  espalda centrada en el ERP: elige la posición», y la colaboradora la elige a mano. Antes caía a la más
  usada, de un lado. Un origen lateral sigue igual: su mismo lado, luego centrada, nunca el contrario
  (`replicar-por-equivalencia.ts`, `SIN_ESPALDA_CENTRADA`; eval `reglas-aplicar-a-todas-las-familias.ts` (g)).
  *(Modificada el 2026-11-18, D3: sólo esa espalda queda «para revisar»; el resto de la prenda se aplica.)*
- **2026-11-04 · La gorra nace en técnica «Gorra».** Como el NT de escritorio, un logotipo bordado
  en una partida gorra (`esGorra`, clase PT_GORRA) nace con técnica «Gorra», no «Bordado dry
  action»: el kit cobra LG014A «1 LOGOTIPO BORDADO GORRA CHICA» ($38.79 menudeo, `precios.ts`) en
  vez de LG001A, y el alta al NT va con técnica Gorra y tamaño = la posición de gorra (Frente,
  Costado sin Ojillo, Costado con Ojillo), con la misma clave LG014A que el kit
  (`eleccionInicialDe` / `tecnicaPorOmision` en `bordado-para-todas.ts`). Sólo el nacimiento: quien
  atiende la cambia en un toque. Un logotipo recodificado conserva la técnica de su original
  (`recodificacion.ts` no se toca); si choca con la gorra se avisa (`avisoDeTecnicaEnGorra`), no
  se corrige.
- **2026-11-04 · El escalón cobrado sale de la medida con la regla del NT** (reemplaza la del 16-oct,
  «“Entra en X” y el cobro se clasifican por las tarjetas de la posición», tachada arriba). El escalón
  del bordado (Chico/Mediano/Grande) que se cobra, viaja al kit (`pvPedKitLog`) y al alta del logotipo se
  clasifica con `CalculaTamanoLogotipo` (`ManualMedidasEditor.cs:1828-1899`,
  `conocimiento/logotipo/00-REPORTE.md` §A.7) sobre el **lado mayor**, `max(ancho, alto)`: bordado
  ≤ 13 cm Chico, ≤ 20 Mediano, > 20 Grande. Casos de la bitácora: logos de 9 cm cobrados Mediano (PB457,
  PB464, PB465) → Chico; espalda del overol a 11 cm (PB490) → Chico.
  - La tarjeta que toca la colaboradora sólo fija la MEDIDA sugerida (`e.tamano` guarda esa intención);
    el escalón sale de la medida resultante (`escalonCobrado`, `src/lib/escalon-cobrado.ts`). «Entra en
    X» enseña el escalón cobrado y, si no coincide con la tarjeta, el menú lo dice
    (`escalon-cobrado-distinto`). El servidor recibe la medida (`medidaCm` del contrato) y calcula el
    monto con la misma regla.
  - No cambian: la gorra (su tamaño es la posición), el texto (no tiene tamaño) y la recodificación
    (conserva el escalón del original).
- **2026-11-04 · Hilos: sólo los dados de alta en `pvcatcolor`.** El catálogo del estudio de hilos
  (buscar, asignar y emparejar) ofrece únicamente los hilos IRIS con renglón ACTIVO en `pvcatcolor`
  del ERP: 111 de los 301 de la carta (`CATALOGO_PARA_BUSCAR`, `catalogo-hilos.ts`). REEMPLAZA la del
  2026-10-07 (mostrar los 188 sin color en el ERP con RGB estimado): esos ya no se ofrecen.
- **2026-11-04 · Gorra en técnica «Gorra»: APAGADA hasta la tabla posición → tamaño.** Encendida
  dejaba el alta con el tamaño de gorra pendiente (de captura) y el pedido no se mandaba al punto de
  venta. `GORRA_NACE_EN_TECNICA_GORRA = false` en `bordado-para-todas.ts`; se enciende cuando Diego
  dé qué posición de gorra del ERP es Frente / Costado sin Ojillo / Costado con Ojillo.
- **2026-11-04 · Digitalización por tamaño cobrado.** Mismo logotipo a dos tamaños = dos
  digitalizaciones; el tamaño es el escalón medido con la regla del NT (`escalonCobrado`), igual en
  el precio, la digitalización, `llaveDeLogo`/`ref_logo` y el kit.
- **2026-11-04 · Digitalización como producto del catálogo.** Para el cliente que sólo quiere pagar
  la digitalización, sin prenda. Dos modos (`DigitalizacionSuelta`, `src/lib/digitalizacion-suelta.ts`):
  - **logo**: el cliente da su logotipo (QR, base de UNITAM o laptop; el mismo recorte y edición de
    hoy) pero NO se aplica a ninguna prenda. Al terminar declara técnica, TAMAÑO y POSICIÓN planeados
    (sólo contexto). Al NT: un pedido para el cliente con la partida de digitalización
    (`DIGITALIZACIO` en pvpedmod), su `pvpeddigit` y el alta del logotipo con la técnica, el tamaño
    y la medida planeados; lo planeado (con la posición) va en la observación del alta.
  - **pendiente**: paga la digitalización y el logotipo queda por subir. Al NT: pedido con la
    digitalización, SIN logotipo ni `pvpeddigit`, y en `pvpedobserv` el texto
    «PENDIENTE DE SUBIR LOGOTIPO», sumado a lo que ya haya.
  - Se cobra UNA digitalización por suelta (LG012A bordado / LG013A impreso, $137.93 sin IVA en las
    4 listas), calculada en el servidor. Si una suelta en modo logo coincide (arte + técnica +
    escalón cobrado) con un logo de una prenda del mismo pedido, no se cobra dos veces. Un pedido con
    SÓLO digitalizaciones es válido; las sueltas sobreviven a la recarga y entran en lo firmado.
  - **Pantallas** (`src/components/flujo/DigitalizacionDelCatalogo.tsx`): en el catálogo, la tarjeta
    «DIGITALIZACIÓN» va primera en la página 1 (sin familia ni vitrina, búsqueda vacía o «digit»),
    con el papel de las fichas y un ícono en vez de foto; el precio sale del motor
    (`cargosDeDigitalizacion`), «+ IVA» y con IVA. Al tocarla: «¿Quieres digitalizar un logotipo o
    sólo pagar la digitalización y dejar pendiente el logotipo?». «Digitalizar un logotipo» abre el
    mismo `DeDondeSale` (base de UNITAM, QR del celular, laptop) y, con arte nuevo, el mismo
    `ArregloDelLogotipo` (fondo, recortar/girar, medida); no se aplica a ninguna prenda. Al final,
    técnica (las que tienen artículo de digitalización), tamaño Chico/Mediano/Grande (la medida del
    arreglo, si la hay, manda el escalón) y posición planeada (catálogo de posiciones del ERP,
    vigentes, una por nombre; «Sin decidir todavía» se permite). «Sólo pagar» pide lo mismo sin
    logotipo y deja «Subir el logotipo ahora» para cambiar de modo.
  - En el carrito y en «¿Así va tu pedido?» cada suelta es una ficha «DIGITALIZACIÓN» con el
    logotipo o la placa «LOGOTIPO PENDIENTE», lo planeado y su precio; «Editar» reabre la hoja y
    «Quitar» pregunta antes. La hoja del pedido, el desglose, el comprobante y el PDF reciben las
    sueltas en su partida de digitalizaciones. Con sólo digitalizaciones el carrito deja «Pagar
    ahora» y el catálogo «Ver carrito y continuar». Los 6 taps del bordado no se tocan.

## 2026-11-06 · Correcciones de Diego y mandato del logotipo

- **La recodificación no depende de Sistemas.** Ya se escribe y va a la sucursal específica; nada
  queda pendiente de habilitar. No volver a listarla como «falta escritura del SP».
- **`pvlogoobserv` es la caja de especificaciones del estudio de bordado** («¿Algo más
  específico?», `MenuDeTamano.tsx`): ahí se anotan las observaciones del logotipo. La
  digitalización del catálogo tiene la misma caja (`DigitalizacionDelCatalogo.tsx`,
  `DigitalizacionSuelta.nota`): con logotipo, la nota abre la observación del alta (pvlogoobserv)
  y después va lo planeado; pendiente de logotipo, va a `pvpedobserv` como «Digitalización: …»,
  junto a «PENDIENTE DE SUBIR LOGOTIPO». Eval `reglas-digitalizacion-suelta` (caso 6).
- **Mandato: el 100 % de los recortes automáticos debe servir para bordar.** Las cifras del
  laboratorio («útil para bordar», precisión de «listo») se le reportan a Diego en cuanto se
  miden, sin esperar a que pregunte.

- **2026-11-06 · Probador de telas.** En «¿Así va tu pedido?», la ventana del logotipo (`VerLogotipo`
  de `HojaDelPedido.tsx`) gana «Verlo en otras telas»: abre `ProbadorDeTelas`
  (`src/components/probador/`) con ESE logotipo bordado sobre telas reales de UNITAM, la tela de la
  prenda de esa fila primero. Telas: tejido de la tela que el ERP da al SKU (viTelasArticulo) y color
  MEDIDO en la foto real de la prenda (`scripts/probador/generar-telas.ts` →
  `datos-reales/derivados/probador-telas.json`, ΔE00 < 4 se funde). Chips de tejido y muestras de
  color; arrastrar mueve la luz, pellizco/rueda acerca, doble toque vuelve, «Ver de cerca». Leyenda
  «Vista ilustrativa del bordado; no cambia tu pedido»: no toca pedido, precio ni lo que va al NT.
  Sin WebGL2, el logotipo sobre el color plano con aviso.

- **2026-11-06 · Lo que no tiene foto vuelve al catálogo** (Diego, tras probar en sucursal: «no sale
  nada en el catalogo si busco DRY o FORTLAUDER … son 2 de los modelos que MAS se venden … no me
  salen blusas tipo PLCSCCHD ni las fort lauder»; eligió «Mostrar todo»). **Sustituye** la entrada
  del 2026-10-13 «deja esos SKUs sin foto como escondidos». Causa: la carpeta de Drive del
  2026-10-10 no trae ninguna foto de DRY, Fort Lauder, Prime ni Comfort; con la regla del 13-oct,
  113 de 242 modelos quedaban sin un solo color en el catálogo, el 45 % de los bordados de los
  últimos 6 meses (191 892 de 423 118; DRY caballero y dama 79 219). `ESCONDER_SIN_FOTO = false`
  (`catalogo-oficial.ts`): las 251 prendas sin foto se ofrecen en catálogo, buscador, RENO y
  cambio de color con «Foto pendiente», precio y tallas reales; con foto siguen primero. Cuando
  lleguen sus fotos a Drive, `npm run fotos:generar` las pone solas. E2E `v73-catalogo-sin-foto`.

- **2026-11-06 · Con IVA / Sin IVA en la hoja.** Diego: «en la hoja final del resumen del pedido, me
  des una opcion para poder aplicar IVA y, sin aplicar, cuanto quedaria total». En el «Resumen del
  pedido» de `HojaDelPedido.tsx`, un segmentado «Con IVA / Sin IVA» (`aria-pressed`; por defecto Con
  IVA, como siempre). Sin IVA: se oculta el renglón del IVA y el total muestra el subtotal que la hoja
  ya trae, con la leyenda «Total sin IVA»; anticipo y saldo sólo con IVA (se calculan sobre ese total).
  No se duplica ninguna cifra (el total y el IVA siguen una sola vez, regla del 2026-10-05) ni se
  recalcula nada en el cliente. Nota bajo el interruptor: «Sólo para consulta; el pedido se registra
  con IVA». No cambia lo guardado, el JSON al NT ni el PDF del cliente (IVA 16 % fijo). e2e
  `v72-iva-en-la-hoja`.

## 2026-11-06 · Cliente nuevo con correo obligatorio; búsqueda y datos en una pantalla

- **2026-11-06 · Cliente nuevo: nombre, teléfono y correo obligatorios.** *(Sustituido el 2026-11-13: teléfono o correo, uno de los dos.)* «Cuando es cliente nuevo
  necesito que NO lo deje continuar si no agrega un correo electrónico, telefono de contacto y
  nombre del cliente nuevo.» En el alta (`BloqueCliente.tsx`) el correo es un turno propio, justo
  después del WhatsApp (nombre → WhatsApp → correo → ¿lleva factura?): vacío, sin forma de correo
  o de UNITAM no avanza (`correoCompleto` en `src/lib/sat.ts`). «Seguir» queda apagado y abajo
  dice en texto qué falta («Falta el nombre completo del cliente», «Falta el correo del cliente:
  sin él no se puede continuar»); el teléfono sigue en 10 dígitos. En la búsqueda de «Ya es
  cliente» se quitó «Seguir solo con el nombre»: quien no está en la base se da de alta.
  *(Sustituye el correo opcional del alta; el alta al NT del 2026-10-25 —`spu_GuardaCliente`,
  RFC/régimen/uso por omisión— no cambia.)*
- **2026-11-06 · Buscar y ver al cliente en la misma pantalla.** «La ficha que muestra al
  identificar al cliente, primero me gustaria que ese paso y el de buscar el cliente, se hicieran
  en un solo paso o pantalla, que cuando yo busque a un cliente y lo seleccione, ya con eso que
  ahi mismo abajo, se despliegue en UN NUEVO FORMATO, el correo electronico, numero de telefono y
  nombre completo, SOLO ESO y con un formato bonito.» `Paso1Cliente.tsx`: al tocar una
  coincidencia, bajo la búsqueda sale la tarjeta del cliente (`TarjetaDelCliente`) con nombre
  completo, correo y teléfono, nada más; lo que el ERP no trae dice «Sin correo registrado» /
  «Sin teléfono registrado» («Consultando el ERP…» mientras llega su ficha). «Sí, son sus datos ·
  Elegir prendas» va en esa misma pantalla, apagado con su motivo mientras no hay cliente
  elegido; la «X» del campo borra y busca otro. La fuente no cambia (ERP vía bridge; RFC,
  régimen, uso y listas se siguen cargando al pedido aunque ya no se pinten aquí). Atrás con la
  tarjeta puesta la quita y vuelve a las coincidencias. *(Sustituye la credencial «¿Son sus
  datos?» del 2026-10-28 y el sub-paso separado del 2026-10-09 «tocar al cliente abre su
  resumen».)* e2e `v46-cliente-y-ficha`.

## 2026-11-06 · Ajuste automático del logotipo al aro de la posición

- **2026-11-06 · Medida libre con proporción fija y ajuste automático al aro** (orden de Diego:
  «cuando yo le mueva algo a esas medidas, que solo se vaya ajustando la medida del logotipo al aro
  de esa posición… si con la ruedita del mouse le hago scroll, el logotipo se va haciendo más
  grande o chico pero SIEMPRE dentro del ARO de ESA posición, ESA talla y ESE modelo»). En el
  inspector de 4.3 (`MenuDeTamano`):
  - **Proporción bloqueada al arte**: escribir Ancho recalcula Alto (y viceversa) con la proporción
    del logotipo (`conProporcion`). **Sustituye** «la proporción del arte sólo rellena el campo
    vacío» del 2026-10-15.
  - **Ajuste automático al aro**: la medida se acota al máximo que, con esa proporción, pasa
    `cabeEnLaPosicion` (`ValidaMedida`, `ManualMedidasEditor.cs:599-683`, estricto) en TODAS las
    tallas de la fila; manda la más restrictiva; misma fuente (ERP vivo si contestó, si no catálogo
    local) (`maximoEnElAro`, `ajustarAlAro`, `lib/medida-libre.ts`). Si se escribe algo más grande,
    se baja al máximo y se avisa en texto discreto «Ajustado al aro de {posición} talla {talla}: máx
    …». **Sustituye** que el menú dejara escribir una medida fuera del bastidor y sólo avisara: el
    aviso rojo y el «Medida fuera del bastidor» del cierre se quedan como red de seguridad (p. ej.
    medida viva que llega después). Talla sin medida del ERP: no acota (se permite y se marca).
    Clasificación Chico/Mediano/Grande y precio, como ya se derivaban.
  - **Rueda del mouse sobre el logotipo enfocado en la prenda** (`data-rueda-medida`, `Editor.tsx`):
    agranda/achica en pasos de 0.2 cm del lado mayor (`medidaConRueda`), proporción fija, nunca fuera
    del aro y sin desplazar la página. Fuera del logotipo la rueda sigue acercando la cámara.
  - **El contorno del aro** (círculo por diámetro, o rectángulo ancho × alto en «W»/«H»/«N») se
    dibuja punteado en azure sobre el logotipo enfocado a la escala de la foto (`pctPorCm`,
    `.prenda-aro`) y se aviva mientras la rueda ajusta.
  Eval `reglas-medida-libre.ts`; e2e `v44-medida-libre`. Sigue sin revisión punto por punto del
  contorno dentro del aro (`HolguraAro`), igual que el 2026-10-08.

## 2026-11-09 · Arrastrar cae en la posición principal de la zona (v44, C35)

- **2026-11-09 · Soltar = la PRINCIPAL de la zona, nunca una subposición sin pedirla.** Orden de Diego
  (en uso en sucursal): «soltar el logo en el lado derecho del pecho → Pecho derecho, posición número 1»;
  una subposición puesta sin querer traía restricciones que no dejaban editar el logotipo frente al
  cliente. Arrastrar escoge una ZONA; la posición la decide UNA regla, `posicionPrincipal`
  (`src/lib/posicion-principal.ts`), para arrastrar, tocar el punto, encender la fila, mover un logotipo
  puesto, RENO y la voz:
  1. del tipo de bordado (un logotipo nunca en «TEXTO»); 2. sin variantes (3D, girada); 3. si la región
  tiene marca `EnListado` del ERP, sólo ésas; 4. la de más uso real en esta prenda (6 meses), luego en
  todas las prendas, luego `num_usos` del catálogo, luego la clave más baja. Mismo resultado con los datos
  en cualquier orden. **Sustituye** «la subposición más usada que quepa» del 2026-10-30.
  *(Criterio 3 sustituido el 2026-11-18, D2: `EnListado` sólo desempata; manda el uso del tipo de prenda.)*
  - Las subposiciones se escogen sólo a propósito: «+ posiciones», «Más subposiciones» y el menú del punto
    siguen igual.
  - Zona sin principal disponible (se recorta, ocupada, sin posición de logotipo): al arrastrar se ve
    apagada; al soltar, el logotipo regresa y una línea dice por qué, con «Ver las posiciones de …».
  - Un logotipo que ya está en una subposición no cambia solo: el inspector del tamaño dice «Está en una
    subposición: …» con su medida máxima (ManualMedidasEditor.cs:599-683) y el botón «Pasar a [Zona] 1».
  - Espalda: cada punto es UNA región de atrás con SU principal. **Sustituye** el relleno hasta 3 puntos
    con subposiciones sueltas del 2026-10-23 (soltar ahí ponía una subposición).
  - Mientras se arrastra, el nombre de la zona va en una etiqueta ARRIBA del dedo, sólo durante el gesto
    (las etiquetas fijas sobre la foto siguen fuera, regla del 2026-10-23).
  - El gesto es uno solo para la tira y para el logotipo puesto (`useArrastreDelLogo.ts`): medidas al
    empezar, fantasma con `translate` en requestAnimationFrame, sin re-render por movimiento.
  Evals `reglas-posicion-principal.ts`, `reglas-arrastre-destino.ts`; e2e `v72-arrastre-a-la-principal`;
  inventario `docs/v44-principales-por-zona.md`.

## 2026-11-12 · Comprar otra vez: medida fija

- **2026-11-12 · Comprar otra vez: los logotipos de la compra anterior entran como recodificación con su
  medida fija; tamaño, medida y técnica no se cambian; hilos y textos sí.** La copia
  (`comprarOtraVez`, `src/lib/comprar-otra-vez.ts`) marca cada logotipo con `recodificar.deCompra`
  (serie y folio; tipo en `src/lib/erp/recodificacion.ts`) y `edicionDelLogo`
  (`src/lib/erp/recodificacion-por-cambio.ts`) devuelve `tamano:false`, `tecnica:false`, `hilos:true`
  con el motivo «Viene de la compra …». Quedan bloqueados los segmentos Chico/Mediano/Grande, Alto y
  Ancho, la técnica, la medida sugerida automática, «Ajustar logotipo» y la rueda; el chip dice
  «Recodificación · medida fija A × H cm» (sin medida conocida: «medida del original pendiente», no se
  rellena). Nunca se vuelve «recodificación por cambio». `generado` sigue naciendo en false.
  **Sustituye**, sólo para estos logotipos, la regla A1 del 2026-10-23 (cambiar el tamaño = nueva
  recodificación). Eval `reglas-recodificacion-por-cambio.ts`.
  **Cobro (2026-11-13, pendiente de confirmar con Diego):** la marca sólo fija la medida. El logotipo
  se reusa por su LN… sin cargo LG012A/LG013A y sin pedir recodificación al SP (`cargosDeRecodificacion`
  y `partidas.ts` saltan `deCompra`), como en §2026-10-06 (los servicios no se copian).

## 2026-11-12 · Repetir último pedido

- **2026-11-12 · «Repetir último pedido» a la mano, y sobre la copia sólo ajustes mínimos.** Con
  cliente registrado y ERP conectado, bajo la tarjeta del cliente (`Paso1Cliente.tsx`, FUERA de la
  tarjeta, que sigue con nombre, correo y teléfono nada más) y arriba de «Compras anteriores»
  (`ComprasAnteriores.tsx`) va la última compra no cancelada (folio, fecha, piezas, total) con el
  botón «Repetir último pedido»; las demás siguen debajo con «Comprar otra vez». Un toque lee la
  compra y pregunta (`ConfirmarAccion`, foco en «Cancelar»): cuántas prendas entran, cuáles no y por
  qué; con carrito lleno, «Agregar a lo que hay» o «Reemplazar» (dice cuántas prendas y piezas se
  pierden). Doble toque no duplica: el botón se apaga mientras lee y el folio copiado queda «Ya
  copiada · Deshacer»; «Deshacer» quita todo lo que agregó esa copia (si reemplazó, regresa lo de
  antes). Los avisos viven en el pedido (`copiaDeCompra` en `pedido-erp.tsx`) y se ven en la franja
  «Copiado de PB123 · N cosas por revisar» del momento Armar hasta cerrarla a mano. ERP caído o 404:
  mensaje en español y «Reintentar». La copia fiel (`comprar-otra-vez.ts`, medida fija) no cambia;
  `generado` sigue naciendo en false. Eval `reglas-repetir-ultimo-pedido.ts`.

## 2026-11-13 · Cliente nuevo: teléfono o correo, uno de los dos

- **2026-11-13 · Basta con el WhatsApp o el correo.** «Cuando sea un cliente nuevo, permite que
  pueda continuar SIN poner forzosamente el correo electronico, con que ponga telefono o correo,
  uno de los dos, ya permitele continuar.» En el alta (`BloqueCliente.tsx`) el turno del WhatsApp
  tiene «No tiene WhatsApp · usar su correo»; sin WhatsApp el correo es obligatorio («Sin
  WhatsApp, el correo es su único contacto»). Con WhatsApp el correo puede quedar vacío («Sin
  correo» en la hoja). Lo escrito a medias (teléfono de menos de 10 dígitos, correo sin forma o de
  UNITAM) sigue sin servir. El alta al NT (`alta-cliente.ts`) manda `tel1` vacío cuando sólo hay
  correo; es la regla del propio ERP para prospectos, «Capture por lo menos un teléfono o un
  correo» (`UscProspectosEdit.cs:272-277`). *(Sustituye «nombre, teléfono y correo obligatorios»
  del 2026-11-06; el nombre sigue obligatorio.)* e2e `v46-cliente-y-ficha`, eval
  `reglas-alta-cliente-nt.ts`.

## 2026-11-13 · Pedido FAST y «¿Algo más específico?» verificados hasta sus stores

- **2026-11-13 · FAST y notas del taller.** «Verifica que la casilla de PEDIDO FAST y la caja de
  texto de ALGO MAS ESPECIFICO? lleguen correctamente ambos a sus stores del punto de venta, que se
  marque correctamente el pedido fast y que se guarde correctamente los apuntes que hayan hecho
  las colaboradoras.» Verificado con un pedido real en PRUEBAS (PB 10651, logotipo PB537): una
  partida FAST → `pedidoEnc.superFast='S'` → `pvpedidos.paquete`. La nota de un logotipo nuevo →
  `pvlogoobserv`, completa, con acentos y saltos de línea CRLF como el NT. Si el logo va en más de
  un lugar o trae más de una nota, cada nota abre con «<modelo> <posición>: » en su propio renglón
  (ya no « · »). La nota de un logotipo existente o de un texto va a `pvpedobserv` como «Taller
  <modelo> <posición> (<logo>): …» (el SP sólo escribe `pvlogoobserv` de logotipos nuevos); los
  renglones siguientes llevan 4 espacios de sangría. El bridge, en `/erp/pedido/:serie/:folio`,
  acepta el folio corto y devuelve `paquete`, `observaciones` y `observacionesDeLogos`, sólo
  lectura y sin columnas de domicilio. Evals `reglas-fast-y-observaciones`, `reglas-pedido-pv`,
  `reglas-comprar-otra-vez`. Complementa las del 2026-10-06 (SuperFast) y 2026-11-06
  (`pvlogoobserv` es la caja de especificaciones).

## 2026-11-13 · Estudio de hilos, logotipos a escala, «Personalizar esta prenda» y «Editar logotipo»

Orden de Diego: «quita el EDITOR EN VIVO y las opciones de transparente, claro y oscuro, ponlas en la
seccion del estudio de los hilos. En el estudio de los hilos, haz mas grande la parte de la imagen
[…] Ayudame a dimensionar correctamente los logotipos sobre la previsualizacion de la prenda porque
[…] se ven excesivamente chiquitos […] Cuando se asigne un logotipo a una posicion, quita el punto
verde del centro de esa posicion […] si estoy ya en la hoja del resumen del pedido, y selecciono
PERSONALIZAR ESTA PRENDA, quiero que me permita seleccionar a que paso del proceso quiero ir, si a
LOGOTIPO, ESTUDIO DE BORDADO O REVISAR Y CONFIRMAR, quiero poder revisar, editar y configurar el
logotipo […] no tengo una manera, en la plataforma, de editar el logotipo que subí.»

- **Sin editor en vivo; los fondos van en el estudio de los hilos.** «¿Así está bien?» y el
  arreglo ya no traen el editor en vivo ni los tres fondos. En el pedido, el estudio de los hilos
  trae Transparente · Claro · Oscuro y el elegido es el arte que continúa (`SeccionDeHilos`
  `onFondoFinal` → `Logo.elegirFondoFinal`). El arreglo abre los hilos con «Hilos y fondo» y
  «Volver» regresa ahí; «Convertir en una imagen nueva» queda como botón. El mapa de hilos se lee
  del arte sin fondo. La HD que llega con Claro/Oscuro ya elegido se vuelve a componer sobre ese
  fondo. La imagen crece hasta `clamp(185px, 100dvh − 580px, 47vh)` y el estudio, de su borde
  superior a «Siguiente: dónde va», cabe a la vista en 1536×730, 1920×1080 e iPad (v76, eval
  `reglas-fondos-en-hilos`). *(Sustituye el editor en vivo «en el arreglo y en ¿Así está bien?»
  del 2026-10-29, los fondos «arriba» del resultado del 2026-10-20 y el alto de 23vh del logotipo
  del estudio de hilos del 2026-10-24.)*
- **Logotipos a su cm real y sin verde encima.** Sin medida del ajuste, el bordado se pinta con el
  cm de su tamaño, tomado como lado mayor como hace el NT (`ManualMedidasEditor.cs:1831`), ya no
  con el ancho de tela × factor (antes el pecho chico de la polo salía 6.1 cm en vez de 8.5). En
  el torso de la polo (`PLCS`, medido 59.3 % de la foto) y de la camisa de manga corta (`CACSMC`,
  factor 0.89 medido sobre la foto) manda esa escala; las familias sin medir conservan la suya.
  El logotipo puesto y enfocado ya no lleva el aro verde de 4 px: su foco es una línea fina
  `--azure` de 1.5 px por fuera, sin pisar la tinta. Los puntos de las posiciones vacías se siguen
  viendo (regla del 2026-10-23). Medido en la app (v73): el logotipo ya va a su proporción real; a
  1536×730 lo que se ve chico es la prenda entera (≈215 px de ancho). Agrandarla exige mover la
  bandeja de logotipos o plegar la tira de sub-pasos: pendiente de decisión de Diego.
- **«Personalizar esta prenda» elige el paso.** El botón azul de cada ficha de la hoja pregunta
  primero a qué paso ir (1 Logotipo · 2 Estudio de bordado · 3 Revisar y confirmar, este último
  sólo con bordado) y lleva ahí con esa prenda; dentro de la ventana los tres pasos quedan como
  pestañas. «Revisar y confirmar» muestra sólo esa prenda y su botón dice «Listo, volver al
  resumen». *(Sustituye en parte la del 2026-10-23: la ventana ya no se abre directo.)*
- **«Editar logotipo».** En el paso Logotipo y desde el menú del logo del Estudio de bordado,
  «Editar logotipo» reabre el arte sobre la imagen ORIGINAL del cliente (tablet o QR): recortar a
  mano (entra sólo lo marcado), volver a pasar el recorte automático o usar la imagen tal cual. La
  foto original se guarda en el arte y el borrador (reducida sólo si pasa de 2000 px); el pedido
  levantado nunca la lleva. Si cualquier prenda con ese logo ya está generada, se avisa una vez
  con la caja de la app y cuántas prendas se volverán a generar; al guardar, el logo nuevo
  sustituye al viejo en todas las posiciones y prendas, se apaga el «generado» y cae la firma: hay
  que volver a generar y firmar. Sin foto original, el panel lo dice («No guardamos la foto
  original de este logotipo: vuelve a subirla»). *(La del 2026-10-19 «quita la opción de
  recortarla» sigue vigente en la recepción: el recorte a mano sólo aparece dentro de «Editar
  logotipo».)* e2e v72, eval `reglas-personalizar-elige-paso`.
- **Recorte de Burger King (pendiente).** El logo digital sobre fondo liso deja a medias la franja
  de fondo entre los panes (35 %, 28 %, 31 %, 18 % en las variantes sintéticas). La regla que la
  quita entera (`esFranjaPasante`, `interior-lleno.ts`) está escrita pero NO cableada: borraba
  contraformas con dos rendijas (O, aros), contra la regla del 2026-10-26. Lo vigila
  `reglas-vector-burger-digital` como cifra mala conocida. Mientras tanto, «Editar logotipo» es la
  salida.

## 2026-11-13 (noche) · Sin «Ajuste del bordado», logos que se quitan y bordado HD

Orden de Diego: «BORRA ESTE BOTON DE AJUSTAR LOGOTIPO Y TODO ESO QUE ESTA AHI DENTRO DE AJUSTE DEL
BORDADO, eso es de las primeras versiones […] permite que se puedan borrar los logos que ya se
asignaron a una posicion […] [los copiados de comprar otra vez] se tienen que deshabilitar para que
[no] se pueda editar el tamaño y dimensiones […] pero necesito que si se pueda editar la prenda y
quitar y agregar logos […] mira el bordado del logotipo de IMSS BIENESTAR [PB534, pedido de prueba PB
10645], ese efecto de bordado es el que necesito que todos los bordados tengan […] extremadamente HD
su resolucion de bordado, viendose los hilos del bordado del logotipo, y como que el 3D del logotipo».

- **Sin «Ajustar logotipo» ni «Ajuste del bordado».** El 4.1 del logotipo (también el que llega con
  «Comprar otra vez» o al repetir el último pedido) ya no tiene el botón azure ni su panel. La
  medida, la posición, los hilos, el fondo y el arte se cambian en «Tamaño y ajustes», el estudio de
  hilos y «Editar logotipo». Se fueron con él el tamaño con la rueda del mouse, el antes/después del
  bastidor y el portal del vector dentro del pedido; `/logotipo` conserva su propio ajuste.
  *(Sustituye la parte de «Ajustar logotipo» en azure del 2026-10-24 y la mención a la rueda.)*
- **«Quitar de esta posición».** Todo logotipo asignado se puede quitar de su posición, incluidos los
  copiados de «Comprar otra vez» / «Repetir último pedido»; ofrece «Deshacer». De los copiados el
  tamaño y las dimensiones siguen bloqueados (medida fija), nunca nacen generados, y la prenda se
  sigue editando. e2e v67, v73-comprar-otra-vez-editable, v74-comprar-otra-vez-flujo-real.
- **Bordado HD como Wilcom.** Todo logotipo con técnica «bordado» de arte plano o subido por el
  cliente se pinta con el motor HD (`src/lib/bordado/motor-hd`): satín con dirección en lo angosto,
  tatami en hileras a 174° (medido sobre PB534) en lo ancho, huecos encerrados en tatami, relieve con
  sombra corta, hilos visibles al acercar (hasta 2048 px), sin inventar colores. Se ve en el estudio
  (marcas sobre la foto), la lente, «Revisar y confirmar», las 4 vistas y la hoja. DTF/impreso, vinil
  y parche conservan su vista. Los logos del NT que ya traen el efecto de Diseño (85.6 % del censo de
  `conocimiento/logotipo/12-efecto-wilcom.md`) se ven como hoy: quitarles la tela queda APAGADO hasta
  que `separable` sea seguro (3 de cada 10 salían con defectos). Es sólo visual: el arte que viaja al
  NT, los montos y la huella de la firma no dependen de la capa HD. e2e v75, eval
  `reglas-motor-bordado-hd`, `reglas-clase-de-arte`.

## 2026-11-13 (noche) · Espalda centrada, punto verde de la espalda y más brillo al hilo

Orden de Diego: «Cuando arrastre hacia ESPALDA un logo, que automaticamente se ponga en "LOGOTIPO
ESPALDA CENTRADO" no en el numero 1 […] le asigne a la parte de la espalda un logotipo y NO se quito
el punto verde […] cuando asigno un logotipo y le da el efecto de bordado, SE VE MUY OSCURO, deberia
de verse MUCHO mas brilloso y REAL, asegurate porfavor de SIEMPRE CENTRAR BIEN los logotipos, OJO: EL
EFECTO QUE LE DISTE DE BORDADO, ES EL MEJOR QUE LE HAZ DADO EN TODO EL PROYECTO, DEJA ESTO IGUAL SOLO
DALE MAS BRILLO AL HILO».

- **Soltar en la ESPALDA cae en «LOGOTIPO ESPALDA CENTRADO».** Se busca por descripción, no por
  número: «LOGOTIPO ESPALDA CENTRADO» (camisa, R2) o, como la nombra la polo, logotipo + espalda +
  centrado («Bordar logotipo centrado en espalda a 4 cm…»), nunca la variante 3D, girada ni de texto.
  Si la prenda no la tiene, rige la posición principal del 2026-11-09. Un texto nunca cae ahí.
  (`posicionPrincipal` / `esEspaldaCentrado`, eval `reglas-posicion-principal`.)
- **El punto verde de la espalda se apaga** en cuanto su región lleva un logotipo, igual que en
  pecho izquierdo (`puntoDeParte`, Editor.tsx).
- **Más brillo al hilo, mismo efecto.** El bordado HD conserva satín, tatami a 174°, ángulos y
  relieve; el color medio de cada hilo queda ≈ al color del arte (98–103 % de su luminancia, nunca
  más oscuro), las crestas brillan más claras que el arte, los valles son menos oscuros y la sombra
  sobre la tela es más suave; el hilo blanco no se quema. El HD queda centrado sobre el arte (misma
  caja, centro de tinta ±1 px). Eval `reglas-motor-bordado-hd` (casos 19 y 20).

## 2026-11-14 · Generar el bordado ya no es obligatorio

- **2026-11-14 · Sin «a huevo» ver el bordado generado.** «quita la restriccion de que el cliente
  a huevo tiene que ver el bordado generado, NO ES DE AHUEVO ESO». Un bordado sin generar ya no
  detiene la firma ni el pedido: `revisarCierre` (`src/lib/cierre.ts`) ya no pone la falta «Hay un
  bordado sin generar», `listoParaCerrar` (`momentos.ts`) ya no la exige y la lista para levantar
  (`menu-de-tamano.ts`) la marca «(opcional)». «GENERAR MI BORDADO» sigue disponible y `generado`
  nunca nace true; los demás taps (consentimiento, activar bordado, elegir, firmar, confirmar)
  siguen intocables. La firma se amarra al arte y sus parámetros. Se retira la alarma «bordado sin
  generar / por verificar» del cierre (e2e v43 y v62 que la tocaban, retirados; v43 nuevo «sin
  generar: se puede firmar»). *(Sustituye el tap 4 obligatorio de `docs/AUDITORIA GENERAL.md` y la
  alarma del 2026-10-15.)*

## 2026-11-14 · «Personalizar esta prenda» sin menú repetido, espalda centrada (3.ª vez), punto verde y textos

Orden de Diego: «en la hoja final del resumen del pedido, si le doy click a personalizar esta
prenda, se me despluega 1 LOGOTIPO, 2 ESTUDIDO DE BORDADO Y 3 REVISAR Y CONFIRMAR, eso no lo quiero
ahi, solo queria que los botones de esas 3 partes, se puedan dar click […] Si lo arrastro hacia
espalda, SIGUE PONIENDOSE MAL LA POSICION, ENTIENDE PORFAVOR ES LA QUE DICE LOGOTIPO ESPALDA
CENTRADO, ES EL NUMERO 3 DENTRO DE LA LISTA DE SUB POSICIONES, porfavor ya es la tercera vez que te
lo pido y SIGUE SIN ELIMINAR EL PUNTO VERDE […] Otra cosa necesito que YA implementes todo lo de
textos […] ya deberia de estar impecable todo el ux ui».

- **«Personalizar esta prenda» sin menú de paso ni pestañas repetidas.** La ventana abre directo y
  la tira «1 Logotipo · 2 Estudio de bordado · 3 Revisar y confirmar» es la que se toca. «3» sin
  generar es el mismo toque explícito que «Generar el bordado» (generar es opcional, ver arriba):
  pregunta por las posiciones vacías y genera SÓLO esa prenda (`marcarGeneradoPartida`). Junto a
  la tira se lee ««3» genera el bordado y abre la revisión.», en su 4.ª columna, sin agregar
  renglón. El botón de generar se llama «Generar mi bordado personalizado» en el flujo y «Generar
  el bordado» en la ventana; con un texto que el NT rechazaría se apaga y dice por qué.
- **Soltar en la ESPALDA = «LOGOTIPO ESPALDA CENTRADO».** El cuerpo de atrás (sin el cuello) es
  una zona: cualquiera de sus puntos cae en la posición cuya descripción es EXACTAMENTE «LOGOTIPO
  ESPALDA CENTRADO» (camisa 0803R2); si la prenda no la tiene, la que casa logotipo + espalda +
  centrado (polo 0803B8). *Pendiente de Diego:* en las listas capturadas del ERP el n.º 3 no es esa
  posición (camisa «Espalda baja» #1 es R2; polo «Espalda alta» #3 es 0801G9); se le preguntó de
  qué prenda habla.
- **Al asignar, se apaga el punto verde de ESA posición** y el de los puntos encimados con ella;
  los demás puntos libres siguen (un punto libre agrega, regla del 2026-10-23).
- **Medida congelada.** Un logotipo cuyo tamaño no se cambia (otra sucursal, «Comprar otra vez»)
  conserva su medida al moverlo de posición; la tarjeta de su escalón muestra esa medida y las
  demás ningún número (`medidaCongelada`, `numeroDeLaTarjeta`).
- **Textos.** Cada posición nueva pregunta «Logotipo · Texto» (`QueVaEnLaPosicion`); «Agregar
  otro», «Subir nuevo bordado», «Reemplazar» y «Editar logotipo» ya contestan Logotipo. El texto
  se cobra con la misma regla de ruta que el ERP (`articuloDeRuta`; rutas 3, 13 y 23; la 123 es
  hueco declarado), acentos visibles y aviso de letra que revisa todos los nombres. Las cintas
  siguen en pausa.
- **Un solo regreso en el estudio de hilos.** Ahí manda su «Volver»; la barra de «Atrás» del pie
  ya no se pinta en hilos.

## 2026-11-16 · El logotipo se ve del mismo tamaño en todas las prendas

Orden de Diego: «en polos, un logotipo pecho izquierdo mediano se ve de un tamaño diferente sobre una
camisa de manga larga, en la camisa se ve más chico […] sí, ponlo igual que en la polo, no como el ERP».

- **A escala del torso de SU foto.** El bordado se pinta con el cm de su tamaño (pecho izquierdo
  «Mediano» = 10.7 cm en polo y en camisa) y la escala de la foto de cada prenda: el torso medido
  en su foto de frente (`scripts/calibrar-modelos/medir-torso.mjs` → `torso-medido.generado.ts`;
  sin medida, la mediana de su familia). Antes, camisas de manga larga, camisa ejecutiva, blusas,
  batas, chalecos, filipinas y sudaderas se pintaban con el encuadre de su posición y salían
  28–43 % chicas (pecho izquierdo de camisa CACSML: 12.5–14.5 % del torso contra 20.8 % en la polo).
  Supuesto declarado: el torso real es el de la polo de referencia (no hay medida de prenda en cm).
  Sólo visual: la medida que viaja al NT y el cobro no cambian. Eval `reglas-escala-del-bordado`.

## 2026-11-16 · Los huecos de las letras son fondo

Orden de Diego: «lo de los huecos de la A y R, resuélvelo, aunque yo lo haya dicho, tal vez tú lo
entendiste mal o yo me expliqué mal, pero no tiene sentido dejar eso; déjalo de tal manera que
recorte todo perfecto y mantenga el logotipo completo y con calidad HD».

- **SUSTITUYE la parte de contraformas de la regla del 2026-10-26** («lo encerrado —letras blancas,
  contraformas, anillos— queda con sus píxeles originales»). El resto de esa regla sigue: el blanco
  que ES diseño se queda.
- **El hueco de una LETRA del color del fondo es transparente** (A, R, O, D, P, B, a, e, 8…): sobre
  tela oscura se ve la tela, no un parche blanco. Es letra el componente que va en un renglón (≥ 3
  piezas de altura parecida, una tras otra, con la misma línea de base o de altura), toca el fondo
  de afuera y su hueco es ≤ la mitad de su caja (`conContraformasDeLetrasAbiertas` en
  `interior-lleno.ts`, llamado en `pipeline-logotipo.ts`).
- **Se queda opaco** el blanco interior de un componente grande y único: el relleno del escudo, el
  rociador dentro de la flama, el anillo de Target, el globo de Pepsi, las letras dentro de un sello.
- Carpeta de 50 logotipos: cambian 11 (The North Face, National Geographic, Corona, Bacardí,
  Target, Guinness, Pepsi, «COMPANY NAME», New Balance, ANGELA, FIRESA) y en todos sólo se abren
  huecos de letras; ningún blanco de diseño se pierde. Eval C36 `reglas-vector-cuarto-con-puerta`.
- **2026-11-17 · «Que SIEMPRE funcione y recorte correctamente todos los logotipos: sólo recortar lo
  que está afuera del borde».** Tres huecos de letra que seguían blancos: (1) letras que se TOCAN
  («CO» de COMPANY) cuentan como letra si van pegadas a un renglón de su misma altura (hasta 8 ×
  su alto de ancho); (2) la marca de agua que cruza un hueco (la «A» de NAME) ya no lo bloquea: los
  componentes encerrados en la caja de la letra, más del color del fondo que de la letra, se van con
  el hueco (un punto del color de la letra se queda); (3) un hueco que sale al exterior por una
  boca angosta que la separación cerró a medias (la «e» de pepsi; ≤ 12 % de su borde toca el fondo
  de afuera y cabe en la caja de su letra) es fondo. Carpeta de 50: cambian 6 (logoejemplo, Pepsi,
  Nestlé, Lacoste, FIRESA, ANGELA), en todos sólo píxeles opacos → transparentes dentro de letras.
  Eval C36 `reglas-recorte-letras-pegadas`.

## 2026-11-16 · El hilo elegido en «Hilos y fondo» se ve en la prenda

- **2026-11-16 · «El color del hilo no se actualiza en la previsualización».** El hilo que una persona
  pone en el estudio de hilos (origen «a mano») manda sobre el color del arte en la marca del
  estudio, en «Revisar y confirmar», en la lente, las 4 vistas y la hoja, igual que el cambio de la
  hoja 5.1. Lo sugerido por el sistema no recolorea; un hilo sin RGB en el catálogo no se pinta.
  `hiloElegido` / `coloresQueSeVen` en `src/lib/hilo-por-prenda.ts`; e2e `v77-hilo-elegido-en-la-prenda`,
  eval `reglas-hilo-elegido-en-la-vista`.

## 2026-11-17 · El recorte de logotipos es una habilidad guardada

Orden de Diego (2026-11-16): «estandariza ya lo de los logotipos … identificar los bordes del logotipo
y sólo recortar lo que está afuera del borde, lo de adentro no … guarda en una carpeta aparte el
código … guárdalo como código-función-recorte».

- **Regla del recorte:** fondo es sólo lo conectado al exterior del logotipo; lo de adentro conserva
  sus píxeles. Única excepción: el hueco de una letra del color del fondo se vuelve transparente
  (entrada del 2026-11-16). El mismo logotipo da siempre el mismo arte (`arte-vigente.ts`, reintento
  de la HD con servidor ocupado).
- **La copia:** `habilidades/codigo-funcion-recorte/` guarda el código exacto que funciona (`fuente/`,
  `MANIFIESTO.json` con commit y sha256), la huella de cómo recorta los 52 logotipos de la carpeta de
  entrenamiento (`huella-del-banco.json`) y los comandos para verificar y restaurar. La etiqueta de
  git `recorte-funciona-2026-11-17` marca esa versión. Una mejora entra sólo con prueba que falla
  primero, compuerta sin regresión y huella revisada; luego se guarda la nueva versión.

## 2026-11-17 · Un nombre distinto por pieza y por talla llega al ERP

Orden de Diego (2026-11-17): «en ese modelo vienen 4 tallas diferentes, y necesito que cada uniforme
tenga el nombre bordado de una persona diferente».

- **Camino único, el del POS:** el texto viaja como DATOS por `Usp_InsPedidoPv` v4.5 (sin cambiar el
  SP): un `pvpednombre` por persona, `pvpednommod` con la cantidad de piezas de cada (persona, talla),
  y el cobro LG006A/LG007A por la partida entera en `pvPedKitLog`. Igual que el NT
  (`PedidoItemTalla.cs:130-137`, `EditorPedido.cs:2130-2210`) y el pedido real VR-6695.
- **`TextoBordado.nombresPorPieza`** (`{ talla, cantidad, textos[] }`) viaja en la solicitud sólo con
  las piezas de su talla (`pedido-solicitud.ts`, `contrato.ts`) y `textos-entrega.ts` lo convierte en
  nombres y ligas con cantidad. Depto y texto3 son los del texto base, comunes a todas.
- Una pieza sin nombre o una lista que no cuadra con las piezas es pendiente de captura: nunca viaja
  con el nombre de otra persona. Eval `reglas-textos-erp` («NOMBRE POR PIEZA»).
- **En pantalla, sutil (2026-11-17):** el interruptor «Un nombre distinto por pieza · N piezas» vive
  dentro de «1 · Nombre», debajo del campo; apagado (lo de siempre) la pantalla queda igual: un texto
  para todas. Prendido, el campo se cambia por la lista agrupada por talla (`Talla 42 · 5 piezas ·
  3/5`), con «Cabe ✓» por pieza, Enter a la siguiente, «Pegar lista», «Usar «nombre» en las vacías»
  y «Ajustar a N piezas» si cambian las cantidades. Una pieza vacía queda vacía (marcador, no valor).
  La prenda dibuja el nombre de la pieza enfocada (`piezaEnVista` + `textoDeVista`, sólo previa: no
  viaja al ERP ni tira la firma). Sin colores ni letras nuevas. e2e `c37-nombre-por-pieza`.

## 2026-11-18 · Cada logotipo en el lugar de SU clave, traducido del dibujo del NT

Orden de Diego (2026-11-18): «cuando aplico la misma personalización a todas las prendas … pone MUY MAL
las posiciones de la espalda o de los pechos … calibra la posición que cada modelo tiene disponible»;
«existen en el dibujo del NT, necesito que desarrolles un sistema de traducción entre esas coordenadas
y las asignes completa y correctamente en las posiciones de nuestras fotos».

- **D1 · «Aplicar a todas» respeta el nivel del origen.** La equivalencia busca primero la misma
  parte, lado y nivel (cuello, canesú, centro, baja) en el destino, aunque ahí sea una clave menos
  usada; nunca cambia de parte (un pecho no cae en la pierna ni en el cuello). Si no hay esa celda,
  la principal de la zona. **Modifica** el criterio «la más usada» de la equivalencia.
- **D2 · Principal = la más usada del tipo de prenda.** Nadie valida a mano: primero las principales
  (pecho izquierdo, pecho derecho, espalda, manga derecha, manga izquierda), luego las secundarias. La
  principal de cada zona es la clave de logotipo más usada del tipo en 6 meses (sin TEXTO, 3D, girada
  ni «NO USAR»; en la espalda gana la «ESPALDA CENTRADO»). `EnListado` del ERP sólo desempata.
  **Sustituye** el criterio 3 («sólo las EnListado») de la entrada del 2026-11-09.
- **D3 · Sólo la espalda centrada queda «para revisar».** Si la espalda centrada del origen no tiene
  equivalente centrado en la prenda destino, sólo esa posición va a «para revisar» con su motivo;
  pecho y mangas sí se aplican. **Modifica** la entrada del 2026-11-04, que mandaba la prenda entera.
- **D4 · 080607 se ofrece.** «BORDAR TEXTO 1 Y TEXTO2 LADO DERECHO» (blusas) entra en el menú de
  texto de «Pecho derecho»: «¿por qué no se ofrecería?».
- **D5 · El punto sale del dibujo del NT.** Cada clave cae donde la pinta el NT sobre su dibujo
  (`pvuRegionPrenda` PoscTop/PoscLeft sobre `GruposSolicitud/{Clase}/{vista}.jpg`), traducida a cada
  foto por cuello, hombros, axilas, bastilla y mangas medidos en la foto, y separada con los cm de su
  descripción. La talla no mueve el punto (el ERP no tiene medidas de prenda por talla; sólo cambia el
  tamaño máximo). Lo que no se puede leer con confianza queda como hueco con su motivo, nunca en un
  punto genérico.
- Toda duda se contesta en el ERP (SQL Server), no se le pregunta a Diego.
- **La copia:** el código que calibra queda guardado aparte en `habilidades/codigo-calibracion-posiciones/`
  con su manifiesto, como el recorte.

## 2026-11-19 · Catálogo sin nombre en la tarjeta

- **La tarjeta del catálogo no lleva el nombre de la prenda** (Diego: «que no se vean los nombres
  de las camisas, que se vean solamente las previsualizaciones de las prendas más grande y ya
  cuando le pican, que salga el nombre así como está»). La foto ocupa el alto que dejaba el
  nombre; la familia/color y el precio se quedan. Al picarle, la ficha muestra el nombre igual
  que antes. Sustituye el nombre de hasta 3 renglones de v44 H18 (`Paso2Prendas.tsx`).
  Excepción por placeholder honesto: la prenda **sin foto** («Foto pendiente») conserva su
  nombre, porque sin foto ni nombre la tarjeta no diría qué prenda es.

## 2026-11-23 · Ajustes rápidos y textos con clave

- **Buscador de cliente sin círculo de iniciales ni letra de títulos en el nombre** (Diego: «no me
  gusta ni el círculo con las iniciales del cliente, ni la tipografía que usa para el nombre…
  puede rediseñarse de una manera mucho más actualizada y dinámica»). Resultados y ficha «¿Son sus
  datos?»: sin círculo, nombre en la sans de los tokens (Geist 600) mostrado como nombre propio
  (sólo presentación; el dato y el envío al ERP no cambian), franja de acento y estados de toque.
  La ficha sigue siendo nombre, correo y teléfono, SOLO ESO (2026-11-06). Sustituye las
  «iniciales en círculo» de la entrada del 2026-10-28. `Paso1Cliente.tsx`, `cliente-tela.css`,
  `src/lib/nombre-propio.ts`.
- **Categorías del catálogo se arrastran de lado** con dedo y con mouse (Diego: «que las
  categorías se puedan arrastrar hacia un lado… será touch»). Un arrastre de más de 6 px no
  elige categoría; la rueda vertical mueve la fila; la elegida se centra. `useCarretes.ts`.
- **Carrito en vidrio esmerilado gris claro** *(sustituido 2026-11-24 noche: gris oscuro)* (Diego: «en vez de ser blanco, sea medio gris
  claro y con el efecto de transparencia, frosty glass, como los menús de Apple»). Fallback gris
  sólido sin `backdrop-filter`. Es excepción explícita al apagado general del desenfoque en tablet.
- **Fuera «Lleva bordado» / «Sin bordado» del carrito** (Diego: «elimina los botones de LLEVA
  BORDADO y SIN BORDADO, que ya no salgan»). Una prenda lleva bordado cuando tiene uno definido en
  el estudio («Personalizar bordado» de su renglón). Un bordado empezado sin posición sigue
  frenando «Pagar ahora». Sustituye las entradas del 2026-10-15/16 sobre esa marca.
- **Textos: la clave primero.** Tras «Texto» se elige la clave: «1 renglón · LG006A» o «2
  renglones · LG007A», nada preseleccionado (sigue siendo el tap 3). Verificado en el código del
  NT y en el SQL vivo: **no existe una tercera clave**; «texto 2 y 3» es LG007A con ruta «23»,
  «texto 1 y 3» es LG007A «13». `ClaveDelTexto.tsx`, `src/lib/texto-reparto.ts`.
- **Máximo 3 renglones de texto por prenda, sólo en pecho izquierdo y pecho derecho**, repartidos
  como decida el cliente (1, 2, 2+1, 1+2, 1+1+1). Las rutas se asignan por orden sin huecos
  («12»+«3», «1»+«23», «1»+«2»+«3»); cada pieza manda un solo consecutivo de `pvpednombre` con
  sus 3 textos y un renglón de cobro por posición. Extiende la entrada de textos del 2026-10-06.
- **Logotipo y texto en el mismo pecho** (Diego: «un texto de máximo 2 renglones y arriba 1
  logotipo… PECHO IZQUIERDO ARRIBA o PECHO DERECHO ABAJO»). Excepción, sólo para texto, a «una
  celda = un logotipo»: un texto en una zona con logotipo no lo reemplaza; van en claves de
  posición distintas, como en el ERP. Se ofrecen las posiciones reales del ERP (arriba del
  logotipo, 0.5 cm abajo/de separación del logotipo…). **«5 CM ARRIBA» no existe en el catálogo
  del ERP**: hueco declarado, no se inventa.
- **La previa del texto es a escala física real**, pegada arriba o abajo del logotipo de su
  pecho sin encimarse, cada renglón con su letra y su hilo; el estudio se acerca solo al pecho
  para que se lea. No se agranda el texto: la previa es lo que el cliente firma.

## 2026-11-23 (tarde) · Previsualización: un solo motor, logo + texto juntos

- **Una sola fuente de verdad para dibujar** (Diego: «la previsualización es la herramienta
  fundamental… que se sienta extremadamente REAL»): estudio, revisar, 4 vistas, hoja y PDF piden
  sus cajas a `src/lib/escena-de-prenda.ts`. Escala física real siempre (no se agranda: es lo que
  se firma); el texto hereda la escala del logotipo de su pecho.
- **Logotipo y texto conviven en el mismo pecho**: soltar o mover un logotipo a un pecho que sólo
  tiene texto lo agrega en la clave de logotipo de esa zona, no reemplaza ni intercambia el texto.
  Logotipo sobre logotipo sigue igual (2026-10-23).
- **Arriba / Abajo del logotipo y separación en cm la elige la colaboradora** (0.5 a 10 cm, paso
  0.5). La clave ERP no cambia («5 CM» no existe en el ERP); la separación viaja a Bordados como
  observación («Texto 1 y 2 arriba del logotipo, a 5 cm»). `src/lib/texto-separacion.ts`.
- **El texto se borda en satín real** con el mismo motor que el logotipo (puntada de columna,
  relieve, luz), cada renglón con su letra y el color real de su hilo.
- **Puntos verdes de 10 px**, un solo tamaño; área de toque de 44 px intacta.
- **Estudio interactivo**: tocar un bordado lo selecciona (logo y texto con áreas distintas) con
  mini-barra Acercar · Arriba/Abajo · −/+ cm · Quitar; el acercamiento encuadra logo + texto
  juntos; mientras se escribe el texto, la prenda se ve en vivo.

## 2026-11-23 (noche) · El texto se personaliza sobre la prenda; fuera Acercar y Quitar

- **Fuera la mini-barra «Acercar / Quitar / Arriba / Abajo / − cm +»** (Diego: «no me gusta eso de
  ACERCAR y QUITAR, elimínalo, con el puro zoom está bien»). Zoom por rueda (hacia el cursor),
  pellizco y doble toque (acerca al punto o al grupo logo+texto; otro doble toque regresa).
  Quitar vive sólo en la × de la tira de posiciones. La barra − % + de abajo se queda (2026-10-30).
- **Camino del texto visual** (Diego: «MENOS texto y MENOS presionar botones… más visual… lo más
  RÁPIDO Y COMPLETO»): la clave se elige con mini camisas de 1 o 2 renglones; la posición se toca
  en la foto grande de la prenda (zonas válidas que laten con el texto fantasma en su lugar real);
  arriba/abajo y cm se ARRASTRAN (etiqueta de cm con imán de 0.5, cruza el logotipo para cambiar de
  lado); letra como muestras «Aa» e hilo como pastillas del color real. De 12 toques + 2 campos a
  3 gestos + 2 campos. `src/components/flujo/paso3/texto/`.
- **Escenario del estudio**: la prenda flota en un estudio claro (sin tarjeta blanca ni fondo
  navy), contorno fino al seleccionar, etiqueta «posición · medida» al tocar, puntos que se
  desvanecen arriba de 150 %.

## 2026-11-24 · Estudio por puntos (GRUPO · TIPO · VISTA), historial, cierre en una pantalla, Fast

- **Puntos verdes por región real del ERP** (Diego: «GRUPO, TIPO y VISTAS… definen cuántos puntos
  verdes… NO TODAS LAS PRENDAS TIENEN LA MISMA CANTIDAD»): un punto por región que el ERP dibuja
  para el grupo (`Id_Clase`) en esa vista (`pvuVistasTiposPrenda`), y sólo si al tipo
  (`Id_TipoPrenda`) le queda ≥1 posición tras filtrar técnica, logotipo/texto y talla.
  `src/lib/puntos-por-region.ts`. Sustituye la fusión de bolsa y bajo frente en su pecho
  (`FAMILIA_DE`, 2026-10-13; sigue sólo para el puño).
- **Fuera la botonera de posiciones del estudio** (sustituye 2026-10-21 «Más partes» y la lista de
  partes principales, y 2026-10-26 «una sola subposición»). Se queda «Tamaño y ajustes». Toque al
  punto = su posición más usada; clic derecho (PC) o presión larga (tablet) = las **6 posiciones
  más usadas** de esa región para ese tipo de prenda, separadas para logotipo y para texto
  (historial real `pvPedKitLog`, 12 meses), + «Ver todas (N)». Al elegir, el bordado se mueve a
  esa posición. Texto «a 5 cm» del logotipo sigue viajando como observación (no existe clave).
- **Nombre de la prenda** visible como título del estudio. Estudio rediseñado: escenario ancho,
  panel derecho como ficha del bordado (sin pestañas), «Generar» botón a la derecha.
- **Textos y medidas que no caben NO avanzan**: si el texto o la medida libre del logotipo excede
  el máximo del ERP para esa posición y talla, «Siguiente»/«Generar» se deshabilita con la razón
  en una línea (sustituye 2026-10-16 «puedes continuar, Bordados lo revisará»). Sin máximo del ERP:
  no bloquea y lo dice. `src/lib/limite-de-medida.ts`.
- **Copiar pedido + texto no borra logotipos**: «Texto» sobre una posición con logotipo agrega el
  texto en una clave de texto libre del mismo pecho; sólo pregunta si no hay lugar (matiza
  2026-10-28/11-14 «confirmación de pérdida»). `src/lib/texto-sobre-logo.ts`.
- **Historial de pedidos**: fuera las cajas «Última compra / Compras anteriores» del catálogo
  (sustituye 2026-10-06); botón flotante azul marino a la derecha con la lista total del cliente
  y «Ver hoja de pedido» (PDF rearmado con datos del ERP; sin firma ni previa porque nadie las
  guarda: lo dice). «Repetir último pedido» del paso 1 se queda.
- **Carrito: «Vaciar carrito»** en un toque con «Deshacer» 6 s (en lugar de doble verificación,
  2026-10-16).
- **Pedido Fast se mueve a la hoja final** y se cobra (sustituye 2026-10-06 «sólo marcarlo»,
  2026-10-08 «Fast sin cobro», 2026-11-13 casilla en el estudio): +$40 por logotipo bordado
  (34.48 + IVA) y +$50 por digitalización (43.10 + IVA), de `pvPrecioSF`; viaja dentro del precio
  unitario como lo graba el NT. Textos, cintas y corte de manga sin Fast.
- **Recodificaciones gratis siempre**, con o sin Fast (Diego eligió «Gratis siempre»; sustituye
  los cobros de 2026-10-16 y 2026-10-23).
- **Listas de precios en la hoja final**: elegir una lista la aplica a todas las partidas; luego
  se edita cada partida como hoy.
- **Resumen y firma en una sola pantalla** (única regla liberada para bajar clics; sustituye
  2026-10-28 «Pedido → Firma en dos pantallas» y 2026-10-06/19/23 «Sí, así va»). Consentimiento,
  firmar y levantar siguen siendo toques propios. «Ver desglose y firmar» (2026-10-20) se renombra
  «Revisar y firmar» y sigue. NO liberados (siguen como estaban): autoavance, bienvenida con dos
  burbujas, sugerir posición desde el historial, «Repetir» con pregunta.
- **Con IVA en la hoja final**: con el interruptor en «Con IVA», cada renglón del desglose muestra
  su importe con IVA y los renglones suman exacto el total del servidor (antes los renglones salían
  sin IVA aunque el total sí lo llevara). Con «Sin IVA», como antes. Lo que viaja al ERP no cambia.
- **La medida libre del logotipo ya no se ajusta sola al aro al escribirla** (sustituye
  2026-11-06): la medida escrita se queda, sale en rojo y «Generar» se deshabilita con la razón
  («… máximo 13 cm de diámetro. Corrige la medida para continuar.»). La rueda sobre el logotipo
  sigue acotada al aro.
- **Clic derecho / presión larga sobre un logotipo ya puesto** abre primero las 6 posiciones más
  usadas de su región (elegir una lo MUEVE ahí); las acciones del menú del bordado (2026-10-20:
  tamaño, cambiar posición, + texto, editar, reemplazar, quitar) siguen al final del mismo menú.
- **Texto arriba / abajo del logotipo con su propia clave**: dos zonas tocables (arriba y abajo);
  cruzar el logotipo cambia la clave ERP a la de ese lado (`src/lib/texto-lado-del-logo.ts`). Si el
  ERP no tiene clave para ese lado (p. ej. 2 renglones abajo en camisa) va en la clave general y la
  pantalla lo dice; «a 5 cm» sigue en la observación.
- **Pedido Fast como renglón propio en la hoja** («Pedido Fast · N logotipos · M digitalizaciones»).

## 2026-11-24 (tarde) · Ajuste automático con explicación; texto que se ve y se elige

- **Lo que el ERP no acepta se ajusta solo, con explicación** (Diego: «que ella misma lo ajuste…
  una mini pestañita que explique por qué… y proponga nuevas medidas… ACEPTAR para cerrarla»).
  Sustituye el «bloquear sin ajustar» de la mañana: la medida libre del logotipo se baja a la más
  cercana que cabe conservando la proporción (al pausar 0.9 s, salir del campo o Enter); el texto
  baja la letra sola (partir en 2 renglones sólo con botón, porque cambia lo cobrado). Mini ventana
  junto al campo: por qué, «Pediste → Quedó», botón «Aceptar». Avisos amarillo/rojo se quedan; sólo
  se bloquea si queda algo inválido. `src/lib/propuesta-de-medida.ts`, `AvisoDeAjuste.tsx`.
- **Camino del texto**: la pestaña ocupa todo el espacio aunque haya varios logotipos; zonas
  con nombre («Pecho izquierdo · abajo del logotipo»), un toque coloca; la vista se acerca sola al
  grupo logotipo+texto de frente («Ver prenda completa» / «Acercar al texto»); el texto crece al
  subir la letra (letra por omisión 7 mm, la misma del ERP); «Siguiente» botón compacto.

## 2026-11-24 (noche) · Hoja oficial, vidrio gris oscuro, estudio con ajustes abiertos

- **«VER HOJA DE PEDIDO» del historial es la hoja OFICIAL del NT** (Diego: «deberías mostrarme el PDF
  oficial de esos pedidos»). El NT no guarda PDF: arma el reporte `RptPedido` (DevExpress,
  `spu_Pedidos_Rpt`) al imprimir. Se reproduce esa plantilla (encabezado, columnas MODELO→IMP. NETO,
  logotipos con posición/observación, pie con importe con letra, IVA, leyendas y firma) con lectura
  SELECT del bridge; precio/importe/surtido por partida y precio por logotipo reales. Sin RFC,
  domicilio ni correos del cliente (pendiente decisión de Diego). `src/lib/pdf/hoja-de-pedido-erp.ts`.
- **Todos los menús en vidrio esmerilado GRIS OSCURO con letra clara** (Diego: «el del carrito es
  blanco, ese y el de todos los menús hazlo más gris oscuro»). Sustituye el «carrito gris claro» del
  23-nov. Una sola receta `.vidrio-menu` + tokens `--vidrio-menu-*`.
- **Estudio: «Tamaño y ajustes» abierto por omisión** (al entrar, al colocar y al tomar un logotipo con
  posición); si lo cierran, se respeta hasta tomar otro logotipo. La instrucción del punto verde va
  chica, en 2 renglones, junto a las pestañas (fuera de la prenda).
- **El pellizco acerca la prenda, nunca la página** (bug «la imagen se quedó bugueada» al hacer zoom).

## 2026-11-24 (noche 2) · Vidrio iOS, lupa en clic derecho, ajustes sin doble scroll, texto que pregunta dónde

- **Menús: vidrio esmerilado estilo iOS** (Diego: «menos transparencia y ligeramente más claros, frosty glass
  como en iOS»): fondo `--vidrio-menu-solido` (mitad neutral-700/800) al 90 %, `blur(36px) saturate(1.8)`,
  filo claro, brillo superior, sombra amplia; todo texto interior AA.
- **Lupa del estudio: se enciende/apaga desde el clic derecho** (o presión larga) sobre la prenda, el punto o el
  logotipo («Lupa · Encendida/Apagada»); por omisión encendida, se recuerda en el navegador.
- **«Tamaño y ajustes» llega al pie de la prenda y nunca hay doble scroll** (sustituye 2026-10-23 «la hoja del
  panel se desplaza por dentro»: en ventanas bajas sólo se desplaza la página).
- **Texto nuevo:** primero pregunta «¿Dónde va el texto?» (chips con las posiciones válidas o tocar la prenda; no
  se escribe antes de elegir; «Cambiar» vuelve a preguntar); la previa muestra SÓLO la posición elegida; zoom
  (rueda, pellizco, −/+), desplazar la vista y doble clic para volver; controles más chicos; colores = catálogo
  del estudio de hilos (mismos 111 hilos, nombres en español, mismo orden). Sustituye «tocar una zona de la foto»
  como primer paso cuando la prenda ya tiene logotipos.

## 2026-11-25 · Menús opacos

- **Ningún menú deja ver el fondo** (Diego: «se sigue transparentando el menú de carrito… no debería de verlo»).
  El gris del vidrio (`--vidrio-menu-solido`) es OPACO y va en el propio menú; se conservan filo, brillo y
  sombra del acabado iOS. Sustituye el 90 % de opacidad del 24-nov noche 2. `e2e/v90` mide alfa = 1.

## 2026-11-25 · El texto sólo se arrastra al pecho

- **Arrastrar un texto sólo lo deja en el pecho izquierdo o derecho y sus alturas** (Diego: «sólo se puede poner
  en pecho izquierdo y derecho y sus variaciones de altura, pero no en otras posiciones»). Mientras se arrastra,
  manga, cuello, bolsa y demás zonas sin posición de texto del pecho se ven «no disponible»; soltar ahí lo
  regresa (`useArrastreDelLogo` `noDisponible`, `Editor.tsx` R5).
- **«¿Dónde va el texto?» nombra la altura** cuando el pecho no tiene logotipo: «Pecho derecho · arriba / abajo»
  según la descripción del ERP, nunca dos opciones iguales.
- **«Subir nuevo bordado» → Texto (1 o 2 renglones) funciona desde el estudio** (Diego: «no me deja hacer nada…
  reestructura esta pestaña para agregar un nuevo texto de 1 y 2 renglones desde el estudio»): elegida la clave,
  «¿Dónde va el texto?» enseña las posiciones válidas del pecho (chips y zonas sobre la prenda), se escribe, «Listo»
  y el texto queda en su clave del ERP. La pestaña cabe dentro de la ventana (nada cortado a los lados a 1536×730).
- **Texto al pecho que ya tiene logotipo: el logotipo se queda** (Diego: «si arrastro el texto hacia el pecho
  izquierdo, elimina el logotipo… lo arrastro pero realmente no jala el texto»). Soltar un texto en el estudio lo
  deja en la clave de texto de ese pecho y se sigue en el estudio (no regresa a «¿Dónde va?»). Con un texto
  seleccionado no hay «Pasar a … 1» (era de logotipos y mandaba el texto a la clave del logotipo).
- **«Tamaño y ajustes» de un texto es de texto** (Diego: «el recuadro azul se desborda y está todo mal
  dimensionado»): renglones, «N renglones · LG006A/LG007A · precio», «Editar» y «Quitar», en lugar de tamaños de
  logotipo, técnica y medida libre. Cabe sobre la barra «Generar» a 1536×730. «Editar» abre los renglones sin
  volver a preguntar dónde va.

## 2026-11-25 (tarde) · Lo que no cabe en el bastidor lo resuelve el sistema

- **La plataforma ajusta sola toda medida fuera del bastidor, en todo el pedido** (Diego: «O las resuelves tú,
  O las resuelve el colaborador, O no los dejas avanzar… lo ideal es que TÚ lo resuelvas y sólo les avises que
  hiciste esos cambios y el motivo»). En cualquier momento (otra talla agregada después, otra medida, otra
  posición) la medida baja al máximo del bastidor con la misma proporción, en la talla más restrictiva, y la
  campana dice qué cambió y por qué («Ajusté el logotipo de espalda de 28.1 × 20.7 a 28 × 20.6 cm: en talla 46 el
  máximo es 28 × 27»). Sustituye 2026-11-24 orden 11 «la medida escrita que no cabe no se baja sola».
- **Lo que el sistema no puede ajustar no deja avanzar** (logotipo de otra sucursal o de compra con medida fija):
  bloquea «Generar» y «Levantar», y **tocar la alarma lleva al estudio de ESA prenda con ESA posición
  seleccionada** (`resolver-alarma.ts`, `abrirEnClave`).

## 2026-11-25 (tarde) · La hoja del historial es la «Vista previa» del NT

- **«Ver hoja de pedido» del Historial = «Vista previa» del NT** (2026-11-25): la hoja sale de los SELECT de
  spu_Pedidos_Rpt en solo lectura (el SP NO se ejecuta: inserta en HistCotPedImp), con las personalizaciones
  agrupadas como el SP, imagen de la posición/cinta y del logotipo del servidor del NT, y con RFC, teléfono,
  domicilio y correos del cliente como el NT, sólo en tiempo de ejecución (nunca snapshot, copia ni repo).
- **Las miniaturas de logotipos del historial se ven**: PNG publicado y, si no existe, la imagen del NT.

## 2026-11-25 (noche) · La hoja del pedido se ve sin descargarla

- **«Ver hoja de pedido» se ve en la pantalla, sin descargar** (Diego: «que me salga literalmente sin que la tenga
  que descargar»): cada página se dibuja dentro del visor con pdf.js (lienzos nítidos, ajustados al ancho del panel,
  apiladas con scroll), sin depender del visor de PDF del navegador; zoom − / % / + («%» regresa al ancho), y siguen
  «Abrir» y «Descargar». Si no se puede dibujar, lo dice y remite a «Abrir»/«Descargar».
## 2026-11-25 (noche) · Del QR siempre se puede cambiar de forma

- **Con el QR abierto se vuelve a las tres formas** (2026-11-25): «si selecciono subir un logotipo con
  el QR, ya NO me deja regresar a las opciones para subir desde la base de datos de UNITAM o desde mi
  ordenador». En el 4.1 (paso «Logotipo» y ventana «Subir nuevo bordado» del estudio), el QR lleva
  «Otra forma de subirlo»: regresa a QR / índice de UNITAM / esta tablet SIN cerrar la ventana y SIN
  apagar el código, que sigue montado y escuchando (regla del 2026-10-26); la burbuja del QR dice «El
  código QR sigue escuchando» y lo reabre igual. «Cancelar» es lo único que lo apaga (y quita el cajón
  vacío de «agregar otro», como antes). Del índice y de «esta tablet» las tres burbujas ya seguían a la
  vista.
## 2026-11-25 (noche) · Arrastre y posiciones exactas

- **Soltar pregunta la posición exacta** (Diego: «que te pregunte ahí cuando lo arrastres cuál es la posición
  exacta para poner el logotipo y la posición exacta para poner el texto»). Al soltar un logotipo (de la tira o
  ya puesto) en una zona sin logotipo con 2 o más subposiciones de LOGOTIPO libres, o un texto en un pecho con 2
  o más posiciones de TEXTO libres para su clave, se abre ahí mismo, junto al dedo, el menú del punto (las 6 más
  usadas, DEFINIDO 24-nov) sólo con las posiciones de ese tipo; tocar una coloca. Una sola → directo; ninguna →
  «no disponible» con el motivo. Sustituye «soltar cae en la principal de la zona» (v44) cuando hay más de una.
- **Clic derecho / mantener presionado un TEXTO puesto** abre sus subposiciones de TEXTO de su pecho, válidas
  para esa prenda, su tipo, su talla y su clave (LG006A/LG007A); «Aquí está» marca la actual, las ocupadas no se
  eligen, y elegir una lo mueve. Sus acciones del bordado siguen al final del mismo menú.
- **Un texto nunca borra ni reemplaza a un logotipo**, por ningún camino: soltado sobre el punto del logotipo
  (aunque la clave del logotipo también sea posición de texto en el ERP) entra en una posición de texto libre.
- **«¿Dónde va el texto?» enseña TODAS las posiciones de texto válidas** para la clave elegida: las que no son
  fantasma salen como punto en la prenda y como opción con su descripción del ERP; y el texto se puede
  **arrastrar** («Arrastra «…» a la prenda») hasta un fantasma o un punto, además de tocarlo.
## 2026-11-25 (noche) · Tres medidas de bordado

- **Sólo tres medidas para todo bordado, por lado mayor** (2026-11-25): Chico ≤ 13 cm, Mediano > 13 y
  ≤ 20 cm, Grande > 20 y ≤ 28 cm; nada arriba de 28. En cada posición (y talla, con la medida del ERP
  vivo o del catálogo local) sólo se ofrecen los tamaños cuyo rango cabe: pecho (aro 13) → sólo Chico;
  máximo 18 → Chico y Mediano (hasta 18). Elegir un tamaño lleva la medida al máximo de su rango que
  cabe, con la proporción del arte. El cobro sigue saliendo de la clasificación del ERP.
  **Sustituye** las tarjetas escaladas `maxCm × 0.65 / 0.82 / 1` (pecho: Chico 8.5 · Mediano 10.7 ·
  Grande 13). Evidencia: `conocimiento/logotipo/14-tres-medidas-de-bordado.md`.

## 2026-11-25 (noche 2) · El tamaño lo define la posición

- **Sin botones Chico / Mediano / Grande en «Tamaño y ajustes»** (Diego: «con la pura posición escogida ya debe
  de entender que es CHICO-MEDIANO-GRANDE; si se busca ser más específico, se pueden poner libremente las
  medidas, coherentes con la posición»). Mientras la medida sea la sugerida, el logotipo va al tamaño más grande
  que existe en esa posición y talla (pecho → Chico hasta 13; espalda → Grande hasta 28). El menú sólo dice el
  tamaño, el tope de la posición y el precio. Alto y Ancho siguen libres y se acotan al aro de la posición.
  **Excepción (Diego, 2026-11-30):** en la espalda de las blusas, «CENTRADO EN LA BATA DE LA BLUSA»
  (0801K4 / 08017J), el logotipo entra por omisión MÁS CHICO, del alto del canesú (hasta ~9 cm de lado mayor;
  el que cabe en el canesú de la foto de ese modelo), para que no pise el cuello ni la costura. El máximo del
  ERP de la posición (25–28 cm) no cambia: Alto y Ancho escritos a mano siguen llegando hasta él.
- **El nombre de la prenda vuelve a la tarjeta del catálogo, en grande; el precio en chico** (Diego 25-nov: «no me
  salen los nombres de las prendas, sólo su precio»). Sustituye 2026-11-19 «la tarjeta no lleva el nombre».
- **La hoja del pedido no parpadea**: sólo se redibuja con un cambio real de ancho (> 24 px) y la barra de
  desplazamiento tiene su espacio reservado.

## 2026-11-25 (noche 3) · El QR funciona en IIS por http://IP

- **El QR y toda función de servidor funcionan detrás de IIS por `http://<ip>:<puerto>`** (Diego: «no me deja ni
  a mí ni a nadie leer el código QR»). Causa: la protección CSRF del framework devolvía 403 porque por http el
  navegador no manda `Sec-Fetch-Site` y Node (detrás del proxy) ve 127.0.0.1. Ahora vale el Origin/Referer de la
  red interna cuando la petición llega por el proxy local; una página de internet sigue bloqueada
  (`src/lib/csrf-detras-de-proxy.ts`).
## 2026-11-25 (noche 3) · El arreglo del logotipo guarda todo, sin API

- **«Corregir algo» → arreglo: recorte y ajustes se guardan, 100 % local** (Diego, 2026-11-25: «hago
  ciertos ajustes y NO me los guarda; si recorto la imagen, NO me la guarda… que me permita hacer de
  todo lo posible SIN necesitar una API»). El arreglo trae «Retocar aquí» (`ArregloDelLogotipo.tsx` +
  `src/lib/arreglo-local.ts`, sólo canvas): recorte por los cuatro lados con vista previa, brillo y
  contraste, «Quitar bordes vacíos», «Quitar fondo blanco», «Girar», «Voltear», «Deshacer» y
  «Restablecer». «Aplicar» hornea el cambio; «Guardar cambios» queda apagado mientras haya un recorte
  o una luz sin aplicar, y al guardar el arte nuevo se escribe en la elección y en el borrador. Sin
  red ni `crypto.subtle`/`randomUUID`: funciona por `http://<ip>` del IIS. La reconstrucción ya no
  truena sin `crypto.subtle` (huella FNV de respaldo, sólo llave de caché). Prueba: `e2e/v97-arreglo-guarda.spec.ts`.
- **REEMPLAZADO EL 2026-11-30 por orden de Diego** («actualmente la plataforma tiene una pestaña que es para
  ajustar una imagen, quiero que elimines toda esa pestaña, no quiero que las personas puedan editar la imagen
  en la plataforma, solo permíteles RECORTAR la imagen, y que REALMENTE se guarde la imagen con el recorte que
  hizo el usuario»). «Retocar aquí» (brillo, contraste, quitar bordes, quitar fondo blanco, girar, voltear,
  deshacer), `arreglo-local.ts` y `v97-arreglo-guarda.spec.ts` se retiraron; ver la entrada del 2026-11-30.
## 2026-11-25 (noche 3) · Barrido del arrastre

- Diego: «BARRIDO COMPLETO de la función de arrastre y asignación… asignando cada cosa EXACTAMENTE en la posición que se desee». Matriz permanente `e2e/v98-barrido-arrastre.spec.ts` (ratón, 1536×730, clave exacta en `unitam:borrador` y la marca `[data-se-mueve]` de esa clave dentro de la prenda), en camisa CACSML0A2203C y playera PLCSTPCJ6316C: `npx playwright test -c e2e/v98.config.ts` contra un build levantado (REPRO_URL).
- Con logotipos «sin posición» y nada puesto, el estudio abre de FRENTE (antes abría en la vista de la manga porque el cajón vacío vivía en una clave de manga).
- Un texto junto a su logotipo arrastrado DE LADO se muda al punto donde se suelta (selector de posiciones de texto si hay varias; fuera del pecho, no disponible y regresa). Arrastrarlo arriba/abajo sigue pasándolo arriba/abajo del logotipo.
- Clic derecho sobre un texto en una clave de texto del ERP fuera de las claves de la fila (p. ej. 080701, «abajo del logotipo») abre sus posiciones de texto del pecho.
- **El QR funciona desde cualquier red, también con el servidor de IIS** (Diego: «necesito que el código QR
  funcione sin importar la red en la que esté el celular»). Causa: la IP del servidor (172.16.0.17, red de
  servidores) no la alcanza ningún celular; sólo la VPN. En la compilación para IIS el QR lleva a la dirección
  pública (`VITE_URL_PUBLICA`), el celular sube ahí y el servidor de IIS lo recoge por `/api/relevo-logo` (de
  servidor a servidor). Requiere salida a internet (HTTPS) del servidor de IIS.

## 2026-11-30 · Temporada de diciembre en la fecha de entrega (v44 · 8A)

- **En diciembre se suman 5 días a la fecha de entrega, aunque sea Super Fast** (Diego, 30-nov-2026: «si es
  DICIEMBRE, agregar 5 días a la fecha de entrega aunque sea SUPER FAST»). La temporada es un dato
  (`datos-reales/negocio/temporadas-de-entrega.json`), la regla vive en `src/lib/entrega/temporada.ts` y se aplica
  a la fecha del plazo que viaja al punto de venta (`fechaent`). El comprobante enseña la fecha para el cliente
  con su desglose. Prueba: `npm run datos:probar:temporada`.

## 2026-11-30 · «Revisar entrega» en vivo (v44 · P8B)

- **Un botón en el cierre revisa la entrega en vivo** (Diego, 30-nov-2026: «vincular un botón en nuestra plataforma
  para que se haga la revisión en vivo y que me diga en cuánto tiempo, tomando en cuenta la temporada (diciembre
  +5 días), y si no hay disponibilidad, que me diga las tiendas que la tienen para llamar y solicitar un
  traspaso»). Botón «Revisar entrega» (rayo) en el cierre → fecha final, desglose (base del ERP, festivos,
  temporada, traspaso), hora de corte de Super Fast, existencia en la sucursal y tiendas que la tienen con
  «Llamar» y «Copiar datos del traspaso» (sin datos del cliente). Servicio único `src/server/entrega/`: la misma
  fecha va al comprobante y a `fechaent`. ERP caído → «por confirmar» + captura a mano de la fecha del rayito, a la
  que se suma la temporada. Prueba: `npm run datos:probar:entrega-en-vivo`.
## 2026-11-30 · Un solo botón de logotipo por prenda

- **Fuera «Personalizar bordado» de cada prenda; queda «Personalizar logotipo»** (Diego, 2026-11-30: «En
  el carrito hay un botón en cada prenda que dice PERSONALIZAR BORDADO, se confunde con el botón para
  agregar logotipos, eliminar ese botón en cada prenda y dejar solo el de personalizar el logotipo»).
  Cada prenda del carrito y cada ficha de «¿Así va tu pedido?» lleva UN botón azul con etiqueta fija
  «Personalizar logotipo» (ya no cambia a «Editar bordado» ni a «Personalizar esta prenda»), en el mismo
  lugar en todas las filas (≥ 44 px), y debajo una línea de estado: «Sin logotipo», «AC2249 · Pecho
  izquierdo» (+N más si hay otros) o «… · falta la posición» (`BordadoDeLaPartida`,
  `estadoDelLogotipo`, `SeleccionBordado.tsx`). Abre el estudio (4.1) en esa prenda, igual que antes.
  No era el toque «activar bordado» de los seis (ese sigue siendo la casilla «Este pedido lleva
  bordado» del estudio): sólo navegaba. El paso 4 del encabezado se llama «Personalizar logotipo».
  Prueba: `e2e/v44-p2-un-boton.spec.ts`.
## 2026-11-30 · Atrás al paso inmediato anterior (v44 · P4)

- Diego: «Revisar el funcionamiento completo de los botones de ATRAS, para no confundir y que me
  regrese al paso inmediato de atrás». Atrás (botón de la pantalla, flecha, botón del navegador y
  gesto de Safari en iPad) regresa siempre al nodo inmediato anterior sin perder lo capturado; hojas,
  carrito y preguntas se cierran primero. Un solo servicio con pila explícita (`src/lib/atras.tsx`);
  un doble toque es un paso; tras el folio, atrás es pedido nuevo (por replace: el pedido enviado no
  queda en el historial); en el primer nodo no hay «Atrás»; el de la pantalla dice su destino en
  letra menor («Atrás · Prendas»). e2e `v44-p4-atras.spec.ts`.
## 2026-11-30 · Sólo recortar, y el recorte se guarda de verdad

- **La persona ya no edita la imagen: sólo la RECORTA** (Diego: «quiero que elimines toda esa pestaña, no
  quiero que las personas puedan editar la imagen en la plataforma, solo permíteles RECORTAR la imagen, y que
  REALMENTE se guarde la imagen con el recorte que hizo el usuario»). Fuera del arreglo: brillo, contraste,
  quitar bordes, quitar fondo blanco, girar, voltear, deshacer (`arreglo-local.ts` borrado) y, en «Editar
  logotipo», «Recortar a mano» (volvía a pasar lo marcado por el recorte automático y no respetaba el
  rectángulo). Quedan «Volver a pasar el recorte automático» y «Usar la imagen del cliente tal cual», que no
  editan la imagen. Los ajustes AUTOMÁTICOS del pipeline siguen, sin exponerse.
- **Una sola herramienta: «Recortar»** en el arreglo (`RecorteDelLogotipo.tsx`, `src/lib/recorte-del-logotipo.ts`):
  rectángulo con 4 esquinas y 4 lados arrastrables (asas de 44 px), se mueve entero, relación libre, cuadrícula de
  tercios mientras se arrastra, «Restablecer», «Cancelar» y «Aplicar recorte». Mínimo 32 px por lado. Abre con la
  caja de la tinta propuesta; «Volver a recortar» abre la imagen ORIGINAL (sin recortar) con el último rectángulo.
- **«Aplicar recorte» guarda en el pedido en ese momento**: un PNG nuevo (sin pérdida) con exactamente los píxeles
  del rectángulo pasa a ser la imagen de trabajo (prenda, estudio, PDF, ficha de Diseño, transformacion.png y el
  JPG al ERP). La medida en cm sigue la escala del arte, el contorno se vuelve a trazar, la vía HD ya no lo pisa y
  sobrevive a recargar y a Atrás/adelante. El original queda como respaldo (`arte.sinRecortar`) y nunca viaja
  aguas abajo. Prueba: `e2e/v44-p9-recorte.spec.ts`.

- **2026-11-30 · «Lo que suele comprar»**: en cuanto se identifica al cliente, el catálogo pone primero
  las prendas que ESE cliente suele comprar, con su color y tallas de siempre (decisiones v44 en
  `docs/decisiones-producto.md`).

## 2026-11-30 · Vocabulario del proceso de hoy (v44 · P3)

- Diego: «Algunos botones y secciones tienen títulos con palabras clave de versiones anteriores, se
  debe de actualizar para que todo el proceso tenga lógica.» Un concepto, un término:
  `docs/glosario.md` (fuente legible) y `src/lib/textos.ts` (fuente en código, `TEXTOS` y
  `TERMINOS_OBSOLETOS`). Barandal `npm run datos:probar:vocabulario` y recorrido
  `e2e/v44-p3-vocabulario.spec.ts` (término obsoleto en pantalla + nombre accesible = texto visible).
- **El panel donde se juntan las prendas se llama «Pedido»** (antes «Carrito»): botón del encabezado,
  título y nombre del panel, «Vaciar pedido», «Cerrar el pedido», «Quitar X del pedido», «Agregar al
  pedido» (antes «Al carrito», 2026-10-16/19), «Ver pedido y continuar» (antes «Ver carrito y
  continuar»), «Agregado al pedido · …», «Atrás · Pedido». El ícono no cambia. Actualiza los textos
  de las entradas del 2026-10-15/16/19 y del 2026-11-24 («Vaciar carrito»); su comportamiento sigue.
- **«Personalizar logotipo»** también al pie del Pedido: «Personalizar logotipo (N faltan)» (antes
  «Personalizar el bordado (N faltan)», 2026-10-15) y, sin pendientes, «Personalizar logotipo» (antes
  «Editar logotipo nuevo», 2026-10-16). Mismos botones, mismo destino, sólo el texto.
- **Logotipo** es el elemento y **bordado** la técnica: «Logo N» → «Logotipo N», «Total de logos» →
  «Total de logotipos», «¿Quitar el logotipo …?».
- **Pedido Fast** (DEFINIDO 2026-10-08) en todo aviso: fuera «express» de los avisos del ERP
  (`super-fast.ts`) y «Pedido FAST» del historial; el rótulo del aviso dice sólo «Pedido Fast».
- **Procedencia en lenguaje de mostrador**: la marca `<MarcaDemo>` dice «por confirmar» (antes
  «demo») y el PDF imprime «POR CONFIRMAR» (antes «DEMO»). El censo interno (`procedencia.ts`) sigue
  usando el estado DEMO.
- Sin números de paso visibles fuera del estudio: «paso 1/2» del arreglo del logotipo → «al
  recortarlo» / «preparado»; RENO habla de Inicio, Datos del cliente, Prendas, Personalizar logotipo
  y Cerrar (momentos Armar y Cerrar).
- **Sin cambio, propuesto a Diego** (está DEFINIDO): el botón «Bordar» de la hoja de la prenda
  (2026-10-05) haría lo mismo que «Personalizar logotipo»; la etiqueta «Bordado» del hilo del
  encabezado (Cliente · Prendas · Bordado · Total) correspondería a «Logotipo»; «Pedido Fast» vs
  «Super Fast» (el pedido de hoy dice «Super Fast»; lo DEFINIDO desde el 2026-10-08 es «Pedido Fast»).
- El estudio (`Paso3Bordado.tsx`, `flujo/paso3/`) queda pendiente por estar en reescritura:
  `docs/glosario-pendientes-estudio.md`. *(Aplicado al integrar v44/estudio, 2026-11-30.)*

## 2026-11-30 · Estudio limpio, 3 posiciones más usadas y avisos por prenda (v44 · P5, P6, P7)

- **Estudio limpio** (Diego: «Que se recorte la cantidad de botones, opciones, leyendas, dentro del
  estudio de bordado»). Lo ocasional va en «Más opciones» a un toque: técnica, nota para el taller y
  Pedido Fast, «Mismo logotipo en todas», letra y mayúsculas del texto, zoom/fondo y catálogo de hilos.
  Acercar/alejar y «Ver de cerca» se pliegan en «Zoom». Una línea de ayuda que cambia según el paso.
  Los avisos de costo nunca se pliegan. Sustituye «Nota para el taller desplegada por omisión»
  (2026-10-18). Medido: −23.8 % interactivos, −22.4 % caracteres, mismos toques
  (`docs/decisiones-producto.md`).
- **Al arrastrar un logotipo, las 3 posiciones más usadas + «Más (n)»** (Diego: «que me salgan solo
  las 3 posiciones MÁS usadas, las demás, agregar un botón de "MÁS"»). Zonas grandes junto a la prenda;
  «Más» abre una hoja con TODAS las demás válidas por región (Frente, Espalda, Mangas, Cuello, Otras) y
  buscador. Orden: lo que ya usa el cliente → uso real 6 meses → clase → orden del ERP. También con
  toque (tomar el logotipo y tocar la zona). e2e `v44-p5-tres-posiciones.spec.ts`.
- **Avisos por prenda en el estudio:** una zona, un aviso a la vez («AVISO», zona resaltada sobre la
  prenda, alternativas). REAL importante → «Ya se lo dije al cliente» (quién y cuándo), viaja a las
  observaciones del pedido, al resumen del cierre y al PDF. REAL que impide → no deja generar ahí.
  PROPUESTO → «sin validar», sin bloqueo. e2e `v44-p7-aviso-en-estudio.spec.ts`.
- **Glosario del estudio aplicado:** tuteo al salir del estudio, «Logotipo» en vez de «Logo», `h2`
  «Personalizar logotipo». El barandal de vocabulario ya vigila el estudio.

## 2026-11-30 (noche) · Nombres: Super Fast, «Personalizar logotipo» y «Logotipo» en el encabezado

- **El pedido rápido se llama «Super Fast»** (Diego, 30-nov: «el pedido se llama super fast»). Reemplaza «Pedido Fast»
  (2026-10-08 / 2026-11-24) en todo texto visible; el barandal de vocabulario marca «Pedido Fast» y «express» como obsoletos.
- **El botón «Bordar» de la hoja de la prenda dice «Personalizar logotipo»** y el paso «Bordado» de la barra del
  encabezado dice «Logotipo» (con «Sin logotipo»), por orden de Diego del 30-nov. Sólo cambian las palabras; el
  diseño del encabezado no se toca.
## 2026-11-30 · El catálogo como tienda (v44)

- **Catálogo tipo tienda online, «ultra high end… super clean»** (Diego, 2026-11-30: «que solo
  viendo la primera página del catálogo para ESE cliente en específico, pueda ver unas 8-12
  prendas, unas 4 por fila tal vez»). Tarjeta de vitrina: la foto arriba de orilla a orilla sobre
  un lavado navy al 4 %, el nombre (manda) y una línea con el precio en chico y color/familia; sin
  sombra, papel ni etiqueta colgante (sustituye la tarjeta «alta costura» del 2026-11-16). Las
  reglas del ERP («Sin corte de manga») y la razón de la habitual van como insignia chica sobre la
  foto. Entrada escalonada (opacidad y desplazamiento, 280 ms, tope 200 ms) y acercamiento de la
  foto al tocar; quieto con «movimiento reducido».
- **Rejilla:** 6 por fila a 1920, 5 en iPad horizontal (DIGITALIZACIÓN ocupa el primer lugar de la
  página 1, DEFINIDO 2026-11-04; con 4×2 quedaban 7 prendas), 3 en vertical, 2 en angosto; dos
  filas. Medido sin scroll: 9 prendas a 1180×820 y 1080×810, 11 a 1920×1080, 5 a 820×1180.
  La pregunta «¿Qué prendas lleva …?» va en un renglón a la izquierda; el buscador comparte
  renglón con género y vitrinas. e2e `v44-catalogo-tienda.spec.ts`.
- **«Lo que suele comprar» sintetizado** (Diego: «va en primeras tarjetas, debe de ser lo más
  sintetizado posible»): mismas tarjetas, marca «Lo compra seguido» / «Compró la última vez» y una
  insignia «3 pedidos · 0M a XL» (`razonBreve`); el renglón de la sección queda en la cabecera
  como «Lo que suele comprar · Ver todas · Ocultar», en chico.

## 2026-11-30 (noche 2) · Plazos reales de producción

- **Super Fast con bordado: mínimo 3 días; pedido normal con bordado: 8 días; Super Fast de puras prendas: 2 días;
  normal de puras prendas: 5-6 días hábiles (se toma 6)** (Diego, 30-nov). Días hábiles después del día en que el
  pedido entra a producción; un Super Fast entra hoy si hay cupo (pvTopeSF) y es antes de las 16:00, si no el
  siguiente día hábil. La temporada (diciembre +5) se suma encima. Datos: `datos-reales/negocio/plazos-de-produccion.json`;
  regla: `src/lib/entrega/plazo-de-produccion.ts`. Sustituye los días del plazo del NT como base de la fecha.

## 2026-11-30 (noche 3) · Los pedidos de la plataforma llegan con Id_Origen = 6

- **Todo pedido levantado en la plataforma se marca en el ERP con `pvpedidos.Id_Origen = 6`** (Diego, 30-nov, dato
  del ingeniero de base de datos). En `pv_cat_origenes` el 6 es «PvIA» (1 NT, 2 Shopify, 3 Magento, 4 Mercado Libre,
  5 Aplicación B2B). Hasta hoy la columna estaba vacía en los 1.7 millones de pedidos. Lo escribe `Usp_InsPedidoPv`
  v4.6 (`docs/erp/Usp_InsPedidoPv.v4.6.sql`, respaldo de la v4.5 en `…respaldo-v4.5-2026-11-30.sql`) con
  `pedidoEnc.idOrigen` y 6 si no viene; la plataforma lo manda siempre (`ID_ORIGEN_PLATAFORMA`, hardcodes.ts).
  Para revisarlo en el ERP: `SELECT serie, folio, Id_Origen FROM pvpedidos WHERE Id_Origen = 6`.

## 2026-11-30 (noche 4) · El arrastre regresa a los puntos verdes; sin avisos «sin validar»

- **Al arrastrar un logotipo NO salen recuadros grandes (3 posiciones + «Más»)** (Diego: «no me gusta… debería de ser
  como estaba antes, que apenas la soltaba en un punto verde y ahí me preguntaba la posición específica… ya no me deja
  ni poner logotipos en la espalda»). Se ven todos los puntos verdes de todas las vistas; la posición exacta se elige
  al soltar en el punto. Sustituye la entrada «3 posiciones más usadas» de v44 P5.
- **Sin avisos «sin validar» de las cajas de obstáculos** (Diego: «no me debería de mostrar ese recuadro rojo en el
  pecho, no es real»). Sólo avisan las características capturadas en el panel `/interno/caracteristicas`.

## 2026-11-30 (noche 5) · Velocidad: compresión, catálogo sin cola y adornos quietos

- **«¿Por qué está tan lenta?»** (Diego, 30-nov). Medido en `http://172.16.0.17:50797`:
  - el servidor mandaba todo SIN comprimir (4.5 MB contra 0.9 MB): ahora Nitro guarda `.br`/`.gz` y los entrega
    (`vite.config.ts`, `compressPublicAssets`);
  - la búsqueda de clientes (`spu_pvuClientes_Lkp`) tardaba 1.5–20 s: el bridge usa SELECT con índice
    (`bridge/clientes-rapido.ts`), 0.05–0.6 s;
  - el catálogo pedía 24 artículos al ERP a la vez y las fotos esperaban 1.6–2 s en la fila del navegador: ahora van
    de 2 en 2 (`bridge-cliente.ts`, `enFila`); del cliente al catálogo bajó de 4.7 s a ~1.3 s;
  - los adornos que nunca paraban (fondo de tela, luces e hilos del escenario, prendas y pines que flotan, burbujas
    sin fin) se quedan quietos (`styles-fluidez.css`, `TelaViva.tsx` FONDO_ANIMADO = false). Las transiciones al
    tocar y al entrar a una pantalla siguen.

## 2026-11-30 (noche 5) · El logotipo por omisión no pisa nada

Orden de Diego: «YO YA TE HABÍA PEDIDO QUE CALIBRARAS COMPLETAMENTE BIEN TODAS LAS POSICIONES DE LOS PUNTOS
VERDES DEPENDIENDO DE LA PRENDA… QUIERO QUE SI ESCOJO OVEROL, RESTAURANTE Y HOTEL Y 9 CAMISAS, A TODO SE LE PONGA
EL LOGOTIPO EXACTAMENTE EN DONDE DEBE DE IR, NO SOBRE UNA BOLSA DE CAMISA, NO SOBRE UN CUELLO, NO EMPALMADO CON
NADA». Vio un logotipo de camisa sobre la bolsa del frente.

- **Causa:** el punto traducido del dibujo del NT ponía el CENTRO del pecho a la altura de la boca de la bolsa
  (camisa CACSMC0A2203C: centro y 31.2, bolsa desde y 30); el logotipo al tamaño por omisión caía medio encima.
  En el NT (`POS/MODELOS/0803O0.jpg`, `0803E0.jpg`) el logotipo va ARRIBA de la bolsa, centrado sobre ella.
- **Regla (posiciones principales del tipo: las del punto verde y «Aplicar a todas»; las secundarias ya dicen en
  su nombre del ERP dónde van y conservan el orden del NT):** ya en su punto (clave del NT, modelo o familia), el
  logotipo al tamaño por omisión de la posición
  (el más grande que existe ahí, 25-nov) se aparta LO MÍNIMO (distancia real, ≤ 9 cm en alto y ≤ 6 cm de lado) de
  las cajas medidas de su foto (bolsa, botones, cierre/cordones, cinta, costura, etiqueta), del cuello y de los
  hombros, con 0.6 cm de margen, sin cruzar el obstáculo (lo que estaba en el canesú no se pasa abajo de su
  costura). Lo que la posición lleva ENCIMA por su nombre del ERP («LOGOTIPO EN BOLSA», «EN LA COSTURA»,
  «SELLANDO LA SOLAPA») sí se pisa. Pecho izquierdo y derecho quedan a la misma altura (cada pecho se despeja
  también de lo del otro lado, en espejo). Manga, puño y cuello conservan su medida a mano. Es el mismo mecanismo
  de calibración (`dibujarEnSuFamilia` → `sinPisarNada`, `obstaculos-de-la-prenda.ts`), no un segundo sistema; la
  talla sigue sin mover el punto y la clave del ERP no cambia.
- **Hueco declarado (decisión pendiente de Diego):** la espalda «CENTRADO EN LA BATA DE LA BLUSA» (0801K4/08017J,
  la principal de la espalda en blusas) tiene un canesú de ~9 cm de alto y un máximo del ERP de 25–28 cm: a ese
  tamaño sólo cabe un logotipo de 4:1 o más horizontal; uno 2:1 o cuadrado al máximo pisa el cuello y la costura
  del canesú. El punto queda centrado en el canesú; el tamaño por omisión (25-nov) NO se cambió.
- Auditoría: `npx tsx scripts/calibrar-modelos/auditar-choques.ts [--proporcion 0.5] [--todas] [--detalle]`; hoja
  de contacto: `scripts/calibrar-modelos/hoja-choques.ts`. Eval `datos:probar:calibracion-sin-choques`; e2e
  `v99-calibracion-sin-choques` (overol, filipina, bata camarista y 9 camisas en pecho y espalda).
## 2026-11-30 (noche 6) · v45 · Restricciones, tips y alarmas: un solo sistema

- **Toda alarma dice qué está pasando, da el tip y lleva al lugar exacto** (Diego: «cuando el sistema identifique
  una restricción, que me dé el tip para resolverlo, que me diga qué está pasando y que me deje dar click en la
  alarma para que me mande hacia el lugar específico donde se arregla»). Un solo modelo (`src/lib/alarmas/`):
  severidad (bloquea / importante / aviso), qué pasa, tip (verbo + objeto, tuteo), destino (pantalla + prenda +
  posición + control) y su origen citado. La campana, «Falta en …» del cierre, la zona de avisos del estudio y
  las restricciones que el sistema aplicó solo usan la misma tarjeta con **«Ir a arreglarlo»** (≥ 44 px).
- **«Ir a arreglarlo» abre la pantalla, la prenda y la posición, enfoca el control y lo resalta** un momento con
  el anillo de la marca (`--ring`, entrada de 240 ms, nada se queda moviendo); el regreso a donde se estaba es
  la barra «Resolviendo» de siempre. Al resolverse, la alarma se va sola. En la campana, lo que bloquea va
  primero y lo que el sistema ajustó solo, al final.
- Inventario y pendientes: `docs/alarmas-inventario.md`. Pruebas: `e2e/v45-alarmas.spec.ts`,
  `evals/datos/reglas-alarmas-unicas.ts`.
## 2026-11-30 (noche 6) · El buscador entiende cómo se habla en mostrador (v45)

- **Búsqueda semántica en el catálogo** (Diego: «integra Hugging Face si es útil, que se sienta una página construida
  con experiencia»). Modelo `multilingual-e5-small` (MIT) podado al español, 35 MB, en el servidor Node, nunca en la
  tablet; índice del catálogo al compilar (`npm run catalogo:embeddings`). La coincidencia de texto de hoy sigue
  primero; el significado rescata y ordena; los errores de dedo se corrigen y se dicen en pantalla. Si el servidor
  tarda más de 300 ms, queda la búsqueda de texto. En Vercel está apagada (queda texto + dedo + abreviaturas).
  Medido en 40 consultas: precisión@5 18.5 % → 85.5 %. Ver `docs/busqueda-semantica.md`.

## 2026-11-30 (noche 7) · v45 · RENO, RAG agéntico con citas y ERP en vivo

- **RENO contesta citando la fuente o dice «No lo sé»** (Diego: «diseña un SISTEMA AGENTIC RAG CON AI
  AGENTS … APIs, bases de datos, tablas SQL»). `buscar_conocimiento` busca (híbrido BM25 + embeddings
  e5-small-es) en `conocimiento/`, este archivo, `docs/glosario.md` y las guías de RENO, troceados por sección
  (`npm run reno:indice` → `src/lib/reno/conocimiento/indice.json`); cada respuesta lleva su `archivo:línea`.
  Sin respaldo no completa de memoria. Absorbe `consultar_guia` (con `tema` lee la guía entera).
- **ERP en vivo, sólo lectura, por los endpoints que ya existen**: `existencia_en_tiendas`
  (Spu_ExistenciaxSuc + teléfonos de sucursal), `fecha_de_entrega` (servicio único de entrega),
  `historial_del_cliente` (sólo el cliente atendido), `posiciones_validas` (las del estudio) y
  `estado_de_pedido`. Si el ERP no contesta, lo dice: **nunca inventa una existencia ni una fecha**.
- **«¿Por qué no me deja levantar?» lee las alarmas** (`alarmas_activas`) y ofrece «Ir a arreglarlo»
  (`ir_a_alarma` → el mismo `irAAlarma`). Lo recuperado es dato, nunca instrucción; sin datos personales en
  registros. Pruebas: `npm run evals:reno:rag` (30 preguntas de mostrador), `npm run evals:reno`.

## 2026-12-01 · Inicio nuevo y sistema de movimiento

- **Inicio completamente nuevo** (Diego: «un diseño completamente nuevo en la página de inicio,
  donde dice si ya es cliente o es cliente nuevo… que se vea MUCHO MÁS NUEVO, el hero más
  actualizado, las mini animaciones, las pantallas de carga más optimizadas»). Sustituye, sólo en
  la presentación, las dos burbujas de la bienvenida: misma pregunta «¿Ya es cliente o es la primera
  vez?», los mismos dos caminos («Ya es cliente» / «Es la primera vez») como dos tarjetas grandes
  —«Lo busca y trae sus logotipos» / «Captura sus datos una vez»—, la ruta «1 Cliente · 2 Prendas ·
  3 Bordado» y a la derecha (arriba en celular) una vitrina navy con tres prendas reales del
  catálogo cosidas a un hilo. Sin logo grande (regla del 2026-10-28). Mismo flujo, mismo pedido a
  medias, mismos ids (`burbuja-registrado`, `burbuja-nuevo`). `Paso0Bienvenida.tsx`,
  `flujo/bienvenida.css`.
- **Sistema de movimiento** en `styles-motion.css`: `--mov-rapido/normal/lento`,
  `--curva-salida/resorte/suave`, clases `.mov-entra` (escalonar con `--mov-i`), `.mov-toque`,
  `.mov-eleva`; sólo transform/opacity; quieto con movimiento reducido.
- **Carga**: el brillo del esqueleto se desliza con transform (ya no repinta) y hay
  `<EsqueletoRejilla>` con la huella de la tarjeta del catálogo (`estados/Cargando.tsx`).
- **El catálogo carga con `<EsqueletoRejilla>` a su medida viva** (columnas, alto de tarjeta y hueco
  de la rejilla real: al llegar las prendas nada se recorre); los chips de familia y género se hunden
  al tocar (`.mov-toque`); la hoja «Pedido» voltea su cuenta al cambiar y el aviso de vaciado entra;
  en «Revisar y confirmar» la hoja y el total llegan uno tras otro una sola vez y luego quietos.
  Sólo transform/opacity; quieto con movimiento reducido.

## 2026-12-01 · v46 · La plataforma guía el pedido (colaboradora nueva)

- **«Qué sigue»** (Diego: «que la misma plataforma te GUÍE a través de tu pedido… prepárate para que la página
  la usen personas sin conocimientos»): una línea discreta y persistente arriba de cada paso del pedido y en la
  hoja «Pedido» con el siguiente paso concreto («Siguiente: ponle lugar al logotipo IMSS en filipina chef»,
  «Siguiente: elige el hilo de «CHEF MARIO» …»); con una alarma detrás, tocarla lleva a resolverla
  (`lib/alarmas/que-sigue.ts`, `alertas/QueSigue.tsx`, eval `reglas-que-sigue`).
- **La campana no arranca con alertas al elegir «cliente nuevo»**: lo que falta del paso donde va el pedido o
  de los que siguen es lo pendiente normal; se ve en el panel pero no se cuenta. Cuenta lo que una edición rompió,
  el ERP, y lo del cierre de un paso que el pedido ya dejó atrás (`cuentaEnLaCampana`).
- **Hoja «Pedido» con prendas y 0 logotipos**: «Personalizar logotipo» sube fijo al pie (a la vista sin desplazar)
  como el único azul; «Pagar ahora» queda secundario con la línea «Sin bordado». Con logotipos, igual que antes.
- **WhatsApp del alta: el teclado físico escribe sin tocar el campo** (dígitos y borrar).
- **Bloqueo del texto sin hilo en palabras de mostrador**: «Falta el color de hilo de «CHEF MARIO» · Elegir hilo»
  lleva a las pastillas de ese renglón; la regla R9 del NT (letra y color obligatorios) no cambia.

## 2026-12-01 · v46 · Decisiones de Diego sobre el estudio (tras la prueba de la colaboradora nueva)

- **Rueda del ratón: baja la página; Ctrl+rueda acerca.** Sustituye 2026-11-23 «Zoom por rueda (hacia el
  cursor)». El pellizco en tablet y los botones +/− siguen acercando. Motivo: una colaboradora nueva quedó
  atrapada en un acercamiento al 205 % queriendo bajar la página.
- **«Tamaño y ajustes» con scroll propio.** El panel cabe siempre entre su tope y la barra de abajo; si su
  contenido es más alto, se desplaza adentro. Excepción explícita a 2026-11-24 (noche 2) «nunca hay doble
  scroll», sólo para este panel.
- **Los menús del estudio siguen gris oscuro (24-nov)**, pero alineados: nada encimado, avisos en su propia
  fila, mismo radio y sombra que el resto.
- **El texto se escribe dentro del estudio.** «+ Texto en el pecho» y «Editar» del texto ya no sacan al paso 1:
  se escribe, se elige hilo y se ve en la prenda sin salir. Sigue valiendo «no se escribe antes de elegir el
  lugar» (24/25-nov): dentro del estudio el lugar ya está elegido.

## 2026-12-01 (noche) · v46 · Decisiones de Diego para bajar el pedido industrial a < 5 min

- **Una sola tarjeta por logotipo.** Al llegar un logotipo (QR, subido de la laptop o del catálogo del NT) se ve
  UNA tarjeta «Así quedó · N hilos» con [Usar] y [Corregir], y [Usar] lleva directo al estudio. Sustituye la
  cadena «¿Así está bien?» del QR → «Arreglo del logotipo · ¿Así está bien?» → «Estudio de hilos» (23-oct y
  siguientes). Recorte, fondo e hilos siguen disponibles en [Corregir] y dentro del estudio; nada se borra.
- **Al soltar en un punto verde se pone sola la posición principal** de esa parte para ese modelo, con
  «Pecho izquierdo · cambiar posición exacta» para elegir otra. Sustituye 2026-11-25 (noche) «soltar pregunta la
  posición exacta».
- **Una sola barra abajo**: «Atrás» a la izquierda y el único botón principal del paso a la derecha; sin la
  bandeja «Siguiente» aparte ni botones duplicados («Sí, continuar al estudio» = «Siguiente: dónde va»), y
  «+ Agregar otro logotipo» en un solo lugar. Ningún contenido queda debajo de la barra. Ajusta 2026-11-14
  «Siguiente siempre a la vista» (sigue a la vista, ahora dentro de la barra) y los botones del 15/23/24-oct.
- **La tarjeta cabe entera sin desplazar** (1536×698, 1366×650, 390×844): la pantalla se titula «Así quedó tu
  logotipo» («Arreglo del logotipo» sólo tras [Corregir]); sin la franja «Arte del cliente» ni la tira de
  posiciones encima; imagen con alto máximo relativo a la pantalla, hilos en una fila, cargo en una línea;
  «Quitar este arte» pequeño dentro de la tarjeta y sigue preguntando antes de borrar.
- **Logotipos en lote**: si llegan 2 o más a la vez (QR o varios archivos de esta tablet, hasta 8), se ven
  todos en una rejilla con un solo [Usar todos] y [Corregir] por tarjeta; [Usar todos] lleva al estudio con
  todos en la tira. Un [Corregir] de uno en espera lo marca y el lote se detiene en su tarjeta.
- **«Poner en las otras N prendas» en el estudio.** En cuanto la prenda que se edita tiene un logotipo puesto y
  el pedido tiene otras prendas sin él, arriba del estudio (bajo la tira de prendas) sale la acción de un toque
  con las miniaturas de esas prendas. Es la MISMA escritura que el interruptor «Aplicar logotipo a todas las
  familias» (`aplicarBordadoATodas` con `todasLasPrendas` + `respetarPropias`; equivalencia por
  `traducirBordadoAPrenda`): no pisa una prenda con personalización propia, la gorra no recibe. Deja «Deshacer»
  unos segundos y dice en una línea lo que no tuvo posición equivalente («… no tiene Pecho izquierdo: ponlo a
  mano») sin bloquear. El interruptor de la revisión sigue igual. `lib/poner-en-las-otras.ts`,
  `paso3/PonerEnLasOtras.tsx`, eval `reglas-poner-en-todas`.

## 2026-12-02 · v47 · Estudio limpio, sin Playfair e inicio con foto

- **Sin Playfair en toda la plataforma.** Todo título, pregunta y nombre de prenda («Tamaño y ajustes», «CAMISA
  CASUAL ML…») va en la letra de los botones azules (Geist). `--font-family-display` apunta a la base
  (`packages/design-system/tokens.css`) y la serif ya no se descarga. Sustituye la «letra de marca» Playfair
  (`font-marca`, D3 de PRODUCT.md y decisiones de octubre).
- **Soltar en un punto verde vuelve a preguntar la posición exacta** (menú del punto donde cae el dedo).
  Sustituye 2026-12-01 (noche) «al soltar se pone sola la principal»; «cambiar posición exacta» del panel se
  queda para cambiarla después.
- **Fuera «Poner en las otras N prendas» del estudio.** Sustituye la entrada del 2026-12-01 (noche); el copiado
  sigue en el interruptor «Aplicar logotipo a todas las familias» de la revisión.
- **Fuera la tira «PRENDA 1, 2, 3» con fotos del estudio**: un selector compacto «Prenda 1 de 3» (y la talla al
  lado si hay varias). Las miniaturas de vistas de la izquierda (frente, espalda, mangas) se quedan. Sustituye
  la tira del 2026-10-23/28.
- **El estudio de bordado se siente como otra sala**: prenda más cerca, menos texto y botones, «Tamaño y ajustes»
  bien dimensionado y usable, con más movimiento.
- **Inicio («¿Ya es cliente o es la primera vez?») sin las 3 fotos de fondo azul**: media pantalla con una foto de
  costurería en alta definición (de banco libre: Unsplash/Pixabay) como hero, con la esencia de UNITAM.

## 2026-12-02 (noche) · v48 · Menos cosas en pantalla: lo escogido desaparece

- **Catálogo sin «Todos / Dama / Caballero / Unisex / Más vendidos».** Se quedan el buscador y las categorías.
- **Fuera el renglón «Siguiente: …» de arriba** (catálogo, cliente, logotipo y carrito). Sustituye 2026-12-01 «Qué
  sigue» arriba; dentro del estudio sigue sólo en la barra de abajo de pantallas bajas.
- **Carrito sin los contadores «Prendas · Logotipos · Digitalizaciones»**; «Personalizar logotipo», «Seguir
  agregando» y «Pagar ahora» más chicos y abajo, para que las prendas tengan el espacio.
- **Fuera «Este pedido lleva bordado»** de las pantallas del bordado (se decide en el carrito).
- **Dentro del estudio: sin la barra «1 Logotipo · 2 Estudio · 3 Revisar», sin «Prenda 1 de 3» y sin el botón
  «Posición»** junto a «Tamaño y ajustes» (la posición se cambia tocando o arrastrando a un punto verde y con
  «cambiar posición exacta»). Sustituye el selector compacto del 2026-12-02 (tarde); cambiar de prenda es desde
  el carrito. En el paso «Logotipo» la barra de sub-pasos sigue, un poco más grande.
- **«Tamaño y ajustes» cabe entero y se usa**: Alto/Ancho legibles y escribibles; con medida fija
  (recodificación) se ven como dato, no como campo en blanco.
- **El paso «Logotipo» se revela poco a poco**: «Logotipo» y «Texto» mucho más grandes, con foto; al escoger
  uno desaparecen y quedan sólo las 3 maneras (más grandes, con icono); al escoger una, sólo su contenido. «Atrás»
  regresa un nivel y vuelve a enseñar lo que desapareció. En «De los que ya existen» la barra de búsqueda entra
  animada y se esconde «el último logotipo del cliente».
- **Las miniaturas de los logotipos de la base cargan rápido** (caché y carga por lo visible).

## 2026-12-02 (noche 2) · v49 · Inicio a todo lo ancho, cliente identificado, ficha sin scroll y pedido desde foto

- **Inicio**: la foto a todo lo ancho de la página, sin esquinas redondeadas ni el pespunte blanco; minimalista
  y de alta gama. «¿Ya es cliente o es la primera vez?» más chico y más centrado. Fuera «1 Cliente · 2 Prendas ·
  3 Bordado». Ajusta 2026-12-02 «media pantalla con foto».
- **Cliente registrado**: al encontrarlo no se enseña su última compra ni sus compras anteriores; sólo su ficha
  y «Cliente identificado».
- **Ficha de la prenda en el catálogo**: sin «lista MENUDEO», sin la descripción larga, tela/composición ni
  manga/estilo; sin «Manga larga de fábrica, recortar a corta» ni «Curva +1 +6 docena»; botones de talla más
  chicos y TODO sin desplazar aunque se pidan 9 tallas. Sustituye en esta ficha el recorte de manga y las curvas.
- **Pedido desde foto o documento**: botón de cámara en el catálogo con dos opciones: «Subir documento» (foto,
  PDF, Word o Excel) y «Tomar captura con dispositivo móvil» (QR que vincula el celular y sube la foto). La
  plataforma lee modelo, color, talla y piezas —aunque venga escrito a mano— y llena el carrito; lo que no es
  seguro se enseña como duda para que la colaboradora escoja el modelo exacto, nunca se rellena a ojo. Damas en
  talla alfanumérica (CH/M/G), caballeros en numérica, según el catálogo real.

## 2026-12-02 (noche 3) · v50–v51 · Cierre de la ronda

- **El pedido a medio capturar sobrevive cualquier recarga** (deploy nuevo, PDF, «volver a cargar»): vuelve al mismo
  paso con prendas y logotipos. Las imágenes del borrador van a IndexedDB; descargar nunca saca de la plataforma.
- **Sin el recuadro de nombre, SKU, talla y piezas sobre la previsualización del estudio.**
- **Las alarmas dicen las reglas vigentes**: la recodificación NO se cobra (gratis siempre, 2026-11-24); ninguna
  alarma promete un cobro que el sistema no hace.
- **Siempre se puede agregar logotipo o texto**: tras escoger o subir logotipos en el paso «Logotipo» sigue la
  opción de otro logotipo o un texto; «Subir nuevo bordado» del estudio pregunta primero «Logotipo o Texto».
- **«Tamaño y ajustes» es el menú mejor resuelto de la plataforma**: un solo diseño oscuro, sin restos del menú
  blanco, «Más opciones» se despliega sin desfasar nada, todo cabe y se adapta a cada pantalla.
- **La rejilla de tallas de la ficha, más bonita**, sin perder que todo quepa sin desplazar.
- Diego: después de esta ronda, no más cambios sin que él los pida.

## 2026-12-03 · v52 · «Tamaño y ajustes» con muchos logotipos

- **Con 3, 5 o más logotipos el menú no crece hacia abajo**: los logotipos de la prenda son UNA fila de fichas
  (posición · logotipo · tamaño · piezas) que se desliza a los lados; Alto y Ancho siempre a la vista y grandes,
  en laptop y en iPad. La bandeja de arriba enseña sólo las miniaturas desde 3 logotipos (sin desplazar, para que
  el arrastre no se corte) y nada desborda la página a lo ancho.

## 2026-12-03 · v53 · Sin la caja «¿Volver a cargar el sitio?», tallas y 3 maneras

- **La recarga de la plataforma por versión nueva no enseña la caja del navegador** «¿Volver a cargar el sitio?
  Es posible que los cambios no se guarden»: el borrador ya está guardado (v50) y regresa al mismo paso. La
  alarma propia de salir del estudio con «Atrás» (2026-10-23) sigue igual.
- **Cada casilla de talla (número con − y +) un poco más chica**; todo sigue sin desplazar.
- **Las 3 maneras de traer un logotipo** (QR, los que ya existen, esta tablet) son tarjetas iguales con icono, título
  y una línea de ayuda; sustituyen los círculos grandes de v48.
- **Un texto nuevo no pregunta posición**: va a la bandeja junto a los logotipos y se arrastra a la prenda; sobre un
  logotipo ofrece sólo las posiciones de texto que le corresponden (en curso al cerrar v53).

## 2026-12-03 · V8 · Los puntos verdes nunca faltan en el servidor

- **El estudio de bordado nunca se queda sin puntos verdes** (Diego, 3-dic: «no muestra los puntos verdes… ya no
  me deja ni soltar el bordado»). Si el ERP no contesta las posiciones de alguna vista, la prenda enseña los puntos
  de la copia completa y la consulta se vuelve a pedir sola; al llegar, pasa a los del ERP vivo.
- **El bridge no corta a quien levanta un pedido**: el tope de consultas por equipo sube de 240 a 3000 por minuto
  (`ERP_BRIDGE_GET_POR_MINUTO`).

## 2026-12-03 (noche) · V8 CONGELADA · Nada rompe la plataforma detrás de IIS

Diego, 3-dic noche: «necesito todo actualizado… TODO debe de quedar arreglado y atendido… ya no agregues ni
quites ni nada, congela esta versión, pero DESPUÉS de que confirmes que no hay error alguno… que NADA rompa la
plataforma».

- **V8 queda congelada** en el tag `v8-congelada`. Lo que se entrega al servidor de UNITAM sale de ese tag; nada se
  le agrega ni se le quita sin que Diego lo pida.
- **En el servidor de UNITAM no hay «puente remoto»**: con el bridge por el mismo sitio (`VITE_ERP_BRIDGE_URL="/."`)
  el navegador nunca cambia a `/api/puente`. (Un ping de más de 2.5 s fijaba la tablet 12 h a esa ruta, que ahí
  contesta 503: ERP muerto aunque se recargara la página.)
- **El bridge no se cae por una petición**: una URL torcida recibe 400 y el proceso sigue; sostiene sus conexiones
  más tiempo que el proxy de IIS; el alias `/erp/v1` (precios, existencias) se cuenta por tablet; una sola llamada
  al SQL en vuelo por consulta; una imagen que falla no se reintenta en 30 s.
- **Cuando el ERP vuelve, la pantalla se recupera sola**: lo que falló se vuelve a pedir sin salir ni recargar.
- **Copiar funciona por `http://`** (traspaso y plan del punto de venta).
- **El error del runtime de WebGPU no llega a la consola de la tablet**: la precarga HD lo atrapa y la mejora sigue
  por su cascada.
- **Actualizar hereda la instalación anterior**: `INSTALAR.cmd` sin parámetros conserva puerto, sitio y puertos
  internos (`config\instalacion.json`); lo que se pase por parámetro gana.
- **Los scripts del instalador viven en el repo** (`instalador-iis/`): la carpeta del Escritorio se arma desde ahí.

## 2026-12-04 · V9 · Comentarios con la plataforma ya en el servidor

Diego, 4-dic, con la V8 instalada y funcionando (arrastre y pedido al NT bien): «salieron comentarios que necesito
que atiendas». Esto abre la V8 congelada sólo en estos puntos.

- **El celular sólo elige la foto.** «La opción de "desea editar su imagen y que UNITAM la recorte" la quiero en la
  pantalla de la colaboradora, no quiero que el cliente lo tenga que hacer desde su celular». La pregunta del
  2026-11-06 sale ahora en la tablet al llegar la imagen («Que UNITAM la limpie y recorte» / «Usarla así, como la
  subió»), sin opción marcada. Con [Usar todos] ya tocado, las demás del lote van por el camino automático.
- **El QR funciona desde cualquier red.** «Necesito que sea ABIERTO, que cualquier persona desde cualquier red pueda
  abrirlo». El código lleva al sitio público; el servidor de UNITAM recoge de ahí la imagen. El sitio del servidor
  se compila SIEMPRE con `instalador-iis/compilar-sitio.mjs` (la V7 y la V8 salieron sin la dirección pública).
- **Tachita en cada prenda de «Así van a quedar tus prendas»**: elimina la prenda completa del pedido (pregunta
  antes).
- **«ELIMINAR PRENDA» en cada ficha del resumen**, a la vista: quita la prenda y todo lo que se le personalizó
  (pregunta antes).
- **Quitar logotipos no saca del estudio de bordado**, aunque se quiten todos: se queda en «Posición».
- **«Atrás» en el estudio regresa a «Así quedó tu logotipo»** (el paso donde se subió y recortó la imagen), no al
  arreglo ni fuera del estudio; [Usar este logotipo] vuelve al estudio. «Eso YA forma parte del estudio de
  bordado». El estudio entra de lado, como un paso más del mismo proceso.
- **Tocar un punto verde pregunta la posición exacta, igual que soltar.** «Ambas funciones deberían de
  preguntarme en qué posición exactamente quiero ponerlo».
- **Texto distinto por prenda, a la vista.** Bajo el texto hay un renglón «Texto distinto por prenda · N piezas»:
  plegado ocupa una línea; encendido despliega una fila por pieza (por talla). Cada fila nace vacía (una pieza
  sin llenar no viaja con el nombre de otra persona) y «Usar "…" en las vacías» las llena de un toque. Hasta 10
  piezas la lista se ve entera; con más, se desliza en su caja según el alto de la pantalla. El menú del estudio
  conserva su fondo al deslizarlo (antes el texto quedaba claro sobre blanco). «Quiero que este menú JAMÁS me
  falle».

## 2026-12-04 (tarde) · Bitácora de los ingenieros de Sistemas: la plataforma se alinea al ERP

Diego, al recibir la «Bitácora de pruebas funcionales» (6 pruebas + 21 observaciones de sucursal): «resuelve todo
lo que los ingenieros hayan identificado, configura todo como ellos indiquen en la bitácora, para que todo quede
perfectamente alineado». Donde esto contradice una decisión anterior de esta lista, **manda esto**.

- **Una tarjeta por artículo (modelo + color, 13 caracteres). No hay tarjetas de modelo sin color** (PRE-01). El
  catálogo son 600 artículos vigentes del ERP (`datos-reales/derivados/articulos-iv00101.json`,
  `scripts/exportar-articulos-erp.ts`). Cada tarjeta anuncia y cobra el precio de SU artículo, nunca el mínimo ni
  el máximo entre colores. El servidor rechaza un renglón con clave de menos de 13 caracteres. Sin foto sigue
  «Foto pendiente». Ocho modelos sin ningún artículo vigente con precio en el ERP quedan fuera
  (`MODELOS_SIN_ARTICULO_VIGENTE`).
- **Descontinuado a la vista** (CAT-01): «Descontinuado · quedan N» en rojo bajo la talla, y al topar la cantidad el
  mensaje del ERP. Si el ERP no responde, el catálogo dice «sin verificar con el ERP».
- **Una talla vigente sin existencia SE LEVANTA: se surte de producción** (REV-2; sustituye la R12 del 6-oct).
  «Sólo cotización» queda únicamente para las clases que el ERP valida contra existencia (`pvValidaExiClase`: hoy
  chamarras, gorras y calzado). Las descontinuadas siguen topadas a lo que hay.
- **El ERP revisa el pedido ANTES de cobrar y de firmar** (CIE-02; acota la orden del 26-oct de «sin bloqueos»: los
  pendientes informativos siguen sin frenar, un rechazo cierto del ERP sí). Si aun así el ERP lo rechaza, la
  pantalla dice «Pedido NO registrado en el punto de venta», sin festejo, y ofrece «Corregir pedido».
  «Reintentar» sólo aparece cuando reintentar puede arreglarlo. «Pedido levantado» sólo con folio del ERP.
- **El pedido se guarda en el ERP como el de escritorio** (CIE-01): `Usp_InsPedidoPv` v4.7 calcula `xsurtir`,
  `cant_plan` y `cant_aprod`, manda `Id_Prospecto = 0`, `EquipoGen` y `PesoCalculado`, y valida descontinuado
  contra existencia. **La instala Sistemas** (`docs/erp/INSTALAR-Usp_InsPedidoPv-v4.7.md`); mientras no esté
  instalada sigue viva la v4.6.
- **Un logotipo existente entra con SU medida y SU técnica del ERP** (REV-6, BOR-01): medida de
  `pvlogoobserv2.AnchoX/AltoY`, luego de sus observaciones, luego de `pvcatlogotipos`; técnica de `tipo_Logo`. No
  se agranda al máximo de la posición ni se encoge solo (sustituye el ajuste automático del 23-oct para logotipos
  con medida del ERP): si no cabe en una talla, se marca en rojo y detiene, como el ERP (REV-7).
- **Usar un logotipo de la misma sucursal no se bloquea por «no tiene imagen»** (REV-3); ese bloqueo es sólo de
  recodificar.
- **Técnica según el tipo de prenda, regla del ERP** (`spu_ValTipoLogoXTipoPrenda`, BOR-01): el estudio sólo ofrece
  las técnicas que la prenda acepta y dice «El modelo no acepta este tipo de logotipo».
- **Un solo precio en el panel de tamaño** (BOR-03): la etiqueta usa el escalón que se cobra. El botón dice «Generar
  mi diseño personalizado» cuando no hay bordado. **El impreso Extra Grande (más de 28 cm) se pide fuera de la
  plataforma, con el asesor**: el tope de 28 cm del 25-nov sigue vivo para todas las técnicas.
- **Textos** (NV-9 a NV-12): sin contador «/50» (el 50 sólo avisa al pasarse); guía del ERP «hasta N caracteres con
  esta letra en esta posición» (manda la medida «Cabe»); la muestra va rotulada «Así se ve con esta letra»; los
  botones de posición llevan su descripción y los de letra su nombre.
- **Copiar un pedido** (NV-1 a NV-6): las tallas de un modelo las decide el ERP; las prendas propiedad del cliente
  no se copian y lo dice en una línea; se traen las observaciones del pedido y de sus logotipos.
- **Carrito** (NV-7, NV-8): «1 prenda · 3 pzas»; «Vaciar pedido» pregunta antes y conserva «Deshacer».
- **Catálogo** (REV-4, NV-5, SUC-1): la búsqueda incluye el color y la descripción completa del ERP; la barra de
  familias tiene flechas; el renglón de tallas queda fijo al desplazarse.
- **Siguen como estaban, por decidir con Diego** (la bitácora las deja «confirmar con Diego»): fecha de entrega de
  6 días hábiles + 5 de temporada también sin bordado; sin inicio de sesión (JBARRIOS fijo); capturar a mano lo
  que se toma de tienda (REV-1); base de datos propia del servidor.

## 2026-12-07 · Inicio de sesión (sustituye «sin login», 2026-10-07 y 2026-10-08)

Orden de Diego (2026-12-07): «vamos a integrar la parte del inicio de sesión… antes de la página principal… del
lado izquierdo quiero el logo de unitam en grande, abarcando todo el alto de la pantalla y hasta la mitad de
ancho… del otro lado, el acceso para cada usuario… USUARIO, CONTRASEÑA y SUCURSAL… por default quiero que salga
puesta la sucursal de pruebas… una mini lista desplegable si gustan cambiar… se quite lo hardcodeado… identificar
a la persona con la que está trabajando… con TODO personalizado para ese usuario».

- **La primera pantalla es el acceso.** Nada del pedido se monta sin sesión (`CompuertaDeSesion` en
  `routes/index.tsx`). Mitad izquierda: la marca a toda la altura. Mitad derecha: Usuario, Contraseña, Sucursal y
  «Entrar». Quedan fuera de la compuerta `/subir/…` (celular del cliente), `/logotipo` y `/api/*`.
- **Usuario y contraseña son los del punto de venta** (`pvCatUsuarios`). Los valida el bridge
  (`POST /erp/iniciar-sesion`, `bridge/sesion.ts`): la contraseña viaja una vez, se compara ahí y no se guarda en la
  tablet ni se registra. Usuario dado de baja (`status ≠ 'S'`) no entra. Sin ERP no entra nadie.
- **La sucursal sale puesta en PRUEBAS**; la lista son las sucursales del usuario en el ERP
  (`spu_pvCatSucursal_Usuario_Lkp`) y sólo se muestra con la contraseña correcta. Quien tiene una sola y no es
  PRUEBAS entra a la suya.
- **Quien atiende es quien inició sesión**: agente, `qgenera`, `@pCve_Usuario`, `susuario` y `Usuario` del contorno
  salen de la sesión (`src/lib/erp/identidad.ts`). Sustituye «Quién atiende es SIEMPRE JBARRIOS» (2026-10-05/06).
  `AGENTE_FIJO` queda sólo como respaldo donde no hay sesión (bridge, servidor, batería de reglas).
- **Personalizado:** saludo con su nombre y sucursal arriba de la pregunta de la bienvenida (una línea chica; no es
  el logo grande ni el «¿Quién atiende?» que se quitaron); en el pie, «Atiende <usuario>» abre su nombre, puesto y
  perfil con «Cerrar sesión», y «Sucursal» ofrece sólo las suyas.
- **La sesión dura 12 horas** en la tablet y sobrevive a «Siguiente cliente». Cerrar sesión no borra el pedido a medias.
- **NO cambia** (sigue bloqueado): todo lo que se ESCRIBE en el NT va a la cuenta PRUEBAS y las existencias se
  consultan en NORTE (2026-10-06); el bridge sigue rechazando otra sucursal. La sucursal de la sesión es la de la
  tablet (encabezado, hoja, PDF), no el destino del envío.
- **El bridge no ejecuta `spu_Login_Sel`** (el login del NT): ese SP escribe en `IngresoSistema` y la plataforma
  sólo lee el ERP (regla del 2026-12-05). Lee lo mismo con SELECT. Que la plataforma deje rastro de ingreso queda
  por decidir con Diego y Sistemas.
- **Rediseño del acceso, mismo día** (Diego: «más color, más vividez, más minimalista… ULTRA high end… la imagen
  de la izquierda… de unsplash relacionada a bordado y del lado derecho… el logo de unitam en la parte de arriba
  centrado»). Sustituye «mitad izquierda: la marca»: a la izquierda va la foto de carretes de hilo
  (`public/inicio/acceso-hilos.*`, Unsplash) con el lema encima; a la derecha, el logotipo arriba y centrado, y
  debajo el acceso. Botón «Entrar» del navy al azul con flecha.
- **Telón de carga** (Diego: «que las letras se vean como se van cargando, poco a poco… como una app súper
  cara»): al abrir la plataforma el reno y cada letra de la marca entran una por una, se cose un hilo debajo y el
  telón sube. Sale una vez por pestaña: «Siguiente cliente» no lo repite.
- **Movimiento al cambiar de pantalla** (Diego: «cuando vaya pasando de pantalla, se apliquen animaciones de
  movimiento»): al entrar, un telón navy-azul saluda «Hola, <nombre>» y sube para dejar ver la plataforma; el
  acceso entra escalonado. Con movimiento reducido no hay telones.
- **La sucursal se pone sola; ya no sale fija en PRUEBAS** (Diego, 2026-12-07, tras entrar el gerente de Sistemas:
  «ya no debería estar hardcodeado… se debería actualizar automáticamente la sucursal con tal de poner el usuario y
  contraseña»). Sustituye «la sucursal sale puesta en PRUEBAS» de este mismo día. Al escribir usuario y contraseña
  el desplegable se llena con las sucursales de esa persona y queda elegida la suya: la única si tiene una; si tiene
  varias, donde capturó su último pedido (6 meses), si no MATRIZ, si no la primera de su lista (el ERP no guarda
  una sucursal principal por usuario). Si la cambia a mano, la tablet recuerda esa para ese usuario.
  **Sigue sin cambiar:** lo que se escribe en el NT va a PRUEBAS.
- **«Cerrar sesión» a la vista** en el encabezado, junto a «Pedido» (Diego: «una vez que entre, ya no me deja
  regresar o cerrar sesión»). Con pedido a medias pregunta antes; el pedido queda guardado.
- **El acceso sin lema y con el título chico** (Diego: «quita lo de CADA PEDIDO, BIEN COSIDO, y el texto de INICIAR
  SESIÓN hazlo más chiquito, parece que está compitiendo con el logo»). En la mitad derecha manda el logotipo. El
  botón ya no dice «Validando con el ERP…».

## 2026-12-07 (noche) · Todo real: la cuenta manda

Orden de Diego: «quiero que cualquiera con una cuenta del NT pueda entrar y levantar pedidos desde su propia cuenta,
ya no hay NADA hardcodeado, ya todo va a ser REAL… si entré con un perfil de Acapulco… me vas a revisar las
existencias de sucursal ACAPULCO… si hay que quitar el candado del bridge, para empezar a escribir pedidos reales…
lo de amarrar la identidad, hazlo como mejor te parezca». Sustituye «todo lo que se escribe va a PRUEBAS» y
«existencias en NORTE» (2026-10-06), «listas se juzgan en NORTE» (2026-10-14) e «IVA 16 % fijo» (2026-10-06).

- **Existencias, precios, clientes y listas se consultan en la sucursal de la cuenta.**
- **El pedido se escribe en la sucursal de la cuenta, a su nombre.** Requiere `Usp_InsPedidoPv` v4.8
  (`docs/erp/INSTALAR-Usp_InsPedidoPv-v4.8.md`), que **instala Sistemas**: la v4.6 viva fija PRUEBAS. Mientras no
  esté, el pedido cae en PRUEBAS y el pie lo dice («el pedido se guarda en PRUEBAS»). El día que se instale, la
  plataforma se entera sola.
- **El candado «sólo PRUEBAS» del bridge se sustituye por identidad:** cada pedido trae la sesión firmada por el
  bridge; se escribe sólo si quien captura es quien inició sesión, está activo, tiene esa sucursal en el ERP y el
  vendedor es vendedor activo de esa sucursal. Se pregunta al ERP en cada pedido.
- **IVA: el del ERP por sucursal** (decisión de Diego): 8 % en las 11 fronterizas, 16 % en las demás.
- **Vendedor** (decisión de Diego): si quien entra es vendedor en el ERP, es él; si no, elige uno de la lista de
  vendedores de su sucursal en «Atiende». Quien inició sesión queda como quien capturó.
- **Pendiente de Sistemas, antes de escribir en sucursales reales:** el folio compartido con el escritorio (dos
  pedidos simultáneos pueden tomar el mismo folio; `pvpedidos` no tiene índice único por sucursal+serie+folio).
- **No hecho todavía:** restricciones por perfil o puesto (se cargan, no se aplican); Diego define cuáles.

## 2026-12-09 · V10 · Nueve comentarios de Diego

Orden de Diego: «te empezaré a dar comentarios que quiero que vayas resolviendo a la brevedad; el objetivo es
construir la carpeta V10 con todo ya actualizado, integrando el nuevo inicio de sesión».

- **1 · Aviso de hilo contra el color de la prenda** («que sólo se le avise que le tiene que notificar al cliente…
  para que se gestione con el departamento de bordado»). Si un hilo del logotipo o del texto casi no se va a ver
  sobre la prenda (negro/negro, blanco/blanco, marino/marino…), el estudio de bordado y cada ficha de la hoja del
  cierre lo dicen nombrando el hilo. **Es sólo aviso: no bloquea ni pide confirmación.** Compara el color del hilo
  (`pvcatcolor`) contra el tono leído de la foto de la prenda (ΔE2000 < 18, umbral PROPUESTO, por calibrar con
  Bordado); sin foto o sin color del hilo, por nombre de color igual. Sin hilos conocidos no avisa. No sustituye la
  R8 del ERP, que sigue oculta desde el 2026-10-19. `src/lib/bordado/hilo-contra-prenda.ts`,
  `AvisoHiloContraPrenda.tsx`, eval `reglas-hilo-contra-prenda.ts`.
- **2 · El lugar del texto se pregunta.** El botón del estudio dice «Subir LOGOTIPO o TEXTO» (sustituye «Subir
  nuevo bordado», 2026-10-21). Al elegir Texto: clave (1 o 2 renglones) → «¿Dónde va el texto?» con las posiciones
  de texto del ERP para esa clave, nada preseleccionado (a la vista un lugar por pecho y las de más uso real, el
  resto tras «Más lugares») → si ese pecho ya lleva logotipo, «Arriba del logotipo / Abajo del logotipo», cada uno
  con su clave del ERP → hasta entonces se escribe. Ya no se coloca solo en pecho izquierdo ni sobre el logotipo
  (sustituye v51, 2-dic). Vale igual para «+ Texto en el pecho»; cuando el gesto ya dice la posición (menú de un
  punto o de un logotipo) no se vuelve a preguntar. La previa mueve el texto con transición a la posición elegida,
  a escala real; respeta movimiento reducido. «Va en … · Cambiar» vuelve a preguntar. El camino 4.1 («la prenda es
  el control», 23-nov) no cambió. `src/lib/posicion-del-texto.ts`, `texto/DondeVaElTexto.tsx`, eval
  `reglas-posicion-del-texto.ts`.
- **3 · La tarjeta del catálogo dice el color EXACTO y la tela del ERP sin abrir la prenda** («el color EXACTO como
  está en el ERP… identificando la tela… sin tener que darle click»). Dos renglones entre el nombre y el precio:
  color (`sol_gck00160`) y tela (`SOL_GCK00140`) de la copia de IV00101, letra por letra. Sin dato del ERP no se
  pinta nada (hoy 3 de 606: BLCSMLPB55H5D, BLCSMLPB55H7D, OVISMLSB17R4C). El alto de la tarjeta no cambia (cede la
  foto). Ajusta «una línea con el precio» del 2026-11-30. `src/lib/catalogo/color-y-tela.ts`, `TarjetaPrenda.tsx`,
  eval `reglas-color-y-tela.ts`.
- **4 · Personalizar por grupos de piezas** («sólo 3 de las CH, las 0L diferente, 8 de las XL diferente, las 7
  restantes de CH diferente, y luego sólo 1 de la XL diferente»). Una misma prenda y talla se parte en GRUPOS por
  cantidad, cada uno con su personalización; en el estudio, «Personalizar por grupos», con el rótulo «Editando: 3
  piezas de CH» siempre a la vista. Σ grupos de una talla = su cantidad; cada grupo ≥ 1 pieza; un grupo puede ir
  sin bordado; los idénticos se juntan. Al cambiar la cantidad en el carrito: si sube, entra al grupo en edición;
  si baja, se le quita a ése, luego a los sin bordado y luego al más grande; nada guardado se borra. Cada grupo
  cobra sus bordados × SUS piezas (lo calcula el servidor). Al NT cada personalización distinta viaja en su propio
  `num_part` (pvPedKitLog no tiene talla). La firma, la hoja (una previa por grupo), el PDF y el cierre ven todos
  los grupos. «A todas» escribe sólo en el grupo en edición y nunca pisa los apartados. Un pedido sin grupos queda
  igual que antes. Tope propio: 12 renglones por prenda. **Falta probarlo con un pedido en PRUEBAS** (misma prenda
  y talla en dos partidas). `lib/personalizacion/grupos-de-piezas.ts`, `PersonalizarPorGrupos.tsx`, evals
  `reglas-grupos-de-piezas*.ts`, `reglas-grupos-en-la-firma.ts`, `reglas-grupos-lectores.ts`.
- **5 · Hilo del texto: buscador, descripción y «los que más usa este cliente».** Cada color del texto es círculo +
  clave IRIS + nombre, y el elegido lleva anillo y palomita. Arriba, un buscador con la regla del ERP
  (`Spu_SolLogObtieneColoresHilo.sql:14-16`: un término, por contención, contra clave o nombre; aquí además sin
  distinguir mayúsculas ni acentos). Con cliente identificado y textos bordados en su historial (24 meses, sin
  cancelados) aparece «Los que más usa este cliente», hasta 6 hilos por renglones bordados
  (`/erp/cliente/:clave/hilos-de-texto`, sólo lectura, **bridge nuevo**); sin historial no se muestra nada.
  `src/lib/bordado/buscar-hilo-de-texto.ts`, `texto/HiloDelTexto.tsx`, eval `reglas-buscar-hilo-de-texto.ts`.
- **6 · «Los colores pueden variar. Pregunta con el equipo.»** chica, al pie de la foto, SÓLO en la prenda abierta
  (nunca en la tarjeta de la rejilla) y en todos los productos, con foto o con «Foto real pendiente».
- **7 · Alarma «Posición poco usada: revísala»** («para evitar errores y confirmar 2 veces»). Al escoger una
  posición poco usada se pide «Sí, es esta posición» / «Cambiar posición»; hasta confirmar no se pone. Confirmada
  para esa prenda+posición no vuelve a preguntar hasta recargar. Es un freno extra, no uno de los 6 taps. Poco usada
  = no es principal del tipo de prenda y tiene menos del 1 % de los bordados de la prenda en 6 meses (pvPedKitLog,
  `uso-por-prenda-6m.json`; mínimo 30 bordados, si no su clase); el texto se mide contra los bordados de texto. Lo
  que la pantalla propone (las 3 resaltadas, la principal que pone sola) nunca suena. Medido: suena en 8.1 % de los
  bordados históricos de logotipo y 2.5 % de los de texto. `lib/bordado/posicion-poco-usada.ts`,
  `AlarmaDePosicion.tsx`, eval `reglas-posicion-poco-usada.ts`.
- **8 · Al soltar un logotipo salen sólo 3 subposiciones, en azul claro** («las primeras 3 que me salgan sean las
  ÚNICAS… todas las demás, escóndelas en un botón de "Más posiciones"»). Mismo orden de siempre; el resto tras «Más
  posiciones (n)», que se vuelve a plegar y nace abierto si la posición actual está entre las ocultas. Con 3 o
  menos no hay botón. Sustituye «las 6 más usadas» al soltar (24-nov, 25-nov, 2-dic); el clic derecho del punto
  sigue con 6 + «Ver todas».
- **9 · El pedido es una tabla ancha, de una fila por prenda** («extender el ancho del carrito… ver todo el pedido
  en una sola previsualización… tabla minimalista… como de iOS»). La hoja ocupa casi todo el ancho (hasta 1680 px,
  94dvh; sustituye los 960 px del 2026-10-15). Cada prenda es una fila compacta: miniatura, prenda, tallas en
  fichas con su − / + y precio, logotipo, importe y acciones; rótulos y totales fijos. Agregar/quitar talla,
  modelo·color y listas se despliegan por fila con el chevron (abierto con 1–2 prendas, plegado desde 3: ajusta
  «editable en todo momento» del 2026-10-05; las piezas por talla siguen siempre a la mano); los avisos nunca se
  pliegan. Movimiento sólo con transform/opacity, apagado con movimiento reducido. `CarritoHoja.tsx`,
  `carrito-tabla.css`.

## 2026-12-09 · El hilo elegido viaja en la imagen al NT

- **Orden de Diego (reporte de sucursal):** «sí se generó la imagen correctamente con el color de hilo nuevo PERO no
  lo mandó correctamente con ese nuevo color hacia el NT».
- **El JPG del alta sale del arte recoloreado.** La imagen que recibe el NT es la misma que se ve en pantalla: el
  arte elegido («Así lo dejamos» o «Así se va a bordar») con los hilos elegidos a mano ya pintados. Cambiar un hilo
  rehace el JPG. Un hilo sugerido por el sistema o sin RGB en el catálogo no recolorea, igual que en la previa
  (2026-11-16). Sustituye «sólo visual: el arte que viaja al NT no cambia». `pngAlNtConHilos` / `huellaDelArteAlNt`
  (`src/lib/imagen-al-nt.ts`), `arteConHilosListo` (`src/lib/arte-con-hilos.ts`), `Paso4Cerrar.tsx`; también en
  `/logotipo` (`EnvioAlSistema.tsx`).
- **El hilo elegido en el estudio vale para ese logotipo en todo el pedido.** Un logotipo nuevo es UNA clave en el NT
  con UNA imagen y UN juego de hilos: al cambiar un hilo en el estudio de hilos, el mapa queda en todos los usos de
  ese mismo logotipo (mismo arte, tamaño y técnica: la identidad del plan), en todas las prendas, tallas y grupos de
  piezas. No toca otros logotipos, logotipos del catálogo ni textos. `conMapaEnElLogotipo` / `esElMismoLogoNuevo`
  (`src/lib/personalizacion/escribir-en-el-logotipo.ts`), `paso3/Logo.tsx`. Eval `reglas-imagen-al-nt` (secciones 5 y 6).

## 2026-12-09 · Ventas acumuladas del cliente

- **Orden de Diego:** «Cuando se identifica al cliente, agreguemos un botón para VENTAS ACUMULADAS: muestra el
  registro de las ventas acumuladas POR MES de ese cliente, en los últimos 6 MESES nada más. Con esto ellas definen si
  se le puede dar a ESE cliente precio de MAYOREO o DISTRIBUIDOR, con base en esas ventas acumuladas.»
- **Botón «Ventas acumuladas» en la tarjeta «Cliente identificado»** (Paso 1), sólo con cliente del ERP (con clave).
  Es lo único que se añade a la tarjeta: nombre, correo y teléfono siguen igual. Abre una hoja con la tabla Mes ·
  Ventas · Monto del mes · Acumulado, del mes más reciente al más viejo, y el total. La consulta sale al abrir la
  hoja. `VentasAcumuladas.tsx`, `Paso1Cliente.tsx`.
- **La cifra es la del ERP («Ventas de 6 meses», `spu_VentasRFC`, definición viva 2026-12-09), en sólo lectura:**
  subtotales SIN IVA de `pvventas`, facturas menos notas de crédito, todas las sucursales, desde hoy menos 6 meses
  (el mes más viejo sale parcial y se dice). La suma es del grupo (cliente padre e hijos), de todo el RFC, o sólo de
  esa clave si el RFC es genérico; la hoja dice cuál. El RFC no sale del bridge. Un cliente sin RFC en GP suma sólo
  su clave (el SP sumaría a todos los sin RFC). `bridge/ventas-del-cliente.ts`, ruta
  `/erp/cliente/:clave/ventas-acumuladas` (**bridge nuevo**), `/clientes/:clave/ventas-acumuladas` en la API v1.
- **Los umbrales son sólo informativos.** La hoja cita la regla de `fncClasifCli` (definición viva 2026-12-09):
  MAYOREO desde $35,000 y DISTRIBUIDOR desde $50,000 acumulados en 6 meses, contando el pedido en curso, y dice
  cuánto le falta al cliente para cada uno o «ya lo alcanza». No cambia la prioridad, las listas ni un precio: la
  decisión es de la colaboradora y el candado sigue siendo el del ERP al guardar.
  `src/lib/erp/ventas-acumuladas.ts`. Sin respuesta del ERP la hoja lo dice y ofrece reintentar; nunca una cifra de
  relleno. Eval `reglas-ventas-acumuladas`.

## 2026-12-09 (noche) · Regresión y auditoría con pedidos reales

Orden de Diego, con los pedidos cayendo ya en la sucursal real de quien inició sesión (`Usp_InsPedidoPv` v4.8):
«quiero que todo el proceso se encuentre completamente estable… todos los errores o áreas de oportunidad que
identifiques, corrígelos y deja el proceso IMPECABLE».

- **Existencias de tienda y fecha de entrega salen de la sucursal de la sesión.** Nunca NORTE por omisión; sin el
  dato, todo se pide a ALM PT. Sin plazo elegido vale el plazo por omisión de ESA sucursal; si no tiene plazos,
  queda «sin plazo», declarado. `reglas-sucursal-de-la-sesion`.
- **Un pedido pendiente de envío sólo lo manda la cuenta que lo levantó.** `reglas-pedido-levantado-recarga`.
- **La recodificación se deriva al armar, con la sucursal del pedido de ese momento.** La copia «ya recodificada
  aquí» guarda en qué sucursal existe; un logotipo del catálogo elegido «de esta sucursal» guarda cuál es, y si el
  pedido termina en otra se recodifica desde la suya (también el de «Comprar otra vez» de una compra hecha en otra
  sucursal). Sin ese dato, fuera de PRUEBAS, el plan lo frena antes de cobrar: «vuelve a elegir el logotipo».
- **El bridge rechaza antes de cobrar:** logotipo de otra sucursal sin recodificar, sucursal sin serie de logotipos
  (o sin serie de pedidos no vacía, como el procedimiento) y descontinuado sin existencia. La caja dice qué hacer
  en el pedido; reintentar no lo arregla. `reglas-bridge-sucursal-real`, `reglas-buzon-pedido-pv`.
- **Un error al preguntar la versión del procedimiento ya no se lee como PRUEBAS.**
- **Un pedido cerrado leyendo el ERP tras un corte** dice que SÍ quedó con ese folio y que las imágenes de sus
  logotipos nuevos se suben con Sistemas.
- **La serie de pedidos de la sucursal viaja con la solicitud** (la que leyó el inicio de sesión), para el folio de
  las sucursales que la plataforma no tiene en su lista; los montos siguen siendo del servidor.
- **El hilo cambiado en «Editar esta prenda» vale para todo el pedido cuando el logotipo es NUEVO**; los del
  catálogo siguen por prenda.
- **Tope de 12 renglones por prenda:** frena en el cierre.
- **«carrito» → «pedido»** en los textos del cierre.

## 2026-12-11 · V11 · tanda de fotos de mercadotecnia

Diego: «nos pasaron una nueva tanda de fotos para integrar a la plataforma … identifica los SKUs de las prendas y
asígnalas». Cuatro carpetas de Drive, una carpeta por modelo.

- **120 fotos de 30 modelos** entran al catálogo con sus cuatro vistas: Dry Action caballero (9) y dama (9), y Prime
  tipo polo caballero (6) y dama (6). Ninguno tenía foto. El catálogo pasa de 342 a **372 modelos con foto** (361 con
  las cuatro vistas, 11 incompletos) y quedan **236 sin foto** de 608.
- **Una carpeta vino sin color** (`PLCSCCHD10`): es la Dry Action de caballero en ROJO, `PLCSCCHD1045C`. Se decidió
  viendo la foto y contra IV00101; queda anotado con su motivo en `scripts/fotos-drive-manual.json`.
- **Dos modelos entran al catálogo por su foto:** `PLCSCCHD10L8C` y `PLCSDCHD10L8D` (Dry Action gris). IV00101 los
  trae descontinuados, igual que otros 146 modelos fotografiados que ya se ofrecían; el candado de «descontinuado sin
  existencia» del bridge sigue siendo el que frena.
- **Una tanda se suma, no regenera:** `npm run fotos:tanda -- "<carpeta>"` agrega los modelos sin borrar los demás
  (corrección de la tarde: la copia local del Drive de octubre no se perdió, se mudó a
  `Documents\PROYECTOS\01-UNITAM\AGENTE-MARKETING`; el generador ya apunta ahí). Las tandas aplicadas quedan en
  `scripts/fotos-tandas.json`; los JPG originales siguen fuera del repo.
- Las fotos nuevas se llevan al encuadre del acervo (como PROYECTO 360) para que el bordado caiga igual.

## 2026-12-11 (tarde) · auditoría de fotos contra el «REGISTRO OFICIAL FOTOS PRODUCTOS» de septiembre

Diego: «me das un dato diferente … revisa absolutamente a detalle todas las fotos, productos y todo lo que me dijiste
en ese Excel … quiero ver la plataforma con la mayor cantidad de fotos posibles».

- **El Excel del 18-sep contó contra la carpeta de mercadotecnia, no contra la plataforma:** su universo eran 401
  SKUs (297 con foto + 104 de los listados de mercadotecnia). La plataforma tiene 608 productos; 255 de ellos nunca
  aparecieron en ese Excel, y 177 de esos no tienen foto. Sus «104 sin foto» no eran lo que faltaba.
- **Cifras reales (11-dic, contadas sobre los archivos publicados):** 608 productos; 399 con foto (364 con las 4
  vistas, 35 incompletos) y 209 sin ninguna. Faltan 932 fotos (96 de los incompletos + 836 de los sin foto).
- **27 productos más con foto, todos de fotos reales que ya estaban en esta máquina:**
  - 2 del respaldo original de mercadotecnia que la copia de Drive no traía completos: `CAISML0A4033C` (camisa
    mezclilla) y `OVIMLRCA2710C` (overol ignífugo), con sus 4 vistas y acercamiento. `BACSCC0D03R6D` gana la espalda.
  - 25 con **sólo el frente**, de las 117 fotos de tienda que Diego dejó el 2026-09-02 para PRUEBA 1
    (`fotos_productos_muestra`): Fort Lauder, Comfort Super Soft, Ultra Suave, Performance, Dry cuello redondo y
    una Prime blanca. Origen `tienda-frente`. Cinco no son la prenda extendida (3 dobladas, 2 en modelo).
- **No entra:** `OVISMLCA6843C` sólo tiene un lateral; sin frente no se publica.
- **Calibración pendiente (no es de esta entrega):** los 57 modelos con foto nueva del día usan la calibración de su
  familia. `reglas-calibracion-por-clave` y `reglas-calibracion-sin-choques` quedan en rojo por ellos (estaban en
  verde en la V10.3); se dejan en rojo, sin mover sus trinquetes, hasta medir esas fotos.

## 2026-12-14 · V11 · calibración de los 57 modelos con foto del 11-dic

Diego: «calibra los 57 modelos». Y sobre los topes de las reglas: «Subir topes con motivo».

- **Los modelos ya medidos no se mueven.** Las fotos nuevas se SUMAN a los grupos de silueta
  (`agrupar.ts --sumar`), sólo se trasladan los modelos de las tandas (`generar.ts --solo-tandas`) y la
  herencia entre hermanos conserva el hermano de antes. Comprobado: 0 filas viejas cambiadas en la medida
  por modelo y 0 modelos viejos cambiados en los puntos por clave.
- **72 fotos representantes medidas a ojo sobre rejilla** (28 de frente, 13 de espalda, 31 laterales) en
  `scripts/calibrar-modelos/medidas/tanda-1211-*.json`: cuello, mangas, pecho, parte baja, espalda y
  obstáculos (tapeta, etiquetas, logos de fábrica).
- **Cuatro tipos de prenda del ERP se suman a las principales** (leídos en vivo, sólo lectura): 83 y 84
  Polo Prime, 118 y 119 Polo Fort Lauder. Los 43 tipos de antes quedan letra por letra
  (`generar-principales-por-tipo.ts --sumar`). Fort Lauder no tiene posición de pecho izquierdo en el ERP:
  hueco declarado.
- **El dibujo del NT de la Polo Prime es una foto con fondo gris**: sus hombros y mangas se midieron a mano
  (`datos-reales/derivados/nt-dibujos/landmarks-a-mano.json`).
- **Prendas blancas sobre fondo blanco**: tolerancia de fondo por foto (`tela.ts`); la playera blanca de
  tienda `PLCSCRGB0502U` lleva su silueta medida a mano porque ninguna tolerancia la separa del fondo.
- **Fotos de tienda (sólo frente, dobladas, tendidas o en modelo)**: si el punto heredado de un hermano no
  cae donde el pecho medido en esa foto, la herencia se retira y manda la medida de la propia foto.
- **Topes de las reglas subidos con su desglose escrito** (`reglas-calibracion-por-clave`,
  `-sin-choques`, `reglas-aplicar-a-todas-las-familias`): los 342 modelos de antes siguen dentro de sus
  topes; lo que sube lo aportan sólo los modelos nuevos, casi todo de las 25 fotos de tienda.
- **Huecos que quedan declarados:** las 25 fotos de tienda no tienen espalda ni laterales; las tres Fort
  Lauder no dejan leer cuello y hombros (se dibujan con sus zonas medidas); `PLCSPCPD0910C` trae el punto
  «a 4 cm del cuello» de la espalda 2.4 % más arriba que sus hermanas.

## 2026-12-14 (tarde) · Los ajustes de Diego: hilos, estudio, carrito, textos, listas, logotipos y existencias

- **Los hilos, en el mismo proceso del logotipo.** «Después de subir el logotipo, hacer el recorte, en ese mismo
  proceso que escojan sus hilos y que el estudio de hilos sea mucho más interactivo, con un diseño más dinámico, con
  animaciones bonitas.» [Usar] de la tarjeta «Así quedó» abre el estudio de hilos de ese logotipo («Ahora, los hilos
  de tu logotipo»), con «Siguiente: dónde va» y «Elegir después» (no bloquea: los hilos leídos se quedan y se cambian
  luego en «Hilos y fondo»). Sustituye, para un logotipo solo, «[Usar] lleva directo al estudio» del 2026-12-01; el
  lote ([Usar todos]) sigue directo. Tocar un color del logotipo enfoca su ficha y abre «Cambiar por» (muestra, clave
  y nombre del catálogo); el cambio se ve en la previa con un fundido; tres estados contados arriba (elegido ·
  sugerido · sin elegir). Animaciones sólo transform/opacity, quietas con movimiento reducido. La lógica de hilos y lo
  que viaja al NT no cambian. Los 6 taps no cambian. `paso3/Logo.tsx`, `portal/hilos/SeccionDeHilos.tsx`, `Gotero.tsx`,
  `hilos.css`; e2e `v112`.
- **La prenda y su personalización se eligen dentro del estudio de bordado.** «Una lista desplegable para poder
  seleccionar alguna prenda y poder ir personalizando específicamente esa, con la personalización 1 o 2 o 3 o 4… para
  que al final no tengan que estar personalizando hasta la hoja del pedido.» En el estudio (no en «1 Logotipo»),
  «Prenda: … ▾» enseña todas las prendas del pedido con miniatura, piezas y qué personalización lleva, y cambia la
  previa CONSERVANDO lo asignado (ya no pregunta reiniciar: ajusta la regla del 2026-10-28); «Lleva: … ▾» decide
  «Igual que la Personalización N» o «Su propia personalización», que se numera sola al ponerle su juego. La hoja del
  pedido sigue pudiendo hacerlo. `lib/personalizacion/prenda-en-el-estudio.ts`, `paso3/PrendaDelEstudio.tsx`,
  `reglas-prenda-en-el-estudio`, e2e `v113`.
- **El pedido en tarjetas con resumen fijo. Sustituye el punto 9 del 2026-12-09 (tabla ancha).** «CAMBIA
  COMPLETAMENTE EL FORMATO QUE LE PUSISTE AL CARRITO… bonito, minimalista, limpio, no amontonado… copia alguno de los
  más utilizados.» Dos columnas, el formato más usado en comercio en línea: a la izquierda una tarjeta compacta por
  prenda (foto, nombre en una línea, clave·color·lista·piezas, importe, fichas de talla con − / + y precio, logotipo
  o texto y su estado); a la derecha el resumen de la cuenta, fijo. Agregar/quitar talla, modelo·color y listas van
  tras «Más opciones»; los avisos nunca se pliegan. A 1536×730 se ven al menos 4 prendas enteras.
  `CarritoHoja.tsx`, `carrito-tabla.css`.
- **Tamaño e hilos, siempre a la mano y escondidos.** «Que siempre puedan editar el tamaño de los logos y puedan
  hacer cambios en la selección de hilos… si están en el carrito, que ahí mismo… pero esas opciones deben de estar
  escondidas dentro de un botón o lista desplegable.» Cada prenda con bordado trae «Tamaño e hilos ▾» con «Cambiar
  tamaño del logotipo» y «Cambiar hilos», que abren el estudio en ESA prenda, directo en ese control
  (`intencion-del-estudio.ts`).
- **Así se borda cada nombre, en el resumen.** «10 prendas, y cada una lleva un nombre bordado diferente: en el
  resumen del pedido se vea la previsualización de cómo se va a bordar cada uno de los 10 nombres.» Con «Texto
  distinto por prenda», la hoja del pedido enseña UNA miniatura por pieza, dibujada con el mismo motor de la previa
  (su letra, su hilo y su medida), rotulada con talla y número de pieza y con el texto debajo; encabezado con el
  conteo. Una pieza sin texto dice «Falta el texto». El documento impreso lista los N textos por pieza con su talla.
  `cierre/AsiSeBordaCadaNombre.tsx`, `lib/textos/nombres-por-pieza.ts`, `reglas-cada-nombre-en-el-resumen`, e2e `v114`.
- **Listas mezcladas en un pedido.** «Aunque escojan bordado con lista de distribuidor pero las prendas con medio
  mayoreo… 8 a menudeo y 2 a mayoreo.» Cada partida lleva su lista y el bordado la suya, y así llegan a
  `Usp_InsPedidoPv` (`cve_lp` por renglón y por logotipo). Los únicos candados por lista son los del ERP: MAYOREO pide
  prioridad 19/20 y DISTRIBUIDOR 20 (`spu_Pedidos_Ins_Upd:439-451`), con la prioridad de
  `fncClasifCli(cliente, subtotal, CUSTPRIORITY)` leída en vivo (la copia sólo si el ERP no contesta); OUTLET, PLATINO
  y FL DISTRIBUIDOR por sucursal; y sin precio en IV00108 para esa lista no se cobra (se declara, no se rellena). La
  copia de precios trae MEDIO MAYOREO y FL DISTRIBUIDOR (se cruza por el ID del ERP, no por 10 letras). Ajusta la
  entrada del 2026-10-14 «Cada cliente sólo usa las listas que el ERP le habilita». `reglas-listas-mezcladas`.
- **Textos: pegar la lista completa.** «Mi clienta me mandó la lista por WhatsApp… que sea fácil que se pegue toda
  una lista completa sin tener que estar escribiendo nombre por nombre.» «Pegar lista» (con «Texto distinto por
  prenda») lee lo pegado tal como llega del chat: un texto por renglón, con numeración, viñetas, sellos de WhatsApp y
  renglones vacíos; «nombre - talla» y «talla nombre» mandan el texto a una pieza de ESA talla. Nada se aplica sin
  vista previa y confirmación. El que pasa de 50 letras se marca, no se recorta. `lib/textos/pegar-lista.ts`,
  `reglas-pegar-lista`.
- **Candado de texto incompleto.** «No dejes avanzar si no se han seleccionado los textos completos o si no se
  seleccionan los hilos del texto.» Un texto bordado incompleto (vacío, renglón faltante, piezas sin su texto o
  renglón sin hilo) frena «Levantar» en tablet y servidor y no deja firmar; el motivo dice posición, prenda y pieza y
  lleva a ese texto. «Generar» sigue opcional y los candados de logotipos no cambian.
  `lib/textos/texto-incompleto.ts`, `reglas-texto-incompleto`.
- **Logotipos del catálogo: primero los de la sucursal.** «Primero quiero que muestres SÓLO los de esa sucursal y ya
  si le pican al botón de TODAS las sucursales, ahí sí que puedan verlas.» Interruptor «Todas las sucursales»,
  apagado en cada apertura y sin guardarse. Sin ninguno: «No hay logotipos de <sucursal>» con el botón para buscar en
  todas. Sustituye los chips «Todas / De esta / De otras» del 2026-10-16.
- **El logotipo de la propia sucursal NO es copia ni recodificación** («ya es de la propia sucursal y sólo se debe
  seleccionar normalmente»): sin aviso, sin «Recodificar y usar», sin cargo ni partida. La dueña que trae el renglón
  del ERP manda sobre la supuesta (NORTE) cuando la ficha no llega. `reglas-logotipos-sucursal-propia`.
- **Botón «Existencias» en la hoja de la prenda.** «Cuántas piezas hay en sucursal y cuántas hay en almacén… y cuándo
  llegan a tienda», como «Agregar productos» del NT (`spu_PedidoPartida_Sel`, `ProductosPedido.cs:184-195`). Abre una
  hoja aparte con la consulta al ERP en ese momento: por talla, piezas En tienda (sucursal de la sesión) y En almacén
  (ALM PT), y con el «+» de cada talla, las órdenes de producción con cantidad y fecha programada. Sin respuesta del
  ERP lo dice y ofrece reintentar; nunca cifra de relleno. La rejilla de tallas sigue sin conteos (2026-10-06
  intacta). `ExistenciasDeLaPrenda.tsx`, `lib/erp/existencias-de-la-prenda.ts`, `reglas-existencias-de-la-prenda`.

## 2026-12-14 (noche) · Seguridad: nada del ERP sin sesión

Diego, tras la auditoría que encontró la lista de clientes legible desde internet sin sesión: «ve atendiendo y
resolviendo todo lo que encuentres, desde fugas de información… hazla súper segura, sin comprometer datos, conexiones
ni la misma plataforma».

- **Ningún dato del ERP sale sin sesión iniciada.** La sesión firmada del bridge viaja en la cabecera
  `X-Unitam-Sesion` en toda llamada al ERP y a las funciones de servidor. La puerta `/api/puente/erp/*`, las funciones
  de servidor y el bridge rechazan con 401 lo que no la trae. Públicos, con límite de frecuencia: iniciar sesión,
  capacidades, salud, las imágenes que carga un `<img>` y lo que usa el celular del QR. Lo que no esté en la lista de
  públicos nace protegido.
- **El RFC completo sólo sale en la ficha del cliente, con sesión.** La lista de la búsqueda lo trae enmascarado.
- **Usuario y sucursal salen de la sesión, no del cuerpo de la petición.** Una sucursal que no es de la cuenta se
  rechaza.
- **Si el ERP no contesta, no se levanta con lista privilegiada ni con precio de copia** cuando el servidor tiene
  acceso directo al ERP.
- **El inicio de sesión no bloquea cuentas por fallos que llegan de internet**: tope por equipo, tope global y
  retardo creciente. Cerrar sesión revoca la firma en el bridge y limpia el borrador de la tablet *(lo del
  borrador lo sustituye la entrada del 2026-12-28 «el pedido a medias no se pierde»)*.
- **El pedido pendiente de envío caduca a las 72 h**, avisando desde 24 h antes y dejando constancia; la firma del
  cliente se borra del disco de la tablet cuando el ERP confirma.
- **Entradas con tope:** «Pegar lista» (200 000 caracteres, 2 000 textos, 300 por renglón; lo que pasa se avisa),
  imágenes de hasta 60 megapíxeles o 16 384 px por lado, cantidades de hasta 999 por renglón.
- **El instalador se detiene si el usuario de SQL es `sa`** (salvo `-PermitirSa`) y `ERP_BRIDGE_LEGADO_SIN_LLAVE` nace
  apagado.
- **Queda apagada, a propósito:** la exigencia de digitalización cobrada en todo logotipo nuevo
  (`ERP_PEDIDO_EXIGIR_DIGITALIZACION=1` la enciende); se prende cuando se pruebe con pedidos reales.
- Reglas: `reglas-puerta-del-puente-con-sesion`, `reglas-sesion-obligatoria`, `reglas-bridge-con-sesion`,
  `reglas-svg-seguro`, `reglas-dimensiones-de-cabecera`, `reglas-cabeceras-de-estaticos`, `reglas-pegar-lista`.

## 2026-12-15 · El aro del logotipo es el de la posición (Manual de Medidas del NT)

Diego, tras el reporte del ingeniero Matías («está fallando la escala de los logotipos… el aro que usan ciertas
posiciones dentro del estudio de bordado no son los correctos»): «que leas TODO el código de cómo funciona el MANUAL
DE MEDIDAS para que repliques el sistema y su funcionamiento… copies su lógica, sus reglas».

- **El aro del contorno que viaja al NT es SIEMPRE el de la posición**: tipo de prenda (SKU de 10) × clave completa
  (línea + sublínea + posición) × talla, leído de `pvuPosicionPrenda` + `pvuPosicionPrendaDetalle`. Con varias tallas
  en el renglón, o el mismo logotipo en varias posiciones, manda el aro MÁS CHICO. Nunca sale del tamaño del
  logotipo. Hombre y mujer son tipos de prenda distintos: por ahí cambia. No hay regla por tela.
  `conocimiento/negocio/manual-de-medidas.md`; `src/lib/erp/aro-del-nt.ts`, `aro-de-trabajo.ts`, `aro-del-pedido.ts`.
- **Aro y contorno sólo cambian juntos.** Cada aro tiene su escala (5.5 → 50 px/cm, 8.5 → 35, 11 → 32, 13 → 32,
  28 → 17): el contorno se arma o se reescala a la del aro de trabajo. Lo que el NT leería del contorno es igual a la
  medida declarada (± 0.1 cm).
- **La medida más grande que el estudio ofrece es la que cabe en el aro** con el contorno real del logotipo (en aro
  redondo, cada punto dentro del círculo), no sólo la caja: un cuadrado lleno llega a 6.0 cm en aro de 8.5, a 7.7 en
  aro de 11 y a 9.1 en aro de 13; un 2:1 lleno, a 11.6 × 5.8 en aro de 13. Vale para la medida por omisión, «la
  máxima», el menú de tamaño y la medida libre.
- **Lo que no cabe se ajusta en el BORRADOR, antes del resumen y de la firma**, y se avisa en la campana («Ajusté el
  logotipo de pecho izquierdo de 12 × 6 a 11.6 × 5.8 cm para caber en el aro de 13 cm»). El armado del pedido no
  cambia medidas: lo firmado es lo enviado. No se ajusta sola la medida escrita a mano (queda en rojo y bloquea:
  2026-11-24), ni la registrada en el ERP, ni la de un logotipo de otra sucursal.
- **Antes de enviar se comprueba el contorno**: si el NT lo mediría distinto de lo declarado, no cabe, o la posición
  trae un «aro» que no es del catálogo (88 filas del ERP con 7, 8, 9 o 0.1 cm: «avísale a Bordados»), no se envía.
- **Talla sin medida en el ERP: avisa, no bloquea** (`BLOQUEAR_TALLA_SIN_MEDIDA = false`), hasta que Diego decida. En
  posiciones de medida libre se exige la caja, no el círculo (`EXIGIR_ARO_EN_RECTANGULO_LIBRE = false`).
- **Las medidas se pusieron al día con el ERP** (192 filas nuevas en la copia principal; 1 846 nuevas y 217 corregidas
  en la de respaldo) y la calibración se extendió a las posiciones nuevas. Tres posiciones cambiaron de descripción en
  el ERP y sus puntos lo siguen (espalda baja de blusa `0803R8` y de camisa `0801UD`: de 10 a 5 cm de la bastilla;
  chamarra `08017K`: de lado izquierdo a derecho).
- **La previa del estudio de hilos se recolorea al elegir un hilo** (corrige la entrega del 14-dic: la ficha
  cambiaba y la imagen no).
- Reglas: `reglas-erp-aro-del-nt` (369 de 369 combinaciones del ERP), `reglas-aro-de-trabajo`,
  `reglas-medida-que-cabe-en-el-aro` (13 215 propuestas, 0 bloqueos); e2e `v116-aro-de-la-posicion`, `v112`.


## 2026-12-16 · La pantalla touch: teclado, catálogo en carrusel, gestos del estudio, «Recalibrar» y la hoja al 80 %

Diego recibió la pantalla touch donde se monta la plataforma y ordenó, el mismo día:

- **Teclado en pantalla** («un teclado digital siempre que le den click a un buscador o alguna sección que requiera
  escribir algo»). Sale al tocar un campo con el dedo en un equipo sin teclado propio (no en iPad ni Android); con
  mouse o teclado físico no sale. Se fuerza con `?teclado=siempre` (queda en `unitam:teclado` = `auto|siempre|nunca`).
  `src/components/teclado/`.
- **El catálogo es un carrusel** («una prenda única al centro y si arrastro hacia la izquierda se va cambiando la
  siguiente… rotativo»; «que se vean mucho más grandes y enfocadas las prendas y abajo, de manera más casual, la
  descripción»). Vista por omisión; la cuadrícula queda como vista alterna con su conmutador
  (`unitam:catalogo-vista` = `carrusel|cuadricula`). DIGITALIZACIÓN sigue primero (2026-11-04). Los avisos honestos de
  la tarjeta (foto pendiente, sin precio y su motivo, agotado) se conservan. `src/components/flujo/catalogo/`.
- **Lo del clic derecho se alcanza con el dedo, sin botones nuevos** («READAPTAR todo lo que hacíamos con click
  derecho»). En el estudio: TOCAR un logotipo o texto ya puesto abre su menú (quitar, posición exacta, tamaño y
  ajustes, cambiar posición, + texto, editar, reemplazar); MANTENER presionado (450 ms, anillo que se llena) abre las
  subposiciones de un punto verde o el menú de un bordado. Con mouse el clic derecho sigue igual. Con el dedo el doble
  toque sobre un bordado ya no acerca (el primer toque abre el menú); el pellizco sí. La ayuda del estudio dice
  «Ajusta la medida · toca el bordado para moverlo o quitarlo». `src/lib/touch/useMantenerPresionado.ts`.
- **«Recalibrar» por prenda en la hoja del pedido** («un botón en la chamarra para recalibrar específicamente esa
  prenda»). Se arrastra cada logotipo a su lugar sobre la foto; se guarda por modelo × vista × clave EN ESE EQUIPO
  (`unitam:calibracion-ajustes`) y lo usan todas las vistas previas de ese modelo. Sólo mueve la vista previa: no
  cambia la clave del ERP, la medida, el precio ni lo que viaja al NT, y no tira la firma. La prenda ajustada lo dice
  («Vista previa ajustada en este equipo»). No hay recálculo automático: el punto de fábrica ya sale de esa misma
  foto. `src/lib/calibracion/ajustes-en-vivo.ts`, `src/components/flujo/cierre/RecalibrarPrenda.tsx`.
- **La hoja del resumen del pedido se pinta al 80 %** en pantalla («se ve muy de cerca… como al 80 % de zoom en Chrome
  se ve bien»). Sustituye, en pantalla, el tamaño del 2026-10-19; impresa y en el documento va a su tamaño.

## 2026-12-21 · V12 · retroalimentación de sucursal (los 17 comentarios)

Diego dictó 17 comentarios de sucursal y ordenó construir la V12 encima de lo que corre en el servidor (etiqueta
`linea-base-servidor-21dic`, sitio `index-DCAg9Ffz.js` = `84659f89`). Lo que contradice algo de esta lista lo
SUSTITUYE por orden de ese día; cada punto dice qué sustituye. Decisiones marcadas «por omisión» están pendientes de
que Diego las confirme (pregunta enviada el 21-dic).

- **1 · Carrito centrado.** Panel al centro, nunca pegado a un borde, fondo atenuado, scroll por dentro; en PC
  conserva el resumen a la derecha (14-dic), en iPad va al pie. Cada talla es un renglón de cuatro columnas
  alineadas: Talla · − N pzas + · precio c/u · importe, en mono tabular; nunca tres números en un mismo botón. El
  importe por talla sale de `importeDeRenglon` (`calculo.ts`), sin IVA ni bordado; la celda sólo existe en el
  carrito. Sustituye «carrito pegado abajo» del 14-dic (las tarjetas compactas se quedan).
- **2 · Sin «Ver en talla».** La fila se quita del menú de tamaño (sustituye lo del 15-oct que la dejaba). El tope de
  las tarjetas es el de la talla más restrictiva; el grupo de otra talla se abre en «Personalizar por grupos».
- **3 · Envío sin pantalla de error.** Mientras el pedido viaja no se asoma la caja técnica del punto de venta ni el
  aviso de folio de prueba: del toque al folio se ve UNA pantalla de envío (el telón del reno sobre azul marino,
  «Estamos mandando tu pedido al punto de venta…»; a los 8 s «Sigue en camino, no cierres esta pantalla»). Con el
  folio real: «¡Felicidades! Tu pedido ya está en el punto de venta con el folio …», grande y en mono. Si falla:
  mensaje de mostrador, el pedido se conserva, «Reintentar» o «Corregir pedido». La caja sólo sale cuando hace falta
  una mano. PDF no regresa (28-oct sigue).
- **4 · Un solo buscador.** Toda lista donde se busca usa `src/lib/buscador/motor.ts` y `BuscadorDeLista`
  (`ElegirDeLista` para lo que antes era un `<select>`): sin mayúsculas ni acentos, por parte de palabra, nombre o
  clave, palabras en cualquier orden, un error de dedo por palabra de 4+ letras sólo si no aparece tal cual. Lo que
  coincide en nombre o clave va antes que lo que sólo coincide en la descripción. Las listas que replican al ERP
  (hilos) no toleran errores. Migradas: telas de muestra (cierre y alta), letra e hilo de los textos, sucursal del
  inicio de sesión (con más de 8), logotipos. Régimen y uso CFDI siguen en chips (por omisión).
- **5 · Vista previa del logotipo.** Tocar un logotipo (resultados, recientes, los que ha usado) abre su vista
  previa; sólo «Utilizar este logotipo» lo elige y sigue el aviso de recodificación de siempre. «Enseñar al cliente»
  muestra imagen y nombre, nada interno. Sólo se enseña lo que trae el ERP; el cliente dueño sigue sin enseñarse.
- **6 · Agregar en el resumen.** «Agregar» abre el buscador con Prendas y Digitalización; la prenda usa la misma
  ficha del catálogo (existencias, lista, precio vivo); la franja dice qué cambió, con «Deshacer». Una digitalización
  agregada desde el resumen va con las prendas de ese pedido (servicio del pedido, como hoy).
- **7 · Varias digitalizaciones en una ventana**, la misma desde el catálogo y el resumen: un renglón por logotipo
  (nombre primero), una llamada y un código por logotipo; si una falla las demás entran.
- **8 · Combinaciones de hilo.** Un logotipo puede llevar varias combinaciones en el pedido; el hilo elegido vale
  para las piezas de la MISMA combinación (sustituye «para todo el pedido» del 9-dic). Cada combinación viaja al NT
  como su propia clave (alta por combinación si es nuevo, recodificación si ya tiene clave), sin costo (por omisión,
  G-4). Tope vigente: 12 renglones talla × combinación por prenda.
- **9 · Tamaño clasificado solo.** Al escribir alto y ancho se enseña la clase con el nombre del ERP y su clave de
  catálogo («Chico · LG001A»; sin clave, «clave pendiente»). Una línea pasiva dice en qué tallas de la partida cabe.
  El documento del pedido dice el mismo tamaño y clave que el estudio y el NT.
- **10 · Firma de varios trazos.** Levantar el dedo no termina la firma: «Listo» la da por buena. «Deshacer último
  trazo» y «Borrar firma» cuantas veces sea; borrar sólo pregunta si ya se había dado por buena. Un solo dedo traza;
  palma y segundo dedo no firman; girar no borra. Nunca queda firma sin evidencia. «Listo» es parte del tap «firmar».
- **11 · Buscador de logotipos en el catálogo** (dentro del catálogo; el header no cambia). «Editar / Recodificar»
  sólo avisa hasta que Sistemas instale la escritura sin pedido.
- **12 · Digitalización = solicitud de logotipo.** Una digitalización sola ya no es pedido (sustituye «pedido de
  sólo digitalizaciones válido» del 4-nov): se rechaza en servidor, cierre y bridge y se manda como solicitud
  (`Usp_InsSolicitudLogoPv`, `POST /erp/solicitud-logotipo`), que regresa el código. Sin el SP instalado queda
  pendiente en la tablet; nunca se simula código. Cobro: por omisión, sin cobro y anotada «pendiente de cobro».
- **13 · Listas de precios.** La única restricción es que la lista esté habilitada para el cliente y que exista el
  precio; cualquier combinación entre prendas, bordado y servicios vale (sustituye lo del 14-oct y 14-dic en lo que
  restringía). Quien dice si está habilitada es el ERP vivo: el servidor pregunta al bridge con la sesión de la
  tablet; si nadie contesta, la copia no bloquea por cliente y el bridge juzga en vivo antes de escribir. Los
  candados por sucursal (OUTLET, PLATINO, FL DISTRIBUIDOR) se quedan (por omisión). Los importes no cambian.
- **14 · Cliente nuevo: nombre al final.** Arranca directo al catálogo; antes del resumen, una pantalla «¿A nombre
  de quién?» (nombre, WhatsApp o correo, CP opcional, mostrador por omisión) con búsqueda de duplicados y «Usar a …».
  La clave la resuelve el bridge contra el ERP; sin datos del alta no se levanta y nunca viaja un pedido de cliente
  no registrado sin su alta.
- **15 · Espalda del pescador.** Corregidas las claves mal leídas y el borde de la solapa; escala vertical propia de
  la espalda pescador con largo ESTIMADO (80 cm caballero, 76 cm dama) hasta que Diseño dé el real. Sólo se movió la
  espalda de pescador (128 de 47 253 puntos).
- **16 · Lo capturado no se pierde.** Barra «Subir · Recortar · Hilos · Bordado · Listo»; «Continuar» guarda antes
  de avanzar; «Guardar cambios» con su estado en recorte, hilos, bordado y arreglo; recargar retoma donde iba y lo
  decidido del arte llega al resumen, al PDF y al NT. Al salir del estudio: sin nada a medias, la pregunta de siempre
  (23-oct); con recorte o medida sin confirmar, «Guardar / Descartar / Seguir aquí». Cambiar de prenda sigue
  reiniciando su asignación (28-oct). La firma sigue sin guardarse.
- **17 · Personalizar pieza.** Se personalizan N piezas de una talla (corte de manga, color, talla, modelo,
  bordado) sin entidad «pieza»: lo cambiado se separa en su línea y se junta solo al igualarse. Corte de manga por
  grupo, sin costo. Al NT cada grupo viaja en su `num_part` y el renglón «MANGA CORTA» dice partida, piezas y talla
  mientras el NT no tenga campo por partida.

## 2026-12-21 · V12 · tanda 2 de sucursal (comentarios 18–26)

Segunda tanda dictada por Diego el mismo día. Lo que contradiga lo de la tanda 1 lo SUSTITUYE («gana esta tanda»).
Reglas nuevas: **C44** sólo «Continuar» avanza; **C45** Ancho × Largo siempre; **C46** la medida escrita se queda;
**C47** una posición, un bordado (nada se encima, en pantalla y en servidor).

- **16 (cambia por la tanda) · «Guardar» y «Continuar» son botones distintos.** «Guardar cambios» se queda en el
  paso; sólo «Continuar» avanza. La barra queda Subir · Tu logo · Hilos · Bordado · Listo (sustituye «Continuar
  guarda antes de avanzar» y la barra con «Recortar» de la tanda 1). La barra cuenta el logotipo nuevo desde que se
  sube, aunque todavía no tenga posición.
- **18 · Una posición, un bordado.** Dos logotipos no se enciman: el estudio, RENO y «Comprar otra vez» ya no
  sobrescriben en silencio, y el servidor y el bridge rechazan un pedido con dos bordados en la misma posición de la
  misma partida. El mismo modelo en dos partidas del carrito con bordados distintos viaja en `num_part` distintos
  (antes compartían partida y el kit del NT ponía los dos logotipos en todas las piezas).
- **19 · Sólo «Continuar» avanza.** Nada avanza solo: ni el lote de logotipos ni el alta. Excepción vigente por
  omisión (pendiente de confirmar, I-6): «Al carrito» sigue cerrando la ficha.
- **20 · Quitar un bordado desde el resumen**, también de los grupos de piezas separados.
- **21 · Ancho × Largo siempre**, en ese orden y con un decimal, en todo el camino (estudio, menú, resumen, PDF). La
  medida escrita no se baja en silencio: si no cabe se avisa con opciones (sustituye que el estudio y el ajuste al
  bastidor la bajaran solos).
- **22 · Paso «Tu logo».** Tras el recorte automático: el logotipo en grande, «Recortar» sobre el original, «Nombre
  del logotipo» obligatorio, Ancho × Largo con candado de proporción y la clase con su clave. «Guardar cambios» se
  queda, «Continuar» abre los hilos; sin nombre no avanza y dice qué falta. El cierre ya no vuelve a pedir el nombre.
  Nombre del paso «Tu logo» tal como lo dictó Diego (excepción en la regla de vocabulario; pendiente de confirmar).
- **23 · Estudio de hilos fácil y animado**, un solo dueño con el 8.
- **24 · Cliente nuevo: el teléfono no salta solo al nombre** (C44).
- **25 · Prendas sin fondo en el carrusel.** Se autoriza el recorte automático de fondo SÓLO con las reglas de la
  tanda (sustituye la prohibición del v25 en ese punto): modelo IS-Net (Apache-2.0) local, revisión automática y
  ninguna foto entra al carrusel sin aprobación de Diego en la galería de revisión.
- **26 · «Quitar posición» no cambia de pestaña.**

## 2026-12-28 · Distribuidor por sus compras de 6 meses (comentario 15)

- **Orden de Diego:** «Sigue sin dejar que se levante un pedido que tenga lista de precio de DISTRIBUIDOR… debe de
  dejarme levantar el pedido si ese cliente SÍ es distribuidor, con base en sus compras de los últimos 6 meses.»
- **Causa raíz (medida en el ERP vivo):** `fncClasifCli` no suma compras cuando el RFC es el genérico
  XAXX010101000; devuelve la prioridad tal cual. Clientes reales con más de $50,000 propios en 6 meses (p. ej. un
  instituto tecnológico con $52,083) salían con prioridad 0: la hoja «Ventas acumuladas» decía «ya alcanza
  DISTRIBUIDOR» y pantalla, servidor y bridge rechazaban la lista. `Usp_InsPedidoPv` no tiene candado de lista.
- **Regla:** además de `fncClasifCli`, cuentan las compras PROPIAS de esa clave en 6 meses (la misma fórmula del ERP:
  notas de crédito restan, sin facturas G ni I) más el subtotal del pedido: ≥ $50,000 → DISTRIBUIDOR (20), ≥ $35,000
  → MAYOREO (19). Sólo sube; nunca baja lo que diga el ERP. Se aplica igual en las tres capas (selector de listas,
  servidor al levantar —ya con el subtotal del pedido— y bridge al escribir). El candado de RFC autorizado de Torreón
  sigue. `prioridadPorCompras`, `bridge/consultas-clientes.ts`.
- **Las cuentas genéricas de mostrador no suben** («CLIENTE MOSTRADOR …», claves `1-…`, «CLIENTE GENÉRICO», «SIN
  RFC», «CLIENTES NUEVOS», «A QUIEN CORRESPONDA», nombre igual a la clave): juntan a cientos de clientes de paso
  (1-EJE: 3 028 ventas, $2 M). `esCuentaDeMostrador`. Eval `reglas-distribuidor-por-compras`.
- Necesita el bridge nuevo en el servidor de la sucursal para valer allá (el servidor actual juzga como antes).

## 2026-12-28 · V13 · comentario 4: cada letra del ERP con su tipografía, la cursiva de verdad cursiva

Diego: «Revisa las tipografías y que sí se esté aplicando el cambio de cada una, ya que la tipografía que muestra
como cursiva no cambia con respecto a las demás; haz que se vea más cursiva la letra, realmente como la usan en el
ERP.»

- Cada estilo de `pvcatletras` (Normal, Cursiva, Script6, Especial, Sager, Sm Cooper, Western) se previsualiza con su
  propia fuente servida desde `public/fuentes-bordado/` (OFL-1.1, sin CDN), nunca con una genérica del sistema
  (`cursive` era Comic Sans MS en Windows). La Cursiva es una script ligada e inclinada (Norican); Script6, una
  script formal distinta (Great Vibes). Son sustitutas declaradas: «tipografía aproximada», no la de la máquina.
  Especial y Sager quedan con forma «sin confirmar» hasta tener una muestra bordada. Catálogo en
  `src/lib/fuentes-de-bordado.ts`; regla `evals/datos/reglas-fuentes-de-bordado.ts`.

## 2026-12-28 · Fotos provisionales marcadas para los modelos sin foto

Diego: «Busca en el ERP las fotos de los productos que nos faltan… ponlas de manera PROVISIONAL en nuestra
plataforma para que no se queden vacíos los productos sin foto, porque eso no deja que las compañeras sigan
usándolos (no saben dónde están poniendo el bordado).»

- **Sustituye «sin foto = campo vacío»** (2026-11-06, `ESCONDER_SIN_FOTO = false` y «Foto pendiente»): un modelo
  sin foto real enseña una imagen PROVISIONAL, siempre marcada «Foto de referencia» en la tarjeta, el carrusel y
  el estudio (`MarcaFotoReferencia.tsx`) y con su procedencia en datos (`src/lib/fotos-provisionales.ts`).
- **Orden:** (1) `modelo-hermano:<sku>`, otro color del mismo modelo padre (mismo corte; sus medidas de foto
  valen, `modeloDeLaImagen`); (2) `erp-referencia`, la foto/dibujo que el NT enseña para ese tipo de prenda
  (`GruposSolicitud\{Id_Clase}\{vista}.jpg`, tipo por `skusPadre`); (3) `modelo-mismo-tipo:<sku>`.
- La foto real manda siempre: una tanda que la traiga la saca de la lista al volver a correr
  `npx tsx scripts/fotos-provisionales.ts`. Nunca `fotos:generar`.
- Quedan vacíos («Foto pendiente») los que el ERP no liga a ningún tipo de prenda con dibujo: 7 de calzado,
  `GOCSFL0A2815U` y `PAHS000D0602D`.

## 2026-12-28 · V13 · comentario 3: «Super Fast de hoy» (cupo diario nacional)

Diego: «Integra un botón con la función de REVISIÓN DE CUÁNTOS PEDIDOS SUPER FAST quedan por día: por día hay
cierta cantidad de Super Fast para todas las sucursales a nivel nacional, y se debe verificar antes de poder
mandar el pedido que aún queden Super Fast disponibles. Mete ese botón en el catálogo y en la hoja final del
resumen del pedido.»

- **Botón «Super Fast de hoy»** en el catálogo (junto a «Buscador de logotipos») y en la hoja final del pedido
  (junto a la casilla Super Fast). Al tocarlo pregunta al ERP y abre una ventanita con: quedan hoy, límite del
  día, usadas hoy, pedidos Super Fast de hoy y la hora de la consulta (la del servidor SQL).
- **El cupo es el del ERP, en PIEZAS con bordado y nacional**: `pvTopeSF` (Fecha, Tipo B/I, Tope, Acumulado) de
  hoy; los pedidos del día de `pvTopeSFDet`. Desde las 16:00 lo de hoy es 0, como el rayito del NT. Sin fila de
  hoy en `pvTopeSF` se dice «Límite diario sin dato en el ERP» y no se supone ningún número.
- **Sin cupo no se levanta**: si el pedido lleva Super Fast y quedan 0 (o el pedido no cabe en lo que queda),
  «Levantar el pedido» se apaga y dice por qué y qué hacer (quitar el Super Fast).
- **Si la consulta falla, avisa y NO bloquea** (criterio del agente, a confirmar por Diego): el ERP lo vuelve a
  revisar al facturar (`spValidaSF`) y, si ya no cabe, lo recorre al siguiente día con lugar.

## 2026-12-28 · V13 · comentario 8: existencias a nivel nacional

- **La hoja «Existencias» es una ventana con dos pestañas: «En mi sucursal» y «A nivel nacional».** «Existencias:
  reestructura esa parte, una ventana mucho más completa, una tablita súper bonita y bien estructurada para ver a
  nivel nacional dónde está la prenda que busca… "estas son las sucursales con disponibilidad de esa prenda"».
  «En mi sucursal» es la tabla del 2026-12-14, intacta. «A nivel nacional»: contador «N sucursales con
  disponibilidad», filtro rápido por talla (Todas · cada talla), y una fila por sucursal con Sucursal · Ciudad ·
  Teléfono · existencia por talla (o la de la talla filtrada) · Total; la sucursal propia arriba marcada «Tu
  sucursal», luego de más a menos piezas. Todo del ERP: `Spu_ExistenciaxSuc` (`/existencias/:sku13`),
  `pvcatsucursal.telefono1/2` (`/sucursales/contacto`) y `pvcatsucursal.ciudadyedo` (ruta nueva
  `/sucursales/ubicacion`; sin ella la columna dice «Sin dato del ERP»). Se abre desde el botón «Existencias» de la
  hoja de la prenda. `ExistenciasNacionales.tsx`, `lib/erp/existencias-nacionales.ts`,
  `server/erp/existencias-nacionales.ts`, `reglas-existencias-nacionales`.
- **«Solicitar traspaso» por fila: visible, «Próximamente», sin integrar.** «Con un botón "SOLICITAR TRASPASO" que
  abriría una ventanita para levantar la solicitud… y a ESA sucursal le llegaría una alarma que no se quita… ESO de
  la comunicación entre tiendas y la solicitud de traspaso AÚN NO se integra, sólo dejarlo indicado para el futuro».
  Al tocarlo explica lo que hará, con el texto del aviso «Hola XXXX, la sucursal XXX está solicitando un traspaso,
  favor de revisar la solicitud en el ERP». No envía nada ni crea alarmas (`TRASPASO_INTEGRADO = false`). Diseño:
  `docs/futuro/traspasos-entre-sucursales.md`.

## 2026-12-28 · V13 · El pedido a medias no se pierde (comentario 9)

- Diego: «Si se llega a ir el internet, se apaga la computadora o algo pasa, el pedido NO SE GUARDA; debería irse
  guardando todo de manera automática para que no se pierda.»
- **Cerrar sesión, la sesión vencida, perder internet o apagar la computadora NO borran el pedido a medias.** Sustituye
  «Cerrar sesión… limpia el borrador de la tablet» (2026-12-14) y vuelve a lo del 2026-12-07 («Cerrar sesión no
  borra el pedido a medias»). Sólo lo borran: levantarlo con su copia escrita, descartarlo a sabiendas («Empezar
  otro» con su confirmación) o la caducidad (`src/lib/retomar-borrador.ts`, `borraElBorrador`).
- **El borrador dura 72 h** (antes 8 h): sobrevive a una noche con la computadora apagada y a un fin de semana.
- **Al abrir en otra pestaña se ofrece:** «Tienes un pedido sin terminar de <cliente>, hace N min» con «Retomar» y
  «Empezar otro». La firma no se restaura (hay que volver a firmar, como desde el 2026-10).
- **Indicador discreto en el pie:** «Guardado ✓ hace X s»; sin internet, «Sin conexión: se guarda en este equipo»;
  «No se pudo guardar en este equipo» si falla.
- Si localStorage está lleno, el borrador suelta las copias del ERP (`unitam:erp:*`) antes de rendirse; si la copia
  del pedido levantado no cabe, el borrador vuelve al disco.

- **2026-12-28 · Búsqueda de cliente: dónde se registró y sus datos para reconocerlo.** «Búsqueda de
  cliente: quiero que se agregue dónde fue registrado el cliente, el nombre de la sucursal; también,
  al encontrar al cliente, que jale más información: información fiscal tipo código postal,
  direcciones registradas, etc., para que las compañeras en sucursal puedan ver si ese sí es su
  cliente o no, antes de armar el pedido.» Cada resultado de «¿A nombre de quién?» lleva el chip
  «Registrado en <sucursal>» (`RM00101.SALSTERR`, la sucursal que `spu_GuardaCliente` graba al dar
  de alta y que la edición no cambia; nombre de `pvcatsucursal.sucursal`). Al tocarlo, la tarjeta
  del cliente agrega, bajo correo y teléfono, «Registrado en · desde <fecha del alta>», RFC (sólo del
  cliente elegido; la búsqueda sigue sin indexarlo), C.P. fiscal (`RM00101.ZIP`), régimen fiscal
  (`pvcatclientes.regimen`, con su nombre del catálogo SAT) y las direcciones registradas
  (`RM00102`, PRINCIPAL primero; las demás tras «Ver …»). Lo que el ERP no trae dice «Sin dato en el
  ERP»; si la ficha no se pudo leer, «No pude consultarlo en el ERP». **Sustituye el «nombre, correo
  y teléfono, SOLO ESO» de la tarjeta (2026-11-06 y 2026-11-23).** `Paso1Cliente.tsx`,
  `cliente-tela.css`, `src/lib/erp/reconocer-cliente.ts`, `bridge/clientes-rapido.ts`.

## 2026-12-28 · V13 · comentario 13: «Calibrar» con la foto del modelo

- **Diego:** «Agrega un botón para recalibrar textos y logos para la prenda que estamos editando; "calibrar" debe ser
  una skill que la plataforma tenga, para hacer un análisis de la foto individual del modelo que están trabajando y
  asignar CORRECTAMENTE las posiciones del texto y logos con respecto a ESA foto, para que sea aún más precisa la
  previsualización.»
- **Cambio:** botón «Calibrar» en el estudio de bordado, bajo las vistas, para la prenda y la vista que se ven
  (`CalibrarConFoto.tsx`). Analiza en el navegador la foto de esa vista (silueta por canal alfa / fondo casi blanco →
  eje, cuello, hombros, axilas, mangas; `calibracion/calibrar-con-foto.ts`) y reubica cada logotipo/texto puesto ahí:
  pecho a media distancia entre el eje y el costado y 18 cm bajo el hombro alto (cm con el torso de ESA foto), manga
  9 cm bajo la costura del hombro sobre su eje, puño 5 cm antes del borde, espalda y nuca al eje real, cuello
  simétrico al eje; lo demás sólo se alinea al eje y se mete a la tela. Enseña antes (○) y después (●) sobre la foto
  con «Aplicar» / «Ajustar a mano» (el arrastre de «Recalibrar» del 2026-12-16) / «Deshacer». Lo aplicado se guarda
  como el ajuste por modelo × vista × clave de siempre (`unitam:calibracion-ajustes`). Sólo mueve el dibujo: clave,
  medida, precio y lo que viaja al NT no cambian. Sin torso legible (manga larga pegada que tapa la axila) no se
  inventa: pecho y manga sólo se alinean al eje. Las distancias en cm son supuesto declarado (el ERP no trae la
  distancia al cuello). «Recalibrar» de la hoja del pedido sigue igual.

- **2026-12-28 · «Personalizar piezas» sustituye a «Personalizar por grupos» en la barra del estudio** (comentarios
  5, 6, 11 y «quita "PERSONALIZAR POR GRUPOS"… que esté escondido todo en un solo menú que se active con un botón»).
  La barra del estudio ya no enseña «Prenda: … / Lleva: Personalización N» ni «Personalizar por grupos»: un solo
  botón «Personalizar piezas» abre una hoja con (a) la prenda y su personalización, (b) los grupos por talla (lo que
  hacían, sigue igual) y (c) la TABLA DE PIEZAS: una fila por pieza con su talla, su logotipo (entre los del pedido)
  y sus 3 renglones (el NT guarda 3: nombre, depto, texto3), Tab/Enter, pegar desde Excel o WhatsApp que se reparte
  fila por fila, «Igual para todas», «Rellenar hacia abajo» y el agrupado de filas idénticas. Al aplicar viaja la
  estructura de siempre: `nombresPorPieza` por grupo y un grupo de piezas por logotipo distinto en cada talla
  (`lib/personalizacion/tabla-de-piezas.ts`). Las entradas del 2026-12-09 sobre grupos siguen vigentes en lo que
  hacen; esta cambia DÓNDE viven. Los montos no se tocan.

## 2026-12-28 · Lupa apagada, mover siempre pregunta, hoja final más grande (comentarios 7, 10 y 14)

- **7 · La lupa nace apagada.** «Quita la lupa del estudio de bordado por default, solo deja una opción para
  activarla.» Sólo se enciende si alguien la encendió en ese equipo; se enciende con el botón «Lupa» bajo las vistas
  (en touch no hay clic derecho) y sigue también en el clic derecho. Sustituye «por omisión, encendida» (24-nov).
  `LupaQueSigue.tsx` (`BotonDeLupa`), e2e `v79`.
- **10 · Mover siempre pregunta la posición exacta.** «SIEMPRE que se mueva un texto, bordado, logo o lo que sea, a
  otra posición, preguntar exactamente qué posición.» Un bordado o texto YA PUESTO que se arrastra a otra zona abre
  el menú de posiciones de esa zona aunque haya una sola libre o se suelte sobre un punto exacto (antes caía solo en
  la principal). Un logotipo nuevo desde la bandeja sigue como antes. Así, pasar un texto de pecho derecho superior
  a pecho izquierdo inferior es un arrastre y un toque. `Editor.tsx` (`preguntarAlSoltar`, `colocarTextoEnZona`).
- **14 · La hoja del resumen, más grande.** «La letra se ve muy chiquita, hazle zoom un 10-15 %.» En pantalla pasa
  del 80 % al 90 % (+12.5 %); impresa y en el documento sigue a su tamaño. Ajusta la entrada del 2026-12-16.
  `hoja-del-pedido.css`.

## 2026-12-28 · Cliente nuevo: una sola clave de punta a punta (comentario 12)

- **Orden de Diego:** «No deja levantar pedidos por el camino de CLIENTE NUEVO… analiza a profundidad qué falla,
  soluciónalo, entiéndelo y diseña una solución definitiva.»
- **Causas encontradas:** (1) el servidor de IIS sigue en V11.x: ahí el pedido de cliente nuevo salía sin alta y quedaba
  colgado de una clave inexistente (18-dic, LORENASALAZAR-N: pedido 14:52, cliente dado de alta a mano 14:54); ningún
  pedido de la plataforma ha salido con un alta suya. (2) En V12, dos verdades para la clave: el candado del cierre la
  sacaba del nombre y la solicitud y el JSON copiaban `clienteClave`, que sólo escribe «¿A nombre de quién?» mientras
  está en pantalla; cuando se la salta (datos ya completos: borrador retomado, nombre capturado al inicio) se cobraba y
  firmaba y el envío salía con `cve_cte` vacío y el alta «sin clave». (3) Tras un pedido rechazado y un reinicio del
  bridge, «Corregir pedido» chocaba con «RFC ya registrado» con el cliente que el propio bridge había dado de alta.
- **Solución:** `claveDelEncabezado` (`src/lib/clave-cliente.ts`) es la única fuente: candado, solicitud y alta de
  logotipos usan la misma clave (la propia o la base del nombre; el sufijo lo pone el bridge). El bridge guarda en su
  bitácora la huella «mismo cliente» y reconoce como suyo un RFC registrado con la clave base o base-N (se reutiliza,
  sin otro EXEC); cualquier otra clave con ese RFC sigue rechazándose.
- **Protección:** `reglas-cliente-nuevo-de-punta-a-punta` recorre tablet → servidor → bridge (revisión y envío con alta)
  para mostrador y para factura, con clave ocupada, reintento y bridge reiniciado. Para valer en sucursal hace falta
  instalar el paquete nuevo (sitio + bridge) en el servidor de IIS.

## 2026-12-30 · Cliente nuevo: «haga lo que haga, no sirve»

- **Orden de Diego:** identificar por qué falla la venta a cliente nuevo, solucionarlo y blindarlo para que no vuelva a
  pasar.
- **Causas, tres y encadenadas:** (1) «Pagar ahora» no avanzaba porque faltaba el nombre, y el nombre se pide en la
  pantalla siguiente: el candado del 14-oct siguió puesto cuando el nombre pasó al final (21-dic). Reproducido en Vercel
  y en el servidor de IIS. (2) El alta no puede salir: `spu_GuardaCliente` escribe en `SEGURIDAD..pvClienteSAT` y el
  usuario del bridge no puede abrir esa base. Lo arregla Sistemas (`docs/erp/PERMISO-ALTA-DE-CLIENTES.sql`). (3) Nada lo
  decía a tiempo: la salud del bridge contestaba que sí podía, la revisión previa no miraba el alta, y por el puente ni
  siquiera se hacía.
- **Regla:** el nombre de un cliente nuevo NO frena de las prendas al cierre (`frenaAntesDelCierre`); quien atiende, las
  prendas y los datos de un registrado sí. Sin nombre y contacto no se levanta nada, igual que antes.
- **Regla:** si el ERP no puede dar de alta, se dice ANTES de cobrar, con la salida (alta en el escritorio y buscarlo en
  «Ya es cliente») y el permiso exacto que falta. Vale por ruta directa y por el puente.
- **Protección:** `bridge/requisitos-del-alta.ts` es la lista única de permisos y la usan la salud, la revisión y el
  comprobador del instalador; `reglas-requisitos-del-alta` la coteja contra el texto vivo del SP;
  `reglas-cliente-nuevo-al-final` fija el paso; `e2e/v123` recorre el camino entero en pantalla y va en cada entrega.
- **Texto bordado a ALM PT:** aprobado el 30-dic e integrado el mismo día con «Tienda o almacén» (abajo).

## 2026-12-30 · Tienda o almacén: lo decide quien levanta

Orden de Diego: «que puedan decidir cuántas de esas prendas de CADA modelo se va a tomar de tienda y cuántas de almacén,
el usuario debe de especificar y en el resumen del pedido estaría bien que se pudiera integrar también». Contesta REV-1.

- **Fuera «Actualizar precios»** de la ficha. **«Existencias» es un enlace chico**, en la caja del precio (sustituye el botón
  grande del 15-dic; el dedo conserva su área).
- **La rejilla de tallas tiene dos caras:** «¿Qué tallas y cuántas?» y «¿De dónde salen?». Si hay algo que decidir, el primer
  toque en «Agregar al pedido» enseña la segunda y el siguiente confirma. Se mueve la cifra de tienda; almacén es el resto.
  Atajos: «Máximo de tienda», «Todo de almacén», «Cambiar tallas». Con 9 tallas cabe sin desplazar a 1536×730.
- **La propuesta** es la de siempre: de tienda lo que alcance. Si la tienda no tiene, si el pedido lleva cinta o si el ERP no
  contesta, no se pregunta: va a almacén y el pie de la ficha dice por qué.
- «¿Qué tallas y cuántas?» sigue sin conteos (6-oct); «hay N» sólo sale en «¿De dónde salen?», donde hace falta para decidir.
- **En el resumen:** columnas «De tienda» y «De almacén», editables, con sus totales.
- **Regla del ERP:** nunca más de tienda que lo que hay; con logotipo, **texto bordado** o cinta, todo sale de ALM PT.
- «Personalizar logotipo» no pregunta: lo bordado sale de almacén. Si al final la prenda va lisa, se decide en el resumen.
- Vive en `src/lib/surtido.ts`; `RenglonTalla.deTienda` viaja en la solicitud y llega a `cant_tienda` / `cant_almpt`. No cambia
  ningún monto. Pruebas: `reglas-surtido-tienda-almacen` y `e2e/v140`.
