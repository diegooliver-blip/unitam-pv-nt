import {
  ajustesAlBastidor,
  ajustarAlAro,
  avisoAjustadoAlAro,
  conProporcion,
  maximoEnElAro,
  medidaConRueda,
  leerCm,
  lineaDeTallasQueCaben,
  topeMasChicoCm,
  AVISO_NO_CONTINUA,
  avisoFueraDeLimite,
  leyendaFueraDelBastidor,
  medidaSugerida,
  medidasFueraDelBastidor,
  tamanoPorTarjetas,
  revisarMedidaLibre,
  tipoLogotipoDeTecnica,
  veredictosPorActualizar,
  type VeredictoDelBastidor,
} from "@/lib/medida-libre";
import { medidaDelCatalogo, type MedidaDeTalla } from "@/lib/erp/medida-de-la-posicion";
import { filasDePartida, paraLevantarDelEstudio } from "@/lib/menu-de-tamano";
import type { Eleccion, Partida, RenglonTalla } from "@/lib/calculo";
import { claveLogotipo, cmDeTamano, type PosicionPrevia } from "@/lib/bordado";
import { escalonCobrado } from "@/lib/escalon-cobrado";
import { armarAltaDelLogotipo, entradaDesdeEleccion } from "@/lib/alta-nt/armar";
import { medidaDelAjuste } from "@/components/flujo/ficha-del-pedido";
import { readFileSync } from "node:fs";

/* MEDIDA LIBRE CON LÍMITE DEL BASTIDOR (Diego, 2026-10-15) · `lib/medida-libre.ts`.
 * Clasificación: `derivarTamano` (ManualMedidasEditor.cs:1828-1899).
 * Límite: `ValidaMedidaPosicionTalla` (:2797-2869) + `ValidaMedida` (:599-683).
 * Casos reales del catálogo local (verificados por SQL en
 * `reglas-medida-de-la-posicion.ts`): polo PLCSTPCJ63, 0803A0 CH = aro 13. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}

const POLO = "PLCSTPCJ63";
const enPolo = (clave: string) => (t: string) => medidaDelCatalogo(clave, t, POLO);

console.log("\nLeer lo escrito");
comprobar("«12.5» → 12.5", leerCm("12.5") === 12.5);
comprobar("«12,5» → 12.5", leerCm("12,5") === 12.5);
comprobar("vacío y «abc» → null", leerCm("") === null && leerCm("abc") === null);
comprobar("cero no es medida", leerCm("0") === null);

console.log("\nClasificar (misma derivarTamano que el alta y el precio)");
comprobar("Bordado → TipoLogotipo 1", tipoLogotipoDeTecnica("Bordado") === 1);
comprobar("Parche no deriva", tipoLogotipoDeTecnica("Parche") === null);
const ch = revisarMedidaLibre(10, 6, "Bordado", ["CH"], enPolo("0803A0"));
comprobar("10 × 6 → chico (≤13)", ch.tamano === "chico", String(ch.tamano));
const md = revisarMedidaLibre(15, 10, "Bordado", [], () => null);
comprobar("15 × 10 → mediano (13.1-20)", md.tamano === "mediano", String(md.tamano));
const gd = revisarMedidaLibre(25, 10, "Bordado", [], () => null);
comprobar("25 × 10 → grande (>20)", gd.tamano === "grande", String(gd.tamano));

/* 2026-12-14 · Con aro el NT prueba CADA PUNTO del contorno contra el círculo
 * (MME:530-538), no sólo el lado mayor. Aquí se fijaba la caja sola («13 × 6.5
 * cabe en aro 13») y el cierre rechazaba lo que el estudio ofrecía. Sin
 * contorno se supone la caja llena: en aro 13, 2:1 da 11.6 × 5.8 y 1:1 da 9.1. */
console.log("\nLímite de la posición × talla (estricto, sin tolerancia)");
comprobar(
  "10 × 8 en aro 13 (0803A0 CH): cabe",
  ch.cabe && revisarMedidaLibre(10, 8, "Bordado", ["CH"], enPolo("0803A0")).cabe,
);
comprobar(
  "13 × 8 en aro 13 con la caja llena: NO cabe (las esquinas salen del círculo)",
  !revisarMedidaLibre(13, 8, "Bordado", ["CH"], enPolo("0803A0")).cabe,
);
const ex = revisarMedidaLibre(13.1, 8, "Bordado", ["CH"], enPolo("0803A0"));
comprobar("13.1 × 8 en aro 13: NO cabe", !ex.cabe && ex.tallasQueExceden[0] === "CH");
comprobar(
  "dice el máximo: 13.0 cm de diámetro",
  ex.primera?.maximo === "13.0 cm de diámetro",
  ex.primera?.maximo,
);
const ley = leyendaFueraDelBastidor("Pecho izquierdo", 13.1, 8, ex);
comprobar(
  "leyenda con las palabras de Diego",
  ley.startsWith(
    "No se puede poner 13.1 × 8.0 cm en este bastidor: el máximo en pecho izquierdo talla CH es 13.0 cm de diámetro",
  ),
  ley,
);
comprobar(
  "alto por encima en aro solo también cuenta (lado mayor)",
  !revisarMedidaLibre(5, 14, "Bordado", ["CH"], enPolo("0803A0")).cabe,
);

console.log("\nTalla sin medida del ERP: se permite y se marca (2026-10-07)");
const xs = revisarMedidaLibre(30, 30, "Bordado", ["XS"], enPolo("0803A0"));
comprobar("0803A0 XS sin medida: cabe", xs.cabe);
comprobar("y se marca XS", xs.tallasSinMedida.includes("XS"));
const mix = revisarMedidaLibre(14, 8, "Bordado", ["XS", "CH"], enPolo("0803A0"));
comprobar(
  "una talla que no lo permite basta (CH)",
  !mix.cabe && mix.tallasQueExceden.join() === "CH",
);

console.log("\nMedida sugerida (Diego, 2026-10-16): llega llena y cae en un tamaño");
{
  const aro13 = enPolo("0803A0"); // CH: aro 13
  const sCh = medidaSugerida("chico", 10 / 6, "Bordado", ["CH"], aro13);
  comprobar(
    "chico en aro 13, 10:6 → 11 × 6.6 (inscrito en el aro), Chico, cabe",
    !!sCh &&
      sCh.tamano === "chico" &&
      sCh.anchoCm === 11 &&
      sCh.altoCm === 6.6 &&
      revisarMedidaLibre(sCh.anchoCm, sCh.altoCm, "Bordado", ["CH"], aro13).cabe,
    JSON.stringify(sCh),
  );
  const sGd = medidaSugerida("grande", 10 / 6, "Bordado", ["CH"], aro13);
  comprobar(
    "grande no cabe en aro 13: queda la más grande que sí (Chico, cabe)",
    !!sGd &&
      sGd.tamano === "chico" &&
      revisarMedidaLibre(sGd.anchoCm, sGd.altoCm, "Bordado", ["CH"], aro13).cabe,
    JSON.stringify(sGd),
  );
  const libre = () => null;
  const sMd = medidaSugerida("mediano", 1, "Bordado", [], libre);
  comprobar(
    "mediano sin tope de posición: el máximo de Mediano (20 × 20)",
    sMd?.tamano === "mediano" && sMd.anchoCm === 20 && sMd.altoCm === 20,
    JSON.stringify(sMd),
  );
  const sG2 = medidaSugerida("grande", 2, "Bordado", [], libre);
  comprobar(
    "grande sin tope: la más chica que ya es Grande (no se inventa tope)",
    sG2?.tamano === "grande" && sG2.anchoCm === 20.1,
    JSON.stringify(sG2),
  );
  /* TRES MEDIDAS (Diego, 2026-11-25 noche: «sólo 3 medidas: CHICO hasta 13,
   * MEDIANO de 13 a 20 y GRANDE hasta 28… para pecho sólo existe BORDADO
   * CHICO»). SUSTITUYE las tarjetas escaladas (pecho izq. XS: Chico 8.5,
   * Mediano 10.7, Grande 13; maxCm × 0.65 / 0.82 / 1). Ahora la tarjeta es el
   * máximo del rango que cabe en la posición (`cmDeTamano`). */
  const T = { chico: 13, mediano: null, grande: null };
  const tCh = medidaSugerida("chico", 2, "Bordado", ["CH"], aro13, T);
  comprobar(
    "pecho (aro 13) · Chico con logo 2:1 → 11.6 × 5.8 (lo más grande que cabe en el aro), Chico",
    tCh?.anchoCm === 11.6 && tCh.altoCm === 5.8 && tCh.tamano === "chico",
    JSON.stringify(tCh),
  );
  const tMd = medidaSugerida("mediano", 2, "Bordado", ["CH"], aro13, T);
  comprobar(
    "pecho · Mediano no existe: queda el máximo de Chico (11.6 × 5.8), Chico",
    tMd?.anchoCm === 11.6 && tMd.altoCm === 5.8 && tMd.tamano === "chico",
    JSON.stringify(tMd),
  );
  comprobar(
    "pecho · 13 × 13 es Chico; 13.1 ya no existe en la posición (null)",
    tamanoPorTarjetas(13, 13, T) === "chico" && tamanoPorTarjetas(13.1, 5, T) === null,
  );
  const E = { chico: 13, mediano: 20, grande: 28 };
  const libre28 = () => null;
  const eMd = medidaSugerida("mediano", 2, "Bordado", [], libre28, E);
  const eGd = medidaSugerida("grande", 2, "Bordado", [], libre28, E);
  comprobar(
    "espalda (13/20/28) · Mediano → 20 × 10, Mediano; Grande → 28 × 14, Grande",
    eMd?.anchoCm === 20 &&
      eMd.altoCm === 10 &&
      eMd.tamano === "mediano" &&
      eGd?.anchoCm === 28 &&
      eGd.altoCm === 14 &&
      eGd.tamano === "grande",
    JSON.stringify({ eMd, eGd }),
  );
  comprobar(
    "rangos por lado mayor: 13 Chico · 13.1 Mediano · 20 Mediano · 20.1 Grande · 28 Grande · 28.1 nada",
    tamanoPorTarjetas(13, 1, E) === "chico" &&
      tamanoPorTarjetas(13.1, 1, E) === "mediano" &&
      tamanoPorTarjetas(20, 1, E) === "mediano" &&
      tamanoPorTarjetas(20.1, 1, E) === "grande" &&
      tamanoPorTarjetas(28, 1, E) === "grande" &&
      tamanoPorTarjetas(28.1, 1, E) === null,
  );
  const M18 = { chico: 13, mediano: 18, grande: null };
  comprobar(
    "posición de 18: Chico y Mediano (Mediano hasta 18); Grande no existe",
    tamanoPorTarjetas(18, 1, M18) === "mediano" && tamanoPorTarjetas(18.1, 1, M18) === null,
  );
  comprobar(
    "la proporción se respeta (ancho/alto ≈ 2)",
    !!tCh && Math.abs(tCh.anchoCm / tCh.altoCm - 2) < 0.05,
  );
  const vert = medidaSugerida("chico", 0.5, "Bordado", ["CH"], aro13);
  comprobar(
    "arte vertical (1:2): el alto manda, 5.8 × 11.6",
    vert?.altoCm === 11.6 && vert.anchoCm === 5.8,
    JSON.stringify(vert),
  );
}

console.log("\nFuera del bastidor AVISA, no bloquea (Diego, 2026-10-16)");
const EL = {
  modo: "imagen",
  logo: "LOGO1",
  arteDelCliente: false,
  tamano: "mediano",
  tipo: "Bordado",
  texto: { texto: "" },
  generado: false,
} as unknown as Eleccion;
const arte = (anchoCm: number, altoCm: number) => ({
  aro: null,
  anchoCm,
  altoCm,
  vertices: [],
  segmentos: [],
  claveTamano: "",
  confianza: 0,
  anchoPx: 0,
  altoPx: 0,
  medidaFijada: true,
  posicionAjuste: "0803A0",
});
const partida = (a: number, h: number) =>
  ({
    id: "P1",
    modelo: POLO,
    descripcion: "Polo",
    renglones: [
      {
        sku: "PLCSTPCJ6316C",
        talla: "CH",
        cantidad: 2,
        elecciones: { "0803A0": { ...EL, arte: arte(a, h) } },
      } as unknown as RenglonTalla,
    ],
  }) as unknown as Partida;
const fuera = medidasFueraDelBastidor([partida(14, 8)]);
comprobar("14 × 8 en la polo CH: se detecta (aviso)", fuera.length === 1, fuera[0]?.que);
comprobar(
  "10 × 8 en la polo CH: sin aviso",
  medidasFueraDelBastidor([partida(10, 8)]).length === 0,
);
const sinFijar = partida(14, 8);
(sinFijar.renglones[0]!.elecciones["0803A0"]!.arte as { medidaFijada?: boolean }).medidaFijada =
  false;
comprobar(
  "sin medida escrita no revisa (la del ajuste ya encuadra)",
  medidasFueraDelBastidor([sinFijar]).length === 0,
);
const lv = paraLevantarDelEstudio([partida(14, 8)]);
const lvM = lv.find((l) => l.id === "medida");
comprobar(
  "«Para levantar»: la medida fuera del bastidor FALTA (Diego, 2026-11-24, orden 11)",
  lvM?.listo === false && lvM.detalle.includes(AVISO_NO_CONTINUA),
  lvM?.detalle,
);
{
  const v = veredictosPorActualizar(
    [{ clave: "0803A0", tallas: ["CH"], eleccion: { ...EL, arte: arte(14, 8) } as Eleccion }],
    (f, t) => medidaDelCatalogo(f.clave, t, POLO),
    "local",
    () => "Pecho izquierdo",
  )[0]!.bastidor;
  const aviso = avisoFueraDeLimite(v);
  comprobar(
    "el aviso que viaja con la elección (medidaFueraDeLimite)",
    !!aviso && aviso.startsWith("No se puede poner 14.0 × 8.0 cm") && aviso.endsWith(AVISO_NO_CONTINUA),
    aviso,
  );
  comprobar(
    "si cabe, no hay aviso",
    avisoFueraDeLimite({ ...v, cabe: true, que: null }) === undefined,
  );
}
comprobar(
  "y sin aviso con la medida corregida",
  paraLevantarDelEstudio([partida(12, 8)]).find((l) => l.id === "medida")?.avisa === false,
);

console.log("\nUna sola fuente: veredicto guardado con la medida viva (2026-10-15)");
/* El ERP vivo puede dar otra medida que el catálogo local. Aro VIVO de 15 cm
 * y de 11 cm (local: 13): casos sintéticos para forzar la diferencia. */
const aroVivo =
  (d: number) =>
  (_f: { clave: string }, _t: string): MedidaDeTalla => ({
    cDiametro: "S",
    vDiametro: "",
    ancho: null,
    alto: null,
    diametro: d,
  });
const local = (f: { clave: string }, t: string) => medidaDelCatalogo(f.clave, t, POLO);
/** Lo que hace el menú 4.3: calcula con la mejor medida y lo guarda. */
const guardar = (p: Partida, b: VeredictoDelBastidor) => {
  for (const r of p.renglones) {
    const e = r.elecciones["0803A0"];
    if (e) r.elecciones["0803A0"] = { ...e, bastidor: b };
  }
};
const menuYCierre = (p: Partida, medida: typeof local, origen: "vivo" | "local") => {
  for (const x of veredictosPorActualizar(
    filasDePartida(p),
    medida,
    origen,
    () => "Pecho izquierdo",
  ))
    guardar(p, x.bastidor);
  const v = p.renglones[0]!.elecciones["0803A0"]!.bastidor;
  return {
    menuFuera: v ? !v.cabe : null,
    cierreFuera: medidasFueraDelBastidor([p]).length > 0,
    levantarFuera: paraLevantarDelEstudio([p]).find((l) => l.id === "medida")?.listo === false,
    origen: v?.origen,
  };
};
// 14 × 8: local (aro 13) NO cabe; vivo (aro 15) SÍ cabe.
const pA = partida(14, 8);
const a1 = menuYCierre(pA, local, "local");
comprobar(
  "sin ERP vivo: menú, cierre y «Para levantar» dicen FUERA (local)",
  a1.menuFuera === true && a1.cierreFuera && a1.levantarFuera && a1.origen === "local",
  JSON.stringify(a1),
);
const a2 = menuYCierre(pA, aroVivo(15), "vivo");
comprobar(
  "llega la viva (aro 15): se recalcula y TODOS pasan a DENTRO",
  a2.menuFuera === false && !a2.cierreFuera && !a2.levantarFuera && a2.origen === "vivo",
  JSON.stringify(a2),
);
comprobar(
  "veredicto estable: otra vuelta con la viva no pide escribir",
  veredictosPorActualizar(filasDePartida(pA), aroVivo(15), "vivo", () => "Pecho izquierdo")
    .length === 0,
);
// 10 × 8: local (aro 13) SÍ cabe; vivo (aro 11) NO → menú y cierre avisan juntos.
const pB = partida(10, 8);
const b1 = menuYCierre(pB, local, "local");
comprobar("10 × 8 local: dentro en todos", b1.menuFuera === false && !b1.cierreFuera);
const b2 = menuYCierre(pB, aroVivo(11), "vivo");
comprobar(
  "llega la viva (aro 11): menú, cierre y «Para levantar» FRENAN juntos",
  b2.menuFuera === true && b2.cierreFuera && b2.levantarFuera,
  JSON.stringify(b2),
);
const queB = medidasFueraDelBastidor([pB])[0]?.que ?? "";
comprobar(
  "la leyenda del cierre es la del menú (máximo vivo, 11 cm)",
  queB === pB.renglones[0]!.elecciones["0803A0"]!.bastidor?.que &&
    queB.includes("11.0 cm de diámetro"),
  queB,
);
// Medida cambiada después del veredicto: el viejo ya no vale.
const pC = partida(12, 8);
menuYCierre(pC, aroVivo(11), "vivo");
pC.renglones[0]!.elecciones["0803A0"]!.arte = arte(10, 6) as never;
comprobar(
  "medida nueva sin veredicto: no se usa el viejo (10 × 6 cabe)",
  medidasFueraDelBastidor([pC]).length === 0,
);

console.log("\nAjuste automático al aro (Diego, 2026-11-06): proporción fija, siempre en el aro");
{
  const aro13 = enPolo("0803A0"); // CH: aro 13 de diámetro
  const p = 2; // logotipo el doble de ancho que de alto
  comprobar(
    "escribir Ancho 10 recalcula Alto 5 (proporción fija)",
    JSON.stringify(conProporcion("ancho", 10, p)) === JSON.stringify({ anchoCm: 10, altoCm: 5 }),
  );
  comprobar(
    "escribir Alto 4 recalcula Ancho 8",
    JSON.stringify(conProporcion("alto", 4, p)) === JSON.stringify({ altoCm: 4, anchoCm: 8 }),
  );
  const tope = maximoEnElAro(p, ["CH"], aro13);
  comprobar(
    "máximo en aro 13 con proporción 2: 11.6 × 5.8",
    tope?.anchoCm === 11.6 && tope.altoCm === 5.8 && tope.talla === "CH",
    JSON.stringify(tope),
  );
  const aj = ajustarAlAro({ anchoCm: 20, altoCm: 10 }, p, ["CH"], aro13);
  comprobar(
    "pedir 20 × 10 se AJUSTA a 11.6 × 5.8 (no se bloquea)",
    aj.ajustado && aj.anchoCm === 11.6 && aj.altoCm === 5.8,
    JSON.stringify(aj),
  );
  comprobar(
    "lo ajustado cabe con la regla estricta del ERP",
    revisarMedidaLibre(aj.anchoCm, aj.altoCm, "Bordado", ["CH"], aro13).cabe,
  );
  const dentro = ajustarAlAro({ anchoCm: 10, altoCm: 5 }, p, ["CH"], aro13);
  comprobar("10 × 5 cabe: se queda igual", !dentro.ajustado && dentro.anchoCm === 10);
  const aviso = tope ? avisoAjustadoAlAro("Pecho izquierdo", tope) : "";
  comprobar(
    "aviso discreto con posición, talla y máximo",
    aviso.startsWith("Ajustado al aro de pecho izquierdo talla CH: máx 13.0 cm de diámetro"),
    aviso,
  );
  /* La talla más restrictiva manda (aros vivos distintos por talla). */
  const porTalla = (t: string): MedidaDeTalla => ({
    cDiametro: "S",
    vDiametro: "",
    ancho: null,
    alto: null,
    diametro: t === "XL" ? 15 : 11,
  });
  const t2 = maximoEnElAro(1, ["XL", "CH"], porTalla);
  comprobar("CH (aro 11) acota a XL (aro 15)", t2?.talla === "CH" && t2.anchoCm === 7.7);
  /* Rectángulo «N»: ancho ≤ A y alto ≤ H. */
  const rect = (): MedidaDeTalla => ({
    cDiametro: "N",
    vDiametro: "",
    ancho: 10,
    alto: 4,
    diametro: null,
  });
  const t3 = maximoEnElAro(1, ["M"], rect);
  comprobar("rectángulo 10 × 4 con logo cuadrado: 4 × 4", t3?.anchoCm === 4 && t3.altoCm === 4);
  /* Talla sin medida del ERP: no se inventa tope. */
  const sin = ajustarAlAro({ anchoCm: 30, altoCm: 15 }, p, ["XS"], aro13);
  comprobar("talla sin medida (XS): no acota", !sin.ajustado && sin.tope == null);
  /* La rueda: pasos finos, nunca fuera del aro. */
  const r1 = medidaConRueda({ anchoCm: 10, altoCm: 5 }, 1, p, ["CH"], aro13);
  comprobar("rueda +1: 10 → 10.2 (paso fino)", r1.anchoCm === 10.2 && r1.altoCm === 5.1);
  const r2 = medidaConRueda({ anchoCm: 10, altoCm: 5 }, -1, p, ["CH"], aro13);
  comprobar("rueda −1: 10 → 9.8", r2.anchoCm === 9.8 && r2.altoCm === 4.9);
  const r3 = medidaConRueda({ anchoCm: 13, altoCm: 6.5 }, 5, p, ["CH"], aro13);
  comprobar("rueda en el tope: se queda en el aro", r3.anchoCm === 11.6 && r3.ajustado);
}

console.log("\nLo que no cabe se ajusta solo en todo el pedido (Diego, 2026-11-25)");
{
  /* Espalda talla 46: 28 × 27 (ancho × alto), rectángulo «N». El logotipo de
   * 28.1 × 20.7 rebasa por 1 mm de ancho; en talla 32 cabría. */
  const espalda = (t: string): MedidaDeTalla | null =>
    t === "46"
      ? { cDiametro: "N", vDiametro: "", ancho: 28, alto: 27, diametro: null }
      : { cDiametro: "N", vDiametro: "", ancho: 34, alto: 34, diametro: null };
  const el = (extra: Partial<Eleccion> = {}): Eleccion =>
    ({
      modo: "imagen",
      logo: "LN1",
      tipo: "Bordado",
      tamano: "grande",
      arte: { anchoCm: 28.1, altoCm: 20.7, medidaFijada: true },
      ...extra,
    }) as unknown as Eleccion;
  const partida = (e: Eleccion): Partida =>
    ({
      id: "p1",
      modelo: "X",
      renglones: [
        { sku: "X-32", talla: "32", cantidad: 2, elecciones: { ESP: e } },
        { sku: "X-46", talla: "46", cantidad: 1, elecciones: { ESP: e } },
      ] as unknown as RenglonTalla[],
    }) as unknown as Partida;
  const medidaDe = (_c: string, t: string) => espalda(t);
  const aj = ajustesAlBastidor([partida(el())], () => true, medidaDe);
  comprobar("28.1 × 20.7 en talla 46 (28 × 27): un ajuste", aj.length === 1, String(aj.length));
  const a = aj[0];
  comprobar(
    "baja con la misma proporción y cabe en 28 de ancho",
    !!a && a.despues.anchoCm <= 28 && a.despues.altoCm < 20.7 && a.bastidor.cabe,
    a ? `${a.despues.anchoCm} × ${a.despues.altoCm}` : "",
  );
  comprobar(
    "el aviso dice qué cambió y por qué (talla 46)",
    !!a && /Ajusté/.test(a.aviso) && /talla 46/.test(a.aviso),
    a?.aviso,
  );
  comprobar(
    "logotipo que no se puede cambiar (otra sucursal): no se toca, sigue bloqueando",
    ajustesAlBastidor([partida(el())], () => false, medidaDe).length === 0 &&
      medidasFueraDelBastidor([partida(el())], medidaDe).length === 1,
  );
  comprobar(
    "lo que ya cabe no se ajusta",
    ajustesAlBastidor(
      [partida(el({ arte: { anchoCm: 20, altoCm: 15, medidaFijada: true } } as Partial<Eleccion>))],
      () => true,
      medidaDe,
    ).length === 0,
  );
}

/* ── 2026-12-21 · sucursal, comentarios 2 y 9 ──────────────────────────────── */
{
  console.log("\nSin «Ver en talla»: el tope de las tarjetas es el de la talla más restrictiva");
  const aro = (d: number): MedidaDeTalla => ({
    cDiametro: "S",
    vDiametro: "",
    ancho: null,
    alto: null,
    diametro: d,
  });
  const porTalla: Record<string, MedidaDeTalla | null> = {
    CH: aro(13),
    M: aro(13),
    XL: aro(13),
    "3XL": aro(9),
    "4XL": null,
  };
  const de = (t: string) => porTalla[t] ?? null;
  comprobar("CH + 3XL → 9 (manda la 3XL)", topeMasChicoCm(["CH", "3XL"], de) === 9);
  comprobar(
    "no depende del orden ni de cuál se ve",
    topeMasChicoCm(["3XL", "CH"], de) === topeMasChicoCm(["CH", "M", "3XL"], de),
  );
  comprobar("la talla sin medida no acota", topeMasChicoCm(["CH", "4XL"], de) === 13);
  comprobar("ninguna con medida → null (no se inventa)", topeMasChicoCm(["4XL"], de) === null);
  /* Lo mismo que hace el menú con `posTope`: la tarjeta con el tope de la fila. */
  const pos = { maxCm: 13 } as unknown as PosicionPrevia;
  const tope = topeMasChicoCm(["CH", "3XL"], de)!;
  comprobar(
    "la tarjeta de Chico enseña 9, no 13",
    cmDeTamano({ ...pos, maxCm: Math.min(pos.maxCm!, tope) }, "chico") === 9,
  );
  const menu = readFileSync("src/components/flujo/paso3/MenuDeTamano.tsx", "utf8");
  comprobar(
    "MenuDeTamano.tsx: cero «Ver en talla» / talla-que-se-ve en pantalla",
    !/talla-que-se-ve|menu-tam__talla\b|>\s*Ver en talla/.test(menu),
  );
  comprobar(
    "MenuDeTamano.tsx: las tarjetas salen de posTope (talla más restrictiva)",
    /cmDeTamano\(posTope, "chico"\)/.test(menu) && /topeMasChicoCm\(fila\.tallas/.test(menu),
  );
  comprobar(
    "menu-de-tamano.css: sin los chips de talla",
    !/menu-tam__talla\b[^s]/.test(
      readFileSync("src/components/flujo/paso3/menu-de-tamano.css", "utf8"),
    ),
  );

  console.log("\nLa línea de tallas que caben (pasiva, con las tallas de la partida)");
  const corrida = ["CH", "M", "XL", "3XL"];
  const rev = (a: number, h: number, tallas: string[]) =>
    revisarMedidaLibre(a, h, "Bordado", tallas, de);
  const todas = lineaDeTallasQueCaben(rev(5, 3, corrida), corrida);
  comprobar("todas caben", todas === "Cabe en tallas CH–3XL", String(todas));
  const una = lineaDeTallasQueCaben(rev(10, 4, corrida), corrida);
  comprobar(
    "una no cabe: lo dice con su máximo",
    una === "Cabe en tallas CH–XL · no cabe en 3XL (máx. 9.0 cm de diámetro)",
    String(una),
  );
  const salteado = lineaDeTallasQueCaben(
    { tallasQueExceden: ["M"], tallasSinMedida: [], primera: { talla: "M", maximo: "9 cm" } },
    corrida,
  );
  comprobar(
    "rangos no contiguos: no se junta lo que no es vecino",
    salteado === "Cabe en tallas CH, XL–3XL · no cabe en M (máx. 9 cm)",
    String(salteado),
  );
  const con4 = [...corrida, "4XL"];
  const sin = lineaDeTallasQueCaben(rev(5, 3, con4), con4);
  comprobar(
    "talla sin medida del ERP: se dice aparte, no como que cabe",
    sin === "Cabe en tallas CH–3XL · sin medida del ERP en 4XL",
    String(sin),
  );
  const ninguna = lineaDeTallasQueCaben(rev(20, 5, ["3XL"]), ["3XL"]);
  comprobar("ninguna cabe", /^No cabe en 3XL \(máx\. 9\.0 cm/.test(ninguna ?? ""), String(ninguna));
  comprobar(
    "una sola talla, singular",
    lineaDeTallasQueCaben(rev(5, 3, ["CH"]), ["CH"]) === "Cabe en talla CH",
  );
  comprobar(
    "tallas ajenas a la partida no aparecen (no se inventa rango)",
    lineaDeTallasQueCaben({ tallasQueExceden: ["5XL"], tallasSinMedida: [], primera: null }, [
      "CH",
      "M",
    ]) === "Cabe en tallas CH–M",
  );
  comprobar("sin tallas → null", lineaDeTallasQueCaben(rev(5, 3, []), []) === null);

  console.log("\nLa misma medida y la misma clave en menú, resumen, solicitud y NT (P9-R4)");
  for (const [ancho, alto, clase] of [
    [10, 6, "chico"],
    [15, 10, "mediano"],
    [25, 10, "grande"],
  ] as const) {
    const e = {
      modo: "imagen",
      logo: "LOGO1",
      logoNombre: "",
      tipo: "Bordado",
      /* La tarjeta dice otra cosa a propósito: manda la medida. */
      tamano: "chico",
      texto: { texto: "" },
      arte: { anchoCm: ancho, altoCm: alto, medidaFijada: true, posicionAjuste: "0803A0" },
    } as unknown as Eleccion;
    /* 1 · menú del estudio: lo que dice «Entra en X · clave». */
    const delMenu = revisarMedidaLibre(ancho, alto, e.tipo, [], () => null).tamano;
    const claveMenu = delMenu ? claveLogotipo(e.tipo, delMenu) : "";
    /* 2 · resumen (carrito, hoja y ficha del PDF): `escalonCobrado` + `claveLogotipo`
     *     (`ficha-del-pedido.ts`, `tamano.nombre` / `tamano.clave`) y `medidaDelAjuste`. */
    const delResumen = escalonCobrado(e);
    const m = medidaDelAjuste(e);
    /* 3 · solicitud: lo que sale de la elección hacia el servidor. */
    const sol = entradaDesdeEleccion(e, {
      cliente: { clave: "C01234", esMostrador: false },
      sucursal: "PRUEBAS",
      usuario: "MOSTRADOR",
      imagen: null,
      tipo: 1,
    });
    /* 4 · NT: `ancho`/`alto` del alta y `cve_tamano` = claveLogotipo(técnica,
     *     tamanoCobrado) (`pedido-pv/logotipos.ts`). */
    const nt = armarAltaDelLogotipo(sol).parametros;
    const val = (c: unknown) => (c as { valor?: string }).valor ?? null;
    const claveNt = sol.tamanoCobrado ? claveLogotipo(sol.tecnica, sol.tamanoCobrado) : "";
    comprobar(
      `${ancho} × ${alto} → ${clase} en las cuatro`,
      delMenu === clase && delResumen === clase && sol.tamanoCobrado === clase,
      `${delMenu} / ${delResumen} / ${sol.tamanoCobrado}`,
    );
    comprobar(
      `${ancho} × ${alto} → la misma medida en las cuatro`,
      m?.anchoCm === ancho &&
        m.altoCm === alto &&
        sol.anchoCm === ancho &&
        sol.altoCm === alto &&
        Number(val(nt.ancho)) === ancho &&
        Number(val(nt.alto)) === alto,
      `${m?.anchoCm}×${m?.altoCm} / ${sol.anchoCm}×${sol.altoCm} / ${val(nt.ancho)}×${val(nt.alto)}`,
    );
    comprobar(
      `${ancho} × ${alto} → la misma clave (${claveMenu}), de catálogo`,
      /^LG001[A-Z]$/.test(claveMenu) &&
        claveMenu === claveLogotipo(e.tipo, delResumen) &&
        claveMenu === claveNt,
      `${claveMenu} / ${claveNt}`,
    );
  }
  const ficha = readFileSync("src/components/flujo/ficha-del-pedido.ts", "utf8");
  const pv = readFileSync("src/lib/erp/pedido-pv/logotipos.ts", "utf8");
  comprobar(
    "la ficha del resumen lee escalonCobrado + claveLogotipo",
    /nombre: escalonCobrado\(e\)/.test(ficha) &&
      /clave: claveLogotipo\(e\.tipo, escalonCobrado\(e\)\)/.test(ficha),
  );
  comprobar(
    "el NT lleva la clave del escalón cobrado",
    /claveLogotipo\(tecnica, alta\.tamanoCobrado\)/.test(pv),
  );
  comprobar(
    "el menú enseña la clave con claveLogotipo y no la inventa («clave pendiente»)",
    /claveLogotipo\(el\.tipo, claseTxt\)/.test(menu) && /clave pendiente/.test(menu),
  );
  comprobar(
    "técnica sin renglón en el catálogo → sin clave (no se inventa)",
    claveLogotipo("Técnica que no existe", "chico") === "",
  );
}

console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
process.exit(fallas === 0 ? 0 : 1);
