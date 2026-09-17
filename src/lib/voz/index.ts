/* La capa de voz de RENO.
 *
 * VOZ Y TEXTO SIMULTÁNEOS. Lo que RENO dice se lee; lo que se lee se puede oír.
 * No son dos productos: son dos vías por el mismo contenido, y el texto es
 * siempre la que manda. Perder la voz —micrófono negado, navegador sin
 * síntesis, sucursal ruidosa— no pierde ni un dato ni una función (R7).
 *
 *   escucha.ts    · entrada  · SpeechRecognition en el dispositivo
 *   narrador.ts   · salida   · speechSynthesis en el dispositivo, apagado por defecto
 *   narracion.ts  · qué dice · acuse, estado, petición con motivo
 *   propuesta.ts  · de lo dicho a la ficha, SIN tocar el pedido (R4)
 *
 * Cero audio al servidor. Si algún día entra un motor remoto, entra detrás de
 * estas mismas interfaces.
 */

export { useEscucha, hayEscucha, estadoDeError, type EstadoEscucha } from "./escucha";
export { useNarrador, vozEnEspanol, LLAVE_VOZ } from "./narrador";
export { narrar, noEntendi, enVoz, bloquesListos, type Narracion } from "./narracion";
export {
  proponer,
  limpiarTelefono,
  limpiarNombre,
  curvaDeTallas,
  type PropuestaDeVoz,
} from "./propuesta";
