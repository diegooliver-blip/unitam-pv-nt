import { repartoDeTextos, type AsignacionDeTexto, type ClaveDeTexto } from "@/lib/texto-reparto";
/* LA HOJA DEL PEDIDO (Diego, 2026-10-19).
 *
 * «A partir del próximo año ésta será la hoja de pedido que se va a utilizar»:
 * el resumen del pedido de la plataforma (5.1) toma el formato de la hoja
 * digital de Antonio (`Hoja_Pedido_Digital_UNITAM_S62698`, vista «Resumen
 * visual multicolor · 127 prendas»):
 *
 *   · un bloque por PRODUCTO con su clave, su nombre y cuatro cifras
 *     (total de prendas, prendas $, personalizaciones $, total del producto);
 *   · dentro, una VARIANTE por partida (color): tabla Talla / Precio unitario /
 *     Cantidad / Subtotal y tabla de Personalización (logotipo con miniatura,
 *     clave, hilos y medidas; texto; cargos de la prenda);
 *   · al final, «RESUMEN DEL PEDIDO»: prendas, personalizaciones (logos,
 *     textos, cintas), cargos, digitalizaciones, otros, subtotal, IVA y total.
 *
 * Puro y sin dinero propio: todas las cifras salen de `presentacionDeCobro`
 * (que cuadra contra los totales del servidor) y de los renglones del pedido.
 * Agrupar es sólo presentación. Eval: evals/datos/reglas-hoja-del-pedido.ts. */

import { redondear, sumar } from "@/lib/centavos";
import {
  RECARGO_FAST_DIGITALIZACION,
  RECARGO_FAST_LOGOTIPO,
  type Eleccion,
  type Partida,
} from "@/lib/calculo";
import { claveLogotipo, type TextoBordado } from "@/lib/bordado";
import { escalonCobrado } from "@/lib/escalon-cobrado";
import { nombreDeLogo, urlArteLogo } from "@/lib/logos-norte-url";
import {
  posicionParaCliente,
  type LineaDeBordado,
  type PresentacionDeCobro,
} from "@/lib/presentacion-de-cobro";

export type FilaDeTalla = {
  sku: string;
  talla: string;
  unitario: number;
  cantidad: number;
  subtotal: number;
};

export type LogoDeLaHoja = {
  /** Clave del catálogo; null si es arte del cliente sin clave todavía. */
  clave: string | null;
  nombre: string;
  /** «Logotipo nuevo» (arte del cliente), «Recodificación» o «Del catálogo». */
  estado: string;
  /** La imagen: el data URL del arte del cliente o la del catálogo. */
  arteSrc: string | null;
  hilos: string[];
  /** El mapa de hilos de este bordado: con él la miniatura se pinta con los
   *  hilos cambiados en «Editar esta prenda» (`arte-con-hilos.ts`). */
  mapa?: import("@/lib/hilos-mapa").MapaDeHilos | null;
  anchoCm: number | null;
  altoCm: number | null;
  /** La CLAVE DE TAMAÑO que se cobra (2026-12-21): la misma del menú del
   *  estudio y del PDF, `claveLogotipo(tipo, escalonCobrado(e))`. `null` si el
   *  catálogo de servicios no trae esa técnica y tamaño (no se inventa). */
  claveDeTamano?: string | null;
};

export type FilaDePersonalizacion = {
  id: string;
  tipo: "logo" | "texto" | "cargo";
  /** «Bordado · Pecho izquierdo», «Texto «Juan» · Frente izquierdo». */
  titulo: string;
  posicion: string | null;
  unitario: number;
  piezas: number;
  importe: number;
  sinPrecio: boolean;
  logo: LogoDeLaHoja | null;
  /** 2026-11-14 · El texto bordado, para su miniatura (`MiniDeTexto`). */
  texto?: TextoBordado | null;
  /** 2026-11-23 · R2/R9: «Texto · LG007A · texto 1 y 2»; `null` sin clave. */
  claveDeTexto?: string | null;
  /** Etiqueta para Diseño: clave de posición, logo y lista. */
  claveInterna: string;
};

export type VarianteDeLaHoja = {
  partida: Partida;
  color: string;
  piezas: number;
  tallas: FilaDeTalla[];
  subtotalPrendas: number;
  personalizaciones: FilaDePersonalizacion[];
  piezasPersonalizadas: number;
  subtotalPersonalizaciones: number;
  importe: number;
};

export type ProductoDeLaHoja = {
  id: string;
  clave: string;
  nombre: string;
  variantes: VarianteDeLaHoja[];
  piezas: number;
  prendas: number;
  personalizaciones: number;
  total: number;
};

export type ResumenDeLaHoja = {
  prendas: { piezas: number; importe: number };
  personalizaciones: number;
  logos: { piezas: number; importe: number };
  textos: { piezas: number; importe: number };
  /** Las cintas no se capturan todavía en la plataforma (`costoCintas`). */
  cintas: { piezas: number | null; importe: number };
  cargosDePrenda: { importe: number };
  /** SUPER FAST (2026-11-24, vuelta 2): su propio renglón dentro de las
   *  personalizaciones, junto a «Total de logos». Antes iba en «otros», debajo
   *  de las digitalizaciones y con «+ IVA» en la columna con IVA: el total
   *  subía $40 y el desglose no decía dónde. `null` sin Fast. */
  fast: { logotipos: number; digitalizaciones: number; importe: number } | null;
  digitalizaciones: { cantidad: number; importe: number; porConfirmar: number };
  otros: { texto: string; importe: number }[];
  subtotal: number;
  etiquetaIva: string;
  iva: number;
  total: number;
  anticipo: { monto: number; saldo: number } | null;
};

/** «CAMISA OXFORD» → «Camisa oxford»; una clave (una sola palabra con
 *  números, «BAISTCBA3021U») se deja como es. */
const frase = (t: string) => {
  const s = t.trim();
  if (/^[A-Z0-9-]+$/.test(s) && /\d/.test(s)) return s;
  const m = s.toLowerCase();
  return m ? m[0]!.toUpperCase() + m.slice(1) : "";
};

export function logoDe(e: Eleccion): LogoDeLaHoja {
  const arteSrc = e.arteDelCliente
    ? e.logoNombre.startsWith("data:")
      ? e.logoNombre
      : null
    : e.logo
      ? urlArteLogo(e.logo)
      : null;
  const hilos = (e.mapaHilos?.areas ?? [])
    .filter((a) => a.hiloClave)
    .map((a) => [a.hiloNombre?.trim(), a.hiloClave].filter(Boolean).join(" "));
  return {
    clave: e.arteDelCliente ? null : e.logo || null,
    nombre: nombreDeLogo(e.logo, e.logoNombre, "Arte del cliente"),
    estado: e.arteDelCliente
      ? "Logotipo nuevo · por digitalizar"
      : e.recodificar
        ? `Recodificación · de ${e.recodificar.deSucursal}`
        : "Logotipo del catálogo",
    arteSrc,
    hilos: [...new Set(hilos)],
    mapa: e.mapaHilos ?? null,
    anchoCm: e.arte?.anchoCm ?? null,
    altoCm: e.arte?.altoCm ?? null,
    claveDeTamano: claveLogotipo(e.tipo, escalonCobrado(e)) || null,
  };
}

/** «texto 1 y 2», «texto 3», «texto 1, 2 y 3». */
const nombreDeRuta = (renglones: readonly number[]) =>
  renglones.length <= 1
    ? `texto ${renglones[0] ?? ""}`
    : `texto ${renglones.slice(0, -1).join(", ")} y ${renglones[renglones.length - 1]}`;

function filaDeBordado(
  b: LineaDeBordado,
  modelo: string,
  reparto?: readonly AsignacionDeTexto[],
): FilaDePersonalizacion {
  const e = b.origen?.eleccion;
  const posicion = b.origen ? posicionParaCliente(b.origen.clave, modelo) : null;
  const esTexto = e?.modo === "texto";
  return {
    id: b.id,
    tipo: esTexto ? "texto" : "logo",
    titulo: e
      ? esTexto
        ? `Texto «${e.texto.texto.trim()}»`
        : `${e.tipo} · ${frase(e.tamano)}`
      : b.texto,
    posicion,
    unitario: b.unitario,
    piezas: b.piezas,
    importe: b.importe,
    sinPrecio: b.sinPrecio,
    logo: e && !esTexto ? logoDe(e) : null,
    texto: e && esTexto ? e.texto : null,
    claveDeTexto: (() => {
      const a = esTexto && b.origen ? reparto?.find((x) => x.posicion === b.origen!.clave) : null;
      return a ? `Texto · ${a.clave} · ${nombreDeRuta(a.renglones)}` : null;
    })(),
    claveInterna: b.claveInterna,
  };
}

/** La hoja: productos con sus variantes y el resumen final. */
export function hojaDelPedido(
  partidas: readonly Partida[],
  nota: PresentacionDeCobro,
): { productos: ProductoDeLaHoja[]; resumen: ResumenDeLaHoja } {
  const productos = new Map<string, ProductoDeLaHoja>();
  let logos = { piezas: 0, importe: 0 };
  let textos = { piezas: 0, importe: 0 };
  let cargosDePrenda = 0;
  let piezasTotales = 0;
  let prendasImporte = 0;

  for (const p of partidas) {
    const renglon = nota.prendas.find((x) => x.id === p.id);
    if (!renglon) continue;
    const tallas = p.renglones
      .filter((r) => r.cantidad > 0)
      .map((r) => ({
        sku: r.sku,
        talla: r.talla,
        unitario: r.precio,
        cantidad: r.cantidad,
        subtotal: redondear(r.precio * r.cantidad),
      }));
    const personalizaciones = [
      ...(() => {
        /* R4 · la ruta de cada texto se reparte por orden en la prenda. */
        const reparto = repartoDeTextos(
          renglon.bordados.flatMap((b) => {
            const e = b.origen?.eleccion;
            return e?.modo === "texto" && b.origen
              ? [
                  {
                    posicion: b.origen.clave,
                    clave: (e.texto.clave ?? null) as ClaveDeTexto | null,
                  },
                ]
              : [];
          }),
        ).asignaciones;
        return renglon.bordados.map((b) => filaDeBordado(b, p.modelo, reparto));
      })(),
      ...renglon.cargos.map((c, i) => ({
        id: `${p.id}:cargo:${i}`,
        tipo: "cargo" as const,
        titulo: c.texto,
        posicion: null,
        unitario: c.importe,
        piezas: 1,
        importe: c.importe,
        sinPrecio: false,
        logo: null,
        claveInterna: "",
      })),
    ];
    for (const f of personalizaciones) {
      if (f.tipo === "logo")
        logos = { piezas: logos.piezas + f.piezas, importe: sumar(logos.importe, f.importe) };
      else if (f.tipo === "texto")
        textos = { piezas: textos.piezas + f.piezas, importe: sumar(textos.importe, f.importe) };
      else cargosDePrenda = sumar(cargosDePrenda, f.importe);
    }
    const variante: VarianteDeLaHoja = {
      partida: p,
      color: frase(p.color) || "Sin color",
      piezas: renglon.piezas,
      tallas,
      subtotalPrendas: renglon.subtotal,
      personalizaciones,
      piezasPersonalizadas: personalizaciones
        .filter((f) => f.tipo !== "cargo")
        .reduce((n, f) => n + f.piezas, 0),
      subtotalPersonalizaciones: sumar(...personalizaciones.map((f) => f.importe)),
      importe: renglon.importe,
    };
    piezasTotales += renglon.piezas;
    prendasImporte = sumar(prendasImporte, renglon.subtotal);

    /* UN PRODUCTO = la misma prenda en otros colores (misma descripción). */
    const llave = p.descripcion.trim().toUpperCase() || p.modelo;
    const prod = productos.get(llave) ?? {
      id: p.id,
      clave: p.modelo,
      nombre: frase(p.descripcion) || p.modelo,
      variantes: [],
      piezas: 0,
      prendas: 0,
      personalizaciones: 0,
      total: 0,
    };
    prod.variantes.push(variante);
    prod.piezas += variante.piezas;
    prod.prendas = sumar(prod.prendas, variante.subtotalPrendas);
    prod.personalizaciones = sumar(prod.personalizaciones, variante.subtotalPersonalizaciones);
    prod.total = sumar(prod.total, variante.importe);
    productos.set(llave, prod);
  }

  const cobradas = nota.digitalizaciones.filter((d) => d.importe != null && d.importe > 0);
  const digitalizaciones = {
    cantidad: cobradas.length,
    importe: sumar(...cobradas.map((d) => d.importe ?? 0)),
    porConfirmar: nota.digitalizaciones.filter((d) => d.estado === "por-confirmar").length,
  };
  /* El Fast sale de «otros» (lo arma `presentarCobro` como «Super Fast (n
   * logotipos · m digitalizaciones) · + IVA») y queda en su renglón. */
  const lineaFast = nota.otros.find((o) => /^Super Fast\b/.test(o.texto)) ?? null;
  const otrosSinFast = nota.otros.filter((o) => o !== lineaFast);
  const cuenta = (re: RegExp) => Number(re.exec(lineaFast?.texto ?? "")?.[1] ?? 0);
  const fast = lineaFast
    ? {
        logotipos: cuenta(/(\d+) logotipo/),
        digitalizaciones: cuenta(/(\d+) digitalizaci/),
        importe: lineaFast.importe,
      }
    : null;
  const otrosCintas = otrosSinFast.filter((o) => /cinta/i.test(o.texto));
  return {
    productos: [...productos.values()],
    resumen: {
      prendas: { piezas: piezasTotales, importe: prendasImporte },
      personalizaciones: sumar(logos.importe, textos.importe, fast?.importe ?? 0),
      logos,
      textos,
      /* Sin captura de cintas, sólo puede haber monto en «otros» (cintas y
       * servicios): se enseña aparte y no se inventan piezas. */
      cintas: { piezas: null, importe: sumar(...otrosCintas.map((o) => o.importe)) },
      cargosDePrenda: { importe: cargosDePrenda },
      fast,
      digitalizaciones,
      otros: otrosSinFast,
      subtotal: nota.subtotal,
      etiquetaIva: nota.etiquetaIva,
      iva: nota.iva,
      total: nota.total,
      anticipo: nota.anticipo,
    },
  };
}

/** LOS IMPORTES DEL RESUMEN SEGÚN «CON IVA / SIN IVA» (2026-11-24).
 *
 *  Defecto previo (ya en producción desde el 06-nov): con «Con IVA» marcado,
 *  los renglones (prendas, logos, digitalización $137.93…) se veían SIN IVA
 *  junto a un total CON IVA y a un Fast «IVA incluido». Sin IVA el resumen se
 *  queda tal cual. Con IVA cada renglón hoja (prendas, logos, textos, cargos,
 *  digitalizaciones, otros) se lleva al total con el factor total/subtotal
 *  (la tasa del pedido) y el residuo de centavos va al renglón más grande, para que
 *  los renglones sumen EXACTO el total del servidor. Sólo presentación: el
 *  subtotal, el IVA y el total no cambian, y nada de esto viaja al ERP (allá
 *  van precios sin IVA, `reglas-fast-en-precio-erp.ts`). */
export function importesDelResumen(r: ResumenDeLaHoja, conIva: boolean): ResumenDeLaHoja {
  if (!conIva || r.subtotal <= 0) return r;
  const factor = r.total / r.subtotal;
  const hojas = [
    r.prendas.importe,
    r.logos.importe,
    r.textos.importe,
    r.cargosDePrenda.importe,
    r.digitalizaciones.importe,
    r.fast?.importe ?? 0,
    ...r.otros.map((o) => o.importe),
  ];
  const con = hojas.map((x) => redondear(x * factor));
  /* El Fast se ve como se anuncia: $40 por logotipo y $50 por digitalización
   * (34.48 y 43.10 sin IVA, cada uno llevado al IVA y redondeado), no el
   * producto redondeado de la suma (129.99 por 130.00). El centavo de
   * diferencia lo absorbe el renglón más grande, como cualquier residuo. */
  if (r.fast)
    con[5] = sumar(
      r.fast.logotipos * redondear(RECARGO_FAST_LOGOTIPO * factor),
      r.fast.digitalizaciones * redondear(RECARGO_FAST_DIGITALIZACION * factor),
    );
  const residuo = sumar(r.total, -sumar(...con));
  if (residuo !== 0) {
    let mayor = 0;
    con.forEach((x, i) => {
      if (Math.abs(x) > Math.abs(con[mayor]!)) mayor = i;
    });
    con[mayor] = sumar(con[mayor]!, residuo);
  }
  const [prendas, logos, textos, cargos, digi, fast, ...otros] = con as [
    number,
    number,
    number,
    number,
    number,
    number,
    ...number[],
  ];
  const otrosCon = r.otros.map((o, i) => ({ texto: o.texto, importe: otros[i]! }));
  return {
    ...r,
    prendas: { ...r.prendas, importe: prendas },
    personalizaciones: sumar(logos, textos, r.fast ? fast : 0),
    logos: { ...r.logos, importe: logos },
    textos: { ...r.textos, importe: textos },
    cintas: {
      ...r.cintas,
      importe: sumar(...otrosCon.filter((o) => /cinta/i.test(o.texto)).map((o) => o.importe)),
    },
    cargosDePrenda: { importe: cargos },
    fast: r.fast ? { ...r.fast, importe: fast } : null,
    digitalizaciones: { ...r.digitalizaciones, importe: digi },
    otros: otrosCon,
  };
}

/** ¿La suma de los renglones del resumen da el subtotal? (para la eval y para
 *  avisar en pantalla si algún día no cuadra). */
export function cuadraElResumen(r: ResumenDeLaHoja): boolean {
  const suma = sumar(
    r.prendas.importe,
    r.personalizaciones,
    r.cargosDePrenda.importe,
    r.digitalizaciones.importe,
    ...r.otros.map((o) => o.importe),
  );
  return Math.abs(suma - r.subtotal) < 0.01;
}
