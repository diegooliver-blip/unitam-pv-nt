import { useEffect, useRef, type PointerEvent as EventoDePuntero } from "react";
import { Crosshair } from "lucide-react";
import { BordadoCompuesto } from "@/components/flujo/paso3/BordadoCompuesto";
import { posicionesParaDibujar } from "@/lib/calibracion-de-dibujo";
import { modeloDeLaFoto } from "@/lib/calibracion-por-modelo";
import { encuadreEnVista } from "@/lib/bordado";
import { vistaDeLaPosicion, type VistaDeLaPrenda } from "@/lib/mapa-de-posiciones";
import type { Eleccion } from "@/lib/pedido-erp";
import {
  descartarBorrador,
  guardarBorrador,
  hayBorrador,
  modeloAjustado,
  moverEnBorrador,
  restablecerModelo,
} from "@/lib/calibracion/ajustes-en-vivo";
import { useVersionDeAjustes } from "@/lib/calibracion/use-ajustes-en-vivo";
import { haySesion, usuarioDeLaSesion } from "@/lib/erp/identidad";

/* «RECALIBRAR» POR PRENDA, EN LA HOJA DEL PEDIDO (Diego, 2026-12-16: «a las camisas les puso
 * bien el logo pero a la chamarra no. Me gustaría que hubiera un botón en la chamarra para
 * recalibrar específicamente esa prenda»).
 *
 * Cada logotipo o texto puesto en ESTA prenda se arrastra con el dedo sobre su foto, vista por
 * vista. Lo corregido se guarda por modelo × vista × clave en este equipo
 * (`calibracion/ajustes-en-vivo.ts`) y lo hereda toda previsualización de ese modelo.
 *
 * SÓLO MUEVE EL DIBUJO: la clave de posición, la medida, el precio y lo que viaja al NT no se
 * tocan (el ajuste no entra al pedido), así que la firma tampoco se cae.
 *
 * SIN RECÁLCULO AUTOMÁTICO: el punto de fábrica ya sale de la silueta de esta misma foto
 * (`silueta-prenda.ts` + `traducir-nt-a-foto.ts`, fuera de línea, con los dibujos del NT que no
 * viajan al navegador). Volver a correrlo aquí daría el mismo punto; lo que falta es el ojo de
 * quien ve la prenda, y eso es el arrastre. */

const ORDEN: readonly VistaDeLaPrenda[] = [
  "Frente",
  "Espalda",
  "Lateral derecho",
  "Lateral izquierdo",
];
/** Zona táctil mínima alrededor de cada bordado (px). */
const TOQUE_MINIMO = 48;

type Renglon = { elecciones: Record<string, Eleccion>; sku: string };
type Foto = { principal: string; vistas: ReadonlyArray<readonly [string, string]> };

/** El modelo de la foto y las vistas donde esta prenda lleva algo dibujado. */
function loQueSeRecalibra(renglon: Renglon) {
  const modelo = modeloDeLaFoto(renglon.sku);
  const puestas = posicionesParaDibujar(renglon.elecciones, renglon.sku);
  const vistas = ORDEN.filter((v) => puestas.some((p) => vistaDeLaPosicion(p) === v));
  return { modelo, vistas };
}

export function BotonRecalibrar({
  partida,
  renglon,
  onClick,
}: {
  partida: string;
  renglon: Renglon;
  onClick: () => void;
}) {
  useVersionDeAjustes();
  const { modelo, vistas } = loQueSeRecalibra(renglon);
  if (!modelo || vistas.length === 0) return null;
  return (
    <>
      <button
        type="button"
        className="recalibrar-boton press"
        data-testid="recalibrar-prenda"
        data-partida={partida}
        onClick={onClick}
      >
        <Crosshair aria-hidden className="size-4" />
        Recalibrar
      </button>
      {modeloAjustado(modelo) && (
        <span className="recalibrar-marca" data-testid="vista-previa-ajustada">
          Vista previa ajustada en este equipo
        </span>
      )}
    </>
  );
}

export function RecalibrarPrenda({
  partida,
  foto,
  renglon,
  onCerrar,
}: {
  partida: string;
  foto: Foto;
  renglon: Renglon;
  onCerrar: () => void;
}) {
  useVersionDeAjustes();
  const { modelo, vistas } = loQueSeRecalibra(renglon);
  /* Salir sin «Listo» (otra prenda, otra pantalla) es cancelar. */
  useEffect(() => () => descartarBorrador(), []);
  if (!modelo) return null;
  const hayAlgoQueRestablecer = modeloAjustado(modelo) || hayBorrador();
  return (
    <section
      className="recalibrar"
      data-testid="recalibrar-panel"
      data-partida={partida}
      aria-label={`Recalibrar la vista previa del modelo ${modelo}`}
    >
      <p className="recalibrar__titulo">Recalibrar la vista previa · {modelo}</p>
      <p className="recalibrar__nota" data-testid="recalibrar-nota">
        Sólo mueve la vista previa; la posición del pedido no cambia.
      </p>
      <p className="recalibrar__ayuda">
        Arrastra cada logotipo o texto a su lugar. El texto pegado a un logotipo se mueve con él.
      </p>
      <div className="recalibrar__vistas">
        {vistas.map((vista) => (
          <figure key={vista} className="recalibrar__vista">
            <figcaption>{vista}</figcaption>
            <Lienzo foto={foto} vista={vista} renglon={renglon} modelo={modelo} />
          </figure>
        ))}
      </div>
      <div className="recalibrar__acciones">
        <button
          type="button"
          className="recalibrar__listo press"
          data-testid="recalibrar-listo"
          onClick={() => {
            guardarBorrador({
              fecha: new Date().toISOString(),
              usuario: haySesion() ? usuarioDeLaSesion() : null,
            });
            onCerrar();
          }}
        >
          Listo
        </button>
        <button
          type="button"
          className="recalibrar__otro press"
          data-testid="recalibrar-restablecer"
          disabled={!hayAlgoQueRestablecer}
          title="Vuelve a la calibración de fábrica de este modelo"
          onClick={() => {
            restablecerModelo(modelo);
            onCerrar();
          }}
        >
          Restablecer
        </button>
        <button
          type="button"
          className="recalibrar__otro press"
          data-testid="recalibrar-cancelar"
          onClick={() => {
            descartarBorrador();
            onCerrar();
          }}
        >
          Cancelar
        </button>
      </div>
    </section>
  );
}

type Arrastre = {
  puntero: number;
  el: HTMLElement;
  clave: string;
  x0: number;
  y0: number;
  dx: number;
  dy: number;
  /** La caja de coordenadas (% de los bordados), medida UNA vez al agarrar. */
  ancho: number;
  alto: number;
  cuadro: number;
};

/** Una vista de la prenda con sus bordados arrastrables. El dedo mueve el bordado con la
 *  propiedad `translate` en un `requestAnimationFrame` (un cuadro por frame, sin re-render); al
 *  soltar, el desplazamiento se vuelve punto en % y entra al borrador. */
function Lienzo({
  foto,
  vista,
  renglon,
  modelo,
}: {
  foto: Foto;
  vista: VistaDeLaPrenda;
  renglon: Renglon;
  modelo: string;
}) {
  const arrastre = useRef<Arrastre | null>(null);

  const soltar = (guardar: boolean) => {
    const a = arrastre.current;
    if (!a) return;
    arrastre.current = null;
    if (a.cuadro) cancelAnimationFrame(a.cuadro);
    a.el.style.translate = "";
    delete a.el.dataset["arrastrando"];
    if (!guardar || a.ancho <= 0 || a.alto <= 0) return;
    const dxPct = (a.dx / a.ancho) * 100;
    const dyPct = (a.dy / a.alto) * 100;
    if (Math.abs(dxPct) < 0.1 && Math.abs(dyPct) < 0.1) return;
    const pos = posicionesParaDibujar(renglon.elecciones, renglon.sku).find(
      (p) => p.clave === a.clave && vistaDeLaPosicion(p) === vista,
    );
    if (!pos) return;
    const enc = encuadreEnVista(pos, vista);
    const ahora = { xPct: enc.xPct, yPct: enc.yPct };
    moverEnBorrador({
      modelo,
      vista,
      clave: a.clave,
      xPct: ahora.xPct + dxPct,
      yPct: ahora.yPct + dyPct,
      deFabrica: (pos as { deFabrica?: { xPct: number; yPct: number } }).deFabrica ?? ahora,
    });
  };

  const agarrar = (e: EventoDePuntero<HTMLDivElement>) => {
    if (arrastre.current || (e.pointerType === "mouse" && e.button !== 0)) return;
    /* El bordado bajo el dedo, con zona táctil de 48 px aunque se vea más chico. El texto
     * anclado a su logotipo no se agarra: lo coloca la escena junto a él. */
    let mejor: { el: HTMLElement; d: number } | null = null;
    e.currentTarget
      .querySelectorAll<HTMLElement>("[data-clave]:not([data-anclado])")
      .forEach((el) => {
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const mx = Math.max(r.width, TOQUE_MINIMO) / 2;
        const my = Math.max(r.height, TOQUE_MINIMO) / 2;
        if (Math.abs(e.clientX - cx) > mx || Math.abs(e.clientY - cy) > my) return;
        const d = Math.hypot(e.clientX - cx, e.clientY - cy);
        if (!mejor || d < mejor.d) mejor = { el, d };
      });
    const el = (mejor as { el: HTMLElement } | null)?.el;
    const caja = el?.parentElement?.getBoundingClientRect();
    if (!el || !caja) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    el.dataset["arrastrando"] = "si";
    arrastre.current = {
      puntero: e.pointerId,
      el,
      clave: el.dataset["clave"] ?? "",
      x0: e.clientX,
      y0: e.clientY,
      dx: 0,
      dy: 0,
      ancho: caja.width,
      alto: caja.height,
      cuadro: 0,
    };
  };

  const mover = (e: EventoDePuntero<HTMLDivElement>) => {
    const a = arrastre.current;
    if (!a || e.pointerId !== a.puntero) return;
    a.dx = e.clientX - a.x0;
    a.dy = e.clientY - a.y0;
    if (a.cuadro) return;
    a.cuadro = requestAnimationFrame(() => {
      a.cuadro = 0;
      if (arrastre.current === a) a.el.style.translate = `${a.dx}px ${a.dy}px`;
    });
  };

  return (
    <div
      className="recalibrar-lienzo"
      data-testid="recalibrar-lienzo"
      data-vista={vista}
      onPointerDown={agarrar}
      onPointerMove={mover}
      onPointerUp={(e) => {
        if (arrastre.current?.puntero !== e.pointerId) return;
        /* El último movimiento cuenta aunque su cuadro no haya pintado. */
        arrastre.current.dx = e.clientX - arrastre.current.x0;
        arrastre.current.dy = e.clientY - arrastre.current.y0;
        soltar(true);
      }}
      onPointerCancel={() => soltar(false)}
    >
      <BordadoCompuesto foto={foto} vista={vista} renglon={renglon} completa avisos={false} />
    </div>
  );
}
