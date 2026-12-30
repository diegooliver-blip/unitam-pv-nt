import { readFileSync } from "node:fs";
import { claveBaseDelNombre, claveValida, resolverClaveLibre } from "@/lib/clave-cliente";
import {
  conClaveDelCliente,
  faltaDelClienteNuevo,
  frenaAntesDelCierre,
  nombreNormalizado,
  posiblesDuplicados,
} from "@/lib/cliente-nuevo-al-final";
import { evaluarPedido } from "@/lib/reglas/catalogo";
import { encabezado, entrega, opciones, partidas } from "./fixture-plan-al-nt";
import { altaDelClienteNuevo } from "@/lib/erp/pedido-pv/alta-cliente";
import { darDeAltaAntesDelPedido, type AccesoAltaCliente } from "../../bridge/alta-cliente";

/* CLIENTE NUEVO: NOMBRE AL FINAL Y PEDIDO QUE SÍ SE LEVANTA
 * (comentario 14 de la retroalimentación de sucursal, 2026-12-21).
 * Lógica pura; el ERP es de mentira: ninguna prueba lo toca. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok   " : " FALLA "} ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas++;
}
const leer = (r: string) => readFileSync(new URL(`../../${r}`, import.meta.url), "utf8");

console.log("\nLa clave libre la resuelve el ERP · base + sufijo, tope de 15");
const ocupadas = (lista: string[]) => async (c: string) => lista.includes(c);
comprobar(
  "sin choque queda la base",
  (await resolverClaveLibre("JUANAPEREZ", ocupadas([]))) === "JUANAPEREZ",
);
comprobar(
  "con un choque: base-2",
  (await resolverClaveLibre("JUANAPEREZ", ocupadas(["JUANAPEREZ"]))) === "JUANAPEREZ-2",
);
comprobar(
  "con tres choques: base-4",
  (await resolverClaveLibre(
    "JUANAPEREZ",
    ocupadas(["JUANAPEREZ", "JUANAPEREZ-2", "JUANAPEREZ-3"]),
  )) === "JUANAPEREZ-4",
);
const larga = "ABCDEFGHIJKLMNO"; // 15
const libreLarga = await resolverClaveLibre(larga, ocupadas([larga, "ABCDEFGHIJKLM-2"]));
comprobar(
  "una base de 15 se recorta para que el sufijo quepa en 15",
  libreLarga === "ABCDEFGHIJKLM-3" && libreLarga.length <= 15 && claveValida(libreLarga),
  String(libreLarga),
);
comprobar("base inválida → null", (await resolverClaveLibre("CON ESPACIO", ocupadas([]))) === null);
comprobar(
  "la base sale del nombre y siempre cabe en el NT",
  claveValida(claveBaseDelNombre("María José Hernández de la Garza")) &&
    claveBaseDelNombre("ñ") !== "" &&
    claveBaseDelNombre("  ") === "",
);

console.log("\nEl bridge: clave ocupada ya NO rechaza, se da de alta con sufijo");
const guardados: string[] = [];
const acceso: AccesoAltaCliente = {
  claveExiste: async (c) => ["JUANAPEREZ", "JUANAPEREZ-2"].includes(c) || guardados.includes(c),
  clientesConRfc: async () => [],
  cpDeSucursal: async () => "89000",
  guardar: async (p) => {
    guardados.push(p.idcliente);
    return { error: 0, mensaje: "" };
  },
};
const nuevo = {
  nombre: "Juana Pérez",
  clave: "JUANAPEREZ",
  registrado: false,
  rfc: "",
  regimenFiscal: "",
  usoCfdi: "",
  correo: "",
  telefono: "8331234567",
};
const alta = altaDelClienteNuevo(nuevo, "");
comprobar("con nombre y WhatsApp el alta se arma (mostrador por omisión)", alta.datos !== null);
const hechas = new Map<string, string>();
const r1 = await darDeAltaAntesDelPedido("llave-c14-000001", alta.datos, "JUANAPEREZ", {
  acceso,
  real: true,
  hechas,
});
comprobar(
  "clave propuesta ocupada dos veces → alta real con JUANAPEREZ-3",
  r1.ok && r1.modo === "real" && r1.clave === "JUANAPEREZ-3" && guardados[0] === "JUANAPEREZ-3",
  JSON.stringify(r1),
);
const r2 = await darDeAltaAntesDelPedido("llave-c14-000001", alta.datos, "JUANAPEREZ", {
  acceso,
  real: true,
  hechas,
});
comprobar(
  "la misma llave no da de alta dos veces y devuelve la clave final",
  r2.ok && r2.modo === "repetido" && r2.clave === "JUANAPEREZ-3" && guardados.length === 1,
);
const r3 = await darDeAltaAntesDelPedido("llave-c14-000002", alta.datos, "JUANAPEREZ", {
  acceso,
  real: true,
  hechas,
});
comprobar(
  "otra llave con el MISMO cliente (corregir pedido) reusa su clave, sin segunda alta",
  r3.ok && r3.clave === "JUANAPEREZ-3" && guardados.length === 1,
);
const ens = await darDeAltaAntesDelPedido(
  "llave-c14-000003",
  { ...alta.datos, nombre: "OTRA" },
  "JUANAPEREZ",
  {
    acceso,
    real: false,
    hechas,
  },
);
comprobar(
  "en ensayo también se resuelve la clave libre, sin EXEC",
  ens.ok && ens.modo === "ensayo" && ens.clave === "JUANAPEREZ-4" && guardados.length === 1,
  JSON.stringify(ens),
);

console.log("\nEl JSON se reescribe con la clave final antes del EXEC");
const j = {
  general: { cve_cte: "JUANAPEREZ", agente: "X" },
  logotipos: [{ cve_cte: "JUANAPEREZ" }, { cve_cte: "OTRO" }],
};
const j2 = conClaveDelCliente(j, "JUANAPEREZ", "JUANAPEREZ-3");
comprobar(
  "general.cve_cte y los logotipos del cliente llevan la clave final; lo ajeno no se toca",
  j2.general.cve_cte === "JUANAPEREZ-3" &&
    j2.logotipos[0]?.cve_cte === "JUANAPEREZ-3" &&
    j2.logotipos[1]?.cve_cte === "OTRO" &&
    j.general.cve_cte === "JUANAPEREZ",
);
const fuenteBridge = leer("bridge/pedido-pv.ts");
comprobar(
  "bridge/pedido-pv.ts reescribe el JSON con la clave del alta y la devuelve",
  /j = conClaveDelCliente\(j, j\.general\.cve_cte, a\.clave\)/.test(fuenteBridge) &&
    /cliente = \{ clave: a\.clave, alta: a\.modo \}/.test(fuenteBridge),
);
comprobar(
  "espejo en el bridge: sin alta, la clave del pedido tiene que existir en el ERP",
  /conAlta === false && op\.alta\?\.acceso/.test(fuenteBridge) &&
    fuenteBridge.includes("MOTIVO_SIN_ALTA_DEL_CLIENTE"),
);

console.log("\nCandado: cliente nuevo sin los datos mínimos del alta");
const enc = { cliente: "", clienteClave: "", ...nuevo, telefono: "" };
comprobar("sin nada: falta nombre y contacto", faltaDelClienteNuevo(enc, "").length >= 2);
comprobar(
  "con nombre pero sin WhatsApp ni correo: falta el contacto",
  faltaDelClienteNuevo({ ...enc, cliente: "Juana Pérez", clienteClave: "JUANAPEREZ" }, "").some(
    (m) => /WhatsApp o su correo/.test(m),
  ),
);
comprobar(
  "con nombre y WhatsApp de 10: completo, sin CP (va el de la sucursal)",
  faltaDelClienteNuevo(
    { ...enc, cliente: "Juana Pérez", clienteClave: "JUANAPEREZ", telefono: "8331234567" },
    "",
  ).length === 0,
);
comprobar(
  "con factura (RFC real) exige régimen, uso y CP",
  faltaDelClienteNuevo(
    {
      ...enc,
      cliente: "Juana Pérez",
      clienteClave: "JUANAPEREZ",
      telefono: "8331234567",
      rfc: "PELJ800101AB1",
    },
    "",
  ).length === 3,
);
comprobar(
  "un cliente registrado no tiene alta que completar",
  faltaDelClienteNuevo({ ...enc, registrado: true }, "").length === 0,
);
const fuenteCierre = leer("src/lib/cierre.ts");
comprobar(
  "cierre.ts frena «Levantar» en la etiqueta cliente",
  /falta\("cliente", motivoClienteNuevoIncompleto\(faltaAlta\)\)/.test(fuenteCierre),
);
comprobar(
  "el JSON de un no registrado sin alta nunca se manda (plan y envío)",
  /clienteSinAlta: !registro\.solicitud\.cliente\.registrado && !alta\.datos/.test(
    leer("src/lib/erp/plan-json.ts"),
  ) &&
    /sinAlta\s*\?\s*MOTIVO_SIN_ALTA_DEL_CLIENTE/.test(
      leer("src/components/flujo/cierre/EnvioAlPuntoDeVenta.tsx"),
    ),
);
comprobar(
  "el estudio sólo pide logotipos de un cliente registrado",
  /const claveRegistrada = claveComprobadaDelCliente\(encabezado\);/.test(
    leer("src/components/flujo/paso3/Editor.tsx"),
  ),
);
comprobar(
  "el cliente nuevo arranca directo al catálogo y la pantalla va antes del resumen",
  /modo === "nuevo" && sugerido === "cliente"/.test(leer("src/components/momentos/Armar.tsx")) &&
    /<ANombreDeQuien/.test(leer("src/components/momentos/Cerrar.tsx")) &&
    !/import \{ revisarClaveEnDirectorio/.test(leer("src/components/momentos/BloqueCliente.tsx")),
);

console.log("\nDuplicados por nombre normalizado y por teléfono");
const filas = [
  { clave: "JPEREZ", nombre: "JUANA PEREZ", telefono: null },
  { clave: "JPL", nombre: "Juana Pérez López", telefono: null },
  { clave: "PEDRO", nombre: "PEDRO JUAREZ", telefono: "833 123 4567" },
  { clave: "JUAN", nombre: "JUAN", telefono: null },
];
comprobar(
  "normaliza acentos, signos y espacios",
  nombreNormalizado("  Juána,  Pérez. ") === "JUANA PEREZ",
);
const d = posiblesDuplicados("juána pérez", "", filas);
comprobar(
  "mismo nombre normalizado primero; el que lo contiene después; lo ajeno no",
  d.map((x) => x.clave).join() === "JPEREZ,JPL",
  d.map((x) => x.clave).join(),
);
comprobar(
  "el mismo teléfono de diez dígitos manda sobre el nombre",
  posiblesDuplicados("Juana Pérez", "8331234567", filas)[0]?.clave === "PEDRO",
);
comprobar(
  "una sola palabra no arrastra a todos los que empiezan igual",
  posiblesDuplicados("Juan", "", filas)
    .map((x) => x.clave)
    .join() === "JUAN",
);

comprobar(
  "la revisión antes de cobrar también va por el puente (Vercel fuera de la PC del ERP)",
  /rutaAlBridge\s*\.pedir\("\/erp\/pedido-pv\/revisar"/.test(
    leer("src/components/flujo/cierre/RevisionDelErp.tsx"),
  ) && !/vigente\(\) === "puente"/.test(leer("src/components/flujo/cierre/RevisionDelErp.tsx")),
);

console.log("\nDe las prendas a «¿A nombre de quién?» (2026-12-30: el paso estaba tapado)");
{
  const pedido = (e: object, ps = partidas) =>
    evaluarPedido({
      encabezado: { ...encabezado, prioridad: 0, ...e } as never,
      partidas: ps,
      totales: { prendas: 0, subtotal: 0, iva: 0, total: 0 } as never,
      entrega,
      firma: null,
      opciones,
      pagos: [],
      erpConectado: true,
    });
  const frenos = (e: { registrado: boolean } & object, ps = partidas) =>
    pedido(e, ps)
      .filter((a) => frenaAntesDelCierre(a, e.registrado))
      .map((a) => a.id);
  const sinNombre = { cliente: "", clienteClave: "", registrado: false };
  comprobar(
    "la alerta del cliente sin nombre sigue existiendo (si cambia de id, esto avisa)",
    pedido(sinNombre).some((a) => a.id === "cierre.cliente" && a.nivel === "bloquea"),
  );
  comprobar(
    "cliente nuevo con prendas y sin nombre: PASA al cierre, que es donde se pide",
    frenos(sinNombre).length === 0,
    frenos(sinNombre).join(),
  );
  comprobar(
    "sin quien atiende, sin prendas o registrado sin nombre: sigue frenando",
    frenos({ ...sinNombre, agente: "" }).includes("cierre.agente") &&
      frenos(sinNombre, []).length > 0 &&
      frenos({ ...sinNombre, registrado: true }).includes("cierre.cliente"),
  );
  comprobar(
    "«Pagar ahora» usa esa regla y ninguna otra copia",
    /alertas\.some\(\(a\) => frenaAntesDelCierre\(a, encabezado\.registrado\)\)/.test(
      leer("src/routes/index.tsx"),
    ),
  );
}

/* Integración 2026-12-21: de quién es la clave con que se consulta al ERP. */
{
  const { claveComprobadaDelCliente } = await import("../../src/lib/cliente-nuevo-al-final");
  const bien =
    claveComprobadaDelCliente({ registrado: false, clienteClave: "JUANPEREZ" }) === null &&
    claveComprobadaDelCliente({ registrado: true, clienteClave: " JUANPEREZ " }) === "JUANPEREZ" &&
    claveComprobadaDelCliente({ registrado: true, clienteClave: "  " }) === null;
  console.log(
    `${bien ? "  ok  " : " FALLA "} la clave propuesta de un cliente nuevo no consulta logotipos de nadie; la de un registrado sí`,
  );
  if (!bien) fallas++;
}

console.log(fallas === 0 ? "\nCliente nuevo al final: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
