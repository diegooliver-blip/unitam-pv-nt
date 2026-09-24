import { clavePosicion } from "@/lib/ajuste-logo";
import { CLASE_PENDIENTE, NOMBRE_CLASE } from "@/lib/catalogo-oficial";
import { SKU_EDICION_MEXICO } from "@/lib/personalizacion-partida";
import { medidaEnTalla, posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";

/* ¿SE PUEDE COPIAR EL BORDADO DE ESTA PRENDA A LA OTRA? · la familia del ERP.
 *
 * ── QUÉ ES UNA «FAMILIA» ───────────────────────────────────────────────────
 *
 * La familia de una prenda en el ERP es su `Clasificacion`, que es el
 * `ITMCLSCD` de Dynamics GP filtrado a `PT_%`. No hay tabla de parentescos ni
 * jerarquía: una camisa es `PT_CAMISA` y un pantalón `PT_PANTALN`, y la
 * compatibilidad es IGUALDAD DE CADENA, nada más.
 *
 *   NT-ventas/Unitam.Core/Pedidos/Models/PedidoItemPersonalizacion.cs:32-37
 *     if (pedidoItem.Clasificacion != estilo.Clasificacion)
 *         throw new InvalidOperationException(
 *             "No se puede aplicar un estilo de clasificación diferente al elemento");
 *
 *   NT-ventas/Unitam.UI/Pedidos/UscPersonalizacion.cs:441 — el menú solo OFRECE
 *     los estilos cuya Clasificacion es la misma:
 *       this.EditorPedido.Estilos.Where(y => y.Clasificacion == this.PedidoItem.Clasificacion)
 *
 *   NT-ventas/Unitam.Core/Pedidos/Models/EditorPedido.cs:1941 — aplicar al grupo
 *     compara NORMALIZANDO:
 *       this.items.Where(x => x.Clasificacion.ToUpper() == estilo.Clasificacion.ToUpper())
 *
 * ── POR QUÉ AQUÍ SE NORMALIZA, Y QUÉ SE DECLARA A CAMBIO ───────────────────
 *
 * Dos de los tres sitios comparan sensible a mayúsculas y uno con `.ToUpper()`.
 * Aquí se compara con `trim()` + mayúsculas, como el tercero, por una razón
 * concreta: `ITMCLSCD` es `char` de ancho fijo en GP, así que arrastra espacios
 * a la derecha. Que el propio ERP escriba `this.Clasificacion.Trim().ToUpper()`
 * en `PedidoItem.cs:618-624` para decidir la manga corta prueba que el campo
 * llega sucio. Comparar en crudo rechaza copias legítimas por un espacio.
 *
 * Pero la comparación estricta existe y es la que tira la excepción al guardar.
 * Por eso el veredicto trae `diferenciaSoloDeFormato`: cuando las dos clases
 * son la misma normalizadas pero distintas en crudo, aquí se dice que SÍ y se
 * marca la bandera, para que la pantalla lo advierta en vez de que el pedido
 * reviente en el NT sin explicación.
 *
 * ── Y TRES RECHAZOS MÁS QUE NO MIRAN LA FAMILIA ────────────────────────────
 *
 * El caso real que se reporta —«son las dos camisas y no me deja»— casi nunca
 * es la familia. Son los otros tres, que miran el MODELO:
 *
 *   UscPersonalizacion.cs:470-473 — el SKU `CACGPULD0301C` («edición México»)
 *     está excluido a mano de toda personalización.
 *   UscPersonalizacion.cs:845 y :481 — `ValidaTipoLogoXTipoPrenda`: un modelo
 *     con `Id_TipoPrenda` 98 o 99 solo admite logotipo de tipo 7.
 *   UscPersonalizacion.cs:699-707 (mensajes en :809, :827, :837) —
 *     `ValidaMedidaEstilo`: la posición del estilo tiene que tener medidas
 *     configuradas PARA ESE MODELO.
 *
 * El tercero es hoy el caso NORMAL, no la excepción: 494 de las 512 prendas no
 * tienen ni una posición cargada (`posicionesDeLaPrenda` contesta `sin-datos`),
 * y las 18 que sí son todas `PT_PLAYERA`. Por eso su motivo está escrito para
 * que no parezca una falla del kiosko: es el catálogo del ERP el que no llega.
 */

/** Las cuatro razones por las que el ERP no deja copiar un bordado. */
export type MotivoDeRechazo =
  /** La `Clasificacion` no es la misma. `PedidoItemPersonalizacion.cs:32-37`. */
  | "otra-familia"
  /** El SKU excluido a mano de toda personalización. `UscPersonalizacion.cs:470-473`. */
  | "modelo-sin-personalizacion"
  /** `Id_TipoPrenda` 98/99: solo logotipo tipo 7. `UscPersonalizacion.cs:845`. */
  | "solo-logotipo-tipo-7"
  /** La posición no existe en el modelo o no tiene medidas ahí.
   *  `UscPersonalizacion.cs:699-707`. */
  | "posicion-sin-medidas"
  /** No es un rechazo del ERP: es que no tenemos el dato para decidir. */
  | "no-se-puede-saber";

/** Una prenda del pedido, con lo poco que hace falta para decidir. */
export type PrendaParaCopiar = {
  /** SKU real de la partida (13 caracteres: modelo + color). */
  sku: string;
  /** La `Clasificacion` = `ITMCLSCD`. Es el campo `clase` de `catalogo-oficial`. */
  clase: string;
  /** La talla de la partida. Sin ella no se puede revisar la medida de la
   *  posición, porque la medida es por talla. */
  talla?: string;
  /** `Id_TipoPrenda` de `pvuTiposPrendaDetalle`. NO lo tenemos exportado del
   *  ERP: `null` o ausente significa «no se preguntó», y así viaja. */
  idTipoPrenda?: number | null;
  /** Cómo llamarla en pantalla. Si falta se usa el SKU. */
  descripcion?: string;
};

/** Un bordado que se quiere copiar de una prenda a otra. */
export type BordadoACopiar = {
  /** La clave de la posición del catálogo (`clavePosicion`: línea+sublínea+clave). */
  clavePosicion: string;
  /** Cómo se lee la posición en mostrador. */
  descripcionPosicion?: string;
  /** `IdTipoLogotipo` del ERP. `null` = no se sabe. */
  idTipoLogotipo?: number | null;
};

export type PosicionQueNoCabe = {
  clavePosicion: string;
  descripcionPosicion: string;
  /** `"no-existe"` = esa posición no está en el modelo destino.
   *  `"sin-medida-en-la-talla"` = está, pero sin medida capturada en esa talla.
   *  `"catalogo-sin-cargar"` = el ERP no tiene NINGUNA posición de ese modelo. */
  falta: "no-existe" | "sin-medida-en-la-talla" | "catalogo-sin-cargar";
};

export type Copiado = {
  sePuede: boolean;
  /** `null` cuando sí se puede. */
  rechazo: MotivoDeRechazo | null;
  /** Por qué, en palabras de mostrador. Vacío cuando sí se puede. */
  motivo: string;
  /** Qué hacer en vez de rendirse. Vacío cuando no hay salida clara. */
  queHacer: string;
  /** Las posiciones que no caben en el destino. Vacío cuando no es ese el caso. */
  posicionesQueNoCaben: readonly PosicionQueNoCabe[];
  /** `true` cuando el veredicto se apoya en un dato que NO tenemos y por eso
   *  se contesta por lo seguro. La pantalla tiene que enseñarlo. */
  incierto: boolean;
  /** `true` cuando las dos clases solo difieren en espacios o mayúsculas: aquí
   *  se acepta, pero el `PedidoItemPersonalizacion` del NT compara en crudo. */
  diferenciaSoloDeFormato: boolean;
};

/** `ITMCLSCD` viene de un `char` de ancho fijo. Se normaliza como lo hace el
 *  propio ERP en `PedidoItem.cs:618-624`: `.Trim().ToUpper()`. */
export const normalizarClase = (clase: string): string => clase.trim().toUpperCase();

/** Los `Id_TipoPrenda` que solo admiten un tipo de logotipo.
 *  `UscPersonalizacion.cs:845`. */
export const TIPOS_PRENDA_RESTRINGIDOS: readonly number[] = [98, 99];

/** El único tipo de logotipo que admiten esos dos. `UscPersonalizacion.cs:845`. */
export const TIPO_LOGOTIPO_PERMITIDO_EN_RESTRINGIDOS = 7;

/** El SKU excluido a mano. Se reexporta del módulo que ya lo tenía leído para
 *  que no haya dos copias que se puedan desincronizar. */
export { SKU_EDICION_MEXICO };

/** Cómo se lee una clase en mostrador. Nunca devuelve el código pelón salvo
 *  que sea un código que el catálogo no conoce. */
export function nombreDeFamilia(clase: string): string {
  const c = normalizarClase(clase);
  if (c === "" || c === CLASE_PENDIENTE) return "sin familia declarada";
  return NOMBRE_CLASE[c] ?? c;
}

/** La compatibilidad del ERP, sola: igualdad de `Clasificacion`.
 *
 *  Devuelve `null` —no `false`— cuando alguna de las dos clases no se conoce,
 *  porque «no sé» y «no» no son lo mismo. `SIN_CLASE` es nuestro marcador de
 *  hueco (`catalogo-oficial.ts`), no un código del ERP: dos prendas marcadas
 *  así NO son parientes confirmadas, son dos incógnitas. */
export function mismaFamilia(a: string, b: string): boolean | null {
  if (!claseConocida(a) || !claseConocida(b)) return null;
  return normalizarClase(a) === normalizarClase(b);
}

/** `false` cuando la clase es el hueco declarado (`SIN_CLASE`) o viene vacía.
 *  No es lo mismo que «clase rara»: un código que el catálogo no conoce pero
 *  que el ERP sí mandó SÍ se puede comparar. */
export function claseConocida(clase: string): boolean {
  const c = normalizarClase(clase);
  return c !== "" && c !== CLASE_PENDIENTE;
}

const comoSeLlama = (p: PrendaParaCopiar): string =>
  (p.descripcion ?? "").trim() || p.sku.trim().toUpperCase() || "la prenda";

/** `true` si ese modelo está excluido a mano de toda personalización.
 *  `UscPersonalizacion.cs:470-473`: `this.PedidoItem.SKUTalla.Contains("CACGPULD0301C")`
 *  — es `Contains`, no igualdad, y por eso aquí también. */
export const esEdicionMexico = (sku: string): boolean =>
  sku.trim().toUpperCase().includes(SKU_EDICION_MEXICO);

/** Qué bordados de la lista NO admite un modelo de `Id_TipoPrenda` 98/99.
 *  Un bordado sin `idTipoLogotipo` no se puede juzgar y se devuelve aparte. */
export function bordadosFueraDeTipo(bordados: readonly BordadoACopiar[]): {
  rechazados: readonly BordadoACopiar[];
  sinTipoDeclarado: readonly BordadoACopiar[];
} {
  const rechazados: BordadoACopiar[] = [];
  const sinTipoDeclarado: BordadoACopiar[] = [];
  for (const b of bordados) {
    if (b.idTipoLogotipo === null || b.idTipoLogotipo === undefined) sinTipoDeclarado.push(b);
    else if (b.idTipoLogotipo !== TIPO_LOGOTIPO_PERMITIDO_EN_RESTRINGIDOS) rechazados.push(b);
  }
  return { rechazados, sinTipoDeclarado };
}

/** Qué posiciones del estilo no caben en el modelo destino.
 *
 *  Es la versión leíble de `ValidaMedidaEstilo` (`UscPersonalizacion.cs:699-707`),
 *  que pregunta si la posición tiene `Medidas` para el `IdTipoPrenda` del
 *  modelo. Nosotros no tenemos la tabla `IdTipoPrenda`; lo que sí tenemos es el
 *  volcado de posiciones por modelo genérico, que responde la misma pregunta
 *  desde el otro lado: si la posición no está entre las del modelo, o no tiene
 *  medida en esa talla, el ERP la va a rechazar igual. Es un PROXY y se declara
 *  como tal en `falta`. */
export function posicionesQueNoCaben(
  destino: PrendaParaCopiar,
  bordados: readonly BordadoACopiar[],
): readonly PosicionQueNoCabe[] {
  if (bordados.length === 0) return [];
  const delModelo = posicionesDeLaPrenda(destino.sku, { soloBordado: true });
  const nombre = (b: BordadoACopiar) => (b.descripcionPosicion ?? "").trim() || b.clavePosicion;

  if (delModelo.origen === "sin-datos") {
    return bordados.map((b) => ({
      clavePosicion: b.clavePosicion,
      descripcionPosicion: nombre(b),
      falta: "catalogo-sin-cargar" as const,
    }));
  }

  const fuera: PosicionQueNoCabe[] = [];
  for (const b of bordados) {
    const clave = b.clavePosicion.trim().toUpperCase();
    const p = delModelo.posiciones.find(
      (x) => clavePosicion(x).toUpperCase() === clave || x.clave.trim().toUpperCase() === clave,
    );
    if (!p) {
      fuera.push({
        clavePosicion: b.clavePosicion,
        descripcionPosicion: nombre(b),
        falta: "no-existe",
      });
      continue;
    }
    /* Sin talla no se puede juzgar la medida, y se deja pasar: el ERP tampoco
     * revisa tallas que el pedido no tiene. */
    if (!destino.talla) continue;
    if (medidaEnTalla(p, destino.talla) === null) {
      fuera.push({
        clavePosicion: b.clavePosicion,
        descripcionPosicion: nombre(b),
        falta: "sin-medida-en-la-talla",
      });
    }
  }
  return fuera;
}

const SIN_RECHAZO = {
  rechazo: null,
  motivo: "",
  queHacer: "",
  posicionesQueNoCaben: [] as readonly PosicionQueNoCabe[],
  incierto: false,
  diferenciaSoloDeFormato: false,
};

/** ¿Se puede copiar el bordado de una prenda a otra?
 *
 *  Los cuatro rechazos del ERP, en el ORDEN en que los aplica
 *  `UscPersonalizacion.cs:470-486`: primero el modelo excluido, luego el tipo
 *  de logotipo, luego las medidas. La familia va antes que todos porque el ERP
 *  ni siquiera OFRECE el estilo de otra clasificación (`:441`), y si se cuela
 *  el constructor tira excepción (`PedidoItemPersonalizacion.cs:32-37`).
 *
 *  `bordados` puede ir vacío: entonces solo se juzgan la familia y el modelo. */
export function sePuedeCopiarElBordado(
  origen: PrendaParaCopiar,
  destino: PrendaParaCopiar,
  bordados: readonly BordadoACopiar[] = [],
): Copiado {
  /* 1 · La familia. */
  const iguales = mismaFamilia(origen.clase, destino.clase);
  if (iguales === null) {
    const sinClase = [origen, destino].filter((p) => !claseConocida(p.clase));
    return {
      ...SIN_RECHAZO,
      sePuede: false,
      rechazo: "no-se-puede-saber",
      motivo:
        `No sabemos a qué familia pertenece ${sinClase.map(comoSeLlama).join(" ni ")}, ` +
        `y el NT solo copia bordados entre prendas de la misma familia.`,
      queHacer:
        "Captura el bordado a mano en la otra prenda, o pide a Sistemas la clase del modelo.",
      incierto: true,
    };
  }
  if (!iguales) {
    return {
      ...SIN_RECHAZO,
      sePuede: false,
      rechazo: "otra-familia",
      motivo:
        `${comoSeLlama(origen)} es ${nombreDeFamilia(origen.clase)} y ${comoSeLlama(destino)} es ` +
        `${nombreDeFamilia(destino.clase)}. El NT solo copia bordados dentro de la misma familia.`,
      queHacer: "Copia el bordado entre prendas de la misma familia, o captúralo a mano.",
    };
  }
  const diferenciaSoloDeFormato = origen.clase !== destino.clase;

  /* 2 · El modelo excluido a mano. Se revisan las dos: el ERP lo pregunta de la
   *     partida sobre la que se aplica, pero copiar TOCA las dos. */
  const excluido = esEdicionMexico(destino.sku)
    ? destino
    : esEdicionMexico(origen.sku)
      ? origen
      : null;
  if (excluido) {
    return {
      ...SIN_RECHAZO,
      sePuede: false,
      rechazo: "modelo-sin-personalizacion",
      motivo: `${comoSeLlama(excluido)} es edición México: ese modelo no acepta bordados.`,
      queHacer: "Elige otro modelo si el cliente quiere el logotipo bordado.",
      diferenciaSoloDeFormato,
    };
  }

  /* 3 · Id_TipoPrenda 98/99 → solo tipo 7. */
  const restringido =
    destino.idTipoPrenda !== null &&
    destino.idTipoPrenda !== undefined &&
    TIPOS_PRENDA_RESTRINGIDOS.includes(destino.idTipoPrenda);
  if (restringido) {
    const { rechazados, sinTipoDeclarado } = bordadosFueraDeTipo(bordados);
    if (rechazados.length > 0) {
      return {
        ...SIN_RECHAZO,
        sePuede: false,
        rechazo: "solo-logotipo-tipo-7",
        motivo:
          `${comoSeLlama(destino)} es de un tipo de prenda que solo admite un tipo de logotipo, ` +
          `y ${rechazados.length === 1 ? "uno de los bordados no es" : `${rechazados.length} de los bordados no son`} de ese tipo.`,
        queHacer: "Aplica en esta prenda solo el logotipo que sí admite, o captúralo a mano.",
        diferenciaSoloDeFormato,
      };
    }
    if (sinTipoDeclarado.length > 0) {
      return {
        ...SIN_RECHAZO,
        sePuede: false,
        rechazo: "no-se-puede-saber",
        motivo:
          `${comoSeLlama(destino)} es de un tipo de prenda restringido y no sabemos de qué tipo ` +
          `${sinTipoDeclarado.length === 1 ? "es el bordado" : "son los bordados"} que se quieren copiar.`,
        queHacer: "Confirma con Bordados antes de prometer la copia.",
        incierto: true,
        diferenciaSoloDeFormato,
      };
    }
  }

  /* 4 · Las medidas de la posición en ESE modelo. El caso normal, hoy. */
  const noCaben = posicionesQueNoCaben(destino, bordados);
  if (noCaben.length > 0) {
    const sinCargar = noCaben.every((p) => p.falta === "catalogo-sin-cargar");
    const lista = noCaben.map((p) => p.descripcionPosicion).join(", ");
    if (sinCargar) {
      return {
        sePuede: false,
        rechazo: "posicion-sin-medidas",
        motivo:
          `El NT todavía no tiene cargadas las medidas de bordado de ${comoSeLlama(destino)}. ` +
          `No es una falla de la tablet: el catálogo de posiciones del ERP hoy solo cubre Polo ` +
          `Caballero, 18 de las 512 prendas. Sin esas medidas no se puede prometer que el ` +
          `logotipo quede igual en esta prenda.`,
        queHacer: "Captura el bordado a mano y confirma la medida con Bordados antes de cerrar.",
        posicionesQueNoCaben: noCaben,
        incierto: true,
        diferenciaSoloDeFormato,
      };
    }
    const enLaTalla = noCaben.some((p) => p.falta === "sin-medida-en-la-talla");
    return {
      sePuede: false,
      rechazo: "posicion-sin-medidas",
      motivo: enLaTalla
        ? `En ${comoSeLlama(destino)} talla ${destino.talla} no hay medida capturada para: ${lista}.`
        : `${comoSeLlama(destino)} no tiene ${noCaben.length === 1 ? "la posición" : "las posiciones"}: ${lista}.`,
      queHacer: "Elige otra posición para esos logotipos, o consulta a Bordados.",
      posicionesQueNoCaben: noCaben,
      incierto: false,
      diferenciaSoloDeFormato,
    };
  }

  return { ...SIN_RECHAZO, sePuede: true, diferenciaSoloDeFormato };
}
