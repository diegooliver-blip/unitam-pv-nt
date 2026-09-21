# Guardián de la posición del bordado

**Estado:** propuesta. Nada de esto está implementado todavía.
**Fecha:** 21 de septiembre de 2026.
**Alcance:** un agente que vive en la plataforma, no una herramienta de desarrollo.

---

## 1. Una sola responsabilidad

El guardián contesta **una** pregunta, siempre la misma, cada vez que alguien ajusta
un logotipo:

> ¿El logotipo está cayendo donde de verdad se puede bordar en esta prenda?

Y dentro de esa pregunta, la regla que motivó su existencia:

> **Un logotipo nunca se borda encima de la bolsa. Va arriba de la bolsa, jamás sobre ella.**

No opina de diseño. No elige colores. No mide centímetros —eso ya lo hace
`ajuste-logo.ts`—. No decide el aro. Revisa una cosa y la revisa siempre.

**Por qué esa regla no es cosmética.** Una bolsa tiene dos o tres capas de tela, una
costura perimetral y a veces un refuerzo. Bordar encima cose la bolsa a la prenda y la
inutiliza, y el bastidor no puede tensar parejo sobre el escalón de la costura: la
puntada sale corrida. No se puede descoser sin dejar marca. Es un defecto que se
descubre con la prenda terminada, con el pedido ya cobrado y firmado.

---

## 2. Por qué hace falta: lo que hace el sistema hoy

Hoy el logotipo se dibuja sobre la foto de la prenda en **cinco puntos fijos en
porcentaje**, los mismos para todas las prendas (`src/lib/bordado.ts:130-141`):

| Encuadre        | x   | y   | ancho máx |
| --------------- | --- | --- | --------- |
| Pecho derecho   | 33% | 31% | 15%       |
| Pecho izquierdo | 67% | 31% | 15%       |
| Frente centrado | 50% | 34% | 22%       |
| Espalda         | 50% | 24% | 26%       |
| Manga           | 84% | 47% | 12%       |

Esos porcentajes se aplican tal cual sobre la foto
(`BordadoEnLaPrenda.tsx:240-241`, `Paso3Bordado.tsx:337-338`), y las fotos son **261
modelos distintos** —bata, camisa, playera, overol, filipina, chamarra— cada uno con
su corte, su encuadre y su bolsa en un sitio distinto (`src/lib/fotos.ts`, cabecera).

La consecuencia es directa: **el 67% / 31% de una playera sin bolsa y el 67% / 31% de
una camisa industrial con bolsa de parche son el mismo número**, y nada en el sistema
sabe que en la segunda ese punto cae sobre la bolsa. La única variación que existe hoy
es para la manga vista de lado (`bordado.ts:229-234`); de la bolsa, nada.

---

## 3. El hueco de dato, declarado antes de diseñar nada

Se revisó el dato real antes de escribir este documento. **La bolsa no existe como dato
en ninguna parte del proyecto:**

- **Cero menciones** de `BOLSA` o `BOLSILLO` en `src/lib/datos-reales.ts` (medido:
  0 coincidencias sobre el archivo completo).
- Los SKU no tienen campo de bolsa. Sus campos son: `sku`, `modelo`, `talla`,
  `tallaOrden`, `genero`, `material`, `manga`, `color`, `descripcion`, `precio`,
  `lista`.
- Las **9 548 reglas de posición** del ERP nunca nombran la bolsa. Sí nombran la
  **plaqueta** —la tira de botones— en 1 045 renglones y 14 claves distintas
  (`0801DZ`, `080195`, `0801BX`, `0801KG`, `0801PV`, `0801PW`, `08032J`, `08033K`,
  `0803A8`, `0803B0`, `0803NU`, `0805JP`, `0805VA`, `08092Q`). La plaqueta es la
  referencia que usa el ERP para decir dónde va el bordado; la bolsa nunca aparece.
- Tampoco existe el **ancho real de la prenda tendida en centímetros**, que ya está
  declarado como hueco en la cabecera de `src/lib/bordado-en-prenda.ts` y en
  `datos-reales/MASTER-DATOS-REALES.md` §8.

**Qué significa esto.** El guardián no puede nacer preguntándole al dato dónde está la
bolsa, porque el dato no lo sabe. La primera parte de este trabajo es **capturar la
geometría de la bolsa**, y hasta que exista el guardián tiene que poder contestar
"no lo sé" —nunca "está bien"—. Ver §5 y §9.

---

## 4. Qué tipo de agente es, y por qué no es un LLM contestando en cada pedido

El encargo dice "un agente de IA que revise siempre". La forma de cumplirlo sin romper
dos reglas duras del proyecto es partirlo en dos piezas:

### 4.1 La visión corre UNA vez por modelo, fuera del mostrador

Un modelo de visión mira las cuatro vistas de cada uno de los 261 modelos y propone
dónde está la bolsa. Eso corre **en un script de ingesta, no en la tablet**, y su
salida **no se usa hasta que una persona de UNITAM la revisa y la aprueba**. Lo
aprobado se guarda como dato real, con su origen anotado.

### 4.2 En la tablet, el guardián es determinista

En el mostrador el guardián es aritmética sobre ese dato ya capturado: dos rectángulos
y una comparación. Sin red, sin latencia, sin costo por pedido, y **con el mismo
resultado siempre**.

**Por qué así y no un LLM en vivo:**

- **La firma es cadena de evidencia legal.** Los 6 taps intocables terminan en una
  firma que aprueba un diseño que el cliente vio. Si lo que se aprueba dependiera de
  una respuesta generativa que puede variar entre dos corridas idénticas, no habría
  nada que reconstruir cuando el cliente reclame. La comprobación que respalda una
  firma tiene que ser reproducible.
- **El mostrador no puede depender de la red.** Un pedido no se puede quedar detenido
  porque un proveedor tarda. El guardián debe contestar en el mismo frame.
- **Costo.** Alto volumen diario × una llamada por ajuste es un gasto recurrente para
  resolver una comparación de rectángulos.

La inteligencia está en **leer la bolsa de 261 fotos sin que nadie las marque a mano**
—que es trabajo real y es donde el modelo aporta—, no en repetir una resta en cada
pedido.

---

## 5. De dónde saca la bolsa, en orden de preferencia

1. **Geometría capturada por modelo.** Un archivo derivado nuevo,
   `datos-reales/derivados/bolsas-por-modelo.json`, con la caja de la bolsa en
   porcentaje de la foto, por modelo y por vista, y el origen de cada renglón
   (`vision-revisada`, `medida-a-mano`, `sin-bolsa`). Es la fuente de verdad.
2. **Declaración del catálogo, si algún día llega.** Si el ERP llega a exponer un campo
   de bolsa por modelo, manda sobre lo anterior y el archivo derivado pasa a respaldo.
3. **Nada.** El modelo no está en el archivo. El guardián devuelve `no-se-puede-saber`
   y lo dice en pantalla. **No se aprueba en silencio y no se inventa una bolsa.**

> Hay un caso que también es dato y hay que capturarlo explícitamente: **la prenda no
> tiene bolsa**. "Sin bolsa" y "no sé si tiene bolsa" no son lo mismo, y confundirlos
> es lo que haría inútil al guardián: el primero pasa, el segundo avisa.

---

## 6. El contrato

```ts
// src/lib/guardian-posicion.ts — módulo puro: sin React, sin DOM, sin red.

export type Caja = {
  /** Todo en % de la foto, esquina superior izquierda = 0,0. */
  xPct: number;
  yPct: number;
  anchoPct: number;
  altoPct: number;
};

export type Bolsa =
  | { estado: "con-bolsa"; caja: Caja; origen: "vision-revisada" | "medida-a-mano" }
  | { estado: "sin-bolsa"; origen: "vision-revisada" | "medida-a-mano" }
  | { estado: "sin-capturar" };

export type Entrada = {
  /** El modelo de 13 caracteres, la misma llave que usa `fotos.ts`. */
  modelo: string;
  /** "Frente", "Espalda", "Lateral derecho", "Lateral izquierdo". */
  vista: string;
  /** Dónde va a quedar el bordado, ya resuelto por el flujo. */
  bordado: Caja;
  /** La clave de la posición del catálogo real, p. ej. "0801DZ". */
  posicionClave: string;
  bolsa: Bolsa;
};

export type Veredicto =
  | { estado: "pasa" }
  | {
      estado: "no-pasa";
      /** Qué se rompió, en el idioma del mostrador. */
      motivo: string;
      /** Dónde SÍ cabe, si cabe en algún lado de esta misma posición. */
      sugerencia: Caja | null;
    }
  | { estado: "no-se-puede-saber"; motivo: string };

export function revisarPosicion(e: Entrada): Veredicto;
```

### Las comprobaciones, en orden

1. **`sin-capturar` → `no-se-puede-saber`.** Se corta aquí. No se sigue revisando con
   una bolsa supuesta.
2. **`sin-bolsa` → `pasa`.** No hay nada que esquivar.
3. **Traslape.** Si la caja del bordado y la caja de la bolsa se cruzan en un solo
   píxel → `no-pasa`. No hay tolerancia de traslape "chiquito": una esquina del bordado
   sobre la costura de la bolsa ya arruina la prenda.
4. **Arriba, no al lado ni abajo.** El borde inferior del bordado tiene que quedar por
   **encima** del borde superior de la bolsa, con una separación mínima
   (`SEPARACION_MINIMA_PCT`, ver §10). Quedar a un costado de la bolsa no cuenta como
   "arriba de la bolsa": el encargo es explícito.
5. **Sugerencia.** Cuando no pasa, se calcula la caja más alta que sí cumple,
   conservando x y la proporción, y **se propone**. Si ni así cabe, `sugerencia: null` y
   el motivo dice que hay que cambiar de posición o bajar el tamaño.

---

## 7. Cuándo corre

**Siempre que exista un bordado con posición y una prenda con foto.** En concreto:

- Al elegir o cambiar la **posición** (bloque "El lugar" del estudio).
- Al cambiar el **tamaño** (los atajos de cm y los campos de ancho/alto).
- Al cambiar la **talla**, que puede mover el tope de la posición.
- Al **retocar el arte**, porque cambia la proporción y con ella la caja.
- Al cambiar de **prenda** dentro de la partida.
- **Antes de firmar**, como última revisión, aunque nada haya cambiado.

### Relación con los 6 taps intocables

El guardián **no agrega un séptimo tap**. No pide confirmación propia ni interrumpe con
un modal. Se comporta así:

- `pasa` → **no se ve nada**. Un guardián que felicita en cada pedido se vuelve ruido y
  se deja de leer.
- `no-pasa` → un aviso pegado al dibujo de la prenda, con el motivo en una línea y, si
  la hay, un botón **"Subirlo a donde sí cabe"** que aplica la sugerencia. El botón es
  opcional: quien atiende puede ignorarlo.
- `no-se-puede-saber` → la misma franja, en tono de dato pendiente, diciendo que de esa
  prenda no se tiene capturada la bolsa y hay que revisarlo a ojo.

**El paso de firma sí lo bloquea.** Un `no-pasa` vivo impide llegar a la firma hasta que
se corrija o alguien lo libere a mano dejando constancia de quién lo liberó —igual que
un logotipo sin autorizar—. Un `no-se-puede-saber` **no** bloquea: avisa, porque no es
un error del pedido sino un hueco nuestro, y detener la venta por un dato que no
capturamos sería cobrarle al cliente nuestra deuda.

---

## 8. Lo que el guardián tiene prohibido

- **Mover el logotipo por su cuenta.** Propone; no aplica. Lo que se firma lo movió una
  persona.
- **Inventar la bolsa.** Ni "suele ir aquí", ni un promedio de los otros modelos, ni un
  porcentaje razonable. Sin dato capturado, `no-se-puede-saber`.
- **Aprobar en silencio.** No existe un camino donde el guardián no conteste.
- **Tocar la medida, el aro, el tamaño cobrable o el precio.** Esos tienen un solo dueño
  (`ajuste-logo.ts`) y ya costó trabajo que fuera uno solo.
- **Depender de la red para contestar.** Ver §4.2.

---

## 9. Dónde se conecta

| Pieza                                                     | Qué le toca                                                                                                                              |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/leer-bolsas.mjs` _(nuevo)_                       | Pasa las 4 vistas de los 261 modelos por el modelo de visión y escribe el borrador para revisión humana.                                 |
| `datos-reales/derivados/bolsas-por-modelo.json` _(nuevo)_ | La geometría ya revisada y aprobada. Fuente de verdad.                                                                                   |
| `src/lib/guardian-posicion.ts` _(nuevo)_                  | El módulo puro del §6. Determinista, sin DOM, corre en Node para las pruebas.                                                            |
| `src/lib/bordado.ts:130-141`                              | Los cinco puntos fijos. No se tocan en esta primera etapa: el guardián revisa lo que salga de ahí. Corregirlos por modelo es la etapa 2. |
| `src/components/erp/BordadoEnLaPrenda.tsx:240-241`        | Donde se dibuja el bordado sobre la foto. De aquí sale la caja que se revisa, y aquí se pinta el aviso.                                  |
| `src/components/erp/EstudioDeBordado.tsx`                 | Monta el veredicto junto al dibujo de la prenda.                                                                                         |
| `src/lib/cierre.ts`                                       | El punto bloqueante antes de la firma.                                                                                                   |
| `evals/datos/reglas-guardian-posicion.ts` _(nuevo)_       | Las pruebas del §11.                                                                                                                     |

---

## 10. Los números que faltan por decidir

Ninguno de estos se puede sacar del dato que hay hoy. **Se preguntan a UNITAM antes de
implementar**, y mientras tanto quedan como hueco declarado (§8 de
`MASTER-DATOS-REALES.md`):

- **`SEPARACION_MINIMA_PCT`** — cuánto aire tiene que quedar entre el borde de abajo del
  bordado y el borde de arriba de la bolsa. El catálogo del ERP habla de separaciones a
  la **plaqueta** (1 cm, 2 cm, 5 cm, 7.5 cm según la clave), nunca a la bolsa. No se
  puede copiar una por otra.
- **Si la regla aplica a todas las prendas** o solo a las que la bolsa estorba de
  verdad. Una bata industrial trae bolsas bajas que nunca compiten con un pecho
  izquierdo; una camisa de mesero sí.
- **Qué manda cuando la posición del ERP cae sobre la bolsa.** Hay claves del catálogo
  que mandan bordar "de la plaqueta hacia abajo" (`0801DZ`, `0801PW`): en una prenda con
  bolsa alta eso puede caer encima. ¿Gana la regla de la bolsa o gana la clave del ERP?
  **Esta es la pregunta más importante de las tres**, porque decide si el guardián
  corrige a la plataforma o corrige al ERP.

---

## 11. Cómo se prueba

En `evals/datos/reglas-guardian-posicion.ts`, con el mismo formato que las 52 suites que
ya existen:

- **Traslape mínimo:** un bordado que toca la bolsa por un píxel **no pasa**.
- **Pegado arriba:** un bordado exactamente a `SEPARACION_MINIMA_PCT` de la bolsa
  **pasa**; a un pelo menos, **no pasa**.
- **Al costado:** un bordado que no toca la bolsa pero queda a su lado, a la misma
  altura, **no pasa** — el encargo dice arriba.
- **Debajo:** **no pasa**.
- **Sin bolsa:** cualquier posición **pasa**.
- **Sin capturar:** **no-se-puede-saber** en todos los casos, incluidos los que
  visiblemente estarían bien. Nunca `pasa`.
- **Sugerencia válida:** cuando propone una caja, esa caja pasa su propia revisión
  —una sugerencia que tampoco cumple es peor que ninguna—.
- **Cobertura:** cuántos de los 261 modelos tienen bolsa capturada. El número se imprime
  en cada corrida y **se espera que suba, nunca que baje**.

---

## 12. Por dónde empezar

1. Contestar las tres preguntas del §10 con UNITAM. Sin la tercera, el guardián no sabe
   a quién obedecer.
2. Escribir `guardian-posicion.ts` y sus pruebas **con datos de ejemplo**. El módulo es
   puro: se puede terminar y probar entero antes de que exista una sola bolsa capturada.
3. Correr la visión sobre los 261 modelos y sentar a revisar el borrador. Es el paso
   largo y es trabajo humano, no de máquina.
4. Conectar el veredicto al dibujo de la prenda, en modo aviso.
5. Solo al final, enchufarlo como punto bloqueante de la firma en `cierre.ts`.

Hasta el paso 4 el guardián no puede detener un pedido. Es a propósito: un guardián que
bloquea con datos a medias enseña a la sucursal a saltárselo, y un guardián que se
saltan no guarda nada.
