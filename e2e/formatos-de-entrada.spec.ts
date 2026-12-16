import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { cruzarElMarcado, logotipoListo, sembrarSesion } from "./entrar";
import sharp from "sharp";

test.beforeEach(({ page }) => cruzarElMarcado(page));

/* TODO FORMATO ENTRA POR LA MISMA PUERTA · `src/lib/entrada-de-imagen.ts`.
 *
 * El mismo logotipo de prueba (480 × 360, 4:3) en cada formato que un cliente
 * de verdad manda, subido por las dos puertas que existen:
 *
 *   (a) el campo de archivo de /logotipo, y
 *   (b) el celular (/subir/$sesion) → la tablet, por el relevo del QR.
 *
 * En los dos casos lo que se afirma es lo mismo: el resultado automático
 * aparece, y el arte que llegó está DERECHO (4:3 apaisado). El caso que lo
 * justifica es `logo-exif-6.jpg`: sus píxeles están guardados de pie y solo la
 * etiqueta EXIF dice que se ve acostado. Si alguien ignora la etiqueta, sale
 * 3:4 y esta prueba lo dice.
 *
 * Los archivos salen de `node scripts/generar-formatos-de-entrada.mjs`. */

const DIR = join("e2e", "fixtures", "formatos");

/** `alfa`: si el archivo trae fondo transparente (la esquina del logotipo lo
 *  es). JPG y BMP no pueden: se generan aplanados sobre blanco. */
const FORMATOS: { archivo: string; alfa: boolean }[] = [
  { archivo: "logo.png", alfa: true },
  { archivo: "logo.jpg", alfa: false },
  { archivo: "logo-exif-6.jpg", alfa: false },
  { archivo: "logo.webp", alfa: true },
  { archivo: "logo.gif", alfa: true },
  { archivo: "logo.avif", alfa: true },
  { archivo: "logo.tiff", alfa: true },
  { archivo: "logo.bmp", alfa: false },
  { archivo: "logo.svg", alfa: true },
  { archivo: "logo.pdf", alfa: true },
  { archivo: "logo.heic", alfa: true },
];

/* Cada caso corre el pipeline completo; los 45 s por omisión no alcanzan. Y
 * los casos no comparten estado, así que se reparten entre los workers. */
test.describe.configure({ mode: "parallel" });
test.beforeEach(() => {
  test.slow();
});

function saltarSiFalta(archivo: string) {
  test.skip(
    !existsSync(join(DIR, archivo)),
    `${archivo} no está: para HEIC hace falta \`uv\` + pillow-heif al correr ` +
      "scripts/generar-formatos-de-entrada.mjs (sharp no escribe HEVC).",
  );
}

/** El QR ya pintado es la señal de que React escucha en /logotipo. */
async function lista(page: Page) {
  await expect(page.getByRole("img", { name: /código para subir el logotipo/i })).toBeVisible();
}

/** El arte que llegó: derecho, con la proporción del original (4:3), y con la
 *  transparencia intacta si el archivo la traía. */
async function esperarArteDerecho(page: Page, alfa?: boolean) {
  const img = page.getByRole("img", { name: "Logotipo recibido" });
  await expect(img).toBeVisible({ timeout: 60_000 });
  await expect
    .poll(
      async () =>
        img.evaluate((el: HTMLImageElement) =>
          el.naturalHeight ? el.naturalWidth / el.naturalHeight : 0,
        ),
      { timeout: 15_000 },
    )
    .toBeCloseTo(480 / 360, 1);
  if (alfa === undefined) return;
  const esquina = await img.evaluate((el: HTMLImageElement) => {
    const c = document.createElement("canvas");
    c.width = el.naturalWidth;
    c.height = el.naturalHeight;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(el, 0, 0);
    return ctx.getImageData(2, c.height - 3, 1, 1).data[3];
  });
  if (alfa) expect(esquina, "la esquina tenía que llegar transparente").toBeLessThan(16);
  else expect(esquina, "un JPG/BMP llega opaco").toBe(255);
}

async function esperarResultado(page: Page) {
  await expect(logotipoListo(page)).toBeVisible({ timeout: 90_000 });
}

test.describe("(a) /logotipo · el campo de archivo", () => {
  for (const f of FORMATOS) {
    test(`${f.archivo} llega derecho y sale el resultado automático`, async ({ page }) => {
      saltarSiFalta(f.archivo);
      await page.goto("/logotipo");
      await lista(page);
      await page.setInputFiles('input[type="file"]', join(DIR, f.archivo));
      await expect(page.getByTestId("no-se-pudo-leer")).toHaveCount(0);
      await esperarArteDerecho(page, f.alfa);
      await esperarResultado(page);
      if (f.archivo.endsWith(".pdf")) {
        await expect(page.getByTestId("avisos-de-entrada")).toContainText("primera página del PDF");
      }
    });
  }

  test("un archivo dañado se dice, con el motivo, y no deja la pantalla quieta", async ({
    page,
  }) => {
    await page.goto("/logotipo");
    await lista(page);
    await page.setInputFiles('input[type="file"]', join(DIR, "logo-danado.png"));
    const aviso = page.getByTestId("no-se-pudo-leer");
    await expect(aviso).toBeVisible({ timeout: 20_000 });
    await expect(aviso).toContainText(/dañado/);
    await expect(page.getByRole("img", { name: "Logotipo recibido" })).toHaveCount(0);
  });

  test("un archivo de más de 25 MB se rechaza diciendo cuánto pesa", async ({ page }) => {
    await page.goto("/logotipo");
    await lista(page);
    const png = readFileSync(join(DIR, "logo.png"));
    const pesado = Buffer.concat([png, Buffer.alloc(26 * 1024 * 1024 - png.length)]);
    await page.setInputFiles('input[type="file"]', {
      name: "enorme.png",
      mimeType: "image/png",
      buffer: pesado,
    });
    const aviso = page.getByTestId("no-se-pudo-leer");
    await expect(aviso).toBeVisible({ timeout: 20_000 });
    await expect(aviso).toContainText(/26 MB/);
    await expect(aviso).toContainText(/25 MB/);
  });
});

/** Abre /logotipo como la tablet y devuelve la sesión que codifica su QR. */
async function tabletEsperando(page: Page): Promise<string> {
  /* El relevo del QR sólo sirve a una tablet con sesión (seguridad,
   * 2026-12-14): sin ella el sondeo contesta NO_AUTENTICADO y el logotipo no
   * aparece. La tablet de la prueba trae la sesión de pruebas, como en mostrador. */
  await sembrarSesion(page);
  await page.goto("/logotipo");
  const qr = page.getByRole("img", { name: /código para subir el logotipo/i });
  await expect(qr).toBeVisible();
  const alt = (await qr.getAttribute("alt")) ?? "";
  const sesion = /\/subir\/([A-Za-z0-9_-]+)/.exec(alt)?.[1];
  expect(sesion, `el QR no trae una sesión: «${alt}»`).toBeTruthy();
  return sesion!;
}

async function subirDesdeElCelular(
  celular: Page,
  sesion: string,
  archivo: string | { name: string; mimeType: string; buffer: Buffer },
) {
  await celular.goto(`/subir/${sesion}`);
  await expect(celular.getByRole("heading", { name: /sube tu logotipo/i })).toBeVisible();
  await celular.locator("input[type=file]").setInputFiles(archivo);
  /* «¿Cómo usamos esta imagen?» (Diego, 2026-11-06): antes de subir el celular
   * pregunta, sin opción marcada, y sin respuesta no sube nada. Aquí se prueba
   * que el archivo llega DERECHO y con su transparencia: «Así como la subí». */
  const enviado = celular.getByRole("heading", {
    name: /lo enviamos a la tablet|ya llegó a la tablet|enviamos (tu logotipo|\d+ logotipos) a la tablet/i,
  });
  const ventanita = celular.getByRole("dialog", { name: /cómo usamos esta imagen/i });
  await expect(ventanita.or(enviado).first()).toBeVisible({ timeout: 60_000 });
  if (await ventanita.isVisible()) {
    await ventanita.getByRole("button", { name: /como la subí/i }).click();
    await expect(ventanita).toBeHidden();
  }
  await expect(enviado).toBeVisible({ timeout: 60_000 });
}

test.describe("(b) el celular → la tablet, por el relevo del QR", () => {
  for (const f of FORMATOS) {
    test(`${f.archivo} viaja y la tablet lo trabaja igual`, async ({ page, context }) => {
      saltarSiFalta(f.archivo);
      const sesion = await tabletEsperando(page);
      const celular = await context.newPage();
      await subirDesdeElCelular(celular, sesion, join(DIR, f.archivo));
      await celular.close();
      await esperarArteDerecho(page, f.alfa);
      await esperarResultado(page);
    });
  }

  test("una foto que no cabe en los 4 MB del relevo se reduce en el celular y llega", async ({
    page,
    context,
  }) => {
    /* Ruido puro a 3000 × 2250: el peor caso para cualquier compresor. En PNG
     * pasa de 15 MB; el celular tiene que bajarlo solo (JPEG, y reducir) hasta
     * que el servidor lo acepte, sin pedirle nada al cliente. */
    const ancho = 3000;
    const alto = 2250;
    const ruido = Buffer.alloc(ancho * alto * 3);
    for (let i = 0; i < ruido.length; i++) ruido[i] = Math.imul(i + 1, 2654435761) >>> 24;
    const foto = await sharp(ruido, { raw: { width: ancho, height: alto, channels: 3 } })
      .jpeg({ quality: 95 })
      .toBuffer();
    const sesion = await tabletEsperando(page);
    const celular = await context.newPage();
    await subirDesdeElCelular(celular, sesion, {
      name: "foto-pesada.jpg",
      mimeType: "image/jpeg",
      buffer: foto,
    });
    await celular.close();
    await esperarArteDerecho(page);
  });
});
