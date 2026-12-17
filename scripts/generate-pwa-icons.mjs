import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../public/", import.meta.url));
const mascotPath = join(root, "images", "buddy-mascot-english-v3.webp");
await mkdir(root, { recursive: true });

function createBackground(size) {
  return Buffer.from(`<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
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
}

async function createIcon(size, filename, mascotHeightRatio) {
  const mascot = await sharp(mascotPath)
    .resize({
      width: Math.round(size * .62),
      height: Math.round(size * mascotHeightRatio),
      fit: "contain",
      withoutEnlargement: false,
    })
    .png()
    .toBuffer();

  const outputPath = join(root, filename);
  await sharp(createBackground(size))
    .composite([{ input: mascot, gravity: "centre" }])
    .flatten({ background: "#102d46" })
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
    throw new Error(`Invalid or transparent PWA icon generated: ${filename}`);
  }
}

// Standard icons remain prominent. The dedicated maskable icon keeps the
// complete mascot inside the centered 80% safe circle used by launchers.
await Promise.all([
  createIcon(192, "buddy-icon-192.png", .82),
  createIcon(512, "buddy-icon-512.png", .82),
  createIcon(512, "buddy-icon-maskable-512.png", .68),
  createIcon(180, "apple-touch-icon.png", .82),
]);

process.stdout.write("PWA icons generated: 192, 512, maskable 512, and Apple Touch 180 px.\n");
