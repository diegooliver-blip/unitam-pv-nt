/* POSICIONES MARCADAS SIN LOGOTIPO (Diego, 2026-10-24) · espejo de
 * `src/lib/posiciones-vacias.ts`. Si el cliente marcó una posición y no le
 * asignó logotipo, la plataforma pregunta (mini ventana) antes de seguir; «Sí»
 * le pone el logotipo que ya lleva la prenda. Una regla que dejó de probarse
 * es una regla que dejó de existir. */
import { ELECCION_INICIAL, type Eleccion, type Partida } from "../../src/lib/calculo";
import { logotipoParaAsignar, posicionesVacias } from "../../src/lib/posiciones-vacias";

let fallas = 0;
const comprobar = (que: string, cond: unknown) => {
  if (!cond) fallas++;
  console.log(`${cond ? "  ok  " : " FALLA"} ${que}`);
};

const conLogo: Eleccion = {
  ...ELECCION_INICIAL,
  modo: "imagen",
  logo: "LN14787B",
  logoNombre: "IMSS",
};
const vacia: Eleccion = { ...ELECCION_INICIAL };
const esperando: Eleccion = { ...conLogo, sinPosicion: true };
const partida = (elecciones: Record<string, Eleccion>[]): Partida =>
  ({
    id: "p1",
    modelo: "PLCSTPCJ6316C",
    descripcion: "PLAYERA TIPO POLO",
    renglones: elecciones.map((e, i) => ({ sku: `S${i}`, talla: `T${i}`, elecciones: e })),
  }) as unknown as Partida;

const p = partida([{ "080195": conLogo, "080110": vacia }, { "080111": esperando }]);
const v = posicionesVacias(p);
comprobar("detecta la posición encendida sin logotipo", v.length === 1 && v[0]!.clave === "080110");
comprobar(
  "un logotipo que espera posición (sinPosicion) no cuenta como vacía",
  !v.some((x) => x.clave === "080111"),
);
comprobar(
  "ofrece el logotipo que ya lleva la talla",
  logotipoParaAsignar(p, "S0")?.logo === "LN14787B",
);
comprobar(
  "sin logotipo en la talla, ofrece el de otra talla de la prenda",
  logotipoParaAsignar(partida([{ a: vacia }, { b: conLogo }]), "S0")?.logo === "LN14787B",
);
comprobar(
  "sin ningún logotipo en la prenda no ofrece nada",
  logotipoParaAsignar(partida([{ a: vacia }]), "S0") === null,
);
comprobar(
  "un texto bordado cuenta como contenido (no es vacía)",
  posicionesVacias(
    partida([
      {
        a: {
          ...ELECCION_INICIAL,
          modo: "texto",
          texto: { ...ELECCION_INICIAL.texto, texto: "JUAN" },
        },
      },
    ]),
  ).length === 0,
);

if (fallas) {
  console.error(`\nposiciones vacías: ${fallas} falla(s)`);
  process.exit(1);
}
console.log("\nposiciones vacías: todo en orden");
