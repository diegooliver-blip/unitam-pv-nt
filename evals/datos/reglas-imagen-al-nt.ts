import { ELECCION_INICIAL, type ArteAjustado, type Eleccion, type Partida } from "@/lib/calculo";
import { readFileSync } from "node:fs";
import {
  arteAlNtDe,
  huellaDelArteAlNt,
  mapaAlNtDe,
  MOTIVO_SIN_PUNTADA,
  pngAlNtConHilos,
  AVISO_IMAGEN_SIN_EL_HILO,
} from "@/lib/imagen-al-nt";
import { CATALOGO_PARA_EMPAREJAR, cveColorDelErp } from "@/lib/catalogo-hilos";
import { asignarHilo, type MapaDeHilos } from "@/lib/hilos-mapa";
import { recolorearPixeles } from "@/lib/hilo-por-prenda";
import { leerRgb } from "@/lib/logo-compilador";
import { seccionLogotipos } from "@/lib/erp/pedido-pv/logotipos";
import { cambioLoQueSeVio, huellaDeBordado } from "@/lib/evidencia-preview";
import {
  altasDeLasPartidas,
  llaveDelLogoNuevo as llaveDelLogoNuevoDelPlan,
  planDelEnvio,
} from "@/lib/erp/plan-json";
import {
  conMapaEnElLogotipo,
  esElMismoLogoNuevo,
  llaveDelLogoNuevo,
} from "@/lib/personalizacion/escribir-en-el-logotipo";
import { armarSecciones, MARCA_AL_NT } from "@/lib/pdf/secciones";
import { armarPedidoJson } from "@/lib/pdf/pedido-json";
import { PEDIDO_DE_EJEMPLO } from "@/lib/pdf/ejemplo";
import type { ProcesoDelArte } from "@/lib/pdf/entrada";
import { encabezado, entradaDelPlan, partidas } from "./fixture-plan-al-nt";

/* LA IMAGEN QUE VIAJA AL NT (Diego, 2026-10-07 — DEFINIDO-POR-DIEGO): el
 * circulito de «Así lo dejamos» / «Así se va a bordar» vale en el paso 3, el
 * PDF y el plan, con UNA fuente (`arteAlNtDe`). Esta prueba fija:
 *   1. por omisión viaja «Así lo dejamos» (el arte del pedido);
 *   2. «bordar» manda la vista con puntada; sin ella cae a «dejamos» y lo dice;
 *   3. elegir no cambia la huella por omisión, y cambiarla a «bordar» sí
 *      (después de generar, tira la firma);
 *   4. el plan y el PDF dicen cuál se manda; el pedido.json lleva su huella.
 * Sale 1 si algo falla. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* PNG 1×1 válidos, distintos: el recorte y la vista con puntada. */
const PNG_A =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const PNG_B =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";

const proceso: ProcesoDelArte = {
  recibida: PNG_A,
  recortada: PNG_A,
  conPuntada: PNG_B,
  etapas: ["Lo recortó"],
};
const arte = (extra: Partial<ArteAjustado> = {}): ArteAjustado => ({
  aro: null,
  anchoCm: 8,
  altoCm: 4,
  vertices: [],
  segmentos: [],
  claveTamano: "",
  confianza: 1,
  anchoPx: 1,
  altoPx: 1,
  proceso,
  ...extra,
});
const base: Eleccion = {
  ...ELECCION_INICIAL,
  logo: "ARTE-CLIENTE",
  logoNombre: PNG_A,
  arteDelCliente: true,
  tipo: "Bordado",
  tamano: "mediano",
  arte: arte(),
};
const bordar: Eleccion = { ...base, arte: arte({ imagenAlNt: "bordar" }) };

// 1 y 2 · la fuente única
const porOmision = arteAlNtDe(base);
comprobar("por omisión viaja «Así lo dejamos»", porOmision.imagen === "dejamos");
comprobar("«dejamos» es el arte del pedido", porOmision.png === PNG_A);
const conPuntada = arteAlNtDe(bordar);
comprobar("«bordar» manda la vista con puntada", conPuntada.png === PNG_B);
const sinPuntada = arteAlNtDe({
  ...bordar,
  arte: arte({ imagenAlNt: "bordar", proceso: undefined }),
});
comprobar(
  "«bordar» sin puntada (borrador) cae a «dejamos» y lo dice",
  sinPuntada.imagen === "dejamos" &&
    sinPuntada.png === PNG_A &&
    sinPuntada.motivo === MOTIVO_SIN_PUNTADA,
);

// 3 · la huella del bordado (la que tira la firma)
comprobar(
  "«dejamos» explícito no mueve la huella de antes",
  huellaDeBordado(base, "0101PI").params ===
    huellaDeBordado({ ...base, arte: arte({ imagenAlNt: "dejamos" }) }, "0101PI").params,
);
comprobar("cambiar a «bordar» cambia lo que se vio", cambioLoQueSeVio(base, bordar, "0101PI"));

// 4 · el plan
const conBordar: Partida[] = partidas.map((p, i) =>
  i === 0
    ? ({
        ...p,
        renglones: p.renglones.map((r) => ({
          ...r,
          elecciones: Object.fromEntries(
            Object.entries(r.elecciones).map(([k, e]) => [
              k,
              { ...e, logoNombre: PNG_A, arte: arte({ imagenAlNt: "bordar" }) },
            ]),
          ),
        })),
      } as Partida)
    : p,
);
const altas = altasDeLasPartidas(encabezado, conBordar, () => "Bordado" as never);
comprobar(
  "el alta del plan dice que viaja «Así se va a bordar»",
  altas[0]?.imagenAlNt === "Así se va a bordar",
);
const plan = planDelEnvio({ ...entradaDelPlan(), altas });
const hilos = plan.transacciones.find((t) => t.paso === "hilos");
comprobar(
  "el JSON del plan nombra la imagen elegida en el JPG pendiente",
  JSON.stringify(hilos?.parametros.imagen ?? "").includes("Así se va a bordar"),
  JSON.stringify(hilos?.parametros.imagen),
);
comprobar(
  "por omisión el plan dice «Así lo dejamos»",
  altasDeLasPartidas(encabezado, partidas, () => "Bordado" as never)[0]?.imagenAlNt ===
    "Así lo dejamos",
);

// 4 · el PDF y el pedido.json
const pdf = {
  ...PEDIDO_DE_EJEMPLO,
  logotipos: PEDIDO_DE_EJEMPLO.logotipos.map((l) => ({
    ...l,
    proceso: { ...proceso, imagenAlNt: "bordar" as const, pngAlNt: PNG_B },
  })),
};
const secciones = armarSecciones(pdf);
const texto = JSON.stringify(secciones);
comprobar(
  "el PDF marca «Así se va a bordar» como la que se envía",
  texto.includes(`la simulación con puntada${MARCA_AL_NT}`) &&
    !texto.includes(`recortado y limpio${MARCA_AL_NT}`),
);
comprobar("el PDF lo dice con palabras", texto.includes("Se envía al NT: «Así se va a bordar»"));
const json = JSON.parse((await armarPedidoJson(pdf, secciones)).texto) as {
  logotipos: { proceso: { pngAlNt?: { en: string; sha256: string } } }[];
};
const ref = json.logotipos[0]?.proceso.pngAlNt;
comprobar(
  "el pedido.json lleva la huella del PNG que viaja, no el binario",
  !!ref &&
    ref.en.includes("Se envía al NT (Así se va a bordar)") &&
    /^[0-9a-f]{64}$/.test(ref.sha256),
  JSON.stringify(ref),
);

/* 5 · LO QUE VIAJA AL NT LLEVA EL HILO QUE SE ELIGIÓ EN PANTALLA (Diego,
 * 2026-12-09: «sí se generó la imagen con el color de hilo nuevo, pero no lo
 * mandó con ese color hacia el NT»). El JPG salía de `arteAlNtDe(e).png` sin
 * pasar por el recoloreado de la pantalla. Se fija: (a) el PNG del que sale el
 * JPG es el recoloreado; (b) cambiar el hilo rehace el JPG; (c) el recoloreado
 * pinta de verdad el RGB del hilo; (d) `pvcatlogohil` lleva el hilo nuevo;
 * (e) el cierre está cableado a esa fuente. */
const hiloNuevo = CATALOGO_PARA_EMPAREJAR.find((h) => cveColorDelErp(h.clave) && leerRgb(h.rgb))!;
const hiloViejo = CATALOGO_PARA_EMPAREJAR.find(
  (h) => h.clave !== hiloNuevo.clave && cveColorDelErp(h.clave) && leerRgb(h.rgb),
)!;
const rgbViejo = leerRgb(hiloViejo.rgb)!;
const rgbNuevo = leerRgb(hiloNuevo.rgb)!;
const mapaSugerido: MapaDeHilos = {
  areas: [
    {
      id: "area-1",
      color: rgbViejo,
      poblacion: 1,
      hiloClave: hiloViejo.clave,
      hiloNombre: hiloViejo.nombre,
      hiloRgb: hiloViejo.rgb,
      origen: "sugerido",
      confianza: "alta",
      deltaE: 0,
    },
  ],
  confirmado: true,
  catalogoDemo: false,
};
const mapaElegido = asignarHilo(mapaSugerido, "area-1", hiloNuevo);
const PNG_PINTADO = "data:image/png;base64,PINTADO";
const llamadas: { png: string; mapa: MapaDeHilos }[] = [];
const recolorear = async (png: string, mapa: MapaDeHilos) => {
  llamadas.push({ png, mapa });
  return PNG_PINTADO;
};

comprobar(
  "sin hilo elegido a mano, el arte viaja tal cual y no se recolorea",
  (await pngAlNtConHilos(base, mapaSugerido, recolorear)).png === PNG_A && llamadas.length === 0,
);
comprobar(
  "con hilo elegido, el PNG del JPG es el recoloreado de la pantalla",
  (await pngAlNtConHilos(base, mapaElegido, recolorear)).png === PNG_PINTADO &&
    llamadas.length === 1 &&
    llamadas[0]!.png === PNG_A &&
    llamadas[0]!.mapa === mapaElegido,
);
comprobar(
  "«Así se va a bordar» también viaja con el hilo elegido",
  (await pngAlNtConHilos(bordar, mapaElegido, recolorear)).png === PNG_PINTADO &&
    llamadas[1]?.png === PNG_B,
);
comprobar(
  "si el recoloreado falla, viaja el arte como estaba (nunca sin imagen)",
  (
    await pngAlNtConHilos(base, mapaElegido, async () => {
      throw new Error("lienzo");
    })
  ).png === PNG_A,
);
comprobar(
  "cambiar el hilo cambia la llave del JPG (se rehace)",
  huellaDelArteAlNt(base, mapaSugerido) !== huellaDelArteAlNt(base, mapaElegido) &&
    huellaDelArteAlNt(base, null) === huellaDelArteAlNt(base, mapaSugerido),
);
comprobar(
  "el mapa que viaja es el del primer uso que lo traiga",
  mapaAlNtDe([{ eleccion: {} }, { eleccion: { mapaHilos: mapaElegido } }]) === mapaElegido &&
    mapaAlNtDe([{ eleccion: {} }]) === null,
);
/* El recoloreado real, sobre dos píxeles del color del área. */
const px = new Uint8ClampedArray([
  rgbViejo.r,
  rgbViejo.g,
  rgbViejo.b,
  255,
  rgbViejo.r,
  rgbViejo.g,
  rgbViejo.b,
  255,
]);
const tocados = recolorearPixeles(px, mapaElegido.areas, mapaElegido, null);
comprobar(
  "el recoloreado deja los píxeles con el RGB del hilo elegido",
  tocados === 2 && px[0] === rgbNuevo.r && px[1] === rgbNuevo.g && px[2] === rgbNuevo.b,
  `${px[0]},${px[1]},${px[2]} vs ${rgbNuevo.r},${rgbNuevo.g},${rgbNuevo.b}`,
);
/* Los hilos del alta: el plan manda el elegido, no el que se sugirió. */
const conHilo: Partida[] = partidas.map((p) => ({
  ...p,
  renglones: p.renglones.map((r) => ({
    ...r,
    elecciones: Object.fromEntries(
      Object.entries(r.elecciones).map(([k, e]) => [
        k,
        e.arteDelCliente ? { ...e, mapaHilos: mapaElegido } : e,
      ]),
    ),
  })),
}));
const altaConHilo = altasDeLasPartidas(encabezado, conHilo, () => "Bordado" as never)[0];
const clavesDelAlta = altaConHilo?.entrada?.hilos.map((h) => h.clave) ?? [];
comprobar(
  "el alta lleva el hilo elegido y no el sugerido",
  clavesDelAlta.includes(hiloNuevo.clave) && !clavesDelAlta.includes(hiloViejo.clave),
  clavesDelAlta.join(","),
);
const pvConHilo = seccionLogotipos({
  registro: { solicitud: { cliente: { clave: "C1" } } },
  altas: altaConHilo?.entrada ? [altaConHilo.entrada] : [],
} as never).datos.pvcatlogotipos[0];
comprobar(
  "pvcatlogohil lleva el cve_color del hilo elegido",
  pvConHilo?.pvcatlogohil.length === 1 &&
    pvConHilo.pvcatlogohil[0]!.cve_color === cveColorDelErp(hiloNuevo.clave),
  JSON.stringify(pvConHilo?.pvcatlogohil),
);
/* El cableado: el JPG del cierre y su llave salen de esta fuente. */
const cierre = readFileSync(
  new URL("../../src/components/flujo/Paso4Cerrar.tsx", import.meta.url),
  "utf8",
);
comprobar(
  "el cierre arma el JPG con pngAlNtConHilos y el recoloreado de la pantalla",
  /pngAlNtConHilos\(logotipo\.eleccion, mapa, arteConHilosListo\)/.test(cierre) &&
    /huellaDelArteAlNt\(e, mapa\)/.test(cierre),
);

/* 6 · EL HILO ELEGIDO VALE PARA TODAS LAS PIEZAS DE LA MISMA COMBINACIÓN de ese
 * logotipo en todo el pedido (2026-12-09; relajado el 2026-12-21 por el
 * comentario 8 de sucursal: antes era «para todo el pedido» a secas). Sin
 * combinaciones de hilo —el caso de abajo— todas las piezas son de la BASE y
 * la regla es la misma de siempre; con ellas, cada combinación es su propia
 * clave del NT (`reglas-combinaciones-de-hilo-en-pantalla.ts`).
 * El mismo logotipo nuevo en dos prendas y en un grupo de piezas apartado; el
 * hilo se cambia en el estudio de la SEGUNDA prenda. Guardado sólo ahí (como
 * hacía el estudio), el alta toma el mapa del primer uso: viajan los hilos de
 * antes. Con `conMapaEnElLogotipo` todos los usos de ESE logotipo lo llevan y
 * nada más se toca. */
const usoNuevo: Eleccion = { ...base, mapaHilos: mapaSugerido };
const otroTamano: Eleccion = { ...usoNuevo, tamano: "chico" };
const otroArte: Eleccion = { ...usoNuevo, logoNombre: PNG_B };
const deCatalogo: Eleccion = {
  ...ELECCION_INICIAL,
  logo: "L000123",
  logoNombre: "Logo de catálogo",
  tipo: "Bordado",
  tamano: "mediano",
  mapaHilos: mapaSugerido,
};
const unTexto: Eleccion = {
  ...ELECCION_INICIAL,
  modo: "texto",
  texto: { ...ELECCION_INICIAL.texto, texto: "CHEF MARIO" },
};
const renglon = (sku: string, elecciones: Record<string, Eleccion>, extra: object = {}) => ({
  ...partidas[0]!.renglones[0]!,
  sku,
  cantidad: 4,
  elecciones,
  ...extra,
});
const dosPrendas: Partida[] = [
  {
    ...partidas[0]!,
    id: "a",
    renglones: [renglon("A32", { "0101PI": usoNuevo, "0102PD": otroTamano, "0201ES": unTexto })],
  },
  {
    ...partidas[0]!,
    id: "b",
    renglones: [
      renglon(
        "B32",
        { "0101PI": usoNuevo, "0102PD": deCatalogo, "0201ES": otroArte },
        { grupos: [{ id: "g2", cantidad: 1, elecciones: { "0101PI": usoNuevo } }] },
      ),
    ],
  },
] as Partida[];
const hilosQueViajan = (ps: Partida[]) =>
  altasDeLasPartidas(encabezado, ps, () => "Bordado" as never)
    .find((a) => a.entrada?.llaveDeLogo && a.entrada.anchoCm === 8 && a.imagenAlNt)
    ?.entrada?.hilos.map((h) => h.clave) ?? [];
/* Como guardaba el estudio: sólo el juego activo de la prenda abierta. */
const soloEnLaSegunda = dosPrendas.map((p) =>
  p.id === "b"
    ? {
        ...p,
        renglones: p.renglones.map((r) => ({
          ...r,
          elecciones: {
            ...r.elecciones,
            "0101PI": { ...r.elecciones["0101PI"]!, mapaHilos: mapaElegido },
          },
        })),
      }
    : p,
);
comprobar(
  "el defecto: guardado sólo en la segunda prenda, al NT viajan los hilos de antes",
  hilosQueViajan(soloEnLaSegunda).join() === hiloViejo.clave,
  hilosQueViajan(soloEnLaSegunda).join(),
);
const enTodo = conMapaEnElLogotipo(soloEnLaSegunda, usoNuevo, mapaElegido);
comprobar(
  "con el hilo en todo el logotipo, al NT viaja el hilo elegido",
  hilosQueViajan(enTodo).join() === hiloNuevo.clave,
  hilosQueViajan(enTodo).join(),
);
const [pa, pb] = [enTodo[0]!.renglones[0]!, enTodo[1]!.renglones[0]!];
comprobar(
  "lo llevan la otra prenda, la abierta y el grupo de piezas apartado",
  pa.elecciones["0101PI"]!.mapaHilos === mapaElegido &&
    pb.elecciones["0101PI"]!.mapaHilos === mapaElegido &&
    pb.grupos?.[0]?.elecciones["0101PI"]?.mapaHilos === mapaElegido,
);
comprobar(
  "la imagen sale con ese mismo mapa (previa, hilos y JPG coinciden)",
  mapaAlNtDe([{ eleccion: pa.elecciones["0101PI"]! }, { eleccion: pb.elecciones["0101PI"]! }]) ===
    mapaElegido,
);
comprobar(
  "no toca otro tamaño del mismo arte, otro arte, un logotipo del catálogo ni un texto",
  pa.elecciones["0102PD"] === otroTamano &&
    pa.elecciones["0201ES"] === unTexto &&
    pb.elecciones["0102PD"] === deCatalogo &&
    pb.elecciones["0201ES"] === otroArte,
);
comprobar(
  "un logotipo del catálogo o un texto de referencia no propaga nada",
  conMapaEnElLogotipo(dosPrendas, deCatalogo, mapaElegido) === dosPrendas &&
    conMapaEnElLogotipo(dosPrendas, unTexto, mapaElegido) === dosPrendas,
);
comprobar(
  "la identidad es la del plan (una sola definición)",
  esElMismoLogoNuevo(usoNuevo)({ ...usoNuevo, descripcion: "OTRO NOMBRE" }) &&
    llaveDelLogoNuevoDelPlan === llaveDelLogoNuevo,
);
const estudio = readFileSync(
  new URL("../../src/components/flujo/paso3/Logo.tsx", import.meta.url),
  "utf8",
);
comprobar(
  "el estudio de hilos guarda el mapa en todo el logotipo",
  /parcharLogotipo\(esElMismoLogoNuevo\(el\), parcheDeMapa\(m\)\)/.test(estudio),
);
/* 7 · AUDITORÍA 2026-12-09 · la hoja «Editar esta prenda» también guarda el
 * hilo de un logotipo NUEVO en todo el pedido (una clave, una imagen, un juego
 * de hilos); un logotipo del catálogo sigue por prenda (definido 2026-10-21). */
const hoja = readFileSync(
  new URL("../../src/components/flujo/cierre/HilosDeLaPrenda.tsx", import.meta.url),
  "utf8",
);
comprobar(
  "la hoja guarda el hilo de un logotipo nuevo en todos sus usos",
  /if \(esLogoNuevo\(e\)\) return parcharLogotipo\(esElMismoLogoNuevo\(e\), parcheDeMapa\(mapa\)\);/.test(
    hoja,
  ),
);
comprobar(
  "y el de un logotipo del catálogo sigue por prenda (`conMapaEnLaPartida`)",
  /return actualizarPartida\(partida\.id, \{[\s\S]*conMapaEnLaPartida\(partida, posicion, logo, mapa\)/.test(
    hoja,
  ),
);
comprobar(
  "las dos llamadas a guardar pasan la elección (con y sin firma)",
  /guardar\(b\.posicion, e\.logo, nuevo, e\)/.test(hoja) &&
    /guardar\(porCambiar\.posicion, porCambiar\.logo, porCambiar\.mapa, porCambiar\.eleccion\)/.test(
      hoja,
    ),
);

/* 8 · AUDITORÍA 2026-12-09 · un recoloreado que falla se DICE y no se guarda. */
const fallido = await pngAlNtConHilos(base, mapaElegido, async () => null);
comprobar(
  "recoloreado que no pinta nada: viaja el arte de antes, marcado «sin el hilo»",
  fallido.png === PNG_A && fallido.sinElHilo === true,
);
comprobar(
  "sin hilo elegido a mano no hay nada que marcar",
  (await pngAlNtConHilos(base, mapaSugerido, recolorear)).sinElHilo === false &&
    (await pngAlNtConHilos(base, mapaElegido, recolorear)).sinElHilo === false,
);
comprobar(
  "el aviso dice qué pasa y qué hacer, sin «logo» suelto",
  /logotipo va sin el hilo elegido; vuelve a intentarlo/.test(AVISO_IMAGEN_SIN_EL_HILO) &&
    !/\blogos?\b/i.test(AVISO_IMAGEN_SIN_EL_HILO),
);
comprobar(
  "el cierre lo enseña como pendiente con reintento",
  /sinElHilo: true/.test(cierre) &&
    /data-testid="imagen-sin-el-hilo"/.test(cierre) &&
    /\{AVISO_IMAGEN_SIN_EL_HILO\}/.test(cierre) &&
    /onClick=\{reintentarJpgs\}/.test(cierre),
);
const recoloreado = readFileSync(
  new URL("../../src/lib/arte-con-hilos.ts", import.meta.url),
  "utf8",
);
comprobar(
  "la caché del recoloreado no guarda fallos ni `null` del camino al NT",
  !/\.catch\(\(\) => null\)\s*\.then\(\(r\) => \{\s*cache\.set/.test(recoloreado) &&
    /if \(r\) \{\s*cache\.set\(llave, r\);/.test(recoloreado) &&
    /fallidos\.set\(llave/.test(recoloreado),
);

if (fallas > 0) {
  console.log(`\nreglas-imagen-al-nt: ${fallas} falla(s)`);
  process.exit(1);
}
console.log("\nreglas-imagen-al-nt: ok");
