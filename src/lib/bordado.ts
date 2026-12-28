import type { ClaveDeTexto } from "@/lib/texto-reparto";
import { POSICIONES_BORDADO } from "@/lib/datos-reales";
import { tasaIvaDeSucursal } from "@/lib/erp/sucursales-del-erp";
import { precioLogo, servicioLogo } from "@/lib/catalogo-oficial";
import { cargoDigitalizacion, type Lista } from "@/lib/precios";

/* Metodología portada de UNITAM PV-NT PRUEBA 1 (PersonalizarBordado.tsx).
 * Lo que se conserva letra por letra, porque cada pieza resolvió un problema
 * real y verificado en producción:
 *
 *  1. El logo se elige PRIMERO; la posición y el tamaño después, viéndolo
 *     puesto sobre la prenda. El orden inverso obliga a elegir un tamaño a
 *     ciegas.
 *  2. El cm de cada tamaño NO es una constante: sale de la medida máxima real
 *     de esa posición por el factor con el que se compone. «Grande» en una
 *     posición de 13 cm y en una de 27 cm no miden lo mismo, y mostrar un
 *     número fijo sería mentir. Sin medida real capturada, no se promete cm.
 *  3. Cambiar logo, tamaño, texto o posición invalida la vista previa de ESA
 *     posición y tira la firma: una firma aprueba UN diseño concreto, y
 *     heredarla de un diseño anterior sería evidencia falsa.
 *  4. La cadena generar → ver → firmar → confirmar no se comprime.
 *  5. El bordado no escala con la talla: el máximo es el mismo en todas.
 */

export type TamanoBordado = "chico" | "mediano" | "grande";
export type ModoBordado = "imagen" | "texto";

/** Factores con los que se componía el bordado sobre la prenda. Desde el
 *  2026-11-25 (noche) el cm de cada tamaño sale de `RANGO_DE_TAMANO`; el
 *  factor con cm real ya no se usa (se conserva como histórico). */
export const FACTOR_CON_CM_REAL: Record<TamanoBordado, number> = {
  chico: 0.65,
  mediano: 0.82,
  grande: 1,
};
export const FACTOR_ESTIMADO: Record<TamanoBordado, number> = {
  chico: 1,
  mediano: 1.35,
  grande: 1.7,
};

export const OPCIONES_TAMANO: ReadonlyArray<{
  valor: TamanoBordado;
  etiqueta: string;
}> = [
  { valor: "chico", etiqueta: "Chico" },
  { valor: "mediano", etiqueta: "Mediano" },
  { valor: "grande", etiqueta: "Grande" },
];

/** LAS DOS FUENTES DE LA VISTA PREVIA. NO son los tipos de letra de la máquina.
 *
 * Son las que acepta la API de estampado con la que se compone la imagen del
 * bordado: se probaron 92 nombres contra el endpoint real y solo estos dos
 * devuelven 200, distinguiendo mayúsculas —"cursiva" falla—
 * (`docs/referencia-prueba1/decisiones-producto.md:821-826`).
 *
 * El ERP tiene su PROPIO catálogo de tipos de letra (`CveLetra`, tabla
 * `CatLetrasTamanios`) y todavía no lo tenemos. Por eso `TextoBordado` lleva
 * los dos campos: `fuente` es con qué se DIBUJA la previa, `tipoLetra` es con
 * qué se BORDA. Confundirlos sería prometerle al cliente una letra que la
 * máquina no tiene. */
export const FUENTES_TEXTO = ["Normal", "Cursiva"] as const;
export const COLOR_HILO_DEFAULT = "#081D3E";

/** VEINTICUATRO NO ES EL TOPE DE NADA DEL ERP.
 *
 * Salió de una decisión de producto de PRUEBA 1 —la API aceptó 33 caracteres
 * sin quejarse y se recortó a 24 porque un pecho de 13 cm no da para más sin
 * volverse ilegible— (`docs/referencia-prueba1/decisiones-producto.md:863-865`).
 * En el ERP el tope de caracteres sale de la POSICIÓN y la TALLA, y lo decide
 * `Usp_ObtieneCaracteresTextosPrendas`, que no tenemos.
 *
 * Así que deja de ser un candado y pasa a ser lo que siempre fue: el punto en
 * el que conviene avisar. Quien lo use lo enseña como aviso, no como límite.
 * Ver `src/lib/texto-bordado.ts`. */
export const AVISA_PASANDO_CARACTERES = 24;

/** EL ALTO DE LETRA QUE VIENE PUESTO, en centímetros.
 *
 * Decisión de producto, no regla del ERP: un nombre de diez letras a 1.2 cm
 * mide 8.4 cm de ancho, y el lado izquierdo —la posición más pedida— da 13 cm.
 * Entra con holgura y se lee de lejos.
 *
 * VIVE AQUÍ Y NO EN `texto-bordado.ts`, que es donde estaría mejor acompañado,
 * por una razón de carga y no de diseño: `TEXTO_INICIAL` lo necesita al
 * evaluarse el módulo, y `texto-bordado` llega hasta `bordado` por la cadena
 * `posicion-talla → medidas-aro → limites-logo`. Importarlo de allá dejaba la
 * constante sin inicializar en el instante exacto en que se usa. */
export const ALTO_LETRA_DEFAULT = 1.2;

export type TextoBordado = {
  /** Lo capturado, con saltos de línea: hasta tres renglones (ver
   *  `MAX_RENGLONES_TEXTO` en `texto-bordado.ts`). */
  texto: string;
  /** Con qué se DIBUJA la vista previa. Ver `FUENTES_TEXTO`. */
  fuente: (typeof FUENTES_TEXTO)[number];
  /** Con qué color se dibuja la previa. Cuando hay hilo elegido y ese hilo
   *  trae su valor de color, sale de ahí; si no, es el color de marca. */
  colorHex: string;
  /** EL PARÁMETRO REAL DE LA MÁQUINA: el alto de cada letra, en centímetros.
   *  El ancho nunca se teclea, se deriva del texto. */
  altoLetraCm: number;
  /** Clave IRIS del hilo — es el `ColorNombre` de `PedidoItemNombre` del ERP.
   *  `null` mientras no se elija: no se inventa un hilo. */
  hiloClave: string | null;
  /** Tipo de letra del ERP — el `LetraNombre` de `PedidoItemNombre`. Queda en
   *  `null` hasta que llegue el vaciado de `Usp_ObtieneCatLetrasTam`. */
  tipoLetra: string | null;
  /** 2026-10-06 · Color y letra POR RENGLÓN (renglón 1 = nombre, 2 = depto,
   *  3 = texto3 de pvpednombre; `src/lib/erp/textos-bordados.ts`). Índice 0 =
   *  renglón 1. Si falta o un campo viene en `null`, el renglón hereda
   *  `hiloClave`/`tipoLetra` de arriba: un texto de un renglón sigue igual. */
  porRenglon?: readonly RenglonDeTexto[] | undefined;
  /** 2026-10-16 · Un nombre distinto por pieza (pvPedNomMod del NT). Debe
   *  cuadrar con las piezas por talla (`revisarTextoBordado`, regla N). */
  nombresPorPieza?: readonly { textos: string[]; talla: string; cantidad: number }[] | undefined;
  /** 2026-11-17 · Sólo para la previa: el índice (en `nombresPorPieza`) de la
   *  pieza que la trabajadora tiene enfocada. No viaja al ERP ni entra en la
   *  huella de lo firmado (`huellaDeBordado`). */
  piezaEnVista?: number | undefined;
  /** 2026-11-17 · Sólo para la pantalla: el renglón 1 que había ANTES de
   *  prender «un nombre por pieza», para devolverlo al apagarlo. No viaja al
   *  ERP (pedido-solicitud copia campo por campo) ni entra en la huella. */
  textoAntesDePorPieza?: string | undefined;
  /** Fallos que el NT rechazaría, calculados por la pantalla del texto con la
   *  medida viva de la posición (`revisarTextoBordado`). Bloquean «Generar». */
  fallosDelErp?: readonly string[] | undefined;
  /** 2026-11-23 · La CLAVE del texto que eligió la trabajadora (tap 3, sin
   *  preseleccionar): LG006A = 1 renglón, LG007A = 2. Sin ella (pedidos de
   *  antes) la clave se deduce como siempre. Reparto y envío:
   *  `src/lib/texto-reparto.ts`. */
  clave?: ClaveDeTexto | undefined;
  /** 2026-11-23 · D3: de qué lado del logotipo de la zona va el texto, elegido por la colaboradora. */
  lado?: "arriba" | "abajo" | undefined;
  /** 2026-11-23 · D3: separación texto↔logotipo en cm (0.5–10, paso 0.5). Viaja como observación. */
  separacionCm?: number | undefined;
};

export type RenglonDeTexto = { hiloClave: string | null; tipoLetra: string | null };

/** El texto que se DIBUJA en la previa: con un nombre por pieza, el renglón 1
 *  es el nombre de la pieza enfocada (`piezaEnVista`); si no hay, `t` igual. */
export function textoDeVista(t: TextoBordado): TextoBordado {
  const k = t.piezaEnVista;
  const nombre = k == null ? "" : (t.nombresPorPieza?.[k]?.textos[0] ?? "").trim();
  if (!nombre) return t;
  const lineas = t.texto.split("\n");
  lineas[0] = nombre;
  /* 2026-12-28 (comentario 11): los renglones 2 y 3 PROPIOS de la pieza
   * también se ven; vacíos, los del texto común (como armar.ts los envía). */
  for (const i of [1, 2]) {
    const suyo = (t.nombresPorPieza?.[k!]?.textos[i] ?? "").trim();
    if (suyo) {
      while (lineas.length <= i) lineas.push("");
      lineas[i] = suyo;
    }
  }
  return { ...t, texto: lineas.join("\n") };
}

type NombreDePieza = { textos: string[]; talla: string; cantidad: number };

/** Prende (con `filas`) o apaga «un nombre por pieza». Al prender guarda el
 *  renglón 1 de entonces; al apagar lo devuelve, para que el texto común no se
 *  quede con el nombre de la primera pieza. */
export function alternarNombrePorPieza(t: TextoBordado, filas: NombreDePieza[]): TextoBordado {
  const lineas = t.texto.split("\n");
  if ((t.nombresPorPieza?.length ?? 0) === 0)
    return {
      ...t,
      nombresPorPieza: filas,
      piezaEnVista: undefined,
      textoAntesDePorPieza: lineas[0] ?? "",
    };
  if (t.textoAntesDePorPieza != null) lineas[0] = t.textoAntesDePorPieza;
  return {
    ...t,
    texto: lineas.join("\n"),
    nombresPorPieza: undefined,
    piezaEnVista: undefined,
    textoAntesDePorPieza: undefined,
  };
}

/** Pone la lista por pieza. El renglón 1 de `t.texto` guarda el primer nombre
 *  capturado (la tira, el cajón y «Generar» lo leen); si no hay ninguno, se
 *  queda el que había. `reiniciar` (Ajustar/Repartir: las filas cambian de
 *  lugar) suelta la pieza enfocada; si no, se suelta sólo si quedó fuera. */
export function conNombresPorPieza(
  t: TextoBordado,
  filas: NombreDePieza[],
  reiniciar = false,
): TextoBordado {
  const lineas = t.texto.split("\n");
  const primero = filas.find((f) => (f.textos[0] ?? "").trim() !== "")?.textos[0];
  if (primero != null) lineas[0] = primero;
  const k = t.piezaEnVista;
  return {
    ...t,
    nombresPorPieza: filas,
    texto: lineas.join("\n"),
    piezaEnVista: reiniciar || k == null || k >= filas.length ? undefined : k,
  };
}

/** El hilo y la letra efectivos del renglón `i` (0-based). */
export function renglonEfectivo(t: TextoBordado, i: number): RenglonDeTexto {
  const r = t.porRenglon?.[i];
  return { hiloClave: r?.hiloClave ?? t.hiloClave, tipoLetra: r?.tipoLetra ?? t.tipoLetra };
}

export const TEXTO_INICIAL: TextoBordado = {
  texto: "",
  fuente: "Normal",
  colorHex: COLOR_HILO_DEFAULT,
  altoLetraCm: ALTO_LETRA_DEFAULT,
  hiloClave: null,
  tipoLetra: null,
};

/** Posiciones más usadas del catálogo real, con coordenadas de previsualización.
 * Los % son de encuadre visual; los cm salen del catálogo real de 9 548 reglas. */
export type PosicionPrevia = {
  clave: string;
  nombre: string;
  descripcion: string;
  xPct: number;
  yPct: number;
  anchoMaxPct: number;
  maxCm: number | null;
  /** Dónde cae en la foto LATERAL, para las partes del catálogo que se ven de
   *  lado (costado, puño). Ver `mapa-de-posiciones.ts`. */
  enLateral?: { xPct: number; yPct: number; anchoMaxPct: number };
  /** Inclinación del bordado sobre la foto, en grados (CSS `rotate`, positivo
   *  = horario). Solo el pico del cuello la trae: la hoja va inclinada y el
   *  logotipo sigue su eje. Ver `mapa-de-posiciones.ts` (CALIBRACIÓN DEL CUELLO). */
  giroGrados?: number;
};

type Encuadre = { x: number; y: number; ancho: number; nombre: string };

const DER: Encuadre = { x: 33, y: 31, ancho: 15, nombre: "Pecho derecho" };
const IZQ: Encuadre = { x: 67, y: 31, ancho: 15, nombre: "Pecho izquierdo" };
/* Nombre con el que la sucursal pide esta posicion (Anexo B, R4). El nombre
 * interno no se toca: lo usa el catalogo del ERP. */
export const NOMBRE_MOSTRADOR: Record<string, string> = {
  "Pecho izquierdo": "Lado izquierdo",
  "Frente centrado": "Logotipo centrado",
};
export const enMostrador = (nombre: string): string => NOMBRE_MOSTRADOR[nombre] ?? nombre;
const ESP: Encuadre = { x: 50, y: 24, ancho: 26, nombre: "Espalda" };
const MAN: Encuadre = { x: 84, y: 47, ancho: 12, nombre: "Manga" };
const CEN: Encuadre = { x: 50, y: 34, ancho: 22, nombre: "Frente centrado" };

/* El pico del cuello, con la calibración de `mapa-de-posiciones.ts`
 * (CALIBRACIÓN DEL CUELLO): sin esto «LOGOTIPO LADO IZQUIERDO EN EL PICO»
 * caía en el PECHO izquierdo por la palabra IZQUIERDO. */
const CUE_IZQ: Encuadre = { x: 56.7, y: 18.5, ancho: 4.6, nombre: "Cuello izquierdo" };
const CUE_DER: Encuadre = { x: 43.3, y: 18.5, ancho: 4.6, nombre: "Cuello derecho" };

/** ¿La descripción es del cuello DELANTERO? «A 9 CM DEL CUELLO» es de dónde
 *  se mide, no dónde va; lo de atrás es de la espalda. */
export const esDelCuelloDelantero = (d: string): boolean =>
  (/PICO/.test(d) || (/CUELLO/.test(d) && !/CM\.?\s*(HACIA ABAJO\s*)?DEL CUELLO/.test(d))) &&
  !/ATR|ESPALDA/.test(d) &&
  /IZQ|DER/.test(d);

export function encuadreDe(descripcion: string): Encuadre {
  const d = descripcion.toUpperCase();
  if (esDelCuelloDelantero(d)) return /IZQ/.test(d) ? CUE_IZQ : CUE_DER;
  if (d.includes("ESPALDA")) return ESP;
  if (d.includes("MANGA")) return MAN;
  if (d.includes("IZQUIERD")) return IZQ;
  if (d.includes("DERECH")) return DER;
  return CEN;
}

/** Las posiciones que se ofrecen en el flujo rápido: las más usadas del
 * catálogo real, una por encuadre, para no pedirle a la vendedora que elija
 * entre 131 claves en mostrador. Las 131 siguen disponibles en el detalle. */
export const POSICIONES_PREVIA: PosicionPrevia[] = (() => {
  /* De cada encuadre se toma la regla MÁS REPETIDA del catálogo real, no la
   * primera que aparece. Tomar la primera dejaba el pecho derecho en 58 cm
   * —un caso extremo real, pero uno entre dieciocho— y RENO acababa
   * prometiendo un bordado de medio metro sobre un pecho. La moda es la regla
   * que la sucursal aplica de verdad: 13 cm en pecho, 27 en espalda, 11 en
   * manga. Sigue siendo dato real, solo el representativo. */
  const medida = (p: { diametro?: number | null; ancho?: number | null }) =>
    p.diametro ?? p.ancho ?? null;
  const modaDe = new Map<string, number>();
  const cuentas = new Map<string, Map<number, number>>();
  for (const p of POSICIONES_BORDADO) {
    const m = medida(p);
    if (m == null) continue;
    const nombre = encuadreDe(p.descripcion).nombre;
    const c = cuentas.get(nombre) ?? new Map<number, number>();
    c.set(m, (c.get(m) ?? 0) + 1);
    cuentas.set(nombre, c);
  }
  for (const [nombre, c] of cuentas) {
    const mejor = [...c.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
    if (mejor) modaDe.set(nombre, mejor[0]);
  }

  const porEncuadre = new Map<string, PosicionPrevia>();
  for (const p of POSICIONES_BORDADO) {
    const e = encuadreDe(p.descripcion);
    const esperada = modaDe.get(e.nombre);
    // Se prefiere una fila con la medida representativa; si el encuadre no
    // tiene ninguna medida capturada, sirve la primera y no se promete cm.
    if (esperada != null && medida(p) !== esperada) continue;
    if (porEncuadre.has(e.nombre)) continue;
    porEncuadre.set(e.nombre, {
      clave: p.clave,
      nombre: e.nombre,
      descripcion: p.descripcion,
      xPct: e.x,
      yPct: e.y,
      anchoMaxPct: e.ancho,
      maxCm: p.diametro ?? p.ancho ?? null,
    });
  }
  return Array.from(porEncuadre.values());
})();

/** Posición que viene puesta al entrar.
 *
 * R4, confirmada por las colaboradoras (proceso-01, 2026-09-11): la posición
 * más común de logotipo en UNITAM es el LADO IZQUIERDO. Hasta v30 esta
 * constante traía el pecho derecho, sin fuente. Traer una puesta evita que la
 * pantalla arranque vacía esperando que alguien adivine dónde tocar; traer la
 * correcta ahorra un toque en la mayoría de los pedidos.
 *
 * "Lado izquierdo" es el nombre real de mostrador; el encuadre interno sigue
 * llamándose "Pecho izquierdo" porque así lo nombra el catálogo del ERP. */
export const POSICION_DEFAULT: PosicionPrevia =
  POSICIONES_PREVIA.find((p) => p.nombre === "Pecho izquierdo") ?? POSICIONES_PREVIA[0]!;

/** Dónde cae una posición EN LA VISTA QUE SE ESTÁ MOSTRANDO.
 *
 * La manga no está en el mismo punto de la foto de frente que en la lateral:
 * de frente se ve la manga derecha del cliente, que en la imagen queda a la
 * izquierda y más arriba; de lado ocupa el centro del encuadre. Componer las
 * dos con las mismas coordenadas dejaba el logotipo flotando fuera de la
 * prenda, junto al hombro, en el aire.
 *
 * Solo se ajusta el encuadre visual. Los centímetros y el precio no cambian:
 * salen de la medida real de la posición, no de dónde se dibuje la vista.
 */
export function encuadreEnVista(
  pos: PosicionPrevia,
  vistaMostrada: string,
): { xPct: number; yPct: number; anchoMaxPct: number; giroGrados: number } {
  if (pos.nombre === "Manga") {
    const deLado = vistaMostrada === "Lateral derecho" || vistaMostrada === "Lateral izquierdo";
    return deLado
      ? { xPct: 50, yPct: 44, anchoMaxPct: 14, giroGrados: 0 }
      : { xPct: 21, yPct: 39, anchoMaxPct: 9, giroGrados: 0 };
  }
  if (
    pos.enLateral &&
    (vistaMostrada === "Lateral derecho" || vistaMostrada === "Lateral izquierdo")
  ) {
    return { ...pos.enLateral, giroGrados: 0 };
  }
  return {
    xPct: pos.xPct,
    yPct: pos.yPct,
    anchoMaxPct: pos.anchoMaxPct,
    giroGrados: pos.giroGrados ?? 0,
  };
}

/* ── 2026-11-25 (noche) · TRES MEDIDAS DE BORDADO (orden de Diego) ──────────
 * «Los logotipos sólo tienen 3 medidas: CHICO que es máximo hasta 13 cm,
 * MEDIANO de 13 a 20 cm y GRANDE hasta 28 cm… para pecho izquierdo o derecho
 * sólo existe técnicamente BORDADO CHICO, porque su aro llega máximo a 13 cm.»
 * Rangos por lado mayor = los umbrales de `CalculaTamanoLogotipo`
 * (`ManualMedidasEditor.cs:1832-1850`: ≤13 Chico, >13 y ≤20 Mediano, >20
 * Grande). El tope de 28 del Grande es el aro más grande del ERP
 * (`spu_MedidasAros_Lkp.sql`: 5.5, 8.5, 11, 13, 28; `ObtieneAroPorMedida`
 * `:870-872` manda todo lo de más de 28 al aro de 28); como tope de TAMAÑO es
 * orden de Diego (el ERP clasifica >20 como Grande sin techo).
 * SUSTITUYE las tarjetas escaladas (maxCm × 0.65 / 0.82 / 1: pecho 8.5 · 10.7
 * · 13). Ver `conocimiento/logotipo/14-tres-medidas-de-bordado.md`. */
export const RANGO_DE_TAMANO: Record<TamanoBordado, { desdeCm: number; hastaCm: number }> = {
  chico: { desdeCm: 0, hastaCm: 13 },
  mediano: { desdeCm: 13, hastaCm: 20 },
  grande: { desdeCm: 20, hastaCm: 28 },
};
export const TOPE_DEL_BORDADO_CM = RANGO_DE_TAMANO.grande.hastaCm;

/** El tamaño de un logotipo por su lado mayor (rangos de arriba); null si
 *  no mide o si pasa de 28 cm. */
export function tamanoPorLadoMayor(mayorCm: number): TamanoBordado | null {
  if (!(mayorCm > 0)) return null;
  for (const t of ["chico", "mediano", "grande"] as const)
    if (mayorCm <= RANGO_DE_TAMANO[t].hastaCm) return t;
  return null;
}

/** Los tamaños que existen en una posición de máximo `maxCm`: los que tienen
 *  algo de su rango dentro (pecho 13 → sólo Chico; 18 → Chico y Mediano).
 *  Sin medida del ERP no se inventa tope: los tres. */
export function tamanosQueCaben(maxCm: number | null | undefined): TamanoBordado[] {
  const todos = ["chico", "mediano", "grande"] as const;
  return maxCm == null ? [...todos] : todos.filter((t) => maxCm > RANGO_DE_TAMANO[t].desdeCm);
}

/** cm de un tamaño PARA UNA POSICIÓN: el máximo de su rango que cabe en la
 *  posición (`min(maxCm, hasta)`). `null` si la posición no trae medida (no
 *  se inventa) o si ese tamaño no existe en ella (pecho de 13 → Mediano null). */
export function cmDeTamano(pos: PosicionPrevia | null, tamano: TamanoBordado): number | null {
  if (!pos || pos.maxCm == null) return null;
  const r = RANGO_DE_TAMANO[tamano];
  if (!(pos.maxCm > r.desdeCm)) return null;
  return Math.round(Math.min(pos.maxCm, r.hastaCm) * 10) / 10;
}

/** El cm que se pinta para un tamaño en una posición: el suyo, o —si ese
 *  tamaño no existe ahí (Grande en pecho de 13)— el del más grande que sí.
 *  Nunca más que la posición; null sin medida del ERP. */
export function cmQueSePinta(pos: PosicionPrevia | null, tamano: TamanoBordado): number | null {
  if (!pos || pos.maxCm == null) return null;
  return (
    cmDeTamano(pos, tamano) ??
    cmDeTamano(pos, tamanosQueCaben(pos.maxCm).slice(-1)[0] ?? "chico") ??
    Math.round(pos.maxCm * 10) / 10
  );
}

/** EXCEPCIÓN DEL TAMAÑO POR OMISIÓN (Diego, 2026-11-30): en la espalda de las
 *  blusas, «CENTRADO EN LA BATA DE LA BLUSA» (0801K4 / 08017J), el logotipo
 *  entra del alto del canesú (~9 cm de lado mayor) para no pisar el cuello ni
 *  la costura. Sólo es el tamaño SUGERIDO: el máximo del ERP de la posición
 *  (25–28 cm) no se toca y Alto/Ancho siguen libres hasta él. */
export const CANESU_DE_BLUSA = /CENTRADO EN LA BATA DE LA BLUSA/i;
export const LADO_POR_OMISION_CANESU_BLUSA_CM = 9;

/** El tope del tamaño por omisión de una posición (cm de lado mayor), o null
 *  si la posición no tiene excepción (va al más grande que existe en ella). */
export function topePorOmisionCm(descripcion: string | null | undefined): number | null {
  return descripcion && CANESU_DE_BLUSA.test(descripcion) ? LADO_POR_OMISION_CANESU_BLUSA_CM : null;
}

/** Las tarjetas (cm por tamaño en la posición) acotadas al tope por omisión:
 *  el tamaño cuyo rango empieza arriba del tope no existe por omisión. */
export function tarjetasPorOmision<T extends Record<TamanoBordado, number | null>>(
  tarjetas: T,
  descripcion: string | null | undefined,
  /** El lado que cabe en el canesú de la foto, si ya se midió. */
  ladoMedidoCm?: number | null,
): T {
  const tope =
    topePorOmisionCm(descripcion) == null ? null : (ladoMedidoCm ?? topePorOmisionCm(descripcion));
  if (tope == null) return tarjetas;
  const out = { ...tarjetas };
  for (const t of ["chico", "mediano", "grande"] as const) {
    const cm = out[t];
    out[t] = (
      cm == null || !(tope > RANGO_DE_TAMANO[t].desdeCm) ? null : Math.min(cm, tope)
    ) as T[typeof t];
  }
  return out;
}

/** El cm del logotipo POR OMISIÓN (sin medida escrita): `cmQueSePinta`
 *  acotado al tope por omisión de la posición. */
export function cmPorOmision(
  pos:
    | (Pick<PosicionPrevia, "maxCm"> & {
        descripcion?: string | null;
        /** El que cabe en el canesú de SU foto (`ladoPorOmisionCm`, calibración). */
        ladoPorOmisionCm?: number | null | undefined;
      })
    | null,
  tamano: TamanoBordado,
): number | null {
  const cm = cmQueSePinta(pos as PosicionPrevia | null, tamano);
  const tope = pos?.ladoPorOmisionCm ?? topePorOmisionCm(pos?.descripcion);
  return cm != null && tope != null ? Math.min(cm, tope) : cm;
}

/** Ancho del overlay en % de la foto, escalado por el tamaño elegido. */
export function anchoPreviaPct(
  pos: PosicionPrevia,
  tamano: TamanoBordado,
  vistaMostrada = "Frente",
): number {
  /* Con medida del ERP: la proporción del cm del tamaño (rangos del
   * 2026-11-25) sobre el máximo; un tamaño que no existe ahí se pinta como el
   * más grande que sí (nunca más que la posición). */
  const cm = cmQueSePinta(pos, tamano);
  const factor =
    pos.maxCm != null && cm != null && pos.maxCm > 0 ? cm / pos.maxCm : FACTOR_ESTIMADO[tamano];
  return encuadreEnVista(pos, vistaMostrada).anchoMaxPct * factor;
}

/** Precio real del bordado, de la Lista de Precios OFICIAL. Cada tipo y
 * tamaño es un artículo con su propio SKU (LG001A, LG005B, VINR0M…) y su
 * precio en cada una de las siete listas. */
export function precioBordado(
  tipo: string,
  tamano: TamanoBordado,
  lista: Lista = "MENUDEO",
): number {
  const objetivo = tamano === "chico" ? "Chico" : tamano === "mediano" ? "Mediano" : "Grande";
  return precioLogo(tipo, objetivo, lista);
}

export function claveLogotipo(tipo: string, tamano: TamanoBordado): string {
  const objetivo = tamano === "chico" ? "Chico" : tamano === "mediano" ? "Mediano" : "Grande";
  return servicioLogo(tipo, objetivo)?.sku ?? "";
}

/** Medidas que declara el propio artículo, cuando su descripción las trae
 * (los vinilies vienen como "27X22"). Si no, se usa la medida máxima real de
 * la posición y no se promete un cm inventado. */
export function medidaServicio(tipo: string, tamano: TamanoBordado) {
  const objetivo = tamano === "chico" ? "Chico" : tamano === "mediano" ? "Mediano" : "Grande";
  const s = servicioLogo(tipo, objetivo);
  return s && s.anchoCm ? { ancho: s.anchoCm, alto: s.altoCm ?? s.anchoCm } : null;
}

/* ── Persistencia por tablet ────────────────────────────────────────────────
 * La tablet vive fija en una sucursal y atiende a varios clientes de la misma
 * empresa seguidos: ni la sucursal ni los logotipos recientes se vuelven a
 * preguntar.
 */

const SUCURSAL_KEY = "unitam:sucursal";
const RECIENTES_KEY = "unitam:logos-recientes";
const MAX_RECIENTES = 6;

export function leerSucursal(porDefecto: string): string {
  try {
    return localStorage.getItem(SUCURSAL_KEY) ?? porDefecto;
  } catch {
    return porDefecto;
  }
}

/* Quien atiende. Es de la TABLET, no del pedido: la misma persona levanta
 * veinte pedidos seguidos y preguntarlo cada vez es un trámite inventado.
 *
 * El ERP no guarda un cliente sin vendedor (`UscClientesEdit.cs:455`) ni
 * factura sin agente (`UscVentaMostrador.cs:699`). Hasta hoy la plataforma no
 * lo capturaba en ninguna pantalla: todo pedido levantado en tablet habría
 * sido rechazado al llegar al ERP. */
const AGENTE_KEY = "unitam:agente";

export function leerAgente(): string {
  try {
    return localStorage.getItem(AGENTE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function guardarAgente(nombre: string): void {
  try {
    localStorage.setItem(AGENTE_KEY, nombre);
  } catch {
    /* modo privado: se vuelve a preguntar */
  }
}

export function guardarSucursal(clave: string): void {
  try {
    localStorage.setItem(SUCURSAL_KEY, clave);
  } catch {
    /* modo privado o almacenamiento bloqueado: la sucursal se pide otra vez */
  }
}

export function leerRecientes(): string[] {
  try {
    const raw = localStorage.getItem(RECIENTES_KEY);
    return raw ? (JSON.parse(raw) as string[]).slice(0, MAX_RECIENTES) : [];
  } catch {
    return [];
  }
}

export function guardarReciente(clave: string): string[] {
  const lista = [clave, ...leerRecientes().filter((c) => c !== clave)].slice(0, MAX_RECIENTES);
  try {
    localStorage.setItem(RECIENTES_KEY, JSON.stringify(lista));
  } catch {
    /* sin persistencia: los recientes viven solo en esta sesión */
  }
  return lista;
}

/** Digitalización real del ERP: LG012A, $137.93 en MENUDEO. Una vez por
 * logotipo + técnica + tamaño en todo el pedido, nunca por prenda, talla ni
 * posición (v40, `digitalizacion.ts`). */
export const CARGO_DIGITALIZACION = cargoDigitalizacion("MENUDEO");

/** Express no aparece en la lista oficial: sigue siendo el monto acordado
 * con el negocio, declarado como pendiente de confirmar. */
export const CARGO_EXPRESS = 140;

/** Lo que el cliente PAGA por la digitalización, con el IVA de su sucursal.
 *
 * POR QUÉ HACEN FALTA DOS NÚMEROS. La lista de precios oficial guarda todos sus
 * precios SIN IVA, y la digitalización no es la excepción: LG012A vale $137.93
 * ahí. Pero en mostrador nadie dice "ciento treinta y siete noventa y tres":
 * se dice **$160**, que es ese mismo precio con el 16 % —137.93 × 1.16 = 160.00
 * exacto—.
 *
 * El cobro siempre estuvo bien: `calcularTotales` suma el subtotal sin IVA y
 * aplica la tasa al final. Lo que estaba mal era la PANTALLA, que enseñaba el
 * número de la lista como si fuera lo que se cobra, y no cuadraba con lo que la
 * colaboradora le dice al cliente.
 *
 * Y no se puede escribir 160 y ya: en sucursal de frontera el IVA es 8 %, y ahí
 * el mismo servicio se cobra $148.96. El número se calcula, no se escribe.
 */
export function cargoDigitalizacionConIva(sucursal: string, lista: Lista = "MENUDEO"): number {
  const base = cargoDigitalizacion(lista);
  return Math.round(base * (1 + tasaIvaDeSucursal(sucursal).tasa) * 100) / 100;
}
