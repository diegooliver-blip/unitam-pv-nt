# Fotos reales para el pre-análisis

Aquí se ponen fotos de logotipos **tal como llegan a mostrador** (WhatsApp, cámara del
celular, capturas) para medir el pre-análisis contra casos de verdad, no sólo contra el
banco sintético de `../fotos-malas/`.

**Nada de esta carpeta entra al repo** (ver `.gitignore`): el logotipo de un cliente es
un dato de un tercero. Las fotos viven sólo en la máquina de quien evalúa.

## Cómo agregar una foto

1. Copia la foto aquí: `.jpg`, `.jpeg`, `.png` o `.webp` (HEIC no: conviértela antes).
2. Opcional, pero es lo que la vuelve medible: un `.json` con el mismo nombre.

   ```json
   { "esperado": "recupera", "caja": { "x": 412, "y": 300, "ancho": 780, "alto": 210 } }
   ```

   - `esperado`: `"recupera"` si una persona puede ver el logotipo completo y nítido en
     la foto; `"rechaza"` si no (movida, cortada, diminuta, tapada por un reflejo).
   - `caja`: el rectángulo del logotipo en píxeles de la foto original (se saca con
     cualquier visor que muestre coordenadas). Con ella se reporta el IoU.

## Cómo correr la evaluación

```sh
npx tsx evals/datos/reglas-vector-fotos-malas.ts            # banco sintético + fotos reales
npx tsx evals/datos/reglas-vector-fotos-malas.ts --guardar  # y escribe <foto>.preanalisis.png aquí
```

Por cada foto imprime el veredicto (`apta`, `con-reservas`, `volver-a-tomar`), la
confianza, el ancho del borde (nitidez), el tamaño del logotipo en la foto, el IoU si
hay `caja`, y lo que habría que volver a tomar. Una foto con `esperado` que no se
cumple cuenta como falla.

Los umbrales del pre-análisis (`src/lib/vector/pre-analisis.ts`, sección 2) están
calibrados contra el banco sintético. Cuando haya una muestra real suficiente, se
recalibran contra ésta y se anota aquí con cuántas fotos.
