import { renglonesPorGrupo } from "@/lib/personalizacion/grupos-de-piezas";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { FUENTES_TEXTO } from "@/lib/bordado";
import { SUCURSALES } from "@/lib/datos-reales";
import { validarCon } from "@/server/plataforma/errores";
import {
  calcularTotales,
  cargosDe,
  costoBordadoDe,
  importeDe,
  piezasDe,
  subtotalPrendasDe,
  type Opciones,
  type Partida,
  type Totales,
} from "@/lib/calculo";
import { conPreciosOficiales, validarPedido, type Falla } from "@/lib/reno/validacion";

/* cotizar · la única fuente de cualquier monto que RENO pronuncia.
 *
 * Corre en el SERVIDOR. No es un detalle de arquitectura: es la regla de que
 * los montos nunca vienen del cliente. RENO puede editar el contenido del
 * pedido —cantidades, tallas, logos, posiciones— y por eso mismo no puede
 * decir un número que él mismo haya calculado. Cada vez que dice "van $4 210
 * con IVA", ese número vino de aquí, del mismo motor (@/lib/calculo) y de la
 * misma Lista de Precios OFICIAL que usa el paso de cierre.
 *
 * No persiste nada, no consume folio, no toca al cliente ni al pedido en
 * curso: recibe configuraciones hipotéticas y devuelve números. Es lo que
 * permite "cotízame estas otras siete" sin ensuciar el pedido.
 *
 * Antes de cotizar revalida con las mismas reglas del alta (@/lib/reno/
 * validacion): topes de piezas, tallas y bordados, y el precio de cada
 * renglón contra la lista oficial. Un precio editado en el navegador se
 * corrige aquí y se reporta como falla; no se cotiza a la buena.
 */

export type Escenario = {
  /** Etiqueta para poder comparar varias en una tabla: "el pedido", "opción B". */
  etiqueta: string;
  partidas: Partida[];
  opciones: Opciones;
  sucursal: string;
};

export type PartidaCotizada = {
  modelo: string;
  descripcion: string;
  piezas: number;
  prendas: number;
  bordados: number;
  cargos: { concepto: string; monto: number }[];
  importe: number;
};

export type Cotizacion = {
  etiqueta: string;
  totales: Totales;
  partidas: PartidaCotizada[];
  /** Fallas encontradas. La cotización se devuelve igual, con los precios ya
   * corregidos, para que RENO pueda decir qué estaba mal sin quedarse mudo. */
  fallas: Falla[];
  /** true cuando algún precio del cliente no coincidía con la lista oficial. */
  preciosCorregidos: boolean;
};

/** Lo que se dice cuando se piden las cintas cobradas: no tienen precio. */
export const FALLA_CINTAS_SIN_PRECIO: Falla = {
  donde: "pedido",
  regla: "cintasSinPrecio",
  detalle:
    "Las cintas se pidieron cobradas, pero no tienen precio en la lista oficial: van en $0.00.",
};

function cotizarUno(e: Escenario): Cotizacion {
  const fallas = validarPedido(e.partidas, e.opciones);
  /* LAS CINTAS NO TRAEN PRECIO DEL CLIENTE. `costoCintas` era un monto que
   * llegaba del navegador y se sumaba tal cual. No hay fuente de precio de
   * cintas en `datos-reales/` (hueco declarado): entran en 0 y, si se piden
   * cobradas, se dice — lo mismo que hace `server/pedidos/calcular.ts`. */
  const partidas = conPreciosOficiales(e.partidas).map((p) => ({ ...p, costoCintas: 0 }));
  if (e.opciones.incluirCinta) fallas.push(FALLA_CINTAS_SIN_PRECIO);
  const preciosCorregidos = fallas.some((f) => f.regla === "precioAlterado");

  return {
    etiqueta: e.etiqueta,
    totales: calcularTotales(partidas, e.opciones, e.sucursal),
    partidas: partidas.map((p) => ({
      modelo: p.modelo,
      descripcion: p.descripcion,
      piezas: piezasDe(p),
      prendas: subtotalPrendasDe(p),
      bordados: e.opciones.incluirLogo ? costoBordadoDe(p) : 0,
      cargos: cargosDe(p),
      importe: importeDe(p, e.opciones),
    })),
    fallas,
    preciosCorregidos,
  };
}

/** Tope de escenarios por llamada. "Cotízame otras siete" cabe de sobra; un
 * bucle accidental del chat, no. */
const MAX_ESCENARIOS = 12;

/* LA ENTRADA · solo lo que el cálculo lee, con topes.
 *
 * Estricta: una llave que no está aquí rechaza la llamada. Lo que la partida
 * en memoria trae y el cálculo NO lee —el contorno del arte (`arte`), la
 * decisión del fondo, el mapa de hilos, la existencia— no entra: son los
 * campos pesados (miles de vértices) y no mueven un peso. `soloLoQueSeCotiza`
 * los quita antes de llamar.
 *
 * Los topes son holgados respecto de los del negocio (`TOPES` de
 * `validacion.ts`: 40 partidas, 12 tallas, 6 bordados, 99 piezas) a propósito:
 * pasarse de un tope del negocio es una FALLA que la cotización reporta, no
 * una entrada malformada. Lo que se corta aquí es el tamaño del payload. */
const MAX_RENGLONES = 30;
const MAX_ELECCIONES = 12;
/** Renglones sumados de todos los escenarios: 12 × 40 × 30 no cabe. */
const MAX_RENGLONES_TOTALES = 1_500;

const texto = (max: number) => z.string().max(max);
const monto = z.number().finite().nonnegative().max(1_000_000);

const EsquemaTexto = z.strictObject({
  texto: texto(300),
  fuente: z.enum(FUENTES_TEXTO),
  colorHex: texto(16),
  altoLetraCm: z.number().finite().nonnegative().max(50),
  hiloClave: texto(40).nullable(),
  tipoLetra: texto(60).nullable(),
});

const EsquemaEleccion = z.strictObject({
  modo: z.enum(["imagen", "texto"]),
  logo: texto(40),
  logoNombre: texto(200),
  arteDelCliente: z.boolean(),
  tamano: z.enum(["chico", "mediano", "grande"]),
  tipo: texto(60),
  texto: EsquemaTexto,
  nota: texto(500).optional(),
  descripcion: texto(60).optional(),
  generado: z.boolean(),
});

const EsquemaRenglon = z.strictObject({
  sku: texto(60),
  talla: texto(20),
  cantidad: z.number().int().min(0).max(9_999),
  precio: monto,
  manga: z.enum(["Original", "Larga", "Corta"]),
  recorte: z.boolean(),
  elecciones: z
    .record(texto(60), EsquemaEleccion)
    .refine((o) => Object.keys(o).length <= MAX_ELECCIONES, "demasiadas posiciones"),
});

const EsquemaPartida = z.strictObject({
  id: texto(80),
  grupo: texto(80),
  modelo: texto(60),
  descripcion: texto(200),
  color: texto(80),
  genero: texto(40),
  material: texto(120),
  mangaBase: texto(40),
  lista: texto(40),
  mc: z.boolean(),
  renglones: z.array(EsquemaRenglon).max(MAX_RENGLONES),
  express: z.boolean(),
  /* Sin `costoCintas`: es dinero y no se toma del cliente (ver cotizarUno). */
  llevaBordado: z.boolean().optional(),
});

const EsquemaOpciones = z.strictObject({
  surtirParcial: z.boolean(),
  prendasDanadas: z.boolean(),
  todoMC: z.boolean(),
  ivaDesglosado: z.boolean(),
  incluirLogo: z.boolean(),
  incluirCinta: z.boolean(),
});

const EsquemaEscenario = z.strictObject({
  etiqueta: texto(80),
  partidas: z.array(EsquemaPartida).max(40),
  opciones: EsquemaOpciones,
  /* Decide la tasa de IVA (16 % u 8 % fronteriza): tiene que ser una sucursal
   * real de `datos-reales`, no un texto cualquiera que caiga en la tasa por
   * omisión. */
  sucursal: texto(40).refine((s) => SUCURSALES.some((x) => x.clave === s), "sucursal desconocida"),
});

export const SolicitudDeCotizacion = z
  .strictObject({ escenarios: z.array(EsquemaEscenario).max(MAX_ESCENARIOS) })
  .refine(
    (d) =>
      d.escenarios.reduce(
        (a, e) => a + e.partidas.reduce((b, p) => b + p.renglones.length, 0),
        0,
      ) <= MAX_RENGLONES_TOTALES,
    "demasiados renglones en total",
  );

/** Quita de la partida en memoria lo que el cotizador no lee (ver arriba). */
export function soloLoQueSeCotiza(e: Escenario): z.input<typeof EsquemaEscenario> {
  return {
    etiqueta: e.etiqueta,
    opciones: e.opciones,
    sucursal: e.sucursal,
    partidas: e.partidas.map((p) => ({
      id: p.id,
      grupo: p.grupo,
      modelo: p.modelo,
      descripcion: p.descripcion,
      color: p.color,
      genero: p.genero,
      material: p.material,
      mangaBase: p.mangaBase,
      lista: p.lista,
      mc: p.mc,
      express: p.express,
      ...(p.llevaBordado === undefined ? {} : { llevaBordado: p.llevaBordado }),
      /* Cada grupo de piezas, su renglón (2026-12-09): se cotiza lo mismo que se cobra. */
      renglones: renglonesPorGrupo(p.renglones).map((r) => ({
        sku: r.sku,
        talla: r.talla,
        cantidad: r.cantidad,
        precio: r.precio,
        manga: r.manga,
        recorte: r.recorte,
        elecciones: Object.fromEntries(
          Object.entries(r.elecciones).map(([k, x]) => [
            k,
            {
              modo: x.modo,
              logo: x.logo,
              logoNombre: x.logoNombre,
              arteDelCliente: x.arteDelCliente,
              tamano: x.tamano,
              tipo: x.tipo,
              texto: x.texto,
              generado: x.generado,
              ...(x.nota === undefined ? {} : { nota: x.nota }),
              ...(x.descripcion === undefined ? {} : { descripcion: x.descripcion }),
            },
          ]),
        ),
      })),
    })),
  };
}

export const cotizar = createServerFn({ method: "POST" })
  .inputValidator(validarCon(SolicitudDeCotizacion))
  .handler(({ data }) => {
    /* zod tipa los opcionales como `T | undefined` y el proyecto usa
     * `exactOptionalPropertyTypes`. Por la red llega JSON, que no tiene
     * `undefined`: una llave opcional o viene con su tipo o no viene. */
    const escenarios = data.escenarios.map((e) => ({
      ...e,
      partidas: e.partidas.map((p) => ({ ...p, costoCintas: 0 })),
    })) as Escenario[];
    if (escenarios.length === 0) {
      return { ok: false as const, error: "No llegó ningún escenario que cotizar." };
    }
    return { ok: true as const, cotizaciones: escenarios.map(cotizarUno) };
  });

/** Misma cuenta, sin ir al servidor. Se usa solo para pintar la pantalla
 * mientras la vendedora captura; cualquier monto que RENO diga o que se
 * imprima sale de `cotizar`. */
export const cotizarLocal = cotizarUno;
