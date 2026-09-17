# Alta de un logotipo y su uso en un pedido — cómo funciona en el ERP actual

Investigación técnica sobre el código del ERP de escritorio (C#/WinForms). Solo lectura.
Cada afirmación lleva `Archivo.cs:línea` con el fragmento real. Lo que el código no dijo
está en §7, no inventado en el cuerpo.

Cubre el tramo final del camino: **qué se guarda exactamente al levantar una solicitud de
logotipo** y **cómo ese logotipo llega a una prenda del pedido**.

Archivos relevantes:

- `Unitam.UI/SolicitudLogotipos/AccionesLogotipos.cs` — la pantalla de alta: validaciones,
  confirmación y llamada al guardado (3 750 líneas).
- `Unitam.Core/SolicitudLogotipos/Models/LogosModel.cs` — el modelo que transporta.
- `Unitam.Repositories/SolicitudLogotipos/LogosRepository.cs` — arma el payload y los XML.
- `Unitam.DataEntities/SolicitudLogotipos/Spu_SolLogInsertaNvoLog.cs` — **el payload literal**.
- `Unitam.UI/SolicitudLogotipos/ListadoSolicitudLogotipos.cs` — el listado y el ciclo de vida.
- `Unitam.UI/AutorizarLogos/UscAutorizarLogos.cs` — la autorización del cliente.
- `Unitam.Core/Pedidos/Models/PedidoItemPersonalizacion.cs` — el logotipo dentro de la partida.
- `Unitam.UI/Pedidos/UscLogotipoEdit.cs` — aplicar el logotipo a una prenda.
- `Unitam.UI/Pedidos/UscServicioEdit.cs` y `Unitam.UI/Facturas/UscLogos.cs` — la digitalización.

---

## 1. El payload del alta, campo por campo

El alta de un logotipo nuevo es **un solo procedimiento almacenado**, no un REST ni un
insert directo: `Spu_SolLogInsertaNvoLog`, declarado en
`Spu_SolLogInsertaNvoLog.cs:12` — `base("Spu_SolLogInsertaNvoLog")`. Sus 24 parámetros están
declarados literalmente en `Spu_SolLogInsertaNvoLog.cs:14-38`.

El llenado ocurre en `LogosRepository.cs:56-84`, y los valores vienen de la pantalla en
`AccionesLogotipos.cs:2056` (una sola llamada con 21 argumentos).

### 1.1 Los 24 parámetros

Tipo = el declarado en el `AddParameter`. Cuando no se declara tipo, el framework lo trata
como cadena. La columna **Obligatorio** refleja las validaciones reales de la pantalla en
`AccionesLogotipos.cs:1656-2030`, no una suposición.

| #   | Parámetro       | Tipo         | Origen (UI)                                                                                                      | Obligatorio                                                                                                                                               |
| --- | --------------- | ------------ | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `descripcion`   | string       | `textEdit2.Text` (`AccionesLogotipos.cs:2056`)                                                                   | **Sí** — `:1681-1686` `"Debe escribir una descripción para el logotipo"`                                                                                  |
| 2   | `cve_cte`       | string       | `this.cveCliente`, fijado al elegir cliente (`:286`)                                                             | **Sí** — `:1961-1967` `"Debe seleccionar un cliente para continuar"`; además **no puede ser el cliente mostrador** (`:1954-1959`)                         |
| 3   | `cve_sucursal`  | string       | `this.sucursal` (sucursal de la sesión)                                                                          | Siempre presente                                                                                                                                          |
| 4   | `tipologo`      | string       | `lookupTipoLogo.Text.Trim()` — **el TEXTO visible, no el id**                                                    | **Sí** — `:1687-1693` `"Debe seleccionar el tipo de logotipo"`                                                                                            |
| 5   | `tamano`        | string       | `lookupTamaño.Text.Trim()` — también texto                                                                       | **Sí** — `:1694-1700` `"Debe seleccionar el tamaño"`                                                                                                      |
| 6   | `agente`        | string       | `AgentelookupEdit.EditValue` (`:1658`)                                                                           | **Sí** — `:1675-1680` `"Debe seleccionar un agente para continuar"`                                                                                       |
| 7   | `ancho`         | string       | `uiAncho.Text`                                                                                                   | **Sí**, y **> 0** — `:1701-1718`                                                                                                                          |
| 8   | `alto`          | string       | `uiAlto.Text`                                                                                                    | **Sí**; el **> 0** solo se exige si `tipoLogo != 6` (`:1720-1740`)                                                                                        |
| 9   | `cve_tipotela`  | string       | `lblCve_Tela.Text` (clave de la tela de muestra)                                                                 | Condicional — ver `art`                                                                                                                                   |
| 10  | `art`           | string       | `popUpTelaMuestra.Text.Trim()` (SKU de la tela)                                                                  | **Sí salvo `tipoLogo == 6`** — `:1755-1775`; además el par (art, clave) debe existir en el catálogo: `"Articulo para tela de muestra invalida"` (`:1770`) |
| 11  | `num_hilos`     | string       | `boLo.tablaHilos.Count().ToString()` — el **conteo**, no los hilos                                               | Derivado                                                                                                                                                  |
| 12  | `qgenera`       | string       | `this.usuario` (quien levanta)                                                                                   | Siempre presente                                                                                                                                          |
| 13  | `Observacion`   | string       | `memoEdit1.Text`                                                                                                 | Opcional en alta nueva; **obligatorio** en modificación/recodificación (`:1793-1798`)                                                                     |
| 14  | `cvetamano`     | string       | `PopUpCveTamaño.Text.Trim()`                                                                                     | **Sí** — `:1742-1748` `"Debe seleccionar una clave de tamaño"`                                                                                            |
| 15  | `tieneImagen`   | `Int32`      | `1` si `pictureEdit1.Image != null`, si no `0` (`:2043-2047`)                                                    | Derivado                                                                                                                                                  |
| 16  | `tipo`          | string       | **Constante `"N"`** — `LogosRepository.cs:73` `sp.Tipo = "N";`                                                   | Fijo                                                                                                                                                      |
| 17  | `cve_logotipo`  | string(15)   | **OUTPUT** — `LogosRepository.cs:72` lo manda `null`                                                             | Lo devuelve el servidor (§2)                                                                                                                              |
| 18  | `celular`       | `Decimal`    | `uiCelular.GetValueAsDecimal()`                                                                                  | Condicional — ver §1.3                                                                                                                                    |
| 19  | `correo`        | string       | `uiEmail.Text.Trim()`                                                                                            | Condicional — ver §1.3                                                                                                                                    |
| 20  | `opcionTamano`  | int?         | `uiMedidasMediano.SelectedIndex` (`:1970`), **forzado a `null`** si el tipo usa manual de medidas (`:1972-1975`) | Opcional; acepta `DBNull` (`Spu_SolLogInsertaNvoLog.cs:136-150`)                                                                                          |
| 21  | `duplica`       | string       | `itemRecodificadoDeLista.cve_logo` si la acción es 7 (duplicar), si no `""` (`:2049-2053`)                       | Opcional                                                                                                                                                  |
| 22  | `colorRibete`   | string       | `lookUpColoresRibete.EditValue`                                                                                  | **Sí solo si `TipoLogo == 4`** — `:2011-2020` `"Debe seleccionar un color para el Ribete"`                                                                |
| 23  | `idTipoVinil`   | int          | `uiLkpTipoVinil.EditValue`                                                                                       | **Sí solo si `TipoLogo == 8`** — `:2022-2030` `"Seleccione un tipo de Vinil"`                                                                             |
| 24  | `xmlPosiciones` | string (XML) | `LogosRepository.XMLPartidas(editor)` (`:80`)                                                                    | Derivado del manual de medidas                                                                                                                            |
| 25  | `xmlContorno`   | string (XML) | `LogosRepository.XMLPartidasContorno(editor, cve_usuario)` (`:81`)                                               | Derivado del contorno marcado                                                                                                                             |

Dos cosas que hay que subrayar porque cambian el diseño de cualquier integración:

**`tipologo` y `tamano` viajan como texto de pantalla, no como id.** `AccionesLogotipos.cs:2056`
manda `this.lookupTipoLogo.Text.Trim()` y `this.lookupTamaño.Text.Trim()`. El id numérico existe
(`lookupTipoLogo.EditValue`, `:1656`) y se usa para decidir validaciones, pero **no se envía**.
Quien genere este payload desde fuera tiene que reproducir la cadena exacta del catálogo.

**`num_hilos` es un número, no una lista.** Los hilos reales viajan en un **segundo
procedimiento**, después y por separado (§1.2).

### 1.2 Los dos payloads satélite

**a) Los hilos — `Spu_SolLogInsertaHilos`.** Solo se manda si hay hilos elegidos
(`AccionesLogotipos.cs:2058-2061`):

```csharp
if (boLo.tablaHilos.Count()>0)
{
    boLo.InsertaHilos(this.sucursal, CveLogotipo);
}
```

Parámetros (`Spu_SolLogInsertaHilos.cs:14-18`): `cve_sucursal`, `cvelogo`, `hilos`. El tercero es
un XML armado en `LogosRepository.cs:35-48`:

```csharp
XElement Hilo = new XElement("Hilo");
XAttribute ClaveHilo = new XAttribute("ClaveHilo", item.Clave);
XAttribute NumeroHilo = new XAttribute("NumeroHilo", item.numero.ToString());
```

→ `<Hilos><Hilo ClaveHilo="01" NumeroHilo="1" />…</Hilos>`.

Reglas de captura de hilos: **mínimo uno** salvo `tipoLogo == 8` (vinil) o `TipoLogo == 3`
(`AccionesLogotipos.cs:1749-1754`, `"Debe elegir por lo menos un color de hilo"`); **máximo 12**
(`:1511`, `"Solamente puedes elegir hasta 12 colores de hilos distintos"`); no se repiten
(`:1449`).

**b) La imagen — no es un parámetro del procedimiento.** Va por HTTP multipart a un servicio
aparte (`AccionesLogotipos.cs:132-202`):

```csharp
content.Add(file, "fileToUpload", NombreImagen + ".jpg");    //rcc
…
content.Add(sucursal, "Sucursal");
content.Add(sucursalLogo, "sucursalLogo");
content.Add(NombreLogo, "NombreLogo");
content.Add(logosOriginal, "logosOriginal");
HttpRequestMessage msg = new HttpRequestMessage(HttpMethod.Post, this.rest.ObtieneURl("Logotipos"));
```

Solo se aceptan JPG (`:728`, `"Solo se admiten imagenes en formato JPG"`). El nombre del archivo
se deriva: `{cve_sucursal}\{cve_logo}.jpg` (`Logotipo.cs:26`).

**Y aquí está el detalle caro: la imagen es la que confirma la transacción.** En
`AccionesLogotipos.cs:2079-2086`:

```csharp
if (this.pictureEdit1.Image != null)
{
    GuardaImagen(CveLogotipo, 1, tran);
}
else
{
    tran.Commit();
}
```

`GuardaImagen` hace `tran.Commit()` solo si el POST respondió OK (`:169-172`) y `tran.Rollback()`
si no (`:194-198`). Es decir: **si el servicio de imágenes falla, el logotipo recién creado se
deshace en la base.** Además `GuardaImagen` está declarado `async void` (`:132`), así que las
líneas que muestran la clave al usuario —`this.PopUpContainerLogotipo.Text = CveLogotipo;`
(`:2088`)— corren **antes** de que el commit termine. La clave se enseña antes de estar
confirmada.

### 1.3 Celular y correo: cuándo son obligatorios

No son opcionales sin más. La pantalla tiene dos casillas, "SMS" y "Correo"
(`uickSMS` / `uickCorreo`), y la validación corre solo cuando `bvalCC` está activo
(`AccionesLogotipos.cs:1904`). Con SMS marcado (`:1906-1932`):

- celular distinto de cero → `"Debe capturar el Número de Celular para el envío de SMS"` (`:1913`)
- exactamente 10 dígitos → `"Número de Celular debe de contener 10 números"` (`:1920`)
- **no estar en lista negra** → `"Número de Celular se encuentra en la lista negra"` (`:1927`),
  contra `Spu_ListaNegra` vía `boLo.ChecaListaNegra` (`LogosModel.cs:321-324`)

Con Correo marcado (`:1933-1951`): correo no vacío (`:1939`) y **que no sea interno** —
`if (this.uiEmail.Text.Contains("unitam") || this.uiEmail.Text.Contains("uniformesdetampico"))`
→ `"Correo Electrónico no válido"` (`:1944-1949`). La vendedora no puede poner su propio correo
para saltarse la autorización del cliente.

Ambos se **precargan del cliente** al marcar la casilla, pero solo si el cliente es de la misma
sucursal (`:288-297`, `:2906`, `:2920`):

```csharp
if (item.Sucursal == this.MainForm.Sucursal.IdSucursal)
{
    this.CorreoCli = item.Correo1;
    this.TelefonoCli = item.Telefono;
}
else { this.CorreoCli = ""; this.TelefonoCli = ""; }
```

### 1.4 La confirmación

Nada se manda sin un sí explícito (`AccionesLogotipos.cs:2032-2033`):

```csharp
DialogResult result = MessageBox.Show("¿Deseas realizar la solicitud?", "Cancelar", MessageBoxButtons.YesNo);
if (result == DialogResult.Yes)
```

Y la acción 1 (alta nueva) y la 7 (duplicar) comparten rama:
`case int n when (n == 1 || n == 7):` (`:2038`), dentro de una transacción explícita
(`:2039-2055`).

### 1.5 Las otras cuatro variantes de escritura (para contraste)

El alta no es el único camino; el ERP distingue cinco acciones y cada una tiene su propio
procedimiento. Los valores de `AccionLogotipo` salen de `ListadoSolicitudLogotipos.cs`:

| Acción | Significado                                 | Evidencia                                               | Procedimiento                                 |
| ------ | ------------------------------------------- | ------------------------------------------------------- | --------------------------------------------- |
| 1      | Nuevo logotipo                              | `:337` `SolicitudlogotiposForm(1)`                      | `Spu_SolLogInsertaNvoLog`                     |
| 2      | Modificación                                | `:341`                                                  | `Spu_SolLogModificaLogotipo`                  |
| 3      | Recodificar                                 | `:345`                                                  | `Spu_SolLogGeneraRecodificacion`              |
| 4      | Ver / usar logo existente con imagen        | `:119`                                                  | (solo lectura)                                |
| 5      | Modificación de logo ya impreso             | `:218`                                                  | `Spu_SolLogModificaLogotipo`                  |
| 6      | Modificación de logo **nuevo y no impreso** | `:214` (`item.impreso == "NO" && item.tipo == "Nuevo"`) | `Spu_SolLogActualizaSoliNueva`                |
| 7      | Duplicar                                    | `:781`                                                  | `Spu_SolLogInsertaNvoLog` con `duplica` lleno |

`Spu_SolLogActualizaSoliNueva` (`:14-35`) es casi el mismo payload que el alta, pero con `hilos`
como XML inline en vez del conteo, sin `tipo`/`tieneImagen`/`duplica`, y devuelve `resultadoImp`
en vez de la clave. `Spu_SolLogModificaLogotipo` (`:14-31`) es mucho más chico y añade lo que el
alta no tiene: `qModifica`, `HistorialObs`, `error`, `motivo`, `otromotivo`, y un OUTPUT
`generoSol`.

---

## 2. Lo que devuelve el servidor

**Un solo dato: la clave del logotipo, por parámetro de salida.**

Declaración (`Spu_SolLogInsertaNvoLog.cs:30`):

```csharp
AddParameter("cve_logotipo",15, DatabaseQueryParameterDirection.Output);
```

Lectura (`LogosRepository.cs:82-84`):

```csharp
this.ExecuteNonQuery(sp);
string logo= sp.Cve_logotipo;
return logo;
```

Y lo que ve la vendedora (`AccionesLogotipos.cs:178`, dentro de `GuardaImagen`):

```csharp
MessageBox.Show("Solicitud Generada con el logotipo " + NombreImagen);
```

Hechos verificables sobre ese valor:

- **Es una cadena de hasta 15 caracteres**, no un entero. El ejemplo del proceso real (25377) cabe
  de sobra; el ancho 15 sugiere que puede llevar más que dígitos, pero el formato lo decide el
  servidor y **no está en este código** (§7).
- **La genera el servidor, no el cliente.** El repositorio manda `sp.Cve_logotipo = null;`
  (`LogosRepository.cs:72`) antes de ejecutar.
- **Es la identidad del archivo de imagen**: `{cve_sucursal}\{cve_logo}.jpg` (`Logotipo.cs:24-27`),
  y `{cve_sucursal}\{cve_logo}.png` o `.jpg` según exista PNG
  (`AutorizarLogos/DTO/LogosItem.cs:48-51`, `Pedidos/DTO/LogotipoGridItem.cs:21-24`).
- **No hay código de error de retorno.** El alta no devuelve estatus; los fallos salen como
  excepción y se atrapan con `tran.Rollback()` (`AccionesLogotipos.cs:2096-2100`).

Los hermanos sí devuelven códigos: `Spu_SolLogActualizaSoliNueva` devuelve `resultadoImp`
(`:28`), `Spu_SolLogModificaLogotipo` devuelve `generoSol` (`:21`), y
`Spu_SolLogGeneraRecodificacion` usa `cve_logo` como **InputOutput** (`:13`) — entra el logo
origen, sale el logo nuevo.

---

## 3. El ciclo de vida del logotipo

### 3.1 Los estatus, literales

Solo hay **tres**, codificados `S`/`A`/`C` en base y traducidos en
`Unitam.Core/ImpresionLogotipos/DTO/LogotipoItem.cs:41-49`:

```csharp
return this.Estatus == "S" ? "Solicitado" :
        this.Estatus == "A" ? "Autorizado" :
        this.Estatus == "C" ? "Cancelado" : "";
```

Y el **tipo** de solicitud, tres también (`LogotipoItem.cs:51-59`):

```csharp
return this.Tipo == "N" ? "Nuevo" :
        this.Tipo == "R" ? "Recodificación" :
        this.Tipo == "M" ? "Modificación" : "";
```

No existe enum ni constante: las comparaciones son cadenas mágicas repetidas en al menos tres
archivos (`AccionesLogotipos.cs:2453,2459,2464,2475,2481`;
`GrdLogotiposGenerales.cs:347,353,388,394,405,513`;
`ListadoSolicitudLogotipos.cs:484,490,517,526,530,539,731`).

### 3.2 Pero "Solicitado" cubre casi todo el camino

El estatus es grueso; el avance real se lleva con **fechas**, no con estados. El DTO que las
transporta es `Unitam.Core/Logotipos/DTO/Solicitudes.cs:11-27` y el historial por solicitud es
`Unitam.Core/SolicitudLogotipos/DTO/HisSolLogo.cs:11-24`:

```csharp
public string Estatus { get; set; }
public DateTime? Fecha { get; set; }
public DateTime? FechaImpresion { get; set; }
public DateTime? FechaDiseño { get; set; }
public string qDiseño { get; set; }
public string TerminoDiseno { get; set; }
public DateTime? FechaTermina { get; set; }
public DateTime? FechaBordado { get; set; }
public DateTime? FechaEnvio { get; set; }
public string qAutorizaCve { get; set; }
public DateTime? FechaAutoriza { get; set; }
```

Cada hito tiene un código de dos letras usado al corregirlo a mano desde
`Unitam.UI/Logotipos/UscLogotipos.cs`: `FA` fecha de alta (`:360`), `FM` fecha de imagen (`:386`),
`AI` fecha de impresión (`:412`), `FD` fecha de diseño (`:438`), `FB` fecha de bordado (`:464`),
`FI` eliminar fecha de impresión (`:303`), `DB` eliminar diseño/bordado (`:322`),
`TE` eliminar término/envío (`:341`), `ES` eliminar solicitud (`:490`), `CA` cancelar (`:265`),
`DA` desautorizar (`:284`).

### 3.3 El ciclo, dibujado

```
  [ mostrador ]                    [ diseño ]                 [ cliente ]           [ sucursal ]
       │
       ├─ Alta: Spu_SolLogInsertaNvoLog ──────────────► cve_logo (p.ej. 25377)
       │  estatus = "S" Solicitado · tipo = "N" Nuevo
       │
       ├─ Hilos: Spu_SolLogInsertaHilos (si hay)
       ├─ Imagen: POST multipart a "Logotipos"  ──► COMMIT de todo lo anterior
       │
       │                              ┌─ imprime la solicitud ──► FechaImpresion
       │                              │   (AccionesLogotipos.cs:2122
       │                              │    "Diseño ha impreso la solicitud, no fue
       │                              │     posible hacer la modificación")
       │                              │
       │                              ├─ diseña ──────────────► FechaDiseño / qDiseño
       │                              │
       │                              └─ TERMINA ─────────────► TerminoDiseno = "Sí"
       │                                                        FechaTermina
       │                                                            │
       │        ┌───────────────────────────────────────────────────┘
       │        │
       │        ▼  se sube el render (jpeg + png) y se avisa al cliente
       │   ┌────────────────────────────────────────────────────┐
       │   │ SMS: "su logo está listo, puede verlo en el link:  │
       │   │  …/autorizacion-renders/autorizar/<id>"            │
       │   │  (UscAutorizarLogos.cs:757)                        │
       │   │ o correo (UscAutorizarLogos.cs:794)                │
       │   └────────────────────────────────────────────────────┘
       │                                   │
       │                     AutCliente:  0 = sin respuesta
       │                                  1 = autorizado   (verde,  :321-324)
       │                                  2 = rechazado    (rojo,   :325-328)
       │                                  3 = ¿?           (gris,   :329-332)
       │                                   │
       │                                   ├─ Forzar (Spu_ForzarAut: Sucursal,
       │                                   │   Usuario, Contraseña, Logo)
       │                                   ▼
       └──────────────────────────► AUTORIZAR: Spu_SolLogAutorizaLogotipo
                                    (sucursal, cve_logo, usuario) → respuesta OUT
                                       0 = "Logotipo autorizado"
                                       1 = "…diseño aun no lo ha terminado"
                                       3 = "…el cliente no ha dado respuesta"
                                       4 = "…el cliente lo rechazó"
                                    (ListadoSolicitudLogotipos.cs:238-252)
                                              │
                                    estatus = "A" Autorizado
                                              │
                                              ▼
                                     FechaBordado · FechaEnvio
```

Puntos duros del diagrama, con evidencia:

- **La autorización está cerrada hasta que diseño termina.** El botón se habilita solo con
  `item.Estatus == "Solicitado" && item.TerminoDiseno == "Sí"`
  (`ListadoSolicitudLogotipos.cs:517-520`), y el servidor lo vuelve a comprobar (respuesta 1).
- **Autorizar pregunta nombrando el logotipo** (`ListadoSolicitudLogotipos.cs:174-179`):
  `"¿Esta seguro que desea Autorizar el logotipo " + item.cve_logo + "?"`.
- **Solo lo autoriza quien lo trae.** `ListadoSolicitudLogotipos.cs:229`:
  `item.CveAgente.Trim() == this.MainForm.Usuario.ID.Trim() || item.AgenteGenera.Trim() == …`;
  si no, `"Imposible autorizar logotipo, se encuentra asignado a otro agente."` (`:269`).
- **Modificar tiene ventana.** `AccionesLogotipos.cs:2453-2465`: si el estatus no es
  "Solicitado", `"No es posible modificar el logotipo, tiene estatus de " + item.Estatus`; y si ya
  se imprimió pero diseño no terminó, `"…ya está impreso y diseño aun no lo termina"`.
- **La imagen se congela al imprimirse.** `AccionesLogotipos.cs:92-99` y `:122`:
  `"El logotipo ya está impreso, no puede cambiar la imagen"`.
- **Recodificar exige imagen** (`:2487-2490`, `"no tiene Imagen"`) y **no funciona sobre
  cancelados** (`:2475`).

### 3.4 Lo que NO existe: una compuerta "autorizado" antes del pedido

Buscado y no encontrado: **ninguna validación en la pantalla de pedidos exige que el logotipo esté
autorizado** antes de aplicarlo a una prenda. El diálogo `UscLogotipoEdit.cs` no consulta el
estatus en ningún punto. Si esa compuerta existe, vive dentro del T-SQL de
`spu_pvCatLogotipos_Grd` o `spu_ValTipoLogoXTipoPrenda`, y ese código **no está en este
repositorio** (no hay archivos `.sql`). Queda en §7.

---

## 4. Cómo se aplica a una prenda: `PedidoItemPersonalizacion`

Ruta real: `Unitam.Core/Pedidos/Models/PedidoItemPersonalizacion.cs` (no en `Pedidos/` raíz).

### 4.1 El modelo completo

**Se capturan del logotipo y la posición elegidos** (todas asignadas en
`Unitam.UI/Pedidos/UscLogotipoEdit.cs:760-800`):

| Línea   | Propiedad               | Tipo                     | De dónde                               |
| ------- | ----------------------- | ------------------------ | -------------------------------------- |
| 71      | `ClaveTamanio`          | string                   | del logo — **es la llave del precio**  |
| 72      | `IdSucursal`            | string                   | del logo                               |
| 73      | `IdLogotipo`            | string                   | la clave devuelta en §2                |
| 74      | `Linea`                 | string                   | de la posición                         |
| 75      | `Sublinea`              | string                   | de la posición                         |
| 76      | `ClavePosicion`         | string                   | de la posición                         |
| 77      | `Posicion`              | string                   | `pos.Descripcion`                      |
| 78      | `DescripcionLogotipo`   | string                   | `logo.Descripcion`                     |
| 79      | `Descripcion`           | string                   | `pos.Descripcion` (solo al crear)      |
| 80      | `ExistePNG`             | bool                     | `logo.ExistePNG`                       |
| 105     | `LogoHilo`              | `List<LogoHiloGridItem>` | `logo.LogoHilo`                        |
| 147     | `ImagenLogotipo`        | `Image`                  | `logo.Imagen`                          |
| 148     | `ImagenPosicion`        | `Image`                  | `CargarImagenPosicion(pos)`            |
| 150     | `IdVista`               | int                      | combo de vista                         |
| 178     | `DescripcionTamanio`    | string                   | `logo.DescripcionTamanio`              |
| 179     | `ValidarNombres`        | bool                     | `logo.ValidarNombres`                  |
| 180     | `ObservacionesLogotipo` | string                   | `logo.Observaciones`                   |
| 182     | `Id_Personalizado`      | int                      | `logo.id_personalizado`                |
| 183     | `IdTamano`              | int                      | `logo.IdTamano`                        |
| 215     | `logo`                  | `LogotipoGridItem`       | el objeto completo                     |
| 216     | `posicion`              | `PosicionBordado`        | el objeto completo                     |
| 217-218 | `Ancho`, `Alto`         | decimal                  | `decimal.TryParse(logo.Ancho/Alto, …)` |
| 219-220 | `AnchoX`, `AltoY`       | decimal                  | del logo                               |
| 221     | `IdTipoLogotipo`        | int                      | del logo                               |
| 222     | `EspecificacionPosic`   | string                   | del logo                               |

**Se derivan** (no se capturan nunca):

| Línea   | Propiedad                           | Cómo                                                               |
| ------- | ----------------------------------- | ------------------------------------------------------------------ |
| 82      | `Cantidad`                          | `return this.pedidoItem.Cantidad;` — hereda la de la prenda        |
| 87      | `ListaPrecios`                      | resuelta por el editor (§4.3)                                      |
| 111     | `PrecioUnitario`                    | `ListaPrecios.PrecioUnitario`, o `PrecioAnterior` si `Cargar`      |
| 131     | `IVA`                               | `decimal.Round(this.PedidoItem.PctIVA * this.Importe, 4)` (`:137`) |
| 149     | `Clasificacion`                     | de `PedidoItem.Clasificacion`                                      |
| 151     | `Importe`                           | `decimal.Round(this.PrecioUnitario, 2) * this.Cantidad`            |
| 156     | `Subtotal`                          | derivado                                                           |
| 161     | `PosicionCompleta`                  | `$"{this.Linea}{this.Sublinea}{this.ClavePosicion}"`               |
| 166     | `Estilo`                            | de `NumeroEstilo`                                                  |
| 185/200 | `PrecioUnitarioGrid`, `ImporteGrid` | aplican IVA si no está desglosado                                  |
| 22      | `NumeroEstilo`                      | solo lo fija el constructor con `PedidoEstilo` (`:40`)             |

`Texto` (`:181`) **no se captura en el diálogo del logotipo**; se fija aparte vía
`PedidoItem.TextoPersonalizacion` (`PedidoItem.cs:990`).

### 4.2 Las validaciones para aplicarlo, en orden

En `UscLogotipoEdit.cs:693-756`, al aceptar:

1. **Logotipo elegido** — `:700-704` `"Seleccione un logotipo"`.
2. **Posición elegida** — `:705-709`.
3. **Imagen: se intenta cargar pero NO se exige.** `:711-722` — el `catch` está vacío y el
   `return` está comentado:
   ```csharp
   catch(Exception ex)
   {
       //this.ShowMessage(ex.Message);
       //return;
   }
   ```
4. **Misma sucursal del pedido** — `:724-728`
   `"No se puede elegir un logotipo de otra sucursal"`. **No hay validación de mismo cliente**;
   el cliente solo actúa como filtro de búsqueda (`:85-88`).
5. **Tipo de logo × tipo de prenda, contra base** — `:732-746`, vía
   `spu_ValTipoLogoXTipoPrenda` (`pCveLogo`, `pIdTipoPrenda`, `pSKU10`); si
   `val.NumMensaje > 0` se muestra el mensaje del servidor y se cancela.
6. **Medidas vs. posición vs. tallas**, solo para tipos 1, 2, 3, 5, 7, 8 (`:749-756`), en
   `UscSolicitudLogotipos/UscImagenPrendaPosicion.cs:496`. Mensajes: `:629` tallas no registradas
   en la posición, `:641` `"EL logotipo excede medidas en la posicion seleccionada de las tallas…"`,
   `:646` ancho/alto faltantes.
7. **Posición no ocupada en esa partida** — `PedidoItem.cs:1020-1032` (`ExistePersonalizacion`);
   si choca: `"Ya existe un elemento en la posición {pos.Descripcion}"` (`UscLogotipoEdit.cs:805`).

Dos vetos previos, antes de abrir siquiera el diálogo (`UscPedidosEdit.cs:932-947`):
`"EL articulo es propiedad de cliente, le debe relacionar un articulo para continuar"` y
`"EL articulo es edición México, no acepta logos"` (SKU `CACGPULD0301C`).

### 4.3 El precio del bordado

Se busca **por tamaño del logotipo, no por logotipo**
(`Unitam.Core/Pedidos/Repositories/ILogotiposListaPreciosRepository.cs:9-12`):

```csharp
List<DTO.LogotipoListaPrecioItem> ObtenerListaPrecios(string idTamanio, bool prendasDaniadas, DateTime fechaelaboracion, DateTime fechavigencia);
```

Implementación única en `Unitam.Repositories/Pedidos/LogotiposListaPreciosRepository.cs:14-36`,
SP `Spu_LogotiposListaPrecios_Sel` (`pITEMNMBR`, `pPrendasD`, `pFechaGen`, `pFechaVigencia`).

La lista se elige por el cliente (`UscLogotipoEdit.cs:805-841`): si hay prendas dañadas →
`"DISTRIBUID"`; si el cliente tiene lista → esa; si no la encuentra → `"MENUDEO"`.

Y **el bordado sube el precio de la prenda**, no va como partida aparte
(`PedidoItem.cs:825-832`, `:844`):

```csharp
this.personalizacion.Add(item);
if (this.pedido.IncluirPrecioLogo) { this.Precio += item.PrecioUnitario; }
…
this.Precio = this.PrecioOriginal + this.personalizacion.Sum(x => x.PrecioUnitario);
```

Al cerrar el pedido se verifica que ninguno quedó en cero
(`UscPedidosEdit.cs:1602-1607`): `"Favor de verificar las impresiones y bordados ya que algunos
logotipos no tienen precio asignado"`.

### 4.4 Cómo se guarda

**No hay procedimiento dedicado.** La personalización viaja como XML dentro del guardado general
del pedido: `Spu_Pedidos_Ins_Upd` (`Spu_Pedidos_Ins_Upd.cs:12`), parámetro `pLogotipos` (`:62`).
El XML se arma en `PedidosCRUDRepository.cs:357-391` con estos atributos literales:

```
POS, SKU, Clasificacion, Cantidad, ListaPrecios, PrecioUnitario, PrecioConIVA,
IVA, Importe, Clave, Tamanio, Posicion, Linea, Sublinea, Texto
```

Origen de cada valor en `EditorPedido.cs:2173-2203` (`GenerarDTO`). Ojo:
`logo.ListaPrecios = l.ListaPrecios.IdListaPrecio;` **revienta si `ListaPrecios` quedó nulo**.

Eliminar una personalización que viene de un estilo borra **todo** el estilo —bordados y
cintas— de la partida (`PedidoItem.cs:860-881`).

---

## 5. La digitalización como servicio

### 5.1 Qué es

Una **partida de servicio del pedido**, no un cargo de la partida de prenda. Su clasificación es
`"PT_CONCEPT"` (`UscServicioEdit.cs:63`) y su SKU empieza con `DIGIT`; el código la reconoce por
`SKU10 == "DIGITALIZA"` (`EditorPedido.cs:2618`, `:3020`, `:3143`;
`UscPedidosEdit.cs:739,1865,1906,1930,2291`) o por `ID.Substring(0,5) == "DIGIT"`
(`UscServicioEdit.cs:227`).

### 5.2 Qué la dispara

**Nada automático.** La vendedora elige el servicio a mano en el diálogo de servicios, y ahí
aparece el panel de logotipos (`UscServicioEdit.cs:225-249`):

```csharp
if (this.editor.ServicioSeleccionado.ID.Substring(0, 5) == "DIGIT")
{
    this.labelControl5.Visible = true;
    this.PopUpContainerLogotipo.Visible = true;
    this.gridControl1.Visible = true;
    this.uibtn.Visible = true;
```

Luego liga logotipos uno por uno. La cantidad de la partida es el tope
(`UscServicioEdit.cs:365-374`):

```csharp
if (this.uiCantidad.GetValueAsInteger() == 0)
    ShowMessage("No se ha capturado la cantidad de digitalizaciones");
else if (this.uiCantidad.GetValueAsInteger() == this.gridView1.RowCount)
    ShowMessage("Para poder agregar mas, incremente la cantidad de digitalizaciones");
else if (this.Descripcion == "")
    ShowMessage("El logo no cuenta con descripción");
```

El resultado se cuelga de la partida (`PedidoItem.cs:151-154`, `UscServicioEdit.cs:71`):

```csharp
public void AgregaDig (List<DTO.DigitalizacionItem> dl) { this.digitlog = dl; }
```

`DigitalizacionItem` tiene tres campos (`Unitam.Core/Pedidos/DTO/DigitalizacionItem.cs:11-13`):
`Logo`, `Descripcion`, `EsDupli`.

### 5.3 Qué la relaciona con el logotipo: la regla `EsDupli`

**CONFIRMADA.** El SKU de digitalización tiene que corresponder al tipo del logo, y el tipo viaja
en `EsDupli` (`Unitam.Core/SolicitudLogotipos/DTO/Logotipo.cs:31`, poblado desde base en
`LogosRepository.cs:299` — `item.EsDupli = dr.GetValue("EsDupli", 0);`).

La validación está **duplicada literalmente** en dos archivos sin compartir código:
`UscServicioEdit.cs:328-357` (pedidos) y `UscLogos.cs:126-155` (venta mostrador):

```csharp
if (item.ID == "DIGITALIZAFOTST" && this.EsDupli != 2) { ShowMessage("El logo no es Fotobotón"); return result = true; }
if (item.ID == "DIGITALIZAPREFE" && this.EsDupli != 1) { ShowMessage("El logo no se puede asignar en preferencial"); return result = true; }
if (item.ID == "DIGITALIZAC3DST" && this.EsDupli != 3) { ShowMessage("El logo no se puede asignar en cobro de 3D"); return result = true; }
if (item.ID == "DIGITALIZACION"  && this.EsDupli == 3) { ShowMessage("El logo 3D no se puede asignar en cobro normal"); return result = true; }
```

Los cuatro SKU, y solo esos cuatro:

| SKU               | Exige          | Lectura                           |
| ----------------- | -------------- | --------------------------------- |
| `DIGITALIZAPREFE` | `EsDupli == 1` | preferencial / duplicado          |
| `DIGITALIZAFOTST` | `EsDupli == 2` | fotobotón                         |
| `DIGITALIZAC3DST` | `EsDupli == 3` | 3D                                |
| `DIGITALIZACION`  | `EsDupli != 3` | cobro normal; **acepta 0, 1 y 2** |

Matiz que no se debe perder: los tres primeros son exigencia **positiva y estricta**; el cuarto
solo **prohíbe** el 3. No es simétrico.

### 5.4 Cómo se cobra

El precio sale de la lista genérica de servicios, no de un catálogo propio:
`ServiciosRepository.cs:14-34` con `Spu_Productos_ListaPrecios_Lkp`
(`ITEMNMBR` = el SKU del servicio, más sucursal, Super Fast, envío directo y fechas).

Hay un **descuento por segunda digitalización en adelante**, implementado como una **segunda
partida** con precio bajo. El código distingue las dos por un umbral literal `100`, repetido y sin
constante (`UscPedidosEdit.cs:2286-2308`):

```csharp
if (item.SKU10 == "DIGITALIZA" && item.Precio > 100 && item.Cantidad > 1)
{
    if (this.bo.Items.Where(x=> x.SKU10 == "DIGITALIZA" && x.Precio < 100).Count() == 0)
    {
        this.Editor.CopiarDig(item);
        Core.Pedidos.Models.PedidoItemTalla talla = item.Tallas.FirstOrDefault();
        talla.CantidadTienda = 1;
        …
    else  ShowMessage("Ya existe una partida con el descuento");
…
else      ShowMessage("No está seleccionada la partida de la DIGITALIZACIÓN");
```

Esa partida de descuento no se puede duplicar (`:1865`) ni reutilizar (`:1906`). Y Super Fast
recalcula el precio de todas las partidas `DIGITALIZA` (`EditorPedido.cs:3140-3147` →
`CambioListaPrecio.Cambiarsf`, `CambioListaPrecio.cs:204-215`).

### 5.5 Cómo se guarda

Parámetro `pDigitalizaciones` de `Spu_Pedidos_Ins_Upd` (`Spu_Pedidos_Ins_Upd.cs:67`), llenado en
`PedidosCRUDRepository.cs:100-104`. El XML es **mínimo** (`PedidosCRUDRepository.cs:421-440`):

```csharp
XElement root = new XElement("Digit");
…
XAttribute partida = new XAttribute("logo", item.Logo);
```

→ `<Digit><Item logo="25377" /></Digit>`. **Ni `EsDupli` ni la descripción llegan a la base.** La
regla del §5.3 se valida en pantalla y luego se olvida.

### 5.6 Lo que el código NO hace (y la operación sí necesita)

Esto es lo más importante del capítulo, porque contradice la intuición:

- **En PEDIDOS no existe ninguna validación que exija la línea de digitalización.** Se revisaron
  las 30 validaciones de cierre de `UscPedidosEdit.cs:1469-1706` (`sbErrores.AppendLine`): no hay
  una sola que relacione un logotipo del pedido con la presencia de una partida `DIGITALIZA`. Si
  la vendedora no la pone, el pedido se guarda igual. **Ese es exactamente el punto de falla
  silencioso que R24 describe**: la regla existe en la operación, no en el sistema.
- **En VENTA MOSTRADOR sí existe, pero al revés** (`UscVentaMostrador.cs:592-606`):
  ```csharp
  if (this.Editor.Articulos.Where(x=> x.Modelo.Substring(0, 5) == "DIGIT").Count() > 0)
  {
      if (this.Editor.Digitalizaciones.Count() == 0)
      {
          ShowMessage("No existen logos relacionados a la digitalización");
  ```
  Valida _si hay línea, que tenga logos_ — no _si hay logos, que haya línea_. Y compara por
  `Modelo`, no por `SKU`. Además prohíbe crédito en ventas con digitalización (`:601-605`).
- **`Cobrado` no bloquea nada.** El campo existe (`Logotipo.cs:29`, valores `"S"`/`"N"`/otro →
  `"ANTIGUO"`, `LogosEstatusEncabezado.cs:46-50`), lo llenan los procedimientos, y se **muestra**
  en tres grids. Las dos únicas validaciones que lo usaban están **comentadas**:
  `AccionesLogotipos.cs:2493-2499` (`"No es posible recodificar el logotipo, proviene de un logo
sin Cobrar"`) y `ListadoSolicitudLogotipos.cs:542-556`. Peor: el grid de selección de logos para
  digitalización **ni siquiera muestra la columna** (`UscLogos.Designer.cs:284-379`).

---

## 6. Qué se podría generar automáticamente y qué exige decisión humana

Dividido por criterio único: **¿el valor está determinado por algo que ya tenemos, o requiere un
juicio que solo existe en la cabeza de una persona?**

### 6.1 Automático sin reserva (derivable de contexto)

| Campo                                                        | De dónde sale                                                                |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| `cve_sucursal`                                               | sesión                                                                       |
| `qgenera`                                                    | usuario que levanta                                                          |
| `tipo`                                                       | constante `"N"`                                                              |
| `tieneImagen`                                                | hay archivo o no                                                             |
| `num_hilos`                                                  | conteo de la lista de hilos                                                  |
| `cve_cte`                                                    | el cliente ya elegido en el pedido                                           |
| `celular`, `correo`                                          | del cliente, **si es de la misma sucursal** (`AccionesLogotipos.cs:288-297`) |
| `duplica`                                                    | `""` en alta nueva                                                           |
| `cve_logotipo`                                               | lo devuelve el servidor                                                      |
| Imagen (JPG)                                                 | **la sube el cliente desde el celular — es justo el insumo del proyecto**    |
| `Linea`, `Sublinea`, `ClavePosicion`, `Posicion`             | de la posición elegida                                                       |
| `ClaveTamanio`, `IdSucursal`, `IdLogotipo` en la partida     | copiados del logo ya creado                                                  |
| `Cantidad`, `Importe`, `IVA`, `PosicionCompleta`, `Subtotal` | derivados (`PedidoItemPersonalizacion.cs:82,151,131,161,156`)                |
| `ListaPrecios` del bordado                                   | resuelta por la lista del cliente (`UscLogotipoEdit.cs:805-841`)             |

### 6.2 Automático con una regla explícita y auditable

| Campo                                 | Regla                                                                                                                                            |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `opcionTamano`                        | `null` si el tipo usa manual de medidas (1,2,3,5,7,8) — `AccionesLogotipos.cs:1972-1975`. Determinista.                                          |
| `colorRibete`                         | solo aplica si `TipoLogo == 4`; en cualquier otro caso `""`.                                                                                     |
| `idTipoVinil`                         | solo aplica si `TipoLogo == 8`; en otro caso `0`.                                                                                                |
| SKU de digitalización                 | **derivable de `EsDupli`** invirtiendo la tabla del §5.3: 1→`DIGITALIZAPREFE`, 2→`DIGITALIZAFOTST`, 3→`DIGITALIZAC3DST`, resto→`DIGITALIZACION`. |
| Que exista la línea de digitalización | R24 de nuestro lado ya la trata como validación dura (`src/lib/digitalizacion.ts`). El ERP no la tiene: aquí **mejoramos**, no copiamos.         |
| `xmlPosiciones` / `xmlContorno`       | derivados del marcado; la mecánica está en `01-marcado-de-puntos.md`.                                                                            |

### 6.3 Exige decisión humana — no se debe adivinar

| Campo                    | Por qué                                                                                                                                                                               |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `descripcion`            | Es el nombre con el que el logotipo se buscará por años. Sale de leer el arte, no del nombre del archivo.                                                                             |
| `tipologo`               | Decide precio, catálogo de tamaños, si hay tela de muestra, si hay ribete, si hay vinil, y el SKU de digitalización. Es la decisión con más consecuencias del alta.                   |
| `tamano` + `cvetamano`   | `cvetamano` **es la llave del precio del bordado** (`ILogotiposListaPreciosRepository.cs:11`). Equivocarla cambia lo que el cliente paga.                                             |
| `ancho` / `alto`         | Vienen del manual de medidas, sobre la imagen real, contra la posición y la talla (`UscImagenPrendaPosicion.cs:496-646`). Una medida mal puesta pasa la validación y llega a bordado. |
| `cve_tipotela` + `art`   | La tela de muestra decide con qué se prueba el bordado. El par debe existir en el catálogo (`AccionesLogotipos.cs:1768-1773`).                                                        |
| Hilos (clave + orden)    | Entre 1 y 12, sin repetir, con restricciones por artículo (`:1602-1609`). Es lectura de color sobre el arte.                                                                          |
| `agente`                 | Determina quién puede autorizar después (`ListadoSolicitudLogotipos.cs:229`). No es un campo de auditoría: es un permiso.                                                             |
| Elegir SMS o correo      | Decide por dónde se le pide la autorización al cliente, y esa autorización es evidencia.                                                                                              |
| Posición sobre la prenda | La combinación línea+sublínea+posición es única por partida (`PedidoItem.cs:1020-1032`).                                                                                              |
| Autorizar                | Manda la prenda a bordar. Irreversible. Ya está tratado en `src/lib/autorizacion-ciclo.ts`.                                                                                           |

### 6.4 La conclusión operativa

De los 24 parámetros del alta, **13 son automatizables hoy** y **7 son juicio sobre el arte**
(descripción, tipo, tamaño, clave de tamaño, ancho, alto, tela de muestra), más los hilos.
Un botón de "un clic" honesto llena los 13, **propone** los 7 con la imagen a la vista, y no
manda nada hasta que una persona los confirme —igual que el ERP, que no guarda sin el
`"¿Deseas realizar la solicitud?"` (`AccionesLogotipos.cs:2032`).

Y hay un requisito de infraestructura que no se puede saltar: **la transacción del alta solo se
confirma cuando la imagen se sube con éxito** (`AccionesLogotipos.cs:2079-2086` y `:169-198`).
Cualquier alta automática tiene que tratar el alta y la subida como una sola operación, o quedará
con logotipos fantasma.

---

## 7. PENDIENTE DE CONFIRMAR

1. **Formato de `cve_logotipo`.** Se declara `varchar(15)` de salida
   (`Spu_SolLogInsertaNvoLog.cs:30`) y el proceso real da un ejemplo de 5 dígitos (25377). Si
   lleva prefijo de sucursal, año o serie, **no está en este código**: lo genera el T-SQL, que no
   está en el repositorio. Hay una pista sin explicar: `UscAutorizarLogos.cs:850` manda
   `sube.EnviaCorreo("0" + item2.IdLogotipo.Trim())` — un `"0"` antepuesto solo para el correo.
2. **Catálogo de tipos de logotipo (`Id_TipoLogo`).** Los ids 1..8 gobiernan casi todas las
   validaciones (`AccionesLogotipos.cs:1727`, `:1749`, `:1972`, `:2011`, `:2022`), pero los
   nombres vienen de base (`LogosRepository.cs:125-131`). El único literal en código es `"Pin"`
   (`:1336`, `:1799`). **No se confirmó qué id es cada tipo**, salvo por inferencia: 4 lleva
   ribete, 8 lleva vinil, 6 no exige alto ni tela de muestra.
3. **Correspondencia `Id_TipoLogo` ↔ `EsDupli`.** El SKU de digitalización se valida contra
   `EsDupli` (1/2/3), y el tipo de logotipo contra `Id_TipoLogo`. **Son dos catálogos distintos y
   no se encontró el mapeo entre ellos.** Sin ese mapeo no se puede proponer el SKU de
   digitalización a partir del tipo elegido en el alta.
4. **`EsDupli == 0`.** Aparece como valor por defecto (`LogosRepository.cs:299`,
   `UscServicioEdit.cs:396`) y `DIGITALIZACION` lo acepta, pero **ningún código dice qué
   significa**. ¿Logo normal? ¿Logo sin clasificar? ¿Logo antiguo?
5. **`AutCliente == 3`.** El ERP lo pinta gris (`UscAutorizarLogos.cs:329-332`) y habilita
   Autorizar con él (`:728`), pero no está documentado en ningún lado. Ya declarado como hueco en
   `src/lib/autorizacion-ciclo.ts`; se repite aquí porque toca este flujo.
6. **¿La consulta de logotipos para pedido filtra por estatus?** `spu_pvCatLogotipos_Grd` recibe
   `pCve_Sucursal`, `pCve_Cte`, `pBusqueda` (`Spu_PvCatLogotipos_Grd.cs:14-16`). Si filtra
   autorizados, lo hace dentro del T-SQL, que no está aquí. **Sin confirmarlo no se puede afirmar
   que el ERP impide bordar un logotipo no autorizado.**
7. **Quién marca `Cobrado`.** No hay una sola línea de C# que lo escriba; solo lecturas
   (`LogosRepository.cs:289`, `ListadoLogosRepository.cs:66` y `:162`,
   `LogotiposRepository.cs:57`). El valor lo pone el servidor, presumiblemente al facturar la
   digitalización, pero **eso no está demostrado en este repositorio**.
8. **El umbral `100` que separa digitalización de descuento.** Es un literal repetido en seis
   lugares (`UscPedidosEdit.cs:739,1865,1906,1930,2291,2293`, `EditorPedido.cs:2618`). **No se
   encontró de dónde sale ese número** ni qué pasa si un precio de lista lo cruza.
9. **`BuscarDig` es código muerto.** `EditorPedido.cs:2602-2614` hace `return 0;` antes de todo, y
   el cuerpo real está comentado. Por eso la rama `if (ExisteDig != 0) { this.EliminarDig(); }`
   de `UscPedidosEdit.cs:750-753` nunca corre: **al borrar la partida de digitalización, la de
   descuento se queda**. No se confirmó si es intencional.
10. **`Editor.SKU` en venta mostrador.** `UscGridVentaMostrador.cs:156-160` copia
    `item.Cantidad` al abrir el diálogo de logos pero **no `item.SKU`**, y `UscLogos.cs:130-148`
    valida contra `this.Editor.SKU`, que solo se refresca al teclear
    (`UscGridVentaMostrador.cs:38`). **Parece un defecto real**, pero no se pudo reproducir; queda
    como observación, no como regla.
11. **`EspecificacionPosic` y `Descripcion` se pierden al aplicar un estilo.** No se copian en el
    constructor `(PedidoItem, PedidoEstilo)` (`PedidoItemPersonalizacion.cs:32-69`) ni en
    `EditorPedido.CrearPersonalizacion` (`:1752-1774`), aunque sí se asignan desde la UI
    (`UscLogotipoEdit.cs:763,783`). **Probable defecto; sin confirmar.**
12. **La lista de precios al cambiar el tamaño en edición.** `UscLogotipoEdit.cs:885-889` compara
    `IdListaPrecio` (que viene de `PRCLEVEL`) contra `ClaveTamanio` (que viene de `cve_tamano`).
    Nunca coinciden → `ListaPrecios` queda `null` → `GenerarDTO` revienta en
    `EditorPedido.cs:2178`. **Probable defecto; sin confirmar.**
13. **Los cuatro SKU de digitalización y sus precios reales** no están en `datos-reales/`. Están
    aquí como literales del ERP; los importes no se conocen.
