# ESTADO Y SIGUIENTE — dónde me quedé y qué sigue

> **Léeme al empezar cualquier sesión.** Este archivo dice en qué punto está la traducción
> del ERP a la plataforma, qué se terminó, qué está a medias y qué sigue. Se actualiza al
> cerrar cada pieza, no al final del día.

Última actualización: **2026-09-17**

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

Está descargado en **checkout disperso**: **61 módulos** de los 225 que tiene el
repositorio, en las 4 capas. Para agregar un módulo nuevo:

```sh
cd ~/Documents/NT-ventas
"/c/Program Files/SlikSvn/bin/svn.exe" update --set-depth infinity Unitam.Core/<MODULO>
```

Arquitectura del ERP: `Unitam.UI` (WinForms) → `Unitam.Core` (reglas) → `Unitam.Repositories`
(datos) → `Unitam.DataEntities` (entidades). **Una carpeta por módulo con el mismo nombre en
las cuatro capas.** Si buscas una regla, empieza por `Unitam.Core/<Modulo>/Models/`.

Además de las 4 capas hay dos carpetas que valen oro y no son código de pantalla:
**`BD/Stored Procedures`** (1 578 procedimientos en T-SQL — ahí está la firma real de todo lo
que el ERP le pide a la base) y **`UNITAM.Autorizaciones.LogoRender`** (una API .NET que la
casa ya tiene en pie, con sus controladores).

La auditoría está en `conocimiento/negocio/auditoria-nt-ventas.md`.

**`conocimiento/negocio/reglas-del-erp.md` es el catálogo completo: 142 reglas confirmadas,
extraídas leyendo el código de los 10 módulos de ventas y verificadas una por una contra el
archivo citado.** De esas, **70 se pueden implementar hoy** sin ningún dato que nos falte. Esa
es la lista de trabajo del proyecto de aquí en adelante: cada renglón dice qué hace el ERP,
qué impacto tiene, qué dato haría falta y en qué archivo del NT está la prueba.

## 2.bis La escena — v36

El motor de la entrevista ya estaba escrito desde v35: `momentos.ts` decide qué se
pregunta, `voz/narracion.ts` cómo se dice. Lo que faltaba era que se NOTARA. Se pintaba
como un formulario —tarjetas blancas sobre gris, todas del mismo peso, todas a la vez—,
así que técnicamente se preguntaba de una en una y visualmente no se distinguía de un
formulario de catorce campos.

v36 no agrega lógica: agrega escenografía, y con ella los toques que sobraban.

**Las dos superficies.** La escena es navy profundo, viva, con manchas de luz que derivan
en 26 s y grano fino encima; es donde RENO pregunta. La hoja es papel blanco con sombra
larga; es el pedido y la mesa de trabajo. Que sean dos no es decoración: el cliente ve un
documento de verdad tomando forma y, alrededor, una atención. Todo oscuro y el pedido
dejaría de parecer un pedido; todo blanco y volvemos al formulario. Ver
`src/styles-escena.css`, que explica cada capa y por qué.

**La pregunta pesa lo que vale.** De 14 px en una barra de 3.5 rem a 2.75 rem en el centro
de la escena, con el acuse arriba y el motivo abajo. Los tres tiempos de `narracion.ts` no
cambiaron; cambió cuánto pesa cada uno.

**El orbe.** RENO dejó de ser un cuadrito con las letras RN. Respira, gira, late más rápido
cuando escucha y suelta una onda cuando dice algo nuevo. No lleva información que no esté
también escrita: es compañía, no un canal.

**Toques que se dejaron de cobrar.** El WhatsApp se pica en un teclado de diez teclas de
64 px que no tapa la hoja y AVANZA SOLO al décimo dígito —ahí el sistema sí sabe que el
dato terminó—. El "Seguir" se quedó solo donde no puede saberlo, como un nombre. Y el
cliente que ya está en la base abre el catálogo sin un toque de más: trae nombre, teléfono
y RFC, así que su bloque queda completo al tocarlo.

**Una mentira menos.** Con el nombre escrito y el WhatsApp pendiente, RENO decía "la ficha
todavía está en blanco" mientras el nombre se veía en la hoja. Ahora nombra lo que sí
tiene, renglón por renglón.

## 2.ter El ajuste de logotipos — v37

Es la función que justifica el proyecto: todo lo demás ya existe en el ERP y se está
traduciendo; ajustar el arte del cliente solo, sin que nadie abra Paint, no. Se reportó que
no hacía lo que prometía, y tenía tres fallas encadenadas.

**El sistema declaraba en vez de decidir.** Medía el arte, veía que no cabía en el aro de
13 cm y devolvía "hay que montarlo en uno más grande o achicarlo". Y no fallaba con logos
raros: el arte se lleva a un lienzo de 350 px, la medida sale de dividir la caja entre la
holgura del aro (32 px/cm en el de 13), y un arte que llena el lienzo da 10.9 × 10.9 cm
—diagonal 15.4— contra un aro de 13. **Cualquier** arte que llenara el encuadre se
rechazaba. `src/lib/encajar.ts` lo achica al aro y al tope de la posición, nunca lo agranda,
y lo dice: "Se redujo al 86 % para que quepa".

**El bastidor contestaba por otro logotipo.** Al ajustar se actualizaba la imagen pero el
dibujo seguía calculado con la medida que ya tenía el pedido. Y en la otra pantalla ni
siquiera llegaba la imagen: `AjusteDelLogotipo` recibía solo medidas.

**Recortar no es quitar el fondo.** La máscara se calculaba y solo alimentaba el trazo; el
JPG salía con su fondo intacto bajo un renglón que decía "se le quitó el fondo". Ahora se
aplica de verdad.

**Lo que el ERP sí hace y lo que no.** El ERP NO quita fondos: su botón _Recortar_ recorta
el recuadro del polígono y ya (`ManualMedidasEditor.cs:2495-2522`). Quitarlo es capacidad
nuestra, no fidelidad, y el código lo dice. Cada paso de la bitácora ahora abre su porqué
con su cita: 8 respaldados por regla del ERP, 6 marcados como decisión nuestra, 1 declarado
sin respaldo. Ver `src/lib/porque-del-ajuste.ts`.

**Lo que queda, declarado.** La regla de ÁREA vs ARO del ERP —Impreso (3) y Vinil (8) se
miden contra un recuadro del catálogo, no contra un bastidor circular
(`UscManualMedidas.cs:66-77`)— está implementada y probada en `src/lib/area-de-medida.ts`
(40 aserciones: el mismo arte da 20.0 × 20.0 cm como Impreso y 9.1 × 9.1 cm como Bordado),
y `encajarEnElAro` ya sabe encajar en un recuadro. **No está conectada al pipeline**, y a
propósito: el camino de área también deja sin sentido la revisión de aro de
`faltaParaSolicitar` en `logo-alta.ts`. Conectar la medida sin conectar esa revisión dejaría
un impreso midiéndose bien y rechazándose por un bastidor que nunca se le va a montar. Es la
siguiente pieza, y se hace completa.

**Un agente permanente.** `.claude/agents/auditor-logotipo.md` audita este camino contra las
reglas del ERP, en solo lectura, con siete preguntas fijas. Una de ellas —¿dónde el sistema
decide y dónde solo declara?— es la que encontró estas fallas.

## 2.quater La cadena del logotipo — en curso

El dueño la describió de un tirón, y es la forma correcta de verla: **el producto de cada
paso es la entrada del siguiente.**

    arte del cliente
      → se le quita el fondo y se le marcan los puntos     [LISTO]
      → se recorta por esos puntos                         [LISTO]
      → se escala dentro del aro, con zoom libre           [FALTA el corte confirmado]
      → se le quitan y ponen los hilos                     [FALTA que sea de un toque]
      → se le aplica el estilo de bordado                  [el módulo existe, sin conectar]
      → se previsualiza sobre la prenda                    [FALTA la escala real]
      → se firma                                           [LISTO, y son 6 taps intocables]

**El eslabón roto que más duele, y no es de interfaz.** `MapaDeHilos` lee los colores del
arte ORIGINAL, no del recortado: en `routes/logotipo.tsx` recibe `src` (la imagen como la
subió el cliente) y en `EstudioDeBordado` recibe `srcOriginal || src`, que también prefiere
el original. O sea que **los hilos se proponen a partir de píxeles del fondo** — el mismo
fondo que el recorte acaba de quitar. Un logotipo azul sobre fondo verde propone hilo verde.

**Y `texturaDePuntada` es código muerto.** El módulo de estilo de bordado se escribió, se
probó con 9 aserciones, y no lo llama nadie. Comprobado con grep.

Lo que sigue: el corte confirmado dentro del aro (con su módulo puro de encuadre), hilos de
un toque leyendo del arte correcto, y la previsualización en prenda a escala real — que si
falta el ancho real de la prenda para escalar, se declara como hueco en vez de dibujar una
escala inventada.

## 2.quinquies El umbral — v38

**La tablet ya no descansa en un formulario.** Antes de la bienvenida hay ahora una pantalla
más: blanco, y el orbe de RENO flotando en el centro. Nada más — ni logo, ni título, ni
botón. Al tocar en cualquier parte, el orbe **viaja** hasta su hueco arriba del logo y la
bienvenida se destapa detrás de él, entrando desde la derecha. Bajo el logo, el saludo:
*Hola, vamos a levantar tu pedido.*

**La regla que manda sobre la implementación: el orbe no se desmonta.** Pintar un orbe en el
umbral y otro en la bienvenida, y cruzar con un fundido, se ve como un corte de edición: dos
tomas pegadas. Para que sea un plano continuo tiene que ser el MISMO nodo del DOM el que sale
del centro y llega a su sitio. Por eso el viaje es un FLIP: en el momento del toque se mide
dónde está el orbe y dónde tiene que quedar —el hueco que la bienvenida ya reservó— y se
anima la diferencia con la Web Animations API.

De ahí salen tres decisiones que parecen raras leídas sueltas:

- **La bienvenida se monta desde el primer frame, oculta con `visibility`.** De ella sale la
  medida del destino, y una medida solo existe si el contenido ya ocupó su sitio. `opacity: 0`
  no servía: deja el contenido tocable para un lector de pantalla y para Playwright.
- **El envoltorio oculto se recorta a `100vh`.** Sin eso el documento es más alto que la
  pantalla y aparece una barra de scroll al lado de una pantalla que solo tiene un orbe. Y
  `scrollbar-gutter: stable` en `html`, porque el instante en que el recorte se levanta
  metía la barra de golpe y empujaba la página unos píxeles: el orbe iba volando hacia una
  medida tomada antes de ese empujón, y aterrizaba torcido.
- **El hueco se esconde con `visibility`, no con `opacity`.** Con opacidad se veían DOS orbes
  a la vez durante el vuelo: el mismo span lleva `entra-escena`, que anima la opacidad con
  `fill: both`, y una animación con relleno impone su valor final para siempre, por encima de
  una declaración normal. Solo se ve congelando el vuelo a la mitad; a velocidad real pasa por
  un parpadeo.

**Movimiento reducido salta el viaje, no la pantalla.** Quien pidió que no lo muevan sigue
viendo su pantalla en reposo y sigue tocando para entrar. El corte se hace en el componente y
no en la hoja: la hoja ya pone `transform: none !important` sobre ese elemento, e `!important`
gana a una animación de la WAAPI, así que el viaje habría seguido existiendo —invisible— y la
bienvenida habría tardado 1.15 s en aparecer sin que nada explicara la espera.

Archivos: `src/components/escena/Umbral.tsx`, el bloque "El umbral" de `src/styles-escena.css`,
el estado `umbral` en `src/routes/index.tsx`, y el hueco (`refOrbe` / `orbeEnCamino`) en
`src/components/flujo/Paso0Bienvenida.tsx`.

## 3. Terminado

| Vuelta | Qué se entregó                                                                                                                                                                                                                  | Dónde                                                                                  |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| v31    | Registro de procedencia: 17 REAL / 13 PENDIENTE / 8 DEMO                                                                                                                                                                        | `datos-reales/REGISTRO-DE-DATOS.md`, ruta `/datos`                                     |
| v31    | 7 recipientes vacíos con esquema + validador que rompe el build                                                                                                                                                                 | `datos-reales/negocio/`, `scripts/validar-datos-negocio.mjs`                           |
| v31    | Digitalización obligatoria (R24) y una por tamaño de logo (R25)                                                                                                                                                                 | `src/lib/digitalizacion.ts`                                                            |
| v31    | Búsqueda tolerante de logotipo (R14)                                                                                                                                                                                            | `src/lib/logos-norte.ts`                                                               |
| v31    | Umbral de anticipo (R26) — regla cargada, ya con paso de cobro                                                                                                                                                                  | `src/lib/anticipo.ts`                                                                  |
| v31    | RENO lee su vocabulario de `conocimiento/negocio/`                                                                                                                                                                              | `scripts/vocabulario-reno.mjs`                                                         |
| —      | Alta de cliente nuevo en 3 preguntas progresivas                                                                                                                                                                                | `src/components/flujo/AltaClienteNuevo.tsx`                                            |
| —      | Auditoría del grupo de ventas del ERP                                                                                                                                                                                           | `conocimiento/negocio/auditoria-nt-ventas.md`                                          |
| —      | **Existencia (R1, R2)**: semáforo por talla, bloqueo al cerrar, declaración honesta                                                                                                                                             | `src/lib/existencia.ts`                                                                |
| —      | **Fecha de entrega con conformidad (R9)**: la fecha y el "sí" del cliente quedan registrados                                                                                                                                    | `src/lib/entrega-plazo.ts`                                                             |
| —      | **Variante = técnica × tamaño (R3)**: la matriz real 7 × 4, asimétrica, mandando en la pantalla                                                                                                                                 | `src/lib/variantes-logo.ts`                                                            |
| —      | **Anticipo con paso de cobro (R26)**: qué se cobra hoy, cuánto queda a deber                                                                                                                                                    | `Paso4Cerrar.tsx` + `src/lib/anticipo.ts`                                              |
| —      | **La hoja que el cliente se lleva (R27)**: documento completo, con hoja de impresión propia                                                                                                                                     | `src/components/DocumentoPedido.tsx`                                                   |
| —      | **Checklist de cierre**: el pedido dice qué le falta desde el paso 1                                                                                                                                                            | `src/lib/cierre.ts`                                                                    |
| —      | **142 reglas del ERP catalogadas y verificadas**                                                                                                                                                                                | `conocimiento/negocio/reglas-del-erp.md`                                               |
| —      | Fecha de entrega: ni fin de semana ni fecha pasada                                                                                                                                                                              | `src/lib/entrega-plazo.ts`                                                             |
| —      | Venta de mostrador con el RFC genérico del SAT                                                                                                                                                                                  | `src/lib/sat.ts`                                                                       |
| —      | El correo del cliente no puede ser uno interno de UNITAM                                                                                                                                                                        | `src/lib/sat.ts`                                                                       |
| —      | El cobro no excede el total: lo demás es cambio                                                                                                                                                                                 | `Paso4Cerrar.tsx`                                                                      |
| —      | **Clave del cliente**: se propone sola y se valida contra los 4 329 reales                                                                                                                                                      | `src/lib/clave-cliente.ts`                                                             |
| —      | Existencia corregida: disponible ≠ existencia, y lo que viene en camino                                                                                                                                                         | `src/lib/existencia.ts`                                                                |
| —      | **Contrato de datos para sistemas**                                                                                                                                                                                             | `conocimiento/negocio/contrato-existencia.md`                                          |
| —      | **Captura rápida**: `12*polo` y resultado único se abre solo                                                                                                                                                                    | `src/lib/busqueda-rapida.ts`                                                           |
| —      | **Autorización del logotipo (R6, R21)**: física vs remota, deducida del contacto                                                                                                                                                | `src/lib/autorizacion-logo.ts`                                                         |
| —      | **Cotización (R7)**: el pedido sin compromiso, y el prospecto                                                                                                                                                                   | `src/lib/cotizacion.ts`                                                                |
| —      | **Domicilio completo si no es entrega local**: bloquea el pedido                                                                                                                                                                | `src/lib/domicilio.ts`                                                                 |
| —      | **Folio con estructura real**: serie de la sucursal + folio, 17 caracteres                                                                                                                                                      | `src/lib/folio.ts`                                                                     |
| —      | **Formas de pago del ticket**: los 7 medios reales, crédito excluyente que fuerza PPD, digitalización que lo prohíbe                                                                                                            | `src/lib/pago.ts`                                                                      |
| —      | **Límites físicos del logotipo**: 12 hilos, topes de medida por tamaño, mínimo del 3D, prendas que no aceptan bordado                                                                                                           | `src/lib/limites-logo.ts`                                                              |
| —      | **Alta de cliente completa**: los 8 obligatorios del ERP, largos, tipo deducido del RFC, constancia fiscal, duplicar a otra sucursal                                                                                            | `src/lib/cliente-alta.ts`                                                              |
| —      | **Ciclo de autorización del logotipo**: confirmación nombrada, pestañas, sucursal del logotipo, contraseña del autorizador                                                                                                      | `src/lib/autorizacion-ciclo.ts`                                                        |
| —      | **Vida de la cotización**: guardar antes de convertir, duplicar, techo del anticipo, ningún logotipo sin precio                                                                                                                 | `src/lib/cotizacion-vida.ts`                                                           |
| —      | **Entrega en exhibiciones**: saldo por entrega, tope de 10 eventos, leyenda del apartado que ya no se puede perder                                                                                                              | `src/lib/entrega-parcial.ts`                                                           |
| —      | **Partida del ticket**: estados 13/14/15 del SKU, cantidad mínima, precio que solo viene del servidor, corrección de RFC                                                                                                        | `src/lib/ticket-partida.ts`                                                            |
| —      | **Medidas por aro**: las cinco holguras reales, truncado a un decimal, logotipo de otra sucursal                                                                                                                                | `src/lib/medidas-aro.ts`                                                               |
| —      | **Mantenimiento de precios**: talla marcada, listas apagadas ≠ cero, y los dos defectos heredados del pegado                                                                                                                    | `src/lib/precios-mantenimiento.ts`                                                     |
| —      | **Agente por sucursal, arreglos y descuentos, paquetería, hoja de impresión**                                                                                                                                                   | `agente-sucursal.ts`, `arreglos-descuentos.ts`, `paqueteria.ts`, `impresion-pedido.ts` |
| —      | **Posición × talla**: la posición pertenece a una prenda, el tope está tabulado talla por talla, y hay cuatro modos de medida                                                                                                   | `src/lib/posicion-talla.ts`                                                            |
| —      | **Catálogo del logotipo**: claves hermanas que se ven idénticas, `Cobrado` para no cobrar dos veces, las tres puertas que no avisaban                                                                                           | `src/lib/logotipo-catalogo.ts`                                                         |
| —      | **Compilador de logotipos**: fondo, contorno, aro, medida en cm, tamaño, clave de precio, paleta, JPG de 350 px, XML y payload                                                                                                  | `src/lib/logo-compilador.ts`, `logo-imagen.ts`                                         |
| —      | **Trazo del contorno**: cierre por dirección, todas las figuras con envolvente común, medida sobre el lienzo de 350 px                                                                                                          | `src/lib/logo-trazo.ts`                                                                |
| —      | **Paleta de hilos con el algoritmo exacto del ERP**                                                                                                                                                                             | `src/lib/colorthief.ts`                                                                |
| —      | **La clave del tamaño se resuelve sola**                                                                                                                                                                                        | `src/lib/clave-tamano.ts`                                                              |
| —      | **Payload del alta campo por campo contra el T-SQL**, con las seis validaciones que allá lo rechazarían                                                                                                                         | `src/lib/logo-alta.ts`                                                                 |
| —      | **Observaciones de la vendedora y el banco que mide la automatización (82 %)**                                                                                                                                                  | `src/lib/logo-observaciones.ts`, `logo-banco.ts`                                       |
| —      | **Pantallas `/logotipo` (con QR para el celular del cliente) y `/logotipo/banco`**, y el compilador dentro del paso 3                                                                                                           | `src/routes/logotipo.tsx`                                                              |
| —      | **Lo que debe tener RENO para controlar el pedido**: 13 herramientas, política verde/ámbar/rojo, tres capas de conocimiento                                                                                                     | `investigacionCHATBOX.md`                                                              |
| —      | **Personalización de la partida (P1)**: qué se copia del logotipo y de la posición, qué se deriva, la lista de precios del bordado, la posición que no se ocupa dos veces, el estilo que se lleva todo, y el XML tal como viaja | `src/lib/personalizacion-partida.ts`                                                   |
| —      | **Corredor único de la batería**: `npm run datos:probar:todo` — 34 módulos, 1 908 aserciones                                                                                                                                    | `scripts/probar-todo.mjs`                                                              |

## 4. Existencia (R1 y R2), con detalle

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

## 4e. La ultima pieza terminada: el trazo del logotipo

**Reportado desde mostrador:** se subio el logotipo de Netflix y quedo solo la N. Eran tres
defectos encadenados, y los tres se corrigieron el 2026-09-14 (`src/lib/logo-trazo.ts`,
`logo-imagen.ts`, 31 aserciones).

1. **El recorrido no cerraba una figura.** Se daba por cerrado al volver a tocar el pixel de
   inicio, pero un trazo delgado lo toca al bajar y al subir. Ahora se cierra al volver al
   mismo pixel VINIENDO DEL MISMO LADO.
2. **Solo se miraba la primera figura.** Una palabra son letras que no se tocan. Ahora se
   encuentran todas y se rodean juntas con una envolvente, que es lo que hace una persona.
   De paso: simplificar un lazo cerrado con Douglas-Peucker lo colapsaba a dos vertices; se
   parte en dos mitades y se simplifica cada una.
3. **La medida dependia de los pixeles del archivo.** El ERP reescala a 350 px ANTES de
   trabajar (`UscManualMedidas.cs:202`); ahora nosotros igual, y el resultado es el mismo
   venga la foto de donde venga.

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

| #      | Qué                                                                                                                 | Por qué ese orden                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------ | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ~~P1~~ | **Logotipo: posición con medidas y observaciones** (R15, R17, R18) — **cerrada del lado de la regla el 2026-09-14** | Quedaron: variante técnica × tamaño (`variantes-logo.ts`), `ObservacionesLogotipo` (`logo-observaciones.ts`), `ClavePosicion` y el tope tabulado talla por talla (`posicion-talla.ts`), Ancho/Alto en centímetros (`logo-compilador.ts`, `logo-alta.ts`) y, con `personalizacion-partida.ts`, `EspecificacionPosic`, `AnchoX`/`AltoY`, `PosicionCompleta`, el precio derivado y el XML. **Lo que falta ya no es código: es el catálogo de posiciones.** Con él, el paso 3 deja de usar su modelo corto (`src/lib/bordado.ts`) y carga el renglón completo |
| P2     | Prospecto, orden de compra, agente                                                                                  | Cabecera del pedido                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| P2     | Restricciones de producto                                                                                           | Edición México no acepta logos ni cintas; propiedad del cliente exige artículo relacionado; topes de modelos/piezas/tallas                                                                                                                                                                                                                                                                                                                                                                                                                                |
| P3     | Complemento de pedido, surtido parcial, envío directo                                                               | Casos menos frecuentes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

**Para conectar el logotipo al NT** está escrito, endpoint por endpoint y con el tipo y el
largo de cada campo leídos del T-SQL, en **`conocimiento/negocio/contrato-logotipo-nt.md`**.
Resumen: una fachada REST con un endpoint de alta (payload + hilos + imagen en una sola
transacción, porque en el ERP la imagen es la que confirma), la URL real del servicio de
imágenes, un token, y una sucursal y un cliente de prueba.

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
npm run datos:probar:todo # la bateria completa: 34 modulos, 1 908 aserciones
npm run evals:reno       # 108 casos de RENO, sin gastar tokens
npx playwright test      # 19 pruebas en viewport de iPad
```

---

## v33 — hilos por área, tela de muestra libre y la Ficha de Logotipo (2026-09-15)

**Lo que se resolvió leyendo el ERP, no preguntando.** El prompt v33 daba por imposible el
acceso al ERP y mandaba dejar todo PENDIENTE. Con el código descargado se contestaron seis
preguntas que el prompt daba por abiertas, y se evitó escribir encima de datos reales que ya
estaban en el repo:

- La medida del logotipo vive en `pvuMedidasLogo`; las claves por tamaño en `pvcatborimp`,
  y **ya las teníamos** en `datos-reales/catalogo-bordado/tamanos_logotipos.csv`.
- Las "12 posiciones de frente y 3 de espalda" son casillas del dibujo (`pvuRegionPrenda`),
  **no** claves del catálogo. El catálogo real tiene 131 posiciones y el 100 % con medida.
- La restricción de tela de muestra **no es lógica: es una columna** (`pvuTipoTela.Id_TipoLogo`).
- El ERP guarda los hilos como **lista numerada** (`pvcatlogohil`), sin ninguna noción de
  área. El mapa por área es funcionalidad nueva, no una réplica.
- El emparejamiento del ERP es RGB crudo. Se conserva por paridad; la confianza se mide
  aparte, en Lab, y es lo que detecta el error que el ERP no ve.
- Aros (5.5, 8.5, 11, 13, 28), áreas de medida por tipo y el tope de 8 puntos: **cargados REAL**.

**Lo que sigue pendiente y por qué.** Tres vaciados de tablas que viven en la base de
producción, no en el código: `pvcatcolor` (hilos), `pvuTipoTela` (telas) y `pvuRegionPrenda`
(las casillas del dibujo). Ver `conocimiento/negocio/pendientes.md` #19 a #30.

**v32 sigue sin implementar.** v33 lo daba por hecho en una frase. Lo que v33 necesitaba de
v32 —`maximoPara()` y la matriz de límites— resultó estar ya en `aro-posicion.ts` y
`posicion-talla.ts` bajo otros nombres; el resto de v32 no se tocó y sigue abierto.

### El pilar del ajuste (2026-09-15, segunda vuelta)

El objetivo del proyecto, dicho en una línea: **que un logotipo que sube el cliente quede
ajustado al 100 % a las reglas del ERP, según el modelo, la talla y la posición — y que el
sistema diga qué le hizo.** Eso ya corre.

`src/lib/ajuste-logo.ts` lee la matriz real —131 posiciones, 868 combinaciones posición ×
talla, del volcado de `pvuPosicionPrenda`— y por cada arte devuelve: el máximo que aplica,
la medida final, el factor de reducción, el aro, el tamaño derivado, la clave del catálogo,
el precio de esa clave, **y la lista de cada cosa que se ajustó con la regla que lo obligó**.

Lo que se descubrió al construirlo, y que nadie sabía:

- **El precio del logotipo lo decide la posición.** 432 combinaciones de bordado solo
  admiten Chico ($38.79) y 115 admiten Grande ($111.21): **2.87× con el mismo arte**.
- **El máximo no depende del modelo.** Los once genéricos comparten la misma regla.
- **El máximo casi no depende de la talla.** Una posición de 131 lo ejerce.

Probado contra las **547 combinaciones de bordado**: todas ajustan, todas resuelven precio,
ninguna amplía el arte.

### El buzón del ERP

`datos-reales/importar/` tiene las cinco consultas SQL que faltan y un importador probado.
Cuando sistemas deje los CSV, `npm run datos:importar` los carga y los DEMO desaparecen
solos. Nadie tiene que escribir código ni capturar nada a mano.
