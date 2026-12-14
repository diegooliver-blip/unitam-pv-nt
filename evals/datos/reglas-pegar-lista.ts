/* Pegar una lista de textos por pieza (src/lib/textos/pegar-lista.ts; orden de
 * Diego, 2026-12-14: «mi clienta me mandó la lista por WhatsApp y yo le quiero
 * dar copiar y pegar»).
 *   npx tsx evals/datos/reglas-pegar-lista.ts
 * Datos SINTÉTICOS: ningún cliente real. Los formatos sí son los que trae un
 * chat al copiar (numeración, viñetas, sellos de hora, talla junto al nombre). */
import { LARGO_MAX_TEXTO } from "@/lib/erp/textos-bordados";
import {
  leerLista,
  planDePegado,
  resumenDelPlan,
  TOPE_DE_CARACTERES,
  TOPE_DE_RENGLONES,
  TOPE_POR_RENGLON,
  type FilaDePieza,
} from "@/lib/textos/pegar-lista";
import { readFileSync } from "node:fs";

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  console.log(`${ok ? "  ok  " : " FALLA"}  ${que}${detalle ? ` — ${detalle}` : ""}`);
  if (!ok) fallas += 1;
}
const TALLAS = ["CH", "M", "G", "XL", "38", "40"];
const lee = (pegado: string, tallas: readonly string[] = TALLAS) =>
  leerLista(pegado, tallas).nombres.map((n) => (n.talla ? `${n.nombre}@${n.talla}` : n.nombre));
const igual = (que: string, pegado: string, esperado: string[], tallas = TALLAS) => {
  const sale = lee(pegado, tallas);
  comprobar(que, JSON.stringify(sale) === JSON.stringify(esperado), JSON.stringify(sale));
};

console.log("— LEER · lo que trae un chat —");
igual("1 · un nombre por renglón", "Ana\nLuis\nEva", ["Ana", "Luis", "Eva"]);
igual(
  "2 · numeración «1.», «2)», «3.-», «(4)», «5°»",
  "1. Ana\n2) Luis\n3.- Eva\n(4) Raúl\n5° Sara",
  ["Ana", "Luis", "Eva", "Raúl", "Sara"],
);
igual("3 · viñetas «-», «•», «*», «✅», «→»", "- Ana\n• Luis\n* Eva\n✅ Raúl\n→ Sara", [
  "Ana",
  "Luis",
  "Eva",
  "Raúl",
  "Sara",
]);
igual(
  "4 · sellos de WhatsApp «[12/12/26 10:31] Ana:» y renglones del mismo mensaje",
  "[12/12/26 10:31] Clienta: Ana López\nLuis Mora\n[12/12/26, 10:32:05 a. m.] Clienta: Eva Ruiz\n12/12/26, 10:33 - Clienta: Raúl Paz",
  ["Ana López", "Luis Mora", "Eva Ruiz", "Raúl Paz"],
);
igual(
  "5 · un sello sin texto (el mensaje sigue abajo) no es un nombre",
  "[12/12/26 10:31] Clienta:\nAna\nLuis",
  ["Ana", "Luis"],
);
igual(
  "6 · espacios dobles, tabuladores, renglones vacíos y \\r\\n",
  "  Ana   María  \r\n\r\n\tLuis\t Mora \r\n   \r\nEva",
  ["Ana María", "Luis Mora", "Eva"],
);
igual(
  "7 · *negritas*, _cursivas_ y marcas invisibles del chat",
  "*Ana López*\n_Luis_\n\u200e\u202aEva\u202c",
  ["Ana López", "Luis", "Eva"],
);
igual(
  "8 · «nombre - talla», «nombre, talla M», «nombre (38)», «nombre: XL»",
  "Ana - CH\nLuis, talla M\nEva (38)\nRaúl: XL",
  ["Ana@CH", "Luis@M", "Eva@38", "Raúl@XL"],
);
igual(
  "9 · «talla nombre», «talla - nombre», «Talla M: nombre»",
  "CH Ana\n38 - Luis\nTalla M: Eva\nxl Raúl",
  ["Ana@CH", "Luis@38", "Eva@M", "Raúl@XL"],
);
igual(
  "10 · encabezados de talla: «Talla CH» / «M:» y sus nombres debajo",
  "Talla CH\nAna\nLuis\nM:\n- Eva\nXL (2)\n1. Raúl\n2. Sara",
  ["Ana@CH", "Luis@CH", "Eva@M", "Raúl@XL", "Sara@XL"],
);
igual(
  "11 · «1 Ana / 2 Luis / 3 Eva» va de corrido: es numeración, no talla",
  "1 Ana\n2 Luis\n3 Eva",
  ["Ana", "Luis", "Eva"],
  ["2", "4", "6"],
);
igual("12 · «38 Ana / 40 Luis» no va de corrido y 38/40 son tallas del pedido", "38 Ana\n40 Luis", [
  "Ana@38",
  "Luis@40",
]);
igual(
  "13 · una talla que NO es del pedido no se adivina: se queda en el texto",
  "Ana - XXL\nLuis - CH",
  ["Ana - XXL", "Luis@CH"],
);
igual(
  "14 · «Juan M» puede ser inicial: sin signo, una letra suelta no es talla",
  "Juan M\nAna XL\nLuis 38",
  ["Juan M", "Ana@XL", "Luis@38"],
);
igual("15 · todo en un renglón separado por comas", "Ana, Luis, Eva López; Raúl", [
  "Ana",
  "Luis",
  "Eva López",
  "Raúl",
]);
igual("16 · un solo «nombre, talla» no se parte", "Ana López, CH", ["Ana López@CH"]);
igual(
  "17 · nombres compuestos y con guion no se rompen",
  "María José Pérez-Gil\nJosé de la O\nDr. Raúl",
  ["María José Pérez-Gil", "José de la O", "Dr. Raúl"],
);
igual("18 · numeración + talla a la vez: «1. Ana - CH», «2) M Luis»", "1. Ana - CH\n2) M Luis", [
  "Ana@CH",
  "Luis@M",
]);
igual(
  "19 · sin tallas del pedido no se lee ninguna",
  "Ana - CH\n38 Luis",
  ["Ana - CH", "Luis"],
  [],
);
igual("20 · nada pegado o sólo adornos: nada leído", " \n - \n1.\n", []);
{
  const largo = "A".repeat(LARGO_MAX_TEXTO + 1);
  const r = leerLista(`${largo}\nAna`, TALLAS).nombres;
  comprobar(
    `21 · el que pasa de ${LARGO_MAX_TEXTO} letras se marca y NO se recorta`,
    r[0]!.largo && r[0]!.nombre.length === LARGO_MAX_TEXTO + 1 && !r[1]!.largo,
  );
  comprobar("22 · cada nombre recuerda su renglón de lo pegado", r[1]!.renglon === 2);
}

console.log("— REPARTIR · a qué pieza va cada uno —");
const filas = (porTalla: Record<string, number>, escritos: Record<number, string> = {}) => {
  const f: FilaDePieza[] = Object.entries(porTalla).flatMap(([talla, n]) =>
    Array.from({ length: n }, () => ({ talla, cantidad: 1, textos: [""] })),
  );
  for (const [k, v] of Object.entries(escritos)) f[Number(k)]!.textos = [v];
  return f;
};
const DIEZ = "Ana\nLuis\nEva\nRaúl\nSara\nIván\nNora\nHugo\nLola\nJuan";
{
  const p = planDePegado(filas({ CH: 4, M: 6 }), leerLista(DIEZ, ["CH", "M"]).nombres);
  comprobar(
    "23 · 10 nombres en 10 piezas: todos a su pieza, en orden, nada sobra",
    p.leidos === 10 &&
      p.asignaciones.length === 10 &&
      p.sobran.length === 0 &&
      p.sinTexto === 0 &&
      p.filas.map((f) => f.textos[0]).join() === DIEZ.split("\n").join(),
  );
  comprobar(
    "24 · el resumen lo dice",
    resumenDelPlan(p) ===
      "Se leyeron 10 textos · 10 van a su pieza · todas las piezas quedan con texto.",
    resumenDelPlan(p),
  );
}
{
  const p = planDePegado(
    filas({ CH: 2, M: 2 }),
    leerLista("Ana - M\nLuis\nEva - CH\nRaúl", ["CH", "M"]).nombres,
  );
  comprobar(
    "25 · con talla va a una pieza de ESA talla; los demás llenan lo libre en orden",
    p.filas.map((f) => `${f.talla}:${f.textos[0]}`).join() === "CH:Eva,CH:Luis,M:Ana,M:Raúl",
    p.filas.map((f) => `${f.talla}:${f.textos[0]}`).join(),
  );
}
{
  const p = planDePegado(
    filas({ CH: 1, M: 2 }),
    leerLista("Ana - CH\nLuis - CH\nEva", ["CH", "M"]).nombres,
  );
  comprobar(
    "26 · sobra el segundo de talla CH (sólo hay 1 pieza) y queda 1 pieza sin texto",
    p.sobran.length === 1 &&
      p.sobran[0]!.nombre === "Luis" &&
      /talla CH/.test(p.sobran[0]!.motivo) &&
      p.sinTexto === 1,
    JSON.stringify(p.sobran),
  );
}
{
  const p = planDePegado(filas({ CH: 2 }), leerLista("Ana\nLuis\nEva\nRaúl", ["CH"]).nombres);
  comprobar(
    "27 · más nombres que piezas: los de más sobran, no se inventan piezas",
    p.asignaciones.length === 2 && p.sobran.map((x) => x.nombre).join() === "Eva,Raúl",
  );
}
{
  const antes = filas({ CH: 4 }, { 0: "PEDRO", 2: "MARTA" });
  const copia = JSON.stringify(antes);
  const p = planDePegado(antes, leerLista("Ana\nLuis\nEva", ["CH"]).nombres, "vacias");
  comprobar(
    "28 · «sólo las vacías»: lo ya escrito no se toca y el plan lo cuenta",
    p.filas.map((f) => f.textos[0]).join() === "PEDRO,Ana,MARTA,Luis" &&
      p.reemplazados === 0 &&
      p.conservados === 2 &&
      p.sobran.map((x) => x.nombre).join() === "Eva",
    p.filas.map((f) => f.textos[0]).join(),
  );
  comprobar(
    "29 · el plan no cambia las filas que recibe (no aplica nada)",
    JSON.stringify(antes) === copia,
  );
  const q = planDePegado(antes, leerLista("Ana\nLuis\nEva", ["CH"]).nombres, "todas");
  comprobar(
    "30 · «reemplazar»: dice cuántos sustituye y cuál había; el que no alcanza se conserva",
    q.filas.map((f) => f.textos[0]).join() === "Ana,Luis,Eva," &&
      q.reemplazados === 2 &&
      q.asignaciones
        .filter((a) => a.reemplaza)
        .map((a) => a.antes)
        .join() === "PEDRO,MARTA",
    q.filas.map((f) => f.textos[0]).join(),
  );
  comprobar(
    "31 · el resumen avisa del reemplazo y de lo que queda vacío",
    /2 reemplazan un texto ya escrito/.test(resumenDelPlan(q)) &&
      /1 pieza queda sin texto/.test(resumenDelPlan(q)),
    resumenDelPlan(q),
  );
}
{
  const base = filas({ CH: 2 });
  base[0]!.textos = ["", "VENTAS"];
  const p = planDePegado(base, leerLista("Ana", ["CH"]).nombres);
  comprobar(
    "32 · sólo cambia el renglón 1 de la pieza; lo demás de la fila se conserva",
    p.filas[0]!.textos.join("|") === "Ana|VENTAS",
  );
}

console.log("— LA PANTALLA lo usa —");
{
  const tsx = readFileSync("src/components/flujo/paso3/TextoCompleto.tsx", "utf8");
  comprobar(
    "33 · «Pegar lista» lee con `leerLista` y enseña el plan antes de aplicar",
    /leerLista\(texto, Object\.keys\(piezasPorTalla\)\)/.test(tsx) &&
      /leerYPlanear\(pegar\)\.plan/.test(tsx) &&
      /data-testid="pegar-vista-previa"/.test(tsx) &&
      /ponNombres\(alDia\.filas, true\)/.test(tsx),
  );
  comprobar(
    "34 · con textos ya escritos el modo de arranque es «sólo las vacías»",
    /useState<ModoDePegado>\("vacias"\)/.test(tsx),
  );
}

console.log("— SEGURIDAD · texto hostil (2026-12-14) —");
{
  const TOPE_MS = 300;
  const medir = (que: string, pegado: string) => {
    const t0 = performance.now();
    const r = leerLista(pegado, TALLAS);
    planDePegado(filas({ CH: 3, M: 2 }), r.nombres);
    const ms = performance.now() - t0;
    comprobar(`35 · ${que} en menos de ${TOPE_MS} ms`, ms < TOPE_MS, `${ms.toFixed(0)} ms`);
    return r;
  };
  medir(
    "50 000 renglones «N. Nombre - CH»",
    Array.from({ length: 50_000 }, (_, i) => `${i + 1}. Nombre ${i} - CH`).join("\n"),
  );
  medir("1 MB de «a, » en un renglón", "a, ".repeat(350_000));
  for (const k of [8_000, 32_000, 128_000]) medir(`a + ${k} guiones + b`, `a${"-".repeat(k)}b`);
  for (const k of [8_000, 32_000, 128_000]) medir(`a + ${k} asteriscos + b`, `a${"*".repeat(k)}b`);
  for (const k of [32_000, 128_000]) medir(`a + ${k} dos puntos + b`, `a${":".repeat(k)}b`);
  medir("128 000 espacios y comillas al final", `a${' "'.repeat(64_000)}`);
  medir("190 000 guiones entre comas en un renglón", `a, ${"-".repeat(190_000)}, b`);
  medir("2 000 renglones de 100 guiones + talla", `${"-".repeat(100)} x - CH\n`.repeat(2_000));
  medir("un renglón de 200 000 letras con talla al final", `${"a ".repeat(100_000)}- CH`);
  medir("200 000 dígitos y paréntesis", "(1".repeat(100_000));

  comprobar(
    "36 · el recorte de extremos no usa expresiones con retroceso",
    !/\]\+\$\//.test(readFileSync("src/lib/textos/pegar-lista.ts", "utf8")),
  );
  const cortado = leerLista(`a${"-".repeat(128_000)}b`, TALLAS).nombres;
  comprobar(
    "36b · el renglón que se cortó por el tope sale marcado (no pasa por bueno sin su final)",
    cortado.length === 1 && cortado[0]!.largo,
    JSON.stringify(cortado),
  );
  const mucho = leerLista("Ana\n".repeat(TOPE_DE_RENGLONES + 50), TALLAS);
  comprobar(
    "37 · pasa del tope de renglones: se lee hasta el tope y se DICE (recortada)",
    mucho.nombres.length === TOPE_DE_RENGLONES && mucho.recortada,
  );
  comprobar("38 · una lista normal no sale recortada", !leerLista("Ana\nLuis", TALLAS).recortada);
  const largo = leerLista("x".repeat(TOPE_DE_CARACTERES + 10), TALLAS);
  comprobar(
    "39 · un renglón enorme se corta al tope por renglón y sale marcado «largo»",
    largo.nombres.length === 1 &&
      largo.nombres[0]!.nombre.length === TOPE_POR_RENGLON &&
      largo.nombres[0]!.largo &&
      largo.recortada,
  );
  igual(
    "40 · caracteres de control (NUL, BEL, ESC, DEL, C1) no sobreviven en el nombre",
    "A\u0000n\u0007a\u001b\u007f\u009f\nLu\u0001is",
    ["Ana", "Luis"],
  );
  igual(
    "41 · separadores de línea y párrafo Unicode, NEL, salto vertical y de página parten la lista",
    "Ana Luis Eva\u0085Raúl\u000bSara\u000cPaz",
    ["Ana", "Luis", "Eva", "Raúl", "Sara", "Paz"],
  );
  igual("42 · BOM, guion opcional y marcas direccionales se quitan", "﻿Ana­‏؜\n‮Luis‬", [
    "Ana",
    "Luis",
  ]);
  const todos = leerLista(
    Array.from({ length: 0x20 }, (_, i) => String.fromCharCode(i)).join("A") + "\u007fB",
    TALLAS,
  ).nombres;
  comprobar(
    "43 · barrido U+0000–U+001F y U+007F: ningún nombre conserva uno",
    // eslint-disable-next-line no-control-regex
    todos.length > 0 && todos.every((n) => !/[\u0000-\u001f\u007f-\u009f]/.test(n.nombre)),
  );

  console.log("— TALLA AJENA · se marca, no se borra —");
  const ajena = (pegado: string) => leerLista(pegado, TALLAS).nombres[0]!;
  for (const [pegado, talla] of [
    ["Ana - XXXL", "XXXL"],
    ["Luis (44)", "44"],
    ["Eva - talla 3XL", "3XL"],
    ["Raúl / EG", "EG"],
    ["2XL - Sara", "2XL"],
  ] as const) {
    const n = ajena(pegado);
    comprobar(
      `44 · «${pegado}»: marcada ${talla} y el nombre queda como llegó`,
      n.tallaAjena === talla && n.talla == null && n.nombre.includes(talla),
      JSON.stringify(n),
    );
  }
  for (const pegado of [
    "Ana - CH",
    "Juan M",
    "Ana G",
    "María José",
    "Luis (38)",
    "O'Brien",
    "10",
  ]) {
    const n = ajena(pegado);
    comprobar(`45 · «${pegado}» no se marca`, n.tallaAjena == null, JSON.stringify(n));
  }
  {
    const p = planDePegado(filas({ CH: 2 }), leerLista("Ana - XXXL\nLuis", ["CH"]).nombres);
    comprobar(
      "46 · el plan lleva la marca a la pieza y la cuenta",
      p.asignaciones[0]!.tallaAjena === "XXXL" &&
        p.asignaciones[1]!.tallaAjena == null &&
        p.conTallaAjena === 1 &&
        p.filas[0]!.textos[0] === "Ana - XXXL",
    );
  }
  const tsx = readFileSync("src/components/flujo/paso3/TextoCompleto.tsx", "utf8");
  comprobar(
    "47 · la pantalla marca la talla ajena, topa el cuadro, espera antes de leer lo largo y acota «sobran»",
    /trae una talla que no está en el pedido/.test(tsx) &&
      /maxLength=\{TOPE_DE_CARACTERES\}/.test(tsx) &&
      /setTimeout\(\(\) => setPegarLeido\(pegar\), ESPERA_DE_LECTURA_MS\)/.test(tsx) &&
      /\.slice\(0, SOBRAN_A_LA_VISTA\)/.test(tsx) &&
      /data-testid="pegar-recortada"/.test(tsx),
  );
}

if (fallas > 0) {
  console.error(`\n${fallas} regla(s) rota(s).`);
  process.exit(1);
}
console.log("\nTodo en orden: pegar lista.");
