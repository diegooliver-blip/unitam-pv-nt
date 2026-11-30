# Decisiones de producto

Qué se decidió, cuándo, y —sobre todo— **por qué**, para que dentro de seis meses
nadie tenga que deducirlo del código. Lo más reciente arriba.

---

## v44 · decisiones autónomas

### p9 · Sólo recortar (2026-11-30)

**Orden de Diego:** quitar toda la edición de imagen y dejar sólo el recorte, que se guarde de verdad.

**Causa raíz de «el recorte no se guarda de verdad»** (reproducida con un spec temporal contra
`npm run dev` antes de arreglar):

1. **La medida no seguía al recorte.** El píxel sí se guardaba (180×200 en el borrador), pero la
   medida en la prenda se quedaba la de la imagen SIN recortar (13 × 8.7 cm, proporción 1.49, para un
   recorte de proporción 0.9): la prenda, el precio por tamaño y el ERP seguían con el logotipo de antes.
   Falló `expect(|1.494 − 0.9|).toBeLessThan(0.05)` → recibido 0.594.
2. **La vía HD lo pisaba.** El guardado del arreglo no marcaba `editadoEnVivo`, así que la versión HD
   del pipeline (que llega segundos después con fotos reales) volvía a escribir la imagen sin recortar.
   El guardia era un `useRef` que además se pierde al desmontar. (Leído en `Logo.tsx`; no se dispara
   con el arte inyectado del spec.)
3. **Lo de Diseño seguía siendo lo de antes.** `arte.proceso` (recortada, recorte, vista con puntada →
   transformacion.png, PDF) y la elección del arte/vector en memoria (`imagen.recortada` de la ficha)
   eran del pipeline sobre la imagen sin recortar.
4. **«Recortar a mano» de «Editar logotipo»** mandaba lo marcado al recorte automático, que volvía a
   recortar a su modo: el resultado nunca medía el rectángulo.

**Qué se hizo.** El recorte es una sola escritura (`Logo.guardarRecorte`): PNG nuevo → `fondoBase`/
`logoNombre`, medida a la misma escala (`medidaTrasRecorte`), `anchoPx/altoPx`, contorno re-trazado,
`proceso` con el recorte (sin vista con puntada; viaja «Así lo dejamos»), elección del arte «Recorte
original, sin vectorizar» con el PNG recortado (el vector de la imagen entera ya no aplica). El
respaldo es `arte.sinRecortar` y el rectángulo `arte.recorteDelUsuario`: este último (4 números, sobrevive
siempre al borrador) apaga la HD y evita que el arte vuelva a pasar por el pipeline al recargar.

**Recorte en el cliente con canvas, no en el servidor con sharp.** El IIS sirve por http://IP (sin
contexto seguro) y el build de Node (.output) y Vercel no garantizan el binario nativo de sharp; además
no haría falta red para algo que el navegador hace igual. Coordenadas en `naturalWidth/naturalHeight`
(el navegador ya aplica EXIF al decodificar). Tope de 16 MP por lienzo (Safari de iPad no pinta más):
un recorte mayor se reduce en proporción (la imagen de trabajo del pipeline ya viene ≤ 2000 px por
lado, así que en la práctica no ocurre). El PNG vive en el borrador del pedido (`unitam:borrador`,
tabla `artes`, una vez por data URL); si la cuota no alcanza se suelta primero el respaldo junto con
la foto original, nunca el recorte. `pedido.json` no lleva el respaldo.

**Medida a la misma escala, no «al máximo».** Recortar QUITA arte: lo que queda mide lo mismo en la
prenda. Si se quiere más grande, se cambia la medida (o el tamaño en 4.3) como siempre.
## 2026-11-30 · v44 · decisiones autónomas

### P7 · Avisos de prenda (propuesta de Roberto)

El encargo: si el bordado cae sobre un doblez, corte o detalle de la prenda, el
sistema se lo dice a la colaboradora con el texto de Roberto («AVISO: Debes
mencionarle al cliente que esta prenda cuenta con un doblez en la parte de la
espalda…»). Esta entrega es la base (datos, motor, cola, registro y pruebas);
la pantalla del estudio la conecta otra ola.

- **La colección arranca vacía.** `datos-reales/negocio/caracteristicas-de-prenda.json`
  está en PENDIENTE: ninguna fuente dice DÓNDE está un doblez en la foto de un
  modelo. Las pruebas usan fixtures en la eval, no el JSON real.
- **Lo que sí dice el ERP se usa sin inventar.** Las instrucciones de taller
  (`pvcatloxlin.obs`) nombran bolsas, cierres, cintas y costuras por posición,
  sin geometría. Sirven para una cosa: si la posición pisa el detalle A
  PROPÓSITO («SELLAR BOLSA», «QUEDARA SOBRE LA COSTURA DE LA BATA»), ese tipo
  no avisa ahí (`tiposQueLaPosicionPisa`). No crean características.
- **Los obstáculos de la calibración son PROPUESTO.** Las cajas medidas a ojo
  sobre rejilla (`calibracion-por-modelo.generado.ts`) se convierten al vuelo en
  características PROPUESTO: aviso ligero «sin validar», nunca detienen. No se
  copian al JSON para no tener dos fuentes de la misma medida.
- **Sólo REAL detiene o pide confirmación.** PROPUESTO baja a informativo y no
  llega al cliente; PENDIENTE no entra al motor y se declara en `notas`.
- **Escala estimada no bloquea.** Si la escala cm→foto de la posición es
  estimada (`escalaDeLaPosicion().estimada`), un choque «impide» por polígono
  pasa a pedir confirmación: el choque podría ser de la escala, no de la prenda.
  Una regla por región completa sí bloquea (no depende de la escala).
- **Sin escala no hay choque inventado.** Los polígonos no se evalúan y el
  resultado lo dice (`sinEscala` + nota PENDIENTE).
- **Tocar no es chocar.** Un logo que sólo comparte borde o vértice con el
  detalle no avisa; el margen de 0.5 cm ya va dentro del rectángulo.
- **Severidad por omisión de los tipos que Diego no nombró** (resorte, refuerzo,
  tela con relieve, otra): informativo.
- **La medida máxima que deja de chocar se redondea hacia abajo al milímetro**
  y conserva la proporción del logo: lo que se promete no choca.
- **La confirmación viaja como una línea de `pvpedobserv`**, con el estilo de las
  notas de taller: «Aviso al cliente <modelo> <posición>: <línea> Informó
  <quién>, <AAAA-MM-DD hh:mm>.». La fecha se escribe como se guardó (ISO, sin
  zona del navegador) para que cliente y servidor den el mismo texto.

### P7 · Panel «Características de prenda» (`/interno/caracteristicas`)

Para que Roberto, Diseño o Diego carguen en el iPad dónde está cada doblez,
costura, bolsa o cierre, y que aplique en el estudio sin volver a desplegar.

- **Autenticación: la del panel interno que ya existía.** `PANEL_INTERNO_CLAVE`
  (la de `panel-tiempos.ts`), comparada en el servidor con `timingSafeEqual`
  sobre SHA-256, en CADA escritura (no hay sesión que robar). Sin la variable el
  panel no publica y lo dice. La pantalla abre en producción (se usa en el iPad),
  con `noindex`. Topes por IP en `limites.ts` (entrar 10/min, publicar 30/min,
  importar 6/min, lectura pública 240/min).
- **Dónde vive lo publicado:** Redis de Upstash (`KV_REST_API_*`, el mismo del QR,
  el buzón y el puente; sin Supabase): `caracpren:version` (INCR),
  `caracpren:vigentes` (hash id→última versión), `caracpren:historial` (lista,
  2000). Sin Redis y fuera de Vercel (IIS, dev): un JSON en `CARACTERISTICAS_DIR`
  (por omisión `.datos-servidor/`, ignorado por git). Vercel sin Redis: memoria
  de la instancia, con aviso en el panel.
- **Versionado:** versión global creciente; cada publicación guarda versión,
  quién (nombre capturado en el panel) y cuándo (ISO del servidor). Retirar es
  otra versión (`retirada: true`), no un borrado: el historial es de sólo agregar.
- **Combinación:** la semilla es el JSON del repo; por id gana lo publicado y,
  entre publicaciones, la versión más alta; una retirada esconde también a la
  semilla (`combinarCaracteristicas`).
- **Lectura pública** `GET /api/caracteristicas-de-prenda[?modelo=]`, sin datos
  personales (geometría + nombre de quien publicó/validó, que es procedencia).
  El estudio usará `caracteristicasVigentes(sku)` con caché de 5 min de la
  colección completa; si el servidor falla, lo último que llegó o la semilla, y
  lo declara (`fuente`). Aún NO está conectado al estudio (otra ola).
- **REAL exige quién validó y fuente.** El panel pide el nombre de quien validó;
  si no escriben fuente, se compone «Validado en la prenda por X en el panel de
  características (fecha)». PROPUESTO usa siempre la plantilla «sin validar»; el
  texto propio sólo se acepta en REAL (igual que el motor).
- **El marco del lienzo es el del estudio:** caja 2:3 con `object-cover` y la
  franja 3:4 central (`.prenda-coordenadas`: top 1/18, alto 8/9). Así (u, v)
  dibujado cae donde el motor lo evalúa.
- **Importar es todo o nada:** un archivo con un renglón inválido no se publica a
  medias. Las retiradas de un exportado no reviven al importar.
- **Ajuste táctil:** con asas de 44 px, un toque a menos de un asa de distancia
  de otra la elige en vez de agregar punto (el navegador lo ajusta). Para un
  doblez delgado: dibujar más ancho y arrastrar las asas.

---

## 2026-09-23 · El logotipo deja de ser una imagen

### El encargo

Que un cliente llegue al mostrador con una prenda en la mano y una foto fea de
su logotipo en el celular, y salga con el pedido levantado, su logotipo
convertido en un vector que Diseño pueda abrir en Wilcom sin volver a dibujarlo,
su firma amarrada a lo que de verdad vio, y un PDF en la mano.

### D1 · El encargo venía escrito contra otro repositorio

El plan describía una arquitectura de `apps/kiosko` + `apps/api` sobre Fastify y
Railway, y citaba como "arquitectura real" el commit `258a286`. Ese commit es el
**último de PRUEBA 1**, del 2026-09-09, y ese repositorio lleva desde entonces
congelado. PRUEBA 2 es una sola aplicación TanStack Start con `src/`, sin
backend aparte y sin `vercel.json`.

**Decisión:** se construye aquí, adaptado. Todo mapa de archivos del plan
original se sustituye por el real. No se importa código de PRUEBA 1 —de ahí se
heredan datos y reglas, no código.

### D2 · El ERP sí se puede leer

El plan repetía que el ERP es inaccesible y construía adaptadores y mocks sobre
esa base. Es falso desde el 2026-09-11: el código fuente está descargado en
`~/Documents/NT-ventas`, con 1 578 procedimientos almacenados y 219 tablas, y
`conocimiento/` ya tiene 142 reglas leídas de ahí con su archivo y su línea.

**Lo que de verdad falta son las FILAS**, no el código: las coordenadas de las
casillas del dibujo, las posiciones de 494 de 512 prendas, el mapa de sucursal a
tasa de IVA. Eso está pedido en `docs/PETICION A SISTEMAS.md`.

**Decisión:** ningún adaptador nuevo se construye sobre la premisa de no tener
acceso. Antes de declarar un hueco, se busca en `conocimiento/`.

### D3 · El vector se traza en el navegador

El plan asumía un pipeline en backend. Aquí no hay backend: todo el trabajo
actual del logotipo ya corre en el navegador sobre `canvas`
(`logo-imagen.ts:296`), y `sharp` solo se usa en un script de build.

**Decisión:** el trazado corre también en el navegador, junto al pipeline que ya
existe. No es una concesión: sale gratis por imagen, sin arranque en frío, sin
depender de la red, y sin mandar el arte del cliente a ningún tercero.

Vectorizador elegido: **imagetracerjs** (MIT, JS puro). La cuantización de color
**no** la hace él: la hace `colorthief.ts`, que es un puerto exacto del motor de
color del propio ERP, para que los colores del vector sean los que el ERP habría
elegido. Trazar y decidir la paleta son cosas distintas y las hace quien debe.

### D4 · El QR falla por dos razones, no por una

1. `attachSupabaseAuth` es middleware **global** de funciones de servidor, y
   `createSupabaseClient` lanza sin `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY`.
   Sin esas dos variables **ninguna** función de servidor se ejecuta.
2. El relevo guarda la imagen en un `Map` en memoria del proceso, que no
   sobrevive a varias instancias.

Ninguna tapa a la otra. Y las dos fallan **en silencio**: el celular dice "No se
pudo leer la imagen", culpando al archivo del cliente, y el sondeo de la tablet
se traga el error para siempre con un `.catch(() => {})`.

**Decisión:** se arreglan las dos, y se arregla el silencio. Un fallo de
configuración que se presenta como culpa del cliente cuesta media hora de
depuración cada vez y desgasta la confianza de mostrador en la herramienta.

### D5 · Un estado nuevo de procedencia: EXTERNO

Los umbrales de bordabilidad (altura mínima de letra, ancho mínimo de línea,
puntada máxima) vienen de documentación publicada de Wilcom y de guías de
digitalizadores. No son inventados, pero tampoco son de UNITAM: nadie los ha
confirmado contra las máquinas de la fábrica.

Marcarlos REAL sería mentir; marcarlos PENDIENTE obligaría a dejarlos sin valor
y perder información buena.

**Decisión:** un tercer estado, `EXTERNO`, que exige `fuente` **y**
`confirmadoConUnitam: false`. El validador lo vigila. Es endurecimiento, no
excepción: ahora hay una pregunta concreta que hacerle al área de Bordado en vez
de una cifra que nadie sabe de dónde salió.

### D6 · Falta un tap intocable

La cadena de evidencia son seis taps. En este repositorio solo existen **cinco**:
el consentimiento nunca se construyó —es una columna muerta en el esquema—.

**Decisión:** no se puede "no tocar" algo que no existe. El consentimiento se
construye, con su texto viniendo de `datos-reales/negocio/textos-legales.json` y
marcado como **no revisado por abogado** hasta que lo esté.

### D7 · Lo que no se automatiza, y se dice

El bordado de escritorio de Wilcom no tiene API, ni línea de comandos, ni
macros propias. Y aunque la tuviera, el underlay, la compensación de tirón, la
secuencia de puntadas, los trims, el texto chico y la lógica de gorra siguen
siendo trabajo de un digitalizador.

**Decisión:** el objetivo no es reemplazar a Diseño. Es que empiecen desde un
vector limpio a la medida correcta en vez de desde una foto. Prometer un archivo
de bordado terminado se descubre en la primera entrega y no se recupera.

### D8 · El total que se firma lo calcula la tablet, y eso hay que cerrarlo

Apareció al amarrar la firma a los parámetros del pedido. `cotizar`
(`src/lib/reno/cotizar.ts`) corre en el servidor y su comentario lo dice con
todas sus letras: "los montos nunca vienen del cliente". Pero **solo lo usa
RENO**. El total que el cliente ve en el cierre y que ahora queda sellado en la
firma sale de `pedido-erp.tsx:363`, que llama a `calcularTotales` en el
navegador.

Matiz honesto: no es una cifra inventada. Es el mismo motor puro
(`src/lib/calculo.ts`) y la misma Lista de Precios OFICIAL que usa el servidor,
así que en condiciones normales los dos números coinciden. Lo que falta es
autoridad: nada impide que un navegador manipulado mande otro importe, y una
firma que dice "aprobó estas cantidades y este total" merece que ese total venga
de donde no se puede tocar.

**Decisión:** se declara como hueco, no se parcha de pasada. El arreglo es
acotado —pedirle el total a `cotizar` en el momento de cerrar, como ya hace
RENO, y sellar la respuesta del servidor en vez de la cuenta local— pero toca el
camino del dinero y la pantalla de confirmación, y eso se hace a propósito y con
su propia verificación, no como efecto secundario de otra tarea.

### Lo que sigue bloqueado y no se resuelve programando

- **Los 301 hilos IRIS no tienen RGB.** La carta física no lo trae. Sin color
  medible no hay emparejamiento automático honesto. Se mide con un colorímetro:
  una tarde de trabajo que desbloquea dos funciones enteras.
- **No hay logotipos de prueba reales.** Sin treinta pares de "foto fea" y
  "versión limpia de Diseño" no se puede medir si el trazador mejora o empeora.
- **Qué telas admiten qué técnica** no está en ninguna tabla del ERP. Se buscó.
  Es una pregunta para Bordado.

## v44 · decisiones autónomas

| Proyecto | Decisión | Alternativa descartada | Por qué | Cómo revertir |
|---|---|---|---|---|
| 8A | Los 5 días de diciembre se cuentan **hábiles** (sin sábado ni domingo) | Días naturales | El plazo del NT cuenta hábiles (`EditorPedido.cs:1387-1402`); el default del prompt es «la misma unidad que el ERP» | `unidad: "naturales"` en `temporadas-de-entrega.json` |
| 8A | Activación conservadora: aplica si se levanta en temporada **o** si la fecha del plazo cae en ella | Sólo por fecha de levantamiento | Un pedido del 30-nov que se entrega el 3-dic también se atrasa | Quitar `porEntrega` en `aplicarTemporada` |
| 8A | Aplica a Super Fast y a normal | Sólo Super Fast | Diego: «aunque sea SUPER FAST» implica también el normal | `aplicaA` en la tabla |
| 8A | Una fecha **capturada a mano** no recibe temporada | Sumársela también | La capturada es la que ya se acordó con el cliente; hoy ninguna pantalla la captura | `armar.ts`, rama `capturada` |
| 8A | La tabla de temporadas vive en un JSON del repo (cambiarla requiere publicar) | Panel editable sin desplegar | 8A tenía que salir hoy; el panel editable queda para 8B/8C (C36 sigue pendiente) | — |
| 8A | Sin calendario de días inhábiles del ERP: sólo se saltan fines de semana | Inventar festivos | NO verificado que el ERP tenga calendario; no se inventa | — |
| P8B | Super Fast = primer día del calendario de `Spu_SuperFastInfo` con Resta ≥ piezas (bordado 1/2/5/7 → B, impresión 3/8 → I); Super Fast sin bordado ni impresión se calcula como normal y se avisa | Tomar siempre «mañana» | Es lo que enseña el rayito del NT (`UscSuperFast.cs:26`) y lo que exige `ValidaSuperFast` (`EditorPedido.cs:3113-3163`) | `calcularEntregaEnVivo`, rama Super Fast |
| P8B | El corte de las 16:00 se toma con la hora del **servidor SQL** (`GETDATE()`), y el servicio lo vuelve a aplicar sobre «hoy» | Hora de la tablet | La tablet puede traer mal la hora; el SP usa la del servidor | `SQL_SUPER_FAST_CALENDARIO` |
| P8B | El corte compara la fecha completa, no `day(Fecha) = day(getdate())` como el SP | Copiar el `day()` del SP | El SP también pone en 0, pasadas las 16:00, el mismo día del mes siguiente; es un defecto, no una regla | Volver a `DAY(t.Fecha) = DAY(GETDATE())` |
| P8B | **Festivos** (`pvDiasFestivos`) no cuentan como día hábil en el plazo, en la temporada ni en Super Fast. MEJORA sobre el NT, que no los usa; se enseña como ajuste aparte («+1 día hábil por festivo») | Copiar al NT y entregar en festivo | Prometer un día que no se trabaja es la falla que Diego quiere quitar | Pasar `festivos: []` al cálculo |
| P8B | El traspaso entre tiendas **no** suma días: se dice «+ el tiempo de traspaso que confirme la tienda» y la fecha se marca «desde el…» | Inventar 1-2 días | El ERP no tiene ese dato (PENDIENTE, propuesta a Sistemas) | — |
| P8B | La existencia «aquí» es la de NORTE (`SUCURSAL_DE_CONSULTA`) y el plazo el de PRUEBAS (`SUCURSAL_DEL_ENVIO`); la sucursal la pone el servidor, no la tablet | Mandarla desde la tablet | Misma regla que el resto del pedido (hardcodes, Diego 2026-10-07) | `revisar-entrega.ts` |
| P8B | Tiendas ordenadas: primero las que cubren TODO lo que falta, luego por piezas que pueden mandar, luego por existencia y nombre; las que están en conteo físico no aparecen | Orden alfabético | Una sola llamada resuelve el traspaso | `existenciaDelPedido` |
| P8B | `fechaent` y el comprobante usan la fecha del servicio cuando el ERP contestó o se capturó el rayito a mano; si no, la de 8A (plazo + temporada) | Bloquear el envío sin ERP | Diego quitó los candados del envío (2026-10-26) | `entregaDesdeElServicio` en `armar.ts` |
| P8B | La fecha del **rayito capturada a mano** sí recibe temporada (a diferencia de la «fecha capturada» de 8A) | Dejarla como está | Es la fecha del NT sin temporada, justo la que Diego dice que está mal | `conAjustes`, rama `capturada-a-mano` |
| P8B | Rutas nuevas del bridge con scopes existentes (`existencias:leer`, `sucursales:leer`) | Scope nuevo `entrega:leer` | No obliga a reemitir la llave de Vercel | `bridge/consultas-entrega.ts` |
| P8B | Caché de 60 s en el servicio (además del TTL del bridge); la respuesta vale hasta el corte de las 16:00 (Super Fast) o la medianoche | Sin caché | Dos toques seguidos no deben pegarle dos veces al ERP | `CACHE_MS` |
### P4 · Atrás al paso inmediato anterior (2026-11-30)

Orden de Diego: «Revisar el funcionamiento completo de los botones de ATRAS, para
no confundir y que me regrese al paso inmediato de atrás». Matriz medida con
`e2e/v44-p4-atras.spec.ts` contra `vite dev` (nodo × pantalla/flecha/navegador).

- **Diagnóstico (antes):** de las filas medidas, dos fallaban de verdad. H7
  confirmada: un doble toque en Atrás retrocedía DOS nodos (catálogo → correo,
  saltándose factura). H6 confirmada: tras el folio el atrás del navegador se
  quedaba en el comprobante sin hacer nada. Descartadas: H1 (el router sólo tiene
  "/"; los sub-pasos viven en estado y el historial tiene UNA centinela, así que
  no se mezclan), H2 (no hay `navigate`/`redirect` del router en `src/`; la
  centinela y la pila sólo escriben con `replaceState`), H3 (carrito, hoja de
  prenda y «¿seguro?» se cierran primero), H4 (el cierre regresa a 3 sin bordado
  y a 4.3 con bordado), H5 (las partidas siguen en el borrador tras cada atrás).
- **Un solo servicio** (`src/lib/atras.tsx`): los niveles siguen diciendo CÓMO se
  retrocede dentro de cada pantalla (no se reescribió 4.3 → 4.2 → 4.1 ni la
  alarma de salida, que son DEFINIDO); encima vive una **pila explícita de
  nodos** (`fijarNodo`, `usePilaAtras`, `useDestinoAtras`). Nodo = paso marcado +
  sub-nodo (`useSubNodo`: turno del alta, página del catálogo, hoja) o la capa del
  carrito. Avanzar empuja; atrás saca uno; un salto a un nodo visitado recorta; una
  capa que se cerró al avanzar no se queda en la pila.
- **Una centinela, no una entrada de historial por nodo.** La pila viaja en el
  `history.state` de la centinela (y en `sessionStorage`) y se rehidrata al
  recargar. No se hace `pushState` por nodo: el «adelante» del navegador no
  puede rehacer un paso (reabriría estados que ya no existen) y el gesto de
  Safari mostraría instantáneas viejas de la misma URL. El popstate (botón del
  navegador y gesto del iPad) pasa por el mismo `volver()` que la flecha y el
  «Atrás» de la pantalla.
- **Candado del doble toque por `event.detail`, no por reloj.** Un reloj de
  300–350 ms no sirvió: el paso se pinta en milisegundos (el segundo toque ya
  llegaba con el nodo nuevo) y un reloj largo se come dos toques deliberados
  seguidos. El segundo toque de un doble toque trae `detail ≥ 2` y se ignora.
- **Tras el folio**, atrás (navegador y el «Atrás» del comprobante) es «Siguiente
  cliente» (`location.replace("/")`): el pedido enviado no queda en el historial.
  La flecha del encabezado sigue apagada con folio (cero cambios visuales al
  encabezado).
- **«Atrás · destino»**: los «Atrás» de pantalla (catálogo, estudio, cierre) usan
  `BotonAtras`: misma etiqueta y lugar, destino en letra menor, nombre accesible
  «Atrás» (no rompe pruebas ni lectores) y `data-destino`. En el primer nodo no se
  muestra.
- **RENO `navegar`** entra por `pedirNavegacion` (`src/lib/reno/navegar.ts` →
  evento `unitam:navegar-a` → caminos del hilo en la ruta). Hoy ningún componente
  ejecuta en la tablet las acciones de RENO; el adaptador queda listo.
- **Firma:** no se tocó `lib/firmas.ts`; mirar sin editar conserva la firma y
  editar la invalida (`v36-firma-invalidacion`, `v54-atras-desde-la-firma` en
  verde).
- **Pendiente en dispositivo:** video del gesto de deslizar de Safari en iPad y
  confirmar que iPadOS cuenta `detail = 2` en el doble toque.
## v44 · decisiones autónomas · «Lo que suele comprar» (2026-11-30)

Pedido de Diego: «mostrar de manera automática, en el catálogo, las prendas que ESE cliente en
específico suele comprar». Lógica pura `src/lib/habituales.ts` (prueba `npm run datos:probar:habituales`),
ruta de solo lectura `GET /clientes/:clave/prendas?meses=24` (`/erp/cliente/:clave/prendas` en directo),
e2e `e2e/v44-p1-habituales.spec.ts`.

- **Producto = modelo de 10** (estilo); el color es la variante (posiciones 11-12 del modelo de 13,
  como `SUBSTRING(clave, 11, 2)` de spu_Pedidos_Sel). Una tarjeta curada de 10 también cuenta.
- **Afinidad** = Σ por PEDIDO distinto que contiene el producto de 0.5^(días/180); ventana 24 meses;
  desempate piezas y luego fecha. «Lo compra seguido» con ≥ 2 pedidos; «Compró la última vez» con 1.
- **Color propuesto** = el de mayor puntaje que tenga tarjeta en el catálogo; si no, el siguiente.
  En la ficha se cambia a un toque (los colores comprados primero, luego los demás del modelo).
- **Tallas** = la curva de su compra más reciente, con la clave del ERP (0M, XL), igual que la ficha.
  Nada de cantidades prellenadas.
- **Cancelados**: fuera por `Pvcatestatus.Descripcion LIKE '%CANCEL%'`, la misma regla que
  `esCancelada` (el catálogo de estatus no está en `conocimiento/`; no se supone un código).
  **Prendas**: clase PT_ menos PT_CONCEPT, con el mismo ISNULL de tres `iv00101` que spu_Pedidos_Sel.
- **Descontinuadas** (sin tarjeta para ningún color): no se muestran; van al reporte de la consola
  (`[habituales] … sin equivalente en el catálogo`). **Agotadas**: al final y deshabilitadas.
- **Dónde se ven**: no en una fila aparte. Una fila propia empujaba la rejilla fuera de la pantalla en
  el iPad (medido 1080×810). Las tarjetas son las PRIMERAS celdas de la página 1 (después de
  DIGITALIZACIÓN; hasta 8, y nunca toda la fila), con la MISMA `TarjetaPrenda` del catálogo, insignia y
  razón («3 pedidos · último hace 20 días · azul marino, 0M a XL»). Arriba, un renglón
  «Lo que suele comprar» con «Ver todas (n)» (la rejilla enseña sólo las habituales) y «Ocultar».
  No se repiten abajo.
- **Se ocultan** al buscar (las habituales llevan «Lo compra» y suben entre las de igual relevancia:
  cobrable y con foto, antes del ranking general) y también con familia, género o vitrina elegidos.
- **Carga**: se pide en paralelo desde el paso 1 (junto al historial), caché 10 min por cliente,
  estado atado a la clave (otro cliente = nada del anterior). El catálogo no espera: línea de esqueleto
  ≤ 2 s; luego chip «Lo que suele comprar (n)». Un fallo de esta ruta no pinta «ERP caído».
- **Respaldo**: si el bridge no tiene la ruta (el de producción hasta reiniciarlo con este código), se
  usan los modelos de `?n=5` (los últimos 5 pedidos). `?todos=1` no sirve: no trae modelos. En
  respaldo la razón no dice tallas.
- Precio: siempre el vigente de la lista del pedido (no se tocó `cargos.ts` ni `/api/cotizar`).

## v44 · decisiones autónomas · P3 · Vocabulario (2026-11-30)

Orden de Diego: «Algunos botones y secciones tienen títulos con palabras clave de versiones
anteriores, se debe de actualizar para que todo el proceso tenga lógica.»

- **Inventario por dos vías.** Estática: AST de TypeScript sobre src/ (`evals/datos/textos-visibles.ts`;
  texto JSX, atributos visibles, mensajes, PDF y las guías de RENO; los archivos GENERADOS desde el
  ERP o Drive no cuentan). En vivo: `innerText` de 10 pantallas del recorrido completo
  (`e2e/v44-p3-vocabulario.spec.ts`). Salida `docs/inventario-textos-v44.md`
  (`scripts/inventario-textos.ts`).
- **«Pedido» y no «Carrito».** Conviven para lo mismo y el resto del proceso dice «pedido» («¿Así va
  tu pedido?», «Levantar el pedido»). Los testids (`carrito-partida`, `vaciar-carrito`) no cambian; se
  agregaron `hoja-del-pedido`, `abrir-pedido`, `cerrar-pedido`, `agregar-al-pedido` y
  `ver-pedido-y-continuar`, y las pruebas (85 archivos de e2e y el arnés de entrenamiento) ya no buscan
  el texto sino el testid. `useNivelDelCarrito` (atrás) también lee testids, no el aria-label.
- **El pie del Pedido dice «Personalizar logotipo» con y sin pendientes.** Los dos botones nunca
  conviven y hacen lo mismo (abrir el estudio en la prenda que toca); «Editar logotipo nuevo» sugería
  otra acción. Con pendientes conserva el contador «(N faltan)».
- **«Pedido Fast», no «Super Fast».** El encargo proponía «Super Fast», pero «Pedido Fast» está
  DEFINIDO por Diego (2026-10-08, 2026-11-24): se quitó «express» y se dejó «Super Fast» sólo donde se
  cita el calendario o el mensaje literal del ERP. Se propone a Diego unificar si prefiere «Super Fast».
- **«Bordar» (hoja de la prenda) y «Bordado» (hilo del encabezado) no se tocaron**: son textos
  DEFINIDOS y el encabezado no se toca en esta entrega. Quedan propuestos.
- **Marca de procedencia**: «por confirmar» en pantalla y «POR CONFIRMAR» en el PDF (la caja de la
  marca en el PDF se ensanchó de 52 a 64 pt para que quepa). El tipo interno `"DEMO"` no cambia.
- **Nombre accesible = texto visible.** El recorrido revisa cada botón con `aria-label`: el de la
  etiqueta «Total» del hilo no decía «N pendientes»; ahora sí. Los dos de la compuerta del estudio
  («Un logotipo» / «Un texto») quedan en los pendientes del estudio.
- **RENO**: guía del flujo reescrita a los dos momentos y a los nombres de pantalla de hoy; el eval
  «es otro cliente» comparaba la etiqueta vieja literal («paso 1») y ahora busca «Datos del cliente».
- **Lista blanca del barandal** (con fecha 2026-11-30): mensajes literales del ERP, documentos que no
  ve el mostrador (paquete de Diseño, matriz de reglas, censo de procedencia, servidor) y el estudio
  mientras se reescribe. *(La excepción del estudio se quitó al integrar v44/estudio: sus pendientes
  del glosario ya se aplicaron.)*

## v44 · decisiones autónomas · Estudio limpio, 3 posiciones y avisos por prenda (2026-11-30)

**P6 · Estudio limpio** (`e2e/v44-p6-metricas.spec.ts`; línea base = `c0e75146`, el estudio antes de
esta rama). Playwright en iPad horizontal 1180×820, iPad vertical 820×1180 y 1920×1080, tres tareas
guionadas (logotipo existente en 1 posición; logotipo nuevo en 2; texto bordado), fuera del encabezado
y de la barra de estado; lo que está dentro de un `<details>` cerrado no cuenta (no se pinta).

| Suma de 3 pantallas × 3 tareas, por estado | Antes | Después | Cambio |
| --- | ---: | ---: | ---: |
| Interactivos visibles | 1,114 | 849 | −23.8 % |
| Caracteres visibles | 30,066 | 23,329 | −22.4 % |
| Toques (pointerdown reales) | 39 | 39 | 0 |
| Tiempo guionado | 59.4 s | 60.1 s | +1.2 % (ruido) |

Las metas (−40 % / −50 %) **no se alcanzan sin romper una regla**. Lo que queda a la vista y por qué:
los puntos verdes de la prenda (6–8 por estado: son la posición y los usa el barrido permanente v98),
las 4 vistas en columna (DEFINIDO 2026-10-14/18), los 16 hilos del texto (elegir hilo es obligatorio y
no hay dato de uso por hilo para enseñar menos sin inventar), «Este pedido lleva bordado» (tap
intocable) y la tira de sub-pasos con las pestañas Posición/Tamaño (anclas de ~40 pruebas).

Inventario (decisión por control):
- **A «Más opciones» (un toque):** técnica y su precio, «Mismo logotipo en todas», «Nota para el
  taller» y Pedido Fast (`MenuDeTamano`); letra, mayúsculas/minúsculas y «un nombre por pieza» del
  texto (`TextoCompleto`; la letra nace en la del ERP); zoom/fondo y catálogo de hilos
  (`SeccionDeHilos`: «Zoom y fondo», «Agregar hilo del catálogo»).
- **Fusionar:** −, %, + y «Ver de cerca» de la cámara → un botón «Zoom» con etiqueta.
- **Ayuda contextual (una línea):** «Toca un punto verde…» (dos renglones) → una línea que cambia
  según se coloque o se ajuste; subtítulo del 4.1 → «Elige logotipo o texto.».
- **Retirar (duplicado u obsoleto):** subtítulos de «Logotipo/Texto» y de las tres burbujas (repetían
  las burbujas), la pregunta visible «¿Cómo nos pasa su logotipo?» (queda como nombre accesible),
  «Pídele su arte…», «0 de 3 renglones de texto…» (sólo sale en el tope), el paso actual de la tira
  como botón (no hacía nada), «Texto en el pecho» fuera del estudio (resultado e hilos), y «esta
  posición admite hasta 13 cm (Chico)» → «hasta 13 cm».
- **Siempre a la vista:** logotipo, posición, medida, Generar, Atrás, los 6 taps y los avisos de costo
  (digitalización, recodificación, «N artículos distintos · se cobra…»). La digitalización salía DENTRO
  de «Nota para el taller»: ahora va afuera.

**P5 · 3 posiciones + «Más».** `rankingDePosiciones` (`src/lib/posiciones-mas-usadas.ts`): lo que ya
usa el cliente identificado («La usa este cliente», de sus últimos pedidos con este modelo vía
`bridge.pedido`) → uso real por modelo/talla → por clase → orden del ERP. Fuente: COUNT(*) de
`pvPedKitLog`, 6 meses (2026-04-26 a 2026-10-26, corte 2026-10-26); el script acepta `--meses 24` y no
se corrió (sin credenciales). Sólo se ordenan las posiciones que el estudio ya ofrece para esa prenda,
técnica y talla (`renglonesDelPunto`). Zonas junto a la prenda (a la derecha; abajo en vertical), sólo
al arrastrar o con el logotipo tomado. **Decisión:** los puntos verdes NO se esconden al arrastrar: el
barrido permanente v98 suelta en puntos fuera de las 3 («Cuello derecho») y espera su selector. Si
Diego los quiere escondidos durante el arrastre, es CSS más ajustar v98.

**P7 · Zona única de avisos**, arriba del panel de tamaño. Entran el motor de la prenda (publicado +
obstáculos de calibración como PROPUESTO), medida máxima, digitalización y recodificación por sus
adaptadores; los de costo ya están a la vista junto al tamaño y la tarjeta no los repite; existencia
no vive en el estudio (la revisa el cierre). «Impide y REAL» se guarda en la elección
(`avisoQueImpide`) y apaga «Generar»; alternativas = posiciones de la prenda que no chocan y la medida
máxima. «Quién» = agente de la tablet · sucursal. `pvpedobserv.observaciones` es `varchar(max)`: no hay
tope de columna; cada línea se recorta a 240 caracteres con «…». La compuerta «Logotipo/Texto» conserva
`aria-label` «Un logotipo»/«Un texto»: ya sin subtítulo, el texto visible está contenido en el nombre
(WCAG 2.5.3) y no se migraron las pruebas que lo usan.

## v44 · decisiones autónomas · P5 · Sólo las 3 sobre la prenda (2026-11-30)

**Sustituye la «Decisión» de P5 de arriba** («los puntos verdes NO se esconden al arrastrar»). Manda el
texto de Diego del 30-nov («al arrastrar un logotipo, que me salgan solo las 3 posiciones MÁS usadas,
las demás, agregar un botón de "MÁS" y ahí dentro esconder TODAS las demás»), más reciente que el
barrido v98 del 25-nov.

- **Con un logotipo en la mano** (arrastrado desde la tira, uno puesto que se mueve, o tomado con un
  toque): las 3 zonas + «Más (n)»; de los puntos verdes sólo se ven los que contienen una de las 3
  (`data-top-clave`), y soltar o tocar ahí la coloca EXACTA en esa clave si está libre (si la ocupa
  otro bordado, sigue la regla de siempre: intercambio o selector). Los demás puntos se ocultan
  (`visibility: hidden` bajo `.prenda-coordenadas[data-solo-tres]`) y además **no se miden** como
  destino (`excluir` del gesto): soltar donde estaban regresa el logotipo, nunca cae en el oculto más
  cercano. Nada se elimina: siguen en «Más» y, en reposo, se ven todos.
- **El punto donde ya está ese logotipo** se sigue viendo aunque no sea de las 3
  (`data-es-donde-esta`); no recibe el arrastre (su propia zona lo regresa).
- **Un TEXTO no entra en la regla de 3**: su regla es la del 25-nov (DEFINIDO «El texto sólo se
  arrastra al pecho»: las zonas sin posición de texto se ven «no disponible»), que ya deja ≤ 2 zonas
  válidas. Con un texto en la mano las 3 zonas y «Más» (posiciones de logotipo) no salen ni lo reciben.
  *Propuesta para Diego:* si quiere el texto también sin los puntos «no disponible», es cambiar esa
  entrada del 25-nov.
- **Barrido v98** reescrito: las 3 por arrastre (caso 2 a su zona; caso 3 al punto verde de otra de
  las 3), las demás por «Más» y su nombre (caso 1 «Cuello derecho»; 9b «Más» + Escape). Al soltar un
  logotipo en un punto ya no sale selector (sigue en el menú del punto y para el texto).
- Medido (build de producción, `vite preview`): camisa CACSML0A2203C, durante el arrastre 3 zonas +
  «Más (120)» y 3 puntos visibles (Pecho derecho 0803O2, Pecho izquierdo 0803O0, Manga derecha
  0801YZ); 7 puntos ocultos. v44-p5 9/9, v98 2/2, v44-p7-aviso 9/9, v44-p2 + v44-p4 9/9.
