import { huellaDeLogotipo } from "@/lib/banco-de-logotipos";
import type { Eleccion, Partida } from "@/lib/calculo";
import { partidasPorGrupos } from "@/lib/personalizacion/grupos-de-piezas";

/* EL LOGOTIPO ESTACIONADO EN 4.1 (Diego, 2026-10-15, «logotipo primero»).
 *
 * El estudio abre en 4.1 Logotipo y `Logo` necesita una clave donde guardar el
 * arte, así que se guarda en la primera posición del ERP marcada con
 * `Eleccion.sinPosicion`. Antes la marca vivía en el estado de React del
 * Editor: si quien atiende salía del estudio antes de tocar dónde va (atrás al
 * catálogo, carrito, recarga con borrador), la marca se perdía y el logotipo
 * quedaba en una posición que nadie eligió —se pintaba, se cobraba y viajaba
 * al NT (pedido-pv) en esa clave—. Visto en e2e/v36-integracion-espalda: «U4».
 *
 * Ahora la marca vive en el pedido. Lo que la respeta:
 *  - `cuentaComoBordado` (calculo.ts): el punto común de totales, solicitud
 *    al servidor/NT, PDF y plan JSON. Marcada = no es bordado.
 *  - `revisarCierre` / `bloqueosConPaso` (cierre.ts): BLOQUEA, y dice que se
 *    arregla en 4.2 «Dónde va».
 *  - el Editor: la lee para mostrar el logotipo «Sin posición» y la quita al
 *    asignar posición en 4.2. */

export type LogoSinPosicion = {
  partida: string;
  descripcion: string;
  clave: string;
  nombre: string;
  /** Lo estacionado es un TEXTO, no un logotipo: el aviso lo dice así. */
  esTexto?: true;
};

/** La clave estacionada de un juego de elecciones, o `null`. */
export function claveSinPosicion(
  elecciones: Readonly<Record<string, Eleccion | undefined>>,
): string | null {
  return Object.keys(elecciones).find((k) => elecciones[k]?.sinPosicion) ?? null;
}

/** Nombre con que se le dice a quien atiende qué logotipo es. */
export function nombreDelEstacionado(e: Eleccion): string {
  if (e.modo === "texto") return e.texto.texto.trim() ? `«${e.texto.texto.trim()}»` : "de texto";
  /* Un arte recién subido guarda su imagen (data:… o una URL) donde iría la
   * clave: eso nunca se le enseña a quien atiende (v46, 1-dic: el cierre
   * imprimía «data:image/png;base64,…»). */
  const legible = (s?: string | null) => {
    const t = s?.trim();
    return t && !/^(data:|blob:|https?:)/i.test(t) && t !== "ARTE-CLIENTE" && t.length <= 60
      ? t
      : "";
  };
  return (
    legible(e.logoNombre) || legible(e.logo) || (e.arteDelCliente ? "nuevo del cliente" : "elegido")
  );
}

/** Hay algo que colocar: un arte (clave o nombre) o un texto escrito. */
function tieneContenido(e: Eleccion): boolean {
  if (e.modo === "texto") return Boolean(e.texto.texto.trim());
  return Boolean(e.logo?.trim() || e.logoNombre?.trim());
}

/** Todos los logotipos estacionados del pedido, uno por partida y clave
 *  (las tallas de una partida comparten el juego: no se repite por talla). */
export function logosSinPosicion(partidas: readonly Partida[]): LogoSinPosicion[] {
  partidas = partidasPorGrupos(partidas); // todos los grupos de piezas, no sólo el activo
  const out: LogoSinPosicion[] = [];
  const vistos = new Set<string>();
  /* UN LOGOTIPO YA PUESTO EN OTRA PRENDA NO FALTA (v46, 1-dic). «Usar todos»
   * deja cada logotipo nuevo estacionado en cada prenda; si quien atiende lo
   * pone sólo en la camisa, en la filipina y el overol no va, y el cierre no
   * debe frenar por eso. Estacionado no se cobra, no se pinta ni sale al NT
   * (`cuentaComoBordado`, `plan-json`): ahí simplemente no va. Sólo falta
   * cuando no está puesto en NINGUNA prenda. */
  const puestos = new Set<string>();
  for (const p of partidas)
    for (const r of p.renglones)
      for (const e of Object.values(r.elecciones))
        if (e && !e.sinPosicion && e.modo !== "texto" && tieneContenido(e))
          puestos.add(huellaDeLogotipo(e));
  for (const p of partidas)
    for (const r of p.renglones) {
      if (r.cantidad <= 0) continue;
      for (const [clave, e] of Object.entries(r.elecciones)) {
        if (!e?.sinPosicion) continue;
        /* El cajón VACÍO del 4.1 (el Editor lo abre al entrar, antes de
         * elegir nada) no es un logotipo: sin arte ni texto no hay nada que
         * colocar, y bloquear por él frenaba un pedido sin bordado. */
        if (!tieneContenido(e)) continue;
        if (e.modo !== "texto" && puestos.has(huellaDeLogotipo(e))) continue;
        const llave = `${p.id}::${clave}`;
        if (vistos.has(llave)) continue;
        vistos.add(llave);
        out.push({
          partida: p.id,
          descripcion: p.descripcion,
          clave,
          nombre: nombreDelEstacionado(e),
          ...(e.modo === "texto" ? { esTexto: true as const } : {}),
        });
      }
    }
  return out;
}

/** Lo que dice el cierre, con el paso que lo arregla. */
export function motivoSinPosicion(l: LogoSinPosicion): string {
  /* Un TEXTO sin lugar se dice texto (2026-12-14): el cierre anunciaba «el logotipo Ana López». */
  return `Falta elegir dónde va ${l.esTexto ? "el texto" : "el logotipo"} ${l.nombre} (${l.descripcion}): en el estudio, 4.2 Dónde va.`;
}

/** DÓNDE SE ESTACIONA UN LOGOTIPO NUEVO (v46 · A1, 1-dic). El cajón es una
 *  clave real del ERP, pero NO de una parte que ya lleva algo (puesto o
 *  estacionado): con 3 logotipos agregados seguidos, los tres caían en claves
 *  de Pecho izquierdo y, al soltar la marca en su lugar, se cobraban encimados
 *  y la previa sólo dibujaba uno. Primero una parte vacía; si todas llevan
 *  algo, la primera clave libre (como antes), y `soltarProvisional` ya no lo
 *  suelta ahí (`parteConOtroLogotipo`). `partes` = las claves de cada parte,
 *  en el orden del mapa. */
export function cajonParaEstacionar(
  partes: readonly (readonly string[])[],
  elecciones: Readonly<Record<string, Eleccion | undefined>>,
  evita: readonly (string | null)[] = [],
): string | null {
  const ocupada = (c: string) => Boolean(elecciones[c]) || evita.includes(c);
  for (const claves of partes) if (claves.length > 0 && !claves.some(ocupada)) return claves[0]!;
  return partes.flat().find((c) => !ocupada(c)) ?? null;
}

/** ¿En la parte de `clave` hay OTRO logotipo distinto (puesto o estacionado)?
 *  Soltar ahí el estacionado lo encimaría: no se suelta en su lugar. */
export function parteConOtroLogotipo(
  clavesDeLaParte: readonly string[],
  clave: string,
  elecciones: Readonly<Record<string, Eleccion | undefined>>,
): boolean {
  const propio = elecciones[clave];
  const huella = (e: Eleccion) => `${e.logo ?? ""}|${e.logoNombre ?? ""}`;
  return clavesDeLaParte.some((k) => {
    const e = elecciones[k];
    return (
      k !== clave &&
      e !== undefined &&
      e.modo === "imagen" &&
      tieneContenido(e) &&
      (!propio || huella(e) !== huella(propio))
    );
  });
}
