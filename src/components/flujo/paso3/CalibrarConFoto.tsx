import { useEffect, useRef, useState } from "react";
import type React from "react";
import { ScanLine } from "lucide-react";
import "@/components/flujo/cierre/recalibrar-prenda.css";
import { RecalibrarPrenda } from "@/components/flujo/cierre/RecalibrarPrenda";
import { posicionesParaDibujar } from "@/lib/calibracion-de-dibujo";
import { modeloDeLaFoto } from "@/lib/calibracion-por-modelo";
import { encuadreEnVista } from "@/lib/bordado";
import { vistaDeLaPosicion } from "@/lib/mapa-de-posiciones";
import type { Eleccion } from "@/lib/pedido-erp";
import {
  ajusteGuardado,
  descartarBorrador,
  guardarBorrador,
  moverEnBorrador,
  restaurarAjustes,
  type AjusteDeCalibracion,
} from "@/lib/calibracion/ajustes-en-vivo";
import {
  analizarFoto,
  recalibrarPunto,
  rolDeZona,
  type Recalibrado,
  type VistaCalibrable,
} from "@/lib/calibracion/calibrar-con-foto";
import { haySesion, usuarioDeLaSesion } from "@/lib/erp/identidad";

/* «CALIBRAR» EN EL ESTUDIO (Diego, 2026-12-28, comentario 13). Analiza la foto de ESTA vista de
 * ESTE modelo (silueta → cuello, hombros, axilas, mangas, eje) y reubica cada logotipo/texto
 * puesto en ella (`calibrar-con-foto.ts`). Lo propuesto entra al borrador de los ajustes en vivo
 * —la previa del estudio ya lo enseña— y se ve antes/después sobre la foto. «Aplicar» lo guarda
 * con la MISMA llave que «Recalibrar» (modelo × vista × clave, `unitam:calibracion-ajustes`);
 * «Ajustar a mano» abre el arrastre de siempre encima; «Deshacer» deja todo como estaba.
 * Sólo mueve el dibujo: clave, medida, precio y lo que viaja al NT no cambian. */

type Renglon = { elecciones: Record<string, Eleccion>; sku: string };
type Foto = { principal: string; vistas: ReadonlyArray<readonly [string, string]> };
type Propuesta = {
  vista: VistaCalibrable;
  url: string;
  filas: Array<Recalibrado & { clave: string; nombre: string }>;
  avisos: string[];
};
type Aplicado = {
  claves: Array<{ modelo: string; vista: string; clave: string }>;
  previos: Array<AjusteDeCalibracion | null>;
};

const LADO_DE_ANALISIS = 480;

async function imagenRGBA(url: string) {
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  await img.decode();
  const k = Math.min(1, LADO_DE_ANALISIS / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * k));
  const h = Math.max(1, Math.round(img.naturalHeight * k));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("sin lienzo 2D");
  ctx.drawImage(img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h);
  return { width: w, height: h, data: d.data };
}

export function CalibrarConFoto({
  foto,
  vista,
  renglon,
  junto,
}: {
  foto: Foto;
  vista: string;
  renglon: Renglon;
  /** Lo que va en la misma fila del botón (la lupa): no le quita alto a la prenda. */
  junto?: React.ReactNode;
}) {
  const modelo = modeloDeLaFoto(renglon.sku);
  const [estado, setEstado] = useState<"" | "analizando" | "error">("");
  const [propuesta, setPropuesta] = useState<Propuesta | null>(null);
  const [aplicado, setAplicado] = useState<Aplicado | null>(null);
  const [aMano, setAMano] = useState(false);
  /* Cambiar de vista o de prenda con una propuesta abierta la tira (no se guarda en silencio). */
  const abierta = useRef(false);
  abierta.current = propuesta != null;
  useEffect(
    () => () => {
      if (abierta.current) descartarBorrador();
      setPropuesta(null);
      setAplicado(null);
      setAMano(false);
    },
    [vista, renglon.sku],
  );

  const url = foto.vistas.find(([v]) => v === vista)?.[1];
  const puestas = posicionesParaDibujar(renglon.elecciones, renglon.sku).filter(
    (p) => vistaDeLaPosicion(p) === vista && !p.sinLugarEnElModelo,
  );
  if (!modelo || !url || puestas.length === 0) return null;

  const calibrar = async () => {
    setEstado("analizando");
    setAplicado(null);
    try {
      const a = analizarFoto(await imagenRGBA(url));
      const v = vista as VistaCalibrable;
      descartarBorrador();
      const filas = puestas.map((p) => {
        const enc = encuadreEnVista(p, vista);
        const zona = rolDeZona(p.nombre) !== "otro" ? p.nombre : `${p.nombre} ${p.descripcion}`;
        const r = recalibrarPunto(a, v, zona, { x: enc.xPct, y: enc.yPct });
        const deFabrica = (p as { deFabrica?: { xPct: number; yPct: number } }).deFabrica ?? {
          xPct: enc.xPct,
          yPct: enc.yPct,
        };
        if (r.regla !== "sin-cambio")
          moverEnBorrador({
            modelo,
            vista,
            clave: p.clave,
            xPct: r.despues.x,
            yPct: r.despues.y,
            deFabrica,
          });
        return { ...r, clave: p.clave, nombre: p.nombre };
      });
      setPropuesta({ vista: v, url, filas, avisos: a.L.avisos });
      setEstado("");
    } catch {
      setEstado("error");
    }
  };

  const aplicar = () => {
    if (!propuesta) return;
    const claves = propuesta.filas.map((f) => ({ modelo, vista, clave: f.clave }));
    const previos = claves.map((k) => ajusteGuardado(k.modelo, k.vista, k.clave));
    guardarBorrador({
      fecha: new Date().toISOString(),
      usuario: haySesion() ? usuarioDeLaSesion() : null,
    });
    setAplicado({ claves, previos });
    setPropuesta(null);
  };

  const deshacer = () => {
    if (aplicado) restaurarAjustes(aplicado.claves, aplicado.previos);
    else descartarBorrador();
    setAplicado(null);
    setPropuesta(null);
  };

  return (
    <div className="calibrar-foto" data-testid="calibrar-con-foto" data-vista={vista}>
      <div className="calibrar-foto__barra">
        <button
          type="button"
          className="recalibrar-boton press"
          data-testid="calibrar-boton"
          disabled={estado === "analizando"}
          onClick={calibrar}
          title="Analiza la foto de esta vista y acomoda los logotipos y textos a la prenda"
        >
          <ScanLine aria-hidden className="size-4" />
          {estado === "analizando" ? "Analizando la foto…" : "Calibrar"}
        </button>
        {junto}
        {aplicado && (
          <>
            <span className="recalibrar-marca" data-testid="calibrar-aplicado">
              Calibrado con la foto · {vista.toLowerCase()}
            </span>
            <button
              type="button"
              className="recalibrar__otro press"
              data-testid="calibrar-deshacer"
              onClick={deshacer}
            >
              Deshacer
            </button>
          </>
        )}
        {estado === "error" && (
          <span className="recalibrar-marca" role="alert">
            No se pudo leer la foto de esta vista; la vista previa no cambió.
          </span>
        )}
      </div>

      {propuesta && !aMano && (
        <section
          className="recalibrar"
          data-testid="calibrar-propuesta"
          aria-label="Antes y después"
        >
          <p className="recalibrar__titulo">
            Calibrar con la foto · {modelo} · {vista}
          </p>
          <p className="recalibrar__nota">
            Sólo mueve la vista previa; la posición, la medida y el precio del pedido no cambian.
          </p>
          <figure className="calibrar-foto__lienzo">
            <img src={propuesta.url} alt="" aria-hidden className="calibrar-foto__img" />
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="calibrar-foto__capa">
              {propuesta.filas.map((f) => (
                <g key={f.clave}>
                  <line
                    x1={f.antes.x}
                    y1={f.antes.y}
                    x2={f.despues.x}
                    y2={f.despues.y}
                    className="calibrar-foto__trazo"
                  />
                  <circle cx={f.antes.x} cy={f.antes.y} r={1.4} className="calibrar-foto__antes" />
                  <circle
                    cx={f.despues.x}
                    cy={f.despues.y}
                    r={1.6}
                    className="calibrar-foto__despues"
                  />
                </g>
              ))}
            </svg>
          </figure>
          <ul className="calibrar-foto__lista">
            {propuesta.filas.map((f) => (
              <li key={f.clave} data-regla={f.regla}>
                <strong>{f.nombre}</strong> —{" "}
                {f.regla === "sin-cambio" ? `se queda: ${f.motivo}` : f.motivo}
              </li>
            ))}
          </ul>
          <p className="recalibrar__ayuda">○ antes · ● después (ya se ve así en la prenda).</p>
          <div className="recalibrar__acciones">
            <button
              type="button"
              className="recalibrar__listo press"
              data-testid="calibrar-aplicar"
              onClick={aplicar}
            >
              Aplicar
            </button>
            <button
              type="button"
              className="recalibrar__otro press"
              data-testid="calibrar-a-mano"
              onClick={() => setAMano(true)}
            >
              Ajustar a mano
            </button>
            <button
              type="button"
              className="recalibrar__otro press"
              data-testid="calibrar-deshacer-propuesta"
              onClick={deshacer}
            >
              Deshacer
            </button>
          </div>
        </section>
      )}

      {aMano && (
        /* El arrastre de «Recalibrar» parte de lo propuesto (está en el borrador); su «Listo»
         * guarda todo junto y su «Cancelar» tira también lo propuesto. */
        <RecalibrarPrenda
          partida={renglon.sku}
          foto={foto}
          renglon={renglon}
          onCerrar={() => {
            setAMano(false);
            setPropuesta(null);
          }}
        />
      )}
    </div>
  );
}
