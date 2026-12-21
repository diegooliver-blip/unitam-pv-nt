import { useMemo, useState } from "react";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import type { Eleccion, Partida } from "@/lib/calculo";
import { CATALOGO_PARA_BUSCAR, type HiloDelCatalogo } from "@/lib/catalogo-hilos";
import { puedeAgregarHilo } from "@/lib/erp/reglas-hilos";
import { cambiarHiloDelArea } from "@/lib/hilo-por-prenda";
import { buscarHilo, type MapaDeHilos } from "@/lib/hilos-mapa";
import { usePedido } from "@/lib/pedido-erp";
import {
  aplicarCombinacion,
  borrarCombinacion,
  cambiarLaBase,
  combinacionDe,
  conMapaDeCombinacion,
  crearCombinacion,
  mapaDeLaBase,
  renombrarCombinacion,
  type SeleccionDePiezas,
} from "@/lib/personalizacion/combinaciones-de-hilo";
import {
  aplicarTabla,
  asignadasDe,
  avisoDeCobroDeCombinacion,
  avisosDelTope,
  cambiosPendientes,
  conCelda,
  conRecodificacionesDelLogo,
  duplicar,
  filasDePiezas,
  llenarHaciaAbajo,
  ventana,
} from "@/lib/personalizacion/combinaciones-en-pantalla";
import { tecnicaDelCompilador } from "@/lib/tecnica-del-compilador";
import "./combinaciones-de-hilo.css";

/* COMBINACIONES DE HILO DE UN LOGOTIPO (comentario 8 de sucursal, 2026-12-21).
 *
 * La MISMA pieza en el estudio de hilos y en «Editar esta prenda» de la hoja:
 *  · las combinaciones del logotipo (la Base y las creadas) con su nombre, sus
 *    muestras de hilo y cuántas piezas las llevan, a la vista;
 *  · «Nueva combinación»: parte de la base, se cambian hilos con el catálogo
 *    real y se guarda con nombre; renombrar, cambiar hilos y borrar;
 *  · «Aplicar» a muchas piezas: por talla · todas · por color · por rango, y
 *    la tabla pieza por pieza (llenar hacia abajo, duplicar), que acumula y
 *    aplica de un golpe.
 * Antes de escribir se guarda la foto (`respaldar`) y queda «Deshacer».
 * Con una sola combinación no hay nada que hacer aquí: el pedido sigue igual.
 * Lógica pura: `combinaciones-de-hilo.ts` y `combinaciones-en-pantalla.ts`. */

const ALTO_DE_FILA = 48;
const VISOR = 384;
const A_LA_VISTA = 24;
const nombreDelHilo = (h: HiloDelCatalogo) => h.erp?.nombre ?? h.nombre;

type Modo = "talla" | "todas" | "color" | "rango" | "tabla";
const MODOS: { id: Modo; texto: string }[] = [
  { id: "talla", texto: "Por talla" },
  { id: "todas", texto: "Todas" },
  { id: "color", texto: "Por color de prenda" },
  { id: "rango", texto: "Por rango" },
  { id: "tabla", texto: "Una por una" },
];

function Muestras({ mapa }: { mapa: MapaDeHilos | undefined }) {
  const areas = mapa?.areas.filter((a) => a.hiloClave) ?? [];
  if (areas.length === 0) return <span className="combi__sin-hilos">hilos del logotipo</span>;
  return (
    <span className="combi__muestras" aria-label={areas.map((a) => a.hiloNombre).join(", ")}>
      {areas.map((a) => (
        <span
          key={a.id}
          className="combi__muestra"
          title={`${a.hiloNombre ?? ""} ${a.hiloClave ?? ""}`.trim()}
          style={a.hiloRgb ? { background: a.hiloRgb } : undefined}
          data-sin-color={a.hiloRgb ? undefined : "si"}
        />
      ))}
    </span>
  );
}

/** Los hilos de un mapa, cada uno con «Cambiar hilo» y el buscador del catálogo. */
function EditorDeHilos({
  mapa,
  tipo,
  onMapa,
}: {
  mapa: MapaDeHilos;
  tipo: number | null;
  onMapa: (m: MapaDeHilos) => void;
}) {
  const [abierta, setAbierta] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const lista = useMemo(
    () => (abierta ? buscarHilo(CATALOGO_PARA_BUSCAR, texto).slice(0, A_LA_VISTA) : []),
    [abierta, texto],
  );
  return (
    <ul className="combi__hilos">
      {mapa.areas.map((a) => {
        const otras = mapa.areas
          .filter((x) => x.id !== a.id && x.hiloClave)
          .map((x) => x.hiloClave!);
        return (
          <li key={a.id} data-testid="combinacion-hilo">
            <div className="combi__hilo">
              <span
                className="combi__muestra"
                aria-hidden
                style={a.hiloRgb ? { background: a.hiloRgb } : undefined}
                data-sin-color={a.hiloRgb ? undefined : "si"}
              />
              <span className="combi__hilo-nombre">
                {a.hiloNombre ?? "Sin hilo"} <b className="tabular-nums">{a.hiloClave ?? ""}</b>
                {a.cambioEnHoja && <small> · antes {a.cambioEnHoja.nombre}</small>}
              </span>
              <button
                type="button"
                className="press combi__boton"
                aria-expanded={abierta === a.id}
                data-testid="combinacion-cambiar-hilo"
                onClick={() => {
                  setAbierta(abierta === a.id ? null : a.id);
                  setTexto("");
                }}
              >
                {abierta === a.id ? "Cerrar" : "Cambiar hilo"}
              </button>
            </div>
            {abierta === a.id && (
              <div className="combi__buscador">
                <input
                  type="search"
                  value={texto}
                  onChange={(ev) => setTexto(ev.target.value)}
                  placeholder="Nombre o clave IRIS (rojo, 1147…)"
                  aria-label="Buscar hilo del catálogo por nombre o clave"
                  data-testid="combinacion-buscar-hilo"
                />
                <ul role="listbox" aria-label="Hilos del catálogo">
                  {lista.map((h) => {
                    const d =
                      h.clave === a.hiloClave
                        ? null
                        : puedeAgregarHilo(otras, h, { tipoLogotipo: tipo, descripcionTela: null });
                    const motivo = d && !d.ok ? d.motivo : null;
                    return (
                      <li key={h.clave}>
                        <button
                          type="button"
                          role="option"
                          aria-selected={h.clave === a.hiloClave}
                          disabled={motivo != null}
                          className="press combi__opcion"
                          data-testid={`combinacion-opcion-${h.clave}`}
                          onClick={() => {
                            onMapa(
                              cambiarHiloDelArea(mapa, a.id, {
                                clave: h.clave,
                                nombre: nombreDelHilo(h),
                                rgb: h.rgb,
                              }),
                            );
                            setAbierta(null);
                          }}
                        >
                          <span
                            className="combi__muestra"
                            aria-hidden
                            style={h.rgb ? { background: h.rgb } : undefined}
                            data-sin-color={h.rgb ? undefined : "si"}
                          />
                          <span>
                            {nombreDelHilo(h)} <b className="tabular-nums">{h.clave}</b>
                            {motivo && <small> · {motivo}</small>}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                  {lista.length === 0 && (
                    <li className="combi__nota">Ningún hilo con ese nombre.</li>
                  )}
                </ul>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

type EnEdicion = { id: string; nombre: string; mapa: MapaDeHilos };
const NUEVA = "nueva";
const BASE = "base";

export function CombinacionesDeHilo({
  logo,
  referencia,
  partidaId,
  bloqueo = null,
}: {
  /** `llaveDelLogotipo(eleccion)`. */
  logo: string;
  /** Una elección de ese logotipo (de ella sale la técnica). */
  referencia: Eleccion;
  /** En la hoja: sólo las piezas de ESTA prenda. Sin ella, todo el pedido. */
  partidaId?: string;
  /** Logotipo cuyos hilos no se cambian (otra sucursal): el motivo. */
  bloqueo?: string | null;
}) {
  const {
    partidas,
    combinaciones,
    setCombinaciones,
    actualizarPartida,
    respaldar,
    deshacer,
    respaldo,
  } = usePedido();
  const lista = combinaciones[logo] ?? [];
  const base = mapaDeLaBase(partidas, logo);
  const tipo = tecnicaDelCompilador(referencia.tipo);
  const filas = useMemo(
    () => filasDePiezas(partidas, logo, partidaId),
    [partidas, logo, partidaId],
  );
  const propias = filas.filter((f) => f.lleva);
  const cuenta = (id: string | null) => propias.filter((f) => f.combinacionId === id).length;
  const cuentaTotal = (id: string | null) =>
    filasDePiezas(partidas, logo).filter((f) => f.lleva && f.combinacionId === id).length;
  const nombreDe = (id: string | null) =>
    id ? (combinacionDe(combinaciones, logo, id)?.nombre ?? id) : "Base";

  const [elegida, setElegida] = useState<string | null>(null);
  const [modo, setModo] = useState<Modo>("talla");
  const [tallas, setTallas] = useState<string[]>([]);
  const [colores, setColores] = useState<string[]>([]);
  const [rango, setRango] = useState({ llave: "", desde: 1, hasta: 1 });
  const [editor, setEditor] = useState<EnEdicion | null>(null);
  const [renombrando, setRenombrando] = useState<{ id: string; nombre: string } | null>(null);
  const [porBorrar, setPorBorrar] = useState<string | null>(null);
  const [porLaBase, setPorLaBase] = useState<{ mapa: MapaDeHilos; piezas: number } | null>(null);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [hecho, setHecho] = useState<string | null>(null);
  /* La tabla: lo escrito se ACUMULA aquí y se aplica de un golpe. */
  const [borrador, setBorrador] = useState<{ de: typeof filas; a: (string | null)[] } | null>(null);
  const asignadas = borrador && borrador.de === filas ? borrador.a : asignadasDe(filas);
  const [scroll, setScroll] = useState(0);

  const cobro = avisoDeCobroDeCombinacion();
  const tallasVivas = [...new Set(propias.map((f) => f.talla))];
  const coloresVivos = [...new Set(propias.map((f) => f.color).filter((c) => c.trim()))];
  const llaveDe = (f: { partidaId: string; sku: string }) => `${f.partidaId}|${f.sku}`;
  const renglonesVivos = [...new Map(propias.map((f) => [llaveDe(f), f])).values()];

  /** Escribe las partidas que cambiaron (con su recodificación si el logotipo
   *  tiene clave), guarda la foto para «Deshacer» y enseña los avisos. */
  const escribir = (nuevas: Partida[], que: string, piezas: number, otros: string[] = []) => {
    const finales = conRecodificacionesDelLogo(nuevas, logo);
    if (finales === partidas) {
      setAvisos(otros.length ? otros : ["Esas piezas ya llevan esa combinación."]);
      return;
    }
    respaldar(que);
    finales.forEach((p, i) => {
      if (p !== partidas[i]) actualizarPartida(p.id, { renglones: p.renglones });
    });
    setAvisos([...otros, ...avisosDelTope(finales)]);
    setHecho(`${que}: ${piezas} ${piezas === 1 ? "pieza" : "piezas"}.`);
    setBorrador(null);
  };

  const selecciones = (): SeleccionDePiezas[] => {
    if (modo === "talla")
      return tallas.map((talla) => ({ tipo: "talla", talla, ...(partidaId ? { partidaId } : {}) }));
    if (modo === "color") return colores.map((color) => ({ tipo: "color", color }));
    if (modo === "rango") {
      const r = renglonesVivos.find((f) => llaveDe(f) === rango.llave) ?? renglonesVivos[0];
      return r
        ? [
            {
              tipo: "rango",
              partidaId: r.partidaId,
              sku: r.sku,
              desde: rango.desde,
              hasta: rango.hasta,
            },
          ]
        : [];
    }
    if (partidaId) return tallasVivas.map((talla) => ({ tipo: "talla", talla, partidaId }));
    return [{ tipo: "todas" }];
  };
  const pendientes = modo === "tabla" ? cambiosPendientes(filas, asignadas) : 0;
  const listas = modo === "tabla" ? pendientes > 0 : selecciones().length > 0;

  const aplicar = () => {
    if (modo === "tabla") {
      const r = aplicarTabla({ partidas, combinaciones }, logo, filas, asignadas);
      escribir(r.partidas, "Combinaciones de la tabla aplicadas", r.piezas, r.avisos);
      return;
    }
    let actuales = partidas;
    let piezas = 0;
    let sinElLogo = 0;
    for (const s of selecciones()) {
      const r = aplicarCombinacion({ partidas: actuales, combinaciones }, s, elegida, logo);
      actuales = r.partidas;
      piezas += r.piezas;
      sinElLogo += r.sinElLogo;
    }
    escribir(
      actuales,
      `Combinación «${nombreDe(elegida)}» aplicada`,
      piezas,
      sinElLogo > 0 ? [`${sinElLogo} piezas elegidas no llevan este logotipo: no se tocaron.`] : [],
    );
  };

  const guardarEditor = () => {
    if (!editor) return;
    if (editor.id === NUEVA) {
      const r = crearCombinacion(combinaciones, logo, editor.nombre, editor.mapa);
      setCombinaciones(r.tabla);
      setElegida(r.id);
      setHecho(
        `Combinación «${combinacionDe(r.tabla, logo, r.id)?.nombre}» creada. Elige a qué piezas va.`,
      );
    } else if (editor.id === BASE) {
      const r = cambiarLaBase({ partidas, combinaciones }, logo, editor.mapa);
      const n = r.piezas.reduce((a, u) => a + u.piezas, 0);
      /* Con otras combinaciones, cambiar la base se PREGUNTA (P8, criterio 4). */
      if (lista.length > 0) setPorLaBase({ mapa: editor.mapa, piezas: n });
      else escribir(r.partidas, "Hilos de la base cambiados", n);
    } else {
      const n = cuentaTotal(editor.id);
      const r = conMapaDeCombinacion({ partidas, combinaciones }, logo, editor.id, editor.mapa);
      setCombinaciones(r.combinaciones);
      if (r.partidas !== partidas) escribir(r.partidas, `Hilos de «${editor.nombre}» cambiados`, n);
    }
    setEditor(null);
  };

  if (propias.length === 0) return null;
  const v = ventana(filas.length, ALTO_DE_FILA, scroll, VISOR);
  const tarjeta = (id: string | null, nombre: string, mapa: MapaDeHilos | undefined) => (
    <li key={id ?? BASE}>
      <button
        type="button"
        className="press combi__tarjeta"
        aria-pressed={elegida === id}
        data-testid={`combinacion-${id ?? BASE}`}
        onClick={() => setElegida(id)}
      >
        <span className="combi__nombre">{nombre}</span>
        <Muestras mapa={mapa} />
        <span className="combi__piezas" data-testid="combinacion-piezas">
          {cuenta(id)} pzas
        </span>
      </button>
    </li>
  );

  return (
    <section className="combi" data-testid="combinaciones-de-hilo" data-logo={logo}>
      <header className="combi__cabeza">
        <h4>Combinaciones de hilo</h4>
        <button
          type="button"
          className="press combi__boton combi__boton--fuerte"
          data-testid="combinacion-nueva"
          disabled={!base || bloqueo != null}
          onClick={() => base && setEditor({ id: NUEVA, nombre: "", mapa: base })}
        >
          Nueva combinación
        </button>
      </header>
      {bloqueo && <p className="combi__nota">{bloqueo}</p>}
      {!base && !bloqueo && (
        <p className="combi__nota" data-testid="combinacion-sin-hilos">
          Primero identifica los hilos del logotipo: una combinación parte de ellos.
        </p>
      )}

      <ul className="combi__lista">
        {tarjeta(null, "Base", base)}
        {lista.map((c) => tarjeta(c.id, c.nombre, c.mapaHilos))}
      </ul>

      {/* Lo que se puede hacer con la combinación elegida, en el lugar. */}
      {bloqueo == null && (lista.length > 0 || elegida) && (
        <div className="combi__acciones">
          {base && (
            <button
              type="button"
              className="press combi__boton"
              data-testid="combinacion-cambiar-hilos"
              onClick={() => {
                const c = combinacionDe(combinaciones, logo, elegida);
                setEditor(
                  c
                    ? { id: c.id, nombre: c.nombre, mapa: c.mapaHilos }
                    : { id: BASE, nombre: "Base", mapa: base },
                );
              }}
            >
              Cambiar los hilos de «{nombreDe(elegida)}»
            </button>
          )}
          {elegida && (
            <>
              <button
                type="button"
                className="press combi__boton"
                data-testid="combinacion-renombrar"
                onClick={() => setRenombrando({ id: elegida, nombre: nombreDe(elegida) })}
              >
                Renombrar
              </button>
              <button
                type="button"
                className="press combi__boton combi__boton--borrar"
                data-testid="combinacion-borrar"
                onClick={() => setPorBorrar(elegida)}
              >
                Borrar
              </button>
            </>
          )}
        </div>
      )}
      {renombrando && (
        <form
          className="combi__fila"
          onSubmit={(ev) => {
            ev.preventDefault();
            setCombinaciones(
              renombrarCombinacion(combinaciones, logo, renombrando.id, renombrando.nombre),
            );
            setRenombrando(null);
          }}
        >
          <input
            value={renombrando.nombre}
            maxLength={24}
            onChange={(ev) => setRenombrando({ ...renombrando, nombre: ev.target.value })}
            aria-label="Nombre de la combinación"
            data-testid="combinacion-nombre-nuevo"
          />
          <button type="submit" className="press combi__boton combi__boton--fuerte">
            Guardar nombre
          </button>
        </form>
      )}

      {editor && (
        <div className="combi__editor" data-testid="combinacion-editor">
          {editor.id === NUEVA && (
            <>
              <label className="combi__campo">
                Nombre
                <input
                  value={editor.nombre}
                  maxLength={24}
                  placeholder={`Combinación ${lista.length + 2}`}
                  onChange={(ev) => setEditor({ ...editor, nombre: ev.target.value })}
                  data-testid="combinacion-nombre"
                />
              </label>
              <p className="combi__nota" data-testid="combinacion-cobro" title={cobro.origen}>
                {cobro.texto}
              </p>
            </>
          )}
          <EditorDeHilos
            mapa={editor.mapa}
            tipo={tipo}
            onMapa={(mapa) => setEditor({ ...editor, mapa })}
          />
          <div className="combi__fila">
            <button type="button" className="press combi__boton" onClick={() => setEditor(null)}>
              Cancelar
            </button>
            <button
              type="button"
              className="press combi__boton combi__boton--fuerte"
              data-testid="combinacion-guardar"
              disabled={editor.id === NUEVA && editor.mapa === base}
              onClick={guardarEditor}
            >
              {editor.id === NUEVA ? "Guardar combinación" : "Guardar hilos"}
            </button>
          </div>
        </div>
      )}

      {/* APLICAR: sólo tiene sentido cuando hay más de una combinación. */}
      {lista.length > 0 && bloqueo == null && (
        <div className="combi__aplicar" data-testid="combinacion-aplicar">
          <p className="combi__titulo">Poner «{nombreDe(elegida)}» a:</p>
          <div className="combi__chips" role="tablist" aria-label="Qué piezas">
            {MODOS.map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={modo === m.id}
                className="press combi__chip"
                data-testid={`combinacion-modo-${m.id}`}
                onClick={() => setModo(m.id)}
              >
                {m.texto}
              </button>
            ))}
          </div>
          {modo === "talla" && (
            <div className="combi__chips">
              {tallasVivas.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={tallas.includes(t)}
                  className="press combi__chip"
                  data-testid={`combinacion-talla-${t}`}
                  onClick={() =>
                    setTallas((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))
                  }
                >
                  {t} · {propias.filter((f) => f.talla === t).length}
                </button>
              ))}
            </div>
          )}
          {modo === "color" && (
            <div className="combi__chips">
              {coloresVivos.length === 0 && (
                <span className="combi__nota">Las prendas no traen color.</span>
              )}
              {coloresVivos.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={colores.includes(c)}
                  className="press combi__chip"
                  data-testid="combinacion-color"
                  onClick={() =>
                    setColores((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c]))
                  }
                >
                  {c}
                </button>
              ))}
            </div>
          )}
          {modo === "rango" && renglonesVivos[0] && (
            <div className="combi__fila">
              <select
                value={rango.llave || llaveDe(renglonesVivos[0])}
                onChange={(ev) => setRango({ ...rango, llave: ev.target.value })}
                aria-label="Prenda y talla"
                data-testid="combinacion-rango-talla"
              >
                {renglonesVivos.map((f) => (
                  <option key={llaveDe(f)} value={llaveDe(f)}>
                    {f.prenda} · talla {f.talla}
                  </option>
                ))}
              </select>
              <label className="combi__campo">
                De la pieza
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={rango.desde}
                  onChange={(ev) => setRango({ ...rango, desde: Number(ev.target.value) || 1 })}
                  data-testid="combinacion-rango-desde"
                />
              </label>
              <label className="combi__campo">
                a la
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={rango.hasta}
                  onChange={(ev) => setRango({ ...rango, hasta: Number(ev.target.value) || 1 })}
                  data-testid="combinacion-rango-hasta"
                />
              </label>
            </div>
          )}
          {modo === "tabla" && (
            <div
              className="combi__tabla"
              style={{ maxHeight: VISOR }}
              onScroll={(ev) => setScroll(ev.currentTarget.scrollTop)}
              data-testid="combinacion-tabla"
              data-filas={filas.length}
            >
              <div className="combi__tabla-cabeza" aria-hidden>
                <span>Pieza</span>
                <span>Prenda</span>
                <span>Talla</span>
                <span>Combinación</span>
              </div>
              <div style={{ height: filas.length * ALTO_DE_FILA, position: "relative" }}>
                {filas.slice(v.desde, v.hasta).map((f, k) => {
                  const i = v.desde + k;
                  const celda = (a: (string | null)[]) => setBorrador({ de: filas, a });
                  return (
                    <div
                      key={`${llaveDe(f)}|${f.pieza}`}
                      className="combi__renglon"
                      style={{
                        transform: `translateY(${i * ALTO_DE_FILA}px)`,
                        height: ALTO_DE_FILA,
                      }}
                      data-testid="combinacion-renglon"
                      data-cambiada={(asignadas[i] ?? null) !== f.combinacionId ? "si" : undefined}
                    >
                      <span className="tabular-nums">{f.pieza}</span>
                      <span className="combi__corta">{f.prenda}</span>
                      <span>{f.talla}</span>
                      {f.lleva ? (
                        <select
                          value={asignadas[i] ?? ""}
                          aria-label={`Combinación de la pieza ${f.pieza} talla ${f.talla}`}
                          data-testid="combinacion-celda"
                          onChange={(ev) => celda(conCelda(asignadas, i, ev.target.value || null))}
                        >
                          <option value="">Base</option>
                          {lista.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.nombre}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="combi__nota">sin este logotipo</span>
                      )}
                      <button
                        type="button"
                        className="press combi__mini"
                        title="Llenar hacia abajo con la combinación de esta pieza"
                        data-testid="combinacion-llenar"
                        onClick={() => celda(llenarHaciaAbajo(asignadas, i))}
                      >
                        Llenar ↓
                      </button>
                      <button
                        type="button"
                        className="press combi__mini"
                        title="Repetir hacia abajo el reparto hecho hasta esta pieza"
                        data-testid="combinacion-duplicar"
                        onClick={() => celda(duplicar(asignadas, 0, i, i + 1, 0))}
                      >
                        Duplicar
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <button
            type="button"
            className="press combi__boton combi__boton--fuerte combi__boton--ancho"
            disabled={!listas}
            data-testid="combinacion-aplicar-ya"
            onClick={aplicar}
          >
            {modo === "tabla" ? `Aplicar ${pendientes} cambios` : "Aplicar"}
          </button>
        </div>
      )}

      {avisos.map((a) => (
        <p key={a} role="alert" className="combi__aviso" data-testid="combinacion-aviso">
          {a}
        </p>
      ))}
      {hecho && (
        <div role="status" className="combi__hecho" data-testid="combinacion-hecho">
          <span>{hecho}</span>
          {respaldo && (
            <button
              type="button"
              className="press"
              data-testid="combinacion-deshacer"
              onClick={() => {
                deshacer();
                setHecho(null);
                setAvisos([]);
              }}
            >
              Deshacer
            </button>
          )}
        </div>
      )}

      {porBorrar && (
        <ConfirmarAccion
          titulo={`¿Borrar la combinación «${nombreDe(porBorrar)}»?`}
          detalle={`${cuentaTotal(porBorrar)} piezas la llevan en el pedido: vuelven a la base.`}
          seguro="Conservar"
          destruir="Borrar combinación"
          onCancelar={() => setPorBorrar(null)}
          onConfirmar={() => {
            const r = borrarCombinacion({ partidas, combinaciones }, logo, porBorrar);
            const n = r.piezas.reduce((a, u) => a + u.piezas, 0);
            respaldar("Combinación borrada");
            setCombinaciones(r.combinaciones);
            conRecodificacionesDelLogo(r.partidas, logo).forEach((p, i) => {
              if (p !== partidas[i]) actualizarPartida(p.id, { renglones: p.renglones });
            });
            setHecho(`Combinación borrada: ${n} piezas volvieron a la base.`);
            setElegida(null);
            setPorBorrar(null);
          }}
        />
      )}
      {porLaBase && (
        <ConfirmarAccion
          titulo={`La base la llevan ${porLaBase.piezas} piezas: ¿cambiarles el hilo?`}
          detalle="Las piezas con otra combinación conservan sus hilos."
          seguro="No cambiar"
          destruir={`Cambiar las ${porLaBase.piezas} piezas`}
          destruirTestId="combinacion-confirmar-base"
          onCancelar={() => setPorLaBase(null)}
          onConfirmar={() => {
            const r = cambiarLaBase({ partidas, combinaciones }, logo, porLaBase.mapa);
            escribir(r.partidas, "Hilos de la base cambiados", porLaBase.piezas);
            setPorLaBase(null);
          }}
        />
      )}
    </section>
  );
}
