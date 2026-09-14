# Reglas del catalogo de logotipos, leidas del codigo fuente

Extraidas el 2026-09-14 de los modulos `Logotipos`, `LogosSinContorno` y `LogosDiseniadora`
del ERP (`NT-ventas`), en sus cuatro capas (`Unitam.UI`, `Unitam.Core`, `Unitam.Repositories`,
`Unitam.DataEntities`). Ninguno de los tres se habia leido antes: `reglas-del-erp.md` cubre
`SolicitudLogotipos` (como se PIDE un logotipo) y `AutorizarLogos` (como se AUTORIZA), pero no
el catalogo en si — como se identifica, como se busca, que estados tiene y quien lo puede tocar.

**31 reglas extraidas.** Cada una trae archivo y linea del ERP. `Qué falta para implementarla`
dice que hace falta aqui; **ninguno** significa que se puede hacer ya.

Las marcadas **IMPLEMENTADA** viven en `src/lib/logotipo-catalogo.ts`.

Rutas relativas a `C:/Users/SISTEMAS 11/Documents/NT-ventas/`.

## Identidad del logotipo  (7 reglas)

| Regla | Impacto | Qué falta para implementarla | Evidencia |
|---|---|---|---|
| El logotipo se identifica por clave + sucursal, nunca por clave sola. Toda consulta al catalogo lleva sucursal, cliente y texto de busqueda como tres parametros separados del mismo stored. La clave no es unica en el universo: es unica dentro de su sucursal. | alto | ninguno | `Unitam.DataEntities/Logotipos/Spu_PvCatLogotipos_Grd.cs:12-17 — AddParameter("pCve_Sucursal"); AddParameter("pCve_Cte"); AddParameter("pBusqueda");` y `Unitam.Repositories/Pedidos/LogotiposRepository.cs:21-24` |
| Un logotipo tiene TRES estados de cobro de digitalizacion, no dos: `S` cobrado, `N` no cobrado, y vacio = ANTIGUO (anterior al sistema de cobro). El vacio no es un hueco de captura, es un estado con nombre propio, y no se vuelve a cobrar. **IMPLEMENTADA** | alto | ninguno para los tres estados; falta la regla de negocio de si ANTIGUO se cobra al reutilizarse, que el ERP no decide en codigo | `Unitam.Core/Logotipos/DTO/LogotipoItem.cs:34 — public string Cobrado { get; set; }` leido en `Unitam.Repositories/Logotipos/LogotiposRepository.cs:57 — logotipo.Cobrado = dr.GetValue("cobrado", "");`; el decodificador en `Unitam.Core/SolicitudLogotipos/DTO/LogosGeneral.cs:44 — get { return CobradoS == "N" ? "NO" : CobradoS == "S" ? "SI" : "ANTIGUO"; }` |
| El estatus del logotipo tiene tres claves de una letra: `S` Solicitado, `A` Autorizado, `C` Cancelado. El grid del modulo Logotipos muestra la letra cruda, sin decodificar. **IMPLEMENTADA** | alto | ninguno | `Unitam.Core/ImpresionLogotipos/DTO/LogotipoItem.cs:45-47 — return this.Estatus == "S" ? "Solicitado" : this.Estatus == "A" ? "Autorizado" : this.Estatus == "C" ? "Cancelado" : "";` contra `Unitam.UI/Logotipos/UscGridLogotipo.Designer.cs:398-399 — gridColumn6.Caption = "Estatus"; gridColumn6.FieldName = "Estatus";` |
| El tipo de solicitud tiene tres claves: `N` Nuevo, `R` Recodificacion, `M` Modificacion. La fecha que se muestra depende del tipo: las modificaciones muestran fecha de modificacion, las demas fecha de generacion. **IMPLEMENTADA** | alto | ninguno | `Unitam.Core/ImpresionLogotipos/DTO/LogotipoItem.cs:56-58 — this.Tipo == "N" ? "Nuevo" : this.Tipo == "R" ? "Recodificación" : this.Tipo == "M" ? "Modificación" : "";` y `:64-67 — return this.Tipo == "M" ? this.FechaModificacion : this.FechaGenera;` |
| Un logotipo no es un renglon: es un encabezado con N solicitudes y N pedidos colgando. El emparejado de las tres tablas se hace por la clave del logotipo, no por un id. | alto | ninguno para el modelo; falta el catalogo de estatus de solicitud y de pedido para poder pintar los hijos | `Unitam.Repositories/Logotipos/LogotiposRepository.cs:66 — DataRow[] rows = this.dtSolicitudes.Select($"cve_logo = '{ logotipo.IdLogotipo}'");` y `:93` la misma forma para pedidos |
| La ruta del arte se deduce, no se guarda: `sucursal\clave` mas la extension. Y la bandera se lee AL REVES de como se llama: con `ExistePNG` verdadero se pide `.jpg`, con falso se pide `.png`. Es consistente en todo el ERP, o sea que es la convencion, no un error suelto. **IMPLEMENTADA** | alto | ninguno; la plataforma ya resuelve por convencion en `logos-norte-url.ts`, pero sin la bandera | `Unitam.Core/Pedidos/DTO/LogotipoGridItem.cs:19-23 — public bool ExistePNG { get; set; } ... get { return $"{this.IdSucursal}\\{this.ID}." + (!ExistePNG ? "png" : "jpg"); }`; la misma inversion en `Unitam.Core/AutorizarLogos/DTO/LogosItem.cs:50` y `Unitam.Core/SeguimientoLogos/DTO/Logotipos.cs:35` |
| El catalogo guarda cuantas veces se ha usado cada logotipo (`frecuencia`). Es el unico dato de uso que existe y hoy solo lo lee la pantalla de logos sin contorno. | medio | el valor de frecuencia por logotipo; el indice de la plataforma (`logos-norte.ts`) no lo trae | `Unitam.Repositories/LogosSinContorno/LogosSinContornoRepository.cs:50 — item.Frecuencia = dr.GetValue("frecuencia", 0);` |

## Busqueda y listado  (5 reglas)

| Regla | Impacto | Qué falta para implementarla | Evidencia |
|---|---|---|---|
| Si no se escribe clave de logotipo hay que elegir sucursal a fuerza; si se escribe una clave, la busqueda cruza todas las sucursales. Son dos modos de busqueda distintos en el mismo cuadro de texto. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Logotipos/UscLogotipos.cs:178-185 — if (this.textEdit1.Text == "") { if (this.uiBarItemSucursal.EditValue == null ...) { this.ShowMessage("Seleccione una sucursal"); return; } }` |
| El listado siempre va acotado por rango de fechas, y por omision es del dia 1 del mes en curso a hoy. Nunca se abre "todo el catalogo". **IMPLEMENTADA** | medio | ninguno | `Unitam.UI/Logotipos/UscLogotipos.cs:42-44 — DateTime dt = DateTime.Today; this.uiBarItemFechaInicial.EditValue = new DateTime(dt.Year, dt.Month, 1); this.uiBarItemFechaFinal.EditValue = dt;` |
| Lo que cada quien VE del catalogo lo decide el servidor segun su perfil: el perfil viaja como parametro de la consulta, no se filtra en pantalla. | alto | el catalogo de perfiles y que ve cada uno; vive dentro del stored `Spu_Logotipos_Grd`, que no esta en este checkout | `Unitam.UI/Logotipos/UscLogotipos.cs:194 — await this.bo.ObtenerListadoLogotipos(filtros, this.MainForm.Usuario.IdPerfil, this.textEdit1.Text.Trim());` y `Unitam.Core/Logotipos/Repositories/ILogotiposRepository.cs:11` |
| La busqueda de tela por SKU de producto terminado solo corre con Enter y con texto no vacio. Con el cuadro vacio no pasa nada y no se avisa nada: el usuario cree que no hay telas. | bajo | el catalogo de telas por SKU (stored `Usp_ObtieneTelaPorArticuloPT`); no lo tenemos | `Unitam.UI/Logotipos/UscLogotipos.cs:513-521 — string busqeuda = Framework.Utils.IsNull(this.popupContainerEdit1.EditValue, ""); if (e.KeyCode==Keys.Enter && busqeuda!="") { this.bo.ObtieneTelasDesc(busqeuda);` |
| La misma busqueda de catalogo se llama distinto desde dos pantallas: desde Logotipo va filtrada por cliente, desde Estilo va con el cliente en blanco. La misma palabra tecleada devuelve dos listas distintas segun por donde se entro. | alto | ninguno para detectarlo; falta decidir cual de los dos comportamientos es el correcto para el mostrador | `Unitam.UI/Pedidos/UscLogotipoEdit.cs:90 — this.logosRepository.ListarLogotipos(this.logotiposData, idSucursal, idCliente, this.uiBusqueda.Text);` contra `Unitam.UI/Pedidos/UscEstiloEdit.cs:77 — ListarLogotipos(this.logotiposData, idSucursal, "", this.uiBusqueda.Text);` |

## Quien puede tocar el catalogo  (6 reglas)

| Regla | Impacto | Qué falta para implementarla | Evidencia |
|---|---|---|---|
| Eliminar, Cancelar y Desautorizar un logotipo son operaciones de dos perfiles y nada mas: 11 y 1. A los demas ni siquiera se les muestra la opcion en el menu. **IMPLEMENTADA** | alto | ninguno para la puerta; falta el catalogo de perfiles para poder decir en pantalla de quien es el permiso | `Unitam.UI/Logotipos/UscLogotipos.cs:133-144 — if (this.MainForm.Usuario.IdPerfil == 11 // this.MainForm.Usuario.IdPerfil == 1) { this.uiPopEliminar.Visibility = ...Always; this.uiPopCancelar... this.uiPopDesautorizar...` |
| Las ocho operaciones sobre las fechas de una solicitud (borrar impresion, borrar diseno/bordado, borrar termino/envio, y corregir alta, imagen, impresion, diseno y bordado) mas eliminar la solicitud son de los mismos dos perfiles: 11 y 1. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Logotipos/UscLogotipos.cs:62-72 — if (this.MainForm.Usuario.IdPerfil == 11 // this.MainForm.Usuario.IdPerfil == 1) { this.uiPopEliminaFechaImp.Visibility = ...Always; ... this.uiPopEliminarSolicitud.Visibility = ...Always; }` |
| Enviar una incidencia de logotipo pide perfil 11, 18 o 1 Y una ventana de tiempo exacta: la solicitud ya tiene que estar impresa y todavia no tener diseno, ni termino, ni autorizacion. Fuera de esa ventana la opcion desaparece. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Logotipos/UscLogotipos.cs:96-103 — if ((item.FechaDiseno == null // item.FechaDiseno == DateTime.MinValue) && (item.FechaTermina == null ...) && (item.FechaAutoriza == null ...) && (IdPerfil == 11 // == 18 // == 1) && (item.FechaImpresion != null && item.FechaImpresion != DateTime.MinValue))` |
| El mantenimiento del catalogo son doce operaciones con codigo de dos letras que viajan por un solo camino: EL eliminar, CA cancelar, DA desautorizar, FI borrar fecha impresion, DB borrar fecha diseno/bordado, TE borrar fecha termino/envio, FA fecha alta, FM fecha imagen, AI fecha impresion, FD fecha diseno, FB fecha bordado, ES eliminar solicitud. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Logotipos/UscLogotipos.cs:217 filtros.Tipo = "EL";`, `:265 "CA"`, `:284 "DA"`, `:303 "FI"`, `:322 "DB"`, `:341 "TE"`, `:360 "FA"`, `:386 "FM"`, `:412 "AI"`, `:438 "FD"`, `:464 "FB"`, `:490 "ES"` |
| Las doce operaciones comparten UNA sola confirmacion, generica, que no dice cual se va a hacer: "¿Esta seguro que desea continuar?". Eliminar un logotipo y corregirle la fecha de bordado se ven exactamente igual en pantalla. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Logotipos/UscLogotipos.cs:226-227 — DialogResult dialogo = MessageBox.Show("¿Esta seguro que desea continuar?", "Logotipo", MessageBoxButtons.YesNo, MessageBoxIcon.Question);` y la misma cadena en `Unitam.UI/Logotipos/UscFechaEdit.cs:31-32` |
| Todo cambio al catalogo corre dentro de una transaccion y el mensaje de resultado lo redacta el SERVIDOR: el cliente solo lo muestra. Si truena, rollback y se muestra el error, sin dejar el logotipo a medias. | medio | ninguno para el patron; falta el texto de los mensajes, que vive dentro del stored `Spu_Logotipos_Upd` (no esta en este checkout) | `Unitam.UI/Logotipos/UscLogotipos.cs:238-248 — tran.BeginTransaction(); mensaje = this.bo.ActualizaLogotipo(repo, filtros); tran.Commit(); ... catch { tran.Rollback(); this.ShowMessage(ex.Message); }` y `Unitam.Repositories/Logotipos/LogotiposRepository.cs:118-124 — mensaje = dr.GetValue("Mensaje", "");` |

## Logotipos sin contorno: cuando un logotipo esta listo  (8 reglas)

| Regla | Impacto | Qué falta para implementarla | Evidencia |
|---|---|---|---|
| Un logotipo esta listo para produccion solo si cumple TRES cosas a la vez: contorno marcado, ancho mayor a cero y alto mayor a cero. Falta una y el semaforo se pone rojo. No hay estado intermedio. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/LogosSinContorno/UscGridLogosSinContorno.cs:53-59 — if (item.Contorno == 1 && item.AnchoX > 0 && item.AltoY > 0) { info.ContextImage = ...circle_green_16; } else { ...circle_red_16; }` |
| El contorno solo se puede marcar si el logotipo trae observaciones capturadas. Sin observaciones el boton no hace NADA y no dice por que: el usuario hace clic y la pantalla se queda igual. **IMPLEMENTADA** (aqui se dice el motivo) | alto | ninguno | `Unitam.UI/LogosSinContorno/UscLogosSinContorno.cs:151-153 — if (logo != null) { if (logo.Observaciones != null && logo.Observaciones != "") {` — sin rama `else` |
| Hay un orden obligado: si falta el ancho o el alto, primero se capturan a mano y hasta entonces se abre el marcado de puntos. Si ya estan, se va directo a los puntos. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/LogosSinContorno/UscLogosSinContorno.cs:155-179 — if (logo.AnchoX == 0 // logo.AltoY == 0) { UscActualizaMedidasEdit usc = ...; if (result == DialogResult.OK) { ... if (logo.Puntos.Count == 0) { this.MarcarPuntos(logo); } } } else { if (logo.Puntos.Count == 0) { this.MarcarPuntos(logo); } }` |
| Y los puntos solo se pueden marcar si la imagen del logotipo ya cargo. Si el arte no bajo, otra vez silencio: ni marca ni avisa. **IMPLEMENTADA** (aqui se dice el motivo) | alto | ninguno | `Unitam.UI/LogosSinContorno/UscLogosSinContorno.cs:186 — if (logo.Imagen != null) {` — sin rama `else`; y la carga que pudo fallar en `:113-119 — catch (Exception ex) { //MessageBox.Show(ex.Message); }` |
| Si ya hay puntos capturados, volver a pedir el marcado no hace nada: el contorno no se re-marca por accidente. **IMPLEMENTADA** | medio | ninguno | `Unitam.UI/LogosSinContorno/UscLogosSinContorno.cs:166 y :175 — if (logo.Puntos.Count == 0) { this.MarcarPuntos(logo); }` |
| Quien toco el logotipo queda anotado en un rastro que se acumula: `T` cuando se corrigieron las medidas a mano, `C` cuando se marco el contorno, separados por coma. **IMPLEMENTADA** | medio | ninguno | `Unitam.UI/LogosSinContorno/UscLogosSinContorno.cs:163-165 — logo.Fecha = DateTime.Now; logo.Usuario = this.MainForm.Usuario.ID; logo.Edicion = "T";` y `:195-202 — if (logo.Edicion == "") { logo.Edicion = "C"; } else { logo.Edicion += ",C"; }` |
| El pendiente de contornos se revisa por sucursal + ano + mes, no por rango libre de fechas, y arranca en la sucursal del usuario y el mes en curso. Es una cola mensual, no una consulta. **IMPLEMENTADA** | medio | ninguno | `Unitam.UI/LogosSinContorno/UscLogosSinContorno.cs:52-54` y `Unitam.DataEntities/LogosSinContorno/Spu_pvCatLogotiposContorno_Grd.cs:14-16 — AddParameter("pSucursal"); AddParameter("pAnio"); AddParameter("pMes");` |
| Corregir el ancho y el alto a mano exige confirmacion explicita y corre en transaccion; se guardan los dos juntos con el usuario que los cambio, nunca uno solo. **IMPLEMENTADA** | medio | ninguno | `Unitam.UI/LogosSinContorno/UscActualizaMedidasEdit.cs:46-58 — MessageBox.Show("¿Esta seguro que desea guardar?", ...); ... logo.AnchoX = this.uiAncho.GetValueAsDecimal(); logo.AltoY = this.uiAlto.GetValueAsDecimal(); this.Editor.ActualizaMedidasXY(repo,logo,this.MainForm.Usuario.ID);` y `Unitam.DataEntities/LogosSinContorno/Spu_MedidasXYLogo_Upd.cs:14-17` |

## Productividad de diseno  (3 reglas)

| Regla | Impacto | Qué falta para implementarla | Evidencia |
|---|---|---|---|
| El ciclo de vida de un logotipo se mide en cuatro hitos y un contador de dias: alta → imagen → envio → cobrado. Ese `Dias` es lo que la empresa usa para saber si diseno va al corriente. | medio | los tiempos objetivo por tipo de logotipo (cuantos dias es "a tiempo"); no los tenemos | `Unitam.Core/LogosDiseniadora/DTO/LogosDisItem.cs:18-22 — public DateTime FechaAlta ... FechaImagen ... FechaEnvio ... FechaCobrado ... public int Dias` leidos en `Unitam.Repositories/LogosDiseniadora/LogosDisRepository.cs:37-41` |
| La productividad se reporta en Pareto: por cada diseñadora y por cada tipo, el total, su porcentaje y el acumulado. El acumulado lo calcula el servidor, no la pantalla. | bajo | los stored `spu_LogosDiseniadora` y `Spu_LogosGeneral`; solo tenemos su firma | `Unitam.Core/LogosDiseniadora/DTO/ProdLogosItem.cs:13-16 — public int Dias; public int Total; public decimal Porcentaje; public decimal Acumulado;` y `Unitam.Repositories/LogosDiseniadora/LogosDisRepository.cs:66-67` |
| El reporte de diseno acepta varias sucursales a la vez (van como XML), a diferencia de la cola de contornos, que es de una sola. | bajo | ninguno | `Unitam.DataEntities/LogosDiseniadora/Spu_LogosDiseniadora.cs:16 — this.AddParameter("Sucursales", System.Data.DbType.Xml);` contra `Spu_pvCatLogotiposContorno_Grd.cs:14 — AddParameter("pSucursal");` |

## Defectos encontrados  (2 del ERP, ademas de los silencios ya listados arriba)

| Regla | Impacto | Qué falta para implementarla | Evidencia |
|---|---|---|---|
| **Defecto del ERP.** En el reporte de logos por diseñadora, quedarse sin sucursal avisa pero NO detiene: falta el `return`, asi que la consulta corre igual con el filtro vacio. El modulo Logotipos, con el mismo mensaje, si retorna. No se replica. | medio | ninguno | `Unitam.UI/LogosDiseniadora/UscLogosDiseniadora.cs:83-86 — if (this.uibarSucursal.EditValue == null // ...ToString() == "") { this.ShowMessage("Seleccione una sucursal"); }` sin `return`, contra `Unitam.UI/Logotipos/UscLogotipos.cs:182-184` que si lo trae |
| **Defecto del ERP.** Las solicitudes y los pedidos se emparejan con el logotipo concatenando la clave dentro de un filtro de texto, sin escaparla. Una clave con apostrofo rompe el emparejado o trae renglones de otro logotipo. Hoy ninguna clave real lo trae, pero el formato de clave no lo impide. **IMPLEMENTADA** (aqui la clave se valida antes de usarse) | bajo | ninguno | `Unitam.Repositories/Logotipos/LogotiposRepository.cs:66 — this.dtSolicitudes.Select($"cve_logo = '{ logotipo.IdLogotipo}'");` y `:93` la misma forma |

## Huecos declarados

Lo que NO se puede cerrar leyendo este grupo de modulos:

1. **Los stored del modulo Logotipos no estan en el checkout.** `Unitam.Repositories/Logotipos/LogotiposRepository.cs:20 y :108` usan
   `DataEntities.Logos.Spu_Logotipos_Grd` y `Spu_Logotipos_Upd`, pero la carpeta
   `Unitam.DataEntities/Logos` no existe. Sin ellos no se sabe que hace exactamente cada uno de
   los doce codigos de dos letras del lado del servidor, ni que filtra el parametro de perfil.
2. **El catalogo de perfiles.** Los numeros 1, 11 y 18 estan literales en el codigo y se pueden
   replicar como puerta, pero no sabemos que puesto es cada uno. No se inventa el nombre.
3. **El significado de la letra final de la clave.** En el indice real 6 710 de 26 859 claves son
   una clave base mas una letra, y la base tambien existe en el indice (6 556 de ellas con la
   descripcion identica). El ERP recodifica un logotipo a partir de otro
   (`Unitam.Core/SolicitudLogotipos/Models/LogosModel.cs:238 — RecodificarLogo(string cveLogo, ...)`),
   lo que explicaria el sufijo, pero **en ningun lado del codigo esta escrita esa convencion de
   nombre**. Aqui se agrupan las claves parecidas y se avisa que se parecen; NO se afirma por que.
4. **`frecuencia`** (cuantas veces se uso un logotipo) existe en el ERP y no esta en el indice de
   la plataforma.
5. **`Girado`, `id_personalizado` e `IdTamano`** viajan en el renglon del catalogo
   (`Unitam.Repositories/Pedidos/LogotiposRepository.cs:47-50`) y se copian a la partida sin que
   ningun codigo leido los interprete. Su significado sigue abierto.
6. **La regla de negocio del estado ANTIGUO.** El ERP lo nombra pero no decide en codigo si un
   logotipo ANTIGUO se cobra al reutilizarse. Hay que preguntarlo.

## Lo que esto le destapa a la plataforma

Medido contra el indice real (`src/lib/logos-norte.ts`, 26 859 logotipos), no contra suposiciones:

- **9 592 logotipos (36 %) no traen nombre de cliente.** `logosDeCliente()` de
  `logos-busqueda.ts` nunca los va a alcanzar: para mas de un tercio del catalogo el primer
  camino del mostrador esta cerrado y la pantalla no lo dice.
- **6 710 claves (25 %) tienen hermana.** Son clave base + letra, con la base tambien en el
  indice; 6 556 de ellas repiten la descripcion palabra por palabra. La busqueda actual las
  devuelve como resultados independientes: quien busca "FERRETERIA JIMENEZ" ve dos renglones
  con el mismo texto y ninguna forma de distinguirlos mas que la clave.
- **45 claves no empiezan con `LN`** en un indice rotulado "Sucursal Norte" (`LG…`, `VIN…`,
  `CR…`, y una sin prefijo). El ERP prohibe usar un logotipo de otra sucursal
  (`reglas-del-erp.md`, ya IMPLEMENTADA en `medidas-aro.ts`), pero esa regla compara el campo de
  sucursal — que el indice de la plataforma no tiene. El prefijo es el unico indicio disponible.
- **El estado de cobro del logotipo no existe en la plataforma.** `digitalizacion.ts` cobra por
  logotipo × tamaño sin preguntar si ese logotipo ya venia cobrado (`Cobrado = "S"`) o es
  ANTIGUO. Es la unica regla de este grupo que mueve dinero.
