import { ELECCION_INICIAL, calcularTotales, costoBordadoDe, type Partida } from "@/lib/calculo";
import { PRENDAS } from "@/lib/catalogo-oficial";
import {
  conModeloNuevo,
  conTalla,
  problemasDeLaPartida,
  variantesDelModelo,
} from "@/lib/edicion-pedido";
import { precioOficialDe, conLista } from "@/lib/precio-de-partida";

/* 7-C · Edición total del pedido: cambiar color conserva el bordado, cambiar
 * la lista recotiza, y lo que queda inválido se marca. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const OPC = {
  surtirParcial: false,
  prendasDanadas: false,
  todoMC: false,
  ivaDesglosado: true,
  incluirLogo: true,
  incluirCinta: false,
};

const BORDADO = {
  ...ELECCION_INICIAL,
  modo: "imagen" as const,
  logo: "LOGO-PRUEBA",
  logoNombre: "LOGO-PRUEBA",
  tipo: "BORDADO",
  generado: true,
};

function partidaDe(modelo: string, talla: string, cantidad: number, recorte = false): Partida {
  const prenda = PRENDAS.find((x) => x.sku === modelo)!;
  return {
    id: "p1",
    grupo: "p1",
    modelo,
    descripcion: prenda.descripcion,
    color: prenda.color,
    genero: prenda.genero,
    material: prenda.material,
    mangaBase: prenda.manga,
    lista: "MENUDEO",
    mc: false,
    express: false,
    costoCintas: 0,
    renglones: [
      {
        sku: `${modelo}-${talla}`,
        talla,
        cantidad,
        precio: precioOficialDe(modelo, talla, "MENUDEO"),
        manga: recorte ? "Corta" : "Original",
        recorte,
        elecciones: { "0101PI": { ...BORDADO } },
      },
    ],
  };
}

/* ── Cambiar color conserva el bordado ── */
const camisa = partidaDe("CACSML0A2203C", "32", 3);
const otras = variantesDelModelo(camisa.modelo).filter((v) => v.sku !== camisa.modelo);
comprobar("el modelo tiene otras variantes del mismo genérico", otras.length > 0);
comprobar(
  "todas las variantes comparten los primeros 10 caracteres",
  variantesDelModelo(camisa.modelo).every((v) => v.sku.startsWith("CACSML0A22")),
);
const { partida: cambiada, tallasSinLugar } = conModeloNuevo(camisa, otras[0]!);
comprobar("el modelo cambió", cambiada.modelo === otras[0]!.sku);
comprobar("la cantidad de la talla se conserva", cambiada.renglones[0]?.cantidad === 3);
comprobar(
  "el bordado de la talla sigue (logo, técnica, posición)",
  cambiada.renglones[0]?.elecciones["0101PI"]?.logo === "LOGO-PRUEBA" &&
    cambiada.renglones[0]?.elecciones["0101PI"]?.tipo === "BORDADO",
);
comprobar(
  "el SKU del renglón es el del modelo nuevo",
  cambiada.renglones[0]!.sku.startsWith(otras[0]!.sku),
);
comprobar("ninguna talla se quedó sin lugar", tallasSinLugar.length === 0);
comprobar(
  "el costo del bordado no cambia con el color",
  costoBordadoDe(cambiada) === costoBordadoDe(camisa),
);

/* Una talla que el modelo nuevo no tiene se avisa, no se tira en silencio. */
const conTallaRara = {
  ...camisa,
  renglones: [...camisa.renglones, { ...camisa.renglones[0]!, sku: "X-XXXL", talla: "XXXL" }],
};
const r2 = conModeloNuevo(conTallaRara, otras[0]!);
comprobar(
  "la talla inexistente se reporta",
  r2.tallasSinLugar.some((t) => t.talla === "XXXL"),
);

/* ── Agregar talla hereda el bordado ── */
const masTalla = conTalla(camisa, "40", 2);
const nueva = masTalla.renglones.find((r) => r.talla === "40");
comprobar("agregar talla trae su precio oficial", (nueva?.precio ?? 0) > 0);
comprobar("agregar talla hereda el bordado", nueva?.elecciones["0101PI"]?.logo === "LOGO-PRUEBA");

/* ── Cambiar la lista recotiza ── */
const enMayoreo = conLista([camisa], "MAYOREO")[0]!;
const tMen = calcularTotales([camisa], OPC, "EJERCITO");
const tMay = calcularTotales([enMayoreo], OPC, "EJERCITO");
comprobar(
  "cambiar la lista de la prenda recotiza con el precio oficial",
  enMayoreo.renglones[0]!.precio === precioOficialDe(camisa.modelo, "32", "MAYOREO"),
);
comprobar("y el total cambia", tMen.total !== tMay.total, `${tMen.total} → ${tMay.total}`);
const bordadoAparte = { ...camisa, listaBordado: "MAYOREO" };
comprobar(
  "la lista del bordado aparte solo mueve el bordado",
  calcularTotales([bordadoAparte], OPC, "EJERCITO").subtotalPrendas === tMen.subtotalPrendas,
);

/* ── problemasDeLaPartida ── */
comprobar("una camisa normal no tiene problemas", problemasDeLaPartida(camisa).length === 0);
const overol = partidaDe("OVISMLCA6810C", "40", 2, true);
const pOv = problemasDeLaPartida(overol);
comprobar(
  "OVEROL con corte de manga queda marcado",
  pOv.some((x) => x.tipo === "corte" && /overol/i.test(x.motivo)),
  pOv.map((x) => x.motivo).join(" | "),
);
comprobar(
  "OVEROL sin corte no se marca",
  problemasDeLaPartida(partidaDe("OVISMLCA6810C", "40", 2)).length === 0,
);
comprobar(
  "una prenda sin piezas se marca",
  problemasDeLaPartida(partidaDe("CACSML0A2203C", "32", 0)).some((x) => x.tipo === "sin-piezas"),
);
comprobar(
  "una lista fuera de las del cliente se marca",
  problemasDeLaPartida(enMayoreo, ["MENUDEO"]).some((x) => x.tipo === "lista"),
);

console.log(fallas === 0 ? "\nEdición del pedido: todas pasan." : `\n${fallas} FALLAS`);
if (fallas > 0) process.exit(1);
