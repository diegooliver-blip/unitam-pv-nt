import {
  ACCEPT_DE_ARCHIVO,
  CALIDAD_JPEG,
  FORMATOS_QUE_ENTRAN,
  FUENTE_DEL_FORMATO,
  LADO_DEL_ARCHIVO_DEL_ERP,
  MIME_DEL_ERP,
  medidaParaElErp,
  motivoNoSePudoLeer,
  nombreDelArchivoDelErp,
  puedeEntrar,
} from "@/lib/formato-para-el-erp";
import { LADO_DEL_ERP } from "@/lib/logo-imagen";

/* El archivo que el ERP recibe · `formato-para-el-erp.ts`.
 *
 * Lo que se prueba es que el arte del cliente SIEMPRE salga en el formato que
 * la puerta del ERP acepta, venga como venga: `AccionesLogotipos.cs:742` dice
 * «solo se aceptan imagenes JPG/JPEG» y `UscManualMedidas.cs:202` lo guarda
 * reescalado a 350 px de lado mayor.
 *
 * Y que cuando NO se pueda, se diga. El caso que motivó esto es un HEIC de
 * iPhone: el navegador no lo decodifica, el pipeline corría sin `catch`, y la
 * pantalla se quedaba igual sin explicar nada. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

console.log("\nLo que el ERP recibe esta fijado por el codigo del ERP, no por nosotros");
comprobar("el formato es JPEG", MIME_DEL_ERP === "image/jpeg");
comprobar("el lado mayor es 350", LADO_DEL_ARCHIVO_DEL_ERP === 350);
comprobar(
  "y es el MISMO 350 del lienzo de medicion: el ERP usa uno solo",
  LADO_DEL_ARCHIVO_DEL_ERP === LADO_DEL_ERP,
  `archivo ${LADO_DEL_ARCHIVO_DEL_ERP} vs lienzo ${LADO_DEL_ERP}`,
);
comprobar(
  "cada regla dice de donde salio",
  FUENTE_DEL_FORMATO.formato.includes("AccionesLogotipos.cs:742") &&
    FUENTE_DEL_FORMATO.lado.includes("UscManualMedidas.cs:202") &&
    FUENTE_DEL_FORMATO.nombre.includes("AccionesLogotipos.cs:155-202"),
);
comprobar(
  "y lo que es decision nuestra lo dice tambien",
  FUENTE_DEL_FORMATO.calidad.includes("Decisión nuestra") &&
    FUENTE_DEL_FORMATO.fondo.includes("Decisión nuestra"),
);
comprobar("la calidad es alta, por las lineas finas", CALIDAD_JPEG >= 0.9 && CALIDAD_JPEG <= 1);

console.log("\nLa reduccion cabe en 350 sin deformar, y NUNCA amplia");
const apaisado = medidaParaElErp(1400, 900);
comprobar("1400 x 900 baja a 350 de ancho", apaisado.ancho === 350, String(apaisado.ancho));
comprobar("y el alto sale proporcional: 225", apaisado.alto === 225, String(apaisado.alto));
const vertical = medidaParaElErp(900, 1400);
comprobar("900 x 1400 topa por el ALTO", vertical.alto === 350, String(vertical.alto));
comprobar("y el ancho baja a 225", vertical.ancho === 225, String(vertical.ancho));
const cuadrado = medidaParaElErp(1000, 1000);
comprobar("un cuadrado queda 350 x 350", cuadrado.ancho === 350 && cuadrado.alto === 350);

console.log("\nUn arte chico se queda como esta: ampliar no agrega detalle");
const chico = medidaParaElErp(200, 120);
comprobar("200 x 120 no se toca", chico.ancho === 200 && chico.alto === 120);
comprobar("y la escala es 1", chico.escala === 1);
comprobar("350 exactos tampoco se tocan", medidaParaElErp(350, 200).ancho === 350);
comprobar(
  "351 si se reduce",
  medidaParaElErp(351, 200).ancho === 350 && medidaParaElErp(351, 200).escala < 1,
);

console.log("\nEl maximo real medido del arte del ERP tambien cabe");
/* 8787 x 7638 es el logotipo mas grande de los 210 medidos
 * (`datos-reales/negocio/arte-logotipo-erp.json`). */
const enorme = medidaParaElErp(8787, 7638);
comprobar("8787 x 7638 baja a 350 de ancho", enorme.ancho === 350, String(enorme.ancho));
comprobar("y a 304 de alto", enorme.alto === 304, String(enorme.alto));

console.log("\nUn arte muy apaisado NO se queda en cero pixeles de alto");
/* 14.93:1 es la proporcion maxima medida en el arte real. Un canvas de alto 0
 * lanza, asi que el minimo es 1 px. */
const tira = medidaParaElErp(8000, 40);
comprobar("8000 x 40 da 350 de ancho", tira.ancho === 350);
comprobar("y al menos 1 px de alto", tira.alto >= 1, String(tira.alto));
comprobar("hasta el extremo absurdo", medidaParaElErp(10000, 1).alto === 1);

console.log("\nUna medida que no es medida no se inventa");
for (const [a, b] of [
  [0, 100],
  [100, 0],
  [-5, 100],
  [Number.NaN, 100],
  [Number.POSITIVE_INFINITY, 100],
] as const) {
  const r = medidaParaElErp(a, b);
  comprobar(`${a} x ${b} da cero y no revienta`, r.ancho === 0 && r.alto === 0);
}

console.log("\nEl nombre del archivo es el del ERP, con su diagonal invertida");
comprobar("SUC01 + 25377", nombreDelArchivoDelErp("SUC01", "25377") === "SUC01\\25377.jpg");
comprobar("se recortan los espacios", nombreDelArchivoDelErp(" NTE ", " 900 ") === "NTE\\900.jpg");
comprobar("sin sucursal no hay nombre", nombreDelArchivoDelErp("", "25377") === "");
comprobar("sin clave tampoco", nombreDelArchivoDelErp("SUC01", "   ") === "");
comprobar(
  "y siempre termina en .jpg, nunca en .png",
  nombreDelArchivoDelErp("A", "B").endsWith(".jpg"),
);

console.log("\nQue entra: una sola lista, y la del selector sale de ella");
comprobar("PNG entra", puedeEntrar("image/png"));
comprobar("JPEG entra", puedeEntrar("image/jpeg"));
comprobar("WEBP entra", puedeEntrar("image/webp"));
comprobar("no importan mayusculas ni espacios", puedeEntrar("  IMAGE/PNG  "));
/* Desde `entrada-de-imagen.ts` estos ya se normalizan al PNG de trabajo. */
comprobar("HEIC entra (se convierte)", puedeEntrar("image/heic") && puedeEntrar("image/heif"));
comprobar("SVG entra (se dibuja a pixeles)", puedeEntrar("image/svg+xml"));
comprobar("TIFF entra", puedeEntrar("image/tiff"));
comprobar("PDF entra (primera pagina)", puedeEntrar("application/pdf"));
comprobar("un video no entra", !puedeEntrar("video/mp4"));
comprobar("vacio no entra", !puedeEntrar("") && !puedeEntrar(null) && !puedeEntrar(undefined));
comprobar(
  "el accept del selector sale de la misma lista",
  FORMATOS_QUE_ENTRAN.every((f) => ACCEPT_DE_ARCHIVO.includes(f)),
  ACCEPT_DE_ARCHIVO,
);

console.log("\nCuando no se puede abrir, se dice POR QUE y que hacer");
const heic = motivoNoSePudoLeer("foto.HEIC");
comprobar("el HEIC se nombra por su nombre", heic.includes("HEIC"));
comprobar("se dice que es cosa del iPhone", heic.includes("iPhone"));
comprobar(
  "y ya no dice que el formato no se acepta: dice que ESTE archivo falla",
  /dañado|variante/.test(heic),
);
comprobar(
  "y se dice como arreglarlo",
  heic.includes("Más compatible") || heic.includes("WhatsApp"),
);
comprobar("por MIME tambien se reconoce", motivoNoSePudoLeer("x", "image/heif").includes("HEIC"));
comprobar(
  "los bytes mandan sobre el nombre",
  motivoNoSePudoLeer("foto.jpg", "image/jpeg", "heic").includes("HEIC"),
);

const svg = motivoNoSePudoLeer("logo.svg");
comprobar("el SVG dañado se dice como dañado", svg.includes("SVG") && svg.includes("dañado"));
comprobar("el PDF se reconoce", motivoNoSePudoLeer("arte.pdf").includes("PDF"));
comprobar("el TIFF se reconoce", motivoNoSePudoLeer("arte.tiff").includes("TIFF"));
comprobar("el JPG en CMYK se nombra", motivoNoSePudoLeer("arte.jpg").includes("CMYK"));

const raro = motivoNoSePudoLeer("arte.xyz");
comprobar("un formato desconocido nombra la extension", raro.includes(".xyz"), raro);
comprobar(
  "y dice cuales si acepta",
  ["PNG", "JPG", "HEIC", "PDF", "SVG"].every((f) => raro.includes(f)),
);
const sinNada = motivoNoSePudoLeer();
comprobar("sin nombre ni tipo sigue diciendo algo util", sinNada.includes("PNG"), sinNada);
comprobar(
  "ningun mensaje se queda en «no se pudo» a secas",
  [heic, svg, raro, sinNada].every((m) => m.length > 60),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
