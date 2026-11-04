import type { EntradaDelAlta } from "@/lib/alta-nt/armar";
import { refLogoDe, seccionLogotipos } from "@/lib/erp/pedido-pv/logotipos";
import type { EntradaPedidoPv } from "@/lib/erp/pedido-pv/tipos";
import { llaveDeLogo } from "@/lib/erp/pedido-nt/armar";
import {
  avisoDeTecnicaEnGorra,
  eleccionInicialDe,
  esGorra,
  GORRA_NACE_EN_TECNICA_GORRA,
  tecnicaPorOmision,
} from "@/lib/bordado-para-todas";
import { claveLogotipo, precioBordado } from "@/lib/bordado";
import { ELECCION_INICIAL, type Partida } from "@/lib/calculo";

/* USP_INSPEDIDOPV · sección de logotipos (general + pvcatlogotipos).
 * Caso de oro: la forma de PB368 (PRUEBAS, 2026-10-08) CORREGIDA según la
 * auditoría: codigo_digit LG012A (venía vacío), ancho «5.7» (1 decimal),
 * num_hilos = hilos reales (3, venía 1), agente/qgenera JBARRIOS. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const CLIENTE = "CLIENTEPRUEBA";
const entrada = (altas: EntradaDelAlta[]): EntradaPedidoPv =>
  ({
    registro: { solicitud: { cliente: { registrado: true, clave: CLIENTE } } },
    altas,
  }) as unknown as EntradaPedidoPv;

const BORDADO = {
  arteDelCliente: true,
  logo: "",
  logoNombre: "arte:abc123",
  tamano: "Chico",
  tipo: "Bordado",
};

const oro: EntradaDelAlta = {
  descripcion: "Pruebas de logotipo 1",
  cliente: { clave: CLIENTE, esMostrador: false },
  sucursal: "NORTE",
  usuario: "JBARRIOS",
  tecnica: "Bordado",
  tipo: 1,
  anchoCm: 5.75,
  altoCm: 5.6,
  aro: 1,
  vertices: [],
  /* Contorno de 4 lados en el lienzo de 500 del NT (contorno-nt.ts), como el de
   * ZS999 de pvuPuntContornoImgLogo: sin él el alta queda con pendiente. */
  segmentos: [
    { ini: { x: 155, y: 284 }, fin: { x: 154, y: 211 } },
    { ini: { x: 154, y: 211 }, fin: { x: 323, y: 210 } },
    { ini: { x: 323, y: 210 }, fin: { x: 324, y: 282 } },
    { ini: { x: 324, y: 282 }, fin: { x: 155, y: 284 } },
  ],
  /* IRIS → cve_color de pvcatcolor: 1036→31, 1288→30, 1160→01 (orden de PB368). */
  hilos: [
    { clave: "1036", nombre: "", rgb: [0, 0, 0] },
    { clave: "1288", nombre: "", rgb: [0, 0, 0] },
    { clave: "1160", nombre: "", rgb: [0, 0, 0] },
  ] as EntradaDelAlta["hilos"],
  hilosDeCatalogoDemo: false,
  claveTamano: "LG001A",
  celular: "833 123 4567",
  correo: "compras@empresa-ejemplo.com",
  imagen: null,
  tela: { cve_tipotela: "TEALG100BORUARE", art: "BLCSML0A2238D" },
  llaveDeLogo: llaveDeLogo(BORDADO),
};

/* 1. Caso de oro */
const s = seccionLogotipos(entrada([oro]));
const l = s.datos.pvcatlogotipos[0]!;
comprobar(
  "sin JPG en el alta: tieneImagen 0 (el SP no pone FechaImagen)",
  l.tieneImagen === 0,
  String(l.tieneImagen),
);
comprobar("oro: sin pendientes", s.pendientes.length === 0, JSON.stringify(s.pendientes));
comprobar(
  "general: PRUEBAS, cliente, JBARRIOS/JBARRIOS",
  JSON.stringify(s.datos.general) ===
    JSON.stringify({
      cve_sucursal: "PRUEBAS",
      cve_cte: CLIENTE,
      agente: "JBARRIOS",
      qgenera: "JBARRIOS",
    }),
  JSON.stringify(s.datos.general),
);
comprobar(
  "ancho «5.7» texto, alto «5.6»",
  l.ancho === "5.7" && l.alto === "5.6",
  `${l.ancho} ${l.alto}`,
);
comprobar("tamano Chico, cve_tamano LG001A", l.tamano === "Chico" && l.cve_tamano === "LG001A");
/* codigo_digit fijo en «N» (Diego, 2026-10-13; CODIGO_DIGIT_FIJO). */
comprobar("codigo_digit N", l.codigo_digit === "N", String(l.codigo_digit));
comprobar("tipo_logo Bordado, num_hilos 3", l.tipo_logo === "Bordado" && l.num_hilos === 3);
comprobar(
  "tela y ITEMNMBR",
  l.cve_tipotela === "TEALG100BORUARE" && l.ITEMNMBR === "BLCSML0A2238D",
);
comprobar(
  "pvcatlogohil 31/1, 30/2, 01/3",
  JSON.stringify(l.pvcatlogohil) ===
    JSON.stringify([
      { cve_color: "31", num: 1 },
      { cve_color: "30", num: 2 },
      { cve_color: "01", num: 3 },
    ]),
  JSON.stringify(l.pvcatlogohil),
);
comprobar(
  "pvlogoautorizacion con 10 dígitos y correo",
  JSON.stringify(l.pvlogoautorizacion) ===
    JSON.stringify([{ Celular: "8331234567", Correo: "compras@empresa-ejemplo.com" }]),
);
comprobar(
  "ref_logo ≤ 10 y = refLogoDe(bordado) (liga con pvPedKitLog)",
  l.ref_logo.length <= 10 &&
    l.ref_logo === refLogoDe(BORDADO) &&
    l.ref_logo === refLogoDe(llaveDeLogo(BORDADO)),
  l.ref_logo,
);
comprobar(
  "forma exacta de llaves del SP",
  Object.keys(l).join(",") ===
    "ref_logo,descripcion,ancho,alto,tamano,cve_tamano,codigo_digit,cve_tipotela,num_hilos,tipo_logo,ITEMNMBR,pvlogoautorizacion,pvcatlogohil,tieneImagen,contorno",
);

/* 2. Dry action → codigo_digit null, sin bloqueo */
const dry = seccionLogotipos(
  entrada([
    {
      ...oro,
      tecnica: "Bordado dry action",
      llaveDeLogo: llaveDeLogo({ ...BORDADO, tipo: "Bordado dry action" }),
    },
  ]),
);
const ld = dry.datos.pvcatlogotipos[0]!;
comprobar(
  "dry action: codigo_digit N, tamano Chico",
  ld.codigo_digit === "N" && ld.tamano === "Chico" && ld.tipo_logo === "Bordado dry action",
);
comprobar(
  "dry action: sin pendiente de tipo/tamaño/codigo",
  !dry.pendientes.some((p) => /tipo_logo|tamano|codigo/.test(p.campo)),
  JSON.stringify(dry.pendientes),
);

/* 3. Gorra sin posición → Pendiente, nunca «Chico» */
const gorra = seccionLogotipos(
  entrada([{ ...oro, tecnica: "Gorra", tipo: 5, claveTamano: null, tela: undefined }]),
);
const lg = gorra.datos.pvcatlogotipos[0]!;
comprobar(
  "gorra sin posición: tamano null + Pendiente",
  lg.tamano === null &&
    gorra.pendientes.some((p) => p.campo.endsWith(".tamano") && /posición/.test(p.motivo)),
  JSON.stringify(gorra.pendientes.map((p) => p.campo)),
);
const gorraFrente = seccionLogotipos(
  entrada([{ ...oro, tecnica: "Gorra", tipo: 5, posicionGorra: "Frente" }]),
).datos.pvcatlogotipos[0]!;
comprobar(
  "gorra Frente: LG014A / codigo_digit N",
  gorraFrente.tamano === "Frente" &&
    gorraFrente.cve_tamano === "LG014A" &&
    gorraFrente.codigo_digit === "N",
  JSON.stringify(gorraFrente),
);

/* 3b. LA GORRA NACE EN TÉCNICA «GORRA» (Diego, 2026-11-04): kit LG014A, alta
 *  con tamaño = posición y la MISMA clave que el kit. */
const partidaGorra = {
  id: "g",
  modelo: "GOCS322D03",
  descripcion: "GORRA DEPORTIVA",
  mangaBase: "",
  renglones: [],
} as unknown as Partida;
const partidaPlayera = {
  ...partidaGorra,
  modelo: "NO-ES-GORRA",
  descripcion: "PLAYERA POLO",
} as unknown as Partida;
comprobar("la partida GOCS322D03 es gorra", esGorra(partidaGorra));
/* Apagado hasta la tabla posición → tamaño de gorra: sin ella el pedido no se manda. */
const tecnicaGorraEsperada = GORRA_NACE_EN_TECNICA_GORRA ? "Gorra" : "Bordado dry action";
comprobar(
  `gorra nueva → técnica «${tecnicaGorraEsperada}»`,
  tecnicaPorOmision(partidaGorra) === tecnicaGorraEsperada &&
    eleccionInicialDe(partidaGorra).tipo === tecnicaGorraEsperada,
  eleccionInicialDe(partidaGorra).tipo,
);
comprobar(
  "prenda que no es gorra → sigue «Bordado dry action»",
  eleccionInicialDe(partidaPlayera).tipo === ELECCION_INICIAL.tipo &&
    ELECCION_INICIAL.tipo === "Bordado dry action",
  eleccionInicialDe(partidaPlayera).tipo,
);
const tamGorra = eleccionInicialDe(partidaGorra).tamano;
comprobar(
  "kit de la gorra nueva cobra LG014A a $38.79 menudeo",
  claveLogotipo("Gorra", tamGorra) === "LG014A" && precioBordado("Gorra", tamGorra) === 38.79,
  `${claveLogotipo("Gorra", tamGorra)} · ${precioBordado("Gorra", tamGorra)}`,
);
for (const pos of ["Frente", "Costado sin Ojillo", "Costado con Ojillo"]) {
  const alta = seccionLogotipos(
    entrada([{ ...oro, tecnica: "Gorra", tipo: 5, posicionGorra: pos, tamanoCobrado: tamGorra }]),
  ).datos.pvcatlogotipos[0]!;
  comprobar(
    `alta de gorra «${pos}»: tamaño = posición, técnica Gorra, misma clave que el kit`,
    alta.tamano === pos &&
      alta.tipo_logo === "Gorra" &&
      alta.cve_tamano === claveLogotipo("Gorra", tamGorra),
    JSON.stringify({ t: alta.tamano, c: alta.cve_tamano, tl: alta.tipo_logo }),
  );
}
const recodDry = {
  ...ELECCION_INICIAL,
  logo: "PB10609",
  tipo: "Bordado dry action",
  recodificar: { cveLogo: "PB10609" },
} as unknown as Parameters<typeof avisoDeTecnicaEnGorra>[1];
comprobar(
  "recodificado dry action en gorra: conserva su técnica y AVISA",
  /recodificado/.test(avisoDeTecnicaEnGorra(partidaGorra, recodDry) ?? "") &&
    avisoDeTecnicaEnGorra(partidaPlayera, recodDry) === null &&
    avisoDeTecnicaEnGorra(partidaGorra, { ...recodDry, tipo: "Gorra" }) === null,
  String(avisoDeTecnicaEnGorra(partidaGorra, recodDry)),
);

/* 4. Autorización vacía → un elemento [{0, ""}] sin pendiente */
const sinContacto = seccionLogotipos(entrada([{ ...oro, celular: "", correo: "" }]));
comprobar(
  'autorización vacía → [{Celular:"0", Correo:""}]',
  JSON.stringify(sinContacto.datos.pvcatlogotipos[0]!.pvlogoautorizacion) ===
    JSON.stringify([{ Celular: "0", Correo: "" }]) && sinContacto.pendientes.length === 0,
);

/* 4b. «Sin correo» del mostrador (S/C, SC, SIN CORREO, N/A, -) → "" sin pendiente;
 *     sólo un texto que no es correo es pendiente, y de captura. */
for (const sc of [
  "S/C",
  "SC",
  "SIN CORREO",
  "N/A",
  "-",
  " s/c ",
  "NO TIENE",
  "no tiene correo",
  "Ningúno",
  "NO",
  "NA",
  "Sin",
  "x",
  ".",
  "0",
  "No  Tiene.",
]) {
  const r = seccionLogotipos(entrada([{ ...oro, correo: sc }]));
  comprobar(
    `correo «${sc}» → "" sin pendiente`,
    r.datos.pvcatlogotipos[0]!.pvlogoautorizacion[0].Correo === "" &&
      !r.pendientes.some((p) => p.campo.endsWith("Correo")),
  );
}
{
  const r = seccionLogotipos(entrada([{ ...oro, correo: "compras arroba empresa" }]));
  const p = r.pendientes.find((x) => x.campo.endsWith("Correo"));
  comprobar(
    "texto que no es correo → pendiente de captura",
    p?.tipo === "captura",
    JSON.stringify(p),
  );
}

/* 5. Validaciones: pendientes con motivo, nunca relleno */
const malos = seccionLogotipos(
  entrada([
    { ...oro, anchoCm: 0.2, celular: "12345", hilos: [], tela: undefined, llaveDeLogo: undefined },
  ]),
);
const campos = malos.pendientes.map((p) => p.campo);
comprobar(
  "ancho 0.2 → pendiente",
  campos.includes("pvcatlogotipos[0].ancho") && malos.datos.pvcatlogotipos[0]!.ancho === null,
);
comprobar(
  "celular de 5 dígitos → pendiente",
  campos.includes("pvcatlogotipos[0].pvlogoautorizacion.Celular"),
);
comprobar("0 hilos → num_hilos pendiente", campos.includes("pvcatlogotipos[0].num_hilos"));
comprobar("sin tela elegida → pendiente", campos.includes("pvcatlogotipos[0].cve_tipotela"));
comprobar("sin llaveDeLogo → ref_logo pendiente", campos.includes("pvcatlogotipos[0].ref_logo"));
const dup = seccionLogotipos(entrada([oro, oro]));
comprobar(
  "ref_logo repetido → pendiente",
  dup.pendientes.some((p) => /repetido/.test(p.motivo)),
);
const sinCte = seccionLogotipos({
  registro: { solicitud: { cliente: { registrado: false, clave: "" } } },
  altas: [oro],
} as unknown as EntradaPedidoPv);
comprobar(
  "cliente sin clave → cve_cte null + pendiente",
  sinCte.datos.general.cve_cte === null &&
    sinCte.pendientes.some((p) => p.campo === "general.cve_cte"),
);

/* 10 LOGOTIPOS NUEVOS EN UN PEDIDO (Diego, 2026-10-23: «máximo 10»). El banco
 * del estudio sube el tope de 3 a 10; el JSON al NT no cambia de forma: 10
 * renglones de pvcatlogotipos con las mismas llaves que el caso de oro, cada
 * uno con su ref_logo propio. */
const diez = seccionLogotipos(
  entrada(
    Array.from({ length: 10 }, (_, i) => ({
      ...oro,
      descripcion: `Pruebas de logotipo ${i + 1}`,
      llaveDeLogo: llaveDeLogo({ ...BORDADO, logoNombre: `arte:diez${i + 1}` }),
    })),
  ),
);
const llavesOro = Object.keys(s.datos.pvcatlogotipos[0]!).sort().join(",");
comprobar("10 logotipos → 10 renglones de pvcatlogotipos", diez.datos.pvcatlogotipos.length === 10);
comprobar(
  "10 logotipos → misma forma de renglón que el caso de oro",
  diez.datos.pvcatlogotipos.every((x) => Object.keys(x).sort().join(",") === llavesOro),
);
comprobar(
  "10 logotipos → 10 ref_logo distintos",
  new Set(diez.datos.pvcatlogotipos.map((x) => x.ref_logo)).size === 10,
);
comprobar(
  "10 logotipos → misma sección general y mismos pendientes por logotipo",
  diez.pendientes.length === s.pendientes.length * 10 &&
    Object.keys(diez.datos.general).sort().join(",") ===
      Object.keys(s.datos.general).sort().join(","),
  `${diez.pendientes.length} vs ${s.pendientes.length}×10`,
);

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo en orden.");
process.exit(fallas ? 1 : 0);
