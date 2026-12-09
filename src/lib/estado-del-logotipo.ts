import { TEXTOS } from "@/lib/textos";
import { cuentaComoBordado, empezoBordado, type Eleccion, type Partida } from "@/lib/calculo";
import { nombreDeLogo } from "@/lib/logos-norte-url";
import { nombreDePosicion } from "@/lib/mapa-de-posiciones";
import { partidaPorGrupos } from "@/lib/personalizacion/grupos-de-piezas";

/** UN SOLO BOTÓN POR PRENDA (Diego, 2026-11-30): «En el carrito hay un botón
 *  en cada prenda que dice PERSONALIZAR BORDADO, se confunde con el botón para
 *  agregar logotipos, eliminar ese botón en cada prenda y dejar solo el de
 *  personalizar el logotipo». La etiqueta es fija; lo que cambia es la línea
 *  de estado que va debajo. */
export const TEXTO_PERSONALIZAR_LOGOTIPO = TEXTOS.logotipo.personalizar;

/** La línea de estado bajo «Personalizar logotipo»: «Sin logotipo», o el
 *  primer bordado de la prenda con su posición («AC2249 · Pecho izquierdo»),
 *  «+N más» si hay otros, y «falta la posición» si se empezó sin lugar. */
export function estadoDelLogotipo(p: Partida): string {
  /* Con grupos de piezas la línea cuenta los bordados de TODOS los grupos. */
  const con = partidaPorGrupos(p).renglones.filter((r) => r.cantidad > 0);
  const nombre = (e: Eleccion) =>
    e.modo === "texto"
      ? `“${e.texto.texto.trim()}”`
      : nombreDeLogo(e.logo, e.logoNombre, "Logotipo");
  const puestos = new Map<string, string>();
  for (const r of con)
    for (const [clave, e] of Object.entries(r.elecciones))
      if (cuentaComoBordado(e)) {
        const n = nombre(e);
        const llave = `${n}|${clave}`;
        if (!puestos.has(llave)) puestos.set(llave, `${n} · ${nombreDePosicion(clave, p.modelo)}`);
      }
  const [primero, ...resto] = [...puestos.values()];
  if (primero) return resto.length > 0 ? `${primero} · +${resto.length} más` : primero;
  for (const r of con)
    for (const e of Object.values(r.elecciones))
      if (empezoBordado(e)) return `${nombre(e)} · falta la posición`;
  return "Sin logotipo";
}
