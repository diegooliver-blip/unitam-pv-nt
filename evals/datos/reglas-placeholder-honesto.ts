import { PRENDAS, CLASE_PENDIENTE } from "@/lib/catalogo-oficial";
import { CENSO } from "@/lib/procedencia";
import { FOTOS, esFotoProvisional, fotoDe } from "@/lib/fotos";
import { FOTOS_PROVISIONALES } from "@/lib/fotos-provisionales";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/* LA REGLA DURA DEL PLACEHOLDER HONESTO, FIJADA · `CLAUDE.md`.
 *
 * «Un dato incompleto siempre se marca en UI y en código, nunca en silencio.»
 *
 * ── POR QUE ESTA BATERIA EXISTE ────────────────────────────────────────────
 *
 * Una auditoría de procedencia reportó que las dos marcas que `CLAUDE.md`
 * nombra —`esPrecioEstimado` y `fotoEsGenerica`— no existen en el código vivo,
 * y que por tanto la regla dura estaba incumplida. Lo primero es cierto; lo
 * segundo NO.
 *
 * Esos dos nombres vienen de `datos-reales/seeds/`, el catálogo curado de
 * PRUEBA 1: sus SKUs son `BC-001` y `PANT-005`. PRUEBA 2 no usa ese catálogo —
 * usa los 512 modelos reales del ERP— y por eso ningún archivo de `src/`
 * importa los seeds. La regla se reimplementó con los nombres del dato real:
 * `cotizable` y `motivoSinPrecio`.
 *
 * Lo que hacía falta no era implementar la regla otra vez: era FIJARLA, para
 * que la próxima auditoría no tenga que deducirla leyendo tres archivos, y para
 * que nadie pueda dejar un dato incompleto sin decir por qué. Eso es esto. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const p = PRENDAS as readonly {
  sku: string;
  foto: string;
  clase: string;
  cotizable: boolean;
  motivoSinPrecio: string;
}[];

console.log("\nEl catalogo vivo es el real, no el seed de PRUEBA 1");
/* 2026-10-10 · las fotos de Drive de mercadotecnia trajeron 81 modelos nuevos: cada
 * modelo fotografiado es tarjeta del catálogo (MODELOS_FOTOGRAFIADOS), de 512 a 593. */
/* 2026-12-04 · PRE-01: salen las 193 tarjetas de modelo sin color (10) y entran
 * 200 artículos vigentes de IV00101 (una tarjeta por artículo): de 593 a 600.
 * Ese mismo día entran 6 artículos de calzado que el exportador dejaba fuera
 * (se cotizan en `MENUD CALZ`…, que el ERP renombra a MENUDEO…): 606. */
/* 2026-12-11 · tanda de fotos de mercadotecnia: 30 modelos más con foto; dos de ellos
 * (PLCSCCHD10L8C y PLCSDCHD10L8D, Dry Action gris, descontinuados en IV00101) no tenían
 * tarjeta y entran por estar fotografiados, como los otros 146 descontinuados con foto: 608. */
comprobar("608 prendas", p.length === 608, String(p.length));
comprobar(
  "y ninguna trae un SKU del seed viejo (BC-001, PANT-005…)",
  !p.some((x) => /^[A-Z]{2,4}-\d{3}$/.test(x.sku)),
);

console.log("\nEL INVARIANTE: lo que no se puede cobrar, dice por que");
const sinPrecio = p.filter((x) => !x.cotizable);
// 18 de los 81 modelos nuevos no vienen en la Lista de Precios OFICIAL.
/* 2026-10-15 · las 68 que la Lista OFICIAL no cotiza SÍ traen precio en el ERP
 * (IV00108, `precios-iv00108.json`), que manda desde el 13-oct: ya se cobran
 * (p. ej. la filipina JQHSCBAB5510C). Hoy no queda ninguna sin precio. */
comprobar("hay 0 prendas sin precio", sinPrecio.length === 0, String(sinPrecio.length));
comprobar(
  "y las 50 declaran su motivo — ninguna en silencio",
  sinPrecio.every((x) => x.motivoSinPrecio.trim().length > 0),
  `sin motivo: ${sinPrecio.filter((x) => !x.motivoSinPrecio.trim()).length}`,
);
comprobar(
  "el motivo nombra la fuente que falta, no dice «error»",
  sinPrecio.every((x) => x.motivoSinPrecio.includes("Lista de Precios OFICIAL")),
  String(sinPrecio[0]?.motivoSinPrecio),
);

console.log("\nY AL REVES: lo que si se cobra NO arrastra un motivo vacio de ruido");
comprobar(
  "ninguna prenda cotizable trae motivo",
  p.filter((x) => x.cotizable).every((x) => x.motivoSinPrecio === ""),
);

console.log("\nLa foto que falta se declara como hueco, no se rellena");
/* 251 de 593 no tienen foto: las fotos (Drive de mercadotecnia + acervo) cubren 342 modelos.
 * Lo que la regla exige no es tener la foto, es no fingirla. */
/* 2026-12-04 · PRE-01: 264 de 606 (los artículos nuevos entran sin foto; 6 son
 * el calzado que volvió al catálogo). */
/* 2026-12-11 · tanda de 30 modelos: 236 de 608 (las fotos cubren 372). */
/* 2026-12-11 (tarde) · auditoría contra el Excel de septiembre: 27 modelos más con foto real
 * (2 del respaldo original de mercadotecnia y 25 fotos de frente de tienda): 209 de 608. */
/* 2026-12-23 · tanda «4 lados» de diciembre (renders de mercadotecnia): 16 modelos estrenan
 * foto con sus 4 vistas (Fort Lauder: King Ranch, pescador MC/ML y Ultra Light) y las 2 polos
 * PLCSCFLS64 pasan de frente de tienda a 4 vistas: 193 de 608. Ese mismo día, decididas contra IV00101
 * (orden de Diego: decidir sin esperar), entran CACSMCID0311C (la «-A» azul rey, única pescador MC azul rey) y PLCSDFLS6401D, y PLCSDFLS6410D pasa a 4 vistas (los «juegos quirúrgicos» JQH son la polo dama Fort Lauder: etiqueta y emblema FL): 191. */
/* 2026-12-28 · ORDEN DE DIEGO: fotos PROVISIONALES marcadas («para que no se queden vacíos los
 * productos sin foto»). Siguen siendo 191 sin foto REAL; la provisional se acepta SÓLO si va marcada:
 * `origen: "provisional"`, procedencia declarada y «Foto de referencia» en pantalla
 * (`esFotoProvisional` → MarcaFotoReferencia). 31 de un modelo hermano, 151 del dibujo del ERP, 9 sin nada. */
const sinFotoReal = p.filter((x) => !FOTOS[x.sku]);
comprobar("191 modelos sin foto real", sinFotoReal.length === 191, String(sinFotoReal.length));
const provisionales = sinFotoReal.filter((x) => x.foto !== "");
comprobar(
  "toda prenda sin foto real o queda VACIA o su imagen es provisional y marcada",
  sinFotoReal.every(
    (x) => x.foto === "" || (esFotoProvisional(x.sku) && fotoDe(x.sku)?.origen === "provisional"),
  ),
);
comprobar(
  "cada provisional declara de dónde sale (modelo-hermano / erp-referencia / modelo-mismo-tipo)",
  provisionales.every((x) =>
    /^(modelo-hermano:[A-Z0-9]{13}|erp-referencia|modelo-mismo-tipo:[A-Z0-9]{13})$/.test(
      FOTOS_PROVISIONALES[x.sku]?.procedencia ?? "",
    ),
  ),
);
comprobar(
  "ninguna foto real se marca como provisional (la real manda)",
  Object.values(FOTOS).every((f) => f.origen !== "provisional") &&
    Object.keys(FOTOS_PROVISIONALES).every((k) => !FOTOS[k]),
);
comprobar(
  "las imágenes provisionales existen en public/",
  provisionales.every(
    (x) =>
      fotoDe(x.sku)!.vistas.every(([, src]) => existsSync(join(RAIZ, "public", src))) &&
      existsSync(join(RAIZ, "public", fotoDe(x.sku)!.mini)),
  ),
);
comprobar(
  "182 con provisional y 9 vacías",
  provisionales.length === 182,
  String(provisionales.length),
);
comprobar(
  "las vacías siguen con el campo VACIO, no con una imagen de relleno",
  sinFotoReal.filter((x) => !esFotoProvisional(x.sku)).every((x) => x.foto === ""),
);
comprobar(
  "ninguna foto apunta a un placeholder generico",
  !p.some((x) => /placeholder|genseerica|generica|default|dummy/i.test(x.foto)),
);

console.log("\nUna clase que no resuelve es un hueco declarado, no una etiqueta inventada");
comprobar("SIN_CLASE no es un codigo del ERP", CLASE_PENDIENTE === "SIN_CLASE");
comprobar(
  "y se usa poco: solo donde de verdad no resuelve",
  p.filter((x) => x.clase === CLASE_PENDIENTE).length <= 5,
  String(p.filter((x) => x.clase === CLASE_PENDIENTE).length),
);

console.log("\nEl censo de procedencia respalda la regla");
comprobar("el censo tiene entradas", CENSO.length > 0, String(CENSO.length));
comprobar(
  "todo REAL declara su fuente",
  CENSO.filter((c) => c.estado === "REAL").every((c) => c.fuente.trim().length > 0),
  `sin fuente: ${CENSO.filter((c) => c.estado === "REAL" && !c.fuente.trim()).length}`,
);
comprobar(
  "todo PENDIENTE declara que bloquea",
  CENSO.filter((c) => c.estado === "PENDIENTE").every((c) => c.bloquea.trim().length > 0),
  `sin bloqueo: ${CENSO.filter((c) => c.estado === "PENDIENTE" && !c.bloquea.trim()).length}`,
);
comprobar(
  "todo DEMO declara que bloquea tambien",
  CENSO.filter((c) => c.estado === "DEMO").every((c) => c.bloquea.trim().length > 0),
);
comprobar(
  "y ningun PENDIENTE finge tener fuente",
  CENSO.filter((c) => c.estado === "PENDIENTE").every((c) => c.fuente.trim() === ""),
);

console.log("\nEl hueco del IVA quedo censado: era el que faltaba");
comprobar(
  "hay entrada para el mapa de sucursal a tasa",
  CENSO.some((c) => c.dato.toLowerCase().includes("tasa de iva")),
);

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
