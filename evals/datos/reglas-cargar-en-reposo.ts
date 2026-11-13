/* Espejo de `src/lib/cargar-en-reposo.ts`: lo diferido de la portada se pide
 * UNA vez en reposo, nunca en el servidor, se puede cancelar y una falla de red
 * no revienta (la vuelve a pedir `React.lazy` al montarse). */
import { cargarEnReposo } from "@/lib/cargar-en-reposo";

let fallas = 0;
function comprobar(nombre: string, ok: boolean) {
  console.log(`${ok ? "ok   " : "FALLA"} ${nombre}`);
  if (!ok) fallas++;
}

type Ventana = Record<string, unknown>;
const g = globalThis as unknown as { window?: Ventana };

async function main() {
  /* En el servidor (sin `window`) no pide nada. */
  let pedidos = 0;
  const cargar = () => {
    pedidos++;
    return Promise.resolve();
  };
  const nada = cargarEnReposo(cargar);
  nada();
  comprobar("sin window no pide nada", pedidos === 0);

  /* Con requestIdleCallback: corre al quedar ociosa, y cancelar lo apaga. */
  const pendientes = new Map<number, () => void>();
  let sig = 1;
  g.window = {
    requestIdleCallback: (f: () => void) => {
      pendientes.set(sig, f);
      return sig++;
    },
    cancelIdleCallback: (id: number) => pendientes.delete(id),
  };
  cargarEnReposo(cargar);
  comprobar("no pide antes del reposo", pedidos === 0);
  for (const f of pendientes.values()) f();
  pendientes.clear();
  comprobar("pide una vez en reposo", pedidos === 1);
  const cancelar = cargarEnReposo(cargar);
  cancelar();
  for (const f of pendientes.values()) f();
  comprobar("cancelado no pide", pedidos === 1);

  /* Sin requestIdleCallback (Safari viejo): cae a un temporizador. */
  const timers: Array<() => void> = [];
  g.window = {
    setTimeout: (f: () => void) => timers.push(f),
    clearTimeout: () => {},
  };
  cargarEnReposo(cargar);
  timers.forEach((f) => f());
  comprobar("sin requestIdleCallback usa temporizador", pedidos === 2);

  /* Una falla de red no se escapa como promesa rechazada sin atender. */
  let suelta = false;
  const oir = () => {
    suelta = true;
  };
  process.on("unhandledRejection", oir);
  cargarEnReposo(() => Promise.reject(new Error("sin red")));
  timers.slice(1).forEach((f) => f());
  await new Promise((r) => setTimeout(r, 10));
  process.off("unhandledRejection", oir);
  comprobar("una falla de red no revienta", !suelta);

  delete g.window;
  console.log(fallas === 0 ? "\nTodo en orden.\n" : `\n${fallas} falla(s).\n`);
  process.exit(fallas === 0 ? 0 : 1);
}
void main();
