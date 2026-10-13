# 08 · La tela de muestra del logotipo, por tipo de bordado

Revisión completa del 2026-10-13 (pedido de Diego: «revisión de las validaciones de las telas de
muestra dependiendo el tipo de bordado, y aplica las reglas»). Leído del código del NT y de la base
viva; aplicado en `src/lib/erp/telas-de-muestra.ts` (`pideTelaDeMuestra`, `telasPermitidas`,
`validarTelaDeMuestra`) y comprobado en `evals/datos/reglas-telas-de-muestra.ts`.

## De dónde sale la lista

- `Spu_SolLogObtineTelaMuestra @idTipoLogo` (definición viva): `pvuTipoTela` (Id_TipoLogo, ITEMNMBR,
  Cve_tela) × `UNITA..IV00101`. **La lista es por TIPO DE LOGOTIPO, no por prenda ni por tamaño.** El SP
  arma `descArt` recortando el ITEMDESC y fija a mano seis descripciones de playeras dry action.
- `pvuTipoTela` no tiene columna de activo: no hay telas inactivas que filtrar.
- `Spu_SolLogInsertaNvoLog` **no valida** `@cve_tipotela` ni `@art`: sólo los inserta. Toda la regla
  vive en la pantalla del NT (`Unitam.UI/SolicitudLogotipos/AccionesLogotipos.cs`), y **todo bloquea**
  (MessageBox + return); no hay reglas de sólo aviso.
- Catálogo local `datos-reales/derivados/erp-telas-de-muestra.json` (2026-10-06): **al día** — los 1 689
  pares (tipo, clave, artículo) son idénticos a los del SP vivo el 2026-10-13.

| Id | Tipo (`pvuCatTipoLogotipo`) | Pares de tela |
|---:|---|---:|
| 1 | Bordado | 363 |
| 2 | Bordado con Aplicación | 378 |
| 3 | Impreso | 206 |
| 4 | Parche | 331 |
| 5 | Gorra | 17 |
| 6 | Pin | 0 |
| 7 | Bordado dry action | 16 |
| 8 | Vinil | 378 |

## Las reglas

| # | Tipo | Regla | Cita |
|---|---|---|---|
| R1 | Pin (6) | No lleva tela: el campo se deshabilita y no se pide al guardar. | `AccionesLogotipos.cs:981-985`, `:1755`, `:1798` |
| R2 | Todos menos Pin | Tela obligatoria («Debe seleccionar una tela de muestra»). También antes de agregar hilos. | `:1759-1763`, `:1399-1404` |
| R3 | Todos menos Pin | La clave de la tela tiene al menos 13 caracteres. | `:1406-1410` |
| R4 | Todos menos Pin | El par (artículo, clave de tela) tiene que estar en la lista DEL TIPO («Articulo para tela de muestra invalida»). | `:1766-1772`, `:1810-1816` |
| R5 | Impreso (3) | Colores máximos por tela: si la descripción dice «DRY» (`IndexOf("DRY") > 0`, no al inicio) caben 5 con blanco (`01`) o 4 sin blanco; si no, 6 / 5. Bloquea la tela y el color. | `:1456-1495`, `:1579-1595`, `LogosModel.cs:270-320` |
| R6 | Impreso (3) | Tintas NON WOVEN `B4`/`B5`: sólo con las telas CLISMCRD0311U, CLISMCRD0343U y CLISMCRD03A9U, y esas telas sólo con ellas; no se mezclan con otros colores. | `:1462-1480`, `:1599-1606` |
| R7 | Vinil (8) | Pide tela aunque no lleve hilos (los hilos se deshabilitan). | `:987-995`, `:1751` |

Bordado (1), Bordado con aplicación (2), Parche (4), Gorra (5) y Bordado dry action (7): sólo R2–R4.
En la Gorra el NT limita los TAMAÑOS (3 y 4, `:1000-1007`), no la tela.

## Práctica real (últimos 3 000 logotipos fuera de PRUEBAS)

Bordado 1 243 (2 sin tela), dry action 1 322, Impreso 280 (1 sin tela), Gorra 137, Parche 8, Vinil 6,
Bordado con aplicación 4. Pares fuera de la lista del tipo: 2 de bordado y 8 de dry action — altas
viejas o editadas fuera de esta pantalla; la regla vigente los rechaza.

## Cómo lo aplica la plataforma

- `validarTelaDeMuestra(tipo, tela, { hilos })` aplica R1–R6 en orden y devuelve el motivo en palabras de
  mostrador con su cita. Lo usan el alta (`alta-nt/armar.ts`, `telaConfirmada`: una tela que no pasa
  vuelve a pendiente) y el JSON del pedido (`pedido-pv/logotipos.ts`).
- `telasPermitidas(tipo, { hilos })` ofrece sólo lo que el NT dejaría escoger (Pin: nada; Impreso con
  colores ya elegidos: sin las telas que R5/R6 rechazan). `sugerirTelaDeMuestra` sugiere desde esa lista.
- Pin ya no deja `cve_tipotela` como pendiente en el alta (antes bloqueaba el envío de un Pin).

## Huecos

- El NT no relaciona la tela de muestra con la prenda del pedido: que la tela sea la de la prenda es
  una SUGERENCIA de la plataforma (`sugerir-tela-de-muestra.ts`), no una regla del ERP.
- R5 cuenta los colores del logotipo con su `cve_color` de pvcatcolor; un hilo sin `cve_color` se cuenta
  con su clave IRIS (no cambia el total).
