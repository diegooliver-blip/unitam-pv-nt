import { clavePosicion } from "@/lib/ajuste-logo";
import { CLASE_PENDIENTE, NOMBRE_CLASE } from "@/lib/catalogo-oficial";
import { SKU_EDICION_MEXICO } from "@/lib/personalizacion-partida";
import { genericoDeSku, medidaEnTalla, posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";
import { idTipoLogoDeTecnica, TIPO_LOGO } from "@/lib/erp/restricciones-posiciones";
import { TIPO_DE_PRENDA_DE_SKU10 } from "@/lib/erp/tipo-de-prenda-por-sku.generado";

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
 *   UscPersonalizacion.cs:845 y :481 — `ValidaTipoLogoXTipoPrenda` →
 *     `spu_ValTipoLogoXTipoPrenda` (base viva, 2026-12-04): ver
 *     `aceptaElTipoDeLogotipo` abajo. Hasta el 2026-12-04 aquí se decía «98 o
 *     99 solo admiten el tipo 7»: era una lectura corta del procedimiento.
 *   UscPersonalizacion.cs:699-707 (mensajes en :809, :827, :837) —
 *     `ValidaMedidaEstilo`: la posición del estilo tiene que tener medidas
 *     configuradas PARA ESE MODELO.
 *
 * Con el volcado real (2026-10-02) 498 de las 512 prendas tienen posiciones; las
 * 14 que no (calzado, 6 hospitalarias JQCS…, 1 blusa) contestan `sin-datos`. Su
 * motivo está escrito para que no parezca una falla del kiosko: es el catálogo
 * del ERP el que no llega.
 */

/** Las cuatro razones por las que el ERP no deja copiar un bordado. */
export type MotivoDeRechazo =
  /** La `Clasificacion` no es la misma. `PedidoItemPersonalizacion.cs:32-37`. */
  | "otra-familia"
  /** El SKU excluido a mano de toda personalización. `UscPersonalizacion.cs:470-473`. */
  | "modelo-sin-personalizacion"
  /** `spu_ValTipoLogoXTipoPrenda`: «El modelo no acepta este tipo de logotipo».
   *  (El nombre es histórico: la regla real está en `aceptaElTipoDeLogotipo`.) */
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
  /** `Id_TipoPrenda` de `pvuTiposPrendaDetalle`. Si no viene, se busca por el
   *  SKU padre en el volcado del ERP (`tipoDePrendaDelErp`). */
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
  /** `cve_logo`: el procedimiento exceptúa el Bordado cuya clave empieza con «LG». */
  cveLogo?: string | null;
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

/* ── `spu_ValTipoLogoXTipoPrenda` · QUÉ TÉCNICA ACEPTA CADA TIPO DE PRENDA ───
 *
 * Leído de la base viva con `OBJECT_DEFINITION` (2026-12-04; bitácora de
 * ingenieros, Prueba 6 · BOR-01). Parámetros: `@pCveLogo`, `@pIdTipoPrenda`,
 * `@pSKU10`. El tipo del logotipo es `pvuCatTipoLogotipo.Id_TipoLogo` de su
 * `pvcatlogotipos.tipo_Logo` (1 Bordado, 2 Bordado con Aplicación, 3 Impreso,
 * 4 Parche, 5 Gorra, 6 Pin, 7 Bordado dry action, 8 Vinil). Tres ramas, en
 * este orden (`if … else if … else if`):
 *
 *   1. `@pIdTipoPrenda` 98, 99, 102, 103 o 111 (Pescador Fortlauder ML, MC,
 *      Manga Larga, Manga Corta y King Ranch ML): tipos 1, 2, 5 y 6 → mensaje.
 *      Excepción: tipo 1 con clave que empieza con «LG» pasa.
 *   2. `@pIdTipoPrenda` 34 (Rompevientos): tipo 3 (Impreso) → mensaje.
 *   3. SKU JQHSCFWS6301C, JQHSDFWS6301D, JQHSCJFS6301C o JQHSDJFS6301D: tipo 3
 *      (Impreso) → mensaje.
 *
 * La rama del tipo 6 con SKU `PLCSCTPS64` está comentada en el procedimiento
 * («se quita la validacion por peticion de Bordados(Ruperto)»): no existe.
 * Mensaje literal: «El modelo no acepta este tipo de logotipo.» */

/** Los `Id_TipoPrenda` Fortlauder: no aceptan Bordado, Bordado con Aplicación,
 *  Gorra ni Pin. `spu_ValTipoLogoXTipoPrenda` (base viva 2026-12-04). */
export const TIPOS_PRENDA_RESTRINGIDOS: readonly number[] = [98, 99, 102, 103, 111];
export const TIPOS_LOGO_PROHIBIDOS_EN_RESTRINGIDOS: readonly number[] = [
  TIPO_LOGO.bordado,
  TIPO_LOGO.bordadoConAplicacion,
  TIPO_LOGO.gorra,
  TIPO_LOGO.pin,
];
/** Rompevientos: no acepta Impreso. */
export const TIPO_PRENDA_ROMPEVIENTOS = 34;
/** Los cuatro SKU que tampoco aceptan Impreso (se comparan sus primeros 13). */
export const SKUS_SIN_IMPRESO: readonly string[] = [
  "JQHSCFWS6301C",
  "JQHSDFWS6301D",
  "JQHSCJFS6301C",
  "JQHSDJFS6301D",
];
/** El mensaje del procedimiento, tal cual (sin el punto final). */
export const MENSAJE_TIPO_DE_LOGOTIPO = "El modelo no acepta este tipo de logotipo";

/** `Id_TipoPrenda` del SKU según `pvuTiposPrendaDetalle` (SKU padre de 10,
 *  volcado `tipo-de-prenda-por-sku.generado.ts`). `null` = el ERP no le tiene
 *  tipo de prenda: no entra a las ramas 1 y 2. */
export function tipoDePrendaDelErp(sku: string): number | null {
  return TIPO_DE_PRENDA_DE_SKU10[genericoDeSku(sku.trim().toUpperCase())] ?? null;
}

/** `spu_ValTipoLogoXTipoPrenda`: `true` = NumMensaje 0 (lo acepta). */
export function aceptaElTipoDeLogotipo(x: {
  idTipoPrenda: number | null | undefined;
  /** SKU de la partida (se comparan sus primeros 13). */
  sku?: string | null | undefined;
  idTipoLogo: number;
  /** `cve_logo`; vacío en un logotipo nuevo. */
  cveLogo?: string | null | undefined;
}): boolean {
  const prenda = x.idTipoPrenda ?? null;
  if (prenda != null && TIPOS_PRENDA_RESTRINGIDOS.includes(prenda)) {
    if (!TIPOS_LOGO_PROHIBIDOS_EN_RESTRINGIDOS.includes(x.idTipoLogo)) return true;
    return (
      x.idTipoLogo === TIPO_LOGO.bordado && (x.cveLogo ?? "").trim().toUpperCase().startsWith("LG")
    );
  }
  if (prenda === TIPO_PRENDA_ROMPEVIENTOS) return x.idTipoLogo !== TIPO_LOGO.impreso;
  if (SKUS_SIN_IMPRESO.includes((x.sku ?? "").trim().toUpperCase().slice(0, 13)))
    return x.idTipoLogo !== TIPO_LOGO.impreso;
  return true;
}

/** ¿Esta TÉCNICA del menú se puede poner en esta prenda? El tipo de prenda sale
 *  del ERP por el SKU. `cveLogo` sólo si es un logotipo existente. */
export function tecnicaPermitidaEnLaPrenda(
  sku: string,
  tecnica: string,
  cveLogo?: string | null,
): boolean {
  return aceptaElTipoDeLogotipo({
    idTipoPrenda: tipoDePrendaDelErp(sku),
    sku,
    idTipoLogo: idTipoLogoDeTecnica(tecnica),
    cveLogo,
  });
}

/** De una lista de técnicas, las que el ERP acepta en esa prenda (el estudio
 *  sólo ofrece ésas). */
export function tecnicasPermitidasEnLaPrenda<T extends string>(
  sku: string,
  tecnicas: readonly T[],
): T[] {
  return tecnicas.filter((t) => tecnicaPermitidaEnLaPrenda(sku, t));
}

/** El bloqueo en palabras de mostrador (o null si se acepta): el mensaje del
 *  ERP más qué se intentó y qué sí se puede. */
export function bloqueoPorTipoDeLogotipo(
  sku: string,
  tecnica: string,
  cveLogo: string | null | undefined,
  tecnicas: readonly string[],
): string | null {
  if (tecnicaPermitidaEnLaPrenda(sku, tecnica, cveLogo)) return null;
  const si = tecnicasPermitidasEnLaPrenda(sku, tecnicas);
  const clave = (cveLogo ?? "").trim();
  const quien = clave ? `${clave} es ${tecnica}` : tecnica;
  const acepta = si.length ? ` Esta prenda sólo acepta: ${si.join(", ")}.` : "";
  return `${MENSAJE_TIPO_DE_LOGOTIPO} (${quien}).${acepta}`;
}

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

/** Los logotipos de UNA partida cuya técnica el ERP no acepta en ese modelo
 *  (un mensaje por caso distinto). Los textos no entran: su clave es
 *  LG006A/LG007A y el procedimiento exceptúa las claves «LG». Lo leen el
 *  estudio («Generar»), el menú de tamaño y el cierre («Levantar»). */
export function tecnicasQueLaPartidaNoAcepta(
  partida:
    | {
        renglones: readonly {
          sku: string;
          cantidad: number;
          elecciones: Record<
            string,
            {
              modo: string;
              tipo: string;
              logo: string;
              arteDelCliente: boolean;
              sinPosicion?: boolean | undefined;
            }
          >;
        }[];
      }
    | undefined,
  tecnicas: readonly string[],
): string[] {
  if (!partida) return [];
  const out = new Set<string>();
  for (const r of partida.renglones) {
    if (r.cantidad <= 0) continue;
    for (const e of Object.values(r.elecciones)) {
      if (e.modo !== "imagen" || e.sinPosicion || (!e.logo && !e.arteDelCliente)) continue;
      const b = bloqueoPorTipoDeLogotipo(r.sku, e.tipo, e.arteDelCliente ? null : e.logo, tecnicas);
      if (b) out.add(b);
    }
  }
  return [...out];
}

/** Qué bordados de la lista NO acepta la prenda destino
 *  (`aceptaElTipoDeLogotipo`). Un bordado sin `idTipoLogotipo` no se puede
 *  juzgar y se devuelve aparte. */
export function bordadosFueraDeTipo(
  bordados: readonly BordadoACopiar[],
  destino: Pick<PrendaParaCopiar, "sku" | "idTipoPrenda">,
): {
  rechazados: readonly BordadoACopiar[];
  sinTipoDeclarado: readonly BordadoACopiar[];
} {
  const idTipoPrenda = destino.idTipoPrenda ?? tipoDePrendaDelErp(destino.sku);
  const rechazados: BordadoACopiar[] = [];
  const sinTipoDeclarado: BordadoACopiar[] = [];
  for (const b of bordados) {
    if (b.idTipoLogotipo === null || b.idTipoLogotipo === undefined) sinTipoDeclarado.push(b);
    else if (
      !aceptaElTipoDeLogotipo({
        idTipoPrenda,
        sku: destino.sku,
        idTipoLogo: b.idTipoLogotipo,
        cveLogo: b.cveLogo,
      })
    )
      rechazados.push(b);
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

  /* 3 · `spu_ValTipoLogoXTipoPrenda`: el tipo de logotipo que la prenda acepta. */
  const tipoDestino = destino.idTipoPrenda ?? tipoDePrendaDelErp(destino.sku);
  const conRegla =
    (tipoDestino != null &&
      (TIPOS_PRENDA_RESTRINGIDOS.includes(tipoDestino) ||
        tipoDestino === TIPO_PRENDA_ROMPEVIENTOS)) ||
    SKUS_SIN_IMPRESO.includes(destino.sku.trim().toUpperCase().slice(0, 13));
  if (conRegla) {
    const { rechazados, sinTipoDeclarado } = bordadosFueraDeTipo(bordados, destino);
    if (rechazados.length > 0) {
      return {
        ...SIN_RECHAZO,
        sePuede: false,
        rechazo: "solo-logotipo-tipo-7",
        motivo:
          `${MENSAJE_TIPO_DE_LOGOTIPO}: ${comoSeLlama(destino)} no admite ` +
          `${rechazados.length === 1 ? "uno de los bordados" : `${rechazados.length} de los bordados`} por su técnica.`,
        queHacer: "Aplica en esta prenda solo una técnica que sí admite, o captúralo a mano.",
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
          `No es una falla de la tablet: el catálogo de posiciones del ERP no tiene posiciones ` +
          `para este modelo. Sin esas medidas no se puede prometer que el ` +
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
