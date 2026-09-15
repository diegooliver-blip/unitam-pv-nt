# ESTADO Y SIGUIENTE — dónde me quedé y qué sigue

> **Léeme al empezar cualquier sesión.** Este archivo dice en qué punto está la traducción
> del ERP a la plataforma, qué se terminó, qué está a medias y qué sigue. Se actualiza al
> cerrar cada pieza, no al final del día.

Última actualización: **2026-09-11**

---

## 1. Dónde estamos

La plataforma tiene el flujo de 4 pasos funcionando (Cliente → Prendas → Bordado → Cerrar),
datos reales de catálogo y precios, RENO con modelo, y desde v31 el registro de procedencia
de datos. Lo que le falta es **el oficio del ERP**: las reglas que el sistema actual sí sabe
y nosotros no.

El 2026-09-11 se descargó el código fuente del ERP para leerlo. Eso cambió el proyecto: ya no
estamos adivinando cómo funciona el sistema actual, lo estamos leyendo.

## 2. El código del ERP — dónde vive y cómo volver a bajarlo

    Repositorio:  https://172.16.0.17:8443/svn/UnitamCode
    Local:        ~/Documents/NT-ventas          <-- FUERA de este repo, a proposito
    Cliente:      C:\Program Files\SlikSvn\bin\svn.exe   (SlikSVN 1.14.2)
    Usuario:      diego.oliver   (credenciales cacheadas en %APPDATA%\Subversion\auth)

**El código del NT no entra a este repo nunca.** Puede traer cadenas de conexión, credenciales
y consultas con datos de clientes.

Para actualizar lo descargado:

```sh
cd ~/Documents/NT-ventas && "/c/Program Files/SlikSvn/bin/svn.exe" update
```

Está descargado en **checkout disperso**: **35 módulos** de los 225 que tiene el
repositorio, en las 4 capas. Para agregar un módulo nuevo:

```sh
cd ~/Documents/NT-ventas
"/c/Program Files/SlikSvn/bin/svn.exe" update --set-depth infinity Unitam.Core/<MODULO>
```

Arquitectura del ERP: `Unitam.UI` (WinForms) → `Unitam.Core` (reglas) → `Unitam.Repositories`
(datos) → `Unitam.DataEntities` (entidades). **Una carpeta por módulo con el mismo nombre en
las cuatro capas.** Si buscas una regla, empieza por `Unitam.Core/<Modulo>/Models/`.

La auditoría está en `conocimiento/negocio/auditoria-nt-ventas.md`.

**`conocimiento/negocio/reglas-del-erp.md` es el catálogo completo: 142 reglas confirmadas,
extraídas leyendo el código de los 10 módulos de ventas y verificadas una por una contra el
archivo citado.** De esas, **70 se pueden implementar hoy** sin ningún dato que nos falte. Esa
es la lista de trabajo del proyecto de aquí en adelante: cada renglón dice qué hace el ERP,
qué impacto tiene, qué dato haría falta y en qué archivo del NT está la prueba.

## 3. Terminado

| Vuelta | Qué se entregó | Dónde |
|---|---|---|
| v31 | Registro de procedencia: 17 REAL / 13 PENDIENTE / 8 DEMO | `datos-reales/REGISTRO-DE-DATOS.md`, ruta `/datos` |
| v31 | 7 recipientes vacíos con esquema + validador que rompe el build | `datos-reales/negocio/`, `scripts/validar-datos-negocio.mjs` |
| v31 | Digitalización obligatoria (R24) y una por tamaño de logo (R25) | `src/lib/digitalizacion.ts` |
| v31 | Búsqueda tolerante de logotipo (R14) | `src/lib/logos-norte.ts` |
| v31 | Umbral de anticipo (R26) — regla cargada, ya con paso de cobro | `src/lib/anticipo.ts` |
| v31 | RENO lee su vocabulario de `conocimiento/negocio/` | `scripts/vocabulario-reno.mjs` |
| — | Alta de cliente nuevo en 3 preguntas progresivas | `src/components/flujo/AltaClienteNuevo.tsx` |
| — | Auditoría del grupo de ventas del ERP | `conocimiento/negocio/auditoria-nt-ventas.md` |
| — | **Existencia (R1, R2)**: semáforo por talla, bloqueo al cerrar, declaración honesta | `src/lib/existencia.ts` |
| — | **Fecha de entrega con conformidad (R9)**: la fecha y el "sí" del cliente quedan registrados | `src/lib/entrega-plazo.ts` |
| — | **Variante = técnica × tamaño (R3)**: la matriz real 7 × 4, asimétrica, mandando en la pantalla | `src/lib/variantes-logo.ts` |
| — | **Anticipo con paso de cobro (R26)**: qué se cobra hoy, cuánto queda a deber | `Paso4Cerrar.tsx` + `src/lib/anticipo.ts` |
| — | **La hoja que el cliente se lleva (R27)**: documento completo, con hoja de impresión propia | `src/components/DocumentoPedido.tsx` |
| — | **Checklist de cierre**: el pedido dice qué le falta desde el paso 1 | `src/lib/cierre.ts` |
| — | **142 reglas del ERP catalogadas y verificadas** | `conocimiento/negocio/reglas-del-erp.md` |
| — | Fecha de entrega: ni fin de semana ni fecha pasada | `src/lib/entrega-plazo.ts` |
| — | Venta de mostrador con el RFC genérico del SAT | `src/lib/sat.ts` |
| — | El correo del cliente no puede ser uno interno de UNITAM | `src/lib/sat.ts` |
| — | El cobro no excede el total: lo demás es cambio | `Paso4Cerrar.tsx` |
| — | **Clave del cliente**: se propone sola y se valida contra los 4 329 reales | `src/lib/clave-cliente.ts` |
| — | Existencia corregida: disponible ≠ existencia, y lo que viene en camino | `src/lib/existencia.ts` |
| — | **Contrato de datos para sistemas** | `conocimiento/negocio/contrato-existencia.md` |
| — | **Captura rápida**: `12*polo` y resultado único se abre solo | `src/lib/busqueda-rapida.ts` |
| — | **Autorización del logotipo (R6, R21)**: física vs remota, deducida del contacto | `src/lib/autorizacion-logo.ts` |
| — | **Cotización (R7)**: el pedido sin compromiso, y el prospecto | `src/lib/cotizacion.ts` |
| — | **Domicilio completo si no es entrega local**: bloquea el pedido | `src/lib/domicilio.ts` |
| — | **Folio con estructura real**: serie de la sucursal + folio, 17 caracteres | `src/lib/folio.ts` |
| — | **Formas de pago del ticket**: los 7 medios reales, crédito excluyente que fuerza PPD, digitalización que lo prohíbe | `src/lib/pago.ts` |
| — | **Límites físicos del logotipo**: 12 hilos, topes de medida por tamaño, mínimo del 3D, prendas que no aceptan bordado | `src/lib/limites-logo.ts` |
| — | **Alta de cliente completa**: los 8 obligatorios del ERP, largos, tipo deducido del RFC, constancia fiscal, duplicar a otra sucursal | `src/lib/cliente-alta.ts` |
| — | **Ciclo de autorización del logotipo**: confirmación nombrada, pestañas, sucursal del logotipo, contraseña del autorizador | `src/lib/autorizacion-ciclo.ts` |
| — | **Vida de la cotización**: guardar antes de convertir, duplicar, techo del anticipo, ningún logotipo sin precio | `src/lib/cotizacion-vida.ts` |
| — | **Entrega en exhibiciones**: saldo por entrega, tope de 10 eventos, leyenda del apartado que ya no se puede perder | `src/lib/entrega-parcial.ts` |
| — | **Partida del ticket**: estados 13/14/15 del SKU, cantidad mínima, precio que solo viene del servidor, corrección de RFC | `src/lib/ticket-partida.ts` |
| — | **Medidas por aro**: las cinco holguras reales, truncado a un decimal, logotipo de otra sucursal | `src/lib/medidas-aro.ts` |
| — | **Mantenimiento de precios**: talla marcada, listas apagadas ≠ cero, y los dos defectos heredados del pegado | `src/lib/precios-mantenimiento.ts` |
| — | **Corredor único de la batería**: `npm run datos:probar:todo` — 21 módulos, 943 aserciones | `scripts/probar-todo.mjs` |

## 4. La ultima pieza terminada, con detalle

**P0 · Existencia (R1 y R2).** TERMINADA el 2026-09-11. `src/lib/existencia.ts`, 18 pruebas.

Modelo del ERP (`Unitam.Core/Pedidos/Models/ValidarInventario.cs`): cada talla lleva cuatro
cantidades, no una.

    CantidadAlmacen      lo que se toma del almacén central
    CantidadTienda       lo que se toma del piso de la sucursal
    CantidadTraspaso     lo que viene de otra sucursal
    ExistenciaAlmacen    lo que de verdad hay

Reglas: `CantidadAlmacen + CantidadTraspaso > ExistenciaAlmacen` impide guardar; tomar de
tienda solo si la sucursal es `SucLib`.

**El dato de existencia NO existe en `datos-reales/`.** No hay feed de inventario, y el mapa
sucursal -> SucLib tampoco. Por eso la regla esta implementada completa y el numero se declara
desconocido: cuando llegue el feed, la validacion empieza a morder **sin tocar codigo de
producto**, solo llenando `disponibilidad.existencia`.

Lo que ya funciona hoy:
- Semaforo por talla en el paso 2, mientras se captura (en el ERP el aviso llega al guardar).
- Declaracion de "existencia sin verificar" en el paso 4, en el pedido que el cliente revisa.
- El boton de levantar el pedido se bloquea si el inventario no alcanza.

**Lo que le falta para servir de verdad es el feed de inventario.** Leyendo el modulo
`ExistenciaxSuc` del ERP (2026-09-11) ya sabemos exactamente que pedir, y esta escrito para
entregarselo a sistemas en **`conocimiento/negocio/contrato-existencia.md`**.

Ese mismo modulo corrigio dos errores del modelo:
- **Existencia no es lo mismo que disponible.** `Spu_ExistenciaxSuc` devuelve Exist, Asign y
  disponible. Lo asignado ya esta comprometido en otros pedidos; validar contra la existencia
  bruta deja vender dos veces la misma prenda. Ahora se valida contra disponible.
- **Hay existencia en TIENDA aparte de la del almacen** (`PedidoPartida` trae las dos, y las
  dos anulables: el propio ERP admite no saber).

Y aparecio un concepto que no teniamos: **lo que viene en camino**. El SP devuelve una segunda
tabla con las ordenes de produccion pendientes (folio, fecha, cantidad). Eso permite decir "no
hay hoy, entran 40 el martes" en vez de "no hay" y perder la venta. Ya esta implementado
(`proximaEntrada`) y el aviso de faltante dice cuando entra lo que falta.

## 4c. Como quedo la fecha de entrega

Leyendo `PlazoEntregaRepository.cs` se supo la forma real: los plazos se listan **por
sucursal** y cada uno trae `clave`, `descripcion` y `dias`. Vienen de la base del ERP
(`Spu_PlazoEntregaPedido_Lkp`) y **no los tenemos**, asi que la fecha se captura a mano y la
pantalla lo dice.

Lo que si aporta, y es lo que R9 pide de verdad: la fecha **y la conformidad del cliente**
quedan registradas en el pedido. Cambiar la fecha tira la conformidad, porque el cliente
acepto UNA fecha, no cualquiera. Hoy ese "si" se da de viva voz y no queda en ningun lado.

Dos pendientes nuevos: el catalogo de plazos por sucursal, y si los `dias` del ERP son
naturales o habiles (cambia la fecha que se promete).

## 4d. Como quedo la variante de logotipo

Se encontro un error real que se estaba cometiendo: la pantalla ofrecia los MISMOS tres
tamanos para todas las tecnicas. El catalogo real dice otra cosa y es asimetrico:

    Bordado, Bordado con Aplicacion,
    Bordado dry action, Parche ......... Chico - Mediano - Grande
    Gorra ............................. Chico - Mediano            (NO hay Grande)
    Impreso, Vinil .................... Chico - Mediano - Grande - Extra Grande

O sea que se le ofrecia "Grande" a una gorra --que no existe-- y se le escondia "Extra
Grande" a quien pedia impreso o vinil.

Las pruebas destaparon ademas que hay DOS fuentes reales y no coinciden, y la diferencia es
legitima: `SKUsPosicionesTamanosLogos.xlsx` (39 renglones) dice QUE COMBINACIONES EXISTEN, y
la Lista de Precios OFICIAL (25 articulos) dice CUANTO CUESTAN. No todas las de la primera
tienen precio en la segunda; esas salen marcadas como "sin precio" en vez de con un cero.

## 5. Lo que sigue, en orden

> **Hallazgo abierto (decisión de producto).** Técnica × tamaño NO identifica el artículo de
> bordado. Hay combinaciones con dos y tres artículos distintos y precios distintos —Bordado/Chico
> $48.28 vs $116.38, Parche/Grande $123.28 vs $163.79, gorra normal $38.79 vs gorra 3D $77.59— y
> la plataforma cobra el primero que encuentra. Hoy se DECLARA en pantalla; cerrarlo exige decidir
> cómo se le pregunta a la vendedora (cuántos logotipos lleva la prenda, si es franquicia, si pasa
> de 50 mil puntadas). Ver `variantesAmbiguas()` en `src/lib/variantes-logo.ts`.

> **Las 142 reglas del ERP: 69 implementadas, 73 bloqueadas, 0 pendientes por hacer.**
> Ya no queda ninguna regla que se pueda traducir sin datos de sistemas. Lo que sigue
> depende de `conocimiento/negocio/contrato-existencia.md`, que tiene las siete peticiones
> con el nombre del procedimiento y las columnas exactas.

> **El compilador de logotipos está construido y en producción.** Es la prioridad #1 del
> proyecto: que un logotipo llegue desde el celular del cliente y salga listo para el ERP con
> un clic. Lo que hace el botón, sin que nadie toque nada: separa el logotipo del fondo, traza
> el contorno como polígono, elige el aro más chico donde cabe, mide en centímetros con la
> fórmula del ERP, deriva el tamaño con sus umbrales, resuelve la clave del renglón de precio,
> saca la paleta con el algoritmo exacto del ERP, aplana a JPG opaco de 350 px, arma el XML del
> contorno y el payload del alta, y revisa las seis validaciones que allá lo rechazarían.
>
> Pantallas: `/logotipo` (con QR para el celular del cliente) y `/logotipo/banco` (la métrica).
> Corre también dentro del paso 3 del pedido. Documentación en `conocimiento/logotipo/`.
>
> **Automatización medida: 82 %**, y los dos casos que no pasan son los que NO deben pasar.
>
> Lo único que sigue bloqueado son datos: el catálogo de colores de hilo y el de áreas por
> técnica. Los dos están pedidos en `conocimiento/negocio/contrato-existencia.md`.

| # | Qué | Por qué ese orden |
|---|---|---|
| P1 | **Logotipo: posición con medidas y observaciones** (R15, R17, R18) | Falta la otra mitad de `PedidoItemPersonalizacion`: Ancho, Alto, AnchoX, AltoY, ClavePosicion, EspecificacionPosic, ObservacionesLogotipo. La variante técnica × tamaño YA quedó |
| P2 | Prospecto, orden de compra, agente | Cabecera del pedido |
| P2 | Restricciones de producto | Edición México no acepta logos ni cintas; propiedad del cliente exige artículo relacionado; topes de modelos/piezas/tallas |
| P3 | Complemento de pedido, surtido parcial, envío directo | Casos menos frecuentes |

**Pedirle a sistemas** (bloquea mas que cualquier pantalla): feed de inventario por SKU y
talla, mapa sucursal -> SucLib, y el catalogo de plazos de entrega por sucursal. Con esos tres
datos, tres reglas que ya estan escritas y probadas empiezan a proteger de verdad.

## 6. Reglas que no se negocian

1. **No se inventan datos.** Si no está en `datos-reales/`, es PENDIENTE con recipiente vacío.
   El validador del build lo hace cumplir.
2. **Los 6 taps de evidencia** del bordado no se fusionan ni se preseleccionan.
3. **Los montos los calcula el servidor**, nunca el cliente.
4. **Del ERP se traduce la regla, nunca la forma.** Sus 45 pantallas son 4 pasos aquí; sus 39
   confirmaciones de "¿Está seguro?" son acciones con deshacer o confirmaciones que dicen qué
   va a pasar.
5. **Toda tarea cierra con commit, push, deploy y el link del sitio.**

## 7. Comandos

```sh
npm run dev              # :8080
npm run build            # valida datos de negocio y luego construye
npm run datos:validar    # el validador de procedencia, solo
npm run datos:probar     # las reglas de v31 contra datos reales
npm run evals:reno       # 108 casos de RENO, sin gastar tokens
npx playwright test      # 19 pruebas en viewport de iPad
```
