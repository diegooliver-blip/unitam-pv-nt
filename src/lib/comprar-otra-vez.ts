import { ELECCION_INICIAL, type Eleccion, type Partida, type RenglonTalla } from "@/lib/calculo";
import { PRENDAS, precioPrenda, type Prenda } from "@/lib/catalogo-oficial";
import { FILAS } from "@/lib/variantes-matriz";
import { posicionDeClave } from "@/lib/mapa-de-posiciones";
import { TEXTO_INICIAL, type TamanoBordado } from "@/lib/bordado";
import { listaValida } from "@/lib/precios";
import type { PartidaDelPedidoErp, PedidoDelErp } from "@/lib/erp/contrato-bridge";

/* COMPRAR OTRA VEZ (Diego, 2026-10-06) · un pedido viejo del ERP → partidas
 * del carrito de hoy. Lógica pura: sin React, sin red.
 *
 * Reglas:
 *  - La prenda se busca en el catálogo de la plataforma por su modelo de 13
 *    (`pvPedMod.clave`). Precio y lista son los de HOY (la lista del pedido
 *    actual); los del pedido viejo no viajan. Los montos los vuelve a
 *    calcular el servidor.
 *  - Cada logotipo (`pvPedKitLog`) entra como elección en la posición del ERP
 *    `linea + sublinea + cve_posic` (la clave de 6 de `clavePosicion`), con su
 *    `logo` (LN…) y nombre, y el tamaño que dice su `cve_logotipo` (LG00xx)
 *    en la matriz de variantes (`variantes-matriz.ts`).
 *  - Los textos (`pvPedNombre`) van al logotipo de nombre (`ValidarNombres`),
 *    con letra y color por renglón.
 *  - NUNCA `generado: true`: los 6 toques intocables. El cliente vuelve a
 *    generar y a firmar.
 *  - Lo que no se puede copiar no se inventa: queda como aviso por renglón.
 */

export type AvisoDeCopia = { renglon: string; motivo: string };
export type PartidaNueva = Omit<Partida, "id" | "grupo" | "express">;
export type ResultadoDeCopia = { partidas: PartidaNueva[]; avisos: AvisoDeCopia[] };

const TAMANOS: Record<string, TamanoBordado> = {
  Chico: "chico",
  Mediano: "mediano",
  Grande: "grande",
};

/** LG00xx → técnica y tamaño de la matriz. Varias técnicas comparten clave
 *  (la letra «B» del NT); se prefiere la técnica por omisión de la plataforma
 *  y, si no está, la primera, avisando que la técnica es por confirmar. */
export function tamanoDeClave(
  clave: string,
): { tipo: string; tamano: TamanoBordado; ambigua: boolean } | null {
  const filas = FILAS.filter((f) => f.Clave.trim().toUpperCase() === clave.trim().toUpperCase());
  const conTamano = filas.filter((f) => TAMANOS[f["Tamaño"]]);
  if (conTamano.length === 0) return null;
  const tipos = [...new Set(conTamano.map((f) => f.Tipo))];
  const fila = conTamano.find((f) => f.Tipo === ELECCION_INICIAL.tipo) ?? conTamano[0]!;
  return { tipo: fila.Tipo, tamano: TAMANOS[fila["Tamaño"]]!, ambigua: tipos.length > 1 };
}

const esPrenda = (clase: string) => /^PT_/.test(clase) && clase !== "PT_CONCEPT";

function prendaDe(modelo: string): Prenda | undefined {
  const m = modelo.trim().toUpperCase();
  return PRENDAS.find((p) => p.sku.trim().toUpperCase() === m);
}

function eleccionesDe(
  p: PartidaDelPedidoErp,
  modelo: string,
  etiqueta: string,
  avisos: AvisoDeCopia[],
): Record<string, Eleccion> {
  const out: Record<string, Eleccion> = {};
  for (const l of p.logos) {
    const clave = `${l.linea}${l.sublinea}${l.posicion}`;
    const donde = l.descripcionPosicion || clave;
    const pos = posicionDeClave(clave, modelo);
    if (!pos) {
      avisos.push({
        renglon: etiqueta,
        motivo: `${l.logo} en ${donde}: esa posición ya no existe para esta prenda`,
      });
      continue;
    }
    const tam = tamanoDeClave(l.claveTamano);
    if (!tam) {
      avisos.push({
        renglon: etiqueta,
        motivo: `${l.logo}: el tamaño ${l.claveTamano} no está en el catálogo de hoy`,
      });
      continue;
    }
    if (tam.ambigua)
      avisos.push({
        renglon: etiqueta,
        motivo: `${l.logo}: confirma la técnica (${l.claveTamano} sirve a varias; quedó «${tam.tipo}»)`,
      });
    const textos = l.conNombre ? p.textos : [];
    if (l.conNombre && textos.length === 0)
      avisos.push({
        renglon: etiqueta,
        motivo: `${l.logo}: era de nombre y el pedido no trae el texto; captúralo`,
      });
    const texto = textos[0];
    out[clave] = {
      ...ELECCION_INICIAL,
      logo: l.logo,
      logoNombre: l.descripcion,
      arteDelCliente: false,
      tipo: tam.tipo,
      tamano: tam.tamano,
      ...(texto
        ? {
            texto: {
              ...TEXTO_INICIAL,
              texto: texto.renglones.map((r) => r.texto).join("\n"),
              hiloClave: texto.renglones[0]?.color || null,
              tipoLetra: texto.renglones[0]?.letra || null,
              porRenglon: texto.renglones.map((r) => ({
                hiloClave: r.color || null,
                tipoLetra: r.letra || null,
              })),
            },
          }
        : {}),
      generado: false,
    };
    if (textos.length > 1)
      avisos.push({
        renglon: etiqueta,
        motivo: `${textos.length} nombres distintos: sólo se copió el primero`,
      });
  }
  if (p.textos.length > 0 && !p.logos.some((l) => l.conNombre))
    avisos.push({
      renglon: etiqueta,
      motivo: "trae textos sin logotipo de nombre: vuelve a capturarlos",
    });
  return out;
}

/** El pedido del ERP como partidas nuevas del carrito, con la lista de hoy. */
export function comprarOtraVez(pedido: PedidoDelErp, listaDeHoy: string): ResultadoDeCopia {
  const lista = listaValida(listaDeHoy);
  const avisos: AvisoDeCopia[] = [];
  const porModelo = new Map<string, PartidaNueva[]>();
  for (const p of pedido.partidas) {
    if (!esPrenda(p.clase)) continue; // servicios (digitalización, flete): los vuelve a calcular el pedido
    const modelo = p.clave.slice(0, 13).toUpperCase();
    const talla = p.talla.trim().toUpperCase();
    const etiqueta = `${p.descripcion || modelo} · ${talla}`;
    const prenda = prendaDe(modelo);
    if (!prenda) {
      avisos.push({
        renglon: etiqueta,
        motivo: `el modelo ${modelo} ya no está en el catálogo (descontinuado)`,
      });
      continue;
    }
    if (!prenda.cotizable) {
      avisos.push({
        renglon: etiqueta,
        motivo: prenda.motivoSinPrecio || "no se puede cobrar hoy",
      });
      continue;
    }
    if (!prenda.tallas.map((x) => x.toUpperCase()).includes(talla)) {
      avisos.push({
        renglon: etiqueta,
        motivo: `la talla ${talla} ya no se ofrece en este modelo`,
      });
      continue;
    }
    const precio = precioPrenda(prenda.sku, talla, lista);
    if (precio === null) {
      avisos.push({ renglon: etiqueta, motivo: `sin precio en la lista ${lista}` });
      continue;
    }
    const cantidad = Math.round(p.cantidad);
    if (cantidad <= 0) continue;
    const renglon: RenglonTalla = {
      sku: `${prenda.sku}-${talla}`,
      talla,
      cantidad,
      precio,
      manga: "Original",
      recorte: false,
      elecciones: eleccionesDe(p, prenda.sku, etiqueta, avisos),
    };
    /* Una partida por modelo; si la talla se repite (otros logotipos), otra. */
    const grupo = porModelo.get(prenda.sku) ?? [];
    let destino = grupo.find((x) => !x.renglones.some((r) => r.sku === renglon.sku));
    if (!destino) {
      destino = {
        modelo: prenda.sku,
        descripcion: prenda.descripcion,
        color: prenda.color,
        genero: prenda.genero || "NA",
        material: prenda.material,
        mangaBase: prenda.manga,
        lista,
        mc: false,
        renglones: [],
        costoCintas: 0,
      };
      grupo.push(destino);
      porModelo.set(prenda.sku, grupo);
    }
    destino.renglones.push(renglon);
  }
  const partidas = [...porModelo.values()].flat();
  for (const p of partidas)
    if (p.renglones.some((r) => Object.keys(r.elecciones).length > 0)) p.llevaBordado = true;
  return { partidas, avisos };
}
