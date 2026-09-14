# Reglas del ERP: Prospectos, Domicilios y ConsultaArticulo

Extraidas el 2026-09-14 del codigo fuente del ERP (`NT-ventas`) por lectura directa de tres
modulos que **nadie habia abierto**: `Unitam.UI/Prospectos`, `Unitam.UI/Domicilios` y
`Unitam.UI/ConsultaArticulo`, mas sus capas hermanas en `Unitam.Core`,
`Unitam.Repositories` y `Unitam.DataEntities`.

**46 reglas.** Mismo formato que `reglas-del-erp.md`: cada una trae archivo y linea del ERP.
`Que falta para implementarla` dice que hace falta para traerla aqui; **ninguno** significa
que se puede hacer ya. Las marcadas IMPLEMENTADA ya viven en `src/lib/prospecto-domicilio.ts`.

Las rutas son relativas a `C:/Users/SISTEMAS 11/Documents/NT-ventas`.

---

## Por que se leyeron estos tres modulos

Tres huecos concretos de la plataforma:

1. **Prospectos.** `src/lib/cotizacion.ts` define `Prospecto` con tres campos de texto libre
   (nombre, contacto, telefono), deducidos de la pantalla de cotizaciones. El modulo propio
   de prospectos nunca se leyo. Al leerlo aparece que **eso no es un prospecto**: un
   prospecto es un registro con ID, sucursal asignada, agente asignado, canal de contacto,
   bitacora de seguimiento y ciclo de vida propio, y la cotizacion **lo elige de un
   buscador**; no lo captura.
2. **Domicilios.** La auditoria anterior vio la referencia en `UscClientesEdit.cs:547` sin el
   modulo descargado e implemento los destinos de envio desde el repositorio de **otro**
   modulo. Ya esta descargado: los campos que exige la pantalla son otros.
3. **ConsultaArticulo.** Como se busca un articulo en el ERP, que es el corazon del paso 2.

---

## Prospectos — que es, que se le captura, como se convierte en cliente  (24 reglas)

| Regla | Impacto | Qué falta para implementarla | Evidencia |
|---|---|---|---|
| Un prospecto NO es texto libre. Es un registro con ID propio (entero autogenerado), sucursal asignada, agente asignado y canal de contacto, dado de alta en su propio modulo. La cotizacion lo **selecciona de un buscador**, no lo teclea: la pantalla guarda el objeto entero (`businessObject.Prospecto = item`) y el error de validacion dice "Seleccione el prospecto", no "capture". **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Cotizaciones/UscCotizacionesEdit.cs:375-390` y `:471-474 — sbErrores.AppendLine("Seleccione el prospecto")`; `Unitam.Core/Prospectos/ProspectoSel.cs:46-81` |
| El alta de prospecto exige cinco campos, siempre: canal de contacto, nombre del prospecto, ciudad, estado y sucursal asignada. Direccion, colonia, C.P., RFC, contacto y notas son opcionales. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Prospectos/UscProspectosEdit.cs:80-84 — DXValidatorHelper.SetNotEmptyRule(..., this.uiCanalContacto); ... this.uiNombre); ... this.uiCiudad); ... this.uiEstado); ... this.uiSucursal);` |
| El agente que lo va a atender es obligatorio para todo el mundo **menos** mercadotecnia (puesto 23), call center (24), el puesto 03 y el usuario de venta en linea: a esos ni se les muestra el campo. Es la regla que decide quien queda responsable del seguimiento. **IMPLEMENTADA** | alto | catalogo de puestos con su clave (23, 24, 03, 01, 04, 05); no lo tenemos en datos-reales | `Unitam.UI/Prospectos/UscProspectosEdit.cs:100-107 — if (Puesto != "23" && != "24" && Usuario.ID != "WEBVTALINEA2" && != "03") { SetNotEmptyRule(..., this.uiAgente); this.uiAgente.Visible = true; this.uiPrioridad.Visible = false; }` |
| La prioridad es al reves: obligatoria solo para mercadotecnia (23), call center (24) y el usuario de venta en linea; a la sucursal ni se le muestra. Prioridad y agente son excluyentes en pantalla. **IMPLEMENTADA** | medio | catalogo de prioridades (spu_pvProspectos ListarPrioridades); no lo tenemos | `Unitam.UI/Prospectos/UscProspectosEdit.cs:85-88` y `:104-106 — this.uiPrioridad.Visible = false;` |
| Si en el alta se va a agendar visita, se exige **al menos uno** de los tres datos de contacto: telefono, celular o correo. El mensaje del ERP es literal: "Capture por lo menos un teléfono o un correo". Sin visita agendada, ninguno es obligatorio. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Prospectos/UscProspectosEdit.cs:108-113` (la lista de controles) y `:272-277 — DXValidatorHelper.SetAtLeastOneIsNotEmptyRule(this.dxValidationProvider1, controls, "Capture por lo menos un teléfono o un correo");` |
| El canal de contacto no se puede cambiar al editar un prospecto existente. Por donde entro el cliente es dato historico, no un campo. **IMPLEMENTADA** | medio | ninguno | `Unitam.UI/Prospectos/UscProspectosEdit.cs:175 — this.uiCanalContacto.Enabled = false;` |
| Un prospecto que NO nacio de prospeccion directa (origen 1) ni de call center (origen 12) queda casi congelado para la sucursal: solo se le pueden tocar correo y telefono. Nombre, direccion, colonia, C.P., ciudad, estado, sucursal, notas, RFC, coordenadas, fecha de visita y lineas de interes quedan bloqueados. Mercadotecnia (23), call center (24) y el puesto 03 se exceptuan. **IMPLEMENTADA** | alto | catalogo de origenes de prospecto con su id (1 = prospeccion directa, 11 = visita, 12 = call center); no lo tenemos en datos-reales | `Unitam.UI/Prospectos/UscProspectosEdit.cs:178-199 — if (Puesto != "23" && != "24" && != "03" && (item.IdOrigen != 1 && item.IdOrigen != 12)) { this.uiCiudad.Enabled = false; ... this.uiRFC.Enabled = false; }` |
| Abrir un prospecto todavia no visto (estatus 0) lo marca como visto en el acto, en su propia transaccion, antes de mostrar nada. Mercadotecnia y call center no lo marcan: ellos capturan, no atienden. | medio | catalogo de estatus del prospecto (que significa 0 y cual sigue); no lo tenemos | `Unitam.UI/Prospectos/UscProspectosEdit.cs:143-147 — if (item.EstatusProspecto == 0 && Puesto != "23" && Puesto != "24") { this.CambiarEstatus(this.ItemToEdit.Value); }` y `:288-305` |
| Los campos de visita (fecha, hora, coordenadas) solo se habilitan cuando el canal de contacto es el 11; con cualquier otro se limpian y se apagan. | medio | catalogo de origenes con su id (cual es el 11); no lo tenemos | `Unitam.UI/Prospectos/UscProspectosEdit.cs:205-213 — if (this.uiCanalContacto.EditValue.ToString() != "11") { this.uiFechaVisita.Text = ""; ... this.uiTxtCoordenadas.Enabled = false; }` |
| Un vendedor de sucursal (puestos 04 y 05) no elige nada: canal de contacto fijo en prospeccion directa, sucursal fija en la suya y agente fijo en el mismo, los tres bloqueados. Es el caso normal en mostrador. **IMPLEMENTADA** | alto | catalogo de puestos con su clave (04 y 05 = vendedor de sucursal); no lo tenemos | `Unitam.UI/Prospectos/UscProspectosEdit.cs:240-249 — else if (this.EsPuestoVendedorSucursal) { this.uiCanalContacto.EditValue = 1; this.uiCanalContacto.Enabled = false; this.uiSucursal.EditValue = this.MainForm.Sucursal.IdSucursal; ... }` y `:61-64` |
| Dar de alta un prospecto **desde la cotizacion** deja los mismos tres campos bloqueados: canal 1, la sucursal de la tienda y el agente que esta cotizando. La cotizacion y el prospecto nacen pegados al mismo vendedor. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Prospectos/UscProspectosEdit.cs:218-228 — if (this.DesdeCotizaciones) { this.uiCanalContacto.EditValue = 1; this.uiCanalContacto.Enabled = false; ... this.uiAgente.EditValue = this.AgenteCotizaciones; }` |
| Las lineas de interes son un catalogo de seleccion multiple y se guardan concatenadas con `"; "` en un solo campo de texto. Es el mismo vocabulario que la columna "Tipo de producto" del reporte de Clientes Existentes Pedidos, a proposito: lo que pide el prospecto y lo que compra ya como cliente se llaman igual. **IMPLEMENTADA** (la forma de guardado y de lectura; el catalogo no) | medio | catalogo de lineas de interes (spu_pvLineasInteres_Lkp); no lo tenemos en datos-reales | `Unitam.UI/Prospectos/UscProspectosEdit.cs:380-388` y `:420-433 — return string.Join("; ", SepararLineas(valor));`; `Unitam.Core/Prospectos/ProspectoInsUpd.cs:31-36` |
| Lo que el prospecto pidio viaja en el correo de asignacion al vendedor. No es adorno: el vendedor tiene que saber que le van a pedir antes de marcarle. | bajo | correo del agente y configuracion de envio; fuera del alcance de la plataforma | `Unitam.UI/Prospectos/UscProspectosEdit.cs:610-617 — if (!string.IsNullOrWhiteSpace(lineas)) { sb.AppendLine($"Líneas de interés: <b>{lineas}</b>"); }` |
| Cada seguimiento exige fecha y hora, siempre; y ademas exige **un campo distinto segun el tipo de evento**: eventos 1 y 2 exigen notas, el 3 exige cotizacion, el 4 exige cliente y factura. La regla esta implementada como una clase de validacion propia que solo pide el dato cuando el evento lo toca. **IMPLEMENTADA** | alto | catalogo de eventos de seguimiento con su descripcion (spu_pvProspectosEventos_Lkp); tenemos los ids y lo que exige cada uno, no como se llaman | `Unitam.UI/Prospectos/UscSeguimiento.cs:30-60 — notasRule.AgregarTipoEventoPorValidar(1); notasRule.AgregarTipoEventoPorValidar(2); cotizaRule.AgregarTipoEventoPorValidar(3); facturaRule.AgregarTipoEventoPorValidar(4);` y `Unitam.UI/Prospectos/SeguimientoValidationRule.cs:288-300` |
| Cambiar el tipo de evento **limpia** cotizacion, cliente y notas y deja habilitado solo el campo del evento elegido. No se puede quedar un dato de un evento anterior colgado en el registro. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Prospectos/UscSeguimiento.cs:135-169 — this.uiCotizacion.Enabled = idEvento == 3; this.uiCliente.Enabled = idEvento == 4; this.uiFactura.Enabled = idEvento == 4; this.uiNotas.Enabled = idEvento == 1 // idEvento == 2; ... this.uiCotizacion.EditValue = null;` |
| Si el prospecto ya tiene cliente asignado, el evento 4 trae ese cliente solo y **no deja cambiarlo**. Un prospecto se convierte en un cliente, no en varios. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Prospectos/UscSeguimiento.cs:148-163 — if (!string.IsNullOrWhiteSpace(this.prospecto.IdCliente) && idEvento == 4) { ... this.OnClienteSelected(cliente); this.uiCliente.Enabled = false; }` |
| Las facturas que se pueden ligar al seguimiento son solo las de **ese cliente en la sucursal del prospecto**; al quitar el cliente, la lista de facturas se vacia. | medio | consulta de facturas por sucursal y cliente (spu_pvProspectos_Facturas); no la tenemos | `Unitam.UI/Prospectos/UscSeguimiento.cs:282-296 — ListarFacturas(this.prospecto.IdSucursal, cliente.ID)` |
| Las cotizaciones que se pueden ligar se filtran por año, sucursal del prospecto y tipo de cliente. El año arranca en el actual y el combo llega hasta 2010. | bajo | consulta de cotizaciones por año/sucursal/tipo (spu_pvProspectos_ListarCotizaciones); no la tenemos | `Unitam.UI/Prospectos/UscCotizacion.cs:98-109` y `:150-166` |
| Marcar un prospecto como perdido exige **motivo de catalogo Y descripcion escrita**, los dos. El nombre se muestra bloqueado para que quede claro a quien se esta cerrando. **IMPLEMENTADA** | alto | catalogo de motivos de perdida (spu_pvMotivosProspectoPerdido_Lkp); es el mismo que usa la cotizacion perdida y tampoco lo tenemos | `Unitam.UI/Prospectos/UscPerdido.cs:234-235 — SetNotEmptyRule(..., this.uiMotivo); SetNotEmptyRule(..., this.uiDescripcion);` |
| Un prospecto se cotiza **una sola vez**. Si ya trae folio de cotizacion, el boton se apaga y, si se fuerza, el ERP contesta con el folio que ya tiene. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Prospectos/UscProspectos.cs:280 — this.uiBarBtnCotizar.Enabled = string.IsNullOrWhiteSpace(item.Cotizacion);` y `:828 — ShowMessage($"El prospecto ya tiene registrada la cotización {prospecto.FolioCotizacion}")` |
| El ciclo de la visita tiene tres estados y no se salta: **agendar** solo si no hay visita agendada ni visitada; **reagendar** y **registrar como realizada** solo si hay agendada y todavia no visitada. Una vez visitado no se vuelve a agendar. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Prospectos/UscProspectos.cs:262-269 — this.uiBarBtnAgendar.Enabled = item.VisitaAgendada == null && item.Visitado == null; this.uiBarBtnReagendar.Enabled = item.VisitaAgendada != null && item.Visitado == null; this.uiBarBtnRealizada.Enabled = ...` |
| Mercadotecnia (23) y call center (24) **no** marcan perdidos, no agendan visitas y no dan seguimiento, aunque el prospecto sea suyo. Ellos levantan, la sucursal atiende. **IMPLEMENTADA** | medio | catalogo de puestos con su clave; no lo tenemos | `Unitam.UI/Prospectos/UscProspectos.cs:287-297 — if (Puesto.Trim() == "23" // Puesto.Trim() == "24") { this.uiBarBtnPerdido.Enabled = false; this.uiBarBtnVisitas.Enabled = false; this.uiBarBtnSeguimiento.Enabled = false; }` |
| Toda la barra de acciones —agregar, editar, seguimiento, visitas, perdido, cotizar— vive solo en la pestaña de **Abiertos**. Sobre un prospecto cerrado no se hace nada. **IMPLEMENTADA** | medio | ninguno | `Unitam.UI/Prospectos/UscProspectos.cs:243-283 — if (this.uiTab.SelectedTabPage.Name == this.uiPageAbiertos.Name) { this.uiBarBtnAgregar.Enabled = true; ... }` |
| La visita agendada valida fechas: la inicial no puede ser anterior a hoy y la final tiene que ser mayor o igual que la inicial. La descripcion de la actividad tiene tope de 1024 caracteres, y la etiqueta lo dice en pantalla. **IMPLEMENTADA** (las tres) | medio | ninguno | `Unitam.UI/Prospectos/UscAgendarVisita.cs:38-39 — SetGreaterOrEqualValueToControl(uiFechaInicioTareaGeomatic, uiFechaFinVisitaGeomatic, "La fecha final debe ser mayor o igual a la inicial"); SetGreaterOrEqualThanRule(uiFechaInicioTareaGeomatic, DateTime.Today);` y `Unitam.UI/Prospectos/UscProspectosEdit.Designer.cs:739 — MaxLength = 1024` |
| La busqueda de prospectos esta acotada a **una sucursal** y devuelve solo cinco datos: ID, nombre, telefono, celular y correo. No devuelve RFC. | medio | procedimiento de busqueda (spu_pvProspectos_Buscar); no lo tenemos | `Unitam.Repositories/Prospectos/ProspectosRepository.cs:78-98 — sp.TextoBusqueda = searchText; sp.Cve_Sucursal = idSucursal;` |

### La conversion de prospecto a cliente

| Regla | Impacto | Qué falta para implementarla | Evidencia |
|---|---|---|---|
| Convertir un prospecto en cliente **hereda**: nombre, nombre corto, RFC, los dos correos, calle, ciudad, municipio, estado, C.P. y los dos telefonos. Y **pierde en silencio la colonia y el contacto**, que si se capturaron en el prospecto: el ERP los escribe vacios de oficio. Quien captura vuelve a preguntar la colonia con el cliente enfrente, o la factura sale sin ella. **IMPLEMENTADA** | alto | ninguno | `Unitam.Core/Clientes/Models/EditorClientes.cs:221-255 — this.Colonia = ""; ... this.Contacto = ""; ... this.Fax = "";` contra `Unitam.Core/Prospectos/ProspectoInsUpd.cs:12 — public string Colonia { get; set; }` |
| Al convertir, el ERP pre-carga Uso de CFDI **S01** y Regimen Fiscal **616**. Los dos son los codigos de "sin efectos fiscales" / "sin obligaciones fiscales": si nadie los corrige, el cliente nuevo nace incapaz de recibir una factura con efectos. En el alta de cliente normal el regimen NO se pre-carga; solo en la conversion. **IMPLEMENTADA** (como aviso; no se pre-carga en silencio) | alto | ninguno; las dos claves estan literales en el codigo | `Unitam.Core/Clientes/Models/EditorClientes.cs:236 — this.UsoCFDI = this.usosCFDI.Find(x => x.Clave.ToUpper().Trim() == "S01");` y `:251 — this.RegimenFiscal = this.regimen.Find(x => x.Clave == 616);` contra `:199-201` (alta normal, sin regimen) |
| El cliente nuevo nacido de un prospecto arranca con categoria 8 y pais MEXICO, igual que el alta normal. | bajo | catalogo de categorias de cliente (que es la 8); no lo tenemos | `Unitam.Core/Clientes/Models/EditorClientes.cs:250 — this.Categoria = this.categoria.Find(x => x.Clave == 8);` y `:247 — this.Pais = "MEXICO";` |
| La liga prospecto→cliente se graba aparte, con su propio procedimiento y su usuario: no basta con dar de alta el cliente. Sin ese paso el prospecto sigue abierto aunque el cliente ya exista. | medio | procedimiento de asignacion (spu_pvProspectos_Asignar_Cliente); no lo tenemos | `Unitam.Repositories/Prospectos/ProspectosRepository.cs:818-828 — public void AsignarCliente(int idProspecto, string idCliente, string claveUsuario)` |

---

## Domicilios — el destino de envio del cliente  (14 reglas)

| Regla | Impacto | Qué falta para implementarla | Evidencia |
|---|---|---|---|
| La pantalla de direccion del cliente exige **ocho** campos: alias, telefono 1, calle y numero, colonia, ciudad, estado, C.P. y pais. Todos se marcan de un jalon, no uno por uno. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Domicilios/UscDireccionEdit.cs:59-112 — if (this.uiIdDireccion.IsEmpty()) { ... } if (this.uiTelefono1.IsEmpty()) { ... } ... if (this.uiPais.IsEmpty()) { ... } return ok;` |
| Municipio/delegacion, contacto, telefono 2 y fax son **opcionales**. Son los cuatro campos que la pantalla pinta y no valida. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Domicilios/UscDireccionEdit.cs:59-112` (no aparecen en `ValidateControlData`) contra `:154-165` (si se guardan) |
| **"Calle y Núm." es UN solo campo.** El ERP no separa numero exterior de numero interior en la direccion del cliente: van dentro de la calle. La plataforma si los tiene separados en la entrega del pedido, que es otra pantalla y otra tabla. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Domicilios/UscDireccionEdit.Designer.cs:341 — this.labelControl11.Text = "Calle y Núm.";` contra `Unitam.Core/Domicilios/DTO/DireccionCliente.cs:251-254` (solo `Calle`) |
| El alias de la direccion tiene tope de **15 caracteres** y, una vez creada, **no se puede cambiar**: es la llave con la que el pedido, la guia y la factura apuntan a ese destino. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/Domicilios/UscDireccionEdit.Designer.cs:402 — this.uiIdDireccion.Properties.MaxLength = 15;` y `UscDireccionEdit.cs:55 — this.uiIdDireccion.Enabled = false;` (solo en edicion) |
| El pais se pre-llena con "MEXICO" y ademas es obligatorio: no se puede borrar y guardar. **IMPLEMENTADA** | medio | ninguno | `Unitam.UI/Domicilios/UscDireccionEdit.cs:35 — this.uiPais.Text = "MEXICO";` y `:106-110` |
| El estado se elige de catalogo (clave + nombre), no se escribe. Se guardan **los dos**: la clave para el sistema y el nombre para la etiqueta. Si no se eligio estado, el nombre se guarda vacio en lugar de nulo. **IMPLEMENTADA** | medio | catalogo de estados con clave y nombre (spu_Estados); no lo tenemos completo en datos-reales | `Unitam.UI/Domicilios/UscDireccionEdit.cs:187-194` y `Unitam.Core/Domicilios/Models/EditorDireccionCliente.cs:60-66 — item.ClaveEstado = this.Estado.Clave; item.Estado = this.Estado.Nombre; ... else { item.Estado = ""; }` |
| **La tasa de IVA del destino la hereda de la SUCURSAL que lo captura, no del codigo postal.** El destino se graba con el esquema fiscal de la tienda. Es la confirmacion, del lado del domicilio, de que el IVA no es 16 % fijo: depende de la sucursal. **IMPLEMENTADA** (como dato que viaja; la tasa sale de la sucursal) | alto | tabla de esquema fiscal por sucursal (`SucursalBD.TaxSchid`) con su tasa; no la tenemos en datos-reales | `Unitam.Core/Domicilios/Models/EditorDireccionCliente.cs:53 — item.IVA = this.Sucursal.TaxSchid;` |
| El destino tambien se graba con el agente y la sucursal que lo capturaron. Una direccion no es del cliente a secas: es del cliente en esa tienda. **IMPLEMENTADA** | medio | ninguno | `Unitam.UI/Domicilios/UscDireccionEdit.cs:150-152 — this.bo.Id_Cliente = this.editor.ID; this.bo.Agente = this.editor.Agente; this.bo.Sucursal = this.editor.SucursalItem;` |
| Guardar una direccion pide **confirmacion explicita** ("¿Esta seguro que desea guardar?") y corre dentro de una transaccion con rollback. Si algo truena, no queda media direccion. **IMPLEMENTADA** | medio | ninguno | `Unitam.UI/Domicilios/UscDireccionEdit.cs:136-177 — MessageBox.Show("¿Esta seguro que desea guardar?", ...) ... tran.BeginTransaction(); ... catch { tran.Rollback(); }` |
| La direccion con alias **PRINCIPAL** no se edita desde el listado de direcciones: se corrige en los datos fiscales del cliente, para que los dos digan lo mismo. **IMPLEMENTADA** (ya vivia en `src/lib/cliente-alta.ts`) | alto | ninguno | `Unitam.UI/Clientes/UscClientesEdit.cs:604-618 — if (item.Id_Direccion.ToUpper() != "PRINCIPAL") { this.uiBarBtnEditarDir.Enabled = true; } else { ... = false; }` |
| No se agregan ni se editan direcciones hasta que el cliente esta guardado. Antes de eso los dos botones estan apagados. **IMPLEMENTADA** (ya vivia en `src/lib/cliente-alta.ts`) | medio | ninguno | `Unitam.UI/Clientes/UscClientesEdit.cs:517-526 — if (this.businessObject.EsEdicion) { this.uiBarBtnAgregarDir.Enabled = true; ... } else { ... = false; }` |
| El C.P. del destino se guarda como **texto** y el campo acepta 6 caracteres. El C.P. mexicano es de 5 digitos; el sexto es holgura de captura, no un formato distinto. Ojo: el destino de **guia** (otro modulo) guarda el C.P. como numero y ahi si se pierden los ceros a la izquierda. **IMPLEMENTADA** (se valida 5 digitos, que es lo que el SAT acepta) | medio | ninguno | `Unitam.DataEntities/Domicilios/Spu_DireccionCliente_Ins.cs:168-175 — public string CP` y `Unitam.UI/Domicilios/UscDireccionEdit.Designer.cs:280 — MaxLength = 6` contra `Unitam.DataEntities/ClientesDestinosEnvio/Spu_PvuClientesDestinosEnvio_Ins.cs:114 — public int CodigoPostal` |
| La etiqueta de paqueteria parte la direccion en dos lineas con topes que le pasa quien imprime: primero **recorta** todo lo que pase de `maxLinea1 + maxLinea2`, y luego corta en el ultimo espacio si cabe, o a la mitad de la palabra si no. El recorte es **silencioso**: nada avisa que la direccion que se va a pegar en la caja ya no es la que se capturo. **IMPLEMENTADA** (la particion y el aviso de recorte; los topes los pone quien imprime) | alto | los valores de `maxLinea1` y `maxLinea2` por paqueteria; no los tenemos en datos-reales | `Unitam.Core/Domicilios/Models/Domicilio.cs:27-60 — if (direccion.Length > maxLinea1 + maxLinea2) { direccion = direccion.Substring(0, maxLinea1 + maxLinea2); } ... int lastIndex = direccion.LastIndexOf(" ");` |
| La etiqueta antepone "COL " a la colonia y primero le quita el "COL " o "COL. " que ya traiga, para que no salga "COL COL CENTRO". El C.P. se imprime a cinco digitos con ceros a la izquierda y se omite si es cero. **IMPLEMENTADA** | medio | ninguno | `Unitam.Core/Domicilios/Models/Domicilio.cs:77-95 — if (col.ToUpper().StartsWith("COL ")) { col = col.Remove(0, 4); } ... sb.AppendFormat(" C.P. {0:00000}.", this.CodigoPostal);` |

---

## ConsultaArticulo — como se busca un articulo  (8 reglas)

| Regla | Impacto | Qué falta para implementarla | Evidencia |
|---|---|---|---|
| **El SKU tiene dos piezas de largo fijo:** 13 caracteres de modelo+color y 2 de talla. El SKU completo mide 15. El ERP lo parte por posicion, no por separador: `Substring(0, 13)` es el articulo y `Substring(13)` es la talla. Es la regla que sostiene todo el paso 2. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/ConsultaArticulo/UscConsultaArticulo.cs:149-154 — if (... popupArticulo.Text.Length == 15) { string tmpText = this.popupArticulo.Text.Substring(13).ToUpper(); if (tmpText == FilTalla.Talla.ToUpper())` y `:310 — Substring(0, 13) + item.Talla` |
| La foto del producto se busca por los **13** caracteres del modelo, con extension `.jpg`, y solo si el texto mide exactamente 13. Una talla no tiene foto propia. Es la misma llave que ya usa `src/lib/fotos.ts`. **IMPLEMENTADA** | alto | ninguno | `Unitam.UI/ConsultaArticulo/UscConsultaArticulo.cs:394-409 — if (sku != null && sku.Trim() != "" && sku.Trim().Length == 13) { string fileName = this.imagenesConfig.ObtenerRutaProducto(sku + ".jpg");` y `:205 — this.CargarImagen(FilTalla.Articulo.Substring(0, 13));` |
| Se busca con Enter y, **si la busqueda devuelve un solo articulo, se abre solo**: no se pide elegir de una lista de uno. Con mas de uno se despliega la lista. Es el mismo atajo que ya vive en `src/lib/busqueda-rapida.ts`, ahora confirmado en la pantalla de articulos. **IMPLEMENTADA** (ya vivia en `busqueda-rapida.ts`) | alto | ninguno | `Unitam.UI/ConsultaArticulo/UscConsultaArticulo.cs:162-176 — if (this.gridView2.RowCount == 1) { SeleccionarArticulo(); } else { popupArticulo.ShowPopup(); }` |
| La existencia **siempre se consulta contra una sucursal**, y cambiar de sucursal vuelve a consultar el mismo articulo. No existe "cuanto hay" sin decir donde. | alto | existencias en vivo por SKU-talla y sucursal; no las tenemos (ya declarado en `src/lib/existencia.ts`) | `Unitam.UI/ConsultaArticulo/UscConsultaArticulo.cs:190-193 — ConsArt.Sucursal = Sucursal.ID; ConsExis.DataSource = ConsArt.ConsultarExistencia(...)` y `:326-329 — lkpSucursales1_EditValueChanged → SeleccionarArticulo(popupArticulo.Text)` |
| La rejilla de tallas arma **una columna de precio por cada nivel de lista**, en tiempo de carga y con formato de moneda a dos decimales. Confirma que el precio no es uno por articulo: es uno por lista. Las listas que el ERP nombra en esta pantalla son MENUDEO, MED MAYORE, MAYOREO, DISTRIBUID y APROMOCION. | alto | ninguno para la forma; los precios ya estan en `src/lib/precios.ts` | `Unitam.UI/ConsultaArticulo/UscConsultaArticulo.cs:77-87 — foreach (string ListP in ConsArt.NivelLista) { GridColumn Colum = new GridColumn(); Colum.Caption = ListP; ... }` y `:197-201` |
| Los articulos descontinuados **no aparecen** salvo que se marque la casilla "Incluir Descontinuados". Arranca apagada en cada consulta. | medio | bandera de descontinuado por SKU; no la tenemos en datos-reales | `Unitam.UI/ConsultaArticulo/UscConsultaArticulo.cs:72 — this.ConsArt.MostrarDescontinuados = false;` y `:417-421` |
| Sobre una talla sin existencia en tienda **no se puede ni abrir el campo de cantidad**. No es que se valide despues: el editor no abre. Y donde si hay, la cantidad no puede pasar lo disponible en tienda ni sumando lo ya capturado de esa misma talla. Los articulos de tipo 5 quedan exentos de todo el tope. **IMPLEMENTADA** (la puerta y el tope; las cifras siguen siendo nulas) | alto | existencias en vivo por SKU-talla y el catalogo de tipos de articulo (que son el 2 y el 5); no los tenemos | `Unitam.UI/ConsultaArticulo/UscConsultaArticulo.cs:282-285 — if (view.FocusedColumn.Name == this.uiExiTienda.Name && item.ExiTienda <= 0) { e.Cancel = true; }` y `:299-315 — if (item.Tipo != 5) { ... e.ErrorText = "La cantidad debe ser menor o igual que lo disponible en tienda";` |
| Lo que el cliente pidio y no habia **se guarda como venta perdida a Planeacion**, con sucursal y usuario. La columna se llama "Vta Perdida" y hay otra de "Falt. Tda.". No es un reporte aparte: sale de la misma pantalla en la que se consulto la existencia, y el ERP contesta "Información Guardada". Hoy la plataforma no registra nada cuando no hay existencia. | alto | el procedimiento de guardado de venta perdida (`GdaArtPlaneacion`) y su tabla; `Unitam.Core/Articulos` y `Unitam.Repositories/Articulos` **no estan descargados** | `Unitam.UI/ConsultaArticulo/UscConsultaArticulo.cs:348-377 — repositoryx.GdaArtPlaneacion(this.MainForm.Sucursal.IdSucursal, this.MainForm.Usuario.ID, this.ConsArt.ExistArtic, this.popupArticulo.Text.Substring(0, 13)); ShowMessage("Información Guardada");` y `Unitam.UI/ConsultaArticulo/UscConsultaArticulo.Designer.cs:283-286 — this.Planeacion.Caption = "Vta Perdida";` |

---

## Defectos de la plataforma que aparecieron al leer estos modulos

Van aparte porque no son reglas del ERP: son cosas que la plataforma **ya tiene mal**.

### 1. `Prospecto` no modela un prospecto

`src/lib/cotizacion.ts` define `Prospecto` como tres campos de texto libre. En el ERP un
prospecto es un registro con ID propio que se **elige de un buscador acotado a la sucursal**,
con agente asignado, canal de contacto, bitacora de seguimiento, ciclo de visitas y estado
abierto/perdido/convertido. Cotizar a nombre de un texto libre deja la cotizacion sin dueño:
nadie le da seguimiento, no entra al embudo, y cuando la persona regresa no hay a que volver.

`src/lib/prospecto-domicilio.ts` trae el modelo correcto. No se toco `cotizacion.ts`.

### 2. Los "destinos de envio" de `cliente-alta.ts` salieron del modulo equivocado

`src/lib/cliente-alta.ts` §5 implementa `DestinoEnvio` con once campos tomados de
`ClientesDestinosEnvioCRUDRepository.cs`. Ese modulo **no es el de la ficha del cliente**:
en todo el ERP solo lo consumen las pantallas de `Unitam.UI/GuiasPedidos`, es decir la
generacion de la guia de paqueteria.

La pantalla que la trabajadora abre desde la ficha del cliente —el `UscClientesEdit.cs:547`
que la auditoria anterior no pudo seguir— es `Unitam.UI/Domicilios/UscDireccionEdit.cs`, que
escribe en otra tabla (`spu_DireccionCliente_Ins`, columnas `ADRSCODE` / `CUSTNMBR`) y pide
otros campos:

| | `cliente-alta.ts` (guia) | `Domicilios` (ficha del cliente) |
|---|---|---|
| Numero exterior / interior | separados | **no existen**: van dentro de "Calle y Núm." |
| Pais | no aparece | **obligatorio**, pre-llenado "MEXICO" |
| Alias | sin tope declarado | **15 caracteres**, inmutable tras crearse |
| C.P. | numero (pierde ceros) | texto |
| IVA | no aparece | **se hereda de la sucursal** |
| Municipio | — | opcional |

Lo unico que si salio de la pantalla correcta es la regla de PRINCIPAL
(`UscClientesEdit.cs:604-618`), que esta bien citada.

El modelo correcto de la ficha queda en `src/lib/prospecto-domicilio.ts`, con nombres que no
chocan (`DireccionCliente`, `faltaDireccionCliente`). **No se toco `cliente-alta.ts`**:
reconciliar las dos es una decision de producto, no una correccion de auditoria.

### 3. La conversion de prospecto a cliente pierde la colonia, y nace sin poder facturar

Dos cosas del ERP que hay que compensar, no copiar:

- `EditorClientes.cs:240` escribe `this.Colonia = ""` aunque el prospecto la traiga capturada,
  y `:244` hace lo mismo con el contacto. En mostrador eso es volver a preguntar la colonia
  con el cliente enfrente, o una factura con direccion incompleta.
- `EditorClientes.cs:236, 251` pre-cargan Uso de CFDI **S01** y Regimen **616** —las dos
  claves de "sin efectos fiscales"—. El alta de cliente normal **no** pre-carga regimen. Un
  cliente nacido de prospecto que nadie corrija no puede recibir una factura con efectos
  fiscales, y eso se descubre el dia que la pide.

`prospecto-domicilio.ts` hereda tambien colonia y contacto, y devuelve los dos como avisos
explicitos en lugar de escribirlos en silencio.

### 4. No existe el registro de venta perdida

Cuando el ERP no tiene existencia de una talla, la misma pantalla de consulta manda el
faltante a Planeacion (`UscConsultaArticulo.cs:348-377`). La plataforma hoy marca el pedido
como "existencia sin verificar" (`src/lib/existencia.ts`) y ahi se acaba: nadie en Planeacion
se entera de que se dejaron de vender esas piezas. Es un hueco de producto, no de codigo.

### 5. `Unitam.Core/Articulos` y `Unitam.Repositories/Articulos` no estan descargados

`UscConsultaArticulo.cs` los usa en cada linea (`ConsultaArticulo`, `ExistenciaArticulo`,
`ArticuloCat`, `ListaExistencia`, `GdaArtPlaneacion`) y no existen en el arbol local. De ahi
salen: el catalogo de tipos de articulo (que significan el 2 y el 5), la definicion de
`NivelLista`, y la firma real del guardado de venta perdida. **BRECHA DECLARADA.**

---

## Huecos declarados (§8 de MASTER-DATOS-REALES.md)

Catalogos que estas reglas necesitan y que **no estan en `datos-reales/`**:

| Catalogo | De donde saldria | Que regla desbloquea |
|---|---|---|
| Puestos con su clave (01, 03, 04, 05, 23, 24) | tabla de usuarios del ERP | quien puede capturar, asignar, marcar perdido |
| Origenes / canales de contacto con su id (1, 11, 12) | `spu_pvOrigenProspectos_Lkp` | que campos quedan bloqueados al editar |
| Eventos de seguimiento con su descripcion (1..4) | `spu_pvProspectosEventos_Lkp` | como se llaman en pantalla los cuatro eventos |
| Motivos de prospecto perdido | `spu_pvMotivosProspectoPerdido_Lkp` | el combo de "perdido" (es el mismo de cotizacion perdida) |
| Prioridades | `ListarPrioridades` | el combo de prioridad de mercadotecnia |
| Lineas de interes | `spu_pvLineasInteres_Lkp` | el multiselect de lineas |
| Estatus del prospecto (que es el 0) | tabla de prospectos | el "marcar como visto" al abrir |
| Categorias de cliente (que es la 8) | catalogo de clientes | el alta por conversion |
| Estados con clave y nombre | `spu_Estados` | el combo de estado de la direccion |
| Esquema fiscal por sucursal (`TaxSchid`) y su tasa | tabla de sucursales | el IVA que hereda el destino |
| `maxLinea1` / `maxLinea2` por paqueteria | modulo de impresion de guias | el recorte de la etiqueta |
| Tipos de articulo (que son el 2 y el 5) | `Unitam.Core/Articulos` (no descargado) | el tope de cantidad en la consulta |
| Existencias en vivo por SKU-talla y sucursal | base de datos del ERP | ya declarado en `src/lib/existencia.ts` |
