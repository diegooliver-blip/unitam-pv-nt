import {
  PADRON_DE_AGENTES,
  HAY_PADRON_DE_AGENTES,
  agentesDeSucursal,
  avisoDePadronDeAgentes,
  CLAVE_DE_AGENTE_LA_ASIGNA_EL_SERVIDOR,
  LARGO_PREFIJO_AGENTE,
  prefijoDeAgente,
  mismaFamiliaDeAgentes,
  LARGOS_AGENTE,
  CAMPOS_AGENTE,
  faltaParaAgente,
  normalizarAgente,
  motivoAgente,
  CLAVE_DE_SUCURSAL_ES_INMUTABLE,
  sucursalConocida,
  serieDeSucursal,
  faltaParaCambiarSucursal,
  motivoSucursal,
  GRUPOS_CONFIGURABLES,
  grupoConfigurable,
  duenoDeSucursal,
  asignarSucursal,
  quitarSucursal,
  sucursalesDeUsuario,
  LARGOS_CLASIFICACION,
  MINIMO_CLASIFICACION,
  CAMPOS_CLASIFICACION,
  CONTADORES_CLASIFICACION,
  normalizarClasificacion,
  faltaParaClasificacion,
  requiereConfirmacionDeArticulos,
  motivoClasificacion,
  BRECHAS_DECLARADAS,
  type Agente,
  type BorradorAgente,
  type AsignacionSucursal,
  type ReglaClasificacion,
} from "@/lib/agente-sucursal";

/* Agentes, sucursales y clasificacion de pedidos · modulos CatAgentes,
 * Sucursales y CatClasificacionPedidos del ERP. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* ── El agente ───────────────────────────────────────────────────────────── */

const AGENTE_COMPLETO: BorradorAgente = {
  nombre: "MARISOL RAMIREZ",
  nomina: "104582",
  correo: "mramirez@unitam.com",
  puesto: "01",
  celular: "8331234567",
  meta: 180000,
};

console.log("\nEl agente: los cuatro obligatorios del ERP");
comprobar(`son ${CAMPOS_AGENTE.length} campos`, CAMPOS_AGENTE.length === 4);
comprobar(
  "el orden es el del ERP: nombre, nomina, correo, puesto",
  CAMPOS_AGENTE.map((c) => c[0]).join(",") === "nombre,nomina,correo,puesto",
);
comprobar(
  "completo no falta nada",
  faltaParaAgente(AGENTE_COMPLETO).length === 0,
  JSON.stringify(faltaParaAgente(AGENTE_COMPLETO).map((f) => f.campo)),
);
for (const campo of CAMPOS_AGENTE.map((c) => c[0])) {
  const roto = { ...AGENTE_COMPLETO, [campo]: "" } as BorradorAgente;
  comprobar(
    `sin ${campo} se bloquea`,
    faltaParaAgente(roto).some((f) => f.campo === campo),
  );
}
comprobar(
  "vacio falta los cuatro, no solo el primero",
  faltaParaAgente({ nombre: "", nomina: "", correo: "", puesto: "", celular: "", meta: 0 })
    .length === 4,
);

console.log("\nLos topes reales de la pantalla del ERP");
comprobar("nomina son 6", LARGOS_AGENTE.nomina === 6);
comprobar("nombre son 80", LARGOS_AGENTE.nombre === 80);
comprobar("correo son 80", LARGOS_AGENTE.correo === 80);
comprobar("celular son 10", LARGOS_AGENTE.celular === 10);
comprobar(
  "nomina de 7 no pasa",
  faltaParaAgente({ ...AGENTE_COMPLETO, nomina: "1045821" }).some((f) => f.campo === "nomina"),
);
comprobar(
  "nomina de 6 pasa",
  faltaParaAgente({ ...AGENTE_COMPLETO, nomina: "104582" }).length === 0,
);
comprobar(
  "nombre de 81 no pasa",
  faltaParaAgente({ ...AGENTE_COMPLETO, nombre: "A".repeat(81) }).some((f) => f.campo === "nombre"),
);

console.log("\nEl correo del agente SI se valida como correo (el ERP no lo hace)");
comprobar(
  "sin arroba no pasa",
  faltaParaAgente({ ...AGENTE_COMPLETO, correo: "mramirez" }).some((f) => f.campo === "correo"),
);
comprobar(
  "sin dominio no pasa",
  faltaParaAgente({ ...AGENTE_COMPLETO, correo: "mramirez@unitam" }).some(
    (f) => f.campo === "correo",
  ),
);
comprobar(
  "un correo de UNITAM SI pasa: el agente es de la casa",
  faltaParaAgente({ ...AGENTE_COMPLETO, correo: "mramirez@unitam.com" }).length === 0,
);

console.log("\nEl celular: opcional, pero diez digitos exactos");
comprobar("sin celular pasa", faltaParaAgente({ ...AGENTE_COMPLETO, celular: "" }).length === 0);
comprobar(
  "de nueve no pasa",
  faltaParaAgente({ ...AGENTE_COMPLETO, celular: "833123456" }).some((f) => f.campo === "celular"),
);
comprobar(
  "con letras no pasa",
  faltaParaAgente({ ...AGENTE_COMPLETO, celular: "83312345AB" }).some((f) => f.campo === "celular"),
);

console.log("\nComo lo guarda el ERP: nombre en mayusculas, correo en minusculas");
const normal = normalizarAgente({
  nombre: "  marisol ramirez  ",
  nomina: "  1045829999 ",
  correo: "  MRamirez@Unitam.COM ",
  puesto: " 01 ",
  celular: "(833) 123-4567",
  meta: 180000,
});
comprobar("nombre en mayusculas y sin espacios", normal.nombre === "MARISOL RAMIREZ");
comprobar("correo en minusculas", normal.correo === "mramirez@unitam.com");
comprobar("nomina recortada a 6", normal.nomina === "104582" && normal.nomina.length === 6);
comprobar("celular solo digitos", normal.celular === "8331234567");
comprobar("lo normalizado ya no falta nada", faltaParaAgente(normal).length === 0);
comprobar(
  "meta no numerica se vuelve cero",
  normalizarAgente({ ...AGENTE_COMPLETO, meta: NaN }).meta === 0,
);

console.log("\nLa clave del agente no se captura: la asigna el servidor");
comprobar("la constante lo dice", CLAVE_DE_AGENTE_LA_ASIGNA_EL_SERVIDOR === true);
comprobar("no es un campo del borrador", !("clave" in AGENTE_COMPLETO));

console.log("\nLos cuatro primeros caracteres de la clave son el grupo");
comprobar("el prefijo son 4", LARGO_PREFIJO_AGENTE === 4);
comprobar("se toma en mayusculas", prefijoDeAgente("ejem1234") === "EJEM");
comprobar("mismo grupo", mismaFamiliaDeAgentes("EJEM1234", "EJEM9999"));
comprobar("distinto grupo", !mismaFamiliaDeAgentes("EJEM1234", "NORT9999"));
comprobar("una clave corta no hace grupo", !mismaFamiliaDeAgentes("EJE", "EJE"));

console.log("\nEl padron de agentes: BRECHA DECLARADA, no se inventa");
comprobar("el padron esta vacio", PADRON_DE_AGENTES.length === 0);
comprobar("y se dice en voz alta", HAY_PADRON_DE_AGENTES === false);
comprobar("no hay agentes en ninguna sucursal", agentesDeSucursal("EJERCITO").length === 0);
comprobar("el aviso nombra la sucursal", avisoDePadronDeAgentes("EJERCITO").includes("EJERCITO"));
comprobar("y dice por que importa", avisoDePadronDeAgentes("EJERCITO").includes("necesita agente"));

console.log("\nEl padron se lista por sucursal y nada mas por sucursal");
const PADRON_DE_PRUEBA: readonly Agente[] = [
  {
    clave: "EJEM0001",
    nombre: "MARISOL RAMIREZ",
    nomina: "104582",
    correo: "mramirez@unitam.com",
    puesto: "01",
    celular: "8331234567",
    sucursal: "EJERCITO",
  },
  {
    clave: "NORT0001",
    nombre: "LAURA SOTO",
    nomina: "104583",
    correo: "lsoto@unitam.com",
    puesto: "02",
    celular: "8331234568",
    sucursal: "NORTE",
  },
];
comprobar(
  "una sucursal trae los suyos",
  agentesDeSucursal("EJERCITO", PADRON_DE_PRUEBA).length === 1,
);
comprobar(
  "y no los de la otra",
  agentesDeSucursal("EJERCITO", PADRON_DE_PRUEBA)[0]?.clave === "EJEM0001",
);
comprobar("sin sucursal no hay lista", agentesDeSucursal("", PADRON_DE_PRUEBA).length === 0);
comprobar(
  "la sucursal no distingue mayusculas",
  agentesDeSucursal(" norte ", PADRON_DE_PRUEBA).length === 1,
);

console.log("\nEl motivo se lee, no se descifra");
const mAgente = motivoAgente(faltaParaAgente({ ...AGENTE_COMPLETO, correo: "", puesto: "" }));
comprobar("nombra lo que falta", mAgente.includes("correo") && mAgente.includes("puesto"));
comprobar("y dice que se rompe", mAgente.includes("no guarda al cliente"));
comprobar("sin faltantes no dice nada", motivoAgente([]) === "");

/* ── La sucursal ─────────────────────────────────────────────────────────── */

console.log("\nLa clave de sucursal es intocable");
comprobar("la constante lo dice", CLAVE_DE_SUCURSAL_ES_INMUTABLE === true);
comprobar("EJERCITO existe", sucursalConocida("EJERCITO"));
comprobar("y no distingue mayusculas", sucursalConocida(" ejercito "));
comprobar("INVENTADA no existe", !sucursalConocida("INVENTADA"));
comprobar("EJERCITO usa la serie A-", serieDeSucursal("EJERCITO") === "A-");
comprobar("una sucursal que no existe no tiene serie", serieDeSucursal("INVENTADA") === null);

console.log("\nCambiar una sucursal es cambiarle el nombre, nada mas");
comprobar(
  "solo el nombre pasa",
  faltaParaCambiarSucursal("EJERCITO", "EJERCITO", "Ejercito Nacional").length === 0,
);
comprobar(
  "cambiar la clave se bloquea",
  faltaParaCambiarSucursal("EJERCITO", "EJERCITO2", "Ejercito").some((f) => f.campo === "clave"),
);
comprobar(
  "el nombre vacio se bloquea (el ERP lo deja pasar)",
  faltaParaCambiarSucursal("EJERCITO", "EJERCITO", "   ").some((f) => f.campo === "nombre"),
);
comprobar(
  "una sucursal que no existe se bloquea",
  faltaParaCambiarSucursal("INVENTADA", "INVENTADA", "Lo que sea").some((f) => f.campo === "clave"),
);
const mSuc = motivoSucursal(faltaParaCambiarSucursal("EJERCITO", "EJERCITO", ""));
comprobar("el motivo nombra el nombre", mSuc.includes("el nombre"));
comprobar("sin faltantes no dice nada", motivoSucursal([]) === "");

/* ── Quien trabaja en que sucursal ───────────────────────────────────────── */

console.log("\nSolo tres grupos se configuran por sucursal: 5, 27 y 9");
comprobar("son tres", GRUPOS_CONFIGURABLES.length === 3);
comprobar(
  "y son el 5, el 27 y el 9",
  grupoConfigurable(5) && grupoConfigurable(27) && grupoConfigurable(9),
);
comprobar("cualquier otro no", !grupoConfigurable(1) && !grupoConfigurable(33));

console.log("\nDentro de un grupo, una sucursal tiene UN SOLO dueno");
let asignaciones: AsignacionSucursal[] = [];
const r1 = asignarSucursal(asignaciones, { grupo: 5, usuario: "MRAMIREZ", sucursal: "EJERCITO" });
comprobar("la primera asignacion pasa", r1.ok, r1.motivo);
asignaciones = r1.asignaciones;
comprobar("y queda con dueno", duenoDeSucursal(asignaciones, 5, "EJERCITO") === "MRAMIREZ");

const r2 = asignarSucursal(asignaciones, { grupo: 5, usuario: "LSOTO", sucursal: "EJERCITO" });
comprobar("la segunda persona del mismo grupo no puede", !r2.ok);
comprobar("y se le dice de quien es", r2.motivo.includes("MRAMIREZ"));
comprobar("sin cambiar nada", r2.asignaciones.length === asignaciones.length);

const r3 = asignarSucursal(asignaciones, { grupo: 5, usuario: "MRAMIREZ", sucursal: "EJERCITO" });
comprobar("reasignarsela al mismo dueno no duplica", r3.ok && r3.asignaciones.length === 1);

const r4 = asignarSucursal(asignaciones, { grupo: 27, usuario: "LSOTO", sucursal: "EJERCITO" });
comprobar("en OTRO grupo si puede tener otro dueno", r4.ok, r4.motivo);
asignaciones = r4.asignaciones;
comprobar("el grupo 5 no se movio", duenoDeSucursal(asignaciones, 5, "EJERCITO") === "MRAMIREZ");
comprobar("y el 27 tiene el suyo", duenoDeSucursal(asignaciones, 27, "EJERCITO") === "LSOTO");

console.log("\nLo que no se asigna");
comprobar(
  "un grupo que no se configura",
  !asignarSucursal(asignaciones, { grupo: 1, usuario: "MRAMIREZ", sucursal: "NORTE" }).ok,
);
comprobar(
  "una sucursal que no existe",
  !asignarSucursal(asignaciones, { grupo: 5, usuario: "MRAMIREZ", sucursal: "INVENTADA" }).ok,
);
comprobar(
  "sin usuario",
  !asignarSucursal(asignaciones, { grupo: 5, usuario: "  ", sucursal: "NORTE" }).ok,
);

console.log("\nSolo por clave: el ERP compara tambien por nombre y se equivoca de sucursal");
comprobar(
  "el nombre no sirve para asignar",
  !asignarSucursal(asignaciones, { grupo: 5, usuario: "MRAMIREZ", sucursal: "Ejercito Nacional" })
    .ok,
);

console.log("\nQuitarla la devuelve al pool");
const conNorte = asignarSucursal(asignaciones, {
  grupo: 5,
  usuario: "MRAMIREZ",
  sucursal: "NORTE",
}).asignaciones;
comprobar(
  "MRAMIREZ tiene dos en el grupo 5",
  sucursalesDeUsuario(conNorte, 5, "MRAMIREZ").length === 2,
);
comprobar("ordenadas", sucursalesDeUsuario(conNorte, 5, "MRAMIREZ").join(",") === "EJERCITO,NORTE");
const sinNorte = quitarSucursal(conNorte, { grupo: 5, usuario: "MRAMIREZ", sucursal: "NORTE" });
comprobar("queda una", sucursalesDeUsuario(sinNorte, 5, "MRAMIREZ").length === 1);
comprobar("y NORTE quedo libre", duenoDeSucursal(sinNorte, 5, "NORTE") === null);
comprobar(
  "y se la puede quedar otra persona",
  asignarSucursal(sinNorte, { grupo: 5, usuario: "LSOTO", sucursal: "NORTE" }).ok,
);
comprobar("quitar no toca el otro grupo", duenoDeSucursal(sinNorte, 27, "EJERCITO") === "LSOTO");

/* ── La clasificacion de pedidos ─────────────────────────────────────────── */

const REGLA_COMPLETA: ReglaClasificacion = {
  familia: "PLAYERA",
  nivelSemana: 2,
  puntadas: 8000,
  cantColores: 4,
  tipoAguja: "DB",
  tipoLogotipo: "BORDADO",
  cantPiezasMax: 50,
  cantTallasMax: 6,
  cantModelosMax: 3,
  posicion: "PI",
  artContiene: "",
};

console.log("\nLa clasificacion: diez obligatorios, uno opcional");
comprobar(`son ${CAMPOS_CLASIFICACION.length} campos`, CAMPOS_CLASIFICACION.length === 10);
comprobar(
  "artContiene NO esta entre los obligatorios",
  !CAMPOS_CLASIFICACION.some((c) => c[0] === "artContiene"),
);
comprobar(
  "completa no falta nada",
  faltaParaClasificacion(REGLA_COMPLETA).length === 0,
  JSON.stringify(faltaParaClasificacion(REGLA_COMPLETA).map((f) => f.campo)),
);
comprobar(
  "sin artContiene sigue pasando",
  faltaParaClasificacion({ ...REGLA_COMPLETA, artContiene: "" }).length === 0,
);

console.log("\nSe acumulan todos los faltantes (el ERP corta en el primero)");
const vacia: ReglaClasificacion = {
  familia: "",
  nivelSemana: 0,
  puntadas: 0,
  cantColores: 0,
  tipoAguja: "",
  tipoLogotipo: "",
  cantPiezasMax: 0,
  cantTallasMax: 0,
  cantModelosMax: 0,
  posicion: "",
  artContiene: "",
};
comprobar("los diez de un jalon", faltaParaClasificacion(vacia).length === 10);

console.log("\nLos seis contadores: enteros y de 1 para arriba");
comprobar(`son ${CONTADORES_CLASIFICACION.length}`, CONTADORES_CLASIFICACION.length === 6);
comprobar("el minimo es 1", MINIMO_CLASIFICACION === 1);
for (const campo of CONTADORES_CLASIFICACION) {
  comprobar(
    `${campo} en cero se bloquea`,
    faltaParaClasificacion({ ...REGLA_COMPLETA, [campo]: 0 }).some((f) => f.campo === campo),
  );
}
comprobar(
  "un negativo se bloquea",
  faltaParaClasificacion({ ...REGLA_COMPLETA, cantPiezasMax: -5 }).some(
    (f) => f.campo === "cantPiezasMax",
  ),
);
comprobar(
  "un decimal se bloquea",
  faltaParaClasificacion({ ...REGLA_COMPLETA, puntadas: 8000.5 }).some(
    (f) => f.campo === "puntadas",
  ),
);
comprobar(
  "algo que no es numero se bloquea en vez de tronar",
  faltaParaClasificacion({ ...REGLA_COMPLETA, cantColores: NaN }).some(
    (f) => f.campo === "cantColores",
  ),
);

console.log("\nLos largos del ERP");
comprobar("tipo de logotipo son 10", LARGOS_CLASIFICACION.tipoLogotipo === 10);
comprobar("posicion son 3", LARGOS_CLASIFICACION.posicion === 3);
comprobar(
  "un tipo de logotipo de 11 se rechaza",
  faltaParaClasificacion({ ...REGLA_COMPLETA, tipoLogotipo: "A".repeat(11) }).some(
    (f) => f.campo === "tipoLogotipo",
  ),
);
comprobar(
  "una posicion de 4 se rechaza",
  faltaParaClasificacion({ ...REGLA_COMPLETA, posicion: "ABCD" }).some(
    (f) => f.campo === "posicion",
  ),
);

console.log("\nMayusculas al guardar, menos la familia que viene del combo");
const norm = normalizarClasificacion({
  ...REGLA_COMPLETA,
  familia: " Playera ",
  tipoAguja: " db ",
  tipoLogotipo: " bordado ",
  posicion: " pi ",
  artContiene: " polo ",
});
comprobar("tipo de aguja en mayusculas", norm.tipoAguja === "DB");
comprobar("tipo de logotipo en mayusculas", norm.tipoLogotipo === "BORDADO");
comprobar("posicion en mayusculas", norm.posicion === "PI");
comprobar("artContiene en mayusculas", norm.artContiene === "POLO");
comprobar("la familia se respeta tal cual", norm.familia === "Playera");

console.log("\nUna regla que filtra por texto no se guarda a ciegas");
comprobar("sin texto no hay que confirmar", !requiereConfirmacionDeArticulos(REGLA_COMPLETA));
comprobar(
  "con texto SI hay que confirmar",
  requiereConfirmacionDeArticulos({ ...REGLA_COMPLETA, artContiene: "POLO" }),
);
comprobar(
  "un texto de puros espacios no cuenta",
  !requiereConfirmacionDeArticulos({ ...REGLA_COMPLETA, artContiene: "   " }),
);
comprobar(
  "una regla NUEVA con texto tambien confirma (el ERP se lo salta)",
  requiereConfirmacionDeArticulos(
    normalizarClasificacion({ ...REGLA_COMPLETA, artContiene: " polo " }),
  ),
);

console.log("\nEl motivo dice que esto pega en todas las sucursales");
const mCla = motivoClasificacion(
  faltaParaClasificacion({ ...REGLA_COMPLETA, familia: "", posicion: "" }),
);
comprobar("nombra lo que falta", mCla.includes("la familia") && mCla.includes("la posición"));
comprobar("y avisa del alcance", mCla.includes("todas las sucursales"));
comprobar("sin faltantes no dice nada", motivoClasificacion([]) === "");

/* ── Lo que no tenemos, escrito ──────────────────────────────────────────── */

console.log("\nLo que no tenemos, escrito");
comprobar("hay brechas declaradas", BRECHAS_DECLARADAS.length === 10);
comprobar(
  "el padron de agentes esta declarado",
  BRECHAS_DECLARADAS.some((b) => b.includes("padrón de agentes")),
);
comprobar(
  "el catalogo de perfiles esta declarado",
  BRECHAS_DECLARADAS.some((b) => b.includes("perfiles")),
);
comprobar(
  "las banderas por sucursal estan declaradas",
  BRECHAS_DECLARADAS.some((b) => b.includes("VerCotPedxAge")),
);
comprobar(
  "el catalogo de clases esta declarado",
  BRECHAS_DECLARADAS.some((b) => b.includes("clases de artículo")),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
