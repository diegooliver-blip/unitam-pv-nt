import type { Partida } from "@/lib/calculo";
import { esGorra, marcarBordadoEn } from "@/lib/bordado-para-todas";
import {
  aplicarPersonalizacionEn,
  esHeredada,
  personalizacionDe,
  personalizacionesDelPedido,
  personalizadaAMano,
  type Personalizacion,
} from "@/lib/personalizaciones-del-pedido";

/* LA PRENDA DEL ESTUDIO Y SU PERSONALIZACIÓN (orden de Diego, 2026-12-14) · puro.
 *
 * «Dentro del estudio de bordado, una lista desplegable para seleccionar alguna
 * prenda y poder ir personalizando específicamente esa, con la personalización
 * 1 o 2 o 3 o 4… para que al final no tengan que estar personalizando hasta la
 * hoja del pedido.»
 *
 * NO HAY UN SEGUNDO MODELO. Una personalización sigue siendo lo que ya era
 * (`personalizaciones-del-pedido.ts`): el juego de una prenda personalizada A
 * MANO, numerado por aparición; una prenda que lo recibió por «aplicar» lo
 * lleva HEREDADO (`Partida.aplicada`). Aquí sólo se decide, para UNA prenda:
 *
 *   · «igual que la Personalización N»  → `igualarPersonalizacion` (el mismo
 *     `aplicarPersonalizacionEn` de la hoja, con sus reglas de familia), y
 *   · «su propia personalización»       → `empezarPersonalizacionPropia`: la
 *     prenda suelta lo heredado y queda lista para recibir lo suyo en el
 *     estudio; en cuanto se le pone un juego distinto, el modelo de siempre la
 *     numera sola (2, 3, 4…).
 *
 * NO CAMBIA NINGÚN MONTO: los cargos salen de las elecciones que quedan. */

export type EstadoDePersonalizacion =
  /** Personalizada a mano: su juego es la Personalización `numero`. */
  | { tipo: "propia"; numero: number }
  /** La lleva heredada de otra prenda («igual que las demás»). */
  | { tipo: "igual"; numero: number }
  /** Sin bordado todavía (o con uno heredado que ya no es de ninguna). */
  | { tipo: "sin" };

export type PrendaDelEstudio = {
  id: string;
  modelo: string;
  /** «Camisa Oxford · Azul». */
  titulo: string;
  piezas: number;
  estado: EstadoDePersonalizacion;
  /** «Personalización 2», «Igual que la Personalización 1», «Sin personalización». */
  etiqueta: string;
};

export type OpcionDePersonalizacion =
  | { tipo: "igual"; numero: number; origenId: string; actual: boolean; rotulo: string }
  | { tipo: "propia"; numero: number; actual: boolean; rotulo: string };

const piezasDe = (p: Partida): number => p.renglones.reduce((s, r) => s + r.cantidad, 0);

export function estadoDe(p: Partida, lista: readonly Personalizacion[]): EstadoDePersonalizacion {
  const per = personalizacionDe(p, lista);
  if (!per) return { tipo: "sin" };
  return personalizadaAMano(p)
    ? { tipo: "propia", numero: per.numero }
    : { tipo: "igual", numero: per.numero };
}

export function etiquetaDe(e: EstadoDePersonalizacion): string {
  if (e.tipo === "propia") return `Personalización ${e.numero}`;
  if (e.tipo === "igual") return `Igual que la Personalización ${e.numero}`;
  return "Sin personalización";
}

/** Las prendas que ofrece la lista del estudio: las que tienen piezas (y la
 *  que se está viendo, aunque se haya quedado en cero). */
export function prendasDelEstudio(
  partidas: readonly Partida[],
  activaId?: string,
): PrendaDelEstudio[] {
  const lista = personalizacionesDelPedido(partidas);
  return partidas
    .filter((p) => p.id === activaId || piezasDe(p) > 0)
    .map((p) => {
      const estado = estadoDe(p, lista);
      return {
        id: p.id,
        modelo: p.modelo,
        titulo: [p.descripcion || p.modelo, p.color].filter(Boolean).join(" · "),
        piezas: piezasDe(p),
        estado,
        etiqueta: etiquetaDe(estado),
      };
    });
}

/** El número que tomará la siguiente personalización nueva del pedido. */
export function siguienteNumero(partidas: readonly Partida[]): number {
  return personalizacionesDelPedido(partidas).length + 1;
}

/** Lo que se puede decidir para ESA prenda: seguir igual que una de las
 *  personalizaciones del pedido, o tener la suya. Una gorra no recibe nada de
 *  «aplicar» (DEFINIDO 2026-10-23): sólo puede tener la suya. */
export function opcionesDePersonalizacion(
  partidas: readonly Partida[],
  partidaId: string,
): OpcionDePersonalizacion[] {
  const p = partidas.find((x) => x.id === partidaId);
  if (!p) return [];
  const lista = personalizacionesDelPedido(partidas);
  const estado = estadoDe(p, lista);
  const iguales: OpcionDePersonalizacion[] = esGorra(p)
    ? []
    : lista
        /* La que sólo vive en esta misma prenda ES la suya, no una «igual que». */
        .filter((per) => per.partidas.some((id) => id !== partidaId))
        .map((per) => ({
          tipo: "igual" as const,
          numero: per.numero,
          origenId: per.partidas.find((id) => id !== partidaId)!,
          actual: estado.tipo !== "sin" && estado.numero === per.numero && estado.tipo === "igual",
          rotulo: `Igual que la Personalización ${per.numero}`,
        }));
  const propia: OpcionDePersonalizacion =
    estado.tipo === "propia"
      ? {
          tipo: "propia",
          numero: estado.numero,
          actual: true,
          rotulo: `Su propia personalización (Personalización ${estado.numero})`,
        }
      : {
          tipo: "propia",
          numero: lista.length + 1,
          /* Sin bordado ya está lista para recibir la suya. */
          actual: estado.tipo === "sin" && p.llevaBordado === true && !p.aplicada,
          rotulo: `Su propia personalización (nueva: Personalización ${lista.length + 1})`,
        };
  return [...iguales, propia];
}

const sinMarcaDeAplicada = (p: Partida): Partida => {
  const { aplicada: _a, noAplicado: _n, ...resto } = p;
  return resto;
};

/** Las prendas que heredaban de `origenId` cuando éste deja su juego: la
 *  primera se queda con él como propio y las demás pasan a heredar de ella.
 *  Así ninguna personalización desaparece del pedido porque su prenda de
 *  origen cambió de bando. */
function relevarOrigen(partidas: readonly Partida[], origenId: string): Partida[] {
  const herederas = partidas.filter(
    (p) => p.id !== origenId && esHeredada(p) && p.aplicada!.origenId === origenId,
  );
  const relevo = herederas[0];
  if (!relevo) return [...partidas];
  return partidas.map((p) =>
    p.id === relevo.id
      ? sinMarcaDeAplicada(p)
      : herederas.includes(p)
        ? { ...p, aplicada: { ...p.aplicada!, origenId: relevo.id } }
        : p,
  );
}

/** «Igual que la Personalización N»: la prenda toma el juego de `origenId` con
 *  las reglas de familia de siempre. Si llevaba el suyo, se SUSTITUYE (la
 *  pantalla pregunta antes); si otras heredaban de ella, no lo pierden. */
export function igualarPersonalizacion(
  partidas: readonly Partida[],
  partidaId: string,
  origenId: string,
): Partida[] {
  const destino = partidas.find((p) => p.id === partidaId);
  const origen = partidas.find((p) => p.id === origenId);
  if (!destino || !origen || partidaId === origenId) return [...partidas];
  if (esGorra(destino) || !personalizadaAMano(origen)) return [...partidas];
  let base = [...partidas];
  if (personalizadaAMano(destino)) {
    base = relevarOrigen(base, partidaId).map((p) =>
      p.id === partidaId ? sinMarcaDeAplicada(marcarBordadoEn(p, false)) : p,
    );
  }
  return aplicarPersonalizacionEn(base, partidaId, origenId);
}

/** «Su propia personalización»: la prenda deja lo heredado y queda marcada
 *  para bordar, vacía, lista para lo suyo. Una que ya lleva la suya no se toca. */
export function empezarPersonalizacionPropia(
  partidas: readonly Partida[],
  partidaId: string,
): Partida[] {
  const destino = partidas.find((p) => p.id === partidaId);
  if (!destino || personalizadaAMano(destino)) return [...partidas];
  return partidas.map((p) =>
    p.id === partidaId
      ? { ...sinMarcaDeAplicada(esHeredada(p) ? marcarBordadoEn(p, false) : p), llevaBordado: true }
      : p,
  );
}

/** ¿Elegir esa opción sustituye un juego que la prenda lleva A MANO? (La
 *  pantalla lo pregunta antes: nada se borra en silencio.) */
export function sustituyeLoPropio(partidas: readonly Partida[], partidaId: string): boolean {
  const p = partidas.find((x) => x.id === partidaId);
  if (!p || !personalizadaAMano(p)) return false;
  /* Si otra prenda lo hereda, `relevarOrigen` se lo deja como propio: no se
   * pierde nada y la pregunta («ninguna otra prenda la tiene») sería falsa. */
  if (
    partidas.some((x) => x.id !== partidaId && esHeredada(x) && x.aplicada!.origenId === partidaId)
  )
    return false;
  /* Si otra prenda lleva el mismo juego a mano, no se pierde nada. */
  const per = personalizacionDe(p, personalizacionesDelPedido(partidas));
  return !per || per.partidas.length < 2;
}

/* ── LA INTENCIÓN DEL CARRITO («Tamaño e hilos», `intencion-del-estudio.ts`) ── */

/** La posición del logotipo que la intención del carrito debe abrir: la
 *  primera con logotipo YA PUESTO en esa talla. null = no hay logotipo puesto
 *  (el estudio abre como siempre). */
export function claveDelLogotipoPuesto(
  elecciones: Readonly<
    Record<string, { modo: string; logo: string; sinPosicion?: boolean | undefined } | undefined>
  >,
): string | null {
  for (const [clave, e] of Object.entries(elecciones))
    if (e && e.modo === "imagen" && e.logo && !e.sinPosicion) return clave;
  return null;
}
