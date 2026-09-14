import { ajustarLogotipo, type Encargo, type Resultado } from "@/lib/logo-imagen";
import { CONFIANZA_MINIMA } from "@/lib/logo-compilador";

/* El banco de pruebas del compilador · la métrica que manda.
 *
 * LA PREGUNTA QUE CONTESTA, y es la única que importa de esta feature:
 *
 *   de cada cien logotipos que llegan, ¿cuántos pasan de la subida a
 *   listo-para-el-sistema SIN que nadie los toque?
 *
 * Las once condiciones no salieron de la imaginación: son las formas en que un
 * logotipo llega de verdad al mostrador — una foto del celular, una captura de
 * pantalla, un PNG que mandó el diseñador, algo bajado de internet con fondo
 * blanco. El proceso real lo dice con todas sus letras: la imagen llega por
 * WhatsApp y hay que pasarla por Paint antes de que sirva.
 *
 * CÓMO LEER EL NÚMERO. Estas once son dibujadas, no fotos reales: sirven para
 * que el banco corra en cualquier máquina y en cada despliegue, sin meter
 * binarios al repo ni logotipos de clientes. Son un piso, no la verdad final.
 * El número que vale de verdad sale de soltar aquí logotipos reales — la
 * pantalla acepta que se suban y los mide igual.
 */

export type Condicion = {
  id: string;
  /** Cómo llega este logotipo, dicho como lo diría quien atiende. */
  nombre: string;
  /** Por qué esta condición es difícil. */
  porQue: string;
  /** Dibuja el caso en un lienzo. Recibe el contexto ya en blanco. */
  dibujar: (ctx: CanvasRenderingContext2D, ancho: number, alto: number) => void;
  /** Tamaño del lienzo. */
  ancho: number;
  alto: number;
  /** true cuando se espera que NO se pueda automatizar: son los casos que
   *  deben caer al ajuste manual, y que el banco no debe contar como falla. */
  seEsperaManual?: boolean;
};

const marca = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
) => {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.beginPath();
  ctx.arc(x + w * 0.75, y + h * 0.5, Math.min(w, h) * 0.3, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
};

export const CONDICIONES: readonly Condicion[] = [
  {
    id: "png-transparente",
    nombre: "PNG con transparencia",
    porQue: "El que manda un diseñador. El canal alfa ya dice qué es logotipo.",
    ancho: 500,
    alto: 400,
    dibujar: (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      marca(ctx, 120, 120, 260, 160, "#b91c1c");
    },
  },
  {
    id: "fondo-blanco",
    nombre: "JPG con fondo blanco",
    porQue: "Lo más común: bajado de internet o de una tarjeta de presentación.",
    ancho: 600,
    alto: 500,
    dibujar: (ctx, _w, _h) => marca(ctx, 180, 150, 240, 200, "#1d4ed8"),
  },
  {
    id: "fondo-de-color",
    nombre: "Fondo de otro color",
    porQue: "El fondo no es blanco, así que hay que deducirlo de las esquinas.",
    ancho: 600,
    alto: 400,
    dibujar: (ctx, w, h) => {
      ctx.fillStyle = "#0f766e";
      ctx.fillRect(0, 0, w, h);
      marca(ctx, 200, 120, 200, 160, "#fde68a");
    },
  },
  {
    id: "mucho-margen",
    nombre: "Con muchísimo margen",
    porQue: "Es el caso que hace que medir la imagen completa salga mal.",
    ancho: 1000,
    alto: 800,
    dibujar: (ctx) => marca(ctx, 440, 360, 120, 90, "#7c3aed"),
  },
  {
    id: "captura-de-pantalla",
    nombre: "Captura de pantalla",
    porQue: "Trae barras y bordes alrededor del logotipo, como la del proceso real.",
    ancho: 800,
    alto: 600,
    dibujar: (ctx, w) => {
      ctx.fillStyle = "#e5e7eb";
      ctx.fillRect(0, 0, w, 40);
      marca(ctx, 250, 200, 300, 200, "#be123c");
    },
  },
  {
    id: "baja-resolucion",
    nombre: "Baja resolución",
    porQue: "Reenviada varias veces por WhatsApp: llega chiquita.",
    ancho: 120,
    alto: 90,
    dibujar: (ctx) => marca(ctx, 20, 15, 80, 60, "#c2410c"),
  },
  {
    id: "horizontal",
    nombre: "Muy horizontal",
    porQue: "Una razón social larga. El alto se vuelve el problema.",
    ancho: 900,
    alto: 250,
    dibujar: (ctx) => marca(ctx, 60, 90, 780, 70, "#0369a1"),
  },
  {
    id: "vertical",
    nombre: "Muy vertical",
    porQue: "Un escudo alto. Cambia qué aro cabe.",
    ancho: 250,
    alto: 900,
    dibujar: (ctx) => marca(ctx, 70, 80, 110, 740, "#4d7c0f"),
  },
  {
    id: "multicolor",
    nombre: "Muchos colores",
    porQue: "Pasa del tope de 12 hilos: el sistema debe decirlo, no callarse.",
    ancho: 600,
    alto: 400,
    dibujar: (ctx) => {
      const tonos = [
        "#ef4444",
        "#f97316",
        "#eab308",
        "#22c55e",
        "#06b6d4",
        "#3b82f6",
        "#8b5cf6",
        "#ec4899",
        "#14b8a6",
        "#84cc16",
        "#f43f5e",
        "#a855f7",
        "#0ea5e9",
        "#65a30d",
      ];
      tonos.forEach((c, i) => {
        ctx.fillStyle = c;
        ctx.fillRect(120 + i * 25, 140, 24, 120);
      });
    },
  },
  {
    id: "pegado-a-la-orilla",
    nombre: "Pegado a la orilla",
    porQue: "Probablemente viene cortado. Hay que avisarlo antes de bordar.",
    ancho: 400,
    alto: 300,
    seEsperaManual: true,
    dibujar: (ctx) => marca(ctx, 0, 0, 300, 250, "#334155"),
  },
  {
    id: "fotografia",
    nombre: "Fotografía, sin fondo claro",
    porQue: "No hay logotipo que separar. Es el caso que DEBE caer al ajuste manual.",
    ancho: 500,
    alto: 400,
    seEsperaManual: true,
    dibujar: (ctx, w, h) => {
      for (let y = 0; y < h; y += 8) {
        for (let x = 0; x < w; x += 8) {
          const t = ((x * 7 + y * 13) % 97) / 97;
          ctx.fillStyle = `rgb(${90 + t * 120}, ${70 + t * 90}, ${60 + t * 140})`;
          ctx.fillRect(x, y, 8, 8);
        }
      }
    },
  },
];

/** Dibuja una condición y devuelve su imagen. Necesita navegador. */
export function imagenDe(c: Condicion): string {
  const lienzo = document.createElement("canvas");
  lienzo.width = c.ancho;
  lienzo.height = c.alto;
  const ctx = lienzo.getContext("2d")!;
  if (c.id !== "png-transparente") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.ancho, c.alto);
  }
  c.dibujar(ctx, c.ancho, c.alto);
  return lienzo.toDataURL("image/png");
}

export type Medicion = {
  condicion: Condicion;
  resultado: Resultado | null;
  /** Pasó de la subida a listo-para-el-sistema sin que nadie lo tocara. */
  automatico: boolean;
  /** Se comportó como se esperaba: automático cuando debía, manual cuando no. */
  comoSeEsperaba: boolean;
  ms: number;
};

/** Corre el pipeline sobre una condición y la mide. */
export async function medir(
  c: Condicion,
  encargo: Encargo,
  ahora: () => number,
): Promise<Medicion> {
  const t0 = ahora();
  let resultado: Resultado | null = null;
  try {
    resultado = await ajustarLogotipo(imagenDe(c), encargo);
  } catch {
    resultado = null;
  }
  const ms = Math.round(ahora() - t0);

  const automatico =
    resultado !== null && resultado.lista !== null && resultado.confianza >= CONFIANZA_MINIMA;

  return {
    condicion: c,
    resultado,
    automatico,
    comoSeEsperaba: automatico !== Boolean(c.seEsperaManual),
    ms,
  };
}

export type Resumen = {
  total: number;
  automaticos: number;
  /** El KPI: porcentaje que no necesitó que nadie lo tocara. */
  porcentaje: number;
  /** De los que SÍ deberían automatizarse, cuántos lo lograron. */
  esperadosAutomaticos: number;
  logradosDeLosEsperados: number;
  /** Casos que se comportaron distinto de lo esperado. Son los que hay que ver. */
  sorpresas: Medicion[];
  msPromedio: number;
};

export function resumir(mediciones: readonly Medicion[]): Resumen {
  const total = mediciones.length;
  const automaticos = mediciones.filter((m) => m.automatico).length;
  const esperados = mediciones.filter((m) => !m.condicion.seEsperaManual);
  return {
    total,
    automaticos,
    porcentaje: total > 0 ? Math.round((automaticos / total) * 100) : 0,
    esperadosAutomaticos: esperados.length,
    logradosDeLosEsperados: esperados.filter((m) => m.automatico).length,
    sorpresas: mediciones.filter((m) => !m.comoSeEsperaba),
    msPromedio: total > 0 ? Math.round(mediciones.reduce((a, m) => a + m.ms, 0) / total) : 0,
  };
}
