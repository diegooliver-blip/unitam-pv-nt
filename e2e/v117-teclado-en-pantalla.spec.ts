import { expect, test, type Page } from "@playwright/test";
import { abrirAltaClasica, clienteNuevo, elegirCamino, entrar } from "./entrar";

/* EL TECLADO EN PANTALLA (Diego, 2026-12-16: «un teclado digital siempre que le
 * den click a un buscador o alguna sección que requiera escribir algo»).
 *
 * La pantalla touch de mostrador (Windows en modo escritorio) no saca teclado
 * al tocar un campo; la aplicación trae el suyo (`TecladoEnPantalla.tsx`). En
 * `auto` sólo aparece con dedo o pluma en un equipo sin teclado propio; aquí
 * se fuerza con el interruptor `unitam:teclado = siempre` para probarlo con el
 * mouse de la prueba. */

const teclado = (page: Page) => page.getByTestId("teclado-en-pantalla");
const tecla = (page: Page, x: string) => teclado(page).getByTestId(`tecla-${x}`);
const buscador = (page: Page) => page.getByPlaceholder(/Buscar: playera, polo/i);

async function conTecladoSiempre(page: Page): Promise<void> {
  await page.addInitScript(() => {
    try {
      localStorage.setItem("unitam:teclado", "siempre");
    } catch {
      /* sin storage: la prueba fallará diciendo que no hay teclado */
    }
  });
}

async function teclear(page: Page, texto: string): Promise<void> {
  for (const c of texto) await tecla(page, c === " " ? "espacio" : c).click();
}

test("sin el interruptor, con mouse el teclado no aparece", async ({ page }) => {
  await clienteNuevo(page);
  await buscador(page).click();
  await expect(buscador(page)).toBeFocused();
  await page.waitForTimeout(400);
  await expect(teclado(page)).toHaveCount(0);
});

test("con «nunca» no aparece ni forzando el foco", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("unitam:teclado", "nunca"));
  await clienteNuevo(page);
  await buscador(page).click();
  await page.waitForTimeout(400);
  await expect(teclado(page)).toHaveCount(0);
});

test("escribe en el buscador sin quitarle el foco ni taparlo", async ({ page }) => {
  await conTecladoSiempre(page);
  await clienteNuevo(page);
  const campo = buscador(page);
  await campo.click();
  await campo.fill("");
  await expect(teclado(page)).toBeVisible();
  await expect(teclado(page)).toHaveAttribute("role", "group");
  await expect(teclado(page)).toHaveAttribute("data-distribucion", "texto");

  /* Letras: llegan al campo (React las ve) y el foco no se mueve. */
  await teclear(page, "polo");
  await expect(campo).toHaveValue(/^polo$/i);
  await expect(campo).toBeFocused();

  /* Mayúscula una vez: sólo la siguiente letra. */
  await tecla(page, "mayus").click();
  await expect(teclado(page)).toHaveAttribute("data-mayus", "una");
  await teclear(page, "sa");
  await expect(teclado(page)).toHaveAttribute("data-mayus", "no");
  expect(await campo.inputValue()).toMatch(/^poloSa$|^POLOSA$/);

  /* Borrar, espacio, acento y ñ. */
  await tecla(page, "borrar").click();
  await tecla(page, "borrar").click();
  await expect(campo).toHaveValue(/^polo$/i);
  await tecla(page, "espacio").click();
  await tecla(page, "acento").click();
  await teclear(page, "añ");
  await expect(campo).toHaveValue(/^polo áñ$/i);

  /* Respeta el cursor: escribe donde está, no al final. */
  await campo.evaluate((el: HTMLInputElement) => el.setSelectionRange(0, 4));
  await teclear(page, "x");
  await expect(campo).toHaveValue(/^x áñ$/i);

  /* Símbolos comunes. */
  await campo.evaluate((el: HTMLInputElement) =>
    el.setSelectionRange(el.value.length, el.value.length),
  );
  await teclear(page, "@.-_/");
  await tecla(page, "simbolos").click();
  await expect(teclado(page)).toHaveAttribute("data-capa", "simbolos");
  await tecla(page, "#").click();
  await tecla(page, "simbolos").click();
  await expect(campo).toHaveValue(/@\.-_\/#$/);

  /* Teclas grandes (56 px a 1920×1080) y el campo a la vista. */
  const alto = page.viewportSize()?.height ?? 0;
  const cajaTecla = (await tecla(page, "a").boundingBox())!;
  if (alto >= 1080) expect(cajaTecla.height).toBeGreaterThanOrEqual(56);
  const cajaCampo = (await campo.boundingBox())!;
  const cajaTeclado = (await teclado(page).boundingBox())!;
  const libre =
    cajaCampo.y + cajaCampo.height <= cajaTeclado.y ||
    cajaCampo.y >= cajaTeclado.y + cajaTeclado.height;
  expect(libre, "el campo enfocado no queda bajo el teclado").toBe(true);

  /* «Cerrar» lo quita sin soltar el campo; tocarlo otra vez lo regresa. */
  await tecla(page, "cerrar").click();
  await expect(teclado(page)).toHaveCount(0);
  await expect(campo).toBeFocused();
  await campo.click();
  await expect(teclado(page)).toBeVisible();

  /* Escape sólo cierra el teclado. */
  await page.keyboard.press("Escape");
  await expect(teclado(page)).toHaveCount(0);
  await expect(campo).toBeVisible();
});

test("el alta: Enter avanza, el WhatsApp sale con el numérico y sigue abierto", async ({
  page,
}) => {
  await conTecladoSiempre(page);
  await entrar(page);
  await abrirAltaClasica(page); // comentario 14: el alta se abre con «Atrás» desde el catálogo
  const nombre = page.getByPlaceholder(/nombre, empresa/i);
  await nombre.click();
  await expect(teclado(page)).toBeVisible();
  await expect(teclado(page)).toHaveAttribute("data-distribucion", "texto");
  /* El nombre avanza solo tras 1.4 s sin teclear: se escribe de corrido. */
  await teclear(page, "ana ruiz");
  await tecla(page, "enter").click();

  const tel = page.getByPlaceholder("833 123 4567");
  await expect(tel).toBeVisible();
  await tel.click();
  await expect(teclado(page)).toHaveAttribute("data-distribucion", "numerico");
  await teclear(page, "833");
  expect((await tel.inputValue()).replace(/\D/g, "")).toBe("833");
  await tecla(page, "borrar").click();
  expect((await tel.inputValue()).replace(/\D/g, "")).toBe("83");
  await expect(tel).toBeFocused();

  /* C44 (2026-12-21): al décimo dígito el teléfono SE QUEDA; el Enter del
   * teclado avanza al correo y el teclado sigue. */
  await teclear(page, "31234567");
  await expect(tel).toBeVisible();
  await tecla(page, "enter").click();
  const correo = page.getByPlaceholder("correo@delcliente.com");
  await expect(correo).toBeVisible();
  await correo.click();
  await expect(teclado(page)).toHaveAttribute("data-distribucion", "texto");
  await teclear(page, "ana@x.mx");
  await expect(correo).toHaveValue(/^ana@x\.mx$/i);
});
