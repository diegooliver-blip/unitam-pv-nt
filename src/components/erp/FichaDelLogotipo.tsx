import type { ProcedenciaReconstruida } from "@/lib/vector/reconstruir-logotipo";
import { useMemo, useState } from "react";
import { TriangleAlert } from "lucide-react";
import {
  advertenciasDeTela,
  anotarEnBitacora,
  cuantasTelas,
  leerBitacora,
  renglonDeBitacora,
  telasDe,
  CATALOGO_REAL_CARGADO,
  MODO,
  MOTIVO_CATALOGO_INCOMPLETO,
  type TelaDeMuestra,
} from "@/lib/telas-muestra";
import { armarFicha, fichaParaImprimir } from "@/lib/ficha-logotipo";
import { medidaDeTamano, reporteDeCobertura, MOTIVO_TAMANO_MAXIMO } from "@/lib/limites-bordado";
import type { MapaDeHilos as Mapa } from "@/lib/hilos-mapa";
import { describirMaximo, type AjusteDeLogotipo } from "@/lib/ajuste-logo";
import { EstadoVacio } from "@/components/estados/EstadoVacio";

/* La tela de muestra y la Ficha de Logotipo.
 *
 * LA TELA DE MUESTRA es la prenda física sobre la que bordado borda la muestra y
 * la devuelve a la sucursal. Hasta v33 la técnica la filtraba: con bordado
 * normal salían muchas, con dry action casi ninguna. **Se quitó una restricción
 * que alguien puso por una razón que no está documentada en ninguna parte** —al
 * leer el ERP resultó que no era lógica sino filas cargadas a medias en
 * `pvuTipoTela`—. Se revierte con un campo del JSON, sin tocar código.
 *
 * LA FICHA es el output completo del logotipo. Antes era un código suelto que se
 * copiaba a mano; ahora todo lo decidido viaja junto. Su campo `pendientes` es
 * obligatorio y se imprime: nadie en producción debe recibir una ficha que
 * parezca validada sin serlo.
 */

const TECNICAS = ["bordado", "bordado dry action"] as const;

type Props = {
  codigo: string | null;
  mapa: Mapa | null;
  /** El ajuste contra las reglas del ERP. Cuando existe, la ficha toma de ahí
   *  la medida final, el tamaño, la clave y la posición: **no los recalcula**. */
  ajuste?: AjusteDeLogotipo | null;
  /** El arte lo reconstruyó un modelo de imagen y el cliente lo aceptó. */
  reconstruccion?: ProcedenciaReconstruida | null;
};

export function FichaDelLogotipo({ codigo, mapa, ajuste = null, reconstruccion = null }: Props) {
  const [tecnica, setTecnica] = useState<string>(TECNICAS[0]);
  const [tela, setTela] = useState<TelaDeMuestra | null>(null);
  const [bitacora, setBitacora] = useState(() => leerBitacora());

  const telas = useMemo(() => telasDe(tecnica), [tecnica]);
  const conteos = useMemo(
    () => TECNICAS.map((t) => ({ tecnica: t, cuantas: cuantasTelas(t) })),
    [],
  );

  const advertencias = useMemo(
    () => (tela ? advertenciasDeTela(tecnica, tela) : []),
    [tecnica, tela],
  );

  const chico = medidaDeTamano("chico");

  const ficha = useMemo(
    () =>
      armarFicha({
        codigo,
        tecnica,
        tamano: ajuste?.tamano.nombre
          ? {
              nombre: ajuste.tamano.nombre,
              ancho: ajuste.final.anchoCm,
              alto: ajuste.final.altoCm,
              clave: ajuste.tamano.clave,
            }
          : {
              nombre: "chico",
              ancho: chico?.ancho ?? null,
              alto: chico?.alto ?? null,
              clave: "LG001A",
            },
        posiciones: ajuste
          ? [
              {
                posicion: `${ajuste.posicion.clave} · ${ajuste.posicion.descripcion}`,
                prenda: ajuste.modelo ?? ajuste.posicion.tipoPrenda,
                grupo: null,
                tipo: ajuste.posicion.tipoPrenda,
                talla: ajuste.talla,
                medidaFinal: { ancho: ajuste.final.anchoCm, alto: ajuste.final.altoCm },
                maximoAplicado: describirMaximo(ajuste.maximo),
                aro: ajuste.aroCm,
                validada: ajuste.maximo.modoConfirmado,
              },
            ]
          : [],
        telaMuestra: tela
          ? { clave: tela.clave, art: tela.art, descripcion: tela.descripcion, advertencias }
          : null,
        mapa,
        digitalizacion: { requerida: true, tamanoAmarrado: "chico", enlazadaAlCobro: true },
        catalogoTelasIncompleto: !CATALOGO_REAL_CARGADO,
        pendientesDelAjuste: ajuste?.pendientes ?? [],
        reconstruccion,
      }),
    [codigo, tecnica, chico, tela, advertencias, mapa, ajuste, reconstruccion],
  );

  const impresa = fichaParaImprimir(ficha);

  function elegirTela(t: TelaDeMuestra) {
    setTela(t);
    setBitacora(anotarEnBitacora(renglonDeBitacora(tecnica, t)));
  }

  return (
    <>
      {/* ── Tela de muestra ─────────────────────────────────────────────── */}
      <section
        className="mt-6 rounded-2xl border border-border bg-card p-4"
        data-testid="tela-de-muestra"
      >
        <h2 className="font-display text-lg font-semibold text-foreground">Tela de muestra</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          La prenda en la que quieres que llegue bordada la muestra del logotipo. No es la prenda
          del pedido.
        </p>

        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Técnica">
          {TECNICAS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTecnica(t)}
              data-testid={`tecnica-${t.replace(/\s+/g, "-")}`}
              className={`rounded-xl border px-3 py-2 text-xs font-semibold capitalize ${
                tecnica === t ? "border-primary ring-1 ring-primary" : "border-border"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <p className="mt-3 text-xs text-muted-foreground" data-testid="conteos-de-telas">
          Opciones por técnica ·{" "}
          {conteos.map((c) => (
            <span key={c.tecnica} data-testid={`conteo-${c.tecnica.replace(/\s+/g, "-")}`}>
              <b className="text-foreground">{c.tecnica}</b>: {c.cuantas}
              {"  "}
            </span>
          ))}
          <span className="ml-1">(matriz {MODO})</span>
        </p>

        <ul className="mt-3 grid gap-1.5 sm:grid-cols-2" data-testid="lista-telas">
          {telas.map((t, i) => (
            <li key={`${t.art ?? t.descripcion}-${i}`}>
              <button
                type="button"
                onClick={() => elegirTela(t)}
                data-testid={`tela-${t.art ?? t.clase ?? i}`}
                data-estado={t.estado}
                className={`w-full rounded-xl border px-3 py-2 text-left text-sm ${
                  tela?.descripcion === t.descripcion
                    ? "border-primary ring-1 ring-primary"
                    : "border-border"
                }`}
              >
                <span className="block truncate">{t.descripcion}</span>
                <span className="block font-mono text-[10px] text-muted-foreground">
                  {t.art ?? "sin artículo"} · {t.estado}
                </span>
              </button>
            </li>
          ))}
          {telas.length === 0 && (
            <li>
              <EstadoVacio
                compacto
                titulo="Con esta técnica el sistema anterior no ofrecía ninguna tela."
              />
            </li>
          )}
        </ul>

        {!CATALOGO_REAL_CARGADO && (
          <p className="mt-3 flex gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{MOTIVO_CATALOGO_INCOMPLETO}</span>
          </p>
        )}

        {advertencias.map((a) => (
          <p
            key={a.id}
            className="mt-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200"
            data-testid={`advertencia-${a.id}`}
          >
            {a.que} <b>No bloquea: puedes continuar.</b>
          </p>
        ))}

        <p className="mt-3 text-[11px] text-muted-foreground" data-testid="bitacora">
          {bitacora.length}{" "}
          {bitacora.length === 1 ? "elección registrada" : "elecciones registradas"},{" "}
          {bitacora.filter((r) => r.antesRestringida).length} de ellas con una combinación que el
          sistema anterior no permitía.
        </p>
      </section>

      {/* ── La ficha ────────────────────────────────────────────────────── */}
      <section
        className="mt-6 rounded-2xl border border-border bg-card p-4"
        data-testid="ficha-logotipo"
      >
        <h2 className="font-display text-lg font-semibold text-foreground">Ficha del logotipo</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Lo que viaja al área de diseño y lo que se imprime con el pedido. La pantalla y el papel
          leen de aquí: nada se recalcula al imprimir.
        </p>

        <dl className="mt-3 grid gap-1.5 text-sm">
          {impresa.encabezado.map((r) => (
            <div key={r.etiqueta} className="flex gap-2">
              <dt className="w-40 shrink-0 text-xs text-muted-foreground">{r.etiqueta}</dt>
              <dd className="min-w-0 flex-1 font-medium">{r.valor}</dd>
            </div>
          ))}
        </dl>

        {chico && (
          <p className="mt-2 text-[11px] text-muted-foreground" data-testid="nota-tamano">
            {MOTIVO_TAMANO_MAXIMO}
          </p>
        )}

        {impresa.posiciones.length > 0 && (
          <>
            <h3 className="mt-4 text-xs font-bold tracking-[0.14em] text-muted-foreground uppercase">
              Posiciones
            </h3>
            <ul className="mt-1.5 grid gap-1 text-sm" data-testid="ficha-posiciones">
              {impresa.posiciones.map((r) => (
                <li key={r.etiqueta}>
                  <span className="block font-medium">{r.etiqueta}</span>
                  <span className="block text-xs text-muted-foreground">{r.valor}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        {impresa.hilos.length > 0 && (
          <>
            <h3 className="mt-4 text-xs font-bold tracking-[0.14em] text-muted-foreground uppercase">
              Mapa de hilos
            </h3>
            <ul className="mt-1.5 grid gap-1 text-sm" data-testid="ficha-hilos">
              {impresa.hilos.map((r) => (
                <li key={r.etiqueta} className="flex gap-2">
                  <span className="w-20 shrink-0 font-mono text-xs text-muted-foreground">
                    {r.etiqueta}
                  </span>
                  <span className="min-w-0 flex-1">{r.valor}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        <h3 className="mt-4 text-xs font-bold tracking-[0.14em] text-muted-foreground uppercase">
          Pendientes ({impresa.pendientes.length})
        </h3>
        {impresa.pendientes.length === 0 ? (
          <p className="mt-1.5 text-sm text-muted-foreground">
            Nada pendiente. Esta ficha está validada.
          </p>
        ) : (
          <ul
            className="mt-1.5 grid gap-1 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200"
            data-testid="ficha-pendientes"
          >
            {impresa.pendientes.map((p) => (
              <li key={p}>• {p}</li>
            ))}
          </ul>
        )}

        <details className="mt-4">
          <summary className="flex min-h-11 cursor-pointer items-center text-xs font-semibold text-muted-foreground">
            Cobertura de los límites de bordado
          </summary>
          <pre
            className="mt-2 overflow-x-auto rounded-xl border border-border bg-background p-3 text-[11px] whitespace-pre-wrap"
            data-testid="reporte-cobertura"
          >
            {reporteDeCobertura()}
          </pre>
        </details>
      </section>
    </>
  );
}
