import {
  altoDelBloqueCm,
  cajaDelTextoJuntoAlLogo,
  familiaDeLaPrevia,
  medirBloquePorRenglon,
  mismaZona,
  relacionConElLogo,
  SEPARACION_MINIMA_ESTIMADA_CM,
  type Caja,
} from "@/lib/texto-junto-al-logo";
import {
  FUENTE_POR_OMISION,
  FUENTES_PARA_PRENDA,
  fuenteDeTexto,
  INTERLINEADO_ESTIMADO,
} from "@/lib/texto-bordado";
import { anchoDelErpCm } from "@/lib/erp/textos-bordados";
import { TEXTO_INICIAL } from "@/lib/bordado";

/* EL TEXTO JUNTO AL LOGOTIPO DE SU MISMO PECHO · `src/lib/texto-junto-al-logo.ts`
 * (R8 de la especificación de textos, 2026-11-23). ARRIBA → encima del borde
 * superior del logotipo; ABAJO → debajo del inferior; «0.5 CM» → separación
 * convertida con la escala cm→unidad de la vista; sin logotipo → el punto de la
 * posición. Nunca encimado. Descripciones reales de erp-posiciones. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  if (!ok) fallas++;
  console.log(`${ok ? "ok   " : "FALLA"} ${que}${detalle ? ` — ${detalle}` : ""}`);
}
const cerca = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const seEnciman = (a: Caja, b: Caja) =>
  Math.abs(a.cx - b.cx) * 2 < a.ancho + b.ancho - 1e-9 &&
  Math.abs(a.cy - b.cy) * 2 < a.alto + b.alto - 1e-9;

console.log("relacionConElLogo sobre descripciones reales");
{
  const r = relacionConElLogo("TEXTO LADO IZQUIERDO ARRIBA DEL LOGOTIPO");
  comprobar(
    "«TEXTO LADO IZQUIERDO ARRIBA DEL LOGOTIPO» → arriba, sin cm",
    r.lado === "arriba" && r.separacionCm === null && r.nombraAlLogo,
  );
}
{
  const r = relacionConElLogo("BORDAR TEXTO A 0.5 CM ABAJO DEL LOGOTIPO");
  comprobar(
    "«BORDAR TEXTO A 0.5 CM ABAJO DEL LOGOTIPO» → abajo, 0.5 cm",
    r.lado === "abajo" && r.separacionCm === 0.5,
    JSON.stringify(r),
  );
}
{
  const r = relacionConElLogo("TEXTO A 0.5CM DE SEPARACIÓN DEL LOGOTIPO");
  comprobar(
    "«TEXTO A 0.5CM DE SEPARACIÓN DEL LOGOTIPO» → sin lado, 0.5 cm",
    r.lado === null && r.separacionCm === 0.5,
    JSON.stringify(r),
  );
}
{
  const r = relacionConElLogo("BORDAR TEXTO 1 LADO IZQUIERDO");
  comprobar(
    "«BORDAR TEXTO 1 LADO IZQUIERDO» → sin relación",
    r.lado === null && r.separacionCm === null && !r.nombraAlLogo,
    JSON.stringify(r),
  );
}
{
  const r = relacionConElLogo(
    "CAMISA: BORDAR TEXTO LADO IZQUIERDO ABAJO A   0.5CM DE SEPARACIÓN DEL LOGOTIPO",
  );
  comprobar(
    "«… ABAJO A 0.5CM DE SEPARACIÓN DEL LOGOTIPO» → abajo, 0.5 cm",
    r.lado === "abajo" && r.separacionCm === 0.5,
    JSON.stringify(r),
  );
}
{
  const r = relacionConElLogo("BORDAR TEXTO CENTRADO  A 4  CM DEL CUELLO HACIA ABAJO");
  comprobar(
    "«4 CM DEL CUELLO HACIA ABAJO» no es relación con el logotipo",
    r.lado === null && r.separacionCm === null,
    JSON.stringify(r),
  );
}
{
  const r = relacionConElLogo("BORDAR TEXTO  1CM ARRIBA DE LA BOLSA LATERAL DERECHA");
  comprobar(
    "«1CM ARRIBA DE LA BOLSA» no es relación con el logotipo",
    r.lado === null && r.separacionCm === null,
    JSON.stringify(r),
  );
}

console.log("\nAlto del bloque");
comprobar("1 renglón de 1 cm = 1 cm", cerca(altoDelBloqueCm(1, 1), 1));
comprobar(
  "2 renglones de 1 cm = 2 + interlineado",
  cerca(altoDelBloqueCm(2, 1), 2 + INTERLINEADO_ESTIMADO),
);

/* Escala conocida: 10 unidades por cm. Logotipo de 6 × 4 cm centrado en (100, 100). */
const K = 10;
const logo: Caja = { cx: 100, cy: 100, ancho: 60, alto: 40 };
const punto = { x: 100, y: 95 }; // el punto fijo de hoy: −4 %, encima del logotipo
const ancho = 50;
const alto1 = altoDelBloqueCm(1, 1) * K;

console.log("\nCaja del texto");
{
  const r = cajaDelTextoJuntoAlLogo({
    punto,
    anchoTexto: ancho,
    altoTexto: alto1,
    logo,
    unidadesPorCm: K,
    relacion: relacionConElLogo("TEXTO LADO IZQUIERDO ARRIBA DEL LOGOTIPO"),
  });
  const sep = SEPARACION_MINIMA_ESTIMADA_CM * K;
  comprobar(
    "arriba: borde inferior del texto = borde superior del logo − separación estimada",
    r.anclado &&
      r.lado === "arriba" &&
      cerca(r.caja.cy + alto1 / 2, logo.cy - logo.alto / 2 - sep) &&
      r.separacionEstimada,
    JSON.stringify(r.caja),
  );
  comprobar("arriba: centrado en x con el logo", cerca(r.caja.cx, logo.cx));
}
{
  const r = cajaDelTextoJuntoAlLogo({
    punto,
    anchoTexto: ancho,
    altoTexto: alto1,
    logo,
    unidadesPorCm: K,
    relacion: relacionConElLogo("BORDAR TEXTO LADO IZQUIERDO ABAJO DEL LOGOTIPO"),
  });
  comprobar(
    "abajo: borde superior del texto = borde inferior del logo + separación",
    r.anclado &&
      r.lado === "abajo" &&
      cerca(r.caja.cy - alto1 / 2, logo.cy + logo.alto / 2 + SEPARACION_MINIMA_ESTIMADA_CM * K),
    JSON.stringify(r.caja),
  );
}
{
  const r = cajaDelTextoJuntoAlLogo({
    punto,
    anchoTexto: ancho,
    altoTexto: alto1,
    logo,
    unidadesPorCm: K,
    relacion: relacionConElLogo("BORDAR TEXTO A 0.5 CM ABAJO DEL LOGOTIPO"),
  });
  comprobar(
    "0.5 cm con escala 10/cm: hueco exacto de 5 unidades, no estimado",
    r.anclado &&
      cerca(r.caja.cy - alto1 / 2 - (logo.cy + logo.alto / 2), 5) &&
      !r.separacionEstimada,
    JSON.stringify(r),
  );
}
{
  const r = cajaDelTextoJuntoAlLogo({
    punto,
    anchoTexto: ancho,
    altoTexto: alto1,
    logo,
    unidadesPorCm: K,
    relacion: relacionConElLogo("TEXTO A 0.5CM DE SEPARACIÓN DEL LOGOTIPO"),
  });
  comprobar(
    "0.5 cm sin lado: el lado del punto (arriba), 5 unidades",
    r.anclado && r.lado === "arriba" && cerca(logo.cy - logo.alto / 2 - (r.caja.cy + alto1 / 2), 5),
  );
}
{
  const grande: Caja = { cx: 100, cy: 100, ancho: 100, alto: 80 }; // 10 × 8 cm
  const r = cajaDelTextoJuntoAlLogo({
    punto,
    anchoTexto: ancho,
    altoTexto: alto1,
    logo: grande,
    unidadesPorCm: K,
    relacion: relacionConElLogo("TEXTO LADO IZQUIERDO ARRIBA DEL LOGOTIPO"),
  });
  const hoy = { cx: punto.x, cy: punto.y, ancho, alto: alto1 };
  comprobar("logo grande (8 cm): el punto fijo de hoy SÍ se encima", seEnciman(hoy, grande));
  comprobar(
    "logo grande: la caja nueva no se encima",
    !seEnciman(r.caja, grande),
    JSON.stringify(r.caja),
  );
}
{
  const alto2 = altoDelBloqueCm(2, 1) * K;
  const r = cajaDelTextoJuntoAlLogo({
    punto,
    anchoTexto: ancho,
    altoTexto: alto2,
    logo,
    unidadesPorCm: K,
    relacion: relacionConElLogo("TEXTO LADO IZQUIERDO ARRIBA DEL LOGOTIPO"),
  });
  comprobar(
    "2 renglones arriba: el bloque entero sube, sin encimarse",
    r.anclado &&
      !seEnciman(r.caja, logo) &&
      cerca(r.caja.alto, alto2) &&
      cerca(r.caja.cy + alto2 / 2, logo.cy - logo.alto / 2 - SEPARACION_MINIMA_ESTIMADA_CM * K),
  );
}
{
  const r = cajaDelTextoJuntoAlLogo({
    punto,
    anchoTexto: ancho,
    altoTexto: alto1,
    logo: null,
    unidadesPorCm: K,
    relacion: relacionConElLogo("TEXTO LADO IZQUIERDO ARRIBA DEL LOGOTIPO"),
  });
  comprobar(
    "sin logo: el punto de la posición, como hoy",
    !r.anclado && r.caja.cx === punto.x && r.caja.cy === punto.y,
  );
}
{
  const lejos = { x: 100, y: 200 };
  const r = cajaDelTextoJuntoAlLogo({
    punto: lejos,
    anchoTexto: ancho,
    altoTexto: alto1,
    logo,
    unidadesPorCm: K,
    relacion: relacionConElLogo("BORDAR TEXTO 1 LADO IZQUIERDO"),
  });
  comprobar("sin relación y sin encimarse: se queda en su punto", !r.anclado && r.caja.cy === 200);
  const r2 = cajaDelTextoJuntoAlLogo({
    punto,
    anchoTexto: ancho,
    altoTexto: alto1,
    logo,
    unidadesPorCm: K,
    relacion: relacionConElLogo("BORDAR TEXTO 1 LADO IZQUIERDO"),
  });
  comprobar(
    "sin relación pero encimado: se recorre del lado del punto",
    r2.anclado && !seEnciman(r2.caja, logo),
  );
}
{
  const r = cajaDelTextoJuntoAlLogo({
    punto,
    anchoTexto: ancho,
    altoTexto: alto1,
    logo,
    unidadesPorCm: null,
    relacion: relacionConElLogo("TEXTO LADO IZQUIERDO ARRIBA DEL LOGOTIPO"),
  });
  comprobar("sin escala cm→unidad: no se inventa, queda en el punto", !r.anclado);
}

console.log("\nLetra de la previa y zona");
/* 28-dic (comentario 4 de Diego): ya no la genérica `cursive` (Comic Sans MS
 * en Windows), sino la fuente servida de cada letra (fuentes-de-bordado.ts). */
comprobar(
  "letra cursiva → su fuente servida, no la genérica",
  familiaDeLaPrevia("Cursiva 10mm") === '"Bordado Cursiva", cursive',
);
comprobar(
  "sin letra, fuente Cursiva → Bordado Cursiva",
  familiaDeLaPrevia(null, "Cursiva") === '"Bordado Cursiva", cursive',
);
comprobar(
  "sin letra, Normal → Bordado Normal",
  familiaDeLaPrevia(null, "Normal") === '"Bordado Normal", sans-serif',
);
comprobar(
  "misma fila = misma zona",
  mismaZona({ nombre: "Pecho izquierdo" }, { nombre: "Pecho izquierdo" }) &&
    !mismaZona({ nombre: "Pecho izquierdo" }, { nombre: "Pecho derecho" }),
);

console.log("\nMedida física por renglón (letra del ERP)");
{
  const f10 = FUENTES_PARA_PRENDA.find((f) => f.altoMm === 10) ?? FUENTES_PARA_PRENDA[0]!;
  const f13 = FUENTES_PARA_PRENDA.find((f) => /cursiva grande/i.test(f.nombre))!;
  const t = {
    ...TEXTO_INICIAL,
    texto: "JUAN PEREZ\nSistemas",
    altoLetraCm: 1.2,
    porRenglon: [
      { hiloClave: null, tipoLetra: f10.cve },
      { hiloClave: null, tipoLetra: f13.cve },
    ],
  };
  const m = medirBloquePorRenglon(t, ["JUAN PEREZ", "Sistemas"]);
  const [a, b] = m.renglones;
  comprobar(
    `renglón 1 mide el alto de su letra (${f10.nombre})`,
    cerca(a!.altoCm, f10.altoMm / 10) && !a!.altoEstimado,
  );
  comprobar(
    `renglón 2 mide el alto de SU letra (${f13.nombre})`,
    cerca(b!.altoCm, f13.altoMm / 10),
  );
  comprobar(
    "ancho del renglón 1 = anchoDelErpCm",
    cerca(a!.anchoCm, anchoDelErpCm("JUAN PEREZ", f10.cve) ?? NaN) && !a!.anchoEstimado,
    `${a!.anchoCm} cm`,
  );
  comprobar(
    "alto del bloque = alto1 + interlineado×alto1 + alto2",
    cerca(m.altoCm, a!.altoCm * (1 + INTERLINEADO_ESTIMADO) + b!.altoCm) &&
      cerca(b!.arribaCm, a!.altoCm * (1 + INTERLINEADO_ESTIMADO)),
  );
  const sin = medirBloquePorRenglon({ ...TEXTO_INICIAL, texto: "ANA", altoLetraCm: 1.2 }, ["ANA"]);
  /* Sin letra elegida se mide con la letra por omisión que la pantalla marca y
   * el ERP recibe (FUENTE_POR_OMISION), no con altoLetraCm (24-nov vuelta 3). */
  comprobar(
    "sin letra elegida: la letra por omisión del ERP, no altoLetraCm",
    cerca(sin.renglones[0]!.altoCm, fuenteDeTexto(FUENTE_POR_OMISION)!.altoMm / 10) &&
      !sin.renglones[0]!.altoEstimado,
    `${sin.renglones[0]!.altoCm} cm`,
  );
}

console.log(fallas === 0 ? "\nTODO OK" : `\n${fallas} FALLA(S)`);
process.exit(fallas === 0 ? 0 : 1);
