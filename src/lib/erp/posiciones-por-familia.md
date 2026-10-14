# Posiciones por familia — equivalencias para «Aplicar logotipo a todas las familias»

Estado: BORRADOR · por validar con Bordados (MEJORAS-2026-10-14 §7, decisión D11).

Generado el 2026-10-14 desde `datos-reales/derivados/erp-posiciones-por-tipo-prenda.json`
(pvuPosicionPrenda, Estatus = 1) cruzado con los nombres de región de
`regiones-por-prenda.json`: en cada clase sólo aparecen regiones que el ERP tiene dadas de alta
para esa clase. Este archivo NO define posiciones ni tamaños: dice a qué región del ERP de la
prenda destino equivale cada fila de origen. La posición exacta y su medida salen del catálogo
del ERP de la prenda destino (`posicionesDeLaPrenda`, `medida-de-la-posicion.ts`).

Cómo se lee una fila:

- **Origen**: la fila del estudio donde está el logotipo en la prenda de origen («Pecho
  izquierdo», «Espalda», «Manga derecha»…).
- **Regiones del ERP**: nombres de región del ERP en la prenda destino, separados por `;`, en
  orden de preferencia. Se usa la primera que la prenda tenga. `—` = no hay equivalente: la
  prenda queda «para revisar» con la nota como motivo.
- **Claves del ERP**: opcional, claves de 6 (`línea+sublínea+clave`) que se prefieren si la
  prenda las tiene. Cada una tiene que existir en el ERP para esa clase.
- **Nota**: el porqué, en palabras de mostrador. Obligatoria cuando el destino es `—`.

Una clase sin tabla lleva una línea `Sin equivalencias: <motivo>`. Si una línea está mal, la
carga falla diciendo su número.

## PT_CAMISA · Camisa

| Origen | Regiones del ERP | Claves del ERP | Nota |
|---|---|---|---|
| Pecho izquierdo | Arriba de la bolsa izquierdo; Lado izquierdo | | |
| Pecho derecho | Arriba de la bolsa derecho; Lado derecho | | |
| Frente centrado | — | | La camisa no tiene frente centrado en el ERP |
| Espalda | Bata; Bajo de la bata espalda; Cuello espalda | | |
| Manga izquierda | Manga izquierda; Manga izquierdo | | |
| Manga derecha | Manga derecha; Manga derecho | | |
| Cuello izquierdo | Cuello izquierdo | | |
| Cuello derecho | Cuello derecho | | |
| Bolsa izquierda | Bolsa izquierdo | | |
| Bolsa derecha | Bolsa derecho | | |
| Bajo la bolsa izquierda | Bajo de la bolsa izquierdo | | |
| Parte baja izquierda | — | | La camisa sólo tiene parte baja del lado derecho en el ERP |
| Parte baja derecha | Inferior derecho | | |
| Puño izquierdo | Puño izquierdo | | |
| Puño derecho | Puño derecho | | |

## PT_PLAYERA · Playera

| Origen | Regiones del ERP | Claves del ERP | Nota |
|---|---|---|---|
| Pecho izquierdo | Arriba de la bolsa izquierdo; Lado izquierdo | | |
| Pecho derecho | Arriba de la bolsa derecho; Lado derecho | | |
| Frente centrado | Pecho frente; Pecho | | |
| Espalda | Bata; Bata espalda; Bajo de la bata espalda | | |
| Manga izquierda | Manga izquierda | | |
| Manga derecha | Manga derecha | | |
| Cuello izquierdo | Cuello izquierdo | | |
| Cuello derecho | Cuello derecho | | |
| Bolsa izquierda | Bolsa izquierdo | | |
| Bolsa derecha | — | | La playera no tiene bolsa derecha en el ERP |
| Bajo la bolsa izquierda | Bajo de la bolsa izquierdo | | |
| Parte baja izquierda | Inferior izquierda; Inferior izquiero frente | | |
| Parte baja derecha | Inferior derecho; Inferior derecho frente | | |
| Puño izquierdo | — | | La playera no tiene puño en el ERP |
| Puño derecho | — | | La playera no tiene puño en el ERP |

## PT_BLUSA · Blusa

| Origen | Regiones del ERP | Claves del ERP | Nota |
|---|---|---|---|
| Pecho izquierdo | Pecho lado izquierdo; Lado izquierdo | | |
| Pecho derecho | Pecho lado derecho; Lado derecho | | |
| Frente centrado | — | | La blusa no tiene frente centrado en el ERP |
| Espalda | Bata; Espalda; Debajo de la bata | | |
| Manga izquierda | Manga izquierda; Manga izquierdo | | |
| Manga derecha | Manga derecha | | |
| Cuello izquierdo | Cuello lado izquierdo | | |
| Cuello derecho | Cuello lado derecho | | |
| Bolsa izquierda | Bolsa lado izquierdo | | |
| Bolsa derecha | — | | La blusa no tiene bolsa derecha en el ERP |
| Bajo la bolsa izquierda | Bajo la bolsa izquierdo | | |
| Parte baja izquierda | — | | La blusa sólo tiene parte baja del lado derecho en el ERP |
| Parte baja derecha | Bata lado derecho | | |
| Puño izquierdo | Manga izquierda puño; Puño izquierdo | | |
| Puño derecho | Manga derecha puño; Puño derecho | | |

## PT_GORRA · Gorra

| Origen | Regiones del ERP | Claves del ERP | Nota |
|---|---|---|---|
| Pecho izquierdo | Frente izquierdo; Lado izquierdo | 0803M1 | Pecho izquierdo de camisa → frente lado izquierdo de la gorra |
| Pecho derecho | Frente derecho; Lado derecho | 0803M2 | |
| Frente centrado | Frente | 0803M0 | |
| Espalda | Espalda; Espalda visera | | |
| Manga izquierda | — | | La gorra no tiene manga: Bordados decide si va al lateral |
| Manga derecha | — | | La gorra no tiene manga: Bordados decide si va al lateral |
| Cuello izquierdo | — | | La gorra no tiene cuello |
| Cuello derecho | — | | La gorra no tiene cuello |
| Bolsa izquierda | — | | La gorra no tiene bolsa |
| Bolsa derecha | — | | La gorra no tiene bolsa |
| Bajo la bolsa izquierda | — | | La gorra no tiene bolsa |
| Parte baja izquierda | — | | La gorra no tiene parte baja |
| Parte baja derecha | — | | La gorra no tiene parte baja |
| Costado izquierdo | Izquierdo | | |
| Costado derecho | Derecho; Derecha | | |
| Puño izquierdo | — | | La gorra no tiene puño |
| Puño derecho | — | | La gorra no tiene puño |

## PT_BATA · Bata

| Origen | Regiones del ERP | Claves del ERP | Nota |
|---|---|---|---|
| Pecho izquierdo | Arriba de la bolsa izquierdo | | |
| Pecho derecho | Arriba de la bolsa derecho | | |
| Frente centrado | — | | La bata no tiene frente centrado en el ERP |
| Espalda | Bata; Bajo de la bata; Cuello espalda | | |
| Manga izquierda | Manga izquierda | | |
| Manga derecha | Manga derecha | | |
| Cuello izquierdo | Cuello izquierdo | | |
| Cuello derecho | Cuello derecho | | |
| Bolsa izquierda | Bolsa izquierdo | | |
| Bolsa derecha | Bolsa derecho | | |
| Parte baja izquierda | Inferior izquierdo | | |
| Parte baja derecha | Inferior derecho | | |

## PT_OVEROL · Overol

| Origen | Regiones del ERP | Claves del ERP | Nota |
|---|---|---|---|
| Pecho izquierdo | Arriba de la bolsa izquierdo | | |
| Pecho derecho | Arriba de la bolsa derecho | | |
| Frente centrado | — | | El overol no tiene frente centrado en el ERP |
| Espalda | Bata; Debajo de la bata; Cuello espalda | | |
| Manga izquierda | Manga izquierda | | |
| Manga derecha | Manga derecha | | |
| Cuello izquierdo | Cuello izquierdo | | |
| Cuello derecho | Cuello derecho | | |
| Bolsa izquierda | Bolsa izquierdo | | |
| Bolsa derecha | Bolsa derecho | | |
| Bajo la bolsa izquierda | Bajo de la bolsa izquierdo | | |
| Puño izquierdo | Puño izquierdo | | |
| Puño derecho | Puño derecho | | |

## PT_RESTAUR · Restaurantero

| Origen | Regiones del ERP | Claves del ERP | Nota |
|---|---|---|---|
| Pecho izquierdo | Arriba de la bolsa izquierdo; Lado izquierdo; Superior izquierdo | | |
| Pecho derecho | Arriba de la bolsa derecho; Lado derecho; Superior derecho | | |
| Frente centrado | Pecho centrado; Pecho; Arriba de la bolsa centro | | |
| Espalda | Bata; Espalda; Bajo de la bata espalda | | |
| Manga izquierda | Manga izquierda; Manga izquierdo | | |
| Manga derecha | Manga derecha; Manga derecho | | |
| Cuello izquierdo | Cuello izquierdo | | |
| Cuello derecho | Cuello derecho | | |
| Bolsa izquierda | Bolsa lado izquierdo; Bolsa izquierdo | | |
| Bolsa derecha | Bolsa lado derecho; Bolsa derecho | | |
| Bajo la bolsa izquierda | Bajo de la bolsa izquierdo | | |
| Parte baja izquierda | Inferior izquierdo | | |
| Parte baja derecha | Inferior derecho | | |

## PT_HOSPITA · Hospitalario

| Origen | Regiones del ERP | Claves del ERP | Nota |
|---|---|---|---|
| Pecho izquierdo | Arriba de la bolsa izquierdo; Lado izquierdo | | |
| Pecho derecho | Arriba de la bolsa derecho; Lado derecho | | |
| Frente centrado | Pecho frente; Centro | | |
| Espalda | Bata; Espalda; Bajo de la bata espalda | | |
| Manga izquierda | Manga izquierda | | |
| Manga derecha | Manga derecha | | |
| Cuello izquierdo | Cuello izquierdo | | |
| Cuello derecho | Cuello derecho | | |
| Bolsa izquierda | Bolsa izquierdo | | |
| Bolsa derecha | Bolsa derecho | | |
| Parte baja izquierda | Inferior izquierdo | | |
| Parte baja derecha | Inferior derecho | | |
| Costado izquierdo | Costado izquierdo | | |
| Costado derecho | Costado derecho | | |
| Puño izquierdo | Puño izquierdo | | |
| Puño derecho | Puño derecho | | |

## PT_CHAMARR · Chamarra

| Origen | Regiones del ERP | Claves del ERP | Nota |
|---|---|---|---|
| Pecho izquierdo | Arriba de la bolsa izquierdo; Lado izquierdo | | |
| Pecho derecho | Arriba de la bolsa derecho; Lado derecho | | |
| Frente centrado | Pecho centrado | | |
| Espalda | Bata; Espalda; Bajo de la bata espalda | | |
| Manga izquierda | Manga izquierda | | |
| Manga derecha | Manga derecha | | |
| Cuello izquierdo | Cuello izquierdo | | |
| Cuello derecho | Cuello derecho | | |
| Bolsa derecha | Bolsa derecho | | |
| Bajo la bolsa izquierda | Bajo de la bolsa izquierdo | | |
| Parte baja izquierda | Inferior izquierdo | | |
| Parte baja derecha | Inferior derecho | | |
| Costado derecho | Costado derecho | | |
| Puño izquierdo | Puño izquierdo | | |
| Puño derecho | Puño derecho | | |

## PT_ACCESOR · Accesorios

| Origen | Regiones del ERP | Claves del ERP | Nota |
|---|---|---|---|
| Pecho izquierdo | Arriba de la bolsa izquierdo; Lado izquierdo | | |
| Pecho derecho | Arriba de la bolsa derecho; Lado derecho | | |
| Frente centrado | Centro; Frente | | |
| Espalda | Bata; Bajo de la bata espalda | | |
| Bolsa izquierda | Bolsa izquierdo | | |

## PT_PANTALN · Pantalón

| Origen | Regiones del ERP | Claves del ERP | Nota |
|---|---|---|---|
| Pecho izquierdo | — | | Un logotipo de pecho no tiene lugar fijo en el pantalón: Bordados decide |
| Pecho derecho | — | | Un logotipo de pecho no tiene lugar fijo en el pantalón: Bordados decide |
| Frente centrado | — | | El pantalón no tiene frente centrado |
| Espalda | — | | Un logotipo de espalda no tiene lugar fijo en el pantalón: Bordados decide |
| Costado izquierdo | Costado izquierdo | | |
| Costado derecho | Costado derecho | | |
| Bolsa izquierda | Bolsa izquierdo | | |
| Bolsa derecha | Bolsa derecho | | |

## PT_BERMUDA · Bermuda

Sin equivalencias: la bermuda sólo tiene lados, tapa de bolsa y parte baja en el ERP; Bordados decide dónde va un logotipo de otra prenda.

## PT_CALZADO · Calzado

Sin equivalencias: el calzado no tiene posiciones de bordado dadas de alta en el ERP.

## SIN_CLASE · Sin clase

Sin equivalencias: la prenda no tiene clase en el catálogo del ERP; sin clase no se sabe qué posiciones admite.
