import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { X, ZoomIn, RotateCcw } from "lucide-react";
import {
  NOMBRE_TEJIDO,
  telaInicialDeLaPrenda,
  tejidosConColores,
  telasDelProbador,
  type TelaConDetalle,
} from "@/lib/probador-telas/catalogo";
import type { EscenaDelProbador, MapasDelBordado, Tejido } from "@/lib/probador-telas/tipos";
import { deltaE00, rgbDeHex } from "@/lib/probador-telas/color";
import "./probador-de-telas.css";

/* PROBADOR DE TELAS (Diego, 2026-11-06). El cliente ve SU logotipo bordado
 * sobre otras telas reales de UNITAM. Es una VISTA: no cambia el pedido, el
 * precio ni lo que viaja al NT. El render (WebGL2) y los mapas del bordado se
 * cargan con import dinámico: su código sólo baja cuando se abre esta ventana. */

/** Medida que se usa cuando la hoja no trae la del logotipo. Sólo escala la
 *  puntada en la vista; no viaja a ningún lado. */
export const ANCHO_POR_OMISION_CM = 9;

const LUZ_INICIAL = { azimut: -Math.PI / 4, elevacion: Math.PI / 4 };
const ZOOM_DE_CERCA = 6;
const ZOOM_MAX = 12;

type Probador = {
  soportado: boolean;
  dibujar(e: EscenaDelProbador): void;
  cargarMapas(m: MapasDelBordado): void;
  destruir(): void;
};

/** El hilo cuyo bloque cubre más píxeles (región i → hilos[i-1]). */
function hiloQueMasCubre(m: MapasDelBordado): string | null {
  const cuenta = new Map<number, number>();
  for (const r of m.region) if (r) cuenta.set(r, (cuenta.get(r) ?? 0) + 1);
  const [mayor] = [...cuenta.entries()].sort((a, b) => b[1] - a[1])[0] ?? [0];
  return m.hilos[mayor - 1]?.hex ?? null;
}

async function leerImagen(src: string, ladoMax = 1024) {
  const img = new Image();
  img.decoding = "async";
  img.src = src;
  await img.decode();
  /* MARGEN TRANSPARENTE (2026-11-06): el arte del pedido llega recortado al
   * ras. Sin aire, el render estira la última fila del mapa al muestrear la
   * sombra y el relieve borrosos, y pinta rayas y un marco sobre la tela. */
  const ladoArte = Math.max(img.naturalWidth, img.naturalHeight);
  const k = Math.min(1, (ladoMax * (1 - 2 * MARGEN)) / ladoArte);
  const dibujoAncho = Math.max(1, Math.round(img.naturalWidth * k));
  const dibujoAlto = Math.max(1, Math.round(img.naturalHeight * k));
  const aire = Math.max(16, Math.round(Math.max(dibujoAncho, dibujoAlto) * MARGEN));
  const ancho = dibujoAncho + 2 * aire;
  const alto = dibujoAlto + 2 * aire;
  const c = document.createElement("canvas");
  c.width = ancho;
  c.height = alto;
  const g = c.getContext("2d");
  if (!g) throw new Error("sin 2d");
  g.drawImage(img, aire, aire, dibujoAncho, dibujoAlto);
  return {
    ancho,
    alto,
    rgba: g.getImageData(0, 0, ancho, alto).data,
    /* Cuánto crece la medida con el aire (la escala en cm no cambia). */
    factorAncho: ancho / dibujoAncho,
    factorAlto: alto / dibujoAlto,
    dibujoAncho,
    dibujoAlto,
  };
}

/** Aire alrededor del arte, como fracción del lado mayor. */
const MARGEN = 0.08;

export function ProbadorDeTelas({
  arteSrc,
  nombre,
  anchoCm,
  altoCm,
  skuPrenda,
  onCerrar,
}: {
  arteSrc: string;
  nombre: string;
  anchoCm: number | null;
  altoCm: number | null;
  /** SKU de la prenda donde va el logotipo: su tela abre primero. */
  skuPrenda?: string | null;
  onCerrar: () => void;
}) {
  const telas = useMemo(() => telasDelProbador(), []);
  const tejidos = useMemo(() => tejidosConColores(), []);
  const inicial = useMemo(() => telaInicialDeLaPrenda(skuPrenda), [skuPrenda]);
  const deLaPrenda = inicial?.tela ?? null;
  /* Hex del hilo que más área cubre: sirve para avisar si casi no contrasta. */
  const [hiloDominante, setHiloDominante] = useState<string | null>(null);
  const [tela, setTela] = useState<TelaConDetalle | null>(deLaPrenda ?? telas[0] ?? null);
  const [tejido, setTejido] = useState<Tejido | null>(tela?.tejido ?? null);
  const [luz, setLuz] = useState(LUZ_INICIAL);
  const [zoom, setZoom] = useState(1);
  const [centro, setCentro] = useState({ x: 0.5, y: 0.5 });
  const [estado, setEstado] = useState<"cargando" | "listo" | "sin-webgl" | "error">("cargando");

  const lienzo = useRef<HTMLCanvasElement>(null);
  const probador = useRef<Probador | null>(null);
  const mapas = useRef<MapasDelBordado | null>(null);
  const cerrar = useRef<HTMLButtonElement>(null);
  const punteros = useRef(new Map<number, { x: number; y: number }>());
  const pellizco = useRef<number | null>(null);

  /* Esc cierra; el foco entra a la ventana. */
  useEffect(() => {
    cerrar.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCerrar();
      }
    };
    document.addEventListener("keydown", tecla, true);
    return () => document.removeEventListener("keydown", tecla, true);
  }, [onCerrar]);

  /* Carga perezosa de los mapas y el render. */
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const [{ mapasDelBordado }, { crearProbador }, img] = await Promise.all([
          import("@/lib/probador-telas/mapas"),
          import("@/lib/probador-telas/render"),
          leerImagen(arteSrc),
        ]);
        if (!vivo || !lienzo.current) return;
        const ancho = anchoCm ?? ANCHO_POR_OMISION_CM;
        const alto = altoCm ?? (ancho * img.dibujoAlto) / img.dibujoAncho;
        const m = mapasDelBordado(img, {
          anchoCm: ancho * img.factorAncho,
          altoCm: alto * img.factorAlto,
        });
        setHiloDominante(hiloQueMasCubre(m));
        const p = crearProbador(lienzo.current);
        if (!p.soportado) {
          p.destruir();
          setEstado("sin-webgl");
          return;
        }
        p.cargarMapas(m);
        /* Diagnóstico para las pruebas: qué arte y qué escala recibió. */
        const raiz = lienzo.current.closest<HTMLElement>("[data-testid=probador-de-telas]");
        if (raiz) {
          const n = [0, 0, 0, 0];
          for (const t of m.tipo) n[t] = (n[t] ?? 0) + 1;
          raiz.dataset["medida"] = `${ancho.toFixed(2)}x${alto.toFixed(2)}`;
          raiz.dataset["arte"] = `${img.ancho}x${img.alto}`;
          raiz.dataset["hilos"] = String(new Set(m.hilos.map((h) => h.hex)).size);
          raiz.dataset["puntadas"] = n.join(",");
        }
        probador.current = p;
        mapas.current = m;
        setEstado("listo");
      } catch {
        if (vivo) setEstado("error");
      }
    })();
    return () => {
      vivo = false;
      probador.current?.destruir();
      probador.current = null;
    };
  }, [arteSrc, anchoCm, altoCm]);

  /* Un cuadro por cambio de escena. */
  useEffect(() => {
    if (estado !== "listo" || !probador.current || !mapas.current || !tela) return;
    const id = requestAnimationFrame(() =>
      probador.current?.dibujar({
        mapas: mapas.current!,
        tela: { tejido: tela.tejido, colorHex: tela.colorHex },
        luz,
        zoom,
        centro,
      }),
    );
    return () => cancelAnimationFrame(id);
  }, [estado, tela, luz, zoom, centro]);

  const volver = useCallback(() => {
    setZoom(1);
    setCentro({ x: 0.5, y: 0.5 });
    setLuz(LUZ_INICIAL);
  }, []);

  const elegirTejido = (t: Tejido) => {
    setTejido(t);
    const primera =
      (t === deLaPrenda?.tejido ? deLaPrenda : null) ?? telas.find((x) => x.tejido === t);
    if (primera) setTela(primera);
  };

  /* Arrastrar mueve la luz; dos dedos acercan. */
  const alBajar = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pellizco.current = null;
  };
  const alMover = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const antes = punteros.current.get(e.pointerId);
    if (!antes) return;
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (punteros.current.size >= 2) {
      const [a, b] = [...punteros.current.values()] as [
        { x: number; y: number },
        { x: number; y: number },
      ];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pellizco.current)
        setZoom((z) => Math.min(ZOOM_MAX, Math.max(1, (z * d) / pellizco.current!)));
      pellizco.current = d;
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    const dx = (e.clientX - antes.x) / r.width;
    const dy = (e.clientY - antes.y) / r.height;
    setLuz((l) => ({
      azimut: l.azimut + dx * Math.PI * 2,
      elevacion: Math.min(Math.PI / 2 - 0.05, Math.max(0.1, l.elevacion - dy * Math.PI)),
    }));
  };
  const alSoltar = (e: React.PointerEvent<HTMLCanvasElement>) => {
    punteros.current.delete(e.pointerId);
    if (punteros.current.size < 2) pellizco.current = null;
  };
  const alRodar = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    setZoom((z) => {
      const nz = Math.min(ZOOM_MAX, Math.max(1, z * Math.exp(-e.deltaY * 0.0015)));
      if (nz > z) setCentro((c) => ({ x: c.x + (x - 0.5) / z / 4, y: c.y + (y - 0.5) / z / 4 }));
      if (nz === 1) setCentro({ x: 0.5, y: 0.5 });
      return nz;
    });
  };

  const colores = telas.filter((t) => t.tejido === tejido);

  return (
    <div
      className="probador"
      role="dialog"
      aria-modal="true"
      aria-label={`Probador de telas · ${nombre}`}
      onClick={onCerrar}
      data-testid="probador-de-telas"
    >
      <div className="probador__caja" onClick={(e) => e.stopPropagation()}>
        <div className="probador__escena">
          {estado === "cargando" && (
            <div
              className="probador__esqueleto"
              aria-busy="true"
              aria-label="Preparando la vista"
            />
          )}
          {(estado === "sin-webgl" || estado === "error") && (
            <div className="probador__plano" style={{ background: tela?.colorHex }}>
              <img src={arteSrc} alt={`Logotipo ${nombre} sobre ${tela?.nombre ?? "la tela"}`} />
              <p role="status">
                {estado === "sin-webgl"
                  ? "Este equipo no puede dibujar la vista en relieve; te enseñamos tu logotipo sobre el color de la tela."
                  : "No se pudo preparar la vista en relieve; te enseñamos tu logotipo sobre el color de la tela."}
              </p>
            </div>
          )}
          <canvas
            ref={lienzo}
            className="probador__lienzo"
            hidden={estado !== "listo" && estado !== "cargando"}
            role="img"
            aria-label={`Tu logotipo ${nombre} bordado sobre ${tela?.nombre ?? "la tela"}. Arrastra para mover la luz; pellizca o usa la rueda para acercar; doble toque para volver.`}
            onPointerDown={alBajar}
            onPointerMove={alMover}
            onPointerUp={alSoltar}
            onPointerCancel={alSoltar}
            onWheel={alRodar}
            onDoubleClick={volver}
          />
          <p className="probador__leyenda">Vista ilustrativa del bordado; no cambia tu pedido</p>
        </div>

        <aside className="probador__panel">
          <div className="probador__cabeza">
            <div>
              <span>Verlo en otras telas</span>
              <h5>{nombre}</h5>
            </div>
            <button
              ref={cerrar}
              type="button"
              className="press"
              onClick={onCerrar}
              aria-label="Cerrar"
            >
              <X aria-hidden className="size-5" />
            </button>
          </div>

          <div role="radiogroup" aria-label="Tejido" className="probador__tejidos">
            {tejidos.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={t === tejido}
                className="probador__chip press"
                onClick={() => elegirTejido(t)}
              >
                {NOMBRE_TEJIDO[t]}
              </button>
            ))}
          </div>

          <div role="radiogroup" aria-label="Color de la tela" className="probador__colores">
            {colores.map((t) => (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={t.id === tela?.id}
                aria-label={t.nombre}
                title={t.nombre}
                className="probador__muestra press"
                style={{ background: t.colorHex }}
                onClick={() => setTela(t)}
              />
            ))}
          </div>
          <p className="probador__tela" aria-live="polite">
            {tela && tela.id === deLaPrenda?.id
              ? inicial?.como === "exacta"
                ? `${NOMBRE_TEJIDO[tela.tejido]} · el color de tu prenda`
                : `${tela.nombre} · la más parecida a tu prenda`
              : tela?.nombre}
          </p>
          {tela &&
            hiloDominante &&
            deltaE00(rgbDeHex(hiloDominante), rgbDeHex(tela.colorHex)) < 15 && (
              <p className="probador__aviso" role="note" data-testid="probador-poco-contraste">
                Tu logotipo casi no contrasta con esta tela
              </p>
            )}

          <div className="probador__acciones">
            <button
              type="button"
              className="press"
              disabled={estado !== "listo"}
              onClick={() => setZoom(ZOOM_DE_CERCA)}
            >
              <ZoomIn aria-hidden className="size-4" /> Ver de cerca
            </button>
            <button type="button" className="press" disabled={estado !== "listo"} onClick={volver}>
              <RotateCcw aria-hidden className="size-4" /> Volver
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
