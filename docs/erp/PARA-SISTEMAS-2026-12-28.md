# Para Sistemas · lo que está en el ERP y lo que falta (28-dic-2026)

Leído de la base viva (`UNITAM`) el 28-dic-2026, **sólo con SELECT**. La plataforma no instala nada en
la base.

## Ya instalado

| Objeto | Desde | Comprobación |
|---|---|---|
| `Usp_InsPedidoPv` **v4.9** (sucursal real + folio único) | 16-dic-2026 16:19 | La definición viva es **idéntica**, renglón por renglón, a `docs/erp/Usp_InsPedidoPv.v4.9.sql` (906 renglones, 0 diferencias). Lleva la marca `PVNT_SUCURSAL_REAL=1`. |

Efecto visible: desde el 17-dic los pedidos de la plataforma (`Id_Origen = 6`) ya caen en su sucursal.
Al 28-dic: NORTE 13 (5 activos), EJERCITO 2, PRUEBAS 6.

## URGENTE (30-dic-2026): permiso para dar de alta clientes

- Script: `docs/erp/PERMISO-ALTA-DE-CLIENTES.sql` (trae comprobación y cómo deshacerlo).
- Qué falta: SELECT, INSERT y DELETE en `SEGURIDAD.dbo.pvClienteSAT` para el usuario del bridge. Hoy ni siquiera
  puede abrir esa base (Msg 916), y `spu_GuardaCliente` siempre escribe ahí.
- Efecto: ningún cliente nuevo se puede dar de alta desde la plataforma. No hay que reinstalar nada después de darlo.

## Falta, en este orden

1. **El cambio B de `spu_Pedidos_Ins_Upd`: que el escritorio tampoco repita folio.**
   - Instructivo: `docs/erp/FOLIO-UNICO-para-Sistemas.md`, §B.
   - Estado: el objeto se modificó el 10-dic-2026, pero no trae el cambio. Su renglón 949 sigue
     leyendo `isnull(max(consecutivo), 0) + 1` sin candado.
   - Por qué importa: la v4.9 ya no repite folios desde la plataforma, pero dos escritorios, o un
     escritorio que lee antes de que la plataforma aparte su número, todavía pueden repetirlo.
2. **`Usp_InsSolicitudLogoPv` v1: solicitud de logotipo sin pedido (comentarios 7, 11 y 12 de la V12).**
   - Instructivo: `docs/erp/INSTALAR-Usp_InsSolicitudLogoPv.md`. Su requisito, la v4.9, ya está.
   - Estado: **no existe** en la base.
   - Mientras falte, la tablet guarda las solicitudes y dice que esperan a Sistemas. Nada se pierde,
     pero tampoco llegan al NT.

## No pide nada en el SQL (30-dic-2026)

- «Tienda o almacén» por talla: usa `cant_tienda` y `cant_almpt`, que la v4.9 ya recibe.
- Para armar la carpeta de IIS: `docs/ARMAR-CARPETA-IIS.md`.
