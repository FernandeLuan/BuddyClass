import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../public/", import.meta.url));
const mascotPath = join(root, "images", "buddy-mascot-english-v3.webp");
await mkdir(root, { recursive: true });

async function createIcon(size, filename) {
  const background = Buffer.from(`<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#102d46"/>
        <stop offset="1" stop-color="#3e83b2"/>
      </linearGradient>
      <radialGradient id="glow">
        <stop offset="0" stop-color="#82dff2" stop-opacity=".22"/>
        <stop offset="1" stop-color="#82dff2" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="${size}" height="${size}" fill="url(#bg)"/>
    <circle cx="${size * .80}" cy="${size * .18}" r="${size * .30}" fill="url(#glow)"/>
    <circle cx="${size * .16}" cy="${size * .83}" r="${size * .32}" fill="url(#glow)"/>
  </svg>`);

  const metadata = await sharp(mascotPath).metadata();
  if (!metadata.width || !metadata.height) {
    throw new Error("Could not read Buddy mascot dimensions.");
  }

  // The v3 mascot asset contains two black vertical strips in its far left/right
  // margins. Clear only those margins before resizing so the app background shows
  // through; the central mascot artwork remains untouched.
  const sideStripMask = Buffer.from(`<svg width="${metadata.width}" height="${metadata.height}" xmlns="http://www.w3.org/2000/svg">
    <rect x="0" y="0" width="${Math.round(metadata.width * .16)}" height="${metadata.height}" fill="#fff"/>
    <rect x="${Math.round(metadata.width * .84)}" y="0" width="${metadata.width - Math.round(metadata.width * .84)}" height="${metadata.height}" fill="#fff"/>
  </svg>`);
  const cleanedMascot = await sharp(mascotPath)
    .ensureAlpha()
    .composite([{ input: sideStripMask, blend: "dest-out" }])
    .png()
    .toBuffer();

  const mascot = await sharp(cleanedMascot)
    .resize({ width: Math.round(size * .68), height: Math.round(size * .90), fit: "contain", withoutEnlargement: false })
    .png()
    .toBuffer();
  const outputPath = join(root, filename);
  await sharp(background)
    .composite([{ input: mascot, gravity: "centre" }])
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toFile(outputPath);

  // Verify the cleanup directly on the mascot alpha channel, away from its silhouette.
  const cleanedPixels = await sharp(cleanedMascot).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (const relativeX of [.08, .12, .88, .92]) {
    for (const relativeY of [.10, .50, .90]) {
      const pixelX = Math.min(cleanedPixels.info.width - 1, Math.round(cleanedPixels.info.width * relativeX));
      const pixelY = Math.min(cleanedPixels.info.height - 1, Math.round(cleanedPixels.info.height * relativeY));
      const offset = (pixelY * cleanedPixels.info.width + pixelX) * cleanedPixels.info.channels;
      const alpha = cleanedPixels.data[offset + 3];
      if (alpha > 8) {
        throw new Error(`PWA mascot side-strip cleanup missed x=${pixelX}, y=${pixelY} in ${filename}.`);
      }
    }
  }
}

await Promise.all([
  createIcon(192, "buddy-icon-192.png"),
  createIcon(512, "buddy-icon-512.png"),
  createIcon(180, "apple-touch-icon.png"),
]);
process.stdout.write("PWA icons generated from the cleaned Buddy Class mascot (192, 512, and 180 px).\n");
