import { claveDelEncabezado } from "@/lib/clave-cliente";
import { altaDelClienteNuevo, type ClienteDeLaSolicitud } from "@/lib/erp/pedido-pv/alta-cliente";

/* CLIENTE NUEVO: EL NOMBRE AL FINAL (comentario 14 de sucursal, 2026-12-21).
 *
 * El cliente nuevo arranca directo al catálogo y sus datos se piden en UNA
 * pantalla —«¿A nombre de quién?»— justo antes del resumen. Aquí vive lo puro:
 * qué le falta al alta (la misma verdad de `altaDelClienteNuevo`, que es lo que
 * exige `spu_GuardaCliente`), y la búsqueda de duplicados por nombre. */

export const TITULO_A_NOMBRE_DE_QUIEN = "¿A nombre de quién?";

type ClienteDelEncabezado = {
  cliente: string;
  clienteClave: string;
  registrado: boolean;
  rfc: string;
  regimenFiscal: string;
  usoCfdi: string;
  correo: string;
  telefono: string;
};

export function clienteDeLaSolicitud(e: ClienteDelEncabezado): ClienteDeLaSolicitud {
  /* Un encabezado viejo (borrador de la V11) puede no traer algún campo: se
   * lee como vacío, nunca truena. La clave de un cliente nuevo es la BASE que
   * sale de su nombre —la misma que escribe «¿A nombre de quién?»—; el sufijo
   * libre lo pone el bridge contra el ERP, así que su falta no es un dato que
   * la colaboradora tenga que capturar. */
  const nombre = e.cliente ?? "";
  const clave = claveDelEncabezado(e);
  return {
    nombre,
    clave,
    registrado: e.registrado,
    rfc: e.rfc ?? "",
    regimenFiscal: e.regimenFiscal ?? "",
    usoCfdi: e.usoCfdi ?? "",
    correo: e.correo ?? "",
    telefono: e.telefono ?? "",
  };
}

/** Lo que le falta al cliente NUEVO para poder darse de alta. Vacío = completo
 *  (o es un cliente registrado, que no se da de alta). */
export function faltaDelClienteNuevo(e: ClienteDelEncabezado, codigoPostal: string): string[] {
  if (e.registrado) return [];
  return altaDelClienteNuevo(clienteDeLaSolicitud(e), codigoPostal).pendientes.map((p) => p.motivo);
}

/** ¿Esta alerta impide pasar de las prendas al cierre? Frena lo obligatorio de
 *  Cliente y Prendas (2026-10-14), MENOS el nombre de un cliente nuevo: ése se
 *  pide en «¿A nombre de quién?», que es la primera pantalla del cierre. Del
 *  2026-12-21 al 2026-12-30 frenaba también ahí y ningún cliente nuevo podía
 *  llegar a la pantalla donde se captura su nombre. Sin nombre no se levanta
 *  nada: lo exige esa pantalla y otra vez el cierre. */
export function frenaAntesDelCierre(
  a: { id: string; nivel: string; paso: string },
  registrado: boolean,
): boolean {
  if (a.nivel !== "bloquea" || (a.paso !== "cliente" && a.paso !== "prendas")) return false;
  return !(a.id === "cierre.cliente" && !registrado);
}

/** El motivo único del candado del cierre: lleva a «¿A nombre de quién?». */
export function motivoClienteNuevoIncompleto(faltas: readonly string[]): string {
  return `Faltan los datos del cliente nuevo: ${faltas.join(" ")} Captúralos en «${TITULO_A_NOMBRE_DE_QUIEN}».`;
}

/** El mensaje de mostrador cuando un pedido de cliente no registrado quedaría
 *  sin su alta (tablet y bridge dicen lo mismo). */
export const MOTIVO_SIN_ALTA_DEL_CLIENTE =
  "Este pedido es de un cliente que no está en el punto de venta y no trae sus datos para darlo de alta; no se mandó nada. Captura su nombre y su WhatsApp o correo en «¿A nombre de quién?» y vuelve a levantarlo.";

/** Un nombre para comparar: sin acentos, sin signos, en mayúsculas, un espacio. */
export function nombreNormalizado(nombre: string): string {
  return nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const soloDigitos = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "").slice(-10);

/** Posibles duplicados entre lo que contestó el ERP: mismo nombre normalizado
 *  (o uno contiene al otro con al menos dos palabras), o el mismo teléfono de
 *  diez dígitos cuando la fila lo trae. Los idénticos van primero. */
export function posiblesDuplicados<T extends { nombre: string; telefono?: string | null }>(
  nombre: string,
  telefono: string,
  filas: readonly T[],
  tope = 3,
): T[] {
  const n = nombreNormalizado(nombre);
  const t = soloDigitos(telefono);
  const varias = n.split(" ").length >= 2;
  const puntos = (f: T): number => {
    const fn = nombreNormalizado(f.nombre);
    if (t.length === 10 && soloDigitos(f.telefono) === t) return 3;
    if (!n || !fn) return 0;
    if (fn === n) return 2;
    if (varias && (fn.startsWith(`${n} `) || n.startsWith(`${fn} `))) return 1;
    return 0;
  };
  return filas
    .map((f) => ({ f, p: puntos(f) }))
    .filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p)
    .slice(0, tope)
    .map((x) => x.f);
}

/** Reescribe la clave del cliente en TODO el JSON del pedido (general,
 *  pvpedidos, logotipos…): la que el ERP dejó libre al dar de alta. Sólo toca
 *  las llaves `cve_cte` que traían la clave propuesta. */
export function conClaveDelCliente<T>(json: T, propuesta: string, final: string): T {
  const de = propuesta.trim().toUpperCase();
  if (de === final.trim().toUpperCase()) return json;
  const andar = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(andar);
    if (v && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v as Record<string, unknown>))
        out[k] =
          k === "cve_cte" && typeof x === "string" && x.trim().toUpperCase() === de
            ? final
            : andar(x);
      return out;
    }
    return v;
  };
  return andar(json) as T;
}

/** La clave con que se le pueden pedir COSAS DEL CLIENTE al ERP (sus
 *  logotipos, las posiciones que ya bordó): sólo la de un cliente que el ERP
 *  ya conoce. La de un cliente nuevo es una base PROPUESTA —la definitiva la
 *  asigna el bridge al darlo de alta— y puede coincidir con la de otro cliente:
 *  consultarla enseñaría los logotipos de ese otro. No es el candado que
 *  `reglas-logos-uniformes` prohíbe (la búsqueda de logotipos por NOMBRE sigue
 *  sin depender de por dónde se capturó al cliente): aquí lo que se cuida es
 *  de quién es la clave. Puro. */
export function claveComprobadaDelCliente(e: {
  registrado: boolean;
  clienteClave: string;
}): string | null {
  if (!e.registrado) return null;
  return e.clienteClave.trim() || null;
}
