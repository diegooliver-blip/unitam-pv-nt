/* COLA ÚNICA DE AVISOS (v44 P7, 2026-11-30).
 *
 * Hoy cada aviso del estudio y del cierre vive en su módulo y la pantalla los
 * pinta por separado: digitalización (v40, digitalizacion.ts), recodificación
 * con cobro (recodificacion-por-cambio.ts), medida máxima
 * (limite-de-medida.ts), existencia (existencia.ts) y, desde v44, los de la
 * prenda (motor.ts). Esta cola los junta en UNA lista, sin repetir y en un
 * orden fijo: impide > costo > importante > informativo.
 *
 * Los adaptadores NO reescriben la lógica de nadie: reciben lo que ya calcula
 * cada módulo y reutilizan su propio texto (`motivoDigitalizacion`,
 * `motivoExistencia`, `BloqueoDeMedida.motivo`, `avisoDeNuevaRecodificacion`). */
import {
  motivoDigitalizacion,
  type Digitalizacion,
  type FaltaDigitalizacion,
} from "@/lib/digitalizacion";
import { motivoExistencia, type FaltaExistencia } from "@/lib/existencia";
import type { BloqueoDeMedida } from "@/lib/limite-de-medida";
import type { AvisoDePrenda } from "./motor";

export type SeveridadEnCola = "impide" | "costo" | "importante" | "informativo";
export type FuenteDelAviso =
  "prenda" | "digitalizacion" | "recodificacion" | "medida" | "existencia";

export type AvisoEnCola = {
  /** Estable: lo que se confirma y lo que viaja a observaciones. */
  id: string;
  /** Llave de deduplicación: dos avisos con la misma llave son uno. */
  llave: string;
  fuente: FuenteDelAviso;
  severidad: SeveridadEnCola;
  mensaje: string;
  /** Para el cliente y el PDF; `null` = sólo la colaboradora lo ve. */
  lineaCliente: string | null;
  /** Detiene continuar. */
  bloquea: boolean;
  /** Pide «ya se lo dije al cliente» antes de continuar. */
  requiereConfirmacion: boolean;
  /** Dónde: «PLCSTPCJ6316C 08032U», si aplica. */
  donde?: string;
  /** El objeto original, para la pantalla que quiera más detalle. */
  origen?: unknown;
};

export const RANGO: Record<SeveridadEnCola, number> = {
  impide: 0,
  costo: 1,
  importante: 2,
  informativo: 3,
};

/** Junta, deduplica y ordena. Con la misma llave gana la más severa; a igual
 *  severidad, la primera que llegó. El orden dentro de una severidad es el de
 *  llegada (estable). Un duplicado que pide confirmación o bloquea contagia esa
 *  marca al que se queda: deduplicar nunca afloja. */
export function armarCola(...listas: readonly (readonly AvisoEnCola[])[]): AvisoEnCola[] {
  const porLlave = new Map<string, { a: AvisoEnCola; orden: number }>();
  let orden = 0;
  for (const lista of listas)
    for (const a of lista) {
      const previo = porLlave.get(a.llave);
      if (!previo) {
        porLlave.set(a.llave, { a, orden: orden++ });
        continue;
      }
      const gana = RANGO[a.severidad] < RANGO[previo.a.severidad] ? a : previo.a;
      porLlave.set(a.llave, {
        a: {
          ...gana,
          bloquea: previo.a.bloquea || a.bloquea,
          requiereConfirmacion: previo.a.requiereConfirmacion || a.requiereConfirmacion,
        },
        orden: previo.orden,
      });
    }
  return [...porLlave.values()]
    .sort((x, y) => RANGO[x.a.severidad] - RANGO[y.a.severidad] || x.orden - y.orden)
    .map((x) => x.a);
}

/** ¿Se puede continuar? No, si algo bloquea o falta confirmar algo. */
export function estadoDeLaCola(
  cola: readonly AvisoEnCola[],
  confirmados: ReadonlySet<string> | readonly string[],
): { puedeContinuar: boolean; bloquean: AvisoEnCola[]; porConfirmar: AvisoEnCola[] } {
  const ok = new Set(confirmados);
  const bloquean = cola.filter((a) => a.bloquea);
  const porConfirmar = cola.filter((a) => !a.bloquea && a.requiereConfirmacion && !ok.has(a.id));
  return {
    puedeContinuar: bloquean.length === 0 && porConfirmar.length === 0,
    bloquean,
    porConfirmar,
  };
}

/* ── ADAPTADORES ────────────────────────────────────────────────────────── */

/** Motor de la prenda (motor.ts). `modelo` da el «dónde» de la observación. */
export function deAvisosDePrenda(avisos: readonly AvisoDePrenda[], modelo?: string): AvisoEnCola[] {
  return avisos.map((a) => ({
    id: a.id,
    /* Mismo detalle en la misma posición = un aviso, aunque lo pidan varias
     * tallas de la partida. */
    llave: `prenda:${a.id}`,
    fuente: "prenda",
    severidad: a.severidad,
    mensaje: a.mensaje,
    lineaCliente: a.lineaCliente,
    bloquea: a.bloquea,
    requiereConfirmacion: a.requiereConfirmacion,
    donde: modelo ? `${modelo} ${a.posicion.clave}` : a.posicion.clave,
    origen: a,
  }));
}

/** v40 · las digitalizaciones que el pedido genera (`cargosDeDigitalizacion`).
 *  «cobro» suma al total → costo; «por confirmar/cotizar» no suma → informativo. */
export function deDigitalizaciones(ds: readonly Digitalizacion[]): AvisoEnCola[] {
  return ds.map((d) => ({
    id: `digitalizacion:${d.id}`,
    llave: `digitalizacion:${d.id}`,
    fuente: "digitalizacion",
    severidad: d.estado === "cobro" ? "costo" : "informativo",
    mensaje: d.motivo,
    lineaCliente: null,
    bloquea: false,
    requiereConfirmacion: false,
    origen: d,
  }));
}

/** R24 · digitalización que falta en el pedido: no se puede cerrar así. */
export function deFaltaDigitalizacion(faltan: readonly FaltaDigitalizacion[]): AvisoEnCola[] {
  if (faltan.length === 0) return [];
  return [
    {
      id: "digitalizacion:falta",
      llave: "digitalizacion:falta",
      fuente: "digitalizacion",
      severidad: "impide",
      mensaje: motivoDigitalizacion([...faltan]),
      lineaCliente: null,
      bloquea: true,
      requiereConfirmacion: false,
      origen: faltan,
    },
  ];
}

/** Recodificación por cambio (gratis desde 2026-11-24, sólo informa): el texto de
 *  `avisoDeNuevaRecodificacion(r)` (null = no hay aviso). */
export function deRecodificacion(texto: string | null | undefined, cveLogo: string): AvisoEnCola[] {
  if (!texto) return [];
  return [
    {
      id: `recodificacion:${cveLogo}`,
      llave: `recodificacion:${cveLogo}`,
      fuente: "recodificacion",
      severidad: "costo",
      mensaje: texto,
      lineaCliente: null,
      bloquea: false,
      requiereConfirmacion: false,
    },
  ];
}

/** Medida máxima (`bloqueoPorMedida`). `llave` = la posición (y la talla, si
 *  el máximo es por talla). Sin máximo del ERP: informativo, no detiene. */
export function deBloqueoDeMedida(b: BloqueoDeMedida, llave: string): AvisoEnCola[] {
  if (!b.motivo) return [];
  return [
    {
      id: `medida:${llave}`,
      llave: `medida:${llave}`,
      fuente: "medida",
      severidad: b.bloquea ? "impide" : "informativo",
      mensaje: b.motivo,
      lineaCliente: null,
      bloquea: b.bloquea,
      requiereConfirmacion: false,
      donde: llave,
      origen: b,
    },
  ];
}

/** R1 · existencia (`faltaExistencia`): no alcanza el inventario. */
export function deFaltaExistencia(faltan: readonly FaltaExistencia[]): AvisoEnCola[] {
  if (faltan.length === 0) return [];
  return [
    {
      id: "existencia:falta",
      llave: "existencia:falta",
      fuente: "existencia",
      severidad: "impide",
      mensaje: motivoExistencia([...faltan]),
      lineaCliente: null,
      bloquea: true,
      requiereConfirmacion: false,
      origen: faltan,
    },
  ];
}

/** Renglones sin existencia verificable (`sinVerificar`): se declaran. */
export function deSinVerificar(renglones: number): AvisoEnCola[] {
  if (renglones <= 0) return [];
  return [
    {
      id: "existencia:sin-verificar",
      llave: "existencia:sin-verificar",
      fuente: "existencia",
      severidad: "informativo",
      mensaje: `${renglones} talla(s) sin existencia verificada todavía.`,
      lineaCliente: null,
      bloquea: false,
      requiereConfirmacion: false,
    },
  ];
}
