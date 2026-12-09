import type { Partida } from "@/lib/calculo";
import type { EntradaDeBordado } from "@/lib/evidencia-preview";
import { nombreDeLogo } from "@/lib/logos-norte-url";
import { juegosDe, tieneGrupos } from "@/lib/personalizacion/grupos-de-piezas";

/* LA LISTA DE BORDADOS QUE SE FIRMA · puro (sale de `useEvidenciaFirma`).
 *
 * GRUPOS DE PIEZAS (orden de Diego, 2026-12-09): lo firmado lista TODOS los
 * grupos de cada talla —el que se edita y los apartados—, cada bordado con el
 * grupo al que pertenece y SUS piezas. Antes sólo entraba el grupo activo
 * (`r.elecciones`): el cliente firmaba sin que constaran los demás, y cambiar un
 * grupo apartado no tiraba la firma.
 *
 * Una talla SIN grupos sale exactamente como antes (sin `grupo` ni `piezas`):
 * el `params.json` y su hash de un pedido sin grupos no cambian.
 * La fijan `evals/datos/reglas-grupos-en-la-firma.ts`. */
export function bordadosParaFirmarDe(partidas: readonly Partida[]): EntradaDeBordado[] {
  return partidas.flatMap((p) =>
    p.renglones
      .filter((r) => r.cantidad > 0)
      .flatMap((r) => {
        const conGrupos = tieneGrupos(r);
        return juegosDe(r).flatMap((j) =>
          Object.entries(j.elecciones)
            .filter(([, el]) => el.logo || el.texto.texto.trim())
            .map(([posicion, el]) => ({
              partida: p.id,
              sku: r.sku,
              talla: r.talla,
              posicion,
              logo: el.logo,
              tipo: el.tipo,
              tamano: el.arte?.claveTamano ?? "",
              anchoMm: el.arte?.anchoCm != null ? el.arte.anchoCm * 10 : null,
              altoMm: el.arte?.altoCm != null ? el.arte.altoCm * 10 : null,
              hilos: [],
              ...(el.nota ? { nota: el.nota } : {}),
              logoNombre: nombreDeLogo(el.logo, el.logoNombre, "Arte del cliente"),
              ...(conGrupos ? { grupo: j.id, piezas: j.cantidad } : {}),
            })),
        );
      }),
  );
}
