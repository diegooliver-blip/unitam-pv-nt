/* «ASÍ SE BORDA CADA NOMBRE» (orden de Diego, 2026-12-14: «en el resumen del
 * pedido se vea la previsualización de cómo se va a bordar cada uno de los 10
 * nombres, para que el cliente sienta la seguridad de que se están generando
 * los 10 bordados diferentes»).
 *
 * Lógica pura: de una partida sale, por cada posición que lleva «texto
 * distinto por prenda», la lista de sus piezas EN EL ORDEN DE LA LISTA, cada
 * una con su talla, su número de pieza (el mismo «pieza N» del estudio y del
 * candado de `texto-incompleto.ts`) y su texto. Una pieza sin texto sale
 * marcada (`falta`), nunca con el nombre de otra; si la lista trae menos
 * renglones que piezas de una talla, las que sobran salen también como falta.
 * Con grupos de piezas cada grupo aporta SU lista (rotulada con sus piezas).
 *
 * La pantalla (`cierre/AsiSeBordaCadaNombre.tsx`) dibuja cada entrada con el
 * motor de la previa (`TextoEnLaPrenda` + `piezaEnVista = indice`); el
 * documento impreso (`DocumentoPedido.tsx`) las lista como texto.
 * DEPURAR: evals/datos/reglas-cada-nombre-en-el-resumen.ts. */
import type { TextoBordado } from "@/lib/bordado";
import type { Eleccion, Partida, RenglonTalla } from "@/lib/calculo";
import { posicionDeClave } from "@/lib/mapa-de-posiciones";
import { gruposDe, tieneGrupos } from "@/lib/personalizacion/grupos-de-piezas";

export type NombreDeLaPieza = {
  /** Índice de la fila en `nombresPorPieza` (lo que recibe `piezaEnVista`).
   *  `null` = pieza que la lista no trae (lista más corta que las piezas). */
  indice: number | null;
  /** Número de pieza a la vista: `indice + 1`; `null` si la lista no la trae. */
  pieza: number | null;
  talla: string;
  /** Cuántas piezas de esa talla llevan este texto (casi siempre 1). */
  cantidad: number;
  /** Lo que se borda en el renglón 1 de esa pieza, tal cual se capturó. */
  texto: string;
  /** Sin texto: se marca «Falta el texto», no se inventa ni se hereda. */
  falta: boolean;
  /** «CH · pieza 3» · «CH · pieza 3 · 2 piezas» · «CH · sin renglón en la lista». */
  rotulo: string;
};

export type NombresDeUnaPosicion = {
  /** Estable para la `key`: clave de la posición + número de lista. */
  id: string;
  clave: string;
  /** Nombre de mostrador de la posición («Pecho izquierdo»). */
  posicion: string;
  /** Sólo con grupos de piezas: «CH · grupo de 3 piezas». */
  grupo: string | null;
  /** El texto bordado de donde salen la letra, el hilo y el tamaño. */
  bordado: TextoBordado;
  /** Los renglones comunes (2 y 3) que acompañan a cada nombre. */
  renglonesComunes: string[];
  entradas: NombreDeLaPieza[];
  /** Entradas con texto. */
  nombres: number;
  /** Piezas que cubre la sección (con y sin texto). */
  piezas: number;
  /** Piezas sin texto. */
  faltan: number;
  /** «10 nombres · 10 piezas» · «8 de 10 nombres · 10 piezas». */
  conteo: string;
};

type Unidad = {
  talla: string;
  cantidad: number;
  elecciones: Record<string, Eleccion>;
  sku: string;
  grupo: string | null;
};

function unidadesDe(r: RenglonTalla): Unidad[] {
  if (!(r.cantidad > 0)) return [];
  if (!tieneGrupos(r))
    return [
      { talla: r.talla, cantidad: r.cantidad, elecciones: r.elecciones, sku: r.sku, grupo: null },
    ];
  return gruposDe(r)
    .filter((g) => g.cantidad > 0)
    .map((g) => ({
      talla: r.talla,
      cantidad: g.cantidad,
      elecciones: g.activo ? r.elecciones : g.elecciones,
      sku: r.sku,
      grupo: `${r.talla} · grupo de ${g.cantidad} ${g.cantidad === 1 ? "pieza" : "piezas"}`,
    }));
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export function conteoDeNombres(nombres: number, piezas: number): string {
  const p = plural(piezas, "pieza", "piezas");
  return nombres === piezas
    ? `${plural(nombres, "nombre", "nombres")} · ${p}`
    : `${nombres} de ${piezas} nombres · ${p}`;
}

/** Las secciones «Así se borda cada nombre» de una partida: una por posición
 *  con texto distinto por prenda (y por lista distinta, si hay grupos). Sin
 *  texto por pieza devuelve []. */
export function nombresPorPiezaDeLaPartida(p: Pick<Partida, "renglones">): NombresDeUnaPosicion[] {
  type EnArmado = NombresDeUnaPosicion & { huella: string; vistas: Set<number> };
  const secciones: EnArmado[] = [];
  for (const r of p.renglones)
    for (const u of unidadesDe(r))
      for (const [clave, e] of Object.entries(u.elecciones)) {
        if (!e || e.modo !== "texto" || e.sinPosicion) continue;
        const lista = e.texto.nombresPorPieza ?? [];
        if (lista.length === 0) continue;
        /* Las tallas de una prenda comparten la MISMA lista (cada una borda
         * sus filas): misma lista + misma letra/hilo = una sola sección. Un
         * grupo de piezas con su propia lista abre la suya. */
        const huella = JSON.stringify([
          clave,
          u.grupo,
          lista,
          e.texto.texto.split(/\r?\n/).slice(1),
          e.texto.fuente,
          e.texto.colorHex,
          e.texto.altoLetraCm,
          e.texto.hiloClave,
          e.texto.tipoLetra,
          e.texto.porRenglon ?? null,
        ]);
        let s = secciones.find((x) => x.huella === huella);
        if (!s) {
          s = {
            huella,
            vistas: new Set(),
            id: `${clave}#${secciones.filter((x) => x.clave === clave).length + 1}`,
            clave,
            posicion: posicionDeClave(clave, u.sku)?.nombre ?? clave,
            grupo: u.grupo,
            bordado: e.texto,
            renglonesComunes: e.texto.texto
              .split(/\r?\n/)
              .slice(1)
              .map((l) => l.trim())
              .filter((l) => l !== ""),
            entradas: [],
            nombres: 0,
            piezas: 0,
            faltan: 0,
            conteo: "",
          };
          secciones.push(s);
        }
        let cubiertas = 0;
        lista.forEach((n, k) => {
          if (n.talla !== u.talla) return;
          cubiertas += n.cantidad;
          if (s.vistas.has(k)) return;
          s.vistas.add(k);
          const texto = (n.textos[0] ?? "").trim();
          s.entradas.push({
            indice: k,
            pieza: k + 1,
            talla: n.talla,
            cantidad: n.cantidad,
            texto,
            falta: texto === "",
            rotulo:
              `${n.talla} · pieza ${k + 1}` + (n.cantidad > 1 ? ` · ${n.cantidad} piezas` : ""),
          });
        });
        /* La lista trae menos renglones que piezas de esta talla: las que
         * sobran existen y no tienen texto. Se dicen, no se callan. */
        const sinRenglon = Math.max(0, Math.floor(u.cantidad - cubiertas));
        if (sinRenglon > 0)
          s.entradas.push({
            indice: null,
            pieza: null,
            talla: u.talla,
            cantidad: sinRenglon,
            texto: "",
            falta: true,
            rotulo:
              `${u.talla} · sin renglón en la lista` +
              (sinRenglon > 1 ? ` · ${sinRenglon} piezas` : ""),
          });
      }
  return secciones.map(({ huella: _h, vistas: _v, ...s }) => {
    /* En el orden de la lista (pieza 1, 2, 3…); las que la lista no trae, al final. */
    const entradas = [...s.entradas].sort(
      (a, b) => (a.indice ?? Number.MAX_SAFE_INTEGER) - (b.indice ?? Number.MAX_SAFE_INTEGER),
    );
    const piezas = entradas.reduce((t, x) => t + x.cantidad, 0);
    const faltan = entradas.reduce((t, x) => t + (x.falta ? x.cantidad : 0), 0);
    const nombres = piezas - faltan;
    return { ...s, entradas, piezas, faltan, nombres, conteo: conteoDeNombres(nombres, piezas) };
  });
}

/** Lo mismo, renglón por renglón de texto, para el documento impreso:
 *  «Pecho izquierdo — CH · pieza 1: ANA · CH · pieza 2: (falta el texto)». */
export function renglonesImpresosDeNombres(p: Pick<Partida, "renglones">): string[] {
  return nombresPorPiezaDeLaPartida(p).map(
    (s) =>
      `${s.posicion}${s.grupo ? ` (${s.grupo})` : ""}, ${s.conteo} — ` +
      s.entradas.map((x) => `${x.rotulo}: ${x.falta ? "(falta el texto)" : x.texto}`).join(" · "),
  );
}
