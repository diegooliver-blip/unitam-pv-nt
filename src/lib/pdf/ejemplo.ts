/* El pedido de referencia, con huecos a propósito.
 *
 * POR QUÉ VIVE EN `src/` Y NO EN LA PRUEBA. Porque lo usan DOS pruebas que
 * corren en mundos distintos: `evals/datos/reglas-pedido-pdf.ts` en Node y
 * `e2e/v36-pdf-descarga.spec.ts` dentro del navegador, empaquetado con esbuild.
 * Si cada una escribiera el suyo, las dos podrían pasar hablando de pedidos
 * distintos, que es la forma más cara de tener una suite verde y un defecto
 * vivo. Nada de `src/` lo importa, así que no entra en el paquete de la app.
 *
 * QUÉ TIENE DE PARTICULAR. Trae recorte de manga (gratis) y pedido Fast (dos cargos en $0),
 * arte del cliente que pasó por el compilador, una ficha con pendientes y una
 * evidencia sin simulador ni constancia NOM-151. Es un pedido que SÍ tiene
 * cosas que declarar: si el PDF sale sin marcas, el generador miente.
 *
 * Los datos de cliente, SKU y precio son de PRUEBA y no salen de
 * `datos-reales/`: este archivo no alimenta ninguna pantalla. */
import {
  calcularTotales,
  cargosDe,
  costoBordadoDe,
  importeDe,
  piezasDe,
  subtotalPrendasDe,
  type Opciones,
  type Partida,
} from "@/lib/calculo";
import { armarFicha } from "@/lib/ficha-logotipo";
import { SIN_CONSTANCIA, SIN_SIMULADOR } from "@/lib/evidencia-preview";
import type { ArteVectorial } from "@/lib/arte-vectorial";
import type { Cotizacion } from "@/lib/reno/cotizar";
import type { EntradaDelPdf } from "@/lib/pdf/entrada";

/* ── Un pedido de referencia, con huecos a propósito ──────────────────────
 *
 * Trae recorte de manga (cargo DEMO), bordado con arte del cliente, una ficha
 * con pendientes y una evidencia sin simulador ni constancia NOM-151. Es un
 * pedido que SÍ tiene cosas que declarar: si el PDF sale sin marcas, el
 * generador miente. */

export const SUCURSAL = "PRUEBAS";

const PARTIDAS: Partida[] = [
  {
    id: "p1",
    grupo: "g1",
    modelo: "PL-DRY",
    descripcion: "PLAYERA DRY ACTION CABALLERO",
    color: "ROJO",
    genero: "CABALLERO",
    material: "DRY ACTION",
    mangaBase: "Corta",
    lista: "MENUDEO",
    mc: false,
    express: true,
    costoCintas: 0,
    renglones: [
      {
        sku: "PL-DRY-ROJ-M",
        talla: "M",
        cantidad: 5,
        precio: 189.5,
        manga: "Original",
        recorte: false,
        elecciones: {
          "Frente izquierdo": {
            modo: "imagen",
            logo: "25377",
            logoNombre: "LOGO DEL CLIENTE",
            arteDelCliente: true,
            tamano: "chico",
            tipo: "Bordado dry action",
            texto: { texto: "", tipoLetra: "", color: "", hiloClave: "" } as never,
            nota: "Que quede un dedo arriba de la bolsa.",
            generado: true,
          },
        },
      },
      {
        sku: "PL-DRY-ROJ-XL",
        talla: "XL",
        cantidad: 3,
        precio: 205.9,
        manga: "Corta",
        recorte: true,
        elecciones: {},
      },
    ],
  },
];

const OPCIONES: Opciones = {
  surtirParcial: true,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: false,
};

/** Lo que habría devuelto `cotizar` en el servidor. El PDF NO recalcula nada:
 *  recibe esto y lo escribe. */
const COTIZACION: Cotizacion = {
  etiqueta: "el pedido",
  totales: calcularTotales(PARTIDAS, OPCIONES, SUCURSAL),
  partidas: PARTIDAS.map((p) => ({
    modelo: p.modelo,
    descripcion: p.descripcion,
    piezas: piezasDe(p),
    prendas: subtotalPrendasDe(p),
    bordados: costoBordadoDe(p),
    cargos: cargosDe(p),
    importe: importeDe(p, OPCIONES),
  })),
  fallas: [],
  preciosCorregidos: false,
};

/* El vector: un anillo con hueco y una barra. El anillo importa — si el PDF
 * rellenara con la regla nonzero en vez de even-odd, el hueco desaparecería y
 * nadie lo notaría hasta ver el papel. */
export const LOGO_SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="40mm" height="24mm" viewBox="0 0 40 24">` +
  `<g id="color-1" data-hex="#123c7a" data-hilo-clave="IRIS-2100" data-hilo-nombre="AZUL MARINO" data-origen="manual" data-area-mm2="180">` +
  `<path fill="#123c7a" fill-rule="evenodd" d="M 12 12 m -10 0 a 10 10 0 1 0 20 0 a 10 10 0 1 0 -20 0 Z M 12 12 m -5 0 a 5 5 0 1 0 10 0 a 5 5 0 1 0 -10 0 Z"/>` +
  `</g>` +
  `<g id="color-2" data-hex="#d4301a" data-hilo-clave="" data-hilo-nombre="" data-origen="sugerido" data-area-mm2="60">` +
  `<path fill="#d4301a" fill-rule="evenodd" d="M 26 6 L 38 6 L 38 18 L 26 18 Z"/>` +
  `</g></svg>`;

const ARTE: ArteVectorial = {
  sha256Original: "a".repeat(64),
  codigoLogotipo: "25377",
  pasos: {
    original: { ruta: "00-original.png", sha256: "b".repeat(64), ms: 12 },
    recorte: { ruta: "01-recorte.png", sha256: "c".repeat(64), ms: 30 },
    final: { ruta: "logo.svg", sha256: "d".repeat(64), ms: 410 },
  },
  deteccion: {
    caja: { x: 40, y: 30, w: 520, h: 310 },
    confianza: 0.86,
    confirmadaPorPersona: true,
    texto: "UNITAM",
    etiqueta: "logotipo sobre fondo claro",
    marcaTerceros: false,
  },
  geometria: "exacta",
  fondo: {
    decision: "quitado",
    propuesta: "quitar",
    razon: "El fondo es blanco liso y rodea al logotipo por los cuatro lados.",
    siguioPropuesta: true,
  },
  redibujo: "no-ofrecido",
  vector: {
    svg: LOGO_SVG,
    anchoMm: 40,
    altoMm: 24,
    nodos: 12,
    capas: [
      {
        id: "color-1",
        hex: "#123c7a",
        areaMm2: 180,
        hiloClave: "IRIS-2100",
        hiloNombre: "AZUL MARINO",
        origen: "manual",
        confianza: null,
      },
      {
        id: "color-2",
        hex: "#d4301a",
        areaMm2: 60,
        hiloClave: null,
        hiloNombre: null,
        origen: "sugerido",
        confianza: null,
      },
    ],
    derivados: { pdf: null, eps: null, planosPng: null, previewPng: null },
  },
  fidelidad: {
    texto: { estado: "no-concluyente", motivo: "El OCR del original salió con confianza baja." },
    iouPorColor: 0.94,
    perceptual: 0.96,
    veredicto: "fiel",
    motivo: "Los dos colores traslapan por encima del umbral y no se perdió ninguna forma.",
  },
  advertencias: [
    {
      codigo: "umbrales-sin-confirmar",
      severidad: "ambar",
      mensaje: "Estas advertencias se midieron con umbrales que todavía no confirma Bordado.",
    },
  ],
  lienzo: { posicion: "Frente izquierdo", maxAnchoMm: 80, maxAltoMm: 50, validado: false },
  correcciones: [],
  costoUsd: 0,
  msTotal: 452,
  version: "compilador-1",
};

const FICHA = armarFicha({
  codigo: "25377",
  tecnica: "Bordado dry action",
  imagen: { original: null, recortada: null, tolerancia: 12 },
  tamano: { nombre: "Chico", ancho: 4, alto: 2.4, clave: "LG001A" },
  posiciones: [
    {
      posicion: "Frente izquierdo",
      prenda: "PLAYERA DRY ACTION CABALLERO",
      grupo: "PLAYERAS",
      tipo: "PLAYERA",
      talla: "M",
      medidaFinal: { ancho: 4, alto: 2.4 },
      maximoAplicado: null,
      aro: 12,
      validada: false,
    },
  ],
  digitalizacion: { requerida: true, tamanoAmarrado: "Chico", enlazadaAlCobro: false },
});

const EVIDENCIA = {
  folioProvisional: "PRV-0001",
  sha256Preview: SIN_SIMULADOR,
  sha256Posicion: "e".repeat(64),
  sha256Params: "f".repeat(64),
  params: '{"formato":"params-firma-1"}',
  payload: `preview:${SIN_SIMULADOR}\nposicion:${"e".repeat(64)}\nparams:${"f".repeat(64)}\nhora:2026-09-23T17:00:00.000Z\nfolio:PRV-0001`,
  timestampCliente: "2026-09-23T17:00:00.000Z",
  hashCortoPosicion: "eeee…eeee",
  hashCortoParams: "ffff…ffff",
  avisos: [
    `Simulación sobre tela: no existe todavía, así que la huella del simulador dice "${SIN_SIMULADOR}".`,
    `Sello del servidor y constancia NOM-151: ${SIN_CONSTANCIA}.`,
  ],
};

export const PEDIDO_DE_EJEMPLO: EntradaDelPdf = {
  folio: "TAM-BO-000000000012345",
  emitidoEn: "2026-09-23T17:05:00.000Z",
  encabezado: {
    cliente: "CONSTRUCTORA DEL GOLFO SA DE CV",
    clienteClave: "C-00412",
    rfc: "CGO980416TY2",
    correo: "compras@ejemplo.mx",
    telefono: "8331234567",
    ordenCompra: "OC-2026-118",
    agente: "",
    sucursal: SUCURSAL,
    lista: "MENUDEO",
    condicionPago: "CONTADO",
    tipoDocumento: "BO",
    montoApartado: 0,
    registrado: true,
    regimenFiscal: "601",
    usoCfdi: "G03",
    tipoPersona: "MORAL",
  },
  partidas: PARTIDAS,
  opciones: OPCIONES,
  entrega: {
    tipo: "DOMICILIO",
    calle: "AV. HIDALGO",
    numExt: "4120",
    numInt: "",
    colonia: "SIERRA MORENA",
    codigoPostal: "89210",
    municipio: "TAMPICO",
    estado: "TAMAULIPAS",
    atencionA: "ING. RAMOS",
    telefono: "8331234567",
    paqueteria: "",
    fechaEntrega: "2026-10-02",
    fechaAceptada: false,
  },
  observaciones:
    "Una vez facturado el apartado no se aceptará ningún tipo de modificación, devolución o cancelación.",
  cotizacion: COTIZACION,
  params: {
    formato: "params-firma-1",
    bordados: [],
    cantidades: [],
    tela: { tipo: null, colorClave: null, colorHex: null, procedencia: "PENDIENTE" },
    total: {
      moneda: "MXN",
      subtotal: COTIZACION.totales.subtotal,
      tasaIva: COTIZACION.totales.tasaIva,
      iva: COTIZACION.totales.iva,
      total: COTIZACION.totales.total,
      origen: "calculado-en-la-tablet",
    },
  },
  logotipos: [{ ficha: FICHA, arte: ARTE }],
  evidencia: EVIDENCIA,
  consentimiento: {
    texto:
      "Acepto que el bordado se hará tal como lo vi en pantalla y con las cantidades revisadas.",
    version: "consentimiento-1",
    aceptadoEn: "2026-09-23T17:00:00.000Z",
  },
  firmaPng: null,
  trazoSvg: null,
  simulacion: null,
};

/* ── Un pedido con DOS logotipos distintos ────────────────────────────────
 *
 * PARA QUÉ EXISTE. Mientras el documento llevó `ficha` en singular, el cierre
 * mandaba la primera y las demás se perdían sin una sola marca. Ese defecto no
 * se ve con un pedido de un logotipo: hace falta uno de dos para que la prueba
 * pueda contar dos secciones, dos vectores adjuntos y dos listas de pendientes
 * separadas.
 *
 * EL SEGUNDO EMBLEMA ES DELIBERADAMENTE DISTINTO: otra técnica, otro tamaño,
 * otro vector y —esto es lo que importa— SIN código de catálogo, porque es el
 * arte que el cliente acaba de traer y todavía no tiene folio en el ERP. Así
 * la sección tiene que imprimir ese hueco en vez de inventarle un código. */

/** El vector del segundo logotipo: un rombo sólido, de una sola capa. Distinto
 *  del primero a propósito: si los dos fueran iguales, una prueba que confunda
 *  las dos secciones seguiría pasando. */
export const LOGO_SVG_2 =
  `<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="30mm" height="18mm" viewBox="0 0 30 18">` +
  `<g id="color-1" data-hex="#0e7a3c" data-hilo-clave="IRIS-2350" data-hilo-nombre="VERDE BANDERA" data-origen="manual" data-area-mm2="120">` +
  `<path fill="#0e7a3c" fill-rule="evenodd" d="M 15 2 L 28 9 L 15 16 L 2 9 Z"/>` +
  `</g></svg>`;

const ARTE_2: ArteVectorial = {
  sha256Original: "1".repeat(64),
  codigoLogotipo: null,
  pasos: {
    original: { ruta: "00-original.jpg", sha256: "2".repeat(64), ms: 18 },
    recorte: { ruta: "01-recorte.png", sha256: "3".repeat(64), ms: 41 },
    final: { ruta: "logo-2.svg", sha256: "4".repeat(64), ms: 380 },
  },
  deteccion: {
    caja: { x: 12, y: 8, w: 300, h: 180 },
    confianza: 0.61,
    confirmadaPorPersona: false,
    texto: null,
    etiqueta: "logotipo sobre playera oscura",
    marcaTerceros: true,
  },
  geometria: "aproximada",
  fondo: {
    decision: "conservado",
    propuesta: "quitar",
    razon: "El verde del fondo es parte del emblema de la obra y el cliente pidió conservarlo.",
    siguioPropuesta: false,
  },
  redibujo: "no-ofrecido",
  vector: {
    svg: LOGO_SVG_2,
    anchoMm: 30,
    altoMm: 18,
    nodos: 4,
    capas: [
      {
        id: "color-1",
        hex: "#0e7a3c",
        areaMm2: 120,
        hiloClave: "IRIS-2350",
        hiloNombre: "VERDE BANDERA",
        origen: "manual",
        confianza: null,
      },
    ],
    derivados: { pdf: null, eps: null, planosPng: null, previewPng: null },
  },
  fidelidad: {
    texto: { estado: "no-aplica" },
    iouPorColor: 0.81,
    perceptual: 0.88,
    veredicto: "revisar",
    motivo: "El contorno del rombo quedó por debajo del umbral de traslape en una esquina.",
  },
  advertencias: [],
  lienzo: { posicion: "Manga derecha", maxAnchoMm: 60, maxAltoMm: 40, validado: false },
  correcciones: [],
  costoUsd: 0,
  msTotal: 439,
  version: "compilador-1",
};

const FICHA_2 = armarFicha({
  codigo: null,
  tecnica: "Bordado clásico",
  imagen: { original: null, recortada: null, tolerancia: null },
  tamano: { nombre: "Mediano", ancho: 3, alto: 1.8, clave: null },
  posiciones: [
    {
      posicion: "Manga derecha",
      prenda: "PLAYERA DRY ACTION CABALLERO",
      grupo: "PLAYERAS",
      tipo: "PLAYERA",
      talla: "M",
      medidaFinal: { ancho: 3, alto: 1.8 },
      maximoAplicado: null,
      aro: 9,
      validada: false,
    },
  ],
  digitalizacion: { requerida: true, tamanoAmarrado: "Mediano", enlazadaAlCobro: false },
});

/** El mismo pedido, con los DOS emblemas. Se deriva del de referencia a
 *  propósito: lo único que cambia entre los dos es cuántos logotipos lleva, así
 *  que cualquier diferencia que encuentre una prueba sale de eso y de nada más. */
export const PEDIDO_DE_DOS_LOGOTIPOS: EntradaDelPdf = {
  ...PEDIDO_DE_EJEMPLO,
  folio: "TAM-BO-000000000012346",
  logotipos: [
    { ficha: FICHA, arte: ARTE },
    { ficha: FICHA_2, arte: ARTE_2 },
  ],
};

/** Un pedido sin bordado. No es un error: no hay logotipo que describir. La
 *  sección sigue saliendo, con una línea que lo dice, porque una sección que
 *  desaparece no se distingue de un generador que se comió una sección. */
export const PEDIDO_SIN_LOGOTIPO: EntradaDelPdf = {
  ...PEDIDO_DE_EJEMPLO,
  folio: "TAM-BO-000000000012347",
  logotipos: [],
};
