# Medir dónde va el logotipo en CADA foto de prenda (2026-10-21)

Diego: «que cada logotipo se ajuste o calibre correctamente a la prenda y a sus
coordenadas dependiendo de qué tipo de prenda, talla y tela es». Hasta hoy los
puntos de cuello, manga y puño se midieron sobre 2 fotos por familia y se
copiaban a todos los modelos: en la camisa de manga corta el puño caía en la
bastilla del cuerpo, en la blusa el cuello caía en la tapeta. Aquí se mide
cada silueta distinta en su propia foto.

## Coordenadas

Todo en **% de la caja 3:4** que enseña la pantalla (la foto 2:3 recortada al
centro). `x` = 0 a la izquierda de la foto, 100 a la derecha; `y` = 0 arriba,
100 abajo. Una décima basta (`43.5`). La rejilla las da directo:

```sh
npx tsx scripts/calibrar-modelos/rejilla.ts <foto> <salida.png>                 # rejilla cada 5 %
npx tsx scripts/calibrar-modelos/rejilla.ts <foto> <salida.png> --zoom 30,0,70,30  # zona, rejilla cada 1 %
```

`<foto>` es el nombre sin `.webp` (`CACSMC0A2203C-lado-der`). Las imágenes que
generes van a TU carpeta del scratchpad, nunca al repo.

**Lados**: «derecho / izquierdo» son de QUIEN USA la prenda. En la foto de
FRENTE su derecha queda a la IZQUIERDA de la foto. La foto `-lado-der` enseña
su manga derecha; `-lado-izq`, la izquierda.

## Qué medir, por vista

Cada punto es el CENTRO donde va el logotipo, sobre la tela de esa parte.
`ancho` = el ancho útil de tela en ese punto (lo que cabe sin salirse de esa
parte de la prenda, en % del ancho de la caja). `giro` = grados de rotación CSS
(positivo = sentido del reloj) para seguir la hoja del cuello; 0 si va derecho.

### `-frente`
```json
"CACSML0B5501C-frente": {
  "manga": "larga" | "corta" | "sin",
  "cuelloDer": { "x": 43.3, "y": 17.2, "ancho": 4.5, "giro": -16 },
  "cuelloIzq": { "x": 56.7, "y": 17.2, "ancho": 4.5, "giro": 16 },
  "mangaDer":  { "x": 11, "y": 38, "ancho": 7 },
  "mangaIzq":  { "x": 89, "y": 38, "ancho": 7 },
  "punoDer":   { "x": 9, "y": 85, "ancho": 5 },
  "punoIzq":   { "x": 91, "y": 85, "ancho": 5 },
  "nota": "opcional, una línea"
}
```
- **cuelloDer / cuelloIzq**: sobre la HOJA del cuello de ese lado, cerca del
  pico, sin tocar la tapeta, los botones ni el hueco del cuello. `giro` sigue el
  eje de la hoja (la hoja de la izquierda de la foto suele ir en negativo).
  Prenda sin hoja (cuello redondo, mao, V, sudadera): el punto sobre la tela
  justo debajo de la costura del cuello de ese lado, `giro` 0, y
  `"nota": "sin hoja"`. Si de plano no hay cuello visible: `null`.
- **mangaDer / mangaIzq**: la manga como se ve de frente (cuelga al costado).
  Centrado en el ancho de la manga; manga larga: a 1/5 del largo de la manga
  bajando de la costura del hombro; manga corta: a la mitad entre la costura
  del hombro y la bastilla de la manga. Sin manga (chaleco): `null`.
- **punoDer / punoIzq**: centro del puño (la banda del puño, arriba de la
  bastilla de la manga). Manga corta o sin manga: `null`.

### `-espalda`
```json
"CACSML0B5501C-espalda": { "cuelloAtras": { "x": 50, "y": 11, "ancho": 7 } }
```
- **cuelloAtras**: centrado, sobre la tela justo debajo de la costura del
  cuello (o del pie del cuello), sin tocar la etiqueta ni el cuello mismo.
  Sin cuello visible: `null`.

### `-lado-der` y `-lado-izq`
```json
"CACSMC0A2203C-lado-der": {
  "manga": "corta",
  "manga_pt": { "x": 51, "y": 24, "ancho": 12 },
  "puno": null
}
```
- **manga** (tipo): `larga` | `corta` | `sin`.
- **manga_pt**: la manga se ve de FRENTE en esta foto. Centrado en el ancho de
  la manga (no en el del cuerpo). Larga: a 1/5 del largo de la manga bajando de
  la costura del hombro. Corta: a la mitad entre costura del hombro y bastilla
  de la manga. `ancho` = ancho de la manga a esa altura. Sin manga: `null`.
- **puno**: centro de la banda del puño. Corta o sin manga: `null`.
  Si el puño no se ve en la foto (cortado por el encuadre): `null` y nota.

## Cómo trabajar (rápido: tienes 30 minutos)

1. Por cada foto de tu lote: una rejilla completa; zoom sólo donde haga falta
   (el cuello casi siempre: `--zoom 30,0,70,30`; manga/puño si dudas).
2. Escribe tu JSON en `scripts/calibrar-modelos/medidas/<tu-lote>.json` (una
   llave por foto, exactamente el nombre sin `.webp`). Escríbelo POCO A POCO
   (cada 5–10 fotos), para que lo hecho no se pierda si se acaba el tiempo.
3. Verifica cada 12 fotos con la hoja: 
   `npx tsx scripts/calibrar-modelos/verificar.ts scripts/calibrar-modelos/medidas/<tu-lote>.json <salida.jpg> foto1,foto2,...`
   Cada caja debe quedar ENTERA sobre la parte que dice (verde cuello, rojo
   manga, azul puño). Corrige lo que no.
4. No edites ningún otro archivo del repo. No corras la regresión.
5. Al terminar, reporta: cuántas fotos mediste, cuáles quedaron en `null` y por
   qué, y cualquier foto rara (prenda cortada, vista equivocada, foto vacía).

## Regiones completas, 2026-10-26

Diego: «que TODOS los bordados se calibren y que NO queden sobre las bolsas ni
sobre botones ni desalineados respecto a su familia». Cuello, manga y puño ya
están medidos (arriba). Ahora se miden **las demás zonas** de cada familia
(pecho, bolsas, espalda, pierna, gorra…) y **los obstáculos** de cada foto.

**Tu lote** es `lotes/regiones-<familia>-<n>.txt`. Cada renglón:
`<foto>  <clase>  <zona-1>, <zona-2>, …  (N fotos)`. Las zonas son las claves
que llenas, salidas de la familia en `src/lib/calibracion-de-dibujo.ts` (las
que el ERP ofrece; no agregues otras). Escribe en
`medidas/regiones-<familia>-<n>.json`:

```json
"CACSML0B5501C-frente": {
  "zonas": {
    "pecho-izquierdo": { "x": 66, "y": 30, "ancho": 12 },
    "bolsa-izquierda": { "x": 68, "y": 42, "ancho": 10 },
    "parte-baja-derecha": null
  },
  "obstaculos": [
    { "tipo": "bolsa",   "x0": 58, "y0": 33, "x1": 79, "y1": 50 },
    { "tipo": "botones", "x0": 47, "y0": 15, "x1": 53, "y1": 92 }
  ],
  "nota": "opcional"
}
```

- **zonas**: el CENTRO de la zona, `ancho` = el ancho útil de tela ahí (lo que
  cabe sin tocar un obstáculo ni salirse de esa parte). `giro` sólo si la parte
  va inclinada. `null` = este modelo no tiene esa parte (p. ej. sin bolsa): la
  pantalla dirá que no hay lugar, en vez de dibujarla en el aire.
  Lados de QUIEN USA la prenda (en el frente su derecha está a la IZQUIERDA de
  la foto; en la espalda, a la derecha).
- **Pecho**: sobre el pecho, al nivel de la bolsa pero FUERA de ella (arriba si
  la bolsa está en ese lado), sin tocar tapeta ni costura del canesú.
- **Bolsa** (`bolsa-*`): el logotipo va SOBRE la bolsa, centrado, sin tocar la
  cartera, el botón ni la costura de la orilla.
- **Bajo la bolsa / parte baja**: abajo de la bolsa, sobre el cuerpo, arriba de
  la bastilla.
- **Espalda**: centrada en x≈50; la alta bajo el canesú, la baja arriba de la
  bastilla o de la cinta.
- **Pierna** (overol): sobre el muslo, sin tocar bolsas ni rodilleras.
- **Gorra**: sobre el gajo que dice la zona, arriba de la visera, sin ojillos.
- **obstaculos**: caja `[x0,y0]–[x1,y1]` de TODO lo que no se borda encima y
  esté cerca de una zona: `bolsa`, `botones` (tapeta completa), `cierre`
  (también abertura/ajustador de gorra), `reflejante`, `costura` (canesú,
  costuras gruesas, ojillos), `etiqueta`, `visera`. Mídelos AUNQUE no los
  toques: así la regla los cuida en todos los colores del grupo.
- Pares derecho/izquierdo de la misma zona: misma `y` (±2.5 %).

**Comandos** (rejilla igual que arriba):

```sh
npx tsx scripts/calibrar-modelos/verificar.ts scripts/calibrar-modelos/medidas/regiones-<familia>-<n>.json <scratchpad>/hoja.jpg
```
Morado = zona, naranja = obstáculo. Si una zona tapa un obstáculo sale en
rojo grueso y el comando termina con error: corrígela. No corras `generar.ts`
ni edites otro archivo; eso lo hace quien junta los lotes:

```sh
npx tsx scripts/calibrar-modelos/generar.ts            # traslada a cada color del grupo (conserva lo ya generado)
npm run datos:probar:calibracion-sin-obstaculos        # tela + obstáculos + alineación
npx tsx scripts/calibrar-modelos/lotes-regiones.ts     # rehace los lotes si cambia grupos.json
```

Ejemplo terminado: `medidas/regiones-gorras-accesorios-1.json` (2 de 4 fotos).
