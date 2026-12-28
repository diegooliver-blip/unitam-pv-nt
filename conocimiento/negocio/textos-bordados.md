# Textos bordados — cómo los captura, valida, cobra y guarda el NT

Investigación del 2026-10-16 (orden de Diego: «actualmente ya hay un espacio para eso pero no se
ve tan detallado; quiero desarrollarlo COMPLETAMENTE»). Formato de cadena de origen igual que
`reglas-del-erp.md`: **regla → archivo:línea (checkout `NT-ventas`) o SP/tabla de la base viva →
fragmento literal**.

**Hasta dónde se verificó.**

- Código C#: `C:\Users\SISTEMAS 11\Documents\NT-ventas` (checkout local), leído directo.
- Base viva: SQL Server UNITAM (172.16.0.12), **sólo SELECT**, 2026-10-16: `OBJECT_DEFINITION` de
  los SP citados, `sys.columns` de las tablas, catálogos completos de letras y colores de texto, y
  conteos agregados (sin nombres de personas). Los SP se citan por **fragmento literal**, no por
  número de línea (la definición viva no coincide línea a línea con `BD/Stored Procedures/`).
- **No se verificó:** el plazo de entrega de un texto (ningún SP de texto lo toca), la pantalla del
  Dpto. de Bordados que consume `pvpednombre` (`Usp_ObtieneNombresPedidosDisenio*`, sólo se vio que
  existen), ni el comportamiento real en la máquina (puntada, interlineado entre renglones).

---

## a) El flujo completo en el NT

```
1. Estilos / personalización de la partida  (UscEstilos.cs)
   La vendedora marca en la partida qué TEXTOS cobra: "1", "2", "3", "12", "13", "23", "123".
   → PedidoItemPersonalizacion.Texto; viaja en pLogotipos como un renglón de cobro (LG006A/LG007A).

2. Pestaña «Nombres» (UscNombresDeptos / UscGridNombres)
   Lista de BordadoNombre: hasta 3 textos por consecutivo — Nombre, Departamento, Texto3 —,
   cada uno con su LETRA (pvcatletras) y su COLOR (pvcatcolor). Se puede pegar una lista.

3. Grid de piezas (UscGridPedidosAdv, columna gridColumn20 de uiGridViewNombres)
   A cada PIEZA bordada (PedidoItemTallaBordado) se le asigna un consecutivo de la lista.
   Al asignarlo, valida en vivo:
     a. ¿existe el cobro del texto N en la personalización? (salvo MATRIZ)
     b. caracteres del catálogo de esa letra (local, Usp_ObtieneCatLetrasTam)
     c. Usp_ObtieneCaracteresTextosPrendas  → ancho vs. posición/talla, y sólo-inicial-mayúscula

4. Guardar (UscPedidosEdit → PedidosCRUDRepository → spu_Pedidos_Ins_Upd)
     pNombres          → pvPedNombre   (un renglón por consecutivo: 3 textos + 3 letras + 3 colores)
     pNombresPartidas  → pvPedNomMod   (qué consecutivo lleva cada pieza: cantidad por partida/SKU)
     pLogotipos        → pvPedKitLog   (el COBRO: cve_logotipo = LG006A / LG007A, Texto = "1".."123")
```

| Tabla | Qué guarda | Filas hoy |
| --- | --- | --- |
| `pvcatletras` | tipos de letra (cve_letra, letra, longitud, status, SeparacionEntreLetra) | 35 (22 con `status='S'`) |
| `pvletrasTamanio` | ancho (`TamanioX`) y alto (`TamanioY`) **en mm** de cada carácter por letra | 1 474 (16 letras) |
| `pvcatLetrasDetalle` | caracteres máximos por ancho de posición (lo usa sólo la v2, que NO se llama) | 121 |
| `pvcatcolor` | colores de hilo (cve_color, color con clave IRIS, rgb, activo) | 117 |
| `pvPedNombre` | los textos del pedido | 912 555 |
| `pvPedNomMod` | asignación consecutivo → piezas | — |
| `pvPedKitLog` | el cobro del texto (`cve_logotipo` LG006A/LG007A) | 334 568 LG006A · 55 662 LG007A |

---

## b) Campos y restricciones

### b.1 Estructura: tres textos por consecutivo, cada uno con letra y color

| # | Regla | Origen | Fragmento literal |
| --- | --- | --- | --- |
| T1 | Un «nombre» del NT es un consecutivo con **tres textos**: Nombre, Departamento y Texto3, y **cada uno lleva su propia letra y su propio color**. | `Unitam.Core/Pedidos/DTO/BordadoNombre.cs:11-20` | `public Color Color … public Letra Letra … public Bordado Departamento … public string Nombre … public Color ColorDepartamento … public Letra LetraDepartamento … public string Texto3 … public Color ColorTexto3 … public Letra LetraTexto3` |
| T2 | En la tabla: `nombre`, `depto`, `texto3` son **varchar(50)**; letra y color, varchar(4). | `pvpednombre` (sys.columns, vivo) | `nombre varchar 50 · depto varchar 50 · cve_colorn/cve_letran/cve_colord/cve_letrad varchar 4 · texto3 varchar 50 · cve_colort3/cve_letrat3 varchar 4` |
| T3 | El SP guarda los tres textos con sus 6 claves; el consecutivo se rellena a 4 dígitos y **un consecutivo repetido aborta el pedido**. | SP `spu_Pedidos_Ins_Upd` (vivo) | `T.Item.value('@Texto3', 'varchar(50)'), T.Item.value('@ColorT3', 'varchar(4)'), T.Item.value('@LetraT3', 'varchar(4)') FROM @pNombres.nodes('Nombres/Nombre')` … `'Existen partidas de los Textos que se repite el consecutivo, favor de corregir, '` |
| T4 | Ojo: la versión `spu_Pedidos_Ins` (sin `_Upd`) **no** guarda texto3. El NT usa `Spu_Pedidos_Ins_Upd`. | `Unitam.Repositories/Pedidos/PedidosCRUDRepository.cs:20` y SP `spu_Pedidos_Ins` (vivo) | `new DataEntities.Pedidos.Spu_Pedidos_Ins_Upd()` · en `spu_Pedidos_Ins`: `insert into #Nombres (Numero, Nombre, Departamento, ColorN, LetraN, ColorD, LetraD)` |
| T5 | Sólo se manda un consecutivo si tiene **algún** texto; sin ninguno no se manda `pNombres`. | `EditorPedido.cs:2130-2147` · `PedidosCRUDRepository.cs:74-84` | `if ((n.Nombre != null && n.Nombre.Trim() != "") \|\| (n.Departamento != null …) \|\| (n.Texto3 != null …))` · `if (pedido.Nombres != null && pedido.Nombres.Count > 0)` |
| T6 | Uso real: 910 377 renglones con nombre, 105 941 con departamento, **3 263 con texto3** (1 050 pedidos). Largo máximo visto: nombre 50, depto 50, texto3 34. | `pvpednombre` (conteo vivo) | — |

### b.2 Tipografías válidas (la letra **es** el tamaño)

| # | Regla | Origen | Fragmento literal |
| --- | --- | --- | --- |
| L1 | El combo de letras ofrece sólo `status='S'`. | SP `spu_pvCatLetras_Lkp` (vivo) | `select cve_letra, RTRIM(letra) letra, longitud from pvcatletras where status = 'S' order by cve_letra` |
| L2 | **El alto de la letra no se elige: viene en el nombre del tipo de letra.** No existe un campo de alto en `pvpednombre`. | `pvcatletras` (vivo) | ver tabla L-cat |
| L3 | Sólo 16 letras tienen caracteres en `pvletrasTamanio`; las 6 «PIN» (20-25) están activas pero sin caracteres, así que en prenda el ERP rechazaría todo carácter (b.3 C1). | `pvletrasTamanio` agrupado por CveLetra (vivo) | 16 claves: 14-19, 26-35 |

**L-cat · las 16 letras bordables en prenda** (`pvcatletras` + `pvletrasTamanio`, vivo; «uso» = renglones de
`pvpednombre.cve_letran`):

| cve | letra | longitud (aviso) | separación | sólo inicial mayúscula | uso |
| --- | --- | --- | --- | --- | --- |
| 14 | Normal Chica 7mm | 34 | 1 | no | 519 937 |
| 17 | Normal Grande 8.5mm | 29 | 1 | no | 187 720 |
| 15 | Cursiva Chica 10.5mm | 29 | 0.35 | **sí** | 34 736 |
| 29 | Sager grande 8.5mm | 25 | 1 | no | 18 467 |
| 28 | Sager chica 7mm | 29 | 0.8 | no | 17 445 |
| 35 | Script6 grande 8.5mm | 25 | 0.65 | **sí** | 9 192 |
| 18 | Cursiva Grande 13mm | 25 | 0.43 | **sí** | 9 118 |
| 19 | Especial Grande 13mm | 25 | 0.3 | **sí** | 8 745 |
| 16 | Especial Chica 10mm | 29 | 0.2 | **sí** | 7 854 |
| 31 | Western extra grande 15mm | 10 | 1.5 | no | 6 069 |
| 33 | Sm Cooper grande 8.5mm | 25 | 0.85 | no | 5 023 |
| 34 | Script6 chica 7mm | 29 | 0.2 | **sí** | 4 029 |
| 30 | Sager extra grande 15mm | 10 | 1.5 | no | 3 690 |
| 32 | Sm Cooper chica 7mm | 29 | 0.7 | no | — |
| 26 | Script6 extra grande 22mm | 11 | 0 | **sí** | — |
| 27 | Sm cooper extra grande 22mm | 11 | 2.2 | no | — |

Inactivas (`status='N'`): 01-13 («Normal», «Cursiva», combinaciones «NORMAL / CURSIVA»…), aún
presentes en pedidos viejos (p. ej. `05`: 4 351 renglones).

### b.3 Validaciones al asignar el texto a una pieza

| # | Regla | Origen | Fragmento literal |
| --- | --- | --- | --- |
| V1 | **No se puede capturar el texto N si la partida no tiene el cobro del texto N** (la personalización con `Texto` que contiene "1", "2" o "3"). | `Unitam.UI/Pedidos/UscGridPedidosAdv.cs:803-833` | `if (item2.PedidoItemTalla.PedidoItem.Personalizacion.Where(X => X.Texto != null && X.Texto.Contains("1")).Count() == 0) { e.Valid = false; e.ErrorText = "Primero debes hacer el cobro para el texto 1";` |
| V2 | La sucursal **MATRIZ** se salta todas las validaciones de texto. | `UscGridPedidosAdv.cs:789-792` | `if (this.PedidosEdit.MainForm.IdSucursal == "MATRIZ" ) { return; }` |
| C1 | **Caracteres permitidos = los que existen en `pvletrasTamanio` para esa letra.** Cualquier otro se rechaza listándolo. Se valida ANTES de llamar al SP. | `UscGridPedidosAdv.cs:1027-1063` | `var caracteresPermitidos = this.Editor.CatTextos.Where(x => x.Letra == item.Cveletra).Select(c => c.Caracter); var caracteresNoPermitidos = item.Texto.Where(c => !caracteresPermitidos.Contains(c))` … `"El texto " + item.Texto + " contiene los siguientes caracteres no validos: "` |
| C2 | El catálogo trae A-Z, a-z, Á É Í Ó Ú, Ñ, ü, î, dígitos, espacio y `* $ : , - ( ¡ " + ” ´ % . @ / ! # “ &`. No hay `á é í ó ú ñ` minúsculas en todas las letras: depende de la letra. | `pvletrasTamanio` (DISTINCT vivo) | — |
| W1 | **El ancho del texto = Σ `TamanioX` (mm) de cada carácter en esa letra.** | `UscGridPedidosAdv.cs:1066-1082` | `tamaño += this.Editor.CatTextos.Where(x => x.Caracter == caracter && x.Letra == claveLetra).FirstOrDefault().TamanioX;` |
| W2 | Más un «espacio imaginario» por cada hueco entre letras de una misma palabra: `(largo − 1)` por palabra. | `UscGridPedidosAdv.cs:1084-1097` | `foreach (var t in tokens) { if (t.Length > 1) total += (t.Length - 1); }` |
| W3 | **Regla viva del ancho:** el texto cabe si `(Σ TamanioX + espacios) / 10` (cm) ≤ ancho de la posición en esa talla (`pvuPosicionPrendaDetalle.Ancho`, si no `Diametro`, si ninguno **13 cm**). Cada espacio imaginario vale **1 mm**. `SeparacionEntreLetra` de `pvcatletras` NO se usa. | SP `Usp_ObtieneCaracteresTextosPrendas` (vivo; el que llama el NT, `PosicionBordadoRepository.cs:27`) | `where ((c.tamanio+espaciosImaginario)/10.00)>(SELECT TOP 1 CASE WHEN (f.Ancho IS NULL AND f.Diametro IS NULL) THEN 13 WHEN F.Ancho IS NULL THEN f.Diametro ELSE f.Ancho END FROM UNITAM..pvuTiposPrendaDetalle d left join UNITAM..pvuPosicionPrenda e on e.Lin +e.SubLin+e.ClavePosic=c.posicion and e.Id_Clase=c.clase left join UNITAM..pvuPosicionPrendaDetalle f on … Talla=c.talla where d.sku=c.sku10 and e.Estatus=1 )` |
| W4 | Mensaje del rechazo por ancho. | mismo SP | `'El texto '+ … +'('+ rtrim(c.texto)+') del articulo '+ c.sku10+c.talla+' en la posición '+'('+ c.posicion +') '+rtrim(c.descposc) + ' sobrepasan el número de caracteres permitidos, cualquier aclaración favor de comunicarse con el Dpto de Bordados.'` |
| W5 | La tabla de caracteres máximos (`pvcatLetrasDetalle`) **ya no decide**: su `update` está comentado en la v1 y la v2 que la usa no se llama. | mismo SP · `Usp_ObtieneCaracteresTextosPrendasv2` | `--update c set c.respuesta= CASE WHEN a.CaracteresMax>=c.numCaracteres …` |
| M1 | **Cursivas, especiales y script sólo admiten mayúscula en la inicial de cada palabra** (letras 15, 16, 18, 19, 26, 34, 35 y las viejas 02, 03), vía `dbo.InitCap` (devuelve 2 si hay una mayúscula fuera de inicial). | mismo SP + función `dbo.InitCap` (vivo) | `update A set a.respuesta= (select dbo.InitCap(A.TEXTO)) … where (respuesta=0 OR respuesta IS NULL) and B.status='S' and B.cve_letra in ('15','16','18','19','26','34','35','02','03')` · `'El tipo de letra seleccionado para el texto (' + A.texto + ') solo admite el primer caracter en mayuscula para cada palabra'` |
| M2 | Al SP se le manda si el texto trae alguna minúscula (`minMay`). | `UscGridPedidosAdv.cs:851-858` | `if (item.Nombre.Any(c=> char.IsLower(c))) { t1.Minmay = 1; } else { t1.Minmay = 0; }` |
| M3 | Herramienta de captura: convertir toda la lista a MAYÚSCULAS / minúsculas / Capitalizar / Oración. | `Unitam.UI/Pedidos/UscNombresDeptos.cs:165-190` | `x.Texto = x.Texto.ToUpper(); … x.Texto.Capitalizar(); … x.Texto.TipoOracion();` |
| G1 | Longitud de la letra (`pvcatletras.longitud`): el grid la pinta en ROJO; el bloqueo al guardar está **comentado** → es aviso. | `UscGridNombres.cs:659,674,689` · `UscPedidosEdit.cs:1890-1911` (ya citado en `src/lib/erp/textos-bordados.ts` R6) | — |
| G2 | Letra y color **obligatorios** en cada texto capturado; no deja guardar. | `UscPedidosEdit.cs:1868-1888` (citado en `textos-bordados.ts` R9) | «Favor de verificar los textos … ya que algunos no tienen asignado la letra o el color» |
| B1 | (Bug del ERP, documentado) La condición previa al ancho siempre es verdadera (`Select(...)` de booleanos), así que un carácter fuera del catálogo truena aquí; no pasa porque C1 corre antes. | `UscGridPedidosAdv.cs:1072` | `if (this.Editor.CatTextos.Select(x => x.Caracter == caracter && x.Letra == claveLetra).Count() > 0)` |

### b.4 Colores de hilo

| # | Regla | Origen | Fragmento literal |
| --- | --- | --- | --- |
| K1 | El color del texto es un `cve_color` de `pvcatcolor` (117 colores; el nombre lleva la clave IRIS, p. ej. «BLANCO 1160»). | SP `spu_pvCatColor_Lkp` (vivo) | `select cve_color, color from pvCatColor order by cve_color` |
| K2 | Uso real (cve_colorn): 01 BLANCO 1160 = 391 108; 05 = 231 842; 03 AZUL MARINO 1046 = 43 270; 04 AZUL REY 1040 = 21 473. `pvcatcolorlet` (4 filas) es una tabla vieja que el NT no usa para texto. | `pvpednombre` / `pvcatcolorlet` (vivo) | — |

### b.5 Posiciones y combinación con logotipo

| # | Regla | Origen |
| --- | --- | --- |
| P1 | El texto sólo va en posiciones cuya descripción dice «TEXTO»; el logotipo nunca en ésas. | `UscImagenPrendaPosicion.cs:297-310, :355` (ya en `DEFINIDO-POR-DIEGO.md` 2026-10-08, `mapa-de-posiciones.ts`) |
| P2 | «BORDAR TEXTO …» y «BORDAR TEXTO 1 Y TEXTO 2 …» son **posiciones distintas** del catálogo, con artículo propio. | `datos-reales/catalogo-bordado/catalogo_posiciones.csv` (citado en `texto-bordado.ts`) |
| P3 | Texto y logotipo en la **misma** posición física: el ERP no lo prohíbe en el código del texto; lo evita porque son claves de posición distintas. No hay regla explícita encontrada. **Hueco declarado.** | — |
| P4 | Manga corta / recorte sin nombre: se agrega UN consecutivo «MANGA CORTA» con todo lo demás vacío. | `EditorPedido.cs:2150-2178` |

### b.6 Textos distintos por pieza (lista de nombres)

| # | Regla | Origen | Fragmento literal |
| --- | --- | --- | --- |
| N1 | **Cada pieza bordada lleva su propio consecutivo**: la lista de nombres se reparte pieza por pieza (columna de nombre en el grid de piezas). | `EditorPedido.cs:2180-2210` | `foreach(PedidoItemTallaBordado b in bordados) { … i.Numero = b.Nombre.Consecutivo; … i.Posicion = b.PedidoItemTalla.PedidoItem.POS; … i.SKU = b.PedidoItemTalla.SKU;` |
| N2 | Viaja como `<NombresPartidas><Item POS Consecutivo SKU MC/></NombresPartidas>`. | `PedidosCRUDRepository.cs:335-353` | `XAttribute("Consecutivo", item.Numero) … XAttribute("SKU", item.SKU) … XAttribute("MC", item.MangaCorta ? "S" : "N") … XAttribute("POS", item.Posicion)` |
| N3 | El SP agrupa por (partida, consecutivo, SKU, MC) y guarda la **cantidad de piezas** de cada nombre en `pvPedNomMod`; la talla sale de `SKU[14..15]`, la clave de `SKU[1..13]`. | SP `spu_Pedidos_Ins_Upd` (vivo) | `num_part = tmp.Nombre, talla = max(substring(tmp.SKU, 14, 2)), Cantidad = count(*), paquete = 'N', mc = tmp.MangaCorta, kit = tmp.Partida, clave = max(substring(tmp.SKU, 1, 13)), cve_posic = null … group by tmp.Partida, tmp.Nombre, tmp.SKU, tmp.MangaCorta` |
| N4 | Se puede **pegar una lista** (un nombre por línea); cada línea crea un consecutivo que hereda la letra y el color del último capturado. | `Unitam.Core/Pedidos/Models/BordadoNombre.cs:66-154` | `string[] lineas = text.Split(Environment.NewLine.ToCharArray()); … item.Color = color; item.Letra = letra; … item.Nombre = str.Trim();` |
| N5 | «Copiar letra/color a todos» por columna (nombre, depto, texto3). | `BordadoNombre.cs:205-269` | `public void CopiarLetraNombre(DTO.BordadoNombre item) { foreach (…) { if (bordado.Nombre != null) { bordado.Letra = item.Letra; } } }` |
| N6 | Siempre queda un renglón vacío al final para seguir capturando. | `BordadoNombre.cs:36-54` | `public bool PuedeAgregar … public void AgregarVacio()` |

---

## c) El cobro y la digitalización

| # | Regla | Origen | Fragmento literal |
| --- | --- | --- | --- |
| $1 | El cobro del texto es un **renglón de personalización** de la partida con el artículo **`LG006A` «1 BORDADO TEXTO»** o **`LG007A` «2 BORDADO TEXTO 1 Y TEXTO 2»**, guardado en `pvPedKitLog` con `cve_logotipo` = artículo y `logo` = el mismo artículo (99.9 %). | `pvPedKitLog` (vivo): LG006A 334 568 renglones (334 109 con `logo='LG006A'`), LG007A 55 662 · `unita..IV00101` | `LG006A 1 BORDADO TEXTO` · `LG007A 2 BORDADO TEXTO 1 Y TEXTO 2` |
| $2 | **Precio por pieza** (`UOFM = PZA`), sin talla ni tamaño. | `unita..IV00108` (vivo) | `LG006A`: DISTRIBUID/MAYOREO/MED MAYORE/MENUDEO **31.90**, FLDISTRIBU **0** · `LG007A`: **50.00** en las cuatro, FLDISTRIBU **0** |
| $3 | Qué textos cubre el cobro se marca en el estilo/personalización: "1", "2", "3", "12", "13", "23", "123", y viaja en `pLogotipos/@Texto varchar(5)`. | `UscEstilos.cs:259-330` · `PedidosCRUDRepository.cs:383` · SP `spu_Pedidos_Ins_Upd` | `item.Texto = "1"; … item.Texto = "123";` · `T.Item.value('@Texto', 'varchar(5)') FROM @pLogotipos.nodes('Logotipos/Item')` |
| $4 | Artículos muertos de texto (no ofrecer): `LG008B` «NO USAR NOMBRE BORDADO GORRA», `LG009B` «NO USAR 2 BORDADO NOMBRE Y CARGO…», `LG018B` «NO USAR BORDADO NOMBRE PERSONAL MANDIL». `SERVNOMBPROPCST` (nombre en prenda del cliente) existe pero no aparece en `pvPedKitLog`. | `unita..IV00101` / `pvPedKitLog` (vivo) | — |
| $5 | `pvLogosNombre` (14 claves: LG003A/B/C, LG006A, LG007A, LG008B, LG009B, LG015A, LG016A, LG018B, LGFN0C/E/G/M) es la lista de artículos que el ERP trata como «logotipo de nombre». | `pvLogosNombre` (vivo) | — |
| D1 | **El texto no se digitaliza**: no existe artículo de digitalización de texto (sólo `LG012A`/`LG013A` de logotipo); la puntada vive en la máquina por letra. Es una **ausencia**, no una confirmación. | `src/lib/texto-bordado.ts` `EL_TEXTO_NO_SE_DIGITALIZA` + búsqueda en `IV00101` (ningún «DIGITALIZ… TEXTO») | — |
| D2 | Plazo: ningún SP de texto lo modifica. **Hueco declarado** (no verificado). | — | — |

---

## d) SPs que la plataforma tiene que LEER y ENVIAR

### Leer (catálogos; sólo SELECT, candidatos a la lista blanca de `bridge/sql.ts`)

| SP | Parámetros | Devuelve |
| --- | --- | --- |
| `spu_pvCatLetras_Lkp` | — | `cve_letra, letra, longitud` (status='S') |
| `Usp_ObtieneCatLetrasTam` | — | RS1: `letra, IdLetraTamanio, CveLetra, Caracter, TamanioX, TamanioY, EsMayuscula`; RS2: `cve_letra, letra` |
| `spu_pvCatColor_Lkp` | — | `cve_color, color` |
| `Usp_ObtieneCaracteresTextosPrendas` | `@textosposiciones XML` | sólo las filas con error: `numCaracteres, cveletra, posicion, clase, talla, minMay, respuesta (1 ancho, 2 mayúscula), numTexto, sku10, texto, descposc, sku, respuestaTexto, tamanio, espaciosImaginario` |

XML de entrada de `Usp_ObtieneCaracteresTextosPrendas` (`UscGridPedidosAdv.cs:993-1025`), un nodo por texto:

```xml
<textosposiciones>
  <textoposicion numCaracteres="4" cveletra="14" posicion="0803O6" clase="PT_CAMISA" talla="46"
     minMay="1" respuesta="2" numTexto="1" sku10="CACSML0A24" texto="Juan" descposc="…"
     sku="CACSML0A2414C46" tamanio="15.0" espaciosImaginario="3"/>
</textosposiciones>
```

`posicion` = Lin+SubLin+ClavePosic (varchar(10)); `tamanio` = Σ TamanioX en mm, decimal(5,1);
para PROPCLI `sku10`/`sku` salen del SKU asociado. **Es de sólo lectura** (tabla temporal), pero
como el SP recibe XML hay que darlo de alta en la guarda con su firma exacta.

### Enviar — NT (`spu_Pedidos_Ins_Upd`)

```xml
<!-- @pNombres  (PedidosCRUDRepository.cs:305-334) -->
<Nombres>
  <Nombre Consecutivo="1" Nombre="Juan Pérez" Departamento="Sistemas" ColorN="01" LetraN="14"
          ColorD="01" LetraD="14" Texto3="" ColorT3="" LetraT3=""/>
</Nombres>
<!-- @pNombresPartidas  (:335-353) — UNA fila por pieza -->
<NombresPartidas><Item POS="1" Consecutivo="1" SKU="CACSML0A2414C46" MC="N"/></NombresPartidas>
<!-- @pLogotipos  (:362-392) — el cobro -->
<Logotipos><Item POS="1" SKU="…" Cantidad="…" ListaPrecios="…" PrecioUnitario="31.90" … Clave="LG006A"
   Tamanio="…" Posicion="O6" Linea="08" Sublinea="03" Texto="1"/></Logotipos>
```

### Enviar — PV (`Usp_InsPedidoPv`, JSON)

Ya armado en `src/lib/erp/pedido-pv/textos-entrega.ts`: `pvpednombre[]` con `nombre, depto, texto3,
cve_colorn/d/t3, cve_letran/d/t3` (topados a 50). El SP del PV **no lee llave de partida** para
`pvpednombre`, así que hoy no hay forma de decir qué pieza lleva qué nombre (equivalente a
`pvPedNomMod`) ni en qué renglón viaja el precio del texto (pendiente `pvpednombre.precio` en
`pedido-pv/armar.ts:144-147`). **Ambas cosas se le piden a Sistemas.**

---

## e) Estado actual de la plataforma y brechas

**Lo que ya hay (bueno):**

- `src/lib/erp/textos-bordados.ts` + `datos-reales/derivados/erp-catalogo-letras.json`: catálogo
  real descargado (35 letras, 1 474 caracteres, 121 detalle) y reglas R1-R11: 3 renglones con letra y
  color propios, 50 caracteres, caracteres del catálogo, `InitCap`, ancho del ERP
  (`anchoDelErpCm`, igual a W3), longitud como aviso, «MANGA CORTA», `pNombres`.
- `src/lib/texto-bordado.ts`: cobro LG006A/LG007A por SKU directo, `null` en listas sin precio,
  «1 o 2 textos» derivado de la posición.
- `paso3/TextoBordado.tsx`: textarea de hasta 3 renglones, letra y color por renglón, alto de letra,
  aviso de medida estimada. `erp/TextoEnLaPrenda.tsx`: dibujo SVG a escala sobre la prenda.
- `pedido-nt/armar.ts:127-153`: `pNombres` armado; `pedido-pv/textos-entrega.ts`: `pvpednombre[]`.

**Brechas:**

| # | Brecha | Dónde | Gravedad |
| --- | --- | --- | --- |
| B1 | **El «alto de letra» libre (0.4-10 cm) no existe en el ERP.** El alto lo fija la letra (7, 8.5, 10, 10.5, 13, 15, 22 mm). El control de alto promete algo que no viaja a ningún campo. | `texto-bordado.ts` §3 (`ALTOS_DE_LETRA`, `ALTO_LETRA_MIN/MAX`), `TextoBordado.tsx` | alta |
| B2 | **La vista previa y el «cabe/no cabe» usan el ancho ESTIMADO** (`medirTexto`, 0.62 × alto) aunque el catálogo real ya está cargado; `CATALOGO_LETRAS` sigue vacío en `texto-bordado.ts` y sus comentarios dicen que el catálogo «no ha llegado». `TextoBordado.tsx:100-103` llama `textoCabe(revision.medida.anchoCm*10, 0, …)` con la medida estimada en vez de `anchoDelErpCm`. | `texto-bordado.ts:~170-260`, `TextoBordado.tsx:95-103`, `TextoEnLaPrenda.tsx` (encabezado) | alta |
| B3 | Espacios imaginarios: `texto-bordado.ts` dice que «su ancho lo pone el servidor y no lo tenemos»; el SP vivo lo fija en **1 mm** cada uno (W3). | `texto-bordado.ts` `SEPARACION_ESTIMADA` | media |
| B4 | **Nombres por pieza no existen**: hoy un bordado de texto = un `<Nombre/>`, y `pNombresPartidas` va PENDIENTE. El caso más común del ERP (una lista de nombres repartida entre las piezas de la partida) no se puede capturar. | `pedido-nt/armar.ts:446-448`, modelo `Eleccion.texto` | alta |
| B5 | Validación de cobro V1 no replicada como regla: hoy el cobro se deriva de la posición (correcto), pero no se distingue «texto 3» ni las combinaciones "13"/"23"/"123"; `@Texto` de `pLogotipos` no se arma. | `calculo.ts`, `pedido-nt/armar.ts:261` (`if (b.modo !== "imagen") continue`) | media |
| B6 | El precio del texto en el PV no tiene renglón (`pvpednombre.precio` pendiente) y el PV no tiene equivalente de `pvPedNomMod`. | `pedido-pv/armar.ts:130-147` | media (depende de Sistemas) |
| B7 | La tipografía de la vista previa no se parece a la de la máquina (Cursiva/Script/Western/Sm Cooper/Sager): sin muestra visual, la clienta firma sobre una letra que no es. **28-dic-2026:** cada estilo tiene ya su fuente OFL servida localmente (`src/lib/fuentes-de-bordado.ts`; antes `cursive` genérica = Comic Sans MS en Windows); Especial y Sager siguen con forma sin confirmar. | `TextoEnLaPrenda.tsx` | media |
| B8 | No hay ayudas de captura del ERP: pegar lista, «aplicar letra/color a todos», convertir a MAYÚSCULAS/Capitalizar. | UI paso 3 | baja |
| B9 | Letras «PIN» (20-25) activas sin caracteres: ya se filtran (`LETRAS_PARA_TEXTO`); falta decir en UI por qué no aparecen. | `textos-bordados.ts:93` | baja |

---

## f) Plan de implementación por piezas (tablet 1920×1080)

Cada pieza cierra verificada antes de la siguiente. Ninguna toca los 6 taps intocables (el texto
vive dentro de «elegir logo/texto»). Todo lo que choque con `DEFINIDO-POR-DIEGO.md` (alto de letra,
textarea de 3 renglones del 2026-10-06) **se propone a Diego antes de cambiarlo**.

1. **Medida real (lib, sin UI).** `medirTexto` usa `anchoDelErpCm` cuando la letra tiene catálogo;
   el alto de la mancha sale de `max(TamanioY)` del texto en esa letra; espacios imaginarios a 1 mm;
   `CATALOGO_LETRAS` apunta al JSON y se borran los comentarios de «hueco». La bandera `estimada`
   queda sólo para el interlineado entre renglones (hueco real). Eval: «JUAN» en 14 = Σ TamanioX + 3 mm.
   *Riesgo:* cambia el veredicto «cabe» en pedidos ya probados; correr la regresión de paso 3.
2. **La letra es el tamaño (propuesta a Diego).** Sustituir el control de alto libre por las 16
   letras agrupadas por estilo (Normal · Cursiva · Especial · Script6 · Sager · Sm Cooper · Western)
   y tamaño (chica/grande/extra grande con sus mm). Si Diego conserva el alto libre, se queda como
   escala de la vista previa y se rotula «no viaja al ERP». *Riesgo:* está en DEFINIDO-POR-DIEGO.
3. **Validación en vivo por renglón.** Debajo de cada renglón: caracteres no válidos resaltados en
   el propio texto, «sólo inicial mayúscula» con botón «Corregir» (aplica Capitalizar), barra de
   ancho `x.x / y.y cm` contra la posición×talla (W3, 13 cm por omisión), aviso rojo de longitud
   (G1). Bloquea «Generar» sólo lo que el NT rechaza (C1, M1, W3, 50 caracteres, letra/color).
   Opcional: llamar `Usp_ObtieneCaracteresTextosPrendas` por el bridge al cerrar como doble chequeo.
4. **Vista previa fiel.** Dibujar cada carácter con su `TamanioX/TamanioY` (cajas reales) y una
   fuente web cercana por familia, marcada «tipografía aproximada»; color = `rgb` de `pvcatcolor`.
   *Riesgo:* licencias de fuentes (Script6, Sm Cooper, Western no son libres) → usar sustitutas
   declaradas, nunca afirmar que es la de la máquina.
5. **Nombres por pieza.** Modo «Un nombre distinto por pieza»: tabla de piezas de la partida
   (talla × cantidad expandida) con un campo por pieza, pegar lista, «misma letra/color a todos»,
   conteo «12 de 15 piezas con nombre». Arma `pNombres` (un consecutivo por nombre distinto) y
   `pNombresPartidas` (una fila por pieza, `MC`). *Riesgo:* volumen (100+ piezas) en tablet;
   el PV no tiene destino para la asignación (B6).
6. **Cobro exacto.** Por posición con texto: LG006A (texto 1) / LG007A (texto 1 y 2) × piezas,
   `@Texto` = "1"/"12"/…; cuando hay texto 3 en una posición aparte, su propio LG006A. En carrito y
   resumen: «Texto bordado · LG006A · $31.90 × 15 piezas». Listas sin precio (FLDISTRIBU = 0,
   PLATINO) → «sin precio en tu lista», nunca $0.
7. **Envío.** NT: `pNombres` + `pNombresPartidas` + renglón de `pLogotipos` con `Texto`. PV: cerrar
   con Sistemas la llave de partida de `pvpednombre` y el renglón del precio; mientras, PENDIENTE
   honesto (ya existe).

**Riesgos transversales:** la regla del ancho vive en el SP y puede cambiar (ya cambió de
`CaracteresMax` a ancho físico); el catálogo de letras debe re-descargarse con fecha; MATRIZ se salta
todo (decidir si la plataforma lo replica); no hay cifra de interlineado ni de alto mínimo legible.
