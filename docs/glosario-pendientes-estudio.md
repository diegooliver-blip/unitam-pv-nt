# Glosario · pendientes del estudio (aplicar al integrar)

> **Aplicado el 2026-11-30 al integrar v44/estudio**, salvo el `aria-label` de la compuerta: ya sin
> subtítulo, «Logotipo» está contenido en «Un logotipo» (WCAG 2.5.3). Las excepciones del estudio se
> quitaron del barandal y del recorrido.

v44 · P3 (2026-11-30). El estudio de bordado se reescribe en otra rama, así que esta entrega NO
tocó `src/components/flujo/Paso3Bordado.tsx` ni `src/components/flujo/paso3/`. Éstos son los
cambios propuestos para aplicarlos sobre la versión nueva al integrar. Las líneas son las de
`origin/v44/integracion` (9290e101); en la versión reescrita, buscar el texto.

Al aplicarlos, quitar de `LISTA_BLANCA` (`evals/datos/reglas-vocabulario.ts`) las dos entradas
«ESTUDIO PENDIENTE» y de `SOLO_ANOTAR` (`e2e/v44-p3-vocabulario.spec.ts`) la pantalla `estudio`:
desde ese momento el barandal y el recorrido vigilan también el estudio.

## Términos obsoletos (los encuentra el barandal)

| Archivo:línea | Texto actual | Texto nuevo | Por qué |
| --- | --- | --- | --- |
| `flujo/Paso3Bordado.tsx:215` | ¿Seguro que quiere salir del estudio de bordado? | ¿Seguro que quieres salir del estudio? | tuteo cortés |
| `flujo/Paso3Bordado.tsx:216` | Está en el paso ${pasoVisible} · ${PASOS_DEL_FLUJO[pasoVisible] ?? "Personalizar logotipo"}. Si sale o regresa, perderá la personalización avanzada del bordado. | Estás en «${PASOS_DEL_FLUJO[pasoVisible] ?? "Personalizar logotipo"}». Si sales o regresas, se pierde lo que personalizaste en esta prenda. | número de paso visible («paso 4.1»); tuteo |
| `flujo/Paso3Bordado.tsx:364` | `<h2 className="sr-only">Personaliza el bordado</h2>` | `<h2 className="sr-only">Personalizar logotipo</h2>` | la acción es «Personalizar logotipo»; el título dice dónde estás. Ojo: pruebas que lo usan de ancla (`getByRole("heading", { name: /personaliza el bordado/i })`) → migrar a `getByTestId("subpasos-del-estudio")` |
| `flujo/paso3/Editor.tsx:1784` | Logo de otra sucursal: tamaño e hilos fijos (${donde}). | Logotipo de otra sucursal: tamaño e hilos fijos (${donde}). | «Logotipo» |
| `flujo/paso3/MenuDeTamano.tsx:577` | {g.piezas} pz · {n} logo{s} | {g.piezas} pz · {n} logotipo{s} | «Logotipo» |
| `flujo/paso3/Editor.tsx:3981` | Primero elija o suba el logotipo. | Primero elige o sube el logotipo. | tuteo cortés |

## Nombre accesible ≠ texto visible (lo encontró el recorrido en vivo)

| Archivo | Botón | Se ve | Se llama | Cambio |
| --- | --- | --- | --- | --- |
| compuerta «¿Qué lleva?» (`que-va-logotipo`) | Logotipo | «Logotipo · QR, base de datos o esta tablet» | «Un logotipo» | `aria-label` → «Logotipo: QR, base de datos o esta tablet», o quitar el `aria-label` y dejar que el contenido nombre al botón |
| compuerta «¿Qué lleva?» (`que-va-texto`) | Texto | «Texto · Nombre, departamento o leyenda» | «Un texto» | `aria-label` → «Texto: nombre, departamento o leyenda», o quitar el `aria-label` |

(WCAG 2.5.3: quien maneja la tablet por voz dice lo que ve, «Logotipo», y el botón se llama «Un
logotipo». Vive en `paso3/QueVaEnLaPosicion.tsx:29-30`. Ojo: varias pruebas buscan
`getByRole("button", { name: "Un texto" })` (p. ej. `carrito-bordado.spec.ts`,
`aplicar-a-todas-las-familias.spec.ts`); al cambiar el nombre, migrarlas a
`getByTestId("que-va-texto")` / `getByTestId("que-va-logotipo")`, como ya hace `e2e/entrar.ts`.)

## Se quedan (revisado, no cambian)

- «Generar mi bordado personalizado» (`Paso3Bordado.tsx:590`, `paso3/Editor.tsx:462`): es el tap
  «generar» de los 6 intocables; no trae palabra obsoleta («bordado» es la técnica).
- «Revisar y cerrar» (`Paso3Bordado.tsx:408`): lleva al momento «Cerrar».
