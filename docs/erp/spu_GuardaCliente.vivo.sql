CREATE Procedure spu_GuardaCliente(   
	@idcliente	VarChar(15),
	@nombre		VarChar(500),
	@sucursal	VarChar(15),
	@nomcorto	VarChar(15),
	@contacto	VarChar(61),
	@iva		VarChar(15),
	@calle		VarChar(61),
	@colonia	VarChar(61),
	@municipio	VarChar(61),
	@pais		VarChar(61),
	@ciudad		VarChar(35),
	@estado		VarChar(29),
	@cp			VarChar(11),
	@tel1		VarChar(21),
	@tel2		VarChar(21),
	@fax		VarChar(21),
	@agente		VarChar(15),
	@ctavta		Int,
	@ctactovta	Int,
	@rfc		VarChar(25),
	@susuario	VarChar(15),
	@usocfdi	VarChar(200),
	@correo		VarChar(81),
	@correo2	VarChar(81),
	@observac	VarChar(3000),
	@listaPrecio VarChar(20),
	@observaciones Varchar(max) = '',
	@Categoria	Int,
	@Regimen	Int,
	@Constancia	XML
)
As
Begin
--(renglon de ejemplo quitado: traia datos de un cliente real)
	SET NOCOUNT ON

	Declare @error		int,
			@Mensaje	VarChar(100),
			@nombre2	Varchar(65),
			@catnueva	VarChar(21)

	SET @idcliente = UPPER(@idcliente)
	SET @nombre = UPPER(@nombre)
	SET @rfc = UPPER(@rfc)

	Set @nombre2 = substring(@nombre, 1, 65)

	Set @agente = ISNULL(@agente, 'DISTPEDIDOS')

	IF ISNULL(@iva, '') = ''
		Select @iva = TaxSchid, @ctavta = Cuenta_Ventas, @ctactovta = Cuenta_CostoVentas from pvcatsucursal where cve_sucursal = @sucursal

	IF ISNULL(@contacto, '') = ''
		Set @contacto = ''

	IF ISNULL(@tel2, '') = ''
		Set @tel2 = ''

	IF ISNULL(@nomcorto, '') = ''
		Set @nomcorto = ''


	
	if (@categoria = 8 and @fax <> '')
	begin
		if (select count(clave) from pvCategoriaCli Where Descripcion = @fax) = 0
		begin
			Insert Into pvCategoriaCli (clave, Descripcion)
			Select MAX(Clave) + 1, @fax From pvCategoriaCli
		end

		Select @categoria = clave from pvCategoriaCli Where Descripcion = @fax
	end
	Set @Fax = ''

	Set @error = 0

	Create Table #cons (const varbinary(MAX))
	
	if (@Constancia is not null)
		Insert into #cons
		Select T.Item.value('@Constancia','VARBINARY(MAX)')
		FROM	@Constancia.nodes('Cons/constancias') as T(Item)

	BEGIN TRANSACTION

	if (Select count(id_cte) From pvcatclientes Where id_cte = @idcliente) = 0
	begin		

		if(Select count(custnmbr) From UNITA..RM00101 where TXRGNNUM = @rfc and HOLD = 1 and @rfc <> 'XAXX010101000') > 0
		begin
			set @error = 99 
			set @Mensaje = 'El cliente que desea dar de alta, está SUSPENDIDO en otra sucursal' 
		End	

		begin try
			Insert Into unitam..pvCatClientes (id_cte, nombre, nombre_corto, rfc, activo, bloqueado, qgenera, fecgen, pagina,ListaPrecio,observaciones, regimen) 
			values (@idcliente, @nombre, @nomcorto, @rfc, 'S', 'N', @susuario, GETDATE(), @usocfdi,@listaPrecio,@observaciones, @regimen)
		end try      
		begin catch         
			set @error = 1 
			set @Mensaje = ERROR_MESSAGE()       
		end catch

		begin try
			insert unita..rm00101 
			(custnmbr,custname,custclas,stmtname,shrtname,cntcprsn,adrscode,shipmthd, taxschid,address1,address2,address3,country,
				city,[state],zip,phone1,phone2,phone3,fax,prbtadcd,prstadcd,staddrcd,slprsnid,pymtrmid,crlmttyp, curncyid,rateTpid,
				prclevel, balnctyp,stmtcycl,salsterr, rmaracc, rmslsacc, rmivacc, rmcosacc, rmtakacc,rmwracc,RMOvrpymtwrtoffacctidx, inactive, 
				hold,kpdsthst,Kpcalhst,kperhist,kptrxhst,creatddt,revalue_customer,post_results_to,TXRGNNUM,Send_Email_Statements, userdef1, userdef2)
			Values(@idcliente, @nombre2, @sucursal, @nomcorto, @nomcorto, @contacto, 'PRINCIPAL' , '', @iva, @calle, @colonia, @municipio, @pais, 
			@ciudad, @estado, @cp, @tel1, @tel2, '', @fax, 'PRINCIPAL', 'PRINCIPAL', 'PRINCIPAL', @agente, 'CONTADO', 0, 'MXP', 'DOF',
			'MENUDEO', 0, 5, @Sucursal, 81, @ctavta, 0, @ctactovta, 0, 2399, 2399, 0, 
			0, 1, 1, 1, 1, convert(date, GETDATE()), 1, 0, @rfc, 1, @susuario, ltrim(rtrim(str(@categoria))))
		end try      
		begin catch         
			set @error = 2  
			set @Mensaje = ERROR_MESSAGE()       
		end catch

		if @error = 0
		begin
			BEGIN DECLARE @num int EXEC UNITA.dbo.zDP_RM00103SI 0.00000, 0, @idcliente, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, '1900.01.01', '1900.01.01',
			'1900.01.01', 0.00000, '1900.01.01', '1900.01.01', 0.00000, 0.00000, 0.00000, 0, 0, 0, 0, 0, 0, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0, 0.00000, 0.00000, 0.00000, 
			0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 
			0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0, 0, 0, 0, 0, 0, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, '1900.01.01', 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 
			0.00000, @num OUT END 
		end

		if isnull(@correo, '') <> ''
		begin
			begin try
				insert unita..rm00106 (custnmbr,Email_Type,Email_Recipient) Values(@idcliente, 1, @correo)
			end try      
			begin catch         
				set @error = 3 
				set @Mensaje = ERROR_MESSAGE()        
			end catch
		end

		if isnull(@correo2, '') <> ''
		begin
			begin try
				insert unita..rm00106 (custnmbr,Email_Type,Email_Recipient) Values(@idcliente, 2, @correo2)
			end try      
			begin catch         
				set @error = 4 
				set @Mensaje = ERROR_MESSAGE()   
			end catch
		end

		begin try
			exec unita..z_Pkv_CteHistorico_Insert @idcliente, @nombre2, @nomcorto, @rfc, 0, @correo, @correo2, @agente, 0, 0, 'I', @susuario
		end try      
		begin catch         
			set @error = 5  
			set @Mensaje = ERROR_MESSAGE()       
		end catch

		if isnull(@observac, '') <> ''
		begin
			begin try
				insert into unitam..pvcteobserv (id_cte,fecha,observaciones) values (@idcliente, getdate(), @observac)
			end try      
			begin catch         
				set @error = 6
				set @Mensaje = ERROR_MESSAGE()         
			end catch
		end

		begin try
			Insert unita..rm00102 (custnmbr,adrscode,slprsnid,upszone,shipmthd,taxschid,cntcprsn,address1,address2,address3,country,
				city,[state],zip,phone1,phone2,fax,creatddt,salsterr) Values(
			@idcliente,'PRINCIPAL', @agente, ' ', ' ' , @iva, @contacto,
			@calle, @colonia, @municipio, @pais, @ciudad, @estado, @cp, @tel1, @tel2, @fax,
            convert(date, GETDATE()), @sucursal)		
		end try      
		begin catch         
			set @error = 7  
			set @Mensaje = ERROR_MESSAGE()       
		end catch

		begin try
			Delete From SEGURIDAD..pvClienteSAT Where Cliente = @idcliente		
		end try      
		begin catch         
			set @error = 8 
			set @Mensaje = ERROR_MESSAGE()       
		end catch

		begin try
			insert Into SEGURIDAD..pvClienteSAT
			Select @idcliente, const from #cons	
		end try      
		begin catch         
			set @error = 9 
			set @Mensaje = ERROR_MESSAGE()       
		end catch

	end
	Else
	begin
		begin try
			Update unitam..pvCatClientes Set nombre = @nombre, nombre_corto = @nomcorto, qmodifica = @susuario, fecmodif = getdate(), pagina = @UsoCFDI, 
				ListaPrecio = @listaPrecio, observaciones = @observaciones, regimen = @regimen
			where id_cte = @idcliente
		end try      
		begin catch         
			set @error = 1
			set @Mensaje = ERROR_MESSAGE() 
		end catch
			
		begin try
			update unita..rm00101 set custname = @nombre2, stmtname = @nomcorto, shrtname = @nomcorto, cntcprsn = @contacto, modifdt = convert(date,GETDATE()), address1 = @calle, 
			address2 = @colonia, address3 = @municipio, country = @pais, city = @ciudad, [state] = @estado, zip = @cp, phone1= @tel1, phone2 = @tel2, FAX = @fax, 
			userdef2 = ltrim(rtrim(str(@categoria))), slprsnid = @agente, PRCLEVEL = @listaPrecio
			where custnmbr = @idcliente
		end try      
		begin catch         
			set @error = 2
			set @Mensaje = ERROR_MESSAGE() 
		end catch

		delete from unita..rm00106 where custnmbr = @idcliente

		if isnull(@correo, '') <> ''
		begin
			begin try
				insert unita..rm00106 (custnmbr,Email_Type,Email_Recipient) Values(@idcliente, 1, @correo)
			end try      
			begin catch         
				set @error = 3 
				set @Mensaje = ERROR_MESSAGE()        
			end catch
		end

		if isnull(@correo2, '') <> ''
		begin
			begin try
				insert unita..rm00106 (custnmbr,Email_Type,Email_Recipient) Values(@idcliente, 2, @correo2)
			end try      
			begin catch         
				set @error = 4  
				set @Mensaje = ERROR_MESSAGE()       
			end catch
		end

		begin try
			exec unita..z_Pkv_CteHistorico_Insert @idcliente, @nombre2, @nomcorto, @rfc, 0, @correo, @correo2, @agente, 0, 0, 'M', @susuario
		end try      
		begin catch         
			set @error = 5    
			set @Mensaje = ERROR_MESSAGE()     
		end catch

		if isnull(@observac, '') <> ''
		begin
			begin try
				DELETE from unitam..pvcteobserv where id_cte = @idcliente
			end try
			begin catch         
				set @error = 6
				set @Mensaje = ERROR_MESSAGE()        
			end catch
			begin try
				insert into unitam..pvcteobserv (id_cte,fecha,observaciones) values (@idcliente, getdate(), @observac)
			end try      
			begin catch         
				set @error = 6
				set @Mensaje = ERROR_MESSAGE()        
			end catch
		end

		begin try
			update unita..rm00102 set cntcprsn = @contacto, modifdt = CONVERT(DATE, GETDATE()), address1 = @calle, 
			address2 = @colonia, address3 = @municipio, country = @pais, city = @ciudad, [state] = @estado, zip = @cp, slprsnid= @agente, taxschid= @iva,
			phone1= @tel1, phone2 = @tel2, FAX = @fax, SALSTERR = @sucursal 
			where custnmbr = @idcliente and adrscode= 'PRINCIPAL'
		end try      
		begin catch         
			set @error = 7
			set @Mensaje = ERROR_MESSAGE() 
		end catch

		begin try
			Delete From SEGURIDAD..pvClienteSAT Where Cliente = @idcliente		
		end try      
		begin catch         
			set @error = 8 
			set @Mensaje = ERROR_MESSAGE()       
		end catch

		begin try
			insert Into SEGURIDAD..pvClienteSAT
			Select @IdCliente, const from #cons	
		end try      
		begin catch         
			set @error = 9 
			set @Mensaje = ERROR_MESSAGE()       
		end catch
	End

	if @error=0 
	begin
		if @@TRANCOUNT>0      
			COMMIT TRANSACTION      
	end        
	else           
		if @@TRANCOUNT>0      
			ROLLBACK TRANSACTION  

	Select @error as '@error', @Mensaje AS 'Mensaje'
			
	SET NOCOUNT OFF    
			
End

