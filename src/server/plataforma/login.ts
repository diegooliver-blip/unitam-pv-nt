import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { ErrorDePlataforma, validarCon } from "./errores";

/* Entrar, salir y «quién soy» de la colaboradora. Ver `sesion.ts` para el
 * hash, la cookie y el bloqueo; `usuarios.ts` para el almacén.
 *
 * `entrarAPlataforma` y `quienSoy` están en `SIN_CUENTA` (contexto.ts): son la
 * puerta, no pueden exigir la sesión que todavía no existe. Su defensa: el
 * bloqueo de 5 intentos por usuario y por IP + el límite por IP del contexto.
 * Todo lo de servidor se importa dentro del handler: este archivo viaja al
 * navegador como stub de RPC. */

const esquemaEntrar = z.object({
  usuario: z.string().trim().min(3).max(32),
  secreto: z.string().min(6).max(128),
});

/** Misma frase para usuario inexistente, inactivo o secreto malo: no se
 *  delata quién existe. */
const NO_COINCIDE = "Usuario o PIN incorrectos.";

export const entrarAPlataforma = createServerFn({ method: "POST" })
  .inputValidator(validarCon(esquemaEntrar))
  .handler(async ({ data }) => {
    const { getRequest, setResponseHeader } = await import("@tanstack/react-start/server");
    const s = await import("./sesion");
    const { buscarUsuario, almacenDeIntentos } = await import("./usuarios");
    const { ipDelCliente } = await import("./limites");

    const secretoSesion = process.env["SESION_SECRETO"]?.trim();
    if (!s.secretoDeSesionValido(secretoSesion)) {
      console.error("[login] SESION_SECRETO falta o mide menos de 32 caracteres.");
      throw new ErrorDePlataforma("SERVICIO_NO_CONFIGURADO");
    }

    const ip = ipDelCliente(getRequest().headers);
    const claves = s.clavesDeIntento(data.usuario, ip);
    const intentos = almacenDeIntentos();
    const resta = await s.bloqueoVigente(intentos, claves);
    if (resta > 0) {
      const min = Math.ceil(resta / 60_000);
      setResponseHeader("retry-after", String(Math.ceil(resta / 1000)));
      throw new ErrorDePlataforma(
        "DEMASIADAS_PETICIONES",
        `Demasiados intentos fallidos. Espera ${min} min o pide ayuda a tu supervisora.`,
        undefined,
        Math.ceil(resta / 1000),
      );
    }

    const registro = await buscarUsuario(data.usuario);
    const ok = await s.verificarSecreto(data.secreto, registro?.hash ?? s.HASH_SEÑUELO);
    if (!registro || !registro.activo || !ok) {
      await s.registrarFallo(intentos, claves);
      throw new ErrorDePlataforma("NO_AUTENTICADO", NO_COINCIDE);
    }
    await s.registrarAcierto(intentos, claves);

    const sesion = s.nuevaSesion(registro);
    setResponseHeader("set-cookie", s.cabeceraParaEntrar(s.firmarSesion(sesion, secretoSesion)));
    console.log(
      JSON.stringify({ nivel: "info", evento: "login", resultado: "ok", rol: sesion.rol }),
    );
    return { usuario: sesion.u, sucursal: sesion.suc, rol: sesion.rol, vence: sesion.exp };
  });

export const salirDePlataforma = createServerFn({ method: "POST" }).handler(async () => {
  const { setResponseHeader } = await import("@tanstack/react-start/server");
  const { cabeceraParaSalir } = await import("./sesion");
  setResponseHeader("set-cookie", cabeceraParaSalir());
  return { ok: true as const };
});

/** Lo que la pantalla puede saber de la sesión (nunca el token). */
export const quienSoy = createServerFn({ method: "GET" }).handler(async ({ context }) => {
  const u = (
    context as { usuario?: { id: string; rol: string | null; sucursal: string | null } | null }
  ).usuario;
  return u ? { usuario: u.id, rol: u.rol, sucursal: u.sucursal } : null;
});
