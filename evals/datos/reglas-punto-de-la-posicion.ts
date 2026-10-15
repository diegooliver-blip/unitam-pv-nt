import {
  BAJADA_DEL_PECHO,
  delTipoDeBordado,
  desplazamientoDeLaPosicion,
  posicionDeClave,
  posicionesDelMapa,
} from "@/lib/mapa-de-posiciones";
import { CALIBRACION } from "@/lib/calibracion-de-dibujo";

/* EL PUNTO VERDE SIGUE A LA POSICIÓN EXACTA (Diego, 2026-10-08).
 *
 * Reportado: al escoger otra posición en «+posiciones» el punto verde no se
 * movía. El ERP abre con el clic derecho las posiciones de la REGIÓN
 * (`UscImagenPrendaPosicion.cs:281-371`) y no guarda coordenadas por posición;
 * la plataforma mueve el punto por región del ERP (espalda) y por el texto de
 * la descripción (`desplazamientoDeLaPosicion`, mapa-de-posiciones.ts).
 *
 * Casos reales: polo PLCSTPCJ6316C (Id_TipoPrenda 7) y blusa BLCG00DA2701C
 * (Id_TipoPrenda 1), regiones y posiciones de spu_RegionesPrendaPosic_Sel
 * (`erp-posiciones-por-prenda.json`). */

let fallas = 0;
const comprobar = (nombre: string, ok: boolean, detalle = "") => {
  console.log(`${ok ? "ok " : "FALLA"}  ${nombre}${detalle ? ` · ${detalle}` : ""}`);
  if (!ok) fallas++;
};
const punto = (clave: string, sku: string) => {
  const p = posicionDeClave(clave, sku);
  if (!p) throw new Error(`sin posición ${clave} en ${sku}`);
  return p;
};

const POLO = "PLCSTPCJ6316C";
const BLUSA = "BLCG00DA2701C";

/* Espalda de la polo: Cuello Espalda (PoscTop 0) < Bata Espalda (40) < Bajo
 * de la Bata Espalda (90). El punto respeta ese orden. */
const cuello = punto("0803B6", POLO); // LOGOTIPO PARTE ATRAS DEL CUELLO · región 18
const alta = punto("0803B8", POLO); // LOGOTIPO ESPALDA CENTRADO · región 21
const bata = punto("0801G9", POLO); // CENTRADO A 5 CM CUELLO HACIA ABAJO · región 19
const bastilla = punto("0803GD", POLO); // A 3 CM DE LA BASTILLA HACIA ARRIBA · región 21
comprobar(
  "las cuatro son de la fila Espalda",
  [cuello, alta, bata, bastilla].every((p) => p.nombre === "Espalda"),
);
comprobar(
  "cuello de atrás arriba de la bata",
  cuello.yPct < bata.yPct,
  `${cuello.yPct} < ${bata.yPct}`,
);
comprobar(
  "bajo de la bata debajo de la bata",
  alta.yPct > bata.yPct,
  `${alta.yPct} > ${bata.yPct}`,
);
comprobar("bastilla hasta abajo", bastilla.yPct > alta.yPct, `${bastilla.yPct} > ${alta.yPct}`);
comprobar("el cuello lo dice la región del ERP", cuello.origenDelPunto === "region-del-erp");
const izq = punto("0803C0", POLO); // COSTADO IZQUIERDO A 10 CM DEL CUELLO
const der = punto("0803C1", POLO); // COSTADO DERECHO A 10 CM DEL CUELLO
comprobar(
  "desde atrás el costado izquierdo cae a la izquierda de la foto",
  izq.xPct < 50 && der.xPct > 50,
  `${izq.xPct} / ${der.xPct}`,
);

/* Blusa: Cuello Atrás / Bata / Debajo de la Bata. */
const bCuello = punto("0803R0", BLUSA);
const bBata = punto("0803Q9", BLUSA);
const bBaja = punto("0803R8", BLUSA);
comprobar(
  "blusa: cuello < bata < espalda baja",
  bCuello.yPct < bBata.yPct && bBata.yPct < bBaja.yPct,
);

/* Frente: «arriba» sube el punto dentro de la misma región. */
const fila = posicionesDelMapa(BLUSA).find((f) => f.nombre === "Pecho izquierdo")!;
const arriba = punto("08012F", BLUSA); // BORDAR LOGOTIPO LADO IZQUIERDO ARRIBA
comprobar("pecho izq «arriba» sube", arriba.yPct < fila.yPct, `${arriba.yPct} < ${fila.yPct}`);
const costIzq = punto("08035J", POLO); // LOGO LADO IZQ AL COSTADO IZQUIERDO
const costDer = punto("08035I", POLO); // LOGO LADO IZQ AL COSTADO DERECHO
comprobar(
  "al costado izq / der se separan",
  costIzq.xPct > costDer.xPct,
  `${costIzq.xPct} > ${costDer.xPct}`,
);

/* Familia del pecho (Diego, 2026-10-15: «que el logotipo se acomode»): la
 * 1.ª y la 3.ª más usadas del pecho izquierdo de la polo son de regiones
 * distintas del ERP (arriba de la bolsa / bolsa) y no caen en el mismo punto. */
const kg = punto("0801KG", POLO); // lado izquierdo a 1 cm de la plaqueta
const nf = punto("0803NF", POLO); // lado izquierdo del botón hacia abajo
comprobar(
  "pecho: la 3.ª más usada cae más abajo que la 1.ª, mismo lado",
  nf.yPct > kg.yPct && nf.xPct === kg.xPct,
  `${kg.yPct} → ${nf.yPct}`,
);

/* La clave elegida es la que viaja: el punto cambia, la clave es la exacta. */
comprobar("la clave es la elegida", bastilla.clave === "0803GD" && cuello.clave === "0803B6");

/* Sin pista, el punto de la fila (no se inventa). */
const sinPista = punto("0803B8", POLO);
comprobar("sin pista de texto, el de la región", sinPista.xPct === 50);

/* «+posiciones» = el menú del clic derecho: TODAS las de la región. La manga
 * derecha de la blusa (región 3) trae 17 en el ERP. */
const filaManga = posicionesDelMapa(BLUSA).find((f) => f.nombre === "Manga derecha")!;
const manga = filaManga.grupos?.find((g) => g.nombre === "Manga derecha") ?? filaManga;
comprobar(
  "manga derecha de la blusa: 17 posiciones, sin tope de 5",
  manga.especificas.length === 17,
  String(manga.especificas.length),
);
/* Y su puño vive en el mismo «+posiciones» (Diego, 2026-10-13). */
comprobar(
  "manga derecha de la blusa: el puño derecho es un grupo de su +posiciones",
  (filaManga.grupos ?? []).some((g) => g.nombre === "Puño derecho") &&
    !posicionesDelMapa(BLUSA).some((f) => f.nombre === "Puño derecho"),
  (filaManga.grupos ?? []).map((g) => `${g.nombre}(${g.especificas.length})`).join(" · "),
);

/* «TEXTO» (Diego, 2026-10-08; UscImagenPrendaPosicion.cs:297-310): en la
 * espalda de la polo, al logotipo no se le ofrecen 03-C2 «bordar texto
 * centrado…» ni 03-PH «bordar texto 1 abajo del logotipo»; las demás siguen y
 * su punto se sigue moviendo igual. */
{
  const espalda = posicionesDelMapa(POLO).find((f) => f.nombre === "Espalda")!;
  const logo = delTipoDeBordado(espalda.especificas, "imagen").map((x) => x.clave);
  const texto = delTipoDeBordado(espalda.especificas, "texto").map((x) => x.clave);
  comprobar(
    "polo, espalda: el logotipo no ve 03-C2 ni 03-PH (dicen TEXTO)",
    !logo.includes("0803C2") && !logo.includes("0803PH") && logo.includes("0803B6"),
    logo.join(","),
  );
  comprobar(
    "polo, espalda: el texto ve sólo las de TEXTO",
    texto.slice().sort().join(",") === "0803C2,0803PH",
    texto.join(","),
  );
  comprobar(
    "una posición que el logotipo sí ve mueve el punto igual (cuello arriba)",
    punto("0803B6", POLO).yPct < punto("0803B8", POLO).yPct,
  );
}

/* SUB-POSICIONES DEL PECHO MEDIDAS (2026-10-15): bolsa, bajo la bolsa e
 * inferior bajan lo que miden las fotos con bolsa (camisa y blusa en
 * `calibracion-de-dibujo.ts`), no los +6/+12/+26 a ojo de 090125d. */
{
  const y = (familia: string, region: number) =>
    CALIBRACION[familia]?.regiones[region]?.yPct ?? NaN;
  const camisaPecho = y("PT_CAMISA", 71); // pechoIzq
  const blusaPecho = y("PT_BLUSA", 5); // pechoIzq
  const medidas = {
    bolsa: [y("PT_CAMISA", 82) - camisaPecho],
    bajoLaBolsa: [y("PT_CAMISA", 84) - camisaPecho, y("PT_BLUSA", 397) - blusaPecho],
    inferior: [y("PT_CAMISA", 86) - camisaPecho, y("PT_BLUSA", 8) - blusaPecho],
  };
  for (const [zona, ds] of Object.entries(medidas)) {
    const v = BAJADA_DEL_PECHO[zona as keyof typeof BAJADA_DEL_PECHO];
    comprobar(
      `pecho · ${zona}: +${v} a ±2 de lo medido en las fotos`,
      ds.every((d) => Number.isFinite(d) && Math.abs(d - v) <= 2),
      ds.join(", "),
    );
  }
  comprobar(
    "pecho · bolsa < bajo la bolsa < inferior",
    BAJADA_DEL_PECHO.bolsa < BAJADA_DEL_PECHO.bajoLaBolsa &&
      BAJADA_DEL_PECHO.bajoLaBolsa < BAJADA_DEL_PECHO.inferior,
  );
  /* Las regiones del ERP de esas zonas mueven el punto con la bajada medida. */
  const fila = { nombre: "Pecho izquierdo" };
  const dy = (idRegion: number) =>
    desplazamientoDeLaPosicion(fila, { descripcion: "LOGOTIPO", idRegion }).dy;
  comprobar(
    "camisa: región 82 (bolsa), 84 (bajo la bolsa), 86 (inferior) bajan lo medido",
    dy(82) === BAJADA_DEL_PECHO.bolsa &&
      dy(84) === BAJADA_DEL_PECHO.bajoLaBolsa &&
      dy(86) === BAJADA_DEL_PECHO.inferior,
    `${dy(82)}, ${dy(84)}, ${dy(86)}`,
  );
}

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo en orden.");
if (fallas) process.exit(1);
