# La posición del bordado y el aro — lo que faltaba de R15, R17 y R18

> Leído del ERP el 2026-09-14, de los módulos `Posiciones` y `SolicitudLogotipos`, que
> no estaban descargados hasta hoy. Esto cierra el pendiente P1 de `ESTADO-Y-SIGUIENTE.md`:
> _"Logotipo: posición con medidas y observaciones"_.

---

## El hallazgo en una frase

**La medida máxima de un logotipo no es del logotipo: es de la posición Y DE LA TALLA.**
Un logo al pecho en una talla CH no tiene el mismo espacio que en una 2XL, y el ERP lo
tiene tabulado talla por talla. Nuestra plataforma hoy guarda **una sola medida por
posición**, igual para todas las tallas.

Y hay una segunda capa: lo que se captura como "ancho" y "alto" de una posición **no es un
centímetro libre, es el diámetro de un aro** — el bastidor físico donde se monta la prenda
para bordarla.

---

## Cómo se identifica una posición

`PosicionCompleta = IdLinea + IdSubLinea + Posc`
(`Unitam.Core/Posiciones/DTO/Posicion.cs:38`)

O sea que **la posición depende de la línea y sublínea de la prenda**, no es una lista
global. Una posición "espalda" de una playera no es la misma fila que la "espalda" de una
bata. La imagen de referencia se llama `{PosicionCompleta}.jpg` (`:43`).

| Campo del ERP                   | Qué es                                    |
| ------------------------------- | ----------------------------------------- |
| `IdPosicionPrenda`              | la llave                                  |
| `IdGrupo`, `Grupo`              | grupo de producto                         |
| `IdLinea`, `IdSubLinea`         | **de qué prenda es esta posición**        |
| `Posc`                          | la posición dentro de esa prenda          |
| `Descripcion`, `Especificacion` | cómo se le dice y su detalle              |
| `IdRegion`, `IdTipoPrenda`      | región del cuerpo y tipo de prenda        |
| `CDiametro`, `VDiametro`        | diámetro                                  |
| `Principal`                     | **la posición por omisión de esa prenda** |
| `Girado`                        | si el bordado va girado                   |
| `Estatus` / `Est`               | si sigue vigente                          |

`Principal` es interesante para el mostrador: hay una posición por omisión por prenda, así
que el primer logotipo no debería obligar a elegir posición.

---

## Las medidas, talla por talla

`spu_MedidasPorTallas_Sel(pIdPosicionPrenda)` devuelve, por cada talla, **dos juegos**
(`Unitam.Core/Posiciones/DTO/Talla.cs`):

|                   | Talla     | Ancho     | Alto     | Diámetro     | Vigente     |
| ----------------- | --------- | --------- | -------- | ------------ | ----------- |
| **Nu** (numérica) | `NuTalla` | `NuAncho` | `NuAlto` | `NuDiametro` | `NuEstatus` |
| **Al** (alfa)     | `AlTalla` | `AlAncho` | `AlAlto` | `AlDiametro` | `AlEstatus` |

Son las dos escalas de talla que UNITAM maneja en paralelo: numérica (32, 34, 36…) y alfa
(CH, M, G…). `AlTalla == "UN"` es **unitalla**, y el ERP la trata aparte: si hay unitalla
marcada, no puede haber otras tallas marcadas al mismo tiempo
(`Unitam.Core/Posiciones/Models/PosicionEditEditor.cs:236 UniTalla()` y
`Unitam.UI/Posiciones/UscPosicionesEdit.cs:807-829`).

---

## Y aquí está el amarre: el ancho y el alto SON aros

`Unitam.UI/Posiciones/UscPosicionesEdit.cs:39`

```
this.listAros = new List<double> { 5.5, 8.5, 11, 13, 28 };
```

Y en `:1193-1225` el ERP **rechaza** cualquier valor de `NuAncho`, `NuAlto`, `AlAncho` o
`AlAlto` que no esté en esa lista. No son centímetros: son los cinco bastidores que existen
en el área de bordado.

Eso conecta con la otra mitad, que vive en `Unitam.Core/SolicitudLogotipos/Models/ManualMedidasEditor.cs:1351`:

| Aro | Holgura (px por cm) |
| --- | ------------------- |
| 5.5 | 50                  |
| 8.5 | 35                  |
| 11  | 32                  |
| 13  | 32                  |
| 28  | 17                  |

`medida = (coordenada final − coordenada inicial) / holgura`, **truncado** a un decimal
(`:1335-1346`). Un aro fuera de la lista da holgura 0 y rompe el cálculo.

Ver `src/lib/medidas-aro.ts`.

---

## Qué significa para la plataforma

1. **La medida máxima por posición tiene que dejar de ser una sola.** Hoy
   `datos-reales/negocio/posiciones-bordado.json` guarda una medida por posición. Son
   dos escalas × N tallas.
2. **La posición depende de línea y sublínea de la prenda.** Ofrecer la misma lista de
   posiciones para toda prenda es incorrecto — es el mismo error que ya se corrigió con
   técnica × tamaño (ver `src/lib/variantes-logo.ts`).
3. **Hay posición principal.** Se puede preseleccionar sin inventar nada.
4. **La talla única es excluyente.** Si la prenda es unitalla, no hay otras tallas.

## Lo que hay que pedirle a sistemas

Una sola consulta, y con eso se llenan los cuatro puntos de arriba:

> Vaciado de `spu_Posiciones_Grd` y, por cada `IdPosicionPrenda`, el de
> `spu_MedidasPorTallas_Sel`. Columnas tal como salen.

Mientras no llegue, la medida por talla es un hueco declarado: no se estima.
