/* MEDIDA LIBRE DEL LOGOTIPO CON LÍMITE DEL BASTIDOR (Diego, 2026-10-15) · puro.
 *
 * «Que en el menú de tamaño puedan definir LIBREMENTE un ALTO y ANCHO para cada
 * logo y que automáticamente se clasifique en una de las dimensiones; y que si
 * están sobrepasando los límites de esa posición, ese tipo de tela y talla, que
 * no se permita… leyenda en ROJO… y no dejar continuar».
 *
 * NO HAY REGLA NUEVA. Se juntan dos que ya existen:
 *  - CLASIFICAR: `clasificarMedida` → `derivarTamano` (CalculaTamanoLogotipo,
 *    `ManualMedidasEditor.cs:1828-1899`; bordado ≤13 Chico, ≤20 Mediano, más
 *    Grande). La misma del ajuste, del alta al NT y del precio.
 *  - VALIDAR: `cabeEnLaPosicion` (`ValidaMedidaPosicionTalla`,
 *    `ManualMedidasEditor.cs:2797-2869`) con la comparación de `ValidaMedida`
 *    (`:599-683`): aro solo → lado mayor > Diámetro; «W» → lado mayor > Ancho o
 *    alto > Alto; «H» → lado mayor > Alto o ancho > Ancho; «N» → ancho > Ancho o
 *    alto > Alto. Estricto, sin tolerancia. La medida es la de la posición en
 *    ESA talla y ESE tipo de prenda (pvuPosicionPrendaDetalle por IdTipoPrenda +
 *    Talla, `:2823-2824`). Talla sin medida: se permite y se marca (2026-10-07,
 *    `tallasNoEnc`, `:2851-2854`).
 *
 * Qué cuenta como medida escrita: el arte con `medidaFijada` y ancho y alto en
 * cm (la misma estructura que deja «¿De qué medida?» del ajuste, `Logo.tsx`, y
 * los botones de tamaño, `arteConMedidaDeTamano`).
 *
 * UNA SOLA FUENTE (2026-10-15): el veredicto «dentro/fuera del bastidor» se
 * calcula UNA vez con la mejor medida disponible —ERP vivo si contestó
 * (`useMapaDelErp().medidaEnTalla`), si no el catálogo local— y se guarda en
 * `Eleccion.bastidor` con su origen (`veredictoDelBastidor`). Menú 4.3,
 * «Generar», «Para levantar» y cierre leen ESE veredicto
 * (`medidasFueraDelBastidor`). Si la viva llega después, el menú recalcula
 * (`veredictosPorActualizar`) y todo cambia junto. Sólo sin veredicto vigente
 * (medida o tallas distintas a las revisadas) se cae al catálogo local.
 * DEPURAR: `evals/datos/reglas-medida-libre.ts`. */
import { formaDelArte } from "@/lib/erp/aro-de-trabajo";
import { cmEnTexto, diametroEnTexto, medidaEnTexto } from "@/lib/medida-del-logotipo-cm";
import { clasificarMedida } from "@/lib/clasificacion-de-medida";
import { tipoLogotipoDeTecnica } from "@/lib/escalon-cobrado";
import {
  cabeEnLaPosicion,
  medidaDelCatalogo,
  type MedidaDeTalla,
} from "@/lib/erp/medida-de-la-posicion";
import type { TamanoBordado } from "@/lib/bordado";
import type { Eleccion, Partida } from "@/lib/calculo";
import { partidasPorGrupos } from "@/lib/personalizacion/grupos-de-piezas";
import type { IdTamano } from "@/lib/logo-compilador";
import { genericoDeSku } from "@/lib/posiciones-de-la-prenda";
import { posicionDeClave } from "@/lib/mapa-de-posiciones";

/** IdTamaño del ERP → tamaño que cobra la plataforma (mismo mapa que
 *  `replicar-por-equivalencia.ts:142`; el 1 sólo existe en impreso/vinil). */
const TAMANO_DE_ID: Record<IdTamano, TamanoBordado> = {
  4: "chico",
  3: "mediano",
  2: "grande",
  1: "grande",
};

/** La técnica del menú → TipoLogotipo del ERP. Vive en
 *  `escalon-cobrado.ts` (la usa `escalonCobrado`); se re-exporta. */
export { tipoLogotipoDeTecnica };

/** «12.5» o «12,5» → 12.5; vacío o no numérico → null. */
export function leerCm(texto: string): number | null {
  const v = Number(texto.trim().replace(",", "."));
  return texto.trim() !== "" && Number.isFinite(v) && v > 0 ? v : null;
}

/** El máximo de la posición en esa talla, en palabras («13 cm de diámetro»). */
export function maximoEnTexto(m: MedidaDeTalla): string {
  const c = (m.cDiametro ?? "").trim().toUpperCase();
  const v = (m.vDiametro ?? "").trim().toUpperCase();
  /* C45 (2026-12-21): sale de `medida-del-logotipo-cm`; ancho × largo. */
  if (c === "S" && v === "" && m.diametro != null) return diametroEnTexto(m.diametro);
  if (m.ancho != null && m.alto != null)
    return `${medidaEnTexto({ ancho: m.ancho, largo: m.alto })} (ancho × largo)`;
  if (m.ancho != null) return `${cmEnTexto(m.ancho)} cm de ancho`;
  if (m.alto != null) return `${cmEnTexto(m.alto)} cm de largo`;
  return "sin medida";
}

export type RevisionMedidaLibre = {
  /** El tamaño del ERP en que cae (o null: no deriva / no entra en ninguno). */
  tamano: TamanoBordado | null;
  aviso: string | null;
  cabe: boolean;
  tallasQueExceden: string[];
  tallasSinMedida: string[];
  /** La primera talla que excede y su máximo, para la leyenda. */
  primera: { talla: string; maximo: string } | null;
};

export function revisarMedidaLibre(
  anchoCm: number,
  altoCm: number,
  tecnica: string,
  tallas: readonly string[],
  medidaEnTalla: (talla: string) => MedidaDeTalla | null,
  /** El contorno real del logotipo (`formaDeLaEleccion`); sin él, la caja llena. */
  forma?: Forma,
): RevisionMedidaLibre {
  const tipo = tipoLogotipoDeTecnica(tecnica);
  const c = tipo ? clasificarMedida(anchoCm, altoCm, tipo) : null;
  const r = cabeEnLaPosicion({ anchoCm, altoCm, forma }, tallas, medidaEnTalla);
  const t = r.tallasQueExceden[0];
  const m = t ? medidaEnTalla(t) : null;
  return {
    tamano: c?.idTamano ? TAMANO_DE_ID[c.idTamano] : null,
    aviso: c ? c.aviso : null,
    cabe: r.cabe,
    tallasQueExceden: r.tallasQueExceden,
    tallasSinMedida: r.tallasSinMedida,
    primera: t && m ? { talla: t, maximo: maximoEnTexto(m) } : null,
  };
}

/** El contorno de un logotipo: puntos en cualquier escala (sólo importa la forma). */
export type Forma = readonly { x: number; y: number }[] | null | undefined;

/** El contorno real del arte de una elección, para revisar la medida como la
 *  revisa el NT (cada punto contra el círculo del aro). `null` si no hay. */
export function formaDeLaEleccion(e: Pick<Eleccion, "arte"> | null | undefined): Forma {
  const a = e?.arte;
  if (!a) return null;
  const f = formaDelArte(a);
  return f.length >= 3 ? f : null;
}

/** La leyenda roja, con las palabras de la orden de Diego. */
export function leyendaFueraDelBastidor(
  posicion: string,
  anchoCm: number,
  altoCm: number,
  r: RevisionMedidaLibre,
): string {
  const otras =
    r.tallasQueExceden.length > 1
      ? ` Tampoco cabe en talla ${r.tallasQueExceden.slice(1).join(", ")}.`
      : "";
  return `No se puede poner ${medidaEnTexto({ ancho: anchoCm, largo: altoCm })} en este bastidor: el máximo en ${posicion.toLowerCase()} talla ${r.primera?.talla ?? r.tallasQueExceden[0]} es ${r.primera?.maximo ?? "menor"}.${otras}`;
}

/** La medida escrita de una elección, si la hay (ver cabecera). */
export function medidaEscrita(
  e: Pick<Eleccion, "arte"> | null | undefined,
): { anchoCm: number; altoCm: number } | null {
  const a = e?.arte;
  if (!a?.medidaFijada || a.anchoCm == null || a.altoCm == null) return null;
  return a.anchoCm > 0 && a.altoCm > 0 ? { anchoCm: a.anchoCm, altoCm: a.altoCm } : null;
}

/** El veredicto guardado en la elección (`Eleccion.bastidor`). */
export type VeredictoDelBastidor = {
  /** La medida revisada: si la elección ya trae otra, el veredicto no vale. */
  anchoCm: number;
  altoCm: number;
  /** Las tallas revisadas (ordenadas). */
  tallas: string[];
  cabe: boolean;
  /** «vivo» = medida del ERP en vivo; «local» = catálogo local del ERP. */
  origen: "vivo" | "local";
  /** El máximo usado en la primera talla que excede (texto), o null. */
  maximo: string | null;
  /** La leyenda roja si no cabe; null si cabe. */
  que: string | null;
};

const ordenadas = (t: readonly string[]) => [...new Set(t)].sort();

/** Decide dentro/fuera con la medida dada y lo deja listo para guardar. */
export function veredictoDelBastidor(
  medida: { anchoCm: number; altoCm: number },
  tecnica: string,
  tallas: readonly string[],
  medidaEnTalla: (talla: string) => MedidaDeTalla | null,
  origen: "vivo" | "local",
  posicion: string,
  forma?: Forma,
): VeredictoDelBastidor {
  const t = ordenadas(tallas);
  const rev = revisarMedidaLibre(medida.anchoCm, medida.altoCm, tecnica, t, medidaEnTalla, forma);
  return {
    anchoCm: medida.anchoCm,
    altoCm: medida.altoCm,
    tallas: t,
    cabe: rev.cabe,
    origen,
    maximo: rev.primera?.maximo ?? null,
    que: rev.cabe ? null : leyendaFueraDelBastidor(posicion, medida.anchoCm, medida.altoCm, rev),
  };
}

/** El veredicto guardado vale para ESTA medida y ESTAS tallas. */
export function veredictoVigente(
  e: Pick<Eleccion, "arte" | "bastidor"> | null | undefined,
  tallas: readonly string[],
): VeredictoDelBastidor | null {
  const v = e?.bastidor;
  const m = medidaEscrita(e);
  if (!v || !m || v.anchoCm !== m.anchoCm || v.altoCm !== m.altoCm) return null;
  return ordenadas(tallas).join("|") === v.tallas.join("|") ? v : null;
}

export function mismoVeredicto(
  a: VeredictoDelBastidor | null | undefined,
  b: VeredictoDelBastidor | null | undefined,
): boolean {
  return (
    !!a &&
    !!b &&
    a.anchoCm === b.anchoCm &&
    a.altoCm === b.altoCm &&
    a.cabe === b.cabe &&
    a.origen === b.origen &&
    a.maximo === b.maximo &&
    a.que === b.que &&
    a.tallas.join("|") === b.tallas.join("|")
  );
}

/** Las filas cuya elección necesita un veredicto nuevo: sin veredicto, con
 *  uno viejo (otra medida/tallas) o porque la medida viva cambió el resultado.
 *  Lo corre el menú 4.3 en cada render con la mejor medida disponible. */
export function veredictosPorActualizar<
  F extends { clave: string; tallas: readonly string[]; eleccion: Eleccion },
>(
  filas: readonly F[],
  medidaEnTalla: (fila: F, talla: string) => MedidaDeTalla | null,
  origen: "vivo" | "local",
  posicionDe: (fila: F) => string,
): { fila: F; bastidor: VeredictoDelBastidor }[] {
  const out: { fila: F; bastidor: VeredictoDelBastidor }[] = [];
  for (const f of filas) {
    const m = medidaEscrita(f.eleccion);
    if (!m) continue;
    const v = veredictoDelBastidor(
      m,
      f.eleccion.tipo,
      f.tallas,
      (t) => medidaEnTalla(f, t),
      origen,
      posicionDe(f),
      formaDeLaEleccion(f.eleccion),
    );
    if (!mismoVeredicto(f.eleccion.bastidor, v)) out.push({ fila: f, bastidor: v });
  }
  return out;
}

export type MedidaFueraDelBastidor = { partida: string; clave: string; que: string };

/** Las medidas escritas que rebasan su posición en alguna talla de la partida.
 *  Lee el veredicto GUARDADO (`Eleccion.bastidor`, vivo o local); sólo sin
 *  veredicto vigente revisa contra el catálogo local. Lo usan el cierre,
 *  «Generar» y «Para levantar». */
export function medidasFueraDelBastidor(
  partidas: readonly Partida[],
  medidaDe: (clave: string, talla: string, modelo: string) => MedidaDeTalla | null = (c, t, m) =>
    medidaDelCatalogo(c, t, m),
): MedidaFueraDelBastidor[] {
  const out: MedidaFueraDelBastidor[] = [];
  for (const p of partidasPorGrupos(partidas)) {
    /* Con grupos de piezas, cada grupo es un renglón de su talla: se revisan todos. */
    const vivos = p.renglones.filter((r) => r.cantidad > 0);
    const vistos = new Set<string>();
    for (const r of vivos)
      for (const [clave, e] of Object.entries(r.elecciones)) {
        const m = medidaEscrita(e);
        if (!m) continue;
        const llave = `${clave}|${m.anchoCm}|${m.altoCm}`;
        if (vistos.has(llave)) continue;
        vistos.add(llave);
        const tallas = vivos
          .filter((x) => {
            const y = medidaEscrita(x.elecciones[clave]);
            return y && y.anchoCm === m.anchoCm && y.altoCm === m.altoCm;
          })
          .map((x) => x.talla);
        const nombre = posicionDeClave(clave, r.sku)?.nombre ?? clave;
        const guardado = vivos
          .filter((x) => tallas.includes(x.talla))
          .map((x) => veredictoVigente(x.elecciones[clave], tallas))
          .find((v) => v != null);
        if (guardado) {
          if (!guardado.cabe)
            out.push({ partida: p.id, clave, que: guardado.que ?? TITULO_FUERA_DEL_BASTIDOR });
          continue;
        }
        const modelo = genericoDeSku(r.sku);
        const rev = revisarMedidaLibre(
          m.anchoCm,
          m.altoCm,
          e.tipo,
          tallas,
          (t) => medidaDe(clave, t, modelo),
          formaDeLaEleccion(e),
        );
        if (!rev.cabe)
          out.push({
            partida: p.id,
            clave,
            que: leyendaFueraDelBastidor(nombre, m.anchoCm, m.altoCm, rev),
          });
      }
  }
  return out;
}

export const TITULO_FUERA_DEL_BASTIDOR = "Medida fuera del bastidor";

/* ── 2026-10-16 · YA NO BLOQUEA, AVISA (orden de Diego) ─────────────────────
 * Fuera del bastidor se puede continuar; el aviso se queda visible hasta que
 * la medida vuelva a caber y viaja con la elección (`Eleccion.medidaFueraDeLimite`)
 * para que el resumen lo enseñe. */
/* Diego, 2026-11-24 (orden 11): «si la medida no cabe en la posición, el botón
 * de continuar se deshabilita» (vuelve la regla del 2026-10-15; el aviso que
 * dejaba continuar, del 2026-10-16, queda sustituido). */
export const AVISO_NO_CONTINUA = "Corrige la medida para continuar.";

/** El aviso completo que viaja con la elección (o undefined si cabe). */
export function avisoFueraDeLimite(v: VeredictoDelBastidor | null | undefined): string | undefined {
  return v && !v.cabe ? `${v.que ?? TITULO_FUERA_DEL_BASTIDOR} ${AVISO_NO_CONTINUA}` : undefined;
}

/* ── 2026-10-16 · MEDIDA SUGERIDA (orden de Diego) ──────────────────────────
 * Alto y Ancho llegan LLENOS: la medida más grande que, con la proporción del
 * arte, (1) cabe en la posición en TODAS las tallas de la fila
 * (`cabeEnLaPosicion`, la misma de `ValidaMedida`) y (2) no pasa del tamaño
 * elegido (`derivarTamano`: bordado ≤13 Chico, ≤20 Mediano). Si el tamaño
 * elegido no cabe en la posición, queda la más grande que sí cabe y el tamaño
 * es el que esa medida clasifica. Sin límite alguno (Grande con tallas sin
 * medida del ERP) se sugiere la más chica que ya es de ese tamaño: no se
 * inventa un tope. No hay regla nueva: es la búsqueda sobre las dos reglas. */
const RANGO: Record<TamanoBordado, number> = { chico: 0, mediano: 1, grande: 2 };
const TOPE_DECIMOS = 600; // 60 cm: más que cualquier bastidor del ERP.

/** Los cm que enseñan las tarjetas Chico/Mediano/Grande de 4.3 en ESA
 *  posición (`cmDeTamano`). Desde el 2026-11-25 (noche, Diego: «sólo 3
 *  medidas») son los rangos fijos por lado mayor —Chico ≤ 13, Mediano ≤ 20,
 *  Grande ≤ 28— acotados al máximo de la posición; el tamaño que no existe en
 *  ella es null (pecho de 13: sólo Chico). Sustituye maxCm × factor. */
export type TarjetasDeTamano = Record<TamanoBordado, number | null>;

/** El tamaño cuyo tope de tarjeta alcanza el lado mayor (el más chico que
 *  alcanza, saltando los que no existen en la posición); null si pasa del
 *  más grande que existe. Es la MISMA fuente que se enseña en los botones,
 *  para que «Entra en X» y la tarjeta digan lo mismo (coordinación,
 *  2026-10-16). Con tarjetas de rango (2026-11-25) da lo mismo que
 *  `CalculaTamanoLogotipo` (≤13 / ≤20 / >20) dentro de la posición. */
export function tamanoPorTarjetas(
  anchoCm: number,
  altoCm: number,
  t: TarjetasDeTamano,
): TamanoBordado | null {
  const mayor = Math.max(anchoCm, altoCm);
  for (const k of ["chico", "mediano", "grande"] as const) {
    const cm = t[k];
    if (cm == null) continue;
    if (mayor <= cm) return k;
  }
  return null;
}

/** El tamaño más grande que existe en esas tarjetas (o null si ninguna). */
export function mayorTamanoDeTarjetas(t: TarjetasDeTamano): TamanoBordado | null {
  for (const k of ["grande", "mediano", "chico"] as const) if (t[k] != null) return k;
  return null;
}

export type MedidaSugerida = { anchoCm: number; altoCm: number; tamano: TamanoBordado | null };

export function medidaSugerida(
  tamano: TamanoBordado,
  proporcion: number | null | undefined,
  tecnica: string,
  tallas: readonly string[],
  medidaEnTalla: (talla: string) => MedidaDeTalla | null,
  tarjetas?: TarjetasDeTamano | null,
): MedidaSugerida | null {
  const p = proporcion && Number.isFinite(proporcion) && proporcion > 0 ? proporcion : 1;
  const r1 = (v: number) => Math.round(v * 10) / 10;
  /* Por lado mayor en décimas de cm: el otro lado sale de la proporción. */
  const medida = (d: number) => {
    const mayor = d / 10;
    return p >= 1
      ? { anchoCm: mayor, altoCm: Math.max(0.1, r1(mayor / p)) }
      : { anchoCm: Math.max(0.1, r1(mayor * p)), altoCm: mayor };
  };
  const revisar = (d: number) => {
    const m = medida(d);
    return { m, rev: revisarMedidaLibre(m.anchoCm, m.altoCm, tecnica, tallas, medidaEnTalla) };
  };
  /* Con las tarjetas del menú (cm por tamaño en ESA posición): el lado mayor
   * no pasa de la del tamaño elegido y la clase sale de las mismas tarjetas. */
  /* Un tamaño que no existe en la posición (Mediano en pecho de 13) lleva al
   * máximo del más grande que sí existe (2026-11-25). */
  const mayorDisp = tarjetas ? mayorTamanoDeTarjetas(tarjetas) : null;
  const tope = tarjetas ? (tarjetas[tamano] ?? (mayorDisp ? tarjetas[mayorDisp] : null)) : null;
  if (tarjetas && tope != null) {
    const valeT = (d: number) => d / 10 <= tope && revisar(d).rev.cabe;
    if (!valeT(1)) return null;
    let d = Math.floor(tope * 10 + 1e-9);
    while (d > 1 && !valeT(d)) d -= 1;
    const { m } = revisar(d);
    return { ...m, tamano: tamanoPorTarjetas(m.anchoCm, m.altoCm, tarjetas) };
  }
  const vale = (d: number) => {
    const { rev } = revisar(d);
    return rev.cabe && (rev.tamano == null || RANGO[rev.tamano] <= RANGO[tamano]);
  };
  if (!vale(1)) return null;
  let lo = 1;
  let hi = TOPE_DECIMOS;
  if (vale(hi)) {
    /* Sin tope: la más chica que ya es de ese tamaño. */
    let d = 1;
    while (d < TOPE_DECIMOS && revisar(d).rev.tamano !== tamano) d += 1;
    if (d >= TOPE_DECIMOS) return null;
    const { m, rev } = revisar(d);
    return { ...m, tamano: rev.tamano };
  }
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (vale(mid)) lo = mid;
    else hi = mid;
  }
  const { m, rev } = revisar(lo);
  return { ...m, tamano: rev.tamano };
}

/* ── 2026-11-06 · AJUSTE AUTOMÁTICO AL ARO (orden de Diego) ─────────────────
 * «Cuando yo le mueva algo a esas medidas, que solo se vaya ajustando la
 * medida del logotipo al aro de esa posición… con la ruedita del mouse el
 * logotipo se va haciendo más grande o chico pero SIEMPRE dentro del ARO de
 * ESA posición, ESA talla y ESE modelo.»
 *
 * NO HAY REGLA NUEVA DEL ERP: es la búsqueda del tamaño más grande que, con la
 * proporción FIJA del arte, pasa `cabeEnLaPosicion` (`ValidaMedidaPosicionTalla`,
 * `ManualMedidasEditor.cs:2797-2869`, comparación de `ValidaMedida` `:599-683`,
 * estricta) en TODAS las tallas de la fila; manda la talla más restrictiva.
 * Talla sin medida del ERP: no acota (se permite y se marca, como el 2026-10-07).
 * Sustituye «la proporción sólo rellena el campo vacío» del 2026-10-15. */

/** Paso de la rueda sobre el lado mayor, en cm (pasos finos). */
export const PASO_RUEDA_CM = 0.2;

/** La medida con lado mayor `d` décimas de cm y la proporción `p` (ancho/alto). */
export function medidaPorLadoMayor(d: number, p: number): { anchoCm: number; altoCm: number } {
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const mayor = d / 10;
  return p >= 1
    ? { anchoCm: mayor, altoCm: Math.max(0.1, r1(mayor / p)) }
    : { anchoCm: Math.max(0.1, r1(mayor * p)), altoCm: mayor };
}

/** Proporción válida (ancho/alto) o 1 si no hay. */
const proporcionValida = (p: number | null | undefined) =>
  p && Number.isFinite(p) && p > 0 ? p : 1;

export type MaximoEnElAro = {
  anchoCm: number;
  altoCm: number;
  /** La talla más restrictiva (la de menor máximo) y su medida. */
  talla: string;
  medida: MedidaDeTalla;
  /** El máximo de esa talla en palabras («13 cm de diámetro»). */
  maximo: string;
};

/** El tamaño más grande, con la proporción del arte, que cabe en el aro de la
 *  posición en TODAS las tallas; null si ninguna talla trae medida (no hay
 *  tope que inventar) o si ni 0.1 cm cabe. */
export function maximoEnElAro(
  proporcion: number | null | undefined,
  tallas: readonly string[],
  medidaEnTalla: (talla: string) => MedidaDeTalla | null,
  forma?: Forma,
): MaximoEnElAro | null {
  const p = proporcionValida(proporcion);
  let mejor: { d: number; talla: string; medida: MedidaDeTalla } | null = null;
  for (const t of [...new Set(tallas.map((x) => x.trim().toUpperCase()).filter(Boolean))]) {
    const m = medidaEnTalla(t);
    if (!m) continue;
    const cabe = (d: number) =>
      cabeEnLaPosicion({ ...medidaPorLadoMayor(d, p), forma }, [t], () => m).cabe;
    /* Sin el lado que compara (null) o sin tope razonable: esta talla no acota. */
    if (cabe(TOPE_DECIMOS)) continue;
    if (!cabe(1)) return null;
    let lo = 1;
    let hi = TOPE_DECIMOS;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (cabe(mid)) lo = mid;
      else hi = mid;
    }
    /* El redondeo a px puede romper la monotonía por un décimo: se baja hasta
     * una medida que de verdad cabe (es la que el cierre va a aceptar). */
    while (lo > 1 && !cabe(lo)) lo -= 1;
    if (!mejor || lo < mejor.d) mejor = { d: lo, talla: t, medida: m };
  }
  if (!mejor) return null;
  return {
    ...medidaPorLadoMayor(mejor.d, p),
    talla: mejor.talla,
    medida: mejor.medida,
    maximo: maximoEnTexto(mejor.medida),
  };
}

export type AjusteAlAro = {
  anchoCm: number;
  altoCm: number;
  /** true si lo pedido no cabía y se bajó al máximo del aro. */
  ajustado: boolean;
  /** El tope del aro (talla más restrictiva), o null si no hay tope. */
  tope: MaximoEnElAro | null;
};

/** Lo pedido, acotado al aro: si cabe en todas las tallas se queda; si no, se
 *  baja al máximo con la MISMA proporción. Sin tope (tallas sin medida), se
 *  queda como lo pidieron. */
export function ajustarAlAro(
  pedido: { anchoCm: number; altoCm: number },
  proporcion: number | null | undefined,
  tallas: readonly string[],
  medidaEnTalla: (talla: string) => MedidaDeTalla | null,
  forma?: Forma,
): AjusteAlAro {
  const p = proporcion && proporcion > 0 ? proporcion : pedido.anchoCm / pedido.altoCm;
  const tope = maximoEnElAro(p, tallas, medidaEnTalla, forma);
  if (!tope || cabeEnLaPosicion({ ...pedido, forma }, tallas, medidaEnTalla).cabe)
    return { ...pedido, ajustado: false, tope };
  return { anchoCm: tope.anchoCm, altoCm: tope.altoCm, ajustado: true, tope };
}

/** La medida con la proporción fija cuando se escribe UN lado. */
export function conProporcion(
  campo: "alto" | "ancho",
  valor: number,
  proporcion: number,
): { anchoCm: number; altoCm: number } {
  const r1 = (v: number) => Math.max(0.1, Math.round(v * 10) / 10);
  return campo === "alto"
    ? { altoCm: valor, anchoCm: r1(valor * proporcion) }
    : { anchoCm: valor, altoCm: r1(valor / proporcion) };
}

/** Un paso de la rueda: `pasos` > 0 agranda, < 0 achica; siempre dentro del
 *  aro y nunca debajo de 0.5 cm de lado mayor. */
export function medidaConRueda(
  actual: { anchoCm: number; altoCm: number },
  pasos: number,
  proporcion: number | null | undefined,
  tallas: readonly string[],
  medidaEnTalla: (talla: string) => MedidaDeTalla | null,
  forma?: Forma,
): AjusteAlAro {
  const p = proporcion && proporcion > 0 ? proporcion : actual.anchoCm / actual.altoCm;
  const mayor = Math.max(actual.anchoCm, actual.altoCm);
  const nuevo = Math.max(0.5, Math.round((mayor + pasos * PASO_RUEDA_CM) * 10) / 10);
  return ajustarAlAro(
    medidaPorLadoMayor(Math.round(nuevo * 10), p),
    p,
    tallas,
    medidaEnTalla,
    forma,
  );
}

/* ── 2026-11-25 · LO QUE NO CABE SE AJUSTA SOLO, EN TODO EL PEDIDO (Diego) ───
 * «Este tipo de cosas O las resuelves tú, O las resuelve el colaborador, O no
 * los dejas avanzar… lo ideal es que TÚ lo resuelvas y sólo les avises.» El
 * ajuste al aro vivía sólo en el estudio de la prenda abierta: una talla que
 * se agrega después (p. ej. la 46, con espalda de 28 × 27) dejaba la medida
 * fuera del bastidor y se descubría hasta «Levantar». Aquí se revisa TODO el
 * pedido con la misma regla (`maximoEnElAro`, misma proporción, talla más
 * restrictiva) y se devuelve qué parchar y el aviso. Lo que no se puede tocar
 * (`puedeCambiar` falso: logotipo de otra sucursal con medida fija) se queda
 * fuera y sigue bloqueando, con su alarma que lleva al lugar. */
export type AjusteAlBastidor = {
  partida: string;
  /** Un SKU de la partida (setEleccion sin `soloEsta` lo aplica a todas las tallas). */
  sku: string;
  clave: string;
  antes: { anchoCm: number; altoCm: number };
  despues: { anchoCm: number; altoCm: number };
  tamano: TamanoBordado | null;
  bastidor: VeredictoDelBastidor;
  aviso: string;
};

export function ajustesAlBastidor(
  partidas: readonly Partida[],
  puedeCambiar: (e: Eleccion) => boolean,
  medidaDe: (clave: string, talla: string, modelo: string) => MedidaDeTalla | null = (c, t, m) =>
    medidaDelCatalogo(c, t, m),
): AjusteAlBastidor[] {
  const fuera = medidasFueraDelBastidor(partidas, medidaDe);
  const out: AjusteAlBastidor[] = [];
  for (const f of fuera) {
    const p = partidas.find((x) => x.id === f.partida);
    const vivos = p?.renglones.filter((r) => r.cantidad > 0) ?? [];
    const r = vivos.find((x) => medidaEscrita(x.elecciones[f.clave]));
    const e = r?.elecciones[f.clave];
    const m = medidaEscrita(e);
    if (!p || !r || !e || !m || !puedeCambiar(e)) continue;
    const tallas = vivos
      .filter((x) => {
        const y = medidaEscrita(x.elecciones[f.clave]);
        return y && y.anchoCm === m.anchoCm && y.altoCm === m.altoCm;
      })
      .map((x) => x.talla);
    const modelo = genericoDeSku(r.sku);
    const deTalla = (t: string) => medidaDe(f.clave, t, modelo);
    const forma = formaDeLaEleccion(e);
    const tope = maximoEnElAro(m.anchoCm / m.altoCm, tallas, deTalla, forma);
    /* Sólo si de verdad baja: si el máximo local ya es esta medida (el veredicto
     * vivo del ERP es más estricto), no hay nada que ajustar aquí y la alarma
     * lleva al estudio, donde manda la medida viva. */
    if (!tope || Math.max(tope.anchoCm, tope.altoCm) >= Math.max(m.anchoCm, m.altoCm)) continue;
    const despues = { anchoCm: tope.anchoCm, altoCm: tope.altoCm };
    const nombre = posicionDeClave(f.clave, r.sku)?.nombre ?? f.clave;
    out.push({
      partida: p.id,
      sku: r.sku,
      clave: f.clave,
      antes: m,
      despues,
      tamano: revisarMedidaLibre(despues.anchoCm, despues.altoCm, e.tipo, tallas, deTalla, forma)
        .tamano,
      bastidor: veredictoDelBastidor(despues, e.tipo, tallas, deTalla, "local", nombre, forma),
      aviso: `Ajusté el logotipo de ${nombre.toLowerCase()} de ${medidaEnTexto({ ancho: m.anchoCm, largo: m.altoCm })} a ${medidaEnTexto({ ancho: despues.anchoCm, largo: despues.altoCm })} (ancho × largo): en talla ${tope.talla} el máximo del bastidor es ${tope.maximo}.`,
    });
  }
  return out;
}

/** El aviso discreto cuando se ajustó al aro. */
export function avisoAjustadoAlAro(posicion: string, tope: MaximoEnElAro): string {
  return `Ajustado al aro de ${posicion.toLowerCase()} talla ${tope.talla}: máx ${tope.maximo} (${medidaEnTexto({ ancho: tope.anchoCm, largo: tope.altoCm })} con la proporción del logotipo).`;
}

/* ── 2026-12-21 · SIN «VER EN TALLA» Y CON LA LÍNEA DE TALLAS (sucursal) ─────
 * Comentarios 2 y 9 de la retroalimentación de sucursal: la fila «Ver en talla»
 * se quitó del menú de tamaño y lo que decidía por dentro (el tope que enseñan
 * las tarjetas) ya no depende de la talla que se ve: manda la talla MÁS
 * RESTRICTIVA de la fila, igual que en `maximoEnElAro`. No hay regla nueva del
 * ERP: la medida por talla es la de `ValidaMedidaPosicionTalla`
 * (`ManualMedidasEditor.cs:2797-2869`). */

/** El máximo (lado mayor, cm) MÁS CHICO de la posición entre las tallas dadas:
 *  el diámetro si lo hay; si no, el ancho (la misma lectura de `ladoMayorCm`,
 *  `erp/posiciones-del-erp.ts`). Talla sin medida no acota; null si ninguna la
 *  trae (no se inventa tope). */
export function topeMasChicoCm(
  tallas: readonly string[],
  medidaEnTalla: (talla: string) => MedidaDeTalla | null,
): number | null {
  let menor: number | null = null;
  for (const t of tallas) {
    const m = medidaEnTalla(t);
    const cm = m ? (m.diametro ?? m.ancho ?? null) : null;
    if (cm != null && cm > 0 && (menor == null || cm < menor)) menor = cm;
  }
  return menor;
}

/** «CH–XL», «CH, L–XL»: las tallas dadas en el orden de la corrida, juntando
 *  en rango las que son vecinas en ella. */
function enRangos(corrida: readonly string[], cuales: ReadonlySet<string>): string {
  const tramos: string[][] = [];
  let abierto: string[] | null = null;
  for (const t of corrida) {
    if (cuales.has(t)) {
      if (abierto) abierto.push(t);
      else tramos.push((abierto = [t]));
    } else abierto = null;
  }
  return tramos.map((x) => (x.length === 1 ? x[0]! : `${x[0]}–${x[x.length - 1]}`)).join(", ");
}

/** UNA línea pasiva bajo la clasificación: «Cabe en tallas CH–XL · no cabe en
 *  3XL (máx. 9 cm de diámetro)». Sólo con las tallas DE LA PARTIDA que se le
 *  pasan (en el orden de su corrida): no se inventa un rango. La talla sin
 *  medida del ERP se dice aparte, no se cuenta como que cabe ni como que no.
 *  El máximo es el de la primera talla que no cabe (`rev.primera`). null si no
 *  hay tallas. */
export function lineaDeTallasQueCaben(
  rev: Pick<RevisionMedidaLibre, "tallasQueExceden" | "tallasSinMedida" | "primera">,
  tallasDeLaPartida: readonly string[],
): string | null {
  const n = (t: string) => t.trim().toUpperCase();
  const corrida = [...new Set(tallasDeLaPartida.map(n).filter(Boolean))];
  if (corrida.length === 0) return null;
  const exceden = new Set(rev.tallasQueExceden.map(n).filter((t) => corrida.includes(t)));
  const sinMedida = new Set(
    rev.tallasSinMedida.map(n).filter((t) => corrida.includes(t) && !exceden.has(t)),
  );
  const caben = new Set(corrida.filter((t) => !exceden.has(t) && !sinMedida.has(t)));
  const partes: string[] = [];
  if (caben.size > 0)
    partes.push(`Cabe en talla${caben.size === 1 ? "" : "s"} ${enRangos(corrida, caben)}`);
  if (exceden.size > 0) {
    const p = rev.primera;
    const varias = exceden.size > 1;
    const max = p ? ` (máx. ${p.maximo}${varias ? ` en ${n(p.talla)}` : ""})` : "";
    const frase = `${caben.size > 0 ? "no cabe" : "No cabe"} en ${enRangos(corrida, exceden)}${max}`;
    partes.push(frase);
  }
  if (sinMedida.size > 0)
    partes.push(
      `${partes.length > 0 ? "sin" : "Sin"} medida del ERP en ${enRangos(corrida, sinMedida)}`,
    );
  return partes.join(" · ");
}
