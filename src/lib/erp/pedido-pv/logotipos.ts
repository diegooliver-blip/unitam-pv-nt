import { CODIGO_DIGIT_FIJO } from "@/lib/erp/hardcodes";
import { claveDelPedido } from "@/lib/erp/pedido-pv/alta-cliente";
import { cveColorDelErp } from "@/lib/catalogo-hilos";
import { armarAltaDelLogotipo, cmDelErp, huella, type EntradaDelAlta } from "@/lib/alta-nt/armar";
import { esPendiente, type Campo } from "@/lib/alta-nt/contrato";
import { esTecnicaSinDigitalizacion, filaDeBorimp } from "@/lib/erp/codigo-digit";
import { agenteDeLaSesion, usuarioDeLaSesion, sucursalDelEnvio } from "@/lib/erp/identidad";
import { llaveDeLogo } from "@/lib/erp/pedido-nt/armar";
import type {
  EntradaPedidoPv,
  Pendiente,
  Seccion,
  TipoDePendiente,
} from "@/lib/erp/pedido-pv/tipos";
import { pideTelaDeMuestra, validarTelaDeMuestra } from "@/lib/erp/telas-de-muestra";
import { NOMBRE_TAMANO_ERP } from "@/lib/logo-alta";
import { claveLogotipo } from "@/lib/bordado";
import { derivarTamano } from "@/lib/logo-compilador";
import { TECNICA_GORRA } from "@/lib/posiciones-de-la-prenda";
import { aSegmentosNt, TOPE_DE_PUNTOS_DEL_NT, type SegmentoNt } from "@/lib/erp/contorno-nt";

/* LOS LOGOTIPOS NUEVOS DEL PEDIDO · llaves `general` y `pvcatlogotipos` de
 * `Usp_InsPedidoPv` (contrato: docs/erp/pedido-pv-contrato.md, Diego 2026-10-08).
 *
 * Lo que hace el SP con esto (definición viva, bloque 1):
 *  · `general` se lee UNA vez (JSON_VALUE): cve_sucursal, cve_cte, agente y
 *    qgenera valen para TODOS los logotipos (y para pvcatlogstatus,
 *    pvlogoautorizacion, pvlogoobserv y pvcatlogohil).
 *  · Cada `pvcatlogotipos[i]` toma su clave = serie + (consecutivo de
 *    pvcatsucfolio 'L' de la sucursal + i) y se registra en `@mapLogos` con
 *    `ref_logo VARCHAR(10) PRIMARY KEY`: ref_logo repetido o nulo truena la
 *    transacción entera.
 *  · `WITH (... ancho DECIMAL(10,2), alto DECIMAL(10,2), num_hilos INT ...)`:
 *    mandamos «5.7» (texto, 1 decimal, `cmDelErp`) pero el SP lo convierte a
 *    DECIMAL(10,2) y la columna varchar(15) queda «5.70» (así quedaron PB366 y
 *    PB368). Para que quede «5.7» como el NT de escritorio, Sistemas tendría que
 *    declarar VARCHAR(15) en el WITH. Hallazgo, no se arregla aquí.
 *  · `pvlogoautorizacion` y `pvcatlogohil` entran por CROSS APPLY OPENJSON: un
 *    arreglo vacío NO inserta fila. Por eso la autorización va SIEMPRE con un
 *    elemento (Celular "0" / Correo "" si no hay canal). Celular viaja como
 *    TEXTO, como en el JSON de German (Sistemas, 2026-10-14): el SP lo lee
 *    con `celular NUMERIC '$.celular'` y convierte igual texto que número.
 *
 * LIGA CON pvPedKitLog (bloque 2.4, hoy comentado): `JOIN @mapLogos m ON
 * m.ref_logo = k.ref_logo` y de ahí sale `cve_logotipo`. El renglón del kit de
 * un logotipo NUEVO tiene que llevar EXACTAMENTE el mismo `ref_logo` que su
 * alta aquí: `refLogoDe(llaveDeLogo(bordado))`. Ojo: es un JOIN interno; un
 * renglón de kit con logotipo YA EXISTENTE (sin alta en este JSON) no casa en
 * @mapLogos y el SP, tal como está, lo descartaría en silencio. */

export type GeneralPv = {
  cve_sucursal: string;
  cve_cte: string | null;
  agente: string;
  qgenera: string;
};

export type AutorizacionPv = { Celular: string; Correo: string };
export type HiloPv = { cve_color: string; num: number };

export type LogotipoPv = {
  ref_logo: string;
  descripcion: string | null;
  ancho: string | null;
  alto: string | null;
  tamano: string | null;
  cve_tamano: string | null;
  codigo_digit: string | null;
  cve_tipotela: string | null;
  num_hilos: number | null;
  tipo_logo: string | null;
  ITEMNMBR: string | null;
  pvlogoautorizacion: [AutorizacionPv];
  pvcatlogohil: HiloPv[];
  /** 1 si el alta trae su JPG listo: el SP pone FechaImagen sólo entonces. */
  tieneImagen: 0 | 1;
  /** Filas de pvuPuntContornoImgLogo (≤ 8, lienzo de 500, contorno-nt.ts):
   *  las MISMAS que se dibujan en el recorte. v4.4 llama
   *  spu_pvuPuntContornoImgLogo_Ins con ellas dentro de la transacción. */
  contorno: SegmentoNt[];
};

export type SeccionLogotipos = { general: GeneralPv; pvcatlogotipos: LogotipoPv[] };

/** Largos reales de las columnas (INFORMATION_SCHEMA, solo lectura 2026-10-08). */
export const LARGOS_PV = {
  ref_logo: 10,
  descripcion: 60,
  cve_cte: 15,
  ancho: 15,
  tamano: 80,
  cve_tamano: 15,
  codigo_digit: 15,
  cve_tipotela: 16,
  tipo_logo: 50,
  ITEMNMBR: 17,
  cve_color: 2,
  correo: 100,
} as const;

/** Los tamaños de gorra son POSICIONES (pvcatborimp_codigo, Tipologotipo «Gorra»). */
export const TAMANOS_DE_GORRA = ["Frente", "Costado sin Ojillo", "Costado con Ojillo"] as const;

const CM = /^\d{1,3}\.\d$/;
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** «Sin correo» como lo escribe el mostrador: «S/C», «SC», «SIN CORREO»,
 *  «N/A», «NO TIENE», «NINGUNO», «X», «-», «.», «0»… El ERP acepta Correo
 *  vacío; esto no es un correo malo. Se compara sin acentos, sin mayúsculas y
 *  sin espacios ni signos (simulación de Diego 2026-10-08: «NO TIENE» viajaba
 *  como correo). Sólo un texto con forma de correo (algo@algo.algo) viaja. */
const SIN_CORREO = new Set([
  "",
  "SC",
  "SINCORREO",
  "SINCORREOELECTRONICO",
  "NA",
  "NOAPLICA",
  "NOTIENE",
  "NOTIENECORREO",
  "NOTIENECORREOELECTRONICO",
  "NINGUNO",
  "NO",
  "SIN",
]);
const llaveSinCorreo = (t: string): string =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
export const esSinCorreo = (crudo: string | null | undefined): boolean => {
  const k = llaveSinCorreo(crudo ?? "");
  return SIN_CORREO.has(k) || /^X+$/.test(k) || /^0+$/.test(k);
};
export const correoDelErp = (crudo: string | null | undefined): string | null => {
  const t = (crudo ?? "").trim();
  if (CORREO.test(t)) return t;
  return esSinCorreo(t) ? "" : null;
};

/** La referencia que liga el alta con su renglón de pvPedKitLog: «N» + 9 hex
 *  del FNV-1a de `llaveDeLogo(bordado)` (arte + tamaño + técnica). Cabe en
 *  `ref_logo VARCHAR(10)`. Determinista: el agente de partidas la calcula del
 *  bordado y aquí del alta (`EntradaDelAlta.llaveDeLogo`), y salen iguales. */
export function refLogoDe(origen: string | Parameters<typeof llaveDeLogo>[0]): string {
  const llave = typeof origen === "string" ? origen : llaveDeLogo(origen);
  return `N${huella(llave).slice(0, 9).toUpperCase()}`;
}

const valor = <T>(c: Campo<T>): T | null => (esPendiente(c) ? null : c.valor);

function logotipo(
  alta: EntradaDelAlta,
  i: number,
  pend: (campo: string, motivo: string, tipo?: TipoDePendiente) => void,
): LogotipoPv {
  const a = armarAltaDelLogotipo(alta);
  const p = a.parametros;
  const tecnica = alta.tecnica.trim();
  const esGorra = alta.tipo === TECNICA_GORRA || tecnica.toLowerCase() === "gorra";

  /* ref_logo */
  let ref_logo: string;
  if (alta.llaveDeLogo?.trim()) ref_logo = refLogoDe(alta.llaveDeLogo.trim());
  else {
    ref_logo = `N${huella(JSON.stringify([tecnica, alta.anchoCm, alta.altoCm, alta.descripcion, i]))
      .slice(0, 9)
      .toUpperCase()}`;
    pend(
      "ref_logo",
      "El alta no trae `llaveDeLogo`: no hay cómo ligarla con su renglón de pvPedKitLog.",
    );
  }

  /* descripcion */
  const descripcion = alta.descripcion.trim();
  if (!descripcion)
    pend("descripcion", "Sin descripción del logotipo: la escribe quien atiende.", "captura");
  else if (descripcion.length > LARGOS_PV.descripcion)
    pend("descripcion", `Pasa de ${LARGOS_PV.descripcion} caracteres (varchar(60)).`, "captura");

  /* ancho / alto: cm con 1 decimal, como texto */
  const medida = (cm: number | null, campo: "ancho" | "alto"): string | null => {
    if (cm == null || !Number.isFinite(cm)) {
      pend(campo, "Sin medida del arte en centímetros.");
      return null;
    }
    const t = cmDelErp(cm);
    if (!CM.test(t) || Number(t) < 0.5 || Number(t) > 40) {
      pend(campo, `«${t}» fuera de 0.5–40 cm o sin el formato del ERP (un decimal).`);
      return null;
    }
    return t;
  };
  const ancho = medida(alta.anchoCm, "ancho");
  const alto = medida(alta.altoCm, "alto");

  /* tipo_logo, tamano, cve_tamano, codigo_digit */
  const tipo_logo = tecnica || null;
  if (!tipo_logo) pend("tipo_logo", "Sin técnica no hay tipo de logotipo.");
  else if (tipo_logo.length > LARGOS_PV.tipo_logo) pend("tipo_logo", "Pasa de 50 caracteres.");

  let tamano: string | null = null;
  let cve_tamano: string | null = null;
  if (esGorra) {
    const pos = (alta.posicionGorra ?? "").trim();
    const fila = TAMANOS_DE_GORRA.find((t) => t.toLowerCase() === pos.toLowerCase());
    if (!fila)
      pend(
        "tamano",
        pos
          ? `«${pos}» no es un tamaño de gorra en pvcatborimp_codigo (${TAMANOS_DE_GORRA.join(", ")}).`
          : `Gorra sin posición: el tamaño de gorra ES la posición (${TAMANOS_DE_GORRA.join(", ")}); no se supone «Chico».`,
        "captura",
      );
    else {
      tamano = fila;
      cve_tamano = filaDeBorimp("Gorra", fila)?.codigo.trim() ?? null;
    }
  } else {
    const id =
      alta.anchoCm != null && alta.altoCm != null
        ? derivarTamano(alta.anchoCm, alta.altoCm, alta.tipo)
        : null;
    /* El nombre del escalón cobrado manda; la medida sólo cuando no lo hay. */
    const cobrado = alta.tamanoCobrado
      ? { chico: "Chico", mediano: "Mediano", grande: "Grande" }[alta.tamanoCobrado]
      : null;
    tamano = cobrado ?? (id ? (NOMBRE_TAMANO_ERP[id] ?? null) : null);
    if (!tamano) pend("tamano", "Sin medida que caiga en un tamaño del ERP para esta técnica.");
    const cv = valor(p.cvetamano);
    /* LA CLAVE DEL ESCALÓN COBRADO (PB454, 2026-10-27): el kit iba en LG001C y
     * el alta en LG001A «Grande». En el NT de escritorio siempre coinciden. */
    const delKit = alta.tamanoCobrado ? claveLogotipo(tecnica, alta.tamanoCobrado) : "";
    cve_tamano = delKit || (cv ? cv.trim() : null);
  }
  if (!cve_tamano) {
    const motivo = esPendiente(p.cvetamano) ? p.cvetamano.motivo : "Sin clave de tamaño.";
    if (!esGorra || tamano) pend("cve_tamano", motivo);
  } else if (cve_tamano.length > LARGOS_PV.cve_tamano) pend("cve_tamano", "Pasa de 15 caracteres.");

  /* FIJO EN «N» (Diego, 2026-10-13). Antes salía de pvcatborimp_codigo
   * (LG012A…), que no cabe en el CHAR(1) con que lo lee Usp_InsPedidoPv. */
  const codigo_digit: string = CODIGO_DIGIT_FIJO;

  /* cve_tipotela + ITEMNMBR: elección humana */
  let cve_tipotela: string | null = null;
  let ITEMNMBR: string | null = null;
  if (alta.tela) {
    const c = alta.tela.cve_tipotela.trim();
    const art = alta.tela.art.trim();
    /* Las reglas del NT por tipo de bordado (telas-de-muestra.ts): par del
     * catálogo, largo, y en el impreso los colores y las tintas non woven. */
    const v = validarTelaDeMuestra(
      alta.tipo,
      { cve_tipotela: c, art },
      { hilos: alta.hilos.map((h) => cveColorDelErp(h.clave) ?? h.clave) },
    );
    if (!pideTelaDeMuestra(alta.tipo)) {
      /* Pin: sin tela (AccionesLogotipos.cs:981-985). */
    } else if (!v.ok) pend("cve_tipotela", `${v.motivo} (${v.regla})`, "captura");
    else if (c.length > LARGOS_PV.cve_tipotela || art.length > LARGOS_PV.ITEMNMBR)
      pend("cve_tipotela", "La tela o el artículo pasan del largo de su columna.");
    else {
      cve_tipotela = c;
      ITEMNMBR = art;
    }
  } else {
    if (esPendiente(p.cve_tipotela)) pend("cve_tipotela", p.cve_tipotela.motivo, "captura");
    else cve_tipotela = p.cve_tipotela.valor;
    if (esPendiente(p.art)) pend("ITEMNMBR", p.art.motivo, "captura");
    else ITEMNMBR = p.art.valor;
  }

  /* hilos */
  const pvcatlogohil: HiloPv[] = [];
  alta.hilos.forEach((h, k) => {
    const cve = cveColorDelErp(h.clave);
    if (!cve) pend("pvcatlogohil", `El hilo ${h.clave.trim()} no tiene cve_color en pvcatcolor.`);
    else if (cve.length > LARGOS_PV.cve_color)
      pend("pvcatlogohil", `cve_color «${cve}» pasa de 2.`);
    else pvcatlogohil.push({ cve_color: cve, num: k + 1 });
  });
  if (alta.hilosDeCatalogoDemo && alta.hilos.length)
    pend("pvcatlogohil", "Las claves de hilo salieron del catálogo de prueba.");
  const n = alta.hilos.length;
  const num_hilos = Number.isInteger(n) && n >= 1 && n <= 12 ? n : null;
  if (num_hilos == null) pend("num_hilos", `${n} hilos: el ERP pide de 1 a 12.`);

  /* contorno: los segmentos del ajuste, ya en el lienzo del NT */
  const contorno: SegmentoNt[] = aSegmentosNt(alta.segmentos, alta.aro);
  if (contorno.length < 3)
    pend(
      "contorno",
      "Sin contorno: el NT pedirá marcar los puntos a mano (UscPersonalizacion.cs:779).",
    );
  else if (contorno.length > TOPE_DE_PUNTOS_DEL_NT)
    pend(
      "contorno",
      `${contorno.length} puntos: la plataforma manda hasta ${TOPE_DE_PUNTOS_DEL_NT} (contorno-nt.ts, opción B).`,
    );

  /* autorización: siempre un elemento */
  const cel = (alta.celular ?? "").replace(/\D/g, "");
  const correo = (alta.correo ?? "").trim();
  let Celular = "0";
  if (cel) {
    if (cel.length === 10) Celular = cel;
    else pend("pvlogoautorizacion.Celular", `«${cel}» no tiene 10 dígitos.`, "captura");
  }
  let Correo = "";
  const delErp = correoDelErp(correo);
  if (delErp == null) pend("pvlogoautorizacion.Correo", `«${correo}» no es un correo.`, "captura");
  else if (delErp.length > LARGOS_PV.correo)
    pend("pvlogoautorizacion.Correo", "Pasa de 100 caracteres.", "captura");
  else Correo = delErp;

  return {
    ref_logo,
    descripcion: descripcion || null,
    ancho,
    alto,
    tamano,
    cve_tamano,
    codigo_digit,
    cve_tipotela,
    num_hilos,
    tipo_logo,
    ITEMNMBR,
    pvlogoautorizacion: [{ Celular, Correo }],
    pvcatlogohil,
    /* El JPG viaja aparte (bridge → SolicitudLogotipos.php) con la clave que
     * devuelva el SP; aquí sólo se avisa si lo habrá, para FechaImagen. */
    tieneImagen: esPendiente(a.imagen) ? 0 : 1,
    contorno,
  };
}

/** UN logotipo del alta, con el MISMO armador que `logotipos[]` del pedido:
 *  lo usa la solicitud de logotipo sin pedido (`solicitud-de-logotipo.ts`). */
export function logotipoDeAlta(
  alta: EntradaDelAlta,
  i = 0,
): { logotipo: LogotipoPv; pendientes: Pendiente[] } {
  const pendientes: Pendiente[] = [];
  const logo = logotipo(alta, i, (campo, motivo, tipo = "plataforma") =>
    pendientes.push({ campo: `logotipos[${i}].${campo}`, motivo, tipo }),
  );
  return { logotipo: logo, pendientes };
}

export function seccionLogotipos(entrada: EntradaPedidoPv): Seccion<SeccionLogotipos> {
  const pendientes: Pendiente[] = [];
  const cte = entrada.registro.solicitud.cliente;
  /* Registrado: su clave. Nuevo: la clave del alta (`alta-cliente.ts`). */
  const clave = claveDelPedido(cte) ?? "";
  let cve_cte: string | null = null;
  if (!clave)
    pendientes.push({
      campo: "general.cve_cte",
      motivo: "El cliente no tiene clave en el NT: hay que darlo de alta primero.",
      tipo: "captura",
    });
  else if (clave.length > LARGOS_PV.cve_cte)
    pendientes.push({
      campo: "general.cve_cte",
      motivo: `«${clave}» pasa de 15 caracteres.`,
      tipo: "plataforma",
    });
  else cve_cte = clave;

  const altas = entrada.altas ?? [];
  const pvcatlogotipos = altas.map((alta, i) => {
    const pend = (campo: string, motivo: string, tipo: TipoDePendiente = "plataforma") =>
      pendientes.push({ campo: `pvcatlogotipos[${i}].${campo}`, motivo, tipo });
    const l = logotipo(alta, i, pend);
    const suCte = alta.cliente.clave.trim();
    if (cve_cte && suCte && suCte !== cve_cte)
      pend(
        "cve_cte",
        `El alta es del cliente «${suCte}» y el pedido de «${cve_cte}»: el SP usa uno solo.`,
      );
    return l;
  });

  const vistos = new Set<string>();
  pvcatlogotipos.forEach((l, i) => {
    if (vistos.has(l.ref_logo))
      pendientes.push({
        campo: `pvcatlogotipos[${i}].ref_logo`,
        motivo: `ref_logo «${l.ref_logo}» repetido: es la llave primaria de @mapLogos; el mismo logotipo va una sola vez.`,
        tipo: "plataforma",
      });
    vistos.add(l.ref_logo);
  });

  return {
    datos: {
      general: {
        cve_sucursal: sucursalDelEnvio(),
        cve_cte,
        agente: agenteDeLaSesion(),
        qgenera: usuarioDeLaSesion(),
      },
      pvcatlogotipos,
    },
    pendientes,
  };
}
