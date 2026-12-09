import { redondear, sumar } from "@/lib/centavos";
import { recodificacionesDelPedido, textoDelCargo } from "@/lib/erp/recodificacion";
import type { DigitalizacionSuelta } from "@/lib/digitalizacion-suelta";
import {
  cuentaComoBordado,
  cargoFastDelPedido,
  cargosDe,
  precioDeUnBordado,
  subtotalPrendasDe,
  type Eleccion,
  type Partida,
  type Totales,
} from "@/lib/calculo";
import { renglonesPorGrupo } from "@/lib/personalizacion/grupos-de-piezas";
import { cmDeTamano } from "@/lib/bordado";
import { logoDelCargo, type Digitalizacion } from "@/lib/digitalizacion";
import { nombreDeLogo } from "@/lib/logos-norte-url";
import { nombreDePosicion, posicionDeClave } from "@/lib/mapa-de-posiciones";
import {
  clasificacionDePrenda,
  lineaDeClasificacion,
  telaParaCliente,
} from "@/lib/clasificacion-de-prenda";

/* LA PRESENTACIÓN DE COBRO · la nota que el cliente lee (cierre y PDF).
 *
 * Pedido del dueño (5-oct): «una manera formal, bonita y resumida de
 * presentarle al cliente lo que le estamos cobrando». Esto NO decide un solo
 * precio: toma lo que ya decidió el motor compartido —el mismo que corre el
 * servidor (`calcularTotales`, `precioDeUnBordado`, `cargosDe`,
 * `cargosDeDigitalizacion`)— y lo pone en renglones de nota:
 *
 *   Camisa oxford manga larga blanca     CH ×2 · M ×3    5 pzas   $350.00   $1,750.00
 *     Bordado · Pecho izquierdo · Logotipo chico (hasta 9 cm)
 *                                        $45.00 c/u × 5 piezas            $225.00
 *   Digitalización (cargo único por diseño)
 *     Logotipo «ACME» · bordado · chico — se paga una sola vez …   $137.93 + IVA
 *   Subtotal · IVA 16 % · Total
 *
 * LA SUMA SE COMPRUEBA, NO SE PROMETE. Los renglones que se enseñan tienen que
 * sumar el subtotal del servidor (`totales.subtotal`). Si algo del servidor no
 * tiene renglón propio (las cintas), entra como «Otros cargos» por la
 * diferencia exacta: la nota nunca dice una cifra que no cuadre con la que se
 * firma. `evals/datos/reglas-presentacion-de-cobro.ts` lo verifica.
 *
 * LENGUAJE DEL CLIENTE. Ninguna clave interna (LG001A, la clave de posición, la
 * clave del logotipo) va en `texto`: viaja aparte en `claveInterna`, que la
 * pantalla enseña en letra chica para la colaboradora. */

export type LineaDeBordado = {
  id: string;
  /** «Bordado · Pecho izquierdo · Logotipo «ACME» chico (hasta 9 cm)». */
  texto: string;
  /** Para la colaboradora: clave de la posición y del logotipo. */
  claveInterna: string;
  unitario: number;
  piezas: number;
  importe: number;
  /** El artículo no tiene precio en esa lista: se dice, no se regala callado. */
  sinPrecio: boolean;
  /** De qué posición y elección sale (la hoja del pedido enseña su miniatura,
   *  hilos y medidas, 2026-10-19). No entra en ninguna cuenta. */
  origen?: { clave: string; eleccion: Eleccion };
};

export type RenglonDePrenda = {
  id: string;
  /** «Camisa oxford manga larga blanca». */
  titulo: string;
  /** «CH ×2 · M ×3» (con precio por talla cuando no es el mismo). */
  tallas: string;
  /** «Tela: ambass 70/30 pol/alg. blanco · Dama · Modelo: Línea de oro», o
   *  «Tela por confirmar · …». Del ERP: `clasificacion-de-prenda.ts`. */
  clasificacion: string;
  piezas: number;
  /** Precio unitario si todas las tallas cuestan lo mismo; `null` si varía. */
  unitario: number | null;
  subtotal: number;
  /** Prendas + bordados + cargos de la partida: lo que dice su encabezado. */
  importe: number;
  claveInterna: string;
  bordados: LineaDeBordado[];
  /** Recorte de manga (gratis) y pedido Fast: lo que `cargosDe` anota a la partida. */
  cargos: { texto: string; importe: number; demo: boolean }[];
};

export type EstadoDeDigitalizacion = "cobro" | "por-confirmar" | "por-cotizar" | "ya-digitalizado";

export type LineaDeDigitalizacion = {
  id: string;
  estado: EstadoDeDigitalizacion;
  /** «Logotipo «ACME» · bordado · chico». */
  texto: string;
  /** «se paga una sola vez, se reutiliza en pedidos futuros». */
  nota: string;
  /** Por qué se genera, tal como lo dice el motor. */
  motivo: string;
  claveInterna: string;
  /** SIN IVA, como entra al subtotal. `null` = no suma. */
  importe: number | null;
  /** El mismo importe con el IVA de la sucursal, para quien lo pregunte. */
  importeConIva: number | null;
};

export type PresentacionDeCobro = {
  prendas: RenglonDePrenda[];
  digitalizaciones: LineaDeDigitalizacion[];
  /** Lo que el servidor suma y no tiene renglón propio (cintas). */
  otros: { texto: string; importe: number }[];
  subtotal: number;
  tasaIva: number;
  etiquetaIva: string;
  iva: number;
  total: number;
  anticipo: { monto: number; saldo: number } | null;
};

export const TITULO_DIGITALIZACION = "Digitalización (cargo único por diseño)";
export const NOTA_SE_COBRA = "se paga una sola vez, se reutiliza en pedidos futuros";
export const NOTA_YA_DIGITALIZADO = "ya digitalizado, sin costo";
export const NOTA_POR_CONFIRMAR = "Diseño confirma el monto antes de producir; no suma al total";

/** Una clave interna del ERP (LG001A, PLCSTPCJ6316C, ARTE-CLIENTE, 000123…). */
export const CLAVE_CRUDA = /\b(?:[A-Z]{2,}\d{3,}[A-Z0-9]*|ARTE-CLIENTE|\d{4,})\b/;

const piezasTxt = (n: number) => `${n} ${n === 1 ? "pieza" : "piezas"}`;

/** «CAMISA OXFORD M/L» → «Camisa oxford m/l». */
function frase(t: string): string {
  const s = t.trim().toLowerCase();
  return s ? s[0]!.toUpperCase() + s.slice(1) : "";
}

/** El nombre del logotipo en boca del cliente: nunca una clave cruda. */
function nombreParaCliente(e: Pick<Eleccion, "logo" | "logoNombre" | "arteDelCliente">): string {
  const n = nombreDeLogo(e.logo, e.logoNombre, "Arte del cliente");
  if (e.arteDelCliente || n === "Arte del cliente") return "Logotipo nuevo (su arte)";
  return CLAVE_CRUDA.test(n) ? "Su logotipo" : `Logotipo «${n}»`;
}

/** La posición en palabras: si la clave es una posición exacta del ERP
 *  (`especificas` de su fila), su descripción del ERP; si no, el nombre de la
 *  fila del mapa; si el mapa no la conoce, «Posición por confirmar». */
export function posicionParaCliente(clave: string, modelo: string): string {
  const pos = posicionDeClave(clave, modelo);
  const exacta = pos?.especificas.find((x) => x.clave === clave)?.descripcion.trim();
  if (exacta && !CLAVE_CRUDA.test(exacta)) return exacta;
  const leida = nombreDePosicion(clave, modelo);
  /* Una clave que el mapa no conoce no se enseña cruda: se dice que falta. */
  return leida === clave ? "Posición por confirmar" : leida;
}

function textoDeBordado(e: Eleccion, clave: string, modelo: string, sobre: string): string {
  const donde = posicionParaCliente(clave, modelo);
  if (e.modo === "texto") {
    return `Texto bordado · ${donde} · «${e.texto.texto.trim()}» (${e.texto.altoLetraCm} cm de letra) · sobre ${sobre}`;
  }
  const cm = cmDeTamano(posicionDeClave(clave, modelo), e.tamano);
  const tam = `${e.tamano}${cm != null ? ` (hasta ${cm} cm)` : ""}`;
  return `${e.tipo} · ${donde} · ${nombreParaCliente(e)} ${tam} · sobre ${sobre}`;
}

function prendaDe(p: Partida, incluirLogo: boolean): RenglonDePrenda {
  const vivos = p.renglones.filter((r) => r.cantidad > 0);
  const precios = new Set(vivos.map((r) => r.precio));
  const unitario = precios.size === 1 ? [...precios][0]! : null;
  const tallas = vivos
    .map((r) => `${r.talla} ×${r.cantidad}${unitario == null ? ` a $${r.precio.toFixed(2)}` : ""}`)
    .join(" · ");
  const piezas = vivos.reduce((a, r) => a + r.cantidad, 0);
  const clasif = clasificacionDePrenda({ sku: p.modelo, color: p.color, genero: p.genero });
  const sobre = telaParaCliente(clasif);

  /* Un bordado se agrupa por lo que el cliente ve: misma posición, mismo
   * logotipo o texto, misma técnica y tamaño, mismo precio. Cinco tallas con
   * el mismo logo en el pecho son UNA línea con sus piezas sumadas. */
  const lista = p.listaBordado ?? p.lista;
  const grupos = new Map<string, LineaDeBordado>();
  /* GRUPOS DE PIEZAS (2026-12-09): cada grupo de la talla con SUS piezas y SU
   * bordado, no sólo el grupo activo (las tallas de arriba siguen por talla). */
  for (const r of renglonesPorGrupo(p.renglones).filter((x) => x.cantidad > 0))
    for (const [clave, e] of Object.entries(r.elecciones)) {
      /* Lo estacionado («sin posición») no se cobra ni se dibuja: la misma regla
       * que los totales y el NT (`cuentaComoBordado`, v46 1-dic: la hoja lo cobraba). */
      if (!cuentaComoBordado(e)) continue;
      const unit = precioDeUnBordado(e, clave, lista);
      const id = [
        clave,
        e.modo,
        e.logo,
        e.logoNombre.slice(0, 64),
        e.texto.texto,
        e.tipo,
        e.tamano,
        unit,
      ].join("|");
      const g = grupos.get(id);
      if (g) {
        g.piezas += r.cantidad;
        continue;
      }
      grupos.set(id, {
        id: `${p.id}:${grupos.size}`,
        texto: textoDeBordado(e, clave, p.modelo, sobre),
        claveInterna: [
          `posición ${clave}`,
          e.modo === "imagen" && e.logo && !e.arteDelCliente ? `logotipo ${e.logo}` : "",
          `lista ${lista}`,
        ]
          .filter(Boolean)
          .join(" · "),
        unitario: incluirLogo ? unit : 0,
        piezas: r.cantidad,
        importe: 0,
        sinPrecio: unit === 0,
        origen: { clave, eleccion: e },
      });
    }
  const bordados = [...grupos.values()].map((g) => ({
    ...g,
    importe: redondear(g.unitario * g.piezas),
  }));

  const subtotal = redondear(subtotalPrendasDe(p));
  const cargos = cargosDe(p).map((c) => ({ texto: c.concepto, importe: c.monto, demo: c.demo }));
  return {
    id: p.id,
    titulo: [frase(p.descripcion), p.color.trim().toLowerCase()].filter(Boolean).join(" "),
    tallas,
    clasificacion: lineaDeClasificacion(clasif),
    piezas,
    unitario,
    subtotal,
    importe: sumar(subtotal, ...bordados.map((b) => b.importe), ...cargos.map((c) => c.importe)),
    claveInterna: [p.modelo, p.lista].filter(Boolean).join(" · lista "),
    bordados,
    cargos,
  };
}

function digitalizacionesDeLaNota(
  cargos: readonly Digitalizacion[],
  partidas: readonly Partida[],
  tasaIva: number,
): LineaDeDigitalizacion[] {
  const out: LineaDeDigitalizacion[] = cargos.map((c) => {
    const { clave } = logoDelCargo(c);
    const cobra = c.estado === "cobro" && c.monto != null;
    return {
      id: c.id,
      estado: c.estado,
      texto: `${nombreParaCliente(c)} · ${c.tecnica.toLowerCase()} · ${c.tamano}`,
      nota: cobra ? NOTA_SE_COBRA : NOTA_POR_CONFIRMAR,
      motivo: c.motivo,
      claveInterna: [
        clave ? `logotipo ${clave}` : "arte sin clave",
        c.sku ? `artículo ${c.sku}` : "",
      ]
        .filter(Boolean)
        .join(" · "),
      importe: cobra ? c.monto : null,
      importeConIva: cobra ? redondear(c.monto! * (1 + tasaIva)) : null,
    };
  });
  /* LO QUE YA ESTÁ DIGITALIZADO TAMBIÉN SE DICE. Un logotipo del catálogo
   * usado en su técnica y tamaño no genera cargo; el cliente que pagó la
   * digitalización la vez pasada merece leer que esta vez no se le cobra. */
  const vistos = new Set<string>();
  for (const p of partidas)
    for (const r of renglonesPorGrupo(p.renglones)) {
      if (r.cantidad <= 0) continue;
      for (const e of Object.values(r.elecciones)) {
        if (e.modo !== "imagen" || !e.logo || e.arteDelCliente) continue;
        const k = `${e.logo}|${e.tipo}|${e.tamano}`;
        if (vistos.has(k)) continue;
        vistos.add(k);
        const yaCobra = cargos.some(
          (c) => c.logo === e.logo && c.tecnica === e.tipo && c.tamano === e.tamano,
        );
        if (yaCobra) continue;
        out.push({
          id: `ya:${k}`,
          estado: "ya-digitalizado",
          texto: `${nombreParaCliente(e)} · ${e.tipo.toLowerCase()} · ${e.tamano}`,
          nota: NOTA_YA_DIGITALIZADO,
          motivo: "Ese logotipo ya está digitalizado en esa técnica y tamaño.",
          claveInterna: `logo ${e.logo}`,
          importe: 0,
          importeConIva: 0,
        });
      }
    }
  return out;
}

export function presentacionDeCobro(args: {
  partidas: readonly Partida[];
  /** `incluirLogo` decide si los bordados se cobran (igual que en el motor). */
  opciones: { incluirLogo: boolean };
  /** Los totales del SERVIDOR: la nota cuadra contra ellos. */
  totales: Totales;
  digitalizaciones: readonly Digitalizacion[];
  /** Lo que el cliente deja hoy. 0 o ausente = sin anticipo. */
  anticipo?: number;
  /** Digitalizaciones sueltas: cuentan para el recargo del pedido Fast. */
  sueltas?: readonly DigitalizacionSuelta[];
}): PresentacionDeCobro {
  const t = args.totales;
  const prendas = args.partidas
    .filter((p) => p.renglones.some((r) => r.cantidad > 0))
    .map((p) => prendaDe(p, args.opciones.incluirLogo));
  /* Con el bordado apagado ningún logotipo se borda: ni su digitalización
   * «sin costo» ni su recodificación se nombran (el total tampoco las cobra,
   * `partidasConBordado`). */
  const conLogos = args.opciones.incluirLogo ? args.partidas : [];
  const digitalizaciones = digitalizacionesDeLaNota(args.digitalizaciones, conLogos, t.tasaIva);

  const mostrado = sumarLineas(prendas, digitalizaciones);
  /* SUPER FAST (2026-11-24): renglón con nombre, no escondido en «otros». */
  const fast = cargoFastDelPedido(args.partidas, args.opciones.incluirLogo, args.sueltas);
  const lineaFast =
    fast.monto > 0
      ? [
          {
            texto: `Super Fast (${fast.logotipos} logotipo${fast.logotipos === 1 ? "" : "s"} · ${fast.digitalizaciones} digitalizaci${fast.digitalizaciones === 1 ? "ón" : "ones"}) · + IVA`,
            importe: fast.monto,
          },
        ]
      : [];
  const diferencia = redondear(t.subtotal - mostrado - fast.monto);
  /* Las recodificaciones (de otra sucursal o por cambio) no tienen renglón en
   * la nota: su monto quedaba como «Otros cargos (cintas y servicios)» y la
   * hoja lo enseñaba como «Total de cintas» (entrenamiento de pedidos,
   * 2026-10-27). Con recodificaciones, la diferencia lleva su nombre. */
  const recods = recodificacionesDelPedido(conLogos);
  const otros =
    Math.abs(diferencia) > 0.004
      ? [
          {
            texto: recods.length
              ? recods.map(textoDelCargo).join(" · ")
              : "Otros cargos (cintas y servicios)",
            importe: diferencia,
          },
        ]
      : [];
  otros.unshift(...lineaFast);

  const ant = args.anticipo && args.anticipo > 0 ? redondear(args.anticipo) : 0;
  return {
    prendas,
    digitalizaciones,
    otros,
    subtotal: t.subtotal,
    tasaIva: t.tasaIva,
    etiquetaIva: `IVA ${(t.tasaIva * 100).toFixed(0)} %`,
    iva: t.iva,
    total: t.total,
    anticipo: ant > 0 ? { monto: ant, saldo: redondear(t.total - ant) } : null,
  };
}

/** La suma de lo que la nota enseña, renglón por renglón (sin «otros»). */
export function sumarLineas(
  prendas: readonly RenglonDePrenda[],
  digitalizaciones: readonly LineaDeDigitalizacion[],
): number {
  return sumar(
    ...prendas.flatMap((p) => [
      p.subtotal,
      ...p.bordados.map((b) => b.importe),
      ...p.cargos.map((c) => c.importe),
    ]),
    ...digitalizaciones.map((d) => d.importe ?? 0),
  );
}

/** «$45.00 c/u × 5 piezas». */
export const detalleDeBordado = (b: LineaDeBordado, pesos: (n: number) => string): string =>
  b.sinPrecio
    ? `sin precio en esta lista · ${piezasTxt(b.piezas)}`
    : `${pesos(b.unitario)} c/u × ${piezasTxt(b.piezas)}`;

/** «$137.93 + IVA» · «Sin costo» · «Por confirmar»: el importe de una línea
 *  de digitalización tal como se escribe (pantalla y PDF). */
export function importeDeDigitalizacion(
  d: LineaDeDigitalizacion,
  pesos: (n: number) => string,
): string {
  if (d.importe != null && d.importe > 0) return `${pesos(d.importe)} + IVA`;
  if (d.estado === "ya-digitalizado") return "Sin costo";
  return d.estado === "por-cotizar" ? "Por cotizar" : "Por confirmar";
}

/** «CH ×2 · M ×3 · 5 piezas · $350.00 c/u». */
export const detalleDePrenda = (p: RenglonDePrenda, pesos: (n: number) => string): string =>
  `${p.tallas} · ${piezasTxt(p.piezas)}${p.unitario != null ? ` · ${pesos(p.unitario)} c/u` : ""}`;

/** Todo el texto que lee el cliente, para comprobar que no lleva claves. */
export function textosDelCliente(n: PresentacionDeCobro): string[] {
  return [
    ...n.prendas.flatMap((p) => [
      p.titulo,
      p.tallas,
      p.clasificacion,
      ...p.bordados.map((b) => b.texto),
      ...p.cargos.map((c) => c.texto),
    ]),
    ...n.digitalizaciones.flatMap((d) => [d.texto, d.nota]),
    ...n.otros.map((o) => o.texto),
    n.etiquetaIva,
  ];
}
