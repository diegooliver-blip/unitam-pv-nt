import type { Eleccion, Partida } from "@/lib/calculo";
import { tecnicaDeDigitalizacion } from "@/lib/digitalizacion";
import { conRecodificacionPorCambio } from "@/lib/erp/recodificacion-por-cambio";
import { MOTIVO_CARGO_POR_CAMBIO, recodificacionesDelPedido } from "@/lib/erp/recodificacion";
import {
  aplicarCombinacion,
  type CombinacionesDelPedido,
  type PedidoConCombinaciones,
} from "@/lib/personalizacion/combinaciones-de-hilo";
import {
  conTodosLosJuegos,
  gruposDe,
  llaveDelLogo,
  renglonesQueViajan,
  TOPE_DE_RENGLONES_POR_PARTIDA,
} from "@/lib/personalizacion/grupos-de-piezas";

/* COMBINACIONES DE HILO EN PANTALLA (comentario 8, 2026-12-21) · puro.
 *
 * Lo que la pieza `CombinacionesDeHilo.tsx` necesita y no es del contrato
 * (`combinaciones-de-hilo.ts`): el aviso de cobro, el remate de recodificación
 * de un logotipo con clave, la TABLA pieza × combinación (llenar hacia abajo,
 * duplicar, acumular y aplicar de un golpe) y cuánto cabe con el tope de
 * renglones. Eval: `evals/datos/reglas-combinaciones-de-hilo-en-pantalla.ts`. */

/* ── Aviso de cobro (P8-R6) ────────────────────────────────────────────── */

export type AvisoDeCobro = { monto: number | null; texto: string; origen: string };

/** Lo que cuesta una combinación más. Sale del MISMO lugar que el cargo de
 *  la recodificación por cambio (`cargosDeRecodificacion`, `recodificacion.ts`):
 *  hoy `monto: null` (sin costo). Si esa regla cambia, este aviso cambia. */
export function avisoDeCobroDeCombinacion(): AvisoDeCobro {
  const cargo = recodificacionesDelPedido([
    {
      renglones: [
        {
          elecciones: {
            x: {
              recodificar: {
                deSucursal: "",
                cveLogo: "COMBINACION",
                impreso: false,
                porCambio: { escala: false, hilos: true },
              },
            },
          },
        },
      ],
    },
  ] as never)[0];
  const monto = cargo?.monto ?? null;
  return {
    monto,
    texto:
      monto == null || monto === 0
        ? "Otra combinación de hilos no tiene costo: el cambio de hilos no se cobra."
        : `Otra combinación de hilos se cobra: $${monto.toFixed(2)} por logotipo.`,
    origen: cargo?.motivo ?? MOTIVO_CARGO_POR_CAMBIO,
  };
}

/* ── Remate de un logotipo CON CLAVE ───────────────────────────────────── */

/** Después de aplicar o editar una combinación: cada elección de ESE logotipo
 *  del catálogo queda con (o sin) su recodificación por cambio de hilos, igual
 *  que la deja `setEleccion`. Un logotipo nuevo no se toca. Las MISMAS partidas
 *  si nada cambia. */
export function conRecodificacionesDelLogo(partidas: readonly Partida[], logo: string): Partida[] {
  let alguna = false;
  const nuevas = partidas.map((p) => {
    let toco = false;
    const renglones = p.renglones.map((r) =>
      conTodosLosJuegos(r, (juego) => {
        let cambio = false;
        const siguiente = Object.fromEntries(
          Object.entries(juego).map(([pos, e]) => {
            if (e.modo !== "imagen" || e.arteDelCliente || !e.logo || llaveDelLogo(e) !== logo)
              return [pos, e];
            const con = conRecodificacionPorCambio(
              e,
              tecnicaDeDigitalizacion(e.tipo || "").sku === "LG013A",
            );
            if (con === e || JSON.stringify(con) === JSON.stringify(e)) return [pos, e];
            cambio = true;
            return [pos, con];
          }),
        );
        if (!cambio) return juego;
        toco = true;
        return siguiente;
      }),
    );
    if (!toco) return p;
    alguna = true;
    return { ...p, renglones };
  });
  return alguna ? nuevas : (partidas as Partida[]);
}

/* ── La tabla pieza × combinación (P8-R3) ──────────────────────────────── */

export type FilaDePieza = {
  partidaId: string;
  sku: string;
  prenda: string;
  color: string;
  talla: string;
  /** 1…cantidad dentro de su talla (posicional, como en el contrato). */
  pieza: number;
  grupoId: string;
  /** La combinación que HOY lleva (`null` = la base). */
  combinacionId: string | null;
  /** `false`: esa pieza no lleva el logotipo; no se le puede asignar. */
  lleva: boolean;
};

const eleccionDelLogo = (juego: Record<string, Eleccion>, logo: string): Eleccion | undefined =>
  Object.values(juego).find(
    (e) => !e.sinPosicion && e.modo !== "texto" && Boolean(e.logo) && llaveDelLogo(e) === logo,
  );

/** Una fila por PIEZA de las prendas que llevan el logotipo, en el orden del
 *  pedido. Con `partidaId`, sólo esa prenda (la hoja «Editar esta prenda»). */
export function filasDePiezas(
  partidas: readonly Partida[],
  logo: string,
  partidaId?: string,
): FilaDePieza[] {
  const filas: FilaDePieza[] = [];
  for (const p of partidas) {
    if (partidaId && p.id !== partidaId) continue;
    const propias: FilaDePieza[] = [];
    for (const r of p.renglones) {
      if (r.cantidad <= 0) continue;
      let n = 0;
      for (const g of gruposDe(r)) {
        const e = eleccionDelLogo(g.elecciones, logo);
        for (let i = 0; i < g.cantidad; i += 1) {
          n += 1;
          propias.push({
            partidaId: p.id,
            sku: r.sku,
            prenda: p.descripcion || p.modelo,
            color: p.color,
            talla: r.talla,
            pieza: n,
            grupoId: g.id,
            combinacionId: e?.combinacionId ?? null,
            lleva: Boolean(e),
          });
        }
      }
    }
    if (propias.some((f) => f.lleva)) filas.push(...propias);
  }
  return filas;
}

/** Lo que la tabla tiene escrito: la combinación de cada fila (`null` = base). */
export type Asignadas = readonly (string | null)[];

export const asignadasDe = (filas: readonly FilaDePieza[]): (string | null)[] =>
  filas.map((f) => f.combinacionId);

/** UNA celda. */
export function conCelda(a: Asignadas, i: number, id: string | null): (string | null)[] {
  const b = a.slice();
  if (i >= 0 && i < b.length) b[i] = id;
  return b;
}

/** LLENAR HACIA ABAJO: la combinación de la fila `desde` en las siguientes,
 *  hasta `hasta` inclusive (por omisión, el final). */
export function llenarHaciaAbajo(
  a: Asignadas,
  desde: number,
  hasta: number = a.length - 1,
): (string | null)[] {
  const b = a.slice();
  if (desde < 0 || desde >= b.length) return b;
  const v = b[desde]!;
  for (let i = desde + 1; i <= Math.min(hasta, b.length - 1); i += 1) b[i] = v;
  return b;
}

/** DUPLICAR: el bloque `desde…hasta` se repite a partir de `destino` (por
 *  omisión, justo debajo), `veces` veces o hasta el final con `veces = 0`. */
export function duplicar(
  a: Asignadas,
  desde: number,
  hasta: number,
  destino: number = hasta + 1,
  veces = 1,
): (string | null)[] {
  const b = a.slice();
  const bloque = a.slice(Math.max(0, desde), hasta + 1);
  if (bloque.length === 0) return b;
  const tope = veces > 0 ? Math.min(b.length, destino + bloque.length * veces) : b.length;
  for (let i = Math.max(0, destino); i < tope; i += 1)
    b[i] = bloque[(i - destino) % bloque.length]!;
  return b;
}

/** Cuántas filas cambiarían al aplicar (las que no llevan el logotipo no cuentan). */
export const cambiosPendientes = (filas: readonly FilaDePieza[], a: Asignadas): number =>
  filas.reduce((n, f, i) => n + (f.lleva && (a[i] ?? null) !== f.combinacionId ? 1 : 0), 0);

export type ResultadoDeLaTabla = {
  partidas: Partida[];
  piezas: number;
  avisos: string[];
};

/** ACUMULA Y APLICA: todo lo escrito en la tabla, de un golpe. El pedido no se
 *  recalcula por celda: aquí se junta por talla, grupo y combinación, y cada
 *  tramo es UNA llamada a `aplicarCombinacion`. El número de pieza se vuelve a
 *  leer de los grupos vivos antes de cada tramo (es posicional). Sin cambios,
 *  las MISMAS partidas. */
export function aplicarTabla(
  pedido: PedidoConCombinaciones,
  logo: string,
  filas: readonly FilaDePieza[],
  asignadas: Asignadas,
): ResultadoDeLaTabla {
  /* talla → grupo → combinación destino → piezas */
  const tramos = new Map<
    string,
    { partidaId: string; sku: string; g: string; id: string | null; k: number }
  >();
  filas.forEach((f, i) => {
    const destino = asignadas[i] ?? null;
    if (!f.lleva || destino === f.combinacionId) return;
    const llave = `${f.partidaId}\u0000${f.sku}\u0000${f.grupoId}\u0000${destino ?? ""}`;
    const t = tramos.get(llave);
    if (t) t.k += 1;
    else tramos.set(llave, { partidaId: f.partidaId, sku: f.sku, g: f.grupoId, id: destino, k: 1 });
  });
  let partidas = pedido.partidas as Partida[];
  let piezas = 0;
  const avisos = new Set<string>();
  const tabla: CombinacionesDelPedido | undefined = pedido.combinaciones;
  for (const t of tramos.values()) {
    const r = partidas.find((p) => p.id === t.partidaId)?.renglones.find((x) => x.sku === t.sku);
    if (!r) continue;
    let desde = 1;
    let hallado = false;
    for (const g of gruposDe(r)) {
      if (g.id === t.g) {
        hallado = true;
        break;
      }
      desde += g.cantidad;
    }
    if (!hallado) continue;
    const res = aplicarCombinacion(
      { partidas, combinaciones: tabla },
      { tipo: "rango", partidaId: t.partidaId, sku: t.sku, desde, hasta: desde + t.k - 1 },
      t.id,
      logo,
    );
    partidas = res.partidas;
    piezas += res.piezas;
    for (const a of res.avisos) avisos.add(a);
  }
  /* Los avisos del tope se leen del estado FINAL: uno intermedio ya no vale. */
  const finales = [...avisos].filter((a) => !a.includes("combinaciones de talla y grupo"));
  for (const p of partidas) {
    const n = renglonesQueViajan(p);
    if (n > TOPE_DE_RENGLONES_POR_PARTIDA && filas.some((f) => f.partidaId === p.id))
      finales.push(avisoDelTope(p, n));
  }
  return { partidas, piezas, avisos: finales };
}

/* ── El tope de renglones por prenda ───────────────────────────────────── */

const avisoDelTope = (p: Pick<Partida, "descripcion" | "modelo">, n: number): string =>
  `${p.descripcion || p.modelo} quedaría con ${n} combinaciones de talla y grupo; el pedido admite ${TOPE_DE_RENGLONES_POR_PARTIDA} por prenda. Usa menos combinaciones en esta prenda o captúrala otra vez para repartirlas.`;

/** Cuántos grupos MÁS caben en la prenda (cada combinación distinta dentro de
 *  una talla es un grupo, y cada grupo un renglón al servidor). */
export const lugaresLibresEnLaPrenda = (p: Pick<Partida, "renglones">): number =>
  Math.max(0, TOPE_DE_RENGLONES_POR_PARTIDA - renglonesQueViajan(p));

/** Los avisos del tope para un pedido ya escrito (los de `aplicarCombinacion`
 *  más el número exacto por prenda). */
export function avisosDelTope(partidas: readonly Partida[]): string[] {
  return partidas.flatMap((p) => {
    const n = renglonesQueViajan(p);
    return n > TOPE_DE_RENGLONES_POR_PARTIDA ? [avisoDelTope(p, n)] : [];
  });
}

/* ── Ventana de la lista (sólo se pinta lo visible) ────────────────────── */

/** Qué filas pinta una lista de `total` renglones de `alto` px, con el
 *  desplazamiento `scroll` en un visor de `visor` px (más `margen` filas). */
export function ventana(
  total: number,
  alto: number,
  scroll: number,
  visor: number,
  margen = 6,
): { desde: number; hasta: number } {
  const desde = Math.max(0, Math.floor(scroll / alto) - margen);
  const hasta = Math.min(total, Math.ceil((scroll + visor) / alto) + margen);
  return { desde, hasta };
}
