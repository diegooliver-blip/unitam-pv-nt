/* PUNTO POR CLAVE (plan v2, ola 5; Diego 2026-11-18: «traducir las coordenadas de los
 * dibujos del NT a nuestras fotos, completa y correctamente por modelo/talla»).
 *
 * La unidad de calibración es modelo × vista × clave del ERP (`calibracion-por-clave.generado.ts`,
 * lo escribe scripts/calibrar-modelos/generar-por-clave.ts con traducir-nt-a-foto.ts). La talla
 * NO mueve el punto: los cm del ERP son fijos; la talla sólo cambia el tamaño máximo.
 *
 * Qué manda:
 * - TORSO (pecho, bolsa, costado, espalda, atrás del cuello, frente inferior, pierna, pretina):
 *   el punto por clave gana siempre. Dos claves de distinto nivel ya no comparten punto: era la
 *   causa de la espalda mal colocada al «Aplicar a todas» (21–36 claves en un solo punto).
 * - MANGA, PUÑO y HOJA DEL CUELLO: gana la medida a mano del modelo (foto lateral, donde la manga
 *   se ve de frente); el traductor sólo cubre frente/espalda y su ancho de manga no está acotado
 *   (03CW de la polo quedó en la orilla). Sin medida del modelo, entra el punto por clave.
 * - GORRA: queda con su calibración de familia (el NT no trae dibujo legible: 58 de 62 sin punto).
 * - Clave con fila en la tabla pero sin punto en ninguna vista: HUECO HONESTO con su motivo; ya
 *   no cae al punto genérico de la fila. */
import type { PuntoClaveGenerado } from "@/lib/calibracion-por-clave.generado";
import { cargarPuntosPorClave, puntosCargados } from "@/lib/calibracion/datos-por-clave";
import type { VistaDeLaPrenda } from "@/lib/mapa-de-posiciones";

/** En el navegador la tabla se baja aparte (`datos-por-clave.cliente.ts`). */
export { cargarPuntosPorClave };

const VISTA: Record<PuntoClaveGenerado["vista"], VistaDeLaPrenda> = {
  frente: "Frente",
  espalda: "Espalda",
  "lado-der": "Lateral derecho",
  "lado-izq": "Lateral izquierdo",
};

const PARTES_DE_TORSO = new Set([
  "pecho",
  "bolsa",
  "bajo-bolsa",
  "costado",
  "espalda",
  "frente-inferior",
  "pierna",
  "pretina",
  "pantalon-costado",
  "pantalon-frente",
]);
/* «cuello-atras» (2026-11-18): el cuello de atrás medido a mano en la foto del modelo es exacto;
 * la región «Cuello Espalda» del NT traducida caía ARRIBA de la tela (0803B6 de la polo
 * PLCSTPCJ6316C en y 3.2 con el cuello medido en 8.9). Sin medida, entra el punto por clave. */
const PARTES_DE_MODELO = new Set(["manga", "puno", "cuello", "cuello-atras"]);

let indice: Map<string, PuntoClaveGenerado[]> | null = null;
function puntosDe(modelo: string, clave: string): PuntoClaveGenerado[] {
  if (!indice) {
    const todos = puntosCargados();
    if (!todos) {
      /* Sólo en el navegador y antes de que llegue la tabla (Armar y Cerrar la
       * esperan): se pide y, mientras, el camino anterior. */
      void cargarPuntosPorClave().catch(() => undefined);
      return [];
    }
    indice = new Map();
    for (const p of todos) {
      const k = `${p.modelo}|${p.clave}`;
      const l = indice.get(k);
      if (l) l.push(p);
      else indice.set(k, [p]);
    }
  }
  return indice.get(`${modelo}|${clave}`) ?? [];
}

export type PuntoPorClave =
  | {
      hay: true;
      vista: VistaDeLaPrenda;
      x: number;
      y: number;
      giro: number;
      /** 1 = el logo cuelga hacia abajo del punto (ancla arriba); −1 = hacia arriba. */
      borde?: 1 | -1 | undefined;
      parte: string;
      /** Nivel de la espalda (cuello, canesu, centro, baja…) de nivel-de-la-posicion.json. */
      nivel?: string | undefined;
      origen: string;
    }
  | {
      hay: false;
      motivo: string;
      parte: string;
      nivel?: string | undefined;
      lado?: string | undefined;
    };

/** El punto de esta clave del ERP en la foto de este modelo, `null` si la tabla no la trae
 *  (modelo sin foto o clave fuera del catálogo vivo: se queda el camino anterior).
 *  `prefiereModelo` = la parte es de manga/puño/cuello y el modelo tiene medida a mano. */
export function puntoPorClave(
  modelo: string | null,
  clave: string,
  vistaPreferida?: VistaDeLaPrenda,
): PuntoPorClave | null {
  if (!modelo) return null;
  const ps = puntosDe(modelo, clave);
  if (ps.length === 0) return null;
  const parte = ps[0]!.parte ?? "";
  const con = ps.filter((p) => p.x != null && p.y != null && !p.sinPunto);
  if (con.length === 0)
    return {
      hay: false,
      parte,
      nivel: ps[0]!.nivel,
      lado: ps[0]!.lado,
      motivo: `Sin punto en la foto para ${clave}: ${ps[0]!.sinPunto ?? "el dibujo del NT no lo ubica"}.`,
    };
  const p =
    con.find((q) => VISTA[q.vista] === vistaPreferida) ??
    con.find(
      (q) => q.vista === (parte === "espalda" || parte === "cuello-atras" ? "espalda" : "frente"),
    ) ??
    con[0]!;
  return {
    hay: true,
    vista: VISTA[p.vista],
    x: p.x!,
    y: p.y!,
    giro: p.giro ?? 0,
    borde: p.borde,
    parte,
    nivel: p.nivel,
    origen: p.origen,
  };
}

/** ¿Esta parte manda por clave aunque haya otro punto? */
export const parteDeTorso = (parte: string) => PARTES_DE_TORSO.has(parte);
/** ¿Esta parte cede a la medida a mano del modelo cuando existe? */
export const parteDeModelo = (parte: string) => PARTES_DE_MODELO.has(parte);

/** Centro del logo a partir del punto al BORDE (CM_AL_BORDE de nivel-de-la-posicion.ts):
 *  medio alto del logo hacia donde cuelga. Caja 3:4 → 1 % de ancho = 0.75 % de alto; se toma
 *  el logo cuadrado al ancho máximo (el alto real lo topa la talla al dibujar). */
export function yDelCentro(y: number, borde: 1 | -1 | undefined, anchoMaxPct: number): number {
  if (!borde) return y;
  return y + borde * anchoMaxPct * 0.375;
}

/** Separación mínima (% de alto de la caja) entre el CENTRO de un logo de espalda que no es del
 *  cuello y el cuello de atrás medido a mano: medio logo de pecho (11 % de ancho × 0.375 ≈ 4 %).
 *  Más arriba el logo se monta en el cuello (I4 de reglas-calibracion-por-clave). */
export const ESPALDA_BAJO_EL_CUELLO = 4;
