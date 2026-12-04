import {
  configurarConsultorLogotipos,
  fichaDeRecodificacion,
  rutas,
  SQL_FICHA_RECOD,
} from "../../bridge/consultas-logotipos";
import { revisarConsulta, crearConsultorSql, type FilaSql } from "../../bridge/consultar-catalogo";
import { revisarSoloLectura } from "../../bridge/guarda";
import { cargarEnvLocal, leerConfig } from "../../bridge/config";

/* Ficha de recodificación del bridge (recodificacion.md §f P1).
 * Simulado siempre; contra la base viva sólo con `VIVO=1` y .env.local
 * (credenciales cargadas en el proceso, nunca impresas). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas++;
}
async function falla(f: () => Promise<unknown>) {
  try {
    await f();
    return false;
  } catch {
    return true;
  }
}

comprobar("la consulta pasa la guarda de sólo lectura", revisarSoloLectura(SQL_FICHA_RECOD).ok);
let guardaOk = true;
try {
  revisarConsulta({ nombre: "x", texto: SQL_FICHA_RECOD, parametros: [], timeoutMs: 1 });
} catch {
  guardaOk = false;
}
comprobar("la consulta pasa revisarConsulta (SELECT con TOP)", guardaOk);
comprobar(
  "ruta registrada /logotipos/:clave/recodificacion con logotipos:leer",
  rutas.some(
    (r) => r.plantilla === "/logotipos/:clave/recodificacion" && r.scope === "logotipos:leer",
  ),
);

const fila: FilaSql = {
  cve_logo: "LN100",
  cve_sucursal: "norte ",
  tipo_Logo: "Impreso",
  tipo: "R",
  fechagen: new Date("2024-03-01"),
  logo_recod: "LN050",
  fechaRaiz: new Date("2015-02-02"),
  cobrado: "S",
  tieneImagen: 1,
  estatus: "Autorizado",
  enListaNegra: 0,
  recodificadoAqui: null,
  ancho: 24.3,
  alto: "15.0",
  tamano: "Grande ",
  cve_tamano: "lg001b",
};
let vistos: string[] = [];
configurarConsultorLogotipos(async (c) => {
  vistos = c.parametros.map((p) => `${p.nombre}=${p.valor}`);
  return c.parametros[0]?.valor === "NOEXISTE" ? [] : [fila];
});
const f = await fichaDeRecodificacion("ln100", "pruebas");
comprobar("parámetros en mayúsculas", vistos.join(",") === "clave=LN100,sucursal=PRUEBAS");
comprobar("dueña normalizada", f.cveSucursal === "NORTE");
comprobar("impreso por tipo_Logo", f.impreso === true);
comprobar(
  "fecha del original raíz (logo_recod), no la de la recodificación",
  f.fechaOriginal === "2015-02-02",
);
comprobar("imagen y lista negra", f.tieneImagen && !f.enListaNegra);
/* REV-6 (2026-12-04): la medida sale, en orden, de pvlogoobserv2.AnchoX/AltoY,
 * de X/Y en pvlogoobserv2.observaciones y de pvcatlogotipos.ancho/alto. */
comprobar(
  "la consulta lee AnchoX, AltoY y observaciones de pvlogoobserv2",
  SQL_FICHA_RECOD.includes("o.AnchoX FROM pvlogoobserv2") &&
    SQL_FICHA_RECOD.includes("o.AltoY FROM pvlogoobserv2") &&
    SQL_FICHA_RECOD.includes("o.observaciones AS varchar(2000)) FROM pvlogoobserv2"),
);
comprobar(
  "sin renglón en pvlogoobserv2 (como PB326): la medida es la de pvcatlogotipos",
  f.anchoCm === 24.3 && f.altoCm === 15 && f.origenDeLaMedida === "catalogo",
);
{
  const con = async (extra: FilaSql) => {
    configurarConsultorLogotipos(async () => [{ ...fila, ...extra }]);
    return fichaDeRecodificacion("PB544", "PRUEBAS");
  };
  /* PB544 de PRUEBAS (base viva): ancho «7», alto «A PROPORCION», AnchoX 7, AltoY 8.8. */
  const pb544 = await con({ ancho: "7", alto: "A PROPORCION", AnchoX: 7, AltoY: 8.8 });
  comprobar(
    "PB544: manda AnchoX/AltoY (7 × 8.8) sobre «A PROPORCION»",
    pb544.anchoCm === 7 && pb544.altoCm === 8.8 && pb544.origenDeLaMedida === "observ2-xy",
  );
  const delTexto = await con({
    ancho: "8",
    alto: "PROPORCION",
    AnchoX: 0,
    AltoY: 0,
    observaciones: "SL2648\r\n1. GRIS 1156\r\nX: 10\r\nY: 5.7\r\nP: 4793\r\nR: 3",
  });
  comprobar(
    "AnchoX en 0: X e Y del texto de observaciones (10 × 5.7)",
    delTexto.anchoCm === 10 &&
      delTexto.altoCm === 5.7 &&
      delTexto.origenDeLaMedida === "observ2-texto",
  );
  const nada = await con({ ancho: "8", alto: "A PROPORCION", AnchoX: null, AltoY: null });
  comprobar(
    "sin medida completa en ninguna de las tres: null, no se supone",
    nada.anchoCm === null && nada.altoCm === null && nada.origenDeLaMedida === null,
  );
  configurarConsultorLogotipos(async (c) => {
    vistos = c.parametros.map((p) => `${p.nombre}=${p.valor}`);
    return c.parametros[0]?.valor === "NOEXISTE" ? [] : [fila];
  });
}
// PB 10609 (2026-10-27): medida y escalón del original, de pvcatlogotipos.
comprobar(
  "la consulta lee ancho, alto, tamano y cve_tamano del original",
  /lo\.ancho, lo\.alto, lo\.tamano, lo\.cve_tamano/.test(SQL_FICHA_RECOD),
);
comprobar(
  "ficha con medida y escalón del original (24.3×15 Grande LG001B)",
  f.anchoCm === 24.3 && f.altoCm === 15 && f.tamano === "Grande" && f.cveTamano === "LG001B",
  `${f.anchoCm}×${f.altoCm} ${f.tamano} ${f.cveTamano}`,
);
comprobar("no existe → 404", await falla(() => fichaDeRecodificacion("NOEXISTE", "PRUEBAS")));
comprobar("clave inválida → 400", await falla(() => fichaDeRecodificacion("x'; --", "PRUEBAS")));

if (process.env.VIVO === "1") {
  cargarEnvLocal();
  const cfg = leerConfig();
  if (!cfg.sql) comprobar("VIVO=1 pero no hay SQL configurado", false);
  else {
    const c = crearConsultorSql(cfg.sql);
    configurarConsultorLogotipos(c);
    const t0 = Date.now();
    const v = await fichaDeRecodificacion("LN25336", "PRUEBAS");
    comprobar(
      "VIVO · LN25336 pedido desde PRUEBAS",
      !!v.cveSucursal && !!v.estatus,
      `${v.cveSucursal} · ${v.estatus} · ${v.tipoLogo} · ${v.fechaOriginal} · imagen=${v.tieneImagen} · negra=${v.enListaNegra} · aquí=${v.recodificadoAqui ?? "-"} · ${Date.now() - t0} ms`,
    );
    const negra = await c({
      nombre: "negra",
      texto:
        "SELECT TOP 1 n.Logo FROM LogosNoRecod n INNER JOIN pvcatlogotipos l ON l.cve_logo = n.Logo",
      parametros: [],
      timeoutMs: 10_000,
    });
    const claveNegra = String(negra[0]?.["Logo"] ?? "").trim();
    if (claveNegra) {
      const n = await fichaDeRecodificacion(claveNegra, "PRUEBAS");
      comprobar(
        "VIVO · un logotipo de LogosNoRecod sale enListaNegra",
        n.enListaNegra,
        n.cveSucursal,
      );
    }
  }
}

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nreglas-bridge-recodificacion: todo ok");
process.exit(fallas ? 1 : 0);
