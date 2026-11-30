/* Extractor de los textos que una persona VE en la tablet o en el PDF.
 *
 * Lee los .tsx/.ts de src/ con el compilador de TypeScript (AST, no regex) y
 * devuelve cada texto con su archivo, línea y tipo:
 *
 *   jsx        texto entre etiquetas (<button>Agregar</button>)
 *   atributo   title, aria-label, placeholder, alt, label, … con valor literal
 *   mensaje    literal de un .ts/.tsx que parece frase (aviso, error, PDF, Reno)
 *
 * Lo usan el inventario (`scripts/inventario-textos.ts`) y el barandal
 * (`evals/datos/reglas-vocabulario.ts`). No decide nada: sólo encuentra.
 */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

export type TipoDeTexto = "jsx" | "atributo" | "mensaje";

export interface TextoVisible {
  texto: string;
  archivo: string; // relativo a la raíz, con «/»
  linea: number;
  tipo: TipoDeTexto;
  /** El atributo de donde salió (title, aria-label…) o la propiedad/llamada. */
  donde?: string;
}

/** Atributos JSX cuyo valor llega a la pantalla o al lector de pantalla. */
export const ATRIBUTOS_VISIBLES = new Set([
  "title",
  "aria-label",
  "aria-description",
  "aria-roledescription",
  "aria-valuetext",
  "placeholder",
  "alt",
  "label",
  "etiqueta",
  "titulo",
  "subtitulo",
  "texto",
  "mensaje",
  "detalle",
  "descripcion",
  "ayuda",
  "leyenda",
  "pregunta",
  "confirmar",
  "cancelar",
  "textoConfirmar",
  "textoCancelar",
  "accion",
  "vacio",
  "destino",
]);

/** Propiedades de objeto cuyo valor literal termina en pantalla. */
const PROPIEDADES_VISIBLES = new Set([
  ...ATRIBUTOS_VISIBLES,
  "nombre",
  "motivo",
  "aviso",
  "error",
  "razon",
  "boton",
  "titular",
  "concepto",
  "resumen",
  "frase",
]);

/** Una cadena «parece frase» si trae letras y un espacio, o empieza con mayúscula. */
function pareceFrase(s: string): boolean {
  const t = s.trim();
  if (t.length < 3) return false;
  if (!/[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(t)) return false;
  // Rutas, clases de CSS, identificadores, urls, selectores.
  if (/^[a-z0-9_.\-/:#@[\]()=>]+$/.test(t)) return false;
  if (/^(https?:|\/|\.\/|\.\.\/|data:|#|--)/.test(t)) return false;
  if (/^[a-z][a-zA-Z0-9]*$/.test(t)) return false; // camelCase suelto
  if (/^[A-Z0-9_]+$/.test(t) && !/\s/.test(t)) return false; // CONSTANTE
  // Muchas clases de tailwind: «flex items-center gap-2 …»
  const palabras = t.split(/\s+/);
  const conGuion = palabras.filter((p) =>
    /^[a-z!-]+[a-z0-9]*[-:[\]/.][a-z0-9[\]/.%:-]*$/.test(p),
  ).length;
  if (palabras.length > 1 && conGuion / palabras.length > 0.5) return false;
  return /\s/.test(t) || /^[A-ZÁÉÍÓÚÑ¿¡«]/.test(t);
}

function limpia(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

function recorrer(dir: string, salida: string[]) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === "node_modules" || e.name.startsWith(".")) continue;
      recorrer(p, salida);
    } else if (
      /\.(tsx|ts)$/.test(e.name) &&
      !/\.d\.ts$/.test(e.name) &&
      e.name !== "routeTree.gen.ts"
    ) {
      salida.push(p);
    }
  }
}

/** Llamadas cuyo primer argumento es código, no texto (no cuentan como mensaje). */
const LLAMADAS_TECNICAS = new Set([
  "querySelector",
  "querySelectorAll",
  "getElementById",
  "addEventListener",
  "removeEventListener",
  "getItem",
  "setItem",
  "removeItem",
  "fetch",
  "require",
  "import",
  "createElement",
  "getPropertyValue",
  "setProperty",
  "matchMedia",
  "postMessage",
  "split",
  "join",
  "replace",
  "startsWith",
  "endsWith",
  "includes",
  "indexOf",
  "toLocaleString",
  "toLocaleDateString",
  "Intl",
  "RegExp",
  "debug",
  "log",
  "info",
  "warn",
  "trace",
  "cn",
  "clsx",
]);

/** Un archivo GENERADO desde datos del ERP o de Drive (catálogos, índices,
 * precios) no es texto de la interfaz: sus cadenas son datos y no se vigilan. */
export function esArchivoDeDatos(archivo: string, fuente: string): boolean {
  if (/[.-]generado\.ts$/.test(archivo)) return true;
  return /ARCHIVO GENERADO/.test(fuente.slice(0, 400));
}

export function extraerDeArchivo(abs: string, raiz: string): TextoVisible[] {
  const fuente = fs.readFileSync(abs, "utf8");
  if (esArchivoDeDatos(abs, fuente)) return [];
  const archivo = path.relative(raiz, abs).split(path.sep).join("/");
  const sf = ts.createSourceFile(
    abs,
    fuente,
    ts.ScriptTarget.Latest,
    true,
    abs.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const fuera: TextoVisible[] = [];
  const linea = (n: ts.Node) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
  const vistos = new Set<ts.Node>();

  const meter = (texto: string, n: ts.Node, tipo: TipoDeTexto, donde?: string) => {
    const t = limpia(texto);
    if (!t || !/[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(t)) return;
    fuera.push({ texto: t, archivo, linea: linea(n), tipo, donde });
  };

  const textoDeLiteral = (e: ts.Expression): string | null => {
    if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) return e.text;
    if (ts.isTemplateExpression(e)) {
      return e.head.text + e.templateSpans.map((s) => "{…}" + s.literal.text).join("");
    }
    return null;
  };

  const visitar = (n: ts.Node) => {
    // Texto JSX
    if (ts.isJsxText(n)) {
      if (n.text.trim()) meter(n.text, n, "jsx");
    }
    // Atributo JSX
    else if (ts.isJsxAttribute(n)) {
      const nombre = n.name.getText(sf);
      if (ATRIBUTOS_VISIBLES.has(nombre) && n.initializer) {
        let e: ts.Expression | undefined;
        if (ts.isStringLiteral(n.initializer)) e = n.initializer;
        else if (ts.isJsxExpression(n.initializer) && n.initializer.expression)
          e = n.initializer.expression;
        const marcar = (x: ts.Expression) => {
          const t = textoDeLiteral(x);
          if (t !== null) {
            vistos.add(x);
            meter(t, x, "atributo", nombre);
          } else if (ts.isConditionalExpression(x)) {
            marcar(x.whenTrue);
            marcar(x.whenFalse);
          } else if (
            ts.isBinaryExpression(x) &&
            x.operatorToken.kind === ts.SyntaxKind.BarBarToken
          ) {
            marcar(x.right);
          } else if (ts.isParenthesizedExpression(x)) marcar(x.expression);
        };
        if (e) marcar(e);
      }
    }
    // Literal suelto: dentro de JSX ({cond ? "a" : "b"}) o mensaje en lógica
    else if (
      (ts.isStringLiteral(n) ||
        ts.isNoSubstitutionTemplateLiteral(n) ||
        ts.isTemplateExpression(n)) &&
      !vistos.has(n)
    ) {
      const p = n.parent;
      const esImport =
        p &&
        (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isExternalModuleReference(p));
      const esTipo = p && (ts.isLiteralTypeNode(p) || (ts.isPropertyAssignment(p) && p.name === n));
      const esClave = p && ts.isElementAccessExpression(p);
      const esComparacion =
        p &&
        ts.isBinaryExpression(p) &&
        [
          ts.SyntaxKind.EqualsEqualsEqualsToken,
          ts.SyntaxKind.ExclamationEqualsEqualsToken,
          ts.SyntaxKind.EqualsEqualsToken,
        ].includes(p.operatorToken.kind);
      const esCaso = p && ts.isCaseClause(p);
      let llamadaTecnica = false;
      if (p && ts.isCallExpression(p)) {
        const f = p.expression;
        const nom = ts.isPropertyAccessExpression(f)
          ? f.name.text
          : ts.isIdentifier(f)
            ? f.text
            : "";
        llamadaTecnica = LLAMADAS_TECNICAS.has(nom);
      }
      /* Un literal dentro de un atributo que no se ve (className, data-*,
       * key…) no es texto: `className={`clave-de-logo ${x}`}`. */
      const atributoJsx =
        p &&
        (ts.isJsxAttribute(p) ||
          (ts.isJsxExpression(p) &&
            p.parent !== undefined &&
            ts.isJsxAttribute(p.parent) &&
            !ATRIBUTOS_VISIBLES.has(p.parent.name.getText(sf))));
      if (
        !esImport &&
        !esTipo &&
        !esClave &&
        !esComparacion &&
        !esCaso &&
        !llamadaTecnica &&
        !atributoJsx
      ) {
        const t = textoDeLiteral(n as ts.Expression);
        if (t !== null && pareceFrase(t)) {
          let donde: string | undefined;
          if (p && ts.isPropertyAssignment(p)) donde = p.name.getText(sf);
          // Solo cuenta un literal de propiedad si la propiedad es de las visibles,
          // o si es una frase clara (con espacio y mayúscula inicial).
          const fraseClara = /\s/.test(t.trim()) && /^[A-ZÁÉÍÓÚÑ¿¡«]/.test(t.trim());
          if (!donde || PROPIEDADES_VISIBLES.has(donde) || fraseClara) {
            // className y similares nunca
            const enJsxExpr = p && ts.isJsxExpression(p);
            meter(t, n, enJsxExpr ? "jsx" : "mensaje", donde);
          }
        }
      }
    }
    ts.forEachChild(n, visitar);
  };
  visitar(sf);
  return fuera;
}

export function extraerTextos(raiz: string, carpetas = ["src"]): TextoVisible[] {
  const archivos: string[] = [];
  for (const c of carpetas) recorrer(path.join(raiz, c), archivos);
  archivos.sort();
  return archivos.flatMap((a) => extraerDeArchivo(a, raiz));
}

/** Textos de conocimiento de Reno en markdown (src/lib/reno*), línea por línea. */
export function extraerConocimientoReno(raiz: string): TextoVisible[] {
  const fuera: TextoVisible[] = [];
  const base = path.join(raiz, "src", "lib");
  const dirs = fs.readdirSync(base).filter((d) => d.startsWith("reno"));
  const md: string[] = [];
  for (const d of dirs) {
    const p = path.join(base, d);
    if (fs.statSync(p).isDirectory()) {
      const pila = [p];
      while (pila.length) {
        const x = pila.pop()!;
        for (const e of fs.readdirSync(x, { withFileTypes: true })) {
          const q = path.join(x, e.name);
          if (e.isDirectory()) pila.push(q);
          else if (/\.md$/.test(e.name)) md.push(q);
        }
      }
    }
  }
  for (const a of md.sort()) {
    const archivo = path.relative(raiz, a).split(path.sep).join("/");
    fs.readFileSync(a, "utf8")
      .split(/\r?\n/)
      .forEach((l, i) => {
        if (l.trim())
          fuera.push({
            texto: limpia(l),
            archivo,
            linea: i + 1,
            tipo: "mensaje",
            donde: "reno-md",
          });
      });
  }
  return fuera;
}
