import { escenaDePrenda } from "@/lib/escena-de-prenda";
import { FUENTES_PARA_PRENDA } from "@/lib/texto-bordado";
import { TEXTO_INICIAL } from "@/lib/bordado";

/* EL TAMAÑO DEL TEXTO MUEVE LA PREVIA (Diego, 24-nov vuelta 3: «si actualizo
 * el tamaño del texto, NO SE ACTUALIZA EN LA PREVISUALIZACIÓN»). Mismo texto,
 * misma clave, mismo logotipo; sólo cambia la letra (= el alto en mm del ERP):
 * la caja en % de la prenda tiene que crecer en la misma proporción que la caja
 * en cm, y la escala cm→% del texto debe ser la del logotipo de su pecho. */

let fallas = 0;
function comprobar(que: string, ok: boolean, detalle = "") {
  if (!ok) fallas++;
  console.log(`${ok ? "ok   " : "FALLA"} ${que}${detalle ? ` — ${detalle}` : ""}`);
}
const chica = FUENTES_PARA_PRENDA.reduce((a, f) => (f.altoMm < a.altoMm ? f : a));
const grande = FUENTES_PARA_PRENDA.reduce((a, f) => (f.altoMm > a.altoMm ? f : a));
const SKU = "CACSML0A2203C";
const escena = (cve: string, clave: string, conLogo: boolean) =>
  escenaDePrenda({
    sku: SKU,
    talla: null,
    vista: "Frente",
    bordados: [
      ...(conLogo
        ? [{ tipo: "logo" as const, clave: "0803O0", anchoCm: 8, altoCm: 6, proporcion: 8 / 6 }]
        : []),
      {
        tipo: "texto" as const,
        clave,
        texto: {
          ...TEXTO_INICIAL,
          texto: "JUAN PEREZ\nVENTAS",
          tipoLetra: cve,
          porRenglon: [{ tipoLetra: cve }, { tipoLetra: cve }],
        } as never,
        lado: "abajo" as const,
        separacionCm: 0.5,
      },
    ],
  } as never).items;
for (const clave of ["0803O0", "0806HQ"]) {
  for (const conLogo of [false, true]) {
    if (conLogo && clave === "0803O0") continue;
    const a = escena(chica.cve, clave, conLogo).find((i) => i.tipo === "texto");
    const b = escena(grande.cve, clave, conLogo).find((i) => i.tipo === "texto");
    if (!a || !b) {
      comprobar(`${clave} ${conLogo ? "con" : "sin"} logo: hay caja de texto`, false);
      continue;
    }
    const rCm = b.cajaCm.alto / a.cajaCm.alto;
    const rPct = b.cajaPct.alto / a.cajaPct.alto;
    comprobar(
      `${clave} ${conLogo ? "con" : "sin"} logo: ${chica.altoMm}→${grande.altoMm} mm crece en la previa`,
      rPct > 1.05 && Math.abs(rPct - rCm) < 0.02,
      `cm ×${rCm.toFixed(3)} · % ×${rPct.toFixed(3)}`,
    );
    if (conLogo) {
      const logo = escena(grande.cve, clave, true).find((i) => i.tipo === "logo")!;
      const kLogo = logo.cajaPct.ancho / logo.cajaCm.ancho;
      const kTexto = b.cajaPct.ancho / b.cajaCm.ancho;
      comprobar(
        `${clave}: escala cm→% del texto = la del logotipo`,
        Math.abs(kLogo - kTexto) / kLogo < 0.02,
        `logo ${kLogo.toFixed(3)} %/cm · texto ${kTexto.toFixed(3)} %/cm`,
      );
    }
  }
}
/* EL CASO DE DIEGO (reproducido en v76): texto sin letra elegida —la pantalla
 * marca la letra por omisión— y luego 8.5 mm en el renglón 1, abajo del
 * logotipo del pecho izquierdo (0806HQ). Antes se ACHICABA (12 mm → 8.5 mm). */
{
  const conLetra = (r1: string | null) =>
    escenaDePrenda({
      sku: SKU,
      talla: null,
      vista: "Frente",
      bordados: [
        { tipo: "logo", clave: "0803O0", anchoCm: 8, altoCm: 6, proporcion: 6 / 8 },
        {
          tipo: "texto",
          clave: "0806HQ",
          texto: {
            ...TEXTO_INICIAL,
            texto: "JUAN PEREZ\nVENTAS",
            porRenglon: [{ tipoLetra: r1 }, { tipoLetra: null }],
          },
          lado: "abajo",
          separacionCm: 0.5,
        },
      ],
    } as never).items.find((i) => i.tipo === "texto")!;
  const ocho = FUENTES_PARA_PRENDA.find((f) => f.altoMm === 8.5)!;
  const a = conLetra(null);
  const b = conLetra(ocho.cve);
  comprobar(
    "sin letra → 8.5 mm en el renglón 1: la caja CRECE en la prenda",
    b.cajaPct.alto > a.cajaPct.alto && b.cajaPct.ancho >= a.cajaPct.ancho,
    `alto ${a.cajaPct.alto.toFixed(2)} → ${b.cajaPct.alto.toFixed(2)} %`,
  );
}
if (fallas) {
  console.log(`\n${fallas} falla(s)`);
  process.exit(1);
}
console.log("\ntodo ok");
