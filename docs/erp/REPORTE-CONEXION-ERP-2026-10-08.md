# Si hoy se conectara al ERP, ¿llegaría el pedido completo? — 2026-10-08

Para Diego. Arriba, el veredicto en claro; abajo, el detalle columna por columna para Sistemas.
Base: el JSON que arma «Simular envío al punto de venta» (`armarPedidoPv`, corrido sobre el
pedido de prueba de las evals: logo nuevo bordado + 3 tallas + digitalización; salida de
`scripts/matriz-pedido-pv.ts`), la definición viva de `Usp_InsPedidoPv`
(`docs/erp/Usp_InsPedidoPv.vivo.sql`) y consultas de solo lectura al ERP de hoy (columnas reales
de las tablas, logotipos PB366–PB369 dados de alta por el SP y pedidos/logotipos recientes
capturados en mostrador).

---

## 1. Veredicto

1. **No: si se conecta hoy, entra el logotipo pero NO el pedido.** El SP sólo tiene vivo el
   bloque del logotipo; los seis bloques del pedido (2.1–2.6) están comentados.
2. **Lo que sí entra hoy:** el alta del logotipo (`pvcatlogotipos`, `pvcatlogstatus`,
   `pvlogoautorizacion`, `pvlogoobserv`, `pvcatlogohil`) con clave PB, descripción, medidas,
   tamaño, clave de tamaño, tela, hilos y celular/correo. Ya lo probó Sistemas (PB366, PB368).
3. **Hallazgo nuevo y grave:** aunque Sistemas descomente esos bloques, **no corren**: escriben
   en una columna `id_pedido` que **no existe** en ninguna tabla del pedido. En el ERP el pedido
   se identifica con `serie` + `folio` (folio tipo `P` de `pvcatsucfolio`; PRUEBAS va en
   PB-10547), y `pvpeddigit` no tiene `ref_logo`/`cve_logotipo`: la columna real es `logo`.
4. **La imagen del logotipo NO llega por ningún camino hoy.** El SP sólo pone la fecha
   (`FechaImagen`); el JPG nunca viaja en el JSON. El ERP lee la imagen de una carpeta
   (`<sucursal>\<clave>.jpg`) que se llena con un POST a un servicio interno («Logotipos») cuya
   dirección no tenemos. La plataforma ya produce el JPG correcto; falta a dónde mandarlo.
5. **Del lado de la plataforma el JSON está completo y cuadrado** (montos del servidor, IVA 16 %,
   Σ renglones = subtotal, ligas `ref_logo`): de las 68 columnas verdes, 66 salen llenas. Lo que
   falta es del SP, de la carpeta de imágenes y de unas cuantas columnas que el ERP llena y el
   JSON no trae (folio, fecha de entrega, número de partida).

---

## 2. Tabla por tabla

Leyenda: ✅ conectado y verificado · ⚠️ conectado con riesgo · ❌ falta.
«Verificado» = el SP vivo lo inserta y se comprobó contra un registro real (PB366/PB368) o contra
el tipo real de la columna.

### 2.1 `pvcatlogotipos` — el logotipo nuevo (bloque ACTIVO)

| Columna | De dónde sale en la plataforma | Ejemplo | Estado | Quién |
|---|---|---|---|---|
| cve_logo | El SP: serie + consecutivo `L` de `pvcatsucfolio` (PRUEBAS = PB) | PB370 | ✅ | — |
| descripcion | Captura en el cierre / paso 3 (`logotipos.ts`), ≤60 | «Logo de prueba» | ✅ | plataforma |
| cve_cte | `general.cve_cte` = clave NT del cliente (sin alta → pendiente) | C000123 | ✅ | plataforma |
| cve_sucursal | `general.cve_sucursal` = PRUEBAS fijo | PRUEBAS | ✅ | — |
| agente / qgenera | JBARRIOS fijo (`AGENTE_FIJO`, `USUARIO_DEL_ERP`) | JBARRIOS | ✅ | Diego (cuando haya agentes reales) |
| ancho / alto | cm a 1 decimal (`cmDelErp`) | «5.7» / «5.6» | ⚠️ el SP lo convierte a DECIMAL(10,2) y queda «5.70»; mostrador guarda «5.7» | Sistemas |
| tamano | `derivarTamano` → nombre del ERP | Chico | ✅ igual que mostrador | — |
| cve_tamano | `armarAltaDelLogotipo` | LG001A | ✅ | — |
| codigo_digit | `pvcatborimp_codigo` por técnica × tamaño | LG012A | ✅ | — |
| cve_tipotela / ITEMNMBR | Tela de muestra elegida (paso 3 o cierre) | TEALG100BORUARE / BLCSML0A2238D | ✅ | plataforma |
| num_hilos | Conteo de hilos (1–12) | 1 | ✅ | — |
| tipo_logo | Técnica en texto | Bordado | ✅ | — |
| fechagen, FechaImagen | El SP: GETDATE() | — | ✅ | — |
| tipo, status, cve_tipo, cve_medida, puntadas… | El SP: constantes | — | ✅ coinciden con mostrador | — |
| FechaIniVig, OpcionTamano | **No las llena el SP** (mostrador sí) | null | ⚠️ | Sistemas |

### 2.2 `pvcatlogstatus` (ACTIVO) — Sucursal, cve_logo, Estatus 'N', Fecha, TEst 'S': ✅

### 2.3 `pvlogoautorizacion` (ACTIVO)

| Columna | Origen | Ejemplo | Estado |
|---|---|---|---|
| Sucursal, cve_logo | general / mapa del SP | PRUEBAS / PB370 | ✅ |
| Celular | Teléfono del cliente, 10 dígitos; sin celular → 0 | 8331234567 | ✅ |
| Correo | Correo del cliente; «NO TIENE», «S/C»… → vacío | compras@empresa-ejemplo.com | ✅ |
| Dex_Status | El SP | — | ✅ |

### 2.4 `pvlogoobserv` (ACTIVO)

| Columna | Origen | Estado | Quién |
|---|---|---|---|
| cve_sucursal, cve_logotipo | general / mapa del SP | ✅ | — |
| observaciones | El SP escribe fijo «--#-- CAPTURADO: PVIA» | ⚠️ se pierde la observación del logotipo y no lleva fecha | Sistemas |

### 2.5 `pvcatlogohil` (ACTIVO) — cve_sucursal, cve_logo, cve_color (`cveColorDelErp`), num: ✅

### 2.6 `pvpedidos` — encabezado (bloque 2.1, COMENTADO)

| Columna | Origen | Ejemplo | Estado | Quién |
|---|---|---|---|---|
| serie / folio | **No viaja.** El ERP lo saca de `pvcatsucfolio` tipo `P` | — | ❌ el SP usa `@id_pedido`, columna que no existe | Sistemas |
| cve_sucursal, cve_cte, agente, qgenera, mc, plazo, cve_lp | Plataforma | PRUEBAS / C000123 / JBARRIOS / N / CONTADO / MENUDEO | ❌ comentado (dato listo) | Sistemas |
| subtotal / iva / total | Servidor; IVA 16 % a 4 decimales | 11435.31 / 1829.6496 / 13264.96 | ❌ comentado (dato listo y cuadrado) | Sistemas |
| facturado | null | null | ❌ comentado | Sistemas |
| monto_apartado | Anticipo, >0 y ≤ total | 6632.48 | ❌ comentado (dato listo) | Sistemas |
| fechagen, status, tipo_cte, cve_iva, ivaincluido, **fechaent**, comentario, contacto, ord_compra, origen, TipoPed | **No están en el JSON ni en el SP** | — | ❌ el pedido quedaría sin fecha de entrega ni estatus | Sistemas decide cuáles pone el SP |

### 2.7 `pvpedmod` — prendas y servicios (bloque 2.3, COMENTADO)

| Columna | Origen | Ejemplo | Estado | Quién |
|---|---|---|---|---|
| cve_sucursal | PRUEBAS | PRUEBAS | ⚠️ el WITH la declara VARCHAR(5): «PRUEB» | Sistemas |
| serie / folio | — | — | ❌ `@id_pedido` no existe | Sistemas |
| num_part | **No viaja** | — | ❌ sin él no se liga prenda ↔ bordado ↔ texto | Sistemas + plataforma |
| clave, talla, cantidad, preciou, cve_lp, xsurtir | Plataforma (precio vivo IV00108 sin IVA) | BAISTCBA6830U / 40 / 16 / 344.83 / MENUDEO / 16 | ❌ comentado (dato listo) | Sistemas |
| cant_almpt | Existencia ALM PT (bridge) | 5 | ⚠️ si el ERP no responde va null | ERP |
| iva, total, SKU, ivaincluido | No viajan (mostrador los llena) | — | ❌ | Sistemas |

### 2.8 `pvPedKitLog` — bordados (bloque 2.4, COMENTADO)

| Columna | Origen | Ejemplo | Estado | Quién |
|---|---|---|---|---|
| serie / folio / num_part | — | — | ❌ | Sistemas |
| clave, cantidad, cve_lp, preciou, total | Plataforma | BAISTCBA6830U / 29 / MENUDEO / 38.79 / 1124.91 | ❌ comentado (dato listo) | Sistemas |
| **logo** (clave del logotipo) | `ref_logo` (nuevo) o `logo` (existente) | — | ❌ el SP escribe la clave del logo en `cve_logotipo` y tira los logotipos existentes (JOIN interno). En el ERP real `logo` = GL6829A y `cve_logotipo` = LG001A | Sistemas |
| cve_logotipo (tamaño LG00xx) | `claveLgDelBordado` | LG001A | ❌ el SP no lee esa llave | Sistemas |
| cve_posic / cve_linea / cve_sublinea | Posición completa del ERP | ÑB / 08 / 03 | ❌ comentado (dato listo) | Sistemas |

### 2.9 `pvpednombre` — textos bordados (bloque 2.5, COMENTADO)

| Columna | Origen | Estado | Quién |
|---|---|---|---|
| nombre / depto / texto3 | Renglones 1–3 del texto | ⚠️ la columna real es **varchar(50)**; hoy se permiten 100 → un texto de 51+ truena la transacción | plataforma (topar a 50) + Sistemas |
| cve_colorn/d/t3, cve_letran/d/t3 | `colorDelErp` / `letraDelErp` | ❌ comentado (dato listo) | Sistemas |
| (precio del texto) | Se cobra en el subtotal; la tabla no tiene precio | ⚠️ falta en qué renglón viaja | Sistemas |

### 2.10 `pvpedobserv` — entrega a domicilio (bloque 2.2, COMENTADO)

Todas las columnas de domicilio salen de la captura validada contra el CP y los largos reales:
❌ comentado (datos listos). Riesgo: con «recoger en sucursal» el JSON manda `null` y el SP, como
está, insertaría un renglón vacío → Sistemas debe condicionar el INSERT. Las observaciones del
pedido no viajan.

### 2.11 `pvpeddigit` — digitalización (bloque 2.6, COMENTADO)

| Columna | Origen | Estado | Quién |
|---|---|---|---|
| serie / folio | — | ❌ `@id_pedido` | Sistemas |
| logo | ref_logo → clave nueva | ❌ el SP inserta en `ref_logo` y `cve_logotipo`, **columnas que no existen**; la real es `logo` | Sistemas |
| (cobro) | Renglón DIGITALIZACIO de pvpedmod | ✅ del lado plataforma | — |

**Matriz de 68 columnas verdes:** 66 salen llenas en el JSON; 1 la ignora el SP
(`pvPedKitLog.cve_logotipo`); 0 pendientes de la plataforma en el pedido de prueba
(`listoParaEnviar: true`). `docs/erp/matriz-columnas-pedido-pv.json` hay que regenerarla
(`npx tsx scripts/matriz-pedido-pv.ts`).

---

## 3. La imagen del logotipo

**Cómo la ve el ERP** (`conocimiento/logotipo/02-almacenamiento-y-formato.md`): la imagen no
vive en la base, vive en una carpeta por sucursal: **`<cve_sucursal>\<cve_logo>.jpg`** (ej.
`PRUEBAS\PB370.jpg`); la pantalla la abre con `ObtenerRutaLogotipo(...)` (`LogotipoItem.cs:86`).
El nombre del archivo es la liga. Llega ahí con un `POST multipart` al servicio interno
`"Logotipos"` de `SRest.ObtieneURl` (`AccionesLogotipos.cs:151-163`; campos `fileToUpload`,
`Sucursal`, `sucursalLogo`, `NombreLogo`, `logosOriginal`), dentro de la misma transacción del
alta en mostrador. `FechaImagen` sólo es la fecha.

| Paso | Dónde | Estado |
|---|---|---|
| 1. El cliente sube la foto (tablet o QR) | Paso 3 / `/logotipo` | ✅ |
| 2. Recorte, fondo limpio, medida en cm | estudio + compilador | ✅ |
| 3. Elección con el circulito | `arteAlNtDe` (`src/lib/imagen-al-nt.ts`) | ✅ |
| 4. JPG opaco sobre blanco, lado mayor 350 px | `imagenParaElNTDesde` (`src/lib/alta-nt/imagen.ts`) | ✅ |
| 5. El JPG viaja en el JSON de `Usp_InsPedidoPv` | — | ❌ el SP no recibe imagen |
| 6. El JPG viaja al servicio «Logotipos» | `PuertoHttp` (`src/lib/alta-nt/puerto.ts`) | ⚠️ el código existe pero apunta a una fachada `/logotipos/alta` que no existe y es del camino anterior |
| 7. Queda como `PRUEBAS\PB370.jpg` | servicio interno del ERP | ❌ |
| 8. La pantalla del ERP la muestra | ERP | ❌ PB366/PB368 están sin imagen |

**Ya sabemos a dónde va (dato de Diego, 2026-10-08):** el servicio «Logotipos» es
**`http://172.16.0.17/ServiciosPHP/SolicitudLogotipos.php`**, en la red interna. Todavía no
sabemos sus campos exactos, si pide autenticación, si el bridge lo alcanza ni si es el mismo que
usa la venta web para `LOGOURL`: está preguntado a Sistemas en `docs/PETICION A SISTEMAS.md`,
sección «2026-10-08 (3)». No se ha llamado; la plataforma no le envía nada todavía.

**Qué falta:**
1. **Sistemas:** confirmar campos, autenticación y alcance desde el bridge del servicio PHP de
   arriba (o permiso de escritura en la carpeta).
2. **Sistemas:** que el SP devuelva el mapa `ref_logo → cve_logotipo` (hoy sólo la primera y la
   última clave), como ya lo hace el SP de la venta web (ver la actualización al final).
3. **Plataforma:** al contestar el SP, subir cada JPG como `<sucursal>\<cve_logo>.jpg` por el
   bridge, con reintento y aviso. Alternativa más segura: que el SP reciba el JPG en base64 y
   Sistemas lo escriba dentro de la misma transacción, como mostrador.

---

## 4. Lo que bloquea el envío real, en orden

1. **Sistemas — reescribir los bloques 2.1–2.6**, no sólo descomentarlos: `serie`/`folio` del
   consecutivo `P` de `pvcatsucfolio` en vez de `@id_pedido`; en `pvpeddigit` insertar en `logo`.
2. **Sistemas — `num_part`** en pvpedmod, pvPedKitLog y pvpednombre.
3. **Sistemas — pvPedKitLog:** `logo` = clave del logotipo, `cve_logotipo` = LG00xx, LEFT JOIN
   para no perder logotipos existentes.
4. **Sistemas + plataforma — la imagen:** URL del servicio «Logotipos» + mapa
   `ref_logo → cve_logotipo`; la plataforma sube el JPG en cuanto exista la puerta.
5. **Sistemas — `cve_sucursal VARCHAR(5)` → 15** en los WITH.
6. **Sistemas/Diego — encabezado:** `fechaent`, `status`, `fechagen`, `tipo_cte`, `cve_iva`,
   comentario.
7. **Plataforma — topar textos bordados a 50** (columna real `varchar(50)`).
8. **Sistemas — pvpedobserv sólo si hay domicilio**, con las observaciones del pedido.
9. **Sistemas — menores del logotipo:** ancho/alto como texto, observación con fecha,
   `FechaIniVig`/`OpcionTamano`.
10. **Sistemas — dónde viaja el cobro del texto bordado y de las cintas.**

---

## 5. Actualización: el pedido web como plantilla

**Lo que cambia, en claro.** El pedido de la página web de UNITAM ya entra al ERP todos los días
por su propio SP, `spu_Pedidos_PersonalizadoWeb_Crear` (último pedido WE-14554 hoy, 15,435 desde
2019). Ese SP ya hace bien, y en una sola transacción, justo lo que en `Usp_InsPedidoPv` está
comentado y roto. Entonces a Sistemas no hay que pedirle que *invente* los bloques 2.1–2.6: hay
que pedirle que los **copie** del SP web, con ocho ajustes. Copia del SP en
`docs/erp/spu_Pedidos_PersonalizadoWeb_Crear.vivo.sql`; la petición línea por línea, en
`docs/PETICION A SISTEMAS.md` sección «2026-10-08 (3)».

**Qué trae resuelto el SP web** (lo que hoy está ❌ en §2):

- **Folio del pedido** con la serie `'P'` de `pvcatsucfolio`, y si el mismo pedido llega dos
  veces no lo duplica (regresa «ya existe»). Adiós `@id_pedido`.
- **Encabezado completo:** estatus `'B'`, fecha de entrega = hoy + 3 días, `fechagen`,
  `tipo_cte`, `cve_iva`.
- **Número de partida** (`num_part` 001, 002…) que liga la prenda con su bordado y su texto.
- **Bordados bien puestos:** `logo` = la clave del logotipo, `cve_logotipo` = la clave de tamaño
  LG00xx; entran logotipos nuevos y existentes.
- **Textos** en `pvpednombre`/`pvpednommod`, ligados a su prenda, y cobrados con un renglón
  `LG006A` en `pvPedKitLog` (esto contesta en buena parte el #18 de la petición).
- **Dirección** de entrega o sucursal de recolección, según el caso.
- **Digitalización** en la columna real `logo` de `pvpeddigit`.
- **Todo o nada:** si algo falla, se deshace todo y regresa el error con su línea.
- **Regresa la clave de cada logotipo nuevo** para que la aplicación suba su imagen.

**Lo que NO hay que copiar** (porque el web es otro canal):

1. Sucursal y agente fijos de la web → aquí van los del JSON (hoy PRUEBAS / JBARRIOS).
2. El folio que trae Magento → aquí lo toma el SP del consecutivo, con candado.
3. La traducción de posiciones del diseñador web → aquí la posición ya viaja exacta
   (`cve_posic`/`cve_linea`/`cve_sublinea` del catálogo del ERP).
4. Las claves «WL» que inventa el llamador → aquí, folio `'L'` de la sucursal, como ya hace.
5. Sólo «Chico/Grande» → aquí Chico, Mediano y Grande, como mostrador.
6. El IVA de 8 % mal calculado como 80 % → aquí 16 % fijo, montos del servidor.

**La imagen:** ya tenemos el destino, `http://172.16.0.17/ServiciosPHP/SolicitudLogotipos.php`
(ver §3). Falta que Sistemas confirme campos, autenticación y si el bridge lo alcanza.

**Cómo verificarlo cuando Sistemas lo haga:** correr el pedido de prueba con «Simular envío» →
enviar a PRUEBAS → en el ERP, `pvpedidos` con serie/folio y `status = 'B'`, `pvpedmod` con
`num_part` 001…, `pvPedKitLog` con `logo` = PBnnn y `cve_logotipo` = LG001A, `pvpeddigit.logo`
= PBnnn, y la respuesta del SP con un renglón por logotipo.
