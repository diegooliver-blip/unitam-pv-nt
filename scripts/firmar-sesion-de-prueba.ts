/* Firma una sesión de PRUEBAS con el secreto de UN bridge de prueba (su
 * %ProgramData%\unitam-bridge\sesion.secreto), para probar la carpeta de IIS en
 * el simulador con el bridge validando de verdad (e2e/iis.config.ts).
 *
 *   npx tsx scripts/firmar-sesion-de-prueba.ts <ruta de sesion.secreto> [USUARIO] [SUCURSAL]
 *
 * Nunca con el secreto del servidor de UNITAM: sólo con el de un bridge local
 * arrancado con su propio ProgramData. Imprime la firma y nada más. */
import { readFileSync } from "node:fs";
import { firmarSesion } from "../bridge/sesion";

const [archivo, usuario = "JBARRIOS", sucursal = "PRUEBAS"] = process.argv.slice(2);
if (!archivo) {
  console.error(
    "uso: npx tsx scripts/firmar-sesion-de-prueba.ts <sesion.secreto> [USUARIO] [SUCURSAL]",
  );
  process.exit(2);
}
const secreto = readFileSync(archivo, "utf8").trim();
process.stdout.write(firmarSesion(usuario, secreto, Date.now(), { origen: "l", sucursal }));
