# El formato real del arte de logotipo — medido, no supuesto

> Evidencia de campo sobre 210 archivos PNG reales, bajados del blob público de producción
> (`https://azureblobunitamadmin.blob.core.windows.net/unitamblobcontaineraz/<CLAVE>.png`,
> resuelto por `src/lib/logos-norte-url.ts`) el 2026-09-15/17. Contrato con las cifras
> completas y sus percentiles: `datos-reales/negocio/arte-logotipo-erp.json`. Pruebas de
> coherencia: `evals/datos/reglas-arte-logotipo.ts` (`npm run datos:probar:arte-logotipo`).
>
> Ningún PNG se guardó en el repo ni en disco de forma permanente: se descargaron a memoria,
> se midieron y se descartaron. Lo único que persiste aquí son las medidas agregadas.

---

## 1. Por qué existe este documento

`src/lib/estudio-logo.ts` entrega hoy JPEG aplanado sobre blanco, con el lado mayor topado a
350 px, dando por hecho que así es el arte que el ERP ya tiene guardado — ese número (350) sale
de `UscManualMedidas.cs:202` (`conocimiento/logotipo/00-REPORTE.md`, A.3). Nadie había bajado y
medido una muestra grande del arte real para confirmarlo o desmentirlo. Este documento es esa
medición.

## 2. Cómo se ve el arte que el ERP ya tiene

210 logotipos reales, elegidos por zancada sobre las 5 085 claves con arte publicado (de 26 859
en el catálogo), para no quedarse en un solo tramo del catálogo. Los 210 se descargaron y
midieron con éxito — cero fallas de descarga o de decodificación.

| Medida                 |  mín |  p10 |   p25 |   mediana |    p75 |    p90 |       máx |
| ---------------------- | ---: | ---: | ----: | --------: | -----: | -----: | --------: |
| Ancho (px)             |  156 |  303 |   654 | **1 440** |  2 450 |  5 231 | **8 787** |
| Alto (px)              |   69 |  164 |   294 |   **732** |  1 449 |  3 809 | **7 638** |
| Proporción ancho/alto  | 0.64 | 0.87 |  1.04 |      1.61 |   2.90 |   4.27 |     14.93 |
| % transparente         |    0 | 28.4 |  43.1 |  **58.1** |   70.6 |   87.5 |      99.5 |
| Colores RGB distintos  |   31 |  482 | 3 889 | **9 100** | 18 593 | 37 695 |   146 054 |
| % blanco opaco puro    |    0 |    0 |     0 |         0 |      0 |      0 |      70.5 |
| Margen por orilla (px) |    0 |    0 |     0 |         0 |      0 |    238 |     3 562 |

Lo que no cambió frente a la muestra chica de 10 (la que motivó este encargo):

- **Formato: 100% PNG con canal alfa** (`colorType` 6, truecolor + alfa, 8 bits), confirmado por
  firma de bytes en las 210 muestras, no por extensión.
- **Recorte al pixel es la norma, no la excepción**: 171 de 210 (81.4%) dan exactamente 0 px de
  margen en las cuatro orillas. La tolerancia normativa para lo que nosotros generemos queda en
  **1 px** (0 exacto más redondeo), consistente con la muestra de 10 (9/10 en 0, 1/10 en 1 px).
- **Es textura de puntada, no arte plano**: incluso el logotipo con MENOS colores de toda la
  muestra tiene 31 tonos distintos; la mediana es 9 100. Nada de esto es "una tinta sólida más
  antialiasing".

Lo que la muestra de 10 no alcanzó a mostrar, y la de 210 sí:

- **Los tamaños reales son mucho más grandes de lo que sugería la muestra chica.** La de 10 iba
  de 266×124 a 2407×590. La de 210 va de 156×69 a **8787×7638** — más de 3.5 veces el ancho
  máximo que se había visto, y con una mediana (1440×732 px) que ya por sí sola cuadruplica el
  límite de 350 px del compilador actual.
- **Hay una minoría real (39 de 210, 18.6%) con márgenes grandes** — hasta miles de píxeles,
  simétricos en las cuatro orillas en los casos más extremos, sobre lienzos enormes (hasta
  8787×7638). No es arte mal recortado: tiene la forma de un **lienzo de trabajo de bordado (aro)
  sin recortar al contenido**, tal como lo exporta el software de digitalización. Es la excepción,
  no la norma — el contrato la marca aparte para que no contamine la tolerancia de recorte que sí
  exigimos a nuestro propio pipeline.

## 3. El hallazgo del "lienzo de 350 px" — verificado, y mal enunciado

La hipótesis a comprobar: _"el pipeline aplana a JPEG y topa a 350 px porque confundimos el
lienzo de trabajo del manual de medidas con el formato del arte almacenado."_

**Veredicto: la separación es real, pero no es una confusión de lienzo-vs-formato — son dos
archivos distintos por logotipo, con dos pipelines distintos, y el que consumimos por el blob
público es el que NO pasa por el límite de 350 px.**

### 3.1 Los 350 px sí se guardan — pero en OTRO archivo

`conocimiento/logotipo/02-almacenamiento-y-formato.md` §5.3 cita
`Unitam.UI/SolicitudLogotipos/UscManualMedidas.cs:202-203`:

```csharp
this.bo.rec.Size = this.bo.NuevoTamanoImg(350, this.EditorSol.imagen.Size);
this.EditorSol.imagen = this.bo.ChangeImageSize(this.EditorSol.imagen, this.bo.rec.Size);
```

y concluye, textual: _"si la vendedora entra al Manual de Medidas —y en el alta normal entra—,
el archivo que acaba en la carpeta no es el que ella eligió, sino un reescalado de ~350 px de
lado mayor"_. O sea: para el archivo `<sucursal>\<clave>.jpg` (el arte crudo que sube mostrador),
**350 px SÍ es el formato final que queda guardado**, no un lienzo de trabajo desechable. El
propio `00-REPORTE.md` (A.3) lo da por hecho en los mismos términos: "eso es lo que se guarda".

### 3.2 El blob público es una SEGUNDA imagen, con otro dueño y otras reglas

`02-almacenamiento-y-formato.md` §3.5 y §4 documentan una segunda imagen por logotipo,
`<sucursal>\<clave>.png`, que **"la pone el área de diseño/bordados"** y que el ERP **"no la
genera: solo comprueba que exista"**. Cuando el logotipo se manda a autorizar, el ERP sube una
copia de ambas imágenes a Azure (`Unitam.Core/ImpresionLogotipos/Models/SubeImagenEditor.cs:30-52`,
clase `Unitam.Azure.AzureFileStorage`), y ahí el nombre cambia — cita literal:

```csharp
sube.NombreArchivo = item2.IdLogotipo.Trim() + ".jpeg";
sube.NombreArchivoPNG = item2.IdLogotipo.Trim() + ".png";
```

`<clave>.png`, **sin carpeta de sucursal**, es exactamente la convención que usa
`src/lib/logos-norte-url.ts:5` para armar la URL del blob que medimos aquí.

### 3.3 Conclusión

El arte que este contrato mide — y que hoy usamos para mostrar logotipos existentes al cliente
(`docs/CSP-Y-PERMISOS.md`) — es, con alta confianza por convención de nombre y por lo que trae
encima (PNG, alfa, sin tope de 350 px, textura de puntada), la **muestra final ya digitalizada**
que deposita diseño/bordados, no el arte crudo que trae el cliente. Esa muestra nunca pasa por
`UscManualMedidas.cs:202`: ese código vive en el módulo de solicitud de logotipos, sobre la
imagen que sube mostrador — no sobre la que deposita diseño. Por eso el PNG del blob no está
topado a 350 px, no está aplanado a JPEG, y trae canal alfa: **nada en el código leído le aplica
esas reglas**, porque esas reglas son de otro archivo.

**Pendiente explícito**: no se confirmó por hash ni por metadata del propio archivo que el PNG
del blob sea exactamente el que sube `SubeImagenEditor.cs` — es inferencia por convención de
nombre y content-type, con la cita de código de arriba, no una prueba directa contra una sesión
viva del ERP. Tampoco se tiene una muestra del archivo crudo `<clave>.jpg` de mostrador para
comparar los dos formatos lado a lado.

## 4. En qué se diferencia de lo que producimos hoy

|                        | ERP — muestra digitalizada (blob, medido aquí)                               | Nuestro pipeline hoy (`estudio-logo.ts`)                      |
| ---------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Formato                | PNG con alfa                                                                 | PNG con alfa (`toDataURL("image/png")`, línea 232) — coincide |
| Lado mayor             | hasta 8 787 px, mediana 1 440 px                                             | topado a 1 024 px (`MAX_LADO`, línea 41)                      |
| Compilador para el ERP | —                                                                            | JPEG opaco topado a 350 px (por asumir que el ERP exige eso)  |
| Recorte                | al pixel en el 81.4% de los casos; 18.6% trae lienzo de bordado sin recortar | recorta al contenido real (`estudio-logo.ts`)                 |
| Color                  | textura de puntada, miles de tonos                                           | detecta fondo por esquinas y lo quita                         |

## 5. Qué habría que cambiar

1. **No aplanar a JPEG ni topar a 350 px el arte que sale de este blob.** Esa regla es del
   archivo crudo de mostrador (§3.1), que no es público y no es el que este contrato mide. Si el
   objetivo es reproducir "el arte que el ERP ya tiene" tal como lo expone el blob (que es lo que
   hoy se usa para mostrar logotipos existentes al cliente), el contrato correcto es PNG + alfa,
   sin el tope de 350 px.
2. **Subir el tope de resolución del pipeline.** 1 024 px (`MAX_LADO` de `estudio-logo.ts`) ya se
   queda corto: el p90 real es 5 231 px de ancho. El contrato declara un tope de 8 800 px (redondeo
   del máximo real de 8 787) para que cualquier validación futura lo cubra sin tener que reabrir
   esta medición por un solo caso.
3. **No asumir que "todo el arte real viene recortado al pixel".** El 18.6% con lienzo de bordado
   sin recortar (§2) demuestra que el recorte al bounding box de contenido tiene que seguir siendo
   un paso explícito nuestro, nunca una propiedad que se dé por sentada del archivo de origen.
4. **Si de verdad hace falta reproducir el archivo crudo de mostrador** (JPEG opaco, 350 px), hace
   falta otra fuente de evidencia: ese archivo no es público y no está en este blob. Es un
   pendiente declarado, no un hueco relleno a ojo.

## 6. Metodología, en corto

- Universo: 5 085 logotipos con `arte=1` en `src/server/logotipos/indice.server.ts` (de 26 859 totales).
- Muestra: 210 claves, elegidas por zancada sobre todo el arreglo (varios desfases) para no
  quedarse en un solo tramo del catálogo. 210 de 210 se descargaron y midieron sin fallas.
- Medición: descarga por HTTPS a memoria, decodificación PNG propia (`zlib.inflateSync` +
  des-filtrado estándar de PNG), sin dependencias nuevas y sin tocar `src/`. Los bytes de cada
  imagen se descartan en cuanto se calculan sus métricas — ningún PNG se guardó en disco de forma
  permanente ni se commiteó.
- Datos personales: cero. Solo se citan claves de catálogo (folios internos, no datos
  personales) como referencia de los casos extremos de margen; ningún nombre de cliente ni RFC
  vive en el contrato ni en este documento.

**Este documento y su contrato están respaldados por 210 archivos reales**, no por la muestra de
10 que motivó el encargo — la de 10 seguía siendo direccionalmente correcta en formato, alfa y
recorte, pero se quedaba corta en tamaño máximo por un factor de más de 3x.
