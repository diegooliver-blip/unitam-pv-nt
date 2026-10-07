/* Alta de colaboradoras de la plataforma (login propio, 2026-10-07).
 *
 *   npm run usuarios -- crear --usuario maria.lopez --sucursal PRUEBAS --rol colaboradora
 *   npm run usuarios -- crear … --contrasena   (pide contraseña por la entrada, sin eco en historial)
 *   npm run usuarios -- desactivar --usuario maria.lopez
 *   npm run usuarios -- listar
 *
 * Por omisión GENERA un PIN aleatorio de 6 dígitos y lo imprime UNA vez: se
 * le entrega a la colaboradora y no queda en ningún otro lado (sólo su hash).
 * Con BLOB_READ_WRITE_TOKEN en el entorno (el del store privado de producción,
 * `vercel env pull`) lo guarda en Blob y entra al momento. Sin él, imprime la
 * línea JSON para `PLATAFORMA_USUARIOS` (desarrollo). */
import { randomInt } from "node:crypto";
import { createInterface } from "node:readline/promises";

import {
  hashDeSecreto,
  normalizarUsuario,
  PATRON_USUARIO,
  ROLES,
  secretoAceptable,
  type RegistroDeUsuario,
  type RolDePlataforma,
} from "../src/server/plataforma/sesion";
import { buscarUsuario, guardarUsuario, listarUsuarios } from "../src/server/plataforma/usuarios";

function bandera(nombre: string): string | undefined {
  const i = process.argv.indexOf(`--${nombre}`);
  const v = i >= 0 ? process.argv[i + 1] : undefined;
  return v && !v.startsWith("--") ? v : undefined;
}
const tiene = (nombre: string) => process.argv.includes(`--${nombre}`);
const fallar = (m: string): never => {
  console.error(`✗ ${m}`);
  process.exit(1);
};
const hayBlob = () => Boolean(process.env["BLOB_READ_WRITE_TOKEN"]?.trim());

async function crear() {
  const usuario = normalizarUsuario(bandera("usuario") ?? "");
  const sucursal = (bandera("sucursal") ?? "").trim().toUpperCase();
  const rol = (bandera("rol") ?? "colaboradora") as RolDePlataforma;
  if (!PATRON_USUARIO.test(usuario)) fallar("--usuario: 3 a 32 de a-z 0-9 . _ -");
  if (!/^[A-Z0-9_-]{2,15}$/.test(sucursal)) fallar("--sucursal: clave del ERP (p. ej. PRUEBAS)");
  if (!ROLES.includes(rol)) fallar(`--rol: ${ROLES.join(" | ")}`);
  if (hayBlob() && (await buscarUsuario(usuario)) && !tiene("reemplazar")) {
    fallar(`«${usuario}» ya existe. Usa --reemplazar para cambiarle el PIN.`);
  }

  let secreto: string;
  if (tiene("contrasena")) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    secreto = await rl.question("Contraseña (≥10 caracteres, no sólo dígitos): ");
    rl.close();
  } else {
    secreto = String(randomInt(0, 1_000_000)).padStart(6, "0");
  }
  if (!secretoAceptable(secreto)) fallar("PIN de 6 dígitos o contraseña de ≥10 caracteres.");

  const r: RegistroDeUsuario = {
    usuario,
    sucursal,
    rol,
    hash: await hashDeSecreto(secreto),
    activo: true,
    creado: new Date().toISOString(),
  };
  if (hayBlob()) {
    await guardarUsuario(r);
    console.log(`✓ ${usuario} (${rol}, ${sucursal}) guardado en el Blob privado.`);
  } else {
    console.log("Sin BLOB_READ_WRITE_TOKEN: agrega este objeto al arreglo PLATAFORMA_USUARIOS:");
    console.log(JSON.stringify(r));
  }
  if (!tiene("contrasena")) console.log(`PIN (se muestra sólo esta vez): ${secreto}`);
}

async function desactivar() {
  const usuario = normalizarUsuario(bandera("usuario") ?? "");
  if (!hayBlob()) fallar("Desactivar requiere BLOB_READ_WRITE_TOKEN.");
  const r = await buscarUsuario(usuario);
  if (!r) fallar(`«${usuario}» no existe.`);
  await guardarUsuario({ ...r!, activo: false });
  console.log(`✓ ${usuario} desactivado (su sesión abierta vence al terminar el turno).`);
}

async function main() {
  const orden = process.argv[2];
  if (orden === "crear") return crear();
  if (orden === "desactivar") return desactivar();
  if (orden === "listar") {
    if (!hayBlob()) fallar("Listar requiere BLOB_READ_WRITE_TOKEN.");
    for (const u of await listarUsuarios()) console.log(u);
    return;
  }
  fallar("Uso: npm run usuarios -- crear|desactivar|listar --usuario … --sucursal … --rol …");
}

void main();
