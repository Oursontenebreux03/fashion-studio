import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { garmentPhoto, installOnline, skipWelcome, trackErrors } from "./helpers";

/**
 * Cabine d'essayage — en mode avion : placement automatique par zone du corps, gestes
 * (glisser, pincer), ordre des couches, enregistrement puis réouverture, visage local, guide photo.
 */

/** PNG détouré : un rectangle coloré sur fond transparent. */
async function cutoutPng(w: number, h: number, color: string): Promise<string> {
  const inner = await sharp({ create: { width: Math.round(w * 0.8), height: Math.round(h * 0.9), channels: 4, background: color } }).png().toBuffer();
  const buf = await sharp({ create: { width: w, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: inner, top: Math.round(h * 0.05), left: Math.round(w * 0.1) }])
    .png()
    .toBuffer();
  return buf.toString("base64");
}

async function seedWithImages(page: Page) {
  const items = [
    { id: "top", name: "T-shirt blanc", categoryId: "cat-hauts", subcategory: "T-shirt", primaryColor: "blanc", png: await cutoutPng(300, 320, "#f4f4f4"), w: 300, h: 320 },
    { id: "jean", name: "Jean brut", categoryId: "cat-bas", subcategory: "Jean", primaryColor: "bleu-marine", png: await cutoutPng(200, 420, "#23395d"), w: 200, h: 420 },
    { id: "shoes", name: "Baskets blanches", categoryId: "cat-chaussures", subcategory: "Baskets", primaryColor: "blanc", png: await cutoutPng(240, 100, "#dddddd"), w: 240, h: 100 },
    { id: "cap", name: "Casquette rouge", categoryId: "cat-accessoires", subcategory: "Chapeau", primaryColor: "rouge", png: await cutoutPng(200, 120, "#c0342b"), w: 200, h: 120 },
  ];
  await page.evaluate(async (list) => {
    const db: IDBDatabase = await new Promise((resolve, reject) => {
      const req = indexedDB.open("fashion-studio");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const tx = db.transaction(["items", "images"], "readwrite");
    const now = new Date().toISOString();
    for (const it of list) {
      const bytes = Uint8Array.from(atob(it.png), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: "image/png" });
      for (const kind of ["cutout", "thumb"]) {
        tx.objectStore("images").put({ id: `${it.id}-${kind}`, ownerId: it.id, kind, blob, mime: "image/png", width: it.w, height: it.h, createdAt: now });
      }
      tx.objectStore("items").put({
        id: it.id,
        name: it.name,
        categoryId: it.categoryId,
        subcategory: it.subcategory,
        primaryColor: it.primaryColor,
        secondaryColors: [],
        seasons: [],
        styles: [],
        favorite: false,
        excluded: false,
        wearCount: 0,
        imageCutoutId: `${it.id}-cutout`,
        imageThumbId: `${it.id}-thumb`,
        createdAt: now,
        updatedAt: now,
      });
    }
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, items);
}

async function openCabin(page: Page) {
  await installOnline(page);
  await skipWelcome(page);
  await seedWithImages(page);
  await page.context().setOffline(true); // ✈️
  await page.goto("/cabine/");
  await expect(page.getByTestId("fitting-ready")).toBeAttached();
}

const layer = (page: Page, id: string) => page.locator(`[data-testid="layer"][data-item="${id}"]`);
const attr = async (page: Page, id: string, name: string) => Number(await layer(page, id).getAttribute(`data-${name}`));

test("cabine : placement par zone, gestes, couches, enregistrement et réouverture (hors ligne)", async ({ page }) => {
  const errors = trackErrors(page);
  await openCabin(page);
  await expect(page.getByTestId("layer-face")).toBeVisible(); // tête dessinée par défaut

  // Chaque pièce se pose sur sa zone : haut au buste, jean aux jambes, baskets aux pieds.
  await page.getByRole("button", { name: "Essayer T-shirt blanc" }).click();
  await page.getByRole("button", { name: /^Bas/ }).click();
  await page.getByRole("button", { name: "Essayer Jean brut" }).click();
  await page.getByRole("button", { name: /^Pieds/ }).click();
  await page.getByRole("button", { name: "Essayer Baskets blanches" }).click();
  await expect(layer(page, "top")).toHaveAttribute("data-zone", "top");
  await expect(layer(page, "jean")).toHaveAttribute("data-zone", "pants");
  await expect(layer(page, "shoes")).toHaveAttribute("data-zone", "shoes");
  expect(await attr(page, "top", "y")).toBeLessThan(await attr(page, "jean", "y"));
  expect(await attr(page, "jean", "y")).toBeLessThan(await attr(page, "shoes", "y"));
  // Le haut passe devant le pantalon, qui passe devant les chaussures.
  expect(await attr(page, "top", "z")).toBeGreaterThan(await attr(page, "jean", "z"));
  expect(await attr(page, "jean", "z")).toBeGreaterThan(await attr(page, "shoes", "z"));

  // Glisser le haut : il se déplace.
  const box = (await layer(page, "top").boundingBox())!;
  const x0 = await attr(page, "top", "x");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  expect(await attr(page, "top", "x")).toBeGreaterThan(x0 + 10);
  await expect(page.getByTestId("layer-controls")).toContainText("T-shirt blanc");

  // Agrandir au bouton, puis pincer à deux doigts.
  const w0 = await attr(page, "top", "w");
  await page.getByRole("button", { name: "Agrandir" }).click();
  expect(await attr(page, "top", "w")).toBeGreaterThan(w0);
  const w1 = await attr(page, "top", "w");
  const b2 = (await layer(page, "top").boundingBox())!;
  const cx = b2.x + b2.width / 2;
  const cy = b2.y + b2.height / 2;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: cx - 20, y: cy, id: 1 }, { x: cx + 20, y: cy, id: 2 }] });
  for (let i = 1; i <= 5; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: cx - 20 - i * 4, y: cy, id: 1 }, { x: cx + 20 + i * 4, y: cy, id: 2 }] });
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  expect(await attr(page, "top", "w")).toBeGreaterThan(w1 * 1.3);

  // Mettre le haut derrière tout.
  await page.getByRole("button", { name: "Mettre derrière" }).click();
  expect(await attr(page, "top", "z")).toBeLessThan(await attr(page, "shoes", "z"));
  await page.getByRole("button", { name: "Mettre devant" }).click();
  expect(await attr(page, "top", "z")).toBeGreaterThan(await attr(page, "jean", "z"));
  const saved = { x: await attr(page, "top", "x"), w: await attr(page, "top", "w") };

  // Enregistrer la tenue.
  await page.getByRole("button", { name: "OK" }).click();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await page.getByRole("textbox", { name: "Nom de la tenue" }).fill("Look cabine test");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Tenue enregistrée")).toBeVisible();

  // L'essayage en cours est conservé après rechargement.
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.getByTestId("fitting-ready")).toBeAttached();
  await expect(page.getByTestId("layer")).toHaveCount(3);

  // Déshabiller, puis rouvrir la tenue depuis « Tenues » : les positions reviennent.
  await page.getByRole("button", { name: "Recommencer" }).click();
  await expect(page.getByTestId("layer")).toHaveCount(0);
  await page.goto("/tenues/");
  await page.getByRole("link", { name: "Ouvrir Look cabine test" }).click();
  await page.getByRole("link", { name: "Ouvrir en cabine" }).click();
  await expect(page.getByTestId("fitting-ready")).toBeAttached();
  await expect(page.getByTestId("layer")).toHaveCount(3);
  expect(await attr(page, "top", "x")).toBe(saved.x);
  expect(await attr(page, "top", "w")).toBe(saved.w);
  await expect(page.getByText("Modification · Look cabine test")).toBeVisible();

  expect(errors, errors.join("\n")).toEqual([]);
});

test("cabine : personnages, grosse tête, chapeau qui suit, générateur, export, guide photo", async ({ page }) => {
  const errors = trackErrors(page);
  // Pas de feuille de partage dans le navigateur de test : l'image est téléchargée.
  await page.addInitScript(() => Object.defineProperty(navigator, "canShare", { value: undefined }));
  await openCabin(page);

  // Personnage : stickman ⇄ petit mannequin, couleur du corps.
  await page.getByRole("button", { name: "Personnage" }).click();
  await expect(page.getByText(/jamais envoyée sur Internet/)).toBeVisible();
  await page.getByRole("radio", { name: "Stickman" }).click();
  await expect(page.getByTestId("stage")).toHaveAttribute("data-style", "stick");
  await page.getByRole("button", { name: "Couleur 3" }).click();
  await page.getByRole("radio", { name: "Petit mannequin" }).click();
  await expect(page.getByTestId("stage")).toHaveAttribute("data-style", "doll");
  await page.getByRole("radio", { name: "Stickman" }).click();

  // Tête : une photo déjà détourée (PNG transparent) est utilisée telle quelle.
  await page.getByRole("button", { name: "Ajouter ma tête" }).click();
  const headPng = await sharp({ create: { width: 300, height: 400, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: await sharp({ create: { width: 200, height: 260, channels: 4, background: "#e0b090" } }).png().toBuffer(), top: 70, left: 50 }])
    .png()
    .toBuffer();
  await page.getByTestId("face-png").setInputFiles({ name: "tete.png", mimeType: "image/png", buffer: headPng });
  await expect(page.getByTestId("layer-face")).toHaveAttribute("data-photo", "1");
  await expect(page.getByTestId("head-controls")).toBeVisible();
  const faces = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const req = indexedDB.open("fashion-studio");
        req.onsuccess = () => {
          const r = req.result.transaction("images").objectStore("images").index("kind").count("face");
          r.onsuccess = () => resolve(r.result);
        };
      }),
  );
  expect(faces).toBe(1);

  // La casquette se pose sur la tête…
  await page.getByRole("button", { name: /^Tête/ }).first().click();
  await page.getByRole("button", { name: "OK" }).click();
  await page.getByRole("group", { name: "Zones du corps" }).getByRole("button", { name: /^Tête/ }).click();
  await page.getByRole("button", { name: "Essayer Casquette rouge" }).click();
  await expect(layer(page, "cap")).toHaveAttribute("data-zone", "hat");
  const face = page.getByTestId("layer-face");
  const capW0 = await attr(page, "cap", "w");
  expect(await attr(page, "cap", "y")).toBeLessThan(Number(await face.getAttribute("data-y")));

  // … et suit la tête quand elle devient énorme, puis quand on la déplace.
  await page.getByRole("button", { name: "OK" }).click();
  await page.locator(".absolute.top-2.left-2").click(); // bouton « Tête » de la scène
  await page.getByRole("group", { name: "Taille de la tête" }).getByRole("button", { name: "Énorme" }).click();
  await expect(face).toHaveAttribute("data-w", "250");
  expect(await attr(page, "cap", "w")).toBeGreaterThan(capW0 * 1.3);
  const capX = await attr(page, "cap", "x");
  const fx = Number(await face.getAttribute("data-x"));
  await page.getByRole("button", { name: "Pencher à droite" }).click();
  await page.getByRole("button", { name: "Monter" }).click();
  await page.getByRole("group", { name: "Taille de la tête" }).getByRole("button", { name: "Normale" }).click();
  await expect(face).toHaveAttribute("data-w", "92");
  expect(Number(await face.getAttribute("data-x"))).toBe(fx);
  expect(await attr(page, "cap", "w")).toBeLessThan(capW0);
  expect(Math.abs((await attr(page, "cap", "x")) - capX)).toBeLessThan(40);

  // Deuxième personnage, puis retour au premier : chacun garde sa tête.
  await page.getByRole("button", { name: "OK" }).click();
  await page.getByRole("button", { name: "Personnage" }).click();
  await page.getByRole("button", { name: /Nouveau/ }).click();
  await expect(page.getByRole("group", { name: "Personnages" }).getByRole("button")).toHaveCount(3);
  await expect(face).toHaveAttribute("data-photo", "0");
  await page.getByRole("group", { name: "Personnages" }).getByRole("button", { name: "Moi" }).click();
  await expect(face).toHaveAttribute("data-photo", "1");
  await expect(face).toHaveAttribute("data-w", "92");
  await page.keyboard.press("Escape");

  // Générer : une tenue complète est posée sur le personnage.
  await page.getByRole("button", { name: "Générer" }).click();
  await expect.poll(() => page.getByTestId("layer").count()).toBeGreaterThanOrEqual(3);

  // Export PNG : une vraie image, recadrée autour du personnage.
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Image" }).click();
  const file = await (await dl).path();
  const meta = await sharp(file).metadata();
  expect(meta.format).toBe("png");
  expect(meta.width).toBe(800);
  expect(meta.height!).toBeGreaterThan(800);

  // Guide photo par type de pièce, depuis la cabine et depuis la fiche vêtement.
  await page.getByRole("button", { name: /^Pieds/ }).click();
  await page.getByRole("button", { name: /Comment photographier/ }).click();
  await expect(page.getByTestId("photo-guide")).toContainText("Chaussures");
  await expect(page.getByTestId("photo-guide")).toContainText("côte à côte");
  await page.keyboard.press("Escape");

  await page.goto("/dressing/modifier/?id=jean");
  await page.getByRole("button", { name: /Photo pour la cabine/ }).click();
  await expect(page.getByTestId("photo-guide")).toContainText("Pantalons");
  await expect(page.getByTestId("photo-guide")).toContainText("Retirer l'intérieur");

  expect(errors, errors.join("\n")).toEqual([]);
});

test("cabine : détourage automatique de la tête, téléchargé une fois puis hors ligne", async ({ page }) => {
  const errors = trackErrors(page);
  await installOnline(page);
  await skipWelcome(page);
  await seedWithImages(page);
  await page.goto("/cabine/");
  await expect(page.getByTestId("fitting-ready")).toBeAttached();
  const openEditor = async () => {
    await page.getByRole("button", { name: "Personnage" }).click();
    await page.getByRole("button", { name: /Ajouter ma tête|Changer/ }).click();
    await page.getByTestId("face-file").setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: await garmentPhoto() });
    await expect(page.getByTestId("face-canvas")).toBeVisible();
  };
  // Une photo sans personne : le moteur tourne sur le téléphone et le dit honnêtement.
  await openEditor();
  await page.getByRole("button", { name: "Détourage auto" }).click();
  await expect(page.getByRole("status")).toContainText("Aucun visage reconnu", { timeout: 30_000 });

  // Hors connexion ensuite : le moteur est gardé en cache.
  await page.getByRole("button", { name: "Annuler" }).click();
  await page.keyboard.press("Escape");
  await page.context().setOffline(true);
  await page.reload();
  await expect(page.getByTestId("fitting-ready")).toBeAttached();
  await openEditor();
  await page.getByRole("button", { name: "Détourage auto" }).click();
  await expect(page.getByRole("status")).toContainText("Aucun visage reconnu", { timeout: 30_000 });

  // L'ovale reste disponible.
  await page.getByRole("button", { name: "Valider" }).click();
  await expect(page.getByTestId("layer-face")).toHaveAttribute("data-photo", "1", { timeout: 15_000 });
  expect(errors.filter((e) => !/wasm|WebAssembly|INFO|TensorFlow/i.test(e)), errors.join("\n")).toEqual([]);
});

test("cabine : corps réalistes, teintes de peau, réglage fin, retour à l'origine, mémoire locale (hors ligne)", async ({ page }) => {
  const errors = trackErrors(page);
  await page.addInitScript(() => Object.defineProperty(navigator, "canShare", { value: undefined }));
  await openCabin(page);
  const stage = page.getByTestId("stage");
  const face = page.getByTestId("layer-face");
  const exported = async () => {
    const dl = page.waitForEvent("download");
    await page.getByRole("button", { name: "Image" }).click();
    return sharp(await (await dl).path()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  };
  type Shot = Awaited<ReturnType<typeof exported>>;
  /** Couleur moyenne d'un petit carré, repéré depuis le bas et le centre de l'image (unités du personnage). */
  const color = ({ data, info }: Shot, x: number, yStage: number) => {
    const px = x * 2;
    const py = info.height - (1000 - yStage) * 2;
    const sum = [0, 0, 0];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) for (let c = 0; c < 3; c++) sum[c] += data[((py + dy) * info.width + px + dx) * 3 + c] / 25;
    return sum;
  };
  const gap = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  const THROAT = [200, 462] as const; // peau, sous le cou (femme moyenne)
  const THIGH = [170, 760] as const; // tissu du legging

  // Une cabine neuve s'ouvre sur un corps réaliste, dans sa couleur d'origine, en mode avion.
  await expect(stage).toHaveAttribute("data-body", "femme-moyenne");
  await expect(stage).toHaveAttribute("data-tone", "origine");
  const original = await exported();

  // Très foncée : la peau change, le vêtement non.
  await page.getByRole("button", { name: "Personnage" }).click();
  const tones = page.getByRole("group", { name: "Teinte de peau" });
  await expect(tones.getByRole("button")).toHaveCount(7);
  await tones.getByRole("button", { name: "Très foncée" }).click();
  await expect(stage).toHaveAttribute("data-tone", "6");
  await page.keyboard.press("Escape");
  const darkest = await exported();
  expect(color(original, ...THROAT)[0] - color(darkest, ...THROAT)[0]).toBeGreaterThan(80);
  expect(gap(color(original, ...THIGH), color(darkest, ...THIGH))).toBeLessThan(2);

  // Retour à l'origine : exactement la photo de départ.
  await page.getByRole("button", { name: "Personnage" }).click();
  await page.getByRole("button", { name: "Couleur d'origine" }).click();
  await expect(stage).toHaveAttribute("data-tone", "origine");
  await page.keyboard.press("Escape");
  expect(Buffer.compare((await exported()).data, original.data)).toBe(0);

  // Les 8 silhouettes ; la teinte (réglage fin compris) ne dépend pas du corps.
  await page.getByRole("button", { name: "Personnage" }).click();
  await page.getByRole("slider", { name: "Réglage fin de la teinte" }).fill("4.5");
  await expect(page.getByTestId("tone-label")).toHaveText("Entre brune et foncée");
  for (const [who, label, id] of [
    ["Femme", "mince", "femme-mince"],
    ["Femme", "ronde", "femme-ronde"],
    ["Femme", "athlétique", "femme-athletique"],
    ["Homme", "mince", "homme-mince"],
    ["Homme", "moyen", "homme-moyen"],
    ["Homme", "athlétique", "homme-athletique"],
    ["Homme", "large", "homme-large"],
  ]) {
    await page.getByRole("button", { name: `${who}, ${label}` }).click();
    await expect(stage).toHaveAttribute("data-body", id);
    await expect(stage).toHaveAttribute("data-tone", "4.5");
  }
  await page.keyboard.press("Escape");

  // Les vêtements se posent dessus, et la tenue garde le corps et la teinte.
  await page.getByRole("button", { name: "Essayer T-shirt blanc" }).click();
  await page.getByRole("button", { name: "OK" }).click();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await page.getByRole("textbox", { name: "Nom de la tenue" }).fill("Look réaliste");
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Tenue enregistrée")).toBeVisible();

  // Préférences retrouvées après rechargement, toujours hors ligne.
  await page.waitForTimeout(600);
  await page.reload();
  await expect(stage).toHaveAttribute("data-body", "homme-large");
  await expect(stage).toHaveAttribute("data-tone", "4.5");

  // Ma photo remplace la tête du mannequin, en grand ; sans elle, la tête d'origine revient à sa place.
  const own = await face.getAttribute("data-w");
  await page.getByRole("button", { name: "Personnage" }).click();
  await page.getByRole("button", { name: "Ajouter ma tête" }).click();
  const head = await sharp({ create: { width: 300, height: 400, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: await sharp({ create: { width: 200, height: 260, channels: 4, background: "#e0b090" } }).png().toBuffer(), top: 70, left: 50 }])
    .png()
    .toBuffer();
  await page.getByTestId("face-png").setInputFiles({ name: "tete.png", mimeType: "image/png", buffer: head });
  await expect(face).toHaveAttribute("data-photo", "1");
  await expect(face).toHaveAttribute("data-w", "170");
  await page.getByRole("button", { name: "OK" }).click();
  await page.getByRole("button", { name: "Personnage" }).click();
  await page.getByText(/sinon la tête du mannequin/).click();
  await expect(face).toHaveAttribute("data-photo", "0");
  await expect(face).toHaveAttribute("data-w", own!);

  // On change tout, puis on rouvre la tenue : corps et teinte reviennent.
  await page.getByRole("button", { name: "Femme, mince" }).click();
  await tones.getByRole("button", { name: "Très claire" }).click();
  await expect(stage).toHaveAttribute("data-tone", "0");
  await page.waitForTimeout(600);
  await page.goto("/tenues/");
  await page.getByRole("link", { name: "Ouvrir Look réaliste" }).click();
  await page.getByRole("link", { name: "Ouvrir en cabine" }).click();
  await expect(stage).toHaveAttribute("data-body", "homme-large");
  await expect(stage).toHaveAttribute("data-tone", "4.5");
  await expect(layer(page, "top")).toBeVisible();

  expect(errors, errors.join("\n")).toEqual([]);
});
