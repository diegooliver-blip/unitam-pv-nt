# Técnica → prenda → posición → talla: qué restringe a qué

> Investigación técnica sobre el ERP de escritorio (`NT-ventas`, C#/WinForms), leída el
> 2026-09-14. Solo lectura: nada del ERP se copió a este repo.
> Alcance: `Unitam.UI/SolicitudLogotipos/`, `Unitam.Core/SolicitudLogotipos/`,
> `Unitam.Repositories/SolicitudLogotipos/`, `Unitam.DataEntities/SolicitudLogotipos/`,
> `Unitam.Core/Posiciones/`, `Unitam.UI/Posiciones/`, `Unitam.Core/Pedidos/`,
> `Unitam.UI/Pedidos/`.
>
> Cada afirmación lleva `Archivo.cs:línea`. Lo que no se encontró está marcado
> **PENDIENTE DE CONFIRMAR** y no se rellenó por parecer razonable.

---

## 1. El mapa de restricciones

La cadena no es lineal: hay dos caminos que convergen en la medida final.

```
                     ┌──────────────────────────────────────────┐
                     │  TÉCNICA  (Id_TipoLogo: 1,2,3,4,5,6,7,8) │
                     └──────────────────────────────────────────┘
                        │            │             │          │
         ┌──────────────┘            │             │          └───────────────┐
         ▼                           ▼             ▼                          ▼
  GRUPO de prenda            TIPO de prenda   TELA DE MUESTRA           TAMAÑOS
  (PT_PLAYERA,               (Id_TipoPrenda)  (artículo real,           permitidos
   PT_CAMISA, …)                              filtrado por técnica)     (Id_Tamano)
         │                           │
         └─────────────┬─────────────┘
                       ▼
                  VISTA de la prenda (frente / espalda / …)
                       │
                       ▼
                  REGIÓN del cuerpo
                       │
                       ▼
        ┌──────────────────────────────────────────────┐
        │ POSICIÓN = Lin + SubLin + ClavePosic         │
        │  (depende de la línea y sublínea de la prenda)│
        └──────────────────────────────────────────────┘
                       │
                       ▼
            MEDIDA POR TALLA de esa posición
            (Ancho, Alto, Diametro, C_Diametro, V_Diametro)
                       │
                       ▼
        ┌──────────────────────────────────────────────┐
        │  ARO (bordado)   ·   ÁREA (impreso / vinil)  │
        │  = el MÍNIMO de todas las posiciones elegidas│
        └──────────────────────────────────────────────┘
                       │
                       ▼
            Medida real del logotipo (ancho × alto en cm)
                       │
                       ▼
               TAMAÑO derivado (Chico / Mediano / Grande / Extra Grande)
                       │
                       ▼
            Clave de tamaño (cve_logotipo) = lo que se cobra
```

Además hay dos filtros transversales que atraviesan toda la cadena y que **no** son
propiedades del logotipo sino del conjunto de posiciones ya elegidas:

- **`Girado`** — si el bordado va girado. Se fija con la primera posición elegida y a partir
  de ahí filtra grupos, tipos de prenda, vistas y posiciones.
- **`Bordado3D`** — si alguna posición elegida tiene "3D" en su `Especificacion`. Mismo
  efecto de filtro.

`Unitam.Core/SolicitudLogotipos/Models/ManualMedidasEditor.cs:230`

```csharp
public int Valida3D
{
    get
    {
        int b3D = 0;
        if (this.posiciones.Count > 0)
        {
            if (this.posiciones.FindAll(x => x.EspecificacionPosic.Contains("3D")).Count > 0)
                b3D = 1;
            else
                b3D = 2;
        }
        return b3D;
    }
}
```

O sea: `0` = todavía no hay posiciones, `1` = hay una posición 3D, `2` = hay posiciones y
ninguna es 3D. **No es un booleano, es un estado de tres valores**, y `Unitam.UI/Solicitud­Logotipos/UscManualMedidas.cs:87-93` agrega un cuarto (`"3"`) para `EsGirado` cuando la
técnica es impreso o vinil:

```csharp
if (posic != null && this.EditorSol.TipoLogotipo != 3 && this.EditorSol.TipoLogotipo != 8)
{
    this.bo.EsGirado = (posic.Girado == true) ? "1" : "0";
}
else
{
    this.bo.EsGirado = "3";
}
```

---

## 2. El catálogo de técnicas (`TipoLogo`)

### 2.1 Dónde vive

**El catálogo vive en la base, no en el código.** Lo trae un solo procedimiento que devuelve
tres tablas de golpe (técnicas, colores de hilo, medidas por técnica×tamaño):

`Unitam.DataEntities/SolicitudLogotipos/Spu_SolLogObtieneTipoTamañoMedidasLogo.cs:12`

```csharp
public Spu_SolLogObtieneTipoTamañoMedidasLogo()
    : base("Spu_SolLogObtieneTipoTamanoMedidasLogo")
{
    AddParameter("accion");
}
```

`Unitam.Repositories/SolicitudLogotipos/LogosRepository.cs:88-142` lo consume:

```csharp
DataSet dts = this.GetDataSet(sp);
logos    = dts.Tables[0];   // Id_TipoLogo, Descripcion
Colores  = dts.Tables[1];   // cve_color, color, rgb, activo
Medidas  = dts.Tables[2];   // Id_TipoLogo, Id_Tamano, tTamano, AnchoCm, AltoCm
```

La entidad es mínima — `Unitam.Core/SolicitudLogotipos/DTO/TipoDeLogotipos.cs`:

```csharp
public class TipoDeLogotipos
{
    public int idTipoLogo { get; set; }
    public string Descripcion { get; set; }
}
```

**PENDIENTE DE CONFIRMAR:** el vaciado literal de la tabla (Id_TipoLogo, Descripcion,
vigencia). Lo de abajo son los nombres que el propio código escribe como literales de cadena
y compara contra `Descripcion`; alcanzan para 6 de los 8 valores.

### 2.2 Los valores, con la evidencia de cada uno

| Id    | Nombre                                                                 | Evidencia                                                                                                                                                                                                                                                                                                                                                                    |
| ----- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1** | _bordado_ (variante base) — nombre exacto PENDIENTE                    | Agrupado como bordado en `Unitam.Core/Pedidos/Models/EditorPedido.cs:3049`. Sin restricción de grupo (`ManualMedidasEditor.cs:1977-1980`). Grupo por omisión `PT_CAMISA` (`UscManualMedidas.cs:100`). Exige al menos una posición que no sea de gorra (`UscManualMedidas.cs:624-631`).                                                                                       |
| **2** | _bordado_ (segunda variante) — nombre exacto PENDIENTE                 | Bordado (`EditorPedido.cs:3049`). Excluye gorra y playera (`ManualMedidasEditor.cs:1973-1976`).                                                                                                                                                                                                                                                                              |
| **3** | **Impreso**                                                            | `AccionesLogotipos.cs:1015` `//TipoLogo = 3 Impreso`; `AccionesLogotipos.cs:2634` compara `Tipo.ToUpper() != "IMPRESO"`; `EditorPedido.cs:3050` `//Cuantas impresiones y viniles`.                                                                                                                                                                                           |
| **4** | **Parche**                                                             | `AccionesLogotipos.cs:1063-1064` `// solamente para parches se puede elegir el ribete` → `if (TipoLogo==4) SeleccionarRibete(true);`; `AccionesLogotipos.cs:543` `if (boLo.InfoLogos.Tipo == "Parche") ObtieneColoresRibete();`.                                                                                                                                             |
| **5** | **Gorra**                                                              | `UscManualMedidas.cs:100` `(TipoLogotipo == 5) ? "PT_GORRA"`; `UscManualMedidas.cs:616-621` exige al menos una posición `IdClase == "PT_GORRA"`; `AccionesLogotipos.cs:2632` compara `Tipo.ToUpper() != "GORRA"`. Es bordado (`EditorPedido.cs:3049`).                                                                                                                       |
| **6** | **Pin**                                                                | `AccionesLogotipos.cs:1336` `if (lookupTipoLogo.Text=="Pin") Tipo = "N";`; `AccionesLogotipos.cs:979-982` `if (TipoLogo == 6) this.popUpTelaMuestra.Enabled = false;` (única técnica sin tela de muestra); `AccionesLogotipos.cs:1264` y `:2825` excluyen 5 y 6 juntos, y `:2632` excluye `"GORRA"` y `"PIN"` juntos. **Inferencia fuerte, no literal directo — confirmar.** |
| **7** | _bordado_ restringido a playera/camisa/blusa — nombre exacto PENDIENTE | Bordado (`EditorPedido.cs:3049`). Grupo por omisión `PT_PLAYERA` (`UscManualMedidas.cs:101`). Es la única técnica con lista blanca de tipos de prenda (`ManualMedidasEditor.cs:267-320`). **Es el candidato a "bordado dry", pero el código no lo nombra.**                                                                                                                  |
| **8** | **Vinil**                                                              | `AccionesLogotipos.cs:1116-1125` el combo `uiLkpTipoVinil` solo es visible con `TipoLogo == 8`; `AccionesLogotipos.cs:521` `boLo.InfoLogos.Tipo.ToUpper() == "VINIL"`; `AccionesLogotipos.cs:2635` `Tipo.ToUpper() != "VINIL"`.                                                                                                                                              |

### 2.3 La partición grande: bordado vs. impresión

Toda la lógica del ERP se parte en dos familias. La evidencia más limpia está en
`Unitam.Core/Pedidos/Models/EditorPedido.cs:3049-3050`:

```csharp
IEnumerable<PedidoItemPersonalizacion> xpartB = this.items.SelectMany(x => x.Personalizacion)
    .Where(y => y.IdTipoLogotipo == 1 || y.IdTipoLogotipo == 2 || y.IdTipoLogotipo == 5 || y.IdTipoLogotipo == 7); //Cuantos bordados
IEnumerable<PedidoItemPersonalizacion> xpartI = this.items.SelectMany(x => x.Personalizacion)
    .Where(y => y.IdTipoLogotipo == 3 || y.IdTipoLogotipo == 8); //Cuantas impresiones y viniles
```

- **Bordado: 1, 2, 5, 7** → trabajan con **aro** (bastidor físico).
- **Impresión: 3, 8** → trabajan con **área** (rectángulo de impresión).
- **4 (Parche) y 6 (Pin)** quedan fuera de ambas: no entran al Manual de Medidas.

Quién entra al Manual de Medidas (la pantalla donde se digitaliza) —
`AccionesLogotipos.cs:1016-1017` y de nuevo, idéntico, en `:1076-1077`, `:1165-1166`,
`:1972-1973`, `:2971`, `:3081`:

```csharp
if (TipoLogo == 1 || TipoLogo == 2 || TipoLogo == 5 //se deshabilita gorra temporalmente
    || TipoLogo == 7 || TipoLogo == 3 || TipoLogo == 8) //Habilitados para Manual Medidas
```

Para esas seis técnicas el ancho y el alto **quedan en solo lectura**: no se teclean, se
calculan en el Manual de Medidas (`AccionesLogotipos.cs:1018-1023`). Para 4 y 6 se teclean a
mano.

Otros efectos por técnica:

- **3 y 8 no llevan hilos**: `AccionesLogotipos.cs:1054-1057` `if (TipoLogo==3 || TipoLogo == 8) DeshabilitaColores(false);`. En 8 además se limpia y bloquea la tabla de hilos (`:988-996`).
- **8 muestra `uiLkpTipoVinil`** (`spu_TipoVinil_Lkp`), catálogo aparte de tipo de vinil (`AccionesLogotipos.cs:1116-1125`).
- **4 muestra el color de ribete** (`AccionesLogotipos.cs:1063-1071`).
- **5 solo admite dos tamaños**: `AccionesLogotipos.cs:1000-1003`
  `boLo.tamaños.Where(x => x.IdLogo == TipoLogo && (x.IdTamaño == 3 || x.IdTamaño == 4))`.

---

## 3. Cómo se relacionan logotipo, técnica, posición, prenda y talla

### 3.1 El modelo de datos real

**Un logotipo (`cve_logo`) tiene UNA técnica y UN tamaño, y N posiciones.** La relación
logotipo↔posición es de muchos a muchos y guarda una copia congelada de las medidas de la
posición en el momento de digitalizar.

Lo que se escribe, en XML, hacia `Spu_GuardaPosicionesSolicitudLogotipo_Ins` —
`Unitam.Repositories/SolicitudLogotipos/LogosRepository.cs:431-470`:

```
IdPosicionPrenda, ClavePosic, Lin, SubLin, IdClase, Ancho, Alto, Diametro,
IdFormaLogo, IdTipoPrenda, TallaIni, TallaFin, LocX, LocY, Fondo, AnchoRect,
Left/Rigth/Top/Bottom LineaIni/Fin X/Y, Aro
```

Lo que se lee de vuelta con `Spu_PosicionesSolicitudLogotipos_Sel(pClaveLogotipo)` —
`LogosRepository.cs:496-556`:

```
cve_logo, Lin, SubLin, ClavePosc, Id_Clase, NombreClase, Ancho, Alto, Diametro,
Id_FormaLogo, Id_TipoPrenda, NombreTipoPrenda, DescripcionPosicion,
C_Diametro, V_Diametro, Id_PosicionPrenda, TallaIni, TallaFin, Aro,
Especificacion, Girado
```

Nótese `TallaIni` / `TallaFin`: **la posición se guarda contra un RANGO de tallas**, no
contra una talla.

### 3.2 La posición depende de la prenda — confirmado y ampliado

Confirmado lo que ya sabía el repo (`conocimiento/negocio/posiciones-y-aros.md`):

`Unitam.Core/SolicitudLogotipos/DTO/MedidasPosicItem.cs`

```csharp
public string PosicionCompleta
{
    get { return $"{this.Linea}{this.SubLinea}{this.ClavePosic}"; }
}
public string NombreArchivo
{
    get { return $"{this.PosicionCompleta}.jpg"; }
}
```

Idéntico en `Unitam.Core/Posiciones/DTO/Posicion.cs:35-42` y en
`Unitam.Core/Pedidos/DTO/PosicionBordado.cs:19-27`.

**Lo nuevo:** la posición no se elige de una lista plana. Se llega por una cascada de cuatro
consultas, y **la técnica entra como parámetro en la primera y en la última**:

| Paso                           | Procedimiento                 | Parámetros                                                                                                 | Archivo                                |
| ------------------------------ | ----------------------------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| 1. Grupo de prenda             | `spu_GruposPrenda_Lkp`        | `pGirado`, `pBordado3D`                                                                                    | `Spu_GruposPrenda_Lkp.cs:12-17`        |
| 2. Tipo de prenda              | `spu_TiposPrenda_Lkp`         | `pGirado`, `pBordado3D`                                                                                    | `Spu_TiposPrenda_Lkp.cs:12-17`         |
| 3. Vista                       | `spu_VistasClase_Lkp`         | `pClase`, `pIdTipoPrenda`, `pGirado`, `pBordado3D`                                                         | `Spu_VistasClase_Lkp.cs:12-18`         |
| 4. Región + posición + medidas | `spu_RegionesPrendaPosic_Sel` | `pVista_Nombre`, `pClase`, `pIdTipoPrenda`, **`pTipoMediano`**, **`pIdTipoLogo`**, `pGirado`, `pBordado3D` | `Spu_RegionesPrendaPosic_Sel.cs:12-21` |

El paso 4 devuelve **tres tablas en un solo DataSet** —
`Unitam.Repositories/SolicitudLogotipos/ManualMedidasRepository.cs:45-48`:

```csharp
DataSet ds = this.GetDataSet(sp);
DataTable dtRegiones   = ds.Tables[0];
DataTable dtPosiciones = ds.Tables[1];
this.dtMedidas         = ds.Tables[2];
```

y las medidas se pegan a cada posición cruzando por la llave compuesta de prenda —
`ManualMedidasRepository.cs:89`:

```csharp
DataRow[] rows = this.dtMedidas.Select(
    $"ClavePosic = '{item.Posicion}' and Lin = '{item.Linea}' and SubLin = '{item.Sublinea}' and Id_Clase = '{item.IdClase}'");
```

Es decir: **la posición no trae una medida, trae una colección de medidas — una por talla**
(`RegionPrendaItem.Medidas`, cada fila con `Talla`, `Ancho`, `Alto`, `Diametro`,
`C_Diametro`, `V_Diametro`, `Id_TipoPrenda`).

Para una posición ya elegida, el detalle talla a talla se pide aparte con
`spu_TallasMedidasPosic_Sel(pIdPosicionPrenda)` —
`ManualMedidasRepository.cs:153-177`, columnas `Talla1`, `Talla2`, `Ancho`, `Alto`,
`Diametro`, `C_Diametro`, `V_Diametro`, `Girado`, `Especificacion`.

> Ojo: este procedimiento **no es** el `spu_MedidasPorTallas_Sel` del módulo `Posiciones`
> (`Unitam.DataEntities/Posiciones/Spu_MedidasPorTallas_Sel.cs:12`). Son dos vistas
> distintas del mismo dato: `MedidasPorTallas` devuelve las dos escalas en columnas
> (`Nu*` / `Al*`) para el editor del catálogo; `TallasMedidasPosic` devuelve rangos
> `Talla1`–`Talla2` para el flujo de solicitud. **PENDIENTE DE CONFIRMAR:** cómo se
> traduce una a otra.

### 3.3 En el pedido

`Unitam.Core/Pedidos/Models/PedidoItemPersonalizacion.cs:215-222` guarda la terna completa:

```csharp
public DTO.LogotipoGridItem logo { get; set; }
public DTO.PosicionBordado posicion { get; set; }
public decimal Ancho { get; set; }
public decimal Alto { get; set; }
public decimal AnchoX { get; set; }
public decimal AltoY { get; set; }
public int IdTipoLogotipo { get; set; }
public string EspecificacionPosic { get; set; }
```

Y `Unitam.Core/Pedidos/DTO/LogotipoGridItem.cs` trae el logotipo con `IdTipoLogotipo`,
`ClaveTamanio`, `IdTamano`, `Girado`, su lista de `Posiciones` y su lista de `Puntos` (el
contorno digitalizado).

---

## 4. La técnica limita qué prendas se pueden elegir — SÍ, y está en el código

Dos filtros, uno sobre el grupo y otro sobre el tipo de prenda.

### 4.1 Filtro de grupo

`Unitam.Core/SolicitudLogotipos/Models/ManualMedidasEditor.cs:1967-1981`

```csharp
public List<DTO.GrupoItem> ObtieneGruposPorTipoLogotipo(int TipoLogotipo)
{
    if (TipoLogotipo == 7)
    {
        return listGrupos.FindAll(x => x.IdGrupo == "PT_PLAYERA" || x.IdGrupo == "PT_CAMISA" || x.IdGrupo == "PT_BLUSA");
    }
    else if (TipoLogotipo == 2)
    {
        return listGrupos.FindAll(x => x.IdGrupo != "PT_GORRA" && x.IdGrupo != "PT_PLAYERA");
    }
    else
    {
        return this.listGrupos;
    }
}
```

- **Técnica 7 → solo playera, camisa y blusa.** Es el único caso de lista blanca.
- **Técnica 2 → todo menos gorra y playera.**
- El resto → sin filtro de grupo.

### 4.2 Filtro de tipo de prenda dentro del grupo

`ManualMedidasEditor.cs:262-334`. Hay una lista de `Id_TipoPrenda` que **pertenece
exclusivamente a la técnica 7**: para 7 son los únicos visibles, y para bordado 1/2/5 son
los únicos ocultos.

```csharp
public List<DTO.TiposPrendaItem> TiposPrendaGrupo(int TipoLogotipo, DTO.GrupoItem item)
{
    if (item.IdGrupo == "PT_PLAYERA")
    {
        if (TipoLogotipo == 7)
        {
            tiposPrenda = this.listTiposPrenda.FindAll(x => x.IdGrupo == item.IdGrupo && (x.IdTipoPrenda == 4 ||
                                x.IdTipoPrenda == 6 || x.IdTipoPrenda == 83 || x.IdTipoPrenda == 84 ||
                                x.IdTipoPrenda == 118 || x.IdTipoPrenda == 119));
        }
        else if (this.estilo || TipoLogotipo == 3 || TipoLogotipo == 8)
        {
            tiposPrenda = this.listTiposPrenda.FindAll(x => x.IdGrupo == item.IdGrupo);
        }
        else
        {
            tiposPrenda = this.listTiposPrenda.FindAll(x => x.IdGrupo == item.IdGrupo && (x.IdTipoPrenda != 4 &&
                            x.IdTipoPrenda != 6 && x.IdTipoPrenda != 83 && x.IdTipoPrenda != 84 &&
                            x.IdTipoPrenda != 118 && x.IdTipoPrenda != 119));
        }
    }
    ...
```

Resumen de la tabla completa:

| Grupo        | Tipos exclusivos de la técnica 7 | Qué hacen las demás técnicas                                                                       |
| ------------ | -------------------------------- | -------------------------------------------------------------------------------------------------- |
| `PT_PLAYERA` | 4, 6, 83, 84, 118, 119           | 3 y 8 (y modo estilo) ven todo; bordado 1/2/5 los excluye                                          |
| `PT_CAMISA`  | 98, 99, 111                      | igual                                                                                              |
| `PT_BLUSA`   | 102, 103, 117                    | igual                                                                                              |
| `PT_CHAMARR` | —                                | **3 y 8 excluyen el 34** (`//no debe traer el tipo rompevientos paa impresos y vinil`, `:320-326`) |
| resto        | —                                | sin filtro                                                                                         |

**Cómo se lee esto contra el proceso real.** El proceso real dice _bordado dry → solo
playera y Ford Louder_. El código dice: técnica 7 → solo tres grupos (playera, camisa,
blusa) y, dentro de cada uno, seis / tres / tres tipos de prenda concretos, que ninguna otra
técnica puede tocar. Es la misma forma de regla y el mismo nivel de exclusividad, pero
**el código nunca escribe "dry" ni "Ford Louder"**: no hay ninguna aparición de esas
cadenas en toda la solución. La única aparición de `DRY` es en la descripción del artículo
de tela de muestra (ver §6). Por eso:

> **PENDIENTE DE CONFIRMAR:** que `Id_TipoLogo = 7` sea "bordado dry", y qué prendas son los
> `Id_TipoPrenda` 4, 6, 83, 84, 118, 119. Se resuelve con el vaciado de la tabla de tipos de
> prenda. Hasta entonces la regla se puede implementar por id, no por nombre.

### 4.3 Prenda por omisión al abrir el Manual de Medidas

`Unitam.UI/SolicitudLogotipos/UscManualMedidas.cs:100-101` (idéntico en `:457-458`)

```csharp
string idGrupo = (this.EditorSol.TipoLogotipo == 5) ? "PT_GORRA" :
                 (this.EditorSol.TipoLogotipo == 7) ? "PT_PLAYERA" : "PT_CAMISA";
```

**Para toda técnica que no sea gorra ni la 7, el ERP abre en camisa.** Esto importa para §6.

### 4.4 La técnica también obliga a elegir cierta posición

`UscManualMedidas.cs:615-635`

```csharp
if (this.EditorSol.TipoLogotipo == 5)
{
    if (this.bo.Posiciones.FindAll(x => x.IdClase == "PT_GORRA").Count == 0)
    {
        sbErrores.AppendLine("Seleccione por lo menos una posición de Gorra.");
        ok = false;
    }
}
else
{
    if (this.EditorSol.TipoLogotipo != 7 && this.EditorSol.TipoLogotipo != 2 &&
        this.EditorSol.TipoLogotipo != 3 && this.EditorSol.TipoLogotipo != 8)
    {
        if (this.bo.Posiciones.FindAll(x => x.IdClase != "PT_GORRA").Count == 0)
        {
            sbErrores.AppendLine("Seleccione por lo menos una posicion de Prenda que no sea de Gorra");
            ok = false;
        }
    }
}
```

O sea: la técnica 5 exige gorra; la técnica 1 exige no-gorra; 2, 3, 7 y 8 no exigen nada.

---

## 5. El área disponible: existe, y sí se puede comparar entre prendas

### 5.1 Existe, y son dos conceptos distintos según la familia de técnica

`Unitam.UI/SolicitudLogotipos/UscManualMedidas.cs:66-77`

```csharp
if (this.EditorSol.TipoLogotipo == 3 || this.EditorSol.TipoLogotipo == 8)
{
    this.bo.ObtenerMedidasAreas(this.EditorSol.TipoLogotipo);
    this.cm.LlenarComboAreas();
    this.cm.LblArea.Text = "Area";
}
else
{
    this.bo.ObtenerMedidasAros();
    this.cm.LlenarComboAros();
    this.cm.LblArea.Text = "Aro";
}
```

- **Bordado (1, 2, 5, 7)** → `spu_MedidasAros_Lkp`, sin parámetros, devuelve una columna
  `Aro` (`ManualMedidasRepository.cs:229-241`). Es el catálogo de bastidores.
- **Impreso y vinil (3, 8)** → `spu_MedidasAreas_Lkp(pTipoLogotipo)`, devuelve `Ancho` y
  `Alto` (`ManualMedidasRepository.cs:243-256`,
  `Unitam.DataEntities/SolicitudLogotipos/Spu_MedidasAreas_Lkp.cs:12-16`). **El catálogo de
  áreas es por técnica.**

El DTO del área es solo eso, ancho por alto —
`Unitam.Core/SolicitudLogotipos/DTO/Area.cs`:

```csharp
public decimal Ancho { get; set; }
public decimal Alto { get; set; }
public string Descripcion { get { ... return $"{anchoStr} x {altoStr}"; } }
```

**PENDIENTE DE CONFIRMAR:** el contenido de ambos catálogos. Del de aros solo se conoce, y
desde otro módulo, la lista `{5.5, 8.5, 11, 13, 28}` que `Unitam.UI/Posiciones/UscPosicionesEdit.cs:39` usa para validar la captura. Del de áreas no se conoce ninguna fila.

### 5.2 El área disponible POR POSICIÓN

No es un campo suelto: son las cuatro columnas de la medida de la posición para esa talla,
y se leen según dos banderas. La regla está expresada dos veces, idéntica, en
`ManualMedidasEditor.cs:775-819` y en la propiedad `TamanoMaximo` de
`Unitam.Core/SolicitudLogotipos/DTO/MedidasPosicItem.cs`:

```csharp
public string TamanoMaximo
{
    get
    {
        string dimensiones = "";
        if (this.CDiametro == "S")
        {
            if (this.VDiametro == "W")
                dimensiones = "Diámetro: " + this.Ancho.ToString("n1") + " Alto: " + this.Alto.ToString("n1");
            else if (this.VDiametro == "H")
                dimensiones = "Ancho: " + this.Ancho.ToString("n1") + " Diámetro: " + this.Alto.ToString("n1");
            else
                dimensiones = "Diámetro: " + this.Diametro.ToString("n1");
        }
        else
        {
            dimensiones = "Ancho: " + this.Ancho.ToString("n1") + " Alto: " + this.Alto.ToString("n1");
        }
        return dimensiones;
    }
}
```

| `C_Diametro` | `V_Diametro` | Cómo se lee                                                |
| ------------ | ------------ | ---------------------------------------------------------- |
| `S`          | `""`         | la posición es circular: solo hay `Diametro`               |
| `S`          | `W`          | el **ancho** es un diámetro de aro; el alto es alto libre  |
| `S`          | `H`          | el **alto** es un diámetro de aro; el ancho es ancho libre |
| `N`          | —            | `Ancho` × `Alto` en centímetros libres, **sin aro**        |

> Esto **matiza** lo que decía `conocimiento/negocio/posiciones-y-aros.md`: no todo ancho/alto
> es un diámetro de aro. Solo lo es cuando `C_Diametro = "S"`, y solo la dimensión que señale
> `V_Diametro`. La validación de captura del catálogo lo confirma:
> `Unitam.UI/Posiciones/UscPosicionesEdit.cs:1185-1231` solo exige que el valor esté en
> `listAros` **si** `uiCheckCDiametro.Checked`, y aplica al ancho si `VDiametro == 1` (`W`)
> o al alto si `VDiametro == 2` (`H`) (mapeo en `:660-674`).

Para convertir una posición sin diámetro en un aro, `ManualMedidasEditor.cs:734-758` toma la
dimensión mayor y la sube al siguiente aro del catálogo:

```csharp
else if (posicion.CDiametro == "N")
{
    double medidaMayor = (posicion.Ancho > posicion.Alto) ? Convert.ToDouble(posicion.Ancho) : Convert.ToDouble(posicion.Alto);
    medida = this.ObtieneAroPorMedida(medidaMayor);
}
```

y `ObtieneAroPorMedida` (`:849-896`) busca el rango que la contiene, con tope duro en 28.

### 5.3 Sí se puede comparar entre prendas — el ERP ya lo hace

Todas las posiciones elegidas para un mismo logotipo viven en la misma lista
(`ManualMedidasEditor.posiciones`), sin importar de qué prenda vengan, y se comparan entre
sí con la misma unidad. Eso es lo que permite la regla de §6.

---

## 6. La regla del área más pequeña: **SÍ está en el código**

No es folclore de mostrador. El ERP la implementa, de dos maneras distintas según la familia
de técnica, y la vuelve a aplicar como validación al guardar y al levantar el pedido.

### 6.1 Impreso y vinil: el área más chica que quepa en todas las posiciones

`Unitam.Core/SolicitudLogotipos/Models/ManualMedidasEditor.cs:760-792`

```csharp
public void ObtieneMedidaAro()
{
    if (this.TipoLogotipo == 3 || this.TipoLogotipo == 8)
    {
        if (this.posiciones.Count > 0)
        {
            List<DTO.Area> areas = new List<DTO.Area>();

            var areasOrdenadas = this.listAreas.OrderBy(x => x.Ancho).ToList();

            foreach (var posicion in this.posiciones)
            {
                foreach (DTO.Area area in areasOrdenadas)
                {
                    if (posicion.Ancho <= area.Ancho && posicion.Alto <= area.Alto)
                    {
                        areas.Add(area);
                        break;
                    }
                }
            }

            if (areas.Count == 0)
            {
                this.area = areasOrdenadas.OrderBy(a => a.Ancho).Last();
            }
            else
            {
                this.area = areas.OrderBy(a => a.Ancho).First();
            }
        }
        else
        {
            this.area = null;
        }
    }
    ...
```

Lectura literal: por cada posición elegida se busca **el área más chica del catálogo que la
contenga**, y de todas esas se toma **la más chica de todas** (`.First()` sobre el orden
ascendente). El resultado es el lienzo real de digitalización, y es el de la posición más
restrictiva del conjunto.

> **Anomalía digna de nota:** si ninguna posición cabe en ninguna área (`areas.Count == 0`),
> el ERP se va a la **más grande** (`.Last()`), que es exactamente lo contrario de lo que
> pide la regla. Es un fallback silencioso, sin aviso al usuario.

### 6.2 Bordado: el aro más chico de los que abarcan todas las posiciones

`ManualMedidasEditor.cs:899-916`

```csharp
private void ArosPosicionesSelec(List<double> medidas)
{
    double medidaMayor = medidas.AsQueryable().Max();
    double medidaMenor = medidas.AsQueryable().Min();
    this.listArosPosc.Clear();

    foreach (double medida in medidas)
    {
        foreach (DTO.AroItem aro in this.listAros)
        {
            if ((double)aro.Aro <= medidaMayor && (double)aro.Aro >= medidaMenor)
            {
                this.listArosPosc.Add((double)aro.Aro);
            }
        }
    }
    this.aro = this.listArosPosc.AsQueryable().Min();
}
```

`this.aro = ... .Min()`: **el aro de trabajo es el mínimo**. Con una sola posición la rama de
`ObtieneMedidaAro` (`:826-842`) hace lo equivalente: toma `medidas.Min()` y sube al aro
más chico que la cubra.

### 6.3 La misma regla, otra vez, como validación al guardar

`Unitam.UI/SolicitudLogotipos/UscManualMedidas.cs:554-558`

```csharp
if (this.bo.ValidaExcedeMedidas(ancho,alto))
{
    sbErrores.AppendLine("Excede medidas, revisar las posiciones seleccionadas.");
    ok = false;
}
```

`ValidaExcedeMedidas` (`ManualMedidasEditor.cs:684-713`) recorre **todas** las posiciones y
devuelve `true` si el logotipo excede **cualquiera** de ellas. No hay promedio ni tolerancia:
basta una posición apretada para bloquear el guardado. Eso es, operativamente, "digitalizar
contra la más pequeña": el resultado solo se puede guardar si cabe en todas.

`ExcedeMedidas()` (`:715-733`) hace lo mismo con una variante para `IdFormaLogotipo == 4`,
donde compara el ancho del logotipo contra el **alto** de la posición — el caso girado.

### 6.4 Y otra vez más, al levantar el pedido

Al elegir posición dentro de un pedido, el ERP **no muestra** las posiciones donde el
logotipo no cabría para las tallas de esa partida —
`Unitam.UI/SolicitudLogotipos/UscImagenPrendaPosicion.cs:312-321`:

```csharp
if ((logo.Puntos.Count > 0 || logo.IdTipoLogotipo == 3 || logo.IdTipoLogotipo == 8) && logo.Imagen != null)
{
    foreach (Core.Pedidos.DTO.RegionPrendaItem pi in listItems)
    {
        this.GetLogo();//revisar
        if (!this.bo.ValidaMedidaPosicionTalla(pi,this.PedidoItem,this.logo,this.EditorPedido))
        {
            listItems2.Add(pi);
        }
    }
    ...
```

`ValidaMedidaPosicionTalla` (`ManualMedidasEditor.cs:2797-2869`) itera **talla por talla** de
la partida, cruza contra `menuItem.Medidas` por `Id_TipoPrenda` + `Talla`, y marca exceso.

> **Anomalía:** los dos mensajes que explicarían POR QUÉ desapareció una posición están
> comentados (`ManualMedidasEditor.cs:2856-2866`): _"Las tallas … no se encuentran
> registradas en la posicion"_ y _"EL logotipo exece medidas en la posicion seleccionada de
> las tallas …"_. La posición simplemente no aparece. Es un fallo silencioso de cara al
> mostrador.

### 6.5 Y una vez más, hacia atrás, sobre los pedidos ya levantados

Si se modifica la medida de un logotipo que ya está en pedidos, el ERP revisa **todos** esos
pedidos — `spu_ValMedLogoXPedido(pCve_logo, pAncho, pAlto)`
(`Unitam.DataEntities/SolicitudLogotipos/Spu_ValMedLogoXPedido.cs:12-18`,
`ManualMedidasRepository.cs:208-227`) — y bloquea el guardado nombrando pedido, modelo,
talla, posición y medida de posición (`UscManualMedidas.cs:730-742`):

```csharp
this.bo.ObtienePedidosLogotipoExcede(this.ItemToEdit.cve_logo);
if (this.bo.ListPedidosLogotipoExcede.Count > 0)
{
    sbErrores.AppendLine($"El logotipo excede medidas en los pedidos: ");
    foreach (...)
        sbErrores.AppendLine($"{pedido.Pedido} Modelo: {pedido.Modelo} Talla: {pedido.Talla} Posición: {pedido.DescPosicion} Medida Posición: {pedido.MedidaPosicion}");
    ok = false;
}
```

### 6.6 Lo que NO está en el código

La regla está implementada como **restricción sobre las posiciones que la vendedora eligió a
mano**. No está implementada como **sugerencia**:

1. **El ERP no propone la prenda de área más pequeña.** Al contrario: abre en `PT_CAMISA`
   por omisión para toda técnica que no sea gorra ni la 7
   (`UscManualMedidas.cs:100-101`). Si el oficio dice blusa, el ERP no lo sabe.
2. **No hay ningún ranking de prendas por área.** No existe consulta, función ni orden que
   compare grupos o tipos de prenda entre sí para decidir cuál es la más chica. Lo que se
   compara son **posiciones ya seleccionadas**, nunca prendas candidatas.
3. **No hay un concepto de "prenda patrón de digitalización"** en ningún DTO, campo o
   procedimiento del módulo.

**Conclusión de §6:** el ERP implementa la _consecuencia_ de la regla (el logotipo debe caber
en todas las posiciones elegidas, y el lienzo es el mínimo) pero **no la regla misma** (elegir
la prenda de área más pequeña). El paso de "abre la blusa aunque el cliente pida camisas" es
conocimiento humano, no código. Ahí hay una oportunidad real de automatización, y es la
única parte de esta cadena donde la plataforma haría algo que el ERP no hace.

---

## 7. "Artículo tela de muestra"

### 7.1 Qué es

Es un **artículo real del catálogo** — un SKU de tela — que se manda al área de bordado para
producir la muestra física del logotipo. La etiqueta del campo lo dice:
`Unitam.UI/SolicitudLogotipos/AccionesLogotipos.Designer.cs:1051`
`this.labelControl10.Text = "Art (Tela de Muestra)";`

`Unitam.Core/SolicitudLogotipos/DTO/TelaMuestra.cs`:

```csharp
public class TelaMuestra
{
    public string clave { get; set; }
    public string Art { get; set; }
    public string DesArt { get; set; }
}
```

Ejemplos de `Art` que aparecen literales en el código: `CLISMCRD0311U`, `CLISMCRD0343U`,
`CLISMCRD03A9U` (`AccionesLogotipos.cs:1606`). Son códigos de 13 caracteres — y el ERP
valida exactamente eso: `AccionesLogotipos.cs:1404` y `:3464`
`if (this.popUpTelaMuestra.Text.Length < 13) { ... "Seleccione una tela de muestra" }`.

### 7.2 Cómo la limita la técnica

**El catálogo de telas de muestra se filtra ÚNICAMENTE por técnica.** Un solo parámetro:

`Unitam.DataEntities/SolicitudLogotipos/Spu_SolLogObtineTelaMuestra.cs:12-16`

```csharp
public Spu_SolLogObtineTelaMuestra() : base("Spu_SolLogObtineTelaMuestra")
{
    AddParameter("idTipoLogo", System.Data.DbType.Int32);
    //AddParameter("busqueda");
}
```

(la búsqueda por texto está comentada, aquí y en `LogosRepository.cs:311`: el popup trae la
lista completa de la técnica, sin filtrar por lo tecleado).

Restricciones adicionales encontradas:

1. **Técnica 6 (Pin) no lleva tela de muestra.** `AccionesLogotipos.cs:979-983`:

   ```csharp
   if (TipoLogo == 6)
   {
       this.popUpTelaMuestra.Enabled = false;
   }
   ```

   Y toda validación de tela se salta para 6 (`:1394-1399`, `:3454-3455`).

2. **Sin tela de muestra no se pueden capturar hilos.** `AccionesLogotipos.cs:1393-1410`
   (`AgregaColor`) y `:3451-3470` (`sbtnHilos_Click`) cortan antes.

3. **En Impreso (3), la descripción del artículo cambia el límite de colores.**
   `AccionesLogotipos.cs:1486` y `:1584` y `:3546`:

   ```csharp
   string descArt = item.DesArt.ToUpper().Trim();
   int cantidad = (descArt.IndexOf("DRY") > 0) ? 5 : 6;
   ```

   Con blanco incluido caben `cantidad` colores; sin blanco, `cantidad - 1`
   (`Unitam.Core/SolicitudLogotipos/Models/LogosModel.cs:270-319`; el blanco es la clave
   `"01"`). Tope global de 12 hilos distintos (`AccionesLogotipos.cs:1507`, `:1516`).

   > Esta es **la única aparición de "DRY" en toda la solución**, y es una búsqueda de
   > subcadena en la descripción de la tela — no un campo, no un catálogo.

4. **Tres artículos de tela fuerzan tintas NON WOVEN.** `AccionesLogotipos.cs:1606-1613`:

   ```csharp
   if (item.Art == "CLISMCRD0311U" || item.Art == "CLISMCRD0343U" || item.Art == "CLISMCRD03A9U")
   {
       lookupColores.Properties.DataSource = boLo.listaHilos.FindAll(x => x.Clave == "B4" || x.Clave == "B5");
   }
   else
   {
       lookupColores.Properties.DataSource = boLo.listaHilos.FindAll(x => x.Clave != "B4" && x.Clave != "B5");
   }
   ```

   Y no se pueden mezclar: `:1449-1470` bloquea combinar `B4`/`B5` con cualquier otro color
   — _"No puede combinar tintas NON WOVEN con otros colores."_

5. **Cambiar de tela puede invalidar los colores ya capturados.** `:1590-1600`: si la nueva
   tela baja el cupo de colores por debajo de los ya elegidos, se revierte la selección.

**PENDIENTE DE CONFIRMAR:** el vaciado de telas de muestra por `Id_TipoLogo` (clave, art,
descArt), y qué significa la tercera columna `clave` frente a `Art`.

---

## 8. Límites de medida por posición

Hay **cuatro capas de límite**, de la más específica a la más general.

### Capa 1 — Por posición y talla (numérico, en la base)

Es el límite real y el único que bloquea: `Ancho` / `Alto` / `Diametro` de la posición para
la talla, leídos con `C_Diametro` / `V_Diametro` según la tabla de §5.2. Viene de
`spu_RegionesPrendaPosic_Sel` (tabla 2) y de `spu_TallasMedidasPosic_Sel`.

### Capa 2 — Por opción de tamaño mediano (`TipoMediano`), en el código

Cuando el tamaño es "Mediano", aparece un radio de dos opciones —
`AccionesLogotipos.Designer.cs:691-693`:

```csharp
this.uiMedidasMediano.Properties.Items.AddRange(new DevExpress.XtraEditors.Controls.RadioGroupItem[] {
new DevExpress.XtraEditors.Controls.RadioGroupItem(null, "Razon Social (Bata)"),
new DevExpress.XtraEditors.Controls.RadioGroupItem(null, "Logo Pecho, Espalda, etc.")});
```

Y ese índice **se manda como `pTipoMediano` a `spu_RegionesPrendaPosic_Sel`**
(`ManualMedidasRepository.cs:40`), es decir: **la opción de tamaño cambia qué posiciones
existen**. Además impone topes duros de captura
(`AccionesLogotipos.cs:3037-3072` para ancho, `:3143-3180` para alto):

| Opción                         | Ancho máx. | Alto máx. |
| ------------------------------ | ---------- | --------- |
| 0 — Razón Social (Bata)        | 23 cm      | 4 cm      |
| 1 — Logo, Pecho, Espalda, etc. | 20 cm      | 20 cm     |

El radio se oculta para las técnicas 5 y 6 (`AccionesLogotipos.cs:1260-1281`) y para
impreso y vinil (`:2634-2636`).

### Capa 3 — Por tamaño de logotipo (en el código)

`AccionesLogotipos.cs:3009-3035` (Chico, ancho), `:3120-3142` (Chico, alto),
`:2982-3006` y `:3092-3117` (Extra Grande, solo técnica 8):

| Tamaño                    | Regla                                    |
| ------------------------- | ---------------------------------------- |
| Chico                     | ancho ≤ 13 cm y alto ≤ 13 cm             |
| Mediano                   | ver capa 2                               |
| Extra Grande (solo vinil) | 27 < ancho ≤ 60 cm, y 0 < alto ≤ 2.54 cm |

Y la derivación inversa — de la medida calculada al tamaño — está tabulada en
`ManualMedidasEditor.cs:1828-1900`. Los `Id_Tamano` que usa: **4 = Chico, 3 = Mediano,
2 = Grande, 1 = Extra Grande**.

```csharp
if (this.TipoLogotipo == 1 || this.TipoLogotipo == 2 || this.TipoLogotipo == 7 || this.TipoLogotipo == 5)
{
    if (tamanoMayor > 0 && this.Ancho <= 13)   this.Tamano = tamanos.Find(x => x.IdTamaño == 4 && ...);
    if (tamanoMayor > 13 && tamanoMayor <= 20) this.Tamano = tamanos.Find(x => x.IdTamaño == 3 && ...);
    if (tamanoMayor > 20)                      this.Tamano = tamanos.Find(x => x.IdTamaño == 2 && ...);
}
else if (this.TipoLogotipo == 3) { ... 13 / 20 / 36-38 / 38-58 ... }
else if (this.TipoLogotipo == 8) { ... 13 / 20 / 27-22 ... }
```

**Los cortes son distintos por técnica.** Bordado corta en 13 / 20; impreso llega a 58 cm;
vinil corta en 27 cm de ancho o 22 cm de alto.

### Capa 4 — Por técnica y tamaño (en la base, sin restricción visible en código)

La tercera tabla de `Spu_SolLogObtieneTipoTamanoMedidasLogo` —
`Id_TipoLogo`, `Id_Tamano`, `tTamano`, `AnchoCm`, `AltoCm`
(`LogosRepository.cs:100-118`) — se usa para **prellenar** ancho y alto al elegir un tamaño
(`AccionesLogotipos.cs:1153-1162`), no para validar.

### 8.1 Y lo de la etiqueta

El proceso real menciona que en prendas con etiqueta hay posiciones con límite ("arriba de
la etiqueta, 1 cm", "a un costado de la etiqueta, con límite de medida"). **Eso vive en el
campo de texto `Especificacion` de la posición, y el ERP no lo interpreta.**

- `Especificacion` existe en `Unitam.Core/Posiciones/DTO/Posicion.cs:29`, se captura a mano
  en `Unitam.UI/Posiciones/UscPosicionesEdit.cs:90` (`this.uiEspecificacion.Text`), y viaja
  hasta el pedido en `PedidoItemPersonalizacion.EspecificacionPosic`.
- **La única cadena que el código busca dentro de `Especificacion` es `"3D"`**
  (`ManualMedidasEditor.cs:237`, `AccionesLogotipos.cs:1347`,
  `UscImagenPrendaPosicion.cs:155` y `:271` y `:399`). Nada más se parsea.
- No existe ninguna aparición de "etiqueta" en los módulos de logotipos, posiciones ni
  pedidos. El único `Etiquetas` de la solución es el de impresión de etiquetas de paquetería
  (`Unitam.Repositories/Etiquetas/`, `Unitam.Repositories/GuiasPedidos/`), que no tiene
  relación.

Es decir: **el límite "1 cm arriba de la etiqueta" es texto para que lo lea una persona.** Lo
que sí bloquea numéricamente es la medida de esa posición para esa talla (capa 1). La
etiqueta como objeto no existe en el modelo.

### 8.2 De medida en pantalla a centímetros: la holgura

Se confirma lo que ya tenía el repo, y se refina. `ManualMedidasEditor.cs:1349-1366` —
la misma tabla, duplicada en dos sobrecargas:

```csharp
public int HolguraAro()
{
    int holgura = (this.aro == 5.5) ? 50 :
              (this.aro == 8.5) ? 35 :
              (this.aro == 11) ? 32 :
              (this.aro == 13) ? 32 :
              (this.aro == 28) ? 17 : 0;
    return holgura;
}
```

Un aro fuera de esos cinco da holgura 0 → división por cero en `CalculaMedida` (`:1335-1346`).
Y **la holgura solo aplica a bordado**: impreso y vinil usan otra escala, fija contra un
lienzo de 400 px — `ManualMedidasEditor.cs:2870-2888`:

```csharp
public (float anchoCm, float altoCm) CalcularTamanioImpresos()
{
    ...
    float anchoReal = this.area != null ? (float)this.area.Ancho : 0;
    float escalaCmPorPx = anchoReal / 400f;
    float anchoCm = anchoPx * escalaCmPorPx;
    float altoCm  = altoPx  * escalaCmPorPx;
    return (anchoCm, altoCm);
}
```

O sea: **en impreso y vinil la escala depende del área elegida** (la más chica, §6.1). Si el
área cambia, la medida en centímetros del mismo contorno cambia.

### 8.3 Un límite más, de la máquina: el tope de puntos del contorno

`spu_LimitePuntosManualMed_Sel`, sin parámetros, devuelve una columna `Puntos`
(`ManualMedidasRepository.cs:196-207`). Es el máximo de vértices del polígono de contorno, y
se muestra en pantalla como tope y restantes (`UscManualMedidas.cs:81-82`). Mínimo 3 puntos
y el polígono debe cerrarse (`UscManualMedidas.cs:637-655`).

**PENDIENTE DE CONFIRMAR:** el valor de ese tope.

---

## 9. PENDIENTE DE CONFIRMAR — lista explícita

Todo lo de abajo se resuelve con vaciados de catálogo. Nada de esto se debe estimar.

| #   | Qué falta                                                                                                                                                                                                                                                                                                                                          | Cómo se obtiene                                     |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| 1   | **Catálogo de técnicas**: `Id_TipoLogo`, `Descripcion`, vigencia. Faltan los nombres de 1, 2 y 7; el de 6 es inferencia.                                                                                                                                                                                                                           | Tabla 0 de `Spu_SolLogObtieneTipoTamanoMedidasLogo` |
| 2   | **Que `Id_TipoLogo = 7` sea "bordado dry"**                                                                                                                                                                                                                                                                                                        | Lo anterior                                         |
| 3   | **Catálogo de tamaños por técnica**: `Id_TipoLogo`, `Id_Tamano`, `tTamano`, `AnchoCm`, `AltoCm`                                                                                                                                                                                                                                                    | Tabla 2 del mismo procedimiento                     |
| 4   | **Catálogo de tipos de prenda**: `Id_TipoPrenda`, `Descripcion`, `Id_Clase`, `Grupo`. En particular qué son 4, 6, 83, 84, 118, 119 (playera), 98, 99, 111 (camisa), 102, 103, 117 (blusa) y 34 (rompevientos)                                                                                                                                      | `spu_TiposPrenda_Lkp`                               |
| 5   | **Catálogo de grupos de prenda**: `Id_Clase`, `Descripcion`                                                                                                                                                                                                                                                                                        | `spu_GruposPrenda_Lkp`                              |
| 6   | **Catálogo de aros**: valores de `Aro`. La lista `{5.5, 8.5, 11, 13, 28}` está codificada en el módulo `Posiciones`, pero en `SolicitudLogotipos` viene de la base y podría diferir                                                                                                                                                                | `spu_MedidasAros_Lkp`                               |
| 7   | **Catálogo de áreas por técnica**: `Ancho`, `Alto` para `Id_TipoLogo` 3 y 8. **No se conoce ni una fila**                                                                                                                                                                                                                                          | `spu_MedidasAreas_Lkp(pTipoLogotipo)`               |
| 8   | **Posiciones y sus medidas por talla**: vaciado de `spu_Posiciones_Grd` y, por cada `Id_PosicionPrenda`, de `spu_TallasMedidasPosic_Sel` y `spu_MedidasPorTallas_Sel`                                                                                                                                                                              | Ambos procedimientos                                |
| 9   | **Cómo se relacionan `spu_MedidasPorTallas_Sel` (escalas `Nu*`/`Al*`) y `spu_TallasMedidasPosic_Sel` (rango `Talla1`–`Talla2`)**                                                                                                                                                                                                                   | Comparar los dos vaciados de la misma posición      |
| 10  | **Qué hace `spu_RegionesPrendaPosic_Sel` con `pIdTipoLogo`, `pTipoMediano`, `pGirado` y `pBordado3D`** — el filtro de posiciones por técnica está dentro del procedimiento, no en el código                                                                                                                                                        | Definición del procedimiento                        |
| 11  | **Qué hace `spu_ValMedLogoXPedido`** internamente, y contra qué medida compara                                                                                                                                                                                                                                                                     | Definición del procedimiento                        |
| 12  | **Catálogo `Id_FormaLogo`** (`IdFormaLogotipo`). Solo se ven los valores 1 y 4 en el código (`ManualMedidasEditor.cs:717-732`), sin nombre                                                                                                                                                                                                         | Tabla de formas de logotipo                         |
| 13  | **Telas de muestra por técnica**: `Clave`, `art`, `descArt`; y qué es `Clave` frente a `art`                                                                                                                                                                                                                                                       | `Spu_SolLogObtineTelaMuestra(idTipoLogo)`           |
| 14  | **Tope de puntos del contorno**                                                                                                                                                                                                                                                                                                                    | `spu_LimitePuntosManualMed_Sel`                     |
| 15  | **Catálogo de tipos de vinil** (solo técnica 8)                                                                                                                                                                                                                                                                                                    | `spu_TipoVinil_Lkp`                                 |
| 16  | **`Spu_SolLogObtieneTamanoLogo(tamano, bordado, bordado3D)`**: el parámetro `bordado` es la **primera letra de la descripción de la técnica** (`AccionesLogotipos.cs:1333`), con un caso especial: `if (lookupTipoLogo.Text=="Pin") Tipo = "N";` (`:1336`). Falta saber qué letras existen y qué devuelve (`cve_logotipo` = la clave que se cobra) | Definición del procedimiento + catálogo de técnicas |
| 17  | **El bloque `Tipo == "G" && tamaño == 4`** de `AccionesLogotipos.cs:1343` — asume que "G" es Gorra, pero es una comparación por letra, frágil si hay otra técnica con G                                                                                                                                                                            | Catálogo de técnicas                                |
| 18  | **`Id_Tamano` 5 a 11** aparecen como excepción al bloqueo de cambio de tamaño (`UscManualMedidas.cs:575-582`) sin ninguna explicación en el código                                                                                                                                                                                                 | Catálogo de tamaños                                 |

---

## 10. Riesgos detectados en el ERP (no replicar)

Tres comportamientos silenciosos que conviene **no** heredar:

1. **El fallback invertido del área.** `ManualMedidasEditor.cs:784`: si ninguna posición cabe
   en ninguna área del catálogo, se elige **la más grande**. Es lo contrario de la regla, y
   sin aviso.
2. **Las posiciones que no caben simplemente desaparecen.** `UscImagenPrendaPosicion.cs:312-321`
   filtra la lista, y los dos mensajes que lo explicarían están comentados
   (`ManualMedidasEditor.cs:2856-2866`). La vendedora ve menos opciones y no sabe por qué.
3. **La captura de características del logotipo traga excepciones.**
   `LogosRepository.cs:118-124`: el `foreach` que llena medidas y tamaños está dentro de un
   `try` con `catch (Exception ex) { }` vacío. Si esa tabla falla, el catálogo de tamaños
   queda vacío sin que nadie se entere.
