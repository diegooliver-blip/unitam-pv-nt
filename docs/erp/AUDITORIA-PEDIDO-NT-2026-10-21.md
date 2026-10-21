# Auditoría · el pedido llega fiel al NT (2026-10-21)

Pedido de Diego (21-oct) con un logotipo **recodificado** de otra sucursal (LY24569A de REYNOSA) y uno
**nuevo subido por QR**. Se mandó por el camino oficial (app → bridge `POST /erp/pedido-pv` →
`Usp_InsPedidoPv` → `SolicitudLogotiposweb.php`) a la cuenta **PRUEBAS** y se leyó con SELECT cada tabla
del NT. Nombre y celular del cliente omitidos (datos personales).

## Pedidos de prueba en PRUEBAS (serie PB)

| Folio | Qué probó | Resultado |
|---|---|---|
| 10575 | JSON de Diego tal cual, SP vivo de la mañana | Base: encabezado, partidas, bordados, alta del logo nuevo e imagen ✅; **faltaban** SuperFast, observaciones, nota del taller, textos, domicilio, liga de digitalización, observación del logo, posiciones del logo, recodificación e imagen del recodificado |
| 10576 / 10577 | SP v4 con todo / JSON viejo | v4 escribe todo lo nuevo; el JSON viejo queda igual que antes (compatible) |
| 10578 | SP v4.1 | posiciones del logo nuevo y del recodificado; imagen del recodificado copiada |
| 10579 | app v4 sin texto, bridge vivo | todo ✅ |
| 10580 / 10581 | texto bordado | el texto viaja como renglón LG006A con su cobro (ruta «1») |
| 10582 | SP v4.3 | un `pvpednombre` por nombre y su liga en `pvpednommod`, como el NT |
| **10583** | **final, todo junto, bridge vivo** | **133 de 133 campos iguales** |

## Qué se corrigió

| Dato | Antes | Ahora | Dónde |
|---|---|---|---|
| Pedido SuperFast | no viajaba (`paquete` fijo `N`) | `pedidoEnc.superFast` → `pvpedidos.paquete` | SP v4, `armar.ts` |
| Observaciones del pedido | texto fijo del apartado | `pedidoObserv.observaciones` → `pvpedobserv` | SP v4, `armar.ts` |
| Nota para el taller | se perdía | en la observación del logo nuevo, o en las observaciones del pedido | `armar.ts` |
| Entrega a domicilio | siempre «recoge en sucursal» | `pedidoObserv` con domicilio y paquetería | SP v4 |
| Observación del logo | texto fijo | `logotipos[].observacion` → `pvlogoobserv` | SP v4 |
| Digitalización | renglón suelto, sin liga | `pedidoDigit` → `pvpeddigit` ligado a su logo | SP v4 |
| Recodificación de otra sucursal | se ligaba el logo ajeno, sin alta | el SP ejecuta `Spu_SolLogGeneraRecodificacion` y usa la clave nueva | SP v4 |
| Imagen del recodificado | no existía en PRUEBAS | el bridge la copia con `sucursalLogo` / `logosOriginal` y la verifica | `bridge/logotipos-imagen.ts` |
| Posiciones del logo nuevo / recodificado | 0 filas | `pvuPosicionesLogotipos(Det)` desde las posiciones del pedido | SP v4.1 |
| Texto bordado | se cobraba sin renglón (el bridge lo rechazaba) | renglón LG006A/LG007A en `pvPedKitLog` con `ruta` | SP v4.2, `partidas.ts` |
| Nombres bordados | no viajaban; luego uno por talla | un `pvpednombre` por nombre + `pvpednommod` | SP v4.3, `textos-entrega.ts` |
| Fecha de entrega | null | hoy + días hábiles del plazo (`EditorPedido.cs:1387-1402`) | `armar.ts` |
| Cobro de la recodificación | la tablet la cobraba y el servidor no (`MONTO_DISTINTO_AL_FIRMADO`) | el servidor también | `calcular.ts` |

SP: `docs/erp/Usp_InsPedidoPv.v4.sql` → `v4.1` → `v4.2` → vivo (`.vivo.sql`). Respaldos de cada paso:
`Usp_InsPedidoPv.respaldo-*-2026-10-21.sql`. Contrato: `docs/erp/pedido-pv-contrato-v4.md`.

## Pendientes (no se inventaron)

- Lienzo del NT (LocX/LocY/Fondo/AnchoRect) y ficha `pvlogoobserv2` (X/Y, puntadas): la app no tiene esos datos.
- «MANGA CORTA» como nombre: viaja sin liga, el `mc` del nombre nunca es `S`.
- Tercer renglón de texto («123»): no hay artículo de cobro en el ERP.
- Recodificado: el SP del NT conserva el `cve_cte` del dueño original y borra celular y observación (comportamiento del NT).
- Existencias de tienda: el ERP no contestó; todo va a ALM PT (`cant_tienda` 0).
- Antes de producción, Sistemas debe quitar la sucursal fija PRUEBAS del SP.

## Tabla campo por campo · PB 10583 (JSON → NT)

| Campo del JSON | Valor JSON | Tabla.columna del NT | Valor en el NT | ¿Igual? | Nota |
|---|---|---|---|---|---|
| general.cveSucursal | PRUEBAS | pvpedidos.cve_sucursal | PRUEBAS | ✅ |  |
| general.cveCte | (clave del cliente) | pvpedidos.cve_cte | (clave del cliente) | ✅ |  |
| general.agente | JBARRIOS | pvpedidos.agente | JBARRIOS | ✅ |  |
| general.qGenera | JBARRIOS | pvpedidos.qgenera | JBARRIOS | ✅ |  |
| pedidoEnc.mc | N | pvpedidos.mc | N | ✅ |  |
| pedidoEnc.plazo | CONTADO | pvpedidos.plazo | CONTADO | ✅ |  |
| pedidoEnc.subtotal | 5396.56 | pvpedidos.subtotal | 5396.56 | ✅ |  |
| pedidoEnc.iva | 863.4496 | pvpedidos.iva | 863.4496 | ✅ |  |
| pedidoEnc.total | 6260.01 | pvpedidos.total | 6260.01 | ✅ |  |
| pedidoEnc.idDireccion | BO | pvpedidos.id_direccion | BO | ✅ |  |
| pedidoEnc.cveLp | MENUDEO | pvpedidos.cve_lp | MENUDEO | ✅ |  |
| pedidoEnc.cveIva | 16 | pvpedidos.cve_iva | 16 | ✅ |  |
| pedidoEnc.montoApartado | 3130 | pvpedidos.monto_apartado | 3130 | ✅ |  |
| pedidoEnc.cveEntrega | 01 | pvpedidos.cve_entrega | 01 | ✅ |  |
| pedidoEnc.fechaEnt | 20261022 | pvpedidos.fechaent | 20261022 | ✅ | plazo 01 = 1 día hábil |
| pedidoEnc.superFast | S | pvpedidos.paquete | S | ✅ | SuperFast |
| pedidoPartidas[0] CACSMLPK1679C 42 .num_part | 001 | pvpedmod.num_part | 001 | ✅ |  |
| pedidoPartidas[0] CACSMLPK1679C 42 .cantidad | 5 | pvpedmod.cantidad | 5 | ✅ |  |
| pedidoPartidas[0] CACSMLPK1679C 42 .precioU | 402.59 | pvpedmod.preciou | 402.59 | ✅ |  |
| pedidoPartidas[0] CACSMLPK1679C 42 .iva | 322.072 | pvpedmod.iva | 322.072 | ✅ |  |
| pedidoPartidas[0] CACSMLPK1679C 42 .total | 2012.95 | pvpedmod.total | 2012.95 | ✅ |  |
| pedidoPartidas[0] CACSMLPK1679C 42 .cveLp | MENUDEO | pvpedmod.cve_lp | MENUDEO | ✅ |  |
| pedidoPartidas[0] CACSMLPK1679C 42 .cantTienda | 0 | pvpedmod.cant_tienda | 0 | ✅ |  |
| pedidoPartidas[0] CACSMLPK1679C 42 .cantAlmpt | 5 | pvpedmod.cant_almpt | 5 | ✅ |  |
| pedidoPartidas[1] CACSMLPK1679C 44 .num_part | 001 | pvpedmod.num_part | 001 | ✅ |  |
| pedidoPartidas[1] CACSMLPK1679C 44 .cantidad | 5 | pvpedmod.cantidad | 5 | ✅ |  |
| pedidoPartidas[1] CACSMLPK1679C 44 .precioU | 402.59 | pvpedmod.preciou | 402.59 | ✅ |  |
| pedidoPartidas[1] CACSMLPK1679C 44 .iva | 322.072 | pvpedmod.iva | 322.072 | ✅ |  |
| pedidoPartidas[1] CACSMLPK1679C 44 .total | 2012.95 | pvpedmod.total | 2012.95 | ✅ |  |
| pedidoPartidas[1] CACSMLPK1679C 44 .cveLp | MENUDEO | pvpedmod.cve_lp | MENUDEO | ✅ |  |
| pedidoPartidas[1] CACSMLPK1679C 44 .cantTienda | 0 | pvpedmod.cant_tienda | 0 | ✅ |  |
| pedidoPartidas[1] CACSMLPK1679C 44 .cantAlmpt | 5 | pvpedmod.cant_almpt | 5 | ✅ |  |
| pedidoPartidas[2] DIGITALIZACIO N .num_part | 002 | pvpedmod.num_part | 002 | ✅ |  |
| pedidoPartidas[2] DIGITALIZACIO N .cantidad | 1 | pvpedmod.cantidad | 1 | ✅ |  |
| pedidoPartidas[2] DIGITALIZACIO N .precioU | 137.93 | pvpedmod.preciou | 137.93 | ✅ |  |
| pedidoPartidas[2] DIGITALIZACIO N .iva | 22.0688 | pvpedmod.iva | 22.0688 | ✅ |  |
| pedidoPartidas[2] DIGITALIZACIO N .total | 137.93 | pvpedmod.total | 137.93 | ✅ |  |
| pedidoPartidas[2] DIGITALIZACIO N .cveLp | MENUDEO | pvpedmod.cve_lp | MENUDEO | ✅ |  |
| pedidoPartidas[2] DIGITALIZACIO N .cantTienda | 1 | pvpedmod.cant_tienda | 1 | ✅ |  |
| pedidoPartidas[2] DIGITALIZACIO N .cantAlmpt | 0 | pvpedmod.cant_almpt | 0 | ✅ |  |
| pedidoPartidas[3] DIGITALIZACIO N .num_part | 003 | pvpedmod.num_part | 003 | ✅ |  |
| pedidoPartidas[3] DIGITALIZACIO N .cantidad | 1 | pvpedmod.cantidad | 1 | ✅ |  |
| pedidoPartidas[3] DIGITALIZACIO N .precioU | 137.93 | pvpedmod.preciou | 137.93 | ✅ |  |
| pedidoPartidas[3] DIGITALIZACIO N .iva | 22.0688 | pvpedmod.iva | 22.0688 | ✅ |  |
| pedidoPartidas[3] DIGITALIZACIO N .total | 137.93 | pvpedmod.total | 137.93 | ✅ |  |
| pedidoPartidas[3] DIGITALIZACIO N .cveLp | MENUDEO | pvpedmod.cve_lp | MENUDEO | ✅ |  |
| pedidoPartidas[3] DIGITALIZACIO N .cantTienda | 1 | pvpedmod.cant_tienda | 1 | ✅ |  |
| pedidoPartidas[3] DIGITALIZACIO N .cantAlmpt | 0 | pvpedmod.cant_almpt | 0 | ✅ |  |
| pedidoLogos[0] 0803O2 .logo | LY24569A→PB435 | pvPedKitLog.logo | PB435 | ✅ | recodificado de REYNOSA |
| pedidoLogos[0] 0803O2 .cvePosic | O2 | pvPedKitLog.cve_posic | O2 | ✅ |  |
| pedidoLogos[0] 0803O2 .cveLinea | 08 | pvPedKitLog.cve_linea | 08 | ✅ |  |
| pedidoLogos[0] 0803O2 .cveSublinea | 03 | pvPedKitLog.cve_sublinea | 03 | ✅ |  |
| pedidoLogos[0] 0803O2 .cveLogotipo | LG001A | pvPedKitLog.cve_logotipo | LG001A | ✅ |  |
| pedidoLogos[0] 0803O2 .cantidad | 10 | pvPedKitLog.cantidad | 10 | ✅ |  |
| pedidoLogos[0] 0803O2 .precioU | 38.79 | pvPedKitLog.preciou | 38.79 | ✅ |  |
| pedidoLogos[0] 0803O2 .total | 387.9 | pvPedKitLog.total | 387.9 | ✅ |  |
| pedidoLogos[0] 0803O2 .iva | 62.064 | pvPedKitLog.iva | 62.064 | ✅ |  |
| pedidoLogos[0] 0803O2 .cveGpoGp | PT_CAMISA | pvPedKitLog.cve_gpo_gp | PT_CAMISA | ✅ |  |
| pedidoLogos[0] 0803O2 .num_part | 001 | pvPedKitLog.num_part | 001 | ✅ |  |
| pedidoLogos[0] 0803O2 .ruta |  | pvPedKitLog.ruta |  | ✅ |  |
| pedidoLogos[1] 0803OO .logo | N7BB975A50→PB434 | pvPedKitLog.logo | PB434 | ✅ | logo nuevo (QR): clave que devolvió el SP |
| pedidoLogos[1] 0803OO .cvePosic | OO | pvPedKitLog.cve_posic | OO | ✅ |  |
| pedidoLogos[1] 0803OO .cveLinea | 08 | pvPedKitLog.cve_linea | 08 | ✅ |  |
| pedidoLogos[1] 0803OO .cveSublinea | 03 | pvPedKitLog.cve_sublinea | 03 | ✅ |  |
| pedidoLogos[1] 0803OO .cveLogotipo | LG001A | pvPedKitLog.cve_logotipo | LG001A | ✅ |  |
| pedidoLogos[1] 0803OO .cantidad | 10 | pvPedKitLog.cantidad | 10 | ✅ |  |
| pedidoLogos[1] 0803OO .precioU | 38.79 | pvPedKitLog.preciou | 38.79 | ✅ |  |
| pedidoLogos[1] 0803OO .total | 387.9 | pvPedKitLog.total | 387.9 | ✅ |  |
| pedidoLogos[1] 0803OO .iva | 62.064 | pvPedKitLog.iva | 62.064 | ✅ |  |
| pedidoLogos[1] 0803OO .cveGpoGp | PT_CAMISA | pvPedKitLog.cve_gpo_gp | PT_CAMISA | ✅ |  |
| pedidoLogos[1] 0803OO .num_part | 001 | pvPedKitLog.num_part | 001 | ✅ |  |
| pedidoLogos[1] 0803OO .ruta |  | pvPedKitLog.ruta |  | ✅ |  |
| pedidoLogos[2] 0803Q9 .logo | LG006A | pvPedKitLog.logo | LG006A | ✅ | texto bordado |
| pedidoLogos[2] 0803Q9 .cvePosic | Q9 | pvPedKitLog.cve_posic | Q9 | ✅ |  |
| pedidoLogos[2] 0803Q9 .cveLinea | 08 | pvPedKitLog.cve_linea | 08 | ✅ |  |
| pedidoLogos[2] 0803Q9 .cveSublinea | 03 | pvPedKitLog.cve_sublinea | 03 | ✅ |  |
| pedidoLogos[2] 0803Q9 .cveLogotipo | LG006A | pvPedKitLog.cve_logotipo | LG006A | ✅ |  |
| pedidoLogos[2] 0803Q9 .cantidad | 10 | pvPedKitLog.cantidad | 10 | ✅ |  |
| pedidoLogos[2] 0803Q9 .precioU | 31.9 | pvPedKitLog.preciou | 31.9 | ✅ |  |
| pedidoLogos[2] 0803Q9 .total | 319 | pvPedKitLog.total | 319 | ✅ |  |
| pedidoLogos[2] 0803Q9 .iva | 51.04 | pvPedKitLog.iva | 51.04 | ✅ |  |
| pedidoLogos[2] 0803Q9 .cveGpoGp | PT_CAMISA | pvPedKitLog.cve_gpo_gp | PT_CAMISA | ✅ |  |
| pedidoLogos[2] 0803Q9 .num_part | 001 | pvPedKitLog.num_part | 001 | ✅ |  |
| pedidoLogos[2] 0803Q9 .ruta | 1 | pvPedKitLog.ruta | 1 | ✅ |  |
| logotipos[0].descripcion | (nombre del cliente) | pvcatlogotipos.descripcion (PB434) | (nombre del cliente) | ✅ |  |
| logotipos[0].ancho | 8.2 | pvcatlogotipos.ancho (PB434) | 8.2 | ✅ |  |
| logotipos[0].alto | 6.0 | pvcatlogotipos.alto (PB434) | 6.0 | ✅ |  |
| logotipos[0].tamano | Chico | pvcatlogotipos.tamano (PB434) | Chico | ✅ |  |
| logotipos[0].cveTamano | LG001A | pvcatlogotipos.cve_tamano (PB434) | LG001A | ✅ |  |
| logotipos[0].codigoDigit | N | pvcatlogotipos.codigo_digit (PB434) | N | ✅ |  |
| logotipos[0].cveTipoTela | TEALG100BORUARE | pvcatlogotipos.cve_tipotela (PB434) | TEALG100BORUARE | ✅ | tela de muestra |
| logotipos[0].numHilos | 2 | pvcatlogotipos.num_hilos (PB434) | 2 | ✅ |  |
| logotipos[0].tipoLogo | Bordado dry action | pvcatlogotipos.tipo_Logo (PB434) | Bordado dry action | ✅ |  |
| logotipos[0].itemNmbr | BLCSML0A2238D | pvcatlogotipos.ITEMNMBR (PB434) | BLCSML0A2238D | ✅ | prenda de muestra |
| logotipos[0].tieneImagen | 1 | pvcatlogotipos.FechaImagen + /POS/logos/PRUEBAS/PB434.jpg | 1 | ✅ | JPG 200 · 12 757 B |
| logotipos[0].hilos[1].cveColor | 17 | pvcatlogohil.cve_color | 17 | ✅ |  |
| logotipos[0].hilos[2].cveColor | 01 | pvcatlogohil.cve_color | 01 | ✅ |  |
| logotipos[0].autorizacion.celular | (celular) | pvlogoautorizacion.Celular | (celular) | ✅ | mismo número; oculto aquí |
| logotipos[0].observacion | Logo subido por QR · Un dedo arriba de la bolsa | pvlogoobserv.observaciones | Logo subido por QR · Un dedo arriba de la bolsa | ✅ | el NT le pone «--#-- … CAPTURADO: PVIA» |
| posiciones del logo nuevo | 0803OO | pvuPosicionesLogotiposDet (PB434) | 0803OO | ✅ |  |
| recodificación LY24569A de REYNOSA | LY24569A | pvcatlogotipos.logo_recod (PB435) | LY24569A | ✅ | tipo R · status A · JPG 200 · 21 406 B |
| posiciones del recodificado | 0803O2 | pvuPosicionesLogotiposDet (PB435) | 0803O2 | ✅ |  |
| pedidoObserv.observaciones | Entregar en bolsa con el nombre del cliente ⏎ Taller CACSMLPK1679C 0803O2 (LY24569A): Centrado con el del otro lado | pvpedobserv.observaciones | Entregar en bolsa con el nombre del cliente ⏎ Taller CACSMLPK1679C 0803O2 (LY24569A): Centrado con el del otro lado | ✅ | incluye «nota para el taller» |
| pedidoObserv.idPaqueteria | 3 | pvpedobserv.Id_Paqueteria | 3 | ✅ |  |
| pedidoObserv.recogerEnSucursal | S | pvpedobserv.RecogerEnSucursal | S | ✅ |  |
| pedidoObserv.sucursal | PRUEBAS | pvpedobserv.Sucursal | PRUEBAS | ✅ |  |
| pedidoObserv.fletesCalculados | 0 | pvpedobserv.FletesCalculados | 0 | ✅ |  |
| pedidoObserv.dirEntrega | — | pvpedobserv.dir_entrega | — | ✅ |  |
| pedidoObserv.codigoPostal | — | pvpedobserv.codigo_postal | — | ✅ |  |
| pedidoObserv.dDireccion1 | — | pvpedobserv.DDireccion1 | — | ✅ |  |
| pedidoObserv.dCiudad | — | pvpedobserv.DCiudad | — | ✅ |  |
| pedidoObserv.dColonia | — | pvpedobserv.DColonia | — | ✅ |  |
| pedidoObserv.dEstado | — | pvpedobserv.DEstado | — | ✅ |  |
| pedidoObserv.telefono | — | pvpedobserv.Telefono | — | ✅ |  |
| pedidoObserv.atencionA | — | pvpedobserv.AtencionA | — | ✅ |  |
| pedidoNombres[0].num_part | 0001 | pvpednombre.num_part | 0001 | ✅ |  |
| pedidoNombres[0].nombre | DIEGO RUIZ | pvpednombre.nombre | DIEGO RUIZ | ✅ |  |
| pedidoNombres[0].cveColorn | 17 | pvpednombre.cve_colorn | 17 | ✅ |  |
| pedidoNombres[0].cveLetran | 14 | pvpednombre.cve_letran | 14 | ✅ |  |
| pedidoNombresPartidas[0].num_part | 0001 | pvpednommod.num_part | 0001 | ✅ |  |
| pedidoNombresPartidas[0].kit | 001 | pvpednommod.kit | 001 | ✅ |  |
| pedidoNombresPartidas[0].clave | CACSMLPK1679C | pvpednommod.clave | CACSMLPK1679C | ✅ |  |
| pedidoNombresPartidas[0].talla | 42 | pvpednommod.talla | 42 | ✅ |  |
| pedidoNombresPartidas[0].cantidad | 5 | pvpednommod.cantidad | 5 | ✅ |  |
| pedidoNombresPartidas[0].mc | N | pvpednommod.mc | N | ✅ |  |
| pedidoNombresPartidas[1].num_part | 0001 | pvpednommod.num_part | 0001 | ✅ |  |
| pedidoNombresPartidas[1].kit | 001 | pvpednommod.kit | 001 | ✅ |  |
| pedidoNombresPartidas[1].clave | CACSMLPK1679C | pvpednommod.clave | CACSMLPK1679C | ✅ |  |
| pedidoNombresPartidas[1].talla | 44 | pvpednommod.talla | 44 | ✅ |  |
| pedidoNombresPartidas[1].cantidad | 5 | pvpednommod.cantidad | 5 | ✅ |  |
| pedidoNombresPartidas[1].mc | N | pvpednommod.mc | N | ✅ |  |
| pedidoDigit[0] N7BB975A50 | N7BB975A50→PB434 | pvpeddigit.logo | PB434 | ✅ | digitalización ligada a su logo |
| pedidoDigit[1] LY24569A | LY24569A→PB435 | pvpeddigit.logo | PB435 | ✅ | digitalización ligada a su logo |