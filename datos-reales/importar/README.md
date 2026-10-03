# Qué pedirle a sistemas, y cómo entra al sistema sin tocar código

Seis de los pendientes de v33 no son preguntas de negocio: son **cinco consultas a la base
del ERP**. El código fuente ya lo tenemos; lo que falta son las filas.

Esta carpeta es el buzón. Sistemas deja aquí los CSV, se corre un comando, y los datos
entran. **Nadie tiene que escribir código, y nadie tiene que capturar nada a mano.**

```sh
npm run datos:importar          # lee lo que haya en esta carpeta y lo carga
npm run datos:importar -- --ver # dice qué falta, sin escribir nada
```

Lo que no llegue se queda PENDIENTE y se sigue declarando en pantalla. El importador
**nunca rellena un hueco con un valor plausible**: si un CSV viene incompleto, lo dice y
deja el archivo como estaba.

---

## 1 · `hilos.csv` — el catálogo de hilos · pendiente #19

Sin esto, toda sugerencia de hilo sale marcada DEMO y la ficha se imprime con la
advertencia. Es el pendiente que más pesa.

```sql
SELECT cve_color, color, rgb, activo FROM pvcatcolor ORDER BY color, cve_color;
```

| Columna     | Qué es                                                      |
| ----------- | ----------------------------------------------------------- |
| `cve_color` | clave INTERNA del ERP (`01`, `17`, `B4`…). **No es la clave IRIS**: esa va dentro de `color` (ej. `ROJO 1018`) y es por la que el importador cruza con la carta |
| `color`     | el nombre (ej. `Rojo 1018`)                                 |
| `rgb`       | el color real, en formato `rgb(196,30,42)`                  |
| `activo`    | 1 / 0 — un hilo dado de baja no se puede elegir             |

Encabezado esperado: `cve_color,color,rgb,activo`

---

## 2 · `telas.csv` — las telas de muestra · pendiente #20

Sin esto la lista de telas sale a medias. **Ojo:** el objetivo de v33 es que la técnica
**no** filtre la tela, así que lo que se necesita es el catálogo COMPLETO, no el recortado
por `Id_TipoLogo`. La columna se pide igual, para poder documentar qué restringía cada
técnica y poder revertir con datos.

```sql
SELECT t.cve_tela, t.ITEMNMBR AS art, i.ITEMDESC AS descripcion, t.Id_TipoLogo
FROM pvuTipoTela t
LEFT JOIN unita..IV00101 i
  ON CASE WHEN LEN(t.ITEMNMBR) = 15 THEN i.itemnmbr ELSE SUBSTRING(i.itemnmbr,1,13) END = t.itemnmbr;
```

Encabezado esperado: `cve_tela,art,descripcion,id_tipologo`

---

## 3 · `regiones.csv` — las casillas del dibujo · pendiente #21

Son las **12 posiciones de frente y 3 de espalda** que Diego describió. El conteo ya lo
tenemos; faltan sus coordenadas para poder dibujarlas donde de verdad van.

```sql
SELECT r.Id_Region, r.vista_nombre, r.Id_Clase, r.NombreRegion, r.PoscTop, r.PoscLeft,
       v.Descripcion AS vista, v.Id_TipoPrenda
FROM pvuRegionPrenda r
LEFT JOIN pvuVistasTiposPrenda v
  ON v.NombreArchivoVista = r.vista_nombre AND v.Id_Clase = r.Id_Clase;
```

Encabezado esperado: `id_region,vista_nombre,id_clase,nombre_region,posc_top,posc_left,vista,id_tipoprenda`

---

## 4 · `posiciones.csv` — el resto de los tipos de prenda · pendientes #30 y #31

Hoy tenemos **9 548 renglones de un solo tipo de prenda** (Polo Caballero). El mismo
volcado para todos los demás cierra el pendiente #30.

Y trae **dos columnas que el volcado anterior no tenía** y que cierran el #31: sin
`C_Diametro` y `V_Diametro` no se puede distinguir "13 cm de aro" de "13 cm de tela", y el
ajuste lo declara inferido cada vez.

```sql
SELECT pp.Id_PosicionPrenda, pp.Lin, pp.SubLin, pp.ClavePosic, pp.Id_Clase, pp.Id_TipoPrenda,
       pp.Id_Region, pp.C_Diametro, pp.V_Diametro, ISNULL(pp.Girado,0) AS Girado, pp.Estatus,
       pd.Talla, pd.Ancho, pd.Alto, pd.Diametro,
       lin.descr AS Descripcion, lin.obs AS Especificacion, tp.Descripcion AS TipoPrenda
FROM pvuPosicionPrenda pp
INNER JOIN pvuPosicionPrendaDetalle pd ON pd.Id_PosicionPrenda = pp.Id_PosicionPrenda
LEFT JOIN pvcatloxlin lin ON lin.lin = pp.Lin AND lin.sblin = pp.SubLin
                         AND lin.posc = pp.ClavePosic AND lin.cve_gpo_gp = pp.Id_Clase
LEFT JOIN pvuTiposPrenda tp ON tp.Id_TipoPrenda = pp.Id_TipoPrenda AND tp.Id_Clase = pp.Id_Clase;
```

Encabezado esperado:
`id_posicionprenda,lin,sublin,clavepnosic,id_clase,id_tipoprenda,id_region,c_diametro,v_diametro,girado,estatus,talla,ancho,alto,diametro,descripcion,especificacion,tipoprenda`

(el importador tolera `clavepnosic` o `clavepposic`; compara sin acentos y sin mayúsculas)

### 4.bis · `tipos-prenda-detalle.csv` — obligatorio junto con `posiciones.csv`

Sin esta tabla ninguna posición sabe a qué modelo aplica, y el importador **se niega a
escribir** (antes escribía la matriz con `genericos: []` y borraba las posiciones del
Polo Caballero). Es la misma tabla con la que el ERP cruza la clave del pedido
(`spu_ValMedLogoXPedido.sql:40`: `h.SKU = substring(d.clave,1,10)`).

```sql
SELECT SKU, Id_TipoPrenda FROM pvuTiposPrendaDetalle;
```

Encabezado esperado: `sku,id_tipoprenda`. Si algún tipo de prenda de `posiciones.csv`
no tiene ningún SKU aquí, el importador no escribe nada y dice cuál falta.

---

## 5 · Las imágenes de posición · pendiente #29

No son una consulta: son archivos. El ERP los busca como `{Lin}{SubLin}{ClavePosic}.jpg`
(`MedidasPosicItem.cs`). Van en `public/posiciones/` con ese mismo nombre.

No hacen falta todas de golpe: con las diez posiciones más usadas la previsualización ya
sirve, y las demás caen después.

---

## Lo que NO puede contestar sistemas

Estos cuatro son de negocio y siguen abiertos en `conocimiento/negocio/pendientes.md`:

| #   | Pregunta                                                    | Quién         |
| --- | ----------------------------------------------------------- | ------------- |
| 22  | ¿8 × 7.6 es el tamaño fijo del logotipo chico o su máximo?  | Diego         |
| 25  | ¿Qué es un "área" del bordado para las colaboradoras?       | Colaboradoras |
| 26  | ¿Por qué se restringió la tela de muestra?                  | Producción    |
| 27  | ¿Cuántas digitalizaciones extra al mes por esa restricción? | Colaboradoras |
