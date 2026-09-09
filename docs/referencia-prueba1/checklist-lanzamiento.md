# Checklist de salida (Definition of Done)

Copiado de `00-master-prompt.md` B.7 — es el criterio de aprobación de todo
PR (B.4) y de cierre de cada fase (B.6). El agente `orquestador` verifica
esto antes de marcar una fase como cerrada.

- [ ] Existe una verificación real (Playwright: captura + inspección de
      píxeles/DOM) de cada flujo entregado, no solo código escrito.
- [ ] Ningún placeholder está sin marcar (código + UI).
- [ ] La integración con el sistema interno sigue aislada detrás del
      adaptador — ningún otro módulo lo llama directo.
- [ ] El diseño fue revisado contra la barra de B.1/B.3, no contra "se ve
      como el componente default de la librería".
- [ ] Toda animación no esencial tiene variante reducida verificada con
      `prefers-reduced-motion` simulado, y ninguna tarea de JS bloquea el
      hilo principal más de 50ms durante una interacción clave (medido).
- [ ] El bundle inicial de la ruta principal está bajo el presupuesto de B.3.
- [ ] Cualquier skill externa usada/vendorizada está documentada en
      `docs/skills-externas.md` con fuente y por qué se eligió.
- [ ] La rama de la unidad de trabajo sigue la convención de B.4 y no tocó
      archivos fuera del área del agente responsable.
- [ ] Se actualizó `docs/decisiones-producto.md` con cualquier decisión
      nueva tomada durante la fase.
- [ ] Al cierre de la fase, un resumen breve: qué se construyó, qué quedó
      pendiente/mockeado a propósito, y qué riesgo vigilar en la siguiente.

## Checklist de producción (se suma en Fase 5, antes de cualquier release a sucursal real)

- [ ] Variables de entorno separadas por ambiente (dev/staging/producción),
      nunca hardcodeadas — ni siquiera las de los mocks de integración.
- [ ] Headers de seguridad configurados.
- [ ] Rate limiting básico en la API.
- [ ] Monitoreo de errores (Sentry o equivalente).
- [ ] Health check que el equipo de soporte pueda revisar sin entrar al
      código.
