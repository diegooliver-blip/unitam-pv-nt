import { useMemo } from "react";
import {
  usePosicionesAgregadasDelErp,
  usePosicionesDelErp,
  useTipoPrendaDelErp,
  useVistasDelErp,
  type ConsultaDePosiciones,
  type DelErp,
} from "./bridge-cliente";
import type { PosicionesDelErp, VistaDelErp } from "./contrato-bridge";
import {
  agregadosPorClave,
  claveCompletaDelErp,
  filasDelErp,
  porMasUsadas,
  medidaDelErp,
  type MedidaMaximaDelErp,
  type VistaConPosiciones,
} from "./posiciones-del-erp";
import type { PosicionDelMapa } from "@/lib/mapa-de-posiciones";
import { avisoDeRegionesSinLugar } from "@/lib/puntos-por-region";
import { genericoDeSku } from "@/lib/posiciones-de-la-prenda";
import { medidaDelCatalogo, type MedidaDeTalla } from "./medida-de-la-posicion";
import {
  LOGO_POR_OMISION,
  medidasDeLaPrenda,
  parametrosDePosiciones,
  parametrosDeVistas,
  type LogoDelPedido,
} from "./restricciones-posiciones";

/* EL MAPA DE «¿DÓNDE VA?» CON EL ERP (v42) · el gancho de la pantalla.
 *
 * SKU de la partida → tipo de prenda (clase + idTipoPrenda) → sus vistas →
 * por vista, regiones/posiciones/medidas. Sin bridge todos los hooks dan
 * `null` y se devuelve la `copia` intacta con `origen: null`.
 *
 * Los hooks no pueden ir en un ciclo: se consultan hasta `VISTAS_MAXIMAS`
 * vistas (la camisa tiene 2: frente y espalda). Una prenda con más vistas
 * pierde las de sobra, y lo dice la consola. */
const VISTAS_MAXIMAS = 4;

export type OrigenDelMapa = "vivo" | "copia" | "simulado" | null;

export function useMapaDelErp(
  sku: string,
  copia: PosicionDelMapa[],
  talla?: string | null,
  /** El logotipo del pedido: decide girado / 3D / tipo de logo de los SP
   *  (restricciones-posiciones.ts). Sin él, bordado plano sin girar. */
  logo: LogoDelPedido = LOGO_POR_OMISION,
): {
  filas: PosicionDelMapa[];
  origen: OrigenDelMapa;
  medidaDe: (clave: string) => MedidaMaximaDelErp | null;
  /** La medida de una posición en CUALQUIER talla, con su modo de medir
   *  (C_Diametro/V_Diametro), para el filtro por medida de «+posiciones»
   *  (`medida-de-la-posicion.ts`). Del ERP vivo si contestó; si no, del
   *  catálogo local. `null` = sin medida en esa talla (no filtra). */
  medidaEnTalla: (clave: string, talla: string) => MedidaDeTalla | null;
  /** true si `medidaEnTalla` responde con el ERP vivo; false = catálogo local
   *  (origen del veredicto del bastidor, `lib/medida-libre.ts`). */
  medidaViva: boolean;
  /** «Sin vista para: …» · regiones del ERP que la foto no sabe dibujar
   *  (`avisoDeRegionesSinVista`); `null` si no hay. */
  sinVista: string | null;
  /** Grupo (clase) y tipo de prenda del ERP: llaves del top-6 del menú del punto. */
  tipo: { clase: string; idTipoPrenda: number } | null;
} {
  const tipo = useTipoPrendaDelErp(sku).r?.datos ?? null;
  const vistas: VistaDelErp[] =
    useVistasDelErp(
      tipo
        ? { clase: tipo.clase, idTipoPrenda: tipo.idTipoPrenda, ...parametrosDeVistas(logo) }
        : null,
    ).r?.datos ?? [];
  const consulta = (i: number): ConsultaDePosiciones | null => {
    const v = vistas[i];
    return tipo && v
      ? {
          vista: v.archivo,
          clase: tipo.clase,
          idTipoPrenda: tipo.idTipoPrenda,
          ...parametrosDePosiciones(logo),
        }
      : null;
  };
  /* «Las 5 más usadas»: el grid de «agregar posiciones» de la clase. */
  const agregadas = usePosicionesAgregadasDelErp(tipo?.clase ?? null).r?.datos ?? null;
  const r0 = usePosicionesDelErp(consulta(0)).r;
  const r1 = usePosicionesDelErp(consulta(1)).r;
  const r2 = usePosicionesDelErp(consulta(2)).r;
  const r3 = usePosicionesDelErp(consulta(3)).r;
  if (vistas.length > VISTAS_MAXIMAS)
    console.warn(`[erp] ${sku}: ${vistas.length} vistas, se consultan ${VISTAS_MAXIMAS}`);

  const archivosDeVistas = vistas.map((v) => v.archivo).join("|");
  return useMemo(() => {
    const respuestas: [VistaDelErp | undefined, DelErp<PosicionesDelErp> | null][] = [
      [vistas[0], r0],
      [vistas[1], r1],
      [vistas[2], r2],
      [vistas[3], r3],
    ];
    const conDatos: VistaConPosiciones[] = [];
    const procedencias: DelErp<PosicionesDelErp>[] = [];
    for (const [v, r] of respuestas) {
      if (!v || !r) continue;
      conDatos.push({ vista: v, datos: r.datos });
      procedencias.push(r);
    }
    /* Las medidas del SP traen TODA la clase: solo las de este tipo de prenda,
     * activas y del mismo giro (restricciones-posiciones.ts). */
    const medidas = medidasDeLaPrenda(
      conDatos.flatMap((v) => v.datos.medidas),
      tipo?.idTipoPrenda,
      logo.girado,
    );
    for (const v of conDatos) v.datos = { ...v.datos, medidas };
    const medidaDe = (clave: string) => medidaDelErp(medidas, clave, talla);
    const modelo = genericoDeSku(sku);
    const medidaEnTalla = (clave: string, t: string): MedidaDeTalla | null => {
      if (medidas.length === 0) return medidaDelCatalogo(clave, t, modelo);
      const T = t.trim().toUpperCase();
      const m = medidas.find(
        (x) => claveCompletaDelErp(x) === clave && x.talla.trim().toUpperCase() === T,
      );
      return m
        ? {
            cDiametro: m.cDiametro,
            vDiametro: m.vDiametro,
            ancho: m.ancho,
            alto: m.alto,
            diametro: m.diametro,
          }
        : null;
    };
    /* EL MAPA NUNCA SE QUEDA A MEDIAS (V8, 2026-12-03: «no salen los puntos
     * verdes» en el servidor de IIS). Si la consulta de UNA vista no llegó
     * —429 del bridge, tiempo agotado, la red de la sucursal— y las otras sí,
     * las filas salían sólo de las vistas que contestaron: con el frente caído
     * la prenda se quedaba SIN un solo punto verde y no había dónde soltar el
     * bordado. Mientras falte la respuesta de alguna vista consultada se usa la
     * copia completa (la misma de «sin ERP»); al llegar todas, el ERP vivo. */
    const esperadas = Math.min(vistas.length, VISTAS_MAXIMAS);
    const incompleto = respuestas.slice(0, esperadas).some(([v, r]) => !!v && !r);
    if (incompleto || !conDatos.some((v) => v.datos.regiones.length > 0))
      return {
        filas: copia,
        origen: null,
        medidaDe,
        medidaEnTalla,
        medidaViva: medidas.length > 0,
        sinVista: null,
        tipo: tipo ? { clase: tipo.clase, idTipoPrenda: tipo.idTipoPrenda } : null,
      };
    const origen: OrigenDelMapa = procedencias.some((r) => r.copiaLocal || r.origen === "snapshot")
      ? "copia"
      : procedencias.some((r) => r.origen === "simulado")
        ? "simulado"
        : "vivo";
    const criterio = agregadas ? porMasUsadas(agregadosPorClave(agregadas)) : undefined;
    const { filas, regionesSinFila } = filasDelErp(copia, conDatos, talla, criterio, sku);
    return {
      filas,
      origen,
      medidaDe,
      medidaEnTalla,
      medidaViva: medidas.length > 0,
      sinVista: avisoDeRegionesSinLugar(regionesSinFila),
      tipo: tipo ? { clase: tipo.clase, idTipoPrenda: tipo.idTipoPrenda } : null,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    copia,
    talla,
    agregadas,
    tipo?.idTipoPrenda,
    tipo?.clase,
    logo.girado,
    logo.idTipoLogo,
    logo.es3D,
    r0,
    r1,
    r2,
    r3,
    archivosDeVistas,
  ]);
}
