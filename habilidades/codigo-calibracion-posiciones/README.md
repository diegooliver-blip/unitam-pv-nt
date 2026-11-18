# codigo-calibracion-posiciones · dónde cae cada logotipo en cada modelo

Orden de Diego (2026-11-18): «desarrolles un sistema de traducción entre esas coordenadas [del dibujo
del NT] y las asignes completa y correctamente en las posiciones de nuestras fotos … una vez que lo
termines, guarda todo el código aparte, sólo el código que te permite ajustar y calibrar las posiciones
de los logos, de todas las camisas y modelos disponibles».

## Qué hace

1. **Lee el ERP** (sólo SELECT): las 898 regiones de `pvuRegionPrenda` (PoscTop/PoscLeft) sobre los
   dibujos `GruposSolicitud/{Clase}/{vista}.jpg` del NT, qué clave cae en qué región, el nivel de cada
   clave según su descripción (cuello, canesú, centro, baja; cm al cuello/bastilla/hombro/puño) y la
   principal de cada zona por tipo de prenda (la más usada en 6 meses).
2. **Deshace el zoom del NT** (óvalo en (L−103, T+10) sobre el PictureBox reescalado a 426×315.25)
   y obtiene el punto en px del dibujo.
3. **Mide la silueta** del dibujo y de cada foto (cuello, hombros, axilas, bastilla, mangas).
4. **Traduce**: torso en (u = distancia al eje / medio ancho de hombros, v = cuello→bastilla), manga
   en (a lo largo hombro→puño, a lo ancho); lo lleva a la caja 3:4 de cada foto y lo afina con los cm
   de la descripción a escala del torso medido.
5. **Genera** `src/lib/calibracion-por-clave.generado.ts` (modelo × clave × vista) y la app dibuja
   cada clave en SU punto; «Aplicar a todas» respeta parte, lado y nivel del origen.
   Lo que no se lee con confianza queda como hueco con motivo, nunca en un punto genérico.

La talla no mueve el punto: el ERP no tiene medidas de prenda por talla (sólo el tamaño máximo).

## Cómo se usa

```sh
# ¿El código de la calibración sigue siendo la versión guardada?
node habilidades/codigo-calibracion-posiciones/copia.mjs verificar

# Recalibrar todo (ERP vivo para los dos primeros):
npx tsx scripts/calibrar-modelos/nt/exportar-dibujos-nt.ts      # regiones + dibujos del NT
npx tsx datos-reales/derivados/exportar-nivel-de-la-posicion.ts # nivel de cada clave
npx tsx scripts/generar-principales-por-tipo.ts                  # principales por tipo
npx tsx scripts/calibrar-modelos/landmarks-fotos.ts              # siluetas de las fotos
npx tsx scripts/calibrar-modelos/generar-por-clave.ts            # la tabla por clave

# Las pruebas que la fijan
npx tsx evals/datos/reglas-calibracion-por-clave.ts

# Algo se rompió: regresar a la versión guardada
node habilidades/codigo-calibracion-posiciones/copia.mjs restaurar
#   (o desde git: git checkout calibracion-funciona-<fecha> -- <ruta>)

# Se mejoró y se comprobó: guardar la nueva versión
node habilidades/codigo-calibracion-posiciones/copia.mjs guardar
```

Los dibujos del NT (`datos-reales/derivados/nt-dibujos/**/*.jpg`, ~35 MB) no se versionan: los baja
`exportar-dibujos-nt.ts` desde `http://172.16.0.17/POS/ImagenesPrendas/prendas/GruposSolicitud/`.
Sí se versionan sus referencias medidas (`nt-dibujos/landmarks.json`).

## Regla para mejorarlo

Una mejora entra sólo con una prueba que falla antes y pasa después, `reglas-calibracion-por-clave.ts`
sin regresión y una hoja de contacto revisada a ojo. Luego se guarda la nueva versión y se etiqueta.
