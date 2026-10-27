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

## Plan de los 23 pedidos

Cada pedido cambia de cliente, lista, familias y herramienta, para que el estrés cubra el
flujo entero. Logotipos: 01 Kingston · 02 Svetia · 03 Kinenergy (bordado, girado 75°) ·
04 Gorila · 05 Venado con luna · 06 Burger King · 07 SUPER COOL!

| # | Cliente (lista) | Prendas | Logos | Lo que se prueba |
| --- | --- | --- | --- | --- |
| 1 | EQPRUEBAS (MENUDEO) | polo, gorra, camisa | 01 04 06 | tallas extendidas, «Aplicar personalización», anticipo 50 % |
| 2 | EPR000106NW6-N (DISTRIBUIDOR) | blusa, bata, gorra | 02 03 05 | lista distribuidor, mangas, pecho derecho, pago total, factura |
| 3 | CLIENPRUEBPLATA (MENUDEO) | playera, overol | 07 01 | espalda Grande, medida libre, nota para el taller |
| 4 | QUIPODEPRUEBAS (MENUDEO preferida) | filipina, pantalón | 05 06 04 | pierna/bolsa, texto bordado |
| 5 | EPR000106NW6 (DISTRIBUIDOR, sin régimen) | chamarra, polo | 03 07 | recodificación de un logo del índice + logo nuevo |
| 6–23 | rotación | todas las familias con foto | 2–3 por pedido | lo que vaya saliendo: repetir lo que falló, Pedido Fast, cambiar lista por prenda, quitar arte y deshacer, «Aplicar a todas las familias», volumen (50+ piezas) |
