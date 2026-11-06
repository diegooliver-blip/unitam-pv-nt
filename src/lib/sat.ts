/* Claves oficiales del SAT que de verdad se usan en mostrador.
 *
 * NO es el catálogo completo --ese llega del ERP y sigue declarado como
 * pendiente en MASTER-DATOS-REALES §8--, sino las claves que cubren los casos
 * reales de una tienda de uniformes. Cada régimen trae la persona a la que el
 * catálogo oficial lo permite, para no ofrecerle a un RFC de 12 caracteres un
 * régimen que solo aplica a personas físicas: el SAT rechazaría la factura.
 */

export type Persona = "fisica" | "moral";

export type Regimen = {
  clave: string;
  nombre: string;
  /** Personas a las que el catálogo oficial permite este régimen. */
  personas: readonly Persona[];
};

export const REGIMENES: readonly Regimen[] = [
  { clave: "601", nombre: "General de Ley Personas Morales", personas: ["moral"] },
  { clave: "603", nombre: "Personas Morales con Fines no Lucrativos", personas: ["moral"] },
  { clave: "605", nombre: "Sueldos y Salarios e Ingresos Asimilados", personas: ["fisica"] },
  { clave: "606", nombre: "Arrendamiento", personas: ["fisica"] },
  { clave: "612", nombre: "Actividades Empresariales y Profesionales", personas: ["fisica"] },
  { clave: "616", nombre: "Sin obligaciones fiscales", personas: ["fisica"] },
  { clave: "621", nombre: "Incorporación Fiscal", personas: ["fisica"] },
  { clave: "626", nombre: "Régimen Simplificado de Confianza", personas: ["fisica", "moral"] },
] as const;

export type UsoCfdi = { clave: string; nombre: string };

export const USOS_CFDI: readonly UsoCfdi[] = [
  { clave: "G01", nombre: "Adquisición de mercancías" },
  { clave: "G03", nombre: "Gastos en general" },
  { clave: "S01", nombre: "Sin efectos fiscales" },
  { clave: "P01", nombre: "Por definir" },
] as const;

/** Uniformes es compra de mercancía: G01 es el uso correcto en mostrador y se
 * ofrece preseleccionado. La trabajadora puede cambiarlo. */
export const USO_CFDI_DEFAULT = "G01 · Adquisición de mercancías";

export const etiqueta = (x: Regimen | UsoCfdi): string => `${x.clave} · ${x.nombre}`;

/** Texto que se guarda en el pedido, en el mismo formato que ya usaba el alta:
 * "clave · nombre". */
export const REGIMENES_SAT = REGIMENES.map(etiqueta);
export const USOS_CFDI_TEXTO = USOS_CFDI.map(etiqueta);

/** 12 caracteres es persona moral, 13 es persona física. Es la única forma de
 * saberlo sin preguntar, y evita una pregunta más en mostrador. */
export function personaDeRfc(rfc: string): Persona | null {
  const r = rfc.trim().toUpperCase();
  if (r.length === 12) return "moral";
  if (r.length === 13) return "fisica";
  return null;
}

export function nombrePersona(p: Persona | null): string {
  return p === "moral" ? "Persona moral" : p === "fisica" ? "Persona física" : "";
}

/** Estructura del RFC: 3 letras (moral) o 4 (física), fecha de 6 dígitos y
 * homoclave de 3. No valida contra el SAT --eso lo hace el ERP al timbrar--,
 * solo evita capturar algo que de entrada no puede ser un RFC. */
export function rfcValido(rfc: string): boolean {
  const r = rfc.trim().toUpperCase();
  return /^[A-ZÑ&]{3,4}\d{6}[A-Z\d]{2}[A-Z\d]$/.test(r) && (r.length === 12 || r.length === 13);
}

/** Los regímenes que el catálogo oficial permite para ese RFC. Sin RFC todavía,
 * se ofrecen todos. */
export function regimenesPara(rfc: string): readonly Regimen[] {
  const p = personaDeRfc(rfc);
  return p ? REGIMENES.filter((r) => r.personas.includes(p)) : REGIMENES;
}

/* RFC generico de venta de mostrador. El ERP lo escribe solo al marcar ese tipo
 * de cliente y exige que sea EXACTAMENTE este (Unitam.UI/Clientes/UscClientesEdit.cs,
 * leido el 2026-09-11). No es un RFC inventado: es el que publica el SAT para
 * operaciones con el publico en general. */
export const RFC_MOSTRADOR = "XAXX010101000";

export const esMostrador = (rfc: string): boolean => rfc.trim().toUpperCase() === RFC_MOSTRADOR;

/** ¿Este pedido se factura? `null` = falta preguntarlo (Diego, 2026-10-25:
 * «en ningún momento me preguntó si iba a facturar»). Lo contestado manda.
 * Sin respuesta, un cliente registrado queda en `null` —su RFC del ERP no dice
 * que HOY quiera factura—; uno nuevo se lee de su RFC, como en el alta, donde
 * el genérico de mostrador es el «no». */
export function facturaDe(e: {
  rfc: string;
  registrado: boolean;
  factura?: boolean | null | undefined;
}): boolean | null {
  if (typeof e.factura === "boolean") return e.factura;
  if (e.registrado) return null;
  return Boolean(e.rfc.trim()) && !esMostrador(e.rfc);
}

/* El correo del cliente no puede ser uno interno de UNITAM: el ERP rechaza
 * cualquiera que contenga "unitam" o "uniformesdetampico". La razon es
 * practica: ese correo es por donde se le manda al CLIENTE la autorizacion del
 * logotipo, y si apunta a la tienda nadie del otro lado lo contesta. */
export const correoInterno = (v: string): boolean => /unitam|uniformesdetampico/i.test(v);

export const CP_VALIDO = (cp: string): boolean => /^\d{5}$/.test(cp.trim());

/** Solo dígitos, máximo diez: lo que cabe en un número mexicano de WhatsApp. */
export const soloDigitos = (v: string): string => v.replace(/\D/g, "").slice(0, 10);

/** 8331234567 → 833 123 4567. Se muestra agrupado, se guarda en crudo. */
export function formatoTelefono(v: string): string {
  const d = soloDigitos(v);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)} ${d.slice(3)}`;
  return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`;
}

export const telefonoCompleto = (v: string): boolean => soloDigitos(v).length === 10;

/** Suficiente para no mandar el pedido a un correo que no existe por una errata
 * evidente. El correo es opcional: vacío también es válido. */
export const correoValido = (v: string): boolean =>
  v.trim() === "" || (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v.trim()) && !correoInterno(v));

/** El correo OBLIGATORIO del cliente nuevo (Diego, 2026-11-06: «NO lo deje
 * continuar si no agrega un correo electrónico, teléfono de contacto y
 * nombre»): escrito, con forma de correo y que no sea de UNITAM. */
export const correoCompleto = (v: string): boolean => v.trim() !== "" && correoValido(v);
