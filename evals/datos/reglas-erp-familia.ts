import { PRENDAS } from "@/lib/catalogo-oficial";
import {
  claseConocida,
  esEdicionMexico,
  mismaFamilia,
  nombreDeFamilia,
  posicionesQueNoCaben,
  sePuedeCopiarElBordado,
  SKU_EDICION_MEXICO,
  TIPOS_PRENDA_RESTRINGIDOS,
} from "@/lib/erp/familia";
import { posicionesDeLaPrenda } from "@/lib/posiciones-de-la-prenda";

/* Compatibilidad entre prendas para copiar un bordado.
 * PedidoItemPersonalizacion.cs:32-37 · UscPersonalizacion.cs:441, :470-486, :699-707, :845
 * EditorPedido.cs:1941 */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* Prendas reales del catálogo, no inventadas. */
const conPosiciones = PRENDAS.filter(
  (p) => posicionesDeLaPrenda(p.sku).origen === "catalogo-de-la-prenda",
);
const sinPosiciones = PRENDAS.filter((p) => posicionesDeLaPrenda(p.sku).origen === "sin-datos");
/* Volcado real de pvuPosicionPrenda (2026-10-02, matriz-posiciones.json): 498 de
 * las 512 prendas tienen catálogo, ya no solo las playeras. Las dos playeras se
 * piden por clase y con la posición 080195 cargada, no «las dos primeras». */
const playeras = conPosiciones.filter(
  (p) =>
    p.clase === "PT_PLAYERA" &&
    posicionesQueNoCaben({ sku: p.sku, clase: p.clase, talla: "XL" }, [
      { clavePosicion: "080195" },
    ]).length === 0,
);
const playera = playeras[0]!;
/* La otra, una que NO tiene 080195 tabulada en 4L (para el caso de la talla). */
const otraPlayera = playeras.find(
  (p) =>
    p.sku !== playera.sku &&
    posicionesQueNoCaben({ sku: p.sku, clase: p.clase, talla: "4L" }, [
      { clavePosicion: "080195" },
    ]).length > 0,
)!;
/* Las batas ya tienen catálogo. La prenda «sin catálogo» sale de las 14 que
 * siguen sin posiciones: las hospitalarias JQCS… (PT_HOSPITA, hay 6). */
const bata = sinPosiciones.find((p) => p.clase === "PT_HOSPITA")!;
const camisa = PRENDAS.find((p) => p.clase === "PT_CAMISA")!;
const pantalon = PRENDAS.find((p) => p.clase === "PT_PANTALN")!;
const sinClase = PRENDAS.find((p) => p.clase === "SIN_CLASE")!;

const de = (p: (typeof PRENDAS)[number]) => ({
  sku: p.sku,
  clase: p.clase,
  descripcion: p.descripcion,
});

console.log("\nLa familia es igualdad de Clasificacion · PedidoItemPersonalizacion.cs:32-37");
comprobar("dos camisas son la misma familia", mismaFamilia("PT_CAMISA", "PT_CAMISA") === true);
comprobar("camisa y pantalón no", mismaFamilia("PT_CAMISA", "PT_PANTALN") === false);
comprobar(
  "el espacio del char de GP no separa familias",
  mismaFamilia("PT_CAMISA  ", "pt_camisa") === true,
);
comprobar(
  "SIN_CLASE no confirma parentesco: contesta null",
  mismaFamilia("SIN_CLASE", "SIN_CLASE") === null,
);
comprobar("una clase vacía tampoco", mismaFamilia("", "PT_CAMISA") === null);
comprobar("y claseConocida lo dice igual", !claseConocida("SIN_CLASE") && claseConocida("PT_BATA"));
comprobar("las familias se nombran en mostrador", nombreDeFamilia("PT_CAMISA") === "Camisas");

console.log("\nRechazo 1 · otra familia");
{
  const r = sePuedeCopiarElBordado(de(camisa), de(pantalon));
  comprobar("no se puede copiar de camisa a pantalón", !r.sePuede);
  comprobar("y el motivo dice cuál es cuál", r.rechazo === "otra-familia", r.motivo);
  comprobar("el motivo habla de familias, no de códigos", !r.motivo.includes("PT_"));
}
{
  const r = sePuedeCopiarElBordado(de(playera), de(otraPlayera));
  comprobar("entre dos playeras sí, sin bordados que revisar", r.sePuede, r.motivo);
}
{
  const a = { ...de(camisa), clase: "PT_CAMISA " };
  const r = sePuedeCopiarElBordado(a, de(camisa));
  comprobar("la diferencia de formato se acepta", r.sePuede);
  comprobar("pero viaja marcada, porque el NT compara en crudo", r.diferenciaSoloDeFormato);
}
{
  const r = sePuedeCopiarElBordado(de(sinClase), de(camisa));
  comprobar(
    "sin clase no se contesta que no: se contesta que no se sabe",
    r.rechazo === "no-se-puede-saber",
  );
  comprobar("y va marcado incierto", r.incierto);
}

console.log("\nRechazo 2 · el SKU excluido a mano · UscPersonalizacion.cs:470-473");
comprobar("el SKU es el de edición México", SKU_EDICION_MEXICO === "CACGPULD0301C");
comprobar("se reconoce dentro del SKU con talla", esEdicionMexico("CACGPULD0301C0M"));
comprobar("y no se confunde con otro", !esEdicionMexico(camisa.sku));
{
  const r = sePuedeCopiarElBordado(de(camisa), {
    sku: "CACGPULD0301C0M",
    clase: "PT_CAMISA",
    descripcion: "Guayabera edición México",
  });
  comprobar("la edición México no acepta bordados", !r.sePuede);
  comprobar("y se distingue de los otros rechazos", r.rechazo === "modelo-sin-personalizacion");
}

console.log("\nRechazo 3 · Id_TipoPrenda 98/99 solo admite tipo 7 · UscPersonalizacion.cs:845");
comprobar("los tipos restringidos son 98 y 99", TIPOS_PRENDA_RESTRINGIDOS.join(",") === "98,99");
{
  const destino = { ...de(camisa), idTipoPrenda: 98 };
  const malo = sePuedeCopiarElBordado(de(camisa), destino, [
    { clavePosicion: "080195", idTipoLogotipo: 1 },
  ]);
  comprobar("un logotipo que no es del tipo 7 se rechaza", malo.rechazo === "solo-logotipo-tipo-7");
  const bueno = sePuedeCopiarElBordado(de(camisa), { ...destino, sku: playera.sku }, [
    { clavePosicion: "080195", idTipoLogotipo: 7 },
  ]);
  comprobar("uno del tipo 7 pasa este filtro", bueno.rechazo !== "solo-logotipo-tipo-7");
  const mudo = sePuedeCopiarElBordado(de(camisa), destino, [{ clavePosicion: "080195" }]);
  comprobar(
    "sin tipo declarado no se adivina: no-se-puede-saber",
    mudo.rechazo === "no-se-puede-saber",
  );
  comprobar("y va marcado incierto", mudo.incierto);
}
{
  const r = sePuedeCopiarElBordado(de(playera), { ...de(otraPlayera), idTipoPrenda: 1 }, [
    { clavePosicion: "080195", idTipoLogotipo: 1 },
  ]);
  comprobar(
    "un tipo de prenda normal no restringe el logotipo",
    r.rechazo !== "solo-logotipo-tipo-7",
  );
}

console.log("\nRechazo 4 · la posición sin medidas en ESE modelo · UscPersonalizacion.cs:699-707");
/* Cifras del volcado real (2026-10-02): 498 con posiciones, 14 sin ellas —
 * 7 PT_CALZADO, 6 PT_HOSPITA (JQCS…) y 1 PT_BLUSA. Antes del volcado eran 494. */
comprobar(
  "17 de las 593 prendas no tienen posiciones cargadas (3 gorras nuevas de Drive, 2026-10-10)",
  sinPosiciones.length === 17,
  String(sinPosiciones.length),
);
comprobar(
  "y son 7 calzados, 6 hospitalarias y 1 blusa",
  ["PT_CALZADO:7", "PT_HOSPITA:6", "PT_BLUSA:1"].every(
    (x) =>
      sinPosiciones.filter((p) => p.clase === x.split(":")[0]).length === Number(x.split(":")[1]),
  ),
);
comprobar(
  "hay dos playeras con 080195 cargada en XL, una sin ella en 4L",
  Boolean(playera && otraPlayera),
);
{
  const r = sePuedeCopiarElBordado(
    { ...de(bata), clase: "PT_HOSPITA" },
    {
      ...de(bata),
      sku: sinPosiciones.find((p) => p.clase === "PT_HOSPITA" && p.sku !== bata.sku)!.sku,
      clase: "PT_HOSPITA",
    },
    [{ clavePosicion: "080195", descripcionPosicion: "Pecho izquierdo" }],
  );
  comprobar("copiar a una prenda sin catálogo se rechaza", !r.sePuede);
  comprobar("con su propio motivo", r.rechazo === "posicion-sin-medidas");
  comprobar("marcado incierto, no como error", r.incierto);
  comprobar(
    "y el motivo dice que no es la tablet",
    r.motivo.includes("No es una falla de la tablet"),
  );
  comprobar(
    "la falta se llama por su nombre",
    r.posicionesQueNoCaben[0]!.falta === "catalogo-sin-cargar",
  );
}
{
  const conTalla = { ...de(otraPlayera), talla: "XL" };
  const existe = posicionesQueNoCaben(conTalla, [{ clavePosicion: "080195" }]);
  comprobar("una posición real del modelo sí cabe", existe.length === 0);
  const inventada = posicionesQueNoCaben(conTalla, [
    { clavePosicion: "ZZZZZZ", descripcionPosicion: "Posición que no existe" },
  ]);
  comprobar("una que no está en el modelo se reporta", inventada[0]!.falta === "no-existe");
  const talla = posicionesQueNoCaben({ ...conTalla, talla: "4L" }, [{ clavePosicion: "080195" }]);
  comprobar("y una sin medida en esa talla también", talla[0]!.falta === "sin-medida-en-la-talla");
}
{
  const r = sePuedeCopiarElBordado(
    { ...de(playera), talla: "XL" },
    { ...de(otraPlayera), talla: "XL" },
    [{ clavePosicion: "080195", idTipoLogotipo: 1 }],
  );
  comprobar("entre dos playeras con la posición cargada, se puede", r.sePuede, r.motivo);
  comprobar("sin nada marcado incierto", !r.incierto);
}

console.log(fallas === 0 ? "\nFamilia del ERP: todas pasan.\n" : `\n${fallas} fallas.\n`);
process.exit(fallas === 0 ? 0 : 1);
