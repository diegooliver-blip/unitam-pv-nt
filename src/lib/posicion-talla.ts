import { AROS_CONOCIDOS, aroConocido } from "@/lib/medidas-aro";

/* Lo que cabe en ESTA posición, en ESTA talla · módulos Posiciones,
 * CatLetrasTamanios, CatProductoHilos y ColoresHilos del ERP (2026-09-14).
 *
 * La plataforma ofrece hoy una sola lista de posiciones para toda prenda y una
 * sola medida máxima por posición. El ERP no trabaja así, y la diferencia no es
 * de precisión: es de significado.
 *
 *  1. La posición pertenece a una prenda —grupo, tipo de prenda y región del
 *     cuerpo—, no al catálogo en general.
 *  2. La medida máxima está tabulada TALLA POR TALLA y en dos escalas que corren
 *     en paralelo: la numérica (32, 34, 36…) y la alfa (CH, M, G…).
 *  3. Esa medida no siempre quiere decir lo mismo. Hay cuatro modos: centímetros
 *     libres de ancho y alto, o un diámetro de aro —el bastidor donde se tensa
 *     la prenda— que puede venir solo, o acompañando un alto, o acompañando un
 *     ancho.
 *  4. El texto bordado se mide sumando el ancho tabulado de cada letra en su
 *     tipo de letra, más las separaciones entre letras.
 *  5. El color de hilo depende del producto.
 *
 * QUÉ SE ROMPE SIN ESTO. Un logotipo que cabe en la talla G y no en la CH se
 * levanta igual, se borda, y la prenda chica sale con el logotipo montado sobre
 * la costura. Un aro leído como si fueran centímetros da un número creíble y
 * equivocado. Un texto con una letra que la máquina no tiene se cobra, se manda
 * a producción y regresa. Ninguno de los tres avisa: los tres se ven bien en
 * pantalla y se descubren en el área de bordado o en el mostrador, cuando la
 * clienta ya firmó.
 *
 * QUÉ NO SE INVENTA. Las filas de los cuatro catálogos no las tenemos. Aquí no
 * hay una sola medida, letra ni hilo escrito a ojo: las funciones reciben el
 * catálogo y, mientras llegue vacío, dicen que no se puede prometer una medida.
 * Ver `conocimiento/negocio/reglas-posiciones-bordado.md` §Lo que hay que
 * pedirle a sistemas.
 *
 * La holgura del aro y el truncado no se repiten aquí: viven en
 * `src/lib/medidas-aro.ts`, y de ahí sale la lista de aros que esto valida.
 */

/* ── 1. La posición es de una prenda ─────────────────────────────────────── */

/** Las dos escalas de talla que UNITAM maneja a la vez. El ERP las guarda en
 *  columnas separadas del mismo renglón (`Talla.cs`: `Nu*` y `Al*`). */
export type Escala = "numerica" | "alfa";

/** Unitalla. Solo existe en la escala alfa y es excluyente: si la prenda es
 *  unitalla no hay otras tallas (`PosicionEditEditor.cs:236-247 — UniTalla()`). */
export const TALLA_UNICA = "UN";

/** `Unitam.UI/Posiciones/UscPosicionesEdit.cs:583-591`
 *
 *     if (sublinea.IdSubLinea == "05" || sublinea.IdSubLinea == "09")
 *     { ... "La sublinea Impreso DTF y Vinil Reflejante no acepta medidas en Diametros." }
 *
 * No es una regla de captura, es física: el DTF y el vinil se prensan, no se
 * bordan, así que no hay bastidor que montar. El ERP además les apaga el
 * girado, por lo mismo. */
export const SUBLINEAS_SIN_ARO: ReadonlyArray<{ id: string; nombre: string }> = [
  { id: "05", nombre: "Impreso DTF" },
  { id: "09", nombre: "Vinil Reflejante" },
];

export const aceptaAro = (idSubLinea: string): boolean =>
  !SUBLINEAS_SIN_ARO.some((s) => s.id === idSubLinea.trim());

export function motivoSubLineaSinAro(idSubLinea: string): string | null {
  const sub = SUBLINEAS_SIN_ARO.find((s) => s.id === idSubLinea.trim());
  if (!sub) return null;
  return `${sub.nombre} no se borda, se prensa: no hay aro que montar, así que esta posición se mide en centímetros y no en diámetro.`;
}

/** Una medida máxima, para una talla concreta de una escala concreta.
 *
 * Los tres números salen tal cual de las columnas del ERP. Cuál de ellos
 * significa qué lo decide el modo de medida de la posición, no este tipo.
 * Cero es «no capturado»: el ERP borra las tres al desmarcar la talla
 * (`UscGridTallas.cs:56-74`). */
export type MedidaDeTalla = {
  escala: Escala;
  talla: string;
  anchoCm: number;
  altoCm: number;
  diametroCm: number;
};

/** Una posición del catálogo, como la guarda el ERP.
 *
 * `est` es 2 cuando está dada de baja (`UscPosicionesEdit.cs:462`): la posición
 * no se borra nunca, se jubila, porque los pedidos viejos la siguen citando. */
export type PosicionDePrenda = {
  idPosicionPrenda: number;
  idGrupo: string;
  idTipoPrenda: number;
  idRegion: number;
  idLinea: string;
  idSubLinea: string;
  posc: string;
  descripcion: string;
  especificacion: string;
  /** `C_Diametro`: "S" se mide con aro, "N" en centímetros libres. */
  cDiametro: string;
  /** `V_Diametro`: "" el aro va solo, "W" va en el ancho, "H" va en el alto. */
  vDiametro: string;
  principal: boolean;
  girado: boolean;
  est: number;
  medidas: readonly MedidaDeTalla[];
};

/** `Unitam.Core/Posiciones/DTO/Posicion.cs:35-38`
 *
 *     public string PosicionCompleta { get { return $"{this.IdLinea}{this.IdSubLinea}{this.Posc}"; } }
 *
 * La llave de una posición son tres campos pegados, y los dos primeros son de
 * la PRENDA. La «espalda» de una playera y la «espalda» de una bata son dos
 * renglones distintos con dos juegos de medidas distintos. */
export const clavePosicion = (p: { idLinea: string; idSubLinea: string; posc: string }): string =>
  `${p.idLinea}${p.idSubLinea}${p.posc}`;

export const POSICION_DADA_DE_BAJA = 2;
export const posicionVigente = (p: PosicionDePrenda): boolean => p.est !== POSICION_DADA_DE_BAJA;

/** Las posiciones que se le pueden ofrecer a la trabajadora para ESTA prenda.
 *
 * El ERP nunca lista posiciones sin saber antes de qué prenda son: filtra por
 * grupo y tipo de prenda, y todavía por región del cuerpo
 * (`IPosicionEditRepository.cs:15 — ObtienePosicionesPorRegion`). La región es
 * opcional aquí porque en mostrador se elige después, sobre la foto. */
export function posicionesDeLaPrenda(
  catalogo: readonly PosicionDePrenda[],
  prenda: { idGrupo: string; idTipoPrenda: number; idRegion?: number },
): PosicionDePrenda[] {
  return catalogo.filter(
    (p) =>
      posicionVigente(p) &&
      p.idGrupo === prenda.idGrupo &&
      p.idTipoPrenda === prenda.idTipoPrenda &&
      (prenda.idRegion === undefined || p.idRegion === prenda.idRegion),
  );
}

/** `UscPosicionesEdit.cs:72 — this.bo.NumPosicionesPrincipales = 5;`
 *  y :1165-1176 — "Solo puede marcar 5 posiciones como principales."
 *
 * La posición principal es la que se puede traer preseleccionada sin inventar
 * nada. El tope se cuenta sobre la lista que se está viendo, que en el ERP es
 * la de una región. */
export const TOPE_PRINCIPALES = 5;

export const principalesDe = (lista: readonly PosicionDePrenda[]): PosicionDePrenda[] =>
  lista.filter((p) => p.principal);

/** `null` cuando todavía caben más. Se revisa solo al MARCAR: el ERP llama al
 *  validador únicamente cuando la casilla venía apagada
 *  (`UscGridPosiciones.cs:40-47`), porque si no, con cinco marcadas ya no se
 *  podría corregir ninguna. */
export function motivoDemasiadasPrincipales(
  lista: readonly PosicionDePrenda[],
  marcando: boolean,
): string | null {
  if (!marcando) return null;
  if (principalesDe(lista).length < TOPE_PRINCIPALES) return null;
  return `Solo se pueden dejar ${TOPE_PRINCIPALES} posiciones principales. Hay que quitar una antes de marcar otra.`;
}

/* ── 2. El modo de medida: qué significa cada número ──────────────────────── */

/** `Unitam.Core/SolicitudLogotipos/DTO/MedidasPosicItem.cs:73-100 — TamanoMaximo`
 *
 *     if (this.CDiametro == "S") {
 *       if (this.VDiametro == "W") dimensiones = "Diámetro: " + Ancho + " Alto: " + Alto;
 *       else if (this.VDiametro == "H") dimensiones = "Ancho: " + Ancho + " Diámetro: " + Alto;
 *       else dimensiones = "Diámetro: " + Diametro;
 *     } else dimensiones = "Ancho: " + Ancho + " Alto: " + Alto;
 *
 * ESTE ES EL AMARRE. Las columnas del ERP se llaman Ancho, Alto y Diámetro,
 * pero la columna Ancho no siempre guarda un ancho: en el modo «aro en ancho»
 * guarda un diámetro de bastidor. Leer esa celda como centímetros da un número
 * que se puede escribir en un pedido y que nadie va a sospechar. */
export type ModoDeMedida = "ancho-y-alto" | "diametro" | "diametro-en-ancho" | "diametro-en-alto";

export function modoDeMedida(cDiametro: string, vDiametro: string): ModoDeMedida {
  if (cDiametro.trim().toUpperCase() !== "S") return "ancho-y-alto";
  const v = vDiametro.trim().toUpperCase();
  if (v === "W") return "diametro-en-ancho";
  if (v === "H") return "diametro-en-alto";
  return "diametro";
}

export const modoDePosicion = (p: PosicionDePrenda): ModoDeMedida =>
  modoDeMedida(p.cDiametro, p.vDiametro);

/** El tope de una posición para una talla, ya interpretado. Cada variante trae
 *  solo los números que en ese modo significan algo. */
export type Tope =
  | { readonly modo: "ancho-y-alto"; readonly anchoCm: number; readonly altoCm: number }
  | { readonly modo: "diametro"; readonly aroCm: number }
  | { readonly modo: "diametro-en-ancho"; readonly aroCm: number; readonly altoCm: number }
  | { readonly modo: "diametro-en-alto"; readonly anchoCm: number; readonly aroCm: number };

export function topeDeMedida(modo: ModoDeMedida, medida: MedidaDeTalla): Tope {
  switch (modo) {
    case "diametro":
      return { modo, aroCm: medida.diametroCm };
    case "diametro-en-ancho":
      return { modo, aroCm: medida.anchoCm, altoCm: medida.altoCm };
    case "diametro-en-alto":
      return { modo, anchoCm: medida.anchoCm, aroCm: medida.altoCm };
    case "ancho-y-alto":
      return { modo, anchoCm: medida.anchoCm, altoCm: medida.altoCm };
  }
}

const unDecimal = (cm: number): string => cm.toFixed(1);

/** Cómo se le dice el tope a quien está levantando el pedido.
 *
 * El ERP escribe «Diámetro» donde hay aro y «Ancho»/«Alto» donde hay
 * centímetros, y esa distinción se conserva palabra por palabra: es lo único
 * que separa una medida de bastidor de una medida de tela. */
export function describirTope(tope: Tope): string {
  switch (tope.modo) {
    case "diametro":
      return `Diámetro ${unDecimal(tope.aroCm)} cm (aro)`;
    case "diametro-en-ancho":
      return `Diámetro ${unDecimal(tope.aroCm)} cm (aro) · Alto ${unDecimal(tope.altoCm)} cm`;
    case "diametro-en-alto":
      return `Ancho ${unDecimal(tope.anchoCm)} cm · Diámetro ${unDecimal(tope.aroCm)} cm (aro)`;
    case "ancho-y-alto":
      return `Ancho ${unDecimal(tope.anchoCm)} cm · Alto ${unDecimal(tope.altoCm)} cm`;
  }
}

/** Los aros que el modo convierte en obligatorios. `UscPosicionesEdit.cs:1185-1255`
 *  valida contra la lista de aros SOLO la columna que el modo usa como aro, y
 *  solo cuando la posición se mide con aro. Con `C_Diametro = "N"` el ancho y
 *  el alto son centímetros libres y no se validan contra nada: eso matiza lo
 *  que quedó dicho en `posiciones-y-aros.md`. */
export function faltaEnLaMedida(modo: ModoDeMedida, medida: MedidaDeTalla): string[] {
  const faltas: string[] = [];
  const exigirAro = (cm: number, donde: string) => {
    if (cm === 0) {
      faltas.push(`Falta el diámetro de aro de la talla ${medida.talla}.`);
    } else if (!aroConocido(cm)) {
      faltas.push(
        `El ${donde} de la talla ${medida.talla} dice ${unDecimal(cm)} cm y eso no es un aro. Los bastidores que existen son ${AROS_CONOCIDOS.join(", ")} cm.`,
      );
    }
  };
  const exigirCm = (cm: number, que: string) => {
    if (cm === 0) faltas.push(`Falta el ${que} de la talla ${medida.talla}.`);
  };

  switch (modo) {
    case "diametro":
      exigirAro(medida.diametroCm, "diámetro");
      break;
    case "diametro-en-ancho":
      exigirAro(medida.anchoCm, "ancho");
      exigirCm(medida.altoCm, "alto");
      break;
    case "diametro-en-alto":
      exigirCm(medida.anchoCm, "ancho");
      exigirAro(medida.altoCm, "diámetro");
      break;
    case "ancho-y-alto":
      exigirCm(medida.anchoCm, "ancho");
      exigirCm(medida.altoCm, "alto");
      break;
  }
  return faltas;
}

/** `PosicionEditEditor.cs:249-282 — ValidaCapturaMedida` y
 *  `UscPosicionesEdit.cs:569-573` — "Falta capturar Medidas. Favor de revisar
 *  las tallas seleccionadas."
 *
 * Una talla marcada sin medida no se guarda. El ERP exige el diámetro cuando
 * mide por aro puro, y ancho Y alto en los otros tres modos. */
export function faltanMedidasDeTallas(posicion: PosicionDePrenda): string[] {
  const modo = modoDePosicion(posicion);
  return posicion.medidas.flatMap((m) => faltaEnLaMedida(modo, m));
}

/** `UscGridTallas.cs:56-74` y `PosicionEditEditor.cs:196-208`
 *
 * Desmarcar una talla borra sus tres medidas en el acto. No se conserva «por si
 * acaso»: una medida que sobrevive a la talla que la explicaba es exactamente
 * la clase de número que después nadie puede justificar. */
export const sinMedidas = (m: MedidaDeTalla): MedidaDeTalla => ({
  escala: m.escala,
  talla: m.talla,
  anchoCm: 0,
  altoCm: 0,
  diametroCm: 0,
});

/* ── 3. La medida de ESTA talla ──────────────────────────────────────────── */

export type MedidaBuscada =
  | { readonly hay: true; readonly tope: Tope; readonly girado: boolean }
  | { readonly hay: false; readonly porQueNo: string };

/** El tope de una posición para una talla concreta.
 *
 * `hay: false` cuando esa talla no está en la tabla. Y no está por una razón:
 * al guardar, el ERP manda únicamente las tallas marcadas
 * (`PosicionEditRepository.cs:264-282`), así que «esa talla no aparece» quiere
 * decir «esta posición no se configuró para esa talla», no «mide cero». Ahí no
 * se promete una medida: se manda preguntar a Bordados. */
export function topeDeLaTalla(
  posicion: PosicionDePrenda,
  escala: Escala,
  talla: string,
): MedidaBuscada {
  const buscada = talla.trim().toUpperCase();
  const medida = posicion.medidas.find(
    (m) => m.escala === escala && m.talla.trim().toUpperCase() === buscada,
  );
  if (!medida) {
    return {
      hay: false,
      porQueNo: `La posición ${clavePosicion(posicion)} no tiene medida configurada para la talla ${talla}. Hay que elegir otra posición o preguntar a Bordados antes de prometer un tamaño.`,
    };
  }
  const modo = modoDePosicion(posicion);
  const faltas = faltaEnLaMedida(modo, medida);
  if (faltas.length > 0) return { hay: false, porQueNo: faltas.join(" ") };
  return { hay: true, tope: topeDeMedida(modo, medida), girado: posicion.girado };
}

/** `PosicionEditEditor.cs:236-247 — UniTalla()` y `UscPosicionesEdit.cs:807-832`
 *
 * La unitalla es excluyente: si la prenda es unitalla no puede haber ninguna
 * otra talla marcada, ni numérica ni alfa. El ERP lo avisa antes de desmarcar
 * las demás («Las demas Tallas seran Desmarcadas»). */
export function conflictoDeUnitalla(
  seleccionadas: ReadonlyArray<{ escala: Escala; talla: string }>,
): string | null {
  const hayUnitalla = seleccionadas.some(
    (t) => t.escala === "alfa" && t.talla.trim().toUpperCase() === TALLA_UNICA,
  );
  if (!hayUnitalla) return null;
  const otras = seleccionadas.filter(
    (t) => !(t.escala === "alfa" && t.talla.trim().toUpperCase() === TALLA_UNICA),
  );
  if (otras.length === 0) return null;
  return "Esta prenda está marcada como unitalla, así que no puede tener otras tallas al mismo tiempo. Hay que dejar solo la unitalla o quitarla.";
}

/* ── 4. El logotipo contra el tope de la posición ────────────────────────── */

/** `ManualMedidasEditor.cs:684-713 — ValidaExcedeMedidas(ancho, alto)`
 *
 *     medida = (ancho > alto) ? ancho : alto;
 *     if (posicion.CDiametro == "S" && posicion.VDiametro == "")
 *     { if (medida > posicion.Diametro) ok = true; }
 *
 * Contra un aro puro se compara el LADO MAYOR, no ancho contra ancho: el
 * bastidor es un círculo y no distingue orientación, así que lo que tiene que
 * entrar es la dimensión más grande del logotipo. En los otros tres modos se
 * comparan ancho y alto por separado.
 *
 * Devuelve la lista de lo que no entra, vacía cuando sí entra. */
export type NoEntra = { que: string };

export function excedeElTope(tope: Tope, anchoCm: number, altoCm: number): NoEntra[] {
  const fuera: NoEntra[] = [];
  const ladoMayor = Math.max(anchoCm, altoCm);

  switch (tope.modo) {
    case "diametro":
      if (ladoMayor > tope.aroCm) {
        fuera.push({
          que: `El logotipo mide ${unDecimal(ladoMayor)} cm de su lado más largo y en esta posición solo entra un aro de ${unDecimal(tope.aroCm)} cm.`,
        });
      }
      break;
    case "diametro-en-ancho":
      if (anchoCm > tope.aroCm)
        fuera.push({
          que: `El logotipo mide ${unDecimal(anchoCm)} cm de ancho y el aro de esta posición es de ${unDecimal(tope.aroCm)} cm.`,
        });
      if (altoCm > tope.altoCm)
        fuera.push({
          que: `El logotipo mide ${unDecimal(altoCm)} cm de alto y en esta posición caben ${unDecimal(tope.altoCm)} cm.`,
        });
      break;
    case "diametro-en-alto":
      if (anchoCm > tope.anchoCm)
        fuera.push({
          que: `El logotipo mide ${unDecimal(anchoCm)} cm de ancho y en esta posición caben ${unDecimal(tope.anchoCm)} cm.`,
        });
      if (altoCm > tope.aroCm)
        fuera.push({
          que: `El logotipo mide ${unDecimal(altoCm)} cm de alto y el aro de esta posición es de ${unDecimal(tope.aroCm)} cm.`,
        });
      break;
    case "ancho-y-alto":
      if (anchoCm > tope.anchoCm)
        fuera.push({
          que: `El logotipo mide ${unDecimal(anchoCm)} cm de ancho y en esta posición caben ${unDecimal(tope.anchoCm)} cm.`,
        });
      if (altoCm > tope.altoCm)
        fuera.push({
          que: `El logotipo mide ${unDecimal(altoCm)} cm de alto y en esta posición caben ${unDecimal(tope.altoCm)} cm.`,
        });
      break;
  }
  return fuera;
}

export function motivoNoEntra(fuera: readonly NoEntra[]): string {
  if (fuera.length === 0) return "";
  return `${fuera.map((f) => f.que).join(" ")} Hay que bajarle el tamaño o cambiar de posición.`;
}

/** El logotipo contra la posición Y la talla, de una sola pasada. Es el orden
 *  en el que pasa en mostrador: ya se sabe la prenda, la talla y la posición, y
 *  falta saber si el logotipo cabe. */
export function revisarLogotipoEnPosicion(
  posicion: PosicionDePrenda,
  escala: Escala,
  talla: string,
  logotipo: { anchoCm: number; altoCm: number },
): { cabe: boolean; motivo: string } {
  const medida = topeDeLaTalla(posicion, escala, talla);
  if (!medida.hay) return { cabe: false, motivo: medida.porQueNo };
  const fuera = excedeElTope(medida.tope, logotipo.anchoCm, logotipo.altoCm);
  return fuera.length === 0
    ? { cabe: true, motivo: "" }
    : { cabe: false, motivo: motivoNoEntra(fuera) };
}

/* ── 5. El texto bordado se mide letra por letra ─────────────────────────── */

/** Una fila del catálogo de letras: el ancho y el alto tabulados de UN carácter
 *  en UN tipo de letra (`CatletrasTamanios.cs:11-17`).
 *
 * `esMayuscula` no la elige nadie: el ERP la deduce del propio carácter
 * (`LetrasTamanioscs.cs:116 — char.IsUpper(...)`), porque «A» y «a» son dos
 * filas distintas con dos anchos distintos. */
export type AnchoDeCaracter = {
  tipoLetra: string;
  caracter: string;
  anchoCm: number;
  altoCm: number;
  esMayuscula: boolean;
};

/** `UscGridPedidosAdv.cs:1031-1063 — validaCaracteresValidos`
 *
 *     var caracteresNoPermitidos = item.Texto.Where(c => !caracteresPermitidos.Contains(c))
 *
 * Los caracteres que ese tipo de letra no sabe bordar. No es una validación de
 * formulario: la máquina tiene una puntada por carácter y por tipo de letra, y
 * la que no está no existe. */
export function caracteresSinPuntada(
  catalogo: readonly AnchoDeCaracter[],
  tipoLetra: string,
  texto: string,
): string[] {
  const deEsaLetra = new Set(
    catalogo.filter((c) => c.tipoLetra === tipoLetra).map((c) => c.caracter),
  );
  const fuera: string[] = [];
  for (const c of texto) {
    if (!deEsaLetra.has(c) && !fuera.includes(c)) fuera.push(c);
  }
  return fuera;
}

export function motivoCaracteresSinPuntada(texto: string, fuera: readonly string[]): string {
  if (fuera.length === 0) return "";
  return `El texto «${texto}» lleva ${fuera.length === 1 ? "un carácter" : "caracteres"} que este tipo de letra no puede bordar: ${fuera.join(" ")}. Hay que quitarlo o elegir otro tipo de letra.`;
}

/** `UscGridPedidosAdv.cs:1084-1097 — ContarEspaciosImaginarios`
 *
 *     var tokens = s.Split((char[])null, StringSplitOptions.RemoveEmptyEntries);
 *     foreach (var t in tokens) { if (t.Length > 1) total += (t.Length - 1); }
 *
 * Las separaciones ENTRE letras dentro de cada palabra. El ancho de un texto
 * bordado no es la suma de sus letras: entre letra y letra hay un hueco que
 * también ocupa hilo, y son tantos como huecos tenga cada palabra. Los espacios
 * que la persona escribió no cuentan aquí: esos ya son espacios de verdad. */
export function espaciosImaginarios(texto: string): number {
  return texto
    .split(/\s+/)
    .filter((p) => p.length > 0)
    .reduce((total, palabra) => total + (palabra.length > 1 ? palabra.length - 1 : 0), 0);
}

export type AnchoDeTexto =
  | {
      readonly calculado: true;
      readonly cm: number;
      readonly caracteres: number;
      readonly separaciones: number;
    }
  | { readonly calculado: false; readonly porQueNo: string };

/** `UscGridPedidosAdv.cs:1066-1082 — ObtieneTamañoTexto(texto, claveLetra)`
 *
 *     tamaño += this.Editor.CatTextos.Where(x => x.Caracter == caracter &&
 *                                                x.Letra == claveLetra)
 *                                    .FirstOrDefault().TamanioX;
 *
 * AQUÍ HAY UN AGUJERO DEL ERP QUE NO SE COPIA. La condición de la línea 1074
 * (`Select(...).Count() > 0`) cuenta el catálogo entero en vez de las
 * coincidencias, así que siempre es verdadera, y con un carácter que no existe
 * el `FirstOrDefault()` devuelve nulo y revienta. Lo único que hoy lo salva es
 * que la validación de caracteres corrió antes. Aquí, si falta una letra, no se
 * devuelve un ancho: se devuelve el motivo.
 *
 * El ancho de cada separación entre letras lo pone el servidor y no lo tenemos,
 * así que va aparte en `separaciones` y NO se suma a los centímetros: un número
 * incompleto declarado sirve; un número incompleto disfrazado de total, no. */
export function anchoDeTexto(
  catalogo: readonly AnchoDeCaracter[],
  tipoLetra: string,
  texto: string,
): AnchoDeTexto {
  const limpio = texto.trim();
  if (limpio === "") return { calculado: false, porQueNo: "No hay texto que bordar." };
  if (catalogo.length === 0) {
    return {
      calculado: false,
      porQueNo:
        "Todavía no tenemos el catálogo de letras, así que no se puede decir cuánto va a medir el texto. Hay que preguntarlo a Bordados antes de prometer una medida.",
    };
  }
  const fuera = caracteresSinPuntada(catalogo, tipoLetra, limpio);
  if (fuera.length > 0) {
    return { calculado: false, porQueNo: motivoCaracteresSinPuntada(limpio, fuera) };
  }
  let cm = 0;
  for (const c of limpio) {
    const fila = catalogo.find((x) => x.tipoLetra === tipoLetra && x.caracter === c);
    if (fila) cm += fila.anchoCm;
  }
  return {
    calculado: true,
    cm,
    caracteres: limpio.length,
    separaciones: espaciosImaginarios(limpio),
  };
}

/** `LetrasTamanioscs.cs:144-179 — Validaciones()`
 *
 *     if (Convert.ToDecimal(this.textEdit2.Text) >= 1000) { "El valor es muy alto en X" }
 *     if (this.textEdit1.Text.Trim().Length > 1) { "Solamente es posible ingresar un caracter" }
 *
 * Un carácter, y medidas por debajo de mil. El ERP no revisa que el carácter
 * exista ni que las medidas sean positivas —capturar vacío lo revienta al
 * convertirlo, y un ancho negativo pasa—, así que aquí sí se revisan las dos
 * cosas: un ancho negativo no es un ancho chico, es un dato mal capturado. */
export const TOPE_TAMANO_CARACTER = 1000;

export function faltaParaAltaDeCaracter(alta: {
  tipoLetra: string;
  caracter: string;
  anchoCm: number;
  altoCm: number;
}): string[] {
  const faltas: string[] = [];
  if (!alta.tipoLetra.trim()) faltas.push("Hay que elegir el tipo de letra.");
  const car = alta.caracter.trim();
  if (car.length === 0) faltas.push("Falta el carácter.");
  else if ([...car].length > 1) faltas.push("Solamente es posible ingresar un carácter.");
  for (const [valor, eje] of [
    [alta.anchoCm, "X"],
    [alta.altoCm, "Y"],
  ] as const) {
    if (!Number.isFinite(valor) || valor <= 0)
      faltas.push(`El valor en ${eje} tiene que ser mayor que cero.`);
    else if (valor >= TOPE_TAMANO_CARACTER) faltas.push(`El valor es muy alto en ${eje}.`);
  }
  return faltas;
}

/** Mayúscula o minúscula se deduce del carácter, no se pregunta. */
export const esMayuscula = (caracter: string): boolean => {
  const c = caracter.trim();
  return c !== "" && c !== c.toLowerCase() && c === c.toUpperCase();
};

/** `UscGridPedidosAdv.cs:949-990`
 *
 * Los tres veredictos que puede devolver el servidor sobre un texto. El 1 y el
 * 2 los decide el servidor con datos que no tenemos —cuántos caracteres caben
 * en esa posición y esa talla, y qué tipos de letra solo admiten la inicial en
 * mayúscula—; el 3 se resuelve aquí con el catálogo de letras.
 *
 * BRECHA DECLARADA: sin `Usp_ObtieneCaracteresTextosPrendas` no podemos
 * anticipar el 1 ni el 2. Los mensajes quedan escritos para el día que lleguen,
 * y mientras tanto no se afirma que un texto cabe. */
export type VeredictoDeTexto = 1 | 2 | 3;

export function motivoTextoRechazado(veredicto: VeredictoDeTexto, numeroDeTexto: number): string {
  switch (veredicto) {
    case 1:
      return `El texto ${numeroDeTexto} no cabe en la posición elegida: lleva más caracteres de los que entran en esa prenda y esa talla.`;
    case 2:
      return `El tipo de letra del texto ${numeroDeTexto} solo admite la primera letra en mayúscula. Hay que escribir el resto en minúsculas o cambiar de tipo de letra.`;
    case 3:
      return `El texto ${numeroDeTexto} lleva caracteres que ese tipo de letra no puede bordar.`;
  }
}

/* ── 6. El hilo depende del producto ─────────────────────────────────────── */

/** Un color del catálogo `pvcatcolor` (`CatColorRepository.cs:36-39`).
 *
 * El RGB viene como texto `rgb(r, g, b)` y es el color REAL del hilo, no una
 * aproximación de pantalla. */
export type ColorDeHilo = { clave: string; nombre: string; rgb: string; activo: boolean };

/** `Unitam.UI/SolicitudLogotipos/AccionesLogotipos.cs:851-853`
 *
 *     lookupColores.Properties.DataSource = boLo.listaHilos.Where(x => x.Activo).OrderBy(x => x.Color)
 *
 * Un hilo no se borra: se desactiva. Sigue existiendo en los logotipos viejos
 * —por eso el catálogo lo conserva— pero ya no se puede elegir para uno nuevo,
 * porque el proveedor dejó de surtirlo. */
export const hilosElegibles = (catalogo: readonly ColorDeHilo[]): ColorDeHilo[] =>
  catalogo.filter((h) => h.activo).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

/** `Unitam.Core/SolicitudLogotipos/DTO/Hilos.cs:17-19`
 *
 * El ERP parte el texto con `byte.Parse` y revienta si viene mal formado. Aquí
 * un RGB que no se entiende devuelve `null`: se pinta el color con un
 * marcador de dato faltante, no con un color inventado que la clienta va a
 * creerse. */
export function rgbDeHilo(rgb: string): { r: number; g: number; b: number } | null {
  const m = /^\s*rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)\s*$/i.exec(rgb ?? "");
  if (!m) return null;
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => Number(x));
  if (r === undefined || g === undefined || b === undefined) return null;
  if (r > 255 || g > 255 || b > 255) return null;
  return { r, g, b };
}

/** `UscCatProdHEdit.cs:94-101`
 *
 *     if (FilTalla.Articulo.Length < 15) popupArticulo.Text = FilTalla.Articulo;
 *     else popupArticulo.Text = FilTalla.Articulo.Substring(0, 13);
 *
 * El catálogo de hilos por producto se lleva por el SKU sin talla. Los hilos
 * que admite una prenda son del modelo, no de la talla: buscar con el SKU
 * completo no encuentra nada y parecería que ese producto no admite ningún
 * color. */
export const LARGO_SKU_SIN_TALLA = 13;

export const skuParaHilos = (sku: string): string => {
  const limpio = sku.trim();
  return limpio.length < 15 ? limpio : limpio.slice(0, LARGO_SKU_SIN_TALLA);
};

/** Una fila del catálogo producto–hilos: este SKU admite este color. */
export type HiloDeProducto = { sku: string; claveColor: string };

/** Los colores que se le pueden ofrecer para ESTE producto.
 *
 * `null` cuando el catálogo todavía está vacío: eso no es «no hay colores», es
 * «no sabemos», y son dos respuestas muy distintas para quien está en el
 * mostrador. Ver `datos-reales/negocio/colores-hilo.json`. */
export function hilosDelProducto(
  catalogoProducto: readonly HiloDeProducto[],
  colores: readonly ColorDeHilo[],
  sku: string,
): ColorDeHilo[] | null {
  if (catalogoProducto.length === 0 || colores.length === 0) return null;
  const clave = skuParaHilos(sku);
  const permitidas = new Set(
    catalogoProducto.filter((x) => skuParaHilos(x.sku) === clave).map((x) => x.claveColor),
  );
  return hilosElegibles(colores).filter((h) => permitidas.has(h.clave));
}

export const MOTIVO_SIN_CATALOGO_DE_HILOS =
  "Todavía no tenemos la lista de hilos que admite este producto. Hay que confirmarla con Bordados antes de comprometer un color.";

/** `UscCatProdHEdit.cs:194-218 — "SKU vacío" / "No hay colores"`
 *
 * Un producto no se da de alta en el catálogo de hilos sin al menos un color.
 * Un renglón con cero colores no dice «este producto admite cualquier hilo»:
 * dice que alguien dejó el alta a medias, y en el mostrador se leería como lo
 * primero. */
export function faltaParaAltaDeHilosDeProducto(alta: {
  sku: string;
  colores: readonly string[];
}): string[] {
  const faltas: string[] = [];
  if (!alta.sku.trim()) faltas.push("Falta el SKU del producto.");
  if (alta.colores.length === 0)
    faltas.push("Hay que dejar al menos un color de hilo para este producto.");
  return faltas;
}

/* ── 7. Los catálogos que todavía no tenemos ─────────────────────────────── */

/** BRECHA DECLARADA. Las cuatro tablas de estos módulos no están en
 *  `datos-reales/`. Las reglas de arriba están escritas y probadas; lo que
 *  falta son las filas, y no se estiman. El pedido formal a sistemas está en
 *  `conocimiento/negocio/reglas-posiciones-bordado.md`. */
export const CATALOGO_POSICIONES: readonly PosicionDePrenda[] = [];
export const CATALOGO_LETRAS: readonly AnchoDeCaracter[] = [];
export const CATALOGO_HILOS: readonly ColorDeHilo[] = [];
export const CATALOGO_PRODUCTO_HILOS: readonly HiloDeProducto[] = [];

export const hayCatalogoDePosiciones = (): boolean => CATALOGO_POSICIONES.length > 0;

export const MOTIVO_SIN_CATALOGO_DE_POSICIONES =
  "Todavía no tenemos las medidas de esta posición talla por talla. No se promete un tamaño: hay que confirmarlo con Bordados antes de cerrar el pedido.";
