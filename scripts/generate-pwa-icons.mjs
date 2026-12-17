import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../public/", import.meta.url));
const mascotPath = join(root, "images", "buddy-mascot-english-v3.webp");
const background = "#e7f2fc";
await mkdir(root, { recursive: true });

async function createIcon(size, filename, mascotScale) {
  // Use the exact artwork rendered by BuddyMascot in the app header.
  // No second illustration, gradient frame, border, or decorative overlays.
  const mascot = await sharp(mascotPath)
    .resize({
      width: Math.round(size * mascotScale),
      height: Math.round(size * mascotScale),
      fit: "contain",
      withoutEnlargement: false,
    })
    .png()
    .toBuffer();

  const outputPath = join(root, filename);
  await sharp({
    create: {
      width: size,
      height: size,
      channels: 3,
      background,
    },
  })
    .composite([{ input: mascot, gravity: "centre" }])
    .flatten({ background })
    .removeAlpha()
    .png({ palette: false, compressionLevel: 9, adaptiveFiltering: true })
    .toFile(outputPath);

  const metadata = await sharp(outputPath).metadata();
  if (
    metadata.width !== size ||
    metadata.height !== size ||
    metadata.format !== "png" ||
    metadata.channels !== 3 ||
    metadata.hasAlpha
  ) {
    throw new Error(`Invalid PWA icon generated: ${filename}`);
  }
}

await Promise.all([
  createIcon(192, "buddy-icon-192.png", 0.94),
  createIcon(512, "buddy-icon-512.png", 0.94),
  createIcon(512, "buddy-icon-maskable-512.png", 0.80),
  createIcon(180, "apple-touch-icon.png", 0.94),
]);

process.stdout.write("PWA icons generated from the in-app BuddyMascot artwork.\n");
