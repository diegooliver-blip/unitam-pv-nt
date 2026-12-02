/* STUB — lo reemplaza v49/leer-pedido.
 *
 * Esta función NO lee nada: contesta siempre dos renglones armados con modelos
 * REALES del catálogo (uno ya elegido y otro ambiguo con tres candidatos) para
 * que la pantalla «Esto leí del pedido» se pueda construir y probar mientras
 * llega el lector real. El contrato es `@/lib/pedido-desde-archivo/tipos`. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { PRENDAS, seOfrece, tallasQueSeOfrecen } from "@/lib/catalogo-oficial";
import type { CandidatoSku, ResultadoLectura } from "@/lib/pedido-desde-archivo/tipos";

const Entrada = z.object({
  nombre: z.string().max(255),
  mime: z.string().max(128),
  base64: z.string().max(12_000_000),
});

function candidato(i: number, confianza: number): CandidatoSku {
  const p = PRENDAS.filter((x) => seOfrece(x) && x.foto && x.cotizable)[i]!;
  return {
    modelo: p.sku,
    descripcion: p.descripcion,
    color: p.color,
    tallasDisponibles: tallasQueSeOfrecen(p),
    confianza,
    foto: p.foto,
  };
}

export const leerPedidoDeArchivo = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => Entrada.parse(d))
  .handler(async (): Promise<ResultadoLectura> => {
    const a = candidato(0, 0.95);
    const b = [candidato(1, 0.5), candidato(2, 0.42), candidato(3, 0.4)];
    return {
      fuente: "imagen",
      aviso: "STUB: lectura de prueba, no viene del archivo.",
      renglones: [
        {
          id: "r1",
          textoOriginal: `4 ${a.descripcion} talla ${a.tallasDisponibles[0] ?? "M"}`,
          descripcion: a.descripcion,
          color: a.color,
          talla: a.tallasDisponibles[0] ?? null,
          piezas: 4,
          genero: null,
          candidatos: [a],
          elegido: a.modelo,
          dudas: [],
        },
        {
          id: "r2",
          textoOriginal: "6 piezas talla CH (sin modelo)",
          descripcion: b[0]!.descripcion,
          color: null,
          talla: "CH",
          piezas: 6,
          genero: null,
          candidatos: b,
          elegido: null,
          dudas: ["No dice el modelo: hay varias camisas que encajan."],
        },
      ],
    };
  });
