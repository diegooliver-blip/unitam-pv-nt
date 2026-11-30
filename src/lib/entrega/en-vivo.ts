import {
  aplicarTemporada,
  type AjusteDeEntrega,
  type Modalidad,
  type Temporada,
} from "./temporada";

/* LA ENTREGA EN VIVO (v44 · P8B, C35). Diego, 30-nov-2026: «un botón para que
 * se haga la revisión en vivo y me diga en cuánto tiempo [llega el Super Fast
 * o normal], tomando en cuenta la temporada, y si no hay disponibilidad, que
 * me diga las tiendas que la tienen para llamar y solicitar un traspaso».
 *
 * Regla PURA: sin red y sin reloj propio. El servidor (`src/server/entrega/`)
 * le pasa la hora, el calendario Super Fast, los festivos y las existencias
 * que leyó del ERP; aquí sólo se decide. Nunca inventa una fecha: sin la
 * respuesta del ERP contesta «por confirmar».
 *
 * FECHA BASE, con el procedimiento del NT:
 *  - Super Fast: el «rayito» (`UscSuperFast`, UscSuperFast.cs:26) muestra
 *    Spu_SuperFastInfo @Aplica=0 (Spu_SuperFastInfo.sql:6-20): por día, lo que
 *    resta del tope de bordados (B) e impresiones (I). La fecha es el PRIMER
 *    día cuya Resta alcanza las piezas del pedido; bordado = IdTipoLogotipo
 *    1/2/5/7, impresión = 3/8 (EditorPedido.cs:3113-3114). Después de las
 *    16:00 lo que resta HOY es 0 (Spu_SuperFastInfo.sql:15).
 *  - Normal: hoy + los días del plazo de la sucursal, contando HOY y saltando
 *    sábado y domingo (EditorPedido.cs:1387-1402, `fechaDiasHabiles`).
 * AJUSTES, cada uno con su regla:
 *  - festivo (MEJORA sobre el NT): pvDiasFestivos no cuenta como día hábil.
 *  - temporada: `aplicarTemporada` (8A), los días extra también saltan festivos.
 *  - traspaso: si la sucursal no tiene la prenda, «más el tiempo que confirme
 *    la tienda»: el ERP no tiene ese dato (PENDIENTE declarado). */

export const ZONA_HORARIA = "America/Mexico_City";
export const HORA_DE_CORTE_SF = 16;

/* ── Entradas ──────────────────────────────────────────────────────────── */

export type DiaSuperFast = {
  /** YYYY-MM-DD */
  fecha: string;
  tipo: "B" | "I";
  tope: number;
  acumulado: number;
  resta: number;
};
export type CalendarioSuperFast = {
  /** GETDATE() del servidor SQL, hora local, "YYYY-MM-DDTHH:mm:ss". */
  ahoraServidor: string;
  dias: DiaSuperFast[];
};
export type Festivo = { fecha: string; descripcion: string };
export type ContactoDeSucursal = {
  clave: string;
  nombre: string;
  telefono1: string | null;
  telefono2: string | null;
};
export type ExistenciaDeSucursal = {
  sku: string;
  sucursal: string;
  nombreSucursal: string;
  disponible: number;
  enConteo: boolean;
};

export type TallaParaEntrega = { sku: string; talla: string; cantidad: number };
export type PartidaParaEntrega = {
  sku13: string;
  descripcion: string;
  color: string;
  tallas: TallaParaEntrega[];
  /** Piezas con bordado (IdTipoLogotipo 1/2/5/7) para el tope B. */
  bordados: number;
  /** Piezas con impresión o vinil (3/8) para el tope I. */
  impresiones: number;
};

export type DatosDelErp = {
  calendario: CalendarioSuperFast | null;
  festivos: Festivo[] | null;
  /** Por sku13; `null` en un modelo = el ERP no contestó ese modelo. */
  existencias: Record<string, ExistenciaDeSucursal[] | null>;
  contactos: ContactoDeSucursal[] | null;
  /** Por qué faltó algo (para el aviso; sin datos técnicos). */
  motivos: string[];
};

export type EntradaEntregaEnVivo = {
  /** El reloj del SERVIDOR (inyectable en pruebas). */
  ahora: Date;
  modalidad: Modalidad;
  /** Sucursal cuya existencia cuenta como «aquí». */
  sucursal: string;
  plazo: { clave: string; descripcion: string; dias: number } | null;
  partidas: PartidaParaEntrega[];
  erp: DatosDelErp;
  /** YYYY-MM-DD que dio el rayito del NT, capturada a mano (ERP caído). */
  fechaCapturada?: string | null;
  temporadas?: readonly Temporada[];
};

/* ── Salida ────────────────────────────────────────────────────────────── */

export type FaltanteAqui = {
  sku: string;
  sku13: string;
  descripcion: string;
  color: string;
  talla: string;
  cantidad: number;
  aqui: number;
  faltan: number;
};
export type TiendaConExistencia = {
  clave: string;
  nombre: string;
  telefonos: string[];
  cubreTodo: boolean;
  /** Piezas de lo que falta que esta tienda puede mandar. */
  piezas: number;
  porTalla: {
    sku: string;
    descripcion: string;
    color: string;
    talla: string;
    disponible: number;
    faltan: number;
  }[];
};
export type ExistenciaDelPedido =
  | { estado: "hay-aqui"; sucursal: string; faltantes: []; tiendas: [] }
  | {
      estado: "falta-aqui";
      sucursal: string;
      faltantes: FaltanteAqui[];
      tiendas: TiendaConExistencia[];
    }
  | { estado: "ninguna"; sucursal: string; faltantes: FaltanteAqui[]; tiendas: [] }
  | { estado: "sin-dato"; sucursal: string; faltantes: []; tiendas: []; motivo: string };

export type EstadoDeLaEntrega = "en-vivo" | "por-confirmar" | "capturada-a-mano";

export type EntregaEnVivo = {
  estado: EstadoDeLaEntrega;
  /** La modalidad con que se calculó (Super Fast sin bordado cae en normal). */
  modalidad: Modalidad;
  /** yyyymmdd en la hora de la sucursal. */
  hoy: string;
  /** "HH:mm" de la revisión (hora de la sucursal). */
  revisadoA: string;
  fechaBase: string | null;
  origenBase: "super-fast-erp" | "plazo-erp" | "rayito-a-mano" | null;
  /** El procedimiento citado con que salió la base. */
  procedimiento: string;
  plazo: { clave: string; descripcion: string; dias: number } | null;
  ajustes: AjusteDeEntrega[];
  fechaFinal: string | null;
  /** La fecha no incluye un tiempo que aún no se sabe (traspaso, producción). */
  fechaMinima: boolean;
  corte: { hora: string; paso: boolean; minutosRestantes: number | null };
  /** ISO: hasta cuándo vale esta respuesta. */
  vigenteHasta: string;
  existencia: ExistenciaDelPedido;
  avisos: string[];
  porConfirmar: string | null;
};

/* ── Fechas (yyyymmdd, en la hora de la sucursal) ──────────────────────── */

const fmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONA_HORARIA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Fecha y hora de un instante en America/Mexico_City. */
export function enMexico(d: Date): { dia: string; hora: number; minuto: number } {
  const partes = fmt.formatToParts(d);
  const p = (t: Intl.DateTimeFormatPartTypes) => partes.find((x) => x.type === t)?.value ?? "";
  return {
    dia: `${p("year")}${p("month")}${p("day")}`,
    hora: Number(p("hour")),
    minuto: Number(p("minute")),
  };
}

const aUtc = (s: string) =>
  new Date(Date.UTC(Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6, 8))));
const aTexto = (d: Date) => d.toISOString().slice(0, 10).replaceAll("-", "");
const sinGuiones = (s: string) => s.replaceAll("-", "").slice(0, 8);
const finDeSemana = (d: Date) => d.getUTCDay() === 0 || d.getUTCDay() === 6;

/** EditorPedido.ObtenerFechaDiasHabiles (EditorPedido.cs:1387-1402): cuenta
 *  desde HOY (i = 0) y salta sábado y domingo. Con `festivos` (mejora) tampoco
 *  cuentan los días de pvDiasFestivos. Sin festivos es idéntica al NT. */
export function habilesDesdeHoy(hoy: string, dias: number, festivos: ReadonlySet<string>): string {
  const base = aUtc(hoy);
  let fin = base;
  let cont = 0;
  let i = 0;
  while (cont < dias) {
    fin = new Date(base.getTime() + i++ * 86_400_000);
    if (!finDeSemana(fin) && !festivos.has(aTexto(fin))) cont++;
  }
  return aTexto(fin);
}

/** Suma `n` días hábiles a partir del día siguiente (sin fines ni festivos). */
export function sumarHabiles(desde: string, n: number, festivos: ReadonlySet<string>): string {
  const d = aUtc(desde);
  let cont = 0;
  while (cont < n) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (!finDeSemana(d) && !festivos.has(aTexto(d))) cont++;
  }
  return aTexto(d);
}

/* ── Existencia y tiendas ──────────────────────────────────────────────── */

export function existenciaDelPedido(
  sucursal: string,
  partidas: readonly PartidaParaEntrega[],
  existencias: DatosDelErp["existencias"],
  contactos: readonly ContactoDeSucursal[] | null,
): ExistenciaDelPedido {
  const suc = sucursal.trim().toUpperCase();
  const sinDato = partidas.filter((p) => !existencias[p.sku13]);
  if (partidas.length === 0 || sinDato.length > 0)
    return {
      estado: "sin-dato",
      sucursal: suc,
      faltantes: [],
      tiendas: [],
      motivo:
        partidas.length === 0
          ? "el pedido no tiene prendas"
          : `el ERP no contestó la existencia de ${sinDato.map((p) => p.descripcion || p.sku13).join(", ")}`,
    };
  const faltantes: FaltanteAqui[] = [];
  for (const p of partidas) {
    const filas = existencias[p.sku13] ?? [];
    const porSku = new Map<string, number>();
    for (const t of p.tallas) porSku.set(t.sku, (porSku.get(t.sku) ?? 0) + t.cantidad);
    for (const [sku, cantidad] of porSku) {
      const aqui = filas
        .filter((f) => f.sku === sku && f.sucursal.trim().toUpperCase() === suc && !f.enConteo)
        .reduce((s, f) => s + Math.max(0, f.disponible), 0);
      if (aqui < cantidad)
        faltantes.push({
          sku,
          sku13: p.sku13,
          descripcion: p.descripcion,
          color: p.color,
          talla: p.tallas.find((t) => t.sku === sku)?.talla ?? sku.slice(13, 15),
          cantidad,
          aqui,
          faltan: cantidad - aqui,
        });
    }
  }
  if (faltantes.length === 0)
    return { estado: "hay-aqui", sucursal: suc, faltantes: [], tiendas: [] };

  const telefonos = new Map<string, string[]>();
  for (const c of contactos ?? [])
    telefonos.set(
      c.clave.trim().toUpperCase(),
      [c.telefono1, c.telefono2].filter((t): t is string => Boolean(t && t.trim())),
    );
  const porTienda = new Map<string, TiendaConExistencia>();
  for (const f of faltantes) {
    for (const e of existencias[f.sku13] ?? []) {
      const clave = e.sucursal.trim().toUpperCase();
      if (e.sku !== f.sku || clave === suc || e.enConteo || e.disponible <= 0) continue;
      const t = porTienda.get(clave) ?? {
        clave,
        nombre: e.nombreSucursal.trim() || clave,
        telefonos: telefonos.get(clave) ?? [],
        cubreTodo: false,
        piezas: 0,
        porTalla: [],
      };
      const previa = t.porTalla.find((x) => x.sku === f.sku);
      if (previa) previa.disponible += e.disponible;
      else
        t.porTalla.push({
          sku: f.sku,
          descripcion: f.descripcion,
          color: f.color,
          talla: f.talla,
          disponible: e.disponible,
          faltan: f.faltan,
        });
      porTienda.set(clave, t);
    }
  }
  const tiendas = [...porTienda.values()].map((t) => ({
    ...t,
    piezas: t.porTalla.reduce((s, x) => s + Math.min(x.disponible, x.faltan), 0),
    cubreTodo: faltantes.every((f) =>
      t.porTalla.some((x) => x.sku === f.sku && x.disponible >= f.faltan),
    ),
  }));
  /* Primero las que cubren TODO lo que falta (una sola llamada), luego las que
   * más piezas mandan; a igualdad, la de más existencia y luego por nombre. */
  tiendas.sort(
    (a, b) =>
      Number(b.cubreTodo) - Number(a.cubreTodo) ||
      b.piezas - a.piezas ||
      b.porTalla.reduce((s, x) => s + x.disponible, 0) -
        a.porTalla.reduce((s, x) => s + x.disponible, 0) ||
      a.nombre.localeCompare(b.nombre, "es"),
  );
  return tiendas.length > 0
    ? { estado: "falta-aqui", sucursal: suc, faltantes, tiendas }
    : { estado: "ninguna", sucursal: suc, faltantes, tiendas: [] };
}

/** El texto para pedir el traspaso: artículo, color, talla y cantidad. SIN
 *  datos del cliente. */
export function textoDelTraspaso(
  destino: string,
  tienda: Pick<TiendaConExistencia, "nombre" | "porTalla">,
): string {
  const lineas = tienda.porTalla.map(
    (x) =>
      `- ${x.descripcion || x.sku.slice(0, 13)} · color ${x.color || "—"} · talla ${x.talla} · ${Math.min(x.disponible, x.faltan)} pza (SKU ${x.sku})`,
  );
  return [`Solicitud de traspaso de ${tienda.nombre} a ${destino}:`, ...lineas].join("\n");
}

/* ── La fecha ──────────────────────────────────────────────────────────── */

const ajusteFestivo = (dias: number, nombres: string[]): AjusteDeEntrega => ({
  regla: "festivo",
  id: "festivos",
  dias,
  unidad: "habiles",
  texto: `+${dias} día${dias === 1 ? "" : "s"} hábil${dias === 1 ? "" : "es"} por festivo (${nombres.join(", ")})`,
  porque: "el día festivo no se trabaja (pvDiasFestivos; el NT no lo toma en cuenta)",
  procedencia: {
    tipo: "REAL",
    quien: "ERP · pvDiasFestivos",
    fecha: "2026-11-30",
    cita: "Usp_ObtenerFestivos.sql:6-9",
  },
});

const AJUSTE_TRASPASO: AjusteDeEntrega = {
  regla: "traspaso",
  id: "traspaso",
  dias: null,
  unidad: "habiles",
  texto: "+ el tiempo de traspaso que confirme la tienda",
  porque: "no hay existencia completa en esta sucursal",
  procedencia: {
    tipo: "PENDIENTE",
    quien: "Sistemas",
    fecha: "2026-11-30",
    cita: "el ERP no guarda el tiempo de traspaso entre tiendas",
  },
};

function hhmm(h: number, m: number) {
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Medianoche siguiente (America/Mexico_City, UTC−6 todo el año desde 2022). */
function finDelDia(hoy: string): Date {
  return new Date(aUtc(hoy).getTime() + 86_400_000 + 6 * 3_600_000);
}
function corteDeHoy(hoy: string): Date {
  return new Date(aUtc(hoy).getTime() + (HORA_DE_CORTE_SF + 6) * 3_600_000);
}

export function calcularEntregaEnVivo(e: EntradaEntregaEnVivo): EntregaEnVivo {
  const local = enMexico(e.ahora);
  /* La hora que manda para el corte es la del SERVIDOR SQL (la del SP); sin
   * ella, la del servidor de la plataforma en la zona de la sucursal. */
  const sql = e.erp.calendario?.ahoraServidor ?? "";
  const refSql = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(sql)
    ? {
        dia: sinGuiones(sql.slice(0, 10)),
        hora: Number(sql.slice(11, 13)),
        minuto: Number(sql.slice(14, 16)),
      }
    : null;
  const ref = refSql ?? local;
  const hoy = ref.dia;
  const pasoCorte = ref.hora >= HORA_DE_CORTE_SF;
  const minutosRestantes = pasoCorte ? null : (HORA_DE_CORTE_SF - ref.hora) * 60 - ref.minuto;
  const avisos: string[] = [];
  const festivosSet = new Set((e.erp.festivos ?? []).map((f) => sinGuiones(f.fecha)));
  const nombreFestivo = (d: string) =>
    e.erp.festivos?.find((f) => sinGuiones(f.fecha) === d)?.descripcion ?? d;

  const existencia = existenciaDelPedido(
    e.sucursal,
    e.partidas,
    e.erp.existencias,
    e.erp.contactos,
  );

  const piezasB = e.partidas.reduce((s, p) => s + p.bordados, 0);
  const piezasI = e.partidas.reduce((s, p) => s + p.impresiones, 0);
  let modalidad = e.modalidad;
  if (modalidad === "super-fast" && piezasB + piezasI === 0) {
    modalidad = "normal";
    avisos.push(
      "Super Fast necesita al menos una prenda con bordado o impresión (ValidaSuperFast, EditorPedido.cs:3163): se calculó como entrega normal.",
    );
  }

  const base: Omit<
    EntregaEnVivo,
    | "estado"
    | "fechaBase"
    | "origenBase"
    | "procedimiento"
    | "ajustes"
    | "fechaFinal"
    | "fechaMinima"
    | "porConfirmar"
  > = {
    modalidad,
    hoy,
    revisadoA: hhmm(local.hora, local.minuto),
    plazo: modalidad === "normal" ? e.plazo : null,
    corte: { hora: `${HORA_DE_CORTE_SF}:00`, paso: pasoCorte, minutosRestantes },
    vigenteHasta: (modalidad === "super-fast" && !pasoCorte
      ? corteDeHoy(hoy)
      : finDelDia(hoy)
    ).toISOString(),
    existencia,
    avisos,
  };

  /* Ajustes después de la base: festivos (si la base cae en uno), temporada
   * (con días hábiles que también saltan festivos) y traspaso. */
  const conAjustes = (
    fechaBase: string,
    conFestivos: string,
    ajustesPrevios: AjusteDeEntrega[],
  ) => {
    const ajustes = [...ajustesPrevios];
    const t = aplicarTemporada({
      fechaBase: conFestivos,
      levantadoEl: hoy,
      modalidad,
      ...(e.temporadas ? { temporadas: e.temporadas } : {}),
    });
    let final = conFestivos;
    const temp = t.ajustes[0];
    if (temp) {
      ajustes.push(temp);
      final =
        temp.unidad === "habiles" && temp.dias != null
          ? sumarHabiles(conFestivos, temp.dias, festivosSet)
          : t.fechaFinal;
    }
    let fechaMinima = false;
    if (existencia.estado === "falta-aqui") {
      ajustes.push(AJUSTE_TRASPASO);
      fechaMinima = true;
    } else if (existencia.estado === "ninguna") {
      fechaMinima = true;
      avisos.push(
        "Ninguna tienda tiene lo que falta: la fecha depende de producción o de ALM PT. No la prometas sin confirmarla.",
      );
    } else if (existencia.estado === "sin-dato") {
      avisos.push(`No se revisó la existencia: ${existencia.motivo}.`);
    }
    return { fechaBase, ajustes, fechaFinal: final, fechaMinima };
  };

  /* 1 · Capturada a mano: la fecha del rayito del NT + temporada. */
  const capturada = (e.fechaCapturada ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(capturada)) {
    const f = sinGuiones(capturada);
    return {
      ...base,
      estado: "capturada-a-mano",
      origenBase: "rayito-a-mano",
      procedimiento: "Fecha del rayito del NT capturada a mano (UscSuperFast), sin temporada.",
      porConfirmar: null,
      ...conAjustes(f, f, []),
    };
  }

  const porConfirmar = (motivo: string): EntregaEnVivo => ({
    ...base,
    estado: "por-confirmar",
    fechaBase: null,
    origenBase: null,
    procedimiento: "",
    ajustes: [],
    fechaFinal: null,
    fechaMinima: true,
    porConfirmar: motivo,
  });

  if (e.erp.festivos === null && e.erp.motivos.length > 0)
    avisos.push("No se pudieron revisar los días festivos del ERP.");

  /* 2 · Super Fast: el primer día con cupo en el calendario del rayito. */
  if (modalidad === "super-fast") {
    const cal = e.erp.calendario;
    if (!cal)
      return porConfirmar(
        "El ERP no contestó el calendario Super Fast. Revisa el rayito del NT y captura aquí su fecha.",
      );
    const porDia = new Map<string, { B: number; I: number }>();
    for (const d of cal.dias) {
      const k = sinGuiones(d.fecha);
      const r = porDia.get(k) ?? { B: 0, I: 0 };
      /* El corte de las 16:00 sobre HOY, aunque el SQL ya lo aplique. */
      r[d.tipo] += k === hoy && pasoCorte ? 0 : d.resta;
      porDia.set(k, r);
    }
    const dias = [...porDia.keys()].filter((d) => d >= hoy).sort();
    const saltados: string[] = [];
    let elegido: string | null = null;
    for (const d of dias) {
      const r = porDia.get(d)!;
      if (r.B < piezasB || r.I < piezasI) continue;
      if (festivosSet.has(d)) {
        saltados.push(d);
        continue;
      }
      elegido = d;
      break;
    }
    if (!elegido)
      return porConfirmar(
        `El calendario Super Fast no tiene cupo para ${piezasB} bordado(s) y ${piezasI} impresión(es) en los días cargados en el ERP. Ofrece la entrega normal o consulta a producción.`,
      );
    const ajustesPrevios = saltados.length
      ? [
          {
            ...ajusteFestivo(saltados.length, saltados.map(nombreFestivo)),
            texto: `Se saltó ${saltados.length} día(s) festivo(s) con cupo (${saltados.map(nombreFestivo).join(", ")})`,
          },
        ]
      : [];
    const primero = dias.find((d) => {
      const r = porDia.get(d)!;
      return r.B >= piezasB && r.I >= piezasI;
    })!;
    return {
      ...base,
      estado: "en-vivo",
      origenBase: "super-fast-erp",
      procedimiento: `Primer día del rayito (Spu_SuperFastInfo) con cupo para ${piezasB} bordado(s) y ${piezasI} impresión(es)${pasoCorte ? "; pasadas las 16:00 hoy ya no cuenta" : ""}.`,
      porConfirmar: null,
      ...conAjustes(primero, elegido, ajustesPrevios),
    };
  }

  /* 3 · Normal: hoy + días del plazo, hábiles (NT), y festivos (mejora). */
  if (!e.plazo)
    return porConfirmar(
      "La sucursal no tiene plazo de entrega válido en el ERP (pvCatRelSucFecEnt).",
    );
  const delNt = habilesDesdeHoy(hoy, e.plazo.dias, new Set());
  const conFestivos = habilesDesdeHoy(hoy, e.plazo.dias, festivosSet);
  const ajustesPrevios: AjusteDeEntrega[] = [];
  if (conFestivos !== delNt) {
    const entre = [...festivosSet].filter((f) => f >= hoy && f <= conFestivos).sort();
    const n = entre.filter((f) => !finDeSemana(aUtc(f))).length || 1;
    ajustesPrevios.push(ajusteFestivo(n, entre.map(nombreFestivo)));
  }
  const vivo = e.erp.festivos !== null || Object.values(e.erp.existencias).some((x) => x !== null);
  if (!vivo)
    return {
      ...porConfirmar(
        "El ERP no responde: no se revisaron festivos ni existencias. La fecha del plazo vale como estimado; confírmala en el NT.",
      ),
    };
  return {
    ...base,
    estado: "en-vivo",
    origenBase: "plazo-erp",
    procedimiento: `Hoy + ${e.plazo.dias} días hábiles del plazo ${e.plazo.clave} · ${e.plazo.descripcion} (EditorPedido.cs:1387-1402).`,
    porConfirmar: null,
    ...conAjustes(delNt, conFestivos, ajustesPrevios),
  };
}
