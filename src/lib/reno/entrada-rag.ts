import { z } from "zod";

/* La forma con que la tablet le manda a RENO sus alarmas vivas (v45). La
 * validan `pensar` (cerebro.ts) y `preguntarAReno` con el mismo esquema y los
 * mismos topes: 40 alarmas, textos cortos, destino del modelo único. */
export const AlarmaParaRenoEsquema = z.object({
  id: z.string().max(200),
  severidad: z.enum(["bloquea", "importante", "aviso"]),
  queEstaPasando: z.string().max(400),
  tip: z.string().max(400),
  destino: z.object({
    pantalla: z.enum(["cliente", "prendas", "carrito", "estudio", "cierre", "aqui"]),
    partidaId: z.string().max(80).optional(),
    sku: z.string().max(40).optional(),
    clave: z.string().max(40).optional(),
    seccion: z.enum(["pedido", "firma", "levantar"]).optional(),
    control: z.string().max(120).optional(),
  }),
  origen: z.object({ regla: z.string().max(200), cita: z.string().max(300) }).optional(),
});

export const AlarmasParaReno = z.array(AlarmaParaRenoEsquema).max(40);
