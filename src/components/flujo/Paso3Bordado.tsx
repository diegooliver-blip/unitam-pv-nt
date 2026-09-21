import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  CopyPlus,
  History,
  Image as IconoImagen,
  ImageOff,
  Loader2,
  Maximize2,
  PenLine,
  Palette,
  QrCode,
  Search,
  Smartphone,
  Sparkles,
  Trash2,
  Minus,
  Plus,
  Type,
  Upload,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import QRCode from "qrcode";
import { servicioLogo } from "@/lib/catalogo-oficial";
import { formatoMXN, listaValida, type Lista } from "@/lib/precios";
import { fotoDe } from "@/lib/fotos";
import {
  anchoPreviaPct,
  cargoDigitalizacionConIva,
  CARGO_EXPRESS,
  cmDeTamano,
  FUENTES_TEXTO,
  guardarReciente,
  leerRecientes,
  AVISA_PASANDO_CARACTERES,
  enMostrador,
  encuadreEnVista,
  POSICION_DEFAULT,
  encuadreDe,
  POSICIONES_PREVIA,
  precioBordado,
  claveLogotipo,
} from "@/lib/bordado";
import {
  bordadosDe,
  bordadosDeRenglon,
  cargosDe,
  ELECCION_INICIAL,
  usePedido,
  type Eleccion,
  type Partida,
} from "@/lib/pedido-erp";
import { consultarLogo, nuevaSesion } from "@/lib/relay-logo";
import { urlArteLogo, nombreDeLogo } from "@/lib/logos-norte-url";
import { PASOS_GENERANDO, useContador, useTextoRotando } from "@/lib/motion";
import { EstudioLogo } from "@/components/erp/EstudioLogo";
import { AjustarLogotipo } from "@/components/erp/AjustarLogotipo";
import { MapaDeHilos } from "@/components/erp/MapaDeHilos";
import { SobreLaPantalla } from "@/components/SobreLaPantalla";
import { RecibimosTuLogo } from "@/components/erp/RecibimosTuLogo";
import { EstudioDeBordado } from "@/components/erp/EstudioDeBordado";
import { clavePosicion, posicionesDelModelo, type AjusteDeLogotipo } from "@/lib/ajuste-logo";
import { hayNombreParaBuscar } from "@/lib/logos-busqueda";
import type { PosicionPrevia } from "@/lib/bordado";
import { HILOS_DISPONIBLES, AVISO_BUSQUEDA } from "@/lib/catalogo-hilos";
import { anchoTextoPct, TextoEnLaPrenda } from "@/components/erp/TextoEnLaPrenda";
import {
  altoQueEntra,
  ALTO_LETRA_MAX,
  ALTO_LETRA_MIN,
  ALTOS_DE_LETRA,
  articuloDeTexto,
  cuantosTextosDe,
  MAX_RENGLONES_TEXTO,
  MOTIVO_SIN_ALTO_MINIMO,
  precioTexto,
  renglonesDeTexto,
  revisarTexto,
} from "@/lib/texto-bordado";
import type { MapaDeHilos as Mapa } from "@/lib/hilos-mapa";
import type { FilaLogo } from "@/lib/logos-norte";
import type { ArteAjustado } from "@/lib/calculo";
import { useNivelAtras } from "@/lib/atras";
import {
  articulosDe,
  opcionesTamanoDe,
  sinPrecio,
  tamanosNoOfrecidos,
  TIPOS_LOGO,
  varianteAmbigua,
} from "@/lib/variantes-logo";
import { NOMBRE_TAMANO } from "@/lib/variantes-logo";
import { situacion as situacionAutorizacion } from "@/lib/autorizacion-logo";

/* Estructura: todas las opciones a la izquierda, la prenda grande a la
 * derecha. El bordado se elige TALLA POR TALLA: las 5 M pueden llevar IMSS,
 * PEMEX y TELCEL, y las 8 XL del mismo modelo Alpura, CFE y Telmex. */

export function Paso3Bordado({
  onContinuar,
  onAtras,
}: {
  onContinuar: () => void;
  onAtras: () => void;
}) {
  const { partidas, opciones, toggle, marcarGenerado } = usePedido();
  const [activa, setActiva] = useState(partidas[0]?.id ?? "");
  const [vista, setVista] = useState<"editor" | "modelado">("editor");
  const [generando, setGenerando] = useState(false);
  const textoGenerando = useTextoRotando(generando, PASOS_GENERANDO);
  const partida = partidas.find((p) => p.id === activa) ?? partidas[0];

  /* Del modelado se vuelve al editor, no al momento anterior: el modelado es
   * un paso de esta pantalla, no una pantalla aparte. */
  useNivelAtras({
    profundidad: 2,
    puede: () => vista === "modelado",
    volver: () => setVista("editor"),
  });

  const conBordado = partidas.filter((p) => bordadosDe(p).length > 0);
  const listos = conBordado.length > 0 && bordadosDe(partida ?? partidas[0]!).length > 0;

  if (!partida) return null;

  /* Del modelado se pasa DIRECTO al cierre. Antes había una pantalla más
   * —"Revisa tu bordado"— que repetía el desglose y pedía firma, y después el
   * paso 4 volvía a pedir leer y confirmar: dos lecturas del mismo pedido y
   * dos toques finales. Ahora el desglose, la entrega, la firma y el confirmar
   * viven juntos en una sola pantalla. La cadena de aprobación no se comprime:
   * los seis toques siguen ahí, solo que sin una pantalla de tránsito. */
  if (vista === "modelado") {
    return <Modelado onVolver={() => setVista("editor")} onContinuar={onContinuar} />;
  }

  return (
    <div className="mx-auto w-full max-w-6xl">
      {/* TIPOGRAFÍA DE MARCA EN EL TÍTULO: font-marca es Playfair Display, el
       * mismo token --font-family-display leído en vivo de unitam.com. El
       * contraste con el Geist de todo lo demás es la señal de "esto es un
       * título", sin depender solo del tamaño. El texto de apoyo que había
       * aquí ("sigue los cuatro puntos...") se quita: los números 1,2,3,4 de
       * abajo, ahora grandes, ya dicen por sí solos que hay una secuencia. */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="mt-1 font-marca text-[28px] leading-[1.15] font-semibold tracking-[-0.01em] text-foreground sm:text-[32px]">
            Personaliza el bordado
          </h2>
        </div>
        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-card px-3.5 py-2.5">
          <input
            type="checkbox"
            checked={opciones.incluirLogo}
            onChange={() => toggle("incluirLogo")}
            className="size-4 accent-[var(--primary)]"
          />
          <span className="text-xs font-bold text-foreground">Este pedido lleva bordado</span>
        </label>
      </header>

      {!opciones.incluirLogo ? (
        <>
          <p className="mt-6 px-5 py-10 text-center text-sm text-muted-foreground">
            Sin bordado. El pedido pasa directo a revisión.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onAtras}
              className="touch press inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
            >
              <ArrowLeft className="size-4" />
              Atrás
            </button>
            <button
              type="button"
              onClick={onContinuar}
              className="touch press cta-primario inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)]"
            >
              Revisar y cerrar
              <ArrowRight className="flecha size-5" strokeWidth={2.5} />
            </button>
          </div>
        </>
      ) : (
        <>
          {/* LA TIRA DE PARTIDAS SE FUE AL PASO 1 DEL EDITOR. Vivía aquí
           * arriba, en chips de 7 px de foto, fuera de la secuencia y sin
           * número: se leía como un filtro, no como la primera pregunta. Ahora
           * "¿qué prenda vas a bordar?" es el paso 1, con la foto del tamaño
           * que merece una prenda que hay que reconocer. */}
          <Editor
            key={partida.id}
            partida={partida}
            partidas={partidas}
            onPartida={setActiva}
            generando={generando}
          />

          <div className="mt-6">
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onAtras}
                className="touch press inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
              >
                <ArrowLeft className="size-4" />
                Atrás
              </button>
              <button
                type="button"
                disabled={!listos || generando}
                onClick={() => {
                  // Componer el bordado toma su tiempo y se dice en voz alta:
                  // un spinner solo no explica que esta pasando.
                  setGenerando(true);
                  window.setTimeout(() => {
                    marcarGenerado();
                    setGenerando(false);
                    setVista("modelado");
                    window.scrollTo({ top: 0 });
                  }, 1500);
                }}
                className="touch press cta-primario inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)] disabled:cursor-not-allowed disabled:bg-muted disabled:bg-none disabled:text-muted-foreground disabled:shadow-none"
              >
                <Sparkles className={`size-5 ${generando ? "animate-spin" : ""}`} />
                {generando ? textoGenerando : "GENERAR MI BORDADO PERSONALIZADO"}
              </button>
            </div>
            {!listos && (
              <p
                role="status"
                className="mt-2 text-center text-xs font-semibold text-muted-foreground"
              >
                Elige al menos un logotipo o escribe un texto para continuar.
              </p>
            )}
            {listos && (
              <p className="mt-2 text-center text-xs text-muted-foreground">
                Vas a ver la prenda ya bordada, vista por vista, antes de firmar.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ── Modelado: la prenda ya bordada, vista por vista ──────────────────────
 *
 * El bordado se compone en el navegador sobre la foto real, en las mismas
 * coordenadas y con la misma escala que usa el editor. El acabado de hilo se
 * consigue con capas CSS (relieve, saturación y trama de puntada) en vez de
 * tocar los píxeles: el arte vive en otro dominio y leerlo desde un canvas lo
 * contaminaría. Es 2D con coordenadas fijas, la misma técnica ya aprobada.
 */

const VISTAS_ORDEN = ["Frente", "Espalda", "Lateral derecho", "Lateral izquierdo"] as const;

function vistaDePosicion(nombre: string): string {
  if (nombre === "Espalda") return "Espalda";
  if (nombre === "Manga") return "Lateral derecho";
  return "Frente";
}

function BordadoCompuesto({
  foto,
  vista,
  renglon,
  escala = 1,
}: {
  foto: { principal: string; vistas: ReadonlyArray<readonly [string, string]> } | null;
  vista: string;
  renglon: { elecciones: Record<string, Eleccion> };
  escala?: number;
}) {
  const propia = foto?.vistas.find((v) => v[0] === vista)?.[1];
  const src = foto ? (propia ?? foto.principal) : "";
  /* Si de este modelo no existe la vista que toca, se compone sobre el frente:
   * las coordenadas tienen que ser las del frente, no las de la vista que no
   * llegó. Es lo que dejaba el logotipo de la manga volando. */
  const vistaMostrada = propia ? vista : "Frente";
  const enEstaVista = POSICIONES_PREVIA.filter(
    (p) => renglon.elecciones[p.clave] && vistaDePosicion(p.nombre) === vista,
  );

  return (
    <div className="reveal-y relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-border bg-secondary">
      {src ? (
        <img src={src} alt="" className="absolute inset-0 size-full object-cover" />
      ) : (
        <div className="absolute inset-0 grid place-items-center px-4 text-center">
          <p className="text-[11px] text-muted-foreground">Foto real pendiente</p>
        </div>
      )}

      {enEstaVista.map((pos) => {
        const e = renglon.elecciones[pos.clave]!;
        const arte =
          e.modo === "imagen" && e.logo
            ? e.arteDelCliente
              ? e.logoNombre.startsWith("data:")
                ? e.logoNombre
                : null
              : urlArteLogo(e.logo)
            : null;
        /* EL TEXTO NO SE MIDE COMO UN LOGOTIPO. Un logotipo ocupa el ancho
         * de su tamaño —chico, mediano, grande—; un texto ocupa lo que midan
         * sus letras. `anchoTextoPct` hace la regla de tres contra la medida
         * real de la posición; devuelve `null` en las posiciones sin medida
         * capturada, y ahí se cae al ancho de la posición y se declara. */
        const anchoTexto = e.modo === "texto" ? anchoTextoPct(pos, e.texto, vistaMostrada) : null;
        return (
          <div
            key={pos.clave}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
            style={{
              left: `${encuadreEnVista(pos, vistaMostrada).xPct}%`,
              top: `${encuadreEnVista(pos, vistaMostrada).yPct}%`,
              width: `${(anchoTexto ?? anchoPreviaPct(pos, e.tamano, vistaMostrada)) * escala}%`,
            }}
          >
            <div className="relative">
              {arte ? (
                <img
                  src={arte}
                  alt=""
                  onError={(ev) => {
                    (ev.currentTarget as HTMLImageElement).style.visibility = "hidden";
                  }}
                  className="w-full"
                  style={{
                    // Relieve de puntada: sombra interior clara arriba y oscura
                    // abajo, más saturación, como el hilo sobre la tela.
                    filter:
                      "saturate(1.25) contrast(1.08) drop-shadow(0 1px 0 rgba(255,255,255,0.55)) drop-shadow(0 -1px 0 rgba(0,0,0,0.35)) drop-shadow(0 2px 3px rgba(0,0,0,0.35))",
                  }}
                />
              ) : e.modo === "texto" && e.texto.texto.trim() ? (
                <TextoEnLaPrenda texto={e.texto} />
              ) : (
                <span className="grid aspect-square w-full place-items-center rounded border-2 border-dashed border-white/80 bg-navy/20 text-[11px] font-bold text-white">
                  sin arte
                </span>
              )}

              {/* Trama de puntada sobre el arte */}
              {arte && (
                <span
                  aria-hidden
                  className="absolute inset-0 mix-blend-overlay opacity-40"
                  style={{
                    backgroundImage:
                      "repeating-linear-gradient(52deg, rgba(255,255,255,0.55) 0 1px, rgba(0,0,0,0.35) 1px 2px)",
                    backgroundSize: "3px 3px",
                  }}
                />
              )}
            </div>
          </div>
        );
      })}

      {enEstaVista.length === 0 && (
        <span className="absolute right-2 bottom-2 rounded-full bg-navy/70 px-2 py-0.5 text-[11px] font-bold text-white">
          sin bordado en esta vista
        </span>
      )}
    </div>
  );
}

function Modelado({ onVolver, onContinuar }: { onVolver: () => void; onContinuar: () => void }) {
  const { partidas } = usePedido();
  const conBordado = partidas.filter((p) => bordadosDe(p).length > 0);
  const [zoom, setZoom] = useState<{
    foto: ReturnType<typeof fotoDe>;
    vista: string;
    renglon: { elecciones: Record<string, Eleccion> };
  } | null>(null);

  return (
    <div className="mx-auto w-full max-w-5xl">
      <header className="text-center">
        <p className="text-[11px] font-bold tracking-[0.14em] text-primary uppercase">
          Tu bordado, generado
        </p>
        <h2 className="mt-1 font-display text-3xl font-semibold text-foreground sm:text-4xl">
          Así van a quedar tus prendas
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
          Cada vista muestra los bordados que le tocan. Enséñaselo al cliente antes de seguir.
        </p>
      </header>

      {conBordado.map((p) => {
        const foto = fotoDe(p.modelo);
        /* Solo las vistas que LLEVAN algo. Enseñar la espalda vacía de una
         * prenda que solo lleva logotipo al pecho no informa: obliga a mirar
         * cuatro fotos para encontrar la que importa, y en mostrador eso es
         * tiempo del cliente. */
        const vistasDelRenglon = (r: { elecciones: Record<string, Eleccion> }) => {
          const conAlgo = POSICIONES_PREVIA.filter((pos) => r.elecciones[pos.clave]).map((pos) =>
            vistaDePosicion(pos.nombre),
          );
          const hay = new Set(conAlgo);
          const posibles =
            foto && foto.vistas.length > 0
              ? VISTAS_ORDEN.filter((v) => foto.vistas.some((x) => x[0] === v))
              : (["Frente"] as const);
          const filtradas = posibles.filter((v) => hay.has(v));
          /* Si la vista que toca no existe para este modelo, el compuesto cae
           * al frente: enseñarlo es mejor que no enseñar nada. */
          return filtradas.length > 0 ? filtradas : (["Frente"] as const);
        };
        return (
          <section key={p.id} className="mt-6">
            <h3 className="text-sm font-bold text-foreground">{p.descripcion}</h3>
            <p className="text-xs text-muted-foreground">
              {p.color || "—"} · {p.material || "—"}
            </p>

            {p.renglones
              .filter((r) => r.cantidad > 0 && bordadosDeRenglon(r).length > 0)
              .map((r) => {
                const vistas = vistasDelRenglon(r);
                return (
                  <div key={r.sku} className="mt-3">
                    <p className="mb-2 inline-flex items-center gap-2 rounded-full bg-navy px-3 py-1 text-[11px] font-bold text-white">
                      {r.cantidad} piezas · talla {r.talla}
                      {r.recorte && " · manga recortada"}
                    </p>
                    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {vistas.map((v, iV) => (
                        <li key={v} className="stagger" style={{ ["--i" as string]: String(iV) }}>
                          <button
                            type="button"
                            onClick={() => setZoom({ foto, vista: v, renglon: r })}
                            className="press block w-full text-left"
                            aria-label={`Ver de cerca ${v}`}
                          >
                            <BordadoCompuesto foto={foto} vista={v} renglon={r} />
                            <span className="mt-1 block text-center text-[11px] font-semibold text-muted-foreground">
                              {v}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                    {foto && foto.vistas.length <= 1 && (
                      <p className="mt-1.5 text-[11px] leading-snug text-warning-foreground">
                        De este modelo solo hay una vista fotográfica. Las demás quedan pendientes
                        de recibir, así que no se simulan.
                      </p>
                    )}
                  </div>
                );
              })}
          </section>
        );
      })}

      <p className="mt-6 rounded-xl border border-warning bg-warning/12 px-4 py-3 text-[11px] leading-snug text-warning-foreground">
        Esta previsualización compone el arte real sobre la foto real, en la posición y el tamaño
        que se van a bordar. El acabado de hilo es una simulación: la puntada definitiva la produce
        el taller.
      </p>

      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onVolver}
          className="touch press inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground"
        >
          <ArrowLeft className="size-4" />
          Cambiar algo
        </button>
        <button
          type="button"
          onClick={onContinuar}
          className="touch press cta-primario inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-6 text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)]"
        >
          Ver desglose y firmar
          <ArrowRight className="flecha size-5" strokeWidth={2.5} />
        </button>
      </div>

      {zoom && (
        <LupaDelBordado
          foto={zoom.foto}
          vista={zoom.vista}
          renglon={zoom.renglon}
          onCerrar={() => setZoom(null)}
        />
      )}
    </div>
  );
}

/* LA LUPA · acercarse al bordado, no a la prenda.
 *
 * POR QUE NO BASTABA CON LO QUE HABIA. Tocar una vista ya abria la prenda en
 * grande, y eso sirve para ver DONDE queda el bordado. Pero la pregunta que se
 * hace el cliente frente al mostrador es otra: "como se va a ver bordado". Para
 * contestarla hay que acercarse al logotipo, no a la playera — a 1x el bordado
 * ocupa un par de centimetros de pantalla y la puntada no se distingue.
 *
 * EL ACERCAMIENTO VA CENTRADO EN EL BORDADO, no en el medio de la foto. La
 * posicion sale de `encuadreEnVista`, la MISMA cuenta con la que se dibuja el
 * logotipo encima de la prenda: acercarse al centro geometrico de la imagen
 * dejaria el bordado fuera de cuadro justo al ampliar, que es cuando mas falta
 * hace tenerlo enfrente.
 *
 * A PARTIR DE 2x SE PUEDE ARRASTRAR, porque ahi ya no cabe todo. Con un dedo,
 * que es como se usa en la tablet; el raton hace lo mismo.
 */
function LupaDelBordado({
  foto,
  vista,
  renglon,
  onCerrar,
}: {
  foto: { principal: string; vistas: ReadonlyArray<readonly [string, string]> } | null;
  vista: string;
  renglon: { elecciones: Record<string, Eleccion> };
  onCerrar: () => void;
}) {
  const [lupa, setLupa] = useState(1);
  const [mov, setMov] = useState({ x: 0, y: 0 });
  const arrastre = useRef<{ x: number; y: number } | null>(null);

  /* Donde esta el bordado en esta vista, en porcentaje sobre la foto. Si la
   * vista no trae ninguno -no deberia pasar, porque solo se ofrecen vistas con
   * bordado-, se cae al centro en vez de tronar. */
  const propia = foto?.vistas.find((v) => v[0] === vista)?.[1];
  const vistaMostrada = propia ? vista : "Frente";
  const primera = POSICIONES_PREVIA.find(
    (p) => renglon.elecciones[p.clave] && vistaDePosicion(p.nombre) === vista,
  );
  const foco = primera ? encuadreEnVista(primera, vistaMostrada) : { xPct: 50, yPct: 50 };

  const puedeArrastrar = lupa > 1;
  const cambiar = (d: number) => {
    setLupa((v) => {
      const nuevo = Math.min(6, Math.max(1, +(v + d).toFixed(2)));
      if (nuevo === 1) setMov({ x: 0, y: 0 });
      return nuevo;
    });
  };

  return (
    <div
      className="backdrop-in fixed inset-0 z-[60] grid place-items-center bg-navy/85 p-4 backdrop-blur"
      role="dialog"
      aria-modal="true"
      aria-label={`Bordado de cerca · ${vista}`}
      data-testid="lupa-del-bordado"
    >
      <div className="w-full max-w-md">
        <div
          className={`overflow-hidden rounded-xl ${puedeArrastrar ? "cursor-grab touch-none" : ""}`}
          onPointerDown={(e) => {
            if (!puedeArrastrar) return;
            arrastre.current = { x: e.clientX - mov.x, y: e.clientY - mov.y };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!arrastre.current) return;
            setMov({ x: e.clientX - arrastre.current.x, y: e.clientY - arrastre.current.y });
          }}
          onPointerUp={() => {
            arrastre.current = null;
          }}
        >
          <div
            style={{
              transform: `translate(${mov.x}px, ${mov.y}px) scale(${lupa})`,
              transformOrigin: `${foco.xPct}% ${foco.yPct}%`,
              transition: arrastre.current ? "none" : "transform 200ms var(--ease-out-expo)",
            }}
          >
            <BordadoCompuesto foto={foto} vista={vista} renglon={renglon} />
          </div>
        </div>

        <div className="mt-3 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => cambiar(-0.5)}
            aria-label="Alejar"
            data-testid="lupa-alejar"
            className="touch press grid place-items-center rounded-xl border border-white/30 bg-white/10 px-4 text-white"
          >
            <Minus className="size-5" />
          </button>
          <span
            className="min-w-16 text-center text-sm font-bold text-white tabular-nums"
            data-testid="lupa-nivel"
          >
            {lupa.toFixed(1)}×
          </span>
          <button
            type="button"
            onClick={() => cambiar(0.5)}
            aria-label="Acercar al bordado"
            data-testid="lupa-acercar"
            className="touch press grid place-items-center rounded-xl border border-white/30 bg-white/10 px-4 text-white"
          >
            <Plus className="size-5" />
          </button>
          <button
            type="button"
            onClick={onCerrar}
            className="touch press ml-2 rounded-xl bg-white px-5 text-sm font-bold text-navy"
          >
            Cerrar
          </button>
        </div>

        <p className="mt-2 text-center text-[11px] text-white/75">
          {vista}
          {puedeArrastrar
            ? " · arrastra para moverte por la prenda"
            : " · acércate para ver la puntada"}
        </p>
      </div>
    </div>
  );
}

/* ── Editor ──────────────────────────────────────────────────────────────── */

function Editor({
  partida,
  partidas,
  onPartida,
  generando,
}: {
  partida: Partida;
  /** Todas las del pedido: la primera pregunta es cuál se va a bordar. */
  partidas: readonly Partida[];
  onPartida: (id: string) => void;
  generando: boolean;
}) {
  const { encabezado, setEleccion, quitarPosicion, actualizarPartida, copiarBordadosA } =
    usePedido();
  const lista = listaValida(encabezado.lista);
  const renglones = partida.renglones.filter((r) => r.cantidad > 0);
  const [sku, setSku] = useState(renglones[0]?.sku ?? "");
  const renglon = renglones.find((r) => r.sku === sku) ?? renglones[0];

  const [enfocada, setEnfocada] = useState<string>(
    () =>
      (renglon && POSICIONES_PREVIA.find((p) => renglon.elecciones[p.clave])?.clave) ??
      POSICION_DEFAULT.clave,
  );
  const [zoom, setZoom] = useState(false);
  const pos = POSICIONES_PREVIA.find((p) => p.clave === enfocada) ?? POSICION_DEFAULT;
  const el = renglon?.elecciones[enfocada];
  const foto = fotoDe(partida.modelo);
  /* Mientras se compone el bordado, un texto que rota dice qué está
   * pasando encima de la prenda: un shimmer solo no explica nada. */
  const textoGenerando = useTextoRotando(generando, PASOS_GENERANDO);

  /* LA POSICIÓN YA NO SE PONE SOLA, y eso es el rediseño, no un descuido.
   *
   * Aquí se creaba una elección en el pecho izquierdo en cuanto se abría la
   * pantalla, para que "nadie tuviera que adivinar que hay que tocar algo".
   * Con los cuatro bloques abiertos a la vez tenía sentido. Con la entrevista
   * paso a paso ya no: dejaba el paso 2 contestado antes de preguntarlo, así
   * que la pantalla abría en el paso 3 hablando de una posición que nadie
   * eligió. Ahora el paso 2 ES la pregunta, y se contesta tocando. */

  /* Si el bordado lo puso RENO por voz mientras esta pantalla ya estaba
   * abierta, el foco se mueve a la posición que acaba de recibir el logotipo.
   * Sin esto la vendedora sigue viendo el pecho derecho vacío y cree que el
   * dictado no se aplicó. Solo se mueve cuando el número de logotipos crece,
   * nunca cuando ella misma abre una posición vacía para poner el siguiente. */
  const clavesConLogo = POSICIONES_PREVIA.filter((x) => renglon?.elecciones[x.clave]?.logo)
    .map((x) => x.clave)
    .join("|");
  const antesConLogo = useRef(clavesConLogo);
  useEffect(() => {
    const ahora = clavesConLogo ? clavesConLogo.split("|") : [];
    const antes = antesConLogo.current ? antesConLogo.current.split("|") : [];
    if (ahora.length > antes.length) {
      const ultima = ahora[ahora.length - 1];
      if (ultima) setEnfocada(ultima);
    }
    antesConLogo.current = clavesConLogo;
  }, [clavesConLogo]);

  /* La foto que se muestra y la vista que representa de verdad. Si el modelo
   * no tiene la vista que toca, se cae al frente Y las coordenadas se calculan
   * para el frente: dibujar la manga con las coordenadas del lateral sobre una
   * foto de frente la dejaba flotando fuera de la prenda. */
  /* LAS CUATRO VISTAS, Y QUIÉN MANDA.
   *
   * Por omisión la vista la elige la POSICIÓN: si el bordado va en la manga se
   * enseña el lateral, porque dibujar la manga sobre una foto de frente la deja
   * flotando fuera de la prenda. Eso no cambia.
   *
   * Lo que se agrega es poder verlas las cuatro a mano. Las 261 prendas tienen
   * frente, espalda y los dos laterales (`fotos.ts`), y hasta aquí tres de esas
   * cuatro no se podían ver: la pantalla decidía por ti. Ahora hay una tira de
   * miniaturas debajo, y lo que se elija ahí manda.
   *
   * SE SUELTA AL CAMBIAR DE POSICIÓN. Si alguien está viendo la espalda y se
   * pasa a pecho izquierdo, seguir en la espalda sería enseñar un bordado que
   * no se ve desde ahí. La elección a mano dura lo que dura la posición. */
  const [vistaAMano, setVistaAMano] = useState<string | null>(null);
  useEffect(() => setVistaAMano(null), [pos.clave]);

  const { vistaFoto, vistaMostrada } = useMemo(() => {
    if (!foto) return { vistaFoto: "", vistaMostrada: "Frente" };
    const quiere = vistaAMano ?? vistaDePosicion(pos.nombre);
    const propia = foto.vistas.find((v) => v[0] === quiere)?.[1];
    return {
      vistaFoto: propia ?? foto.principal,
      vistaMostrada: propia ? quiere : "Frente",
    };
  }, [foto, pos.nombre, vistaAMano]);
  const enc = encuadreEnVista(pos, vistaMostrada);

  /* ¿SE VE ESTE BORDADO DESDE LA VISTA QUE SE ESTÁ MIRANDO?
   *
   * Salió al probar la tira de vistas: con la espalda en pantalla, el logotipo
   * del PECHO seguía dibujándose encima —`encuadreEnVista` solo cambia las
   * coordenadas de la manga—, así que la prenda enseñaba un bordado en la
   * espalda que no existe. Mentir sobre dónde va el bordado es exactamente lo
   * que esta pantalla no puede hacer.
   *
   * Mientras la vista la elija la posición esto siempre es cierto; solo puede
   * dejar de serlo cuando alguien mira otra vista a mano, y entonces se dice
   * en vez de dibujar. */
  const seVeDesdeAqui = foto
    ? (foto.vistas.find((v) => v[0] === vistaDePosicion(pos.nombre))?.[0] ?? "Frente") ===
      vistaMostrada
    : true;

  const arte =
    el && el.modo === "imagen" && el.logo
      ? el.arteDelCliente
        ? el.logoNombre.startsWith("data:")
          ? el.logoNombre
          : null
        : urlArteLogo(el.logo)
      : null;

  /* ── LA ENTREVISTA · una pregunta a la vez ───────────────────────────────
   *
   * Qué está contestado se deriva del pedido, no de un contador: si alguien
   * vuelve atrás y borra el logotipo, el paso 3 se vuelve a abrir solo. Lo
   * único que se guarda en la pantalla es qué paso abrió a mano quien
   * atiende, para poder volver a uno ya contestado sin perder el resto. */
  const contestado3 = el
    ? el.modo === "imagen"
      ? Boolean(el.logo)
      : el.texto.texto.trim().length > 0
    : false;
  /* Con una sola prenda y una sola talla no hay nada que preguntar: el paso 1
   * nace contestado y se queda encogido diciendo cuál es. Preguntar lo que no
   * tiene alternativa es el ruido que esta pantalla vino a quitar. */
  const preguntarPrenda = partidas.length > 1;
  const [prendaLista, setPrendaLista] = useState(!preguntarPrenda);
  const [aMano, setAMano] = useState<number | null>(null);
  const primerPendiente = !prendaLista ? 1 : !el ? 2 : !contestado3 ? 3 : 4;
  const paso = aMano ?? primerPendiente;
  /* Contestar avanza: se suelta el paso abierto a mano para que mande otra vez
   * el primero que falte. */
  const contestado = () => setAMano(null);
  const piezasDeRenglones = renglones.reduce((a, r) => a + r.cantidad, 0);

  /* LA FLECHA RETROCEDE EN LA ENTREVISTA. Estando en el paso 3, atrás abre el
   * 2; estando en el 2, abre el 1. Desde el 1 ya no hay nada que deshacer aquí
   * y manda el bloque de arriba, que lleva al catálogo de prendas.
   *
   * Retroceder NO borra: el paso al que se vuelve se abre con su respuesta
   * puesta, y los de abajo siguen contestados. Es moverse por la escalera, no
   * deshacer lo hecho. */
  useNivelAtras({
    profundidad: 3,
    puede: () => paso > 1,
    volver: () => setAMano(paso - 1),
  });

  if (!renglon) return null;

  /* LOS CUATRO PASOS, PARA LA TIRA DE ARRIBA. Uno por pregunta, con su
   * respuesta ya contestada: la tira es el "dónde estoy" y el "qué llevo" a la
   * vez, y sustituye a los cuatro renglones encogidos que antes ocupaban media
   * columna. */
  const pasos = [
    {
      n: 1,
      corto: "Prenda",
      hecho: prendaLista,
      resumen: partida.descripcion,
      salta: !preguntarPrenda,
    },
    { n: 2, corto: "Lugar", hecho: Boolean(el), resumen: el ? pos.nombre : null, salta: false },
    {
      n: 3,
      corto: "Qué va",
      hecho: contestado3,
      resumen: !el
        ? null
        : el.modo === "texto"
          ? el.texto.texto.trim() || null
          : el.arteDelCliente
            ? "Arte del cliente"
            : nombreDeLogo(el.logo, el.logoNombre),
      salta: false,
    },
    {
      n: 4,
      corto: "Tamaño",
      hecho: contestado3 && paso !== 4,
      resumen: el ? NOMBRE_TAMANO[el.tamano] : null,
      salta: false,
    },
  ].filter((x) => !x.salta);

  return (
    /* ═══ UNA SOLA COLUMNA, Y LA PRENDA AL CENTRO ══════════════════════════
     *
     * REPORTADO, y van varias veces: "no me gusta, se tienen que hacer muchos
     * clicks, por qué no sale la imagen de la prenda en el centro en pantalla
     * grande y arriba las opciones, que vayan apareciendo y desapareciendo".
     *
     * Estaba en dos columnas —todas las preguntas a la izquierda, la prenda
     * arrinconada a la derecha—, y esa forma obliga a las dos cosas que se
     * reclaman: la prenda sale chica aunque sea lo único que el cliente mira, y
     * las preguntas se apilan en vertical, así que hay que bajar para llegar a
     * la siguiente.
     *
     * Ahora manda la prenda. Arriba, una tira con los cuatro pasos —dónde vas y
     * qué llevas contestado, de un vistazo— y debajo SOLO la pregunta abierta,
     * en horizontal. Al contestar, esa pregunta se va y entra la siguiente: las
     * opciones aparecen y desaparecen sobre la prenda, que no se mueve. */
    <div className="mt-4">
      {/* EL TOPE DE ALTO SE FUE, Y ERA MIO.
       *
       * Puse `lg:max-h-[46vh] overflow-y-auto` para que las opciones no
       * empujaran la prenda. No lo conseguia —la pagina seguia desplazandose
       * igual, porque la prenda no estaba anclada— y cobraba tres peajes:
       * dos ejes de desplazamiento superpuestos sin ninguna señal visual, un
       * `overscroll-contain` que mataba el arrastre al llegar al tope, y unos
       * 400 px recortados sin avisar que incluian la tarjeta de autorizacion
       * del logotipo, que es un eslabon de la cadena de evidencia.
       *
       * Lo que de verdad hacia falta era quitarle bulto a las opciones —el SKU
       * de auditoria, los apartados que no pertenecen al paso— y eso es lo que
       * se hizo. */}
      <div>
        {/* ═══ LAS TALLAS, SIEMPRE A LA VISTA Y DICIENDO LA VERDAD ═══════
         *
         * REPORTADO: "no sé cuándo estoy escogiendo las de cierta talla, y por
         * default me las pone las dos como una sola".
         *
         * Las dos mitades del reclamo eran ciertas, y la segunda destapó algo
         * peor que un problema de diseño:
         *
         *   · La talla vivía DENTRO del paso 1, así que al contestarlo el paso
         *     se encogía y la talla desaparecía de la pantalla. Seguías
         *     eligiendo posición, logotipo y tamaño sin nada que dijera para
         *     cuál, y el botón de cambiarla quedaba detrás de un "Cambiar" que
         *     hablaba de la prenda.
         *
         *   · Y LA PANTALLA MENTÍA. Decía "cada talla lleva sus propios
         *     bordados", contaba bordados por talla y ofrecía un botón para
         *     "poner lo mismo en las demás". Nada de eso era verdad:
         *     `setEleccion` (`pedido-erp.tsx`) escribe el bordado en TODOS los
         *     renglones de la partida salvo que se le pida lo contrario. Poner
         *     un logotipo en la 44 lo ponía también en la 48, y el contador de
         *     la 48 se encendía solo. Quien atendía veía aparecer un bordado
         *     que no había puesto: exactamente lo que se reportó.
         *
         * Se corrige diciendo lo que el sistema hace: el bordado va en todas
         * las tallas de esta prenda. Las tallas siguen aquí, visibles y
         * tocables, pero para lo que de verdad cambia entre ellas —cómo se ve
         * y cuántas piezas son—, no como cajones de bordados separados.
         *
         * Con una sola talla no se pinta: no hay nada que aclarar. */}
        {renglones.length > 1 && (
          <div
            data-testid="barra-de-tallas"
            className="mb-4 rounded-2xl border-2 border-primary/25 bg-brand-50 p-3"
          >
            <p className="text-[11px] font-bold tracking-wider text-primary uppercase">
              Este bordado va en las {renglones.length} tallas
            </p>
            <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">
              Lo que elijas aquí se aplica a las {piezasDeRenglones} piezas de esta prenda. Toca una
              talla para verla.
            </p>

            <div className="mt-2 flex flex-wrap gap-2">
              {renglones.map((r) => {
                const act = r.sku === renglon.sku;
                return (
                  <button
                    key={r.sku}
                    type="button"
                    onClick={() => {
                      setSku(r.sku);
                      const prim = POSICIONES_PREVIA.find((p) => r.elecciones[p.clave]);
                      setEnfocada(prim?.clave ?? enfocada);
                      setAMano(null);
                    }}
                    aria-pressed={act}
                    className={`press min-h-14 min-w-[5.5rem] rounded-xl border-2 px-3.5 py-2 text-left ${
                      act
                        ? "border-primary bg-brand-50 text-primary shadow-[var(--shadow-soft)]"
                        : "border-border bg-card"
                    }`}
                  >
                    {/* LA TALLA NO VA EN PLAYFAIR. Es un control y ademas una
                     * cifra: las dos cosas que la regla de las dos voces
                     * prohibe expresamente poner en la serif. Geist 700 a
                     * 18 px la deja igual de legible y devuelve a Playfair su
                     * trabajo, que es decir donde estas parado. */}
                    <span className="block text-[18px] leading-none font-bold tabular-nums">
                      {r.talla}
                    </span>
                    <span
                      className={`mt-1 block text-[11px] leading-tight font-semibold ${
                        act ? "text-primary/70" : "text-muted-foreground"
                      }`}
                    >
                      {r.cantidad} pzas
                    </span>
                    <span
                      className={`block text-[11px] leading-tight ${
                        act ? "text-primary/60" : "text-muted-foreground/80"
                      }`}
                    >
                      {act ? "viéndola" : "ver"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ── LA TIRA DE PASOS ────────────────────────────────────────────
         * Dónde vas y qué llevas, en un renglón. Sustituye a los cuatro
         * bloques encogidos que antes se apilaban en vertical: decían lo mismo
         * y costaban media pantalla. Cada pastilla es tocable, así que volver
         * a un paso sigue siendo un toque. */}
        {/* LA REGLA DE LA SOLA OSCURIDAD. Dentro de una hoja hay UNA
         * superficie oscura como maximo: si dos franjas navy compiten,
         * ninguna de las dos es la respuesta. Llegaron a ser siete —talla
         * activa, paso activo, posicion activa, tecnica activa, la galleta
         * sobre la foto, AJUSTAR LOGOTIPO y GENERAR—, y el entrecerrado
         * devolvia una constelacion de manchas en vez de una jerarquia.
         *
         * Se queda esta: la pastilla del paso en el que vas, que es
         * exactamente lo que DESIGN.md le asigna al navy —"este es el paso en
         * el que vas"—. Todo lo demas que esta SELECCIONADO pasa al lavado de
         * marca con borde primario, que es el patron de seleccion del
         * sistema. */}
        <ol className="mb-5 flex flex-wrap items-stretch gap-2" data-testid="tira-de-pasos">
          {pasos.map((p) => {
            const act = paso === p.n;
            return (
              <li key={p.n} className="min-w-0 flex-1 basis-36">
                <button
                  type="button"
                  onClick={() => setAMano(p.n)}
                  aria-current={act ? "step" : undefined}
                  className={`press flex min-h-16 w-full flex-col justify-center gap-0.5 rounded-xl border-2 px-3 py-2 text-left transition-colors ${
                    act
                      ? "border-primary bg-primary text-primary-foreground shadow-[var(--shadow-soft)]"
                      : p.hecho
                        ? "border-success/45 bg-success/8"
                        : "border-dashed border-border bg-card"
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    {p.hecho && !act ? (
                      <Check className="size-3.5 shrink-0 text-success" strokeWidth={3.5} />
                    ) : (
                      <span
                        className={`grid size-4 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
                          act ? "bg-primary-foreground/25" : "bg-secondary text-muted-foreground"
                        }`}
                      >
                        {p.n}
                      </span>
                    )}
                    <span
                      className={`truncate text-[11px] font-bold tracking-[0.14em] uppercase ${
                        act
                          ? "text-primary-foreground/90"
                          : p.hecho
                            ? "text-success"
                            : "text-muted-foreground"
                      }`}
                    >
                      {p.corto}
                    </span>
                  </span>
                  <span
                    className={`truncate text-[13px] leading-tight font-semibold ${
                      act
                        ? "text-primary-foreground"
                        : p.hecho
                          ? "text-foreground"
                          : "text-muted-foreground/70"
                    }`}
                  >
                    {/* Solo se enseña la respuesta de un paso CONTESTADO. Sin
                     * esto la tira decía "Arte del cliente" y "Chico" —los
                     * valores por omisión— en pasos que nadie había tocado, y
                     * la pantalla afirmaba respuestas que el cliente no dio. */}
                    {p.hecho ? (p.resumen ?? "—") : "—"}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        {/* RESUMEN: la ayuda que traía este bloque ("cada talla puede llevar
         * logotipos distintos") ya la dice cada botón de abajo —"N
         * logotipos" / "sin logotipos" por talla—; repetirla arriba era el
         * mismo dato dos veces. */}
        <Bloque
          n={1}
          titulo="¿Qué prenda vas a bordar?"
          ayuda="Cada prenda del pedido lleva sus propios bordados."
          abierto={paso === 1}
          hecho={prendaLista}
          onAbrir={() => setAMano(1)}
          resumen={partida.descripcion}
        >
          {/* LA PRENDA, CON SU FOTO. Estaba arriba en chips de miniatura, fuera
           * de la secuencia; aquí es la primera pregunta y se contesta
           * reconociendo la prenda, que es como la reconoce quien atiende. */}
          {partidas.length > 1 && (
            <div className="mb-3 grid grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-2">
              {partidas.map((pa) => {
                const n = bordadosDe(pa).length;
                const f = fotoDe(pa.modelo);
                const act = pa.id === partida.id;
                return (
                  <button
                    key={pa.id}
                    type="button"
                    onClick={() => onPartida(pa.id)}
                    aria-pressed={act}
                    className={`press overflow-hidden rounded-xl border text-left ${
                      act ? "border-primary ring-2 ring-primary/35" : "border-border"
                    }`}
                  >
                    <span className="block aspect-[3/4] w-full bg-secondary">
                      {f ? (
                        <img src={f.mini} alt="" className="size-full object-cover" />
                      ) : (
                        <span className="grid size-full place-items-center">
                          <ImageOff className="size-5 text-muted-foreground/60" />
                        </span>
                      )}
                    </span>
                    <span className="block px-2 py-1.5">
                      <span className="line-clamp-2 text-[11px] leading-tight font-bold text-foreground">
                        {pa.descripcion}
                      </span>
                      <span
                        className={`mt-0.5 block text-[11px] font-semibold ${
                          n > 0 ? "text-success" : "text-muted-foreground"
                        }`}
                      >
                        {n > 0 ? `${n} bordado${n > 1 ? "s" : ""}` : "sin bordados"}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {partidas.length === 1 && (
            <p className="text-sm text-muted-foreground">
              Es la única prenda del pedido. La talla se elige en la barra de arriba.
            </p>
          )}
        </Bloque>

        {/* RESUMEN: "toca una parte para trabajar en ella" se quita de la
         * ayuda porque el propio grid de posiciones, de botones, ya invita a
         * tocarlo. Se queda solo el dato que el grid no dice: se puede
         * repetir posición. */}
        <Bloque
          n={2}
          titulo="¿En qué parte va?"
          ayuda="Toca la parte de la prenda. Puedes poner varios logotipos en la misma prenda."
          abierto={paso === 2}
          hecho={Boolean(el)}
          onAbrir={() => setAMano(2)}
          resumen={
            el
              ? `${pos.nombre}${
                  POSICIONES_PREVIA.filter((p) => renglon.elecciones[p.clave]).length > 1
                    ? ` · ${POSICIONES_PREVIA.filter((p) => renglon.elecciones[p.clave]).length} posiciones en esta talla`
                    : ""
                }`
              : undefined
          }
        >
          {/* EL RENGLÓN "TRABAJANDO EN X" SE FUE. Existía porque los pasos 3
           * y 4 cambiaban según esta posición y, con todo abierto a la vez, la
           * pantalla parecía cambiar sola. Con la entrevista paso a paso lo
           * dice el título del paso 3 —"¿Qué va en pecho izquierdo?"— y el
           * resumen de este cuando se encoge. Decirlo tres veces era ruido. */}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(168px,1fr))] gap-2">
            {POSICIONES_PREVIA.map((p, i) => {
              const act = p.clave === enfocada;
              const puesta = Boolean(renglon.elecciones[p.clave]);
              return (
                <button
                  key={p.clave}
                  type="button"
                  onClick={() => {
                    setEnfocada(p.clave);
                    if (!puesta) {
                      setEleccion(partida.id, renglon.sku, p.clave, { ...ELECCION_INICIAL });
                    }
                    contestado();
                  }}
                  aria-pressed={act}
                  style={{ ["--i" as string]: String(i) }}
                  className={`press stagger relative flex min-h-14 flex-col justify-center gap-0.5 overflow-hidden rounded-xl border pl-3.5 pr-2.5 py-2 text-left text-xs font-bold ${
                    act
                      ? "border-primary bg-brand-50 text-primary shadow-[var(--shadow-soft)]"
                      : puesta
                        ? "border-success bg-success/10 text-success"
                        : "border-border bg-card text-muted-foreground"
                  }`}
                >
                  {/* Barra a la izquierda en la posición activa: se distingue de
                   * un tirón, incluso de reojo y con la tablet en la mano. */}
                  {act && (
                    <span className="absolute inset-y-0 left-0 w-1.5 bg-primary-foreground/70" />
                  )}
                  <span className="flex items-center gap-1.5 truncate">
                    <span className="truncate">{p.nombre}</span>
                    {puesta && !act && <Check className="size-3.5 shrink-0" strokeWidth={3} />}
                  </span>
                  <span
                    className={`block text-[11px] font-semibold tracking-wide uppercase ${
                      act
                        ? "text-primary/70"
                        : puesta
                          ? "text-success/80"
                          : "text-muted-foreground/70"
                    }`}
                  >
                    {act ? "Editando aquí" : puesta ? "Con logotipo" : "Vacía"}
                  </span>
                </button>
              );
            })}
          </div>
          {el && (
            <button
              type="button"
              onClick={() => {
                quitarPosicion(partida.id, renglon.sku, enfocada);
                const resto = POSICIONES_PREVIA.filter(
                  (p) => p.clave !== enfocada && renglon.elecciones[p.clave],
                );
                setEnfocada(resto[0]?.clave ?? POSICION_DEFAULT.clave);
              }}
              className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-bold text-destructive"
            >
              <Trash2 className="size-3" />
              Quitar el bordado de {pos.nombre.toLowerCase()}
            </button>
          )}
        </Bloque>

        {el && (
          <>
            {/* RESUMEN: la ayuda ya no repite las dos opciones de abajo
             * ("Un logotipo del catálogo, el arte del cliente, o un texto
             * bordado" vs. los botones "Un logotipo"/"Un texto"); solo
             * agrega lo que los botones no dicen —que "Un logotipo" cubre
             * tanto el catálogo como el arte que trae el cliente—. El aviso
             * de que el estudio limpia el arte del cliente se quita: es una
             * ayuda que se lee una vez en la vida y el propio botón AJUSTAR
             * LOGOTIPO, cuando aplica, ya lleva ahí a esa pantalla. */}
            <Bloque
              n={3}
              titulo={`¿Qué va en ${pos.nombre.toLowerCase()}?`}
              ayuda="Un logotipo —del catálogo o el que traiga el cliente— o un texto bordado."
              abierto={paso === 3}
              hecho={contestado3}
              onAbrir={() => setAMano(3)}
              resumen={
                el.modo === "texto"
                  ? `Texto: “${el.texto.texto.trim()}”`
                  : el.arteDelCliente
                    ? "Arte del cliente"
                    : nombreDeLogo(el.logo, el.logoNombre)
              }
            >
              <div className="flex gap-1.5">
                {(
                  [
                    ["imagen", "Un logotipo", IconoImagen],
                    ["texto", "Un texto", Type],
                  ] as const
                ).map(([modo, etiqueta, Icono]) => (
                  <button
                    key={modo}
                    type="button"
                    onClick={() => setEleccion(partida.id, renglon.sku, enfocada, { modo })}
                    aria-pressed={el.modo === modo}
                    className={`press inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-bold ${
                      el.modo === modo
                        ? "border-primary bg-brand-50 text-primary"
                        : "border-border bg-card text-muted-foreground"
                    }`}
                  >
                    <Icono className="size-3.5" />
                    {etiqueta}
                  </button>
                ))}
              </div>
              <div className="mt-3">
                {el.modo === "imagen" ? (
                  <Logo
                    el={el}
                    cliente={encabezado.cliente}
                    cmDestino={cmDeTamano(pos, el.tamano)}
                    onElegir={(logo, logoNombre, arteDelCliente, arte) =>
                      setEleccion(partida.id, renglon.sku, enfocada, {
                        logo,
                        logoNombre,
                        arteDelCliente,
                        /* El contorno solo se escribe cuando de verdad hubo uno.
                         * Un logotipo del catálogo no lo trae, y sobrescribir
                         * con `undefined` borraría el del arte anterior. */
                        ...(arte ? { arte } : {}),
                      })
                    }
                  />
                ) : (
                  <Texto
                    el={el}
                    pos={pos}
                    lista={lista}
                    onCambiar={(texto) => setEleccion(partida.id, renglon.sku, enfocada, { texto })}
                  />
                )}
              </div>
            </Bloque>

            {/* RESUMEN: la ayuda decía "el tamaño en centímetros es el real
             * de esa parte de la prenda", pero cada botón de tamaño ya
             * enseña su cm justo debajo de la etiqueta: quitarla no calla
             * ningún dato, lo deja en un solo lugar. */}
            <Bloque
              n={4}
              titulo="¿De qué tamaño?"
              ayuda="La técnica y, si hace falta, una instrucción escrita para el taller."
              abierto={paso === 4}
              hecho={paso !== 4 && contestado3}
              onAbrir={() => setAMano(4)}
              resumen={`${NOMBRE_TAMANO[el.tamano]}${
                cmDeTamano(pos, el.tamano) != null ? ` · ${cmDeTamano(pos, el.tamano)} cm` : ""
              } · ${el.tipo}${el.nota?.trim() ? " · con nota" : ""}`}
            >
              <p className="mb-1.5 text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
                Tamaño
              </p>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(176px,1fr))] gap-2">
                {opcionesTamanoDe(el.tipo).map((t, i) => {
                  const cm = cmDeTamano(pos, t.valor);
                  return (
                    <button
                      key={t.valor}
                      type="button"
                      onClick={() =>
                        setEleccion(partida.id, renglon.sku, enfocada, { tamano: t.valor })
                      }
                      style={{ ["--i" as string]: String(i) }}
                      className={`touch press stagger rounded-xl border px-1.5 py-3 text-center ${
                        el.tamano === t.valor
                          ? "border-primary bg-brand-50"
                          : "border-border bg-card"
                      }`}
                    >
                      <span className="block text-xs font-bold text-foreground">{t.etiqueta}</span>
                      <span className="block text-[11px] tabular-nums text-muted-foreground">
                        {cm != null ? `${cm} cm` : "—"}
                      </span>
                      <span className="block text-[11px] font-bold tabular-nums text-primary">
                        {sinPrecio(el.tipo, t.etiqueta)
                          ? "sin precio"
                          : formatoMXN(precioBordado(el.tipo, t.valor, lista))}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* R3 · Los tamanos salen del catalogo real y son distintos por
               * tecnica: una gorra no existe en Grande, y el impreso y el
               * vinil si tienen Extra Grande. Lo que el catalogo tiene y este
               * flujo todavia no sabe componer, se declara en vez de
               * desaparecerlo. */}
              {tamanosNoOfrecidos(el.tipo).length > 0 && (
                <p className="mt-2 text-[11px] leading-snug text-warning-foreground">
                  {el.tipo} también existe en{" "}
                  <span className="font-bold">{tamanosNoOfrecidos(el.tipo).join(" y ")}</span>, que
                  todavía no se puede componer en la vista previa. Pídelo con tu asesor.
                </p>
              )}

              {/* Tecnica x tamano NO identifica el articulo: hay combinaciones
               * con dos y tres articulos distintos y precios distintos. Se dice
               * cual se esta cobrando, en vez de cobrarlo en silencio.
               *
               * ESTE AVISO MENTIA, y mentia hacia el lado peor.
               *
               * Decia "se esta cobrando LOGOTIPO BORDADO CUBREBOCAS PAQ/5"
               * sobre un logo de pecho en una bata. No era verdad: pintaba
               * `articulosDe(...)[0]` —el primero de una lista sin ordenar—
               * mientras el cobro sale de `claveLogotipo`/`precioBordado`
               * (`bordado.ts`), que resuelven por `servicioLogo` y aciertan con
               * LOGOTIPO BORDADO CHICO, $29.31. Pasaba en las seis
               * combinaciones ambiguas del catalogo.
               *
               * El daño no es el texto: es que mandaba a la vendedora a
               * corregir un precio que estaba bien. Si le hacia caso, rompia un
               * cobro correcto.
               *
               * Ahora el aviso pregunta por la MISMA clave que se cobra, y las
               * otras candidatas se enseñan como lo que son -las otras
               * opciones-, no como el cargo. */}
              {varianteAmbigua(el.tipo, NOMBRE_TAMANO[el.tamano]) &&
                (() => {
                  const tam = NOMBRE_TAMANO[el.tamano];
                  const todas = articulosDe(el.tipo, tam);
                  const cobrada = claveLogotipo(el.tipo, el.tamano);
                  const cobrado = todas.find((a) => a.sku === cobrada);
                  const otras = todas.filter((a) => a.sku !== cobrada);
                  return (
                    <p className="mt-2 rounded-xl border border-warning bg-warning/10 px-2.5 py-1.5 text-[11px] leading-snug text-warning-foreground">
                      {el.tipo} {tam} son{" "}
                      <span className="font-bold">{todas.length} artículos distintos</span> en la
                      lista de precios. Se está cobrando{" "}
                      <span className="font-bold">
                        {cobrado ? `${cobrado.sku} · ${cobrado.descripcion}` : cobrada || "—"}
                      </span>
                      {otras.length > 0 && (
                        <>
                          {" "}
                          y no{" "}
                          {otras.map((a, i) => (
                            <span key={a.sku}>
                              {i > 0 ? " ni " : ""}
                              {a.descripcion}
                            </span>
                          ))}
                        </>
                      )}
                      . Confírmalo con tu asesor antes de cerrar.
                    </p>
                  );
                })()}

              <p className="mt-6 mb-2 text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
                Técnica
              </p>
              <div className="flex flex-wrap gap-1.5">
                {TIPOS_LOGO.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setEleccion(partida.id, renglon.sku, enfocada, { tipo: t })}
                    className={`press rounded-xl border px-2.5 py-1.5 text-[11px] font-bold ${
                      el.tipo === t
                        ? "border-primary bg-brand-50 text-primary"
                        : "border-border bg-card text-muted-foreground"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <label className="mt-6 flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={partida.express}
                  onChange={() => actualizarPartida(partida.id, { express: !partida.express })}
                  className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
                />
                <span>
                  <span className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                    <Zap className="size-3.5 text-warning" />
                    Producción prioritaria · {formatoMXN(CARGO_EXPRESS)}
                  </span>
                  <span className="block text-[11px] leading-snug text-muted-foreground">
                    Una vez por partida. Da prioridad en el taller; no promete un plazo.
                  </span>
                </span>
              </label>

              {/* ── LO QUE NO CABE EN NINGÚN BOTÓN ───────────────────────────
               * Pedido desde mostrador: "un cuadro de texto por si se necesita
               * hacer un ajuste más específico". Los botones cubren lo que el
               * catálogo sabe medir —tamaño, técnica, posición—; no cubren "que
               * quede un dedo arriba de la bolsa" ni "el azul como la muestra
               * que trajo". Eso se apuntaba en un papel y se perdía entre la
               * caja y el taller.
               *
               * NO TOCA NINGÚN CÁLCULO, y el pie lo dice: ni la medida, ni el
               * aro, ni el precio. Es una instrucción para quien borda. */}
              <label className="mt-6 block">
                <span className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
                  <PenLine className="size-3.5" />
                  ¿Algo más específico?
                </span>
                <textarea
                  value={el.nota ?? ""}
                  onChange={(ev) =>
                    setEleccion(partida.id, renglon.sku, enfocada, { nota: ev.target.value })
                  }
                  rows={2}
                  maxLength={240}
                  placeholder="Ej: que quede 2 cm arriba de la bolsa, alineado con el del otro lado."
                  data-testid="nota-del-bordado"
                  className="w-full resize-y rounded-xl border border-input bg-card px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-ring/15"
                />
                <span className="mt-1 flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-[11px] text-muted-foreground">
                    Viaja con el pedido al taller. No cambia la medida ni el precio.
                  </span>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {(el.nota ?? "").length}/240
                  </span>
                </span>
              </label>
            </Bloque>

            {/* R6 y R21 · Como se va a autorizar este logotipo.
             * El modo NO se pregunta: sale de si el cliente dejo por donde
             * avisarle. Si hay celular o correo es remota --se le manda el
             * link--; si no, se autoriza aqui en mostrador. Un logotipo del
             * catalogo ya se bordo y aprobo antes: se salta la muestra. */}
            {el?.logo &&
              (() => {
                const a = situacionAutorizacion(
                  { celular: encabezado.telefono, correo: encabezado.correo },
                  "sin-respuesta",
                  !el.arteDelCliente,
                );
                return (
                  <div
                    className={`rounded-2xl border px-4 py-3 ${
                      a.estado === "autorizado"
                        ? "border-success/40 bg-success/8"
                        : a.modo === "remota"
                          ? "border-border bg-card"
                          : "border-warning bg-warning/10"
                    }`}
                  >
                    <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
                      <BadgeCheck className="size-3.5" />
                      Autorización del logotipo
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-foreground">
                      {a.siguiente}
                    </p>
                  </div>
                );
              })()}
          </>
        )}
      </div>

      {/* ═══ LA PRENDA · al centro y grande, que es lo que se mira ═══
       *
       * Estaba a la derecha, en una columna de 600 px que en tablet se
       * encogía a 520. Es la única pieza que el cliente mira por encima del
       * mostrador —"¿así me va a quedar?"— y competía por el ancho con siete
       * preguntas. Ahora las preguntas van arriba, una a la vez, y la prenda
       * se queda con el centro entero. */}
      <div className="mt-6">
        <div
          /* EL ANCHO SALE DEL ALTO DE LA PANTALLA, no al revés.
           *
           * La foto es 3:4, así que un `max-w` de 640 px la deja de 853 de
           * alto: con las opciones encima había que bajar para verle el pecho
           * a la prenda, que es justo donde va el bordado. Fijando el ancho en
           * `56vh × 0.75` el alto queda en 56 vh —la prenda entera, con sus
           * opciones arriba, sin mover la pantalla— y la proporción no se
           * toca, que es lo que mantiene válidas las coordenadas del bordado. */
          className={`relative mx-auto w-full max-w-[min(560px,calc(70vh*0.75))] overflow-hidden rounded-3xl border border-border bg-secondary shadow-[var(--shadow-soft)] ${
            generando ? "skeleton" : ""
          }`}
        >
          <div className="relative aspect-[3/4] w-full">
            {foto ? (
              <img
                src={vistaFoto}
                alt={`${partida.descripcion} — ${pos.nombre}`}
                className="absolute inset-0 size-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 grid place-items-center px-5 text-center">
                <div>
                  <ImageOff className="mx-auto size-7 text-muted-foreground/60" strokeWidth={1.2} />
                  <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
                    Foto real pendiente. La posición y el tamaño sí son los reales.
                  </p>
                </div>
              </div>
            )}

            {el && seVeDesdeAqui && (
              <div
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-[transform,width] duration-[420ms] ease-[cubic-bezier(0.76,0,0.24,1)]"
                style={{
                  left: `${enc.xPct}%`,
                  top: `${enc.yPct}%`,
                  /* Mismo criterio que la tira de arriba: el texto ocupa lo
                   * que midan sus letras, no lo que mida su tamaño. */
                  width: `${
                    (el.modo === "texto" ? anchoTextoPct(pos, el.texto, vistaMostrada) : null) ??
                    anchoPreviaPct(pos, el.tamano, vistaMostrada)
                  }%`,
                }}
              >
                {/* EL MARCADOR LATE MIENTRAS SE ELIGE: el bordado todavía no
                 * está generado ni firmado, así que la prenda tiene que seguir
                 * diciendo "aquí se está decidiendo", tenga ya arte puesto o
                 * no. Deja de latir hasta Modelado, donde ya es definitivo. */}
                <span className="pulse-ring relative block">
                  {arte ? (
                    <img
                      key={arte}
                      src={arte}
                      alt=""
                      className="pop-in w-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
                    />
                  ) : el.modo === "texto" && el.texto.texto.trim() ? (
                    <TextoEnLaPrenda texto={el.texto} relieve="fuerte" />
                  ) : (
                    <span className="grid aspect-square w-full place-items-center rounded-xl border-2 border-dashed border-white/85 bg-navy/25 px-1 text-center text-[11px] leading-tight font-bold text-white backdrop-blur-[1px]">
                      aquí
                    </span>
                  )}
                </span>
              </div>
            )}

            {POSICIONES_PREVIA.filter(
              (p) =>
                renglon.elecciones[p.clave] &&
                p.clave !== enfocada &&
                (foto?.vistas.find((v) => v[0] === vistaDePosicion(p.nombre))?.[0] ?? "Frente") ===
                  vistaMostrada,
            ).map((p) => (
              <button
                key={p.clave}
                type="button"
                onClick={() => setEnfocada(p.clave)}
                aria-label={`Ver ${p.nombre}`}
                /* El circulo se ve de 20 px, pero el dedo tiene 44: el blanco
                 * de toque envuelve al marcador en vez de medir lo mismo que
                 * el. Eran controles reales por debajo de la mitad del piso. */
                className="press absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center"
                style={{
                  left: `${encuadreEnVista(p, vistaMostrada).xPct}%`,
                  top: `${encuadreEnVista(p, vistaMostrada).yPct}%`,
                }}
              >
                <span className="block size-5 rounded-full border-2 border-white bg-success shadow-md" />
              </button>
            ))}

            <span
              key={`${renglon.talla}-${pos.clave}`}
              className="animate-fade absolute top-2.5 left-2.5 rounded-full bg-navy/85 px-2.5 py-1 text-[11px] font-bold text-white"
            >
              {renglon.talla} · {pos.nombre}
            </span>
            {foto && (
              <button
                type="button"
                onClick={() => setZoom(true)}
                aria-label="Ver de cerca"
                /* BLANCO DE DEDO: size-9 medía 36 px, por debajo del mínimo de
                 * 44 px con el que un dedo acierta sin mirar. */
                className="press absolute top-2 right-2 grid size-11 place-items-center rounded-full bg-white/90 text-navy shadow-md"
              >
                <Maximize2 className="size-4" />
              </button>
            )}

            {/* El shimmer del .skeleton solo dice "algo está pasando"; el
             * texto que rota dice QUÉ: sin él, esperar 1.5 s viendo brillar
             * la tela se siente colgado, no ocupado. */}
            {generando && (
              <div
                role="status"
                className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center pb-4"
              >
                <p className="rounded-full bg-navy/85 px-3 py-1.5 text-[11px] font-bold text-white">
                  {textoGenerando}
                </p>
              </div>
            )}
          </div>
        </div>
        {/* LAS CUATRO VISTAS. La que corresponde a la posición viene marcada;
         * tocar otra la enseña sin mover el bordado de sitio. */}
        {foto && foto.vistas.length > 1 && (
          <div className="mt-2 flex justify-center gap-1.5" data-testid="vistas-de-la-prenda">
            {foto.vistas.map(([nombre, url]) => {
              const act = nombre === vistaMostrada;
              return (
                <button
                  key={nombre}
                  type="button"
                  onClick={() => setVistaAMano(nombre)}
                  aria-pressed={act}
                  title={nombre}
                  className={`press overflow-hidden rounded-xl border-2 bg-secondary ${
                    act ? "border-primary" : "border-transparent opacity-65"
                  }`}
                >
                  <img src={url} alt={nombre} className="h-20 w-15 object-cover" />
                  <span className="sr-only">{nombre}</span>
                </button>
              );
            })}
          </div>
        )}
        <p className="mt-2 text-center text-[11px] leading-snug text-muted-foreground">
          {el && !seVeDesdeAqui ? (
            <>
              El bordado de {pos.nombre.toLowerCase()} no se ve desde {vistaMostrada.toLowerCase()}.
              Sigue puesto.
            </>
          ) : (
            <>
              Así se va a ver el bordado en las {renglon.talla}
              {vistaAMano ? ` · viendo ${vistaMostrada.toLowerCase()}` : ""}.
              {renglones.length > 1 ? " Va igual en las demás tallas." : ""}
            </>
          )}
        </p>
      </div>

      {zoom && foto && (
        <button
          type="button"
          onClick={() => setZoom(false)}
          className="backdrop-in fixed inset-0 z-[60] grid place-items-center bg-navy/85 p-4 backdrop-blur"
          aria-label="Cerrar"
        >
          <img
            src={vistaFoto}
            alt=""
            className="pop-in max-h-full max-w-full rounded-xl object-contain"
          />
        </button>
      )}
    </div>
  );
}

/* UN PASO DE LA ENTREVISTA · abierto cuando toca, encogido cuando ya se
 * contestó.
 *
 * POR QUÉ CAMBIÓ. Los cuatro bloques se pintaban ABIERTOS A LA VEZ: talla,
 * posiciones, qué va ahí, tamaño y técnica, más la autorización. De golpe, la
 * pantalla entera. Reportado desde mostrador con todas sus letras: "está súper
 * difícil". Y lo estaba: no por lo que pide, sino por pedirlo todo junto sin
 * decir por dónde empezar.
 *
 * Ahora se pregunta de una en una. El paso abierto es el único que se ve
 * entero; los que ya se contestaron se encogen a un renglón que dice la
 * respuesta y se vuelve a abrir con un toque; los que todavía no tocan quedan
 * apagados, visibles —para que se sepa cuánto falta— pero sin nada que leer.
 *
 * NO ES UN ASISTENTE DE PANTALLAS. Todo sigue en la misma hoja y se puede
 * volver a cualquier paso con un toque, sin perder lo que viene después: el
 * orden es una sugerencia, no un riel.
 */
function Bloque({
  n,
  titulo,
  ayuda,
  children,
  abierto = true,
  hecho = false,
  resumen,
  onAbrir,
}: {
  n: number;
  titulo: string;
  ayuda?: string;
  children: React.ReactNode;
  /** El único que se pinta entero. */
  abierto?: boolean;
  /** Ya tiene respuesta: se encoge en vez de apagarse. */
  hecho?: boolean;
  /** La respuesta, en una línea, para el estado encogido. */
  resumen?: React.ReactNode;
  onAbrir?: () => void;
}) {
  /* CERRADO NO SE PINTA. Antes cada paso contestado dejaba un renglón con su
   * palomita y su "Cambiar"; cuatro de esos, apilados, eran media pantalla
   * diciendo lo que la tira de pasos de arriba ahora dice en un renglón. La
   * pregunta abierta se queda sola con la prenda, que es lo que el cliente
   * mira. */
  if (!abierto) return null;

  /* LA PREGUNTA ABIERTA, SOLA Y GRANDE.
   *
   * Sin el círculo del número —la tira de arriba ya dice en cuál vas— y con el
   * título al tamaño que le toca a lo único que hay que contestar. La
   * tipografía de marca (Playfair) separa la PREGUNTA de las opciones y del
   * resto de la pantalla, que van en Geist: el contraste entre las dos es la
   * señal de jerarquía, no el tamaño solo. */
  return (
    <section className="entra-escena" data-paso={n}>
      <h3 className="font-marca text-[17px] leading-tight font-semibold text-balance text-foreground">
        {titulo}
      </h3>
      {/* La ayuda se topa en 64 caracteres: heredaba el ancho de la hoja y
       * llegaba a 176 por renglon, casi el triple del limite de lectura. */}
      {ayuda && (
        <p className="mt-1 max-w-[64ch] text-[13px] leading-relaxed text-muted-foreground">
          {ayuda}
        </p>
      )}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/* ── Logotipo: dos caminos, IGUALES PARA TODO EL MUNDO ─────────────────────
 * 1. Los logotipos que ya existen a nombre de ese cliente: se listan.
 * 2. El índice completo, o el arte que trae (celular o tablet).
 *
 * El primer camino ya no depende de por dónde se capturó al cliente. Ver
 * `logotiposANombreDe` en `@/lib/logos-busqueda`, que es donde está contado
 * por qué esa diferencia era un defecto y no una regla.
 */

/** Los centímetros del arte, para poder compararlo contra el máximo.
 *
 * El tamaño elegido dice cuánto debe medir el LADO MAYOR en esa posición
 * (`cmDeTamano`); la imagen dice en qué proporción. De las dos sale el
 * rectángulo real, que es lo que el aro tiene que aguantar. Sin imagen cargada
 * no se inventa una proporción: se devuelve null y quien llama lo dice. */
/** El arte del cliente, ya recortado y listo para el bastidor.
 *
 * El recorte NO es opcional y no vive detrás de un botón. Un arte que llega del
 * celular trae fondo, margen y cuadro; montado así en el aro, lo que se tensa y
 * se borda incluye el aire de alrededor, y el logotipo sale chico y descentrado
 * dentro de un bastidor que se creía lleno. El ERP lo resuelve a mano —captura,
 * Paint, recortar al contorno, marcar los puntos del manual de medidas— y eso
 * es justo lo que aquí tiene que pasar solo, en cuanto entra la imagen.
 *
 * Lo que devuelve es el JPG del sistema, sus píxeles —de donde sale la
 * proporción real, ya sin margen— y la bitácora de lo que se le hizo, que es lo
 * que después se enseña como desglose. */
export type ArtePreparado = {
  png: string;
  /* EL RESULTADO COMPLETO, no solo la imagen.
   *
   * Aquí se devolvían el PNG, sus píxeles y la bitácora, y el resto del trabajo
   * del compilador —contorno, aro, clave de tamaño, confianza— se perdía en
   * cuanto la función devolvía. Ese contorno es lo que el ERP exige recibir, y
   * es lo que arma el XML del alta: sin él no hay nada que mandar. Ahora viaja
   * entero, y de aquí lo toman la partida (`Eleccion.arte`) y la pantalla de
   * envío al sistema. */
  resultado: import("@/lib/logo-imagen").Resultado;
  /** El mismo arte con efecto de bordado, para ENSEÑARLO. Nunca para medirlo:
   *  la puntada agrega luces y sombras por diseño. `null` si no se pudo
   *  calcular. Ver `conTexturaDeBordado` en `logo-imagen.ts`. */
  bordado: string | null;
  anchoPx: number;
  altoPx: number;
  bitacora: readonly string[];
  /** Los puntos del contorno que marcaron los límites del logotipo. */
  puntos: number;
};

async function prepararElArte(src: string, posicionClave: string): Promise<ArtePreparado | null> {
  const m = await import("@/lib/logo-imagen");
  const r = await m.ajustarLogotipo(src, {
    tipo: 1,
    aro: "auto",
    /* Sin catálogo de hilos: aquí solo interesa el recorte. Los colores se leen
     * aparte, con el catálogo IRIS, en la pantalla de recepción. */
    catalogoHilos: [],
    observaciones: "",
    descripcion: "",
    tecnica: "Bordado",
    posicionClave,
    /* Aquí solo interesa el recorte. Los centímetros y el aro los decide el
     * estudio con la posición, la talla y el tamaño elegido; dejar que esta
     * corrida los escribiera en la bitácora ponía en la misma pantalla dos
     * medidas distintas del mismo logotipo. */
    soloElArte: true,
  });
  if (!r.lista) return null;
  return {
    resultado: r,
    png: r.lista.png,
    bordado: r.bordado?.png ?? null,
    anchoPx: r.lista.ancho,
    altoPx: r.lista.alto,
    bitacora: r.bitacora,
    puntos: r.vertices.length,
  };
}

/** Lo que de todo el resultado del compilador tiene que sobrevivir al cierre de
 *  la pantalla: lo que el ERP exige para dar de alta el logotipo. Ver
 *  `ArteAjustado` en `calculo.ts`. */
function arteAjustadoDe(p: ArtePreparado): ArteAjustado {
  const r = p.resultado;
  return {
    aro: r.aro,
    anchoCm: r.anchoCm,
    altoCm: r.altoCm,
    vertices: r.vertices,
    segmentos: r.segmentos,
    claveTamano: r.claveTamano?.clave ?? "",
    confianza: r.confianza,
    anchoPx: p.anchoPx,
    altoPx: p.altoPx,
  };
}

function useMedidaDelArte(src: string, cmDestino: number | null) {
  const [prop, setProp] = useState<number | null>(null);
  useEffect(() => {
    let vivo = true;
    if (!src) {
      setProp(null);
      return;
    }
    const img = new Image();
    img.onload = () => {
      if (vivo && img.naturalHeight > 0) setProp(img.naturalWidth / img.naturalHeight);
    };
    img.src = src;
    return () => {
      vivo = false;
    };
  }, [src]);
  if (cmDestino == null || prop == null) return { anchoCm: null, altoCm: null };
  const redondear = (v: number) => Math.round(v * 10) / 10;
  return prop >= 1
    ? { anchoCm: redondear(cmDestino), altoCm: redondear(cmDestino / prop) }
    : { anchoCm: redondear(cmDestino * prop), altoCm: redondear(cmDestino) };
}

function Logo({
  el,
  cliente,
  cmDestino,
  onElegir,
}: {
  el: Eleccion;
  cliente: string;
  cmDestino: number | null;
  onElegir: (clave: string, nombre: string, arteDelCliente: boolean, arte?: ArteAjustado) => void;
}) {
  /* La sucursal decide la tasa de IVA, y la tasa decide lo que se le dice al
   * cliente que cuesta la digitalización. 16 % nacional, 8 % en frontera. */
  const { encabezado } = usePedido();
  const sucursalDelPedido = encabezado.sucursal;
  /* La lista del pedido, no una constante: el estudio cotizaba siempre en
   * MENUDEO y enseñaba el monto sin decir de cuál de las cuatro listas reales
   * salía, en la pantalla que el cliente aprueba sobre el mostrador. */
  const listaDelPedido = listaValida(encabezado.lista);
  const arteSrc = el.arteDelCliente && el.logoNombre.startsWith("data:") ? el.logoNombre : "";
  const derivada = useMedidaDelArte(arteSrc, cmDestino);
  /* La medida que escribió una persona gana sobre la que deriva el sistema.
   * Se suelta al cambiar de arte: el tamaño era de aquel logotipo. */
  const [medidaAMano, setMedidaAMano] = useState<{ ancho: number; alto: number } | null>(null);
  const anchoDelArte = medidaAMano?.ancho ?? derivada.anchoCm;
  const altoDelArte = medidaAMano?.alto ?? derivada.altoCm;
  const [q, setQ] = useState("");
  const [filas, setFilas] = useState<FilaLogo[]>([]);
  const [suyos, setSuyos] = useState<FilaLogo[] | null>(null);
  const [cargando, setCargando] = useState(false);
  const [recientes, setRecientes] = useState<string[]>([]);
  const [qr, setQr] = useState(false);
  const [estudio, setEstudio] = useState(false);
  /* El mapa de hilos por área. Se abre desde aquí porque es donde ya está el
   * arte del cliente: mandarla a otra pantalla a decir de qué color va el
   * bordado sería partir en dos una sola decisión. */
  const [hilos, setHilos] = useState(false);
  /* El arte recién recibido: el sistema ya leyó sus colores y lo único que
   * falta es que una persona diga que sí. */
  const [recepcion, setRecepcion] = useState(false);
  /* El mapa que salió de esa lectura. Se pasa al estudio para no volver a
   * leer lo mismo ni pedirle a nadie que toque un botón para repetirlo. */
  const [mapaLeido, setMapaLeido] = useState<Mapa | null>(null);
  /* El último arte que ya se saludó. Existe para que la recepción se dispare
   * por el ARTE y no por el botón que lo trajo: hay cuatro caminos —tablet,
   * celular por QR, el compilador de medidas y el estudio de diseño— y cablear
   * cada uno era garantía de olvidar alguno. De hecho se olvidó el del celular.
   * Lo que cambia es el logotipo; eso es lo que hay que escuchar.
   *
   * ES UNA REF Y NO UN ESTADO a propósito. Como estado entraba en las
   * dependencias del efecto, y anotarlo ahí mismo hacía que el efecto se
   * limpiara y volviera a correr: la segunda pasada salía por la guarda y la
   * primera quedaba cancelada a media preparación, con la recepción sin abrir
   * nunca. No es un dato que la pantalla dibuje; es memoria del efecto. */
  const arteSaludado = useRef("");
  /* El arte que preparamos NOSOTROS —el recorte, el aplanado, el contorno— no
   * es arte nuevo del cliente: es el mismo logotipo listo para bordar. Sin esta
   * distinción, retocarlo dentro del estudio volvía a abrir "¡Recibimos tu
   * logo!" encima del estudio y tiraba la medida que el retoque acababa de
   * fijar, porque el aviso de arte nuevo no sabe distinguir quién lo trajo. */
  const artePropio = useRef("");
  /* El arte COMO LLEGÓ, guardado aparte para poder enseñar el antes y el
   * después dentro del bastidor. `el.logoNombre` solo guarda uno, y el que
   * guarda es el que se va a bordar. */
  const [arteComoLlego, setArteComoLlego] = useState("");
  /* El recorte automático y su bitácora: el desglose de lo que se le hizo al
   * arte antes de montarlo en el bastidor. */
  const [preparado, setPreparado] = useState<ArtePreparado | null>(null);
  /* La posición y la talla del estudio viven aquí porque las comparten dos
   * paneles: el mapa de posiciones del frente y el ajuste. Tocar una posición
   * en el mapa tiene que mover el ajuste, y al revés. */
  /* Arranca en la posición más común de UNITAM —lado izquierdo, R4— y no en la
   * primera del catálogo, que resultaba ser una manga. Que la que viene puesta
   * sea la de todos los días es lo que ahorra el toque en la mayoría de los
   * pedidos. */
  const [posEstudio, setPosEstudio] = useState(() => {
    /* Lado izquierdo (R4) y DE BORDADO. La clave representativa del encuadre
     * salía de la sublínea 05 —Impreso DTF—, así que el estudio abría con una
     * posición de impreso mientras la técnica era bordado, y el propio motor
     * avisaba de la incompatibilidad. */
    const deBordado = posicionesDelModelo("PLCGCCFJ62").filter(
      (x) => x.sublinea !== "05" && x.sublinea !== "09",
    );
    const izquierdo = deBordado.find(
      (x) => encuadreDe(x.descripcion).nombre === POSICION_DEFAULT.nombre,
    );
    const elegida = izquierdo ?? deBordado[0];
    return elegida ? clavePosicion(elegida) : POSICION_DEFAULT.clave;
  });
  const [tallaEstudio, setTallaEstudio] = useState("0L");
  const [ajusteEstudio, setAjusteEstudio] = useState<AjusteDeLogotipo | null>(null);

  /* Arte nuevo = colores nuevos. El sistema abre a decir qué recibió y qué vio,
   * sin que nadie se lo pida, venga por donde venga. */
  useEffect(() => {
    if (!arteSrc || arteSrc === arteSaludado.current) return;
    arteSaludado.current = arteSrc;
    /* Lo que salió de nuestro propio retoque no se vuelve a saludar: ni se
     * reabre la recepción encima del estudio, ni se tira la medida que ese
     * mismo retoque acaba de fijar. */
    if (arteSrc === artePropio.current) return;

    let vivo = true;
    setArteComoLlego(arteSrc);
    setMapaLeido(null);
    setMedidaAMano(null);
    setPreparado(null);

    /* PRIMERO SE RECORTA, DESPUÉS SE SALUDA. El arte que entra se prepara solo
     * —contorno, límites, recorte al rectángulo, JPG del sistema— y lo que se
     * enseña y se borda es ya el preparado. Saludar antes de recortar habría
     * enseñado los colores y la medida del arte con su margen, que no es el que
     * se va a bordar.
     *
     * Si no se puede preparar no se inventa un recorte: se sigue con el arte
     * como llegó y el estudio lo dirá. */
    void prepararElArte(arteSrc, posEstudio)
      .then((listo) => {
        if (!vivo) return;
        if (listo) {
          setPreparado(listo);
          artePropio.current = listo.png;
          onElegir("ARTE-CLIENTE", listo.png, true, arteAjustadoDe(listo));
        }
      })
      .finally(() => {
        if (vivo) setRecepcion(true);
      });

    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arteSrc]);
  /* El compilador es el camino normal; el estudio manual es la excepcion. */
  const [compilador, setCompilador] = useState(false);
  const archivo = useRef<HTMLInputElement | null>(null);

  useEffect(() => setRecientes(leerRecientes()), []);

  /* Camino 1: los logotipos que ya existen a nombre de este cliente.
   *
   * Lo único que se pregunta es si hay un nombre que buscar. Que el cliente
   * venga o no de la base del ERP no cambia el resultado —el emparejamiento es
   * por nombre exacto— y durante mucho tiempo sí cambió la pantalla: el mismo
   * cliente capturado como nuevo no veía sus propios logotipos. */
  useEffect(() => {
    if (!hayNombreParaBuscar(cliente)) {
      setSuyos(null);
      return;
    }
    let vivo = true;
    import("@/lib/logos-busqueda").then((m) => {
      if (vivo) setSuyos(m.logotiposANombreDe(cliente));
    });
    return () => {
      vivo = false;
    };
  }, [cliente]);

  useEffect(() => {
    if (q.trim().length < 2) {
      setFilas([]);
      return;
    }
    let vivo = true;
    setCargando(true);
    const id = setTimeout(() => {
      import("@/lib/logos-norte")
        .then((m) => vivo && setFilas(m.buscarLogos(q, 30)))
        .finally(() => vivo && setCargando(false));
    }, 170);
    return () => {
      vivo = false;
      clearTimeout(id);
    };
  }, [q]);

  function elegirCatalogo(clave: string, nombre: string) {
    setRecientes(guardarReciente(clave));
    onElegir(clave, nombre, false);
  }

  function desdeArchivo(f: File | undefined) {
    if (!f) return;
    const lector = new FileReader();
    lector.onload = () => {
      onElegir("ARTE-CLIENTE", String(lector.result), true);
    };
    lector.readAsDataURL(f);
  }

  if (el.logo) {
    const src = el.arteDelCliente
      ? el.logoNombre.startsWith("data:")
        ? el.logoNombre
        : ""
      : urlArteLogo(el.logo);
    return (
      <div>
        <div className="pop-in flex items-center gap-2.5 rounded-xl border border-success bg-success/10 px-3 py-2.5">
          {src ? (
            <img
              src={src}
              alt=""
              onError={(ev) => {
                (ev.currentTarget as HTMLImageElement).style.visibility = "hidden";
              }}
              className="size-11 shrink-0 rounded-xl border border-border bg-white object-contain p-0.5"
            />
          ) : (
            <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-white">
              <IconoImagen className="size-4 text-muted-foreground" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[11px] font-bold text-foreground">
              {el.arteDelCliente ? "Arte del cliente" : el.logo}
            </p>
            {/* UN RENGLÓN QUE DICE EN QUÉ VA, no tres datos sueltos. Los hilos
             * ya se leyeron y la digitalización ya se sabe: decirlo aquí evita
             * abrir el estudio solo para enterarse. */}
            <p className="truncate text-[11px] text-muted-foreground" data-testid="estado-logo">
              {el.arteDelCliente ? (
                <>
                  {mapaLeido
                    ? `${mapaLeido.areas.length} ${mapaLeido.areas.length === 1 ? "hilo" : "hilos"}`
                    : "leyendo los hilos…"}{" "}
                  · digitalización {formatoMXN(cargoDigitalizacionConIva(sucursalDelPedido))}
                </>
              ) : (
                nombreDeLogo(el.logo, el.logoNombre, "Sin descripción")
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onElegir("", "", false)}
            aria-label="Cambiar logotipo"
            className="press grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-card text-muted-foreground"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* UN SOLO BOTÓN. Eran tres, luego dos, y las tres pantallas hablaban
         * del mismo logotipo. Ahora hay una: dentro está la medida a mano, el
         * retoque del arte, el lugar, el bastidor y los hilos. */}
        {src && (
          <button
            type="button"
            onClick={() => setHilos(true)}
            data-testid="abrir-hilos"
            className="touch press cta-primario mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-primary-foreground"
          >
            <Sparkles className="size-4" />
            AJUSTAR LOGOTIPO
          </button>
        )}

        {!el.arteDelCliente && (
          <button
            type="button"
            onClick={() => setEstudio(true)}
            className="press mt-1.5 inline-flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-primary/50 bg-brand-50 py-2.5 text-[11px] font-bold text-primary"
          >
            <Wand2 className="size-3.5" />
            Ver por qué no se puede retocar
          </button>
        )}

        {recepcion && src && (
          <RecibimosTuLogo
            /* ESTE COMENTARIO DECIA LO CONTRARIO, Y SE QUEDO VIEJO.
             *
             * Decia que los colores se leen del arte como llego "porque el
             * preparado viene aplanado sobre blanco y comprimido en JPEG": el
             * blanco competia como un hilo mas y la compresion inventaba tonos
             * en los bordes. Era cierto y era buena razon.
             *
             * Dejo de serlo cuando el arte preparado paso a ser PNG con canal
             * alfa, fondo transparente y margen cero -que es como esta el arte
             * ya digitalizado del ERP, medido sobre 210 muestras-. Ya no hay
             * blanco que compita ni compresion que invente: el preparado es el
             * MEJOR material para leer color, porque es justo el logotipo y
             * nada mas. Leer del original es leer tambien el fondo que el
             * recorte acaba de quitar. */
            src={preparado?.png ?? arteComoLlego ?? src}
            /* Y el crudo aparte, para que el "así lo subió el cliente" sea de
             * verdad lo que subió: el recorte ya corrió antes de abrir esta
             * pantalla, así que sin esto el antes y el después eran el mismo
             * arte y AJUSTAR LOGOTIPO parecía no hacer nada. */
            crudo={arteComoLlego ?? src}
            onLeido={setMapaLeido}
            onConfirmar={(m) => {
              setMapaLeido(m);
              setRecepcion(false);
            }}
            onAjustarHilos={(m) => {
              setMapaLeido(m);
              setRecepcion(false);
              setHilos(true);
            }}
            onAjustarMedidas={() => {
              setRecepcion(false);
              setHilos(true);
            }}
            onCerrar={() => setRecepcion(false)}
          />
        )}

        {hilos && src && (
          <SobreLaPantalla>
            <div
              className="fixed inset-0 z-50 flex flex-col bg-background"
              data-testid="hilos-pantalla-completa"
            >
              <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
                <div className="min-w-0">
                  <h3 className="font-display text-base font-semibold text-foreground">
                    Ajuste del bordado
                  </h3>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {nombreDeLogo(el.logo, el.logoNombre, "Arte del cliente")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setHilos(false)}
                  className="touch press inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-xs font-bold text-foreground"
                >
                  <X className="size-4" />
                  Listo
                </button>
              </header>
              <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-10">
                <EstudioDeBordado
                  src={src}
                  srcOriginal={arteComoLlego}
                  /* La vista con puntada la calculo el pipeline al ajustar, asi
                   * que llega hecha y no hay que recalcularla por pantalla. */
                  srcBordado={preparado?.bordado ?? null}
                  modelo="PLCGCCFJ62"
                  tecnica={el.tipo}
                  lista={listaDelPedido}
                  anchoCm={anchoDelArte}
                  altoCm={altoDelArte}
                  /* Sin medida escrita a mano, el arte arranca encuadrado en
                   * el bastidor. En cuanto alguien fija una medida, manda esa. */
                  alMaximo={medidaAMano == null}
                  preparacion={preparado}
                  /* Para el renglón que se le mandaría al sistema: sucursal,
                   * agente y cliente del pedido, no valores de relleno. */
                  sucursal={encabezado.sucursal}
                  agente={encabezado.agente}
                  cliente={encabezado.clienteClave || encabezado.cliente}
                  posicion={posEstudio}
                  talla={tallaEstudio}
                  onPosicion={setPosEstudio}
                  onTalla={setTallaEstudio}
                  mapa={mapaLeido}
                  onMapa={setMapaLeido}
                  onMedida={(a, b) => setMedidaAMano({ ancho: a, alto: b })}
                  onArte={(d) => {
                    artePropio.current = d;
                    onElegir("ARTE-CLIENTE", d, true);
                  }}
                  onFinalizar={() => setHilos(false)}
                />
              </div>
            </div>
          </SobreLaPantalla>
        )}

        {compilador && src && (
          <SobreLaPantalla>
            <div className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-4">
              <div className="mx-auto w-full max-w-2xl rounded-2xl bg-background p-4 shadow-xl">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-display text-base font-semibold text-foreground">
                    Ajustar el logotipo
                  </h3>
                  <button
                    type="button"
                    onClick={() => setCompilador(false)}
                    aria-label="Cerrar"
                    /* BLANCO DE DEDO: 40 px, bajo el mínimo de 44 px. */
                    className="press grid size-11 place-items-center rounded-xl border border-border bg-card text-muted-foreground"
                  >
                    <X className="size-4" />
                  </button>
                </div>
                <AjustarLogotipo
                  src={src}
                  onUsar={(r) => {
                    /* Lo que se guarda en la partida es el JPG listo para el
                     * sistema, no el arte como llego. */
                    if (r.lista) onElegir("ARTE-CLIENTE", r.lista.png, true);
                    setCompilador(false);
                  }}
                  onAjustarAMano={() => {
                    setCompilador(false);
                    setEstudio(true);
                  }}
                />
              </div>
            </div>
          </SobreLaPantalla>
        )}

        {estudio && (
          <EstudioLogo
            src={src || urlArteLogo(el.logo)}
            nombre={el.arteDelCliente ? "Arte del cliente" : el.logo}
            cmDestino={cmDestino}
            onCerrar={() => setEstudio(false)}
            onAplicar={(dataUrl) => {
              onElegir("ARTE-CLIENTE", dataUrl, true);
              setEstudio(false);
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div>
      {/* Camino 1 · el mismo para todos: basta con que haya un nombre. */}
      {hayNombreParaBuscar(cliente) && (
        <div className="mb-2.5 rounded-xl border border-success/40 bg-success/8 px-3 py-2.5">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-success">
            <BadgeCheck className="size-3.5" />
            {suyos === null
              ? "Buscando sus logotipos…"
              : suyos.length > 0
                ? `${cliente} ya tiene ${suyos.length} logotipo${suyos.length > 1 ? "s" : ""} digitalizado${suyos.length > 1 ? "s" : ""}`
                : "Este cliente aún no tiene logotipos digitalizados"}
          </p>
          {suyos && suyos.length > 0 && (
            <ul
              /* La celda manda, no el número de columnas: con `grid-cols-3`,
               * al ensancharse el contenedor cada logotipo pasó de 180 px a
               * 260 y la reja se comió la pantalla. */
              className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-2"
            >
              {suyos.slice(0, 9).map((f) => (
                <li key={f[0]}>
                  <button
                    type="button"
                    onClick={() => elegirCatalogo(f[0], f[1])}
                    title={`${f[0]} · ${f[1]}`}
                    className="press w-full rounded-xl border border-border bg-card p-1 active:border-primary"
                  >
                    {f[3] ? (
                      <img
                        src={urlArteLogo(f[0])}
                        alt={f[1]}
                        loading="lazy"
                        onError={(ev) => {
                          (ev.currentTarget as HTMLImageElement).style.visibility = "hidden";
                        }}
                        className="aspect-square w-full rounded bg-white object-contain"
                      />
                    ) : (
                      <span className="grid aspect-square w-full place-items-center rounded bg-secondary">
                        <ImageOff className="size-3.5 text-muted-foreground" />
                      </span>
                    )}
                    <span className="mt-0.5 block truncate font-mono text-[11px] font-bold text-primary">
                      {f[0]}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {suyos && suyos.length === 0 && (
            <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
              Búscalo abajo o pídele su arte: se digitaliza una vez y queda guardado.
            </p>
          )}
        </div>
      )}

      {/* Camino 2 */}
      <label className="relative block">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="IMSS, PEMEX, TELCEL, clave…"
          className="w-full rounded-xl border border-input bg-card py-2.5 pr-3 pl-9 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
        />
      </label>

      {recientes.length > 0 && q.trim().length < 2 && (
        <div className="mt-2">
          <p className="mb-1.5 flex items-center gap-1 text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
            <History className="size-3" />
            Recientes en esta tablet
          </p>
          <div className="flex flex-wrap gap-1.5">
            {recientes.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => elegirCatalogo(c, "")}
                className="rounded-xl border border-border bg-card px-2 py-1.5 font-mono text-[11px] font-bold text-foreground"
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      )}

      {cargando && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" />
          Buscando…
        </p>
      )}

      {filas.length > 0 && (
        <ul className="mt-2 max-h-56 divide-y divide-border overflow-y-auto rounded-xl border border-border">
          {filas.map((f, iF) => (
            <li
              key={f[0]}
              className="stagger"
              style={{ ["--i" as string]: String(Math.min(iF, 8)) }}
            >
              <button
                type="button"
                onClick={() => elegirCatalogo(f[0], f[1])}
                className="press flex w-full items-center gap-2.5 px-2.5 py-2 text-left active:bg-brand-50"
              >
                {f[3] ? (
                  <img
                    src={urlArteLogo(f[0])}
                    alt=""
                    loading="lazy"
                    onError={(ev) => {
                      (ev.currentTarget as HTMLImageElement).style.visibility = "hidden";
                    }}
                    className="size-9 shrink-0 rounded border border-border bg-white object-contain p-0.5"
                  />
                ) : (
                  <span
                    title="Este logotipo aún no tiene arte publicado"
                    className="grid size-9 shrink-0 place-items-center rounded border border-dashed border-border bg-secondary"
                  >
                    <ImageOff className="size-3.5 text-muted-foreground" />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-[11px] font-bold text-primary">{f[0]}</span>
                  <span className="line-clamp-1 block text-[11px] font-semibold text-foreground">
                    {f[1] || "—"}
                  </span>
                  {f[2] && (
                    <span className="line-clamp-1 block text-[11px] text-muted-foreground">
                      {f[2]}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {q.trim().length >= 2 && !cargando && filas.length === 0 && (
        <p className="mt-2 text-xs text-muted-foreground">Sin resultados en el índice.</p>
      )}

      <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2">
        <button
          type="button"
          onClick={() => setQr(true)}
          className="inline-flex flex-col items-center gap-1 rounded-xl border-2 border-dashed border-primary/50 bg-brand-50 px-2 py-3 text-[11px] font-bold text-primary"
        >
          <Smartphone className="size-4" />
          Desde el celular
        </button>
        <button
          type="button"
          onClick={() => archivo.current?.click()}
          className="inline-flex flex-col items-center gap-1 rounded-xl border border-border bg-card px-2 py-3 text-[11px] font-bold text-foreground"
        >
          <Upload className="size-4" />
          Desde esta tablet
        </button>
      </div>
      <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
        Si el cliente trae su arte se cobran{" "}
        {formatoMXN(cargoDigitalizacionConIva(sucursalDelPedido))} de digitalización (IVA incluido),
        una sola vez por tamaño de logotipo, aunque el mismo logo vaya en varias prendas.
      </p>
      <input
        ref={archivo}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={(e) => desdeArchivo(e.target.files?.[0])}
      />

      {qr && (
        <SubirPorQR
          onCerrar={() => setQr(false)}
          onRecibido={(dataUrl) => {
            onElegir("ARTE-CLIENTE", dataUrl, true);
            setQr(false);
          }}
        />
      )}
    </div>
  );
}

function SubirPorQR({
  onCerrar,
  onRecibido,
}: {
  onCerrar: () => void;
  onRecibido: (dataUrl: string) => void;
}) {
  const [sesion] = useState(() => nuevaSesion());
  const [png, setPng] = useState<string | null>(null);
  const [url, setUrl] = useState("");

  useEffect(() => {
    const u = `${window.location.origin}/subir/${sesion}`;
    setUrl(u);
    QRCode.toDataURL(u, { width: 340, margin: 1, color: { dark: "#081d3e", light: "#ffffff" } })
      .then(setPng)
      .catch(() => setPng(null));
  }, [sesion]);

  useEffect(() => {
    let vivo = true;
    const id = setInterval(() => {
      consultarLogo({ data: { sesion } })
        .then((r) => {
          if (vivo && r.listo) {
            clearInterval(id);
            onRecibido(r.dataUrl);
          }
        })
        .catch(() => {
          /* red intermitente: se vuelve a preguntar en el siguiente ciclo */
        });
    }, 2000);
    return () => {
      vivo = false;
      clearInterval(id);
    };
  }, [sesion, onRecibido]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy/55 p-4 backdrop-blur-sm">
      <div className="animate-fade w-full max-w-sm rounded-2xl bg-card p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <h3 className="flex items-center gap-2 font-display text-base font-semibold text-foreground">
            <QrCode className="size-4 text-primary" />
            Sube tu logotipo
          </h3>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            /* BLANCO DE DEDO: 32 px, bajo el mínimo de 44 px, y sin la misma
             * respuesta al toque que el resto de los botones de cerrar. */
            className="press grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-card text-muted-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Pídele al cliente que apunte la cámara de su celular a este código.
        </p>

        <div className="mx-auto mt-4 grid size-52 place-items-center rounded-xl border border-border bg-white p-2">
          {png ? (
            <img src={png} alt={`Código para subir el logotipo: ${url}`} className="size-full" />
          ) : (
            <Loader2 className="size-6 animate-spin text-muted-foreground" />
          )}
        </div>

        <p className="mt-3 flex items-center justify-center gap-1.5 text-xs font-semibold text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" />
          Esperando la imagen…
        </p>
        <p className="mt-2 text-center text-[11px] leading-snug text-muted-foreground">
          El enlace vence en 10 minutos y solo sirve para este pedido. En cuanto suba la foto, el
          logotipo aparece solo en la prenda.
        </p>
      </div>
    </div>
  );
}

/* LA HERRAMIENTA DE TEXTO · el bordado que no es un logotipo.
 *
 * QUÉ ERA. Un campo de 24 caracteres, dos botones de fuente y una rueda de
 * color. Nada de eso tocaba al ERP: el texto se superponía sobre la foto con
 * un tamaño fijo, no se medía, no se validaba contra la posición, y —lo más
 * caro— se cobraba como si fuera un logotipo de imagen, porque el precio
 * pasaba por la matriz técnica × tamaño y el texto no vive ahí.
 *
 * QUÉ ES AHORA, con las reglas reales (ver `src/lib/texto-bordado.ts` para las
 * citas de cada una):
 *
 *   1. SE MIDE. El alto de letra en centímetros es el parámetro que maneja la
 *      máquina y el único que se elige; el ancho SIEMPRE se deriva del texto.
 *   2. SE VALIDA CONTRA LA POSICIÓN. El ancho resultante se compara con la
 *      medida máxima real de esa posición, y si no cabe se dice y se ofrece
 *      el ajuste —que REDUCE, nunca amplía, como manda el ERP—.
 *   3. SON HASTA TRES RENGLONES, porque el ERP imprime tres y no hay dónde
 *      poner un cuarto.
 *   4. EL HILO SALE DEL CATÁLOGO REAL IRIS, con su clave —que es la misma con
 *      la que se pide—, no de una rueda de color que no corresponde a ningún
 *      hilo que exista.
 *   5. EL PRECIO ES EL DEL ARTÍCULO DE TEXTO, LG006A o LG007A según la
 *      posición, y se enseña con su SKU para que se pueda rastrear.
 *
 * LO QUE SIGUE SIENDO ESTIMADO VA MARCADO. El ancho por carácter lo tabula el
 * ERP en `CatLetrasTamanios` y ese vaciado no ha llegado; mientras tanto la
 * medida sale de la tipografía de la vista previa y lo dice en pantalla. No se
 * afirma que un texto cabe: se afirma que no se encontró impedimento.
 */
function Texto({
  el,
  pos,
  lista,
  onCambiar,
}: {
  el: Eleccion;
  pos: PosicionPrevia;
  lista: Lista;
  onCambiar: (t: Eleccion["texto"]) => void;
}) {
  const t = el.texto;
  const [buscaHilo, setBuscaHilo] = useState("");

  const renglones = renglonesDeTexto(t.texto);
  const revision = revisarTexto({
    texto: t.texto,
    altoLetraCm: t.altoLetraCm,
    tipoLetra: t.tipoLetra ?? "",
    anchoDisponibleCm: pos.maxCm,
  });
  const cabe = altoQueEntra(renglones, t.altoLetraCm, pos.maxCm ?? 0, t.tipoLetra ?? "");
  const noCabe = pos.maxCm != null && cabe < t.altoLetraCm;

  const cuantos = cuantosTextosDe(pos.descripcion);
  const articulo = articuloDeTexto(cuantos);
  const precio = precioTexto(cuantos, lista);

  const hilo = t.hiloClave ? HILOS_DISPONIBLES.find((h) => h.clave === t.hiloClave) : undefined;
  const sugeridos = useMemo(() => {
    const q = buscaHilo.trim().toLowerCase();
    if (q === "") return [];
    return HILOS_DISPONIBLES.filter(
      (h) =>
        h.clave.toLowerCase().includes(q) ||
        h.nombre.toLowerCase().includes(q) ||
        h.alias.some((a) => a.includes(q)),
    ).slice(0, 6);
  }, [buscaHilo]);

  const largoDelMasLargo = Math.max(0, ...renglones.map((r) => r.length));

  return (
    <div>
      {/* EL CAMPO ES UN TEXTAREA Y NO UN INPUT porque el bordado de un uniforme
       * casi nunca es una sola línea: es el nombre y debajo el puesto. Con un
       * input, el segundo renglón no existía y la vendedora lo metía con un
       * guion en la misma línea, que es lo que después sale mal bordado. */}
      <textarea
        value={t.texto}
        rows={2}
        onChange={(e) => onCambiar({ ...t, texto: e.target.value })}
        placeholder={"Nombre\nPuesto"}
        aria-label="Texto que va bordado"
        className="w-full resize-none rounded-xl border border-input bg-card px-3 py-2.5 text-base leading-snug font-semibold outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
      />
      <p className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span>
          Enter para otro renglón · hasta {MAX_RENGLONES_TEXTO}
          {renglones.length > 0 &&
            ` · ${renglones.length} ${renglones.length === 1 ? "renglón" : "renglones"}`}
        </span>
        {/* Los 24 caracteres dejan de ser un candado y pasan a ser lo que
         * siempre fueron: el punto donde conviene avisar. El tope de verdad lo
         * decide la posición y la talla, y lo decide el ERP al guardar. */}
        {largoDelMasLargo > AVISA_PASANDO_CARACTERES && (
          <span className="font-semibold tabular-nums text-warning-foreground">
            {largoDelMasLargo} caracteres en un renglón
          </span>
        )}
      </p>

      {/* ── El alto de letra ─────────────────────────────────────────────── */}
      <p className="mt-3 mb-1.5 text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
        Alto de letra
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        {ALTOS_DE_LETRA.map((cm) => (
          <button
            key={cm}
            type="button"
            onClick={() => onCambiar({ ...t, altoLetraCm: cm })}
            className={`press min-h-11 rounded-xl border px-3 text-[13px] font-bold tabular-nums ${
              Math.abs(t.altoLetraCm - cm) < 0.001
                ? "border-primary bg-brand-50 text-primary"
                : "border-border bg-card text-muted-foreground"
            }`}
          >
            {cm} cm
          </button>
        ))}
        <label className="flex items-center gap-1.5">
          <span className="sr-only">Alto de letra exacto en centímetros</span>
          <input
            type="number"
            inputMode="decimal"
            step={0.1}
            min={ALTO_LETRA_MIN}
            max={ALTO_LETRA_MAX}
            value={t.altoLetraCm}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v))
                onCambiar({
                  ...t,
                  altoLetraCm: Math.min(ALTO_LETRA_MAX, Math.max(ALTO_LETRA_MIN, v)),
                });
            }}
            aria-label="Alto de letra exacto en centímetros"
            className="h-11 w-20 rounded-xl border border-border bg-card px-2 text-center text-sm font-bold tabular-nums outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
          />
          <span className="text-[11px] text-muted-foreground">cm</span>
        </label>
      </div>

      {/* LA MEDIDA, EN VIVO. Es el dato que el flujo nunca dio: cuánto va a
       * medir el bordado y cuánto cabe ahí. */}
      {renglones.length > 0 && (
        <p className="mt-2 text-[11px] leading-snug text-foreground">
          <span className="font-bold tabular-nums">
            {revision.medida.anchoCm.toFixed(1)} × {revision.medida.altoCm.toFixed(1)} cm
          </span>
          {pos.maxCm != null && (
            <span className="text-muted-foreground">
              {" "}
              · en {enMostrador(pos.nombre).toLowerCase()} caben {pos.maxCm} cm
            </span>
          )}
        </p>
      )}

      {/* EL AJUSTE QUE SOLO REDUCE. Regla del ERP: un arte que se pasa se baja;
       * nunca se amplía para que llene bonito. */}
      {noCabe && (
        <button
          type="button"
          onClick={() => onCambiar({ ...t, altoLetraCm: cabe })}
          className="press mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-primary bg-brand-50 px-3 text-xs font-bold text-primary"
        >
          <Maximize2 className="size-3.5" />
          Bajar la letra a {cabe.toFixed(2)} cm para que quepa
        </button>
      )}

      {/* ── El hilo ──────────────────────────────────────────────────────── */}
      <p className="mt-3 mb-1.5 text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
        Hilo
      </p>
      {hilo ? (
        <div className="flex items-center gap-2 rounded-xl border border-primary bg-brand-50 px-3 py-2">
          <span className="font-mono text-[11px] font-bold tabular-nums text-primary">
            {hilo.clave}
          </span>
          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">
            {hilo.nombre}
          </span>
          <button
            type="button"
            onClick={() => onCambiar({ ...t, hiloClave: null })}
            aria-label="Cambiar el hilo"
            className="press grid size-9 shrink-0 place-items-center rounded-xl text-muted-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              value={buscaHilo}
              onChange={(e) => setBuscaHilo(e.target.value)}
              placeholder="Busca por clave o color: 1018, rojo, navy…"
              aria-label="Buscar el hilo en el catálogo"
              className="h-11 w-full rounded-xl border border-input bg-card pr-3 pl-8 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-ring/20"
            />
          </div>
          {sugeridos.length > 0 && (
            <ul className="mt-1.5 divide-y divide-border overflow-hidden rounded-xl border border-border">
              {sugeridos.map((h) => (
                <li key={h.clave}>
                  <button
                    type="button"
                    onClick={() => {
                      onCambiar({ ...t, hiloClave: h.clave });
                      setBuscaHilo("");
                    }}
                    className="press flex min-h-11 w-full items-center gap-2 bg-card px-3 text-left"
                  >
                    <span className="font-mono text-[11px] font-bold tabular-nums text-primary">
                      {h.clave}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-xs text-foreground">
                      {h.nombre}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{AVISO_BUSQUEDA}</p>
      {/* EL HILO ELEGIDO NO PINTA LA PREVIA, Y SE DICE. La carta IRIS trae la
       * clave y el Pantone de cada hilo, no su valor de color, y del Pantone no
       * se deriva el RGB (`datos-reales/negocio/colores-hilo.json`). Así que el
       * texto se sigue dibujando en el color de marca: la clave que viaja al
       * taller es la real, el color de la pantalla es solo para leerlo. */}
      {hilo && !hilo.rgb && (
        <p className="mt-1 text-[11px] leading-snug text-warning-foreground">
          La carta IRIS no trae el valor de color de {hilo.clave}, así que la vista previa no puede
          pintarlo: el texto se dibuja en el color de marca. Lo que se pide al taller es la clave.
        </p>
      )}

      {/* ── Cómo se ve en la previa ──────────────────────────────────────── */}
      <p className="mt-3 mb-1.5 text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
        Letra de la vista previa
      </p>
      <div className="flex gap-1.5">
        {FUENTES_TEXTO.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => onCambiar({ ...t, fuente: f })}
            className={`press min-h-11 flex-1 rounded-xl border text-xs font-bold ${
              t.fuente === f
                ? "border-primary bg-brand-50 text-primary"
                : "border-border bg-card text-muted-foreground"
            }`}
            style={f === "Cursiva" ? { fontFamily: "cursive" } : undefined}
          >
            {f}
          </button>
        ))}
      </div>

      {/* ── El precio, con su artículo ───────────────────────────────────── */}
      <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-t border-border pt-2.5 text-xs">
        <span className="font-bold tabular-nums text-foreground">
          {precio != null ? formatoMXN(precio) : "sin precio en esta lista"}
        </span>
        <span className="font-mono text-[11px] text-muted-foreground">{articulo.sku}</span>
        <span className="text-[11px] text-muted-foreground">{articulo.descripcion}</span>
      </p>
      {precio == null && (
        <p className="mt-1 text-[11px] leading-snug text-warning-foreground">
          El artículo de texto no cotiza en la lista {lista}. No se cobra en cero: hay que
          confirmarlo con tu asesor antes de cerrar.
        </p>
      )}

      {/* ── Lo que hay que corregir y lo que no se puede afirmar ─────────── */}
      {revision.problemas.length > 0 && (
        <ul className="mt-2 space-y-1 rounded-xl border border-warning bg-warning/10 px-2.5 py-2">
          {revision.problemas.map((m) => (
            <li key={m} className="text-[11px] leading-snug text-warning-foreground">
              {m}
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
        {revision.medida.porQueEstimada} {MOTIVO_SIN_ALTO_MINIMO}
      </p>
      <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
        Las dos letras de arriba son las de la vista previa, no las de la máquina: el catálogo de
        tipos de letra del ERP todavía no llega, así que el bordado se pide con el tipo de letra que
        confirme Bordados.
      </p>
    </div>
  );
}

/** Un bloque del estudio: número, título y por qué existe.
 *
 * El estudio tenía tres cosas distintas apiladas sin jerarquía y se leía como
 * un muro. Numerarlas y decir para qué sirve cada una es la diferencia entre
 * una pantalla que se recorre y una que se entiende. */
function Paso({
  titulo,
  ayuda,
  children,
}: {
  titulo: string;
  ayuda: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-5 first:mt-3 rounded-2xl border border-border bg-card p-4">
      <h3 className="font-display text-base font-semibold text-foreground">{titulo}</h3>
      <p className="mt-0.5 mb-3 text-xs text-muted-foreground">{ayuda}</p>
      {children}
    </section>
  );
}
