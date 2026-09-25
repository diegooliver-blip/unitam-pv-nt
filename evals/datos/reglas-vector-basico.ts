import {
  trazar,
  elegirK,
  aplanarAPaleta,
  K_MAXIMO,
  GANANCIA_MINIMA_DEL_CODO,
} from "@/lib/vector/trazar";
import {
  postProcesar,
  limpiarRuido,
  esAplanado,
  contarNodos,
  simplificarAnillo,
  areaDeAnillo,
  grosorAproximado,
  leerBordabilidad,
  UMBRALES_POR_OMISION,
  AREA_DE_MOTA_MM2,
  META_DE_NODOS,
  TOLERANCIA_RDP_MM_MINIMA,
  TOLERANCIA_RDP_MM_MAXIMA,
} from "@/lib/vector/post-proceso";
import {
  medidaDelVector,
  lienzoDe,
  encajarEnLienzo,
  LIENZO_POR_OMISION,
} from "@/lib/vector/medida";
import { compilarVector } from "@/lib/vector/compilar";
import {
  compuertaDeFidelidad,
  medirFidelidad,
  MOTIVO_OCR_PENDIENTE,
} from "@/lib/compuerta-fidelidad";
import { UMBRAL_IOU_POR_COLOR } from "@/lib/arte-vectorial";

/* El compilador de arte · de un PNG recortado a un vector que Wilcom abre.
 *
 * Éstas son las reglas que no se pueden romper sin romper el producto:
 *
 *  · El SVG sale en MILÍMETROS y a la medida final. Wilcom aplica densidades de
 *    puntada al convertir; redimensionar después multiplica la densidad con el
 *    archivo y rompe la aguja.
 *  · UNA CAPA POR COLOR. Cada `<g>` es una región y cada región es un hilo. Eso
 *    es lo que sobre píxeles había que adivinar.
 *  · LA LIMPIEZA SÓLO QUITA RUIDO, y deja acta. Una forma que el cliente puso a
 *    propósito no se borra aunque parezca imbordable: se conserva y se advierte.
 *  · LA MEDIDA SALE DE LA CAJA DEL VECTOR, no de los píxeles ni del lienzo. La
 *    misma arte con más margen blanco tiene que declarar la MISMA medida.
 *  · LA COMPUERTA NUNCA DICE "fiel" POR UNA PRUEBA QUE NO CORRIÓ.
 *
 * Las imágenes se arman a mano, en memoria, igual que en `reglas-mascara.ts`:
 * los módulos son puros y no hace falta un archivo para probarlos. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

type ColorRgb = readonly [number, number, number];
const BLANCO: ColorRgb = [255, 255, 255];
const AZUL: ColorRgb = [20, 60, 140];
const ROJO: ColorRgb = [200, 30, 40];
const ORO: ColorRgb = [235, 180, 40];

type Imagen = { data: Uint8ClampedArray; width: number; height: number };

function lienzoBlanco(ancho: number, alto: number): Imagen {
  const data = new Uint8ClampedArray(ancho * alto * 4);
  for (let p = 0; p < ancho * alto; p += 1) {
    data[p * 4] = 255;
    data[p * 4 + 1] = 255;
    data[p * 4 + 2] = 255;
    data[p * 4 + 3] = 255;
  }
  return { data, width: ancho, height: alto };
}

function pintar(img: Imagen, x: number, y: number, c: ColorRgb, a = 255): void {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
  const i = (y * img.width + x) * 4;
  img.data[i] = c[0];
  img.data[i + 1] = c[1];
  img.data[i + 2] = c[2];
  img.data[i + 3] = a;
}

function rectangulo(img: Imagen, x0: number, y0: number, w: number, h: number, c: ColorRgb): void {
  for (let y = y0; y < y0 + h; y += 1) for (let x = x0; x < x0 + w; x += 1) pintar(img, x, y, c);
}

/** El logotipo de prueba: un emblema de tres colores sobre fondo blanco, con
 *  una mota de polvo de un píxel en una esquina —el ruido que SÍ se quita— y un
 *  punto chico pero deliberado —la forma que NO se quita—. */
function emblema(
  ancho = 240,
  alto = 200,
  opciones: { margen?: number; motas?: number } = {},
): Imagen {
  const margen = opciones.margen ?? 0;
  const img = lienzoBlanco(ancho + margen * 2, alto + margen * 2);
  const o = margen;
  rectangulo(img, o + 20, o + 30, 200, 90, AZUL);
  rectangulo(img, o + 40, o + 50, 160, 50, ORO);
  rectangulo(img, o + 60, o + 140, 120, 30, ROJO);
  /* El punto de la «i»: chico, pero puesto a propósito. */
  rectangulo(img, o + 200, o + 140, 14, 14, ROJO);
  for (let k = 0; k < (opciones.motas ?? 0); k += 1) pintar(img, o + 4 + k * 2, o + 6, ROJO);
  return img;
}

console.log("\n— La paleta la decide el motor de color del ERP, y el codo decide cuántos —");
{
  const img = emblema();
  const e = elegirK(img.data, img.width, img.height);
  comprobar("el codo se queda entre 2 y el máximo", e.k >= 2 && e.k <= K_MAXIMO, `k = ${e.k}`);
  comprobar("la paleta trae exactamente k colores", e.paleta.length === e.k);
  comprobar(
    "el primer color descartado aporta menos que el umbral del codo",
    e.k === e.aporte.length || (e.aporte[e.k] ?? 0) < GANANCIA_MINIMA_DEL_CODO,
    `aporte del ${e.k + 1}.º = ${((e.aporte[e.k] ?? 0) * 100).toFixed(2)} %`,
  );
  comprobar("el motivo del codo se dice en palabras", e.motivo.length > 20);

  /* SIN DIFUMINADO: cada píxel sale EXACTAMENTE igual a un color de la paleta.
   * Si apareciera un color intermedio, el trazo produciría halos y el mapa de
   * hilos dejaría de corresponder a la paleta. */
  const plano = aplanarAPaleta(img.data, img.width, img.height, e.paleta);
  const permitidos = new Set(e.paleta.map((c) => `${c.r},${c.g},${c.b}`));
  let intrusos = 0;
  for (let p = 0; p < img.width * img.height; p += 1) {
    if ((plano.data[p * 4 + 3] ?? 0) === 0) continue;
    const llave = `${plano.data[p * 4]},${plano.data[p * 4 + 1]},${plano.data[p * 4 + 2]}`;
    if (!permitidos.has(llave)) intrusos += 1;
  }
  comprobar(
    "ningún píxel queda a medio camino entre dos colores",
    intrusos === 0,
    `${intrusos} intrusos`,
  );
}

console.log("\n— El SVG sale en milímetros y a la medida final —");
{
  const img = emblema();
  const r = compilarVector(img, { posicion: null, quitarFondo: true });
  const res = r.resultado;
  comprobar("el compilador entregó vector", res !== null);
  if (res) {
    comprobar(
      "width y height van en milímetros",
      /width="[\d.]+mm"/.test(res.svg) && /height="[\d.]+mm"/.test(res.svg),
      res.svg.slice(5, 90),
    );
    const vb = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(res.svg);
    comprobar("el viewBox existe y está en las mismas unidades que el width", vb !== null);
    if (vb) {
      comprobar(
        "el viewBox coincide con la medida declarada: una unidad de usuario es un milímetro",
        Math.abs(Number(vb[1]) - res.anchoMm) < 0.01 && Math.abs(Number(vb[2]) - res.altoMm) < 0.01,
        `${vb[1]} × ${vb[2]} contra ${res.anchoMm} × ${res.altoMm}`,
      );
    }
    comprobar(
      "el arte cabe en el lienzo y no lo rebasa",
      res.anchoMm <= LIENZO_POR_OMISION.anchoMm + 0.01 &&
        res.altoMm <= LIENZO_POR_OMISION.altoMm + 0.01,
      `${res.anchoMm.toFixed(2)} × ${res.altoMm.toFixed(2)} mm en ${LIENZO_POR_OMISION.anchoMm} × ${LIENZO_POR_OMISION.altoMm}`,
    );
  }
}

console.log("\n— Una capa por color, etiquetada, y nada que Wilcom no lea —");
{
  const img = emblema();
  const res = compilarVector(img, { posicion: null, quitarFondo: true }).resultado;
  if (!res) comprobar("el compilador entregó vector", false);
  else {
    const grupos = res.svg.match(/<g id="color-\d+"/g) ?? [];
    comprobar(
      "hay un <g> por capa y ni uno más",
      grupos.length === res.capas.length,
      `${grupos.length} grupos, ${res.capas.length} capas`,
    );
    const hexes = new Set(res.capas.map((c) => c.hex));
    comprobar("no hay dos capas del mismo color", hexes.size === res.capas.length);
    comprobar(
      "cada capa lleva su hex, su hilo y su origen dentro del SVG",
      res.capas.every((c) => res.svg.includes(`data-hex="${c.hex}"`)) &&
        (res.svg.match(/data-hilo-clave="/g) ?? []).length === res.capas.length &&
        (res.svg.match(/data-origen="/g) ?? []).length === res.capas.length,
    );

    /* LOS FONDOS GRANDES PRIMERO: es el orden en que se borda. */
    const areas = res.capas.map((c) => c.areaMm2);
    comprobar(
      "las capas van ordenadas de mayor a menor área",
      areas.every((a, i) => i === 0 || (areas[i - 1] ?? 0) >= a),
      areas.map((a) => a.toFixed(1)).join(" ≥ "),
    );

    const plano = esAplanado(res.svg);
    comprobar(
      "el SVG está aplanado: sin transformaciones, trazos, degradados, filtros, opacidad ni bitmaps",
      plano.ok,
      plano.motivos.join("; "),
    );

    /* EL HUECO DE LOS HILOS, DECLARADO. Los 301 hilos IRIS traen `valorColor`
     * vacío: no hay un solo RGB con el que emparejar, así que el hilo se queda
     * en null CON confianza null. Rellenarlo sería inventar con qué se borda. */
    comprobar(
      "ninguna capa inventa un hilo mientras el catálogo no traiga color",
      res.capas.every((c) => c.hiloClave === null && c.hiloNombre === null && c.confianza === null),
    );
  }
}

console.log("\n— El conteo de nodos: RDP con tolerancia en milímetros —");
{
  const img = emblema();
  const res = compilarVector(img, { posicion: null, quitarFondo: true }).resultado;
  if (!res) comprobar("el compilador entregó vector", false);
  else {
    comprobar(
      "simplificar no agrega nodos",
      res.nodos <= res.nodosAntes,
      `${res.nodosAntes} → ${res.nodos}`,
    );
    comprobar(
      "el conteo reportado es el del archivo, no el de la estructura en memoria",
      contarNodos(res.svg) === res.nodos,
      `${contarNodos(res.svg)} contra ${res.nodos}`,
    );
    comprobar(
      `un logotipo típico cabe en ${META_DE_NODOS} nodos`,
      res.nodos <= META_DE_NODOS,
      `${res.nodos} nodos`,
    );
  }

  /* La tolerancia se pide en milímetros y se recorta al rango permitido: fuera
   * de él la política de fidelidad cambia y habría que rehacer el conjunto de
   * prueba. */
  const t = compilarVector(emblema(), { posicion: null, quitarFondo: true, toleranciaMm: 99 });
  const suave = compilarVector(emblema(), { posicion: null, quitarFondo: true, toleranciaMm: 0 });
  comprobar(
    "una tolerancia disparatada se recorta al máximo permitido",
    (t.resultado?.nodos ?? 0) > 0 && (suave.resultado?.nodos ?? 0) >= (t.resultado?.nodos ?? 0),
    `${TOLERANCIA_RDP_MM_MINIMA}–${TOLERANCIA_RDP_MM_MAXIMA} mm`,
  );

  /* RDP sobre un anillo no puede dejarlo sin forma. */
  const cuadro = [
    { x: 0, y: 0 },
    { x: 5, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
    { x: 0, y: 5 },
  ];
  const simple = simplificarAnillo(cuadro, 0.15);
  comprobar(
    "RDP quita los puntos de en medio de una recta y conserva las esquinas",
    simple.length === 4 && Math.abs(areaDeAnillo(simple)) === 100,
    `${cuadro.length} → ${simple.length} puntos, área ${Math.abs(areaDeAnillo(simple))}`,
  );
  comprobar(
    "un anillo nunca queda con menos de tres puntos",
    simplificarAnillo(cuadro, 1000).length >= 3,
  );
}

console.log("\n— La limpieza quita ruido y SÓLO ruido, y deja acta —");
{
  const conMotas = emblema(240, 200, { motas: 30 });
  const r = compilarVector(conMotas, { posicion: null, quitarFondo: true });
  const res = r.resultado;
  if (!res) comprobar("el compilador entregó vector", false);
  else {
    comprobar(
      "las motas de un píxel se quitaron",
      res.retiradas.length >= 30,
      `${res.retiradas.length} piezas retiradas`,
    );
    comprobar(
      "de cada pieza retirada se dice de qué capa era, por qué y de qué tamaño",
      res.retiradas.every(
        (p) => p.capa.startsWith("color-") && (p.motivo === "mota" || p.motivo === "fragmento"),
      ),
    );
    comprobar(
      "nada de lo retirado llegaba al umbral de mota",
      res.retiradas.every((p) => p.areaMm2 < AREA_DE_MOTA_MM2 || p.motivo === "fragmento"),
      `umbral ${AREA_DE_MOTA_MM2} mm²`,
    );

    /* LA PRUEBA QUE IMPORTA. El punto de la «i» es chico y es deliberado: tiene
     * que seguir ahí, y los colores del emblema también. Una limpieza que se
     * lleva una forma del cliente es una alteración del logotipo. */
    const sinMotas = compilarVector(emblema(), { posicion: null, quitarFondo: true }).resultado;
    comprobar(
      "el ruido no cambia el número de colores del logotipo",
      res.capas.length === (sinMotas?.capas.length ?? -1),
      `${res.capas.length} contra ${sinMotas?.capas.length}`,
    );
    /* El rojo EXACTO con el que se pintó (200, 30, 40): el color de cada capa es
     * el del núcleo de su región, ya no el promedio de la caja de MMCQ (#cc1c2c). */
    const rojoConMotas = res.capas.find((c) => c.hex === "#c81e28");
    const rojoLimpio = sinMotas?.capas.find((c) => c.hex === "#c81e28");
    comprobar(
      "el punto chico pero intencional sobrevive: el área del rojo no se encogió",
      rojoConMotas !== undefined &&
        rojoLimpio !== undefined &&
        Math.abs(rojoConMotas.areaMm2 - rojoLimpio.areaMm2) < 1,
      `${rojoConMotas?.areaMm2.toFixed(2)} contra ${rojoLimpio?.areaMm2.toFixed(2)} mm²`,
    );
  }

  /* Y la limpieza suelta, sin escala: a escala cero nada tiene área y todo es
   * mota; a escala grande, nada lo es. El criterio es de milímetros sobre la
   * tela, no de píxeles. */
  const trazo = trazar(emblema().data, 240, 200, {});
  const grande = limpiarRuido(trazo, 1);
  comprobar(
    "a escala real no se retira ninguna forma del emblema",
    grande.retiradas.length === 0,
    `${grande.retiradas.length} retiradas`,
  );
}

console.log("\n— La medida sale de la caja del vector, no de la imagen —");
{
  const ceñido = compilarVector(emblema(), { posicion: null, quitarFondo: true }).resultado;
  const conMargen = compilarVector(emblema(240, 200, { margen: 60 }), {
    posicion: null,
    quitarFondo: true,
  }).resultado;
  comprobar("las dos versiones se vectorizaron", ceñido !== null && conMargen !== null);
  if (ceñido && conMargen) {
    comprobar(
      "60 px de margen blanco no cambian la medida declarada",
      Math.abs(ceñido.anchoMm - conMargen.anchoMm) < 0.5 &&
        Math.abs(ceñido.altoMm - conMargen.altoMm) < 0.5,
      `${ceñido.anchoMm.toFixed(2)} × ${ceñido.altoMm.toFixed(2)} contra ${conMargen.anchoMm.toFixed(2)} × ${conMargen.altoMm.toFixed(2)} mm`,
    );
  }

  /* NUNCA SE DEFORMA. El encaje conserva la proporción del arte. */
  const encaje = encajarEnLienzo({ x: 0, y: 0, ancho: 300, alto: 100 }, lienzoDe(null));
  comprobar(
    "el encaje conserva la proporción del arte",
    Math.abs(encaje.anchoMm / encaje.altoMm - 3) < 1e-9,
    `${encaje.anchoMm.toFixed(2)} × ${encaje.altoMm.toFixed(2)} mm`,
  );
  comprobar(
    "el encaje cabe en el lienzo y lo toca por un lado: ni se pasa ni se queda corto",
    encaje.anchoMm <= LIENZO_POR_OMISION.anchoMm + 1e-9 &&
      encaje.altoMm <= LIENZO_POR_OMISION.altoMm + 1e-9 &&
      (Math.abs(encaje.anchoMm - LIENZO_POR_OMISION.anchoMm) < 1e-9 ||
        Math.abs(encaje.altoMm - LIENZO_POR_OMISION.altoMm) < 1e-9),
  );
  comprobar(
    "el arte queda centrado en el lienzo",
    Math.abs(encaje.desplazamientoXMm * 2 + encaje.anchoMm - LIENZO_POR_OMISION.anchoMm) < 1e-9 &&
      Math.abs(encaje.desplazamientoYMm * 2 + encaje.altoMm - LIENZO_POR_OMISION.altoMm) < 1e-9,
  );

  /* SIN MÁXIMO CAPTURADO, LA MEDIDA NO SE PROMETE. */
  const sinTope = lienzoDe("CLAVE-QUE-NO-EXISTE");
  comprobar("una posición sin máximo sale como no validada", sinTope.validado === false);
  comprobar(
    "y usa el lienzo por omisión, que es una medida real del catálogo",
    sinTope.maxAnchoMm === LIENZO_POR_OMISION.anchoMm &&
      sinTope.maxAltoMm === LIENZO_POR_OMISION.altoMm,
    `${LIENZO_POR_OMISION.anchoMm} × ${LIENZO_POR_OMISION.altoMm} mm`,
  );
  const res = compilarVector(emblema(), { posicion: null, quitarFondo: true }).resultado;
  comprobar(
    "y la salida lo advierte en vez de callárselo",
    (res?.advertencias ?? []).some((a) => a.codigo === "medida-no-validada"),
  );

  /* Sin geometría no hay medida: se dice, no se devuelven ceros. */
  const vacio = trazar(lienzoBlanco(8, 8).data, 8, 8, { k: 0 });
  comprobar("un trazo vacío no declara medida", medidaDelVector(vacio, null) === null);
}

console.log("\n— Las advertencias llevan la medida real, y lo que no es real lo dicen —");
{
  /* Una barra de dos píxeles de alto sobre una imagen de 240: a la medida final
   * queda por debajo del grosor mínimo, y NO se borra. */
  const img = lienzoBlanco(240, 200);
  rectangulo(img, 20, 30, 200, 90, AZUL);
  rectangulo(img, 20, 150, 200, 2, ROJO);
  const res = compilarVector(img, { posicion: null, quitarFondo: true }).resultado;
  if (!res) comprobar("el compilador entregó vector", false);
  else {
    const delgado = res.advertencias.find((a) => a.codigo === "trazo-delgado");
    comprobar("un trazo por debajo del grosor mínimo se advierte", delgado !== undefined);
    comprobar(
      "y la advertencia trae la medida real en milímetros, no un adjetivo",
      delgado !== undefined && typeof delgado.medidaMm === "number" && delgado.medidaMm > 0,
      delgado?.mensaje.slice(0, 110),
    );
    comprobar(
      "el trazo delgado NO se borró: sigue en el SVG",
      res.capas.some((c) => c.hex === "#c81e28"),
    );
  }

  /* LOS UMBRALES SALEN DEL DATO, Y SU ESTADO VIAJA CON ELLOS. `bordabilidad.json`
   * es fuente publicada real (Wilcom, guías de digitalizadores) pero NO de
   * UNITAM: nadie la ha medido en sus máquinas. Mientras sea así, cada salida lo
   * dice. */
  const delArchivo = leerBordabilidad();
  comprobar(
    "los umbrales se leen del archivo de bordabilidad, no de una constante del código",
    delArchivo.origen === "externo-sin-confirmar" &&
      delArchivo.grosorMinimoMm === 1 &&
      delArchivo.areaMinimaDeFormaMm2 === 1 &&
      delArchivo.maximoDeColores === 8,
    `${delArchivo.grosorMinimoMm} mm · ${delArchivo.areaMinimaDeFormaMm2} mm² · ${delArchivo.maximoDeColores} colores`,
  );
  comprobar(
    "la redacción de la advertencia es la del dato, no la del código",
    delArchivo.mensajes.grosor.includes("1 mm"),
    delArchivo.mensajes.grosor.slice(0, 70),
  );
  comprobar(
    "mientras el área de Bordado no los confirme, toda salida lo advierte",
    (res?.advertencias ?? []).some((a) => a.codigo === "umbrales-sin-confirmar"),
  );
  comprobar(
    "un umbral confirmado por UNITAM se marcaría como confirmado",
    leerBordabilidad({
      umbrales: [
        { clave: "ancho-minimo-linea", valor: 1.2, mensaje: "x", confirmadoConUnitam: true },
        { clave: "area-minima-bordable", valor: 2, mensaje: "x", confirmadoConUnitam: true },
        { clave: "colores-para-advertir", valor: 6, mensaje: "x", confirmadoConUnitam: true },
      ],
    }).origen === "confirmado",
  );
  comprobar(
    "media verdad no pasa por verdad entera: si falta una clave, todo cae a omisión",
    leerBordabilidad({ umbrales: [{ clave: "ancho-minimo-linea", valor: 1.2 }] }).origen ===
      "por-omision" && UMBRALES_POR_OMISION.origen === "por-omision",
  );

  /* El grosor se mide sin importar la orientación: una cinta en diagonal es tan
   * delgada como una horizontal. */
  const horizontal = [
    { x: 0, y: 0 },
    { x: 30, y: 0 },
    { x: 30, y: 1 },
    { x: 0, y: 1 },
  ];
  comprobar(
    "el grosor de una cinta de 1 × 30 sale cerca de 1, no de su caja",
    Math.abs(grosorAproximado(horizontal) - 1) < 0.1,
    grosorAproximado(horizontal).toFixed(3),
  );
}

console.log("\n— La compuerta nunca dice «fiel» por una prueba que no corrió —");
{
  const paleta = [{ r: 200, g: 30, b: 40 }];
  const hacer = (lleno: boolean) => {
    const d = new Uint8ClampedArray(32 * 32 * 4);
    for (let y = 8; y < 24 && lleno; y += 1)
      for (let x = 8; x < 24; x += 1) {
        const i = (y * 32 + x) * 4;
        d[i] = 200;
        d[i + 1] = 30;
        d[i + 2] = 40;
        d[i + 3] = 255;
      }
    return { data: d, width: 32, height: 32 };
  };
  const original = hacer(true);

  const igual = medirFidelidad({ original, salida: hacer(true), paleta });
  comprobar(
    "dos imágenes idénticas salen fieles",
    igual.fidelidad.veredicto === "fiel",
    igual.fidelidad.motivo.slice(0, 90),
  );
  comprobar(
    "y el veredicto viene con sus dos números medidos",
    igual.fidelidad.iouPorColor !== null && igual.fidelidad.perceptual !== null,
    `IoU ${igual.fidelidad.iouPorColor} · perceptual ${igual.fidelidad.perceptual}`,
  );

  const perdido = compuertaDeFidelidad({ original, salida: hacer(false), paleta });
  comprobar(
    "una salida que perdió el logotipo se descarta",
    perdido.veredicto === "descartado",
    perdido.motivo.slice(0, 90),
  );

  /* AQUÍ ESTÁ LA REGLA. Sin paleta no hay IoU por color; sin IoU no hay manera
   * de afirmar fidelidad, así que se manda a revisar y se dice cuál faltó. */
  const sinMedir = compuertaDeFidelidad({ original, salida: hacer(true), paleta: [] });
  comprobar("sin poder medir, nunca sale «fiel»", sinMedir.veredicto !== "fiel");
  comprobar("sin poder medir, sale «revisar»", sinMedir.veredicto === "revisar");
  comprobar(
    "y el iouPorColor viaja como null, no como cero disfrazado",
    sinMedir.iouPorColor === null,
  );
  comprobar(
    "y el motivo dice qué no se pudo medir",
    /no se pudo medir/.test(sinMedir.motivo),
    sinMedir.motivo.slice(0, 90),
  );

  /* OCR: no implementado en esta entrega. Se declara; no se finge. */
  for (const f of [igual.fidelidad, perdido, sinMedir]) {
    comprobar(
      "la lectura de texto se declara no concluyente porque el OCR no existe todavía",
      f.texto.estado === "no-concluyente" &&
        f.texto.estado === "no-concluyente" &&
        f.texto.motivo === MOTIVO_OCR_PENDIENTE,
    );
  }

  comprobar(
    "el umbral de IoU que se exige es el del contrato, no uno propio",
    UMBRAL_IOU_POR_COLOR === 0.9,
  );

  /* Si se quitó el fondo, la comparación lo excluye EN LOS DOS LADOS. */
  const conBasuraFuera = hacer(true);
  for (let x = 0; x < 32; x += 1) {
    const i = (1 * 32 + x) * 4;
    conBasuraFuera.data[i] = 200;
    conBasuraFuera.data[i + 1] = 30;
    conBasuraFuera.data[i + 2] = 40;
    conBasuraFuera.data[i + 3] = 255;
  }
  const mascara = Array.from({ length: 32 * 32 }, (_, p) => {
    const y = Math.floor(p / 32);
    const x = p % 32;
    return y >= 8 && y < 24 && x >= 8 && x < 24;
  });
  const conMascara = compuertaDeFidelidad({ original, salida: conBasuraFuera, paleta, mascara });
  comprobar(
    "lo que está fuera de la máscara no castiga la fidelidad",
    conMascara.veredicto === "fiel",
    conMascara.motivo.slice(0, 80),
  );
  const sinMascara = compuertaDeFidelidad({ original, salida: conBasuraFuera, paleta });
  comprobar(
    "y sin máscara esa misma basura sí se nota",
    (sinMascara.iouPorColor ?? 1) < (conMascara.iouPorColor ?? 0),
    `${sinMascara.iouPorColor?.toFixed(3)} contra ${conMascara.iouPorColor?.toFixed(3)}`,
  );
}

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} regla(s) rotas.\n`);
process.exit(fallas === 0 ? 0 : 1);
