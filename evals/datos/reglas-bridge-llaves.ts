import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/* API keys del bridge (api/v1): emitir, verificar, revocar, rotar y recargar en
 * caliente, contra un almacén temporal. Ningún secreto de esta prueba es real. */

const carpeta = mkdtempSync(join(tmpdir(), "unitam-llaves-"));
const ruta = join(carpeta, "llaves.json");
process.env["ERP_BRIDGE_LLAVES"] = ruta;
process.env["ERP_BRIDGE_PEPPER"] = "pepper-de-prueba-0123456789abcdef";
process.env["ERP_BRIDGE_ENTORNO"] = "test";

const {
  emitirLlave,
  extraerLlave,
  listarLlaves,
  revocarLlave,
  rotarLlave,
  verificarLlave,
  reiniciarCacheDeLlaves,
} = await import("../../bridge/llaves");

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Más que el respaldo por mtime (1 s): la recarga no depende de que fs.watch dispare. */
const RECARGA_MS = 1_200;

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

try {
  const a = emitirLlave({
    nombre: "Vercel prueba",
    scopes: ["clientes:buscar", "precios:leer"],
    sucursales: ["norte"],
    dias: 30,
    rpm: 60,
  });
  comprobar(
    "formato unt_<entorno>_<id12>_<base62>",
    /^unt_test_[a-z2-7]{12}_[0-9A-Za-z]{43}$/.test(a.secreto),
  );
  comprobar("el id del registro va en el secreto", a.secreto.split("_")[2] === a.registro.id);

  const v = verificarLlave(`Bearer ${a.secreto}`);
  comprobar("emitir y verificar (Authorization: Bearer)", v?.id === a.registro.id);
  comprobar(
    "scopes conservados",
    v?.scopes.join() === "clientes:buscar,precios:leer",
    v?.scopes.join(),
  );
  comprobar("sucursales y rpm conservados", v?.sucursales.join() === "NORTE" && v?.rpm === 60);
  comprobar("el registro verificado no trae hash", v !== null && !("hash" in v));
  comprobar("X-Api-Key (token a secas)", verificarLlave(a.secreto)?.id === a.registro.id);
  comprobar(
    "extraerLlave: Authorization o X-Api-Key",
    extraerLlave({ authorization: `Bearer ${a.secreto}` }) === `Bearer ${a.secreto}` &&
      extraerLlave({ "x-api-key": a.secreto }) === a.secreto &&
      extraerLlave({}) === undefined,
  );
  comprobar(
    "por cualquiera de las dos cabeceras verifica",
    verificarLlave(extraerLlave({ authorization: `Bearer ${a.secreto}` }))?.id === a.registro.id &&
      verificarLlave(extraerLlave({ "x-api-key": a.secreto }))?.id === a.registro.id,
  );

  const ultimo = a.secreto.at(-1) === "A" ? "B" : "A";
  comprobar("secreto alterado → null", verificarLlave(a.secreto.slice(0, -1) + ultimo) === null);
  const idFalso = a.registro.id === "aaaaaaaaaaaa" ? "bbbbbbbbbbbb" : "aaaaaaaaaaaa";
  comprobar(
    "id inexistente → null",
    verificarLlave(a.secreto.replace(a.registro.id, idFalso)) === null,
  );
  comprobar(
    "otro entorno → null",
    verificarLlave(a.secreto.replace("unt_test_", "unt_prod_")) === null,
  );
  comprobar(
    "vacía / basura → null",
    verificarLlave(undefined) === null && verificarLlave("Bearer x") === null,
  );

  const disco = readFileSync(ruta, "utf8");
  comprobar(
    "el archivo no contiene el secreto en claro",
    !disco.includes(a.secreto) && !disco.includes(a.secreto.split("_")[3]!),
  );
  comprobar("el archivo guarda el hash", /"hash": "[0-9a-f]{64}"/.test(disco));
  comprobar(
    "listarLlaves no expone hashes",
    listarLlaves().every((l) => !("hash" in l)),
  );

  // Vencida (editando el archivo a mano: también prueba la recarga en caliente).
  const b = emitirLlave({ nombre: "vence", scopes: ["salud:leer"] });
  comprobar("llave b vigente", verificarLlave(b.secreto)?.id === b.registro.id);
  const conVencida = JSON.parse(readFileSync(ruta, "utf8"));
  conVencida.llaves.find((l: { id: string }) => l.id === b.registro.id).expira = new Date(
    Date.now() - 1000,
  ).toISOString();
  writeFileSync(ruta, JSON.stringify(conVencida, null, 2));
  await esperar(RECARGA_MS);
  comprobar(
    "vencida → null (recarga en caliente tras edición externa)",
    verificarLlave(b.secreto) === null,
  );

  // Revocada.
  const c = emitirLlave({ nombre: "revocar", scopes: ["hilos:leer"] });
  comprobar("revocarLlave devuelve true", revocarLlave(c.registro.id));
  comprobar("revocada → null", verificarLlave(c.secreto) === null);
  comprobar("revocar id inexistente → false", revocarLlave("zzzzzzzzzzzz") === false);

  // Rotación.
  const r = rotarLlave(a.registro.id);
  comprobar(
    "rotar: llave nueva con otro id",
    r.registro.id !== a.registro.id && verificarLlave(r.secreto)?.id === r.registro.id,
  );
  comprobar(
    "rotar: mismos scopes, sucursales y rpm",
    r.registro.scopes.join() === a.registro.scopes.join() &&
      r.registro.sucursales.join() === "NORTE" &&
      r.registro.rpm === 60,
  );
  const gracia = Date.parse(r.viejaExpira) - Date.now();
  comprobar(
    "rotar: la vieja vive ≤ 7 días",
    gracia > 6.9 * 864e5 && gracia <= 7 * 864e5,
    r.viejaExpira,
  );
  comprobar("rotar: la vieja aún verifica", verificarLlave(a.secreto)?.id === a.registro.id);

  // Recarga en caliente: otro proceso (simulado) agrega una llave al archivo.
  const otraCarpeta = mkdtempSync(join(tmpdir(), "unitam-llaves-b-"));
  process.env["ERP_BRIDGE_LLAVES"] = join(otraCarpeta, "llaves.json");
  const d = emitirLlave({ nombre: "externa", scopes: ["sucursales:leer"] });
  const registroExterno = JSON.parse(readFileSync(join(otraCarpeta, "llaves.json"), "utf8"))
    .llaves[0];
  process.env["ERP_BRIDGE_LLAVES"] = ruta;
  comprobar(
    "antes de copiarla, la llave externa no existe aquí",
    verificarLlave(d.secreto) === null,
  );
  const actual = JSON.parse(readFileSync(ruta, "utf8"));
  actual.llaves.push(registroExterno);
  writeFileSync(ruta, JSON.stringify(actual, null, 2));
  await esperar(RECARGA_MS);
  comprobar(
    "recarga en caliente: la llave agregada por fuera verifica",
    verificarLlave(d.secreto)?.id === d.registro.id,
  );
  rmSync(otraCarpeta, { recursive: true, force: true });

  // Ruta con nombre corto 8.3 (p. ej. C:\Users\SISTEM~1\...): fs.watch no debe tumbar el proceso.
  const corta = process.platform === "win32" ? (process.env["TEMP"] ?? "").trim() : "";
  if (corta.includes("~")) {
    const carpetaCorta = mkdtempSync(join(corta, "unitam-llaves-8dot3-"));
    process.env["ERP_BRIDGE_LLAVES"] = join(carpetaCorta, "llaves.json");
    const e = emitirLlave({ nombre: "ruta corta", scopes: ["salud:leer"] });
    comprobar(
      "ruta 8.3: emitir y verificar",
      verificarLlave(e.secreto)?.id === e.registro.id,
      corta,
    );
    const crudo = JSON.parse(readFileSync(process.env["ERP_BRIDGE_LLAVES"], "utf8"));
    crudo.llaves[0].revocada = true;
    writeFileSync(process.env["ERP_BRIDGE_LLAVES"], JSON.stringify(crudo, null, 2));
    await esperar(RECARGA_MS);
    comprobar(
      "ruta 8.3: recarga en caliente sin tumbar el proceso",
      verificarLlave(e.secreto) === null,
    );
    reiniciarCacheDeLlaves();
    process.env["ERP_BRIDGE_LLAVES"] = ruta;
    rmSync(carpetaCorta, { recursive: true, force: true });
  } else {
    console.log("  --    ruta 8.3: TEMP sin nombre corto en este equipo, caso omitido");
  }

  comprobar(
    "sin pepper → null (falla cerrada)",
    (() => {
      const p = process.env["ERP_BRIDGE_PEPPER"];
      delete process.env["ERP_BRIDGE_PEPPER"];
      const res = verificarLlave(r.secreto);
      process.env["ERP_BRIDGE_PEPPER"] = p;
      return res === null;
    })(),
  );
  comprobar(
    "otro pepper → null",
    (() => {
      const p = process.env["ERP_BRIDGE_PEPPER"];
      process.env["ERP_BRIDGE_PEPPER"] = "otro-pepper-distinto-0123456789";
      const res = verificarLlave(r.secreto);
      process.env["ERP_BRIDGE_PEPPER"] = p;
      return res === null;
    })(),
  );
  comprobar(
    "scope desconocido se rechaza al emitir",
    (() => {
      try {
        emitirLlave({ nombre: "x", scopes: ["borrar:todo" as never] });
        return false;
      } catch {
        return true;
      }
    })(),
  );
} finally {
  reiniciarCacheDeLlaves();
  rmSync(carpeta, { recursive: true, force: true });
}

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden.");
process.exit(fallas ? 1 : 0);
