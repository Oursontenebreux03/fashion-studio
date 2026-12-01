/**
 * Construit l'app comme sur GitHub Pages (dans un sous-dossier /fashion-studio/)
 * et la place dans .subpath-preview/ pour la tester localement : npm run test:subpath
 */
import { execSync } from "node:child_process";
import { cpSync, rmSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const base = "/fashion-studio";
execSync("npm run build", { cwd: root, stdio: "inherit", env: { ...process.env, NEXT_PUBLIC_BASE_PATH: base } });
const target = path.join(root, ".subpath-preview", base.slice(1));
rmSync(path.join(root, ".subpath-preview"), { recursive: true, force: true });
cpSync(path.join(root, "out"), target, { recursive: true });
console.log(`✓ Copie prête : .subpath-preview${base}/`);
