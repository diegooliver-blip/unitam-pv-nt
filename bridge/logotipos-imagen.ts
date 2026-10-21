import { createHash } from "node:crypto";
import { z } from "zod";
import { ErrorDeApi, type Peticion, type Ruta } from "./rutas";

/* LA IMAGEN DEL LOGOTIPO, AL SERVICIO PHP DEL ERP · `POST /api/v1/logotipos/imagen`.
 *
 * Destino (dato de Diego, 2026-10-08): http://172.16.0.17/ServiciosPHP/SolicitudLogotipos.php,
 * red interna: sólo el bridge lo alcanza (VPN/túnel), nunca Vercel directo.
 *
 * Es el mismo POST multipart que hace el ERP de escritorio en `GuardaImagen`
 * (NT-ventas `Unitam.UI/SolicitudLogotipos/AccionesLogotipos.cs:132-163`), en
 * el caso ALTA (SucursalLogo == "", procedencia 1, llamado en `:2081`):
 *
 *   fileToUpload   los bytes, con nombre `<cve_logo>.jpg`          (:151)
 *   Sucursal       `this.sucursal`, la sucursal que captura         (:155, :160)
 *   sucursalLogo   ""  (sólo lleva valor en recodificación)         (:156, :161)
 *   NombreLogo     `<cve_logo>`                                      (:157, :162)
 *   logosOriginal  ""  (sólo lleva valor en recodificación)         (:158, :163)
 *
 * Éxito = cualquier 2xx (`resp.IsSuccessStatusCode`, :168); el ERP lee el
 * cuerpo pero no lo interpreta (:173). La carpeta destino es
 * `<cve_sucursal>\<cve_logo>.jpg` (LogotipoItem.cs:35/86).
 *
 * MODO SIMULADO POR OMISIÓN. `ERP_LOGOTIPOS_SIMULAR` vale «1» salvo que
 * alguien lo ponga en «0» con orden de Diego: valida todo, arma el formulario
 * y devuelve lo que HABRÍA mandado, sin tocar el PHP (escribir ahí es escribir
 * en producción del ERP). */

/* `SolicitudLogotiposweb.php` (dato de Diego, 2026-10-13): el servicio para la
 * plataforma. `SolicitudLogotipos.php` contesta 200 con «Warning: rename(): Cannot
 * rename a file across wrapper types … line 53» y no guarda el archivo. */
export const URL_LOGOTIPOS_POR_OMISION =
  "http://172.16.0.17/ServiciosPHP/SolicitudLogotiposweb.php";

/** Un JPG de 350 px pesa 30-80 KB; 2 MB es margen de sobra sin abrir la puerta
 *  a cualquier cosa. El ERP no valida tamaño (02-almacenamiento-y-formato §1.6). */
export const TOPE_JPG_BYTES = 2 * 1024 * 1024;
/** Tope del cuerpo JSON (base64 ≈ 4/3 de los bytes + campos). */
export const TOPE_CUERPO_BYTES = Math.ceil((TOPE_JPG_BYTES * 4) / 3) + 4096;
export const TIEMPO_LIMITE_PHP_MS = 20_000;

/** `cve_logo` = serie + número (`pvcatsucfolio` tipo 'L': serie de la sucursal
 *  + consecutivo; Spu_SolLogInsertaNvoLog.sql:59-66), varchar(15). Ej. PB370. */
export const CVE_LOGO = /^[A-Z]{1,6}[0-9]{1,9}$/;
const CVE_SUCURSAL = /^[A-Z0-9]{1,15}$/;

export const EntradaImagen = z.strictObject({
  cve_sucursal: z
    .string()
    .trim()
    .transform((s) => s.toUpperCase())
    .pipe(z.string().regex(CVE_SUCURSAL, "cve_sucursal inválida")),
  cve_logo: z
    .string()
    .trim()
    .max(15, "cve_logo es varchar(15)")
    .regex(CVE_LOGO, "cve_logo debe ser serie + número (p. ej. PB370)"),
  jpg: z.string().min(1, "falta el JPG").max(TOPE_CUERPO_BYTES, "el JPG pesa demasiado"),
  /* Recodificación (AccionesLogotipos.cs:151-163): sucursal dueña y clave del
   * original. Con `sucursal_logo` el NT NO manda archivo (:149) y el servicio
   * copia la imagen del original; ver `formularioDeRecodificacion`. */
  sucursal_logo: z.string().trim().max(15).optional(),
  logo_original: z.string().trim().max(15).optional(),
});
export type EntradaImagen = z.output<typeof EntradaImagen>;

export type ConfigImagen = { url: string; simular: boolean };

export function configImagen(
  env: Record<string, string | undefined> = process.env,
  bridgeSimulado = false,
): ConfigImagen {
  const url = env["ERP_LOGOTIPOS_URL"]?.trim() || URL_LOGOTIPOS_POR_OMISION;
  /* Sólo «0» lo apaga; el bridge simulado tampoco sale nunca. */
  const simular = bridgeSimulado || env["ERP_LOGOTIPOS_SIMULAR"]?.trim() !== "0";
  return { url, simular };
}

/** Bytes de un base64 (acepta `data:image/jpeg;base64,`). Lanza 400 si no es JPG real. */
export function jpgDe(base64: string): Buffer {
  const limpio = base64.replace(/^data:image\/jpe?g;base64,/i, "").replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(limpio))
    throw new ErrorDeApi(400, "validacion", "La imagen no viene en base64");
  const b = Buffer.from(limpio, "base64");
  if (b.length > TOPE_JPG_BYTES)
    throw new ErrorDeApi(413, "demasiado_grande", "El JPG pesa más de 2 MB");
  /* SOI FF D8 FF al inicio y EOI FF D9 al final (tolera relleno de ceros):
   * el ERP comprueba el formato interno (`RawFormat`, AccionesLogotipos.cs:698). */
  const cola = b.subarray(Math.max(0, b.length - 32));
  let fin = false;
  for (let i = cola.length - 2; i >= 0; i--) {
    if (cola[i] === 0xff && cola[i + 1] === 0xd9) {
      fin = cola.subarray(i + 2).every((x) => x === 0);
      break;
    }
  }
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff || !fin)
    throw new ErrorDeApi(400, "validacion", "La imagen no es un JPG");
  return b;
}

/** Los campos de texto, en el orden del ERP. */
export function camposDelErp(
  e: Pick<EntradaImagen, "cve_sucursal" | "cve_logo" | "sucursal_logo" | "logo_original">,
) {
  return {
    Sucursal: e.cve_sucursal,
    sucursalLogo: e.sucursal_logo?.toUpperCase() ?? "",
    NombreLogo: e.cve_logo,
    logosOriginal: e.logo_original ?? "",
  } as const;
}

/** El formulario de una RECODIFICACIÓN: sin `fileToUpload` (el NT se lo salta
 *  cuando `sucursalLogo` trae valor, AccionesLogotipos.cs:149) y con la sucursal
 *  dueña y la clave original. `cve_logo` es la clave NUEVA que devuelve el SP v4
 *  (tercer resultado: logo, sucursalLogo, cveLogo). Puro. */
export function formularioDeRecodificacion(r: {
  cve_sucursal: string;
  cve_logo: string;
  sucursal_logo: string;
  logo_original: string;
}): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(camposDelErp(r))) f.append(k, v);
  return f;
}

/** El formulario exacto: `fileToUpload` primero, luego los cuatro textos. */
export function formularioDelErp(e: EntradaImagen, bytes: Buffer): FormData {
  const f = new FormData();
  f.append(
    "fileToUpload",
    new Blob([new Uint8Array(bytes)], { type: "image/jpeg" }),
    `${e.cve_logo}.jpg`,
  );
  for (const [k, v] of Object.entries(camposDelErp(e))) f.append(k, v);
  return f;
}

export type ResultadoImagen = {
  simulado: boolean;
  servicio: string;
  archivo: string;
  rutaEnElErp: string;
  campos: ReturnType<typeof camposDelErp>;
  bytes: number;
  sha256: string;
  /** Status del PHP; null en simulación. */
  status: number | null;
};

export async function subirImagenDeLogotipo(
  crudo: unknown,
  cfg: ConfigImagen,
  f: typeof fetch = globalThis.fetch,
): Promise<ResultadoImagen> {
  const p = EntradaImagen.safeParse(crudo);
  if (!p.success)
    throw new ErrorDeApi(400, "validacion", p.error.issues[0]?.message ?? "Entrada inválida");
  const e = p.data;
  const bytes = jpgDe(e.jpg);
  const base = {
    servicio: cfg.url,
    archivo: `${e.cve_logo}.jpg`,
    rutaEnElErp: `${e.cve_sucursal}\\${e.cve_logo}.jpg`,
    campos: camposDelErp(e),
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
  if (cfg.simular) return { simulado: true, ...base, status: null };

  const control = new AbortController();
  const reloj = setTimeout(() => control.abort(), TIEMPO_LIMITE_PHP_MS);
  let r: Response;
  let cuerpo = "";
  try {
    r = await f(cfg.url, {
      method: "POST",
      body: formularioDelErp(e, bytes),
      signal: control.signal,
      redirect: "error",
    });
    cuerpo = await r.text().catch(() => "");
  } catch {
    throw new ErrorDeApi(
      503,
      "imagenes_no_disponible",
      control.signal.aborted
        ? "El servicio de imágenes del ERP no contestó a tiempo"
        : "El servicio de imágenes del ERP no responde (¿VPN conectada?)",
    );
  } finally {
    clearTimeout(reloj);
  }
  if (!r.ok)
    throw new ErrorDeApi(
      502,
      "imagen_rechazada",
      `El servicio de imágenes del ERP respondió ${r.status}`,
    );
  /* EL 200 NO BASTA. El PHP contesta 200 aunque no guarde el archivo: el
   * 2026-10-13 respondió «Warning: rename(): Cannot rename a file across wrapper
   * types … SolicitudLogotipos.php line 53» y PRUEBAS\PB409.jpg no quedó. El
   * ERP de escritorio tampoco lo lee (AccionesLogotipos.cs:173); aquí sí: un
   * aviso o error de PHP en el cuerpo es un fallo, con su texto. */
  const fallaPhp = errorDePhp(cuerpo);
  if (fallaPhp)
    throw new ErrorDeApi(
      502,
      "imagen_rechazada",
      `El servicio de imágenes del ERP no guardó el archivo: ${fallaPhp}`,
    );
  return { simulado: false, ...base, status: r.status };
}

/* RECODIFICACIÓN: COPIAR LA IMAGEN DEL ORIGINAL (21-oct).
 * Mismo POST que `GuardaImagen` en el caso recodificación (AccionesLogotipos.cs:156/158/161/163):
 * SIN `fileToUpload`, con `sucursalLogo` = sucursal dueña y `logosOriginal` = clave original;
 * el PHP copia `<sucursalLogo>\<original>.jpg` a `<Sucursal>\<nueva>.jpg` (probado 21-oct).
 * El 200 no basta: se comprueba con GET a POS/logos/<Sucursal>/<nueva>.jpg; 404 = error. */
export type Recodificado = { logo: string; sucursalLogo: string; cveLogo: string };
export type ResultadoCopia = {
  simulado: boolean;
  campos: { Sucursal: string; sucursalLogo: string; NombreLogo: string; logosOriginal: string };
  verificacion: string;
  status: number | null;
  statusGet: number | null;
};

export async function copiarImagenRecodificada(
  sucursal: string,
  r: Recodificado,
  cfg: ConfigImagen,
  f: typeof fetch = globalThis.fetch,
  urlLectura = "http://172.16.0.17/POS/logos/",
): Promise<ResultadoCopia> {
  const up = (s: string) => s.trim().toUpperCase();
  if (
    !CVE_LOGO.test(up(r.cveLogo)) ||
    !CVE_SUCURSAL.test(up(r.sucursalLogo)) ||
    !/^[A-Z0-9]{1,20}$/.test(up(r.logo))
  )
    throw new ErrorDeApi(400, "validacion", `Recodificación inválida: ${r.logo} → ${r.cveLogo}`);
  const campos = {
    Sucursal: up(sucursal),
    sucursalLogo: up(r.sucursalLogo),
    NombreLogo: up(r.cveLogo),
    logosOriginal: up(r.logo),
  };
  const verificacion = `${urlLectura.replace(/\/?$/, "/")}${campos.Sucursal}/${campos.NombreLogo}.jpg`;
  if (cfg.simular) return { simulado: true, campos, verificacion, status: null, statusGet: null };
  const form = new FormData();
  for (const [k, v] of Object.entries(campos)) form.append(k, v);
  let status: number;
  let cuerpo = "";
  try {
    const resp = await f(cfg.url, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(TIEMPO_LIMITE_PHP_MS),
      redirect: "error",
    });
    status = resp.status;
    cuerpo = await resp.text().catch(() => "");
  } catch {
    throw new ErrorDeApi(
      503,
      "imagenes_no_disponible",
      "El servicio de imágenes del ERP no responde",
    );
  }
  if (status < 200 || status > 299)
    throw new ErrorDeApi(502, "imagen_rechazada", `El servicio de imágenes respondió ${status}`);
  const fallaPhp = errorDePhp(cuerpo);
  if (fallaPhp)
    throw new ErrorDeApi(502, "imagen_rechazada", `El PHP no copió la imagen: ${fallaPhp}`);
  let statusGet: number;
  try {
    const g = await f(verificacion, {
      method: "GET",
      signal: AbortSignal.timeout(TIEMPO_LIMITE_PHP_MS),
    });
    statusGet = g.status;
    await g.arrayBuffer().catch(() => undefined);
  } catch {
    throw new ErrorDeApi(503, "imagenes_no_disponible", `No se pudo comprobar ${verificacion}`);
  }
  if (statusGet !== 200)
    throw new ErrorDeApi(
      502,
      "imagen_rechazada",
      `La imagen de ${campos.NombreLogo} no quedó en el ERP (GET ${statusGet} en ${verificacion})`,
    );
  return { simulado: false, campos, verificacion, status, statusGet };
}

/** El primer aviso o error de PHP del cuerpo («Warning: rename(): …»), sin HTML. */
export function errorDePhp(cuerpo: string): string | null {
  const limpio = cuerpo
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const m = /\b(Warning|Fatal error|Parse error|Notice|Error)\s*:\s*(.{0,240})/i.exec(limpio);
  return m ? `${m[1]}: ${m[2]!.trim()}` : null;
}

/** La ruta de la API v1. La sucursal del cuerpo debe ser de la llave. */
export function rutaImagenDeLogotipo(
  cfg: () => ConfigImagen,
  f: () => typeof fetch = () => globalThis.fetch,
): Ruta {
  return {
    plantilla: "/logotipos/imagen",
    scope: "logotipos:imagen",
    metodo: "POST",
    ttlMs: 0,
    manejar: async (c: Peticion) => {
      const suc = String((c.cuerpo as { cve_sucursal?: unknown } | null)?.cve_sucursal ?? "")
        .trim()
        .toUpperCase();
      const permitidas = c.llave.sucursales.map((s) => s.trim().toUpperCase());
      if (permitidas.length && suc && !permitidas.includes(suc))
        throw new ErrorDeApi(403, "sucursal_ajena", "La llave no tiene permiso para esa sucursal");
      const config = cfg();
      const datos = await subirImagenDeLogotipo(c.cuerpo, config, f());
      return { datos, origen: datos.simulado ? "simulado" : "vivo" };
    },
  };
}
