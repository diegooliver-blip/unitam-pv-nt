# Footprint UX — plantilla para duplicar y mejorar

**Qué es este documento.** El plano completo de PV-NT: con qué está hecho, cómo está
organizado, qué datos lo alimentan, cuánto cuesta usarlo medido en toques, dónde se
atora, y qué hay que cambiar para levantar un tercer demo sobre las mismas bases.

Está escrito para que alguien que nunca vio el proyecto pueda reconstruirlo. Todo lo que
se afirma aquí trae su archivo y su número, porque la mitad del valor de este documento es
poder verificarlo sin creerle a nadie.

**Fecha de corte:** 16 de septiembre de 2026 · commit `fd18f41` · 105 commits desde el
9 de septiembre · 90,380 líneas de TypeScript/TSX.

---

## 1. Qué es esto y para quién

Plataforma web que **sustituye** al ERP/POS de escritorio de UNITAM para el levantamiento
de pedidos en sucursal.

|                      |                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Usuaria real**     | Trabajadora de mostrador. No es perfil técnico.                                                                    |
| **Dispositivo**      | Tablet, en el mostrador, de pie, con el cliente enfrente.                                                          |
| **Volumen**          | Alto, todos los días. Cada toque de más se paga multiplicado.                                                      |
| **Lo que sustituye** | Un ERP de escritorio donde las validaciones aparecen **al guardar**, cuando ya se capturó todo y hay que deshacer. |
| **El giro**          | Uniformes con bordado: la prenda es barata, lo que se cobra es la personalización.                                 |

**La tesis del producto, en una frase:** el ERP te dice que te equivocaste cuando ya
terminaste; esta plataforma te lo dice mientras capturas.

---

## 2. Pila técnica

| Capa            | Qué                                   | Versión         |
| --------------- | ------------------------------------- | --------------- |
| UI              | React                                 | 19.2.0          |
| Framework       | TanStack Start (SSR sobre Vite)       | 1.168.32        |
| Router          | TanStack Router (file-based)          | 1.170.18        |
| Datos async     | TanStack Query                        | 5.101.1         |
| Build           | Vite                                  | 8.1.5           |
| Servidor        | Nitro                                 | 3.0.260603-beta |
| Estilos         | Tailwind CSS + tokens propios         | 4.2.1           |
| Componentes     | shadcn / Radix                        | varios          |
| Backend         | Supabase                              | 2.116.0         |
| Validación      | Zod                                   | 3.25.76         |
| Formularios     | React Hook Form                       | 7.71.2          |
| TypeScript      | `strict: true`, alias `@/*` → `src/*` | 5.8.3           |
| E2E             | Playwright                            | 1.63.0          |
| Reglas de datos | `tsx` (sin compilar)                  | 4.23.13         |

### Comandos

```sh
npm run dev       # Vite dev en :8080
npm run build     # valida datos de negocio y luego compila. Falla si los datos no cumplen procedencia
npm run preview   # build servido en :4173
npm run e2e       # Playwright: levanta build + preview en :4173
npm run lint
npm run format
npm run datos:probar:todo   # las 2,179 aserciones de reglas de negocio
```

**Detalle que vale la pena copiar:** `npm run build` corre `datos:validar` **antes** de
compilar. Si un dato de negocio no declara su procedencia, el build falla. La honestidad de
los datos no es una convención social, es un paso del pipeline.

---

## 3. Arquitectura de carpetas

```
src/
  routes/                 páginas file-based: __root, index, datos, logotipo, subir.$sesion
  components/
    flujo/                los 4 pasos del pedido + alta de cliente + detalle de bordados
    erp/                  pantallas de logotipo y bordado (estudio, ficha, ajuste, mapa de hilos)
    reno/                 UI del asistente conversacional
    ui/                   shadcn/radix — 46 archivos, genéricos, SIN lógica de negocio
    (raíz)                ChecklistCierre, DocumentoPedido, FirmaCliente, MarcaDemo,
                          SemaforoExistencia, SobreLaPantalla
  lib/                    70 módulos de lógica pura + integraciones
    reno/                 cerebro, prompt, herramientas y guías del asistente
  hooks/, integrations/supabase/
evals/
  datos/                  41 módulos reglas-*.ts — 2,179 aserciones de negocio
  reno/                   ~108 casos de evaluación del asistente
e2e/                      15 specs Playwright — 80 pruebas
datos-reales/             catálogos fuente, derivados, semillas y docs de procedencia
packages/design-system/   tokens.css / tokens.ts
scripts/                  5 scripts .mjs de validación, importación y orquestación
```

### La regla de dependencia, y su problema

La regla es: **`lib/` no sabe nada de React; `components/` puede importar de `lib/`;
`components/ui/` no sabe nada del negocio.**

Está escrita en comentarios de cabecera y se cumple de hecho — pero **no está exigida por
ninguna herramienta**. ESLint solo prohíbe importar `server-only`. No hay
`eslint-plugin-boundaries` ni `import/no-restricted-paths`, y no existe un `ARQUITECTURA.md`
con el grafo permitido.

> **Para el demo 3:** esto es lo primero que hay que arreglar. Una regla de capas que solo
> vive en comentarios se rompe el día que entra alguien que no los leyó, y se rompe en
> silencio. Cuesta una tarde configurarla y evita una refactorización de tres semanas.

---

## 4. Modelo de datos

Todo el dominio vive en **`src/lib/calculo.ts`** (288 líneas, puro: sin React, sin estado,
sin efectos) y se re-exporta desde **`src/lib/pedido-erp.tsx`** (el contexto).

```
Encabezado     cliente, RFC, correo, teléfono, orden de compra, agente, sucursal,
               lista de precios, condición de pago, tipo de documento, monto apartado,
               régimen fiscal, uso de CFDI, tipo de persona

Partida        id, grupo, modelo, descripción, color, género, material, manga base,
               lista, manga corta, express, costo de cintas
  └ RenglonTalla   sku, talla, cantidad, precio, manga, recorte, disponibilidad
      └ elecciones: Record<posición, Eleccion>
          └ Eleccion   modo, logo, nombre, arte del cliente, tamaño, técnica,
                       texto, generado
```

### La decisión de modelado que hay que entender

**El bordado cuelga del renglón de talla, no de la partida.** Parece un detalle y es la
decisión central: distintas tallas de la misma prenda pueden llevar logotipos distintos —
5 medianas con IMSS, PEMEX y TELCEL; 8 extragrandes con Alpura, CFE y Telmex. Un modelo
donde el bordado cuelga de la partida no puede representar eso, y es exactamente el pedido
que entra un martes cualquiera.

### Estado y cálculo

- **Un solo Context + hook**: `PedidoProvider` / `usePedido()` en `src/lib/pedido-erp.tsx`
  (499 líneas). No hay Redux ni Zustand. El estado vive en `useState` dentro del contexto.
- **Borrador local**: `src/lib/borrador.ts` — localStorage, clave `unitam:borrador`,
  versión de esquema, expira a las 8 horas. **No guarda firma ni folio**, a propósito.
- **Los montos salen de un solo lugar**: `calculo.ts` (`importeDe`, `costoBordadoDe`,
  `cargosDe`, `serviciosDe`, `calcularTotales`). El mismo módulo lo invoca el servidor desde
  `src/lib/reno/cotizar.ts`, para que el precio que ve el cliente y el que cotiza el
  asistente salgan del mismo código. Regla dura: **los montos nunca vienen del cliente.**

---

## 5. Los datos: qué tenemos y qué no

### 5.1 Catálogos reales del ERP

Generados por Python a `src/lib/datos-reales.ts` (9,147 líneas, marcado
`ARCHIVO GENERADO — no editar a mano`):

| Catálogo                             |                          Registros | Fuente                                                 |
| ------------------------------------ | ---------------------------------: | ------------------------------------------------------ |
| Sucursales                           |                                102 | CSV de producción del ERP (1.49 GB, fuera del repo)    |
| Estatus del ciclo de pedido          |                                 27 | idem, clasificados en 9 etapas                         |
| SKUs con precio                      |                                442 | `SKUsPosicionesTamanosLogos.xlsx`                      |
| Posiciones de bordado                |                                131 | idem — 9,548 reglas posición × talla                   |
| Modelos / variantes                  |                                 88 | `variantes_producto.csv`                               |
| Tamaños de logotipo                  |                                 39 | `tamanos_logotipos.csv`                                |
| Tallas                               |                                  9 | `tallas.csv`                                           |
| Índice de logotipos (Sucursal Norte) |                      26,859 únicos | `logos_norte.xlsx` — 5,085 con arte publicado          |
| Colores de hilo IRIS                 |                                301 | carta física transcrita — 298 usables, 289 con Pantone |
| Matriz de posiciones                 | 131 posiciones / 868 combinaciones | `pvuPosicionPrenda`                                    |

### 5.2 El censo de procedencia

`src/lib/procedencia.ts` clasifica **54 datos de negocio**:

| Estado        | Cuántos | Qué significa                                         |
| ------------- | ------: | ----------------------------------------------------- |
| **REAL**      |      25 | Sale de una fuente de UNITAM verificable              |
| **PENDIENTE** |      18 | Hace falta y se sabe a quién pedírselo                |
| **DEMO**      |      10 | Inventado para poblar pantallas, **marcado en la UI** |

**Este es el número más importante del documento para la conversación de inversión:**
menos de la mitad de los datos de negocio de la plataforma son reales hoy. El resto está
declarado, no escondido — pero el producto no puede salir a sucursal hasta que esa columna
cambie.

### 5.3 Placeholders honestos que ya existen

Ningún dato incompleto llega al cliente sin decirlo:

| Bandera / mecanismo          | Qué marca                                      |           Cuántos |
| ---------------------------- | ---------------------------------------------- | ----------------: |
| `fotoEsGenerica`             | Producto sin foto propia                       |          17 de 97 |
| `esPrecioEstimado`           | Variante con precio estimado                   |         20 de 525 |
| `demo: true` en `calculo.ts` | Cargos sin fuente (recorte $120, express $140) |          2 cargos |
| `MarcaDemo`                  | Se **imprime** en el documento del pedido      |    todo dato demo |
| `hilos-demo.ts`              | "CATÁLOGO DE PRUEBA — NO ES EL DE UNITAM"      | catálogo completo |
| `clientes-demo.ts`           | Expedientes completos inventados               | catálogo completo |

### 5.4 Lo que falta, con dueño

Trece pendientes abiertos. Los que bloquean funcionalidad ya construida:

| #   | Qué falta                                         | A quién    | Qué desbloquea                                                 | Estado                          |
| --- | ------------------------------------------------- | ---------- | -------------------------------------------------------------- | ------------------------------- |
| 19  | RGB de `pvcatcolor`                               | Sistemas   | Emparejamiento automático de hilo. Hoy toda sugerencia es DEMO | Query lista, importador probado |
| 20  | `pvuTipoTela`                                     | Sistemas   | Lista real de telas de muestra                                 | Query lista                     |
| 21  | `pvuRegionPrenda`                                 | Sistemas   | Dibujar la posición real sobre la prenda                       | Query lista                     |
| 29  | Imágenes de posición del ERP                      | Sistemas   | La previsualización que hoy ve la colaboradora                 | Con las 10 más usadas ya sirve  |
| 30  | Posiciones de prendas que no son Polo Caballero   | Sistemas   | Ampliar el motor a todas las prendas                           | Query lista                     |
| 31  | `C_Diametro` / `V_Diametro`                       | Sistemas   | Distinguir "13 cm de aro" de "13 cm de tela"                   | Viene con el #30                |
| 22  | ¿8 × 7.6 cm es fijo o máximo?                     | Dirección  | Si es fijo, el control de aro no debe bajar de ahí             | Abierto                         |
| 25  | Qué es un "área" para las colaboradoras           | Mostrador  | Si la herramienta de hilos necesita otro nivel                 | Abierto                         |
| 26  | Por qué se restringió la tela de muestra          | Producción | Ya se quitó la restricción; si había razón, hay que saberla    | Abierto                         |
| 27  | Digitalizaciones extra al mes por esa restricción | Mostrador  | El argumento económico ($160 × N)                              | Abierto                         |

**Cinco de estos seis de sistemas ya tienen su consulta SQL escrita y su importador
probado** en `datos-reales/importar/README.md`. Es media hora de trabajo de un DBA, y
desbloquea el emparejamiento automático de hilo, el dibujo de la posición real y las
prendas que no son polo.

---

## 6. El flujo, medido

### 6.1 Mapa

El armazón vive en `src/routes/index.tsx`. `Flujo()` (línea 42) controla un estado `paso`
de `-1` a `3`. El stepper visible solo cuenta cuatro; la bienvenida vive antes a propósito.

| Paso          | Pantalla                                    | Qué se decide                                                |
| ------------- | ------------------------------------------- | ------------------------------------------------------------ |
| −1 Bienvenida | `Paso0Bienvenida.tsx`                       | ¿Cliente registrado o nuevo? Dos burbujas, nada más          |
| 1 Cliente     | `Paso1Cliente.tsx` / `AltaClienteNuevo.tsx` | Cliente, contacto, quién atiende, lista, sucursal            |
| 2 Prendas     | `Paso2Prendas.tsx`                          | Qué prenda, tallas, cantidades, manga, si va a bordado       |
| 3 Bordado     | `Paso3Bordado.tsx` → `EstudioDeBordado.tsx` | Talla, posición, logo o texto, tamaño, técnica, autorización |
| 4 Cerrar      | `Paso4Cerrar.tsx`                           | Fecha, conformidad, entrega, pago, firma, confirmar          |

El asistente RENO acompaña desde el paso 0 en la columna derecha y es la vista principal
del paso 2.

### 6.2 El camino feliz, contado toque por toque

Cliente registrado, una prenda, un logotipo **ya digitalizado**, entrega en tienda,
pedido de $3,000 o menos:

| #   | Toque                                                               | Dónde                     |
| --- | ------------------------------------------------------------------- | ------------------------- |
| 1   | "Cliente ya registrado"                                             | `Paso0Bienvenida.tsx:113` |
| 2   | El nombre en la lista (autocompleta RFC, lista, crédito, dirección) | `Paso1Cliente.tsx:242`    |
| 3   | "Elegir prendas"                                                    | `Paso1Cliente.tsx:538`    |
| 4   | La tarjeta de la prenda                                             | `Paso2Prendas.tsx:308`    |
| 5   | "+" en una talla, o un atajo de curva                               | `Paso2Prendas.tsx:715`    |
| 6   | "Personalizar" (agrega al carrito **y** navega, en un solo toque)   | `Paso2Prendas.tsx:850`    |
| 7   | El logotipo                                                         | `Paso3Bordado.tsx:1577`   |
| 8   | "GENERAR MI BORDADO PERSONALIZADO"                                  | `Paso3Bordado.tsx:212`    |
| 9   | "Ver desglose y firmar"                                             | `Paso3Bordado.tsx:483`    |
| 10  | Fecha de entrega                                                    | `Paso4Cerrar.tsx:531`     |
| 11  | "El cliente aceptó esta fecha"                                      | `Paso4Cerrar.tsx:545`     |
| 12  | "Cobrar $X" (efectivo ya viene puesto)                              | `Paso4Cerrar.tsx:865`     |
| 13  | "FIRMAR EL PEDIDO" + el trazo                                       | `Paso4Cerrar.tsx:1011`    |
| 14  | "Levantar el pedido"                                                | `Paso4Cerrar.tsx:1106`    |

**13–14 toques deliberados.** No cuenta escribir el nombre del cliente, el trazo de la
firma, ni los toques internos del selector de fecha del sistema operativo (2–3 más).

Es un número bajo y honesto, y no es accidente. Se ganó con **defaults basados en
frecuencia real de mostrador**, no en supuestos de diseño:

- Técnica `Bordado dry action` porque se pide 7 de cada 10 veces (`calculo.ts:142`)
- Posición de pecho ya puesta (`POSICION_DEFAULT`)
- Entrega `TIENDA` por omisión
- El agente se recuerda por tablet (`pedido-erp.tsx:183`)

### 6.3 Donde el camino feliz se rompe

El problema no es el camino feliz. Es **lo que pasa cuando el cliente trae su propio
logotipo**, que según los propios comentarios del código es el caso más común en mostrador.

---

## 7. Fricción, ordenada por lo que cuesta

### 7.1 Tres editores de imagen para la misma tarea — **el costo más alto**

Subir un arte nuevo abre en cadena:

```
RecibimosTuLogo          pantalla completa      Paso3Bordado.tsx:1426
   └─ "AJUSTAR LOGOTIPO" → EstudioDeBordado     pantalla completa, 3 pestañas
        └─ "Retocar el arte" → AjustarLogotipo  inline, dentro de la pestaña 1
Y aparte: EstudioLogo    tercer editor, con chat  Paso3Bordado.tsx:1416
```

Son **tres editores distintos para "arreglar el logo"**, con tres estéticas, tres
jerarquías tipográficas y tres vocabularios. El botón "AJUSTAR LOGOTIPO" existe **tres
veces con tres comportamientos distintos** (`EstudioDeBordado`, `AjustarLogotipo:182`,
`EstudioLogo:299`).

Para el cliente con logo no digitalizado el camino deja de ser de 3 toques y se vuelve de
**8 a 12, cruzando tres pantallas completas**.

> **Acción para el demo 3:** un solo editor. La pestaña 1 del estudio ya hace casi todo;
> `EstudioLogo` es un laboratorio que nunca se integró y `AjustarLogotipo` debería ser un
> panel dentro del estudio, no una tercera capa.

### 7.2 Una duda de negocio delegada a la vendedora, frente al cliente

`Paso3Bordado.tsx:848` le dice a la vendedora que la combinación técnica + tamaño
corresponde a "2, 3 artículos distintos", que se está cobrando uno arbitrariamente, y que
lo confirme con su asesor antes de cerrar.

Eso es una decisión de catálogo que debe resolverse **una vez**, no reexponerse en cada
pedido como una duda que alguien tiene que gestionar con el cliente enfrente. Hoy hay
combinaciones que van de $38.79 a $861.21 bajo el mismo nombre.

### 7.3 La pantalla de cierre obliga a bajar mucho

`Paso4Cerrar.tsx` apila en un solo `return` de ~850 líneas: desglose → servicios → aviso de
existencia → entrega y fecha → totales → opciones → cobro → observaciones → firma →
cotización → botones. Sin pestañas ni acordeones.

Irónicamente, `EstudioDeBordado` ya resolvió exactamente este problema con tres pestañas.
El patrón existe en el repo y no se aplicó donde más pesa.

### 7.4 El checklist reclama cosas que no se pueden resolver todavía

`ChecklistCierre` vive arriba desde el paso 0 y lista reglas de existencia, digitalización,
cobro y firma. Un ítem que "bloquea" desde el paso 1 y no se puede resolver hasta el paso 4
es ruido visual durante dos o tres pasos.

La idea es excelente (ver §9); la ejecución necesita que cada ítem sepa en qué paso se
vuelve accionable.

### 7.5 Controles de 28 px de ancho en la pantalla más usada

`Paso2Prendas.tsx:691` — los `+`/`−` de cada talla usan `size-7` (28×28 px). El CSS global
protege la **altura** con `min-height: 44px` (`styles.css:168`), pero **no el ancho**. Son
siete de estos por renglón, muy juntos, en la pantalla donde más se toca.

### 7.6 Fricción menor, arreglo barato

| Qué                                                                                       | Dónde                                                 |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Buscar en el catálogo sin resultados no dice nada — es el único estado vacío sin resolver | `Paso2Prendas.tsx:295`                                |
| "o rueda el mouse sobre el logotipo" en un producto que corre en tablet                   | `PreviaDelAro.tsx:179`                                |
| "recorte de 812 × 640 px" y "puntos de contorno" a la vendedora, sin colapsar             | `EstudioDeBordado.tsx:653`                            |
| Sucursal, IVA y lista capturados en dos componentes casi idénticos                        | `Paso1Cliente.tsx:427` vs `AltaClienteNuevo.tsx:476`  |
| `hover:bg-secondary` como única señal de "esto es tocable" — en tablet nunca se ve        | `EstudioDeBordado.tsx:524`, `RecibimosTuLogo.tsx:238` |

---

## 8. Consistencia visual: dónde se rompe

El sistema de diseño existe y es bueno. Se rompe en el módulo de bordado, que es el que más
rápido creció.

| Ruptura                                                               | Dónde                                                                                                                                                          | Arreglo                                        |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `amber-500`/`amber-900` a mano en vez de los tokens `warning`         | 6 archivos: `EstudioDeBordado:701`, `AjusteDelLogotipo:168,280`, `FichaDelLogotipo:180,189`, `MapaDeHilos:182`, `RecibimosTuLogo:279`, `ResumenDelBordado:137` | Sustituir por `warning` / `warning-foreground` |
| `emerald-700` en vez de `success`                                     | `MapaDeHilos:368`, `ResumenDelBordado:151`                                                                                                                     | idem                                           |
| Hex sueltos que ya existen como token                                 | `EstudioLogo:43-48` (`#081D3E` = `--color-unitam-navy`)                                                                                                        | Referenciar el token                           |
| Fondo ajedrezado copiado literal en dos formatos distintos            | `MapaDeHilos:205`, `RecibimosTuLogo:114`                                                                                                                       | Una utilidad compartida                        |
| Tres representaciones de "cargando" en tres pantallas del mismo flujo | `RecibimosTuLogo:124` (bloque), `MapaDeHilos:169` (botón), `EstudioLogo:248` (skeleton)                                                                        | Un solo patrón                                 |
| "Al carrito" con el mismo brillo de éxito que los CTA primarios       | `Paso2Prendas.tsx:831`                                                                                                                                         | Quitarle `sheen-once` a la acción secundaria   |

**Lo que NO está roto:** la tipografía. Playfair Display para display y Montserrat para base
(`tokens.css:58-59`), usadas consistentemente en todo el flujo. Cero mezcla.

---

## 9. Lo que ya está muy bien y hay que replicar

Esta sección es la más importante para el demo 3: **es lo que no hay que volver a
inventar.**

### 9.1 El checklist de cierre visible desde el primer paso

`ChecklistCierre.tsx`. Mueve las reglas de bloqueo del ERP de "te enteras al guardar" a
"te enteras mientras capturas". **Es el patrón más replicable del proyecto** para cualquier
flujo con validaciones tardías, en cualquier giro.

### 9.2 Defaults basados en frecuencia medida, no en supuestos

Técnica dry action porque es 7 de cada 10. Agente recordado por tablet. Entrega en tienda.
Cada default ahorra un toque **real**, y cada uno tiene su razón escrita en el código.

### 9.3 La existencia se muestra mientras se captura, no al guardar

`SemaforoExistencia.tsx`. Y más interesante: el sub-estado "sin verificar" se **quitó** de
cada renglón después de observar que estorbaba, y el código dice por qué (líneas 55-62). Un
componente que documenta su propia simplificación.

### 9.4 Un dato, una sola ruta de código

`EstudioDeBordado.tsx:232` explica por qué el bastidor mostrado usa la **misma** función que
el panel de al lado: para que la pantalla no pueda contradecirse a sí misma. Ese principio
se sostiene en `ResumenDelBordado` y `FichaDelLogotipo`, que explícitamente "no recalculan".

### 9.5 Nada se transforma en silencio

Cada vez que el sistema toca el arte del cliente, enseña el antes y el después:
`PreviaDelAro:187`, `AjustarLogotipo:202`, `EstudioLogo:230`. Y enseña **qué** cambió y
**por qué** (`ajuste.cambios`, `preparacion.bitacora`).

### 9.6 Deshacer de 10 segundos en vez de "¿estás seguro?"

`Reno.tsx:427`. Los cambios reversibles se aplican al instante y se pueden revertir. Los
destructivos (borrar prenda, quitar logo) sí piden confirmación, con eco exacto de lo que se
pierde. Política de permisos bien pensada y consistente.

### 9.7 El dato demo se imprime como demo

`MarcaDemo.tsx`. Ningún número inventado llega al cliente sin decir que lo es — **ni
siquiera en el papel que se lleva**.

### 9.8 Piezas técnicas que resolvieron un bug real

- `SobreLaPantalla.tsx` — portal a `document.body` para escapar del containing block que
  crea un ancestro con `transform`. Solución correcta, no parche.
- `FirmaCliente.tsx` — Pointer Events + `touch-none`: dedo, mouse y lápiz con el mismo
  código, sin scroll accidental durante el trazo.
- El stepper con pastilla animada y `puedeIr` — progreso continuo sin texto, sin dejar
  saltar a un paso sin datos mínimos.

---

## 10. Verificación: cómo se sabe que funciona

| Tipo                | Cuánto                           | Qué prueba                            | Cómo se corre                   |
| ------------------- | -------------------------------- | ------------------------------------- | ------------------------------- |
| Reglas de datos     | 41 módulos, **2,179 aserciones** | Lógica de negocio pura, sin navegador | `npm run datos:probar:todo`     |
| E2E                 | 15 specs, **80 pruebas**         | Flujo real en viewport de iPad        | `npm run e2e`                   |
| Evals del asistente | ~108 casos                       | Que RENO no invente precios ni reglas | `npm run evals:reno`            |
| Validación de datos | —                                | Procedencia declarada de cada dato    | corre dentro de `npm run build` |

El patrón de las reglas de datos es deliberadamente tonto y por eso funciona: una función
`comprobar(qué, ok, detalle)` que imprime `ok` o `FALLA`, y `scripts/probar-todo.mjs` que
descubre los módulos por nombre de archivo y suma. Sin framework, sin configuración, sin
mocks. Se lee como una lista de afirmaciones sobre el negocio.

> **Deuda menor:** las 41 definiciones de `comprobar()` están copiadas en cada archivo en
> vez de importarse de un módulo común. Funciona, pero es lo primero que hay que extraer.

---

## 11. Qué hay que cambiar para el demo 3

Ordenado por esfuerzo. **La buena noticia: el acoplamiento a UNITAM es casi todo dato, no
código.**

### 11.1 Se cambia solo con datos — sin tocar `src/`

| Qué                                                  | Dónde                                                |
| ---------------------------------------------------- | ---------------------------------------------------- |
| 102 sucursales, 442 SKUs, 131 posiciones, 88 modelos | `datos-reales/` + `generar-datos-reales.py`          |
| Matriz de precios lista × SKU × talla                | `ListadePrecios OFICIAL.xlsx` + `src/lib/precios.ts` |
| Índice de logotipos                                  | `logos_norte.xlsx`                                   |

El modelo `PLCGCCFJ62` es **un dato**, no una constante en el código. Sustituir el catálogo
no toca `src/lib`.

### 11.2 Se cambia en un archivo

| Qué                      | Dónde                                                                               |
| ------------------------ | ----------------------------------------------------------------------------------- |
| Paleta de marca completa | `packages/design-system/tokens.css` — `--brand-hue: 217`, `--brand-saturation: 77%` |
| Proyecto de Supabase     | `.env` (y rotar el secreto)                                                         |

### 11.3 Se cambia en pocos lugares

| Qué                          | Cuántos                                               |
| ---------------------------- | ----------------------------------------------------- |
| Copy con "UNITAM"            | ~30 archivos de `src/` — literales, no arquitectura   |
| Prompt del asistente         | `src/lib/reno/sistema.ts` + `src/lib/reno/guias/*.md` |
| Nombre del paquete de diseño | `@unitam/design-system`                               |

### 11.4 La decisión de fondo

El dominio **completo** gira sobre bordado por posición y talla: `aro-posicion.ts`,
`medidas-aro.ts`, `digitalizacion.ts`, `RenglonTalla.elecciones`, el recorte de manga. Para
otro giro sin personalización textil, **ese núcleo no se reusa**.

Hay que decidir explícitamente qué se duplica:

| Opción                           | Qué se lleva                                                                                                                                | Para qué sirve                              |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| **A · Solo el armazón**          | 4 pasos, store, motor de totales, `comprobar()`, Playwright en iPad, `components/ui/`, checklist de cierre, patrón de placeholders honestos | Cualquier giro con captura en mostrador     |
| **B · Armazón + dominio textil** | Todo lo anterior + bordado, aros, posiciones, hilos, digitalización                                                                         | Otro negocio de uniformes o personalización |

**Recomendación: A.** El valor replicable no es el bordado — es la tesis de "te enteras
mientras capturas", los defaults medidos, la honestidad de los datos y el hecho de que las
reglas de negocio estén escritas como aserciones verificables. Eso sirve para una
refaccionaria, una farmacia o una imprenta. El bordado es el caso donde se probó.

### 11.5 Específico de México

`src/lib/sat.ts` (RFC, régimen fiscal, uso de CFDI) e `ivaDeSucursal()` con las dos tasas
(16 % nacional / 8 % frontera). Reusable solo si el demo 3 también es mexicano.

---

## 12. Plan para que se sienta corto, rápido y acertado

El objetivo declarado: que la usuaria sienta que fue **corto, rápido, eficiente y muy
acertado**. Traducido a trabajo concreto, en orden de impacto:

### Corto

1. **Colapsar los tres editores de logotipo en uno.** Es la diferencia entre 3 y 12 toques
   para el caso más común. Nada más en esta lista rinde tanto.
2. **Pestañas o acordeón en `Paso4Cerrar`.** El patrón ya existe en `EstudioDeBordado`.
3. **Resolver la ambigüedad de artículo en el catálogo**, no en el mostrador.

### Rápido

4. **Ensanchar los `+`/`−` a 44 px.** Un `min-width` en la utilidad `.touch`.
5. **Estado vacío en la búsqueda del catálogo.** Es el único que falta.
6. **Un solo patrón de "cargando"** en las tres pantallas del flujo de logotipo.

### Acertado — que la usuaria confíe en lo que ve

7. **Cerrar los cinco pendientes de sistemas** (#19, #20, #21, #29, #30). Las consultas ya
   están escritas. Mientras el emparejamiento de hilo sea DEMO, la pantalla más impresionante
   del producto está apoyada en datos que no son de UNITAM, y eso se nota en cuanto alguien
   de bordado la mire con cuidado.
8. **Subir el censo de procedencia de 25/54 REAL.** Es la métrica que mejor resume qué tan
   listo está el producto para sucursal.
9. **Unificar los colores de aviso a los tokens.** Seis archivos, media hora, y el módulo
   de bordado deja de verse como si lo hubiera hecho otro equipo.

### Lo que NO hay que tocar

Los **6 taps intocables** del flujo con bordado —consentimiento → activar bordado → elegir
logo o texto → generar → firmar → confirmar— **no se fusionan, no se preseleccionan y no se
vuelven implícitos**. Parecen deuda de interacción y son la cadena de evidencia legal de que
el cliente vio y aceptó lo que se va a bordar. Cualquier optimización de toques se hace
alrededor de ellos, nunca encima.

---

## 13. Resumen para quien solo lea esto

- **13–14 toques** cuesta un pedido con bordado en el camino feliz. Es un buen número y se
  ganó con defaults medidos, no adivinados.
- **El caso más común —cliente con logotipo nuevo— cuesta 8 a 12 toques extra** porque hay
  tres editores de imagen distintos para la misma tarea. Es el arreglo de mayor rendimiento
  del proyecto.
- **25 de 54 datos de negocio son reales.** El resto está declarado y marcado, nunca
  escondido. Cinco de los pendientes ya tienen su consulta SQL lista.
- **2,179 aserciones de negocio y 80 pruebas de flujo** corriendo. Las reglas del ERP no son
  documentación: son código verificable.
- **Duplicar el armazón es barato** porque el acoplamiento a UNITAM es casi todo dato. Lo
  que no se reusa es el dominio de bordado, y hay que decidirlo a propósito.

---

_Documento generado el 16 de septiembre de 2026 a partir de una auditoría del repositorio
en el commit `fd18f41`. Cada afirmación es verificable en el archivo y la línea citados._
