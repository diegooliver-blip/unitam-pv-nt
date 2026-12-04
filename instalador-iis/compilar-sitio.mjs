// COMPILA EL SITIO PARA EL SERVIDOR DE IIS, SIEMPRE CON LAS MISMAS VARIABLES.
//
// Por qué existe (2026-12-04): las variables VITE_* quedan DENTRO del paquete
// del navegador al compilar. Las carpetas V4 y V6 se compilaron con la
// dirección pública del QR; la V7 y la V8 se compilaron a mano sin ella y el
// código QR volvió a apuntar a http://172.16.0.x: sólo servía dentro del wifi
// de UNITAM. Nadie lo notó hasta que un cliente intentó subir su logotipo con
// datos móviles. Un comando escrito a mano se puede quedar corto; éste no.
//
//   node instalador-iis/compilar-sitio.mjs [https://direccion-publica]
//
// Compila y DESPUÉS abre el paquete para comprobar que lleva lo que debe. Si
// falta algo, termina con error: una carpeta mal compilada no se arma.
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const PUBLICA = (process.argv[2] ?? "https://unitam-pv-nt.vercel.app").replace(/\/+$/, "");
if (!/^https:\/\/[a-z0-9.-]+$/i.test(PUBLICA)) {
  console.error(`La dirección pública debe ser https://dominio (llegó «${PUBLICA}»).`);
  process.exit(1);
}

const variables = {
  // El bridge por el mismo sitio de IIS (/erp/*), sin puente remoto.
  VITE_ERP_BRIDGE_URL: "/.",
  VITE_ERP_MODO: "directo",
  VITE_ERP_PUENTE: "0",
  // El QR lleva al sitio público: el celular sube ahí desde cualquier red y
  // este servidor lo recoge (src/lib/relay-logo.ts, «EL QR DESDE CUALQUIER RED»).
  VITE_URL_PUBLICA: PUBLICA,
};
console.log("[compilar-sitio] variables:", variables);

const r = spawnSync("npm", ["run", "build"], {
  stdio: "inherit",
  shell: true,
  // MSYS (Git Bash) convierte "/." en una ruta de Windows; se le dice que no.
  env: { ...process.env, ...variables, MSYS_NO_PATHCONV: "1", MSYS2_ARG_CONV_EXCL: "*" },
});
if (r.status !== 0) {
  console.error("[compilar-sitio] la compilación falló.");
  process.exit(r.status ?? 1);
}

/** Todo el texto de los .js/.mjs de una carpeta (recursivo). */
function leerPaquete(dir) {
  let texto = "";
  for (const n of readdirSync(dir)) {
    const ruta = join(dir, n);
    if (statSync(ruta).isDirectory()) texto += leerPaquete(ruta);
    else if (/\.m?js$/.test(n)) texto += readFileSync(ruta, "utf8");
  }
  return texto;
}
const navegador = leerPaquete(join(".output", "public", "assets"));
const servidor = leerPaquete(join(".output", "server"));
const fallas = [];
if (!navegador.includes(PUBLICA))
  fallas.push(`el paquete del navegador NO lleva ${PUBLICA}: el QR apuntaría a la IP interna`);
if (!servidor.includes(PUBLICA))
  fallas.push(`el servidor NO lleva ${PUBLICA}: no sabría de dónde recoger lo que sube el celular`);
if (/[A-Za-z]:[\\/]+Program Files[\\/]+Git/.test(navegador))
  fallas.push("el paquete lleva una ruta de Git Bash en lugar de «/.» (ERP sin conexión en todo)");
if (fallas.length > 0) {
  for (const f of fallas) console.error(`[compilar-sitio] FALLA: ${f}`);
  process.exit(1);
}
const indice = readdirSync(join(".output", "public", "assets")).find((n) =>
  /^index-.*\.js$/.test(n),
);
console.log(`[compilar-sitio] listo. QR público: ${PUBLICA}. Paquete: ${indice ?? "?"}`);
console.log(`[compilar-sitio] anota en VERSION.txt la línea:  qr-publico=${PUBLICA}`);
