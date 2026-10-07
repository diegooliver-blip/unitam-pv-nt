import sharp from "sharp";
import {
  armarAltaDelLogotipo,
  entradaDesdeEleccion,
  entradaDesdeResultado,
  qgeneraDe,
  xmlDeHilos,
  hilosSinCveColor,
  type ContextoDelAlta,
  cmDelErp,
  conUsuarioEnContorno,
} from "@/lib/alta-nt/armar";
import {
  CONTRATO_DEL_ALTA,
  conValor,
  esPendiente,
  leerCabecera,
  nombreDelArchivo,
  validarAlta,
  type AltaDeLogotipoNT,
  type ImagenDelAlta,
} from "@/lib/alta-nt/contrato";
import {
  altaDelServidor,
  contornoDelXml,
  EntradaDeAlta,
  reglasDelServidor,
} from "@/lib/alta-nt/entrada";
import {
  cabeceraDeAutorizacion,
  MENSAJE_NO_CONECTADO,
  PuertoHttp,
  PuertoSimulado,
  payloadDelAlta,
} from "@/lib/alta-nt/puerto";
import { SE_PUEDE_EMPAREJAR } from "@/lib/catalogo-hilos";
import { agregarHilo, hilosParaElNt, quitarHilo } from "@/lib/hilos-mapa";
import type { Fidelidad } from "@/lib/arte-vectorial";
import { imagenDesdeElVector, type CodificarJpg } from "@/lib/alta-nt/imagen";
import { ELECCION_INICIAL, type Eleccion } from "@/lib/calculo";
import {
  CALIDAD_JPEG,
  FONDO_AL_APLANAR,
  LADO_DEL_ARCHIVO_DEL_ERP,
  medidaParaElErp,
} from "@/lib/formato-para-el-erp";
import { LARGOS } from "@/lib/logo-alta";
import type { Hilo, Punto, Segmento } from "@/lib/logo-compilador";
import type { Resultado } from "@/lib/logo-imagen";
import { fueRechazado, simularAlta, type BaseSimulada } from "@/lib/nt-simulacro";

/* EL ALTA PARA EL NT · un contrato, un armador, dos caminos que convergen.
 *
 * Prueba `src/lib/alta-nt/`: que cada campo respete su tipo y su largo del
 * T-SQL (`contrato-logotipo-nt.md` §2), que el JPG sea JPG opaco de 350 px de
 * lado mayor, que /logotipo y el pedido den LA MISMA alta del mismo arte, que
 * lo pendiente nunca llegue relleno y que el cliente mostrador se rechace. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* ── El mismo arte, dicho de las dos maneras ─────────────────────────────── */

const vertices: Punto[] = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 80 },
  { x: 0, y: 80 },
];
const segmentos: Segmento[] = vertices.map((ini, i) => ({ ini, fin: vertices[(i + 1) % 4]! }));
const hilos: Hilo[] = [
  { clave: "1018", nombre: "Rojo", rgb: "rgb(200, 20, 20)" },
  { clave: "1002", nombre: "Blanco", rgb: "rgb(250, 250, 250)" },
];

/** Un JPG real, hecho como lo hace `aArchivoDelErp`: aplanado sobre blanco,
 *  reducido a 350 sin ampliar, calidad 0.92. */
async function jpgDesde(ancho: number, alto: number, lado?: number): Promise<ImagenDelAlta> {
  const png = await sharp({
    create: {
      width: ancho,
      height: alto,
      channels: 4,
      background: { r: 200, g: 20, b: 20, alpha: 0.5 },
    },
  })
    .png()
    .toBuffer();
  const m = lado
    ? { ancho: lado, alto: Math.round((alto * lado) / ancho) }
    : medidaParaElErp(ancho, alto);
  const jpg = await sharp(png)
    .flatten({ background: FONDO_AL_APLANAR })
    .resize(m.ancho, m.alto)
    .jpeg({ quality: Math.round(CALIDAD_JPEG * 100) })
    .toBuffer();
  return {
    mime: "image/jpeg",
    base64: jpg.toString("base64"),
    anchoPx: m.ancho,
    altoPx: m.alto,
    origen: { anchoPx: ancho, altoPx: alto },
  };
}

const imagen = await jpgDesde(800, 640);

const resultado = {
  original: "data:image/png;base64,AAAA",
  tipo: 1,
  descripcion: "MANTENIMIENTO Y MONTAJE",
  lista: null,
  vertices,
  segmentos,
  anchoCm: 4,
  altoCm: 3,
  idTamano: 4,
  hilos,
  confianza: 0.9,
  dudas: [],
  bitacora: [],
  encargos: null,
  ajustado: null,
  verticesTrazados: vertices,
  encaje: null,
  bordado: null,
  aro: 5.5,
  reparos: [],
  claveTamano: null,
  opcionTamano: null,
  preAnalisis: null,
} as unknown as Resultado;

const eleccion: Eleccion = {
  ...ELECCION_INICIAL,
  logo: "ARTE-CLIENTE",
  logoNombre: "data:image/png;base64,AAAA",
  arteDelCliente: true,
  tipo: "Bordado",
  arte: {
    aro: 5.5,
    anchoCm: 4,
    altoCm: 3,
    vertices,
    segmentos,
    claveTamano: "",
    confianza: 0.9,
    anchoPx: 800,
    altoPx: 640,
  },
  mapaHilos: {
    confirmado: true,
    catalogoDemo: !SE_PUEDE_EMPAREJAR,
    areas: hilos.map((h, i) => ({
      id: `area-${i + 1}`,
      color: { r: 0, g: 0, b: 0 },
      poblacion: 0.5,
      hiloClave: h.clave,
      hiloNombre: h.nombre,
      hiloRgb: h.rgb,
      origen: "sugerido" as const,
      confianza: null,
      deltaE: null,
    })),
  },
};

const ctx: ContextoDelAlta = {
  cliente: { clave: "C01234", esMostrador: false },
  sucursal: "PRUEBAS",
  usuario: "MOSTRADOR",
  imagen,
  descripcion: "MANTENIMIENTO Y MONTAJE",
};

const desdeLogotipo = armarAltaDelLogotipo(
  entradaDesdeResultado(resultado, { ...ctx, tecnica: "Bordado" }),
);
const desdePedido = armarAltaDelLogotipo(entradaDesdeEleccion(eleccion, { ...ctx, tipo: 1 }));

console.log("\n— Los dos caminos convergen —");
comprobar(
  "el mismo arte da la MISMA alta desde /logotipo y desde el pedido",
  JSON.stringify(desdeLogotipo) === JSON.stringify(desdePedido),
);
comprobar(
  "y la misma llave de idempotencia",
  desdeLogotipo.contexto.idempotencia === desdePedido.contexto.idempotencia &&
    /^[0-9a-f]{16}$/.test(desdeLogotipo.contexto.idempotencia),
);
comprobar(
  "armar es determinista: dos veces, lo mismo",
  JSON.stringify(
    armarAltaDelLogotipo(entradaDesdeResultado(resultado, { ...ctx, tecnica: "Bordado" })),
  ) === JSON.stringify(desdeLogotipo),
);
const otraImagen = await jpgDesde(700, 640);
comprobar(
  "otra imagen, otra llave",
  armarAltaDelLogotipo(
    entradaDesdeResultado(resultado, { ...ctx, tecnica: "Bordado", imagen: otraImagen }),
  ).contexto.idempotencia !== desdeLogotipo.contexto.idempotencia,
);
const conClave = armarAltaDelLogotipo(
  entradaDesdeEleccion(
    { ...eleccion, arte: { ...eleccion.arte!, claveTamano: "LGX" } },
    { ...ctx, tipo: 1 },
  ),
);
comprobar(
  "una clave de tamaño ya elegida se respeta tal cual",
  !esPendiente(conClave.parametros.cvetamano) && conClave.parametros.cvetamano.valor === "LGX",
);
comprobar(
  "y sin clave elegida, el armador la resuelve con clave-tamano.ts o la deja pendiente con su motivo",
  esPendiente(desdeLogotipo.parametros.cvetamano)
    ? desdeLogotipo.parametros.cvetamano.motivo.length > 0
    : desdeLogotipo.parametros.cvetamano.valor.length > 0,
);

console.log("\n— Cada campo, contra su tipo y su largo del T-SQL —");
const nombres = CONTRATO_DEL_ALTA.map((r) => r.campo);
comprobar("el contrato tiene los 25 parámetros de Spu_SolLogInsertaNvoLog", nombres.length === 25);
comprobar(
  "y el alta trae exactamente esos 25, ni uno más",
  JSON.stringify(Object.keys(desdeLogotipo.parametros).sort()) ===
    JSON.stringify([...nombres].sort()),
);
comprobar(
  "numerados 1..25 en el orden del contrato",
  CONTRATO_DEL_ALTA.every((r, i) => r.n === i + 1),
);
const largoDe = (c: string) => {
  const r = CONTRATO_DEL_ALTA.find((x) => x.campo === c)!;
  return r.sql.tipo === "varchar" ? r.sql.largo : null;
};
const esperados: Record<string, number> = {
  descripcion: 60,
  cve_cte: 15,
  cve_sucursal: 15,
  tipologo: 50,
  tamano: 80,
  agente: 15,
  ancho: 15,
  alto: 15,
  cve_tipotela: 16,
  art: 17,
  num_hilos: 2,
  qgenera: 15,
  observacion: 8000,
  cvetamano: 15,
  cve_logotipo: 15,
  tipo: 1,
  correo: 100,
  duplica: 15,
  colorRibete: 8,
};
for (const [c, n] of Object.entries(esperados)) {
  comprobar(`${c} es varchar(${n})`, largoDe(c) === n);
}
comprobar(
  "tieneImagen int, celular numeric(18,0), opcionTamano int nulo, idTipoVinil tinyint, los dos XML",
  JSON.stringify(
    ["tieneImagen", "celular", "opcionTamano", "idTipoVinil", "xmlPosiciones", "xmlContorno"].map(
      (c) => CONTRATO_DEL_ALTA.find((r) => r.campo === c)!.sql,
    ),
  ) ===
    JSON.stringify([
      { tipo: "int" },
      { tipo: "numeric", precision: 18, escala: 0 },
      { tipo: "int", nulo: true },
      { tipo: "tinyint" },
      { tipo: "xml" },
      { tipo: "xml" },
    ]),
);
comprobar(
  "los largos del contrato y los de logo-alta.ts no se separan",
  Object.entries(LARGOS).every(([k, n]) => largoDe(k === "Observacion" ? "observacion" : k) === n),
);
comprobar(
  "cve_logotipo es de SALIDA y viaja en null: la clave la genera el servidor",
  desdeLogotipo.parametros.cve_logotipo === null &&
    CONTRATO_DEL_ALTA.find((r) => r.campo === "cve_logotipo")!.direccion === "salida",
);
comprobar(
  "ancho y alto con UN decimal, truncado como el ERP (Truncate(x, 1)), como texto",
  !esPendiente(desdeLogotipo.parametros.ancho) &&
    desdeLogotipo.parametros.ancho.valor === "4.0" &&
    !esPendiente(desdeLogotipo.parametros.alto) &&
    desdeLogotipo.parametros.alto.valor === "3.0",
);
comprobar("12.96 cm viaja como 12.9, nunca 13.0", cmDelErp(12.96) === "12.9");
comprobar("6.89 cm viaja como 6.8", cmDelErp(6.89) === "6.8");
comprobar(
  "el servidor pone el usuario de sesión en el Usuario del contorno",
  conUsuarioEnContorno(
    '<Partidas><Partida Usuario="agente x"/><Partida Usuario=""/></Partidas>',
    "u1",
  ) === '<Partidas><Partida Usuario="u1"/><Partida Usuario="u1"/></Partidas>',
);
comprobar(
  "num_hilos es el CONTEO",
  !esPendiente(desdeLogotipo.parametros.num_hilos) &&
    desdeLogotipo.parametros.num_hilos.valor === "2",
);
comprobar(
  "tipo es la constante N",
  !esPendiente(desdeLogotipo.parametros.tipo) && desdeLogotipo.parametros.tipo.valor === "N",
);
comprobar(
  "el contorno viaja como Partidas con puntos",
  !esPendiente(desdeLogotipo.parametros.xmlContorno) &&
    (desdeLogotipo.parametros.xmlContorno.valor.match(/<Partida /g) ?? []).length === 4,
);
/* ClaveHilo es el cve_color INTERNO de pvcatcolor, no la IRIS: el SP lo mete
 * como VARCHAR(2) en pvcatlogohil.cve_color (Spu_SolLogInsertaHilos.sql:19-21)
 * y el reporte lo cruza con pvcatcolor.cve_color (spu_ImpresionLogotipos_Rpt
 * .sql:148). Volcado 2026-10-02: IRIS 1018 = cve_color 17 (ROJO 1018), IRIS
 * 1002 = cve_color 24 (ROSA 1002). Mandar «1018» se truncaba a «10». */
comprobar(
  "los hilos como <Hilos><Hilo ClaveHilo NumeroHilo/></Hilos>, con el cve_color del ERP",
  xmlDeHilos(hilos) ===
    '<Hilos><Hilo ClaveHilo="17" NumeroHilo="1" /><Hilo ClaveHilo="24" NumeroHilo="2" /></Hilos>',
  xmlDeHilos(hilos),
);
comprobar(
  "ninguna ClaveHilo pasa de 2 caracteres (VARCHAR(2) del SP)",
  [...xmlDeHilos(hilos).matchAll(/ClaveHilo="([^"]*)"/g)].every((m) => m[1]!.length <= 2),
);
/* 1243 está en la carta IRIS pero no en el volcado de pvcatcolor. */
const sinCve = [{ ...hilos[0]!, clave: "1243" }];
comprobar("un hilo sin cve_color se detecta", hilosSinCveColor(sinCve).join() === "1243");

/* EL ALTA SALE DEL MAPA, no del compilador. /logotipo corre el compilador con
 * `catalogoHilos: []`: sus `r.hilos` llegan vacíos o distintos de lo que la
 * colaboradora asignó. Con mapa, mandan los hilos del mapa (`hilosParaElNt`):
 * orden = NumeroHilo, ClaveHilo = cve_color (no la IRIS). */
{
  const mapa = agregarHilo(
    {
      confirmado: true,
      catalogoDemo: false,
      areas: [
        { ...eleccion.mapaHilos!.areas[1]!, id: "area-1" }, // 1002 primero
        { ...eleccion.mapaHilos!.areas[0]!, id: "area-2" }, // 1018
        { ...eleccion.mapaHilos!.areas[1]!, id: "area-3" }, // 1002 repetido
      ],
    },
    { clave: "1243", nombre: "Agregado", rgb: "" },
  );
  const sinHilosDelCompilador = { ...resultado, hilos: [] } as Resultado;
  const conMapa = armarAltaDelLogotipo(
    entradaDesdeResultado(sinHilosDelCompilador, { ...ctx, tecnica: "Bordado" }, mapa),
  );
  comprobar(
    "con mapa, el alta de /logotipo lleva los hilos del mapa aunque el compilador no traiga ninguno",
    conMapa.hilos.cuantos === 3 && conMapa.hilos.claves.join() === "1002,1018,1243",
    conMapa.hilos.claves.join(),
  );
  const xml = esPendiente(conMapa.hilos.xml)
    ? (conMapa.hilos.xml.candidato ?? "")
    : conMapa.hilos.xml.valor;
  comprobar(
    "en el orden del mapa (NumeroHilo) y con cve_color, no IRIS",
    xml.startsWith(
      '<Hilos><Hilo ClaveHilo="24" NumeroHilo="1" /><Hilo ClaveHilo="17" NumeroHilo="2" />',
    ),
    xml,
  );
  comprobar(
    "y el hilo sin cve_color (1243) deja el XML pendiente, no relleno",
    esPendiente(conMapa.hilos.xml) && /1243/.test(conMapa.hilos.xml.motivo),
  );
  const soloDosDelMapa = quitarHilo(mapa, "1243");
  const limpio = armarAltaDelLogotipo(
    entradaDesdeResultado(sinHilosDelCompilador, { ...ctx, tecnica: "Bordado" }, soloDosDelMapa),
  );
  comprobar(
    "quitado el agregado, sale el XML exacto del mapa",
    !esPendiente(limpio.hilos.xml) &&
      limpio.hilos.xml.valor ===
        '<Hilos><Hilo ClaveHilo="24" NumeroHilo="1" /><Hilo ClaveHilo="17" NumeroHilo="2" /></Hilos>',
  );
  const nt = hilosParaElNt(mapa);
  comprobar(
    "las claves del alta son las de hilosParaElNt, en su num",
    nt.map((h) => h.clave).join() === conMapa.hilos.claves.join() &&
      nt.map((h) => h.num).join() === "1,2,3" &&
      nt[0]!.cveColor === "24",
  );
  comprobar(
    "sin mapa, sigue el comportamiento de antes (r.hilos)",
    armarAltaDelLogotipo(
      entradaDesdeResultado(resultado, { ...ctx, tecnica: "Bordado" }, null),
    ).hilos.claves.join() === "1018,1002",
  );
  comprobar(
    "el pedido (entradaDesdeEleccion) usa el mismo camino: mismas claves que hilosParaElNt",
    armarAltaDelLogotipo(
      entradaDesdeEleccion({ ...eleccion, mapaHilos: mapa }, { ...ctx, tipo: 1 }),
    ).hilos.claves.join() === "1002,1018,1243",
  );
}

const v0 = validarAlta(desdeLogotipo);
comprobar(
  "un alta bien armada no trae errores",
  v0.errores.length === 0,
  JSON.stringify(v0.errores),
);

const con = (f: (a: AltaDeLogotipoNT) => void): AltaDeLogotipoNT => {
  const a = structuredClone(desdeLogotipo);
  f(a);
  return a;
};
const errores = (a: AltaDeLogotipoNT) => validarAlta(a).errores;

comprobar(
  "61 caracteres de descripción desbordan varchar(60)",
  errores(con((a) => (a.parametros.descripcion = conValor("X".repeat(61))))).some(
    (e) => e.tipo === "desborda" && e.campo === "descripcion" && e.largo === 60 && e.tiene === 61,
  ),
);
comprobar(
  "60 caben",
  !errores(con((a) => (a.parametros.descripcion = conValor("X".repeat(60))))).some(
    (e) => e.tipo === "desborda",
  ),
);
comprobar(
  "una observación de 8001 desborda varchar(8000)",
  errores(con((a) => (a.parametros.observacion = conValor("o".repeat(8001))))).some(
    (e) => e.tipo === "desborda" && e.campo === "observacion",
  ),
);
const cien = Array.from({ length: 100 }, (_, i) => ({ clave: `H${i}`, nombre: "", rgb: "" }));
comprobar(
  "100 hilos no caben en num_hilos varchar(2): lo dice el armador, no lo trunca",
  errores(
    armarAltaDelLogotipo(
      entradaDesdeResultado({ ...resultado, hilos: cien }, { ...ctx, tecnica: "Bordado" }),
    ),
  ).some((e) => e.tipo === "desborda" && e.campo === "num_hilos"),
);
comprobar(
  "una clave de sucursal de 16 desborda varchar(15)",
  errores(con((a) => (a.parametros.cve_sucursal = conValor("S".repeat(16))))).some(
    (e) => e.tipo === "desborda" && e.campo === "cve_sucursal",
  ),
);
comprobar(
  "celular fuera de numeric(18,0) es error de tipo",
  errores(con((a) => (a.parametros.celular = conValor(1e19)))).some(
    (e) => e.tipo === "tipo-sql" && e.campo === "celular",
  ),
);
comprobar(
  "idTipoVinil 256 no cabe en tinyint",
  errores(con((a) => (a.parametros.idTipoVinil = conValor(256)))).some(
    (e) => e.tipo === "tipo-sql" && e.campo === "idTipoVinil",
  ),
);
comprobar(
  "opcionTamano acepta null",
  !errores(con((a) => (a.parametros.opcionTamano = conValor(null)))).some(
    (e) => e.campo === "opcionTamano",
  ),
);
comprobar(
  "mandar una cve_logotipo es error: es de salida",
  errores(
    con(
      (a) =>
        ((a.parametros as unknown as Record<string, unknown>)["cve_logotipo"] = conValor("25377")),
    ),
  ).some((e) => e.campo === "cve_logotipo"),
);
comprobar(
  "sin descripción falta, y no se repite como regla del ERP",
  (() => {
    const es = errores(
      armarAltaDelLogotipo(entradaDesdeEleccion(eleccion, { ...ctx, tipo: 1, descripcion: "" })),
    );
    return (
      es.some((e) => e.tipo === "falta" && e.campo === "descripcion") &&
      !es.some((e) => e.tipo === "regla-erp" && e.id === "sin-nombre")
    );
  })(),
);
comprobar(
  "sin cliente falta cve_cte",
  errores(
    armarAltaDelLogotipo(
      entradaDesdeEleccion(eleccion, {
        ...ctx,
        tipo: 1,
        cliente: { clave: "", esMostrador: false },
      }),
    ),
  ).some((e) => e.tipo === "falta" && e.campo === "cve_cte"),
);
comprobar(
  "sin contorno no pasa",
  errores(
    armarAltaDelLogotipo(
      entradaDesdeEleccion(
        { ...eleccion, arte: { ...eleccion.arte!, segmentos: [] } },
        { ...ctx, tipo: 1 },
      ),
    ),
  ).some((e) => e.campo === "xmlContorno"),
);
comprobar(
  "sin hilos no pasa en bordado, sí en vinil",
  errores(
    armarAltaDelLogotipo(
      entradaDesdeEleccion({ ...eleccion, mapaHilos: null }, { ...ctx, tipo: 1 }),
    ),
  ).some((e) => e.tipo === "hilos") &&
    !errores(
      armarAltaDelLogotipo(
        entradaDesdeEleccion({ ...eleccion, mapaHilos: null }, { ...ctx, tipo: 8 }),
      ),
    ).some((e) => e.tipo === "hilos"),
);
comprobar(
  "las reglas del ERP corren: un aro que no existe bloquea",
  errores(
    armarAltaDelLogotipo(
      entradaDesdeResultado({ ...resultado, aro: 9 }, { ...ctx, tecnica: "Bordado" }),
    ),
  ).some((e) => e.tipo === "regla-erp" && e.id === "aro-desconocido"),
);

console.log("\n— El cliente mostrador no puede ser titular —");
const mostrador = armarAltaDelLogotipo(
  entradaDesdeEleccion(eleccion, {
    ...ctx,
    tipo: 1,
    cliente: { clave: "MOSTR01", esMostrador: true },
  }),
);
comprobar(
  "se rechaza con su frase",
  errores(mostrador).some((e) => e.tipo === "cliente-mostrador" && /mostrador/i.test(e.que)),
);
comprobar(
  "y el puerto simulado lo rechaza, sin payload",
  (await new PuertoSimulado().alta(mostrador)).estado === "rechazado",
);

console.log("\n— La imagen: JPG, opaca, 350 de lado mayor —");
const cab = leerCabecera(Buffer.from(imagen.base64, "base64"));
comprobar("el tipo es image/jpeg", imagen.mime === "image/jpeg");
comprobar(
  "los bytes son JPEG y opacos (3 canales, sin alfa)",
  cab.formato === "jpeg" && cab.componentes === 3,
);
comprobar(
  `de 800 × 640 queda en ${LADO_DEL_ARCHIVO_DEL_ERP} × 280`,
  cab.formato === "jpeg" && cab.ancho === 350 && cab.alto === 280,
);
comprobar("y pasa la validación", !v0.errores.some((e) => e.campo === "imagen"));
const chica = await jpgDesde(200, 100);
comprobar(
  "un arte de 200 px se queda en 200: nunca se amplía, y pasa",
  chica.anchoPx === 200 &&
    !errores(
      armarAltaDelLogotipo(
        entradaDesdeResultado(resultado, { ...ctx, tecnica: "Bordado", imagen: chica }),
      ),
    ).some((e) => e.campo === "imagen"),
);
const grande = await jpgDesde(800, 640, 400);
comprobar(
  "un JPG de 400 de lado mayor se rechaza",
  errores(
    armarAltaDelLogotipo(
      entradaDesdeResultado(resultado, { ...ctx, tecnica: "Bordado", imagen: grande }),
    ),
  ).some((e) => e.tipo === "imagen-lado"),
);
const ampliada = await jpgDesde(200, 100, 350);
comprobar(
  "y uno ampliado de 200 a 350 también: no era lo que tenía que salir",
  errores(
    armarAltaDelLogotipo(
      entradaDesdeResultado(resultado, { ...ctx, tecnica: "Bordado", imagen: ampliada }),
    ),
  ).some((e) => e.tipo === "imagen-lado"),
);
const pngConAlfa = await sharp({
  create: { width: 350, height: 280, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
})
  .png()
  .toBuffer();
const comoPng: ImagenDelAlta = {
  ...imagen,
  base64: pngConAlfa.toString("base64"),
};
const esPng = errores(
  armarAltaDelLogotipo(
    entradaDesdeResultado(resultado, { ...ctx, tecnica: "Bordado", imagen: comoPng }),
  ),
);
comprobar(
  "un PNG con la etiqueta de JPG se detecta por sus bytes",
  esPng.some((e) => e.tipo === "imagen-no-jpg"),
);
comprobar(
  "y su transparencia también",
  esPng.some((e) => e.tipo === "imagen-transparente"),
);
comprobar(
  "sin imagen, falta: el NT confirma la transacción con ella",
  errores(
    armarAltaDelLogotipo(
      entradaDesdeResultado(resultado, { ...ctx, tecnica: "Bordado", imagen: null }),
    ),
  ).some((e) => e.tipo === "falta" && e.campo === "imagen"),
);
comprobar(
  "el archivo se llama {cve_sucursal}\\{cve_logo}.jpg cuando el servidor da la clave",
  nombreDelArchivo(desdeLogotipo, "25377") === "PRUEBAS\\25377.jpg",
);
comprobar(
  "el formulario de la imagen: Sucursal, y NombreLogo en null hasta que haya clave",
  desdeLogotipo.formularioDeImagen.Sucursal === "PRUEBAS" &&
    desdeLogotipo.formularioDeImagen.NombreLogo === null &&
    desdeLogotipo.formularioDeImagen.sucursalLogo === "",
);

console.log("\n— Lo pendiente nunca llega relleno —");
/* tipologo y tamano: con valor si el par existe en pvcatborimp_codigo, si no
 * pendientes (codigo-digit.ts); agente es JBARRIOS fijo (Diego 2026-10-06). */
const PENDIENTES = ["cve_tipotela", "art", "xmlPosiciones"] as const;
for (const a of [desdeLogotipo, desdePedido, mostrador, conClave]) {
  for (const c of PENDIENTES) {
    const campo = a.parametros[c];
    if (!esPendiente(campo) || "valor" in campo || campo.motivo.trim() === "") {
      comprobar(`${c} pendiente, con motivo y sin valor`, false);
    }
  }
}
comprobar("cve_tipotela, art y xmlPosiciones van pendientes y con motivo", true);
comprobar(
  "cve_tipotela y art ni siquiera traen candidato: no hay de dónde leerlos",
  !("candidato" in desdeLogotipo.parametros.cve_tipotela) &&
    !("candidato" in desdeLogotipo.parametros.art),
);
comprobar(
  "colorRibete es pendiente solo en tipo 4; idTipoVinil solo en tipo 8",
  esPendiente(
    armarAltaDelLogotipo(entradaDesdeEleccion(eleccion, { ...ctx, tipo: 4 })).parametros
      .colorRibete,
  ) &&
    esPendiente(
      armarAltaDelLogotipo(entradaDesdeEleccion(eleccion, { ...ctx, tipo: 8 })).parametros
        .idTipoVinil,
    ) &&
    !esPendiente(desdeLogotipo.parametros.colorRibete),
);
comprobar(
  "en el payload que viaja, un pendiente es null",
  PENDIENTES.every((c) => payloadDelAlta(desdeLogotipo).parametros[c] === null),
);
comprobar(
  "si las claves de hilo son del catálogo de prueba, la parte 2 queda pendiente",
  esPendiente(
    armarAltaDelLogotipo(
      entradaDesdeEleccion(
        { ...eleccion, mapaHilos: { ...eleccion.mapaHilos!, catalogoDemo: true } },
        { ...ctx, tipo: 1 },
      ),
    ).hilos.xml,
  ),
);
comprobar(
  "con pendientes, el alta no está «lista»",
  !v0.lista && v0.pendientes.length >= PENDIENTES.length,
);

console.log("\n— El simulacro corre sobre la misma alta —");
const BASE: BaseSimulada = {
  folios: [{ cve_sucursal: "PRUEBAS", tipo_docto: "L", serie: "PB", consecutivo: 4328 }],
  codigos: [],
};
const corrida = simularAlta(desdePedido, BASE);
comprobar(
  "da la clave que devolvería el servidor y los 4 puntos del contorno",
  !fueRechazado(corrida) && corrida.cveLogotipo === "PB4329" && corrida.contorno.length === 4,
);
comprobar(
  "y dice que va sin posiciones: el pendiente se ve, no se esconde",
  !fueRechazado(corrida) && corrida.reparos.some((r) => r.campo === "xmlPosiciones"),
);

console.log("\n— El puerto —");
const simulado = await new PuertoSimulado().alta(desdePedido);
comprobar(
  "el simulado dice «no conectado», devuelve el payload y NO inventa clave",
  simulado.estado === "no-conectado" &&
    simulado.mensaje === MENSAJE_NO_CONECTADO &&
    !("cveLogotipo" in simulado) &&
    simulado.payload.parametros["cve_logotipo"] === null,
);

let llamadas = 0;
const fetchQueNoDebe = (async () => {
  llamadas += 1;
  return new Response("{}");
}) as typeof fetch;
const conPendientes = await new PuertoHttp({
  url: "http://nt.invalid/alta",
  token: "t",
  fetch: fetchQueNoDebe,
}).alta(desdePedido);
comprobar(
  "el HTTP se niega a mandar un alta con pendientes, sin tocar la red",
  conPendientes.estado === "error" && conPendientes.error.tipo === "pendientes" && llamadas === 0,
);
comprobar(
  "sin URL o token, error de configuración",
  (await new PuertoHttp({ url: "", token: "" }).alta(desdePedido)).estado === "error",
);

/** Un alta con los catálogos ya cargados y la sesión del NT: es la forma del
 *  día que existan. `qgenera` lo pone el servidor con el usuario verificado. */
const completa = con((a) => {
  a.parametros.qgenera = qgeneraDe();
  a.parametros.tipologo = conValor("Bordado");
  a.parametros.tamano = conValor("Chico");
  a.parametros.agente = conValor("AG01");
  a.parametros.cve_tipotela = conValor("T01");
  a.parametros.art = conValor("ART01");
  a.parametros.cvetamano = conValor("LG014A");
  a.parametros.xmlPosiciones = conValor("<Partidas></Partidas>");
  a.parametros.celular = conValor(8331234567);
  a.parametros.correo = conValor("cliente@ejemplo.com");
  a.hilos.xml = conValor(xmlDeHilos(hilos));
});
comprobar(
  "con los catálogos, el alta queda lista",
  validarAlta(completa).lista,
  JSON.stringify(validarAlta(completa)),
);
let visto: { url: string; init: RequestInit } | null = null;
const fetchBueno = (async (url: string, init: RequestInit) => {
  visto = { url, init };
  return new Response(JSON.stringify({ cveLogotipo: "25377", imagenGuardada: true }), {
    status: 200,
  });
}) as unknown as typeof fetch;
const bien = await new PuertoHttp({
  url: "http://nt.invalid/alta",
  token: "SECRETO",
  fetch: fetchBueno,
}).alta(completa);
comprobar(
  "el HTTP devuelve la clave del servidor",
  bien.estado === "dado-de-alta" && bien.cveLogotipo === "25377",
);
const cabeceras = (visto as { init: RequestInit } | null)?.init.headers as
  Record<string, string> | undefined;
comprobar(
  "con token de servicio y llave de idempotencia",
  cabeceras?.["Authorization"] === "SECRETO" &&
    cabeceras?.["Idempotency-Key"] === completa.contexto.idempotencia,
);
const cuerpo = (visto as { init: RequestInit } | null)?.init.body as FormData | undefined;
const archivo = cuerpo?.get("fileToUpload");
comprobar(
  "multipart: alta, hilos, Sucursal y fileToUpload en JPG",
  cuerpo instanceof FormData &&
    typeof cuerpo.get("alta") === "string" &&
    cuerpo.get("hilos") === xmlDeHilos(hilos) &&
    cuerpo.get("Sucursal") === "PRUEBAS" &&
    archivo instanceof Blob &&
    archivo.type === "image/jpeg",
);
comprobar(
  "y el payload de la parte 1 no lleva cve_logotipo con valor",
  JSON.parse(String(cuerpo?.get("alta")))["cve_logotipo"] === null,
);
{
  /* NT_ALTA_ESQUEMA: por omisión el token solo (lo documentado, §2); con
   * esquema, «<esquema> <token>». */
  let cab: Record<string, string> | undefined;
  await new PuertoHttp({
    url: "http://nt.invalid/alta",
    token: "SECRETO",
    esquema: "Bearer",
    fetch: (async (_u: string, init: RequestInit) => {
      cab = init.headers as Record<string, string>;
      return new Response(JSON.stringify({ cveLogotipo: "1", imagenGuardada: true }));
    }) as unknown as typeof fetch,
  }).alta(completa);
  comprobar(
    "con NT_ALTA_ESQUEMA=Bearer, Authorization: Bearer <token>",
    cab?.["Authorization"] === "Bearer SECRETO",
  );
  comprobar(
    "sin esquema, el token solo",
    cabeceraDeAutorizacion("SECRETO") === "SECRETO" &&
      cabeceraDeAutorizacion("SECRETO", "  ") === "SECRETO",
  );
}
const http500 = await new PuertoHttp({
  url: "http://nt.invalid/alta",
  token: "t",
  fetch: (async () =>
    new Response(JSON.stringify({ mensaje: "Sucursal sin folio" }), {
      status: 500,
    })) as typeof fetch,
}).alta(completa);
comprobar(
  "un error del NT llega con su estado y su mensaje",
  http500.estado === "error" &&
    http500.error.tipo === "http" &&
    http500.error.mensaje === "Sucursal sin folio",
);
const rara = await new PuertoHttp({
  url: "http://nt.invalid/alta",
  token: "t",
  fetch: (async () => new Response(JSON.stringify({ ok: true }), { status: 200 })) as typeof fetch,
}).alta(completa);
comprobar(
  "una respuesta sin clave es respuesta inválida",
  rara.estado === "error" && rara.error.tipo === "respuesta-invalida",
);
const lenta = await new PuertoHttp({
  url: "http://nt.invalid/alta",
  token: "t",
  timeoutMs: 30,
  fetch: ((_u: string, init: RequestInit) =>
    new Promise((_bien, mal) => {
      init.signal?.addEventListener("abort", () => mal(new Error("abortado")));
    })) as unknown as typeof fetch,
}).alta(completa);
comprobar(
  "si el NT no contesta, tiempo agotado",
  lenta.estado === "error" && lenta.error.tipo === "tiempo-agotado",
);

console.log("\n— Lo que llega al servidor se parsea y lo declarado se recalcula —");
{
  const plano = JSON.parse(JSON.stringify({ alta: desdePedido }));
  comprobar("el alta del armador pasa el esquema estricto", EntradaDeAlta.safeParse(plano).success);
  const conExtra = JSON.parse(JSON.stringify({ alta: desdePedido }));
  conExtra.alta.contexto.colado = "x";
  comprobar("un campo de más se rechaza (strict)", !EntradaDeAlta.safeParse(conExtra).success);
  const conExtraImg = JSON.parse(JSON.stringify({ alta: desdePedido }));
  conExtraImg.alta.imagen.otro = 1;
  comprobar("y dentro de un campo, también", !EntradaDeAlta.safeParse(conExtraImg).success);
  const sinCampo = JSON.parse(JSON.stringify({ alta: desdePedido }));
  delete sinCampo.alta.parametros.qgenera;
  comprobar(
    "faltar un parámetro del contrato se rechaza",
    !EntradaDeAlta.safeParse(sinCampo).success,
  );

  /* El navegador miente: dice «no es mostrador» con la clave genérica y
   * manda las reglas vacías con un logotipo sin nombre. */
  const mentira = JSON.parse(JSON.stringify({ alta: desdePedido }));
  mentira.alta.parametros.cve_cte = { valor: "XAXX010101000" };
  mentira.alta.parametros.descripcion = { valor: "" };
  mentira.alta.contexto.clienteEsMostrador = false;
  mentira.alta.contexto.reglasDelErp = [];
  const leida = altaDelServidor(EntradaDeAlta.parse(mentira), { usuarioId: null });
  comprobar(
    "cve_cte = RFC genérico → mostrador aunque el navegador diga que no",
    leida.contexto.clienteEsMostrador &&
      validarAlta(leida).errores.some((e) => e.tipo === "cliente-mostrador"),
  );
  comprobar(
    "las reglas del ERP las recalcula el servidor (sin nombre → sin-nombre)",
    leida.contexto.reglasDelErp.some((f) => f.id === "sin-nombre" && f.bloquea),
  );
  const honesta = altaDelServidor(EntradaDeAlta.parse(plano), { usuarioId: null });
  comprobar(
    "sobre un alta honesta, el servidor llega a las mismas reglas que el armador",
    JSON.stringify(honesta.contexto.reglasDelErp) ===
      JSON.stringify(desdePedido.contexto.reglasDelErp),
    JSON.stringify(honesta.contexto.reglasDelErp),
  );
  const xml = desdePedido.parametros.xmlContorno;
  const c = contornoDelXml(esPendiente(xml) ? "" : xml.valor);
  comprobar(
    "el contorno se lee del XML: aro y vértices",
    c.aro === 5.5 && c.vertices.length === vertices.length,
  );
  comprobar(
    "reglasDelServidor no depende de lo que dijo el navegador",
    JSON.stringify(
      reglasDelServidor({
        ...desdePedido,
        contexto: { ...desdePedido.contexto, reglasDelErp: [] },
      }),
    ) === JSON.stringify(desdePedido.contexto.reglasDelErp),
  );

  /* qgenera · JBARRIOS fijo (Diego, 2026-10-06), en el navegador y en el
   * servidor, sin importar el usuario de la sesión ni el agente tecleado. */
  comprobar(
    "qgenera es JBARRIOS en el armador",
    !esPendiente(desdePedido.parametros.qgenera) &&
      desdePedido.parametros.qgenera.valor === "JBARRIOS",
  );
  const conSesion = altaDelServidor(EntradaDeAlta.parse(plano), { usuarioId: "MRAMIREZ" });
  comprobar(
    "el servidor también pone JBARRIOS, no el usuario de la sesión",
    !esPendiente(conSesion.parametros.qgenera) && conSesion.parametros.qgenera.valor === "JBARRIOS",
  );
  const agenteLargo = armarAltaDelLogotipo(
    entradaDesdeEleccion(eleccion, { ...ctx, tipo: 1, usuario: "A".repeat(80) }),
  );
  comprobar(
    "un agente de 80 caracteres no llega a qgenera ni a agente",
    !esPendiente(agenteLargo.parametros.qgenera) &&
      agenteLargo.parametros.qgenera.valor === "JBARRIOS" &&
      !esPendiente(agenteLargo.parametros.agente) &&
      agenteLargo.parametros.agente.valor === "JBARRIOS",
  );
}

/* ── El JPG del NT, desde el vector cuando la compuerta lo deja ─────────── */
{
  console.log("\n— El JPG del NT: del vector si es fiel, de la foto si no —");
  const svgFiel =
    '<svg xmlns="http://www.w3.org/2000/svg" width="80mm" height="40mm" viewBox="0 0 80 40">' +
    '<path d="M0 0 L80 0 L80 40 L0 40 Z" fill="#C81414"/><path d="M10 10 L30 10 L30 30 L10 30 Z" fill="#FFFFFF"/></svg>';
  const fiel: Fidelidad = {
    texto: { estado: "no-concluyente", motivo: "sin OCR" },
    iouPorColor: 0.97,
    perceptual: 0.96,
    veredicto: "fiel",
    motivo: "El vector coincide con el recorte.",
  };
  const conSharp: CodificarJpg = async (rgba) =>
    (
      await sharp(Buffer.from(rgba.data), {
        raw: { width: rgba.width, height: rgba.height, channels: 4 },
      })
        .flatten({ background: FONDO_AL_APLANAR })
        .jpeg({ quality: Math.round(CALIDAD_JPEG * 100) })
        .toBuffer()
    ).toString("base64");
  const desdeVector = await imagenDesdeElVector(svgFiel, fiel, conSharp);
  const iv = desdeVector.img;
  const cv = iv ? leerCabecera(Buffer.from(iv.base64, "base64")) : null;
  comprobar(
    "con vector fiel, el JPG sale del vector y lo dice",
    iv?.fuenteDelJpg?.fuente === "vector",
  );
  comprobar(
    "mide 350 de lado mayor, es JPEG opaco de 3 canales",
    cv?.formato === "jpeg" && cv.componentes === 3 && Math.max(cv.ancho, cv.alto) === 350,
    cv ? `${cv.ancho} × ${cv.alto}` : "sin imagen",
  );
  comprobar(
    "y validarAlta lo acepta (origen = su medida a 350)",
    iv != null &&
      !errores(
        armarAltaDelLogotipo(
          entradaDesdeResultado(resultado, { ...ctx, tecnica: "Bordado", imagen: iv }),
        ),
      ).some((e) => e.campo === "imagen"),
  );
  const noFiel = await imagenDesdeElVector(
    svgFiel,
    { ...fiel, veredicto: "revisar", motivo: "IoU bajo." },
    conSharp,
  );
  comprobar(
    "con fidelidad «revisar» no hay JPG del vector: sale de la foto, con el porqué",
    noFiel.img === null && /revisar/.test(noFiel.motivo),
  );
  const sinVeredicto = await imagenDesdeElVector(svgFiel, null, conSharp);
  comprobar("sin veredicto de fidelidad, tampoco", sinVeredicto.img === null);
  const comoDataUrl = await imagenDesdeElVector(
    `data:image/svg+xml;base64,${Buffer.from(svgFiel).toString("base64")}`,
    fiel,
    conSharp,
  );
  comprobar(
    "el SVG en data URL (svgUrl del pipeline) da el mismo tamaño",
    comoDataUrl.img?.anchoPx === iv?.anchoPx && comoDataUrl.img?.altoPx === iv?.altoPx,
  );
}

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
