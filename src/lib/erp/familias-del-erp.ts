/* LAS FAMILIAS DEL ERP · clase PT_* → nombre en pantalla.
 *
 * La familia de una prenda es su `Clasificacion` (`ITMCLSCD` de GP), la misma
 * columna que trae spu_Productos_Pedidos_Grd @Modulo=0 — el SP que carga la
 * pantalla de PEDIDOS del NT (Unitam.Core/Pedidos/Models/EditorPedido.cs:660).
 * Su nombre oficial es `ITMCLSDC` de `UNITA.dbo.IV40400`, que expone
 * spu_FamiliasDisponibles_Grd.sql:9-16 (bridge: `/erp/familias`, y cada
 * producto de `/erp/productos` lo trae en `nombreClase`).
 *
 * `NOMBRE_OFICIAL_ERP` es la copia literal de ese SP leída en vivo el
 * 2026-10-05 (13 filas). Con el bridge vivo, el nombre que mande el ERP gana.
 * En pantalla solo se cambia la caja (ACCESORIOS → Accesorios); el texto es el
 * del ERP, sin acentos ni plurales añadidos.
 *
 * El SP excluye PT_CONCEPT, PT_PIN, PT_ESCOLAR y PT_BOLSAS: el ERP no les da
 * nombre. Si una aparece, se enseña su código con `SIN_NOMBRE_EN_ERP`
 * (placeholder honesto), nunca un nombre inventado.
 */
export const NOMBRE_OFICIAL_ERP: Readonly<Record<string, string>> = {
  PT_ACCESOR: "ACCESORIOS",
  PT_BATA: "BATAS",
  PT_BERMUDA: "BERMUDA",
  PT_BLUSA: "BLUSAS",
  PT_CALZADO: "CALZADO",
  PT_CAMISA: "CAMISAS",
  PT_CHAMARR: "CHAMARRAS",
  PT_GORRA: "GORRAS",
  PT_HOSPITA: "HOSPITAL",
  PT_OVEROL: "OVEROL",
  PT_PANTALN: "PANTALON",
  PT_PLAYERA: "PLAYERAS",
  PT_RESTAUR: "RESTAURANTE",
};

/** La marca que acompaña a una clase sin nombre en el ERP. */
export const SIN_NOMBRE_EN_ERP = "sin nombre en el ERP";

export const normalizarClase = (clase: string) => clase.trim().toUpperCase();

/** ACCESORIOS → Accesorios. Solo la caja: las letras son las del ERP. */
export function enCajaDePantalla(nombre: string): string {
  const t = nombre.trim().toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Nombre en pantalla de una clase. `vivos` = nombres que mandó el bridge
 *  (clase normalizada → ITMCLSDC); si no, la copia de `NOMBRE_OFICIAL_ERP`. */
export function nombreDeFamilia(
  clase: string,
  vivos?: ReadonlyMap<string, string> | null,
): { nombre: string; oficial: boolean } {
  const c = normalizarClase(clase);
  const erp = vivos?.get(c) ?? NOMBRE_OFICIAL_ERP[c];
  if (erp && erp.trim()) return { nombre: enCajaDePantalla(erp), oficial: true };
  return { nombre: `${c || "Sin clase"} · ${SIN_NOMBRE_EN_ERP}`, oficial: false };
}

/** Los nombres que trae `/erp/productos` (o `/erp/familias`), por clase. */
export function nombresVivos(
  filas:
    readonly { clase: string; nombreClase?: string | null; nombre?: string }[] | null | undefined,
): Map<string, string> {
  const m = new Map<string, string>();
  for (const f of filas ?? []) {
    const n = (f.nombreClase ?? f.nombre ?? "").trim();
    if (n) m.set(normalizarClase(f.clase), n);
  }
  return m;
}
