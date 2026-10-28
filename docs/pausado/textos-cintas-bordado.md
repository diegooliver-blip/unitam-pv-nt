# En pausa: textos, cintas reflejantes, bordado cosido y calibración (28-oct-2026)

**Estado:** pausado por orden de Dirección (Diego, 2026-10-28: «aún no quieren aplicado
todo lo de cintas y textos… regresa el estado a como estaba antes… ni restricciones ni
botones ni nada de nada»). `main` y producción quedan exactamente en `340cd0dd`.

**Dónde está el avance:** rama `pausa/textos-cintas-bordado`, un solo commit encima de
`340cd0dd`. Para retomarlo:

```sh
git fetch origin
git switch pausa/textos-cintas-bordado   # ver el avance tal cual quedó
git rebase main                          # traerlo al día antes de seguir
```

Nada de esto pasó la verificación final: es trabajo a medias, con los defectos
conocidos listados abajo. No se despliega sin corregirlos y sin correr la batería e2e.

## Lo que pidió Diego (pedido original)

1. Calibrar bien los logotipos en overoles, hotelería y hospital.
2. Textos con TODAS las reglas del ERP.
3. En la pantalla del QR / base / computadora, preguntar primero, animado,
   «Logotipo · Texto · Cinta». Texto abre ahí el editor de texto; Logotipo sigue el
   flujo actual.
4. Miniaturas de textos y cintas al final del pedido, como las de logotipos.
5. Cintas reflejantes investigadas a fondo (posiciones, piezas, modelos, tallas),
   aplicadas y visibles en la prenda.
6. Bordado 3D muy real (relieve, puntadas, pegado a la prenda), con animación al tocar
   «Generar bordado personalizado».

## Lo que quedó hecho en la rama

### Calibración
- Las regiones «Pantalón…» van a la fila del pantalón (`SIN_FOTO_DEL_PANTALON`,
  `mapa-de-posiciones.ts`).
- Juego quirúrgico JQHSCBAB* con medida propia.
- Espalda de las filipinas FICSCC0L2808U y FICSCVUL28C9U.
- La bata BACSCC0D03R6D queda sin foto de espalda.
- Archivos: `calibracion-de-dibujo.ts`, `calibracion-por-modelo.generado.ts`,
  `scripts/calibrar-modelos/generar.ts`,
  `medidas/regiones-correcciones-calibracion.json`,
  eval `reglas-calibracion-juego-y-camarista.ts`,
  e2e `calibracion-juego-y-camarista.spec.ts`.

### Compuerta Logotipo · Texto · Cinta
- `paso3/QueVaEnLaPosicion.tsx` + `que-va.css`, montada en `Editor.tsx`.
- Texto abre el editor de texto (`TextoCompleto.tsx`), con reglas en
  `erp/textos-bordados.ts`.

### Cintas reflejantes
- Catálogo `src/lib/cintas.ts`: 271 SKU de la clase CINTAS de la lista de precios, con
  posición y color.
- La elegibilidad por prenda y el trazo sobre la foto son **inferidos** y van con
  `MarcaDemo`.
- `CintaEnLaPosicion.tsx` (elegir) y `erp/CintaEnLaPrenda.tsx` (dibujo).
- Datos: `Partida.cintas` y `costoCintasDe` en `calculo.ts`; en el servidor,
  `contrato.ts` y `calcular.ts`.
- Eval `reglas-cintas.ts`.

### Miniaturas
- `cierre/MiniDePersonalizacion.tsx` (`MiniDeTexto` / `MiniDeCinta`).
- Montadas en `HojaDelPedido.tsx`, `hoja-del-pedido.ts` y
  `PersonalizacionesDeLaPrenda.tsx`.

### Bordado cosido
- Animación color por color en `BordadoRealista.tsx`, `bordado-realista.ts`,
  `Modelado.tsx` y `cosido.css`.
- Se dispara con `marcarCosido()` en `Paso3Bordado.tsx`.
- Luz de la tela en `src/lib/bordado-realista/`.
- e2e `v68-bordado-cosido.spec.ts`.

### Pruebas nuevas
- e2e `v72-texto-y-cintas.spec.ts`.
- Eval `reglas-textos.ts`.
- Helpers nuevos en `e2e/entrar.ts`.

## Defectos conocidos (revisión adversarial, sin corregir)

### Calibración
- La bolsa del JQHSCBAB está corrida (la real queda en x ≈ 60.5–77 %).
- Overol OVISMLCA6810C: el obstáculo reflejante no cubre la cinta (y ≈ 32–36 %) y los
  puños se salen (y 74).
- Faltan medir el resto de overoles y prendas de hospital.
- `tieneFoto` hace una búsqueda lineal.

### Bordado
- La animación arranca en el toque, no cuando el bordado está listo, y casi no se ve.
- El visor de 4 vistas no cose.
- El motor corre dos veces por la dependencia de `estadoTela`.
- El e2e no ejercita la animación (`reducedMotion: "reduce"`).
- **No hay relieve 3D todavía.**

### Compuerta
- Logotipo queda elegido por omisión. Diego lo pidió estricta: primero solo las tres
  opciones.
- `PanelDeQueVa` con `key` desmonta `<Logo>` y se pierde el estado del flujo de
  logotipos.
- Se renombró «Un texto» y eso rompe 8 specs. Si la compuerta es estricta, hay que
  actualizar los ~46 specs con los helpers `elegirLogotipo` / `elegirTexto`.

### Cintas
- **Doble cobro:** `presentacion-de-cobro.ts` (`sumarLineas`). La hoja del pedido
  enseña 129.30 contra 64.65.
- `presentacion-de-cobro` no filtra la clase CINTAS.
- La cinta no pone almPT ni dirección (`partidas.ts` `soloDeAlmPt`, `armar.ts:306`).
- La cinta no viaja al NT/PV (pCintas, pvpedcintas).
- El servidor no aplica las reglas de cinta: modelos sin cinta, dos cintas en la misma
  posición.
- A un overol se le ofrecen cintas de bata.
- Los colores de la cinta en el dibujo no salen de `tokens.css`.

### Textos
- Faltan los pendientes 1–10 de las reglas de texto del ERP.

## Huecos de datos (no se rellenan a ojo)

- **Qué cinta va en qué prenda y en qué posición.** Viene de la vista del ERP; falta
  correr:
  `SELECT ITMCLSCD, ITEMNMBR, ITEMDESC, ITMSHNAM, Posic FROM UNITA..zviCintas ORDER BY ITMCLSCD, Posic`
- **Medidas de rodilla y sisa por modelo**, para trazar la cinta sobre la foto.
- **Fotos faltantes:** no hay foto del pantalón del juego quirúrgico ni del camarista.
- **La tela no influye en las posiciones del ERP.**

## Cómo se pensaba cerrar

1. Corregir los defectos de arriba.
2. Un solo build y luego tsc, eslint, la batería e2e completa y los evals.
3. Agregar las entradas en `DEFINIDO-POR-DIEGO.md` y `roadmap.json`.
4. Desplegar.
