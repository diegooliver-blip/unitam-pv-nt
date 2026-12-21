# Instalar `Usp_InsSolicitudLogoPv` v1 — solicitud de logotipo sin pedido

**Para:** Sistemas. **Archivo:** `docs/erp/Usp_InsSolicitudLogoPv.v1.sql`. **Base:** `UNITAM`.
La plataforma **no** lo instala ni lo ejecuta hasta que Sistemas lo dé de alta.

## Qué hace

Da de alta **un** logotipo nuevo con el folio `L` de la sucursal, **sin crear pedido**:
`pvcatlogotipos`, `pvcatlogstatus`, `pvlogoautorizacion`, `pvlogoobserv`, `pvcatlogohil`,
posiciones (`spu_GuardaPosicionesSolicitudLogotipo_Ins`) y contorno
(`spu_pvuPuntContornoImgLogo_Ins`). No toca `pvpedidos`, ninguna tabla de pedido ni el folio `P`.
Devuelve un resultset: `refLogo, cve_logotipo`. La imagen (JPG) la sube después el servicio de la
plataforma por el mismo camino que ya usa el pedido.

Firma: `EXEC dbo.Usp_InsSolicitudLogoPv @json = N'…'` (`@json NVARCHAR(MAX)`).

## Por qué

En el NT de escritorio la solicitud de logotipo es una transacción **separada** del pedido
(`Spu_SolLogInsertaNvoLog` + `Spu_SolLogInsertaHilos` + imagen; ver
`conocimiento/logotipo/06-alta-y-uso-en-pedido.md`). En la plataforma el logotipo sólo nacía dentro
de `Usp_InsPedidoPv`, así que una digitalización sola obligaba a levantar un pedido que no existe.
Sucursal lo reportó el 21-dic-2026 (comentario 12).

## De dónde sale el código

Es `Usp_InsPedidoPv` v4.9 recortado, **sin lógica nueva de alta**: validaciones de sucursal, usuario
y agente (v4.9 líneas 144-222), alta con folio único (405-516), posiciones (518-580) y contorno
(582-617), copiadas tal cual. Las cinco diferencias están listadas en la cabecera del `.sql` y
marcadas en el cuerpo con `SOLICITUD:`. Lleva la misma marca `PVNT_SUCURSAL_REAL=1` de la v4.8+: la
sucursal es la del JSON, y el servicio aplica la misma compuerta que al pedido (sesión firmada,
usuario y agente de esa sucursal).

## Cómo instalar

1. Respaldar no hace falta: es un objeto **nuevo** (`CREATE OR ALTER`). Requiere que ya esté
   instalada la v4.9 de `Usp_InsPedidoPv` (usa los mismos SP auxiliares y tablas).
2. Ejecutar `Usp_InsSolicitudLogoPv.v1.sql` completo en `UNITAM`.
3. Dar `EXECUTE` sobre `dbo.Usp_InsSolicitudLogoPv` a la misma cuenta que ejecuta `Usp_InsPedidoPv`.
4. Comprobar: `SELECT OBJECT_ID('dbo.Usp_InsSolicitudLogoPv', 'P');` debe regresar un número.
   El servicio lo detecta solo (`GET /erp/capacidades` → `solicitudDeLogotipo: true`); no hay que
   reiniciarlo.

## Cómo probar en PRUEBAS

Con un usuario activo que tenga asignada `PRUEBAS` y sea agente ahí, y un cliente con clave:

```sql
BEGIN TRAN;
EXEC dbo.Usp_InsSolicitudLogoPv @json = N'{
  "general": {"cveSucursal":"PRUEBAS","cveCte":"<clave de cliente>","agente":"<agente>","qGenera":"<usuario>","idempotencia":"prueba-0001"},
  "logotipos": [{"refLogo":"NPRUEBA01","descripcion":"PRUEBA SOLICITUD","ancho":"8.0","alto":"5.0",
    "tamano":"<tamaño>","cveTamano":"<clave de tamaño>","codigoDigit":"<código>","cveTipoTela":"<tela>",
    "numHilos":"1","tipoLogo":"<técnica>","itemNmbr":"<artículo de la tela>","tieneImagen":0,
    "observacion":"PRUEBA","autorizacion":[{"celular":8330000000,"correo":""}],
    "hilos":[{"cveColor":"<color>","num":"1"}]}]
}';
-- Debe regresar refLogo = NPRUEBA01 y la clave nueva (serie L de PRUEBAS + consecutivo).
SELECT TOP 1 * FROM dbo.pvcatlogotipos WHERE cve_sucursal = 'PRUEBAS' ORDER BY DEX_ROW_ID DESC;
SELECT COUNT(*) FROM dbo.pvpedidos WHERE cve_sucursal = 'PRUEBAS' AND fecha >= CAST(GETDATE() AS date); -- no cambia
ROLLBACK TRAN;  -- deja PRUEBAS como estaba (el consecutivo 'L' también regresa)
```

Los valores entre `< >` son del catálogo vivo: tómalos de un logotipo reciente de PRUEBAS; aquí no se
inventan. Casos de rechazo a comprobar (cada uno con `RAISERROR` y sin escribir nada): sucursal que
no existe, sucursal sin serie `L`, usuario sin la sucursal, agente que no es de la sucursal, dos
logotipos en `logotipos[]`, `cveCte` vacío.

## Cómo quitarlo

```sql
DROP PROCEDURE dbo.Usp_InsSolicitudLogoPv;
```

No deja tablas ni columnas. Al quitarlo, la plataforma vuelve a decir «pendiente de enviar: falta
instalar la solicitud de logotipo en el punto de venta» y guarda las solicitudes en la tablet; nunca
las manda como pedido. Los logotipos ya creados se quedan (son logotipos normales del NT).

## Pendiente de confirmar (no lo decide este procedimiento)

- **Cobro:** la solicitud va sin cobro; la observación del logotipo dice «DIGITALIZACIÓN PENDIENTE DE
  COBRO…» para cobrarla en el primer pedido que lo use.
- **Mostrador:** el NT no admite al cliente mostrador en la solicitud; la plataforma lo impide antes
  de llamar. El procedimiento sólo exige que venga `cveCte`.
- **Idempotencia:** `general.idempotencia` no se guarda en el ERP; la repetición la corta el servicio.
