# Marcado de puntos del contorno del logotipo — cómo funciona en el ERP actual

Investigación técnica sobre el código del ERP de escritorio (C#/WinForms). Solo lectura.
Cada afirmación lleva `Archivo.cs:línea`. Lo que el código no dijo está en §6.

Archivos relevantes:

- `Unitam.Core/SolicitudLogotipos/Models/ManualMedidasEditor.cs` — toda la lógica geométrica.
- `Unitam.Core/SolicitudLogotipos/DTO/LineaItem.cs` — la estructura de un punto.
- `Unitam.UI/SolicitudLogotipos/UscCalculaMedidas.cs` — el lienzo, el ratón, los botones.
- `Unitam.UI/SolicitudLogotipos/UscManualMedidas.cs` — la pantalla "Manual de medidas".
- `Unitam.UI/Pedidos/UscCalcMedidasLogotipo.cs` — la misma pantalla desde un pedido; aquí se guarda.
- `Unitam.Repositories/Pedidos/PedidosCRUDRepository.cs` y
  `Unitam.Repositories/SolicitudLogotipos/LogosRepository.cs` — el XML que viaja al servidor.
- `Unitam.DataEntities/SolicitudLogotipos/Spu_pvuPuntContornoImgLogo_Ins.cs` / `_Sel.cs`.

---

## 1. Qué construye la operación

**Construye un polígono cerrado: una lista ordenada de segmentos de recta (punto inicial → punto
final) en píxeles del lienzo de la pantalla, no del archivo de imagen.** No es una máscara, no es
una región de recorte, no es un contorno vectorial (no hay curvas), no es un mapa de imagen y no
es un bounding box — aunque de ese polígono se derivan después dos bounding boxes distintos.

Detalle de lo que sí y lo que no:

- **Es un polígono.** Cada clic agrega un `LineaItem` con `PuntoInicial` y `PuntoFinal`; el último
  punto se une al primero al cerrar (`UscCalculaMedidas.cs:263-266`), y se dibuja con
  `e.Graphics.DrawPolygon(penPol, curvePoints)` (`ManualMedidasEditor.cs:2274`).
- **No hay máscara ni región.** En todo el repositorio no aparece `Region`, `SetClip`,
  `FillPolygon`, `AddPolygon` ni `MakeTransparent`. El único `GraphicsPath` del módulo es el
  rectángulo redondeado que dibuja el aro de 28 (`ManualMedidasEditor.cs:1425`). El polígono nunca
  se usa para recortar píxeles.
- **No hay curvas.** `PointsPolygon` es `PointF[]` (`ManualMedidasEditor.cs:38`) y se dibuja con
  `DrawPolygon`, no con `DrawCurve`. La "suavidad" del contorno depende solo de cuántos puntos
  ponga la vendedora.
- **El botón Recortar produce un recorte rectangular**, no poligonal. `Crop` toma únicamente los
  extremos del polígono (`ManualMedidasEditor.cs:2495-2522`):

  ```csharp
  int yMin = (int)this.listPointLine.Min(x => x.PuntoInicial.Y);
  int yMax = (int)this.listPointLine.Max(x => x.PuntoInicial.Y);
  ...
  Rectangle cropArea = new Rectangle(new Point(xLoc, yLoc), new Size(w,h));
  ```

  Es decir: **el polígono se marca punto por punto, pero la imagen se recorta al bounding box de
  ese polígono.** Lo que pasa a producción como dato fino es el polígono; lo que pasa como imagen
  es el rectángulo.

- **El polígono es lo que persiste.** Lo que se guarda en base de datos es la lista de segmentos,
  no la imagen recortada ni la máscara (`PedidosCRUDRepository.cs:447-471`).

### Para qué sirve realmente el polígono

Dos usos, ambos encontrados en el código:

1. **Calcular el tamaño físico del logotipo en cm** — del bounding box del polígono dividido entre
   una escala px/cm que depende del aro (`ManualMedidasEditor.cs:1781-1825`).
2. **Verificar que el logotipo cabe** en el aro/posición/talla: se recorre punto por punto y se
   comprueba que cada uno caiga dentro del círculo del bastidor
   (`ManualMedidasEditor.cs:2121-2191` y `ManualMedidasEditor.cs:599-680`). Por eso hacen falta
   puntos siguiendo el contorno y no solo cuatro esquinas: un logo con una punta diagonal cabe en
   su bounding box pero no en el círculo.

---

## 2. La estructura de datos exacta

### 2.1 En memoria: `LineaItem`

`Unitam.Core/SolicitudLogotipos/DTO/LineaItem.cs:10-18`

| Campo             | Tipo      | Significado                                                                                                                                                                                                                                               |
| ----------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Linea`           | `string`  | En el contorno se usa como clave del logotipo (`p.Linea = item.ID`, `LogotiposRepository.cs:108`). En las líneas guía del aro guarda `"left"`/`"right"`/`"top"`/`"down"` (`ManualMedidasEditor.cs:2012-2020`). Campo sobrecargado con dos usos distintos. |
| `PuntoInicial`    | `PointF`  | Vértice del polígono. Coordenada en píxeles del control de imagen.                                                                                                                                                                                        |
| `PuntoFinal`      | `PointF`  | Vértice siguiente. En el último elemento apunta al `PuntoInicial` del primero.                                                                                                                                                                            |
| `Move`            | `bool`    | No se usa en el contorno; es de las líneas guía del aro (`ManualMedidasEditor.cs:2024-2082`).                                                                                                                                                             |
| `OutsideDiameter` | `bool`    | Calculado, no capturado: `true` si ese vértice se sale del aro. Se recalcula en cada alta y en cada movimiento (`ManualMedidasEditor.cs:2117`, `2302`, `2318`). **No se persiste.**                                                                       |
| `Aro`             | `decimal` | Medida del bastidor en cm. Se asigna al guardar, igual para todos los puntos del logotipo (`EditorPedido.cs:3306`).                                                                                                                                       |

La lista viva es `listPointLine` (`ManualMedidasEditor.cs:31`), expuesta como `ListPointLine`
(`:200`). Hay además `points` (`List<Point>`, `:34`) que solo sirve para contar contra el tope de
puntos y para deshacer (`AddPoints`, `:213`).

### 2.2 Lo que se manda al servidor

Procedimiento almacenado: **`spu_pvuPuntContornoImgLogo_Ins`**, dos parámetros
(`Spu_pvuPuntContornoImgLogo_Ins.cs:12-16`):

- `pPartidas` — el XML del polígono completo, como `string`.
- `pCveLogotipo` — clave del logotipo, como `string`.

El XML se arma en `PedidosCRUDRepository.cs:455-471`:

```csharp
XElement partidas = new XElement("Partidas");
foreach (LineaItem item in list)
{
    XElement partida = new XElement("Partida");
    XAttribute Logotipo = new XAttribute("Logotipo", CveLogotipo);
    XAttribute LinIniX = new XAttribute("LinIniX", Math.Round(item.PuntoInicial.X));
    ...
    partida.Add(Logotipo, LinIniX, LinIniY, LinFinX, LinFinY, Aro, Usuario);
```

Forma exacta del documento (un `<Partida>` por segmento, en el orden de captura):

```xml
<Partidas>
  <Partida Logotipo="..." LinIniX="123" LinIniY="88" LinFinX="140" LinFinY="95" Aro="8.5" Usuario="..." />
  <Partida Logotipo="..." LinIniX="140" LinIniY="95" LinFinX="151" LinFinY="120" Aro="8.5" Usuario="..." />
  ...
</Partidas>
```

Campo por campo:

| Atributo   | Tipo en origen       | Serialización              | Significado                                                              |
| ---------- | -------------------- | -------------------------- | ------------------------------------------------------------------------ |
| `Logotipo` | `string`             | tal cual                   | Clave del logotipo. Redundante: también va en `pCveLogotipo`.            |
| `LinIniX`  | `float` (`PointF.X`) | `Math.Round(...)` → entero | X del vértice de inicio del segmento, **en píxeles del lienzo**.         |
| `LinIniY`  | `float`              | `Math.Round(...)` → entero | Y del vértice de inicio.                                                 |
| `LinFinX`  | `float`              | `Math.Round(...)` → entero | X del vértice de fin (= inicio del siguiente segmento).                  |
| `LinFinY`  | `float`              | `Math.Round(...)` → entero | Y del vértice de fin.                                                    |
| `Aro`      | `decimal`            | tal cual                   | Diámetro del bastidor en cm. Mismo valor repetido en todas las partidas. |
| `Usuario`  | `string`             | tal cual                   | Quien capturó. Se repite en todas las partidas.                          |

Hechos importantes sobre este formato:

- **Redundancia del 50 % en los vértices.** Cada vértice viaja dos veces (como `LinFin` de un
  segmento y como `LinIni` del siguiente). No hay un campo de orden ni de índice: el orden es el
  orden de las filas.
- **No hay bandera de "cerrado".** El cierre está implícito en que el `LinFin` del último segmento
  coincide con el `LinIni` del primero (`UscCalculaMedidas.cs:263-266`). Si el consumidor no
  reconstruye esa condición, no sabe si el polígono está cerrado.
- **No viaja el tamaño del lienzo, ni el rectángulo de la imagen, ni la escala.** Las coordenadas
  son absolutas al control de pantalla. Sin `Aro` (que sí viaja) no se pueden convertir a cm;
  sin el tamaño del lienzo no se pueden reproyectar a otro lienzo. Ver §6.
- **No viaja `OutsideDiameter`.** Se recalcula al releer.
- **Formato numérico dependiente de cultura.** `XAttribute` con `decimal`/`double` usa
  `ToString()` con la cultura del hilo. `Aro` puede escribirse `8.5` u `8,5` según la máquina.

Existe una **segunda variante del mismo XML**, para la solicitud de logotipo (no para el pedido),
en `LogosRepository.cs:577-604`. Misma estructura, **pero sin el atributo `Logotipo`** — está
comentado en `LogosRepository.cs:592` — y con el `Aro` calculado distinto
(`LogosRepository.cs:579-586`): para tipos 3 y 8 (impresiones y viniles, según el comentario en
`EditorPedido.cs:3050`) se manda `editor.area.Ancho`, no un aro. **Un mismo procedimiento almacenado
recibe dos dialectos del XML.**

### 2.3 Lo que se lee de vuelta

`spu_pvuPuntContornoImgLogo_Sel`, un parámetro `pLogotipo`
(`Spu_pvuPuntContornoImgLogo_Sel.cs:12-15`). Las columnas devueltas, según cómo se consumen
(`LogosRepository.cs:605-624`, `CargarPedidoRepository.cs:320-335`, `LogotiposRepository.cs:101-115`):
`cve_logo`, `LinIniX`, `LinIniY`, `LinFinX`, `LinFinY`, `Aro`.

> **Defecto real en el código, a tener en cuenta si se migran datos.**
> En `LogotiposRepository.cs:111` y en `LogosSinContornoRepository.cs:104`:
>
> ```csharp
> p.PuntoFinal.X = dr.GetValue("LinFinX", 0);
> p.PuntoFinal.X = dr.GetValue("LinFinY", 0);   // asigna X otra vez; Y nunca se lee
> ```
>
> `PuntoFinal.Y` queda en 0 en esas dos rutas de lectura. En `CargarPedidoRepository.cs:329-330`
> sí está correcto. Como los cálculos de medida y de validación usan solo `PuntoInicial`, el
> defecto no se nota en la pantalla, pero contamina cualquier reconstrucción de los segmentos.

También existe `spu_ContornoLogotipo_Del` (`Spu_ContornoLogotipo_Del.cs`), invocado desde
`LogotiposRepository.ContornoDelete(cvelogo)` (`LogotiposRepository.cs:117-122`): el contorno se
borra por logotipo completo.

---

## 3. El algoritmo, paso a paso

**Preparación.** Al abrir la pantalla se fija el lienzo (`this.bo.lienzo = this.cm.PictureEditAros.Size`,
`UscManualMedidas.cs:78`), se coloca la imagen en un `Rectangle rec` (`UscManualMedidas.cs:116`) y
se consulta el tope de puntos permitidos al servidor —
`spu_LimitePuntosManualMed_Sel`, columna `Puntos` (`ManualMedidasRepository.cs:200-212`), mostrado
en pantalla en `UscManualMedidas.cs:82`. Se dibuja el aro: un círculo centrado en el lienzo de
diámetro `aro * HolguraAro()` píxeles (`ManualMedidasEditor.cs:1394-1422`), salvo el aro 28 que es
un rectángulo redondeado (`:1425-1437`).

**1. Activar el modo de marcado.** Botón "Marcar puntos" o tecla `1`: pone `markpoints = true`,
solo si el polígono no está cerrado (`UscCalculaMedidas.cs:386-391`, `:497-503`).

**2. Primer clic.** Crea el `LineaItem` en curso con `PuntoInicial = PuntoFinal = e.Location`,
evalúa `ValidatePointsDiameter` y registra el punto en el contador
(`UscCalculaMedidas.cs:242-253`). Solo se aceptan clics dentro del rectángulo de la imagen:
`if (this.bo.markpoints && this.bo.rec.Contains(e.X, e.Y))` (`UscCalculaMedidas.cs:240`).

**3. Cada clic siguiente** (`UscCalculaMedidas.cs:254-281`):
a. Se comprueba el tope: `this.bo.Points.Count + 1 <= TopePuntos`, **o** que el clic cierre el
polígono. Alcanzado el tope, el único clic válido es el de cierre.
b. Se fija `line.PuntoFinal = e.Location` y se llama `AddLine`, que evalúa
`OutsideDiameter` del vértice y mete el segmento a `listPointLine`
(`ManualMedidasEditor.cs:2115-2119`).
c. Se pregunta si ese clic cae sobre el primer punto (`CierraPoligono`, abajo). Si no, se abre
un segmento nuevo que arranca donde terminó el anterior — de ahí que los vértices queden
duplicados.

**4. Detección de cierre — `CierraPoligono(point, 15)`** (`ManualMedidasEditor.cs:2193-2229`). El
método construye por fuerza bruta una matriz de 15×15 puntos alrededor del primer vértice,
empezando en `(x-8, y-8)`, y busca en esa lista una coincidencia exacta con el clic:

```csharp
pfirst.X = pfirst.X - 8;
pfirst.Y = pfirst.Y - 8;
... genera nMatriz * nMatriz PointF ...
PointF pIntoMat = pts.Find(x => x.X == point.X && x.Y == point.Y);
if (pIntoMat.X != 0 && pIntoMat.Y != 0) { ok = true; this.closed_polygon = true; this.markpoints = false; ... }
```

En términos prácticos: **una caja de tolerancia de ±7/8 px alrededor del primer punto.** (Es una
comparación de igualdad sobre una lista materializada, no una distancia; un `abs(dx)<=7 && abs(dy)<=7`
daría el mismo resultado con 225 objetos menos. Nótese también el `pIntoMat.X != 0` como centinela:
un polígono cuyo primer punto estuviera en x=0 o y=0 nunca cerraría.)

**5. Al cerrar** (`UscCalculaMedidas.cs:260-272`): `formaPoligono = true`, se fuerza
`ultimo.PuntoFinal = primero.PuntoInicial`, se habilita el botón Recortar, y se recalculan las
medidas (`CalculaMedidasLogotipoPolygon`, llamado dentro de `CierraPoligono`,
`ManualMedidasEditor.cs:2225`).

**6. Corrección de puntos.** Con el polígono cerrado, un clic sobre un vértice lo selecciona
(`ClickPoint`, misma matriz de 15×15 pero recorriendo todos los vértices,
`ManualMedidasEditor.cs:2424-2461`) y el siguiente clic lo reubica, arrastrando también el
`PuntoFinal` del segmento anterior para mantener la cadena (`UpdatePoint`, `:2737-2751`).
`Ctrl+Z` borra el último punto (`DeteleLastPoint`, `:2463-2493`); `Esc` borra todo
(`UscCalculaMedidas.cs:491-495`).

**7. Cálculo de medidas — `CalculaMedidasLogotipoPolygon`** (`ManualMedidasEditor.cs:1781-1825`).
Dos ramas:

- **Bordado (todo lo que no sea tipo 3 ni 8):** bounding box de los `PuntoInicial`, dividido entre
  la holgura del aro:

  ```csharp
  decimal ancho = (Convert.ToDecimal(xMax) - Convert.ToDecimal(xMin)) / this.HolguraAro();
  decimal alto  = (Convert.ToDecimal(yMax) - Convert.ToDecimal(yMin)) / this.HolguraAro();
  this.Ancho = this.Truncate(ancho, 1);
  ```

  `HolguraAro()` es la tabla de px por cm, indexada por aro (`ManualMedidasEditor.cs:1349-1357`):

  | Aro (cm)       | px/cm |
  | -------------- | ----- |
  | 5.5            | 50    |
  | 8.5            | 35    |
  | 11             | 32    |
  | 13             | 32    |
  | 28             | 17    |
  | cualquier otro | **0** |

  Con aro 0 la división truena o da 0; por eso el método se protege con `HolguraAro() > 0`
  (`:1799`). `Truncate(d, 1)` redondea y luego corrige hacia abajo para no exagerar la medida
  (`:1028-1042`) — un decimal, siempre truncando, nunca redondeando hacia arriba.

- **Impresiones y viniles (tipos 3 y 8):** `CalcularTamanioImpresos` (`:2870-2888`), que usa una
  escala distinta, basada en un área declarada y un cuadro fijo de 400 px:
  ```csharp
  float escalaCmPorPx = anchoReal / 400f;   // anchoReal = this.area.Ancho
  ```
  Los 400 px son el lado del rectángulo que `DibujaAreaRectangulo` pinta en el lienzo (`:2897`).

**8. Recortar** (`UscCalculaMedidas.cs:417-441`). Respalda estado (`BackupImage`, `:2753-2770`),
escala la imagen a `rec.Size` y llama `Crop`, que recorta al bounding box del polígono
(`:2495-2522`), reasigna `rec`, `tb`, `w` y recalcula las coordenadas del rectángulo. La versión
para pedido, `CropPedido` (`:2525-2553`), además re-escala iterativamente la imagen hasta que la
medida calculada coincida con la medida declarada del logotipo (`ResizeImage`, `:2567-2595`:
un bucle de hasta `lienzo.Width` iteraciones que ajusta el ancho de 1 en 1 px).
Hay deshacer (`uiBtnUndoImageCrop_Click`, `UscCalculaMedidas.cs:458-486`).

**9. Guardar.** Solo desde `UscCalcMedidasLogotipo.cs:150-200`. Tres validaciones bloqueantes
antes del `INSERT`:

- ningún punto con `OutsideDiameter == true` (`:150-154`);
- `crop_img == true`, es decir es obligatorio haber recortado (`:156-160`);
- el alto calculado del polígono debe coincidir con el alto declarado del logotipo con
  ±0.5 cm de holgura (`:162-171`): _"Los puntos deben de estar al contorno de la imagen."_
  Esta es la única verificación de que la vendedora siguió el contorno de verdad.

Después, en una transacción: `SavePoints(...)` con el XML, y `ExpandeContornoLogotipo` que copia
los puntos (fijando `Aro` en cada uno) a todas las partidas del pedido que usen ese logotipo
(`EditorPedido.cs:3295-3312`).

**10. Al reabrir.** `FillListPointsLines` repuebla `listPointLine` y `points`
(`ManualMedidasEditor.cs:1073-1084`), y si hay puntos guardados la pantalla entra directamente en
estado `closed_polygon = true; crop_img = true; markpoints = false` (`UscManualMedidas.cs:170-181`).

---

## 4. Qué papel juega el aro/círculo

El aro es **el bastidor físico de la bordadora**, y entra en el cálculo en tres lugares distintos.
Confirmado:

**a) Es la escala px↔cm.** No hay DPI ni metadatos de la imagen en ninguna parte del cálculo. La
única conversión de píxeles a centímetros es `/ HolguraAro()` (`ManualMedidasEditor.cs:1337`,
`:1346`, `:1806-1807`). Es decir: **sin aro elegido no hay medida en cm**; con el aro equivocado
la medida sale mal en la misma proporción. El propio código lo documenta en un comentario
(`:1386-1390`): *"26 = cm*px / 5.5 * 26 = 143 / 143 / 2 = 71"*.

**b) Es el límite geométrico.** `ValidatePointsDiameter` (`:2121-2191`) marca cada vértice como
fuera si cae fuera del círculo centrado en el lienzo:

```csharp
double punt  = Math.Pow(point.X - lienzo.Width / 2, 2) + Math.Pow(point.Y - lienzo.Height / 2, 2);
double radio = Math.Pow((this.aro * this.HolguraAro()) / 2, 2);
if (punt > radio) { ok = true; }
```

Los vértices fuera se pintan en rojo translúcido (`:2108`) y bloquean el guardado
(`UscCalcMedidasLogotipo.cs:150-154`). El aro 28 no es círculo: es un rectángulo redondeado de
radio 135 y alto `(aro-1)*holgura`, y su validación se hace contra cuatro líneas y cuatro curvas
precalculadas (`:1425-1437`, `:2152-2189`).

**c) Se elige solo, a partir de las posiciones de bordado.** `ObtieneMedidaAro`
(`:760-846`) recorre las posiciones seleccionadas de la prenda, saca de cada una una medida
(diámetro, ancho o alto según las banderas `CDiametro`/`VDiametro`), y toma el aro mínimo del
catálogo (`spu_MedidasAros_Lkp`) que cubra esa medida; `ObtieneAroPorMedida` (`:849-896`) hace el
escalonado por rangos y topa en 28. Para tipos 3 y 8 (impresiones/viniles) **no hay aro**: se elige
un `Area` (ancho×alto) del catálogo de áreas, y la escala pasa a ser `area.Ancho / 400f`
(`:762-793`, `:2870-2888`).

**d) Se persiste con cada punto.** El atributo `Aro` va en cada `<Partida>` y se relee después
para saber con qué bastidor se capturó el contorno (`UscImagenPrendaPosicion.cs:549`,
`:716` — `aroCaptura = logo.Puntos.FirstOrDefault().Aro`).

**e) Se usa para validar talla por talla.** En `ValidaMedida` (`:599-680`) se vuelve a recorrer el
contorno punto por punto contra el diámetro de la posición en esa talla — esta vez con el centro
del lienzo escrito a mano como `500 / 2`.

---

## 5. Qué se puede generar automáticamente desde una imagen, y qué no

### Automatizable con alta confianza

| Cosa                                         | Por qué                                                                                                                                                                                                                                                                                                               |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **El polígono del contorno**                 | Es exactamente lo que produce una detección de contorno sobre el canal alfa o sobre el fondo blanco de la imagen, seguida de una simplificación (tipo Douglas–Peucker) al número de vértices permitido. La salida natural de ese algoritmo — lista ordenada de vértices — es la misma estructura que `listPointLine`. |
| **El cierre del polígono**                   | Trivial: el contorno exterior de una región conexa ya viene cerrado.                                                                                                                                                                                                                                                  |
| **El bounding box y las medidas en cm**      | Aritmética pura: `(max-min) / HolguraAro(aro)` y `Truncate(·, 1)` (`:1806-1810`). Reimplementable al carácter.                                                                                                                                                                                                        |
| **La bandera `OutsideDiameter` por vértice** | Fórmula cerrada y determinista (`:2131-2136`).                                                                                                                                                                                                                                                                        |
| **El recorte de la imagen**                  | Es un crop rectangular al bounding box (`:2495-2522`). No requiere juicio.                                                                                                                                                                                                                                            |
| **La elección del aro**                      | `ObtieneMedidaAro` (`:760-846`) + `ObtieneAroPorMedida` (`:849-896`) son determinísticos, dadas las posiciones seleccionadas y el catálogo de aros.                                                                                                                                                                   |
| **El XML**                                   | Serialización directa de la lista. Ver §2.2, con las salvedades de §6.                                                                                                                                                                                                                                                |

### No automatizable sin decisión humana o sin datos que hoy no están

| Cosa                                         | Por qué                                                                                                                                                                                                                                                                                                                    |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Cuántos puntos usar**                      | El tope viene del servidor (`spu_LimitePuntosManualMed_Sel`) y hoy es un valor que no está en el código. Una simplificación automática necesita saber ese tope y una tolerancia; la tolerancia no existe en ninguna parte.                                                                                                 |
| **Colocar y escalar la imagen en el lienzo** | Las coordenadas que se guardan dependen de dónde y a qué zoom puso la vendedora la imagen (`rec`, `tb`, `TrackBarImg`, doble clic para centrar en `:1995-2022`). Un contorno detectado automáticamente vive en coordenadas del archivo; para producir las mismas coordenadas que el ERP hay que reproducir esa colocación. |
| **Qué es "el logotipo" en una imagen sucia** | Fondo con textura, foto de una prenda, escaneo con sombra, logo con elementos sueltos (un texto separado del escudo). El ERP no resuelve esto: lo resuelve la vendedora en Paint antes de entrar. El código no contiene ninguna heurística de segmentación.                                                                |
| **Elegir entre varios contornos**            | Un logotipo con partes desconectadas produce N contornos. El ERP solo admite **un** polígono (`listPointLine` es una sola lista, `DrawPolygon` uno solo). Fusionarlos en un único perímetro es una decisión de criterio.                                                                                                   |
| **La validación de alto ±0.5 cm**            | `UscCalcMedidasLogotipo.cs:162-171` compara contra el alto **declarado** del logotipo, que es un dato capturado antes, no derivable de la imagen. Sin ese dato, la validación no se puede reproducir.                                                                                                                      |
| **Tipos 3 y 8 (impresiones/viniles)**        | Requieren un `Area` del catálogo y una escala de 400 px que no se deriva de la imagen.                                                                                                                                                                                                                                     |

---

## 6. PENDIENTE DE CONFIRMAR

Lo siguiente **no está en el código leído**. No lo supongo.

1. **El esquema de la tabla destino.** El procedimiento `spu_pvuPuntContornoImgLogo_Ins` es una
   caja negra: no hay SQL en el repositorio. No sé si borra el contorno anterior antes de insertar,
   si valida el número de puntos, si tiene columna de orden/secuencia, si acepta el atributo
   `Logotipo` (que una de las dos variantes del XML no manda) ni cómo parsea `Aro` con formato
   decimal dependiente de cultura.
2. **El valor real del tope de puntos.** `spu_LimitePuntosManualMed_Sel` devuelve una columna
   `Puntos` (`ManualMedidasRepository.cs:209`). El número no está en el código.
3. **El catálogo de aros.** `spu_MedidasAros_Lkp` alimenta `listAros`. Los valores 5.5 / 8.5 / 11 /
   13 / 28 aparecen **solo** en la tabla `HolguraAro` y en comentarios (`:1349-1357`, `:874-893`).
   Si el catálogo de base de datos tiene un aro más, `HolguraAro()` devuelve **0** y el cálculo de
   medidas se rompe silenciosamente. No pude confirmar que los catálogos coincidan.
4. **De dónde salen los números de `HolguraAro`.** 50, 35, 32, 32, 17 px/cm están escritos a mano.
   El comentario de `:1386-1390` sugiere un origen empírico (26 px/cm) que no coincide con ninguno
   de los cinco. No sé si dependen de la resolución de pantalla, del tamaño del control o de una
   calibración física. **Esto es el corazón de la conversión px→cm y es un número mágico sin
   procedencia documentada.**
5. **El tamaño real del lienzo en ejecución.** El diseñador dice
   `Size(667, 615)` (`UscCalculaMedidas.Designer.cs:354`), pero `ValidaMedida` usa `500 / 2`
   escrito a mano como centro (`ManualMedidasEditor.cs:615`, `:635`, `:656`) y
   `CalcularTamanioImpresos` usa `400f` (`:2883`). **Tres tamaños distintos conviviendo.** No pude
   determinar cuál corresponde al lienzo en pantalla ni si el control se redimensiona en tiempo de
   ejecución. Si el lienzo real no es 500×500, la validación por talla está descentrada.
6. **Qué significa `Aro` para tipos 3 y 8 en la base de datos.** En esa ruta el atributo `Aro`
   lleva `area.Ancho` (`LogosRepository.cs:581`), no un diámetro de bastidor. Se guarda en el
   mismo campo. No sé si algún consumidor distingue ambos sentidos.
7. **Qué pasa aguas abajo con el contorno.** Encontré que se usa para calcular medidas y para
   validar que cabe. **No encontré ninguna exportación del polígono a la máquina de bordado, ni a
   un formato de ponchado, ni a un archivo.** Si el contorno alimenta algún proceso de producción
   fuera de este ERP, no está en este repositorio.
8. **Si el contorno se versiona.** Existe `spu_ContornoLogotipo_Del` por logotipo
   (`LogotiposRepository.cs:117-122`), pero no vi historial ni fecha de captura en el XML
   (el `Usuario` sí va). No sé si al recapturar se pierde el contorno anterior.
9. **Cómo se comporta la detección de cierre con escalado.** `DrawnPoligon` aplica una
   `ScaleTransform` y **reescribe** las coordenadas de los puntos a partir de la matriz
   (`ManualMedidasEditor.cs:2266-2281` → `UpdatePolygonCoordinates`, `:2284-2308`), dentro del
   evento de pintado. Es decir, el estado geométrico cambia en cada repintado si hay zoom. No pude
   determinar si eso introduce deriva acumulada en las coordenadas que finalmente se guardan.
10. **Qué hace `spu_GuardaPosicionesSolicitudLogotipo_Ins`** y los demás procedimientos del
    módulo respecto al contorno. Leí sus firmas en `Unitam.DataEntities/SolicitudLogotipos/`,
    no su implementación.

---

## Apéndice: mapa rápido de llamadas

```
UscCalculaMedidas.PictureEditAros_MouseDown       (clic sobre la imagen)
  └─ ManualMedidasEditor.AddLine                  → listPointLine += LineaItem
       └─ ValidatePointsDiameter                  → OutsideDiameter
  └─ ManualMedidasEditor.CierraPoligono(p, 15)    → closed_polygon = true
       └─ CalculaMedidasLogotipoPolygon           → Ancho / Alto en cm

UscCalculaMedidas.uiBtnCropImage_Click            (botón Recortar)
  └─ ManualMedidasEditor.BackupImage
  └─ ManualMedidasEditor.Crop / CropPedido        → recorte al bounding box

UscCalcMedidasLogotipo (guardar)
  └─ EditorPedido.SavePoints
       └─ PedidosCRUDRepository.SavePoints
            └─ XMLPartidas(list, cvelogo, usuario, aro)
                 └─ spu_pvuPuntContornoImgLogo_Ins(pPartidas, pCveLogotipo)
  └─ EditorPedido.ExpandeContornoLogotipo         → propaga los puntos a las partidas del pedido
```
