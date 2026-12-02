import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, FileUp, Smartphone, TriangleAlert, X } from "lucide-react";
import QRCode from "qrcode";

import { leerPedidoDeArchivo } from "@/server/pedido-desde-archivo/leer";
import type {
  ArchivoParaLeer,
  CandidatoSku,
  RenglonLeido,
  ResultadoLectura,
} from "@/lib/pedido-desde-archivo/tipos";
import { consultarLogo, destinoDeSubida, nuevaSesion } from "@/lib/relay-logo";
import { conTopeDelSondeo } from "@/lib/destino-de-subida";
import { PRENDAS, fotoDe, tallasQueSeOfrecen, type Prenda } from "@/lib/catalogo-oficial";
import { listaValida } from "@/lib/precios";
import { precioDelRenglon } from "@/server/pedidos/precio-vivo";
import { SIN_VERIFICAR } from "@/lib/existencia";
import { usePedido } from "@/lib/pedido-erp";
import type { RenglonTalla } from "@/lib/calculo";
import "./pedido-desde-archivo.css";

/* v49 · EL PEDIDO DESDE UNA FOTO O UN DOCUMENTO (Diego, 2026-12-02).
 *
 * La cámara junto al buscador abre esta hoja: «Subir documento» (imagen, PDF,
 * Word, Excel) o «Tomar captura con dispositivo móvil» (QR por el MISMO relevo
 * del logotipo, con `?modo=pedido`). Lo leído se revisa en «Esto leí del
 * pedido» y solo lo resuelto (modelo + talla + piezas + precio) entra al
 * carrito, por `agregarPartida`, el mismo camino de «Al carrito». Lo que no
 * se resolvió se queda listado como pendiente: nunca se agrega en silencio.
 * Los montos los recalcula el servidor al cobrar, como cualquier partida. */

/** Lo que se acepta en «Subir documento». */
export const ACCEPT_DEL_PEDIDO =
  "image/*,application/pdf,.pdf,.doc,.docx,.xls,.xlsx,.csv,application/msword," +
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document," +
  "application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv";

const EXTENSIONES = /\.(png|jpe?g|webp|heic|heif|gif|bmp|tiff?|pdf|docx?|xlsx?|csv)$/i;
/** Tope del archivo: el servidor recibe el base64 en el cuerpo de la petición. */
const MAX_BYTES = 8 * 1024 * 1024;
const SONDEO_MS = 2000;

type Fase =
  | { t: "menu" }
  | { t: "qr" }
  | { t: "leyendo"; nombre: string }
  | { t: "revision"; r: ResultadoLectura }
  | { t: "error"; mensaje: string };

/** Lo que la colaboradora decide por renglón. */
type Decision = { modelo: string | null; talla: string | null; piezas: number };

const porSku = new Map(PRENDAS.map((p) => [p.sku, p] as const));

function miniDe(c: Pick<CandidatoSku, "modelo" | "foto">): string | null {
  const f = fotoDe(c.foto || porSku.get(c.modelo)?.foto || c.modelo);
  return f?.mini ?? null;
}

function tallasDe(modelo: string, candidatos: CandidatoSku[]): string[] {
  const c = candidatos.find((x) => x.modelo === modelo);
  const p = porSku.get(modelo);
  const delCatalogo = p ? tallasQueSeOfrecen(p) : [];
  if (c && c.tallasDisponibles.length > 0) {
    return delCatalogo.length > 0
      ? c.tallasDisponibles.filter((t) => delCatalogo.includes(t))
      : c.tallasDisponibles;
  }
  return delCatalogo;
}

function errorHonesto(e: unknown): string {
  const m = e instanceof Error ? e.message : "";
  if (typeof navigator !== "undefined" && navigator.onLine === false)
    return "Sin conexión: la tablet no tiene internet. Revisa la red y vuelve a intentarlo.";
  if (/fetch|network|red|failed/i.test(m))
    return "No se pudo hablar con el servidor para leer el pedido. Revisa la conexión y vuelve a intentarlo.";
  return "No se pudo leer el pedido. Vuelve a intentarlo o captúralo en el catálogo.";
}

function leerComoBase64(file: File): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const fr = new FileReader();
    fr.onload = () => {
      const s = String(fr.result ?? "");
      resolver(s.slice(s.indexOf(",") + 1));
    };
    fr.onerror = () => rechazar(new Error("No se pudo abrir el archivo."));
    fr.readAsDataURL(file);
  });
}

/** La cámara junto al buscador del catálogo, con su hoja. */

/** Los tipos que el lector acepta (src/server/pedido-desde-archivo/leer.ts). El
 *  navegador a veces no dice el tipo (o dice otro para .csv): se decide por la
 *  extensión. Sin tipo aceptado → null y la pantalla lo dice. */
const POR_EXTENSION = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xls: "application/vnd.ms-excel",
  csv: "text/csv",
  txt: "text/plain",
} as const;
type MimeAceptado = (typeof POR_EXTENSION)[keyof typeof POR_EXTENSION];
const ACEPTADOS = new Set<string>(Object.values(POR_EXTENSION));
function mimeAceptado(a: ArchivoParaLeer): MimeAceptado | null {
  if (ACEPTADOS.has(a.mime)) return a.mime as MimeAceptado;
  const ext = a.nombre.toLowerCase().split(".").pop() ?? "";
  return (POR_EXTENSION as Record<string, MimeAceptado>)[ext] ?? null;
}

export function BotonPedidoDesdeArchivo({
  onAgregado,
}: {
  onAgregado: (piezas: number, partidas: number) => void;
}) {
  const [abierta, setAbierta] = useState(false);
  return (
    <>
      <button
        type="button"
        className="grid size-[50px] shrink-0 place-items-center rounded-[var(--tela-radio-s)] border border-[var(--tela-borde)] bg-[var(--tela-papel)] text-[var(--tela-navy)]"
        aria-label="Levantar el pedido desde una foto o un documento"
        title="Pedido desde foto o documento"
        data-testid="pedido-desde-foto"
        onClick={() => setAbierta(true)}
      >
        <Camera className="size-6" aria-hidden />
      </button>
      {abierta && <PedidoDesdeArchivo onCerrar={() => setAbierta(false)} onAgregado={onAgregado} />}
    </>
  );
}

export function PedidoDesdeArchivo({
  onCerrar,
  onAgregado,
}: {
  onCerrar: () => void;
  /** Cuántas piezas entraron, para el aviso del catálogo. */
  onAgregado: (piezas: number, partidas: number) => void;
}) {
  const [fase, setFase] = useState<Fase>({ t: "menu" });
  const input = useRef<HTMLInputElement | null>(null);
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onCerrar]);

  async function leer(archivo: ArchivoParaLeer) {
    setFase({ t: "leyendo", nombre: archivo.nombre });
    const mime = mimeAceptado(archivo);
    if (!mime) {
      setFase({
        t: "error",
        mensaje:
          "Ese formato no lo leo. Súbelo como foto (JPG o PNG), PDF, Word (.docx) o Excel (.xlsx o .csv).",
      });
      return;
    }
    try {
      const r = await leerPedidoDeArchivo({ data: { ...archivo, mime } });
      if (!vivo.current) return;
      if (r.renglones.length === 0) {
        setFase({
          t: "error",
          mensaje:
            r.aviso ??
            "No encontré prendas en el archivo. Revisa que se lean modelo, talla y piezas, o captúralo en el catálogo.",
        });
        return;
      }
      setFase({ t: "revision", r });
    } catch (e) {
      if (vivo.current) setFase({ t: "error", mensaje: errorHonesto(e) });
    }
  }

  async function alElegirArchivo(file: File | undefined) {
    if (!file) return;
    if (!EXTENSIONES.test(file.name) && !/^image\//.test(file.type)) {
      setFase({
        t: "error",
        mensaje: `«${file.name}» no es un formato que se pueda leer. Sube una imagen, un PDF, un Word o un Excel.`,
      });
      return;
    }
    if (file.size === 0) {
      setFase({ t: "error", mensaje: `«${file.name}» está vacío.` });
      return;
    }
    if (file.size > MAX_BYTES) {
      setFase({
        t: "error",
        mensaje: `«${file.name}» pesa más de 8 MB. Toma la foto más de cerca o exporta un archivo más ligero.`,
      });
      return;
    }
    try {
      const base64 = await leerComoBase64(file);
      await leer({ nombre: file.name, mime: file.type || "application/octet-stream", base64 });
    } catch {
      setFase({
        t: "error",
        mensaje: `No se pudo abrir «${file.name}». Intenta con otro archivo.`,
      });
    }
  }

  return (
    <div
      className="pda-velo"
      onClick={(e) => e.target === e.currentTarget && fase.t !== "leyendo" && onCerrar()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pda-titulo"
        className="pda-hoja pop-in"
        data-testid="pedido-desde-archivo"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="pda-titulo" className="pda-titulo">
            {fase.t === "revision"
              ? "Esto leí del pedido"
              : fase.t === "qr"
                ? "Foto del pedido con el celular"
                : "Levantar el pedido desde una foto o un documento"}
          </h2>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="grid size-11 shrink-0 place-items-center rounded-full border border-border"
          >
            <X className="size-5" />
          </button>
        </div>

        {fase.t === "menu" && (
          <>
            <p className="mt-1 text-sm text-muted-foreground">
              Lo que se lea lo revisas antes de que entre al carrito.
            </p>
            <div className="pda-opciones">
              <button
                type="button"
                className="pda-opcion"
                data-testid="pda-subir-documento"
                onClick={() => input.current?.click()}
              >
                <FileUp aria-hidden />
                <strong>Subir documento</strong>
                <span className="text-sm text-muted-foreground">
                  Foto, PDF, Word (.doc, .docx) o Excel (.xls, .xlsx, .csv).
                </span>
              </button>
              <button
                type="button"
                className="pda-opcion"
                data-testid="pda-con-celular"
                onClick={() => setFase({ t: "qr" })}
              >
                <Smartphone aria-hidden />
                <strong>Tomar captura con dispositivo móvil</strong>
                <span className="text-sm text-muted-foreground">
                  Escanea un código con tu celular y toma la foto de la hoja del pedido.
                </span>
              </button>
            </div>
            <input
              ref={input}
              type="file"
              hidden
              accept={ACCEPT_DEL_PEDIDO}
              data-testid="pda-archivo"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                void alElegirArchivo(f);
              }}
            />
          </>
        )}

        {fase.t === "qr" && (
          <QrDelPedido
            onFoto={(dataUrl, nombre) => {
              const m = /^data:([^;]+);base64,/.exec(dataUrl);
              void leer({
                nombre,
                mime: m?.[1] ?? "image/jpeg",
                base64: dataUrl.slice(dataUrl.indexOf(",") + 1),
              });
            }}
            onVolver={() => setFase({ t: "menu" })}
          />
        )}

        {fase.t === "leyendo" && (
          <div className="pda-leyendo" role="status" aria-live="polite" data-testid="pda-leyendo">
            <div className="pda-hoja-leida" aria-hidden />
            <p className="font-semibold">Leyendo el pedido…</p>
            <p className="text-sm text-muted-foreground">
              {fase.nombre}: buscando modelo, color, talla y piezas de cada renglón.
            </p>
          </div>
        )}

        {fase.t === "error" && (
          <div className="mt-4 grid gap-3" role="alert" data-testid="pda-error">
            <p className="flex items-start gap-2 rounded-lg border border-destructive p-3 text-sm">
              <TriangleAlert className="size-5 shrink-0 text-destructive" aria-hidden />
              {fase.mensaje}
            </p>
            <button
              type="button"
              className="btn-tela-secundario min-h-11 justify-self-start rounded-lg border border-border px-4"
              onClick={() => setFase({ t: "menu" })}
            >
              Intentar de nuevo
            </button>
          </div>
        )}

        {fase.t === "revision" && (
          <Revision
            r={fase.r}
            onAgregado={(piezas, partidas) => {
              onAgregado(piezas, partidas);
              onCerrar();
            }}
          />
        )}
      </div>
    </div>
  );
}

/* ── EL CELULAR: el mismo relevo del logotipo, en una sesión propia ──────────
 * La sesión es nueva y solo de esta hoja, así que el oyente de fondo del
 * logotipo (`OyenteDelRelevo`, que escucha la sesión del pedido) nunca la ve,
 * y una foto del pedido nunca termina en la cola de logotipos. */
function QrDelPedido({
  onFoto,
  onVolver,
}: {
  onFoto: (dataUrl: string, nombre: string) => void;
  onVolver: () => void;
}) {
  const [sesion] = useState(() => nuevaSesion());
  const destino = useMemo(() => {
    const d = destinoDeSubida(sesion, undefined, true);
    return { ...d, url: `${d.url}?modo=pedido` };
  }, [sesion]);
  const [qr, setQr] = useState<string | null>(null);
  const [falla, setFalla] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    QRCode.toDataURL(destino.url, { margin: 1, width: 520 })
      .then((u) => vivo && setQr(u))
      .catch(() => vivo && setFalla("No se pudo dibujar el código."));
    return () => {
      vivo = false;
    };
  }, [destino.url]);

  useEffect(() => {
    let vivo = true;
    let id = 0;
    const preguntar = async () => {
      try {
        const r = await conTopeDelSondeo(consultarLogo({ data: { sesion } }));
        if (!vivo) return;
        setFalla(null);
        if (r.listo) {
          onFoto(r.dataUrl, r.nombre || "foto-del-pedido.jpg");
          return;
        }
      } catch {
        if (vivo) setFalla("La tablet no está alcanzando al servidor; sigo intentando.");
      }
      if (vivo) id = window.setTimeout(() => void preguntar(), SONDEO_MS);
    };
    id = window.setTimeout(() => void preguntar(), SONDEO_MS);
    return () => {
      vivo = false;
      window.clearTimeout(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- una sola escucha por sesión
  }, [sesion]);

  return (
    <div className="mt-3 text-center" data-testid="pda-qr">
      <p className="text-sm text-muted-foreground">
        Escanéalo con tu celular, toma la foto de la hoja del pedido y aquí aparece.
      </p>
      {qr ? (
        <img src={qr} alt="Código para tomar la foto del pedido" className="pda-qr" />
      ) : (
        <div className="pda-qr" aria-hidden />
      )}
      <p className="mt-2 break-all text-xs text-muted-foreground" data-testid="pda-qr-url">
        {destino.url}
      </p>
      {destino.aviso && <p className="mt-2 text-xs text-warning-foreground">{destino.aviso}</p>}
      <p className="mt-3 inline-flex items-center gap-2 text-sm font-semibold" role="status">
        <Camera className="size-4 text-primary" aria-hidden /> Esperando la foto del celular…
      </p>
      {falla && <p className="mt-1 text-xs text-destructive">{falla}</p>}
      <div className="mt-3">
        <button
          type="button"
          className="min-h-11 rounded-lg border border-border px-4"
          onClick={onVolver}
        >
          Atrás
        </button>
      </div>
    </div>
  );
}

/* ── «ESTO LEÍ DEL PEDIDO» ─────────────────────────────────────────────────── */
function Revision({
  r,
  onAgregado,
}: {
  r: ResultadoLectura;
  onAgregado: (piezas: number, partidas: number) => void;
}) {
  const { encabezado, agregarPartida } = usePedido();
  const lista = listaValida(encabezado.lista);
  const [decisiones, setDecisiones] = useState<Record<string, Decision>>(() =>
    Object.fromEntries(
      r.renglones.map((x) => {
        const modelo = x.elegido ?? (x.candidatos.length === 1 ? x.candidatos[0]!.modelo : null);
        const tallas = modelo ? tallasDe(modelo, x.candidatos) : [];
        const talla = x.talla && tallas.includes(x.talla) ? x.talla : null;
        return [x.id, { modelo, talla, piezas: Math.max(0, x.piezas ?? 0) }];
      }),
    ),
  );
  const cambiar = (id: string, d: Partial<Decision>) =>
    setDecisiones((s) => ({ ...s, [id]: { ...s[id]!, ...d } }));

  /** Por qué un renglón todavía no puede entrar; `null` = listo. */
  const faltaDe = (x: RenglonLeido): string | null => {
    const d = decisiones[x.id]!;
    if (!d.modelo) return "Elige cuál prenda es.";
    const prenda = porSku.get(d.modelo);
    if (!prenda) return "El modelo no está en el catálogo de la sucursal.";
    if (!d.talla) return "Elige la talla.";
    if (!(d.piezas > 0)) return "Escribe cuántas piezas.";
    if (precioDelRenglon(null, prenda.sku, d.talla, lista).precio <= 0)
      return `La talla ${d.talla} no tiene precio en esta lista.`;
    return null;
  };
  const listos = r.renglones.filter((x) => faltaDe(x) === null);
  const pendientes = r.renglones.filter((x) => faltaDe(x) !== null);
  const piezasListas = listos.reduce((a, x) => a + decisiones[x.id]!.piezas, 0);

  function agregar() {
    /* Una partida por modelo, como la ficha: varias tallas del mismo modelo
     * viajan juntas. */
    const porModelo = new Map<string, { prenda: Prenda; renglones: RenglonTalla[] }>();
    for (const x of listos) {
      const d = decisiones[x.id]!;
      const prenda = porSku.get(d.modelo!)!;
      const talla = d.talla!;
      const g = porModelo.get(prenda.sku) ?? { prenda, renglones: [] };
      const previo = g.renglones.find((y) => y.talla === talla);
      if (previo) previo.cantidad += d.piezas;
      else
        g.renglones.push({
          sku: `${prenda.sku}-${talla}`,
          talla,
          cantidad: d.piezas,
          precio: precioDelRenglon(null, prenda.sku, talla, lista).precio,
          manga: "Original",
          recorte: false,
          elecciones: {},
          disponibilidad: SIN_VERIFICAR,
        });
      porModelo.set(prenda.sku, g);
    }
    for (const { prenda, renglones } of porModelo.values()) {
      agregarPartida({
        modelo: prenda.sku,
        descripcion: prenda.descripcion,
        color: prenda.color,
        genero: prenda.genero || "NA",
        material: prenda.material,
        mangaBase: prenda.manga,
        lista,
        mc: false,
        renglones,
        costoCintas: 0,
      });
    }
    onAgregado(piezasListas, porModelo.size);
  }

  return (
    <div className="mt-3 grid gap-3" data-testid="pda-revision">
      {r.aviso && (
        <p className="rounded-lg border border-warning p-2 text-sm text-warning-foreground">
          {r.aviso}
        </p>
      )}
      <ul className="grid gap-3">
        {r.renglones.map((x) => {
          const d = decisiones[x.id]!;
          const falta = faltaDe(x);
          const elegido = d.modelo
            ? (x.candidatos.find((c) => c.modelo === d.modelo) ?? null)
            : null;
          const ambiguo = x.candidatos.length > 1 && !x.elegido;
          const tallas = d.modelo ? tallasDe(d.modelo, x.candidatos) : [];
          const duda = x.dudas.length > 0 || falta !== null;
          return (
            <li
              key={x.id}
              className="pda-renglon"
              data-duda={duda}
              data-testid="pda-renglon"
              data-listo={falta === null}
            >
              <p className="text-xs text-muted-foreground">
                Decía: <q className="font-medium text-foreground">{x.textoOriginal}</q>
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Leí: {x.piezas ?? "¿?"} pzas · talla {x.talla ?? "¿?"} · color {x.color || "¿?"}
              </p>
              {x.dudas.map((m) => (
                <p key={m} className="mt-1 flex items-start gap-1 text-sm text-warning-foreground">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {m}
                </p>
              ))}

              {ambiguo || !elegido ? (
                x.candidatos.length > 0 ? (
                  <div className="pda-candidatos" role="group" aria-label="¿Cuál prenda es?">
                    {x.candidatos.map((c) => {
                      const mini = miniDe(c);
                      return (
                        <button
                          key={c.modelo}
                          type="button"
                          className="pda-candidato"
                          aria-pressed={d.modelo === c.modelo}
                          data-testid="pda-candidato"
                          onClick={() => {
                            const ts = tallasDe(c.modelo, x.candidatos);
                            cambiar(x.id, {
                              modelo: c.modelo,
                              talla: d.talla && ts.includes(d.talla) ? d.talla : null,
                            });
                          }}
                        >
                          {mini ? (
                            <img src={mini} alt="" className="pda-mini" loading="lazy" />
                          ) : (
                            <span className="pda-mini pda-sin-foto">Foto pendiente</span>
                          )}
                          <span className="font-semibold">{c.modelo}</span>
                          <span className="line-clamp-2 text-muted-foreground">
                            {[c.descripcion, c.color].filter(Boolean).join(" · ")}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-destructive">
                    No encontré ninguna prenda del catálogo que se parezca.
                  </p>
                )
              ) : (
                <div className="mt-2 flex items-center gap-3">
                  {miniDe(elegido) ? (
                    <img src={miniDe(elegido)!} alt="" className="pda-mini pda-mini--chica" />
                  ) : (
                    <span className="pda-mini pda-mini--chica pda-sin-foto">Foto pendiente</span>
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold">{elegido.modelo}</p>
                    <p className="text-sm text-muted-foreground">
                      {[elegido.descripcion, elegido.color].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                </div>
              )}

              {d.modelo && (
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-sm">
                    Talla
                    <select
                      className="pda-campo"
                      value={d.talla ?? ""}
                      data-testid="pda-talla"
                      onChange={(e) => cambiar(x.id, { talla: e.target.value || null })}
                    >
                      <option value="">Elige…</option>
                      {tallas.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    Piezas
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      className="pda-campo w-24"
                      value={d.piezas || ""}
                      data-testid="pda-piezas"
                      onChange={(e) =>
                        cambiar(x.id, {
                          piezas: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                        })
                      }
                    />
                  </label>
                </div>
              )}
              {falta && (
                <p className="mt-2 text-sm font-semibold text-warning-foreground">
                  Pendiente: {falta}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      {pendientes.length > 0 && (
        <p className="text-sm text-muted-foreground" data-testid="pda-pendientes">
          {pendientes.length === 1
            ? "1 renglón pendiente no entra al carrito hasta que lo resuelvas."
            : `${pendientes.length} renglones pendientes no entran al carrito hasta que los resuelvas.`}
        </p>
      )}
      <button
        type="button"
        className="btn-tela-primario min-h-12 rounded-xl bg-primary px-5 font-semibold text-primary-foreground disabled:opacity-50"
        disabled={listos.length === 0}
        data-testid="pda-agregar"
        onClick={agregar}
      >
        {piezasListas === 1
          ? "Agregar 1 prenda al carrito"
          : `Agregar ${piezasListas} prendas al carrito`}
      </button>
    </div>
  );
}
