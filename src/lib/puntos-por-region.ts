import type { PosicionDelErp, VistaDelErp } from "@/lib/erp/contrato-bridge";
import { TOP_POR_GRUPO_Y_REGION, TOP_POR_TIPO_Y_REGION } from "@/lib/erp/top-posiciones.generado";
import { esPosicionDeTexto } from "@/lib/erp/textos-bordados";

/* UN PUNTO VERDE POR REGIÓN DEL ERP (Diego, 2026-11-24: «GRUPO, TIPO y VISTAS
 * definen cuántos puntos verdes muestra cada prenda; no todas tienen la misma
 * cantidad»). Puro: no toca pantalla.
 *
 * LA REGLA DEL NT (`UscImagenPrendaPosicion.cs:247-372`, rama pedido):
 *  · GRUPO (`Id_Clase`) decide qué regiones dibuja cada vista
 *    (`pvuRegionPrenda` por `vista_nombre` + `Id_Clase`).
 *  · TIPO (`Id_TipoPrenda`) cuelga las posiciones de cada región
 *    (`spu_RegionesPrendaPosic_Sel`).
 *  · Logo / texto (:295-309): con texto sólo quedan las posiciones cuya
 *    descripción dice «TEXTO»; con logotipo, se excluyen ésas.
 *  · Medida (:311-321): sólo las que caben en la talla.
 *  · Si a la región no le sobrevive ninguna, el punto NO se dibuja (:355-357).
 * Sin fundir familias: bolsa ≠ pecho, puño ≠ manga (antes `FAMILIA_DE`).
 *
 * Medido en vivo (bordado plano), puntos logo / texto por vista:
 * camisa 13 frente 12/11, espalda 3/3 · polo 7 frente 11/6, espalda 3/1 ·
 * chamarra 38 frente 4/3, espalda 3/1 · gorra 29 3/3 + 1/1 ×3 · pantalón 61
 * frente 4/3, espalda 5/2 · mandil 44 frente 5/0. Eval:
 * `evals/datos/reglas-puntos-por-region.ts`. */

export type ModoDelPunto = "logo" | "texto";

export type VistaConRegiones = {
  vista: Pick<VistaDelErp, "descripcion" | "archivo">;
  datos: {
    regiones: readonly { idRegion: number; nombre: string }[];
    posiciones: readonly PosicionDelErp[];
  };
};

export type PuntoDeRegion = {
  /** `NombreArchivoVista` (`vista_frente_camisa`). */
  vista: string;
  atras: boolean;
  idRegion: number;
  /** El nombre como lo da el ERP, sin espacios de sobra. */
  region: string;
  /** Las posiciones que le sobreviven a los filtros, en el orden del SP. */
  posiciones: PosicionDelErp[];
};

const clave = (p: Pick<PosicionDelErp, "lin" | "subLin" | "clave">) =>
  `${p.lin.trim()}${p.subLin.trim()}${p.clave.trim()}`;

const normal = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

export const esVistaAtras = (v: Pick<VistaDelErp, "descripcion" | "archivo">) =>
  /ESPALDA|TRASER|ATRAS/.test(normal(`${v.descripcion} ${v.archivo}`));

/** ¿La posición sirve para lo que se asigna? (`UscImagenPrendaPosicion.cs:295-309`). */
export const sirvePara = (modo: ModoDelPunto, descripcion: string): boolean =>
  modo === "texto" ? esPosicionDeTexto(descripcion) : !esPosicionDeTexto(descripcion);

/** Los puntos de la prenda: uno por región de cada vista a la que le queda
 *  ≥1 posición tras los filtros. `deLaTecnica` filtra por sublínea (impreso
 *  05, vinil 09, bordado el resto); `cabe` por medida en la talla; `deBaja`
 *  quita claves dadas de baja para el modelo. */
export function puntosPorRegion(
  vistas: readonly VistaConRegiones[],
  modo: ModoDelPunto,
  opciones: {
    deLaTecnica?: ((sublinea: string) => boolean) | null;
    cabe?: ((clave: string) => boolean) | null;
    deBaja?: ReadonlySet<string>;
  } = {},
): PuntoDeRegion[] {
  const puntos: PuntoDeRegion[] = [];
  for (const v of vistas) {
    const vistos = new Set<number>();
    for (const r of v.datos.regiones) {
      if (vistos.has(r.idRegion)) continue;
      vistos.add(r.idRegion);
      const ya = new Set<string>();
      const posiciones = v.datos.posiciones.filter((p) => {
        if (p.idRegion !== r.idRegion) return false;
        const k = clave(p);
        if (ya.has(k)) return false;
        if (opciones.deBaja?.has(k)) return false;
        if (!sirvePara(modo, p.descripcion)) return false;
        if (opciones.deLaTecnica && !opciones.deLaTecnica(p.subLin.trim())) return false;
        if (opciones.cabe && !opciones.cabe(k)) return false;
        ya.add(k);
        return true;
      });
      if (posiciones.length === 0) continue;
      puntos.push({
        vista: v.vista.archivo,
        atras: esVistaAtras(v.vista),
        idRegion: r.idRegion,
        region: r.nombre.replace(/\s+/g, " ").trim(),
        posiciones,
      });
    }
  }
  return puntos;
}

/** Cuántos puntos por vista (`archivo` → n). */
export function puntosPorVista(puntos: readonly PuntoDeRegion[]): Record<string, number> {
  const n: Record<string, number> = {};
  for (const p of puntos) n[p.vista] = (n[p.vista] ?? 0) + 1;
  return n;
}

/** Aviso corto de regiones del ERP que nuestra foto todavía no sabe dibujar
 *  (gorra frente y lados, pantalón costados y pretina). No se inventa la
 *  coordenada: se dice. `null` si todas tienen lugar. */
export function avisoDeRegionesSinLugar(regiones: readonly string[]): string | null {
  const unicas = [...new Set(regiones.map((r) => r.replace(/\s+/g, " ").trim()))];
  if (unicas.length === 0) return null;
  return `Sin punto en la foto todavía: ${unicas.join(", ")}. Están en el ERP; falta calibrar su lugar.`;
}

export type FuenteDelTop = "tipo" | "grupo" | "clave";

/** LAS 6 MÁS USADAS DEL PUNTO (Diego, 2026-11-24: «clic derecho → se despliegan
 *  las 6 posiciones más usadas para ese punto»). De las `candidatas` (ya
 *  filtradas por técnica, logo/texto y medida), las 6 con más uso en 12 meses
 *  para ese TIPO y esa región (`TOP_POR_TIPO_Y_REGION`); sin historial del
 *  tipo, el del GRUPO y nombre de región; sin ninguno, el orden por clave del
 *  SP. Las que no están en el top van detrás, en su orden. Nunca se pierde
 *  ninguna: `todas` las lleva en el mismo orden («Ver todas (N)»). */
export function seisMasUsadas<T extends { clave: string }>(
  candidatas: readonly T[],
  ctx: {
    tipo?: number | null | undefined;
    grupo?: string | null | undefined;
    idRegion?: number | null | undefined;
    region?: string | null | undefined;
    modo: ModoDelPunto;
  },
  tope = 6,
): { seis: T[]; todas: T[]; fuente: FuenteDelTop; usos: (clave: string) => number | null } {
  const vistas = new Set<string>();
  const unicas = candidatas.filter((x) => !vistas.has(x.clave) && vistas.add(x.clave));
  const deTipo =
    ctx.tipo != null && ctx.idRegion != null
      ? TOP_POR_TIPO_Y_REGION[`${ctx.tipo}|${ctx.idRegion}|${ctx.modo}`]
      : undefined;
  const deGrupo =
    ctx.grupo && ctx.region
      ? TOP_POR_GRUPO_Y_REGION[
          `${ctx.grupo.trim()}|${ctx.region.replace(/\s+/g, " ").trim().toUpperCase()}|${ctx.modo}`
        ]
      : undefined;
  const conUso = (t: readonly (readonly [string, number])[] | undefined) =>
    t && unicas.some((x) => t.some(([k]) => k === x.clave)) ? t : undefined;
  const t1 = conUso(deTipo);
  const t2 = t1 ? undefined : conUso(deGrupo);
  const top = t1 ?? t2;
  const fuente: FuenteDelTop = t1 ? "tipo" : t2 ? "grupo" : "clave";
  const uso = new Map<string, number>(top ? top.map(([k, n]) => [k, n]) : []);
  const ordenadas = unicas
    .map((x, i) => ({ x, i }))
    .sort((a, b) =>
      fuente === "clave"
        ? a.x.clave.localeCompare(b.x.clave) || a.i - b.i
        : (uso.get(b.x.clave) ?? -1) - (uso.get(a.x.clave) ?? -1) || a.i - b.i,
    )
    .map(({ x }) => x);
  return {
    seis: ordenadas.slice(0, tope),
    todas: ordenadas,
    fuente,
    usos: (k) => uso.get(k) ?? null,
  };
}
