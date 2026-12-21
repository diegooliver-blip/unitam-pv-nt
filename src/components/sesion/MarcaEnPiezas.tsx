/* LA MARCA EN SIETE PIEZAS · el reno y cada letra del logotipo real, una sobre
 * otra, cada una recortada a lo suyo (medido sobre el PNG; no se redibuja).
 * La comparten el telón de carga del acceso (`InicioDeSesion.tsx`) y la
 * pantalla de envío del pedido (`PantallaDeEnvio.tsx`). Los estilos `telon__*`
 * viven en `styles-sesion.css`. */

/** Dónde empieza y termina cada pieza del logotipo, en % de su ancho. */
const PIEZAS: readonly (readonly [number, number])[] = [
  [0, 18.1], // el reno
  [18.1, 33.65], // u
  [33.65, 49.06], // n
  [49.06, 56.36], // i
  [56.36, 64.84], // t
  [64.84, 76.11], // a
  [76.11, 100], // m
];

export function MarcaEnPiezas() {
  return (
    <div className="telon__marca">
      {PIEZAS.map(([de, a], i) => (
        <img
          key={de}
          src="/logo-unitam-ajustado.png"
          alt=""
          width={1061}
          height={247}
          draggable={false}
          className={i === 0 ? "telon__pieza telon__pieza--reno" : "telon__pieza"}
          style={{
            clipPath: `inset(-20% ${100 - a}% -20% ${de}%)`,
            ["--i" as string]: i,
          }}
        />
      ))}
    </div>
  );
}
