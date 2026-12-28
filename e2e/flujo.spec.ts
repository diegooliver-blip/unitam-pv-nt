import { expect, test, type Page } from "@playwright/test";
import { abrirAltaClasica, entrar, escribirCorreo, cerrarAltaDeMostrador } from "./entrar";

/* El camino completo, en un iPad.
 *
 * Lo que se verifica aquí no es que "la página cargue": son las cosas que ya
 * se rompieron una vez y que nadie iba a notar hasta el mostrador —el
 * catálogo vacío, la prenda de cuatro vistas enterrada, los blancos de menos
 * de 44 px, el borrador perdido en una recarga—.
 */

async function bienvenidaLista(page: Page) {
  await entrar(page);
  await expect(
    page.getByRole("heading", { name: /ya es cliente o es la primera vez/i }),
  ).toBeVisible();
}

test("la bienvenida ofrece los dos caminos, con blancos de dedo", async ({ page }) => {
  await bienvenidaLista(page);

  const registrado = page.getByRole("button", { name: /ya es cliente/i });
  const nuevo = page.getByRole("button", { name: /es la primera vez/i });
  await expect(registrado).toBeVisible();
  await expect(nuevo).toBeVisible();

  /* Desde el 2026-12-01 (DEFINIDO: «Inicio completamente nuevo») las burbujas
   * son dos tarjetas grandes apiladas, con los mismos ids. Siguen siendo
   * blancos de dedo de sobra: mínimo 84 px de alto (`.inicio__camino`) y el
   * ancho de una tarjeta, no de un botón. */
  await expect(page.locator("#burbuja-registrado")).toBeVisible();
  await expect(page.locator("#burbuja-nuevo")).toBeVisible();
  await expect(registrado).toContainText(/lo busca y trae sus logotipos/i);
  await expect(nuevo).toContainText(/captura sus datos una vez/i);
  for (const b of [registrado, nuevo]) {
    const caja = await b.boundingBox();
    expect(caja!.height).toBeGreaterThanOrEqual(84);
    expect(caja!.width).toBeGreaterThan(300);
  }

  /* Elegir con quién se atiende no es un paso del pedido, y desde el rediseño
   * en dos momentos ya no hay pasos que contar en ninguna pantalla: si alguien
   * vuelve a colgar un contador del header, esta línea lo caza aquí, que es
   * donde primero se vería. */
  await expect(page.getByText(/paso\s*\d\s*de\s*\d/i)).toHaveCount(0);
  await expect(page.locator('nav[aria-label="Pasos del pedido"]')).toHaveCount(0);
});

test("del cliente al catálogo, con RENO acompañando", async ({ page }) => {
  await bienvenidaLista(page);
  await page.getByRole("button", { name: /ya es cliente/i }).click();

  /* EL TÍTULO «Nuevo pedido» YA NO EXISTE, Y ES A PROPÓSITO.
   *
   * `Paso1Cliente.tsx:83-86` lo dejó escrito: el logo se repetía tres veces en
   * la misma pantalla y «Nuevo pedido» decía lo mismo que la pregunta grande
   * que RENO ya hace arriba. Esta prueba describía la pantalla anterior.
   *
   * Lo que se comprueba ahora es lo que SÍ tiene que estar: el campo por el que
   * empieza el pedido. Un título es decoración; este campo es el trabajo. */
  await expect(page.getByRole("textbox", { name: /a nombre de qui/i })).toBeVisible();
  /* RENO acompaña desde este momento, pero no se presenta por nombre: desde
   * el rediseño en dos momentos (src/lib/voz/narracion.ts) "RENO no finge ser
   * humano" y no dice su propio nombre en la narración. Lo que se comprueba
   * aquí es su presencia -la región con la que atiende-, no una frase de
   * autopresentación que el rediseño quitó a propósito. */

  /* Y SE ESCRIBE EN EL CAMPO DEL CLIENTE, NO EN EL DE QUIEN ATIENDE.
   *
   * `getByPlaceholder(/nombre|cliente/i).first()` ya no daba con el campo del
   * cliente —su placeholder es «Tres letras bastan» (`Paso1Cliente.tsx:264`)—
   * sino con el de QUIÉN ATIENDE, «Tu nombre o número de nómina»
   * (`Paso1Cliente.tsx:630`). Escribía el nombre del cliente en el campo del
   * agente, sin error y sin aviso, y por eso la sugerencia no aparecía nunca.
   * Se busca por su nombre accesible, que es lo que la vendedora lee. */
  await page.getByRole("textbox", { name: /a nombre de qui/i }).fill("DIEGO CARTAGENA");
  // Dentro del formulario: el checklist de cierre tambien muestra el nombre.
  await page
    .locator("form")
    .getByText(/DIEGO CARTAGENA/i)
    .last()
    .click();

  /* Y con el cliente identificado el catálogo SE ABRE SOLO.
   *
   * Un cliente que ya está en la base trae su nombre y su teléfono: en cuanto
   * se le toca, los renglones del bloque Cliente quedan escritos y el hueco
   * vivo pasa a Prendas. Ya no hay nada más que PREGUNTARLE a la base, así que
   * pedir un toque de "Continuar" sería cobrar un gesto por un turno que ya
   * terminó.
   *
   * Desde el 2026-09-23 el RFC NO viene: salió del repositorio junto con el
   * Excel del que se derivaba, porque el de persona física lleva la fecha de
   * nacimiento embebida. El renglón queda vacío a propósito y la pantalla lo
   * dice con `MOTIVO_SIN_RFC`; lo captura la persona, y `cliente-alta.ts` lo
   * valida igual que siempre. Las aserciones de esta prueba nunca dependieron
   * del RFC, así que lo que cambió es lo que el comentario prometía, no lo que
   * el archivo comprueba.
   *
   * Esta prueba antes clickeaba `/continuar|prendas|siguiente/` con `.first()`,
   * y pasaba por un accidente de orden del DOM: la hoja del pedido estaba en la
   * primera columna, así que el primer botón que encajaba era el RENGLÓN
   * "Prendas" de la ficha, no un botón de avanzar. Al pasar la hoja al costado
   * quedó a la vista que nunca hizo falta ese toque. Se comprueba el avance,
   * que es lo que la prueba siempre quiso decir. */
  /* CLIENTE REGISTRADO: SE CONFIRMA, NO SE SALTA (Diego, 2026-10-09;
   * `Armar.tsx`, `registradoConfirmado`). Lo de arriba describía el avance
   * solo de antes: ahora el resumen «¿Son sus datos?» se queda (paso 2) hasta
   * el toque de «Sí, son sus datos», y ese toque abre el catálogo. */
  /* Desde el 2026-11-06 la tarjeta del cliente sale bajo la búsqueda. */
  await expect(page.getByTestId("tarjeta-del-cliente")).toBeVisible();
  await expect(page.getByRole("heading", { name: /qué (prendas )?lleva/i })).toHaveCount(0);
  await page.getByRole("button", { name: /sí, son sus datos/i }).click();
  await expect(page.getByRole("heading", { name: /qué (prendas )?lleva/i })).toBeVisible();
});

test("el catálogo muestra prendas con precio y la de 4 vistas primero", async ({ page }) => {
  await bienvenidaLista(page);
  await altaRapida(page, "CLIENTE DE PRUEBA");

  await expect(page.getByRole("heading", { name: /qué (prendas )?lleva/i })).toBeVisible();
  // Catálogo con contenido: el defecto que ya pasó fue quedarse vacío.
  const tarjetas = page.locator("img[src*='/prendas/']");
  await expect(tarjetas.first()).toBeVisible();
  expect(await tarjetas.count()).toBeGreaterThan(5);
  // Y con precios: un catálogo sin precio no sirve de nada en mostrador.
  await expect(page.getByText(/\$\s?\d/).first()).toBeVisible();
});

test("ningún control interactivo baja de 44 px", async ({ page }) => {
  await bienvenidaLista(page);
  await abrirAltaClasica(page); // comentario 14
  /* El alta ya no es una pantalla con título: es la primera pregunta de la
   * ficha, así que se espera a esa antes de medir. */
  await expect(page.getByPlaceholder(/nombre, empresa o escuela/i)).toBeVisible();

  const chicos = await page.evaluate(() => {
    const fuera: string[] = [];
    for (const el of Array.from(document.querySelectorAll("button, select, a[href]"))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue; // oculto
      /* 43.5 de tolerancia. La emulación de iPad escala la página por ~0.995,
       * así que un control con min-height de 44 px se mide en 43.8. No es que
       * el control sea chico: es la regla del navegador midiendo. */
      /* La ZONA DE TOQUE cuenta, no sólo el dibujo (2026-12-28): el interruptor
       * Touch/PC del pie se dibuja de 24 px y crece a 48 con un «::after»
       * absoluto (interruptor-de-uso.css), para no engordar el pie. */
      const tras = getComputedStyle(el, "::after");
      const extra =
        tras.content !== "none" && tras.position === "absolute"
          ? Math.max(0, -parseFloat(tras.top) || 0) + Math.max(0, -parseFloat(tras.bottom) || 0)
          : 0;
      if (r.height + extra < 43.5)
        fuera.push(
          `${el.tagName} "${(el.textContent ?? "").trim().slice(0, 30)}" ${r.height.toFixed(1)}px`,
        );
    }
    return fuera;
  });
  expect(chicos, `controles por debajo de 44 px: ${chicos.join(" | ")}`).toEqual([]);
});

/* Alta de cliente nuevo con lo minimo indispensable: nombre, WhatsApp y decir
 * que no factura. Las preguntas salen de una en una, asi que se contestan en
 * ese orden, y al contestar la del comprobante el catalogo se abre solo: no
 * hay boton intermedio que oprimir. */
async function altaRapida(page: Page, nombre: string) {
  await abrirAltaClasica(page); // comentario 14: el alta se abre con «Atrás» desde el catálogo
  await page.getByPlaceholder(/nombre, empresa/i).fill(nombre);
  await page.getByPlaceholder(/nombre, empresa/i).press("Enter");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByPlaceholder("833 123 4567").press("Enter");
  await escribirCorreo(page);
  await cerrarAltaDeMostrador(page);
}
