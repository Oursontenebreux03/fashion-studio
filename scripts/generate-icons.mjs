/**
 * Génère toutes les icônes de l'application à partir d'un logo SVG (cintre minimaliste).
 * Usage : npm run icons
 * Outil : sharp (open source, Apache-2.0) — aucun service en ligne.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(import.meta.dirname, "..");
const CREAM = "#f6f0e7";
const BLUSH = "#ecd2cb";
const MOCHA = "#7a5d4b";
const INK = "#1f1a17";

/** Logo : cintre au trait sur fond crème, avec un cercle rose poudré. `scale` < 1 pour les icônes "maskable". */
function logoSvg({ scale = 1, rounded = true } = {}) {
  const t = (256 * (1 - scale)).toFixed(1);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" ${rounded ? 'rx="112"' : ""} fill="${CREAM}"/>
  <g transform="translate(${t} ${t}) scale(${scale})">
    <circle cx="256" cy="282" r="150" fill="${BLUSH}" opacity="0.75"/>
    <path d="M226 150a30 30 0 1 1 30 30v26" fill="none" stroke="${INK}" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M256 206 L98 322 Q84 334 102 338 H410 Q428 334 414 322 Z" fill="none" stroke="${INK}" stroke-width="14" stroke-linejoin="round"/>
    <circle cx="256" cy="206" r="9" fill="${MOCHA}"/>
  </g>
</svg>`;
}

async function png(svg, size, out) {
  await mkdir(path.dirname(out), { recursive: true });
  await sharp(Buffer.from(svg)).resize(size, size).png({ compressionLevel: 9 }).toFile(out);
  console.log("✓", path.relative(root, out));
}

const standard = logoSvg();
const fullBleed = logoSvg({ rounded: false });
const maskable = logoSvg({ scale: 0.72, rounded: false });

await png(standard, 192, path.join(root, "public/icons/icon-192.png"));
await png(standard, 512, path.join(root, "public/icons/icon-512.png"));
await png(maskable, 512, path.join(root, "public/icons/maskable-512.png"));
await png(maskable, 192, path.join(root, "public/icons/maskable-192.png"));
// iOS arrondit lui-même les coins : fond plein.
await png(fullBleed, 180, path.join(root, "src/app/apple-icon.png"));
await writeFile(path.join(root, "src/app/icon.svg"), standard);
console.log("✓ src/app/icon.svg");
