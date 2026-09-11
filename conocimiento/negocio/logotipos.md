# Cómo funciona un logotipo en UNITAM

Fuente: `proceso-01` y `proceso-02`, 2026-09-11.

## Un logotipo no es una imagen

Un logotipo existe una vez **por combinación de técnica × tamaño** (R3). Por eso el mismo
logotipo aparece varias veces en la búsqueda: no son duplicados, son variantes distintas, y
elegir la equivocada cambia lo que produce el área de bordado.

    variante = logotipo × técnica × tamaño

- **Técnicas confirmadas:** bordado, bordado dry, bordado aplicación, impreso. La lista
  completa es PENDIENTE.
- **Tamaños confirmados:** chico, grande. Si hay más, es PENDIENTE. El sistema real deriva
  "logotipo chico" en automático a partir de ancho y alto, pero **la clave se captura a
  mano** (R18).

La plataforma hoy **no** modela esto: trata al logotipo como una sola cosa. Es brecha de
modelo de datos, reportada y no ejecutada en v31.

## La técnica manda

La técnica elegida habilita el manual de medidas **y limita** qué prendas pueden llevar ese
logotipo y qué telas de muestra se pueden pedir (R15). El único caso confirmado es
**dry → solo playeras**. La tabla completa es PENDIENTE.

## Posición

Nombres reales: lado izquierdo · logotipo centrado · al ras de la bolsa · arriba de la
etiqueta (con medida, ej. 1 cm) · a un costado de la etiqueta (con límite de medida).
La más común es **lado izquierdo** (R4). La lista completa, y si cambia por tipo de prenda,
es PENDIENTE.

## Digitalización

Convertir la imagen del cliente en un logotipo bordable es un **servicio cobrable**, y es la
regla más importante que trajeron las colaboradoras:

- **Sin la línea de digitalización, el pedido no recibe seguimiento aunque todo lo demás esté
  correcto** (R24). En el sistema actual es un punto de falla silencioso: nadie se entera.
  En esta plataforma es una **validación dura**, no un recordatorio.
- Se cobra **una digitalización por tamaño de logotipo, no por prenda** (R25). El mismo logo
  en cinco prendas al mismo tamaño es **una** digitalización.
- El mismo logo en dos tamaños distintos implica dos, pero **eso no está confirmado
  explícitamente** (pendiente #5).
- Se cobra a precio de menudeo. El precio y de qué depende es PENDIENTE (#9).

## Cómo llega un logotipo nuevo

Por WhatsApp. Se pre-procesa **a mano en Paint**: captura de pantalla → pegar → recortar al
contorno → guardar respaldo → convertir a JPG (R11). El recorte define el área sobre la que
trabaja diseño (R12), y se digitaliza contra la prenda de **área más pequeña** para que el
logotipo sirva después en cualquier prenda (R16). Todo esto ocurre fuera de cualquier sistema
y es invisible para cualquier métrica.

## Autorización

Un logotipo ya bordado y aprobado antes se marca **"surtido logotipo autorizado"** y se salta
la autorización de muestra (R6). El canal de autorización es el **teléfono del cliente**
(R21). La plataforma no tiene el concepto de autorización de logotipo: la firma de los 6 taps
es otra cosa, aprueba un diseño concreto en pantalla.

## Cómo se le pone nombre

El nombre que se le pone determina si otra compañera lo encuentra después. **No hay
convención documentada** (R14, pendiente #12). En los dos procesos la búsqueda por nombre
falló: con "mantenimiento" cargaba de más y hubo que cortar, y solo funcionó con el nombre
completo. La plataforma no hereda ese comportamiento: la búsqueda es tolerante a nombre
parcial, acentos, mayúsculas y cualquier palabra del nombre.
