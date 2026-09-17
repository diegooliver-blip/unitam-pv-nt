# REGISTRO DE DATOS — procedencia de cada dato de negocio

> **Ningún dato de negocio puede existir en esta plataforma sin que conste de dónde salió.**

Tres estados y no hay un cuarto:

- **REAL** — confirmado por una fuente de UNITAM documentada, con el documento y la fecha al
  lado. Se puede mostrar al cliente sin advertencia.
- **PENDIENTE** — sabemos que existe, no sabemos su valor. Tiene esquema y recipiente vacío.
  No se rellena "con un ejemplo mientras tanto".
- **DEMO** — valor inventado que hoy está en el código y todavía no se puede quitar porque
  algo depende de él. Se queda, pero marcado en pantalla y listado aquí.

## Conteo al 2026-09-15 (v33)

| Estado        | Datos  | Cambio desde v31 |
| ------------- | ------ | ---------------- |
| **REAL**      | **25** | +8               |
| **PENDIENTE** | **18** | +5               |
| **DEMO**      | **10** | +2               |

Los seis datos REAL nuevos salieron de **leer el código del ERP**, no de preguntar: la
medida del logotipo chico, las claves por tamaño, los cinco aros, las áreas de medida por
tipo de logotipo, el tope de 8 puntos del manual de medidas y las seis telas de muestra de
bordado dry action. Cada uno cita su stored procedure.

**El catálogo de hilos dejó de ser un hueco.** Diego envió la carta física IRIS Poliseda /
Ultrabrite: **301 colores con su clave de pedido y su nombre**, y quedó comprobado que es el
mismo catálogo del ERP —1018 es FOXY RED y 1254 es INTENSE WARM RED, los dos hilos exactos
del caso de proceso-02—. Con eso, **buscar y asignar a mano ya corre sobre el catálogo real**.

Lo que sigue pendiente de ese catálogo es solo el **valor de color**: la carta imprime la
referencia Pantone, no un RGB, y sin RGB el emparejamiento automático no puede compararse
contra el arte. Se dejó PENDIENTE en vez de convertir Pantone a RGB de memoria, que habría
sido inventar el dato que decide de qué color se borda.

El otro REAL pesado es: **el máximo de bordado por posición y talla**, 131
posiciones y 868 combinaciones del ERP. Es lo que hace que un logotipo se ajuste de verdad
a la prenda en la que va, y lo que decide su precio.

Los PENDIENTE nuevos son honestos, no regresiones: **sabemos que existen y dónde
viven** —`pvuTipoTela` y `pvuRegionPrenda`— y antes ni siquiera estaban contados.

Los dos DEMO nuevos (catálogo de hilos de prueba y telas sin artículo) se declaran en
pantalla **y en la ficha impresa**, y se retiran solos el día que lleguen las filas reales.

### Conteo anterior, al 2026-09-11 (v31)

| Estado        | Datos  |
| ------------- | ------ |
| **REAL**      | **17** |
| **PENDIENTE** | **13** |
| **DEMO**      | **8**  |

Verificable con `npm run datos:validar`, que cuenta las filas de este archivo y las coteja
contra los archivos de `datos-reales/negocio/`.

---

## Datos REAL

| Dato                                                                | Dónde vive                                                           | Fuente                                       | Quién lo puede dar | Bloquea                                                                        |
| ------------------------------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------- | ------------------ | ------------------------------------------------------------------------------ |
| Catálogo de prendas (212 en 13 clases)                              | `src/lib/datos-reales.ts`, `datos-reales/seeds/`                     | Lista de Precios OFICIAL (Excel), MASTER §2  | UNITAM             | —                                                                              |
| Precio por lista × SKU × talla                                      | `src/lib/precios.ts`, `derivados/skus-precios.json`                  | Excel oficial, MASTER §2.3                   | UNITAM             | —                                                                              |
| Las 7 listas de precios                                             | `src/lib/precios.ts:14`                                              | ERP, MASTER §1.3                             | UNITAM             | —                                                                              |
| Corrida de tallas por modelo                                        | `src/lib/catalogo-oficial.ts`                                        | SKUs del ERP, MASTER §3                      | UNITAM             | —                                                                              |
| Reglas de posición de bordado (131 claves)                          | `datos-reales/catalogo-bordado/posiciones_bordado.csv`               | ERP, MASTER §3.1                             | UNITAM             | Solo cubre `Polo Caballero` (MASTER §8 #1)                                     |
| Tamaños y precios de logotipo (39 renglones, 7 técnicas, 4 tamaños) | `derivados/tamanos-logotipos-precios.json`                           | ERP, MASTER §3.2                             | UNITAM             | Solo MENUDEO (MASTER §8 #2)                                                    |
| Índice de logotipos (26 859)                                        | `src/lib/logos-norte.ts`, `excel/logos_norte.xlsx`                   | Sucursal Norte, MASTER §3.3                  | UNITAM             | —                                                                              |
| Arte publicado de logotipos (5 085)                                 | `indices-logos/norte.json`                                           | Azure, MASTER §3.3                           | UNITAM             | 21 774 logotipos sin arte                                                      |
| Las 102 sucursales                                                  | `src/lib/datos-reales.ts`                                            | ERP, MASTER §1.1                             | UNITAM             | —                                                                              |
| Condiciones de pago (14)                                            | `src/lib/datos-reales.ts`                                            | ERP, MASTER §1.4                             | UNITAM             | —                                                                              |
| Estatus del ciclo de pedido (27)                                    | `datos-reales/erp/`                                                  | ERP, MASTER §1.2                             | UNITAM             | —                                                                              |
| Cargo de digitalización (SKU LG012A / LG013A)                       | `src/lib/precios.ts:82`                                              | Excel oficial                                | UNITAM             | —                                                                              |
| **Matriz variante = técnica × tamaño (7 × 4, asimétrica)**          | `src/lib/variantes-logo.ts`                                          | SKUsPosicionesTamanosLogos.xlsx, MASTER §3.2 | UNITAM             | Hay combinaciones que existen y la Lista de Precios no cotiza                  |
| Catálogos SAT (régimen, uso de CFDI)                                | `src/lib/sat.ts`                                                     | Catálogos oficiales del SAT vigentes         | SAT                | Subconjunto de mostrador; el completo llega del ERP                            |
| **Talla caballero S = 36**                                          | `datos-reales/negocio/tallas-equivalencias.json`                     | **proceso-02, 2026-09-11**                   | Colaboradoras      | El resto de la tabla es PENDIENTE                                              |
| **Posición más común = lado izquierdo**                             | `datos-reales/negocio/posiciones-bordado.json`, `src/lib/bordado.ts` | **proceso-01, 2026-09-11**                   | Colaboradoras      | —                                                                              |
| **Umbral de anticipo = $3,000 (> 3 000 → 50 %)**                    | `datos-reales/negocio/servicios.json`, `src/lib/anticipo.ts`         | **proceso-01 + proceso-02, 2026-09-11**      | Colaboradoras      | **No hay paso de pago en el flujo** → la regla existe y nadie la puede aplicar |

## Datos PENDIENTE

| Dato                                                                   | Dónde vive (recipiente)                         | Quién lo puede dar           | Bloquea                                                          |
| ---------------------------------------------------------------------- | ----------------------------------------------- | ---------------------------- | ---------------------------------------------------------------- |
| Equivalencia de tallas letra↔número (dama, unisex, resto de caballero) | `negocio/tallas-equivalencias.json`             | Colaboradoras (cuestionario) | Captura de talla de caballero                                    |
| Lista completa de posiciones de logotipo, y si cambian por prenda      | `negocio/posiciones-bordado.json`               | Colaboradoras                | Paso 3 ofrece 5 encuadres inventados                             |
| Lista completa de técnicas y qué prendas habilita cada una             | `negocio/tecnicas.json`                         | Colaboradoras                | R15 no se puede aplicar de verdad                                |
| Tamaños de logotipo reales y qué los define                            | `negocio/tamanos-logotipo.json`                 | Colaboradoras                | El enum de 3 del prototipo no coincide con nada                  |
| Catálogo de colores de hilo (nombre + clave)                           | `negocio/colores-hilo.json`                     | Colaboradoras                | No se puede elegir hilo; R8 y R19 imposibles                     |
| Precio de la digitalización y de qué depende                           | `negocio/servicios.json`                        | Colaboradoras                | Se usa el del Excel, que puede no ser el de mostrador            |
| Si dos tamaños del mismo logo son dos digitalizaciones                 | `negocio/servicios.json`                        | Colaboradoras                | R25 queda a medias                                               |
| Catálogo de plazos de entrega por sucursal                             | `negocio/fechas-entrega.json` (esquema del ERP) | UNITAM / sistemas            | R9: la fecha se captura a mano porque no hay plazos que proponer |
| Si los días de plazo del ERP son naturales o hábiles                   | `negocio/fechas-entrega.json`                   | Colaboradoras                | R9: cambia la fecha que se le promete al cliente                 |
| Existencia en almacén / tienda / traspaso                              | `src/lib/existencia.ts` (regla lista, sin feed) | UNITAM / sistemas            | R1 y R2. La regla ya muerde; falta el feed de inventario         |
| Mapa sucursal → SucLib (puede surtir de piso)                          | `src/lib/existencia.ts`                         | UNITAM / sistemas            | R2. Sin esto no se sabe si la sucursal puede tomar de tienda     |
| Prospecto y autorización de logotipo                                   | — (no hay concepto)                             | Colaboradoras                | R6, R7, R21                                                      |
| Qué define la compatibilidad de "aplicar estilo"                       | — (no hay concepto)                             | Colaboradoras                | R22                                                              |

## Datos DEMO

| Dato                                          | Dónde vive                        | Por qué sigue ahí                                                  | Bloquea                                           |
| --------------------------------------------- | --------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------- |
| Factores de escala del bordado (6 números)    | `src/lib/bordado.ts:27-36`        | De ellos depende de qué tamaño se ve el bordado en la vista previa | Marcado en pantalla; sin fuente                   |
| Tamaños de bordado (chico / mediano / grande) | `src/lib/bordado.ts:23`           | Todo el paso 3 y los precios de bordado dependen del enum          | El ERP trae 4, la sucursal habló de 2             |
| Coordenadas x/y de los 5 encuadres            | `src/lib/bordado.ts:78-82`        | Son la vista previa; sin ellas no hay dónde dibujar                | Son aproximaciones visuales, no medidas           |
| Color de hilo por defecto (`#081D3E`)         | `src/lib/bordado.ts:49`           | Hay que dibujar de algún color                                     | El catálogo real es PENDIENTE                     |
| Cargo express ($140)                          | `src/lib/bordado.ts`              | Es dinero que ya se suma                                           | **Sin fuente documentada**; marcado en pantalla   |
| Recorte de manga ($120 por pieza)             | `src/lib/calculo.ts`              | Es dinero que ya se suma                                           | **Sin fuente documentada**; marcado en pantalla   |
| Expedientes de cliente completos              | `src/lib/clientes-demo.ts`        | Sin ellos no se puede recorrer el camino de cliente identificado   | Ya declarados como ficticios en el propio archivo |
| Contacto recordado por tablet                 | `Paso1Cliente.tsx` (localStorage) | El índice del ERP no trae teléfono ni correo                       | —                                                 |

---

## Cómo se lee este archivo

La pregunta que contesta es **"¿qué tan demo sigue siendo esto?"**. Hoy: 17 datos con
procedencia, 13 huecos declarados y 8 valores inventados que todavía sostienen la pantalla.
El mismo conteo, sacado del censo en código, se ve en la app corriendo en **`/datos`**.
De los 17 REAL, solo **3 vienen de las colaboradoras** (talla S = 36, lado izquierdo,
umbral $3,000); los otros 13 venían ya del ERP y del Excel oficial.

Cuando lleguen las respuestas del cuestionario, cargarlas debe ser **editar un JSON de
`datos-reales/negocio/` y nada más**. Si eso deja de ser cierto, algo se hizo mal.
