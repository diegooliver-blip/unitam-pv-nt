
CREATE PROCEDURE dbo.Usp_InsPedidoPv
    @json       NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;  

   
    IF @json IS NULL OR ISJSON(@json) = 0
    BEGIN
        RAISERROR('El JSON no es válido o está vacío.', 16, 1);
        RETURN;
    END;

    -- Campos comunes (una sola vez, desde el nodo 'general')
    DECLARE @CveSucursal VARCHAR(30)  = JSON_VALUE(@json,'$.general.cve_sucursal');
    DECLARE @CveCte       VARCHAR(50) = JSON_VALUE(@json,'$.general.cve_cte');
    DECLARE @Agente       VARCHAR(50) = JSON_VALUE(@json,'$.general.agente');
    DECLARE @Qgenera      VARCHAR(50) = JSON_VALUE(@json,'$.general.qgenera');
    
    DECLARE @mapLogos TABLE (
        ref_logo     VARCHAR(10) PRIMARY KEY,
        consec       INT,
        cve_logotipo VARCHAR(20)
    );
    DECLARE @BaseLogo  INT;
    DECLARE @SerieLogo VARCHAR(10);
    DECLARE @UltimoLogo INT;

    BEGIN TRY
        BEGIN TRAN;

        SELECT
            @BaseLogo  = ISNULL(consecutivo + 1, 1),
            @SerieLogo = serie
        FROM dbo.pvcatsucfolio WITH (UPDLOCK, HOLDLOCK)
        WHERE cve_sucursal = @CveSucursal
          AND tipo_docto   = 'L';

        INSERT INTO @mapLogos (ref_logo, consec, cve_logotipo)
        SELECT
            JSON_VALUE(lg.value,'$.ref_logo'),
            @BaseLogo + CAST(lg.[key] AS INT),
            CONCAT(@SerieLogo, @BaseLogo + CAST(lg.[key] AS INT))
        FROM OPENJSON(@json, '$.pvcatlogotipos') lg;

		--SELECT TOP 100 * FROM pvcatlogotipos ORDER BY DEX_ROW_ID DESC
		--select * from UNITAM..pvcatlogotipos where cve_logo='PB363'
		--select * from UNITAM..pvcatlogotipos where cve_logo='PB366'
        INSERT INTO dbo.pvcatlogotipos
            (cve_logo,descripcion,cve_cte,cve_sucursal,
             agente, qgenera, ancho, alto, tamano, cve_tamano, codigo_digit,
             cve_tipotela, num_hilos, tipo_logo, fechagen,tipo,cve_tipo,cve_medida,puntadas,tiempo,codigo_barras,
			 status,cve_color,cobrar_digit,logo_recod,tipo_modif,cve_clase,muestraenv,FechaImagen,ITEMNMBR,Duplicado,ColorRibete,Id_TipoVinil) -- pendiente de revisar codigo_digit
        SELECT
            m.cve_logotipo, l.descripcion,@CveCte,@CveSucursal,
             @Agente,@Qgenera, l.ancho, l.alto, l.tamano, l.cve_tamano, l.codigo_digit,
            l.cve_tipotela, l.num_hilos, l.tipo_logo,GETDATE(),'N','','',0,0.00,'','S','','','',
			'','','',GETDATE(),L.ITEMNMBR,'','',0
        FROM OPENJSON(@json, '$.pvcatlogotipos')
        WITH (
			ref_logo	  VARCHAR(10) '$.ref_logo',
            descripcion  VARCHAR(200)  '$.descripcion',
            ancho        DECIMAL(10,2) '$.ancho',
            alto         DECIMAL(10,2) '$.alto',
            tamano       VARCHAR(50)   '$.tamano',
            cve_tamano   VARCHAR(20)   '$.cve_tamano',
            codigo_digit VARCHAR(20)   '$.codigo_digit',
            cve_tipotela VARCHAR(30)   '$.cve_tipotela',
            num_hilos    INT           '$.num_hilos',
            tipo_logo    VARCHAR(30)   '$.tipo_logo',
			ITEMNMBR    VARCHAR(30)   '$.ITEMNMBR'
        ) l
        JOIN @mapLogos m ON m.ref_logo = l.ref_logo;

		--select top 100 * from UNITAM..pvcatlogstatus order by Fecha desc

		INSERT INTO UNITAM..pvcatlogstatus (Sucursal, cve_logo, Estatus, Fecha, TEst) 
			select @CveSucursal,m.cve_logotipo,'N',GETDATE(),'S' 
			from @mapLogos m 

		--select top 100 * from pvlogoautorizacion WHERE CVE_LOGO='PB363' order by DEX_ROW_ID desc
		--select top 100 * from pvlogoautorizacion WHERE CVE_LOGO='PB366' order by DEX_ROW_ID desc

        INSERT INTO dbo.pvlogoautorizacion (Sucursal, cve_logo, Celular, Correo,Dex_Status)
        SELECT @CveSucursal, m.cve_logotipo, h.Celular, h.Correo, ls.DEX_ROW_ID 
        FROM OPENJSON(@json, '$.pvcatlogotipos') lg
        INNER JOIN @mapLogos m ON m.ref_logo = JSON_VALUE(lg.value,'$.ref_logo')
		INNER JOIN	pvcatlogstatus ls ON m.cve_logotipo = ls.cve_logo AND ls.Sucursal=@CveSucursal
        CROSS APPLY OPENJSON(lg.value, '$.pvlogoautorizacion')
        WITH (
            Celular NUMERIC '$.Celular',
            Correo  VARCHAR(100)'$.Correo'
        ) h;

		--select top 100 * from pvlogoobserv WHERE cve_logotipo='PB363' --order by DEX_ROW_ID desc
		--select top 100 * from pvlogoobserv WHERE cve_logotipo='PB366' --order by DEX_ROW_ID desc

		INSERT INTO dbo.pvlogoobserv (cve_sucursal,cve_logotipo,observaciones)
			select @CveSucursal,m.cve_logotipo,
			'--#-- ' + ' CAPTURADO: PVIA '
			from @mapLogos m 

		--select top 100 * from pvcatlogohil WHERE cve_logo='PB363' --order by DEX_ROW_ID desc
		--select top 100 * from pvcatlogohil WHERE cve_logo='PB366' --order by DEX_ROW_ID desc

       
        INSERT INTO dbo.pvcatlogohil (cve_sucursal, cve_logo, cve_color, num)
        SELECT
            @CveSucursal, m.cve_logotipo, h.cve_color, h.num
        FROM OPENJSON(@json, '$.pvcatlogotipos') lg
        JOIN @mapLogos m ON m.ref_logo = JSON_VALUE(lg.value,'$.ref_logo')
        CROSS APPLY OPENJSON(lg.value, '$.pvcatlogohil')
        WITH (
            cve_color VARCHAR(5) '$.cve_color',
            num       INT        '$.num'
        ) h;

       
        SET @UltimoLogo = (SELECT MAX(consec) FROM @mapLogos);

        IF @UltimoLogo IS NOT NULL
            UPDATE dbo.pvcatsucfolio
            SET consecutivo = @UltimoLogo
            WHERE cve_sucursal = @CveSucursal
              AND tipo_docto   = 'L';


        --/* =============================================================
        --   2) PEDIDO y detalles
        --   ============================================================= */

        ---- 2.1 Cabecera ------------------------------------------------
        --INSERT INTO dbo.pvpedidos
        --    (cve_sucursal, cve_cte, agente, qgenera, mc, plazo,
        --     subtotal, iva, total, cve_lp, facturado, monto_apartado)
        --SELECT
        --    JSON_VALUE(@json,'$.pvpedidos.cve_sucursal'),
        --    JSON_VALUE(@json,'$.pvpedidos.cve_cte'),
        --    JSON_VALUE(@json,'$.pvpedidos.agente'),
        --    JSON_VALUE(@json,'$.pvpedidos.qgenera'),
        --    JSON_VALUE(@json,'$.pvpedidos.mc'),
        --    JSON_VALUE(@json,'$.pvpedidos.plazo'),
        --    JSON_VALUE(@json,'$.pvpedidos.subtotal'),
        --    JSON_VALUE(@json,'$.pvpedidos.iva'),
        --    JSON_VALUE(@json,'$.pvpedidos.total'),
        --    JSON_VALUE(@json,'$.pvpedidos.cve_lp'),
        --    JSON_VALUE(@json,'$.pvpedidos.facturado'),
        --    JSON_VALUE(@json,'$.pvpedidos.monto_apartado');

        --SET @id_pedido = SCOPE_IDENTITY();

        ---- 2.2 Observaciones -------------------------------------------
        --INSERT INTO dbo.pvpedobserv
        --    (id_pedido, cve_sucursal, Sucursal, codigo_postal, DDireccion1, DDireccion2,
        --     DNumExterior, DNumInterior, DCiudad, DColonia, DEstado, Telefono, Celular, AtencionA)
        --SELECT
        --    @id_pedido,
        --    JSON_VALUE(@json,'$.pvpedobserv.cve_sucursal'),
        --    JSON_VALUE(@json,'$.pvpedobserv.Sucursal'),
        --    JSON_VALUE(@json,'$.pvpedobserv.codigo_postal'),
        --    JSON_VALUE(@json,'$.pvpedobserv.DDireccion1'),
        --    JSON_VALUE(@json,'$.pvpedobserv.DDireccion2'),
        --    JSON_VALUE(@json,'$.pvpedobserv.DNumExterior'),
        --    JSON_VALUE(@json,'$.pvpedobserv.DNumInterior'),
        --    JSON_VALUE(@json,'$.pvpedobserv.DCiudad'),
        --    JSON_VALUE(@json,'$.pvpedobserv.DColonia'),
        --    JSON_VALUE(@json,'$.pvpedobserv.DEstado'),
        --    JSON_VALUE(@json,'$.pvpedobserv.Telefono'),
        --    JSON_VALUE(@json,'$.pvpedobserv.Celular'),
        --    JSON_VALUE(@json,'$.pvpedobserv.AtencionA');

        ---- 2.3 Prendas (pvpedmod) --------------------------------------
        --INSERT INTO dbo.pvpedmod
        --    (id_pedido, cve_sucursal, clave, talla, cantidad, preciou, cve_lp, xsurtir, cant_almpt)
        --SELECT
        --    @id_pedido, cve_sucursal, clave, talla, cantidad, preciou, cve_lp, xsurtir, cant_almpt
        --FROM OPENJSON(@json, '$.pvpedmod')
        --WITH (
        --    cve_sucursal VARCHAR(5)    '$.cve_sucursal',
        --    clave        VARCHAR(30)   '$.clave',
        --    talla        VARCHAR(10)   '$.talla',
        --    cantidad     INT           '$.cantidad',
        --    preciou      DECIMAL(18,2) '$.preciou',
        --    cve_lp       VARCHAR(10)   '$.cve_lp',
        --    xsurtir      INT           '$.xsurtir',
        --    cant_almpt   INT           '$.cant_almpt'
        --);

        ---- 2.4 Kit de logos (pvPedKitLog) ------------------------------
        --INSERT INTO dbo.pvPedKitLog
        --    (id_pedido, cve_sucursal, clave, cantidad, cve_lp, preciou, total,
        --     ref_logo, cve_logotipo, cve_posic, cve_linea, cve_sublinea)
        --SELECT
        --    @id_pedido, k.cve_sucursal, k.clave, k.cantidad, k.cve_lp, k.preciou, k.total,
        --    k.ref_logo, m.cve_logotipo, k.cve_posic, k.cve_linea, k.cve_sublinea
        --FROM OPENJSON(@json, '$.pvPedKitLog')
        --WITH (
        --    cve_sucursal VARCHAR(5)    '$.cve_sucursal',
        --    clave        VARCHAR(30)   '$.clave',
        --    cantidad     INT           '$.cantidad',
        --    cve_lp       VARCHAR(10)   '$.cve_lp',
        --    preciou      DECIMAL(18,2) '$.preciou',
        --    total        DECIMAL(18,2) '$.total',
        --    ref_logo     VARCHAR(10)   '$.ref_logo',
        --    cve_posic    VARCHAR(10)   '$.cve_posic',
        --    cve_linea    VARCHAR(10)   '$.cve_linea',
        --    cve_sublinea VARCHAR(10)   '$.cve_sublinea'
        --) k
        --JOIN @mapLogos m ON m.ref_logo = k.ref_logo;

        ---- 2.5 Nombres (pvpednombre) -----------------------------------
        --INSERT INTO dbo.pvpednombre
        --    (id_pedido, cve_sucursal, nombre, depto, cve_colorn, cve_letran,
        --     cve_colord, cve_letrad, texto3, cve_colort3, cve_letrat3)
        --SELECT
        --    @id_pedido, cve_sucursal, nombre, depto, cve_colorn, cve_letran,
        --    cve_colord, cve_letrad, texto3, cve_colort3, cve_letrat3
        --FROM OPENJSON(@json, '$.pvpednombre')
        --WITH (
        --    cve_sucursal VARCHAR(5)   '$.cve_sucursal',
        --    nombre       VARCHAR(100) '$.nombre',
        --    depto        VARCHAR(50)  '$.depto',
        --    cve_colorn   VARCHAR(5)   '$.cve_colorn',
        --    cve_letran   VARCHAR(5)   '$.cve_letran',
        --    cve_colord   VARCHAR(5)   '$.cve_colord',
        --    cve_letrad   VARCHAR(5)   '$.cve_letrad',
        --    texto3       VARCHAR(100) '$.texto3',
        --    cve_colort3  VARCHAR(5)   '$.cve_colort3',
        --    cve_letrat3  VARCHAR(5)   '$.cve_letrat3'
        --);

        ---- 2.6 Digitalización (pvpeddigit) -----------------------------
        --INSERT INTO dbo.pvpeddigit (id_pedido, cve_sucursal, ref_logo, cve_logotipo)
        --SELECT @id_pedido, d.cve_sucursal, d.ref_logo, m.cve_logotipo
        --FROM OPENJSON(@json, '$.pvpeddigit')
        --WITH (
        --    cve_sucursal VARCHAR(5)  '$.cve_sucursal',
        --    ref_logo     VARCHAR(10) '$.ref_logo'
        --) d
        --JOIN @mapLogos m ON m.ref_logo = d.ref_logo;

        COMMIT TRAN;

        ---- Resultset de confirmación
        SELECT
        --    @id_pedido                           AS id_pedido,
        --    @SerieLogo                           AS serie,
        --    (SELECT MIN(consec) FROM @mapLogos)  AS consec_ini,
        --    (SELECT MAX(consec) FROM @mapLogos)  AS consec_fin,
            (SELECT MIN(cve_logotipo) FROM @mapLogos) AS cve_logotipo_ini,
            (SELECT MAX(cve_logotipo) FROM @mapLogos) AS cve_logotipo_fin;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRAN;
        THROW;   -- relanza el error al llamador (web)
    END CATCH;
END;
