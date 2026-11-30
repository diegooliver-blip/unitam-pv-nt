# Decisiones de producto

Qué se decidió, cuándo, y —sobre todo— **por qué**, para que dentro de seis meses
nadie tenga que deducirlo del código. Lo más reciente arriba.

---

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
