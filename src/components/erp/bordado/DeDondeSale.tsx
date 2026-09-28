import { useEffect, useRef, useState } from "react";
import {
  BadgeCheck,
  History,
  ImageOff,
  Library,
  QrCode,
  Search,
  Smartphone,
  Upload,
} from "lucide-react";
import { formatoMXN } from "@/lib/precios";
import { cargoDigitalizacionConIva, guardarReciente, leerRecientes } from "@/lib/bordado";
import { hayNombreParaBuscar, nombreDeLogo, urlArteLogo } from "@/lib/logos-norte-url";
import {
  buscarLogotipos,
  logotiposDelCliente,
  type LogotipoDelIndice,
} from "@/server/logotipos/catalogo";
import { precargarDetector } from "@/lib/vector/detector-logotipo-navegador";
import { ACCEPT_DE_ARCHIVO } from "@/lib/formato-para-el-erp";

/* ═══════════════════════════════════════════════════════════════════════════
 * ¿DE DÓNDE SALE EL LOGOTIPO? · la primera decisión del bordado
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * QUÉ ERA. Un campo de búsqueda con el placeholder «IMSS, PEMEX, TELCEL,
 * clave…», una fila de chips de recientes, y abajo dos botones de 11 px con
 * borde punteado: «Desde el celular» y «Desde esta tablet». Cuatro cosas mal, y
 * ninguna es de gusto:
 *
 *   1. EL ORDEN ESTABA AL REVÉS. Lo primero de la pantalla era el buscador del
 *      índice completo —28 000 logotipos— que es el camino MENOS frecuente en
 *      mostrador, y lo último eran las dos maneras reales en que llega un
 *      logotipo nuevo. Se empezaba por el caso raro.
 *
 *   2. LOS LOGOTIPOS QUE EL CLIENTE YA TIENE ESTABAN EN UNA CAJITA VERDE con
 *      un rótulo de 11 px, encima del buscador, como si fueran un aviso. Son
 *      el camino más rápido que existe —cero escritura, un toque, ya
 *      digitalizado, sin cargo— y se leían como una nota al margen.
 *
 *   3. LOS DOS CAMINOS NUEVOS PESABAN LO MISMO Y NO ES CIERTO. Casi todo arte
 *      nuevo llega del celular del cliente, porque el cliente trae su logo en
 *      el teléfono, no en una USB. El QR es la ruta principal y estaba
 *      empatada con el explorador de archivos de la tablet.
 *
 *   4. EL CARGO DE DIGITALIZACIÓN ESTABA DESPUÉS DE LOS BOTONES, en gris de
 *      11 px. Es un cargo real —$160.00 con IVA en región de 16 %— y se
 *      enteraba después de haber elegido.
 *
 * QUÉ ES AHORA. El mismo orden que la conversación real del mostrador:
 * «¿ya nos habías traído tu logo?» → «¿lo traes en el celular?» → y al final,
 * chiquito, el índice de la casa para quien ya sabe la clave.
 */

export function DeDondeSale({
  cliente,
  sucursal,
  onDelCatalogo,
  onDelCelular,
  onDeLaTablet,
  noSePudoLeer = null,
}: {
  /** El nombre con el que se buscan los logotipos que ya son suyos. */
  cliente: string;
  /** Decide la tasa de IVA, y la tasa decide el cargo que se enseña. */
  sucursal: string;
  onDelCatalogo: (clave: string, nombre: string) => void;
  onDelCelular: () => void;
  /** El archivo tal como lo entrega el explorador. Quien recibe lo lee. */
  onDeLaTablet: (f: File | undefined) => void;
  /** Por qué no se pudo abrir el último archivo elegido, si no se pudo. */
  noSePudoLeer?: string | null;
}) {
  /* EL DETECTOR SE PRECARGA AL ABRIR «DE DÓNDE SALE»: el modelo y el wasm
   * tardan en llegar, y cuando la foto entre ya tienen que estar cargando.
   * Idempotente y nunca lanza. */
  useEffect(() => {
    precargarDetector();
  }, []);
  const [q, setQ] = useState("");
  const [filas, setFilas] = useState<LogotipoDelIndice[]>([]);
  const [suyos, setSuyos] = useState<LogotipoDelIndice[] | null>(null);
  const [cargando, setCargando] = useState(false);
  /* El índice vive en el servidor: si no contesta, se dice que no se pudo
   * consultar, no «sin resultados» —serían dos cosas distintas—. */
  const [sinIndice, setSinIndice] = useState(false);
  const [recientes, setRecientes] = useState<string[]>([]);
  /* El índice de la casa arranca cerrado. Son 28 000 logotipos y en mostrador
   * se abre cuando alguien ya sabe qué clave busca; tenerlo abierto ponía un
   * campo de texto vacío como primera cosa de la pantalla. */
  const [verIndice, setVerIndice] = useState(false);
  const archivo = useRef<HTMLInputElement | null>(null);

  useEffect(() => setRecientes(leerRecientes()), []);

  /* Los logotipos que ya existen a nombre de este cliente. Lo único que se
   * pregunta es si hay un nombre que buscar: que el cliente venga o no de la
   * base del ERP no cambia el resultado —el emparejamiento es por nombre
   * exacto— y durante mucho tiempo sí cambió la pantalla. */
  useEffect(() => {
    if (!hayNombreParaBuscar(cliente)) {
      setSuyos(null);
      return;
    }
    let vivo = true;
    logotiposDelCliente({ data: { cliente: cliente.slice(0, 200) } })
      .then((r) => vivo && setSuyos(r.filas))
      /* Sin servidor no se sabe si tiene: no se afirma que no tiene. */
      .catch(() => vivo && setSuyos(null));
    return () => {
      vivo = false;
    };
  }, [cliente]);

  useEffect(() => {
    if (q.trim().length < 2) {
      setFilas([]);
      setSinIndice(false);
      return;
    }
    let vivo = true;
    setCargando(true);
    const id = window.setTimeout(() => {
      const propio = hayNombreParaBuscar(cliente) ? cliente.slice(0, 200) : undefined;
      buscarLogotipos({ data: { q: q.slice(0, 80), cliente: propio, limite: 30 } })
        .then((r) => {
          if (!vivo) return;
          setFilas(r.filas);
          setSinIndice(false);
        })
        .catch(() => {
          if (!vivo) return;
          setFilas([]);
          setSinIndice(true);
        })
        .finally(() => vivo && setCargando(false));
    }, 170);
    return () => {
      vivo = false;
      window.clearTimeout(id);
    };
  }, [q, cliente]);

  const elegirDelCatalogo = (clave: string, nombre: string) => {
    setRecientes(guardarReciente(clave));
    onDelCatalogo(clave, nombre);
  };

  const yaTiene = suyos !== null && suyos.length > 0;

  return (
    <div data-testid="de-donde-sale">
      <p className="font-marca text-xl leading-tight font-semibold text-foreground sm:text-[26px]">
        ¿De dónde sale el logotipo?
      </p>

      {/* ═══ CAMINO 1 · LOS QUE YA SON SUYOS ═══════════════════════════════
       * Primero porque es el más rápido: un toque, ya digitalizado, sin cargo
       * nuevo y con la puntada idéntica a la del pedido anterior. */}
      {suyos !== null && (
        <section className="mt-3.5">
          <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.16em] uppercase">
            <BadgeCheck
              className={`size-3.5 ${yaTiene ? "text-success" : "text-muted-foreground"}`}
              aria-hidden
            />
            <span className={yaTiene ? "text-success" : "text-muted-foreground"}>
              {yaTiene
                ? `${cliente} ya tiene ${suyos.length} logotipo${suyos.length > 1 ? "s" : ""}`
                : "Este cliente todavía no tiene logotipos"}
            </span>
          </p>

          {yaTiene ? (
            <>
              <p className="mt-1 text-[13px] leading-snug text-muted-foreground">
                Ya están digitalizados: un toque y quedan igualitos al pedido anterior,{" "}
                <b className="text-foreground">sin volver a cobrar la digitalización</b>.
              </p>
              <ul className="mt-2.5 grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2.5">
                {suyos.slice(0, 10).map((f, i) => (
                  <li
                    key={f.clave}
                    style={{ ["--i" as string]: String(Math.min(i, 9)) }}
                    className="brota"
                  >
                    <button
                      type="button"
                      onClick={() => elegirDelCatalogo(f.clave, f.descripcion)}
                      title={`${f.clave} · ${f.descripcion}`}
                      className="tarjeta-invita press w-full overflow-hidden rounded-2xl border-2 border-border bg-card p-1.5 text-left active:border-azure"
                    >
                      {f.arte ? (
                        <img
                          src={urlArteLogo(f.clave)}
                          alt={f.descripcion}
                          loading="lazy"
                          onError={(ev) => {
                            (ev.currentTarget as HTMLImageElement).style.visibility = "hidden";
                          }}
                          className="aspect-square w-full rounded-xl bg-white object-contain p-1"
                        />
                      ) : (
                        <span className="grid aspect-square w-full place-items-center rounded-xl bg-secondary">
                          <ImageOff className="size-4 text-muted-foreground" aria-hidden />
                        </span>
                      )}
                      <span className="mt-1 block truncate px-0.5 font-mono text-[11px] font-bold text-azure">
                        {f.clave}
                      </span>
                      <span className="block truncate px-0.5 pb-0.5 text-[11px] leading-tight text-muted-foreground">
                        {nombreDeLogo(f.clave, f.descripcion, "sin descripción")}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-1 text-[13px] leading-snug text-muted-foreground">
              Pídele su arte: se digitaliza una vez y la próxima ya está aquí.
            </p>
          )}
        </section>
      )}

      {/* ═══ CAMINO 2 · EL ARTE QUE TRAE ═══════════════════════════════════
       * Dos tarjetas, no dos botones, y no pesan igual: el celular es por
       * donde llega casi todo. */}
      <section className="mt-5">
        <p className="text-[11px] font-bold tracking-[0.16em] text-muted-foreground uppercase">
          {yaTiene ? "O trae uno nuevo" : "El arte que trae el cliente"}
        </p>
        <div className="mt-2.5 grid gap-2.5 sm:grid-cols-[1.35fr_1fr]">
          {/* LA RUTA PRINCIPAL. Navy, que es lo que el sistema de diseño
           * reserva para «por aquí vas», y el único borde que destella. */}
          <button
            type="button"
            onClick={onDelCelular}
            data-testid="abrir-qr"
            className="tarjeta-invita borde-destella press relative flex items-center gap-4 overflow-hidden rounded-2xl bg-navy px-4 py-4 text-left shadow-[var(--shadow-glow)]"
          >
            <span
              aria-hidden
              className="grid size-14 shrink-0 place-items-center rounded-xl bg-white/12 text-white"
            >
              <QrCode className="size-7" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <Smartphone className="size-3.5 text-white/70" aria-hidden />
                <span className="text-[10px] font-bold tracking-[0.16em] text-white/70 uppercase">
                  Lo más rápido
                </span>
              </span>
              <span className="mt-0.5 block font-marca text-[19px] leading-tight font-semibold text-white">
                Del celular del cliente
              </span>
              <span className="mt-0.5 block text-[13px] leading-snug text-white/75">
                Sale un código, el cliente le apunta la cámara y su logotipo aparece aquí solo.
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => archivo.current?.click()}
            data-testid="abrir-archivo"
            className="tarjeta-invita press flex items-center gap-3.5 rounded-2xl border-2 border-border bg-card px-4 py-4 text-left"
          >
            <span
              aria-hidden
              className="grid size-14 shrink-0 place-items-center rounded-xl bg-secondary text-muted-foreground"
            >
              <Upload className="size-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-marca text-[19px] leading-tight font-semibold text-foreground">
                De esta tablet
              </span>
              <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">
                Si el archivo ya está aquí o llegó por correo.
              </span>
            </span>
          </button>
        </div>

        {/* EL CARGO, ANTES DE ELEGIR Y NO DESPUÉS. */}
        <p className="mt-2.5 flex gap-2.5 rounded-xl border border-border border-l-[5px] border-l-azure bg-azure-soft px-3.5 py-2.5 text-[13px] leading-relaxed font-medium text-foreground">
          <span>
            Un logotipo nuevo lleva{" "}
            <b className="tabular-nums">{formatoMXN(cargoDigitalizacionConIva(sucursal))}</b> de
            digitalización, IVA incluido. Se cobra <b>una sola vez por tamaño de logotipo</b>,
            aunque el mismo logo vaya en todas las prendas del pedido.
          </span>
        </p>

        <input
          ref={archivo}
          type="file"
          accept={ACCEPT_DE_ARCHIVO}
          hidden
          onChange={(e) => {
            onDeLaTablet(e.target.files?.[0]);
            /* Para que se pueda volver a elegir el mismo archivo. */
            e.target.value = "";
          }}
        />
        {/* Lo que no se pudo abrir se dice AQUÍ, donde se eligió: todavía no
         * hay arte en pantalla que pueda llevar el aviso. */}
        {noSePudoLeer && (
          <p
            role="alert"
            data-testid="no-se-pudo-leer"
            className="mt-2.5 rounded-xl border border-destructive/40 bg-destructive/8 px-3.5 py-2.5 text-[13px] leading-relaxed font-semibold text-destructive"
          >
            {noSePudoLeer}
          </p>
        )}
      </section>

      {/* ═══ CAMINO 3 · EL ÍNDICE DE LA CASA ═══════════════════════════════
       * Cerrado. Es el camino de quien ya sabe la clave, no el de quien está
       * empezando: tenerlo abierto ponía un campo de texto vacío como primera
       * cosa de la pantalla. */}
      <section className="mt-5">
        <button
          type="button"
          onClick={() => setVerIndice((v) => !v)}
          aria-expanded={verIndice}
          data-testid="ver-indice"
          className="press inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-3.5 text-[13px] font-bold text-foreground"
        >
          <Library className="size-4 text-muted-foreground" aria-hidden />
          {verIndice ? "Cerrar el índice de UNITAM" : "Buscar en el índice de UNITAM"}
          {recientes.length > 0 && !verIndice && (
            <span className="rounded-md bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-bold text-muted-foreground">
              {recientes.length} reciente{recientes.length > 1 ? "s" : ""}
            </span>
          )}
        </button>

        <div className="disclose mt-2" data-abierto={verIndice}>
          <div>
            <label className="relative block">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <span className="sr-only">Buscar un logotipo en el índice de UNITAM</span>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="IMSS, PEMEX, TELCEL, o la clave…"
                className="w-full rounded-xl border-2 border-input bg-card py-2.5 pr-3.5 pl-10 text-sm outline-none focus:border-azure focus:ring-4 focus:ring-ring/20"
              />
            </label>

            {recientes.length > 0 && q.trim().length < 2 && (
              <div className="mt-2.5">
                <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
                  <History className="size-3" aria-hidden />
                  Recientes en esta tablet
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {recientes.map((c, i) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => elegirDelCatalogo(c, "")}
                      style={{ ["--i" as string]: String(Math.min(i, 8)) }}
                      className="brota press min-h-11 rounded-xl border border-border bg-card px-3 font-mono text-[13px] font-bold text-foreground"
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {cargando && (
              <p className="mt-2.5 flex items-center gap-2 text-[13px] text-muted-foreground">
                <svg viewBox="0 0 60 12" className="w-14 text-azure" aria-hidden>
                  <path
                    d="M2 6 H 58"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    className="puntada-corre"
                    style={{ ["--largo" as string]: "60" }}
                  />
                </svg>
                Buscando…
              </p>
            )}

            {filas.length > 0 && (
              <ul className="mt-2.5 max-h-64 divide-y divide-border overflow-y-auto rounded-xl border border-border">
                {filas.map((f, i) => (
                  <li
                    key={f.clave}
                    className="brota"
                    style={{ ["--i" as string]: String(Math.min(i, 8)) }}
                  >
                    <button
                      type="button"
                      onClick={() => elegirDelCatalogo(f.clave, f.descripcion)}
                      className="press flex w-full items-center gap-3 px-3 py-2.5 text-left active:bg-azure-soft"
                    >
                      {f.arte ? (
                        <img
                          src={urlArteLogo(f.clave)}
                          alt=""
                          loading="lazy"
                          onError={(ev) => {
                            (ev.currentTarget as HTMLImageElement).style.visibility = "hidden";
                          }}
                          className="size-10 shrink-0 rounded-lg border border-border bg-white object-contain p-0.5"
                        />
                      ) : (
                        <span
                          title="Este logotipo aún no tiene arte publicado"
                          className="grid size-10 shrink-0 place-items-center rounded-lg border border-dashed border-border bg-secondary"
                        >
                          <ImageOff className="size-3.5 text-muted-foreground" aria-hidden />
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block font-mono text-[11px] font-bold text-azure">
                          {f.clave}
                        </span>
                        <span className="line-clamp-1 block text-[13px] font-semibold text-foreground">
                          {f.descripcion || "sin descripción"}
                        </span>
                        {/* El dueño solo se enseña cuando es el cliente que se está
                         * atendiendo: el servidor no manda nombres de terceros. */}
                        {f.delCliente && (
                          <span className="line-clamp-1 block text-[11px] text-muted-foreground">
                            {cliente}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {sinIndice && !cargando && (
              <p role="alert" className="mt-2.5 text-[13px] text-muted-foreground">
                No se pudo consultar el índice ahora. Vuelve a intentarlo, o sube el arte con el
                código de arriba.
              </p>
            )}

            {q.trim().length >= 2 && !cargando && !sinIndice && filas.length === 0 && (
              <p className="mt-2.5 text-[13px] text-muted-foreground">
                Sin resultados en el índice. Si el cliente trae su arte, súbelo con el código de
                arriba.
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
