# Auditoría del ERP actual — grupo de ventas

Fuente: código fuente del NT, `https://172.16.0.17:8443/svn/UnitamCode`, descargado el
2026-09-11 a `~/Documents/NT-ventas` (fuera de este repo, a propósito).

Alcance descargado: **1 284 archivos, 8.4 MB**, las 4 capas × 20 módulos de ventas.
El repositorio completo son **225 módulos**; esto es el grupo de ventas.

## 1. Cómo está hecho el sistema actual

Arquitectura limpia de 4 capas, una carpeta por módulo con el **mismo nombre en las cuatro**:

    Unitam.UI            WinForms · 134 pantallas (UserControl) en el grupo de ventas
    Unitam.Core          reglas de negocio · 225 módulos
    Unitam.Repositories  acceso a datos
    Unitam.DataEntities  entidades

Solo el módulo **Pedidos** son **31 800 líneas** repartidas en **45 pantallas**.

Los archivos donde vive el oficio:

| Archivo                                                        | Líneas | Qué es                           |
| -------------------------------------------------------------- | ------ | -------------------------------- |
| `Unitam.UI/SolicitudLogotipos/AccionesLogotipos.cs`            | 3 384  | Todo el ciclo del logotipo nuevo |
| `Unitam.Core/Pedidos/Models/EditorPedido.cs`                   | 2 896  | La cabecera del pedido           |
| `Unitam.UI/Pedidos/UscPedidosEdit.cs`                          | 2 669  | La pantalla de captura           |
| `Unitam.Core/SolicitudLogotipos/Models/ManualMedidasEditor.cs` | 2 663  | El manual de medidas             |
| `Unitam.Core/Pedidos/Models/PedidoItem.cs`                     | 1 212  | La partida                       |

## 2. Lo que el ERP sabe y la plataforma no

### 2.1 Existencia — R1 y R2, ahora con modelo exacto

`Unitam.Core/Pedidos/Models/ValidarInventario.cs` es corto y define la regla completa. Cada
talla de cada partida lleva **cuatro cantidades**, no una:

    CantidadAlmacen      lo que se toma del almacén central
    CantidadTienda       lo que se toma del piso de la sucursal
    CantidadTraspaso     lo que viene de otra sucursal
    ExistenciaAlmacen    lo que de verdad hay

Y dos reglas:

1. `CantidadAlmacen + CantidadTraspaso > ExistenciaAlmacen` → **el pedido no se guarda**.
   El mensaje enumera partida y talla: _"Partida 003 - Talla M: 12/7"_.
2. Tomar de tienda solo se permite si la sucursal es **`SucLib`** (sucursal libre). Si no:
   _"Partida 003 - Talla M: No se puede tomar de tienda"_.

**En nuestra plataforma esto no existe en ninguna forma.** Es la brecha más grande: en el
proceso real no hay venta sin existencia, y nosotros dejamos capturar veinte renglones de
algo que no hay.

### 2.2 El logotipo es mucho más de lo que modelamos

`PedidoItemPersonalizacion` lleva **28 campos** por cada logotipo en cada talla. Los nuestros
son 8. Los que nos faltan y cambian el resultado:

| Campo del ERP                                      | Qué es                             | Nosotros            |
| -------------------------------------------------- | ---------------------------------- | ------------------- |
| `ClaveTamanio`, `IdTamano`, `DescripcionTamanio`   | El tamaño como clave, no como enum | enum de 3 inventado |
| `ClavePosicion`, `Posicion`, `EspecificacionPosic` | Posición con su clave real         | 5 encuadres a mano  |
| `Ancho`, `Alto`, `AnchoX`, `AltoY`                 | Medida real y medida de trabajo    | no existe           |
| `IdTipoLogotipo`                                   | La técnica (R3)                    | no existe           |
| `IdVista`                                          | Vista de la prenda                 | parcial             |
| `ValidarNombres`                                   | Si la prenda lleva texto/nombre    | parcial             |
| `ObservacionesLogotipo`                            | Notas para diseño                  | no existe           |
| `Linea`, `Sublinea`, `Clasificacion`               | Clasificación del logotipo         | no existe           |
| `ExistePNG`                                        | Si hay arte publicado              | sí, lo tenemos      |

Y el pedido lleva `DigitLog: List<DigitalizacionItem>` — **la digitalización ya es una lista
de líneas en el ERP**, exactamente como la modelamos en v31. Eso confirma R24 y R25 desde el
código, no solo desde la entrevista.

### 2.3 La cabecera del pedido tiene 38 campos

`EditorPedido` incluye cosas que nosotros no tenemos y que sí se usan a diario:

- `PlazoEntrega` + `FechaEntrega` + `FechaVigencia` — **R9, el plazo es un objeto del dominio**
- `Prospecto` + `ExisteDocProspecto` — R7
- `MontoApartado` + `Asignar` — el anticipo (R26) **sí tiene dónde vivir en el ERP**
- `SurtirParcial`, `EnvioDirecto`, `SucEnvioDirecto`, `SucLib`
- `SuperFast` — el botón que la auditoría de PRUEBA 1 no supo qué hacía
- `PedidoComplemento` + 4 campos de complemento — pedidos que continúan otro
- `ReferenciaBordados: Image` — imagen de referencia para el área de bordado
- `PersonalizaPeso`, `FleteTotalComplemento` — flete por peso
- `MostrarDescontinuados`, `MostrarGenero`, `MostrarColor`, `AlertaColor` — filtros del catálogo
- `OrdenCompra`, `IVADesglosado`, `Agente`, `Usuario`

### 2.4 Reglas que solo estaban en el código

Extraídas de los 240 mensajes al usuario. Ninguna de estas la teníamos:

**Del logotipo**

- Un logotipo impreso **ya no se puede modificar**: _"El logotipo se ha impreso, no puede cambiar la imagen"_.
- Un logotipo autorizado **no admite modificación**: hay que crear una recodificación.
- **El logotipo pertenece a un agente**: _"se encuentra asignado a otro agente. Revisa tu inicio de sesión"_.
- El ciclo de autorización tiene estados reales: diseño no lo ha terminado · el cliente lo rechazó · el cliente no ha dado respuesta · autorizado.
- Para digitalizar hacen falta: ancho, alto, posiciones en el manual de medidas, tipo de logotipo, tamaño, **tipo de aguja**, **puntadas**, cantidad de colores, y **tela de muestra**.
- **Máximo 12 colores de hilo distintos**, y no se repiten.
- Al duplicar, el tipo de logo no puede ser igual al original.
- Solo JPG.

**De la prenda**

- Artículos **edición México**: no aceptan cintas ni logos.
- Artículos **propiedad del cliente**: hay que relacionarles un artículo para continuar.
- Corte de manga con advertencia explícita: _"los cortes de manga no quedan bien y no se hará seguimiento si se hace una solicitud de rechazo"_.
- Restricciones de cantidad por producto: máximo de modelos, de piezas y de tallas.

**Del cliente y el pedido**

- _"El cliente no puede ser mostrador"_ en ciertos flujos.
- Celular obligatorio de 10 dígitos, y hay **lista negra de celulares**.
- Liberación del 50 %, autorización de crédito, asignación de pedido, estatus COMPLETO SIN ENVIAR y DETENIDO.

## 3. Cuánto cuesta el diseño actual

**No invento minutos.** Los tiempos reales de captura son el pendiente #13 y nadie los ha
medido. Lo que sí se puede contar es la fricción, y está contada:

| Medida                               | Grupo de ventas | Solo Pedidos |
| ------------------------------------ | --------------- | ------------ |
| Pantallas distintas                  | 134             | **45**       |
| Avisos modales (`MessageBox`)        | 240             | 38           |
| Confirmaciones "¿Está seguro?"       | 39              | —            |
| Diálogos que bloquean (`ShowDialog`) | 33              | 15           |

Lo que eso significa en mostrador:

1. **45 pantallas para levantar un pedido.** Cada una es un cambio de contexto con el cliente
   enfrente esperando.
2. **39 confirmaciones de "¿Está seguro?"** que no dicen qué va a pasar. Una confirmación que
   no explica la consecuencia no protege de nada: se contesta que sí en automático.
3. **33 diálogos modales que congelan la pantalla.** Mientras uno está abierto no se puede
   consultar nada más — ni el catálogo, ni el pedido, ni el cliente.
4. **El logotipo se pre-procesa en Paint**, fuera del sistema (R11). Ese tiempo no aparece en
   ninguna métrica porque ocurre en otra aplicación.

## 4. Prioridades para traducir

| #   | Qué                                                                               | Por qué                                                           |
| --- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| P0  | **Existencia en almacén / tienda / traspaso**                                     | Sin esto se capturan pedidos que no se pueden surtir              |
| P0  | **Plazo y fecha de entrega**                                                      | R9: hoy la fecha se negocia en voz alta y no queda en ningún lado |
| P1  | **Logotipo completo**: técnica × tamaño × posición con medidas                    | R3 y R15; hoy el logo es una imagen                               |
| P1  | **Estados de autorización del logotipo**                                          | R6 y R21                                                          |
| P1  | **Anticipo con su paso de cobro**                                                 | R26: la regla ya está en código y no tiene dónde aplicarse        |
| P2  | Prospecto, orden de compra, agente                                                | Cabecera del pedido                                               |
| P2  | Restricciones de producto (edición México, propiedad del cliente, tope de piezas) | Evitan errores que hoy se descubren tarde                         |
| P3  | Complemento de pedido, surtido parcial, envío directo                             | Casos menos frecuentes                                            |

## 5. Lo que NO hay que copiar

El ERP resuelve el negocio bien y la interacción mal. De aquí se traduce **la regla**, nunca
la forma:

- Las 45 pantallas se vuelven 4 pasos.
- Las confirmaciones "¿Está seguro?" se vuelven acciones con deshacer, o confirmaciones que
  dicen exactamente qué va a pasar.
- Los modales que congelan se vuelven paneles que dejan seguir trabajando.
- Lo que hoy se hace en Paint tiene que ocurrir dentro de la plataforma.
