/* LA FICHA VIVA · las piezas de captura.
 *
 * No hay pantallas aquí: estas son las primitivas con las que se arman. El
 * documento (FichaDelPedido) y sus renglones, la pregunta viva y sus cuatro
 * formas de contestarla —chips, cantidad, texto, propuesta de voz—, y el aviso
 * que corrige. Lo que decide QUÉ se pregunta vive en src/lib/momentos.ts.
 */

export { FichaDelPedido } from "@/components/ficha/FichaDelPedido";
export { RenglonFicha, MarcaDeEstado, REJILLA_RENGLON } from "@/components/ficha/RenglonFicha";
export { HuecoVivo } from "@/components/ficha/HuecoVivo";
export { ChipsOpcion, type OpcionChip } from "@/components/ficha/ChipsOpcion";
export { PasoCantidad, type AtajoCantidad } from "@/components/ficha/PasoCantidad";
export { CampoTexto } from "@/components/ficha/CampoTexto";
export { TecladoNumerico } from "@/components/ficha/TecladoNumerico";
export { Propuesta, type CampoPropuesto } from "@/components/ficha/Propuesta";
export { Aviso, type TonoAviso } from "@/components/ficha/Aviso";
