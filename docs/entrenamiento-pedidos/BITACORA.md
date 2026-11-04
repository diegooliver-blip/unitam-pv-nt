# Entrenamiento de pedidos contra el NT (Diego, 2026-10-27)

Pedidos complejos de prueba, uno por uno, contra **producción** (https://unitam-pv-nt.vercel.app)
y el bridge vivo de esta PC → `Usp_InsPedidoPv` en la cuenta **PRUEBAS** (serie PB). Cada pedido
mezcla 2–3 logotipos de `evals/logos-de-prueba/entrenamiento-herramienta-logo/fotos/`.
Ciclo: armar → mandar → leer lo que guardó el NT → corregir → verificar en el siguiente pedido.

**Cómo se corre** (reproducible):

```sh
npx tsx scripts/entrenamiento/navegador.ts 1536 730   # ventana viva a la medida real de Diego
npx tsx scripts/entrenamiento/paso.ts <paso.ts> <captura>   # un paso + captura + errores HTTP/consola
npx tsx _leer-nt.ts <salida.json> <folio> <PB453,PB454>   # lo que guardó el NT
```

Las capturas viven en `docs/entrenamiento-pedidos/capturas/` y **no se suben a git**: llevan las
fotos reales de clientes (misma regla que `fotos/`).

Pantalla: 1536×730 CSS (laptop de Diego, Windows al 125 %).

---

## Pedido 1 · PB 10605 · EQUIPO DE PRUEBAS (EQPRUEBAS, lista MENUDEO)

| Prenda                         | Tallas                                     | Bordado                                                      |
| ------------------------------ | ------------------------------------------ | ------------------------------------------------------------ |
| Polo PLCSTPCJ6310C azul marino | CH 2 · 0M 3 · **2L 1** (extendida +$17.24) | Kingston (01) pecho izq. Chico · Gorila (04) espalda Mediano |
| Gorra GOCSTP0A2801U            | UN 4                                       | Burger King (06) frente                                      |
| Camisa mezclilla CACSML0A2414C | 36 · 40×2 · **48** (extendida +$17.25)     | «Aplicar personalización 1» (copia de la polo)               |

Total $4,811.96 · anticipo 50 % $2,405.98 · 3 digitalizaciones · envío al NT en 7.8 s.

**Lo que el NT guardó y cuadra:** montos idénticos al centavo; las tallas extendidas en su propia
partida (001/002, 004/005); posiciones KG, B8 (polo), M0 (gorra), O0/R2 (camisa); hilos por
logotipo; autorización con celular y correo; 3 renglones de `pvpeddigit`.

### Errores encontrados y corregidos

| #   | Qué pasaba                                                                                           | Causa                                                                  | Arreglo                                                                                                                                                                                     |
| --- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | La barra decía «ERP sin conexión» al abrir cualquier prenda y el precio salía de la copia del 10-sep | La tablet pedía `/api/v1/precios` al bridge sin llave → 401            | Alias de sólo lectura `/erp/v1/*` en el bridge (`bridge/servidor.ts`, sólo con `ERP_BRIDGE_LEGADO_SIN_LLAVE`, sin imagen ni flete) y la tablet lo usa en modo directo (`bridge-cliente.ts`) |
| 2   | La mejora HD local del logotipo nunca corría en producción                                           | `fetch(data:…)` bloqueado por la CSP (`connect-src`)                   | `logo-hd.ts` decodifica el data URL sin red (`deDataUrl`)                                                                                                                                   |
| 3   | Los logotipos del cliente no llegaban al estudio                                                     | `Editor.tsx` mandaba el **nombre** del cliente donde va la clave → 400 | Se manda `clienteClave`                                                                                                                                                                     |
| 4   | La gorra no traía sus posiciones vivas (salían «Pecho izquierdo», «Frente centrado hasta 24 cm»)     | `tipo-prenda/GOCSTP0A2801U-UN`: la talla pegada al SKU → 400           | `useTipoPrendaDelErp` quita la talla                                                                                                                                                        |
| 5   | El alta del logotipo PB454 decía «Grande · LG001A» y el kit cobraba «Mediano · LG001C»               | El alta tomaba la clave del primer ajuste y el nombre por medida       | El alta usa el escalón cobrado (Chico=LG001A, Mediano=LG001C, Grande=LG001B, como el NT de escritorio). Eval en `reglas-pedido-pv.ts`                                                       |
| 6   | En «Así van a quedar» los logotipos se veían ~la mitad de su medida                                  | La zona del marcador se usaba como regla de cm                         | `vistas.ts`: frente y espalda a la escala de la foto (1.15 %/cm). Eval `reglas-escala-del-bordado.ts`                                                                                       |

### Pendientes / propuestas (no aplicadas)

- **Técnica de la gorra.** El NT de escritorio da de alta los logotipos de gorra con técnica
  «Gorra» (LG014A) y tamaño = posición (Frente, Costado…). La plataforma los manda como «Bordado
  dry action» / LG001A (mismo precio, $38.79, pero otra técnica y otra clave). Proponer que la
  gorra nazca en técnica «Gorra»: toca la técnica por omisión (decisión de Diego), se pregunta.
- **Recorte del Kingston (01).** Pierde casi todo «TECHNOLOGY» y conserva el reflejo gris. En
  «Recortar o girar», el panel «Como lo subió el cliente» enseña la imagen YA limpia, así que no
  hay cómo recuperar lo perdido a mano. El laboratorio da el mismo resultado (`salida/01.png`).
- **Fila fantasma en la gorra:** «sin nombre · Pecho izquierdo» aparece en Tamaño y ajustes (no
  se cobra ni viaja, pero confunde).
- **Medida intermitente:** el pecho mostró 12.5 × 3.3 cm con el escalón «Chico» marcado y cobrado;
  tocar «Chico» lo corrigió. No se reprodujo.

### Áreas de oportunidad de interfaz (1536×730)

- Bienvenida: las dos burbujas quedan cortadas por la barra inferior; el logo sale dos veces.
- Ficha de la prenda: «Al carrito» y «Bordar» quedan medio tapados por la barra de estado.
- 4.1 Logotipo: la opción «3 · Desde esta tablet» queda bajo el pliegue.
- La barra inferior sigue diciendo «Elige al menos un logotipo…» con el logotipo ya elegido.
- Tamaño y ajustes: cada fila dice el nombre del cliente («EQUIPO DE PRUEBAS») en vez del
  logotipo, y «Ch · 6 pz» se lee como «talla CH, 6 piezas».
- Cierre: las filas de personalización enseñan sólo la imagen, sin posición ni tamaño.
- El selector de color del polo lista 5 colores sin nombre («clave 16C»).
- El estudio de logotipos no se cierra con Esc; con el modal encima quedan tres «Listo» a la vista.
- La foto final de la gorra deja pintado un circulito del marcador junto al logotipo.

---

## Pedido 2 · EQUIPO DE PRUEBAS (EPR000106NW6-N, distribuidor, prioridad 20)

| Prenda              | Tallas                 | Lista        | Bordado                                                              |
| ------------------- | ---------------------- | ------------ | -------------------------------------------------------------------- |
| Blusa BLCSML0B5510D | CH 2 · 0M 3 · **4L 1** | DISTRIBUIDOR | Svetia (02) pecho izq. · Venado (05) pecho der. Mediano + manga izq. |
| Bata BAISML0A2002U  | 36 2 · 40 2 · **48 1** | DISTRIBUIDOR | Kinenergy (03) pecho izq. · Venado reutilizado en espalda Grande     |
| Gorra GOCSTP0A2801U | UN 6                   | MENUDEO      | SUPER COOL (07) espalda                                              |

Pago total con factura (601 · G03). 6 digitalizaciones (el Venado en 3 tamaños: regla del ERP).
Precios DISTRIBUIDOR verificados contra IV00108 al centavo. El bordado se cotiza con la lista del
cliente (MENUDEO), como el ERP (`UscLogotipoEdit.cs:811-833`).

**Verificado del pedido 1:** la ficha ya dice «ERP en vivo» (alias `/erp/v1`).

### Errores encontrados

| #   | Qué pasaba                                                                                      | Causa                                                                                                                                                           | Arreglo                                                                                                                                                         |
| --- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 7   | La gorra, ya con posiciones vivas, sólo ofrecía «Espalda» («Sin vista para: Frente…»)           | Las regiones de gorra no tienen fila en la foto (`filaDeRegionDelErp`, hueco ya anotado en `restricciones-posiciones.md`); antes lo tapaba el 400 del arreglo 4 | Si la foto no sabe dibujar la mayoría de las regiones vivas, las filas faltantes salen de la copia del catálogo del ERP. Eval en `reglas-posiciones-del-erp.ts` |
| 8   | El servidor rechazó DISTRIBUIDOR a un cliente de prioridad 20 («Requiere cliente distribuidor») | La copia de prioridades sólo tenía las 1,482 claves del índice; en modo directo se elige cualquier cliente del ERP                                              | El generador incluye TODOS los clientes con prioridad 19/20 de RM00101                                                                                          |
| 9   | «Levantar el pedido» parecía no hacer nada                                                      | El rechazo del servidor sale abajo del pliegue (1536×730)                                                                                                       | Pendiente: subir el aviso a la vista                                                                                                                            |
| 10  | Tamaño y ajustes: encabezado «3 POSICIONES» con 2 filas                                         | Cuenta posiciones vacías                                                                                                                                        | Pendiente                                                                                                                                                       |

**Resultado: PB 10606** (rehecho: el primer intento se perdió, ver 11) · total $6,984.94, pago total, factura 601/G03 ·
6 logotipos PB456–PB461 con imagen · envío en 6 s. El NT guardó encabezado MENUDEO con partidas
DISTRIBUID, bordado a precio distribuidor ($29.31 / $47.41 / $91.38), PB457 «Mediano · LG001C» y PB460
«Grande · LG001B» (arreglo 5 verificado) y la gorra a 10.0 × 7.3 cm por medida libre.

| #   | Qué pasaba                                                                             | Causa                                                                                               | Arreglo                                                                                                                                                                           |
| --- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 11  | El envío al NT falló: «las prendas vienen en 2 listas y el encabezado guarda una sola» | Hueco declarado en `pedido-pv/encabezado.ts`                                                        | Regla medida en el NT vivo (desde 2026-09-01: 3,118 pedidos con encabezado MENUDEO y partidas DISTRIBUID): el encabezado lleva la lista del pedido. Eval en `reglas-pedido-pv.ts` |
| 12  | Tocar el logo 1 y una parte ponía ahí al logo 2 (dos veces, en blusa)                  | La tira se reordenaba por parte de la prenda al asignar y los números «· 1»/«· 2» se intercambiaban | La tira conserva el orden de llegada (`Editor.tsx`). e2e `v71-tocar-logo-y-parte`                                                                                                 |
| 13  | Régimen, uso CFDI y correo del ERP llegaban o no según el momento                      | El `ref` que espera la ficha se reiniciaba al remontar «¿Son sus datos?» y la ficha se tiraba       | La espera vive a nivel de módulo (`Paso1Cliente.tsx`)                                                                                                                             |

**Hallazgos de resiliencia (prioritarios, sin arreglar):**

- **Un pedido levantado cuyo envío falló se pierde al recargar la página**: vuelve a la bienvenida sin
  forma de reenviarlo, aunque al cliente ya se le dijo «Pedido levantado».
- **Un deploy a media jornada rompe las tablets abiertas**: los módulos diferidos del deploy anterior dan
  404 (`render-prenda`, `generar`). Recomendación: _Skew Protection_ de Vercel o desplegar fuera de horario.

### Por verificar

- **Régimen, uso CFDI y correo del cliente no llegaron al cobro** (resuelto en 13) aunque el ERP los tiene (601,
  G03, correo). En el pedido 1 sí. Se capturaron a mano para no perder el pedido.
- ~~¿Logotipos cruzados en la blusa?~~ Era el error 12, no el dibujo.
- El panel de tamaño cotiza el bordado con la lista del pedido; el cierre, con la del bordado de la
  prenda (DISTRIBUIDOR). Lo que viaja al NT es lo del cierre.
- La gorra con medidas de playera en la copia («Frente centrado hasta 24 cm», sugería 15.6 cm).
- Al reabrir la gorra arranca en «Pecho izquierdo · Todavía sin logotipo» y no deja pasar al estudio.
- El 503 de `leerListasDelCliente` (función del servidor sin ERP en modo directo) es ruido: las listas
  salen de la ficha.
- La HD local ya corre, pero su backend WebGPU de onnxruntime lanza un error sin atrapar
  (`reading 'Xe'`); el flujo sigue por otro camino.
- Recortes: Svetia arrastra arrugas y texto de la bolsa; el Venado pierde la cornamenta blanca;
  Kinenergy adelgaza las letras blancas. 3 de 5 fotos reales con defecto de recorte.
- «Este cliente todavía no tiene logotipos» junto a «Ver los 4 logotipos que ha usado»: se contradice.

---

## Pedidos 3 a 6 · con el conductor (`scripts/entrenamiento/pedido.ts`)

Desde el pedido 3 cada pedido se arma desde un plan (`scripts/entrenamiento/planes/pNN.ts`) y al final
`scripts/entrenamiento/leer-nt.ts` revisa solo las coherencias aprendidas.

| #   | Folio    | Cliente                       | Prendas                                             | Logos                                     | Herramientas                                                  | Resultado NT                            |
| --- | -------- | ----------------------------- | --------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------- | --------------------------------------- |
| 3   | PB 10607 | CLIENPRUEBPLATA (MENUDEO)     | sudadera, overol                                    | 07, 01                                    | espalda Grande, logos de otra prenda, medida libre 9 cm       | coherente; 4 logos                      |
| 4   | PB 10608 | QUIPODEPRUEBAS                | filipina (MEDIO MAYOREO), chaleco, polo sin bordado | 05, 06, 04                                | manga derecha, lista por prenda, pago total                   | coherente; bordado MEDIO MAYOREO $34.48 |
| 5   | PB 10609 | EPR000106NW6 (sin régimen)    | chaleco, chamarra                                   | LN22722 (recodificación de NORTE), 03, 07 | logotipo del cliente del ERP, recodificación, factura 601/G01 | **incoherente: recodificado** (ver 15)  |
| 6   | PB 10610 | EPR000106NW6-1 (DISTRIBUIDOR) | camisa oxford, blusa, gorra                         | 06, 02, 05                                | reutilizar logos, gorra con medida libre                      | coherente                               |

| #   | Qué pasaba                                                                                                                     | Causa                                                                                                          | Arreglo                                                                                                                                                                                                                                |
| --- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 14  | «Mediano»/«Grande» en la espalda de la camisa o del chaleco «no hacían nada»                                                   | La espalda más usada de la camisa es el canesú (~2.5 cm): la sugerida no crece y regresaba a Chico en silencio | Aviso «En esta posición el máximo es X cm: no alcanza Mediano… elige otra en Más posiciones» (`MenuDeTamano.tsx`)                                                                                                                      |
| 15  | El recodificado LN22722 se mostró y cobró 8.5 × 5.3 Chico dry action; el NT lo copió del original 24.3 × 15.0 Grande «Bordado» | La ficha del bridge no traía la medida del original                                                            | La ficha trae ancho/alto/tamaño/clave y la elección toma técnica, escalón y medida del original (fijos); si no cabe, avisa (regla vigente: avisa, no detiene). Evals en `reglas-recodificacion.ts` y `reglas-bridge-recodificacion.ts` |

Otros hallazgos: «Total de cintas $137.93» en el resumen del pedido 5 era el cargo de recodificación (el NT
lo recibió bien como digitalización); la tira todavía sube de lugar un logotipo «de otra prenda» al adoptarlo;
en el resumen el encabezado del tamaño dice «3 POSICIONES» con 2 filas; la búsqueda no encuentra
«pantalon» (no hay pantalones con foto: correcto).

---

## Pedidos 7 a 15

| #   | Folio    | Cliente            | Prendas                                                  | Logos                                        | Herramientas                                                                  | Resultado NT                                                                                                                                            |
| --- | -------- | ------------------ | -------------------------------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 7   | PB 10611 | EPR000106NW6       | camisa mezclilla (52 ext.), polo gris (2L)               | PB471 (LN22722 ya recodificado aquí), 04, 01 | logotipo existente, aviso de fuera de límite, factura                         | coherente; **PB471 ahora Grande LG001B** (arreglo 15 verificado)                                                                                        |
| 8   | PB 10612 | PÚBLICO EN GENERAL | camisa oxford, polo azul rey                             | 02, 07                                       | aviso «no alcanza» en la espalda (canesú)                                     | coherente; arreglo 14 verificado                                                                                                                        |
| 9   | PB 10613 | EQPRUEBAS          | bata 3/4 (MEDIO MAYOREO), filipina ultra light           | 03, 06, 01                                   | 3 logos en una prenda, pago total                                             | coherente; MEDIO MAYOREO $34.48 / $105.17                                                                                                               |
| 10  | PB 10614 | EPR000106NW6-CI    | camisa ejecutiva y chamarra (DISTRIBUIDOR), chaleco      | 05, 04                                       | manga derecha, espalda Grande                                                 | coherente                                                                                                                                               |
| 11  | PB 10618 | EPR000106NW6-N     | **80 piezas**: 60 polos negro (DISTRIBUIDOR) + 20 gorras | 06, 02                                       | volumen                                                                       | coherente; 140 bordados, $18,479.57, envío 7.1 s, pedido armado en 2.8 min                                                                              |
| 12  | PB 10615 | PÚBLICO EN GENERAL | blusa, camisa mezclilla                                  | 04, 05                                       | menos de $3,000 → pago total obligatorio                                      | coherente                                                                                                                                               |
| 13  | PB 10616 | CLIENPRUEBPLATA    | overol, sudadera                                         | 03, 07, 06                                   | 3 logos, espalda Grande                                                       | coherente (ver «espalda del overol»)                                                                                                                    |
| 14  | PB 10617 | QUIPODEPRUEBAS     | polo dama (MEDIO MAYOREO), bata corta                    | 01, 02                                       | factura                                                                       | coherente                                                                                                                                               |
| 15  | PB 10619 | EQPRUEBAS          | polo vino, camisa, filipina                              | 07, 05                                       | **Pedido Fast, nota para el taller, «Aplicar logotipo a todas las familias»** | coherente; la nota llegó a `pvlogoobserv`; las familias recibieron su posición equivalente; el Fast llegó (`pvpedidos.paquete = 'S'`; también PB 10620) |

| #   | Qué pasaba                                 | Causa                                                              | Arreglo                                                             |
| --- | ------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------- |
| 16  | «polo vino» no encontraba nada (sí «vino») | La búsqueda exigía la frase literal y el ERP escribe «CAB-VINO-CH» | Cada palabra basta con que esté en algún campo (`Paso2Prendas.tsx`) |

**Cerrada el 2026-11-04 (Diego):** el escalón cobrado ya sale de la medida con la regla del NT
(`escalonCobrado`, `src/lib/escalon-cobrado.ts`; ver `docs/DEFINIDO-POR-DIEGO.md`, 2026-11-04). Lo que
sigue es el registro de cómo estaba.

**Diferencia conocida (decisión de Diego del 16-oct, reemplazada el 2026-11-04):** el escalón se clasifica por las
tarjetas de la posición, no por la regla del NT de escritorio (`ManualMedidasEditor`: ≤ 13 cm Chico,
≤ 20 Mediano, > 20 Grande). Hoy salieron logos de 9 cm cobrados Mediano (PB457, PB464, PB465) que el NT
de escritorio cobraría Chico, y en el overol la espalda más usada tiene tarjetas de pecho (11 cm → Grande,
PB490).

**Más hallazgos:** logos reutilizados heredan la medida de la otra prenda (SUPER COOL quedó a 3.5 cm en una
manga por venir del canesú); sin aviso de tamaño mínimo legible (Kingston a 5.4 × 1.4 cm en una manga);
un logotipo usado a dos medidas (polo 9 cm, gorra 8.3 cm) viaja con una sola medida al NT; la observación
obligatoria de la recodificación la arma el SP y `Spu_SolLogGeneraRecodificacion` del NT no la guarda en
`pvlogoobserv` (PB471 quedó vacía: comportamiento del NT); la miniatura de PB471 da 404 en el
blob de Azure; el polo negro no ofrece la talla 0M (sin precio en IV00108); la búsqueda pagina de 8 en 8.

---

## Pedidos 16 a 23

| #   | Folio    | Cliente            | Prendas                                       | Logos                  | Herramientas                           | Resultado NT                                                       |
| --- | -------- | ------------------ | --------------------------------------------- | ---------------------- | -------------------------------------- | ------------------------------------------------------------------ |
| 16  | PB 10620 | CLIENPRUEBPLATA    | polo dama rosa                                | 02, 04                 | Pedido Fast sin «aplicar a todas»      | coherente; `paquete = 'S'`                                         |
| 17  | PB 10621 | EPR000106NW6-1     | overol s/cinta (DISTRIBUIDOR), gorra          | 01, 06, 03             | 3 logos, medida libre en gorra         | coherente (técnica de gorra pendiente)                             |
| 18  | PB 10622 | PÚBLICO EN GENERAL | chamarra rompevientos, sudadera               | 05, 07                 | espalda Grande                         | coherente                                                          |
| 19  | PB 10623 | QUIPODEPRUEBAS     | blusa (4L), camisa oxford, ambas DISTRIBUIDOR | 06, 05, 02             | factura                                | coherente; destapó el encabezado (ver 17)                          |
| 20  | PB 10624 | EPR000106NW6-N     | polo vino, camisa oxford (DISTRIBUIDOR)       | 03, 06                 | búsqueda «polo vino» / «camisa oxford» | coherente; arreglos 16 y 17 verificados                            |
| 21  | PB 10625 | EQPRUEBAS          | polo                                          | texto «UNITAM PRUEBAS» | **texto bordado** (letra 14, color 76) | kit LG006A $31.90 y `pvpednombre` correctos                        |
| 22  | PB 10626 | EQPRUEBAS          | repetición de PB 10605                        | PB453–455 existentes   | **«Comprar otra vez»**                 | sin digitalizaciones, PERO cobró una recodificación falsa (ver 18) |
| 23  | PB 10627 | EQPRUEBAS          | repetición de PB 10619                        | PB496–497 existentes   | «Comprar otra vez» tras el arreglo     | coherente: mismas claves, sin cargos; arreglo 18 verificado        |

| #   | Qué pasaba                                                                                                                          | Causa                                                                                                             | Arreglo                                                                                                                                                 |
| --- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 17  | Con todas las partidas en DISTRIBUIDOR el encabezado salía DISTRIBUID                                                               | Se tomaba la lista de las prendas                                                                                 | El encabezado lleva siempre la lista del pedido: el NT vivo lo hace en 2,459 de 2,494 pedidos así. Eval en `reglas-pedido-pv.ts`                        |
| 18  | «Comprar otra vez» sin tocar nada cobró una recodificación y dio clave nueva (PB453 → PB510); el cargo salía como «Total de cintas» | La medida SUGERIDA por el sistema contaba como «medida escrita a mano»; el resumen no nombra las recodificaciones | La sugerida no es cambio (`recodificacion-por-cambio.ts`, eval); la diferencia se nombra con el texto de la recodificación (`presentacion-de-cobro.ts`) |

Otros: el panel de tamaño enseña «$38.79 · LG001A» para un texto que se cobra $31.90; «Comprar otra vez» repite
el aviso «confirma la técnica» por cada talla.

---

## Resumen del entrenamiento

- **23 pedidos de prueba en PRUEBAS: PB 10605 a PB 10627** (uno, PB 10606, rehecho tras perderse al recargar),
  10 clientes/listas distintas (MENUDEO, MEDIO MAYOREO, DISTRIBUIDOR, prioridad 0 y 20, con y sin régimen),
  12 familias, los 7 logotipos de entrenamiento + 3 del ERP (recodificación, ya recodificado, «Comprar otra
  vez»), texto bordado, 75 logotipos nuevos dados de alta (PB453–PB510) con imagen.
- **Velocidad:** el envío al NT tarda 4–16 s; un pedido completo con el conductor, 2–4 min; el de 80 piezas,
  2.8 min.
- **18 errores corregidos y desplegados**, cada uno con su eval o e2e (tabla de cada sección).
- **Verificación automática:** `scripts/entrenamiento/leer-nt.ts <folio>` revisa subtotal = prendas +
  bordados, que el alta del logotipo diga el mismo escalón y clave que el kit, la técnica de gorra y la imagen.

### Para decidir (Diego)

1. **Técnica de la gorra:** el NT usa «Gorra» (LG014A, tamaño = Frente/Costado); la plataforma manda «Bordado
   dry action» / LG001A (mismo precio). Cambiarlo toca la técnica por omisión.
2. **Escalón por tarjetas vs. regla del NT** (tu decisión del 16-oct): 9 cm en pecho se cobra Mediano; el NT de
   escritorio lo cobraría Chico (≤ 13 cm). En espaldas pequeñas (canesú de camisa, overol) las tarjetas son de
   pecho y un logo de 11 cm se cobra Grande.
3. **Resiliencia:** un pedido levantado cuyo envío falla se pierde al recargar; un deploy en horario rompe las
   tablets abiertas (activar _Skew Protection_ o desplegar fuera de horario).

### Pendientes técnicos (sin arreglar)

- Recortes automáticos imperfectos en 4 de 7 fotos reales (Kingston pierde «TECHNOLOGY», Svetia arrastra la
  bolsa, Venado pierde la cornamenta blanca, Kinenergy adelgaza el blanco); «Recortar o girar» no deja
  recuperar lo perdido porque enseña la imagen ya limpia.
- Escala de la vista previa en familias con calibración propia (blusa, camisa, gorra) sigue chica.
- HD local: el backend WebGPU de onnxruntime lanza un error sin atrapar (`reading 'Xe'`).
- Bienvenida, ficha y 4.1 con botones cortados a 1536×730; textos de fila «cliente» en lugar del logotipo.

---

## Plan de los 23 pedidos

Cada pedido cambia de cliente, lista, familias y herramienta, para que el estrés cubra el
flujo entero. Logotipos: 01 Kingston · 02 Svetia · 03 Kinenergy (bordado, girado 75°) ·
04 Gorila · 05 Venado con luna · 06 Burger King · 07 SUPER COOL!

| #    | Cliente (lista)                          | Prendas                     | Logos          | Lo que se prueba                                                                                                                                                |
| ---- | ---------------------------------------- | --------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | EQPRUEBAS (MENUDEO)                      | polo, gorra, camisa         | 01 04 06       | tallas extendidas, «Aplicar personalización», anticipo 50 %                                                                                                     |
| 2    | EPR000106NW6-N (DISTRIBUIDOR)            | blusa, bata, gorra          | 02 03 05       | lista distribuidor, mangas, pecho derecho, pago total, factura                                                                                                  |
| 3    | CLIENPRUEBPLATA (MENUDEO)                | playera, overol             | 07 01          | espalda Grande, medida libre, nota para el taller                                                                                                               |
| 4    | QUIPODEPRUEBAS (MENUDEO preferida)       | filipina, pantalón          | 05 06 04       | pierna/bolsa, texto bordado                                                                                                                                     |
| 5    | EPR000106NW6 (DISTRIBUIDOR, sin régimen) | chamarra, polo              | 03 07          | recodificación de un logo del índice + logo nuevo                                                                                                               |
| 6–23 | rotación                                 | todas las familias con foto | 2–3 por pedido | lo que vaya saliendo: repetir lo que falló, Pedido Fast, cambiar lista por prenda, quitar arte y deshacer, «Aplicar a todas las familias», volumen (50+ piezas) |

---

## Ronda del 28-oct · 5 pedidos con los cambios del día (PB 10628–10632)

Conductor al día con el flujo del 28-oct: sin pantalla de cobro, «Levantar» bajo la firma y tela de muestra sola.
Logotipos de la carpeta demo de Diego (`h.rutaDelLogo("demo:<archivo>")`). Cada pedido hace además una ida y
vuelta (`navegar`): abre y cierra el carrito del encabezado, «Regresar un paso» y vuelta al catálogo con el carrito
intacto, y recorre los sub-pasos del cierre adelante y atrás.

| #   | Folio    | Cliente                                                              | Prendas              | Logos (demo)     | Resultado en el NT                               |
| --- | -------- | -------------------------------------------------------------------- | -------------------- | ---------------- | ------------------------------------------------ |
| 24  | PB 10628 | EQPRUEBAS (existente, MENUDEO)                                       | polo 5, gorra 4      | Bimbo, Starbucks | coherente · $2,253.97 · PB511–512                |
| 25  | PB 10629 | EPR000106NW6-N (existente, DISTRIBUIDOR)                             | camisa 4, filipina 3 | KFC, New Balance | coherente · $3,655.98 · PB513–514                |
| 26  | PB 10630 | CLIENPRUEBPLATA (existente)                                          | polo 8, blusa 2      | NIVEA, Coca-Cola | coherente · $3,193.97 · PB515–516                |
| 27  | PB 10631 | **nuevo** PRUEBPLATAALTA (mostrador)                                 | polo 3               | NASA             | coherente · $811.00 · alta real en el NT · PB517 |
| 28  | PB 10632 | **nuevo** PRUEBPLATAFACTU (factura, RFC PPF2810287A1, 601, CP 89000) | camisa 2, bata 2     | Tostitos, LG     | coherente · $2,309.98 · alta real · PB518–519    |

Ida y vuelta: sin pérdidas en los 5 (carrito igual antes y después; «Regresar un paso» lleva a la credencial del
registrado, a «¿Lleva factura?» del nuevo de mostrador y al régimen del nuevo con factura).

**Lo que pasó:**

- **VPN y Wi-Fi de la oficina chocan.** Con la laptop en la red de la oficina (172.16.x.x) y la VPN conectada, la ruta
  al SQL se va por la VPN y no llega («ERP sin conexión»). Se resolvió desconectando la VPN; el bridge se reinició
  para soltar la conexión vieja. Lo detecta la salud del puente remoto (`conflicto-de-rutas`).
- **Alta del cliente nuevo: «Timeout 60000 ms» (pedido 27).** El SQL del ERP estaba bloqueado por un reporte de otra
  PC (`DISTRIBUCION8`, `Usp_pvuObtieneResumen`, sesión 258) que retenía inserciones de timbrado de las sucursales. El
  cliente no quedó a medias; «Reintentar» con la misma llave lo dio de alta sin duplicar.
- Gorra: las filas de pecho copiadas del catálogo y el frente como «Frente centrado» siguen (pendiente conocido).
  Técnica de gorra «Bordado dry action» en vez de «Gorra»: sigue pendiente de decisión.
- Camisa oxford: la «Espalda» del ERP está bajo el cuello (máx. 4.7 cm); la app avisa «no alcanza Grande». Correcto.
- 503 `SERVICIO_NO_CONFIGURADO` en cada «Levantar»: esperado (sin Supabase por orden; el pedido viaja por el buzón).

Clientes creados hoy en PRUEBAS (para borrar al final de las pruebas): PRUEBPLATAALTA, PRUEBPLATAFACTU.
