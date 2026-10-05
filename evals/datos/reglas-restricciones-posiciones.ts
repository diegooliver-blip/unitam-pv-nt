import {
  avisoDeRegionesSinVista,
  idTipoLogoDeTecnica,
  logoDelPedidoDe,
  LOGO_POR_OMISION,
  medidasDeLaPrenda,
  parametrosDePosiciones,
  parametrosDeVistas,
  seOfrece,
  SIN_REGLA_EN_EL_NT,
  TIPO_LOGO,
  yaOcupada,
} from "@/lib/erp/restricciones-posiciones";
import type { MedidaDelErp } from "@/lib/erp/contrato-bridge";
import { POSICIONES_ID_TIPO_LOGO_POR_OMISION } from "@/lib/erp/hardcodes";

/* Restricciones de «¿Dónde va?» (conocimiento/negocio/restricciones-posiciones.md). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

// (3) Parámetros derivados del logo, como UscImagenPrendaPosicion.cs:125-162, 255-276.
const plano = parametrosDePosiciones(LOGO_POR_OMISION);
comprobar(
  "bordado plano: idTipoLogo 1, girado «2», 3D 2, mediano 0",
  plano.idTipoLogo === 1 &&
    plano.girado === "2" &&
    plano.bordado3d === 2 &&
    plano.tipoMediano === 0,
);
comprobar(
  "default del bridge ya no es «Pin» (6)",
  POSICIONES_ID_TIPO_LOGO_POR_OMISION === TIPO_LOGO.bordado,
);
const giro3d = parametrosDePosiciones({ idTipoLogo: TIPO_LOGO.bordado, es3D: true, girado: true });
comprobar("girado + 3D: «1» y 1", giro3d.girado === "1" && giro3d.bordado3d === 1);
comprobar(
  "impreso: girado «3» (no filtra)",
  parametrosDePosiciones({ idTipoLogo: TIPO_LOGO.impreso, es3D: false, girado: true }).girado ===
    "3",
);
comprobar(
  "vistas plano: girado 0, 3D 0",
  parametrosDeVistas().girado === 0 && parametrosDeVistas().bordado3d === 0,
);
comprobar(
  "vistas vinil: girado 3",
  parametrosDeVistas({ idTipoLogo: TIPO_LOGO.vinil, es3D: false, girado: false }).girado === 3,
);

// (1) Sublíneas 05/09 nunca en bordado.
comprobar("sublínea 05 (impreso) fuera", !seOfrece({ subLin: "05" }));
comprobar("sublínea 09 (vinil) fuera", !seOfrece({ subLin: "09 " }));
comprobar("sublínea 01 dentro", seOfrece({ subLin: "01" }));

// (2) Medidas: solo del tipo de prenda, activas y del mismo giro.
const m = (
  idTipoPrenda: number,
  estatus: number,
  girado: boolean,
  ancho: number,
): MedidaDelErp => ({
  idTipoPrenda,
  clase: "PT_CAMISA",
  clave: "P5",
  lin: "08",
  subLin: "01",
  cDiametro: "N",
  vDiametro: null,
  estatus,
  girado,
  talla: "M",
  ancho,
  alto: 5,
  diametro: null,
});
const todas = [m(13, 1, false, 9), m(14, 1, false, 20), m(13, 2, false, 30), m(13, 1, true, 12)];
const deLa13 = medidasDeLaPrenda(todas, 13, false);
comprobar(
  "medida de la camisa 13: solo su renglón activo sin giro",
  deLa13.length === 1 && deLa13[0]!.ancho === 9,
  `${deLa13.map((x) => x.ancho)}`,
);
comprobar("girado toma la medida girada", medidasDeLaPrenda(todas, 13, true)[0]?.ancho === 12);
comprobar(
  "otro tipo sin renglones: vacío, no cae a otra prenda",
  medidasDeLaPrenda(todas, 99, false).length === 0,
);

// (4) No repetir posición; sin máximo ni incompatibles en el NT.
comprobar("0801P5 ya ocupada", yaOcupada(["0801P5", "0801Q6"], "0801p5"));
comprobar("0801Q8 libre", !yaOcupada(["0801P5"], "0801Q8"));
comprobar(
  "el NT no tiene máximo ni regiones incompatibles",
  SIN_REGLA_EN_EL_NT.maximoDePosicionesPorPrenda === null &&
    SIN_REGLA_EN_EL_NT.regionesIncompatibles === null,
);

// (5) Regiones sin vista: se dicen.
comprobar(
  "gorra: frente sin vista se avisa",
  avisoDeRegionesSinVista(["Frente", "Frente", "Derecho"]) === "Sin vista para: Frente, Derecho",
);
comprobar("sin huecos, sin aviso", avisoDeRegionesSinVista([]) === null);

// (6) El editor pasa el logo REAL a los SP: técnica de la elección y, si es
// un logo del cliente en el ERP, su tipo, su «3D» y su giro.
comprobar(
  "técnica → IdTipoLogotipo (Bordado 1, Impreso 3, Vinil 8, Gorra 5, aplicación 2, dry 7)",
  idTipoLogoDeTecnica("Bordado") === 1 &&
    idTipoLogoDeTecnica("Impreso") === 3 &&
    idTipoLogoDeTecnica("Vinil") === 8 &&
    idTipoLogoDeTecnica("Gorra") === 5 &&
    idTipoLogoDeTecnica("Bordado con Aplicación") === 2 &&
    idTipoLogoDeTecnica("Bordado dry action") === 7,
);
comprobar("sin elección: el logo por omisión", logoDelPedidoDe(undefined) === LOGO_POR_OMISION);
const impreso = logoDelPedidoDe("Impreso");
comprobar(
  "impreso del pedido: los SP no filtran giro (vistas 3, posiciones «3»)",
  parametrosDeVistas(impreso).girado === 3 && parametrosDePosiciones(impreso).girado === "3",
);
const delCliente = logoDelPedidoDe("Bordado", {
  idTipoLogo: 1,
  descripcionTamano: "BORDADO 3D MEDIANO",
  girado: true,
});
comprobar(
  "logo del cliente 3D y girado: vistas 1/1, posiciones «1»/1",
  parametrosDeVistas(delCliente).girado === 1 &&
    parametrosDeVistas(delCliente).bordado3d === 1 &&
    parametrosDePosiciones(delCliente).girado === "1" &&
    parametrosDePosiciones(delCliente).bordado3d === 1,
);
comprobar(
  "IdTipoLogo 0 del ERP cae a la técnica elegida",
  logoDelPedidoDe("Vinil", { idTipoLogo: 0, descripcionTamano: "", girado: false }).idTipoLogo ===
    TIPO_LOGO.vinil,
);

console.log(fallas ? `\n${fallas} falla(s)` : "\ntodo ok");
if (fallas) process.exit(1);
