import type { Partida } from "@/lib/calculo";
import {
  MOTIVO_SIN_AGENTE,
  MOTIVO_SIN_GENERAR,
  MOTIVO_SOLO_COTIZACION,
  motivoDeTelas,
  type BloqueoConPaso,
} from "@/lib/cierre";
import type { Alerta, NivelDeAlerta } from "@/lib/reglas/catalogo";
import { destinoDeAlerta, lugarFueraDelBastidor, prendaSinGenerar } from "@/lib/resolver-alarma";
import { logosSinPosicion, motivoSinPosicion } from "@/lib/logo-sin-posicion";
import { medidasFueraDelBastidor } from "@/lib/medida-libre";
import {
  lugarDeTextoIncompleto,
  textosIncompletos,
  type QueLeFaltaAlTexto,
} from "@/lib/textos/texto-incompleto";
import type { AvisoEnCola, SeveridadEnCola } from "@/lib/avisos-prenda/cola";
import type { AvisoDePrenda } from "@/lib/avisos-prenda/motor";
import type { Notificacion } from "@/lib/notificaciones";
import type { AlarmaDelPedido, DestinoDeAlarmaUnica, SeveridadDeAlarma } from "./modelo";

/* LOS ADAPTADORES (v45). Cada generador que ya existe sigue calculando lo
 * suyo; aquí sólo se traduce a `AlarmaDelPedido`: qué pasa (su propio texto),
 * el TIP (qué hacer) y el LUGAR exacto (pantalla + prenda + posición +
 * control). La tabla de tips es una por punto, para que la campana, «Falta en
 * …» del cierre y la zona de avisos digan lo mismo. */

type Lugar = { tip: string; destino: DestinoDeAlarmaUnica; cita: string };

const CITA_CIERRE = "src/lib/cierre.ts · revisarCierre / bloqueosConPaso";

/** El primer renglón regalado (precio ≤ 0): su prenda. */
const prendaSinPrecio = (partidas: readonly Partida[]) =>
  partidas.find((p) => p.renglones.some((r) => r.cantidad > 0 && r.precio <= 0));

const enCarrito = (partidas: readonly Partida[], id?: string): DestinoDeAlarmaUnica => ({
  pantalla: "carrito",
  partidaId: id ?? partidas[0]?.id,
  control: "carrito-partida",
});

/* 2026-12-14 · el texto bordado sin terminar (`textos/texto-incompleto.ts`). */
const TIP_DE_TEXTO: Record<QueLeFaltaAlTexto, string> = {
  vacio: "Escribe el texto o quítalo de la prenda.",
  renglon: "Escribe el renglón que falta o elige la clave de 1 renglón.",
  piezas: "Escribe el texto de cada pieza; con «Pegar lista» se llenan todas de una vez.",
  hilo: "Elige el color del hilo de ese texto.",
};
const puntoDeTexto = (t: { partida: string; clave: string; falta: string }) =>
  `texto-incompleto-${t.partida}-${t.clave}-${t.falta}`;

/** El lugar y el tip de cada punto del cierre (`PuntoDeCierre.id`). */
export function lugarDelPunto(punto: string, partidas: readonly Partida[]): Lugar {
  const sinPos = logosSinPosicion(partidas).find(
    (l) => punto === `sin-posicion-${l.partida}-${l.clave}`,
  );
  if (sinPos)
    return {
      tip: `Elige dónde va ${sinPos.esTexto ? "el texto" : "el logotipo"} ${sinPos.nombre} o quítalo de la prenda.`,
      destino: {
        pantalla: "estudio",
        partidaId: sinPos.partida,
        clave: sinPos.clave,
        control: "subpasos-del-estudio",
      },
      cita: "src/lib/logo-sin-posicion.ts · logosSinPosicion",
    };
  const fuera = medidasFueraDelBastidor(partidas).find(
    (f) => punto === `fuera-del-bastidor-${f.partida}-${f.clave}`,
  );
  if (fuera)
    return {
      tip: "Reduce la medida del logotipo hasta que quepa en el bastidor.",
      destino: {
        pantalla: "estudio",
        partidaId: fuera.partida,
        clave: fuera.clave,
        control: "panel-del-tamano",
      },
      cita: "ManualMedidasEditor.cs:2797-2869 · src/lib/medida-libre.ts",
    };
  const texto = textosIncompletos(partidas).find((t) => punto === puntoDeTexto(t));
  if (texto)
    return {
      tip: TIP_DE_TEXTO[texto.falta],
      destino: {
        pantalla: "estudio",
        partidaId: texto.partida,
        clave: texto.clave,
        control: "texto-completo",
      },
      cita: "src/lib/textos/texto-incompleto.ts · textosIncompletos",
    };
  switch (punto) {
    case "cliente":
      return {
        tip: "Escribe el nombre del cliente o búscalo.",
        destino: { pantalla: "cliente", control: "cliente-nombre" },
        cita: CITA_CIERRE,
      };
    case "agente":
      return {
        tip: "Toca «Quién atiende» abajo y elige tu nombre.",
        destino: { pantalla: "aqui", control: "pie-quien-atiende" },
        cita: "UscVentaMostrador.cs:699 · UscClientesEdit.cs:455",
      };
    case "telas":
      return {
        tip: "Confirma la tela de muestra de cada logotipo nuevo.",
        destino: { pantalla: "cierre", seccion: "pedido", control: "telas-de-muestra" },
        cita: "src/lib/confirmacion-de-telas.ts (Diego 2026-10-14, D5)",
      };
    case "prendas":
      return {
        tip: "Agrega al menos una prenda desde el catálogo.",
        destino: { pantalla: "prendas", control: "buscador-de-prendas" },
        cita: CITA_CIERRE,
      };
    case "existencia":
      return {
        tip: "Baja las piezas a lo que hay o cambia de talla en el pedido.",
        destino: enCarrito(partidas),
        cita: "ValidarInventario.cs (R1, R2) · src/lib/existencia.ts",
      };
    case "digitalizacion":
      return {
        tip: "Revisa la línea de digitalización del logotipo nuevo.",
        destino: { pantalla: "cierre", seccion: "pedido", control: "partida-digitalizaciones" },
        cita: "R24 · src/lib/digitalizacion.ts",
      };
    case "entrega":
      return {
        tip: "Acuerda la fecha de entrega con el cliente.",
        destino: { pantalla: "cierre", seccion: "pedido", control: "revisar-entrega" },
        cita: "R9 · src/lib/entrega-plazo.ts",
      };
    case "domicilio":
      return {
        tip: "Completa los datos del domicilio de envío.",
        destino: { pantalla: "cierre", seccion: "pedido", control: "revisar-entrega" },
        cita: "src/lib/erp/entrega-domicilio.ts",
      };
    case "limites-logo":
      return {
        tip: "Quita el bordado de esa prenda o cámbiala por otra.",
        destino: { pantalla: "estudio", control: "subpasos-del-estudio" },
        cita: "src/lib/limites-logo.ts",
      };
    case "precio": {
      const p = prendaSinPrecio(partidas);
      return p
        ? {
            tip: "Cambia la lista de precios de esa prenda o quítala del pedido.",
            destino: enCarrito(partidas, p.id),
            cita: "EditorVentaMostrador.cs:209 (estado 13)",
          }
        : {
            tip: "Cambia el logotipo por una variante cotizada.",
            destino: { pantalla: "estudio", control: "subpasos-del-estudio" },
            cita: "src/lib/cotizacion-vida.ts · logotiposSinPrecio",
          };
    }
    case "firma":
      return {
        tip: "Pide al cliente que marque la casilla y firme el diseño.",
        destino: { pantalla: "cierre", seccion: "firma", control: "consentimiento-casilla" },
        cita: "Los 6 taps · src/lib/cierre.ts",
      };
    case "cobro":
      return {
        tip: "Revisa el anticipo antes de levantar el pedido.",
        destino: { pantalla: "cierre", seccion: "levantar", control: "levantar-el-pedido" },
        cita: "R26 · UscPedidosEdit.cs:1474-1504",
      };
    default:
      return {
        tip: "Revísalo en el resumen del pedido.",
        destino: { pantalla: "cierre", seccion: "pedido", control: "hoja-del-pedido" },
        cita: CITA_CIERRE,
      };
  }
}

/** El tip de cada problema de una línea (`problemasDeLaPartida`). */
const TIP_DE_LINEA: Record<string, string> = {
  "sin-piezas": "Pon al menos una pieza o quita la prenda del pedido.",
  corte: "Quita el corte de manga de esa prenda.",
  talla: "Cambia a una talla que tenga el modelo.",
  existencia: "Baja las piezas o cambia de talla; si no, va sobre pedido.",
  precio: "Cambia la lista de precios de la prenda o quítala.",
  lista: "Elige una lista que el cliente tenga habilitada.",
};

const SEVERIDAD_DEL_NIVEL: Record<NivelDeAlerta, SeveridadDeAlarma> = {
  bloquea: "bloquea",
  aviso: "importante",
  info: "aviso",
};

/** Una alerta del catálogo (la campana) → alarma. */
export function alarmaDeAlerta(a: Alerta, partidas: readonly Partida[]): AlarmaDelPedido {
  const severidad = SEVERIDAD_DEL_NIVEL[a.nivel];
  const base = { id: a.id, severidad };
  const linea = /^linea\.(.+)\.([a-z-]+)\.(\d+)$/.exec(a.id);
  if (linea) {
    const [, partidaId, tipo] = linea;
    return {
      ...base,
      queEstaPasando: `${a.que}: ${a.porque}`,
      tip: TIP_DE_LINEA[tipo!] ?? "Corrígelo en la línea marcada.",
      destino: enCarrito(partidas, partidaId),
      origen: { regla: "linea", cita: "spu_Pedidos_Ins_Upd:432-444 · edicion-pedido.ts" },
    };
  }
  if (a.id === "erp.sin-respuesta")
    return {
      ...base,
      queEstaPasando: a.porque,
      tip: "Sigue capturando; se revisa solo cuando vuelva la conexión.",
      destino: { pantalla: "aqui", control: "campana-de-alertas" },
      origen: { regla: a.regla, cita: "DEFINIDO-POR-DIEGO 2026-10-06" },
    };
  if (a.id.startsWith("listas.solo-prenda.")) {
    const lista = a.id.slice("listas.solo-prenda.".length);
    const p = partidas.find(
      (x) => (x.listaBordado || x.lista || "").trim().toUpperCase() === lista,
    );
    return {
      ...base,
      queEstaPasando: a.porque,
      tip: "Elige otra lista para cobrar el bordado, por ejemplo MENUDEO.",
      destino: enCarrito(partidas, p?.id),
      origen: { regla: a.regla, cita: "IV00108 · erp-precios-logotipo.json" },
    };
  }
  const punto = a.id.startsWith("cierre.") ? a.id.slice(7) : a.id;
  const lugar = lugarDelPunto(punto, partidas);
  /* Lo que ya resolvía `destinoDeAlerta` hacia el estudio (medida fuera del
   * bastidor, la firma con un bordado sin ver): se respeta. */
  const viejo = destinoDeAlerta(a, partidas);
  const destino: DestinoDeAlarmaUnica =
    viejo.a === "bordar" && lugar.destino.pantalla !== "estudio"
      ? {
          pantalla: "estudio",
          partidaId: viejo.partida,
          clave: viejo.clave,
          control: viejo.clave ? "panel-del-tamano" : "subpasos-del-estudio",
        }
      : lugar.destino;
  const tip =
    destino.pantalla === "estudio" && punto === "firma"
      ? "Si el cliente quiere verlo, genera el bordado (es opcional) y luego firma."
      : lugar.tip;
  return {
    ...base,
    queEstaPasando: a.porque,
    tip,
    destino,
    origen: { regla: a.regla, cita: lugar.cita },
  };
}

/** De qué punto del cierre es cada motivo de «Falta en …» (`bloqueosConPaso`). */
export function puntoDelBloqueo(b: BloqueoConPaso, partidas: readonly Partida[]): string {
  const q = b.que;
  if (q === MOTIVO_SIN_AGENTE) return "agente";
  const texto = lugarDeTextoIncompleto(q, partidas);
  if (texto) return puntoDeTexto(texto);
  if (b.paso === "firma") return "firma";
  if (b.paso === "cobro") return "cobro";
  if (q === "El pedido está vacío.") return "prendas";
  if (q === motivoDeTelas(true) || q === motivoDeTelas(false)) return "telas";
  if (q.startsWith("Falta la línea de digitalización")) return "digitalizacion";
  const sinPos = logosSinPosicion(partidas).find((l) => motivoSinPosicion(l) === q);
  if (sinPos) return `sin-posicion-${sinPos.partida}-${sinPos.clave}`;
  const fuera = lugarFueraDelBastidor(q, partidas);
  if (fuera) return `fuera-del-bastidor-${fuera.partida}-${fuera.clave}`;
  if (q === "Hay piezas sin existencia confirmada." || q === MOTIVO_SOLO_COTIZACION)
    return "existencia";
  if (q.startsWith("Envío a domicilio")) return "domicilio";
  if (/no lo acepta|bordado 3D/.test(q)) return "limites-logo";
  if (/no está cotizada|sin precio/.test(q)) return "precio";
  if (/corte de manga/.test(q)) return "linea:corte";
  if (/lista de precios/.test(q)) return "linea:lista";
  if (/talla que no existe/.test(q)) return "linea:talla";
  if (/sin piezas/.test(q)) return "linea:sin-piezas";
  return "pedido";
}

/** Un motivo de «Falta en …» del cierre → alarma. */
export function alarmaDeBloqueo(b: BloqueoConPaso, partidas: readonly Partida[]): AlarmaDelPedido {
  const punto = puntoDelBloqueo(b, partidas);
  const id = `cierre.${punto}.${b.que}`;
  if (punto.startsWith("linea:")) {
    const tipo = punto.slice(6);
    return {
      id,
      severidad: "bloquea",
      queEstaPasando: b.que,
      tip: TIP_DE_LINEA[tipo] ?? "Corrígelo en la línea marcada.",
      destino: enCarrito(partidas),
      origen: { regla: "linea", cita: "src/lib/edicion-pedido.ts · problemasDeLaPartida" },
    };
  }
  /* «Bordado sin generar» (retirada el 2026-11-14, sigue por si vuelve). */
  if (b.que === MOTIVO_SIN_GENERAR) {
    const p = prendaSinGenerar(partidas);
    return {
      id,
      severidad: "bloquea",
      queEstaPasando: b.que,
      tip: "Genera el bordado para que el cliente lo vea.",
      destino: { pantalla: "estudio", partidaId: p?.id, control: "subpasos-del-estudio" },
      origen: { regla: "cierre", cita: CITA_CIERRE },
    };
  }
  const lugar = lugarDelPunto(punto, partidas);
  return {
    id,
    severidad: "bloquea",
    queEstaPasando: b.que,
    tip: lugar.tip,
    destino: lugar.destino,
    origen: { regla: "cierre", cita: lugar.cita },
  };
}

const SEVERIDAD_DE_COLA: Record<SeveridadEnCola, SeveridadDeAlarma> = {
  impide: "bloquea",
  costo: "importante",
  importante: "importante",
  informativo: "aviso",
};

/** Un aviso de la zona del estudio → alarma (la prenda es la que se ve). */
export function alarmaDeAvisoEnCola(a: AvisoEnCola, partidaId: string): AlarmaDelPedido {
  const deP = a.fuente === "prenda" ? (a.origen as AvisoDePrenda | undefined) : undefined;
  const conAlternativas =
    !!deP && (deP.alternativas.posiciones.length > 0 || !!deP.alternativas.medidaMaxima);
  /* Lo que sólo pide avisar se resuelve confirmando; mover es la otra salida. */
  const confirmar = a.requiereConfirmacion && !a.bloquea;
  const tip = confirmar
    ? conAlternativas
      ? "Díselo al cliente y toca «Ya se lo dije al cliente», o muévelo a otra posición."
      : "Díselo al cliente y toca «Ya se lo dije al cliente»."
    : conAlternativas
      ? "Muévelo a otra posición o reduce la medida."
      : a.fuente === "digitalizacion"
        ? "Avísale al cliente del cobro de digitalización."
        : a.fuente === "recodificacion"
          ? "Avísale al cliente que se registra como recodificación, sin costo."
          : a.fuente === "medida"
            ? "Reduce la medida al máximo de la posición."
            : a.fuente === "existencia"
              ? "Cambia de talla o trabájalo sobre pedido."
              : "Revísalo con el cliente antes de seguir.";
  const control = confirmar
    ? "aviso-ya-se-lo-dije"
    : conAlternativas
      ? "aviso-alternativas"
      : "panel-del-tamano";
  return {
    id: a.id,
    severidad: SEVERIDAD_DE_COLA[a.severidad],
    queEstaPasando: a.mensaje,
    tip,
    destino: { pantalla: "estudio", partidaId, clave: deP?.posicion.clave, control },
    origen: { regla: `avisos-prenda:${a.fuente}`, cita: "src/lib/avisos-prenda/cola.ts" },
  };
}

/** Una restricción que el sistema aplicó solo (`notificar`) → alarma «aviso». */
export function alarmaDeNotificacion(n: Notificacion): AlarmaDelPedido {
  return {
    id: `notificacion.${n.id}`,
    severidad: "aviso",
    queEstaPasando: n.texto,
    tip: n.destino
      ? "Revisa el ajuste en la prenda; si no te sirve, cámbialo."
      : "Revisa el ajuste en el pedido; si no te sirve, cámbialo.",
    destino: n.destino ?? { pantalla: "carrito", control: "carrito-partida" },
    origen: { regla: "notificacion", cita: "src/lib/notificaciones.ts (Diego 2026-10-23)" },
  };
}
