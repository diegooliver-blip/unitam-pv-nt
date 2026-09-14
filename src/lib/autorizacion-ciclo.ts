import { hayContacto, puedeForzar } from "@/lib/autorizacion-logo";
import type { Contacto, EstadoAutorizacion } from "@/lib/autorizacion-logo";

/* El ciclo de autorización del logotipo · módulo AutorizarLogos del ERP
 * (2026-09-11). Continúa `autorizacion-logo.ts`, que ya resuelve el modo
 * física/remota, el canal, el reenvío y el celular extranjero. Aquí va lo otro:
 * QUIÉN puede apretar el botón, CON QUÉ SUCURSAL sale la autorización, y QUÉ SE
 * LE PREGUNTA a la persona antes de que sea irreversible.
 *
 * POR QUÉ EXISTEN ESTAS CUATRO REGLAS Y QUÉ SE ROMPE SIN ELLAS.
 *
 * 1) Autorizar un logotipo manda una prenda a bordar. Bordado no se deshace: el
 *    hilo ya entró en la tela. Por eso el ERP nunca autoriza al primer clic;
 *    pregunta NOMBRANDO el logotipo —"¿Esta seguro que desea Autorizar el
 *    logotipo X?"— y si la persona dice que no, no pasa absolutamente nada
 *    (`UscAutorizarLogos.cs:529-533`). Nombrarlo no es cortesía: en una lista de
 *    treinta renglones con miniaturas parecidas, es lo único que distingue el
 *    logotipo que estás viendo del que tenías seleccionado.
 *
 * 2) La pantalla tiene dos pestañas —pendientes y autorizados— y los botones
 *    Autorizar y Forzar se APAGAN al pasar a la de autorizados
 *    (`UscAutorizarLogos.cs:590-603`). Sin eso se vuelve a autorizar lo ya
 *    autorizado y se duplica la orden de bordado. Dentro de pendientes el ERP
 *    todavía afina renglón por renglón (`UscAutorizarLogos.cs:712-746`): sin
 *    renglón elegido no se habilita nada, Forzar solo vive mientras el cliente
 *    no contesta, y Autorizar solo cuando el cliente ya dijo que sí o cuando
 *    nunca hubo a quién preguntarle (autorización física en mostrador).
 *
 * 3) El listado se puede filtrar por otra sucursal, pero al autorizar el ERP
 *    manda la sucursal DE LA SESIÓN (`UscAutorizarLogos.cs:550 —
 *    bo.AutorizarLogotipo(this.MainForm.IdSucursal, ...)`) mientras el listado
 *    se cargó con la del filtro (`UscAutorizarLogos.cs:184 —
 *    this.Editor.Cargar(sucursal.ID, ...)`). Peor: al forzar manda la DEL FILTRO
 *    (`UscAutorizarLogos.cs:622 — usc.Sucursal = sucursal.ID`). Dos rutas, dos
 *    sucursales distintas para el mismo logotipo. La autorización termina
 *    firmada por una sucursal que no levantó el trabajo y el logotipo queda
 *    huérfano en el corte de la que sí. Aquí NO se copia ese error: el logotipo
 *    ya trae su propia sucursal (`LogosItem.cs:13 — public string Sucursal`) y
 *    esa es la que sale, siempre.
 *
 * 4) Forzar la autorización —darla por buena sin que el cliente conteste— pide
 *    contraseña y la valida el SERVIDOR: si responde "X" la contraseña está mal
 *    y no se autoriza nada (`UscForzarAut.cs:32-37`, contra el procedimiento
 *    Spu_ForzarAut en `AutorizarLogosRepository.cs:147-165`). El campo acepta
 *    máximo 8 caracteres y se escribe enmascarado
 *    (`UscForzarAut.Designer.cs:197-198`).
 *
 * BRECHA DECLARADA. Ese servicio de validación NO existe de este lado, y
 * tampoco tenemos el padrón de puestos que dice de quién es la contraseña que
 * se valida (el ERP además exige puesto "01", Gerente de Tienda,
 * `UscAutorizarLogos.cs:608`, y ese catálogo no está en datos-reales). Por eso
 * `leerRespuestaForzar` NUNCA da por autorizado nada por su cuenta: sin
 * respuesta del servidor devuelve "no autorizado" con el motivo a la vista.
 * La regla está escrita y probada para que muerda el día que exista el
 * servicio; construir aquí un permiso que diga que sí sería fabricar una
 * autorización que nadie dio.
 *
 * HUECO MENOR DECLARADO: el ERP habilita también Autorizar con `AutCliente == 3`
 * (`UscAutorizarLogos.cs:728`). Ese 3 no aparece documentado en ningún lado del
 * código —los tres estados con nombre son 0 sin respuesta, 1 autorizado,
 * 2 rechazado—, así que no se traduce a un estado inventado.
 */

export type PestanaAutorizacion = "pendientes" | "autorizados";

export type LogotipoEnLista = {
  /** La clave con la que se le nombra en voz alta en el mostrador. */
  clave: string;
  /** La sucursal que LEVANTÓ el logotipo. No la de la sesión, no la del filtro. */
  sucursal: string;
  contacto: Contacto;
  estado: EstadoAutorizacion;
};

export type Sesion = {
  /** La sucursal en la que está firmada la persona que atiende. */
  sucursal: string;
  /** Clave del agente. Queda en el registro de quién autorizó. */
  usuario: string;
};

/* ── 1. Las dos pestañas y el renglón elegido ─────────────────────────────── */

export type BotonesAutorizacion = {
  autorizar: boolean;
  forzar: boolean;
  /** Por qué no se puede, dicho para quien está atendiendo. Vacío si sí se puede. */
  motivo: string;
};

/** Qué puede hacer la persona ahora mismo, según la pestaña y el renglón.
 *
 * En la pestaña de autorizados no se autoriza ni se fuerza nada: es consulta.
 * Sin renglón elegido tampoco, porque no hay sobre qué. */
export function botonesAutorizacion(
  pestana: PestanaAutorizacion,
  logo: LogotipoEnLista | null,
): BotonesAutorizacion {
  if (pestana === "autorizados") {
    return {
      autorizar: false,
      forzar: false,
      motivo:
        "Esta lista es solo para consultar lo ya autorizado. Para autorizar, ve a Pendientes.",
    };
  }
  if (logo === null) {
    return { autorizar: false, forzar: false, motivo: "Elige primero un logotipo de la lista." };
  }

  const forzar = puedeForzar(logo.estado, logo.contacto);
  // Autorizar solo cuando el cliente ya dijo que sí, o cuando nunca hubo a
  // quién preguntarle: esa es la autorización física de mostrador.
  const autorizar = logo.estado === "autorizado" || !hayContacto(logo.contacto);

  if (autorizar) return { autorizar, forzar, motivo: "" };
  if (logo.estado === "rechazado") {
    return {
      autorizar,
      forzar,
      motivo: `El cliente rechazó ${logo.clave}. Hay que corregir el diseño y volver a mandárselo, no autorizarlo.`,
    };
  }
  return {
    autorizar,
    forzar,
    motivo: `El cliente todavía no contesta por ${logo.clave}. Se le vuelve a mandar, o se fuerza con autorización de quien pueda.`,
  };
}

/* ── 2. La confirmación nombra el logotipo ────────────────────────────────── */

/** Lo que se le pregunta antes de autorizar. Nombra el logotipo a propósito:
 * en una lista larga es lo único que confirma que es ese y no el de arriba. */
export function preguntaDeConfirmacion(clave: string): string {
  return `¿Autorizar el logotipo ${clave}? Autorizado se manda a bordar, y el bordado no se deshace.`;
}

export type ResultadoAutorizar = { procede: boolean; motivo: string };

/** Autorizar solo procede si la pestaña lo permite, hay logotipo elegido y la
 * persona confirmó. Si dijo que no, no pasa nada: ni error, ni aviso. */
export function autorizacionProcede(
  pestana: PestanaAutorizacion,
  logo: LogotipoEnLista | null,
  confirmado: boolean,
): ResultadoAutorizar {
  const botones = botonesAutorizacion(pestana, logo);
  if (!botones.autorizar) return { procede: false, motivo: botones.motivo };
  if (!confirmado) return { procede: false, motivo: "" };
  return { procede: true, motivo: "" };
}

/* ── 3. La sucursal sale del logotipo ─────────────────────────────────────── */

/** Con qué sucursal se manda la autorización. Siempre la del logotipo: es la
 * que levantó el trabajo y la que lo lleva en su corte. */
export function sucursalParaAutorizar(logo: LogotipoEnLista): string {
  return logo.sucursal.trim();
}

/** Aviso cuando el logotipo es de otra sucursal que la de quien está atendiendo.
 * No bloquea —el ERP tampoco—, pero deja de ser invisible. Vacío si coinciden. */
export function avisoDeSucursal(logo: LogotipoEnLista, sesion: Sesion): string {
  const suya = sucursalParaAutorizar(logo);
  if (suya === "" || suya.toUpperCase() === sesion.sucursal.trim().toUpperCase()) return "";
  return `${logo.clave} es de la sucursal ${suya} y tú estás en ${sesion.sucursal.trim()}. La autorización queda registrada en ${suya}, que es donde se levantó.`;
}

/* ── 4. Forzar: contraseña y respuesta del servidor ───────────────────────── */

/** `UscForzarAut.Designer.cs:197 — this.uitxContraseña.Properties.MaxLength = 8;` */
export const MAX_CONTRASENA_AUTORIZADOR = 8;

/** Qué le falta a la contraseña para poder mandarla. Vacío = está bien escrita.
 * Bien escrita no quiere decir correcta: eso lo dice el servidor. */
export function faltaContrasena(contrasena: string): string {
  if (contrasena.trim() === "")
    return "Falta la contraseña de quien autoriza. Forzar salta la respuesta del cliente, por eso lleva firma.";
  if (contrasena.length > MAX_CONTRASENA_AUTORIZADOR)
    return `La contraseña no pasa de ${MAX_CONTRASENA_AUTORIZADOR} caracteres.`;
  return "";
}

export type EnvioForzar =
  | { listo: false; motivo: string }
  | { listo: true; sucursal: string; usuario: string; logotipo: string };

/** Lo que se le manda al servidor para forzar. La contraseña NO viaja en este
 * objeto a propósito: se valida aparte y la manda quien llama, para que no
 * termine en una bitácora. */
export function prepararForzar(
  pestana: PestanaAutorizacion,
  logo: LogotipoEnLista | null,
  sesion: Sesion,
  contrasena: string,
): EnvioForzar {
  const botones = botonesAutorizacion(pestana, logo);
  if (!botones.forzar || logo === null) {
    return {
      listo: false,
      motivo:
        botones.motivo ||
        `Forzar es para lo que se mandó y el cliente no ha contestado. ${logo === null ? "" : `${logo.clave} no está en ese caso.`}`.trim(),
    };
  }
  const falta = faltaContrasena(contrasena);
  if (falta !== "") return { listo: false, motivo: falta };

  return {
    listo: true,
    sucursal: sucursalParaAutorizar(logo),
    usuario: sesion.usuario.trim(),
    logotipo: logo.clave,
  };
}

/** `UscForzarAut.cs:34 — if (mensaje == "X")`. La "X" es el servidor diciendo
 * que la contraseña está mal. */
export const RESPUESTA_CONTRASENA_INCORRECTA = "X";

export type RespuestaForzar = { autorizado: boolean; aviso: string };

/** Qué hacer con lo que contestó el servidor.
 *
 * `null` = todavía no hay servicio que valide la contraseña (BRECHA DECLARADA
 * de la cabecera). En ese caso no se autoriza: se dice que no se pudo. Nunca se
 * devuelve autorizado sin que alguien del otro lado lo haya dicho. */
export function leerRespuestaForzar(mensajeDelServidor: string | null): RespuestaForzar {
  if (mensajeDelServidor === null || mensajeDelServidor.trim() === "") {
    return {
      autorizado: false,
      aviso:
        "Todavía no hay quien valide la contraseña de autorización. El logotipo sigue pendiente: hay que esperar la respuesta del cliente.",
    };
  }
  if (mensajeDelServidor.trim().toUpperCase() === RESPUESTA_CONTRASENA_INCORRECTA) {
    return {
      autorizado: false,
      aviso: "Contraseña incorrecta. El logotipo sigue sin autorizar.",
    };
  }
  return { autorizado: true, aviso: mensajeDelServidor.trim() };
}
