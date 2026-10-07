/* Prueba contra el bridge REAL del ERP (no e2e): «Comprar otra vez» de una
 * compra del cliente. Corre:
 *   npx tsx scripts/probar-comprar-otra-vez.ts [CLIENTE] [BRIDGE]
 * Por omisión DIEGOCARTAGENA contra http://127.0.0.1:8787. Sólo lee. */
import { comprarOtraVez, modelosFueraDelCatalogo } from "@/lib/comprar-otra-vez";
import { ArticuloDelErp, PedidoDelErp } from "@/lib/erp/contrato-bridge";

const cliente = process.argv[2] ?? "DIEGOCARTAGENA";
const base = process.argv[3] ?? "http://127.0.0.1:8787";
const leer = async (ruta: string) => {
  const r = await fetch(`${base}${ruta}`);
  if (!r.ok) throw new Error(`${ruta}: ${r.status} ${await r.text()}`);
  return ((await r.json()) as { datos: unknown }).datos;
};

const compras = (await leer(`/erp/cliente/${cliente}/pedidos?n=5`)) as {
  serie: string;
  folio: string;
}[];
for (const c of compras) {
  const pedido = PedidoDelErp.parse(
    await leer(`/erp/pedido/${encodeURIComponent(c.serie)}/${c.folio}`),
  );
  const articulos = new Map<string, ArticuloDelErp | null>();
  for (const m of modelosFueraDelCatalogo(pedido))
    articulos.set(m, ArticuloDelErp.parse(await leer(`/erp/articulo/${m}?fresco=1`)));
  const { partidas, avisos } = comprarOtraVez(pedido, "MENUDEO", articulos);
  console.log(`\n${c.serie}${Number(c.folio)} · ${partidas.length} partida(s)`);
  for (const p of partidas)
    for (const r of p.renglones) {
      console.log(`  + ${p.modelo} talla ${r.talla} × ${r.cantidad} a $${r.precio} (${p.lista})`);
      for (const [pos, e] of Object.entries(r.elecciones))
        console.log(
          `      ${pos} ${e.modo} ${e.modo === "texto" ? `«${e.texto.texto}» letra ${e.texto.tipoLetra} color ${e.texto.hiloClave}` : `${e.logo} ${e.tipo} ${e.tamano}`} generado=${e.generado}`,
        );
    }
  for (const a of avisos)
    console.log(`  ${a.nivel === "info" ? "i" : "!"} ${a.renglon}: ${a.motivo}`);
}
