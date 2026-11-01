import { listaValida, ID_DE_LISTA_EN_ERP } from "@/lib/precios";
import {
  COBERTURA_DE_BORDADO,
  LISTAS_CON_PRECIO_DE_BORDADO,
  listaInicialDelCliente,
  listasDeBordadoDelEncabezado,
  listasDelCliente,
  listasDelEncabezado,
  listasFueraDelCliente,
  listasFueraDelPedido,
  listasHabilitadas,
} from "@/lib/erp/listas-del-cliente";
import { prioridadDelCliente } from "@/server/clientes/prioridad-del-cliente.server";
import { CLAVES_EN_EL_ERP, PRIORIDAD, RFC_AUTORIZADO } from "@/server/clientes/prioridad.server";
import { huellaDeClave } from "@/server/clientes/huella-de-clave.server";
import { encabezadoDesdeFicha } from "@/lib/erp/ficha-del-cliente";

/* v41 · Qué listas puede usar cada cliente: el candado de spu_Pedidos_Ins_Upd
 * (partidas :373-380, logos :725-731), aplicado en el selector. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const menudeo = listasHabilitadas({ prioridad: 0, sucursal: "NORTE" });
comprobar(
  "cliente sin prioridad: menudeo, medio mayoreo y promoción",
  menudeo.join() === "MENUDEO,MEDIO MAYOREO,APROMOCION",
  menudeo.join(),
);
const mayoreo = listasHabilitadas({ prioridad: 19, sucursal: "NORTE" });
comprobar(
  "prioridad 19 agrega MAYOREO, no DISTRIBUIDOR",
  mayoreo.includes("MAYOREO") && !mayoreo.includes("DISTRIBUIDOR"),
);
const distr = listasHabilitadas({ prioridad: 20, sucursal: "NORTE" });
comprobar(
  "prioridad 20 agrega MAYOREO y DISTRIBUIDOR",
  distr.includes("MAYOREO") && distr.includes("DISTRIBUIDOR"),
);
comprobar("dos clientes con listas distintas no ven lo mismo", menudeo.join() !== distr.join());
comprobar("PLATINO no en NORTE", !distr.includes("PLATINO"));
comprobar(
  "PLATINO sí en PRUEBAS",
  listasHabilitadas({ prioridad: null, sucursal: "PRUEBAS" }).includes("PLATINO"),
);
comprobar(
  "la preferida se aplica si está habilitada",
  listaInicialDelCliente("DISTRIBUID", distr) === "DISTRIBUIDOR",
);
comprobar(
  "la preferida no habilitada cae a MENUDEO",
  listaInicialDelCliente("DISTRIBUID", menudeo) === "MENUDEO",
);
comprobar(
  "FLDISTRIBU ya no cae en silencio a MENUDEO",
  listaValida("FLDISTRIBU") === "FL DISTRIBUIDOR",
);
comprobar(
  "ID de 10 caracteres para el NT",
  ID_DE_LISTA_EN_ERP["MEDIO MAYOREO"] === "MED MAYORE" &&
    ID_DE_LISTA_EN_ERP.DISTRIBUIDOR === "DISTRIBUID",
);

/* v42 · lo que faltaba de la regla del NT (spu_ListaPrecio_Lkp.sql:6-13 y
 * spu_Pedidos_Ins_Upd.sql:184-191). */
comprobar(
  "OUTLET: solo APROMOCION y MENUDEO aunque sea distribuidor (ListaPrecio_Lkp:6-7)",
  listasHabilitadas({ prioridad: 20, sucursal: "OUTLET" }).join() === "MENUDEO,APROMOCION",
  listasHabilitadas({ prioridad: 20, sucursal: "OUTLET" }).join(),
);
comprobar(
  "CATALOGO: todo cliente es 20 (Ins_Upd:190-191)",
  listasHabilitadas({ prioridad: 0, sucursal: "CATALOGO" }).includes("DISTRIBUIDOR"),
);
const torreonSin = listasHabilitadas({ prioridad: 20, sucursal: "TORREON" });
comprobar(
  "TORREON: un 20 sin RFC autorizado baja a 19 (Ins_Upd:184-188)",
  torreonSin.includes("MAYOREO") && !torreonSin.includes("DISTRIBUIDOR"),
  torreonSin.join(),
);
comprobar(
  "CTORREON2: un 20 con RFC autorizado conserva DISTRIBUIDOR",
  listasHabilitadas({
    prioridad: 20,
    sucursal: "CTORREON2",
    distribuidorAutorizado: true,
  }).includes("DISTRIBUIDOR"),
);
comprobar(
  "NORTE: PLATINO y FL DISTRIBUIDOR no se ofrecen (pvListaPrecioPla sin leer)",
  !listasHabilitadas({ prioridad: 20, sucursal: "NORTE" }).some(
    (l) => l === "PLATINO" || l === "FL DISTRIBUIDOR",
  ),
);
comprobar(
  "la preferida DISTRIBUID de un menudeo cae a MENUDEO",
  listaInicialDelCliente(
    "DISTRIBUID",
    listasHabilitadas({ prioridad: null, sucursal: "NORTE" }),
  ) === "MENUDEO",
);

/* La ficha del ERP prellena el encabezado (datos inventados). */
const base = {
  clave: "PRUEBA0009",
  nombre: "CLIENTE INVENTADO",
  rfc: "XAXX010101000",
  listaPreferida: "MAYOREO" as const,
  tipo: "Mayoreo",
  distribuidor: false,
  mayoreo: true,
  prioridad: 19,
  distribuidorED: false,
  regimen: "616",
  usoCfdi: "S01",
  contacto: null,
  plazo: "CONTADO",
  agente: "AG01",
  hold: false,
  sucursal: null,
  correo: "ejemplo@ejemplo.test",
  telefono: "8330000000",
  direccion: null,
};
const parche = encabezadoDesdeFicha(base, "NORTE");
comprobar(
  "ficha: régimen y CFDI con etiqueta del catálogo SAT",
  parche.regimenFiscal === "616 · Sin obligaciones fiscales" &&
    parche.usoCfdi === "S01 · Sin efectos fiscales",
  `${parche.regimenFiscal} / ${parche.usoCfdi}`,
);
comprobar(
  "ficha: mayoreo exacto del _Sel → MAYOREO habilitada y preseleccionada",
  parche.lista === "MAYOREO" && !parche.listasHabilitadas.includes("DISTRIBUIDOR"),
);
const raro = encabezadoDesdeFicha({ ...base, regimen: "999", usoCfdi: null }, "NORTE");
comprobar(
  "ficha: clave SAT desconocida no se inventa (queda sin llenar)",
  raro.regimenFiscal === undefined && raro.usoCfdi === undefined,
);
comprobar("ficha: el agente del cliente NO pisa a quien atiende", !("agente" in parche));

/* 2026-10-14 · El servidor frena la lista que el cliente no tiene (Diego:
 * «no todos los clientes tienen permiso para usar DISTRIBUIDOR»). */
const fueraMenudeo = listasFueraDelCliente(["MENUDEO", "DISTRIBUIDOR", "MAYOREO"], {
  prioridad: 0,
  sucursal: "PRUEBAS",
});
comprobar(
  "prioridad 0: DISTRIBUIDOR y MAYOREO quedan fuera, con motivo",
  fueraMenudeo.map((f) => f.lista).join() === "DISTRIBUIDOR,MAYOREO" &&
    fueraMenudeo.every((f) => f.motivo.length > 0),
  JSON.stringify(fueraMenudeo),
);
comprobar(
  "prioridad 20: DISTRIBUIDOR sí entra",
  listasFueraDelCliente(["DISTRIBUIDOR", "MAYOREO"], { prioridad: 20, sucursal: "PRUEBAS" })
    .length === 0,
);
comprobar(
  "cliente desconocido (null) se juzga como 0",
  listasFueraDelCliente(["DISTRIBUIDOR"], { prioridad: null, sucursal: "PRUEBAS" }).length === 1,
);
/* 2026-10-31 · La copia guarda huellas, no claves: muchas claves del ERP son el
 * RFC del cliente. Las dos claves de abajo son reales y no tienen forma de RFC
 * (prioridad 20 y 0 en la lectura del 2026-10-27). */
const huellas = [...CLAVES_EN_EL_ERP, ...Object.keys(PRIORIDAD), ...RFC_AUTORIZADO];
comprobar(
  "la copia del ERP sólo trae huellas (16 hex), ninguna clave en claro",
  huellas.length > 0 && huellas.every((h) => /^[0-9a-f]{16}$/.test(h)),
);
comprobar(
  "huellaDeClave: la clave exacta, distinta por mayúsculas",
  huellaDeClave("EDUARDO-L") in PRIORIDAD &&
    huellaDeClave("eduardo-l") !== huellaDeClave("EDUARDO-L"),
);
const p20 = await prioridadDelCliente("EDUARDO-L");
const p20conEspacios = await prioridadDelCliente("  EDUARDO-L ");
const p0 = await prioridadDelCliente("AARONCARDIEL");
const pNada = await prioridadDelCliente("");
const pAjena = await prioridadDelCliente("NO-EXISTE-EN-EL-ERP");
comprobar(
  "prioridadDelCliente: 20, 0 y desconocido (null) desde la copia",
  p20.prioridad === 20 &&
    p20conEspacios.prioridad === 20 &&
    p0.prioridad === 0 &&
    pNada.prioridad === null &&
    pAjena.prioridad === null,
);

/* 2026-10-14 · Sin PLATINO ni FL DISTRIBUIDOR para todos (sucursal de listas
 * NORTE) y listas por elemento: el bordado sólo donde tiene precio. */
for (const p of [0, 19, 20] as const) {
  const l = listasDelCliente(p);
  comprobar(
    `prioridad ${p}: sin PLATINO ni FL DISTRIBUIDOR`,
    !l.includes("PLATINO") && !l.includes("FL DISTRIBUIDOR"),
    l.join(),
  );
}
comprobar(
  "encabezado con listas del ERP de PRUEBAS: PLATINO y FL se quitan",
  !listasDelEncabezado({ listasHabilitadas: ["MENUDEO", "PLATINO", "FL DISTRIBUIDOR"] }).some(
    (l) => l === "PLATINO" || l === "FL DISTRIBUIDOR",
  ),
);
comprobar(
  "el bordado no se cobra en APROMOCION ni PLATINO (cobertura de IV00108)",
  !LISTAS_CON_PRECIO_DE_BORDADO.includes("APROMOCION") &&
    !LISTAS_CON_PRECIO_DE_BORDADO.includes("PLATINO") &&
    LISTAS_CON_PRECIO_DE_BORDADO.includes("MENUDEO") &&
    LISTAS_CON_PRECIO_DE_BORDADO.includes("DISTRIBUIDOR"),
  JSON.stringify(COBERTURA_DE_BORDADO),
);
const bordado0 = listasDeBordadoDelEncabezado({ prioridad: 0 });
comprobar(
  "prioridad 0: prendas con APROMOCION, bordados sin ella",
  listasDelEncabezado({ prioridad: 0 }).includes("APROMOCION") && !bordado0.includes("APROMOCION"),
  bordado0.join(),
);
const fueraP = listasFueraDelPedido({ prenda: ["APROMOCION"], bordado: ["APROMOCION"] }, 0);
comprobar(
  "pedido: APROMOCION vale en la prenda y se rechaza en el bordado",
  fueraP.length === 1 && fueraP[0]!.elemento === "bordado" && fueraP[0]!.lista === "APROMOCION",
  JSON.stringify(fueraP),
);
comprobar(
  "pedido: PLATINO se rechaza aunque la sucursal del envío sea PRUEBAS",
  listasFueraDelPedido({ prenda: ["PLATINO"], bordado: [] }, 20).length === 1,
);

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nListas por cliente: todas pasan.");
process.exit(fallas ? 1 : 0);
