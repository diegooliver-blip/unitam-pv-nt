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

const NOMBRE_TAMANO_ERP: Record<number, string> = {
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
      que: `El logotipo no cabe en el aro de ${r.aro}″. Hay que montarlo en uno más grande o achicarlo.`,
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

export type Posicion = {
  /** `IdLinea + IdSubLinea + Posc`, que es como el ERP la identifica. */
  clave: string;
  /** El grupo de prenda al que pertenece. */
  grupo: string;
};

/** Las posiciones, como las espera el procedimiento. */
export function xmlDePosiciones(posiciones: readonly Posicion[]): string {
  const filas = posiciones
    .map((p) => `<Posicion Clave="${escapar(p.clave)}" Grupo="${escapar(p.grupo)}"/>`)
    .join("");
  return `<Posiciones>${filas}</Posiciones>`;
}

const escapar = (v: string): string =>
  v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** El encargo del alta, con los nombres de parámetro del ERP.
 *
 * `cve_logotipo` NO va: es de salida. Lo pone el servidor. */
export type SolicitudLogotipo = {
  descripcion: string;
  cve_cte: string;
  cve_sucursal: string;
  tipologo: TipoLogotipo;
  tamano: number;
  agente: string;
  ancho: number;
  alto: number;
  cve_tipotela: string;
  art: string;
  num_hilos: number;
  qgenera: string;
  Observacion: string;
  cvetamano: string;
  /** 1 cuando se va a subir imagen. El ERP confirma la transacción con ella. */
  tieneImagen: number;
  tipo: string;
  celular: string;
  correo: string;
  opcionTamano: number;
  duplica: number;
  colorRibete: string;
  idTipoVinil: string;
  xmlPosiciones: string;
  xmlContorno: string;
};

export type DatosDelAlta = {
  descripcion: string;
  cliente: string;
  sucursal: string;
  agente: string;
  tipo: TipoLogotipo;
  anchoCm: number;
  altoCm: number;
  aro: number;
  segmentos: readonly Segmento[];
  hilos: readonly Hilo[];
  posiciones: readonly Posicion[];
  observacion?: string;
  /** El canal por el que se le va a pedir la autorización al cliente (R21). */
  celular?: string;
  correo?: string;
  claveTamano?: string;
  telaMuestra?: string;
  articulo?: string;
  colorRibete?: string;
  tipoVinil?: string;
};

/** Arma la solicitud completa.
 *
 * Todo lo que no se sabe va en vacío, NUNCA en un valor plausible: un dato
 * inventado aquí se convierte en un logotipo mal dado de alta que nadie
 * relaciona con esta pantalla. */
export function armarSolicitud(d: DatosDelAlta): SolicitudLogotipo {
  const idTamano = derivarTamano(d.anchoCm, d.altoCm, d.tipo);
  return {
    descripcion: d.descripcion.trim(),
    cve_cte: d.cliente.trim(),
    cve_sucursal: d.sucursal.trim(),
    tipologo: d.tipo,
    tamano: idTamano ?? 0,
    agente: d.agente.trim(),
    ancho: d.anchoCm,
    alto: d.altoCm,
    cve_tipotela: d.telaMuestra ?? "",
    art: d.articulo ?? "",
    num_hilos: d.hilos.length,
    qgenera: d.agente.trim(),
    Observacion: d.observacion ?? "",
    cvetamano: d.claveTamano ?? "",
    tieneImagen: 1,
    tipo: "",
    celular: (d.celular ?? "").replace(/\D/g, ""),
    correo: d.correo ?? "",
    opcionTamano: 0,
    duplica: 0,
    colorRibete: d.colorRibete ?? "",
    idTipoVinil: d.tipoVinil ?? "",
    xmlPosiciones: xmlDePosiciones(d.posiciones),
    xmlContorno: xmlDeContorno(d.segmentos, "", d.aro, d.agente.trim()),
  };
}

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
