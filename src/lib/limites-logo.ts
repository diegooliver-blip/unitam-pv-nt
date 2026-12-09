import { nombreDeLogo } from "@/lib/logos-norte-url";
import type { Partida } from "@/lib/calculo";
import { bordadosDeRenglon } from "@/lib/calculo";
import { claveLogotipo } from "@/lib/bordado";
import { partidasPorGrupos } from "@/lib/personalizacion/grupos-de-piezas";

/* Los límites físicos del logotipo · SolicitudLogotipos, Bordados y Pedidos
 * del ERP (2026-09-11).
 *
 * Un logotipo no es una imagen que se pega: es una puntada que una máquina
 * tiene que poder hacer. El ERP lo sabe y lo frena en cuatro lugares; la
 * plataforma no frenaba en ninguno, así que dejaba levantar pedidos que el
 * sistema de producción después rechaza — y para entonces el cliente ya se fue
 * con una fecha prometida.
 */

/* ── 1. Hilos ────────────────────────────────────────────────────────────── */

/** `AccionesLogotipos.cs:46 — private const int MAX_HILOS = 12;`
 *  Y al intentar el trece: "Solamente puedes elegir hasta 12 colores de hilos
 *  distintos" (:1511). No es una recomendación: es un tope. */
export const MAX_HILOS = 12;

export type ColorHilo = { nombre: string; clave: string };

export type RechazoHilo = { motivo: string };

/** Qué pasa al querer agregar un color de hilo más.
 *
 * Dos reglas del ERP a la vez: el tope de 12 (:1511) y el duplicado
 * ("Ya fue seleccionado el color de hilo ...", :1449). */
export function revisarHilo(actuales: readonly ColorHilo[], nuevo: ColorHilo): RechazoHilo | null {
  const mismo = actuales.find(
    (h) =>
      h.clave.trim() === nuevo.clave.trim() ||
      h.nombre.trim().toUpperCase() === nuevo.nombre.trim().toUpperCase(),
  );
  if (mismo) return { motivo: `El color ${mismo.nombre} ya está en este logotipo.` };
  if (actuales.length >= MAX_HILOS)
    return {
      motivo: `Un logotipo admite hasta ${MAX_HILOS} colores de hilo distintos. Ya van ${actuales.length}.`,
    };
  return null;
}

/** Lo que hay que decirle a quien trae un arte con demasiados tonos. El número
 *  sale del análisis de la imagen, no de una lista capturada. */
export function avisoDeTonos(tonos: number): string | null {
  if (tonos <= MAX_HILOS) return null;
  return `El arte trae ${tonos} tonos y un logotipo admite hasta ${MAX_HILOS} hilos distintos. Hay que reducir la paleta antes de mandarlo a bordado.`;
}

/* ── 2. Medidas ──────────────────────────────────────────────────────────── */

/* `AccionesLogotipos.cs` valida ancho y alto al salir del campo, y el tope
 * depende del tamaño y —en Mediano— de para qué es el logotipo:
 *
 *   Chico ............................ ancho ≤ 13 cm   alto ≤ 13 cm   (:3022, :3132)
 *   Mediano · Razón Social (Bata) .... ancho ≤ 23 cm   alto ≤  4 cm   (:3052, :3162)
 *   Mediano · Logo, pecho, espalda ... ancho ≤ 20 cm   alto ≤ 20 cm   (:3060, :3170)
 *   Extra Grande (tipo 8) ............ 27 < ancho ≤ 60  0 < alto ≤ 2.54 (:2994, :3104)
 *
 * El Extra Grande es el único con MÍNIMO: es una tira larga y baja, no un
 * logotipo grande. Por eso su alto tope es 2.54 cm y no 60.
 *
 * Grande no tiene tope en el código del ERP: no se inventa uno aquí.
 */

export type OpcionMediano = "razon-social" | "logo-pecho-espalda";

export type LimiteMedida = {
  anchoMin: number;
  anchoMax: number;
  altoMin: number;
  altoMax: number;
  /** Cómo se llama en la pantalla del ERP, para poder citarlo. */
  etiqueta: string;
};

export function limiteDe(
  tamano: string,
  opcion: OpcionMediano = "logo-pecho-espalda",
): LimiteMedida | null {
  const t = tamano.trim().toUpperCase();
  if (t === "CHICO")
    return { anchoMin: 0, anchoMax: 13, altoMin: 0, altoMax: 13, etiqueta: "Chico" };
  if (t === "MEDIANO")
    return opcion === "razon-social"
      ? {
          anchoMin: 0,
          anchoMax: 23,
          altoMin: 0,
          altoMax: 4,
          etiqueta: "Mediano · Razón Social (Bata)",
        }
      : {
          anchoMin: 0,
          anchoMax: 20,
          altoMin: 0,
          altoMax: 20,
          etiqueta: "Mediano · Logo, pecho, espalda",
        };
  if (t === "EXTRA GRANDE")
    return { anchoMin: 27, anchoMax: 60, altoMin: 0, altoMax: 2.54, etiqueta: "Extra Grande" };
  // Grande: el ERP no le pone tope. No se le inventa uno.
  return null;
}

export type FaltaMedida = { campo: "ancho" | "alto"; que: string };

/** Qué tiene de malo esta medida, en las palabras del ERP.
 *
 * Los mínimos son EXCLUSIVOS (el ERP usa `<=` para rechazar), los máximos son
 * inclusivos. Un valor en cero no se juzga: todavía no se captura. */
export function revisarMedida(
  tamano: string,
  ancho: number,
  alto: number,
  opcion: OpcionMediano = "logo-pecho-espalda",
): FaltaMedida[] {
  const lim = limiteDe(tamano, opcion);
  if (!lim) return [];
  const out: FaltaMedida[] = [];

  if (ancho > 0) {
    if (ancho > lim.anchoMax)
      out.push({
        campo: "ancho",
        que: `No puede pasar de ${lim.anchoMax} cm de ancho en ${lim.etiqueta}.`,
      });
    else if (lim.anchoMin > 0 && ancho <= lim.anchoMin)
      out.push({
        campo: "ancho",
        que: `En ${lim.etiqueta} el ancho tiene que ser mayor a ${lim.anchoMin} cm.`,
      });
  }
  if (alto > 0) {
    if (alto > lim.altoMax)
      out.push({
        campo: "alto",
        que: `No puede pasar de ${lim.altoMax} cm de alto en ${lim.etiqueta}.`,
      });
  }
  return out;
}

/* ── 3. El bordado 3D pide volumen ───────────────────────────── */

/** La clave de la variante 3D en el catálogo real: es la gorra bordada en 3D
 *  (`LOGOTIPO BORDADO GORRA 3D`, $77.59 MENUDEO), en
 *  `datos-reales/derivados/tamanos-logotipos-precios.json`. */
export const CLAVE_3D = "LG020A";

export const esVariante3D = (sku: string): boolean => sku.trim().toUpperCase() === CLAVE_3D;

/** `EditorPedido.cs:3239 ValidarLogo3D()`
 *
 * Suma las piezas de TODAS las partidas que llevan ESE MISMO logotipo en 3D.
 * Si el total no llega a 10, el pedido no pasa el guardado.
 *
 * POR QUÉ. El 3D se borda sobre una base de foam que se monta y se corta a
 * mano: montar el bastidor para tres gorras cuesta lo mismo que para treinta.
 * Abajo de diez piezas producción no lo toma.
 *
 * HUECO DECLARADO, y es de los importantes. Hoy esta regla NO puede dispararse,
 * porque la plataforma identifica el artículo de bordado por TÉCNICA × TAMAÑO
 * y eso no alcanza para distinguirlo: "Gorra + Chico" son DOS artículos
 * distintos —LG014A normal a $38.79 y LG020A en 3D a $77.59— y
 * `servicioLogo()` devuelve el primero que encuentra. La gorra 3D no se puede
 * elegir, así que tampoco se puede cobrar ni validar.
 *
 * No es el único caso: Bordado/Chico, Parche/Chico, Parche/Grande y el bordado
 * de texto tienen también varios artículos por combinación, con precios que van
 * de $48.28 a $116.38 para lo que la pantalla presenta como la misma opción.
 * Ver `variantesAmbiguas()` en src/lib/variantes-logo.ts.
 *
 * La regla queda escrita y probada para que muerda el día que la variante se
 * pueda elegir, en vez de tener que redescubrirla entonces. */
export const MINIMO_PIEZAS_3D = 10;

export type Falta3D = { logo: string; piezas: number };

/** Los logotipos 3D del pedido que no juntan el mínimo.
 *
 * Se cuenta por LOGOTIPO, no por partida: tres gorras aquí y ocho allá con el
 * mismo logo sí llegan a once y sí pasan. Eso es exactamente lo que hace el
 * ERP recorriendo `SelectMany(x => x.Personalizacion)`. */
export function falta3D(partidas: readonly Partida[]): Falta3D[] {
  const porLogo = new Map<string, { nombre: string; piezas: number }>();

  /* Con grupos de piezas cuentan las piezas de CADA grupo que lleva el logotipo. */
  for (const p of partidasPorGrupos(partidas)) {
    for (const r of p.renglones) {
      for (const e of bordadosDeRenglon(r)) {
        if (!esVariante3D(claveLogotipo(e.tipo, e.tamano))) continue;
        /* La llave agrupa; el nombre se lee. Si el arte llega del cliente sin
         * clave, `logoNombre` trae la imagen entera y NO puede ser la llave. */
        const llave = e.logo || nombreDeLogo(e.logo, e.logoNombre, "(arte sin clave)");
        const ya = porLogo.get(llave) ?? {
          nombre: nombreDeLogo(e.logo, e.logoNombre, llave),
          piezas: 0,
        };
        ya.piezas += r.cantidad;
        porLogo.set(llave, ya);
      }
    }
  }

  return [...porLogo.values()]
    .filter((x) => x.piezas < MINIMO_PIEZAS_3D)
    .map((x) => ({ logo: x.nombre, piezas: x.piezas }));
}

export function motivo3D(faltan: readonly Falta3D[]): string {
  if (faltan.length === 0) return "";
  const lista = faltan.map((f) => `${f.logo} va en ${f.piezas}`).join("; ");
  return `El bordado 3D pide mínimo ${MINIMO_PIEZAS_3D} piezas del mismo logotipo en todo el pedido: ${lista}. Producción no monta el bastidor por menos.`;
}

/* ── 4. Prendas que no aceptan logotipo ──────────────────────────────────── */

/** `UscPedidosEdit.cs:943` — "EL articulo es edición México, no acepta logos",
 *  y :914 lo mismo para cintas y personalización por estilo. El ERP lo detecta
 *  por el SKU: cualquier talla cuyo SKU contenga esta cadena. */
export const SKU_EDICION_MEXICO = "CACGPULD0301C";

export const esEdicionMexico = (sku: string): boolean =>
  sku.toUpperCase().includes(SKU_EDICION_MEXICO);

/** Si esta prenda no admite bordado, por qué. null = sí admite. */
export function motivoSinBordado(sku: string): string | null {
  if (esEdicionMexico(sku))
    return "Es edición México: no acepta logotipos, ni cintas, ni personalización por estilo.";
  return null;
}

/** Los renglones del pedido que llevan bordado sobre una prenda que no lo
 *  admite. Es un bloqueo: el ERP no deja siquiera abrir la ventana. */
export function bordadosImposibles(partidas: readonly Partida[]): { sku: string; que: string }[] {
  const out: { sku: string; que: string }[] = [];
  for (const p of partidasPorGrupos(partidas)) {
    for (const r of p.renglones) {
      const motivo = motivoSinBordado(r.sku);
      if (motivo && bordadosDeRenglon(r).length > 0) out.push({ sku: r.sku, que: motivo });
    }
  }
  return out;
}
