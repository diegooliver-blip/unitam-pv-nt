/* EL ARCHIVO QUE EL ERP RECIBE · formato, tamaño y fondo, sin suposiciones.
 *
 * ── HAY DOS ARCHIVOS POR LOGOTIPO, Y NOSOTROS SOMOS EL PRIMERO ─────────────
 *
 * `logo-imagen.ts` ya lo deja escrito y la medición de 210 archivos reales lo
 * confirmó (`conocimiento/logotipo/02-almacenamiento-y-formato.md` §3.5, §4 y
 * §5.3, `datos-reales/negocio/arte-logotipo-erp.json`):
 *
 *   · `<sucursal>\<clave>.jpg` — EL ARTE CRUDO QUE SUBE MOSTRADOR. Ese es el
 *     nuestro: esta plataforma sustituye el mostrador, no el área de diseño.
 *   · `<clave>.png` — la muestra ya digitalizada que deposita diseño/bordados.
 *     El ERP no la genera; solo comprueba que exista.
 *
 * `logo-imagen.ts` produce HOY el segundo: PNG con alfa, hasta 4 000 px. Es
 * una decisión de producto buena y está argumentada ahí. Pero el endpoint que
 * de verdad recibe lo que sube mostrador acepta OTRA COSA, y está citado:
 *
 *   `AccionesLogotipos.cs:155-202` — el POST manda `fileToUpload` nombrado
 *   `{cve_sucursal}\{cve_logo}.jpg`, y es **solo JPG**
 *   (`conocimiento/negocio/contrato-logotipo-nt.md:92-95`).
 *
 *   `AccionesLogotipos.cs:742` — «solo se aceptan imagenes JPG/JPEG» en la
 *   pantalla de captura (`conocimiento/negocio/reglas-del-erp.md:43`, marcada
 *   IMPLEMENTADA).
 *
 *   `UscManualMedidas.cs:202` — `NuevoTamanoImg(350, …)`: el archivo que queda
 *   guardado está reescalado a ~350 px de lado mayor. Para ESE archivo 350 no
 *   es un lienzo de paso, es el formato final.
 *
 * Este módulo produce ese archivo. No sustituye al PNG: lo acompaña. El PNG
 * con alfa sigue siendo el entregable bueno para enseñar y para el día que
 * diseño lo consuma; el JPG es el que cabe por la puerta que hoy existe.
 *
 * ── LO QUE ESTE MÓDULO NO SABE ────────────────────────────────────────────
 *
 * Nadie de UNITAM ha confirmado todavía que el `.jpg` de mostrador siga siendo
 * obligatorio, ni se tiene UNA SOLA MUESTRA de ese archivo para comparar
 * —`conocimiento/logotipo/07-formato-del-arte.md` §3.3 lo declara pendiente
 * explícito: el blob público sirve el PNG de diseño, no el JPG crudo—. Lo que
 * hay es el código del ERP citado arriba. Así que esto se construye contra la
 * evidencia disponible y se marca como tal: `FUENTE_DEL_FORMATO` viaja con el
 * resultado para que la pantalla pueda decir de dónde salió cada número, y
 * `CALIDAD_JPEG` está declarada como decisión nuestra porque el ERP no la fija.
 */

/* ═══════════════════════════════════════════════════════════════════════════
 * QUÉ ENTRA
 * ═══════════════════════════════════════════════════════════════════════════ */

/** Los tipos de archivo que la plataforma acepta del cliente.
 *
 *  UNA SOLA LISTA, Y AQUÍ. Estaba repetida en `relay-logo.ts`, en el `accept`
 *  del celular y en la subida de mostrador (que aceptaba `image/*` a secas):
 *  tres puertas con tres criterios distintos para la misma pregunta.
 *
 *  YA NO SON TRES FORMATOS. Desde `entrada-de-imagen.ts` todo lo que entra se
 *  normaliza al mismo PNG de trabajo, así que se acepta lo que de verdad
 *  manda un cliente: la foto HEIC del iPhone, el PDF que exportó su
 *  diseñador, el SVG de su página web, el TIFF de la imprenta. Lo que no se
 *  pueda abrir se dice con `motivoNoSePudoLeer`. */
export const FORMATOS_QUE_ENTRAN = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/avif",
  "image/x-icon",
  "image/vnd.microsoft.icon",
  "image/heic",
  "image/heif",
  "image/tiff",
  "image/svg+xml",
  "application/pdf",
] as const;

export type FormatoQueEntra = (typeof FORMATOS_QUE_ENTRAN)[number];

/** Las extensiones que acompañan a la lista: hay selectores de archivo (el de
 *  Windows, el de Android con ciertos gestores) que filtran por extensión y
 *  no por MIME, y un `.heic` sin MIME registrado quedaría escondido. */
export const EXTENSIONES_QUE_ENTRAN = [
  ".png",
  ".jpg",
  ".jpeg",
  ".jfif",
  ".webp",
  ".gif",
  ".bmp",
  ".avif",
  ".ico",
  ".heic",
  ".heif",
  ".tif",
  ".tiff",
  ".svg",
  ".pdf",
] as const;

/** El valor de `accept` para un `<input type="file">`, derivado de las listas
 *  de arriba para que no se puedan separar. TODA puerta de archivo lo usa. */
export const ACCEPT_DE_ARCHIVO = [...FORMATOS_QUE_ENTRAN, ...EXTENSIONES_QUE_ENTRAN].join(",");

/** Lo que VIAJA por el relevo del celular a la tablet. Es más corto que lo
 *  que entra a propósito: el celular ya normalizó (`entrada-de-imagen.ts`) y
 *  manda solo PNG, WEBP o JPEG. El servidor se queda estricto con esos tres:
 *  aceptar un SVG en el relevo sería aceptar un archivo con script. */
export const FORMATOS_QUE_VIAJAN = ["image/png", "image/jpeg", "image/webp"] as const;

/** `true` si la plataforma puede trabajar con este tipo de archivo. */
export function puedeEntrar(mime: string | null | undefined): boolean {
  return (FORMATOS_QUE_ENTRAN as readonly string[]).includes((mime ?? "").trim().toLowerCase());
}

const LISTA_EN_PALABRAS = "JPG, PNG, HEIC, WEBP, GIF, BMP, AVIF, TIFF, SVG o PDF";

/** Qué decirle a quien atiende cuando el archivo no se pudo abrir.
 *
 *  ESTO EXISTE PORQUE ANTES NO SE DECÍA NADA: un archivo que el navegador no
 *  sabía decodificar hacía que la pantalla se quedara igual, sin error.
 *
 *  HEIC, SVG, PDF y TIFF YA ENTRAN (`entrada-de-imagen.ts`). Si llegan aquí es
 *  porque ESE archivo está dañado o es una variante rara, y eso es lo que se
 *  dice —ya no «ese formato no se acepta», que sería mentira—. El mensaje
 *  nombra el formato porque «no se pudo leer» no le dice a nadie qué hacer.
 *
 *  `formato` es lo que dijeron los BYTES (manda sobre el nombre y el MIME). */
export function motivoNoSePudoLeer(
  nombreArchivo?: string,
  mime?: string,
  formato?: string,
): string {
  const ext = (nombreArchivo ?? "").toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? "";
  const tipo = (mime ?? "").toLowerCase();
  const f = (formato ?? "").toLowerCase();
  const es = (fs: string[], exts: string[], tipos: string[]) =>
    f ? fs.includes(f) : exts.includes(ext) || tipos.some((t) => tipo.includes(t));

  if (es(["heic"], ["heic", "heif"], ["heic", "heif"])) {
    return (
      "Esta foto viene en HEIC, el formato del iPhone, pero el archivo está dañado o es una " +
      "variante que el sistema no sabe abrir. En el celular: Ajustes › Cámara › Formatos › " +
      "«Más compatible», o mándala por WhatsApp, que la convierte sola."
    );
  }
  if (es(["svg"], ["svg", "svgz"], ["svg"])) {
    return (
      "Este dibujo vectorial (SVG) está dañado o usa algo que el sistema no puede dibujar " +
      "(fuentes o imágenes externas). Expórtalo como PNG o PDF y vuelve a subirlo."
    );
  }
  if (es(["pdf"], ["pdf"], ["pdf"])) {
    return (
      "Este PDF no se pudo abrir: puede estar dañado o protegido con contraseña. Ábrelo, " +
      "exporta la página del logotipo como PNG o JPG y vuelve a subirla."
    );
  }
  if (es(["tiff"], ["tif", "tiff"], ["tiff"])) {
    return (
      "Este TIFF está dañado o usa una compresión que el sistema no conoce. Conviértelo a " +
      "PNG o JPG y vuelve a subirlo."
    );
  }
  if (es(["jpeg"], ["jpg", "jpeg", "jfif"], ["jpeg"])) {
    return (
      "Este JPG no se pudo abrir: puede estar dañado o venir en CMYK (salido de Illustrator " +
      "o Photoshop). Expórtalo en RGB, o como PNG, y vuelve a subirlo."
    );
  }
  if (f && f !== "desconocido") {
    return (
      `Este archivo ${f.toUpperCase()} está dañado o incompleto y el sistema no pudo abrirlo. ` +
      "Pide que te lo manden otra vez, o prueba con una captura de pantalla del logotipo."
    );
  }
  if (ext || tipo) {
    return (
      `El sistema no pudo abrir este archivo${ext ? ` (.${ext})` : ""}. ` +
      `Acepta ${LISTA_EN_PALABRAS}; si lo tienes en otro formato, conviértelo antes de subirlo.`
    );
  }
  return (
    `El sistema no pudo abrir esta imagen. Acepta ${LISTA_EN_PALABRAS}; si la tienes en otro ` +
    "formato, conviértela antes de subirla."
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
 * QUÉ SALE
 * ═══════════════════════════════════════════════════════════════════════════ */

/** El lado mayor, en píxeles, del archivo que queda guardado en el ERP.
 *  `UscManualMedidas.cs:202`. Es el mismo número que `LADO_DEL_ERP` de
 *  `logo-imagen.ts`, y no es casualidad: allá es el lienzo donde se MIDE, aquí
 *  es el tamaño con el que se GUARDA. El ERP usa 350 para las dos cosas. */
export const LADO_DEL_ARCHIVO_DEL_ERP = 350;

/** El tipo MIME del archivo que sube mostrador. `AccionesLogotipos.cs:742`. */
export const MIME_DEL_ERP = "image/jpeg";

/** DECISIÓN NUESTRA, NO REGLA DEL ERP. El código del NT no fija calidad de
 *  compresión en ningún lado de lo que se pudo leer: guarda lo que el `Image`
 *  de .NET le entrega. 0.92 es alto —el archivo pesa más pero no se ven los
 *  artefactos de bloque alrededor de un logotipo de línea fina, que es
 *  exactamente donde el JPEG se porta peor—. Queda declarado aquí para que se
 *  distinga de los números que sí vienen del ERP. */
export const CALIDAD_JPEG = 0.92;

/** El fondo sobre el que se aplana el canal alfa.
 *
 *  El JPEG no admite transparencia. Sin un fondo explícito, el canvas deja el
 *  área transparente en NEGRO, y un logotipo de línea oscura sobre negro llega
 *  al taller como una mancha. Blanco es lo que el ERP ve hoy: el arte que sube
 *  mostrador es una foto o una captura, siempre opaca. */
export const FONDO_AL_APLANAR = "#FFFFFF";

/** De dónde salió cada regla de este módulo, para que la pantalla lo pueda
 *  decir sin que nadie tenga que abrir el código. */
export const FUENTE_DEL_FORMATO = {
  formato: "AccionesLogotipos.cs:742 — solo se aceptan imágenes JPG/JPEG",
  nombre: "AccionesLogotipos.cs:155-202 — {cve_sucursal}\\{cve_logo}.jpg",
  lado: "UscManualMedidas.cs:202 — NuevoTamanoImg(350, …)",
  calidad: "Decisión nuestra: el ERP no fija calidad de compresión",
  fondo: "Decisión nuestra: el JPEG no admite alfa",
} as const;

/** Cuánto hay que reescalar para que el lado mayor quepa en el tope del ERP.
 *
 *  NUNCA AMPLÍA. Un arte que llega a 200 px se queda en 200: estirarlo a 350
 *  no le agrega detalle, le agrega bordes borrosos, y el ERP tampoco lo hace
 *  —`NuevoTamanoImg` calcula una proporción para CABER—. Así que esto solo
 *  reduce.
 *
 *  TRUNCA como el ERP (`(int)Math.Floor`, `ManualMedidasEditor.cs:1901-1906`)
 *  y nunca baja de 1 px, porque un canvas de 0
 *  de ancho lanza y un arte muy apaisado (14.93:1 es la proporción máxima
 *  medida en el arte real) puede dar menos de medio píxel de alto. */
export function medidaParaElErp(
  ancho: number,
  alto: number,
  lado: number = LADO_DEL_ARCHIVO_DEL_ERP,
): { ancho: number; alto: number; escala: number } {
  if (!Number.isFinite(ancho) || !Number.isFinite(alto) || ancho <= 0 || alto <= 0) {
    return { ancho: 0, alto: 0, escala: 1 };
  }
  const mayor = Math.max(ancho, alto);
  const escala = mayor > lado ? lado / mayor : 1;
  return {
    ancho: Math.max(1, Math.floor(ancho * escala + 1e-9)),
    alto: Math.max(1, Math.floor(alto * escala + 1e-9)),
    escala,
  };
}

/** El nombre con el que viaja el archivo: `{sucursal}\{clave}.jpg`.
 *
 *  La diagonal invertida es la del ERP, no un descuido de plataforma: así lo
 *  arma `AccionesLogotipos.cs:155-202` y así lo espera el servicio. */
export function nombreDelArchivoDelErp(sucursal: string, clave: string): string {
  const s = sucursal.trim();
  const c = clave.trim();
  if (!s || !c) return "";
  return `${s}\\${c}.jpg`;
}

/** Lo que se entrega para subir al ERP, con la cuenta de lo que se le hizo. */
export type ArchivoParaElErp = {
  /** El JPEG, como data URL. */
  jpg: string;
  ancho: number;
  alto: number;
  /** `true` si hubo que reducir para caber en los 350 px. */
  seRedujo: boolean;
  /** Qué se le hizo al arte, en palabras, para poder enseñarlo. */
  bitacora: readonly string[];
};

/** Convierte el arte ya preparado al archivo que el ERP recibe.
 *
 *  Da igual con qué formato haya llegado el original —PNG, JPG o WEBP, con
 *  alfa o sin él—: lo que sale siempre es el mismo JPEG opaco de 350 px. Eso
 *  es todo el punto de este módulo.
 *
 *  Necesita DOM (`Image` y `canvas`), así que solo corre en el navegador. Las
 *  reglas que se pueden probar sin DOM —la medida, el nombre, qué formatos
 *  entran— viven arriba como funciones puras a propósito. */
export async function aArchivoDelErp(dataUrl: string): Promise<ArchivoParaElErp> {
  const img = await cargar(dataUrl);
  const medida = medidaParaElErp(img.naturalWidth, img.naturalHeight);
  if (medida.ancho === 0 || medida.alto === 0) {
    throw new Error("La imagen no tiene tamaño que se pueda medir.");
  }

  const lienzo = document.createElement("canvas");
  lienzo.width = medida.ancho;
  lienzo.height = medida.alto;
  const ctx = lienzo.getContext("2d");
  if (!ctx) throw new Error("El navegador no dio un lienzo para convertir la imagen.");

  /* EL FONDO PRIMERO, SIEMPRE. Pintar el arte sobre un lienzo recién creado
   * deja lo transparente en negro al pasar a JPEG. */
  ctx.fillStyle = FONDO_AL_APLANAR;
  ctx.fillRect(0, 0, medida.ancho, medida.alto);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, medida.ancho, medida.alto);

  const seRedujo = medida.escala < 1;
  return {
    jpg: lienzo.toDataURL(MIME_DEL_ERP, CALIDAD_JPEG),
    ancho: medida.ancho,
    alto: medida.alto,
    seRedujo,
    bitacora: [
      `Se aplanó sobre blanco: el ERP recibe JPG y el JPG no guarda transparencia (${FUENTE_DEL_FORMATO.formato}).`,
      seRedujo
        ? `Se redujo de ${img.naturalWidth} × ${img.naturalHeight} px a ${medida.ancho} × ${medida.alto} px, que es el tamaño con el que el ERP lo guarda (${FUENTE_DEL_FORMATO.lado}).`
        : `Se dejó en ${medida.ancho} × ${medida.alto} px: ya cabía en los ${LADO_DEL_ARCHIVO_DEL_ERP} px del ERP y ampliarlo no le agrega detalle.`,
      `Calidad de compresión ${CALIDAD_JPEG} — decisión nuestra, el ERP no la fija.`,
    ],
  };
}

function cargar(src: string): Promise<HTMLImageElement> {
  return new Promise((bien, mal) => {
    const img = new Image();
    img.onload = () => bien(img);
    img.onerror = () => mal(new Error("No se pudo abrir la imagen."));
    img.src = src;
  });
}
