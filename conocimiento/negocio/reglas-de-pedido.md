# Reglas de pedido de UNITAM

Fuente única: dos pedidos reales explicados en vivo por colaboradoras de sucursal,
2026-09-11 (`proceso-01`, `proceso-02`). Nada de esta tabla se dedujo ni se completó.

Estado: **confirmada** = la colaboradora lo dijo o lo hizo · **parcial** = se confirmó el
mecanismo pero no sus valores · **pendiente** = se sabe que existe, no cómo funciona.

| ID | Regla | Fuente | Estado | En la plataforma |
|---|---|---|---|---|
| R1 | No se guarda un pedido sin verificar existencia primero: almacén, y si no hay, tienda | proceso-01 | confirmada | **no existe el concepto** — Anexo D #2 |
| R2 | Si la prenda se toma de tienda, se aparta para el pedido | proceso-01 | confirmada | no existe |
| R3 | Un logotipo existe una vez por combinación **técnica × tamaño**; elegir mal la variante cambia la producción | proceso-01 | confirmada | **brecha de modelo de datos** — el logo se modela como una imagen |
| R4 | La posición más común de logotipo es **lado izquierdo** | proceso-01 | confirmada | **aplicada** (POSICION_DEFAULT en src/lib/bordado.ts) |
| R5 | *(absorbida por R26)* | — | — | — |
| R6 | Un logotipo ya bordado y autorizado antes se marca **"surtido logotipo autorizado"** y se salta la autorización de muestra | proceso-01 | confirmada | no existe el estado de autorización |
| R7 | Un pedido puede guardarse sin enlazarse a un prospecto, pero el sistema obliga a confirmarlo | proceso-01 | confirmada | no existe prospecto |
| R8 | El sistema detecta **hilo del mismo tono que la prenda** y exige decisión humana antes de guardar | proceso-01 | confirmada | no existe; criterio humano — Anexo D #6 |
| R9 | Antes de aceptar la prenda se consulta la carga de bordado/diseño, se traduce a fecha de entrega y **se pide conformidad al cliente en voz alta** | proceso-02 | confirmada (mecanismo), valores pendientes | no existe fecha de entrega — Anexo D #3 |
| R10 | Caballero se maneja **por número**, no por letra: **S = 36** | proceso-02 | confirmada | único valor REAL de tallas-equivalencias.json |
| R11 | El logotipo nuevo llega **por WhatsApp** y se pre-procesa **en Paint** | proceso-02 | confirmada | fuera de todo sistema — Anexo D #5 |
| R12 | El recorte no es cosmético: **define el área sobre la que trabaja diseño** | proceso-02 | confirmada | no existe |
| R13 | Se guarda copia de respaldo de la imagen | proceso-02 | confirmada | no existe |
| R14 | El nombre del logotipo determina si otra compañera lo encuentra. **No hay convención documentada** | proceso-02 | confirmada como problema | **búsqueda tolerante implementada** (src/lib/logos-norte.ts) |
| R15 | La **técnica** habilita el manual de medidas **y limita** qué prendas y qué telas de muestra se pueden elegir | proceso-02 | confirmada (mecanismo); la tabla es pendiente | mecanismo en tecnicas.json, tabla vacía |
| R16 | Se digitaliza contra la prenda de **área más pequeña** a propósito | proceso-02 | confirmada | conocimiento de oficio, no modelado — Anexo D #7 |
| R17 | El área del logotipo se delimita **marcando puntos a mano** sobre el contorno | proceso-02 | confirmada | no existe |
| R18 | La medida es ajustable; el sistema deriva "logotipo chico" + ancho + altura, pero **la clave se captura a mano** | proceso-02 | confirmada | no existe |
| R19 | El sistema **sugiere color de hilo y puede equivocarse**; se corrige viendo la imagen, buscando **por nombre o por clave** | proceso-02 | confirmada | colores-hilo.json vacío — Anexo D #6 |
| R20 | Cliente sin factura = formulario corto: **"venta de mostrador" bloquea el RFC**. **Código postal obligatorio** | proceso-02 | confirmada | **aplicada** en el alta de cliente nuevo |
| R21 | El **teléfono del cliente es el canal de autorización del logotipo**, no solo contacto | proceso-02 | confirmada | el WhatsApp ya es obligatorio en el alta; la autorización no existe |
| R22 | **"Aplicar estilo" solo funciona entre prendas compatibles**; con modelos mezclados se captura a mano | proceso-02 | confirmada; qué define la compatibilidad es pendiente | no existe |
| R23 | En prendas con etiqueta la posición tiene **límite de medida** en algunas opciones | proceso-02 | confirmada | campo previsto y vacío en posiciones-bordado.json |
| R24 | **Sin la línea de servicio "digitalización" el pedido no recibe seguimiento.** Punto de falla silencioso | proceso-02 | confirmada | **validación dura implementada** (src/lib/digitalizacion.ts) |
| R25 | Se cobra **una digitalización por tamaño de logotipo**, no por prenda | proceso-02 | confirmada | **implementada** (dedup por logo × tamaño en src/lib/calculo.ts) |
| R26 | Umbral de anticipo: **> $3,000 → 50 %**; **≤ $3,000 → monto total** | proceso-01 + 02 | confirmada | valor REAL cargado; **no hay paso de pago** → brecha |
| R27 | El pedido **se imprime** y se **revisa con el cliente** en mostrador antes de que se vaya | proceso-02 | confirmada | **ya existe** (Paso4Cerrar.tsx) |
