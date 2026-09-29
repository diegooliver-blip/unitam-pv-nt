import type { FaltaAlta } from "@/lib/logo-alta";
import type { TipoLogotipo } from "@/lib/logo-compilador";
import {
  LADO_DEL_ARCHIVO_DEL_ERP,
  MIME_DEL_ERP,
  medidaParaElErp,
  nombreDelArchivoDelErp,
} from "@/lib/formato-para-el-erp";

/* EL ALTA DE UN LOGOTIPO EN EL NT · un solo contrato, tipado.
 *
 * Es el §2 de `conocimiento/negocio/contrato-logotipo-nt.md`, campo por campo:
 * los 25 parámetros de `Spu_SolLogInsertaNvoLog` con su tipo y su largo del
 * T-SQL (parte 1), el XML de `Spu_SolLogInsertaHilos` (parte 2) y el JPG que
 * confirma la transacción (parte 3, `AccionesLogotipos.cs:155-202`).
 *
 * LO QUE LA PLATAFORMA NO SABE VIAJA COMO PENDIENTE, NUNCA COMO VALOR. Los
 * campos marcados ⚠️ en el contrato —tipologo y tamano como texto exacto del
 * catálogo, agente, cve_tipotela, art, colorRibete, idTipoVinil, xmlPosiciones—
 * salen `{ pendiente: true, motivo }`. Cuando la plataforma tiene una lectura
 * propia (el texto de la técnica, el nombre del tamaño, el usuario de la
 * sesión) va en `candidato`: se ENSEÑA y la usa el simulacro, pero el puerto
 * real se niega a mandar un alta con pendientes, así que un candidato nunca
 * llega al NT disfrazado de dato.
 *
 * Todo lo de este archivo es puro: se prueba sin DOM y sin red. */

/* ── 1. Un campo: o tiene valor, o está pendiente y dice por qué ─────────── */

export type Pendiente = {
  readonly pendiente: true;
  readonly motivo: string;
  /** Lo que la plataforma leyó por su cuenta. NO se manda: ver arriba. */
  readonly candidato?: string;
};
export type ConValor<T> = { readonly pendiente?: false; readonly valor: T };
export type Campo<T> = ConValor<T> | Pendiente;

export const conValor = <T>(valor: T): ConValor<T> => ({ valor });
export const pendiente = (motivo: string, candidato?: string): Pendiente =>
  candidato === undefined ? { pendiente: true, motivo } : { pendiente: true, motivo, candidato };
export const esPendiente = <T>(c: Campo<T>): c is Pendiente => c.pendiente === true;

/* ── 2. La tabla del contrato, tal cual §2 ───────────────────────────────── */

export type TipoSql =
  | { tipo: "varchar"; largo: number }
  | { tipo: "int"; nulo?: boolean }
  | { tipo: "tinyint" }
  | { tipo: "numeric"; precision: 18; escala: 0 }
  | { tipo: "xml" };

export type RenglonDelContrato = {
  n: number;
  campo: keyof ParametrosDelAlta;
  sql: TipoSql;
  /** `salida` = parámetro OUTPUT: lo llena el servidor, nunca nosotros. */
  direccion: "entrada" | "salida";
  /** Si vacío el ERP no lo acepta (o el alta queda inservible). */
  requerido: boolean;
};

const v = (largo: number): TipoSql => ({ tipo: "varchar", largo });

/** §2, parte 1. El orden y los nombres son los del contrato. */
export const CONTRATO_DEL_ALTA: readonly RenglonDelContrato[] = [
  { n: 1, campo: "descripcion", sql: v(60), direccion: "entrada", requerido: true },
  { n: 2, campo: "cve_cte", sql: v(15), direccion: "entrada", requerido: true },
  { n: 3, campo: "cve_sucursal", sql: v(15), direccion: "entrada", requerido: true },
  { n: 4, campo: "tipologo", sql: v(50), direccion: "entrada", requerido: true },
  { n: 5, campo: "tamano", sql: v(80), direccion: "entrada", requerido: true },
  { n: 6, campo: "agente", sql: v(15), direccion: "entrada", requerido: true },
  { n: 7, campo: "ancho", sql: v(15), direccion: "entrada", requerido: true },
  { n: 8, campo: "alto", sql: v(15), direccion: "entrada", requerido: true },
  { n: 9, campo: "cve_tipotela", sql: v(16), direccion: "entrada", requerido: true },
  { n: 10, campo: "art", sql: v(17), direccion: "entrada", requerido: true },
  { n: 11, campo: "num_hilos", sql: v(2), direccion: "entrada", requerido: true },
  { n: 12, campo: "qgenera", sql: v(15), direccion: "entrada", requerido: true },
  { n: 13, campo: "observacion", sql: v(8000), direccion: "entrada", requerido: false },
  { n: 14, campo: "cvetamano", sql: v(15), direccion: "entrada", requerido: true },
  { n: 15, campo: "cve_logotipo", sql: v(15), direccion: "salida", requerido: false },
  { n: 16, campo: "tieneImagen", sql: { tipo: "int" }, direccion: "entrada", requerido: true },
  { n: 17, campo: "tipo", sql: v(1), direccion: "entrada", requerido: true },
  {
    n: 18,
    campo: "celular",
    sql: { tipo: "numeric", precision: 18, escala: 0 },
    direccion: "entrada",
    requerido: false,
  },
  { n: 19, campo: "correo", sql: v(100), direccion: "entrada", requerido: false },
  {
    n: 20,
    campo: "opcionTamano",
    sql: { tipo: "int", nulo: true },
    direccion: "entrada",
    requerido: false,
  },
  { n: 21, campo: "duplica", sql: v(15), direccion: "entrada", requerido: false },
  { n: 22, campo: "colorRibete", sql: v(8), direccion: "entrada", requerido: false },
  { n: 23, campo: "idTipoVinil", sql: { tipo: "tinyint" }, direccion: "entrada", requerido: false },
  { n: 24, campo: "xmlPosiciones", sql: { tipo: "xml" }, direccion: "entrada", requerido: true },
  { n: 25, campo: "xmlContorno", sql: { tipo: "xml" }, direccion: "entrada", requerido: true },
];

/** Los parámetros de `Spu_SolLogInsertaNvoLog`. */
export type ParametrosDelAlta = {
  descripcion: Campo<string>;
  cve_cte: Campo<string>;
  cve_sucursal: Campo<string>;
  /** ⚠️ TEXTO del catálogo, no id (§4). */
  tipologo: Campo<string>;
  /** ⚠️ TEXTO del catálogo, no id (§4). */
  tamano: Campo<string>;
  /** ⚠️ falta el catálogo de agentes por sucursal. */
  agente: Campo<string>;
  /** En cm, dos decimales, como texto: `varchar(15)`. */
  ancho: Campo<string>;
  alto: Campo<string>;
  /** ⚠️ falta el catálogo de telas de muestra. */
  cve_tipotela: Campo<string>;
  /** ⚠️ el par (art, clave) debe existir en catálogo. */
  art: Campo<string>;
  /** El CONTEO de hilos, no la lista. */
  num_hilos: Campo<string>;
  qgenera: Campo<string>;
  observacion: Campo<string>;
  cvetamano: Campo<string>;
  /** OUTPUT. Lo genera el servidor: de este lado es siempre `null`. */
  cve_logotipo: null;
  tieneImagen: Campo<number>;
  tipo: Campo<"N" | "R">;
  /** `numeric(18,0)`; 0 = sin celular. */
  celular: Campo<number>;
  correo: Campo<string>;
  /** `int` que acepta null: null en las técnicas del Manual de Medidas. */
  opcionTamano: Campo<number | null>;
  duplica: Campo<string>;
  /** ⚠️ obligatorio si tipo 4; falta el catálogo. */
  colorRibete: Campo<string>;
  /** ⚠️ obligatorio si tipo 8; falta el catálogo. */
  idTipoVinil: Campo<number>;
  /** ⚠️ depende del catálogo de posiciones (§4). */
  xmlPosiciones: Campo<string>;
  xmlContorno: Campo<string>;
};

/* ── 3. Parte 2: los hilos ───────────────────────────────────────────────── */

/** Mínimo uno (salvo vinil y tipo 3), máximo 12, sin repetir. */
export const HILOS_MAXIMOS = 12;

export type HilosDelAlta = {
  /** `<Hilos><Hilo ClaveHilo=".." NumeroHilo="1" /></Hilos>`. Pendiente si
   *  las claves salieron del catálogo de prueba: el NT no las conoce. */
  xml: Campo<string>;
  /** Cuántos hilos: es lo que viaja en `num_hilos`. */
  cuantos: number;
  claves: readonly string[];
};

/* ── 4. Parte 3: la imagen ───────────────────────────────────────────────── */

/** `AccionesLogotipos.cs:155-202`: el archivo se llama así, con la diagonal
 *  invertida del ERP. `cve_logo` la genera el servidor, así que el nombre
 *  final lo pone la fachada con `nombreDelArchivo`. */
export const REGLA_DEL_NOMBRE = "{cve_sucursal}\\{cve_logo}.jpg";

export type ImagenDelAlta = {
  /** Solo JPG (`AccionesLogotipos.cs:742`). */
  mime: typeof MIME_DEL_ERP;
  /** Los bytes del JPG, en base64 (sin el prefijo `data:`). */
  base64: string;
  anchoPx: number;
  altoPx: number;
  /** El tamaño del arte del que salió: decide si tenía que quedar en 350
   *  exactos o si se quedó más chico porque nunca se amplía. */
  origen: { anchoPx: number; altoPx: number };
  /** De dónde salió este JPG: del vector limpio o del recorte de la foto, y
   *  por qué (`imagenParaElNTDesde`, `alta-nt/imagen.ts`). */
  fuenteDelJpg?: { fuente: "vector" | "foto"; motivo: string };
};

/** Los demás campos del formulario de la imagen (`AccionesLogotipos.cs:151-163`,
 *  `conocimiento/logotipo/02-almacenamiento-y-formato.md` §3.4). */
export type FormularioDeImagen = {
  Sucursal: string;
  /** Solo en recodificación. En un alta nueva va vacío. */
  sucursalLogo: "";
  /** La clave del logotipo: la pone el servidor. */
  NombreLogo: null;
  /** Solo en recodificación. */
  logosOriginal: "";
};

/* ── 5. El alta completa ─────────────────────────────────────────────────── */

export type AltaDeLogotipoNT = {
  parametros: ParametrosDelAlta;
  hilos: HilosDelAlta;
  imagen: Campo<ImagenDelAlta>;
  formularioDeImagen: FormularioDeImagen;
  contexto: {
    /** El ERP corta con «El cliente no puede ser mostrador»
     *  (`AccionesLogotipos.cs:1954-1959`). */
    clienteEsMostrador: boolean;
    tipoLogotipo: TipoLogotipo;
    /** Lo que el ERP revisaría antes de aceptar (`faltaParaSolicitar`). */
    reglasDelErp: readonly FaltaAlta[];
    /** Misma alta, misma llave: la fachada no da de alta dos veces. */
    idempotencia: string;
  };
};

/** El nombre del archivo, una vez que el servidor dio la clave. */
export const nombreDelArchivo = (a: AltaDeLogotipoNT, cveLogo: string): string =>
  nombreDelArchivoDelErp(a.formularioDeImagen.Sucursal, cveLogo);

/* ── 6. La validación ────────────────────────────────────────────────────── */

export type ErrorDeAlta =
  | { tipo: "desborda"; campo: string; largo: number; tiene: number; que: string }
  | { tipo: "falta"; campo: string; que: string }
  | { tipo: "tipo-sql"; campo: string; que: string }
  | { tipo: "cliente-mostrador"; campo: "cve_cte"; que: string }
  | { tipo: "hilos"; campo: "hilos"; que: string }
  | { tipo: "imagen-no-jpg"; campo: "imagen"; que: string }
  | { tipo: "imagen-lado"; campo: "imagen"; que: string }
  | { tipo: "imagen-transparente"; campo: "imagen"; que: string }
  | { tipo: "regla-erp"; campo: string; id: string; que: string };

export type Validacion = {
  errores: ErrorDeAlta[];
  pendientes: { campo: string; motivo: string }[];
  /** Sin errores y sin pendientes: se puede mandar tal cual. */
  lista: boolean;
};

const LIMITE_INT = 2147483647;

function revisarTipo(r: RenglonDelContrato, valor: unknown, errores: ErrorDeAlta[]): void {
  const campo = r.campo;
  const sql = r.sql;
  if (sql.tipo === "varchar") {
    if (typeof valor !== "string") {
      errores.push({ tipo: "tipo-sql", campo, que: `${campo} tiene que ser texto (varchar).` });
      return;
    }
    if (valor.length > sql.largo) {
      errores.push({
        tipo: "desborda",
        campo,
        largo: sql.largo,
        tiene: valor.length,
        que: `${campo}: ${valor.length} caracteres no caben en varchar(${sql.largo}); el NT lo truncaría.`,
      });
    }
    if (r.requerido && valor.trim() === "") {
      errores.push({ tipo: "falta", campo, que: `Falta ${campo}.` });
    }
    return;
  }
  if (sql.tipo === "xml") {
    if (typeof valor !== "string" || !valor.trim().startsWith("<")) {
      errores.push({ tipo: "tipo-sql", campo, que: `${campo} tiene que ser XML.` });
    }
    return;
  }
  if (valor === null) {
    if (sql.tipo === "int" && sql.nulo) return;
    errores.push({ tipo: "tipo-sql", campo, que: `${campo} no acepta null.` });
    return;
  }
  if (typeof valor !== "number" || !Number.isInteger(valor)) {
    errores.push({ tipo: "tipo-sql", campo, que: `${campo} tiene que ser un entero.` });
    return;
  }
  const fuera =
    sql.tipo === "tinyint"
      ? valor < 0 || valor > 255
      : sql.tipo === "int"
        ? Math.abs(valor) > LIMITE_INT
        : valor < 0 || String(valor).length > 18;
  if (fuera) {
    errores.push({ tipo: "tipo-sql", campo, que: `${campo}: ${valor} no cabe en ${sql.tipo}.` });
  }
}

/** Los bytes de un base64, sin depender del DOM ni de Node. */
export function bytesDeBase64(b64: string): Uint8Array {
  const limpio = b64.replace(/^data:[^,]*,/, "").replace(/\s+/g, "");
  const bin = atob(limpio);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

/** Lo que dicen los bytes, no lo que dice la etiqueta: formato, medida y si
 *  puede traer transparencia. JPEG no tiene canal alfa; PNG sí (tipo de color
 *  4 o 6, o un bloque tRNS). */
export function leerCabecera(
  b: Uint8Array,
):
  | { formato: "jpeg"; ancho: number; alto: number; componentes: number }
  | { formato: "png"; ancho: number; alto: number; conAlfa: boolean }
  | { formato: "otro" } {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) {
        i += 1;
        continue;
      }
      const m = b[i + 1]!;
      if (m === 0xff || m === 0x01 || (m >= 0xd0 && m <= 0xd8)) {
        i += m === 0xff ? 1 : 2;
        continue;
      }
      if (m === 0xd9 || m === 0xda) break;
      const largo = (b[i + 2]! << 8) | b[i + 3]!;
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        return {
          formato: "jpeg",
          alto: (b[i + 5]! << 8) | b[i + 6]!,
          ancho: (b[i + 7]! << 8) | b[i + 8]!,
          componentes: b[i + 9]!,
        };
      }
      i += 2 + largo;
    }
    return { formato: "jpeg", ancho: 0, alto: 0, componentes: 0 };
  }
  if (b.length > 25 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    const ancho = ((b[16]! << 24) | (b[17]! << 16) | (b[18]! << 8) | b[19]!) >>> 0;
    const alto = ((b[20]! << 24) | (b[21]! << 16) | (b[22]! << 8) | b[23]!) >>> 0;
    const tipoColor = b[25]!;
    let trns = false;
    for (let i = 33; i + 8 < b.length && !trns;) {
      const largo = ((b[i]! << 24) | (b[i + 1]! << 16) | (b[i + 2]! << 8) | b[i + 3]!) >>> 0;
      const nombre = String.fromCharCode(b[i + 4]!, b[i + 5]!, b[i + 6]!, b[i + 7]!);
      if (nombre === "tRNS") trns = true;
      if (nombre === "IDAT" || nombre === "IEND") break;
      i += 12 + largo;
    }
    return { formato: "png", ancho, alto, conAlfa: tipoColor === 4 || tipoColor === 6 || trns };
  }
  return { formato: "otro" };
}

function revisarImagen(img: ImagenDelAlta, errores: ErrorDeAlta[]): void {
  if (img.mime !== MIME_DEL_ERP) {
    errores.push({
      tipo: "imagen-no-jpg",
      campo: "imagen",
      que: `El NT solo acepta JPG; llegó ${img.mime}.`,
    });
  }
  let bytes: Uint8Array;
  try {
    bytes = bytesDeBase64(img.base64);
  } catch {
    errores.push({ tipo: "imagen-no-jpg", campo: "imagen", que: "La imagen no se pudo leer." });
    return;
  }
  const c = leerCabecera(bytes);
  if (c.formato !== "jpeg") {
    errores.push({
      tipo: "imagen-no-jpg",
      campo: "imagen",
      que: `Los bytes no son JPG (${c.formato === "png" ? "son PNG" : "formato desconocido"}).`,
    });
    if (c.formato === "png" && c.conAlfa) {
      errores.push({
        tipo: "imagen-transparente",
        campo: "imagen",
        que: "La imagen trae transparencia: hay que aplanarla sobre blanco.",
      });
    }
    return;
  }
  if (c.componentes !== 1 && c.componentes !== 3) {
    errores.push({
      tipo: "imagen-transparente",
      campo: "imagen",
      que: `El JPG trae ${c.componentes} canales; se espera un JPG opaco de 3 (o 1).`,
    });
  }
  const mayor = Math.max(c.ancho, c.alto);
  const esperado = medidaParaElErp(img.origen.anchoPx, img.origen.altoPx);
  if (
    mayor > LADO_DEL_ARCHIVO_DEL_ERP ||
    c.ancho !== esperado.ancho ||
    c.alto !== esperado.alto ||
    c.ancho !== img.anchoPx ||
    c.alto !== img.altoPx
  ) {
    errores.push({
      tipo: "imagen-lado",
      campo: "imagen",
      que: `El JPG mide ${c.ancho} × ${c.alto} px; de un arte de ${img.origen.anchoPx} × ${img.origen.altoPx} tenía que quedar en ${esperado.ancho} × ${esperado.alto} (lado mayor ${LADO_DEL_ARCHIVO_DEL_ERP}, sin ampliar).`,
    });
  }
}

/** Todo lo que impide mandar el alta, y todo lo que falta saber. Pura. */
export function validarAlta(a: AltaDeLogotipoNT): Validacion {
  const errores: ErrorDeAlta[] = [];
  const pendientes: { campo: string; motivo: string }[] = [];
  const p = a.parametros;

  for (const r of CONTRATO_DEL_ALTA) {
    if (r.direccion === "salida") {
      if (p[r.campo] !== null) {
        errores.push({
          tipo: "tipo-sql",
          campo: r.campo,
          que: `${r.campo} es de salida: la clave la genera el servidor, no se manda.`,
        });
      }
      continue;
    }
    const c = p[r.campo] as Campo<unknown>;
    if (esPendiente(c)) {
      pendientes.push({ campo: r.campo, motivo: c.motivo });
      continue;
    }
    revisarTipo(r, c.valor, errores);
  }

  const tipo = p.tipo;
  if (!esPendiente(tipo) && tipo.valor !== "N" && tipo.valor !== "R") {
    errores.push({ tipo: "tipo-sql", campo: "tipo", que: "tipo solo admite N o R." });
  }

  const cte = p.cve_cte;
  if (!esPendiente(cte) && cte.valor.trim() !== "" && a.contexto.clienteEsMostrador) {
    errores.push({
      tipo: "cliente-mostrador",
      campo: "cve_cte",
      que: "El cliente no puede ser mostrador: el logotipo necesita un cliente con clave propia.",
    });
  }

  const contorno = p.xmlContorno;
  if (!esPendiente(contorno) && !/<Partida\b/.test(contorno.valor)) {
    errores.push({
      tipo: "falta",
      campo: "xmlContorno",
      que: "El contorno no trae puntos: el logotipo entraría sin figura.",
    });
  }

  // Parte 2: mínimo uno salvo vinil (8) e impreso (3).
  const sinHilosPermitido = a.contexto.tipoLogotipo === 8 || a.contexto.tipoLogotipo === 3;
  if (a.hilos.cuantos === 0 && !sinHilosPermitido) {
    errores.push({ tipo: "hilos", campo: "hilos", que: "Falta al menos un color de hilo." });
  }
  if (esPendiente(a.hilos.xml)) pendientes.push({ campo: "hilos", motivo: a.hilos.xml.motivo });

  // Parte 3.
  if (esPendiente(a.imagen)) {
    errores.push({ tipo: "falta", campo: "imagen", que: a.imagen.motivo });
  } else {
    revisarImagen(a.imagen.valor, errores);
  }

  // Las reglas del ERP que bloquean, sin repetir lo que ya se dijo arriba.
  const yaDicho = new Set(errores.map((e) => e.campo));
  for (const f of a.contexto.reglasDelErp) {
    if (!f.bloquea) continue;
    if (f.id === "sin-nombre" && yaDicho.has("descripcion")) continue;
    if (f.id === "sin-medida" && (yaDicho.has("ancho") || yaDicho.has("alto"))) continue;
    errores.push({ tipo: "regla-erp", campo: "regla", id: f.id, que: f.que });
  }

  return { errores, pendientes, lista: errores.length === 0 && pendientes.length === 0 };
}
