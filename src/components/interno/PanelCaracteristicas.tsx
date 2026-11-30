import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, History, Loader2, Trash2, Undo2, Upload } from "lucide-react";

import { PRENDAS, type Prenda } from "@/lib/catalogo-oficial";
import { fotoDe } from "@/lib/fotos";
import type { VistaDeLaPrenda } from "@/lib/mapa-de-posiciones";
import type { Punto } from "@/lib/avisos-prenda/geometria";
import {
  CARACTERISTICAS_REGISTRADAS,
  caracteristicasDelModelo,
  definicionDe,
  plantillaDe,
  TIPOS_DE_CARACTERISTICA,
  vistaPreviaDelMensaje,
  type Caracteristica,
  type Severidad,
  type TipoDeCaracteristica,
} from "@/lib/avisos-prenda/motor";
import {
  combinarCaracteristicas,
  FORMATO_DEL_ARCHIVO,
  idNuevo,
  type ArchivoDeCaracteristicas,
  type CaracteristicaPublicada,
  type RegistroDeHistorial,
} from "@/lib/avisos-prenda/publicadas";
import {
  olvidarCaracteristicasVigentes,
  RUTA_CARACTERISTICAS,
  type RespuestaDeCaracteristicas,
} from "@/lib/avisos-prenda/vigentes";
import {
  entrarAlPanelDeCaracteristicas,
  historialDeCaracteristicas,
  importarCaracteristicas,
  publicarCaracteristica,
} from "@/server/caracteristicas/panel";
import { LienzoDePoligono } from "./LienzoDePoligono";

/* /interno/caracteristicas · el panel donde Roberto, Diseño o Diego cargan
 * dónde está cada doblez, costura, bolsa o cierre de cada prenda (v44 P7).
 * Lo publicado aplica en el estudio sin volver a desplegar: el estudio lo
 * leerá con `caracteristicasVigentes(sku)` (otra ola lo conecta). */

const ls = {
  leer(k: string): string {
    try {
      return localStorage.getItem(k) ?? "";
    } catch {
      return "";
    }
  },
  poner(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* sin almacenamiento: sólo no se recuerda */
    }
  },
};
const ss = {
  leer(k: string): string {
    try {
      return sessionStorage.getItem(k) ?? "";
    } catch {
      return "";
    }
  },
  poner(k: string, v: string) {
    try {
      sessionStorage.setItem(k, v);
    } catch {
      /* idem */
    }
  },
};

const SEVERIDADES: { id: Severidad; nombre: string }[] = [
  { id: "informativo", nombre: "Informativo" },
  { id: "importante", nombre: "Importante (pide confirmación)" },
  { id: "impide", nombre: "Impide (detiene el pedido)" },
];

const hoy = () => new Date().toISOString().slice(0, 10);

/** Los modelos con foto (las mismas del estudio, `fotoDe`). */
const MODELOS: Prenda[] = (() => {
  const vistos = new Set<string>();
  return PRENDAS.filter((p) => {
    if (vistos.has(p.sku) || !fotoDe(p.sku)) return false;
    vistos.add(p.sku);
    return true;
  });
})();

const ENTRADA =
  "min-h-11 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground outline-none focus:border-primary";
const BOTON =
  "press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-3 text-sm font-semibold text-foreground disabled:opacity-40";
const PRIMARIO =
  "press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-primary bg-primary px-4 text-sm font-bold text-primary-foreground disabled:opacity-40";
const ETIQUETA = "text-[11px] font-bold tracking-[0.12em] text-muted-foreground uppercase";

type Aviso = { tipo: "ok" | "error"; texto: string; detalle?: string[] | undefined } | null;

export function PanelCaracteristicas() {
  /* ── ENTRADA ─────────────────────────────────────────────────────────── */
  const [clave, setClave] = useState("");
  const [entrado, setEntrado] = useState(false);
  const [avisoAlmacen, setAvisoAlmacen] = useState<string | null>(null);
  const [almacen, setAlmacen] = useState<string>("");
  const [publicadoPor, setPublicadoPor] = useState("");
  const [aviso, setAviso] = useState<Aviso>(null);
  const [ocupado, setOcupado] = useState(false);

  const entrar = useCallback(async (c: string) => {
    setOcupado(true);
    try {
      const r = await entrarAlPanelDeCaracteristicas({ data: { clave: c } });
      if (!r.ok) {
        setAviso({ tipo: "error", texto: r.error });
        return;
      }
      ss.poner("caracteristicas:clave", c);
      setEntrado(true);
      setAlmacen(r.almacen);
      setAvisoAlmacen(r.aviso);
      setAviso(null);
    } catch (e) {
      setAviso({ tipo: "error", texto: `El servidor no contestó (${(e as Error).message}).` });
    } finally {
      setOcupado(false);
    }
  }, []);

  useEffect(() => {
    setPublicadoPor(ls.leer("caracteristicas:nombre"));
    const c = ss.leer("caracteristicas:clave");
    if (c) {
      setClave(c);
      void entrar(c);
    }
  }, [entrar]);

  /* ── LO PUBLICADO ────────────────────────────────────────────────────── */
  const [publicadas, setPublicadas] = useState<CaracteristicaPublicada[]>([]);
  const [version, setVersion] = useState(0);
  const recargar = useCallback(async () => {
    olvidarCaracteristicasVigentes();
    try {
      const r = await fetch(RUTA_CARACTERISTICAS, { cache: "no-store" });
      const j = (await r.json()) as RespuestaDeCaracteristicas;
      if (!r.ok || !j.ok) throw new Error(`HTTP ${r.status}`);
      setPublicadas(j.publicadas);
      setVersion(j.version);
    } catch (e) {
      setAviso({ tipo: "error", texto: `No se pudo leer lo publicado (${(e as Error).message}).` });
    }
  }, []);
  useEffect(() => {
    if (entrado) void recargar();
  }, [entrado, recargar]);
  const vigentes = useMemo(
    () => combinarCaracteristicas(CARACTERISTICAS_REGISTRADAS, publicadas),
    [publicadas],
  );

  /* ── MODELO Y VISTA ──────────────────────────────────────────────────── */
  const [busqueda, setBusqueda] = useState("");
  const [modelo, setModelo] = useState<Prenda | null>(null);
  const [vista, setVista] = useState<VistaDeLaPrenda>("Frente");
  const resultados = useMemo(() => {
    const q = busqueda.trim().toUpperCase();
    if (q.length < 2) return [];
    return MODELOS.filter(
      (p) => p.sku.includes(q) || p.descripcion.toUpperCase().includes(q),
    ).slice(0, 24);
  }, [busqueda]);
  const foto = modelo ? fotoDe(modelo.sku) : null;
  const vistas = (foto?.vistas ?? []) as ReadonlyArray<readonly [VistaDeLaPrenda, string]>;
  const fotoDeLaVista = vistas.find(([v]) => v === vista)?.[1] ?? null;
  const delModelo = useMemo(
    () => (modelo ? caracteristicasDelModelo(modelo.sku, vigentes) : []),
    [modelo, vigentes],
  );

  /* ── EL BORRADOR ─────────────────────────────────────────────────────── */
  const [puntos, setPuntos] = useState<Punto[]>([]);
  const [elegido, setElegido] = useState<number | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [tipo, setTipo] = useState<TipoDeCaracteristica>("doblez");
  const [nombreOtra, setNombreOtra] = useState("");
  const [parte, setParte] = useState("");
  const [severidad, setSeveridad] = useState<Severidad>(definicionDe("doblez").severidadPorOmision);
  const [tallas, setTallas] = useState("");
  const [textoPropio, setTextoPropio] = useState("");
  const [estado, setEstado] = useState<"PROPUESTO" | "REAL">("PROPUESTO");
  const [validador, setValidador] = useState("");
  const [fuente, setFuente] = useState("");

  const limpiar = () => {
    setPuntos([]);
    setElegido(null);
    setEditId(null);
    setParte("");
    setTallas("");
    setTextoPropio("");
    setEstado("PROPUESTO");
    setValidador("");
    setFuente("");
  };

  const elegirTipo = (t: TipoDeCaracteristica) => {
    setTipo(t);
    setSeveridad(definicionDe(t).severidadPorOmision);
  };

  const borrador: Caracteristica | null = modelo
    ? {
        id: editId ?? idNuevo(modelo.sku, vista, tipo),
        modelo: modelo.sku,
        tipo,
        ...(tipo === "otra" && nombreOtra.trim() ? { nombre: nombreOtra.trim() } : {}),
        vista,
        poligono: puntos,
        ...(parte.trim() ? { parte: parte.trim() } : {}),
        ...(tallas.trim()
          ? {
              tallas: tallas
                .split(/[\s,]+/)
                .map((t) => t.trim().toUpperCase())
                .filter(Boolean),
            }
          : {}),
        severidad,
        ...(textoPropio.trim() ? { mensaje: { colaboradora: textoPropio.trim() } } : {}),
        estado,
        ...(estado === "REAL" && validador.trim()
          ? {
              quien: validador.trim(),
              cuando: hoy(),
              fuente:
                fuente.trim() ||
                `Validado en la prenda por ${validador.trim()} en el panel de características (${hoy()}).`,
            }
          : { ...(publicadoPor.trim() ? { quien: publicadoPor.trim() } : {}), cuando: hoy() }),
      }
    : null;
  const vista_previa = borrador ? vistaPreviaDelMensaje(borrador, "la posición elegida") : null;
  const plantilla = plantillaDe(severidad, estado === "REAL");

  const faltan: string[] = [];
  if (!modelo) faltan.push("elige el modelo");
  if (puntos.length < 3) faltan.push(`dibuja al menos 3 puntos (van ${puntos.length})`);
  if (tipo === "otra" && !nombreOtra.trim()) faltan.push("di cómo se llama el detalle");
  if (estado === "REAL" && validador.trim().length < 2) faltan.push("escribe quién lo validó");
  if (publicadoPor.trim().length < 2) faltan.push("escribe tu nombre");

  const editar = (c: Caracteristica) => {
    setEditId(c.id);
    setVista(c.vista);
    setPuntos([...(c.poligono ?? [])]);
    setElegido(null);
    setTipo(c.tipo);
    setNombreOtra(c.nombre ?? "");
    setParte(c.parte ?? "");
    setSeveridad(c.severidad ?? definicionDe(c.tipo).severidadPorOmision);
    setTallas((c.tallas ?? []).join(", "));
    setTextoPropio(c.mensaje?.colaboradora ?? "");
    setEstado(c.estado === "REAL" ? "REAL" : "PROPUESTO");
    setValidador(c.estado === "REAL" ? (c.quien ?? "") : "");
    setFuente(c.estado === "REAL" ? (c.fuente ?? "") : "");
  };

  const enviar = async (accion: "publicar" | "retirar", c: Caracteristica) => {
    setOcupado(true);
    try {
      ls.poner("caracteristicas:nombre", publicadoPor.trim());
      const r = await publicarCaracteristica({
        data: { clave, publicadoPor: publicadoPor.trim(), accion, caracteristica: c },
      });
      if (!r.ok) {
        setAviso({ tipo: "error", texto: r.error, detalle: r.errores });
        return;
      }
      const reg = r.registros[0]!;
      setAviso({
        tipo: "ok",
        texto: `${accion === "retirar" ? "Retirada" : "Publicada"}: versión ${reg.version} · ${reg.publicadoPor} · ${new Date(reg.publicadoEn).toLocaleString("es-MX")}.`,
      });
      if (accion === "publicar") limpiar();
      await recargar();
    } catch (e) {
      setAviso({ tipo: "error", texto: `El servidor no contestó (${(e as Error).message}).` });
    } finally {
      setOcupado(false);
    }
  };

  /* ── HISTORIAL, EXPORTAR, IMPORTAR ───────────────────────────────────── */
  const [historial, setHistorial] = useState<RegistroDeHistorial[] | null>(null);
  const verHistorial = async () => {
    const r = await historialDeCaracteristicas({
      data: { clave, modelo: modelo?.sku ?? null, limite: 100 },
    });
    if (r.ok) setHistorial(r.historial);
    else setAviso({ tipo: "error", texto: r.error });
  };
  const exportar = () => {
    const archivo: ArchivoDeCaracteristicas = {
      formato: FORMATO_DEL_ARCHIVO,
      exportadoEn: new Date().toISOString(),
      version,
      caracteristicas: publicadas,
    };
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(archivo, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `caracteristicas-de-prenda-v${version}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const archivoRef = useRef<HTMLInputElement>(null);
  const importar = async (f: File) => {
    setOcupado(true);
    try {
      const json = JSON.parse(await f.text()) as unknown;
      const r = await importarCaracteristicas({
        data: { clave, publicadoPor: publicadoPor.trim(), archivo: json },
      });
      if (!r.ok) setAviso({ tipo: "error", texto: r.error, detalle: r.errores });
      else {
        setAviso({ tipo: "ok", texto: `Importadas ${r.registros.length} características.` });
        await recargar();
      }
    } catch (e) {
      setAviso({ tipo: "error", texto: `No se pudo leer el archivo (${(e as Error).message}).` });
    } finally {
      setOcupado(false);
    }
  };

  /* ── PANTALLA ────────────────────────────────────────────────────────── */
  if (!entrado)
    return (
      <main className="mx-auto w-full max-w-md px-4 py-10">
        <h1 className="font-display text-2xl font-semibold text-foreground">
          Características de prenda
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Panel interno: dónde está cada doblez, costura, bolsa o cierre de cada prenda.
        </p>
        <form
          className="mt-6 grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void entrar(clave);
          }}
        >
          <label className="grid gap-1">
            <span className={ETIQUETA}>Clave del panel</span>
            <input
              type="password"
              autoComplete="current-password"
              data-testid="clave-panel"
              className={ENTRADA}
              value={clave}
              onChange={(e) => setClave(e.target.value)}
            />
          </label>
          <button type="submit" className={PRIMARIO} disabled={!clave || ocupado}>
            {ocupado ? <Loader2 className="size-4 animate-spin" /> : null} Entrar
          </button>
          {aviso?.tipo === "error" && (
            <p role="alert" className="text-sm font-semibold text-destructive">
              {aviso.texto}
            </p>
          )}
        </form>
      </main>
    );

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6" data-testid="panel-caracteristicas">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-foreground">
            Características de prenda
          </h1>
          <p className="text-xs text-muted-foreground">
            Publicado: versión <span className="tabular-nums">{version}</span> · almacén {almacen}.
            Lo publicado llega al estudio en ≤5 min, sin desplegar.
          </p>
          {avisoAlmacen && (
            <p className="text-xs font-semibold text-warning-foreground">{avisoAlmacen}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={BOTON} onClick={() => void verHistorial()}>
            <History className="size-4" /> Historial
          </button>
          <button type="button" className={BOTON} onClick={exportar}>
            <Download className="size-4" /> Exportar
          </button>
          <button
            type="button"
            className={BOTON}
            disabled={publicadoPor.trim().length < 2 || ocupado}
            onClick={() => archivoRef.current?.click()}
          >
            <Upload className="size-4" /> Importar
          </button>
          <input
            ref={archivoRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void importar(f);
            }}
          />
        </div>
      </header>

      {aviso && (
        <div
          role={aviso.tipo === "error" ? "alert" : "status"}
          data-testid="aviso-panel"
          className={
            aviso.tipo === "error"
              ? "mt-3 rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
              : "mt-3 rounded-xl border border-success/40 bg-success/10 p-3 text-sm text-foreground"
          }
        >
          <p className="font-semibold">{aviso.texto}</p>
          {aviso.detalle?.length ? (
            <ul className="mt-1 list-disc pl-5 text-xs">
              {aviso.detalle.slice(0, 12).map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          ) : null}
        </div>
      )}

      <div className="mt-4 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* ── IZQUIERDA: modelo, vista, lienzo ── */}
        <section className="grid content-start gap-3">
          <label className="grid gap-1">
            <span className={ETIQUETA}>Tu nombre (quien publica)</span>
            <input
              data-testid="publicado-por"
              className={ENTRADA}
              value={publicadoPor}
              onChange={(e) => setPublicadoPor(e.target.value)}
              maxLength={80}
            />
          </label>
          <label className="grid gap-1">
            <span className={ETIQUETA}>Modelo (SKU o nombre)</span>
            <input
              data-testid="buscar-modelo"
              className={ENTRADA}
              value={busqueda}
              placeholder="PLCSCC… o «camisa»"
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </label>
          {resultados.length > 0 && (
            <ul className="grid max-h-56 gap-1 overflow-auto rounded-xl border border-border bg-card p-1">
              {resultados.map((p) => (
                <li key={p.sku}>
                  <button
                    type="button"
                    data-testid="resultado-modelo"
                    data-sku={p.sku}
                    className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-secondary"
                    onClick={() => {
                      setModelo(p);
                      setBusqueda("");
                      setVista("Frente");
                      limpiar();
                    }}
                  >
                    <img src={fotoDe(p.sku)?.mini} alt="" className="size-9 rounded object-cover" />
                    <span className="font-mono text-xs">{p.sku}</span>
                    <span className="truncate text-muted-foreground">{p.descripcion}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {modelo && (
            <>
              <p className="text-sm font-semibold text-foreground" data-testid="modelo-elegido">
                <span className="font-mono">{modelo.sku}</span> · {modelo.descripcion}
              </p>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Vista">
                {vistas.map(([v]) => (
                  <button
                    key={v}
                    type="button"
                    data-testid={`vista-${v}`}
                    aria-pressed={vista === v}
                    className={vista === v ? PRIMARIO : BOTON}
                    onClick={() => {
                      setVista(v);
                      setPuntos([]);
                      setElegido(null);
                    }}
                  >
                    {v}
                  </button>
                ))}
              </div>
              {fotoDeLaVista ? (
                <div className="mx-auto w-full max-w-[min(480px,calc(70vh*2/3))]">
                  <LienzoDePoligono
                    foto={fotoDeLaVista}
                    alt={`${modelo.descripcion} — ${vista}`}
                    puntos={puntos}
                    onPuntos={setPuntos}
                    elegido={elegido}
                    onElegir={setElegido}
                    otras={delModelo
                      .filter((c) => c.vista === vista && c.id !== editId && c.poligono)
                      .map((c) => ({
                        id: c.id,
                        poligono: c.poligono!,
                        etiqueta: `${definicionDe(c.tipo).nombre} · ${c.estado}`,
                      }))}
                  />
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Esta vista no tiene foto.</p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={BOTON}
                  data-testid="borrar-punto"
                  disabled={!puntos.length}
                  onClick={() => {
                    const i = elegido ?? puntos.length - 1;
                    setPuntos(puntos.filter((_, j) => j !== i));
                    setElegido(null);
                  }}
                >
                  <Trash2 className="size-4" />
                  {elegido != null ? `Borrar punto ${elegido + 1}` : "Borrar último punto"}
                </button>
                <button type="button" className={BOTON} disabled={!puntos.length} onClick={limpiar}>
                  <Undo2 className="size-4" /> Empezar de nuevo
                </button>
                <span className="self-center text-xs text-muted-foreground tabular-nums">
                  {puntos.length} punto(s). Toca la foto para agregar; arrastra un punto para
                  moverlo.
                </span>
              </div>
            </>
          )}
        </section>

        {/* ── DERECHA: datos, vista previa, publicar, lo vigente ── */}
        <section className="grid content-start gap-3">
          {modelo && (
            <>
              <div className="grid gap-3 rounded-2xl border border-border bg-card p-4">
                <p className={ETIQUETA}>{editId ? `Editando ${editId}` : "Nueva característica"}</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1">
                    <span className={ETIQUETA}>Tipo</span>
                    <select
                      data-testid="tipo-caracteristica"
                      className={ENTRADA}
                      value={tipo}
                      onChange={(e) => elegirTipo(e.target.value as TipoDeCaracteristica)}
                    >
                      {TIPOS_DE_CARACTERISTICA.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1">
                    <span className={ETIQUETA}>Severidad</span>
                    <select
                      data-testid="severidad"
                      className={ENTRADA}
                      value={severidad}
                      onChange={(e) => setSeveridad(e.target.value as Severidad)}
                    >
                      {SEVERIDADES.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.nombre}
                          {s.id === definicionDe(tipo).severidadPorOmision ? " · por omisión" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  {tipo === "otra" && (
                    <label className="grid gap-1 sm:col-span-2">
                      <span className={ETIQUETA}>¿Cómo se llama el detalle?</span>
                      <input
                        className={ENTRADA}
                        value={nombreOtra}
                        maxLength={80}
                        onChange={(e) => setNombreOtra(e.target.value)}
                      />
                    </label>
                  )}
                  <label className="grid gap-1">
                    <span className={ETIQUETA}>Parte (opcional)</span>
                    <input
                      className={ENTRADA}
                      value={parte}
                      maxLength={80}
                      placeholder="la espalda, el canesú…"
                      onChange={(e) => setParte(e.target.value)}
                    />
                  </label>
                  <label className="grid gap-1">
                    <span className={ETIQUETA}>Sólo tallas (opcional)</span>
                    <input
                      className={ENTRADA}
                      value={tallas}
                      placeholder="XXL, 3XL"
                      onChange={(e) => setTallas(e.target.value)}
                    />
                  </label>
                </div>

                <fieldset className="grid gap-2">
                  <legend className={ETIQUETA}>Procedencia</legend>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-testid="estado-PROPUESTO"
                      aria-pressed={estado === "PROPUESTO"}
                      className={estado === "PROPUESTO" ? PRIMARIO : BOTON}
                      onClick={() => setEstado("PROPUESTO")}
                    >
                      Propuesto (sin validar)
                    </button>
                    <button
                      type="button"
                      data-testid="estado-REAL"
                      aria-pressed={estado === "REAL"}
                      className={estado === "REAL" ? PRIMARIO : BOTON}
                      onClick={() => setEstado("REAL")}
                    >
                      Real (validado en la prenda)
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {estado === "REAL"
                      ? "REAL puede pedir confirmación o detener el pedido: sólo si alguien lo vio en la prenda."
                      : "PROPUESTO sólo da un aviso ligero «sin validar»; nunca detiene ni llega al cliente."}
                  </p>
                  {estado === "REAL" && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className="grid gap-1">
                        <span className={ETIQUETA}>¿Quién lo validó?</span>
                        <input
                          data-testid="validador"
                          className={ENTRADA}
                          value={validador}
                          maxLength={80}
                          onChange={(e) => setValidador(e.target.value)}
                        />
                      </label>
                      <label className="grid gap-1">
                        <span className={ETIQUETA}>Fuente (opcional)</span>
                        <input
                          className={ENTRADA}
                          value={fuente}
                          maxLength={500}
                          placeholder="foto de taller, ficha, prenda física…"
                          onChange={(e) => setFuente(e.target.value)}
                        />
                      </label>
                    </div>
                  )}
                </fieldset>

                <label className="grid gap-1">
                  <span className={ETIQUETA}>Mensaje (vacío = plantilla)</span>
                  <textarea
                    className="min-h-20 w-full rounded-xl border border-input bg-card p-3 text-sm text-foreground outline-none focus:border-primary disabled:opacity-50"
                    value={textoPropio}
                    maxLength={500}
                    disabled={estado !== "REAL"}
                    placeholder={plantilla.colaboradora}
                    onChange={(e) => setTextoPropio(e.target.value)}
                  />
                  {estado !== "REAL" && (
                    <span className="text-xs text-muted-foreground">
                      Sin validar se usa siempre la plantilla «sin validar».
                    </span>
                  )}
                </label>

                {vista_previa && (
                  <div
                    className="rounded-xl border border-border bg-secondary p-3"
                    data-testid="vista-previa"
                  >
                    <p className={ETIQUETA}>
                      Así lo verá la colaboradora · {vista_previa.severidad}
                    </p>
                    <p className="mt-1 text-sm text-foreground">{vista_previa.mensaje}</p>
                    {vista_previa.lineaCliente && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Cliente / PDF: {vista_previa.lineaCliente}
                      </p>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  data-testid="publicar"
                  className={PRIMARIO}
                  disabled={faltan.length > 0 || ocupado}
                  onClick={() => borrador && void enviar("publicar", borrador)}
                >
                  {ocupado ? <Loader2 className="size-4 animate-spin" /> : null}
                  {editId ? "Publicar nueva versión" : "Publicar"}
                </button>
                {faltan.length > 0 && (
                  <p className="text-xs text-muted-foreground">Falta: {faltan.join(" · ")}.</p>
                )}
              </div>

              <div className="grid gap-2 rounded-2xl border border-border bg-card p-4">
                <p className={ETIQUETA}>Vigentes de este modelo ({delModelo.length})</p>
                {delModelo.length === 0 && (
                  <p className="text-sm text-muted-foreground">Ninguna todavía.</p>
                )}
                <ul className="grid gap-2" data-testid="vigentes-del-modelo">
                  {delModelo.map((c) => {
                    const p = c as Partial<CaracteristicaPublicada>;
                    return (
                      <li key={c.id} className="rounded-xl border border-border p-2 text-sm">
                        <p className="font-semibold text-foreground">
                          {c.tipo === "otra" && c.nombre ? c.nombre : definicionDe(c.tipo).nombre} ·{" "}
                          {c.vista} · {c.estado}
                          {p.version ? ` · v${p.version}` : " · semilla"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {c.quien ? `${c.estado === "REAL" ? "Validó" : "Alta"}: ${c.quien}` : ""}
                          {p.publicadoPor ? ` · publicó ${p.publicadoPor}` : ""}
                          {p.publicadoEn
                            ? ` · ${new Date(p.publicadoEn).toLocaleString("es-MX")}`
                            : ""}
                        </p>
                        <div className="mt-1 flex gap-2">
                          <button type="button" className={BOTON} onClick={() => editar(c)}>
                            Editar
                          </button>
                          <button
                            type="button"
                            className={BOTON}
                            disabled={publicadoPor.trim().length < 2 || ocupado}
                            onClick={() => {
                              if (
                                window.confirm(
                                  "¿Retirar esta característica? Queda en el historial.",
                                )
                              )
                                void enviar("retirar", c);
                            }}
                          >
                            Retirar
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </>
          )}

          {historial && (
            <div
              className="grid gap-2 rounded-2xl border border-border bg-card p-4"
              data-testid="historial"
            >
              <p className={ETIQUETA}>
                Historial {modelo ? `de ${modelo.sku}` : ""} ({historial.length})
              </p>
              <ol className="grid max-h-80 gap-1 overflow-auto text-xs">
                {historial.map((h) => (
                  <li key={`${h.version}-${h.id}`} className="border-b border-border py-1">
                    <span className="font-mono tabular-nums">v{h.version}</span> · {h.accion} ·{" "}
                    {definicionDe(h.caracteristica.tipo).nombre} · {h.caracteristica.vista} ·{" "}
                    {h.caracteristica.estado} · {h.publicadoPor} ·{" "}
                    {new Date(h.publicadoEn).toLocaleString("es-MX")}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
