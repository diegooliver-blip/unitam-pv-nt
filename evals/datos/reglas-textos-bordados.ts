import {
  anchoDelErpCm,
  armarNombresXml,
  caracteresMaxDelErp,
  caracteresNoValidos,
  espaciosImaginarios,
  initCapRechaza,
  LARGO_MAX_TEXTO,
  LETRAS_ACTIVAS,
  LETRAS_DEL_ERP,
  LETRAS_PARA_TEXTO,
  limitesDeCaracteresDelErp,
  longitudDeLetra,
  MENSAJE_FALTA_LETRA_O_COLOR,
  NOMBRE_MANGA_CORTA,
  nombresConMangaCorta,
  revisarRenglon,
  soloAdmiteInicial,
} from "@/lib/erp/textos-bordados";
import { renglonEfectivo, TEXTO_INICIAL } from "@/lib/bordado";
import { HILOS_DISPONIBLES, cveColorDelErp } from "@/lib/catalogo-hilos";
import { nombresDelPedido } from "@/lib/erp/pedido-nt/armar";

/* Textos bordados (2026-10-06). Citas en src/lib/erp/textos-bordados.ts:
 * EditorPedido.cs:2130-2178 · PedidosCRUDRepository.cs:305-334 ·
 * spu_Pedidos_Ins_Upd.sql:856-893, :1240-1260 · UscGridPedidosAdv.cs:1031-1097 ·
 * UscGridNombres.cs:561-689 · UscPedidosEdit.cs:1868-1911 ·
 * Usp_ObtieneCaracteresTextosPrendas:34-71 · dbo.InitCap · spu_pvCatLetras_Lkp. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

/* Catálogo */
comprobar("35 letras en pvcatletras", LETRAS_DEL_ERP.length === 35, String(LETRAS_DEL_ERP.length));
comprobar("22 activas (status S)", LETRAS_ACTIVAS.length === 22, String(LETRAS_ACTIVAS.length));
comprobar(
  "16 para texto en prenda (activas con caracteres); las PIN 20-25 fuera",
  LETRAS_PARA_TEXTO.length === 16 && !LETRAS_PARA_TEXTO.some((l) => ["20", "25"].includes(l.cve)),
  String(LETRAS_PARA_TEXTO.length),
);
comprobar("longitud de «Normal Chica 7mm» (14) = 34", longitudDeLetra("14") === 34);

/* Caracteres */
comprobar("«Ana» válido en 14", caracteresNoValidos("Ana", "14").length === 0);
comprobar(
  "«~» no está en 14 (sí la Ñ y los acentos)",
  caracteresNoValidos("A~", "14").includes("~") && caracteresNoValidos("Ñúñez", "14").length === 0,
);
comprobar("letra PIN 20 rechaza todo", caracteresNoValidos("A", "20").length === 1);
comprobar("espacios imaginarios «Juan Perez» = 3+4", espaciosImaginarios("Juan Perez") === 7);
const ancho = anchoDelErpCm("Juan", "14");
comprobar("ancho del ERP se calcula con el catálogo", ancho != null && ancho > 0, String(ancho));
comprobar("ancho null si hay caracteres fuera de catálogo", anchoDelErpCm("J~", "14") === null);

/* Mayúsculas · dbo.InitCap */
comprobar("cursiva 15 sólo inicial", soloAdmiteInicial("15") && !soloAdmiteInicial("14"));
comprobar("«Juan Perez» pasa InitCap", !initCapRechaza("Juan Perez"));
comprobar("«JUAN» no pasa InitCap", initCapRechaza("JUAN"));
comprobar("«JuAn» no pasa InitCap", initCapRechaza("JuAn"));
comprobar(
  "borde literal: «Ana B» no pasa (inicial en el último carácter)",
  initCapRechaza("Ana B"),
);
comprobar("«Ana Bo» pasa", !initCapRechaza("Ana Bo"));

/* Renglón */
const conClave = HILOS_DISPONIBLES.find((h) => cveColorDelErp(h.clave) != null)!;
comprobar("hay hilos con cve_color del ERP", !!conClave);
const ok = revisarRenglon({ renglon: 1, texto: "Ana", cveLetra: "14", hiloIris: conClave.clave });
comprobar("renglón válido sin bloqueos", ok.bloqueos.length === 0, ok.bloqueos.join(" | "));
const sinLetra = revisarRenglon({
  renglon: 2,
  texto: "Ventas",
  cveLetra: null,
  hiloIris: conClave.clave,
});
comprobar(
  "sin letra bloquea con el mensaje del ERP",
  sinLetra.bloqueos.includes(MENSAJE_FALTA_LETRA_O_COLOR[2]),
);
const largo = revisarRenglon({
  renglon: 1,
  texto: "a".repeat(51),
  cveLetra: "14",
  hiloIris: conClave.clave,
});
comprobar(
  "51 caracteres bloquea (varchar 50)",
  largo.bloqueos.some((m) => m.includes(String(LARGO_MAX_TEXTO))),
);
const pasaLongitud = revisarRenglon({
  renglon: 1,
  texto: "a".repeat(35),
  cveLetra: "14",
  hiloIris: conClave.clave,
});
comprobar("pasar la longitud de la letra es aviso, no bloqueo", pasaLongitud.avisos.length > 0);
const mayus = revisarRenglon({
  renglon: 1,
  texto: "ANA",
  cveLetra: "15",
  hiloIris: conClave.clave,
});
comprobar(
  "ANA en cursiva bloquea",
  mayus.bloqueos.some((m) => m.includes("primer caracter")),
);
const noCabe = revisarRenglon({
  renglon: 1,
  texto: "Juan Perez Lopez",
  cveLetra: "14",
  hiloIris: conClave.clave,
  anchoDisponibleCm: 2,
});
comprobar(
  "no cabe en 2 cm bloquea",
  noCabe.bloqueos.some((m) => m.includes("sobrepasa")),
);

/* Modelo compatible */
const t1 = { ...TEXTO_INICIAL, texto: "Ana", hiloClave: "X", tipoLetra: "14" };
comprobar(
  "sin porRenglon hereda hilo y letra",
  renglonEfectivo(t1, 2).tipoLetra === "14" && renglonEfectivo(t1, 0).hiloClave === "X",
);
const t2 = { ...t1, porRenglon: [{ hiloClave: null, tipoLetra: "17" }] };
comprobar(
  "porRenglon manda sobre lo general",
  renglonEfectivo(t2, 0).tipoLetra === "17" && renglonEfectivo(t2, 0).hiloClave === "X",
);

/* XML pNombres */
const vacio = { texto: "", cveLetra: null, hiloIris: null };
const r = (texto: string) => ({ texto, cveLetra: "14", hiloIris: conClave.clave });
const { xml, faltas } = armarNombresXml([
  { consecutivo: 1, renglones: [r("Ana"), r("Ventas"), vacio] },
]);
const cve = cveColorDelErp(conClave.clave)!;
comprobar("XML sin faltas", faltas.length === 0, faltas.join("; "));
comprobar(
  "atributos en el orden de PedidosCRUDRepository.cs:331",
  xml ===
    `<Nombres><Nombre Consecutivo="1" Nombre="Ana" Departamento="Ventas" ColorN="${cve}" LetraN="14" ColorD="${cve}" LetraD="14" Texto3="" ColorT3="" LetraT3="" /></Nombres>`,
  xml ?? "",
);
const sinColor = armarNombresXml([
  {
    consecutivo: 1,
    renglones: [{ texto: "Ana", cveLetra: "14", hiloIris: "NO-EXISTE" }, vacio, vacio],
  },
]);
comprobar("hilo sin cve_color → falta declarada", sinColor.faltas.length > 0);
const repetido = armarNombresXml([
  { consecutivo: 1, renglones: [r("A"), vacio, vacio] },
  { consecutivo: 1, renglones: [r("B"), vacio, vacio] },
]);
comprobar(
  "consecutivo repetido → falta (SP :884-893)",
  repetido.faltas.some((f) => f.includes("repetido")),
);
const manga = nombresConMangaCorta([{ consecutivo: 4, renglones: [r("A"), vacio, vacio] }], true);
comprobar(
  "MANGA CORTA va con consecutivo máx+1",
  manga[1].consecutivo === 5 && manga[1].renglones[0].texto === NOMBRE_MANGA_CORTA,
);
const soloManga = armarNombresXml(nombresConMangaCorta([], true));
comprobar(
  "MANGA CORTA sin color ni letra y sin faltas",
  soloManga.faltas.length === 0 &&
    soloManga.xml!.includes('Nombre="MANGA CORTA" Departamento="" ColorN="" LetraN=""'),
  soloManga.xml ?? "",
);

/* armar.ts */
const partida = (bordados: unknown[], manga: "Original" | "Corta" = "Original") =>
  [{ renglones: [{ bordados, manga, recorte: false }] }] as never;
const bText = {
  modo: "texto",
  texto: { ...TEXTO_INICIAL, texto: "Ana\nVentas", hiloClave: conClave.clave, tipoLetra: "14" },
};
const campo = nombresDelPedido(partida([bText]), true, false) as {
  valor?: unknown;
  pendiente?: boolean;
};
comprobar("armar.ts: texto completo → pNombres con valor", !campo.pendiente, JSON.stringify(campo));
const sinLetraCampo = nombresDelPedido(
  partida([{ ...bText, texto: { ...bText.texto, tipoLetra: null } }]),
  true,
  false,
) as { pendiente?: boolean };
comprobar("armar.ts: sin letra → PENDIENTE", sinLetraCampo.pendiente === true);
const nada = nombresDelPedido(partida([]), false, false) as {
  pendiente?: boolean;
  valor?: unknown;
};
comprobar("armar.ts: sin textos ni manga corta → null", !nada.pendiente);

/* R6b · La guía de caracteres máximos (pvcatLetrasDetalle, 121 filas). La fila
 * se elige por letra, ancho EXACTO y may/min (0 mayúsculas, 1 con minúsculas,
 * 2 ambos): Usp_ObtieneCaracteresTextosPrendas, bloque comentado, y la v2. */
const lim = (cve: string, ancho: number) => limitesDeCaracteresDelErp(cve, ancho);
comprobar(
  "guía: Normal Chica (14) en 13 cm → 34 con mayúsculas o minúsculas (MayMin 2)",
  lim("14", 13).mayusculas === 34 && lim("14", 13).minusculas === 34,
);
comprobar(
  "guía: Normal Grande (17) en 10 cm → 18 en mayúsculas, 22 con minúsculas",
  lim("17", 10).mayusculas === 18 && lim("17", 10).minusculas === 22,
);
comprobar(
  "guía: la del texto sale de su may/min (M2)",
  caracteresMaxDelErp("17", 10, "JUAN PEREZ") === 18 &&
    caracteresMaxDelErp("17", 10, "Juan Perez") === 22,
);
comprobar(
  "guía: Cursiva Chica (15) en 5.5 cm sólo tiene fila con minúsculas (10)",
  lim("15", 5.5).mayusculas === null && lim("15", 5.5).minusculas === 10,
);
comprobar(
  "guía: sin fila para el ancho (9 cm) o la letra (PIN 20) → null, no se interpola",
  caracteresMaxDelErp("14", 9, "Juan") === null &&
    caracteresMaxDelErp("20", 13, "JUAN") === null &&
    caracteresMaxDelErp(null, 13, "JUAN") === null,
);
/* Tres casos reales: la guía y la medida (R5, lo que el ERP sí rechaza) no
 * siempre coinciden. Manda la medida; la guía sólo avisa. */
const caso = (texto: string, cve: string, ancho: number) => ({
  cabe: (anchoDelErpCm(texto, cve) ?? Infinity) <= ancho,
  enGuia: texto.length <= (caracteresMaxDelErp(cve, ancho, texto) ?? Infinity),
});
const c1 = caso("sistemas5689d", "14", 13);
comprobar("caso 1 · «sistemas5689d», 14, 13 cm: cabe y está en la guía", c1.cabe && c1.enGuia);
const c2 = caso("MARIA GUADALUPE HERNANDEZ MARTINEZ", "14", 13);
comprobar(
  "caso 2 · 34 mayúsculas, 14, 13 cm: la guía lo da por bueno y NO cabe (16.4 cm)",
  !c2.cabe && c2.enGuia,
);
const c3 = caso("JUAN CARLOS PEREZ LOPEZ", "17", 10);
comprobar(
  "caso 3 · 23 mayúsculas, 17, 10 cm: ni cabe ni está en la guía (18)",
  !c3.cabe && !c3.enGuia,
);
const c4 = caso("i".repeat(40), "14", 13);
comprobar(
  "caso límite · 40 «i», 14, 13 cm: cabe (7.9 cm) y pasa la guía (34)",
  c4.cabe && !c4.enGuia,
);
comprobar(
  "la guía no bloquea: revisarRenglon no la usa",
  !revisarRenglon({
    renglon: 1,
    texto: "i".repeat(40),
    cveLetra: "14",
    hiloIris: null,
    anchoDisponibleCm: 13,
  }).bloqueos.some((m) => /guía/i.test(m)),
);

if (fallas > 0) {
  console.error(`\n${fallas} regla(s) de textos bordados fallaron.`);
  process.exit(1);
}
console.log("\nTextos bordados: todas las reglas pasan.");
