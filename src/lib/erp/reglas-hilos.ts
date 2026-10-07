import { CATALOGO_PARA_BUSCAR, cveColorDelErp, type HiloDelCatalogo } from "@/lib/catalogo-hilos";
import type { MapaDeHilos } from "@/lib/hilos-mapa";
import { MAX_HILOS } from "@/lib/limites-logo";

/* Las reglas del ERP para los hilos de un logotipo, en funciones puras que la
 * pantalla de HILOS consulta en vivo: al agregar uno (`puedeAgregarHilo`) y
 * sobre la paleta completa (`validarPaleta`).
 *
 * Fuente: conocimiento/logotipo/04-colores-de-hilo.md §3, citas verificadas el
 * 2026-10-07 contra NT-ventas/Unitam.UI/SolicitudLogotipos/AccionesLogotipos.cs
 * y Unitam.Core/SolicitudLogotipos/Models/LogosModel.cs.
 *
 * LA CLAVE QUE COMPARA EL ERP NO ES LA DE LA CARTA. El ERP compara `Hilos.Clave`,
 * que es `pvcatcolor.cve_color` ("01" blanco, "B4"/"B5" NON WOVEN). El mapa de la
 * plataforma guarda la clave IRIS (1160 = WHITE). Por eso toda regla pasa primero
 * por `cveDe`: IRIS → cve_color con `cveColorDelErp`; si no hay cruce, la clave se
 * usa tal cual (una IRIS de 4 cifras no choca con "01"/"B4"/"B5").
 *
 * NO HAY REGLA DE PRECIO POR NÚMERO DE HILOS en el ERP leído. Aquí no se inventa. */

/** AccionesLogotipos.cs:46 — `private const int MAX_HILOS = 12;` (reusado de limites-logo.ts:21). */
export const MAX_HILOS_ERP: number = MAX_HILOS;

export type ContextoDeHilos = { tipoLogotipo: number | null; descripcionTela: string | null };

type Decision = { ok: true; avisos: string[] } | { ok: false; motivo: string; cita: string };

const AL = "AccionesLogotipos.cs";
const BLANCO = "01";
const NON_WOVEN = new Set(["B4", "B5"]);
/** Tipos que se guardan sin hilos: 8 (vinil) y 3 (impresión). :1749-1753 */
const TIPOS_SIN_HILOS = new Set([8, 3]);
const TIPO_IMPRESION = 3;

const cveDe = (clave: string): string => cveColorDelErp(clave) ?? clave.trim();
const esNonWoven = (clave: string): boolean => NON_WOVEN.has(cveDe(clave));

/* R6 · El tope de impresión depende de la tela.
 * AccionesLogotipos.cs:1486 y :3546
 *   int cantidad = (descArt.IndexOf("DRY") > 0)? 5 : 6;
 * Se replica el `> 0` tal cual: una descripción que EMPIEZA con "DRY" no cuenta
 * como DRY en el ERP. Es un hueco del ERP (04-colores-de-hilo.md §6.9) y se avisa;
 * corregirlo lo decide una persona. */
function topeDeImpresion(descripcionTela: string): number {
  return descripcionTela.toUpperCase().trim().indexOf("DRY") > 0 ? 5 : 6;
}
const AVISO_DRY_AL_INICIO =
  "La tela empieza con «DRY» y el NT no la toma como DRY (permite 6 tintas, no 5). PENDIENTE de confirmar con sistemas.";
const empiezaConDry = (d: string): boolean => d.toUpperCase().trim().startsWith("DRY");

const AVISO_SIN_TELA =
  "Falta la tela de muestra: sin ella no se puede revisar el tope de tintas de impresión (5 o 6). PENDIENTE.";
const AVISO_SIN_TIPO =
  "Falta el tipo de logotipo: sin él no se sabe si aplican las reglas de impresión ni si puede ir sin hilos.";

/* R4 · Al NT viaja cve_color, VARCHAR(2), no la clave IRIS.
 * Spu_SolLogInsertaHilos.sql:19-21
 *   INSERT INTO pvcatlogohil (..., cve_color, num)
 *   SELECT ..., T.Item.value('@ClaveHilo', 'VARCHAR(2)'), ... */
const avisoSinCve = (h: { clave: string; nombre: string }): string =>
  `El hilo ${h.nombre} (${h.clave}) no tiene clave en el NT: se puede elegir, pero el alta del logotipo queda PENDIENTE.`;

const buscarEnCatalogo = (clave: string): HiloDelCatalogo | undefined =>
  CATALOGO_PARA_BUSCAR.find((x) => x.clave.trim() === clave.trim());

/** ¿Se puede agregar `h` a una paleta que ya trae `claves` (claves IRIS)?
 *  Sigue el orden del ERP en la vía manual, AccionesLogotipos.cs:1421-1516. */
export function puedeAgregarHilo(
  claves: readonly string[],
  h: HiloDelCatalogo,
  c: ContextoDeHilos,
): Decision {
  const avisos: string[] = [];
  const actuales = [...new Set(claves.map((k) => k.trim()))];

  /* R4 · El combo sólo ofrece activos.
   * AccionesLogotipos.cs:851-853  .Where(x => x.Activo) */
  if (h.erp && h.erp.activo === false)
    return {
      ok: false,
      motivo: `El hilo ${h.nombre} está dado de baja en el NT.`,
      cita: `${AL}:851-853`,
    };

  /* R1 · Tope de 12.
   * AccionesLogotipos.cs:1445  if (boLo.tablaHilos.Count() <= MAX_HILOS - 1)
   *                    :1511  "Solamente puedes elegir hasta 12 colores de hilos distintos" */
  if (actuales.length >= MAX_HILOS_ERP)
    return {
      ok: false,
      motivo: `Ya van ${MAX_HILOS_ERP} hilos: es el máximo del NT.`,
      cita: `${AL}:46, :1445, :1511`,
    };

  /* R2 · Sin repetir. Se compara por cve_color, que es lo que el ERP compara:
   * dos claves IRIS con el mismo cve_color serían el mismo renglón en pvcatlogohil.
   * AccionesLogotipos.cs:1447-1452  Where(x=> x.Clave==h.Clave) → "Ya fue seleccionado..."
   *                    :3601       Any(x => x.Clave == hilo.ClaveColor) */
  const cveNuevo = cveDe(h.clave);
  if (actuales.some((k) => k === h.clave.trim() || cveDe(k) === cveNuevo))
    return {
      ok: false,
      motivo: `El hilo ${h.nombre} ya está en este logotipo.`,
      cita: `${AL}:1447-1452, :3601`,
    };

  if (c.tipoLogotipo === null) avisos.push(AVISO_SIN_TIPO);

  if (c.tipoLogotipo === TIPO_IMPRESION) {
    /* R6 · NON WOVEN no se mezcla. AccionesLogotipos.cs:1456-1478
     *   "No puede combinar tintas NON WOVEN con otros colores." */
    if (actuales.length > 0) {
      const hayNonWoven = actuales.some(esNonWoven);
      if (hayNonWoven !== NON_WOVEN.has(cveNuevo))
        return {
          ok: false,
          motivo: "Las tintas NON WOVEN no se combinan con otros colores.",
          cita: `${AL}:1456-1478`,
        };
    }
    /* R6 · Tope 5/6 según la tela, uno menos sin blanco.
     * AccionesLogotipos.cs:1486 · LogosModel.cs:270-295 (CantColoresImp):
     *   con "01": Count < cantidad · sin "01": Count < cantidad - 1, o el nuevo ES "01" */
    if (c.descripcionTela === null || c.descripcionTela.trim() === "") {
      avisos.push(AVISO_SIN_TELA);
    } else {
      const cantidad = topeDeImpresion(c.descripcionTela);
      if (empiezaConDry(c.descripcionTela)) avisos.push(AVISO_DRY_AL_INICIO);
      const hayBlanco = actuales.some((k) => cveDe(k) === BLANCO);
      const cabe = hayBlanco
        ? actuales.length < cantidad
        : actuales.length < cantidad - 1 || cveNuevo === BLANCO;
      if (!cabe)
        return {
          ok: false,
          motivo: hayBlanco
            ? `Con blanco caben ${cantidad} tintas en esta tela, y ya están.`
            : `Sin blanco caben ${cantidad - 1} tintas en esta tela (${cantidad} si una es el blanco).`,
          cita: `${AL}:1486-1490; LogosModel.cs:270-295`,
        };
    }
  } else if (c.tipoLogotipo !== null && NON_WOVEN.has(cveNuevo)) {
    /* R6 · Fuera de impresión, NON WOVEN no va. AccionesLogotipos.cs:3573-3579
     *   "No puede seleccionar tintas NON WOVEN ya que no es impresión"
     * (el ERP lo frena al validar, no al agregar; aquí se adelanta para no dejar
     * capturar algo que no se podrá guardar). */
    return {
      ok: false,
      motivo: "Las tintas NON WOVEN sólo van en impresión.",
      cita: `${AL}:3573-3579`,
    };
  }

  if (!cveColorDelErp(h.clave) && !h.erp?.cveColor) avisos.push(avisoSinCve(h));
  return { ok: true, avisos };
}

/** Revisa la paleta completa del mapa, como `ValidaHilos` y el guardado del ERP. */
export function validarPaleta(
  m: MapaDeHilos,
  c: ContextoDeHilos,
): {
  bloqueos: { id: string; que: string; cita: string }[];
  avisos: { id: string; que: string }[];
} {
  const bloqueos: { id: string; que: string; cita: string }[] = [];
  const avisos: { id: string; que: string }[] = [];

  /* Varias áreas pueden llevar el mismo hilo: eso no es repetir. La paleta son
   * las claves distintas que quedan asignadas. */
  const claves = [
    ...new Set(m.areas.map((a) => a.hiloClave?.trim()).filter((k): k is string => !!k)),
  ];
  const nombreDe = (k: string): string =>
    m.areas.find((a) => a.hiloClave?.trim() === k)?.hiloNombre ?? buscarEnCatalogo(k)?.nombre ?? k;

  if (c.tipoLogotipo === null) avisos.push({ id: "sin-tipo", que: AVISO_SIN_TIPO });

  // R1 · AccionesLogotipos.cs:46, :1445, :1511
  if (claves.length > MAX_HILOS_ERP)
    bloqueos.push({
      id: "max-hilos",
      que: `Hay ${claves.length} hilos y el NT acepta hasta ${MAX_HILOS_ERP}. Quita ${claves.length - MAX_HILOS_ERP}.`,
      cita: `${AL}:46, :1445, :1511`,
    });

  // R2 · dos claves IRIS que caen en el mismo cve_color. :1447-1452, :3601
  const porCve = new Map<string, string[]>();
  for (const k of claves) porCve.set(cveDe(k), [...(porCve.get(cveDe(k)) ?? []), k]);
  for (const [cve, ks] of porCve)
    if (ks.length > 1)
      bloqueos.push({
        id: `duplicado-${cve}`,
        que: `${ks.map(nombreDe).join(" y ")} son el mismo hilo en el NT: deja uno.`,
        cita: `${AL}:1447-1452, :3601`,
      });

  /* R3 · Al guardar, al menos un hilo salvo tipos 8 y 3.
   * AccionesLogotipos.cs:1749-1753  "Debe elegir por lo menos un color de hilo"
   * (mismo criterio en src/lib/alta-nt/contrato.ts:454) */
  if (claves.length === 0 && c.tipoLogotipo !== null && !TIPOS_SIN_HILOS.has(c.tipoLogotipo))
    bloqueos.push({
      id: "sin-hilos",
      que: "Falta al menos un color de hilo.",
      cita: `${AL}:1749-1753`,
    });

  // R4 · activos. :851-853
  for (const k of claves) {
    const h = buscarEnCatalogo(k);
    if (h?.erp && h.erp.activo === false)
      bloqueos.push({
        id: `inactivo-${k}`,
        que: `El hilo ${nombreDe(k)} está dado de baja en el NT: cámbialo.`,
        cita: `${AL}:851-853`,
      });
  }

  // R6
  const nonWoven = claves.filter(esNonWoven);
  if (c.tipoLogotipo === TIPO_IMPRESION) {
    // AccionesLogotipos.cs:3534-3539
    if (nonWoven.length > 0 && claves.length > nonWoven.length)
      bloqueos.push({
        id: "non-woven-mezcla",
        que: "Las tintas NON WOVEN no se combinan con otros colores.",
        cita: `${AL}:3534-3539`,
      });
    if (c.descripcionTela === null || c.descripcionTela.trim() === "") {
      avisos.push({ id: "sin-tela", que: AVISO_SIN_TELA });
    } else {
      // AccionesLogotipos.cs:3546-3563
      const cantidad = topeDeImpresion(c.descripcionTela);
      if (empiezaConDry(c.descripcionTela))
        avisos.push({ id: "dry-al-inicio", que: AVISO_DRY_AL_INICIO });
      const hayBlanco = claves.some((k) => cveDe(k) === BLANCO);
      const tope = hayBlanco ? cantidad : cantidad - 1;
      if (claves.length > tope)
        bloqueos.push({
          id: "tope-impresion",
          que: hayBlanco
            ? `Con blanco caben ${tope} tintas en esta tela; hay ${claves.length}.`
            : `Sin blanco caben ${tope} tintas en esta tela; hay ${claves.length}.`,
          cita: `${AL}:3546-3563; LogosModel.cs:270-295`,
        });
    }
  } else if (c.tipoLogotipo !== null && nonWoven.length > 0) {
    // AccionesLogotipos.cs:3573-3579
    bloqueos.push({
      id: "non-woven-fuera",
      que: "Las tintas NON WOVEN sólo van en impresión: quítalas.",
      cita: `${AL}:3573-3579`,
    });
  }

  // R4 · sin cve_color el alta queda pendiente. Spu_SolLogInsertaHilos.sql:19-21
  for (const k of claves)
    if (!cveColorDelErp(k) && !buscarEnCatalogo(k)?.erp?.cveColor)
      avisos.push({ id: `sin-cve-${k}`, que: avisoSinCve({ clave: k, nombre: nombreDe(k) }) });

  /* R7 · HUECO DECLARADO. El ERP exige tela de muestra (≥13 caracteres, salvo
   * tipo 6) antes de detectar colores (AccionesLogotipos.cs:3451-3477). Aquí no
   * hay un dato de tela de muestra del logotipo todavía: se avisa, no se bloquea. */
  if (c.tipoLogotipo !== TIPO_IMPRESION && c.tipoLogotipo !== 6 && !c.descripcionTela?.trim())
    avisos.push({
      id: "tela-muestra",
      que: "El NT pide la tela de muestra antes de elegir hilos. Aquí todavía no se captura: PENDIENTE.",
    });

  /* R8 · HUECO DECLARADO. La alerta de hilo del mismo tono que la prenda compara
   * claves contra Spu_CatalogoProdHilos, lista capturada a mano por SKU
   * (EditorPedido.cs:2768-2810; HilosRepository.cs:14-30). Esa lista NO está
   * exportada: no se puede revisar. Se dice; no se adivina por parecido de color. */
  if (claves.length > 0)
    avisos.push({
      id: "mismo-tono-prenda",
      que: "No se puede revisar si algún hilo es del mismo tono que la prenda: falta la lista del NT. PENDIENTE.",
    });

  return { bloqueos, avisos };
}
