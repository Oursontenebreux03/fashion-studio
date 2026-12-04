/**
 * Copie le moteur MediaPipe (WebAssembly, Apache 2.0) dans public/mediapipe/ :
 * le détourage automatique du visage fonctionne ainsi sur le téléphone, sans service externe.
 * Ces fichiers (~15 Mo) ne sont téléchargés qu'à la première utilisation, puis gardés hors ligne.
 */
import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const src = path.join(root, "node_modules", "@mediapipe", "tasks-vision", "wasm");
const dest = path.join(root, "public", "mediapipe");
await mkdir(dest, { recursive: true });
for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) await copyFile(path.join(src, f), path.join(dest, f));
console.log("✓ MediaPipe copié dans public/mediapipe/");
