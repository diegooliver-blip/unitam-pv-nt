import { expect, test, type Page } from "@playwright/test";
import { entrar } from "./entrar";

/* TEMPORAL · diagnóstico. Borrar. */

async function hastaElPaso3(page: Page) {
  await entrar(page);
  await expect(async () => {
    await page.getByRole("button", { name: /es la primera vez/i }).click();
    await expect(page.getByRole("button", { name: /es la primera vez/i })).toHaveCount(0, {
      timeout: 2000,
    });
  }).toPass({ timeout: 20000 });
  await page.getByPlaceholder(/nombre, empresa/i).fill("CLIENTE DE PRUEBA");
  await page.getByPlaceholder("833 123 4567").fill("8331234567");
  await page.getByRole("button", { name: /venta de mostrador/i }).click();
  await page.locator("img[src*='/prendas/']").first().click();
  await page
    .getByLabel(/Cantidad exacta talla/i)
    .first()
    .fill("1");
  await page.getByRole("button", { name: "Al carrito" }).click();
  await expect(page.getByRole("heading", { name: /personaliza el bordado/i })).toBeVisible();
  await page.getByTestId("parte-Pecho-izquierdo").click();
  await expect(page.getByTestId("de-donde-sale")).toBeVisible();
}

async function subirArte(page: Page) {
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 300;
    c.height = 100;
    const x = c.getContext("2d")!;
    x.fillStyle = "rgb(196,30,42)";
    x.fillRect(0, 0, 100, 100);
    x.fillStyle = "rgb(28,58,122)";
    x.fillRect(100, 0, 100, 100);
    x.fillStyle = "rgb(246,200,42)";
    x.fillRect(200, 0, 100, 100);
    return c.toDataURL("image/png");
  });
  await page.setInputFiles('[data-testid="de-donde-sale"] input[type="file"]', {
    name: "arte.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1]!, "base64"),
  });
}

async function geometria(page: Page, testid: string) {
  return page.evaluate((id) => {
    const el = document.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
    if (!el) return { existe: false };
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const top = document.elementFromPoint(cx, cy) as HTMLElement | null;
    const aside = document.querySelector("aside.entra-escena") as HTMLElement | null;
    const ar = aside?.getBoundingClientRect();
    const header = document.querySelector("header.sticky") as HTMLElement | null;
    const hr = header?.getBoundingClientRect();
    return {
      existe: true,
      rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      enElPunto: top ? `${top.tagName}.${top.className}`.slice(0, 160) : null,
      loContiene: top ? el.contains(top) || top.contains(el) : false,
      aside: ar ? { x: Math.round(ar.x), y: Math.round(ar.y), w: Math.round(ar.width), h: Math.round(ar.height), z: aside ? getComputedStyle(aside).zIndex : null, pos: aside ? getComputedStyle(aside).position : null } : null,
      header: hr ? { y: Math.round(hr.y), h: Math.round(hr.height) } : null,
      viewport: { w: window.innerWidth, h: window.innerHeight },
      scrollY: Math.round(window.scrollY),
      docH: document.documentElement.scrollHeight,
    };
  }, testid);
}

test("diag: lugar-Pecho-derecho", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  await expect(page.getByTestId("hilos-detectados").locator("li").first()).toBeVisible();
  await page.getByTestId("ir-a-ajustar-hilos").click();
  await expect(page.getByTestId("previa-del-aro")).toBeVisible();

  console.log("ANTES DE SCROLL", JSON.stringify(await geometria(page, "lugar-Pecho-derecho")));
  await page.getByTestId("lugar-Pecho-derecho").scrollIntoViewIfNeeded();
  console.log("TRAS SCROLL", JSON.stringify(await geometria(page, "lugar-Pecho-derecho")));
  await page.waitForTimeout(1500);
  console.log("TRAS ESPERA", JSON.stringify(await geometria(page, "lugar-Pecho-derecho")));

  // Click forzado por DOM: ¿la lógica funciona si el clic entra?
  await page.getByTestId("lugar-Pecho-derecho").dispatchEvent("click");
  await page.waitForTimeout(800);
  const donde = await page.getByTestId("pestana-donde").getAttribute("aria-current");
  const hilos = await page.getByTestId("pestana-hilos").getAttribute("aria-current");
  console.log("TRAS CLIC DOM · pestana-donde:", donde, "· pestana-hilos:", hilos);
});

test("diag: compilador AJUSTAR LOGOTIPO", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  await expect(page.getByTestId("hilos-detectados").locator("li").first()).toBeVisible();
  await page.getByTestId("ir-a-ajustar-hilos").click();
  await expect(page.getByTestId("previa-del-aro")).toBeVisible();
  await page.getByTestId("retocar-arte").click();
  const compilador = page.getByTestId("compilador-en-linea");
  await compilador.getByPlaceholder(/Mantenimiento/i).fill("PRUEBA");
  console.log("COMPILADOR", JSON.stringify(await geometria(page, "compilador-en-linea")));
  const b = compilador.getByRole("button", { name: /^AJUSTAR LOGOTIPO$/ });
  await b.scrollIntoViewIfNeeded();
  const caja = await b.boundingBox();
  const info = await page.evaluate(
    ({ x, y }) => {
      const top = document.elementFromPoint(x, y) as HTMLElement | null;
      const aside = document.querySelector("aside.entra-escena") as HTMLElement | null;
      const ar = aside?.getBoundingClientRect();
      return {
        enElPunto: top ? `${top.tagName}.${String(top.className)}`.slice(0, 200) : null,
        aside: ar ? { x: Math.round(ar.x), y: Math.round(ar.y), w: Math.round(ar.width), h: Math.round(ar.height), pos: getComputedStyle(aside!).position, z: getComputedStyle(aside!).zIndex } : null,
        viewport: { w: window.innerWidth, h: window.innerHeight },
        scrollY: Math.round(window.scrollY),
      };
    },
    { x: caja!.x + caja!.width / 2, y: caja!.y + caja!.height / 2 },
  );
  console.log("BOTON", JSON.stringify(caja), JSON.stringify(info));
});

test("diag: cadena de cajas", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  await expect(page.getByTestId("hilos-detectados").locator("li").first()).toBeVisible();
  await page.getByTestId("ir-a-ajustar-hilos").click();
  await expect(page.getByTestId("previa-del-aro")).toBeVisible();

  const info = await page.evaluate(() => {
    const salida: string[] = [];
    const panel = document.querySelector('[data-testid="hilos-pantalla-completa"]') as HTMLElement;
    let n: HTMLElement | null = panel;
    while (n && n !== document.body) {
      const r = n.getBoundingClientRect();
      const cs = getComputedStyle(n);
      salida.push(
        `${n.tagName}.${String(n.className).slice(0, 90)} | x=${Math.round(r.x)} w=${Math.round(r.width)} | pos=${cs.position} z=${cs.zIndex} ov=${cs.overflow}`,
      );
      n = n.parentElement;
    }
    const asides = Array.from(document.querySelectorAll("aside")).map((a) => {
      const r = a.getBoundingClientRect();
      return `aside.${String(a.className).slice(0, 60)} x=${Math.round(r.x)} w=${Math.round(r.width)} y=${Math.round(r.y)} h=${Math.round(r.height)} pos=${getComputedStyle(a).position} z=${getComputedStyle(a).zIndex}`;
    });
    const h3 = Array.from(document.querySelectorAll("aside h3")).map((h) => {
      const r = h.getBoundingClientRect();
      return `h3 "${h.textContent}" x=${Math.round(r.x)} w=${Math.round(r.width)} y=${Math.round(r.y)}`;
    });
    return { cadena: salida, asides, h3 };
  });
  console.log("CADENA\n" + info.cadena.join("\n"));
  console.log("ASIDES\n" + info.asides.join("\n"));
  console.log("H3\n" + info.h3.join("\n"));
});

test("diag: donde vive el boton del lugar", async ({ page }) => {
  await hastaElPaso3(page);
  await subirArte(page);
  await expect(page.getByTestId("hilos-detectados").locator("li").first()).toBeVisible();
  await page.getByTestId("ir-a-ajustar-hilos").click();
  await expect(page.getByTestId("previa-del-aro")).toBeVisible();
  await page.waitForTimeout(2000);

  const info = await page.evaluate(() => {
    const todos = Array.from(document.querySelectorAll('[data-testid^="lugar-"]'));
    const b = document.querySelector('[data-testid="lugar-Pecho-derecho"]') as HTMLElement;
    const panel = document.querySelector('[data-testid="hilos-pantalla-completa"]') as HTMLElement;
    const cadena: string[] = [];
    let n: HTMLElement | null = b;
    while (n && n !== document.body) {
      const r = n.getBoundingClientRect();
      const cs = getComputedStyle(n);
      cadena.push(`${n.tagName}#${n.dataset["testid"] ?? ""}.${String(n.className).slice(0, 70)} x=${Math.round(r.x)} w=${Math.round(r.width)} y=${Math.round(r.y)} pos=${cs.position} z=${cs.zIndex} tr=${cs.transform}`);
      n = n.parentElement;
    }
    const pr = panel.getBoundingClientRect();
    return {
      cuantos: todos.length,
      dentroDelPanel: panel.contains(b),
      panel: { x: Math.round(pr.x), w: Math.round(pr.width), y: Math.round(pr.y), h: Math.round(pr.height) },
      cadena,
    };
  });
  console.log(JSON.stringify(info, null, 1));
});
