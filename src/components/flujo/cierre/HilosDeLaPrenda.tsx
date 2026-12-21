import { conRecodificacionPorCambio, edicionDelLogo } from "@/lib/erp/recodificacion-por-cambio";
import { tecnicaDeDigitalizacion } from "@/lib/digitalizacion";
import { useMemo, useState, type ReactNode } from "react";
import { ImageOff, Search, Trash2 } from "lucide-react";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import type { Eleccion, Partida } from "@/lib/calculo";
import {
  esElMismoLogoNuevo,
  esLogoNuevo,
  parcheDeMapa,
} from "@/lib/personalizacion/escribir-en-el-logotipo";
import { conTodosLosJuegos } from "@/lib/personalizacion/grupos-de-piezas";
import { CATALOGO_PARA_BUSCAR, type HiloDelCatalogo } from "@/lib/catalogo-hilos";
import { puedeAgregarHilo } from "@/lib/erp/reglas-hilos";
import { buscarHilo, type AreaDelLogo, type MapaDeHilos } from "@/lib/hilos-mapa";
import {
  bordadosConHilos,
  cambiarHiloDelArea,
  conMapaEnLaPartida,
  huellaDeCambios,
} from "@/lib/hilo-por-prenda";
import { arteConHilos, useArtesConHilos } from "@/lib/arte-con-hilos";
import { nombreDeLogo, urlArteLogo } from "@/lib/logos-norte-url";
import { usePedido } from "@/lib/pedido-erp";
import { CombinacionesDeHilo } from "@/components/hilos/CombinacionesDeHilo";
import {
  conMapaDeCombinacion,
  llaveDelLogotipo,
} from "@/lib/personalizacion/combinaciones-de-hilo";
import { conRecodificacionesDelLogo } from "@/lib/personalizacion/combinaciones-en-pantalla";
import {
  bordadosDeLaPrenda,
  piezasConElBordado,
  quitarDePiezas,
  quitarDeTodas,
  textoDeLoQuitado,
  type BordadoDeLaPrenda,
} from "@/lib/quitar-un-bordado";
import { posicionParaCliente } from "@/lib/presentacion-de-cobro";
import { tecnicaDelCompilador } from "@/lib/tecnica-del-compilador";

/* COLOR DE HILO DEL BORDADO · en «Editar esta prenda» de la hoja 5.1
 * (Diego, 2026-10-21). Por cada bordado de ESTA prenda, los hilos que hoy
 * trae su logotipo; cada uno se puede cambiar por otro del catálogo real
 * (`CATALOGO_PARA_BUSCAR`: carta IRIS cruzada con pvcatcolor) y la imagen se
 * recolorea. Se guarda en el `mapaHilos` de esta partida (lógica pura en
 * `src/lib/hilo-por-prenda.ts`); los montos no cambian. Las reglas del ERP
 * para escoger un hilo (dado de baja, repetido, tope de 12) son las de
 * `reglas-hilos.ts`, las mismas del estudio. */

const A_LA_VISTA = 24;

/* QUITAR UN BORDADO (comentario 20 de sucursal, 2026-12-21). Cada bordado de
 * la prenda —logotipo o TEXTO en una posición— con su «Quitar» (≥44 px). Con
 * varias piezas pregunta «¿de las N o solo de algunas?»; «Solo de algunas» es
 * la selección por piezas del 17 (contador por talla, `personalizarPiezas`).
 * Antes de escribir se respalda el pedido: la franja dice qué cambió y trae
 * «Deshacer» (hash exacto). Con firma, la tira y lo dice. Quitar no cierra la
 * sección ni avanza (C44). Lógica pura en `src/lib/quitar-un-bordado.ts`. */
type AvisoDeQuitar = {
  que: string;
  tipo: "logo" | "texto";
  contenido: string;
  lugar: string;
  piezas: number;
  totalAntes: number;
  habiaFirma: boolean;
  quedoSinBordado: boolean;
};

export function QuitarBordados({ partida }: { partida: Partida }) {
  const {
    partidas,
    actualizarPartida,
    totales,
    firma,
    setFirma,
    respaldo,
    respaldar,
    deshacer,
  } = usePedido();
  const lista = bordadosDeLaPrenda(partida);
  const [abierto, setAbierto] = useState<{ llave: string; algunas: Record<string, number> | null } | null>(null);
  const [aviso, setAviso] = useState<AvisoDeQuitar | null>(null);
  const [motivo, setMotivo] = useState<string | null>(null);
  const vigente = aviso && respaldo?.que === aviso.que ? aviso : null;
  if (lista.length === 0 && !vigente)
    return aviso?.quedoSinBordado ? (
      <p className="hoja-hilos__vacio" role="status" data-testid="prenda-quedo-sin-bordado">
        Esta prenda quedó sin bordado: se quitó su único bordado.
      </p>
    ) : null;

  const aplicar = (b: BordadoDeLaPrenda, algunas: Record<string, number> | null) => {
    const lugar = posicionParaCliente(b.posicion, partida.modelo) ?? b.posicion;
    const que = `Quitar ${b.tipo === "texto" ? "el texto" : "el logotipo"} ${b.contenido} de ${lugar}`;
    const totalAntes = totales.total;
    let piezas = b.piezas;
    let quedo: Partida | undefined;
    if (algunas) {
      const sel = Object.entries(algunas)
        .filter(([, n]) => n > 0)
        .map(([sku, cantidad]) => ({ sku, cantidad }));
      const r = quitarDePiezas(partidas, partida.id, b, sel);
      if (r.motivo || r.piezas === 0) return setMotivo(r.motivo ?? "Elige al menos una pieza.");
      quedo = r.partidas.find((x) => x.id === partida.id);
      if (!quedo) return;
      respaldar(que);
      /* Quitar no mueve piezas a otra prenda: sólo cambia ésta. */
      actualizarPartida(partida.id, {
        renglones: quedo.renglones,
        ...(quedo.llevaBordado === false ? { llevaBordado: false } : {}),
      });
      piezas = r.piezas;
    } else {
      respaldar(que);
      quedo = quitarDeTodas(partida, b);
      actualizarPartida(partida.id, quedo);
    }
    /* Quitar un bordado cambia lo firmado: la firma se tira y la franja dice
     * qué cambió para volver a firmar. */
    if (firma) setFirma(null);
    setMotivo(null);
    setAbierto(null);
    setAviso({
      que,
      tipo: b.tipo,
      contenido: b.contenido,
      lugar,
      piezas,
      totalAntes,
      habiaFirma: firma !== null,
      quedoSinBordado: !!quedo && bordadosDeLaPrenda(quedo).length === 0,
    });
  };

  return (
    <section className="hoja-hilos" data-testid="bordados-de-la-prenda">
      {lista.length > 0 && (
        <table className="hoja-tabla hoja-tabla--hilos">
          <caption className="hoja-hilos__titulo">Bordados de esta prenda</caption>
          <tbody>
            {lista.map((b) => {
              const lugar = posicionParaCliente(b.posicion, partida.modelo) ?? b.posicion;
              const esto = abierto?.llave === b.llave ? abierto : null;
              const porTalla = esto?.algunas ? piezasConElBordado(partida, b) : [];
              const elegidas = esto?.algunas
                ? Object.values(esto.algunas).reduce((a, n) => a + n, 0)
                : 0;
              const nombreQuitar = b.tipo === "texto" ? "Quitar texto" : "Quitar logotipo";
              return (
                <tr
                  key={b.llave}
                  data-testid="bordado-de-la-prenda"
                  data-posicion={b.posicion}
                  data-tipo={b.tipo}
                >
                  <td>
                    <b>{lugar}</b> · {b.tipo === "texto" ? `Texto «${b.contenido}»` : b.contenido}
                    <small> · {b.piezas} {b.piezas === 1 ? "pieza" : "piezas"}</small>
                    {esto && (
                      <div className="hoja-quitar__confirmar" role="group" data-testid="quitar-bordado-confirmar">
                        {!esto.algunas ? (
                          <>
                            <span>
                              ¿Quitar {b.tipo === "texto" ? "el texto" : "el logotipo"} de {lugar}
                              {b.piezas > 1 ? `: de las ${b.piezas} piezas o solo de algunas?` : "?"}
                            </span>
                            <button
                              type="button"
                              className="press hoja-hilos__quitar"
                              data-testid="quitar-bordado-de-todas"
                              onClick={() => aplicar(b, null)}
                            >
                              {b.piezas > 1 ? `${nombreQuitar} de las ${b.piezas} piezas` : nombreQuitar}
                            </button>
                            {b.piezas > 1 && (
                              <button
                                type="button"
                                className="press hoja-hilos__cambiar"
                                data-testid="quitar-bordado-de-algunas"
                                onClick={() => setAbierto({ llave: b.llave, algunas: {} })}
                              >
                                Solo de algunas
                              </button>
                            )}
                          </>
                        ) : (
                          <>
                            {porTalla.map((t) => {
                              const n = esto.algunas?.[t.sku] ?? 0;
                              const poner = (v: number) =>
                                setAbierto({
                                  llave: b.llave,
                                  algunas: { ...esto.algunas, [t.sku]: Math.max(0, Math.min(t.cantidad, v)) },
                                });
                              return (
                                <span key={t.sku} className="hoja-quitar__talla" data-testid="quitar-bordado-talla">
                                  {t.talla}
                                  <button type="button" className="press hoja-hilos__cambiar" aria-label={`Una pieza menos de ${t.talla}`} onClick={() => poner(n - 1)}>
                                    −
                                  </button>
                                  <b className="tabular-nums" data-testid="quitar-bordado-n">{n}</b>
                                  <button type="button" className="press hoja-hilos__cambiar" aria-label={`Una pieza más de ${t.talla}`} onClick={() => poner(n + 1)}>
                                    +
                                  </button>
                                  <small>de {t.cantidad}</small>
                                </span>
                              );
                            })}
                            <button
                              type="button"
                              className="press hoja-hilos__quitar"
                              data-testid="quitar-bordado-aplicar"
                              disabled={elegidas === 0}
                              onClick={() => aplicar(b, esto.algunas)}
                            >
                              Quitar de {elegidas} {elegidas === 1 ? "pieza" : "piezas"}
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          className="press hoja-hilos__cambiar"
                          onClick={() => {
                            setAbierto(null);
                            setMotivo(null);
                          }}
                        >
                          Conservar
                        </button>
                        {motivo && <small role="alert">{motivo}</small>}
                      </div>
                    )}
                  </td>
                  <td>
                    {!esto && (
                      <button
                        type="button"
                        className="press hoja-hilos__quitar"
                        aria-label={`Quitar ${b.tipo === "texto" ? "el texto" : "el logotipo"} de ${lugar}`}
                        data-testid={b.tipo === "texto" ? "quitar-texto-de-la-prenda" : "quitar-logo-de-la-prenda"}
                        onClick={() => setAbierto({ llave: b.llave, algunas: null })}
                      >
                        <Trash2 aria-hidden className="size-3.5" />
                        Quitar
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {vigente && (
        <div role="status" className="hoja-agregar__franja mov-entra" data-testid="quitar-bordado-franja">
          <p data-testid="quitar-bordado-franja-texto">
            {textoDeLoQuitado({ ...vigente, totalDespues: totales.total })}
            {vigente.quedoSinBordado && (
              <span data-testid="prenda-quedo-sin-bordado"> · Esta prenda quedó sin bordado.</span>
            )}
            {vigente.habiaFirma && (
              <strong data-testid="quitar-bordado-firma">
                {" "}
                · Se quitó la firma: el cliente firmó otro bordado, hay que volver a firmar.
              </strong>
            )}
          </p>
          <button
            type="button"
            className="hoja-agregar__deshacer"
            data-testid="quitar-bordado-deshacer"
            onClick={() => {
              deshacer();
              setAviso(null);
            }}
          >
            Deshacer
          </button>
        </div>
      )}
    </section>
  );
}

const nombreDelHilo = (h: HiloDelCatalogo) => h.erp?.nombre ?? h.nombre;
/** «ROJO 1147»: el nombre del ERP a veces ya trae la clave; no se repite. */
const conClave = (nombre: string | null | undefined, clave: string | null) => {
  const n = nombre?.trim() ?? "";
  if (!clave) return n;
  return n.includes(clave) ? n : [n, clave].filter(Boolean).join(" ");
};

export function HilosDeLaPrenda({ partida }: { partida: Partida }) {
  useArtesConHilos();
  const {
    actualizarPartida,
    parcharLogotipo,
    firma,
    setFirma,
    partidas,
    combinaciones,
    setCombinaciones,
  } = usePedido();
  const bordados = bordadosConHilos(partida);
  const [porCambiar, setPorCambiar] = useState<{
    posicion: string;
    logo: string;
    mapa: MapaDeHilos;
    texto: string;
    eleccion: Eleccion;
  } | null>(null);
  if (bordados.length === 0) return null;

  const guardar = (posicion: string, logo: string, mapa: MapaDeHilos, e: Eleccion) => {
    /* UN LOGOTIPO NUEVO ES UNA CLAVE EN EL NT, con UNA imagen y UN juego de
     * hilos (auditoría 2026-12-09): el hilo cambiado aquí vale para ese
     * logotipo en TODO el pedido, como en el estudio (`paso3/Logo.tsx`). Antes
     * se guardaba sólo en esta prenda: su previa se firmaba con el hilo nuevo
     * y al NT viajaban la imagen y los hilos del primer uso. Un logotipo del
     * catálogo sigue por prenda (definido 2026-10-21). */
    /* COMBINACIONES DE HILO (comentario 8, 2026-12-21): el hilo se escribe en
     * las piezas de la combinación que se está viendo. Si es una con nombre,
     * cambia en la tabla del pedido y en todas las piezas que la llevan. */
    if (e.combinacionId) {
      const llave = llaveDelLogotipo(e);
      const r = conMapaDeCombinacion({ partidas, combinaciones }, llave, e.combinacionId, mapa);
      setCombinaciones(r.combinaciones);
      conRecodificacionesDelLogo(r.partidas, llave).forEach((p, i) => {
        if (p !== partidas[i]) actualizarPartida(p.id, { renglones: p.renglones });
      });
      return;
    }
    if (esLogoNuevo(e)) return parcharLogotipo(esElMismoLogoNuevo(e), parcheDeMapa(mapa));
    return actualizarPartida(partida.id, {
      /* 2026-10-23 · cambiar hilos de un logotipo existente es una nueva
       * recodificación (`recodificacion-por-cambio.ts`). */
      /* En TODOS los juegos de la talla (grupos de piezas, 2026-12-09): el
       * mapa y su recodificación son del logotipo, no del grupo activo. */
      renglones: conMapaEnLaPartida(partida, posicion, logo, mapa).renglones.map((r) =>
        conTodosLosJuegos(r, (juego) =>
          Object.fromEntries(
            Object.entries(juego).map(([k, x]) => [
              k,
              conRecodificacionPorCambio(x, tecnicaDeDigitalizacion(x.tipo).sku === "LG013A"),
            ]),
          ),
        ),
      ),
    });
  };

  /* 2026-10-23 · LA TABLA (Diego): el mismo formato de las tablas de arriba
   * en la hoja (`hoja-tabla`). Una fila por color de cada logotipo; la
   * primera celda —miniatura, posición y «Quitar»— abarca todos los colores
   * de ese logotipo. Un logotipo de otra sucursal enseña sus hilos en gris
   * con el motivo (`edicionDelLogo`). */
  return (
    <section className="hoja-hilos" data-testid="hilos-de-la-prenda">
      <table className="hoja-tabla hoja-tabla--hilos">
        <caption className="hoja-hilos__titulo">Color de hilo del bordado</caption>
        <thead>
          <tr>
            <th>Logotipo · posición</th>
            <th>Color de hilo</th>
            <th>Clave IRIS</th>
            <th>
              <span className="sr-only">Cambiar</span>
            </th>
          </tr>
        </thead>
        {bordados.map((b) => {
          const e = b.eleccion;
          const src = e.arteDelCliente
            ? e.logoNombre.startsWith("data:")
              ? e.logoNombre
              : null
            : urlArteLogo(e.logo);
          const visto = arteConHilos(src, b.mapa);
          const nombre = nombreDeLogo(e.logo, e.logoNombre, "Arte del cliente");
          const lugar = posicionParaCliente(b.posicion, partida.modelo) ?? b.posicion;
          const edicion = edicionDelLogo(e);
          const areas = b.mapa?.areas ?? [];
          const filas = Math.max(1, areas.length) + (edicion.motivo ? 1 : 0);
          const celdaLogo = (
            <td rowSpan={filas} className="hoja-hilos__logo">
              <div className="hoja-hilos__arte">
                {visto ? (
                  <img
                    src={visto}
                    alt={`Logotipo ${nombre} con sus hilos`}
                    data-testid="hilos-prenda-arte"
                    data-cambios={huellaDeCambios(b.mapa)}
                    data-recoloreado={visto !== src ? "si" : "no"}
                  />
                ) : (
                  <ImageOff aria-hidden className="size-5" />
                )}
                <span>
                  <b>{lugar}</b>
                  {nombre}
                </span>
              </div>
              {/* «Quitar» vive en «Bordados de esta prenda» (comentario 20). */}
            </td>
          );
          return (
            <tbody
              key={b.posicion}
              data-testid="hilos-prenda-bordado"
              data-posicion={b.posicion}
              data-bloqueado={edicion.hilos ? undefined : "si"}
            >
              {areas.length > 0 ? (
                areas.map((a, i) => (
                  <AreaConHilo
                    key={a.id}
                    area={a}
                    mapa={b.mapa!}
                    antes={i === 0 ? celdaLogo : null}
                    bloqueado={!edicion.hilos}
                    tipo={tecnicaDelCompilador(e.tipo)}
                    onElegir={(h) => {
                      const nuevo = cambiarHiloDelArea(b.mapa!, a.id, {
                        clave: h.clave,
                        nombre: nombreDelHilo(h),
                        rgb: h.rgb,
                      });
                      if (nuevo === b.mapa) return;
                      /* Con la firma puesta, el hilo es parte de lo firmado
                       * («el color del hilo», evidencia-preview.ts): cambiarlo
                       * la tira. Se pregunta antes. */
                      if (firma)
                        setPorCambiar({
                          posicion: b.posicion,
                          logo: e.logo,
                          mapa: nuevo,
                          texto: conClave(nombreDelHilo(h), h.clave),
                          eleccion: e,
                        });
                      else guardar(b.posicion, e.logo, nuevo, e);
                    }}
                  />
                ))
              ) : (
                <tr>
                  {celdaLogo}
                  <td colSpan={3} className="hoja-hilos__vacio" data-testid="hilos-prenda-sin-mapa">
                    Este logotipo no trae sus hilos leídos todavía: se eligen en el estudio del
                    logotipo.
                  </td>
                </tr>
              )}
              {edicion.motivo && (
                <tr>
                  <td colSpan={3} className="hoja-hilos__motivo" data-testid="hilos-bloqueados">
                    {edicion.motivo}
                  </td>
                </tr>
              )}
            </tbody>
          );
        })}
      </table>
      {/* COMBINACIONES DE HILO (comentario 8): la de cada grupo de piezas se
       * ve aquí sin abrir nada (nombre, muestras y piezas) y se cambia aquí. */}
      {[...new Map(bordados.map((b) => [llaveDelLogotipo(b.eleccion), b.eleccion])).entries()].map(
        ([llave, e]) => (
          <CombinacionesDeHilo
            key={llave}
            logo={llave}
            referencia={e}
            partidaId={partida.id}
            bloqueo={edicionDelLogo(e).hilos ? null : edicionDelLogo(e).motivo}
          />
        ),
      )}
      {porCambiar && (
        <ConfirmarAccion
          titulo={`¿Cambiar el hilo a ${porCambiar.texto}? Se pierde la firma`}
          detalle="El color del hilo es parte de lo que el cliente firmó: habrá que volver a firmar."
          seguro="Conservar"
          destruir="Cambiar hilo"
          onCancelar={() => setPorCambiar(null)}
          onConfirmar={() => {
            guardar(porCambiar.posicion, porCambiar.logo, porCambiar.mapa, porCambiar.eleccion);
            setPorCambiar(null);
          }}
        />
      )}
    </section>
  );
}

function AreaConHilo({
  area: a,
  mapa,
  antes,
  bloqueado,
  tipo,
  onElegir,
}: {
  area: AreaDelLogo;
  mapa: MapaDeHilos;
  /** La celda del logotipo (sólo en la primera fila de cada logotipo). */
  antes: ReactNode;
  /** Logotipo de otra sucursal: los hilos se ven en gris y no se cambian. */
  bloqueado: boolean;
  tipo: number | null;
  onElegir: (h: HiloDelCatalogo) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const lista = useMemo(
    () => (abierto ? buscarHilo(CATALOGO_PARA_BUSCAR, texto).slice(0, A_LA_VISTA) : []),
    [abierto, texto],
  );
  const otras = mapa.areas.filter((x) => x.id !== a.id && x.hiloClave).map((x) => x.hiloClave!);
  const motivo = (h: HiloDelCatalogo) => {
    if (h.clave === a.hiloClave) return null;
    const d = puedeAgregarHilo(otras, h, { tipoLogotipo: tipo, descripcionTela: null });
    return d.ok ? null : d.motivo;
  };
  const etiqueta = a.hiloClave ? conClave(a.hiloNombre, a.hiloClave) : "Sin hilo";
  return (
    <tr
      className="hoja-hilos__area"
      data-testid="hilo-prenda-area"
      data-hilo-clave={a.hiloClave ?? ""}
      data-bloqueado={bloqueado ? "si" : undefined}
    >
      {antes}
      <td>
        <span className="hoja-hilos__fila">
          <span
            className="hoja-hilos__muestra"
            aria-hidden
            style={a.hiloRgb ? { background: a.hiloRgb } : undefined}
            data-sin-color={a.hiloRgb ? undefined : "si"}
          />
          <span className="hoja-hilos__nombre" data-testid="hilo-prenda-nombre">
            {etiqueta}
            {a.cambioEnHoja && (
              <small data-testid="hilo-prenda-antes">
                antes {conClave(a.cambioEnHoja.nombre, a.cambioEnHoja.clave)}
              </small>
            )}
          </span>
        </span>
        {abierto && !bloqueado && (
          <div className="hoja-hilos__buscador">
            <label className="hoja-hilos__campo">
              <Search aria-hidden className="size-3.5" />
              <input
                type="search"
                value={texto}
                onChange={(ev) => setTexto(ev.target.value)}
                placeholder="Nombre o clave IRIS (rojo, 1147…)"
                aria-label="Buscar hilo del catálogo por nombre o clave"
                data-testid="hilo-prenda-buscar"
              />
            </label>
            <ul className="hoja-hilos__opciones" role="listbox" aria-label="Hilos del catálogo">
              {lista.map((h) => {
                const m = motivo(h);
                return (
                  <li key={h.clave}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={h.clave === a.hiloClave}
                      disabled={m != null}
                      title={m ?? undefined}
                      className="press hoja-hilos__opcion"
                      data-testid={`hilo-prenda-opcion-${h.clave}`}
                      onClick={() => {
                        onElegir(h);
                        setAbierto(false);
                        setTexto("");
                      }}
                    >
                      <span
                        className="hoja-hilos__muestra"
                        aria-hidden
                        style={h.rgb ? { background: h.rgb } : undefined}
                        data-sin-color={h.rgb ? undefined : "si"}
                      />
                      <span>
                        {nombreDelHilo(h).includes(h.clave) ? (
                          nombreDelHilo(h)
                        ) : (
                          <>
                            {nombreDelHilo(h)} <b className="tabular-nums">{h.clave}</b>
                          </>
                        )}
                        {h.colorEstimado && <small> · color por confirmar</small>}
                        {m && <small> · {m}</small>}
                      </span>
                    </button>
                  </li>
                );
              })}
              {lista.length === 0 && (
                <li className="hoja-hilos__vacio">Ningún hilo con ese nombre.</li>
              )}
            </ul>
          </div>
        )}
      </td>
      <td className="hoja-hilos__clave">{a.hiloClave ?? "—"}</td>
      <td>
        <button
          type="button"
          className="press hoja-hilos__cambiar"
          aria-expanded={abierto}
          disabled={bloqueado}
          onClick={() => setAbierto((v) => !v)}
          data-testid="hilo-prenda-cambiar"
        >
          {abierto ? "Cerrar" : "Cambiar hilo"}
        </button>
      </td>
    </tr>
  );
}
