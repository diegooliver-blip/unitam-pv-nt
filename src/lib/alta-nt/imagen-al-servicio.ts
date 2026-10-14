import type { Pendiente } from "@/lib/erp/pedido-pv/tipos";

/* LA IMAGEN DEL LOGOTIPO NUEVO, DESPUÉS DE Usp_InsPedidoPv (Diego 2026-10-08).
 *
 * El SP da de alta el logotipo pero NO recibe la imagen. La imagen va aparte,
 * como en el ERP de escritorio: POST multipart al servicio PHP interno
 * `ServiciosPHP/SolicitudLogotipos.php` (`GuardaImagen`,
 * AccionesLogotipos.cs:132-163), con el NOMBRE que es la liga:
 * `<cve_logo>.jpg` en la carpeta de la sucursal. Desde aquí no se llega a la
 * red interna: va por el bridge, `POST /api/v1/logotipos/imagen`
 * (`bridge/logotipos-imagen.ts`).
 *
 * Secuencia:
 *   1. `Usp_InsPedidoPv` contesta con las claves de los logotipos nuevos
 *   2. `asignarClaves`: a cada `ref_logo` su `cve_logo`. Con el mapa del SP,
 *      directo. Sin mapa, SÓLO si hay un logo nuevo y una clave. Con 2+ logos
 *      y sin mapa completo: pendiente «sistemas», no se adivina (una imagen con
 *      la clave equivocada bordaría el logotipo de otro)
 *   3. `subirImagenes`: cada JPG elegido (`arteAlNtDe` → `imagenParaElNTDesde`)
 *      con su `cve_logo`; reintento, y si no entra, aviso visible.
 * Puro: el transporte entra como función (el servidor pasa el bridge). */

export const SERVICIO_DE_IMAGEN =
  "ServiciosPHP/SolicitudLogotiposweb.php (red interna del ERP) por el bridge: POST /api/v1/logotipos/imagen";

/** Lo que contesta el SP sobre los logotipos nuevos. Su forma aún no está
 *  confirmada por Sistemas: `porRef` es el mapa ref_logo→cve_logo, `claves`
 *  las claves sueltas si sólo devuelve ésas. */
export type ClavesDelSp = { porRef?: Record<string, string>; claves?: readonly string[] };

export type LogoConImagen = {
  ref_logo: string;
  /** Cómo lo llama la colaboradora (descripción del logotipo). */
  nombre: string;
  /** JPG de 350 px en base64; null si no se pudo armar. */
  jpg: string | null;
};

export type Asignacion = LogoConImagen & { cve_logo: string };

export function asignarClaves(
  logos: readonly LogoConImagen[],
  sp: ClavesDelSp,
): { asignadas: Asignacion[]; pendientes: Pendiente[] } {
  const porRef = sp.porRef ?? {};
  const claves = sp.claves ?? [];
  const completo = logos.every((l) => porRef[l.ref_logo]?.trim());
  if (completo)
    return {
      asignadas: logos.map((l) => ({ ...l, cve_logo: (porRef[l.ref_logo] as string).trim() })),
      pendientes: [],
    };
  const [unico] = logos;
  if (logos.length === 1 && unico && claves.length === 1 && claves[0]?.trim())
    return { asignadas: [{ ...unico, cve_logo: claves[0].trim() }], pendientes: [] };
  if (logos.length === 0) return { asignadas: [], pendientes: [] };
  return { asignadas: [], pendientes: [pendienteSinMapa(logos.length)] };
}

/** Con 2+ logos nuevos y sin el mapa ref_logo→cve_logo del SP no se sabe qué
 *  imagen lleva qué nombre. Es de Sistemas (el SP tiene que devolverlo). */
export function pendienteSinMapa(n: number): Pendiente {
  return {
    campo: "imagen del logotipo",
    motivo: `con ${n} logotipos nuevos, Usp_InsPedidoPv tiene que devolver qué cve_logo le tocó a cada ref_logo para mandar cada imagen con su nombre a SolicitudLogotipos.php; hoy no lo devuelve y no se adivina`,
    tipo: "sistemas",
  };
}

export const avisoSinImagen = (cve: string) =>
  `El logotipo ${cve} quedó dado de alta sin imagen; vuelve a mandarla.`;

export type SubirUna = (e: {
  cve_sucursal: string;
  cve_logo: string;
  jpg: string;
}) => Promise<void>;

/** Sube cada imagen; `intentos` por imagen (2 por omisión). Nunca lanza: lo
 *  que no entró vuelve como aviso en palabras de mostrador. */
export async function subirImagenes(
  asignadas: readonly Asignacion[],
  cve_sucursal: string,
  subir: SubirUna,
  intentos = 2,
): Promise<{ subidas: string[]; avisos: string[] }> {
  const subidas: string[] = [];
  const avisos: string[] = [];
  for (const a of asignadas) {
    if (!a.jpg) {
      avisos.push(avisoSinImagen(a.cve_logo));
      continue;
    }
    let ok = false;
    for (let i = 0; i < intentos && !ok; i++) {
      try {
        await subir({ cve_sucursal, cve_logo: a.cve_logo, jpg: a.jpg });
        ok = true;
      } catch {
        /* siguiente intento */
      }
    }
    if (ok) subidas.push(a.cve_logo);
    else avisos.push(avisoSinImagen(a.cve_logo));
  }
  return { subidas, avisos };
}

/** El paso de la imagen tal como lo enseña «Simular envío». */
export type PasoDeImagen = {
  logotipo: string;
  ref_logo: string;
  /** Cuál imagen: la del circulito. */
  imagen: string;
  servicio: typeof SERVICIO_DE_IMAGEN;
  archivo: string;
  campos: { Sucursal: string; sucursalLogo: ""; NombreLogo: string; logosOriginal: "" };
};

export function pasoDeImagen(
  l: { logotipo: string; ref_logo: string; imagen: string },
  cve_sucursal: string,
  cve_logo?: string,
): PasoDeImagen {
  const nombre = cve_logo ?? "<cve_logo que devuelva Usp_InsPedidoPv>";
  return {
    logotipo: l.logotipo,
    ref_logo: l.ref_logo,
    imagen: l.imagen,
    servicio: SERVICIO_DE_IMAGEN,
    archivo: `${nombre}.jpg (JPG de 350 px, opaco sobre blanco)`,
    campos: { Sucursal: cve_sucursal, sucursalLogo: "", NombreLogo: nombre, logosOriginal: "" },
  };
}
