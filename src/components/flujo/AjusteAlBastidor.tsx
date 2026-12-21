import { useEffect } from "react";
import { edicionDelLogo } from "@/lib/erp/recodificacion-por-cambio";
import { ajustesAlBastidor, avisoFueraDeLimite } from "@/lib/medida-libre";
import { ajustesAlAroDelPedido, parcheDelAjusteAlAro } from "@/lib/ajuste-al-aro-del-pedido";
import { notificar } from "@/lib/notificaciones";
import { avisoDeMedidaEscritaFuera, esMedidaEscrita } from "@/lib/medida-del-logotipo-cm";
import { usePedido } from "@/lib/pedido-erp";

/* LO QUE NO CABE EN EL BASTIDOR SE AJUSTA SOLO, EN TODO EL PEDIDO (Diego,
 * 2026-11-25: «lo ideal es que TÚ lo resuelvas y sólo les avises que hiciste
 * esos cambios y el motivo»). Vive en la ruta, siempre montado: cada vez que
 * cambian las partidas (otra talla, otra medida, otra posición), toda medida
 * que rebase su bastidor en alguna talla baja al máximo con la misma
 * proporción y la campana dice qué se cambió y por qué. Lo que no se puede
 * tocar (logotipo de otra sucursal, medida fija) se queda y bloquea, con la
 * alarma que lleva a esa prenda y posición. Regla: `ajustesAlBastidor`. */
export function AjusteAlBastidor() {
  const { partidas, setEleccion } = usePedido();
  useEffect(() => {
    const ajustes = ajustesAlBastidor(partidas, (e) => edicionDelLogo(e).tamano);
    for (const a of ajustes) {
      const e = partidas.find((p) => p.id === a.partida)?.renglones.find((r) => r.sku === a.sku)
        ?.elecciones[a.clave];
      if (!e?.arte) continue;
      /* C46 (2026-12-21): la medida ESCRITA no se baja; se marca fuera de límite. */
      if (esMedidaEscrita(e.arte)) {
        if (!e.medidaFueraDeLimite) setEleccion(a.partida, a.sku, a.clave, { bastidor: a.bastidor, medidaFueraDeLimite: avisoDeMedidaEscritaFuera({ ancho: e.arte.anchoCm!, largo: e.arte.altoCm! }, { ancho: a.despues.anchoCm, largo: a.despues.altoCm }) });
        continue;
      }
      setEleccion(a.partida, a.sku, a.clave, {
        arte: { ...e.arte, ...a.despues, medidaFijada: true, medidaSugerida: false },
        bastidor: a.bastidor,
        medidaFueraDeLimite: avisoFueraDeLimite(a.bastidor),
        ...(a.tamano ? { tamano: a.tamano } : {}),
      });
      notificar({
        tipo: "restriccion",
        clave: `bastidor:${a.partida}:${a.clave}:${a.despues.anchoCm}x${a.despues.altoCm}`,
        texto: a.aviso,
        destino: {
          pantalla: "estudio",
          partidaId: a.partida,
          clave: a.clave,
          control: "panel-del-tamano",
        },
      });
    }
    /* 2026-12-14 · Y LO QUE EL CIERRE BLOQUEARÍA POR EL ARO (mismo contorno,
     * misma revisión: `ajuste-al-aro-del-pedido.ts`), venga la medida de donde
     * venga: escrita, sugerida o por omisión. Se corrige aquí, en el borrador,
     * antes del resumen y de la firma. Sólo si la pasada de arriba no movió
     * nada, para no escribir dos veces la misma elección. */
    if (ajustes.length > 0) return;
    for (const a of ajustesAlAroDelPedido(partidas, (e) => edicionDelLogo(e).tamano)) {
      const e = partidas.find((p) => p.id === a.partida)?.renglones.find((r) => r.sku === a.sku)
        ?.elecciones[a.clave];
      if (!e?.arte) continue;
      if (esMedidaEscrita(e.arte)) {
        if (!e.medidaFueraDeLimite) setEleccion(a.partida, a.sku, a.clave, { medidaFueraDeLimite: avisoDeMedidaEscritaFuera({ ancho: e.arte.anchoCm!, largo: e.arte.altoCm! }, { ancho: a.despues.anchoCm, largo: a.despues.altoCm }) });
        continue;
      }
      const n = parcheDelAjusteAlAro(e, a);
      setEleccion(a.partida, a.sku, a.clave, {
        arte: n.arte!,
        bastidor: a.bastidor,
        medidaFueraDeLimite: undefined,
        ...(a.tamano ? { tamano: a.tamano } : {}),
      });
      notificar({
        tipo: "restriccion",
        clave: `aro:${a.partida}:${a.clave}:${a.despues.anchoCm}x${a.despues.altoCm}`,
        texto: a.aviso,
        destino: {
          pantalla: "estudio",
          partidaId: a.partida,
          clave: a.clave,
          control: "panel-del-tamano",
        },
      });
    }
  }, [partidas, setEleccion]);
  return null;
}
