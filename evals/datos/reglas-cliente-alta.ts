import { CLIENTES } from "@/server/clientes/indice.server";
import { SUCURSALES } from "@/lib/datos-reales";
import {
  botonesConstancia,
  CAMPOS_DESTINO,
  CAMPOS_OBLIGATORIOS,
  cpPierdeCerosAlGuardar,
  destinoGuardado,
  duplicarACliente,
  excedeLargo,
  faltaParaAlta,
  faxValido,
  ID_DIRECCION_PRINCIPAL,
  LARGOS,
  MAX_CONSTANCIA_BYTES,
  motivoAlta,
  motivoDestinoBloqueado,
  nombreTipoCliente,
  permisoDeEdicion,
  puedeAgregarDestino,
  puedeEditarDestino,
  recortar,
  revisarConstancia,
  tipoPorRfc,
  claveValida,
  type BorradorCliente,
  type DestinoEnvio,
} from "@/lib/cliente-alta";

/* El alta del cliente, contra el modulo Clientes del ERP y los 4 329 clientes
 * REALES del indice. Reglas leidas el 2026-09-11 de UscClientesEdit.cs,
 * EditorClientes.cs, ClientesDestinosEnvioCRUDRepository.cs y ClienteDestino.cs. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const CLAVES = CLIENTES.map((c) => c[1]).filter(Boolean);
console.log(`\nIndice real: ${CLIENTES.length} clientes, ${CLAVES.length} con clave`);

/* Un cliente real del indice: ABASTECEDORA DE ACEROS DE TAMPICO, RFC de 12
 * (persona moral). La clave es inventada a proposito para no chocar. */
const COMPLETO: BorradorCliente = {
  clave: "ABASTACEROS-9",
  nombre: "ABASTECEDORA DE ACEROS DE TAMPICO",
  nombreCorto: "ABAST ACEROS",
  rfc: "DEM010101AB2",
  telefono1: "8332131845",
  telefono2: "",
  fax: "",
  correo1: "compras@abastaceros.com",
  correo2: "",
  vendedor: "PMARTINEZ",
  regimenFiscal: "601 · General de Ley Personas Morales",
  usoCfdi: "G01 · Adquisición de mercancías",
  calle: "Emilio Carranza",
  colonia: "Centro",
  ciudad: "Tampico",
  municipio: "Tampico",
  estado: "TAMAULIPAS",
  pais: "MEXICO",
  codigoPostal: "89000",
  contacto: "Ing. Marisol Cruz",
  listaPrecio: "LISTA 1",
  categoria: "8",
  observaciones: "",
  sucursal: "EJERCITO",
  idDireccion: ID_DIRECCION_PRINCIPAL,
  constancia: null,
};

/* ── 1 · Los ocho campos que el ERP exige ─────────────────────────────────── */

console.log("\nLos ocho obligatorios del ERP (UscClientesEdit.cs:412-476)");
comprobar(`son ${CAMPOS_OBLIGATORIOS.length} campos`, CAMPOS_OBLIGATORIOS.length === 8);
comprobar(
  "un cliente completo no debe nada",
  faltaParaAlta(COMPLETO).length === 0,
  JSON.stringify(faltaParaAlta(COMPLETO).map((f) => f.campo)),
);
for (const [campo] of CAMPOS_OBLIGATORIOS) {
  const roto = { ...COMPLETO, [campo]: "" } as BorradorCliente;
  comprobar(
    `sin ${campo} no guarda`,
    faltaParaAlta(roto).some((f) => f.campo === campo),
  );
}
comprobar(
  "vacio reclama los ocho de un jalon, no uno por uno",
  faltaParaAlta({
    ...COMPLETO,
    clave: "",
    nombre: "",
    rfc: "",
    telefono1: "",
    usoCfdi: "",
    vendedor: "",
    regimenFiscal: "",
    codigoPostal: "",
  }).length === 8,
);
comprobar(
  "el espacio en blanco no cuenta como nombre",
  faltaParaAlta({ ...COMPLETO, nombre: "   " }).some((f) => f.campo === "nombre"),
);

console.log("\nCampos que el ERP NO exige: no deben estorbar");
for (const campo of [
  "telefono2",
  "fax",
  "correo1",
  "correo2",
  "contacto",
  "observaciones",
] as const) {
  comprobar(
    `sin ${campo} sigue pudiendo guardar`,
    faltaParaAlta({ ...COMPLETO, [campo]: "" }).length === 0,
  );
}

/* ── 2 · La clave: formato y duplicados (viven en clave-cliente.ts) ───────── */

console.log("\nLa clave entra al mismo mensaje que lo demas");
const claveReal = CLAVES.find((c) => claveValida(c))!;
comprobar(
  `la clave real ${claveReal} se reclama como repetida`,
  faltaParaAlta({ ...COMPLETO, clave: claveReal }, CLAVES).some((f) => f.campo === "clave"),
);
comprobar(
  "y la inventada pasa contra el mismo indice",
  faltaParaAlta(COMPLETO, CLAVES).length === 0,
);
comprobar(
  "una clave con espacio se reclama por formato",
  faltaParaAlta({ ...COMPLETO, clave: "ABAST ACEROS" }, CLAVES).some((f) => f.campo === "clave"),
);
comprobar(
  "el motivo del duplicado nombra la clave, no dice 'campo invalido'",
  faltaParaAlta({ ...COMPLETO, clave: claveReal }, CLAVES)
    .find((f) => f.campo === "clave")!
    .que.includes(claveReal.toUpperCase()),
);

console.log("\nEl codigo postal si se revisa de forma");
comprobar("89000 pasa", faltaParaAlta({ ...COMPLETO, codigoPostal: "89000" }).length === 0);
comprobar(
  "de 4 digitos no pasa",
  faltaParaAlta({ ...COMPLETO, codigoPostal: "8900" }).some((f) => f.campo === "codigoPostal"),
);
comprobar(
  "de 6 digitos no pasa aunque el campo del ERP admita 6",
  faltaParaAlta({ ...COMPLETO, codigoPostal: "890000" }).some((f) => f.campo === "codigoPostal"),
);
comprobar(
  "con letras no pasa",
  faltaParaAlta({ ...COMPLETO, codigoPostal: "89A00" }).some((f) => f.campo === "codigoPostal"),
);

console.log("\nEl mensaje se lee, no se descifra");
const mAlta = motivoAlta(faltaParaAlta({ ...COMPLETO, vendedor: "", usoCfdi: "" }));
comprobar("nombra lo que falta", mAlta.includes("uso de CFDI") && mAlta.includes("atender"));
comprobar("y dice que se rompe", mAlta.includes("sin dónde colgarse"));
comprobar("no habla de campos ni de sistemas", !/campo requerido|inválido|null/i.test(mAlta));
comprobar("sin faltantes no dice nada", motivoAlta([]) === "");

/* ── 3 · Largos maximos ───────────────────────────────────────────────────── */

console.log("\nLo que cabe en cada campo (Designer del ERP)");
comprobar("clave 15", LARGOS.clave === 15);
comprobar("nombre 200", LARGOS.nombre === 200);
comprobar("nombre corto 15", LARGOS.nombreCorto === 15);
comprobar("rfc 13", LARGOS.rfc === 13);
comprobar("codigo postal 6", LARGOS.codigoPostal === 6);
comprobar("fax 21", LARGOS.fax === 21);

for (const campo of Object.keys(LARGOS) as (keyof typeof LARGOS)[]) {
  const tope = LARGOS[campo];
  comprobar(`${campo}: ${tope} cabe`, !excedeLargo(campo, "x".repeat(tope)));
  comprobar(`${campo}: ${tope + 1} no cabe`, excedeLargo(campo, "x".repeat(tope + 1)));
}
comprobar("recortar deja justo el tope", recortar("nombre", "x".repeat(300)).length === 200);
comprobar("recortar no toca lo que ya cabe", recortar("clave", "ABAST-9") === "ABAST-9");
const nombreReal = "ACS SERVICIOS COMUNICACIONES Y ENERGIA MEXICO SA DE CV";
comprobar(`un nombre real cabe (${nombreReal.length} de 200)`, !excedeLargo("nombre", nombreReal));

console.log("\nEl fax: mascara [A-ZÑ&], y el campo esta oculto en el ERP");
comprobar("vacio pasa", faxValido(""));
comprobar("mayusculas pasan", faxValido("ABC"));
comprobar("la Ñ pasa", faxValido("AÑB"));
comprobar("el ampersand pasa", faxValido("A&C"));
comprobar("minusculas no pasan", !faxValido("abc"));
comprobar("digitos no pasan", !faxValido("8331234567"));
comprobar("de 21 pasa", faxValido("A".repeat(21)));
comprobar("de 22 no pasa", !faxValido("A".repeat(22)));

/* ── 4 · El tipo se deduce del RFC ────────────────────────────────────────── */

console.log("\nEl tipo de cliente sale del RFC (UscClientesEdit.cs:204-215)");
comprobar("XAXX010101000 es mostrador", tipoPorRfc("XAXX010101000") === "mostrador");
comprobar(
  "y mostrador gana aunque mida 13 como una persona fisica",
  tipoPorRfc("XAXX010101000") !== "fisica",
);
comprobar("un RFC de 13 es persona fisica", tipoPorRfc("DEMO010101AB1") === "fisica");
comprobar("un RFC de 12 es persona moral", tipoPorRfc("DEM010101AB2") === "moral");
comprobar("un RFC de 11 no es nada", tipoPorRfc("ZZZ010101ZZ") === null);
comprobar("vacio no es nada", tipoPorRfc("") === null);
comprobar("en minusculas sigue siendo mostrador", tipoPorRfc("xaxx010101000") === "mostrador");
comprobar("el nombre se lee", nombreTipoCliente(tipoPorRfc("DEM010101AB2")) === "Persona moral");
comprobar("sin tipo no se inventa etiqueta", nombreTipoCliente(null) === "");

/* ── 5 · Un cliente es de una sucursal ────────────────────────────────────── */

const EJERCITO = SUCURSALES[0]!.clave;
const OTRA = SUCURSALES.find((s) => s.clave !== EJERCITO)!.clave;

console.log(`\nSucursal del cliente (${EJERCITO} vs ${OTRA}) — UscClientesEdit.cs:191-194`);
comprobar(
  "en alta siempre se puede guardar",
  permisoDeEdicion(false, "", EJERCITO).puedeGuardar &&
    !permisoDeEdicion(false, "", EJERCITO).sucursalDesconocida,
);
comprobar(
  "editando un cliente de la misma sucursal, se guarda",
  permisoDeEdicion(true, EJERCITO, EJERCITO).puedeGuardar,
);
comprobar(
  "sin importar mayusculas",
  permisoDeEdicion(true, EJERCITO.toLowerCase(), EJERCITO).puedeGuardar,
);
comprobar(
  "editando uno de otra sucursal, NO se guarda",
  !permisoDeEdicion(true, OTRA, EJERCITO).puedeGuardar,
);
comprobar(
  "y el motivo nombra las dos tiendas",
  permisoDeEdicion(true, OTRA, EJERCITO).motivo.includes(OTRA) &&
    permisoDeEdicion(true, OTRA, EJERCITO).motivo.includes(EJERCITO),
);

console.log("\nBRECHA: no sabemos de que sucursal es cada cliente del indice");
const sinDato = permisoDeEdicion(true, "", EJERCITO);
comprobar("se declara desconocida", sinDato.sucursalDesconocida);
comprobar("no bloquea a ciegas", sinDato.puedeGuardar);
comprobar("pero lo dice en voz alta", sinDato.motivo.includes("todavía no llega del ERP"));
comprobar(
  "el indice real efectivamente no trae sucursal",
  // Desde que el RFC salio del repo, la fila es [nombre, clave] y nada mas.
  CLIENTES.every((c) => c.length === 2),
);

/* ── 6 · Destinos de envio ────────────────────────────────────────────────── */

console.log("\nDirecciones de envio: solo con el cliente ya guardado (:517-526)");
comprobar("en alta no se puede agregar", !puedeAgregarDestino(false));
comprobar("ya guardado si se puede agregar", puedeAgregarDestino(true));
comprobar("en alta no se puede editar", !puedeEditarDestino(false, "SUCURSAL2"));
comprobar("ya guardado si se puede editar otra", puedeEditarDestino(true, "SUCURSAL2"));

console.log("\nLa direccion PRINCIPAL nunca se edita desde esa pestaña (:604-618)");
comprobar("PRINCIPAL bloqueada", !puedeEditarDestino(true, ID_DIRECCION_PRINCIPAL));
comprobar("en minusculas tambien", !puedeEditarDestino(true, "principal"));
comprobar("con espacios tambien", !puedeEditarDestino(true, "  PRINCIPAL  "));
comprobar("cualquier otra se edita", puedeEditarDestino(true, "BODEGA ALTAMIRA"));
comprobar(
  "el aviso de PRINCIPAL manda a donde si se corrige",
  motivoDestinoBloqueado(true, ID_DIRECCION_PRINCIPAL).includes("datos del cliente"),
);
comprobar(
  "el aviso de alta explica por que",
  motivoDestinoBloqueado(false, "BODEGA").includes("su clave"),
);
comprobar("sin bloqueo no dice nada", motivoDestinoBloqueado(true, "BODEGA") === "");

console.log("\nLo que el ERP guarda de un destino (repositorio :17-29)");
comprobar(`son ${CAMPOS_DESTINO.length} datos`, CAMPOS_DESTINO.length === 11);
for (const c of ["alias", "celular", "telefono", "linea1", "linea2", "numExt", "numInt"] as const) {
  comprobar(`guarda ${c}`, (CAMPOS_DESTINO as readonly string[]).includes(c));
}

const DESTINO: DestinoEnvio = {
  id: 0,
  claveCliente: "",
  alias: "Bodega Altamira",
  celular: "8331234567",
  telefono: "8332131845",
  linea1: "Carretera Tampico-Mante km 12",
  linea2: "Parque Industrial",
  numExt: "1200",
  numInt: "",
  colonia: "Ciudad Industrial",
  ciudad: "Altamira",
  estado: "TAMAULIPAS",
  codigoPostal: "89603",
};
comprobar("un destino recien capturado no esta guardado", !destinoGuardado(DESTINO));
comprobar(
  "con folio pero sin cliente, tampoco",
  !destinoGuardado({ ...DESTINO, id: 44, claveCliente: "  " }),
);
comprobar(
  "con folio y cliente, si",
  destinoGuardado({ ...DESTINO, id: 44, claveCliente: "ABASTACEROS-9" }),
);

console.log("\nDefecto del ERP: el CP del destino viaja como entero");
comprobar("89603 no pierde nada", !cpPierdeCerosAlGuardar("89603"));
comprobar("01000 (CDMX) si pierde el cero", cpPierdeCerosAlGuardar("01000"));
comprobar("06700 (Roma Norte) si", cpPierdeCerosAlGuardar("06700"));
comprobar("con espacios se detecta igual", cpPierdeCerosAlGuardar(" 09000 "));

/* ── 7 · La constancia de situacion fiscal ────────────────────────────────── */

console.log("\nConstancia: solo PDF y maximo 800 000 bytes (:656-686)");
comprobar("el tope es 800 000", MAX_CONSTANCIA_BYTES === 800000);
comprobar(
  "un PDF de 800 000 bytes exactos entra",
  revisarConstancia({ nombre: "csf.pdf", bytes: 800000 }) === null,
);
comprobar("uno de 800 001 ya no", revisarConstancia({ nombre: "csf.pdf", bytes: 800001 }) !== null);
comprobar(
  "un PDF normal del SAT entra",
  revisarConstancia({ nombre: "Constancia_DEM010101AB2.pdf", bytes: 138_402 }) === null,
);
comprobar(
  "un PDF vacio entra (el ERP no lo frena)",
  revisarConstancia({ nombre: "a.pdf", bytes: 0 }) === null,
);
comprobar(
  "la foto del celular no entra: no es PDF",
  revisarConstancia({ nombre: "IMG_4821.JPG", bytes: 120_000 }) !== null,
);
comprobar(
  "y el aviso dice que hacer con la foto",
  revisarConstancia({ nombre: "IMG_4821.JPG", bytes: 120_000 })!.motivo.includes(
    "portal del SAT",
  ) || revisarConstancia({ nombre: "IMG_4821.JPG", bytes: 120_000 })!.motivo.includes("del SAT"),
);
comprobar(
  "el .pdf en mayusculas tambien entra",
  revisarConstancia({ nombre: "CSF.PDF", bytes: 10_000 }) === null,
);
comprobar(
  "un escaneo pesado se rechaza con el peso a la vista",
  revisarConstancia({ nombre: "escaneo.pdf", bytes: 3_400_000 })!.motivo.includes("3400 KB"),
);

console.log("\nCargada una vez, el boton se apaga (:681-682) salvo F7 (:713-719)");
comprobar("sin constancia: se carga, no se ve", botonesConstancia(false).puedeCargar);
comprobar("sin constancia no hay nada que ver", !botonesConstancia(false).puedeVer);
comprobar("con constancia: ya no se carga", !botonesConstancia(true).puedeCargar);
comprobar("con constancia si se ve", botonesConstancia(true).puedeVer);
comprobar("con F7 se vuelve a poder cargar", botonesConstancia(true, true).puedeCargar);
comprobar("y se sigue pudiendo ver", botonesConstancia(true, true).puedeVer);

/* ── 8 · Duplicar a otra sucursal ─────────────────────────────────────────── */

console.log(`\nDuplicar ${EJERCITO} → ${OTRA} (EditorClientes.cs:319-345)`);
const copia = duplicarACliente(COMPLETO, OTRA);

for (const campo of [
  "nombre",
  "nombreCorto",
  "rfc",
  "regimenFiscal",
  "usoCfdi",
  "listaPrecio",
  "categoria",
  "ciudad",
  "municipio",
  "estado",
  "pais",
] as const) {
  comprobar(`conserva ${campo}`, copia[campo] === COMPLETO[campo]);
}
for (const campo of [
  "clave",
  "correo1",
  "correo2",
  "calle",
  "colonia",
  "contacto",
  "telefono1",
  "telefono2",
  "fax",
  "codigoPostal",
  "observaciones",
] as const) {
  comprobar(`limpia ${campo}`, copia[campo] === "");
}
comprobar("se muda a la sucursal destino", copia.sucursal === OTRA);
comprobar("la direccion vuelve a ser PRINCIPAL", copia.idDireccion === ID_DIRECCION_PRINCIPAL);
comprobar("la constancia ya cargada viaja", copia.constancia === COMPLETO.constancia);
comprobar(
  "y una constancia real viaja igual",
  duplicarACliente({ ...COMPLETO, constancia: { nombre: "csf.pdf", bytes: 138_402 } }, OTRA)
    .constancia!.nombre === "csf.pdf",
);
comprobar(
  "no toca al original",
  COMPLETO.clave === "ABASTACEROS-9" && COMPLETO.sucursal === EJERCITO,
);

console.log("\nLa copia no se puede guardar tal cual: le falta lo de esta tienda");
const faltanEnCopia = faltaParaAlta(copia, CLAVES);
comprobar(
  "reclama clave, telefono y codigo postal",
  ["clave", "telefono1", "codigoPostal"].every((c) => faltanEnCopia.some((f) => f.campo === c)),
  JSON.stringify(faltanEnCopia.map((f) => f.campo)),
);
comprobar(
  "pero ya no reclama RFC ni regimen ni uso de CFDI",
  !faltanEnCopia.some((f) => ["rfc", "regimenFiscal", "usoCfdi"].includes(f.campo)),
);
comprobar(
  "con clave nueva, telefono y CP, la copia entra",
  faltaParaAlta(
    { ...copia, clave: "ABASTACEROS-N", telefono1: "8681234567", codigoPostal: "88500" },
    CLAVES,
  ).length === 0,
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
