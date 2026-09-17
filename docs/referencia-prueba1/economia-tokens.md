# Economía de tokens — prioridad #1

Diego marcó el ahorro de tokens como la prioridad de ejecución más alta del
proyecto, por encima de cualquier tarea de producto. Este documento existe
para que esa regla no dependa de que se repita en cada mensaje.

## Patrones de desperdicio observados (concretos, de esta misma sesión)

- **Verificación visual manual por navegador** (screenshot → click →
  screenshot, repetido varias veces) para cosas que Playwright ya prueba de
  forma más barata y determinística.
- **Mensajes de "status check"** enviados a agentes en background mientras
  se esperaba su notificación — no aceleran nada, solo generan una vuelta
  extra de tool-use (y en un caso, hicieron que un agente re-ejecutara
  trabajo ya terminado).
- **Servidores de dev reiniciados sin matar el proceso anterior** →
  decenas de procesos `node` huérfanos acumulados, que después hubo que
  diagnosticar y limpiar con comandos extra.
- **La misma decisión documentada por triplicado** con el mismo nivel de
  detalle en `CHANGELOG.md`, `docs/decisiones-producto.md` y
  `docs/00-master-prompt.md` — tres redacciones distintas del mismo
  párrafo.
- **Confirmación visual iterativa** dentro de una misma tarea cuando una
  sola captura al final —o ninguna, si Playwright ya lo cubre— hubiera
  bastado.

## Clasificación de prioridad para requests entrantes

Antes de ejecutar cualquier request, clasifícalo y ajusta el nivel de
verificación al nivel de la tarea — no el máximo por defecto.

| Nivel            | Qué entra                                    | Verificación permitida                                                                                                   |
| ---------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **P0 — Crítico** | Bug que bloquea el flujo principal o la demo | Mínima y directa: `curl`/API, un solo test de Playwright dirigido al bug                                                 |
| **P1 — Alto**    | Feature explícitamente priorizada por Diego  | `tsc` + Playwright dirigido; **una sola** pasada de captura de pantalla al final si hace falta, nunca un ciclo iterativo |
| **P2 — Medio**   | Pulido o ajustes visuales menores            | Revisión de código + como mucho una captura; agrupar varios cambios chicos en una sola verificación, no uno por uno      |
| **P3 — Bajo**    | Documentación, investigación exploratoria    | Sin verificación visual; si algo queda pendiente se anota como tal, no se construye de más para "estar seguros"          |

## Reglas concretas de ahorro

1. **Playwright/`tsc`/`curl` son la verificación por defecto.** El
   navegador manual (captura de pantalla) solo cuando Diego pide ver algo
   explícitamente, o cuando no hay forma de verificar por otro medio — y
   ahí, una sola pasada, no ajuste-captura-ajuste-captura.
2. **Nunca mandar "status check" a un fork/agente en background.** Se
   espera la notificación; no se le vuelve a escribir mientras trabaja.
3. **Matar los servidores de dev apenas termina la verificación de ese
   turno** — no dejarlos vivos "por si acaso" para la siguiente tarea.
4. **Cada decisión se documenta una sola vez**, en el lugar más específico
   que aplique (`docs/decisiones-producto.md` para el detalle completo);
   `CHANGELOG.md` y `docs/00-master-prompt.md` solo referencian esa entrada
   con una línea, no repiten el razonamiento completo.
5. **`Read` con rango de líneas específico** en vez de releer un archivo
   completo cuando solo hace falta confirmar una sección.
6. **Agrupar ediciones relacionadas y verificarlas juntas** en vez de
   editar-verificar-editar-verificar archivo por archivo.
