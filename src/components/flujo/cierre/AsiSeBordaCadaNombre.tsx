import { useEffect, useMemo, useRef, useState } from "react";
import { colorDelRenglon, hexDelColor, TextoEnLaPrenda } from "@/components/erp/TextoEnLaPrenda";
import { textoDeVista, type TextoBordado } from "@/lib/bordado";
import type { Partida } from "@/lib/calculo";
import { renglonesDeTexto } from "@/lib/texto-bordado";
import { medirBloquePorRenglon } from "@/lib/texto-junto-al-logo";
import {
  nombresPorPiezaDeLaPartida,
  type NombreDeLaPieza,
  type NombresDeUnaPosicion,
} from "@/lib/textos/nombres-por-pieza";

/* «ASÍ SE BORDA CADA NOMBRE» (orden de Diego, 2026-12-14).
 *
 * Con «texto distinto por prenda» la hoja enseñaba UNA sola miniatura (la del
 * primer nombre). Aquí va UNA POR PIEZA: el texto real de esa pieza dibujado
 * con el MISMO motor de la previa (`TextoEnLaPrenda`: su letra, su hilo y su
 * medida del ERP, pasado por el bordado en satín), rotulada «CH · pieza 3» y
 * con el texto debajo en letra normal. Todas las miniaturas de una posición van
 * a la MISMA escala: un nombre largo se ve más ancho que uno corto, como en la
 * prenda. Una pieza sin texto dice «Falta el texto»; no se inventa nada.
 *
 * LIGERO CON MUCHAS PIEZAS: no se dibuja nada hasta que la sección se acerca a
 * la pantalla, y entonces las miniaturas entran por tandas (el motor guarda
 * cada bordado: volver a la hoja no recalcula). La sección se pliega y nace
 * ABIERTA. Qué sale y en qué orden: `lib/textos/nombres-por-pieza.ts`. */

/** La caja útil de cada miniatura (px CSS). */
const ANCHO_MINI = 148;
const ALTO_MINI = 46;
/** Cuántas miniaturas entran por tanda y cada cuánto. */
const TANDA = 6;
const PAUSA_MS = 90;

/** El texto de UNA pieza, como lo dibuja la previa (renglón 1 = su nombre). */
const deLaPieza = (t: TextoBordado, indice: number): TextoBordado => ({
  ...t,
  piezaEnVista: indice,
});

/** Lo que mide el dibujo de esa pieza, con el aire de acentos del motor. */
function medida(t: TextoBordado): { ancho: number; alto: number } | null {
  const renglones = renglonesDeTexto(textoDeVista(t).texto);
  if (renglones.length === 0) return null;
  const m = medirBloquePorRenglon(t, renglones);
  if (!(m.anchoCm > 0) || !(m.altoCm > 0)) return null;
  const primero = m.renglones[0]!.altoCm;
  const ultimo = m.renglones[m.renglones.length - 1]!.altoCm;
  return { ancho: m.anchoCm, alto: m.altoCm + primero * 0.45 + ultimo * 0.3 };
}

/** ¿El hilo es tan claro que se perdería sobre el fondo blanco de la hoja? */
function hiloClaro(t: TextoBordado): boolean {
  const hex = hexDelColor(colorDelRenglon(t, 0));
  if (!hex) return false;
  const v = Number.parseInt(hex.slice(1), 16);
  const luz = 0.2126 * ((v >> 16) & 255) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255);
  return luz > 200;
}

/** Cuántas miniaturas ya se pueden dibujar: 0 hasta que la sección se acerca a
 *  la pantalla; luego sube por tandas hasta `total`. */
function usePorTandas(total: number, abierto: boolean) {
  const raiz = useRef<HTMLElement>(null);
  const [cerca, setCerca] = useState(false);
  const [listas, setListas] = useState(0);
  useEffect(() => {
    const el = raiz.current;
    if (cerca || !el) return;
    if (typeof IntersectionObserver === "undefined") {
      setCerca(true);
      return;
    }
    const io = new IntersectionObserver(
      (vistas) => vistas.some((v) => v.isIntersecting) && setCerca(true),
      { rootMargin: "400px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [cerca]);
  useEffect(() => {
    if (!cerca || !abierto || listas >= total) return;
    const t = setTimeout(
      () => setListas((n) => Math.min(total, n + TANDA)),
      listas === 0 ? 0 : PAUSA_MS,
    );
    return () => clearTimeout(t);
  }, [cerca, abierto, listas, total]);
  return { raiz, listas: Math.min(listas, total) };
}

export function AsiSeBordaCadaNombre({ partida }: { partida: Pick<Partida, "renglones"> }) {
  const secciones = useMemo(() => nombresPorPiezaDeLaPartida(partida), [partida]);
  if (secciones.length === 0) return null;
  return (
    <>
      {secciones.map((s) => (
        <Seccion key={s.id} s={s} />
      ))}
    </>
  );
}

function Seccion({ s }: { s: NombresDeUnaPosicion }) {
  const [abierto, setAbierto] = useState(true);
  const { raiz, listas } = usePorTandas(s.entradas.length, abierto);
  /* UNA SOLA ESCALA para toda la posición: el nombre más ancho (o el más alto)
   * llena la caja y los demás salen en proporción. */
  const pxPorCm = useMemo(() => {
    let ancho = 0;
    let alto = 0;
    for (const x of s.entradas) {
      if (x.falta || x.indice == null) continue;
      const m = medida(deLaPieza(s.bordado, x.indice));
      if (!m) continue;
      ancho = Math.max(ancho, m.ancho);
      alto = Math.max(alto, m.alto);
    }
    return ancho > 0 && alto > 0 ? Math.min(ANCHO_MINI / ancho, ALTO_MINI / alto) : 0;
  }, [s]);
  const claro = useMemo(() => hiloClaro(s.bordado), [s.bordado]);
  return (
    <section
      ref={raiz}
      className="hoja-nombres"
      data-testid="asi-se-borda-cada-nombre"
      data-posicion={s.clave}
      data-nombres={s.nombres}
      data-piezas={s.piezas}
      data-faltan={s.faltan}
    >
      <details open={abierto} onToggle={(ev) => setAbierto(ev.currentTarget.open)}>
        <summary className="hoja-nombres__titulo">
          <span className="hoja-nombres__nombre">Así se borda cada nombre</span>
          <span className="hoja-nombres__donde">
            {s.posicion}
            {s.grupo ? ` · ${s.grupo}` : ""}
          </span>
          <span
            className="hoja-nombres__conteo"
            data-testid="cada-nombre-conteo"
            data-completo={s.faltan === 0 ? "si" : "no"}
          >
            {s.conteo}
          </span>
        </summary>
        {s.renglonesComunes.length > 0 && (
          <p className="hoja-nombres__comun" data-testid="cada-nombre-comun">
            Todas llevan además: {s.renglonesComunes.map((l) => `«${l}»`).join(" y ")}
          </p>
        )}
        <ol className="hoja-nombres__rejilla" data-testid="cada-nombre-rejilla">
          {s.entradas.map((x, i) => (
            <Pieza
              key={x.indice ?? `sin-${x.talla}`}
              x={x}
              bordado={s.bordado}
              pxPorCm={pxPorCm}
              claro={claro}
              dibujar={i < listas}
            />
          ))}
        </ol>
      </details>
    </section>
  );
}

function Pieza({
  x,
  bordado,
  pxPorCm,
  claro,
  dibujar,
}: {
  x: NombreDeLaPieza;
  bordado: TextoBordado;
  pxPorCm: number;
  claro: boolean;
  dibujar: boolean;
}) {
  const texto = useMemo(
    () => (x.falta || x.indice == null ? null : deLaPieza(bordado, x.indice)),
    [bordado, x.falta, x.indice],
  );
  const ancho = useMemo(() => {
    const m = texto ? medida(texto) : null;
    return m && pxPorCm > 0 ? Math.max(8, Math.round(m.ancho * pxPorCm)) : 0;
  }, [texto, pxPorCm]);
  return (
    <li
      className="hoja-nombres__pieza"
      data-testid="cada-nombre-pieza"
      data-pieza={x.pieza ?? ""}
      data-talla={x.talla}
      data-falta={x.falta ? "si" : "no"}
    >
      <span className="hoja-nombres__rotulo" data-testid="cada-nombre-rotulo">
        {x.rotulo}
      </span>
      {texto && ancho > 0 ? (
        <span
          className="hoja-nombres__mini"
          data-testid="cada-nombre-mini"
          data-hilo-claro={claro ? "si" : "no"}
          data-dibujada={dibujar ? "si" : "no"}
          role="img"
          aria-label={`Bordado de «${x.texto}», talla ${x.talla}, pieza ${x.pieza}`}
        >
          {dibujar && (
            <span style={{ display: "block", width: ancho }}>
              <TextoEnLaPrenda texto={texto} relieve={claro ? "fuerte" : "suave"} />
            </span>
          )}
        </span>
      ) : (
        <span className="hoja-nombres__mini" data-falta="si" data-testid="cada-nombre-falta">
          Falta el texto
        </span>
      )}
      <span className="hoja-nombres__texto" data-testid="cada-nombre-texto">
        {x.falta ? "—" : x.texto}
      </span>
    </li>
  );
}
