import { ELECCION_INICIAL, type ArteAjustado, type Eleccion, type Partida } from "@/lib/calculo";
import { arteAlNtDe, MOTIVO_SIN_PUNTADA } from "@/lib/imagen-al-nt";
import { cambioLoQueSeVio, huellaDeBordado } from "@/lib/evidencia-preview";
import { altasDeLasPartidas, planDelEnvio } from "@/lib/erp/plan-json";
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

if (fallas > 0) {
  console.log(`\nreglas-imagen-al-nt: ${fallas} falla(s)`);
  process.exit(1);
}
console.log("\nreglas-imagen-al-nt: ok");
