import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = resolve(root, "scripts/assets/buddy-mascot.webp.base64");
const destination = resolve(root, "public/images/buddy-mascot.webp");

const encoded = (await readFile(source, "utf8")).replace(/\s+/g, "");
if (!encoded || encoded.length % 4 !== 0) {
  throw new Error("The Buddy WebP source is incomplete or has invalid Base64 length.");
}

for (let i = 0; i < encoded.length; i += 17000) {
  const chunk = encoded.slice(i, i + 17000);
  const chunkHash = createHash("sha256").update(chunk).digest("hex");
  console.log(`Buddy Base64 chunk ${i}: ${chunkHash}`);
}

const image = Buffer.from(encoded, "base64");
if (image.toString("ascii", 0, 4) !== "RIFF" || image.toString("ascii", 8, 12) !== "WEBP") {
  throw new Error("The Buddy mascot asset is not a valid WebP image.");
}

await mkdir(dirname(destination), { recursive: true });
await writeFile(destination, image);
const sha256 = createHash("sha256").update(image).digest("hex");
console.log(`Prepared static Buddy WebP: ${image.length.toLocaleString()} bytes; SHA-256 ${sha256}`);
