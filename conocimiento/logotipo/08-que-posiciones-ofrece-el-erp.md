# Qué posiciones ofrece el ERP, y cómo las decide — leído del procedimiento

> **Fuente:** `NT-ventas/BD/Stored Procedures/spu_RegionesPrendaPosic_Sel.sql` (14 628 bytes),
> más `Unitam.UI/SolicitudLogotipos/UscImagenPrendaPosicion.cs` y
> `Unitam.Core/Pedidos/DTO/VistaGrupoProducto.cs`. Leído el 2026-09-23.
>
> **Esto cierra el bloqueador B7** de `00-REPORTE.md:265` («el filtro de posiciones por técnica
> vive dentro del SP, invisible desde C#») y los pendientes #10 de
> `05-tecnica-posicion-prenda.md` y #24 de `pendientes.md`. Ya no son incógnitas.

---

## 0. Lo primero, porque cambia cómo se trabaja

**El checkout del ERP está en disco**, en `C:/Users/SISTEMAS 11/Documents/NT-ventas/`: **1 578
procedimientos almacenados y 219 tablas**, más el C#. Varias cosas que este repositorio da por
«hay que pedirle a sistemas» se pueden leer ahora mismo. Lo que **no** está son las FILAS —los
datos viven en la base— ni las imágenes.

Ojo al leer: muchos `.sql` de `BD/Tables/` son **UTF-16LE con BOM**, y un `grep` normal los
ignora en silencio. Hay que usar ripgrep o decodificar antes.

---

## 1. La pantalla de los puntitos

Las trabajadoras eligen dónde va el bordado tocando un punto sobre el dibujo de la prenda. Lo
pinta `UscImagenPrendaPosicion.cs`, no el manual de medidas (ahí el bloque está comentado).

```csharp
t.CoordinateX = r.Left - 103;     // UscImagenPrendaPosicion.cs:212, :284, :418
t.CoordinateY = r.Top  + 10;
t.Forma = Shape.Oval; t.Width = 12; t.Height = 12;
t.Color = Color.RoyalBlue; t.ColorOver = Color.GreenYellow;
```

Tres cosas que no estaban escritas en ningún sitio:

- **Las coordenadas llevan un desfase fijo**: `−103` en X y `+10` en Y. Idéntico en las cinco
  copias del código. Sin él, el punto cae fuera de la prenda. `PoscTop`/`PoscLeft` son píxeles
  del espacio de esa JPG concreta, **no porcentajes**.
- **El lienzo es un PictureBox de 568 × 388 en modo `Zoom`** (`.Designer.cs:128,133`). Eso acota
  el pendiente B2, que barajaba 667×615 / 500 / 400.
- **Si ninguna posición de una región sobrevive al filtro, el punto ENTERO no se dibuja**
  (`:311-321` y `:352`). No es que la lista se acorte: el puntito no existe. Los dos mensajes
  que lo explicarían siguen comentados en `ManualMedidasEditor.cs:2856-2866`.

Y un filtro que nadie había visto: **las posiciones cuya descripción contiene «TEXTO» se
separan** (`:295-309`). Si el logotipo es personalizado solo se ofrecen esas; si no, se excluyen
todas. **El bordado de texto y el de logotipo no comparten puntos.**

## 2. El dibujo de la prenda

`VistaGrupoProducto.cs:21` — `GruposSolicitud\<Id_Clase>\<vista_nombre>.jpg`, por ejemplo
`GruposSolicitud\PT_CHAMARR\vista_frente_chamarra_rain_shield.jpg`. Se descarga por HTTP
(`ImageLoader.FromUrl`), y **no hay ni un `.jpg` en todo el checkout**: hay que pedirlas.

---

## 3. `spu_RegionesPrendaPosic_Sel` — qué hace con cada parámetro

Devuelve **siempre tres tablas**: (0) las casillas del dibujo, (1) las posiciones ofrecibles con
su descripción ya armada, (2) el detalle de medidas talla por talla.

| Parámetro | Qué hace |
| --- | --- |
| `@pVista_Nombre` | Elige **qué dibujo** se ve y **qué casillas** se pintan encima. Es también el nombre del JPG. |
| `@pClase` | La familia de prenda (`PT_CAMISA`, `PT_CHAMARR`…). Filtra regiones y posiciones. |
| `@pIdTipoPrenda` | El modelo concreto dentro de esa clase. Filtra **solo las posiciones**, nunca las regiones: por eso dos camisas distintas ofrecen posiciones distintas compartiendo dibujo. |
| **`@pTipoMediano`** | **NO SE USA.** Está en la firma, el C# lo manda (`Spu_RegionesPrendaPosic_Sel.cs:17`) y no aparece ni una vez en el cuerpo. Parámetro muerto. |
| `@pIdTipoLogo` | **Decide la rama entera.** Ver abajo. |
| `@pGirado` | `'1'` → solo giradas, `'2'`/`'0'` → solo no giradas, **cualquier otra cosa → sin filtro**. El default de la firma es `3`, así que si no se manda, no filtra. **En impreso y vinil está comentado: no filtra nada.** |
| `@pBordado3D` | Filtra por `pvcatloxlin.obs LIKE '%3D%'`: `1` solo 3D, `2` solo las que no lo son, `0` todas. Solo actúa en bordado normal. |

### Las tres ramas de `@pIdTipoLogo`

- **`= 2` (bordado con aplicación).** Amplía las regiones a `PT_CAMISA`, `PT_BLUSA` y `PT_OVEROL`
  aunque la prenda sea de otra clase, y **excluye todo lo que diga Manga, Cuello o Bastilla**.
  Solo ofrece posiciones donde quepa algo grande: `Diametro > 8.5 OR Ancho > 8.5 OR Alto > 8.5`.
  Y acepta posiciones parcialmente dadas de baja (`Estatus <> 2` en vez de `= 1`).
- **`= 3` (impreso) o `= 8` (vinil).** Regiones estrictas de `@pClase`, y solo posiciones de
  sublínea `'05'` o `'09'` respectivamente.
- **Cualquier otro valor (bordado normal).** Regiones estrictas de `@pClase`, y posiciones de
  sublínea distinta de `'05'` y `'09'`.

### La descripción que ve mostrador se ARMA en el procedimiento

No sale de una columna. Es `pvcatloxlin.descr` + todas las medidas de esa posición concatenadas
(`FOR XML PATH` + `STUFF`) + `(GIRADO)` cuando aplica:

```
[CH-XG X: 10.0 Y: 7.0]      ancho × alto
[CH-XG D: 8.0]              diámetro
```

Y el modo lo deciden **dos banderas**, tal como declara `posicion-talla.ts`: `C_Diametro = 'S'`
activa el modo diámetro, **salvo** que `V_Diametro` sea `'W'` o `'H'`, que devuelve a ancho/alto.
Es la confirmación de los cuatro modos.

---

## 4. Lo que sigue sin poderse saber desde aquí

Las **filas** de `pvuRegionPrenda` —las 12 casillas de frente y 3 de espalda con sus
`PoscTop`/`PoscLeft`— **no están en el checkout**. Se buscó a fondo: los 1 578 procedimientos, las
219 tablas, `.svn/pristine/` completo (6 163 copias), y con decodificación UTF-16. No hay un solo
`INSERT INTO pvuRegionPrenda` ni datos embebidos en C#. Solo la definición vacía y el código que
las lee.

Se sacan con una consulta contra la base de producción, y la petición ya está redactada en
`docs/PETICION A SISTEMAS.md`.

**El reparto no hay que adivinarlo:** `pvuPosicionPrenda.Id_Region` es la columna que une cada
posición con su casilla. Lo confirman `ManualMedidasRepository.cs:69`, el `INNER JOIN` de
`spu_PosicionesPorRegion_Sel` y la firma `ObtienePosicionesPorRegion`. El volcado que tenemos
hoy no la trae — ese es el hueco exacto.
