import { bordadosDeRenglon, type Eleccion, type Partida } from "@/lib/calculo";
import { fotoDe } from "@/lib/fotos";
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
  /** `partida \0 sku \0 posición`, la misma llave de las huellas de la firma. */
  llave: string;
  /** La huella de la vista previa que se enseña: si cambia, ya no es lo visto. */
  huella: string;
};

/** Las elecciones sin generar cuyo diseño el cliente ya vio generado en otra. */
export function copiasConArteYaVisto(partidas: readonly Partida[]): CopiaYaVista[] {
  const vistos = new Set<string>();
  for (const p of partidas)
    for (const r of p.renglones)
      if (r.cantidad > 0)
        for (const e of bordadosDeRenglon(r)) if (e.generado) vistos.add(disenoDe(e));
  if (vistos.size === 0) return [];
  const out: CopiaYaVista[] = [];
  for (const p of partidas)
    for (const r of p.renglones) {
      if (r.cantidad <= 0) continue;
      for (const [posicion, e] of Object.entries(r.elecciones)) {
        if (e.generado || !eleccionCuenta(e)) continue;
        if (!vistos.has(disenoDe(e))) continue;
        out.push({
          partida: p.id,
          sku: r.sku,
          posicion,
          llave: llaveDeEleccion(p.id, r.sku, posicion),
          huella: huellaDeBordado(e, posicion).preview,
        });
      }
    }
  return out;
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
      for (const [posicion, e] of Object.entries(r.elecciones)) {
        const llave = llaveDeEleccion(p.id, r.sku, posicion);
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
  return partidas.filter((p) =>
    p.renglones.some(
      (r) =>
        r.cantidad > 0 &&
        Object.entries(r.elecciones).some(
          ([pos, e]) =>
            !e.generado && eleccionCuenta(e) && !solas.has(llaveDeEleccion(p.id, r.sku, pos)),
        ),
    ),
  );
}
