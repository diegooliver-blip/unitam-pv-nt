/* LA ORDEN DE PRODUCCIÓN (interna) · punto 1 de docs/MEJORAS-2026-10-14.md.
 *
 * QUÉ ES. El papel que va al taller: qué prenda, de qué color, cuántas piezas
 * de cada talla, y de cada bordado dónde va (clave y nombre de la posición del
 * ERP), de qué tamaño, con qué técnica, con qué hilos, sobre qué tela de
 * muestra, qué imagen viajó al NT y la nota de quien atendió. Más la prenda con
 * sus logotipos, la misma composición que la pantalla.
 *
 * SIN PRECIOS (D2, Diego 2026-10-14). Este archivo no lee un solo monto: ni el
 * precio del renglón, ni el importe, ni la cotización del servidor. La prueba
 * `evals/datos/reglas-pdf-orden-de-produccion.ts` lee este código y el texto
 * armado y falla si aparece uno.
 *
 * UNA SOLA FUENTE. Lee la misma `EntradaDelPdf` que la cotización: no hay un
 * segundo documento del pedido. Lo que falta sale PENDIENTE, como allá.
 *
 * `armarOrdenDeProduccion` es puro (contenido); `generarOrdenDeProduccion`
 * lo dibuja con el mismo papel y los mismos bloques que la cotización. */
import {
  combinacionDe,
  llaveDelLogotipo,
  type CombinacionesDelPedido,
} from "@/lib/personalizacion/combinaciones-de-hilo";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { claveLogotipo, cmDeTamano, renglonEfectivo } from "@/lib/bordado";
import { medidaEnTexto as medidaCm } from "@/lib/medida-del-logotipo-cm";
import { escalonCobrado } from "@/lib/escalon-cobrado";
import type { Eleccion } from "@/lib/calculo";
import { cuentaComoBordado } from "@/lib/calculo";
import { partidasPorGrupos } from "@/lib/personalizacion/grupos-de-piezas";
import { agenteDeLaSesion } from "@/lib/erp/identidad";
import { fichaParaImprimir } from "@/lib/ficha-logotipo";
import { arteAlNtDe } from "@/lib/imagen-al-nt";
import { nombreDeLogo } from "@/lib/logos-norte-url";
import { posicionDeClave } from "@/lib/mapa-de-posiciones";
import { posicionParaCliente } from "@/lib/presentacion-de-cobro";
import { sha256Hex } from "@/lib/evidencia-preview";
import { bloquesDelRender } from "@/lib/pdf/bloques-render";
import type { EntradaDelPdf } from "@/lib/pdf/entrada";
import { aWinAnsi, Hoja, TENUE } from "@/lib/pdf/hoja";
import type { Bloque, Renglon, Seccion } from "@/lib/pdf/secciones";

export type SeccionDeLaOrden = Pick<Seccion, "titulo" | "bloques">;

const PENDIENTE = "PENDIENTE";

function pendiente(etiqueta: string, porque: string): Renglon {
  return { etiqueta, valor: PENDIENTE, marca: "PENDIENTE", porque };
}

function fechaLegible(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("es-MX", {
    timeZone: "America/Monterrey",
    dateStyle: "long",
    timeStyle: "short",
  });
}

/** Tamaño: el nombre y los cm. La medida del ajuste manda cuando existe (como
 *  `medidaEnTexto` en pantalla); si no, el cm del tamaño en esa posición. */
function tamanoDe(clave: string, modelo: string, e: Eleccion): Renglon {
  const a = e.arte;
  const claveErp = a?.claveTamano ? ` · clave ${a.claveTamano}` : "";
  if (a?.anchoCm != null && a.altoCm != null && (a.posicionAjuste || a.medidaFijada)) {
    /* LO QUE EL CLIENTE VIO ES LO QUE FIRMA (2026-12-21, comentario 9 de
     * sucursal): con medida real, el documento dice el MISMO tamaño y la
     * MISMA clave que el menú del estudio, la ficha y el alta al NT
     * (`escalonCobrado` + `claveLogotipo`), no la tarjeta que se tocó. Antes
     * un logo de 9 cm puesto sobre la tarjeta «mediano» salía «mediano» aquí
     * y «Chico · LG001A» en todo lo demás. */
    const cobrado = escalonCobrado(e);
    const claveCobrada = claveLogotipo(e.tipo, cobrado);
    const clave = claveCobrada ? ` · clave ${claveCobrada}` : claveErp;
    return {
      etiqueta: "Tamaño",
      valor: `${cobrado} · ${medidaCm({ ancho: a.anchoCm, largo: a.altoCm })} (ancho × largo)${clave}`,
    };
  }
  const cm = cmDeTamano(posicionDeClave(clave, modelo), e.tamano);
  return cm != null
    ? { etiqueta: "Tamaño", valor: `${e.tamano} · hasta ${cm} cm${claveErp}` }
    : {
        etiqueta: "Tamaño",
        valor: `${e.tamano} · cm PENDIENTE${claveErp}`,
        marca: "PENDIENTE",
        porque: "Esa posición no trae medida capturada en el ERP.",
      };
}

function hilosDe(e: Eleccion): Renglon {
  if (e.modo === "texto") {
    const lineas = e.texto.texto.split("\n").filter((l) => l.trim());
    const claves = lineas.map((_, i) => renglonEfectivo(e.texto, i).hiloClave);
    if (claves.length === 0 || claves.some((c) => !c)) {
      return pendiente("Hilos", "El texto no tiene hilo elegido en todos sus renglones.");
    }
    return { etiqueta: "Hilos", valor: claves.map((c, i) => `renglón ${i + 1}: ${c}`).join(" · ") };
  }
  if (!e.arteDelCliente) {
    return { etiqueta: "Hilos", valor: `Los del logotipo ${e.logo} en el catálogo del NT` };
  }
  return { etiqueta: "Hilos", valor: "Ver «Hilos por logotipo» al final de esta orden" };
}

/** COMBINACIÓN DE HILOS de estas piezas (comentario 8, 2026-12-21): su NOMBRE
 *  y sus hilos, junto a «Hilos». La base (sin id) no agrega renglón. */
function combinacionDeHilos(e: Eleccion, tabla: CombinacionesDelPedido | undefined): Renglon[] {
  if (e.modo !== "imagen" || !e.combinacionId) return [];
  const nombre =
    combinacionDe(tabla, llaveDelLogotipo(e), e.combinacionId)?.nombre ?? e.combinacionId;
  const claves = (e.mapaHilos?.areas ?? [])
    .map((a) => a.hiloClave)
    .filter((c): c is string => Boolean(c));
  return [
    {
      etiqueta: "Combinación de hilos",
      valor: claves.length > 0 ? `${nombre} · hilos ${claves.join(", ")}` : nombre,
    },
  ];
}

function telaDe(e: Eleccion): Renglon {
  if (e.modo === "texto") return { etiqueta: "Tela de muestra", valor: "No aplica: es texto" };
  if (!e.arteDelCliente) {
    return { etiqueta: "Tela de muestra", valor: "No aplica: el logotipo ya está en el NT" };
  }
  const t = e.arte?.telaMuestra;
  return t
    ? { etiqueta: "Tela de muestra", valor: `${t.cve_tipotela} · art. ${t.art}` }
    : pendiente("Tela de muestra", "No se eligió la tela de muestra del alta.");
}

/** El contenido de la orden. Puro. */
export function armarOrdenDeProduccion(e: EntradaDelPdf): SeccionDeLaOrden[] {
  e = { ...e, partidas: partidasPorGrupos(e.partidas) }; // cada grupo de piezas, su renglón
  const secciones: SeccionDeLaOrden[] = [];

  secciones.push({
    titulo: "Orden de producción (interna)",
    bloques: [
      {
        tipo: "renglones",
        renglones: [
          e.folio.trim() ? { etiqueta: "Folio", valor: e.folio } : pendiente("Folio", "Sin folio."),
          e.encabezado.sucursal
            ? { etiqueta: "Sucursal", valor: e.encabezado.sucursal }
            : pendiente("Sucursal", "El pedido no trae sucursal."),
          { etiqueta: "Agente", valor: agenteDeLaSesion() },
          { etiqueta: "Fecha", valor: fechaLegible(e.emitidoEn) },
        ],
      },
      { tipo: "nota", texto: "Documento interno para el taller. No lleva precios." },
    ],
  });

  if (e.partidas.length === 0) {
    secciones.push({
      titulo: "Prendas",
      bloques: [{ tipo: "nota", texto: "El pedido no trae partidas.", marca: "PENDIENTE" }],
    });
  }

  /* Las imágenes que viajan al NT, una vez por arte (no una por talla). */
  const imagenesAlNt = new Map<string, { dataUrl: string; pie: string }>();
  const sinImagenAlNt: string[] = [];

  e.partidas.forEach((p, i) => {
    const bloques: Bloque[] = [];
    const piezas = p.renglones.reduce((n, r) => n + r.cantidad, 0);
    bloques.push({
      tipo: "renglones",
      renglones: [
        { etiqueta: "Modelo", valor: `${p.modelo} · ${p.descripcion}` },
        p.color ? { etiqueta: "Color", valor: p.color } : pendiente("Color", "Sin color."),
        { etiqueta: "Piezas de la partida", valor: String(piezas) },
      ],
    });
    bloques.push({
      tipo: "tabla",
      columnas: ["Talla", "SKU", "Piezas", "Manga", "Recorte"],
      pesos: [1, 2.4, 0.8, 1, 0.9],
      filas: p.renglones.map((r) => [
        r.talla,
        r.sku,
        String(r.cantidad),
        r.manga,
        r.recorte ? "sí" : "no",
      ]),
    });

    /* Cada bordado distinto una vez, con las tallas que lo llevan. */
    const bordados = new Map<string, { clave: string; e: Eleccion; tallas: string[] }>();
    for (const r of p.renglones) {
      for (const [clave, el] of Object.entries(r.elecciones)) {
        if (!cuentaComoBordado(el)) continue;
        const llave = JSON.stringify([
          clave,
          el.modo,
          el.logo,
          el.logoNombre,
          el.tamano,
          el.tipo,
          el.texto.texto,
          el.nota ?? "",
          /* Comentario 8: otra combinación de hilos es otro bordado. Sin
           * combinación la llave es la de siempre. */
          ...(el.combinacionId ? [el.combinacionId] : []),
        ]);
        const b = bordados.get(llave);
        if (b) b.tallas.push(r.talla);
        else bordados.set(llave, { clave, e: el, tallas: [r.talla] });
      }
    }

    let k = 0;
    for (const { clave, e: el, tallas } of bordados.values()) {
      k += 1;
      const nombre = posicionParaCliente(clave, p.modelo);
      const que =
        el.modo === "texto"
          ? `Texto: «${el.texto.texto.trim()}» (${el.texto.altoLetraCm} cm de letra)`
          : nombreDeLogo(el.logo, el.logoNombre, "arte del cliente");
      const alNt = el.modo === "imagen" && el.arteDelCliente ? arteAlNtDe(el) : null;
      const renglones: Renglon[] = [
        { etiqueta: "Posición (clave ERP · nombre)", valor: `${clave} · ${nombre}` },
        { etiqueta: "Tallas", valor: tallas.join(", ") },
        { etiqueta: el.modo === "texto" ? "Texto" : "Logotipo", valor: que },
        tamanoDe(clave, p.modelo, el),
        el.tipo ? { etiqueta: "Técnica", valor: el.tipo } : pendiente("Técnica", "Sin técnica."),
        hilosDe(el),
        ...combinacionDeHilos(el, e.combinaciones),
        telaDe(el),
      ];
      if (alNt) {
        const cual = alNt.imagen === "bordar" ? "Así se va a bordar" : "Así lo dejamos";
        renglones.push(
          alNt.png
            ? {
                etiqueta: "Imagen al NT",
                valor: cual,
                ...(alNt.motivo ? { porque: alNt.motivo } : {}),
              }
            : pendiente("Imagen al NT", "El pedido no guarda la imagen que viaja al NT."),
        );
        if (alNt.png && !imagenesAlNt.has(alNt.png)) {
          imagenesAlNt.set(alNt.png, { dataUrl: alNt.png, pie: `${que} · ${cual}` });
        } else if (!alNt.png) sinImagenAlNt.push(`${p.modelo} · ${nombre}`);
      } else if (el.modo === "imagen") {
        renglones.push({ etiqueta: "Imagen al NT", valor: "No viaja: ya está en el NT" });
      }
      renglones.push({ etiqueta: "Nota", valor: el.nota?.trim() || "—" });
      bloques.push({ tipo: "renglones", titulo: `Bordado ${k} · ${nombre}`, renglones });
    }
    if (bordados.size === 0)
      bloques.push({ tipo: "nota", texto: "Esta partida no lleva bordado." });

    bloques.push(...bloquesDelRender(e, i));
    secciones.push({ titulo: `Partida ${i + 1} · ${p.modelo}`, bloques });
  });

  /* Los hilos de cada logotipo del cliente: el MISMO mapa que imprime la
   * cotización (`fichaParaImprimir`). */
  const hilos: Bloque[] = [];
  const cuantos = e.logotipos.length;
  e.logotipos.forEach((l, i) => {
    const de = cuantos > 1 ? ` · logotipo ${i + 1} de ${cuantos}` : "";
    const codigo = l.ficha?.codigo ? ` (${l.ficha.codigo})` : "";
    const impresa = l.ficha ? fichaParaImprimir(l.ficha) : null;
    if (impresa && impresa.hilos.length > 0) {
      hilos.push({ tipo: "renglones", titulo: `Hilos${de}${codigo}`, renglones: impresa.hilos });
    } else {
      hilos.push({
        tipo: "nota",
        texto: `Hilos${de}${codigo}: el mapa de hilos no está en el pedido.`,
        marca: "PENDIENTE",
      });
    }
  });
  if (imagenesAlNt.size > 0) {
    hilos.push({
      tipo: "fila-de-imagenes",
      titulo: "La imagen que viaja al NT",
      anchoMm: 40,
      imagenes: [...imagenesAlNt.values()],
    });
  }
  for (const s of sinImagenAlNt) {
    hilos.push({ tipo: "nota", texto: `${s}: sin imagen al NT.`, marca: "PENDIENTE" });
  }
  if (hilos.length > 0) secciones.push({ titulo: "Hilos por logotipo", bloques: hilos });

  return secciones;
}

/** Todo el texto que se imprime, para buscar en él (la prueba de «sin precios»). */
export function textoDeLaOrden(secciones: readonly SeccionDeLaOrden[]): string {
  const partes: string[] = [];
  for (const s of secciones) {
    partes.push(s.titulo);
    for (const b of s.bloques) {
      if (b.tipo === "renglones") {
        if (b.titulo) partes.push(b.titulo);
        for (const r of b.renglones) partes.push(r.etiqueta, r.valor, r.porque ?? "");
      } else if (b.tipo === "tabla") partes.push(...b.columnas, ...b.filas.flat());
      else if (b.tipo === "nota") partes.push(b.texto);
      else if (b.tipo === "fila-de-imagenes") partes.push(...b.imagenes.map((i) => i.pie));
    }
  }
  return partes.join("\n");
}

export type OrdenGenerada = { bytes: Uint8Array; paginas: number; sha256: string };

export async function generarOrdenDeProduccion(e: EntradaDelPdf): Promise<OrdenGenerada> {
  /* Diferido: `generar.ts` arrastra el resto del generador. */
  const { dibujarSeccion, pieDePagina } = await import("@/lib/pdf/generar");
  const secciones = armarOrdenDeProduccion(e);
  const doc = await PDFDocument.create();
  const fuentes = {
    normal: await doc.embedFont(StandardFonts.Helvetica),
    fuerte: await doc.embedFont(StandardFonts.HelveticaBold),
    mono: await doc.embedFont(StandardFonts.Courier),
  };
  doc.setTitle(aWinAnsi(`Orden de producción ${e.folio}`));
  doc.setAuthor("Uniformes de Tampico");
  doc.setCreator("UNITAM PV-NT");
  doc.setProducer("UNITAM PV-NT");
  const emitido = new Date(e.emitidoEn);
  const fecha = Number.isNaN(emitido.getTime()) ? new Date() : emitido;
  doc.setCreationDate(fecha);
  doc.setModificationDate(fecha);

  const hoja = new Hoja(doc, fuentes);
  hoja.texto("UNITAM · UNIFORMES DE TAMPICO", { font: fuentes.fuerte, tamano: 9, color: TENUE });
  hoja.avanzar(2);
  let n = 0;
  for (const s of secciones) {
    n += 1;
    await dibujarSeccion(hoja, doc, s, n);
  }
  pieDePagina(doc, e.folio, fuentes.normal, "orden de producción");
  const bytes = await doc.save({ useObjectStreams: false });
  return { bytes, paginas: doc.getPageCount(), sha256: (await sha256Hex(bytes)).hex };
}
