# REGISTRO DE DATOS — procedencia de cada dato de negocio

> **Ningún dato de negocio puede existir en esta plataforma sin que conste de dónde salió.**

Tres estados y no hay un cuarto:

- **REAL** — confirmado por una fuente de UNITAM documentada, con el documento y la fecha al
  lado. Se puede mostrar al cliente sin advertencia.
- **PENDIENTE** — sabemos que existe, no sabemos su valor. Tiene esquema y recipiente vacío.
  No se rellena "con un ejemplo mientras tanto".
- **DEMO** — valor inventado que hoy está en el código y todavía no se puede quitar porque
  algo depende de él. Se queda, pero marcado en pantalla y listado aquí.

Dentro de los archivos de `negocio/` hay además una marca de renglón, `EXTERNO`, que **no
es un cuarto estado de este registro**: es un valor con documento publicado de un tercero
detrás, sin confirmar con UNITAM, y aquí se cuenta como el PENDIENTE que es. Ver el cierre
de este archivo.

## Conteo al 2026-10-21

`CENSO` en `src/lib/procedencia.ts` cuenta hoy **77**: **46** REAL, **22** PENDIENTE,
**9** DEMO. La tabla de abajo (60) se quedó sin actualizar mientras el censo en código
crecía a 76; la diferencia no es un dato nuevo sin fuente, es este registro que no se
puso al día. +1 REAL el 2026-10-21: el uso reciente de 6 meses (`derivados/uso-reciente-6m.json`).

## Conteo al 2026-10-02 (histórico)

| Estado        | Datos  | Cambio desde v34 (2026-09-23) |
| ------------- | ------ | ----------------------------- |
| **REAL**      | **26** | =                             |
| **PENDIENTE** | **24** | +1                            |
| **DEMO**      | **10** | =                             |

Total: **60** datos censados. El mismo número sale de `CENSO` en `src/lib/procedencia.ts`;
si las dos cuentas no coinciden, una de las dos miente.

### El umbral de resolución del arte (2026-10-02)

Diego decidió (`conocimiento/negocio/pendientes.md`, «Contestado por Diego») que el logotipo va
siempre lo más grande posible dentro del tope de su posición, agrandando si hace falta, y que
un origen de baja resolución **se agranda igual y se avisa**. Para avisar hace falta un umbral,
y ese nadie lo dio: **30 px del archivo original por centímetro bordado (≈ 76 ppp)** es
criterio propio —la línea más fina bordable es 1 mm (`bordabilidad.json`, EXTERNO) y una foto
comprimida pide ~3 px por milímetro—. Entra como PENDIENTE (+1). Vive en
`src/lib/encajar.ts` (`PX_POR_CM_MINIMO_DE_ORIGEN`). Avisa, nunca bloquea.

### El RFC salió del repositorio (2026-09-23)

El RFC de persona física son 13 caracteres y **lleva la fecha de nacimiento embebida**: los
seis dígitos de en medio son el AAMMDD en que nació esa persona. Había miles en el árbol.
Salieron todos, y de ahí sale el ±1 de este conteo:

- **`src/lib/clientes.ts` se regeneró sin RFC.** Tenía **2 770 RFC legibles**: 2 217 en su
  propia columna y **553 más escondidos como clave con sufijo** (`"<RFC> -1"`, `"<RFC> PR"`),
  que a simple vista pasaban por claves de cliente. La fila ahora es `[nombre, clave]`.
- **Los 4 329 nombres se quedan** — el autollenado por nombre tiene que seguir funcionando —
  y de hecho subió a 4 329 desde 4 328: se recuperó un cliente cuyo nombre trae comillas y
  que el generador viejo se comía.
- **El precio, dicho en voz alta:** en el ERP, **2 725 de esos clientes tienen su RFC COMO
  clave**. Sacar el RFC les quitó también la clave, así que su clave viene **vacía**. Vacía
  significa "no lo sabemos", no "no tiene". Por eso el índice sube a REAL (+1) y el RFC
  entra como PENDIENTE (+1).
- **Los dos `logos_norte.xlsx` se borraron del árbol** (raíz y `datos-reales/excel/`) y
  están en `.gitignore`. Viven fuera del repo; de ahí los lee el generador.
- **El generador que faltaba existe:** `scripts/generar-clientes.mjs`. `clientes.ts` decía
  "ARCHIVO GENERADO" desde siempre y el script no estaba en ningún lado.
- **El invariante:** `evals/datos/reglas-sin-rfc-en-el-repo.ts` (29 aserciones) falla si
  aparece cualquier cosa con forma de RFC en `src/`, salvo cuatro excepciones nombradas una
  por una (los dos RFC genéricos del SAT y dos RFC inventados de DEMO).

Los PENDIENTE subieron +4 y **ninguno es una regresión**: tres son recipientes nuevos que
antes no existían ni contados, y el cuarto es el mapa de IVA, que ya estaba en el censo y
no estaba en este conteo.

**Abrir un recipiente sube el conteo de PENDIENTE, y eso está bien.** Es la diferencia
entre no tener el dato y no saber que no lo tienes. Los tres nuevos:

- **`negocio/bordabilidad.json`** — los umbrales con los que el portal del logotipo
  advierte (letra de 7 mm en block y 4 mm en small block, 1 mm de línea, 1.5 mm de contorno
  satín, 12.5 mm de puntada, 8 colores, 1 mm² de área). El archivo **sí trae los ocho
  valores**, y salen de documentación publicada de Wilcom y de guías de digitalizadores:
  fuente externa real y documentada, **no del ERP y no confirmada con el área de Bordado de
  UNITAM ni con sus máquinas**. Cada renglón lo dice con `"estado": "EXTERNO"` y
  `"confirmadoConUnitam": false`. Lo PENDIENTE es la confirmación, no el número. Política:
  **advertir, nunca bloquear**.
- **`negocio/textos-legales.json`** — el consentimiento que el cliente acepta al firmar y
  el aviso sobre el trazo de la firma. La colección de textos aprobados está **vacía**; hay
  un texto provisional en `provisionalNoRevisado`, versión `0.1-provisional`, marcado como
  no revisado, para que la pantalla de firma funcione sin fingir que un abogado lo aprobó.
- **`negocio/telas.json`** — el catálogo de telas por tipo y color de un futuro simulador.
  **Solo esquema, cero valores.** Dentro del archivo queda escrito que `telas-muestra.json`
  es otra cosa (la prenda física sobre la que se borda la muestra) y que no lo sustituye.

Y un recipiente que no sube el conteo porque el hueco ya estaba censado:
**`negocio/existencias.json`**, el feed de inventario. Su esquema **reproduce el modelo que
ya está en `src/lib/existencia.ts`** —`exist` / `asign` / `disponible`, existencia en tienda
y órdenes de producción en camino—, no inventa uno nuevo. Vacío.

### Qué trajo v33 (2026-09-15)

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

### Conteos anteriores

| Estado        | v34 (2026-09-23) | v33 (2026-09-15) | v31 (2026-09-11) |
| ------------- | ---------------- | ---------------- | ---------------- |
| **REAL**      | **26**           | **25**           | **17**           |
| **PENDIENTE** | **23**           | **18**           | **13**           |
| **DEMO**      | **10**           | **10**           | **8**            |

Verificable con `npm run datos:validar`, que cuenta las filas de este archivo y las coteja
contra los archivos de `datos-reales/negocio/`.

---

## Datos REAL

| Dato                                                                | Dónde vive                                                                      | Fuente                                       | Quién lo puede dar | Bloquea                                                                        |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------- | ------------------ | ------------------------------------------------------------------------------ |
| Catálogo de prendas (212 en 13 clases)                              | `src/lib/datos-reales.ts`, `datos-reales/seeds/`                                | Lista de Precios OFICIAL (Excel), MASTER §2  | UNITAM             | —                                                                              |
| Precio por lista × SKU × talla                                      | `src/lib/precios.ts`, `derivados/skus-precios.json`                             | Excel oficial, MASTER §2.3                   | UNITAM             | —                                                                              |
| Las 7 listas de precios                                             | `src/lib/precios.ts:14`                                                         | ERP, MASTER §1.3                             | UNITAM             | —                                                                              |
| Corrida de tallas por modelo                                        | `src/lib/catalogo-oficial.ts`                                                   | SKUs del ERP, MASTER §3                      | UNITAM             | —                                                                              |
| Reglas de posición de bordado (131 claves)                          | `datos-reales/catalogo-bordado/posiciones_bordado.csv`                          | ERP, MASTER §3.1                             | UNITAM             | Solo cubre `Polo Caballero` (MASTER §8 #1)                                     |
| Tamaños y precios de logotipo (39 renglones, 7 técnicas, 4 tamaños) | `derivados/tamanos-logotipos-precios.json`                                      | ERP, MASTER §3.2                             | UNITAM             | Solo MENUDEO (MASTER §8 #2)                                                    |
| Índice de logotipos (26 859)                                        | `src/server/logotipos/indice.server.ts` (el Excel salió del repo el 2026-09-23) | Sucursal Norte, MASTER §3.3                  | UNITAM             | —                                                                              |
| **Índice de clientes (4 329 nombres, 1 604 con clave)**             | `src/lib/clientes.ts`, `scripts/generar-clientes.mjs`                           | Volcado `logos_norte` del ERP, 2026-09-09    | UNITAM             | 2 725 vienen sin clave: en el ERP su clave era su RFC, y el RFC salió del repo |
| Arte publicado de logotipos (5 085)                                 | `indices-logos/norte.json`                                                      | Azure, MASTER §3.3                           | UNITAM             | 21 774 logotipos sin arte                                                      |
| Las 102 sucursales                                                  | `src/lib/datos-reales.ts`                                                       | ERP, MASTER §1.1                             | UNITAM             | —                                                                              |
| Condiciones de pago (14)                                            | `src/lib/datos-reales.ts`                                                       | ERP, MASTER §1.4                             | UNITAM             | —                                                                              |
| Estatus del ciclo de pedido (27)                                    | `datos-reales/erp/`                                                             | ERP, MASTER §1.2                             | UNITAM             | —                                                                              |
| Cargo de digitalización (SKU LG012A / LG013A)                       | `src/lib/precios.ts:82`                                                         | Excel oficial                                | UNITAM             | —                                                                              |
| **Matriz variante = técnica × tamaño (7 × 4, asimétrica)**          | `src/lib/variantes-logo.ts`                                                     | SKUsPosicionesTamanosLogos.xlsx, MASTER §3.2 | UNITAM             | Hay combinaciones que existen y la Lista de Precios no cotiza                  |
| Catálogos SAT (régimen, uso de CFDI)                                | `src/lib/sat.ts`                                                                | Catálogos oficiales del SAT vigentes         | SAT                | Subconjunto de mostrador; el completo llega del ERP                            |
| **Talla caballero S = 36**                                          | `datos-reales/negocio/tallas-equivalencias.json`                                | **proceso-02, 2026-09-11**                   | Colaboradoras      | El resto de la tabla es PENDIENTE                                              |
| **Posición más común = lado izquierdo**                             | `datos-reales/negocio/posiciones-bordado.json`, `src/lib/bordado.ts`            | **proceso-01, 2026-09-11**                   | Colaboradoras      | —                                                                              |
| **Umbral de anticipo = $3,000 (> 3 000 → 50 %)**                    | `datos-reales/negocio/servicios.json`, `src/lib/anticipo.ts`                    | **proceso-01 + proceso-02, 2026-09-11**      | Colaboradoras      | **No hay paso de pago en el flujo** → la regla existe y nadie la puede aplicar |

## Datos PENDIENTE

| Dato                                                                    | Dónde vive (recipiente)                                                         | Quién lo puede dar           | Bloquea                                                                                                                   |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Equivalencia de tallas letra↔número (dama, unisex, resto de caballero)  | `negocio/tallas-equivalencias.json`                                             | Colaboradoras (cuestionario) | Captura de talla de caballero                                                                                             |
| Lista completa de posiciones de logotipo, y si cambian por prenda       | `negocio/posiciones-bordado.json`                                               | Colaboradoras                | Paso 3 ofrece 5 encuadres inventados                                                                                      |
| Lista completa de técnicas y qué prendas habilita cada una              | `negocio/tecnicas.json`                                                         | Colaboradoras                | R15 no se puede aplicar de verdad                                                                                         |
| Tamaños de logotipo reales y qué los define                             | `negocio/tamanos-logotipo.json`                                                 | Colaboradoras                | El enum de 3 del prototipo no coincide con nada                                                                           |
| Catálogo de colores de hilo (nombre + clave)                            | `negocio/colores-hilo.json`                                                     | Colaboradoras                | No se puede elegir hilo; R8 y R19 imposibles                                                                              |
| Precio de la digitalización y de qué depende                            | `negocio/servicios.json`                                                        | Colaboradoras                | Se usa el del Excel, que puede no ser el de mostrador                                                                     |
| Si dos tamaños del mismo logo son dos digitalizaciones                  | `negocio/servicios.json`                                                        | Colaboradoras                | R25 queda a medias                                                                                                        |
| Catálogo de plazos de entrega por sucursal                              | `negocio/fechas-entrega.json` (esquema del ERP)                                 | UNITAM / sistemas            | R9: la fecha se captura a mano porque no hay plazos que proponer                                                          |
| Si los días de plazo del ERP son naturales o hábiles                    | `negocio/fechas-entrega.json`                                                   | Colaboradoras                | R9: cambia la fecha que se le promete al cliente                                                                          |
| Existencia en almacén / tienda / traspaso                               | `src/lib/existencia.ts` (regla) + `negocio/existencias.json` (recipiente vacío) | UNITAM / sistemas            | R1 y R2. La regla ya muerde; falta el feed de inventario                                                                  |
| Mapa sucursal → SucLib (puede surtir de piso)                           | `src/lib/existencia.ts` + `negocio/existencias.json` (`sucursalesLibres`)       | UNITAM / sistemas            | R2. Sin esto no se sabe si la sucursal puede tomar de tienda                                                              |
| Confirmación de los umbrales de bordabilidad con las máquinas de UNITAM | `negocio/bordabilidad.json`                                                     | Área de Bordado de UNITAM    | Los 8 umbrales que advierten hoy son de Wilcom y de guías de digitalizadores, no de UNITAM. Advierten, nunca bloquean     |
| Texto de consentimiento y aviso de trazo biométrico aprobados           | `negocio/textos-legales.json`                                                   | Abogado / legal de UNITAM    | La firma corre con texto provisional marcado como no revisado. Es la pieza legal de los 6 taps                            |
| Catálogo de telas por tipo y color (simulador de prenda)                | `negocio/telas.json` (solo esquema)                                             | UNITAM / sistemas + Bordado  | No hay simulador de prenda. `telas-muestra.json` NO lo sustituye                                                          |
| Prospecto y autorización de logotipo                                    | — (no hay concepto)                                                             | Colaboradoras                | R6, R7, R21                                                                                                               |
| Qué define la compatibilidad de "aplicar estilo"                        | — (no hay concepto)                                                             | Colaboradoras                | R22                                                                                                                       |
| **RFC del cliente y las 2 725 claves que eran un RFC**                  | `src/lib/rfc-de-cliente.ts` (origen privado, sin conectar)                      | UNITAM / sistemas            | El alta pide el RFC a mano, como con un cliente nuevo. El autollenado por nombre sigue; `cliente-alta.ts` sigue validando |
| **Resolución mínima del arte de origen (30 px/cm ≈ 76 ppp)**            | `src/lib/encajar.ts` (`PX_POR_CM_MINIMO_DE_ORIGEN`)                             | Área de Bordado de UNITAM    | El aviso de «puede verse borroso» al agrandar sale de un umbral propio, no de Bordado. Avisa, nunca bloquea               |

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
| **ESTIMADO** · RGB de 188 hilos IRIS (185 pedibles) sin color en `pvcatcolor` | `negocio/colores-hilo.json` (`colorEstimado`, `colorEstimadoDe`, `colorEstimadoMotivo`) · `negocio/estimar-color-hilo.mjs` | Orden de Diego 2026-10-07: que todo hilo muestre un color. 177 por el Pantone impreso (sRGB aproximado), 11 por el nombre; se confirma en el NT | Pantalla con `AVISO_COLOR_ESTIMADO`; fuera del emparejamiento automático |

---

## Primer volcado real del ERP — 2026-10-02

`scripts/exportar-del-erp.ps1` (solo lectura) + `npm run datos:importar`. Pasan a **REAL del ERP**:

| Dato | Dónde | Fuente | Lo que sigue abierto |
| ---- | ----- | ------ | -------------------- |
| RGB, nombre en español y `cve_color` de **113 de 301** hilos IRIS | `negocio/colores-hilo.json` | `pvcatcolor` | 188 sin RGB ni `cve_color` (#19 parcial); 9 RGB sospechosos fuera del automático |
| **399 telas de muestra** con su clase | `negocio/telas-muestra.json` | `pvuTipoTela` + `IV00101.ITMCLSCD` | — |
| **894 regiones** del dibujo en 107 prendas, con coordenadas | `derivados/regiones-por-prenda.json`, `negocio/limites-bordado.json` | `pvuRegionPrenda` + `pvuVistasTiposPrenda` | mapeo ranura → clave de posición (#21) |
| **5 897 posiciones**, 56 175 posición × talla, 114 tipos de prenda (eran 5 782 / 53 466 / 113 en el volcado; medidas del ERP vivo al 2026-12-14) | `derivados/matriz-posiciones.json` | `pvuPosicionPrenda` + `pvuPosicionPrendaDetalle` + `pvuTiposPrendaDetalle`; medida viva por `erp-catalogo-posiciones-nt.json → medidas` | 190 sin SKU declaradas (#30 parcial) |
| Modo de medida `C_Diametro` / `V_Diametro` de todas las posiciones | `derivados/matriz-posiciones.json` → `src/lib/ajuste-logo.ts` | `pvuPosicionPrenda` | 14 incoherencias del ERP, declaradas en el ajuste sin corregir |
| Corrida de tallas por modelo (cruce de la clase de las telas) | `importar/tallas-por-modelo.csv` | `IV00101` | — |

Dos consecuencias en código: la clave de hilo que viaja al NT es el `cve_color` de
`pvcatcolor`, no la IRIS (`Spu_SolLogInsertaHilos.sql`, `ClaveHilo` VARCHAR(2)); y la misma
clave de posición tiene medidas distintas por tipo de prenda, así que se busca dentro del modelo.

## Catálogos que el SP exigía — base viva, 2026-10-06

Solo SELECT contra UNITAM y UNITA (GP), y cada consulta reproduce el SP que la usa. Validados en
`scripts/validar-datos-negocio.mjs` (fuente, fecha y conteo que cuadra).

| Dato | Dónde | Fuente | Lo que sigue abierto |
| ---- | ----- | ------ | -------------------- |
| **1 689 pares (tipo de logo, art, clave)** de tela de muestra, 8 tipos de logo, 22 tipos de tela | `derivados/erp-telas-de-muestra.json` | `pvuTipoTela` + `IV00101`, como `Spu_SolLogObtineTelaMuestra` | La tabla filtra por **tipo de logotipo**, no por prenda: no existe "tela por tipo de prenda" en el ERP. 3 filas con `Cve_tela` vacía, conservadas y contadas |
| **5 518 posiciones activas** en 120 tipos de prenda, 14 clases, con línea, sublínea y descripción | `derivados/erp-posiciones-por-tipo-prenda.json` | `pvuPosicionPrenda` (`Estatus = 1`, como `spu_PosicionesPorTipoPrenda_Sel`) + `pvcatloxlin` | 27 sin descripción en `pvcatloxlin`; 460 inactivas excluidas |
| **6 plazos** y 537 renglones sucursal × plazo con días, 108 sucursales | `derivados/erp-plazos-de-entrega.json` | `pvcatfecentrega` + `pvcatrelsucfecent`, como `spu_PlazoEntregaPedido_Lkp` | **PENDIENTE** el plazo por omisión del mostrador: el NT no tiene (EditorPedido.cs:714) |
| **Peso por SKU** de los 512 modelos: 2 521 SKU con peso, 319 modelos | `derivados/erp-peso-por-sku.json` | `UNITA..IV00101.ITEMSHWT` (g), como `spu_PesoArticulos` | 193 modelos sin SKU de clase `PT_%` en GP y 244 SKU con peso 0: sin peso, `null` |
| **244 precios de logotipo** (49 SKU `LG*` × 6 listas) | `derivados/erp-precios-logotipo.json` | `UNITA..IV00108` MXP + `IV00101` | — |
| **Posiciones de bordado por prenda**: 121 tipos, 4 398 posiciones activas (4 368 con región y vista, 30 sin vista), medida por talla (43 286 filas) (2026-12-14; eran 120 / 4 337 / 41 272 el 2026-10-07) | `derivados/erp-posiciones-por-prenda.json` (reproducible con `exportar-posiciones-por-prenda.mjs`, solo SELECT; resumen en `.resumen.md`) | `spu_RegionesPrendaPosic_Sel` + `Spu_VistasClase_Lkp` + `Spu_Tipos_Productos_Pedidos_Grd` | Género sólo en 26 tipos; talla vacía (posición 4914) excluida; sin medida en una talla no bloquea, como el NT |
| **Tipo de prenda y tela por SKU padre**: 798 SKU, 689 con tela, 120 tipos (2026-10-07) | `derivados/erp-tela-por-sku.json` (recorte reproducible con `exportar-tela-por-sku.mjs` de `erp-posiciones-por-prenda.json`) | `pvuTiposPrenda` + `pvuTiposPrendaDetalle` + `viTelasArticulo` | 109 SKU sin tela y los de varias telas sin color que las distinga: «Tela por confirmar», no se elige. `PLCGTPMA44` está en los tipos 5 y 7 (Polo Dama / Polo Caballero): se resuelve con el género |
| Contrato XML `<Digit><Item logo/>`, 3 reglas de amarre y 4 SKU `DIGIT*` con precios | `derivados/erp-digitalizacion.json` | `spu_Pedidos_Ins_Upd:290-293, 468-495, 1478-1488`; `PedidosCRUDRepository.cs:425-433` | — |
| **Uso reciente, 6 meses** (2026-10-21): 328 modelos más vendidos por piezas y usos de 1 997 posiciones exactas (148 025 pedidos, 101 sucursales, sin PRUEBAS) | `derivados/uso-reciente-6m.json` → `src/lib/erp/uso-reciente.ts` | `SUM(pvpedmod.cantidad)` por `pvpedmod.clave`; `COUNT(*)` de `pvPedKitLog` por `cve_linea+cve_sublinea+cve_posic`; ambos unidos a `pvpedidos.fechagen` | Sólo SKU de 13 de `PRENDAS`: 448 claves del ERP (918 281 piezas) fuera, p. ej. pantalones `PAIS*` que el catálogo agrupa en 10 y `DIGITALIZACIO`. 24 claves de posición (49 usos) no están en la matriz. Todos los status cuentan (no hay `C` en la ventana) |

## Medidas de bordado al día con el ERP vivo — 2026-12-14

Motivo: reporte de Sistemas («el aro que usan ciertas posiciones no es el correcto»). Las dos
copias se regeneraron con `node datos-reales/derivados/exportar-posiciones-por-prenda.mjs`
(sólo SELECT) y `node scripts/compactar-matriz.mjs`. Regla del NT en
`conocimiento/negocio/manual-de-medidas.md`.

| Archivo | Antes | Diferencia medida (47 tipos del estudio) | Contra el ERP |
| --- | --- | --- | --- |
| `derivados/erp-posiciones-por-prenda.json` | 2026-11-18 | 192 filas nuevas (17 posiciones enteras + tallas de 2), 0 cambiadas, 1 retirada (Casaca `0803S2` talla UN) | 29 290 filas iguales, 0 distintas |
| `derivados/matriz-posiciones.json` y `.compacta.json` | medidas del 2026-10-02 | 1 846 nuevas, 217 cambiadas, 13 retiradas (todos los tipos: 2 326 / 403 / 13; 67 posiciones vigentes agregadas, 266 con otra medida) | 37 698 filas iguales, 0 distintas |
| `derivados/erp-catalogo-posiciones-nt.json` | sólo estatus y descripción | ahora trae `medidas` + `seriesMedida` de las 6 092 posiciones (cualquier estatus y sublínea) | es la fuente de la medida de la matriz |

**Huecos que se declaran y no se rellenan:**

| Hueco | Tamaño | Qué se hace |
| --- | --- | --- |
| Par (posición de bordado, talla vendida) sin fila en `pvuPosicionPrendaDetalle` | 3 931 pares en 35 de los 47 tipos (ventas de 12 meses) | Talla ausente = medida **desconocida**: `null`, nunca la de otra talla. En el NT bloquea al guardar el pedido (`UscPedidosEdit.cs:2856-2880`) |
| Mismo (tipo, clave) con dos `Id_PosicionPrenda` vigentes | 5 pares en los 47 tipos (10 en todo el ERP): 15·`0803P5` (444, 446), 13·`0801WJ` (493, 511), 21·`0803Y2` (1478, 1510), 4·`0801XJ` (2707, 2710), 35·`08057D` (2714, 3883) | El exportador **no elige**: guarda las dos, cada una con su Id y su región. El NT tampoco tiene regla: el SP devuelve las filas sin `Id_PosicionPrenda` y ordenadas sólo por clave, y el código toma la primera de esa talla. Sólo 15·`0803P5` difiere en la medida (444: aro 11; 446: 0.1 en una talla); 4·`0801XJ` y 35·`08057D` difieren en tallas cubiertas y en región |
| `C_Diametro = 'S'` con medida que no es aro (5.5, 8.5, 11, 13, 28) | 88 filas en 7 posiciones de los 47 tipos: ancho 8 (813, 825, 833; 47 filas), ancho 9 (442; 13), diámetro 7 (2594, 5368; 26), 8 (542; 1), 0.1 (446; 1). Fuera de los 47: 7.5 (4 posiciones del tipo 85) y sin diámetro (1612) | Se guarda tal cual lo trae el ERP. En el NT esa fila «siempre excede» (escala 0). No se redondea al aro vecino |
| Posición vigente cuya región no está en ninguna vista del tipo | 30 (Polar Combinada 22, Rompevientos 6, Sudadera 2) | Medida REAL guardada en `posicionesSinVista`; no se ofrece |
| `cobertura.modosDeMedida` e `incoherenciasDelErp` de la matriz | cifras del volcado del 2026-10-02 | No se recalcularon con la medida viva: siguen siendo las del volcado |

## Cómo se lee este archivo

La pregunta que contesta es **"¿qué tan demo sigue siendo esto?"**. Hoy (censo de
`src/lib/procedencia.ts`, 2026-10-02): **30** datos con procedencia, **21** huecos declarados
y **9** valores inventados que todavía sostienen la pantalla. El mismo conteo, sacado del censo en código, se ve en la app corriendo en
**`/datos`**. De los 25 REAL, solo **3 vienen de las colaboradoras** (talla S = 36, lado
izquierdo, umbral $3,000); el resto venía ya del ERP y del Excel oficial.

Hay un cuarto valor que **no es un estado de este registro** y que aparece dentro de
`bordabilidad.json`: **`EXTERNO`**. Es un dato con documento publicado detrás, pero de un
tercero (Wilcom, guías de digitalizadores) y no de UNITAM. No es REAL —nadie de UNITAM lo
confirmó— ni DEMO —no se inventó—. En el censo se cuenta como el PENDIENTE que de verdad
es: lo que falta es la confirmación. `scripts/validar-datos-negocio.mjs` le exige `fuente`
y `"confirmadoConUnitam": false`, igual de duro que a un REAL.

Cuando lleguen las respuestas del cuestionario, cargarlas debe ser **editar un JSON de
`datos-reales/negocio/` y nada más**. Si eso deja de ser cierto, algo se hizo mal.
