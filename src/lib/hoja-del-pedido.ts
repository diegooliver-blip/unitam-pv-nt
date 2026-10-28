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
import type { Eleccion, Partida } from "@/lib/calculo";
import type { TextoBordado } from "@/lib/bordado";
import { claseDelModelo, nombreDeCinta } from "@/lib/cintas";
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
};

export type FilaDePersonalizacion = {
  id: string;
  tipo: "logo" | "texto" | "cargo" | "cinta";
  /** «Bordado · Pecho izquierdo», «Texto «Juan» · Frente izquierdo». */
  titulo: string;
  posicion: string | null;
  unitario: number;
  piezas: number;
  importe: number;
  sinPrecio: boolean;
  logo: LogoDeLaHoja | null;
  /** 2026-10-28 · Para la miniatura del texto (`MiniDePersonalizacion`). */
  texto?: TextoBordado | null;
  /** 2026-10-28 · Para la miniatura de la cinta: clave y clase de la prenda. */
  cinta?: { sku: string; clase: string } | null;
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
  /** Cintas capturadas (2026-10-28) más lo que llegue en «otros» con «cinta». */
  cintas: { piezas: number | null; importe: number };
  cargosDePrenda: { importe: number };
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
  };
}

function filaDeBordado(b: LineaDeBordado, modelo: string): FilaDePersonalizacion {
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
  let cintas = { piezas: 0, importe: 0 };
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
      ...renglon.bordados.map((b) => filaDeBordado(b, p.modelo)),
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
      ...(renglon.cintas ?? []).map((c): FilaDePersonalizacion => ({
        id: `${p.id}:cinta:${c.sku}`,
        tipo: "cinta",
        titulo: `Cinta ${nombreDeCinta(c.sku).toLowerCase()}`,
        posicion: null,
        unitario: c.unitario ?? 0,
        piezas: c.piezas,
        importe: c.importe,
        sinPrecio: c.unitario == null,
        logo: null,
        cinta: { sku: c.sku, clase: claseDelModelo(p.modelo) },
        claveInterna: c.sku,
      })),
    ];
    for (const f of personalizaciones) {
      if (f.tipo === "logo")
        logos = { piezas: logos.piezas + f.piezas, importe: sumar(logos.importe, f.importe) };
      else if (f.tipo === "texto")
        textos = { piezas: textos.piezas + f.piezas, importe: sumar(textos.importe, f.importe) };
      else if (f.tipo === "cinta")
        cintas = { piezas: cintas.piezas + f.piezas, importe: sumar(cintas.importe, f.importe) };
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
  const otrosCintas = nota.otros.filter((o) => /cinta/i.test(o.texto));
  return {
    productos: [...productos.values()],
    resumen: {
      prendas: { piezas: piezasTotales, importe: prendasImporte },
      personalizaciones: sumar(logos.importe, textos.importe),
      logos,
      textos,
      /* Sin captura de cintas, sólo puede haber monto en «otros» (cintas y
       * servicios): se enseña aparte y no se inventan piezas. */
      cintas: {
        piezas: cintas.piezas || null,
        /* Con cintas capturadas su importe ya está en sus renglones; «otros»
         * sólo cuenta cuando NO hay captura (monto heredado). Sumar los dos
         * duplicaba: 129.30 en vez de 64.65 (OVISMLCA6810C ×3, CR1A1BE0). */
        importe: cintas.piezas ? cintas.importe : sumar(...otrosCintas.map((o) => o.importe)),
      },
      cargosDePrenda: { importe: cargosDePrenda },
      digitalizaciones,
      otros: nota.otros,
      subtotal: nota.subtotal,
      etiquetaIva: nota.etiquetaIva,
      iva: nota.iva,
      total: nota.total,
      anticipo: nota.anticipo,
    },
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
    /* Las cintas capturadas tienen renglón propio; las heredadas ya van en
     * `r.otros` y no se cuentan dos veces. */
    r.cintas.piezas ? r.cintas.importe : 0,
    ...r.otros.map((o) => o.importe),
  );
  return Math.abs(suma - r.subtotal) < 0.01;
}
