import { anticipoDe } from "@/lib/anticipo";
import { TEXTO_INICIAL } from "@/lib/bordado";
import {
  calcularTotales,
  ELECCION_INICIAL,
  type Entrega,
  type Opciones,
  type Partida,
  type RenglonTalla,
} from "@/lib/calculo";
import { armarSolicitud } from "@/lib/pedido-solicitud";
import { precioOficialDe } from "@/lib/precio-de-partida";
import { SolicitudLevantarPedido } from "@/server/pedidos/contrato";
import { repositoriosEnMemoria } from "@/server/pedidos/repositorio";
import { levantarCon } from "@/server/pedidos/servicio";

/* INTEGRACIÓN · EL JSON COMPLETO DE `Usp_InsPedidoPv` (armar.ts): pedido
 * sintético levantado por el servidor → JSON válido contra el Zod, pendientes
 * esperados y sumas. Fixture de reglas-pedido-pv-partidas:
 * PARTIDAS DE `Usp_InsPedidoPv` (pvpedmod + pvPedKitLog + pvpeddigit), armadas
 * desde lo que guardó el servidor por el mismo camino que reglas-erp-pedido-nt:
 * BAISTCBA6830U en tallas 40 (16), 44 (3) y 46 (10), un logo en 0803Y1 (arriba de la bolsa izquierda; PT_BATA en
 * pvuPosicionPrenda). Hasta el 2026-10-20 decía 0803ÑB, que es de CHAMARRA:
 * el mismo error de PB 10572 que ahora se frena (`claveDeOtraPrenda`). */

function comprobar(que: string, ok: boolean, detalle = "") {
  if (!ok) throw new Error(`fixture: ${que} ${detalle}`);
}

export const MODELO = "BAISTCBA6830U";
const POS = "0803Y1";
const OPCIONES: Opciones = {
  surtirParcial: true,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: false,
};
const ENTREGA: Entrega = {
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

/** Un texto bordado opcional junto al logo (reglas-textos-erp). */
export type TextoDeFixture = {
  pos: string;
  texto: string;
  hiloClave: string;
  tipoLetra: string;
  /** Un nombre distinto por pieza (bordado.ts `nombresPorPieza`): la lista
   *  completa, como la guarda la pantalla en cada talla de la partida. */
  nombresPorPieza?: { textos: string[]; talla: string; cantidad: number }[];
  /** La clave elegida del texto (texto-reparto.ts, 2026-11-23). */
  clave?: "LG006A" | "LG007A";
  /** D3: lado y separación respecto al logotipo (texto-separacion.ts). */
  lado?: "arriba" | "abajo";
  separacionCm?: number;
};

function renglon(
  talla: string,
  cantidad: number,
  arteNuevo: boolean,
  textoS?: TextoDeFixture | TextoDeFixture[],
): RenglonTalla {
  const textos = textoS == null ? [] : Array.isArray(textoS) ? textoS : [textoS];
  return {
    sku: `${MODELO}-${talla}`,
    talla,
    cantidad,
    precio: precioOficialDe(MODELO, talla, "MENUDEO"),
    manga: "Original",
    recorte: false,
    elecciones: {
      [POS]: {
        ...ELECCION_INICIAL,
        logo: arteNuevo ? "ARTE-CLIENTE" : "LG-PRUEBA",
        logoNombre: arteNuevo ? "data:image/png;base64,iVBORw0KGgo=" : "LOGO DE PRUEBA",
        arteDelCliente: arteNuevo,
        tamano: "chico",
        tipo: "Bordado dry action",
        texto: { ...TEXTO_INICIAL },
        generado: true,
      },
      ...Object.fromEntries(
        textos.map((texto) => [
          texto.pos,
          {
            ...ELECCION_INICIAL,
            modo: "texto" as const,
            texto: {
              ...TEXTO_INICIAL,
              texto: texto.texto,
              hiloClave: texto.hiloClave,
              tipoLetra: texto.tipoLetra,
              ...(texto.nombresPorPieza ? { nombresPorPieza: texto.nombresPorPieza } : {}),
              ...(texto.clave ? { clave: texto.clave } : {}),
              ...(texto.lado ? { lado: texto.lado } : {}),
              ...(texto.separacionCm != null ? { separacionCm: texto.separacionCm } : {}),
            },
            generado: true,
          },
        ]),
      ),
    },
  };
}

export function partida(
  arteNuevo: boolean,
  express = false,
  texto?: TextoDeFixture | TextoDeFixture[],
): Partida {
  return {
    id: "par1",
    grupo: "par1",
    modelo: MODELO,
    descripcion: "PRENDA REAL",
    color: "",
    genero: "",
    material: "",
    mangaBase: "",
    lista: "MENUDEO",
    mc: false,
    express,
    costoCintas: 0,
    renglones: [
      renglon("40", 16, arteNuevo, texto),
      renglon("44", 3, arteNuevo, texto),
      renglon("46", 10, arteNuevo, texto),
    ],
  };
}

export async function registroDe(
  arteNuevo: boolean,
  express = false,
  texto?: TextoDeFixture | TextoDeFixture[],
) {
  const enc = {
    cliente: "CLIENTE DE PRUEBA",
    clienteClave: "C000123",
    rfc: "",
    correo: "",
    telefono: "8331234567",
    ordenCompra: "OC-77",
    agente: "AGENTE PRUEBA",
    sucursal: "EJERCITO",
    lista: "MENUDEO" as const,
    condicionPago: "CONTADO",
    tipoDocumento: "BO",
    montoApartado: 0,
    registrado: true,
    factura: false,
    regimenFiscal: "",
    usoCfdi: "",
    tipoPersona: "",
  };
  const partidas = [partida(arteNuevo, express, texto)];
  const tablet = calcularTotales(partidas, OPCIONES, enc.sucursal);
  const HEX = (c: string) => c.repeat(64);
  const sol = SolicitudLevantarPedido.parse(
    await armarSolicitud(
      {
        encabezado: enc,
        opciones: OPCIONES,
        partidas,
        entrega: ENTREGA,
        observaciones: "",
        pagos: [
          {
            id: "p0",
            clave: "EF",
            importe: anticipoDe(tablet.total).montoMinimo,
            referencia: "",
            autorizacion: "",
          },
        ],
        firma: "data:image/png;base64,iVBORw0KGgo=",
        evidencia: {
          folioProvisional: "EV000000000000001",
          sha256Preview: "SIN_SIMULADOR",
          sha256Posicion: HEX("a"),
          sha256Params: HEX("b"),
          params: "{}",
          payload: "{}",
          timestampCliente: "2026-09-27T12:00:00.000Z",
          hashCortoPosicion: "aaaaaaaa",
          hashCortoParams: "bbbbbbbb",
          avisos: [],
        },
        consentimiento: {
          texto: "Acepto el diseño.",
          version: "v1",
          aceptadoEn: "2026-09-27T11:59:00.000Z",
        },
        totalMostrado: tablet.total,
      },
      crypto.randomUUID(),
    ),
  );
  const repos = repositoriosEnMemoria();
  const res = await levantarCon(sol, repos, {
    requestId: "req",
    usuarioId: null,
    ahora: new Date("2026-09-27T12:00:00Z"),
  });
  comprobar(
    "el servidor levantó el pedido",
    res.ok === true,
    res.ok ? "" : JSON.stringify(res).slice(0, 400),
  );
  return (await repos.pedidos.porLlave(sol.llaveIdempotencia))!;
}
