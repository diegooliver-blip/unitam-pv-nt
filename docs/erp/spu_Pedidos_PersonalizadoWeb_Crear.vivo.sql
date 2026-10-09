CREATE     PROC [dbo].[spu_Pedidos_PersonalizadoWeb_Crear](
	@pXml XML,
	@pModoPruebas BIT = 0
)AS
BEGIN
	DECLARE @ConsecutivoLogo INT, @MaxConsecutivoLogo INT, @SerieLogo VARCHAR(10), @DEX_ROW_ID DECIMAL(18,0),
	@Cve_SucursalWeb CHAR(15) = 'WEBVTALINEA', @Agente_Web VARCHAR(15) = 'WEBVTALINEA2', @FechaActual datetime = GETDATE(),
	@SeriePedido CHAR(10), @ConsecutivoPedido INT, @FolioPedido VARCHAR(15), @Pedido VARCHAR(20), @pPagosXML xml, @pUsoCFDI VARCHAR(10),
	@NombreAgente VARCHAR(80), @CorreoAgente VARCHAR(80), @CelularAgente VARCHAR(15), @OrdenCompra VARCHAR(50), @NombreCliente VARCHAR(MAX),
	@PorcentajeIVA DECIMAL(5,2);

	--Tabla resultado de ejecutar el procedimiento spu_GenerarFactPed
	DECLARE @tablaFacturacion TABLE(ticket VARCHAR(15), factura VARCHAR(17), electronico VARCHAR(15), Mensaje VARCHAR(500), Error INT);

	--Usando la sucursal PRUEBAS
	IF @pModoPruebas = 1 BEGIN
		SET @Cve_SucursalWeb = 'PRUEBAS';
	END

	--Obteniendo consecutivos y series de Logotipo y Pedido
	SELECT
		@ConsecutivoLogo = ISNULL(consecutivo+1, 1),
		@SerieLogo = serie 
	FROM 
		dbo.pvcatsucfolio 
	WHERE 
		cve_sucursal = @Cve_SucursalWeb and tipo_docto = 'L';  	

	SELECT 
		@SeriePedido = rtrim(ltrim(serie))
	FROM 
		dbo.pvcatsucfolio 
	WHERE 
		cve_sucursal = @Cve_SucursalWeb and tipo_docto = 'P';

	--Tomando el consecutivo del Pedido del XML
	SELECT @ConsecutivoPedido = CAST(REPLACE(T.[Data].value('(SOPNUMBE)[1]', 'VARCHAR(MAX)'), 'WB', '') AS int)
	FROM
		@pXml.nodes('eConnect/SOPTransactionType/taSopHdrIvcInsert') as T([Data]);
	-------------------------------------------

	SET @FolioPedido = substring('000000000000000',1, 15 - len(rtrim(ltrim(str(@ConsecutivoPedido))))) + rtrim(ltrim(str(@ConsecutivoPedido)));

	Set @Pedido = rtrim(ltrim(@SeriePedido)) + rtrim(ltrim(@FolioPedido));
	
	--Leyendo el XML y generando partidas.
	SELECT
		DENSE_RANK() OVER (
				ORDER BY T.[Data].value('(ITEMNMBR)[1]', 'varchar(20)') DESC, T.[Data].value('(LNITMSEQ)[1]', 'varchar(20)')
			) AS [rank],
		CAST('' as varchar(3)) AS num_part_prenda,
		CAST('' as varchar(4)) AS num_part_texto,
		T.[Data].value('(SOPTYPE)[1]', 'int') AS SOPTYPE,
		T.[Data].value('(SOPNUMBE)[1]', 'varchar(max)') AS SOPNUMBE,
		T.[Data].value('(CUSTNMBR)[1]', 'varchar(max)') AS CUSTNMBR,
		T.[Data].value('(DOCDATE)[1]', 'datetime') AS DOCDATE,
		T.[Data].value('(LNITMSEQ)[1]', 'int') AS LNITMSEQ,
		T.[Data].value('(LOCNCODE)[1]', 'varchar(max)') AS LOCNCODE,
		T.[Data].value('(ITEMNMBR)[1]', 'varchar(max)') AS ITEMNMBR,
		T.[Data].value('(UNITPRCE)[1]', 'money') AS UNITPRCE,
		T.[Data].value('(XTNDPRCE)[1]', 'money') AS XTNDPRCE,
		T.[Data].value('(QUANTITY)[1]', 'int') AS QUANTITY,
		T.[Data].value('(ITEMDESC)[1]', 'varchar(max)') AS ITEMDESC,
		T.[Data].value('(CURNCYID)[1]', 'varchar(max)') AS CURNCYID,
		T.[Data].value('(UOFM)[1]', 'varchar(max)') AS UOFM,
		T.[Data].value('(PRCLEVEL)[1]', 'varchar(max)') as PRCLEVEL,
		T.[Data].value('(ADDRESS1)[1]', 'varchar(max)') AS ADDRESS1,
		T.[Data].value('(ADDRESS2)[1]', 'varchar(max)') AS ADDRESS2,
		T.[Data].value('(ADDRESS3)[1]', 'varchar(max)') AS ADDRESS3,
		T.[Data].value('(CITY)[1]', 'varchar(max)') AS CITY,
		T.[Data].value('(STATE)[1]', 'varchar(max)') AS STATE,
		T.[Data].value('(ZIPCODE)[1]', 'varchar(max)') AS ZIPCODE,
		T.[Data].value('(TAXAMNT)[1]', 'money') AS TAXAMNT,
		T.[Data].value('(UpdateIfExists)[1]', 'bit') AS UpdateIfExists,
		T.[Data].value('(CUSTOMIZEDPRODUCT)[1]', 'bit') AS CUSTOMIZEDPRODUCT,
		Child.Elm.value('../../NAME[1]', 'varchar(max)') AS POSICION_LADO,
		Child.Elm.value('(PRINTAREA)[1]', 'varchar(max)') AS POSICION_PRENDA,
		Child.Elm.value('(TYPE)[1]', 'varchar(max)') AS TIPO,
		Child.Elm.value('(./DATA/LOGOID)[1]', 'varchar(max)') AS LOGO_ID,
		Child.Elm.value('(./DATA/LOGOSTATUS)[1]', 'tinyint') AS LOGO_STATUS,
		Child.Elm.value('(./DATA/LOGODESCRIPTION)[1]', 'varchar(max)') AS LOGODESCRIPTION,
		Child.Elm.value('(./DATA/LOGOURL)[1]', 'varchar(max)') AS LOGOURL,
		Child.Elm.value('(./DATA/TECHNIQUE)[1]', 'varchar(max)') AS TECHNIQUE,
		Child.Elm.value('(./DATA/WIDTH)[1]', 'varchar(max)') AS WIDTH,
		Child.Elm.value('(./DATA/PRICE)[1]', 'money') AS PRICE,
		Child.Elm.value('(./DATA/FONTNAME)[1]', 'varchar(max)') AS FONTNAME,
		Child.Elm.value('(./DATA/TEXTVALUE)[1]', 'varchar(max)') AS TEXTVALUE,
		Child.Elm.value('(./DATA/FONTCOLOR)[1]', 'varchar(max)') AS FONTCOLOR,
		Child.Elm.value('(./DATA/COLORDESCRIPTION)[1]', 'varchar(max)') AS COLORDESCRIPTION,
		Child.Elm.value('(./DATA/COLORCODE)[1]', 'varchar(max)') AS COLORCODE
	INTO
		#tmpPartidas
	FROM @pXml.nodes('eConnect/SOPTransactionType/taSopLineIvcInsert_Items/taSopLineIvcInsert') as T([Data])
	OUTER APPLY T.[Data].nodes('DESIGNERDATA/VIEW/ELEMENTS/ELEMENT') AS Child(Elm);

	UPDATE T		
	SET 
		T.num_part_prenda = FORMAT(T.[rank], '000'),
		T.num_part_texto = TT.ROW_ID
	FROM #tmpPartidas AS T
	INNER JOIN (
		SELECT 
			FORMAT(ROW_NUMBER() OVER (PARTITION BY TIPO ORDER BY [rank]), '0000') AS ROW_ID,
				[rank]
		FROM #tmpPartidas
	) AS TT
    ON T.[rank]= TT.[rank];

	--Generando las claves de logotipo
	SELECT
		REPLACE(t.LOGO_ID, 'WL', '') AS ConsecutivoLogo,
		t.LOGO_ID AS ClaveLogotipo,
		t.*,
		w.obs AS tipo_logo
	INTO 
		#tmpLogotiposNuevos
	FROM 
		#tmpPartidas t
	LEFT JOIN
		dbo.pvcatPosicionesWebVtaLinea w
	ON
		t.ITEMNMBR LIKE w.cve_webvtalinea+'%'
	WHERE
		LOWER(t.TIPO) = 'image' AND
		w.[type] = 'Embroidery' AND 
		w.technique = LOWER(t.TECHNIQUE);

	--Obteniendo los textos del pedido
	SELECT 
		@Cve_SucursalWeb as cve_sucursal,
		@SeriePedido as serie,
		@FolioPedido as folio,		
		num_part_texto, 
		tmp.TEXTVALUE as nombre,
		'' as depto,
		pc.cve_color as cve_colorn,
		pl.cve_posic as cve_letran,
		'' as cve_colord,
		'' as cve_letrad,
		NULL as Disena,
		'' as texto3,
		'' as cve_colort3,
		'' as cve_letrat3,
		--Info para insertar en pvPedNomMod
		tmp.SOPNUMBE,
		tmp.QUANTITY,
		'MENUDEO' as PRCLEVEL,
		tmp.PRICE,
		tmp.ITEMNMBR,
		tmp.POSICION_PRENDA,
		SUBSTRING(tmp.ITEMNMBR, 1, 13) as clave,
		SUBSTRING(tmp.ITEMNMBR, 14, 2) as talla,
		tmp.QUANTITY as cantidad,
		'N' as paquete,
		'N' as mc,
		num_part_prenda,
		w.cve_posic as cve_posicion,
		[rank]
	INTO 
		#tmpTextos
	FROM 
		#tmpPartidas tmp
	INNER JOIN
		UNITA.dbo.IV00101 iv
	ON tmp.ITEMNMBR = iv.ITEMNMBR
	INNER JOIN
		dbo.pvcatPosicionesWebVtaLinea w
	ON
		w.Clase = iv.ITMCLSCD AND 
		LOWER(w.[type]) = 'text' AND 
		w.cve_webvtalinea = tmp.POSICION_PRENDA
	LEFT JOIN
		dbo.pvcatcolor pc
	ON
		LOWER(pc.color) = LOWER(tmp.COLORDESCRIPTION)
	LEFT JOIN
		dbo.pvcatPosicionesWebVtaLinea pl
	ON
		LOWER(pl.cve_webvtalinea) = LOWER(tmp.FONTNAME)
	WHERE
		LOWER(tmp.TIPO) = 'text';

	SELECT @MaxConsecutivoLogo = CAST(MAX(ConsecutivoLogo) AS INT) FROM #tmpLogotiposNuevos WHERE LOGO_STATUS = 1 AND ISNUMERIC(ClaveLogotipo) = 1;

	SET XACT_ABORT ON

	BEGIN TRAN

	BEGIN TRY
		--Validando si este pedido ya se insertó
		IF NOT EXISTS(SELECT 1 FROM pvpedidos WHERE cve_sucursal = @Cve_SucursalWeb AND serie = @SeriePedido AND folio = @FolioPedido) BEGIN
			--Si obtenemos un Max. consecutivo de la temporal => generar la(s) solicitud(es) de Logotipo
			IF @MaxConsecutivoLogo IS NOT NULL AND @ConsecutivoLogo < @MaxConsecutivoLogo BEGIN
				--Actualizando el consecutivo del logotipo
				UPDATE dbo.pvcatsucfolio SET consecutivo = @MaxConsecutivoLogo WHERE cve_sucursal = @Cve_SucursalWeb and tipo_docto = 'L';
				--print 'update consecutivo logo'
			END

			--Insertando las solicitudes de logotipos
			INSERT INTO dbo.pvcatlogotipos (cve_logo,descripcion,cve_cte,cve_clase,agente,ancho,alto,tipo,cve_tipo,cve_tipotela,cve_medida,cve_color,puntadas,tiempo,codigo_barras,num_hilos,qgenera,fechagen,[status],cve_sucursal, tipo_modif,tipo_logo,tamano,cobrar_digit,logo_recod,cve_tamano,codigo_digit,muestraenv,fechaenvio,fechaImagen,itemnmbr,OpcionTamano, cobrado, FechaCobrado)
			SELECT
				t.ClaveLogotipo AS cve_logo,
				'' AS descripcion,
				MAX(t.CUSTNMBR) as cve_cte,
				'' as cve_clase,
				@Agente_Web as agente,
				MAX(t.WIDTH) as ancho,
				'' as alto,
				'N' as tipo,
				'' as cve_tipo,
				'' as cve_tipotela,
				'' as cve_medida,
				'' as cve_color,
				0 as puntadas,
				0 as tiempo,
				'' as codigo_barras,
				'' as num_hilos,
				@Agente_Web as qgenera,
				@FechaActual AS fechagen,
				'S' AS [status],
				@Cve_SucursalWeb AS cve_sucursal,
				'' as tipo_modif,
				MAX(t.tipo_logo) as tipo_logo,
				CASE WHEN LOWER(MAX(p.obs)) LIKE '%chico%' THEN 'Chico' ELSE 'Grande' END as tamano,
				'' as cobrar_digit,
				'' as logo_recod,
				MAX(p.cve_linea) as cve_tamano,
				MAX(p.cve_sublinea) as codigo_digit,
				NULL as muestraenv,
				NULL AS fechaenvio,
				@FechaActual AS fechaImagen,
				NULL AS itemnmbr,
				0 AS OpcionTamano,
				'N' AS cobrado,
				@FechaActual as FechaCobrado
			FROM
				#tmpLogotiposNuevos t
			LEFT JOIN
				dbo.pvcatPosicionesWebVtaLinea p ON LOWER(p.[type]) = LOWER(t.TECHNIQUE) AND LOWER(p.technique) = LOWER(t.TECHNIQUE) AND p.cve_posic = t.WIDTH
			WHERE
				LOGO_STATUS = 1 --Solo logotipos nuevos
			GROUP BY
				ClaveLogotipo, LOGO_STATUS;

			--Tablas adicionales para solicitud de logotipo:
			INSERT INTO dbo.pvcatlogstatus (Sucursal, cve_logo, Estatus, Fecha, TEst) 
			SELECT	
				@Cve_SucursalWeb AS Sucursal,
				ClaveLogotipo, 
				'N' AS Estatus,
				GETDATE(),
				'S'
			FROM #tmpLogotiposNuevos
			WHERE
				LOGO_STATUS = 1
			GROUP BY
				ClaveLogotipo, LOGO_STATUS;
	
			INSERT INTO dbo.pvlogoautorizacion (Sucursal, cve_logo, Celular, Correo, Dex_Status)
			SELECT
				@Cve_SucursalWeb AS Sucursal,
				t.ClaveLogotipo,
				ITEM.[Data].value('(PHNUMBR1)[1]', 'VARCHAR(MAX)') AS Celular,
				ITEM.[Data].value('(COMMENT_2)[1]', 'VARCHAR(MAX)') AS Correo,
				ls.DEX_ROW_ID AS Dex_Status
			FROM
				#tmpLogotiposNuevos t
			INNER JOIN
				pvcatlogstatus ls
			ON t.ClaveLogotipo = ls.cve_logo AND ls.Sucursal = @Cve_SucursalWeb
			INNER JOIN
				@pXml.nodes('eConnect/SOPTransactionType/taSopHdrIvcInsert') as ITEM([Data])
			ON
				1 = 1
			WHERE
				ls.Sucursal = @Cve_SucursalWeb
			AND
				t.LOGO_STATUS = 1;
	
			INSERT INTO dbo.pvlogoobserv (cve_sucursal,cve_logotipo,observaciones)
			SELECT
				@Cve_SucursalWeb AS cve_sucursal,
				ClaveLogotipo,
				'--#-- ' + ' CAPTURADO: '+ CONVERT(VARCHAR,GETDATE(),20) AS Observaciones
			FROM
				#tmpLogotiposNuevos
			WHERE
				LOGO_STATUS = 1
			GROUP BY
				ClaveLogotipo, LOGO_STATUS;

			--Generando encabezado del pedido
			INSERT INTO dbo.pvpedidos (cve_sucursal, serie, folio, cve_cte, tipo_cte, status, agente, tipo_mon, paquete, mc, fechagen, qgenera, ord_compra, contacto,
					plazo, tipo_origen, subtotal, iva, total, descto, anio, numero, cotizacion, id_direccion, cve_lp, facturado, cve_iva, dir_embarque, status_fact, 
					dir_facturar, cve_entrega, [interfasado a dynamics], impreso, tipo_cambio, monto_apartado, surtir_parcial, ivaincluido, PrendasD, fechaent, ID)
			SELECT
				@Cve_SucursalWeb as cve_sucursal,
				@SeriePedido as serie,
				@FolioPedido AS  Folio,
				T.[Data].value('CUSTNMBR[1]', 'varchar(max)') AS CUSTNMBR,
				'N' as tipo_cte, 
				'B' as [status],
				@Agente_Web as agente,
				T.[Data].value('(../../taSopHdrIvcInsert/CURNCYID)[1]', 'varchar(MAX)') as tipo_mon,
				'N' as paquete,
				'N' as mc,
				@FechaActual as fechagen,
				@Agente_Web as qgenera,
				T.[Data].value('(../../taSopHdrIvcInsert/CSTPONBR)[1]', 'varchar(max)') AS ord_compra,
				'' as contacto,
				'CONTADO' as plazo,
				'' as tipo_origen, 
				T.[Data].value('(../../taSopHdrIvcInsert/SUBTOTAL)[1]', 'money') as subtotal, 
				T.[Data].value('(../../taSopHdrIvcInsert/TAXAMNT)[1]', 'money') as iva, 
				T.[Data].value('DOCAMNT[1]', 'money') as total, 
				0 as descto, 
				YEAR(GETDATE()) as anio, 
				@ConsecutivoPedido as numero, 
				NULL as cotizacion, 
				'BO' as id_direccion, 
				'MENUDEO' as cve_lp, 
				T.[Data].value('DOCAMNT[1]', 'money') as facturado, 
				CASE WHEN T.[Data].value('(../../taSopHdrIvcInsert/TAXSCHID)[1]', 'varchar(max)') LIKE '%16%' THEN '16' ELSE '8' END as cve_iva, 
				'TIENDA' as dir_embarque, 
				'O' as status_fact,
				'PRINCIPAL' as dir_facturar, 
				'01' as cve_entrega, 
				1 as [interfasado a dynamics], 
				'N' impreso, 
				1 as tipo_cambio, 
				T.[Data].value('DOCAMNT[1]', 'money') as monto_apartado, 
				'S' as surtir_parcial, 
				'N' as ivaincluido, 
				'N' as PrendasD, 
				DATEADD(D, 3, T.[Data].value('DOCDATE[1]', 'datetime')) as fechaent,
				SUBSTRING(T.[Data].value('(../../taSopHdrIvcInsert/CSTPONBR)[1]', 'varchar(max)'), LEN(T.[Data].value('(../../taSopHdrIvcInsert/CSTPONBR)[1]', 'varchar(max)')) - 7, 8) AS ID
			from @pXml.nodes('eConnect/SOPTransactionType/taCreateSopPaymentInsertRecord_Items/taCreateSopPaymentInsertRecord') as T([Data]);

			SELECT 
				@PorcentajeIVA = CASE WHEN cve_iva LIKE '%16%' THEN .16 ELSE .8 END
			FROM 
				dbo.pvpedidos
			WHERE
				cve_sucursal = @Cve_SucursalWeb AND serie = @SeriePedido AND folio = @FolioPedido;

			--Detalle del pedido (Todas las partidas excepto las de digitalización)
			INSERT INTO dbo.pvpedmod (cve_sucursal, serie, folio, num_part, clave, talla, cantidad, preciou, iva, total, cve_lp, descto, costologo, concostologo, xsurtir, 
				a_producccion, cant_tienda, cant_almpt, cant_plan, cant_aprod, ivaincluido, preciociva)
			SELECT 		
				@Cve_SucursalWeb as cve_sucursal,
				@SeriePedido as serie,
				@FolioPedido as folio,
				MAX(num_part_prenda) as num_part,
				SUBSTRING(MAX(ITEMNMBR), 1, 13) as clave,
				SUBSTRING(MAX(ITEMNMBR), 14, 2) as talla,
				MAX(QUANTITY) as cantidad,
				MAX(UNITPRCE) as preciou,
				CAST((MAX(QUANTITY) * MAX(UNITPRCE)) * @PorcentajeIVA AS money) as iva,
				MAX(XTNDPRCE) as total,
				ISNULL(MAX(PRCLEVEL), 'MENUDEO') as cve_lp,
				0 as descuento,
				0 as costologo,
				'N' as concostologo,
				MAX(QUANTITY) AS xsurtir,
				'NO' as a_produccion,
				0 as cant_tienda,
				MAX(QUANTITY) as cant_almpt,
				0 as cant_plan,
				0 as cant_aprod,
				'N' as iva_incluido,
				0 as precioiva
			FROM 
				#tmpPartidas
			GROUP BY
				[rank]
			HAVING
				MAX(ITEMNMBR) <> 'DIGITALIZACION';
	
			--Agrupando la digitalización en 1 sola partida
			INSERT INTO dbo.pvpedmod (cve_sucursal, serie, folio, num_part, clave, talla, cantidad, preciou, iva, total, cve_lp, descto, costologo, concostologo, xsurtir, 
				a_producccion, cant_tienda, cant_almpt, cant_plan, cant_aprod, ivaincluido, preciociva)
			SELECT 		
				@Cve_SucursalWeb as cve_sucursal,
				@SeriePedido as serie,
				@FolioPedido as folio,
				MIN(num_part_prenda) as num_part,
				SUBSTRING(ITEMNMBR, 1, 13) as clave,
				SUBSTRING(ITEMNMBR, 14, 2) as talla,
				SUM(QUANTITY) as cantidad,
				MAX(UNITPRCE) as preciou,
				MAX(TAXAMNT) * SUM(QUANTITY) as iva,
				MAX(XTNDPRCE) * SUM(QUANTITY) as total,
				ISNULL(MAX(PRCLEVEL), 'MENUDEO') as cve_lp,
				0 as descuento,
				0 as costologo,
				'N' as concostologo,
				SUM(QUANTITY) AS xsurtir,
				'NO' as a_produccion,
				0 as cant_tienda,
				SUM(QUANTITY) as cant_almpt,
				0 as cant_plan,
				0 as cant_aprod,
				'N' as iva_incluido,
				0 as precioiva
			FROM 
				#tmpPartidas
			GROUP BY
				ITEMNMBR
			HAVING
				ITEMNMBR = 'DIGITALIZACION';

			--Insertando los logotipos
			INSERT INTO dbo.pvPedKitLog (cve_sucursal, serie, folio, num_part, clave, cve_gpo_gp, cantidad, cve_lp, preciou, preciociva, iva,			
				ivaincluido, total, logo, cve_logotipo, cve_posic, cve_linea, cve_sublinea, ruta, bordado, cve_color, cve_letra, cant_facturado, Estilo)
			SELECT
				@Cve_SucursalWeb as cve_sucursal,
				@SeriePedido as serie, 
				@FolioPedido as folio,
				num_part_prenda,			
				substring(t.ITEMNMBR, 1, 13) as clave,	
				iv.ITMCLSCD as cve_gpo_gp, 
				QUANTITY as cantidad,		
				'MENUDEO' as cve_lp,
				PRICE as preciou,
				0 as precioiva,
				0 as iva,
				0 as ivaincluido,
				QUANTITY * PRICE as total,
				t.LOGO_ID as logos,
				w2.cve_linea as cve_logotipo,
				w.cve_posic as cve_posic,
				w.cve_linea as cve_linea,
				w.cve_sublinea as cve_sublinea,
				null as ruta,
				null as bordado,
				null as cve_color,
				null as cve_letra,
				null as cant_facturado,
				null as Estilo
			FROM
				#tmpPartidas t
			INNER JOIN
				UNITA.dbo.IV00101 iv
			ON t.ITEMNMBR = iv.ITEMNMBR
			INNER JOIN
				dbo.pvcatPosicionesWebVtaLinea w
			ON
				w.Clase = iv.ITMCLSCD AND 
				LOWER(w.[type]) = 'image' AND 
				w.cve_webvtalinea = t.POSICION_PRENDA AND LOWER(w.technique) = LOWER(t.TECHNIQUE)
			LEFT JOIN
				dbo.pvcatPosicionesWebVtaLinea w2 
			ON
				LOWER(w2.[type]) = LOWER(t.TECHNIQUE) AND LOWER(w2.technique) = LOWER(t.TECHNIQUE) AND w2.cve_posic = t.WIDTH
			WHERE
				LOWER(t.TIPO) = 'image';

			--Insertando la información de textos
			INSERT INTO dbo.pvpednombre(cve_sucursal, serie, folio, num_part, nombre, depto, cve_colorn, cve_letran, cve_colord, 
				cve_letrad, Disena, texto3, cve_colort3, cve_letrat3)
			SELECT
				@Cve_SucursalWeb,
				@SeriePedido,
				@FolioPedido,
				num_part_texto,
				nombre,
				depto,
				cve_colorn,		
				cve_letran,
				cve_colord,
				cve_letrad,
				Disena,
				texto3,
				cve_colort3,
				cve_letrat3
			FROM
				#tmpTextos;

			INSERT INTO dbo.pvpednommod(cve_sucursal, serie, folio, num_part, talla, cantidad, paquete, mc, kit, clave, cve_posic)
			SELECT
				@Cve_SucursalWeb,
				@SeriePedido,
				@FolioPedido,
				num_part_texto, 
				talla, 
				cantidad, 
				paquete, 
				mc, 
				num_part_prenda,
				clave, 
				cve_posicion
			FROM
				#tmpTextos;

			IF EXISTS(SELECT 1 FROM #tmpPartidas WHERE LOWER(TIPO) = 'text') BEGIN
				INSERT INTO dbo.pvPedKitLog (cve_sucursal, serie, folio, num_part, clave, cve_gpo_gp, cantidad, cve_lp, preciou, preciociva, iva,			
					ivaincluido, total, logo, cve_logotipo, cve_posic, cve_linea, cve_sublinea, ruta, bordado, cve_color, cve_letra, cant_facturado, Estilo)
				SELECT
					@Cve_SucursalWeb as cve_sucursal,
					@SeriePedido as serie, 
					@FolioPedido as folio,
					num_part_prenda,			
					substring(t.ITEMNMBR, 1, 13) as clave,	
					iv.ITMCLSCD as cve_gpo_gp, --revisar con martha
					QUANTITY as cantidad,		
					'MENUDEO' as cve_lp,
					PRICE as preciou,
					0 as precioiva,
					0 as iva,
					0 as ivaincluido,
					QUANTITY * PRICE as total,
					'LG006A' as logos,
					'LG006A' as cve_logotipo,
					w.cve_posic as cve_posic,
					w.cve_linea as cve_linea,
					w.cve_sublinea as cve_sublinea,
					'1' as ruta,
					null as bordado,
					null as cve_color,
					null as cve_letra,
					null as cant_facturado,
					null as Estilo
				FROM
					#tmpTextos t
				INNER JOIN
					UNITA.dbo.IV00101 iv
				ON t.ITEMNMBR = iv.ITEMNMBR
				INNER JOIN
					dbo.pvcatPosicionesWebVtaLinea w
				ON
					w.Clase = iv.ITMCLSCD AND 
					LOWER(w.[type]) = 'text' AND 
					w.cve_webvtalinea = t.POSICION_PRENDA
				END

			--Insertando observaciones del pedido
			INSERT INTO dbo.pvpedobserv (cve_sucursal, serie, folio, observaciones, dir_entrega, codigo_postal, DDireccion1, DDireccion2, DNumExterior, DNumInterior,
				DCiudad, DColonia, DEstado, Telefono, Celular, AtencionA, Id_Paqueteria, Sucursal)
			SELECT
				@Cve_SucursalWeb AS cve_sucursal,
				@SeriePedido AS serie,
				@FolioPedido AS folio,
				T.[Data].value('(CUSTNAME)[1]', 'VARCHAR(MAX)') AS observaciones,
				CASE WHEN ISNULL(T.[Data].value('(ShipToName)[1]', 'int'), 0) <> 0 THEN
					CONCAT(p.calleycol, ' ', p.ciudadyedo, ' CP: ', p.PaqCodigoPostal) --DireccionSucursal
				ELSE 
					CONCAT(
						'Pedido Web: ',
						T.[Data].value('(CSTPONBR)[1]', 'VARCHAR(MAX)'),  char(13),
						'Calle: ',
						T.[Data].value('(ADDRESS1)[1]', 'VARCHAR(MAX)'), char(13), 
						T.[Data].value('(ADDRESS2)[1]', 'VARCHAR(MAX)'), char(13),
						'Col.: ',
						T.[Data].value('(ADDRESS3)[1]', 'VARCHAR(MAX)'), char(13),
						'C.P. ',
						T.[Data].value('(ZIPCODE)[1]', 'VARCHAR(MAX)'), char(13),
						'Ciudad: ',
						T.[Data].value('(CITY)[1]', 'VARCHAR(MAX)'), char(13),
						'Estado: ',
						T.[Data].value('(STATE)[1]', 'VARCHAR(MAX)'), char(13),				
						'País: ',
						T.[Data].value('(COUNTRY)[1]', 'VARCHAR(MAX)'), char(13),
						'Teléfono: ',
						T.[Data].value('(PHNUMBR1)[1]', 'VARCHAR(MAX)')
					) 
				END AS dir_entrega,
				T.[Data].value('(ZIPCODE)[1]', 'VARCHAR(MAX)') AS codigo_postal,
				T.[Data].value('(ADDRESS1)[1]', 'VARCHAR(MAX)') AS DDireccion1,
				T.[Data].value('(ADDRESS2)[1]', 'VARCHAR(MAX)') AS DDireccion2,
				p.cve_sucursal AS DNumExterior,
				NULL AS DNumInterior,
				T.[Data].value('(CITY)[1]', 'VARCHAR(MAX)') AS DCiudad,
				T.[Data].value('(ADDRESS3)[1]', 'VARCHAR(MAX)') AS DColonia,
				UPPER(T.[Data].value('(STATE)[1]', 'VARCHAR(MAX)')) AS DEstado,
				T.[Data].value('(PHNUMBR1)[1]', 'VARCHAR(MAX)') AS Telefono,
				NULL AS Celular,
				T.[Data].value('(CUSTNAME)[1]', 'VARCHAR(MAX)') AS AtencionA,
				CASE WHEN ISNULL(T.[Data].value('(ShipToName)[1]', 'int'), 0) <> 0 THEN 3 ELSE NULL END AS Id_Paqueteria,
				CASE WHEN ISNULL(T.[Data].value('(ShipToName)[1]', 'int'), 0) <> 0 THEN p.cve_sucursal ELSE NULL END AS Sucursal
			FROM @pXml.nodes('eConnect/SOPTransactionType/taSopHdrIvcInsert') as T([Data])
			LEFT JOIN 
				dbo.pvcatsucursal p
			ON
				p.ID_VtaLinea = T.[Data].value('(ShipToName)[1]', 'int');

			--Generando Información adicional del pedido
			INSERT INTO dbo.pvpeddigit(cve_sucursal, serie, folio, logo)
			SELECT
				@Cve_SucursalWeb AS cve_sucursal,
				@SeriePedido AS serie,
				@FolioPedido AS Folio,
				LOGO_ID as logo
			FROM 
				#tmpLogotiposNuevos
			WHERE
				LOGO_STATUS = 1
			GROUP BY
				LOGO_ID, LOGO_STATUS;

			--Insertando la información del cliente
			IF @pModoPruebas = 0 BEGIN --Si el modo de pruebas está desactivado, generamos la info para facturación.
				INSERT INTO UNITA.dbo.ADDV_DATOSFISCALESWEB([SOPTYPE], [SOPNUMBE], [CUSTNAME], [RFC], [REGFISCAL], [ZIPCODE], [USOCFDI], [EMAIL], [USRDAT01], [USRDAT02], 
					[CMMTTEXT], [USRTAB09], [USRTAB03], [USERDEF2], [USRDEF03], [USRDEF04], [USRDEF05], [COMMENT_3], [COMMENT_4])
				SELECT
					T.[Data].value('(SOPTYPE)[1]', 'VARCHAR(MAX)') AS SOPTYPE,
					T.[Data].value('(SOPNUMBE)[1]', 'VARCHAR(MAX)') AS SOPNUMBE,
					T.[Data].value('(CUSTNAME)[1]', 'VARCHAR(MAX)') AS CUSTNAME,
					T.[Data].value('(TXRGNNUM)[1]', 'VARCHAR(MAX)') AS RFC,
					T.[Data].value('(USRDEFND2)[1]', 'VARCHAR(MAX)') AS REGFISCAL,
					T.[Data].value('(USRDEFND1)[1]', 'VARCHAR(MAX)') AS ZIPCODE,
					T.[Data].value('(COMMENT_1)[1]', 'VARCHAR(MAX)') AS USOCFDI,
					T.[Data].value('(COMMENT_2)[1]', 'VARCHAR(MAX)') AS EMAIL,
					'1900-01-01 00:00:00.000' AS USRDAT01,
					'1900-01-01 00:00:00.000' AS USRDAT02,
					'' AS CMMTTEXT,
					'' AS [USRTAB09],
					'' AS [USRTAB03],
					'' AS [USERDEF2],
					'' AS [USRDEF03],
					'' AS [USRDEF04],
					'' AS [USRDEF05],
					'' AS [COMMENT_3],
					'' AS [COMMENT_4]
				FROM @pXml.nodes('eConnect/SOPTransactionType/taSopHdrIvcInsert') as T([Data]);		

				SET @pPagosXML = (
				SELECT 
					CASE 
						WHEN T.[Data].value('(DOCNUMBR)[1]', 'varchar(max)') LIKE 'TRP%' THEN 'DB'
						WHEN T.[Data].value('(DOCNUMBR)[1]', 'varchar(max)') LIKE 'TCP%' THEN 'TA'
						WHEN T.[Data].value('(DOCNUMBR)[1]', 'varchar(max)') LIKE 'TDP%' THEN 'TD'
						WHEN T.[Data].value('(DOCNUMBR)[1]', 'varchar(max)') LIKE 'EFP%' THEN 'EF'
					END AS [@FormaPago],
					T.[Data].value('(DOCAMNT)[1]', 'money') AS [@Importe],
					'' AS [@Referencia]
				FROM @pXml.nodes('eConnect/SOPTransactionType/taCreateSopPaymentInsertRecord_Items/taCreateSopPaymentInsertRecord') as T([Data])
				FOR XML PATH ('Pago'), ROOT('Pagos')
				);

				SELECT @pUsoCFDI = 
					CASE 
						WHEN LTRIM(RTRIM(LOWER(T.[Data].value('(COMMENT_1)[1]', 'varchar(max)')))) = 'gastos en general' THEN 'S01'
						ELSE T.[Data].value('(COMMENT_1)[1]', 'varchar(max)') 
					END
				FROM @pXml.nodes('eConnect/SOPTransactionType/taSopHdrIvcInsert') as T([Data]);

				--Generando la factura del pedido
				--INSERT INTO @tablaFacturacion --values ('', '', '', '', 0)
				--EXEC dbo.spu_GenerarFactPed @Sucursal = @Cve_SucursalWeb, @Pedido = @Pedido, @Pagos = @pPagosXML, @UsoCFDI = @pUsoCFDI, @MetodoPago = 'PUE', @Complementos = '', @Observaciones = '';
			END
	
			--Actualizando el consecutivo del pedido
			UPDATE dbo.pvcatsucfolio SET consecutivo = @ConsecutivoPedido WHERE cve_sucursal = @Cve_SucursalWeb and tipo_docto = 'P';
		
			--Información del Agente para enviar notificación del Pedido
			SELECT
				@NombreAgente = nombre,
				@CorreoAgente = correo,
				@CelularAgente = celular
			FROM
				dbo.pvcatusuarios
			WHERE
				cve_usuario = @Agente_Web;

			--Información del Pedido
			SELECT @OrdenCompra = ord_compra
			FROM dbo.pvpedidos
			WHERE 
				cve_sucursal = @Cve_SucursalWeb AND
				serie = @SeriePedido AND
				folio = @FolioPedido;

			SELECT @NombreCliente = T.[Data].value('(CUSTNAME)[1]', 'VARCHAR(MAX)')
			FROM
				@pXml.nodes('eConnect/SOPTransactionType/taSopHdrIvcInsert') as T([Data]);

			SELECT
				 @FolioPedido AS FolioPedido,
				 @SeriePedido AS SeriePedido,
				 @Pedido AS Pedido,
				 @NombreAgente AS NombreAgente,
				 @CorreoAgente AS CorreoAgente,
				 @CelularAgente AS CelularAgente,
				 @OrdenCompra AS OrdenMagento,
				 CONCAT(LTRIM(RTRIM(@SeriePedido)), @ConsecutivoPedido) AS PedidoUnitam,
				 @NombreCliente AS NombreCliente,
				 @pUsoCFDI AS UsoCFDI,
				 @pPagosXML AS PagosXML;

			--Tabla final con los nuevos logotipos solicitados. La clave será utilizada por la aplicación para la subida de los archivos.		
			SELECT 
				ClaveLogotipo, MAX(LOGOURL) AS LOGOURL, MAX(LOGODESCRIPTION) AS LOGODESCRIPTION, LOGO_ID
			FROM
				#tmpLogotiposNuevos
			WHERE
				LOGO_STATUS = 1
			GROUP BY
				ClaveLogotipo, LOGO_ID;
		END--Fin validación de pedido registrado	
		ELSE BEGIN
			SELECT
				200 AS Error,
				CONCAT('El Pedido', @SeriePedido, @ConsecutivoPedido,' ya está asignado a la orden de compra de Magento No.', ord_compra) AS Mensaje,
				ord_compra AS OrdenMagento
			FROM dbo.pvpedidos 
			WHERE 
				cve_sucursal = @Cve_SucursalWeb 
				AND serie = @SeriePedido 
				AND folio = @FolioPedido;
		END

		COMMIT TRANSACTION
	END TRY
	BEGIN CATCH

		SELECT
			ERROR_NUMBER() AS Error,
			CONCAT(ERROR_MESSAGE(), '. Linea: ', ERROR_LINE(), '. Error en:', ERROR_PROCEDURE()) AS Mensaje,
			NULL AS OrdenMagento;
		
		ROLLBACK TRANSACTION
	END CATCH;	

END--FIN SP
