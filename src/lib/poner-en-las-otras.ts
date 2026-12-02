import { bordadosDe, type Eleccion, type Partida } from "@/lib/calculo";
import {
  esGorra,
  huellaDelJuego,
  juegoDe,
  marcarBordadoEn,
  personalizadaAMano,
  replicarBordado,
  type BordadoReplicado,
} from "@/lib/bordado-para-todas";

/* «PONER EN LAS OTRAS N PRENDAS» · el atajo del ESTUDIO (v46, 2026-12-01).
 *
 * En un pedido industrial (filipina + overol + camisa) el mismo logotipo va en
 * todas; hasta hoy sólo se copiaba desde la revisión con el interruptor
 * «Aplicar logotipo a todas las familias», que una colaboradora nueva no
 * descubre. Este atajo NO trae lógica propia de copia: hace EXACTAMENTE lo que
 * hace el interruptor (`InterruptorTodasLasFamilias` → `aplicarBordadoATodas`
 * con `todasLasPrendas` + `respetarPropias`): marca todas, y `replicarBordado`
 * traduce por equivalencia (`traducirBordadoAPrenda`) a cada prenda. Una
 * prenda con personalización propia no se pisa; una gorra no recibe. */

const disenoDe = (e: Eleccion) => (e.logo ? `logo:${e.logo}` : `texto:${e.texto.texto.trim()}`);

/** Los diseños de la partida en tallas con piezas (igual que el interruptor). */
function disenosDe(p: Partida): string {
  const conPiezas = { ...p, renglones: p.renglones.filter((r) => r.cantidad > 0) };
  return [...new Set(bordadosDe(conPiezas).map(disenoDe))].join("|");
}

/** ¿El origen ya tiene un logotipo PUESTO (con posición)? */
export function tieneLogotipoPuesto(p: Partida): boolean {
  return bordadosDe(p).some((e) => e.modo === "imagen" && !!e.logo && !e.sinPosicion);
}

/** Las prendas que recibirían el logotipo de `origenId`: las demás con piezas,
 *  sin personalización propia, que no son gorra y que aún no lo llevan. */
export function prendasParaPoner(partidas: readonly Partida[], origenId: string): Partida[] {
  const origen = partidas.find((p) => p.id === origenId);
  if (!origen || !tieneLogotipoPuesto(origen) || !juegoDe(origen)) return [];
  const diseno = disenosDe(origen);
  const huella = huellaDelJuego(origen);
  return partidas.filter(
    (p) =>
      p.id !== origenId &&
      p.renglones.some((r) => r.cantidad > 0) &&
      !esGorra(p) &&
      !personalizadaAMano(p) &&
      disenosDe(p) !== diseno &&
      /* Ya se intentó con este mismo juego y no tuvo equivalente: su línea
       * «ponlo a mano» ya se dijo; no se vuelve a ofrecer. */
      p.aplicada?.deHuella !== huella,
  );
}

/** La MISMA escritura que el interruptor de la revisión, en puro. */
export function ponerEnLasOtras(partidas: readonly Partida[], origenId: string): BordadoReplicado {
  return replicarBordado(
    partidas.map((p) => marcarBordadoEn(p, true)),
    origenId,
    { soloVacias: false, respetarPropias: true },
  );
}

const nombreDe = (p: Partida) => p.descripcion || p.modelo;

/** Una línea por lo que no se pudo poner, para hacerlo a mano. No bloquea.
 *  «OVEROL … no tiene Pecho izquierdo: ponlo a mano». */
export function loQueFaltaPonerAMano(
  despues: readonly Partida[],
  destinos: readonly string[],
): { partidaId: string; linea: string }[] {
  return despues
    .filter((p) => destinos.includes(p.id))
    .flatMap((p) =>
      (p.noAplicado ?? [])
        .filter((x) => !(x as { ajuste?: true }).ajuste && x.motivo !== "es gorra")
        .map((x) => ({
          partidaId: p.id,
          linea: x.posicion
            ? `${nombreDe(p)} no tiene ${x.posicion}: ponlo a mano`
            : `${nombreDe(p)} no lleva el logotipo (${x.motivo}): ponlo a mano`,
        })),
    );
}
