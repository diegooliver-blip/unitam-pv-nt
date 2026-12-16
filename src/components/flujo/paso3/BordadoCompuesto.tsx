import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { encuadreEnVista } from "@/lib/bordado";
import { vistaDeLaPosicion, type VistaDeLaPrenda } from "@/lib/mapa-de-posiciones";
import { posicionesParaDibujar } from "@/lib/calibracion-de-dibujo";
import { type Eleccion } from "@/lib/pedido-erp";
import { urlArteLogo } from "@/lib/logos-norte-url";
import { arteConHilos, useArtesConHilos } from "@/lib/arte-con-hilos";
import { coloresQueSeVen } from "@/lib/hilo-por-prenda";
import { ImagenConRespaldo, LogotipoSinImagen } from "@/components/ImagenConRespaldo";
import type { PosicionPrevia } from "@/lib/bordado";
import { TextoEnLaPrenda } from "@/components/erp/TextoEnLaPrenda";
import { anchoDelBordadoPct, anchoRealMm } from "./vistas";
import { arteConAjuste, medidaDelAjuste } from "@/components/flujo/ficha-del-pedido";
import { escenaDePrenda, type BordadoDeEscena, type ItemDeEscena } from "@/lib/escena-de-prenda";
import { BordadoRealista } from "@/components/erp/bordado/portal/realista/BordadoRealista";
import { LogoBordadoHD } from "./LogoBordadoHD";
import { tecnicaDelTipo } from "@/components/erp/bordado/portal/realista/bordado-realista";
import { useVersionDeAjustes } from "@/lib/calibracion/use-ajustes-en-vivo";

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
  avisos,
}: {
  foto: { principal: string; vistas: ReadonlyArray<readonly [string, string]> } | null;
  vista: string;
  renglon: {
    elecciones: Record<string, Eleccion>;
    sku?: string;
    /** Para el tope de la posición en la talla (motor de escena). */
    modelo?: string | null;
    talla?: string | null;
  };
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
  /** Avisos del motor (choque / fuera de la prenda) sobre la prenda. Por
   *  omisión, sí salvo en la miniatura. */
  avisos?: boolean;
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
  /* UNA SOLA FUENTE DE CAJAS (D1, 2026-11-23): el motor de escena
   * (`escena-de-prenda.ts`) resuelve punto, escala de la zona, talla, anclaje
   * del texto a su logotipo (lado y separación de la colaboradora si vienen),
   * choques y salidas. Aquí sólo se pinta cada bordado en su `cajaPct`. Las
   * posiciones siguen saliendo de `posicionesParaDibujar` (la misma fuente que
   * usa el motor) para el arte, el HD y los `data-*` de las pruebas. */
  /* Los ajustes de calibración de este equipo («Recalibrar», 2026-12-16) no viven en el
   * pedido: al cambiar, la escena se vuelve a calcular. */
  const versionDeAjustes = useVersionDeAjustes();
  const enEstaVista: PosicionPrevia[] = posicionesParaDibujar(renglon.elecciones, renglon.sku)
    .filter((p) => vistaDeLaPosicion(p) === vista)
    .map(ajustar);
  const escena = useMemo(
    () =>
      escenaDePrenda({
        sku: renglon.sku ?? "",
        modelo: renglon.modelo ?? null,
        talla: renglon.talla ?? null,
        vista: vista as VistaDeLaPrenda,
        bordados: bordadosDeEscena(renglon.elecciones),
      }),
    /* `versionDeAjustes` no se lee dentro: la escena toma el ajuste del almacén de este equipo. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [renglon.elecciones, renglon.sku, renglon.modelo, renglon.talla, vista, versionDeAjustes],
  );
  const itemDe = new Map(escena.items.map((i) => [i.clave, i]));
  /* Los logotipos abajo, los textos encima (z del motor). */
  const ordenadas = [...enEstaVista].sort(
    (a, b) => (itemDe.get(a.clave)?.z ?? 0) - (itemDe.get(b.clave)?.z ?? 0),
  );
  const conAvisos = avisos ?? !mini;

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
        {ordenadas.map((pos) => {
          const e = renglon.elecciones[pos.clave]!;
          const item = itemDe.get(pos.clave);
          /* Sin foto de esta vista se compone sobre el frente: el centro, el
           * del frente (lo que dejaba el logotipo de la manga volando). */
          const enc = encuadreEnVista(pos, vistaMostrada);
          const cx = vistaMostrada === vista && item ? item.cajaPct.cx : enc.xPct;
          const cy = vistaMostrada === vista && item ? item.cajaPct.cy : enc.yPct;
          const ancho = item ? item.cajaPct.ancho : anchoDelBordadoPct(pos, e, vistaMostrada);
          const aviso = conAvisos && item ? avisoCorto(item) : null;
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
          return (
            <div
              key={pos.clave}
              data-testid={mini ? "bordado-en-miniatura" : undefined}
              data-posicion={(pos as { calibradaPara?: string }).calibradaPara ?? pos.nombre}
              data-clave={pos.clave}
              data-ajustada={(pos as { ajusteEnVivo?: true }).ajusteEnVivo ? "si" : undefined}
              data-z={item?.z}
              data-aviso={aviso ? "si" : undefined}
              data-anclado={item?.anclaje ? `${item.anclaje.lado}:${item.anclaje.a}` : undefined}
              className="pointer-events-none absolute"
              data-giro={enc.giroGrados || undefined}
              style={{
                left: `${cx}%`,
                top: `${cy}%`,
                width: `${ancho * escala}%`,
                zIndex: item?.z,
                /* El pico del cuello va inclinado con su hoja. */
                transform: `translate(-50%, -50%) rotate(${enc.giroGrados}deg)`,
              }}
            >
              {aviso && (
                /* AVISO DEL MOTOR (D5): contorno ámbar fino alrededor de la
                 * caja real y una palabra corta debajo. No tapa el bordado. */
                <>
                  <span
                    aria-hidden
                    className="absolute -inset-[3px] rounded-[3px] border border-dashed"
                    style={{ borderColor: "var(--warning)" }}
                  />
                  <span
                    data-testid="aviso-de-escena"
                    title={item!.avisos.join(" ")}
                    className="absolute top-full left-1/2 mt-[2px] -translate-x-1/2 rounded-full px-1.5 text-[10px] leading-4 font-bold whitespace-nowrap text-white"
                    style={{ background: "var(--warning)" }}
                  >
                    {aviso}
                  </span>
                </>
              )}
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
                      anchoMm={
                        item ? Math.max(10, item.anchoMm) : anchoRealMm(pos, e, vistaMostrada)
                      }
                      paleta={coloresQueSeVen(e.mapaHilos)}
                      alterno={
                        <BordadoRealista
                          src={arte}
                          tecnica={tecnicaDelTipo(e.tipo)}
                          luzGrados={realista.luz}
                          anchoMm={
                            item ? Math.max(10, item.anchoMm) : anchoRealMm(pos, e, vistaMostrada)
                          }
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
                      anchoMm={
                        item ? Math.max(10, item.anchoMm) : anchoRealMm(pos, e, vistaMostrada)
                      }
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
                    /* La caja ya viene resuelta por la escena (anclada a su
                     * logotipo): el dibujo sólo centra su bloque en ella. */
                    <TextoEnLaPrenda texto={e.texto} centradoEnElBloque aumento={aumento} />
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
          aria-hidden
          className="absolute right-2 bottom-2 rounded-full bg-navy/70 px-2 py-0.5 text-[11px] font-bold text-white"
        >
          sin bordado en esta vista
        </span>
      )}
    </div>
  );
}

/** Los bordados de la partida, como los pide el motor de escena. */
export function bordadosDeEscena(elecciones: Record<string, Eleccion>): BordadoDeEscena[] {
  const out: BordadoDeEscena[] = [];
  for (const [clave, e] of Object.entries(elecciones)) {
    if (!e || e.sinPosicion) continue;
    if (e.modo === "texto") {
      if (!e.texto.texto.trim()) continue;
      /* Lado y separación de la colaboradora (D3): opcionales en `TextoBordado`. */
      const t = e.texto as typeof e.texto & {
        lado?: "arriba" | "abajo" | null;
        separacionCm?: number | null;
      };
      out.push({
        tipo: "texto",
        clave,
        texto: e.texto,
        lado: t.lado ?? null,
        separacionCm: t.separacionCm ?? null,
      });
      continue;
    }
    if (e.modo !== "imagen" || !e.logo) continue;
    const med = medidaDelAjuste(e);
    const a = arteConAjuste(e);
    const fija = a?.medidaFijada && a.anchoCm != null && a.altoCm != null ? a : null;
    const arte = e.arte;
    out.push({
      tipo: "logo",
      clave,
      anchoCm: med?.anchoCm ?? fija?.anchoCm ?? null,
      altoCm: med?.altoCm ?? fija?.altoCm ?? null,
      proporcion:
        arte?.anchoCm && arte.altoCm && arte.anchoCm > 0 ? arte.altoCm / arte.anchoCm : null,
      tamano: e.tamano ?? null,
    });
  }
  return out;
}

/** La palabra corta del aviso del motor; `null` si no hay nada que decir. La
 *  escala estimada no se avisa aquí (es de la foto, no del bordado). */
export function avisoCorto(item: ItemDeEscena): string | null {
  if (item.avisos.some((a) => a.includes("se sale de la foto"))) return "Fuera de la prenda";
  if (item.choques.length > 0) return "Se encima";
  return null;
}
