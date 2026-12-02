import { expect, test, type Page } from "@playwright/test";
import { garmentPhoto, installOnline, skipWelcome, trackErrors } from "./helpers";

/**
 * Studio de détourage — vérifications précises, en mode avion.
 * Photo de test : 600×800, fond beige, « vêtement » rouge de x=150→450, y=200→600 (25 % de l'image).
 */

const RECT = { x0: 150, y0: 200, x1: 450, y1: 600 };

async function openStudio(page: Page, start: "manual" | "auto" = "manual") {
  await installOnline(page);
  await skipWelcome(page);
  await page.context().setOffline(true); // ✈️
  await page.goto("/dressing/nouveau/");
  await page.getByTestId("input-file").setInputFiles({ name: "pull.jpg", mimeType: "image/jpeg", buffer: await garmentPhoto() });
  await page.getByRole("button", { name: "Détourer" }).click();
  await page.getByRole("button", { name: start === "manual" ? "Manuel : tracer le contour" : "Fond uni automatique, puis retouches" }).click();
}

/** Coordonnées de la page pour un point de l'image, d'après la vue courante (zoom + déplacement). */
async function toPage(page: Page, p: { x: number; y: number }) {
  const c = page.getByTestId("cutout-canvas");
  const box = (await c.boundingBox())!;
  const v = await c.evaluate((el: HTMLCanvasElement) => ({ s: Number(el.dataset.scale), ox: Number(el.dataset.ox), oy: Number(el.dataset.oy) }));
  return { x: box.x + v.ox + p.x * v.s, y: box.y + v.oy + p.y * v.s };
}

async function kept(page: Page): Promise<number> {
  const t = (await page.getByTestId("kept").textContent()) ?? "";
  return Number(t.match(/(\d+) %/)![1]);
}

/** Analyse le PNG détouré affiché dans le formulaire (taille, transparence des coins, opacité du centre). */
async function inspectCutout(page: Page) {
  const img = page.locator('img[alt="Photo du vêtement"]');
  await expect(img).toBeVisible();
  return img.evaluate(async (el: HTMLImageElement) => {
    const blob = await (await fetch(el.src)).blob();
    const bmp = await createImageBitmap(blob);
    const c = document.createElement("canvas");
    c.width = bmp.width;
    c.height = bmp.height;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(bmp, 0, 0);
    const a = (x: number, y: number) => ctx.getImageData(x, y, 1, 1).data;
    return {
      type: blob.type,
      w: bmp.width,
      h: bmp.height,
      corner: a(1, 1)[3],
      center: a(Math.floor(bmp.width / 2), Math.floor(bmp.height / 2)),
    };
  });
}

test("contour point par point, après zoom et déplacement : l'extérieur devient transparent (vrai PNG)", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = trackErrors(page);
  await openStudio(page);
  expect(await kept(page)).toBe(100);

  // Zoom ×1,5 puis déplacement : le tracé doit rester exactement aligné sur la photo.
  await page.getByRole("button", { name: "Zoomer", exact: true }).click();
  await page.getByRole("button", { name: "Déplacer" }).click();
  const canvasBox = (await page.getByTestId("cutout-canvas").boundingBox())!;
  const center = await toPage(page, { x: 300, y: 400 });
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(canvasBox.x + canvasBox.width / 2, canvasBox.y + canvasBox.height / 2, { steps: 5 });
  await page.mouse.up();

  await page.getByRole("button", { name: "Points" }).click();
  const corners = [
    { x: RECT.x0, y: RECT.y0 },
    { x: RECT.x1, y: RECT.y0 },
    { x: RECT.x1, y: RECT.y1 },
    { x: RECT.x0, y: RECT.y1 },
  ];
  for (const c of corners) {
    const p = await toPage(page, c);
    expect(p.x).toBeGreaterThan(canvasBox.x);
    expect(p.x).toBeLessThan(canvasBox.x + canvasBox.width);
    expect(p.y).toBeGreaterThan(canvasBox.y);
    expect(p.y).toBeLessThan(canvasBox.y + canvasBox.height);
    await page.mouse.click(p.x, p.y);
  }
  // Toucher le premier point ferme le contour.
  const first = await toPage(page, corners[0]);
  await page.mouse.click(first.x, first.y);
  await expect.poll(() => kept(page)).toBeGreaterThanOrEqual(24);
  expect(await kept(page)).toBeLessThanOrEqual(26);

  // Annuler / rétablir.
  await page.getByRole("button", { name: "Annuler l'action" }).click();
  await expect.poll(() => kept(page)).toBe(100);
  await page.getByRole("button", { name: "Rétablir l'action" }).click();
  await expect.poll(() => kept(page)).toBeLessThanOrEqual(26);

  await page.getByRole("button", { name: "Valider" }).click();
  await expect(page.getByText("Détouré", { exact: true })).toBeVisible();
  const png = await inspectCutout(page);
  expect(png.type).toBe("image/png");
  expect(png.corner).toBe(0); // coin du recadrage : transparent
  expect(png.center[3]).toBe(255); // vêtement : opaque
  expect(png.center[0]).toBeGreaterThan(150); // et bien rouge
  expect(png.w).toBeGreaterThan(300);
  expect(png.w).toBeLessThan(345); // recadré au vêtement (300 px + petite marge)
  expect(png.h).toBeGreaterThan(400);
  expect(png.h).toBeLessThan(445);

  expect(errors, errors.join("\n")).toEqual([]);
});

test("contour libre avec loupe, pincement à deux doigts, retirer, gomme, pinceau, fonds d'aperçu", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = trackErrors(page);
  await openStudio(page);
  const canvas = page.getByTestId("cutout-canvas");
  const loupe = page.getByTestId("loupe");

  // Pincer à deux doigts : le zoom augmente.
  const box = (await canvas.boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: cx - 30, y: cy, id: 1 }, { x: cx + 30, y: cy, id: 2 }] });
  for (let i = 1; i <= 6; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: cx - 30 - i * 10, y: cy, id: 1 }, { x: cx + 30 + i * 10, y: cy, id: 2 }] });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(page.getByTestId("kept")).toContainText("zoom 300 %"); // 60 px → 180 px entre les doigts = ×3
  expect(await kept(page)).toBe(100); // le pincement n'a rien effacé

  // Revenir à la vue entière, puis tracer un contour libre autour du vêtement (marge de 20 px).
  await page.getByRole("button", { name: "Ajuster à l'écran" }).click();
  const m = 20;
  const path = [
    { x: RECT.x0 - m, y: RECT.y0 - m },
    { x: RECT.x1 + m, y: RECT.y0 - m },
    { x: RECT.x1 + m, y: RECT.y1 + m },
    { x: RECT.x0 - m, y: RECT.y1 + m },
  ];
  const start = await toPage(page, path[0]);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (const p of [...path.slice(1), path[0]]) {
    const q = await toPage(page, p);
    await page.mouse.move(q.x, q.y, { steps: 12 });
    await expect(loupe).toBeVisible(); // la loupe suit le tracé
  }
  await page.mouse.up();
  await expect(loupe).toBeHidden();
  // (340 × 440) / (600 × 800) ≈ 31 %
  await expect.poll(() => kept(page)).toBeGreaterThanOrEqual(30);
  expect(await kept(page)).toBeLessThanOrEqual(32);

  // « Retirer l'intérieur » inverse l'effet du même contour.
  await page.getByRole("radio", { name: "Retirer l'intérieur" }).click();
  await expect.poll(() => kept(page)).toBeGreaterThanOrEqual(68);
  await page.getByRole("radio", { name: "Garder l'intérieur" }).click();
  await expect.poll(() => kept(page)).toBeLessThanOrEqual(32);

  // Gomme puis pinceau.
  const before = await kept(page);
  await page.getByRole("button", { name: "Gomme" }).click();
  const a = await toPage(page, { x: 200, y: 400 });
  const b = await toPage(page, { x: 400, y: 400 });
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 10 });
  await page.mouse.up();
  const erased = await kept(page);
  expect(erased).toBeLessThan(before);
  await page.getByRole("button", { name: "Pinceau" }).click();
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 10 });
  await page.mouse.up();
  expect(await kept(page)).toBeGreaterThan(erased);

  // Fonds d'aperçu.
  for (const name of ["Noir", "Blanc", "Gris", "Beige", "Transparent"]) {
    await page.getByRole("group", { name: "Fond d'aperçu" }).getByRole("button", { name }).click();
    await expect(page.getByRole("group", { name: "Fond d'aperçu" }).getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");
  }

  // Tout rétablir : la photo d'origine est intacte.
  await page.getByRole("button", { name: "Tout rétablir" }).click();
  await expect.poll(() => kept(page)).toBe(100);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("contour modifiable après fermeture : déplacer, ajouter et supprimer des points", async ({ page }) => {
  test.setTimeout(120_000);
  await openStudio(page);
  await page.getByRole("button", { name: "Points" }).click();
  for (const c of [
    { x: RECT.x0, y: RECT.y0 },
    { x: RECT.x1, y: RECT.y0 },
    { x: RECT.x1, y: RECT.y1 },
    { x: RECT.x0, y: RECT.y1 },
  ]) {
    const p = await toPage(page, c);
    await page.mouse.click(p.x, p.y);
  }
  await page.getByRole("button", { name: "Fermer le contour" }).click();
  await expect.poll(() => kept(page)).toBeLessThanOrEqual(26);

  // Glisser le coin bas-droit vers l'extérieur : la zone conservée grandit.
  const corner = await toPage(page, { x: RECT.x1, y: RECT.y1 });
  const out = await toPage(page, { x: 560, y: 760 });
  await page.mouse.move(corner.x, corner.y);
  await page.mouse.down();
  await page.mouse.move(out.x, out.y, { steps: 8 });
  await page.mouse.up();
  const grown = await kept(page);
  expect(grown).toBeGreaterThan(27);

  // Toucher le milieu du côté haut ajoute un point ; le supprimer ne change rien à la forme.
  const mid = await toPage(page, { x: 300, y: RECT.y0 });
  await page.mouse.click(mid.x, mid.y);
  await expect(page.getByRole("button", { name: "Supprimer le point" })).toBeVisible();
  await page.getByRole("button", { name: "Supprimer le point" }).click();
  await expect.poll(() => kept(page)).toBe(grown);

  // Le résultat s'enregistre dans la fiche, puis dans le dressing.
  await page.getByRole("button", { name: "Valider" }).click();
  await page.getByLabel("Nom").fill("Pull détouré à la main");
  await page.getByRole("button", { name: "Ajouter à mon dressing" }).click();
  await expect(page.getByTestId("item-name")).toHaveText("Pull détouré à la main");
});
