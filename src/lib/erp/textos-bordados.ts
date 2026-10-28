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
 *   pvcatLetrasDetalle (121 filas: ancho de posición × caracteres máximos)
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

/* ── R7 · Mayúsculas ────────────────────────────────────────────────────────
 * El ERP NO fuerza mayúsculas: guarda lo capturado y ofrece Capitalizar,
 * Mayúsculas, Minúsculas y Oración como botones (UscGridNombres.cs:561-641).
 * PERO las letras cursiva, especial y script ('15','16','18','19','26','34',
 * '35', y las inactivas '02','03') sólo admiten la INICIAL de cada palabra en
 * mayúscula (Usp_ObtieneCaracteresTextosPrendas:62-71, dbo.InitCap). Port
 * literal de dbo.InitCap, con su borde: una inicial que cae en el último o
 * penúltimo carácter no se salta y cuenta como mayúscula de más. */
/** M3 · Las cuatro herramientas de captura del ERP sobre TODA la lista
 *  (`UscNombresDeptos.cs:165-190`: `ToUpper`, `ToLower`, `Capitalizar`,
 *  `TipoOracion`). Capitalizar = inicial de cada palabra; Oración = inicial
 *  del texto. El cuerpo de las dos extensiones del ERP no está leído: se toma
 *  su nombre literal (hueco menor declarado en el reporte). */
export type ConversionDeTexto = "mayusculas" | "minusculas" | "capitalizar" | "oracion";
export function convertirTexto(texto: string, modo: ConversionDeTexto): string {
  const min = texto.toLocaleLowerCase("es-MX");
  if (modo === "mayusculas") return texto.toLocaleUpperCase("es-MX");
  if (modo === "minusculas") return min;
  if (modo === "capitalizar")
    return min.replace(
      /(^|[\s\-/(".])(\p{L})/gu,
      (_m, a: string, l: string) => a + l.toLocaleUpperCase("es-MX"),
    );
  return min.replace(
    /^(\s*)(\p{L})/u,
    (_m, a: string, l: string) => a + l.toLocaleUpperCase("es-MX"),
  );
}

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
