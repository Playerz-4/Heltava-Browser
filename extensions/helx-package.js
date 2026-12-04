// .helx package reader — a .helx is a ZIP (manifest.json + resources). Pure Web APIs
// (DataView + DecompressionStream) so the same code runs in the browser and Node tests.
// Supports stored (0) and deflated (8) entries — the two methods ZIP writers emit.
import { validateHelxManifest, manifestToExtension } from "./manifest.js";
import { normalizeCustomization, sanitizeHelxCss } from "./customization.js";

async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
export async function parseZip(arrayBuffer) {
  const buf = new Uint8Array(arrayBuffer), view = new DataView(arrayBuffer);
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0 && i >= buf.length - 22 - 65536; i--) if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("Not a ZIP archive (no end-of-central-directory).");
  const count = view.getUint16(eocd + 10, true);
  let off = view.getUint32(eocd + 16, true);
  const files = new Map();
  for (let n = 0; n < count; n++) {
    if (view.getUint32(off, true) !== 0x02014b50) throw new Error("Corrupt ZIP central directory.");
    const method = view.getUint16(off + 10, true);
    const size = view.getUint32(off + 20, true);
    const nameLen = view.getUint16(off + 28, true), extraLen = view.getUint16(off + 30, true), commentLen = view.getUint16(off + 32, true);
    const localOff = view.getUint32(off + 42, true);
    const name = new TextDecoder().decode(buf.subarray(off + 46, off + 46 + nameLen));
    const lNameLen = view.getUint16(localOff + 26, true), lExtraLen = view.getUint16(localOff + 28, true);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(dataStart, dataStart + size);
    files.set(name, method === 0 ? raw : method === 8 ? await inflateRaw(raw) : (() => { throw new Error(`Unsupported ZIP compression method ${method} for ${name}`); })());
    off += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}
export async function parseHelx(arrayBuffer) {
  const files = await parseZip(arrayBuffer);
  const manifestBytes = files.get("manifest.json");
  if (!manifestBytes) throw new Error(".helx package has no manifest.json at its root.");
  let manifest;
  try { manifest = JSON.parse(new TextDecoder().decode(manifestBytes)); }
  catch { throw new Error("manifest.json is not valid JSON."); }
  const { valid, errors } = validateHelxManifest(manifest);
  if (!valid) throw new Error("Invalid .helx manifest: " + errors.join("; "));
  const extension = manifestToExtension(manifest);
  const customization = normalizeCustomization(manifest);
  let css = null;
  if (customization?.css) {
    const cssBytes = files.get(customization.css);
    if (!cssBytes) throw new Error(`.helx customization references missing file: ${customization.css}`);
    css = sanitizeHelxCss(new TextDecoder().decode(cssBytes));
    extension.customCss = css; // sanitized shell CSS, applied only while enabled
  }
  return { manifest, extension, customization, css, fileList: [...files.keys()] };
}
