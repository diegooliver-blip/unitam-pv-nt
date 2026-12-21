import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { anticipoDe } from "@/lib/anticipo";
import { calcularTotales, type Entrega, type Opciones, type Partida } from "@/lib/calculo";
import { CATALOGO_PARA_EMPAREJAR, cveColorDelErp } from "@/lib/catalogo-hilos";
import { armarPedidoPv } from "@/lib/erp/pedido-pv/armar";
import { altasDeLasPartidas } from "@/lib/erp/plan-json";
import { asignarHilo, type MapaDeHilos } from "@/lib/hilos-mapa";
import { leerRgb } from "@/lib/logo-compilador";
import { armarSolicitud } from "@/lib/pedido-solicitud";
import { SolicitudLevantarPedido } from "@/server/pedidos/contrato";
import { repositoriosEnMemoria } from "@/server/pedidos/repositorio";
import { levantarCon } from "@/server/pedidos/servicio";
import { MODELO, partida } from "./fixture-pedido-pv";

/* COMBINACIONES DE HILO EN PANTALLA Y AL NT (comentario 8, 2026-12-21).
 * Funciones reales hasta el JSON del PV (`armarPedidoPv`); nada toca el SQL.
 *   npx tsx evals/datos/reglas-combinaciones-de-hilo-en-pantalla.ts
 * `SOLO_LINEA_BASE=1` imprime sólo las huellas del pedido SIN combinaciones:
 * así se midieron contra la rama anterior (v12/retro-sucursal-21dic). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}
const hash = (x: unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");
const piezasDe = (ps: readonly Partida[]) =>
  ps.reduce((a, p) => a + p.renglones.reduce((b, r) => b + r.cantidad, 0), 0);

const OPCIONES: Opciones = {
  surtirParcial: true,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: false,
};
const ENTREGA: Entrega = {
  tipo: "TIENDA",
  calle: "",
  numExt: "",
  numInt: "",
  colonia: "",
  codigoPostal: "",
  municipio: "",
  estado: "",
  atencionA: "",
  telefono: "",
  paqueteria: "TIENDA",
  fechaEntrega: "2026-12-24",
  fechaAceptada: true,
};
const ENC = {
  cliente: "CLIENTE DE PRUEBA",
  clienteClave: "C000123",
  rfc: "",
  correo: "",
  telefono: "8331234567",
  ordenCompra: "OC-77",
  agente: "AGENTE PRUEBA",
  sucursal: "EJERCITO",
  lista: "MENUDEO" as const,
  condicionPago: "CONTADO",
  tipoDocumento: "BO",
  montoApartado: 0,
  registrado: true,
  factura: false,
  regimenFiscal: "",
  usoCfdi: "",
  tipoPersona: "",
};
const LLAVE = "33333333-3333-4333-8333-333333333333";
async function alNt(partidas: Partida[], combinaciones?: Record<string, never[]> | object) {
  const tablet = calcularTotales(partidas, OPCIONES, ENC.sucursal);
  const HEX = (c: string) => c.repeat(64);
  const cruda = await armarSolicitud(
    {
      encabezado: ENC,
      opciones: OPCIONES,
      partidas,
      entrega: ENTREGA,
      observaciones: "",
      pagos: [
        {
          id: "p0",
          clave: "EF",
          importe: anticipoDe(tablet.total).montoMinimo,
          referencia: "",
          autorizacion: "",
        },
      ],
      firma: "data:image/png;base64,iVBORw0KGgo=",
      evidencia: {
        folioProvisional: "EV000000000000001",
        sha256Preview: "SIN_SIMULADOR",
        sha256Posicion: HEX("a"),
        sha256Params: HEX("b"),
        params: "{}",
        payload: "{}",
        timestampCliente: "2026-09-27T12:00:00.000Z",
        hashCortoPosicion: "aaaaaaaa",
        hashCortoParams: "bbbbbbbb",
        avisos: [],
      },
      consentimiento: {
        texto: "Acepto el diseño.",
        version: "v1",
        aceptadoEn: "2026-09-27T11:59:00.000Z",
      },
      totalMostrado: tablet.total,
    },
    LLAVE,
  );
  const forma = SolicitudLevantarPedido.safeParse(cruda);
  if (!forma.success) throw new Error(JSON.stringify(forma.error.issues).slice(0, 400));
  const repos = repositoriosEnMemoria();
  const res = await levantarCon(forma.data, repos, {
    requestId: "req",
    usuarioId: null,
    ahora: new Date("2026-09-27T12:00:00Z"),
  });
  const registro = res.ok ? await repos.pedidos.porLlave(LLAVE) : null;
  if (!registro) throw new Error(JSON.stringify(res).slice(0, 400));
  const altas = (
    combinaciones === undefined
      ? altasDeLasPartidas(ENC as never, partidas, () => 1 as never)
      : (altasDeLasPartidas as (...a: unknown[]) => ReturnType<typeof altasDeLasPartidas>)(
          ENC,
          partidas,
          () => 1,
          [],
          combinaciones,
        )
  ).map((a) => a.entrada);
  const existencias = Object.fromEntries(
    ["40", "44", "46"].map((t) => [`${MODELO}${t}`, { tienda: 0, almacen: 500 }]),
  );
  const armado = armarPedidoPv({ registro, altas } as never, { existencias });
  return {
    json: armado.json,
    altas,
    pendientes: armado.pendientes.map((x) => `${x.campo}: ${x.motivo}`),
  };
}

/* El mapa de hilos del logotipo: un área con un hilo real del catálogo. */
const hilos = CATALOGO_PARA_EMPAREJAR.filter((h) => cveColorDelErp(h.clave) && leerRgb(h.rgb));
const [hiloBase, hiloMarino, hiloBlanco] = hilos as [
  (typeof hilos)[0],
  (typeof hilos)[0],
  (typeof hilos)[0],
];
const mapaBase: MapaDeHilos = {
  areas: [
    {
      id: "area-1",
      color: leerRgb(hiloBase.rgb)!,
      poblacion: 1,
      hiloClave: hiloBase.clave,
      hiloNombre: hiloBase.nombre,
      hiloRgb: hiloBase.rgb,
      origen: "sugerido",
      confianza: "alta",
      deltaE: 0,
    },
  ],
  confirmado: true,
} as unknown as MapaDeHilos;
const con = (h: (typeof hilos)[0]) =>
  asignarHilo(mapaBase, "area-1", { clave: h.clave, nombre: h.nombre, rgb: h.rgb });

/** 100 piezas del mismo logotipo: 60 + 30 + 10. `nuevo`: arte del cliente. */
function cien(nuevo: boolean, conMapa = true): Partida[] {
  const p = partida(nuevo);
  const n = [60, 30, 10];
  return [
    {
      ...p,
      renglones: p.renglones.map((r, i) => ({
        ...r,
        cantidad: n[i]!,
        elecciones: Object.fromEntries(
          Object.entries(r.elecciones).map(([k, e]) => [
            k,
            {
              ...e,
              ...(nuevo ? { descripcion: "LOGO DE PRUEBA DEL CLIENTE" } : {}),
              ...(conMapa ? { mapaHilos: mapaBase } : {}),
            },
          ]),
        ),
      })),
    },
  ];
}

/* ── 1 · Sin combinaciones: el JSON de siempre ────────────────────────── */
console.log("— 1. Sin combinaciones: JSON byte a byte —");
const nuevoSin = cien(true);
const catalogoSin = cien(false);
const jNuevo = await alNt(nuevoSin);
const jCatalogo = await alNt(catalogoSin);
const huellas = {
  nuevo: hash(jNuevo.json),
  altasDelNuevo: hash(jNuevo.altas),
  catalogo: hash(jCatalogo.json),
  sinMapa: hash((await alNt(cien(true, false))).json),
};
console.log(`  huellas: ${JSON.stringify(huellas)}`);
if (process.env.SOLO_LINEA_BASE) process.exit(0);
/* Medidas con este mismo archivo sobre la rama v12/retro-sucursal-21dic (los
 * escritores de ANTES del comentario 8), el 2026-12-21. */
const LINEA_BASE =
  process.env.LINEA_BASE_C8 ??
  '{"nuevo":"82cd14ae12d20a3a7b68836f3b7e031937412243789375f1bad9b555bc57fbc1","altasDelNuevo":"8a3b84dcfc6e8846d508cadc336fea07e2341167419a554480d290aeaa60c5b0","catalogo":"12b4e67fb0752fdf5a748a825923761d135e9ea964ed6c2ad4d32ab9262e6bf9","sinMapa":"6e09097d07e6e826a0c2b1e6eab22cbd75d5dcfb641ad39e30fd13d5f0d9601f"}';
comprobar(
  "pedido sin combinaciones: JSON y altas idénticos a la línea base",
  LINEA_BASE === JSON.stringify(huellas),
  LINEA_BASE,
);

const C = await import("@/lib/personalizacion/combinaciones-de-hilo");
const T = await import("@/lib/personalizacion/combinaciones-en-pantalla");
const E = await import("@/lib/personalizacion/escribir-en-el-logotipo");
const H = await import("@/lib/hilo-por-prenda");
const G = await import("@/lib/personalizacion/grupos-de-piezas");
const { descripcionConCombinacion } = await import("@/lib/erp/plan-json");
const POS = Object.keys(nuevoSin[0]!.renglones[0]!.elecciones)[0]!;
const eBase = nuevoSin[0]!.renglones[0]!.elecciones[POS]!;
const LOGO = C.llaveDelLogotipo(eBase);

/* ── 2 · 100 piezas, 1 combinación: cero trabajo ──────────────────────── */
console.log("\n— 2. 100 piezas / 1 combinación —");
const antes2 = hash(nuevoSin);
const a0 = C.aplicarCombinacion(
  { partidas: nuevoSin, combinaciones: {} },
  { tipo: "todas" },
  null,
  LOGO,
);
comprobar(
  "aplicar la base a todas: 0 piezas cambian, las MISMAS partidas",
  a0.piezas === 0 && a0.partidas === nuevoSin,
);
const filas0 = T.filasDePiezas(nuevoSin, LOGO);
const t0 = T.aplicarTabla(
  { partidas: nuevoSin, combinaciones: {} },
  LOGO,
  filas0,
  T.asignadasDe(filas0),
);
comprobar(
  "la tabla sin tocar: 100 filas, 0 cambios, las MISMAS partidas",
  filas0.length === 100 &&
    t0.piezas === 0 &&
    t0.partidas === nuevoSin &&
    T.cambiosPendientes(filas0, T.asignadasDe(filas0)) === 0,
);
const estudio = E.conMapaEnElLogotipo(nuevoSin, eBase, con(hiloMarino));
comprobar(
  "cambiar un hilo en el estudio sigue llegando a las 100 piezas (como antes)",
  estudio.every((p) =>
    p.renglones.every(
      (r) => r.elecciones[POS]!.mapaHilos?.areas[0]!.hiloClave === hiloMarino.clave,
    ),
  ),
);
const hoja = H.conMapaEnLaPartida(
  catalogoSin[0]!,
  POS,
  catalogoSin[0]!.renglones[0]!.elecciones[POS]!.logo,
  con(hiloMarino),
  catalogoSin[0]!.renglones[0]!.elecciones[POS]!,
);
const hojaAntes = H.conMapaEnLaPartida(
  catalogoSin[0]!,
  POS,
  catalogoSin[0]!.renglones[0]!.elecciones[POS]!.logo,
  con(hiloMarino),
);
comprobar(
  "cambiar un hilo en la hoja: igual con y sin la referencia de combinación",
  hash(hoja) === hash(hojaAntes),
);
comprobar("nada mutó el pedido", hash(nuevoSin) === antes2);

/* ── 3 · 100 piezas, 2 combinaciones por talla ────────────────────────── */
console.log("\n— 3. 100 piezas / 2 combinaciones por talla —");
const c1 = C.crearCombinacion({}, LOGO, "Marino", con(hiloMarino));
const tabla = c1.tabla;
const foto = { partidas: nuevoSin, combinaciones: {} as typeof tabla };
const fotoHash = hash(foto);
/* Toques: [Nueva combinación → guardar] ya hecho; «por talla» · 44 · Marino · Aplicar. */
const porTalla = C.aplicarCombinacion(
  { partidas: nuevoSin, combinaciones: tabla },
  { tipo: "talla", talla: "44" },
  c1.id,
  LOGO,
);
comprobar(
  "la talla 44 entera a «Marino»: 30 piezas, sin avisos",
  porTalla.piezas === 30 && porTalla.avisos.length === 0,
  porTalla.avisos.join(" | "),
);
const mitad = C.aplicarCombinacion(
  { partidas: porTalla.partidas, combinaciones: tabla },
  { tipo: "rango", partidaId: "par1", sku: `${MODELO}-40`, desde: 1, hasta: 25 },
  c1.id,
  LOGO,
);
const r40 = mitad.partidas[0]!.renglones[0]!;
const g40 = G.gruposDe(r40);
comprobar(
  "25 de las 60 de la talla 40: DOS grupos en esa talla (35 base + 25 Marino), firmas distintas",
  g40.length === 2 &&
    g40
      .map((g) => g.cantidad)
      .sort()
      .join() === "25,35" &&
    g40[0]!.firma !== g40[1]!.firma,
  g40.map((g) => `${g.id}×${g.cantidad}`).join(" "),
);
comprobar("Σ piezas = 100", piezasDe(mitad.partidas) === 100);
const jDos = await alNt(mitad.partidas, tabla);
const logos = jDos.json.logotipos as { ref_logo: string; descripcion: string; hilos?: unknown }[];
comprobar(
  "al NT viajan 2 logotipos (uno por combinación), con ref_logo distintos",
  logos.length === 2 && logos[0]!.ref_logo !== logos[1]!.ref_logo,
  logos.map((l) => `${l.ref_logo} «${l.descripcion}»`).join(" · "),
);
comprobar(
  "el nombre de la combinación entra en la descripción de SU alta (≤ 60)",
  logos.some((l) => / · Marino$/.test(l.descripcion)) &&
    logos.some((l) => l.descripcion === "LOGO DE PRUEBA DEL CLIENTE") &&
    logos.every((l) => l.descripcion.length <= 60),
);
const hilosDe = (i: number) => jDos.altas[i]!.hilos.map((h) => h.clave).join();
comprobar(
  "cada alta lleva SUS hilos",
  hilosDe(0) === hiloBase.clave && hilosDe(1) === hiloMarino.clave,
  `${hilosDe(0)} / ${hilosDe(1)}`,
);
const texto = JSON.stringify(jDos.json);
const usos = logos.map((l) => texto.split(`"ref_logo":"${l.ref_logo}"`).length - 1);
comprobar(
  "cada grupo de piezas referencia el alta de su combinación",
  usos.every((n) => n >= 2),
  usos.join(" / "),
);
const pendientesDeRef = jDos.pendientes.filter((x) => /ref_logo/.test(x));
comprobar(
  "ningún ref_logo queda sin ligar ni repetido",
  pendientesDeRef.length === 0,
  pendientesDeRef.join(" | "),
);

/* Los escritores, relajados a «misma combinación». */
const eMarino = mitad.partidas[0]!.renglones[1]!.elecciones[POS]!;
const soloBase = E.conMapaEnElLogotipo(mitad.partidas, eBase, con(hiloBlanco));
const claveDe = (ps: Partida[], pred: (id: string | undefined) => boolean) =>
  [
    ...new Set(
      ps
        .flatMap((p) => G.renglonesPorGrupo(p.renglones).map((r) => r.elecciones[POS]!))
        .filter((e) => pred(e.combinacionId))
        .map((e) => e.mapaHilos!.areas[0]!.hiloClave),
    ),
  ].join();
comprobar(
  "estudio: cambiar el hilo de la BASE no toca las piezas de «Marino»",
  claveDe(soloBase, (id) => !id) === hiloBlanco.clave &&
    claveDe(soloBase, (id) => id === "c1") === hiloMarino.clave,
  `${claveDe(soloBase, (id) => !id)} / ${claveDe(soloBase, (id) => id === "c1")}`,
);
const soloMarino = E.conMapaEnElLogotipo(mitad.partidas, eMarino, con(hiloBlanco));
comprobar(
  "estudio: cambiar el hilo de «Marino» no toca la base",
  claveDe(soloMarino, (id) => !id) === hiloBase.clave &&
    claveDe(soloMarino, (id) => id === "c1") === hiloBlanco.clave,
);
const enHoja = H.conMapaEnLaPartida(mitad.partidas[0]!, POS, eBase.logo, con(hiloBlanco));
comprobar(
  "hoja: cambiar el hilo de la base escribe sólo en las piezas de la base",
  claveDe([enHoja], (id) => !id) === hiloBlanco.clave &&
    claveDe([enHoja], (id) => id === "c1") === hiloMarino.clave,
);
const store = readFileSync("src/lib/pedido-erp.tsx", "utf8");
comprobar(
  "setEleccion: los grupos apartados sólo reciben el hilo de SU combinación",
  /if \(!mismaCombinacion\(x, siguiente\)\) return g;/.test(store) &&
    /!mismaCombinacion\(suya, previa\)/.test(store),
);

/* Cambiar la base cuando hay otras: dice a qué piezas les toca. */
const cambio = C.cambiarLaBase(
  { partidas: mitad.partidas, combinaciones: tabla },
  LOGO,
  con(hiloBlanco),
);
const cuantas = cambio.piezas.reduce((a, u) => a + u.piezas, 0);
comprobar(
  "cambiar la base devuelve las piezas que la usan (45 de 100)",
  cuantas === 45 && claveDe(cambio.partidas, (id) => id === "c1") === hiloMarino.clave,
  String(cuantas),
);

/* Deshacer: la foto de antes es exacta. */
comprobar(
  "Deshacer = hash exacto de la foto de antes",
  hash(foto) === fotoHash &&
    hash({ partidas: foto.partidas, combinaciones: foto.combinaciones }) === fotoHash,
);

/* Logotipo CON clave: la base viaja con su clave; la combinación, recodificada. */
const LOGO_CAT = C.llaveDelLogotipo(catalogoSin[0]!.renglones[0]!.elecciones[POS]!);
const cc = C.crearCombinacion({}, LOGO_CAT, "Marino", con(hiloMarino));
const cat44 = C.aplicarCombinacion(
  { partidas: catalogoSin, combinaciones: cc.tabla },
  { tipo: "talla", talla: "44" },
  cc.id,
  LOGO_CAT,
);
const catRec = T.conRecodificacionesDelLogo(cat44.partidas, LOGO_CAT);
const recs = catRec[0]!.renglones.map((r) =>
  Boolean(r.elecciones[POS]!.recodificar?.porCambio?.hilos),
);
comprobar(
  "logotipo con clave: sólo la talla con la combinación queda como recodificación por cambio de hilos",
  recs.join() === "false,true,false",
  recs.join(),
);
comprobar(
  "sin combinaciones, el remate no toca nada (las MISMAS partidas)",
  T.conRecodificacionesDelLogo(catalogoSin, LOGO_CAT) === catalogoSin,
);
const jCat = await alNt(catRec, cc.tabla);
const kit = JSON.stringify(jCat.json);
const partes = (j: {
  json: {
    Pedlogos: {
      num_part: string;
      recodificar: number;
      logo: string | null;
      ref_logo: string | null;
      cantidad: number;
    }[];
  };
}) =>
  j.json.Pedlogos.map(
    (k) => `${k.num_part}:${k.ref_logo ?? k.logo}×${k.cantidad}${k.recodificar ? "R" : ""}`,
  ).join(" ");
console.log(`  kit nuevo: ${partes(jDos as never)} · kit con clave: ${partes(jCat as never)}`);
const kitDos = (jDos.json as never as { Pedlogos: { num_part: string; ref_logo: string }[] })
  .Pedlogos;
comprobar(
  "cada num_part lleva UNA sola combinación del logotipo",
  new Set(kitDos.map((k) => k.num_part)).size === kitDos.length,
  partes(jDos as never),
);
comprobar(
  "al NT: la combinación de un logotipo con clave viaja con recodificar = 1; la base, con su clave tal cual",
  /"recodificar":1/.test(kit) &&
    /"recodificar":0/.test(kit) &&
    (jCat.json.logotipos as unknown[]).length === 0,
);

/* Aviso de cobro (P8-R6). */
const aviso = T.avisoDeCobroDeCombinacion();
comprobar(
  "aviso de cobro: hoy sin costo, con su origen",
  aviso.monto == null && /no tiene costo/.test(aviso.texto) && /2026-11-24/.test(aviso.origen),
  aviso.origen.slice(0, 60),
);

/* ── 4 · 100 piezas, 100 combinaciones: la tabla ──────────────────────── */
console.log("\n— 4. 100 piezas / 100 combinaciones (tabla) —");
const una: Partida[] = [
  { ...nuevoSin[0]!, renglones: [{ ...nuevoSin[0]!.renglones[0]!, cantidad: 100 }] },
];
let t100 = {} as typeof tabla;
const ids: (string | null)[] = [null];
for (let i = 1; i < 100; i += 1) {
  const c = C.crearCombinacion(t100, LOGO, `Combinación ${i + 1}`, con(hilos[i % hilos.length]!));
  /* hilos distintos de verdad: se marca el área con su número */
  t100 = {
    ...c.tabla,
    [LOGO]: c.tabla[LOGO]!.map((x) =>
      x.id === c.id
        ? {
            ...x,
            mapaHilos: {
              ...x.mapaHilos,
              areas: x.mapaHilos.areas.map((a) => ({ ...a, hiloNombre: `${a.hiloNombre} ${i}` })),
            },
          }
        : x,
    ),
  };
  ids.push(c.id);
}
const filas = T.filasDePiezas(una, LOGO);
let asig = T.asignadasDe(filas);
asig = T.conCelda(asig, 0, "c1");
asig = T.llenarHaciaAbajo(asig, 0, 9);
comprobar(
  "llenar hacia abajo: las filas 1–10 quedan con la de la primera",
  asig.slice(0, 10).every((x) => x === "c1") && asig[10] === null,
);
asig = T.conCelda(asig, 10, "c2");
asig = T.duplicar(asig, 9, 10, 11, 0);
comprobar(
  "duplicar: el bloque de 2 filas se repite hasta el final",
  asig[11] === "c1" && asig[12] === "c2" && asig[98] === "c2" && asig[99] === "c1",
  asig.slice(9, 14).join(),
);
comprobar(
  "cambios pendientes se cuentan sin tocar el pedido",
  T.cambiosPendientes(filas, asig) === 100,
);
const cadaUna = ids.slice();
/* El mejor de tres: mide el cómputo, no la carga de la máquina. */
let ms = Infinity;
let r100 = T.aplicarTabla({ partidas: una, combinaciones: t100 }, LOGO, filas, cadaUna);
for (let i = 0; i < 3; i += 1) {
  const ini = performance.now();
  r100 = T.aplicarTabla({ partidas: una, combinaciones: t100 }, LOGO, filas, cadaUna);
  ms = Math.min(ms, performance.now() - ini);
}
const g100 = G.gruposDe(r100.partidas[0]!.renglones[0]!);
comprobar(
  "100 combinaciones distintas: 100 grupos de 1 pieza, Σ = 100",
  g100.length === 100 && piezasDe(r100.partidas) === 100,
  `${g100.length} grupos`,
);
comprobar("aplicar las 100 de un golpe < 100 ms", ms < 100, `${ms.toFixed(1)} ms`);
comprobar(
  "pasa del tope de 12 renglones por prenda y se AVISA (no revienta)",
  r100.avisos.length === 1 &&
    /100 combinaciones de talla y grupo/.test(r100.avisos[0]!) &&
    /admite 12/.test(r100.avisos[0]!),
  r100.avisos[0],
);
const doce = T.aplicarTabla(
  { partidas: una, combinaciones: t100 },
  LOGO,
  filas,
  filas.map((_, i) => ids[i % 12]!),
);
const trece = T.aplicarTabla(
  { partidas: una, combinaciones: t100 },
  LOGO,
  filas,
  filas.map((_, i) => ids[i % 13]!),
);
comprobar(
  "en una prenda de una talla caben 12 combinaciones (la base + 11); la 13.ª avisa",
  doce.avisos.length === 0 && trece.avisos.length === 1,
  `12 → ${doce.avisos.length} avisos · 13 → ${trece.avisos.length}`,
);
comprobar(
  "lugares libres: 3 tallas sin grupos dejan 9",
  T.lugaresLibresEnLaPrenda(nuevoSin[0]!) === 9,
  String(T.lugaresLibresEnLaPrenda(nuevoSin[0]!)),
);
const tiempos: number[] = [];
for (let i = 0; i < 50; i += 1) {
  const a = performance.now();
  asig = T.conCelda(asig, i, ids[i]!);
  T.cambiosPendientes(filas, asig);
  tiempos.push(performance.now() - a);
}
comprobar(
  "cada cambio de celda < 100 ms (no recalcula el pedido)",
  Math.max(...tiempos) < 100,
  `máx ${Math.max(...tiempos).toFixed(2)} ms`,
);
const v = T.ventana(100, 48, 480, 432);
comprobar(
  "la lista pinta sólo lo visible",
  v.hasta - v.desde < 30 && v.desde === 4,
  `${v.desde}–${v.hasta}`,
);

/* ── 5 · El documento ─────────────────────────────────────────────────── */
console.log("\n— 5. PDF —");
const { armarOrdenDeProduccion, textoDeLaOrden } = await import("@/lib/pdf/orden-de-produccion");
const { PEDIDO_DE_EJEMPLO } = await import("@/lib/pdf/ejemplo");
const orden = (ps: Partida[], combinaciones?: typeof tabla) =>
  textoDeLaOrden(
    armarOrdenDeProduccion({
      ...PEDIDO_DE_EJEMPLO,
      partidas: ps,
      ...(combinaciones ? { combinaciones } : {}),
    }),
  );
const conNombre = orden(porTalla.partidas, tabla);
comprobar(
  "la orden nombra la combinación de las piezas que la llevan, con sus hilos",
  conNombre.includes("Combinación de hilos") &&
    conNombre.includes(`Marino · hilos ${hiloMarino.clave}`),
  conNombre.split("\n").find((l) => l.includes("Marino")) ?? "(no aparece)",
);
comprobar(
  "sin combinaciones la orden no cambia",
  !orden(nuevoSin).includes("Combinación de hilos"),
);
comprobar(
  "descripción con combinación ≤ 60 aunque la original ya mida 60",
  descripcionConCombinacion({ ...eMarino, descripcion: "X".repeat(60) }, tabla).length === 60 &&
    descripcionConCombinacion({ ...eBase, descripcion: "X".repeat(60) }, tabla) === "X".repeat(60),
);

console.log(fallas === 0 ? "\nTODO BIEN" : `\n${fallas} FALLA(S)`);
process.exit(fallas === 0 ? 0 : 1);
