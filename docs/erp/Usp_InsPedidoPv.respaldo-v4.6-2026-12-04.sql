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
			surtir_parcial,ivaincluido,origen,PrendasD,EnvioDirecto,Recuperar,ultstatus,ID,fechaent,cve_entrega,fechavigencia,Id_Origen)
        SELECT @CveSucursal,@BaseSerie,@FolioLargo,@CveCte,'N','A',@Agente,'MXP',CASE WHEN UPPER(LTRIM(RTRIM(JSON_VALUE(@json,'$.pedidoEnc.superFast')))) = 'S' THEN 'S' ELSE 'N' END,JSON_VALUE(@json,'$.pedidoEnc.mc'),
            GETDATE(),@Qgenera,'','',JSON_VALUE(@json,'$.pedidoEnc.plazo'),JSON_VALUE(@json,'$.pedidoEnc.subtotal'),JSON_VALUE(@json,'$.pedidoEnc.iva'),
			JSON_VALUE(@json,'$.pedidoEnc.total'),0,YEAR(GETDATE()),@BaseFolio,JSON_VALUE(@json,'$.pedidoEnc.idDireccion'),
			JSON_VALUE(@json,'$.pedidoEnc.cveLp'),JSON_VALUE(@json,'$.pedidoEnc.cveIva'),
			'TIENDA','N','PRINCIPAL','N',1.0,JSON_VALUE(@json,'$.pedidoEnc.montoApartado'),
			'S','N','','N','N','N','A',SUBSTRING(CONVERT(varchar(36), NEWID()), 1, 8),
			JSON_VALUE(@json,'$.pedidoEnc.fechaEnt'),JSON_VALUE(@json,'$.pedidoEnc.cveEntrega'),DATEADD(DAY,30,GETDATE()),
			ISNULL(TRY_CONVERT(tinyint, JSON_VALUE(@json,'$.pedidoEnc.idOrigen')), 6)
		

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
            ISNULL(o.fletesCalculados, 0), ISNULL(o.pesoCalculado, 0)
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
