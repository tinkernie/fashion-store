"use client";

import { useCallback, useEffect, useState } from "react";
import Cropper, { Area, MediaSize } from "react-easy-crop";
import { Loader2, RotateCw, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cropImageToFile, toSameOriginSrc } from "@/lib/image-utils";
import { toPersianDigits } from "@/lib/price-utils";

interface ImageCropDialogProps {
  open: boolean;
  src: string | null;
  /** 3/4 for products, 1 for categories, 16/9 for banners, 4/3 for collection covers. */
  aspect: number;
  cropShape?: "rect" | "round";
  title?: string;
  maxOutputSize?: number;
  onCancel: () => void;
  onConfirm: (file: File) => Promise<void> | void;
}

export default function ImageCropDialog({
  open,
  src,
  aspect,
  cropShape = "rect",
  title = "کراپ تصویر",
  maxOutputSize = 1600,
  onCancel,
  onConfirm,
}: ImageCropDialogProps) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [frameMode, setFrameMode] = useState<"full" | "target">("full");
  const [imageAspect, setImageAspect] = useState<number | null>(null);

  // Every open starts from a neutral crop, never the previous image's framing.
  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- every open must start from a neutral frame, not the previous image's
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setRotation(0);
    setCroppedAreaPixels(null);
    setFrameMode("full");
    setImageAspect(null);
  }, [open, src]);

  const handleMediaLoaded = useCallback((media: MediaSize) => {
    if (media.naturalWidth > 0 && media.naturalHeight > 0) {
      setImageAspect(media.naturalWidth / media.naturalHeight);
    }
  }, []);

  // Read the source ratio before mounting the cropper so the full frame opens
  // already at the image's own aspect instead of snapping on the first frame.
  useEffect(() => {
    if (!open || !src) return;
    let cancelled = false;
    const probe = new Image();
    probe.onload = () => {
      if (!cancelled && probe.naturalWidth > 0 && probe.naturalHeight > 0) {
        setImageAspect(probe.naturalWidth / probe.naturalHeight);
      }
    };
    // Unreadable source still opens the cropper at the target ratio; the
    // Cropper's own error path reports the failure from there.
    probe.onerror = () => {
      if (!cancelled) setImageAspect(aspect);
    };
    probe.src = toSameOriginSrc(src);
    return () => {
      cancelled = true;
    };
  }, [open, src, aspect]);

  // Full frame follows the source image so zoom 1 shows every corner; the
  // target frame keeps the surface ratio. Rotation swaps the image's axes.
  const quarterTurn = Math.abs(rotation) % 180 === 90;
  const fullAspect = imageAspect ? (quarterTurn ? 1 / imageAspect : imageAspect) : aspect;
  const activeAspect = frameMode === "full" ? fullAspect : aspect;
  const showRoundShape = cropShape === "round" && Math.abs(activeAspect - 1) < 0.01;
  const canMountCropper = Boolean(src) && (frameMode === "target" || imageAspect !== null);

  const switchFrameMode = (mode: "full" | "target") => {
    setFrameMode(mode);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
  };

  const onCropComplete = useCallback((_area: Area, areaPixels: Area) => {
    setCroppedAreaPixels(areaPixels);
  }, []);

  const handleConfirm = async () => {
    if (!src || !croppedAreaPixels) return;
    setIsSaving(true);
    try {
      const file = await cropImageToFile(src, croppedAreaPixels, {
        maxSize: maxOutputSize,
        rotation,
      });
      await onConfirm(file);
    } catch (err: unknown) {
      const isCors = err instanceof DOMException && err.name === "SecurityError";
      toast.error(
        isCors
          ? "امکان کراپ این تصویر وجود ندارد (محدودیت دامنه)."
          : "کراپ این تصویر ممکن نشد. تصویر را بدون تغییر آپلود کنید."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const outputWidth = croppedAreaPixels
    ? Math.round(Math.min(1, maxOutputSize / Math.max(croppedAreaPixels.width, croppedAreaPixels.height)) * croppedAreaPixels.width)
    : 0;
  const outputHeight = croppedAreaPixels
    ? Math.round(Math.min(1, maxOutputSize / Math.max(croppedAreaPixels.width, croppedAreaPixels.height)) * croppedAreaPixels.height)
    : 0;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !isSaving && onCancel()}>
      <DialogContent
        className="w-[95vw] sm:max-w-2xl max-h-[92vh] overflow-y-auto z-[80]"
        dir="rtl"
      >
        <DialogHeader aria-hidden="true" className="border-b border-border pb-4">
          <DialogTitle aria-hidden="true" className="text-base font-bold flex items-center gap-2">{title}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 mt-2">
          <div className="relative h-[300px] sm:h-[380px] bg-black rounded-2xl overflow-hidden border border-border [touch-action:none]">
            {src && canMountCropper && (
              <Cropper
                image={src}
                crop={crop}
                zoom={zoom}
                rotation={rotation}
                aspect={activeAspect}
                cropShape={showRoundShape ? "round" : "rect"}
                showGrid
                zoomWithScroll
                objectFit="contain"
                onMediaLoaded={handleMediaLoaded}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={onCropComplete}
              />
            )}
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex gap-1 bg-card p-0.5 rounded-lg border border-border text-[11px]" role="group" aria-label="نوع قاب کراپ">
              <button
                type="button"
                onClick={() => switchFrameMode("full")}
                aria-pressed={frameMode === "full"}
                className={`min-h-10 px-3 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  frameMode === "full" ? "bg-primary text-primary-foreground font-bold" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                تمام تصویر
              </button>
              <button
                type="button"
                onClick={() => switchFrameMode("target")}
                aria-pressed={frameMode === "target"}
                className={`min-h-10 px-3 rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  frameMode === "target" ? "bg-primary text-primary-foreground font-bold" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                قاب نسبت هدف
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground leading-relaxed">
              در «تمام تصویر» کل تصویر داخل قاب است؛ برای بریدن بخشی، بزرگ‌نمایی کنید.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="text-[11px] font-bold text-foreground shrink-0" htmlFor="crop-zoom">
              بزرگ‌نمایی
            </label>
            <input
              id="crop-zoom"
              type="range"
              min={1}
              max={3}
              step={0.01}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="flex-1 min-w-[140px] accent-primary cursor-pointer"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                aria-label="چرخش ۹۰ درجه"
                className="h-10 px-3 rounded-xl border border-border bg-muted text-foreground hover:text-foreground hover:bg-accent text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <RotateCw aria-hidden="true" className="w-3.5 h-3.5" />
                چرخش ۹۰°
              </button>
              <button
                type="button"
                onClick={() => {
                  setCrop({ x: 0, y: 0 });
                  setZoom(1);
                  setRotation(0);
                }}
                aria-label="بازنشانی کراپ"
                className="h-10 px-3 rounded-xl border border-border bg-muted text-foreground hover:text-foreground hover:bg-accent text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <RotateCcw aria-hidden="true" className="w-3.5 h-3.5" />
                بازنشانی
              </button>
            </div>
          </div>

          {croppedAreaPixels && (
            <p className="text-[11px] text-muted-foreground font-mono" dir="ltr">
              {toPersianDigits(outputWidth)} × {toPersianDigits(outputHeight)}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              onClick={onCancel}
              disabled={isSaving}
              variant="ghost"
              className="h-10 px-4 rounded-xl text-xs text-foreground hover:text-foreground hover:bg-accent"
            >
              انصراف
            </Button>
            <Button
              type="button"
              onClick={handleConfirm}
              disabled={isSaving || !croppedAreaPixels}
              className="h-10 px-5 rounded-xl bg-primary hover:bg-primary-hover text-primary-foreground text-xs font-bold flex items-center gap-2"
            >
              {isSaving && <Loader2 aria-hidden="true" className="w-3.5 h-3.5 animate-spin" />}
              ذخیره تصویر
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
