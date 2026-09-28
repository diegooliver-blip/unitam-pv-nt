import { LARGOS, type SolicitudLogotipo } from "@/lib/logo-alta";
import { aSolicitudLogotipo } from "@/lib/alta-nt/armar";
import type { AltaDeLogotipoNT } from "@/lib/alta-nt/contrato";

/* El doble del NT · qué haría el servidor con lo que le mandamos
 * (2026-09-15).
 *
 * POR QUÉ EXISTE. La plataforma ya arma el alta completa de un logotipo, pero
 * todavía no hay puerta para mandarla (ver `conocimiento/negocio/contrato-logotipo-nt.md`).
 * Esperar a que la puerta exista para recién descubrir si el payload sirve es
 * el orden equivocado: se llega a pedir la conexión sin saber si funciona.
 *
 * Esto es lo contrario. Es una copia, en TypeScript, de lo que hacen los tres
 * procedimientos del ERP con lo que reciben, leída del T-SQL real:
 *
 *   `Spu_SolLogInsertaNvoLog`              el alta y sus 25 parámetros
 *   `spu_pvuPuntContornoImgLogo_Ins`       el XML del contorno
 *   `spu_GuardaPosicionesSolicitudLogotipo_Ins`  el XML de las posiciones
 *
 * No adivina: reproduce. Si el servidor trunca, aquí trunca; si el servidor se
 * queda con NULL sin avisar, aquí se dice en voz alta.
 *
 * LO QUE SÍ PRUEBA: que el payload cabe, que los XML se parsean con los mismos
 * nombres de atributo y los mismos tipos, y qué renglones quedarían escritos.
 *
 * LO QUE NO PRUEBA, y hay que decirlo: que la red llegue, que el token sirva,
 * ni que los catálogos de la base tengan nuestros valores. Lo primero es
 * permiso; lo último se prueba el día que se pueda leer el catálogo. Esto
 * demuestra el contrato, no la conexión.
 *
 * LOS ANCHOS DE COLUMNA NO LOS TENEMOS: en el SVN están los `ALTER` de
 * `pvuPuntContornoImgLogo` pero no el `CREATE` de `pvcatlogotipos`. Se valida
 * contra el ancho del PARÁMETRO, que es la primera puerta y la que trunca en
 * silencio.
 */

/* ── 1. Los tipos de SQL Server, con su comportamiento real ──────────────── */

export type Reparo = {
  campo: string;
  /** `trunca` el dato se mutila sin error · `error` el servidor truena ·
   *  `silencio` entra pero queda incompleto y nadie se entera. */
  clase: "trunca" | "error" | "silencio";
  que: string;
};

/** `varchar(n)` recibiendo un parámetro más largo: **trunca, no truena**. Por
 * eso es peligroso — el logotipo queda mal escrito para siempre y nadie ve un
 * error. El `UPPER()` del INSERT se aplica después. */
export function comoVarchar(
  valor: string,
  largo: number,
  campo: string,
  reparos: Reparo[],
): string {
  if (valor.length > largo) {
    reparos.push({
      campo,
      clase: "trunca",
      que: `${valor.length} caracteres no caben en varchar(${largo}): se guardaría «${valor.slice(0, largo)}».`,
    });
    return valor.slice(0, largo);
  }
  return valor;
}

export const LIMITE_TINYINT = 255;
export const LIMITE_SMALLINT = 32767;
export const LIMITE_INT = 2147483647;

/** `int`, `tinyint`, `smallint`: fuera de rango es error 220, no truncado. */
export function comoEntero(
  valor: number,
  limite: number,
  campo: string,
  reparos: Reparo[],
): number {
  if (!Number.isFinite(valor)) {
    reparos.push({ campo, clase: "error", que: "no es un número." });
    return 0;
  }
  const entero = Math.trunc(valor);
  if (entero < 0 && limite === LIMITE_TINYINT) {
    reparos.push({ campo, clase: "error", que: "tinyint no acepta negativos." });
    return 0;
  }
  if (Math.abs(entero) > limite) {
    reparos.push({
      campo,
      clase: "error",
      que: `${entero} desborda el entero (máximo ${limite}).`,
    });
    return 0;
  }
  return entero;
}

/** `numeric(p, s)`: redondea a `s` decimales y truena si la parte entera no
 * cabe en `p - s` dígitos (error 8115, "Arithmetic overflow"). */
export function comoNumerico(
  valor: number,
  precision: number,
  escala: number,
  campo: string,
  reparos: Reparo[],
): number {
  if (!Number.isFinite(valor)) {
    reparos.push({ campo, clase: "error", que: "no es un número." });
    return 0;
  }
  const factor = 10 ** escala;
  const redondeado = Math.round(valor * factor) / factor;
  const enteros = Math.floor(Math.abs(redondeado)).toString().length;
  if (enteros > precision - escala) {
    reparos.push({
      campo,
      clase: "error",
      que: `${redondeado} desborda numeric(${precision},${escala}).`,
    });
    return 0;
  }
  return redondeado;
}

/* ── 2. Cómo lee XML SQL Server ──────────────────────────────────────────── */

/** `T.Item.value('@Attr', 'TIPO')` tiene dos comportamientos que hay que
 * conocer, porque los dos son silenciosos:
 *
 *  · Si el atributo NO EXISTE, devuelve NULL y el renglón entra con huecos.
 *    Un nombre de atributo mal escrito no da error: da una tabla vacía.
 *  · Si existe pero no convierte al tipo, ahí sí truena (error 245).
 */
export type LecturaXml =
  { ok: true; nodos: Record<string, string>[] } | { ok: false; motivo: string };

export function leerPartidas(xml: string): LecturaXml {
  const raiz = /^\s*<Partidas>([\s\S]*)<\/Partidas>\s*$/.exec(xml);
  if (!raiz) {
    return {
      ok: false,
      motivo: "el XML no es <Partidas>…</Partidas>: el SP no encontraría nodos.",
    };
  }
  const nodos: Record<string, string>[] = [];
  const cuerpo = raiz[1]!;
  const partida = /<Partida\b([^>]*)\/>/g;
  let m: RegExpExecArray | null;
  while ((m = partida.exec(cuerpo)) !== null) {
    const attrs: Record<string, string> = {};
    const attr = /(\w+)\s*=\s*"([^"]*)"/g;
    let a: RegExpExecArray | null;
    while ((a = attr.exec(m[1]!)) !== null) attrs[a[1]!] = desescapar(a[2]!);
    nodos.push(attrs);
  }
  if (nodos.length === 0 && cuerpo.trim() !== "") {
    return {
      ok: false,
      motivo: "hay contenido pero ningún <Partida …/>: el SP insertaría cero renglones.",
    };
  }
  return { ok: true, nodos };
}

const desescapar = (v: string): string =>
  v
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&");

/** El equivalente de `.value('@X','INT')`: ausente es NULL, presente pero
 * ilegible es error. */
export function valorEntero(
  nodo: Record<string, string>,
  attr: string,
  limite: number,
  reparos: Reparo[],
): number | null {
  const crudo = nodo[attr];
  if (crudo === undefined) {
    reparos.push({
      campo: attr,
      clase: "silencio",
      que: `el atributo no viene: el servidor lo guardaría NULL sin avisar.`,
    });
    return null;
  }
  if (!/^-?\d+$/.test(crudo.trim())) {
    reparos.push({ campo: attr, clase: "error", que: `«${crudo}» no convierte a entero.` });
    return null;
  }
  return comoEntero(Number(crudo), limite, attr, reparos);
}

export function valorNumerico(
  nodo: Record<string, string>,
  attr: string,
  precision: number,
  escala: number,
  reparos: Reparo[],
): number | null {
  const crudo = nodo[attr];
  if (crudo === undefined) {
    reparos.push({ campo: attr, clase: "silencio", que: "el atributo no viene: quedaría NULL." });
    return null;
  }
  if (!/^-?\d+(\.\d+)?$/.test(crudo.trim())) {
    reparos.push({
      campo: attr,
      clase: "error",
      que: `«${crudo}» no convierte a numérico — ojo con la coma decimal.`,
    });
    return null;
  }
  return comoNumerico(Number(crudo), precision, escala, attr, reparos);
}

/* ── 3. El contorno ──────────────────────────────────────────────────────── */

/** Lo que queda en `pvuPuntContornoImgLogo`. Los nombres son los del INSERT. */
export type RenglonContorno = {
  cve_logo: string;
  LinIniX: number | null;
  LinIniY: number | null;
  LinFinX: number | null;
  LinFinY: number | null;
  Usuario: string;
  Aro: number | null;
};

export const LARGO_USUARIO_CONTORNO = 25;

export function insertarContorno(
  xml: string,
  cveLogo: string,
): { renglones: RenglonContorno[]; reparos: Reparo[] } {
  const reparos: Reparo[] = [];
  const lectura = leerPartidas(xml);
  if (!lectura.ok) {
    reparos.push({ campo: "xmlContorno", clase: "silencio", que: lectura.motivo });
    return { renglones: [], reparos };
  }
  const renglones = lectura.nodos.map((n) => ({
    cve_logo: cveLogo,
    LinIniX: valorEntero(n, "LinIniX", LIMITE_INT, reparos),
    LinIniY: valorEntero(n, "LinIniY", LIMITE_INT, reparos),
    LinFinX: valorEntero(n, "LinFinX", LIMITE_INT, reparos),
    LinFinY: valorEntero(n, "LinFinY", LIMITE_INT, reparos),
    Usuario: comoVarchar(n["Usuario"] ?? "", LARGO_USUARIO_CONTORNO, "Usuario", reparos),
    Aro: valorNumerico(n, "Aro", 8, 2, reparos),
  }));
  if (renglones.length === 0) {
    reparos.push({
      campo: "xmlContorno",
      clase: "silencio",
      que: "cero puntos de contorno: el logotipo entraría sin figura marcada.",
    });
  }
  return { renglones, reparos };
}

/* ── 3b. Las posiciones ──────────────────────────────────────────────────── */

/** Lo que queda en `pvuPosicionesLogotiposDet`. Solo los campos que hacen
 * trabajo; los dieciséis extremos de línea entran en cero y no aportan nada a
 * la verificación. */
export type RenglonPosicion = {
  cve_logo: string;
  IdPosicionPrenda: number | null;
  ClavePosic: string;
  Lin: string;
  SubLin: string;
  IdClase: string;
  Ancho: number | null;
  Alto: number | null;
  Diametro: number | null;
  IdFormaLogo: number | null;
  IdTipoPrenda: number | null;
  TallaIni: string;
  TallaFin: string;
  LocX: number | null;
  LocY: number | null;
  Fondo: number | null;
  AnchoRect: number | null;
  Aro: number | null;
};

/** `spu_GuardaPosicionesSolicitudLogotipo_Ins`, con los anchos de su tabla
 * temporal: `ClavePosic`, `Lin`, `SubLin`, `TallaIni` y `TallaFin` son
 * `varchar(2)`, e `IdClase` `varchar(20)`. */
export function insertarPosiciones(
  xml: string,
  cveLogo: string,
): { renglones: RenglonPosicion[]; reparos: Reparo[] } {
  const reparos: Reparo[] = [];
  const lectura = leerPartidas(xml);
  if (!lectura.ok) {
    reparos.push({ campo: "xmlPosiciones", clase: "silencio", que: lectura.motivo });
    return { renglones: [], reparos };
  }
  const renglones = lectura.nodos.map((n) => ({
    cve_logo: cveLogo,
    IdPosicionPrenda: valorEntero(n, "IdPosicionPrenda", LIMITE_INT, reparos),
    ClavePosic: comoVarchar(n["ClavePosic"] ?? "", 2, "ClavePosic", reparos),
    Lin: comoVarchar(n["Lin"] ?? "", 2, "Lin", reparos),
    SubLin: comoVarchar(n["SubLin"] ?? "", 2, "SubLin", reparos),
    IdClase: comoVarchar(n["IdClase"] ?? "", 20, "IdClase", reparos),
    Ancho: valorNumerico(n, "Ancho", 18, 2, reparos),
    Alto: valorNumerico(n, "Alto", 18, 2, reparos),
    Diametro: valorNumerico(n, "Diametro", 18, 2, reparos),
    IdFormaLogo: valorEntero(n, "IdFormaLogo", LIMITE_INT, reparos),
    IdTipoPrenda: valorEntero(n, "IdTipoPrenda", LIMITE_INT, reparos),
    TallaIni: comoVarchar(n["TallaIni"] ?? "", 2, "TallaIni", reparos),
    TallaFin: comoVarchar(n["TallaFin"] ?? "", 2, "TallaFin", reparos),
    LocX: valorEntero(n, "LocX", LIMITE_SMALLINT, reparos),
    LocY: valorEntero(n, "LocY", LIMITE_SMALLINT, reparos),
    Fondo: valorEntero(n, "Fondo", LIMITE_TINYINT, reparos),
    AnchoRect: valorEntero(n, "AnchoRect", LIMITE_INT, reparos),
    Aro: valorNumerico(n, "Aro", 8, 2, reparos),
  }));
  if (renglones.length === 0) {
    reparos.push({
      campo: "xmlPosiciones",
      clase: "silencio",
      que: "cero posiciones: el logotipo quedaría dado de alta sin decir en qué parte de la prenda va.",
    });
  }
  return { renglones, reparos };
}

/* ── 4. El alta ──────────────────────────────────────────────────────────── */

/** Las cuatro técnicas a las que el SP les pone fecha de inicio de vigencia.
 * Escritas con su acento, como en el T-SQL: la comparación es por texto. */
export const TECNICAS_CON_VIGENCIA = [
  "Bordado",
  "Bordado con Aplicación",
  "Gorra",
  "Bordado dry action",
] as const;

/** El renglón de `pvcatsucfolio` del que sale la clave. */
export type Folio = { cve_sucursal: string; tipo_docto: "L"; serie: string; consecutivo: number };

/** El par (tipo de logotipo, tamaño) → código de digitalización, de
 * `pvcatborimp_codigo`. Si el par no está, el SP deja `codigo_digit` en NULL y
 * **no avisa**. */
export type CodigoDigitalizacion = { tipologotipo: string; tamano: string; digitalizacion: string };

export type BaseSimulada = {
  folios: Folio[];
  codigos: CodigoDigitalizacion[];
};

export type RenglonLogotipo = {
  cve_logo: string;
  descripcion: string;
  cve_cte: string;
  agente: string;
  ancho: string;
  alto: string;
  tipo: string;
  cve_tipotela: string;
  num_hilos: string;
  qgenera: string;
  status: "S";
  cve_sucursal: string;
  tipo_logo: string;
  tamano: string;
  cve_tamano: string;
  codigo_digit: string | null;
  fechaImagen: "GETDATE()" | null;
  itemnmbr: string;
  OpcionTamano: number;
  FechaIniVig: "GETDATE()" | null;
  Duplicado: string;
  ColorRibete: string;
  Id_TipoVinil: number;
};

export type Resultado = {
  /** La clave que devolvería el parámetro de salida. */
  cveLogotipo: string;
  logotipo: RenglonLogotipo;
  contorno: RenglonContorno[];
  posiciones: RenglonPosicion[];
  reparos: Reparo[];
  /** El consecutivo con el que quedaría la sucursal. */
  folio: Folio | null;
};

/** Reproduce `Spu_SolLogInsertaNvoLog` de arriba a abajo. */
export function ejecutarAlta(
  sol: SolicitudLogotipo,
  base: BaseSimulada,
): Resultado | { rechazo: string; reparos: Reparo[] } {
  const reparos: Reparo[] = [];

  // 1. Los parámetros, cada uno contra su declaración.
  const descripcion = comoVarchar(sol.descripcion, LARGOS.descripcion, "descripcion", reparos);
  const cve_cte = comoVarchar(sol.cve_cte, LARGOS.cve_cte, "cve_cte", reparos);
  const cve_sucursal = comoVarchar(sol.cve_sucursal, LARGOS.cve_sucursal, "cve_sucursal", reparos);
  const tipologo = comoVarchar(sol.tipologo, LARGOS.tipologo, "tipologo", reparos);
  const tamano = comoVarchar(sol.tamano, LARGOS.tamano, "tamano", reparos);
  const agente = comoVarchar(sol.agente, LARGOS.agente, "agente", reparos);
  const ancho = comoVarchar(sol.ancho, LARGOS.ancho, "ancho", reparos);
  const alto = comoVarchar(sol.alto, LARGOS.alto, "alto", reparos);
  const cve_tipotela = comoVarchar(sol.cve_tipotela, LARGOS.cve_tipotela, "cve_tipotela", reparos);
  const art = comoVarchar(sol.art, LARGOS.art, "art", reparos);
  const num_hilos = comoVarchar(sol.num_hilos, LARGOS.num_hilos, "num_hilos", reparos);
  const qgenera = comoVarchar(sol.qgenera, LARGOS.qgenera, "qgenera", reparos);
  comoVarchar(sol.Observacion, LARGOS.Observacion, "Observacion", reparos);
  const cvetamano = comoVarchar(sol.cvetamano, LARGOS.cvetamano, "cvetamano", reparos);
  const duplica = comoVarchar(sol.duplica, LARGOS.duplica, "duplica", reparos);
  const colorRibete = comoVarchar(sol.colorRibete, LARGOS.colorRibete, "colorRibete", reparos);
  comoVarchar(sol.correo, LARGOS.correo, "correo", reparos);
  comoNumerico(sol.celular, 18, 0, "celular", reparos);
  const idTipoVinil = comoEntero(sol.idTipoVinil, LIMITE_TINYINT, "idTipoVinil", reparos);
  const opcionTamano = comoEntero(sol.opcionTamano, LIMITE_INT, "opcionTamano", reparos);

  if (sol.tipo !== "N" && sol.tipo !== "R") {
    return { rechazo: `El parámetro tipo solo admite N o R; llegó «${sol.tipo}».`, reparos };
  }

  // 2. La clave: serie + consecutivo de la sucursal (tipo_docto 'L').
  const folio = base.folios.find((f) => f.cve_sucursal === cve_sucursal && f.tipo_docto === "L");
  if (!folio) {
    return {
      rechazo: `La sucursal ${cve_sucursal} no tiene renglón en pvcatsucfolio con tipo_docto='L': el alta no puede generar clave.`,
      reparos,
    };
  }
  const consecutivo = folio.consecutivo + 1;
  const cveLogotipo = comoVarchar(
    `${folio.serie}${consecutivo}`,
    LARGOS.cvetamano,
    "cve_logotipo",
    reparos,
  );

  // 3. El código de digitalización, por el PAR de textos.
  const codigo = base.codigos.find((c) => c.tipologotipo === tipologo && c.tamano === tamano);
  if (!codigo) {
    reparos.push({
      campo: "codigo_digit",
      clase: "silencio",
      que: `no hay renglón en pvcatborimp_codigo para («${tipologo}», «${tamano}»): el logotipo entraría SIN código de digitalización y nadie se entera.`,
    });
  }

  // 4. La fecha de vigencia, solo para las cuatro técnicas de bordado.
  const conVigencia = (TECNICAS_CON_VIGENCIA as readonly string[]).includes(tipologo);

  const logotipo: RenglonLogotipo = {
    cve_logo: cveLogotipo,
    // El INSERT guarda UPPER(@descripcion).
    descripcion: descripcion.toUpperCase(),
    cve_cte,
    agente,
    ancho,
    alto,
    tipo: sol.tipo,
    cve_tipotela,
    num_hilos,
    qgenera,
    status: "S",
    cve_sucursal,
    tipo_logo: tipologo,
    tamano,
    cve_tamano: cvetamano,
    codigo_digit: codigo?.digitalizacion ?? null,
    fechaImagen: sol.tieneImagen === 1 ? "GETDATE()" : null,
    itemnmbr: art,
    OpcionTamano: opcionTamano,
    FechaIniVig: conVigencia && duplica === "" ? "GETDATE()" : null,
    Duplicado: duplica,
    ColorRibete: colorRibete,
    Id_TipoVinil: idTipoVinil,
  };

  // El SP llama a los dos hijos DENTRO de la misma operación, en este orden.
  const posiciones = insertarPosiciones(sol.xmlPosiciones, cveLogotipo);
  reparos.push(...posiciones.reparos);
  const contorno = insertarContorno(sol.xmlContorno, cveLogotipo);
  reparos.push(...contorno.reparos);

  return {
    cveLogotipo,
    logotipo,
    contorno: contorno.renglones,
    posiciones: posiciones.renglones,
    reparos,
    folio: { ...folio, consecutivo },
  };
}

/** El alta del contrato (`alta-nt/armar.ts`), corrida por el procedimiento.
 *  Es la puerta que usan /logotipo y el pedido: los dos arman con el mismo
 *  `armarAltaDelLogotipo` y simulan con esto. */
export const simularAlta = (alta: AltaDeLogotipoNT, base: BaseSimulada) =>
  ejecutarAlta(aSolicitudLogotipo(alta), base);

export const fueRechazado = (
  r: ReturnType<typeof ejecutarAlta>,
): r is { rechazo: string; reparos: Reparo[] } => "rechazo" in r;

/* ── 5. El veredicto, en una línea ───────────────────────────────────────── */

export type Veredicto = {
  pasa: boolean;
  /** Lo que rompería el alta. */
  graves: Reparo[];
  /** Lo que entraría mal sin avisar. Es lo caro: no se descubre hasta bordar. */
  silenciosos: Reparo[];
  resumen: string;
};

export function veredicto(r: ReturnType<typeof ejecutarAlta>): Veredicto {
  if (fueRechazado(r)) {
    return { pasa: false, graves: [], silenciosos: [], resumen: r.rechazo };
  }
  const graves = r.reparos.filter((x) => x.clase === "error" || x.clase === "trunca");
  const silenciosos = r.reparos.filter((x) => x.clase === "silencio");
  if (graves.length > 0) {
    return {
      pasa: false,
      graves,
      silenciosos,
      resumen: `El alta entraría con ${graves.length} dato(s) mutilado(s): ${graves[0]!.campo}.`,
    };
  }
  if (silenciosos.length > 0) {
    return {
      pasa: true,
      graves,
      silenciosos,
      resumen: `Pasa, pero con ${silenciosos.length} hueco(s) que el servidor no reclama: ${silenciosos[0]!.campo}.`,
    };
  }
  return {
    pasa: true,
    graves,
    silenciosos,
    resumen: `Pasa limpio. Clave ${r.cveLogotipo}, ${r.posiciones.length} posición(es) y ${r.contorno.length} puntos de contorno.`,
  };
}
