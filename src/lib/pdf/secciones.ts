/* La plantilla del documento que se lleva el cliente.
 *
 * QUÉ ES ESTO Y QUÉ NO ES. Este archivo produce el CONTENIDO del PDF —qué
 * secciones, qué renglones, qué marcas— y no dibuja una sola línea. Dibujar es
 * `hoja.ts` (el papel) y `generar.ts` (el archivo). La separación no es estética: la regla del dinero se verifica
 * leyendo ESTE archivo, y si aquí hubiera coordenadas, márgenes y saltos de
 * página, la verificación se ahogaría en falsos positivos.
 *
 * LA REGLA DEL DINERO. Aquí no hay un solo operador aritmético sobre un monto.
 * Cada cifra sale de `e.cotizacion`, que es lo que contestó el servidor, y se
 * escribe con `pesos()`. Ni un importe de renglón (cantidad × precio), ni una
 * suma de cargos, ni un total. Por eso las tablas de prendas imprimen la
 * cantidad y el precio unitario por separado y el importe de la partida lo
 * toman de la cotización: hacer la multiplicación aquí sería fabricar una
 * segunda verdad del mismo pedido.
 *
 * LO QUE FALTA SE IMPRIME. Cada renglón puede llevar `marca`: DEMO cuando el
 * dato no tiene fuente documentada de UNITAM, PENDIENTE cuando el dato no
 * existe todavía. `marcasDeLasSecciones()` las cuenta, y esa cuenta viaja en
 * `PedidoPDF.marcasDemo`. Un pedido con huecos que produzca cero marcas es un
 * generador que se está callando algo.
 */
import { rotuloSuperFast } from "@/lib/erp/marca-super-fast";
import { SECCIONES_DEL_PDF, type SeccionDelPdf } from "@/lib/pedido-pdf";
import {
  bordadosDeRenglon,
  cargosDe,
  cuentaComoBordado,
  partidasConBordado,
  type Partida,
} from "@/lib/calculo";
import { cargosDeDigitalizacion } from "@/lib/digitalizacion";
import {
  ETIQUETA_ESTADO,
  NOTA_SIN_MONTO,
  partidaDeDigitalizaciones,
} from "@/lib/pdf/partida-digitalizaciones";
import {
  detalleDeBordado,
  detalleDePrenda,
  importeDeDigitalizacion,
  posicionParaCliente,
  presentacionDeCobro,
  TITULO_DIGITALIZACION,
} from "@/lib/presentacion-de-cobro";
import { clasificacionDePrenda, telaPendiente } from "@/lib/clasificacion-de-prenda";
import { SIN_VECTORIZAR } from "@/lib/arte-vectorial";
import { SIN_CONSTANCIA, SIN_SIMULADOR } from "@/lib/evidencia-preview";
import { fichaParaImprimir } from "@/lib/ficha-logotipo";
import { brechasDeLaHoja, direccionFiscalImpresa } from "@/lib/impresion-pedido";
import { nombreDeLogo } from "@/lib/logos-norte-url";
import { recodificacionesDelPedido, textoDelCargo } from "@/lib/erp/recodificacion";
import { renglonesPorGrupo, tieneGrupos } from "@/lib/personalizacion/grupos-de-piezas";
import { mm, pesos, tasaEnPorCiento } from "@/lib/pdf/dinero";
import { bloquesDelRender } from "@/lib/pdf/bloques-render";
import {
  nombreDelVector,
  SIN_PUBLICAR,
  type EntradaDelPdf,
  type LogotipoDelPdf,
} from "@/lib/pdf/entrada";

/** DEMO: dato sin fuente documentada de UNITAM. PENDIENTE: dato que todavía no
 *  existe. Las dos se imprimen; ninguna se calla. */
export type Marca = "DEMO" | "PENDIENTE";

export type Renglon = {
  etiqueta: string;
  valor: string;
  marca?: Marca;
  /** Por qué está marcado, en palabras de mostrador. Se imprime debajo. */
  porque?: string;
};

export type Bloque =
  | { tipo: "renglones"; titulo?: string; renglones: readonly Renglon[] }
  | {
      tipo: "tabla";
      titulo?: string;
      columnas: readonly string[];
      /** Peso relativo de cada columna sobre el ancho útil. */
      pesos: readonly number[];
      filas: readonly (readonly string[])[];
    }
  | { tipo: "nota"; texto: string; marca?: Marca }
  /** El vector del cliente, incrustado como vector y a tamaño real.
   *  `adjunto` es el nombre del archivo embebido donde viaja ESE MISMO vector,
   *  cuando lo hay: de ahí sale el apuntador del `pedido.json`, que sin esto
   *  llamaba `logo.svg` a cualquier vector de la hoja —el trazo de la firma
   *  incluido— y mandaba a buscar un adjunto que no existe. */
  | {
      tipo: "vector";
      svg: string;
      anchoMm: number;
      altoMm: number;
      pie: string;
      adjunto?: string;
    }
  | { tipo: "imagen"; dataUrl: string; pie: string; anchoMm: number }
  /** Varias imágenes lado a lado, cada una con su pie. `anchoMm` es el ancho
   *  impreso de CADA una: el generador la reescala a eso antes de incrustarla. */
  | {
      tipo: "fila-de-imagenes";
      titulo?: string;
      anchoMm: number;
      imagenes: readonly { dataUrl: string; pie: string }[];
    }
  /** Una lista de cosas hechas; cada renglón se dibuja con su palomita. */
  | { tipo: "hecho"; titulo: string; etapas: readonly string[] }
  | { tipo: "monoespaciado"; titulo?: string; texto: string };

export type Seccion = {
  id: SeccionDelPdf;
  titulo: string;
  bloques: readonly Bloque[];
};

const PENDIENTE = "PENDIENTE";

const vacio = (v: unknown) => String(v ?? "").trim() === "";

/** Un valor que puede faltar. Si falta, sale marcado; nunca sale en blanco. */
function dato(etiqueta: string, valor: string | null | undefined, porque: string): Renglon {
  return vacio(valor)
    ? { etiqueta, valor: PENDIENTE, marca: "PENDIENTE", porque }
    : { etiqueta, valor: String(valor) };
}

const si = (v: boolean) => (v ? "sí" : "no");

/* ── 1 · Portada ─────────────────────────────────────────────────────────── */

function portada(e: EntradaDelPdf): Seccion {
  const t = e.cotizacion.totales;
  const origen = e.params?.total.origen ?? null;
  const pub = e.publicacion;

  const renglones: Renglon[] = [
    { etiqueta: "Folio", valor: e.folio },
    { etiqueta: "Sucursal", valor: e.encabezado.sucursal },
    { etiqueta: "Emitido", valor: e.emitidoEn },
    { etiqueta: "Cliente", valor: e.encabezado.cliente || PENDIENTE },
    { etiqueta: "Piezas", valor: String(t.prendas) },
    { etiqueta: "Partidas", valor: String(t.partidas) },
    { etiqueta: "Total", valor: pesos(t.total) },
  ];

  /* D8 · El total viene marcado con su origen y así se imprime. Esconder que
   * lo calculó la tablet sería exactamente lo que la decisión prohíbe. */
  if (origen === "servidor") {
    renglones.push({ etiqueta: "Origen del total", valor: "servidor" });
  } else {
    renglones.push({
      etiqueta: "Origen del total",
      valor: origen ?? PENDIENTE,
      marca: "PENDIENTE",
      porque:
        origen === "calculado-en-la-tablet"
          ? "El total lo calculó la tablet con la misma lista de precios oficial; todavía no hay servidor que lo confirme (D8)."
          : "El pedido no trae parámetros firmados, así que no consta de dónde salió el total.",
    });
  }

  if (e.cotizacion.preciosCorregidos) {
    renglones.push({
      etiqueta: "Precios corregidos",
      valor: "sí",
      marca: "PENDIENTE",
      porque:
        "Algún precio no coincidía con la Lista de Precios OFICIAL y el servidor lo corrigió antes de cotizar.",
    });
  }

  renglones.push(
    pub && pub.urlFirmada !== SIN_PUBLICAR
      ? { etiqueta: "Enlace del cliente", valor: pub.urlFirmada }
      : {
          etiqueta: "Enlace del cliente",
          valor: SIN_PUBLICAR,
          marca: "PENDIENTE",
          porque:
            "No hay almacenamiento que publique el archivo con enlace caducable. Hoy el documento se descarga y se comparte desde la tablet.",
        },
  );

  const bloques: Bloque[] = [
    { tipo: "renglones", renglones },
    {
      tipo: "nota",
      texto:
        "Este documento no contiene su propio SHA-256: un archivo no puede contener un hash de sí mismo. " +
        "Lo que va impreso arriba es la huella del adjunto pedido.json. La huella del PDF se calcula " +
        "sobre el archivo ya cerrado y se guarda junto al pedido.",
    },
    {
      tipo: "nota",
      texto:
        "Conformidad del archivo: no-verificado. En esta máquina no hay veraPDF ni ningún validador de " +
        "PDF/A, así que el estándar NO se declara. Escribir PDF/A-3b sin haberlo comprobado sería un dato " +
        "inventado.",
      marca: "PENDIENTE",
    },
    {
      tipo: "nota",
      texto: `Adjuntos recuperables desde el panel del visor: ${vectoresAdjuntos(e)}pedido.json (el pedido completo, para volver a procesarlo sin nosotros).`,
    },
  ];

  if (e.cotizacion.fallas.length > 0) {
    bloques.push({
      tipo: "tabla",
      titulo: "Lo que el servidor encontró al revalidar",
      columnas: ["Regla", "Qué pasó"],
      pesos: [1, 3],
      filas: e.cotizacion.fallas.map((f) => [
        String(f.regla),
        String((f as { que?: string }).que ?? ""),
      ]),
    });
  }

  return { id: "portada", titulo: "Comprobante de pedido", bloques };
}

/** Qué vectores nombra la portada. Uno por logotipo con vector, con el mismo
 *  nombre con el que el visor los va a enseñar. Cuando ninguno trajo vector,
 *  la portada no promete un adjunto que no está. */
function vectoresAdjuntos(e: EntradaDelPdf): string {
  const cuantos = e.logotipos.length;
  const nombres = e.logotipos
    .map((l, i) => (l.arte?.vector.svg ? nombreDelVector(i, cuantos) : null))
    .filter((n): n is string => n != null);
  if (nombres.length === 0) return "";
  return `${nombres.join(", ")} (el vector de cada logotipo, en milímetros y a la medida final) y `;
}

/** El renglón con la huella del `pedido.json`. Se agrega DESPUÉS de armar el
 *  adjunto, porque el adjunto contiene las secciones: si esta huella viviera
 *  dentro de las secciones, el JSON contendría su propio hash. */
export function bloqueHuellaDelJson(sha256: string, calculado: boolean): Bloque {
  return {
    tipo: "renglones",
    titulo: "Huella del adjunto",
    renglones: [
      calculado
        ? { etiqueta: "SHA-256 de pedido.json", valor: sha256 }
        : {
            etiqueta: "SHA-256 de pedido.json",
            valor: sha256,
            marca: "PENDIENTE",
            porque: "El navegador no dio crypto.subtle y la huella no se pudo calcular.",
          },
    ],
  };
}

/* ── 2 · Cliente ─────────────────────────────────────────────────────────── */

function cliente(e: EntradaDelPdf): Seccion {
  const c = e.encabezado;
  const renglones: Renglon[] = [
    dato("Clave", c.clienteClave, "El pedido se levantó sin clave de cliente."),
    dato("Nombre", c.cliente, "El pedido se levantó sin nombre de cliente."),
    dato("RFC", c.rfc, "El SAT lo exige para facturar. Sin RFC no hay factura."),
    dato(
      "Régimen fiscal",
      c.regimenFiscal,
      "Requisito del CFDI 4.0. Sin él la factura se rechaza.",
    ),
    dato("Uso de CFDI", c.usoCfdi, "Requisito del CFDI 4.0. Sin él la factura se rechaza."),
    dato("Tipo de persona", c.tipoPersona, "No se capturó."),
    dato("Correo", c.correo, "Sin correo el documento no se puede enviar."),
    dato("Teléfono", c.telefono, "Sin teléfono no hay a quién avisarle de la entrega."),
    dato("Orden de compra", c.ordenCompra, "El cliente de empresa paga contra su orden de compra."),
    dato("Agente", c.agente, "No quedó registrado quién levantó el pedido."),
    { etiqueta: "Lista de precios", valor: c.lista },
    { etiqueta: "Condición de pago", valor: c.condicionPago },
    { etiqueta: "Tipo de documento", valor: c.tipoDocumento },
    { etiqueta: "Cliente registrado", valor: si(c.registrado) },
  ];
  return { id: "cliente", titulo: "Cliente", bloques: [{ tipo: "renglones", renglones }] };
}

/* ── 3 · Prendas ─────────────────────────────────────────────────────────── */

function prendas(e: EntradaDelPdf): Seccion {
  const bloques: Bloque[] = [];

  if (e.partidas.length === 0) {
    bloques.push({ tipo: "nota", texto: "El pedido no trae partidas.", marca: "PENDIENTE" });
  }

  e.partidas.forEach((p, i) => {
    const cot = e.cotizacion.partidas[i];
    /* Tela, género y modelo como los tiene el ERP (Diego, 2026-10-07):
     * `clasificacion-de-prenda.ts`. La tela que no se puede decir sin elegir
     * va PENDIENTE con sus candidatas, nunca escogida a ojo. */
    const c = clasificacionDePrenda({ sku: p.modelo, color: p.color, genero: p.genero });
    bloques.push({
      tipo: "renglones",
      titulo: `Partida ${i + 1} · ${p.modelo}`,
      renglones: [
        { etiqueta: "Descripción", valor: p.descripcion },
        { etiqueta: "Color", valor: p.color || PENDIENTE },
        { etiqueta: "Género / material", valor: `${p.genero || "—"} / ${p.material || "—"}` },
        telaPendiente(c.tela)
          ? {
              etiqueta: "Tela (ERP)",
              valor: "Tela por confirmar",
              marca: "PENDIENTE",
              porque: [c.tela.motivo, ...c.tela.candidatas].join(" · "),
            }
          : { etiqueta: "Tela (ERP)", valor: c.tela.nombre },
        {
          etiqueta: "Modelo / género (ERP)",
          valor: `${c.tipoPrenda?.descripcion ?? "—"} / ${
            c.genero ? `${c.genero.valor}${c.genero.fuente === "erp" ? " (del ERP)" : ""}` : "—"
          }`,
        },
        { etiqueta: "Manga de fábrica", valor: p.mangaBase || "—" },
        { etiqueta: "Lista", valor: p.lista },
        { etiqueta: "Maquila / MC", valor: si(p.mc) },
        /* El importe sale de la cotización del servidor. Aquí NO se multiplica
         * cantidad por precio: esa cuenta ya la hizo quien tenía que hacerla. */
        cot
          ? { etiqueta: "Importe de la partida", valor: pesos(cot.importe) }
          : {
              etiqueta: "Importe de la partida",
              valor: PENDIENTE,
              marca: "PENDIENTE",
              porque: "La cotización del servidor no trae esta partida.",
            },
      ],
    });

    bloques.push({
      tipo: "tabla",
      columnas: ["SKU", "Talla", "Cant.", "Precio unitario", "Manga", "Recorte"],
      pesos: [2.2, 1, 0.8, 1.4, 1, 0.9],
      filas: p.renglones.map((r) => [
        r.sku,
        r.talla,
        String(r.cantidad),
        pesos(r.precio),
        r.manga,
        si(r.recorte),
      ]),
    });

    /* La prenda con sus logotipos, la misma composición de la pantalla. */
    bloques.push(...bloquesDelRender(e, i));
  });

  return { id: "prendas", titulo: "Prendas", bloques };
}

/* ── 4 · La transformación del logotipo ──────────────────────────────────── */

/* ESTA ES LA SECCIÓN POR LA QUE EXISTE EL DOCUMENTO. El cliente trajo una foto
 * de su logotipo y se lleva un vector. Todo lo que pasó en medio —qué se
 * recortó, qué se hizo con el fondo y por qué, con qué fidelidad quedó— se
 * imprime aquí, en orden, con el vector incrustado a tamaño real.
 *
 * UNA SECCIÓN POR LOGOTIPO, Y CADA UNA DICE CUÁL ES. Un pedido con dos
 * emblemas distintos lleva dos transformaciones seguidas, y dos
 * transformaciones sin decir de quién es cada cual son peores que una sola:
 * quien reciba el arte no sabría qué fondo se quitó de qué archivo. Por eso
 * cada sección abre con la identidad del logotipo —cuál de cuántos, su código,
 * su técnica y el nombre del adjunto donde viaja SU vector— y el título lleva
 * el mismo número. */
function transformaciones(e: EntradaDelPdf): Seccion[] {
  /* Sin logotipos la sección SIGUE saliendo, con una sola línea que lo dice.
   * Omitirla dejaría al lector sin forma de distinguir «este pedido no lleva
   * bordado» de «el generador se comió la sección». */
  if (e.logotipos.length === 0) {
    return [
      {
        id: "transformacion-del-logotipo",
        titulo: "Transformación del logotipo",
        bloques: [
          {
            tipo: "nota",
            texto: "Este pedido no lleva arte del cliente: no hay logotipo que transformar.",
          },
        ],
      },
    ];
  }
  const cuantos = e.logotipos.length;
  return e.logotipos.map((l, i) => transformacion(l, i, cuantos));
}

/** Quién es este logotipo dentro del pedido. Va primero, antes de las
 *  imágenes: es lo que hace legible un documento con dos transformaciones. */
function identidad(l: LogotipoDelPdf, i: number, cuantos: number): Renglon[] {
  const f = l.ficha;
  const a = l.arte;
  const codigo = f?.codigo ?? a?.codigoLogotipo ?? null;
  const renglones: Renglon[] = [{ etiqueta: "Logotipo", valor: `${i + 1} de ${cuantos}` }];

  renglones.push(
    codigo
      ? { etiqueta: "Código en el catálogo", valor: codigo }
      : {
          etiqueta: "Código en el catálogo",
          valor: PENDIENTE,
          marca: "PENDIENTE",
          porque:
            "El arte lo trajo el cliente y todavía no tiene folio en el catálogo de logotipos del ERP.",
        },
  );
  renglones.push(dato("Técnica", f?.tecnica, "La ficha de este logotipo no trae técnica."));
  renglones.push(
    dato(
      "Tamaño",
      f?.tamano.clave ? `${f.tamano.nombre ?? "—"} · ${f.tamano.clave}` : (f?.tamano.nombre ?? ""),
      "La ficha de este logotipo no trae tamaño.",
    ),
  );
  renglones.push({
    etiqueta: "Dónde va",
    valor: `${f?.posiciones.length ?? 0} posición(es) del pedido — el detalle, en la sección Bordado`,
  });
  renglones.push(
    a?.vector.svg
      ? { etiqueta: "Su vector viaja adjunto como", valor: nombreDelVector(i, cuantos) }
      : {
          etiqueta: "Su vector viaja adjunto como",
          valor: PENDIENTE,
          marca: "PENDIENTE",
          porque: "Este logotipo no llegó al documento con vector, así que no hay qué adjuntar.",
        },
  );
  return renglones;
}

/** La línea que sale cuando el proceso no llegó. Exportada para que el eval
 *  la busque en el PDF con las mismas palabras. */
export const SIN_PROCESO_REGISTRADO = "El proceso de la imagen no quedó registrado en este pedido.";

/** Se pega al pie de la imagen que eligió el cliente: esa viaja al NT. */
export const MARCA_AL_NT = " · SE ENVÍA AL NT";

/** Ancho impreso de cada una de las tres imágenes del proceso: tres caben en
 *  el ancho útil de la hoja carta con su separación. */
export const ANCHO_IMAGEN_DEL_PROCESO_MM = 56;

/* LO QUE SE IDENTIFICÓ, CÓMO LO TRABAJÓ EL SISTEMA Y EL RESULTADO.
 *
 * El cliente sube su logotipo y el sistema lo procesa solo. Esta fila es la que
 * se lo enseña: la imagen tal como llegó, el recorte que se hizo y cómo se va a
 * ver bordado, y debajo la lista de lo que el sistema hizo, en su orden.
 *
 * SIN PROCESO NO HAY IMÁGENES, HAY UNA LÍNEA. Nunca una imagen de relleno: un
 * cuadro gris debajo de «Así llegó» diría que llegó un cuadro gris. Si el arte
 * es del cliente, la línea va marcada PENDIENTE —el hueco es real—; si es un
 * logotipo del catálogo del ERP, no pasó por aquí y no se marca. */
function procesoDeLaImagen(l: LogotipoDelPdf): Bloque[] {
  const p = l.proceso ?? null;
  if (!p) {
    const delCliente = l.arte != null || l.ficha?.imagen.original != null;
    return [
      {
        tipo: "nota",
        texto: delCliente
          ? `${SIN_PROCESO_REGISTRADO} Pasa, por ejemplo, cuando el pedido se retomó de un borrador de la tablet: esas imágenes no se guardan en el borrador.`
          : `${SIN_PROCESO_REGISTRADO} Este logotipo salió del catálogo y no pasó por el procesamiento de imagen.`,
        ...(delCliente ? { marca: "PENDIENTE" as const } : {}),
      },
    ];
  }
  /* «bordar» sin vista con puntada no puede viajar: manda «dejamos». Sin
   * `imagenAlNt` (pedidos de antes) no se marca ninguna. */
  const alNt = !p.imagenAlNt
    ? null
    : p.imagenAlNt === "bordar" && p.conPuntada
      ? "bordar"
      : "dejamos";
  const imagenes = [
    { dataUrl: p.recibida, pie: "Así llegó · la imagen tal como la subió el cliente" },
    ...(p.reconstruida
      ? [{ dataUrl: p.reconstruida, pie: "Reconstruido por IA a partir de esa foto" }]
      : []),
    {
      dataUrl: p.recortada,
      pie: `Así lo dejamos · el logotipo recortado y limpio${alNt === "dejamos" ? MARCA_AL_NT : ""}`,
    },
    ...(p.conPuntada
      ? [
          {
            dataUrl: p.conPuntada,
            pie: `Así se va a bordar · la simulación con puntada${alNt === "bordar" ? MARCA_AL_NT : ""}`,
          },
        ]
      : []),
  ].filter((x) => x.dataUrl);
  const bloques: Bloque[] = [
    {
      tipo: "fila-de-imagenes",
      titulo: "Lo que se identificó, cómo lo trabajó el sistema y el resultado",
      anchoMm: ANCHO_IMAGEN_DEL_PROCESO_MM,
      imagenes,
    },
  ];
  /* LA ELEGIDA (Diego, 2026-10-07): la que el cliente marcó con el circulito
   * es la que viaja al NT, y el documento lo dice con palabras. */
  if (alNt)
    bloques.push({
      tipo: "nota",
      texto: `Se envía al NT: «${alNt === "bordar" ? "Así se va a bordar" : "Así lo dejamos"}», la imagen que eligió el cliente.${
        p.motivoImagenAlNt ? ` ${p.motivoImagenAlNt}` : ""
      }`,
      ...(p.motivoImagenAlNt ? { marca: "PENDIENTE" as const } : {}),
    });
  if (p.notaReconstruccion) {
    /* Placeholder honesto: el arte no salió de la foto, lo dibujó un modelo.
     * PENDIENTE porque Diseño tiene que compararlo con la foto original. */
    bloques.push({ tipo: "nota", texto: p.notaReconstruccion, marca: "PENDIENTE" });
  }
  if (!p.conPuntada) {
    bloques.push({
      tipo: "nota",
      texto: "Así se va a bordar: la simulación con puntada no se generó para este logotipo.",
      marca: "PENDIENTE",
    });
  }
  if (p.etapas.length > 0) {
    bloques.push({ tipo: "hecho", titulo: "Qué hizo el sistema", etapas: p.etapas });
  } else {
    bloques.push({
      tipo: "nota",
      texto: "Qué hizo el sistema: el proceso no registró sus etapas.",
      marca: "PENDIENTE",
    });
  }
  if (p.confianza != null) {
    bloques.push({
      tipo: "renglones",
      renglones: [{ etiqueta: "Confianza del sistema", valor: p.confianza.toFixed(2) }],
    });
  }
  return bloques;
}

function transformacion(l: LogotipoDelPdf, i: number, cuantos: number): Seccion {
  const bloques: Bloque[] = [];
  const a = l.arte;
  const f = l.ficha;

  bloques.push({
    tipo: "renglones",
    titulo:
      cuantos > 1 ? `Cuál logotipo es éste (${i + 1} de ${cuantos})` : "Cuál logotipo es éste",
    renglones: identidad(l, i, cuantos),
  });

  bloques.push(...procesoDeLaImagen(l));

  if (!a && !f) {
    bloques.push({
      tipo: "nota",
      texto:
        "De este logotipo no llegó ni el arte compilado ni la ficha: no hay transformación que contar.",
      marca: "PENDIENTE",
    });
    return {
      id: "transformacion-del-logotipo",
      titulo: tituloDeLaTransformacion(i, cuantos),
      bloques,
    };
  }

  /* 00-original > 01-recorte */
  if (f?.imagen.original) {
    bloques.push({
      tipo: "imagen",
      dataUrl: f.imagen.original,
      anchoMm: 55,
      pie: "00-original · el archivo tal como lo entregó el cliente",
    });
  } else {
    bloques.push({
      tipo: "nota",
      texto: "00-original: no se conservó la imagen original en la ficha.",
      marca: "PENDIENTE",
    });
  }

  if (f?.imagen.recortada) {
    bloques.push({
      tipo: "imagen",
      dataUrl: f.imagen.recortada,
      anchoMm: 55,
      pie:
        "01-recorte · el logotipo encuadrado y enderezado. Es la referencia contra la que se mide la fidelidad" +
        (f.imagen.tolerancia == null ? "" : ` · tolerancia ${f.imagen.tolerancia}`),
    });
  } else {
    bloques.push({
      tipo: "nota",
      texto: "01-recorte: no se conservó el recorte en la ficha.",
      marca: "PENDIENTE",
    });
  }

  if (a) {
    bloques.push({
      tipo: "renglones",
      titulo: "Detección del logotipo dentro de la foto",
      renglones: [
        {
          etiqueta: "Caja",
          valor: `x ${a.deteccion.caja.x}, y ${a.deteccion.caja.y}, ancho ${a.deteccion.caja.w}, alto ${a.deteccion.caja.h}`,
        },
        { etiqueta: "Confianza", valor: a.deteccion.confianza.toFixed(2) },
        a.deteccion.confirmadaPorPersona
          ? { etiqueta: "Confirmada por una persona", valor: "sí" }
          : {
              etiqueta: "Confirmada por una persona",
              valor: "no",
              marca: "PENDIENTE",
              porque: "El encuadre no se confirmó en pantalla: el recorte puede estar mal.",
            },
        { etiqueta: "Etiqueta", valor: a.deteccion.etiqueta || "—" },
        { etiqueta: "Texto leído", valor: a.deteccion.texto ?? "—" },
        a.deteccion.marcaTerceros
          ? {
              etiqueta: "Marca de terceros",
              valor: "el detector creyó ver una marca registrada de un tercero",
              marca: "PENDIENTE",
              porque: "Es informativo: no bloquea. Confirmar que el cliente puede usar ese arte.",
            }
          : { etiqueta: "Marca de terceros", valor: "no se detectó" },
        {
          etiqueta: "Geometría",
          valor:
            a.geometria === "exacta" ? "exacta" : "aproximada (el logotipo venía sobre tela curva)",
        },
      ],
    });

    /* El fondo: la decisión, la propuesta y la razón escrita. Quien reciba el
     * arte tiene derecho a saber que el fondo se quitó a propósito. */
    bloques.push({
      tipo: "renglones",
      titulo: "El fondo",
      renglones: [
        { etiqueta: "Decisión de la persona", valor: a.fondo.decision },
        { etiqueta: "Lo que propuso el sistema", valor: a.fondo.propuesta },
        { etiqueta: "Razón", valor: a.fondo.razon || PENDIENTE },
        { etiqueta: "Siguió la propuesta", valor: si(a.fondo.siguioPropuesta) },
      ],
    });

    /* El vector limpio, incrustado como VECTOR y a tamaño real. */
    if (a.vector.svg) {
      bloques.push({
        tipo: "vector",
        svg: a.vector.svg,
        anchoMm: a.vector.anchoMm,
        altoMm: a.vector.altoMm,
        adjunto: nombreDelVector(i, cuantos),
        pie: `${nombreDelVector(i, cuantos)} · ${a.vector.anchoMm.toFixed(1)} × ${a.vector.altoMm.toFixed(1)} mm a tamaño real · ${a.vector.nodos} nodos · ${a.vector.capas.length} color(es)`,
      });
    } else {
      bloques.push({
        tipo: "nota",
        texto: `El compilador no pudo entregar vector: ${SIN_VECTORIZAR}. El arte viaja marcado y Diseño lo recibe con esa marca.`,
        marca: "PENDIENTE",
      });
    }

    bloques.push({
      tipo: "tabla",
      titulo: "Los colores del vector, en el orden en que se bordan",
      columnas: ["Capa", "Hex", "Área mm²", "Hilo", "Origen", "Confianza"],
      pesos: [1, 1, 1, 2.2, 1, 1],
      filas: a.vector.capas.map((c) => [
        c.id,
        c.hex,
        c.areaMm2.toFixed(2),
        c.hiloClave ? `${c.hiloNombre ?? ""} (${c.hiloClave})` : "sin hilo",
        c.origen,
        c.confianza == null ? PENDIENTE : c.confianza.toFixed(2),
      ]),
    });

    bloques.push({
      tipo: "renglones",
      titulo: "El sello de fidelidad",
      renglones: [
        { etiqueta: "Veredicto", valor: a.fidelidad.veredicto },
        { etiqueta: "Motivo", valor: a.fidelidad.motivo },
        {
          etiqueta: "Traslape por color (IoU)",
          valor:
            a.fidelidad.iouPorColor == null ? "no se midió" : a.fidelidad.iouPorColor.toFixed(3),
        },
        {
          etiqueta: "Parecido perceptual",
          valor: a.fidelidad.perceptual == null ? "no se midió" : a.fidelidad.perceptual.toFixed(3),
        },
        { etiqueta: "Lectura del texto", valor: textoDeLaLectura(a.fidelidad.texto) },
        { etiqueta: "Redibujo generativo", valor: a.redibujo },
        { etiqueta: "Versión del compilador", valor: a.version },
      ],
    });

    if (a.fidelidad.veredicto !== "fiel") {
      bloques.push({
        tipo: "nota",
        texto: `El sello de fidelidad no dice "fiel", dice "${a.fidelidad.veredicto}". Revisar el vector antes de mandarlo a bordar.`,
        marca: "PENDIENTE",
      });
    }

    bloques.push({
      tipo: "renglones",
      titulo: "El lienzo con el que se midió",
      renglones: [
        { etiqueta: "Posición", valor: a.lienzo.posicion || "—" },
        { etiqueta: "Máximo de ancho", valor: mm(a.lienzo.maxAnchoMm) },
        { etiqueta: "Máximo de alto", valor: mm(a.lienzo.maxAltoMm) },
        a.lienzo.validado
          ? { etiqueta: "Máximo validado", valor: "sí" }
          : {
              etiqueta: "Máximo validado",
              valor: "no",
              marca: "PENDIENTE",
              porque: "El máximo de esa posición es PENDIENTE y se usó el lienzo por omisión.",
            },
      ],
    });

    if (a.advertencias.length > 0) {
      bloques.push({
        tipo: "tabla",
        titulo: "Advertencias de bordabilidad (advierten, no bloquean)",
        columnas: ["Código", "Severidad", "Qué dice"],
        pesos: [1.3, 0.8, 4],
        filas: a.advertencias.map((w) => [w.codigo, w.severidad, w.mensaje]),
      });
    }

    const pasos = Object.entries(a.pasos);
    if (pasos.length > 0) {
      bloques.push({
        tipo: "tabla",
        titulo: "Las paradas del arte, con su huella",
        columnas: ["Paso", "Archivo", "SHA-256", "ms"],
        pesos: [1.2, 1.6, 3.4, 0.7],
        filas: pasos.map(([paso, h]) => [paso, h.ruta, h.sha256, String(h.ms)]),
      });
    }

    bloques.push({
      tipo: "renglones",
      titulo: "Derivados para Diseño",
      renglones: [
        derivado("PDF del vector", a.vector.derivados.pdf),
        derivado("EPS", a.vector.derivados.eps),
        derivado("Planos PNG", a.vector.derivados.planosPng),
        derivado("Vista previa PNG", a.vector.derivados.previewPng),
      ],
    });

    if (a.correcciones.length > 0) {
      bloques.push({
        tipo: "tabla",
        titulo: "Lo que corrigió una persona",
        columnas: ["Paso", "Cuándo"],
        pesos: [2, 3],
        filas: a.correcciones.map((c) => [c.paso, c.en]),
      });
    }
  }

  if (f) {
    const impresa = fichaParaImprimir(f);
    bloques.push({
      tipo: "renglones",
      titulo: "Ficha de logotipo",
      renglones: impresa.encabezado.map((r) => ({ etiqueta: r.etiqueta, valor: r.valor })),
    });
    /* Los pendientes son DE ESTA FICHA. Juntarlos todos en una sola lista al
     * final del documento sería volver a perder de cuál logotipo es cada uno,
     * que es justo el defecto que esta sección repetida viene a cerrar. */
    if (impresa.pendientes.length > 0) {
      bloques.push({
        tipo: "renglones",
        titulo:
          cuantos > 1
            ? `Lo que la ficha del logotipo ${i + 1} NO da por validado`
            : "Lo que la ficha NO da por validado",
        renglones: impresa.pendientes.map((p, n) => ({
          etiqueta: `Pendiente ${n + 1}`,
          valor: p,
          marca: "PENDIENTE" as const,
        })),
      });
    }
  }

  return {
    id: "transformacion-del-logotipo",
    titulo: tituloDeLaTransformacion(i, cuantos),
    bloques,
  };
}

/** Con un logotipo, el título de siempre. Con varios, el número: el índice del
 *  título es el mismo del adjunto `logo-N.svg`. */
const tituloDeLaTransformacion = (i: number, cuantos: number): string =>
  cuantos > 1
    ? `Transformación del logotipo ${i + 1} de ${cuantos}`
    : "Transformación del logotipo";

function derivado(etiqueta: string, valor: string | null): Renglon {
  return valor
    ? { etiqueta, valor }
    : {
        etiqueta,
        valor: PENDIENTE,
        marca: "PENDIENTE",
        porque: "Sin Inkscape ni Ghostscript en el contenedor, este derivado no se pudo generar.",
      };
}

function textoDeLaLectura(t: {
  estado: string;
  motivo?: string;
  original?: string;
  salida?: string;
  levenshtein?: number;
  palabrasGanadas?: number;
  palabrasPerdidas?: number;
}): string {
  if (t.estado === "no-aplica") return "no aplica (el original no trae texto)";
  if (t.estado === "no-concluyente") return `no concluyente — ${t.motivo ?? ""}`;
  return `medida · distancia máx. por palabra ${t.levenshtein} · ganadas ${t.palabrasGanadas} · perdidas ${t.palabrasPerdidas}`;
}

/* ── 5 · Bordado ─────────────────────────────────────────────────────────── */

function bordado(e: EntradaDelPdf): Seccion {
  const bloques: Bloque[] = [];
  const filas: string[][] = [];

  for (const p of e.partidas) {
    /* Grupos de piezas (2026-12-09): cada grupo de la talla es su fila, con
     * sus piezas. Sin grupos, los mismos renglones y la misma tabla. */
    const conGrupos = p.renglones.some(tieneGrupos);
    for (const r of renglonesPorGrupo(p.renglones)) {
      for (const [posicion, el] of Object.entries(r.elecciones)) {
        if (!cuentaComoBordado(el)) continue;
        filas.push([
          p.modelo,
          conGrupos ? `${r.talla} · ${r.cantidad} ${r.cantidad === 1 ? "pieza" : "piezas"}` : r.talla,
          `${posicion} · ${posicionParaCliente(posicion, p.modelo)}`,
          el.modo === "texto"
            ? `texto: ${el.texto.texto}`
            : nombreDeLogo(el.logo, el.logoNombre, "arte del cliente"),
          el.tipo,
          el.tamano,
          el.nota ?? "",
        ]);
      }
    }
  }

  if (filas.length === 0) {
    bloques.push({ tipo: "nota", texto: "Este pedido no lleva bordado." });
  } else {
    bloques.push({
      tipo: "tabla",
      titulo: "Qué va bordado, en qué prenda, en qué talla y DÓNDE",
      columnas: ["Modelo", "Talla", "Posición", "Logotipo o texto", "Técnica", "Tamaño", "Nota"],
      pesos: [1.4, 0.6, 1.6, 2, 1.4, 0.9, 2],
      filas,
    });
  }

  const conArte = e.partidas.some((p) =>
    renglonesPorGrupo(p.renglones).some((r) => bordadosDeRenglon(r).some((b) => b.arteDelCliente)),
  );
  if (conArte) {
    bloques.push({
      tipo: "nota",
      texto:
        "Hay arte del cliente en este pedido: dispara digitalización y pasa por el compilador.",
    });
  }

  /* Las medidas y los hilos son de CADA logotipo, así que se imprimen una vez
   * por ficha y con su número: dos mapas de hilos seguidos sin decir de quién
   * es cada uno se bordan mal una sola vez y ya no se olvida. */
  const cuantos = e.logotipos.length;
  e.logotipos.forEach((l, i) => {
    if (!l.ficha) return;
    const de = cuantos > 1 ? ` · logotipo ${i + 1} de ${cuantos}` : "";
    const impresa = fichaParaImprimir(l.ficha);
    if (impresa.posiciones.length > 0) {
      bloques.push({
        tipo: "renglones",
        titulo: `Medidas por posición${de}`,
        renglones: impresa.posiciones.map((r) =>
          r.valor.includes("NO VALIDADA")
            ? {
                etiqueta: r.etiqueta,
                valor: r.valor,
                marca: "PENDIENTE" as const,
                porque: "El máximo de esa posición no está cargado.",
              }
            : { etiqueta: r.etiqueta, valor: r.valor },
        ),
      });
    }
    if (impresa.hilos.length > 0) {
      bloques.push({
        tipo: "renglones",
        titulo: `Mapa de hilos${de}`,
        renglones: impresa.hilos.map((r) => ({ etiqueta: r.etiqueta, valor: r.valor })),
      });
    }
  });

  return { id: "bordado", titulo: "Bordado", bloques };
}

/* ── 6 · Simulación en tela ──────────────────────────────────────────────── */

function simulacion(e: EntradaDelPdf): Seccion {
  const s = e.simulacion;
  if (!s) {
    return {
      id: "simulacion-en-tela",
      titulo: "Simulación en tela",
      bloques: [
        {
          tipo: "nota",
          texto: `El simulador sobre tela todavía no existe. Por eso la huella del simulador de la firma dice "${SIN_SIMULADOR}", y así se imprime.`,
          marca: "PENDIENTE",
        },
      ],
    };
  }

  const bloques: Bloque[] = [
    {
      tipo: "renglones",
      renglones: [
        { etiqueta: "Tipo de tela", valor: s.telaTipo },
        { etiqueta: "Color", valor: `${s.telaColorClave} · ${s.telaColorHex}` },
        s.texturaProcedencia === "REAL"
          ? { etiqueta: "Procedencia de la textura", valor: "REAL" }
          : {
              etiqueta: "Procedencia de la textura",
              valor: s.texturaProcedencia,
              marca: s.texturaProcedencia === "DEMO" ? ("DEMO" as const) : ("PENDIENTE" as const),
              porque:
                "No hay escaneos de las telas reales de UNITAM: la textura no sale de una fuente documentada.",
            },
        { etiqueta: "Escala", valor: `${s.pxPorMm} px por mm` },
        { etiqueta: "Motor / catálogo", valor: `${s.versionMotor} / ${s.versionCatalogo}` },
        { etiqueta: "Huella del PNG", valor: s.sha256Preview },
        { etiqueta: "Promovida a tela de muestra", valor: si(s.usadaComoTelaMuestra) },
      ],
    },
  ];

  if (s.capturaPng) {
    bloques.push({
      tipo: "imagen",
      dataUrl: s.capturaPng,
      anchoMm: 70,
      pie: "La captura del simulador, tal como se le mostró al cliente. No se regenera.",
    });
  }

  return { id: "simulacion-en-tela", titulo: "Simulación en tela", bloques };
}

/* ── 7 · Cargos y totales ────────────────────────────────────────────────── */

/* TODO LO QUE SE COBRA SALE DE `e.cotizacion`. La única cosa que este bloque
 * consulta del motor compartido es CUÁL cargo es DEMO —una clasificación, no
 * un monto— y el detalle de las digitalizaciones, que el servidor suma dentro
 * de `cargos` pero no desglosa. */
function cargos(e: EntradaDelPdf): Seccion {
  const t = e.cotizacion.totales;
  const bloques: Bloque[] = [];

  const demos = new Set<string>();
  for (const p of e.partidas) {
    for (const c of cargosDe(p)) if (c.demo) demos.add(c.concepto);
  }

  const filas: string[][] = [];
  const marcados: string[] = [];
  e.cotizacion.partidas.forEach((p, i) => {
    for (const c of p.cargos) {
      filas.push([
        `Partida ${i + 1} · ${p.modelo}`,
        c.concepto,
        c.monto > 0 ? pesos(c.monto) : "$0.00 · sin costo",
      ]);
      if (demos.has(c.concepto)) marcados.push(c.concepto);
    }
  });
  /* v40 · LAS DIGITALIZACIONES YA NO VAN AQUÍ COMO «Pedido»: tienen su
   * partida propia, abajo, con el desglose del motor. */

  if (filas.length > 0) {
    bloques.push({
      tipo: "tabla",
      titulo: "Cargos",
      columnas: ["Dónde", "Concepto", "Monto"],
      pesos: [2, 3.4, 1.2],
      filas,
    });
  }

  /* LA PARTIDA «DIGITALIZACIONES», la misma que enseña el cierre: una fila
   * por logotipo + técnica + tamaño, con el motivo del motor. Si la entrada
   * no trae los cargos, se recalculan con la MISMA función sobre las mismas
   * partidas: el papel no decide ninguno. */
  /* Con el bordado apagado, sus digitalizaciones y recodificaciones no se
   * cobran: las mismas partidas que el total (`partidasConBordado`). */
  const conLogos = partidasConBordado(e.partidas as Partida[], e.opciones.incluirLogo);
  const digi = partidaDeDigitalizaciones(
    e.digitalizaciones ?? cargosDeDigitalizacion(conLogos),
    e.partidas,
    t.tasaIva,
  );
  /* LA NOTA DE COBRO · lo que el cliente lee: cada prenda con sus bordados
   * sangrados debajo («c/u × piezas»), en su lenguaje. Los renglones los arma
   * `presentacionDeCobro` y cuadran contra `e.cotizacion.totales`; aquí sólo
   * se escriben. */
  const nota = presentacionDeCobro({
    partidas: e.partidas as Partida[],
    opciones: e.opciones,
    totales: t,
    digitalizaciones: e.digitalizaciones ?? cargosDeDigitalizacion(conLogos),
    anticipo: e.encabezado.montoApartado,
  });
  /* RECODIFICACIONES: logotipo de otra sucursal; gratis siempre desde el
   * 2026-11-24 (Diego). */
  for (const c of recodificacionesDelPedido(conLogos))
    bloques.push({
      tipo: "renglones",
      renglones: [{ etiqueta: textoDelCargo(c), valor: "$0.00 · sin costo" }],
    });
  bloques.push({
    tipo: "tabla",
    titulo: "Lo que se cobra, prenda por prenda",
    columnas: ["Concepto", "Detalle", "Importe"],
    pesos: [3.2, 2.6, 1.2],
    filas: nota.prendas.flatMap((p) => [
      [p.titulo, detalleDePrenda(p, pesos), pesos(p.subtotal)],
      ...p.bordados.map((b) => [`   · ${b.texto}`, detalleDeBordado(b, pesos), pesos(b.importe)]),
      ...p.cargos.map((c) => [
        `   · ${c.texto}`,
        "",
        c.importe > 0 ? pesos(c.importe) : "$0.00 · sin costo",
      ]),
    ]),
  });
  for (const o of nota.otros)
    bloques.push({
      tipo: "renglones",
      renglones: [{ etiqueta: o.texto, valor: pesos(o.importe) }],
    });

  if (nota.digitalizaciones.length > 0) {
    bloques.push({
      tipo: "tabla",
      titulo: TITULO_DIGITALIZACION,
      columnas: ["Diseño", "Condición", "Importe"],
      pesos: [3.2, 2.6, 1.2],
      filas: nota.digitalizaciones.map((d) => [d.texto, d.nota, importeDeDigitalizacion(d, pesos)]),
    });
  }
  if (digi.filas.length > 0) {
    bloques.push({
      tipo: "tabla",
      titulo: `Digitalizaciones · detalle para Diseño (montos con IVA ${tasaEnPorCiento(t.tasaIva)} incluido)`,
      columnas: ["Logotipo", "Técnica", "Motivo", "Aplica en", "Monto"],
      pesos: [1.4, 1.1, 2.6, 2.4, 1.1],
      filas: digi.filas.map((f) => [
        f.logotipo,
        `${f.tecnica} · ${f.tamano}`,
        /* «→» no existe en WinAnsi y saldría «?»: en papel se dice «a». */
        f.motivo.replace(/\s*→\s*/g, " a "),
        f.aplicaEn.join("; "),
        f.montoConIva != null ? pesos(f.montoConIva) : ETIQUETA_ESTADO[f.estado],
      ]),
    });
    bloques.push({
      tipo: "renglones",
      renglones: [
        {
          etiqueta: "Subtotal de digitalizaciones (IVA incl.)",
          valor: pesos(digi.subtotalConIva),
        },
        {
          etiqueta: "Sin IVA, dentro de «Cargos y servicios»",
          valor: pesos(digi.subtotalSinIva),
        },
      ],
    });
    if (digi.sinMonto > 0)
      bloques.push({ tipo: "nota", texto: NOTA_SIN_MONTO, marca: "PENDIENTE" });
  }

  for (const concepto of marcados) {
    bloques.push({
      tipo: "nota",
      texto: `«${concepto}» es un cargo por confirmar: su tarifa todavía no sale de una fuente de UNITAM.`,
      marca: "DEMO",
    });
  }

  bloques.push({
    tipo: "renglones",
    titulo: "Totales, tal como los devolvió el servidor",
    renglones: [
      { etiqueta: "Prendas", valor: pesos(t.subtotalPrendas) },
      { etiqueta: "Bordados", valor: pesos(t.subtotalBordados) },
      { etiqueta: "Cintas", valor: pesos(t.subtotalCintas) },
      { etiqueta: "Cargos y servicios", valor: pesos(t.cargos) },
      { etiqueta: "Subtotal", valor: pesos(t.subtotal) },
      { etiqueta: `IVA ${tasaEnPorCiento(t.tasaIva)}`, valor: pesos(t.iva) },
      { etiqueta: "TOTAL", valor: pesos(t.total) },
      ...(nota.anticipo
        ? [
            { etiqueta: "Anticipo", valor: pesos(nota.anticipo.monto) },
            { etiqueta: "Saldo", valor: pesos(nota.anticipo.saldo) },
          ]
        : []),
      { etiqueta: "Logotipos bordados", valor: String(t.totalLogotipos) },
      { etiqueta: "Partidas de maquila (MC)", valor: String(t.totalMC) },
      t.pesoKg == null
        ? {
            etiqueta: "Peso del pedido",
            valor: PENDIENTE,
            marca: "PENDIENTE" as const,
            porque: "No existe peso por SKU en ninguna fuente real. No se estima.",
          }
        : { etiqueta: "Peso del pedido", valor: `${t.pesoKg} kg` },
    ],
  });

  bloques.push({
    tipo: "nota",
    texto:
      "Ninguna de estas cifras se calculó al imprimir. El documento las recibe ya calculadas y solo las escribe: " +
      "si el papel pudiera sumar, podría diferir del mostrador.",
  });

  return { id: "cargos", titulo: "Cargos y totales", bloques };
}

/* ── 8 · Entrega ─────────────────────────────────────────────────────────── */

function entrega(e: EntradaDelPdf): Seccion {
  const d = e.entrega;
  const bloques: Bloque[] = [];

  const renglones: Renglon[] = [
    { etiqueta: "Tipo", valor: d.tipo === "TIENDA" ? "recoge en tienda" : "envío a domicilio" },
    dato("Fecha comprometida", d.fechaEntrega, "La fecha de entrega no quedó registrada."),
    d.fechaAceptada
      ? { etiqueta: "Fecha aceptada por el cliente", valor: "sí" }
      : {
          etiqueta: "Fecha aceptada por el cliente",
          valor: "no",
          marca: "PENDIENTE",
          porque: "El cliente no confirmó la fecha: se acordó en voz alta y no consta.",
        },
    { etiqueta: "Surtido parcial", valor: si(e.opciones.surtirParcial) },
    { etiqueta: "Prendas dañadas", valor: si(e.opciones.prendasDanadas) },
    /* SuperFast: sólo la marca, sin monto (marca-super-fast.ts). */
    { etiqueta: "SuperFast", valor: rotuloSuperFast(e.partidas) },
  ];

  if (d.tipo === "DOMICILIO") {
    /* Se arma con la MISMA función que arma la dirección del papel del ERP,
     * para que la caja no viaje con dos direcciones distintas. `pais` y
     * `referencia` van vacíos porque la `Entrega` de la plataforma no los
     * tiene: es un hueco declarado, no un «México» inventado. */
    const dir = direccionFiscalImpresa({
      rfc: e.encabezado.rfc,
      calle: [d.calle, d.numExt, d.numInt ? `int. ${d.numInt}` : "", d.colonia]
        .filter((x) => String(x).trim() !== "")
        .join(" "),
      ciudad: d.municipio,
      estado: d.estado,
      codigoPostal: d.codigoPostal,
      pais: "",
      referencia: "",
    })
      .map((l) => l.trim())
      .filter((l) => l !== "" && l !== "RFC:")
      .join("\n");
    renglones.push(
      dato("Domicilio", dir, "El papel que acompaña la caja es el que lee la paquetería."),
      dato("Atención a", d.atencionA, "La paquetería llega y no sabe a quién entregar."),
      dato("Teléfono de entrega", d.telefono, "Sin teléfono la paquetería no puede avisar."),
      dato("Paquetería", d.paqueteria, "Nadie sabe a qué mensajería entregar la caja."),
    );
  }

  bloques.push({ tipo: "renglones", renglones });

  if (e.observaciones.trim()) {
    bloques.push({ tipo: "nota", texto: e.observaciones });
  }

  /* LO QUE EL PAPEL DEL ERP LLEVA Y ESTE DOCUMENTO NO PUEDE LLEVAR.
   *
   * Ojo con cuál de las dos listas se imprime aquí. `faltantesDeLaHoja()` son
   * los campos que la HOJA DE SUCURSAL (`DocumentoPedido.tsx`) se deja en la
   * impresora aunque el dato exista: la orden de compra, el domicilio, la
   * posición del bordado. Este documento SÍ los imprime, así que listarlos
   * aquí sería declarar un hueco que no existe —mentir hacia el otro lado, que
   * también es mentir—.
   *
   * `brechasDeLaHoja()` son los campos donde la plataforma NO TIENE EL DATO:
   * cuántas piezas hay surtidas, en qué ubicación de almacén, la lista de
   * nombres bordados pieza por pieza. Esos sí faltan aquí, y por eso son los
   * que se imprimen: quien reciba este comprobante tiene derecho a saber en
   * qué se queda corto contra la orden de trabajo del ERP. */
  const brechas = brechasDeLaHoja();
  if (brechas.length > 0) {
    bloques.push({
      tipo: "renglones",
      titulo: "Lo que la orden de trabajo del ERP lleva y este documento todavía no tiene",
      renglones: brechas.map((c) => ({
        etiqueta: c.que,
        valor: c.brecha,
        marca: "PENDIENTE" as const,
      })),
    });
  }

  return { id: "entrega", titulo: "Entrega", bloques };
}

/* ── 9 · Firma y evidencia ───────────────────────────────────────────────── */

function firma(e: EntradaDelPdf): Seccion {
  const bloques: Bloque[] = [];
  const ev = e.evidencia;

  if (e.trazoSvg) {
    bloques.push({
      tipo: "vector",
      svg: e.trazoSvg,
      anchoMm: 70,
      altoMm: 30,
      pie: "El trazo de la firma, en vectores.",
    });
  } else if (e.firmaPng) {
    bloques.push({
      tipo: "imagen",
      dataUrl: e.firmaPng,
      anchoMm: 70,
      pie: "El trazo de la firma, tal como lo capturó el lienzo.",
    });
    bloques.push({
      tipo: "nota",
      texto:
        "El trazo se imprime desde el PNG que guardó el lienzo. La versión en vectores del trazo todavía no se genera.",
      marca: "PENDIENTE",
    });
  } else {
    bloques.push({ tipo: "nota", texto: "Este pedido no trae firma.", marca: "PENDIENTE" });
  }

  if (e.consentimiento) {
    bloques.push({
      tipo: "renglones",
      titulo: "Consentimiento",
      renglones: [
        { etiqueta: "Versión", valor: e.consentimiento.version },
        { etiqueta: "Aceptado", valor: e.consentimiento.aceptadoEn },
      ],
    });
    /* El texto EXACTO que se mostró, no una referencia a él. */
    bloques.push({ tipo: "nota", texto: e.consentimiento.texto });
  } else {
    bloques.push({
      tipo: "nota",
      texto: "No consta el texto de consentimiento que se le mostró al cliente.",
      marca: "PENDIENTE",
    });
  }

  if (ev) {
    bloques.push({
      tipo: "renglones",
      titulo: "Los tres hashes",
      renglones: [
        ev.sha256Preview === SIN_SIMULADOR
          ? {
              etiqueta: "Simulación sobre la prenda",
              valor: SIN_SIMULADOR,
              marca: "PENDIENTE",
              porque: "El simulador sobre tela no existe todavía. El hueco se declara.",
            }
          : { etiqueta: "Simulación sobre la prenda", valor: ev.sha256Preview },
        { etiqueta: "Posición sobre la prenda", valor: ev.sha256Posicion },
        { etiqueta: "Parámetros del pedido", valor: ev.sha256Params },
        { etiqueta: "Folio provisional", valor: ev.folioProvisional },
        { etiqueta: "Hora del cliente", valor: ev.timestampCliente },
      ],
    });
    bloques.push({ tipo: "monoespaciado", titulo: "Lo que se firmó (payload)", texto: ev.payload });
    bloques.push({ tipo: "monoespaciado", titulo: "Parámetros (params)", texto: ev.params });

    if (ev.avisos.length > 0) {
      bloques.push({
        tipo: "renglones",
        titulo: "Lo que la evidencia dice en voz alta",
        renglones: ev.avisos.map((a, i) => ({
          etiqueta: `Aviso ${i + 1}`,
          valor: a,
          marca: "PENDIENTE" as const,
        })),
      });
    }
  } else {
    bloques.push({
      tipo: "nota",
      texto: "Este pedido no trae evidencia de firma armada.",
      marca: "PENDIENTE",
    });
  }

  bloques.push({
    tipo: "renglones",
    titulo: "Sello del servidor",
    renglones: [
      {
        etiqueta: "Constancia de conservación NOM-151",
        valor: SIN_CONSTANCIA,
        marca: "PENDIENTE",
        porque:
          "No hay Prestador de Servicios de Certificación contratado, así que el payload no se sella.",
      },
    ],
  });

  bloques.push({
    tipo: "nota",
    texto:
      "Alcance legal, sin adornos: firma electrónica simple con evidencia (Código de Comercio, arts. 89, " +
      "89 bis, 90, 93 y 97). Prueba que el cliente aprobó esta previsualización y estas cantidades. No es " +
      "la e.firma del SAT y no pretende serlo.",
  });

  return { id: "firma-y-evidencia", titulo: "Firma y evidencia", bloques };
}

/* ── El documento completo ───────────────────────────────────────────────── */

/* Un constructor puede devolver VARIAS secciones del mismo id. Hoy solo lo
 * hace la transformación del logotipo, y por una razón concreta: hay una por
 * emblema del pedido. El id no es una llave única del documento; es qué
 * pregunta contesta esa sección. */
const CONSTRUCTORES: Record<SeccionDelPdf, (e: EntradaDelPdf) => Seccion | Seccion[]> = {
  portada,
  cliente,
  prendas,
  "transformacion-del-logotipo": transformaciones,
  bordado,
  "simulacion-en-tela": simulacion,
  cargos,
  entrega,
  "firma-y-evidencia": firma,
};

/** Las nueve preguntas del contrato, en el orden de `SECCIONES_DEL_PDF` y
 *  siempre las nueve: una sección que falta es una pregunta sin contestar.
 *  Las secciones pueden ser MÁS de nueve —la del logotipo se repite por cada
 *  logotipo del pedido— pero nunca menos, y nunca en otro orden. */
export function armarSecciones(e: EntradaDelPdf): Seccion[] {
  return SECCIONES_DEL_PDF.flatMap((id) => CONSTRUCTORES[id](e));
}

/** Cuántas marcas DEMO o PENDIENTE salieron impresas. */
export function marcasDeLasSecciones(secciones: readonly Seccion[]): number {
  let n = 0;
  for (const s of secciones) {
    for (const b of s.bloques) {
      if (b.tipo === "renglones") n += b.renglones.filter((r) => r.marca).length;
      else if (b.tipo === "nota" && b.marca) n += 1;
    }
  }
  return n;
}

/** Las secciones sin los binarios, para que quepan en `pedido.json`. Las
 *  imágenes y el vector ya viajan en el PDF y en el adjunto `logo.svg`;
 *  duplicarlos en base64 reventaría el tope de peso. */
export function seccionesParaJson(secciones: readonly Seccion[]): Seccion[] {
  return secciones.map((s) => ({
    ...s,
    bloques: s.bloques.map((b) => {
      if (b.tipo === "imagen") return { ...b, dataUrl: "[imagen incrustada en el PDF]" };
      if (b.tipo === "fila-de-imagenes") {
        return {
          ...b,
          imagenes: b.imagenes.map((im) => ({ ...im, dataUrl: "[imagen incrustada en el PDF]" })),
        };
      }
      if (b.tipo === "vector") {
        return { ...b, svg: b.adjunto ? `adjunto:${b.adjunto}` : "[vector incrustado en el PDF]" };
      }
      return b;
    }),
  }));
}
