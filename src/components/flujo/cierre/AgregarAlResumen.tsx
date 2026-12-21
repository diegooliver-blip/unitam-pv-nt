import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ImageOff, Plus, X } from "lucide-react";
import { BuscadorDeLista, Resaltado } from "@/components/BuscadorDeLista";
import { FichaPrenda } from "@/components/flujo/FichaPrenda";
import {
  nombreDeLoAgregado,
  origenesParaCopiarElBordado,
  partidaDesdeLaFicha,
  textoDeLoAgregado,
} from "@/lib/agregar-en-el-resumen";
import type { CamposDeBusqueda } from "@/lib/buscador/motor";
import { leerConsulta, paraComparar, partirSkuConTalla } from "@/lib/busqueda-rapida";
import { buscarHibrido, textoDeLaPrenda, vocabularioDe } from "@/lib/busqueda-semantica";
import { PRENDAS, rangoPrenda, seOfrece, type Prenda } from "@/lib/catalogo-oficial";
import { variantesDelModelo } from "@/lib/edicion-pedido";
import { useProductosDelErp } from "@/lib/erp/bridge-cliente";
import { catalogoVivo } from "@/lib/erp/catalogo-vivo";
import { fotoDe } from "@/lib/fotos";
import { piezasDe, usePedido, type RenglonTalla } from "@/lib/pedido-erp";
import { listaValida } from "@/lib/precios";
import { compararPrendas } from "@/lib/vitrinas-del-catalogo";
import { AgregarDigitalizacion } from "./AgregarDigitalizacion";
import "./agregar-al-resumen.css";

/* «AGREGAR» EN EL RESUMEN DEL PEDIDO (comentario 6 de sucursal, 2026-12-21).
 *
 * Desde la hoja final se agrega una prenda o una digitalización SIN salir de
 * ella: un botón abre en ventana el buscador único (`BuscadorDeLista`) con dos
 * filtros. La prenda se captura con la MISMA ficha del catálogo (`FichaPrenda`:
 * colores, existencias vivas, lista del pedido y precio vivo), y entra al final
 * del pedido: nada de lo ya capturado se mueve. Antes de agregar se guarda la
 * foto del pedido (`respaldar`) y una franja dice QUÉ cambió, con «Deshacer».
 *
 * La ventana va en un portal: la hoja se pinta al 80 % (`zoom`) y la ficha debe
 * verse a su tamaño. */

const CUERPO = "agregar-resumen__cuerpo";
type Filtro = "prendas" | "digitalizacion";

type Aviso = {
  /** El `que` del respaldo: mientras siga siendo el vigente, hay «Deshacer». */
  que: string;
  nombre: string;
  piezas: number | null;
  totalAntes: number;
  /** La prenda agregada; `null` si fue una digitalización. */
  partidaId: string | null;
  habiaFirma: boolean;
};

const camposDePrenda = (p: Prenda): CamposDeBusqueda => ({
  nombre: p.descripcion || p.sku,
  clave: p.sku,
  extras: [p.color, p.material, p.clase].filter(Boolean),
});
const llaveDePrenda = (p: Prenda) => p.sku;

export function AgregarAlResumen({
  onAbrirEstudio,
}: {
  /** Abre el estudio que la hoja ya tiene, sobre la prenda recién agregada. */
  onAbrirEstudio: (partidaId: string) => void;
}) {
  const {
    partidas,
    encabezado,
    totales,
    firma,
    respaldo,
    respaldar,
    deshacer,
    agregarPartida,
    aplicarPersonalizacion,
  } = usePedido();
  const lista = listaValida(encabezado.lista);
  const [abierta, setAbierta] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>("prendas");
  const [prenda, setPrenda] = useState<Prenda | null>(null);
  const [porAsignar, setPorAsignar] = useState<number | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);

  /* El MISMO catálogo del paso de prendas: vivo contra el ERP, sólo lo que se
   * ofrece (`seOfrece`; sin foto sale con «Foto pendiente») y sin lo que la
   * lista del pedido no cotiza. La que no tiene precio en ninguna lista se ve y
   * se declara, y su ficha no deja agregarla (placeholder honesto). */
  const productosErp = useProductosDelErp().r?.datos ?? null;
  const catalogo = useMemo(
    () =>
      catalogoVivo(PRENDAS, productosErp)
        .filter(seOfrece)
        .filter((m) => !(m.cotizable && !rangoPrenda(m.sku, lista)))
        .sort(compararPrendas()),
    [productosErp, lista],
  );
  const vocabulario = useMemo(() => vocabularioDe(catalogo), [catalogo]);
  const desplegados = useMemo(
    () => new Map(catalogo.map((m) => [m.sku, textoDeLaPrenda(m)] as const)),
    [catalogo],
  );
  /* Los atajos del catálogo: «12*polo» y el SKU de 15 con talla. Las piezas
   * del multiplicador esperan aquí a la talla que se toque en la ficha. */
  const cantidadTecleada = useRef<number | null>(null);
  const consultar = useCallback(
    async (q: string): Promise<readonly Prenda[]> => {
      const c = leerConsulta(q);
      cantidadTecleada.current = c.cantidad;
      const conTalla = partirSkuConTalla(c.texto, (modelo) =>
        catalogo.some((m) => m.sku.toUpperCase() === modelo),
      );
      const t = paraComparar(conTalla ? conTalla.modelo : c.texto.trim());
      if (!t) return [];
      return buscarHibrido(catalogo, t, vocabulario, (m) => desplegados.get(m.sku) ?? "", null)
        .lista;
    },
    [catalogo, vocabulario, desplegados],
  );

  const cerrar = useCallback(() => {
    setAbierta(false);
    setPrenda(null);
    setFiltro("prendas");
  }, []);
  useEffect(() => {
    if (!abierta) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && cerrar();
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [abierta, cerrar]);

  const agregar = (p: Prenda, renglones: RenglonTalla[], irABordado: boolean) => {
    const partida = partidaDesdeLaFicha(p, lista, renglones);
    const nombre = nombreDeLoAgregado(partida);
    const que = `Agregar ${nombre}`;
    /* La foto del pedido ANTES de escribir: «Deshacer» lo deja exacto. */
    respaldar(que);
    const id = agregarPartida(partida);
    setAviso({
      que,
      nombre,
      piezas: renglones.reduce((a, r) => a + r.cantidad, 0),
      totalAntes: totales.total,
      partidaId: id,
      habiaFirma: firma !== null,
    });
    cerrar();
    if (irABordado) onAbrirEstudio(id);
  };

  const elegirFiltro = (f: Filtro) => {
    setPrenda(null);
    setFiltro(f);
    /* La digitalización la escribe su propia hoja: la foto se toma al entrar. */
    if (f === "digitalizacion") respaldar("Agregar digitalización");
  };

  /* La franja vive mientras su respaldo sea el vigente: tras «Deshacer», o si
   * otra edición dejó el suyo, ya no promete deshacer lo que no puede. */
  const vigente = aviso && respaldo?.que === aviso.que ? aviso : null;
  const agregada = vigente?.partidaId
    ? (partidas.find((p) => p.id === vigente.partidaId) ?? null)
    : null;
  const origenes = useMemo(
    () => (agregada ? origenesParaCopiarElBordado(partidas, agregada.id) : []),
    [partidas, agregada],
  );
  const [copiado, setCopiado] = useState<string | null>(null);
  const yaCopiado = !!agregada && copiado === agregada.id;

  return (
    <div className="hoja-agregar">
      <button
        type="button"
        className="hoja-agregar__boton press"
        data-testid="hoja-agregar"
        onClick={() => setAbierta(true)}
      >
        <Plus aria-hidden className="size-5" />
        Agregar
        <span>prenda o digitalización</span>
      </button>

      {vigente && (
        <div role="status" className="hoja-agregar__franja mov-entra" data-testid="hoja-agregado">
          <p data-testid="hoja-agregado-texto">
            {textoDeLoAgregado({
              nombre: vigente.nombre,
              piezas: agregada ? piezasDe(agregada) : vigente.piezas,
              totalAntes: vigente.totalAntes,
              totalDespues: totales.total,
            })}
            {vigente.habiaFirma && (
              <strong data-testid="hoja-agregado-firma"> · Hay que volver a firmar.</strong>
            )}
          </p>
          {/* P6-R3 · en UNA línea y opcional: copiar el bordado de otra prenda
           * compatible o abrir el estudio. No hacer nada también vale. */}
          {agregada && (
            <div className="hoja-agregar__bordado" data-testid="hoja-agregado-bordado">
              {yaCopiado ? (
                <span>Bordado copiado.</span>
              ) : (
                origenes.slice(0, 2).map((o) => {
                  const de = partidas.find((p) => p.id === o.origenId);
                  return (
                    <button
                      key={o.origenId}
                      type="button"
                      data-testid="hoja-agregado-copiar-bordado"
                      onClick={() => {
                        aplicarPersonalizacion(agregada.id, o.origenId);
                        setCopiado(agregada.id);
                      }}
                    >
                      Copiar el bordado de {de ? nombreDeLoAgregado(de) : `la ${o.numero}`}
                    </button>
                  );
                })
              )}
              <button
                type="button"
                data-testid="hoja-agregado-abrir-estudio"
                onClick={() => onAbrirEstudio(agregada.id)}
              >
                Abrir el estudio
              </button>
            </div>
          )}
          <button
            type="button"
            className="hoja-agregar__deshacer"
            data-testid="hoja-agregado-deshacer"
            onClick={() => {
              deshacer();
              setAviso(null);
            }}
          >
            Deshacer
          </button>
          <button
            type="button"
            className="hoja-agregar__cerrar-franja"
            aria-label="Cerrar el aviso"
            onClick={() => setAviso(null)}
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>
      )}

      {abierta &&
        createPortal(
          <div
            className="agregar-resumen"
            role="dialog"
            aria-modal="true"
            aria-label="Agregar al pedido"
            data-testid="resumen-agregar"
            onClick={cerrar}
          >
            <div className="agregar-resumen__caja" onClick={(e) => e.stopPropagation()}>
              <header className="agregar-resumen__cabeza">
                <h3>Agregar al pedido</h3>
                <div role="tablist" aria-label="Qué agregar" className="agregar-resumen__filtros">
                  {(
                    [
                      ["prendas", "Prendas"],
                      ["digitalizacion", "Digitalización"],
                    ] as const
                  ).map(([f, rotulo]) => (
                    <button
                      key={f}
                      type="button"
                      role="tab"
                      aria-selected={filtro === f}
                      data-testid={`resumen-agregar-filtro-${f}`}
                      onClick={() => elegirFiltro(f)}
                    >
                      {rotulo}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="agregar-resumen__cerrar press"
                  aria-label="Cerrar sin agregar"
                  data-testid="resumen-agregar-cerrar"
                  onClick={cerrar}
                >
                  <X aria-hidden className="size-5" />
                </button>
              </header>
              <div className={CUERPO}>
                {filtro === "digitalizacion" ? (
                  <AgregarDigitalizacion
                    onCerrar={() => elegirFiltro("prendas")}
                    onListo={() => {
                      setAviso({
                        que: "Agregar digitalización",
                        nombre: "una digitalización",
                        piezas: null,
                        totalAntes: totales.total,
                        partidaId: null,
                        habiaFirma: firma !== null,
                      });
                      cerrar();
                    }}
                  />
                ) : prenda ? (
                  <FichaPrenda
                    key={prenda.sku}
                    prenda={prenda}
                    lista={lista}
                    porAsignar={porAsignar}
                    colores={variantesDelModelo(prenda.sku)}
                    onCambiarColor={setPrenda}
                    onCerrar={() => setPrenda(null)}
                    onAgregar={(renglones, irABordado) => agregar(prenda, renglones, irABordado)}
                    contenedor={`.${CUERPO}`}
                  />
                ) : (
                  <BuscadorDeLista<Prenda>
                    consultar={consultar}
                    campos={camposDePrenda}
                    llave={llaveDePrenda}
                    etiqueta="Buscar una prenda para agregar"
                    placeholder="Nombre, color o clave · 12*polo"
                    autoFocus
                    tope={40}
                    claseDeLista="max-h-[60dvh]"
                    testids={{
                      raiz: "resumen-agregar-buscador",
                      campo: "resumen-agregar-campo",
                      lista: "resumen-agregar-lista",
                      opcion: "resumen-agregar-opcion",
                      vacio: "resumen-agregar-vacio",
                    }}
                    onElegir={(p) => {
                      setPorAsignar(cantidadTecleada.current);
                      setPrenda(p);
                    }}
                    renderRenglon={(p, r) => {
                      const foto = fotoDe(p.foto);
                      return (
                        <span className="agregar-resumen__renglon">
                          <span className="agregar-resumen__foto">
                            {foto ? (
                              <img src={foto.principal} alt="" loading="lazy" />
                            ) : (
                              <ImageOff aria-hidden className="size-5" />
                            )}
                          </span>
                          <span className="agregar-resumen__nombre">
                            <strong>
                              <Resaltado
                                texto={p.descripcion || p.sku}
                                rangos={r.resaltes.nombre}
                              />
                            </strong>
                            <small>
                              {[p.color, p.sku].filter(Boolean).join(" · ")}
                              {!foto && " · Foto pendiente"}
                              {!p.cotizable && " · Sin precio"}
                            </small>
                          </span>
                        </span>
                      );
                    }}
                  />
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
