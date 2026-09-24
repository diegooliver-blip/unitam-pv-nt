import { CP_VALIDO, esMostrador, personaDeRfc } from "@/lib/sat";
import { motivoClave, revisarClave } from "@/lib/clave-cliente";

/* El alta del cliente · módulo Clientes del ERP (leído el 2026-09-11).
 *
 * En mostrador el cliente no es una ficha: es el gancho del que cuelga todo lo
 * demás. Sus logotipos, sus pedidos, su historial y su factura se guardan
 * contra su CLAVE. Si el cliente no entra al ERP, el pedido que se acaba de
 * levantar no tiene dónde colgarse, y lo que en la tablet se veía terminado se
 * vuelve una recaptura a mano cuando ya no está la persona para preguntarle el
 * RFC.
 *
 * Por eso el ERP no guarda un cliente a medias: `ValidateControlData` pinta de
 * rojo TODOS los campos que faltan en una sola pasada y no deja continuar
 * (`Unitam.UI/Clientes/UscClientesEdit.cs:408-479`). Este módulo hace lo mismo,
 * en el mismo orden, para que lo que la plataforma acepte sea exactamente lo
 * que el ERP va a aceptar después.
 *
 * LO QUE YA VIVE EN OTRO LADO Y AQUÍ SOLO SE REFERENCIA, para no tener dos
 * versiones de la misma regla:
 *   · Formato y unicidad de la clave → `@/lib/clave-cliente`.
 *   · Forma del RFC por tipo de persona y RFC genérico de mostrador → `@/lib/sat`.
 */

/* ── 1. Lo que el ERP no perdona al guardar ──────────────────────────────── */

export type BorradorCliente = {
  /** Su identidad en el ERP. Formato y duplicados: `@/lib/clave-cliente`. */
  clave: string;
  nombre: string;
  nombreCorto: string;
  rfc: string;
  telefono1: string;
  telefono2: string;
  fax: string;
  correo1: string;
  correo2: string;
  /** Clave del agente que lo atiende. En el ERP es un combo, no texto libre. */
  vendedor: string;
  regimenFiscal: string;
  usoCfdi: string;
  calle: string;
  colonia: string;
  ciudad: string;
  municipio: string;
  estado: string;
  pais: string;
  codigoPostal: string;
  contacto: string;
  listaPrecio: string;
  categoria: string;
  observaciones: string;
  /** Sucursal a la que queda pegado el cliente. */
  sucursal: string;
  /** Id de la dirección principal. El ERP siempre escribe "PRINCIPAL". */
  idDireccion: string;
  /** La constancia ya cargada, o null. */
  constancia: ArchivoConstancia | null;
};

export type FaltaAlta = { campo: keyof BorradorCliente; que: string };

/** Los ocho campos que el ERP exige, en el mismo orden en que los revisa
 *  `UscClientesEdit.cs:412-476`. El texto de la derecha es lo que se le dice a
 *  quien está capturando, no el nombre del campo. */
export const CAMPOS_OBLIGATORIOS = [
  ["clave", "la clave con la que queda registrado"],
  ["nombre", "el nombre completo, tal como va a salir en la factura"],
  ["rfc", "el RFC"],
  ["telefono1", "un teléfono para localizarlo"],
  ["usoCfdi", "el uso de CFDI"],
  ["vendedor", "quién lo va a atender"],
  ["regimenFiscal", "el régimen fiscal"],
  ["codigoPostal", "el código postal"],
] as const satisfies readonly (readonly [keyof BorradorCliente, string])[];

/** Qué le falta al cliente para que el ERP lo acepte.
 *
 * Se devuelve la lista COMPLETA, no el primer faltante: el ERP marca todos los
 * campos de un jalón y quien captura arregla todo de una vez en lugar de
 * descubrir un campo nuevo cada vez que presiona Guardar.
 *
 * `clavesExistentes` es el índice de claves ya usadas. Se pasa como parámetro
 * —igual que en `@/lib/clave-cliente`— para no arrastrar 4 329 clientes cada
 * vez que se quiere revisar un nombre. */
export function faltaParaAlta(
  b: BorradorCliente,
  clavesExistentes: readonly string[] = [],
): FaltaAlta[] {
  const out: FaltaAlta[] = [];
  for (const [campo, que] of CAMPOS_OBLIGATORIOS) {
    if (!String(b[campo] ?? "").trim()) out.push({ campo, que });
  }

  /* La clave además tiene que ser una clave válida y no estar usada. Las dos
   * reglas ya viven en clave-cliente.ts; aquí solo se traen al mismo mensaje
   * para que quien captura no las reciba por separado. */
  if (String(b.clave ?? "").trim()) {
    const estado = revisarClave(b.clave, clavesExistentes);
    if (estado !== "ok") out.push({ campo: "clave", que: motivoClave(estado, b.clave) });
  }

  /* El CP sí se revisa de forma: el ERP solo mira que no esté vacío y su campo
   * admite seis caracteres, pero en México no hay códigos postales de seis
   * dígitos. Ver LARGOS.codigoPostal más abajo. */
  if (String(b.codigoPostal ?? "").trim() && !CP_VALIDO(b.codigoPostal)) {
    out.push({ campo: "codigoPostal", que: "un código postal de cinco dígitos" });
  }

  return out;
}

export function motivoAlta(faltan: readonly FaltaAlta[]): string {
  if (faltan.length === 0) return "";
  const lista = faltan.map((f) => f.que);
  const ultimo = lista.pop()!;
  const texto = lista.length > 0 ? `${lista.join(", ")} y ${ultimo}` : ultimo;
  return `Para dar de alta al cliente falta ${texto}. Sin eso el cliente no entra al sistema, y el pedido que estás levantando se queda sin dónde colgarse.`;
}

/* ── 2. Lo que cabe en cada campo ────────────────────────────────────────── */

/* Largos del ERP, tomados de los controles mismos
 * (`UscClientesEdit.Designer.cs`: uiId :597, uiNombre :586, uiNombreCorto :576,
 * uiRFC :566, uiCodigoPostal :775, uiFax :409).
 *
 * El código postal es el caso raro: el campo del ERP admite SEIS caracteres y
 * ningún código postal mexicano tiene seis. Ese hueco de más no sirve para
 * nada salvo dejar pasar una errata que después se va en la factura. Aquí se
 * conserva el 6 como verdad del ERP —para saber qué cabe del otro lado— pero
 * la validación real de forma es la de cinco dígitos de `@/lib/sat`. */
export const LARGOS = {
  clave: 15,
  nombre: 200,
  nombreCorto: 15,
  rfc: 13,
  codigoPostal: 6,
  fax: 21,
} as const;

export type CampoConLargo = keyof typeof LARGOS;

export const excedeLargo = (campo: CampoConLargo, valor: string): boolean =>
  valor.length > LARGOS[campo];

/** Recorta a lo que el ERP puede guardar. Recortar en silencio es peor que no
 *  dejar escribir: se usa para topar el campo mientras se teclea, no para
 *  arreglar por detrás algo que ya se capturó. */
export const recortar = (campo: CampoConLargo, valor: string): string =>
  valor.slice(0, LARGOS[campo]);

/* El fax del ERP trae máscara `[A-ZÑ&]{21}` —mayúsculas, la Ñ y el ampersand—,
 * y el control está oculto (`uiFax.Visible = false`, Designer :413). O sea: es
 * un campo muerto que sigue vivo en la base. Se deja la regla escrita porque el
 * dato viaja al ERP, pero no se le pide a nadie en mostrador. */
export const faxValido = (v: string): boolean => /^[A-ZÑ&]{0,21}$/.test(v.trim());

/* ── 3. El tipo de cliente se lee del RFC, no se pregunta ────────────────── */

/* `UscClientesEdit.cs:204-215`: al abrir un cliente ya existente el ERP no
 * guarda en ningún lado si es física, moral o mostrador — lo deduce del RFC.
 * Es una pregunta menos en el mostrador y una forma menos de equivocarse.
 * El orden importa: XAXX010101000 mide 13, así que mostrador se revisa PRIMERO
 * o todo cliente de mostrador se leería como persona física. */

export type TipoCliente = "mostrador" | "fisica" | "moral" | null;

export function tipoPorRfc(rfc: string): TipoCliente {
  if (esMostrador(rfc)) return "mostrador";
  return personaDeRfc(rfc);
}

export function nombreTipoCliente(t: TipoCliente): string {
  if (t === "mostrador") return "Venta de mostrador";
  if (t === "fisica") return "Persona física";
  if (t === "moral") return "Persona moral";
  return "";
}

/* ── 4. El cliente pertenece a una sucursal ──────────────────────────────── */

/* `UscClientesEdit.cs:191-194`: si el cliente que se abrió no es de la sucursal
 * en la que estás, el ERP apaga Guardar. No es celo administrativo: cada
 * sucursal le copia al cliente su esquema de IVA y sus cuentas contables
 * (`EditorClientes.cs:378-382`), así que editarlo desde otra sucursal cambia
 * datos fiscales que no son tuyos. Una tienda de frontera al 8 % y una del
 * centro al 16 % no pueden tocar la misma ficha.
 *
 * BRECHA DECLARADA — de qué sucursal es cada cliente.
 * El índice real que tenemos (`src/lib/clientes.ts`, 4 329 clientes) trae
 * nombre, RFC y clave. NO trae la sucursal de origen, y no está en
 * `datos-reales/`. Mientras no llegue, esta función no puede bloquear a nadie
 * —bloquear a ciegas sería inventarse el dato al revés— pero tampoco calla:
 * devuelve `sucursalDesconocida` para que la pantalla lo diga en voz alta. En
 * cuanto el ERP entregue la columna, la regla muerde sola. */

export type PermisoEdicion = {
  puedeGuardar: boolean;
  sucursalDesconocida: boolean;
  motivo: string;
};

export function permisoDeEdicion(
  esEdicion: boolean,
  sucursalDelCliente: string,
  sucursalEnSesion: string,
): PermisoEdicion {
  // Un cliente que se está dando de alta nace en la sucursal donde estás.
  if (!esEdicion) return { puedeGuardar: true, sucursalDesconocida: false, motivo: "" };

  const suya = String(sucursalDelCliente ?? "")
    .trim()
    .toUpperCase();
  const mia = String(sucursalEnSesion ?? "")
    .trim()
    .toUpperCase();

  if (!suya) {
    return {
      puedeGuardar: true,
      sucursalDesconocida: true,
      motivo:
        "No sabemos de qué sucursal es este cliente: ese dato todavía no llega del ERP. Si no es de esta tienda, lo que cambies aquí puede no corresponderle.",
    };
  }

  if (suya !== mia) {
    return {
      puedeGuardar: false,
      sucursalDesconocida: false,
      motivo: `Este cliente es de ${suya}. Desde ${mia} se puede consultar, pero no modificar: sus datos fiscales dependen de su sucursal.`,
    };
  }

  return { puedeGuardar: true, sucursalDesconocida: false, motivo: "" };
}

/* ── 5. Los destinos de envío ────────────────────────────────────────────── */

/* Dos reglas que se ven en la misma pestaña.
 *
 * (a) `UscClientesEdit.cs:517-526`: los botones de agregar y editar dirección
 *     están apagados mientras el cliente no esté guardado. Tiene que ser así:
 *     el destino se guarda ligado a la clave del cliente
 *     (`ClientesDestinosEnvioCRUDRepository.cs:25 — sp.Id_Cte = item.IdCliente`),
 *     y esa clave no existe todavía. Una dirección capturada antes de guardar
 *     se pierde sin avisar.
 *
 * (b) `UscClientesEdit.cs:604-618`: la dirección PRINCIPAL nunca se edita desde
 *     esta pestaña. Es la misma que se capturó en Datos Generales; si se
 *     pudiera editar en los dos lados, la ficha y el envío acabarían diciendo
 *     cosas distintas y la caja se va a la dirección vieja. */

export const ID_DIRECCION_PRINCIPAL = "PRINCIPAL";

export type DestinoEnvio = {
  /** 0 mientras no se ha guardado; el ERP lo asigna al insertar. */
  id: number;
  claveCliente: string;
  alias: string;
  celular: string;
  telefono: string;
  linea1: string;
  linea2: string;
  numExt: string;
  numInt: string;
  colonia: string;
  ciudad: string;
  estado: string;
  codigoPostal: string;
};

/** Los once datos que el ERP guarda de un destino, en el orden en que los
 *  escribe `ClientesDestinosEnvioCRUDRepository.cs:17-29`. Nada de esto se
 *  inventó: es la firma del procedimiento que recibe la dirección. */
export const CAMPOS_DESTINO = [
  "alias",
  "celular",
  "ciudad",
  "codigoPostal",
  "colonia",
  "linea1",
  "linea2",
  "numExt",
  "numInt",
  "estado",
  "telefono",
] as const satisfies readonly (keyof DestinoEnvio)[];

export const puedeAgregarDestino = (clienteGuardado: boolean): boolean => clienteGuardado;

export function puedeEditarDestino(clienteGuardado: boolean, idDireccion: string): boolean {
  if (!clienteGuardado) return false;
  return idDireccion.trim().toUpperCase() !== ID_DIRECCION_PRINCIPAL;
}

export function motivoDestinoBloqueado(clienteGuardado: boolean, idDireccion: string): string {
  if (!clienteGuardado)
    return "Primero guarda al cliente. Las direcciones de envío se cuelgan de su clave, y todavía no la tiene.";
  if (idDireccion.trim().toUpperCase() === ID_DIRECCION_PRINCIPAL)
    return "El domicilio principal se corrige en los datos del cliente, no aquí. Así los dos dicen lo mismo.";
  return "";
}

/** Un destino cuenta como guardado cuando ya trae folio y clave de cliente.
 *  Literal de `Unitam.Core/ClientesDestinosEnvio/DTO/ClienteDestino.cs:35`. */
export const destinoGuardado = (d: DestinoEnvio): boolean =>
  d.id !== 0 && d.claveCliente.trim() !== "";

/* El procedimiento que inserta el destino recibe el código postal como NÚMERO
 * (`Spu_PvuClientesDestinosEnvio_Ins.cs:114 — public int CodigoPostal`), no
 * como texto. Un CP que empieza con cero —01000 en la Ciudad de México, 06700,
 * 09000— se guarda como 1000 y la guía sale con un CP que no existe. Esta
 * función no arregla el ERP; lo señala, para que la pantalla lo advierta antes
 * de mandar la caja. */
export const cpPierdeCerosAlGuardar = (cp: string): boolean => /^0\d*$/.test(cp.trim());

/* ── 6. La constancia de situación fiscal ────────────────────────────────── */

/* `UscClientesEdit.cs:656-686`. Dos topes y una puerta:
 *   · Solo PDF (`Filter = "PDF Files (*.pdf)|*.pdf"`, :658).
 *   · Máximo 800 000 bytes (:667). Arriba de eso: "No se puede cargar un
 *     archivo tan grande".
 *   · Una vez cargada, el botón de cargar se apaga y solo queda Ver (:681-682).
 *
 * El tope no es capricho: la constancia viaja como blob dentro del registro del
 * cliente. La foto de la constancia que se toma con el celular pesa varias
 * veces eso, así que en mostrador el rechazo es el caso NORMAL, no el raro. Por
 * eso el mensaje tiene que decir qué hacer, no solo que no se pudo.
 *
 * La puerta de atrás también es real: F7 sobre el campo de Teléfono 2 vuelve a
 * encender el botón de cargar (:713-719). No está documentada en ninguna
 * pantalla; es el único modo de reemplazar una constancia mal subida. */

export const MAX_CONSTANCIA_BYTES = 800_000;

export type ArchivoConstancia = { nombre: string; bytes: number };

export type RechazoConstancia = { motivo: string };

export function revisarConstancia(a: ArchivoConstancia): RechazoConstancia | null {
  if (!/\.pdf$/i.test(a.nombre.trim())) {
    return {
      motivo:
        "La constancia se adjunta en PDF. Si la tienes en foto, descárgala del SAT: el sistema no acepta imágenes.",
    };
  }
  if (a.bytes > MAX_CONSTANCIA_BYTES) {
    return {
      motivo: `Ese archivo pesa ${(a.bytes / 1000).toFixed(0)} KB y el máximo son ${MAX_CONSTANCIA_BYTES / 1000} KB. Baja de nuevo la constancia desde el portal del SAT: la que viene de ahí sí cabe.`,
    };
  }
  return null;
}

export type BotonesConstancia = { puedeCargar: boolean; puedeVer: boolean };

/** Qué botones quedan vivos. `reabierta` es el F7 sobre Teléfono 2: la única
 *  forma que tiene el ERP de reemplazar una constancia ya subida. */
export function botonesConstancia(cargada: boolean, reabierta: boolean = false): BotonesConstancia {
  return { puedeCargar: !cargada || reabierta, puedeVer: cargada };
}

/* ── 7. Duplicar el cliente a otra sucursal ──────────────────────────────── */

/* `EditorClientes.cs:319-345`. Un cliente que ya existe en Ejército y ahora
 * también compra en Norte NO se recaptura: se duplica. Lo que lo identifica
 * ante el SAT viaja igual —nombre, RFC, régimen, uso de CFDI, lista de
 * precios, categoría, y hasta la constancia ya cargada— y lo que es de la otra
 * tienda se borra: correos, teléfonos, calle, colonia, C.P., contacto, fax y
 * observaciones.
 *
 * La clave se va vacía a propósito. Es el punto entero: en el ERP la clave es
 * única por sistema, así que el mismo cliente en dos sucursales son dos claves
 * distintas. Copiarla sería crear un choque garantizado.
 *
 * Ojo con lo que el ERP SÍ conserva aunque parezca dirección: ciudad, municipio,
 * estado y país se quedan. Es la parte del domicilio que no cambia porque el
 * cliente se mudó de tienda, no de ciudad. */

export function duplicarACliente(
  origen: BorradorCliente,
  sucursalDestino: string,
): BorradorCliente {
  return {
    ...origen,

    // Lo que identifica al cliente ante el SAT viaja tal cual.
    nombre: origen.nombre,
    nombreCorto: origen.nombreCorto,
    rfc: origen.rfc,
    regimenFiscal: origen.regimenFiscal,
    usoCfdi: origen.usoCfdi,
    listaPrecio: origen.listaPrecio,
    categoria: origen.categoria,
    constancia: origen.constancia,
    ciudad: origen.ciudad,
    municipio: origen.municipio,
    estado: origen.estado,
    pais: origen.pais,

    // La clave se captura nueva: es única por sistema.
    clave: "",

    // El contacto y el domicilio de calle son de la otra tienda.
    correo1: "",
    correo2: "",
    calle: "",
    colonia: "",
    contacto: "",
    telefono1: "",
    telefono2: "",
    fax: "",
    codigoPostal: "",
    observaciones: "",

    sucursal: sucursalDestino,
    idDireccion: ID_DIRECCION_PRINCIPAL,
  };
}

/* ── Lo que aquí NO se reimplementa ──────────────────────────────────────── */

/* Formato y unicidad de la clave. Ya están resueltas y probadas contra los
 * 4 329 clientes reales; se reexportan para que quien use este módulo no tenga
 * que importar de dos lados. */
export {
  claveValida,
  claveExiste,
  revisarClave,
  motivoClave,
  MAX_CLAVE,
} from "@/lib/clave-cliente";
export type { EstadoClave } from "@/lib/clave-cliente";
