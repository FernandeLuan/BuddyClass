import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../public/", import.meta.url));
const mascotPath = join(root, "images", "buddy-mascot-english-v3.webp");
const background = { r: 231, g: 242, b: 252 };
await mkdir(root, { recursive: true });

// Remove transparent padding before scaling. This prevents empty side regions
// from becoming part of the exported iOS artwork.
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
    // Explicitly flatten and strip alpha after compositing. Sharp can
    // otherwise retain a four-channel PNG even when the canvas began RGB.
    .flatten({ background })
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
  createIcon(192, "buddy-icon-192-v10.png", 0.90),
  createIcon(512, "buddy-icon-512-v10.png", 0.90),
  createIcon(512, "buddy-icon-maskable-512-v10.png", 0.80),
  createIcon(180, "apple-touch-icon-v10.png", 0.90),
]);

process.stdout.write(
  "PWA v10 icons generated from trimmed BuddyMascot artwork with an opaque background.\n",
);
