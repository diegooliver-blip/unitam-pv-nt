import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bot, Check, ImageOff, ImageUp, Loader2, Mic, MicOff, Minus, Plus, Send,
  ShoppingCart, Sparkles,
} from "lucide-react";
import { fotoDe } from "@/lib/fotos";
import type { Lista, Prenda } from "@/lib/catalogo-oficial";
import { formatoMXN, listaValida } from "@/lib/precios";
import { POSICIONES_PREVIA } from "@/lib/bordado";
import {
  CHIPS_INICIO, responder, SALUDO_RENO, tallasConPrecio,
  type Accion, type Respuesta,
} from "@/lib/reno";
import { ELECCION_INICIAL, usePedido, type RenglonTalla } from "@/lib/pedido-erp";

/* RENO en pantalla. Acompaña todo el pedido: en el paso 2 es la superficie
 * principal, y de ahí en adelante vive en la columna derecha para que el
 * cliente pueda pedir algo en voz normal en cualquier momento.
 */

type Msj = {
  de: "reno" | "cliente";
  texto: string;
  accion?: Accion;
  chips?: string[];
  imagen?: string;
};

type Dictado = {
  start: () => void;
  stop: () => void;
  abort: () => void;
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

export function Reno({
  variante,
  onIrBordado,
  onIrCerrar,
  onSubirLogo,
}: {
  variante: "principal" | "columna";
  onIrBordado?: () => void;
  onIrCerrar?: () => void;
  onSubirLogo?: () => void;
}) {
  const {
    encabezado, partidas, agregarPartida, setEleccion, totales,
  } = usePedido();
  const lista = listaValida(encabezado.lista);

  const [msjs, setMsjs] = useState<Msj[]>([
    { de: "reno", texto: SALUDO_RENO, chips: [...CHIPS_INICIO] },
  ]);
  const [entrada, setEntrada] = useState("");
  const [pensando, setPensando] = useState(false);
  const [dictando, setDictando] = useState(false);
  const fin = useRef<HTMLDivElement | null>(null);
  const archivo = useRef<HTMLInputElement | null>(null);
  const reconocedor = useRef<Dictado | null>(null);

  const hayVoz = useMemo(
    () =>
      typeof window !== "undefined" &&
      Boolean(
        (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition ??
          (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition,
      ),
    [],
  );

  useEffect(() => {
    fin.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [msjs, pensando]);

  function decir(r: Respuesta) {
    setMsjs((m) => [
      ...m,
      {
        de: "reno",
        texto: r.texto,
        ...(r.accion ? { accion: r.accion } : {}),
        ...(r.chips ? { chips: r.chips } : {}),
      },
    ]);
    if (r.accion?.tipo === "irBordado") onIrBordado?.();
    if (r.accion?.tipo === "irCerrar") onIrCerrar?.();
    if (r.accion?.tipo === "subirLogo") onSubirLogo?.();
    if (r.accion?.tipo === "bordado") aplicarBordado(r.accion);
  }

  function enviar(texto: string) {
    const t = texto.trim();
    if (!t) return;
    setMsjs((m) => [...m, { de: "cliente", texto: t }]);
    setEntrada("");
    setPensando(true);
    // Una pausa corta: leer la respuesta en el instante cero se siente falso.
    window.setTimeout(() => {
      decir(responder(t, lista, { enPaso: variante === "principal" ? 1 : 2, conPartidas: partidas.length > 0 }));
      setPensando(false);
    }, 320);
  }

  /* ── Voz. La reconoce el propio dispositivo: no sale audio de la tablet. */
  function alternarVoz() {
    if (dictando) {
      reconocedor.current?.stop();
      setDictando(false);
      return;
    }
    const C =
      (window as unknown as { SpeechRecognition?: new () => Dictado }).SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: new () => Dictado }).webkitSpeechRecognition;
    if (!C) return;
    const r = new C();
    r.lang = "es-MX";
    r.continuous = false;
    r.interimResults = false;
    r.onresult = (ev) => {
      const dicho = ev.results[0]?.[0]?.transcript ?? "";
      if (dicho) enviar(dicho);
    };
    r.onend = () => setDictando(false);
    r.onerror = () => setDictando(false);
    reconocedor.current = r;
    r.start();
    setDictando(true);
  }

  /* ── Imagen. El caso real es "aquí está mi logotipo". */
  function conImagen(f: File | undefined) {
    if (!f) return;
    const lector = new FileReader();
    lector.onload = () => {
      const url = String(lector.result);
      setMsjs((m) => [
        ...m,
        { de: "cliente", texto: "Este es el logotipo", imagen: url },
        {
          de: "reno",
          texto:
            partidas.length === 0
              ? "Ya lo tengo. Primero elige la prenda y en cuanto la tengamos lo pongo y lo dejo listo para bordar."
              : "Ya lo tengo. Lo mando al estudio para dejarlo listo en un clic y te lo pongo en la prenda.",
        },
      ]);
      if (partidas.length > 0) {
        const p = partidas[partidas.length - 1]!;
        const r = p.renglones.find((x) => x.cantidad > 0);
        if (r) {
          setEleccion(p.id, r.sku, POSICIONES_PREVIA[0]!.clave, {
            ...ELECCION_INICIAL,
            logo: "ARTE-CLIENTE",
            logoNombre: url,
            arteDelCliente: true,
          });
        }
        onIrBordado?.();
      }
    };
    lector.readAsDataURL(f);
  }

  /* ── Acciones que RENO ejecuta por su cuenta ── */

  function agregar(p: Prenda, cantidades: Record<string, number>) {
    const renglones: RenglonTalla[] = tallasConPrecio(p, lista)
      .filter((x) => (cantidades[x.talla] ?? 0) > 0)
      .map((x) => ({
        sku: `${p.sku}-${x.talla}`,
        talla: x.talla,
        cantidad: cantidades[x.talla] ?? 0,
        precio: x.precio,
        manga: "Original" as const,
        recorte: false,
        elecciones: {},
      }));
    if (renglones.length === 0) return;
    agregarPartida({
      modelo: p.sku,
      descripcion: p.descripcion,
      color: p.color,
      genero: p.genero || "NA",
      material: p.material,
      mangaBase: p.manga,
      lista,
      mc: false,
      renglones,
      costoCintas: 0,
    });
    const piezas = renglones.reduce((a, r) => a + r.cantidad, 0);
    setMsjs((m) => [
      ...m,
      {
        de: "reno",
        texto: `Listo: ${piezas} piezas de ${p.descripcion}${p.color ? ` en ${p.color.toLowerCase()}` : ""}. ¿Este pedido lleva bordado?`,
        accion: { tipo: "preguntaBordado" },
      },
    ]);
  }

  function aplicarBordado(a: Extract<Accion, { tipo: "bordado" }>) {
    const p = partidas[partidas.length - 1];
    if (!p) return;
    for (const r of p.renglones.filter((x) => x.cantidad > 0)) {
      for (const clave of a.posiciones) {
        setEleccion(p.id, r.sku, clave, {
          ...ELECCION_INICIAL,
          tipo: a.tipoLogo ?? "Bordado",
          tamano: (a.tamano as "chico" | "mediano" | "grande") ?? "chico",
        });
      }
      break; // el bordado se replica solo a las demás tallas
    }
    onIrBordado?.();
  }

  const esColumna = variante === "columna";

  return (
    <section
      className={
        esColumna
          ? "surface flex max-h-[70vh] min-h-0 flex-col overflow-hidden rounded-lg lg:sticky lg:top-[6.5rem] lg:max-h-[calc(100vh-9rem)]"
          : "surface mx-auto flex min-h-[62vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg"
      }
    >
      <header className="flex shrink-0 items-center gap-2.5 border-b border-border bg-secondary/50 px-4 py-3">
        <span className="relative grid size-9 shrink-0 place-items-center rounded-md bg-primary text-white">
          <Bot className="size-4.5" />
          <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-card bg-success" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">RENO</p>
          <p className="truncate text-[11px] text-muted-foreground">
            Asistente digital de UNITAM · lista {lista}
          </p>
        </div>
        {totales.prendas > 0 && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-azure-soft px-2.5 py-1 text-[11px] font-semibold text-foreground">
            <ShoppingCart className="size-3" />
            {totales.prendas}
          </span>
        )}
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {msjs.map((m, i) => (
          <div key={i}>
            <div
              className={`animate-rise max-w-[88%] rounded-lg px-3.5 py-2.5 text-[13px] leading-snug ${
                m.de === "cliente"
                  ? "ml-auto bg-primary text-primary-foreground"
                  : "border border-border bg-card text-foreground"
              }`}
            >
              {m.texto}
              {m.imagen && (
                <img
                  src={m.imagen}
                  alt=""
                  className="mt-2 max-h-32 rounded-md border border-white/20 bg-white object-contain p-1"
                />
              )}
            </div>

            {m.accion?.tipo === "opciones" && (
              <ul className="mt-2.5 space-y-2">
                {m.accion.prendas.map((p) => (
                  <li key={p.sku}>
                    <TarjetaOpcion prenda={p} lista={lista} onElegir={agregar} />
                  </li>
                ))}
              </ul>
            )}

            {m.accion?.tipo === "preguntaBordado" && (
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMsjs((x) => [...x, { de: "cliente", texto: "Sí, lleva bordado" }]);
                    onIrBordado?.();
                  }}
                  className="press cta-primario min-h-11 flex-1 rounded-md px-4 text-sm font-semibold text-primary-foreground"
                >
                  <Sparkles className="mr-1.5 inline size-4" />
                  Sí, lleva bordado
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMsjs((x) => [...x, { de: "cliente", texto: "No lleva bordado" }]);
                    onIrCerrar?.();
                  }}
                  className="press min-h-11 flex-1 rounded-md border border-border bg-card px-4 text-sm font-semibold text-foreground"
                >
                  No, así está bien
                </button>
              </div>
            )}

            {m.chips && m.chips.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {m.chips.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => enviar(c)}
                    className="press rounded-full border border-border bg-card px-3 py-1.5 text-[11px] font-medium text-muted-foreground"
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}

        {pensando && (
          <p className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" />
            RENO está buscando…
          </p>
        )}
        <div ref={fin} />
      </div>

      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          enviar(entrada);
        }}
        className="shrink-0 border-t border-border px-3 py-3"
      >
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => archivo.current?.click()}
            aria-label="Enviar una imagen"
            title="Enviar el logotipo del cliente"
            className="press grid min-h-11 w-11 shrink-0 place-items-center rounded-md border border-border bg-card text-muted-foreground"
          >
            <ImageUp className="size-4" />
          </button>
          {hayVoz && (
            <button
              type="button"
              onClick={alternarVoz}
              aria-label={dictando ? "Dejar de dictar" : "Dictar"}
              title="Dictar en voz alta"
              className={`press grid min-h-11 w-11 shrink-0 place-items-center rounded-md border ${
                dictando
                  ? "border-destructive bg-destructive/10 text-destructive"
                  : "border-border bg-card text-muted-foreground"
              }`}
            >
              {dictando ? <MicOff className="size-4" /> : <Mic className="size-4" />}
            </button>
          )}
          <input
            value={entrada}
            onChange={(ev) => setEntrada(ev.target.value)}
            placeholder={dictando ? "Te escucho…" : "Quiero una polo negra…"}
            className="min-w-0 flex-1 rounded-md border border-input bg-card px-3 py-2.5 text-sm outline-none focus:border-azure"
          />
          <button
            type="submit"
            aria-label="Enviar"
            className="press cta-primario grid min-h-11 w-11 shrink-0 place-items-center rounded-md text-primary-foreground"
          >
            <Send className="size-4" />
          </button>
        </div>
        <p className="mt-2 text-[10px] leading-snug text-muted-foreground">
          Escribe, dicta o manda la foto del logotipo. RENO busca sobre el catálogo real y los
          precios de la lista {lista}: no inventa prendas ni logotipos que no existan.
        </p>
        <input
          ref={archivo}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={(ev) => conImagen(ev.target.files?.[0])}
        />
      </form>
    </section>
  );
}

/* ── Tarjeta de opción, con su captura de tallas ─────────────────────────── */

function TarjetaOpcion({
  prenda,
  lista,
  onElegir,
}: {
  prenda: Prenda;
  lista: Lista;
  onElegir: (p: Prenda, cantidades: Record<string, number>) => void;
}) {
  const foto = fotoDe(prenda.foto);
  const tallas = useMemo(() => tallasConPrecio(prenda, lista), [prenda, lista]);
  const [abierto, setAbierto] = useState(false);
  const [cant, setCant] = useState<Record<string, number>>({});
  const piezas = Object.values(cant).reduce((a, b) => a + b, 0);
  const importe = tallas.reduce((a, t) => a + (cant[t.talla] ?? 0) * t.precio, 0);

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        className="press flex w-full items-center gap-3 p-2.5 text-left"
      >
        <span className="block w-16 shrink-0 overflow-hidden rounded-md bg-secondary">
          <span className="block aspect-[3/4]">
            {foto ? (
              <img
                src={foto.principal}
                alt=""
                ref={(el) => {
                  if (el?.complete) el.dataset["cargada"] = "true";
                }}
                onLoad={(ev) => {
                  (ev.currentTarget as HTMLImageElement).dataset["cargada"] = "true";
                }}
                className="foto-lazy size-full object-cover"
              />
            ) : (
              <span className="grid size-full place-items-center">
                <ImageOff className="size-4 text-muted-foreground/60" />
              </span>
            )}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 block text-[12px] leading-snug font-medium text-foreground">
            {prenda.descripcion}
          </span>
          <span className="mt-0.5 block text-[11px] text-muted-foreground">
            {prenda.color || prenda.genero || "—"}
            {prenda.vistas >= 4 && " · 4 vistas"}
          </span>
          <span className="block text-[12px] font-semibold text-foreground">
            {tallas.length > 0
              ? `desde ${formatoMXN(Math.min(...tallas.map((t) => t.precio)))}`
              : "sin precio"}
          </span>
        </span>
        <span className="shrink-0 text-[11px] font-semibold text-azure">
          {abierto ? "Cerrar" : "Elegir"}
        </span>
      </button>

      <div className="disclose" data-abierto={abierto}>
        <div className="border-t border-border p-2.5">
          <div className="mb-2 flex flex-wrap gap-1">
            {([1, 6, 12] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() =>
                  setCant(Object.fromEntries(tallas.map((t) => [t.talla, n])))
                }
                className="press min-h-11 flex-1 rounded-md border border-border bg-card text-[11px] font-semibold text-muted-foreground active:border-azure active:bg-azure-soft"
              >
                {n === 12 ? "Docena" : `${n} c/talla`}
              </button>
            ))}
          </div>
          <ul className="divide-y divide-border overflow-hidden rounded-md border border-border">
            {tallas.map((t) => {
              const n = cant[t.talla] ?? 0;
              return (
                <li
                  key={t.talla}
                  className={`flex items-center gap-2 px-2.5 py-1.5 ${n > 0 ? "bg-azure-soft" : ""}`}
                >
                  <span className="w-10 text-[12px] font-semibold text-foreground">{t.talla}</span>
                  <span className="flex-1 text-[11px] text-muted-foreground">
                    {formatoMXN(t.precio)}
                  </span>
                  <span className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => setCant((c) => ({ ...c, [t.talla]: Math.max(0, n - 1) }))}
                      disabled={n === 0}
                      aria-label={`Quitar talla ${t.talla}`}
                      className="press grid size-8 place-items-center rounded text-muted-foreground disabled:opacity-25"
                    >
                      <Minus className="size-3.5" strokeWidth={2.5} />
                    </button>
                    <span className="w-7 text-center text-[13px] font-semibold">{n || ""}</span>
                    <button
                      type="button"
                      onClick={() => setCant((c) => ({ ...c, [t.talla]: Math.min(99, n + 1) }))}
                      aria-label={`Agregar talla ${t.talla}`}
                      className="press grid size-8 place-items-center rounded text-azure"
                    >
                      <Plus className="size-3.5" strokeWidth={2.5} />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            disabled={piezas === 0}
            onClick={() => {
              onElegir(prenda, cant);
              setAbierto(false);
              setCant({});
            }}
            className="press cta-primario mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
          >
            <Check className="size-4" strokeWidth={3} />
            Agregar {piezas > 0 ? `${piezas} pzas · ${formatoMXN(importe)}` : ""}
          </button>
        </div>
      </div>
    </div>
  );
}
