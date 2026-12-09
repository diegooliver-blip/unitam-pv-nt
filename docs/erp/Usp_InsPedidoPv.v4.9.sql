-- =====================================================================================================
-- Usp_InsPedidoPv v4.9 (2026-12-09, orden de Diego: «cada pedido lleva un número diferente»)
--   v4.8 + FOLIO ÚNICO. Dos cambios, y ningún otro:
--   1. El folio de pedidos ('P') y el de logotipos ('L') se apartan con un UPDATE al inicio de la
--      transacción (candado exclusivo sobre el renglón de pvcatsucfolio hasta el COMMIT), en vez de
--      leerlos con UPDLOCK. Así la lectura del NT de escritorio (spu_Pedidos_Ins_Upd :946-949, sin
--      NOLOCK) ESPERA a que este pedido termine y ya ve el consecutivo nuevo.
--   2. Antes de usar el número se comprueba que no exista ya en pvpedidos (o en pvcatlogotipos): si
--      existe —porque el escritorio lo tomó sin candado— se avanza al siguiente libre. La plataforma
--      nunca escribe un folio que ya está en la tabla.
--   Lo que NO puede cerrar este procedimiento: que el escritorio lea el consecutivo ANTES de que
--   empiece este pedido y lo use DESPUÉS. Eso se cierra en spu_Pedidos_Ins_Upd (ver
--   docs/erp/FOLIO-UNICO-para-Sistemas.md). Respaldo del v4.8 vivo: docs/erp/Usp_InsPedidoPv.v4.8.sql.
-- -----------------------------------------------------------------------------------------------------
-- Usp_InsPedidoPv v4.8 (2026-12-07, orden de Diego: la plataforma ya es real)
-- PVNT_SUCURSAL_REAL=1
-- (La línea de arriba es una MARCA: el servicio que llama al procedimiento lee la definición instalada
--  en sys.sql_modules y la busca para saber si ya puede mandar pedidos a sucursales reales. No quitarla.)
--
-- v4.7 + SUCURSAL REAL. Cada colaborador entra con su cuenta del NT y su pedido queda en SU sucursal,
-- con la serie y el folio de esa sucursal. Cambios, y ningún otro:
--   1. La sucursal sale de general.cveSucursal (recortada y en mayúsculas). Se quitó la línea
--      «SET @CveSucursal='PRUEBAS'» que mandaba todo pedido a PRUEBAS.
--   2. Validaciones nuevas, antes de leer partidas y antes de abrir la transacción (no gastan folio
--      ni escriben nada). Cada una rechaza el pedido con RAISERROR 16 y mensaje en español:
--        a) viene general.cveSucursal y existe en pvcatsucursal;
--        b) la sucursal tiene serie de pedidos: pvcatsucfolio con tipo_docto = 'P' y serie no vacía;
--        c) si el pedido da de alta o recodifica logotipos, la sucursal tiene serie de logotipos
--           (tipo_docto = 'L'). Hoy 1 de las 108 sucursales con serie 'P' no la tiene (XALAPA2);
--           sin esta validación la clave del logotipo nacería sin serie;
--        d) quien captura (general.qGenera) existe en pvcatusuarios con status = 'S';
--        e) quien captura tiene esa sucursal en pvcatusu_suc;
--        f) el agente (general.agente) existe en pvcatusuarios con status = 'S' y agente = 'S', y
--           tiene esa sucursal en pvcatusu_suc: la misma condición con que el NT llena su lista de
--           vendedores (spu_Agentes_Sucursal_Lkp, definición viva leída el 2026-12-07), incluida su
--           excepción: fuera de MATRIZ y PRUEBAS, DISTPEDIDOS y JBARRIOS no son agentes.
--   3. Lo demás ya usaba @CveSucursal (folio 'P', folio 'L', logotipos, recodificación, referencia
--      de banco, todas las tablas del pedido): no se tocó.
-- Compatible hacia atrás: el JSON de la v4.7 se acepta sin cambios. Lo que cambia es el efecto de
-- general.cveSucursal, general.agente y general.qGenera, que ahora se obedecen y se validan.
-- No cambia nada más. Instructivo: docs/erp/INSTALAR-Usp_InsPedidoPv-v4.8.md.
-- =====================================================================================================

/* Usp_InsPedidoPv v4.7 (4-dic-2026, bitácora de pruebas de Sistemas del 3-dic: Prueba 1 · CIE-01 y
   Prueba 3 · CAT-01 «Al guardar»): v4.6 + surtido como el ERP de escritorio. Las líneas citadas de
   spu_Pedidos_Ins_Upd son las de su definición VIVA (OBJECT_DEFINITION leída el 4-dic-2026); la
   bitácora cita las del archivo del SVN, que en la validación de descontinuado van unas líneas después.
     pvpedmod.xsurtir    = cantidad − surtida (:1216 «Cantidad - isnull(CantSurtida, 0)»); un pedido nuevo
                           nace con csurtida 0, así que xsurtir = cantidad. Antes iba fijo en 0.
     pvpedmod.cant_almpt / cant_plan / cant_aprod = reparto de lo pedido a almacén (cantAlmpt) contra la
                           existencia, copia del ciclo :1137-1199 y del insert :1218-1220: primero lo
                           disponible en ALM PT (:523-534), luego lo planeado (:537-554) y el resto a
                           producción. Antes cant_almpt era lo pedido tal cual y los otros dos iban en 0.
     Descontinuado       : si un artículo descontinuado (IV00101.ITEMTYPE = 2, :261) pide a almacén más de
                           lo disponible en ALM PT, el pedido se rechaza con el mismo mensaje del
                           escritorio (:583-599). Se valida ANTES de abrir la transacción: no gasta folio.
     pvpedidos.Id_Prospecto = pedidoEnc.idProspecto; si no viene, 0 (el escritorio manda 0, :985). Antes NULL.
     pvpedidos.EquipoGen = pedidoEnc.equipoGen (25 caracteres); si no viene, vacío. Antes NULL.
     pvpedobserv.PesoCalculado = pedidoObserv.pesoCalculado si viene mayor que 0; si no, se calcula aquí
                           como el escritorio con Entrega Local: Σ IV00101.ITEMSHWT / 1000 × piezas de
                           almacén (PedidoItem.cs:396; PB 10680 = 285 g × 2 = 0.570). Con paquetería
                           1, 4 o 5 el escritorio aplica factores que aquí no se replican: queda 0.
   Compatible hacia atrás: el JSON de la v4.6 se acepta sin cambios; las dos llaves nuevas son opcionales.
   No cambia nada más. Respaldo del v4.6 vivo: docs/erp/Usp_InsPedidoPv.respaldo-v4.6-2026-12-04.sql.
   Instructivo: docs/erp/INSTALAR-Usp_InsPedidoPv-v4.7.md. */

/* Usp_InsPedidoPv v4.6 (30-nov-2026, orden de Diego): v4.5 + pvpedidos.Id_Origen.
   Identifica los pedidos levantados desde la plataforma: pv_cat_origenes 6 = «PvIA»
   (1 NT, 2 Shopify, 3 Magento, 4 Mercado Libre, 5 Aplicación B2B). Toma pedidoEnc.idOrigen
   y, si no viene, 6. Respaldo del v4.5 vivo: docs/erp/Usp_InsPedidoPv.respaldo-v4.5-2026-11-30.sql. */

/* Usp_InsPedidoPv v4.5 (23-oct, opción B): v4.4 + en la recodificación, si «pedidoLogos[].contorno» trae
   el recorte preciso del original (≥ 3 segmentos), se usa ése en vez de copiar el de la sucursal.
   Respaldo del v4.4: docs/erp/Usp_InsPedidoPv.respaldo-v4.4-2026-10-23.sql.
   Usp_InsPedidoPv v4.4 (23-oct, orden de Diego): v4.3 + CONTORNO del logotipo (pvuPuntContornoImgLogo).
     logotipos[].contorno[] {LinIniX,LinIniY,LinFinX,LinFinY,Aro} -> spu_pvuPuntContornoImgLogo_Ins por cada
       logo NUEVO de @mapLogos, en la misma transacción (como Spu_SolLogInsertaNvoLog :95). Sólo si trae >= 3
       segmentos; Usuario = @Qgenera. Coordenadas del lienzo de 500 del NT, centro (250,250), <= 8 segmentos
       (spu_LimitePuntosManualMed_Sel). Ver conocimiento/logotipo/12-contorno-del-nt.md.
     Recodificación: @xmlContorno = puntos del ORIGINAL (FOR XML PATH desde pvuPuntContornoImgLogo, como
       Usp_ReplicaModDeNvosRecod) en vez de NULL; NULL sólo si el original no tiene contorno.
   Respaldo del v4.3 vivo: docs/erp/Usp_InsPedidoPv.respaldo-v4.3-2026-10-23.sql.
   Usp_InsPedidoPv v4.3 (21-oct): v4.2 + pedidoNombresPartidas[] -> pvpednommod (spu_Pedidos_Ins_Upd :1264-1305: un renglón por partida (kit) + nombre + SKU + mc, cantidad = piezas, paquete 'N', cve_posic NULL) y num_part de pvpednombre a 4 dígitos ('0001', como :1276 y las filas de N- 110656 NORTE). Respaldo del v4.2 vivo: docs/erp/Usp_InsPedidoPv.respaldo-v4.2-2026-10-21.sql.
   Usp_InsPedidoPv v4.2 (21-oct): v4.1 + pedidoLogos[].ruta -> pvPedKitLog.ruta (texto bordado).
   Usp_InsPedidoPv v4.1 (21-oct): v4 + POSICIONES del logo nuevo y del recodificado (pvuPosicionesLogotipos/Det via spu_GuardaPosicionesSolicitudLogotipo_Ins) y @art del recodificado = ITEMNMBR del original. Respaldo del v4: docs/erp/Usp_InsPedidoPv.respaldo-v4-2026-10-21.sql.
   Usp_InsPedidoPv v4 (21-oct, orden de Diego). Contrato: docs/erp/pedido-pv-contrato-v4.md.
   Sobre el vivo del 21-oct (respaldo: docs/erp/Usp_InsPedidoPv.respaldo-2026-10-21.sql) agrega,
   todo opcional y compatible hacia atrás:
     pedidoEnc.superFast -> pvpedidos.paquete (como spu_Pedidos_Ins_Upd :985; sólo marca)
     pedidoObserv        -> pvpedobserv (spu_Pedidos_Ins_Upd :1081-1094)
     pedidoNombres[]     -> pvpednombre (spu_Pedidos_Ins_Upd :1240-1261)
     pedidoDigit[]       -> pvpeddigit  (spu_Pedidos_Ins_Upd :1485-1495)
     logotipos[].observacion -> pvlogoobserv
     pedidoLogos[].recodificar/sucursalLogo -> Spu_SolLogGeneraRecodificacion (MismaTienda 0)
   Resultset 3 nuevo: logo, sucursalLogo, cveLogo de cada recodificación. */
ALTER PROCEDURE [dbo].[Usp_InsPedidoPv]
    @json       NVARCHAR(MAX)
AS
BEGIN
    -- PVNT_SUCURSAL_REAL=1
    -- (v4.8: la misma marca del encabezado, repetida dentro del cuerpo por si alguien instala sólo desde ALTER.)
    SET NOCOUNT ON;
    SET XACT_ABORT ON;  

   
    IF @json IS NULL OR ISJSON(@json) = 0
    BEGIN
        RAISERROR('El JSON no es válido o está vacío.', 16, 1);
        RETURN;
    END;

	

	--select top 100 * from UNITAM..pvcatlogotipos

    -- Campos comunes (una sola vez, desde el nodo 'general')
	/* v4.8: la sucursal es la del JSON, recortada y en mayúsculas (antes se pisaba con PRUEBAS). */
	DECLARE @CveSucursal VARCHAR(15)  = UPPER(LTRIM(RTRIM(JSON_VALUE(@json,'$.general.cveSucursal'))));
	DECLARE @CveCte      VARCHAR(15)  = JSON_VALUE(@json,'$.general.cveCte');
	DECLARE @Agente      VARCHAR(45)  = JSON_VALUE(@json,'$.general.agente');
	DECLARE @Qgenera     VARCHAR(15)  = JSON_VALUE(@json,'$.general.qGenera');
    
	/* v4.8: aquí estaba la línea que fijaba la sucursal en PRUEBAS; se quitó. */

    DECLARE @mapLogos TABLE (
        refLogo     VARCHAR(10) PRIMARY KEY,
        consec       INT,
        cve_logotipo VARCHAR(15)
    );
    DECLARE @BaseLogo  INT;
    DECLARE @SerieLogo VARCHAR(3);
    DECLARE @UltimoLogo INT;

	DECLARE @BaseSerie VARCHAR(2),@BaseFolio INT, @FolioLargo VARCHAR(15)

    BEGIN TRY

        /* =============================================================
           v4.8 — SUCURSAL REAL: validaciones de sucursal, quien captura y agente.
           Todo es lectura y va ANTES de las partidas y de la transacción: si el pedido se rechaza
           no se apartó folio ni se escribió nada. El error sale por el CATCH de abajo (THROW), igual
           que el de descontinuado de la v4.7.
           ============================================================= */
        DECLARE @vMsg NVARCHAR(400);

        /* (a) viene la sucursal y existe en el catálogo */
        IF ISNULL(@CveSucursal, '') = ''
        BEGIN
            RAISERROR('El pedido no trae sucursal (general.cveSucursal).', 16, 1);
        END;
        IF NOT EXISTS (SELECT 1 FROM dbo.pvcatsucursal WHERE cve_sucursal = @CveSucursal)
        BEGIN
            SET @vMsg = CONCAT('La sucursal ', @CveSucursal, ' no existe en el catálogo de sucursales.');
            RAISERROR('%s', 16, 1, @vMsg);
        END;

        /* (b) la sucursal tiene serie de pedidos (de aquí salen serie y folio, más abajo) */
        IF NOT EXISTS (SELECT 1 FROM dbo.pvcatsucfolio
                       WHERE cve_sucursal = @CveSucursal AND tipo_docto = 'P'
                         AND NULLIF(LTRIM(RTRIM(serie)), '') IS NOT NULL)
        BEGIN
            SET @vMsg = CONCAT('La sucursal ', @CveSucursal, ' no tiene serie de pedidos asignada.');
            RAISERROR('%s', 16, 1, @vMsg);
        END;

        /* (c) si el pedido da de alta o recodifica logotipos, la sucursal necesita serie de logotipos:
           la clave nueva es serie 'L' + consecutivo (más abajo, y dentro de Spu_SolLogInsertaNvoLog). */
        IF (EXISTS (SELECT 1 FROM OPENJSON(@json, '$.logotipos'))
            OR EXISTS (SELECT 1 FROM OPENJSON(@json, '$.pedidoLogos') WITH (recodificar INT '$.recodificar') r WHERE r.recodificar = 1))
           AND NOT EXISTS (SELECT 1 FROM dbo.pvcatsucfolio
                           WHERE cve_sucursal = @CveSucursal AND tipo_docto = 'L'
                             AND NULLIF(LTRIM(RTRIM(serie)), '') IS NOT NULL)
        BEGIN
            SET @vMsg = CONCAT('La sucursal ', @CveSucursal, ' no tiene serie de logotipos asignada: no se puede dar de alta ni recodificar un logotipo en ella.');
            RAISERROR('%s', 16, 1, @vMsg);
        END;

        /* (d) quien captura existe y está activo */
        IF ISNULL(LTRIM(RTRIM(@Qgenera)), '') = ''
        BEGIN
            RAISERROR('El pedido no trae quién lo captura (general.qGenera).', 16, 1);
        END;
        IF NOT EXISTS (SELECT 1 FROM dbo.pvcatusuarios WHERE cve_usuario = @Qgenera AND status = 'S')
        BEGIN
            SET @vMsg = CONCAT('El usuario ', @Qgenera, ' no existe o no está activo en el NT: no puede capturar pedidos.');
            RAISERROR('%s', 16, 1, @vMsg);
        END;

        /* (e) quien captura tiene asignada la sucursal */
        IF NOT EXISTS (SELECT 1 FROM dbo.pvcatusu_suc WHERE cve_usuario = @Qgenera AND cve_sucursal = @CveSucursal)
        BEGIN
            SET @vMsg = CONCAT('El usuario ', @Qgenera, ' no tiene asignada la sucursal ', @CveSucursal, '.');
            RAISERROR('%s', 16, 1, @vMsg);
        END;

        /* (f) el agente: la misma condición con que el NT llena su lista de vendedores.
           spu_Agentes_Sucursal_Lkp (definición viva, 2026-12-07), rama de una sucursal que sí existe:
               from pvCatUsuarios u inner join pvcatusu_suc s on u.cve_usuario = s.cve_usuario
               where u.agente = 'S' and u.status = 'S' and s.cve_sucursal = @pCve_Sucursal
               [si @pCve_Sucursal not in ('MATRIZ', 'PRUEBAS'):]  AND U.cve_usuario NOT IN ('DISTPEDIDOS', 'JBARRIOS')
           Sus otras dos ramas no aplican aquí: 'TODOS' no es una sucursal y la de «no existe en
           pvcatsucursal» (usuarios del mismo grupo) ya quedó descartada en (a).
           Los dos literales de sucursal de abajo son ESA excepción del NT, no un supuesto de pruebas. */
        IF ISNULL(LTRIM(RTRIM(@Agente)), '') = ''
        BEGIN
            RAISERROR('El pedido no trae agente (general.agente).', 16, 1);
        END;
        IF NOT EXISTS (SELECT 1 FROM dbo.pvcatusuarios WHERE cve_usuario = @Agente AND status = 'S' AND agente = 'S')
        BEGIN
            SET @vMsg = CONCAT('El agente ', @Agente, ' no existe, no está activo o no está marcado como agente en el NT.');
            RAISERROR('%s', 16, 1, @vMsg);
        END;
        IF NOT EXISTS (SELECT 1
                       FROM dbo.pvcatusuarios u
                       INNER JOIN dbo.pvcatusu_suc s ON u.cve_usuario = s.cve_usuario
                       WHERE u.cve_usuario = @Agente AND u.agente = 'S' AND u.status = 'S'
                         AND s.cve_sucursal = @CveSucursal
                         AND (@CveSucursal IN ('MATRIZ', 'PRUEBAS') OR u.cve_usuario NOT IN ('DISTPEDIDOS', 'JBARRIOS')))
        BEGIN
            SET @vMsg = CONCAT('El agente ', @Agente, ' no es vendedor de la sucursal ', @CveSucursal, '.');
            RAISERROR('%s', 16, 1, @vMsg);
        END;

        /* =============================================================
           v4.7 — PARTIDAS, EXISTENCIAS, DESCONTINUADOS Y REPARTO, como spu_Pedidos_Ins_Upd
           (definición viva del 4-dic-2026). Todo es lectura y va ANTES de la transacción: si el
           pedido se rechaza no se apartó folio ni se escribió nada.
           ============================================================= */
        DECLARE @part TABLE (
            RowID         INT IDENTITY(1,1) PRIMARY KEY,
            num_part      VARCHAR(3),
            clave         VARCHAR(15),
            talla         VARCHAR(50),
            cantidad      NUMERIC(18,0),
            precioU       NUMERIC(10,2),
            iva           NUMERIC(14,4),
            total         NUMERIC(18,2),
            cveLp         VARCHAR(15),
            cantTienda    VARCHAR(15),
            cantAlmpt     VARCHAR(15),
            SKU           VARCHAR(65),      -- clave (13) + talla (2), el SKU de IV00101 (:258-259 al revés)
            CantAlmacen   NUMERIC(8,0),     -- lo pedido a almacén (cantAlmpt), como #Partidas.CantAlmacen
            Almacen       INT,              -- lo que sí se toma de ALM PT          -> cant_almpt
            Planeado      INT,              -- lo que se toma de lo planeado        -> cant_plan
            Produccion    INT,              -- lo que se manda a producir           -> cant_aprod
            Descontinuado BIT,
            EsServicio    BIT,
            Gramos        INT               -- IV00101.ITEMSHWT
        );

        /* Las mismas llaves y tipos del OPENJSON de la v4.6; el orden es el del arreglo. */
        INSERT INTO @part (num_part, clave, talla, cantidad, precioU, iva, total, cveLp, cantTienda, cantAlmpt, SKU, CantAlmacen)
        SELECT
            COALESCE(b.num_part, RIGHT(REPLICATE('0',3) + CAST(ROW_NUMBER() OVER (ORDER BY CAST(a.[key] AS INT)) AS VARCHAR(3)),3)),
            b.clave, b.talla, b.cantidad, b.precioU, b.iva, b.total, b.cveLp, b.cantTienda, b.cantAlmpt,
            ISNULL(LTRIM(RTRIM(b.clave)),'') + ISNULL(LTRIM(RTRIM(b.talla)),''),
            ISNULL(TRY_CONVERT(NUMERIC(8,0), b.cantAlmpt), 0)
        FROM OPENJSON(@json, '$.pedidoPartidas') a
        CROSS APPLY OPENJSON(a.value)
        WITH (
            clave        VARCHAR(15)   '$.clave',
            talla        VARCHAR(50)   '$.talla',
            cantidad     numeric       '$.cantidad',
            precioU      NUMERIC(10,2) '$.precioU',
            iva          NUMERIC(14,4) '$.iva',
            total        NUMERIC(18,2) '$.total',
            cveLp        VARCHAR(15)   '$.cveLp',
            cantTienda   VARCHAR(15)   '$.cantTienda',
            cantAlmpt    VARCHAR(15)   '$.cantAlmpt',
            num_part     VARCHAR(3)    '$.num_part'
        ) b
        ORDER BY CAST(a.[key] AS INT);

        /* spu_Pedidos_Ins_Upd :252-264 — descontinuado y servicio salen del artículo de GP. */
        UPDATE p
        SET Descontinuado = CAST((CASE WHEN art.ITEMTYPE = 2 THEN 1 ELSE 0 END) AS BIT),
            EsServicio    = CASE WHEN art.ITMCLSCD = 'PT_CONCEPT' OR art.ITEMTYPE = 5 THEN 1 ELSE 0 END,
            Gramos        = ISNULL(art.ITEMSHWT, 0)
        FROM @part p
        LEFT JOIN UNITA..IV00101 art ON art.ITEMNMBR = p.SKU;

        /* :499-520 — existencias por SKU (los servicios no cuentan). */
        DECLARE @exis TABLE (
            SKU               VARCHAR(65) PRIMARY KEY,
            Almacen           NUMERIC(8,0),
            Planeado          NUMERIC(8,0),
            SolicitadoAlmacen NUMERIC(8,0),
            Descontinuado     BIT,
            Traspaso          NUMERIC(8,0)   -- :569-581 sólo aplica al editar un pedido: en un alta es 0
        );
        INSERT INTO @exis (SKU, SolicitadoAlmacen, Descontinuado, Traspaso)
        SELECT SKU, SUM(CantAlmacen), CAST(MAX(CAST(Descontinuado AS TINYINT)) AS BIT), 0
        FROM @part
        WHERE EsServicio = 0
        GROUP BY SKU;

        /* :523-534 — disponible en ALM PT = existencia − apartado. */
        UPDATE e
        SET e.Almacen = tmp.Almacen - ISNULL(tmp.Apartado, 0)
        FROM @exis e
        LEFT JOIN (
            SELECT e2.SKU,
                   Almacen  = SUM(iv.QTYONHND),
                   Apartado = SUM(iv.ATYALLOC)
            FROM @exis e2
            LEFT JOIN UNITA..IV00102 iv ON e2.SKU = iv.ITEMNMBR AND iv.LOCNCODE = 'ALM PT' AND iv.RCRDTYPE = 2
            GROUP BY e2.SKU
        ) AS tmp ON e.SKU = tmp.SKU;

        /* :537-554 — lo planeado (órdenes de producción para STOCK). */
        UPDATE e
        SET e.Planeado = tmp.Cantidad
        FROM @exis e
        LEFT JOIN (
            SELECT e2.SKU,
                   Cantidad = ISNULL(SUM(z.cantidad), 0)
            FROM @exis e2
            LEFT JOIN UNITA..WO010032 AS w ON w.ITEMNMBR = SUBSTRING(e2.SKU, 1, 10) AND w.MANUFACTUREORDERST_I IN (2, 3, 7)
            LEFT JOIN UNITA..KSK00125 AS k ON w.ITEMNMBR = k.ITEMNMBR AND w.MANUFACTUREORDER_I = k.KSK_Manufacture_Order
                AND RTRIM(k.ksk_talle) = SUBSTRING(e2.SKU, 14, 2)
                AND RTRIM(k.ksk_color_id) = SUBSTRING(e2.SKU, 11, 2)
            LEFT JOIN UNITA..ztb_pedidos_por_orden_produccion AS z ON z.ordenprod = k.KSK_Manufacture_Order
                AND z.numpedido = 'STOCK'
                AND z.ITEMNMBR = SUBSTRING(e2.SKU, 1, 13)
                AND z.talla = k.ksk_talle
                AND z.color = k.ksk_color_id
            GROUP BY e2.SKU
        ) AS tmp ON e.SKU = tmp.SKU;

        /* :583-599 — DESCONTINUADO contra existencia, con el mismo mensaje del escritorio.
           (La condición de pvSolicPedAper de :583 es por serie+folio: en un alta no hay solicitud
           de apertura, así que siempre se valida.) */
        IF EXISTS (SELECT 1 FROM @exis WHERE ISNULL(SolicitadoAlmacen, 0) > (ISNULL(Almacen, 0) + ISNULL(Traspaso, 0)) AND Descontinuado = 1)
        BEGIN
            DECLARE @dArt VARCHAR(65), @dMsg VARCHAR(300);
            SELECT @dArt = MAX(SKU) FROM @exis WHERE ISNULL(SolicitadoAlmacen, 0) > ISNULL(ISNULL(Almacen, 0) + ISNULL(Traspaso, 0), 0) AND Descontinuado = 1;
            SET @dMsg = 'Algunas partidas no se pueden surtir debido a que el producto está descontinuado.' + @dArt;
            RAISERROR(@dMsg, 16, 1);
        END;

        /* :1137-1199 — recorrer las partidas para ir surtiendo según la existencia: ALM PT, luego
           planeado, y el resto a producción. Copia del ciclo; lo único distinto es que las variables
           de existencia se limpian en cada vuelta, para que un servicio (sin renglón en @exis)
           quede en 0 / 0 / 0 en vez de heredar la existencia de la partida anterior. */
        DECLARE @sFin INT, @sIter INT, @sSurtir INT, @sExAlm INT, @sExPlan INT, @sSku VARCHAR(65);
        SELECT @sFin = MAX(RowID), @sIter = MIN(RowID) FROM @part WHERE CantAlmacen > 0;
        WHILE @sIter <= @sFin
        BEGIN
            SELECT @sSku = NULL, @sSurtir = NULL, @sExAlm = NULL, @sExPlan = NULL;
            SELECT @sSku = SKU, @sSurtir = CantAlmacen FROM @part WHERE RowID = @sIter AND CantAlmacen > 0;
            SELECT @sExAlm = Almacen, @sExPlan = Planeado FROM @exis WHERE SKU = @sSku;

            -- Revisar si queda existencia en el almacén
            IF @sExAlm > 0
            BEGIN
                IF @sExAlm >= @sSurtir
                BEGIN
                    SELECT @sExAlm = @sExAlm - @sSurtir;
                    UPDATE @exis SET Almacen = @sExAlm WHERE SKU = @sSku;
                    UPDATE @part SET Almacen = @sSurtir WHERE RowID = @sIter;
                    SELECT @sSurtir = 0;
                END
                ELSE
                BEGIN
                    UPDATE @exis SET Almacen = 0 WHERE SKU = @sSku;
                    UPDATE @part SET Almacen = @sExAlm WHERE RowID = @sIter;
                    SELECT @sSurtir = @sSurtir - @sExAlm;
                END;
            END;

            -- Si todavía quedan cantidades por surtir: lo planeado
            IF @sSurtir > 0
            BEGIN
                IF @sExPlan >= @sSurtir
                BEGIN
                    SELECT @sExPlan = @sExPlan - @sSurtir;
                    UPDATE @exis SET Planeado = @sExPlan WHERE SKU = @sSku;
                    UPDATE @part SET Planeado = @sSurtir WHERE RowID = @sIter;
                    SELECT @sSurtir = 0;
                END
                ELSE
                BEGIN
                    UPDATE @exis SET Planeado = 0 WHERE SKU = @sSku;
                    UPDATE @part SET Planeado = @sExPlan WHERE RowID = @sIter;
                    SELECT @sSurtir = @sSurtir - @sExPlan;
                END;
            END;

            -- Lo que falte se manda a producir
            IF @sSurtir > 0
                UPDATE @part SET Produccion = @sSurtir WHERE RowID = @sIter;

            SELECT @sIter = @sIter + 1;
        END;

        /* PesoCalculado como el escritorio con Entrega Local (PedidoItem.cs:396, peso-por-sku.ts):
           Σ IV00101.ITEMSHWT (gramos) / 1000 × piezas de almacén. Con Estafeta (1), Inbox (4) o
           Vencedor (5) el escritorio aplica factores (PedidoItem.cs:239-394) que no se replican: 0. */
        DECLARE @PesoCalc NUMERIC(10,3) = 0;
        IF ISNULL(TRY_CONVERT(INT, JSON_VALUE(@json,'$.pedidoObserv.idPaqueteria')), 3) NOT IN (1, 4, 5)
            SELECT @PesoCalc = ISNULL(SUM(ISNULL(Gramos, 0) / 1000.0 * CantAlmacen), 0) FROM @part;

        BEGIN TRAN;

        /* v4.9 · FOLIO ÚNICO de logotipos: se aparta con UPDATE (candado exclusivo hasta el COMMIT) y se
           avanza mientras alguna de las claves que se van a dar de alta ya exista en pvcatlogotipos. */
        DECLARE @NLogos INT = (SELECT COUNT(*) FROM OPENJSON(@json, '$.logotipos'));

        UPDATE dbo.pvcatsucfolio
        SET @BaseLogo   = ISNULL(consecutivo, 0) + 1,
            @SerieLogo  = serie,
            consecutivo = ISNULL(consecutivo, 0) + @NLogos
        WHERE cve_sucursal = @CveSucursal
          AND tipo_docto   = 'L';

        WHILE @NLogos > 0 AND EXISTS (
            SELECT 1
            FROM OPENJSON(@json, '$.logotipos') lg
            INNER JOIN dbo.pvcatlogotipos c WITH (UPDLOCK, HOLDLOCK)
                    ON c.cve_logo = CONCAT(@SerieLogo, @BaseLogo + CAST(lg.[key] AS INT)))
            SET @BaseLogo = @BaseLogo + 1;

        INSERT INTO @mapLogos (refLogo, consec, cve_logotipo)
        SELECT
            JSON_VALUE(lg.value,'$.refLogo'),
            @BaseLogo + CAST(lg.[key] AS INT),
            CONCAT(@SerieLogo, @BaseLogo + CAST(lg.[key] AS INT))
        FROM OPENJSON(@json, '$.logotipos') lg;

		--SELECT TOP 100 * FROM pvcatlogotipos ORDER BY DEX_ROW_ID DESC
		--select * from UNITAM..pvcatlogotipos where cve_logo='PB417'
		--select * from UNITAM..pvcatlogotipos where cve_logo='PB368'
        INSERT INTO dbo.pvcatlogotipos
            (cve_logo,descripcion,cve_cte,cve_sucursal,
             agente, qgenera, ancho, alto, tamano, cve_tamano, codigo_digit,
             cve_tipotela, num_hilos, tipo_logo, fechagen,tipo,cve_tipo,cve_medida,puntadas,tiempo,codigo_barras,
			 status,cve_color,cobrar_digit,logo_recod,tipo_modif,cve_clase,muestraenv,FechaImagen,ITEMNMBR,Duplicado,ColorRibete,Id_TipoVinil) -- pendiente de revisar codigo_digit
        SELECT
            m.cve_logotipo, l.descripcion,@CveCte,@CveSucursal,
             @Agente,@Qgenera, l.ancho, l.alto, l.tamano, l.cveTamano, l.codigoDigit,
            l.cveTipoTela, l.numHilos, l.tipoLogo,GETDATE(),'N','','',0,0.00,'','S','','','',
			'','','',CASE WHEN l.tieneImagen = 1 THEN GETDATE() END,L.itemNmbr,'','',0
        FROM OPENJSON(@json, '$.logotipos')
        WITH (
			refLogo	 VARCHAR(10) '$.refLogo',
            descripcion  VARCHAR(60)  '$.descripcion',
            ancho        VARCHAR(15) '$.ancho',
            alto         VARCHAR(15) '$.alto',
            tamano       VARCHAR(80)   '$.tamano',
            cveTamano    VARCHAR(15)   '$.cveTamano',
            codigoDigit CHAR(1)   '$.codigoDigit',
            cveTipoTela VARCHAR(16)   '$.cveTipoTela',
            numHilos    VARCHAR(2)    '$.numHilos',
            tipoLogo    VARCHAR(50)   '$.tipoLogo',
			itemNmbr    VARCHAR(17)   '$.itemNmbr',
			tieneImagen INT '$.tieneImagen'
        ) l
        JOIN @mapLogos m ON m.refLogo = l.refLogo;

		--select top 100 * from UNITAM..pvcatlogstatus order by Fecha desc

		INSERT INTO UNITAM..pvcatlogstatus (Sucursal, cve_logo, Estatus, Fecha, TEst) 
			select @CveSucursal,m.cve_logotipo,'N',GETDATE(),'S' 
			from @mapLogos m 

		--select top 100 * from pvlogoautorizacion WHERE CVE_LOGO='PB368' order by DEX_ROW_ID desc
		--select top 100 * from pvlogoautorizacion WHERE CVE_LOGO='PB417' order by DEX_ROW_ID desc

        INSERT INTO dbo.pvlogoautorizacion (Sucursal, cve_logo, Celular, Correo,Dex_Status)
        SELECT @CveSucursal, m.cve_logotipo, h.celular, h.correo, ls.DEX_ROW_ID 
        FROM OPENJSON(@json, '$.logotipos') lg
        INNER JOIN @mapLogos m ON m.refLogo = JSON_VALUE(lg.value,'$.refLogo')
		INNER JOIN	pvcatlogstatus ls ON m.cve_logotipo = ls.cve_logo AND ls.Sucursal=@CveSucursal
        CROSS APPLY OPENJSON(lg.value, '$.autorizacion')
        WITH (
            celular NUMERIC '$.celular',
            correo  VARCHAR(100)'$.correo'
        ) h;

		--select top 100 * from pvlogoobserv WHERE cve_logotipo='PB417' --order by DEX_ROW_ID desc
		--select top 100 * from pvlogoobserv WHERE cve_logotipo='PB368' --order by DEX_ROW_ID desc

		INSERT INTO dbo.pvlogoobserv (cve_sucursal,cve_logotipo,observaciones)
			select @CveSucursal,m.cve_logotipo,
			'--#-- ' + ISNULL(NULLIF(LTRIM(RTRIM(o.observacion)),''),'') + ' CAPTURADO: PVIA '
			from @mapLogos m
			OUTER APPLY (
				select top 1 l.observacion
				from OPENJSON(@json, '$.logotipos')
				WITH (refLogo VARCHAR(10) '$.refLogo', observacion NVARCHAR(MAX) '$.observacion') l
				where l.refLogo = m.refLogo
			) o

		--select top 100 * from pvcatlogohil WHERE cve_logo='PB417' --order by DEX_ROW_ID desc
		--select top 100 * from pvcatlogohil WHERE cve_logo='PB368' --order by DEX_ROW_ID desc

       
        INSERT INTO dbo.pvcatlogohil (cve_sucursal, cve_logo, cve_color, num)
        SELECT
            @CveSucursal, m.cve_logotipo, h.cveColor, h.num
        FROM OPENJSON(@json, '$.logotipos') lg
        JOIN @mapLogos m ON m.refLogo = JSON_VALUE(lg.value,'$.refLogo')
        CROSS APPLY OPENJSON(lg.value, '$.hilos')
        WITH (
            cveColor VARCHAR(2) '$.cveColor',
            num       varchar(2)        '$.num'
        ) h;

       
        SET @UltimoLogo = (SELECT MAX(consec) FROM @mapLogos);

        IF @UltimoLogo IS NOT NULL
            UPDATE dbo.pvcatsucfolio
            SET consecutivo = @UltimoLogo
            WHERE cve_sucursal = @CveSucursal
              AND tipo_docto   = 'L';

        /* v4.1 — POSICIONES del logotipo (pvuPosicionesLogotipos + pvuPosicionesLogotiposDet), con
           el SP que usa el alta del NT: Spu_SolLogInsertaNvoLog -> spu_GuardaPosicionesSolicitudLogotipo_Ins
           @xmlPosiciones (<Partidas><Partida .../></Partidas>). Sale de donde el pedido pone el logo
           (pedidoLogos[] cveLinea + cveSublinea + cvePosic sobre el SKU de 10 de `clave`), resuelto en el
           catálogo del ERP: pvuTiposPrendaDetalle.SKU -> Id_TipoPrenda (como el esGorra de
           Spu_SolLogGeneraRecodificacion), pvuPosicionPrenda -> Id_PosicionPrenda + Id_Clase, y
           pvuPosicionPrendaDetalle -> Ancho/Alto/Diametro por talla, agrupado en tramos contiguos de
           Orden con la misma medida (TallaIni/TallaFin). Aro = mayor Diametro.
           HUECO DECLARADO: LocX/LocY/Fondo/AnchoRect y las 16 coordenadas de líneas son del lienzo del
           NT (dónde la colaboradora arrastró el logo); la app no las tiene y van NULL, no inventadas.
           pvlogoobserv2 (AnchoX/AltoY) del logo nuevo tampoco se escribe por lo mismo. */
        DECLARE @pos TABLE (
            llave VARCHAR(20), IdPosicionPrenda INT, ClavePosic VARCHAR(2), Lin VARCHAR(2), SubLin VARCHAR(2),
            IdClase VARCHAR(20), IdTipoPrenda INT, Ancho NUMERIC(18,2), Alto NUMERIC(18,2), Diametro NUMERIC(18,2),
            TallaIni VARCHAR(2), TallaFin VARCHAR(2)
        );
        ;WITH pl AS (
            SELECT DISTINCT
                   UPPER(LTRIM(RTRIM(COALESCE(NULLIF(r.refLogo,''), r.logo)))) AS llave,
                   SUBSTRING(r.clave, 1, 10) AS sku, r.cvePosic, r.cveLinea, r.cveSublinea
            FROM OPENJSON(@json, '$.pedidoLogos')
            WITH (
                refLogo VARCHAR(10) '$.refLogo', logo VARCHAR(15) '$.logo', clave VARCHAR(17) '$.clave',
                cvePosic VARCHAR(2) '$.cvePosic', cveLinea VARCHAR(2) '$.cveLinea', cveSublinea VARCHAR(2) '$.cveSublinea',
                recodificar INT '$.recodificar'
            ) r
            WHERE NULLIF(r.refLogo,'') IS NOT NULL OR r.recodificar = 1
        ), pp AS (
            SELECT DISTINCT pl.llave, c.Id_PosicionPrenda, c.ClavePosic, c.Lin, c.SubLin, c.Id_Clase, c.Id_TipoPrenda
            FROM pl
            JOIN dbo.pvuTiposPrendaDetalle b ON b.SKU = pl.sku
            JOIN dbo.pvuPosicionPrenda c ON c.Id_TipoPrenda = b.Id_TipoPrenda AND c.ClavePosic = pl.cvePosic
                                        AND c.Lin = pl.cveLinea AND c.SubLin = pl.cveSublinea
        ), dt AS (
            SELECT pp.*, ISNULL(d.Ancho,0) AS A, ISNULL(d.Alto,0) AS H, ISNULL(d.Diametro,0) AS D, d.Talla, d.Orden,
                   ROW_NUMBER() OVER (PARTITION BY pp.llave, pp.Id_PosicionPrenda ORDER BY d.Orden)
                 - ROW_NUMBER() OVER (PARTITION BY pp.llave, pp.Id_PosicionPrenda, ISNULL(d.Ancho,0), ISNULL(d.Alto,0), ISNULL(d.Diametro,0) ORDER BY d.Orden) AS isla
            FROM pp JOIN dbo.pvuPosicionPrendaDetalle d ON d.Id_PosicionPrenda = pp.Id_PosicionPrenda
        )
        INSERT INTO @pos
        SELECT llave, Id_PosicionPrenda, ClavePosic, Lin, SubLin, Id_Clase, Id_TipoPrenda, A, H, D,
               MAX(CASE WHEN rIni = 1 THEN Talla END), MAX(CASE WHEN rFin = 1 THEN Talla END)
        FROM (
            SELECT dt.*, ROW_NUMBER() OVER (PARTITION BY llave, Id_PosicionPrenda, A, H, D, isla ORDER BY Orden) rIni,
                         ROW_NUMBER() OVER (PARTITION BY llave, Id_PosicionPrenda, A, H, D, isla ORDER BY Orden DESC) rFin
            FROM dt
        ) t
        GROUP BY llave, Id_PosicionPrenda, ClavePosic, Lin, SubLin, Id_Clase, Id_TipoPrenda, A, H, D, isla;

        DECLARE @pLlave VARCHAR(20), @pCve VARCHAR(15), @pXml XML;
        DECLARE cPos CURSOR LOCAL FAST_FORWARD FOR SELECT refLogo, cve_logotipo FROM @mapLogos;
        OPEN cPos; FETCH NEXT FROM cPos INTO @pLlave, @pCve;
        WHILE @@FETCH_STATUS = 0
        BEGIN
            SET @pXml = (SELECT p.IdPosicionPrenda AS '@IdPosicionPrenda', p.ClavePosic AS '@ClavePosic', p.Lin AS '@Lin',
                                p.SubLin AS '@SubLin', p.IdClase AS '@IdClase', p.Ancho AS '@Ancho', p.Alto AS '@Alto',
                                p.Diametro AS '@Diametro', p.IdTipoPrenda AS '@IdTipoPrenda', p.TallaIni AS '@TallaIni',
                                p.TallaFin AS '@TallaFin', (SELECT MAX(Diametro) FROM @pos x WHERE x.llave = p.llave) AS '@Aro'
                         FROM @pos p WHERE p.llave = UPPER(@pLlave) FOR XML PATH('Partida'), ROOT('Partidas'), TYPE);
            IF @pXml IS NOT NULL EXEC dbo.spu_GuardaPosicionesSolicitudLogotipo_Ins @pXml, @pCve;
            FETCH NEXT FROM cPos INTO @pLlave, @pCve;
        END;
        CLOSE cPos; DEALLOCATE cPos;

        /* v4.4 — CONTORNO del logotipo nuevo (pvuPuntContornoImgLogo), con el mismo SP que el alta del NT
           (Spu_SolLogInsertaNvoLog :95 -> spu_pvuPuntContornoImgLogo_Ins @xmlContorno, @cve_logotipo).
           El JSON trae los segmentos ya en el lienzo del NT (500 px, centro 250,250, px/cm = holgura del aro),
           los mismos que la plataforma le mostró al cliente.

           ¿POR QUÉ ES SEGURO el _Ins? Hace DELETE + INSERT de la clave y luego SOBREESCRIBE la raíz (clave hasta
           su último dígito) y los hermanos `raíz[A-Z]%` DE LA MISMA SUCURSAL (bloque «Insertar todos los hijos»).
           Aquí la clave es nueva (serie + consecutivo recién apartado de pvcatsucfolio 'L', p. ej. PB421): la raíz
           es ella misma (excluida por `cve_logo <> @pCveLogotipo`) y no tiene hijos todavía (PB421A… no existe;
           PB4210 no casa con 'PB421[A-Z]%'). No toca ningún otro logotipo.
           Menos de 3 segmentos no es un polígono: no se llama y el NT lo pedirá a mano (UscPersonalizacion.cs:779). */
        DECLARE @cLlave VARCHAR(10), @cCve VARCHAR(15), @cXml XML;
        DECLARE cCont CURSOR LOCAL FAST_FORWARD FOR SELECT refLogo, cve_logotipo FROM @mapLogos;
        OPEN cCont; FETCH NEXT FROM cCont INTO @cLlave, @cCve;
        WHILE @@FETCH_STATUS = 0
        BEGIN
            SET @cXml = NULL;
            SELECT @cXml = (
                SELECT c.LinIniX AS '@LinIniX', c.LinIniY AS '@LinIniY', c.LinFinX AS '@LinFinX',
                       c.LinFinY AS '@LinFinY', c.Aro AS '@Aro', @Qgenera AS '@Usuario'
                FROM OPENJSON(lg.value, '$.contorno')
                WITH (
                    LinIniX INT          '$.LinIniX',
                    LinIniY INT          '$.LinIniY',
                    LinFinX INT          '$.LinFinX',
                    LinFinY INT          '$.LinFinY',
                    Aro     NUMERIC(8,2) '$.Aro'
                ) c
                FOR XML PATH('Partida'), ROOT('Partidas'), TYPE)
            FROM OPENJSON(@json, '$.logotipos') lg
            WHERE JSON_VALUE(lg.value, '$.refLogo') = @cLlave
              AND (SELECT COUNT(*) FROM OPENJSON(lg.value, '$.contorno')) >= 3;
            IF @cXml IS NOT NULL EXEC dbo.spu_pvuPuntContornoImgLogo_Ins @cXml, @cCve;
            FETCH NEXT FROM cCont INTO @cLlave, @cCve;
        END;
        CLOSE cCont; DEALLOCATE cCont;

        /* v4 — RECODIFICACIÓN de logos de otra sucursal, con el SP del NT.
           Va después de apartar el folio L: Spu_SolLogInsertaNvoLog toma el siguiente. */
        DECLARE @recod TABLE (
            logo         VARCHAR(20) PRIMARY KEY,
            sucursalLogo VARCHAR(15),
            art          VARCHAR(17),
            cveLogo      VARCHAR(15) NULL
        );
        INSERT INTO @recod (logo, sucursalLogo, art)
        SELECT UPPER(LTRIM(RTRIM(r.logo))), MAX(UPPER(LTRIM(RTRIM(r.sucursalLogo)))), MAX(r.clave)
        FROM OPENJSON(@json, '$.pedidoLogos')
        WITH (
            logo         VARCHAR(15) '$.logo',
            sucursalLogo VARCHAR(15) '$.sucursalLogo',
            recodificar  INT         '$.recodificar',
            clave        VARCHAR(17) '$.clave'
        ) r
        WHERE r.recodificar = 1 AND NULLIF(LTRIM(RTRIM(r.logo)),'') IS NOT NULL
        GROUP BY UPPER(LTRIM(RTRIM(r.logo)));

        DECLARE @rLogo VARCHAR(20), @rSuc VARCHAR(15), @rArt VARCHAR(17), @rNuevo VARCHAR(15),
                @rTela VARCHAR(16), @rImg INT, @rOpc INT, @rObs VARCHAR(8000), @rMsg NVARCHAR(400), @rCont XML;
        WHILE EXISTS (SELECT 1 FROM @recod WHERE cveLogo IS NULL)
        BEGIN
            SELECT TOP 1 @rLogo = logo, @rSuc = sucursalLogo, @rArt = art FROM @recod WHERE cveLogo IS NULL ORDER BY logo;
            SELECT @rTela = NULL, @rImg = NULL, @rOpc = NULL;
            SELECT TOP 1 @rTela = cve_tipotela,
                   @rImg  = CASE WHEN FechaImagen IS NOT NULL THEN 1 ELSE 0 END,
                   @rOpc  = ISNULL(OpcionTamano, 0)
            FROM dbo.pvcatlogotipos WHERE cve_logo = @rLogo AND cve_sucursal = @rSuc;
            /* v4.1: @art = ITEMNMBR del original (el artículo de su solicitud); si viene vacío, la clave de la partida. */
            SELECT TOP 1 @rArt = ISNULL(NULLIF(LTRIM(RTRIM(ITEMNMBR)),''), @rArt)
            FROM dbo.pvcatlogotipos WHERE cve_logo = @rLogo AND cve_sucursal = @rSuc;
            SET @pXml = (SELECT p.IdPosicionPrenda AS '@IdPosicionPrenda', p.ClavePosic AS '@ClavePosic', p.Lin AS '@Lin',
                                p.SubLin AS '@SubLin', p.IdClase AS '@IdClase', p.Ancho AS '@Ancho', p.Alto AS '@Alto',
                                p.Diametro AS '@Diametro', p.IdTipoPrenda AS '@IdTipoPrenda', p.TallaIni AS '@TallaIni',
                                p.TallaFin AS '@TallaFin', (SELECT MAX(Diametro) FROM @pos x WHERE x.llave = p.llave) AS '@Aro'
                         FROM @pos p WHERE p.llave = @rLogo FOR XML PATH('Partida'), ROOT('Partidas'), TYPE);
            IF @rImg IS NULL OR ISNULL(@rSuc,'') = ''
            BEGIN
                SET @rMsg = CONCAT('No se pudo recodificar ', @rLogo, ' de ', ISNULL(@rSuc,'(sin sucursalLogo)'), ': el logotipo no existe en esa sucursal.');
                RAISERROR(@rMsg, 16, 1);
            END;
            /* v4.4 — el recodificado nace con los PUNTOS DEL ORIGINAL (como Usp_ReplicaModDeNvosRecod), no sin
               contorno. pvuPuntContornoImgLogo no tiene sucursal: la clave del original es única por serie.
               Sin filas -> NULL: el recodificado nace sin contorno y el NT lo pide (la plataforma lo avisa).
               ¿Seguro? Spu_SolLogGeneraRecodificacion con @MismaTienda = 0 crea una clave NUEVA del consecutivo
               de @CveSucursal (sin hermanos): el _Ins sólo escribe en ella. Si algún día se usa MismaTienda = 1
               (AC152 -> AC152A), el _Ins reescribiría raíz y hermanas con ESTE MISMO contorno, que es justo el del
               original: por diseño del NT comparten figura. */
            /* v4.5 — OPCIÓN B: si la plataforma re-recortó el original (su contorno era malo:
               sin puntos, < 4 segmentos o caja > 0.5 cm fuera del catálogo), «pedidoLogos[].contorno»
               trae el recorte preciso (≤ 50 segmentos, lienzo de 500) y se usa ESE. Si no viene, se
               copian los del original como en v4.4. Diego (2026-10-23) autorizó reescribir el
               contorno del original recodificado. */
            SET @rCont = NULL;
            SELECT TOP 1 @rCont = (
                SELECT c.LinIniX AS '@LinIniX', c.LinIniY AS '@LinIniY', c.LinFinX AS '@LinFinX',
                       c.LinFinY AS '@LinFinY', c.Aro AS '@Aro', @Qgenera AS '@Usuario'
                FROM OPENJSON(pl.value, '$.contorno')
                WITH (LinIniX INT '$.LinIniX', LinIniY INT '$.LinIniY', LinFinX INT '$.LinFinX',
                      LinFinY INT '$.LinFinY', Aro NUMERIC(8,2) '$.Aro') c
                FOR XML PATH('Partida'), ROOT('Partidas'), TYPE)
            FROM OPENJSON(@json, '$.pedidoLogos') pl
            WHERE JSON_VALUE(pl.value, '$.logo') = @rLogo
              AND (SELECT COUNT(*) FROM OPENJSON(pl.value, '$.contorno')) >= 3;
            IF @rCont IS NULL
                SET @rCont = (SELECT c.LinIniX AS '@LinIniX', c.LinIniY AS '@LinIniY', c.LinFinX AS '@LinFinX',
                                     c.LinFinY AS '@LinFinY', c.Aro AS '@Aro', @Qgenera AS '@Usuario'
                              FROM dbo.pvuPuntContornoImgLogo c WHERE c.cve_logo = @rLogo
                              FOR XML PATH('Partida'), ROOT('Partidas'), TYPE);
            SET @rObs = CONCAT('Recodificación de ', @rLogo, ' de sucursal ', @rSuc);
            SET @rNuevo = @rLogo;
            EXEC dbo.Spu_SolLogGeneraRecodificacion
                @cve_logo = @rNuevo OUTPUT, @Sucursal = @CveSucursal, @qgenera = @Qgenera,
                @MismaTienda = 0, @tieneImagen = @rImg, @cve_tipotela = @rTela, @art = @rArt,
                @observacion = @rObs, @celular = 0, @correo = '', @opcionTamano = @rOpc,
                @colorRibete = '', @idTipoVinil = 0, @xmlPosiciones = @pXml, @xmlContorno = @rCont;
            SET @rNuevo = UPPER(LTRIM(RTRIM(REPLACE(ISNULL(@rNuevo,''), '*', ''))));
            IF @rNuevo = '' OR @rNuevo = @rLogo
            BEGIN
                SET @rMsg = CONCAT('No se pudo recodificar ', @rLogo, ' de ', @rSuc, ': el NT no devolvió clave nueva.');
                RAISERROR(@rMsg, 16, 1);
            END;
            UPDATE @recod SET cveLogo = @rNuevo WHERE logo = @rLogo;
        END;


        --/* =============================================================
        --   2) PEDIDO y detalles
        --   ============================================================= */
		--select top 100 * from dbo.pvcatsucfolio  where tipo_docto='P' and cve_sucursal='PRUEBAS'

		-- PENDIENTE v4.8: FOLIO COMPARTIDO CON EL ESCRITORIO. En una sucursal real el NT de escritorio toma
		-- folios del mismo renglón de pvcatsucfolio. spu_Pedidos_Ins_Upd (:946-951) lee el consecutivo SIN
		-- candado y lo actualiza después (:992); el UPDLOCK de aquí no detiene esa lectura (la base no usa
		-- READ_COMMITTED_SNAPSHOT), y pvpedidos no tiene índice único por sucursal + serie + folio. Si un
		-- pedido del escritorio y uno de la plataforma se guardan al mismo tiempo en la misma sucursal,
		-- los dos pueden salir con el mismo folio. No se cambió el orden de candados porque no se puede
		-- probar con sólo lectura: lo decide Sistemas. (Lo mismo aplica al folio 'L' de logotipos, arriba.)
		/* v4.9 · FOLIO ÚNICO de pedidos: se aparta con UPDATE (candado exclusivo hasta el COMMIT; la
		   lectura del escritorio espera) y se avanza mientras ese folio ya exista en pvpedidos. */
		UPDATE dbo.pvcatsucfolio
        SET @BaseFolio  = ISNULL(consecutivo, 0) + 1,
            @BaseSerie  = serie,
            consecutivo = ISNULL(consecutivo, 0) + 1
        WHERE cve_sucursal = @CveSucursal
          AND tipo_docto   = 'P';

        WHILE EXISTS (
            SELECT 1
            FROM dbo.pvpedidos WITH (UPDLOCK, HOLDLOCK)
            WHERE cve_sucursal = @CveSucursal
              AND serie        = @BaseSerie
              AND folio        = RIGHT(REPLICATE('0', 15) + CAST(@BaseFolio AS VARCHAR(15)), 15))
            SET @BaseFolio = @BaseFolio + 1;

		SELECT @FolioLargo= RIGHT(REPLICATE('0', 15) + CAST(@BaseFolio AS VARCHAR(15)), 15)
		
		--select top 100 * from dbo.pvpedidos where serie='PB' and numero='10572' 
		--order by folio desc

        
        INSERT INTO dbo.pvpedidos
            (cve_sucursal,serie,folio, cve_cte,tipo_cte,status, agente,tipo_mon,paquete,mc,
			fechagen, qgenera, ord_compra ,contacto,plazo, subtotal,iva,total, descto,anio,numero,id_direccion,cve_lp,cve_iva,
			dir_embarque,status_fact,dir_facturar,impreso,tipo_cambio,monto_apartado,
			surtir_parcial,ivaincluido,origen,PrendasD,EnvioDirecto,Recuperar,ultstatus,ID,fechaent,cve_entrega,fechavigencia,Id_Origen,
			EquipoGen,Id_Prospecto) /* v4.7: como spu_Pedidos_Ins_Upd :973-974 y :984-985 */
        SELECT @CveSucursal,@BaseSerie,@FolioLargo,@CveCte,'N','A',@Agente,'MXP',CASE WHEN UPPER(LTRIM(RTRIM(JSON_VALUE(@json,'$.pedidoEnc.superFast')))) = 'S' THEN 'S' ELSE 'N' END,JSON_VALUE(@json,'$.pedidoEnc.mc'),
            GETDATE(),@Qgenera,'','',JSON_VALUE(@json,'$.pedidoEnc.plazo'),JSON_VALUE(@json,'$.pedidoEnc.subtotal'),JSON_VALUE(@json,'$.pedidoEnc.iva'),
			JSON_VALUE(@json,'$.pedidoEnc.total'),0,YEAR(GETDATE()),@BaseFolio,JSON_VALUE(@json,'$.pedidoEnc.idDireccion'),
			JSON_VALUE(@json,'$.pedidoEnc.cveLp'),JSON_VALUE(@json,'$.pedidoEnc.cveIva'),
			'TIENDA','N','PRINCIPAL','N',1.0,JSON_VALUE(@json,'$.pedidoEnc.montoApartado'),
			'S','N','','N','N','N','A',SUBSTRING(CONVERT(varchar(36), NEWID()), 1, 8),
			JSON_VALUE(@json,'$.pedidoEnc.fechaEnt'),JSON_VALUE(@json,'$.pedidoEnc.cveEntrega'),DATEADD(DAY,30,GETDATE()),
			ISNULL(TRY_CONVERT(tinyint, JSON_VALUE(@json,'$.pedidoEnc.idOrigen')), 6),
			LEFT(ISNULL(JSON_VALUE(@json,'$.pedidoEnc.equipoGen'), ''), 25),
			ISNULL(TRY_CONVERT(int, JSON_VALUE(@json,'$.pedidoEnc.idProspecto')), 0)
		

		Create Table #ReferBanco ( ReferBanco VarChar(20), ReferBanco2 VarChar(20))
 
		Insert Into #ReferBanco
		Exec spReferenciaBanco @CveSucursal, 'P', @FolioLargo
 
		Declare @RefBanco VarChar(20), @RefBanco2 VarChar(20)
 
		Select @RefBanco = MAX(ReferBanco), @RefBanco2 = MAX(ReferBanco2) From #ReferBanco
 
		Update pvpedidos Set RefBanco = @RefBanco, RefBanco2 = @RefBanco2 Where cve_sucursal  = @CveSucursal and serie = @BaseSerie and folio = @FolioLargo


		--select * from UNITAM..pvpedmod where serie='AP' and folio like '%12575'

        INSERT INTO dbo.pvpedmod
            (cve_sucursal,serie,folio,num_part,clave, talla, cantidad, preciou,iva,total,cve_lp,descto,
			csurtida,costologo,concostologo,xsurtir,a_producccion,cant_tienda,cant_almpt,cant_plan,
			cant_aprod,ivaincluido,preciociva,costocinta,concostocinta,SkuRelacionado)
        /* v4.7: las partidas ya se leyeron del JSON a @part (arriba, antes de la transacción), con
           su reparto. xsurtir = cantidad − surtida (spu_Pedidos_Ins_Upd :1216; csurtida nace en 0);
           cant_almpt / cant_plan / cant_aprod = Almacen / Planeado / Produccion (:1218-1220). */
        SELECT
             @CveSucursal,@BaseSerie,@FolioLargo,p.num_part AS partida
			 ,p.clave, p.talla, p.cantidad, p.precioU,p.iva,p.total,p.cveLp,0,
			 0,0,'N',p.cantidad - 0,'NO',p.cantTienda, ISNULL(p.Almacen, 0),ISNULL(p.Planeado, 0),
			 ISNULL(p.Produccion, 0),'N',0,0,'N',''
        FROM @part p
        ORDER BY p.RowID;

		
		--select * from UNITAM..pvPedKitLog where serie='PB' and folio like '%10554'

		 
        INSERT INTO dbo.pvPedKitLog
            ([cve_sucursal]
		   ,[serie]
           ,[folio]
           ,[num_part]
           ,[logo]
           ,[cve_posic]
           ,[cve_lp]
           ,[cantidad]
           ,[preciou]
           ,[total]
           ,[ruta]
           ,[clave]
           ,[cve_logotipo]
           ,[cve_linea]
           ,[cve_sublinea]
           ,[iva]
           ,[cve_gpo_gp]
           ,[ivaincluido]
           ,[preciociva])
        SELECT
            @CveSucursal, @BaseSerie,@FolioLargo,COALESCE(
    k.num_part,
    RIGHT(REPLICATE('0',3) +
    CAST(ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS VARCHAR(3)),3)) AS partida,
	COALESCE(m.cve_logotipo, rc.cveLogo, k.logo),k.cvePosic,k.cveLp,K.cantidad,k.precioU,k.total,ISNULL(k.ruta,''),
			k.clave,k.cveLogotipo,k.cveLinea,k.cveSublinea,k.iva,cveGpoGp,'N',0
        FROM OPENJSON(@json, '$.pedidoLogos')
        WITH (
            clave        VARCHAR(15)   '$.clave',
            cantidad     numeric           '$.cantidad',
            cveLp       VARCHAR(15)   '$.cveLp',
            precioU      DECIMAL(10,2) '$.precioU',
            total        DECIMAL(18,2) '$.total',
            refLogo     VARCHAR(10)   '$.refLogo',
            cvePosic    VARCHAR(2)   '$.cvePosic',
            cveLinea    VARCHAR(2)   '$.cveLinea',
            cveSublinea VARCHAR(2)   '$.cveSublinea',
			cveLogotipo VARCHAR(15)   '$.cveLogotipo',
			cveGpoGp   VARCHAR(15)   '$.cveGpoGp',
			iva			 numeric(14,4)   '$.iva',
			logo VARCHAR(15) '$.logo',
			num_part VARCHAR(3) '$.num_part',
			ruta VARCHAR(5) '$.ruta' /* v4.2: renglones del texto bordado (spu_Pedidos_Ins_Upd :1325) */
        ) k
        LEFT JOIN @mapLogos m ON m.refLogo = k.refLogo
        LEFT JOIN @recod rc ON rc.logo = UPPER(LTRIM(RTRIM(k.logo)))
		WHERE m.cve_logotipo IS NOT NULL
		OR k.logo IS NOT NULL
			
		
	  --select * from UNITAM..pvpedobserv where serie='PB' and folio like '%10539'
	  --select top 100 * from UNITAM..pvpedobserv where serie='WE' order by folio desc

       INSERT INTO dbo.pvpedobserv
            ([cve_sucursal]
           ,[serie]
           ,[folio]
           ,[observaciones]
           ,[dir_entrega],[codigo_postal],[DDireccion1],[DDireccion2],[DNumExterior],[DNumInterior]
           ,[DCiudad],[DColonia],[DEstado],[Telefono],[Celular],[AtencionA]
           ,[Id_Paqueteria]
           ,[Sucursal]
           ,[RecogerEnSucursal]
           ,[FletesCalculados]
           ,[PesoCalculado])
        SELECT
            @CveSucursal,@BaseSerie,@FolioLargo,
			ISNULL(NULLIF(LTRIM(RTRIM(o.observaciones)),''),
			'Una vez facturado el apartado no se aceptará ningún tipo de modificación, devolución o cancelación.  Es obligatorio presentar este comprobante para la entrega del pedido.  Favor de firmar de conformidad este apartado.'),
            o.dirEntrega, o.codigoPostal, o.dDireccion1, o.dDireccion2, o.dNumExterior, o.dNumInterior,
            o.dCiudad, o.dColonia, o.dEstado, o.telefono, o.celular, o.atencionA,
            ISNULL(o.idPaqueteria, 3), o.sucursal,
            CASE WHEN UPPER(o.recogerEnSucursal) = 'N' THEN 'N' ELSE 'S' END,
            ISNULL(o.fletesCalculados, 0), ISNULL(NULLIF(o.pesoCalculado, 0), @PesoCalc) /* v4.7 */
        FROM (SELECT 1 AS uno) u
        OUTER APPLY (
            SELECT TOP 1 * FROM OPENJSON(@json, '$.pedidoObserv')
            WITH (
                observaciones     NVARCHAR(MAX) '$.observaciones',
                dirEntrega        NVARCHAR(MAX) '$.dirEntrega',
                codigoPostal      VARCHAR(10)   '$.codigoPostal',
                dDireccion1       VARCHAR(140)  '$.dDireccion1',
                dDireccion2       VARCHAR(140)  '$.dDireccion2',
                dNumExterior      VARCHAR(20)   '$.dNumExterior',
                dNumInterior      VARCHAR(10)   '$.dNumInterior',
                dCiudad           VARCHAR(50)   '$.dCiudad',
                dColonia          VARCHAR(160)  '$.dColonia',
                dEstado           VARCHAR(50)   '$.dEstado',
                telefono          VARCHAR(20)   '$.telefono',
                celular           VARCHAR(20)   '$.celular',
                atencionA         VARCHAR(100)  '$.atencionA',
                idPaqueteria      TINYINT       '$.idPaqueteria',
                sucursal          VARCHAR(20)   '$.sucursal',
                recogerEnSucursal VARCHAR(2)    '$.recogerEnSucursal',
                fletesCalculados  INT           '$.fletesCalculados',
                pesoCalculado     NUMERIC(10,3) '$.pesoCalculado'
            )
        ) o;

        /* v4 — nombres bordados (spu_Pedidos_Ins_Upd :1240-1261) */
        INSERT INTO dbo.pvpednombre
            (cve_sucursal, serie, folio, num_part, nombre,
             depto, cve_colorn, cve_letran, cve_colord, cve_letrad, texto3, cve_colort3, cve_letrat3)
        SELECT
            @CveSucursal, @BaseSerie, @FolioLargo,
            RIGHT('0000' + COALESCE(NULLIF(LTRIM(RTRIM(n.num_part)), ''), CAST(CAST(n.[key] AS INT) + 1 AS VARCHAR(4))), 4),
            n.nombre,
            CASE WHEN n.depto IS NOT NULL AND LTRIM(RTRIM(n.depto)) <> '' THEN n.depto ELSE '' END,
            n.cveColorn, n.cveLetran,
            CASE WHEN n.depto IS NOT NULL AND LTRIM(RTRIM(n.depto)) <> '' THEN n.cveColord ELSE '' END,
            CASE WHEN n.depto IS NOT NULL AND LTRIM(RTRIM(n.depto)) <> '' THEN n.cveLetrad ELSE '' END,
            CASE WHEN n.texto3 IS NOT NULL AND LTRIM(RTRIM(n.texto3)) <> '' THEN n.texto3 ELSE '' END,
            CASE WHEN n.texto3 IS NOT NULL AND LTRIM(RTRIM(n.texto3)) <> '' THEN n.cveColort3 ELSE '' END,
            CASE WHEN n.texto3 IS NOT NULL AND LTRIM(RTRIM(n.texto3)) <> '' THEN n.cveLetrat3 ELSE '' END
        FROM (
            SELECT a.[key], b.*
            FROM OPENJSON(@json, '$.pedidoNombres') a
            CROSS APPLY OPENJSON(a.value)
            WITH (
                num_part   VARCHAR(4)  '$.num_part',
                nombre     VARCHAR(50) '$.nombre',
                depto      VARCHAR(50) '$.depto',
                cveColorn  VARCHAR(4)  '$.cveColorn',
                cveLetran  VARCHAR(4)  '$.cveLetran',
                cveColord  VARCHAR(4)  '$.cveColord',
                cveLetrad  VARCHAR(4)  '$.cveLetrad',
                texto3     VARCHAR(50) '$.texto3',
                cveColort3 VARCHAR(4)  '$.cveColort3',
                cveLetrat3 VARCHAR(4)  '$.cveLetrat3'
            ) b
        ) n
        ORDER BY 4;

        /* v4.3 — liga nombre <-> partida (spu_Pedidos_Ins_Upd :1264-1305).
           El NT manda un Item por pieza y agrupa por partida, nombre, SKU y mc
           (cantidad = count(*)); aquí cada elemento ya trae su cantidad y se suma
           por la misma llave. num_part = consecutivo del nombre (4), kit = partida (3). */
        INSERT INTO dbo.pvpednommod
            (cve_sucursal, serie, folio, num_part, talla,
             cantidad, paquete, mc, kit, clave, cve_posic)
        SELECT
            @CveSucursal, @BaseSerie, @FolioLargo,
            x.num_part, x.talla, SUM(x.cantidad), 'N', x.mc, x.kit, x.clave, NULL
        FROM (
            SELECT
                RIGHT('0000' + LTRIM(RTRIM(p.num_part)), 4) AS num_part,
                RIGHT('000' + LTRIM(RTRIM(p.kit)), 3)       AS kit,
                LTRIM(RTRIM(p.clave))                         AS clave,
                LTRIM(RTRIM(p.talla))                         AS talla,
                ISNULL(p.cantidad, 0)                         AS cantidad,
                CASE WHEN p.mc = 'S' THEN 'S' ELSE 'N' END    AS mc
            FROM OPENJSON(@json, '$.pedidoNombresPartidas')
            WITH (
                num_part VARCHAR(4)     '$.num_part',
                kit      VARCHAR(3)     '$.kit',
                clave    VARCHAR(15)    '$.clave',
                talla    VARCHAR(50)    '$.talla',
                cantidad NUMERIC(18,2)  '$.cantidad',
                mc       VARCHAR(1)     '$.mc'
            ) p
            WHERE p.num_part IS NOT NULL AND p.kit IS NOT NULL AND p.clave IS NOT NULL
        ) x
        GROUP BY x.kit, x.num_part, x.clave, x.talla, x.mc;

        /* v4 — digitalización ligada al logo (spu_Pedidos_Ins_Upd :1485-1495) */
        INSERT INTO dbo.pvpeddigit (cve_sucursal, serie, folio, logo)
        SELECT @CveSucursal, @BaseSerie, @FolioLargo, x.logo
        FROM (
            SELECT UPPER(COALESCE(m.cve_logotipo, rc.cveLogo, NULLIF(LTRIM(RTRIM(d.logo)),''))) AS logo
            FROM OPENJSON(@json, '$.pedidoDigit')
            WITH (
                num_part VARCHAR(3)  '$.num_part',
                refLogo  VARCHAR(10) '$.refLogo',
                logo     VARCHAR(20) '$.logo'
            ) d
            LEFT JOIN @mapLogos m ON m.refLogo = d.refLogo
            LEFT JOIN @recod rc ON rc.logo = UPPER(LTRIM(RTRIM(d.logo)))
        ) x
        WHERE x.logo IS NOT NULL
        GROUP BY x.logo;


			UPDATE dbo.pvcatsucfolio SET consecutivo = @BaseFolio WHERE cve_sucursal = @CveSucursal and tipo_docto = 'P';

        COMMIT TRAN;

		  -- Resultset de confirmación
        SELECT
            @BaseSerie                           AS seriePedido,
            @BaseFolio                           AS foliopedido,
            (SELECT MIN(cve_logotipo) FROM @mapLogos) AS cve_logotipo_ini,
            (SELECT MAX(cve_logotipo) FROM @mapLogos) AS cve_logotipo_fin;

			select refLogo,cve_logotipo from @mapLogos

			-- v4: recodificaciones, original -> nuevo en la sucursal
			select logo, sucursalLogo, cveLogo from @recod


        
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRAN;
        THROW;   -- relanza el error al llamador (web)
    END CATCH;
END;
