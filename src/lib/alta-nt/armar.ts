import type { ArteAjustado, Eleccion } from "@/lib/calculo";
import { claveDeTamano, opcionTamano as opcionDelMediano } from "@/lib/clave-tamano";
import { SE_PUEDE_EMPAREJAR, cveColorDelErp } from "@/lib/catalogo-hilos";
import {
  derivarTamano,
  xmlDeContorno,
  type Hilo,
  type Punto,
  type Segmento,
  type TipoLogotipo,
} from "@/lib/logo-compilador";
import {
  faltaParaSolicitar,
  LARGOS,
  NOMBRE_TAMANO_ERP,
  xmlDePosiciones,
  type SolicitudLogotipo,
} from "@/lib/logo-alta";
import type { Resultado } from "@/lib/logo-imagen";
import {
  conValor,
  esPendiente,
  pendiente,
  type AltaDeLogotipoNT,
  type Campo,
  type HilosDelAlta,
  type ImagenDelAlta,
} from "@/lib/alta-nt/contrato";

/* EL ÚNICO ARMADOR DEL ALTA · lo usan /logotipo y el cierre del pedido.
 *
 * Antes había dos caminos: `/logotipo` armaba la solicitud en la pantalla
 * (`EnvioAlSistema` → `armarSolicitud` → simulacro) y el pedido no armaba
 * nada. Ahora los dos traducen lo suyo a `EntradaDelAlta` —`entradaDesdeResultado`
 * y `entradaDesdeEleccion`— y de ahí en adelante es UNA sola cuenta: la misma
 * medida, la misma clave de tamaño (`clave-tamano.ts`), el mismo XML del
 * contorno (`xmlDeContorno`), las mismas reglas del ERP (`faltaParaSolicitar`).
 *
 * Pura y determinista: la misma entrada da la misma alta, byte por byte, y la
 * misma llave de idempotencia. Lo único que necesita DOM —pasar el arte a JPG
 * de 350 px— vive aparte, en `imagen.ts`, y entra ya hecho. */

export type EntradaDelAlta = {
  /** Lo escribe quien atiende. Vacío = falta, no se inventa. */
  descripcion: string;
  cliente: { clave: string; esMostrador: boolean };
  sucursal: string;
  /** Quien atiende (el agente): candidato de `agente` y `Usuario` del contorno. */
  usuario: string;
  /** El usuario VERIFICADO de la sesión, que es lo que pide `qgenera`
   *  (`varchar(15)`). En el navegador no se tiene: lo pone el servidor
   *  (`entrada.ts`). Sin él, `qgenera` va pendiente — antes se llenaba con el
   *  nombre del agente, texto libre de hasta 80 caracteres. */
  usuarioDeSesion?: string | null;
  /** El texto de la técnica, como la nombra la plataforma. */
  tecnica: string;
  tipo: TipoLogotipo;
  anchoCm: number | null;
  altoCm: number | null;
  aro: number | null;
  vertices: readonly Punto[];
  segmentos: readonly Segmento[];
  hilos: readonly Hilo[];
  /** Si las claves de hilo salieron del catálogo de prueba. */
  hilosDeCatalogoDemo: boolean;
  /** La clave de tamaño si ya se resolvió o se eligió; si no, se resuelve aquí. */
  claveTamano?: string | null;
  opcionTamano?: number | null;
  observacion?: string;
  celular?: string;
  correo?: string;
  /** El JPG ya hecho (`imagen.ts`), o `null` con su motivo. */
  imagen: ImagenDelAlta | null;
  motivoSinImagen?: string;
};

const PENDIENTE_TEXTO_CATALOGO =
  "viaja como el TEXTO exacto del catálogo del NT (Spu_SolLogObtieneTamañoLogo), que todavía no tenemos";

/** El XML de la parte 2: `<Hilos><Hilo ClaveHilo=".." NumeroHilo="1" /></Hilos>`.
 *  `ClaveHilo` es el `cve_color` de `pvcatcolor`, NO la clave IRIS: el SP lo
 *  inserta tal cual en `pvcatlogohil.cve_color` VARCHAR(2)
 *  (`Spu_SolLogInsertaHilos.sql:19-21`). Un hilo sin `cve_color` conocido
 *  conserva su IRIS como candidato y `hilosSinCveColor` lo declara: quien arma
 *  el alta lo manda como pendiente, no como dato. */
export function xmlDeHilos(hilos: readonly Hilo[]): string {
  const filas = hilos
    .map((h, i) => {
      const clave = cveColorDelErp(h.clave) ?? h.clave.trim();
      return `<Hilo ClaveHilo="${escapar(clave)}" NumeroHilo="${i + 1}" />`;
    })
    .join("");
  return `<Hilos>${filas}</Hilos>`;
}

/** Las claves IRIS que no tienen `cve_color` en el volcado de pvcatcolor. */
export const hilosSinCveColor = (hilos: readonly Hilo[]): string[] =>
  hilos.map((h) => h.clave.trim()).filter((c) => c && cveColorDelErp(c) == null);

const escapar = (v: string): string =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** FNV-1a de 64 bits, en hexadecimal. No es criptografía: es una llave estable
 *  para que la fachada reconozca un reintento de la misma alta. */
function huella(texto: string): string {
  let h = 0xcbf29ce484222325n;
  const primo = 0x100000001b3n;
  const mascara = 0xffffffffffffffffn;
  for (let i = 0; i < texto.length; i += 1) {
    h ^= BigInt(texto.charCodeAt(i));
    h = (h * primo) & mascara;
  }
  return h.toString(16).padStart(16, "0");
}

export const MOTIVO_QGENERA_SIN_SESION =
  "qgenera es el usuario de la sesión (varchar(15)) y no hay usuario verificado: " +
  "no se llena con el nombre del agente.";

/** `qgenera` con el usuario verificado de la sesión, o pendiente con su
 *  motivo. Nunca se corta a 15. */
export function qgeneraDe(usuarioDeSesion: string | null | undefined): Campo<string> {
  const id = (usuarioDeSesion ?? "").trim();
  if (!id) return pendiente(MOTIVO_QGENERA_SIN_SESION);
  if (id.length > LARGOS.qgenera)
    return pendiente(
      `El usuario de la sesión tiene ${id.length} caracteres y qgenera admite ${LARGOS.qgenera} ` +
        "(varchar(15)); falta el usuario del NT que le corresponde. No se corta.",
    );
  return conValor(id);
}

/** Centímetros como los guarda el ERP: truncados a un decimal, sin redondear
 *  (`00-REPORTE.md:65`). 12.96 → "12.9". */
export const cmDelErp = (cm: number): string => (Math.trunc(cm * 10 + 1e-9) / 10).toFixed(1);

/** Reescribe el `Usuario` de cada `<Partida>` del contorno. */
export const conUsuarioEnContorno = (xml: string, usuario: string): string =>
  xml.replace(
    /Usuario="[^"]*"/g,
    `Usuario="${usuario.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")}"`,
  );

export function armarAltaDelLogotipo(e: EntradaDelAlta): AltaDeLogotipoNT {
  const medida = e.anchoCm != null && e.altoCm != null;
  const idTamano = medida ? derivarTamano(e.anchoCm!, e.altoCm!, e.tipo) : null;
  const tecnica = e.tecnica.trim();
  const usuario = e.usuario.trim();

  /* La clave de tamaño: la que ya se resolvió, o la que resuelve el catálogo
   * cuando deja una sola candidata. Si deja varias, se pregunta: pendiente. */
  const claveDada = (e.claveTamano ?? "").trim();
  const resolucion = !claveDada && idTamano && tecnica ? claveDeTamano(tecnica, idTamano) : null;
  const cvetamano: Campo<string> = claveDada
    ? conValor(claveDada)
    : resolucion?.clave
      ? conValor(resolucion.clave)
      : pendiente(
          resolucion?.mensaje ??
            (medida
              ? "La medida no cae en ningún tamaño del catálogo para esta técnica."
              : "Sin medida no hay tamaño, y sin tamaño no hay clave."),
        );

  const opcion =
    e.opcionTamano !== undefined
      ? e.opcionTamano
      : idTamano && tecnica && medida
        ? opcionDelMediano(tecnica, idTamano, e.anchoCm!, e.altoCm!).indiceErp
        : null;

  const claves = e.hilos.map((h) => h.clave.trim()).filter(Boolean);
  const hilos: HilosDelAlta = {
    xml:
      claves.length === 0
        ? conValor(xmlDeHilos([]))
        : e.hilosDeCatalogoDemo
          ? pendiente(
              "Las claves de hilo salieron del catálogo de prueba: falta la tabla de claves del NT (Spu_SolLogObtieneColoresHilo).",
              xmlDeHilos(e.hilos),
            )
          : hilosSinCveColor(e.hilos).length > 0
            ? pendiente(
                `Los hilos ${hilosSinCveColor(e.hilos).join(", ")} no tienen cve_color en pvcatcolor (volcado del ERP): el NT guarda esa clave interna, no la IRIS, así que no se pueden mandar.`,
                xmlDeHilos(e.hilos),
              )
            : conValor(xmlDeHilos(e.hilos)),
    cuantos: e.hilos.length,
    claves,
  };

  const parametros: AltaDeLogotipoNT["parametros"] = {
    descripcion: conValor(e.descripcion.trim()),
    cve_cte: conValor(e.cliente.clave.trim()),
    cve_sucursal: conValor(e.sucursal.trim()),
    tipologo: pendiente(`La técnica ${PENDIENTE_TEXTO_CATALOGO}.`, tecnica || undefined),
    tamano: pendiente(
      `El tamaño ${PENDIENTE_TEXTO_CATALOGO}.`,
      idTamano ? NOMBRE_TAMANO_ERP[idTamano] : undefined,
    ),
    agente: pendiente("Falta el catálogo de agentes por sucursal del NT.", usuario || undefined),
    ancho: conValor(medida ? cmDelErp(e.anchoCm!) : ""),
    alto: conValor(medida ? cmDelErp(e.altoCm!) : ""),
    cve_tipotela: pendiente("Falta el catálogo de telas de muestra del NT."),
    art: pendiente("El par (art, clave) tiene que existir en el catálogo del NT, que no tenemos."),
    num_hilos: conValor(String(e.hilos.length)),
    qgenera: qgeneraDe(e.usuarioDeSesion),
    observacion: conValor((e.observacion ?? "").trim()),
    cvetamano,
    cve_logotipo: null,
    tieneImagen: conValor(e.imagen ? 1 : 0),
    tipo: conValor("N"),
    celular: conValor(Number((e.celular ?? "").replace(/\D/g, "")) || 0),
    correo: conValor((e.correo ?? "").trim()),
    opcionTamano: conValor(opcion ?? null),
    duplica: conValor(""),
    colorRibete:
      e.tipo === 4
        ? pendiente("Obligatorio en esta técnica; falta el catálogo de colores de ribete.")
        : conValor(""),
    idTipoVinil:
      e.tipo === 8
        ? pendiente("Obligatorio en vinil; falta el catálogo de tipos de vinil.")
        : conValor(0),
    xmlPosiciones: pendiente(
      "Depende del catálogo de posiciones por tipo de prenda del NT (spu_PosicionesPorTipoPrenda_Sel).",
      xmlDePosiciones([]),
    ),
    /* `Usuario` del contorno es el que GENERA (`cve_usuario`, el mismo que
     * `qgenera`), no el agente: `06-alta-y-uso-en-pedido.md:67`. El servidor
     * lo vuelve a poner con el usuario de sesión (`entrada.ts`). */
    xmlContorno: conValor(
      xmlDeContorno(e.segmentos, "", e.aro ?? 0, (e.usuarioDeSesion ?? "").trim()),
    ),
  };

  const reglasDelErp =
    e.aro == null
      ? []
      : faltaParaSolicitar({
          tipo: e.tipo,
          aro: e.aro,
          anchoCm: e.anchoCm,
          altoCm: e.altoCm,
          vertices: e.vertices,
          hilos: e.hilos,
          ...(claveDada || resolucion?.clave
            ? { claveTamano: claveDada || resolucion!.clave! }
            : {}),
          descripcion: e.descripcion,
        });

  const imagen: AltaDeLogotipoNT["imagen"] = e.imagen
    ? conValor(e.imagen)
    : pendiente(e.motivoSinImagen ?? "Todavía no se preparó el JPG de 350 px para el NT.");

  const formularioDeImagen: AltaDeLogotipoNT["formularioDeImagen"] = {
    Sucursal: e.sucursal.trim(),
    sucursalLogo: "",
    NombreLogo: null,
    logosOriginal: "",
  };

  return {
    parametros,
    hilos,
    imagen,
    formularioDeImagen,
    contexto: {
      clienteEsMostrador: e.cliente.esMostrador,
      tipoLogotipo: e.tipo,
      reglasDelErp,
      idempotencia: huella(
        JSON.stringify({ parametros, hilos, imagen, formularioDeImagen, m: e.cliente.esMostrador }),
      ),
    },
  };
}

/* ── Las dos puertas de entrada ───────────────────────────────────────────── */

export type ContextoDelAlta = {
  cliente: { clave: string; esMostrador: boolean };
  sucursal: string;
  usuario: string;
  imagen: ImagenDelAlta | null;
  motivoSinImagen?: string;
  descripcion?: string;
  observacion?: string;
  celular?: string;
  correo?: string;
};

const conImagen = (c: ContextoDelAlta) => ({
  imagen: c.imagen,
  ...(c.motivoSinImagen ? { motivoSinImagen: c.motivoSinImagen } : {}),
  ...(c.observacion ? { observacion: c.observacion } : {}),
  ...(c.celular ? { celular: c.celular } : {}),
  ...(c.correo ? { correo: c.correo } : {}),
});

/** /logotipo: el resultado del compilador. */
export function entradaDesdeResultado(
  r: Resultado,
  c: ContextoDelAlta & { tecnica: string },
): EntradaDelAlta {
  return {
    descripcion: c.descripcion ?? r.descripcion,
    cliente: c.cliente,
    sucursal: c.sucursal,
    usuario: c.usuario,
    tecnica: c.tecnica,
    tipo: r.tipo,
    anchoCm: r.anchoCm,
    altoCm: r.altoCm,
    aro: r.aro,
    vertices: r.vertices,
    segmentos: r.segmentos,
    hilos: r.hilos,
    hilosDeCatalogoDemo: !SE_PUEDE_EMPAREJAR,
    claveTamano: r.claveTamano?.clave ?? null,
    ...(r.opcionTamano != null ? { opcionTamano: r.opcionTamano } : {}),
    ...conImagen(c),
  };
}

/** Los hilos del mapa del pedido, uno por clave, en el orden del mapa. */
function hilosDelMapa(e: Eleccion): Hilo[] {
  const vistos = new Map<string, Hilo>();
  for (const a of e.mapaHilos?.areas ?? []) {
    const clave = (a.hiloClave ?? "").trim();
    if (!clave || vistos.has(clave)) continue;
    vistos.set(clave, { clave, nombre: a.hiloNombre ?? "", rgb: a.hiloRgb ?? "" });
  }
  return [...vistos.values()];
}

const SIN_ARTE: ArteAjustado = {
  aro: null,
  anchoCm: null,
  altoCm: null,
  vertices: [],
  segmentos: [],
  claveTamano: "",
  confianza: 0,
  anchoPx: 0,
  altoPx: 0,
};

/** El pedido: la elección del bordado, con lo que el ajuste dejó en `arte`.
 *  `tipo` lo resuelve quien llama con `tecnicaDelCompilador(e.tipo)`. */
export function entradaDesdeEleccion(
  e: Eleccion,
  c: ContextoDelAlta & { tipo: TipoLogotipo },
): EntradaDelAlta {
  const a = e.arte ?? SIN_ARTE;
  return {
    descripcion: c.descripcion ?? "",
    cliente: c.cliente,
    sucursal: c.sucursal,
    usuario: c.usuario,
    tecnica: e.tipo,
    tipo: c.tipo,
    anchoCm: a.anchoCm,
    altoCm: a.altoCm,
    aro: a.aro,
    vertices: a.vertices,
    segmentos: a.segmentos,
    hilos: hilosDelMapa(e),
    hilosDeCatalogoDemo: e.mapaHilos?.catalogoDemo ?? !SE_PUEDE_EMPAREJAR,
    claveTamano: a.claveTamano || null,
    ...conImagen(c),
  };
}

/* ── Para el simulacro ─────────────────────────────────────────────────────── */

const texto = (c: Campo<string>): string => (esPendiente(c) ? (c.candidato ?? "") : c.valor);
const numero = (c: Campo<number | null>): number => (esPendiente(c) ? 0 : (c.valor ?? 0));

/** El alta, en la forma que reproduce `nt-simulacro.ts`. Los pendientes
 *  entran con su candidato (o vacíos): es para ENSEÑAR qué haría el servidor,
 *  y el simulacro los reporta como huecos. */
export function aSolicitudLogotipo(a: AltaDeLogotipoNT): SolicitudLogotipo {
  const p = a.parametros;
  return {
    descripcion: texto(p.descripcion),
    cve_cte: texto(p.cve_cte),
    cve_sucursal: texto(p.cve_sucursal),
    tipologo: texto(p.tipologo),
    tamano: texto(p.tamano),
    agente: texto(p.agente),
    ancho: texto(p.ancho),
    alto: texto(p.alto),
    cve_tipotela: texto(p.cve_tipotela),
    art: texto(p.art),
    num_hilos: texto(p.num_hilos),
    qgenera: texto(p.qgenera),
    Observacion: texto(p.observacion),
    cvetamano: texto(p.cvetamano),
    tieneImagen: numero(p.tieneImagen),
    tipo: esPendiente(p.tipo) ? "N" : p.tipo.valor,
    celular: numero(p.celular),
    correo: texto(p.correo),
    opcionTamano: numero(p.opcionTamano),
    duplica: texto(p.duplica),
    colorRibete: texto(p.colorRibete),
    idTipoVinil: numero(p.idTipoVinil),
    xmlPosiciones: texto(p.xmlPosiciones),
    xmlContorno: texto(p.xmlContorno),
  };
}
