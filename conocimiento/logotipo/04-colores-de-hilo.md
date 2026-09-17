# Colores de hilo del logotipo — cómo funciona en el ERP actual

Investigación técnica sobre el código del ERP de escritorio (C#/WinForms). Solo lectura.
Cada afirmación lleva `Archivo.cs:línea`. Lo que el código no dijo está en §6.

Archivos relevantes:

- `Unitam.UI/SolicitudLogotipos/AccionesLogotipos.cs` — la pantalla de solicitud de logotipo:
  la tabla de hilos, el botón de detección automática, el clic sobre la imagen, el combo manual.
- `Unitam.UI/SolicitudLogotipos/AccionesLogotipos.Designer.cs` — los controles de detección.
- `Unitam.Core/SolicitudLogotipos/DTO/Hilos.cs` — la estructura de un color de hilo.
- `Unitam.Core/SolicitudLogotipos/Models/LogosModel.cs` — catálogo, tabla del logotipo, reglas de cantidad.
- `Unitam.Repositories/ColoresHilos/CatColorRepository.cs` — el catálogo `pvcatcolor`.
- `Unitam.UI/ColoresHilos/UscHilosEdit.cs` — el alta/edición de un color de hilo (aquí se escribe el `rgb`).
- `Unitam.Core/Pedidos/Models/EditorPedido.cs` — la alerta de hilo del mismo tono que la prenda.
- `Unitam.Repositories/Pedidos/HilosRepository.cs` y `Unitam.UI/CatProductoHilos/` — la tabla producto↔hilo.

---

## 1. ¿Existe el algoritmo de sugerencia? **Sí, y son dos, no uno**

El ERP no adivina el color a ojo ni lo pide al usuario en blanco: **lee los píxeles de la imagen
del logotipo y devuelve claves del catálogo de hilos.** Hay dos entradas distintas al mismo motor.

### 1.1 Sugerencia masiva — el botón "Detectar colores"

`AccionesLogotipos.cs:3480-3500`:

```csharp
if (this.uitxNoHilos.GetValueAsInteger() > 0 && this.pictureEdit1.Image != null)
{
    Bitmap bmp = (Bitmap)this.pictureEdit1.Image;
    hilos.Clear();
    hilos = Unitam.Utils.ColorDetector.ImageColorDetector.GetColorPalette(bmp, uitxNoHilos.GetValueAsInteger());
    this.boLo.tablaHilos.Clear();
    foreach (Unitam.Utils.ColorDetector.Models.ColorHilo hilo in hilos)
    {
        Core.SolicitudLogotipos.DTO.Hilos h = new Core.SolicitudLogotipos.DTO.Hilos();
        h.Clave = hilo.ClaveColor;
        h.Color = hilo.Nombre;
        h.RGB   = hilo.RGB;
        this.boLo.tablaHilos.Add(h);
        reenumeraHilos();
        ...
    }
}
```

- **Contrato:** `GetColorPalette(Bitmap imagen, int numeroDeHilos)` → `List<ColorHilo>`.
  Entra el mapa de bits del logotipo y **cuántos hilos se quieren**; salen ya resueltos como colores
  del catálogo, con `ClaveColor`, `Nombre` y `RGB` (`AccionesLogotipos.cs:3484`, `:3490-3492`).
- El campo declarado es `private List<Unitam.Utils.ColorDetector.Models.ColorHilo> hilos;`
  (`AccionesLogotipos.cs:44`), inicializado en `:344`.
- El control es un botón con icono de varita mágica, texto **"Detectar colores"** y tooltip
  **"AutoAcompletar Hilos"** (`AccionesLogotipos.Designer.cs:869`, `:876-877`).
- El número de hilos es un spin con **default 5** (`Designer.cs:1011-1015`, y se reimpone en
  `AccionesLogotipos.cs:1254`), **mínimo 1, máximo 12** (`Designer.cs:1029-1038`), tooltip
  "Número de Hilos" (`Designer.cs:1041`).
- Botón y spin se habilitan **solo si hay imagen cargada**:
  `this.sbtnHilos.Enabled = this.pictureEdit1.Image != null;` (`AccionesLogotipos.cs:1256-1257`).

### 1.2 Corrección puntual — el clic sobre la imagen

Esto es exactamente lo que hace la vendedora cuando el ERP se equivocó (naranja → rojo):
pica el color correcto sobre el arte. `AccionesLogotipos.cs:3591-3614`:

```csharp
Bitmap bmp = new Bitmap(pictureEdit1.Image);
Point p = GetCoordStretchedImage(e.X, e.Y);
Color c = bmp.GetPixel(p.X, p.Y);

Utils.ColorDetector.Models.ColorHilo hilo = Utils.ColorDetector.Models.ColorHilo.FindClosestColorByRGB(c.R, c.G, c.B);

if (!this.boLo.tablaHilos.Any(x => x.Clave == hilo.ClaveColor) && this.ValidaHilos(2))
{ ... }
```

- **Contrato:** `ColorHilo.FindClosestColorByRGB(byte r, byte g, byte b)` → `ColorHilo`
  (`AccionesLogotipos.cs:3599`). **Un RGB arbitrario entra, un hilo del catálogo sale.**
  Es el mapeo "color arbitrario → hilo más cercano" que buscábamos (pregunta 4): **existe y está
  implementado**, con esa firma exacta.
- La coordenada del ratón se convierte a coordenada de imagen real porque el `PictureEdit` está en
  modo `Stretch`: `GetCoordStretchedImage` escala por `ancho_imagen / ancho_control`
  (`AccionesLogotipos.cs:3617-3623`, modo `Stretch` en `Designer.cs:603`).

### 1.3 El límite duro de esta investigación

**La implementación de `ImageColorDetector` y de `FindClosestColorByRGB` no está en el código
disponible.** Viven en el ensamblado `Unitam.Utils`, que no forma parte de esta copia de trabajo:
solo están descargados `Unitam.Core`, `Unitam.DataEntities`, `Unitam.Repositories` y `Unitam.UI`.
Que `Unitam.Utils` es un proyecto hermano se comprueba porque de ahí sale también la mensajería:
`using Unitam.Utils.Messaging.WhatsApp;` (`Unitam.UI/AutorizarLogos/UscAutorizarLogos.cs:18-19`).
Una búsqueda de `FindClosestColorByRGB` sobre todo el árbol (incluida la caché intacta de la copia
de trabajo) solo devuelve `AccionesLogotipos.cs`, que es quien lo llama.

Consecuencia directa para nosotros: **sabemos que el algoritmo existe y conocemos su contrato de
entrada y salida, pero no su criterio de cercanía.** No sabemos si es distancia euclidiana en RGB,
en HSL, en Lab, ponderada, ni cómo cuantiza la paleta (mediana, k-medias, histograma). **No lo
inventamos.** Está en §6 como el primer pendiente.

### 1.4 De dónde saca el color (pregunta 2)

De los **píxeles de la imagen del logotipo**, y de nada más:

- `GetColorPalette` recibe el `Bitmap` completo (`:3484`).
- `FindClosestColorByRGB` recibe el RGB de un píxel concreto (`:3597-3599`).

**No** hay histórico del cliente, **no** hay color de la prenda, **no** hay tabla de correspondencia
previa alimentando la sugerencia. El color de la prenda entra después y solo para _alertar_, nunca
para sugerir (§4). La tela de muestra (`popUpTelaMuestra`) se exige antes de tocar los hilos
(`:3457-3469`) pero **no se le pasa al detector**: solo condiciona cuántos colores se permiten (§3.5).

---

## 2. El modelo de datos del color de hilo

### 2.1 La tabla `pvcatcolor`

Confirmado: cuatro campos, `cve_color`, `color`, `rgb`, `activo`
(`Unitam.Repositories/ColoresHilos/CatColorRepository.cs:36-39`). El mismo cuarteto se vuelve a leer
al cargar el catálogo de la pantalla de logotipos
(`Unitam.Repositories/SolicitudLogotipos/LogosRepository.cs:135-138`).

Procedimientos almacenados del módulo:

| Operación            | Procedimiento                                        | Evidencia                                                                                                 |
| -------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Listar               | `Spu_SolLogObtieneColoresHilo` (parámetro `cadterm`) | `CatColorRepository.cs:29-30`, `Unitam.DataEntities/SolicitudLogotipos/Spu_SolLogObtieneColoresHilo.cs:9` |
| Alta                 | `Usp_pvcatcolor_Ins`                                 | `CatColorRepository.cs:20-24`                                                                             |
| Cambio               | `Usp_pvcatcolor_Upd`                                 | `CatColorRepository.cs:46-50`                                                                             |
| Activar / desactivar | `Usp_pvcatcolor_ActivaODesactiva`                    | `CatColorRepository.cs:12-15`                                                                             |

No hay borrado: un hilo se da de baja con `activo`, y el combo de selección filtra
`.Where(x => x.Activo)` (`AccionesLogotipos.cs:851-853`).

### 2.2 El DTO

`Unitam.Core/SolicitudLogotipos/DTO/Hilos.cs:11-19`:

```csharp
public int numero { get; set; }
public string Clave  { get; set; }   // cve_color
public string Color  { get; set; }   // nombre
public string Pinta  { get; set; }   // columna de muestra en la rejilla, sin dato propio
public string RGB    { get; set; }   // el color real del hilo
public bool Activo   { get; set; }
public byte R => ... ; public byte G => ... ; public byte B => ... ;
```

- **`Clave` es texto, no número.** Hay claves con cero a la izquierda y claves alfanuméricas:
  `"01"` es el blanco (`AccionesLogotipos.cs:3548`, `LogosModel.cs:274`) y `"B4"` / `"B5"` son las
  tintas NON WOVEN de impresión (`AccionesLogotipos.cs:1460`, `:3573`). **Guardarla como entero
  rompe el catálogo.**
- `Pinta` no trae dato: es la columna que la rejilla pinta con el color del hilo
  (`AccionesLogotipos.cs:3510-3513`).

### 2.3 El formato exacto del campo `rgb`

**Es una cadena con la sintaxis CSS `rgb(R, G, B)`, decimal, tres canales de 0 a 255, con espacio
después de cada coma. No es hexadecimal.**

Escritura (`Unitam.UI/ColoresHilos/UscHilosEdit.cs:31` y `:42`):

```csharp
this.Item.RGB = string.Format("rgb({0}, {1}, {2})", this.uiRGB.Color.R, this.uiRGB.Color.G, this.uiRGB.Color.B);
```

Lectura (`Unitam.Core/SolicitudLogotipos/DTO/Hilos.cs:17-19`):

```csharp
public byte R => !string.IsNullOrEmpty(RGB)
    ? byte.Parse(RGB?.ToLower()?.Replace("rgb(", "")?.Replace(")", "").Split(',')?[0])
    : (byte)0;
```

Lo que eso implica, literal:

- Se pasa a minúsculas antes de recortar, así que `RGB(...)` también se lee.
- Se parte por coma y se convierte con `byte.Parse`, que tolera los espacios sobrantes.
- **No hay tolerancia a otro formato:** un `#FF0000`, un `rgb()` con tres cifras en un solo campo o
  un canal fuera de 0-255 **lanzan excepción al leer la propiedad**, no devuelven un color por
  defecto. La cadena vacía o nula sí devuelve 0.
- El valor se usa tal cual para pintar: `Color.FromArgb(hilo.R, hilo.G, hilo.B)`
  (`AccionesLogotipos.cs:3512`, `:3633-3634`, `:3734-3735`; `UscHilos.cs:92`).

El hilo, además, guarda **su RGB real**: no hay que aproximar el color al dibujarlo.

---

## 3. Cómo se llenan los hilos de un logotipo — flujo real

### 3.1 Antes de nada: el catálogo

`LogosModel.cs:148` carga `ListaHilos` junto con tipos, tamaños y medidas. El combo de selección
se alimenta de ahí, **filtrado por activo y ordenado por nombre**
(`AccionesLogotipos.cs:851-853`). El mismo catálogo alimenta el color de ribete
(`AccionesLogotipos.cs:870-872`).

### 3.2 Vía A — automática, "Detectar colores"

1. Exige tipo de logotipo elegido y, salvo tipo 6, una clave de tela de muestra de al menos 13
   caracteres (`AccionesLogotipos.cs:3451-3477`).
2. Exige imagen cargada y número de hilos > 0 (`:3480`).
3. **Borra la tabla de hilos completa** — `this.boLo.tablaHilos.Clear();` (`:3485`).
4. Agrega los N colores que devolvió el detector y reenumera (`:3488-3496`).

**Hallazgo incómodo:** esta vía **no pasa por `ValidaHilos` ni por el rechazo de duplicados**. No
valida NON WOVEN, ni el tope de 5/6 colores de impresión, ni si el hilo ya estaba. Lo único que la
contiene es el tope de 12 del propio spin (`Designer.cs:1029-1033`). Y como borra antes de llenar,
**un clic en "Detectar colores" tira lo que la vendedora ya había capturado a mano.**

### 3.3 Vía B — corrección por clic sobre el arte

Es la vía del caso documentado (naranja 1254 → rojo 1018). `AccionesLogotipos.cs:3591-3614`:
clic izquierdo → coordenada escalada → `GetPixel` → `FindClosestColorByRGB` → y **solo entonces**
se valida: no duplicado (`:3601`, `Any(x => x.Clave == hilo.ClaveColor)`) y `ValidaHilos(2)`.

`ValidaHilos(2)` baja el tope en uno (`aux_max_hilos = MAX_HILOS - 1`, `:3521-3525`), es decir
exige que quede lugar para el que se va a agregar.

### 3.4 Vía C — manual, desde el combo

`AccionesLogotipos.cs:1421-1516`. Busca la clave en el catálogo (`:1430-1437`), arma el DTO
(`:1439-1443`) y valida:

- **Tope:** `if (boLo.tablaHilos.Count() <= MAX_HILOS - 1)` (`:1445`), con `MAX_HILOS = 12` (`:46`).
  Al treceavo: _"Solamente puedes elegir hasta 12 colores de hilos distintos"_ (`:1511`).
- **Duplicado:** _"Ya fue seleccionado el color de hilo &lt;nombre&gt;"_ (`:1447-1452`).
- **Reglas de impresión** si el tipo de logotipo es 3 (§3.5).
- Agrega, reenumera, marca la bandera de cambios (`:1504-1507`).

### 3.5 Las reglas de cantidad que dependen de la tela (solo tipo de logotipo 3, impresión)

- **NON WOVEN no se mezcla.** Si ya hay `B4`/`B5` no se admite otro color, y si hay otro color no se
  admite `B4`/`B5`: _"No puede combinar tintas NON WOVEN con otros colores."_
  (`:1456-1478`, y de nuevo en `ValidaHilos` `:3534-3539`).
- **El máximo baja a 5 o a 6 según la tela:** `int cantidad = (descArt.IndexOf("DRY") > 0) ? 5 : 6;`
  (`:1486` y `:3546`). Una tela cuya descripción contenga "DRY" admite un color menos.
- **Y ese máximo depende de si va el blanco:** con la clave `"01"` presente caben `cantidad`;
  sin blanco, `cantidad - 1` (`LogosModel.CantColoresImp`, `LogosModel.cs:270-295`; el mensaje en
  `:1489-1490`; la variante `CantColoresTipoTela` en `LogosModel.cs:298-319`).
- Sin tipo 3, si se colaron tintas NON WOVEN: _"No puede seleccionar tintas NON WOVEN ya que no es
  impresión"_ (`:3573-3579`).

### 3.6 Al guardar

Debe haber al menos un hilo, salvo tipos 8 y 3: _"Debe elegir por lo menos un color de hilo"_
(`:1749-1753`).

### 3.7 Persistencia

Se guardan **clave y número, no el RGB** — el RGB se vuelve a leer del catálogo:

```csharp
XElement Hilo = new XElement("Hilo");
Hilo.Add(new XAttribute("ClaveHilo", item.Clave), new XAttribute("NumeroHilo", item.numero.ToString()));
```

(`Unitam.Repositories/SolicitudLogotipos/LogosRepository.cs:35-48`, hacia `Spu_SolLogInsertaHilos`).
Hay una segunda serialización con nombres de atributo distintos, `Numero` y `Cve_Hilo`, para la
actualización de logotipos nuevos no impresos (`LogosModel.cs:252-260`).

Al reabrir un logotipo se releen `num`, `cve_color`, `color` y `rgb`
(`LogosRepository.cs:222-231`).

### 3.8 Orden y prioridad entre colores (pregunta 6)

**No hay semántica de fondo, contorno ni relleno.** Lo único que existe es un consecutivo de
captura. `reenumeraHilos` (`AccionesLogotipos.cs:1518-1528`):

```csharp
int cont = 1;
foreach (var d in boLo.tablaHilos) { d.numero = cont; cont++; }
```

Recorre la lista en su orden actual y numera 1..n. Se llama después de cada alta, por las tres vías
(`:1505`, `:3495`, `:3609`). Es decir: **el número del hilo es el orden en que se capturó**, y una
baja intermedia renumera a todos. Ese `numero` es el que viaja a producción (`:43`).

La única distinción de papel que sí existe es **el ribete (contorno)**, y es un campo aparte del
logotipo, no una fila de la tabla de hilos: un solo color elegido del mismo catálogo
(`lookUpColoresRibete`, `AccionesLogotipos.cs:868-884`), que se llama `colorRibete` en todos los
procedimientos de alta y modificación (`Spu_SolLogInsertaNvoLog.cs:35`,
`Spu_SolLogModificaLogotipo.cs:28`, `Spu_SolLogGeneraRecodificacion.cs:24`) y `ColorRibete` en
`Unitam.Core/SolicitudLogotipos/DTO/InfLogotipo.cs:32`.

---

## 4. La validación del hilo del mismo tono que la prenda — **existe, y no es aritmética de color**

Existe, y es un hallazgo importante porque **no compara colores: compara claves contra una lista
capturada a mano, producto por producto.**

### 4.1 De dónde sale la lista

`Spu_CatalogoProdHilos` devuelve filas `SKU`, `Hilo`, `color`, `Numero`
(`Unitam.Repositories/Pedidos/HilosRepository.cs:14-30`, DTO en
`Unitam.Core/Pedidos/DTO/Hilos.cs:11-14`). El editor de pedido la carga entera al abrir
(`Unitam.Core/Pedidos/Models/EditorPedido.cs:672`, campo en `:60`).

Esa lista se mantiene **a mano**, desde el "Catálogo de Producto - Hilos"
(`Unitam.UI/CatProductoHilos/UscCatProdHilos.cs:29`), con dos rejillas —agregados y disponibles—
por artículo (`UscCatProdHEdit.cs:56-57`) y guardado como XML de claves
(`Unitam.Repositories/CatProductoHilos/CatProdHilosRepository.cs:25-37`).

### 4.2 Cómo se evalúa

`EditorPedido.ColorHilo(int POS, string SKU, ...)` (`EditorPedido.cs:2768-2810`): para cada hilo
conflictivo del SKU, si alguna personalización del renglón usa esa clave (`:2785`) o algún bordado
lleva ese color en nombre o departamento (`:2794-2796`), enciende `AlertaColor = true` (`:2790`,
`:2800`). Es **igualdad exacta de cadena**, `c.Clave == hx.Color`.

Dos hermanas con la misma mecánica: `ColorLogo` para el logotipo del renglón (`:2812-2841`) y
`ColorND` por columna de texto 1/2/3 (`:2843-2875`). La bandera vive en `:2877`.

### 4.3 Cómo se ve y cómo frena

- **En la rejilla:** un punto rojo en la celda del SKU
  (`Unitam.UI/Pedidos/UscGridPedidos.cs:389-392`, `UscGridPedidosAdv.cs:712`) y en la de
  personalización (`UscPersonalizacion.cs:572-575`).
- **Al confirmar el pedido:** se limpia la bandera y se repinta (`UscPedidosEdit.cs:1198-1199`);
  si quedó encendida, pregunta (`:1214-1222`):

  > _"En tu pedido tienes logotipos con alerta de color de hilo similar al de la prenda.
  > ¿Estás de acuerdo en que se borde ese color de hilo en la prenda?"_

  Un **No** pone `bAlerta = false` y **el pedido no se guarda** (`:1218-1221`, `:1231`).
  No es un aviso decorativo: es una compuerta con consentimiento explícito de quien levanta.

---

## 5. Qué podemos automatizar, y con qué nivel

### Nivel 1 — reutilizar el dato y la regla tal cual (sin riesgo, sin aproximar nada)

Todo esto está confirmado en código y se transcribe, no se inventa:

- **El catálogo con su RGB real.** Cuatro campos, clave de texto, `rgb(R, G, B)` decimal. Ya está
  el esquema en `datos-reales/negocio/colores-hilo.json`; **faltan las filas, no la forma.**
- **El tope de 12 y el rechazo de duplicados** — ya implementados en `src/lib/limites-logo.ts`.
- **Las reglas de cantidad de impresión**: NON WOVEN sin mezclar, 5 con tela "DRY" / 6 si no,
  y el corrimiento de uno según esté o no el blanco `"01"`. Hoy **no** están en la plataforma.
- **El número de hilo como orden de captura** con renumeración al borrar, y el **ribete como campo
  aparte**, no como una fila más.
- **La alerta de hilo contra prenda**, que es una tabla SKU→claves de hilo más igualdad exacta, y la
  pregunta bloqueante al confirmar. Es puro dato y una comparación de cadenas: se replica idéntica
  en cuanto tengamos las filas de esa tabla.

### Nivel 2 — extraer paleta del arte y mapearla contra el catálogo (lo que sí hay que construir)

El ERP tiene el detector; nosotros no tenemos su implementación, **y no vamos a fingir que sí**.
Lo que ya tenemos en la plataforma es la mitad de abajo del problema: `src/lib/estudio-logo.ts`
cuenta tonos cuantizando a 3 bits por canal sobre un lienzo reducido a 400 px
(`src/lib/estudio-logo.ts:262-271`) y avisa cuando pasan de 12 (`:330-338`). Eso **cuenta** tonos,
no **elige** los N dominantes ni los traduce a claves de hilo.

Lo que falta, en orden:

1. **Cuantización real** de la imagen a N colores dominantes, con N elegible (el ERP arranca en 5 y
   topa en 12: `Designer.cs:1011-1015`, `:1029-1038`). Hoy solo hay un conteo de cubos.
2. **Mapeo color→hilo** contra el catálogo real: la contraparte de `FindClosestColorByRGB`.
   **Aquí hay que decidir un espacio de color y ese criterio no está confirmado**; cualquier
   elección nuestra es una decisión nueva, no una réplica. Se documenta como propia.
3. **La corrección por clic sobre el arte** — el gesto de la vendedora, que es el que de verdad
   arregla el error. Es el mismo mapeo del punto 2 aplicado a un píxel.

Precaución de producto, tomada del código: **la vía automática del ERP borra la tabla antes de
llenarla** (`:3485`) y **se salta las validaciones** que sí aplica la vía manual. Eso no se copia.
En la plataforma la sugerencia debe **proponer**, pasar por las mismas reglas y no destruir
capturado.

### Nivel 3 — visión computacional

**No hace falta, y el propio ERP es la prueba.** Su flujo asume que la máquina se equivoca y que la
persona corrige con un clic; por eso la corrección puntual existe desde el primer día
(`:3591-3614`). Lo que hay que automatizar es la propuesta y la comodidad de corregirla, no el
juicio. Reconocimiento de formas, separación semántica de fondo/contorno/relleno o interpretación
del arte **no existen en el ERP** y no son requisito para igualarlo.

---

## 6. PENDIENTE DE CONFIRMAR

1. **El criterio de cercanía de `FindClosestColorByRGB`.** No está en el código disponible: vive en
   el ensamblado `Unitam.Utils`, que no forma parte de esta copia de trabajo. No sabemos el espacio
   de color (RGB, HSL, Lab), ni si pondera canales, ni qué hace con empates. **Sin el fuente de
   `Unitam.Utils`, nuestra sugerencia no será idéntica a la del ERP.** Es el pendiente número uno.
2. **El algoritmo de `ImageColorDetector.GetColorPalette`.** Mismo bloqueo. No sabemos si cuantiza
   por histograma, mediana o agrupamiento, ni si pondera por área, ni si ignora el fondo o el canal
   alfa, ni si devuelve exactamente N colores cuando la imagen tiene menos tonos.
3. **Si `GetColorPalette` puede devolver claves repetidas.** El código que la consume no filtra
   duplicados (`:3486-3494`), a diferencia de las otras dos vías. Si el detector no garantiza
   claves distintas, el ERP guarda el mismo hilo dos veces con números distintos.
4. **Las filas del catálogo `pvcatcolor`.** El esquema está confirmado; los colores no. Los dos
   vistos en vivo —naranja 1254, rojo 1018— sugieren claves numéricas de cuatro cifras, pero el
   catálogo también tiene `"01"` y `"B4"`/`"B5"`: **la clave es texto libre y no se puede suponer su
   forma.** Sigue como hueco declarado en `datos-reales/negocio/colores-hilo.json`.
5. **Las filas de la tabla producto↔hilo** (`Spu_CatalogoProdHilos`). Sin ellas la alerta de tono
   contra la prenda no se puede reproducir, por más que la mecánica esté clara.
6. **Cómo se llena esa tabla en la práctica:** quién decide qué hilos entran en conflicto con qué
   SKU, con qué criterio y cada cuánto se actualiza. El código solo muestra la pantalla de captura
   (`UscCatProdHEdit.cs`), no la política.
7. **El orden de los hilos que devuelve el SP al releer un logotipo** (`LogosRepository.cs:222-231`).
   El `ORDER BY` está dentro del procedimiento, que no tenemos. Si no ordena por `num`, el orden de
   captura no sobrevive al ida y vuelta.
8. **Qué significan exactamente los tipos de logotipo** 3 (impresión), 6 y 8, que activan o desactivan
   reglas distintas de hilos (`:1749`, `:3455`, `:3532`). Se infiere por comportamiento, no está
   documentado en el código.
9. **El criterio del "DRY"** para bajar de 6 a 5 colores: se busca la subcadena en la descripción del
   artículo con `descArt.IndexOf("DRY") > 0` (`:1486`, `:3546`). Nótese `> 0` y no `>= 0`: **una
   descripción que empiece con "DRY" no se detecta.** Hay que confirmar si eso es intencional o un
   error vivo en producción.

---

## Apéndice: mapa rápido de llamadas

```
AccionesLogotipos.sbtnHilos_Click                     (botón "Detectar colores")
  └─ ImageColorDetector.GetColorPalette(bmp, N)       → List<ColorHilo>   [Unitam.Utils, no disponible]
       └─ tablaHilos.Clear() + Add(...)               → reenumeraHilos()

AccionesLogotipos.pictureEdit1_MouseDown              (clic sobre el arte)
  └─ GetCoordStretchedImage                           → coordenada real de la imagen
  └─ Bitmap.GetPixel                                  → Color
  └─ ColorHilo.FindClosestColorByRGB(r,g,b)           → ColorHilo        [Unitam.Utils, no disponible]
       └─ duplicado? + ValidaHilos(2)                 → Add + reenumeraHilos()

AccionesLogotipos (combo lookupColores)               (alta manual)
  └─ tope 12 / duplicado / NON WOVEN / 5-6 por tela   → Add + reenumeraHilos()

Guardar logotipo
  └─ LogosRepository.HilosXML                         → <Hilo ClaveHilo NumeroHilo/>
       └─ Spu_SolLogInsertaHilos

Confirmar pedido
  └─ EditorPedido.ColorHilo / ColorLogo / ColorND     → AlertaColor
       └─ UscPedidosEdit: pregunta bloqueante          → No ⇒ no se guarda
```
