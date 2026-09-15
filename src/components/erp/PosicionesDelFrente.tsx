import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import {
  buscarPosicion,
  clavePosicion,
  maximoDe,
  posicionesDelModelo,
  type PosicionDelCatalogo,
} from "@/lib/ajuste-logo";
import { encuadreDe } from "@/lib/bordado";

/* Dónde puede ir el logotipo, y cuál se está usando.
 *
 * LO QUE ESTO NO ES. No es el dibujo de doce casillas del ERP: esas viven en
 * `pvuRegionPrenda` y todavía no las tenemos (pendiente #21). Dibujar doce
 * cuadritos inventados encima de una playera sería exactamente lo que este
 * proyecto no hace.
 *
 * LO QUE SÍ ES: las posiciones REALES del catálogo del ERP para esta prenda,
 * agrupadas como las nombra la sucursal. Ahí se ve lo que Diego pedía —que
 * «pecho derecho» no es un lugar sino catorce: a 1 cm de la plaqueta, al costado
 * arriba, en el cuello, alineado al último botón— cada una con su máximo real.
 *
 * POR QUÉ VA COLAPSADO. Son 21 posiciones de pecho izquierdo y 14 de pecho
 * derecho. Enseñarlas todas a la vez no es informar, es tapar: la pregunta de
 * mostrador es «¿dónde va?», no «¿cuáles existen?». Se abre el lugar, y ahí
 * aparecen sus variantes. La que está en uso viene abierta sola.
 */

const ORDEN = ["Pecho izquierdo", "Pecho derecho", "Frente centrado", "Manga", "Espalda"];

type Props = {
  modelo: string;
  talla: string;
  /** Clave completa de la posición en uso. */
  elegida: string;
  onElegir: (clave: string) => void;
};

export function PosicionesDelFrente({ modelo, talla, elegida, onElegir }: Props) {
  const todas = posicionesDelModelo(modelo).filter(
    (p) => p.sublinea !== "05" && p.sublinea !== "09",
  );
  const actual = buscarPosicion(elegida);
  const grupoActual = actual ? encuadreDe(actual.descripcion).nombre : null;
  const [abierto, setAbierto] = useState<string | null>(grupoActual);

  const porGrupo = new Map<string, PosicionDelCatalogo[]>();
  for (const p of todas) {
    const g = encuadreDe(p.descripcion).nombre;
    if (!porGrupo.has(g)) porGrupo.set(g, []);
    porGrupo.get(g)!.push(p);
  }
  const grupos = [
    ...ORDEN.filter((g) => porGrupo.has(g)),
    ...[...porGrupo.keys()].filter((g) => !ORDEN.includes(g)),
  ];

  const medida = (p: PosicionDelCatalogo) => {
    const m = maximoDe(p, talla);
    if (m == null) return `sin medida en ${talla}`;
    return m.modo === "diametro"
      ? `aro ${m.aroCm} cm`
      : `${m.anchoCm ?? "?"} × ${m.altoCm ?? "?"} cm`;
  };

  return (
    <div data-testid="posiciones-del-frente">
      {/* Lo elegido, arriba y en grande: es la respuesta a la pregunta. */}
      {actual && (
        <div
          className="rounded-xl border-2 border-primary bg-brand-50/60 p-3"
          data-testid="posicion-en-uso"
        >
          <p className="text-[10px] font-bold tracking-[0.14em] text-primary uppercase">
            {grupoActual} · así queda
          </p>
          <p className="mt-0.5 text-sm leading-snug font-semibold text-foreground">
            {actual.descripcion}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
            {elegida} · máximo {medida(actual)} en talla {talla}
          </p>
        </div>
      )}

      <p className="mt-3 text-xs text-muted-foreground">
        Del catálogo del ERP para esta prenda. Cada lugar tiene varias posiciones y cada una su
        propio máximo: por eso «pecho derecho» no es un punto, son{" "}
        {porGrupo.get("Pecho derecho")?.length ?? "varios"}.
      </p>

      <ul className="mt-2 grid gap-1.5">
        {grupos.map((g) => {
          const lista = porGrupo.get(g)!;
          const esElGrupo = g === grupoActual;
          const abierta = abierto === g;
          return (
            <li key={g}>
              <button
                type="button"
                onClick={() => setAbierto(abierta ? null : g)}
                data-testid={`grupo-${g.replace(/\s+/g, "-")}`}
                aria-expanded={abierta}
                className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-left ${
                  esElGrupo ? "border-primary bg-card" : "border-border bg-background"
                }`}
              >
                {esElGrupo && <Check className="size-4 shrink-0 text-primary" aria-hidden />}
                <span className="flex-1 text-sm font-bold text-foreground">{g}</span>
                <span className="text-[11px] text-muted-foreground">
                  {lista.length} {lista.length === 1 ? "posición" : "posiciones"}
                </span>
                <ChevronDown
                  className={`size-4 shrink-0 text-muted-foreground transition-transform ${abierta ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>

              {abierta && (
                <ul className="mt-1 grid gap-1 rounded-xl border border-border bg-background p-2">
                  {lista.map((p) => {
                    const clave = clavePosicion(p);
                    const es = clave === elegida;
                    return (
                      <li key={clave}>
                        <button
                          type="button"
                          onClick={() => onElegir(clave)}
                          data-testid={`posicion-${clave}`}
                          aria-pressed={es}
                          className={`flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left ${
                            es ? "bg-brand-50 ring-1 ring-primary" : "hover:bg-secondary"
                          }`}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block text-[11px] leading-snug text-foreground">
                              {p.descripcion}
                            </span>
                            <span className="block font-mono text-[10px] text-muted-foreground">
                              {clave} · {medida(p)}
                            </span>
                          </span>
                          {es && (
                            <Check className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
