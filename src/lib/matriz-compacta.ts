/* Vuelve a armar las posiciones de `matriz-posiciones.compacta.json`
 * (`scripts/compactar-matriz.mjs`): cada fila trae, en el orden de `campos`,
 * el valor tal cual (número, booleano o null) o, si es texto, su índice en
 * `textos`; `genericos` y `medidas` apuntan a sus tablas. Sale idéntica a
 * `matriz-posiciones.json` (lo fija `evals/datos/reglas-matriz-compacta.ts`). */

type Valor = string | number | boolean | null;

export type MatrizCompacta = {
  campos: readonly string[];
  textos: readonly string[];
  genericos: readonly (readonly string[])[];
  valores: readonly (readonly [number | null, number | null, number | null])[];
  tallas: readonly string[];
  medidas: readonly (readonly number[])[];
  filas: readonly (readonly Valor[])[];
};

export function expandirMatriz(c: MatrizCompacta): Record<string, unknown>[] {
  const medidas = c.medidas.map((plano) => {
    const m: Record<
      string,
      { ancho: number | null; alto: number | null; diametro: number | null }
    > = {};
    for (let i = 0; i < plano.length; i += 2) {
      const [ancho, alto, diametro] = c.valores[plano[i + 1]!]!;
      m[c.tallas[plano[i]!]!] = { ancho, alto, diametro };
    }
    return m;
  });
  return c.filas.map((fila) => {
    const p: Record<string, unknown> = {};
    c.campos.forEach((campo, i) => {
      const v = fila[i];
      if (campo === "genericos") p[campo] = [...c.genericos[v as number]!];
      else if (campo === "medidas")
        // Copia propia por posición, como en el original: nadie comparte objetos.
        p[campo] = Object.fromEntries(
          Object.entries(medidas[v as number]!).map(([t, m]) => [t, { ...m }]),
        );
      else p[campo] = typeof v === "string" ? c.textos[Number(v)] : v;
    });
    return p;
  });
}
