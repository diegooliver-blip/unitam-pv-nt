import * as XLSX from "xlsx";

/* v49 · Excel (.xlsx/.xls) o CSV → texto, un renglón por fila, celdas
 * separadas por « | ». Así la hoja entra por el mismo lector que la
 * servilleta y el PDF. Sólo las primeras 3 hojas y 500 filas: un pedido de
 * mostrador no pasa de ahí, y una hoja enorme no debe tumbar la función. */

const MAX_HOJAS = 3;
const MAX_FILAS = 500;

export function textoDeHoja(bytes: Uint8Array): string {
  const libro = XLSX.read(bytes, { type: "array", cellFormula: false, cellHTML: false });
  const lineas: string[] = [];
  for (const nombre of libro.SheetNames.slice(0, MAX_HOJAS)) {
    const filas = XLSX.utils.sheet_to_json<unknown[]>(libro.Sheets[nombre]!, {
      header: 1,
      blankrows: false,
      defval: "",
      raw: false,
    });
    for (const fila of filas.slice(0, MAX_FILAS)) {
      const celdas = fila.map((c) => String(c ?? "").trim()).filter(Boolean);
      if (celdas.length) lineas.push(celdas.join(" | "));
    }
  }
  return lineas.join("\n");
}
