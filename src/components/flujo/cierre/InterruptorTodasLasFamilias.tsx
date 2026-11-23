import { useState } from "react";
import { usePedido } from "@/lib/pedido-erp";
import { bordadosDe, type Eleccion, type Partida } from "@/lib/calculo";
import {
  esGorra,
  llevaBordado,
  origenDelBordado,
  personalizadaAMano,
  tieneBordadoDefinido,
} from "@/lib/bordado-para-todas";
import { personalizacionesDelPedido } from "@/lib/personalizaciones-del-pedido";

/* «APLICAR LOGOTIPO A TODAS LAS FAMILIAS» · el interruptor del cierre.
 *
 * No trae lógica propia de copia: UN TOQUE APLICA (Diego, 2026-10-20: «quita
 * la doble verificación; si le pico, que se aplique a todas y correctamente,
 * y rápido»). Llama a `aplicarBordadoATodas` del store, que usa
 * `replicarBordado` (`bordado-para-todas.ts`) y escribe el pedido en UNA sola
 * actualización (un render, sin cascada). Desde el 2026-10-14 cada prenda de
 * otra familia recibe las posiciones EQUIVALENTES de su propio catálogo del
 * ERP (`reglas/posiciones-por-familia.md`); lo que no tiene equivalencia o no
 * cabe queda «elige posición» con su motivo, nunca a ciegas.
 *
 * Ya no hay plan previo que aceptar: lo que antes decía el plan
 * («Gorras: Frente lado izquierdo», «…: elige posición») se enseña DESPUÉS,
 * como resultado, en un espacio reservado bajo el interruptor y sin bloquear
 * nada.
 *
 * APAGAR quita solo lo que puso el interruptor: al encender se guarda cómo
 * estaba cada prenda (salvo el origen) y al apagar se le devuelve ese juego.
 * Quitar bordados tira la firma (`marcarBordado(id, false)`), igual que
 * cualquier otro cambio de bordado. React agrupa esas escrituras del mismo
 * toque en un solo render.
 *
 * El estado del interruptor NO es un booleano guardado: se lee del pedido.
 * Está encendido si todas las prendas llevan bordado con el mismo diseño que
 * el origen. Así refleja lo que de verdad va a bordarse.
 *
 * PERSONALIZACIÓN 1 (Diego, 2026-10-23): el interruptor aplica la primera
 * personalización del pedido a todas las prendas que NO tienen una propia
 * (`respetarPropias`); una prenda personalizada a mano con otros logos es la
 * Personalización 2 y no se pisa. Después, cada ficha de la hoja puede cambiar
 * a otra personalización con sus botones (`PersonalizacionesDeLaPrenda`).
 *
 * Ninguno de los 6 toques se toca: no consiente, no genera, no firma.
 *
 * SIN VISTAS PREVIAS (Diego, 2026-10-19): al aplicar, las copias quedan en la
 * ficha de cada prenda y las de un arte ya generado se marcan generadas solas
 * (`useCopiasYaVistas`, en `FaltaPorGenerar` del mismo resumen), sin pintar
 * «Así queda el mismo logotipo en las demás prendas». */

type Foto = {
  llevaBordado: Partida["llevaBordado"];
  aplicada: Partida["aplicada"];
  noAplicado: Partida["noAplicado"];
  elecciones: Record<string, Record<string, Eleccion>>;
};
type Memoria = { fotos: Record<string, Foto>; sinPosicion: string[] };

/* Sobrevive a ir al estudio y volver (el cierre se desmonta). */
let memoriaDelInterruptor: Memoria | null = null;

const disenoDe = (e: Eleccion) => (e.logo ? `logo:${e.logo}` : `texto:${e.texto.texto.trim()}`);

/** Los diseños distintos que lleva la partida, en tallas con piezas. */
function disenosDe(p: Partida): Set<string> {
  const conPiezas = { ...p, renglones: p.renglones.filter((r) => r.cantidad > 0) };
  return new Set(bordadosDe(conPiezas).map(disenoDe));
}

export function InterruptorTodasLasFamilias() {
  const { partidas, folio, aplicarBordadoATodas, marcarBordado, actualizarPartida } = usePedido();
  const [memoria, setMemoriaLocal] = useState<Memoria | null>(memoriaDelInterruptor);
  const setMemoria = (m: Memoria | null) => {
    memoriaDelInterruptor = m;
    setMemoriaLocal(m);
  };

  const primera = personalizacionesDelPedido(partidas)[0];
  const origen =
    (primera && partidas.find((p) => p.id === primera.origenId)) || origenDelBordado(partidas);
  /* A TODAS LAS PRENDAS DEL CARRITO, no solo a las marcadas: basta con que
   * haya un bordado ya hecho y otra prenda en el pedido. */
  if (folio || !origen || partidas.length < 2) return null;

  const disenoOrigen = [...disenosDe(origen)].join("|");
  const sinPosicion = new Set(memoria?.sinPosicion ?? []);
  const encendido = partidas
    .filter((p) => !sinPosicion.has(p.id))
    /* Las personalizadas a mano (otra personalización) no cuentan. */
    .filter((p) => p.id === origen.id || !personalizadaAMano(p))
    .every((p) =>
      /* 2026-10-23 · Una gorra nunca recibe: cuenta como aplicada cuando su
       * ficha ya dice «es gorra» (`replicarBordado`). */
      p.id !== origen.id && esGorra(p)
        ? (p.noAplicado ?? []).some((x) => x.motivo === "es gorra")
        : llevaBordado(p) && [...disenosDe(p)].join("|") === disenoOrigen,
    );

  const encender = () => {
    const fotos: Record<string, Foto> = {};
    for (const p of partidas) {
      if (p.id === origen.id) continue;
      fotos[p.id] = {
        llevaBordado: p.llevaBordado,
        aplicada: p.aplicada,
        noAplicado: p.noAplicado,
        elecciones: Object.fromEntries(p.renglones.map((r) => [r.sku, r.elecciones])),
      };
    }
    const r = aplicarBordadoATodas(origen.id, {
      todasLasPrendas: true,
      respetarPropias: true,
    });
    /* Las «para revisar» no cuentan para decir si el interruptor está encendido. */
    setMemoria({
      fotos,
      sinPosicion: (r ?? []).flatMap((x) => (x.revisar ?? []).map((v) => v.partidaId)),
    });
  };

  const apagar = () => {
    /* Sin memoria (lo aplicó «Ver desglose y firmar», o se llegó así): apagar
     * deja el bordado solo en la prenda original y lo quita de las demás. */
    if (!memoria) {
      for (const p of partidas)
        if (p.id !== origen.id && llevaBordado(p) && !personalizadaAMano(p))
          marcarBordado(p.id, false);
      return;
    }
    for (const [id, foto] of Object.entries(memoria.fotos)) {
      const p = partidas.find((x) => x.id === id);
      if (!p) continue;
      /* Tira la firma y limpia; luego se devuelve el juego que tenía. */
      marcarBordado(id, false);
      const renglones = p.renglones.map((r) => ({
        ...r,
        elecciones: foto.elecciones[r.sku] ?? {},
      }));
      actualizarPartida(id, {
        /* Sin marca guardada, lleva bordado si lo que se le devuelve lo trae:
         * desde el 2026-11-23 el carrito no marca prendas, así que una lisa
         * vuelve lisa y no «Falta definir el bordado». */
        llevaBordado: foto.llevaBordado ?? tieneBordadoDefinido({ ...p, renglones }),
        ...(foto.aplicada ? { aplicada: foto.aplicada } : {}),
        ...(foto.noAplicado ? { noAplicado: foto.noAplicado } : {}),
        renglones,
      });
    }
    setMemoria(null);
  };

  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <button
        type="button"
        role="switch"
        aria-checked={encendido}
        onClick={encendido ? apagar : encender}
        data-testid="interruptor-todas-las-familias"
        className="touch press inline-flex min-h-11 items-center gap-2.5 rounded-xl border border-border bg-card px-3 text-xs font-bold text-foreground disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span
          aria-hidden
          className={`relative inline-flex h-6 w-10 shrink-0 rounded-full transition-colors ${
            encendido ? "bg-primary" : "bg-muted"
          }`}
        >
          <span
            className={`absolute top-0.5 size-5 rounded-full bg-card shadow-sm transition-transform ${
              encendido ? "translate-x-[18px]" : "translate-x-0.5"
            }`}
          />
        </span>
        Aplicar logotipo a todas las familias
      </button>
      {/* 2026-10-23 (Diego): bajo el interruptor ya no sale texto. Lo que no
       * se aplicó, o se ajustó, en cada prenda sale en SU ficha, en rojo
       * pequeño (`restriccionesPorPrenda`, `bordado-para-todas.ts`). */}
    </div>
  );
}
