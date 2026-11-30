# Inventario de restricciones, tips y alarmas (v45, 2026-11-30)

Pedido de Diego: «cuando el sistema identifique una restricción, QUE ME DÉ EL TIP PARA RESOLVERLO, QUE ME
DIGA QUÉ ESTÁ PASANDO y que me deje dar click en la alarma para que me mande hacia el lugar específico donde
se arregla».

**Modelo único:** `src/lib/alarmas/modelo.ts` (`AlarmaDelPedido`: id, severidad bloquea/importante/aviso,
queEstaPasando, tip, destino {pantalla, partidaId, sku, clave, seccion, control}, origen {regla, cita}).
**Adaptadores:** `src/lib/alarmas/adaptadores.ts` (catálogo de la campana, «Falta en …» del cierre, zona de
avisos del estudio, restricciones aplicadas). **Navegación:** `src/lib/alarmas/ir.ts` (`irAAlarma` → la ruta
abre la pantalla con los caminos de siempre; `resaltarControl` espera el control, lo trae a la vista, lo
enfoca y lo resalta 2.4 s con `--ring`, entrada única de 240 ms). **Tarjeta:** `TarjetaDeAlarma.tsx`
(qué pasa + tip + «Ir a arreglarlo» ≥ 44 px).

Columnas: **Q** = dice qué pasa · **T** = da tip (verbo + objeto) · **L** = lleva al lugar (control exacto).
«antes → ahora». «paso» = llevaba sólo al bloque/paso general, no al control. e2e = probado en vivo en
`e2e/v45-alarmas.spec.ts`.

## A. Checklist del cierre (`revisarCierre`, también en la campana como `cierre.<id>`)

| # | id | Nace en | Q | T | L | Lugar exacto (ahora) | e2e |
|---|----|---------|---|---|---|----------------------|-----|
| 1 | cliente | cierre.ts:152 | sí | no → sí | paso → sí | Armar · Cliente · `cliente-nombre` | sí |
| 2 | agente | cierre.ts:171 | sí | no → sí | paso → sí | Pie (cualquier pantalla) · `pie-quien-atiende` | no (agente fijo) |
| 3 | telas | cierre.ts:185 | sí | parcial → sí | no → sí | Cierre · `telas-de-muestra` | no (pide logo nuevo) |
| 4 | prendas (vacío) | cierre.ts:195 | sí | no → sí | paso → sí | Armar · Prendas · `buscador-de-prendas` | sí |
| 5 | existencia (bloquea/avisa) | cierre.ts:214 | sí | no → sí | paso → sí* | Carrito · `carrito-partida` | no (ERP) |
| 6 | digitalizacion | cierre.ts:235 | sí | no → sí | no → sí | Cierre · `partida-digitalizaciones` | no |
| 7 | sin-posicion-{partida}-{clave} | cierre.ts:251 | sí | parcial → sí | paso → sí | Estudio de ESA prenda en ESA clave · `subpasos-del-estudio` | sí |
| 8 | fuera-del-bastidor-{partida}-{clave} | cierre.ts:265 | sí | no → sí | sí (posición) → sí | Estudio · prenda · posición · `panel-del-tamano` | no (ERP medidas) |
| 9 | entrega | cierre.ts:276 | sí | parcial → sí | no → sí | Cierre · `revisar-entrega` | no |
| 10 | domicilio | cierre.ts:292 | sí | no → sí | no → sí | Cierre · `revisar-entrega` | no |
| 11 | limites-logo (no acepta / 3D) | cierre.ts:309 | sí | parcial → sí | paso → paso | Estudio · `subpasos-del-estudio` (sin prenda) | no |
| 12 | precio (regalado / logo sin cotizar) | cierre.ts:336 | sí | no → sí | no → sí* | Carrito · línea sin precio · `carrito-partida` / Estudio | no |
| 13 | firma | cierre.ts:350 | sí | no → sí | sí (estudio) → sí | Cierre · Firma · `consentimiento-casilla` | sí |
| 14 | cobro | cierre.ts:365 | sí | no → sí | no → sí | Cierre · `levantar-el-pedido` | no |

## B. «Falta en …» del cierre (`bloqueosConPaso`, apaga «Levantar el pedido»)

Antes: cada motivo era tocable, pero los del paso «pedido»/«cobro» no hacían nada estando en el cierre
(`destinoDeAlarma` → `cierre`, la ruta los ignoraba). Ahora cada motivo es una `TarjetaDeAlarma`
(`alarma-del-cierre`) con tip y lugar, por `alarmaDeBloqueo` → `puntoDelBloqueo` → la misma tabla de A.

| # | Motivo | Nace en | Q | T | L antes → ahora |
|---|--------|---------|---|---|-----------------|
| 15 | sin agente | cierre.ts:498 | sí | no → sí | paso → `pie-quien-atiende` |
| 16 | pedido vacío | cierre.ts:501 | sí | no → sí | nada → `buscador-de-prendas` |
| 17 | digitalización suelta incompleta | cierre.ts:502 | sí | no → sí | nada → `hoja-del-pedido` |
| 18 | falta la firma | cierre.ts:507 | sí | no → sí | nada → `consentimiento-casilla` (e2e) |
| 19 | falta la evidencia de la firma | cierre.ts:512 | sí | parcial → sí | nada → `consentimiento-casilla` |
| 20 | falta línea de digitalización | cierre.ts:527 | sí | no → sí | nada → `partida-digitalizaciones` |
| 21 | logotipo sin posición | cierre.ts:530 | sí | parcial → sí | nada → estudio/clave |
| 22 | medida fuera del bastidor | cierre.ts:534 | sí | no → sí | estudio/clave → estudio/clave + control |
| 23 | tela de muestra | cierre.ts:540 | sí | parcial → sí | nada → `telas-de-muestra` |
| 24 | piezas sin existencia / sólo cotización | cierre.ts:545,549 | sí | no → sí | nada → carrito |
| 25 | envío a domicilio incompleto | cierre.ts:554 | sí | no → sí | nada → `revisar-entrega` |
| 26 | prenda no acepta bordado / 3D mínimo | cierre.ts:558,560 | sí | no → sí | nada → estudio |
| 27 | logo sin cotizar / piezas sin precio | cierre.ts:565,567 | sí | no → sí | nada → carrito |
| 28 | corte / lista / talla / sin piezas (línea) | cierre.ts:581-592 | sí | no → sí | nada → carrito |
| 29 | cobro: forma / apartado 0 / excede | cierre.ts:613-631 | sí | no → sí | nada → `levantar-el-pedido` |

## C. Línea y catálogo (`reglas/catalogo.ts`, campana)

| # | id | Nace en | Q | T | L antes → ahora |
|---|----|---------|---|---|-----------------|
| 30 | linea.{partida}.{sin-piezas·corte·talla·existencia·precio·lista} | catalogo.ts:141 (`problemasDeLaPartida`) | sí | no → sí | Prendas (paso) → Carrito · ESA línea `carrito-partida[data-partida]` |
| 31 | erp.sin-respuesta | catalogo.ts:161 | sí | sí («puedes seguir») | — → la campana (no hay control: se resuelve solo) |
| 32 | listas.solo-prenda.{L} | catalogo.ts:199 | sí | sí | paso → Carrito · línea con esa lista |

## D. Zona de avisos del estudio (`avisos-prenda/cola.ts`, `ZonaDeAvisos.tsx`)

Ya estaba en el lugar (el estudio de esa prenda) y con sus botones; faltaba el tip escrito y el toque que
lleva al botón que lo resuelve. Ahora: `alarma-tip` + «Ir a arreglarlo» (`alarmaDeAvisoEnCola`).

| # | Fuente | Nace en | Q | T | L antes → ahora | e2e |
|---|--------|---------|---|---|-----------------|-----|
| 33 | prenda · importante (REAL) | cola.ts:106 | sí | no → sí | en el lugar → `aviso-ya-se-lo-dije` | sí |
| 34 | prenda · impide (REAL) | cola.ts:106 | sí | no → sí | en el lugar → `aviso-alternativas` | sí |
| 35 | digitalización (costo) | cola.ts:123,140 | sí | no → sí | a la vista junto al tamaño (no se pliega en la tarjeta) | no |
| 36 | recodificación (costo) | cola.ts:159 | sí | no → sí | ídem | no |
| 37 | medida máxima (`bloqueoPorMedida`) | cola.ts:177 | sí | no → sí | en el lugar → `panel-del-tamano` | no |
| 38 | existencia (`motivoExistencia`) | cola.ts:196,214 | sí | no → sí | en el lugar → `panel-del-tamano` | no |

## E. Restricciones que el sistema aplicó solo (`notificar`, campana «Restricciones identificadas»)

| # | Qué | Nace en | Q | T | L antes → ahora |
|---|-----|---------|---|---|-----------------|
| 39 | ajuste al bastidor | AjusteAlBastidor.tsx:29 | sí | no → sí | nada → Estudio · prenda · clave · `panel-del-tamano` |
| 40 | ajuste solo en el estudio (máxima / logo fijo) | Editor.tsx:1836 | sí | no → sí | nada → Estudio · prenda · clave · `panel-del-tamano` |
| 41 | colocados solos | Editor.tsx:1849 | sí | no → sí | nada → Carrito (sin prenda en el aviso) |
| 42 | precio actualizado con la lista vigente | pedido-erp.tsx:466 | sí | no → sí | nada → Carrito |
| 43 | «aplicar a todas» no se aplicó en una prenda | pedido-erp.tsx:834 | sí | no → sí | nada → Estudio de ESA prenda |
| 44 | ajustes por familia / leyendas por prenda | pedido-erp.tsx:845,853,870 | sí | no → sí | nada → Carrito |

## F. Avisos que viven pegados a su control (fuera del modelo, sin cambio)

Ya están en el lugar exacto y dicen qué pasa; no pasan por la campana.

| # | Qué | Nace en | Q | T | L |
|---|-----|---------|---|---|---|
| 45 | error del servidor al levantar | BarraCierre.tsx:77 (`QUE_HACER`) | sí | sí | en el lugar |
| 46 | límite de medida del texto | Editor.tsx:5158 | sí | parcial | en el lugar |
| 47 | Generar apagado (motivo) | EstudioDeLaPrenda.tsx:213 | sí | parcial | en el lugar |
| 48 | recodificación sin confirmar | AvisoDeRecodificacion.tsx:176 | sí | sí | en el lugar |
| 49 | alta SAT / datos que faltan | BloqueCliente.tsx:1079, DatosDelAltaEnElCierre.tsx:111 | sí | parcial | en el lugar |
| 50 | corte de manga en el cierre / sólo cotización | Paso4Cerrar.tsx:609,617 | sí | no | en el cierre (la alarma #28/#24 lleva a la línea) |

## Cuentas

50 restricciones inventariadas (44 pasan por el modelo único; 6 viven pegadas a su control).

| | Antes | Ahora |
|---|---|---|
| Dicen qué pasa | 50 | 50 |
| Dan tip (verbo + objeto) | ~10 (parcial, dentro del texto) | 44 del modelo + 3 pegadas |
| Llevan al control exacto | 1 (#8, prenda + posición) + las 6 pegadas | 43 del modelo (#31 sólo abre la campana) + las 6 pegadas |

\* Existencia (#5, #24) y «piezas sin precio» desde el cierre llevan al carrito y enfocan la línea marcada
cuando se sabe cuál; si el motivo no trae la prenda, a la primera línea.

## Pendientes

- **Super Fast** (`lib/erp/super-fast.ts`, `AvisoDelExpress.tsx`): `TOPES_DEL_DIA` y
  `SUCURSALES_CON_SUPER_FAST` vienen vacíos; no dispara restricción hoy. Cuando se llenen, entra por
  adaptador.
- **#11 límites del logo** y **#26**: el motivo no trae la prenda (`bordadosImposibles` sólo da el SKU);
  lleva al estudio general. Falta pasar el id de la partida.
- **#2 agente**: fijo por orden de Diego (`AGENTE_FIJO`); el destino existe pero no se puede provocar.
- Sin ERP no se pueden provocar en vivo: existencia, fuera del bastidor (medidas por talla), telas de muestra
  (logo nuevo), digitalización, precio vivo.
