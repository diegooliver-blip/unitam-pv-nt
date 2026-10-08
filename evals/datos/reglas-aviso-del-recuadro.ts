import {
  avisoDelRecuadro,
  cajaCompleta,
  HOLGURA_DEL_RECUADRO,
  TEXTO_DEL_AVISO,
} from "@/lib/recorte-manual";
import { avisoDelTrabajo, reducirTrabajos } from "@/lib/trabajos-de-logo";

/* EL AVISO DEL RECUADRO (2026-10-07, bitácora I12/I13): el pipeline procesa
 * SIEMPRE la foto completa; el recuadro de «Marca tu logotipo» sólo avisa.
 *   - «corta»: la caja del pipeline se sale del recuadro > 3 % por algún lado.
 *   - «otro-lugar»: IoU < 0.3 y la mayor parte de la caja fuera del recuadro.
 * `npx tsx evals/datos/reglas-aviso-del-recuadro.ts` */

let fallas = 0;
function caso(nombre: string, obtenido: unknown, esperado: unknown) {
  const ok = JSON.stringify(obtenido) === JSON.stringify(esperado);
  if (!ok) fallas += 1;
  console.log(
    `${ok ? "ok   " : "FALLA"} ${nombre}${ok ? "" : ` → ${JSON.stringify(obtenido)} ≠ ${JSON.stringify(esperado)}`}`,
  );
}

const W = 600;
const H = 600;
// El logotipo de prueba del e2e: 150,200 → 300 × 200 px.
const logo = { x: 150 / W, y: 200 / H, w: 300 / W, h: 200 / H };

caso(
  "recuadro con aire alrededor → nada",
  avisoDelRecuadro({ x: 120, y: 170, ancho: 360, alto: 260 }, logo, W, H),
  null,
);
caso(
  "recuadro justo a la tinta → nada",
  avisoDelRecuadro({ x: 150, y: 200, ancho: 300, alto: 200 }, logo, W, H),
  null,
);
caso(
  "se sale justo 3 % → nada (tolerancia)",
  avisoDelRecuadro(
    {
      x: 150 + 300 * HOLGURA_DEL_RECUADRO,
      y: 200,
      ancho: 300 * (1 - HOLGURA_DEL_RECUADRO),
      alto: 200,
    },
    logo,
    W,
    H,
  ),
  null,
);
caso(
  "corta 10 % a la derecha → corta",
  avisoDelRecuadro({ x: 140, y: 190, ancho: 280, alto: 220 }, logo, W, H),
  "corta",
);
caso(
  "recuadro chico dentro del logotipo → corta",
  avisoDelRecuadro({ x: 250, y: 250, ancho: 100, alto: 80 }, logo, W, H),
  "corta",
);
caso(
  "recuadro en una esquina vacía → otro-lugar",
  avisoDelRecuadro({ x: 0, y: 450, ancho: 120, alto: 120 }, logo, W, H),
  "otro-lugar",
);
caso(
  "recuadro enorme con el logotipo adentro → nada",
  avisoDelRecuadro({ x: 10, y: 10, ancho: 580, alto: 570 }, logo, W, H),
  null,
);
caso("«Usar toda la imagen» → nunca avisa", avisoDelRecuadro(cajaCompleta(W, H), logo, W, H), null);
caso(
  "sin caja del pipeline → nada",
  avisoDelRecuadro({ x: 0, y: 0, ancho: 50, alto: 50 }, null, W, H),
  null,
);
caso("sin recuadro → nada", avisoDelRecuadro(null, logo, W, H), null);
caso("textos exactos", TEXTO_DEL_AVISO, {
  corta: "Tu recuadro corta el logotipo; se usó el logotipo completo",
  "otro-lugar": "El sistema encontró el logotipo en otro lugar de la foto",
});

// El trabajo: marcar NO cambia la entrada del pipeline (sigue la completa).
const completa = "data:image/png;base64,COMPLETA";
let s = reducirTrabajos(
  { trabajos: [], activo: null },
  {
    tipo: "agregar",
    entradas: [{ id: "a", nombre: "a.png", origen: "archivo", original: completa }],
    etapas: () => [],
  },
);
s = reducirTrabajos(s, {
  tipo: "marcar",
  id: "a",
  caja: { x: 250, y: 250, ancho: 100, alto: 80 },
  tam: { ancho: W, alto: H },
});
const t = s.trabajos[0]!;
caso("marcar: el pipeline recibe la foto completa", t.original, completa);
caso("marcar: la caja queda como evidencia", t.cajaDelUsuario, {
  x: 250,
  y: 250,
  ancho: 100,
  alto: 80,
});
caso("mientras corre no avisa", avisoDelTrabajo(t), null);
const listo = {
  ...t,
  terminado: true,
  etapas: [{ id: "identificar" as const, estado: "hecha" as const, que: "", caja: logo }],
};
caso("terminado con recuadro chico → corta", avisoDelTrabajo(listo as typeof t), "corta");

console.log(fallas ? `\n${fallas} FALLA(S)` : "\nTodo en orden");
process.exit(fallas ? 1 : 0);
