import { expect, test } from "@playwright/test";

/** Comme sur GitHub Pages : app dans /fashion-studio/, installée puis utilisée en mode avion. */
test("l'app fonctionne hors connexion dans un sous-dossier", async ({ page, context, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  // Chemins RELATIFS : ils restent dans /fashion-studio/.
  await page.goto("./");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", () => r(null), { once: true }));
    }
  });
  expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toContain("/fashion-studio/sw.js");

  const manifest = await (await request.get("manifest.webmanifest")).json();
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok(), icon.src).toBeTruthy();

  await page.getByRole("button", { name: "Passer" }).click();
  // Attendre l'enregistrement du choix avant de recharger (sinon la fenêtre de bienvenue revient).
  await expect(page.getByRole("dialog", { name: "Bienvenue dans votre studio" })).toHaveCount(0);
  await context.setOffline(true);
  await page.reload();
  for (const name of ["Dressing", "Tenues", "Créer", "Agenda", "Profil", "Accueil"]) {
    await page.getByRole("navigation", { name: "Navigation principale" }).getByRole("link", { name }).click();
    await expect(page).toHaveURL(/\/fashion-studio\//);
  }
  await page.goto("./dressing/categories/");
  await expect(page.getByText("Vestes & manteaux")).toBeVisible();
  await page.goto("./profil/sauvegarde/");
  await expect(page.getByRole("button", { name: "Sauvegarder mon dressing" })).toBeVisible();
  await page.goto("./page-inconnue/");
  await expect(page.getByRole("heading", { name: "Cette page n'existe pas" })).toBeVisible();
  expect(errors, errors.join("\n")).toEqual([]);
});
