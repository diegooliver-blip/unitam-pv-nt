import { timingSafeEqual } from "node:crypto";
import type { Fila } from "./adaptadores";
import type { ConsultaSql, Consultor, FilaSql } from "./consultar-catalogo";

/* EL INICIO DE SESIÓN (2026-12-07 · orden de Diego: «por primera vez,
 * identificar a la persona con la que está trabajando»).
 *
 * CÓMO LO HACE EL NT (leído de la base viva y del checkout, 2026-12-07):
 *  · `spu_Login_Sel(@pLogin)` recibe SÓLO el usuario y devuelve la fila de
 *    `pvCatUsuarios` con la contraseña; la comparación la hace el programa de
 *    escritorio (`BD/Stored Procedures/spu_Login_Sel.sql:65-78`). No hay hash,
 *    ni bloqueo por intentos, ni vigencia.
 *  · Ese SP además ESCRIBE: inserta en `IngresoSistema` en cada llamada, antes
 *    de saber si la contraseña fue correcta (`spu_Login_Sel.sql:91`).
 *  · La lista de SUCURSAL la da `spu_pvCatSucursal_Usuario_Lkp(@pCve_Usuario)`
 *    (`pvCatSucursal` ⨝ `pvCatUsu_Suc` ⨝ `pvcatsucfolio` tipo 'P'). No hay
 *    sucursal por omisión en la base.
 *  · El perfil es UNO por usuario (`pvuUsuariosPerfiles.IdGrupoUsuarios`) y sus
 *    opciones son las del grupo más las excepciones de `pvuUsuariosOpciones`.
 *
 * LO QUE HACE EL BRIDGE:
 *  · NO ejecuta `spu_Login_Sel`: la plataforma sólo LEE el ERP (regla de Diego,
 *    2026-12-05) y ese SP escribe. Lee lo mismo con SELECT.
 *  · La contraseña tecleada llega por POST y viaja como PARÁMETRO al SELECT,
 *    que contesta sólo si coincide; no se devuelve, no se cachea y no se
 *    registra. La del ERP nunca sale de la base.
 *  · Exige `status = 'S'` (el SP del NT no lo filtra; un usuario de baja no
 *    debe entrar a la plataforma).
 *  · La sucursal elegida tiene que estar entre las del usuario.
 *
 * LA CONTRASEÑA LA COMPARA LA BASE, NO EL BRIDGE (corrección del 2026-12-07).
 * La primera versión la traía y la comparaba aquí, EXACTA, y rechazó a un
 * colaborador con su contraseña buena: el ERP no distingue mayúsculas
 * (intercalación `SQL_Latin1_General_CP1_CI_AS`; así comparan sus propios SP,
 * `spu_AutorizaDescuento_Sel` y `spAP_ValidarUsuario`: `password = @p`), y 872
 * de 885 contraseñas están guardadas en mayúsculas. Ahora el SELECT devuelve
 * sólo si coincide, con la misma regla que el punto de venta, y la contraseña
 * guardada ya ni siquiera sale del SQL Server. */

export const MAX_USUARIO = 15; // pvCatUsuarios.cve_usuario varchar(15)
export const MAX_CONTRASENA_TECLEADA = 64; // la del ERP es varchar(8); el tope sólo acota el cuerpo

const TIMEOUT_MS = 10_000;

const SQL_USUARIO = `
SELECT TOP (1)
  u.cve_usuario, u.nombre, u.status, u.agente,
  CASE WHEN u.[password] = @contrasena THEN 1 ELSE 0 END AS coincide,
  u.cve_puesto, p.puesto AS nombre_puesto,
  up.IdGrupoUsuarios AS id_perfil, g.Descripcion AS perfil
FROM pvcatusuarios u
LEFT JOIN pvcatpuestos p ON p.cve_puesto = u.cve_puesto
LEFT JOIN pvuUsuariosPerfiles up ON up.cve_usuario = u.cve_usuario
LEFT JOIN pvuGruposUsuarios g ON g.IdGrupoUsuarios = up.IdGrupoUsuarios
WHERE u.cve_usuario = @usuario`;

/* Las opciones efectivas, como el segundo resultado de `spu_Login_Sel`
 * (`spu_Login_Sel.sql:18-50, 81-87`): las del grupo, y encima las excepciones
 * por usuario (`Permitir` puede agregar o quitar). */
const SQL_PERMISOS = `
SELECT TOP (500) o.Codigo AS codigo
FROM pvuOpciones o
LEFT JOIN pvuUsuariosPerfiles up ON up.cve_usuario = @usuario
LEFT JOIN pvuGruposUsuariosOpciones gop ON gop.IdGrupoUsuarios = up.IdGrupoUsuarios AND gop.IdOpcion = o.IdOpcion
LEFT JOIN pvuUsuariosOpciones uo ON uo.cve_usuario = @usuario AND uo.IdOpcion = o.IdOpcion
WHERE COALESCE(uo.Permitir, CASE WHEN gop.IdOpcion IS NULL THEN 0 ELSE 1 END) = 1
ORDER BY o.Codigo`;

/* LA SUCURSAL QUE SE PONE SOLA (Diego, 2026-12-07: «ya no debería estar
 * hardcodeado… se debería actualizar automáticamente la sucursal con tal de
 * poner el usuario y contraseña»).
 *
 * El ERP NO guarda «la sucursal de un usuario»: `pvCatUsu_Suc` es sólo la
 * lista de las que puede abrir, sin marca de principal (medido 2026-12-07).
 * Con una sola (723 de 885 activos) no hay nada que decidir. Para los 153 que
 * tienen varias se usa lo que el ERP sí sabe, en este orden:
 *   1. la sucursal donde capturó su pedido más reciente (últimos 6 meses,
 *      `pvpedidos.qgenera`): es donde de verdad trabaja;
 *   2. MATRIZ, si es suya (137 de esos 153 la tienen: corporativo, sistemas,
 *      supervisión, que no capturan pedidos);
 *   3. la primera de su lista, que es la que el combo del NT enseña arriba.
 * Es una propuesta: en pantalla se puede cambiar por cualquiera de las suyas. */
const SQL_ULTIMA_SUCURSAL = `
SELECT TOP (1) p.cve_sucursal
FROM pvpedidos p
WHERE p.qgenera = @usuario AND p.fechagen >= DATEADD(MONTH, -6, GETDATE())
ORDER BY p.fechagen DESC`;

export const SUCURSAL_CORPORATIVA = "MATRIZ";

export function sucursalSugerida(
  sucursales: readonly SucursalDeSesion[],
  ultimaConPedido: string | null,
): string {
  const tiene = (c: string | null) => !!c && sucursales.some((s) => s.clave === c);
  if (sucursales.length <= 1) return sucursales[0]?.clave ?? "";
  if (tiene(ultimaConPedido)) return ultimaConPedido as string;
  if (tiene(SUCURSAL_CORPORATIVA)) return SUCURSAL_CORPORATIVA;
  return sucursales[0]?.clave ?? "";
}

export type SucursalDeSesion = {
  clave: string;
  nombre: string;
  serie: string;
  almacen: string;
};

export type UsuarioDeSesion = {
  clave: string;
  nombre: string;
  puesto: string;
  nombrePuesto: string;
  idPerfil: number | null;
  perfil: string;
  esAgente: boolean;
};

export type MotivoSinSesion =
  /** Usuario inexistente o contraseña equivocada: un solo mensaje, a propósito. */
  | "credenciales"
  /** Contraseña correcta, usuario dado de baja en el ERP (`status = 'N'`). */
  | "baja"
  /** Contraseña correcta, sin ninguna sucursal con serie de pedidos. */
  | "sin_sucursales"
  /** Contraseña correcta, falta elegir sucursal o la elegida no es suya. */
  | "sucursal";

export type RespuestaDeSesion =
  | {
      ok: true;
      usuario: UsuarioDeSesion;
      sucursal: SucursalDeSesion;
      sucursales: SucursalDeSesion[];
      permisos: string[];
    }
  | { ok: false; motivo: "credenciales" | "baja" | "sin_sucursales" }
  | { ok: false; motivo: "sucursal"; sucursales: SucursalDeSesion[]; sugerida: string };

const txt = (v: unknown) => (v == null ? "" : String(v)).trim();
const clave = (v: unknown) => txt(v).toUpperCase();

/** Las sucursales del usuario, sin repetir (`pvCatUsu_Suc` trae pares
 *  duplicados y el SP los devuelve dos veces). */
export function adaptarSucursalesDeUsuario(filas: readonly Fila[]): SucursalDeSesion[] {
  const vistas = new Set<string>();
  const salida: SucursalDeSesion[] = [];
  for (const f of filas) {
    const c = clave(f["cve_sucursal"]);
    if (!c || vistas.has(c)) continue;
    vistas.add(c);
    salida.push({
      clave: c,
      nombre: txt(f["sucursal"]) || c,
      serie: txt(f["serie"]),
      almacen: txt(f["almacen"]),
    });
  }
  return salida;
}

/** Comparación en tiempo constante. Vacía nunca vale. */
export function mismaContrasena(tecleada: string, real: string): boolean {
  const a = Buffer.from(tecleada, "utf8");
  const b = Buffer.from(real, "utf8");
  /* Con largos distintos se compara igual contra sí misma, para no contestar
   * antes cuando el largo no coincide. */
  if (a.length !== b.length) {
    timingSafeEqual(a, a);
    return false;
  }
  return b.length > 0 && timingSafeEqual(a, b);
}

const consulta = (
  nombre: string,
  texto: string,
  usuario: string,
  contrasena?: string,
): ConsultaSql => ({
  nombre,
  texto,
  parametros: [
    { nombre: "usuario", tipo: "varchar", largo: MAX_USUARIO, valor: usuario },
    ...(contrasena === undefined
      ? []
      : [
          {
            nombre: "contrasena",
            tipo: "varchar" as const,
            largo: MAX_CONTRASENA_TECLEADA,
            valor: contrasena,
          },
        ]),
  ],
  timeoutMs: TIMEOUT_MS,
});

export type AccesoDeSesion = {
  consultar: Consultor;
  /** `spu_pvCatSucursal_Usuario_Lkp` por el ejecutor de lista blanca. */
  sucursalesDe: (usuario: string) => Promise<Fila[]>;
};

/** Valida usuario + contraseña y, si se pide sucursal, que sea suya.
 *  `sucursal` vacía = sólo se quiere la lista (para llenar el desplegable). */
export async function iniciarSesion(
  acceso: AccesoDeSesion,
  d: { usuario: string; contrasena: string; sucursal: string },
): Promise<RespuestaDeSesion> {
  const usuario = clave(d.usuario);
  const [fila] = (await acceso.consultar(
    consulta("sesion_usuario", SQL_USUARIO, usuario, d.contrasena),
  )) as FilaSql[];
  /* Vacía nunca vale, diga lo que diga la base. */
  if (!fila || d.contrasena === "" || Number(fila["coincide"]) !== 1)
    return { ok: false, motivo: "credenciales" };
  if (clave(fila["status"]) !== "S") return { ok: false, motivo: "baja" };

  const canonico = clave(fila["cve_usuario"]);
  const sucursales = adaptarSucursalesDeUsuario(await acceso.sucursalesDe(canonico));
  if (sucursales.length === 0) return { ok: false, motivo: "sin_sucursales" };
  const pedida = clave(d.sucursal);
  const sucursal = sucursales.find((s) => s.clave === pedida);
  if (!sucursal) {
    /* Aún no hay sucursal (o la pedida no es suya): se le dan las suyas y la
     * que le toca. Si la consulta de pedidos falla, la propuesta sale sin ella. */
    let ultima: string | null = null;
    if (sucursales.length > 1) {
      try {
        const [p] = await acceso.consultar(
          consulta("sesion_ultima_sucursal", SQL_ULTIMA_SUCURSAL, canonico),
        );
        ultima = p ? clave(p["cve_sucursal"]) : null;
      } catch {
        ultima = null;
      }
    }
    return {
      ok: false,
      motivo: "sucursal",
      sucursales,
      sugerida: sucursalSugerida(sucursales, ultima),
    };
  }

  const permisos = (await acceso.consultar(consulta("sesion_permisos", SQL_PERMISOS, canonico)))
    .map((f) => txt(f["codigo"]))
    .filter(Boolean);
  const perfil = fila["id_perfil"];
  return {
    ok: true,
    usuario: {
      clave: canonico,
      nombre: txt(fila["nombre"]) || canonico,
      puesto: txt(fila["cve_puesto"]),
      nombrePuesto: txt(fila["nombre_puesto"]),
      idPerfil: perfil == null ? null : Number(perfil),
      perfil: txt(fila["perfil"]),
      esAgente: clave(fila["agente"]) === "S",
    },
    sucursal,
    sucursales,
    permisos,
  };
}
