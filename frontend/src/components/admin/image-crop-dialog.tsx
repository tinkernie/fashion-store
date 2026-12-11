"use client";

import { useCallback, useEffect, useState } from "react";
import Cropper, { Area } from "react-easy-crop";
import { Loader2, RotateCw, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cropImageToFile } from "@/lib/image-utils";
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

  // Every open starts from a neutral crop, never the previous image's framing.
  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- every open must start from a neutral frame, not the previous image's
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setRotation(0);
    setCroppedAreaPixels(null);
  }, [open, src]);

  const onCropComplete = useCallback((_area: Area, areaPixels: Area) => {
    setCroppedAreaPixels(areaPixels);
  }, []);

  const handleConfirm = async () => {
    if (!src || !croppedAreaPixels) return;
    setIsSaving(true);
    try {
      const file = await cropImageToFile(src, croppedAreaPixels, { maxSize: maxOutputSize });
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
        className="bg-[#0f0f0f] border border-white/10 text-white w-[95vw] sm:max-w-2xl p-6 max-h-[92vh] overflow-y-auto z-[80]"
        dir="rtl"
      >
        <DialogHeader className="border-b border-white/10 pb-4">
          <DialogTitle className="text-base font-black flex items-center gap-2">{title}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4 mt-2">
          <div className="relative h-[300px] sm:h-[380px] bg-black rounded-2xl overflow-hidden border border-white/10 [touch-action:none]">
            {src && (
              <Cropper
                image={src}
                crop={crop}
                zoom={zoom}
                rotation={rotation}
                aspect={aspect}
                cropShape={cropShape}
                showGrid
                zoomWithScroll
                objectFit="contain"
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={onCropComplete}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="text-[11px] font-bold text-gray-300 shrink-0" htmlFor="crop-zoom">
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
              className="flex-1 min-w-[140px] accent-[#0082CA] cursor-pointer"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                aria-label="چرخش ۹۰ درجه"
                className="h-9 px-3 rounded-xl border border-white/10 bg-white/5 text-gray-300 hover:text-white hover:bg-white/10 text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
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
                className="h-9 px-3 rounded-xl border border-white/10 bg-white/5 text-gray-300 hover:text-white hover:bg-white/10 text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                بازنشانی
              </button>
            </div>
          </div>

          {croppedAreaPixels && (
            <p className="text-[10px] text-gray-400 font-mono" dir="ltr">
              {toPersianDigits(outputWidth)} × {toPersianDigits(outputHeight)}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
            <Button
              type="button"
              onClick={onCancel}
              disabled={isSaving}
              variant="ghost"
              className="h-10 px-4 rounded-xl text-xs text-gray-300 hover:text-white hover:bg-white/10"
            >
              انصراف
            </Button>
            <Button
              type="button"
              onClick={handleConfirm}
              disabled={isSaving || !croppedAreaPixels}
              className="h-10 px-5 rounded-xl bg-[#0082CA] hover:bg-[#006CA8] text-white text-xs font-bold flex items-center gap-2"
            >
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              ذخیره تصویر
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
