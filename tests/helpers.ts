import type { Page } from "@playwright/test";
import sharp from "sharp";

export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

/** Première visite en ligne : attend que le service worker contrôle la page. */
export async function installOnline(page: Page) {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) =>
        navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true }),
      );
    }
  });
}

/**
 * Remplit le dressing directement dans IndexedDB (plus rapide que l'interface),
 * puis recharge la page pour que l'application relise la base.
 */
export async function seedWardrobe(
  page: Page,
  items: Array<{ id: string; name: string; categoryId: string; primaryColor: string; subcategory?: string; styles?: string[] }>,
) {
  await page.evaluate(async (list) => {
    const db: IDBDatabase = await new Promise((resolve, reject) => {
      const req = indexedDB.open("fashion-studio");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const tx = db.transaction("items", "readwrite");
    const now = new Date().toISOString();
    for (const it of list) {
      tx.objectStore("items").put({
        secondaryColors: [],
        seasons: [],
        styles: [],
        favorite: false,
        excluded: false,
        wearCount: 0,
        createdAt: now,
        updatedAt: now,
        ...it,
      });
    }
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, items);
  await page.reload();
}

/** Photo de test : un « pull » rouge posé sur un fond beige uni. */
export async function garmentPhoto(): Promise<Buffer> {
  const red = await sharp({ create: { width: 300, height: 400, channels: 3, background: "#c0342b" } }).png().toBuffer();
  return sharp({ create: { width: 600, height: 800, channels: 3, background: "#e6dfd2" } })
    .composite([{ input: red, top: 200, left: 150 }])
    .jpeg({ quality: 90 })
    .toBuffer();
}

/** Ferme la fenêtre de bienvenue et attend que ce choix soit enregistré (avant tout rechargement). */
export async function skipWelcome(page: Page) {
  await page.getByRole("button", { name: "Passer" }).click();
  await page.getByRole("dialog", { name: "Bienvenue dans votre studio" }).waitFor({ state: "detached" });
}
