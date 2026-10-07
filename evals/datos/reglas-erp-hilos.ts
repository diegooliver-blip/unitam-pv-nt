import { CATALOGO_PARA_BUSCAR, cveColorDelErp, type HiloDelCatalogo } from "@/lib/catalogo-hilos";
import type { AreaDelLogo, MapaDeHilos } from "@/lib/hilos-mapa";
import {
  MAX_HILOS_ERP,
  puedeAgregarHilo,
  validarPaleta,
  type ContextoDeHilos,
} from "@/lib/erp/reglas-hilos";

/* Reglas del ERP para los hilos de un logotipo.
 * AccionesLogotipos.cs:46, :851-853, :1445-1511, :1749-1753, :3534-3579, :3601
 * LogosModel.cs:270-295 · Spu_SolLogInsertaHilos.sql:19-21 */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const conCve = CATALOGO_PARA_BUSCAR.filter((h) => cveColorDelErp(h.clave) && h.erp?.activo);
const blanco = CATALOGO_PARA_BUSCAR.find((h) => h.erp?.cveColor === "01")!;
const otros = conCve.filter((h) => h.erp?.cveColor !== "01");
/* B4/B5 no están en el volcado cruzado con la carta: se arman con la clave del
 * NT tal cual, que es como el ERP las compara. */
const nonWoven: HiloDelCatalogo = { ...otros[0]!, clave: "B4", nombre: "NON WOVEN B4", erp: null };
const sinCve: HiloDelCatalogo = { ...otros[0]!, clave: "9999", nombre: "PRUEBA SIN NT", erp: null };

const bordado: ContextoDeHilos = { tipoLogotipo: 1, descripcionTela: "GABARDINA" };
const impresionDry: ContextoDeHilos = { tipoLogotipo: 3, descripcionTela: "PIQUE DRY FIT" };

const mapa = (claves: string[]): MapaDeHilos => ({
  confirmado: false,
  catalogoDemo: false,
  areas: claves.map((k, i): AreaDelLogo => ({
    id: `a${i}`,
    color: { r: 0, g: 0, b: 0 },
    poblacion: 0.1,
    hiloClave: k,
    hiloNombre: k,
    hiloRgb: null,
    origen: "manual",
    confianza: null,
    deltaE: null,
  })),
});

comprobar("el catálogo trae hilos con cve_color y el blanco 01", otros.length >= 13 && !!blanco);
comprobar("MAX_HILOS_ERP es 12", MAX_HILOS_ERP === 12);

console.log("\nR1 · tope de 12 · AccionesLogotipos.cs:1445, :1511");
{
  const doce = otros.slice(0, 12).map((h) => h.clave);
  const r = puedeAgregarHilo(doce, otros[12]!, bordado);
  comprobar("el 13.º bloquea", !r.ok && r.cita.includes(":1511"), !r.ok ? r.motivo : "");
  comprobar("el 12.º pasa", puedeAgregarHilo(doce.slice(0, 11), otros[12]!, bordado).ok);
  const v = validarPaleta(mapa(otros.slice(0, 13).map((h) => h.clave)), bordado);
  comprobar(
    "la paleta de 13 bloquea",
    v.bloqueos.some((b) => b.id === "max-hilos"),
  );
}

console.log("\nR2 · sin repetir · :1447-1452, :3601");
{
  const r = puedeAgregarHilo([otros[0]!.clave], otros[0]!, bordado);
  comprobar("duplicado bloquea", !r.ok && r.cita.includes(":1447"), !r.ok ? r.motivo : "");
  const v = validarPaleta(mapa([otros[0]!.clave, otros[0]!.clave]), bordado);
  comprobar("dos áreas con el mismo hilo no es repetir", v.bloqueos.length === 0);
}

console.log("\nR3 · al menos un hilo salvo 8 y 3 · :1749-1753");
{
  comprobar(
    "tipo 8 sin hilos es válido",
    validarPaleta(mapa([]), { tipoLogotipo: 8, descripcionTela: null }).bloqueos.length === 0,
  );
  comprobar(
    "tipo 3 sin hilos es válido",
    validarPaleta(mapa([]), impresionDry).bloqueos.length === 0,
  );
  const v = validarPaleta(mapa([]), bordado);
  comprobar(
    "bordado (tipo 1) sin hilos bloquea",
    v.bloqueos.some((b) => b.id === "sin-hilos"),
  );
  const nulo = validarPaleta(mapa([]), { tipoLogotipo: null, descripcionTela: null });
  comprobar(
    "sin tipo no se puede saber: aviso, no bloqueo",
    nulo.bloqueos.length === 0 && nulo.avisos.some((a) => a.id === "sin-tipo"),
  );
}

console.log("\nR4 · cve_color · Spu_SolLogInsertaHilos.sql:19-21, :851-853");
{
  const r = puedeAgregarHilo([], sinCve, bordado);
  comprobar(
    "hilo sin cveColor pasa con aviso PENDIENTE",
    r.ok && r.avisos.some((a) => a.includes("PENDIENTE")),
  );
  const v = validarPaleta(mapa([sinCve.clave]), bordado);
  comprobar(
    "y en la paleta es aviso, no bloqueo",
    v.bloqueos.length === 0 && v.avisos.some((a) => a.id === "sin-cve-9999"),
  );
  const baja: HiloDelCatalogo = { ...otros[0]!, erp: { ...otros[0]!.erp!, activo: false } };
  comprobar("hilo dado de baja bloquea", !puedeAgregarHilo([], baja, bordado).ok);
}

console.log("\nR6 · impresión · :1456-1490, :3534-3579, LogosModel.cs:270-295");
{
  const r = puedeAgregarHilo([nonWoven.clave], otros[0]!, impresionDry);
  comprobar("B4 + otro color en tipo 3 bloquea", !r.ok && r.cita.includes(":1456"));
  const r2 = puedeAgregarHilo([otros[0]!.clave], nonWoven, impresionDry);
  comprobar("otro color + B4 en tipo 3 bloquea", !r2.ok);
  comprobar("B4 fuera de impresión bloquea", !puedeAgregarHilo([], nonWoven, bordado).ok);
  comprobar(
    "paleta B4 + otro en tipo 3 bloquea",
    validarPaleta(mapa(["B4", otros[0]!.clave]), impresionDry).bloqueos.some(
      (b) => b.id === "non-woven-mezcla",
    ),
  );

  const cuatro = otros.slice(0, 4).map((h) => h.clave);
  const r3 = puedeAgregarHilo(cuatro, otros[4]!, impresionDry);
  comprobar("tela DRY sin blanco: el 5.º bloquea (tope 4)", !r3.ok, !r3.ok ? r3.motivo : "");
  comprobar(
    "tela DRY sin blanco: el 4.º pasa",
    puedeAgregarHilo(cuatro.slice(0, 3), otros[4]!, impresionDry).ok,
  );
  comprobar(
    "tela DRY: el blanco como 5.º sí cabe",
    puedeAgregarHilo(cuatro, blanco, impresionDry).ok,
  );
  comprobar(
    "paleta DRY de 5 sin blanco bloquea",
    validarPaleta(mapa(otros.slice(0, 5).map((h) => h.clave)), impresionDry).bloqueos.some(
      (b) => b.id === "tope-impresion",
    ),
  );
  comprobar(
    "tela no DRY sin blanco: el 5.º pasa (tope 5)",
    puedeAgregarHilo(cuatro, otros[4]!, { tipoLogotipo: 3, descripcionTela: "GABARDINA" }).ok,
  );
  const sinTela = puedeAgregarHilo(cuatro, otros[4]!, { tipoLogotipo: 3, descripcionTela: null });
  comprobar(
    "sin tela no se puede saber: pasa con aviso",
    sinTela.ok && sinTela.avisos.some((a) => a.includes("PENDIENTE")),
  );
  const dryInicio = validarPaleta(mapa(cuatro), { tipoLogotipo: 3, descripcionTela: "DRY FIT" });
  comprobar(
    "«DRY» al inicio: el ERP no lo ve (> 0) y se avisa",
    dryInicio.avisos.some((a) => a.id === "dry-al-inicio"),
  );
}

console.log("\nR7/R8 · huecos declarados");
{
  const v = validarPaleta(mapa([otros[0]!.clave]), { tipoLogotipo: 1, descripcionTela: null });
  comprobar(
    "tela de muestra: aviso PENDIENTE, no bloqueo",
    v.bloqueos.length === 0 && v.avisos.some((a) => a.id === "tela-muestra"),
  );
  comprobar(
    "mismo tono que la prenda: aviso PENDIENTE",
    v.avisos.some((a) => a.id === "mismo-tono-prenda" && a.que.includes("PENDIENTE")),
  );
}

console.log(fallas === 0 ? "\nReglas ERP de hilos: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
