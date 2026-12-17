import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../public/", import.meta.url));
const mascotPath = join(root, "images", "buddy-mascot-english-v3.webp");
await mkdir(root, { recursive: true });

async function loadMascotWithoutBlackSideBands() {
  const { data, info } = await sharp(mascotPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  const isDark = (x, y) => {
    const offset = (y * width + x) * channels;
    return data[offset + 3] > 200
      && data[offset] < 48
      && data[offset + 1] < 48
      && data[offset + 2] < 48;
  };

  // The source artwork contains solid, vertical black bands on both sides.
  // Detect only columns with a long uninterrupted dark run so dark details
  // such as the mascot's eyes, headphones, and outlines are preserved.
  const bandColumns = new Uint8Array(width);
  const minimumRun = Math.round(height * 0.30);
  for (let x = 0; x < width; x += 1) {
    let run = 0;
    let longestRun = 0;
    for (let y = 0; y < height; y += 1) {
      if (isDark(x, y)) {
        run += 1;
        longestRun = Math.max(longestRun, run);
      } else {
        run = 0;
      }
    }
    if (longestRun >= minimumRun) bandColumns[x] = 1;
  }

  const removedColumns = bandColumns.reduce((total, marked) => total + marked, 0);
  if (removedColumns < Math.max(2, Math.round(width * 0.02))) {
    throw new Error(
      "The Buddy mascot source no longer contains detectable vertical black bands; review the PWA icon before deploying.",
    );
  }

  // Make the detected black pixels transparent. The generated blue background
  // then shows through instead of the black bars.
  for (let x = 0; x < width; x += 1) {
    if (!bandColumns[x]) continue;
    for (let y = 0; y < height; y += 1) {
      if (!isDark(x, y)) continue;
      const offset = (y * width + x) * channels;
      data[offset + 3] = 0;
    }
  }

  process.stdout.write(
    `Removed vertical black bands from ${removedColumns} mascot source columns.\\n`,
  );
  return sharp(data, { raw: info }).png().toBuffer();
}

const cleanedMascot = await loadMascotWithoutBlackSideBands();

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
  const mascot = await sharp(cleanedMascot)
    .resize({ width: Math.round(size * .68), height: Math.round(size * .90), fit: "contain", withoutEnlargement: false })
    .png()
    .toBuffer();
  await sharp(background)
    .composite([{ input: mascot, gravity: "centre" }])
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toFile(join(root, filename));
}

await Promise.all([
  createIcon(192, "buddy-icon-192.png"),
  createIcon(512, "buddy-icon-512.png"),
  createIcon(180, "apple-touch-icon.png"),
]);
process.stdout.write("PWA icons generated from the cleaned Buddy Class mascot (192, 512, and 180 px).\\n");
