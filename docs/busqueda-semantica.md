# Búsqueda semántica del catálogo (v45)

Pedido de Diego (30-nov): «integra Hugging Face si es útil, que se sienta una página construida con
experiencia». El buscador del catálogo entiende cómo habla la colaboradora: «uniforme de cocina»,
«bata de laboratorio», «overol con reflejante», «plaera».

## Cómo funciona

Tres capas; **la búsqueda de texto de hoy sigue mandando** (`src/lib/busqueda-semantica.ts`):

1. **Texto (la de siempre)**: SKU, descripción, color, material, manga, palabra por palabra. Lo que
   encuentra va primero, siempre. Con una sola palabra («polo») su orden no cambia (lo más vendido).
2. **Dedo y abreviaturas del ERP** (en la tablet, sin red): «plaera» → playera por distancia de edición
   (Damerau, 1 error hasta 5 letras, 2 desde 6) contra el vocabulario del catálogo; «pantalon» encuentra
   `PANT IND`, «reflejante» encuentra `C/CINT REF` (las abreviaturas se despliegan: `desplegarAbreviaturas`);
   plurales («botas» → bota) y 8 sinónimos de mostrador (`SINONIMOS`: cachucha, delantal, short…).
   La pantalla dice «Buscando **playera** (escribiste plaera)».
3. **Significado** (servidor): el embedding de la consulta contra el de cada prenda. Rescata lo que el
   texto no encuentra («uniforme de cocina» → filipinas, mandiles, gorro chef) y, con 2 palabras o más,
   desempata el orden de las coincidencias de texto. La pantalla dice «Sin coincidencia exacta: las más
   parecidas a lo que escribiste» o «Al final, N parecidas».

La tablet pide el significado 150 ms después de la última tecla (`busqueda-semantica-cliente.ts`) y sólo
espera 300 ms; si tarda, falla o el servidor no lo tiene, se queda la búsqueda de texto (capas 1 y 2). Lo
que encontró sólo la corrección o el significado nunca se abre solo (el «resultado único se abre» sigue
siendo sólo para coincidencias de texto).

## Modelo

| | |
|---|---|
| Original | [`intfloat/multilingual-e5-small`](https://huggingface.co/intfloat/multilingual-e5-small), ONNX int8 de [`Xenova/multilingual-e5-small`](https://huggingface.co/Xenova/multilingual-e5-small) (revisión `761b726d`) |
| Licencia | **MIT** (uso comercial permitido) |
| Tamaño original | 118 MB (int8, 250 037 tokens de 100 idiomas) |
| **Tamaño en el proyecto** | **35.3 MB** + tokenizer 1.5 MB (`modelos/embeddings/e5-small-es/`) |
| Poda | vocabulario de 250 002 → 33 808 tokens: los que salen al tokenizar 50 000 palabras de español, 50 000 de inglés ([FrequencyWords](https://github.com/hermitdave/FrequencyWords), sólo para elegir tokens; no viaja) y todo el catálogo. Las 12 capas no se tocan; una palabra de esas listas se tokeniza igual que antes, y las 40 consultas dan **el mismo resultado** con el modelo podado que con el original. |
| Corre en | servidor Node, CPU, `@huggingface/transformers` 4.3.2 + `onnxruntime-node` 1.30. Nunca en la tablet. |
| Índice | `modelos/embeddings/indice-catalogo.json`: 593 prendas × 384, int8 por renglón (318 KB) |

Se probó también `paraphrase-multilingual-MiniLM-L12-v2` (Apache-2.0, mismo tamaño): 67.5–70 % de precisión@5
contra 85.5 % de E5 en la misma prueba. Se quedó E5.

Comandos:

```sh
npm run modelo:embeddings     # UNA vez: baja el modelo (internet + Python con onnx), lo poda, lo deja en modelos/
npm run catalogo:embeddings   # cada vez que cambie el catálogo: recalcula el índice (sin red, ~4 s)
npm run datos:probar:busqueda-semantica   # reglas + la medición de abajo
```

`modelos/embeddings/` se sube a git y la compilación lo copia junto a `.output/server/index.mjs`
(`vite.config.ts`): **el servidor de IIS no necesita internet**. La compilación también deja sólo los
binarios de onnxruntime de la plataforma donde se compila (win32/x64, 64 MB, en vez de 288 MB).

## Medición (40 consultas de mostrador, `evals/datos/consultas-de-mostrador.ts`)

Precisión@5 = de las 5 primeras, cuántas son la prenda esperada. Acierto@5 = al menos una.

| Búsqueda | Precisión@5 | Acierto@5 |
|---|---:|---:|
| Hoy (texto, v44) | 18.5 % | 25.0 % |
| Texto + dedo + abreviaturas (sin modelo; lo que queda si el servidor no contesta) | 74.5 % | 85.0 % |
| **Híbrida (con el modelo)** | **85.5 %** | **97.5 %** |
| Híbrida sin la lista de sinónimos | 79.5 % | 90.0 % |

Por tipo (precisión@5, hoy → híbrida): con palabras del catálogo 70 → 90 %; palabras completas donde el
ERP abrevia 4 → 88 %; para qué es («uniforme de cocina») 0 → 76 %; errores de dedo 0 → 97 %. Ninguna
consulta que hoy funcionaba empeora (lo verifica el eval).

Lo que todavía falla: «overol antiflama» (el ERP dice IGNIFUGA; el modelo no los relaciona) y «uniforme
medico» (la corrección de dedo propone MEDIO MANDIL primero; las de hospital vienen detrás).

## Latencias medidas (laptop de trabajo, CPU)

| | |
|---|---|
| Consulta (embedding + 593 cosenos) | p50 4.7 ms · p95 7.0 ms (meta < 60 ms) |
| Ida y vuelta del navegador al servidor (`buscarPrendasPorSignificado`) | p50 8.0 ms · p95 12.0 ms |
| Carga del modelo al arrancar | 0.76–1.2 s, en segundo plano con la primera petición (`src/server.ts`) |
| Índice completo (`catalogo:embeddings`) | ~2.4 s |

## Vercel

**Apagada en Vercel; en Vercel queda la búsqueda de texto + dedo + abreviaturas** (74.5 %). Con `VERCEL=1`
la compilación no traza onnxruntime-node ni transformers.js y no copia el modelo, y el servidor contesta
`disponible: false` (la tablet deja de preguntar en la sesión). Por qué: la función cargaría ~45 MB de
binario de onnxruntime para Linux + 36 MB del modelo, y cada arranque en frío sumaría ~1 s de carga del
modelo, más que la paciencia de 300 ms del buscador: en Vercel la mayoría de las primeras búsquedas de
cada instancia saldrían sin significado. El tamaño (≈ 90 MB) sí cabría; no se desplegó para medirlo allá.
Para probarla ahí: quitar la exclusión en `vite.config.ts` y poner `BUSQUEDA_SEMANTICA=1`.

## Límites

- `buscarPrendasPorSignificado`: 240/min por actor (`limites.ts`), entrada ≤ 80 caracteres, devuelve
  ≤ 160 pares [sku, coseno] desde 0.72.
- Los modelos que sólo existen en el ERP vivo (`catalogo-vivo.ts`, `delErp`) no están en el índice: se
  encuentran por texto. 68 prendas sin nombre en el ERP (la descripción es su modelo) entran al índice
  sólo con su familia («Playeras»); no se les inventa nombre.
