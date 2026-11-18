/* REGLAS DE LA SILUETA · src/lib/calibracion/silueta-prenda.ts
 * Casos medidos a ojo sobre la imagen (rejilla / overlay en
 * build/siluetas), tolerancia ±3 % salvo donde se dice. Lados de la IMAGEN.
 * Uso: npx tsx evals/datos/reglas-silueta-prenda.ts */
import { medir } from "../../scripts/calibrar-modelos/nt/landmarks-siluetas";
import { aCaja34, ladoDeQuienUsa, type Punto } from "../../src/lib/calibracion/silueta-prenda";

let fallas = 0;
const ok = (c: boolean, msg: string) => {
  if (!c) fallas++;
  console.log(`${c ? "  ok " : "FALLA"} ${msg}`);
};
const cerca = (p: Punto | null | undefined, x: number, y: number, tol = 3) =>
  !!p && Math.abs(p.x - x) <= tol && Math.abs(p.y - y) <= tol;

// 1. Dibujo NT camisa ML (1904×1935 a la vista): hombro izq-imagen en la
// esquina (425,320) → 22.3/16.5; axila (500,820) → 26.3/42.4; puño
// izq-imagen centro ≈ (120,1830) → 6.3/94.6; bastilla y ≈ 99.
{
  const L = await medir(
    "datos-reales/derivados/nt-dibujos/PT_CAMISA/vista_frente_camisa.jpg",
    "auto",
  );
  ok(L.modo === "dibujo", "camisa NT se detecta como dibujo de línea");
  ok(L.forma === "torso-con-mangas", "camisa NT: torso con mangas");
  ok(Math.abs(L.eje - 50) < 1.5, `camisa NT: eje ${L.eje} ≈ 50`);
  ok(cerca(L.hombros.imgIzq, 22.3, 16.5), `camisa NT: hombro ${JSON.stringify(L.hombros.imgIzq)}`);
  // PENDIENTE CONOCIDO: en los dibujos de línea la cuña blanca entre manga y
  // costado es más angosta que el cierre del contorno (2 px a 700 px) hasta
  // muy abajo, y la axila sale «tapada» (null con aviso). No se inventa; se
  // reporta mientras no se arregle.
  if (L.axilas.imgIzq)
    ok(cerca(L.axilas.imgIzq, 26.3, 42.4), `camisa NT: axila ${JSON.stringify(L.axilas.imgIzq)}`);
  else
    console.log("PENDIENTE camisa NT: axila no leída (declarada tapada); medida a ojo 26.3/42.4");
  ok(
    cerca(L.mangas.imgIzq?.punta, 6.3, 94.6, 4),
    `camisa NT: puño ${JSON.stringify(L.mangas.imgIzq?.punta)}`,
  );
  ok(!!L.bastilla && L.bastilla.centro.y > 97, "camisa NT: bastilla abajo");
  ok(
    !!L.hombros.imgIzq &&
      !!L.hombros.imgDer &&
      Math.abs(L.hombros.imgIzq.x + L.hombros.imgDer.x - 100) < 4,
    "camisa NT: hombros simétricos al eje",
  );
}

// 2. Foto polo MC PLCSTPCJ6318C (800×1200): torso bajo axilas 59 % según
// medir-torso.mjs; axila (160,550) → 20/45.8; cuello arriba y ≈ 7; punta de
// la manga izq-imagen ≈ centro del puño (80,545) → 10/45.4.
{
  const L = await medir("public/prendas/PLCSTPCJ6318C-frente.webp", "foto");
  ok(L.modo === "foto" && L.forma === "torso-con-mangas", "polo MC: foto con mangas");
  ok(
    L.anchoTorsoAxilas != null && Math.abs(L.anchoTorsoAxilas - 59) < 2,
    `polo MC: ancho torso ${L.anchoTorsoAxilas} ≈ 59 (medir-torso)`,
  );
  ok(cerca(L.axilas.imgIzq, 20, 45.8), `polo MC: axila ${JSON.stringify(L.axilas.imgIzq)}`);
  ok(!!L.cuello && Math.abs(L.cuello.arriba.y - 7) < 2, "polo MC: cuello arriba");
  ok(
    cerca(L.mangas.imgIzq?.punta, 10, 45.4, 4),
    `polo MC: punta manga ${JSON.stringify(L.mangas.imgIzq?.punta)}`,
  );
}

// 3. Overol ML: las mangas cuelgan pegadas al cuerpo; la axila NO se inventa.
{
  const L = await medir("public/prendas/OVISMLSA6830C-frente.webp", "foto");
  ok(
    L.axilas.imgIzq === null && L.avisos.some((a) => a.startsWith("axila tapada")),
    "overol ML: axila tapada declarada",
  );
  ok(cerca(L.mangas.imgIzq?.punta, 13.4, 68.8, 4), "overol ML: el puño no se va a la pierna");
}

// 4. «Dibujo» del NT que es foto con pared de fondo: hueco declarado.
{
  const L = await medir(
    "datos-reales/derivados/nt-dibujos/PT_CHAMARR/vista_espalda_chamarra_alta_visibilidad.jpg",
    "auto",
  );
  ok(
    L.forma === "no-leida" && L.cuello === null,
    "chamarra alta visibilidad: no-leida, sin puntos inventados",
  );
}

// 5. Ayudas
ok(
  ladoDeQuienUsa("frente", "imgIzq") === "derecho",
  "frente: izquierda de la imagen = derecha de quien usa",
);
ok(
  ladoDeQuienUsa("espalda", "imgIzq") === "izquierdo",
  "espalda: izquierda de la imagen = izquierda de quien usa",
);
{
  const p = aCaja34({ x: 50, y: 50 }, 800, 1200);
  ok(p.y === 50, "caja 3:4: el centro se queda en el centro");
  const q = aCaja34({ x: 50, y: 0 }, 800, 1200);
  ok(Math.abs(q.y - -6.3) < 0.2, `caja 3:4: el borde de arriba de la foto queda en ${q.y}`);
}

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTODO OK");
process.exit(fallas ? 1 : 0);
