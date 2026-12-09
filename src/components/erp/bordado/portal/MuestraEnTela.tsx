import { useEffect, useState, type CSSProperties } from "react";
import { cargarImagen } from "@/lib/estudio-logo";
import { conTexturaDeBordado } from "@/lib/logo-imagen";
import { Girando } from "@/components/estados/Cargando";

/* MUESTRA EN TELA · el logotipo ya bordado sobre un retazo del color de la prenda.
 *
 * QUÉ ES. No es la camisa: es un pedazo de tela. El tejido (CSS sobre tokens)
 * se tiñe con el tono de la prenda y encima va el arte con la puntada que ya
 * existe (`conTexturaDeBordado` de `logo-imagen.ts`, la única vista con
 * puntada del proyecto). Entre prendas solo cambia el fondo.
 *
 * DE DÓNDE SALE EL COLOR. La partida trae el NOMBRE del color (`p.color`,
 * «AZUL MARINO»), pero en el repo no hay tabla nombre→hex: ni en
 * `datos-reales/` ni en `src/lib` (`telas-muestra.ts` son telas por técnica,
 * sin tono). Inventar un hex sería pintar un dato que no tenemos. Lo que SÍ
 * hay es la foto real de ese modelo en ese color (`fotoDe(p.modelo)`): el
 * tono se LEE de ella, con la mediana del pecho de la prenda.
 *
 * SIN COLOR, SIN TONO. Si la partida no declara color, o no hay foto de la
 * cual leerlo, el retazo queda en un neutro de token y lo DICE en pantalla
 * («Color sin declarar» / «Tono sin foto»). Nunca se rellena a ojo.
 *
 * ES UNA VISTA, NO EL ARTE QUE VIAJA AL NT (cabecera de `bordado-render.ts`). */

const tonos = new Map<string, Promise<string | null>>();
const artes = new Map<string, Promise<string | null>>();

/** Mediana del pecho de la foto (35–65 % a lo ancho, 30–60 % a lo alto). */
export function tonoDeLaFoto(src: string): Promise<string | null> {
  let p = tonos.get(src);
  if (!p) {
    p = cargarImagen(src)
      .then((img) => {
        const w = 48;
        const h = Math.max(1, Math.round((img.naturalHeight / img.naturalWidth) * w));
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        if (!ctx) return null;
        ctx.drawImage(img, 0, 0, w, h);
        const d = ctx.getImageData(
          Math.round(w * 0.35),
          Math.round(h * 0.3),
          Math.max(1, Math.round(w * 0.3)),
          Math.max(1, Math.round(h * 0.3)),
        ).data;
        const r: number[] = [];
        const g: number[] = [];
        const b: number[] = [];
        for (let i = 0; i < d.length; i += 4) {
          if ((d[i + 3] ?? 0) < 200) continue;
          r.push(d[i] ?? 0);
          g.push(d[i + 1] ?? 0);
          b.push(d[i + 2] ?? 0);
        }
        if (r.length === 0) return null;
        const med = (v: number[]) => v.sort((a, z) => a - z)[v.length >> 1] ?? 0;
        return `rgb(${med(r)} ${med(g)} ${med(b)})`;
      })
      .catch(() => null);
    tonos.set(src, p);
  }
  return p;
}

/** El arte con la puntada de `conTexturaDeBordado`; `null` si no se pudo. */
function arteBordado(src: string): Promise<string | null> {
  let p = artes.get(src);
  if (!p) {
    p = cargarImagen(src)
      .then((img) =>
        conTexturaDeBordado({ png: src, ancho: img.naturalWidth, alto: img.naturalHeight }),
      )
      .then((l) => l?.png ?? null)
      .catch(() => null);
    artes.set(src, p);
  }
  return p;
}

function usePromesa<T>(fuente: string | null, crear: (s: string) => Promise<T>): T | undefined {
  const [v, setV] = useState<{ fuente: string; valor: T } | null>(null);
  useEffect(() => {
    if (fuente === null) return;
    let vivo = true;
    void crear(fuente).then((valor) => {
      if (vivo) setV({ fuente, valor });
    });
    return () => {
      vivo = false;
    };
  }, [fuente, crear]);
  return v && v.fuente === fuente ? v.valor : undefined;
}

/* El tejido: dos tramas finas de claro/oscuro sobre el tono de la prenda.
 * Todo lo que no es el color real sale de tokens (`--color-neutral-*`). */
const OSCURO = "var(--color-neutral-950)";
const CLARO = "var(--color-neutral-0)";
const retazo = (tela: string): CSSProperties => ({
  position: "relative",
  display: "block",
  width: 104,
  height: 104,
  borderRadius: 14,
  overflow: "hidden",
  backgroundColor: tela,
  backgroundImage: [
    `repeating-linear-gradient(0deg, color-mix(in srgb, ${OSCURO} 9%, transparent) 0 1px, transparent 1px 3px)`,
    `repeating-linear-gradient(90deg, color-mix(in srgb, ${CLARO} 8%, transparent) 0 1px, transparent 1px 3px)`,
    `radial-gradient(circle at 30% 25%, color-mix(in srgb, ${CLARO} 12%, transparent), transparent 60%)`,
  ].join(","),
  boxShadow: [
    `inset 0 0 0 1px color-mix(in srgb, ${OSCURO} 18%, transparent)`,
    `inset 0 2px 10px color-mix(in srgb, ${OSCURO} 28%, transparent)`,
    "var(--shadow-sm)",
  ].join(","),
});
const pespunte: CSSProperties = {
  position: "absolute",
  inset: 6,
  borderRadius: 9,
  border: `1.5px dashed color-mix(in srgb, ${CLARO} 45%, transparent)`,
  pointerEvents: "none",
};
const logo: CSSProperties = {
  position: "absolute",
  inset: 16,
  width: "calc(100% - 32px)",
  height: "calc(100% - 32px)",
  objectFit: "contain",
  filter: [
    `drop-shadow(0 1px 0.5px color-mix(in srgb, ${OSCURO} 45%, transparent))`,
    `drop-shadow(0 -0.5px 0 color-mix(in srgb, ${CLARO} 25%, transparent))`,
  ].join(" "),
};

export function MuestraEnTela({
  arte,
  nombreLogo,
  colorPrenda,
  fotoPrenda,
  pintarPuntada = true,
}: {
  /** El mismo arte que el cierre ya enseña para ese uso. */
  arte: string;
  nombreLogo: string;
  /** El nombre real del color de la partida (`p.color`). Vacío = sin declarar. */
  colorPrenda: string;
  /** La foto real del modelo en ese color (`fotoDe(p.modelo)?.mini`). */
  fotoPrenda: string | null;
  /** `false` cuando `arte` ya es la imagen elegida (Diego, 2026-10-07):
   *  «Así lo dejamos» se ve tal cual y «Así se va a bordar» ya trae puntada. */
  pintarPuntada?: boolean;
}) {
  const declarado = colorPrenda.trim() !== "";
  /* El tono sale de la FOTO real del modelo aunque el catálogo no traiga el
   * nombre del color: la foto es un dato real y la mayoría de las prendas
   * dicen «Color sin declarar». Sin foto, fondo neutro y se dice. */
  const fuenteTono = fotoPrenda;
  const tono = usePromesa(fuenteTono, tonoDeLaFoto);
  const conPuntada = usePromesa(pintarPuntada ? arte : null, arteBordado);
  const bordado = pintarPuntada ? conPuntada : null;

  const leyendo = fuenteTono !== null && tono === undefined;
  const aviso = !leyendo && !tono ? (declarado ? "Tono sin foto" : "Color sin declarar") : null;

  return (
    <figure
      data-testid="muestra-en-tela"
      data-tono={tono ?? "neutro"}
      data-puntada={bordado ? "si" : bordado === null ? "no" : "cargando"}
      className="m-0 flex w-28 shrink-0 flex-col items-center gap-1"
    >
      <span
        style={retazo(tono ?? "var(--color-neutral-200)")}
        title={
          tono
            ? `${declarado ? colorPrenda : "Color sin declarar"} · tono leído de la foto de la prenda`
            : (aviso ?? undefined)
        }
      >
        <span style={pespunte} aria-hidden />
        {bordado === undefined && <Girando className="absolute inset-0 m-auto size-5" />}
        {bordado !== undefined && (
          <img
            src={bordado ?? arte}
            alt={`${nombreLogo} bordado sobre ${declarado ? colorPrenda : "tela sin color declarado"}`}
            style={logo}
            onError={(ev) => {
              (ev.currentTarget as HTMLImageElement).style.visibility = "hidden";
            }}
          />
        )}
      </span>
      <figcaption className="w-full truncate text-center text-[10px] leading-tight text-muted-foreground">
        {aviso ? (
          <span className="font-semibold text-warning-foreground">{aviso}</span>
        ) : declarado ? (
          colorPrenda
        ) : (
          /* Honesto: el tono es de la foto, el nombre del color no existe. */
          <span className="text-muted-foreground">Tono de la foto</span>
        )}
        {bordado === null && pintarPuntada && <span className="block">sin vista de puntada</span>}
      </figcaption>
    </figure>
  );
}
