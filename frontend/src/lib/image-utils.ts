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

function getRotatedDimensions(width: number, height: number, rotation: number) {
  const rotRad = (rotation * Math.PI) / 180;
  return {
    width: Math.abs(Math.cos(rotRad) * width) + Math.abs(Math.sin(rotRad) * height),
    height: Math.abs(Math.sin(rotRad) * width) + Math.abs(Math.cos(rotRad) * height),
  };
}

export async function cropImageToFile(
  src: string,
  croppedAreaPixels: { x: number; y: number; width: number; height: number },
  opts?: { maxSize?: number; quality?: number; fileName?: string; rotation?: number }
): Promise<File> {
  const { maxSize = 1600, quality = 0.92, fileName = "cropped.webp", rotation = 0 } = opts ?? {};
  const image = await loadImage(toSameOriginSrc(src));

  const normalizedRotation = ((rotation % 360) + 360) % 360;
  let source: CanvasImageSource = image;
  let sourceW = image.naturalWidth || image.width;
  let sourceH = image.naturalHeight || image.height;

  // react-easy-crop reports croppedAreaPixels inside the rotated bounding box.
  if (normalizedRotation !== 0) {
    const bBox = getRotatedDimensions(sourceW, sourceH, normalizedRotation);
    const rotCanvas = document.createElement("canvas");
    rotCanvas.width = Math.round(bBox.width);
    rotCanvas.height = Math.round(bBox.height);
    const rCtx = rotCanvas.getContext("2d");
    if (!rCtx) throw new Error("Canvas is unavailable in this browser.");
    rCtx.imageSmoothingQuality = "high";
    rCtx.translate(rotCanvas.width / 2, rotCanvas.height / 2);
    rCtx.rotate((normalizedRotation * Math.PI) / 180);
    rCtx.translate(-sourceW / 2, -sourceH / 2);
    rCtx.drawImage(image, 0, 0);
    source = rotCanvas;
    sourceW = rotCanvas.width;
    sourceH = rotCanvas.height;
  }

  const srcX = Math.max(0, Math.min(Math.round(croppedAreaPixels.x), sourceW - 1));
  const srcY = Math.max(0, Math.min(Math.round(croppedAreaPixels.y), sourceH - 1));
  const srcW = Math.max(1, Math.min(Math.round(croppedAreaPixels.width), sourceW - srcX));
  const srcH = Math.max(1, Math.min(Math.round(croppedAreaPixels.height), sourceH - srcY));

  const scale = Math.min(1, maxSize / Math.max(srcW, srcH));
  const outW = Math.max(1, Math.round(srcW * scale));
  const outH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable in this browser.");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, srcX, srcY, srcW, srcH, 0, 0, outW, outH);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", quality)
  );
  if (!blob) throw new Error("Image export failed.");
  return new File([blob], fileName, { type: "image/webp" });
}
