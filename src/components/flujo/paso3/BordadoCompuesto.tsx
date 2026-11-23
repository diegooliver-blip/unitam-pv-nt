import { useLayoutEffect, useRef, useState } from "react";
import { encuadreEnVista } from "@/lib/bordado";
import { vistaDeLaPosicion } from "@/lib/mapa-de-posiciones";
import { posicionesParaDibujar } from "@/lib/calibracion-de-dibujo";
import { type Eleccion } from "@/lib/pedido-erp";
import { urlArteLogo } from "@/lib/logos-norte-url";
import { arteConHilos, useArtesConHilos } from "@/lib/arte-con-hilos";
import { coloresQueSeVen } from "@/lib/hilo-por-prenda";
import { ImagenConRespaldo, LogotipoSinImagen } from "@/components/ImagenConRespaldo";
import type { PosicionPrevia } from "@/lib/bordado";
import { anchoTextoPct, TextoEnLaPrenda } from "@/components/erp/TextoEnLaPrenda";
import { anchoDelBordadoPct, anchoRealMm, escalaDelCm } from "./vistas";
import { medidaDelAjuste } from "@/components/flujo/ficha-del-pedido";
import { mismaZona, type Caja } from "@/lib/texto-junto-al-logo";
import { BordadoRealista } from "@/components/erp/bordado/portal/realista/BordadoRealista";
import { LogoBordadoHD } from "./LogoBordadoHD";
import { tecnicaDelTipo } from "@/components/erp/bordado/portal/realista/bordado-realista";

/** El bordado realista, en TODAS las composiciones (Diego, 2026-10-29: «debes
 *  de aplicar el efecto de bordado para TODOS LOS BORDADOS y especialmente en
 *  la hoja del resumen del pedido»). La capa se calcula una vez por logotipo
 *  y medida y la comparten todas (`BordadoRealista`). */
export const REALISTA = { luz: -135, original: false } as const;

export function BordadoCompuesto({
  foto,
  vista,
  renglon,
  escala = 1,
  mini = false,
  completa = false,
  ajustar = (p) => p,
  realista = REALISTA,
  aumento = 1,
}: {
  foto: { principal: string; vistas: ReadonlyArray<readonly [string, string]> } | null;
  vista: string;
  renglon: { elecciones: Record<string, Eleccion>; sku?: string };
  escala?: number;
  /** Miniatura de la tira de vistas: sin marco propio ni letrero. */
  mini?: boolean;
  /** Foto completa (caja 2:3, la de la foto): sin recortar la bastilla. Los
   *  bordados siguen en % de la caja 3:4, la franja central de ésta. */
  completa?: boolean;
  /** La posición con el máximo de la talla que se está viendo. */
  ajustar?: (p: PosicionPrevia) => PosicionPrevia;
  /** Bordado realista (punto 10, 2026-10-14): puntada, brillo según la luz y
   *  relieve. Sólo visual: el arte que viaja al NT no cambia. Siempre activo
   *  (`REALISTA`); `original` enseña el arte tal cual. */
  realista?: { luz: number; original: boolean } | undefined;
  /** Escala con la que se pinta esta composición (la lente): el bordado HD
   *  se pide a ese tamaño para que de cerca se vean los hilos. */
  aumento?: number;
}) {
  /* MINIATURAS (≤ 64 px) SIN HD: a ese tamaño no se ven hilos y la tablet
   * no tiene por qué calcular megas por cada cuadrito de la tira. */
  const marco = useRef<HTMLDivElement>(null);
  const [anchoMarco, setAnchoMarco] = useState(0);
  useLayoutEffect(() => {
    const el = marco.current;
    if (!el) return;
    const medir = () => setAnchoMarco(el.offsetWidth || 0);
    medir();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const conHD = anchoMarco * Math.max(1, aumento) > 64;
  /* Los hilos cambiados en la hoja (5.1) se ven también en la prenda. */
  useArtesConHilos();
  const propia = foto?.vistas.find((v) => v[0] === vista)?.[1];
  const src = foto ? (propia ?? foto.principal) : "";
  /* Si de este modelo no existe la vista que toca, se compone sobre el frente:
   * las coordenadas tienen que ser las del frente, no las de la vista que no
   * llegó. Es lo que dejaba el logotipo de la manga volando. */
  const vistaMostrada = propia ? vista : "Frente";
  /* TODAS las posiciones marcadas, también las del catálogo (cuello, costado…):
   * ver `mapa-de-posiciones.ts`. */
  /* Cada familia en SU foto y cada cuello, manga y puño en el lugar medido de
   * SU MODELO (`posicionesParaDibujar`): la misma cuenta que el PDF y la lupa. */
  const enEstaVista: PosicionPrevia[] = posicionesParaDibujar(renglon.elecciones, renglon.sku)
    .filter((p) => vistaDeLaPosicion(p) === vista)
    .map(ajustar);

  /* EL TEXTO JUNTO AL LOGOTIPO DE SU MISMO PECHO (R8). Las cajas van en % del
   * ANCHO de la caja 3:4 también en y (unidad isótropa): y% del alto × 4/3. */
  const ALTO_POR_ANCHO = 4 / 3;
  const cajaDelLogo = (pos: PosicionPrevia): Caja | null => {
    const e = renglon.elecciones[pos.clave];
    if (!e || e.modo !== "imagen" || !e.logo) return null;
    const en = encuadreEnVista(pos, vistaMostrada);
    const ancho = anchoDelBordadoPct(pos, e, vistaMostrada) * escala;
    const med = medidaDelAjuste(e);
    /* Proporción del arte: la del ajuste o la del arte; sin ninguna, cuadrado
     * (ESTIMADO: el arte sin medida no dice su alto). */
    const prop =
      med && med.anchoCm > 0
        ? med.altoCm / med.anchoCm
        : e.arte?.anchoCm && e.arte.altoCm
          ? e.arte.altoCm / e.arte.anchoCm
          : 1;
    return { cx: en.xPct, cy: en.yPct * ALTO_POR_ANCHO, ancho, alto: ancho * prop };
  };
  const logoDeSuZona = (pos: PosicionPrevia): Caja | null => {
    const en = encuadreEnVista(pos, vistaMostrada);
    let mejor: Caja | null = null;
    let d = Infinity;
    for (const otra of enEstaVista) {
      if (otra.clave === pos.clave || !mismaZona(otra, pos)) continue;
      const c = cajaDelLogo(otra);
      if (!c) continue;
      const dd = Math.hypot(c.cx - en.xPct, c.cy - en.yPct * ALTO_POR_ANCHO);
      if (dd < d) {
        d = dd;
        mejor = c;
      }
    }
    return mejor;
  };

  return (
    <div
      ref={marco}
      data-bordados={enEstaVista.length}
      className={`relative ${completa ? "aspect-[2/3]" : "aspect-[3/4]"} w-full overflow-hidden bg-secondary ${
        mini ? "" : "reveal-y rounded-xl border border-border"
      }`}
    >
      {src ? (
        /* Diferida: la pantalla del resultado pinta una prenda tras otra y no
         * tiene por qué esperar a todas las fotos. El marco ya fija 3:4, así
         * que llegar tarde no mueve nada. */
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          width={600}
          height={completa ? 900 : 800}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 grid place-items-center px-4 text-center">
          <p className="text-[11px] text-muted-foreground">Foto real pendiente</p>
        </div>
      )}

      <div className={completa ? "prenda-coordenadas" : "absolute inset-0"}>
        {enEstaVista.map((pos) => {
          const e = renglon.elecciones[pos.clave]!;
          const arte = arteConHilos(
            e.modo === "imagen" && e.logo
              ? e.arteDelCliente
                ? e.logoNombre.startsWith("data:")
                  ? e.logoNombre
                  : null
                : urlArteLogo(e.logo)
              : null,
            e.mapaHilos,
          );
          /* EL TEXTO NO SE MIDE COMO UN LOGOTIPO. Un logotipo ocupa el ancho
           * de su tamaño —chico, mediano, grande—; un texto ocupa lo que midan
           * sus letras. `anchoTextoPct` hace la regla de tres contra la medida
           * real de la posición; devuelve `null` en las posiciones sin medida
           * capturada, y ahí se cae al ancho de la posición y se declara. */
          const anchoTexto = e.modo === "texto" ? anchoTextoPct(pos, e.texto, vistaMostrada) : null;
          return (
            <div
              key={pos.clave}
              data-testid={mini ? "bordado-en-miniatura" : undefined}
              data-posicion={(pos as { calibradaPara?: string }).calibradaPara ?? pos.nombre}
              data-clave={pos.clave}
              className="pointer-events-none absolute"
              data-giro={encuadreEnVista(pos, vistaMostrada).giroGrados || undefined}
              style={{
                left: `${encuadreEnVista(pos, vistaMostrada).xPct}%`,
                top: `${encuadreEnVista(pos, vistaMostrada).yPct}%`,
                width: `${(anchoTexto ?? anchoDelBordadoPct(pos, e, vistaMostrada)) * escala}%`,
                /* El pico del cuello va inclinado con su hoja. */
                transform: `translate(-50%, -50%) rotate(${encuadreEnVista(pos, vistaMostrada).giroGrados}deg)`,
              }}
            >
              <div className="relative">
                {/* Logotipo del catálogo sin imagen publicada: su clave en su
                 * lugar y tamaño, no un hueco (Diego, 2026-10-18). */}
                <ImagenConRespaldo
                  src={arte && !e.arteDelCliente ? arte : ""}
                  respaldo={
                    <LogotipoSinImagen
                      clave={e.logo}
                      proporcion={
                        e.arte?.anchoCm && e.arte.altoCm ? e.arte.anchoCm / e.arte.altoCm : null
                      }
                    />
                  }
                >
                  {arte && !realista.original && conHD && tecnicaDelTipo(e.tipo) === "bordado" ? (
                    /* VISTA BORDADA HD (Diego, 2026-11-13): el render de
                     * Wilcom sin su tela, o el arte plano bordado por el
                     * motor HD. Mientras llega, lo de hoy. SÓLO la técnica
                     * «bordado»: DTF/impreso, vinil y parche siguen con su
                     * capa realista de siempre. */
                    <LogoBordadoHD
                      src={arte}
                      aumento={aumento}
                      anchoMm={anchoRealMm(pos, e, vistaMostrada)}
                      paleta={coloresQueSeVen(e.mapaHilos)}
                      alterno={
                        <BordadoRealista
                          src={arte}
                          tecnica={tecnicaDelTipo(e.tipo)}
                          luzGrados={realista.luz}
                          anchoMm={anchoRealMm(pos, e, vistaMostrada)}
                          {...(e.mapaHilos?.areas.length
                            ? { paleta: coloresQueSeVen(e.mapaHilos)! }
                            : {})}
                          alterno={
                            <img
                              src={arte}
                              alt=""
                              className="w-full"
                              onError={(ev) => {
                                ev.currentTarget.style.visibility = "hidden";
                              }}
                            />
                          }
                        />
                      }
                    />
                  ) : arte && !realista.original ? (
                    <BordadoRealista
                      src={arte}
                      tecnica={tecnicaDelTipo(e.tipo)}
                      luzGrados={realista.luz}
                      anchoMm={anchoRealMm(pos, e, vistaMostrada)}
                      {...(e.mapaHilos?.areas.length
                        ? { paleta: coloresQueSeVen(e.mapaHilos)! }
                        : {})}
                      alterno={
                        <img
                          src={arte}
                          alt=""
                          className="w-full"
                          onError={(ev) => {
                            ev.currentTarget.style.visibility = "hidden";
                          }}
                        />
                      }
                    />
                  ) : arte ? (
                    <img src={arte} alt="" className="w-full" data-testid="arte-original" />
                  ) : e.modo === "texto" && e.texto.texto.trim() ? (
                    <TextoEnLaPrenda
                      texto={e.texto}
                      juntoAlLogo={(() => {
                        const logo = logoDeSuZona(pos);
                        if (!logo || anchoTexto == null) return undefined;
                        const en = encuadreEnVista(pos, vistaMostrada);
                        const k = escalaDelCm(pos, vistaMostrada);
                        return {
                          logo,
                          punto: { x: en.xPct, y: en.yPct * ALTO_POR_ANCHO },
                          anchoTexto: anchoTexto * escala,
                          unidadesPorCm: k != null ? k * escala : null,
                          descripcion: pos.descripcion,
                        };
                      })()}
                    />
                  ) : (
                    /* Todavía sin arte: un punto, no un letrero. En la miniatura de
                     * 60 px el «sin arte» se cortaba y ensuciaba la tira. */
                    <span
                      aria-label="Sin arte todavía"
                      className="mx-auto block aspect-square w-1/2 max-w-4 min-w-2 rounded-full border-2 border-white bg-[var(--primary)] shadow-[0_0_0_2px_rgba(0,0,0,0.15)]"
                    />
                  )}
                </ImagenConRespaldo>
              </div>
            </div>
          );
        })}
      </div>

      {enEstaVista.length === 0 && !mini && (
        <span
          data-rotulo="sin-bordado"
          className="absolute right-2 bottom-2 rounded-full bg-navy/70 px-2 py-0.5 text-[11px] font-bold text-white"
        >
          sin bordado en esta vista
        </span>
      )}
    </div>
  );
}
