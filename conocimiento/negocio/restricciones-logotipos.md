# Restricciones del logotipo (v44 · 2026-10-05)

Leídas de la **base viva** (`sys.sql_modules`, guarda `revisarSoloLectura` = solo lectura en los
tres SP) y del NT (`NT-ventas`). Código: `src/lib/restricciones-logotipo.ts`. Eval:
`evals/datos/reglas-restricciones-logotipos.ts` (17/17).

| Regla | Fuente | Antes | Ahora | UI |
|---|---|---|---|---|
| Logos existentes del cliente: grid con rs0 logos, rs1 hilos, rs2 posiciones/medidas, rs3 contorno | `spu_pvCatLogotipos_Grd` (vivo); `LogotiposRepository.cs:21-56` | Fuera del bridge | Lista blanca + `GET /erp/cliente-logotipos?cliente=&q=` + `LogotipoDelCliente` + `useLogotiposDelCliente` (sin copia en tablet, TTL de clientes) | **Pendiente**: ofrecerlos primero en «¿Qué va?» |
| **¿Logo no autorizado usable?** El grid sólo excluye `status='C'`; `S` (solicitado, 104 213) sale igual que `A` (561 987) | SP vivo, `and l.status <> 'C'`; conteo `pvcatlogotipos` | Hueco 6 de `06-alta-y-uso-en-pedido.md` | **Cerrado en el grid: el NT no lo impide ahí.** Si otra validación posterior lo bloquea, no se verificó | Mostrar estatus sólo como dato, no bloquear |
| El grid no devuelve el estatus ni `AutCliente` | SP vivo (columnas de rs0) | — | Declarado: para mostrarlo habría que leer `pvlogoautorizacion` (otro SP, no existe uno de lectura en lista blanca) | Hueco |
| `IdTamano` del logo = 0 si la clave es LG020A (gorra 3D), Extra Grande (1), tipo D/P o inactiva | SP vivo, columna `IdTamano` | — | `idTamanoSegunGrid` | «Tamaño fuera de catálogo» junto al logo |
| Sin imagen (`ExistePNG`=0) | SP vivo, `fn_FileExists(\\serverapps\POS\logos\…)` | — | `conImagen`; `avisoDeLogoExistente` | «Sin imagen en el servidor» |
| Tamaño → clave LG001A/C/B con precio vigente | `Spu_SolLogObtieneTamanoLogo` (ya en bridge v43) | Ya | Sin cambio | Sin cambio |
| **Texto bordado: NO hay máximo de caracteres en vivo.** Regla real: `(tamanio + espaciosImaginario)/10 > ancho` ⇒ rechaza; ancho = `Ancho`, si no `Diametro`, si no **13 cm** | `Usp_ObtieneCaracteresTextosPrendas` vivo (la versión por `pvcatLetrasDetalle.CaracteresMax` está **comentada**) | `texto-bordado.ts` lo describe como conteo de caracteres | `textoCabe`, `anchoParaTextoCm` | **Pendiente**: avisar en el punto de captura del texto |
| Letras 02, 03, 15, 16, 18, 19, 26, 34, 35 (cursiva/script) sólo Mayúscula Inicial | Mismo SP, `dbo.InitCap` | — | `LETRAS_SOLO_INICIAL_MAYUSCULA`, `aInicialMayuscula` | **Pendiente** |
| Tamaño admitido por posición (C/V_Diametro, medida por talla) | `spu_pvCatLogotipos_Grd` rs2; `Spu_RegionesPrendaPosic_Sel` | Del otro agente (posiciones) | No tocado | — |
| 3D sólo donde el ERP lo autoriza; tipos/hilos máximos; digitalización por técnica | — | — | **No investigado en este turno** (presupuesto) | — |

Huecos nuevos: estatus de autorización no viene en el grid; `pvcatlogstatus.Estatus='N'` +
`TEst='A'` (muestra 2010) sin significado confirmado.
