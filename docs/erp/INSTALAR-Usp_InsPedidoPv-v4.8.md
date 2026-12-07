# Instalar `Usp_InsPedidoPv` v4.8

Para Sistemas. Orden de Dirección del 7-dic-2026: la plataforma ya es real. Cada colaborador entra
con su cuenta del NT y su pedido debe quedar en **su** sucursal, con la serie y el folio de esa
sucursal. **No está instalada**: se escribió y se revisó sólo con lecturas (ver §6).

> **Mientras la v4.8 no se instale, todo pedido de la plataforma sigue cayendo en PRUEBAS**, venga
> la sucursal que venga en el JSON. La plataforma lee la definición instalada y busca la marca
> `PVNT_SUCURSAL_REAL=1`; si no la encuentra, no manda pedidos a sucursales reales.

| Archivo | Qué es |
|---|---|
| `docs/erp/Usp_InsPedidoPv.v4.8.sql` | La versión nueva (`ALTER PROCEDURE`). Parte de la v4.7 e incluye todo lo de la v4.7. |
| `docs/erp/Usp_InsPedidoPv.v4.7.sql` | La v4.7 (entregada el 4-dic, **no instalada** al 7-dic). |
| `docs/erp/Usp_InsPedidoPv.v4.6.sql` | Lo que hoy está vivo. Idéntico a `OBJECT_DEFINITION` leído el 7-dic-2026 (última modificación del objeto: 30-nov-2026). |

**Ojo: la v4.8 trae también la v4.7.** Lo vivo es la v4.6, así que instalar la v4.8 instala de una
vez el surtido, el descontinuado, el prospecto, el equipo y el peso de la v4.7. Lo de la v4.7 se
comprueba con su propio instructivo (`INSTALAR-Usp_InsPedidoPv-v4.7.md`, §4). No hace falta instalar
la v4.7 antes.

## 1. Qué cambia y por qué

| Dato | v4.6 / v4.7 | v4.8 |
|---|---|---|
| Sucursal del pedido | `SET @CveSucursal='PRUEBAS'`: siempre PRUEBAS | `general.cveSucursal` del JSON, recortada y en mayúsculas |
| Serie y folio del pedido | los de PRUEBAS (`PB`) | los de la sucursal: `pvcatsucfolio`, `tipo_docto = 'P'` |
| Clave de logotipo nuevo o recodificado | serie `PB` | serie de la sucursal: `pvcatsucfolio`, `tipo_docto = 'L'` |
| `general.qGenera` | se guardaba sin revisar | se valida |
| `general.agente` | se guardaba sin revisar | se valida |

Validaciones nuevas. Van al principio, antes de leer partidas y antes de abrir la transacción: un
pedido rechazado no gasta folio ni escribe nada. Cada una termina con `RAISERROR` 16 y el mensaje
que se indica.

| # | Qué revisa | Mensaje |
|---|---|---|
| a | Viene `general.cveSucursal` y existe en `pvcatsucursal` | `El pedido no trae sucursal (general.cveSucursal).` / `La sucursal X no existe en el catálogo de sucursales.` |
| b | La sucursal tiene serie de pedidos (`pvcatsucfolio`, `tipo_docto = 'P'`, serie no vacía) | `La sucursal X no tiene serie de pedidos asignada.` |
| c | Si el pedido da de alta o recodifica logotipos: la sucursal tiene serie de logotipos (`tipo_docto = 'L'`) | `La sucursal X no tiene serie de logotipos asignada: no se puede dar de alta ni recodificar un logotipo en ella.` |
| d | `general.qGenera` existe en `pvcatusuarios` con `status = 'S'` | `El pedido no trae quién lo captura (general.qGenera).` / `El usuario U no existe o no está activo en el NT: no puede capturar pedidos.` |
| e | Quien captura tiene esa sucursal en `pvcatusu_suc` | `El usuario U no tiene asignada la sucursal X.` |
| f | `general.agente` existe en `pvcatusuarios` con `status = 'S'` y `agente = 'S'`, y tiene esa sucursal en `pvcatusu_suc` | `El pedido no trae agente (general.agente).` / `El agente A no existe, no está activo o no está marcado como agente en el NT.` / `El agente A no es vendedor de la sucursal X.` |

Notas:

- **El agente se valida como el NT llena su lista de vendedores.** Es la condición de
  `spu_Agentes_Sucursal_Lkp` (definición viva del 7-dic-2026), con su excepción: fuera de `MATRIZ` y
  `PRUEBAS`, los usuarios `DISTPEDIDOS` y `JBARRIOS` no son agentes. Por eso el procedimiento conserva
  un `IN ('MATRIZ', 'PRUEBAS')`: es esa excepción, no un resto de pruebas.
- **`JBARRIOS` deja de servir fuera de PRUEBAS.** Los 19 pedidos de la plataforma con `Id_Origen = 6`
  llevan agente y captura `JBARRIOS` (18) o `PRUEBAS` (1). En PRUEBAS los dos siguen pasando. En una
  sucursal real, un pedido con agente `JBARRIOS` se rechaza con el mensaje de (f).
- **La validación (c) es nueva y no la pide el escritorio.** De las 108 sucursales con serie de
  pedidos, 107 tienen serie de logotipos; `XALAPA2` no. Sin (c), un logotipo nuevo en esa sucursal
  nacería con la clave sin serie.
- **Lo demás no se tocó.** Folio `P`, folio `L`, alta del logotipo, posiciones, contorno,
  recodificación (`Spu_SolLogGeneraRecodificacion @Sucursal = @CveSucursal`), referencia de banco
  (`spReferenciaBanco @CveSucursal`) y todas las tablas del pedido ya usaban `@CveSucursal`. La
  existencia se sigue leyendo de `ALM PT`, igual que `spu_Pedidos_Ins_Upd` (:535), que tampoco la
  toma del almacén de la sucursal.
- **Marca.** El archivo trae la línea `-- PVNT_SUCURSAL_REAL=1` dos veces: en el encabezado y dentro
  del cuerpo, después de `BEGIN`. Hay que ejecutar el archivo completo, con su encabezado.

**Compatibilidad.** El JSON no cambia de forma. Cambia su efecto: `general.cveSucursal`,
`general.agente` y `general.qGenera` ahora se obedecen y se validan. Con la plataforma actual, que
manda `PRUEBAS` y `JBARRIOS`, los pedidos siguen entrando a PRUEBAS como hoy.

### Pendiente que decide Sistemas: el folio se comparte con el escritorio

En el `.sql` está marcado como `-- PENDIENTE v4.8:`. En una sucursal real, el NT de escritorio y la
plataforma toman folios del mismo renglón de `pvcatsucfolio`:

- `spu_Pedidos_Ins_Upd` lee el consecutivo sin candado (:946-951) y lo actualiza después (:992).
- `Usp_InsPedidoPv` lo lee con `UPDLOCK, HOLDLOCK` y lo actualiza al final de su transacción. Ese
  candado no detiene la lectura del escritorio (la base no tiene `READ_COMMITTED_SNAPSHOT`, y un
  candado de actualización convive con una lectura).
- `pvpedidos` no tiene índice único por sucursal + serie + folio (su única llave es `DEX_ROW_ID`).

Si un pedido del escritorio y uno de la plataforma se guardan al mismo tiempo en la misma sucursal,
los dos pueden salir con el mismo folio. En PRUEBAS no pasaba porque nadie más captura ahí. Lo mismo
aplica al folio `L` de logotipos. No se cambió el orden de candados porque no se puede probar con
sólo lectura.

## 2. Respaldo previo

En SSMS, conectado a la base **UNITAM** del servidor del ERP, con «Resultados a texto» y el máximo
de caracteres por columna en 65535 o más (o «Resultados a archivo»):

```sql
SELECT OBJECT_DEFINITION(OBJECT_ID('dbo.Usp_InsPedidoPv'));
```

Guardar la salida como `Usp_InsPedidoPv.respaldo-v4.6-<fecha>.sql` y compararla con
`docs/erp/Usp_InsPedidoPv.v4.6.sql`. Si difieren, alguien cambió el procedimiento después del
7-dic: no instalar y avisar. (Si lo vivo ya es la v4.7, comparar contra `Usp_InsPedidoPv.v4.7.sql`:
la v4.8 se instala igual, porque parte de ella.)

Otra forma, que no recorta el texto: clic derecho sobre el procedimiento → «Script Stored Procedure
as» → «ALTER To» → archivo.

## 3. Cómo instalar

1. Hacer el respaldo de §2.
2. Abrir `docs/erp/Usp_InsPedidoPv.v4.8.sql` **como UTF-8** (trae acentos en los mensajes) y
   ejecutarlo completo, desde la primera línea. Es un solo `ALTER PROCEDURE`.
3. Correr las comprobaciones de §4.
4. Avisar al equipo de la plataforma: el servicio detecta la marca solo, pero el envío a
   sucursales reales se enciende del lado de la plataforma.

## 4. Cómo comprobar sin levantar un pedido

La marca quedó instalada (debe dar `1` en las dos columnas):

```sql
SELECT CASE WHEN m.definition LIKE '%PVNT_SUCURSAL_REAL=1%' THEN 1 ELSE 0 END AS marca_sucursal_real,
       CASE WHEN m.definition NOT LIKE '%SET @CveSucursal=''PRUEBAS''%' THEN 1 ELSE 0 END AS ya_no_fija_pruebas,
       o.modify_date
FROM sys.sql_modules m
JOIN sys.objects o ON o.object_id = m.object_id
WHERE m.object_id = OBJECT_ID('dbo.Usp_InsPedidoPv');
```

Sucursales que pueden recibir pedidos y con qué serie (el 7-dic: 108 con serie `P`, 107 con serie `L`):

```sql
SELECT RTRIM(p.cve_sucursal) AS sucursal, p.serie AS serie_pedidos, p.consecutivo AS folio_actual,
       l.serie AS serie_logotipos, l.consecutivo AS logotipo_actual
FROM dbo.pvcatsucfolio p WITH (NOLOCK)
LEFT JOIN dbo.pvcatsucfolio l WITH (NOLOCK) ON l.cve_sucursal = p.cve_sucursal AND l.tipo_docto = 'L'
WHERE p.tipo_docto = 'P'
ORDER BY 1;
```

Si un usuario pasará las validaciones en una sucursal (cambiar los dos valores):

```sql
DECLARE @usuario VARCHAR(15) = 'JBARRIOS', @sucursal VARCHAR(15) = 'PRUEBAS';
SELECT u.cve_usuario, u.status, u.agente,
       CASE WHEN EXISTS (SELECT 1 FROM dbo.pvcatusu_suc s WHERE s.cve_usuario = u.cve_usuario AND s.cve_sucursal = @sucursal)
            THEN 1 ELSE 0 END AS tiene_la_sucursal,
       CASE WHEN u.status = 'S' AND EXISTS (SELECT 1 FROM dbo.pvcatusu_suc s WHERE s.cve_usuario = u.cve_usuario AND s.cve_sucursal = @sucursal)
            THEN 1 ELSE 0 END AS puede_capturar,
       CASE WHEN u.status = 'S' AND u.agente = 'S'
             AND EXISTS (SELECT 1 FROM dbo.pvcatusu_suc s WHERE s.cve_usuario = u.cve_usuario AND s.cve_sucursal = @sucursal)
             AND (@sucursal IN ('MATRIZ', 'PRUEBAS') OR u.cve_usuario NOT IN ('DISTPEDIDOS', 'JBARRIOS'))
            THEN 1 ELSE 0 END AS puede_ser_agente
FROM dbo.pvcatusuarios u WITH (NOLOCK)
WHERE u.cve_usuario = @usuario;
```

Medido el 7-dic-2026: 885 usuarios activos; 876 tienen al menos una sucursal con serie de pedidos
(9 no tienen ninguna y no podrán capturar); 553 agentes válidos en 557 pares agente–sucursal. Tres
sucursales con serie de pedidos no tienen ningún agente válido y por lo tanto no pueden recibir
pedidos de la plataforma: `GRANITE`, `RYOBI` y `XALAPA2`. Tres sucursales del catálogo no tienen
serie de pedidos: `CABOS2`, `COATZA2` y `RENO2`.

## 5. Prueba sugerida, en PRUEBAS

Anotar antes el folio actual:

```sql
SELECT tipo_docto, serie, consecutivo FROM dbo.pvcatsucfolio WITH (NOLOCK)
WHERE cve_sucursal = 'PRUEBAS' AND tipo_docto IN ('P', 'L');
```

1. **Pedido normal.** Desde la plataforma, con un usuario que tenga PRUEBAS asignada y sea agente
   ahí (el 7-dic: 16 usuarios activos con PRUEBAS, 2 de ellos agentes; `JBARRIOS` es uno), levantar
   el pedido de la Prueba 1 de la v4.7: modelo `BLCSML0B5501D`, talla `0M`, 2 piezas, sin bordado,
   lista MENUDEO. Debe guardarse con serie `PB` y el folio siguiente, y cumplir además la tabla de
   §4 del instructivo de la v4.7.
2. **Rechazos.** Cada uno debe devolver su mensaje de §1 y **no** mover el consecutivo de
   `pvcatsucfolio` (repetir la consulta de arriba después de cada intento):
   - sucursal que no existe (`general.cveSucursal = 'NOEXISTE'`) → mensaje (a);
   - usuario activo que no tiene PRUEBAS asignada → mensaje (e);
   - agente con `agente = 'N'` → mensaje (f).
   La plataforma no deja armar estos casos desde la pantalla; el equipo de la plataforma puede
   mandarlos desde su arnés de pruebas cuando Sistemas lo pida.
3. **Primera sucursal real.** Antes de abrirla a mostrador, levantar un pedido de prueba acordado
   con la sucursal y revisar serie, folio, agente y `qgenera`:

```sql
SELECT TOP 5 RTRIM(cve_sucursal) AS sucursal, serie, folio, numero, RTRIM(agente) AS agente,
       RTRIM(qgenera) AS qgenera, cve_iva, total, monto_apartado, RefBanco, Id_Origen, fechagen
FROM dbo.pvpedidos WITH (NOLOCK)
WHERE Id_Origen = 6
ORDER BY fechagen DESC;
```

## 6. Cómo se validó (sin ejecutar) y qué falta

- La definición viva se leyó con `OBJECT_DEFINITION` el 7-dic-2026: es la v4.6, carácter por
  carácter igual a `Usp_InsPedidoPv.v4.6.sql`.
- La v4.8 se generó a partir del texto de la v4.7 con cuatro inserciones (encabezado, marca en el cuerpo, bloque de
  validaciones y comentario del pendiente) y dos reemplazos (la declaración de `@CveSucursal` y la
  línea que la fijaba en PRUEBAS); el resto
  del cuerpo es el de la v4.7 sin tocar.
- Tablas y columnas de las validaciones, revisadas en `sys.columns`: `pvcatsucursal.cve_sucursal`,
  `pvcatsucfolio.cve_sucursal / tipo_docto / serie / consecutivo`, `pvcatusuarios.cve_usuario /
  status / agente`, `pvcatusu_suc.cve_usuario / cve_sucursal`. Todas `varchar`/`char` con
  intercalación `SQL_Latin1_General_CP1_CI_AS` (no distingue mayúsculas).
- `pvcatusuarios.cve_usuario` no tiene repetidos; `pvcatsucfolio` no tiene dos renglones `P` ni
  dos `L` para una misma sucursal, y ninguna serie `P` ni `L` se repite entre sucursales.
- Fuera de comentarios, el archivo ya no contiene `'PRUEBAS'` salvo en la excepción de agentes de
  (f); no contiene `'PB'` ni `'C-PRUEBA'`.
- **No se compiló contra la base.** Compilar es un `ALTER` y la entrega se hizo sólo con lecturas.
  Tampoco se corrió `scripts/validar-sql-sin-ejecutar.mjs` (PARSEONLY / NOEXEC), que sí se usó en la
  v4.7: quien instale puede correrlo antes, o ejecutar el archivo en una base de pruebas.
- **No se ejecutó** el procedimiento: las validaciones se comprueban con §5.

## 7. Cómo revertir

Ejecutar completo el archivo de lo que estaba vivo antes de instalar:

- si era la v4.6 (lo que hay al 7-dic): `docs/erp/Usp_InsPedidoPv.v4.6.sql`;
- si ya se había instalado la v4.7: `docs/erp/Usp_InsPedidoPv.v4.7.sql`.

Los dos son `ALTER PROCEDURE`. El respaldo propio de §2 dice `CREATE PROCEDURE`: para usarlo hay que
cambiar esa palabra por `ALTER`. Al revertir desaparece la marca `PVNT_SUCURSAL_REAL=1`, la
plataforma lo detecta y todo vuelve a caer en PRUEBAS. Los pedidos que ya se hayan guardado en
sucursales reales se quedan donde están: revertir no los mueve.
