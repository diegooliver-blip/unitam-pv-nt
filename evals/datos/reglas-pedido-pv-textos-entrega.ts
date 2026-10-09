/* pvpednombre[] + pvpedobserv de Usp_InsPedidoPv (Diego, 2026-10-08).
 *   npx tsx evals/datos/reglas-pedido-pv-textos-entrega.ts
 * Datos SINTÉTICOS: ningún cliente real. */
import { readFileSync } from "node:fs";
import type { Entrega } from "@/lib/calculo";
import { TEXTO_INICIAL } from "@/lib/bordado";
import { HILOS_DISPONIBLES, cveColorDelErp } from "@/lib/catalogo-hilos";
import { consultaDesdeCatalogo, faltasDeEnvio } from "@/lib/erp/entrega-domicilio";
import { renglonesConPosicion, seccionTextosEntrega } from "@/lib/erp/pedido-pv/textos-entrega";
import type { EntradaPedidoPv } from "@/lib/erp/pedido-pv/tipos";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const consulta = consultaDesdeCatalogo(
  JSON.parse(readFileSync("datos-reales/derivados/codigos-postales-erp.json", "utf8")),
);
const hilo = HILOS_DISPONIBLES.find((h) => cveColorDelErp(h.clave) != null)!;
const cve = cveColorDelErp(hilo.clave)!;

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
  paqueteria: "3",
  fechaEntrega: "",
  fechaAceptada: false,
};
const DOMICILIO: Entrega = {
  ...TIENDA,
  tipo: "DOMICILIO",
  calle: "Calle Prueba",
  numExt: "100",
  colonia: "Tampico Centro",
  codigoPostal: "89000",
  municipio: "Tampico",
  estado: "Tamaulipas",
  atencionA: "Persona Prueba",
  telefono: "833-123-4567",
};

const entrada = (textos: string[], entrega: Entrega = TIENDA, letra = "14"): EntradaPedidoPv =>
  ({
    registro: {
      solicitud: {
        entrega,
        partidas: [
          {
            renglones: [
              {
                manga: "Original",
                recorte: false,
                bordados: textos.map((texto) => ({
                  modo: "texto",
                  texto: { ...TEXTO_INICIAL, texto, hiloClave: hilo.clave, tipoLetra: letra },
                })),
              },
            ],
          },
        ],
      },
    },
  }) as never;

/* ── pvpednombre ───────────────────────────────────────────────────────── */
const pos = renglonesConPosicion("Ana\n\nVentas\n");
comprobar(
  "renglonesConPosicion conserva el hueco del renglón 2",
  pos.renglones.join("|") === "Ana||Ventas" && pos.extra === 0,
);

const s3 = seccionTextosEntrega(entrada(["Ana\n\nVentas"]), consulta);
const f3 = s3.datos.pvpednombre[0]!;
comprobar(
  "renglón 3 sin renglón 2 → texto3, depto vacío con su color y letra vacíos",
  f3.nombre === "Ana" &&
    f3.depto === "" &&
    f3.cve_colord === "" &&
    f3.cve_letrad === "" &&
    f3.texto3 === "Ventas" &&
    f3.cve_colort3 === cve &&
    f3.cve_letrat3 === "14" &&
    s3.pendientes.length === 0,
  JSON.stringify(s3),
);
comprobar("pvpednombre.cve_sucursal = PRUEBAS", f3.cve_sucursal === "PRUEBAS");
comprobar("no fuerza mayúsculas", f3.nombre === "Ana");
comprobar("en tienda pvpedobserv = null", s3.datos.pvpedobserv === null);

const largo = "A".repeat(51);
const s51 = seccionTextosEntrega(entrada([largo]), consulta);
comprobar(
  "51 caracteres → Pendiente, sin recorte",
  s51.pendientes.some((p) => p.campo.endsWith(".nombre")) &&
    s51.datos.pvpednombre[0]!.nombre === largo,
  JSON.stringify(s51.pendientes),
);

/* pvpednombre.nombre/depto/texto3 son varchar(50) en la tabla real
 * (INFORMATION_SCHEMA, 2026-10-08), aunque el WITH del SP diga 100. */
const cincuenta = "B".repeat(50);
const s50 = seccionTextosEntrega(entrada([`${cincuenta}\n${cincuenta}\n${cincuenta}`]), consulta);
comprobar(
  "50 en los tres renglones → sin pendientes, texto íntegro",
  s50.pendientes.length === 0 &&
    s50.datos.pvpednombre[0]!.nombre === cincuenta &&
    s50.datos.pvpednombre[0]!.texto3 === cincuenta,
  JSON.stringify(s50.pendientes),
);
for (const [i, col] of (["nombre", "depto", "texto3"] as const).entries()) {
  const lineas = ["Ana", "Ventas", "Planta"];
  lineas[i] = "C".repeat(51 + i * 30);
  const s = seccionTextosEntrega(entrada([lineas.join("\n")]), consulta);
  const delLargo = s.pendientes.filter((p) => p.campo === `pvpednombre[1].${col}`);
  comprobar(
    `${col} de ${lineas[i]!.length} (tope 50, no 100) → un solo Pendiente de captura, sin recorte`,
    delLargo.length === 1 &&
      delLargo[0]!.tipo === "captura" &&
      delLargo[0]!.motivo.includes("caben 50") &&
      s.datos.pvpednombre[0]![col] === lineas[i],
    JSON.stringify(s.pendientes),
  );
}

const sCar = seccionTextosEntrega(entrada(["Ana ☃"]), consulta);
comprobar(
  "carácter fuera del catálogo de la letra → Pendiente",
  sCar.pendientes.some((p) => p.campo === "pvpednombre[1].nombre"),
  JSON.stringify(sCar.pendientes),
);

const s4 = seccionTextosEntrega(entrada(["a\nb\nc\nd"]), consulta);
comprobar(
  "cuarto renglón → Pendiente",
  s4.pendientes.some((p) => p.campo === "pvpednombre[1]"),
);

/* ── pvpedobserv ───────────────────────────────────────────────────────── */
const sDom = seccionTextosEntrega(entrada([], DOMICILIO), consulta);
const o = sDom.datos.pvpedobserv!;
comprobar(
  "domicilio completo sin pendientes",
  sDom.pendientes.length === 0,
  JSON.stringify(sDom.pendientes),
);
comprobar("Sucursal = PRUEBAS fijo", o.Sucursal === "PRUEBAS" && o.cve_sucursal === "PRUEBAS");
comprobar("«833-123-4567» → «8331234567»", o.Telefono === "8331234567");
comprobar(
  "celular opcional vacío → ''",
  o.Celular === "" && o.DNumInterior === "" && o.DDireccion2 === "",
);
comprobar("DEstado en mayúsculas como el ERP", o.DEstado === "TAMAULIPAS");
comprobar(
  "colonia con «COL.» y sin acentos cuadra",
  !seccionTextosEntrega(entrada([], { ...DOMICILIO, colonia: "col. tampico céntro" }), consulta)
    .pendientes.length,
);

const sCol = seccionTextosEntrega(
  entrada([], { ...DOMICILIO, colonia: "Lomas de Rosales" }),
  consulta,
);
comprobar(
  "colonia ajena al CP → Pendiente y null",
  sCol.pendientes.some((p) => p.campo === "pvpedobserv.DColonia") &&
    sCol.datos.pvpedobserv!.DColonia === null,
);
const sCalle = seccionTextosEntrega(entrada([], { ...DOMICILIO, calle: "C".repeat(31) }), consulta);
comprobar(
  "calle de 31 → Pendiente, sin recorte",
  sCalle.pendientes.some((p) => p.campo === "pvpedobserv.DDireccion1") &&
    sCalle.datos.pvpedobserv!.DDireccion1 === null,
);
const sTel = seccionTextosEntrega(
  entrada([], { ...DOMICILIO, telefono: "83312345", celular: "833 123 45 67" }),
  consulta,
);
comprobar(
  "teléfono de 8 dígitos → Pendiente; celular con espacios → 10 dígitos",
  sTel.pendientes.some((p) => p.campo === "pvpedobserv.Telefono") &&
    sTel.datos.pvpedobserv!.Celular === "8331234567",
);
const sCp = seccionTextosEntrega(entrada([], { ...DOMICILIO, codigoPostal: "8900" }), consulta);
comprobar(
  "CP de 4 dígitos → Pendiente",
  sCp.pendientes.some((p) => p.campo === "pvpedobserv.codigo_postal"),
);
const sSin = seccionTextosEntrega(entrada([], DOMICILIO), null);
comprobar(
  "sin catálogo de CP → Pendiente (no se da por bueno)",
  sSin.pendientes.some((p) => p.campo === "pvpedobserv.codigo_postal"),
);

/* ── La pantalla también lo ve (faltasDeEnvio) ─────────────────────────── */
comprobar(
  "pantalla: colonia ajena al CP",
  faltasDeEnvio(
    { ...DOMICILIO, celular: "8331234567", colonia: "Lomas de Rosales" },
    consulta,
  ).some((f) => f.campo === "colonia"),
);
comprobar(
  "pantalla: teléfono de 8 dígitos",
  faltasDeEnvio({ ...DOMICILIO, celular: "8331234567", telefono: "83312345" }, consulta).some(
    (f) => f.campo === "telefono",
  ),
);
comprobar(
  "pantalla: domicilio bueno sin faltas",
  faltasDeEnvio({ ...DOMICILIO, celular: "8331234567" }, consulta).length === 0,
);

if (fallas > 0) {
  console.error(`\n${fallas} regla(s) de pvpednombre/pvpedobserv fallaron.`);
  process.exit(1);
}
console.log("\npvpednombre + pvpedobserv: todas las reglas pasan.");
