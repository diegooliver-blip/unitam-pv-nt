import {
  bordadosDeRenglon,
  calcularTotales,
  costoBordadoDe,
  cuentaComoBordado,
  ELECCION_INICIAL,
  type Encabezado,
  type Entrega,
  type Opciones,
  type Partida,
} from "@/lib/calculo";
import { bloqueos, bloqueosConPaso, revisarCierre } from "@/lib/cierre";
import { claveSinPosicion, logosSinPosicion } from "@/lib/logo-sin-posicion";
import { solicitudSinFirma } from "@/lib/pedido-solicitud";
import { partida } from "./fixture-pedido-pv";

/* EL LOGOTIPO ESTACIONADO EN 4.1 (2026-10-15, `logo-sin-posicion.ts`).
 *
 * El logotipo elegido en 4.1 se guarda en la primera posición del ERP con
 * `Eleccion.sinPosicion`. Si quien atiende sale del estudio sin decir dónde
 * va, la marca sigue en el pedido y:
 *  - el cierre BLOQUEA y manda a 4.2 «Dónde va»;
 *  - la solicitud que arma el pedido-pv (`solicitudSinFirma` → `armar.ts`)
 *    NO lo lleva;
 *  - los totales NO lo cobran.
 * Sin la marca, todo igual que antes. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const ESTACIONADA = "U4";
const OPC: Opciones = {
  surtirParcial: true,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: false,
};
const ENC: Encabezado = {
  cliente: "CLIENTE DE PRUEBA",
  clienteClave: "C000123",
  rfc: "",
  correo: "",
  telefono: "8331234567",
  ordenCompra: "",
  agente: "AGENTE PRUEBA",
  sucursal: "EJERCITO",
  lista: "MENUDEO",
  condicionPago: "CONTADO",
  tipoDocumento: "BO",
  montoApartado: 0,
  registrado: true,
  factura: false,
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
  fechaEntrega: "2026-12-24",
  fechaAceptada: true,
};

/** La partida del fixture (un logo ya puesto) más un SEGUNDO logotipo en
 *  `ESTACIONADA`, marcado o no. */
function conSegundo(marcado: boolean): Partida {
  const p = partida(false);
  return {
    ...p,
    renglones: p.renglones.map((r) => ({
      ...r,
      elecciones: {
        ...r.elecciones,
        [ESTACIONADA]: {
          ...ELECCION_INICIAL,
          logo: "LG-SEGUNDO",
          logoNombre: "SEGUNDO",
          tamano: "chico",
          tipo: "Bordado dry action",
          generado: true,
          ...(marcado ? { sinPosicion: true } : {}),
        },
      },
    })),
  };
}

function bordadosSolicitados(ps: Partida[]): string[] {
  const sol = solicitudSinFirma(
    {
      encabezado: ENC,
      opciones: OPC,
      partidas: ps,
      entrega: ENT,
      observaciones: "",
      pagos: [],
      totalMostrado: 0,
    },
    "llave-eval",
  );
  return sol.partidas.flatMap((p) => p.renglones.flatMap((r) => r.bordados.map((b) => b.posicion)));
}

const base = [partida(false)];
const marcado = [conSegundo(true)];
const elegido = [conSegundo(false)];

console.log("\nMarcado: no es bordado");
const e = marcado[0].renglones[0].elecciones[ESTACIONADA];
comprobar("cuentaComoBordado = false", !cuentaComoBordado(e));
comprobar(
  "claveSinPosicion lo encuentra",
  claveSinPosicion(marcado[0].renglones[0].elecciones) === ESTACIONADA,
);
comprobar(
  "bordadosDeRenglon no lo cuenta",
  bordadosDeRenglon(marcado[0].renglones[0]).length === 1,
);
comprobar("un aviso por partida, no por talla", logosSinPosicion(marcado).length === 1);
{
  /* El cajón vacío que abre el 4.1 (sin arte ni texto) no es un logotipo:
   * no se avisa ni frena el cierre (pedido sin bordado, e2e cobro/pago). */
  const vacio = partida(false);
  const conCajon = [
    {
      ...vacio,
      renglones: vacio.renglones.map((r) => ({
        ...r,
        elecciones: { ...r.elecciones, [ESTACIONADA]: { ...ELECCION_INICIAL, sinPosicion: true } },
      })),
    },
  ];
  comprobar(
    "el cajón vacío no cuenta como logotipo sin posición",
    logosSinPosicion(conCajon).length === 0,
  );
}

console.log("\nMarcado: el cierre BLOQUEA y manda a 4.2");
const tM = calcularTotales(marcado, OPC, "EJERCITO");
const puntos = revisarCierre(ENC, marcado, tM, ENT, null, true);
const p = bloqueos(puntos).find((x) => x.id.startsWith("sin-posicion"));
comprobar("revisarCierre bloquea", Boolean(p));
comprobar(
  "dice qué logotipo y dónde se arregla",
  Boolean(p?.detalle.includes("SEGUNDO") && p.detalle.includes("4.2 Dónde va")),
  p?.detalle,
);
const conPaso = bloqueosConPaso({
  encabezado: ENC,
  partidas: marcado,
  totales: tM,
  entrega: ENT,
  firma: "x",
  incluirLogo: true,
  pagos: [],
  aCobrar: 0,
});
comprobar(
  "bloqueosConPaso lo lleva (paso pedido)",
  conPaso.some((b) => b.paso === "pedido" && b.que.startsWith("Falta elegir dónde va el logotipo")),
);

console.log("\nMarcado: no viaja al pedido-pv ni se cobra");
comprobar(
  "la solicitud no lo lleva",
  !bordadosSolicitados(marcado).includes(ESTACIONADA),
  bordadosSolicitados(marcado).join(","),
);
comprobar(
  "la solicitud lleva el que sí tiene posición",
  bordadosSolicitados(marcado).includes("0803Y1"),
);
comprobar(
  "costo de bordado = sin el estacionado",
  costoBordadoDe(marcado[0]) === costoBordadoDe(base[0]),
);
comprobar(
  "total = sin el estacionado",
  tM.total === calcularTotales(base, OPC, "EJERCITO").total,
  `${tM.total} vs ${calcularTotales(base, OPC, "EJERCITO").total}`,
);

console.log("\nSin marca: todo igual que antes");
const tE = calcularTotales(elegido, OPC, "EJERCITO");
comprobar(
  "cuenta como bordado",
  cuentaComoBordado(elegido[0].renglones[0].elecciones[ESTACIONADA]),
);
comprobar("viaja en la solicitud", bordadosSolicitados(elegido).includes(ESTACIONADA));
comprobar("se cobra", costoBordadoDe(elegido[0]) > costoBordadoDe(base[0]));
comprobar(
  "el cierre no habla de posición",
  !revisarCierre(ENC, elegido, tE, ENT, null, true).some((x) => x.id.startsWith("sin-posicion")),
);
comprobar("sin estacionados", logosSinPosicion(elegido).length === 0);

/* v46 (1-dic): «Usar todos» estaciona cada logotipo nuevo en cada prenda. Si
 * ya está PUESTO en otra prenda, aquí no va y el cierre no frena; si no está
 * puesto en ninguna, sí falta. Y su nombre nunca es la imagen cruda. */
console.log("\nLogotipo puesto en otra prenda (v46)");
{
  const otra = (marcado: boolean): Partida => ({
    ...conSegundo(marcado),
    id: marcado ? "estacionada" : "puesta",
  });
  const ambos = [otra(true), otra(false)];
  comprobar(
    "estacionado aquí y puesto en otra prenda: no falta",
    logosSinPosicion(ambos).length === 0,
    JSON.stringify(logosSinPosicion(ambos)),
  );
  comprobar(
    "estacionado en la única prenda: sí falta",
    logosSinPosicion([otra(true)]).length === 1,
  );
  const crudo: Partida = {
    ...conSegundo(true),
    renglones: conSegundo(true).renglones.map((r) => ({
      ...r,
      elecciones: {
        ...r.elecciones,
        [ESTACIONADA]: {
          ...r.elecciones[ESTACIONADA]!,
          logo: "ARTE-CLIENTE",
          logoNombre: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB",
          arteDelCliente: true,
        },
      },
    })),
  };
  const nombre = logosSinPosicion([crudo])[0]?.nombre ?? "";
  comprobar("el nombre nunca es la imagen cruda", !/data:|base64/.test(nombre), nombre);
}

/* v53 (Diego, 2026-12-03): «+ Texto» del estudio ya no pregunta posición; el
 * texto nace estacionado, va a la bandeja y se arrastra. Estacionado no se
 * cobra ni viaja, y el cierre dice que falta el TEXTO. */
console.log("\nTexto estacionado (v53)");
{
  const conTexto = (texto: string, marcado: boolean): Partida => {
    const p = partida(false);
    return {
      ...p,
      renglones: p.renglones.map((r) => ({
        ...r,
        elecciones: {
          ...r.elecciones,
          [ESTACIONADA]: {
            ...ELECCION_INICIAL,
            modo: "texto",
            texto: { ...ELECCION_INICIAL.texto, texto },
            ...(marcado ? { sinPosicion: true } : {}),
          },
        },
      })),
    };
  };
  const t = [conTexto("JUAN PEREZ", true)];
  const e0 = t[0].renglones[0].elecciones[ESTACIONADA];
  comprobar("texto estacionado: cuentaComoBordado = false", !cuentaComoBordado(e0));
  comprobar(
    "texto estacionado: no viaja en la solicitud",
    !bordadosSolicitados(t).includes(ESTACIONADA),
  );
  comprobar(
    "texto estacionado: no se cobra",
    costoBordadoDe(t[0]) === costoBordadoDe(base[0]),
    `${costoBordadoDe(t[0])} vs ${costoBordadoDe(base[0])}`,
  );
  const l = logosSinPosicion(t);
  comprobar(
    "texto estacionado: falta, como texto",
    l.length === 1 && l[0]!.tipo === "texto",
    JSON.stringify(l),
  );
  const motivos = revisarCierre(ENC, t, calcularTotales(t, OPC, "EJERCITO"), ENT, null, true)
    .filter((x) => x.id.startsWith("sin-posicion"))
    .map((x) => x.detalle ?? "");
  comprobar(
    "el cierre dice «Falta elegir dónde va el texto «JUAN PEREZ»»",
    motivos.some((m) => m.startsWith("Falta elegir dónde va el texto «JUAN PEREZ»")),
    JSON.stringify(motivos),
  );
  comprobar(
    "texto estacionado VACÍO: no frena (no hay nada que colocar)",
    logosSinPosicion([conTexto("", true)]).length === 0,
  );
  comprobar(
    "texto ya puesto: no falta",
    logosSinPosicion([conTexto("JUAN PEREZ", false)]).length === 0,
  );
}

console.log(fallas ? `\n${fallas} falla(s)` : "\nTodo en orden");
process.exit(fallas ? 1 : 0);
