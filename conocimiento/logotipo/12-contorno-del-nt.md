# 12 · El contorno del NT: sistema de coordenadas, tope de 8 y cómo mandarlo

Investigado el 2026-10-23 sobre el código del NT (`Documents/NT-ventas`) y la base viva
(172.16.0.12, `UNITAM`, solo SELECT). Completa a `01-marcado-de-puntos.md`, que dejaba abierto
«sin el tamaño del lienzo no se pueden reproyectar»: aquí se cierra con datos de la tabla.

Marcas: **[V]** verificado en código o en la base, con cita; **[I]** inferido de los datos.

---

## 1. Dónde vive

| Objeto | Qué es | Cita |
|---|---|---|
| `pvuPuntContornoImgLogo` | **Tabla**, no SP. Columnas: `cve_logo varchar(15)`, `LinIniX/LinIniY/LinFinX/LinFinY smallint`, `Fecha datetime`, `Usuario varchar(20)`, `Aro numeric(8,2)`. **Sin `cve_sucursal` y sin columna de orden.** 2 480 866 filas. | `sys.columns` [V] |
| `spu_pvuPuntContornoImgLogo_Ins(@pPartidas XML, @pCveLogotipo)` | Alta. Lee `Partidas/Partida@LinIniX,@LinIniY,@LinFinX,@LinFinY,@Aro,@Usuario`, **borra** el contorno anterior de la clave y lo inserta. Luego **propaga** el mismo contorno a la raíz y a los hermanos de la misma sucursal (ver §5). | `OBJECT_DEFINITION` [V] |
| `spu_pvuPuntContornoImgLogo_Sel(@pLogotipo)` | Lectura `WHERE cve_logo = @pLogotipo`, **sin ORDER BY**. | [V] |
| `spu_ContornoLogotipo_Del(@pClaveLogo)` | Borra salvo `Usuario = 'OUTSOURCING1'`. | [V] |
| `spu_LimitePuntosManualMed_Sel` | `select 8 Puntos`. **Es la fuente del tope de 8.** | [V] |

Quién llama al `_Ins` (todos con `@xmlContorno`): `Spu_SolLogInsertaNvoLog` (alta),
`Spu_SolLogModificaLogotipo(v2)`, `Spu_SolLogActualizaSoliNueva(v2)`, `Usp_ReplicaModDeNvosRecod`
(replica a las recodificaciones) y, por `InsertaNvoLog`, `Spu_SolLogGeneraRecodificacion`. [V]
Quién lo lee: `spu_Pedidos_Sel` (recordset de contorno por `pvpedkitlog.logo`),
`spu_pvCatLogotiposContorno_Grd`, `LogosRepository.ObtienePuntosMargenImg` (`LogosRepository.cs:604-622`). [V]

## 2. El tope de 8 puntos

- `spu_LimitePuntosManualMed_Sel` devuelve `8` → `ManualMedidasRepository.ObtieneLimitePuntos()`
  (`ManualMedidasRepository.cs:200`) → `ManualMedidasEditor.LimitePuntos()` (`:2772`) → se escribe
  en `uiTxtTopePuntos` (`UscManualMedidas.cs:82`, `UscCalcMedidasLogotipo.cs:58`). El diseñador
  también lo trae en `"8"` (`UscCalculaMedidas.Designer.cs:295`). [V]
- El clic sólo agrega vértice si `Points.Count + 1 <= TopePuntos` **o** si cierra el polígono
  (`UscCalculaMedidas.cs:254`). Alcanzado el tope, el único clic válido es el de cierre. [V]
- Por eso **un polígono capturado en el NT tiene ≤ 8 vértices = ≤ 8 segmentos**. En la tabla,
  desde 2026-01-01: 98 135 de 99 564 logotipos (98.6 %) tienen ≤ 8 segmentos; los de más vienen
  de otros caminos (`OUTSOURCING1`, años viejos). Distribución: 4 (42 %), 6, 5, 7, 8. [V]
- Ojo: los clics dobles generan **segmentos de largo cero** (`BS3161`: `400,215→400,215`), y cuentan
  contra el tope. [V]

## 3. El sistema de coordenadas

**Unidad: píxel del lienzo de pantalla (`PictureEditAros`), entero, origen arriba-izquierda, Y hacia
abajo.** No es píxel del archivo de imagen. [V] (`XMLPartidasContorno`, `LogosRepository.cs:593-596`:
`Math.Round(item.PuntoInicial.X)` del `MouseEventArgs.Location`, `UscCalculaMedidas.cs:249`.)

**Escala: `holgura(aro)` píxeles por centímetro** (`ManualMedidasEditor.cs:1349-1366`): [V]

| Aro (cm) | 5.5 | 8.5 | 11 | 13 | 28 | otro |
|---|---|---|---|---|---|---|
| px/cm | 50 | 35 | 32 | 32 | 17 | 0 (no mide) |

- Medida: `ancho = (xMax − xMin) / holgura`, `alto = (yMax − yMin) / holgura`, **truncado** a un
  decimal, sobre los vértices (`:1800-1811`). [V] Comprobado en la base: en 17 382 logos con
  contorno desde 2026-09-01, `pvcatlogotipos.ancho` = truncado(ancho del contorno / holgura) ±0.1 en
  15 074 (87 %); el alto en 69 % (el alto se corrige a mano más seguido). [V]
- Ejemplos: `BS3938` aro 13: caja x 117–381, y 133–359 → 264/32 = 8.25 → **8.2**, 226/32 = 7.06 →
  **7.0**; en `pvcatlogotipos` 8.2 × 7.0. `BL9507` aro 8.5: 246/35 = **7.0**, 46/35 = **1.3**; en el
  catálogo 7.0 × 1.3. `AL4052` aro 13: 258/32 = **8.0**, 260/32 = **8.1**; catálogo 8.0 × 8.1. [V]

**El aro está centrado en el lienzo**: círculo de diámetro `aro × holgura` en
`(W/2 − d/2, H/2 − d/2)` (`:1394-1422`); el 28 es rectángulo redondeado de `28×17 = 476` por
`27×17 = 459` px (`:1424-1429`). [V]

**El lienzo mide 500 px de ancho y el centro es (250, ~247).** [V/I]
- El consumidor que interpreta posición absoluta, `ValidaMedida(…, logo, item)`, **fija el centro en
  `500 / 2`** para X y para Y (`ManualMedidasEditor.cs:616, 637, 658`) y revisa que cada vértice
  quede dentro del círculo de la POSICIÓN (`Diametro × holgura(Diametro) / 2`). [V]
- En los datos (desde 2026-01-01) la moda del centro de la caja del contorno es `cx = 250`
  exacto y `cy` entre 243 y 250; desde 2026-09-01, 75 % de los logos tienen `|cx − 250| ≤ 10` y
  65 % `|cy − 243| ≤ 10`. [V] El diseñador declara 667 × 615 (`UscCalculaMedidas.Designer.cs:354`),
  pero en ejecución el control mide ~500 × ~490 (escalado de la ventana). [I]
- La imagen se coloca **centrada**: se ajusta a 350 px de lado (`NuevoTamanoImg(350)`,
  `UscCalcMedidasLogotipo.cs:74`) y se pone en `((W − w)/2, (H − h)/2)` (`:75-77`); si el logo ya tenía
  posición guardada, en `pvuPosicionesLogotipos.LocX/LocY` (`:83-86`). [V]
- **Recortar** deja la imagen exactamente en la caja de los vértices: `rec = (xMin, yMin, w, h)`
  (`Crop`, `:2495-2522`; `CropPedido`, `:2525-2553`). Por eso `LocX/LocY` coincide con `(xMin, yMin)`
  del contorno (`BS3161` 95,214 = 95,214; `AL4052` 124,125 = 124,125). [V]

**Coordenadas negativas o > 500.** Existen (−595 … 699) y salen de aros que no están en la tabla de
holgura (20, 27, 36, 38 → holgura 0, impresos/vinil que miden por área) o de imágenes arrastradas fuera
del lienzo. Con aro de la tabla, los máximos recientes quedan en 0…500. Nosotros no debemos emitirlas:
se recorta a `[0, 499]`. [V datos / I causa]

**Orden de los segmentos.** Uno por clic, en el orden en que se marcaron; el último se cierra sobre el
primero (`lLast.PuntoFinal = lFirst.PuntoInicial`, `UscCalculaMedidas.cs:263-266`). Sentido libre
(horario o anti, lo decide la mano). Como la tabla no tiene columna de orden y el `_Sel` no ordena,
**el polígono se reconstruye encadenando `LinFin → LinIni`**, no por orden de fila. [V]

**El Aro de la fila** = aro con que se capturó (`XMLPartidasContorno`, `:579-587`; para impreso/vinil,
el ancho del área). El NT lo usa para pedir recaptura si el aro de captura es mayor que el diámetro de
la posición (`UscImagenPrendaPosicion.cs:546-556`). [V]

> Rareza del NT, no la copiamos: `ValidaMedida` escala con la holgura del diámetro de la POSICIÓN,
> no con la del aro de captura (`:613-616`). Coincide sólo cuando ambos usan 32 px/cm (11 y 13).

## 4. La transformación de nuestras coordenadas a las del NT

Nuestro contorno (`logo-imagen.ts:1040`, `segmentos: segmentosDe(contorno)`) ya está en **px del
lienzo de trabajo de 350** (`LADO_DEL_ERP`, `logo-imagen.ts:176`), encajado, y su medida sale con la
misma holgura (`medidasDe`, `logo-compilador.ts:166-177`). Le falta UNA cosa: **no está colocado en el
lienzo de 500**; su origen es la esquina de la imagen, no la del lienzo. Con `x ∈ [0, 350]` el NT ve el
logo cargado a la izquierda y `ValidaMedida` lo marca fuera del círculo.

Transformación (traslación pura; la escala ya es la del NT):

```
caja = cajaDe(vertices)                       // logo-compilador.ts:146
X = round(x − caja.x + 250 − caja.ancho / 2)
Y = round(y − caja.y + 250 − caja.alto  / 2)
X, Y = clamp(·, 0, 499)
```

Con eso: centro de la caja = (250, 250), el que usa `ValidaMedida`; ancho/alto en px = cm × holgura,
así que el NT recalcula exactamente la medida que declaramos; y la imagen que mandamos (el PNG recortado
a la tinta, margen cero) es la caja de los vértices, igual que tras **Recortar** en el NT (`LocX/LocY =
xMin/yMin`).

## 5. Reducir a ≤ 8 vértices que ENVUELVAN el logotipo

Hoy `MAX_VERTICES = 30` (`logo-trazo.ts:413`). Diseño:

1. `contornoDe(mascara, 8)` (`logo-trazo.ts:431`): Douglas-Peucker con tolerancia ×1.25 hasta ≤ 8, y
   `cuerdasAfuera` empuja cada cuerda hacia afuera para no cortar tinta, sin salir de la caja (la
   medida no cambia). Ya conserva la silueta cóncava cuando cabe en 8.
2. **Garantía dura** (el bucle actual para en `tol ≥ m.ancho` y puede quedar > 8): si sigue > 8, se toma
   el **casco convexo** y se le quitan aristas en forma voraz: quitar la arista `e_i` = prolongar
   `e_{i−1}` y `e_{i+1}` hasta su cruce; se elige la que menos área agrega, **sólo si el cruce cae dentro
   de la caja** (la medida no cambia). Repetir hasta ≤ 8. El resultado contiene al casco, luego a toda la
   tinta.
3. Si ninguna arista se puede quitar sin salir de la caja: la caja (4 vértices). Siempre válida.
4. Quitar vértices repetidos y colineales (evita los segmentos de largo cero que el NT sí guarda).
5. Encaje → traslación de §4 → `segmentosDe` → `xmlDeContorno`.

Prueba mínima: una estrella de 16 puntas, un texto de una línea, un logo de 3 piezas sueltas y un
círculo: ≤ 8 vértices, 100 % de la tinta dentro, caja idéntica a la de 30 vértices.

## 6. Dónde engancharlo y las recodificaciones

**Hoy el pedido no manda contorno.** `Usp_InsPedidoPv` (v4.3, `docs/erp/Usp_InsPedidoPv.vivo.sql:72-157`)
da de alta `pvcatlogotipos`, `pvcatlogstatus`, `pvlogoautorizacion`, `pvlogoobserv`, `pvcatlogohil` y
posiciones, pero **no llama a `spu_pvuPuntContornoImgLogo_Ins`**. Y la recodificación lo llama con
`@xmlContorno = NULL` (`:266-270`), así que el recodificado nace **sin puntos**. [V] El NT, al ver un
logo con `Puntos.Count == 0`, pide capturarlos a mano (`UscPersonalizacion.cs:779`,
`UscImagenPrendaPosicion.cs:613-615`). [V]

(El camino aparte de alta por `Spu_SolLogInsertaNvoLog`, `src/lib/alta-nt/armar.ts:337` y
`logo-alta.ts:409`, sí arma `xmlContorno`, con los 30 vértices y sin la traslación de §4.)

**Recomendación: dentro del SP (v4.4), no en el bridge.**
- Es lo que hace el NT: el contorno se guarda dentro del mismo alta (`Spu_SolLogInsertaNvoLog` →
  `exec spu_pvuPuntContornoImgLogo_Ins @xmlContorno,@cve_logotipo`). Mismo lugar, misma transacción:
  si el pedido truena, no queda un contorno huérfano ni un logo sin contorno.
- El bridge no conoce la clave hasta que el SP regresa; hacerlo allá es una segunda escritura no atómica.
- JSON: `logotipos[].contorno = [{linIniX, linIniY, linFinX, linFinY}]` (+ `aro`), el SP arma el XML
  `Partidas/Partida` con `Usuario = @Qgenera` y llama `_Ins` por cada `m.cve_logotipo` de `@mapLogos`.

**¿Es seguro llamar `_Ins`?** Calcula la raíz = clave hasta su último dígito y sobrescribe raíz e hijos
`raíz[A-Z]%` **de la misma sucursal** (`spu_pvuPuntContornoImgLogo_Ins`, bloque «Insertar todos los hijos»). [V]
- Logo nuevo (`PB421`): raíz = `PB421`, hijos aún no existen → seguro.
- Recodificación de **otra** sucursal: `GeneraRecodificacion` con `MismaTienda = 0` crea una clave nueva
  del consecutivo de la sucursal destino → sin hermanos → seguro. [V]
- Recodificación de la **misma** sucursal (`AC152` → `AC152A`): sobrescribiría el contorno del original
  y de sus hermanas con el mismo contorno. Es el comportamiento del NT (por diseño comparten figura). [V]

**Recodificación correcta:** en el bloque de recodificación del SP, armar
`@xmlContorno` desde el original antes de `Spu_SolLogGeneraRecodificacion`:

```sql
SET @cXml = (SELECT LinIniX AS '@LinIniX', LinIniY AS '@LinIniY', LinFinX AS '@LinFinX',
                    LinFinY AS '@LinFinY', Aro AS '@Aro', @Qgenera AS '@Usuario'
             FROM dbo.pvuPuntContornoImgLogo WHERE cve_logo = @rLogo
             FOR XML PATH('Partida'), ROOT('Partidas'), TYPE);
```

y pasarlo en `@xmlContorno` en vez de `NULL`. Así el recodificado lleva los puntos del original,
como hace `Usp_ReplicaModDeNvosRecod`. La tabla no tiene sucursal; la clave del original es única
por serie de sucursal, así que `cve_logo = @rLogo` basta. [V/I] Para mostrarlos en la plataforma, el
bridge los puede leer con `spu_pvuPuntContornoImgLogo_Sel` y reconstruir el polígono encadenando
`LinFin → LinIni` (§3).

Si el original **no tiene contorno** (hay logos viejos sin filas), el recodificado nace sin él y el NT
lo pedirá; se declara en pantalla, no se inventa.

## Colocación de la imagen en el lienzo — CONFIRMADA (2026-10-23)

**Código (verificado):**
- La imagen se dibuja en un rectángulo `rec` del lienzo (`UscCalculaMedidas.cs:107`, `g.DrawImage(this.imagen, this.bo.rec)`).
- `rec` lo dimensiona la colaboradora con la barra (`ResizeImage`, `NuevoTamanoImg`: escala uniforme que cabe en un cuadro de `w`, `ManualMedidasEditor.cs:1901`) y lo arrastra con el mouse (`UscCalculaMedidas.cs:296-297`).
- Al inicio se centra en (W/2, W/2) con el ancho de la posición (`EstablecerMedidaImg`, `:1908-1937`). Por eso la escala de la imagen NO es fija: la pone la persona.
- Al recortar, `Crop` (`ManualMedidasEditor.cs:2495-2523`) corta la imagen a la caja de los puntos `[xMin..xMax]×[yMin..yMax]` y deja `rec = (xMin, yMin, w, h)`. La imagen que se guarda es esa caja.

**Fórmula:** en el JPG recortado de `POS/logos/<SUC>/<CLAVE>.jpg`, el píxel (i, j) es el punto del lienzo (xMin + i/k, yMin + j/k), con k = AnchoJPG / (xMax − xMin), uniforme en X y Y. La medida en cm sigue siendo (máx − mín) / holgura(aro).

**Verificación con datos reales** (12 logos de pvuPuntContornoImgLogo del 15–23 oct; PNG con el polígono encima en el scratchpad `colocacion-nt/`):
- En 7 de 12 el JPG ES el recorte: la razón ancho/alto del JPG = la de la caja de puntos (±1 %) y la escala es la misma en X y Y (EL3682, HL5875, KL3526, LH26538, LZ19691, ML7836, XA2383). El polígono cae sobre la tinta.
- En 5 de 12 el JPG es la foto original que subió la sucursal, sin recortar (1258×1324, 3308×1733…): su colocación dependió de la barra y del arrastre de la persona y no se puede reconstruir del JPG.
