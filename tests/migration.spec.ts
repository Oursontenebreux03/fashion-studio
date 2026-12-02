import { devices, expect, test, type Browser, type Page } from "@playwright/test";
import { strToU8, zipSync } from "fflate";
import { createHash } from "node:crypto";
import { garmentPhoto, installOnline, seedWardrobe, trackErrors, skipWelcome } from "./helpers";

/**
 * Phase 6 — sauvegarde & migration.
 * Un « nouveau téléphone » = un second navigateur totalement vierge (stockage séparé).
 */

const WARDROBE = [
  { id: "chemise", name: "Chemise blanche", categoryId: "cat-hauts", primaryColor: "blanc", subcategory: "Chemise" },
  { id: "pull", name: "Pull camel", categoryId: "cat-hauts", primaryColor: "camel", subcategory: "Pull" },
  { id: "jean", name: "Jean droit", categoryId: "cat-bas", primaryColor: "jean", subcategory: "Jean" },
  { id: "pantalon", name: "Pantalon noir", categoryId: "cat-bas", primaryColor: "noir", subcategory: "Pantalon" },
  { id: "mocassins", name: "Mocassins", categoryId: "cat-chaussures", primaryColor: "marron", subcategory: "Mocassins" },
  { id: "baskets", name: "Baskets blanches", categoryId: "cat-chaussures", primaryColor: "blanc", subcategory: "Baskets" },
  { id: "trench", name: "Trench beige", categoryId: "cat-vestes", primaryColor: "beige", subcategory: "Trench" },
];

const iso = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

async function newPhone(browser: Browser) {
  const ctx = await browser.newContext({ ...devices["Pixel 7"], baseURL: "http://localhost:4173", acceptDownloads: true });
  const page = await ctx.newPage();
  await installOnline(page);
  await skipWelcome(page);
  await ctx.setOffline(true); // ✈️ tout se fait hors connexion
  return { ctx, page };
}

async function exportBackup(page: Page): Promise<string> {
  await page.goto("/profil/sauvegarde/");
  await page.getByRole("button", { name: "Sauvegarder mon dressing" }).click();
  await expect(page.getByTestId("backup-ready")).toBeVisible();
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Enregistrer le fichier" }).click();
  // Copie du fichier hors du navigateur (comme un transfert vers l'autre téléphone).
  const download = await dl;
  const target = test.info().outputPath(`${Date.now()}-${download.suggestedFilename()}`);
  await download.saveAs(target);
  return target;
}

async function saveOutfit(page: Page, name: string) {
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await page.getByLabel("Nom de la tenue").fill(name);
  await page.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Tenue enregistrée dans « Tenues ».")).toBeVisible();
}

test("migration complète vers un nouveau téléphone, hors connexion", async ({ browser }) => {
  test.setTimeout(240_000);
  // ---------- Ancien téléphone ----------
  const A = await newPhone(browser);
  const errorsA = trackErrors(A.page);
  const pa = A.page;
  await seedWardrobe(pa, WARDROBE);

  // Prénom, pièce avec photo détourée, portée aujourd'hui.
  await pa.goto("/profil/");
  await pa.getByRole("button", { name: "Modifier le prénom" }).click();
  await pa.getByRole("textbox", { name: "Prénom", exact: true }).fill("Camille");
  await pa.getByRole("button", { name: "Enregistrer" }).click();
  await expect(pa.getByTestId("profile-name")).toHaveText("Camille");
  await pa.goto("/dressing/nouveau/");
  await pa.getByTestId("input-file").setInputFiles({ name: "pull.jpg", mimeType: "image/jpeg", buffer: await garmentPhoto() });
  await pa.getByRole("button", { name: "Détourer" }).click();
  await pa.getByRole("button", { name: "Fond uni automatique, puis retouches" }).click();
  await pa.getByRole("button", { name: "Valider" }).click();
  await pa.getByLabel("Nom").fill("Pull rouge");
  await pa.getByRole("button", { name: "Ajouter à mon dressing" }).click();
  await pa.getByRole("button", { name: "Porté aujourd'hui" }).click();
  await expect(pa.getByText("1 fois")).toBeVisible();

  // Tenue + collection + date planifiée.
  await pa.goto("/generateur/");
  await expect(pa.getByTestId("look-board")).toBeVisible();
  await saveOutfit(pa, "Look migration");
  await pa.goto("/tenues/");
  await pa.getByRole("link", { name: "Ouvrir Look migration" }).click();
  await pa.getByRole("button", { name: "Modifier", exact: true }).click();
  await pa.getByRole("group", { name: "Collections de la tenue" }).getByRole("button", { name: "Travail" }).click();
  await pa.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await expect(pa.getByTestId("outfit-collections")).toContainText("Travail");
  await pa.getByRole("button", { name: "Planifier" }).click();
  await pa.getByLabel("Date").fill(iso(1));
  await pa.getByLabel("Événement (facultatif)").fill("Réunion");
  await pa.getByRole("dialog").getByRole("button", { name: "Planifier" }).click();
  await expect(pa.getByTestId("outfit-planned")).not.toHaveText("Pas de date prévue");

  // Thème, Style DNA, wishlist.
  await pa.goto("/profil/");
  await pa.getByRole("radio", { name: "Sombre" }).click();
  await expect(pa.getByRole("radio", { name: "Sombre" })).toHaveAttribute("aria-checked", "true");
  await pa.goto("/style-dna/");
  await pa.getByRole("group", { name: "Couleurs préférées" }).getByRole("button", { name: "Camel", exact: true }).click();
  await expect(pa.getByRole("group", { name: "Couleurs préférées" }).getByRole("button", { name: "Camel", exact: true })).toHaveAttribute("aria-pressed", "true");
  await pa.goto("/wishlist/");
  await pa.getByRole("button", { name: "Ajouter une envie" }).first().click();
  await pa.getByLabel("Nom").fill("Mocassins vernis");
  await pa.getByRole("dialog").getByRole("button", { name: "Enregistrer" }).click();
  await expect(pa.getByTestId("wish-card")).toContainText("Mocassins vernis");

  const zipPath = await exportBackup(pa);
  expect(errorsA, errorsA.join("\n")).toEqual([]);
  await A.ctx.close();

  // ---------- Nouveau téléphone (vierge) ----------
  const B = await newPhone(browser);
  const errorsB = trackErrors(B.page);
  const pb = B.page;
  await pb.goto("/profil/sauvegarde/");
  await pb.getByTestId("input-restore").setInputFiles(zipPath);
  const summary = pb.getByTestId("restore-summary");
  await expect(summary).toContainText("8 vêtements");
  await expect(summary).not.toContainText("autre dressing"); // migration, pas mélange
  await pb.getByRole("button", { name: "Restaurer", exact: true }).click();

  // Tout est là.
  await expect(pb.getByTestId("item-card")).toHaveCount(8);
  await expect(pb.locator("html")).toHaveAttribute("data-theme", "dark");
  const photo = pb.getByTestId("item-card").filter({ hasText: "Pull rouge" }).locator("img");
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await pb.getByTestId("item-card").filter({ hasText: "Pull rouge" }).click();
  await expect(pb.getByText("1 fois")).toBeVisible();

  await pb.goto("/");
  await expect(pb.getByRole("heading", { level: 1 })).toContainText("Camille");
  await expect(pb.getByText("Réunion")).toBeVisible();

  await pb.goto("/tenues/");
  await pb.getByLabel("Collections", { exact: true }).getByRole("button", { name: /^Travail/ }).click();
  await expect(pb.getByTestId("outfit-card")).toHaveCount(1);
  await expect(pb.getByText("Look migration")).toBeVisible();

  await pb.goto("/style-dna/");
  await expect(pb.getByRole("group", { name: "Couleurs préférées" }).getByRole("button", { name: "Camel", exact: true })).toHaveAttribute("aria-pressed", "true");
  await pb.goto("/wishlist/");
  await expect(pb.getByText("Mocassins vernis")).toBeVisible();
  await pb.goto("/tenues/historique/");
  await expect(pb.getByTestId("history-entry")).toHaveCount(1);

  expect(errorsB, errorsB.join("\n")).toEqual([]);
  await B.ctx.close();
});

test("fusion : pas de doublons, version la plus récente, autre dressing", async ({ browser }) => {
  test.setTimeout(240_000);
  const A = await newPhone(browser);
  const pa = A.page;
  await seedWardrobe(pa, WARDROBE);
  await pa.goto("/generateur/");
  await expect(pa.getByTestId("look-board")).toBeVisible();
  await saveOutfit(pa, "Look A");
  const backupA = await exportBackup(pa);

  // Modifications locales après la sauvegarde.
  await pa.goto("/dressing/modifier/?id=jean");
  await pa.getByLabel("Nom").fill("Jean brut");
  await pa.getByRole("button", { name: "Enregistrer les modifications" }).click();
  await expect(pa.getByTestId("item-name")).toHaveText("Jean brut");

  // Réimporter l'ancienne sauvegarde en mode fusion : rien n'est dupliqué, la modification récente est gardée.
  await pa.goto("/profil/sauvegarde/");
  await pa.getByTestId("input-restore").setInputFiles(backupA);
  await pa.getByRole("button", { name: "Fusionner avec mon dressing" }).click();
  await expect(pa.getByText(/Fusion terminée : 0 ajout/)).toBeVisible();
  await expect(pa.getByTestId("item-card")).toHaveCount(7);
  await expect(pa.getByText("Jean brut")).toBeVisible();
  await pa.goto("/tenues/");
  await expect(pa.getByTestId("outfit-card")).toHaveCount(1);

  // Un autre dressing (autre téléphone) avec une pièce identique à une des nôtres.
  const C = await newPhone(browser);
  const pc = C.page;
  await seedWardrobe(pc, [
    { id: "c-chemise", name: "Chemise blanche", categoryId: "cat-hauts", primaryColor: "blanc", subcategory: "Chemise" },
    { id: "c-jupe", name: "Jupe plissée", categoryId: "cat-bas", primaryColor: "bordeaux", subcategory: "Jupe" },
    { id: "c-ballerines", name: "Ballerines", categoryId: "cat-chaussures", primaryColor: "noir", subcategory: "Ballerines" },
  ]);
  await pc.goto("/generateur/");
  await expect(pc.getByTestId("look-board")).toBeVisible();
  await saveOutfit(pc, "Look C");
  const backupC = await exportBackup(pc);
  await C.ctx.close();

  await pa.goto("/profil/sauvegarde/");
  await pa.getByTestId("input-restore").setInputFiles(backupC);
  await expect(pa.getByTestId("restore-summary")).toContainText("autre dressing");
  await pa.getByRole("button", { name: "Fusionner avec mon dressing" }).click();
  await expect(pa.getByText(/1 doublon évité/)).toBeVisible();
  await expect(pa.getByTestId("item-card")).toHaveCount(9); // 7 + jupe + ballerines (la chemise existait déjà)
  await expect(pa.getByTestId("item-card").filter({ hasText: "Chemise blanche" })).toHaveCount(1);

  // La tenue importée pointe vers NOTRE chemise.
  await pa.goto("/tenues/");
  await pa.getByRole("link", { name: "Ouvrir Look C" }).click();
  await expect(pa.locator('a[href="/dressing/article/?id=chemise"]')).toHaveCount(1);
  await expect(pa.locator('a[href="/dressing/article/?id=c-chemise"]')).toHaveCount(0);

  // Retour arrière possible.
  await pa.goto("/profil/sauvegarde/");
  await pa.getByRole("button", { name: /Revenir à l'état d'avant/ }).click();
  await pa.getByRole("button", { name: "Rétablir" }).click();
  await expect(pa.getByText("Actuellement : 7 vêtements")).toBeVisible();
  await A.ctx.close();
});

// ---------------------------------------------------------------- versions

const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
function makeBackup(tables: Record<string, unknown[]>, manifestPatch: Record<string, unknown> = {}): Buffer {
  const data = strToU8(JSON.stringify({ tables }));
  const manifest = {
    format: "fashion-studio-backup",
    formatVersion: 1,
    appVersion: "0.0.9",
    schemaVersion: 1,
    createdAt: "2026-06-01T10:00:00.000Z",
    dressingId: "legacy-dressing",
    ownerName: "Léa",
    counts: Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length])),
    checksums: { "data.json": sha(data) },
    ...manifestPatch,
  };
  return Buffer.from(zipSync({ "manifest.json": strToU8(JSON.stringify(manifest)), "data.json": data }));
}

test("versions du format : plus récent refusé, ancien complété", async ({ browser }) => {
  const P = await newPhone(browser);
  const p = P.page;
  await p.goto("/profil/sauvegarde/");
  const upload = (buffer: Buffer) => p.getByTestId("input-restore").setInputFiles({ name: "sauvegarde.zip", mimeType: "application/zip", buffer });

  await upload(makeBackup({ categories: [{ id: "cat-hauts", name: "Hauts", slot: "top" }] }, { formatVersion: 99 }));
  await expect(p.locator("main [role=alert]")).toContainText("version plus récente");
  await upload(makeBackup({ categories: [{ id: "cat-hauts", name: "Hauts", slot: "top" }] }, { schemaVersion: 99 }));
  await expect(p.locator("main [role=alert]")).toContainText("format de données plus récent");

  // Sauvegarde minimale d'une ancienne version : champs absents, pas de tables tenues/valises.
  await upload(
    makeBackup({
      categories: [
        { id: "cat-hauts", name: "Hauts", slot: "top" },
        { id: "cat-bas", name: "Bas", slot: "bottom" },
      ],
      items: [
        { id: "old-1", name: "Vieux pull", categoryId: "cat-hauts", primaryColor: "gris" },
        { id: "old-2", name: "Vieux jean", categoryId: "cat-bas" },
      ],
    }),
  );
  await expect(p.getByTestId("restore-summary")).toContainText("2 vêtements");
  await p.getByRole("button", { name: "Restaurer", exact: true }).click();
  await expect(p.getByTestId("item-card")).toHaveCount(2);
  await p.getByTestId("item-card").filter({ hasText: "Vieux jean" }).click();
  await expect(p.getByText("0 fois")).toBeVisible();
  await P.ctx.close();
});

test("gros dressing : 40 pièces avec photos sauvegardées et restaurées", async ({ browser }) => {
  test.setTimeout(240_000);
  const A = await newPhone(browser);
  const pa = A.page;
  // 40 pièces avec photo 1200×1500 (bruit : compresse mal, cas défavorable).
  await pa.evaluate(async () => {
    const db: IDBDatabase = await new Promise((res, rej) => {
      const r = indexedDB.open("fashion-studio");
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const blobs: Blob[] = [];
    for (let i = 0; i < 40; i++) {
      const c = document.createElement("canvas");
      c.width = 1200;
      c.height = 1500;
      const ctx = c.getContext("2d")!;
      const img = ctx.createImageData(1200, 1500);
      for (let p = 0; p < img.data.length; p += 4) {
        img.data[p] = (p * 7 + i * 31) % 255;
        img.data[p + 1] = (p * 3) % 255;
        img.data[p + 2] = (i * 50) % 255;
        img.data[p + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      blobs.push(await new Promise<Blob>((r) => c.toBlob((b) => r(b!), "image/jpeg", 0.85)));
    }
    const tx = db.transaction(["items", "images"], "readwrite");
    const now = new Date().toISOString();
    blobs.forEach((blob, i) => {
      tx.objectStore("images").put({ id: `img-${i}`, ownerId: `big-${i}`, kind: "original", blob, mime: "image/jpeg", width: 1200, height: 1500, createdAt: now });
      tx.objectStore("items").put({
        id: `big-${i}`,
        name: `Pièce ${i}`,
        categoryId: i % 3 === 0 ? "cat-hauts" : i % 3 === 1 ? "cat-bas" : "cat-chaussures",
        primaryColor: "noir",
        secondaryColors: [],
        seasons: [],
        styles: [],
        favorite: false,
        excluded: false,
        wearCount: 0,
        imageOriginalId: `img-${i}`,
        imageThumbId: `img-${i}`,
        createdAt: now,
        updatedAt: now,
      });
    });
    await new Promise((r) => (tx.oncomplete = r));
  });

  const t0 = Date.now();
  const zipPath = await exportBackup(pa);
  const exportMs = Date.now() - t0;
  await A.ctx.close();

  const B = await newPhone(browser);
  const pb = B.page;
  const t1 = Date.now();
  await pb.goto("/profil/sauvegarde/");
  await pb.getByTestId("input-restore").setInputFiles(zipPath);
  await expect(pb.getByTestId("restore-summary")).toContainText("40 vêtements");
  await pb.getByRole("button", { name: "Restaurer", exact: true }).click();
  await expect(pb.getByTestId("item-card")).toHaveCount(40);
  const restoreMs = Date.now() - t1;
  await pb.goto("/profil/sauvegarde/");
  await expect(pb.getByText("Actuellement : 40 vêtements, 40 photos.")).toBeVisible();
  console.log(`Export : ${exportMs} ms — Restauration : ${restoreMs} ms`);
  expect(exportMs).toBeLessThan(60_000);
  expect(restoreMs).toBeLessThan(60_000);
  await B.ctx.close();
});
