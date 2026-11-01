// Derivado chico de erp-posiciones-por-prenda.json: tipo de prenda y tela por SKU padre.
// Reproducible y sin red: node datos-reales/derivados/exportar-tela-por-sku.mjs
// No consulta la base: sólo recorta el JSON grande (REAL, base viva, solo SELECT).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));
const grande = JSON.parse(readFileSync(join(aqui, "erp-posiciones-por-prenda.json"), "utf8"));

const tipos = {};
const sku = {};
const telas = {};
const telaPendiente = {};
const repetidos = [];
for (const t of grande.tiposPrenda) {
  tipos[t.id] = [t.clase, t.familia, t.descripcion, t.genero || ""];
  if (t.tela?.pendiente) telaPendiente[t.id] = t.tela.pendiente;
  for (const s of t.skusPadre) {
    if (sku[s] != null && sku[s] !== t.id) repetidos.push([s, sku[s], t.id]);
    else sku[s] = t.id;
  }
  for (const [s, lista] of Object.entries(t.tela?.porSku ?? {})) telas[s] = lista;
}

const salida = {
  estado: grande.estado,
  fuente: {
    documento: "Recorte de erp-posiciones-por-prenda.json con exportar-tela-por-sku.mjs",
    origen: grande.fuente,
    fecha: grande.fecha,
  },
  regla: {
    tipos:
      "id → [clase, familia, descripcion, genero] (pvuTiposPrenda / pvuClasesPrendas); genero '' = el ERP no lo dice",
    sku: "SKU padre (10 caracteres) → id del tipo (pvuTiposPrendaDetalle). Si un SKU aparece en dos tipos se queda el primero y se lista en `repetidos`",
    telas:
      "SKU padre → [[claveTela, nombreTela, nArticulos]] (viTelasArticulo); varias telas = por color/forro, no se elige una",
    telaPendiente: "id del tipo → motivo por el que el ERP no da tela",
  },
  repetidos,
  tipos,
  sku,
  telas,
  telaPendiente,
};
writeFileSync(join(aqui, "erp-tela-por-sku.json"), JSON.stringify(salida));
console.log(
  `tipos ${Object.keys(tipos).length} · sku ${Object.keys(sku).length} · con tela ${Object.keys(telas).length} · repetidos ${repetidos.length}`,
);
