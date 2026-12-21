-- =====================================================================================================
-- Usp_InsSolicitudLogoPv v1 (2026-12-21) · SOLICITUD DE LOGOTIPO SIN PEDIDO, desde la plataforma (PvIA)
-- PVNT_SUCURSAL_REAL=1
-- (La línea de arriba es la MISMA marca de Usp_InsPedidoPv v4.8+: el servicio que llama al procedimiento
--  la busca en sys.sql_modules para saber si ya puede escribir en sucursales reales. No quitarla.)
--
-- QUÉ HACE: da de alta UN logotipo (pvcatlogotipos, pvcatlogstatus, pvlogoautorizacion, pvlogoobserv,
--   pvcatlogohil, posiciones y contorno) con el folio 'L' de la sucursal, SIN crear pedido. No toca
--   pvpedidos ni ninguna tabla de pedido, ni el folio 'P'.
-- POR QUÉ: en el NT de escritorio la solicitud de logotipo es una transacción separada del pedido
--   (Spu_SolLogInsertaNvoLog + Spu_SolLogInsertaHilos + imagen). En la plataforma el logotipo sólo
--   nacía DENTRO de Usp_InsPedidoPv; una digitalización sola obligaba a inventar un pedido.
--
-- DERIVA DE docs/erp/Usp_InsPedidoPv.v4.9.sql. Líneas tomadas TAL CUAL:
--   · 118-121  lectura de general (sucursal recortada y en mayúsculas, cliente, agente, quién genera)
--   · 125-132  @mapLogos y variables del folio de logotipos
--   · 144-222  validaciones v4.8: (a) sucursal, (d)(e) quien captura, (f) agente
--   · 405-516  alta del logotipo con FOLIO ÚNICO v4.9 (UPDATE con candado + avance si la clave existe)
--   · 518-580  posiciones (spu_GuardaPosicionesSolicitudLogotipo_Ins)
--   · 582-617  contorno (spu_pvuPuntContornoImgLogo_Ins)
-- ÚNICAS DIFERENCIAS contra la v4.9 (todas marcadas abajo con «SOLICITUD:»):
--   1. No se exige serie de PEDIDOS (validación (b) de la v4.9): aquí no se usa el folio 'P'.
--   2. La serie de LOGOTIPOS (validación (c)) se exige siempre, no «si el pedido trae logotipos».
--   3. Se exige exactamente 1 elemento en logotipos[] y que venga general.cveCte. Que el cliente no
--      sea mostrador lo revisa la plataforma antes de llamar (el NT no lo admite en la solicitud).
--   4. Las posiciones se leen de «posiciones[]» en vez de «pedidoLogos[]» (mismas llaves: refLogo,
--      clave, cvePosic, cveLinea, cveSublinea). Opcional: sin posiciones no se llama al SP de posiciones.
--   5. Salida: UN resultset «refLogo, cve_logotipo».
--
-- ENTRADA (@json):
--   { "general":   { "cveSucursal", "cveCte", "agente", "qGenera", "idempotencia" },
--     "logotipos": [ { refLogo, descripcion, ancho, alto, tamano, cveTamano, codigoDigit, cveTipoTela,
--                      numHilos, tipoLogo, itemNmbr, tieneImagen, observacion,
--                      autorizacion:[{celular,correo}], hilos:[{cveColor,num}],
--                      contorno:[{LinIniX,LinIniY,LinFinX,LinFinY,Aro}] } ],      -- exactamente 1
--     "posiciones":[ { refLogo, clave, cvePosic, cveLinea, cveSublinea } ] }      -- opcional
--   «idempotencia» no se guarda en el ERP: la repetición la corta el servicio antes de llamar.
-- Instructivo: docs/erp/INSTALAR-Usp_InsSolicitudLogoPv.md.
-- =====================================================================================================
CREATE OR ALTER PROCEDURE [dbo].[Usp_InsSolicitudLogoPv]
    @json       NVARCHAR(MAX)
AS
BEGIN
    -- PVNT_SUCURSAL_REAL=1
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    IF @json IS NULL OR ISJSON(@json) = 0
    BEGIN
        RAISERROR('El JSON no es válido o está vacío.', 16, 1);
        RETURN;
    END;

	DECLARE @CveSucursal VARCHAR(15)  = UPPER(LTRIM(RTRIM(JSON_VALUE(@json,'$.general.cveSucursal'))));
	DECLARE @CveCte      VARCHAR(15)  = JSON_VALUE(@json,'$.general.cveCte');
	DECLARE @Agente      VARCHAR(45)  = JSON_VALUE(@json,'$.general.agente');
	DECLARE @Qgenera     VARCHAR(15)  = JSON_VALUE(@json,'$.general.qGenera');

    DECLARE @mapLogos TABLE (
        refLogo     VARCHAR(10) PRIMARY KEY,
        consec       INT,
        cve_logotipo VARCHAR(15)
    );
    DECLARE @BaseLogo  INT;
    DECLARE @SerieLogo VARCHAR(3);
    DECLARE @UltimoLogo INT;

    BEGIN TRY

        DECLARE @vMsg NVARCHAR(400);

        /* SOLICITUD: exactamente un logotipo por llamada. */
        IF (SELECT COUNT(*) FROM OPENJSON(@json, '$.logotipos')) <> 1
        BEGIN
            RAISERROR('La solicitud debe traer exactamente un logotipo (logotipos[]).', 16, 1);
        END;

        /* SOLICITUD: el cliente es obligatorio (UscSolicitudLogotipo: «Debe seleccionar un cliente para
           continuar»). Que NO sea el cliente mostrador lo revisa la plataforma antes de llamar (por RFC
           genérico); aquí no se replica para no fijar una clave de mostrador en el procedimiento. */
        IF ISNULL(LTRIM(RTRIM(@CveCte)), '') = ''
        BEGIN
            RAISERROR('La solicitud de logotipo necesita un cliente con clave.', 16, 1);
        END;

        /* (a) viene la sucursal y existe en el catálogo */
        IF ISNULL(@CveSucursal, '') = ''
        BEGIN
            RAISERROR('La solicitud no trae sucursal (general.cveSucursal).', 16, 1);
        END;
        IF NOT EXISTS (SELECT 1 FROM dbo.pvcatsucursal WHERE cve_sucursal = @CveSucursal)
        BEGIN
            SET @vMsg = CONCAT('La sucursal ', @CveSucursal, ' no existe en el catálogo de sucursales.');
            RAISERROR('%s', 16, 1, @vMsg);
        END;

        /* SOLICITUD: (b) de la v4.9 —serie de pedidos— no aplica. (c) se exige siempre. */
        IF NOT EXISTS (SELECT 1 FROM dbo.pvcatsucfolio
                       WHERE cve_sucursal = @CveSucursal AND tipo_docto = 'L'
                         AND NULLIF(LTRIM(RTRIM(serie)), '') IS NOT NULL)
        BEGIN
            SET @vMsg = CONCAT('La sucursal ', @CveSucursal, ' no tiene serie de logotipos asignada: no se puede dar de alta ni recodificar un logotipo en ella.');
            RAISERROR('%s', 16, 1, @vMsg);
        END;

        /* (d) quien captura existe y está activo */
        IF ISNULL(LTRIM(RTRIM(@Qgenera)), '') = ''
        BEGIN
            RAISERROR('La solicitud no trae quién la captura (general.qGenera).', 16, 1);
        END;
        IF NOT EXISTS (SELECT 1 FROM dbo.pvcatusuarios WHERE cve_usuario = @Qgenera AND status = 'S')
        BEGIN
            SET @vMsg = CONCAT('El usuario ', @Qgenera, ' no existe o no está activo en el NT: no puede capturar solicitudes.');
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
            RAISERROR('La solicitud no trae agente (general.agente).', 16, 1);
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
            /* SOLICITUD: «posiciones[]» en vez de «pedidoLogos[]»; mismas llaves. */
            FROM OPENJSON(@json, '$.posiciones')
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

        COMMIT TRAN;

        /* SOLICITUD: único resultset. */
        SELECT refLogo, cve_logotipo FROM @mapLogos;

    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRAN;
        THROW;   -- relanza el error al llamador (web)
    END CATCH;
END;
