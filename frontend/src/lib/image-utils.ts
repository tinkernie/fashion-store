/**
 * Media helpers for the admin upload surfaces.
 * Canvas reads must use same-origin media paths: the backend origin sends no CORS
 * headers in production, so drawing its absolute URLs onto a canvas taints it.
 */
export function toSameOriginSrc(url: string): string {
  if (!url) return url;
  if (url.startsWith("/")) return url;
  try {
    const u = new URL(url);
    if (u.pathname.startsWith("/media_libm/") || u.pathname.startsWith("/media/")) {
      return u.pathname; // Next.js proxies these, making the file same-origin and canvas-safe
    }
  } catch {
    /* not an absolute URL */
  }
  return url;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous"; // must be set before src
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("تصویر قابل خواندن نیست."));
    img.src = src;
  });
}

export async function cropImageToFile(
  src: string,
  croppedAreaPixels: { x: number; y: number; width: number; height: number },
  opts?: { maxSize?: number; quality?: number; fileName?: string }
): Promise<File> {
  const { maxSize = 1600, quality = 0.92, fileName = "cropped.webp" } = opts ?? {};
  const image = await loadImage(toSameOriginSrc(src));

  const scale = Math.min(1, maxSize / Math.max(croppedAreaPixels.width, croppedAreaPixels.height));
  const outW = Math.round(croppedAreaPixels.width * scale);
  const outH = Math.round(croppedAreaPixels.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable in this browser.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    image,
    croppedAreaPixels.x,
    croppedAreaPixels.y,
    croppedAreaPixels.width,
    croppedAreaPixels.height,
    0,
    0,
    outW,
    outH
  );

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", quality)
  );
  if (!blob) throw new Error("Image export failed.");
  return new File([blob], fileName, { type: "image/webp" });
}
