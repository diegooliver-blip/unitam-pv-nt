import {
  cabeEnElAro,
  derivarTamano,
  HILOS_SUGERIDOS_MAX,
  xmlDeContorno,
  type Hilo,
  type Punto,
  type Segmento,
  type TipoLogotipo,
} from "@/lib/logo-compilador";
import { esVariante3D, revisarMedida, type OpcionMediano } from "@/lib/limites-logo";
import { AROS_CONOCIDOS, holguraDeAro } from "@/lib/medidas-aro";

/* El alta del logotipo · lo que se le manda al ERP.
 *
 * QUÉ ES. El final del compilador: con la imagen ya ajustada, el contorno
 * trazado y la medida calculada, esto arma el encargo completo que el ERP
 * espera para dar de alta un logotipo nuevo — y, antes, revisa que no lleve
 * nada que allá lo vaya a rebotar.
 *
 * EL CONTRATO. `Spu_SolLogInsertaNvoLog`, veinticinco parámetros, con
 * `cve_logotipo` de SALIDA: la clave la pone el servidor, nunca nosotros. Del
 * lado del ERP ese código se genera en T-SQL y además da nombre al archivo de
 * imagen en disco (`<sucursal>\<clave>.jpg`), así que inventarlo de este lado
 * rompería la trazabilidad del expediente completo.
 *
 * Y UNA REGLA QUE NO SE VE: el alta NO se confirma al insertar. El ERP hace el
 * commit dentro de la subida de la imagen, así que si el archivo no llega, el
 * logotipo recién creado se deshace. Para nosotros eso significa que alta y
 * subida son UNA operación, no dos pasos que se puedan separar.
 */

/* ── 1. Lo que impide dar de alta el logotipo ────────────────────────────── */

export type FaltaAlta = { id: string; que: string; bloquea: boolean };

export type Revision = {
  tipo: TipoLogotipo;
  aro: number;
  anchoCm: number | null;
  altoCm: number | null;
  vertices: readonly Punto[];
  hilos: readonly Hilo[];
  /** Cuántas piezas lleva el pedido de este logotipo. Solo importa en 3D. */
  piezas?: number;
  /** La clave de la variante, si ya se resolvió. */
  claveTamano?: string;
  /** Para el tamaño Mediano, el ERP cambia el tope según para qué es. */
  opcionMediano?: OpcionMediano;
  descripcion: string;
};

export const NOMBRE_TAMANO_ERP: Record<number, string> = {
  4: "Chico",
  3: "Mediano",
  2: "Grande",
  1: "Extra Grande",
};

/** Todo lo que el ERP revisaría antes de aceptar este logotipo.
 *
 * Se revisa AQUÍ, antes de mandarlo, porque allá el rechazo llega cuando la
 * vendedora ya despidió al cliente. */
export function faltaParaSolicitar(r: Revision): FaltaAlta[] {
  const out: FaltaAlta[] = [];

  // El ERP exige descripción: es el único hilo para volver a encontrarlo
  // después (R14, y el nombre determina si otra compañera lo halla).
  if (r.descripcion.trim().length < 3)
    out.push({
      id: "sin-nombre",
      que: "Falta ponerle nombre al logotipo. Es como lo va a encontrar la que atienda la próxima vez.",
      bloquea: true,
    });

  if (r.anchoCm == null || r.altoCm == null) {
    out.push({
      id: "sin-medida",
      que: "No se pudo medir el logotipo, así que no se puede dar de alta.",
      bloquea: true,
    });
    return out;
  }

  // El aro tiene que ser uno de los cinco; si no, allá se divide entre cero.
  if (!holguraDeAro(r.aro))
    out.push({
      id: "aro-desconocido",
      que: `El aro ${r.aro} no existe en el sistema. Elige uno de: ${AROS_CONOCIDOS.join(", ")}.`,
      bloquea: true,
    });

  /* El ERP valida CADA vértice contra el círculo del aro y un solo punto fuera
   * bloquea el guardado. Aquí se revisa la caja completa, que es lo mismo y se
   * explica mejor. */
  if (holguraDeAro(r.aro) && !cabeEnElAro(r.vertices, r.aro))
    out.push({
      id: "no-cabe-en-el-aro",
      que: `El logotipo no cabe en el aro de ${r.aro} cm. Hay que montarlo en uno más grande o achicarlo.`,
      bloquea: true,
    });

  const idTamano = derivarTamano(r.anchoCm, r.altoCm, r.tipo);
  if (!idTamano)
    out.push({
      id: "sin-tamano",
      que: `${r.anchoCm} × ${r.altoCm} cm no cae en ningún tamaño del catálogo para esta técnica.`,
      bloquea: true,
    });

  // Los topes de medida por tamaño (Chico 13×13, Mediano razón social 23×4…).
  if (idTamano) {
    for (const f of revisarMedida(
      NOMBRE_TAMANO_ERP[idTamano] ?? "",
      r.anchoCm,
      r.altoCm,
      r.opcionMediano ?? "logo-pecho-espalda",
    )) {
      out.push({ id: `medida-${f.campo}`, que: f.que, bloquea: true });
    }
  }

  // Doce hilos es tope, no recomendación (`MAX_HILOS` del ERP).
  if (r.hilos.length > HILOS_SUGERIDOS_MAX)
    out.push({
      id: "muchos-hilos",
      que: `Un logotipo admite hasta ${HILOS_SUGERIDOS_MAX} colores de hilo. Van ${r.hilos.length}.`,
      bloquea: true,
    });

  // Ningún color repetido: el ERP lo rechaza por nombre y por clave.
  const claves = r.hilos.map((h) => h.clave.trim().toUpperCase());
  if (new Set(claves).size !== claves.length)
    out.push({ id: "hilo-repetido", que: "Hay un color de hilo repetido.", bloquea: true });

  /* El 3D pide mínimo 10 piezas del mismo logotipo en todo el pedido: el
   * bastidor se monta a mano y por tres gorras cuesta lo mismo que por treinta.
   * Avisa y no bloquea el ALTA: el logotipo puede existir antes de saber en
   * cuántas piezas va. Bloquea al levantar el pedido, que es donde el ERP lo
   * revisa (`EditorPedido.cs:3239`). */
  if (r.claveTamano && esVariante3D(r.claveTamano) && (r.piezas ?? 0) > 0 && (r.piezas ?? 0) < 10)
    out.push({
      id: "3d-sin-volumen",
      que: `El bordado 3D pide mínimo 10 piezas del mismo logotipo; van ${r.piezas}.`,
      bloquea: false,
    });

  return out;
}

export const altaBloqueada = (f: readonly FaltaAlta[]): boolean => f.some((x) => x.bloquea);

/* ── 2. El aro se elige solo ─────────────────────────────────────────────── */

/** El aro más chico donde cabe el logotipo.
 *
 * El ERP hace exactamente esto: `this.aro = listArosPosc.Min()`. Y es la misma
 * idea que la regla de oficio del área más pequeña — trabajar contra lo más
 * restrictivo para que el resultado sirva después en lo demás.
 *
 * Se trabaja en centímetros porque es lo que no depende del lienzo. */
export function aroQueLeQueda(anchoCm: number, altoCm: number): number | null {
  const diagonal = Math.hypot(anchoCm, altoCm);
  return [...AROS_CONOCIDOS].sort((a, b) => a - b).find((a) => a >= diagonal) ?? null;
}

/* ── 3. El payload ───────────────────────────────────────────────────────── */

/** Una posición, con los campos que el procedimiento LEE de verdad.
 *
 * Esto se corrigió el 2026-09-15 contra el T-SQL. La versión anterior mandaba
 * `<Posiciones><Posicion Clave Grupo/></Posiciones>`, y el procedimiento busca
 * `Partidas/Partida` con otros nombres de atributo
 * (`spu_GuardaPosicionesSolicitudLogotipo_Ins.sql:70-104`). Eso no daba error:
 * daba CERO renglones de posición, en silencio. El logotipo habría quedado dado
 * de alta sin ninguna posición — y la posición es lo que decide si cabe en la
 * talla chica y si el bordado es 3D.
 *
 * Los campos salen del catálogo de posiciones (`MedidasPosicItem`), que todavía
 * no tenemos: por eso no hay valores por omisión aquí. Un número inventado en
 * `IdPosicionPrenda` manda a bordar en el lugar equivocado. */
export type Posicion = {
  idPosicionPrenda: number;
  /** `varchar(2)` del otro lado. */
  clavePosic: string;
  lin: string;
  subLin: string;
  idClase: string;
  anchoCm: number;
  altoCm: number;
  diametroCm: number;
  idFormaLogo: number;
  idTipoPrenda: number;
  tallaIni: string;
  tallaFin: string;
  /** Dónde se marcó sobre la foto de la prenda. */
  locX: number;
  locY: number;
  fondo: number;
  anchoRect: number;
  aro: number;
};

/** Los dieciséis extremos de línea que el ERP manda SIEMPRE en cero
 * (`LogosRepository.XMLPartidas`). Se reproducen igual: el procedimiento los
 * lee y los inserta, y omitirlos dejaría columnas en NULL. */
const LINEAS_EN_CERO = [
  "LeftLineaIniX",
  "LeftLineaIniY",
  "LeftLineaFinX",
  "LeftLineaFinY",
  "RigthLineaIniX",
  "RigthLineaIniY",
  "RigthLineaFinX",
  "RigthLineaFinY",
  "TopLineaIniX",
  "TopLineaIniY",
  "TopLineaFinX",
  "TopLineaFinY",
  "BottomLineaIniX",
  "BottomLineaIniY",
  "BottomLineaFinX",
  "BottomLineaFinY",
] as const;

/** Las posiciones, como las espera el procedimiento: `Partidas/Partida`, con
 * los nombres de atributo exactos y en el mismo orden que los escribe el ERP.
 * El orden no cambia lo que lee SQL, pero deja el diff comparable. */
export function xmlDePosiciones(posiciones: readonly Posicion[]): string {
  const filas = posiciones
    .map((p) => {
      const attrs = [
        `IdPosicionPrenda="${Math.trunc(p.idPosicionPrenda)}"`,
        `ClavePosic="${escapar(p.clavePosic)}"`,
        `Lin="${escapar(p.lin)}"`,
        `SubLin="${escapar(p.subLin)}"`,
        `IdClase="${escapar(p.idClase)}"`,
        `Ancho="${p.anchoCm.toFixed(2)}"`,
        `Alto="${p.altoCm.toFixed(2)}"`,
        `Diametro="${p.diametroCm.toFixed(2)}"`,
        `IdFormaLogo="${Math.trunc(p.idFormaLogo)}"`,
        `IdTipoPrenda="${Math.trunc(p.idTipoPrenda)}"`,
        `TallaIni="${escapar(p.tallaIni)}"`,
        `TallaFin="${escapar(p.tallaFin)}"`,
        `LocX="${Math.trunc(p.locX)}"`,
        `LocY="${Math.trunc(p.locY)}"`,
        `Fondo="${Math.trunc(p.fondo)}"`,
        `AnchoRect="${Math.trunc(p.anchoRect)}"`,
        ...LINEAS_EN_CERO.map((n) => `${n}="0"`),
        `Aro="${p.aro.toFixed(2)}"`,
      ];
      return `<Partida ${attrs.join(" ")}/>`;
    })
    .join("");
  return `<Partidas>${filas}</Partidas>`;
}

const escapar = (v: string): string =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* ── El encargo, con los tipos REALES del procedimiento ──────────────────
 *
 * Leído del T-SQL (`BD/Stored Procedures/Spu_SolLogInsertaNvoLog.sql`), no
 * deducido de la firma en C#. Tres cosas que no se ven desde afuera y que
 * cambian lo que hay que mandar:
 *
 *  1. `tipologo` y `tamano` viajan como TEXTO, no como número. El ejemplo del
 *     propio procedimiento manda `'Gorra'` y la descripción del tamaño. Y hay
 *     un `in ('Bordado', 'Bordado con Aplicación', 'Gorra', 'Bordado dry
 *     action')` que solo funciona con los nombres exactos del catálogo.
 *  2. `ancho` y `alto` son `varchar(15)`: el ejemplo los manda como `'2.00'`,
 *     con dos decimales.
 *  3. El servidor ya hace `UPPER(@descripcion)`: no hay que mandarla en
 *     mayúsculas, pero sí cabe en `varchar(60)`.
 *
 * Y lo más importante: **la clave la arma el servidor** como
 * `serie + consecutivo`, tomando el consecutivo de `pvcatsucfolio` de esa
 * sucursal con `tipo_docto='L'` y subiéndolo en uno. Es el mismo mecanismo que
 * el folio del pedido. Por eso nunca se genera de este lado. */

/** Los largos del procedimiento. Pasarse no da error legible: trunca o truena
 *  del otro lado, y el logotipo queda mal escrito para siempre. */
export const LARGOS = {
  descripcion: 60,
  cve_cte: 15,
  cve_sucursal: 15,
  /** El TEXTO de la técnica, no su id. */
  tipologo: 50,
  /** El TEXTO del tamaño, no su id. Es el más ancho de todos. */
  tamano: 80,
  ancho: 15,
  alto: 15,
  agente: 15,
  cve_tipotela: 16,
  art: 17,
  num_hilos: 2,
  qgenera: 15,
  Observacion: 8000,
  cvetamano: 15,
  tipo: 1,
  correo: 100,
  duplica: 15,
  colorRibete: 8,
} as const;

/** El estatus con el que nace el logotipo: N nuevo, R recodificación. */
export type TipoAlta = "N" | "R";

export type SolicitudLogotipo = {
  descripcion: string;
  cve_cte: string;
  cve_sucursal: string;
  /** El NOMBRE de la técnica: "Bordado", "Gorra", "Impreso"… */
  tipologo: string;
  /** La DESCRIPCIÓN del tamaño: "Chico", "Mediano"… */
  tamano: string;
  agente: string;
  /** Con dos decimales, como texto. */
  ancho: string;
  alto: string;
  cve_tipotela: string;
  art: string;
  num_hilos: string;
  qgenera: string;
  Observacion: string;
  cvetamano: string;
  /** 1 cuando se va a subir imagen: el servidor le pone fecha al archivo y
   *  esa fecha es parte del modelo de datos. */
  tieneImagen: number;
  tipo: TipoAlta;
  celular: number;
  correo: string;
  opcionTamano: number;
  /** La clave del logotipo del que se duplica. Vacío si es nuevo. */
  duplica: string;
  colorRibete: string;
  idTipoVinil: number;
  xmlPosiciones: string;
  xmlContorno: string;
};

export type DatosDelAlta = {
  descripcion: string;
  cliente: string;
  sucursal: string;
  agente: string;
  /** El nombre de la técnica, tal como está en el catálogo. */
  tecnica: string;
  tipo: TipoLogotipo;
  anchoCm: number;
  altoCm: number;
  aro: number;
  segmentos: readonly Segmento[];
  hilos: readonly Hilo[];
  posiciones: readonly Posicion[];
  observacion?: string;
  /** El canal por el que se le va a pedir la autorización al cliente (R21).
   *  El procedimiento los guarda en `pvlogoautorizacion`, así que este es el
   *  dato del que depende todo el ciclo de autorización. */
  celular?: string;
  correo?: string;
  claveTamano?: string;
  opcionTamano?: number;
  telaMuestra?: string;
  articulo?: string;
  colorRibete?: string;
  tipoVinil?: number;
  alta?: TipoAlta;
  duplicaDe?: string;
};

const cortar = (v: string, largo: number): string => v.trim().slice(0, largo);
const dosDecimales = (n: number): string => n.toFixed(2);

const NOMBRE_TAMANO: Record<number, string> = NOMBRE_TAMANO_ERP;

/** Arma la solicitud completa.
 *
 * Todo lo que no se sabe va en vacío, NUNCA en un valor plausible: un dato
 * inventado aquí se convierte en un logotipo mal dado de alta que nadie
 * relaciona con esta pantalla. */
export function armarSolicitud(d: DatosDelAlta): SolicitudLogotipo {
  const idTamano = derivarTamano(d.anchoCm, d.altoCm, d.tipo);
  return {
    descripcion: cortar(d.descripcion, LARGOS.descripcion),
    cve_cte: cortar(d.cliente, LARGOS.cve_cte),
    cve_sucursal: cortar(d.sucursal, LARGOS.cve_sucursal),
    tipologo: d.tecnica.trim(),
    tamano: idTamano ? (NOMBRE_TAMANO[idTamano] ?? "") : "",
    agente: cortar(d.agente, LARGOS.agente),
    ancho: dosDecimales(d.anchoCm),
    alto: dosDecimales(d.altoCm),
    cve_tipotela: cortar(d.telaMuestra ?? "", LARGOS.cve_tipotela),
    art: cortar(d.articulo ?? "", LARGOS.art),
    num_hilos: String(Math.min(99, d.hilos.length)),
    qgenera: cortar(d.agente, LARGOS.qgenera),
    Observacion: cortar(d.observacion ?? "", LARGOS.Observacion),
    cvetamano: cortar(d.claveTamano ?? "", LARGOS.cvetamano),
    tieneImagen: 1,
    tipo: d.alta ?? "N",
    // numeric(18,0): solo dígitos, y 0 cuando no hay.
    celular: Number((d.celular ?? "").replace(/\D/g, "")) || 0,
    correo: cortar(d.correo ?? "", LARGOS.correo),
    opcionTamano: d.opcionTamano ?? 0,
    duplica: cortar(d.duplicaDe ?? "", LARGOS.duplica),
    colorRibete: cortar(d.colorRibete ?? "", LARGOS.colorRibete),
    idTipoVinil: d.tipoVinil ?? 0,
    xmlPosiciones: xmlDePosiciones(d.posiciones),
    xmlContorno: xmlDeContorno(d.segmentos, "", d.aro, cortar(d.agente, LARGOS.qgenera)),
  };
}

/* LO QUE EL PROCEDIMIENTO HACE CON ESTO, y que conviene tener presente:
 *  · arma la clave como `serie + consecutivo` de `pvcatsucfolio` (`tipo_docto='L'`)
 *    y sube el consecutivo de esa sucursal;
 *  · resuelve solo el código de digitalización, buscando en
 *    `pvcatborimp_codigo` por tipologo + tamano. Ese es el puente que faltaba
 *    entre la técnica y lo que se cobra;
 *  · guarda celular y correo en `pvlogoautorizacion`: de ahí arranca todo el
 *    ciclo de autorización del logotipo (R21);
 *  · escribe las observaciones con su sello de fecha;
 *  · y llama a las posiciones y al contorno DENTRO de la misma operación. */

/** Lo que el servidor devuelve. La clave es suya, no nuestra. */
export type RespuestaAlta = { cve_logotipo: string };

/* PENDIENTE DE CONFIRMAR, y hay que tenerlo presente al conectar:
 *  · el formato de `cve_logotipo` (varchar(15); el ejemplo real es de cinco
 *    dígitos, "25377", pero no consta si lleva prefijo de sucursal);
 *  · qué valida el servicio HTTP que recibe la imagen (tope de bytes, MIME);
 *  · el puente entre `Id_TipoLogo` del alta y el `EsDupli` con el que se cobra
 *    la digitalización: son catálogos distintos y el puente no está en el
 *    código del ERP.
 * Ver conocimiento/logotipo/00-REPORTE.md, sección B. */
export const PENDIENTES_DEL_ALTA = [
  "formato de cve_logotipo",
  "validaciones del servicio de imagen",
  "puente Id_TipoLogo ↔ EsDupli",
] as const;
