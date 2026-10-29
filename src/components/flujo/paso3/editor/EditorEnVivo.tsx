import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUp, RotateCcw, Sparkles, Undo2 } from "lucide-react";
import {
  aplicarHabilidad,
  HABILIDADES,
  interpretar,
  type ColorRgb,
  type Habilidad,
  type Imagen,
} from "@/lib/editor-en-vivo";
import "./editor-en-vivo.css";

/* EL EDITOR EN VIVO (Diego, 2026-10-29: «agrega un chatbot que reciba ajustes
 * de la imagen y los aplique… que tenga definidas ciertas opciones… ya
 * predefinidas para que sepas exactamente qué hacer en caso de que el cliente
 * quiera hacer algo rápido sin tener que escribirte nada»).
 *
 * Dos maneras de pedir lo mismo: un toque en una habilidad (chip) o una frase
 * («la O todavía tiene blanco», «dale más luz»). La frase la entiende
 * `interpretar` en la tablet, sin red; lo que hace cada habilidad vive en
 * `lib/editor-en-vivo.ts` y opera sobre los píxeles de verdad. Nada inventa
 * dibujo: quita fondo, limpia, ajusta la luz y el color, recorta y gira.
 *
 * Cada cambio entrega un PNG nuevo con `onAplicar` y se apila: «Deshacer»
 * regresa uno y «Original» regresa al que había al abrir. Lo que no es de
 * píxeles —hacer una imagen nueva a partir de la foto, o seguir con la foto
 * tal cual— se le pasa al llamador (`onEspecial`). */

export type EspecialDelEditor = "reconstruir" | "imagen-del-cliente";

type Mensaje = { de: "persona" | "editor"; texto: string };

/** Chips que se enseñan, en este orden, si el llamador no dice otros. */
const RAPIDAS: Habilidad[] = [
  "quitar-fondo-entre-secciones",
  "reescanear-limite",
  "mejorar-luz",
  "mas-nitidez",
  "recortar-orillas",
  "quitar-manchas",
  "mas-contraste",
  "colores-vivos",
  "girar-derecha",
  "espejo",
];

function cargar(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, mal) => {
    const img = new Image();
    if (!src.startsWith("data:") && !src.startsWith("blob:")) img.crossOrigin = "anonymous";
    img.onload = () => ok(img);
    img.onerror = () => mal(new Error("No se pudo leer la imagen"));
    img.src = src;
  });
}

async function aImagen(src: string): Promise<Imagen> {
  const img = await cargar(src);
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height);
  return { data: d.data, width: d.width, height: d.height };
}

function aPng(img: Imagen): string {
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext("2d")!;
  const d = ctx.createImageData(img.width, img.height);
  d.data.set(img.data);
  ctx.putImageData(d, 0, 0);
  return c.toDataURL("image/png");
}

/** El fondo de la foto original: la mediana de sus cuatro esquinas. */
async function fondoDeLaFoto(src: string): Promise<ColorRgb | undefined> {
  const img = await aImagen(src);
  const { data, width: w, height: h } = img;
  const m = Math.max(2, Math.round(Math.min(w, h) * 0.02));
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  for (const [x0, y0] of [
    [0, 0],
    [w - m, 0],
    [0, h - m],
    [w - m, h - m],
  ] as const)
    for (let y = y0; y < y0 + m; y++)
      for (let x = x0; x < x0 + m; x++) {
        const i = (y * w + x) * 4;
        if (data[i + 3]! < 128) continue;
        rs.push(data[i]!);
        gs.push(data[i + 1]!);
        bs.push(data[i + 2]!);
      }
  if (!rs.length) return undefined;
  const med = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1]!;
  return { r: med(rs), g: med(gs), b: med(bs) };
}

const tituloDe = (id: Habilidad) => HABILIDADES.find((h) => h.id === id)?.titulo ?? id;

export function EditorEnVivo({
  src,
  original,
  onAplicar,
  onEspecial,
  rapidas = RAPIDAS,
  titulo = "Editor en vivo",
  className = "",
}: {
  /** El arte como está ahora (PNG, de preferencia sin fondo). */
  src: string;
  /** La foto como la subió el cliente, si se tiene: de ahí sale el color de
   *  su fondo y «Seguir con la imagen del cliente». */
  original?: string | null | undefined;
  onAplicar: (png: string) => void;
  onEspecial?: ((e: EspecialDelEditor) => void) | undefined;
  rapidas?: Habilidad[];
  titulo?: string;
  className?: string;
}) {
  const [mensajes, setMensajes] = useState<Mensaje[]>([
    {
      de: "editor",
      texto:
        "Toca un ajuste o dime qué cambiar: «quita el blanco de adentro de la O», «dale más luz», «recorta lo que sobra».",
    },
  ]);
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState(false);
  /* Las versiones de esta sesión: [0] es como llegó. */
  const pila = useRef<string[]>([src]);
  const actual = useRef(src);
  /* Si el arte cambia por fuera (otro logotipo, guardar), se empieza de cero. */
  useEffect(() => {
    if (src === actual.current) return;
    actual.current = src;
    if (!pila.current.includes(src)) pila.current = [src];
  }, [src]);
  const fondo = useRef<Promise<ColorRgb | undefined> | null>(null);
  const lista = useRef<HTMLOListElement>(null);
  useEffect(() => {
    lista.current?.scrollTo({ top: lista.current.scrollHeight, behavior: "smooth" });
  }, [mensajes]);

  const decir = (m: Mensaje) => setMensajes((v) => [...v, m]);

  const entregar = (png: string) => {
    actual.current = png;
    onAplicar(png);
  };

  async function correr(habilidades: Habilidad[]) {
    if (!habilidades.length) return;
    setOcupado(true);
    try {
      if (original && !fondo.current)
        fondo.current = fondoDeLaFoto(original).catch(() => undefined);
      const colorFondo = (await fondo.current) ?? undefined;
      let img = await aImagen(actual.current);
      const notas: string[] = [];
      let cambio = false;
      for (const h of habilidades) {
        /* Una pausa por paso: la pantalla pinta el «trabajando» entre uno y otro. */
        await new Promise((r) => setTimeout(r, 0));
        const r = aplicarHabilidad(img, h, colorFondo ? { colorFondo } : {});
        notas.push(r.nota);
        if (r.cambio) {
          img = r.imagen;
          cambio = true;
        }
      }
      if (cambio) {
        const png = aPng(img);
        pila.current.push(png);
        entregar(png);
      }
      decir({ de: "editor", texto: notas.join(" ") });
    } catch {
      decir({ de: "editor", texto: "No pude leer la imagen para editarla. Intenta otra vez." });
    } finally {
      setOcupado(false);
    }
  }

  function deshacer() {
    if (pila.current.length < 2) {
      decir({ de: "editor", texto: "No hay nada que deshacer: está como llegó." });
      return;
    }
    pila.current.pop();
    entregar(pila.current[pila.current.length - 1]!);
    decir({ de: "editor", texto: "Listo, regresé al paso anterior." });
  }
  function alOriginal() {
    if (pila.current.length < 2) {
      decir({ de: "editor", texto: "Ya está como llegó." });
      return;
    }
    pila.current = [pila.current[0]!];
    entregar(pila.current[0]!);
    decir({ de: "editor", texto: "Volví a como estaba al abrir." });
  }

  async function pedir(frase: string) {
    const t = frase.trim();
    if (!t || ocupado) return;
    decir({ de: "persona", texto: t });
    setTexto("");
    const q = interpretar(t);
    for (const e of q.especiales) {
      if (e === "deshacer") deshacer();
      else if (e === "original") alOriginal();
      else if (onEspecial) onEspecial(e);
      else decir({ de: "editor", texto: "Eso no se puede desde aquí." });
    }
    if (q.habilidades.length) await correr(q.habilidades);
    else if (!q.especiales.length) decir({ de: "editor", texto: q.respuesta });
  }

  const enviar = (ev: FormEvent) => {
    ev.preventDefault();
    void pedir(texto);
  };

  return (
    <section
      className={`editor-vivo ${className}`}
      data-testid="editor-en-vivo"
      data-ocupado={ocupado ? "" : undefined}
      aria-label={titulo}
    >
      <header className="editor-vivo__cabeza">
        <span className="editor-vivo__icono" aria-hidden>
          <Sparkles className="size-4" />
        </span>
        <span className="editor-vivo__titulo">{titulo}</span>
        <span className="editor-vivo__deshacer">
          <button
            type="button"
            onClick={deshacer}
            disabled={ocupado}
            data-testid="editor-deshacer"
            aria-label="Deshacer"
            title="Deshacer"
          >
            <Undo2 className="size-4" />
          </button>
          <button
            type="button"
            onClick={alOriginal}
            disabled={ocupado}
            data-testid="editor-original"
            aria-label="Volver a como llegó"
            title="Volver a como llegó"
          >
            <RotateCcw className="size-4" />
          </button>
        </span>
      </header>

      <div className="editor-vivo__chips" role="group" aria-label="Ajustes rápidos">
        {rapidas.map((h) => (
          <button
            key={h}
            type="button"
            className="editor-vivo__chip"
            data-testid={`editor-${h}`}
            disabled={ocupado}
            onClick={() => {
              decir({ de: "persona", texto: tituloDe(h) });
              void correr([h]);
            }}
          >
            {tituloDe(h)}
          </button>
        ))}
        {onEspecial && (
          <button
            type="button"
            className="editor-vivo__chip editor-vivo__chip--nueva"
            data-testid="editor-reconstruir"
            disabled={ocupado}
            onClick={() => {
              decir({ de: "persona", texto: "Convertir en una imagen nueva" });
              onEspecial("reconstruir");
            }}
          >
            Convertir en una imagen nueva
          </button>
        )}
      </div>

      <ol ref={lista} className="editor-vivo__mensajes" aria-live="polite">
        {mensajes.map((m, i) => (
          <li key={i} className="editor-vivo__mensaje" data-de={m.de}>
            {m.texto}
          </li>
        ))}
        {ocupado && (
          <li className="editor-vivo__mensaje editor-vivo__trabajando" data-de="editor">
            Trabajando en tu logotipo…
          </li>
        )}
      </ol>

      <form className="editor-vivo__entrada" onSubmit={enviar}>
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Escribe qué cambiar…"
          aria-label="Qué cambiar del logotipo"
          data-testid="editor-texto"
          enterKeyHint="send"
        />
        <button
          type="submit"
          disabled={ocupado || !texto.trim()}
          aria-label="Aplicar"
          data-testid="editor-enviar"
        >
          <ArrowUp className="size-4" strokeWidth={2.5} />
        </button>
      </form>
    </section>
  );
}
