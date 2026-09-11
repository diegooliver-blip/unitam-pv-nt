# Lo que NO sabemos todavía

Esto entra al cuestionario de las colaboradoras
(`procesos-sucursal/cuestionario-colaboradora-barrido-completo-pedidos.md`, 108 preguntas, sin
contestar al 2026-09-11). Hasta que se conteste: **recipiente vacío, no relleno**.

| # | Lo que falta | Recipiente que ya existe |
|---|---|---|
| 1 | Tabla completa de equivalencia de tallas (solo tenemos caballero S = 36). ¿Y dama? ¿Y unisex? | datos-reales/negocio/tallas-equivalencias.json |
| 2 | Lista completa de posiciones de logotipo, y si cambian por tipo de prenda | datos-reales/negocio/posiciones-bordado.json |
| 3 | Lista completa de técnicas y qué prendas habilita cada una | datos-reales/negocio/tecnicas.json |
| 4 | Si los tamaños de logotipo son solo chico y grande, o hay más, y qué los define | datos-reales/negocio/tamanos-logotipo.json |
| 5 | Si el mismo logo en dos tamaños son dos digitalizaciones | datos-reales/negocio/servicios.json |
| 6 | Catálogo de colores de hilo (solo sabemos que tienen nombre + clave numérica) | datos-reales/negocio/colores-hilo.json |
| 7 | De dónde sale la fecha de entrega y cuánto tarda cada tipo de pedido | datos-reales/negocio/fechas-entrega.json |
| 8 | Qué define la compatibilidad de "aplicar estilo" | no hay concepto en el repo |
| 9 | Precio de la digitalización y de qué depende | datos-reales/negocio/servicios.json |
| 10 | Qué pasa si el cliente no acepta la fecha, no autoriza el logo, o el hilo no se va a ver | — |
| 11 | Si existen cancelaciones, correcciones, devoluciones, envío a domicilio, cotizaciones, mayoreo, pedidos entre sucursales, pedidos por WhatsApp | — |
| 12 | Si hay convención para nombrar logotipos | — |
| 13 | Tiempos reales de captura (línea base contra la cual medir la plataforma) | — |

## Además, detectado al implementar v31

| # | Lo que falta | Por qué importa |
|---|---|---|
| 14 | **Los dos procesos y el cuestionario no están en el repo.** `procesos-sucursal/` no existe | Toda la procedencia de v31 apunta a documentos que nadie puede abrir desde el repo |
| 15 | Los factores de escala del bordado (FACTOR_CON_CM_REAL, FACTOR_ESTIMADO en src/lib/bordado.ts) no tienen fuente | Deciden de qué tamaño se ve el bordado sobre la prenda |
| 16 | CARGO_EXPRESS = 140 no tiene fuente documentada | Es dinero que se le cobra al cliente |
| 17 | Los tamaños de bordado del prototipo son 3 (chico/mediano/grande); el ERP real trae 4 (+ Extra Grande) y la sucursal habló de 2 (chico/grande) | Tres fuentes que no coinciden |
| 18 | El mapa oficial sucursal → tasa de IVA (16 % / 8 %) se infiere del CSV | Es dinero, y la frontera cambia la tasa |

## Pregunta que este prompt agrega al cuestionario

> Cuando el mismo logotipo va en dos tamaños distintos dentro del mismo pedido, ¿se cobran
> dos digitalizaciones o una? (pendiente #5, necesaria para cerrar R25)
