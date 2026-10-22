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
