# Reglas del ERP: Arreglos, Descuentos, Vinil y Serigrafia

Extraidas el 2026-09-14 del SVN `UnitamCode` por lectura directa del codigo de cuatro modulos
que nadie habia leido: `Unitam.UI/Arreglos`, `Unitam.UI/SolicitudDesctos`, `Unitam.UI/Vinil`,
`Unitam.UI/Serigrafia` y sus capas hermanas en `Unitam.Core/`, `Unitam.Repositories/` y
`Unitam.DataEntities/`. **31 reglas**, todas con archivo y linea.

Continua `reglas-del-erp.md` y usa su mismo formato. `Qué falta para implementarla` dice
**ninguno** cuando la regla se puede hacer ya. Las marcadas IMPLEMENTADA viven en
`src/lib/arreglos-descuentos.ts` y estan cubiertas por `evals/datos/reglas-arreglos-descuentos.ts`.

## El hallazgo que importa

**El ERP no le pone precio a ningun arreglo.** Se fue a buscar la fuente de los $120 de
`CARGO_RECORTE_MANGA` al unico modulo que podia tenerla, y el catalogo de arreglos guarda cuatro
campos: codigo, descripcion, operacion y **tiempo en minutos**. No hay columna de precio, ni de
costo, ni de lista. El modulo Arreglos entero sirve para pagarle destajo a quien cose, no para
cobrarle al cliente. **Los $120 siguen siendo DEMO y ahora se sabe por que: no existen alla.**

De paso se cierra el hueco #9 de `datos-reales/MASTER-DATOS-REALES.md` («Significado de `MC` en
las partidas del pedido»): **MC = Manga Corta**. El seguimiento de arreglos cuenta `PrendasMC`,
`MC` y `PropMC` en la misma fila que Cintas y Parches, y `EditorPedido.cs:1490` usa `PermiteMC`
junto a `TodoMangaCorta`.

## Arreglos  (12 reglas)

| Regla | Impacto | Qué falta para implementarla | Evidencia |
|---|---|---|---|
| El catalogo de arreglos NO tiene precio. Sus cuatro campos son codigo, descripcion, operacion y tiempo, y el tiempo son minutos estandar de mano de obra. El arreglo se mide en minutos, no en pesos: el modulo existe para pagar destajo, no para cobrar. **IMPLEMENTADA** (como brecha declarada: `precioArregloDelErp()` devuelve `null` siempre) | alto | la tarifa a cliente de cada arreglo; NO esta en el ERP leido. Mientras no aparezca, `CARGO_RECORTE_MANGA` = $120 sigue siendo DEMO | `Unitam.Core/Arreglos/DTO/CatArreglo.cs:11-15 — public string Codigo; public string Descripcion; public int Operacion; public decimal Tiempo;` y `Unitam.UI/Arreglos/UscEditaCatArreglo.cs:75-80` |
| Los arreglos que el ERP mide son exactamente tres: **cintas, manga corta (MC) y parches**. De cada uno lleva aparte el conteo de prendas propiedad del cliente (PropCinta, PropMC, PropParches). La plataforma hoy solo conoce el recorte de manga. **IMPLEMENTADA** | alto | ninguno | `Unitam.Core/Arreglos/DTO/SeguimientoArreglos.cs:13-21 — PrendasC, Cintas, PropCinta, PrendasMC, MC, PropMC, PrendasParches, Parches, PropParches` y `Unitam.Core/Arreglos/DTO/DetalleSeguimiento.cs:18-29` |
| `MC` en las partidas del pedido significa **Manga Corta** (cierra el hueco #9 de datos-reales). El seguimiento de arreglos lo cuenta junto a cintas y parches, y el pedido lo marca con `PermiteMC` / `TodoMangaCorta`. **IMPLEMENTADA** | alto | ninguno | `Unitam.Core/Arreglos/DTO/SeguimientoArreglos.cs:16-18` con `Unitam.Core/Pedidos/Models/EditorPedido.cs:1490 — .PermiteMC == 1 && TodoMangaCorta` |
| El destajo semanal se propone siempre sobre la semana que YA cerro: de lunes a viernes de la semana pasada. La cuenta es `hoy.AddDays(diaDeLaSemana * -1 - 6)` a `hoy.AddDays(diaDeLaSemana * -1 - 2)`, identica en los tres modulos que pagan destajo. Nunca se paga la semana en curso. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Arreglos/UscArreglos.cs:69-76 — fechainicial.AddDays(((int)DateTime.Today.DayOfWeek * (-1) - 6))`; identico en `Unitam.UI/Serigrafia/UscSerigrafia.cs:51-56` y `Unitam.UI/Serigrafia/Destajo/Destajo.cs:26-31` |
| El codigo del arreglo se congela al darlo de alta: actualizar solo manda descripcion, operacion y tiempo; el codigo viaja unicamente en el alta. **IMPLEMENTADA** | medio | ninguno | `Unitam.UI/Arreglos/UscEditaCatArreglo.cs:75-80` (actualiza no toca Codigo) contra `:112-119` (agregar si lo manda); `Unitam.DataEntities/Arreglos/Usp_ActualizaCatarre.cs:14-18` contra `Usp_AgregaCatArre.cs:14-17` |
| **Defecto del ERP.** El alta y la edicion del catalogo no validan nada: convierten el texto a numero de golpe con `Convert.ToInt32` / `Convert.ToDecimal`. Un campo vacio o con letras revienta la pantalla con excepcion no manejada, antes de abrir la transaccion. Lo mismo en el fuera de estandar. La plataforma lo traduce a un mensaje en vez de a una caida. **IMPLEMENTADA** (como validacion) | medio | ninguno | `Unitam.UI/Arreglos/UscEditaCatArreglo.cs:78-79 y :116-117 — Convert.ToInt32(this.textEdit3.Text)`; `Unitam.UI/Arreglos/UscFueraEstandar.cs:62 — Convert.ToInt32(textEdit2.Text)` |
| Un arreglo se puede guardar con tiempo cero: la pantalla arranca con "0.0" y no lo impide. Pero un arreglo en cero minutos le paga cero a quien lo cose. **IMPLEMENTADA** (se guarda, pero con aviso) | medio | ninguno | `Unitam.UI/Arreglos/UscEditaCatArreglo.cs:121-128 — this.textEdit4.Text = "0.0"` |
| El fuera de estandar registra fecha, empleado, minutos y motivo de catalogo, y queda firmado con la **nomina del usuario que lo captura** (`qins`): el tiempo que no fue produccion tiene dueño. | medio | catalogo de motivos de arreglos (`Usp_ObtieneMotivosArreglos`) y padron de empleados del area (`Usp_ObtieneEmpleadosArreglos`); no los tenemos en datos-reales | `Unitam.UI/Arreglos/UscFueraEstandar.cs:60-67 — this.repo.GeneraFueraEstandar(fecha, empleado, minutos, motivo, Convert.ToInt32(MainForm.Usuario.Nomina))` y `Unitam.DataEntities/Arreglos/Usp_ArrGuardaFueraEstandar.cs:14-18` |
| **Defecto del ERP.** El fuera de estandar se borra sin dejar rastro: el procedimiento de baja solo recibe el id, no quien ni cuando, justo al reves del alta, que si firma con la nomina. Borrar minutos fuera de estandar cambia la eficiencia de alguien y nadie sabe quien lo hizo. | medio | ninguno para detectarlo; para arreglarlo hace falta que la baja tambien firme | `Unitam.DataEntities/Arreglos/Usp_EliminaFueraEstArr.cs:14 — AddParameter("idFuera")` contra `Usp_ArrGuardaFueraEstandar.cs:18 — AddParameter("qins")` |
| **Diferencia con serigrafia.** Guardar el destajo de arreglos manda TODOS los renglones cargados en la reja, sin filtrar por marcado; serigrafia solo manda los seleccionados. Mismo boton, dos comportamientos. **IMPLEMENTADA** (la plataforma usa el criterio de serigrafia: solo lo marcado) | medio | ninguno | `Unitam.Core/Arreglos/Model/ModelArreglo.cs:92 — foreach (Picking.DTO.Destajo e in this.destajoArr)` contra `Unitam.Core/Serigrafia/Destajo/Models/serigrafiaModel.cs:31 — .Where(x => x.seleccionado == true)` |
| El destajo guardado lleva eficiencia y monto **dia por dia** (lunes a domingo) por empleado y turno, en un XML de un solo golpe. El pago no es un total semanal: es siete numeros. | medio | catalogo de operarios y turnos del area de arreglos; no lo tenemos | `Unitam.Core/Arreglos/Model/ModelArreglo.cs:95-115 — XAttribute eficienciaL/destajoL ... eficienciaD/destajoD, turno, tipo, num_nomina` |
| Guardar destajo, guardar fuera de estandar y eliminar fuera de estandar SIEMPRE piden confirmacion Si/No y corren dentro de transaccion con rollback: o queda entero o no queda nada. | medio | ninguno para el patron | `Unitam.UI/Arreglos/UscArreglos.cs:96-122` (destajo), `:159-190` (eliminar), `Unitam.UI/Arreglos/UscFueraEstandar.cs:51-83` (fuera de estandar) |

**BRECHA DECLARADA (Arreglos).** La capa de persistencia del modulo,
`Unitam.Repositories.Arreglo.ArregloRepository`, **no existe en la copia de trabajo leida**: la UI
la instancia (`Unitam.UI/Arreglos/UscArreglos.cs:29 y :67`) pero no hay ningun archivo que declare
esa clase en toda la solucion. Solo se pudieron leer la interfaz
(`Unitam.Core/Arreglos/Repository/IArreglo.cs:9-36`) y los 13 procedimientos de
`Unitam.DataEntities/Arreglos/`. Todo lo que ocurra dentro de esos procedimientos —incluido el
mapeo de columnas del seguimiento y el calculo real de la eficiencia— queda sin leer.

## SolicitudDesctos  (12 reglas)

| Regla | Impacto | Qué falta para implementarla | Evidencia |
|---|---|---|---|
| El descuento NO es un campo que se teclea: es una solicitud con ciclo propio. Estado 101 = solicitada, 102 = autorizada, y de ahi se genera. Las acciones viajan como codigo: 1 autorizar, 2 rechazar, 3 generar. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/SolicitudDesctos/UscSolDesctos.cs:212 (ActualizaSol(1)), :220 (2), :230 (3)`; `Unitam.Core/SolicitudDesctos/Models/SolDesctosEditor.cs:47 y :51 — x.idEstatus == 101 / == 102` |
| Autorizar y rechazar solo operan sobre solicitudes en 101; generar solo sobre las que estan en 102. Una solicitud marcada en otro estado se descarta **en silencio**. **IMPLEMENTADA** (se descarta igual, pero se dice cuantas y por que) | alto | ninguno | `Unitam.Core/SolicitudDesctos/Models/SolDesctosEditor.cs:44-52 — marca = this.soldesctos.FindAll(x => x.Marcar && x.idEstatus == 101)` |
| **Por omision nadie autoriza.** Los botones nacen apagados y solo se encienden si el perfil coincide: autorizar y rechazar son de los perfiles 1 y 14; generar es de los perfiles 1, 9 y 32. Los dos padrones son distintos: quien autoriza no necesariamente genera. **IMPLEMENTADA** (negacion por omision: sin perfil, perfil nulo o perfil desconocido, la respuesta es NO) | alto | catalogo de perfiles de usuario con su id (que es el perfil 1, el 9, el 14 y el 32); no lo tenemos en datos-reales | `Unitam.UI/SolicitudDesctos/UscSolDesctos.cs:47-54 — if (IdPerfil == 1 // IdPerfil == 14) { uiAutorizar.Enabled = true; uiRechazar.Enabled = true; }` y `:56-60 — if (IdPerfil == 1 // IdPerfil == 9 // IdPerfil == 32) { uiGenerar.Enabled = true; }` |
| Un descuento esta siempre atado a un documento y a una persona: la solicitud trae sucursal, agente, cliente, nomina, documento (factura) y monto. Sin documento no se concilia; sin nomina no se le carga a nadie. **IMPLEMENTADA** | alto | ninguno | `Unitam.Repositories/SolicitudDesctos/SolDesctosRepository.cs:44-56 — item.Documento, item.Monto, item.Cliente = dr.GetValue("cve_cte"), item.Nomina = dr.GetValue("codemp")` |
| Cada solicitud arrastra su bitacora de estatus: fecha, estatus, clave y nombre del usuario que la movio. Quien autorizo y cuando queda escrito. **IMPLEMENTADA** (y se exige: estado 102 sin firma en bitacora NO cuenta como autorizado) | alto | ninguno para la estructura; falta el catalogo de nombres de estatus que devuelve el servidor | `Unitam.Repositories/SolicitudDesctos/SolDesctosRepository.cs:63-75` y `Unitam.Core/SolicitudDesctos/DTO/SolDesctoEstItem.cs:11-14 — Fecha, Estatus, Usuario, NombreUsuario` |
| Una solicitud solo se puede reasignar (menu Cambiar) mientras sigue pendiente en 101. Una vez autorizada o rechazada el menu desaparece. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/SolicitudDesctos/UscSolDesctos.cs:262-265 — if (item.idEstatus == 101 && this.uiActualizar.Enabled) { this.popCambiar.Visibility = Always; }` |
| El filtro por defecto depende del rol: el puesto "22" abre en pendientes (101); los perfiles 9 y 32 abren en autorizadas (102); a cualquier otro NO se le corre busqueda automatica y la pantalla abre vacia. | alto | catalogo de puestos (que es el "22") y de perfiles; no los tenemos | `Unitam.UI/SolicitudDesctos/UscSolDesctos.cs:73-95 — if (Usuario.Puesto == "22") { EstSel = 101; } else { if (IdPerfil == 9 // IdPerfil == 32) { EstSel = 102; } } ... if (EstSel != 0) { this.Search(); }` |
| **Defecto del ERP.** El menu Cambiar valida `item.Cliente != "" \|\| item.Cliente != null`: una condicion que siempre es verdadera (si el cliente es vacio, no es nulo; si es nulo, no es vacio). Abre el formulario de reasignacion aunque la solicitud no traiga cliente. | alto | ninguno para detectarlo; la plataforma exige cliente antes de reasignar | `Unitam.UI/SolicitudDesctos/UscSolDesctos.cs:238 — if (item.Cliente != "" // item.Cliente != null)` |
| **Defecto del ERP.** El campo `Parcialidad` de la solicitud se llena con la columna `iva` del procedimiento. Un campo que se llama parcialidad y guarda un impuesto: cualquiera de los dos nombres esta mal y no se puede saber cual sin ver el procedimiento. | alto | la definicion de `Spu_SolDesctos_Sel` (que devuelve realmente la columna `iva`); no la tenemos | `Unitam.Repositories/SolicitudDesctos/SolDesctosRepository.cs:54 — item.Parcialidad = dr.GetValue("iva", 0);` contra `Unitam.Core/SolicitudDesctos/DTO/SolDesctosItem.cs:24 — public int Parcialidad` |
| **Defecto del ERP.** Autorizar, rechazar y generar siempre avisan "Accion realizada", aunque no se haya marcado nada o aunque todo lo marcado estuviera en el estado equivocado. La persona cree que autorizo y no autorizo. **IMPLEMENTADA** (el motivo dice cuantas proceden y cuantas quedaron fuera) | alto | ninguno | `Unitam.UI/SolicitudDesctos/UscSolDesctos.cs:208-215 — this.Editor.ActualizaSol(1); this.ShowMessage("Acción realizada");` sin revisar el resultado |
| Antes de leer las marcas, las tres acciones cierran el editor de la reja (`CloseEditor()`), para que el ultimo clic en una casilla no se pierda sin guardar. | medio | ninguno | `Unitam.UI/SolicitudDesctos/UscSolDesctos.cs:210, :218, :228 — this.uiGVSolDesctos.CloseEditor();` |
| La busqueda siempre se acota por año y mes (arranca en el mes en curso) y nunca trae el historico completo; el estatus 0 significa "todos". El combo de años ofrece el proximo y diez hacia atras. | medio | ninguno | `Unitam.UI/SolicitudDesctos/UscSolDesctos.cs:42-43, :146-152, :168-181` y `Unitam.DataEntities/SolicitudDesctos/Spu_SolDesctos_Sel.cs:14-17 — Año, Mes, Estatus, Usuario` |

**BRECHA DECLARADA (Descuentos).** El modulo **no captura** la solicitud: solo la autoriza. El alta
se levanta desde el formulario de prendas dañadas con `Tipo = 3`, y la reasignacion lo reabre con
`Tipo = 4` (`Unitam.UI/SolicitudDesctos/UscSolDesctos.cs:199-206` y `:235-249`). Que campos exige
ese formulario, que reglas aplica al monto y si el porcentaje de descuento se captura ahi o lo
calcula el servidor, no se puede saber desde estos cuatro modulos: vive en `PrendasDañadas`. Es el
siguiente modulo a auditar si se quiere cerrar el descuento de punta a punta, junto con el
`Spu_SolDesctos_Actualiza`, que es quien decide de verdad si el descuento se aplica
(`Unitam.DataEntities/SolicitudDesctos/Spu_SolDesctos_Actualiza.cs:14-16`).

## Vinil  (4 reglas)

| Regla | Impacto | Qué falta para implementarla | Evidencia |
|---|---|---|---|
| El vinil se produce por un **Diseñador** y se mide de fecha de impresion a fecha de termino. Cuando la trabajadora levanta el pedido en mostrador ese vinil todavia no existe: esta en una cola de diseño. Prometer fecha sin eso es prometer a ciegas. **IMPLEMENTADA** (aviso "todavia en cola de diseño" mientras esta pendiente) | alto | el tiempo real de cola del area de vinil; no lo tenemos. Sin el, la plataforma avisa que hay cola pero no puede decir cuanto tarda | `Unitam.Core/Vinil/DTO/RptVinil.cs:11-20 — Pedido, Nombre, Descripcion, Cantidad, FechaImpresion, FechaTermina, Diseniador, Estatus, Sucursal` |
| El vinil solo tiene **dos** estados: Pendiente (circulo rojo) y Terminado (circulo verde). No hay estados intermedios, ni cancelado, ni en proceso. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Vinil/UscRptVinil.cs:143-152 — if (item.Estatus == "Pendiente") { icons8_filled_circle_red_16 } else { if (item.Estatus == "Terminado") { icons8_filled_circle_green_16 } }` |
| El tablero de vinil nunca queda vacio: si se apaga la ultima casilla, el ERP enciende la otra sola. El filtro viaja como 0 = solo pendientes, 1 = solo terminados, 2 = ambos. **IMPLEMENTADA** | medio | ninguno | `Unitam.UI/Vinil/UscRptVinil.cs:60-71` (los tres codigos) y `:91-109 — if (uibarCheckPend.Checked == false && uibarCheckTerm.Checked == false) { uibarCheckTerm.Checked = true; }` |
| El reporte de vinil no trae ni un campo de dinero: cantidad, fechas, diseñador, estatus y sucursal. El precio del vinil sale de la lista de precios por tamaño, no de produccion. Y la consulta corre asincrona con timeout de 300 segundos: es una consulta pesada, no se puede pedir en linea al levantar un pedido. | medio | ninguno para la conclusion; el precio ya lo tenemos en `datos-reales` (Vinil es una de las 7 tecnicas reales) | `Unitam.Core/Vinil/DTO/RptVinil.cs:11-20` (sin campo de precio) y `Unitam.Repositories/Vinil/Vinil.cs:24 — await this.GetDataTableTimeAsync(sp, 300)` |

## Serigrafia  (5 reglas)

| Regla | Impacto | Qué falta para implementarla | Evidencia |
|---|---|---|---|
| **Serigrafia no se vende: se produce.** Ninguna de las 7 tecnicas reales de la lista de precios se llama Serigrafia —son Bordado, Bordado con Aplicacion, Bordado dry action, Gorra, Impreso, Parche y Vinil—. Serigrafia es el departamento por donde pasa el pedido (estatus I1 / SS), y su modulo no tiene un solo catalogo de venta. Lo que el cliente compra se llama **Impreso**. **IMPLEMENTADA** (la plataforma no ofrece "Serigrafia" como tecnica) | alto | ninguno | `datos-reales/derivados/tamanos-logotipos-precios.json` (7 tipos, ninguno Serigrafia) y `datos-reales/MASTER-DATOS-REALES.md` (estatus `I1` ENTRO A SERIGRAFIA / `SS` SALIO DE SERIGRAFIA) contra `Unitam.UI/Serigrafia/*`, que solo paga destajo |
| El destajo de serigrafia usa **tres tarifas distintas por operario**: impresion chica, impresion grande y muestra. La formula es `redondear(chicas × tarifa chica, 2) + redondear(grandes × tarifa grande, 2) + redondear(muestras × tarifa muestra, 2)`: se redondea CADA concepto antes de sumar, no el total. **IMPLEMENTADA** | alto | las tarifas reales por operario (vienen de `Usp_ObtieneEmpleadosSerigrafia`: `precioximpchico`, `precioximpgrande`, `precioxMuestra`); no las tenemos, y son por trabajador, no una sola para todos | `Unitam.UI/Serigrafia/Destajo/UscGridDestajoSeri.cs:77 — query.destajo = Math.Round((query.impresioneschicas * query.precioXImpchico),2) + Math.Round((query.impresionesgrandes * query.precioXImpgrande),2) + Math.Round((query.muestras * query.precioXMuestra),2);` y `Unitam.Core/Serigrafia/Destajo/DTO/EmpleadosSeri.cs:15-20` |
| **Defecto del ERP — dinero mal pagado.** El calculo del lider (`CalculaInfLider`) suma al lider **dos veces**: una en el recorrido de todos los seleccionados (que no excluye al lider) y otra en el recorrido de los lideres. Ademas toma la tarifa de "otros" del **primer no-lider que encuentre** en la lista, sea quien sea, y si no hay ningun lider o ningun no-lider cargado revienta con referencia nula. El destajo del lider sale mal con tarifa ajena. | alto | ninguno para detectarlo; para replicar el pago correcto hace falta la regla real de como se le paga al lider, que no esta en el codigo | `Unitam.UI/Serigrafia/Destajo/UscGridDestajoSeri.cs:81-108 — var otros = (from a in this.mo.Emp where a.lider == 0 select a).FirstOrDefault(); ... foreach (... Where(x => x.seleccionado==true)) { dest += ... } foreach (... Where(x => x.lider == 1)) { dest += ... }` |
| Del tablero de destajo solo se guarda lo **marcado**, y un operario marcado como ayudante entra **desmarcado** por omision; el resto entra marcado. Una cantidad negativa se rechaza en la reja con "CANTIDAD NO DEBE SER MENOR A 0". **IMPLEMENTADA** | medio | ninguno | `Unitam.Core/Serigrafia/Destajo/Models/serigrafiaModel.cs:31 — .Where(x => x.seleccionado == true)`; `Unitam.Repositories/Serigrafia/Serigrafiarepositorie.cs:30 — s.seleccionado = dr.GetValue("esayudante", 0) >= 1 ? false : true;`; `Unitam.UI/Serigrafia/Destajo/UscGridDestajoSeri.cs:39-43` |
| El seguimiento de serigrafia mide **dos relojes por pedido** —dias desde la impresion (`DiasI`) y dias dentro de serigrafia (`DiasS`)— y cuenta prendas y logos por separado. El pago se cuenta por **logo puesto**, no por prenda: un pedido de 40 playeras con dos logos son 80 piezas de trabajo, no 40. | medio | los dos relojes reales por pedido (vienen de `Usp_ObtienePedidosSeguimientoSerigrafia`); no los tenemos | `Unitam.Core/Serigrafia/Seguimiento/DTO/DetalleSeguimiento.cs:16-21 — CtdPrendas, CtdLogos, DiasI, DiasS` y `Unitam.Core/Serigrafia/Seguimiento/DTO/PagoSer.cs:15-17 — Cve_Logo, DescripcionLogo, Cantidad`; mapeo en `Unitam.Repositories/Serigrafia/SeguimientoSe.cs:47-77` |

## Huecos declarados de este grupo

1. **El precio a cliente de cualquier arreglo** (cinta, recorte de manga, parche). No esta en el
   ERP: su catalogo mide minutos, no pesos. `CARGO_RECORTE_MANGA` = $120 sigue siendo DEMO.
2. **`Unitam.Repositories.Arreglo.ArregloRepository` no existe en la copia de trabajo.** Se leyeron
   la interfaz y los 13 procedimientos; el mapeo de columnas y el calculo de eficiencia, no.
3. **El alta de la solicitud de descuento vive en `PrendasDañadas`** (`Tipo = 3` / `Tipo = 4`), no
   en `SolicitudDesctos`. Que campos exige y quien calcula el porcentaje, sin leer.
4. **Catalogos de perfiles y puestos de usuario.** Se conocen los numeros que el codigo compara
   (perfiles 1, 9, 14, 32; puesto "22") pero no que cargo es cada uno.
5. **Tarifas de destajo por operario** en serigrafia y **tabla de operarios y turnos** en arreglos.
6. **Catalogo de motivos de fuera de estandar** y padron de empleados del area de arreglos.
7. **Semantica de `Parcialidad`** en la solicitud de descuento: se llena con la columna `iva`.
8. **Tiempo de cola real del area de vinil**, que es lo unico que permitiria prometer fecha.
9. **Como se le paga al lider de serigrafia.** El codigo actual esta mal; la regla correcta no esta
   escrita en ningun lado del ERP leido.
