import type { Lista } from "@/lib/precios";

/* Mantenimiento de precios · módulo Precios del ERP (2026-09-14).
 *
 * Esto NO es la matriz de precios: la matriz real —precio × SKU × talla ×
 * lista— ya vive en `precios.ts`, salida del ListadePrecios OFICIAL. Esto es
 * lo otro: las reglas de quien MUEVE esa matriz. Quién puede guardar, sobre
 * qué renglones, con qué listas prendidas, y qué pasa cuando los precios
 * llegan pegados o en un Excel.
 *
 * POR QUÉ IMPORTA. Un precio mal cargado no se ve. No truena la pantalla, no
 * sale un error: sale un ticket con el número equivocado y nadie se entera
 * hasta que cuadra caja o hasta que el cliente reclama. Y como aquí se carga
 * masivo —un archivo, cientos de SKU—, un error de una columna no afecta un
 * pedido: afecta todo el catálogo hasta que alguien lo note.
 *
 * Las cinco reglas de negocio que el ERP sí tiene, y que la plataforma nueva
 * hereda:
 *
 *   1. El precio se guarda por RENGLÓN DE TALLA, no por producto.
 *      `PreciosRepository.cs:41-44` — cada fila que devuelve la consulta es un
 *      ITEMNMBR (artículo + talla) con sus siete listas. Y al guardar viaja la
 *      lista literal de tallas marcadas (`PreciosEditor.cs:71-76`).
 *
 *   2. Sin al menos una talla marcada no se guarda nada.
 *      `PreciosEditor.cs:71-75` (guardar) y `PreciosEditor.cs:86-90` (cambio
 *      de tipo): `throw new Exception("Debe marcar por lo menos una talla")`.
 *
 *   3. Cada lista tiene su switch, y apagada NO quiere decir cero.
 *      `UscPrecios.cs:222-233` — al apagar, el campo se deshabilita y se pone
 *      en 0.00 en pantalla, pero ese 0.00 es de adorno: la bandera va en 0 y
 *      el servidor no toca esa lista. Confundir "apagada" con "vale cero"
 *      pondría a cero el precio de todo el catálogo.
 *
 *   4. Nada se escribe sin una confirmación sí/no explícita.
 *      `UscPrecios.cs:442` y `:480` — "¿Esta seguro de Guardar";
 *      `UscPrecios.cs:535` — "¿Esta seguro de Actualizar". Si contesta que no,
 *      no se escribe nada. El aviso de éxito ("Información actualizada con
 *      Éxito", `UscPrecios.cs:431`, `:512`, `:527`) solo sale al terminar.
 *
 *   5. Las acciones dependen de la pestaña.
 *      `UscPrecios.cs:276-311` — en Precios por artículo se guarda y se cambia
 *      tipo pero no se carga archivo; en Carga masiva se guarda y se carga
 *      archivo pero no se cambia tipo; en Lista de precios solo se consulta y
 *      se exporta.
 *
 * Y dos cosas que NO son reglas de negocio: son DEFECTOS del ERP de
 * escritorio. Se documentan aquí para no repetirlos por inercia. Van marcados
 * abajo como "DEFECTO HEREDADO".
 */

/* ── 0. Cómo se llaman las listas en la pantalla de precios ─────────────── */

/** La lista `APROMOCION` de datos-reales se rotula "PROMOCION" en el ERP
 *  (`UscPrecios.Designer.cs:322`). Los mensajes usan el rótulo, no la clave:
 *  quien captura precios busca "PROMOCION" en la pantalla, no "APROMOCION". */
export const NOMBRE_EN_PANTALLA: Record<Lista, string> = {
  MENUDEO: "MENUDEO",
  "MEDIO MAYOREO": "MEDIO MAYOREO",
  MAYOREO: "MAYOREO",
  DISTRIBUIDOR: "DISTRIBUIDOR",
  "FL DISTRIBUIDOR": "FL DISTRIBUIDOR",
  PLATINO: "PLATINO",
  APROMOCION: "PROMOCION",
};

/* ── 1. Las mismas siete listas, en dos órdenes distintos ───────────────── */

/* Esta es una trampa real, y ya mordió antes. La pantalla de precios muestra
 * las siete listas en un orden; la plantilla de Excel las trae en otro. No se
 * parecen en las dos últimas: la pantalla termina en PROMOCION, PLATINO y el
 * Excel termina en Platino, Promoción.
 *
 * Evidencia del orden de pantalla — posición horizontal real de cada campo en
 * `UscPrecios.Designer.cs`: uiPrecio1 x=16 (:640), uiPrecio2 x=146 (:625),
 * uiPrecio3 x=275 (:610), uiPrecio5 x=404 (:596), uiPrecio4 x=536 (:540),
 * uiPrecio6 x=663 (:580), uiPrecio7 x=791 (:555). Con los rótulos de
 * `:226`, `:250`, `:274`, `:298`, `:322`, `:408`, `:428`.
 *
 * Evidencia del orden de Excel — `UscPrecios.cs:204-211`: col 1 SKU, col 2 →
 * Precio1, 3 → Precio2, 4 → Precio3, 5 → Precio5, 6 → Precio4, 7 → Precio7,
 * 8 → Precio6. Qué lista es cada Precio N sale de la consulta:
 * `PreciosRepository.cs:45-51` (Precio4 = FLDISTRIBU, Precio5 = DISTRIBUID,
 * Precio6 = APROMOCION, Precio7 = PLATINO).
 *
 * Quien lea el archivo asumiendo el orden de la pantalla mete el precio de
 * Platino en Promoción y el de Promoción en Platino, en todo el catálogo, sin
 * un solo mensaje de error. Por eso está escrito aquí y probado. */

/** Orden en que la pantalla del ERP muestra las siete listas, de izquierda a
 *  derecha. */
export const ORDEN_VISUAL_PANTALLA: readonly Lista[] = [
  "MENUDEO",
  "MEDIO MAYOREO",
  "MAYOREO",
  "DISTRIBUIDOR",
  "FL DISTRIBUIDOR",
  "APROMOCION",
  "PLATINO",
];

/** Orden en que el archivo de Excel trae las columnas. La A es el SKU; de la
 *  B a la H van los siete precios. */
export const COLUMNAS_EXCEL: readonly { columna: string; contenido: "SKU" | Lista }[] = [
  { columna: "A", contenido: "SKU" },
  { columna: "B", contenido: "MENUDEO" },
  { columna: "C", contenido: "MEDIO MAYOREO" },
  { columna: "D", contenido: "MAYOREO" },
  { columna: "E", contenido: "DISTRIBUIDOR" },
  { columna: "F", contenido: "FL DISTRIBUIDOR" },
  { columna: "G", contenido: "PLATINO" },
  { columna: "H", contenido: "APROMOCION" },
];

/** Las siete listas en el orden del archivo (columnas B a H). */
export const ORDEN_COLUMNAS_EXCEL: readonly Lista[] = COLUMNAS_EXCEL.filter(
  (c): c is { columna: string; contenido: Lista } => c.contenido !== "SKU",
).map((c) => c.contenido);

/** En qué columna del Excel viene una lista. */
export function columnaExcelDe(lista: Lista): string {
  const col = COLUMNAS_EXCEL.find((c) => c.contenido === lista);
  return col ? col.columna : "";
}

/** El archivo empieza en la fila 2: la 1 son los encabezados.
 *  `UscPrecios.cs:195 — int iRow = 2;` */
export const PRIMERA_FILA_DE_DATOS = 2;

export type Desajuste = { posicion: number; enPantalla: Lista; enExcel: Lista };

/** Dónde el orden del Excel deja de coincidir con el de la pantalla.
 *
 * Devuelve las posiciones en las que el archivo trae una lista distinta de la
 * que la pantalla enseña en ese mismo lugar. Si algún día alguien reordena la
 * plantilla, esto lo dice; si algún día coinciden, devuelve vacío. */
export function desajusteExcelContraPantalla(): Desajuste[] {
  const out: Desajuste[] = [];
  for (let i = 0; i < ORDEN_VISUAL_PANTALLA.length; i++) {
    const enPantalla = ORDEN_VISUAL_PANTALLA[i];
    const enExcel = ORDEN_COLUMNAS_EXCEL[i];
    if (enPantalla && enExcel && enPantalla !== enExcel) {
      out.push({ posicion: i + 1, enPantalla, enExcel });
    }
  }
  return out;
}

/** El aviso que hay que poner en pantalla antes de cargar un archivo. */
export function avisoDeOrdenDeColumnas(): string {
  const d = desajusteExcelContraPantalla();
  if (d.length === 0) return "";
  const pares = d.map(
    (x) =>
      `la columna ${columnaExcelDe(x.enExcel)} es ${NOMBRE_EN_PANTALLA[x.enExcel]}, no ${NOMBRE_EN_PANTALLA[x.enPantalla]}`,
  );
  return `El archivo no trae las listas en el orden de la pantalla: ${pares.join("; ")}. Revise los encabezados antes de cargar.`;
}

/* ── 2. Leer un precio escrito por una persona ──────────────────────────── */

export type PrecioLeido = { ok: true; valor: number } | { ok: false; motivo: string };

/** Interpreta un precio tal como lo escribe o lo pega alguien del área.
 *
 * Acepta lo que de verdad sale de una hoja de cálculo o de un correo:
 * `$1,234.56`, `1234.56`, con espacios de sobra alrededor. Rechaza —diciendo
 * por qué— lo que no es un precio.
 *
 * Los centavos SIEMPRE se conservan. Ver el DEFECTO HEREDADO de abajo: el ERP
 * no los conserva, y esa es exactamente la razón de que esta función exista. */
export function interpretarPrecio(texto: string | null | undefined): PrecioLeido {
  const crudo = String(texto ?? "").trim();
  if (crudo === "") return { ok: false, motivo: "Falta el precio." };

  const limpio = crudo
    .replace(/\s/g, "")
    .replace(/^\$/, "")
    .replace(/,/g, "")
    .replace(/(?:MXN|mxn)$/, "");

  if (!/^\d+(\.\d+)?$/.test(limpio)) {
    return { ok: false, motivo: `"${crudo}" no es un precio.` };
  }
  const punto = limpio.indexOf(".");
  if (punto >= 0 && limpio.length - punto - 1 > 2) {
    return {
      ok: false,
      motivo: `"${crudo}" trae más de dos decimales; un precio llega a centavos.`,
    };
  }
  const valor = Number(limpio);
  if (!Number.isFinite(valor)) return { ok: false, motivo: `"${crudo}" no es un precio.` };
  return { ok: true, valor };
}

/* DEFECTO HEREDADO nº 1 — el pegado del ERP destruye los centavos.
 *
 * `PreciosEditor.cs:139, 145, 151, 157, 163, 169` —
 * `item.Precio1 = Convert.ToInt32(str.Trim());`
 *
 * El campo de destino es `decimal` (`PreciosItem.cs:28-34`) y la carga por
 * Excel sí respeta decimales (`UscPrecios.cs:205-211 —
 * sl.GetCellValueAsDecimal(...)`). O sea: el dato cabe, el archivo lo trae
 * bien, y el pegado lo tira en el camino. No es una decisión de negocio —
 * nadie decidió nunca que los precios pegados no llevaran centavos—: es una
 * línea de código equivocada que lleva años ahí.
 *
 * Y es peor de lo que parece. `Convert.ToInt32(string)` en .NET no redondea un
 * texto con punto decimal: lo RECHAZA. "267.24" truena igual que "$267.24" y
 * que "1,234.56". Solo pasan los enteros pelones. En la plataforma nueva el
 * precio se captura decimal siempre; esta función queda para poder explicarle
 * a alguien por qué su archivo "no jalaba" en el sistema viejo. */

export type SuerteEnElERP =
  { resultado: "truena"; motivo: string } | { resultado: "pasa"; entero: number };

/** Qué le habría pasado a este texto en el pegado del ERP viejo. */
export function suerteEnElERP(texto: string | null | undefined): SuerteEnElERP {
  const crudo = String(texto ?? "").trim();
  if (/^[+-]?\d+$/.test(crudo)) return { resultado: "pasa", entero: Number(crudo) };
  if (crudo.includes("$")) {
    return { resultado: "truena", motivo: "el signo de pesos" };
  }
  if (crudo.includes(",")) {
    return { resultado: "truena", motivo: "la coma de miles" };
  }
  if (crudo.includes(".")) {
    return { resultado: "truena", motivo: "el punto decimal (los centavos)" };
  }
  return { resultado: "truena", motivo: "no es un número entero" };
}

/* ── 3. Pegado desde portapapeles ───────────────────────────────────────── */

/* DEFECTO HEREDADO nº 2 — el pegado deja PROMOCION en cero, en silencio.
 *
 * `PreciosEditor.cs:133` avanza de siete en siete (`lin = lin + 7`): el ERP
 * espera SKU más siete columnas. Pero solo asigna seis precios —Precio1,
 * Precio2, Precio3, Precio5, Precio4 y Precio7 en `:139, 145, 151, 157, 163,
 * 169`—. Precio6, que es APROMOCION (`PreciosRepository.cs:50`), no se asigna
 * nunca y se queda en el 0.00 con el que nació el renglón.
 *
 * Replicarlo tal cual sería un hueco silencioso: se pega un bloque con la
 * columna de Promoción llena, se guarda, y Promoción queda en cero sin que
 * nadie vea un aviso. Aquí NO se replica: si la columna no llega, se declara
 * faltante y esa lista simplemente no se escribe. Cero es un precio; ausente
 * no lo es. */

/** El pegado del ERP avanza de siete en siete. `PreciosEditor.cs:133`. */
export const COLUMNAS_QUE_ESPERA_EL_PEGADO = 7;

/** Las seis listas que el pegado del ERP sí captura, en su orden real. */
export const LISTAS_QUE_CAPTURA_EL_PEGADO_DEL_ERP: readonly Lista[] = [
  "MENUDEO",
  "MEDIO MAYOREO",
  "MAYOREO",
  "DISTRIBUIDOR",
  "FL DISTRIBUIDOR",
  "PLATINO",
];

/** La que nunca se llena al pegar en el ERP. */
export const LISTA_QUE_EL_PEGADO_OLVIDA: Lista = "APROMOCION";

export type FilaPegada = {
  sku: string;
  precios: Partial<Record<Lista, number>>;
  /** Listas que esta fila no trajo. No valen cero: no vienen. */
  sinDato: Lista[];
  /** Lo que no se pudo leer, dicho para una persona. */
  problemas: string[];
};

export type Pegado = { filas: FilaPegada[]; avisos: string[] };

/** Lee un bloque pegado desde Excel: un renglón por SKU, columnas separadas
 *  por tabuladores, en el mismo orden que la plantilla (B a H).
 *
 * A diferencia del ERP, aquí sí se lee la séptima columna de precio. Si el
 * bloque solo trae seis, la séptima lista se declara SIN DATO — nunca en
 * cero. */
export function leerPegado(texto: string | null | undefined): Pegado {
  const filas: FilaPegada[] = [];
  const avisos: string[] = [];
  const renglones = String(texto ?? "")
    .split(/\r\n|\r|\n/)
    .filter((r) => r.trim() !== "");

  for (const renglon of renglones) {
    const celdas = renglon.split("\t").map((c) => c.trim());
    const sku = celdas[0] ?? "";
    if (sku === "") continue;

    const fila: FilaPegada = { sku, precios: {}, sinDato: [], problemas: [] };
    for (let i = 0; i < ORDEN_COLUMNAS_EXCEL.length; i++) {
      const lista = ORDEN_COLUMNAS_EXCEL[i];
      if (!lista) continue;
      const celda = celdas[i + 1];
      if (celda === undefined || celda === "") {
        fila.sinDato.push(lista);
        continue;
      }
      const leido = interpretarPrecio(celda);
      if (leido.ok) fila.precios[lista] = leido.valor;
      else fila.problemas.push(`${sku}, ${NOMBRE_EN_PANTALLA[lista]}: ${leido.motivo}`);
    }
    filas.push(fila);
  }

  const olvidadas = filas.filter((f) => f.sinDato.includes(LISTA_QUE_EL_PEGADO_OLVIDA));
  if (olvidadas.length > 0) {
    avisos.push(
      `${olvidadas.length === filas.length ? "El bloque" : `${olvidadas.length} de ${filas.length} renglones`} no trae la columna de ${NOMBRE_EN_PANTALLA[LISTA_QUE_EL_PEGADO_OLVIDA]}. Esa lista se queda como está: no se guarda en cero.`,
    );
  }
  const conProblema = filas.filter((f) => f.problemas.length > 0).length;
  if (conProblema > 0) {
    avisos.push(`${conProblema} renglón(es) traen un precio que no se pudo leer.`);
  }
  return { filas, avisos };
}

/* ── 4. Guardar: sobre qué renglones y con qué listas ───────────────────── */

/** El mensaje literal del ERP. `PreciosEditor.cs:74` y `:89`. */
export const MENSAJE_ERP_SIN_TALLA = "Debe marcar por lo menos una talla";

export type RenglonDeTalla = { sku: string; talla: string; marcada: boolean };

/** Una lista en la pantalla de precios: su switch y lo que hay escrito. */
export type EntradaDeLista = { encendida: boolean; texto: string };

export type CambioDePrecios = {
  /** SKU genérico del artículo que se está editando. */
  sku: string;
  /** Un renglón por talla. El precio se guarda aquí, no en el artículo. */
  tallas: readonly RenglonDeTalla[];
  listas: Readonly<Partial<Record<Lista, EntradaDeLista>>>;
  /** El sí/no de `UscPrecios.cs:442`. Sin esto no se escribe nada. */
  confirmado: boolean;
};

export type RevisionDeGuardado = {
  puedeGuardar: boolean;
  problemas: string[];
  /** Las tallas marcadas: exactamente lo que viaja al servidor. */
  renglones: { sku: string; talla: string }[];
  /** Solo las listas prendidas y legibles. Lo que no está aquí NO se toca. */
  aEscribir: Partial<Record<Lista, number>>;
  /** Listas apagadas. Quedan como estaban; no valen cero. */
  sinTocar: Lista[];
};

/** Qué se va a escribir y qué le falta al cambio para poder escribirse.
 *
 * Tres reglas del ERP a la vez: la talla marcada (`PreciosEditor.cs:71-75`),
 * la confirmación (`UscPrecios.cs:442`) y el switch por lista
 * (`UscPrecios.cs:222-233`). */
export function revisarGuardado(cambio: CambioDePrecios): RevisionDeGuardado {
  const problemas: string[] = [];

  const marcadas = cambio.tallas.filter((t) => t.marcada);
  if (marcadas.length === 0) {
    problemas.push("Marque por lo menos una talla. El precio se guarda por talla, no por modelo.");
  }

  const aEscribir: Partial<Record<Lista, number>> = {};
  const sinTocar: Lista[] = [];
  let prendidas = 0;

  for (const lista of ORDEN_VISUAL_PANTALLA) {
    const entrada = cambio.listas[lista];
    if (!entrada || !entrada.encendida) {
      sinTocar.push(lista);
      continue;
    }
    prendidas += 1;
    const leido = interpretarPrecio(entrada.texto);
    if (!leido.ok) {
      problemas.push(`${NOMBRE_EN_PANTALLA[lista]}: ${leido.motivo}`);
      continue;
    }
    if (leido.valor === 0) {
      problemas.push(
        `${NOMBRE_EN_PANTALLA[lista]} está prendida con 0.00. Apagar la lista no es lo mismo que ponerla en cero: si no la quiere cambiar, apague el interruptor.`,
      );
      continue;
    }
    aEscribir[lista] = leido.valor;
  }

  if (prendidas === 0) {
    problemas.push("No hay ninguna lista prendida: no habría nada que guardar.");
  }
  if (!cambio.confirmado) {
    problemas.push("Falta confirmar el cambio antes de guardarlo.");
  }

  return {
    puedeGuardar: problemas.length === 0,
    problemas,
    renglones: marcadas.map((t) => ({ sku: t.sku, talla: t.talla })),
    aEscribir,
    sinTocar,
  };
}

/** Cambio de tipo (Inventariable / Descontinuado). Misma regla de la talla
 *  marcada y misma confirmación. `PreciosEditor.cs:86-90`, `UscPrecios.cs:535`. */
export function revisarCambioDeTipo(
  tallas: readonly RenglonDeTalla[],
  confirmado: boolean,
): { puedeGuardar: boolean; problemas: string[]; renglones: { sku: string; talla: string }[] } {
  const problemas: string[] = [];
  const marcadas = tallas.filter((t) => t.marcada);
  if (marcadas.length === 0) {
    problemas.push("Marque por lo menos una talla. El tipo se cambia talla por talla.");
  }
  if (!confirmado) problemas.push("Falta confirmar el cambio antes de aplicarlo.");
  return {
    puedeGuardar: problemas.length === 0,
    problemas,
    renglones: marcadas.map((t) => ({ sku: t.sku, talla: t.talla })),
  };
}

/* ── 5. Qué se puede hacer en cada pestaña ──────────────────────────────── */

export type Pestana = "PRECIOS_POR_ARTICULO" | "CARGA_MASIVA" | "LISTA_DE_PRECIOS";

export type AccionesDePestana = {
  guardar: boolean;
  cargarArchivo: boolean;
  cambiarTipo: boolean;
  exportar: boolean;
};

/** `UscPrecios.cs:276-311`. Las tres pestañas no hacen lo mismo, y el ERP
 *  apaga los botones que no aplican en vez de dejarlos tronar. */
export function accionesDePestana(pestana: Pestana): AccionesDePestana {
  switch (pestana) {
    case "PRECIOS_POR_ARTICULO":
      return { guardar: true, cargarArchivo: false, cambiarTipo: true, exportar: false };
    case "CARGA_MASIVA":
      return { guardar: true, cargarArchivo: true, cambiarTipo: false, exportar: false };
    case "LISTA_DE_PRECIOS":
      return { guardar: false, cargarArchivo: false, cambiarTipo: false, exportar: true };
  }
}

/* ── 6. Lo que no tenemos ───────────────────────────────────────────────── */

/** BRECHA DECLARADA. Datos que el ERP usa aquí y que no están en
 *  `datos-reales/`. No se inventan: se declaran y se dejan pendientes. */
export const BRECHAS_DECLARADAS: readonly string[] = [
  "La marca de talla descontinuada (Tipo 1 Inventariable / Tipo 2 Descontinuado, UscPrecios.cs:508 y :523) no está en datos-reales. Sin ella no se puede pintar la talla en rojo ni saber cuál ya no se surte: el cambio de tipo se puede aplicar, pero el estado actual de cada talla está en blanco.",
  "La plantilla de Excel que hoy usa el área de precios no la tenemos. El orden de columnas A-H está tomado del código del ERP (UscPrecios.cs:204-211), no del archivo real: antes de aceptar cargas hay que cotejarlo contra la plantilla viva para no romperles el archivo.",
  "La longitud del SKU genérico (el ERP recorta a 13 caracteres cuando el código mide 15 o más, UscPrecios.cs:91-98) no está confirmada contra el catálogo real, así que aquí el renglón se identifica con el par SKU + talla y no se arma un ITEMNMBR concatenado.",
];
