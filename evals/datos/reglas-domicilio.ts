import { faltaDomicilio, motivoDomicilio, CAMPOS_DOMICILIO } from "@/lib/domicilio";
import type { Entrega } from "@/lib/calculo";

/* Domicilio completo si no es entrega local · EntregaPedidos del ERP. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const TIENDA: Entrega = {
  tipo: "TIENDA",
  calle: "",
  numExt: "",
  numInt: "",
  colonia: "",
  codigoPostal: "",
  municipio: "",
  estado: "",
  atencionA: "",
  telefono: "",
  paqueteria: "TIENDA",
  fechaEntrega: "",
  fechaAceptada: false,
};
const COMPLETO: Entrega = {
  ...TIENDA,
  tipo: "DOMICILIO",
  paqueteria: "DHL",
  calle: "Hidalgo",
  numExt: "1200",
  colonia: "Centro",
  codigoPostal: "89000",
  municipio: "Tampico",
  estado: "TAMAULIPAS",
  atencionA: "Marisol",
  telefono: "8331234567",
};

console.log("\nEn tienda no se pide domicilio: el cliente pasa por el");
comprobar("nada que llenar", faltaDomicilio(TIENDA).length === 0);
comprobar("aunque este todo vacio", faltaDomicilio({ ...TIENDA, calle: "" }).length === 0);

console.log("\nA domicilio: los ocho campos del ERP");
comprobar(`son ${CAMPOS_DOMICILIO.length} campos`, CAMPOS_DOMICILIO.length === 8);
comprobar(
  "completo no falta nada",
  faltaDomicilio(COMPLETO).length === 0,
  JSON.stringify(faltaDomicilio(COMPLETO).map((f) => f.campo)),
);
comprobar(
  "vacio falta todo",
  faltaDomicilio({
    ...COMPLETO,
    calle: "",
    numExt: "",
    colonia: "",
    codigoPostal: "",
    municipio: "",
    estado: "",
    atencionA: "",
    telefono: "",
  }).length === 8,
);

for (const campo of CAMPOS_DOMICILIO.map((c) => c[0])) {
  const roto = { ...COMPLETO, [campo]: "" } as Entrega;
  comprobar(
    `sin ${campo} se bloquea`,
    faltaDomicilio(roto).some((f) => f.campo === campo),
  );
}

console.log("\nEl numero interior NO es obligatorio: hay domicilios sin el");
comprobar("sin numInt pasa", faltaDomicilio({ ...COMPLETO, numInt: "" }).length === 0);

console.log("\nEl CP tiene que ser un CP");
comprobar(
  "de 3 digitos no pasa",
  faltaDomicilio({ ...COMPLETO, codigoPostal: "890" }).some((f) => f.campo === "codigoPostal"),
);
comprobar(
  "con letras no pasa",
  faltaDomicilio({ ...COMPLETO, codigoPostal: "89AB0" }).some((f) => f.campo === "codigoPostal"),
);

console.log("\nEl motivo se lee, no se descifra");
const m = motivoDomicilio(faltaDomicilio({ ...COMPLETO, colonia: "", telefono: "" }));
comprobar("nombra lo que falta", m.includes("la colonia") && m.includes("teléfono"));
comprobar("y dice por que importa", m.includes("se va y regresa"));
comprobar("sin faltantes no dice nada", motivoDomicilio([]) === "");

console.log(fallas === 0 ? "\nDomicilio: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
