import { armarSolicitud, type DatosDelAlta, type Posicion } from "@/lib/logo-alta";
import {
  ejecutarAlta,
  fueRechazado,
  insertarContorno,
  insertarPosiciones,
  leerPartidas,
  veredicto,
  type BaseSimulada,
} from "@/lib/nt-simulacro";

/* El doble del NT · ¿pasaría el payload si hoy hubiera conexión?
 *
 * Esta batería no prueba nuestro código contra sí mismo: lo prueba contra una
 * copia de lo que hacen los procedimientos del ERP, leída de su T-SQL. Es la
 * verificación que se puede hacer HOY, sin red, sin token y sin permiso.
 */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* La base como estaría del otro lado: una sucursal con su folio y el par
 * (técnica, tamaño) en el catálogo de digitalización. */
const BASE: BaseSimulada = {
  folios: [{ cve_sucursal: "PRUEBAS", tipo_docto: "L", serie: "PB", consecutivo: 4328 }],
  codigos: [{ tipologotipo: "Bordado", tamano: "Chico", digitalizacion: "DIG001" }],
};

const POSICION: Posicion = {
  idPosicionPrenda: 412,
  clavePosic: "PC",
  lin: "PL",
  subLin: "01",
  idClase: "PT_PLAYERA",
  anchoCm: 4,
  altoCm: 3,
  diametroCm: 0,
  idFormaLogo: 1,
  idTipoPrenda: 7,
  tallaIni: "CH",
  tallaFin: "XG",
  locX: 120,
  locY: 152,
  fondo: 0,
  anchoRect: 96,
  aro: 5.5,
};

/* Un logotipo como el que sale del compilador: contorno de seis segmentos
 * sobre el lienzo de 350 px del ERP. */
const datos: DatosDelAlta = {
  descripcion: "Mantenimiento y Montaje",
  cliente: "C0001",
  sucursal: "PRUEBAS",
  agente: "ROSA M.",
  tecnica: "Bordado",
  tipo: 1,
  anchoCm: 4.2,
  altoCm: 3.1,
  aro: 5.5,
  segmentos: [
    { ini: { x: 120, y: 152 }, fin: { x: 192, y: 160 } },
    { ini: { x: 192, y: 160 }, fin: { x: 285, y: 216 } },
    { ini: { x: 285, y: 216 }, fin: { x: 301, y: 347 } },
    { ini: { x: 301, y: 347 }, fin: { x: 138, y: 339 } },
    { ini: { x: 138, y: 339 }, fin: { x: 71, y: 181 } },
    { ini: { x: 71, y: 181 }, fin: { x: 120, y: 152 } },
  ],
  hilos: [
    { clave: "1018", nombre: "Rojo", rgb: "rgb(200, 20, 20)" },
    { clave: "01", nombre: "Negro", rgb: "rgb(8, 29, 62)" },
  ],
  posiciones: [POSICION],
  celular: "(833) 123-4567",
  claveTamano: "LG001A",
  articulo: "TEALG100ORLEREY",
  telaMuestra: "TELA01",
};

const solicitud = armarSolicitud(datos);

console.log("\n— El payload real, contra el procedimiento real —");

const r = ejecutarAlta(solicitud, BASE);
comprobar("el alta no se rechaza", !fueRechazado(r), fueRechazado(r) ? r.rechazo : "");

if (fueRechazado(r)) {
  console.log("\nNo se puede seguir: el alta fue rechazada.\n");
  process.exit(1);
}

const v = veredicto(r);
comprobar(
  "y pasa LIMPIO: sin truncados, sin errores, sin huecos",
  v.pasa && v.graves.length === 0 && v.silenciosos.length === 0,
  v.resumen,
);
comprobar("el servidor devolvería la clave PB4329", r.cveLogotipo === "PB4329");
comprobar("y el consecutivo de la sucursal queda en 4329", r.folio?.consecutivo === 4329);
comprobar(
  "la descripción se guarda en MAYÚSCULAS, como hace el INSERT",
  r.logotipo.descripcion === "MANTENIMIENTO Y MONTAJE",
);
comprobar("el logotipo nace con estatus S", r.logotipo.status === "S");
comprobar("y como nuevo", r.logotipo.tipo === "N");
comprobar("el artículo entra en itemnmbr", r.logotipo.itemnmbr === "TEALG100ORLEREY");
comprobar("la clave de tamaño viaja tal cual", r.logotipo.cve_tamano === "LG001A");
comprobar(
  "resuelve el código de digitalización por el par (técnica, tamaño)",
  r.logotipo.codigo_digit === "DIG001",
);
comprobar("con imagen, el servidor le pone fecha", r.logotipo.fechaImagen === "GETDATE()");
comprobar(
  "y por ser bordado le pone fecha de inicio de vigencia",
  r.logotipo.FechaIniVig === "GETDATE()",
);

console.log("\n— Las posiciones llegan de verdad, no en silencio —");

comprobar("entra una posición", r.posiciones.length === 1);
comprobar("con su id, que es lo que la identifica", r.posiciones[0]?.IdPosicionPrenda === 412);
comprobar("y su clave de dos letras", r.posiciones[0]?.ClavePosic === "PC");
comprobar("las medidas llegan como número, no como texto", r.posiciones[0]?.Ancho === 4);
comprobar("el aro con sus dos decimales", r.posiciones[0]?.Aro === 5.5);
comprobar("y el punto donde se marcó sobre la prenda", r.posiciones[0]?.LocX === 120);

console.log("\n— La regresión: el XML que teníamos NO habría entrado —");

const viejo = '<Posiciones><Posicion Clave="PLPC01" Grupo="PT_PLAYERA"/></Posiciones>';
const conViejo = insertarPosiciones(viejo, "PB4329");
comprobar("cero renglones de posición", conViejo.renglones.length === 0);
comprobar(
  "y el servidor NO habría dado error: es un hueco silencioso",
  conViejo.reparos.every((x) => x.clase === "silencio"),
  conViejo.reparos[0]?.que,
);
comprobar(
  "el nombre de la raíz es lo primero que falla",
  (conViejo.reparos[0]?.que ?? "").includes("<Partidas>"),
);

console.log("\n— Un atributo mal escrito tampoco truena: deja NULL —");

const malEscrito = insertarContorno(
  '<Partidas><Partida LinIniX="10" LinIniY="20" LinFinX="30" LinFinY="40" Aro="5.50" Usuario="ROSA"/><Partida LinIniX="30" LinIniY="40" LinFinx="50" LinFinY="60" Aro="5.50" Usuario="ROSA"/></Partidas>',
  "PB4329",
);
comprobar("los dos renglones entran", malEscrito.renglones.length === 2);
comprobar("pero el segundo queda con LinFinX en NULL", malEscrito.renglones[1]?.LinFinX === null);
comprobar(
  "y se reporta como silencioso, que es lo caro",
  malEscrito.reparos.some((x) => x.campo === "LinFinX" && x.clase === "silencio"),
);

console.log("\n— La coma decimal, el error clásico de mandar números como texto —");

const conComa = insertarContorno(
  '<Partidas><Partida LinIniX="10" LinIniY="20" LinFinX="30" LinFinY="40" Aro="5,50" Usuario="ROSA"/></Partidas>',
  "PB4329",
);
comprobar(
  "«5,50» no convierte a numérico y se reporta como error",
  conComa.reparos.some((x) => x.campo === "Aro" && x.clase === "error"),
  conComa.reparos.find((x) => x.campo === "Aro")?.que,
);
comprobar(
  "nuestro XML usa punto, no coma",
  solicitud.xmlContorno.includes('Aro="5.5"') || solicitud.xmlContorno.includes('Aro="5.50"'),
);

console.log("\n— El contorno cabe aunque la columna sea smallint —");

const puntos = insertarContorno(solicitud.xmlContorno, "PB4329");
comprobar("entran los seis segmentos", puntos.renglones.length === 6);
comprobar(
  "y ninguna coordenada pasa de 32 767, porque reescalamos a 350 px antes de medir",
  puntos.renglones.every(
    (p) => (p.LinIniX ?? 0) <= 32767 && (p.LinIniY ?? 0) <= 32767 && (p.LinFinX ?? 0) <= 32767,
  ),
);
comprobar(
  "el usuario cabe en varchar(25)",
  puntos.renglones.every((p) => p.Usuario.length <= 25),
);

console.log("\n— Lo que el servidor truncaría sin avisar —");

const largo = ejecutarAlta(
  {
    ...solicitud,
    descripcion: "M".repeat(80),
  },
  BASE,
);
comprobar(
  "una descripción de 80 se reporta como truncada",
  !fueRechazado(largo) &&
    largo.reparos.some((x) => x.campo === "descripcion" && x.clase === "trunca"),
);
comprobar("y el veredicto deja de ser «pasa»", !veredicto(largo).pasa, veredicto(largo).resumen);
comprobar(
  "una técnica de más de 50 caracteres también",
  (() => {
    const t = ejecutarAlta({ ...solicitud, tipologo: "B".repeat(60) }, BASE);
    return (
      !fueRechazado(t) && t.reparos.some((x) => x.campo === "tipologo" && x.clase === "trunca")
    );
  })(),
);

console.log("\n— Lo que el servidor NO puede hacer, y hay que saberlo antes —");

const sinFolio = ejecutarAlta({ ...solicitud, cve_sucursal: "NOEXISTE" }, BASE);
comprobar("sin renglón en pvcatsucfolio no hay clave que generar", fueRechazado(sinFolio));
comprobar(
  "y se dice por qué, con el nombre de la tabla",
  fueRechazado(sinFolio) && sinFolio.rechazo.includes("pvcatsucfolio"),
  fueRechazado(sinFolio) ? sinFolio.rechazo : "",
);

const tipoMalo = ejecutarAlta({ ...solicitud, tipo: "X" as "N" }, BASE);
comprobar("el tipo solo admite N o R", fueRechazado(tipoMalo));

const sinCodigo = ejecutarAlta({ ...solicitud, tamano: "Extra Grande" }, BASE);
comprobar(
  "un par (técnica, tamaño) que no está en el catálogo entra SIN código de digitalización",
  !fueRechazado(sinCodigo) && sinCodigo.logotipo.codigo_digit === null,
);
comprobar(
  "y eso se reporta como hueco silencioso, no como error",
  !fueRechazado(sinCodigo) &&
    sinCodigo.reparos.some((x) => x.campo === "codigo_digit" && x.clase === "silencio"),
  !fueRechazado(sinCodigo) ? sinCodigo.reparos.find((x) => x.campo === "codigo_digit")?.que : "",
);

console.log("\n— Las técnicas que llevan fecha de vigencia son cuatro, por su texto —");

for (const tecnica of ["Bordado", "Bordado con Aplicación", "Gorra", "Bordado dry action"]) {
  const t = ejecutarAlta({ ...solicitud, tipologo: tecnica }, BASE);
  comprobar(`«${tecnica}» lleva FechaIniVig`, !fueRechazado(t) && t.logotipo.FechaIniVig !== null);
}
const impreso = ejecutarAlta({ ...solicitud, tipologo: "Impreso" }, BASE);
comprobar("«Impreso» no", !fueRechazado(impreso) && impreso.logotipo.FechaIniVig === null);
const sinAcento = ejecutarAlta({ ...solicitud, tipologo: "Bordado con Aplicacion" }, BASE);
comprobar(
  "y «Bordado con Aplicacion» SIN acento se queda fuera: la comparación es por texto",
  !fueRechazado(sinAcento) && sinAcento.logotipo.FechaIniVig === null,
);

console.log("\n— El lector de XML, en sus orillas —");

comprobar("un XML vacío da cero nodos y no truena", leerPartidas("<Partidas></Partidas>").ok);
comprobar("una raíz equivocada se detecta", !leerPartidas("<Otros></Otros>").ok);
comprobar(
  "el escapado se deshace al leer, como hace SQL",
  (() => {
    const l = leerPartidas('<Partidas><Partida Usuario="A&amp;B"/></Partidas>');
    return l.ok && l.nodos[0]?.["Usuario"] === "A&B";
  })(),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
