import { conRecodificacionPorCambio, edicionDelLogo } from "@/lib/erp/recodificacion-por-cambio";
import { tecnicaDeDigitalizacion } from "@/lib/digitalizacion";
import { useMemo, useState } from "react";
import { ImageOff, Search } from "lucide-react";
import { ConfirmarAccion } from "@/components/ConfirmarAccion";
import type { Partida } from "@/lib/calculo";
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

const nombreDelHilo = (h: HiloDelCatalogo) => h.erp?.nombre ?? h.nombre;
/** «ROJO 1147»: el nombre del ERP a veces ya trae la clave; no se repite. */
const conClave = (nombre: string | null | undefined, clave: string | null) => {
  const n = nombre?.trim() ?? "";
  if (!clave) return n;
  return n.includes(clave) ? n : [n, clave].filter(Boolean).join(" ");
};

export function HilosDeLaPrenda({ partida }: { partida: Partida }) {
  useArtesConHilos();
  const { actualizarPartida, firma } = usePedido();
  const bordados = bordadosConHilos(partida);
  const [porCambiar, setPorCambiar] = useState<{
    posicion: string;
    logo: string;
    mapa: MapaDeHilos;
    texto: string;
  } | null>(null);
  if (bordados.length === 0) return null;

  const guardar = (posicion: string, logo: string, mapa: MapaDeHilos) =>
    actualizarPartida(partida.id, {
      /* 2026-10-23 · cambiar hilos de un logotipo existente es una nueva
       * recodificación (`recodificacion-por-cambio.ts`). */
      renglones: conMapaEnLaPartida(partida, posicion, logo, mapa).renglones.map((r) => ({
        ...r,
        elecciones: Object.fromEntries(
          Object.entries(r.elecciones).map(([k, x]) => [
            k,
            conRecodificacionPorCambio(x, tecnicaDeDigitalizacion(x.tipo).sku === "LG013A"),
          ]),
        ),
      })),
    });

  return (
    <section className="hoja-hilos" data-testid="hilos-de-la-prenda">
      <h5 className="hoja-hilos__titulo">Color de hilo del bordado</h5>
      {bordados.map((b) => {
        const e = b.eleccion;
        const src = e.arteDelCliente
          ? e.logoNombre.startsWith("data:")
            ? e.logoNombre
            : null
          : urlArteLogo(e.logo);
        const visto = arteConHilos(src, b.mapa);
        return (
          <div
            key={b.posicion}
            className="hoja-hilos__bordado"
            data-testid="hilos-prenda-bordado"
            data-posicion={b.posicion}
          >
            <div className="hoja-hilos__arte">
              {visto ? (
                <img
                  src={visto}
                  alt={`Logotipo ${nombreDeLogo(e.logo, e.logoNombre, "Arte del cliente")} con sus hilos`}
                  data-testid="hilos-prenda-arte"
                  data-cambios={huellaDeCambios(b.mapa)}
                  data-recoloreado={visto !== src ? "si" : "no"}
                />
              ) : (
                <ImageOff aria-hidden className="size-5" />
              )}
              <span>{posicionParaCliente(b.posicion, partida.modelo) ?? b.posicion}</span>
            </div>
            {edicionDelLogo(e).motivo && (
              <p className="text-[12px] text-muted-foreground" data-testid="hilos-bloqueados">
                {edicionDelLogo(e).motivo}
              </p>
            )}
            {b.mapa && b.mapa.areas.length > 0 ? (
              <fieldset
                disabled={!edicionDelLogo(e).hilos}
                className="contents disabled:opacity-50"
              >
                <ul className="hoja-hilos__areas">
                  {b.mapa.areas.map((a) => (
                    <AreaConHilo
                      key={a.id}
                      area={a}
                      mapa={b.mapa!}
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
                          });
                        else guardar(b.posicion, e.logo, nuevo);
                      }}
                    />
                  ))}
                </ul>
              </fieldset>
            ) : (
              <p className="hoja-hilos__vacio" data-testid="hilos-prenda-sin-mapa">
                Este logotipo no trae sus hilos leídos todavía: se eligen en el estudio del
                logotipo.
              </p>
            )}
          </div>
        );
      })}
      {porCambiar && (
        <ConfirmarAccion
          titulo={`¿Cambiar el hilo a ${porCambiar.texto}? Se pierde la firma`}
          detalle="El color del hilo es parte de lo que el cliente firmó: habrá que volver a firmar."
          seguro="Conservar"
          destruir="Cambiar hilo"
          onCancelar={() => setPorCambiar(null)}
          onConfirmar={() => {
            guardar(porCambiar.posicion, porCambiar.logo, porCambiar.mapa);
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
  tipo,
  onElegir,
}: {
  area: AreaDelLogo;
  mapa: MapaDeHilos;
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
    <li
      className="hoja-hilos__area"
      data-testid="hilo-prenda-area"
      data-hilo-clave={a.hiloClave ?? ""}
    >
      <div className="hoja-hilos__fila">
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
        <button
          type="button"
          className="press hoja-hilos__cambiar"
          aria-expanded={abierto}
          onClick={() => setAbierto((v) => !v)}
          data-testid="hilo-prenda-cambiar"
        >
          {abierto ? "Cerrar" : "Cambiar hilo"}
        </button>
      </div>
      {abierto && (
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
    </li>
  );
}
