import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bot, Check, ImageOff, ImageUp, Loader2, Mic, MicOff, Minus, Plus, Send,
  Search, ShoppingCart, Sparkles,
} from "lucide-react";
import { fotoDe } from "@/lib/fotos";
import type { Lista, Prenda } from "@/lib/catalogo-oficial";
import { formatoMXN, listaValida } from "@/lib/precios";
import { POSICION_DEFAULT, POSICIONES_PREVIA } from "@/lib/bordado";
import { urlArteLogo } from "@/lib/logos-norte-url";
import type { FilaLogo, Sugerencias } from "@/lib/logos-busqueda";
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
    // "pedirLogo" no aplica nada por su cuenta: lleva a la pantalla de bordado
    // para que la prenda se vea, y espera el toque de la vendedora.
    if (r.accion?.tipo === "pedirLogo") onIrBordado?.();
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

  /* El toque que pone el logotipo. Es el tercero de los seis taps intocables
   * (elegir logo/texto): RENO propone, la vendedora elige, y solo entonces se
   * escribe en el pedido. Se replica a las demás tallas del renglón, que es lo
   * que pasa el 95 % de las veces; en el paso 3 se puede abrir el caso
   * especial de una talla con otro logo. */
  function aplicarLogo(
    fila: FilaLogo,
    posiciones: string[],
    tipoLogo: string | null,
    tamano: string | null,
  ) {
    const p = partidas[partidas.length - 1];
    if (!p) return;
    const renglon = p.renglones.find((x) => x.cantidad > 0);
    if (!renglon) return;
    const claves = posiciones.length > 0 ? posiciones : [POSICION_DEFAULT.clave];
    const talla: "chico" | "mediano" | "grande" =
      tamano === "grande" ? "grande" : tamano === "mediano" ? "mediano" : "chico";
    for (const clave of claves) {
      setEleccion(p.id, renglon.sku, clave, {
        ...ELECCION_INICIAL,
        logo: fila[0],
        logoNombre: fila[1],
        arteDelCliente: false,
        tipo: tipoLogo ?? "Bordado",
        tamano: talla,
      });
    }
    const donde = claves
      .map((c) => POSICIONES_PREVIA.find((x) => x.clave === c)?.nombre ?? c)
      .join(", ")
      .toLowerCase();
    setMsjs((m) => [
      ...m,
      { de: "cliente", texto: `El logotipo ${fila[1]}` },
      {
        de: "reno",
        texto:
          `Puesto: ${fila[1]} en ${donde}, tamaño ${talla}, ${(tipoLogo ?? "Bordado").toLowerCase()}. ` +
          `Ya se ve sobre ${p.descripcion.toLowerCase()} en la pantalla. Cuando lo tengas, toca GENERAR MI BORDADO ` +
          `PERSONALIZADO y te lo muestro vista por vista para que el cliente lo firme.` +
          (fila[3] === 0
            ? ` Un aviso honesto: de este logotipo (${fila[0]}) el taller tiene la digitalización, pero su arte todavía no está publicado, así que en la vista previa sale el recuadro sin imagen.`
            : ""),
        chips: ["Ponlo también en la espalda", "Hazlo grande", "Así está bien"],
      },
    ]);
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

            {m.accion?.tipo === "pedirLogo" && (
              <SelectorLogos
                consulta={m.accion.consulta}
                cliente={encabezado.cliente}
                registrado={encabezado.registrado}
                {...(onSubirLogo ? { onSubirLogo } : {})}
                onElegir={(fila) =>
                  aplicarLogo(
                    fila,
                    (m.accion as { posiciones: string[] }).posiciones,
                    (m.accion as { tipoLogo: string | null }).tipoLogo,
                    (m.accion as { tamano: string | null }).tamano,
                  )
                }
              />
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

/* ── Selector de logotipos dentro del chat ────────────────────────────────
 *
 * Por qué se elige tocando y no dictando: el índice real trae 26 859
 * logotipos y muchos comparten descripción ("IMSS" son decenas de claves
 * distintas). Que RENO resolviera "el de IMSS" por su cuenta sería adivinar
 * cuál, y el bordado se produce con la clave, no con el nombre. Así que RENO
 * propone en tres grupos, cada uno etiquetado por lo que realmente es, y la
 * vendedora toca. El índice pesa 1.4 MB: se carga solo aquí, cuando ya se
 * pidió un bordado, nunca en el arranque.
 */
function SelectorLogos({
  consulta,
  cliente,
  registrado,
  onElegir,
  onSubirLogo,
}: {
  consulta: string | null;
  cliente: string;
  registrado: boolean;
  onElegir: (fila: FilaLogo) => void;
  onSubirLogo?: () => void;
}) {
  const [sug, setSug] = useState<Sugerencias | null>(null);
  const [q, setQ] = useState(consulta ?? "");
  const [filas, setFilas] = useState<FilaLogo[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [puesto, setPuesto] = useState("");

  useEffect(() => {
    let vivo = true;
    import("@/lib/logos-busqueda").then((m) => {
      if (vivo) setSug(m.sugerirLogos(cliente, consulta, registrado));
    });
    return () => {
      vivo = false;
    };
  }, [cliente, consulta, registrado]);

  useEffect(() => {
    const t = q.trim();
    if (t.length < 2 || t === (consulta ?? "").trim()) {
      setFilas(null);
      return;
    }
    let vivo = true;
    setBuscando(true);
    const id = window.setTimeout(() => {
      import("@/lib/logos-busqueda")
        .then((m) => vivo && setFilas(m.buscarLogos(t, 8)))
        .finally(() => vivo && setBuscando(false));
    }, 180);
    return () => {
      vivo = false;
      window.clearTimeout(id);
    };
  }, [q, consulta]);

  function elegir(f: FilaLogo) {
    setPuesto(f[0]);
    onElegir(f);
  }

  const grupos: Array<{ titulo: string; nota?: string; filas: FilaLogo[] }> =
    filas !== null
      ? [{ titulo: `Resultados de «${q.trim()}»`, filas }]
      : sug
        ? [
            ...(sug.suyos.length > 0
              ? [{ titulo: `Logotipos de ${cliente}`, nota: "Ya digitalizados: no se vuelven a cobrar.", filas: sug.suyos }]
              : []),
            ...(sug.coincidencias.length > 0
              ? [{ titulo: `Coincidencias con «${(consulta ?? "").toUpperCase()}»`, filas: sug.coincidencias }]
              : []),
            ...(sug.catalogo.length > 0
              ? [
                  {
                    titulo: "Del catálogo, con arte publicado",
                    nota: registrado
                      ? `No hay logotipos a nombre de ${cliente} en el índice. Estos son del catálogo general; si el del cliente no está, súbelo.`
                      : "El cliente no viene de la base, así que no tiene logotipos propios. Busca por nombre o súbelo.",
                    filas: sug.catalogo,
                  },
                ]
              : []),
          ]
        : [];

  return (
    <div className="mt-2.5 rounded-lg border border-border bg-card p-2.5">
      <label className="flex items-center gap-2 rounded-md border border-border bg-secondary/40 px-2.5">
        <Search className="size-3.5 shrink-0 text-muted-foreground" />
        <input
          value={q}
          onChange={(ev) => setQ(ev.target.value)}
          placeholder="Buscar logotipo por nombre o clave"
          className="min-h-10 w-full bg-transparent text-[12px] text-foreground outline-none placeholder:text-muted-foreground"
        />
        {buscando && <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" />}
      </label>

      {sug === null && (
        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Loader2 className="size-3 animate-spin" />
          Abriendo el índice de logotipos…
        </p>
      )}

      {grupos.map((g) => (
        <div key={g.titulo} className="mt-2.5">
          <p className="text-[10px] font-bold tracking-[0.1em] text-muted-foreground uppercase">
            {g.titulo}
          </p>
          {g.nota && <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{g.nota}</p>}
          <ul className="mt-1.5 space-y-1">
            {g.filas.map((f) => (
              <li key={f[0]}>
                <button
                  type="button"
                  onClick={() => elegir(f)}
                  className={`press flex w-full items-center gap-2.5 rounded-md border p-1.5 text-left ${
                    puesto === f[0] ? "border-success bg-success/10" : "border-border bg-card"
                  }`}
                >
                  {f[3] === 1 ? (
                    <img
                      src={urlArteLogo(f[0])}
                      alt=""
                      loading="lazy"
                      onError={(ev) => {
                        (ev.currentTarget as HTMLImageElement).style.visibility = "hidden";
                      }}
                      className="size-10 shrink-0 rounded border border-border bg-white object-contain p-0.5"
                    />
                  ) : (
                    <span
                      title="Arte pendiente de publicar"
                      className="grid size-10 shrink-0 place-items-center rounded border border-dashed border-border bg-secondary/50"
                    >
                      <ImageOff className="size-3.5 text-muted-foreground/70" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-1 block text-[12px] font-semibold text-foreground">
                      {f[1]}
                    </span>
                    <span className="line-clamp-1 block text-[11px] text-muted-foreground">
                      {f[2]}
                    </span>
                    <span className="block font-mono text-[10px] text-muted-foreground">
                      {f[0]}
                      {f[3] === 0 && " · arte pendiente"}
                    </span>
                  </span>
                  {puesto === f[0] ? (
                    <Check className="size-4 shrink-0 text-success" strokeWidth={3} />
                  ) : (
                    <span className="shrink-0 text-[11px] font-semibold text-azure">Poner</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {sug !== null && grupos.length === 0 && (
        <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
          No encontré nada con eso entre los {sug.total.toLocaleString("es-MX")} logotipos del
          índice. Escribe otra palabra o sube el arte del cliente.
        </p>
      )}

      {onSubirLogo && (
        <button
          type="button"
          onClick={onSubirLogo}
          className="press mt-2.5 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-md border border-border bg-card text-[12px] font-semibold text-foreground"
        >
          <ImageUp className="size-4" />
          El logotipo es nuevo: subirlo
        </button>
      )}
    </div>
  );
}
