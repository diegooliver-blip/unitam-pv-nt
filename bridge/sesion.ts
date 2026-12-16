import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { userInfo } from "node:os";
import { dirname } from "node:path";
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
      /** ¿El ERP ya guarda el pedido en la sucursal que se le manda (v4.8)? */
      envioReal: boolean;
      /** Vendedores de su sucursal, sólo si quien entra no es vendedor. */
      vendedores: Vendedor[];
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
    envioReal: await spConSucursalReal(acceso.consultar),
    vendedores:
      clave(fila["agente"]) === "S" ? [] : await vendedoresDe(acceso.consultar, sucursal.clave),
  };
}

export type Vendedor = { clave: string; nombre: string };

/* La lista de vendedores que el NT ofrece en el pedido
 * (`spu_Agentes_Sucursal_Lkp(@pCve_Sucursal)`, `ComboAgentesRepository.cs:70-88`):
 * usuarios con `agente='S'` y `status='S'` de esa sucursal; JBARRIOS y
 * DISTPEDIDOS sólo salen en MATRIZ y PRUEBAS. Se lee con SELECT: el bridge no
 * ejecuta procedimientos fuera de su lista blanca. */
const SQL_VENDEDORES = `
SELECT TOP (400) u.cve_usuario, u.nombre
FROM pvcatusuarios u
JOIN pvcatusu_suc us ON us.cve_usuario = u.cve_usuario
WHERE us.cve_sucursal = @sucursal AND u.agente = 'S' AND u.status = 'S'
  AND (u.cve_usuario NOT IN ('JBARRIOS', 'DISTPEDIDOS') OR @sucursal IN ('MATRIZ', 'PRUEBAS'))
ORDER BY u.nombre`;

export async function vendedoresDe(consultar: Consultor, sucursal: string): Promise<Vendedor[]> {
  const filas = await consultar({
    nombre: "sesion_vendedores",
    texto: SQL_VENDEDORES,
    parametros: [{ nombre: "sucursal", tipo: "varchar", largo: 15, valor: clave(sucursal) }],
    timeoutMs: TIMEOUT_MS,
  });
  const vistos = new Set<string>();
  const salida: Vendedor[] = [];
  for (const f of filas) {
    const c = clave(f["cve_usuario"]);
    if (!c || vistos.has(c)) continue;
    vistos.add(c);
    salida.push({ clave: c, nombre: txt(f["nombre"]) || c });
  }
  return salida;
}

/** «No se pudo preguntar» NO es «no» (auditoría 2026-12-09): un tope de tiempo
 *  o una definición que no se dejó leer LANZAN. Antes el `catch` contestaba
 *  `false` y la tablet se pasaba a PRUEBAS por un tropiezo del SQL. */
export async function spConSucursalReal(consultar: Consultor): Promise<boolean> {
  const [f] = await consultar({
    nombre: "sesion_sp_sucursal_real",
    texto: SQL_SP_CON_SUCURSAL_REAL,
    parametros: [],
    timeoutMs: TIMEOUT_MS,
  });
  /* El SELECT siempre da UNA fila; sin fila sólo contesta un doble de prueba
   * que no conoce la consulta (`reglas-sesion.ts`), y ahí vale el «no» de antes. */
  if (!f) return false;
  const v = f["sucursal_real"];
  if (v == null)
    throw new Error("No se pudo leer del ERP si Usp_InsPedidoPv ya guarda en la sucursal real");
  return Number(v) === 1;
}

/* ── LA SESIÓN FIRMADA (2026-12-07 · «ya todo va a ser REAL») ────────────────
 *
 * Al entrar, el bridge firma quién es (HMAC-SHA256 con un secreto que sólo él
 * tiene). Cada pedido que escribe en el ERP trae esa firma, y el bridge
 * comprueba que quien captura es quien inició sesión. Sin esto, cualquiera
 * que supiera armar el JSON podía levantar un pedido a nombre de otra persona
 * (se comprobó el mismo día: un pedido entró con una sesión sin contraseña).
 *
 * La firma dice QUIÉN; a qué sucursal puede escribir y con qué vendedor se le
 * pregunta al ERP en cada pedido (`AccesoPedidoPv.identidad`), no al token:
 * si a alguien le quitan una sucursal o lo dan de baja, deja de poder ese
 * mismo día, no doce horas después. */

export const DURACION_DE_SESION_MS = 12 * 60 * 60 * 1000;

/** La vigencia de una sesión nueva: 12 h por omisión (la app la da por vencida
 *  a las 12 h, `src/lib/sesion.ts`); `ERP_SESION_HORAS` (1–12) la acorta sin
 *  recompilar. Nunca más de 12. */
export function duracionDeSesionMs(env: Record<string, string | undefined> = process.env): number {
  const h = Number((env["ERP_SESION_HORAS"] ?? "").trim());
  return Number.isFinite(h) && h >= 1 && h <= 12
    ? Math.round(h * 3_600_000)
    : DURACION_DE_SESION_MS;
}

/** Por qué puerto nació la sesión: `p` = el puente (internet), `l` = el local. */
export type OrigenDeSesion = "p" | "l";

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");

export function firmarSesion(
  usuario: string,
  secreto: string,
  ahora = Date.now(),
  extra: { origen?: OrigenDeSesion; sucursal?: string } = {},
): string {
  const cuerpo = b64(
    JSON.stringify({
      u: clave(usuario),
      e: ahora + duracionDeSesionMs(),
      ...(extra.origen ? { o: extra.origen } : {}),
      ...(extra.sucursal ? { s: clave(extra.sucursal).slice(0, 15) } : {}),
    }),
  );
  return `${cuerpo}.${b64(createHmac("sha256", secreto).update(cuerpo).digest())}`;
}

/* ── SESIONES REVOCADAS (auditoría 2026-12-14) ──────────────────────────────
 * «Cerrar sesión» invalida ESA firma hasta que venza: su huella (SHA-256, no
 * la firma) queda en memoria y en un archivo junto al secreto, para que un
 * reinicio no la reviva. Las vencidas se purgan solas. */
const revocadas = new Map<string, number>();
let archivoDeRevocadas: string | null = null;
const huella = (token: string) => createHash("sha256").update(token).digest("hex");

function guardarRevocadas(ahora: number) {
  for (const [h, e] of revocadas) if (e <= ahora) revocadas.delete(h);
  if (!archivoDeRevocadas) return;
  try {
    mkdirSync(dirname(archivoDeRevocadas), { recursive: true });
    writeFileSync(archivoDeRevocadas, JSON.stringify([...revocadas]), "utf8");
  } catch {
    /* sin disco: la revocación vale lo que dure el proceso */
  }
}

/** Carga las revocadas de un arranque anterior. `null` = sólo memoria. */
export function usarArchivoDeRevocadas(archivo: string | null, ahora = Date.now()): void {
  archivoDeRevocadas = archivo;
  revocadas.clear();
  if (!archivo) return;
  try {
    if (!existsSync(archivo)) return;
    const d = JSON.parse(readFileSync(archivo, "utf8")) as unknown;
    if (Array.isArray(d))
      for (const par of d.slice(0, 20_000))
        if (Array.isArray(par) && typeof par[0] === "string" && typeof par[1] === "number")
          if (par[1] > ahora) revocadas.set(par[0], par[1]);
  } catch {
    /* archivo roto: se empieza sin revocadas */
  }
}

export type SesionLeida = {
  usuario: string;
  vence: number;
  origen: OrigenDeSesion | null;
  /** La sucursal con la que entró (informativa: lo que puede hacer se le
   *  pregunta al ERP en cada pedido, no a la firma). */
  sucursal: string | null;
};

/** La sesión firmada, vigente y NO revocada; `null` si no vale. */
export function leerSesionFirmada(
  token: unknown,
  secreto: string,
  ahora = Date.now(),
): SesionLeida | null {
  if (typeof token !== "string" || token.length > 600) return null;
  const [cuerpo, firma, sobra] = token.split(".");
  if (!cuerpo || !firma || sobra !== undefined) return null;
  const esperada = createHmac("sha256", secreto).update(cuerpo).digest();
  const recibida = Buffer.from(firma, "base64url");
  if (recibida.length !== esperada.length || !timingSafeEqual(recibida, esperada)) return null;
  /* Sólo la escritura CANÓNICA de la firma: base64url tolera variantes del
   * último carácter (y relleno) que decodifican a los mismos bytes, y la
   * revocación va por la huella del texto; con una variante la sesión cerrada
   * seguía valiendo (auditoría del 2026-12-15). */
  if (firma !== esperada.toString("base64url")) return null;
  try {
    const d = JSON.parse(Buffer.from(cuerpo, "base64url").toString("utf8")) as {
      u?: unknown;
      e?: unknown;
      o?: unknown;
      s?: unknown;
    };
    if (typeof d.u !== "string" || typeof d.e !== "number" || d.e <= ahora) return null;
    if (revocadas.has(huella(token))) return null;
    return {
      usuario: d.u,
      vence: d.e,
      origen: d.o === "p" || d.o === "l" ? d.o : null,
      sucursal: typeof d.s === "string" && d.s ? d.s : null,
    };
  } catch {
    return null;
  }
}

/** El usuario de una sesión firmada y vigente; `null` si no vale. */
export function usuarioDeSesionFirmada(
  token: unknown,
  secreto: string,
  ahora = Date.now(),
): string | null {
  return leerSesionFirmada(token, secreto, ahora)?.usuario ?? null;
}

/** Cierra ESA sesión: deja de valer en este bridge hasta su vencimiento.
 *  Sólo se revoca una firma auténtica (nadie llena la lista con basura). */
export function revocarSesion(token: unknown, secreto: string, ahora = Date.now()): boolean {
  const s = leerSesionFirmada(token, secreto, ahora);
  if (!s || typeof token !== "string") return false;
  revocadas.set(huella(token), s.vence);
  guardarRevocadas(ahora);
  return true;
}

/** En Windows el modo 0o600 no hace nada: el archivo heredaba los permisos de
 *  la carpeta (en %ProgramData%, lectura para «Usuarios»). Se deja sólo a
 *  SYSTEM, a Administradores y a la cuenta que corre el bridge. Si falla, el
 *  archivo queda como estaba (nunca ilegible para el propio bridge). */
export function protegerArchivoSecreto(archivo: string): boolean {
  if (process.platform !== "win32") return true;
  try {
    const concesiones = ["*S-1-5-18:F", "*S-1-5-32-544:F"];
    const yo = userInfo().username;
    if (yo && !yo.endsWith("$") && !/^(system|sistema)$/i.test(yo)) {
      const dominio = (process.env["USERDOMAIN"] ?? "").trim();
      concesiones.push(`${dominio ? `${dominio}\\` : ""}${yo}:F`);
    }
    const r = spawnSync("icacls", [archivo, "/inheritance:r", "/grant:r", ...concesiones], {
      windowsHide: true,
      timeout: 10_000,
      stdio: "ignore",
    });
    if (r.status === 0) {
      readFileSync(archivo, "utf8");
      return true;
    }
  } catch {
    /* abajo se devuelve la herencia */
  }
  try {
    spawnSync("icacls", [archivo, "/inheritance:e"], {
      windowsHide: true,
      timeout: 10_000,
      stdio: "ignore",
    });
  } catch {
    /* sin icacls */
  }
  return false;
}

/** El secreto de las sesiones: `ERP_SESION_SECRETO` o, si no, uno al azar que
 *  se guarda junto a los registros del bridge para que un reinicio no saque a
 *  todos. Nunca se imprime. */
export function secretoDeSesiones(archivo: string | null, env = process.env): string {
  const delEntorno = (env["ERP_SESION_SECRETO"] ?? "").trim();
  if (delEntorno.length >= 32) return delEntorno;
  if (archivo) {
    try {
      if (existsSync(archivo)) {
        const guardado = readFileSync(archivo, "utf8").trim();
        if (guardado.length >= 32) {
          protegerArchivoSecreto(archivo);
          return guardado;
        }
      }
      const nuevo = randomBytes(32).toString("hex");
      mkdirSync(dirname(archivo), { recursive: true });
      writeFileSync(archivo, nuevo, { encoding: "utf8", mode: 0o600 });
      protegerArchivoSecreto(archivo);
      return nuevo;
    } catch {
      /* sin disco: vale lo que dure el proceso */
    }
  }
  return randomBytes(32).toString("hex");
}

/** ¿El `Usp_InsPedidoPv` instalado ya escribe en la sucursal que se le manda?
 *  Hasta la v4.7 la fija a PRUEBAS; la v4.8 trae esta marca en su cabecera
 *  (`docs/erp/INSTALAR-Usp_InsPedidoPv-v4.8.md`). El bridge la LEE: instalarla
 *  es de los ingenieros de Sistemas. */
export const MARCA_SUCURSAL_REAL = "PVNT_SUCURSAL_REAL=1";
export const SQL_SP_CON_SUCURSAL_REAL = `
SELECT TOP (1) CASE WHEN OBJECT_DEFINITION(OBJECT_ID('dbo.Usp_InsPedidoPv')) IS NULL THEN NULL
  WHEN OBJECT_DEFINITION(OBJECT_ID('dbo.Usp_InsPedidoPv')) LIKE '%${MARCA_SUCURSAL_REAL}%'
  THEN 1 ELSE 0 END AS sucursal_real`;
