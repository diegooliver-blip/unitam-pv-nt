# Dimensiones del logotipo, tamaño y clave — lo que realmente hace el ERP

> Investigación técnica sobre el ERP de escritorio (`NT-ventas`, C#/WinForms), leída el
> 2026-09-14. Solo lectura: nada de ese código se copió a este repo.
>
> Cierra (y corrige) parte de `conocimiento/negocio/posiciones-y-aros.md` y el pendiente
> "la clave del logotipo chico se captura a mano" de `conocimiento/negocio/logotipos.md`.
>
> Cada afirmación lleva su evidencia `Archivo.cs:línea`. Lo que no consta está en §7.

---

## 1. La fórmula, escrita como fórmula

### 1.1 Bordado y familia de aro (TipoLogotipo ≠ 3 y ≠ 8)

```
ancho_cm = trunc1( (x_derecha_px − x_izquierda_px) / holgura(aro) )
alto_cm  = trunc1( (y_abajo_px   − y_arriba_px)    / holgura(aro) )
```

Evidencia — `Unitam.Core/SolicitudLogotipos/Models/ManualMedidasEditor.cs:1760-1779`
(`CalculaMedidasLogotipo`):

```csharp
double xLeft  = this.listCoordenadas.Find(x => x.IdCoordenada == 1).Coordenada.X;
double xRight = this.listCoordenadas.Find(x => x.IdCoordenada == 2).Coordenada.X;
double yTop   = this.listCoordenadas.Find(x => x.IdCoordenada == 1).Coordenada.Y;
double yDown  = this.listCoordenadas.Find(x => x.IdCoordenada == 3).Coordenada.Y;

decimal ancho = (Convert.ToDecimal(xRight) - Convert.ToDecimal(xLeft)) / this.HolguraAro();
decimal alto  = (Convert.ToDecimal(yDown)  - Convert.ToDecimal(yTop))  / this.HolguraAro();

medidas[0] = this.Truncate(ancho, 1);
medidas[1] = this.Truncate(alto, 1);
```

La misma fórmula, con una coordenada a la vez, en `CalculaMedida(tipo, m1, m2)`
(`ManualMedidasEditor.cs:1335-1347`):

```csharp
decimal anchoCalculado = (Convert.ToDecimal(m2) - Convert.ToDecimal(m1)) / this.HolguraAro();
return this.Truncate(anchoCalculado, 1);
```

Y una tercera variante para contorno poligonal (`CalculaMedidasLogotipoPolygon`,
`ManualMedidasEditor.cs:1798-1813`), que toma el _bounding box_ de los puntos del
contorno en lugar del rectángulo de la imagen. Divisor y truncado son idénticos.

**Las coordenadas son píxeles del lienzo**, no medidas: salen de
`ObtieneCoordenadasRect()` (`ManualMedidasEditor.cs:1503-1541`), que lee
`this.rec.Location` y `this.rec.Size` del `Rectangle` de la imagen en pantalla.

**El divisor depende del aro** (`ManualMedidasEditor.cs:1349-1357`, `HolguraAro()`):

| Aro            | Holgura (divisor)           |
| -------------- | --------------------------- |
| 5.5            | 50                          |
| 8.5            | 35                          |
| 11             | 32                          |
| 13             | 32                          |
| 28             | 17                          |
| cualquier otro | **0** → división entre cero |

Hay una copia exacta con parámetro, `HolguraAro(double aro)`
(`ManualMedidasEditor.cs:1359-1367`), usada al validar contra posiciones.

**`Truncate` no redondea, trunca** (`ManualMedidasEditor.cs:1028-1042`): redondea y, si el
redondeo subió, resta una unidad del último decimal. `6.89 → 6.8`, nunca `6.9`.

### 1.2 Impreso y vinil (TipoLogotipo 3 y 8): otra fórmula

Estos no usan aro, usan **área**:

```
escala_cm_por_px = area.Ancho / 400
ancho_cm = ancho_px_del_contorno * escala_cm_por_px
alto_cm  = alto_px_del_contorno  * escala_cm_por_px
```

Evidencia — `ManualMedidasEditor.cs:2870-2888` (`CalcularTamanioImpresos`):

```csharp
float anchoReal = this.area != null ? (float)this.area.Ancho : 0;
float escalaCmPorPx = anchoReal / 400f;
float anchoCm = anchoPx * escalaCmPorPx;
float altoCm  = altoPx  * escalaCmPorPx;
```

El `400f` es el lado del rectángulo azul que se dibuja como área de referencia
(`ManualMedidasEditor.cs:2890-2903`, `DibujaAreaRectangulo`): `float lado = 400f;`.

### 1.3 La unidad es **centímetros**. Confirmado, no inferido.

Cuatro evidencias independientes:

1. **La firma del método lo dice**: `public (float anchoCm, float altoCm) CalcularTamanioImpresos()`
   (`ManualMedidasEditor.cs:2870`).
2. **Los mensajes de la UI lo dicen**: `"No puede Exceder de 13 CM en Ancho para el tamaño Chico"`
   (`Unitam.UI/SolicitudLogotipos/AccionesLogotipos.cs:3022`),
   `"El ancho debe ser mayor a 27 CM y menor o igual a 60 CM para el tamaño Extra Grande"`
   (`:2994`), `"No puede Exceder de 4 CM en Alto para la opción Razon Social (Bata)"` (`:3162`).
   Las validaciones comparan contra **el mismo campo `uiAncho`/`uiAlto`** que el manual de
   medidas rellena (`AccionesLogotipos.cs:3245-3246`:
   `this.uiAlto.Text = this.boLo.Alto.ToString();`).
3. **El catálogo de medidas lo dice**: las columnas del procedimiento
   `Spu_SolLogObtieneTipoTamanoMedidasLogo` se leen como
   `m.Ancho = dr.GetValue("AnchoCm", "")` y `m.Alto = dr.GetValue("AltoCm", "")`
   (`Unitam.Repositories/SolicitudLogotipos/LogosRepository.cs:107-108`).
4. **El comentario del autor lo dice**, y además explica qué es la holgura
   (`ManualMedidasEditor.cs:1386-1391`):

   ```
   //formula para obtener el circulo de 5.5 de diametro
   /*
    * 26 = cm*px
    * 5.5 * 26 = 143
    * 143 / 2 = 71
    */
   ```

   La holgura es **píxeles por centímetro**. El círculo del aro se dibuja con diámetro
   `aro * HolguraAro()` píxeles (`ManualMedidasEditor.cs:1395-1400`), es decir
   `cm × px/cm = px`. Dividir píxeles entre px/cm devuelve centímetros. Cierra.

> El comentario habla de 26 px/cm y el código usa 50 para el aro 5.5. La constante cambió;
> la _dimensión_ (px/cm) no. Ver §7.

**Por lo tanto: el "6.8" que definió la vendedora son 6.8 centímetros.** Es un valor
compatible: cae en tamaño Chico (≤ 13 cm) y es exactamente la forma que produce
`Truncate(x, 1)` — un decimal, truncado.

---

## 2. Cómo se decide chico / mediano / grande / extra grande

**Se deriva del ancho y el alto ya calculados. No se captura.** La persona sí _puede_
elegir el tamaño en un combo, pero el ERP lo sobrescribe con lo que salga del cálculo
(`Unitam.UI/SolicitudLogotipos/UscCalculaMedidas.cs:139-147` lo escribe en pantalla;
`AccionesLogotipos.cs:3226-3228` lo impone al combo al volver del manual de medidas:
`this.lookupTamaño.EditValue = this.boLo.TamanoLogotipo.IdTamaño;`).

La función es `CalculaTamanoLogotipo(List<Tamaños> tamanos)`
(`ManualMedidasEditor.cs:1828-1899`). Trabaja sobre
`tamanoMayor = max(Ancho, Alto)` (`:1831`) y **cambia de umbral según el tipo de logotipo**.

### 2.1 Mapa de IdTamaño

| IdTamaño | Tamaño       |
| -------- | ------------ |
| 4        | Chico        |
| 3        | Mediano      |
| 2        | Grande       |
| 1        | Extra Grande |

Evidencia: `AccionesLogotipos.cs:3288-3297` — para `newValue == 2 || 3 || 4` el ERP dice
_"Debe calcular el ancho y alto en el Manual de Medidas para los tamaños **Chico, Mediano y
Grande**"_; el 1 queda fuera y es el único que `CalculaTamanoLogotipo` asigna en el rango
más alto (`:1865`). Concuerda con los rangos de §2.2 y con los mensajes "13 CM … Chico"
(`:3022`) y "27…60 CM … Extra Grande" (`:2994`).

### 2.2 Los umbrales, tal cual están en el código

**Bordado y familia — TipoLogotipo 1, 2, 5, 7** (`ManualMedidasEditor.cs:1832-1850`):

| Condición                               | IdTamaño    |
| --------------------------------------- | ----------- |
| `tamanoMayor > 0 && Ancho <= 13`        | 4 — Chico   |
| `tamanoMayor > 13 && tamanoMayor <= 20` | 3 — Mediano |
| `tamanoMayor > 20`                      | 2 — Grande  |

Sin Extra Grande. Nota: son tres `if` encadenados, no `else if`; el último que cumple gana.
El resultado neto es equivalente a `tamanoMayor <= 13 → Chico`.

**Impreso — TipoLogotipo 3** (`ManualMedidasEditor.cs:1851-1868`):

| Condición                                                                                              | IdTamaño         |
| ------------------------------------------------------------------------------------------------------ | ---------------- |
| `tamanoMayor > 0 && tamanoMayor <= 13`                                                                 | 4 — Chico        |
| `tamanoMayor > 13 && tamanoMayor <= 20`                                                                | 3 — Mediano      |
| `(Ancho > 20 && Ancho <= 36 && tamanoMayor <= 36) \|\| (Alto > 20 && Alto <= 38 && tamanoMayor <= 38)` | 2 — Grande       |
| `(Ancho > 36 && Ancho <= 38 && tamanoMayor <= 38) \|\| (Alto > 38 && Alto <= 58 && tamanoMayor <= 58)` | 1 — Extra Grande |

El 38×58 del último renglón coincide exactamente con la descripción de la clave real
`LG006B — LOGOTIPO IMPRESO EXTRA GRANDE (38X58)`
(`datos-reales/catalogo-bordado/tamanos_logotipos.csv`). **TipoLogotipo 3 = Impreso.**

**Vinil — TipoLogotipo 8** (`ManualMedidasEditor.cs:1869-1886`):

| Condición                                                                                              | IdTamaño    |
| ------------------------------------------------------------------------------------------------------ | ----------- |
| `tamanoMayor > 0 && tamanoMayor <= 13`                                                                 | 4 — Chico   |
| `tamanoMayor > 13 && tamanoMayor <= 20`                                                                | 3 — Mediano |
| `(Ancho > 20 && Ancho <= 27 && tamanoMayor <= 27) \|\| (Alto > 20 && Alto <= 22 && tamanoMayor <= 22)` | 2 — Grande  |
| _(Extra Grande está comentado en el código)_                                                           | —           |

El 27×22 coincide con `VINR0G — VINIL REFLEJANTE GRANDE 27X22`, y el 13×13 del Chico con
`VINRCH — VINIL REFLEJANTE CHICO 13X13` (mismo CSV). **TipoLogotipo 8 = Vinil.**

El Extra Grande de vinil está comentado en `CalculaTamanoLogotipo` (`:1884`) pero **sí se
valida a mano en la UI** (`AccionesLogotipos.cs:2982-3005` y `:3092-3115`):

- ancho: `> 27 && <= 60`
- alto: `> 0 && <= 2.54`

`2.54` es una pulgada, y `VINIREG — VINIL REFLEJENATE EXTRA GRANDE 1 PULG X 60CM MAX`
lo confirma. Es el único tamaño que **no** exige pasar por el manual de medidas
(`AccionesLogotipos.cs:3299-3314`: elegir Extra Grande borra lo capturado).

### 2.3 El caso aparte: "Mediano" con sub-opción

Para tipos fuera de {1,2,3,5,7,8} el tamaño **sí se captura** y hay validación manual con un
segundo selector, `uiMedidasMediano` (`AccionesLogotipos.cs:3037-3073`):

| Sub-opción (`SelectedIndex`)   | Ancho máx | Alto máx |
| ------------------------------ | --------- | -------- |
| 0 — Razón Social (Bata)        | 23 cm     | 4 cm     |
| 1 — Logo, Pecho, Espalda, etc. | 20 cm     | 20 cm    |

Y para Chico en esos tipos: 13 cm de ancho y 13 cm de alto
(`:3010-3034` y `:3120-3144`).

### 2.4 De dónde sale el aro

El aro no lo teclea nadie: se deriva de las posiciones elegidas.
`ObtieneMedidaAro()` (`ManualMedidasEditor.cs:760-847`) toma, por cada posición, su medida
según `CDiametro`/`VDiametro`:

- `CDiametro == "S" && VDiametro == ""` → `posicion.Diametro`
- `CDiametro == "S" && VDiametro == "W"` → `posicion.Ancho`
- `CDiametro == "S" && VDiametro == "H"` → `posicion.Alto`
- `CDiametro == "N"` → `ObtieneAroPorMedida(max(Ancho, Alto))`

y luego `ArosPosicionesSelec` se queda con **el aro mínimo** del rango
(`:899-916`: `this.aro = this.listArosPosc.AsQueryable().Min();`). Es decir: **manda la
posición más chica** — coherente con la regla R16 ya documentada ("se digitaliza contra la
prenda de área más pequeña").

`ObtieneAroPorMedida(medida)` (`:849-897`) sube al siguiente aro que alcance, con tope 28.

La lista de aros **viene de base de datos**, no está en código:
`spu_MedidasAros_Lkp` → columna `Aro`
(`Unitam.Repositories/SolicitudLogotipos/ManualMedidasRepository.cs:235-247`). Los valores
5.5 / 8.5 / 11 / 13 / 28 están _codificados_ aparte, en la validación de captura de
posiciones (`Unitam.UI/Posiciones/UscPosicionesEdit.cs:39`) y en `HolguraAro()`. Si sistemas
da de alta un aro nuevo en la tabla, `HolguraAro()` devuelve 0 y el cálculo revienta.

**Corrección a `conocimiento/negocio/posiciones-y-aros.md`:** ahí se afirma que el ancho y
el alto de una posición "son diámetros de aro". Eso es cierto **solo cuando la posición está
marcada con diámetro**. La validación de `UscPosicionesEdit.cs:1185-1230` está dentro de
`if (this.uiCheckCDiametro.Checked)` y además elige qué columna validar según `VDiametro`
(1 = ancho, 2 = alto). Con `CDiametro == "N"` el ancho y el alto son centímetros libres.
Los datos reales lo confirman: `datos-reales/catalogo-bordado/posiciones_bordado.csv`
tiene `ancho_max_cm` en 6, 8, 10, 15, 24, 30, 35, 36, 38, 40, 58 — valores que no son aros.

---

## 3. La clave del logotipo (la "clave del logotipo chico")

**No es una clave del logotipo. Es la clave del _renglón de precio_: tipo × tamaño.**

### 3.1 El patrón

De `datos-reales/catalogo-bordado/tamanos_logotipos.csv` (40 renglones, dato real ya en el
repo). Muestra:

| tipo    | tamaño       | clave     | descripción                                           |
| ------- | ------------ | --------- | ----------------------------------------------------- |
| Bordado | Chico        | `LG001A`  | LOGOTIPO BORDADO CHICO                                |
| Bordado | Mediano      | `LG001C`  | LOGOTIPO BORDADO MEDIANO PAGINA INTERNET (O) R/SOCIAL |
| Bordado | Grande       | `LG001B`  | LOGOTIPO BORDADO GRANDE                               |
| Bordado | Chico        | `LG018A`  | LOGOTIPO BORDADO CUBREBOCAS PAQ/5                     |
| Bordado | Chico        | `LGCBS0`  | LOGOTIPO BORDADO CHICO SERVILLETA PAQ/25              |
| Impreso | Chico        | `LG008A`  | LOGOTIPO IMPRESO CHICO                                |
| Impreso | Extra Grande | `LG006B`  | LOGOTIPO IMPRESO EXTRA GRANDE (38X58)                 |
| Parche  | Chico        | `LG003D`  | LOGOTIPO BORDADO PARCHE CHICO                         |
| Gorra   | Chico        | `LG014A`  | LOGOTIPO BORDADO GORRA                                |
| Gorra   | Chico        | `LG020A`  | LOGOTIPO BORDADO GORRA 3D                             |
| Vinil   | Chico        | `VINRCH`  | VINIL REFLEJANTE CHICO 13X13                          |
| Vinil   | Extra Grande | `VINIREG` | VINIL REFLEJENATE EXTRA GRANDE 1 PULG X 60CM MAX      |

**No hay fórmula.** `LG` + tres dígitos + una letra domina, pero:

- la letra final no codifica el tamaño de forma consistente (`LG001A` chico / `LG001B`
  grande / `LG001C` mediano, pero `LG003D` chico y `LG004D` grande);
- hay claves con estructura distinta (`LGCBS0`, `LGMIS0`, `LGGBS0` — servilletas);
- el vinil usa otro prefijo por completo (`VINRCH`, `VINR0M`, `VINR0G`, `VINIREG`, `VINCCH`).

Es un **catálogo**, no un algoritmo. Se consulta, no se calcula.

### 3.2 Quién la asigna

Sale del procedimiento `Spu_SolLogObtieneTamanoLogo`, que recibe exactamente tres
parámetros (`Unitam.DataEntities/SolicitudLogotipos/Spu_SolLogObtieneTamañoLogo.cs:12-16`):

```csharp
public Spu_SolLogObtieneTamañoLogo() : base("Spu_SolLogObtieneTamanoLogo")
{
    AddParameter("tamano", System.Data.DbType.Int32);
    AddParameter("bordado");
    AddParameter("bordado3D");
}
```

y devuelve filas `(cve_logotipo, descripcion)`
(`Unitam.Repositories/SolicitudLogotipos/LogosRepository.cs:250-265`).

Los tres parámetros se arman en `ObtinenTamañosTipologoTamaño()`
(`Unitam.UI/SolicitudLogotipos/AccionesLogotipos.cs:1331-1377`):

```csharp
string Tipo = lookupTipoLogo.Text.Substring(0,1);     // :1333  ← primera letra del tipo
if (lookupTipoLogo.Text=="Pin") { Tipo = "N"; }        // :1335-1338
int tamaño = Framework.Utils.IsNull(this.lookupTamaño.EditValue, 0);  // :1340  ← IdTamaño
int bordado3D = 3;                                     // :1341  ← 3 = "no aplica"
if (Tipo == "G" && tamaño == 4)                        // :1343  ← Gorra + Chico
{
    if (this.boLo.Posiciones.FindAll(x => x.EspecificacionPosic.Contains("3D")).Count > 0)
        bordado3D = 1; else bordado3D = 0;             // :1347-1354
}
this.boLo.ObtieneListadoTamañoLog(Tipo, tamaño, bordado3D);  // :1357
```

`Tipo` es **la primera letra de la descripción del tipo de logotipo**: Bordado→`B`,
Impreso→`I`, Parche→`P`, **Gorra→`G`**, Vinil→`V`, Pin→`N` (forzada). Los tipos del CSV
encajan: "Bordado", "Bordado con Aplicación" y "Bordado dry action" comparten `B` y, en
efecto, comparten exactamente las mismas claves en el CSV.

Y aquí está el remate — **cuando el filtro deja una sola opción, el ERP la pone solo**
(`AccionesLogotipos.cs:1361-1367`):

```csharp
if (this.boLo.tamañoLogos.Count() == 1)
{
    Core.SolicitudLogotipos.DTO.TamañoLogotipos item = boLo.tamañoLogos.FirstOrDefault();
    PopUpCveTamaño.Text = item.cve_logotipo;
    lbldescCveTamaño.Text = item.descripcion;
    this.boLo.CveTamanoOrigen = item.cve_logotipo;
}
```

Si quedan varias, la persona elige de una rejilla con doble clic
(`gridView2_DoubleClick`, `AccionesLogotipos.cs:1378-1384`), y el guardado no procede sin
ella (`:1742-1748`): `MessageBox.Show("Debe seleccionar una clave de tamaño");`.

El caso Gorra+Chico existe precisamente porque hay **dos** claves (`LG014A` y `LG020A`) y el
flag `bordado3D` las desempata. Hay una versión anterior del mismo criterio, comentada, en
`Unitam.UI/SolicitudLogotipos/UscManualMedidas.cs:592-597`:

```csharp
//string cve_tam = "LG014A";
//if (this.bo.Posiciones.Count > 0)
//{
//    if (this.bo.Posiciones.FindAll(x => x.EspecificacionPosic.Contains("3D")).Count > 0)
//        cve_tam = "LG020A";
//}
```

**Conclusión:** "se captura a mano" es una media verdad. Se _selecciona_ de una lista
filtrada por tipo + tamaño (+ 3D). Muchas veces no hay nada que elegir y el ERP la pone
solo. Lo que no está automatizado es el caso en que el catálogo trae varias opciones para
el mismo tipo+tamaño (cubrebocas, servilletas, bordado normal): ahí decide la persona y
**no hay regla en el código que diga cuál corresponde**.

---

## 4. El código de logotipo (el 25377)

**Lo genera el servidor. El cliente no lo calcula ni lo propone.**

`cve_logotipo` es un parámetro **de salida** de tamaño 15 del procedimiento
`Spu_SolLogInsertaNvoLog` (`Unitam.DataEntities/SolicitudLogotipos/Spu_SolLogInsertaNvoLog.cs:30`):

```csharp
AddParameter("cve_logotipo", 15, DatabaseQueryParameterDirection.Output);
```

El repositorio lo manda **en nulo** y se queda con lo que devuelva
(`Unitam.Repositories/SolicitudLogotipos/LogosRepository.cs:72-84`):

```csharp
sp.Cve_logotipo = null;
sp.Tipo = "N";
...
this.ExecuteNonQuery(sp);
string logo = sp.Cve_logotipo;
return logo;
```

Para recodificaciones hay un procedimiento distinto,
`Spu_SolLogGeneraRecodificacion`, donde la clave entra **y sale** (`InputOutput`,
`Spu_SolLogGeneraRecodificacion.cs:13`): recibe la clave del logo original y devuelve la de
la recodificación.

**El algoritmo vive en T-SQL, fuera de este código.** No es secuencia ni aleatorio _según
lo que se pueda comprobar aquí_: no hay nada en C# que lo derive. Ver §7.

> Nota sobre `Spu_ClaveLogotipoRand_Sel` (`Unitam.DataEntities/Posiciones/`). El nombre
> engaña: **no genera claves de logotipo**. Recibe `pIdGrupo`, `pIdLinea`, `pIdSubLinea` y
> devuelve una columna `ClavePosicion`; el método que lo envuelve se llama
> `ObtieneClavePosicion` (`Unitam.Repositories/Posiciones/PosicionEditRepository.cs:222-241`).
> Es para traer una posición de muestra al editar el catálogo de posiciones. Pista falsa.

---

## 5. Funciones del ERP reutilizables

Todas viven en `Unitam.Core/SolicitudLogotipos/Models/ManualMedidasEditor.cs` salvo donde
se indique. `ManualMedidasEditor` se construye con un `IManualMedidasRepository`
(`:77`), o sea que la capa de datos es inyectable.

| Función                                                            | Línea       | Recibe                                          | Devuelve                                                   |
| ------------------------------------------------------------------ | ----------- | ----------------------------------------------- | ---------------------------------------------------------- |
| `CalculaMedida(int tipo, double m1, double m2)`                    | 1335        | `tipo` 1=ancho / 2=alto, dos coordenadas en px  | `decimal` cm, truncado a 1 decimal                         |
| `CalculaMedidasLogotipo()`                                         | 1760        | nada (usa `listCoordenadas` y `aro` del editor) | `decimal[2]` = `{ancho_cm, alto_cm}`                       |
| `CalculaMedidasLogotipoPolygon()`                                  | 1781        | nada (usa `listPointLine`)                      | void — escribe `this.Ancho` y `this.Alto`                  |
| `CalcularTamanioImpresos()`                                        | 2870        | nada (usa `listPointLine` y `area`)             | `(float anchoCm, float altoCm)`                            |
| `CalculaTamanoLogotipo(List<Tamaños> tamanos)`                     | 1828        | catálogo de tamaños                             | void — escribe `this.Tamano` (`IdTamaño`, `Descripcion`)   |
| `HolguraAro()` / `HolguraAro(double aro)`                          | 1349 / 1359 | aro                                             | `int` px/cm, **0 si el aro no está en la tabla**           |
| `Truncate(decimal d, byte decimals)`                               | 1028        | valor y decimales                               | truncado, no redondeado                                    |
| `ObtieneMedidaAro()`                                               | 760         | nada (usa `posiciones`)                         | void — escribe `this.aro` (o `this.area` para tipos 3 y 8) |
| `ObtieneAroPorMedida(double medida)`                               | 849         | medida en cm                                    | aro que la contiene, tope 28                               |
| `ObtieneDiametroPosic(MedidasPosicItem)`                           | 736         | una posición                                    | medida efectiva según `CDiametro`/`VDiametro`              |
| `ValidaMedida(decimal ancho, decimal alto, MedidasPosicItem item)` | 515         | medidas y posición                              | `true` = **excede** la posición                            |
| `ValidaMedidaPosicionTalla(...)`                                   | 2797        | posición, partida, logo, editor de pedido       | `bool` — valida contra las medidas talla por talla         |
| `ObtenerMedidasAros()`                                             | 2777        | nada                                            | llena `listAros` desde `spu_MedidasAros_Lkp`               |
| `ObtenerMedidasAreas(int tipoLogotipo)`                            | 2782        | tipo                                            | llena `listAreas` desde `spu_MedidasAreas_Lkp`             |

Secuencia real de invocación, tal como la ejecuta la pantalla
`Unitam.UI/SolicitudLogotipos/UscCalculaMedidas.cs`:

```
ObtenerMedidasAros() / ObtenerMedidasAreas(tipo)   → catálogos
ObtieneMedidaAro()                                 → this.aro  (o this.area)
LineasPorMedida()                                  → rectángulo del aro en px
ObtieneCoordenadasRect()                           → listCoordenadas
CalculaMedidasLogotipo()  |  CalculaMedidasLogotipoPolygon()   → Ancho, Alto en cm   (:118, :210)
CalculaTamanoLogotipo(tamaños)                     → Tamano.IdTamaño / Descripcion   (:139)
ObtinenTamañosTipologoTamaño()                     → clave de tamaño                 (AccionesLogotipos.cs:1331)
InsertaLogotipoEncabezadoObs(...)                  → cve_logotipo del servidor       (AccionesLogotipos.cs:2056)
```

Del lado de datos, los procedimientos que hacen falta y que **no** hay que reimplementar:

| Procedimiento                            | Recibe                           | Devuelve                                                                     |
| ---------------------------------------- | -------------------------------- | ---------------------------------------------------------------------------- |
| `spu_MedidasAros_Lkp`                    | —                                | `Aro`                                                                        |
| `spu_MedidasAreas_Lkp`                   | `pTipoLogotipo`                  | `Ancho`, `Alto`                                                              |
| `Spu_SolLogObtieneTipoTamanoMedidasLogo` | `accion`                         | tipos, colores, y medidas `AnchoCm`/`AltoCm` por `Id_TipoLogo` × `Id_Tamano` |
| `Spu_SolLogObtieneTamanoLogo`            | `tamano`, `bordado`, `bordado3D` | `cve_logotipo`, `descripcion`                                                |
| `spu_MedidasPorTallas_Sel`               | `pIdPosicionPrenda`              | medidas por talla, escala numérica y alfa                                    |
| `Spu_SolLogInsertaNvoLog`                | 23 parámetros                    | `cve_logotipo` (**salida**)                                                  |
| `Spu_SolLogGeneraRecodificacion`         | clave original + 14              | clave nueva (entrada/salida)                                                 |
| `Spu_LimitePuntosManualMed_Sel`          | —                                | límite de puntos del contorno                                                |

---

## 6. Qué se puede automatizar y qué no

### Se puede automatizar hoy, sin pedir nada

1. **Derivar el tamaño a partir de ancho y alto en cm.** Los umbrales de §2.2 son
   deterministas y están completos para los tipos 1, 2, 3, 5, 7 y 8. Es la parte que hoy la
   vendedora no tiene que pensar y tampoco debería pensar en la plataforma.
2. **Derivar el aro a partir de las posiciones elegidas** (§2.4). Depende solo del catálogo
   de posiciones, que ya está pedido a sistemas.
3. **Preseleccionar la clave de tamaño cuando el catálogo deja una sola opción.** Con
   `tamanos_logotipos.csv` (dato real ya en el repo) basta: filtrar por
   `tipo` × `tamaño` y, si hay un único renglón, ponerlo. Es exactamente lo que hace el ERP
   (`AccionesLogotipos.cs:1361`), y cubre Bordado Mediano/Grande, Impreso completo, Parche
   completo, Vinil completo.
4. **Desempatar Gorra + Chico por 3D**, si la posición trae "3D" en su especificación
   (`AccionesLogotipos.cs:1343-1354`).
5. **Validar que el logotipo no exceda la posición y la talla** antes de cerrar el pedido
   (`ValidaMedida`, `ValidaMedidaPosicionTalla`).

### No se puede automatizar

1. **Calcular el ancho y el alto sin la imagen y sin el lienzo.** La fórmula es
   píxeles/holgura: no hay medida hasta que alguien encuadra el logotipo sobre el aro. Se
   puede reproducir en el navegador (es aritmética trivial), pero **requiere el mismo
   canvas y la misma escala**, y la escala del ERP está atada a constantes de su propia
   ventana (`400f` en impresos, `HolguraAro()` en bordado). Replicarlo mal produce medidas
   que se ven razonables y están mal.
2. **Elegir entre varias claves del mismo tipo+tamaño.** Bordado Chico tiene tres
   (`LG001A`, `LG018A` cubrebocas, `LGCBS0` servilleta). La regla que las distingue es de
   producto (qué prenda es), y **no está en el código del ERP**: la decide la persona.
3. **Generar el código de logotipo.** Vive en el servidor y debe seguir viviendo ahí; es la
   llave del expediente y de las imágenes en disco
   (`{cve_sucursal}\{cve_logo}.jpg`, `Unitam.Core/SolicitudLogotipos/DTO/Logotipo.cs:26`).
   Inventarlo del lado del cliente rompe la trazabilidad.

---

## 7. PENDIENTE DE CONFIRMAR

1. **El algoritmo del código de logotipo (25377).** Está en T-SQL, dentro de
   `Spu_SolLogInsertaNvoLog`. No consta si es secuencia, `IDENTITY`, secuencia por sucursal
   o mezcla. `varchar(15)` admite más que dígitos. **Pedir a sistemas el cuerpo del
   procedimiento** (o, como mínimo: ¿es único global o por sucursal?, ¿se reutiliza?, ¿qué
   devuelve `Spu_SolLogGeneraRecodificacion`?).
2. **La tabla real de aros.** El código lee `spu_MedidasAros_Lkp`, pero `HolguraAro()` solo
   conoce 5.5 / 8.5 / 11 / 13 / 28 y devuelve **0** para cualquier otro, lo que provoca
   división entre cero. Hay que confirmar que la tabla no tiene más renglones.
3. **Por qué el aro 5.5 usa holgura 50 y el comentario del autor dice 26.** La constante
   cambió en algún momento. No afecta la _unidad_ (px/cm) pero sí cualquier intento de
   reproducir el lienzo. Confirmar contra una medición física.
4. **Por qué 11 y 13 comparten holgura 32.** Si la holgura fuera px/cm real, aros distintos
   darían escalas distintas. Con 32 para ambos, el círculo de 11 se dibuja de 352 px y el
   de 13 de 416 px, pero **un mismo recorte en píxeles mide lo mismo en cm en los dos**.
   O es intencional, o es un valor heredado. Confirmar con bordado.
5. **El mapa completo `idTipoLogo` → descripción.** Confirmados por evidencia cruzada:
   3 = Impreso, 5 = Gorra, 8 = Vinil. Sin confirmar: 1, 2, 6, 7 (se sabe que 6 no exige
   tela de muestra ni color de hilo, `AccionesLogotipos.cs:1754`, `:1756`). El catálogo sale
   de `Spu_SolLogObtieneTipoTamanoMedidasLogo` tabla 0.
6. **La regla que elige entre claves del mismo tipo+tamaño** (Bordado Chico: `LG001A` vs
   `LG018A` cubrebocas vs `LGCBS0` servilleta). Es una regla de producto que no está en el
   código. Preguntar a mostrador.
7. **Qué es exactamente `opcionTamano`** más allá del índice 0/1 de Razón Social (Bata) vs
   Logo/Pecho/Espalda (`AccionesLogotipos.cs:3043-3064`), y para qué tipos aplica: la
   validación de §2.3 corre **solo** para tipos fuera de {1,2,3,5,7,8}, que son justamente
   los tipos sin confirmar.
8. **Tamaño Extra Grande de vinil.** Está comentado en `CalculaTamanoLogotipo` (`:1884`) y
   validado a mano en la UI. No se deriva: se elige. Confirmar si es intencional.
9. **Si `Ancho`/`Alto` se guardan con un decimal o como texto.** `Spu_SolLogInsertaNvoLog`
   los recibe como **string** (`AddParameter("ancho")` sin tipo, y
   `sp.Ancho = this.uiAncho.Text`). El campo de la UI puede contener `"A PROPORCION"`
   (`AccionesLogotipos.cs:2952`, `:2957`). Confirmar qué acepta la base.
10. **La equivalencia del lienzo.** Para reproducir la fórmula en la plataforma hay que
    saber el tamaño real del `PictureEdit` del ERP (`lienzo.Width`). No consta como
    constante en el código leído.

---

## Fuentes

Código del ERP (solo lectura, `NT-ventas`):

- `Unitam.Core/SolicitudLogotipos/Models/ManualMedidasEditor.cs`
- `Unitam.Core/SolicitudLogotipos/DTO/{Tamaños,Area,AroItem,Medidas,TamañoLogotipos,TipoDeLogotipos}.cs`
- `Unitam.UI/SolicitudLogotipos/{AccionesLogotipos,UscCalculaMedidas,UscManualMedidas}.cs`
- `Unitam.UI/Posiciones/UscPosicionesEdit.cs`
- `Unitam.Repositories/SolicitudLogotipos/{LogosRepository,ManualMedidasRepository}.cs`
- `Unitam.Repositories/Posiciones/PosicionEditRepository.cs`
- `Unitam.DataEntities/SolicitudLogotipos/Spu_SolLog*.cs`, `Spu_Medidas*_Lkp.cs`
- `Unitam.DataEntities/Posiciones/Spu_ClaveLogotipoRand_Sel.cs`

Datos reales ya en este repo:

- `datos-reales/catalogo-bordado/tamanos_logotipos.csv`
- `datos-reales/catalogo-bordado/posiciones_bordado.csv`
