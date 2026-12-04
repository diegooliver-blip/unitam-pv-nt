import {
  revisarCierre,
  bloqueos,
  avisos,
  avance,
  bloqueoPorRevisionDelErp,
  comprobanteSegunEnvio,
  leerRevisionDelErp,
  MOTIVO_RECHAZO_DEL_ERP,
} from "@/lib/cierre";
import { ELECCION_INICIAL, type Encabezado, type Entrega, type Partida } from "@/lib/calculo";
import { calcularTotales } from "@/lib/calculo";

/* El checklist de cierre: que el pedido diga que le falta ANTES del final. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const ENC: Encabezado = {
  cliente: "",
  clienteClave: "",
  rfc: "",
  correo: "",
  telefono: "",
  ordenCompra: "",
  agente: "",
  sucursal: "EJERCITO",
  lista: "MENUDEO",
  condicionPago: "CONTADO",
  tipoDocumento: "PEDIDO",
  montoApartado: 0,
  registrado: false,
  regimenFiscal: "",
  usoCfdi: "",
  tipoPersona: "",
};
const ENT: Entrega = {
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
const OPC = {
  surtirParcial: false,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: true,
};

const partida = (cantidad: number, conArte = false): Partida => ({
  id: "p1",
  grupo: "G",
  modelo: "M",
  descripcion: "Polo",
  color: "BLANCO",
  genero: "CABALLERO",
  material: "",
  mangaBase: "Corta",
  lista: "MENUDEO",
  mc: false,
  express: false,
  costoCintas: 0,
  renglones: [
    {
      sku: "S-M",
      talla: "M",
      cantidad,
      precio: 200,
      manga: "Original",
      recorte: false,
      elecciones: conArte
        ? {
            "Pecho izquierdo": {
              ...ELECCION_INICIAL,
              logo: "L1",
              logoNombre: "L1",
              arteDelCliente: true,
              generado: true,
            },
          }
        : {},
    },
  ],
});

console.log("\nUn pedido vacío dice exactamente qué le falta");
const vacio = revisarCierre(ENC, [], calcularTotales([], OPC, "EJERCITO"), ENT, null, true);
comprobar(
  "el cliente frena",
  bloqueos(vacio).some((p) => p.id === "cliente"),
);
comprobar(
  "las prendas frenan",
  bloqueos(vacio).some((p) => p.id === "prendas"),
);
comprobar("el avance es cero", avance(vacio) < 0.5, String(avance(vacio)));

console.log("\nCon cliente y prendas, lo que queda son avisos, no bloqueos");
const ps = [partida(5)];
const t = calcularTotales(ps, OPC, "EJERCITO");
const medio = revisarCierre({ ...ENC, cliente: "DIEGO" }, ps, t, ENT, null, true);
comprobar("ya no frena el cliente", !bloqueos(medio).some((p) => p.id === "cliente"));
comprobar("ya no frenan las prendas", !bloqueos(medio).some((p) => p.id === "prendas"));
comprobar(
  "la existencia avisa, no frena",
  avisos(medio).some((p) => p.id === "existencia"),
);
comprobar(
  "la fecha de entrega avisa",
  avisos(medio).some((p) => p.id === "entrega"),
);

console.log("\nLas reglas duras siguen frenando");
const conArte = [partida(5, true)];
const t2 = calcularTotales(conArte, OPC, "EJERCITO");
const conBordado = revisarCierre({ ...ENC, cliente: "DIEGO" }, conArte, t2, ENT, null, true);
comprobar(
  "sin firma, el bordado frena",
  bloqueos(conBordado).some((p) => p.id === "firma"),
);
comprobar(
  "la digitalización aparece como punto",
  conBordado.some((p) => p.id === "digitalizacion"),
);

console.log("\nTodo resuelto = nada que frene");
const listo = revisarCierre(
  { ...ENC, cliente: "DIEGO", agente: "ROSA M.", montoApartado: t.total },
  ps,
  t,
  { ...ENT, fechaEntrega: "2026-12-24", fechaAceptada: true },
  null,
  false,
);
comprobar(
  "no queda un solo bloqueo",
  bloqueos(listo).length === 0,
  bloqueos(listo)
    .map((b) => b.id)
    .join(", "),
);
comprobar(
  "y el avance lo refleja",
  avance(listo) > 0.7,
  String(Math.round(avance(listo) * 100) + "%"),
);

/* ── LA REVISIÓN DEL ERP ANTES DE COBRAR (bitácora 4-dic-2026, CIE-02) ── */
{
  const rechazo = leerRevisionDelErp(422, {
    ok: false,
    error: {
      tipo: "montos",
      mensaje:
        "Los montos del pedido no cuadran con las listas de precios del ERP; no se mandó nada.",
      detalles: ["PedidoPartidas[0]: BAISTCBA6834 no tiene precio en la lista MENUDEO del ERP"],
    },
  });
  comprobar(
    "revisión: rechazo de montos → rechazado, con el mensaje y las causas del bridge",
    rechazo.estado === "rechazado" && rechazo.tipo === "montos" && rechazo.detalles.length === 1,
  );
  comprobar(
    "revisión rechazada → frena «Levantar» con su motivo",
    bloqueoPorRevisionDelErp(rechazo, false)?.que === MOTIVO_RECHAZO_DEL_ERP,
  );
  comprobar(
    "revisión aprobada → no frena",
    leerRevisionDelErp(200, { ok: true, revisado: true }).estado === "aprobado" &&
      bloqueoPorRevisionDelErp({ estado: "aprobado" }, false) === null,
  );
  for (const [que, r] of [
    ["sin conexión", leerRevisionDelErp(null, null)],
    ["bridge sin la ruta (404)", leerRevisionDelErp(404, { error: "no existe" })],
    [
      "falla de SQL (502)",
      leerRevisionDelErp(502, {
        ok: false,
        error: { tipo: "sql", mensaje: "No se pudo hablar con el ERP" },
      }),
    ],
    [
      "sin escritura (503)",
      leerRevisionDelErp(503, {
        ok: false,
        error: { tipo: "sql", mensaje: "El bridge no tiene conexión de escritura al ERP" },
      }),
    ],
  ] as const)
    comprobar(
      `revisión: ${que} → sin respuesta y NO frena a ciegas`,
      r.estado === "sin-respuesta" && bloqueoPorRevisionDelErp(r, false) === null,
    );
  const deForma = leerRevisionDelErp(400, {
    ok: false,
    error: {
      tipo: "validacion",
      mensaje: "El pedido no tiene la forma que espera el punto de venta.",
    },
  });
  comprobar(
    "revisión: forma rota con la captura a medias → no suma otro motivo; completa → frena",
    bloqueoPorRevisionDelErp(deForma, true) === null &&
      bloqueoPorRevisionDelErp(deForma, false) !== null,
  );
  comprobar(
    "revisando → frena sólo ese instante (y nada si la captura va a medias)",
    bloqueoPorRevisionDelErp({ estado: "revisando" }, false) !== null &&
      bloqueoPorRevisionDelErp({ estado: "revisando" }, true) === null,
  );

  /* El comprobante: «Pedido levantado» sólo con folio del ERP. */
  const listo = comprobanteSegunEnvio("listo");
  comprobar(
    "comprobante con folio → «Pedido levantado», festeja, sin «Corregir»",
    listo.tono === "exito" && listo.titulo === "Pedido levantado" && !listo.corregir,
  );
  const rech = comprobanteSegunEnvio("fallo", "montos");
  comprobar(
    "comprobante con rechazo del ERP → «Pedido NO registrado…», sin festejo, «Sin folio», «Corregir pedido»",
    rech.tono === "fallo" &&
      rech.titulo === "Pedido NO registrado en el punto de venta" &&
      rech.sinFolio === "Sin folio" &&
      rech.corregir,
  );
  for (const f of ["esperando", "mandando", "en-cola"] as const) {
    const c = comprobanteSegunEnvio(f);
    comprobar(
      `comprobante «${f}» → no afirma que se levantó ni festeja`,
      c.tono === "espera" && !/levantado/i.test(c.titulo) && !c.corregir,
    );
  }
  const red = comprobanteSegunEnvio("fallo", null);
  const dudoso = comprobanteSegunEnvio("fallo", "dudoso");
  comprobar(
    "comprobante con falla de conexión o dudoso → no dice «levantado» y no ofrece corregir (pudo quedar)",
    red.tono === "fallo" && !red.corregir && dudoso.tono === "fallo" && !dudoso.corregir,
  );
}

console.log(fallas === 0 ? "\nCierre: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
