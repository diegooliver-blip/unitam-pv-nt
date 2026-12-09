import { useEffect, useMemo } from "react";
import type { Partida } from "@/lib/calculo";
import { usePedido } from "@/lib/pedido-erp";
import { conCopiasGeneradas, copiasQueSeGeneranSolas } from "@/lib/copias-ya-vistas";

/* LA PLATAFORMA GENERA SOLA LAS COPIAS DE UN ARTE YA VISTO (Diego, 2026-10-16).
 *
 * Tras «Aplicar logotipo a todas las familias», las copias en otra familia
 * nacían sin generar y la alarma mandaba a volver a analizar el MISMO
 * logotipo. Por qué califica cada una: `src/lib/copias-ya-vistas.ts`.
 *
 * SIN VISTAS PREVIAS (Diego, 2026-10-19: «no quiero que me muestres eso de
 * ASÍ QUEDA EL MISMO LOGOTIPO EN LAS DEMÁS PRENDAS…, no quiero ver esas
 * previsualizaciones ahí, sólo que se apliquen en todas las fichas de cada
 * prenda de manera rápida, automática y eficiente»). Antes esto pintaba las
 * vistas de cada prenda con `BordadoCompuesto` en el resumen y, ya pintadas,
 * marcaba las copias generadas. Ahora es sólo el efecto: en cuanto el pedido
 * trae copias que califican, se marcan generadas sin componer ninguna imagen.
 *
 * LA EVIDENCIA. Marcar `generado` no mueve ninguna huella (`generado` queda
 * fuera de `huellaDeBordado`). Al firmar se amarran las huellas de todas las
 * partidas; si una copia cambia después, su huella cambia, la firma se cae y
 * su `generado` también (`pedido-erp.tsx`, `desgenerar`). El tap «Generar» del
 * bordado original sigue en el estudio: esto sólo cubre las copias. */
export function useCopiasYaVistas(partidas: readonly Partida[]): void {
  const { setEleccion, actualizarPartida } = usePedido();
  const nuevas = useMemo(() => copiasQueSeGeneranSolas(partidas), [partidas]);
  useEffect(() => {
    /* Grupos de piezas (2026-12-09): `setEleccion` sólo llega al grupo activo.
     * La partida con una copia en un grupo APARTADO se marca entera de una vez
     * (`conCopiasGeneradas`); las demás, como siempre. */
    const conApartado = new Set(nuevas.filter((c) => c.apartado).map((c) => c.partida));
    for (const c of nuevas)
      if (!conApartado.has(c.partida))
        setEleccion(c.partida, c.sku, c.posicion, { generado: true }, true);
    for (const id of conApartado) {
      const p = partidas.find((x) => x.id === id);
      if (p) actualizarPartida(id, { renglones: conCopiasGeneradas(p, nuevas).renglones });
    }
  }, [nuevas, partidas, setEleccion, actualizarPartida]);
}
