import { derivarTamano, type IdTamano, type TipoLogotipo } from "@/lib/logo-compilador";

/* Módulo hoja a propósito: `calculo.ts` lo importa, y nada aquí se evalúa al
 * cargar contra otro módulo (sólo se llama `derivarTamano` en tiempo de uso),
 * así que no abre un ciclo de inicialización con `logo-compilador`. */

/** La técnica del menú (texto de la lista de precios) → TipoLogotipo del ERP.
 *  `null` = no deriva tamaño de la medida (parche, pin, gorra…): se elige a
 *  mano. */
export function tipoLogotipoDeTecnica(tipo: string): TipoLogotipo | null {
  const t = tipo.trim().toUpperCase();
  if (t.includes("IMPRES")) return 3;
  if (t.includes("VINIL")) return 8;
  if (t.includes("BORDADO")) return 1;
  return null;
}

type Escalon = "chico" | "mediano" | "grande";

/** IdTamaño del ERP → escalón que cobra la plataforma (el 1, Extra Grande,
 *  sólo existe en impreso/vinil y no tiene escalón propio aquí). */
const ESCALON_DE_ID: Record<IdTamano, Escalon> = {
  4: "chico",
  3: "mediano",
  2: "grande",
  1: "grande",
};

/** EL ESCALÓN QUE SE COBRA (Diego, 2026-11-04; reemplaza la del 16-oct).
 *
 * Sale de la MEDIDA REAL del logotipo con la regla del NT de escritorio,
 * `CalculaTamanoLogotipo` (`ManualMedidasEditor.cs:1828-1899`, ver
 * `conocimiento/logotipo/00-REPORTE.md` §A.7): lado mayor = max(ancho, alto);
 * bordado ≤ 13 cm Chico, ≤ 20 Mediano, > 20 Grande. NO sale de las tarjetas
 * de la posición: la tarjeta que toca la colaboradora sólo fija la medida
 * sugerida (`e.tamano` guarda esa intención); el cobro, el kit (`pvPedKitLog`)
 * y el alta al NT leen ESTE escalón. Un logo de 9 cm es Chico aunque la
 * tarjeta diga Mediano (PB457), y la espalda del overol a 11 cm también (PB490).
 *
 * Cae a `e.tamano` cuando la medida no decide: texto (no tiene tamaño), sin
 * medida, técnica que no deriva (gorra = su posición; parche, pin) o medida
 * fuera de todo rango del ERP. Puro. */
export function escalonCobrado(e: {
  modo?: string;
  tipo: string;
  tamano: Escalon;
  arte?: { anchoCm?: number | null; altoCm?: number | null } | null;
}): Escalon {
  if (e.modo === "texto") return e.tamano;
  const a = e.arte;
  const tipo = tipoLogotipoDeTecnica(e.tipo);
  if (!tipo || !a || a.anchoCm == null || a.altoCm == null) return e.tamano;
  if (!(a.anchoCm > 0) || !(a.altoCm > 0)) return e.tamano;
  const id = derivarTamano(a.anchoCm, a.altoCm, tipo);
  return id ? ESCALON_DE_ID[id] : e.tamano;
}
