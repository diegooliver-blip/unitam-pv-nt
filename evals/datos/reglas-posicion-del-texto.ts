/* Dónde va el texto, preguntado (Diego, 2026-12-09). src/lib/posicion-del-texto.ts.
 * Descripciones REALES del catálogo de posiciones del ERP
 * (datos-reales/derivados/erp-posiciones-por-prenda.json), filtradas como en
 * pantalla por `posicionesDeTextoPermitidas`.
 *   npx tsx evals/datos/reglas-posicion-del-texto.ts */
import { readFileSync } from "node:fs";
import {
  destinoDelTexto,
  lugarDeLaClave,
  lugaresDelTexto,
  repartoDeLugares,
  TOPE_DE_LUGARES_A_LA_VISTA,
  textoDeMuestra,
  type ZonaParaUbicar,
} from "@/lib/posicion-del-texto";
import { posicionesDeTextoPermitidas, type ClaveDeTexto } from "@/lib/texto-reparto";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

type Pos = { claveCompleta: string; descr: number };
type Json = {
  textos: string[];
  tiposPrenda: {
    clase: string;
    skusPadre: string[];
    vistas: { regiones: { nombre: string; posiciones: Pos[] }[] }[];
  }[];
};
const j = JSON.parse(
  readFileSync("datos-reales/derivados/erp-posiciones-por-prenda.json", "utf8"),
) as Json;

/** Las zonas de texto del pecho de una prenda para una clave, como en pantalla. */
function zonasDe(skuPadre: string, clave: ClaveDeTexto, ocupadas: string[] = []): ZonaParaUbicar[] {
  const tp = j.tiposPrenda.find((t) => t.skusPadre.some((s) => skuPadre.startsWith(s)))!;
  const vistas = new Map<string, { clave: string; descripcion: string; fila: string }>();
  for (const v of tp.vistas)
    for (const r of v.regiones)
      for (const p of r.posiciones) {
        /* El pecho de la camisa es la región «Arriba de la Bolsa …» del ERP. */
        const fila = !/^(Arriba de la Bolsa|Pecho)/i.test(r.nombre)
          ? r.nombre
          : /izq/i.test(r.nombre)
            ? "Pecho izquierdo"
            : "Pecho derecho";
        if (!vistas.has(p.claveCompleta))
          vistas.set(p.claveCompleta, {
            clave: p.claveCompleta,
            descripcion: j.textos[p.descr] ?? "",
            fila,
          });
      }
  return posicionesDeTextoPermitidas(
    [...vistas.values()].filter((c) => /Pecho/.test(c.fila)),
    clave,
  ).map((p) => ({
    clave: p.clave,
    descripcion: p.descripcion,
    fila: p.fila,
    lado: p.lado,
    relacion: p.relacionConLogo,
    ocupada: ocupadas.includes(p.clave),
  }));
}

const CAMISA = "CACSML0A2203C";
const sinLogo = () => null;
const logoIzq = (fila: string) => (fila === "Pecho izquierdo" ? "080601" : null);

console.log("— Sin logotipo: un lugar por cada posición de texto del ERP —");
const z6 = zonasDe(CAMISA, "LG006A");
const l6 = lugaresDelTexto(z6, sinLogo);
comprobar("hay posiciones de texto reales para LG006A", z6.length > 0, String(z6.length));
comprobar(
  "tantos lugares como posiciones (ninguna se esconde ni se inventa)",
  l6.length === z6.length && l6.every((l) => l.tipo === "libre"),
  `${l6.length} de ${z6.length}`,
);
comprobar(
  "toda clave ofrecida es una posición de texto permitida del ERP",
  l6.every((l) => l.tipo === "libre" && z6.some((z) => z.clave === l.zona.clave)),
);
comprobar(
  "sólo pecho izquierdo y derecho",
  l6.every((l) => /^Pecho (izquierdo|derecho)/.test(l.nombre)),
  [...new Set(l6.map((l) => l.fila))].join(),
);
const libre = l6.find((l) => !l.ocupada)!;
const dLibre = destinoDelTexto(libre, null);
comprobar(
  "un lugar libre va a SU clave, sin lado ni separación",
  dLibre?.clave === (libre.tipo === "libre" ? libre.zona.clave : "") &&
    dLibre.lado === null &&
    dLibre.separacionCm === null,
);

console.log("— Con logotipo en el pecho izquierdo: se pregunta arriba o abajo —");
const conLogo = lugaresDelTexto(z6, logoIzq);
const izq = conLogo.filter((l) => l.fila === "Pecho izquierdo");
comprobar(
  "el pecho con logotipo es UN lugar «junto al logotipo»",
  izq.length === 1 && izq[0]!.tipo === "junto-al-logotipo",
  String(izq.length),
);
comprobar(
  "el otro pecho sigue con sus posiciones del ERP",
  conLogo.filter((l) => l.fila === "Pecho derecho").every((l) => l.tipo === "libre") &&
    conLogo.some((l) => l.fila === "Pecho derecho"),
);
const junto = izq[0]!;
comprobar(
  "sin contestar arriba/abajo NO hay destino (se pregunta, no se supone)",
  destinoDelTexto(junto, null) === null,
);
const arr = destinoDelTexto(junto, "arriba");
const aba = destinoDelTexto(junto, "abajo");
comprobar(
  "LG006A arriba → 0803O5, lado arriba",
  arr?.clave === "0803O5" && arr.lado === "arriba",
  arr?.clave,
);
comprobar(
  "LG006A abajo → clave exacta «abajo del logotipo»",
  ["0801DH", "080701"].includes(aba?.clave ?? "") && aba?.exacta === true && aba.lado === "abajo",
  aba?.clave,
);
comprobar("arriba y abajo son claves distintas del ERP", !!arr && !!aba && arr.clave !== aba.clave);
comprobar(
  "la separación es la del ERP o la mínima (0.5); nunca «5 cm»",
  arr?.separacionCm === 0.5 && aba?.separacionCm === 0.5,
  `${arr?.separacionCm} / ${aba?.separacionCm}`,
);
comprobar(
  "la separación que ya traía el texto se respeta al cambiar de lugar",
  destinoDelTexto(junto, "abajo", 2)?.separacionCm === 2,
);
/* Auditoría 2026-12-09 · un texto dejado a medias (vacío) se vuelve a preguntar
 * y su casilla no cuenta como ocupada. */
{
  const editor = readFileSync(
    new URL("../../src/components/flujo/paso3/Editor.tsx", import.meta.url),
    "utf8",
  );
  comprobar(
    "«sin ubicar» sale del dato: un texto vacío vuelve a preguntar «¿Dónde va?» aunque el estado local se haya perdido",
    /!el\.texto\.texto\.trim\(\)\s*\? \{ clave: enfocada, puesto: false, fila: null \}\s*: null;/.test(
      editor,
    ),
  );
  comprobar(
    "una casilla con texto vacío no cuenta como posición ocupada al ubicar",
    !/ocupada: o\.clave !== enfocada && Boolean\(renglon\.elecciones\[o\.clave\]\)/.test(editor) &&
      (
        editor.match(
          /ocupada: o\.clave !== enfocada && conContenido\(renglon\.elecciones\[o\.clave\]\)/g,
        ) ?? []
      ).length === 2,
  );
}
/* Auditoría 2026-12-09 · de arriba a abajo es OTRA clave: no hereda la separación. */
comprobar(
  "mismo lado: la separación del texto se conserva",
  destinoDelTexto(junto, "abajo", 2, "abajo")?.separacionCm === 2,
);
comprobar(
  "cambia de lado (arriba → abajo): manda la separación de la clave nueva, no la anterior",
  destinoDelTexto(junto, "abajo", 2, "arriba")?.separacionCm === aba?.separacionCm &&
    destinoDelTexto(junto, "arriba", 2, "abajo")?.separacionCm === arr?.separacionCm,
  `${destinoDelTexto(junto, "abajo", 2, "arriba")?.separacionCm}`,
);
comprobar(
  "texto que no estaba junto a un logotipo (sin lado): tampoco hereda",
  destinoDelTexto(junto, "abajo", 2, null)?.separacionCm === aba?.separacionCm,
);
comprobar(
  "la pantalla le dice a `destinoDelTexto` el lado de hoy",
  readFileSync(
    new URL("../../src/components/flujo/paso3/texto/DondeVaElTexto.tsx", import.meta.url),
    "utf8",
  ).includes("destinoDelTexto(conLogo, lado, separacionActualCm, ladoActual)"),
);
comprobar(
  "el nombre dice el lado: «Pecho izquierdo · arriba del logotipo»",
  arr?.nombre === "Pecho izquierdo · arriba del logotipo",
  arr?.nombre,
);

console.log("— LG007A (2 renglones): el ERP no tiene «abajo del logo» de dos textos —");
const z7 = zonasDe(CAMISA, "LG007A");
const j7 = lugaresDelTexto(z7, logoIzq).find((l) => l.tipo === "junto-al-logotipo")!;
const a7 = destinoDelTexto(j7, "arriba");
const b7 = destinoDelTexto(j7, "abajo");
comprobar("arriba → 0806LF exacta", a7?.clave === "0806LF" && a7.exacta, a7?.clave);
comprobar(
  "abajo → 0806HQ general, NO exacta (la pantalla lo dice)",
  b7?.clave === "0806HQ" && b7.exacta === false,
  b7?.clave,
);

console.log("— Ocupadas y la clave actual —");
const ocup = lugaresDelTexto(zonasDe(CAMISA, "LG007A", ["0806HQ", "0806LF"]), logoIzq).find(
  (l) => l.tipo === "junto-al-logotipo",
)!;
comprobar(
  "con las dos claves ocupadas, el lugar sale ocupado y sin destino",
  ocup.ocupada &&
    destinoDelTexto(ocup, "arriba") === null &&
    destinoDelTexto(ocup, "abajo") === null,
);
const actual = lugaresDelTexto(
  zonasDe(CAMISA, "LG007A", ["0806HQ", "0806LF"]),
  logoIzq,
  "0806LF",
).find((l) => l.tipo === "junto-al-logotipo")!;
comprobar(
  "la clave donde ya vive el texto no cuenta como ocupada",
  destinoDelTexto(actual, "arriba")?.clave === "0806LF",
);
const unaOcupada = lugaresDelTexto(zonasDe(CAMISA, "LG006A", [z6[0]!.clave]), sinLogo);
comprobar(
  "sin logotipo, una posición ocupada sale ocupada y sin destino",
  unaOcupada[0]!.ocupada && destinoDelTexto(unaOcupada[0]!, null) === null,
);

console.log("— «Va en …» —");
comprobar(
  "la clave «abajo del logotipo» pertenece al lugar junto al logotipo de su pecho",
  lugarDeLaClave(conLogo, z6, aba!.clave)?.id === junto.id,
);
comprobar("una clave ajena no tiene lugar", lugarDeLaClave(conLogo, z6, "999999") === null);
comprobar(
  "la muestra tiene los renglones de la clave",
  textoDeMuestra(1).split("\n").length === 1 && textoDeMuestra(2).split("\n").length === 2,
);

console.log("— Primero las principales, el resto tras «Más lugares» —");
{
  const sinUsos = repartoDeLugares(l6, () => null);
  comprobar(
    "nunca se pierde un lugar: principales + resto = todos",
    sinUsos.principales.length + sinUsos.resto.length === l6.length,
    `${sinUsos.principales.length} + ${sinUsos.resto.length} de ${l6.length}`,
  );
  comprobar(
    `a la vista quedan a lo más ${TOPE_DE_LUGARES_A_LA_VISTA}`,
    sinUsos.principales.length <= TOPE_DE_LUGARES_A_LA_VISTA,
  );
  const filas6 = [...new Set(l6.map((l) => l.fila))];
  comprobar(
    "cada pecho tiene un lugar a la vista",
    filas6.every((f) => sinUsos.principales.some((l) => l.fila === f)),
    filas6.join(", "),
  );
  /* Con usos: la más usada de su pecho sube aunque el ERP la traiga al final. */
  const libres = l6.filter((l) => l.tipo === "libre");
  const ultima = libres[libres.length - 1]!;
  const conUsos = repartoDeLugares(l6, (c) =>
    ultima.tipo === "libre" && c === ultima.zona.clave ? 50 : 0,
  );
  comprobar(
    "la posición con más usos reales queda a la vista",
    l6.length <= TOPE_DE_LUGARES_A_LA_VISTA || conUsos.principales.some((l) => l.id === ultima.id),
  );
  const rLogo = repartoDeLugares(conLogo, () => null);
  comprobar(
    "el pecho que ya lleva logotipo siempre queda a la vista",
    rLogo.principales.some((l) => l.tipo === "junto-al-logotipo"),
  );
  const pocos = l6.slice(0, 2);
  comprobar(
    "con pocos lugares no hay «Más lugares»",
    repartoDeLugares(pocos, () => null).resto.length === 0,
  );
}

console.log(fallas === 0 ? "\nTodo bien." : `\n${fallas} falla(s).`);
process.exit(fallas === 0 ? 0 : 1);
