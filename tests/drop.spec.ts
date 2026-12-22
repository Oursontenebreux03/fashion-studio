import { expect, test, type Page } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import sharp from "sharp";
import { garmentPhoto, installOnline, skipWelcome, trackErrors } from "./helpers";

/**
 * Glisser-déposer depuis une autre application, en mode avion.
 * Chrome ne lit pas le HEIC de l'iPhone : un WebP transparent joue ici le rôle du sujet détouré
 * (le décodage HEIC par Safari a été vérifié sur un vrai iPhone).
 */

/** « Sujet détouré » : ellipse rouge à bords doux sur fond transparent, 600×800. */
async function liftedGarment(format: "webp" | "png" = "webp"): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><ellipse cx="300" cy="400" rx="200" ry="300" fill="#c0342b"/></svg>`;
  const img = sharp(Buffer.from(svg));
  return format === "webp" ? img.webp({ quality: 90 }).toBuffer() : img.png().toBuffer();
}

/** Vrai dépôt système (évènements émis par le navigateur, pas par la page). */
async function dropFiles(page: Page, files: Array<{ name: string; data: Buffer }>) {
  const paths: string[] = [];
  for (const f of files) {
    const p = test.info().outputPath(f.name);
    await writeFile(p, f.data);
    paths.push(p);
  }
  const cdp = await page.context().newCDPSession(page);
  const data = { items: [], files: paths, dragOperationsMask: 1 };
  await cdp.send("Input.dispatchDragEvent", { type: "dragEnter", x: 200, y: 300, data });
  await cdp.send("Input.dispatchDragEvent", { type: "dragOver", x: 200, y: 300, data });
  await expect(page.getByTestId("drop-overlay")).toBeVisible();
  await cdp.send("Input.dispatchDragEvent", { type: "drop", x: 200, y: 300, data });
}

async function readAll(page: Page) {
  return page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((resolve, reject) => {
      const r = indexedDB.open("fashion-studio");
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const all = <T,>(store: string) =>
      new Promise<T[]>((resolve) => {
        const r = db.transaction(store).objectStore(store).getAll();
        r.onsuccess = () => resolve(r.result);
      });
    const items = await all<Record<string, string>>("items");
    const images = await all<{ kind: string; ownerId: string; blob: Blob; width: number; height: number }>("images");
    db.close();
    const out = [];
    for (const im of images) {
      const bmp = await createImageBitmap(im.blob);
      const c = document.createElement("canvas");
      c.width = bmp.width;
      c.height = bmp.height;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(bmp, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let soft = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 8 && d[i] < 248) soft++;
      out.push({ kind: im.kind, type: im.blob.type, w: bmp.width, h: bmp.height, corner: d[3], center: d[(Math.floor(c.height / 2) * c.width + Math.floor(c.width / 2)) * 4 + 3], soft });
    }
    return { items, images: out };
  });
}

async function start(page: Page, path: string) {
  await installOnline(page);
  await skipWelcome(page);
  await page.context().setOffline(true); // ✈️
  await page.goto(path);
}

test("vêtement détouré déposé dans le dressing : enregistré seul, en vrai PNG transparent, puis complété", async ({ page }) => {
  const errors = trackErrors(page);
  await start(page, "/dressing/");
  await dropFiles(page, [{ name: "sujet.webp", data: await liftedGarment() }]);
  const sheet = page.getByRole("dialog", { name: "Ajouté à votre dressing" });
  await expect(sheet).toBeVisible();

  // Déjà enregistré, avant toute saisie.
  let db = await readAll(page);
  expect(db.items).toHaveLength(1);
  expect(db.items[0]).toMatchObject({ name: "Pièce rouge", primaryColor: "rouge" });
  expect(db.images.map((i) => i.kind).sort()).toEqual(["cutout", "thumb"]);
  const cut = db.images.find((i) => i.kind === "cutout")!;
  expect(cut.type).toBe("image/png");
  expect(cut.corner).toBe(0);
  expect(cut.center).toBe(255);
  expect(cut.soft).toBeGreaterThan(500); // bords adoucis conservés
  expect(cut.w).toBeGreaterThanOrEqual(400); // recadré, jamais réduit
  expect(cut.w).toBeLessThan(460);
  expect(db.images.find((i) => i.kind === "thumb")!.corner).toBe(0);

  await sheet.getByRole("button", { name: "Sacs" }).click();
  await sheet.getByLabel("Nom").fill("Sac noir");
  await sheet.getByLabel("Marque (facultatif)").fill("Eastpak");
  await sheet.getByRole("button", { name: "Hiver" }).click();
  await sheet.getByRole("button", { name: "Terminé" }).click();
  await expect(sheet).toBeHidden();
  await page.reload();
  await expect(page.getByText("Sac noir")).toBeVisible();
  db = await readAll(page);
  expect(db.items[0]).toMatchObject({ name: "Sac noir", brand: "Eastpak", seasons: ["hiver"] });
  expect(db.images).toHaveLength(2);
  expect(errors, errors.join("\n")).toEqual([]);
});

test("dépôt depuis l'accueil, annulation, puis plusieurs vêtements d'un coup", async ({ page }) => {
  await start(page, "/");
  await dropFiles(page, [{ name: "a.webp", data: await liftedGarment() }]);
  const sheet = page.getByRole("dialog", { name: "Ajouté à votre dressing" });
  await sheet.getByRole("button", { name: "Annuler l'ajout" }).click();
  await expect(page.getByText("Ajout annulé.")).toBeVisible();
  let db = await readAll(page);
  expect(db.items).toHaveLength(0);
  expect(db.images).toHaveLength(0);

  await dropFiles(page, [
    { name: "b.webp", data: await liftedGarment() },
    { name: "c.png", data: await liftedGarment("png") },
  ]);
  await expect(page.getByText("2 vêtements ajoutés à votre dressing.")).toBeVisible();
  db = await readAll(page);
  expect(db.items).toHaveLength(2);
});

test("photo entière déposée : enregistrée comme photo, à détourer ensuite", async ({ page }) => {
  await start(page, "/dressing/");
  await dropFiles(page, [{ name: "photo.jpg", data: await garmentPhoto() }]);
  const sheet = page.getByRole("dialog", { name: "Ajouté à votre dressing" });
  await expect(sheet.getByText("enregistré avec son fond")).toBeVisible();
  expect((await readAll(page)).images.map((i) => i.kind).sort()).toEqual(["original", "thumb"]);
  await sheet.getByRole("button", { name: "Fiche complète" }).click();
  await expect(page.getByRole("button", { name: "Détourer" })).toBeVisible();
});

test("dépôt et import dans le formulaire : transparence gardée, retouche à la gomme, origine récupérable", async ({ page }) => {
  const errors = trackErrors(page);
  await start(page, "/dressing/nouveau/");
  // Le bouton « Galerie / fichier » reconnaît lui aussi une image déjà détourée.
  await page.getByTestId("input-file").setInputFiles({ name: "x.png", mimeType: "image/png", buffer: await liftedGarment("png") });
  await expect(page.getByText("Détouré", { exact: true })).toBeVisible();
  await dropFiles(page, [{ name: "sujet.webp", data: await liftedGarment() }]);
  await expect(page.getByText("Détouré", { exact: true })).toBeVisible();
  expect((await readAll(page)).items).toHaveLength(0); // rien n'est enregistré sans validation ici

  await page.getByRole("button", { name: "Retoucher" }).click();
  const canvas = page.getByTestId("cutout-canvas");
  await expect(page.getByRole("button", { name: "Fond uni" })).toHaveCount(0);
  await expect(page.getByTestId("kept")).not.toContainText("100 % conservé");
  const kept = async () => Number((await page.getByTestId("kept").textContent())!.match(/(\d+) %/)![1]);
  const before = await kept();
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2 - 60, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect.poll(kept).toBeLessThan(before);
  await page.getByRole("button", { name: "Valider" }).click();
  await expect(page.getByRole("button", { name: "Photo d'origine" })).toBeVisible();
  await page.getByRole("button", { name: "Ajouter à mon dressing" }).click();
  await expect(page.getByTestId("item-name")).toHaveText("Pièce rouge");
  const db = await readAll(page);
  expect(db.images.map((i) => i.kind).sort()).toEqual(["cutout", "original", "thumb"]);
  expect(db.images.find((i) => i.kind === "cutout")).toMatchObject({ type: "image/png", corner: 0, center: 0 });
  expect(db.images.find((i) => i.kind === "original")).toMatchObject({ type: "image/png", corner: 0, center: 255 });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("dépôt vide, fichier illisible ou image de l'application : message clair, aucun ajout", async ({ page }) => {
  await start(page, "/dressing/");
  await dropFiles(page, [{ name: "abime.png", data: Buffer.alloc(300, 7) }]);
  await expect(page.getByText("Cette image n'a pas pu être lue")).toBeVisible();
  const fake = (types: string[], internal: boolean) =>
    page.evaluate(
      ([t, inside]) => {
        const send = (type: string) => {
          const e = new Event(type, { bubbles: true, cancelable: true });
          Object.defineProperty(e, "dataTransfer", { value: { types: t, files: [], dropEffect: "none" } });
          document.body.dispatchEvent(e);
          return e.defaultPrevented;
        };
        if (inside) send("dragstart");
        send("dragover");
        const taken = send("drop");
        send("dragend");
        return taken;
      },
      [types, internal] as const,
    );
  expect(await fake(["Files"], true)).toBe(false);
  expect(await fake(["text/plain"], false)).toBe(false);
  await expect(page.getByText("L'image n'a pas été transmise")).toHaveCount(0);
  expect(await fake(["Files"], false)).toBe(true);
  await expect(page.getByText("L'image n'a pas été transmise")).toBeVisible();
  expect((await readAll(page)).items).toHaveLength(0);
});
