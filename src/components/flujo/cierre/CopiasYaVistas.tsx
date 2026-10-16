import { useEffect, useMemo } from "react";
import { Sparkles } from "lucide-react";
import { BordadoCompuesto } from "@/components/flujo/paso3/BordadoCompuesto";
import { vistasDeLaVuelta } from "@/components/flujo/paso3/VisorDeVistas";
import type { Partida } from "@/lib/calculo";
import { fotoDe } from "@/lib/fotos";
import { usePedido } from "@/lib/pedido-erp";
import {
  copiasQueSeGeneranSolas,
  copiasMostradasVigentes,
  recordarMostrada,
  type CopiaYaVista,
} from "@/lib/copias-ya-vistas";

/* LA PLATAFORMA GENERA SOLA LAS COPIAS DE UN ARTE YA VISTO (Diego, 2026-10-16).
 *
 * Tras «Aplicar logotipo a todas las familias», las copias en otra familia
 * nacían sin generar y la alarma mandaba a volver a analizar el MISMO
 * logotipo. Aquí el resumen arma su vista previa con el arte ya procesado
 * (`BordadoCompuesto`, la composición del estudio; no se re-analiza ni se
 * recorta nada), la enseña al cliente y, ya pintada, la marca generada. Por
 * qué califica cada una: `src/lib/copias-ya-vistas.ts`.
 *
 * LA EVIDENCIA. Marcar `generado` no mueve ninguna huella (`generado` queda
 * fuera de `huellaDeBordado`). Al firmar se amarran las huellas de todas las
 * partidas; si una copia cambia después, su huella cambia, la firma se cae y
 * su `generado` también (`pedido-erp.tsx`, `desgenerar`). El tap «Generar» del
 * bordado original sigue en el estudio: esto sólo cubre las copias. */
export function CopiasYaVistas({ partidas }: { partidas: readonly Partida[] }) {
  const { setEleccion } = usePedido();
  /* Sólo se resuelven las que tienen foto: sin foto no hay qué enseñar, y una
   * copia que el cliente no ve sigue siendo un pendiente real. */
  const nuevas = useMemo(() => copiasQueSeGeneranSolas(partidas), [partidas]);
  const vigentes = useMemo(() => copiasMostradasVigentes(partidas), [partidas]);

  /* Después de pintar: lo que se marca generado ya está en pantalla. */
  useEffect(() => {
    if (nuevas.length === 0) return;
    const id = window.requestAnimationFrame(() => {
      for (const c of nuevas) {
        recordarMostrada(c);
        setEleccion(c.partida, c.sku, c.posicion, { generado: true }, true);
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [nuevas, setEleccion]);

  /* Una tarjeta por partida y talla (sku) con copias: sus vistas completas. */
  const tarjetas = useMemo(() => {
    const m = new Map<string, CopiaYaVista>();
    for (const c of [...vigentes, ...nuevas]) {
      const k = `${c.partida}\u0000${c.sku}`;
      if (!m.has(k)) m.set(k, c);
    }
    /* Una por partida basta cuando sus tallas llevan lo mismo. */
    const porPartida = new Map<string, CopiaYaVista>();
    for (const c of m.values()) if (!porPartida.has(c.partida)) porPartida.set(c.partida, c);
    return [...porPartida.values()];
  }, [vigentes, nuevas]);

  if (tarjetas.length === 0) return null;
  return (
    <section
      data-testid="copias-ya-vistas"
      aria-label="Vista previa del logotipo en las demás prendas"
      className="cierre-tela__aviso text-xs"
    >
      <p className="mb-2 flex items-center gap-1.5 font-semibold text-[var(--tela-tinta)]">
        <Sparkles className="size-3.5" aria-hidden />
        Así queda el mismo logotipo en las demás prendas · vista previa generada para el cliente
      </p>
      <ul className="flex flex-wrap gap-3">
        {tarjetas.map((c) => {
          const p = partidas.find((x) => x.id === c.partida)!;
          const r = p.renglones.find((x) => x.sku === c.sku)!;
          const foto = fotoDe(p.modelo)!;
          return (
            <li key={c.partida} data-testid="copia-ya-vista" data-partida={p.id}>
              <p className="mb-1 font-semibold">{p.descripcion}</p>
              <div className="flex gap-1.5">
                {vistasDeLaVuelta(foto).map((v) => (
                  <span
                    key={v}
                    className="block aspect-[3/4] w-20 overflow-hidden rounded-lg bg-white"
                  >
                    <BordadoCompuesto
                      foto={foto}
                      vista={v}
                      renglon={{ elecciones: r.elecciones, sku: r.sku }}
                      mini
                    />
                  </span>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
