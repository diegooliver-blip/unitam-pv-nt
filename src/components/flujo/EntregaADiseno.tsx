import { useState } from "react";
import { FileDown, Info, LoaderCircle, Package, TriangleAlert } from "lucide-react";
import type { ArteVectorial } from "@/lib/arte-vectorial";
import { fichaParaImprimir, type FichaLogotipo } from "@/lib/ficha-logotipo";
import type { EleccionDelArte } from "@/lib/eleccion-del-arte";
import {
  bytesDeDataUrl,
  prepararPaquete,
  prepararPaqueteSinVector,
  zipDelPaquete,
  type ArchivoEscrito,
} from "@/lib/paquete-arte";
import { medidaEnMm, type ArteParaDiseno } from "@/components/flujo/ficha-del-pedido";
import { ListoParaElNT } from "@/components/erp/ListoParaElNT";
import type { AltaDeLogotipoNT } from "@/lib/alta-nt/contrato";

/* LA ENTREGA A DISEÑO · lo que sale del mostrador hacia quien borda.
 *
 * QUÉ ES. Un pedido cerrado con logotipo deja DOS cosas: el comprobante del
 * cliente y el trabajo de Diseño. Hasta aquí sólo existía el primero: la Ficha
 * de Logotipo se armaba en la pantalla del ajuste y se perdía al cerrar, y el
 * empaquetador —que ya está escrito y probado— no lo llamaba nadie desde un
 * pedido real. Esto es el otro extremo del puente.
 *
 * LAS MEDIDAS VAN EN MILÍMETROS, siempre visibles. Es lo que Diseño pidió con
 * todas sus letras: el centímetro es la unidad del ERP y del precio, pero el
 * bastidor y el archivo de bordado se hablan en milímetros. Los dos números
 * salen de la MISMA medida de la ficha —ver `enMm`—; no hay una segunda
 * medida que pueda desfasarse.
 *
 * LO QUE FALTA SE DICE. Si el vector no llegó al pedido, el zip no se arma y
 * la pantalla explica por qué en vez de ofrecer una carpeta vacía. Una entrega
 * incompleta que parece completa es peor que no tener entrega.
 *
 * Y HAY DOS MANERAS DE NO TENER VECTOR, que no se contestan igual:
 *
 *   · SIN VECTORIZAR — el portal corrió, el trazo no salió y alguien decidió
 *     seguir. Se sabe que no hay vector y se sabe por qué. Es la ruta de
 *     escape del portal y el pedido siguió a propósito.
 *   · SIN PORTAL — no hay nada anotado y no hay de dónde volver a trazar: el
 *     pedido no guarda la foto. Se dice por qué (`motivo`).
 *
 * Y DOS QUE NO SON FALTA: PREPARANDO —el vector se perdió de la memoria y el
 * cierre lo está volviendo a trazar con el camino automático— y CATÁLOGO —un
 * logotipo del ERP, ya digitalizado en el NT, que no trae arte nuestro—. A
 * ninguna de las dos se le pide a la trabajadora que abra nada.
 *
 * EL PAQUETE DEL VECTOR NO SE OFRECE EN NINGUNA DE LAS DOS, y eso es una
 * decisión, no una omisión: el paquete ES el arte. Sin `logo.svg` la carpeta
 * saldría con nombre `…_0x0mm`, sin PDF, sin EPS, sin planos y con la hoja de
 * arte en rojo de arriba abajo. Un botón que entrega eso promete una cosa y
 * descarga otra. Se dice con palabras cuál de las dos es y qué se puede hacer.
 *
 * LO QUE SÍ SE OFRECE SIN VECTOR es OTRA carpeta, cuando el portal dejó el
 * ráster elegido (`eleccion.png`): la «sin vector (escalado)» de
 * `prepararPaqueteSinVector`, con nombre `…_NO-VECTORIAL`, sin SVG ni PDF del
 * vector y con `logo-escalado-NO-VECTORIAL.png`. El botón dice eso mismo, para
 * que nadie la descargue creyendo que lleva un vector.
 */

/** El archivo del cliente, con su extensión real. `null` cuando la ficha no
 *  trae arte incrustado —un logotipo del catálogo del ERP, por ejemplo—: ahí
 *  no hay archivo que empaquetar y el paquete lo dice. */
function archivoDelCliente(ficha: FichaLogotipo): { nombre: string; bytes: Uint8Array } | null {
  /* La foto TAL COMO LLEGÓ si viaja con el pedido; si no, el PNG trabajado. */
  const url = ficha.imagen.recibida ?? ficha.imagen.original;
  if (!url || !url.startsWith("data:")) return null;
  const bytes = bytesDeDataUrl(url);
  if (!bytes || bytes.byteLength === 0) return null;
  /* La extensión sale del propio tipo declarado en la data URL, no de una
   * suposición: si entró un JPEG, el archivo se llama `.jpg`. */
  const tipo = url.slice(5, url.indexOf(";"));
  const extension = tipo.split("/")[1]?.replace("+xml", "") || "bin";
  return { nombre: `original.${extension === "jpeg" ? "jpg" : extension}`, bytes };
}

export function EntregaADiseno({
  fichas,
  artes = [],
  altas = [],
  cliente,
  folio,
  descripciones = [],
  onDescripcion,
}: {
  fichas: readonly FichaLogotipo[];
  /** EL ARTE DE CADA FICHA, en el mismo orden: las dos listas salen de
   *  `fichasConArte`, que las produce emparejadas. Vacía cuando el llamador no
   *  tiene arte que ofrecer —así entra el PDF de ejemplo y las pruebas que
   *  sólo miran la ficha—, y entonces todo se lee como «sin portal». */
  artes?: readonly ArteParaDiseno[];
  /** EL ALTA PARA EL NT DE CADA FICHA, en el mismo orden (`alta-nt/armar.ts`).
   *  `null` mientras se prepara —el vector se está volviendo a trazar o el JPG
   *  se está haciendo— y `"catalogo"` en un logotipo que ya está en el NT. */
  altas?: readonly (AltaDeLogotipoNT | null | "catalogo")[];
  cliente: string;
  folio: string;
  /** EL NOMBRE PARA EL NT DE CADA FICHA, en el mismo orden. Lo teclea quien
   *  atiende; vacío = todavía no se dice. */
  descripciones?: readonly string[];
  /** Escribe el nombre en el pedido (en cada uso del logotipo). Sin esto, la
   *  línea del NT se pinta sin campo. */
  onDescripcion?: (indice: number, valor: string) => void;
}) {
  const [armando, setArmando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [armado, setArmado] = useState<{ carpeta: string; archivos: readonly string[] } | null>(
    null,
  );

  /* Sin logotipo no hay nada que entregar, y eso NO es un error: es un pedido
   * de prendas lisas. La sección no se dibuja. */
  if (fichas.length === 0) return null;

  /** Arma la carpeta, la baja como zip y deja la lista a la vista. Las dos
   *  carpetas —con vector y sin vector— pasan por aquí; lo que cambia es quién
   *  la prepara. */
  async function bajar(
    preparar: () => Promise<{
      paquete: { carpeta: string; archivos: readonly string[] };
      contenidos: readonly ArchivoEscrito[];
    }>,
  ) {
    setArmando(true);
    setFallo(null);
    try {
      const listo = await preparar();
      const zip = await zipDelPaquete(listo);
      const url = URL.createObjectURL(new Blob([new Uint8Array(zip)], { type: "application/zip" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${listo.paquete.carpeta}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      setArmado({ carpeta: listo.paquete.carpeta, archivos: listo.paquete.archivos });
    } catch (err: unknown) {
      setFallo(
        err instanceof Error
          ? `El paquete no se pudo armar: ${err.message}`
          : "El paquete no se pudo armar y el sistema no supo nombrar el motivo.",
      );
    } finally {
      setArmando(false);
    }
  }

  function descargar(ficha: FichaLogotipo, vector: ArteVectorial) {
    return bajar(() => {
      /* EL ARCHIVO DEL CLIENTE VA DENTRO, TAL COMO LLEGÓ. Es lo que permite
       * comparar cuando algo no cuadra: sin él, Diseño tiene el vector y la
       * palabra del mostrador de que salió de ahí. Sale de la ficha, que es la
       * única fuente, y sólo cuando de verdad es un archivo incrustado: un
       * logotipo del catálogo del ERP no trae archivo y el paquete lo declara
       * en `pendientes` en vez de meter un relleno. */
      const original = archivoDelCliente(ficha);
      return prepararPaquete({
        ficha,
        arte: vector,
        cliente,
        /* EL ARTE para Wilcom es el recorte con fondo; el limpio, de apoyo. */
        recorte: ficha.imagen.recorte ?? null,
        limpio: ficha.imagen.original,
        ...(original ? { original } : {}),
        /* Y LA MISMA IMAGEN ENCABEZA LA TIRA DE LA TRANSFORMACIÓN: el primer
         * panel es «como lo mandó el cliente», y sin esto salía vacío con el
         * motivo escrito adentro. */
        imagenesDeLaTira: { original: ficha.imagen.original },
      });
    });
  }

  /** La carpeta sin vector: el ráster que se eligió en el portal, escalado y
   *  marcado NO VECTORIAL. La ficha sigue siendo la única fuente. */
  function descargarSinVector(ficha: FichaLogotipo, eleccion: EleccionDelArte) {
    return bajar(() => {
      const original = archivoDelCliente(ficha);
      return prepararPaqueteSinVector({ ficha, eleccion, cliente, original });
    });
  }

  return (
    <section
      className="entra-escena mt-6 border-t border-border pt-5 text-left"
      style={{ ["--i" as string]: "2" }}
      data-testid="entrega-a-diseno"
      data-fichas={fichas.length}
    >
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[12px] font-semibold text-muted-foreground">La entrega a Diseño</p>
        <p className="font-mono text-[10px] text-muted-foreground">{folio}</p>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {fichas.length === 1
          ? "Esto es lo que se lleva quien borda. Va con el pedido impreso y en el PDF."
          : `${fichas.length} logotipos distintos en este pedido. El PDF lleva el primero; aquí están todos.`}
      </p>

      {fichas.map((ficha, i) => {
        const impresa = fichaParaImprimir(ficha);
        const suArte: ArteParaDiseno = artes[i] ?? {
          estado: "sin-portal",
          reconstruible: false,
          motivo: "no llegó el arte de este logotipo a la entrega.",
        };
        return (
          <article
            key={`${ficha.codigo ?? "sin-codigo"}-${i}`}
            className="mt-4 rounded-2xl border border-border bg-card p-3.5"
            data-testid="ficha-para-diseno"
            data-codigo={ficha.codigo ?? ""}
            data-pendientes={ficha.pendientes.length}
          >
            <dl className="grid gap-1.5 text-sm">
              {impresa.encabezado.map((r) => (
                <div key={r.etiqueta} className="flex gap-2">
                  <dt className="w-32 shrink-0 text-xs text-muted-foreground">{r.etiqueta}</dt>
                  <dd className="min-w-0 flex-1 font-medium text-foreground">{r.valor}</dd>
                </div>
              ))}
              {/* EL TAMAÑO EN MILÍMETROS, al lado del mismo renglón en cm. */}
              {medidaEnMm(ficha.tamano) && (
                <div className="flex gap-2">
                  <dt className="w-32 shrink-0 text-xs text-muted-foreground">En milímetros</dt>
                  <dd
                    className="min-w-0 flex-1 font-mono font-bold text-foreground"
                    data-testid="tamano-mm"
                  >
                    {medidaEnMm(ficha.tamano)}
                  </dd>
                </div>
              )}
            </dl>

            {ficha.posiciones.length > 0 && (
              <>
                <h4 className="mt-3.5 text-[12px] font-semibold text-muted-foreground">
                  Posiciones ({ficha.posiciones.length})
                </h4>
                <ul className="mt-1.5 grid gap-1.5 text-sm" data-testid="posiciones-para-diseno">
                  {ficha.posiciones.map((p, j) => (
                    <li key={`${p.posicion}-${p.prenda}-${p.talla ?? ""}-${j}`}>
                      <span className="block font-medium text-foreground">
                        {p.posicion} · {p.prenda}
                        {p.talla ? ` · talla ${p.talla}` : ""}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        <span
                          className="font-mono font-bold text-foreground"
                          data-testid="medida-mm"
                        >
                          {medidaEnMm(p.medidaFinal) ?? "medida PENDIENTE"}
                        </span>
                        {p.medidaFinal?.ancho != null && p.medidaFinal.alto != null
                          ? ` · ${p.medidaFinal.ancho} × ${p.medidaFinal.alto} cm`
                          : ""}
                        {p.aro != null ? ` · aro ${p.aro} cm` : ""}
                        {p.maximoAplicado ? ` · máx. ${p.maximoAplicado}` : ""}
                        {p.validada ? "" : " · NO VALIDADA"}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {impresa.hilos.length > 0 && (
              <>
                <h4 className="mt-3.5 text-[12px] font-semibold text-muted-foreground">
                  Mapa de hilos
                </h4>
                <ul className="mt-1.5 grid gap-1 text-xs" data-testid="hilos-para-diseno">
                  {impresa.hilos.map((r) => (
                    <li key={r.etiqueta} className="flex gap-2">
                      <span className="w-20 shrink-0 font-mono text-muted-foreground">
                        {r.etiqueta}
                      </span>
                      <span className="min-w-0 flex-1 text-foreground">{r.valor}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {/* LOS PENDIENTES SE IMPRIMEN. Una ficha que calla lo que no sabe
             * es peor que no tener ficha, porque se le cree. */}
            <h4 className="mt-3.5 text-[12px] font-semibold text-muted-foreground">
              Pendientes ({ficha.pendientes.length})
            </h4>
            {ficha.pendientes.length === 0 ? (
              <p className="mt-1.5 text-xs text-muted-foreground">
                Nada pendiente. Esta ficha está validada.
              </p>
            ) : (
              <ul
                className="mt-1.5 grid gap-1 rounded-xl border border-warning/40 bg-warning/10 p-3 text-[11px] leading-snug text-warning-foreground"
                data-testid="pendientes-para-diseno"
              >
                {ficha.pendientes.map((p) => (
                  <li key={p.id}>• {p.que}</li>
                ))}
              </ul>
            )}

            {/* LA CARPETA. Sólo cuando hay vector: el paquete ES el arte. */}
            {/* Una foto reconstruible todavía no es un fallo: el efecto del cierre
             * la vuelve a trazar en el siguiente cuadro. Decir «no hay vector»
             * ese instante sería mentir un frame. */}
            {suArte.estado === "preparando" ||
            (suArte.estado === "sin-portal" && suArte.reconstruible) ? (
              <p
                className="mt-3.5 flex gap-2 rounded-xl border border-border bg-muted/40 p-3 text-[11px] leading-snug text-muted-foreground"
                data-testid="preparando-vector"
                data-motivo="preparando"
                role="status"
              >
                <LoaderCircle className="mt-0.5 size-4 shrink-0 animate-spin" aria-hidden />
                <span>Preparando el vector…</span>
              </p>
            ) : suArte.estado === "catalogo" ? (
              <p
                className="mt-3.5 flex gap-2 rounded-xl border border-border bg-muted/40 p-3 text-[11px] leading-snug text-muted-foreground"
                data-testid="logotipo-del-catalogo"
                data-motivo="catalogo"
              >
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  Logotipo del catálogo del ERP: ya está digitalizado en el NT; no hay arte nuestro
                  que vectorizar.
                </span>
              </p>
            ) : suArte.estado === "vector" ? (
              <button
                type="button"
                disabled={armando}
                aria-busy={armando}
                onClick={() => void descargar(ficha, suArte.arte)}
                data-testid="descargar-paquete"
                data-nodos={suArte.arte.vector.nodos}
                data-capas={suArte.arte.vector.capas.length}
                className="touch press mt-3.5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-bold text-foreground disabled:opacity-60"
              >
                {armando ? <Package className="size-4" /> : <FileDown className="size-4" />}
                {armando ? "Armando la carpeta…" : "Descargar paquete para Diseño (.zip)"}
              </button>
            ) : (
              <>
                <p
                  className="mt-3.5 flex gap-2 rounded-xl border border-warning/40 bg-warning/10 p-3 text-[11px] leading-snug text-warning-foreground"
                  data-testid="sin-paquete"
                  data-motivo={suArte.estado}
                >
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {suArte.estado === "sin-vectorizar" && suArte.eleccion?.declaracion ? (
                    /* LA FRASE ES LA DEL PORTAL. «El trazo no salió» es mentira
                     * cuando el vector salió y una persona lo rechazó. */
                    <span data-testid="declaracion-del-arte">
                      {suArte.eleccion.declaracion}{" "}
                      {suArte.eleccion.png
                        ? "Sin vector no hay carpeta del vector para Wilcom; lo que sale es la carpeta sin vector (escalado): el ráster elegido, agrandado y marcado NO VECTORIAL. La ficha viaja completa y lleva esa marca."
                        : "Sin vector no hay carpeta para Wilcom, así que el archivo hay que pasarlo a mano. La ficha sí viaja completa y lleva esa marca."}
                    </span>
                  ) : suArte.estado === "sin-vectorizar" ? (
                    <span>
                      Este logotipo se siguió <strong>sin vectorizar</strong>: el trazo automático
                      no salió con la calidad para bordar, así que viaja el recorte plano. Sin
                      vector no hay carpeta para Wilcom —el paquete es el arte—, así que el archivo
                      hay que pasarlo a mano. La ficha sí viaja completa, en el PDF y en el impreso,
                      y lleva esa marca.
                    </span>
                  ) : (
                    /* SÓLO CUANDO NO SE PUDO VOLVER A TRAZAR, y dice por qué. */
                    <span>
                      Este logotipo no tiene vector: {suArte.motivo} La ficha sí viaja completa, en
                      el PDF y en el impreso.
                    </span>
                  )}
                </p>
                {/* LA CARPETA SIN VECTOR. Sólo si el portal dejó el ráster elegido;
                 * el botón dice lo que es, no «paquete para Diseño». */}
                {suArte.estado === "sin-vectorizar" && suArte.eleccion?.png && (
                  <button
                    type="button"
                    disabled={armando}
                    aria-busy={armando}
                    onClick={() =>
                      suArte.eleccion && void descargarSinVector(ficha, suArte.eleccion)
                    }
                    data-testid="descargar-paquete-sin-vector"
                    data-arte={suArte.eleccion.arte}
                    className="touch press mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-warning/40 bg-card px-4 text-sm font-bold text-foreground disabled:opacity-60"
                  >
                    {armando ? <Package className="size-4" /> : <FileDown className="size-4" />}
                    {armando
                      ? "Armando la carpeta sin vector…"
                      : "Descargar carpeta sin vector (escalado) (.zip)"}
                  </button>
                )}
              </>
            )}

            {/* LISTO PARA EL NT. Un logotipo del catálogo ya está dado de alta
             * allá: no hay alta que armar y no se dice nada. */}
            {altas.length > 0 && altas[i] !== "catalogo" && suArte.estado !== "catalogo" && (
              <ListoParaElNT
                alta={altas[i] ?? null}
                {...(onDescripcion
                  ? {
                      descripcion: {
                        valor: descripciones[i] ?? "",
                        onCambiar: (v: string) => onDescripcion(i, v),
                      },
                    }
                  : {})}
              />
            )}
          </article>
        );
      })}

      {fallo && (
        <p className="mt-3 text-[11px] text-destructive" data-testid="fallo-paquete">
          {fallo}
        </p>
      )}
      {armado && (
        <div className="mt-3 text-[11px] text-muted-foreground" data-testid="paquete-armado">
          <p className="font-mono break-all text-foreground">{armado.carpeta}</p>
          <ul className="mt-1 grid gap-0.5 font-mono">
            {armado.archivos.map((a) => (
              <li key={a}>· {a}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
