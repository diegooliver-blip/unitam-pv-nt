/* PARA SISTEMAS · permiso para dar de alta clientes nuevos desde la plataforma (30-dic-2026)
 *
 * SINTOMA: ningun pedido de CLIENTE NUEVO sale de la plataforma.
 * CAUSA:   dbo.spu_GuardaCliente siempre hace DELETE e INSERT en SEGURIDAD..pvClienteSAT
 *          y el usuario de la plataforma no puede abrir la base SEGURIDAD:
 *            Msg 916: The server principal "claude_sistemas" is not able to access the
 *            database "SEGURIDAD" under the current security context.
 *          El procedimiento atrapa el error y deshace el alta completa.
 * ALCANCE: una sola tabla. No cambia ningun procedimiento ni ningun dato.
 * Lo corre alguien con permisos de administrador. No hay que reiniciar nada. */
USE [SEGURIDAD];
IF USER_ID('claude_sistemas') IS NULL
  CREATE USER [claude_sistemas] FOR LOGIN [claude_sistemas];
GRANT SELECT, INSERT, DELETE ON OBJECT::dbo.pvClienteSAT TO [claude_sistemas];
GO

/* COMPROBAR: las tres columnas deben decir 1. */
USE [UNITAM];
EXECUTE AS LOGIN = 'claude_sistemas';
SELECT HAS_PERMS_BY_NAME('SEGURIDAD.dbo.pvClienteSAT', 'OBJECT', 'SELECT') AS leer,
       HAS_PERMS_BY_NAME('SEGURIDAD.dbo.pvClienteSAT', 'OBJECT', 'INSERT') AS insertar,
       HAS_PERMS_BY_NAME('SEGURIDAD.dbo.pvClienteSAT', 'OBJECT', 'DELETE') AS borrar;
REVERT;
GO

/* PARA DESHACERLO:
 *   USE [SEGURIDAD]; DROP USER [claude_sistemas]; */
