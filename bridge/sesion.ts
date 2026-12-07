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
 *  · La contraseña tecleada llega por POST, se compara AQUÍ en tiempo constante
 *    y no se devuelve, no se cachea y no se registra. La del ERP nunca sale de
 *    esta función.
 *  · Exige `status = 'S'` (el SP del NT no lo filtra; un usuario de baja no
 *    debe entrar a la plataforma).
 *  · La sucursal elegida tiene que estar entre las del usuario.
 *
 * NO CONSTA (el checkout del NT no trae el formulario de login): si el
 * escritorio distingue mayúsculas en la contraseña. Aquí se compara EXACTA. */

export const MAX_USUARIO = 15; // pvCatUsuarios.cve_usuario varchar(15)
export const MAX_CONTRASENA_TECLEADA = 64; // la del ERP es varchar(8); el tope sólo acota el cuerpo

const TIMEOUT_MS = 10_000;

const SQL_USUARIO = `
SELECT TOP (1)
  u.cve_usuario, u.nombre, u.[password] AS secreto, u.status, u.agente,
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
  | { ok: false; motivo: "sucursal"; sucursales: SucursalDeSesion[] };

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

const consulta = (nombre: string, texto: string, usuario: string): ConsultaSql => ({
  nombre,
  texto,
  parametros: [{ nombre: "usuario", tipo: "varchar", largo: MAX_USUARIO, valor: usuario }],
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
    consulta("sesion_usuario", SQL_USUARIO, usuario),
  )) as FilaSql[];
  /* Usuario inexistente: se compara de todos modos, para tardar lo mismo. */
  const real = fila ? String(fila["secreto"] ?? "") : "";
  const coincide = mismaContrasena(d.contrasena, real);
  if (!fila || !coincide) return { ok: false, motivo: "credenciales" };
  if (clave(fila["status"]) !== "S") return { ok: false, motivo: "baja" };

  const canonico = clave(fila["cve_usuario"]);
  const sucursales = adaptarSucursalesDeUsuario(await acceso.sucursalesDe(canonico));
  if (sucursales.length === 0) return { ok: false, motivo: "sin_sucursales" };
  const pedida = clave(d.sucursal);
  const sucursal = sucursales.find((s) => s.clave === pedida);
  if (!sucursal) return { ok: false, motivo: "sucursal", sucursales };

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
