import { useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { POSICIONES, clavePosicion, maximoDe } from "@/lib/ajuste-logo";
import { BastidorClaro } from "@/components/erp/bordado/portal/BastidorClaro";

/* BANCO DE `BastidorClaro`, para probarlo en el navegador con el CSS real del
 * sitio mientras el enganche en `AjusteDelBordado.tsx` lo hace su dueño.
 *
 * Las medidas NO se escriben aquí: las posiciones y el máximo por talla salen
 * de `POSICIONES` / `maximoDe` (matriz de posiciones del ERP). Se eligen tres
 * del modelo PLAYERPROP porque cubren las tres formas del área: pecho (aro 13),
 * manga (aro 11) y pecho centro en centímetros libres. El logotipo es un
 * rectángulo dibujado: el arte de un cliente no entra al repo. */

const CLAVES = ["0801DZ", "08014C", "0801BX"];
const posiciones = CLAVES.map((c) => POSICIONES.find((p) => clavePosicion(p) === c)!).filter(
  Boolean,
);

function Banco({ src }: { src: string }) {
  const [pos, setPos] = useState(posiciones[0]!);
  const tallas = Object.keys(pos.medidas);
  const [talla, setTalla] = useState(tallas[0]!);
  const [ancho, setAncho] = useState(13);
  const alto = ancho / 3;
  const tallaVigente = pos.medidas[talla] ? talla : tallas[0]!;
  const maximo = maximoDe(pos, tallaVigente);
  return (
    <div className="grid max-w-[720px] gap-3">
      <div className="flex flex-wrap gap-2" data-testid="lugares">
        {posiciones.map((p) => (
          <button
            key={clavePosicion(p)}
            type="button"
            aria-pressed={p === pos}
            onClick={() => setPos(p)}
            className="min-h-11 rounded-xl border-2 border-border bg-card px-3 text-[12px] font-bold aria-pressed:border-azure"
          >
            {p.descripcion}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5" data-testid="tallas">
        {tallas.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={t === tallaVigente}
            onClick={() => setTalla(t)}
            className="min-h-11 min-w-12 rounded-xl border-2 border-border bg-card font-mono text-[13px] font-bold aria-pressed:border-azure"
          >
            {t}
          </button>
        ))}
      </div>
      <BastidorClaro
        posicion={clavePosicion(pos)}
        anchoCm={ancho}
        altoCm={alto}
        src={src}
        onEscalar={(f) => setAncho((a) => Math.max(1, a * f))}
        maximo={maximo}
        origen={{
          prenda: pos.tipoPrenda || null,
          talla: tallaVigente,
          posicion: pos.descripcion,
          /* PLAYERPROP sí está en la matriz: la medida es del catálogo. */
          medidaSinVerificar: false,
        }}
      />
    </div>
  );
}

let raiz: Root | null = null;
export function montar(o: { src: string }): void {
  for (const hijo of Array.from(document.body.children))
    (hijo as HTMLElement).style.display = "none";
  const caja = document.createElement("div");
  caja.style.cssText = "background:var(--background);padding:16px;min-height:100vh";
  document.body.appendChild(caja);
  raiz?.unmount();
  raiz = createRoot(caja);
  raiz.render(<Banco src={o.src} />);
}
