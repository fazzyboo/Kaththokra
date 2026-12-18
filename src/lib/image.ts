/*
  On-phone image prep (SRS DX-1, DX-8): accept JPEG/PNG/WebP ≤ 5 MB, resize the long edge to
  1024 px and re-encode as JPEG ≤ 350 KB (good enough for Gemini, still small on 3G). Drawing to a canvas also drops EXIF (location, device).
*/
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];

export type PreparedImage = { blob: Blob; url: string; width: number; height: number; bytes: number };

export type ImageError = "type" | "size" | "decode";

export const MAX_EDGE_PX = 1024;
export const TARGET_BYTES = 350 * 1024;

/** Draw any image source onto a canvas at ≤ MAX_EDGE_PX and encode it as JPEG ≤ TARGET_BYTES. */
async function toJpeg(src: CanvasImageSource, width: number, height: number): Promise<PreparedImage | null> {
  const scale = Math.min(1, MAX_EDGE_PX / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(src, 0, 0, w, h);

  let quality = 0.85;
  let blob: Blob | null = null;
  while (quality >= 0.4) {
    blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
    if (blob && blob.size <= TARGET_BYTES) break;
    quality -= 0.1;
  }
  if (!blob) return null;
  return { blob, url: URL.createObjectURL(blob), width: w, height: h, bytes: blob.size };
}

export async function prepareImage(file: File): Promise<PreparedImage | ImageError> {
  if (!ACCEPTED.includes(file.type)) return "type";
  if (file.size > MAX_UPLOAD_BYTES) return "size";
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return "decode";
  }
  const out = await toJpeg(bitmap, bitmap.width, bitmap.height);
  bitmap.close();
  return out ?? "decode";
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image load failed"));
    img.src = url;
  });
}

/**
 * The sample photo as a JPEG (Gemini doesn't take SVG): /sample-leaf.jpg when it is deployed,
 * otherwise SAMPLE_LEAF rendered to a canvas.
 */
export async function sampleLeafBlob(): Promise<PreparedImage | ImageError> {
  try {
    const res = await fetch("/sample-leaf.jpg", { cache: "force-cache" });
    const type = res.headers.get("content-type") ?? "";
    if (res.ok && type.startsWith("image/")) {
      const file = new File([await res.blob()], "sample-leaf.jpg", { type: "image/jpeg" });
      const prepared = await prepareImage(file);
      if (typeof prepared !== "string") return prepared;
    }
  } catch {
    /* fall back to the drawn leaf */
  }
  try {
    const img = await loadImage(SAMPLE_LEAF);
    // The SVG has only a 4:3 viewBox (no intrinsic size), so draw it at a fixed 800×600.
    const out = await toJpeg(img, 800, 600);
    return out ?? "decode";
  } catch {
    return "decode";
  }
}

/** A drawn sample leaf so the flow can be demoed on a laptop without a camera. */
export const SAMPLE_LEAF =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#8a7a55"/><rect width="400" height="300" fill="#6f8f4e" opacity=".35"/><path d="M20 250C120 170 260 80 390 40 330 120 220 220 40 262z" fill="#5d9a3f"/><path d="M30 255C150 180 270 100 380 46" stroke="#3f7a2a" stroke-width="3" fill="none"/><g fill="#d8d2b8" stroke="#7a4b23" stroke-width="3"><ellipse cx="150" cy="190" rx="16" ry="7" transform="rotate(-30 150 190)"/><ellipse cx="230" cy="140" rx="20" ry="8" transform="rotate(-32 230 140)"/><ellipse cx="300" cy="100" rx="13" ry="6" transform="rotate(-34 300 100)"/></g></svg>`,
  );
