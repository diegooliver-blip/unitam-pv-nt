# Reglas de posiciones, letras e hilos, leidas del codigo fuente

Auditoria de cuatro modulos del ERP que nadie habia leido: `Posiciones`,
`CatLetrasTamanios`, `CatProductoHilos` y `ColoresHilos`, con sus capas hermanas en
`Unitam.Core`, `Unitam.Repositories` y `Unitam.DataEntities`. Leida el 2026-09-14 por
lectura directa del codigo, no de entrevistas.

Continua `conocimiento/negocio/posiciones-y-aros.md`, que ya dejo asentado lo grande: la
posicion se identifica como `IdLinea + IdSubLinea + Posc`, las medidas vienen por talla y en
dos escalas, y lo que se captura como ancho/alto son diametros de aro. Lo que sigue es el
resto de las reglas de esas pantallas. **29 reglas nuevas.**

Mismo formato que `reglas-del-erp.md`: cada regla trae archivo y linea del ERP.
`Qué falta para implementarla` dice que hace falta aqui; **ninguno** significa que se puede
hacer ya. Las marcadas IMPLEMENTADA ya viven en `src/lib/posicion-talla.ts`.

Ruta base de toda la evidencia: `C:/Users/SISTEMAS 11/Documents/NT-ventas/`.

---

## Posiciones — como se mide una posicion  (11 reglas)

| Regla | Impacto | Qué falta para implementarla | Evidencia |
|---|---|---|---|
| Una posicion no tiene "una medida": tiene un MODO de medida, y son cuatro. `C_Diametro = "N"` significa ancho y alto en centimetros libres. `C_Diametro = "S"` significa que se mide con aro, y entonces `V_Diametro` dice en que columna va el aro: `""` = en la columna Diametro y no hay nada mas, `"W"` = el aro va en la columna Ancho y el Alto sigue siendo centimetros, `"H"` = el aro va en la columna Alto y el Ancho sigue siendo centimetros. El propio ERP arma con eso la etiqueta que ve el usuario. **IMPLEMENTADA** | alto | ninguno | `Unitam.Core/SolicitudLogotipos/DTO/MedidasPosicItem.cs:73-100 — `if (this.CDiametro == "S") { if (this.VDiametro == "W") { dimensiones = "Diámetro: " + this.Ancho.ToString("n1") + " Alto: " + this.Alto.ToString("n1"); }` |
| La lista de aros (5.5, 8.5, 11, 13, 28) NO se aplica a todo ancho y todo alto: solo a la columna que el modo de medida convierte en aro, y solo cuando `C_Diametro = "S"`. Con `C_Diametro = "N"` el ancho y el alto son centimetros libres y no se validan contra nada. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Posiciones/UscPosicionesEdit.cs:1185-1255 — `if (this.uiCheckCDiametro.Checked) { ... if (vDiametro == 1) { ... if (column.Name == "uiNuAncho" && !this.listAros.Contains(Convert.ToDouble(e.Value))) { e.ErrorText = "El valor capturado no es un diametro de aro."; }` |
| Las celdas que el modo de medida no usa quedan bloqueadas para captura: con aro puro no se puede escribir ancho ni alto, con aro en ancho/alto no se puede escribir en la columna Diametro, y sin aro la columna Diametro nunca se abre. **IMPLEMENTADA** | medio | ninguno | `Unitam.UI/Posiciones/UscPosicionesEdit.cs:846-867 — `if (this.uiCheckCDiametro.Checked && vDiametro == 0) { if (view.FocusedColumn.FieldName == "NuAncho" // view.FocusedColumn.FieldName == "NuAlto") { e.Cancel = true; }` |
| Cuando la posicion mide por aro puro, el logotipo se compara con su LADO MAYOR contra el diametro (un circulo no distingue ancho de alto). En los otros tres modos se comparan ancho contra ancho y alto contra alto, por separado. **IMPLEMENTADA** | alto | ninguno para la comparacion; la tabla de medidas por posicion y talla sigue siendo hueco | `Unitam.Core/SolicitudLogotipos/Models/ManualMedidasEditor.cs:684-713 — `medida = (ancho > alto) ? ancho : alto; ... if (posicion.CDiametro == "S" && posicion.VDiametro == "") { if (medida > posicion.Diametro) { ok = true; }` |
| Una talla marcada tiene que quedar con su medida capturada, y la medida que se exige depende del modo: con aro puro se exige el diametro distinto de cero; en los otros tres modos se exigen ancho Y alto distintos de cero. Falta uno y no guarda: "Falta capturar Medidas. Favor de revisar las tallas seleccionadas." **IMPLEMENTADA** | alto | ninguno | `Unitam.Core/Posiciones/Models/PosicionEditEditor.cs:249-282 — `List<DTO.Talla> tCDiametroNU = tallasNu.FindAll(x => x.NuAncho == 0 // x.NuAlto == 0); ... if (tCDiametroNU.Count > 0 // tCDiametroAl.Count > 0) { ok = true; }` y `Unitam.UI/Posiciones/UscPosicionesEdit.cs:569-573` |
| Desmarcar una talla borra sus tres medidas en el acto. No hay medida huerfana de una talla que ya no aplica. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Posiciones/UscGridTallas.cs:56-74 — `if (item.NuEstatus == false) { item.NuAncho = 0; item.NuAlto = 0; item.NuDiametro = 0; }` y `Unitam.Core/Posiciones/Models/PosicionEditEditor.cs:196-208` |
| Al guardar solo viajan las tallas marcadas: el XML de partidas se arma con `FindAll(x => x.NuEstatus == true)`. Una talla sin marcar no queda con medida cero, queda SIN RENGLON. "No hay medida para esa talla" y "la medida es cero" son dos cosas distintas. **IMPLEMENTADA** | alto | ninguno | `Unitam.Repositories/Posiciones/PosicionEditRepository.cs:264-282 — `List<Core.Posiciones.DTO.Talla> listTallas = list.FindAll(x => x.NuEstatus == true); XElement partidas = new XElement("Partidas");` |
| Cambiar el modo de medida (la casilla de diametro o la columna donde va el aro) borra TODAS las medidas ya capturadas, con confirmacion previa: "Se eliminaran las medidas capturadas. ¿Esta seguro que desea continuar?". Una medida trazada como aro no significa lo mismo leida como centimetro. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Posiciones/UscPosicionesEdit.cs:993-1027 — `private void LkpVDiametro_EditValueChanging(...) { if (this.bo.TallasSeleccionadas()) { DialogResult dialogo = MessageBox.Show("Se eliminaran las medidas capturadas. ¿Esta seguro que desea continuar?", ...` |
| Las medidas se capturan con un solo decimal: las seis columnas de la reja de tallas traen mascara `n1`. No hay medias decimas. **IMPLEMENTADA** | bajo | ninguno | `Unitam.UI/Posiciones/UscGridTallas.Designer.cs:151, :170, :189, :236, :255, :274 — `this.uiRepoNuAncho.Mask.EditMask = "n1";` |
| Una posicion no se guarda sin descripcion Y especificacion; los dos textos son obligatorios y los errores salen juntos en un solo mensaje. La especificacion es el "como" de esa posicion, no un comentario opcional. **IMPLEMENTADA** | medio | ninguno | `Unitam.UI/Posiciones/UscPosicionesEdit.cs:552-564 — `if (this.uiDescripcion.Text == "") { sbErrores.AppendLine("Capture la descripción"); ... if (this.uiEspecificacion.Text == "") { sbErrores.AppendLine("Capture la especificación");` |
| La clave de posicion no la escribe nadie: la genera el servidor a partir de grupo + linea + sublinea, y hasta que existe no se puede guardar ("Falta generar la clave de Posición"). Dos sucursales capturando a la vez no pueden chocar de clave. | medio | el generador `spu_ClaveLogotipoRand_Sel` (grupo, linea, sublinea); no lo tenemos | `Unitam.UI/Posiciones/UscPosicionesEdit.cs:377 — `this.uiClavePosc.Text = this.bo.ObtienerClavePosicion(grupo.IdGrupo, linea.IdLinea, sublinea.IdSubLinea);` y :527-532; el SP en `Unitam.DataEntities/Posiciones/Spu_ClaveLogotipoRand_Sel.cs:12-16` |

## Posiciones — de que prenda es y cual se ofrece  (8 reglas)

| Regla | Impacto | Qué falta para implementarla | Evidencia |
|---|---|---|---|
| Las sublineas 05 (Impreso DTF) y 09 (Vinil Reflejante) no aceptan medida por diametro: "La sublinea Impreso DTF y Vinil Reflejante no acepta medidas en Diametros." Tiene sentido fisico — no son bordado, no hay bastidor que montar — y el ERP ademas les apaga la casilla de girado. **IMPLEMENTADA** | alto | ninguno; las claves 05 y 09 estan duras en el ERP | `Unitam.UI/Posiciones/UscPosicionesEdit.cs:583-591 — `if (sublinea.IdSubLinea == "05" // sublinea.IdSubLinea == "09") { if (this.uiCheckCDiametro.Checked) { sbErrores.AppendLine("La sublinea Impreso DTF y Vinil Reflejante no acepta medidas en Diametros."); }` y :102-107, :385-390, :984-989 |
| La posicion no se ofrece por prenda "a secas": el ERP la filtra por grupo de prenda + tipo de prenda + region del cuerpo. La region se elige tocando un punto sobre la foto de la prenda, y solo entonces aparecen las posiciones de esa region. **IMPLEMENTADA** (el filtro; el mapa de regiones no) | alto | el catalogo de regiones por vista con sus coordenadas (`Spu_RegionesPrendaPosic_Sel`) y el de posiciones por region (`Spu_PosicionesPorRegion_Sel`); no los tenemos | `Unitam.Core/Posiciones/Repositories/IPosicionEditRepository.cs:15 — `void ObtienePosicionesPorRegion(List<DTO.Posicion> list, string grupo, int idTipoPrenda, int idRegion);` y `Unitam.UI/Posiciones/UscPosicionesEdit.cs:240-248` |
| Una posicion dada de baja tiene `Est = 2` y se pinta en rojo en la reja; la casilla "Baja" es lo unico que la cambia (`Estatus = 2` al guardar, `1` si no). Sigue apareciendo en el catalogo: no se borra, se jubila. **IMPLEMENTADA** | medio | ninguno | `Unitam.UI/Posiciones/UscPosicionesEdit.cs:462 — `this.bo.EstatusSelect = (this.uiCkBaja.Checked) ? 2 : 1;` y `Unitam.UI/Posiciones/UscGridPosiciones.cs:75-78 — `if (item.Estatus == "BAJA") { e.Appearance.ForeColor = Color.Red; }` |
| Hay posiciones marcadas como Principal y el tope es 5: al intentar la sexta sale "Solo puede marcar 5 posiciones como principales." El tope se cuenta sobre las posiciones de la region que se esta viendo, no sobre toda la prenda. **IMPLEMENTADA** | medio | ninguno para el tope; el catalogo con la marca Principal por posicion sigue siendo hueco | `Unitam.UI/Posiciones/UscPosicionesEdit.cs:1165-1176 — `if (this.bo.ListPosiciones.FindAll(x => x.Principal == true).Count >= this.bo.NumPosicionesPrincipales) { e.Cancel = true; this.ShowMessage("Solo puede marcar 5 posiciones como principales."); }` y :72 `this.bo.NumPosicionesPrincipales = 5;` |
| El tope de 5 principales solo se revisa al MARCAR, no al desmarcar: el ERP llama al validador unicamente cuando la casilla venia apagada. Si no fuera asi, con cinco marcadas ya no se podria corregir ninguna. **IMPLEMENTADA** | bajo | ninguno | `Unitam.UI/Posiciones/UscGridPosiciones.cs:40-47 — `DevExpress.XtraEditors.CheckEdit ck = sender as DevExpress.XtraEditors.CheckEdit; if (!ck.Checked) { this.ValidaPosicionesPrincipales(e); }` |
| La marca de Principal no se guarda con la posicion: es una accion aparte que manda TODAS las posiciones listadas de una vez, con confirmacion. Es un reacomodo del conjunto, no la edicion de una fila. | bajo | el SP `spu_PosicionesPrincipales_Upd` (XML de Id_PosicionPrenda + Principal); no lo tenemos | `Unitam.Repositories/Posiciones/PosicionEditRepository.cs:304-323 — `public void GuardarPosicionesPrincipales(List<Posicion> list) { sp.Posiciones = XMLPartidasPosc(list); }` y `Unitam.UI/Posiciones/UscPosicionesEdit.cs:1129-1136` |
| Cada posicion trae bandera `Girado`: el bordado en esa posicion va girado sobre la prenda. Viaja hasta la pantalla de pedido, que la muestra como SI/NO. No es decorativo: cambia como se monta la prenda en la maquina. **IMPLEMENTADA** | medio | el valor de la bandera por posicion; no lo tenemos | `Unitam.Core/Posiciones/DTO/Posicion.cs:56 — `public bool Girado { get; set; }`; `Unitam.UI/Posiciones/UscPosicionesEdit.cs:463`; `Unitam.Core/SolicitudLogotipos/DTO/MedidasPosicItem.cs:103-114 — `string esGirado = "NO"; if (this.Girado) { esGirado = "SI"; }` |
| Al editar una posicion existente, grupo, linea y sublinea quedan bloqueados. La prenda a la que pertenece una posicion no se cambia: se da de baja y se crea otra. Mover la posicion de prenda dejaria medidas de una prenda colgando de otra. **IMPLEMENTADA** | medio | ninguno | `Unitam.UI/Posiciones/UscPosicionesEdit.cs:83-87 — `this.LkpGruposPrenda.Enabled = false; ... this.LkpLinea.Enabled = false; ... this.LkpSubLinea.Enabled = false;` y :946-947 |

## CatLetrasTamanios — el bordado de texto  (6 reglas)

| Regla | Impacto | Qué falta para implementarla | Evidencia |
|---|---|---|---|
| El ancho de un texto bordado NO se estima: se suma el ancho tabulado de cada caracter en el tipo de letra elegido. El catalogo guarda un ancho y un alto por pareja (tipo de letra, caracter). **IMPLEMENTADA** | alto | el catalogo `Usp_ObtieneCatLetrasTam` (CveLetra, Caracter, TamanioX, TamanioY, EsMayuscula); no lo tenemos | `Unitam.UI/Pedidos/UscGridPedidosAdv.cs:1066-1082 — `for (int i=0;i< texto.Length; i++) { char caracter = texto[i]; ... tamaño += this.Editor.CatTextos.Where(x => x.Caracter == caracter && x.Letra == claveLetra).FirstOrDefault().TamanioX; }` y `Unitam.Core/CatLetrasTamanios/Dtos/CatletrasTamanios.cs:11-17` |
| Ademas de las letras, el ancho lleva "espacios imaginarios": la separacion entre letras dentro de cada palabra. Se cuentan como (largo de la palabra − 1) por cada palabra de mas de una letra, sin contar los espacios reales. Un texto de dos palabras de cinco letras lleva 8 separaciones. **IMPLEMENTADA** | alto | ninguno para el conteo; el ancho de cada separacion lo pone el servidor | `Unitam.UI/Pedidos/UscGridPedidosAdv.cs:1084-1097 — `var tokens = s.Split((char[])null, StringSplitOptions.RemoveEmptyEntries); foreach (var t in tokens) { if (t.Length > 1) total += (t.Length - 1); }` |
| Un caracter que no esta en el catalogo de ese tipo de letra no se puede bordar, y el ERP lo dice caracter por caracter: "El texto X contiene los siguientes caracteres no validos: ...". La maquina no tiene esa puntada; no es un capricho de validacion. **IMPLEMENTADA** | alto | el catalogo de caracteres por tipo de letra; no lo tenemos | `Unitam.UI/Pedidos/UscGridPedidosAdv.cs:1031-1063 — `var caracteresNoPermitidos = item.Texto.Where(c => !caracteresPermitidos.Contains(c)).Distinct().ToList(); ... i.respuestatexto = "El texto " + item.Texto + " contiene los siguientes caracteres no validos: " + Mensaje;` |
| El texto se valida contra la POSICION Y LA TALLA, no solo contra si mismo: se manda al servidor con posicion, clase, talla, sku y tipo de letra, y vuelven tres rechazos posibles — 1: "El número de caracteres sobrepasan la posición seleccionada para el texto N"; 2: "El tipo de letra seleccionado solo admite el primer caracter en mayuscula para el texto N"; 3: caracteres invalidos. **IMPLEMENTADA** (los tres mensajes; el veredicto 1 y 2 los da el servidor) | alto | el SP `Usp_ObtieneCaracteresTextosPrendas`, que decide cuantos caracteres caben por posicion y talla y que tipos de letra solo admiten la inicial en mayuscula; no lo tenemos | `Unitam.UI/Pedidos/UscGridPedidosAdv.cs:949-990 — `e.ErrorText = "El número de caracteres sobrepasan la posición seleccionada para el texto " + texErr; ... e.ErrorText += "El tipo de letra seleccionado solo admite el primer caracter en mayuscula para el texto " + texErr;` |
| Mayuscula y minuscula son filas DISTINTAS del catalogo, y la bandera `EsMayuscula` no la elige nadie: se deduce del caracter capturado. Por eso el ERP manda aparte la bandera de si el texto trae alguna minuscula. **IMPLEMENTADA** | medio | ninguno | `Unitam.UI/CatLetrasTamanios/LetrasTamanioscs.cs:116 — `this.repo.AddCaracter(cve_letra, this.textEdit1.Text.Trim(), ..., char.IsUpper(Convert.ToChar(this.textEdit1.Text.Trim())));` y `Unitam.UI/Pedidos/UscGridPedidosAdv.cs:851-858 — `if (item.Nombre.Any(c=> char.IsLower(c))) { t1.Minmay = 1; }` |
| Al dar de alta un caracter: uno y solo uno ("Solamente es posible ingresar un caracter"), y su ancho y su alto tienen que ser menores a 1000 ("El valor es muy alto en X" / "en Y"). Al editar, el tipo de letra y el caracter quedan bloqueados: la fila se identifica por esa pareja y solo se corrigen sus medidas. **IMPLEMENTADA** | medio | ninguno | `Unitam.UI/CatLetrasTamanios/LetrasTamanioscs.cs:144-179 — `if (Convert.ToDecimal(this.textEdit2.Text)>=1000) { MessageBox.Show("El valor es muy alto en X"); ... if (this.textEdit1.Text.Trim().Length>1) { MessageBox.Show("Solamente es posible ingresar un caracter"); }` y :34-40 |

## CatProductoHilos y ColoresHilos — el hilo  (4 reglas)

| Regla | Impacto | Qué falta para implementarla | Evidencia |
|---|---|---|---|
| El color de hilo no es libre: hay un catalogo de que hilos admite cada producto, y el alta exige SKU y al menos un color ("SKU vacío", "No hay colores"). Ofrecer toda la paleta para toda prenda es el mismo error que ofrecer la misma lista de posiciones para toda prenda. **IMPLEMENTADA** | alto | el catalogo `Spu_CatProductoHilos_Sel` (SKU, clave de color); no lo tenemos | `Unitam.UI/CatProductoHilos/UscCatProdHEdit.cs:194-218 — `if (this.popupArticulo.Text == "") { sbErrores.AppendLine("SKU vacío"); } if (this.editor.Seleccion.Count() == 0) { sbErrores.AppendLine("No hay colores"); }` |
| El catalogo producto–hilos se lleva por SKU sin talla: si la clave elegida mide 15 caracteres o mas, el ERP la recorta a los primeros 13. Los hilos son del modelo, no de la talla. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/CatProductoHilos/UscCatProdHEdit.cs:94-101 — `if (FilTalla.Articulo.Length < 15) { popupArticulo.Text = FilTalla.Articulo; } else { popupArticulo.Text = FilTalla.Articulo.Substring(0, 13); }` |
| Un hilo no se borra: se activa o se desactiva (`activo`), y el desactivado desaparece del selector de colores del logotipo. Un hilo dado de baja sigue existiendo en los logotipos viejos, pero ya no se puede elegir. **IMPLEMENTADA** | alto | el catalogo `pvcatcolor` (cve_color, color, rgb, activo); es el hueco ya declarado en `datos-reales/negocio/colores-hilo.json` | `Unitam.Repositories/ColoresHilos/CatColorRepository.cs:10-16 y :39 — `sp.Activo = enabled;` ... `hilo.Activo = dr.GetValue("activo", false);`; el filtro en `Unitam.UI/SolicitudLogotipos/AccionesLogotipos.cs:851-853 — `.Where(x => x.Activo).OrderBy(x => x.Color)` |
| El color real del hilo se guarda como texto `rgb(r, g, b)` y de ahi salen los tres canales. No es una aproximacion de pantalla: es el color del hilo, y la reja lo pinta con el. Un RGB mal formado revienta al leerlo. **IMPLEMENTADA** | medio | las filas del catalogo; el formato ya esta confirmado | `Unitam.Core/SolicitudLogotipos/DTO/Hilos.cs:17-19 — `public byte R => !string.IsNullOrEmpty(RGB) ? byte.Parse(RGB?.ToLower()?.Replace("rgb(", "")?.Replace(")", "").Split(',')?[0]) : (byte)0;` y `Unitam.UI/ColoresHilos/UscHilosEdit.cs:31` |

---

## Lo que el ERP hace mal y aqui no se copia

Cuatro defectos reales del ERP encontrados en estos modulos. Se dejan escritos porque la
plataforma va a reemplazar esas pantallas y no debe heredarlos.

1. **El alta de un color de hilo guarda la clave en blanco.** `UscHilosEdit.cs:19` apaga el
   campo de clave SIEMPRE —`this.uiClave.Enabled = false;//= this.Item == null;`, la
   condicion correcta quedo comentada— y la validacion de ese campo tambien esta comentada
   (`:67-71`). Alta nueva = clave vacia. Aqui la clave del hilo es obligatoria.

2. **Abrir la edicion de un producto vacia el catalogo maestro de hilos en memoria.**
   `CatProdHilosEditor.cs:74` hace `catalogo = this.cathilos;` — una referencia, no una
   copia— y enseguida `catalogo.Remove(...)` (`:79`). Lo que se quita de "disponibles" se
   quita del catalogo maestro para toda la sesion. Abrir un segundo producto muestra una
   paleta incompleta, y nadie se entera.

3. **El ancho de un texto se calcula con una condicion que siempre es verdadera.**
   `UscGridPedidosAdv.cs:1074` pregunta `Select(x => ...).Count() > 0`, que cuenta todo el
   catalogo en vez de las coincidencias; lo unico que evita el reventon es que la validacion
   de caracteres corrio antes (`:1002`). Aqui el ancho de un texto con un caracter que no
   existe no devuelve un numero: devuelve el motivo por el que no se puede calcular.

4. **Un aro fuera de lista da holgura cero y el calculo divide entre cero igual.** Ya
   estaba dicho en `src/lib/medidas-aro.ts`; se repite aqui porque es el mismo aro que estas
   pantallas capturan, y porque el validador de la reja de tallas solo muerde cuando alguien
   EDITA la celda: una medida vieja fuera de lista sobrevive sin que nadie la revise
   (`UscPosicionesEdit.cs:1178-1257`, evento `ValidatingEditor`).

---

## Lo que esto significa para la plataforma

Tres defectos nuestros, que valen mas que las reglas:

1. **`src/lib/bordado.ts:20` afirma lo contrario del ERP.** Dice, literal: *"El bordado no
   escala con la talla: el máximo es el mismo en todas."* El ERP tiene las medidas tabuladas
   talla por talla y en dos escalas (`spu_MedidasPorTallas_Sel`). Una CH y una 2XL no tienen
   el mismo espacio, y hoy la plataforma promete que si.

2. **`PosicionPrevia.maxCm` es un solo numero por posicion** (`src/lib/bordado.ts:73`), y
   `cmDeTamano()` lo multiplica por un factor. Con el modo de medida del ERP eso no alcanza:
   una posicion de aro puro tiene UN diametro, y una de aro en ancho tiene un aro Y un alto
   en centimetros. Son cosas distintas y se comparan distinto.

3. **La misma lista de posiciones para toda prenda.** `POSICIONES_PREVIA` se arma por
   encuadre visual (pecho, espalda, manga) sobre el catalogo completo, sin filtrar por grupo
   ni por tipo de prenda. El ERP nunca ofrece una posicion sin saber antes que prenda es.

Y un cuarto, del lado del texto: `src/lib/bordado.ts:50` fija `MAX_CARACTERES_TEXTO = 24`
para todo. En el ERP el tope de caracteres sale de la posicion y la talla, y encima hay
caracteres que ese tipo de letra no sabe bordar. Veinticuatro no es el tope de nada.

## Lo que hay que pedirle a sistemas

Cuatro vaciados. Con eso cierran los huecos de arriba:

> 1. `Spu_CatProductoHilos_Sel` completo (SKU, clave de color) y `pvcatcolor`
>    (cve_color, color, rgb, activo).
> 2. `Usp_ObtieneCatLetrasTam` completo (CveLetra, Caracter, TamanioX, TamanioY,
>    EsMayuscula) y la lista de tipos de letra.
> 3. `spu_Posiciones_Grd` y, por cada `IdPosicionPrenda`, `spu_MedidasPorTallas_Sel`
>    — ya pedido en `posiciones-y-aros.md`; se suma que hacen falta las columnas
>    `C_Diametro`, `V_Diametro`, `Principal`, `Girado` y `Est`.
> 4. De `Usp_ObtieneCaracteresTextosPrendas`: cuantos caracteres caben por posicion y
>    talla, y que tipos de letra solo admiten la inicial en mayuscula.

Mientras no lleguen, ninguna de esas cifras se estima. Las reglas ya estan escritas y
probadas en `src/lib/posicion-talla.ts` y `evals/datos/reglas-posicion-talla.ts`; les falta
el catalogo, no la logica.
