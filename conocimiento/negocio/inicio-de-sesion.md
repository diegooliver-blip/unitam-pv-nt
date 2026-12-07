# Inicio de sesión del NT — leído de la base viva y del checkout (2026-12-07)

Fuentes: `BD/Stored Procedures/spu_Login_Sel.sql` y `spu_pvCatSucursal_Usuario_Lkp.sql` del checkout
(`~/Documents/PROYECTOS/01-UNITAM/NT-VENTAS-LEGACY`, SVN r3956) y `sys.sql_modules` / `sys.columns` de `UNITAM`
el 2026-12-07 (sólo SELECT). **El formulario de login no está en el checkout** (falta el ejecutable y `MainForm`):
lo que depende de él va marcado «no consta».

| # | Regla | Fuente | Estado |
|---|---|---|---|
| 1 | El login es `spu_Login_Sel(@pLogin varchar(15))`: recibe SÓLO el usuario | `spu_Login_Sel.sql:1-4` | VERIFICADO |
| 2 | Devuelve la fila de `pvCatUsuarios` **con la contraseña**; la compara el programa de escritorio | `spu_Login_Sel.sql:65-78` | VERIFICADO |
| 3 | La contraseña es `pvCatUsuarios.password varchar(8)` en texto plano; sin hash, sin vigencia, sin bloqueo por intentos | `sys.columns`; `spgrabausuario`, `spu_Contraseña` | VERIFICADO |
| 4 | El SP **escribe**: `INSERT IngresoSistema(Usuario, Equipo, Fecha, IP)` en cada llamada, antes de saber si la contraseña fue correcta | `spu_Login_Sel.sql:91` | VERIFICADO |
| 5 | El SP no filtra ni devuelve `status` ('S' activo, 'N' baja) | `spu_Login_Sel.sql:65-78` | VERIFICADO |
| 6 | Segundo resultado: opciones efectivas `IdOpcion, Descripcion, Codigo, Permitir` = las del grupo (`pvuGruposUsuariosOpciones`) con las excepciones de `pvuUsuariosOpciones` encima | `spu_Login_Sel.sql:18-50, 81-87` | VERIFICADO |
| 7 | Un usuario tiene UN perfil: `pvuUsuariosPerfiles(cve_usuario, IdGrupoUsuarios)` → `pvuGruposUsuarios.Descripcion` (100 perfiles; el mostrador es el 4 «CEDIS») | base viva | VERIFICADO |
| 8 | Delegación: con fila vigente en `pvDelegar` el puesto devuelto sube a '01' (grupos 01/02) o '22' | definición viva (el checkout dice siempre '01') | VERIFICADO en vivo |
| 9 | La lista de SUCURSAL es `spu_pvCatSucursal_Usuario_Lkp(@pCve_Usuario)`: `pvCatSucursal` ⨝ `pvCatUsu_Suc` ⨝ `pvcatsucfolio` (`tipo_docto='P'`). No escribe | `spu_pvCatSucursal_Usuario_Lkp.sql:1-26` | VERIFICADO |
| 10 | No existe sucursal por omisión en la base (`pvCatUsu_Suc` no tiene marca de principal) | `sys.columns` | VERIFICADO |
| 11 | De 885 usuarios activos, 723 tienen exactamente una sucursal; 9 no tienen ninguna; `pvCatUsu_Suc` trae pares duplicados | conteos en vivo | VERIFICADO |
| 12 | El agente es el propio usuario con `agente='S'`; al guardar un pedido viajan aparte `@pAgente` (el elegido) y `@pCve_Usuario` (la sesión) | `EditorPedido.cs:2013-2016, 2320`; `ComboAgentesRepository.cs:70-88` | VERIFICADO |
| 13 | Los usuarios del ERP no son logins de SQL Server | `sys.database_principals` | VERIFICADO (nivel base) |
| 14 | Si la comparación distingue mayúsculas o recorta espacios; si el escritorio rechaza `status='N'`; cuándo se llena el combo de sucursal y cuál queda preseleccionada | formulario ausente del checkout | NO CONSTA |

## Qué hace la plataforma con esto (`bridge/sesion.ts`)

- No ejecuta `spu_Login_Sel` (regla 4: escribe). Lee usuario, perfil y opciones con SELECT y las sucursales con
  `spu_pvCatSucursal_Usuario_Lkp`.
- La contraseña la compara la BASE (`password = @contrasena` dentro del SELECT), con la intercalación del ERP
  (`CI_AS`: no distingue mayúsculas), igual que `spu_AutorizaDescuento_Sel`. La guardada no sale del SQL Server.
  Exige `status='S'`. (La primera versión comparaba exacta en el bridge y rechazó a un colaborador con su
  contraseña buena, 2026-12-07: 872 de 885 contraseñas están guardadas en mayúsculas.)
- Limita los intentos (el ERP no lo hace): 8 fallos por tablet o 20 por usuario en 15 minutos.
- No dice a qué sucursales entra un usuario sin su contraseña.

Pendiente con Sistemas: el proyecto del ejecutable (regla 14) y si la plataforma debe dejar rastro en `IngresoSistema`.
