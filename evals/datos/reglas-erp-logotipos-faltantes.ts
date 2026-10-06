import { existsSync, readFileSync } from "node:fs";
import {
  contactoBloquea,
  faltaDeContacto,
  type ContactoDelAlta,
} from "@/lib/erp/contacto-del-alta";
import {
  deudaDeDigitalizacion,
  esDupliDe,
  skuAdmiteLogo,
  skusAdmitidos,
} from "@/lib/erp/digitalizacion-del-nt";
import {
  rechazoPorPrecioNormal,
  rotuloSuperFast,
  superFastDelPedido,
} from "@/lib/erp/marca-super-fast";
import { conteoPorGrupo, MATRIZ_REGLAS_LOGOTIPOS } from "@/lib/erp/matriz-reglas-logotipos";

/* Reglas de logotipos que faltaban (mandato 2026-10-06) y la matriz de cobertura.
 * Spu_solLogObtieneLogos.sql:16,21 · UscServicioEdit.cs:337-365
 * AccionesLogotipos.cs:1906-1951 · EditorPedido.cs:2048 · spu_Pedidos_Ins_Upd.sql:775-793 */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* ── EsDupli y SKU de digitalización ─────────────────────────────────────── */
comprobar(
  "EsDupli · duplicado gana sobre fotobotón",
  esDupliDe({ duplicado: "LN100", cveTamano: "LGF001" }) === 1,
);
comprobar("EsDupli · LGF* es fotobotón", esDupliDe({ duplicado: null, cveTamano: "LGF001" }) === 2);
comprobar("EsDupli · LG020A es 3D", esDupliDe({ duplicado: "", cveTamano: "LG020A" }) === 3);
comprobar("EsDupli · lo demás es 0", esDupliDe({ duplicado: null, cveTamano: "LG001A" }) === 0);
comprobar(
  "SKU · normal acepta duplicado (no es simétrico)",
  skuAdmiteLogo("DIGITALIZACION", 1).admite,
);
comprobar(
  "SKU · normal rechaza 3D, con motivo",
  !skuAdmiteLogo("DIGITALIZACION", 3).admite &&
    /3D/.test(skuAdmiteLogo("DIGITALIZACION", 3).motivo),
);
comprobar("SKU · preferencial exige duplicado", !skuAdmiteLogo("DIGITALIZAPREFE", 0).admite);
comprobar("SKU · 3D sólo con 3D", skusAdmitidos(3).join() === "DIGITALIZAC3DST");
comprobar(
  "SKU · fotobotón admite normal o fotobotón",
  skusAdmitidos(2).join() === "DIGITALIZACION,DIGITALIZAFOTST",
);

/* ── Deuda de digitalización del logotipo existente ─────────────────────── */
const d = (tipo: string | null, cobrado: string | null, suc = "NORTE") =>
  deudaDeDigitalizacion({ tipo, cobrado, cveSucursal: suc }, "NORTE");
comprobar("deuda · nuevo y no cobrado → por cobrar", d("N", "N").estado === "por-cobrar");
comprobar("deuda · cobrado NULL cuenta como N (el SP)", d("N", null).estado === "por-cobrar");
comprobar(
  "deuda · ya cobrado → no se cobra, con motivo",
  d("N", "S").estado === "no-se-cobra" && /ya se cobró/.test(d("N", "S").motivo),
);
comprobar("deuda · recodificación no se cobra", d("R", "N").estado === "no-se-cobra");
comprobar("deuda · otra sucursal no se cobra", d("N", "N", "EJERCITO").estado === "no-se-cobra");
comprobar(
  "deuda · sin datos del catálogo → no se sabe",
  deudaDeDigitalizacion(null, "NORTE").estado === "no-se-sabe",
);

/* ── Contacto del alta ───────────────────────────────────────────────────── */
const c = (x: Partial<ContactoDelAlta>): ContactoDelAlta => ({
  sms: false,
  correoMarcado: false,
  celular: "",
  correo: "",
  enListaNegra: false,
  ...x,
});
const ids = (x: Partial<ContactoDelAlta>) =>
  faltaDeContacto(c(x))
    .map((f) => f.id)
    .join();
comprobar(
  "contacto · SMS con 10 dígitos limpio pasa",
  ids({ sms: true, celular: "833 123 4567" }) === "",
);
comprobar("contacto · SMS sin celular ni correo bloquea", ids({ sms: true }) === "sin-celular");
comprobar(
  "contacto · SMS con 9 dígitos bloquea",
  ids({ sms: true, celular: "833123456" }) === "celular-corto",
);
comprobar(
  "contacto · lista negra bloquea",
  ids({ sms: true, celular: "8331234567", enListaNegra: true }) === "lista-negra",
);
comprobar(
  "contacto · lista negra sin consultar: no se sabe, no bloquea",
  ids({ sms: true, celular: "8331234567", enListaNegra: null }) === "lista-negra-sin-revisar" &&
    !contactoBloquea(faltaDeContacto(c({ sms: true, celular: "8331234567", enListaNegra: null }))),
);
comprobar(
  "contacto · hueco del ERP (SMS sin celular, con correo) se avisa",
  ids({ sms: true, correo: "a@b.mx" }) === "hueco-sms-sin-celular",
);
comprobar(
  "contacto · correo interno bloquea (también en mayúsculas)",
  ids({ correoMarcado: true, correo: "x@UNITAM.com" }) === "correo-interno",
);
comprobar("contacto · correo vacío bloquea", ids({ correoMarcado: true }) === "sin-correo");

/* ── SuperFast: sólo la marca ───────────────────────────────────────────── */
comprobar("SF · sin marca 'N'", superFastDelPedido([{ express: false }]) === "N");
comprobar(
  "SF · una partida marcada → pedido 'S'",
  superFastDelPedido([{ express: false }, { express: true }]) === "S",
);
comprobar(
  "SF · rótulo es marca, sin monto",
  rotuloSuperFast([{ express: true }]) === "sí (marcado)" &&
    !/\$/.test(rotuloSuperFast([{ express: true }])),
);
const bor = (precioDeLista: number | null) => [
  { claveTamano: "LG001A", lista: "MENUDEO", precioDelPedido: 60, precioDeLista },
];
comprobar(
  "SF · precio normal con marca → el NT rechaza",
  rechazoPorPrecioNormal("S", bor(60)).estado === "rechaza",
);
comprobar("SF · precio distinto pasa", rechazoPorPrecioNormal("S", bor(75)).estado === "pasa");
comprobar(
  "SF · sin precio de lista → no se sabe",
  rechazoPorPrecioNormal("S", bor(null)).estado === "no-se-sabe",
);
comprobar("SF · sin marca no se revisa", rechazoPorPrecioNormal("N", bor(60)).estado === "pasa");
comprobar(
  "SF · ningún módulo de la marca calcula montos",
  !/CARGO|precioSF\s*=/.test(readFileSync("src/lib/erp/marca-super-fast.ts", "utf8")),
);

/* ── La matriz no cita nada que no exista ──────────────────────────────── */
for (const r of MATRIZ_REGLAS_LOGOTIPOS) {
  if (r.estado === "hueco") {
    comprobar(`matriz · hueco con qué falta: ${r.regla.slice(0, 50)}`, !!r.falta && !r.donde);
    continue;
  }
  const ok =
    !!r.donde &&
    existsSync(r.donde.archivo) &&
    new RegExp(`export (async )?(function|const) ${r.donde.simbolo}\\b`).test(
      readFileSync(r.donde.archivo, "utf8"),
    ) &&
    !!r.prueba &&
    existsSync(r.prueba);
  comprobar(
    `matriz · ${r.grupo} · ${r.regla.slice(0, 60)}`,
    ok,
    r.donde ? `${r.donde.archivo}#${r.donde.simbolo}` : "",
  );
}
const conteo = conteoPorGrupo();
console.log("\n  " + JSON.stringify(conteo));

console.log(
  fallas === 0 ? "\nLogotipos (faltantes + matriz): todas pasan.\n" : `\n${fallas} fallas.\n`,
);
process.exit(fallas === 0 ? 0 : 1);
