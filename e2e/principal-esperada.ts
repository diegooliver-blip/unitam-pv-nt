import datosPorPrenda from "../datos-reales/derivados/erp-posiciones-por-prenda.json";
import { posicionesDelMapa } from "@/lib/mapa-de-posiciones";
import { usosDePosicionEnLaPrenda } from "@/lib/erp/uso-reciente";
import {
  espaldaDeLaPrenda,
  marcasPrincipalesDeLaPrenda,
  type PosicionesPorPrenda,
} from "@/lib/erp/posiciones-por-prenda";
import {
  candidataDe,
  posicionPrincipal,
  posicionesDeLaZona,
  principalDeLaFila,
} from "@/lib/posicion-principal";

/* Lo que la regla única (`posicionPrincipal`) espera para una prenda y talla,
 * en JSON, para `v72-arrastre-a-la-principal.spec.ts` (Playwright no carga los
 * JSON que importan los módulos de `src/`). Uso: tsx e2e/principal-esperada.ts SKU TALLA */
const [sku = "", talla = ""] = process.argv.slice(2);
const datos = datosPorPrenda as unknown as PosicionesPorPrenda;
const marcas = marcasPrincipalesDeLaPrenda(datos, sku);
const { usos } = usosDePosicionEnLaPrenda(sku, talla);
const filas = posicionesDelMapa(sku);
console.log(
  JSON.stringify({
    frente: Object.fromEntries(
      filas.map((f) => [f.nombre, principalDeLaFila(f, sku, marcas, usos)]),
    ),
    clavesDeFila: Object.fromEntries(filas.map((f) => [f.nombre, f.claves])),
    /* Las de la MISMA región que la principal (subposiciones de esa zona). */
    zona: Object.fromEntries(
      filas.map((f) => [f.nombre, posicionesDeLaZona(f, sku).map((x) => x.clave)]),
    ),
    espalda: espaldaDeLaPrenda(datos, sku, talla).regiones.map(
      (r) => posicionPrincipal(r.posiciones.map((x) => candidataDe(x, sku, marcas, usos))).clave,
    ),
  }),
);
