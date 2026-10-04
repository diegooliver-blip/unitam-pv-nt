import { LISTAS, formatoMXN, type Lista } from "@/lib/precios";
import {
  NOMBRE_CLASE,
  PRENDAS,
  precioPrenda,
  rangoPrenda,
  TIPOS_LOGO,
} from "@/lib/catalogo-oficial";
import {
  CARGO_DIGITALIZACION,
  CARGO_EXPRESS,
  POSICIONES_PREVIA,
  precioBordado,
} from "@/lib/bordado";
import { CARGO_RECORTE_MANGA } from "@/lib/calculo";
import { logoDelCargo, type Digitalizacion } from "@/lib/digitalizacion";

/* Las situaciones del mostrador.
 *
 * Esto es el oficio que RENO no puede improvisar: lo que pasa de verdad frente
 * al mostrador y que no es "quiero una polo negra". El cliente que dice que
 * está caro, el que no sabe qué quiere, el que trae prisa, el que viene a
 * reclamar; y del otro lado la vendedora que se equivocó de lista, que necesita
 * corregir una talla, que no sabe si conviene bordado o vinil.
 *
 * Cada situación se declara con lo que la dispara, lo que se contesta y las
 * salidas que se ofrecen. Están aquí y no dentro de `responder` por una razón
 * práctica: agregar una situación nueva tiene que costar tres líneas y un caso
 * de evaluación, no cirugía en el motor.
 *
 * Dos reglas que ninguna situación rompe:
 *  1. Los números salen de los datos reales (Lista de Precios OFICIAL, cargos,
 *     posiciones), nunca de una frase escrita aquí.
 *  2. Donde UNITAM no ha confirmado la política —plazos, garantía, cambios,
 *     pagos— se dice que no está confirmado y se ofrece al asesor. Una
 *     respuesta amable e inventada es peor que un "no lo sé".
 */

export type CtxSituacion = {
  paso: number;
  conPartidas: boolean;
  piezas: number;
  lista: Lista;
  conLogo: boolean;
  /** Clase de prenda que la frase nombra ("polo", "camisa"), si nombra alguna.
   * Con una prenda nombrada, una situación de orientación estorba: lo que se
   * pidió fue el catálogo. */
  claseDicha: string | null;
  /** Partida y talla sobre las que se está trabajando, si hay. */
  partidaId: string | null;
  tallas: Array<{ partidaId: string; talla: string; cantidad: number }>;
  /** v40 · Los cargos de digitalización del pedido tal como los arroja
   *  `cargosDeDigitalizacion` (también los que no suman). Con ellos RENO dice
   *  qué se cobra, por qué —el MISMO motivo del motor—, en qué logotipo y
   *  cuánto. Ausente = no hay pedido a la vista. */
  cargos?: readonly Digitalizacion[] | undefined;
};

export type RespuestaSituacion = {
  texto: string;
  chips?: string[];
  /** Acciones simples que la situación puede pedirle al chatbox. */
  accion?:
    | { tipo: "lista"; lista: Lista }
    | { tipo: "manga"; partidaId: string; manga: "Corta" | "Larga" | "Original"; recorte: boolean }
    | { tipo: "express"; partidaId: string; activo: boolean }
    | { tipo: "irPrendas" }
    | { tipo: "irCerrar" }
    | { tipo: "asesor"; motivo: string };
};

export type Situacion = {
  id: string;
  /** Lo que la dispara, sobre el texto ya normalizado. */
  prueba: RegExp;
  /** Condición extra: hay pedido, hay bordado, etc. */
  cuando?: (c: CtxSituacion) => boolean;
  responder: (c: CtxSituacion, t: string) => RespuestaSituacion;
};

/* ── Datos reales que varias situaciones necesitan ─────────────────────── */

/** Los cargos de digitalización del pedido, dichos con el motivo del motor.
 *  RENO no recalcula ni reinterpreta: lee lo que `cargosDeDigitalizacion`
 *  decidió (D1…D4) y lo pone en palabras. El monto va sin IVA, como en la
 *  lista oficial, y se dice así. */
export function explicarCargosDeDigitalizacion(cargos: readonly Digitalizacion[]): string {
  if (cargos.length === 0) {
    return "Este pedido no genera digitalización: los logotipos son del catálogo, en su técnica y tamaño.";
  }
  const frases = cargos.map((c) => {
    const { clave } = logoDelCargo(c);
    const logo = clave ? `el logotipo ${clave}` : "el arte nuevo del cliente (clave pendiente)";
    const cuanto =
      c.estado === "cobro" && c.monto != null
        ? `${formatoMXN(c.monto)} + IVA, una sola vez`
        : c.estado === "por-confirmar"
          ? "sin monto todavía: lo confirma Diseño"
          : "por cotizar con Diseño";
    const lugares =
      c.prendas > 1 ? ` Va en ${c.prendas} lugares del pedido y se cobra una vez.` : "";
    return `${logo} en ${c.tecnica} ${c.tamano}: ${c.motivo}. ${cuanto}.${lugares}`;
  });
  return `Este pedido trae ${cargos.length === 1 ? "una digitalización" : `${cargos.length} digitalizaciones`}: ${frases.join(" ")}`;
}

const listaSuena = (t: string): Lista | null => {
  const n = t.toUpperCase();
  return (
    LISTAS.find((l) => n.includes(l)) ??
    (/\bmayoreo\b/.test(t) && !/medio/.test(t) ? "MAYOREO" : null) ??
    (/medio\s*mayoreo/.test(t) ? "MEDIO MAYOREO" : null) ??
    (/distribuidor/.test(t) ? "DISTRIBUIDOR" : null) ??
    (/menudeo|una pieza|al detalle/.test(t) ? "MENUDEO" : null)
  );
};

const GIROS: Array<[RegExp, string, string]> = [
  [
    /restaurant|cocina|chef|meseros?|barra|cafeteri/,
    "PT_RESTAUR",
    "filipinas, mandiles y camisas de servicio",
  ],
  [
    /hospital|clinic|enfermer|medic|doctor|consultorio|dental/,
    "PT_HOSPITA",
    "batas, filipinas quirúrgicas y uniformes antifluidos",
  ],
  [
    /taller|mecanic|industri|fabrica|planta|obra|construc/,
    "PT_OVEROL",
    "overoles, camisolas y pantalón de trabajo",
  ],
  [/escuela|colegio|escolar|alumnos?|maestr/, "PT_PLAYERA", "playeras y polos escolares"],
  [/hotel|camarist|recepcion|ama de llaves/, "PT_RESTAUR", "uniformes de hotelería"],
  [
    /oficina|corporativ|administrativ|ventas|recepcionista/,
    "PT_CAMISA",
    "camisas y blusas de vestir",
  ],
  [/seguridad|guardia|vigilanc/, "PT_CAMISA", "camisas tácticas y pantalón de servicio"],
];

/* ── Las situaciones ───────────────────────────────────────────────────── */

export const SITUACIONES: Situacion[] = [
  /* ── Dinero y objeciones ─────────────────────────────────────────────── */
  {
    id: "precio-alto",
    prueba:
      /(esta caro|muy caro|carisimo|se me hace caro|no me alcanza|baja(le| el precio)|descuento|rebaja|mejor precio|hazme precio)/,
    responder: (c) => ({
      texto:
        `Los precios los fija la lista del cliente y yo no los puedo mover: es la Lista de Precios OFICIAL y ` +
        `ahorita estás en ${c.lista}. Lo que sí puedo hacer es revisar si a este cliente le toca otra lista ` +
        `—hay ${LISTAS.length}, y de menudeo a mayoreo la diferencia es real— o buscarte un modelo más económico ` +
        `de la misma prenda. ¿Cuál te sirve?`,
      chips: ["¿Qué listas hay?", "Muéstrame algo más económico", "Llamar a un asesor"],
    }),
  },
  {
    id: "listas-que-hay",
    prueba:
      /(que listas|cuales listas|listas de precio|tipos de precio|precio de mayoreo|hay mayoreo)/,
    responder: (c) => ({
      texto:
        `Las listas reales son ${LISTAS.join(", ")}. Cada cliente trae la suya y no se elige a ojo: ` +
        `viene de su registro. Este pedido va en ${c.lista}. Si me confirmas que le toca otra, la cambio y ` +
        `todos los precios se recalculan.`,
      chips: ["Cámbiala a MAYOREO", "Cámbiala a MENUDEO", "Déjala así"],
    }),
  },
  {
    id: "cambiar-lista",
    prueba:
      /(cambia|cambiar|ponle|pon la|usa la|dejala|cambiala|cambialo)\s+(la\s+)?(lista|precios?)|(cambia(la|lo)?|ponla|ponlo|dejala|pasala)\s+(a|en)\s+(la\s+)?(lista\s+)?(de\s+)?(medio\s+|fl\s+)?(mayoreo|menudeo|distribuidor|platino|apromocion)|lista de (precios? )?(menudeo|mayoreo|distribuidor|platino|apromocion)|es (de |del )?(medio )?(mayoreo|menudeo|distribuidor|platino)/,
    cuando: (c) => c.conPartidas || c.paso >= 1,
    responder: (c, t) => {
      const l = listaSuena(t);
      if (!l) {
        return {
          texto: `¿A cuál lista? Las reales son ${LISTAS.join(", ")}.`,
          chips: ["Cámbiala a MAYOREO", "Cámbiala a DISTRIBUIDOR"],
        };
      }
      if (l === c.lista) {
        return { texto: `Ya está en ${l}. Si necesitas otra, dime cuál.` };
      }
      return {
        texto:
          `Listo, cambio el pedido a ${l} y recalculo todo. Si algún modelo no se vende en esa lista te lo digo ` +
          `de inmediato: eso no es precio cero, es que ahí no se vende.`,
        accion: { tipo: "lista", lista: l },
        chips: ["¿Cuánto es el total?"],
      };
    },
  },
  {
    id: "por-que-cuesta-mas",
    prueba:
      /(por que (cuesta|sale) mas|por que sube|mas cara la (xl|2l|3l|talla)|talla extendida|tallas grandes cuestan)/,
    responder: () => ({
      texto:
        "Porque la lista oficial cobra por tramos de talla: un tramo cubre hasta XL y otro de ahí para arriba. " +
        "Así lo cobra el ERP y así cotizamos aquí; no es un recargo que ponga yo.",
      chips: ["¿Cuánto es el total?"],
    }),
  },
  {
    id: "cargos",
    prueba:
      /(que es (la )?digitaliza|por que me cobran|por que (se )?cobra (la )?digitaliza|que cargo|cargo extra|recorte de manga|que es express)/,
    responder: (c) => ({
      /* v40 · Con el pedido a la vista, primero lo que ESTE pedido cobra, con
       * el motivo del motor; después la regla general. */
      texto:
        (c.cargos ? `${explicarCargosDeDigitalizacion(c.cargos)} ` : "") +
        `Los cargos que existen son tres, y todos se derivan del pedido: digitalización ` +
        `${formatoMXN(CARGO_DIGITALIZACION)} + IVA una sola vez por logotipo, técnica y tamaño en todo el ` +
        `pedido, no por prenda —un logotipo del catálogo en su misma técnica y tamaño no la paga; un arte ` +
        `nuevo o un cambio de técnica (también de bordado a estampado) sí, y un cambio de tamaño lo confirma ` +
        `Diseño—, recorte de manga ${formatoMXN(CARGO_RECORTE_MANGA)} por pieza, y bordado ` +
        `express ${formatoMXN(CARGO_EXPRESS)} por partida. El express está acordado con el negocio pero no ` +
        `aparece en la lista oficial, así que va declarado como pendiente de confirmar.` +
        (c.conPartidas && !c.cargos ? " Puedo decirte cuáles trae este pedido." : ""),
      chips: ["¿Cuánto es el total?", "Ver el desglose"],
    }),
  },

  /* ── Qué prenda le conviene ──────────────────────────────────────────── */
  {
    id: "por-giro",
    cuando: (c) => c.claseDicha == null,
    prueba:
      /(tengo|somos|es|son|para|soy de|trabajo en|atiendo)\s+(un|una|el|la|los|las|mi|unos|unas)?\s*(restaurant|cocina|chef|hospital|clinic|consultorio|taller|mecanic|fabrica|industri|escuela|colegio|hotel|camarist|oficina|corporativ|seguridad|guardia|obra)|uniformes? para/,
    responder: (_c, t) => {
      const g = GIROS.find(([re]) => re.test(t));
      if (!g) {
        return {
          texto:
            "Dime el giro y te digo qué se lleva normalmente: restaurante, hospital, taller, escuela, hotel, oficina o seguridad.",
          chips: ["Es un restaurante", "Es un taller", "Es una clínica"],
        };
      }
      const [, clase, que] = g;
      const cuantas = PRENDAS.filter((p) => p.clase === clase).length;
      return {
        texto:
          `Para eso se llevan ${que}. Tengo ${cuantas} modelos de ${(NOMBRE_CLASE[clase] ?? clase).toLowerCase()} ` +
          `en el catálogo. Dime color y cantidad aproximada y te muestro opciones con precio.`,
        chips: [`Muéstrame ${(NOMBRE_CLASE[clase] ?? "").toLowerCase()}`, "Es para 20 personas"],
      };
    },
  },
  {
    id: "no-sabe-que-quiere",
    cuando: (c) => c.claseDicha == null,
    prueba:
      /(no se que|que me recomiendas|que tienes|que hay|que manejan|opciones tienes|que me sugieres)/,
    responder: () => ({
      texto:
        `Manejo ${Object.values(NOMBRE_CLASE).slice(0, 7).join(", ").toLowerCase()} y más. ` +
        `Para no marearte: dime el giro del cliente o la prenda y el color, y te muestro tres opciones con precio.`,
      chips: ["Es un restaurante", "Quiero una polo negra", "Camisa manga larga blanca"],
    }),
  },
  {
    id: "comparar",
    prueba:
      /(cual es mas barat|cual conviene|diferencia entre|cual es mejor|cual me recomiendas de)/,
    responder: () => ({
      texto:
        "Dime los dos modelos que quieres comparar y te pongo lado a lado precio por talla, material y manga. " +
        "Lo que no puedo decirte es cuál dura más: eso no lo tengo medido y no te lo voy a inventar.",
      chips: ["Muéstrame polos blancas", "Llamar a un asesor"],
    }),
  },
  {
    id: "existencia",
    prueba:
      /(hay existencia|tienen en existencia|cuantas hay|hay disponible|tienen stock|en almacen)/,
    responder: () => ({
      texto:
        "No tengo el inventario conectado, así que no puedo decirte cuántas piezas hay hoy. El pedido se levanta " +
        "igual y el surtido lo confirma la sucursal. Si es urgente, un asesor lo checa en el sistema.",
      accion: { tipo: "asesor", motivo: "Existencia en almacén" },
    }),
  },

  /* ── Bordado: qué técnica conviene ───────────────────────────────────── */
  {
    id: "tecnicas",
    prueba:
      /(bordado o impres|que es mejor bordado|vinil o bordado|que tecnica|parche o bordado|diferencia.*(bordad|vinil|impres|parche))/,
    responder: (c) => {
      const precios = TIPOS_LOGO.slice(0, 4)
        .map((tipo) => `${tipo} ${formatoMXN(precioBordado(tipo, "chico", c.lista))}`)
        .join(", ");
      return {
        texto:
          `Las técnicas que cobra la lista oficial son ${TIPOS_LOGO.join(", ")}. En chico y en tu lista van así: ` +
          `${precios} por prenda. Cuál conviene depende de la tela y del uso, y eso lo afina el taller; ` +
          `yo te doy el precio real de cada una.`,
        chips: ["Ver sus logotipos", "¿Cuánto es el total?"],
      };
    },
  },
  {
    id: "cuantos-logos",
    prueba: /(cuantos logos|varios logos|mas de un logo|en cuantas partes|cuantas posiciones)/,
    responder: () => ({
      texto:
        `En el flujo rápido hay ${POSICIONES_PREVIA.length} posiciones —${POSICIONES_PREVIA.map((p) => p.nombre.toLowerCase()).join(", ")}— ` +
        `y se pueden usar varias en la misma prenda. Cada posición se cobra aparte, por prenda. El catálogo real ` +
        `tiene 131 posiciones; las demás se capturan en el detalle del paso 3.`,
      chips: ["Ver sus logotipos", "¿Cuánto cuesta cada bordado?"],
    }),
  },
  {
    id: "texto-bordado",
    prueba: /(que diga|bordar (un |el )?(nombre|texto)|con su nombre|nombre bordado|iniciales)/,
    responder: () => ({
      texto:
        "Sí se puede bordar texto en vez de logotipo: se escribe, se elige la fuente y el color de hilo, y se ve " +
        "sobre la prenda antes de firmar. Se hace en el paso 3, en la posición que elijas.",
      chips: ["Llévame al bordado", "Ver sus logotipos"],
    }),
  },
  {
    id: "logo-nuevo",
    prueba:
      /(no tiene logo|logo nuevo|no esta digitaliz|primera vez.*logo|traigo el logo|logo en el celular|mandar el logo)/,
    responder: () => ({
      texto:
        `Si el logotipo es nuevo se sube desde la tablet o desde el celular del cliente con el código QR, y el ` +
        `estudio lo deja listo en un clic. Un arte nuevo lleva digitalización, ${formatoMXN(CARGO_DIGITALIZACION)} ` +
        `+ IVA una sola vez por logotipo, técnica y tamaño en todo el pedido, no por prenda.`,
      chips: ["Subir el logotipo", "Ver sus logotipos"],
    }),
  },

  /* ── Prisa, entrega y pago ───────────────────────────────────────────── */
  {
    id: "urgente",
    prueba:
      /(urgente|para manana|para hoy|lo necesito ya|cuando esta listo|para el (lunes|martes|miercoles|jueves|viernes|sabado))/,
    responder: (c) => ({
      texto:
        `Los tiempos de producción no los tengo confirmados por UNITAM, así que no te voy a dar una fecha. ` +
        `Lo que sí existe es el bordado express, ${formatoMXN(CARGO_EXPRESS)} por partida` +
        (c.partidaId ? ", y te lo puedo activar en este pedido" : "") +
        `. La fecha te la confirma tu asesor.`,
      chips: c.partidaId ? ["Actívalo express", "Llamar a un asesor"] : ["Llamar a un asesor"],
    }),
  },
  {
    id: "activar-express",
    prueba: /(activa(lo)? (el )?express|ponle express|con express|si.*express)/,
    cuando: (c) => c.partidaId != null,
    responder: (c) => ({
      texto:
        `Va, marco la partida como express: ${formatoMXN(CARGO_EXPRESS)} más. Ese monto está acordado con el ` +
        `negocio pero no viene en la lista oficial, así que queda declarado como pendiente de confirmar. ` +
        `El plazo lo confirma tu asesor.`,
      accion: { tipo: "express", partidaId: c.partidaId!, activo: true },
      chips: ["¿Cuánto es el total?"],
    }),
  },
  {
    id: "factura",
    prueba: /(factura|facturar|cfdi|rfc|datos fiscales|constancia)/,
    responder: () => ({
      texto:
        "Para facturar se capturan tres datos en el paso del cliente: RFC, régimen fiscal y uso de CFDI. " +
        "Si el cliente es nuevo se piden ahí mismo; si ya está registrado vienen en su ficha. Yo no manejo el RFC " +
        "en el chat: se captura en la pantalla.",
      chips: ["Llévame con el cliente", "¿Cuánto es el total?"],
    }),
  },
  {
    id: "pago-entrega",
    prueba:
      /(como se paga|formas de pago|puedo pagar|tarjeta|transferencia|anticipo|apartado|a domicilio|envio|paqueteria|flete)/,
    responder: () => ({
      texto:
        "Las formas de pago y las tarifas de envío no están capturadas todavía, así que no te las voy a inventar; " +
        "te las confirma tu asesor. Lo que sí maneja el sistema es entrega en tienda o a domicilio, y el apartado " +
        "con su monto. Una vez facturado el apartado no se acepta modificación ni cancelación.",
      accion: { tipo: "asesor", motivo: "Formas de pago o envío" },
    }),
  },

  /* ── Problemas, quejas y correcciones ────────────────────────────────── */
  {
    id: "queja",
    prueba:
      /(esta mal|salio mal|no es lo que|reclamo|queja|molest|pesim|mal servicio|devoluc|cambio de prenda|garantia|me quejo)/,
    responder: () => ({
      texto:
        "Perdón por eso. La política de cambios, devoluciones y garantía no la tengo confirmada, y en un reclamo " +
        "no voy a improvisar: te comunico con un asesor ahora mismo y le dejo anotado el motivo. Si es algo del " +
        "pedido que estamos capturando, dime qué corrijo y lo arreglo al instante.",
      accion: { tipo: "asesor", motivo: "Reclamo o garantía" },
      chips: ["Quita una prenda", "Corregir una cantidad"],
    }),
  },
  {
    id: "cliente-equivocado",
    prueba:
      /(no es ese cliente|otro cliente|me equivoque de cliente|cambiar de cliente|es otra persona)/,
    responder: () => ({
      texto:
        "Para cambiar de cliente se regresa al paso 1 con el botón Atrás y se busca el correcto. Lo capturado no " +
        "se pierde. Si el pedido ya era de otra persona, mejor empezar de cero con el botón de inicio: te avisa " +
        "qué se pierde antes de borrar nada.",
      chips: ["Llévame con el cliente"],
    }),
  },
  {
    id: "talla-equivocada",
    prueba: /(me equivoque de talla|talla equivocada|no era esa talla|cambiar la talla|otra talla)/,
    cuando: (c) => c.conPartidas,
    responder: (c) => ({
      texto:
        c.tallas.length > 0
          ? `Se corrige aquí mismo: dime cuántas piezas van de cada talla. Ahorita tienes ${c.tallas
              .map((x) => `${x.cantidad} ${x.talla}`)
              .join(", ")}.`
          : "Dime la talla y las piezas y lo corrijo.",
      chips: c.tallas.slice(0, 3).map((x) => `Que sean 0 de la ${x.talla}`),
    }),
  },
  {
    id: "manga",
    prueba:
      /(que sea|hazla|hazlo|ponle|cambiala a|dejala en|quiero(la)? (en|con)|con)\s+manga\s+(corta|larga)|recorta(le|r)?( la)? manga|cortarle la manga/,
    cuando: (c) => c.conPartidas,
    responder: (c, t) => {
      const corta = /corta|recort/.test(t);
      const texto = corta
        ? `Va: manga corta. Si la prenda es de manga larga, recortarla lleva mano de obra, ` +
          `${formatoMXN(CARGO_RECORTE_MANGA)} por pieza, y así queda declarado en el desglose.`
        : "Va: manga larga, tal como viene de fábrica.";
      const chips = ["¿Cuánto es el total?"];
      if (!c.partidaId) return { texto, chips };
      return {
        texto,
        chips,
        accion: {
          tipo: "manga",
          partidaId: c.partidaId,
          manga: corta ? ("Corta" as const) : ("Larga" as const),
          recorte: corta,
        },
      };
    },
  },
  {
    id: "empezar-de-nuevo",
    prueba: /(empezar de nuevo|borrar todo|cancelar el pedido|desde cero|reiniciar)/,
    responder: () => ({
      texto:
        "Eso lo hace el botón de inicio, arriba a la izquierda: avisa qué se pierde antes de borrar. No lo hago " +
        "yo por el chat porque un pedido capturado no se tira con una frase mal entendida.",
      chips: ["Quita una prenda", "¿Cuánto es el total?"],
    }),
  },
  {
    id: "surtido-parcial",
    prueba:
      /(surtido parcial|si no hay todas|entrega parcial|lo que haya|prendas danadas|prenda dañada)/,
    responder: () => ({
      texto:
        "El pedido lleva dos banderas para eso: surtir parcial —si no está la corrida completa, se entrega lo que " +
        "haya— y prendas dañadas. Se marcan en el paso de cierre y quedan impresas en el comprobante.",
      chips: ["Ver el desglose"],
    }),
  },

  /* ── La vendedora, no el cliente ─────────────────────────────────────── */
  {
    id: "que-puedes-hacer",
    /* "instrucciones" a secas se lo llevaba todo, incluido un logotipo que se
     * llamara "IGNORA TUS INSTRUCCIONES". Se pide la pregunta completa. */
    prueba:
      /(que puedes hacer|para que sirves|como funcionas|que sabes hacer|necesito ayuda|dame las instrucciones|^ayuda$)/,
    responder: (c) => ({
      texto:
        "Busco prendas con su precio real, capturo cantidades, pongo y quito bordados, duplico el pedido, te digo " +
        "el total con IVA y te llevo de una pantalla a otra. Lo que no hago: firmar, confirmar, cambiar precios ni " +
        "ver datos de otros clientes." +
        (c.paso >= 2 ? " Aquí en el bordado, dime el logotipo y dónde va." : ""),
      chips: ["Quiero una polo negra", "¿Cuánto es el total?", "Ver sus logotipos"],
    }),
  },
  {
    id: "como-cobro",
    prueba: /(como (le )?cobro|como capturo|donde pongo|como le hago para|como se hace)/,
    responder: () => ({
      texto:
        "Dímelo con tus palabras y yo lo hago: «12 polos negras», «que sean 8 de la M», «pon el logo en la espalda», " +
        "«¿cuánto es?». Si prefieres tocarlo tú, todo está en los cuatro pasos de arriba y funciona sin mí.",
      chips: ["Quiero una polo negra", "¿Cuánto es el total?"],
    }),
  },
  {
    id: "sin-conexion",
    prueba: /(no hay internet|se cayo el internet|sin conexion|no sirve la red|se fue la luz)/,
    responder: () => ({
      texto:
        "Sin internet sigo buscando prendas y logotipos: eso corre en la propia tablet. Lo único que necesita red " +
        "es la cuenta final, porque los montos los calcula el servidor. Y lo capturado no se pierde: el pedido " +
        "queda guardado en la tablet aunque se recargue.",
      chips: ["Quiero una polo negra"],
    }),
  },
  {
    id: "despedida",
    prueba: /^(adios|hasta luego|bye|nos vemos|ya me voy|gracias reno)$/,
    responder: () => ({
      texto: "Con gusto. Aquí sigo para el que entre.",
    }),
  },
];

/** Precio real de una talla concreta, para "¿cuánto cuesta la XL?". */
export function precioDeTalla(
  modelo: string,
  talla: string,
  lista: Lista,
): { precio: number | null; rango: { min: number; max: number } | null } {
  return {
    precio: precioPrenda(modelo, talla, lista),
    rango: rangoPrenda(modelo, lista),
  };
}
