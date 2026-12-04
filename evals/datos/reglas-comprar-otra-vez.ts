import { irisDeCveColor } from "@/lib/catalogo-hilos";
import { readFileSync } from "node:fs";
import {
  AVISO_PROPIEDAD_DEL_CLIENTE,
  comprarOtraVez,
  esPropiedadDelCliente,
  modelosFueraDelCatalogo,
  observacionesAlCopiar,
  renglonDelErp,
  tamanoDeClave,
} from "@/lib/comprar-otra-vez";
import { OBSERVACIONES_DEFAULT, type Partida } from "@/lib/calculo";
import { conModeloNuevo, problemasDeLaPartida } from "@/lib/edicion-pedido";
import { PRENDAS, precioPrenda } from "@/lib/catalogo-oficial";
import { PedidoDelErp, type ArticuloDelErp, type TallaDelErp } from "@/lib/erp/contrato-bridge";
import { precioOficialDe } from "@/lib/precio-de-partida";
import { edicionDelLogo, conRecodificacionPorCambio } from "@/lib/erp/recodificacion-por-cambio";
import { recodificacionesDelPedido } from "@/lib/erp/recodificacion";
import { EsquemaBordado } from "@/server/pedidos/contrato";
import { partidasDelServidor } from "@/server/pedidos/calcular";
import type { PartidaSolicitada } from "@/server/pedidos/contrato";
import { adaptarPedido, resumirPedido } from "../../bridge/historial";
import { validarValores } from "../../bridge/sql";
import { revisarSoloLectura } from "../../bridge/guarda";
import {
  crearServicio,
  folioDelErp,
  SQL_PAQUETE_Y_OBSERVACIONES,
  sqlObservacionesDeLogos,
} from "../../bridge/servicio";
import { EjecutorSimulado } from "../../bridge/simulado";
import { crearConsultorSimulado, revisarConsulta } from "../../bridge/consultar-catalogo";
import type { Fila } from "../../bridge/adaptadores";

/* «COMPRAR OTRA VEZ» (Diego, 2026-10-06) · reglas de la copia de un pedido
 * del ERP al carrito de hoy. Corre: npx tsx evals/datos/reglas-comprar-otra-vez.ts */

let fallas = 0;
function comprobar(nombre: string, ok: boolean) {
  console.log(`${ok ? "  ok " : "  XX "} ${nombre}`);
  if (!ok) fallas++;
}

const fx = JSON.parse(
  readFileSync(new URL("../../bridge/fixtures/spu_Pedidos_Sel.json", import.meta.url), "utf8"),
) as { porFolio: Record<string, Fila[][]> };

console.log("\nEl adaptador del bridge");
const det = adaptarPedido(fx.porFolio["000000000000012"]!);
comprobar("lee el pedido", det !== null);
const pedido = PedidoDelErp.parse(det);
const json = JSON.stringify(pedido);
comprobar("no copia el RFC", !json.includes("XAXX010101000"));
comprobar("no copia la dirección", !json.includes("CALLE DE EJEMPLO"));
comprobar("no copia el nombre del cliente", !json.includes("CLIENTE DE PRUEBA UNO"));
comprobar(
  "amarra el texto a la partida por pvPedNomMod.kit",
  pedido.partidas[0]!.textos.length === 1,
);
const res = resumirPedido(pedido);
comprobar("piezas cuenta sólo prendas (no la digitalización)", res.piezas === 2);
comprobar("modelos para miniaturas", res.modelos.join() === "CACSPMLB5502C");

console.log("\nLa guarda y la firma");
comprobar(
  "Spu_Pedidos_Lkp acepta @TextoBusqueda NULL",
  (() => {
    try {
      validarValores("Spu_Pedidos_Lkp", { TextoBusqueda: null, Cliente: "X", Usuario: "Y" });
      return true;
    } catch {
      return false;
    }
  })(),
);
comprobar(
  "pero no un NULL en @Cliente",
  (() => {
    try {
      validarValores("Spu_Pedidos_Lkp", { TextoBusqueda: null, Cliente: null, Usuario: "Y" });
      return false;
    } catch {
      return true;
    }
  })(),
);
comprobar(
  "la guarda sigue rechazando un SP que escribe",
  !revisarSoloLectura("CREATE PROC x AS UPDATE pvpedidos SET total = 0").ok,
);

console.log("\nLa copia al carrito");
const prenda = PRENDAS.find((p) => p.cotizable && p.tallas.length > 0)!;
const talla = prenda.tallas[0]!;
const sintetico: PedidoDelErp = {
  serie: "PB",
  folio: "1",
  sucursal: "PRUEBAS",
  fecha: "2026-01-01T00:00:00.000Z",
  total: 1,
  status: "J",
  estatus: "",
  partidas: [
    {
      numPart: "001",
      clave: prenda.sku,
      descripcion: prenda.descripcion,
      talla,
      cantidad: 3,
      lista: "DISTRIBUID",
      clase: "PT_CAMISA",
      logos: [
        {
          logo: "LN1",
          descripcion: "LOGO",
          posicion: "ZZ",
          linea: "99",
          sublinea: "99",
          descripcionPosicion: "INEXISTENTE",
          claveTamano: "LG001A",
          cantidad: 3,
          conNombre: false,
        },
      ],
      textos: [],
    },
    {
      numPart: "002",
      clave: "ZZDESCONTI01U",
      descripcion: "X",
      talla: "M",
      cantidad: 1,
      lista: "MENUDEO",
      clase: "PT_PLAYERA",
      logos: [],
      textos: [],
    },
    {
      numPart: "003",
      clave: "DIGITALIZACIO",
      descripcion: "DIG",
      talla: "N",
      cantidad: 1,
      lista: "MENUDEO",
      clase: "PT_CONCEPT",
      logos: [],
      textos: [],
    },
  ],
};
const copia = comprarOtraVez(sintetico, "MENUDEO");
const r0 = copia.partidas[0]?.renglones[0];
comprobar("copia la prenda que existe", copia.partidas.length === 1 && r0?.cantidad === 3);
comprobar(
  "precio de HOY en la lista de hoy, no el del pedido viejo",
  r0?.precio === precioPrenda(prenda.sku, talla, "MENUDEO") &&
    copia.partidas[0]?.lista === "MENUDEO",
);
comprobar(
  "fuera del catálogo y sin respuesta del ERP → no entra, y NO se dice «descontinuado»",
  copia.avisos.some(
    (a) =>
      a.motivo.includes("ZZDESCONTI01U") &&
      a.motivo.includes("ERP no respondió") &&
      !a.motivo.includes("descontinuado"),
  ),
);
comprobar(
  "posición que ya no existe → aviso, sin elección",
  copia.avisos.some((a) => a.motivo.includes("ya no existe")) &&
    Object.keys(r0?.elecciones ?? {}).length === 0,
);
comprobar(
  "los servicios no se copian ni avisan",
  !copia.avisos.some((a) => a.renglon.startsWith("DIG")),
);
comprobar("LG001A es chico", tamanoDeClave("LG001A")?.tamano === "chico");
comprobar("clave de tamaño desconocida → null", tamanoDeClave("LGXXXX") === null);
const nunca = copia.partidas.every((p) =>
  p.renglones.every((r) => Object.values(r.elecciones).every((e) => e.generado === false)),
);
comprobar("NUNCA marca generado (6 toques intocables)", nunca);

/* ── Fuera del catálogo de la plataforma: el ERP decide (fix 2026-10-06) ──
 * Bug de Diego: N-106904 (CACSPMLB5502C) se rechazaba como «descontinuado» y
 * está VIGENTE en el ERP. Formas tomadas de /erp/articulo en vivo. */
console.log("\nModelo fuera del catálogo: lo dice el ERP");
const tallaErp = (talla: string, o: Partial<TallaDelErp>): TallaDelErp => ({
  sku: `X${talla}`,
  talla,
  tienda: 0,
  almacen: 0,
  precios: { MENUDEO: 531.9, DISTRIBUIDOR: 437.93 },
  descontinuada: false,
  tipo: 1,
  traspasos: 0,
  validaExistencia: false,
  ...o,
});
const articulo = (sku: string, tallas: TallaDelErp[]): ArticuloDelErp => ({
  sku,
  sucursal: "NORTE",
  tallas,
  consultado: "2026-10-06T00:00:00.000Z",
});
const partidaDe = (clave: string, talla: string, cantidad: number) => ({
  numPart: "001",
  clave,
  descripcion: "CAMISA DEL PEDIDO VIEJO",
  talla,
  cantidad,
  lista: "MENUDEO",
  clase: "PT_CAMISA",
  logos: [],
  textos: [],
});
// 2026-10-10 · CACSPMLB5502C entró al catálogo con las fotos de Drive; el ejemplo es otro.
const vigente = "CACSPMLB5547C";
const desc = "CACSML0A2273C";
comprobar(
  "precondición: ninguno de los dos está en el catálogo",
  !PRENDAS.some((p) => p.sku === vigente || p.sku === desc),
);
const pedidoErp: PedidoDelErp = {
  ...sintetico,
  partidas: [partidaDe(vigente, "36", 2), partidaDe(desc, "32", 1), partidaDe(desc, "34", 5)],
};
comprobar(
  "modelosFueraDelCatalogo pide los dos al ERP",
  modelosFueraDelCatalogo(pedidoErp).sort().join() === [desc, vigente].sort().join(),
);
const articulos = new Map<string, ArticuloDelErp | null>([
  [vigente, articulo(vigente, [tallaErp("36", { tienda: 4, almacen: 469 })])],
  [
    desc,
    articulo(desc, [
      tallaErp("32", { descontinuada: true, tipo: 2 }),
      tallaErp("34", { descontinuada: true, tipo: 2, tienda: 1, almacen: 0, traspasos: 1 }),
    ]),
  ],
]);
const delErp = comprarOtraVez(pedidoErp, "MENUDEO", articulos);
const pVig = delErp.partidas.find((p) => p.modelo === vigente);
const rVig = pVig?.renglones[0];
comprobar(
  "vigente fuera de catálogo → entra (talla 36, 2 pzs, descripción del pedido viejo)",
  rVig?.talla === "36" && rVig.cantidad === 2 && pVig?.descripcion === "CAMISA DEL PEDIDO VIEJO",
);
comprobar(
  "…con aviso «no está en el catálogo de la plataforma; se tomó del ERP»",
  delErp.avisos.some(
    (a) => a.nivel === "info" && a.motivo.includes("se tomó del ERP") && a.motivo.includes(vigente),
  ),
);
comprobar(
  "…con el precio que cobra el SERVIDOR (Lista OFICIAL por prefijo de 10), no el del cliente",
  rVig?.precio === precioOficialDe(vigente, "36", "MENUDEO") &&
    rVig?.precio === 531.9 &&
    partidasDelServidor([
      {
        id: "x",
        modelo: vigente,
        descripcion: "",
        color: "",
        lista: "MENUDEO",
        mc: false,
        express: false,
        renglones: [
          { sku: `${vigente}-36`, talla: "36", cantidad: 2, manga: "Original", bordados: [] },
        ],
      } as unknown as PartidaSolicitada,
    ])[0]!.renglones[0]!.precio === rVig?.precio,
);
comprobar(
  "descontinuado sin existencia → no entra: «el ERP no permite venderlo»",
  !delErp.partidas.some((p) => p.renglones.some((r) => r.sku === `${desc}-32`)) &&
    delErp.avisos.some(
      (a) =>
        a.nivel === "fuera" &&
        a.motivo.includes("descontinuado en el ERP y sin existencia: el ERP no permite venderlo"),
    ),
);
const r34 = delErp.partidas.flatMap((p) => p.renglones).find((r) => r.sku === `${desc}-34`);
comprobar(
  "descontinuado con existencia parcial → topado a tienda+almacén+traspasos (2 de 5)",
  r34?.cantidad === 2 &&
    delErp.avisos.some((a) =>
      a.motivo.includes("descontinuado en el ERP: se agregaron 2 de 5 por existencia"),
    ),
);
comprobar(
  "talla que el ERP no tiene → no entra",
  !renglonDelErp(vigente, "99", 1, "", articulos.get(vigente), "MENUDEO").ok,
);
const sinOficial = renglonDelErp(
  "ZZSINPRECIO1U",
  "36",
  1,
  "",
  articulo("ZZSINPRECIO1U", [tallaErp("36", { tienda: 3 })]),
  "MENUDEO",
);
comprobar(
  "sin Lista OFICIAL → entra en $0 (el cierre lo frena) con «precio del ERP pendiente de confirmar»",
  sinOficial.ok &&
    sinOficial.precio === 0 &&
    sinOficial.avisos.some((m) => m.includes("precio del ERP pendiente de confirmar")),
);

/* LG006A/LG007A son TEXTO bordado, no tamaño de logotipo (N-106904 real:
 * logo LG006A en 08 07 4M «BORDAR TEXTO LADO IZQUIERDO ARRIBA DE LA ETIQUETA»). */
console.log("\nTexto bordado (LG006A/LG007A)");
const conTexto: PedidoDelErp = {
  ...sintetico,
  partidas: [
    {
      ...partidaDe(vigente, "36", 1),
      logos: [
        {
          logo: "LG006A",
          descripcion: "1 BORDADO TEXTO",
          posicion: "4M",
          linea: "08",
          sublinea: "07",
          descripcionPosicion: "BORDAR TEXTO LADO IZQUIERDO ARRIBA DE LA ETIQUETA",
          claveTamano: "LG006A",
          cantidad: 1,
          conNombre: true,
        },
      ],
      textos: [
        {
          renglones: [
            { texto: "RENGLON UNO", letra: "14", color: "05" },
            { texto: "RENGLON DOS", letra: "12", color: "07" },
          ],
        },
      ],
    },
  ],
};
const copiaTexto = comprarOtraVez(conTexto, "MENUDEO", articulos);
const eTexto = copiaTexto.partidas[0]?.renglones[0]?.elecciones["08074M"];
comprobar(
  "LG006A entra como elección modo texto, sin logotipo",
  eTexto?.modo === "texto" && eTexto.logo === "",
);
comprobar(
  "con sus renglones, letra y color por renglón (cve_color del ERP → IRIS: 05 = 1152)",
  eTexto?.texto.texto === "RENGLON UNO\nRENGLON DOS" &&
    eTexto.texto.tipoLetra === "14" &&
    eTexto.texto.hiloClave === "1152" &&
    eTexto.texto.porRenglon?.[1]?.tipoLetra === "12" &&
    eTexto.texto.porRenglon?.[1]?.hiloClave === (irisDeCveColor("07") ?? "07"),
);
comprobar("el texto tampoco se marca generado", eTexto?.generado === false);
comprobar(
  "ya no avisa «el tamaño LG006A no está en el catálogo»",
  !copiaTexto.avisos.some((a) => a.motivo.includes("LG006A")),
);

console.log("\nLogotipo por su LN… sin servicios copiados, nombres por pieza y manga corta");
const logoLn = {
  logo: "LN900",
  descripcion: "LOGO EMPRESA",
  posicion: "4M",
  linea: "08",
  sublinea: "07",
  descripcionPosicion: "PECHO IZQUIERDO",
  claveTamano: "LG001A",
  cantidad: 3,
  conNombre: true,
};
const conNombres: PedidoDelErp = {
  ...sintetico,
  serie: "PB",
  folio: "510",
  partidas: [
    {
      ...partidaDe(vigente, "36", 3),
      descripcion: "CAMISA MANGA LARGA",
      logos: [logoLn],
      piezasMangaCorta: 1,
      textos: [
        { cantidad: 1, mangaCorta: true, renglones: [{ texto: "ANA", letra: "14", color: "05" }] },
        { cantidad: 2, renglones: [{ texto: "LUIS", letra: "14", color: "05" }] },
      ],
    },
  ],
};
const copiaNombres = comprarOtraVez(conNombres, "MENUDEO", articulos);
const rens = copiaNombres.partidas.flatMap((p) => p.renglones);
const eLn = rens[0]?.elecciones["08074M"];
comprobar(
  "el logotipo se copia por su LN… con la marca de la compra (medida fija)",
  eLn?.logo === "LN900" && eLn.recodificar?.deCompra?.folio === "510",
);
comprobar("…sin medida inventada ni fijada", eLn?.arte === undefined);
comprobar(
  "…y nunca generado",
  rens.every((r) => Object.values(r.elecciones).every((e) => e.generado === false)),
);
comprobar(
  "nombres por pieza: un renglón por nombre con su cantidad (no repite el primero)",
  rens.length === 2 &&
    rens.some((r) => r.cantidad === 1 && r.elecciones["08074M"]?.texto.texto === "ANA") &&
    rens.some((r) => r.cantidad === 2 && r.elecciones["08074M"]?.texto.texto === "LUIS"),
);
comprobar(
  "manga corta: la pieza de ANA va «Corta» con recorte; las de LUIS no",
  rens.find((r) => r.elecciones["08074M"]?.texto.texto === "ANA")?.recorte === true &&
    rens.find((r) => r.elecciones["08074M"]?.texto.texto === "LUIS")?.recorte === false,
);
const sinCuenta = comprarOtraVez(
  {
    ...conNombres,
    partidas: [
      {
        ...conNombres.partidas[0]!,
        cantidad: 5,
        textos: [
          { renglones: [{ texto: "ANA", letra: "14", color: "05" }] },
          { renglones: [{ texto: "LUIS", letra: "14", color: "05" }] },
        ],
      },
    ],
  },
  "MENUDEO",
  articulos,
);
comprobar(
  "nombres sin cantidad por pieza: no se copian y se avisa como «no se pudo copiar»",
  sinCuenta.partidas
    .flatMap((p) => p.renglones)
    .every((r) => !r.elecciones["08074M"]?.texto.texto) &&
    sinCuenta.avisos.some((a) => a.nivel === "fuera" && a.motivo.includes("captúralos")),
);

console.log("\nUn nombre en dos partidas (pvPedNomMod agrupa por partida)");
const dos = adaptarPedido([
  [
    {
      serie: "PB",
      folio: "1",
      cve_sucursal: "S",
      fechagen: "2026-01-01",
      total: 1,
      status: "A",
      Estatus: "",
    },
  ],
  [{ num_part: "0001", nombre: "JUAN PEREZ", cve_letran: "14", cve_colorn: "05" }],
  [
    { num_part: "001", clave: "A", talla: "M", cantidad: 1, clase: "PT_CAMISA" },
    { num_part: "002", clave: "B", talla: "M", cantidad: 1, clase: "PT_CHAMARRA" },
  ],
  [
    { num_part: "0001", kit: "001", Cantidad: 1, mc: "S" },
    { num_part: "0001", kit: "002", Cantidad: 1, mc: "N" },
  ],
  [],
] as Fila[][]);
comprobar(
  "el nombre llega a las DOS partidas, no sólo a la última",
  dos?.partidas[0]?.textos.length === 1 && dos?.partidas[1]?.textos.length === 1,
);
comprobar(
  "con su cantidad y su manga corta por partida",
  dos?.partidas[0]?.textos[0]?.cantidad === 1 &&
    dos?.partidas[0]?.textos[0]?.mangaCorta === true &&
    dos?.partidas[0]?.piezasMangaCorta === 1 &&
    dos?.partidas[1]?.piezasMangaCorta === 0,
);
/* Diego, 2026-11-12: el logotipo copiado entra como RECODIFICACIÓN de la
 * compra anterior, con tamaño, medida y técnica fijos (hallazgos 4 y 16: la
 * copia no lo marcaba y el candado nunca se activaba en el flujo real). */
console.log("\nLogotipo copiado = recodificación con medida fija (2026-11-12)");
const conLogo: PedidoDelErp = {
  ...sintetico,
  serie: "PB",
  folio: "10626",
  sucursal: "NORTE",
  partidas: [
    {
      ...partidaDe(vigente, "36", 1),
      logos: [
        {
          logo: "LN04512",
          descripcion: "LOGO DE PRUEBA",
          posicion: "4M",
          linea: "08",
          sublinea: "07",
          descripcionPosicion: "LADO IZQUIERDO",
          claveTamano: "LG001A",
          cantidad: 1,
          conNombre: false,
        },
      ],
      textos: [],
    },
  ],
};
const copiaLogo = comprarOtraVez(conLogo, "MENUDEO", articulos);
const eLogo = copiaLogo.partidas[0]?.renglones[0]?.elecciones["08074M"];
comprobar("el logotipo entra con su clave", eLogo?.logo === "LN04512");
comprobar(
  "la copia marca recodificar.deCompra con serie y folio de la compra",
  eLogo?.recodificar?.deCompra?.serie === "PB" &&
    String(eLogo.recodificar.deCompra.folio) === "10626" &&
    eLogo.recodificar.cveLogo === "LN04512" &&
    eLogo.recodificar.deSucursal === "NORTE" &&
    eLogo.recodificar.impreso === false,
);
const ed = eLogo ? edicionDelLogo(eLogo) : null;
comprobar(
  "tamaño y técnica fijos, hilos sí, con el motivo «Viene de la compra PB-10626»",
  ed?.tamano === false &&
    ed.tecnica === false &&
    ed.hilos === true &&
    ed.motivo.includes("PB-10626") &&
    ed.motivo.includes("medida del original pendiente"),
);
comprobar("sin medida inventada (el ERP no la trae)", eLogo?.arte === undefined);
comprobar("el logotipo copiado tampoco se marca generado", eLogo?.generado === false);
comprobar(
  "nunca se vuelve «recodificación por cambio»",
  eLogo ? conRecodificacionPorCambio(eLogo, false).recodificar?.porCambio === undefined : false,
);
comprobar(
  "no se cobra recodificación por copiar (§2026-10-06): sólo fija la medida",
  recodificacionesDelPedido(copiaLogo.partidas).length === 0,
);
comprobar(
  "el contrato del servidor acepta recodificar.deCompra",
  EsquemaBordado.shape.recodificar.safeParse(eLogo?.recodificar).success,
);

console.log("\nEl detalle del bridge trae FAST y observaciones (2026-11-13, PB 10651)");
{
  comprobar("folio corto «12» → «000000000000012»", folioDelErp("12") === "000000000000012");
  comprobar("folio ya completo queda igual", folioDelErp("000000000010651") === "000000000010651");
  comprobar("folio con letras queda igual", folioDelErp("A12") === "A12");
  comprobar(
    "las dos lecturas pasan la guarda del consultor (SELECT con TOP, sin escritura)",
    (() => {
      try {
        revisarConsulta({
          nombre: "a",
          texto: SQL_PAQUETE_Y_OBSERVACIONES,
          parametros: [],
          timeoutMs: 1,
        });
        revisarConsulta({
          nombre: "b",
          texto: sqlObservacionesDeLogos(3),
          parametros: [],
          timeoutMs: 1,
        });
        return true;
      } catch {
        return false;
      }
    })(),
  );
  comprobar(
    "de pvpedobserv sólo se lee la columna observaciones (nada de domicilio)",
    !/dir_entrega|codigo_postal|DDireccion|tel/i.test(SQL_PAQUETE_Y_OBSERVACIONES) &&
      sqlObservacionesDeLogos(2).includes("@l0, @l1"),
  );
  const OBS =
    "Una vez facturado…\r\n\r\nTaller BAISTCBA6830U 0803Y1 (AC148): centrado\r\n    hilo dorado";
  const consultor = crearConsultorSimulado({
    pedido_paquete_observaciones: [
      {
        paquete: "S ",
        observaciones: OBS,
        dir_entrega: "CALLE DE EJEMPLO",
        _param: { suc: "PRUEBAS", serie: "PB", folio: "000000000000012" },
      },
    ],
    pedido_logo_observaciones: [
      {
        logo: "AC148 ",
        observaciones: "--#-- Pecho: arriba de la bolsa CAPTURADO: PVIA ",
        _param: { l0: "AC148" },
      },
    ],
  });
  const svc = crearServicio({
    ejecutor: new EjecutorSimulado(),
    simulado: true,
    dirSnapshot: "",
    consultor,
  });
  const r = await svc.pedido("pb", "12");
  const d = (r.cuerpo as { datos?: PedidoDelErp }).datos;
  comprobar(
    "folio corto: 200 con el pedido de folio de 15",
    r.status === 200 && d?.folio === "000000000000012",
  );
  comprobar("trae paquete = 'S' (pvpedidos.paquete, FAST)", d?.paquete === "S");
  comprobar("trae las observaciones del pedido (pvpedobserv)", d?.observaciones === OBS);
  comprobar(
    "trae la observación del logotipo (pvlogoobserv)",
    d?.observacionesDeLogos?.length === 1 &&
      d.observacionesDeLogos[0]!.logo === "AC148" &&
      d.observacionesDeLogos[0]!.observaciones.includes("Pecho"),
  );
  comprobar(
    "no copia el domicilio de pvpedobserv",
    !JSON.stringify(r.cuerpo).includes("CALLE DE EJEMPLO"),
  );
  comprobar(
    "el contrato acepta el detalle con los campos nuevos",
    PedidoDelErp.safeParse(d).success,
  );
  const sinLectura = crearServicio({
    ejecutor: new EjecutorSimulado(),
    simulado: true,
    dirSnapshot: "",
    consultor: async () => {
      throw new Error("sin red");
    },
  });
  const r2 = await sinLectura.pedido("PB", "000000000000012");
  const d2 = (r2.cuerpo as { datos?: PedidoDelErp }).datos;
  comprobar(
    "si la lectura falla, el detalle sale sin paquete (no se supone 'N')",
    r2.status === 200 && d2 !== undefined && !("paquete" in d2),
  );
}

/* ── Bitácora de los ingenieros, 2026-12-04 (PB10451 de PRUEBAS: BLUSASPROPCLI
 * ST, PAVSSP0B0642D 26 y CHAMARPROPCLI ST; formas leídas de pvpedmod e
 * IV00101 en vivo) ── */
console.log("\nNV-1 · Prendas propiedad del cliente");
const pb10451: PedidoDelErp = {
  ...sintetico,
  folio: "000000000010451",
  observaciones: null,
  observacionesDeLogos: [],
  partidas: [
    { ...partidaDe("BLUSASPROPCLI", "ST", 1), clase: "PT_BLUSA" },
    { ...partidaDe("PAVSSP0B0642D", "26", 1), clase: "PT_PANTALN" },
    { ...partidaDe("CHAMARPROPCLI", "ST", 1), clase: "PT_CHAMARR" },
  ],
};
comprobar(
  "no se consultan en el ERP (sólo el pantalón, si el catálogo no lo tiene con esa talla)",
  modelosFueraDelCatalogo(pb10451).every((m) => !m.includes("PROPCLI")),
);
const artPantalon = new Map<string, ArticuloDelErp | null>([
  ["PAVSSP0B0642D", articulo("PAVSSP0B0642D", [tallaErp("26", { almacen: 3 })])],
]);
const copia10451 = comprarOtraVez(pb10451, "MENUDEO", artPantalon);
const dePropiedad = copia10451.avisos.filter((a) => /propiedad del cliente/i.test(a.motivo));
comprobar(
  "un solo aviso: «Las prendas propiedad del cliente no se copian», sin renglón",
  dePropiedad.length === 1 &&
    dePropiedad[0]!.motivo === AVISO_PROPIEDAD_DEL_CLIENTE &&
    dePropiedad[0]!.renglon === "" &&
    dePropiedad[0]!.nivel === "fuera",
);
comprobar(
  "sin los motivos falsos («la talla ST no existe en el ERP», «agotado», «no respondió»)",
  !copia10451.avisos.some((a) => /talla ST|agotado|PROPCLI|no respondió/i.test(a.motivo)),
);
comprobar(
  "las prendas propiedad del cliente no entran al carrito",
  !copia10451.partidas.some((p) => esPropiedadDelCliente(p.modelo)),
);

console.log("\nNV-6 · La talla la valida el ERP, no el catálogo de la plataforma");
const rPantalon = copia10451.partidas
  .flatMap((p) => p.renglones)
  .find((r) => r.sku === "PAVSSP0B0642D-26");
/* El catálogo estático cambia (una tarjeta por artículo de 13): si ya trae el
 * pantalón con la talla 26, entra por el catálogo; si no, por el ERP y marcado.
 * En los dos casos entra y el cierre no lo frena. */
const pantalonEnCatalogo = PRENDAS.some(
  (p) => p.sku === "PAVSSP0B0642D" && p.cotizable && p.tallas.includes("26"),
);
comprobar(
  `PAVSSP0B0642D talla 26 entra (${pantalonEnCatalogo ? "ya está en el catálogo con esa talla" : "con la marca del ERP"})`,
  rPantalon?.cantidad === 1 && (pantalonEnCatalogo || rPantalon.tallaDelErp === true),
);
const comoPartida = (p: (typeof copia10451.partidas)[number]): Partida => ({
  ...p,
  id: "x",
  grupo: "x",
  express: false,
});
comprobar(
  "…y el cierre no la frena con «La talla 26 no existe en este modelo»",
  copia10451.partidas.every(
    (p) => !problemasDeLaPartida(comoPartida(p)).some((x) => x.tipo === "talla"),
  ),
);
/* Independiente de que el modelo esté o no en el catálogo estático: un modelo
 * del catálogo con una talla que el catálogo no tiene. */
const tallaRara = "ZZ9";
const enCatalogo: PedidoDelErp = {
  ...pb10451,
  partidas: [{ ...partidaDe(prenda.sku, tallaRara, 2), clase: prenda.clase || "PT_CAMISA" }],
};
comprobar(
  "modelo del catálogo con talla que el catálogo no tiene → también se pregunta al ERP",
  modelosFueraDelCatalogo(enCatalogo).join() === prenda.sku,
);
const conErp = comprarOtraVez(
  enCatalogo,
  "MENUDEO",
  new Map([[prenda.sku, articulo(prenda.sku, [tallaErp(tallaRara, { almacen: 9 })])]]),
);
const rRara = conErp.partidas[0]?.renglones[0];
comprobar(
  "…el ERP la confirma: entra con la marca, la ficha del catálogo y el aviso de la talla",
  rRara?.talla === tallaRara &&
    rRara.tallaDelErp === true &&
    conErp.partidas[0]?.descripcion === prenda.descripcion &&
    conErp.avisos.some(
      (a) => a.nivel === "info" && a.motivo.includes(`talla ${tallaRara} no está`),
    ),
);
comprobar(
  "…con la marca no hay problema de talla; sin ella sí (la regla sigue viva)",
  !problemasDeLaPartida(comoPartida(conErp.partidas[0]!)).some((x) => x.tipo === "talla") &&
    problemasDeLaPartida(
      comoPartida({
        ...conErp.partidas[0]!,
        renglones: conErp.partidas[0]!.renglones.map(({ tallaDelErp: _, ...r }) => r),
      }),
    ).some((x) => x.tipo === "talla"),
);
comprobar(
  "…el ERP dice que esa talla no existe → no entra",
  comprarOtraVez(
    enCatalogo,
    "MENUDEO",
    new Map([[prenda.sku, articulo(prenda.sku, [tallaErp("OTRA", {})])]]),
  ).partidas.length === 0,
);
const sinErp = comprarOtraVez(enCatalogo, "MENUDEO");
comprobar(
  "…sin respuesta del ERP no entra y no se afirma nada nuevo («ya no se ofrece»)",
  sinErp.partidas.length === 0 && sinErp.avisos.some((a) => a.motivo.includes("ya no se ofrece")),
);
comprobar(
  "cambiar de modelo quita la marca del ERP (era del SKU anterior)",
  conModeloNuevo(
    { ...comoPartida(conErp.partidas[0]!), renglones: [{ ...rRara!, talla }] },
    prenda,
  ).partida.renglones.every((r) => r.tallaDelErp === undefined),
);

console.log("\nNV-4 · Las observaciones se traen del ERP");
const LEYENDA = OBSERVACIONES_DEFAULT;
const conObs = comprarOtraVez(
  {
    ...conLogo,
    observaciones: `${LEYENDA.replace(/\n/g, "\r\n")}\r\n\r\nENTREGAR EN RECEPCION`,
    observacionesDeLogos: [
      { logo: "LN04512", observaciones: "Pecho: arriba de la bolsa" },
      { logo: "OTRO", observaciones: "no es de este pedido" },
    ],
  },
  "MENUDEO",
  articulos,
);
comprobar(
  "las del pedido llegan en el resultado, con saltos LF",
  conObs.observaciones === `${LEYENDA}\n\nENTREGAR EN RECEPCION`,
);
comprobar(
  "ya no avisa que «no vienen en la consulta» ni pide escribirlas otra vez",
  !conObs.avisos.some((a) => /no vienen|escríbelas otra vez/.test(a.motivo)),
);
comprobar(
  "avisa que se copiaron, para revisarlas al cerrar",
  conObs.avisos.some((a) => a.nivel === "info" && a.motivo.includes("se copiaron a este pedido")),
);
comprobar(
  "la del logotipo copiado se enseña con su clave; la de otro logotipo no",
  conObs.avisos.some(
    (a) => a.renglon === "Logotipo LN04512" && a.motivo.includes("arriba de la bolsa"),
  ) && !conObs.avisos.some((a) => a.motivo.includes("no es de este pedido")),
);
const sinLeer = comprarOtraVez(conLogo, "MENUDEO", articulos);
comprobar(
  "si el bridge no las leyó, el aviso queda sólo para lo que faltó (pedido y logotipos)",
  sinLeer.observaciones === undefined &&
    sinLeer.avisos.filter((a) => a.motivo.includes("no se pudieron leer del ERP")).length === 2,
);
const soloLeyenda = comprarOtraVez(
  { ...conLogo, observaciones: LEYENDA, observacionesDeLogos: [] },
  "MENUDEO",
  articulos,
);
comprobar(
  "sólo la leyenda del apartado o nada: ni se copia ni se avisa",
  soloLeyenda.observaciones === undefined &&
    !soloLeyenda.avisos.some((a) => /observaci/i.test(a.motivo)) &&
    !copia10451.avisos.some((a) => /observaci/i.test(a.motivo)),
);
comprobar(
  "pedido de hoy con la leyenda → quedan las de la compra",
  observacionesAlCopiar(LEYENDA, `${LEYENDA}\n\nNOTA`) === `${LEYENDA}\n\nNOTA`,
);
comprobar(
  "pedido de hoy con nota propia → se suman debajo, sin repetir la leyenda",
  observacionesAlCopiar("URGE", `${LEYENDA}\r\n\r\nNOTA`) === "URGE\n\nNOTA",
);
comprobar(
  "copiar dos veces no duplica",
  observacionesAlCopiar("URGE\n\nNOTA", `${LEYENDA}\n\nNOTA`) === "URGE\n\nNOTA",
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
