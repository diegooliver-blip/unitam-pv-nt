import { bordadosDeRenglon, type Eleccion, type Partida } from "@/lib/calculo";
import { fotoDe } from "@/lib/fotos";
import {
  conTodosLosJuegos,
  juegosDe,
  renglonesPorGrupo,
} from "@/lib/personalizacion/grupos-de-piezas";
import { eleccionCuenta, huellaDeBordado, llaveDeEleccion } from "@/lib/evidencia-preview";

/* LAS COPIAS DE UN ARTE QUE EL CLIENTE YA VIO · puro (Diego, 2026-10-16).
 *
 * «Falta en Firma: hay 3 bordados sin generar / por verificar … Tócalo para
 * generarlo» y el toque lo mandaba a volver a analizar el MISMO logotipo que
 * ya había subido, editado y generado. La alarma no era falsa del todo: tras
 * «Aplicar logotipo a todas las familias», la copia en otra familia nace con
 * `generado: false` cuando su posición se traduce a la equivalente del ERP de
 * esa prenda o su medida se ajusta para caber (`replicarBordado`,
 * `bordado-para-todas.ts`). Lo que el cliente no vio es ESA prenda con el
 * logotipo en ESE sitio; el arte sí lo vio.
 *
 * Así que la plataforma lo resuelve sola: el resumen pinta la vista previa de
 * esas copias con el arte ya procesado (`BordadoCompuesto`, la misma
 * composición del estudio; nada se vuelve a analizar ni a recortar) y, ya
 * pintada en pantalla, las marca generadas. La firma amarra después las
 * huellas de TODAS las partidas (`huellasDelPedido`), éstas incluidas: lo que
 * se mostró en el resumen es lo que se firma.
 *
 * Sólo califica una copia cuyo DISEÑO (logotipo o texto, imagen, fondo e
 * hilos: la huella de la vista previa sin posición ni medida) ya está generado
 * en otra elección del pedido. Un arte que nadie ha generado sigue siendo un
 * pendiente real y la alarma lo sigue diciendo. */

/** El diseño de una elección, sin dónde ni a qué medida va. */
export function disenoDe(el: Eleccion): string {
  const { preview } = huellaDeBordado(el, "");
  const v = JSON.parse(preview) as Record<string, unknown>;
  for (const k of [
    "posicion",
    "tamano",
    "claveTamano",
    "anchoMm",
    "altoMm",
    "aro",
    "posicionAjuste",
  ])
    delete v[k];
  return JSON.stringify(v);
}

export type CopiaYaVista = {
  partida: string;
  sku: string;
  posicion: string;
  /** `partida \0 sku \0 posición`, la misma llave de las huellas de la firma
   *  (con grupos de piezas, `sku#g2`… para los que no son el base). */
  llave: string;
  /** Sólo cuando la copia vive en un grupo APARTADO de la talla: `setEleccion`
   *  no llega ahí; se marca con `conCopiasGeneradas`. */
  apartado?: true;
  /** La huella de la vista previa que se enseña: si cambia, ya no es lo visto. */
  huella: string;
};

/** Los diseños ya generados en el pedido, en CUALQUIER grupo de piezas de la
 *  talla (2026-12-09): lo que el cliente vio en un grupo apartado también lo
 *  vio. Sin grupos: los renglones de siempre. */
export function disenosYaVistos(partidas: readonly Partida[]): Set<string> {
  const vistos = new Set<string>();
  for (const p of partidas)
    for (const r of renglonesPorGrupo(p.renglones))
      if (r.cantidad > 0)
        for (const e of bordadosDeRenglon(r)) if (e.generado) vistos.add(disenoDe(e));
  return vistos;
}

/** Las elecciones sin generar cuyo diseño el cliente ya vio generado en otra. */
export function copiasConArteYaVisto(partidas: readonly Partida[]): CopiaYaVista[] {
  const vistos = disenosYaVistos(partidas);
  if (vistos.size === 0) return [];
  const out: CopiaYaVista[] = [];
  /* TODOS los juegos de la talla (2026-12-09): la copia sin generar de un grupo
   * APARTADO se marca y se cuenta igual que la del activo (`apartado: true`
   * avisa a quien la marca que `setEleccion` no llega ahí). */
  for (const p of partidas)
    for (const r of p.renglones) {
      if (r.cantidad <= 0) continue;
      for (const j of juegosDe(r))
        for (const [posicion, e] of Object.entries(j.elecciones)) {
          if (e.generado || !eleccionCuenta(e)) continue;
          if (!vistos.has(disenoDe(e))) continue;
          out.push({
            partida: p.id,
            sku: r.sku,
            posicion,
            llave: llaveDeEleccion(p.id, j.llave, posicion),
            huella: huellaDeBordado(e, posicion).preview,
            ...(j.activo ? {} : { apartado: true as const }),
          });
        }
    }
  return out;
}

/** La partida con esas copias marcadas generadas, en CUALQUIER juego de la
 *  talla (el activo y los apartados). Sin copias suyas, la misma partida. */
export function conCopiasGeneradas(p: Partida, copias: readonly CopiaYaVista[]): Partida {
  const llaves = new Set(copias.filter((c) => c.partida === p.id).map((c) => c.llave));
  if (llaves.size === 0) return p;
  let toco = false;
  const renglones = p.renglones.map((r) =>
    conTodosLosJuegos(r, (juego, llave) => {
      const marcar = (pos: string, e: Eleccion) =>
        !e.generado && llaves.has(llaveDeEleccion(p.id, llave, pos));
      if (!Object.entries(juego).some(([pos, e]) => marcar(pos, e))) return juego;
      toco = true;
      return Object.fromEntries(
        Object.entries(juego).map(([pos, e]) => [pos, marcar(pos, e) ? { ...e, generado: true } : e]),
      );
    }),
  );
  return toco ? { ...p, renglones } : p;
}

/* LO QUE YA SE ENSEÑÓ EN EL RESUMEN. La vista previa sigue a la vista
 * mientras su huella no cambie, aunque el resumen se vuelva a montar: el
 * cliente debe poder seguir viendo lo que va a firmar. Estado de módulo, como
 * el sub-paso del cierre (`resolver-alarma.ts`): una sola pantalla. */
const mostradas = new Map<string, string>();
export function recordarMostrada(c: Pick<CopiaYaVista, "llave" | "huella">): void {
  mostradas.set(c.llave, c.huella);
}
/** Las elecciones que el resumen enseñó y siguen idénticas a lo enseñado. */
export function copiasMostradasVigentes(partidas: readonly Partida[]): CopiaYaVista[] {
  const out: CopiaYaVista[] = [];
  for (const p of partidas)
    for (const r of p.renglones) {
      if (r.cantidad <= 0) continue;
      for (const j of juegosDe(r))
        for (const [posicion, e] of Object.entries(j.elecciones)) {
          const llave = llaveDeEleccion(p.id, j.llave, posicion);
          const vista = mostradas.get(llave);
          if (!vista || !e.generado) continue;
          const huella = huellaDeBordado(e, posicion).preview;
          if (huella === vista) out.push({ partida: p.id, sku: r.sku, posicion, llave, huella });
        }
    }
  return out;
}
/** Para las pruebas: olvidar lo enseñado. */
export function olvidarMostradas(): void {
  mostradas.clear();
}

/** Las copias que el resumen resuelve solo: arte ya visto y prenda con foto
 *  para enseñarla. */
export function copiasQueSeGeneranSolas(partidas: readonly Partida[]): CopiaYaVista[] {
  return copiasConArteYaVisto(partidas).filter((c) => {
    const p = partidas.find((x) => x.id === c.partida);
    return !!p && !!fotoDe(p.modelo);
  });
}

/** Las partidas con un bordado sin generar que la plataforma NO puede
 *  resolver sola: su arte nadie lo ha generado. Ésas sí van al estudio. */
export function partidasConPendienteReal(partidas: readonly Partida[]): Partida[] {
  const solas = new Set(copiasQueSeGeneranSolas(partidas).map((c) => c.llave));
  /* Grupos de piezas (2026-12-09): cada juego de la talla, con la misma regla
   * (el activo y los apartados): pendiente real si no se resuelve sola. */
  return partidas.filter((p) =>
    p.renglones.some(
      (r) =>
        r.cantidad > 0 &&
        juegosDe(r).some((j) =>
          Object.entries(j.elecciones).some(
            ([pos, e]) =>
              !e.generado && eleccionCuenta(e) && !solas.has(llaveDeEleccion(p.id, j.llave, pos)),
          ),
        ),
    ),
  );
}
