import legalesJson from "@/../datos-reales/negocio/textos-legales.json";
import { sha256Puro } from "./sha256-puro";
import { juegosDe } from "@/lib/personalizacion/grupos-de-piezas";
import {
  armarPayload,
  CAMBIOS_QUE_INVALIDAN,
  type CambioQueInvalida,
  type Consentimiento,
  type ContextoDeFirma,
} from "@/lib/evidencia-firma";

/* Lo que el cliente vio, amarrado a lo que firmó.
 *
 * QUÉ ES ESTE ARCHIVO Y QUÉ NO ES. Es el módulo ADITIVO que construye la
 * evidencia descrita en `evidencia-firma.ts`. No toca `FirmaCliente.tsx`: la
 * firma sigue siendo UN SOLO TRAZO, con su recuadro y su botón de borrar, tal
 * como está. Este módulo observa lo que hay alrededor del trazo —la
 * previsualización, los parámetros, el texto que se aceptó— y lo amarra.
 *
 * SE CAPTURA, NO SE REGENERA. Dos GPUs distintas producen bytes distintos del
 * mismo render: el mismo logotipo sobre la misma foto, dibujado en la tablet de
 * mostrador y vuelto a dibujar en el servidor, no da el mismo PNG. Por eso la
 * previsualización se captura UNA vez, a tamaño fijo y sin mirar el
 * `devicePixelRatio`, y ESE ARCHIVO es la prueba. Recalcular el hash después
 * —volviendo a dibujar— es garantizar que nunca coincida.
 *
 * EL ORDEN IMPORTA. `sha256Posicion` (la previsualización del logotipo sobre la
 * prenda) y `sha256Params` (los parámetros del pedido) no dependen de nada que
 * falte: se amarran desde hoy. `sha256Preview` —el simulador de tela— no
 * existe, y mientras no exista vale `"sin-simulador"` y así se imprime. El
 * hueco se declara; no se rellena con el hash de otra cosa para que la cadena
 * "se vea completa".
 *
 * PUNTO DE EXTENSIÓN NOM-151, DESCRITO Y NO IMPLEMENTADO. El `payload` que sale
 * de aquí es lo que un servidor tendría que sellar: HMAC con su llave y, si un
 * día se contrata un Prestador de Servicios de Certificación, constancia de
 * conservación NOM-151 sobre ESE MISMO texto. El cliente no se sella a sí
 * mismo, así que aquí no hay HMAC ni lo va a haber: el campo `servidor` de
 * `Evidencia` queda en `SIN_CONSTANCIA` hasta que exista la pieza de servidor.
 *
 * EL TRAZO ES DATO PERSONAL. Este módulo no lo toca, no lo copia y no lo
 * indexa. Lo único que hace con él es señalar cuándo hay que volver a pedirlo.
 */

/* ── El lienzo de la captura ───────────────────────────────────────────────
 *
 * Tamaño FIJO, en píxeles, y la misma proporción 3:4 del recuadro con el que
 * `BordadoEnLaPrenda` enseña la prenda. No se multiplica por
 * `window.devicePixelRatio` A PROPÓSITO: en un iPad el DPR es 2, en la tablet
 * Android de la otra sucursal puede ser 1.5, y un lienzo que cambia de tamaño
 * con el aparato produce un PNG distinto —y un hash distinto— del mismo
 * pedido. La evidencia tiene que ser la misma en las dos tablets.
 *
 * El fondo es blanco opaco y no sale de los tokens de marca: esto no es
 * interfaz, es un archivo de prueba que alguien va a abrir en cinco años. */
export const LIENZO_EVIDENCIA = { ancho: 900, alto: 1200 } as const;
export const FONDO_DE_LA_CAPTURA = "#ffffff";

/** Lo que dice `sha256Preview` mientras el simulador de tela no exista. Se
 *  imprime tal cual en el documento: es un hueco declarado, no un error. */
export const SIN_SIMULADOR = "sin-simulador";

/** Lo que dice el sello del servidor mientras no haya servidor ni PSC. */
export const SIN_CONSTANCIA = "sin-constancia";

/** Lo que dice un hash que no se pudo calcular. Nunca es cadena vacía: una
 *  cadena vacía se confunde con "todavía no lo intenté". */
export const SIN_HUELLA = "sin-huella-contexto-inseguro";

export const AVISO_SIN_CRYPTO =
  "Esta tablet abrió el sistema por una dirección que el navegador no considera segura " +
  "(ni https ni localhost), así que no entrega la función de huella digital. El pedido se " +
  "puede firmar, pero la firma queda SIN huella de la previsualización. Avísale a sistemas.";

export const FORMATO_PARAMS = "params-firma-1";

/* ── Huellas ───────────────────────────────────────────────────────────────
 *
 * `crypto.subtle` solo existe en contexto seguro. En la tablet de mostrador
 * abierta por IP de la red local —que es como se abre hoy, ver
 * `destino-de-subida.ts`— NO ESTÁ. Reventar ahí sería dejar a la vendedora sin
 * poder cerrar el pedido por una pieza de evidencia; callarlo sería peor:
 * imprimir un documento que dice que hay huella cuando no la hay. Se degrada y
 * se dice. */

export type Huella = {
  hex: string;
  /** `false` cuando el navegador no dio `crypto.subtle`. */
  calculada: boolean;
  aviso: string | null;
};

const HUELLA_DEGRADADA: Huella = { hex: SIN_HUELLA, calculada: false, aviso: AVISO_SIN_CRYPTO };

function digestDisponible(): SubtleCrypto | null {
  const c: Crypto | undefined = globalThis.crypto;
  return c && typeof c.subtle?.digest === "function" ? c.subtle : null;
}

export async function sha256Hex(datos: Uint8Array | string): Promise<Huella> {
  const subtle = digestDisponible();
  const bytes = typeof datos === "string" ? new TextEncoder().encode(datos) : datos;
  /* Sin contexto seguro (IIS por http://<ip>): el mismo SHA-256, en JS puro.
   * Es la huella real, no una degradada (2026-11-27). */
  if (!subtle) return { hex: sha256Puro(bytes), calculada: true, aviso: null };
  /* Copia a un ArrayBuffer propio: un `Uint8Array` puede ser una vista sobre un
   * buffer mayor, y `digest` hashearía el buffer entero. */
  const copia = new Uint8Array(bytes.byteLength);
  copia.set(bytes);
  try {
    const resumen = await subtle.digest("SHA-256", copia.buffer);
    const hex = Array.from(new Uint8Array(resumen))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    return { hex, calculada: true, aviso: null };
  } catch {
    try {
      return { hex: sha256Puro(bytes), calculada: true, aviso: null };
    } catch {
      return HUELLA_DEGRADADA;
    }
  }
}

const ES_SHA256 = /^[0-9a-f]{64}$/;

/** Los 8 primeros hex, que es lo que cabe bajo la previsualización y lo que una
 *  persona puede cotejar a ojo contra el papel. No sustituye al hash completo:
 *  el documento guarda los 64. */
export function hashCorto(hex: string): string {
  return ES_SHA256.test(hex) ? hex.slice(0, 8) : "sin huella";
}

/** Los bytes de un `data:...;base64,...`. Es lo que de verdad se hashea: el
 *  archivo, no la cadena con su encabezado. */
export function bytesDeDataUrl(dataUrl: string): Uint8Array | null {
  const coma = dataUrl.indexOf(",");
  if (coma < 0 || !dataUrl.slice(0, coma).includes("base64")) return null;
  try {
    const cruda = atob(dataUrl.slice(coma + 1));
    const bytes = new Uint8Array(cruda.length);
    for (let i = 0; i < cruda.length; i += 1) bytes[i] = cruda.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

/** Recalcula el SHA-256 de un PNG ya guardado. Es la comprobación de entrega:
 *  se guarda el archivo, se vuelve a hashear el ARCHIVO —no el render— y tiene
 *  que dar el mismo hash que se enseñó en pantalla. */
export async function sha256DeDataUrl(dataUrl: string): Promise<Huella> {
  const bytes = bytesDeDataUrl(dataUrl);
  /* Sin base64 no hay archivo que hashear: no se inventa una huella (la de la
   * cadena no es la del PNG). Sin crypto.subtle sí hay huella: sha256Hex cae a
   * la implementación en JS puro (IIS por http://IP). */
  if (!bytes) {
    return {
      hex: SIN_HUELLA,
      calculada: false,
      aviso: "El PNG de la previsualización no viene en base64: no hay archivo que hashear.",
    };
  }
  return sha256Hex(bytes);
}

/* ── La captura de la previsualización sobre la prenda ─────────────────────
 *
 * Se compone con las mismas piezas que `BordadoEnLaPrenda` pone en pantalla
 * —la foto de la prenda, el arte con textura de puntada, el centro en
 * porcentaje y el ancho en porcentaje— pero sobre un lienzo de tamaño fijo. Se
 * llama UNA vez, en el momento en que el cliente va a firmar, y el PNG que
 * devuelve se guarda tal cual. */

export type EntradaDeCaptura = {
  /** La foto de la prenda que se está viendo. `null` cuando no hay foto: se
   *  captura el bordado solo, igual que hace la pantalla. */
  fotoSrc: string | null;
  /** El arte con la textura de puntada ya aplicada. */
  bordadoSrc: string | null;
  /** Centro del bordado sobre la foto, 0–100. */
  posicion: { xPct: number; yPct: number };
  /** Ancho del bordado como porcentaje del ancho de la foto. `null` cuando no
   *  hay dato real para escalar: entonces NO se dibuja el bordado, porque una
   *  captura con el bordado a un tamaño inventado es peor que una sin él. */
  anchoPct: number | null;
};

export type Captura = {
  /** El PNG, tal cual. No se regenera nunca. */
  png: string;
  ancho: number;
  alto: number;
  sha256: string;
  hashCorto: string;
  estado: "capturada" | "sin-lienzo" | "sin-huella";
  aviso: string | null;
};

export const CAPTURA_VACIA: Captura = {
  png: "",
  ancho: LIENZO_EVIDENCIA.ancho,
  alto: LIENZO_EVIDENCIA.alto,
  sha256: SIN_HUELLA,
  hashCorto: "sin huella",
  estado: "sin-lienzo",
  aviso: "Todavía no se ha capturado la previsualización.",
};

function cargarImagen(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolver) => {
    const img = new Image();
    /* Para una foto servida por otro origen sin CORS, el lienzo quedaría
     * "manchado" y `toDataURL` lanzaría. Se pide anónimo primero; si el
     * servidor no coopera, se reintenta sin pedirlo y el fallo se atrapa más
     * abajo, al exportar. */
    if (/^https?:\/\//i.test(src)) img.crossOrigin = "anonymous";
    img.onload = () => resolver(img);
    img.onerror = () => {
      if (!img.crossOrigin) return resolver(null);
      const otra = new Image();
      otra.onload = () => resolver(otra);
      otra.onerror = () => resolver(null);
      otra.src = src;
    };
    img.src = src;
  });
}

/** Dibuja `img` cubriendo todo el lienzo, recortando el sobrante — el mismo
 *  `object-cover` que usa la pantalla, hecho a mano para que no dependa de CSS. */
function dibujarCubriendo(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  ancho: number,
  alto: number,
): void {
  const escala = Math.max(ancho / img.naturalWidth, alto / img.naturalHeight);
  const w = img.naturalWidth * escala;
  const h = img.naturalHeight * escala;
  ctx.drawImage(img, (ancho - w) / 2, (alto - h) / 2, w, h);
}

export async function capturarPosicion(entrada: EntradaDeCaptura): Promise<Captura> {
  if (typeof document === "undefined") {
    return {
      ...CAPTURA_VACIA,
      aviso: "No hay lienzo donde capturar: este código corrió fuera del navegador.",
    };
  }

  const lienzo = document.createElement("canvas");
  lienzo.width = LIENZO_EVIDENCIA.ancho;
  lienzo.height = LIENZO_EVIDENCIA.alto;
  const ctx = lienzo.getContext("2d");
  if (!ctx) {
    return { ...CAPTURA_VACIA, aviso: "El navegador no dio un lienzo 2D para capturar." };
  }
  ctx.fillStyle = FONDO_DE_LA_CAPTURA;
  ctx.fillRect(0, 0, LIENZO_EVIDENCIA.ancho, LIENZO_EVIDENCIA.alto);

  const [foto, bordado] = await Promise.all([
    entrada.fotoSrc ? cargarImagen(entrada.fotoSrc) : Promise.resolve(null),
    entrada.bordadoSrc ? cargarImagen(entrada.bordadoSrc) : Promise.resolve(null),
  ]);

  if (foto) dibujarCubriendo(ctx, foto, LIENZO_EVIDENCIA.ancho, LIENZO_EVIDENCIA.alto);

  if (bordado) {
    const anchoPct = entrada.anchoPct;
    if (foto && anchoPct !== null) {
      const w = (LIENZO_EVIDENCIA.ancho * anchoPct) / 100;
      const h = (w * bordado.naturalHeight) / Math.max(1, bordado.naturalWidth);
      const cx = (LIENZO_EVIDENCIA.ancho * entrada.posicion.xPct) / 100;
      const cy = (LIENZO_EVIDENCIA.alto * entrada.posicion.yPct) / 100;
      ctx.drawImage(bordado, cx - w / 2, cy - h / 2, w, h);
    } else if (!foto) {
      /* Sin prenda se captura el bordado solo y centrado, que es justo lo que
       * la pantalla enseña en ese caso. */
      const w = LIENZO_EVIDENCIA.ancho * 0.6;
      const h = (w * bordado.naturalHeight) / Math.max(1, bordado.naturalWidth);
      ctx.drawImage(
        bordado,
        (LIENZO_EVIDENCIA.ancho - w) / 2,
        (LIENZO_EVIDENCIA.alto - h) / 2,
        w,
        h,
      );
    }
  }

  let png = "";
  try {
    png = lienzo.toDataURL("image/png");
  } catch {
    return {
      ...CAPTURA_VACIA,
      aviso:
        "La foto de la prenda viene de otro servidor que no autoriza copiarla, así que el " +
        "navegador no deja guardar la previsualización. La firma quedaría sin la imagen que " +
        "el cliente vio: avísale a sistemas.",
    };
  }

  const huella = await sha256DeDataUrl(png);
  return {
    png,
    ancho: LIENZO_EVIDENCIA.ancho,
    alto: LIENZO_EVIDENCIA.alto,
    sha256: huella.hex,
    hashCorto: hashCorto(huella.hex),
    estado: huella.calculada ? "capturada" : "sin-huella",
    aviso: huella.aviso,
  };
}

/* ── Los parámetros del pedido ─────────────────────────────────────────────
 *
 * EL CONTENIDO DE `params.json` ES EXACTAMENTE LO QUE INVALIDA LA FIRMA, ni un
 * campo más. Esa equivalencia es deliberada y es lo que hace que la evidencia
 * se sostenga: si algo entra al hash sin invalidar, el documento guarda un hash
 * que ya no corresponde y nadie se entera; si algo invalida sin estar en el
 * hash, se vuelve a pedir la firma por un cambio que la evidencia no puede
 * demostrar. Por eso `CAMBIOS_QUE_INVALIDAN` y las proyecciones de abajo se
 * leen juntas.
 *
 * LO QUE NO ENTRA AL HASH, Y POR QUÉ. La nota para quien borda, el nombre
 * bonito del logotipo, las observaciones, el agente: son texto que acompaña al
 * pedido y no cambian lo que el cliente aprobó. Cambiarlos después de firmar NO
 * vuelve a pedir el trazo. Se aceptan en la entrada y se tiran aquí mismo, a la
 * vista, para que se sepa que se tiraron. */

/** Espeja `OrigenDelHilo` de `hilos-mapa.ts` sin importarlo: este módulo no
 *  arrastra el compilador de logotipos para nombrar dos cadenas. */
export type OrigenDelHilo = "sugerido" | "manual";

export type HiloDeParams = {
  area: string;
  hiloClave: string | null;
  origen: OrigenDelHilo;
  /** `DEMO` cuando la clave salió del catálogo de prueba y no del de UNITAM.
   *  Viaja hasta el papel: ver `catalogoDemo` en `hilos-mapa.ts`. */
  catalogo: "REAL" | "DEMO";
};

export type EntradaDeBordado = {
  partida: string;
  sku: string;
  talla: string;
  posicion: string;
  /** Clave del logotipo. El nombre NO entra: cambia con la captura del alta. */
  logo: string;
  tipo: string;
  /** Clave del tamaño del ERP (`clave-tamano.ts`), que es la que se cobra. */
  tamano: string;
  anchoMm: number | null;
  altoMm: number | null;
  hilos: readonly HiloDeParams[];
  /** Fuera del hash: instrucción para quien borda, no cambia lo aprobado. */
  nota?: string;
  /** Fuera del hash: es la clave la que identifica al logotipo. */
  logoNombre?: string;
  /** GRUPOS DE PIEZAS (2026-12-09): sólo cuando la talla está partida en
   *  grupos. El id estable del grupo («g1», «g2»…) y cuántas piezas lleva ESTE
   *  bordado. Entran al hash; sin grupos no existen y el hash es el de siempre. */
  grupo?: string;
  piezas?: number;
};

export type CantidadDeParams = { sku: string; talla: string; cantidad: number };

export type TelaDeParams = {
  tipo: string | null;
  colorClave: string | null;
  colorHex: string | null;
  /** `PENDIENTE` mientras `datos-reales/negocio/telas.json` siga vacío. */
  procedencia: "REAL" | "PENDIENTE" | "DEMO";
};

/** Los montos nunca los pone el cliente. Mientras no exista la pieza de
 *  servidor que los calcule, el origen lo dice en vez de fingirlo. */
export type OrigenDelMonto = "servidor" | "calculado-en-la-tablet";

export type TotalDeParams = {
  moneda: "MXN";
  subtotal: number;
  tasaIva: number;
  iva: number;
  total: number;
  origen: OrigenDelMonto;
};

export type EntradaDeParams = {
  bordados: readonly EntradaDeBordado[];
  cantidades: readonly CantidadDeParams[];
  tela: TelaDeParams;
  total: TotalDeParams;
  /** Fuera del hash. */
  observaciones?: string;
  /** Fuera del hash. */
  agente?: string;
  /** Fuera del hash: la fecha de entrega se renegocia sin volver a firmar. */
  fechaEntrega?: string;
};

export type BordadoDeParams = {
  partida: string;
  sku: string;
  talla: string;
  posicion: string;
  logo: string;
  tipo: string;
  tamano: string;
  anchoMm: number | null;
  altoMm: number | null;
  hilos: readonly HiloDeParams[];
  /** Sólo con grupos de piezas (ver `EntradaDeBordado`). */
  grupo?: string;
  piezas?: number;
};

export type ParamsDeFirma = {
  formato: typeof FORMATO_PARAMS;
  bordados: readonly BordadoDeParams[];
  cantidades: readonly CantidadDeParams[];
  tela: TelaDeParams;
  total: TotalDeParams;
};

/** Redondeo explícito: sin él, dos sumas que valen lo mismo para el cliente
 *  —19.999999999999996 y 20— producen hashes distintos y piden firma otra vez
 *  sin que nada haya cambiado. El `+ 0` mata el `-0`, que serializa como `0`
 *  en JSON pero no en todos los motores. */
function redondear(n: number, decimales: number): number | null {
  if (!Number.isFinite(n)) return null;
  const f = 10 ** decimales;
  return Math.round(n * f) / f + 0;
}

/** Comparación por punto de código, NO `localeCompare`: el orden de una
 *  configuración regional cambia entre navegadores y el hash con él. */
function porTexto(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

const llaveBordado = (b: {
  partida: string;
  sku: string;
  posicion: string;
  talla: string;
  grupo?: string;
}) =>
  `${b.partida}\u0000${b.sku}\u0000${b.talla}\u0000${b.posicion}${b.grupo ? `\u0000${b.grupo}` : ""}`;

export function paramsDeLaFirma(entrada: EntradaDeParams): ParamsDeFirma {
  const bordados = entrada.bordados
    .map((b): BordadoDeParams => ({
      partida: b.partida,
      sku: b.sku,
      talla: b.talla,
      posicion: b.posicion,
      logo: b.logo,
      tipo: b.tipo,
      tamano: b.tamano,
      anchoMm: b.anchoMm === null ? null : redondear(b.anchoMm, 1),
      altoMm: b.altoMm === null ? null : redondear(b.altoMm, 1),
      hilos: b.hilos
        .map((h) => ({
          area: h.area,
          hiloClave: h.hiloClave,
          origen: h.origen,
          catalogo: h.catalogo,
        }))
        .sort((x, y) => porTexto(x.area, y.area)),
      ...(b.grupo ? { grupo: b.grupo } : {}),
      ...(b.piezas != null ? { piezas: Math.trunc(b.piezas) } : {}),
    }))
    .sort((x, y) => porTexto(llaveBordado(x), llaveBordado(y)));

  const cantidades = entrada.cantidades
    .map((c) => ({ sku: c.sku, talla: c.talla, cantidad: Math.trunc(c.cantidad) }))
    .sort((x, y) => porTexto(`${x.sku}\u0000${x.talla}`, `${y.sku}\u0000${y.talla}`));

  return {
    formato: FORMATO_PARAMS,
    bordados,
    cantidades,
    tela: {
      tipo: entrada.tela.tipo,
      colorClave: entrada.tela.colorClave,
      colorHex: entrada.tela.colorHex,
      procedencia: entrada.tela.procedencia,
    },
    total: {
      moneda: "MXN",
      subtotal: redondear(entrada.total.subtotal, 2) ?? 0,
      tasaIva: redondear(entrada.total.tasaIva, 4) ?? 0,
      iva: redondear(entrada.total.iva, 2) ?? 0,
      total: redondear(entrada.total.total, 2) ?? 0,
      origen: entrada.total.origen,
    },
  };
}

type Valor = string | number | boolean | null | readonly Valor[] | { readonly [k: string]: Valor };

function ordenar(v: Valor): Valor {
  if (Array.isArray(v)) return (v as readonly Valor[]).map(ordenar);
  if (v !== null && typeof v === "object") {
    const objeto = v as { readonly [k: string]: Valor };
    const salida: Record<string, Valor> = {};
    for (const k of Object.keys(objeto).sort(porTexto)) salida[k] = ordenar(objeto[k] as Valor);
    return salida;
  }
  return v;
}

/** El `params.json` que se guarda con la firma. Claves ordenadas y sangría
 *  fija: las mismas entradas producen SIEMPRE el mismo texto, y por lo tanto el
 *  mismo hash, en cualquier tablet y en cualquier corrida. Es legible a
 *  propósito: alguien tiene que poder abrirlo dentro de cinco años, sin este
 *  código, y entender qué se aprobó. */
export function textoDeParams(p: ParamsDeFirma): string {
  return JSON.stringify(ordenar(p as unknown as Valor), null, 2);
}

export function huellaDeParams(p: ParamsDeFirma): Promise<Huella> {
  return sha256Hex(textoDeParams(p));
}

/* ── Qué invalida la firma ─────────────────────────────────────────────────
 *
 * Una proyección por cada uno de los seis cambios. Entre las seis cubren TODOS
 * los campos de `ParamsDeFirma`: eso es lo que permite afirmar que si el hash
 * cambió, alguna de las seis lo dice. Cuando no lo dice —porque alguien agregó
 * un campo y olvidó proyectarlo— se reporta como `desconocido`, en vez de dejar
 * pasar una firma sobre parámetros que ya no son los firmados. */
const PROYECCION: Record<CambioQueInvalida, (p: ParamsDeFirma) => Valor> = {
  medida: (p) => p.bordados.map((b) => [llaveBordado(b), b.tamano, b.anchoMm, b.altoMm]),
  posicion: (p) => p.bordados.map((b) => [llaveBordado(b), b.logo, b.tipo]),
  hilo: (p) => p.bordados.map((b) => [llaveBordado(b), b.hilos as readonly Valor[]]),
  tela: (p) => p.tela,
  /* Con grupos de piezas, cuántas piezas lleva cada bordado también es
   * «las cantidades»: pasar 3 piezas de un logotipo a otro no mueve el total. */
  cantidades: (p) => [
    p.cantidades,
    p.bordados.map((b) => [llaveBordado(b), b.grupo ?? null, b.piezas ?? null]),
  ],
  total: (p) => p.total,
};

/** Cómo se le dice a cada cambio en el mostrador. Ni "parámetro modificado" ni
 *  el nombre del campo: lo que la vendedora le va a decir al cliente. */
const EN_MOSTRADOR: Record<CambioQueInvalida, string> = {
  medida: "la medida del bordado",
  posicion: "dónde va el bordado",
  hilo: "el color del hilo",
  tela: "la tela",
  cantidades: "las cantidades",
  total: "el total",
};

export type Invalidacion = {
  invalida: boolean;
  cambios: CambioQueInvalida[];
  /** `true` cuando los parámetros cambiaron y ninguna de las seis proyecciones
   *  lo explica. Es un defecto de este módulo, y se grita. */
  desconocido: boolean;
  /** En lenguaje de mostrador. `null` cuando no hay nada que avisar. */
  aviso: string | null;
  /** Para `Evidencia.motivoDeInvalidacion`: corto y técnico. */
  motivo: string | null;
};

export function avisoDeInvalidacion(cambios: readonly CambioQueInvalida[]): string {
  const frases = cambios.map((c) => EN_MOSTRADOR[c]);
  const lista =
    frases.length <= 1
      ? (frases[0] ?? "el pedido")
      : `${frases.slice(0, -1).join(", ")} y ${frases[frases.length - 1]}`;
  return (
    `Se cambió ${lista} después de que el cliente firmó. Esa firma ya no vale: ` +
    "el cliente aprobó otra cosa. Pídele que firme otra vez."
  );
}

export const AVISO_CAMBIO_SIN_NOMBRE =
  "El pedido cambió después de firmar y el sistema no puede decir exactamente en qué. " +
  "Por seguridad hay que volver a pedir la firma, y esto se reporta a sistemas.";

export function compararParams(antes: ParamsDeFirma, despues: ParamsDeFirma): Invalidacion {
  const cambios = CAMBIOS_QUE_INVALIDAN.filter(
    (c) =>
      JSON.stringify(ordenar(PROYECCION[c](antes))) !==
      JSON.stringify(ordenar(PROYECCION[c](despues))),
  );
  const mismoTexto = textoDeParams(antes) === textoDeParams(despues);
  const desconocido = !mismoTexto && cambios.length === 0;
  const invalida = cambios.length > 0 || desconocido;
  return {
    invalida,
    cambios: [...cambios],
    desconocido,
    aviso: !invalida ? null : desconocido ? AVISO_CAMBIO_SIN_NOMBRE : avisoDeInvalidacion(cambios),
    motivo: !invalida ? null : desconocido ? "cambio-no-clasificado" : cambios.join(","),
  };
}

export type RevisionDeFirma = Invalidacion & {
  /** Lo que la pantalla necesita saber: si hay que volver a pedir el trazo. */
  hayQueVolverAFirmar: boolean;
  /** `true` cuando hay trazo y sigue valiendo para los parámetros de ahora. */
  vigente: boolean;
};

/** La pregunta que hace la pantalla del resumen en cada render: ¿la firma que
 *  tengo sigue valiendo para lo que hay ahora en el pedido? */
export function revisarFirma(entrada: {
  /** Los parámetros con los que se firmó. `null` si todavía no se ha firmado. */
  firmadoCon: ParamsDeFirma | null;
  /** Los parámetros de ahora. */
  ahora: ParamsDeFirma;
  hayTrazo: boolean;
}): RevisionDeFirma {
  if (!entrada.hayTrazo || !entrada.firmadoCon) {
    return {
      invalida: false,
      cambios: [],
      desconocido: false,
      aviso: null,
      motivo: null,
      hayQueVolverAFirmar: false,
      vigente: false,
    };
  }
  const r = compararParams(entrada.firmadoCon, entrada.ahora);
  return { ...r, hayQueVolverAFirmar: r.invalida, vigente: !r.invalida };
}

/** ¿LA EVIDENCIA YA ARMADA SIGUE SIENDO DE ESTE PEDIDO? Se arma al tocar
 *  «Firmar el pedido», ANTES del trazo. Si entre ese toque y el trazo el pedido
 *  cambia (se regresa a 5.1 y se edita), la captura y las huellas describen el
 *  pedido viejo: hay que tirarlas y volver a pedir «Firmar el pedido». Con
 *  trazo ya hecho no se mira aquí: eso lo resuelve `revisarFirma`. */
export function evidenciaVencida(entrada: {
  armadaCon: ParamsDeFirma | null;
  ahora: ParamsDeFirma;
  hayTrazo: boolean;
}): boolean {
  if (entrada.hayTrazo || !entrada.armadaCon) return false;
  return compararParams(entrada.armadaCon, entrada.ahora).invalida;
}

/** UN TOQUE NO ES FIRMA. Un roce del recuadro (dedo que baja y sube sin
 *  moverse) dejaba un PNG en blanco que contaba como firma. Para valer, el
 *  trazo necesita al menos `TRAZO_MINIMO.puntos` movimientos y
 *  `TRAZO_MINIMO.recorridoPx` píxeles de recorrido acumulado. */
export const TRAZO_MINIMO = { puntos: 3, recorridoPx: 20 } as const;
export function esTrazoDeFirma(puntos: number, recorridoPx: number): boolean {
  return puntos >= TRAZO_MINIMO.puntos && recorridoPx >= TRAZO_MINIMO.recorridoPx;
}

/* ── El texto legal, que es dato y no cadena suelta ────────────────────────
 *
 * Vive en `datos-reales/negocio/textos-legales.json` con su procedencia. Aquí
 * solo se lee. La colección `textos` es la de los textos APROBADOS y está
 * vacía a propósito: mientras un abogado no revise nada, lo que se muestra es
 * el provisional, MARCADO en pantalla y en el papel. Un provisional no se
 * promueve a aprobado: se reemplaza. */

type TextoLegalJson = {
  clave: string;
  titulo: string;
  texto: string;
  version: string;
  vigenteDesde: string;
  revisadoPorAbogado: boolean;
  revisadoPor: string | null;
  estado: string;
};

const LEGALES = legalesJson as unknown as {
  aprobadoPorAbogado: boolean;
  textos: TextoLegalJson[];
  provisionalNoRevisado: {
    advertencia: string;
    consentimiento: TextoLegalJson;
    avisoTrazoBiometrico: TextoLegalJson;
  };
};

export type ClaveLegal = "consentimiento" | "aviso-trazo-biometrico";

export type TextoParaFirmar = TextoLegalJson & {
  revisado: boolean;
  /** La advertencia que la pantalla tiene que enseñar mientras no haya
   *  revisión. `null` cuando el texto ya lo revisó un abogado. */
  advertencia: string | null;
};

export function textoLegal(clave: ClaveLegal): TextoParaFirmar {
  const aprobado = LEGALES.textos.find((t) => t.clave === clave && t.revisadoPorAbogado);
  if (aprobado) return { ...aprobado, revisado: true, advertencia: null };
  const p = LEGALES.provisionalNoRevisado;
  const base = clave === "consentimiento" ? p.consentimiento : p.avisoTrazoBiometrico;
  return { ...base, revisado: false, advertencia: p.advertencia };
}

/** La advertencia corta que cabe bajo la casilla. La larga vive en el JSON y se
 *  imprime completa en el documento. */
export const PENDIENTE_DE_ABOGADO = "Texto provisional, pendiente de revisión legal.";

/** El consentimiento tal como queda guardado con la firma.
 *
 *  La `version` lleva la CLAVE y la VERSIÓN pegadas —`consentimiento@0.1-provisional`—
 *  porque es lo que pide `reglaDeVersionado` del archivo de datos: si el texto
 *  cambia y la firma no dice qué versión se aceptó, la evidencia no prueba
 *  nada. El texto íntegro va aparte, porque lo firmado es lo que se leyó. */
export function consentimientoAceptado(
  t: TextoParaFirmar,
  ahora: Date = new Date(),
): Consentimiento {
  return { texto: t.texto, version: `${t.clave}@${t.version}`, aceptadoEn: ahora.toISOString() };
}

/* ── Dónde se firmó ────────────────────────────────────────────────────────
 *
 * NO SE PIDE GEOLOCALIZACIÓN AL NAVEGADOR. En una tablet de mostrador el
 * permiso se le pediría al cliente que está firmando, y lo único que
 * produciría de forma fiable es un "denegado" —o peor, una coordenada del
 * proveedor de internet a treinta kilómetros—. La sucursal viene de su ficha.
 *
 * HUECO DECLARADO: las fichas de sucursal de `datos-reales/` no traen
 * coordenadas. Mientras no las traigan, `lat` y `lng` van en `null`, que es
 * exactamente lo que el contrato permite. No se buscan en un mapa ni se
 * estiman: una coordenada inventada en un expediente es peor que ninguna. */
export const SUCURSALES_SIN_COORDENADAS =
  "Las fichas de sucursal no traen latitud y longitud. La evidencia guarda la clave de la " +
  "sucursal y deja las coordenadas en null hasta que el dato exista.";

export function contextoDeFirma(e: {
  sucursal: string;
  versionApp: string;
  colaboradora?: string | null;
  coordenadas?: { lat: number; lng: number } | null;
}): ContextoDeFirma {
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  return {
    sucursal: {
      clave: e.sucursal,
      lat: e.coordenadas?.lat ?? null,
      lng: e.coordenadas?.lng ?? null,
    },
    dispositivo: dispositivoDe(ua),
    userAgent: ua,
    /* Hoy no hay sesión de colaboradora en la tablet: PENDIENTE declarado, no
     * una cadena vacía que parezca dato. */
    colaboradora: e.colaboradora ?? null,
    versionApp: e.versionApp,
  };
}

function dispositivoDe(ua: string): string {
  if (!ua) return "sin-navegador";
  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && /Mobile/i.test(ua))) return "tablet-ipad";
  if (/Android/i.test(ua)) return /Mobile/i.test(ua) ? "celular-android" : "tablet-android";
  if (/iPhone/i.test(ua)) return "celular-iphone";
  return "escritorio";
}

/* ── Armar la evidencia ────────────────────────────────────────────────────
 *
 * El orden de los tres hashes en el payload lo fija `armarPayload` de
 * `evidencia-firma.ts`. Aquí no se redefine: se construye. */

export type EvidenciaArmada = {
  folioProvisional: string;
  sha256Preview: string;
  sha256Posicion: string;
  sha256Params: string;
  params: string;
  payload: string;
  timestampCliente: string;
  hashCortoPosicion: string;
  hashCortoParams: string;
  /** Todo lo que la pantalla y el papel tienen que decir en voz alta. Vacío
   *  solo cuando de verdad no falta nada. */
  avisos: string[];
};

export async function armarEvidencia(e: {
  folioProvisional: string;
  captura: Captura;
  params: ParamsDeFirma;
  ahora?: Date;
}): Promise<EvidenciaArmada> {
  const huellaParams = await huellaDeParams(e.params);
  const timestampCliente = (e.ahora ?? new Date()).toISOString();
  const sha256Preview = SIN_SIMULADOR;
  const sha256Posicion = e.captura.sha256;
  const sha256Params = huellaParams.hex;

  const avisos: string[] = [];
  /* Se imprime tal cual: el hueco se declara. */
  avisos.push(
    "Simulación sobre tela: no existe todavía, así que la huella del simulador dice " +
      `"${SIN_SIMULADOR}".`,
  );
  if (e.captura.aviso) avisos.push(e.captura.aviso);
  if (huellaParams.aviso) avisos.push(huellaParams.aviso);
  if (!textoLegal("consentimiento").revisado) {
    avisos.push(
      "El texto que el cliente aceptó es provisional: no lo ha revisado un abogado. " +
        "Pendiente declarado, no resuelto.",
    );
  }
  if (e.params.total.origen !== "servidor") {
    avisos.push("El total lo calculó la tablet: todavía no hay servidor que lo confirme.");
  }
  avisos.push(`Sello del servidor y constancia NOM-151: ${SIN_CONSTANCIA}.`);

  return {
    folioProvisional: e.folioProvisional,
    sha256Preview,
    sha256Posicion,
    sha256Params,
    params: textoDeParams(e.params),
    payload: armarPayload({
      sha256Preview,
      sha256Posicion,
      sha256Params,
      timestampCliente,
      folioProvisional: e.folioProvisional,
    }),
    timestampCliente,
    hashCortoPosicion: hashCorto(sha256Posicion),
    hashCortoParams: hashCorto(sha256Params),
    avisos,
  };
}

/* ── Lo que vio el cliente, bordado por bordado, para el store ─────────────
 *
 * `revisarFirma` compara los parámetros ENTEROS y vive en la pantalla del
 * cierre: si alguien cambia la medida en el ajuste con esa pantalla
 * desmontada, nadie pregunta. Estas funciones son las que usa el store
 * (`pedido-erp.tsx`) para hacer la misma pregunta en el momento de escribir.
 *
 * DOS TEXTOS POR BORDADO, UNO POR HASH. `preview` es lo que entra a dibujar la
 * previsualización (lo que alimenta `sha256Posicion`); `params` es lo que entra
 * a `sha256Params`. Se compara EL TEXTO QUE SE HASHEA y no el hash: el mismo
 * texto da el mismo SHA-256 y otro texto da otro, así que la respuesta es la
 * misma, y no obliga a esperar a `crypto.subtle` dentro de un `setState`.
 *
 * NO SE VUELVE A DIBUJAR NADA. La captura se hace una vez; aquí solo se mira si
 * las ENTRADAS de ese dibujo cambiaron. Si no cambiaron, el PNG guardado sigue
 * siendo lo que el cliente vio.
 *
 * LO QUE QUEDA FUERA, a propósito: la nota para quien borda, el nombre para
 * mostrar del logotipo, la confianza del ajuste, el contorno trazado, los
 * píxeles del PNG para el ERP, si la medida la fijó una persona, si el mapa de
 * hilos se confirmó, y `generado`. Ninguno cambia lo que el cliente tuvo
 * enfrente; invalidar por ellos enseñaría a mostrador a re-firmar por reflejo. */

type EleccionVista = Pick<
  import("@/lib/calculo").Eleccion,
  "modo" | "logo" | "logoNombre" | "arte" | "tamano" | "tipo" | "texto" | "fondo" | "mapaHilos"
>;

export type HuellaDeBordado = { preview: string; params: string };
/** Llave `partida \0 sku \0 posición` → sus dos textos. */
export type HuellasDelPedido = Readonly<Record<string, HuellaDeBordado>>;

const aTexto = (v: unknown) => JSON.stringify(ordenar(v as Valor));

/** Solo cuentan los bordados que el pedido cobra: los mismos que
 *  `Paso4Cerrar` manda a `paramsDeLaFirma`. */
export function eleccionCuenta(el: EleccionVista | undefined): boolean {
  return !!el && (!!el.logo || !!el.texto?.texto?.trim());
}

export function huellaDeBordado(el: EleccionVista, posicion: string): HuellaDeBordado {
  const a = (el.arte ?? null) as import("@/lib/calculo").ArteAjustado | null;
  const mm = (cm: number | null | undefined) => (cm == null ? null : redondear(cm * 10, 1));
  const medida = {
    tamano: el.tamano,
    claveTamano: a?.claveTamano ?? "",
    anchoMm: mm(a?.anchoCm),
    altoMm: mm(a?.altoCm),
    aro: a?.aro ?? null,
    posicionAjuste: a?.posicionAjuste ?? null,
  };
  const hilos = (el.mapaHilos?.areas ?? [])
    .map((x) => ({ id: x.id, color: x.color, hiloClave: x.hiloClave }))
    .sort((x, y) => porTexto(x.id, y.id));
  const fondo = el.fondo?.decision ?? null;
  /* El arte del cliente viaja incrustado en `logoNombre` como data URL: ESE
   * es el dibujo. Un nombre para mostrar no lo es. */
  const imagen = el.logoNombre?.startsWith("data:") ? el.logoNombre : null;
  return {
    preview: aTexto({
      posicion,
      modo: el.modo,
      logo: el.logo,
      imagen,
      /* La pieza enfocada sólo mueve la previa: no tira la firma. */
      texto:
        el.modo === "texto"
          ? { ...el.texto, piezaEnVista: undefined, textoAntesDePorPieza: undefined }
          : null,
      ...medida,
      fondo,
      hilos,
    }),
    /* LA IMAGEN QUE VIAJA AL NT (Diego, 2026-10-07): elegir «Así se va a
     * bordar» cambia el arte que recibe el NT, así que, después de generar,
     * tira la firma como cualquier otro cambio de arte. Sólo entra si no es
     * la de siempre: las huellas de los pedidos de antes no se mueven. */
    params: aTexto({
      posicion,
      logo: el.logo,
      tipo: el.tipo,
      ...medida,
      fondo,
      hilos,
      ...(a?.imagenAlNt === "bordar" ? { imagenAlNt: "bordar" } : {}),
    }),
  };
}

/** ¿Este cambio a UNA elección altera lo que el cliente vio? */
export function cambioLoQueSeVio(
  antes: EleccionVista | undefined,
  despues: EleccionVista | undefined,
  posicion: string,
): boolean {
  const cuentaAntes = eleccionCuenta(antes);
  const cuentaDespues = eleccionCuenta(despues);
  if (!cuentaAntes && !cuentaDespues) return false;
  if (cuentaAntes !== cuentaDespues) return true;
  const x = huellaDeBordado(antes!, posicion);
  const y = huellaDeBordado(despues!, posicion);
  return x.preview !== y.preview || x.params !== y.params;
}

type PartidaVista = {
  id: string;
  renglones: readonly {
    sku: string;
    cantidad: number;
    elecciones: Readonly<Record<string, EleccionVista>>;
    /** Grupos de piezas (2026-12-09): los juegos apartados de la talla. */
    grupos?: readonly {
      id: string;
      cantidad: number;
      elecciones: Readonly<Record<string, EleccionVista>>;
    }[];
    grupoActivo?: string;
  }[];
};

export const llaveDeEleccion = (partida: string, sku: string, posicion: string) =>
  `${partida}\u0000${sku}\u0000${posicion}`;

export function huellasDelPedido(partidas: readonly PartidaVista[]): HuellasDelPedido {
  const salida: Record<string, HuellaDeBordado> = {};
  for (const p of partidas)
    for (const r of p.renglones) {
      if (r.cantidad <= 0) continue;
      /* GRUPOS DE PIEZAS (2026-12-09): lo firmado incluye TODOS los grupos de la
       * talla, cada uno con su llave estable y CON SUS PIEZAS (pasar 3 piezas
       * de un logotipo a otro cambia lo que se borda, aunque el total no se
       * mueva). Una talla sin grupos conserva su llave y su huella de siempre. */
      const conGrupos = (r.grupos?.length ?? 0) > 0;
      for (const j of juegosDe(r))
        for (const [posicion, el] of Object.entries(j.elecciones))
          if (eleccionCuenta(el)) {
            const h = huellaDeBordado(el, posicion);
            salida[llaveDeEleccion(p.id, j.llave, posicion)] = conGrupos
              ? { preview: h.preview, params: `${h.params}|piezas:${j.cantidad}` }
              : h;
          }
    }
  return salida;
}

/** LA DIGITALIZACIÓN COMO PRODUCTO ENTRA EN LO FIRMADO (Diego, 2026-11-04).
 *  Una huella por suelta, con llave `suelta \u0000 <id>`: cambiar su modo, su
 *  logotipo, su técnica, su tamaño o su posición planeada tira la firma igual
 *  que un bordado. Sin dependencias en tiempo de carga (`digitalizacion-suelta`
 *  sólo como tipo). */
export function huellasDeSueltas(
  sueltas: readonly import("@/lib/digitalizacion-suelta").DigitalizacionSuelta[],
): HuellasDelPedido {
  const salida: Record<string, HuellaDeBordado> = {};
  for (const s of sueltas) {
    const pos = s.posicionPlaneada?.clave ?? "";
    const base = { modo: s.modo, tecnica: s.tecnica, tamano: s.tamanoPlaneado, posicion: pos };
    const el = s.modo === "logo" ? s.eleccion : undefined;
    const h = el
      ? huellaDeBordado({ ...el, modo: "imagen", tipo: s.tecnica, tamano: s.tamanoPlaneado }, pos)
      : { preview: "", params: "" };
    salida[llaveDeEleccion("suelta", s.id, pos)] = {
      preview: aTexto({ ...base, preview: h.preview }),
      params: aTexto({ ...base, params: h.params }),
    };
  }
  return salida;
}

export type RevisionDeLoFirmado = {
  invalida: boolean;
  /** Qué hash dejó de coincidir. */
  cambioPreview: boolean;
  cambioParams: boolean;
  /** Los bordados que cambiaron, aparecieron o desaparecieron. */
  llaves: string[];
  /** En lenguaje de mostrador. */
  aviso: string | null;
};

export const AVISO_BORDADO_CAMBIO =
  "Se cambió el bordado después de que el cliente firmó. Esa firma ya no vale: " +
  "el cliente aprobó otra cosa. Vuelve a generar el bordado y pídele que firme otra vez.";

export function revisarLoFirmado(
  firmadoSobre: HuellasDelPedido,
  ahora: HuellasDelPedido,
): RevisionDeLoFirmado {
  const llaves = [...new Set([...Object.keys(firmadoSobre), ...Object.keys(ahora)])].sort(porTexto);
  let cambioPreview = false;
  let cambioParams = false;
  const cambiadas: string[] = [];
  for (const k of llaves) {
    const a = firmadoSobre[k];
    const b = ahora[k];
    const p = a?.preview !== b?.preview;
    const q = a?.params !== b?.params;
    if (p) cambioPreview = true;
    if (q) cambioParams = true;
    if (p || q) cambiadas.push(k);
  }
  const invalida = cambiadas.length > 0;
  return {
    invalida,
    cambioPreview,
    cambioParams,
    llaves: cambiadas,
    aviso: invalida ? AVISO_BORDADO_CAMBIO : null,
  };
}
