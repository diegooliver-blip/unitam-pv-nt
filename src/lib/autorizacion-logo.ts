import { correoInterno, soloDigitos } from "@/lib/sat";

/* Autorización del logotipo · R6 y R21.
 *
 * Las colaboradoras lo dijeron primero (proceso-01 y proceso-02, 2026-09-11):
 * un logotipo ya bordado y aprobado antes se marca "surtido logotipo
 * autorizado" y se salta la muestra (R6), y **el teléfono del cliente es el
 * canal de autorización**, no solo un dato de contacto (R21).
 *
 * Leyendo `Unitam.UI/AutorizarLogos` del ERP (2026-09-11) apareció el ciclo
 * completo, que no teníamos en ninguna forma:
 *
 *   sin-respuesta ──(el cliente contesta)──> autorizado
 *         │                                       ▲
 *         └──────────> rechazado ────(se corrige y se reenvía)┘
 *
 * Y la regla que más ordena todo: **el modo de autorización NO SE CAPTURA, SE
 * DEDUCE**. Si el logotipo tiene celular o correo, la autorización es remota —
 * se le manda un link al cliente. Si no tiene ninguno, es física: se autoriza
 * en mostrador y queda cumplida. En el ERP esa columna se calcula sola, y aquí
 * también: una pregunta menos en el mostrador.
 */

export type EstadoAutorizacion = "sin-respuesta" | "autorizado" | "rechazado";

export type Contacto = {
  celular: string;
  correo: string;
  /** El ERP tiene casilla de celular extranjero: 15 dígitos en vez de 10. */
  extranjero?: boolean;
};

export type ModoAutorizacion = "fisica" | "remota";

/** Celular mexicano: 10 dígitos. Extranjero: hasta 15, como el ERP. */
export function celularValido(celular: string, extranjero = false): boolean {
  const d = celular.replace(/\D/g, "");
  return extranjero ? d.length >= 10 && d.length <= 15 : d.length === 10;
}

/** El correo sirve para autorizar solo si es del CLIENTE. Uno interno de UNITAM
 * no: nadie del otro lado lo contesta. */
export function correoSirve(correo: string): boolean {
  const c = correo.trim();
  return c !== "" && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(c) && !correoInterno(c);
}

export function hayContacto(c: Contacto): boolean {
  return celularValido(c.celular, c.extranjero) || correoSirve(c.correo);
}

/** R21 · El modo NO se pregunta: sale de si hay por dónde avisarle al cliente. */
export function modoAutorizacion(c: Contacto): ModoAutorizacion {
  return hayContacto(c) ? "remota" : "fisica";
}

/** Por dónde se le va a avisar, en las palabras del mostrador. */
export function canalAutorizacion(c: Contacto): string {
  if (celularValido(c.celular, c.extranjero)) {
    const d = soloDigitos(c.celular) || c.celular.replace(/\D/g, "");
    return `WhatsApp al ${d}`;
  }
  if (correoSirve(c.correo)) return `correo a ${c.correo.trim()}`;
  return "en mostrador";
}

/** El ERP solo reenvía el link si el cliente no ha contestado o si rechazó.
 * A quien ya autorizó no se le vuelve a mandar. */
export const puedeReenviar = (estado: EstadoAutorizacion): boolean =>
  estado === "sin-respuesta" || estado === "rechazado";

/** Forzar la autorización existe para lo que se mandó y no contestaron: solo con
 * estado sin respuesta Y con contacto registrado.
 *
 * PENDIENTE del ERP que aquí NO se implementa: forzar es exclusivo del Gerente
 * de Tienda (puesto 01) y pide contraseña que valida el servidor. Sin catálogo
 * de puestos ni backend de sesión, construir eso sería inventar un permiso. */
export function puedeForzar(estado: EstadoAutorizacion, c: Contacto): boolean {
  return estado === "sin-respuesta" && hayContacto(c);
}

/** R6 · Un logotipo ya bordado y aprobado antes se salta la muestra.
 * En el mostrador se le dice "surtido logotipo autorizado". */
export function saltaAutorizacion(yaBordadoAntes: boolean): boolean {
  return yaBordadoAntes;
}

export type SituacionAutorizacion = {
  modo: ModoAutorizacion;
  canal: string;
  estado: EstadoAutorizacion;
  /** Lo que hay que hacer ahora, dicho para quien está atendiendo. */
  siguiente: string;
};

export function situacion(
  c: Contacto,
  estado: EstadoAutorizacion,
  yaBordadoAntes = false,
): SituacionAutorizacion {
  const modo = modoAutorizacion(c);
  const canal = canalAutorizacion(c);

  if (saltaAutorizacion(yaBordadoAntes)) {
    return {
      modo,
      canal,
      estado: "autorizado",
      siguiente: "Surtido logotipo autorizado: ya se bordó y se aprobó antes, no necesita muestra.",
    };
  }
  if (estado === "autorizado")
    return { modo, canal, estado, siguiente: "El cliente ya autorizó el logotipo." };
  if (estado === "rechazado")
    return {
      modo,
      canal,
      estado,
      siguiente: `El cliente rechazó el diseño. Corrígelo y vuelve a mandárselo por ${canal}.`,
    };
  return {
    modo,
    canal,
    estado,
    siguiente:
      modo === "remota"
        ? `Se le manda por ${canal} y se espera su respuesta.`
        : "Sin celular ni correo: la autorización se hace aquí en mostrador.",
  };
}
