import { aroDeTrabajoDe } from "@/lib/erp/aro-de-trabajo";
import {
  aroMaximoDe,
  aroParaLaPosicion,
  arosQueAdmite,
  medidaEnOtroAro,
  noCabeEnLaPosicion,
  topeDeLaPosicionElegida,
  topeDePosicion,
  topePorClave,
} from "@/lib/aro-posicion";
import { POSICIONES_PREVIA, POSICION_DEFAULT } from "@/lib/bordado";
import { AROS_CONOCIDOS } from "@/lib/medidas-aro";

/* El aro depende de DÓNDE va el bordado.
 *
 * Reportado desde mostrador: se subió una foto y la plataforma la escaló a un
 * aro de 28 cm. Ese bastidor existe, pero no se puede montar en un pecho ni en
 * una manga: el catálogo real topa el pecho en 13 cm y la manga en 11.
 */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\n— El tope sale del catálogo real, con su modo —");

const manga = topeDePosicion({
  sublinea: "01",
  clave: "EX",
  descripcion: "BORDADO LOGO MANGA DERECHA",
  usos: 99,
  diametro: 11,
  ancho: null,
  alto: null,
});
comprobar("una manga se mide por aro", manga?.modo === "diametro");
comprobar("y su aro es de 11 cm", manga?.modo === "diametro" && manga.aroCm === 11);

const espalda = topeDePosicion({
  sublinea: "03",
  clave: "B8",
  descripcion: "LOGOTIPO ESPALDA CENTRADO",
  usos: 99,
  diametro: null,
  ancho: 28,
  alto: 27,
});
comprobar("una espalda se mide en centímetros libres", espalda?.modo === "ancho-y-alto");

const mixta = topeDePosicion({
  sublinea: "05",
  clave: "B2",
  descripcion: "LOGOTIPO IMPRESO MANGA DERECHA",
  usos: 99,
  diametro: 11,
  ancho: 11,
  alto: 13,
});
comprobar("con aro y alto, el aro manda en el ancho", mixta?.modo === "diametro-en-ancho");

const sinMedida = topeDePosicion({
  sublinea: "01",
  clave: "ZZ",
  descripcion: "SIN MEDIDA CAPTURADA",
  usos: 0,
  diametro: null,
  ancho: null,
  alto: null,
});
comprobar("sin medida NO se inventa un tope", sinMedida === null);

console.log("\n— Qué bastidores se pueden montar de verdad —");

/* El pecho se pide por el camino que usa la pantalla, no por la clave suelta:
 * el renglón representativo del encuadre es de IMPRESO y se mide en
 * centímetros, pero los renglones de BORDAR del pecho traen aro de 13 — y es el
 * aro el que manda cuando el trabajo es bordado. Por ahí se colaba el de 28. */
const pecho = topeDeLaPosicionElegida(POSICION_DEFAULT.clave);
comprobar("el pecho izquierdo se mide con aro", pecho?.modo === "diametro");
comprobar("y su aro es de 13 cm", pecho?.modo === "diametro" && pecho.aroCm === 13);
comprobar(
  "el renglón suelto de impreso decía otra cosa: por eso se pregunta por el encuadre",
  topePorClave(POSICION_DEFAULT.clave)?.modo === "ancho-y-alto",
);
comprobar(
  "una manga que se mide con aro de 11 no admite el de 13",
  manga !== null && aroMaximoDe(manga) === 11,
  manga !== null ? arosQueAdmite(manga).join(", ") : "",
);
comprobar("y menos el de 28", manga !== null && !arosQueAdmite(manga).includes(28));
comprobar(
  "una espalda en centímetros libres no topa el bastidor: lo topa la medida",
  espalda !== null && aroMaximoDe(espalda) === 28,
);

console.log("\n— El aro cambia la medida, y por eso lo decide la posición —");

comprobar(
  "10 cm en el aro de 28 miden menos en el de 13",
  Math.abs((medidaEnOtroAro(10, 28, 13) ?? 0) - (10 * 17) / 32) < 1e-9,
  String(medidaEnOtroAro(10, 28, 13)),
);
comprobar("y en el mismo aro no cambia", medidaEnOtroAro(10, 13, 13) === 10);
comprobar("un aro que no existe no da número", medidaEnOtroAro(10, 28, 20) === null);

console.log("\n— El caso del reporte: una foto grande sobre un pecho —");

/* Medido con el aro de 28 el logotipo sale de 30 × 20 cm. En un pecho de
 * 13 × 13 eso es imposible; con el aro de 13 el mismo arte mide 15.9 × 10.6, y
 * sigue sin entrar de ancho. */
const grandeEnPecho = aroParaLaPosicion(pecho, Math.hypot(30, 20));
comprobar("NUNCA sale el aro de 28", grandeEnPecho.aro !== 28);
comprobar(
  "sale el mayor que la posición admite, el de 13",
  grandeEnPecho.aro === 13,
  `aro ${grandeEnPecho.aro}`,
);
comprobar(
  "y se avisa que el logotipo pide más",
  grandeEnPecho.motivo !== null,
  grandeEnPecho.motivo ?? "",
);
comprobar(
  "el aviso propone la salida real",
  (grandeEnPecho.motivo ?? "").includes("cambiar de posición"),
);

/* Cuando no entra en NINGUNO, ahí sí se dice. Una manga topa en 11 cm y este
 * arte mide 60 × 40 en el aro grande: ni en el más chico baja de 11. */
const imposible = aroParaLaPosicion(manga, Math.hypot(60, 40));
comprobar("un arte enorme en una manga tampoco entra", imposible.motivo !== null);
comprobar("y topa en el aro de 11", imposible.aro === 11);

const grandeEnEspalda = aroParaLaPosicion(espalda, Math.hypot(20, 15));
comprobar("un arte grande en una espalda sí entra", grandeEnEspalda.motivo === null);
comprobar("y con el bastidor de 28, que ahí sí se monta", grandeEnEspalda.aro === 28);

/* 2026-12-14 (reporte del Ing. Matías) · AQUÍ SE FIJABA «un logotipo chico en
 * pecho se monta en el aro de 5.5». Contradice al NT: el aro es el de la
 * POSICIÓN (tipo de prenda × clave completa × talla), no el del tamaño del
 * logotipo (MME:736-759). `aroParaLaPosicion` queda sólo para cuando NO hay
 * posición (alta suelta); con posición manda `aroDeTrabajoDe`
 * (`erp/aro-de-trabajo.ts`, regla `reglas-aro-de-trabajo.ts`). Las claves de
 * 2 letras que prueba el resto de este archivo son las del laboratorio. */
const chicoEnPecho = aroDeTrabajoDe([
  {
    clave: "0801DZ",
    tallas: ["CH"],
    medidaEnTalla: () => ({ cDiametro: "S", vDiametro: "", ancho: null, alto: null, diametro: 13 }),
  },
]);
comprobar(
  "un logotipo chico en un pecho de aro 13 se trabaja en el aro de 13, no en el de 5.5",
  chicoEnPecho.aroCm === 13,
  `aro ${chicoEnPecho.aroCm}`,
);
const chico = aroParaLaPosicion(null, Math.hypot(4, 3));
comprobar(
  "sin posición (alta suelta) sigue «el más chico donde cabe», y sin aviso",
  chico.aro === 5.5 && chico.motivo === null,
);

const mediano = aroParaLaPosicion(pecho, Math.hypot(8, 6));
comprobar(
  "uno mediano se monta en el aro donde cabe, sin pasarse del de la posición",
  mediano.aro !== null && mediano.aro <= 13 && mediano.motivo === null,
  `aro ${mediano.aro}`,
);

console.log("\n— Ya medido: ¿cabe o no cabe? —");

comprobar("4 × 3 cm cabe en un pecho", noCabeEnLaPosicion(pecho, 4, 3) === null);
const noCabe = noCabeEnLaPosicion(pecho, 20, 18);
comprobar("20 × 18 cm no", noCabe !== null);
comprobar(
  "y el motivo dice el lado que se pasa y el tope",
  (noCabe ?? "").includes("20") && (noCabe ?? "").includes("13"),
  noCabe ?? "",
);
comprobar("sin tope no se bloquea nada", noCabeEnLaPosicion(null, 100, 100) === null);
comprobar("una espalda sí aguanta 20 × 18", noCabeEnLaPosicion(espalda, 20, 18) === null);
comprobar("pero no 30 × 30", noCabeEnLaPosicion(espalda, 30, 30) !== null);

console.log("\n— Las cinco posiciones de la pantalla, con un arte grande —");

for (const p of POSICIONES_PREVIA) {
  const tope = topeDeLaPosicionElegida(p.clave);
  const r = aroParaLaPosicion(tope, Math.hypot(30, 20));
  const entra = tope === null || noCabeEnLaPosicion(tope, 30, 20) === null;
  comprobar(
    `${p.nombre} (tope ${p.maxCm ?? "—"} cm): ${entra ? "lo acepta" : "no lo acepta"}`,
    entra || r.motivo !== null || (r.aro !== null && r.aro < 28),
    r.motivo ? "y avisa" : `aro ${r.aro}`,
  );
}

comprobar(
  "en ninguna posición de pecho o manga sale el aro de 28 con un arte grande",
  POSICIONES_PREVIA.filter((p) => /pecho|manga/i.test(p.nombre)).every(
    (p) => aroParaLaPosicion(topeDeLaPosicionElegida(p.clave), Math.hypot(30, 20)).aro !== 28,
  ),
);
comprobar(
  "y ninguna posición se queda callada con un logotipo que no cabe",
  POSICIONES_PREVIA.every((p) => {
    const tope = topeDeLaPosicionElegida(p.clave);
    return (
      aroParaLaPosicion(tope, Math.hypot(30, 20)).motivo !== null ||
      noCabeEnLaPosicion(tope, 30, 20) !== null
    );
  }),
);
comprobar(
  "y el aro de 28 sigue existiendo: no se borró, solo dejó de salir donde no cabe",
  AROS_CONOCIDOS.includes(28),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
