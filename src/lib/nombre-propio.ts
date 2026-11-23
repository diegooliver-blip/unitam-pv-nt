/* EL NOMBRE DEL CLIENTE PARA LEERLO (Diego, 2026-11-23). El ERP guarda el
 * nombre en mayúsculas; en pantalla se lee mejor como nombre propio:
 * «DIEGO CARTAGENA» → «Diego Cartagena». Es SOLO presentación: el dato del
 * pedido y lo que viaja al ERP no cambian.
 *
 * Las siglas se quedan en mayúsculas: lo que lleva puntos («S.A.», «R.»), lo
 * que no tiene vocales («CV», «RL», «SC»), las razones sociales conocidas
 * («SA», «SAPI»…) y el «DE» de «SA DE CV». Los conectores («de», «la», «y»…)
 * van en minúscula salvo al principio. */

const SIGLAS = new Set(["SA", "SAPI", "SAB", "AC", "IAP", "SPR", "SC", "RL", "CV", "RI", "MI"]);
const CONECTORES = new Set(["de", "del", "la", "las", "los", "el", "y", "e", "en", "con", "para"]);

const esSigla = (t: string) => {
  const limpio = t.replace(/[.,]/g, "").toUpperCase();
  if (limpio === "") return false;
  if (t.includes(".") && /^[A-ZÁÉÍÓÚÑ.]+,?$/i.test(t)) return true;
  if (SIGLAS.has(limpio)) return true;
  return limpio.length >= 2 && !/[AEIOUÁÉÍÓÚÜ]/.test(limpio) && /^[A-ZÑ]+$/.test(limpio);
};

export function nombrePropio(nombre: string): string {
  const tokens = nombre.trim().split(/\s+/).filter(Boolean);
  return tokens
    .map((t, i) => {
      if (esSigla(t)) return t.toUpperCase();
      const bajo = t.toLocaleLowerCase("es-MX");
      /* «SA DE CV», «S DE RL»: el DE entre siglas es parte de la sigla. */
      const antes = tokens[i - 1] ?? "";
      const despues = tokens[i + 1] ?? "";
      if (bajo === "de" && (esSigla(antes) || antes.length === 1) && esSigla(despues)) return "DE";
      if (i > 0 && CONECTORES.has(bajo)) return bajo;
      /* Respeta guiones y apóstrofos: «PÉREZ-GIL» → «Pérez-Gil». */
      return bajo.replace(
        /(^|[-'’])(\p{L})/gu,
        (_, sep: string, l: string) => sep + l.toLocaleUpperCase("es-MX"),
      );
    })
    .join(" ");
}
