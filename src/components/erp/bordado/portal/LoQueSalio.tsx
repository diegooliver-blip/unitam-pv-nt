/* LO QUE SALIÓ DE LA FOTO · el cierre del portal, los cuatro productos juntos.
 *
 * Diego lo pidió así: cuando termina de procesarse la imagen que el cliente
 * subió desde su celular, la plataforma entrega CUATRO cosas y en este orden:
 *
 *   1. cómo se recortó el logotipo (el recorte sobre la foto original),
 *   2. cómo quedó antes del efecto de bordado (aplanado a la paleta de hilos),
 *   3. cómo se verá terminado, con efecto de bordado,
 *   4. el vector (SVG), descargable.
 *
 * SE MUESTRA, NO SE APRUEBA AQUÍ. Este bloque no tiene ningún toque que cuente:
 * los toques del portal (recorte, fondo, vector) siguen siendo los de siempre y
 * éste no los fusiona ni los salta. Descargar el SVG no es una decisión sobre el
 * arte y por eso no suma a `data-taps`.
 *
 * PLACEHOLDER HONESTO. Si un producto no existe —el trazo se cayó, la paleta
 * salió vacía, el motor no trazó—, su casilla lo dice con el motivo. Nunca una
 * imagen de relleno ni la del paso anterior disfrazada.
 *
 * El 3 es una VISTA (`bordado-render.ts`): textura de puntada pintada por
 * nosotros para que el cliente vea bordado. No es el archivo que se digitaliza,
 * y la casilla lo dice.
 */

import type { ReactNode } from "react";
import { Download, TriangleAlert } from "lucide-react";
import { BotonGrande } from "./piezas";
import { DAMERO, aDataUrl } from "./estilos";
import type { CajaPx } from "./propuesta";

export type Producto = { png: string; motivo?: undefined } | { png: null; motivo: string };

export function LoQueSalio({
  original,
  ancho,
  alto,
  caja,
  aplanado,
  bordado,
  svg,
  motivoSinSvg,
  colores,
  motor,
}: {
  original: string;
  ancho: number;
  alto: number;
  caja: CajaPx;
  aplanado: Producto;
  bordado: Producto;
  svg: string | null;
  motivoSinSvg: string;
  colores: number | null;
  /** Qué motor trazó, si el compilador lo declara. `null` = no lo declara. */
  motor: string | null;
}) {
  const descargar = () => {
    if (!svg) return;
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "logotipo.svg";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section
      data-testid="lo-que-salio"
      className="rounded-2xl border border-border bg-card p-4"
      aria-labelledby="lo-que-salio-titulo"
    >
      <p
        id="lo-que-salio-titulo"
        className="font-marca text-[20px] leading-tight font-semibold text-foreground"
      >
        Lo que salió de la foto
      </p>
      <p className="mt-1 text-[13px] leading-snug text-muted-foreground">
        Las cuatro cosas que el sistema hizo con el logotipo, en orden. Aquí solo se ven: lo que
        decide es el toque de arriba.
      </p>

      <ol className="mt-3 grid grid-cols-2 gap-3">
        <Casilla n={1} titulo="Así se recortó" testid="producto-recorte" disponible>
          <div className="flex aspect-square w-full items-center justify-center rounded-lg bg-card">
            <div
              className="relative max-h-full w-full"
              style={{ aspectRatio: `${ancho} / ${alto}` }}
            >
              <img
                src={original}
                alt="La foto original con el recorte marcado"
                className="absolute inset-0 size-full rounded-lg object-contain"
              />
              <svg
                viewBox={`0 0 ${ancho} ${alto}`}
                className="absolute inset-0 size-full"
                aria-hidden
                preserveAspectRatio="xMidYMid meet"
              >
                <rect
                  x={caja.x}
                  y={caja.y}
                  width={caja.w}
                  height={caja.h}
                  fill="none"
                  stroke="var(--azure)"
                  strokeWidth={Math.max(2, Math.round(ancho / 160))}
                />
              </svg>
            </div>
          </div>
          <Pie>
            Recorte de{" "}
            <b className="tabular-nums">
              {caja.w} × {caja.h} px
            </b>{" "}
            sobre la foto de{" "}
            <span className="tabular-nums">
              {ancho} × {alto} px
            </span>
            .
          </Pie>
        </Casilla>

        <Casilla
          n={2}
          titulo="Antes del bordado"
          testid="producto-aplanado"
          disponible={aplanado.png !== null}
        >
          {aplanado.png ? (
            <Imagen src={aplanado.png} alt="El logotipo aplanado a la paleta de hilos" />
          ) : (
            <Hueco motivo={aplanado.motivo ?? ""} />
          )}
          {aplanado.png && (
            <Pie>
              Aplanado a{" "}
              <b className="tabular-nums">
                {colores === null
                  ? "colores sin contar"
                  : `${colores} color${colores === 1 ? "" : "es"}`}
              </b>
              , sin sombras ni medios tonos.
            </Pie>
          )}
        </Casilla>

        <Casilla
          n={3}
          titulo="Así se verá bordado"
          testid="producto-bordado"
          disponible={bordado.png !== null}
        >
          {bordado.png ? (
            <Imagen src={bordado.png} alt="Vista del logotipo con efecto de bordado" />
          ) : (
            <Hueco motivo={bordado.motivo ?? ""} />
          )}
          <Pie>Es una vista para el cliente. El archivo que se digitaliza es el vector.</Pie>
        </Casilla>

        <Casilla n={4} titulo="El vector (SVG)" testid="producto-svg" disponible={svg !== null}>
          {svg ? (
            <Imagen src={aDataUrl(svg)} alt="El logotipo en vectores" />
          ) : (
            <Hueco motivo={motivoSinSvg} />
          )}
          <div className="mt-2">
            <BotonGrande onClick={descargar} tono="segundo" testid="descargar-svg" disabled={!svg}>
              <Download className="size-4" aria-hidden />
              Descargar SVG
            </BotonGrande>
          </div>
          <Pie>
            {motor ? (
              <>
                Trazado con <b>{motor}</b>.
              </>
            ) : (
              "El compilador no declara qué motor trazó este vector."
            )}
          </Pie>
        </Casilla>
      </ol>
    </section>
  );
}

function Casilla({
  n,
  titulo,
  testid,
  disponible,
  children,
}: {
  n: number;
  titulo: string;
  testid: string;
  disponible: boolean;
  children: ReactNode;
}) {
  return (
    <li
      data-testid={testid}
      data-disponible={disponible ? "si" : "no"}
      className={`flex min-w-0 flex-col rounded-2xl border-2 bg-background p-3 ${
        disponible ? "border-border" : "border-warning/60"
      }`}
    >
      <div className="mb-2 flex items-center gap-2">
        <span className="font-marca text-[18px] leading-none font-semibold text-foreground tabular-nums">
          {n}
        </span>
        <span className="text-[13px] font-bold text-foreground">{titulo}</span>
      </div>
      {children}
    </li>
  );
}

function Imagen({ src, alt }: { src: string; alt: string }) {
  return (
    <div
      className="flex aspect-square w-full items-center justify-center rounded-lg"
      style={DAMERO}
    >
      <img src={src} alt={alt} className="max-h-full max-w-full object-contain p-2" />
    </div>
  );
}

function Hueco({ motivo }: { motivo: string }) {
  return (
    <div
      data-testid="producto-no-disponible"
      className="flex aspect-square w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-warning/60 bg-card p-3 text-center"
    >
      <TriangleAlert className="size-5 text-warning-foreground" aria-hidden />
      <p className="text-[12px] font-bold tracking-[0.1em] text-warning-foreground uppercase">
        No disponible
      </p>
      <p className="text-[12px] leading-snug text-foreground">{motivo}</p>
    </div>
  );
}

function Pie({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-[12px] leading-snug text-muted-foreground">{children}</p>;
}
