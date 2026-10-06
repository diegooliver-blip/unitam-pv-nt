import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Fila } from "./adaptadores";
import { validarValores, type Ejecutor, type SpPermitido, type Valores } from "./sql";

/* MODO SIMULADO (ERP_BRIDGE_SIMULADO=1) · pruebas sin VPN.
 *
 * Sustituye SOLO al SQL: lee `bridge/fixtures/<sp>.json`, que tienen las
 * columnas tal como las devuelve cada SP, y el resto del bridge (adaptadores,
 * Zod, caché, envoltura) corre igual que en vivo. Las respuestas salen con
 * origen "simulado". Los fixtures son datos de EJEMPLO (`_aviso` en cada uno).
 */

const DIR = fileURLToPath(new URL("./fixtures/", import.meta.url));

function crudo(sp: string): { recordsets?: Fila[][]; porFolio?: Record<string, Fila[][]> } {
  return JSON.parse(readFileSync(`${DIR}${sp}.json`, "utf8"));
}
function leer(sp: string): Fila[][] {
  return crudo(sp).recordsets ?? [];
}

export class EjecutorSimulado implements Ejecutor {
  async version(): Promise<string> {
    return "SIMULADO (fixtures de ejemplo, sin SQL Server)";
  }

  async ejecutar(sp: SpPermitido, valores: Valores): Promise<Fila[][]> {
    validarValores(sp, valores);
    if (sp === "spu_Pedidos_Sel") {
      // Un juego de result sets por folio (fixture `porFolio`).
      return crudo(sp).porFolio?.[String(valores["pFolio"])] ?? [[]];
    }
    const rs = leer(sp);
    if (sp === "Spu_Pedidos_Lkp") {
      const c = String(valores["Cliente"]).toUpperCase();
      return [(rs[0] ?? []).filter((f) => String(f["Clave"]).toUpperCase() === c)];
    }
    // Imita el filtro de cada SP para que las pruebas busquen de verdad.
    if (sp === "spu_pvuClientes_Lkp") {
      const q = String(valores["pTextoBusqueda"]).toUpperCase();
      return [
        (rs[0] ?? []).filter(
          (f) =>
            String(f["CUSTNAME"]).toUpperCase().includes(q) ||
            String(f["CUSTNMBR"]).toUpperCase().includes(q),
        ),
      ];
    }
    if (sp === "spu_pvuClientes_Sel") {
      const c = String(valores["pCUSTNMBR"]).toUpperCase();
      return [(rs[0] ?? []).filter((f) => String(f["CUSTNMBR"]).toUpperCase() === c)];
    }
    if (sp === "spu_ConsultaArticulo" || sp === "spu_PedidoPartida_Sel") {
      const sku = String(valores["Articulo"] ?? valores["pITEMNMBR"])
        .slice(0, 13)
        .toUpperCase();
      const col = sp === "spu_ConsultaArticulo" ? "SKU" : "lpSKU";
      return rs.map((t) =>
        t.length && col in (t[0] as Fila)
          ? t.filter((f) => String(f[col]).toUpperCase().startsWith(sku))
          : t,
      );
    }
    if (sp === "Spu_VistasClase_Lkp") {
      const clase = String(valores["pClase"]).toUpperCase();
      const id = valores["pIdTipoPrenda"];
      return [
        (rs[0] ?? []).filter(
          (f) => String(f["Id_Clase"]).trim().toUpperCase() === clase && f["Id_TipoPrenda"] === id,
        ),
      ];
    }
    if (sp === "spu_pvCatLogotipos_Grd") {
      const cte = String(valores["pCve_Cte"] ?? "").toUpperCase();
      const q = String(valores["pBusqueda"] ?? "").toUpperCase();
      return [
        (rs[0] ?? []).filter(
          (f) =>
            (!cte || String(f["cve_cte"]).toUpperCase() === cte) &&
            (String(f["descripcion"]).toUpperCase().includes(q) ||
              String(f["cve_logo"]).toUpperCase().includes(q)),
        ),
        ...rs.slice(1),
      ];
    }
    return rs;
  }
}
