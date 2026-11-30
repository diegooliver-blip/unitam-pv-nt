# Decisiones de producto

Qué se decidió, cuándo, y —sobre todo— **por qué**, para que dentro de seis meses
nadie tenga que deducirlo del código. Lo más reciente arriba.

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
