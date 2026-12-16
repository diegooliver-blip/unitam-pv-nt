import type { ArteAjustado, Eleccion } from "@/lib/calculo";
import { claveDeTamano, opcionTamano as opcionDelMediano } from "@/lib/clave-tamano";
import { escalonCobrado } from "@/lib/escalon-cobrado";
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
import { hilosParaElNt, type MapaDeHilos } from "@/lib/hilos-mapa";
import {
  conValor,
  esPendiente,
  pendiente,
  type AltaDeLogotipoNT,
  type Campo,
  type HilosDelAlta,
  type ImagenDelAlta,
} from "@/lib/alta-nt/contrato";
import { agenteDeLaSesion, usuarioDeLaSesion, sucursalDelEnvio } from "@/lib/erp/identidad";
import { faltaDeCodigoDigit } from "@/lib/erp/codigo-digit";
import { faltaDeContacto } from "@/lib/erp/contacto-del-alta";
import {
  telasDeLaPrenda,
  telasDelTipo,
  TIPO_LOGO_SIN_ARTICULO,
  validarTelaDeMuestra,
} from "@/lib/erp/telas-de-muestra";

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
  /** La sucursal de la tablet. NO se escribe: el alta va a SUCURSAL_DEL_ENVIO
   *  (PRUEBAS, Diego 2026-10-06). */
  sucursal: string;
  /** Quien atiende. No se escribe: `agente`, `qgenera` y el `Usuario` del
   *  contorno son JBARRIOS fijo (hardcodes.ts). */
  usuario: string;
  /** Ya no decide `qgenera` (es JBARRIOS fijo); se conserva por compatibilidad. */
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
  /** El escalón que se COBRA en pvPedKitLog (Chico/Mediano/Grande). Con él, el
   *  alta dice el mismo tamaño y la misma clave que el renglón del kit, como el
   *  NT de escritorio (Chico=LG001A, Mediano=LG001C, Grande=LG001B). */
  tamanoCobrado?: "chico" | "mediano" | "grande" | null;
  opcionTamano?: number | null;
  observacion?: string;
  celular?: string;
  correo?: string;
  /** El JPG ya hecho (`imagen.ts`), o `null` con su motivo. */
  imagen: ImagenDelAlta | null;
  motivoSinImagen?: string;
  /** El modelo de la prenda del pedido donde va el logotipo: sólo sirve para
   *  proponer la tela de muestra, nunca la elige. */
  modeloDeLaPrenda?: string;
  /** La tela de muestra que ELIGIÓ la cajera (par pvuTipoTela.Cve_tela + art).
   *  Sin ella, `telaDelAlta` la deja pendiente con candidatos. La usa
   *  `pedido-pv/logotipos.ts` (Usp_InsPedidoPv: cve_tipotela + ITEMNMBR). */
  tela?: { cve_tipotela: string; art: string };
  /** Gorra (técnica 5): la posición de la gorra decide el TAMAÑO del ERP
   *  («Frente», «Costado sin Ojillo», «Costado con Ojillo», pvcatborimp_codigo).
   *  Sin ella el tamaño de gorra queda pendiente: nunca «Chico». */
  posicionGorra?: string | null;
  /** `llaveDeLogo(bordado)` del pedido (pedido-nt/armar.ts): liga esta alta con
   *  su renglón de pvPedKitLog por `refLogoDe` (pedido-pv/logotipos.ts). */
  llaveDeLogo?: string;
};

/** cve_tipotela y art (telas-de-muestra.ts). La lista del tipo de logotipo
 *  (Spu_SolLogObtineTelaMuestra) la ELIGE la cajera en el NT: es elección
 *  humana, así que va PENDIENTE con candidatos —la tela de la propia prenda del
 *  pedido cuando está en la lista—. Pin (6) no pide artículo
 *  (AccionesLogotipos.cs:1755-1775). */
/** La tela que eligió la cajera, pasada por las reglas del NT del tipo de
 *  logotipo (`validarTelaDeMuestra`). Si no pasa, vuelve a pendiente con el
 *  motivo: nunca viaja una tela que el NT rechazaría. */
function telaConfirmada(
  tipo: TipoLogotipo,
  tela: { cve_tipotela: string; art: string },
  hilos: readonly Hilo[],
): { cve_tipotela: Campo<string>; art: Campo<string> } {
  if (tipo === TIPO_LOGO_SIN_ARTICULO) return { cve_tipotela: conValor(""), art: conValor("") };
  const v = validarTelaDeMuestra(tipo, tela, {
    hilos: hilos.map((h) => cveColorDelErp(h.clave) ?? h.clave),
  });
  if (v.ok) return { cve_tipotela: conValor(tela.cve_tipotela), art: conValor(tela.art) };
  const motivo = `${v.motivo} (${v.regla})`;
  return { cve_tipotela: pendiente(motivo, tela.cve_tipotela), art: pendiente(motivo, tela.art) };
}

export function telaDelAlta(
  tipo: TipoLogotipo,
  modelo: string,
): { cve_tipotela: Campo<string>; art: Campo<string> } {
  const todas = telasDelTipo(tipo);
  const propias = telasDeLaPrenda(tipo, modelo);
  const art: Campo<string> =
    tipo === TIPO_LOGO_SIN_ARTICULO
      ? conValor("")
      : pendiente(
          `Elección humana: el NT pide el artículo de la tela de muestra de entre ${todas.length} del tipo de logotipo ${tipo} (Spu_SolLogObtineTelaMuestra; el par art+clave se valida, AccionesLogotipos.cs:1755-1775).${propias.length ? ` Candidato: la prenda del pedido (${propias.length} tela(s) con ese artículo).` : " La prenda del pedido no está en la lista."}`,
          propias[0]?.art,
        );
  /* Pin no lleva tela: el NT deshabilita el campo (AccionesLogotipos.cs:981-985). */
  if (tipo === TIPO_LOGO_SIN_ARTICULO) return { cve_tipotela: conValor(""), art };
  const cve_tipotela: Campo<string> = todas.length
    ? pendiente(
        `Elección humana: tela de muestra (pvuTipoTela.Cve_tela) de entre ${todas.length} del tipo de logotipo ${tipo}; se elige junto con el artículo.`,
        propias[0]?.clave,
      )
    : pendiente(`El catálogo de telas de muestra no tiene filas para el tipo de logotipo ${tipo}.`);
  return { cve_tipotela, art };
}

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
export function huella(texto: string): string {
  let h = 0xcbf29ce484222325n;
  const primo = 0x100000001b3n;
  const mascara = 0xffffffffffffffffn;
  for (let i = 0; i < texto.length; i += 1) {
    h ^= BigInt(texto.charCodeAt(i));
    h = (h * primo) & mascara;
  }
  return h.toString(16).padStart(16, "0");
}

/** `qgenera` es SIEMPRE el usuario del ERP fijo del piloto: JBARRIOS (Diego,
 *  2026-10-06, «qgenera = agente JBARRIOS»; hardcodes.ts USUARIO_DEL_ERP). Ya
 *  no sale del usuario de la sesión. Cabe en varchar(15). */
export function qgeneraDe(): Campo<string> {
  return conValor(usuarioDeLaSesion().slice(0, LARGOS.qgenera));
}

/** Celular y correo del alta, con la regla del ERP para la autorización del
 *  diseño (contacto-del-alta.ts, AccionesLogotipos.cs:1906-1951). Un canal
 *  capturado se valida como en el ERP; sin ninguno, los dos van pendientes:
 *  el cliente no tendría por dónde autorizar. */
function contactoDelAlta(
  celularTexto: string,
  correoTexto: string,
): { celular: Campo<number>; correo: Campo<string> } {
  const cel = celularTexto.replace(/\D/g, "");
  const correo = correoTexto.trim();
  if (!cel && !correo) {
    const motivo =
      "Sin celular ni correo del cliente: el NT los pide para que el cliente autorice el diseño (pvlogoautorizacion).";
    return { celular: pendiente(motivo), correo: pendiente(motivo) };
  }
  const faltas = faltaDeContacto({
    sms: cel !== "",
    correoMarcado: correo !== "",
    celular: cel,
    correo,
    enListaNegra: false,
  }).filter((f) => f.bloquea);
  const deCel = faltas.filter((f) => f.id.startsWith("celular") || f.id === "sin-celular");
  const deCorreo = faltas.filter((f) => f.id.includes("correo"));
  return {
    celular: deCel.length
      ? pendiente(deCel.map((f) => f.que).join(" "), cel)
      : conValor(Number(cel) || 0),
    correo: deCorreo.length
      ? pendiente(deCorreo.map((f) => f.que).join(" "), correo)
      : conValor(correo),
  };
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

/** Un borrador guardado por una versión anterior puede traer el arte sin
 *  `segmentos` (igual que se defiende `aro-de-trabajo.ts`): sin contorno, el
 *  alta sale con el contorno vacío y el cierre lo dice, en vez de tronar. */
const segmentosDe = (e: { segmentos?: readonly Segmento[] | undefined }): readonly Segmento[] =>
  Array.isArray(e.segmentos) ? e.segmentos : [];

export function armarAltaDelLogotipo(e: EntradaDelAlta): AltaDeLogotipoNT {
  const medida = e.anchoCm != null && e.altoCm != null;
  const idTamano = medida ? derivarTamano(e.anchoCm!, e.altoCm!, e.tipo) : null;
  const tecnica = e.tecnica.trim();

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

  const textoTamano: string = (idTamano ? NOMBRE_TAMANO_ERP[idTamano] : "") ?? "";
  const faltaBorimp = !tecnica
    ? "Sin técnica no hay tipologo para pvcatborimp_codigo."
    : !textoTamano
      ? "Sin medida no hay tamaño para pvcatborimp_codigo."
      : faltaDeCodigoDigit(tecnica, textoTamano);
  const contacto = contactoDelAlta(e.celular ?? "", e.correo ?? "");

  const parametros: AltaDeLogotipoNT["parametros"] = {
    descripcion: conValor(e.descripcion.trim()),
    cve_cte: conValor(e.cliente.clave.trim()),
    /* Se escribe en la cuenta PRUEBAS, nunca en la sucursal de la tablet
     * (Diego, 2026-10-06, hardcodes.ts SUCURSAL_DEL_ENVIO). */
    cve_sucursal: conValor(sucursalDelEnvio()),
    /* codigo_digit lo saca el SP de pvcatborimp_codigo por (tipologo, tamano):
     * el par tiene que existir con su texto exacto (codigo-digit.ts). */
    tipologo: faltaBorimp ? pendiente(faltaBorimp, tecnica || undefined) : conValor(tecnica),
    tamano: faltaBorimp ? pendiente(faltaBorimp, textoTamano || undefined) : conValor(textoTamano),
    agente: conValor(agenteDeLaSesion()),
    ancho: conValor(medida ? cmDelErp(e.anchoCm!) : ""),
    alto: conValor(medida ? cmDelErp(e.altoCm!) : ""),
    /* La tela que la cajera CONFIRMÓ (paso 3 o /logotipo) ya no es pendiente. */
    ...(e.tela
      ? telaConfirmada(e.tipo, e.tela, e.hilos)
      : telaDelAlta(e.tipo, e.modeloDeLaPrenda ?? "")),
    num_hilos: conValor(String(e.hilos.length)),
    qgenera: qgeneraDe(),
    observacion: conValor((e.observacion ?? "").trim()),
    cvetamano,
    cve_logotipo: null,
    tieneImagen: conValor(e.imagen ? 1 : 0),
    tipo: conValor("N"),
    celular: contacto.celular,
    correo: contacto.correo,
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
    /* El catálogo ya está (posiciones-por-tipo-prenda.ts, 5518 activas), pero
     * cada fila es de un Id_TipoPrenda y el modelo → tipo de prenda NO está en
     * datos-reales (pvuTiposPrenda va por clase y grupo, no por SKU). Además
     * Ancho/Alto/Diametro/LocX/LocY/Fondo/AnchoRect son la colocación que la
     * cajera dibuja en la pantalla del alta. Hueco declarado. */
    xmlPosiciones: pendiente(
      "Falta el Id_TipoPrenda del modelo (pvuPosicionPrenda es por tipo de prenda, spu_PosicionesPorTipoPrenda_Sel) y la colocación dibujada en el alta (LocX/LocY/Fondo/AnchoRect).",
      xmlDePosiciones([]),
    ),
    /* `Usuario` del contorno es el que GENERA (`cve_usuario`, el mismo que
     * `qgenera`): `06-alta-y-uso-en-pedido.md:67`. JBARRIOS fijo. */
    xmlContorno: conValor(xmlDeContorno(segmentosDe(e), "", e.aro ?? 0, usuarioDeLaSesion())),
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
    Sucursal: sucursalDelEnvio(),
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
  modeloDeLaPrenda?: string;
};

const conImagen = (c: ContextoDelAlta) => ({
  ...(c.modeloDeLaPrenda ? { modeloDeLaPrenda: c.modeloDeLaPrenda } : {}),
  imagen: c.imagen,
  ...(c.motivoSinImagen ? { motivoSinImagen: c.motivoSinImagen } : {}),
  ...(c.observacion ? { observacion: c.observacion } : {}),
  ...(c.celular ? { celular: c.celular } : {}),
  ...(c.correo ? { correo: c.correo } : {}),
});

/** /logotipo: el resultado del compilador.
 *
 *  LOS HILOS SALEN DEL MAPA cuando lo hay. El compilador de /logotipo corre con
 *  `catalogoHilos: []` (`vector/preparar-logotipo.ts`), así que `r.hilos` llega
 *  vacío o distinto de lo que la colaboradora asignó. Sin mapa, `r.hilos`, como
 *  antes. */
export function entradaDesdeResultado(
  r: Resultado,
  c: ContextoDelAlta & { tecnica: string },
  mapaHilos?: MapaDeHilos | null,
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
    hilos: mapaHilos ? hilosDeMapa(mapaHilos) : r.hilos,
    hilosDeCatalogoDemo: mapaHilos ? mapaHilos.catalogoDemo : !SE_PUEDE_EMPAREJAR,
    claveTamano: r.claveTamano?.clave ?? null,
    ...(r.opcionTamano != null ? { opcionTamano: r.opcionTamano } : {}),
    ...conImagen(c),
  };
}

/** Los hilos del mapa, uno por clave, en el orden de `hilosParaElNt`: su
 *  `num` es el `NumeroHilo` del XML. La clave sigue siendo la IRIS; `xmlDeHilos`
 *  la cambia por el `cve_color` de pvcatcolor (la misma `cveColorDelErp` que
 *  usa `hilosParaElNt`), y la que no lo tiene la declara `hilosSinCveColor`. */
function hilosDeMapa(m: MapaDeHilos): Hilo[] {
  return hilosParaElNt(m)
    .filter((h) => h.clave.trim() !== "")
    .sort((a, b) => a.num - b.num)
    .map((h) => ({ clave: h.clave.trim(), nombre: h.nombre, rgb: h.rgb }));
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
    hilos: e.mapaHilos ? hilosDeMapa(e.mapaHilos) : [],
    hilosDeCatalogoDemo: e.mapaHilos?.catalogoDemo ?? !SE_PUEDE_EMPAREJAR,
    claveTamano: a.claveTamano || null,
    /* El escalón COBRADO: el envío al NT lo usa para que el alta y el kit
     * digan lo mismo (`pedido-pv/logotipos.ts`). Sale de la medida con la
     * regla del NT, no de la tarjeta (Diego, 2026-11-04): `escalonCobrado`. */
    tamanoCobrado: e.tamano ? escalonCobrado(e) : null,
    ...conImagen(c),
    /* La tela de muestra que quien atiende eligió en el paso del logo. */
    ...(a.telaMuestra ? { tela: { ...a.telaMuestra } } : {}),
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
