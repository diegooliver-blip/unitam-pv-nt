/* v44 · P8B · La entrega en vivo: la regla pura y el servicio con DOBLES del
 * bridge y reloj inyectado. Nada depende de hoy ni de la red.
 * Correr: npm run datos:probar:entrega-en-vivo */
import {
  calcularEntregaEnVivo,
  enMexico,
  habilesDesdeHoy,
  textoDelTraspaso,
  type CalendarioSuperFast,
  type ContactoDeSucursal,
  type DatosDelErp,
  type EntradaEntregaEnVivo,
  type ExistenciaDeSucursal,
  type PartidaParaEntrega,
} from "../../src/lib/entrega/en-vivo";
import { EntradaRevisarEntrega } from "../../src/lib/entrega/contrato";
import { entregaDesdeElServicio, fechaDiasHabiles } from "../../src/lib/erp/pedido-pv/armar";
import { crearServicioDeEntrega, type Recurso } from "../../src/server/entrega/servicio";

let fallos = 0;
let pasan = 0;
const caso = (nombre: string, ok: boolean, detalle: unknown = "") => {
  if (ok) pasan++;
  else fallos++;
  console.log(`${ok ? "OK " : "XX "} ${nombre}${ok ? "" : ` — ${JSON.stringify(detalle)}`}`);
};

/** Instante a partir de la hora de Tampico (UTC−6). */
const mx = (fecha: string, hhmm: string) => new Date(`${fecha}T${hhmm}:00-06:00`);

const PLAZO_01 = { clave: "01", descripcion: "ENTREGA INMEDIATA", dias: 2 };
const PLAZO_02 = { clave: "02", descripcion: "SURTIDO LOGOTIPO AUTORIZADO", dias: 4 };

const POLO: PartidaParaEntrega = {
  sku13: "PLAHT0101AZUL",
  descripcion: "POLO HOMBRE AZUL",
  color: "AZUL MARINO",
  tallas: [
    { sku: "PLAHT0101AZUL0M", talla: "M", cantidad: 3 },
    { sku: "PLAHT0101AZUL0G", talla: "G", cantidad: 2 },
  ],
  bordados: 5,
  impresiones: 0,
};

const fila = (
  sucursal: string,
  sku: string,
  disponible: number,
  enConteo = false,
): ExistenciaDeSucursal => ({
  sku,
  sucursal,
  nombreSucursal: sucursal === "ALMPT" ? "ALMACEN PT" : sucursal,
  disponible,
  enConteo,
});
const HAY_EN_NORTE = [fila("NORTE", "PLAHT0101AZUL0M", 10), fila("NORTE", "PLAHT0101AZUL0G", 10)];
const CONTACTOS: ContactoDeSucursal[] = [
  { clave: "NORTE", nombre: "NORTE", telefono1: "833 000 0001", telefono2: null },
  { clave: "RENO", nombre: "RENO", telefono1: "833 000 0002", telefono2: "833 000 0003" },
  { clave: "SUR", nombre: "SUR", telefono1: null, telefono2: null },
];

const calendario = (
  ahoraServidor: string,
  dias: [string, number, number][],
): CalendarioSuperFast => ({
  ahoraServidor,
  dias: dias.flatMap(([fecha, b, i]) => [
    { fecha, tipo: "B" as const, tope: 300, acumulado: 300 - b, resta: b },
    { fecha, tipo: "I" as const, tope: 100, acumulado: 100 - i, resta: i },
  ]),
});

const erp = (x: Partial<DatosDelErp> = {}): DatosDelErp => ({
  calendario: null,
  festivos: [],
  existencias: { [POLO.sku13]: HAY_EN_NORTE },
  contactos: CONTACTOS,
  motivos: [],
  ...x,
});
const entrada = (x: Partial<EntradaEntregaEnVivo>): EntradaEntregaEnVivo => ({
  ahora: mx("2026-11-15", "11:00"),
  modalidad: "normal",
  sucursal: "NORTE",
  plazo: PLAZO_01,
  partidas: [POLO],
  erp: erp(),
  ...x,
});

// 0 · Base del NT idéntica a fechaDiasHabiles sin festivos.
for (const [d, n] of [
  ["2026-11-13", 2],
  ["2026-11-15", 2],
  ["2026-11-30", 4],
  ["2026-12-04", 4],
] as const) {
  const nt = fechaDiasHabiles(mx(d, "10:00"), n);
  caso(
    `0 · ${d} +${n}: habilesDesdeHoy = EditorPedido.cs:1387`,
    habilesDesdeHoy(d.replaceAll("-", ""), n, new Set()) === nt,
    nt,
  );
}
caso(
  "0 · reloj en America/Mexico_City",
  enMexico(new Date("2026-12-01T05:30:00Z")).dia === "20261130",
);

// 1 · 15-nov, normal, sin ajuste.
let r = calcularEntregaEnVivo(entrada({}));
caso(
  "1 · dom 15-nov normal con bordado: entra lun 16 + 8 hábiles = 26-nov, sin temporada",
  r.estado === "en-vivo" &&
    r.fechaBase === "20261126" &&
    r.fechaFinal === "20261126" &&
    r.ajustes.length === 0,
  r,
);
caso(
  "1 · hay en esta sucursal",
  r.existencia.estado === "hay-aqui" && !r.fechaMinima,
  r.existencia,
);

// 2 · 1-dic Super Fast: primer día con cupo + 5 hábiles.
r = calcularEntregaEnVivo(
  entrada({
    ahora: mx("2026-12-01", "10:00"),
    modalidad: "super-fast",
    erp: erp({
      calendario: calendario("2026-12-01T10:00:00", [
        ["2026-12-01", 2, 100],
        ["2026-12-02", 300, 100],
      ]),
    }),
  }),
);
caso(
  "2 · 1-dic Super Fast sin cupo hoy: entra 2-dic + 3 = 7-dic, +5 temporada = 14-dic",
  r.origenBase === "super-fast-erp" &&
    r.fechaBase === "20261207" &&
    r.fechaFinal === "20261214" &&
    r.ajustes[0]?.regla === "temporada",
  r,
);
caso(
  "2 · vigente hasta el corte de hoy",
  r.vigenteHasta === "2026-12-01T22:00:00.000Z",
  r.vigenteHasta,
);

// 3 · Normal en diciembre: plazo 02 desde lun 7-dic → jue 10-dic → +5 → jue 17-dic.
r = calcularEntregaEnVivo(entrada({ ahora: mx("2026-12-07", "12:00"), plazo: PLAZO_02 }));
caso(
  "3 · normal con bordado lun 7-dic: +8 = 17-dic, +5 = 24-dic",
  r.fechaBase === "20261217" &&
    r.fechaFinal === "20261224" &&
    r.ajustes[0]?.porque === "se levanta en temporada",
  r,
);

// 4 · 30-nov con base 3-dic: la entrega cae en temporada.
r = calcularEntregaEnVivo(entrada({ ahora: mx("2026-11-30", "12:00"), plazo: PLAZO_02 }));
caso(
  "4 · normal lun 30-nov: +8 = 10-dic (cae en temporada) → +5 = 17-dic",
  r.fechaBase === "20261210" &&
    r.fechaFinal === "20261217" &&
    r.ajustes[0]?.porque === "la entrega cae en temporada",
  r,
);

// 5 · Corte de las 16:00 (hora del servidor SQL): 15:59 vs 16:01.
const sf30 = (hora: string) =>
  calcularEntregaEnVivo(
    entrada({
      ahora: mx("2026-11-30", hora),
      modalidad: "super-fast",
      erp: erp({
        calendario: calendario(`2026-11-30T${hora}:00`, [
          ["2026-11-30", 50, 100],
          ["2026-12-01", 300, 100],
        ]),
      }),
    }),
  );
const antes = sf30("15:59");
const despues = sf30("16:01");
caso(
  "5 · 15:59: entra hoy 30-nov + 3 = 3-dic (cae en temporada) → 10-dic, faltan 1 min",
  antes.fechaBase === "20261203" &&
    antes.fechaFinal === "20261210" &&
    antes.corte.minutosRestantes === 1 &&
    !antes.corte.paso,
  antes,
);
caso(
  "5 · 16:01: entra 1-dic + 3 = 4-dic → +5 = 11-dic",
  despues.fechaBase === "20261204" && despues.fechaFinal === "20261211" && despues.corte.paso,
  despues,
);
caso(
  "5 · 16:01: vigente hasta medianoche",
  despues.vigenteHasta === "2026-12-01T06:00:00.000Z",
  despues.vigenteHasta,
);

// 6 · Sin existencia aquí → tiendas ordenadas, con teléfono, traspaso pendiente.
const SIN_AQUI = [
  fila("NORTE", "PLAHT0101AZUL0M", 1),
  fila("SUR", "PLAHT0101AZUL0M", 5),
  fila("RENO", "PLAHT0101AZUL0M", 2),
  fila("RENO", "PLAHT0101AZUL0G", 4),
  fila("CENTRO", "PLAHT0101AZUL0G", 9, true),
];
r = calcularEntregaEnVivo(entrada({ erp: erp({ existencias: { [POLO.sku13]: SIN_AQUI } }) }));
const ex = r.existencia;
caso("6 · falta aquí", ex.estado === "falta-aqui" && ex.faltantes.length === 2, ex);
if (ex.estado === "falta-aqui") {
  caso(
    "6 · RENO primero (cubre todo), luego SUR; CENTRO en conteo no aparece",
    ex.tiendas.map((t) => t.clave).join() === "RENO,SUR" &&
      ex.tiendas[0]!.cubreTodo &&
      !ex.tiendas[1]!.cubreTodo,
    ex.tiendas,
  );
  caso(
    "6 · teléfonos del ERP",
    ex.tiendas[0]!.telefonos.length === 2 && ex.tiendas[1]!.telefonos.length === 0,
    ex.tiendas,
  );
  const txt = textoDelTraspaso("NORTE", ex.tiendas[0]!);
  caso(
    "6 · datos del traspaso: artículo, color, talla, cantidad; sin cliente",
    /POLO HOMBRE AZUL/.test(txt) &&
      /AZUL MARINO/.test(txt) &&
      /talla M · 2 pza/.test(txt) &&
      /talla G · 2 pza/.test(txt) &&
      !/cliente|rfc|tel/i.test(txt),
    txt,
  );
}
caso(
  "6 · ajuste de traspaso sin días (PENDIENTE) y fecha mínima",
  r.ajustes.some((a) => a.regla === "traspaso" && a.dias === null) && r.fechaMinima,
  r.ajustes,
);

// 7 · Ninguna tienda la tiene.
r = calcularEntregaEnVivo(entrada({ erp: erp({ existencias: { [POLO.sku13]: [] } }) }));
caso(
  "7 · ninguna",
  r.existencia.estado === "ninguna" &&
    r.fechaMinima &&
    r.avisos.some((a) => /Ninguna tienda/.test(a)),
  r,
);

// 8 · Festivo (mejora sobre el NT): vie 13-nov + 2 con lun 16-nov festivo → mar 17-nov.
r = calcularEntregaEnVivo(
  entrada({
    ahora: mx("2026-11-13", "10:00"),
    erp: erp({ festivos: [{ fecha: "2026-11-16", descripcion: "festivo de prueba" }] }),
  }),
);
caso(
  "8 · festivo lun 16-nov no cuenta: vie 13 + 8 hábiles = 26-nov (sin él sería 25)",
  r.fechaBase === "20261126" && r.fechaFinal === "20261126",
  r,
);

// 9 · Super Fast sin bordado ni impresión → normal, con aviso.
r = calcularEntregaEnVivo(
  entrada({ modalidad: "super-fast", partidas: [{ ...POLO, bordados: 0 }] }),
);
caso(
  "9 · Super Fast de puras prendas: 2 días (Diego 30-nov), sigue siendo Super Fast",
  r.modalidad === "super-fast" && /puras prendas: 2 días/.test(r.procedimiento),
  r,
);

// 10 · Sin cupo en el calendario → por confirmar, sin fecha.
r = calcularEntregaEnVivo(
  entrada({
    ahora: mx("2026-12-01", "10:00"),
    modalidad: "super-fast",
    erp: erp({ calendario: calendario("2026-12-01T10:00:00", [["2026-12-01", 2, 0]]) }),
  }),
);
caso(
  "10 · sin cupo hoy → entra el siguiente hábil (2-dic + 3 = 7-dic)",
  r.estado === "en-vivo" && r.fechaBase === "20261207" && /sin cupo/.test(r.procedimiento),
  r,
);

// 11 · El servicio con dobles: ERP caído, captura a mano, caché de 60 s.
let ahora = mx("2026-12-01", "10:00");
let caido = true;
const llamadas: Recurso[] = [];
const pedir = async (rec: Recurso): Promise<unknown> => {
  llamadas.push(rec);
  if (caido) throw new Error("ECONNREFUSED");
  if (rec.ruta === "/super-fast/calendario")
    return calendario("2026-12-01T10:00:00", [["2026-12-02", 300, 100]]);
  if (rec.ruta === "/festivos") return [];
  if (rec.ruta === "/sucursales/contacto") return CONTACTOS;
  return HAY_EN_NORTE;
};
const revisar = crearServicioDeEntrega({
  ahora: () => ahora,
  pedir,
  sucursalExistencia: "NORTE",
  sucursalPlazos: "PRUEBAS",
});
const ped = EntradaRevisarEntrega.parse({
  modalidad: "super-fast",
  cveEntrega: "01",
  partidas: [POLO],
});
r = await revisar(ped);
caso(
  "11 · ERP caído → por confirmar (la fecha sale de los plazos de Diego, no del ERP)",
  r.estado === "por-confirmar" && r.porConfirmar !== null,
  r,
);
caso(
  "11 · y el comprobante usa la de 8A (el servicio no da fecha)",
  entregaDesdeElServicio(r) === null,
);
r = await revisar({ ...ped, fechaCapturada: "2026-12-02" });
caso(
  "11 · rayito capturado a mano (2-dic) + temporada = 9-dic, marcado",
  r.estado === "capturada-a-mano" &&
    r.fechaBase === "20261202" &&
    r.fechaFinal === "20261209" &&
    r.origenBase === "rayito-a-mano",
  r,
);
const delComprobante = entregaDesdeElServicio(r);
caso(
  "11 · fechaent = la del servicio (rayito-a-mano)",
  delComprobante?.origen === "rayito-a-mano" && delComprobante.fechaFinal === "20261209",
  delComprobante,
);

caido = false;
llamadas.length = 0;
r = await revisar(ped);
caso(
  "11 · ERP de vuelta → en vivo, sin cupo hoy: 7-dic +5 = 14-dic",
  r.estado === "en-vivo" && r.fechaFinal === "20261214",
  r,
);
caso("11 · pide calendario, festivos, contacto y existencia", llamadas.length === 4, llamadas);
caso("11 · fechaent del servicio en vivo", entregaDesdeElServicio(r)?.origen === "erp-en-vivo");
llamadas.length = 0;
ahora = new Date(ahora.getTime() + 59_000);
await revisar(ped);
caso("11 · a los 59 s sale de la caché (0 llamadas)", llamadas.length === 0, llamadas);
ahora = new Date(ahora.getTime() + 2_000);
await revisar(ped);
caso("11 · a los 61 s vuelve a preguntar", llamadas.length === 4, llamadas);

// 12 · La entrada no lleva datos del cliente.
caso(
  "12 · la entrada rechaza campos extra (p. ej. cliente)",
  !EntradaRevisarEntrega.safeParse({ ...ped, cliente: "X" }).success,
);

console.log(`\n${pasan} pasan, ${fallos} fallan`);
if (fallos > 0) process.exit(1);
