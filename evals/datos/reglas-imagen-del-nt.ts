import {
  claveDeRutaImagen,
  configurarConsultorLectura,
  imagenDelLogotipo,
  SQL_SUCURSAL_DEL_LOGO,
  URL_LECTURA_POR_OMISION,
} from "../../bridge/logotipos-lectura";
import { revisarConsulta } from "../../bridge/consultar-catalogo";
import { revisarSoloLectura } from "../../bridge/guarda";

/* La imagen de un logotipo leída del NT (2026-10-19). URL de framework.config,
 * sección «ImagenesPV», clave «logotipos». Simulado: no toca la red. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas++;
}

comprobar("URL del NT", URL_LECTURA_POR_OMISION === "http://172.16.0.17/POS/logos/");
comprobar("la consulta de sucursal es sólo lectura", revisarSoloLectura(SQL_SUCURSAL_DEL_LOGO).ok);
let conTop = true;
try {
  revisarConsulta({ nombre: "x", texto: SQL_SUCURSAL_DEL_LOGO, parametros: [], timeoutMs: 1 });
} catch {
  conTop = false;
}
comprobar("la consulta de sucursal pasa revisarConsulta", conTop);

comprobar("ruta de imagen", claveDeRutaImagen("/erp/logotipos/PB416/imagen") === "PB416");
comprobar("otra ruta no es de imagen", claveDeRutaImagen("/erp/logotipos/buscar") === null);

const pedidas: string[] = [];
const fetchFalso = (async (u: string) => {
  pedidas.push(u);
  if (u.endsWith("/PRUEBAS/PB416.jpg"))
    return new Response(new Uint8Array([0xff, 0xd8, 0xff]), {
      status: 200,
      headers: { "content-type": "image/jpeg" },
    });
  return new Response("no", { status: 404, headers: { "content-type": "text/html" } });
}) as unknown as typeof fetch;
configurarConsultorLectura(async () => [{ cve_sucursal: "pruebas " }]);

const a = await imagenDelLogotipo("pb416", null, { f: fetchFalso });
comprobar(
  "sin sucursal la busca en pvcatlogotipos y lee <SUC>/<CLAVE>.jpg",
  a?.tipo === "image/jpeg",
);
comprobar(
  "URL armada como el NT",
  pedidas[0] === "http://172.16.0.17/POS/logos/PRUEBAS/PB416.jpg",
  pedidas[0],
);
const b = await imagenDelLogotipo("LE100", "EJERCITO", { f: fetchFalso });
comprobar("inexistente → null", b === null);
comprobar(
  "con sucursal no consulta y arma EJERCITO/LE100",
  pedidas.at(-1)!.endsWith("/EJERCITO/LE100.jpg"),
);
const c = await imagenDelLogotipo("../x", null, { f: fetchFalso });
const d = await imagenDelLogotipo("LN1", "../../windows", { f: fetchFalso });
comprobar("rechaza rutas con ..", c === null && d === null);
comprobar(
  "no pidió nada con claves inválidas",
  pedidas.every((u) => !u.includes("..")),
);

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo bien.");
process.exit(fallas ? 1 : 0);
