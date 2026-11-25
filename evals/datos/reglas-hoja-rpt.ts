import {
  agruparComoElSp,
  armarHojaRpt,
  cantidadesDeLaPartida,
  textoDelCliente,
  type FilaDePersonalizacion,
} from "@/lib/erp/hoja-rpt";
import { revisarConsulta } from "../../bridge/consultar-catalogo";
import {
  SQL_RPT_CATALOGOS,
  SQL_RPT_CON_NOMBRE,
  SQL_RPT_CORREOS,
  SQL_RPT_ENCABEZADO,
  SQL_RPT_NOMBRES,
  SQL_RPT_PARTIDAS,
  SQL_RPT_PERSONALIZACION,
} from "../../bridge/hoja-rpt-lectura";
import { rutaImagenDePosicion } from "../../bridge/logotipos-lectura";

/* La hoja del pedido como «Vista previa» del NT (2026-11-25): espejo de
 * src/lib/erp/hoja-rpt.ts. Datos sintéticos (sin clientes reales). */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const fila = (
  numPart: string,
  logo: string,
  posicion: string,
  precio = 50,
  esLogo = true,
): FilaDePersonalizacion => ({
  numPart,
  logo,
  cveLogotipo: logo,
  precio,
  posicion,
  esLogo,
  clase: "PT_CAMISA",
  lin: posicion.slice(0, 2),
  sublin: posicion.slice(2, 4),
  pos: posicion.slice(4),
  texto: "",
});

// 1. El ciclo del SP (spu_Pedidos_Rpt.sql:176-245).
{
  const ag = agruparComoElSp([
    fila("001", "A", "080604"),
    fila("001", "B", "0803O2", 38.79),
    fila("002", "B", "0803O2", 38.79),
    fila("002", "A", "080604"),
    fila("003", "A", "080604"),
    fila("004", "A", "080604"),
    fila("004", "B", "0803O2", 40),
    fila("006", "a ", "080604"),
  ]);
  const p = (k: string) => ag.porPartida.get(k);
  comprobar("mismas filas en otro orden → misma personalización", p("001") === 1 && p("002") === 1);
  comprobar("menos renglones → personalización nueva", p("003") === 2);
  comprobar("precio distinto → nueva", p("004") === 3);
  comprobar("comparación sin mayúsculas ni espacios finales (CI)", p("006") === 2);
  comprobar("partida sin logotipos no entra", p("005") === undefined);
  comprobar("tres personalizaciones", ag.personalizaciones.length === 3);
}
{
  const conNull = agruparComoElSp([
    { ...fila("001", "C", "x", 10, false), posicion: null },
    { ...fila("002", "C", "x", 10, false), posicion: null },
  ]);
  /* Como el SP: ni la partida mínima casa con la personalización 1 que se
   * sembró con ella; la 1 queda sin partidas y cada una abre la suya. */
  comprobar(
    "posición NULL nunca casa (como en SQL)",
    conNull.porPartida.get("001") === 2 && conNull.porPartida.get("002") === 3,
  );
  comprobar("sin filas: sin personalizaciones", agruparComoElSp([]).personalizaciones.length === 0);
}

// 2. Cantidades (:288-290).
{
  const a = cantidadesDeLaPartida(5, 0, null, true);
  comprobar(
    "personalizada: pedida vacía, surtida 0, por surtir todo",
    a.pedida === null && a.surtida === 0 && a.porSurtir === 5,
  );
  const b = cantidadesDeLaPartida(5, 3, 0, false);
  comprobar(
    "tienda 3, csurtida 0 → 3 surtidas, 2 por surtir",
    b.surtida === 3 && b.porSurtir === 2,
  );
  const c = cantidadesDeLaPartida(5, 3, 1, false);
  comprobar("csurtida menor que tienda → csurtida", c.surtida === 1 && c.porSurtir === 4);
}

// 3. Cliente como ReportePedidoRepository.cs:123-180.
{
  const s = textoDelCliente({ cliente: "X", txrgnnum: "", PHONE1: "", COUNTRY: "MEXICO" });
  comprobar(
    "sin RFC ni teléfono escribe «Tel. »",
    s === "X\r\nTel. \r\nMEXICO \r\n",
    JSON.stringify(s),
  );
}

// 4. La hoja completa.
{
  const h = armarHojaRpt({
    encabezado: {
      cve_sucursal: "PRUEBAS",
      FolioPedido: "PB000000000000001",
      surtir_parcial: "N",
      telefono1: "1",
      telefono2: "",
      IVAIncluido: 0,
      logoinc: "N",
      cintainc: "N",
      ComplementosPadre: "",
      ComplementosHijo: "PB2",
      ID: "R1",
    },
    personalizacion: [
      {
        num_part: "001",
        logo: "L1",
        cve_logotipo: "LG001A",
        preciou: 40,
        posicion: "080604",
        EsLogo: 1,
        Clase: "PT_CAMISA",
        lin: "08",
        sublin: "06",
        pos: "04",
        texto: "12",
      },
    ],
    catalogos: [
      {
        num_part: "001",
        logo: "L1",
        cve_logotipo: "LG001A",
        preciou: 40,
        posicion: "080604",
        EsLogo: 1,
        Clase: "PT_CAMISA",
        lin: "08",
        sublin: "06",
        pos: "04",
        texto: "12",
        status: "A",
        borimp: null,
        linObs: "PECHO",
        descripcion: "LOGO",
      },
    ],
    partidas: [
      {
        num_part: "002",
        clave: "M2",
        descripcion: "SIN LOGO",
        talla: "M",
        cantidad: 1,
        preciou: 10,
        total: 10,
        cant_tienda: 0,
        csurtida: null,
      },
      {
        num_part: "001",
        clave: "M1",
        descripcion: "CON LOGO",
        talla: "M",
        cantidad: 3,
        preciou: 10,
        total: 30,
        cant_tienda: 0,
        csurtida: null,
      },
    ],
    conNombre: [{ num_part: "001" }],
    nombres: [
      {
        kit: "001",
        talla: "M",
        clave: "M1",
        cantidad: 3,
        mc: "S",
        nombre: "ANA",
        depto: "VENTAS",
        cve_colorn: "03",
        colorn: "AZUL",
        cve_letran: "14",
        letran: "NORMAL",
        cve_colord: "03",
        colord: "AZUL",
        cve_letrad: "14",
        letrad: "NORMAL",
      },
    ],
    correos: [{ Email_Recipient: "a@x" }, { Email_Recipient: "" }],
  });
  comprobar(
    "orden por personalización: la del logotipo primero",
    h.partidas[0]?.numPart === "001" && h.partidas[1]?.idPersonalizacion === 2,
  );
  const d = h.personalizaciones[0]?.detalle[0];
  comprobar(
    "cantidad de la personalización = suma de sus partidas",
    d?.cantidad === 3 && d.importe === 120,
  );
  comprobar(
    "autorizado y obs de la posición",
    d?.autorizado === "LOGOTIPO AUTORIZADO: SI" &&
      d.obsPosicion === "PECHO" &&
      d.texto === "Texto12",
  );
  const nm = h.partidas[0]?.nombres[0];
  comprobar(
    "nombre + depto en renglones, color con su clave, MC",
    nm?.nombre === "ANA\r\nVENTAS" &&
      nm.color === "03 AZUL\r\n03 AZUL" &&
      nm.mangaCorta === "MC\r\nMC",
  );
  comprobar(
    "surtir parcial N → NO; complementos",
    h.surtirParcial === "NO" && h.complementos === "PB2",
  );
  comprobar("correos unidos como el NT (vacíos incluidos)", h.correos === "a@x, ");
  comprobar(
    "partida personalizada: pedida vacía",
    h.partidas[0]?.pedida === null && h.partidas[1]?.pedida === 1,
  );
}

// 5. Las lecturas pasan la guarda del consultor (SELECT, TOP, sin # ni INTO).
for (const [n, texto] of Object.entries({
  SQL_RPT_ENCABEZADO,
  SQL_RPT_PERSONALIZACION,
  SQL_RPT_CATALOGOS,
  SQL_RPT_PARTIDAS,
  SQL_RPT_CON_NOMBRE,
  SQL_RPT_NOMBRES,
  SQL_RPT_CORREOS,
})) {
  let ok = true;
  try {
    revisarConsulta({ nombre: n, texto, parametros: [], timeoutMs: 1 });
  } catch {
    ok = false;
  }
  comprobar(`${n} es solo lectura y sin HistCotPedImp`, ok && !/HistCotPedImp/i.test(texto));
}
comprobar(
  "ruta de imagen de posición y de cinta",
  rutaImagenDePosicion("/erp/posiciones/0803O2/imagen")?.tipo === "posicion" &&
    rutaImagenDePosicion("/erp/cintas/AF/imagen")?.tipo === "cinta" &&
    rutaImagenDePosicion("/erp/posiciones") === null,
);

if (fallas) {
  console.error(`\n${fallas} falla(s)`);
  process.exit(1);
}
console.log("\nreglas-hoja-rpt: todo bien");
