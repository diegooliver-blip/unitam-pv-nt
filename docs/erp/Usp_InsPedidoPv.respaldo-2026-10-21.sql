
CREATE PROCEDURE [dbo].[Usp_InsPedidoPv]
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
	DECLARE @CveSucursal VARCHAR(15)  = JSON_VALUE(@json,'$.general.cveSucursal');
	DECLARE @CveCte      VARCHAR(15)  = JSON_VALUE(@json,'$.general.cveCte');
	DECLARE @Agente      VARCHAR(45)  = JSON_VALUE(@json,'$.general.agente');
	DECLARE @Qgenera     VARCHAR(15)  = JSON_VALUE(@json,'$.general.qGenera');
    
	SET @CveSucursal='PRUEBAS'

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
        BEGIN TRAN;

        SELECT
            @BaseLogo  = ISNULL(consecutivo + 1, 1),
            @SerieLogo = serie
        FROM dbo.pvcatsucfolio WITH (UPDLOCK, HOLDLOCK)
        WHERE cve_sucursal = @CveSucursal
          AND tipo_docto   = 'L';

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
			'--#-- ' + ' CAPTURADO: PVIA '
			from @mapLogos m 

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
		
		--select top 100 * from dbo.pvpedidos where serie='PB' and numero='10572' 
		--order by folio desc

        
        INSERT INTO dbo.pvpedidos
            (cve_sucursal,serie,folio, cve_cte,tipo_cte,status, agente,tipo_mon,paquete,mc,
			fechagen, qgenera, ord_compra ,contacto,plazo, subtotal,iva,total, descto,anio,numero,id_direccion,cve_lp,cve_iva,
			dir_embarque,status_fact,dir_facturar,impreso,tipo_cambio,monto_apartado,
			surtir_parcial,ivaincluido,origen,PrendasD,EnvioDirecto,Recuperar,ultstatus,ID,fechaent,cve_entrega,fechavigencia)
        SELECT @CveSucursal,@BaseSerie,@FolioLargo,@CveCte,'N','A',@Agente,'MXP','N',JSON_VALUE(@json,'$.pedidoEnc.mc'),
            GETDATE(),@Qgenera,'','',JSON_VALUE(@json,'$.pedidoEnc.plazo'),JSON_VALUE(@json,'$.pedidoEnc.subtotal'),JSON_VALUE(@json,'$.pedidoEnc.iva'),
			JSON_VALUE(@json,'$.pedidoEnc.total'),0,YEAR(GETDATE()),@BaseFolio,JSON_VALUE(@json,'$.pedidoEnc.idDireccion'),
			JSON_VALUE(@json,'$.pedidoEnc.cveLp'),JSON_VALUE(@json,'$.pedidoEnc.cveIva'),
			'TIENDA','N','PRINCIPAL','N',1.0,JSON_VALUE(@json,'$.pedidoEnc.montoApartado'),
			'S','N','','N','N','N','A',SUBSTRING(CONVERT(varchar(36), NEWID()), 1, 8),
			JSON_VALUE(@json,'$.pedidoEnc.fechaEnt'),JSON_VALUE(@json,'$.pedidoEnc.cveEntrega'),DATEADD(DAY,30,GETDATE())
		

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
             @CveSucursal,@BaseSerie,@FolioLargo,COALESCE(num_part, RIGHT(REPLICATE('0',3) + CAST(ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS VARCHAR(3)),3)) AS partida
			 ,clave, talla, cantidad, precioU,iva,total,cveLp,0,
			 0,0,'N',0,'NO',cantTienda, cantAlmpt,0,
			 0,'N',0,0,'N',''
        FROM OPENJSON(@json, '$.pedidoPartidas')
        WITH (   
            clave        VARCHAR(15)   '$.clave',
            talla        VARCHAR(50)   '$.talla',
            cantidad     numeric       '$.cantidad',
            precioU      NUMERIC(10,2) '$.precioU',
			iva			 NUMERIC(14,4) '$.iva',
			total		 NUMERIC(18,2) '$.total',
            cveLp       VARCHAR(15)   '$.cveLp',
			cantTienda  VARCHAR(15)   '$.cantTienda',
			cantAlmpt   VARCHAR(15)   '$.cantAlmpt',
			num_part VARCHAR(3) '$.num_part'
			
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
            @CveSucursal, @BaseSerie,@FolioLargo,COALESCE(
    k.num_part,
    RIGHT(REPLICATE('0',3) +
    CAST(ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS VARCHAR(3)),3)) AS partida,
	COALESCE(m.cve_logotipo, k.logo),k.cvePosic,k.cveLp,K.cantidad,k.precioU,k.total,'',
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
			num_part VARCHAR(3) '$.num_part'
        ) k
        LEFT JOIN @mapLogos m ON m.refLogo = k.refLogo
		WHERE m.cve_logotipo IS NOT NULL
		OR k.logo IS NOT NULL
			
		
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

			select refLogo,cve_logotipo from @mapLogos


        
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRAN;
        THROW;   -- relanza el error al llamador (web)
    END CATCH;
END;
