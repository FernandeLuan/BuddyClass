import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../public/", import.meta.url));
const mascotPath = join(root, "images", "buddy-mascot-english-v3.webp");
const flattenBackground = { r: 3, g: 147, b: 249 };
const backgroundSvg = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="buddy-background" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#03cdfc"/>
      <stop offset="48%" stop-color="#0393f9"/>
      <stop offset="100%" stop-color="#0269ec"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#buddy-background)"/>
</svg>
`);
await mkdir(root, { recursive: true });

// Remove transparent padding before scaling. This preserves the original mascot
// artwork and prevents empty side regions from becoming part of the exported icon.
const trimmedMascot = await sharp(mascotPath)
  .trim({
    background: { r: 0, g: 0, b: 0, alpha: 0 },
    threshold: 1,
  })
  .png()
  .toBuffer();

const sourceMetadata = await sharp(trimmedMascot).metadata();
if (!sourceMetadata.width || !sourceMetadata.height) {
  throw new Error("Could not read the trimmed Buddy mascot dimensions.");
}

async function createIcon(size, filename, mascotScale) {
  const targetHeight = Math.round(size * mascotScale);
  const targetWidth = Math.round(
    targetHeight * (sourceMetadata.width / sourceMetadata.height),
  );

  const mascot = await sharp(trimmedMascot)
    .resize({
      width: targetWidth,
      height: targetHeight,
      fit: "fill",
      kernel: "lanczos3",
    })
    .png()
    .toBuffer();

  const iconBackground = await sharp(backgroundSvg)
    .resize(size, size, { fit: "fill" })
    .png()
    .toBuffer();

  const outputPath = join(root, filename);
  await sharp(iconBackground)
    .composite([{ input: mascot, gravity: "centre" }])
    // Explicitly flatten and strip alpha after compositing. Sharp can
    // otherwise retain a four-channel PNG even when the canvas began RGB.
    .flatten({ background: flattenBackground })
    .removeAlpha()
    .png({ palette: false, compressionLevel: 9, adaptiveFiltering: true })
    .toFile(outputPath);

  const metadata = await sharp(outputPath).metadata();
  const valid =
    metadata.width === size &&
    metadata.height === size &&
    metadata.format === "png" &&
    metadata.channels === 3 &&
    metadata.hasAlpha === false;

  if (!valid) {
    throw new Error(
      "Invalid opaque PWA icon generated: " +
        filename +
        " (" +
        JSON.stringify({
          width: metadata.width,
          height: metadata.height,
          format: metadata.format,
          channels: metadata.channels,
          hasAlpha: metadata.hasAlpha,
        }) +
        ")",
    );
  }
}

await Promise.all([
  createIcon(192, "buddy-icon-192-v11.png", 0.90),
  createIcon(512, "buddy-icon-512-v11.png", 0.90),
  createIcon(512, "buddy-icon-maskable-512-v11.png", 0.80),
  createIcon(180, "apple-touch-icon-v11.png", 0.90),
]);

process.stdout.write(
  "PWA v11 icons generated with the original Buddy mascot on an opaque cyan-to-blue gradient background.\n",
);
