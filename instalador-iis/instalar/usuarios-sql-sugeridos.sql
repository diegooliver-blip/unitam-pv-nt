/* UNITAM PV-NT · USUARIOS DE SQL SUGERIDOS PARA EL BRIDGE (V11, 14-dic-2026)
 *
 * NO lo corre el instalador: lo revisa y lo corre Sistemas, con su criterio.
 * Objetivo: que el bridge NO entre como 'sa' y que quien LEE no pueda ESCRIBIR.
 *
 *   pvnt_lectura    -> UNITAM_SQL_USER / UNITAM_SQL_PASSWORD
 *                      solo SELECT y los procedimientos de consulta.
 *   pvnt_escritura  -> UNITAM_SQL_USER_ESCRITURA / UNITAM_SQL_PASSWORD_ESCRITURA
 *                      lo de lectura + EXECUTE de los DOS procedimientos que escriben:
 *                      dbo.Usp_InsPedidoPv (pedido) y dbo.spu_GuardaCliente (alta).
 *
 * Cambia las contrasenas (largas, al azar) antes de correrlo. Si el bridge lee
 * tambien de la base de GP (UNITA: IV00108, IV00101), repite la parte de lectura ahi.
 * La lista exacta de procedimientos de consulta esta en bridge\rutas.ts (lista blanca);
 * la via simple y suficiente es EXECUTE por procedimiento, no db_owner.
 */
USE [master];
CREATE LOGIN [pvnt_lectura]   WITH PASSWORD = N'<CAMBIAR-contrasena-larga-1>', CHECK_POLICY = ON;
CREATE LOGIN [pvnt_escritura] WITH PASSWORD = N'<CAMBIAR-contrasena-larga-2>', CHECK_POLICY = ON;
GO
USE [UNITAM];
CREATE USER [pvnt_lectura]   FOR LOGIN [pvnt_lectura];
CREATE USER [pvnt_escritura] FOR LOGIN [pvnt_escritura];
ALTER ROLE [db_datareader] ADD MEMBER [pvnt_lectura];
ALTER ROLE [db_datareader] ADD MEMBER [pvnt_escritura];
/* Los dos leen definiciones (el bridge revisa que version del SP esta instalada). */
GRANT VIEW DEFINITION ON OBJECT::dbo.Usp_InsPedidoPv TO [pvnt_lectura], [pvnt_escritura];
/* Procedimientos de CONSULTA: un GRANT EXECUTE por cada uno de la lista blanca de
 * bridge\rutas.ts, a los dos usuarios. Ejemplo:
 *   GRANT EXECUTE ON OBJECT::dbo.spu_pvuClientes_Lkp TO [pvnt_lectura], [pvnt_escritura]; */
/* Los UNICOS que escriben: solo el usuario de escritura. */
GRANT EXECUTE ON OBJECT::dbo.Usp_InsPedidoPv   TO [pvnt_escritura];
GRANT EXECUTE ON OBJECT::dbo.spu_GuardaCliente TO [pvnt_escritura];
/* El alta de clientes tambien escribe en UNITA y SEGURIDAD: ahi hacen falta permisos
 * propios (ver el final). Sin ellos NINGUN cliente nuevo se da de alta (30-dic-2026). */
/* Que el de lectura NO pueda escribir aunque herede algo: */
DENY INSERT, UPDATE, DELETE, ALTER ON SCHEMA::dbo TO [pvnt_lectura];
GO
USE [UNITA];
CREATE USER [pvnt_escritura] FOR LOGIN [pvnt_escritura];
GRANT SELECT, INSERT ON OBJECT::dbo.RM00101 TO [pvnt_escritura];
GRANT INSERT ON OBJECT::dbo.RM00102 TO [pvnt_escritura];
GRANT INSERT ON OBJECT::dbo.RM00106 TO [pvnt_escritura];
GRANT EXECUTE ON OBJECT::dbo.zDP_RM00103SI TO [pvnt_escritura];
GRANT EXECUTE ON OBJECT::dbo.z_Pkv_CteHistorico_Insert TO [pvnt_escritura];
GO
USE [SEGURIDAD];
CREATE USER [pvnt_escritura] FOR LOGIN [pvnt_escritura];
GRANT SELECT, INSERT, DELETE ON OBJECT::dbo.pvClienteSAT TO [pvnt_escritura];
GO
