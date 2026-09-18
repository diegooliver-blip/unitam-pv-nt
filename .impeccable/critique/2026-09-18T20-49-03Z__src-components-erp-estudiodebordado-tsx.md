---
target: ajuste del bordado (estudio de bordado)
total_score: 24
max_score: 40
na_heuristics: 
p0_count: 1
p1_count: 3
target_identity: "file:C:\\Users\\SISTEMAS 11\\Documents\\UNITAM PRUEBA 2 PV-NT\\src\\components\\erp\\EstudioDeBordado.tsx"
target_fingerprint: "sha256:ee898c185a9d280b787246ff3c0a5eec2c02a9c77bb73986df39654e0ec97d37"
target_path: "C:\\Users\\SISTEMAS 11\\Documents\\UNITAM PRUEBA 2 PV-NT\\src\\components\\erp\\EstudioDeBordado.tsx"
timestamp: 2026-09-18T20-49-03Z
slug: src-components-erp-estudiodebordado-tsx
---
**Method: dual-agent (A: revisión de diseño · B: detector + evidencia), ambos aislados.**
Salvedad de proceso: la evidencia del detector llegó al contexto de síntesis antes que la revisión de diseño, por el orden en que terminaron los agentes paralelos. A corrió sin ver nada de B.
Paso de navegador omitido: la superficie exige un flujo de 6 pasos con carga de archivo. Se sustituyó por verificación estática con cálculo real de contraste y alturas. No hay overlay visible.

## Design Health Score

| # | Heurística | Puntaje | Problema clave |
|---|-----------|-------|-----------|
| 1 | Visibilidad del estado | 2 | La franja de respuesta no es sticky y se va de pantalla al editar la medida |
| 2 | Correspondencia con el mundo real | 3 | LUGARES usa el nombre del ERP, no el de sucursal que PRODUCT.md fija |
| 3 | Control y libertad | 2 | Tocar un lugar teletransporta al paso 2 a los 550 ms, sin aviso ni deshacer |
| 4 | Consistencia y estándares | 1 | Dos selectores de posición vivos; dos vocabularios de color; Playfair en botones |
| 5 | Prevención de errores | 2 | FINALIZAR no está condicionado: se sale con áreas de hilo huérfanas |
| 6 | Reconocer antes que recordar | 2 | Hay que retener qué posición tiene el compilador vs. la del panel |
| 7 | Flexibilidad y eficiencia | 3 | La rueda del mouse es el gesto documentado en un producto de tablet |
| 8 | Estético y minimalista | 2 | 8 apartados titulados + el compilador desplegado, simultáneos |
| 9 | Recuperación de errores | 3 | «No se pudo preparar.» es el único mensaje sin siguiente paso |
| 10 | Ayuda y documentación | 4 | Cada paso de la bitácora abre su porqué con cita del ERP |
| **Total** | | **24/40** | **Aceptable (60 %)** |

Ninguna heurística califica n/a: es Operate puro y las diez aplican.

## Veredicto de especificidad

Anclada a este producto, por margen amplio, con dos zonas prestadas: la barra de configuración del compilador (barra de ajustes de stock, y donde vive el P0) y el camino de 3 pasos (stepper de catálogo cuyo único rasgo propio, Playfair, es el que DESIGN.md prohíbe).

Escaneo determinista: exit 0 sobre los 5 archivos. 6 hallazgos advisory, todos `design-system-font-size` (13px en EstudioDeBordado 201/216; 9px en AjustarLogotipo 727/732 y MapaDeHilos 617/623). Cero hallazgos de color, familia, slop, motion o a11y. En tokens globales: `--ease-spring` (styles.css:110) y 6 colores crudos dentro de @media print — falsos positivos para esta superficie.

Contraste: pasa AA entero. Franja navy 8.68:1 / 16.72:1 / 6.70:1; avisos ámbar 8.41:1. Fallan fronteras no-texto: --border 1.27:1 y --input 1.34:1 contra el 3:1 de WCAG 1.4.11.

## Lo que funciona

1. La franja de respuesta: una sola superficie oscura por hoja, cuatro datos con pesos desiguales, cada uno con el pie que explica de dónde salió.
2. La trazabilidad como producto: cada paso de la bitácora etiquetado Regla del ERP (con cita) o Decisión nuestra (con su pendiente), visible sin abrir nada.
3. La honestidad material: el damero de transparencia es la única prueba de que el fondo se fue; el Antes/Después solo aparece cuando hay dos imágenes distintas.

## Problemas prioritarios

### [P0] Dos selectores de posición vivos en el mismo paso, sin sincronizar

AjustarLogotipo declara props src, onUsar, onResultado, onAjustarAMano (AjustarLogotipo.tsx:82-96) — ninguna de posición — y mantiene su propio `posicion` (:107), `aro` (:102) y `tipo` (:101). El estudio lo monta sin pasarle nada, y pinta «El lugar» con otros cinco botones que escriben otro estado.

Costo: USAR LOGOTIPO escribe onMedida() con una medida calculada contra la posición y el aro DEL COMPILADOR en un estudio cuya posición puede ser otra. Se borda, y no se deshace.

El encabezado del archivo declara lo contrario como principio. El rediseño que subió el compilador al tope empeoró esto: el desplegable desincronizado se lee primero.

Arreglo: pasarle al compilador posición, talla y técnica del estudio, y borrar esos tres controles de su barra.
Comando: /impeccable harden

### [P1] La respuesta no está a la vista cuando se toca lo que la cambia

Solo el nav es sticky. Con el compilador abierto por omisión, entre la franja y los controles de medida se interponen dos imágenes de 192 px, una cifra a text-4xl y la bitácora entera. En tablet horizontal los cuatro números quedan fuera de pantalla mientras se teclea el ancho.
Comando: /impeccable layout

### [P1] Las palomitas del camino mienten, y FINALIZAR no valida nada

`const hecha = i < PESTANAS.findIndex(...)`: un paso está hecho porque está antes del actual. PieDelPaso ofrece FINALIZAR sin mirar areasHuerfanas ni mapa.confirmado, datos que ResumenDelBordado ya tiene y ya pinta en rojo.
Comando: /impeccable harden

### [P1] Los campos que más se tocan bajan del piso declarado

styles.css fuerza min-height 44px a button y select, no a input. Los campos Ancho/Alto (EstudioDeBordado.tsx:1033-1043) miden ~34 px. Igual el buscador de hilo. Los botones más/menos del aro miden 28 px de ancho.
Comando: /impeccable audit

### [P2] El precio se muestra sin decir de qué lista sale

lista MENUDEO fijo en dos lugares. El pie «lo decide la posición» es inexacto: el precio es lista × SKU × talla. Se enseña una de cuatro listas sin declararlo, en una pantalla que el cliente aprueba.
Comando: /impeccable clarify

## Banderas rojas de persona

Jordan (vendedora nueva): AJUSTAR LOGOTIPO y CONTINUAR son ambos cta-primario en la misma pantalla. Tocar «Espalda» para ver la medida salta al paso 2 sin deshacer. FINALIZAR y el «Listo» de arriba hacen lo mismo y ninguno dice «volver al pedido».

Casey (experta con prisa): a 430 px el dibujo del aro queda a dos pantallazos del control que lo mueve. Los campos de 34 px fallan bajo el dedo. El gesto documentado para escalar es «rueda el mouse», en un producto de tablet.

El cliente sobre el mostrador: lee la clave 9508CV, la instrucción literal del taller, un descargo que dice que las sugerencias no sirven para producción, y un precio sin lista.

## Observaciones menores

- Playfair en botones: prohibido por la regla de las dos voces de DESIGN.md.
- Dos vocabularios de color de estado: tokens warning/success vs. Tailwind crudo amber-900/emerald-700.
- Los dark: de esos renglones son código muerto; no hay modo oscuro.
- Tarjeta dentro de tarjeta en cuatro sitios.
- El zoom del aro discrepa del dibujo mientras hay previa: se dibuja ajusteEnElAro, se escala sobre ajuste.
- El dibujo que decide si cabe es la imagen más chica (176 px fijos).
- modelo PLCGCCFJ62 clavado en el sitio de montaje.
- truncate en la lista de hilos envuelve nombre y clave IRIS con la clave al final.
- Cero regiones vivas: la franja recalcula con cada toque y no anuncia nada.
- Los títulos de apartado del paso 1 son p, no encabezados.

## Preguntas

1. ¿El problema del compilador era dónde estaba, o que sea un panel con su propia configuración?
2. ¿Qué significa FINALIZAR, y debería poder tocarse con áreas sin hilo?
3. ¿Este estudio es parte del camino que el cliente ve, o es el taller?
