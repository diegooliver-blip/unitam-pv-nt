# Recodificación de logotipos (usar en una sucursal un logotipo de OTRA)

Investigación del 2026-10-16 para la orden de Diego: «si agarran un logotipo registrado de otra
sucursal, avisar que se tomará como una recodificación y que se hará el cobro correspondiente».

Fuentes y hasta dónde se verificó cada eslabón:

| Eslabón | Fuente | Estado |
| --- | --- | --- |
| Pantalla y validaciones del NT | checkout `Documents/NT-ventas` (C#) | VERIFICADO en código |
| SP que ejecuta el NT | `OBJECT_DEFINITION` en la base viva (SELECT, 2026-10-16) | VERIFICADO en base viva |
| Copia de los SP en el repo NT (`BD/Stored Procedures/`) | checkout | Desactualizada en partes; donde difiere manda la base viva |
| Datos agregados (conteos) | SELECT sobre `pvcatlogotipos`, `pvpeddigit`, `LogosNoRecod`, `UNITA..IV00101` | VERIFICADO en base viva; sin datos personales ni RFC |
| Cómo usa la plataforma todo esto | `src/` de este repo | VERIFICADO en código |

Las líneas `SP:n` de la base viva se cuentan sobre `OBJECT_DEFINITION` (empieza en `CREATE PROCEDURE`).

---

## a) El flujo completo en el NT

| # | Paso | Dónde | Fragmento literal |
| --- | --- | --- | --- |
| 1 | Menú «Recodificar» del listado de solicitudes abre el formulario en acción 3 | `ListadoSolicitudLogotipos.cs:345` | `SolicitudlogotiposForm(3);` |
| 2 | Título de la pantalla | `AccionesLogotipos.cs:382` | `this.Title = "Recodificación de logotipo";` |
| 3 | Buscador de logotipos: con acción 3 cae en la rama general, que trae los de la sucursal **y** los de las otras | `Spu_solLogObtieneLogos.sql:35-51` (repo) | `SELECT TOP 200 … lo.cve_sucursal = @sucursal UNION ALL SELECT TOP 100 … lo.cve_sucursal <> @sucursal` |
| 4 | Doble clic en el logotipo: validaciones (ver §b) y se guarda la sucursal dueña | `AccionesLogotipos.cs:2474-2501` | `this.lblsucursalLogo.Text = item.cve_sucursal;` |
| 5 | Comentario obligatorio al guardar | `AccionesLogotipos.cs:1790-1796` | `if (AccionLogotipo > 1 && AccionLogotipo < 7) { if (memoEdit1.Text.Trim() == "") … "Es obligatorio escribir un comentario"` |
| 6 | Guardar: acción 3 llama al repositorio en una transacción | `AccionesLogotipos.cs:2211-2224` | `string logotipoRec = boLo.RecodificarLogo(this.PopUpContainerLogotipo.Text.Trim(), this.sucursal, this.usuario, this.lblsucursalLogo.Text.Trim(), tieneImagen, …)` |
| 7 | «Misma tienda» se decide comparando sucursales | `LogosRepository.cs:355-363` | `if (sucursal!=sucursalLogo) { sp.MismaTienda = 0; } else { sp.MismaTienda = 1; }` |
| 8 | SP ejecutado: **`Spu_SolLogGeneraRecodificacion`** (no la `v2`) | `Spu_SolLogGeneraRecodificacion.cs:12` | `base("Spu_SolLogGeneraRecodificacion")` |
| 9 | El SP devuelve la clave nueva; si trae `*` es que salió autorizada | `AccionesLogotipos.cs:2226-2233` | `int AutLog = logotipoRec.IndexOf("*"); … AutLogM = " AUTORIZADA";` |
| 10 | Copia de la imagen al servidor de logotipos (PHP) con la sucursal y la clave original | `AccionesLogotipos.cs:2258`, `:136-160` | `this.GuardaImagen(logotipoRec,3, tranRec, lblsucursalLogo.Text.Trim(), this.PopUpContainerLogotipo.Text.Trim());` |
| 11 | Mensaje final | `AccionesLogotipos.cs:183-184` | `"Solicitud de recodificación generada con el logotipo: "+ NombreImagen` |

### El SP vivo `Spu_SolLogGeneraRecodificacion` (lo que escribe)

| Línea | Qué hace | Tablas |
| --- | --- | --- |
| 1-16 | Firma (ver §d) | — |
| ~48-51 | Lee del original: descripción, cliente, tipo, tamaño, ancho, alto, hilos, `cve_tamano`, `qautoriza`, **`cve_sucursal` como `@sucorigen`** | `pvcatlogotipos`, `pvlogoobserv2` (lee) |
| ~54-62 | Si el original no tiene posiciones y es gorra, lo marca `@esGorra` | `pvuPosicionesLogotiposDet`, `pvpedkitlog`, `pvuPosicionPrenda` (lee) |
| 66-~110 | **Misma sucursal** (`@MismaTienda=1`): clave = original + letra libre A-Z (`LN123` → `LN123A`) | `pvcatlogotipos` (lee) |
| ~112-121 | **Otra sucursal** (`@MismaTienda=0`): `SET @cve_logo = ''`, borra celular y correo; si el original está en `LogosNoRecod` → `Goto Salir` | `LogosNoRecod` (lee) |
| 128 | `EXEC Spu_SolLogInsertaNvoLog … @cve_logo output, @tieneImagen, 'R', …` — clave vacía ⇒ **consecutivo nuevo de la sucursal que pide** (`Spu_SolLogInsertaNvoLog`, `IF(@cve_logotipo='' …) SELECT … FROM pvcatsucfolio`) | `pvcatsucfolio`, `pvcatlogotipos`, `pvcatlogstatus`, `pvlogoautorizacion`, `pvlogoobserv`, posiciones y contorno (escribe) |
| 131-133 | Copia hilos y observación v2 a la clave nueva | `pvcatlogohil`, `pvlogoobserv2` (escribe) |
| 135-139 | Si era gorra, posiciones fijas de gorra | `pvuPosicionesLogotipos(Det)` (escribe) |
| 141-157 | Otra sucursal: `logo_recod` = clave del original (o la raíz si el original ya era recodificación) | `pvcatlogotipos` (escribe) |
| 151-170 | Si el original (o su raíz) es de **2017 o después**: autoriza con `qautoriza='SISTEMAS'`, `status='A'`, `TerminoDiseno='S'`, **`cobrado = 'S'`**, copia las puntadas, y devuelve la clave + `'*'` | `pvcatlogotipos`, `pvcatlogstatus`, `pvlogoobserv` (escribe) |
| 171-178 | Si es anterior a 2017: sólo `logo_recod`; queda **Solicitado** para Diseño | `pvcatlogotipos` |
| 180-181 | Si el original tiene `cobrado <> 'N'`, la nueva también queda `cobrado='S'` | `pvcatlogotipos` |

Lo que pasa **después** en pedido y producción:

- El pedido lleva la clave nueva en `pvpedkitlog.logo`. Producción la traduce al original para
  bordar: `Usp_ObtieneLogotiposPedido:23` `a.logo = case when b.logo_recod='' … then a.logoOrigen else b.logo_recod end`
  (y para los anteriores a 2016 usa la del pedido, `:31-35`).
- Seguimiento usa el DST del original: `SeguimientoLogosRepository.cs:122-124`
  `config.ObtieneRutaDST(dr.GetValue("sucursalOrigen", "") + "/" + dr.GetValue("logo_recod", "") + ".DST")`.
- Una recodificación de otra tienda **no admite cambio de medidas**, sólo color:
  `Usp_VerificaModRecos:33-35` `'Recodificación desde otra tienda, No es posible hacer modificación de medidas'`.

---

## b) Restricciones

| # | Regla | Origen | Fragmento | Estado |
| --- | --- | --- | --- | --- |
| B1 | «Es de otra sucursal» = `pvcatlogotipos.cve_sucursal` ≠ sucursal de quien pide | `LogosRepository.cs:356` | `if (sucursal!=sucursalLogo)` | VERIFICADO |
| B2 | No se recodifica un logotipo **Cancelado** (de cualquier sucursal) | `AccionesLogotipos.cs:2474-2478` | `if (this.AccionLogotipo == 3 && item.Estatus == "Cancelado")` | VERIFICADO |
| B3 | No se recodifica uno **Solicitado** de otra sucursal (aún no lo termina Diseño) | `AccionesLogotipos.cs:2480-2484` | `item.Estatus == "Solicitado" && this.MainForm.Sucursal.IdSucursal != item.cve_sucursal` | VERIFICADO |
| B4 | De la **misma** sucursal sin imagen, no. De otra sucursal la imagen no se exige en pantalla: el PHP la copia del original (`sucursalLogo` + `logosOriginal`) | `AccionesLogotipos.cs:2486-2490`, `:142-160` | `this.MainForm.Sucursal.IdSucursal == item.cve_sucursal && item.Imagen == null` | VERIFICADO |
| B5 | **Lista negra** `LogosNoRecod` (64 claves, 6 sucursales, 2022-04 a 2026-07): de otra sucursal **no se recodifica** | SP vivo `:120-121` | `if (Select count(Logo) From LogosNoRecod Where Logo = @aux) > 0 Goto Salir` | VERIFICADO; ojo: filtra sólo por `Logo`, ignora la columna `Sucursal` |
| B6 | En la lista negra el SP **sale callado** con `@cve_logo = ''`; el NT no revisa la clave vacía antes de seguir (sigue a guardar imagen con nombre vacío) | SP vivo `:114-121`; `AccionesLogotipos.cs:2224-2260` | `SET @cve_logo = ''` … `Goto Salir` | VERIFICADO; el efecto en pantalla NO se probó |
| B7 | **Comentario obligatorio** | `AccionesLogotipos.cs:1790-1796` | `"Es obligatorio escribir un comentario"` | VERIFICADO |
| B8 | Original de 2017+ ⇒ sale **autorizada al instante** por `SISTEMAS`; anterior a 2017 ⇒ queda **Solicitada** (pasa por Diseño) | SP vivo `:151-178` | `if @Fecha >= '20170101'` | VERIFICADO; datos 2025-26: 26 918 de 2017+ autorizadas por SISTEMAS (99.8 %); 1 563 anteriores, 908 autorizadas a mano |
| B9 | Una recodificación de otra tienda sólo cambia **color**, no medidas | `Usp_VerificaModRecos:33-35` | ver arriba | VERIFICADO |
| B10 | Plazo de entrega «06 recodificado» = 4 días en NORTE | `restricciones-sucursales.md:21` (`Spu_PlazoEntregaPedido_Lkp`) | — | VERIFICADO antes (no repetido hoy) |
| B11 | Validación «proviene de un logo sin Cobrar»: **comentada**, no existe | `AccionesLogotipos.cs:2493-2499` | `/* … "No es posible recodificar el logotipo, proviene de un logo sin Cobrar" */` | VERIFICADO (ausencia) |
| B12 | Autorización por perfil o supervisor para recodificar: **no existe**; cualquier usuario con acceso a la pantalla la dispara | `AccionesLogotipos.cs:2450-2501` (las reglas de agente/perfil 11 son sólo para modificar, acciones 2/5/6) | — | VERIFICADO (ausencia) |
| B13 | Un logotipo con nota libre «NO RECODIFICAR» en la descripción no lo bloquea nada: sólo `LogosNoRecod` cuenta | índice NORTE (`LN23698 "OMHSA (NO RECODIFICAR Y MODIFICAR COLORES)"`) | — | Observado; no se cruzó con `LogosNoRecod` |

---

## c) EL COBRO — el ERP no cobra la recodificación

Conclusión: **no hay cargo de recodificación en el ERP.** La recodificación de otra sucursal
nace marcada como «ya cobrada» y el NT ni siquiera la deja elegir para cobrar digitalización.
Las pruebas:

| # | Evidencia | Origen | Estado |
| --- | --- | --- | --- |
| C1 | No hay artículo de recodificación. En `UNITA..IV00101` con `ITEMDESC/ITEMNMBR LIKE '%RECOD%'`: **0**. Los únicos de digitalización: `DIGITALIZACION`, `DIGITALIZAFOTST`, `DIGITALIZAC3DST`, `DIGITALIZAPREFE`, `LG012A` (bordado), `LG013A` (impreso) | base viva | VERIFICADO |
| C2 | El SP marca la nueva como `cobrado = 'S'` (2017+) o hereda `cobrado='S'` del original si éste no es `'N'` | SP vivo `:161`, `:180-181` | VERIFICADO |
| C3 | Al cobrar digitalización en el pedido (servicio, acción 10), el buscador sólo ofrece **logotipos nuevos (`Tipo='N'`) de la misma sucursal y sin cobrar** — una recodificación (`Tipo='R'`) no aparece | `UscServicioEdit.cs:282` (`…, 10)`); `Spu_solLogObtieneLogos.sql:13-21` (vivo, misma línea `WHERE`) | `lo.cve_sucursal = @sucursal and lo.Tipo = 'N' and isnull(lo.cobrado, 'N') = 'N'` | VERIFICADO |
| C4 | Al facturar, lo que se marca cobrado es lo que viaja en `pvpeddigit` | `spu_GenerarFactPed.sql:642-644` | `Update b set cobrado = 'S' … From pvpeddigit a inner join pvcatlogotipos b on … b.cve_logo like (a.logo + '%')` | VERIFICADO |
| C5 | Datos: recodificaciones de **otra** sucursal creadas desde 2025-01-01: **28 480**, de ellas `cobrado='S'` **28 480 (100 %)**; las que aparecen en `pvpeddigit` (cobro de digitalización): **1** | base viva | VERIFICADO |
| C6 | En `pvpeddigit` (logos con alta desde 2024): `N` 95 832, `M` 25 589, `R` **1** | base viva | VERIFICADO |
| C7 | Tampoco depende de puntadas: el SP copia `puntadas` del original sólo como dato (`:161`), y el precio de digitalización es fijo por SKU × lista (`digitalizacion.md` regla 11) | SP vivo `:161` | VERIFICADO |
| C8 | Valor `cobrado='V'` en 8 507 originales de las recodificaciones 2025-26: ningún SP vivo lo escribe literal; significado **desconocido** (para el SP cuenta como «no es N» ⇒ hereda `S`) | base viva (`sys.sql_modules`) | NO VERIFICADO el significado |

La regla 10 de `digitalizacion.md` («una recodificación nunca aparece como cobrable») queda
confirmada en la base viva y por un segundo camino (C3).

### Opciones para que Diego decida (no se inventa precio)

| | Opción A — cobrarla como digitalización (`LG012A` / `LG013A`) | Opción B — artículo nuevo `RECODIFICACION` que dé de alta Sistemas |
| --- | --- | --- |
| Qué es | La recodificación de otra sucursal suma la partida de digitalización de su técnica, con el precio de la lista del cliente (hoy $137.93 sin IVA en las 4 listas, `digitalizacion.md` regla 12) | Sistemas crea el SKU en `IV00101` y su precio en `IV00108` por lista; la plataforma lo cobra como cualquier artículo |
| A favor | SKU y precio ya existen y ya se cobran; cero trabajo de Sistemas; entra al flujo de pedido conocido | Honesto con el ERP: no se hace pasar por digitalización; el monto lo fija Diego/Comercial; se puede reportar aparte |
| En contra | Contradice al ERP: el SP la deja `cobrado='S'` y el NT no la deja ligar en `pvpeddigit` (C3), así que el cargo no quedaría amarrado al logotipo; cobra dos veces un arte que ya se digitalizó; en el NT nadie lo cobra así hoy (C5) | Depende de Sistemas (alta de artículo y precio en cada lista); el NT de escritorio no lo cobraría, así que habría dos reglas según dónde se levante el pedido; hay que definir el monto |
| Riesgo | Reclamos en sucursal («en el NT no me lo cobran») | Retraso hasta que exista el SKU; mientras, el cargo sigue «pendiente» |

Si Diego no elige, la plataforma sigue como hoy: **aviso de recodificación sin monto**, marcado
con `<MarcaDemo>`, que es lo que hace el ERP (no cobrar).

---

## d) SPs para la plataforma

### Leer (todos de sólo lectura; candidatos a la lista blanca del bridge)

| Para qué | Objeto | Parámetros exactos | Nota |
| --- | --- | --- | --- |
| Buscar logotipos de la sucursal y de otras, con sucursal, estatus, cobrado | `Spu_solLogObtieneLogos` | `@cadterm VARCHAR(15)`, `@sucursal VARCHAR(15)`, `@Accion int` (= **3**) | Devuelve `cve_logo, cve_tamano, descripcion, cve_sucursal, EsHijo, EsDupli, Estatus, TerminaDiseno, Activo, cobrado`; trae TOP 200 propios + TOP 100 ajenos. Hay que confirmar con `sys.parameters` y la guarda que sea sólo SELECT |
| Ficha de un logotipo (dueña, estatus, tipo, `logo_recod`, `fechagen`, `cobrado`) | SELECT directo a `pvcatlogotipos` + último `pvcatlogstatus.TEst` | `cve_logo` | Sin SP nuevo (decisión del 2026-10-07: SELECT desde el bridge) |
| Lista negra | SELECT a `LogosNoRecod` | `Logo` | 64 renglones; columnas `Sucursal varchar(20)`, `Logo varchar(20)`, `Fecha datetime` |
| ¿Ya existe recodificación de ese original en mi sucursal? | SELECT `pvcatlogotipos WHERE logo_recod = @original AND cve_sucursal = @mia` | — | Evita pedir una segunda (el NT no lo evita; es mejora propuesta, no regla del ERP) |
| Plazo «06 recodificado» | `Spu_PlazoEntregaPedido_Lkp` | `@pCve_Sucursal` | Ya leído antes |

### Enviar (escritura; la ejecuta Sistemas o el bridge cuando se libere escritura)

**`Spu_SolLogGeneraRecodificacion`** (la que llama el NT; firma viva):

```
@cve_logo VARCHAR(15) OUTPUT   -- entra el original; sale la clave nueva ('*' al final = autorizada; '' = lista negra)
@Sucursal VARCHAR(15)          -- la que pide
@qgenera VARCHAR(15)           -- usuario; se guarda como agente
@MismaTienda TINYINT           -- 0 si es de otra sucursal
@tieneImagen INT
@cve_tipotela VARCHAR(16)
@art VARCHAR(17)
@observacion VARCHAR(8000)     -- obligatoria (B7)
@celular numeric(18,0) = 0     -- con MismaTienda=0 el SP lo borra
@correo VarChar(100) = ''      -- ídem
@opcionTamano int
@colorRibete VARCHAR(8) = ''
@idTipoVinil tinyint = 0
@xmlPosiciones XML             -- SIN default: obligatorio
@xmlContorno XML               -- SIN default: obligatorio
```

`Spu_SolLogGeneraRecodificacionv2` existe en la base pero **el NT no la llama**; no tiene
`@idTipoVinil`, `@xmlPosiciones` ni `@xmlContorno`, y no filtra por sucursal de origen al leer
hilos y observación (la vieja sí, con `@sucorigen`). Para la plataforma, la referencia es la
**no-v2**.

Después del SP, la imagen: `POST` multiparte al PHP de logotipos (`rest.ObtieneURl("Logotipos")`)
con `Sucursal`, `sucursalLogo` (dueña), `NombreLogo` (clave nueva) y `logosOriginal`
(`AccionesLogotipos.cs:136-160`); sin archivo, el PHP copia la del original. Ese PHP hoy no
guarda desde la plataforma (memoria «Pruebas al PV PRUEBAS»).

---

## e) Estado actual de la plataforma y brechas

Lo que ya hay (`src/lib/erp/recodificacion.ts`):

- `requiereRecodificacion` (B1-B3), `cargosDeRecodificacion` (uno por clave), `solicitudDeRecodificacion`
  (parámetros del SP) y `MOTIVO_CARGO_RECODIFICACION` (cargo pendiente).
- UI: `LogotiposPorPrenda.tsx:145-165` (aviso y botón «Recodificar y usar»), `:80-87` cargo en el
  cierre; `CarritoHoja.tsx:369-378` y `DocumentoPedido.tsx:188-194` lo muestran con `<MarcaDemo>`;
  `plan-json.ts:309-317` pone la solicitud como transacción 1 antes del pedido;
  `digitalizacion-del-nt.ts:123` ya no cobra digitalización a una `R`.

Brechas:

| # | Brecha | Dónde |
| --- | --- | --- |
| G1 | La sucursal dueña **no se lee**: se pasa fija `SUCURSAL_DEL_INDICE = "NORTE"` y sin estatus, así que B2/B3 nunca disparan y todo logotipo del índice se trata como «de otra» | `LogotiposPorPrenda.tsx:146-150` |
| G2 | El índice es un archivo generado sólo de NORTE (sin `cve_sucursal`, estatus, `cobrado`, `fechagen`, `logo_recod`) | `src/server/logotipos/indice.server.ts` |
| G3 | Sin lista negra `LogosNoRecod` (B5) ni manejo de la clave vacía (B6) | `recodificacion.ts` |
| G4 | Sin regla de imagen para la misma sucursal (B4) ni aviso de «sólo color, no medidas» (B9) | `recodificacion.ts` |
| G5 | `SP_RECODIFICACION` dice que se leyó la `v2`; el NT usa la no-v2. A `solicitudDeRecodificacion` le faltan `idTipoVinil`, `xmlPosiciones`, `xmlContorno` (obligatorios), `colorRibete`, `celular`, `correo`, `cve_tipotela` y `art` siguen pendientes | `recodificacion.ts:60-62`, `:158-185` |
| G6 | No dice si saldrá **autorizada** (original 2017+) o **por autorizar** (anterior), lo que cambia el plazo y lo que se le promete al cliente | — |
| G7 | El cargo sigue sin SKU ni monto (correcto según el ERP, ver §c); falta la decisión de Diego | `recodificacion.ts:106-116` |
| G8 | No revisa si ya hay una recodificación del mismo original en la sucursal que pide (reusar en lugar de pedir otra) | — |
| G9 | Sin bridge de escritura: la solicitud no llega al NT; sólo viaja en el JSON | `plan-json.ts` |

---

## f) Plan por piezas

| # | Pieza | Qué | Riesgo |
| --- | --- | --- | --- |
| P1 | Bridge SELECT | Endpoint `/erp/logotipo/:clave` que devuelva `cve_sucursal`, último `TEst`, `tipo`, `logo_recod`, año de `fechagen` del original raíz, `cobrado`, ¿en `LogosNoRecod`?, ¿ya tiene recodificación en mi sucursal? | Pasar la guarda de sólo lectura; sin VPN no hay dato ⇒ caer a «no se sabe» (hoy: no se supone) |
| P2 | Lógica `src/lib/erp/recodificacion.ts` | Veredicto con B1-B9: `no-se-puede` (cancelado, solicitado ajeno, lista negra), `reusar` (G8), `requiere` con `autorizadaAlInstante` (2017+) o `porAutorizar`; firma completa de la no-v2; eval en `evals/datos/reglas-recodificacion.ts` | Reglas «mejora» (G8) declaradas como propuesta, no del ERP |
| P3 | UI aviso en 4.1 | Al elegir del índice un logotipo de otra sucursal: «Este logotipo es de SUCURSAL. Se tomará como una recodificación y se hará el cobro correspondiente», con el estado (autorizada al instante / pasa por Diseño, plazo 06) y comentario obligatorio; bloqueo con motivo literal del NT en B2/B3/B5 | No tocar lo de `DEFINIDO-POR-DIEGO.md`; validar en tablet 1920×1080 |
| P4 | Cargo en carrito y resumen | Según la opción que elija Diego (A: `LG012A`/`LG013A` con precio de la lista; B: SKU nuevo). Hasta entonces, renglón sin monto con `<MarcaDemo>`; el servidor calcula el monto, nunca el cliente | Si se elige A, documentar que el NT de escritorio no lo cobra (C3/C5) |
| P5 | JSON al PV/NT | Transacción 1 con `Spu_SolLogGeneraRecodificacion` (firma no-v2 completa); la clave de salida sin `*` va a `pvPedKitLog.logo`; si sale vacía, abortar el pedido con «logotipo en lista de no recodificables» | Necesita escritura (Sistemas); el PHP de imágenes no guarda aún |
| P6 | Pruebas | e2e por el camino de Diego (carrito → bordado → 4.1) contra producción, con un logotipo de otra sucursal, uno cancelado y uno de la lista negra | Datos de prueba en PRUEBAS |

Orden sugerido: P1 → P2 → P3 → (decisión de Diego) → P4 → P5 → P6.

---

## g) De qué sucursal es cada logotipo — investigación del 2026-10-18

Orden de Diego (2026-10-18): «aplicar restricciones REALES de la base de datos para identificar
cuáles logotipos son de cuáles sucursales y mantener actualizado el sistema por sucursal y las
digitalizaciones que esa sucursal tiene». Todo por SELECT en la base viva.

### Datos

| Dato | Valor | Origen |
| --- | --- | --- |
| Logotipos en `pvcatlogotipos` | **671 494** de **108** sucursales | `COUNT(*)`, `COUNT(DISTINCT cve_sucursal)` |
| Mayores | EJERCITO 29 752 · VILLAHERMOSA 28 547 · QUERETARO 27 184 · NORTE 27 073 · REYNOSA 26 784 | `GROUP BY cve_sucursal` |
| PRUEBAS (la cuenta del piloto) | 561 | ídem |
| El índice estático de la plataforma (`logos_norte.xlsx`) | 26 859 de NORTE (la base viva tiene 27 073) | `src/server/logotipos/indice.server.ts` |
| Prefijo de la clave ↔ sucursal | casi 1:1 (LE→EJERCITO 29 710, LN→NORTE 27 028, LQ→QUERETARO…) pero NO exacto (NORTE también tiene claves `21…`, `CR…`, `VI…`) | `GROUP BY LEFT(cve_logo,2), cve_sucursal` — **no se usa el prefijo para decidir**: manda `cve_sucursal` |
| `LogosNoRecod` por sucursal | JGUADALAJARA2 24 · MATRIZ 20 · FORTLAUDER 8 · TIJUANA 5 · VERACRUZ 4 · GUADALAJARA 3 | `GROUP BY Sucursal` |
| `cve_sucursal` con espacios | `'WEBVTALINEA    '` | se recorta al leer |

Copia de conteos por sucursal: `datos-reales/derivados/logotipos-por-sucursal.json`
(`npm run datos:logotipos-por-sucursal`; sólo conteos y fechas).

### Reglas nuevas (SP vivos, `OBJECT_DEFINITION`)

| # | Regla | Origen | Fragmento | En la plataforma |
| --- | --- | --- | --- | --- |
| B14 | Una recodificación **de otra tienda** sólo admite cambio de **color**, no de medidas | `Usp_VerificaModRecos:34-37` | `'Recodificación desde otra tienda, No es posible hacer modificación de medidas'` | Aviso en el aviso de recodificación y en 4.3 (`admiteCambioDeMedida`); NO bloquea la medida libre (Diego, 2026-10-15/16) |
| B15 | Modificar un original con copias de la **misma** tienda (sufijo A,B,C,E,F,G,H): si alguna copia ya está autorizada (`fechaaut`), no se guarda; si no, pide modificar también las copias | `Usp_VerificaModRecos:21-32` | `'No es posible guardar la modificacion, existen logos autorizados…'` | No aplica: la plataforma no modifica logotipos existentes |
| B16 | Modificar una copia cuyo original ya está autorizado: no se puede | `Usp_VerificaModRecos:45-53` | `'…el logotipo origen está autorizado'` | No aplica (ídem) |
| B17 | Al modificar un logotipo N/M, el cambio (medidas, tipo, posiciones, contorno) se **replica** a sus recodificaciones de la misma raíz y las regresa a Solicitado | `Usp_ReplicaModDeNvosRecod:25-57` | `UPDATE pvcatlogotipos SET … status='S' … where cve_logo=@LogoRecodificado` | Informativo |
| B18 | El buscador del NT para recodificar: TOP 200 de la sucursal **UNION ALL** TOP 100 de las demás, por clave o descripción `LIKE '%término%'`; estatus = último `pvcatlogstatus.TEst` | `Spu_solLogObtieneLogos:36-48` (vivo) | `lo.cve_sucursal = @sucursal UNION ALL … lo.cve_sucursal <> @sucursal` | `/erp/logotipos/buscar` (= `/api/v1/…`) lo replica en SELECT, ordenado por `fechagen DESC` |
| B19 | Acciones 2/5/6 del mismo SP: TOP 300 sólo de la sucursal | `Spu_solLogObtieneLogos:23-31` | `lo.cve_sucursal = @sucursal` | «Ver las sucursales» → tocar una enseña sus digitalizaciones |
| B20 | Los altas web no recodifican: `spu_Pedidos_PersonalizadoWeb_Crear` y `Usp_InsPedidoPv` insertan logotipos `tipo='N'` con `logo_recod=''` | SP vivos | `'' as logo_recod` / `'N'` | La recodificación sigue necesitando `Spu_SolLogGeneraRecodificacion` (escritura, Sistemas) |

### Estado de las brechas de §e

| # | Estado al 2026-10-18 |
| --- | --- |
| G1 | **Cerrada con bridge**: la dueña sale de `cve_sucursal` en vivo; sin bridge sigue el índice de NORTE y se dice |
| G2 | **Cerrada con bridge**: el buscador vivo trae dueña, estatus, tipo de alta, tipo y lista negra de las 108 sucursales |
| G3 | Cerrada (16-oct, `evaluarRecodificacion`) |
| G4 | B9/B14 avisados; B4 cerrada (16-oct) |
| G9 | **Abierta**: sin escritura al NT |
| — | **Hallazgo**: `/api/v1/*` contesta 401 al navegador en modo `directo` (el de producción): la ficha del 16-oct nunca llegaba viva. Ahora las tres de logotipos también viven en `/erp/logotipos/*` (sin llave con `ERP_BRIDGE_LEGADO_SIN_LLAVE=1`) |
