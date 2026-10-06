import { readFileSync } from "node:fs";
import { comprarOtraVez, tamanoDeClave } from "@/lib/comprar-otra-vez";
import { PRENDAS, precioPrenda } from "@/lib/catalogo-oficial";
import { PedidoDelErp } from "@/lib/erp/contrato-bridge";
import { adaptarPedido, resumirPedido } from "../../bridge/historial";
import { validarValores } from "../../bridge/sql";
import { revisarSoloLectura } from "../../bridge/guarda";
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
  "modelo descontinuado → aviso",
  copia.avisos.some((a) => a.motivo.includes("ZZDESCONTI01U")),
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

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
