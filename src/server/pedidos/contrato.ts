import { MENSAJE_DIGITALIZACION_SOLA } from "@/lib/digitalizacion-suelta";
import { z } from "zod";

import { FUENTES_TEXTO } from "@/lib/bordado";
import { ContornoZ } from "@/lib/erp/pedido-pv/tipos";
import { LARGO_FOLIO } from "@/lib/folio";
import { LISTAS } from "@/lib/precios";

/* EL CONTRATO DE «LEVANTAR EL PEDIDO» · lo que la tablet puede mandar y lo que
 * el servidor contesta.
 *
 * LA REGLA QUE ORDENA TODO EL ARCHIVO: el cliente manda LO QUE SE PIDIÓ, nunca
 * lo que cuesta. No hay un solo campo de precio, importe de partida, subtotal,
 * IVA ni total calculado en la solicitud. Los objetos son `strictObject`: un
 * `precio` colado en un renglón no se ignora en silencio, se rechaza como
 * ENTRADA_INVALIDA, porque quien lo manda está intentando algo.
 *
 * Los ÚNICOS números de dinero que viajan de ida son dos, y los dos son hechos,
 * no cálculos:
 *  · `pagos[].importe` — lo que el cliente entregó en caja. El servidor no lo
 *    puede calcular: lo cuenta la cajera.
 *  · `totalMostrado` — el total que el cliente VIO Y FIRMÓ. No se usa para
 *    cobrar: se usa para comprobar que lo firmado es lo que el servidor cobra.
 *    Si difieren (precio alterado, catálogo que cambió entre la firma y el
 *    envío, dos versiones del motor) el pedido no se levanta:
 *    MONTO_DISTINTO_AL_FIRMADO.
 *
 * Este archivo es solo forma: sin I/O y sin reglas de negocio. Lo importan el
 * servidor (`levantar.ts`) y la tablet (`lib/pedido-solicitud.ts`, que arma la
 * solicitud), así que no puede tocar nada que solo exista en uno de los dos.
 */

/* ── Piezas ─────────────────────────────────────────────────────────────── */

const texto = (max: number) => z.string().max(max);
/** Una lista de precios REAL. `listaValida()` cae a MENUDEO ante un nombre
 *  desconocido —bien para pintar una pantalla, mal para cobrar—: aquí una
 *  lista inventada no entra. */
const lista = z.enum(LISTAS);
/* SÓLO LA FORMA de `pvcatsucursal.cve_sucursal` (2026-12-09). Hasta ese día se
 * exigía que estuviera en la lista estática de `datos-reales.ts`, que no trae
 * seis sucursales con serie de pedidos en el ERP (XALAPA2, GRANITE,
 * MXCOMPUESTOS, MEXICHEM, OUTLET, RYOBI): esas cuentas no podían levantar. Si
 * la sucursal existe y si la cuenta la tiene asignada lo decide el ERP
 * (`bridge/pedido-pv.ts`, `autorizar`). */
const sucursal = z
  .string()
  .min(1)
  .max(15)
  .regex(/^[A-Z0-9 _-]+$/, "la sucursal no tiene forma de clave del ERP");
/** La serie de pedidos de una sucursal del ERP (`pvcatsucursal.serie`). */
const serieDeSucursal = z.string().regex(/^[A-Z0-9-]{1,4}$/);
/** Un importe tecleado en caja: pesos, positivo, con tope de cordura. */
const importe = z.number().finite().positive().max(10_000_000);

export const CLAVES_FORMA_PAGO = ["EF", "TA", "TD", "CH", "CP", "TR", "CR"] as const;
export const TAMANOS = ["chico", "mediano", "grande"] as const;

/** Un bordado en una posición de un renglón. Parámetros, nunca precio. */
export const EsquemaBordado = z.strictObject({
  /** Clave de posición del catálogo (`linea+sublinea+clave`). Decide, por
   *  ejemplo, si un texto es de uno o de dos renglones. */
  posicion: texto(40).min(1),
  modo: z.enum(["imagen", "texto"]),
  /** Clave del logotipo en el NT; vacía para arte nuevo del cliente. */
  logo: texto(40),
  /** Nombre del logotipo o, para arte del cliente, un identificador estable
   *  del arte (`arte:<huella>`). LA IMAGEN NO VIAJA AQUÍ: pesa megas y el
   *  servidor no la necesita para cobrar. */
  logoNombre: texto(120),
  arteDelCliente: z.boolean(),
  tamano: z.enum(TAMANOS),
  /** Técnica: «Bordado dry action», «Bordado 3D», … */
  tipo: texto(60),
  /** v40 · técnica y tamaño con que se eligió la clave del catálogo: el
   *  servidor cobra el cambio de técnica igual que la tablet (regla D2). */
  origenDeLaClave: z.strictObject({ tipo: texto(60), tamano: z.enum(TAMANOS) }).optional(),
  /** 2026-11-04 · la medida real del logotipo (cm). El escalón COBRADO sale
   *  de aquí con la regla del NT (`escalonCobrado`, ManualMedidasEditor.cs:
   *  1828-1899), no de `tamano` (la tarjeta tocada). Opcional = compatible. */
  medidaCm: z
    .strictObject({
      anchoCm: z.number().finite().positive().max(200),
      altoCm: z.number().finite().positive().max(200),
    })
    .optional(),
  texto: z.strictObject({
    texto: texto(200),
    fuente: z.enum(FUENTES_TEXTO),
    colorHex: texto(9),
    altoLetraCm: z.number().finite().nonnegative().max(50),
    hiloClave: texto(40).nullable(),
    tipoLetra: texto(40).nullable(),
    /* Color y letra por renglón (textos-bordados.ts); opcional = compatible. */
    porRenglon: z
      .array(z.strictObject({ hiloClave: texto(40).nullable(), tipoLetra: texto(4).nullable() }))
      .max(3)
      .optional(),
    /* Un nombre distinto por pieza (bordado.ts; Diego, 2026-11-17): sólo los
     * de la talla del renglón. textos[i] = renglón i+1 de pvpednombre. */
    nombresPorPieza: z
      .array(
        z.strictObject({
          talla: texto(10),
          cantidad: z.number().int().positive().max(100000),
          textos: z.array(texto(200)).min(1).max(3),
        }),
      )
      .max(5000)
      .optional(),
    /* La clave elegida del texto (texto-reparto.ts); opcional = compatible. */
    clave: z.enum(["LG006A", "LG007A"]).optional(),
    /* D3 (texto-separacion.ts): lado y separación respecto al logotipo. */
    lado: z.enum(["arriba", "abajo"]).optional(),
    separacionCm: z.number().finite().min(0.5).max(10).optional(),
  }),
  /** Tap 4 de los seis intocables: el cliente ya vio este bordado. */
  generado: z.boolean(),
  nota: texto(500).optional(),
  /** El logotipo es de otra sucursal y se aceptó recodificar
   *  (AvisoDeRecodificacion.tsx, `Recodificar` de erp/recodificacion.ts).
   *  Viaja al SP v4 como `pedidoLogos[].recodificar` + `sucursalLogo`. */
  recodificar: z
    .strictObject({
      deSucursal: texto(15).min(1),
      cveLogo: texto(15).min(1),
      impreso: z.boolean().optional(),
      autorizaAlInstante: z.boolean().nullable().optional(),
      claveExistente: texto(15).nullable().optional(),
      /** En qué sucursal existe `claveExistente` (`Recodificar.claveExistenteEn`). */
      claveExistenteEn: texto(15).nullable().optional(),
      observacion: texto(500).optional(),
      porCambio: z.strictObject({ escala: z.boolean(), hilos: z.boolean() }).optional(),
      /** Opción B (2026-10-23): contorno re-recortado del original (`Recodificar.contorno`). */
      contorno: ContornoZ.optional(),
      /** Viene de «Comprar otra vez» (Diego, 2026-11-12, `Recodificar.deCompra`). */
      deCompra: z
        .strictObject({ serie: texto(10).min(1), folio: z.union([z.number(), texto(20).min(1)]) })
        .optional(),
    })
    .nullable()
    .optional(),
  /** De qué sucursal es el logotipo del catálogo, anotado al elegirlo
   *  (`Eleccion.logoDeSucursal`, 2026-12-09). No cambia ningún monto: con él
   *  el armado decide si hay que recodificar para la sucursal del pedido. */
  logoDeSucursal: z
    .strictObject({ clave: texto(15).min(1), sucursal: texto(15).min(1) })
    .nullable()
    .optional(),
  /** Combinación de hilos del logotipo (comentario 8, 2026-12-21;
   *  `combinaciones-de-hilo.ts`). No cambia ningún monto: sólo distingue el
   *  alta de cada combinación de un logotipo nuevo (`llaveDeLogo`). Ausente =
   *  la base, y el pedido viaja idéntico a antes. */
  combinacionId: texto(8).optional(),
});

/** LA DIGITALIZACIÓN COMO PRODUCTO (Diego, 2026-11-04,
 *  `lib/digitalizacion-suelta.ts`). Parámetros, nunca monto: el servidor la
 *  cobra con el mismo motor (`digitalizacion.ts`). Modo logo trae el logotipo
 *  como viaja un bordado (clave, o `arte:<huella>` del arte del cliente); modo
 *  pendiente no trae logotipo. Técnica, tamaño, medida y posición son lo
 *  PLANEADO: sólo contexto y llave del cobro, no se aplican a ninguna prenda. */
export const EsquemaDigitalizacionSuelta = z
  .strictObject({
    id: texto(40).min(1),
    modo: z.enum(["logo", "pendiente"]),
    logo: z
      .strictObject({
        logo: texto(40),
        logoNombre: texto(120),
        arteDelCliente: z.boolean(),
        descripcion: texto(60).optional(),
      })
      .optional(),
    tecnica: texto(60).min(1),
    tamano: z.enum(TAMANOS),
    medidaCm: z
      .strictObject({
        anchoCm: z.number().finite().positive().max(200),
        altoCm: z.number().finite().positive().max(200),
      })
      .optional(),
    posicionPlaneada: z.strictObject({ clave: texto(40), descripcion: texto(120) }).optional(),
    nota: texto(240).optional(),
    lista,
  })
  .refine(
    (d) =>
      d.modo === "pendiente"
        ? d.logo === undefined
        : d.logo !== undefined && (d.logo.arteDelCliente || d.logo.logo.trim() !== ""),
    "modo logo exige logotipo; modo pendiente no lleva logotipo",
  );
export type DigitalizacionSueltaSolicitada = z.infer<typeof EsquemaDigitalizacionSuelta>;

export const EsquemaRenglon = z
  .strictObject({
    sku: texto(20).min(1),
    talla: texto(10).min(1),
    cantidad: z.number().int().min(1).max(999), // = CANTIDAD_MAXIMA_DEL_CAMPO (estado-de-talla.ts)
    /** Piezas de tienda que eligió la colaboradora (`surtido.ts`, 2026-12-30). */
    deTienda: z.number().int().min(0).max(999).optional(),
    manga: z.enum(["Original", "Larga", "Corta"]),
    recorte: z.boolean(),
    /* El NT no tiene máximo de posiciones por prenda (`SIN_REGLA_EN_EL_NT`,
     * restricciones-posiciones.ts:115). El tope sólo protege al servidor: con 6
     * se rechazaba un pedido industrial real (camisa con 4 logotipos y 3 textos,
     * v46 1-dic, «bordados: too_big»). */
    bordados: z.array(EsquemaBordado).max(40),
  })
  .superRefine((r, ctx) => {
    /* C47 · UNA POSICIÓN, UN BORDADO (comentario 18, 2026-12-21). Dos bordados
     * con la misma posición en el mismo renglón se perdían en silencio al
     * volverse `Record` (`calcular.ts`, `Object.fromEntries`: gana el último).
     * Se rechaza con un mensaje de mostrador. */
    const vistas = new Set<string>();
    r.bordados.forEach((b, i) => {
      if (vistas.has(b.posicion))
        ctx.addIssue({
          code: "custom",
          path: ["bordados", i, "posicion"],
          message: `La posición ${b.posicion} de la talla ${r.talla} trae dos bordados: una posición lleva un solo bordado.`,
        });
      vistas.add(b.posicion);
    });
  });

export const EsquemaPartida = z.strictObject({
  /** Id de la partida en la tablet: amarra la evidencia de la firma a ella. */
  id: texto(40).min(1),
  /** Modelo (SKU de 13): con talla y lista decide el precio. */
  modelo: texto(20).min(1),
  descripcion: texto(200),
  color: texto(80),
  lista,
  /** v41 · lista del bordado de esta partida, si es otra que la de la prenda. */
  listaBordado: lista.optional(),
  express: z.boolean(),
  mc: z.boolean(),
  renglones: z.array(EsquemaRenglon).min(1).max(12),
});

export const EsquemaCliente = z.strictObject({
  /* Recortado: un espacio a los lados del nombre llegaba tal cual al pedido
   * (v73, caso 6). El alta al ERP ya lo recortaba (`alta-cliente.ts:49`). */
  nombre: texto(200).trim().min(2),
  clave: texto(20),
  registrado: z.boolean(),
  rfc: texto(13),
  regimenFiscal: texto(120),
  usoCfdi: texto(120),
  tipoPersona: texto(20),
  /** ¿Factura? null = no se preguntó (`facturaDe`, sat.ts). */
  factura: z.boolean().nullable().optional(),
  correo: texto(120),
  telefono: texto(20),
  ordenCompra: texto(40),
});

export const EsquemaEntrega = z.strictObject({
  tipo: z.enum(["TIENDA", "DOMICILIO"]),
  calle: texto(120),
  numExt: texto(20),
  numInt: texto(20),
  colonia: texto(120),
  codigoPostal: texto(5),
  municipio: texto(120),
  estado: texto(80),
  atencionA: texto(120),
  telefono: texto(20),
  /* pvpedobserv: @pCalle2 varchar(50), @pCelular varchar(20) (entrega-domicilio.ts). */
  calle2: texto(50).optional(),
  celular: texto(20).optional(),
  paqueteria: texto(60),
  fechaEntrega: z.union([z.literal(""), z.iso.date()]),
  fechaAceptada: z.boolean(),
});

export const EsquemaPago = z.strictObject({
  clave: z.enum(CLAVES_FORMA_PAGO),
  importe,
  referencia: texto(60),
  autorizacion: texto(60),
});

/* La huella del navegador. Una tablet que no pudo calcularla manda la marca
 * honesta «sin-huella-contexto-inseguro»: el pedido se levanta igual y el
 * documento lo dice; nunca se rechaza un pedido por esto (2026-11-27). */
const hex64 = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^(?:[0-9a-f]{64}|sin-huella-contexto-inseguro)$/, "huella sha-256 en hexadecimal");

/** Lo que prueba QUÉ se firmó. Las huellas, no las imágenes: la captura y el
 *  trazo viajan en el PDF del cliente y aquí se amarran por su sha-256. */
export const EsquemaFirma = z.strictObject({
  /** sha-256 del PNG del trazo. */
  sha256Trazo: hex64,
  /** sha-256 de la captura de la previsualización que el cliente tenía enfrente. */
  sha256Posicion: z.string().min(1).max(80),
  /** sha-256 de los parámetros del pedido en el instante de la firma. */
  sha256Params: z.string().min(1).max(80),
  sha256Preview: z.string().min(1).max(80),
  timestampCliente: z.iso.datetime({ offset: true }),
  folioProvisional: texto(40),
  consentimiento: z.strictObject({
    version: texto(40).min(1),
    aceptadoEn: z.iso.datetime({ offset: true }),
    /** sha-256 del texto exacto que se leyó. */
    sha256Texto: hex64,
  }),
});

export const EsquemaOpciones = z.strictObject({
  surtirParcial: z.boolean(),
  prendasDanadas: z.boolean(),
  todoMC: z.boolean(),
  ivaDesglosado: z.boolean(),
  incluirLogo: z.boolean(),
  incluirCinta: z.boolean(),
});

/* ── Avisos dados al cliente (v44 P7, 2026-11-30) ───────────────────────────
 * Lo que la colaboradora confirmó con «Ya se lo dije al cliente» en el estudio
 * (`src/lib/avisos-prenda/registro.ts`). No decide ningún monto: sólo viaja a
 * `pvpedobserv.observaciones` (armar.ts) y al PDF. */
export const EsquemaAvisoConfirmado = z.strictObject({
  aviso: z.strictObject({
    id: texto(200),
    donde: texto(80).optional(),
    lineaCliente: texto(600).nullable(),
    mensaje: texto(600),
  }),
  confirmacion: z.strictObject({
    avisoId: texto(200),
    quien: texto(120),
    cuando: texto(40),
  }),
});

/* ── La solicitud ───────────────────────────────────────────────────────── */

export const SolicitudLevantarPedido = z
  .strictObject({
    /** Versión de este contrato. Sube cuando cambie su forma. */
    version: z.literal(1),
    /** La llave de idempotencia: la misma llave devuelve el mismo folio. La
     *  tablet la genera al firmar y la reusa en cada reintento del MISMO pedido
     *  (`pedido-erp.tsx`, `confirmar`). */
    llaveIdempotencia: z.uuid(),
    /** Clave de la sucursal (decide serie del folio y tasa de IVA). */
    sucursal,
    /** La serie que el ERP le tiene a esa sucursal, como la trae la sesión
     *  (`sesion.sucursales[].serie`). Sólo se usa si la sucursal no está en la
     *  lista de la plataforma; sin ninguna de las dos el pedido no se levanta
     *  y se dice por qué: la serie no se inventa. */
    serieDeLaSucursal: serieDeSucursal.optional(),
    agente: texto(80),
    cliente: EsquemaCliente,
    /** Lista de precios del encabezado. Cada partida trae la suya. */
    lista,
    condicionPago: texto(40),
    tipoDocumento: texto(10),
    opciones: EsquemaOpciones,
    /** Desde el 2026-11-04 un pedido puede no llevar prendas si lleva al menos
     *  una digitalización suelta (refine abajo). */
    partidas: z.array(EsquemaPartida).max(40),
    /** La digitalización como producto (2026-11-04). Opcional = compatible. */
    digitalizaciones: z.array(EsquemaDigitalizacionSuelta).max(20).optional(),
    entrega: EsquemaEntrega,
    observaciones: texto(2000),
    /** v44 P7 · avisos por prenda confirmados al cliente. Opcional = compatible. */
    avisosConfirmados: z.array(EsquemaAvisoConfirmado).max(40).optional(),
    pagos: z.array(EsquemaPago).max(12),
    /** `null` cuando el pedido no lleva bordado: no hay diseño que firmar. */
    firma: EsquemaFirma.nullable(),
    /** El total que el cliente vio y firmó, en pesos. */
    totalMostrado: z.number().finite().nonnegative().max(100_000_000),
    /** Cronómetro de control (Diego, 2026-10-06): cuándo empezó a capturarse el
     *  pedido. El fin lo sella el servidor (`tiempos.ts`). No entra en la huella
     *  de idempotencia (`servicio.ts`). Opcional: no decide nada del pedido. */
    cronometro: z.strictObject({ inicio: z.iso.datetime() }).optional(),
  })
  .refine((s) => s.partidas.length > 0 || (s.digitalizaciones?.length ?? 0) > 0, {
    message: "el pedido no lleva prendas ni digitalizaciones",
    path: ["partidas"],
  })
  /* C41 (comentario 12 de sucursal, 2026-12-21): una digitalización sola no es
   * un pedido; nace como solicitud de logotipo (`solicitud-sin-pedido.ts`).
   * Con prendas, la digitalización sigue viajando como servicio del pedido. */
  .refine((s) => !(s.partidas.length === 0 && (s.digitalizaciones?.length ?? 0) > 0), {
    message: MENSAJE_DIGITALIZACION_SOLA,
    path: ["digitalizaciones"],
  });
export type SolicitudLevantarPedido = z.infer<typeof SolicitudLevantarPedido>;
export type BordadoSolicitado = z.infer<typeof EsquemaBordado>;
export type PartidaSolicitada = z.infer<typeof EsquemaPartida>;
export type PagoSolicitado = z.infer<typeof EsquemaPago>;

/* ── La respuesta ───────────────────────────────────────────────────────── */

export type MontosCalculados = {
  moneda: "MXN";
  subtotalPrendas: number;
  subtotalBordados: number;
  cargos: number;
  subtotal: number;
  tasaIva: number;
  iva: number;
  /** IVA a 4 decimales para `pvpedidos.iva` (`Totales.ivaNt`). Opcional: los
   *  registros guardados antes del 2026-10-08 no lo traen y `encabezado.ts`
   *  lo recalcula del subtotal. */
  ivaNt?: number;
  total: number;
  /** Lo mínimo que había que cobrar hoy (R26). */
  anticipoMinimo: number;
  /** Lo que se registró como apartado: la suma de los pagos. */
  apartado: number;
  quedaADeber: number;
  metodoPago: "PUE" | "PPD";
  /** Siempre «servidor»: estos montos no salieron de la tablet. */
  origen: "servidor";
};

/** Dónde quedó guardado el pedido. Viaja en CADA respuesta: un almacén que no
 *  dura no se comporta como si durara (misma regla que el relevo del QR). */
export type EstadoDelAlmacen = {
  durable: boolean;
  motivo: string | null;
};

export type PedidoLevantado = {
  ok: true;
  folio: string;
  serie: string;
  /** true cuando la llave ya se había usado y esto es el mismo pedido de antes. */
  repetido: boolean;
  montos: MontosCalculados;
  /** Lo que no impide levantar pero hay que decir (sucursal PRUEBAS, crédito
   *  sin validar, almacén no durable, …). */
  avisos: string[];
  almacen: EstadoDelAlmacen;
  levantadoEn: string;
};

/* ── Los errores, con código ─────────────────────────────────────────────
 *
 * DOS ORÍGENES, UNA SOLA UNIÓN PARA LA PANTALLA.
 *
 *  · Los de NEGOCIO (MONTO_DISTINTO_AL_FIRMADO, BLOQUEADO, DUPLICADO) son un
 *    VALOR de la respuesta, no una excepción: el pedido se revisó y no pasó, y
 *    la tablet tiene que poder decir por qué.
 *  · Los de PLATAFORMA (ENTRADA_INVALIDA, INTERNO) los lanza la capa común
 *    (`server/plataforma/errores.ts`): `validarCon` convierte el fallo de zod
 *    en ENTRADA_INVALIDA con la ruta de cada campo —sin los valores—, y el
 *    middleware (`plataforma/contexto.ts`) tapa cualquier excepción como
 *    INTERNO con su número de referencia. Viajan en `Error.message` y la
 *    tablet los desarma con `leerError` (ver `lib/pedido-solicitud.ts`).
 *  · SIN_CONEXION no lo produce el servidor: es la tablet diciendo que no
 *    llegó a él. El pedido NO se levanta sin servidor —el ERP tampoco da folio
 *    sin su base: ver `levantar.ts`—. */

export type ErrorLevantar =
  | { codigo: "ENTRADA_INVALIDA"; mensaje: string; campos: string[]; referencia: string | null }
  | {
      codigo: "MONTO_DISTINTO_AL_FIRMADO";
      mensaje: string;
      firmado: number;
      calculado: number;
    }
  | { codigo: "BLOQUEADO"; mensaje: string; motivos: string[] }
  | { codigo: "DUPLICADO"; mensaje: string; folio: string | null }
  | { codigo: "INTERNO"; mensaje: string; referencia: string | null }
  | { codigo: "SIN_CONEXION"; mensaje: string };

export type CodigoDeError = ErrorLevantar["codigo"];

export type RespuestaLevantarPedido = PedidoLevantado | { ok: false; error: ErrorLevantar };

/** Lo que se le dice a quien atiende, por código. Cada texto dice QUÉ PASÓ y
 *  QUÉ HACER, y ninguno culpa al cliente de algo que no hizo. */
export const QUE_HACER: Record<CodigoDeError, string> = {
  ENTRADA_INVALIDA:
    "El pedido llegó al servidor con datos que no se pueden leer. No se levantó. Revisa lo capturado y vuelve a intentar; si se repite, avisa a sistemas con el número de referencia.",
  MONTO_DISTINTO_AL_FIRMADO:
    "El total que firmó el cliente no es el que calcula el servidor. No se levantó: revisa el desglose con el cliente y que firme otra vez.",
  BLOQUEADO: "El servidor revisó el pedido y todavía le falta algo. No se levantó.",
  DUPLICADO:
    "Esta firma ya levantó un pedido distinto. No se levantó otra vez: si el pedido cambió, que el cliente firme de nuevo.",
  INTERNO:
    "El servidor no pudo guardar el pedido. No se levantó y no hay folio: no entregues comprobante. Vuelve a intentar en un momento.",
  SIN_CONEXION:
    "No hay conexión con el servidor. El pedido NO se levantó y no tiene folio: no entregues comprobante ni cobres otra vez. Queda guardado en esta tablet; vuelve a tocar «Levantar el pedido» cuando regrese la red.",
};

/** El largo del folio del ERP: serie + número, 17 caracteres en total. */
export const LARGO_DEL_FOLIO = LARGO_FOLIO;
