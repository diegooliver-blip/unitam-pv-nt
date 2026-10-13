/* Usp_InsPedidoPv · v3 PROPUESTA 2026-10-13 (plataforma PV-NT, orden de Diego: envío automático).
 *
 * Sobre la v2 aplicada el 2026-10-12 (logotipo existente por Pedlogos[].logo):
 *   1. FechaImagen sólo si logotipos[].tieneImagen = 1, como Spu_SolLogInsertaNvoLog:48-50.
 *      Antes iba GETDATE() siempre: el PV creía que PB408 tenía imagen y enseñaba un cuadro vacío.
 *   2. num_part de pvpedmod y pvPedKitLog viaja en el JSON (PedidoPartidas[].num_part,
 *      Pedlogos[].num_part, "001"…). En el NT la partida agrupa las tallas del mismo modelo y
 *      precio y sus bordados llevan esa misma partida (N- 110526 de NORTE). Antes el SP numeraba
 *      cada renglón por su cuenta y los bordados quedaban colgados de otra prenda (PB 10558/10559).
 *      Sin num_part en el JSON se comporta como antes (ROW_NUMBER).
 * Anterior: docs/erp/Usp_InsPedidoPv.vivo.sql (v2). */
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

	

	--select top 100 * from UNITAM..pvcatlogotipos

    -- Campos comunes (una sola vez, desde el nodo 'general')
    DECLARE @CveSucursal VARCHAR(15)  = JSON_VALUE(@json,'$.general.cve_sucursal');
    DECLARE @CveCte       VARCHAR(15) = JSON_VALUE(@json,'$.general.cve_cte');
    DECLARE @Agente       VARCHAR(45) = JSON_VALUE(@json,'$.general.agente');
    DECLARE @Qgenera      VARCHAR(15) = JSON_VALUE(@json,'$.general.qgenera');
    
	SET @CveSucursal='PRUEBAS'

    DECLARE @mapLogos TABLE (
        ref_logo     VARCHAR(10) PRIMARY KEY,
        consec       INT,
        cve_logotipo VARCHAR(15)
    );
    DECLARE @BaseLogo  INT;
    DECLARE @SerieLogo VARCHAR(3);
    DECLARE @UltimoLogo INT;

	DECLARE @BaseSerie VARCHAR(2),@BaseFolio INT, @FolioLargo VARCHAR(15)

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
        FROM OPENJSON(@json, '$.logotipos') lg;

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
			'','','',CASE WHEN l.tieneImagen = 1 THEN GETDATE() END,L.ITEMNMBR,'','',0  -- FechaImagen sólo con imagen (como Spu_SolLogInsertaNvoLog:48-50)
        FROM OPENJSON(@json, '$.logotipos')
        WITH (
			ref_logo	 VARCHAR(10) '$.ref_logo',
            descripcion  VARCHAR(60)  '$.descripcion',
            ancho        VARCHAR(15) '$.ancho',
            alto         VARCHAR(15) '$.alto',
            tamano       VARCHAR(80)   '$.tamano',
            cve_tamano   VARCHAR(15)   '$.cve_tamano',
            codigo_digit CHAR(1)   '$.codigo_digit',
            cve_tipotela VARCHAR(16)   '$.cve_tipotela',
            num_hilos    VARCHAR(2)           '$.num_hilos',
            tipo_logo    VARCHAR(50)   '$.tipo_logo',
			ITEMNMBR    VARCHAR(17)   '$.ITEMNMBR',
			tieneImagen  INT          '$.tieneImagen'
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
        FROM OPENJSON(@json, '$.logotipos') lg
        INNER JOIN @mapLogos m ON m.ref_logo = JSON_VALUE(lg.value,'$.ref_logo')
		INNER JOIN	pvcatlogstatus ls ON m.cve_logotipo = ls.cve_logo AND ls.Sucursal=@CveSucursal
        CROSS APPLY OPENJSON(lg.value, '$.autorizacion')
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
        FROM OPENJSON(@json, '$.logotipos') lg
        JOIN @mapLogos m ON m.ref_logo = JSON_VALUE(lg.value,'$.ref_logo')
        CROSS APPLY OPENJSON(lg.value, '$.hilos')
        WITH (
            cve_color VARCHAR(2) '$.cve_color',
            num       varchar(2)        '$.num'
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
		--select top 100 * from dbo.pvcatsucfolio  where tipo_docto='P' and cve_sucursal='PRUEBAS'

		 SELECT
            @BaseSerie  = serie,
            @BaseFolio = ISNULL(consecutivo + 1, 1)
        FROM dbo.pvcatsucfolio WITH (UPDLOCK, HOLDLOCK)
        WHERE cve_sucursal = @CveSucursal
          AND tipo_docto   = 'P';

		SELECT @FolioLargo= RIGHT(REPLICATE('0', 15) + CAST(@BaseFolio AS VARCHAR(15)), 15)
		
		--select top 100 * from dbo.pvpedidos where serie='PB' and numero='10555' order by folio desc

        
        INSERT INTO dbo.pvpedidos
            (cve_sucursal,serie,folio, cve_cte,tipo_cte,status, agente,tipo_mon,paquete,mc,
			fechagen, qgenera, ord_compra ,contacto,plazo, subtotal,iva,total, descto,anio,numero,id_direccion,cve_lp,cve_iva,
			dir_embarque,status_fact,dir_facturar,impreso,tipo_cambio,monto_apartado,
			surtir_parcial,ivaincluido,origen,PrendasD,EnvioDirecto,Recuperar,ultstatus,ID,fechaent,cve_entrega,fechavigencia)
        SELECT @CveSucursal,@BaseSerie,@FolioLargo,@CveCte,'N','A',@Agente,'MXP','N',JSON_VALUE(@json,'$.pedidoEnc.mc'),
            GETDATE(),@Qgenera,'','',JSON_VALUE(@json,'$.pedidoEnc.plazo'),JSON_VALUE(@json,'$.pedidoEnc.subtotal'),JSON_VALUE(@json,'$.pedidoEnc.iva'),
			JSON_VALUE(@json,'$.pedidoEnc.total'),0,YEAR(GETDATE()),@BaseFolio,JSON_VALUE(@json,'$.pedidoEnc.id_direccion'),
			JSON_VALUE(@json,'$.pedidoEnc.cve_lp'),JSON_VALUE(@json,'$.pedidoEnc.cve_iva'),
			'TIENDA','N','PRINCIPAL','N',1.0,JSON_VALUE(@json,'$.pedidoEnc.monto_apartado'),
			'S','N','','N','N','N','B',SUBSTRING(CONVERT(varchar(36), NEWID()), 1, 8),
			JSON_VALUE(@json,'$.pedidoEnc.fechaent'),JSON_VALUE(@json,'$.pedidoEnc.cve_entrega'),DATEADD(DAY,30,GETDATE())
		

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
        SELECT
             @CveSucursal,@BaseSerie,@FolioLargo,COALESCE(num_part, RIGHT(REPLICATE('0',3) + CAST(ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS VARCHAR(3)),3)) AS partida  -- la partida del NT viaja en el JSON
			 ,clave, talla, cantidad, preciou,iva,total,cve_lp,0,
			 0,0,'N',0,'NO',cant_tienda, cant_almpt,0,
			 0,'N',0,0,'N',''
        FROM OPENJSON(@json, '$.PedidoPartidas')
        WITH (   
            clave        VARCHAR(15)   '$.clave',
            talla        VARCHAR(50)   '$.talla',
            cantidad     numeric       '$.cantidad',
            preciou      NUMERIC(10,2) '$.preciou',
			iva			 NUMERIC(14,2) '$.iva',
			total		 NUMERIC(18,2) '$.total',
            cve_lp       VARCHAR(15)   '$.cve_lp',
			cant_tienda  VARCHAR(15)   '$.cant_tienda',
			cant_almpt   VARCHAR(15)   '$.cant_almpt',
			num_part     VARCHAR(3)    '$.num_part'
			
			
        );

		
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
            @CveSucursal, @BaseSerie,@FolioLargo,COALESCE(k.num_part, RIGHT(REPLICATE('0',3) + CAST(ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS VARCHAR(3)),3)) AS partida,COALESCE(m.cve_logotipo, k.logo),k.cve_posic,k.cve_lp,K.cantidad,k.preciou,k.total,'',
			k.clave,k.cve_logotipo,k.cve_linea,k.cve_sublinea,k.iva,cve_gpo_gp,'N',0
        FROM OPENJSON(@json, '$.Pedlogos')
        WITH (
            clave        VARCHAR(15)   '$.clave',
            cantidad     numeric           '$.cantidad',
            cve_lp       VARCHAR(15)   '$.cve_lp',
            preciou      DECIMAL(10,2) '$.preciou',
            total        DECIMAL(18,2) '$.total',
            ref_logo     VARCHAR(10)   '$.ref_logo',
            logo         VARCHAR(15)   '$.logo',          -- logotipo YA dado de alta (LNxxxxx)
            cve_posic    VARCHAR(2)   '$.cve_posic',
            cve_linea    VARCHAR(2)   '$.cve_linea',
            cve_sublinea VARCHAR(2)   '$.cve_sublinea',
			cve_logotipo VARCHAR(15)   '$.cve_logotipo',
			cve_gpo_gp   VARCHAR(15)   '$.cve_gpo_gp',
			iva			 numeric(14,4)   '$.iva',
			num_part     VARCHAR(3)    '$.num_part'
        ) k
        LEFT JOIN @mapLogos m ON m.ref_logo = k.ref_logo   -- antes JOIN: descartaba los logotipos existentes
        WHERE m.cve_logotipo IS NOT NULL OR k.logo IS NOT NULL;
			
		
	  --select * from UNITAM..pvpedobserv where serie='PB' and folio like '%10539'
	  --select top 100 * from UNITAM..pvpedobserv where serie='WE' order by folio desc

       INSERT INTO dbo.pvpedobserv
            ([cve_sucursal]
           ,[serie]
           ,[folio]
           ,[observaciones]
           ,[Id_Paqueteria]
           ,[RecogerEnSucursal]
           ,[FletesCalculados]
           ,[PesoCalculado])
        SELECT
            @CveSucursal,@BaseSerie,@FolioLargo,
			'Una vez facturado el apartado no se aceptará ningún tipo de modificación, devolución o cancelación.  Es obligatorio presentar este comprobante para la entrega del pedido.  Favor de firmar de conformidad este apartado.',
            3,'S',0,0


			UPDATE dbo.pvcatsucfolio SET consecutivo = @BaseFolio WHERE cve_sucursal = @CveSucursal and tipo_docto = 'P';

        COMMIT TRAN;

		  -- Resultset de confirmación
        SELECT
            @BaseSerie                           AS seriePedido,
            @BaseFolio                           AS foliopedido,
            (SELECT MIN(cve_logotipo) FROM @mapLogos) AS cve_logotipo_ini,
            (SELECT MAX(cve_logotipo) FROM @mapLogos) AS cve_logotipo_fin;

			select ref_logo,cve_logotipo from @mapLogos


        
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRAN;
        THROW;   -- relanza el error al llamador (web)
    END CATCH;
END;
