import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, X } from "lucide-react";
import {
  aSolicitudLogotipo,
  armarAltaDelLogotipo,
  entradaDesdeResultado,
} from "@/lib/alta-nt/armar";
import type { ImagenDelAlta } from "@/lib/alta-nt/contrato";
import { medidaEnTexto as medidaCm } from "@/lib/medida-del-logotipo-cm";
import { imagenParaElNTDesde } from "@/lib/alta-nt/imagen";
import { arteConHilosListo } from "@/lib/arte-con-hilos";
import { huellaDeCambios } from "@/lib/hilo-por-prenda";
import type { Fidelidad } from "@/lib/arte-vectorial";
import { simularAlta, fueRechazado, veredicto, type BaseSimulada } from "@/lib/nt-simulacro";
import { TECNICAS } from "@/lib/tecnica-del-compilador";
import { ListoParaElNT } from "@/components/erp/ListoParaElNT";
import type { Resultado } from "@/lib/logo-imagen";
import type { MapaDeHilos } from "@/lib/hilos-mapa";
import { ELECCION_INICIAL, type Eleccion } from "@/lib/calculo";
import { DatosDelAltaNt } from "@/components/flujo/paso3/DatosDelAltaNt";

/* Lo que se le mandaría al sistema · la prueba antes de la conexión.
 *
 * PARA QUÉ SIRVE ESTA PANTALLA. Todavía no hay puerta para mandarle el
 * logotipo al ERP (ver `conocimiento/negocio/contrato-logotipo-nt.md`). Pero sí
 * se puede enseñar, hoy, exactamente qué se le mandaría y qué haría el servidor
 * con eso — porque los tres procedimientos que lo reciben están leídos de su
 * T-SQL y reproducidos en `nt-simulacro.ts`.
 *
 * Es la diferencia entre llegar con sistemas a pedir una conexión "a ver si
 * sirve" y llegar con el renglón que quedaría escrito en su base.
 *
 * LO QUE ESTA PANTALLA NO PRUEBA, y lo dice ella misma: que la red llegue y que
 * los catálogos de allá tengan nuestros valores. Eso se prueba el día que haya
 * puerta. Aquí se prueba el contrato.
 */

/** La sucursal de pruebas, como estaría del otro lado. El consecutivo es de
 * mentiras a propósito: la clave real la arma el servidor y solo él. */
const BASE_DE_PRUEBA: BaseSimulada = {
  folios: [{ cve_sucursal: "PRUEBAS", tipo_docto: "L", serie: "PB", consecutivo: 4328 }],
  codigos: [],
};

export function EnvioAlSistema({
  r,
  sucursal = "PRUEBAS",
  agente = "MOSTRADOR",
  cliente = "",
  clienteEsMostrador = false,
  observacion,
  svg = null,
  fidelidad = null,
  arte,
  mapaHilos = null,
  conDatosDelAlta = true,
}: {
  r: Resultado;
  /** false DENTRO DEL PEDIDO (Diego, 2026-10-15 tarde): «Descripción del
   *  logotipo» y «Tela de muestra» se capturan sólo en el resumen del pedido
   *  (`cierre/DatosDelAltaEnElCierre.tsx`, `cierre/TelasDeMuestra.tsx`). Aquí
   *  eran una copia local que no viajaba al pedido; la ruta suelta /logotipo
   *  la conserva. */
  conDatosDelAlta?: boolean;
  /** El mapa de hilos de la colaboradora. Con él, el alta lleva SUS hilos
   *  (`hilosParaElNt`); sin él, los del compilador, que en /logotipo corre
   *  sin catálogo. */
  mapaHilos?: MapaDeHilos | null;
  /** LA IMAGEN ELEGIDA para el NT («Así lo dejamos» o «Así se va a bordar»),
   *  si quien llama la eligió. Sin ella, el arte trabajado de siempre. */
  arte?: string | null;
  /** El vector limpio (texto o data URL) y su veredicto de fidelidad: si
   *  pasó, el JPG del NT se pinta desde las curvas, no desde la foto. */
  svg?: string | null;
  fidelidad?: Fidelidad | null;
  /** Lo que viaja en `observacion` del alta (p. ej. la nota de un arte
   *  reconstruido por IA). */
  observacion?: string;
  sucursal?: string;
  agente?: string;
  cliente?: string;
  clienteEsMostrador?: boolean;
}) {
  /* LA PARTE 3: el arte trabajado, como JPG de 350 px. Es la misma función
   * que usa el cierre del pedido (`alta-nt/imagen.ts`). */
  const png = arte ?? r.lista?.png ?? null;
  const [imagen, setImagen] = useState<{ de: string; img: ImagenDelAlta | null; fallo?: string }>();
  /* Con el hilo elegido a mano ya pintado, como en el cierre (2026-12-09). */
  const hilos = huellaDeCambios(mapaHilos);
  const de = `${png ?? ""}|${svg ?? ""}|${fidelidad?.veredicto ?? ""}|${hilos}`;
  useEffect(() => {
    if (!png) return;
    let vigente = true;
    (hilos && mapaHilos ? arteConHilosListo(png, mapaHilos) : Promise.resolve(null))
      .then((pintado) => imagenParaElNTDesde({ png: pintado ?? png, svg, fidelidad }))
      .then(
        (img) => vigente && setImagen({ de, img }),
        (err: unknown) =>
          vigente &&
          setImagen({
            de,
            img: null,
            fallo: `No se pudo preparar el JPG: ${err instanceof Error ? err.message : String(err)}`,
          }),
      );
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- el mapa entra por su huella (`de`)
  }, [png, svg, fidelidad, de]);
  const suImagen = imagen?.de === de ? imagen : undefined;

  /* LOS MISMOS DATOS DEL ALTA QUE EL PASO 3 (Diego, 2026-10-08): descripción
   * prellenada y editable, y tela de muestra con buscador y sugerencia
   * «sugerida — confirma». Se reusa `DatosDelAltaNt` sobre una elección local:
   * aquí no hay pedido, así que lo elegido vive sólo en esta pantalla y viaja
   * al alta (`descripcion`, `tela`). Sin prenda, la tela no se sugiere: se elige. */
  const [datosAlta, setDatosAlta] = useState<{
    descripcion?: string;
    telaMuestra?: { cve_tipotela: string; art: string };
  }>({});
  const eleccionLocal = useMemo(
    (): Eleccion => ({
      ...ELECCION_INICIAL,
      ...(datosAlta.descripcion !== undefined ? { descripcion: datosAlta.descripcion } : {}),
      arte: (datosAlta.telaMuestra
        ? { telaMuestra: datosAlta.telaMuestra }
        : {}) as unknown as NonNullable<Eleccion["arte"]>,
    }),
    [datosAlta],
  );

  /* EL MISMO ARMADOR QUE EL PEDIDO. Sin catálogo de posiciones no hay
   * posición que mandar: va pendiente, no inventada. */
  const { alta, solicitud, corrida, v } = useMemo(() => {
    const tecnica = TECNICAS.find((t) => t.valor === r.tipo)?.nombre ?? "";
    const entrada = entradaDesdeResultado(
      r,
      {
        cliente: { clave: cliente, esMostrador: clienteEsMostrador },
        sucursal,
        usuario: agente,
        tecnica,
        imagen: suImagen?.img ?? null,
        ...(observacion ? { observacion } : {}),
        ...(datosAlta.descripcion?.trim() ? { descripcion: datosAlta.descripcion.trim() } : {}),
        ...(suImagen?.fallo
          ? { motivoSinImagen: suImagen.fallo }
          : !png
            ? { motivoSinImagen: "El compilador no dejó arte recortado del que sacar el JPG." }
            : {}),
      },
      mapaHilos,
    );
    const alta = armarAltaDelLogotipo(
      datosAlta.telaMuestra ? { ...entrada, tela: datosAlta.telaMuestra } : entrada,
    );
    const corrida = simularAlta(alta, BASE_DE_PRUEBA);
    return { alta, solicitud: aSolicitudLogotipo(alta), corrida, v: veredicto(corrida) };
  }, [
    r,
    sucursal,
    agente,
    cliente,
    clienteEsMostrador,
    suImagen,
    png,
    observacion,
    mapaHilos,
    datosAlta,
  ]);
  const preparandoImagen = png != null && !suImagen;

  const rechazado = fueRechazado(corrida);

  return (
    <section
      className="mt-4 rounded-2xl border border-border bg-card p-4"
      data-testid="envio-al-sistema"
      data-huella-del-arte={png ? huellaDe(png) : ""}
    >
      <p className="text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
        Lo que se le mandaría al sistema
      </p>

      {/* El veredicto, de un vistazo. */}
      <p
        className={`mt-2 flex items-start gap-2 rounded-xl border-2 px-3 py-2.5 text-sm font-bold ${
          v.pasa
            ? v.silenciosos.length > 0
              ? "border-warning bg-warning/10 text-warning-foreground"
              : "border-success bg-success/10 text-success"
            : "border-destructive bg-destructive/10 text-destructive"
        }`}
      >
        {v.pasa ? (
          v.silenciosos.length > 0 ? (
            <AlertTriangle className="mt-0.5 size-4 shrink-0" strokeWidth={3} />
          ) : (
            <Check className="mt-0.5 size-4 shrink-0" strokeWidth={3} />
          )
        ) : (
          <X className="mt-0.5 size-4 shrink-0" strokeWidth={3} />
        )}
        <span>{v.resumen}</span>
      </p>

      {conDatosDelAlta && (
        <DatosDelAltaNt
          eleccion={eleccionLocal}
          tipoLogo={r.tipo}
          prenda={{ sku: "" }}
          nombreSugerido={cliente || r.descripcion || ""}
          onCambio={(parche) =>
            setDatosAlta((d) => ({
              ...d,
              ...(parche.descripcion !== undefined ? { descripcion: parche.descripcion } : {}),
              ...(parche.arte?.telaMuestra ? { telaMuestra: parche.arte.telaMuestra } : {}),
            }))
          }
        />
      )}

      {/* Lo que quedaría escrito del otro lado. */}
      {!rechazado && (
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
          <Dato titulo="Clave que devolvería" valor={corrida.cveLogotipo} />
          <Dato titulo="Descripción" valor={corrida.logotipo.descripcion || "—"} />
          <Dato titulo="Técnica" valor={corrida.logotipo.tipo_logo || "—"} />
          <Dato titulo="Tamaño" valor={corrida.logotipo.tamano || "—"} />
          <Dato titulo="Medida" valor={medidaCm({ ancho: Number(solicitud.ancho), largo: Number(solicitud.alto) })} />
          <Dato titulo="Clave de tamaño" valor={corrida.logotipo.cve_tamano || "—"} />
          <Dato titulo="Hilos" valor={solicitud.num_hilos} />
          <Dato titulo="Puntos de contorno" valor={String(corrida.contorno.length)} />
        </dl>
      )}

      {/* Los huecos, con su nombre. No se esconden: son el pendiente real. */}
      {(v.graves.length > 0 || v.silenciosos.length > 0) && (
        <ul className="mt-3 space-y-1.5">
          {[...v.graves, ...v.silenciosos].map((x, i) => (
            <li key={`${x.campo}-${i}`} className="flex gap-2 text-xs text-muted-foreground">
              <span className="font-bold text-foreground">{x.campo}</span>
              <span>{x.que}</span>
            </li>
          ))}
        </ul>
      )}

      <ListoParaElNT alta={alta} preparando={preparandoImagen} conConexion={false} />

      <p className="mt-3 text-xs text-muted-foreground">
        Esto no se mandó a ningún lado: todavía no hay conexión con el sistema. Lo que se ve es lo
        que haría el procedimiento del ERP con este logotipo, según su propio código.
      </p>
    </section>
  );
}

/** Huella FNV-1a del arte (para que una prueba compruebe QUÉ imagen viaja sin
 *  volcar el data URL entero en el DOM). */
function huellaDe(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}

function Dato({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-bold tracking-wide text-muted-foreground uppercase">
        {titulo}
      </dt>
      <dd className="truncate text-sm font-semibold text-foreground">{valor}</dd>
    </div>
  );
}
