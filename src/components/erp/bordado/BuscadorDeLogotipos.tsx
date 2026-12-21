import { useCallback, useState } from "react";
import { History, ImageOff } from "lucide-react";
import { z } from "zod";
import { BuscadorDeLista, Resaltado, type RenglonDelBuscador } from "@/components/BuscadorDeLista";
import type { CamposDeBusqueda } from "@/lib/buscador/motor";
import { ClaveDeLogo } from "@/components/flujo/paso3/ClaveDeLogo";
import { bridge } from "@/lib/erp/bridge-cliente";
import { urlImagenDelNt } from "@/lib/erp/imagen-del-nt";
import { hayNombreParaBuscar } from "@/lib/logos-norte-url";
import { buscarLogotipos, type LogotipoDelIndice } from "@/server/logotipos/catalogo";
import { SUCURSAL_DEL_INDICE } from "@/lib/erp/recodificacion";
import {
  alcanceDeConsulta,
  avisoSinLogotiposDe,
  estadoEnLaSucursal,
  ETIQUETA_TODAS_LAS_SUCURSALES,
  logotiposALaVista,
  LogotipoEnSucursal,
  TODAS_LAS_SUCURSALES_POR_OMISION,
} from "@/lib/erp/logotipos-por-sucursal";
import {
  ETIQUETA_UTILIZAR,
  terminoParaElBridge,
  type LogoEnVistaPrevia,
} from "@/lib/erp/vista-previa-del-logotipo";
import { DigitalizacionesPorSucursal } from "./DigitalizacionesPorSucursal";
import { MiniaturaDeLogo } from "./MiniaturaDeLogo";
import { VistaPreviaDelLogotipo } from "./VistaPreviaDelLogotipo";

/* EL BUSCADOR DE LOGOTIPOS, UNA SOLA PIEZA (comentarios 4, 5 y 11 de sucursal,
 * 2026-12-21). Salió de `DeDondeSale` para usarse igual con pedido (paso del
 * bordado) y sin pedido (botón del catálogo). El campo y la lista son los del
 * buscador único (`BuscadorDeLista`, modo servidor); se conservan el
 * interruptor «Todas las sucursales» (nace apagado, Diego 2026-12-14), «Ver las
 * sucursales», la espera corta y el respaldo del índice de NORTE sin ERP.
 * Tocar un renglón ABRE su vista previa; elegirlo es el botón de la vista. */

const hayImagenesDelNt = urlImagenDelNt("LN1") !== null;
const norm = (s: string) => s.trim().toUpperCase();

type Renglon =
  { origen: "erp"; f: LogotipoEnSucursal } | { origen: "indice"; f: LogotipoDelIndice };

const claveDe = (r: Renglon) => (r.origen === "erp" ? r.f.cveLogo : r.f.clave);
const campos = (r: Renglon): CamposDeBusqueda => ({
  nombre: r.f.descripcion,
  clave: claveDe(r),
});
const aVistaPrevia = (r: Renglon): LogoEnVistaPrevia =>
  r.origen === "erp"
    ? {
        clave: r.f.cveLogo,
        nombre: r.f.descripcion,
        dueña: r.f.cveSucursal,
        tipoLogo: r.f.tipoLogo,
        tipoAlta: r.f.tipoAlta,
        estatus: r.f.estatus,
        fechaAlta: r.f.fechaAlta,
      }
    : { clave: r.f.clave, nombre: r.f.descripcion };

export interface PropsDelBuscadorDeLogotipos {
  /** La sucursal que pide: decide qué es propio y qué se recodifica. */
  sucursal: string;
  /** Con pedido: el nombre del cliente (marca los suyos en el respaldo). */
  cliente?: string | undefined;
  /** Claves usadas hace poco en esta tablet. */
  recientes?: readonly string[] | undefined;
  /** Texto del botón de la vista previa. Por omisión «Utilizar este logotipo». */
  etiquetaDeAccion?: string | undefined;
  /** Lo que hace el botón de la vista previa. */
  onUtilizar: (clave: string, nombre: string, dueña: string | null) => void;
  /** Salida con 0 resultados («Subir logotipo nuevo»). Sin ella no se ofrece. */
  onSubirNuevo?: (() => void) | undefined;
  /** Color CSS de la prenda del pedido, para verlo sobre ella. */
  colorDePrenda?: string | null | undefined;
  /** `false` deja la vista previa abierta tras el botón (ventana sin pedido). */
  cerrarAlUtilizar?: boolean | undefined;
  autoFocus?: boolean | undefined;
}

export function BuscadorDeLogotipos({
  sucursal,
  cliente = "",
  recientes = [],
  etiquetaDeAccion = ETIQUETA_UTILIZAR,
  onUtilizar,
  onSubirNuevo,
  colorDePrenda = null,
  cerrarAlUtilizar = true,
  autoFocus = false,
}: PropsDelBuscadorDeLogotipos) {
  /* POR OMISIÓN SÓLO LA SUCURSAL PROPIA: nace apagado en cada apertura y no se
   * guarda. Apagado, el bridge filtra por sucursal (`alcance=sucursal`) y se
   * enseñan sus digitalizaciones aun sin escribir nada. */
  const [todas, setTodas] = useState(TODAS_LAS_SUCURSALES_POR_OMISION);
  const [sucursalVista, setSucursalVista] = useState<string | null>(null);
  const otraSucursal = norm(SUCURSAL_DEL_INDICE) !== norm(sucursal);
  /* Lo último que contestó la búsqueda: de ahí sale la lista entre la que se
   * desliza en la vista previa, y el aviso de «no hay de esta sucursal». */
  const [ultimo, setUltimo] = useState<{
    termino: string;
    renglones: readonly Renglon[];
    conErp: boolean;
  } | null>(null);
  const [previa, setPrevia] = useState<{
    lista: readonly LogoEnVistaPrevia[];
    indice: number;
  } | null>(null);

  const consultar = useCallback(
    async (q: string, signal: AbortSignal): Promise<readonly Renglon[]> => {
      const termino = terminoParaElBridge(q);
      const amplio = todas || Boolean(sucursalVista);
      let vivos: LogotipoEnSucursal[] | null = null;
      try {
        const r = await bridge.logotiposEnSucursales(
          termino,
          norm(sucursalVista ?? sucursal),
          sucursalVista ? "sucursal" : alcanceDeConsulta(todas),
        );
        const v = z.array(LogotipoEnSucursal).safeParse(r?.datos);
        if (v.success) vivos = v.data;
      } catch {
        /* Sin ERP: sigue el índice guardado. */
      }
      if (signal.aborted) return [];
      if (vivos) {
        const renglones = logotiposALaVista(vivos, amplio, sucursal).map((f): Renglon => ({
          origen: "erp",
          f,
        }));
        setUltimo({ termino, renglones, conErp: true });
        return renglones;
      }
      /* Sin ERP el índice es el de NORTE: apagado, sólo se enseña si ésa es la
       * sucursal del pedido. Si el índice tampoco contesta, el buscador dice
       * «No se pudo buscar» con «Reintentar» (no «sin resultados»). */
      let renglones: Renglon[] = [];
      if (q.trim().length >= 2 && (todas || !otraSucursal)) {
        const propio = hayNombreParaBuscar(cliente) ? cliente.slice(0, 200) : undefined;
        const r = await buscarLogotipos({
          data: { q: q.slice(0, 80), cliente: propio, limite: 30 },
        });
        renglones = r.filas.map((f): Renglon => ({ origen: "indice", f }));
      }
      if (signal.aborted) return [];
      setUltimo({ termino, renglones, conErp: false });
      return renglones;
    },
    [todas, sucursalVista, sucursal, otraSucursal, cliente],
  );

  const abrir = (r: Renglon) => {
    const lista = (ultimo?.renglones ?? [r]).map(aVistaPrevia);
    const indice = Math.max(
      0,
      lista.findIndex((l) => l.clave === claveDe(r)),
    );
    setPrevia({ lista: lista.length > 0 ? lista : [aVistaPrevia(r)], indice });
  };

  const renderRenglon = (r: Renglon, { resaltes }: RenglonDelBuscador) => {
    if (r.origen === "indice")
      return (
        <span data-testid="logotipo-del-indice" className="flex w-full items-center gap-3 py-1">
          {r.f.arte || hayImagenesDelNt ? (
            <MiniaturaDeLogo clave={r.f.clave} />
          ) : (
            <span
              title="Este logotipo aún no tiene arte publicado"
              className="grid h-20 w-28 shrink-0 place-items-center rounded-lg border border-dashed border-border bg-secondary"
            >
              <ImageOff className="size-3.5 text-muted-foreground" aria-hidden />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <ClaveDeLogo clave={r.f.clave} />
            {otraSucursal && (
              <span
                data-testid="etiqueta-otra-sucursal"
                title={`Del índice de ${SUCURSAL_DEL_INDICE}: se recodifica al usarlo`}
                className="ml-1.5 rounded border border-border px-1 text-[10px] font-semibold text-muted-foreground"
              >
                Otra sucursal
              </span>
            )}
            <span className="line-clamp-1 block text-[13px] font-semibold text-foreground">
              {r.f.descripcion ? (
                <Resaltado texto={r.f.descripcion} rangos={resaltes.nombre} />
              ) : (
                "sin descripción"
              )}
            </span>
            {/* El dueño sólo se enseña cuando es el cliente que se atiende. */}
            {r.f.delCliente && cliente && (
              <span className="line-clamp-1 block text-[11px] text-muted-foreground">
                {cliente}
              </span>
            )}
          </span>
        </span>
      );
    const f = r.f;
    const est = estadoEnLaSucursal(f, sucursal);
    return (
      <span
        data-testid="logotipo-en-vivo"
        data-estado={est.tipo}
        data-clave={f.cveLogo}
        className="flex w-full items-center gap-3 py-1"
      >
        <MiniaturaDeLogo clave={f.cveLogo} />
        <span className="min-w-0 flex-1">
          <ClaveDeLogo clave={f.cveLogo} />
          <span
            data-testid="estado-en-sucursal"
            className={`ml-1.5 rounded border px-1 text-[10.5px] font-semibold ${
              est.tipo === "propio"
                ? "border-success/50 text-success"
                : est.tipo === "recodificacion"
                  ? "border-warning/60 text-warning-foreground"
                  : "border-destructive/40 text-destructive"
            }`}
          >
            {est.etiqueta}
            {est.tipo === "recodificacion" && " · recodificación"}
          </span>
          {f.tipoAlta === "R" && (
            <span className="ml-1 text-[10.5px] text-muted-foreground">(ya es recodificación)</span>
          )}
          <span className="line-clamp-1 block text-[13px] font-semibold text-foreground">
            {f.descripcion ? (
              <Resaltado texto={f.descripcion} rangos={resaltes.nombre} />
            ) : (
              "sin descripción"
            )}
          </span>
          <span className="line-clamp-1 block text-[11px] text-muted-foreground">
            {f.tipoLogo || "Tipo sin dato"} · {f.estatus}
            {f.fechaAlta ? ` · alta ${f.fechaAlta}` : ""}
            {est.tipo === "bloqueado" ? ` · ${est.motivo}` : ""}
          </span>
        </span>
      </span>
    );
  };

  const sinPropios =
    !todas &&
    !sucursalVista &&
    ultimo !== null &&
    ultimo.renglones.length === 0 &&
    (ultimo.conErp || (otraSucursal && ultimo.termino.length >= 2));

  return (
    <div data-testid="buscador-de-logotipos">
      <DigitalizacionesPorSucursal
        sucursalQuePide={sucursal}
        elegida={sucursalVista}
        onElegir={setSucursalVista}
      />

      {!sucursalVista && (
        <div
          className="mt-2.5 flex flex-wrap items-center gap-2"
          role="group"
          aria-label="De qué sucursal"
          data-testid="alcance-de-busqueda"
        >
          <span className="text-[13px] text-muted-foreground" data-testid="alcance-actual">
            {todas ? (
              "Logotipos de todas las sucursales"
            ) : (
              <>
                Sólo los logotipos de <b className="text-foreground">{sucursal}</b>
              </>
            )}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={todas}
            data-testid="todas-las-sucursales"
            onClick={() => setTodas((v) => !v)}
            className={`press min-h-11 rounded-xl border px-3 text-[13px] font-semibold ${
              todas
                ? "border-azure bg-azure-soft text-foreground"
                : "border-border bg-card text-muted-foreground"
            }`}
          >
            {ETIQUETA_TODAS_LAS_SUCURSALES}
          </button>
        </div>
      )}

      {sucursalVista && (
        <p className="mt-2.5 text-[13px] text-muted-foreground" data-testid="viendo-sucursal">
          Digitalizaciones de <b className="text-foreground">{sucursalVista}</b>.{" "}
          <button
            type="button"
            onClick={() => setSucursalVista(null)}
            className="press min-h-11 font-semibold text-azure"
          >
            Buscar en todas
          </button>
        </p>
      )}

      <BuscadorDeLista<Renglon>
        className="mt-2.5"
        consultar={consultar}
        campos={campos}
        llave={claveDe}
        onElegir={abrir}
        renderRenglon={renderRenglon}
        etiqueta="Buscar un logotipo en el índice de UNITAM"
        placeholder="IMSS, PEMEX, TELCEL, o la clave…"
        tolerancia={false}
        autoFocus={autoFocus}
        esperaMs={170}
        /* Apagado (o viendo una sucursal) se enseñan sus digitalizaciones aun
         * sin escribir; en «todas» hacen falta dos letras. */
        minimoDeLetras={todas && !sucursalVista ? 2 : 0}
        salida={
          onSubirNuevo ? { etiqueta: "Subir logotipo nuevo", onClick: onSubirNuevo } : undefined
        }
        testids={{
          raiz: "buscador-unico-de-logotipos",
          campo: "buscar-logotipo",
          lista: "logotipos-en-vivo",
          vacio: "sin-logotipos",
        }}
        claseDeLista="max-h-[min(56vh,36rem)] rounded-xl border border-border p-2"
      />

      {sinPropios && (
        <p
          role="status"
          className="mt-2.5 text-[13px] text-muted-foreground"
          data-testid="sin-logotipos-de-la-sucursal"
        >
          {ultimo?.conErp
            ? avisoSinLogotiposDe(sucursal, ultimo.termino)
            : `No se pudieron consultar en el ERP los logotipos de ${sucursal}; el índice guardado es de ${SUCURSAL_DEL_INDICE}.`}{" "}
          <button
            type="button"
            onClick={() => setTodas(true)}
            className="press min-h-11 font-semibold text-azure"
          >
            Buscar en todas las sucursales
          </button>
        </p>
      )}

      {recientes.length > 0 && (
        <div className="mt-2.5" data-testid="logotipos-recientes">
          <p className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground">
            <History className="size-3" aria-hidden />
            Recientes en esta tablet
          </p>
          <div className="flex flex-wrap gap-1.5">
            {recientes.map((c, i) => (
              <button
                key={c}
                type="button"
                data-testid="logotipo-reciente"
                onClick={() =>
                  setPrevia({ lista: recientes.map((k) => ({ clave: k, nombre: "" })), indice: i })
                }
                className="press min-h-11 rounded-xl border border-border bg-card px-3 font-mono text-[13px] font-bold text-foreground"
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      )}

      {previa && (
        <VistaPreviaDelLogotipo
          lista={previa.lista}
          indice={previa.indice}
          onIndice={(indice) => setPrevia((p) => (p ? { ...p, indice } : p))}
          sucursal={sucursal}
          colorDePrenda={colorDePrenda}
          etiquetaDeAccion={etiquetaDeAccion}
          onRegresar={() => setPrevia(null)}
          onUtilizar={(l) => {
            if (cerrarAlUtilizar) setPrevia(null);
            onUtilizar(l.clave, l.nombre, l.dueña ?? null);
          }}
        />
      )}
    </div>
  );
}
