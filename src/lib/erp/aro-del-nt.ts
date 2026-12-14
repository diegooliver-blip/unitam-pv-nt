/* EL ARO DEL NT · funciones puras, sin React ni estado.
 *
 * En el NT el aro NO se elige por el tamaño del logotipo: es el de la POSICIÓN,
 * por tipo de prenda × clave completa (lin + sublin + posc) × talla. Sale de una
 * fila de `pvuPosicionPrenda` (C_Diametro, V_Diametro) + `pvuPosicionPrendaDetalle`
 * (Ancho, Alto, Diametro). Y cada aro tiene SU escala (px por cm): un contorno
 * hecho en un aro y declarado en otro el NT lo mide mal.
 *
 * Fuente: `conocimiento/negocio/manual-de-medidas.md` (SVN UnitamCode r4106).
 * Abreviaturas de cita, las de ese documento:
 *   MME = Unitam.Core/SolicitudLogotipos/Models/ManualMedidasEditor.cs
 *   UMM = Unitam.UI/SolicitudLogotipos/UscManualMedidas.cs
 *   UPE = Unitam.UI/Pedidos/UscPedidosEdit.cs
 *   REPO = Unitam.Repositories/SolicitudLogotipos/ManualMedidasRepository.cs
 *   SQL/ = BD/Stored Procedures/
 * Las líneas de MME:736-759, :849-876, :1028-1042, :1349-1367, :1424-1429,
 * :762-795, :1832-1848, :2121-2191 y REPO:101-104 se abrieron además en el checkout
 * `NT-VENTAS-LEGACY` (r3956) al escribir este módulo.
 *
 * QUIÉN ELIGE LA FILA no es asunto de este módulo: tipo de prenda por SKU de 10,
 * clave completa y talla los resuelve quien llama (manual-de-medidas.md §4).
 * Aquí entra la fila y sale el aro, el tope y la medida.
 *
 * DEPURAR: `evals/datos/reglas-aro-del-nt.ts` (369 combinaciones reales del ERP). */

/* ── Los aros y su escala ────────────────────────────────────────────────── */

/* Los cinco aros son constantes DENTRO del procedimiento, no una tabla.
 * SQL/spu_MedidasAros_Lkp.sql:9-12
 *   insert into #TmpAros(Aro) values(5.5),(8.5),(11),(13),(28) */
export const AROS_DEL_NT = [5.5, 8.5, 11, 13, 28] as const;
export type AroDelNt = (typeof AROS_DEL_NT)[number];

/* Px por cm del lienzo del NT («holgura») según el aro.
 * MME:1349-1367
 *   int holgura = (aro == 5.5) ? 50 : (aro == 8.5) ? 35 : (aro == 11) ? 32 :
 *                 (aro == 13) ? 32 : (aro == 28) ? 17 : 0; */
export const PX_POR_CM_DEL_ARO: Readonly<Record<AroDelNt, number>> = {
  5.5: 50,
  8.5: 35,
  11: 32,
  13: 32,
  28: 17,
};

export function esAroDelNt(aroCm: number): aroCm is AroDelNt {
  return (AROS_DEL_NT as readonly number[]).includes(aroCm);
}

/** Px por cm de un aro; **0** si no es uno de los cinco (MME:1355, :1365: el
 *  último `: 0`). Con 0 el NT no puede medir ni validar nada en ese aro. */
export function pxPorCmDelAro(aroCm: number): number {
  return esAroDelNt(aroCm) ? PX_POR_CM_DEL_ARO[aroCm] : 0;
}

/* El aro de 28 NO es un círculo: rectángulo redondeado de 28 × 27 cm.
 * MME:1424-1429
 *   recRedon.Create(…, (int)(this.aro * this.HolguraAro()),
 *                      (int)((this.aro - 1) * this.HolguraAro()), 135);
 * 135 px de radio de esquina ÷ 17 px/cm ≈ 7.94 cm. */
export const ARO_28 = {
  anchoCm: 28,
  altoCm: 27,
  radioDeEsquinaCm: 135 / 17,
} as const;

/* ── La fila ─────────────────────────────────────────────────────────────── */

/** La fila de pvuPosicionPrenda + pvuPosicionPrendaDetalle de UNA talla.
 *  `vDiametro` ya normalizado: el NT lee el NULL de la base como "" y el de
 *  las medidas como 0 (REPO:101-104, `dr.GetValue("V_Diametro", "")`). */
export type MedidaDeLaPosicionNt = {
  cDiametro: "S" | "N";
  vDiametro: "" | "W" | "H";
  ancho: number | null;
  alto: number | null;
  diametro: number | null;
};

/* El aro más chico que alcanza una medida; 28 si pasa de 28.
 * MME:849-875 (`ObtieneAroPorMedida`): recorre los rangos [0, 5.5], [5.5, 8.5]…
 *   if (medida >= inicioRango && medida <= finRango) { medidaAro = finRango; break; }
 *   else if (medida > 28) { medidaAro = 28; break; }
 * Los rangos son cerrados y gana el primero: 8.5 exacto es aro 8.5; 0 es 5.5.
 * Una medida negativa no entra a ningún rango y el NT devuelve 0: aquí `null`. */
export function aroPorMedida(medidaCm: number): AroDelNt | null {
  if (!Number.isFinite(medidaCm) || medidaCm < 0) return null;
  for (const aro of AROS_DEL_NT) if (medidaCm <= aro) return aro;
  return 28;
}

/* El aro de la posición en esa talla.
 * MME:736-759 (`ObtieneDiametroPosic`; la misma tabla en `ObtieneMedidaAro`,
 * MME:804-824):
 *   if (CDiametro == "S" && VDiametro == "")       medida = Diametro;
 *   else if (CDiametro == "S" && VDiametro == "W") medida = Ancho;
 *   else if (CDiametro == "S" && VDiametro == "H") medida = Alto;
 *   else if (CDiametro == "N") medida = ObtieneAroPorMedida(max(Ancho, Alto));
 * Con "S" el valor se devuelve TAL CUAL, sea o no un aro del catálogo: por eso
 * el tipo es `AroDelNt | number`. Con "N" manda C_Diametro aunque V_Diametro
 * traiga algo (5 filas vivas con N + W).
 *
 * HUECO DECLARADO — valores con "S" que no son aro (exportación del 2026-12-14,
 * 47 tipos de prenda): Diametro 7 → 26 filas, 8 → 1, 0.1 → 1; Ancho con W
 * 8 → 47 filas, 9 → 13. El fuente no les da escala (px/cm = 0) y `ValidaMedida`
 * los rechaza siempre (ver `contornoCabe`). Aquí NO se redondean al aro vecino.
 *
 * `null` = la fila no trae la columna que su modo lee. (El NT leería 0 —
 * REPO:101— y seguiría; aquí se declara el hueco en vez de fabricar un aro.) */
export function aroDeLaMedida(m: MedidaDeLaPosicionNt): AroDelNt | number | null {
  if (m.cDiametro === "S") {
    if (m.vDiametro === "") return m.diametro;
    if (m.vDiametro === "W") return m.ancho;
    return m.alto;
  }
  if (m.ancho == null && m.alto == null) return null;
  return aroPorMedida(Math.max(m.ancho ?? 0, m.alto ?? 0));
}

/* ── El tope ─────────────────────────────────────────────────────────────── */

export type LimiteDeLaMedida = {
  anchoMaxCm: number;
  altoMaxCm: number;
  /** `true`: además de la caja, cada punto del contorno va dentro del círculo
   *  de diámetro `aroCm`. `false`: rectángulo libre (C_Diametro = N). */
  circular: boolean;
  aroCm: number;
};

/* El tope de esa fila.
 * MME:515-598 (`ValidaMedida`), con medida = max(ancho, alto) del logotipo:
 *   S / ""  → excede si medida > Diametro                    (:521-540)
 *   S / "W" → excede si medida > Ancho  ||  alto > Alto      (:543-562)
 *   S / "H" → excede si medida > Alto   ||  ancho > Ancho    (:564-583)
 *   N       → excede si ancho > Ancho   ||  alto > Alto      (:584-594)
 * y en las tres ramas "S", si no excede, cada punto del contorno dentro del
 * círculo del aro (:530-538). SQL/spu_ValMedLogoXPedido.sql:67-85 repite la
 * caja sin el círculo.
 *
 * En W y H el lado que no es el aro queda topado por los dos: su propia columna
 * y el aro (porque `medida` es el lado MAYOR). Por eso el `min`. En la
 * exportación viva ninguna fila tiene ese lado mayor que su aro.
 *
 * `null` = falta alguna de las columnas que el modo compara. */
export function limiteDeLaMedida(m: MedidaDeLaPosicionNt): LimiteDeLaMedida | null {
  const aro = aroDeLaMedida(m);
  if (aro == null) return null;
  if (m.cDiametro === "S") {
    if (m.vDiametro === "") {
      return { anchoMaxCm: aro, altoMaxCm: aro, circular: true, aroCm: aro };
    }
    if (m.ancho == null || m.alto == null) return null;
    return m.vDiametro === "W"
      ? { anchoMaxCm: aro, altoMaxCm: Math.min(m.alto, aro), circular: true, aroCm: aro }
      : { anchoMaxCm: Math.min(m.ancho, aro), altoMaxCm: aro, circular: true, aroCm: aro };
  }
  if (m.ancho == null || m.alto == null) return null;
  return { anchoMaxCm: m.ancho, altoMaxCm: m.alto, circular: false, aroCm: aro };
}

/* Varias tallas (o varias posiciones) del mismo logotipo: manda la MÁS CHICA.
 * MME:804-840 (`ObtieneMedidaAro`) junta la medida de aro de cada posición
 * elegida y MME:899-916 (`ArosPosicionesSelec`) se queda con el menor:
 *   this.aro = this.listArosPosc.AsQueryable().Min();
 * El tope es el más restrictivo porque el pedido valida el logotipo contra
 * CADA talla de la partida (manual-de-medidas.md §4 y §7; UPE:2856-2886).
 *
 * Las tallas sin fila NO se suponen: se devuelven aparte. En el NT bloquean al
 * guardar el pedido («Las tallas del articulo … no cuentan con la configuración
 * de medidas», UPE:2874-2880).
 *
 * `null` = ninguna talla trae medida.
 *
 * HUECO DECLARADO: si la medida menor es un valor "S" fuera de lista (7, 8, 9…)
 * se devuelve tal cual. En el Manual el NT trabajaría en el siguiente aro del
 * catálogo (MME:827-840) pero en el pedido `ValidaMedida` lo rechaza siempre;
 * cuál de los dos manda lo decide una persona, no este módulo. */
export function aroYLimiteDelLogotipo(
  porTalla: ReadonlyArray<{ talla: string; medida: MedidaDeLaPosicionNt | null }>,
): {
  aroCm: number;
  anchoMaxCm: number;
  altoMaxCm: number;
  circular: boolean;
  tallasSinMedida: string[];
} | null {
  const tallasSinMedida: string[] = [];
  let junto: LimiteDeLaMedida | null = null;
  for (const { talla, medida } of porTalla) {
    const l = medida ? limiteDeLaMedida(medida) : null;
    if (!l) {
      tallasSinMedida.push(talla);
      continue;
    }
    junto = junto
      ? {
          aroCm: Math.min(junto.aroCm, l.aroCm),
          anchoMaxCm: Math.min(junto.anchoMaxCm, l.anchoMaxCm),
          altoMaxCm: Math.min(junto.altoMaxCm, l.altoMaxCm),
          circular: junto.circular || l.circular,
        }
      : l;
  }
  return junto ? { ...junto, tallasSinMedida } : null;
}

/* ── La medida ───────────────────────────────────────────────────────────── */

/* Truncar a 1 decimal hacia cero.
 * MME:1028-1042 (`Truncate`): redondea y, si subió, resta 0.1.
 * El NT lo hace en `decimal`; el épsilon sólo absorbe el ruido del binario
 * (4.3 × 32 ÷ 32 no debe leerse 4.2). */
function truncarA1(cm: number): number {
  if (!Number.isFinite(cm)) return 0;
  const signo = cm < 0 ? -1 : 1;
  return (signo * Math.floor(Math.abs(cm) * 10 + 1e-7)) / 10;
}

/* La medida que el NT lee de un contorno.
 * MME:1797-1813 (`CalculaMedidasLogotipoPolygon`) con MME:1335-1347
 * (`CalculaMedida`): caja envolvente de los puntos en px del lienzo, dividida
 * entre la holgura del aro, truncada a 1 decimal. Con holgura 0 (aro fuera de
 * lista) el NT deja 0 × 0 (MME:1797-1825). */
export function medidaQueLeeElNt(
  cajaPx: { ancho: number; alto: number },
  aroCm: number,
): { anchoCm: number; altoCm: number } {
  const pxPorCm = pxPorCmDelAro(aroCm);
  if (pxPorCm === 0) return { anchoCm: 0, altoCm: 0 };
  return {
    anchoCm: truncarA1(cajaPx.ancho / pxPorCm),
    altoCm: truncarA1(cajaPx.alto / pxPorCm),
  };
}

const HOLGURA_DE_CALCULO = 1e-9;
const cm = (n: number) => `${Math.round(n * 10) / 10} cm`;

/** ¿El punto (cm, origen en el centro del aro) queda dentro del aro de 28?
 *  Rectángulo redondeado 28 × 27 con esquinas de radio 135 px (MME:1424-1429).
 *  SUPOSICIÓN declarada: el NT no prueba la curva exacta sino una lista de
 *  coordenadas de la esquina (`listCoordenadasCurvasAro28`, MME:2163-2187) que
 *  no se leyó cómo se arma; aquí se usa el arco geométrico. */
function dentroDelAro28(x: number, y: number): boolean {
  const mx = ARO_28.anchoCm / 2;
  const my = ARO_28.altoCm / 2;
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  if (ax > mx + HOLGURA_DE_CALCULO || ay > my + HOLGURA_DE_CALCULO) return false;
  const r = ARO_28.radioDeEsquinaCm;
  const dx = ax - (mx - r);
  const dy = ay - (my - r);
  if (dx <= 0 || dy <= 0) return true;
  return dx * dx + dy * dy <= r * r + HOLGURA_DE_CALCULO;
}

/* ¿El contorno cabe? Puntos en cm con el origen en el CENTRO del aro (el NT
 * centra el aro en el lienzo, MME:1398-1399, y mide los puntos desde ahí).
 *
 * 1. La caja, medida como la lee el NT (truncada a 1 decimal), contra el tope;
 *    comparación estricta: medir exactamente el tope CABE (MME:515-598).
 * 2. Con aro circular, CADA PUNTO dentro del círculo (MME:530-538):
 *      (x − c)² + (y − c)² > (D × holgura(D) / 2)²  → excede
 *    Si D no es un aro del catálogo, holgura = 0, el radio es 0 y todo punto
 *    queda fuera: SIEMPRE excede (MME:529-538 + :1359-1367).
 * 3. Con rectángulo libre (N) el pedido no prueba puntos, pero el Manual no
 *    deja guardar un contorno que se sale del aro de trabajo («Algunos puntos
 *    del contorno de la imagen sobresalen del area de trabajo.», UMM:655-659;
 *    `ValidatePointsDiameter`, MME:2121-2191: círculo, o las 4 rectas y las 4
 *    esquinas en el de 28). */
export function contornoCabe(
  puntosCm: ReadonlyArray<{ x: number; y: number }>,
  limite: ReturnType<typeof limiteDeLaMedida>,
): { cabe: boolean; motivo?: string } {
  if (!limite) {
    return {
      cabe: false,
      motivo:
        "El ERP no tiene medida para esta posición en esta talla. Escoge otra posición o consulta a Bordados.",
    };
  }
  /* «Debe de marcar por lo menos 3 puntos.» (UMM:637-653) */
  if (puntosCm.length < 3) {
    return { cabe: false, motivo: "El contorno del logotipo necesita por lo menos 3 puntos." };
  }
  if (limite.circular && !esAroDelNt(limite.aroCm)) {
    return {
      cabe: false,
      motivo: `El ERP tiene esta posición con un aro de ${cm(limite.aroCm)}, que no existe (los aros son de 5.5, 8.5, 11, 13 y 28). El NT rechaza cualquier logotipo ahí: consulta a Bordados o escoge otra posición.`,
    };
  }

  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const p of puntosCm) {
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y);
    y1 = Math.max(y1, p.y);
  }
  const ancho = truncarA1(x1 - x0);
  const alto = truncarA1(y1 - y0);
  if (ancho > limite.anchoMaxCm || alto > limite.altoMaxCm) {
    return {
      cabe: false,
      motivo: `El logotipo mide ${cm(ancho)} de ancho por ${cm(alto)} de alto y aquí lo más que cabe es ${cm(limite.anchoMaxCm)} por ${cm(limite.altoMaxCm)}. Hazlo más chico o escoge otra posición.`,
    };
  }

  if (limite.aroCm === 28) {
    if (puntosCm.some((p) => !dentroDelAro28(p.x, p.y))) {
      return {
        cabe: false,
        motivo:
          "Una parte del logotipo se sale del bastidor de 28 (mide 28 por 27 cm, con las esquinas redondeadas). Céntralo o hazlo más chico.",
      };
    }
    return { cabe: true };
  }

  if (limite.circular || esAroDelNt(limite.aroCm)) {
    const r2 = (limite.aroCm / 2) ** 2 + HOLGURA_DE_CALCULO;
    if (puntosCm.some((p) => p.x * p.x + p.y * p.y > r2)) {
      return {
        cabe: false,
        motivo: `La caja del logotipo cabe, pero una esquina se sale del aro redondo de ${cm(limite.aroCm)}. Céntralo o hazlo un poco más chico.`,
      };
    }
  }
  return { cabe: true };
}

/* ── El tamaño que se cobra ──────────────────────────────────────────────── */

/* Chico, Mediano o Grande, sobre el lado mayor.
 * MME:1832-1848 (`CalculaTamanoLogotipo`, técnicas 1, 2, 5 y 7):
 *   if (tamanoMayor > 0 && this.Ancho <= 13)       → IdTamaño 4 (Chico)
 *   if (tamanoMayor > 13 && tamanoMayor <= 20)     → IdTamaño 3 (Mediano)
 *   if (tamanoMayor > 20)                          → IdTamaño 2 (Grande)
 * Son tres `if` sueltos y gana el último que cumple; el primero mira el ANCHO,
 * pero como los otros dos lo pisan cuando el lado mayor pasa de 13, el resultado
 * depende sólo del lado mayor. Sin techo para Grande.
 *
 * `null` (cambio respecto a la firma pedida): con lado mayor 0 o negativo el NT
 * deja el tamaño sin calcular («Calcule el tamaño del logotipo.»); devolver
 * «chico» sería cobrar un logotipo que nadie midió.
 * Impreso (3) y vinil (8) tienen otros cortes (MME:1849-1881) y NO pasan por aquí. */
export function tamanoQueSeCobra(ladoMayorCm: number): "chico" | "mediano" | "grande" | null {
  if (!Number.isFinite(ladoMayorCm) || ladoMayorCm <= 0) return null;
  if (ladoMayorCm > 20) return "grande";
  if (ladoMayorCm > 13) return "mediano";
  return "chico";
}

/* ── El contorno guarda su aro ───────────────────────────────────────────── */

/* Un contorno capturado en un aro MAYOR que el de la posición, o sin aro
 * guardado, no sirve: el NT borra los puntos y exige recapturarlo.
 * UPE:3081-3112 (y :2835-2843): para toda posición con C_Diametro = "S",
 *   si Aro == 0  o  Aro > d   (d = Diametro, o Ancho con W, o Alto con H)
 * → «Capture el contorno de los siguientes logotipos segun el diámetro indicado
 *   por la posición» (UPE:2897-2909).
 * OJO quien llama: el NT sólo aplica esto a posiciones "S". En una "N" no lo
 * comprueba al guardar; pasarla por aquí es más estricto que el NT. */
export function contornoSirveParaLaPosicion(
  aroDelContorno: number,
  aroDeLaPosicion: number,
): boolean {
  if (!Number.isFinite(aroDelContorno) || aroDelContorno <= 0) return false;
  return aroDelContorno <= aroDeLaPosicion;
}

/* ── Impreso y vinil: área, no aro ───────────────────────────────────────── */

/* SQL/spu_MedidasAreas_Lkp.sql:12-15 (constantes del SP), [ancho, alto] en cm. */
export const AREAS_DEL_NT = {
  impreso: [
    [13, 13],
    [20, 20],
    [36, 38],
    [38, 58],
  ],
  vinil: [
    [13, 13],
    [20, 20],
    [27, 22],
  ],
} as const;

/* El área de trabajo de impreso (técnica 3) o vinil (8).
 * MME:762-795: por cada posición, la primera área (de menor a mayor) con
 *   Ancho >= posicion.Ancho && Alto >= posicion.Alto;
 * la vigente es la MÁS CHICA de las que resultaron; si ninguna cabe, la mayor.
 * Escala: siempre un cuadro de 400 px (MME:2890-2903) → `area.Ancho / 400` cm
 * por px (MME:2881-2885).
 * MME:762-795 y :2878-2888 se abrieron en el checkout r3956; el SP de áreas se
 * cita por manual-de-medidas.md §1. No hay exportación viva de impreso/vinil
 * contra qué probar esta función: sólo casos del fuente.
 * `null` = ninguna posición trae ancho y alto. */
export function areaDeLaTecnica(
  tecnica: keyof typeof AREAS_DEL_NT,
  posiciones: ReadonlyArray<{ ancho: number | null; alto: number | null }>,
): { anchoCm: number; altoCm: number; cmPorPx: number } | null {
  const areas = AREAS_DEL_NT[tecnica];
  let indice: number | null = null;
  let algunaSinArea = false;
  for (const p of posiciones) {
    if (p.ancho == null || p.alto == null) continue;
    const i = areas.findIndex(([a, h]) => a >= p.ancho! && h >= p.alto!);
    if (i < 0) algunaSinArea = true;
    else indice = indice == null ? i : Math.min(indice, i);
  }
  if (indice == null) {
    if (!algunaSinArea) return null;
    indice = areas.length - 1;
  }
  const area = areas[indice];
  if (!area) return null;
  const [anchoCm, altoCm] = area;
  return { anchoCm, altoCm, cmPorPx: anchoCm / 400 };
}

/* ── Adaptador: lo que la app ya tiene → la fila del NT ──────────────────── */

/** La forma en que la app ya carga una medida por talla: `MedidaDeTalla`
 *  (`medida-de-la-posicion.ts`, la que devuelven `medidaEnTalla` de
 *  `use-mapa-del-erp.ts` y `medidaDelCatalogo`) y `MedidaDelErp` del bridge
 *  son compatibles con esto sin conversión. */
export type FilaDeMedidaDeLaApp = {
  cDiametro: string | null | undefined;
  vDiametro: string | null | undefined;
  ancho: number | null;
  alto: number | null;
  diametro: number | null;
};

/* Normaliza como el NT lee la base (REPO:101-104: NULL → ""), sin inferir.
 * `null` cuando no se puede saber el modo:
 *  - sin fila;
 *  - C_Diametro que no es S ni N: `ObtieneDiametroPosic` no entra a ninguna
 *    rama y deja 0 (MME:738-758). Aquí NO se deduce el modo de las columnas
 *    llenas, como sí hace `maximoDe` (ajuste-logo.ts) y lo declara INFERIDO;
 *  - "S" con un V_Diametro que no es "", W ni H: misma caída a 0. */
export function medidaNtDe(
  fila: FilaDeMedidaDeLaApp | null | undefined,
): MedidaDeLaPosicionNt | null {
  if (!fila) return null;
  const c = (fila.cDiametro ?? "").trim().toUpperCase();
  const v = (fila.vDiametro ?? "").trim().toUpperCase();
  const numero = (n: number | null | undefined) =>
    typeof n === "number" && Number.isFinite(n) ? n : null;
  const medidas = {
    ancho: numero(fila.ancho),
    alto: numero(fila.alto),
    diametro: numero(fila.diametro),
  };
  if (c === "N") return { cDiametro: "N", vDiametro: v === "W" || v === "H" ? v : "", ...medidas };
  if (c !== "S") return null;
  if (v !== "" && v !== "W" && v !== "H") return null;
  return { cDiametro: "S", vDiametro: v, ...medidas };
}

/** Lo mismo desde una posición del catálogo local (`PosicionDelCatalogo` de
 *  ajuste-logo.ts: modo en la posición, medidas por talla). */
export function medidaNtDeLaPosicion(
  posicion:
    | {
        cDiametro?: string | null;
        vDiametro?: string | null;
        medidas: Readonly<
          Record<string, { ancho: number | null; alto: number | null; diametro: number | null }>
        >;
      }
    | null
    | undefined,
  talla: string,
): MedidaDeLaPosicionNt | null {
  const m = posicion?.medidas[talla.trim().toUpperCase()];
  if (!posicion || !m) return null;
  return medidaNtDe({ cDiametro: posicion.cDiametro, vDiametro: posicion.vDiametro, ...m });
}

/** Junta el adaptador con la regla: el aro y el tope de un logotipo en las
 *  tallas de la partida, con la función de medida que el estudio ya tiene
 *  (`delErp.medidaEnTalla(clave, talla)`). */
export function aroYLimiteEnLasTallas(
  tallas: readonly string[],
  medidaEnTalla: (talla: string) => FilaDeMedidaDeLaApp | null | undefined,
): ReturnType<typeof aroYLimiteDelLogotipo> {
  const unicas = [...new Set(tallas.map((t) => t.trim().toUpperCase()).filter(Boolean))];
  return aroYLimiteDelLogotipo(
    unicas.map((talla) => ({ talla, medida: medidaNtDe(medidaEnTalla(talla)) })),
  );
}
