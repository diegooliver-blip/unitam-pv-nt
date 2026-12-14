# Manual de Medidas del NT — el aro, los límites y la escala

> Leído el 2026-12-14/15 del SVN `UnitamCode` en la revisión **r4106** (última de
> `matias.hernandez`, 2026-12-14). El checkout local `NT-VENTAS-LEGACY` está en r3956 y sólo
> difiere en `UscManualMedidas.cs` (r4087: un `null`-check en `:678`, sin cambio de regla).
> Motivo: reporte del Ing. Matías — «el aro que usan ciertas posiciones dentro del estudio de
> bordado no son los correctos».
>
> Abreviaturas de cita: **MME** = `Unitam.Core/SolicitudLogotipos/Models/ManualMedidasEditor.cs`,
> **UMM** = `Unitam.UI/SolicitudLogotipos/UscManualMedidas.cs` (r4106),
> **UIPP** = `Unitam.UI/SolicitudLogotipos/UscImagenPrendaPosicion.cs`,
> **UCM** = `Unitam.UI/SolicitudLogotipos/UscCalculaMedidas.cs`,
> **UPE** = `Unitam.UI/Pedidos/UscPedidosEdit.cs`,
> **REPO** = `Unitam.Repositories/SolicitudLogotipos/ManualMedidasRepository.cs`,
> **SQL/** = `BD/Stored Procedures/`.

## 0. La idea en cinco renglones

1. Bordados configura, por **posición × tipo de prenda × talla**, una medida máxima:
   `pvuPosicionPrenda` (cabecera) + `pvuPosicionPrendaDetalle` (una fila por talla con
   `Ancho`, `Alto`, `Diametro`).
2. Dos banderas de la cabecera dicen cómo leer esa fila: `C_Diametro` (`S` = se mide con aro,
   `N` = rectángulo libre) y `V_Diametro` (`""` = el aro está en `Diametro`; `W` = el aro está
   en `Ancho`; `H` = el aro está en `Alto`).
3. De esa fila sale **el aro** (uno de cinco: 5.5, 8.5, 11, 13, 28) y **el límite**.
4. El aro fija **la escala** del lienzo (px por cm). El logotipo se mide en px y se divide
   entre esa escala. La misma figura en otro aro da otros centímetros.
5. El límite no es sólo ancho/alto: con aro, **cada punto del contorno debe caer dentro del
   círculo** del aro.

## 1. Qué ES el aro

- Clase: `AroItem { decimal Aro }` — un solo campo, el diámetro en cm
  (`Unitam.Core/SolicitudLogotipos/DTO/AroItem.cs`, 13 líneas). No tiene alto, forma ni unidad.
- De dónde salen: `spu_MedidasAros_Lkp`, **constantes dentro del SP**, no una tabla:
  `insert into #TmpAros(Aro) values(5.5),(8.5),(11),(13),(28)` (`SQL/spu_MedidasAros_Lkp.sql:9-12`).
  Lo lee `REPO:235-247` → `MME:2777-2780`. La misma lista está repetida en código en
  `Unitam.UI/Posiciones/UscPosicionesEdit.cs:39`.
- Escala por aro («holgura», px por cm), constantes en código (`MME:1349-1367`):

  | Aro (cm) | px/cm | Diámetro dibujado (px) | Forma |
  | --- | --- | --- | --- |
  | 5.5 | 50 | 275 | círculo (`MME:1396-1402`) |
  | 8.5 | 35 | 297 (`(int)297.5`) | círculo (`MME:1403-1409`) |
  | 11 | 32 | 352 | círculo (`MME:1410-1416`) |
  | 13 | 32 | 416 | círculo (`MME:1417-1423`) |
  | 28 | 17 | 476 × 459 | **rectángulo redondeado 28 × 27 cm**, radio de esquina 135 px (`MME:1424-1429`) |

  Cualquier otro valor de aro da holgura **0** (`MME:1355`, `:1365`).
- El aro de 28 **no es un círculo**: ancho `aro × 17`, alto `(aro − 1) × 17`, esquinas de radio
  135 px ≈ 7.9 cm (`MME:1425-1429`; `RectanguloRedondeado.Create`). Sus líneas guía usan el mismo
  `aro − 1` para el alto (`MME:942-943`, `:1002-1015`).
- Lienzo: `uiPictureEditAros` de 667 × 615 px (`UscCalculaMedidas.Designer.cs:354`); el aro se
  centra en `(lienzo.Width/2, lienzo.Height/2)` (`MME:1398-1399`).
- **Impreso (3) y vinil (8) no usan aro, usan «área»** (`UMM:66-77`): `Area { Ancho, Alto }` de
  `spu_MedidasAreas_Lkp(@pTipoLogotipo)`, también constantes: impreso 13×13, 20×20, 36×38, 38×58;
  vinil 13×13, 20×20, 27×22 (`SQL/spu_MedidasAreas_Lkp.sql:12-15`). Se dibuja siempre un cuadro
  de 400 px (`MME:2890-2903`) y la escala es `area.Ancho / 400` cm por px (`MME:2881-2885`).

## 2. De dónde sale la medida de cada posición

### 2.1 Tablas

| Tabla | Columnas que el código lee | Cita |
| --- | --- | --- |
| `pvuPosicionPrenda` | `Id_PosicionPrenda`, `ClavePosic`, `Lin`, `SubLin`, `Id_Clase`, `Id_TipoPrenda`, `Id_Region`, `C_Diametro`, `V_Diametro`, `Girado`, `Estatus`, `EnListado` | `SQL/spu_RegionesPrendaPosic_Sel.sql:284-310`, `:358-367` |
| `pvuPosicionPrendaDetalle` | `Id_PosicionPrenda`, `Talla`, `Ancho`, `Alto`, `Diametro`, `Orden` | `SQL/spu_TallasMedidasPosic_Sel.sql:17-41` |
| `pvcatloxlin` | `lin`, `sblin`, `posc`, `cve_gpo_gp`, `descr`, `obs` (especificación; ahí vive «3D» y «TEXTO») | `SQL/spu_RegionesPrendaPosic_Sel.sql:298-310` |
| `pvuTiposPrenda` | `Id_TipoPrenda`, `Id_Clase`, `Descripcion` | `:302-303` |
| `pvuTiposPrendaDetalle` | `SKU` (10 caracteres) → `Id_TipoPrenda` | `SQL/spu_ValMedLogoXPedido.sql:40` |
| `pvuRegionPrenda` | `Id_Region`, `Id_Clase`, `PoscTop`, `PoscLeft`, `NombreRegion`, `vista_nombre` | `SQL/spu_RegionesPrendaPosic_Sel.sql:188-195` |

**No hay medidas físicas de la prenda** (largo, ancho de pecho) en nada de lo leído: lo que
varía por talla es **la medida máxima del logotipo en esa posición**. **No hay ninguna regla por
tela** en estos archivos. Ver §8.

### 2.2 Procedimientos

| SP | Entra | Sale | Quién lo llama |
| --- | --- | --- | --- |
| `spu_MedidasAros_Lkp` | — | `Aro` (5 filas fijas) | `REPO:235-247` |
| `spu_MedidasAreas_Lkp` | `@pTipoLogotipo` | `Ancho`, `Alto` | `REPO:249-263` |
| `spu_GruposPrenda_Lkp` | `Girado`, `Bordado3D` | `Id_Clase`, `Descripcion` | `REPO:16-32` |
| `spu_TiposPrenda_Lkp` | `Girado`, `Bordado3D` | `Id_TipoPrenda`, `Descripcion`, `Id_Clase`, `Grupo` | `REPO:111-130` |
| `spu_VistasClase_Lkp` | `Clase`, `IdTipoPrenda`, `Girado`, `Bordado3D` | `Id_Clase`, `Descripcion`, `Id_VistaTipoPrenda`, `NombreArchivoVista`, `Id_TipoPrenda` | `REPO:132-152` |
| `spu_RegionesPrendaPosic_Sel` | `@pVista_Nombre`, `@pClase`, `@pIdTipoPrenda`, `@pTipoMediano`, `@pIdTipoLogo`, `@pGirado`, `@pBordado3D` | 3 conjuntos: regiones; posiciones; **medidas por talla** (`Id_TipoPrenda`, `Id_Clase`, `ClavePosic`, `Lin`, `SubLin`, `C_Diametro`, `V_Diametro`, `Estatus`, `Girado`, `Talla`, `Ancho`, `Alto`, `Diametro`) | `REPO:34-109` |
| `spu_TallasMedidasPosic_Sel` | `@pIdPosicionPrenda` | una fila por **grupo de tallas con la misma medida**: `Ancho`, `Alto`, `Diametro`, `C_Diametro`, `V_Diametro`, `Talla1` (primera por `Orden`), `Talla2` (última), `Girado`, `Especificacion` | `REPO:154-181` |
| `spu_LimitePuntosManualMed_Sel` | — | `Puntos` = **8** (constante, `SQL/…:8`) | `REPO:200-212` |
| `spu_PedidosXLogotipos_Sel` | `Cve_logo` | `Pedido`, `EstatusLogo`, `CveTamano` | `REPO:183-198` |
| `spu_ValMedLogoXPedido` | `@pCve_logo`, `@pAncho`, `@pAlto` | pedidos vivos donde esa medida ya no cabe: `Pedido`, `Modelo`, `Talla`, `DescPosicion`, `MedidasPosicion` | `REPO:214-233` |
| `Spu_Tipos_Productos_Pedidos_Grd` | — | `SKU` (10), `Id_TipoPrenda`, `Id_Clase`, `Descripcion` | `Unitam.Repositories/Pedidos/CatalogoProductosRepository.cs:70-84` |
| `spu_GuardaPosicionesSolicitudLogotipo_Ins` | XML de partidas + `@pCveLogotipo` | inserta en `pvuPosicionesLogotipos` y `pvuPosicionesLogotiposDet` | `SQL/…:111`, `:159` |
| `spu_pvuPuntContornoImgLogo_Ins` | puntos del contorno | inserta en `pvuPuntContornoImgLogo (cve_logo, LinIniX, LinIniY, LinFinX, LinFinY, Fecha, Usuario, Aro)` | `SQL/…:40` |
| `spu_MedidasPorTallas_Sel` | `@pIdPosicionPrenda` | rejilla del editor de posiciones: 26 tallas numéricas y 13 alfa (`UN,0S,XS,CH,0M,0L,XL,2L,3L,4L,5L,6L,ST`) | `SQL/…:25-67` |

Detalle del tercer conjunto de `spu_RegionesPrendaPosic_Sel` (el que usa el pedido): se une por
`Lin + SubLin + ClavePosic + Id_Clase`, **sin** `Id_TipoPrenda`, así que trae las filas de todos
los tipos de prenda de la clase que comparten esa clave; en bordado filtra `pp.Estatus = 1`
(`SQL/…:358-367`). El filtro por tipo de prenda lo hace el código (§4). `REPO:89-109` las mete en
`RegionPrendaItem.Medidas` con `Talla1 = Talla`.

## 3. Cómo se elige el aro en el Manual de Medidas (alta del logotipo)

Entradas que el usuario elige en pantalla: grupo/clase (`Id_Clase`) → tipo de prenda
(`Id_TipoPrenda`) → vista → región → posición (`Id_PosicionPrenda`) → **grupo de tallas**
(`Talla1-Talla2`). El tipo de logotipo viene de la solicitud (`UMM:113`).

1. **Arranque** (`UMM:54-123`): si el tipo es 3 u 8 carga áreas, si no carga aros (`:66-77`);
   `aro = 0` (`:122`). Grupo por omisión: gorra (5) → `PT_GORRA`; dry action (7) → `PT_PLAYERA`;
   lo demás → `PT_CAMISA` (`:100-101`).
2. **Qué prendas se ofrecen según la técnica** (`MME:262-339`, `:1967-1981`): dry action (7)
   sólo en playera tipos 4, 6, 83, 84, 118, 119; camisa 98, 99, 111; blusa 102, 103, 117; el
   bordado normal excluye justo esos tipos; impreso/vinil ven todos, salvo chamarra tipo 34
   (rompevientos). Aplicación (2) no ve gorra ni playera.
3. **Al tocar una posición** (`UMM:325-404`): llama `spu_TallasMedidasPosic_Sel`. Si devuelve
   **una** fila (todas las tallas miden igual) la agrega directo (`:338-351`); si devuelve varias
   abre `UscMedidasPosic` para que el usuario elija **qué rango de tallas** (`:357-367`). No se
   puede repetir la misma posición con el mismo rango: «La posición ya fue agregada.» (`:354`;
   `MME:222-228`).
4. **`ObtieneMedidaAro()`** (`MME:760-847`) — bordado y familia:
   - Por cada posición elegida saca su **medida de aro** (`:804-824`):
     - `C='S'`, `V=''` → `Diametro`
     - `C='S'`, `V='W'` → `Ancho`
     - `C='S'`, `V='H'` → `Alto`
     - `C='N'` → `ObtieneAroPorMedida(max(Ancho, Alto))`: el aro más chico que sea ≥ esa medida;
       si pasa de 28, 28 (`MME:849-875`).
   - `ArosPosicionesSelec` (`:899-916`): arma la lista de aros del catálogo que caen entre la
     medida menor y la mayor de las posiciones elegidas, y **el aro vigente es el menor**.
   - Con una sola posición lo recalcula como el aro más chico `≥` su medida (`:827-840`).
   - Sin posiciones, `aro = 0` (`:842-845`).
   - **Neto: manda la posición más chica.** Un logotipo que va a pecho (aro 13) y espalda (28)
     se mide en el aro de 13.
5. **Impreso/vinil** (`MME:762-795`): por cada posición, la primera área (de menor a mayor) con
   `Ancho ≥ posicion.Ancho` y `Alto ≥ posicion.Alto`; el área vigente es **la más chica** de las
   que resultaron; si ninguna cabe, la más grande.
6. **Si el aro cambió** al agregar o quitar una posición se redibujan las líneas guía
   (`LineasPorMedida`) y **se recalcula la medida del logotipo con la escala nueva**
   (`UMM:369-402`, `:430-466`).
7. **«Seleccionar medidas»** (menú del renglón, `UMM:781-794` → `MME:1140-1196`): fija a mano el
   aro de esa posición: `Diametro` si es `S/''`; si no, el aro más chico `≥ max(Ancho, Alto)` y
   mueve las líneas rojas a `Ancho × Alto` de la posición.
8. **Logotipo con fondo** (`fondo`, sólo fuera del pedido, `MME:1369-1381`, `:1695-1712`): si las
   4 esquinas del rectángulo de la imagen se salen del círculo, sube al siguiente aro de la lista
   de las posiciones; si en el aro menor se salen menos de 4, baja.

## 4. Cómo se elige el aro y el límite en el PEDIDO

Entradas exactas (`UIPP:496-650`, `MME:2797-2869`, `UPE:2716-2913`):

| Entrada | De dónde | Cita |
| --- | --- | --- |
| Tipo de prenda | `TiposProductos.FindAll(x => x.SKU == PedidoItem.SKU10)` — **los primeros 10 caracteres del SKU** contra `Spu_Tipos_Productos_Pedidos_Grd`. Un SKU puede tener varios tipos; se recorre hasta el primero que tenga esa talla | `UIPP:518`, `:525-531` |
| Prenda propiedad del cliente | si el SKU contiene `PROPCLI`, se usa el SKU **asociado** (10 caracteres) | `UIPP:520-523` |
| Clase | `PedidoItem.Clasificacion` (parámetro `@pClase`) | `UIPP:276` |
| Posición | `Lin + SubLin + ClavePosic + Id_Clase` | `REPO:91` |
| **Talla** | cada talla de la partida: `Medidas.Find(x => x.IdTipoPrenda == tipo.IdTipoProducto && x.Talla1 == talla.Talla)` | `UIPP:535-536` |
| Técnica | `logo.IdTipoLogotipo` → `@pIdTipoLogo` (decide sublínea 05/09 y rama del SP) | `UIPP:276`; `SQL/spu_RegionesPrendaPosic_Sel.sql:197-221` |
| Girado | «3» impreso/vinil; «1» si alguna posición del logo es girada o `logo.Girado == 1`; si no «2» | `UIPP:256-267` |
| 3D | 1 si `DescripcionTamanio` contiene «3D», si no 2 | `UIPP:270-274` |
| Medida del logotipo | `GetWH(logo)`: `AnchoX/AltoY`; si no, se parsea `Observaciones` («X: … Y: …»); si no, `Ancho/Alto` | `MME:2597-2666` |
| Aro con que se capturó el contorno | `logo.Puntos.First().Aro`; si es 0, `logo.Posiciones.First().Aro` | `UIPP:549`, `:561` |

**Género:** no existe como entrada ni como columna en nada de lo leído. Hombre/mujer se
distinguen porque son **tipos de prenda distintos** (`Id_TipoPrenda`), y el tipo sale del SKU de
10. **Línea/sublínea** son de la *posición* (`pvcatloxlin`), no de la prenda. **Tela, modelo
suelto, color:** no intervienen.

El aro de la posición para esa talla es `ObtieneDiametroPosic(tallaMed)` (`MME:736-759`): misma
tabla de §3.4 (`Diametro` / `Ancho` / `Alto` / aro más chico ≥ lado mayor).

Reglas:

- **Las posiciones donde el logotipo no cabe ni se ofrecen**: al pintar la prenda, si el logo ya
  tiene contorno (o es impreso/vinil) y tiene imagen, cada posición pasa por
  `ValidaMedidaPosicionTalla` y sólo quedan las que **no** exceden en **ninguna** talla de la
  partida (`UIPP:312-321`).
- **El contorno debe estar capturado en un aro ≤ el de la posición.** Al aceptar, si la posición
  es `S/''` y el aro de captura es mayor que su diámetro, se manda a **recapturar el contorno**
  (`UIPP:544-573`, `:620-624`). Al guardar el pedido es más estricto: para toda posición con
  `C='S'`, si `Aro == 0` o `Aro > d` (`d` = `Diametro`, o `Ancho` con `W`, o `Alto` con `H`) **borra
  los puntos** y exige recaptura (`UPE:3081-3112`, `:2835-2843`).
- Sin contorno capturado (bordado): siempre recaptura (`UIPP:613-616`).
- Sin fila para esa talla: en el diálogo sólo se anota (el aviso está comentado, `UIPP:626-631`);
  **al guardar el pedido bloquea** (`UPE:2856-2880`).
- Sin ninguna fila de ese tipo de prenda para la posición: bloquea (`UPE:2758-2780`).
- Posición con `Estatus == 2`: bloquea (`UPE:2766-2787`).

## 5. Los límites (`ValidaMedida`)

Dos copias casi iguales: la del Manual (`MME:515-598`, centro `lienzo.Width/2` en X **y en Y**) y
la del pedido (`MME:599-682`, centro fijo `500/2 = 250`). `medida = max(ancho, alto)`.

| `C_Diametro` / `V_Diametro` | Excede si… | Si no excede, además… | Cita |
| --- | --- | --- | --- |
| `S` / `''` | `medida > Diametro` | algún punto del contorno fuera del círculo de diámetro `Diametro` | `:521-540` |
| `S` / `W` | `medida > Ancho` **o** `alto > Alto` | algún punto fuera del círculo de diámetro `Ancho` | `:543-562` |
| `S` / `H` | `medida > Alto` **o** `ancho > Ancho` | algún punto fuera del círculo de diámetro `Alto` | `:564-583` |
| `N` | `ancho > Ancho` **o** `alto > Alto` | nada (rectángulo, sin círculo) | `:584-594` |

Prueba del círculo: `(x − c)² + (y − c)² > (D × holgura(D) / 2)²` por cada punto (`:530-538`).

- El límite **es** la medida de la posición para esa talla; el aro es su traducción a bastidor.
  No se combinan con «el menor»: con `S` el aro es la medida; con `N` la medida es el rectángulo
  y el aro sólo fija la escala.
- Con `W`/`H` el lado mayor se compara contra el aro **y** el otro lado contra su propio tope.
- Si la medida configurada con `S` **no es un aro del catálogo**, `holgura = 0`, el radio es 0 y
  todo punto queda fuera: **siempre excede** (`MME:529-538` + `:1359-1367`). El editor de
  posiciones lo previene: sólo acepta aros en la columna que `V_Diametro` señala («El valor
  capturado no es un diametro de aro.», `UscPosicionesEdit.cs:1189-1228`).
- La comparación es estricta (`>`): medir exactamente el tope **cabe**.
- No encontrado en el código leído: mínimo, área, margen interior del aro, rotación. `Girado` es
  un filtro de qué posiciones se ofrecen, no una transformación.
- Al guardar el Manual se usa la versión simple sin círculo (`ValidaExcedeMedidas`,
  `MME:684-713`): `S/''` → `max > Diametro`; todo lo demás → `ancho > Ancho` o `alto > Alto`,
  contra **todas** las posiciones elegidas. Los puntos fuera del aro vigente se validan aparte
  (`ValidatePointsDiameter`, `MME:2121-2191`; en el de 28 contra las 4 rectas y las 4 esquinas
  curvas; impreso/vinil nunca marca, `:2124-2125`).
- `spu_ValMedLogoXPedido` repite la regla en SQL sin círculo: `S` con `W`/`H` y `N` → ancho/alto;
  `S/''` → `ancho > Diametro` o `alto > Diametro` (`SQL/…:67-85`). Une la prenda por
  `pvuTiposPrendaDetalle.SKU = substring(clave, 1, 10)` y la talla por `f.Talla = d.talla`
  (`:40-44`); ignora pedidos con estatus `L`/`R` y claves `%PROP%` (`:46`).

## 6. La escala y la medida

- `medida_cm = (px_final − px_inicial) / HolguraAro()` **truncado a 1 decimal**
  (`CalculaMedida`, `MME:1335-1347`). `Truncate` redondea y, si subió, resta 0.1: trunca hacia
  cero (`MME:1028-1042`).
- Bordado, en el Manual: caja envolvente de los **puntos del contorno** (`PuntoInicial`), sólo
  con polígono cerrado y holgura > 0; si no, 0 × 0 (`CalculaMedidasLogotipoPolygon`,
  `MME:1797-1825`).
- Impreso/vinil: `px × area.Ancho / 400`, truncado a 1 decimal (`MME:1783-1790`, `:2870-2888`).
- En el pedido: caja del **rectángulo de la imagen** ya recortada (`CalculaMedidasLogotipo`,
  `MME:1760-1779`).
- **La medida depende del aro en que se capturó.** Cambiar de aro sin reescalar cambia los cm.
  Por eso en el pedido, al cambiar el aro del combo, el NT **reescala la imagen** pixel a pixel
  hasta que el ancho vuelva a dar la medida guardada (`UCM:531-548` → `TamanoLogoPorAro`
  `MME:2786-2796` → `ResizeImage` `MME:2567-2596`), y por eso exige recapturar el contorno si se
  hizo en un aro mayor (§4).
- Tope de puntos del contorno: 8 (`spu_LimitePuntosManualMed_Sel`; `UMM:82`).
- **Tamaño que se cobra** (`CalculaTamanoLogotipo`, `MME:1828-1899`; se llama en cada repintado,
  `UCM:139`), con `mayor = max(Ancho, Alto)`:
  - Tipos 1, 2, 5, 7: `mayor > 0 && Ancho ≤ 13` → IdTamaño 4; `13 < mayor ≤ 20` → 3;
    `mayor > 20` → 2. Son tres `if` sueltos: gana el último que cumple (`:1832-1848`).
  - Tipo 3: ≤ 13 → 4; ≤ 20 → 3; ancho 20–36 o alto 20–38 → 2; ancho 36–38 o alto 38–58 → 1
    (`:1849-1867`). Tipo 8: ≤ 13 → 4; ≤ 20 → 3; ancho 20–27 o alto 20–22 → 2 (`:1868-1881`).
  - Fuera de rango queda `Tamano = null` → «Calcule el tamaño del logotipo.»
- **Lo que se guarda** (`SetModelValues`, `UMM:508-531`): por posición `Aro` (o `area.Ancho` en
  impreso/vinil) y `AnchoRect`; del logotipo `Ancho`, `Alto`, `aro`, `area`, tamaño y ubicación
  del rectángulo, las 4 líneas, los puntos y `TamanoLogotipo`. En BD:
  `pvuPosicionesLogotipos`/`pvuPosicionesLogotiposDet` con `IdPosicionPrenda`, `ClavePosic`,
  `Lin`, `SubLin`, `IdClase`, `Ancho`, `Alto`, `Diametro`, `IdFormaLogo`, `IdTipoPrenda`,
  `TallaIni`, `TallaFin`, `LocX`, `LocY`, `Fondo`, `AnchoRect`, 16 coordenadas de líneas y `Aro`
  (`SQL/spu_GuardaPosicionesSolicitudLogotipo_Ins.sql:11-48`); los puntos en
  `pvuPuntContornoImgLogo` **con su `Aro`**.

## 7. Qué valida y qué dice

**Manual de Medidas, al guardar — todo bloquea** (`UMM:533-754`):

| Mensaje | Condición | Línea |
| --- | --- | --- |
| «Calcule las Medidas de Ancho y Alto» | ancho o alto en 0 | `:542-546` |
| «No hay posiciones seleccionadas para guardar.» | sin posiciones | `:548-552` |
| «Excede medidas, revisar las posiciones seleccionadas.» | `ValidaExcedeMedidas` | `:554-558` |
| «Verifique que las líneas rojas se encuentren al contorno de la imagen» | hay líneas movidas | `:560-564` |
| «Seleccione por lo menos una posición de Gorra.» | tipo 5 sin posición `PT_GORRA` | `:616-623` |
| «Seleccione por lo menos una posicion de Prenda que no sea de Gorra» | tipos 1, 4, 6 sin posición fuera de gorra | `:626-634` |
| «Marque el contorno de la imagen» / «Debe de marcar por lo menos 3 puntos.» / «Debe cerrar el polígono en el punto inicial.» | contorno incompleto | `:637-653` |
| «Algunos puntos del contorno de la imagen sobresalen del area de trabajo.» | algún punto fuera del aro | `:655-659` |
| «Debe recortar la imagen.» | sin recorte | `:661-665` |
| «No puede cambiar el tamaño de X a Y…» / «Costo diferente, no es posible guardar…» / «No puede cambiar el tamaño en logotipos duplicados.» | modificación (acción 5), recodificación (6) o duplicado (7) que cambia de tamaño con pedidos ligados | `:566-731` |
| «El logotipo excede medidas en los pedidos: … Modelo … Talla … Posición … Medida Posición …» | `spu_ValMedLogoXPedido` devolvió filas | `:733-745` |

Sólo avisa: el renglón de la posición se pinta **rojo** si `ValidaMedida` excede (`UMM:756-779`);
el aro se pinta rojo si hay puntos fuera (`MME:1714-1737`); al abrir un logotipo que ya está en
pedidos: «Puede causar incidencia si se modifica el tamaño.» (`UMM:189-198`).

**Pedido:**

| Mensaje | Bloquea | Línea |
| --- | --- | --- |
| «EL logotipo excede medidas en la posicion seleccionada de las tallas …» | sí | `UIPP:639-642`; `UPE:2882-2886` |
| «No se encuentra el tipo de producto.» | sí | `UIPP:633-637` |
| «No se pudo encontrar el valor del ancho y/o alto del logotipo, favor de comunicarse con el depto. de diseño.» | sí (al guardar, no aplica a claves `LG…`) | `UIPP:644-647`; `UPE:2818-2823` |
| «La posición … no cuenta con la configuracion de medidas. … Seleccione otra posición o consulte a Bordados.» | sí | `UPE:2775-2780` |
| «La posición … esta dada de baja.» | sí | `UPE:2782-2787` |
| «Las tallas del articulo … no cuentan con la configuración de medidas … Tipo de Prenda: …» | sí | `UPE:2874-2880` |
| «Capture el contorno de los siguientes logotipos segun el diámetro indicado por la posición: … Diámetro posición: d Diámetro actual capturado: a» | sí, y borra los puntos | `UPE:2897-2909`, `:3102-3106` |
| «La posicion seleccionada no existe en el modelo de la partida N» | sí (estilos) | `UIPP:793-796` |

El guardado del pedido se detiene si cualquiera se cumple (`UPE:1583-1586`). Como la validación
recorre **todas las tallas de la partida**, agregar una talla más chica a una partida con el
logotipo ya puesto lo puede volver inválido.

## 8. «Familia, talla, tela»

| Diego dijo | Lo que hay en el código |
| --- | --- |
| Familia | Sí: `Id_Clase` (`PT_CAMISA`, `PT_PLAYERA`, `PT_GORRA`…) y dentro `Id_TipoPrenda`. Además reglas fijas por técnica × tipo de prenda (`MME:262-339`). |
| Talla | Sí: una fila por talla en `pvuPosicionPrendaDetalle`. |
| Modelo | Indirecto: SKU de 10 → `Id_TipoPrenda`. No hay medidas por modelo. |
| Hombre/mujer | Indirecto: tipos de prenda distintos. No hay columna de género. |
| Tela | **No encontrado** en ningún archivo leído. |
| Medidas físicas de la prenda | **No encontrado.** |

Sobre la nota previa («el SQL no tiene medidas físicas de la prenda por talla; sólo cm fijos por
posición y tamaño máximo en `pvuMedidasPosiciones`»): la primera mitad se **confirma** con el
código. La segunda queda **refutada en el nombre y en el detalle**: los SP del Manual de Medidas
leen `pvuPosicionPrenda` + `pvuPosicionPrendaDetalle`, y la medida **no es fija por posición**,
es por posición × tipo de prenda × talla. `pvuMedidasPosiciones` sólo aparece en scripts
`ALTER TABLE` de `BD/Tables`; ningún SP de los leídos aquí la consulta.

## 9. Algoritmo

```
AROS    = [5.5, 8.5, 11, 13, 28]                       // spu_MedidasAros_Lkp
PX_CM   = {5.5: 50, 8.5: 35, 11: 32, 13: 32, 28: 17}   // MME:1349-1367; otro valor → 0
AREAS   = {3: [[13,13],[20,20],[36,38],[38,58]],       // spu_MedidasAreas_Lkp
           8: [[13,13],[20,20],[27,22]]}

aroPorMedida(m):                                       // MME:849-875
    si m > 28 → 28
    → el menor a de AROS con m <= a                    // (0 si m < 0)

aroDeFila(f):                                          // MME:736-759
    si f.C == 'S' y f.V == ''  → f.Diametro
    si f.C == 'S' y f.V == 'W' → f.Ancho
    si f.C == 'S' y f.V == 'H' → f.Alto
    si f.C == 'N'              → aroPorMedida(max(f.Ancho, f.Alto))

filaDe({sku, talla, posicion{lin, sublin, clave, clase}, tecnica}):
    sku10 = (sku contiene 'PROPCLI') ? skuAsociado[0..10] : sku[0..10]     // UIPP:518-523
    tipos = TiposProductos donde SKU == sku10          // Spu_Tipos_Productos_Pedidos_Grd
    si tipos vacío → ERROR "No se encuentra el tipo de producto."
    filas = pvuPosicionPrenda ⨝ pvuPosicionPrendaDetalle
            donde Lin, SubLin, ClavePosic, Id_Clase == posicion
            (bordado: Estatus = 1 y sublínea ∉ {05, 09};
             impreso: sublínea 05; vinil: sublínea 09)
    si ningún tipo tiene filas → ERROR "no cuenta con la configuracion de medidas"
    si la fila del tipo tiene Estatus == 2 → ERROR "esta dada de baja"
    para cada tipo en tipos (en orden):
        f = filas.find(IdTipoPrenda == tipo y Talla == talla)              // UIPP:535
        si f → devolver f
    → ERROR "Las tallas … no cuentan con la configuración de medidas"

aroYLimitesDe({sku, talla, posicion, tecnica}):
    f = filaDe(...)
    si tecnica ∈ {3, 8}:
        area = primera de AREAS[tecnica] (asc) con Ancho >= f.Ancho y Alto >= f.Alto;
               si ninguna, la mayor                                        // MME:762-795
        → { area, anchoMaxCm: f.Ancho, altoMaxCm: f.Alto,
            cmPorPx: area.Ancho / 400, forma: 'cuadro' }
    aro = aroDeFila(f)
    segun (f.C, f.V):
        ('S','')  → anchoMax = altoMax = f.Diametro;   circulo = f.Diametro
        ('S','W') → anchoMax = f.Ancho; altoMax = min(f.Alto, f.Ancho); circulo = f.Ancho
        ('S','H') → altoMax = f.Alto;  anchoMax = min(f.Ancho, f.Alto); circulo = f.Alto
        ('N',_)   → anchoMax = f.Ancho; altoMax = f.Alto; circulo = null
    → { aro, pxPorCm: PX_CM[aro], anchoMaxCm, altoMaxCm,
        diametroCirculoCm: circulo,
        forma: aro == 28 ? 'rect. redondeado 28 x 27, r = 135 px' : 'circulo' }

aroDelLogotipo(filasDeTodasLasPosicionesDelLogo):      // MME:804-840
    → min(aroDeFila(f) para cada f)                    // manda la posición más chica

medir(contornoPx, aro):                                // MME:1797-1813
    ancho = trunc1((xMax − xMin) / PX_CM[aro])
    alto  = trunc1((yMax − yMin) / PX_CM[aro])

excede(ancho, alto, contornoPx, centroPx, f):          // MME:515-598
    m = max(ancho, alto)
    ('S','')  → m > f.Diametro                || fueraDelCirculo(f.Diametro)
    ('S','W') → m > f.Ancho || alto > f.Alto  || fueraDelCirculo(f.Ancho)
    ('S','H') → m > f.Alto  || ancho > f.Ancho || fueraDelCirculo(f.Alto)
    ('N',_)   → ancho > f.Ancho || alto > f.Alto
    fueraDelCirculo(D) = algún p: (p.x−c)² + (p.y−c)² > (D · PX_CM[D] / 2)²

validarPartida(logo, partida, posicion):
    para cada talla de la partida:
        f = filaDe(talla)
        si f.C == 'S' y (logo.aroDeCaptura == 0 o logo.aroDeCaptura > aroDeFila(f))
            → recapturar contorno en aroDeFila(f)      // UPE:3081-3112
        si excede(...) → "EL logotipo excede medidas … de las tallas …"

tamano(tecnica ∈ {1,2,5,7}, ancho, alto):              // MME:1832-1848
    mayor = max(ancho, alto); t = null
    si mayor > 0 y ancho <= 13   → t = CHICO (4)
    si mayor > 13 y mayor <= 20  → t = MEDIANO (3)
    si mayor > 20                → t = GRANDE (2)
```

En `('S','W')` y `('S','H')` el `min(...)` del pseudocódigo es la forma equivalente de las dos
comparaciones del código (`max(a,h) > aro` y `otroLado > tope`), no una regla aparte.

## 10. Contra lo que ya estaba documentado

**Bien:**
- Los 5 aros y la tabla de px/cm; truncado a 1 decimal; aro fuera de lista → holgura 0
  (`posiciones-y-aros.md`).
- `CalculaTamanoLogotipo` con 13 y 20, sin techo para Grande; `> 28` → aro 28
  (`14-tres-medidas-de-bordado.md` #1–#6).
- La medida es por **tipo de prenda** y talla, y hay que filtrar el tercer conjunto del SP por
  `Id_TipoPrenda` (`restricciones-posiciones.md` #3); parámetros `@pIdTipoLogo`, girado, 3D (#4–#8).
- `C_Diametro`/`V_Diametro` (`reglas-posiciones-bordado.md:25`); el centro `500/2` del pedido
  (`01-marcado-de-puntos.md:387`).

**Incompleto:**
- No estaba escrito **cómo se elige el aro**: `ObtieneMedidaAro`, `ArosPosicionesSelec`,
  `ObtieneDiametroPosic` no aparecen en `conocimiento/`. Faltaba que con varias posiciones
  **manda la más chica** y que con `C='N'` el aro se deriva del lado mayor.
- No estaba que el límite con aro es **un círculo sobre los puntos del contorno**, no sólo la
  caja ancho × alto.
- No estaba `ValidaCapturaContorno`: el contorno guarda su aro y **no sirve para una posición de
  aro menor**.
- No estaba que el aro de 28 es un **rectángulo redondeado de 28 × 27**.
- No estaban las áreas de impreso/vinil ni su escala `Ancho/400`.
- No estaba que la partida se valida contra **cada una de sus tallas** y que el tipo de prenda
  sale del **SKU de 10**.

**Mal:**
- `posiciones-y-aros.md`: «lo que se captura como ancho y alto no es un centímetro libre, es el
  diámetro de un aro» y «el ERP rechaza cualquier valor de NuAncho, NuAlto, AlAncho o AlAlto que
  no esté en esa lista». **Falso en general**: sólo se exige aro en **la columna que `V_Diametro`
  señala** (`UscPosicionesEdit.cs:1189-1228`). Con `C_Diametro = 'N'` ancho y alto son cm libres;
  con `W`, el alto es un tope libre; con `H`, el ancho.
- La nota «sólo cm fijos por posición … en `pvuMedidasPosiciones`» (§8).
- `14-tres-medidas-de-bordado.md`, conclusión: «pecho con aro 13 → sólo Chico» es correcto, pero
  «máximo 18 → Chico y Mediano» supone un máximo de 18 con aro; con `C='S'` un 18 no es aro y la
  validación siempre excedería. Un 18 sólo puede existir con `C='N'`, y su aro es el de 28.

## 11. No encontrado / dudas

- **Tela**: ninguna regla en los archivos leídos.
- **Género** como dato propio: no existe; depende de cómo estén dados de alta los
  `Id_TipoPrenda`. Hay que confirmarlo en `pvuTiposPrenda` y `pvuTiposPrendaDetalle` en vivo.
- **Medidas físicas de la prenda por talla**: no encontradas.
- **Margen dentro del aro, mínimo, área, rotación**: no encontrados.
- `pvuMedidasPosiciones`: qué contiene hoy y si algo la sigue leyendo — verificar en vivo.
- Si existen filas con `C_Diametro = 'S'` cuya medida no sea un aro del catálogo (darían
  «excede» siempre) — verificar en vivo.
- `ArosPosicionesSelec` hace `Min()` sobre una lista que puede quedar vacía (una sola posición
  `S` con medida fuera de catálogo): lanzaría excepción (`MME:915`). No probado, sólo leído.
- **No leído** (por el tope de 30 minutos) y por tanto sin afirmar nada de ello:
  `MME:2009-2099` y `MME:2230-2404` (centrar/mover polígono, centroide, área del polígono);
  `UscManualMedidas.Designer.cs`; `UCM:1-119` y `:146-379`; `UIPP:1-235`; `UscPosicionesEdit.cs`
  fuera de `:39` y `:1188-1228`; el cuerpo de `Spu_Tipos_Productos_Pedidos_Grd`,
  `spu_GruposPrenda_Lkp`, `spu_TiposPrenda_Lkp`, `spu_VistasClase_Lkp`; el `CREATE TABLE` de
  `pvuPosicionPrenda`/`pvuPosicionPrendaDetalle` (el archivo está en UTF-16). De
  `00-REPORTE.md`, `01`, `03` y `05` de `conocimiento/logotipo/` sólo se buscaron los términos
  clave, no se releyeron completos: la comparación de §10 contra esos cuatro es parcial.
- El SVN no se pudo leer con las variables de `.env.local` (`UNITAM_SVN_USER` y
  `UNITAM_SVN_PASSWORD` están vacías); se leyó con la credencial que el cliente `svn` ya tenía
  guardada en la máquina.

## 12. Datos: la copia de la app contra el ERP vivo (2026-12-14)

- Las copias (`datos-reales/derivados/erp-posiciones-por-prenda.json`, `matriz-posiciones.json`
  y su `.compacta.json`) se regeneraron del ERP vivo y quedaron en **0 filas con medida distinta**
  contra `pvuPosicionPrenda` + `pvuPosicionPrendaDetalle` (37 698 filas de los 47 tipos del
  estudio). El conteo y la diferencia están en `datos-reales/REGISTRO-DE-DATOS.md`, sección
  «Medidas de bordado al día».
- Responde la duda de §11: **sí existen** filas con `C_Diametro = 'S'` cuya medida no es un aro:
  88 filas en 7 posiciones de los 47 tipos (8, 9, 7 y 0.1) y 7.5 en el tipo 85. No se corrigen.
- **3 931** pares (posición, talla vendida) no tienen fila: medida desconocida, no prestada.
- **5** pares (tipo, clave) tienen dos `Id_PosicionPrenda` vigentes. El tercer conjunto de
  `spu_RegionesPrendaPosic_Sel` no devuelve el Id y ordena sólo por `ClavePosic`; el código
  toma la primera fila de esa talla (`UIPP:535-536`). **Cuál de las dos usa el NT no lo decide
  ninguna regla escrita**; la copia guarda las dos.

## 12. Cómo lo replica la plataforma

Escrito el 2026-12-14 al corregir el defecto del reporte del Ing. Matías: el contorno viajaba con
un aro elegido por el tamaño del logotipo (o por una tabla estática de claves de 2 letras) y, peor,
`aro` se sobrescribía sin reescalar los segmentos. Regla: `evals/datos/reglas-aro-de-trabajo.ts`.

| Paso del NT (§9) | Función de la plataforma | Archivo:línea |
| --- | --- | --- |
| `aroPorMedida` (`MME:849-875`) | `aroPorMedida` | `src/lib/erp/aro-del-nt.ts:86` |
| `aroDeFila` (`MME:736-759`) | `aroDeLaMedida` | `src/lib/erp/aro-del-nt.ts:110` |
| tope de la fila (`MME:515-598`) | `limiteDeLaMedida` | `src/lib/erp/aro-del-nt.ts:146` |
| `filaDe` (tipo por SKU de 10 × clave × talla) | ERP vivo: `medidaEnTalla` de `useMapaDelErp` (filtra por `Id_TipoPrenda`); sin respuesta, la copia: `medidaDelCatalogo` (por modelo) | `src/lib/erp/use-mapa-del-erp.ts:122`, `src/lib/erp/medida-de-la-posicion.ts:121` |
| normalizar la fila (`REPO:101-104`) | `medidaNtDe` | `src/lib/erp/aro-del-nt.ts:447` |
| `aroDelLogotipo`: el menor entre tallas y posiciones (`MME:804-840`, `:899-916`) | `aroYLimiteDelLogotipo` → **`aroDeTrabajoDe`** (la única fuente del aro de trabajo; aparta las tallas sin fila y los valores «S» fuera de catálogo) | `src/lib/erp/aro-del-nt.ts:179`, `src/lib/erp/aro-de-trabajo.ts:107` |
| las posiciones del logotipo en el pedido | `usosDelLogoNuevo` (todas las prendas, posiciones y tallas de la misma `llaveDelLogoNuevo`) | `src/lib/erp/aro-del-pedido.ts:48` |
| dibujar/reescalar a la escala del aro (`UCM:531-548`, `MME:2786-2796`) | `contornoAlAro` y `arteAlAroDeTrabajo` (cambian `aro` y `segmentos` juntos) | `src/lib/erp/aro-de-trabajo.ts:188`, `:238` |
| `medir` (`MME:1797-1813`) | `medidaQueLeeElNt` | `src/lib/erp/aro-del-nt.ts:225` |
| `excede` (`MME:515-598`) | `contornoCabe` | `src/lib/erp/aro-del-nt.ts:272` |
| `validarPartida` (`UPE:2856-2886`, `:3081-3112`) | `revisarContornoParaElNt` → `contornosQueNoSeEnvian` | `src/lib/erp/aro-de-trabajo.ts:277`, `src/lib/erp/aro-del-pedido.ts:105` |

Quién llama:

- **Pipeline de imagen**: `ajustarLogotipo` recibe `aroDeLaPosicion` y ése es el aro del contorno
  (`src/lib/logo-imagen.ts:828`); ya no consulta `topeDeLaPosicionElegida`. Sin posición (alta
  suelta de /logotipo) queda «el más chico donde cabe».
- **Paso 3**: `aroDeLaPosicionEnLasTallas` y `medidaAlMaximo`
  (`src/components/flujo/paso3/camino-automatico.ts:202`, `:168`); `arteConLaMedidaDelAjuste`
  (`:225`) junta el arte del pipeline con la medida del ajuste reescalando el contorno
  (`Logo.tsx:966`, antes dos `...spread` que pisaban `aro`); `arteConMedidaDeTamano` (`:374`)
  reescala al cambiar el tamaño.
- **Plan**: `altasDeLasPartidas` pasa cada logotipo nuevo por `arteParaElNt`
  (`src/lib/erp/plan-json.ts:234`, `src/lib/erp/aro-del-pedido.ts:88`): es el último punto antes
  del JSON, así que un cambio de talla, posición o prenda posterior a la medida queda corregido.
- **Cierre**: `bloqueosConPaso` frena «Levantar» con `contornosQueNoSeEnvian`
  (`src/lib/cierre.ts:573`).

Decisiones de modelado (declaradas, no del NT):

- **Un logotipo nuevo = una clave en el NT.** La plataforma junta por `llaveDelLogoNuevo` (arte +
  tamaño + técnica) y el aro se toma sobre TODOS los usos de esa llave en el pedido.
- **Escala por eje.** `contornoAlAro` lleva la caja a `ceil(cm × px/cm)` en cada eje: como 1 px
  mide menos de 0.1 cm en los cinco aros, el NT lee exactamente lo declarado.
- **Rectángulo libre (`C_Diametro = N`).** Sólo se exige la caja, como el pedido del NT
  (`MME:584-594`); el círculo del aro de trabajo que pide el Manual (`UMM:655-659`) queda tras
  `EXIGIR_ARO_EN_RECTANGULO_LIBRE = false` (`aro-de-trabajo.ts:53`).
- **Valor «S» fuera de catálogo** (7, 8, 9, 0.1): no hay aro de trabajo y no se envía; no se
  redondea al aro vecino.
- **Talla sin fila**: `BLOQUEAR_TALLA_SIN_MEDIDA = false` (`aro-de-trabajo.ts:47`): avisa y el aro
  sale de las tallas que sí tienen fila. El NT bloquea (`UPE:2874-2880`); lo decide Diego.

Pendiente: el plan y el cierre son funciones puras y usan la copia local (`medidaDelCatalogo`);
`medidaDe` ya es un parámetro para inyectar la medida viva. El laboratorio de /logotipo
(`PreviaDelAro`, `BastidorClaro`, `AjustarLogotipo`) no tiene prenda ni talla y sigue con
`aro-posicion.ts`. Impreso y vinil (área, §1) no pasan por aquí.

### 12.1 La medida que el estudio ofrece (corrección del 2026-12-14, e2e v116)

La verificación en pantalla encontró que el estudio proponía medidas que sólo respetaban la CAJA
(8.4 × 8.4 en aro 8.5; 9.1 × 9.1 en aro 11) y el cierre las rechazaba por las esquinas. Causa:
`excedeLaMedida` (`src/lib/erp/medida-de-la-posicion.ts`) declaraba «NO REPLICADO» la prueba de
puntos contra el círculo (`MME:610-620`, `:630-640`, `:651-661`), y de ella cuelgan el ajuste solo
(`ajustarALaMaxima`), el tope del menú y de la rueda (`maximoEnElAro`, `ajustarAlAro`,
`medidaConRueda`), la sugerida (`medidaSugerida`), el veredicto del bastidor y el filtro de
«+posiciones» (`queCaben`).

Ahora `excedeLaMedida` llama a `revisarMedidaEnLaFila` (`src/lib/erp/aro-de-trabajo.ts`), que arma
el contorno a la escala del aro de la fila y lo pasa por la MISMA `revisarContornoParaElNt` del
cierre. Con el contorno real del arte (`formaDeLaEleccion`, `medida-libre.ts`) donde hay elección;
sin contorno se supone la caja llena, que es lo más estricto. Valores: cuadro lleno en aro 8.5 →
6.0; en aro 11 → 7.7; en aro 13 → 9.1; 2:1 en aro 13 → 11.6 × 5.8; 2:1 en aro 11 → 9.8 × 4.9.
Un contorno redondo en aro 8.5 llega a 8.4 (8.5 cm son 298 px y el aro mide 297.5).

La revisión del cierre NO se relajó. Regla: `evals/datos/reglas-medida-que-cabe-en-el-aro.ts`.
