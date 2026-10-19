# Almacenamiento y formato de la imagen del logotipo en el ERP

Investigación sobre el código del ERP de escritorio (C#/WinForms). Sólo lectura.
Cada afirmación lleva su evidencia `Archivo.cs:línea`. Lo que no aparece en el
código va marcado **PENDIENTE DE CONFIRMAR** — no se rellena a ojo.

Ninguna ruta de red, credencial ni cadena de conexión real se transcribe aquí.

---

## 1. El formato, en una frase

**El ERP sólo acepta JPEG para el arte que sube la sucursal, y siempre lo guarda
con el nombre `<clave_logotipo>.jpg` dentro de una carpeta por sucursal: la
conversión a JPG que hace la vendedora en Paint no es una costumbre, es un
requisito que el programa impone en tres puntos distintos.**

El detalle:

### 1.1 Al abrir un archivo, el diálogo no ofrece otra cosa

`Unitam.UI/SolicitudLogotipos/AccionesLogotipos.cs:651`

```csharp
openFileDialog.Filter = "JPEG File Interchange Format (*.jpg;*.jpeg)|*.jpg;*.jpeg";
```

Las dos líneas siguientes son filtros anteriores comentados, y dejan escrito por
qué se revirtieron — `AccionesLogotipos.cs:652-653`:

```csharp
//openFileDialog.Filter = "Archivos de imagen(*.jpg;*.jpeg;*.PNG;)|*.jpg;*.jpeg;*.PNG;";  rcc
//openFileDialog.Filter = "Archivos de imagen(*.BMP;*.JPG;*.PNG;*.SVG)|*.BMP;*.JPG;*.PNG;*.SVG"; //TODO: Rollback a varios formatos por hardcoding jpg en otras dependencias.
```

Es decir: **alguien ya intentó admitir PNG/BMP/SVG y tuvo que echarlo atrás**
porque el `.jpg` está escrito a mano en otras partes del sistema. Ese comentario
es la mejor prueba de que el JPG no es preferencia sino dependencia estructural.

### 1.2 Al pegar desde el portapapeles, se valida el formato real

`AccionesLogotipos.cs:698` comprueba el formato interno de la imagen, no la
extensión:

```csharp
if (im.RawFormat.Equals(System.Drawing.Imaging.ImageFormat.Jpeg))
```

Si no es JPEG, `AccionesLogotipos.cs:728` responde:

```csharp
MessageBox.Show("Solo se admiten imagenes en formato JPG");
```

### 1.3 Al arrastrar un archivo, se valida la extensión

`AccionesLogotipos.cs:736`:

```csharp
if (s.ToLower().EndsWith(".jpg") || s.ToLower().EndsWith(".jpeg"))
```

y el mismo rechazo en `AccionesLogotipos.cs:767`.

### 1.4 Al subir, el nombre siempre termina en `.jpg`

`AccionesLogotipos.cs:151` (alta y actualización) y `AccionesLogotipos.cs:224`
(recodificación):

```csharp
content.Add(file, "fileToUpload", NombreImagen + ".jpg");    //rcc
```

La extensión es literal. No se deriva del archivo que eligió la vendedora.

### 1.5 Sobre la transparencia

No hay una sola línea en el flujo de solicitud de logotipos que trate canal alfa:
no aparecen `MakeTransparent`, ni composición sobre fondo, ni `PixelFormat` con
alfa. JPEG no tiene transparencia, así que **el arte que entra por este camino
es opaco por construcción**. El único lugar de todo el ERP donde sí se aplana la
transparencia contra un fondo blanco es otro módulo — la imagen de referencia de
bordado del _pedido_ — `Unitam.UI/Pedidos/UscImagenReferenciaBordados.cs:138`:

```csharp
// Fondo blanco para imágenes con transparencia
```

Ese módulo no es el del logotipo.

### 1.6 El PNG existe, pero no lo sube la sucursal

Hay un segundo archivo `.png` por logotipo (§4), pero **no entra por el mostrador**:
lo deposita el área de diseño/bordados en la carpeta, y el ERP se limita a
verificar que exista. `Unitam.UI/ImpresionLogotipos/UscImpresionLogotipos.cs:255-269`:

```csharp
string archivopng = $"{ item.IdLogotipo}.png";
string[] archivospng = System.IO.Directory.GetFiles(ruta, archivopng);
...
if(archivospng.LongLength == 0)
{
    ShowMessage("No existe el archivo png");
    return;
}
```

Lo mismo en `Unitam.UI/Logotipos/UscLogotipos.cs:563-576`.

---

## 2. Tabla de límites reales

| Límite                                  | Valor real                                                                                           | Evidencia                                                                       |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Formato de entrada (archivo)            | JPG / JPEG, únicamente                                                                               | `AccionesLogotipos.cs:651`                                                      |
| Formato de entrada (pegar)              | JPEG verificado por `RawFormat`                                                                      | `AccionesLogotipos.cs:698`                                                      |
| Formato de entrada (arrastrar)          | `.jpg` / `.jpeg` por extensión                                                                       | `AccionesLogotipos.cs:736`                                                      |
| Extensión con que se guarda             | `.jpg`, literal                                                                                      | `AccionesLogotipos.cs:151`                                                      |
| Transparencia                           | No soportada en este flujo (ningún manejo de alfa)                                                   | ausencia verificada en `AccionesLogotipos.cs` y `ManualMedidasEditor.cs`        |
| Tope de bytes en el cliente             | **No existe validación en el ERP para el logotipo**                                                  | no hay ninguna comprobación de tamaño en `AccionesLogotipos.cs`                 |
| Tope de píxeles en el cliente           | **No existe validación**                                                                             | no hay comprobación de `Image.Width` / `Image.Height` en `AccionesLogotipos.cs` |
| Reescalado efectivo al medir            | El lado mayor se lleva a **350 px**                                                                  | `UscManualMedidas.cs:202-203`                                                   |
| Lienzo del manual de medidas            | **667 × 615 px**                                                                                     | `UscCalculaMedidas.Designer.cs:354`                                             |
| Rango del control de zoom de la imagen  | mín. **1**, máx. **750** px de ancho                                                                 | `UscCalculaMedidas.Designer.cs:131-132`                                         |
| Escala cm↔px (aro 5.5 cm)               | **50 px por cm**                                                                                     | `ManualMedidasEditor.cs:1350-1357`                                              |
| Escala cm↔px (aro 8.5 cm)               | **35 px por cm**                                                                                     | `ManualMedidasEditor.cs:1350-1357`                                              |
| Escala cm↔px (aros 11 y 13 cm)          | **32 px por cm**                                                                                     | `ManualMedidasEditor.cs:1350-1357`                                              |
| Escala cm↔px (aro 28 cm)                | **17 px por cm**                                                                                     | `ManualMedidasEditor.cs:1350-1357`                                              |
| Escala del área rectangular de impresos | lado del área = **400 px**; `cm/px = anchoReal / 400`                                                | `ManualMedidasEditor.cs:2883` y `:2896-2897`                                    |
| Longitud de la clave de logotipo        | **15 caracteres** (parámetro de salida)                                                              | `Spu_SolLogInsertaNvoLog.cs:30`                                                 |
| DPI / resolución exigida                | **PENDIENTE DE CONFIRMAR** — el ERP nunca lee ni fija `HorizontalResolution` en el flujo de logotipo | —                                                                               |
| Tope de bytes en el servidor            | **PENDIENTE DE CONFIRMAR** — el servicio receptor no está en este código                             | —                                                                               |

Único tope de tamaño que sí existe en todo el ERP, y **es de otro módulo** (la
imagen de referencia de bordado del pedido, no el logotipo):
`Unitam.UI/Pedidos/UscImagenReferenciaBordados.cs:211` y `:277-287`

```csharp
byte[] imagenComprimida = ComprimirImagenJpg(pictureEdit1.Image, 70);
if (!ValidarTamañoImagen(imagenComprimida, 5))
...
double tamañoMB = imagenBytes.Length / (1024.0 * 1024.0);
if (tamañoMB > maxMB)
```

O sea: 5 MB tras comprimir a calidad JPEG 70. Ese módulo sí acepta PNG de entrada
(`UscImagenReferenciaBordados.cs:262`: `dlg.Filter = "Archivos de imagen|*.jpg;*.jpeg;*.png;"`).
**No se debe asumir que esos 5 MB apliquen al logotipo: en el flujo del logotipo
no hay ninguna comprobación equivalente.**

---

## 3. Dónde vive la imagen

### 3.1 No está en la base de datos

Ningún procedimiento almacenado relacionado con logotipos recibe ni devuelve
binario. `Spu_SolLogActualizaImagen` sólo lleva `cve_logo` y un `impreso` de
salida; `Spu_SolActualizaFechaImagenLog` sólo `cve_logo`. El alta completa
(`Unitam.DataEntities/SolicitudLogotipos/Spu_SolLogInsertaNvoLog.cs:14-38`) pasa
descripción, cliente, sucursal, medidas, hilos, contorno en XML… y un
`tieneImagen` entero (`:28`) — **una bandera, no la imagen**.

La única lectura de binario desde base en todo el ERP es la constancia fiscal del
cliente (`Unitam.Repositories/Clientes/ClientesCRUDRepository.cs:242`), que no
tiene que ver con logotipos.

### 3.2 Está en una carpeta compartida, expuesta además por HTTP

La ruta sale de `Core.Configuracion.ImagenesPVConfiguration`, a través de
`ObtenerRutaLogotipo(nombreArchivo)`. **El cuerpo de esa clase no está en el
código fuente disponible** (el ensamblado `Configuracion` y `Framework` no vienen
en este árbol), pero su comportamiento se deduce sin ambigüedad de cómo la usan
los consumidores.

`Unitam.UI/Logotipos/UscLogotipos.cs:558-564`:

```csharp
string NombreArchivo = $"{item.Sucursal}\\{item.Logo}.jpg";
string ruta = this.config.ObtenerRutaLogotipo(NombreArchivo);
ruta = ruta.Substring(0, ruta.Length - (item.Logo + ".jpg").Length).Replace("http:", "").Replace(@"/", @"\");
string archivo = $"{ item.Logo}.jpg";
string[] archivos = System.IO.Directory.GetFiles(ruta, archivo);
```

Lo que dice ese fragmento es contundente: **`ObtenerRutaLogotipo` devuelve una URL
`http:` que, quitándole el prefijo de esquema y cambiando `/` por `\`, se
convierte en una ruta de red válida para `Directory.GetFiles`**. Es decir, el
mismo árbol de carpetas se sirve por dos vías — una ruta de red interna
configurable para lectura/escritura de archivos, y un sitio HTTP interno para
lectura desde el ERP. No se transcribe aquí ninguna de las dos.

La lectura habitual va por la vía HTTP:
`Unitam.Core/ImpresionLogotipos/DTO/LogotipoItem.cs:86`

```csharp
return Framework.ImageLoader.FromUrl(img.ObtenerRutaLogotipo($"{Sucursal}\\{IdLogotipo}.jpg"));
```

Hay además un segundo ayudante de ruta, `ObtenerRutaLogosR()`
(`UscImpresionLogotipos.cs:251` y `:846`), que se usa como carpeta base a la que
se le concatena la sucursal para inspeccionar archivos con `Directory.GetFiles`.
**Qué carpeta exacta representa y en qué se diferencia de `ObtenerRutaLogotipo`:
PENDIENTE DE CONFIRMAR.**

### 3.3 Convención de nombre

**`<clave_sucursal>\<clave_logotipo>.<ext>`** — carpeta por sucursal, archivo con
la clave del logotipo. Repetida idéntica en cinco DTOs independientes:

- `Unitam.Core/ImpresionLogotipos/DTO/LogotipoItem.cs:35` — `$"{this.Sucursal}\\{this.IdLogotipo}.jpg"`
- `Unitam.Core/AutorizarLogos/DTO/LogosItem.cs:50`
- `Unitam.Core/Pedidos/DTO/LogotipoGridItem.cs:23`
- `Unitam.Core/SeguimientoLogos/DTO/Logotipos.cs:35` y `:40`
- `Unitam.Core/SeguimientoLogos/DTO/LineasVinilPin.cs:33`

La clave del logotipo no la elige la sucursal: la genera la base al dar de alta
la solicitud y vuelve como parámetro de salida de 15 caracteres
(`Spu_SolLogInsertaNvoLog.cs:30`). **La imagen se sube después, ya con ese nombre**
(`AccionesLogotipos.cs:2056` obtiene la clave; `:2079-2081` sube la imagen con ella).

### 3.4 Cómo llega el archivo a esa carpeta

No se escribe por disco desde el ERP. Se hace `POST multipart/form-data` a un
servicio HTTP interno cuya URL sale de `Core.Configuracion.SRest.ObtieneURl(...)`.
Las claves de endpoint usadas en todo el ERP son exactamente cuatro:
`"Logotipos"`, `"LogotiposRef"`, `"Posiciones"` y `"RefBordPed"`.

Campos del formulario para un logotipo (`AccionesLogotipos.cs:151-163`):

| Campo           | Contenido                                    |
| --------------- | -------------------------------------------- |
| `fileToUpload`  | los bytes, con nombre `<clave_logotipo>.jpg` |
| `Sucursal`      | sucursal que captura                         |
| `sucursalLogo`  | sucursal origen (sólo en recodificación)     |
| `NombreLogo`    | clave del logotipo                           |
| `logosOriginal` | clave del logotipo original recodificado     |

Detalle importante: cuando `sucursalLogo` viene con valor —caso de
recodificación— **el bloque que arma el archivo no se ejecuta**
(`AccionesLogotipos.cs:149`: `if (SucursalLogo=="")`). Se manda la petición sin
archivo y es el servicio el que copia la imagen del logotipo original. La lógica
de esa copia no está en este código: **PENDIENTE DE CONFIRMAR**.

El servicio es tecnología web del lado servidor, no .NET; queda una URL
equivalente comentada en `Unitam.Core/Posiciones/Models/PosicionEditEditor.cs:361`
que lo delata, y que no se transcribe aquí.

### 3.5 Una tercera copia: almacenamiento en la nube, para que el cliente autorice

Cuando el logotipo ya está terminado y se manda a autorizar, el ERP sube una
**copia** a almacenamiento en la nube.
`Unitam.Core/ImpresionLogotipos/Models/SubeImagenEditor.cs:30-52`:

```csharp
Unitam.Azure.AzureFileStorage storage = new Unitam.Azure.AzureFileStorage();
byte[] datos = this.imageToByteArray(Imagen);
string nombreArchivo = NombreArchivo;
string contentType = "image/jpeg";
string url = await storage.Upload(datos, nombreArchivo, contentType);
...
if (ImagenPNG != null)
{
    byte[] datos2 = this.imageToByteArray2(ImagenPNG);
    string nombreArchivo2 = NombreArchivoPNG;
    string contentType2 = "image/png";
    string url2 = await storage.Upload(datos2, nombreArchivo2, contentType2);
}
```

Aquí el nombre cambia: **`<clave_logotipo>.jpeg`** (con `e`) y
`<clave_logotipo>.png`, sin carpeta de sucursal —
`UscImpresionLogotipos.cs:296-297`, `UscLogotipos.cs:620-621`,
`UscAutorizarLogos.cs:837-838`:

```csharp
sube.NombreArchivo = item2.IdLogotipo.Trim() + ".jpeg";
sube.NombreArchivoPNG = item2.IdLogotipo.Trim() + ".png";
```

La URL resultante se registra junto con los datos del logotipo
(`SubeImagenEditor.cs:74`) y el identificador que devuelve ese registro es el
que viaja al cliente por WhatsApp/SMS para autorizar
(`UscImpresionLogotipos.cs:306-322`).

---

## 4. Las imágenes que existen por logotipo

| Archivo                  | Quién lo pone                                | Para qué sirve                                                                                                            | Evidencia                                                   |
| ------------------------ | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `<suc>\<logo>.jpg`       | La sucursal, al levantar la solicitud        | El arte que el cliente trajo. Es la base de todo: medición, selección de hilos, impresión del pedido                      | `AccionesLogotipos.cs:151`; `LogotipoItem.cs:35`            |
| `<suc>\<logo>.png`       | Diseño/bordados, depositándolo en la carpeta | La muestra final, ya digitalizada. El ERP no la genera: sólo comprueba que exista antes de dejar avanzar el estatus       | `UscImpresionLogotipos.cs:255-269`; `LogotipoItem.cs:93`    |
| `<logo>_R.jpg`           | La sucursal, opcionalmente                   | Imagen **de referencia**: contexto que la vendedora adjunta aparte del arte. Va a un endpoint distinto (`"LogotiposRef"`) | `AccionesLogotipos.cs:3373-3378` (carga) y `:3399` (subida) |
| `<logo>.jpeg` en la nube | El ERP, al mandar a autorizar                | Copia para que el cliente vea y autorice desde el teléfono                                                                | `SubeImagenEditor.cs:32-35`                                 |
| `<logo>.png` en la nube  | El ERP, al mandar a autorizar                | Copia de la muestra final, mismo fin                                                                                      | `SubeImagenEditor.cs:47-52`                                 |

**No existe una miniatura**, ni una versión recortada guardada aparte, ni un
archivo de contorno. El contorno del logotipo **no es una imagen**: son puntos.
Viajan como XML en el alta (`Spu_SolLogInsertaNvoLog.cs:38`, parámetro
`xmlContorno`) y se guardan con
`Unitam.DataEntities/SolicitudLogotipos/Spu_pvuPuntContornoImgLogo_Ins.cs`, cuyos
únicos parámetros son `pPartidas` y `pCveLogotipo`.

### Sobre la bandera `ExistePNG` — ojo aquí

Tres DTOs eligen la extensión con esta expresión, y **está escrita al revés de lo
que su nombre sugiere**. `Unitam.Core/AutorizarLogos/DTO/LogosItem.cs:50`:

```csharp
get { return $"{this.Sucursal}\\{this.Logo}" + (!ExistePNG ? ".png" : ".jpg"); }
```

Cuando `ExistePNG` es **falso** se pide el `.png`. Idéntico en
`LogotipoGridItem.cs:23` y `ImpresionPedidos/DTO/Reporte/PedidoImagen.cs:37-44`.
El valor viene tal cual de una columna homónima que devuelve el procedimiento
almacenado (`Unitam.Repositories/AutorizarLogos/AutorizarLogosRepository.cs:73`
y `:118`). **Qué significa realmente esa columna —y si el nombre miente o la
condición está invertida— es PENDIENTE DE CONFIRMAR**: hay que mirar la
definición del procedimiento, que no está en este código. No se debe replicar la
expresión sin resolver esto antes.

---

## 5. Conversiones que hace el ERP sobre la imagen

Son cuatro, y ninguna es la que uno esperaría.

### 5.1 No recomprime al subir

En el flujo de solicitud **nunca** se llama a `Save(..., ImageFormat.Jpeg)`. Lo
que se hace es delegar en `ImageConverter` — `AccionesLogotipos.cs:143-151`:

```csharp
ImageConverter converter = new ImageConverter();
byte[] b = (byte[])converter.ConvertTo(pictureEdit1.EditValue, typeof(byte[]));

System.IO.MemoryStream ms = new System.IO.MemoryStream();
ms.Write(b, 0, b.Length);
ms.Position = 0;
StreamContent file = new StreamContent(ms);

content.Add(file, "fileToUpload", NombreImagen + ".jpg");
```

Mismo patrón en `AccionesLogotipos.cs:216-224` (recodificación),
`AccionesLogotipos.cs:3392-3399` (imagen de referencia) y
`Unitam.Core/Posiciones/Models/PosicionEditEditor.cs:350-358` (imágenes de
posición). No hay parámetro de calidad, no hay `EncoderParameters`, no hay
control del formato de salida: **el formato de los bytes que salen depende de qué
tenga dentro el editor en ese momento, no de la extensión `.jpg` que se le pone
al nombre.**

Y el editor está configurado en modo de almacenamiento por arreglo de bytes —
`AccionesLogotipos.Designer.cs:601`:

```csharp
this.pictureEdit1.Properties.PictureStoreMode = DevExpress.XtraEditors.Controls.PictureStoreMode.ByteArray;
```

Además, el código asigna imágenes al control por dos vías distintas según cómo
entró el arte: `EditValue` al abrir archivo (`AccionesLogotipos.cs:668`, `:676`,
`:684`) pero `Image` al pegar o arrastrar (`:710`, `:716`, `:722`, `:749`, `:755`,
`:761`). La subida siempre lee `EditValue`. **Qué bytes exactos terminan en la
carpeta en cada uno de esos caminos es PENDIENTE DE CONFIRMAR** y hay que medirlo
con archivos reales, no razonarlo.

### 5.2 Sí recomprime al subir a la nube

Aquí y sólo aquí el formato se fija explícitamente —
`SubeImagenEditor.cs:56-68`:

```csharp
public byte[] imageToByteArray(System.Drawing.Image imageIn)
{
    MemoryStream ms = new MemoryStream();
    imageIn.Save(ms, System.Drawing.Imaging.ImageFormat.Jpeg);
    return ms.ToArray();
}

public byte[] imageToByteArray2(System.Drawing.Image imageIn)
{
    MemoryStream ms = new MemoryStream();
    imageIn.Save(ms, System.Drawing.Imaging.ImageFormat.Png);
    return ms.ToArray();
}
```

Sin parámetro de calidad: calidad por defecto del codificador.

### 5.3 Reescala el arte a 350 px al abrir el Manual de Medidas — y lo guarda así

Esta es la conversión que más importa y la más fácil de pasar por alto.
`Unitam.UI/SolicitudLogotipos/UscManualMedidas.cs:202-203`:

```csharp
this.bo.rec.Size = this.bo.NuevoTamanoImg(350,this.EditorSol.imagen.Size);
this.EditorSol.imagen = this.bo.ChangeImageSize(this.EditorSol.imagen, this.bo.rec.Size);
```

`NuevoTamanoImg` conserva proporción llevando el lado mayor al valor pedido —
`ManualMedidasEditor.cs:1901-1906`:

```csharp
float percent = (new List<float> { (float)w / (float)sizeImagen.Width, (float)w / (float)sizeImagen.Height }).Min();
Size resultSize = new Size((int)Math.Floor(sizeImagen.Width * percent), (int)Math.Floor(sizeImagen.Height * percent));
```

Y el resultado **vuelve al control desde el que se sube** —
`AccionesLogotipos.cs:3214` y `:3220`:

```csharp
this.boLo.imagen = pictureEdit1.Image;
...
this.OpenDialog(usc);
this.pictureEdit1.Image = this.boLo.imagen;
```

Conclusión: si la vendedora entra al Manual de Medidas —y en el alta normal
entra—, **el archivo que acaba en la carpeta no es el que ella eligió, sino un
reescalado de ~350 px de lado mayor, redibujado con interpolación bicúbica de
alta calidad** (`ManualMedidasEditor.cs:2555-2566`). Subir un arte de 4000 px no
sirve de nada: se pierde antes de salir del ERP.

### 5.4 Recorta al contenido marcado

Al cerrar el polígono de contorno, el ERP recorta la imagen a la caja que
encierran los puntos — `ManualMedidasEditor.cs:2495-2522` (`Crop`) y `:2525-2553`
(`CropPedido`), invocados desde `UscCalculaMedidas.cs:434-435`:

```csharp
this.imagen = this.bo.ChangeImageSize(this.imagen, this.bo.rec.Size);
this.imagen = this.bo.Crop(this.imagen);
```

El recorte es geométrico sobre los puntos marcados a mano, **no una detección
automática de contenido**. Ese recorte también se propaga de vuelta al control y
por tanto al archivo.

### 5.5 Lo que el ERP _no_ hace

- **No fija ni lee DPI** en el flujo de logotipo. La equivalencia cm↔px sale de
  constantes por tamaño de aro (`ManualMedidasEditor.cs:1350-1357`: 50, 35, 32,
  32 y 17 px/cm) y del lienzo de 400 px para impresos
  (`ManualMedidasEditor.cs:2883`). La resolución del archivo es irrelevante para
  la medida; lo que manda es cuántos píxeles ocupa el arte en el lienzo.
- **No aplana transparencia** (§1.5).
- **No gira, no normaliza orientación EXIF, no limpia metadatos.** No aparece
  `RotateFlip` ni lectura de `PropertyItems` en ninguna parte del flujo.
- **No genera la muestra PNG.** La pone el área de diseño (§4).

---

## 6. Metadata que acompaña a la imagen

### 6.1 En el `POST` de subida

Sólo lo listado en §3.4: sucursal, sucursal de origen, clave del logotipo y clave
del logotipo original. Nada más viaja con el archivo.

### 6.2 En la base, al dar de alta la solicitud

`Unitam.DataEntities/SolicitudLogotipos/Spu_SolLogInsertaNvoLog.cs:14-38`:

`descripcion`, `cve_cte`, `cve_sucursal`, `tipologo`, `tamano`, `agente`,
`ancho`, `alto`, `cve_tipotela`, `art`, `num_hilos`, `qgenera`, `Observacion`,
`cvetamano`, **`tieneImagen`** (int), `tipo`, `cve_logotipo` (salida, 15 car.),
`celular`, `correo`, `opcionTamano`, `duplica`, `colorRibete`, `idTipoVinil`,
`xmlPosiciones`, `xmlContorno`.

La relación entre esos datos y el archivo la fija **el nombre del archivo**, nada
más: no hay columna con la ruta, ni con el tamaño, ni con el hash. Sólo la
bandera `tieneImagen`, que se arma en `AccionesLogotipos.cs:2043-2047` con un
`pictureEdit1.Image != null`.

### 6.3 Fecha de la imagen

Hay un campo `FechaImagen` (`LogotipoItem.cs:26`) que se actualiza aparte con
`Spu_SolActualizaFechaImagenLog`, llamado desde `AccionesLogotipos.cs:2316`.
Se compara contra la **fecha de última escritura del archivo en disco** para
decidir si la muestra final ya se subió — `UscImpresionLogotipos.cs:259-275`:

```csharp
System.IO.FileInfo fi = new System.IO.FileInfo(arch);
FechaCreacion = fi.LastWriteTime;
...
if (item.FechaSol >= FechaCreacion)
{
    ShowMessage("No se ha actualizado la imagen final");
}
```

Es decir: **el sistema de archivos es parte del modelo de datos**. La marca de
tiempo del archivo es la que decide si el logotipo puede avanzar de estatus.
Mismo mecanismo en `UscLogotipos.cs:566-581`.

### 6.4 En la copia de la nube

`SubeImagenEditor.cs:74`: sucursal, id de logotipo, clave de cliente, nombre
de cliente, alto, ancho y la URL resultante. Devuelve un identificador que se usa
como token del enlace de autorización del cliente
(`UscImpresionLogotipos.cs:306-322`).

---

## 7. Qué tenemos ya del lado nuestro

`src/lib/estudio-logo.ts` (558 líneas) hace en el navegador cosas que el ERP no
hace, y una que sí choca:

- Limita el lado mayor a **1024 px** (`MAX_LADO`, línea 41) al componer.
- Devuelve siempre **PNG**: `salida.c.toDataURL("image/png")`, línea 232.
- Sabe detectar el color de fondo por las cuatro esquinas y quitarlo
  (`colorDeEsquinas`, línea 62) — produce transparencia.
- Recorta al contenido, ajusta contraste/brillo/saturación, monocromo, espejo,
  giro (`Ajustes`, línea 15).
- Audita el arte y lo calibra contra una medida destino en cm (`auditar`,
  línea 260; `calibrar`, línea 505).

**El choque es doble y hay que resolverlo antes de conectar nada:**

1. Nuestro estudio entrega PNG con transparencia; el ERP exige JPEG opaco.
   La conversión final tiene que aplanar contra un fondo —blanco, casi seguro,
   pero eso es **PENDIENTE DE CONFIRMAR** con bordados— y recodificar a JPEG.
2. Nuestro lado mayor de 1024 px es casi tres veces el de 350 px al que el ERP
   reescala en cuanto se abre el Manual de Medidas. Mandar 1024 no aporta nada y
   puede engañar a quien revise; conviene decidir a conciencia qué tamaño se
   entrega.

---

## 8. PENDIENTE DE CONFIRMAR — lista explícita

1. **El cuerpo de `ImagenesPVConfiguration`.** El ensamblado no está en el código
   fuente disponible. Sin él no sabemos la ruta base real, ni si `ObtenerRutaLogotipo`
   y `ObtenerRutaLogosR` apuntan a la misma raíz. Hay que pedir el proyecto
   `Configuracion` o su archivo de configuración.
2. **Qué bytes salen realmente de `ImageConverter.ConvertTo`** en cada camino de
   entrada (abrir archivo / pegar / arrastrar / después del Manual de Medidas).
   El nombre dice `.jpg`; el contenido depende del pipeline del control. Se mide
   con archivos reales, no se deduce.
3. **Qué valida el servicio receptor.** Los endpoints `"Logotipos"` y
   `"LogotiposRef"` son código de servidor que no está aquí. Tope de bytes,
   validación de tipo MIME, renombrado, comportamiento al sobrescribir: todo
   desconocido. **Es el punto más crítico**, porque es el que de verdad acepta o
   rechaza lo que mandemos.
4. **Qué hace el servicio en la recodificación**, cuando recibe la petición sin
   archivo y con `sucursalLogo` y `logosOriginal` (§3.4).
5. **El significado real de la columna `ExistePNG`** y si la condición invertida
   de `LogosItem.cs:50` es un bug vivo o una convención (§4).
6. **DPI y resolución.** El ERP no los toca. Pero el bordado sí puede tener un
   requisito propio que nunca llegó al código — hay que preguntárselo a bordados,
   no inferirlo.
7. **Color de fondo esperado.** Que el JPEG sea opaco no dice contra qué color se
   aplana. La selección de hilos lee píxeles directamente
   (`AccionesLogotipos.cs:3595-3597`: `bmp.GetPixel(p.X, p.Y)` → color de hilo más
   cercano), así que el fondo influye en el resultado. Confirmar con bordados.
8. **Qué carpeta recibe el `_R.jpg`** de referencia y si se limpia alguna vez.
9. **Qué pasa si se sube un JPEG enorme.** No hay tope declarado en el cliente.
   Si el servicio tampoco lo tiene, es un agujero; si lo tiene, no sabemos cuál.
10. **Espacio de color y perfil ICC.** El ERP no los menciona. Si bordados espera
    sRGB, no está escrito en ningún lado del código.


---

## Resuelto el 2026-10-19 · la URL real de `ObtenerRutaLogotipo`

Del `framework.config` de una PC con el NT (sección «ImagenesPV», dato de Diego):

| Clave | Valor | Para qué |
| --- | --- | --- |
| `logotipos` | `http://172.16.0.17/POS/logos/` | «Url para obtener los logotipos»: el NT le pega `<cve_sucursal>\<cve_logo>.jpg` |
| `logosruta` | `\\172.16.0.15\pos\logos` | la misma carpeta por red («Logos directos del serverapps») |
| `RestPHP/Logotipos` | `http://172.16.0.17/ServiciosPHP/SolicitudLogotipos.php` | subir (el NT de escritorio); la plataforma usa `SolicitudLogotiposweb.php` |

Probado (GET, 200 image/jpeg): `PRUEBAS/PB416.jpg`, `PRUEBAS/PB417.jpg`, `NORTE/LN22946.jpg`,
`EJERCITO/LE100.jpg`, `BTIJUANA2/KL3513.jpg`. Lo que sube la plataforma por
`SolicitudLogotiposweb.php` cae ahí mismo. El blob de Azure NO tiene estas imágenes (sólo ~5 000 PNG
de NORTE). La plataforma las lee por el bridge: `GET /erp/logotipos/:clave/imagen`
(`bridge/logotipos-lectura.ts`); la sucursal sale de `pvcatlogotipos.cve_sucursal`. Esto cierra el
pendiente de §«Qué carpeta exacta representa» para `ObtenerRutaLogotipo`.

**Seguridad:** ese `framework.config` lleva contraseñas en texto plano (`sa` del ERP, Azure, correo,
WhatsApp, SMS, Estafeta). No se copian al repo; Sistemas debería rotarlas.
