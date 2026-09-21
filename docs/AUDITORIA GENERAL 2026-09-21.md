# Auditoría general · 21 de septiembre de 2026

**Commit auditado:** `632927a` · **Alcance:** todo `src/`, en solo lectura.
**Encargo:** _"me preocupa que siempre que te digo algo, descubres que hay algo peor detrás. Analiza absolutamente todo y asegúrate de que la interfaz sea más fácil de navegar y que no haya errores."_

**Cómo se hizo:** cuatro auditorías en paralelo —el camino del arte, la navegación, las
contradicciones entre lo que la pantalla dice y lo que el código hace, y el dinero
contra las reglas duras de `CLAUDE.md`— más las pruebas mecánicas del repo.

---

## 0. La respuesta a la preocupación

No es mala suerte. Hay **dos patrones**, y los dos son estructurales:

### Patrón A · El arreglo se aplicó en un sitio y no en sus gemelos

Cada corrección de esta semana tiene hermanas sin corregir:

| Se corrigió en…                                                                | Sigue mal en…                                                                                                                                                                          |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "cada talla lleva sus propios bordados" → paso 3 del bordado                   | `Paso2Prendas.tsx:930-938`, el resumen del propio paso 2 (`Paso3Bordado.tsx:968`) y la guía de RENO (`src/lib/reno/guias/bordado.md:24-28`), que se lo dice al cliente **en voz alta** |
| "el precio lo decide la posición" → `EstudioDeBordado.tsx:614`                 | `ResumenDelBordado.tsx:95-99`                                                                                                                                                          |
| lista de precios clavada en MENUDEO → `EstudioDeBordado`                       | `AjusteDelLogotipo.tsx:99-124`                                                                                                                                                         |
| "cabe sin cambios" contra el aviso de que no cabe → `EstudioDeBordado.tsx:553` | `AjusteDelLogotipo.tsx:214` + `PreviaDelAro.tsx:270`                                                                                                                                   |

**Regla que adopto desde hoy:** antes de dar por cerrada una corrección, `grep` del
texto corregido en todo el repo.

### Patrón B · Dos fuentes para el mismo número

El proyecto calcula varias veces el mismo dato en sitios que no se conocen. Cuando
coinciden es por coincidencia del dato, no por dependencia. Lista completa en §2.

---

## 0.bis · Lo primero, y es mío

**Rompí 24 pruebas de interfaz hoy y no me di cuenta.** La suite de `e2e/` está en
**24 fallos y 68 pases**. Los specs no se tocan desde antes de esta sesión
(`git log -- e2e/`), así que los 24 los causé con los rediseños de hoy:

| Prueba                                                           | Por qué falla                             | Cambio que lo causó                                                                                                |
| ---------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `recepcion-logo.spec.ts` (16) y `deteccion-de-hilos.spec.ts` (4) | `input[type="file"]` no aparece en 45 s   | Quité la posición que se creaba sola, así que el paso 3 —donde vive el subidor— ya no existe hasta elegir dónde va |
| `flujo.spec.ts` (1)                                              | no encuentra el encabezado "Nuevo pedido" | Lo quité del rediseño del paso 1 del cliente                                                                       |
| `borrador.spec.ts` (2)                                           | no encuentra "Es la primera vez"          | Cambio en la bienvenida / `onRetomar`                                                                              |
| `pantalla-completa.spec.ts` (1)                                  | el panel de hilos                         | pendiente de diagnosticar                                                                                          |

**Los flujos funcionan**: verifiqué cada cambio a mano en la tablet. Lo que no hice
fue correr la regresión, y esa es justo la red que atrapa lo que la revisión a mano no ve.
Estuve corriendo `evals/datos` —53 suites de reglas— y dando por buena la verificación
manual, sin tocar `e2e/`.

**Esto va antes que todo lo demás de este documento**, y no por las pruebas: mientras la
suite esté roja, deja de avisar de la siguiente regresión de verdad.

---

## 1. Lo que sí está sano

Conviene decirlo, porque también es resultado:

- **53 suites de reglas en verde.** Typecheck limpio. Lint sin errores. Build limpio.
  (La suite de interfaz NO: ver §0.bis.)
- **El IVA está bien.** Fuente única en `datos-reales.ts:538-541`; ninguna pantalla
  escribe 0.16 a mano. Los dos regímenes (16 % y 8 % frontera) llegan correctos.
- **El precio por talla está bien.** No existe un "precio de la partida" en el camino
  del cobro: `precios.ts:7826` resuelve el tramo por talla y `calculo.ts:212` suma
  renglón por renglón.
- **SAT:** RFC, régimen y uso de CFDI bloquean el cobro cuando se factura.
- **No hay ningún punto de cierre que bloquee en código sin verse en pantalla.**

---

## 2. P0 · Dinero y evidencia

### 2.1 El precio que el cliente aprueba no es el que se cobra

El estudio de bordado cotiza con **prenda, talla y técnica fijas**:
`Paso3Bordado.tsx:2086` pasa `modelo="PLCGCCFJ62"` escrito a mano, `tallaEstudio` nace
en `"0L"` (`:1833`) y `EstudioDeBordado.tsx:144` clava `tipo: 1` (= "Bordado"). El
pedido cobra con la técnica real del renglón (`calculo.ts:251`). Hay siete técnicas con
matrices distintas; Gorra ni siquiera tiene Grande.

### 2.2 Un bordado de TEXTO se puede cobrar en $0 y el pedido se levanta

`calculo.ts:249` devuelve `?? 0`. LG006A/LG007A solo cotizan en cuatro de las siete
listas. El candado "nada se regala" (`cierre.ts:206-222`) pregunta por la matriz de
LOGOTIPOS, que para un texto devuelve > 0: **nunca marca**.

### 2.3 La lista de precios se muestra con una y se cobra con otra

Se pinta con `encabezado.lista` (`Paso3Bordado.tsx:653`, `DetalleDeBordados.tsx:34`,
`Paso4Cerrar.tsx:490`) y se cobra con `p.lista` (`calculo.ts:260`). Los tres sitios
donde la vendedora cambia la lista escriben solo el encabezado
(`Paso1Cliente.tsx:653`, `BloqueCliente.tsx:780`, `AltaClienteNuevo.tsx:514`).

### 2.4 La firma sobrevive a cambios de dinero que ella misma dice que la invalidan

La pantalla promete _"si algo cambia después, hay que volver a firmar"_
(`Paso4Cerrar.tsx:1062`). No tiran la firma: `toggle`, `actualizarRenglon` (cantidades),
`eliminarPartida`, `agregarPartida` ni `cambiarListaGlobal` (`pedido-erp.tsx:211-361`).

### 2.5 "Sin bordado" imprime el bordado igual

Apagar _"Este pedido lleva bordado"_ quita el subtotal **y el requisito de firma**
(`cierre.ts:227`), pero `DocumentoPedido.tsx` nunca lee `incluirLogo`: el papel que se
lleva el cliente sigue trayendo el bordado, el taller lo borda, y no se cobró ni se firmó.

### 2.6 El relevo del QR miente, y en producción no puede funcionar

`relay-logo.ts:46` valida el **formato** de la sesión y nunca que exista: el celular del
cliente ve "Listo, ya se ve en la pantalla" aunque nadie escuche. Y `:23` guarda en un
`Map` de memoria de proceso: el despliegue es serverless multi-instancia, así que el POST
del celular y el sondeo de la tablet pueden caer en instancias distintas y **el logotipo
nunca llega, sin error en ninguna de las dos pantallas**.

### 2.7 Al retomar un borrador se pierden los pagos y el checklist dice "Recibido"

`borrador.ts:33-41` no guarda `pagos`; `medios([])` devuelve `"Recibido"`
(`cierre.ts:262`). Riesgo concreto: **cobrar dos veces**.

---

## 3. P1 · Datos que se pierden

- **El contorno del logotipo se congela al subir el arte.** `prepararElArte` solo depende
  de `[arteSrc]` (`Paso3Bordado.tsx:1877`): cambiar la posición después no lo recalcula.
  El ERP borra el contorno si su aro excede el de la posición
  (`conocimiento/negocio/reglas-del-erp.md:176`).
- **`Eleccion.arte` se escribe una vez y no lo lee nadie.** Los retoques posteriores
  llaman `onElegir` con tres argumentos, así que el contorno guardado apunta al arte viejo.
- **Todo lo que se decide en el estudio se queda en el estudio:** hilos confirmados,
  medida, posición y talla viven en `useState` de `Paso3Bordado` y no existen como campos
  de `Eleccion`. La posición del estudio y la del pedido son espacios de nombres distintos:
  elegir "Espalda" ahí deja el bordado en pecho izquierdo.
- **Salir del pedido pierde el logotipo que el cliente acaba de subir**
  (`Paso3Bordado.tsx:1808`, fuera del borrador).
- **El borrador puede dejar de guardarse en silencio:** el `catch` de cuota está vacío a
  propósito (`borrador.ts:52-56`) y deja en disco una versión vieja que sí se ofrece.
- **El folio de cotización no existe en ningún lado.** La pantalla promete _"guárdala:
  cuando regrese, de aquí sale el pedido sin volver a capturar nada"_
  (`Paso4Cerrar.tsx:1119`) y el botón solo concatena una cadena en un `useState`.

---

## 4. P1 · Controles que no hacen nada

- **Tres casillas del cierre** (`Paso4Cerrar.tsx:766-785`): "Mostrar el IVA aparte",
  "Se puede entregar incompleto" e "Incluye prendas con detalle". Nadie las lee. La
  vendedora palomea "se puede entregar incompleto" delante del cliente creyendo que quedó
  autorizado por escrito.
- **Botón "Enviar" sin `onClick`** (`Paso4Cerrar.tsx:333`). No hay función de correo en
  todo `src/`.
- **"Cobrar la cinta"** suma siempre $0: `costoCintas` se crea en 0 y no hay UI que lo escriba.
- **La validación "dura" R24 es tautológica y nunca muerde** (`digitalizacion.ts:74-82`).
- **El domicilio capturado no se imprime**, y `paqueteria.ts` (658 líneas) no lo importa nadie.

---

## 5. P2 · Navegación

- **La app no tiene navegación entre rutas.** `navigate(`, `useNavigate`, `redirect(` →
  **0 resultados** en todo `src/`. Hoy eso protege. Pero `/logotipo`, `/logotipo/banco` y
  `/datos` son huérfanas sin entrada ni salida, **sin proteger por entorno**, y se
  despliegan a producción: `/datos` enumera cuántos datos siguen siendo DEMO.
- **Pantallas con pasos internos que no registraron su nivel de "atrás"**: las tres
  pestañas del estudio, el mapa de hilos, la recepción del logo, el alta de cliente.
- **Placeholders honestos perdidos:** `fotoEsGenerica` y `esPrecioEstimado` no se importan
  en `src/` — las 17 fotos genéricas y los 20 precios estimados **ya no se marcan en la
  venta**. Es una regla dura de `CLAUDE.md`.

---

## 6. P2 · Código muerto

Tres archivos huérfanos (~830 líneas), `ChecklistCierre.tsx` entero,
`impresion-pedido.ts`, `paqueteria.ts`, `arreglos-descuentos.ts`,
`cotizacion-vida.ts:379` (`montosDelServidor`, el guardia anti-suplantación de montos),
dos `useState` con setter muerto, ocho imports sin usar y ~15 props fantasma —entre ellas
`SemaforoExistencia.hay`, que hace inalcanzable la rama que diría cuántas piezas hay.

---

## 7. Lo que NO puedo afirmar

- **No puedo decir "no hay errores".** Esto es un barrido por lectura y ejecución de
  pruebas, no una demostración. Lo que sí puedo decir es qué está roto y con qué evidencia.
- **Cuál regla de bastidor manda** (lado mayor del ERP contra inscribir en el círculo)
  sigue sin decidirse: es pregunta para UNITAM, no defecto de código.
- No verifiqué el código real del ERP: está fuera de este repositorio.

---

## 8. Orden que propongo

0. **§0.bis** — poner la suite de interfaz en verde. Mientras esté roja no avisa de nada.
1. **§2.1, §2.2, §2.3** — que lo firmado y lo cobrado sean el mismo número.
2. **§2.5** — que "sin bordado" no imprima bordado.
3. **§2.6** — el relevo del QR, que rompe delante del cliente.
4. **§2.4 y §2.7** — firma y pagos.
5. **§4** — desconectar o conectar los controles que no hacen nada. Un control que miente
   es peor que uno que falta.
6. **§5 placeholders** — devolver las marcas de foto genérica y precio estimado.
7. El resto.
