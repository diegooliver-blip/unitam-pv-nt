/* ═══════════════════════════════════════════════════════════════════════════
 * TRABAJOS DE LOGO · hasta 3 imágenes, cada una con su propio proceso
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Pedido de Diego (2026-10-07): desde la selección de la foto se pueden subir
 * hasta 3 imágenes, y el sistema hace EXACTAMENTE lo mismo con cada una
 * (escáner en vivo, recorte, fondo, resultado con «Así lo dejamos» / «Así se
 * va a bordar», hilos, alta al NT).
 *
 * Todo lo que antes eran ~30 `useState` sueltos de UN logo vive aquí, en un
 * `TrabajoDeLogo` por imagen. El reductor es puro (sin React) para poder
 * probarlo en `evals/datos/reglas-trabajos-de-logo.ts`.
 *
 * LA COLA ES DE UNO EN UNO. El detector ONNX y el trazador son únicos en la
 * página: correr tres a la vez no gana tiempo, sólo pelea por el mismo hilo.
 * `siguienteEnFila` decide cuál arranca; la pantalla enseña las tres a la vez.
 */
import type { AjusteDeLogotipo } from "@/lib/ajuste-logo";
import type { EncuadreConfirmado } from "@/lib/corte-en-el-aro";
import type { MapaDeHilos } from "@/lib/hilos-mapa";
import { avisoDelRecuadro, type AvisoDelRecuadro, type Caja } from "@/lib/recorte-manual";
import type { Resultado } from "@/lib/logo-imagen";
import type { VistaHD } from "@/lib/logo-hd";
import type { LogotipoPreparado } from "@/lib/vector/preparar-logotipo";
import type { ProcedenciaReconstruida } from "@/lib/vector/reconstruir-logotipo";
import type { EtapaAutomatica } from "@/components/erp/bordado/portal/automatico/tipos";
import type { ImagenParaElNT } from "@/components/erp/bordado/portal/automatico/ResultadoDelLogotipo";

/** Tope de imágenes por logotipo (pedido de Diego, 2026-10-07). */
export const MAX_IMAGENES = 3;

/** El aviso cuando llegan más de las que caben. */
export const AVISO_DE_TOPE = `Sólo se toman ${MAX_IMAGENES} imágenes.`;

export type PropuestaReconstruida = {
  reconstruida: string;
  preparado: LogotipoPreparado;
  etapas: EtapaAutomatica[];
  procedencia: ProcedenciaReconstruida;
};

export type TrabajoDeLogo = {
  /** Único en la pantalla. Del celular es el `id` del relevo. */
  id: string;
  /** Lote del celular (una selección de varias), si lo trae. */
  lote: string | null;
  nombre: string;
  origen: "celular" | "archivo";
  /** LA ENTRADA DEL PIPELINE: SIEMPRE la imagen completa, marque lo que marque
   *  quien atiende (bitácora I12/I13: el recorte como entrada mide peor; ver
   *  `recorte-manual.ts`). Sólo una «otra foto» la cambia. */
  original: string;
  /** La imagen tal como llegó (PNG de trabajo, ya normalizado). */
  completa: string;
  /** ¿Ya se marcó el logotipo? Sin marcar, el trabajo no entra a la cola. */
  marcado: boolean;
  /** La caja elegida, en px de `completa`: evidencia y «Volver a marcar». */
  cajaDelUsuario: Caja | null;
  /** Ancho × alto de `completa`, para comparar la caja con la del pipeline. */
  tamDeLaCompleta: { ancho: number; alto: number } | null;
  /** Avisos de la entrada (`normalizarImagen`). */
  avisos: string[];
  /** Sube cada vez que el mismo arte se vuelve a correr. */
  vuelta: number;
  /* ── lo que escribe el pipeline ── */
  etapas: EtapaAutomatica[];
  /** ¿Ya arrancó? Los que no, están «En fila». */
  iniciado: boolean;
  terminado: boolean;
  fallo: string | null;
  preparado: LogotipoPreparado | null;
  resultado: Resultado | null;
  mapaAuto: MapaDeHilos | null;
  reconstruyendo: boolean;
  propuesta: PropuestaReconstruida | null;
  procedencia: ProcedenciaReconstruida | null;
  notaReconstruccion: string | null;
  /** Alguien usó el compilador manual: el ajuste automático tardío no lo pisa. */
  usadoAMano: boolean;
  /* ── lo que decide quien atiende, por logo ── */
  verResultado: boolean;
  imagenAlNt: ImagenParaElNT;
  mapa: MapaDeHilos | null;
  ajuste: AjusteDeLogotipo | null;
  corte: EncuadreConfirmado | null;
  /** LA HD DE ESTE LOGO (`logo-hd.ts`): corre después de su pipeline, en cola
   *  de una a la vez (`siguienteHD`). null = todavía no arranca. */
  hd: VistaHD | null;
  /** «Usarla así, como la subí» (Diego, 2026-11-06): pendiente de aplicar al
   *  terminar el pipeline (de él salen la medida y el contorno). */
  talCual: boolean;
};

export type EstadoDeTrabajos = {
  trabajos: TrabajoDeLogo[];
  activo: string | null;
};

export type EntradaDeTrabajo = Pick<TrabajoDeLogo, "id" | "nombre" | "origen" | "original"> &
  Partial<Pick<TrabajoDeLogo, "lote" | "avisos" | "marcado" | "talCual">>;

export type AccionDeTrabajos =
  | { tipo: "agregar"; entradas: EntradaDeTrabajo[]; etapas: () => EtapaAutomatica[] }
  | { tipo: "actualizar"; id: string; cambios: Partial<TrabajoDeLogo> }
  | {
      tipo: "actualizar-con";
      id: string;
      f: (t: TrabajoDeLogo) => Partial<TrabajoDeLogo>;
    }
  | { tipo: "reiniciar"; id: string; original?: string; etapas: () => EtapaAutomatica[] }
  | { tipo: "marcar"; id: string; caja: Caja; tam: { ancho: number; alto: number } }
  | { tipo: "volver-a-marcar"; id: string; etapas: () => EtapaAutomatica[] }
  | { tipo: "quitar"; id: string }
  | { tipo: "activo"; id: string }
  | { tipo: "vaciar" };

export const SIN_TRABAJOS: EstadoDeTrabajos = { trabajos: [], activo: null };

/** Lo que el pipeline y quien atiende dejan en blanco al (re)empezar. */
function enBlanco(etapas: EtapaAutomatica[]) {
  return {
    etapas,
    iniciado: false,
    terminado: false,
    fallo: null,
    preparado: null,
    resultado: null,
    mapaAuto: null,
    reconstruyendo: false,
    propuesta: null,
    procedencia: null,
    notaReconstruccion: null,
    usadoAMano: false,
    verResultado: false,
    imagenAlNt: "dejamos" as ImagenParaElNT,
    mapa: null,
    ajuste: null,
    corte: null,
    hd: null,
  };
}

/** Un trabajo nuevo, «En fila». */
export function nuevoTrabajo(e: EntradaDeTrabajo, etapas: EtapaAutomatica[]): TrabajoDeLogo {
  return {
    id: e.id,
    lote: e.lote ?? null,
    nombre: e.nombre,
    origen: e.origen,
    original: e.original,
    completa: e.original,
    marcado: e.marcado ?? false,
    talCual: e.talCual ?? false,
    cajaDelUsuario: null,
    tamDeLaCompleta: null,
    avisos: e.avisos ?? [],
    vuelta: 0,
    ...enBlanco(etapas),
  };
}

/** Cuántas de `entradas` caben sin pasar del tope y sin repetir `id`. */
export function cuantasCaben(
  actuales: readonly { id: string }[],
  entradas: readonly { id: string }[],
  max = MAX_IMAGENES,
): { caben: number; sobran: number; repetidas: number } {
  const vistos = new Set(actuales.map((t) => t.id));
  let caben = 0;
  let sobran = 0;
  let repetidas = 0;
  for (const e of entradas) {
    if (vistos.has(e.id)) {
      repetidas += 1;
      continue;
    }
    vistos.add(e.id);
    if (actuales.length + caben < max) caben += 1;
    else sobran += 1;
  }
  return { caben, sobran, repetidas };
}

export function reducirTrabajos(s: EstadoDeTrabajos, a: AccionDeTrabajos): EstadoDeTrabajos {
  switch (a.tipo) {
    case "agregar": {
      const vistos = new Set(s.trabajos.map((t) => t.id));
      const nuevos: TrabajoDeLogo[] = [];
      for (const e of a.entradas) {
        if (vistos.has(e.id)) continue;
        if (s.trabajos.length + nuevos.length >= MAX_IMAGENES) break;
        vistos.add(e.id);
        nuevos.push(nuevoTrabajo(e, a.etapas()));
      }
      if (!nuevos.length) return s;
      return { trabajos: [...s.trabajos, ...nuevos], activo: s.activo ?? nuevos[0]?.id ?? null };
    }
    case "actualizar":
    case "actualizar-con": {
      let cambio = false;
      const trabajos = s.trabajos.map((t) => {
        if (t.id !== a.id) return t;
        cambio = true;
        return { ...t, ...(a.tipo === "actualizar" ? a.cambios : a.f(t)) };
      });
      return cambio ? { ...s, trabajos } : s;
    }
    case "reiniciar":
      return {
        ...s,
        trabajos: s.trabajos.map((t) =>
          t.id === a.id
            ? {
                ...t,
                original: a.original ?? t.original,
                ...(a.original
                  ? {
                      completa: a.original,
                      marcado: false,
                      cajaDelUsuario: null,
                      tamDeLaCompleta: null,
                    }
                  : {}),
                vuelta: t.vuelta + 1,
                ...enBlanco(a.etapas()),
              }
            : t,
        ),
      };
    case "marcar":
      return {
        ...s,
        trabajos: s.trabajos.map((t) =>
          t.id === a.id
            ? {
                ...t,
                original: t.completa,
                cajaDelUsuario: a.caja,
                tamDeLaCompleta: a.tam,
                marcado: true,
              }
            : t,
        ),
      };
    case "volver-a-marcar":
      return {
        ...s,
        trabajos: s.trabajos.map((t) =>
          t.id === a.id
            ? {
                ...t,
                original: t.completa,
                marcado: false,
                vuelta: t.vuelta + 1,
                ...enBlanco(a.etapas()),
              }
            : t,
        ),
      };
    case "quitar": {
      const i = s.trabajos.findIndex((t) => t.id === a.id);
      if (i < 0) return s;
      const trabajos = s.trabajos.filter((t) => t.id !== a.id);
      const activo =
        s.activo !== a.id ? s.activo : (trabajos[Math.min(i, trabajos.length - 1)]?.id ?? null);
      return { trabajos, activo };
    }
    case "activo":
      return s.trabajos.some((t) => t.id === a.id) ? { ...s, activo: a.id } : s;
    case "vaciar":
      return SIN_TRABAJOS;
  }
}

/** El trabajo que se tiene a la vista. */
export function trabajoActivo(s: EstadoDeTrabajos): TrabajoDeLogo | null {
  return s.trabajos.find((t) => t.id === s.activo) ?? s.trabajos[0] ?? null;
}

/** El primero que todavía pide «Marca tu logotipo» (`null` = ninguno). */
export function porMarcar(trabajos: readonly TrabajoDeLogo[]): string | null {
  return trabajos.find((t) => !t.marcado)?.id ?? null;
}

/** LA COLA DE UNO EN UNO: mientras alguno corre, nadie más arranca; si no,
 *  el primero que no ha empezado. `null` = nada que arrancar. */
export function siguienteEnFila(trabajos: readonly TrabajoDeLogo[]): string | null {
  if (trabajos.some((t) => t.iniciado && !t.terminado)) return null;
  return trabajos.find((t) => !t.iniciado && t.marcado)?.id ?? null;
}

/** Cómo va un trabajo, para su estación en la rejilla. */
export function estadoDeLaEstacion(t: TrabajoDeLogo): "en-fila" | "en-vivo" | "listo" | "fallo" {
  if (!t.iniciado) return "en-fila";
  if (!t.terminado || t.reconstruyendo) return "en-vivo";
  return t.fallo ? "fallo" : "listo";
}

/** EL SIGUIENTE EN LA COLA HD: el primero con su pipeline terminado y su arte
 *  limpio, cuya HD no ha arrancado. Una a la vez, como el pipeline. */
export function siguienteHD(trabajos: readonly TrabajoDeLogo[]): string | null {
  if (trabajos.some((t) => t.hd?.estado.fase === "corriendo")) return null;
  return (
    trabajos.find((t) => t.marcado && t.terminado && !t.fallo && t.resultado?.lista?.png && !t.hd)
      ?.id ?? null
  );
}

/** El aviso del recuadro para un trabajo terminado: su caja contra la que
 *  encontró el pipeline en «identificar». `null` mientras corre o si no hay. */
export function avisoDelTrabajo(t: TrabajoDeLogo): AvisoDelRecuadro | null {
  if (!t.terminado || t.fallo || !t.tamDeLaCompleta) return null;
  const caja = t.etapas.find((e) => e.caja)?.caja ?? null;
  return avisoDelRecuadro(t.cajaDelUsuario, caja, t.tamDeLaCompleta.ancho, t.tamDeLaCompleta.alto);
}
