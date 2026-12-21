import type { Eleccion, Partida } from "@/lib/calculo";
import type { TamanoBordado } from "@/lib/bordado";
import { escalonCobrado } from "@/lib/escalon-cobrado";
import type { Lista } from "@/lib/precios";

/* LA DIGITALIZACIÓN COMO PRODUCTO DEL CATÁLOGO (Diego, 2026-11-04).
 *
 * El cliente que SÓLO quiere pagar la digitalización, sin prenda. Dos modos:
 *
 *   · logo ...... trae su logotipo (QR, base de UNITAM o laptop, el mismo
 *                 recorte y edición de hoy) pero NO se aplica a ninguna
 *                 prenda. Declara técnica, tamaño y posición PLANEADOS (sólo
 *                 contexto). Al NT: partida DIGITALIZACIO + pvpeddigit + alta
 *                 del logotipo (si es arte nuevo).
 *   · pendiente . paga la digitalización y el logotipo queda por subir. Al
 *                 NT: partida DIGITALIZACIO, SIN logotipo ni pvpeddigit, y en
 *                 pvpedobserv «PENDIENTE DE SUBIR LOGOTIPO».
 *
 * EL COBRO es el mismo de siempre (`digitalizacion.ts`, LG012A bordado /
 * LG013A impreso, $137.93 sin IVA en las 4 listas): UNA digitalización por
 * suelta. La suelta en modo logo usa la MISMA llave (arte + técnica + escalón
 * cobrado) que un logo de prenda: si el mismo pedido ya lo lleva en una
 * prenda, no se cobra dos veces. La pendiente no tiene arte: su llave es su id.
 *
 * Los montos NO viajan en la suelta: el servidor los calcula. */

/** C41 (comentario 12 de sucursal, 2026-12-21): una digitalización sola no es
 *  un pedido; nace como solicitud de logotipo (`solicitud-de-logotipo.ts`). El
 *  mismo texto en contrato, cierre y bridge. */
export const MENSAJE_DIGITALIZACION_SOLA =
  "Una digitalización sola se manda como solicitud de logotipo, no como pedido";

export const OBSERVACION_PENDIENTE_DE_LOGO = "PENDIENTE DE SUBIR LOGOTIPO";

export type ModoDigitalizacionSuelta = "logo" | "pendiente";

/** Una digitalización que se vende sola, como partida del pedido. */
export type DigitalizacionSuelta = {
  /** Id estable dentro del pedido (amarra la firma y la llave del cobro). */
  id: string;
  modo: ModoDigitalizacionSuelta;
  /** Modo logo: el logotipo como lo dejó el portal (logo/logoNombre/
   *  arteDelCliente/arte/mapaHilos/fondo/descripcion). `tipo` y `tamano` de
   *  aquí se IGNORAN: mandan `tecnica` y `tamanoPlaneado`. Ausente en modo
   *  pendiente. */
  eleccion?: Eleccion | undefined;
  /** Técnica planeada («Bordado dry action», «Impreso»…): decide el artículo
   *  de digitalización (LG012A / LG013A). */
  tecnica: string;
  /** Tamaño planeado (tarjeta). Con `eleccion.arte` en cm manda el escalón
   *  cobrado (`escalonCobrado`). */
  tamanoPlaneado: TamanoBordado;
  /** Dónde se piensa bordar. Sólo contexto: no se aplica a ninguna prenda. */
  posicionPlaneada?: { clave: string; descripcion: string } | undefined;
  /** «¿Algo más específico?» (Diego, 2026-11-06): las especificaciones que
   *  escribe quien atiende. Con logotipo van en la observación del alta
   *  (pvlogoobserv, el mismo destino que la nota del estudio de bordado);
   *  pendiente de logotipo, en las observaciones del pedido (pvpedobserv). */
  nota?: string | undefined;
  /** Lista de precios del cobro (la del encabezado al agregarla). */
  lista: Lista;
};

/** La elección con la que el motor cobra una suelta en modo logo: el logo del
 *  portal con la técnica y el tamaño planeados. `null` en modo pendiente o si
 *  aún no hay logotipo. */
export function eleccionDeSuelta(s: DigitalizacionSuelta): Eleccion | null {
  if (s.modo !== "logo" || !s.eleccion) return null;
  const e = s.eleccion;
  if (!e.logo && !e.arteDelCliente) return null;
  return { ...e, modo: "imagen", tipo: s.tecnica, tamano: tamanoDeSuelta(s), sinPosicion: false };
}

/** EL TAMAÑO QUE VALE (2026-11-05, PB p33: 28 × 25.5 cm salía «Chico»): con
 *  logotipo medido manda la medida con la regla del NT (`escalonCobrado`);
 *  sin medida, el que se eligió. */
export function tamanoDeSuelta(
  s: Pick<DigitalizacionSuelta, "modo" | "eleccion" | "tecnica" | "tamanoPlaneado">,
): TamanoBordado {
  if (s.modo !== "logo" || !s.eleccion) return s.tamanoPlaneado;
  return escalonCobrado({
    ...s.eleccion,
    modo: "imagen",
    tipo: s.tecnica,
    tamano: s.tamanoPlaneado,
  }) as TamanoBordado;
}

/** Lo que falta para que la suelta se pueda cobrar y mandar. Vacío = lista. */
export function faltasDeSuelta(s: DigitalizacionSuelta): string[] {
  const out: string[] = [];
  if (!s.tecnica.trim()) out.push("Falta la técnica planeada de la digitalización.");
  if (s.modo === "logo" && !eleccionDeSuelta(s))
    out.push("La digitalización «con logotipo» todavía no tiene logotipo.");
  return out;
}

/** pvpedobserv con «PENDIENTE DE SUBIR LOGOTIPO» sumado a lo que ya haya,
 *  si el pedido lleva alguna suelta en modo pendiente. */
export function observacionesConPendienteDeLogo(
  notas: readonly string[],
  sueltas: readonly (Pick<DigitalizacionSuelta, "modo"> & { nota?: string | undefined })[],
): string[] {
  const out = [...notas];
  const pendientes = sueltas.filter((s) => s.modo === "pendiente");
  if (pendientes.length === 0) return out;
  if (!out.includes(OBSERVACION_PENDIENTE_DE_LOGO)) out.push(OBSERVACION_PENDIENTE_DE_LOGO);
  /* Sin logotipo no hay alta ni pvlogoobserv: la especificación va aquí. */
  for (const s of pendientes) {
    const n = (s.nota ?? "").trim();
    const linea = n ? `Digitalización: ${n}` : "";
    if (linea && !out.includes(linea)) out.push(linea);
  }
  return out;
}

/** LA DIGITALIZACIÓN CON LOGOTIPO EN EL CAMINO DEL ARTE (2026-11-05). El cierre
 *  arma las fichas, los JPG y las altas del NT recorriendo las partidas
 *  (`fichasConArte`). Una suelta no tiene prenda, así que aquí se vuelve una
 *  partida SÓLO PARA ESE CAMINO: un renglón de 1 pieza con su logotipo en la
 *  posición planeada. No entra al cobro, al carrito ni al envío de partidas:
 *  ésos leen `digitalizaciones` aparte. Sin esto el JPG del logotipo no llega
 *  al NT y el alta sale sin imagen. */
/** Prefijo del id de esas partidas:  lo reconoce. */
export const ID_DEL_ARTE_DE_SUELTA = "digitalizacion-";

export function partidasDelArteDeSueltas(sueltas: readonly DigitalizacionSuelta[]): Partida[] {
  const out: Partida[] = [];
  for (const s of sueltas) {
    const e = eleccionDeSuelta(s);
    if (!e) continue;
    const posicion = s.posicionPlaneada?.clave.trim() || "DIGITALIZACION";
    out.push({
      id: `${ID_DEL_ARTE_DE_SUELTA}${s.id}`,
      grupo: "DIGITALIZACION",
      modelo: "",
      descripcion: "Digitalización sin prenda",
      color: "",
      genero: "",
      material: "",
      mangaBase: "",
      lista: s.lista,
      mc: false,
      express: false,
      costoCintas: 0,
      renglones: [
        {
          sku: "",
          talla: "",
          cantidad: 1,
          precio: 0,
          manga: "Original",
          recorte: false,
          elecciones: { [posicion]: e },
        } as Partida["renglones"][number],
      ],
    });
  }
  return out;
}
