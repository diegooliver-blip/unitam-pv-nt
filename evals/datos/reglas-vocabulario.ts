/* BARANDAL DEL VOCABULARIO (v44 · P3, Diego 2026-11-30).
 *
 * «Algunos botones y secciones tienen títulos con palabras clave de versiones
 * anteriores, se debe de actualizar para que todo el proceso tenga lógica.»
 *
 * Falla si un término obsoleto del glosario (`TERMINOS_OBSOLETOS`,
 * `src/lib/textos.ts`; `docs/glosario.md`) aparece en un texto visible de
 * src/ —texto JSX, title/aria-label/placeholder/alt/label, mensajes que llegan
 * a la pantalla, el PDF y el conocimiento en texto de RENO—. El extractor es
 * el AST de TypeScript (`textos-visibles.ts`), no un grep: los
 * identificadores, testids y claves de datos (`carrito-partida`,
 * `Partida.express`) no se ven y no cuentan.
 *
 * LISTA BLANCA. Cada entrada dice por qué y desde cuándo. Tres familias:
 *   · DATO DEL ERP: el texto cita lo que contesta o guarda el ERP
 *     («El pedido ya no aplica para SuperFast» es el mensaje literal del NT).
 *   · NO LO VE EL MOSTRADOR: documentos internos (paquete de Diseño con sus
 *     archivos logo.svg, matriz de reglas, censo de procedencia, el prompt en
 *     inglés del servicio de reconstrucción).
 *   · ESTUDIO PENDIENTE: Paso3Bordado.tsx y flujo/paso3/ se reescriben en otra
 *     rama; su lista de cambios está en docs/glosario-pendientes-estudio.md y
 *     se aplica al integrar. Fecha de la excepción: 2026-11-30.
 *
 * Uso: `npm run datos:probar:vocabulario`. */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TERMINOS_OBSOLETOS } from "../../src/lib/textos";
import { extraerConocimientoReno, extraerTextos, type TextoVisible } from "./textos-visibles";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

interface Excepcion {
  /** Prefijo de archivo (con «/»). */
  archivo: string;
  /** Si se da, sólo el texto que lo contiene; si no, todo el archivo. */
  texto?: string;
  porque: string;
  desde: string;
}

export const LISTA_BLANCA: readonly Excepcion[] = [
  /* ESTUDIO PENDIENTE (otra rama lo reescribe). */
  {
    archivo: "src/components/flujo/Paso3Bordado.tsx",
    porque: "estudio en reescritura: pendientes en docs/glosario-pendientes-estudio.md",
    desde: "2026-11-30",
  },
  {
    archivo: "src/components/flujo/paso3/",
    porque: "estudio en reescritura: pendientes en docs/glosario-pendientes-estudio.md",
    desde: "2026-11-30",
  },
  /* DATO DEL ERP. */
  {
    archivo: "src/components/erp/reglas/AvisoDelExpress.tsx",
    texto: "SuperFast",
    porque: "mensaje literal del NT («Lo que diría el NT»)",
    desde: "2026-11-30",
  },
  {
    archivo: "src/lib/erp/matriz-reglas-logotipos.ts",
    porque:
      "matriz de reglas leída del código del ERP (checkout, logo=… son del NT); no la ve el mostrador",
    desde: "2026-11-30",
  },
  {
    archivo: "src/lib/erp/explicacion-del-plan.ts",
    porque: "explicación técnica del plan al NT; usa los nombres de campos del ERP",
    desde: "2026-11-30",
  },
  {
    archivo: "src/lib/erp/digitalizacion-xml.ts",
    porque: "XML del NT (<Item logo=…/>)",
    desde: "2026-11-30",
  },
  {
    archivo: "src/lib/clave-tamano.ts",
    texto: "Logo, pecho, espalda",
    porque: "nombre de la clase de tamaño en el catálogo del ERP (pvcatborimp)",
    desde: "2026-11-30",
  },
  {
    archivo: "src/lib/limites-logo.ts",
    texto: "Logo, pecho, espalda",
    porque: "nombre de la clase de tamaño en el catálogo del ERP (pvcatborimp)",
    desde: "2026-11-30",
  },
  {
    archivo: "src/lib/clave-tamano.ts",
    texto: "logo de pecho o espalda",
    porque: "nombre de la clase de tamaño en el catálogo del ERP (pvcatborimp)",
    desde: "2026-11-30",
  },
  {
    archivo: "src/components/erp/reglas/Demostracion.tsx",
    porque: "descripciones de posición del ERP («BORDAR LOGOTIPO…»); pantalla interna de reglas",
    desde: "2026-11-30",
  },
  /* NO LO VE EL MOSTRADOR. */
  {
    archivo: "src/server/",
    porque: "servidor: registros y el prompt en inglés del servicio de reconstrucción",
    desde: "2026-11-30",
  },
  {
    archivo: "src/lib/paquete-arte/",
    porque:
      "paquete para Diseño (archivos logo.svg, logo.pdf…): nombres de archivo, no vocabulario",
    desde: "2026-11-30",
  },
  {
    archivo: "src/lib/vector/",
    porque: "notas técnicas del compilador del logotipo (logo.eps, versiones del pipeline)",
    desde: "2026-11-30",
  },
  {
    archivo: "src/lib/procedencia.ts",
    porque: "censo interno de procedencia (estado DEMO es su categoría); lo lee /datos",
    desde: "2026-11-30",
  },
  {
    archivo: "src/lib/agente-sucursal.ts",
    porque: "pendientes internos del ERP (SuperFast es la bandera del ERP)",
    desde: "2026-11-30",
  },
  {
    archivo: "src/lib/impresion-pedido.ts",
    porque: "registro de fallas del papel de producción, para desarrollo",
    desde: "2026-11-30",
  },
  {
    archivo: "src/lib/pdf/ejemplo.ts",
    porque: "pedido de ejemplo para las pruebas del PDF",
    desde: "2026-11-30",
  },
  {
    archivo: "src/lib/clientes-demo.ts",
    porque: "clientes de prueba",
    desde: "2026-11-30",
  },
  {
    archivo: "src/components/interno/",
    porque: "panel interno de características",
    desde: "2026-11-30",
  },
  {
    archivo: "src/routes/interno.",
    porque: "ruta interna",
    desde: "2026-11-30",
  },
  {
    archivo: "src/lib/textos.ts",
    porque: "el propio glosario: declara los términos obsoletos para prohibirlos",
    desde: "2026-11-30",
  },
  {
    archivo: "src/lib/reno/herramientas.ts",
    texto: "«quítame el logo»",
    porque: "cita lo que dice el cliente, no lo que dice la pantalla",
    desde: "2026-11-30",
  },
  {
    archivo: "src/lib/reno/herramientas.ts",
    texto: "(`bienvenida`)",
    porque:
      "`bienvenida` es el valor del enum de la herramienta navegar (identificador); el texto dice «inicio»",
    desde: "2026-11-30",
  },
  {
    archivo: "src/lib/reno/guias/INDEX.md",
    texto: "| `logo` |",
    porque: "`logo` es la clave del tema en guias-reno.mjs (identificador)",
    desde: "2026-11-30",
  },
  {
    archivo: "src/lib/porque-del-ajuste.ts",
    texto: "logos-norte-url.ts",
    porque: "cita la ruta de un archivo del repositorio",
    desde: "2026-11-30",
  },
  {
    archivo: "src/lib/cliente-alta.ts",
    texto: "portal del SAT",
    porque: "el portal del SAT es el nombre real del sitio",
    desde: "2026-11-30",
  },
];

function exento(t: TextoVisible): Excepcion | null {
  for (const e of LISTA_BLANCA) {
    if (!t.archivo.startsWith(e.archivo)) continue;
    if (e.texto && !t.texto.includes(e.texto)) continue;
    return e;
  }
  return null;
}

export interface Falla {
  texto: TextoVisible;
  termino: string;
  usar: string;
}

export function revisarVocabulario(): { fallas: Falla[]; exentos: number; revisados: number } {
  const textos = [...extraerTextos(RAIZ), ...extraerConocimientoReno(RAIZ)];
  const fallas: Falla[] = [];
  let exentos = 0;
  for (const t of textos) {
    for (const o of TERMINOS_OBSOLETOS) {
      const m = t.texto.match(o.patron);
      if (!m) continue;
      if (exento(t)) {
        exentos += 1;
        continue;
      }
      fallas.push({ texto: t, termino: m[0], usar: o.usar });
    }
  }
  return { fallas, exentos, revisados: textos.length };
}

const esMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (esMain) {
  const { fallas, exentos, revisados } = revisarVocabulario();
  console.log(`vocabulario: ${revisados} textos visibles revisados, ${exentos} en lista blanca`);
  for (const f of fallas) {
    console.log(
      ` FALLA  ${f.texto.archivo}:${f.texto.linea} «${f.termino}» → ${f.usar} · ${f.texto.texto.slice(0, 110)}`,
    );
  }
  /* El caso que el barandal debe atrapar: si «Carrito» volviera, falla. */
  const prueba = TERMINOS_OBSOLETOS.some((o) => o.patron.test("Ver carrito y continuar"));
  console.log(`${prueba ? "  ok  " : " FALLA"}  el patrón atrapa «Ver carrito y continuar»`);
  const noFalso = !TERMINOS_OBSOLETOS.some((o) => o.patron.test("Elige del catálogo"));
  console.log(`${noFalso ? "  ok  " : " FALLA"}  «catálogo» no cuenta como «logo»`);
  const total = fallas.length + (prueba ? 0 : 1) + (noFalso ? 0 : 1);
  console.log(total === 0 ? "\nvocabulario: todo en orden" : `\nvocabulario: ${total} fallas`);
  process.exit(total === 0 ? 0 : 1);
}
