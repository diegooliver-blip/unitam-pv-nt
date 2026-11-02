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
