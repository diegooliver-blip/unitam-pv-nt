/* LA MUESTRA DE HILO de la ficha técnica: un círculo con el color del hilo
 * (dato de producto, se pinta tal cual) y encima una textura de hebra hecha
 * sólo con CSS y tokens (`.hl-hebra` en hilos.css). Sin RGB en el catálogo, el
 * círculo queda vacío y lo dice: no se rellena con un color inventado. */
export function Hebra({ rgb }: { rgb: string }) {
  return (
    <span
      className={`hl-hebra${rgb ? "" : " hl-hebra--sin"}`}
      aria-hidden="true"
      title={rgb ? undefined : "El catálogo no trae el color de este hilo"}
      style={rgb ? { backgroundColor: rgb } : undefined}
    />
  );
}
