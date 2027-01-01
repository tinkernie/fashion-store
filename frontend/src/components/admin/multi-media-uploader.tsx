"use client";

import { useState, useRef, useEffect } from "react";
import {
  UploadCloud,
  Image as ImageIcon,
  X,
  Check,
  Loader2,
  Link2,
  Star,
  ArrowRight,
  ArrowLeft,
  Trash2,
  Plus,
  Crop,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { adminApi } from "@/lib/admin-api";
import { getApiErrorMessage } from "@/lib/error-utils";
import ImageCropDialog from "@/components/admin/image-crop-dialog";
import { toSameOriginSrc } from "@/lib/image-utils";

interface MultiMediaUploaderProps {
  values?: string[];
  onChange: (urls: string[]) => void;
  label?: string;
  maxFiles?: number;
  /** Crop frame of the surface that renders these images. */
  aspectRatio?: number;
  cropShape?: "rect" | "round";
}

export default function MultiMediaUploader({
  values = [],
  onChange,
  label = "تصاویر محصول (گالری چندتایی)",
  maxFiles = 20,
  aspectRatio = 3 / 4,
  cropShape = "rect",
}: MultiMediaUploaderProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(null);
  const [activeTab, setActiveTab] = useState<"upload" | "url">("upload");
  const [urlInput, setUrlInput] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const cropResolverRef = useRef<((file: File | null) => void) | null>(null);
  const objectUrlsRef = useRef<string[]>([]);

  const createObjectUrl = (file: File) => {
    const url = URL.createObjectURL(file);
    objectUrlsRef.current.push(url);
    return url;
  };

  // Object URLs are page-lifetime allocations; release them with the component.
  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  /** Opens the cropper and resolves with the exported file, or null when skipped. */
  const askCrop = (source: File | string) =>
    new Promise<File | null>((resolve) => {
      cropResolverRef.current = resolve;
      setCropSrc(typeof source === "string" ? toSameOriginSrc(source) : createObjectUrl(source));
    });

  const settleCrop = (file: File | null) => {
    const resolve = cropResolverRef.current;
    cropResolverRef.current = null;
    setCropSrc(null);
    resolve?.(file);
  };

  const handleFilesSelect = async (files?: FileList | File[] | null) => {
    if (!files || files.length === 0) return;

    const fileArray = Array.from(files);

    // Validate maximum limit
    if (values.length + fileArray.length > maxFiles) {
      toast.error(`حداکثر می‌توانید ${maxFiles} تصویر برای یک محصول آپلود کنید.`);
      return;
    }

    // Validate format and size (supports iPhone HEIC/HEIF and standard web formats)
    const validFiles: File[] = [];
    for (const f of fileArray) {
      const isImage =
        f.type?.startsWith("image/") ||
        ["jpg", "jpeg", "png", "webp", "heic", "heif"].includes(
          f.name.split(".").pop()?.toLowerCase() || ""
        );
      if (!isImage) {
        toast.error(`فایل "${f.name}" تصویر معتبر نیست (فرمت‌های JPG, PNG, WEBP یا HEIC آیفون مجاز است).`);
        continue;
      }
      if (f.size > 20 * 1024 * 1024) {
        toast.error(`حجم فایل "${f.name}" بیشتر از ۲۰ مگابایت است.`);
        continue;
      }
      validFiles.push(f);
    }

    if (validFiles.length === 0) return;

    setIsUploading(true);
    setUploadProgress({ current: 0, total: validFiles.length });

    const newUploadedUrls: string[] = [];
    let completedCount = 0;

    // Cropped one at a time so the progress counter stays truthful.
    for (const file of validFiles) {
      const extension = file.name.split(".").pop()?.toLowerCase() || "";
      const isHeic =
        extension === "heic" || extension === "heif" || file.type === "image/heic" || file.type === "image/heif";

      let toUpload: File | null = file;
      if (isHeic) {
        toast.info("کراپ برای این فرمت پشتیبانی نمی‌شود؛ تصویر بدون تغییر آپلود شد.");
      } else {
        toUpload = await askCrop(file);
      }

      if (toUpload) {
        try {
          const res = await adminApi.uploadImage(toUpload);
          const uploadedUrl = res.image_url || res.url;
          if (uploadedUrl) newUploadedUrls.push(uploadedUrl);
        } catch (e: any) {
          console.error(`Upload failed for ${file.name}:`, e);
          toast.error(getApiErrorMessage(e, `خطا در بارگذاری فایل ${file.name}`));
        }
      }

      completedCount++;
      setUploadProgress({ current: completedCount, total: validFiles.length });
    }

    if (newUploadedUrls.length > 0) {
      onChange([...values, ...newUploadedUrls]);
      toast.success(`${newUploadedUrls.length} تصویر با موفقیت آپلود شد.`);
    }

    setIsUploading(false);
    setUploadProgress(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleRecrop = async (index: number) => {
    const current = values[index];
    if (!current) return;

    const cropped = await askCrop(current);
    if (!cropped) return;

    setIsUploading(true);
    try {
      const res = await adminApi.uploadImage(cropped);
      const uploadedUrl = res.image_url || res.url;
      if (uploadedUrl) {
        // Replace in place so order and the primary flag survive a re-crop.
        const next = [...values];
        next[index] = uploadedUrl;
        onChange(next);
        toast.success("تصویر جدید جایگزین شد.");
      }
    } catch (e: unknown) {
      toast.error(getApiErrorMessage(e, "خطا در جایگزینی تصویر"));
    } finally {
      setIsUploading(false);
    }
  };

  const handleAddUrl = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanUrl = urlInput.trim();
    if (!cleanUrl) return;

    if (!cleanUrl.startsWith("http://") && !cleanUrl.startsWith("https://") && !cleanUrl.startsWith("/")) {
      toast.error("لطفاً آدرس معتبر اینترنتی تصویر را وارد کنید.");
      return;
    }

    if (values.includes(cleanUrl)) {
      toast.error("این تصویر قبلاً اضافه شده است.");
      return;
    }

    const updated = [...values, cleanUrl];
    onChange(updated);
    setUrlInput("");
    toast.success("لینک تصویر به گالری اضافه شد.");
  };

  const handleRemoveImage = (indexToRemove: number) => {
    const updated = values.filter((_, idx) => idx !== indexToRemove);
    onChange(updated);
    toast.info("تصویر از گالری حذف شد.");
  };

  const handleSetAsPrimary = (indexToPrimary: number) => {
    if (indexToPrimary === 0) return;
    const target = values[indexToPrimary];
    const rest = values.filter((_, idx) => idx !== indexToPrimary);
    const updated = [target, ...rest];
    onChange(updated);
    toast.success("این تصویر به عنوان تصویر شاخص (کاور کالا) تنظیم شد.");
  };

  const handleMove = (index: number, direction: "left" | "right") => {
    const newIndex = direction === "left" ? index + 1 : index - 1;
    if (newIndex < 0 || newIndex >= values.length) return;

    const updated = [...values];
    const temp = updated[index];
    updated[index] = updated[newIndex];
    updated[newIndex] = temp;
    onChange(updated);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFilesSelect(e.dataTransfer.files);
    }
  };

  return (
    <div className="space-y-4 text-end" dir="rtl">
      {/* Label and mode toggle */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="space-y-0.5">
          <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
            <ImageIcon aria-hidden="true" className="w-4 h-4 text-amber-700" />
            {label}
          </label>
          <p className="text-[11px] text-muted-foreground">
            اولین تصویر به عنوان عکس شاخص کالا در کاتالوگ و کارت‌ها نمایش داده می‌شود.
          </p>
        </div>

        <div role="group" aria-label="روش افزودن تصویر" className="flex gap-1 bg-card p-0.5 rounded-lg border border-border text-[11px]">
          <button
            type="button"
            aria-pressed={activeTab === "upload"}
            onClick={() => setActiveTab("upload")}
            className={`min-h-10 px-3 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              activeTab === "upload"
                ? "bg-primary text-primary-foreground font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            آپلود مستقیم
          </button>
          <button
            type="button"
            aria-pressed={activeTab === "url"}
            onClick={() => setActiveTab("url")}
            className={`min-h-10 px-3 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              activeTab === "url"
                ? "bg-primary text-primary-foreground font-bold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            افزودن لینک
          </button>
        </div>
      </div>

      {/* Hidden Multi-file input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={(e) => handleFilesSelect(e.target.files)}
        accept="image/*,.heic,.heif,.HEIC,.HEIF"
        multiple
        className="hidden"
      />

      {/* Upload or URL input area */}
      {activeTab === "upload" ? (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => !isUploading && fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-colors flex flex-col items-center justify-center gap-3 ${
            isDragging
              ? "border-amber-500 bg-amber-50"
              : "border-border bg-muted hover:border-primary/30 hover:bg-accent"
          }`}
        >
          {isUploading ? (
            <div className="space-y-2 py-3">
              <Loader2 aria-hidden="true" className="w-8 h-8 text-primary animate-spin mx-auto" />
              <p className="text-xs text-foreground font-bold">
                در حال بارگذاری تصاویر روی سرور...
              </p>
              {uploadProgress && (
                <div className="flex items-center justify-center gap-2 text-[11px] text-amber-700 font-mono" dir="ltr">
                  <span>
                    {uploadProgress.current} / {uploadProgress.total}
                  </span>
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="w-12 h-12 rounded-full bg-muted border border-border flex items-center justify-center text-muted-foreground">
                <UploadCloud aria-hidden="true" className="w-6 h-6 text-amber-700" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold text-foreground">
                  تصاویر را اینجا بکشید یا برای انتخاب دسته‌جمعی کلیک کنید
                </p>
                <p className="text-[11px] text-muted-foreground">
                  انتخاب همزمان چندین تصویر مجاز است (JPG, PNG, WEBP و HEIC آیفون تا ۲۰ مگابایت)
                </p>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="flex gap-2">
          <Input
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddUrl();
              }
            }}
            placeholder="https://example.com/dress-front.jpg"
            className="bg-card border-border h-11 text-xs text-foreground rounded-xl font-sans"
            dir="ltr"
          />
          <Button
            type="button"
            onClick={() => handleAddUrl()}
            disabled={!urlInput.trim()}
            className="h-11 px-4 text-xs font-bold bg-primary text-primary-foreground hover:bg-primary-hover rounded-xl shrink-0"
          >
            <Plus aria-hidden="true" className="w-4 h-4 ms-1" />
            افزودن به گالری
          </Button>
        </div>
      )}

      {/* Image Gallery Grid */}
      {values.length > 0 && (
        <div className="space-y-2 pt-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              گالری کالا: <strong className="text-foreground font-bold">{values.length}</strong> تصویر
            </span>
            <span className="text-[11px] text-muted-foreground">
              با دکمه‌های زیر هر عکس می‌توانید ترتیب و تصویر شاخص را تعیین کنید
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {values.map((url, idx) => {
              const isPrimary = idx === 0;

              return (
                <div
                  key={`${url}-${idx}`}
                  className={`group relative rounded-xl overflow-hidden bg-card border transition-colors flex flex-col ${
                    isPrimary
                      ? "border-primary ring-2 ring-primary/30"
                      : "border-border hover:border-primary/30"
                  }`}
                >
                  {/* Aspect Preview Container */}
                  <div className="relative aspect-[3/4] w-full bg-muted overflow-hidden">
                    <img
                      src={url}
                      alt={`Product image ${idx + 1}`}
                      className="w-full h-full object-cover object-center"
                    />

                    {/* Primary Badge */}
                    {isPrimary && (
                      <div className="absolute top-2 end-2 z-10">
                        <span className="px-2 py-0.5 rounded-md bg-primary text-primary-foreground text-[11px] font-bold flex items-center gap-1">
                          <Star aria-hidden="true" className="w-3 h-3 fill-current" />
                          عکس شاخص
                        </span>
                      </div>
                    )}

                    {/* Index Number Badge */}
                    <div className="absolute top-2 start-2 z-10">
                      <span className="px-1.5 py-0.5 rounded-md bg-black/70 text-white text-[11px] font-mono border border-border">
                        #{idx + 1}
                      </span>
                    </div>

                    {/* Re-crop this image in place */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRecrop(idx);
                      }}
                      className="absolute bottom-2 end-2 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-black/70 hover:bg-black text-white transition-colors opacity-90 hover:opacity-100 z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      title="کراپ مجدد این تصویر"
                      aria-label={`کراپ مجدد تصویر شماره ${idx + 1}`}
                    >
                      <Crop aria-hidden="true" className="w-3.5 h-3.5" />
                    </button>

                    {/* Delete button (top right overlay on non-primary, or corner) */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemoveImage(idx);
                      }}
                      aria-label={`حذف تصویر شماره ${idx + 1}`}
                      className="absolute bottom-2 start-2 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-destructive/90 hover:bg-destructive text-white transition-colors opacity-90 hover:opacity-100 z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      title="حذف این تصویر"
                    >
                      <Trash2 aria-hidden="true" className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Action Bar Beneath Each Image */}
                  <div className="p-1.5 bg-card border-t border-border flex items-center justify-between gap-1 text-[11px]">
                    {/* Make Cover Button */}
                    {!isPrimary ? (
                      <button
                        type="button"
                        onClick={() => handleSetAsPrimary(idx)}
                        className="text-amber-700 hover:text-amber-800 font-bold transition-colors flex items-center gap-0.5 truncate"
                        title="تنظیم به عنوان تصویر اصلی"
                      >
                        <Star aria-hidden="true" className="w-3 h-3" />
                        شاخص
                      </button>
                    ) : (
                      <span className="text-amber-700 font-bold text-[11px]">کاور اصلی</span>
                    )}

                    {/* Order Controls (RTL grid: idx-1 is right, idx+1 is left) */}
                    <div className="flex items-center gap-1 me-auto" dir="rtl">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMove(idx, "right")}
                        className="inline-flex h-10 w-10 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:pointer-events-none rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        title="انتقال به راست (قبل)"
                        aria-label="انتقال تصویر به راست"
                      >
                        <ArrowRight aria-hidden="true" className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === values.length - 1}
                        onClick={() => handleMove(idx, "left")}
                        className="inline-flex h-10 w-10 items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:pointer-events-none rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        title="انتقال به چپ (بعد)"
                        aria-label="انتقال تصویر به چپ"
                      >
                        <ArrowLeft aria-hidden="true" className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Quick Add Card */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="aspect-[3/4] rounded-xl border border-dashed border-border hover:border-amber-300 bg-muted hover:bg-accent flex flex-col items-center justify-center gap-2 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <div className="w-8 h-8 rounded-full bg-muted border border-border flex items-center justify-center">
                <Plus aria-hidden="true" className="w-4 h-4 text-amber-700" />
              </div>
              <span className="text-[11px] font-bold">افزودن تصویر</span>
            </button>
          </div>
        </div>
      )}

      <ImageCropDialog
        open={cropSrc !== null}
        src={cropSrc}
        aspect={aspectRatio}
        cropShape={cropShape}
        title="کراپ تصویر محصول"
        onCancel={() => settleCrop(null)}
        onConfirm={async (file) => settleCrop(file)}
      />
    </div>
  );
}
