import catalogo from "../../../datos-reales/derivados/erp-catalogo-letras.json";
import { cveColorDelErp } from "@/lib/catalogo-hilos";

/* TEXTOS BORDADOS · las reglas del ERP para nombre, departamento y texto 3.
 *
 * Pedido de Diego (2026-10-06): todas las reglas de los textos bordados, con el
 * catálogo de letras del ERP descargado de la base viva y aplicado en la
 * plataforma. Cada regla cita su archivo:línea del checkout de NT-ventas o el
 * SP leído en sys.sql_modules (base UNITAM, sólo SELECT, 2026-10-06).
 *
 * EL CATÁLOGO: `datos-reales/derivados/erp-catalogo-letras.json`, descargado de
 *   pvcatletras        (35 letras; spu_pvCatLetras_Lkp sólo da las status='S')
 *   pvcatLetrasDetalle (121 filas: ancho de posición × caracteres máximos por
 *                       letra y may/min; la guía de R6b, `caracteresMaxDelErp`)
 *   pvletrasTamanio    (1 474 filas: ancho y alto de cada carácter por letra;
 *                       es lo que devuelve Usp_ObtieneCatLetrasTam)
 *
 * Lo que NO hace este módulo: cambiar montos. El cobro del texto sigue siendo
 * LG006A/LG007A por posición (texto-bordado.ts, calculo.ts). */

type Letra = { cve: string; nombre: string; longitud: number; activa: boolean; separacion: number };
type Detalle = { cve: string; anchoCm: number; caracteresMax: number; mayMin: number };
type Caracter = [string, number, number, number];

const CAT = catalogo as unknown as {
  fuente: string;
  fecha: string;
  letras: Letra[];
  detalle: Detalle[];
  caracteres: Record<string, Caracter[]>;
};

export const FUENTE_DEL_CATALOGO = `${CAT.fuente} · ${CAT.fecha}`;

/* ── R1 · Los tres renglones y sus columnas ─────────────────────────────────
 * EditorPedido.cs:2130-2147 arma un PedidoNombreBD por consecutivo con
 * Nombre/ColorN/LetraN, Departamento/ColorD/LetraD y Texto3/ColorT3/LetraT3;
 * PedidosCRUDRepository.cs:305-334 los vuelve atributos de <Nombre/>, y
 * spu_Pedidos_Ins_Upd.sql:1242-1258 los inserta en pvPedNombre. */
export const RENGLONES_DEL_ERP = [
  {
    renglon: 1,
    columna: "nombre",
    xml: "Nombre",
    color: "ColorN",
    letra: "LetraN",
    pvColor: "cve_colorn",
    pvLetra: "cve_letran",
  },
  {
    renglon: 2,
    columna: "depto",
    xml: "Departamento",
    color: "ColorD",
    letra: "LetraD",
    pvColor: "cve_colord",
    pvLetra: "cve_letrad",
  },
  {
    renglon: 3,
    columna: "texto3",
    xml: "Texto3",
    color: "ColorT3",
    letra: "LetraT3",
    pvColor: "cve_colort3",
    pvLetra: "cve_letrat3",
  },
] as const;
export type NumeroDeRenglon = 1 | 2 | 3;

/* ── R2 · Largo máximo por campo ────────────────────────────────────────────
 * #Nombres declara Nombre, Departamento y Texto3 como varchar(50)
 * (spu_Pedidos_Ins_Upd.sql:860-861, :866) y lee el XML con value(...,
 * 'varchar(50)') (:873-879): lo que pase de 50 se TRUNCA en silencio. pvpednombre
 * tiene las tres columnas en varchar(50) (sys.columns, 2026-10-06). Aquí se
 * bloquea antes de que el SP corte el nombre del cliente. */
export const LARGO_MAX_TEXTO = 50;
/** El aviso del tope en palabras de mostrador (renglón 1 = nombre, 2 = puesto o
 *  departamento, 3 = tercer renglón). Lo usan la pantalla (`revisarRenglon`) y
 *  el JSON de Usp_InsPedidoPv (`textos-entrega.ts`), con el mismo texto. */
export const mensajeTextoLargo = (renglon: NumeroDeRenglon, largo: number): string =>
  `Renglón ${renglon}: lleva ${largo} letras y caben ${LARGO_MAX_TEXTO}. Quítale ${largo - LARGO_MAX_TEXTO} para que el sistema de la tienda lo guarde completo.`;
/* Color y letra viajan como varchar(4) (spu_Pedidos_Ins_Upd.sql:862-868). */
export const LARGO_MAX_CLAVE = 4;

/* ── R3 · Letras que se pueden elegir ───────────────────────────────────────
 * spu_pvCatLetras_Lkp: `where status = 'S' order by cve_letra` — el combo del
 * ERP (BordadosRepository.cs:28-41) sólo ofrece las activas. Además, una letra
 * sin filas en pvletrasTamanio rechaza TODO carácter: validaCaracteresValidos
 * (UscGridPedidosAdv.cs:1037-1041) compara contra una lista vacía. Por eso las
 * seis letras PIN (20-25) no sirven para texto en prenda. */
export const LETRAS_DEL_ERP: readonly Letra[] = CAT.letras;
export const LETRAS_ACTIVAS: readonly Letra[] = CAT.letras.filter((l) => l.activa);
export const LETRAS_PARA_TEXTO: readonly Letra[] = LETRAS_ACTIVAS.filter(
  (l) => (CAT.caracteres[l.cve]?.length ?? 0) > 0,
);
export const letraDelErp = (cve: string | null | undefined): Letra | undefined =>
  cve ? CAT.letras.find((l) => l.cve === cve.trim()) : undefined;

/* ── R4 · Caracteres permitidos por letra ───────────────────────────────────
 * UscGridPedidosAdv.cs:1031-1064: cada carácter del texto tiene que estar en
 * pvletrasTamanio para esa letra; si no, «El texto X contiene los siguientes
 * caracteres no validos: …». La comparación es de `char` de C#: distingue
 * mayúscula de minúscula (filas distintas, EsMayuscula). */
const PERMITIDOS = new Map<string, Map<string, Caracter>>(
  Object.entries(CAT.caracteres).map(([cve, filas]) => [cve, new Map(filas.map((f) => [f[0], f]))]),
);
export function caracteresNoValidos(texto: string, cveLetra: string): string[] {
  const tabla = PERMITIDOS.get(cveLetra) ?? new Map();
  return [...new Set([...texto].filter((c) => !tabla.has(c)))];
}
export const mensajeCaracteresNoValidos = (texto: string, malos: string[]): string =>
  `El texto ${texto} contiene los siguientes caracteres no validos: ${malos.join("")}`;

/* ── R5 · Ancho del texto según la letra ────────────────────────────────────
 * ObtieneTamañoTexto (UscGridPedidosAdv.cs:1066-1082) suma TamanioX de cada
 * carácter del texto recortado; ContarEspaciosImaginarios (:1084-1097) suma
 * (largo−1) por palabra. Usp_ObtieneCaracteresTextosPrendas compara
 * (tamanio + espaciosImaginario)/10 contra el ancho (o diámetro, o 13 cm) de la
 * posición en esa talla (SP:34-40). Devuelve null si hay caracteres fuera de
 * catálogo: el ERP no llega a medirlo (corta antes, :1001-1005). */
export function espaciosImaginarios(texto: string): number {
  return texto
    .trim()
    .split(/\s+/)
    .filter((t) => t.length > 1)
    .reduce((s, t) => s + t.length - 1, 0);
}
export function anchoDelErpCm(texto: string, cveLetra: string): number | null {
  const t = texto.trim();
  if (t === "") return 0;
  if (caracteresNoValidos(t, cveLetra).length > 0) return null;
  const tabla = PERMITIDOS.get(cveLetra)!;
  const tamanio = [...t].reduce((s, c) => s + tabla.get(c)![1], 0);
  /* El SP recibe @tamanio como decimal(5,1) (SP:30): se redondea a un decimal. */
  return (Math.round(tamanio * 10) / 10 + espaciosImaginarios(t)) / 10;
}
/** SP:37: sin ancho ni diámetro en la talla, el SP usa 13 cm. */
export const ANCHO_POR_OMISION_CM = 13;
export const mensajeSobrepasa = (n: number, texto: string): string =>
  `El texto ${n}(${texto}) sobrepasa el número de caracteres permitidos para la posición; cualquier aclaración, con el Dpto. de Bordados.`;

/* ── R6 · Longitud del tipo de letra ────────────────────────────────────────
 * pvcatletras.longitud: UscGridNombres.cs:659, :674, :689 pinta un punto ROJO
 * cuando el texto recortado pasa ese largo. El bloqueo al guardar existe pero
 * está COMENTADO (UscPedidosEdit.cs:1890-1911): en el ERP es aviso, no candado.
 * Aquí se replica igual — aviso visible, no bloqueo. */
export const longitudDeLetra = (cve: string | null | undefined): number | null =>
  letraDelErp(cve)?.longitud ?? null;

/* ── R6b · Caracteres máximos por letra, ancho de posición y may/min ────────
 * pvcatLetrasDetalle (Id_letra, Cve_letra varchar(2), Ancho numeric,
 * CaracteresMax int, MayMin tinyint; 121 filas, sys.columns vivo 2026-12-04).
 * Cómo elige la fila el ERP (OBJECT_DEFINITION vivo, 2026-12-04):
 *   Usp_ObtieneCaracteresTextosPrendas (el que llama el NT), bloque COMENTADO:
 *     `inner join unitam..pvcatLetrasDetalle a on a.MayMin in (0,2) and
 *      a.Cve_letra=c.cveletra and a.Ancho =(… ancho de la posición en la talla …)
 *      … c.minMay in (0)` y su gemelo `a.MayMin in (1,2) … c.minMay in (1,2)`;
 *     `CASE WHEN a.CaracteresMax>=c.numCaracteres … THEN 0 when a.CaracteresMax
 *      is null or a.CaracteresMax=0 then 0 ELSE 1 END`.
 *   Usp_ObtieneCaracteresTextosPrendasv2 (no se llama): `a.MayMin=c.minMay`.
 * Es decir: letra exacta, ANCHO EXACTO de la posición (sin interpolar),
 * MayMin 0 = todo mayúsculas, 1 = lleva alguna minúscula (M2, `minMayDe`),
 * 2 = vale para los dos (las filas de 13 cm). CaracteresMax nulo o 0 = sin tope.
 *
 * NO DECIDE EN EL ERP: ese bloque está comentado y la v2 no se llama (W5 de
 * conocimiento/negocio/textos-bordados.md). Lo que el ERP rechaza hoy es el
 * ANCHO (R5). Por eso aquí es guía y aviso, nunca bloqueo; si la guía y la
 * medida se contradicen, manda la medida. Sin fila para la combinación → null
 * (no se interpola ni se inventa). La tabla por tipo de prenda
 * (pvuCaracteresPorAnchoPosicion) no existe en producción (OBJECT_ID nulo). */
const filaDeDetalle = (cve: string, anchoCm: number, minMay: 0 | 1): Detalle | undefined =>
  CAT.detalle.find(
    (d) =>
      d.cve === cve.trim() &&
      Math.abs(d.anchoCm - anchoCm) < 0.001 &&
      (d.mayMin === minMay || d.mayMin === 2),
  );
const topeDeFila = (d: Detalle | undefined): number | null =>
  d && d.caracteresMax > 0 ? d.caracteresMax : null;
/** Los dos topes de la guía para una letra en un ancho de posición: con el
 *  texto todo en mayúsculas y con alguna minúscula. null = el ERP no tiene fila. */
export function limitesDeCaracteresDelErp(
  cveLetra: string | null | undefined,
  anchoCm: number | null | undefined,
): { mayusculas: number | null; minusculas: number | null } {
  if (!cveLetra || anchoCm == null) return { mayusculas: null, minusculas: null };
  return {
    mayusculas: topeDeFila(filaDeDetalle(cveLetra, anchoCm, 0)),
    minusculas: topeDeFila(filaDeDetalle(cveLetra, anchoCm, 1)),
  };
}
/** El tope de la guía para ESTE texto (su may/min, M2). null = sin fila. */
export function caracteresMaxDelErp(
  cveLetra: string | null | undefined,
  anchoCm: number | null | undefined,
  texto: string,
): number | null {
  const l = limitesDeCaracteresDelErp(cveLetra, anchoCm);
  return minMayDe(texto.trim()) === 1 ? l.minusculas : l.mayusculas;
}

/* ── R7 · Mayúsculas ────────────────────────────────────────────────────────
 * El ERP NO fuerza mayúsculas: guarda lo capturado y ofrece Capitalizar,
 * Mayúsculas, Minúsculas y Oración como botones (UscGridNombres.cs:561-641).
 * PERO las letras cursiva, especial y script ('15','16','18','19','26','34',
 * '35', y las inactivas '02','03') sólo admiten la INICIAL de cada palabra en
 * mayúscula (Usp_ObtieneCaracteresTextosPrendas:62-71, dbo.InitCap). Port
 * literal de dbo.InitCap, con su borde: una inicial que cae en el último o
 * penúltimo carácter no se salta y cuenta como mayúscula de más. */
export const LETRAS_SOLO_INICIAL_MAYUSCULA: readonly string[] = [
  "15",
  "16",
  "18",
  "19",
  "26",
  "34",
  "35",
  "02",
  "03",
];
const noAlfanumerico = (c: string): boolean => {
  const a = c.charCodeAt(0);
  return (
    a <= 45 || a === 47 || (a >= 58 && a <= 64) || (a >= 91 && a <= 96) || (a >= 123 && a <= 126)
  );
};
const esMayuscula = (c: string): boolean => c !== c.toLowerCase();
export function initCapRechaza(texto: string): boolean {
  /* LEN() de SQL ignora espacios finales. */
  const s = texto.replace(/ +$/, "");
  const len = s.length;
  let pos = 2;
  while (pos <= len) {
    let c = s.charAt(pos - 1);
    const alfa = !noAlfanumerico(c);
    if (pos + 2 <= len && !alfa) {
      pos += 1;
      c = s.charAt(pos - 1);
      if (noAlfanumerico(c) && esMayuscula(c)) return true;
    } else if (alfa && esMayuscula(c)) return true;
    pos += 1;
  }
  return false;
}
export const soloAdmiteInicial = (cve: string | null | undefined): boolean =>
  !!cve && LETRAS_SOLO_INICIAL_MAYUSCULA.includes(cve);
export const mensajeSoloInicial = (texto: string): string =>
  `El tipo de letra seleccionado para el texto (${texto}) solo admite el primer caracter en mayuscula para cada palabra`;

/* ── R8 · Color por renglón: el cve_color del ERP, no la IRIS ───────────────
 * BordadosRepository.cs:14-25 llena el combo con pvcatcolor (cve_color,
 * color); la clave IRIS va dentro del nombre del color. La tablet elige el hilo
 * por IRIS y lo traduce con cveColorDelErp (catalogo-hilos.ts:235). Sin
 * traducción el color queda PENDIENTE: no se inventa un cve_color. */
export const colorDelErp = (hiloIris: string | null | undefined): string | null =>
  hiloIris ? cveColorDelErp(hiloIris) : null;

/* ── R9 · Letra y color obligatorios por renglón con texto ──────────────────
 * UscPedidosEdit.cs:1868-1888 no deja guardar: «Favor de verificar los textos
 * 1 / 1 con textos 2 / 3 ya que algunos no tienen asignado la letra o el
 * color». */
export const MENSAJE_FALTA_LETRA_O_COLOR: Record<NumeroDeRenglon, string> = {
  1: "Favor de verificar los textos 1 ya que algunos no tienen asignado la letra o el color",
  2: "Favor de verificar los textos 1 con textos 2 ya que algunos no tienen asignado la letra o el color",
  3: "Favor de verificar los textos 3 ya que algunos no tienen asignado la letra o el color",
};

/* ── Revisión de un renglón, en vivo ─────────────────────────────────────── */
export type RevisionDeRenglon = {
  renglon: NumeroDeRenglon;
  largo: number;
  /** Bloquean: el NT lo rechazaría o lo truncaría. */
  bloqueos: string[];
  /** Avisan: el ERP los marca en rojo sin bloquear. */
  avisos: string[];
  anchoCm: number | null;
};
export function revisarRenglon(r: {
  renglon: NumeroDeRenglon;
  texto: string;
  cveLetra: string | null;
  hiloIris: string | null;
  anchoDisponibleCm?: number | null;
}): RevisionDeRenglon {
  const t = r.texto.trim();
  const out: RevisionDeRenglon = {
    renglon: r.renglon,
    largo: t.length,
    bloqueos: [],
    avisos: [],
    anchoCm: null,
  };
  if (t === "") return out;
  if (t.length > LARGO_MAX_TEXTO) out.bloqueos.push(mensajeTextoLargo(r.renglon, t.length));
  const letra = letraDelErp(r.cveLetra);
  if (!letra || !r.hiloIris) out.bloqueos.push(MENSAJE_FALTA_LETRA_O_COLOR[r.renglon]);
  if (r.hiloIris && !colorDelErp(r.hiloIris))
    out.avisos.push(
      `Renglón ${r.renglon}: el hilo ${r.hiloIris} no tiene cve_color en pvcatcolor; el color viaja PENDIENTE.`,
    );
  if (!letra) return out;
  if (!LETRAS_PARA_TEXTO.includes(letra))
    out.bloqueos.push(
      `Renglón ${r.renglon}: la letra «${letra.nombre}» no está activa o no tiene caracteres para bordar en prenda.`,
    );
  const malos = caracteresNoValidos(t, letra.cve);
  if (malos.length > 0) out.bloqueos.push(mensajeCaracteresNoValidos(t, malos));
  if (soloAdmiteInicial(letra.cve) && initCapRechaza(t)) out.bloqueos.push(mensajeSoloInicial(t));
  if (t.length > letra.longitud)
    out.avisos.push(
      `Renglón ${r.renglon}: ${t.length} caracteres; «${letra.nombre}» admite ${letra.longitud} (el ERP lo marca en rojo).`,
    );
  out.anchoCm = anchoDelErpCm(t, letra.cve);
  const disponible = r.anchoDisponibleCm ?? null;
  if (out.anchoCm != null && disponible != null && out.anchoCm > disponible)
    out.bloqueos.push(mensajeSobrepasa(r.renglon, t));
  return out;
}

/* ── R10 · El XML pNombres ──────────────────────────────────────────────────
 * Un <Nombre/> sólo si hay algún texto (EditorPedido.cs:2132). Consecutivo
 * único: el SP lo rellena a 4 dígitos (spu_Pedidos_Ins_Upd.sql:872) y rechaza
 * repetidos (:884-893). Sin departamento, el SP borra ColorD/LetraD (:1251-1255);
 * sin texto 3, ColorT3/LetraT3 (:1256-1258). cve_sucursal, serie, folio y
 * num_part (= Consecutivo) los pone el SP (:1246-1249); Disena no se escribe. */
export type RenglonParaNombre = { texto: string; cveLetra: string | null; hiloIris: string | null };
export type NombreParaElNt = {
  consecutivo: number;
  renglones: [RenglonParaNombre, RenglonParaNombre, RenglonParaNombre];
};
export const NOMBRE_MANGA_CORTA = "MANGA CORTA";
const RENGLON_VACIO: RenglonParaNombre = { texto: "", cveLetra: null, hiloIris: null };

/* ── R11 · MANGA CORTA ──────────────────────────────────────────────────────
 * EditorPedido.cs:2150-2178: si hay prendas con manga corta que no llevan
 * nombre, se agrega UN <Nombre/> con Nombre="MANGA CORTA", todo lo demás vacío
 * y consecutivo = máximo + 1 (o 1). Es así como el taller sabe que corta. */
export function nombresConMangaCorta(
  nombres: NombreParaElNt[],
  hayMangaCortaSinNombre: boolean,
): NombreParaElNt[] {
  if (!hayMangaCortaSinNombre) return nombres;
  const vacio = { texto: "", cveLetra: null, hiloIris: null };
  const consecutivo = nombres.length > 0 ? Math.max(...nombres.map((n) => n.consecutivo)) + 1 : 1;
  return [
    ...nombres,
    { consecutivo, renglones: [{ ...vacio, texto: NOMBRE_MANGA_CORTA }, vacio, vacio] },
  ];
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Arma pNombres. `faltas` dice qué no se pudo traducir (color sin cve_color,
 *  letra fuera de catálogo): el XML no se manda mientras haya faltas. */
export function armarNombresXml(nombres: NombreParaElNt[]): {
  xml: string | null;
  faltas: string[];
} {
  const faltas: string[] = [];
  const usados = new Set<number>();
  const filas: string[] = [];
  for (const n of nombres) {
    if (usados.has(n.consecutivo))
      faltas.push(`consecutivo repetido ${n.consecutivo} (el SP lo rechaza)`);
    usados.add(n.consecutivo);
    if (!n.renglones.some((r) => r.texto.trim() !== "")) continue;
    const esManga =
      n.renglones[0].texto === NOMBRE_MANGA_CORTA && !n.renglones[1].texto && !n.renglones[2].texto;
    const at: Record<string, string> = { Consecutivo: String(n.consecutivo) };
    RENGLONES_DEL_ERP.forEach((d, i) => {
      const r = n.renglones[i] ?? RENGLON_VACIO;
      const t = r.texto.trim() === "" ? "" : r.texto;
      at[d.xml] = t;
      let color = "";
      let letra = "";
      if (t !== "" && !esManga) {
        color = colorDelErp(r.hiloIris) ?? "";
        letra = letraDelErp(r.cveLetra)?.cve ?? "";
        if (!color)
          faltas.push(
            `renglón ${d.renglon} del texto ${n.consecutivo}: sin cve_color del ERP para el hilo ${r.hiloIris ?? "(sin hilo)"}`,
          );
        if (!letra)
          faltas.push(
            `renglón ${d.renglon} del texto ${n.consecutivo}: sin tipo de letra del catálogo`,
          );
        if (t.trim().length > LARGO_MAX_TEXTO)
          faltas.push(
            `renglón ${d.renglon} del texto ${n.consecutivo}: pasa de ${LARGO_MAX_TEXTO} caracteres`,
          );
      }
      at[d.color] = color;
      at[d.letra] = letra;
    });
    /* Orden de atributos de PedidosCRUDRepository.cs:331. */
    const orden = [
      "Consecutivo",
      "Nombre",
      "Departamento",
      "ColorN",
      "LetraN",
      "ColorD",
      "LetraD",
      "Texto3",
      "ColorT3",
      "LetraT3",
    ];
    filas.push(`<Nombre ${orden.map((k) => `${k}="${esc(at[k] ?? "")}"`).join(" ")} />`);
  }
  if (filas.length === 0) return { xml: null, faltas };
  return { xml: `<Nombres>${filas.join("")}</Nombres>`, faltas };
}

/* ── R11 · Bloqueos de todos los textos de una prenda ──────────────────────
 * Lo que impide «Generar mi bordado» (Diego, 2026-10-06: «aplica restricciones
 * y todas las reglas»). Sólo los BLOQUEOS de `revisarRenglon` (lo que el NT
 * rechazaría o truncaría); los avisos no detienen, igual que en el ERP. El
 * ancho contra la posición lo revisa el editor, que conoce la medida. */
export function bloqueosDeTextos(
  elecciones: readonly {
    modo: string;
    texto: {
      texto: string;
      hiloClave: string | null;
      tipoLetra: string | null;
      porRenglon?: readonly { hiloClave: string | null; tipoLetra: string | null }[] | undefined;
    };
  }[],
): string[] {
  const out = new Set<string>();
  for (const e of elecciones) {
    if (e.modo !== "texto") continue;
    const t = e.texto;
    const lineas = t.texto
      .split("\n")
      .map((r) => r.trim())
      .filter((r) => r !== "")
      .slice(0, RENGLONES_DEL_ERP.length);
    lineas.forEach((linea, i) => {
      const propio = t.porRenglon?.[i];
      const rev = revisarRenglon({
        renglon: (i + 1) as NumeroDeRenglon,
        texto: linea,
        cveLetra: propio?.tipoLetra ?? t.tipoLetra,
        hiloIris: propio?.hiloClave ?? t.hiloClave,
      });
      for (const b of rev.bloqueos) out.add(b);
    });
  }
  return [...out];
}

/* ══ PAQUETE C2 · LAS REGLAS QUE FALTABAN (2026-11-13) ══════════════════════
 * Orden de Diego (2026-11-14): «YA implementes todo lo de textos». Fuente de
 * cada regla: conocimiento/negocio/textos-bordados.md (código NT-ventas y SP
 * vivos, sólo SELECT). Lo que no está en esa fuente queda como HUECO declarado.
 * Puro: sin red, sin React, sin importar texto-bordado.ts (que importa este). */

/* ── M3 · Las cuatro herramientas de captura ────────────────────────────────
 * UscNombresDeptos.cs:165-190: ToUpper / ToLower / Capitalizar / TipoOracion
 * sobre toda la lista. El cuerpo de las extensiones Capitalizar y TipoOracion
 * no está leído: se toma su nombre literal (inicial de cada palabra / del
 * texto). Ñ y acentos se respetan (toLocale*, es-MX). */
export type ConversionDeTexto = "mayusculas" | "minusculas" | "capitalizar" | "oracion";
export function convertirTexto(texto: string, modo: ConversionDeTexto): string {
  if (modo === "mayusculas") return texto.toLocaleUpperCase("es-MX");
  const min = texto.toLocaleLowerCase("es-MX");
  if (modo === "minusculas") return min;
  if (modo === "capitalizar")
    return min.replace(
      /(^|[^\p{L}\p{N}])(\p{L})/gu,
      (_m, a: string, l: string) => a + l.toLocaleUpperCase("es-MX"),
    );
  return min.replace(
    /^(\P{L}*)(\p{L})/u,
    (_m, a: string, l: string) => a + l.toLocaleUpperCase("es-MX"),
  );
}

/* ── M2 · minMay ────────────────────────────────────────────────────────────
 * UscGridPedidosAdv.cs:851-858: `if (item.Nombre.Any(c=> char.IsLower(c)))
 * t1.Minmay = 1; else 0;` — viaja a Usp_ObtieneCaracteresTextosPrendas. */
export const minMayDe = (texto: string): 0 | 1 =>
  [...texto].some((c) => c !== c.toLocaleUpperCase("es-MX")) ? 1 : 0;

/* ── C2 · Qué caracteres trae cada letra ────────────────────────────────────
 * pvletrasTamanio (vivo): A-Z, a-z, Á É Í Ó Ú, Ñ, dígitos, espacio y signos;
 * las minúsculas acentuadas y la ñ DEPENDEN de la letra. La pantalla las usa
 * para decir «esta letra no trae “é”; éstas sí: …» sin inventar sustitutos. */
export const caracteresDeLetra = (cveLetra: string): string[] => [
  ...(PERMITIDOS.get(cveLetra.trim())?.keys() ?? []),
];
/** Letras bordables (L1+L3) que sí escriben TODO el texto (C1 pasa). */
export const letrasQueAdmiten = (texto: string): Letra[] =>
  LETRAS_PARA_TEXTO.filter((l) => caracteresNoValidos(texto.trim(), l.cve).length === 0);

/* ── L2 · La letra ES el tamaño ─────────────────────────────────────────────
 * pvpednombre no tiene campo de alto: el alto viene en el nombre del tipo de
 * letra de pvcatletras («Normal Chica 7mm», «Cursiva Grande 13mm»…). Sin «mm»
 * en el nombre (letras viejas 01-13), null: no se inventa. */
export function altoDeLetraMm(cve: string | null | undefined): number | null {
  const m = /(\d+(?:\.\d+)?)\s*mm/i.exec(letraDelErp(cve)?.nombre ?? "");
  return m ? Number(m[1]) : null;
}
/** Las alturas que existen: las de las letras bordables, sin repetir. Es la
 *  única «altura de letra» que viaja al ERP (por la cve_letra). */
export const ALTURAS_DE_LETRA_MM: readonly number[] = [
  ...new Set(
    LETRAS_PARA_TEXTO.map((l) => altoDeLetraMm(l.cve)).filter((n): n is number => n != null),
  ),
].sort((a, b) => a - b);

/* ── W4 · El mensaje literal del SP al rechazar por ancho ───────────────────
 * Usp_ObtieneCaracteresTextosPrendas (vivo). */
export const mensajeSobrepasaDelSp = (r: {
  numTexto: number;
  texto: string;
  sku10: string;
  talla: string;
  posicion: string;
  descPosicion: string;
}): string =>
  `El texto ${r.numTexto}(${r.texto.trim()}) del articulo ${r.sku10}${r.talla} en la posición (${r.posicion}) ${r.descPosicion.trim()} sobrepasan el número de caracteres permitidos, cualquier aclaración favor de comunicarse con el Dpto de Bordados.`;

/* ── V1 / $3 · La ruta de cobro y lo que cubre ──────────────────────────────
 * UscEstilos.cs:259-330: el estilo marca "1","2","3","12","13","23","123";
 * viaja en pLogotipos/@Texto varchar(5) (PedidosCRUDRepository.cs:383) y en
 * pvPedKitLog.ruta. UscGridPedidosAdv.cs:803-833: el texto N no se captura si
 * la ruta cobrada no contiene N («Primero debes hacer el cobro para el texto N»). */
export const RUTAS_DE_TEXTO = ["1", "2", "3", "12", "13", "23", "123"] as const;
export type RutaDeTexto = (typeof RUTAS_DE_TEXTO)[number];
/** La ruta de un texto con sus renglones EN SU POSICIÓN (vacío = no cuenta). */
export const rutaDeRenglones = (renglones: readonly string[]): string =>
  renglones
    .slice(0, RENGLONES_DEL_ERP.length)
    .map((t, i) => (t.trim() === "" ? "" : String(i + 1)))
    .join("");
export const mensajeSinCobroDeTexto = (n: NumeroDeRenglon): string =>
  `Primero debes hacer el cobro para el texto ${n}`;
export function renglonesSinCobro(
  rutaCobrada: string,
  renglones: readonly string[],
): NumeroDeRenglon[] {
  return renglones
    .slice(0, 3)
    .flatMap((t, i) =>
      t.trim() !== "" && !rutaCobrada.includes(String(i + 1)) ? [(i + 1) as NumeroDeRenglon] : [],
    );
}

/* ── $1 / $4 / $5 · Los artículos del cobro ─────────────────────────────────
 * pvPedKitLog vivo: LG006A «1 BORDADO TEXTO» (334 568 renglones) y LG007A
 * «2 BORDADO TEXTO 1 Y TEXTO 2» (55 662), logo = cve_logotipo = artículo. Los
 * MONTOS no salen de aquí: los pone el servidor con IV00108 (precioTexto). */
export const ARTICULO_TEXTO_1 = "LG006A";
export const ARTICULO_TEXTO_2 = "LG007A";
/** $4: artículos de texto muertos en IV00101 («NO USAR…»): nunca se ofrecen. */
export const ARTICULOS_DE_TEXTO_MUERTOS: readonly string[] = ["LG008B", "LG009B", "LG018B"];
/** $5: pvLogosNombre (vivo, 14 claves): lo que el ERP trata como «logotipo de nombre». */
export const LOGOS_DE_NOMBRE: readonly string[] = [
  "LG003A",
  "LG003B",
  "LG003C",
  "LG006A",
  "LG007A",
  "LG008B",
  "LG009B",
  "LG015A",
  "LG016A",
  "LG018B",
  "LGFN0C",
  "LGFN0E",
  "LGFN0G",
  "LGFN0M",
];
/** LA ÚNICA REGLA DEL ARTÍCULO DEL COBRO DE TEXTO (la usan cobroDeTexto,
 *  calculo.ts, pedido-pv/partidas.ts y pedido-nt/armar.ts).
 *  Un renglón → LG006A; dos o más, o una posición «TEXTO 1 Y TEXTO 2» (P2) →
 *  LG007A. Lo que el ERP cobra de verdad (pvpedkitlog vivo, SELECT del
 *  2026-11-14): ruta «1» y «2» y «3» → LG006A (190 107 / 3 168 / 1 256 filas),
 *  «12», «13» y «23» → LG007A (30 724 / 120 / 468). La ruta «123» NO aparece
 *  nunca (0 filas): no hay artículo de tres textos en IV00101, así que se
 *  cobra LG007A por dos y el tercero queda como hueco declarado
 *  (HUECO_RUTA_123); nunca se inventa. */
export const HUECO_RUTA_123 =
  "Texto 3: con los tres renglones (ruta «123») no hay artículo de tres textos en IV00101 y el ERP nunca lo ha cobrado (0 filas en pvpedkitlog); Sistemas debe confirmar con qué se cobra el tercero.";
export const textosQueCobraLaRuta = (ruta: string, posicionDeDosTextos = false): 0 | 1 | 2 =>
  ruta === "" ? 0 : ruta.length >= 2 || posicionDeDosTextos ? 2 : 1;
export function articuloDeRuta(
  ruta: string,
  posicionDeDosTextos = false,
): { articulo: string | null; hueco: string | null } {
  const n = textosQueCobraLaRuta(ruta, posicionDeDosTextos);
  if (n === 0) return { articulo: null, hueco: null };
  return {
    articulo: n === 2 ? ARTICULO_TEXTO_2 : ARTICULO_TEXTO_1,
    hueco: ruta.length >= 3 ? HUECO_RUTA_123 : null,
  };
}

/* ── P1 / P2 · Dónde se permite texto ───────────────────────────────────────
 * UscImagenPrendaPosicion.cs:297-310, :355: el texto sólo va en posiciones
 * cuya descripción dice «TEXTO»; el logotipo nunca en ésas. «BORDAR TEXTO 1 Y
 * TEXTO 2 …» es otra posición, con su artículo (catalogo_posiciones.csv). */
/** LA ÚNICA REGLA de «es posición de texto» (unificada el 2026-11-23): la de
 *  `mapa-de-posiciones.ts` (`NOM|CARGO|TEXTO`, UscImagenPrendaPosicion.cs:299,
 *  :305; «NOMBRE Y CARGO LADO DERECHO» es de texto) y la de aquí (`TEXTO`)
 *  eran dos. `posicionAdmiteTexto` queda como alias. */
export const esPosicionDeTexto = (descripcion: string): boolean =>
  /NOM|CARGO|TEXTO/.test(descripcion.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase());
export const posicionAdmiteTexto = esPosicionDeTexto;
export const textosDeLaPosicion = (descripcion: string): 0 | 1 | 2 =>
  !posicionAdmiteTexto(descripcion) ? 0 : /TEXTO\s*1\s*Y\s*TEXTO\s*2/i.test(descripcion) ? 2 : 1;

/* ── N4 / N5 · La lista de nombres ──────────────────────────────────────────
 * BordadoNombre.cs:66-154: pegar una lista = un nombre por línea; cada uno
 * hereda letra y color del último capturado; el texto va recortado.
 * :205-269: «copiar letra/color a todos» por columna (sólo a los que tienen texto). */
export function nombresDeLista(
  pegado: string,
  heredado: { cveLetra: string | null; hiloIris: string | null },
): RenglonParaNombre[] {
  return pegado
    .split(/\r?\n|\r/)
    .map((l) => l.trim())
    .filter((l) => l !== "")
    .map((texto) => ({ texto, cveLetra: heredado.cveLetra, hiloIris: heredado.hiloIris }));
}
export function copiarLetraYColorATodos(
  nombres: readonly NombreParaElNt[],
  renglon: NumeroDeRenglon,
  de: { cveLetra: string | null; hiloIris: string | null },
): NombreParaElNt[] {
  return nombres.map((n) => {
    const r = [...n.renglones] as NombreParaElNt["renglones"];
    const i = renglon - 1;
    if (r[i]!.texto.trim() !== "")
      r[i] = { ...r[i]!, cveLetra: de.cveLetra, hiloIris: de.hiloIris };
    return { ...n, renglones: r };
  });
}

/* ── V2 · MATRIZ ────────────────────────────────────────────────────────────
 * UscGridPedidosAdv.cs:789-792: MATRIZ se salta las validaciones de texto.
 * `validarTexto` NO lo replica (la plataforma envía como PRUEBAS, hardcodes.ts):
 * valida siempre. Se declara para que nadie lo «arregle» a ciegas. */
export const SUCURSAL_QUE_EL_ERP_NO_VALIDA = "MATRIZ";

/* ── El doble chequeo: XML de Usp_ObtieneCaracteresTextosPrendas ────────────
 * UscGridPedidosAdv.cs:993-1025, un nodo por texto. tamanio = Σ TamanioX en
 * mm, decimal(5,1). El SP sólo LEE (tabla temporal); para llamarlo por el
 * bridge falta darlo de alta en su lista blanca (HUECO: hoy no está). */
export function xmlDeValidacionDeTextos(
  textos: readonly {
    numTexto: NumeroDeRenglon;
    texto: string;
    cveLetra: string;
    posicion: string;
    descPosicion: string;
    clase: string;
    sku15: string;
  }[],
): string | null {
  const nodos = textos.flatMap((t) => {
    const s = t.texto.trim();
    if (s === "" || caracteresNoValidos(s, t.cveLetra).length > 0) return [];
    const tabla = PERMITIDOS.get(t.cveLetra)!;
    const tamanio = Math.round([...s].reduce((a, c) => a + tabla.get(c)![1], 0) * 10) / 10;
    const at: [string, string | number][] = [
      ["numCaracteres", s.length],
      ["cveletra", t.cveLetra],
      ["posicion", t.posicion],
      ["clase", t.clase],
      ["talla", t.sku15.slice(13, 15)],
      ["minMay", minMayDe(s)],
      ["respuesta", 0],
      ["numTexto", t.numTexto],
      ["sku10", t.sku15.slice(0, 10)],
      ["texto", s],
      ["descposc", t.descPosicion],
      ["sku", t.sku15],
      ["tamanio", tamanio.toFixed(1)],
      ["espaciosImaginario", espaciosImaginarios(s)],
    ];
    return [`<textoposicion ${at.map(([k, v]) => `${k}="${esc(String(v))}"`).join(" ")}/>`];
  });
  return nodos.length ? `<textosposiciones>${nodos.join("")}</textosposiciones>` : null;
}

/* ══ API PARA EL PAQUETE DE PANTALLA ════════════════════════════════════════
 *
 *   opcionesDeTexto(descripcionPosicion, anchoCm?)   qué se puede elegir ahí
 *   validarTexto({ renglones, descripcionPosicion, anchoCm?, rutaCobrada? })
 *        → { ok, bloqueos[], avisos[], ruta, articulo, porRenglon[] }
 *   convertirTexto(t, "mayusculas" | "minusculas" | "capitalizar" | "oracion")
 *   letrasQueAdmiten(texto)       letras que sí escriben ese texto (acentos, ñ)
 *   caracteresDeLetra(cve)        lo que trae una letra
 *   nombresDeLista(pegado, heredado) / copiarLetraYColorATodos(...)
 *   xmlDeValidacionDeTextos(...)  para Usp_ObtieneCaracteresTextosPrendas
 * Los MONTOS nunca salen de aquí: `articulo` es la clave del cargo; el precio
 * lo pone el servidor (texto-bordado.ts `precioTexto`, IV00108). */
export type OpcionesDeTexto = {
  permitido: boolean;
  motivo: string | null;
  /** Cuántos textos cobra la posición (0 = no admite texto). */
  textosQueCobra: 0 | 1 | 2;
  renglonesMax: number;
  largoMax: number;
  anchoDisponibleCm: number;
  letras: {
    cve: string;
    nombre: string;
    altoMm: number | null;
    longitud: number;
    soloInicialMayuscula: boolean;
  }[];
  alturasMm: readonly number[];
  conversiones: readonly ConversionDeTexto[];
};
export function opcionesDeTexto(
  descripcionPosicion: string,
  anchoCm?: number | null,
): OpcionesDeTexto {
  const n = textosDeLaPosicion(descripcionPosicion);
  return {
    permitido: n > 0,
    motivo:
      n > 0
        ? null
        : `«${descripcionPosicion}» es posición de logotipo; el texto va en una que diga «TEXTO».`,
    textosQueCobra: n,
    renglonesMax: RENGLONES_DEL_ERP.length,
    largoMax: LARGO_MAX_TEXTO,
    anchoDisponibleCm: anchoCm ?? ANCHO_POR_OMISION_CM,
    letras: LETRAS_PARA_TEXTO.map((l) => ({
      cve: l.cve,
      nombre: l.nombre,
      altoMm: altoDeLetraMm(l.cve),
      longitud: l.longitud,
      soloInicialMayuscula: soloAdmiteInicial(l.cve),
    })),
    alturasMm: ALTURAS_DE_LETRA_MM,
    conversiones: ["mayusculas", "minusculas", "capitalizar", "oracion"],
  };
}

export type ValidacionDeTexto = {
  ok: boolean;
  bloqueos: string[];
  avisos: string[];
  ruta: string;
  articulo: string | null;
  porRenglon: RevisionDeRenglon[];
};
export function validarTexto(e: {
  /** Los renglones EN SU POSICIÓN: [nombre, depto, texto3]. */
  renglones: readonly { texto: string; cveLetra: string | null; hiloIris: string | null }[];
  descripcionPosicion: string;
  anchoCm?: number | null;
  /** La ruta ya cobrada en la partida; sin ella se cobra lo que se escribió. */
  rutaCobrada?: string | null;
}): ValidacionDeTexto {
  const bloqueos: string[] = [];
  const avisos: string[] = [];
  if (e.renglones.length > RENGLONES_DEL_ERP.length)
    bloqueos.push(
      `Van ${e.renglones.length} renglones; el ERP guarda ${RENGLONES_DEL_ERP.length} (nombre, departamento y texto 3).`,
    );
  const textos = e.renglones.slice(0, 3).map((r) => r.texto);
  const ruta = rutaDeRenglones(textos);
  if (ruta === "") bloqueos.push("Falta escribir el texto.");
  const op = opcionesDeTexto(e.descripcionPosicion, e.anchoCm);
  if (!op.permitido) bloqueos.push(op.motivo!);
  for (const n of renglonesSinCobro(e.rutaCobrada ?? ruta, textos))
    bloqueos.push(mensajeSinCobroDeTexto(n));
  const porRenglon = e.renglones.slice(0, 3).map((r, i) =>
    revisarRenglon({
      renglon: (i + 1) as NumeroDeRenglon,
      texto: r.texto,
      cveLetra: r.cveLetra,
      hiloIris: r.hiloIris,
      anchoDisponibleCm: op.anchoDisponibleCm,
    }),
  );
  for (const r of porRenglon) {
    bloqueos.push(...r.bloqueos);
    avisos.push(...r.avisos);
  }
  const { articulo, hueco } = articuloDeRuta(ruta, op.textosQueCobra === 2);
  if (hueco) avisos.push(hueco);
  return {
    ok: bloqueos.length === 0,
    bloqueos: [...new Set(bloqueos)],
    avisos,
    ruta,
    articulo,
    porRenglon,
  };
}
