# codigo-funcion-recorte · la habilidad de recortar logotipos

Orden de Diego (2026-11-16): «estandariza ya lo de los logotipos … una vez que lo resuelvas guarda en
una carpeta aparte el código de eso, y cada vez que algo falle tengas ese código aparte para regresar
a lo que sí sirve … guárdalo como código-función-recorte, y lo iremos mejorando poco a poco».

## Qué hace

De la foto o el archivo que manda el cliente al logotipo recortado listo para bordar:

1. **Ubica el logotipo** en la foto (detector ONNX + localizador clásico; el recuadro sugerido de
   «Marca tu logotipo» encierra todas sus partes).
2. **Identifica el borde de afuera** del logotipo y **quita sólo lo que está afuera**: fondo es lo que
   está conectado al exterior. Todo lo de adentro se queda con sus píxeles originales (relleno blanco
   de escudos, rociadores, anillos, letras blancas sobre placa).
3. **Única excepción** (Diego, 2026-11-16): el hueco de una letra que tiene el color del fondo (A, R,
   O, D, la «e» de pepsi…) se vuelve transparente.
4. **Orilla suave** sin halo blanco (alfa con antialias en la franja de 1–2 px de la orilla); la
   máscara binaria sigue siendo la que se traza, se mide y se borda.
5. **Siempre igual**: la misma imagen da el mismo recorte, corrida tras corrida.

## Archivos

- `archivos.txt` — qué código forma la habilidad (el pipeline `src/lib/vector`, el recuadro, la
  máscara, el ajuste del ERP, la vía HD y las pruebas que lo fijan).
- `fuente/` — **la copia exacta** de ese código en la versión que funciona.
- `MANIFIESTO.json` — commit de origen, fecha y sha256 de cada archivo guardado.
- `huella-del-banco.json` — **cómo recorta** esa versión cada logotipo de la carpeta de
  entrenamiento (sha256 de la máscara por logotipo).
- `copia.mjs` — guardar / verificar / restaurar el código.
- `huella-del-banco.ts` — sacar o comparar la huella del banco.

Además, la etiqueta de git `recorte-funciona-<fecha>` marca el commit de la versión guardada.

## Cómo se usa

```sh
# ¿El código del recorte sigue siendo el que funciona?
node habilidades/codigo-funcion-recorte/copia.mjs verificar

# ¿Sigue recortando igual los logotipos de la carpeta? (tarda unos minutos)
npx tsx habilidades/codigo-funcion-recorte/huella-del-banco.ts

# Algo se rompió: regresar el código del recorte a la versión que funciona
node habilidades/codigo-funcion-recorte/copia.mjs restaurar
#   (o, completo desde git: git checkout recorte-funciona-<fecha> -- src/lib/vector …)

# Se mejoró el recorte y se comprobó (pruebas + compuerta + hoja de contacto): nueva versión
node habilidades/codigo-funcion-recorte/copia.mjs guardar
npx tsx habilidades/codigo-funcion-recorte/huella-del-banco.ts --guardar
```

## Regla para mejorarlo

Una mejora entra sólo si: tiene una prueba que falla antes y pasa después; la compuerta
`npx tsx evals/laboratorio/regresion.ts` no rompe nada que pasaba; y `huella-del-banco.ts` muestra
que sólo cambiaron los logotipos que se querían arreglar (revisados a ojo sobre azul marino y sobre
blanco). Luego se guarda la nueva versión y se etiqueta.
