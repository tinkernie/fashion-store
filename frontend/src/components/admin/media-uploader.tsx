"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { UploadCloud, Image as ImageIcon, X, Check, Loader2, Link2, AlertTriangle, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { adminApi } from "@/lib/admin-api";
import { getApiErrorMessage } from "@/lib/error-utils";
import ImageCropDialog from "@/components/admin/image-crop-dialog";
import { toSameOriginSrc } from "@/lib/image-utils";

interface MediaUploaderProps {
  value?: string;
  onChange: (url: string) => void;
  label?: string;
  helperText?: string;
  aspectRatio?: "square" | "portrait" | "banner" | "collection";
  requiredLandscape?: boolean;
  cropShape?: "rect" | "round";
  /** Hand the cropped File back instead of uploading it (Django ImageField surfaces). */
  returnFile?: boolean;
  onFileReady?: (file: File | null) => void;
}

const ASPECT_VALUES = {
  square: 1,
  portrait: 3 / 4,
  banner: 16 / 9,
  collection: 4 / 3,
} as const;

interface ImageDimensionMeta {
  width: number;
  height: number;
  isLandscape: boolean;
  ratio: number;
}

export default function MediaUploader({
  value,
  onChange,
  label = "تصویر محصول / بنر",
  helperText,
  aspectRatio = "portrait",
  requiredLandscape,
  cropShape = "rect",
  returnFile = false,
  onFileReady,
}: MediaUploaderProps) {
  const isBannerMode = aspectRatio === "banner" || requiredLandscape === true;
  // Banner-mode uploads are always cropped to 16:9, so orientation is fixed before commit.
  const cropAspect = isBannerMode ? ASPECT_VALUES.banner : ASPECT_VALUES[aspectRatio];
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [activeTab, setActiveTab] = useState<"upload" | "url">("upload");
  const [urlInput, setUrlInput] = useState(value || "");
  const [imageMeta, setImageMeta] = useState<ImageDimensionMeta | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);
  const urlInspectSeq = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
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

  // Helper to inspect image dimensions from either File or URL
  const inspectDimensions = useCallback((src: string | File): Promise<ImageDimensionMeta> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      let objectUrl: string | null = null;

      img.onload = () => {
        const width = img.naturalWidth || img.width;
        const height = img.naturalHeight || img.height;
        const isLandscape = width > height;
        const ratio = height > 0 ? Number((width / height).toFixed(2)) : 1;

        if (objectUrl) {
          URL.revokeObjectURL(objectUrl);
        }
        resolve({ width, height, isLandscape, ratio });
      };

      img.onerror = () => {
        if (objectUrl) {
          URL.revokeObjectURL(objectUrl);
        }
        reject(new Error("Failed to load image"));
      };

      if (typeof src === "string") {
        img.src = src;
      } else {
        objectUrl = URL.createObjectURL(src);
        img.src = objectUrl;
      }
    });
  }, []);

  // Inspect initial/changed value
  useEffect(() => {
    if (value && typeof value === "string" && value.trim()) {
      setUrlInput(value);
      inspectDimensions(value)
        .then((meta) => setImageMeta(meta))
        .catch(() => setImageMeta(null));
    } else {
      setImageMeta(null);
    }
  }, [value, inspectDimensions]);

  const uploadFile = async (file: File) => {
    if (returnFile) {
      onFileReady?.(file);
      const previewUrl = createObjectUrl(file);
      onChange(previewUrl);
      setUrlInput(previewUrl);
      setImageMeta(null);
      return;
    }

    setIsUploading(true);
    try {
      const res = await adminApi.uploadImage(file);
      const uploadedUrl = res.image_url || res.url;
      onChange(uploadedUrl);
      setUrlInput(uploadedUrl);

      // Server returns converted WebP dimensions directly
      if (res.width && res.height) {
        const isLandscape = res.width > res.height;
        const ratio = res.height > 0 ? Number((res.width / res.height).toFixed(2)) : 1;
        const serverMeta: ImageDimensionMeta = {
          width: res.width,
          height: res.height,
          isLandscape,
          ratio,
        };
        setImageMeta(serverMeta);

        if (isBannerMode && !isLandscape) {
          toast.warning("هشدار: تصویر بنر بارگذاری شده افقی نیست. برای نمایش ایده‌آل بنر، از تصویر افقی ۱۶:۹ استفاده فرمایید.");
        }
      }

      toast.success("تصویر با موفقیت در سرور ذخیره شد.");
    } catch (e: any) {
      console.error("Upload failed:", e);
      toast.error(getApiErrorMessage(e, "خطا در بارگذاری تصویر روی سرور"));
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleFileSelect = async (file?: File) => {
    if (!file) return;

    // Validate type & size (supports iPhone HEIC/HEIF and standard web formats)
    const isImage = file.type?.startsWith("image/") ||
      ["jpg", "jpeg", "png", "webp", "heic", "heif"].includes(file.name.split(".").pop()?.toLowerCase() || "");
    if (!isImage) {
      toast.error("لطفاً فقط فایل تصویری (JPG, PNG, WEBP یا HEIC آیفون) انتخاب نمایید.");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast.error("حجم فایل نباید بیش از ۲۰ مگابایت باشد.");
      return;
    }

    // Browsers cannot draw HEIC into a canvas: upload it untouched rather than block.
    const extension = file.name.split(".").pop()?.toLowerCase() || "";
    if (extension === "heic" || extension === "heif" || file.type === "image/heic" || file.type === "image/heif") {
      if (isBannerMode) {
        try {
          const meta = await inspectDimensions(file);
          if (!meta.isLandscape) {
            toast.error("بنر باید افقی باشد (عرض بیشتر از ارتفاع). این تصویر عمودی یا مربعی است.");
            if (fileInputRef.current) fileInputRef.current.value = "";
            return;
          }
        } catch {
          // Browsers cannot decode HEIC; the server reports final dimensions after conversion.
        }
      }
      toast.info("کراپ برای این فرمت پشتیبانی نمی‌شود؛ تصویر بدون تغییر آپلود شد.");
      await uploadFile(file);
      return;
    }

    // Cropping fixes orientation, so an off-ratio banner is a hint, not a rejection.
    try {
      const meta = await inspectDimensions(file);
      setImageMeta(meta);
      if (isBannerMode && !meta.isLandscape) {
        toast.info("این تصویر افقی نیست. با کراپ ۱۶:۹ می‌توانید بخش افقی مورد نظر را انتخاب کنید.");
      }
    } catch {
      // If client dimension reading fails, still allow cropping to proceed
    }

    setCropSrc(createObjectUrl(file));
  };

  const closeCrop = () => {
    setCropSrc(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleCropConfirm = async (file: File) => {
    await uploadFile(file);
    closeCrop();
  };

  const handleCropExisting = () => {
    if (!value) return;
    setCropSrc(toSameOriginSrc(value));
  };

  const handleUrlChange = async (newUrl: string) => {
    setUrlInput(newUrl);
    setUrlError(null);
    const seq = ++urlInspectSeq.current;

    if (!newUrl.trim()) {
      onChange("");
      setImageMeta(null);
      return;
    }

    if (!isBannerMode) onChange(newUrl);

    try {
      const meta = await inspectDimensions(newUrl.trim());
      if (seq !== urlInspectSeq.current) return;
      setImageMeta(meta);

      if (isBannerMode) {
        if (!meta.isLandscape) {
          setUrlError("تصویر انتخاب‌شده عمودی یا مربعی است. بنر فقط تصویر افقی (عرض بیشتر از ارتفاع) را می‌پذیرد.");
          return;
        }
        onChange(newUrl.trim());
      }
    } catch {
      if (seq !== urlInspectSeq.current) return;
      setImageMeta(null);
      if (isBannerMode) {
        setUrlError("ابعاد تصویر از این آدرس خوانده نشد. از درست بودن لینک و افقی بودن تصویر مطمئن شوید.");
      }
    }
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
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  };

  const getAspectClass = () => {
    if (aspectRatio === "square") return "aspect-square max-w-[200px]";
    if (isBannerMode) return "aspect-[16/9] w-full";
    if (aspectRatio === "collection") return "aspect-[4/3] w-full max-w-[280px]";
    return "aspect-[3/4] max-w-[180px]";
  };

  return (
    <div className="space-y-3 text-end" dir="rtl">
      {/* Label and mode toggle */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-foreground">{label}</label>
          {isBannerMode && (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-bold">
              افقی ۱۶:۹
            </span>
          )}
        </div>

        <div className="flex gap-1 bg-card p-0.5 rounded-lg border border-border text-[11px]">
          <button
            type="button"
            onClick={() => setActiveTab("upload")}
            aria-pressed={activeTab === "upload"}
            className={`min-h-9 px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
              activeTab === "upload" ? "bg-primary text-primary-foreground font-bold" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            آپلود مستقیم
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("url")}
            aria-pressed={activeTab === "url"}
            className={`min-h-9 px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
              activeTab === "url" ? "bg-primary text-primary-foreground font-bold" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            لینک تصویر (CDN)
          </button>
        </div>
      </div>

      {helperText && (
        <p className="text-[11px] text-muted-foreground leading-relaxed -mt-1">{helperText}</p>
      )}

      {activeTab === "upload" ? (
        <div className="space-y-3">
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => handleFileSelect(e.target.files?.[0])}
            accept="image/*,.heic,.heif,.HEIC,.HEIF"
            className="hidden"
          />

          {value ? (
            /* Uploaded Image Preview */
            <div className="space-y-3 p-4 bg-card border border-border rounded-2xl overflow-hidden">
              <div className={`relative ${getAspectClass()} mx-auto rounded-xl overflow-hidden bg-muted border border-border flex items-center justify-center`}>
                <img
                  src={value}
                  alt="پیش‌نمایش تصویر"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = "/placeholder.webp";
                  }}
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-border">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5" />
                      تصویر بارگذاری شده
                    </span>
                    {imageMeta && (
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded-md font-mono ${
                          imageMeta.isLandscape
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-destructive/10 text-destructive border border-destructive/30"
                        }`}
                      >
                        {imageMeta.width}×{imageMeta.height} ({imageMeta.isLandscape ? "افقی" : "عمودی"})
                      </span>
                    )}
                  </div>
                  <p
                    className={`text-[11px] text-muted-foreground truncate max-w-sm ${
                      value.startsWith("blob:") ? "font-sans" : "font-mono"
                    }`}
                    dir={value.startsWith("blob:") ? "rtl" : "ltr"}
                  >
                    {value.startsWith("blob:") ? "تصویر جدید انتخاب شد و آماده ذخیره است." : value}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploading}
                    variant="outline"
                    className="h-8 px-3 text-xs border-border bg-muted text-foreground hover:bg-accent rounded-xl cursor-pointer"
                  >
                    تغییر تصویر
                  </Button>
                  {!returnFile && (
                    <Button
                      type="button"
                      onClick={handleCropExisting}
                      disabled={isUploading}
                      variant="outline"
                      className="h-8 px-3 text-xs border-border bg-muted text-foreground hover:bg-accent rounded-xl cursor-pointer"
                    >
                      کراپ تصویر
                    </Button>
                  )}
                  <Button
                    type="button"
                    onClick={() => {
                      onChange("");
                      onFileReady?.(null);
                      setUrlInput("");
                      setImageMeta(null);
                    }}
                    variant="ghost"
                    className="h-8 px-3 text-xs text-destructive hover:text-destructive hover:bg-destructive/10 rounded-xl cursor-pointer"
                  >
                    حذف
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            /* Drag and Drop Zone */
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              role="button"
              tabIndex={0}
              aria-label="انتخاب فایل تصویر"
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-colors flex flex-col items-center justify-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                isDragging
                  ? "border-primary bg-primary/10"
                  : "border-border bg-muted hover:border-primary/30 hover:bg-accent"
              }`}
            >
              {isUploading ? (
                <div className="space-y-2 py-4">
                  <Loader2 className="w-8 h-8 text-primary animate-spin mx-auto" aria-hidden="true" />
                  <p className="text-xs text-foreground font-bold">در حال پردازش و تبدیل تصویر به فرمت بهینه WebP...</p>
                </div>
              ) : (
                <>
                  <div className="w-12 h-12 rounded-full bg-muted border border-border flex items-center justify-center text-muted-foreground">
                    <UploadCloud className="w-6 h-6 text-primary" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-foreground">
                      فایل را اینجا بکشید یا برای انتخاب کلیک کنید
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {isBannerMode
                        ? "تصویر افقی با نسبت ۱۶:۹، فرمت‌های JPG, PNG, WEBP, HEIC (آیفون) تا ۲۰ مگابایت"
                        : "فرمت‌های مجاز: JPG, PNG, WEBP و HEIC آیفون (حداکثر ۲۰ مگابایت)"}
                    </p>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      ) : (
        /* Manual URL / CDN Input */
        <div className="space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Input
                value={urlInput}
                onChange={(e) => handleUrlChange(e.target.value)}
                aria-label="آدرس تصویر (CDN)"
                placeholder="https://cdn.example.com/banners/hero-spring.jpg"
                className="bg-card border-border h-11 text-xs text-foreground rounded-xl font-mono ps-8"
                dir="ltr"
              />
              <Link2 className="w-4 h-4 text-muted-foreground absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            </div>
            {urlInput && (
              <Button
                type="button"
                onClick={() => handleUrlChange("")}
                variant="ghost"
                aria-label="پاک کردن آدرس تصویر"
                className="h-11 px-3 text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </Button>
            )}
          </div>

          {/* Validation Feedback & Preview for URL */}
          {urlInput && (
            <div className="p-3 bg-card border border-border rounded-xl space-y-2">
              <div className="flex items-center justify-between text-xs">
                {urlError ? (
                  <span className="text-destructive font-bold flex items-center gap-1.5 text-[11px]">
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    {urlError}
                  </span>
                ) : imageMeta ? (
                  imageMeta.isLandscape ? (
                    <span className="text-emerald-700 font-bold flex items-center gap-1.5 text-[11px]">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      تصویر افقی معتبر ({imageMeta.width}×{imageMeta.height}، نسبت {imageMeta.ratio}:1)
                    </span>
                  ) : (
                    <span className="text-destructive font-bold flex items-center gap-1.5 text-[11px]">
                      <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                      تصویر عمودی یا مربعی است ({imageMeta.width}×{imageMeta.height}). برای بنر از تصویر افقی استفاده کنید.
                    </span>
                  )
                ) : (
                  <span className="text-muted-foreground text-[11px] flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5" aria-hidden="true" />
                    در حال اعتبارسنجی تصویر از آدرس اینترنتی...
                  </span>
                )}
              </div>

              <div className={`relative ${getAspectClass()} rounded-lg overflow-hidden bg-muted border border-border`}>
                <img
                  src={urlInput}
                  alt="پیش‌نمایش تصویر"
                  className="w-full h-full object-cover"
                  onError={() => setImageMeta(null)}
                />
              </div>
            </div>
          )}
        </div>
      )}

      <ImageCropDialog
        open={cropSrc !== null}
        src={cropSrc}
        aspect={cropAspect}
        cropShape={cropShape}
        title={cropShape === "round" ? "کراپ تصویر دسته‌بندی" : "کراپ تصویر"}
        onCancel={() => {
          closeCrop();
          toast.info("کراپ لغو شد؛ تغییری ذخیره نشد.");
        }}
        onConfirm={handleCropConfirm}
      />
    </div>
  );
}
