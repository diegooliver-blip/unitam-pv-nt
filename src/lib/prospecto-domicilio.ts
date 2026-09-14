import { CP_VALIDO } from "@/lib/sat";

/* Prospectos, direcciones del cliente y búsqueda de artículo · leídos el 2026-09-14
 * de tres módulos del ERP que nadie había abierto: `Unitam.UI/Prospectos`,
 * `Unitam.UI/Domicilios` y `Unitam.UI/ConsultaArticulo`.
 *
 * La auditoría completa, con las 46 reglas y su evidencia línea por línea, está
 * en `conocimiento/negocio/reglas-prospectos-domicilios.md`. Aquí vive solo lo
 * que ya se puede ejecutar.
 *
 * ── POR QUÉ EXISTE ESTE ARCHIVO ──────────────────────────────────────────────
 *
 * 1. UN PROSPECTO NO ES UN NOMBRE ESCRITO A MANO.
 *
 *    La plataforma modela al prospecto como tres campos de texto libre porque
 *    así se ve desde la pantalla de cotizaciones. Leyendo su módulo propio se ve
 *    que no: en el ERP el prospecto es un REGISTRO con ID, con sucursal
 *    asignada, con agente responsable, con canal de contacto, con bitácora de
 *    seguimiento y con ciclo de visitas. La cotización lo ELIGE de un buscador
 *    acotado a la sucursal; el error del ERP dice "Seleccione el prospecto"
 *    (`UscCotizacionesEdit.cs:471-474`), no "capture el prospecto".
 *
 *    Lo que se rompe en el mostrador sin esto: se cotiza a nombre de un texto
 *    que no existe en ningún lado. Nadie le da seguimiento, no entra al embudo,
 *    y cuando la persona regresa el jueves no hay a qué volver. La cotización
 *    queda huérfana en el momento en que la trabajadora cierra la pantalla.
 *
 * 2. LA DIRECCIÓN DEL CLIENTE SE IMPLEMENTÓ DESDE EL MÓDULO EQUIVOCADO.
 *
 *    `src/lib/cliente-alta.ts` armó los destinos de envío leyendo el repositorio
 *    de `ClientesDestinosEnvio`. Ese módulo solo lo usan las pantallas de
 *    `Unitam.UI/GuiasPedidos`: es el destino de la GUÍA de paquetería. La
 *    pantalla que la trabajadora abre desde la ficha del cliente es otra
 *    —`Unitam.UI/Domicilios/UscDireccionEdit.cs`, la que cuelga de
 *    `UscClientesEdit.cs:547`— y pide otros campos: no tiene número exterior ni
 *    interior (van dentro de "Calle y Núm."), exige país, el alias tope 15 y no
 *    se puede cambiar, y hereda la tasa de IVA de la sucursal.
 *
 *    Lo que se rompe: la pantalla acepta una dirección que el ERP va a rechazar
 *    cuando alguien la recapture, o peor, la guarda partida en campos que allá
 *    no existen y se pierden al pasarla.
 *
 * 3. EL SKU SE PARTE POR POSICIÓN, NO POR SEPARADOR.
 *
 *    13 caracteres de modelo+color, 2 de talla, 15 el completo. El ERP corta con
 *    `Substring(0, 13)` y `Substring(13)`. Es la regla que sostiene el paso 2 y
 *    la que decide qué foto se muestra.
 *
 * ── LO QUE AQUÍ NO SE REIMPLEMENTA ──────────────────────────────────────────
 *   · Cliente y prospecto excluyentes en la cotización → `@/lib/cotizacion`.
 *   · El alta del cliente y la dirección PRINCIPAL → `@/lib/cliente-alta`.
 *   · El domicilio de ENTREGA del pedido (otra pantalla) → `@/lib/domicilio`.
 *   · El atajo `cantidad*texto` y el resultado único → `@/lib/busqueda-rapida`.
 *   · Existencias de almacén, tienda y traspaso → `@/lib/existencia`.
 *   · RFC, C.P. y teléfono → `@/lib/sat`.
 */

export type Falta = { campo: string; que: string };

const vacio = (v: string | undefined | null): boolean => !String(v ?? "").trim();

/* ════════════════════════════════════════════════════════════════════════════
 * 1. EL PROSPECTO
 * ════════════════════════════════════════════════════════════════════════════ */

/** Lo que el ERP guarda de un prospecto (`ProspectoInsUpd.cs`), sin los campos
 *  de geolocalización, que son de la app de campo y no del mostrador. */
export type Prospecto = {
  /** Lo asigna el ERP al insertar. 0 mientras no existe. */
  id: number;
  /** Id del canal por el que entró. Del catálogo de orígenes. */
  canalContacto: string;
  nombre: string;
  /** Nombre de quien atiende del lado del prospecto. Opcional en el ERP. */
  contacto: string;
  /** "Calle y Núm." en una sola línea, igual que la dirección del cliente. */
  direccion: string;
  colonia: string;
  ciudad: string;
  estado: string;
  codigoPostal: string;
  telefono: string;
  celular: string;
  correo: string;
  rfc: string;
  /** Sucursal que lo va a atender. */
  sucursal: string;
  /** Clave del agente responsable del seguimiento. */
  agente: string;
  /** Id de prioridad. Solo lo captura mercadotecnia y call center. */
  prioridad: string;
  /** Líneas de producto que pidió. Se guardan concatenadas con "; ". */
  lineasInteres: readonly string[];
  notas: string;
};

export const PROSPECTO_VACIO: Prospecto = {
  id: 0,
  canalContacto: "",
  nombre: "",
  contacto: "",
  direccion: "",
  colonia: "",
  ciudad: "",
  estado: "",
  codigoPostal: "",
  telefono: "",
  celular: "",
  correo: "",
  rfc: "",
  sucursal: "",
  agente: "",
  prioridad: "",
  lineasInteres: [],
  notas: "",
};

/** Los cinco campos que el ERP exige SIEMPRE, en el orden en que los revisa
 *  `UscProspectosEdit.cs:80-84`. El texto de la derecha es lo que se le dice a
 *  quien está capturando, no el nombre del campo. */
export const CAMPOS_PROSPECTO = [
  ["canalContacto", "por dónde llegó"],
  ["nombre", "el nombre del prospecto"],
  ["ciudad", "la ciudad"],
  ["estado", "el estado"],
  ["sucursal", "la sucursal que lo va a atender"],
] as const satisfies readonly (readonly [keyof Prospecto, string])[];

/** Quién está capturando. Decide dos campos más: el agente y la prioridad.
 *
 *  BRECHA DECLARADA: el ERP distingue por clave de puesto (01, 03, 04, 05, 23,
 *  24) y ese catálogo no está en `datos-reales/`. Aquí se nombran los tres
 *  papeles que sí se pueden distinguir sin inventar claves. */
export type QuienCaptura = "mostrador" | "mercadotecnia" | "callCenter";

export type ContextoProspecto = {
  quienCaptura: QuienCaptura;
  /** Si en esta captura se va a agendar visita. Enciende la regla de contacto. */
  conVisita: boolean;
};

export const CONTEXTO_MOSTRADOR: ContextoProspecto = {
  quienCaptura: "mostrador",
  conVisita: false,
};

/** El agente responsable solo se exige a quien captura en mostrador. A
 *  mercadotecnia y call center ni se les muestra el campo
 *  (`UscProspectosEdit.cs:100-107`). */
export const exigeAgente = (quien: QuienCaptura): boolean => quien === "mostrador";

/** La prioridad es el espejo: solo la capturan mercadotecnia y call center
 *  (`UscProspectosEdit.cs:85-88`). */
export const exigePrioridad = (quien: QuienCaptura): boolean => quien !== "mostrador";

/** Un prospecto al que se le va a agendar visita necesita AL MENOS UNO de los
 *  tres datos de contacto. El ERP no pide los tres; pide que haya por dónde
 *  localizarlo. Literal de `UscProspectosEdit.cs:272-277`. */
export const tieneComoLocalizarlo = (p: Prospecto): boolean =>
  !vacio(p.telefono) || !vacio(p.celular) || !vacio(p.correo);

/** Qué le falta al prospecto para que el ERP lo acepte.
 *
 * Se devuelve la lista COMPLETA, no el primer faltante: el ERP marca todos los
 * campos de un jalón y quien captura arregla todo de una vez. */
export function faltaParaProspecto(
  p: Prospecto,
  ctx: ContextoProspecto = CONTEXTO_MOSTRADOR,
): Falta[] {
  const out: Falta[] = [];

  for (const [campo, que] of CAMPOS_PROSPECTO) {
    if (vacio(p[campo] as string)) out.push({ campo, que });
  }

  if (exigeAgente(ctx.quienCaptura) && vacio(p.agente))
    out.push({ campo: "agente", que: "quién le va a dar seguimiento" });

  if (exigePrioridad(ctx.quienCaptura) && vacio(p.prioridad))
    out.push({ campo: "prioridad", que: "qué tan urgente es" });

  if (ctx.conVisita && !tieneComoLocalizarlo(p))
    out.push({ campo: "contacto", que: "un teléfono, un celular o un correo" });

  // El C.P. es opcional; pero si se escribe, tiene que ser un C.P.
  if (!vacio(p.codigoPostal) && !CP_VALIDO(p.codigoPostal))
    out.push({ campo: "codigoPostal", que: "un código postal de cinco dígitos" });

  return out;
}

export function motivoProspecto(faltan: readonly Falta[]): string {
  if (faltan.length === 0) return "";
  const lista = faltan.map((f) => f.que);
  const ultimo = lista.pop()!;
  const texto = lista.length > 0 ? `${lista.join(", ")} y ${ultimo}` : ultimo;
  return `Para registrar el prospecto falta ${texto}. Sin registro nadie le da seguimiento y la cotización se queda sin dueño.`;
}

/** Un prospecto existe cuando el ERP ya le dio ID. Antes de eso es una captura
 *  en pantalla, y cotizar a su nombre no engancha nada. */
export const prospectoRegistrado = (p: Prospecto): boolean => p.id > 0;

/** Las líneas de interés se guardan y se leen concatenadas con "; ".
 *  `UscProspectosEdit.cs:420-433`. Se limpia y se descartan las vacías: el
 *  editor del ERP deja separadores sueltos. */
export const lineasATexto = (lineas: readonly string[]): string =>
  lineas
    .map((x) => x.trim())
    .filter((x) => x !== "")
    .join("; ");

export const textoALineas = (texto: string): string[] =>
  texto
    .split(";")
    .map((x) => x.trim())
    .filter((x) => x !== "");

/* ── El ciclo de la visita ─────────────────────────────────────────────────── */

/** Las tres fechas que decide el ciclo. `null` = todavía no pasó. */
export type Visita = { agendada: string | null; realizada: string | null };

export type AccionesVisita = {
  puedeAgendar: boolean;
  puedeReagendar: boolean;
  puedeRegistrar: boolean;
};

/** Agendar solo si no hay nada; reagendar y registrar solo si hay cita y
 *  todavía no se visitó. Una vez visitado no se vuelve a agendar.
 *  Literal de `UscProspectos.cs:262-269`. */
export function accionesVisita(v: Visita): AccionesVisita {
  const sinVisitar = v.realizada === null;
  return {
    puedeAgendar: v.agendada === null && sinVisitar,
    puedeReagendar: v.agendada !== null && sinVisitar,
    puedeRegistrar: v.agendada !== null && sinVisitar,
  };
}

/* ── Marcar perdido ────────────────────────────────────────────────────────── */

export type Perdido = { motivo: string; descripcion: string };

/** El ERP exige motivo de catálogo Y descripción escrita, los dos
 *  (`UscPerdido.cs:234-235`). Cerrar un prospecto sin decir por qué deja el
 *  embudo sin la única cifra que sirve para corregir algo. */
export function faltaParaPerdido(p: Perdido): Falta[] {
  const out: Falta[] = [];
  if (vacio(p.motivo)) out.push({ campo: "motivo", que: "el motivo por el que se perdió" });
  if (vacio(p.descripcion)) out.push({ campo: "descripcion", que: "qué fue lo que pasó" });
  return out;
}

/* ── Cotizar al prospecto ──────────────────────────────────────────────────── */

/** Un prospecto se cotiza UNA sola vez. `UscProspectos.cs:280` y `:828`. */
export const puedeCotizarProspecto = (folioCotizacion: string): boolean =>
  vacio(folioCotizacion);

export function motivoNoCotizar(folioCotizacion: string): string {
  if (puedeCotizarProspecto(folioCotizacion)) return "";
  return `Este prospecto ya tiene la cotización ${folioCotizacion.trim()}. Ábrela en lugar de hacer otra: así el precio que se le dio sigue siendo uno solo.`;
}

/* ════════════════════════════════════════════════════════════════════════════
 * 2. DE PROSPECTO A CLIENTE
 * ════════════════════════════════════════════════════════════════════════════ */

/** Lo que el cliente nuevo hereda del prospecto.
 *
 * El ERP hereda nombre, RFC, correos, calle, ciudad, municipio, estado, C.P. y
 * los dos teléfonos (`EditorClientes.cs:221-255`).
 *
 * AQUÍ SE HEREDAN DOS COSAS MÁS, A PROPÓSITO: la colonia y el contacto. El ERP
 * las escribe vacías (`:240` y `:244`) aunque el prospecto las traiga
 * capturadas. En mostrador eso significa volver a preguntar la colonia con el
 * cliente enfrente, o una factura con la dirección incompleta. No se copia el
 * defecto: se copia el dato. */
export type HerenciaCliente = {
  nombre: string;
  rfc: string;
  correo1: string;
  calle: string;
  colonia: string;
  ciudad: string;
  estado: string;
  codigoPostal: string;
  telefono1: string;
  telefono2: string;
  contacto: string;
  sucursal: string;
  vendedor: string;
};

export function datosQueHeredaElCliente(p: Prospecto): HerenciaCliente {
  return {
    nombre: p.nombre.trim(),
    rfc: p.rfc.trim().toUpperCase(),
    correo1: p.correo.trim(),
    calle: p.direccion.trim(),
    colonia: p.colonia.trim(),
    ciudad: p.ciudad.trim(),
    estado: p.estado.trim(),
    codigoPostal: p.codigoPostal.trim(),
    telefono1: p.telefono.trim(),
    telefono2: p.celular.trim(),
    contacto: p.contacto.trim(),
    sucursal: p.sucursal.trim(),
    vendedor: p.agente.trim(),
  };
}

/** Uso de CFDI y Régimen Fiscal que el ERP pre-carga al convertir
 *  (`EditorClientes.cs:236` y `:251`). Están aquí para poder AVISAR de ellos,
 *  no para escribirlos en silencio. */
export const USO_CFDI_CONVERSION = "S01";
export const REGIMEN_CONVERSION = "616";

/** Lo que hay que decirle a quien está convirtiendo, antes de guardar.
 *
 * Los dos avisos son dinero:
 *   · S01 y 616 son las claves de "sin efectos fiscales" y "sin obligaciones
 *     fiscales". El cliente nace sin poder recibir una factura con efectos, y
 *     eso se descubre el día que la pide.
 *   · Un prospecto sin RFC no puede facturar, y el alta de cliente sí exige RFC.
 *     Mejor pedirlo ahora, que la persona está enfrente. */
export function avisosDeConversion(p: Prospecto): string[] {
  const out: string[] = [];

  out.push(
    `Revisa el régimen fiscal y el uso de CFDI antes de guardar: el sistema los deja en ${REGIMEN_CONVERSION} y ${USO_CFDI_CONVERSION}, que significan "sin efectos fiscales". Así no va a poder facturar.`,
  );

  if (vacio(p.rfc))
    out.push("Este prospecto no trae RFC. El alta de cliente lo exige: pídeselo ahora.");

  if (vacio(p.colonia))
    out.push("Falta la colonia. Sin ella la guía viaja incompleta y la paquetería no adivina.");

  return out;
}

/* ════════════════════════════════════════════════════════════════════════════
 * 3. LA DIRECCIÓN DEL CLIENTE  ·  Unitam.UI/Domicilios
 * ════════════════════════════════════════════════════════════════════════════ */

/* Esta es la pantalla que cuelga de `UscClientesEdit.cs:547`: la libreta de
 * direcciones de la ficha del cliente. NO es el destino de la guía de
 * paquetería, que es otro módulo con otros campos y vive en
 * `@/lib/cliente-alta`. Los dos existen en el ERP y no son el mismo. */

export type DireccionCliente = {
  /** El apodo del destino. Máximo 15 caracteres y no se puede cambiar después. */
  alias: string;
  /** "Calle y Núm." en UNA línea: el ERP no separa exterior de interior aquí. */
  calle: string;
  colonia: string;
  /** Opcional. */
  municipio: string;
  ciudad: string;
  estado: string;
  codigoPostal: string;
  pais: string;
  telefono1: string;
  /** Opcional. */
  telefono2: string;
  /** Opcional. */
  contacto: string;
  /** Opcional. */
  fax: string;
};

/** El país se pre-llena así y además es obligatorio
 *  (`UscDireccionEdit.cs:35` y `:106-110`). */
export const PAIS_POR_DEFECTO = "MEXICO";

/** Tope del alias. `UscDireccionEdit.Designer.cs:402`. */
export const MAX_ALIAS = 15;

/** El alias de la dirección fiscal del cliente. No se edita desde la libreta:
 *  se corrige en los datos del cliente, para que los dos digan lo mismo. */
export const ALIAS_PRINCIPAL = "PRINCIPAL";

export const DIRECCION_CLIENTE_VACIA: DireccionCliente = {
  alias: "",
  calle: "",
  colonia: "",
  municipio: "",
  ciudad: "",
  estado: "",
  codigoPostal: "",
  pais: PAIS_POR_DEFECTO,
  telefono1: "",
  telefono2: "",
  contacto: "",
  fax: "",
};

/** Los ocho campos que exige `ValidateControlData` en `UscDireccionEdit.cs:59-112`,
 *  en el mismo orden en que los revisa. Municipio, teléfono 2, contacto y fax
 *  quedan fuera a propósito: la pantalla los pinta y no los valida. */
export const CAMPOS_DIRECCION_CLIENTE = [
  ["alias", "un nombre corto para este destino"],
  ["telefono1", "un teléfono de contacto"],
  ["calle", "la calle y el número"],
  ["colonia", "la colonia"],
  ["ciudad", "la ciudad"],
  ["estado", "el estado"],
  ["codigoPostal", "el código postal"],
  ["pais", "el país"],
] as const satisfies readonly (readonly [keyof DireccionCliente, string])[];

export const aliasValido = (alias: string): boolean => {
  const a = alias.trim();
  return a.length > 0 && a.length <= MAX_ALIAS;
};

/** El alias solo se captura al crear. Una vez guardado es la llave con la que
 *  el pedido, la guía y la factura apuntan a ese destino
 *  (`UscDireccionEdit.cs:55`). */
export const puedeEditarAlias = (esNueva: boolean): boolean => esNueva;

/** La dirección PRINCIPAL no se toca desde la libreta.
 *  `UscClientesEdit.cs:604-618`. */
export const puedeEditarDireccion = (alias: string): boolean =>
  alias.trim().toUpperCase() !== ALIAS_PRINCIPAL;

export function faltaDireccionCliente(d: DireccionCliente): Falta[] {
  const out: Falta[] = [];

  for (const [campo, que] of CAMPOS_DIRECCION_CLIENTE) {
    if (vacio(d[campo])) out.push({ campo, que });
  }

  if (!vacio(d.alias) && !aliasValido(d.alias))
    out.push({
      campo: "alias",
      que: `un nombre corto de ${MAX_ALIAS} letras o menos`,
    });

  if (!vacio(d.codigoPostal) && !CP_VALIDO(d.codigoPostal))
    out.push({ campo: "codigoPostal", que: "un código postal de cinco dígitos" });

  return out;
}

export function motivoDireccionCliente(faltan: readonly Falta[]): string {
  if (faltan.length === 0) return "";
  const lista = faltan.map((f) => f.que);
  const ultimo = lista.pop()!;
  const texto = lista.length > 0 ? `${lista.join(", ")} y ${ultimo}` : ultimo;
  return `Para guardar este destino falta ${texto}. Un destino incompleto manda la caja a un lugar que no existe.`;
}

/* ── El IVA lo pone la sucursal, no el código postal ───────────────────────── */

/* `EditorDireccionCliente.cs:53 — item.IVA = this.Sucursal.TaxSchid;`
 *
 * El destino se graba con el esquema fiscal de la TIENDA que lo capturó. Es la
 * confirmación, desde el lado del domicilio, de que el IVA no es 16 % fijo.
 *
 * BRECHA DECLARADA: la tabla de esquema fiscal por sucursal y su tasa no está
 * en `datos-reales/`. Esta función no inventa la tasa: dice de dónde sale, para
 * que quien arme la pantalla no la busque en el C.P. */
export const ivaDelDestinoSaleDe = (sucursal: string): string => sucursal.trim();

/* ── La etiqueta de la paquetería ──────────────────────────────────────────── */

export type LineasEtiqueta = {
  linea1: string;
  linea2: string;
  /** true cuando la dirección no cupo y el ERP la habría recortado en silencio. */
  recortada: boolean;
};

/** Parte la dirección en las dos líneas de la etiqueta.
 *
 * Literal de `Domicilio.cs:27-60`: primero recorta todo lo que pase de
 * `max1 + max2`, luego corta en el último espacio si ese espacio cae antes del
 * tope de la primera línea, y si no, corta a la mitad de la palabra.
 *
 * LA DIFERENCIA CON EL ERP ES EL TERCER CAMPO. Allá el recorte es silencioso:
 * la etiqueta que se pega en la caja ya no dice lo que se capturó y nadie se
 * entera hasta que la caja regresa. Aquí el recorte se devuelve marcado para
 * que la pantalla lo pueda decir antes de imprimir.
 *
 * BRECHA DECLARADA: `max1` y `max2` los pone quien imprime y cambian por
 * paquetería. No están en `datos-reales/`; por eso son parámetros y no
 * constantes. */
export function partirDireccionParaEtiqueta(
  direccion: string,
  max1: number,
  max2: number,
): LineasEtiqueta {
  let texto = direccion.trim();
  const recortada = texto.length > max1 + max2;
  if (recortada) texto = texto.slice(0, max1 + max2);

  if (texto.length <= max1) return { linea1: texto, linea2: "", recortada };

  const ultimoEspacio = texto.lastIndexOf(" ");
  let linea1: string;
  let linea2: string;

  if (ultimoEspacio > -1 && ultimoEspacio < max1) {
    linea1 = texto.slice(0, ultimoEspacio).trim();
    linea2 = texto.slice(ultimoEspacio).trim();
  } else {
    linea1 = texto.slice(0, max1).trim();
    linea2 = texto.slice(max1).trim();
  }

  if (linea2.length > max2) linea2 = linea2.slice(0, max2);

  return { linea1, linea2, recortada };
}

/** La colonia de la etiqueta siempre sale con "COL " adelante, y primero se le
 *  quita el "COL " o "COL. " que ya traiga capturado. Si no, salen dos.
 *  `Domicilio.cs:77-90`. */
export function coloniaParaEtiqueta(colonia: string): string {
  const col = colonia.trim();
  if (col === "") return "";
  const arriba = col.toUpperCase();
  if (arriba.startsWith("COL. ")) return `COL ${col.slice(5).trim()}`;
  if (arriba.startsWith("COL ")) return `COL ${col.slice(4).trim()}`;
  return `COL ${col}`;
}

/** El C.P. de la etiqueta va a cinco dígitos con ceros a la izquierda, y se
 *  omite cuando es cero. `Domicilio.cs:92-95`. */
export function cpParaEtiqueta(codigoPostal: string): string {
  const n = Number(String(codigoPostal).trim());
  if (!Number.isFinite(n) || n <= 0) return "";
  return `C.P. ${String(Math.trunc(n)).padStart(5, "0")}.`;
}

/* ════════════════════════════════════════════════════════════════════════════
 * 4. LA BÚSQUEDA DE ARTÍCULO  ·  Unitam.UI/ConsultaArticulo
 * ════════════════════════════════════════════════════════════════════════════ */

/** Modelo + color. Es la llave de la foto y la que agrupa las tallas. */
export const LARGO_MODELO = 13;

/** Modelo + talla. El SKU completo del ERP. */
export const LARGO_SKU_TALLA = 15;

export type SkuPartido = { modelo: string; talla: string };

/** Parte el SKU por posición, como el ERP: `Substring(0, 13)` y `Substring(13)`.
 *  `UscConsultaArticulo.cs:149-154` y `:310`.
 *
 *  Devuelve `null` cuando el texto no mide 15: no se adivina la talla de un SKU
 *  incompleto. Un SKU de 13 es un modelo sin talla, y eso no es un artículo
 *  vendible todavía. */
export function partirSku(sku: string): SkuPartido | null {
  const s = sku.trim().toUpperCase();
  if (s.length !== LARGO_SKU_TALLA) return null;
  return { modelo: s.slice(0, LARGO_MODELO), talla: s.slice(LARGO_MODELO) };
}

export const esSkuCompleto = (sku: string): boolean => partirSku(sku) !== null;

export const armarSku = (modelo: string, talla: string): string =>
  `${modelo.trim().toUpperCase()}${talla.trim().toUpperCase()}`;

/** El nombre del archivo de foto: los 13 del modelo y `.jpg`, y solo si mide
 *  exactamente 13. Una talla no tiene foto propia.
 *  `UscConsultaArticulo.cs:394-409`. */
export function archivoFotoDe(sku: string): string | null {
  const s = sku.trim().toUpperCase();
  if (s.length === LARGO_SKU_TALLA) return `${s.slice(0, LARGO_MODELO)}.jpg`;
  if (s.length === LARGO_MODELO) return `${s}.jpg`;
  return null;
}

/* ── Lo que se puede tomar de tienda ───────────────────────────────────────── */

/** Una talla de la rejilla de consulta. `existenciaTienda: null` = no lo sabemos
 *  (no hay feed de inventario; ver `@/lib/existencia`). */
export type TallaEnTienda = {
  talla: string;
  existenciaTienda: number | null;
  /** Lo que ya se capturó de esa misma talla en la pantalla. */
  yaCapturado: number;
  /** Tipo de artículo del ERP. Los de tipo 5 no tienen tope. */
  tipo: number | null;
};

/** El tipo de artículo que el ERP exenta del tope de existencia.
 *  `UscConsultaArticulo.cs:299 — if (item.Tipo != 5)`.
 *
 *  BRECHA DECLARADA: el catálogo de tipos de artículo vive en
 *  `Unitam.Core/Articulos`, que no está descargado. Sabemos que el 5 se exenta y
 *  que el 2 se pinta en rojo; no sabemos cómo se llaman. */
export const TIPO_SIN_TOPE = 5;

/** El campo de cantidad ni siquiera abre cuando no hay existencia en tienda: el
 *  ERP cancela el editor antes de mostrarlo (`UscConsultaArticulo.cs:282-285`).
 *  No es una validación al guardar; es una puerta cerrada.
 *
 *  Con existencia desconocida se deja capturar: bloquear por falta de feed
 *  dejaría la plataforma inservible. Queda marcado en `@/lib/existencia`. */
export function puedeCapturarDeTienda(t: TallaEnTienda): boolean {
  if (t.tipo === TIPO_SIN_TOPE) return true;
  if (t.existenciaTienda === null) return true;
  return t.existenciaTienda > 0;
}

/** Qué le falta a la cantidad capturada para que el ERP la acepte.
 *
 * Dos topes, no uno (`UscConsultaArticulo.cs:299-315`):
 *   1. la cantidad de este renglón no puede pasar lo disponible en tienda;
 *   2. la SUMA de lo capturado para esa misma talla tampoco.
 *
 * El segundo es el que atrapa el caso real: tres renglones de 4 piezas cada uno
 * sobre una talla que tiene 10. Cada renglón pasa solo; los tres juntos no. */
export function faltaCantidadEnTienda(t: TallaEnTienda, cantidad: number): Falta[] {
  const out: Falta[] = [];
  if (cantidad <= 0) return out;
  if (t.tipo === TIPO_SIN_TOPE) return out;
  if (t.existenciaTienda === null) return out;

  if (cantidad > t.existenciaTienda) {
    out.push({
      campo: "cantidad",
      que: `en tienda hay ${t.existenciaTienda} de la talla ${t.talla}`,
    });
    return out;
  }

  if (t.yaCapturado + cantidad > t.existenciaTienda) {
    out.push({
      campo: "cantidad",
      que: `ya llevas ${t.yaCapturado} de la talla ${t.talla} y en tienda hay ${t.existenciaTienda}`,
    });
  }

  return out;
}

export function motivoCantidadEnTienda(faltan: readonly Falta[]): string {
  if (faltan.length === 0) return "";
  return `No alcanza: ${faltan[0]!.que}. Lo demás hay que pedirlo a almacén.`;
}
