"use client";

import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { useCart } from "@/store/cart";
import { useWishlist } from "@/store/wishlist";
import {
  ShoppingBag,
  Star,
  ShieldCheck,
  Truck,
  ArrowRight,
  Heart,
  MessageSquare,
  Send,
  Plus,
  Minus,
  Check,
  Boxes,
  Tag,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Shirt,
  Sliders,
  FileText,
  Bell,
  BellRing,
  Loader2,
  Ruler,
  Pencil,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { getApiErrorMessage } from "@/lib/error-utils";
import { getStoredAuth, hasValidAuthSession } from "@/lib/auth";
import { useIsSuperuser } from "@/lib/use-superuser";
import { useAuthModal } from "@/store/auth-modal";
import { HoneycombLoader } from "@/components/ui/honeycomb-loader";
import { getColorBackground } from "@/lib/color-utils";
import { formatPrice, formatPriceNumber, parsePrice, getDiscountInfo, toPersianDigits } from "@/lib/price-utils";
import ProductGallery from "@/components/products/product-gallery";
import RelatedProductsSlider, { RelatedProductItem } from "@/components/products/related-products-slider";
import SizeGuideModal from "@/components/products/size-guide-modal";
import { normalizePublicSizeGuide } from "@/lib/size-guide";
import {
  fetchUserStockAlerts,
  createStockAlert,
  deleteStockAlert,
  StockAlert,
} from "@/lib/stock-alerts-api";

export interface ProductOptionValue {
  id: string;
  value: string;
  extra_data?: any;
}

export interface ProductOption {
  id: string;
  name: string;
  position?: number;
  values: ProductOptionValue[];
}

export interface ProductVariant {
  id: string;
  product_id: string;
  sku: string;
  price: string | number;
  weight?: number;
  availability: "in_stock" | "out_of_stock" | "pre_order" | string;
  status: string;
  is_placeholder?: boolean;
  options: Array<{
    option_id: string;
    option_name: string;
    value_id: string;
    value: string;
  }>;
  inventory?: {
    available_quantity?: number;
    quantity?: number;
  };
  stock?: number;
  metadata?: any;
}

const getNormalizedOptions = (options: any): Array<{ option_name: string; value: string }> => {
  if (!options) return [];
  if (Array.isArray(options)) {
    return options
      .map((o: any) => {
        if (typeof o === "object" && o !== null) {
          return {
            option_name: String(o.option_name || o.name || o.key || ""),
            value: String(o.value || o.val || ""),
          };
        }
        return { option_name: "", value: String(o) };
      })
      .filter((o) => o.option_name);
  }
  if (typeof options === "object" && options !== null) {
    return Object.entries(options).map(([k, v]) => ({
      option_name: k,
      value: String(v),
    }));
  }
  if (typeof options === "string") {
    try {
      const parsed = JSON.parse(options);
      return getNormalizedOptions(parsed);
    } catch {
      return [];
    }
  }
  return [];
};

function getInitialSelectedOptions(
  options: ProductOption[],
  variants: ProductVariant[]
): Record<string, string> {
  const selected: Record<string, string> = {};
  if (options && options.length > 0) {
    options.forEach((opt) => {
      if (opt.values && opt.values.length > 0) {
        selected[opt.name] = opt.values[0].value;
      }
    });
  } else if (variants && variants.length > 0) {
    const realVariants = variants.filter((v) => !v.is_placeholder && !v.sku?.endsWith("-DEFAULT"));
    const pool = realVariants.length > 0 ? realVariants : variants;
    const firstVariantOpts = getNormalizedOptions(pool[0].options);
    firstVariantOpts.forEach((o: any) => {
      if (o.option_name) {
        selected[o.option_name] = o.value;
      }
    });
  }
  return selected;
}

function synthesizeOptions(options: ProductOption[], variants: ProductVariant[], product?: any): ProductOption[] {
  if (options && options.length > 0) return options;

  if (variants && variants.length > 0) {
    const realVariants = variants.filter((v) => !v.is_placeholder && !v.sku?.endsWith("-DEFAULT"));
    const pool = realVariants.length > 0 ? realVariants : variants;
    const optMap: Record<
      string,
      { id: string; name: string; values: { id: string; value: string; extra_data?: any }[] }
    > = {};

    for (const v of pool) {
      const vOpts = getNormalizedOptions(v.options);
      for (const vo of vOpts) {
        const optName = vo.option_name;
        const optVal = vo.value;
        if (optName && optVal) {
          if (!optMap[optName]) {
            optMap[optName] = {
              id: (vo as any).option_id || `opt-${optName}`,
              name: optName,
              values: [],
            };
          }
          if (!optMap[optName].values.some((vItem) => vItem.value === optVal)) {
            optMap[optName].values.push({
              id: (vo as any).value_id || `val-${optVal}`,
              value: optVal,
              extra_data: (vo as any).extra_data,
            });
          }
        }
      }
    }

    const synthesized = Object.values(optMap);
    if (synthesized.length > 0) return synthesized;
  }

  // Fallback from metadata attributes
  if (product?.metadata) {
    const meta = product.metadata;
    const metaOpts: ProductOption[] = [];
    if (meta.color) {
      const vals = String(meta.color).split(/[,،]+/).map((s) => s.trim()).filter(Boolean);
      if (vals.length > 0) {
        metaOpts.push({
          id: "meta-opt-color",
          name: "رنگ",
          values: vals.map((v, i) => ({ id: `val-color-${i}`, value: v })),
        });
      }
    }
    if (meta.size) {
      const vals = String(meta.size).split(/[,،]+/).map((s) => s.trim()).filter(Boolean);
      if (vals.length > 0) {
        metaOpts.push({
          id: "meta-opt-size",
          name: "سایز",
          values: vals.map((v, i) => ({ id: `val-size-${i}`, value: v })),
        });
      }
    }
    if (meta.material) {
      const vals = String(meta.material).split(/[,،]+/).map((s) => s.trim()).filter(Boolean);
      if (vals.length > 0) {
        metaOpts.push({
          id: "meta-opt-material",
          name: "جنس",
          values: vals.map((v, i) => ({ id: `val-mat-${i}`, value: v })),
        });
      }
    }
    if (metaOpts.length > 0) return metaOpts;
  }

  return [];
}

// Backend set_items rows carry main_image/thumbnail and a discount_price that is
// null when inactive; map them onto the shared slider card shape.
interface SetItemRow {
  id: string;
  title?: string;
  name?: string;
  slug?: string;
  main_image?: string;
  thumbnail?: string;
  price?: number | string;
  discount_price?: number | string | null;
  discount_percent?: number | null;
}

function normalizeSetItems(raw: unknown): RelatedProductItem[] {
  if (!Array.isArray(raw)) return [];
  return (raw as SetItemRow[]).map((item) => {
    const image = item.main_image || item.thumbnail || "";
    return {
      id: String(item.id),
      title: item.title || item.name || "",
      slug: item.slug || String(item.id),
      price: item.price ?? 0,
      discount_price: item.discount_price ?? null,
      discount_percent: item.discount_percent ?? null,
      is_discount_active: item.discount_price != null,
      imageUrl: image,
      image_url: image,
    };
  });
}

interface ProductDetailClientProps {
  initialProduct: any;
  initialOptions?: ProductOption[];
  initialVariants?: ProductVariant[];
  initialReviews?: any[];
  initialRelated?: RelatedProductItem[];
  productIdOrSlug: string;
}

export default function ProductDetailClient({
  initialProduct,
  initialOptions = [],
  initialVariants = [],
  initialReviews = [],
  initialRelated = [],
  productIdOrSlug,
}: ProductDetailClientProps) {
  const initialResolvedOptions = useMemo(
    () => synthesizeOptions(initialOptions, initialVariants, initialProduct),
    [initialOptions, initialVariants, initialProduct]
  );
  const [product, setProduct] = useState<any>(initialProduct);
  const [options, setOptions] = useState<ProductOption[]>(initialResolvedOptions);
  const [variants, setVariants] = useState<ProductVariant[]>(initialVariants);
  const [relatedProducts, setRelatedProducts] = useState<RelatedProductItem[]>(
    initialRelated.length > 0
      ? initialRelated
      : initialProduct?.related_products || []
  );
  const [completeLook, setCompleteLook] = useState<RelatedProductItem[]>(
    initialProduct?.complete_look || []
  );
  const [setItems, setSetItems] = useState<RelatedProductItem[]>(() =>
    normalizeSetItems(initialProduct?.set_items)
  );
  const [isRelatedLoading, setIsRelatedLoading] = useState(
    initialRelated.length === 0 && !initialProduct?.related_products
  );
  const [isLoading, setIsLoading] = useState(!initialProduct);

  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>(() =>
    getInitialSelectedOptions(initialResolvedOptions, initialVariants)
  );
  const [quantity, setQuantity] = useState(1);
  const [reviews, setReviews] = useState<any[]>(initialReviews);
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [userStockAlerts, setUserStockAlerts] = useState<StockAlert[]>([]);
  const [isTogglingAlert, setIsTogglingAlert] = useState(false);
  const [isSizeGuideOpen, setIsSizeGuideOpen] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const reduceMotion = useReducedMotion();

  const sizeGuide = useMemo(
    () => normalizePublicSizeGuide(product?.size_guide),
    [product?.size_guide]
  );

  // Colour name -> hex, written by the admin colour picker. Products without it fall
  // back to the Persian colour map at the swatch.
  const colorHexByName = useMemo(() => {
    const map = new Map<string, string>();
    const stored = product?.metadata?.colors;
    if (Array.isArray(stored)) {
      stored.forEach((c: { name?: unknown; hex?: unknown }) => {
        if (c?.name && typeof c.hex === "string" && c.hex) map.set(String(c.name).trim(), c.hex);
      });
    }
    return map;
  }, [product?.metadata?.colors]);

  const { addItem: addToCart } = useCart();
  const { addItem: addToWishlist, removeItem: removeFromWishlist, isInWishlist } = useWishlist();
  const isSuperuser = useIsSuperuser();

  // Load user's stock alert subscriptions if authenticated
  useEffect(() => {
    if (hasValidAuthSession()) {
      fetchUserStockAlerts()
        .then((alerts) => setUserStockAlerts(alerts))
        .catch(() => {});
    }
  }, []);

  // Client-side fallback if initial product wasn't provided or SSR hit a transient/429 error
  useEffect(() => {
    if (!initialProduct && productIdOrSlug) {
      const fetchProductFullDataClient = async () => {
        setIsLoading(true);
        try {
          const trimmed = productIdOrSlug.trim();
          const cleanId = encodeURIComponent(trimmed);
          let loadedProd: any = null;

          try {
            const prodRes = await api.get(`/api/products/${cleanId}/`);
            loadedProd = prodRes.data;
          } catch (prodErr: any) {
            if (prodErr?.response?.status === 404 && /^\d+$/.test(trimmed)) {
              const codeRes = await api.get(`/api/products/by-code/${trimmed}/`);
              loadedProd = codeRes.data;
              // product_by_code omits include_size_guide=True; hydrate via canonical slug when available.
              if (loadedProd && loadedProd.size_guide === null && loadedProd.slug) {
                try {
                  const slugRes = await api.get(
                    `/api/products/${encodeURIComponent(String(loadedProd.slug))}/`
                  );
                  if (slugRes.data) {
                    loadedProd = slugRes.data;
                  }
                } catch {
                  // Keep by-code payload if follow-up slug hydration fails.
                }
              }
            } else {
              throw prodErr;
            }
          }

          setProduct(loadedProd);
          if (Array.isArray(loadedProd?.complete_look)) {
            setCompleteLook(loadedProd.complete_look);
          }
          setSetItems(normalizeSetItems(loadedProd?.set_items));

          const targetSlug = encodeURIComponent(String(loadedProd?.slug || trimmed));
          const hasVariants = Array.isArray(loadedProd?.variants);
          const hasRelated = Array.isArray(loadedProd?.related_products);
          const hasOptions = Array.isArray(loadedProd?.options) && loadedProd.options.length > 0;

          const [optRes, varRes, revRes, relRes] = await Promise.allSettled([
            hasOptions ? Promise.resolve(null) : api.get(`/api/products/${targetSlug}/options/`),
            hasVariants ? Promise.resolve(null) : api.get(`/api/products/${targetSlug}/variants/`),
            api.get(`/api/products/${targetSlug}/reviews/`),
            hasRelated ? Promise.resolve(null) : api.get(`/api/products/${targetSlug}/related/?limit=8`),
          ]);

          let loadedVariants: ProductVariant[] = hasVariants ? loadedProd.variants : [];
          if (varRes.status === "fulfilled" && varRes.value) {
            loadedVariants = Array.isArray(varRes.value.data)
              ? varRes.value.data
              : varRes.value.data.results || [];
          }
          setVariants(loadedVariants);

          let loadedOptions: ProductOption[] = hasOptions ? loadedProd.options : [];
          if (optRes.status === "fulfilled" && optRes.value) {
            loadedOptions = Array.isArray(optRes.value.data)
              ? optRes.value.data
              : optRes.value.data.results || [];
          }
          loadedOptions = synthesizeOptions(loadedOptions, loadedVariants, loadedProd);
          setOptions(loadedOptions);

          if (revRes.status === "fulfilled") {
            setReviews(
              Array.isArray(revRes.value.data)
                ? revRes.value.data
                : revRes.value.data.results || []
            );
          }

          if (
            relRes.status === "fulfilled" &&
            relRes.value &&
            Array.isArray(relRes.value.data) &&
            relRes.value.data.length > 0
          ) {
            setRelatedProducts(relRes.value.data);
          } else if (
            loadedProd &&
            Array.isArray(loadedProd?.related_products) &&
            loadedProd.related_products.length > 0
          ) {
            setRelatedProducts(loadedProd.related_products);
          }

          setSelectedOptions(getInitialSelectedOptions(loadedOptions, loadedVariants));
        } catch (error) {
          console.error("Error fetching product details on client:", error);
        } finally {
          setIsLoading(false);
          setIsRelatedLoading(false);
        }
      };

      fetchProductFullDataClient();
    }
  }, [initialProduct, productIdOrSlug]);

  // Find matching variant based on currently selected options (supports partial and universal variants)
  const matchedVariant = useMemo(() => {
    if (!variants || variants.length === 0) return null;

    // Isolate real variants from placeholder -DEFAULT variants if real variants exist
    const realVariants = variants.filter((v) => !v.is_placeholder && !v.sku?.endsWith("-DEFAULT"));
    const candidatePool = realVariants.length > 0 ? realVariants : variants;

    // Filter to candidate variants whose assigned options all match the user's selected options
    const candidates = candidatePool.filter((v) => {
      const vOpts = getNormalizedOptions(v.options);
      if (vOpts.length === 0) return true; // Generic variant matches all selections as fallback
      return vOpts.every((vOpt: any) => {
        const userVal = selectedOptions[vOpt.option_name];
        return !userVal || userVal.toLowerCase() === vOpt.value.toLowerCase();
      });
    });

    if (candidates.length === 0) return null;

    // Sort candidates by specificity: highest number of defined matching options first
    candidates.sort((a, b) => {
      const aOpts = getNormalizedOptions(a.options).length;
      const bOpts = getNormalizedOptions(b.options).length;
      return bOpts - aOpts;
    });

    return candidates[0];
  }, [variants, selectedOptions]);

  // A value is selectable only when some real variant carries it alongside the other selected values.
  const isOptionValueAvailable = (optionName: string, value: string) => {
    if (!variants || variants.length === 0) return true;
    const realVariants = variants.filter((v) => !v.is_placeholder && !v.sku?.endsWith("-DEFAULT"));
    const pool = realVariants.length > 0 ? realVariants : variants;
    return pool.some((v) => {
      const vOpts = getNormalizedOptions(v.options);
      if (vOpts.length === 0) return true;
      const hasValue = vOpts.some(
        (o) => o.option_name === optionName && o.value.toLowerCase() === value.toLowerCase()
      );
      if (!hasValue) return false;
      return vOpts.every(
        (o) =>
          o.option_name === optionName ||
          !selectedOptions[o.option_name] ||
          selectedOptions[o.option_name].toLowerCase() === o.value.toLowerCase()
      );
    });
  };

  // Calculate actual rating average and count
  const ratingStats = useMemo(() => {
    if (!reviews || reviews.length === 0) {
      const backendAvg = Number(product?.average_rating ?? product?.rating);
      const backendCount = Number(product?.reviews_count ?? product?.review_count ?? 0);
      if (!isNaN(backendAvg) && backendAvg > 0 && backendCount > 0) {
        return {
          average: Math.round(backendAvg * 10) / 10,
          count: backendCount,
        };
      }
      return { average: null, count: 0 };
    }

    const validRatings = reviews
      .map((r) => Number(r.rating))
      .filter((r) => !isNaN(r) && r >= 1 && r <= 5);

    if (validRatings.length === 0) {
      return { average: null, count: reviews.length };
    }

    const sum = validRatings.reduce((acc, curr) => acc + curr, 0);
    const avg = Math.round((sum / validRatings.length) * 10) / 10;

    return {
      average: avg,
      count: reviews.length,
    };
  }, [reviews, product]);

  const currentVariantId =
    matchedVariant?.id ||
    (variants && variants.length > 0
      ? (variants.find((v) => !v.is_placeholder && !v.sku?.endsWith("-DEFAULT"))?.id || variants[0].id)
      : null) ||
    product?.default_variant_id ||
    null;

  // Keep hook unconditionally before early loading/not-found returns so SSR->client fallback never changes hook count.
  const activeStockAlert = useMemo(() => {
    if (!currentVariantId || !userStockAlerts.length) return null;
    return userStockAlerts.find((a) => a.variant_id === currentVariantId) || null;
  }, [currentVariantId, userStockAlerts]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center text-slate-800" dir="rtl">
        <HoneycombLoader 
          size="default" 
          text="در حال دریافت مشخصات و گالری کالا..." 
        />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center text-slate-800 px-4" dir="rtl">
        <div className="text-center space-y-4">
          <h1 className="text-3xl font-black text-[#0B192C]">محصول مورد نظر یافت نشد</h1>
          <p className="text-xs text-slate-500">ممکن است این کالا حذف یا ناموجود شده باشد.</p>
          <Button asChild className="min-h-11 px-6 rounded-xl bg-primary text-white font-bold text-xs hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
            <Link href="/products">بازگشت به کاتالوگ فروشگاه</Link>
          </Button>
        </div>
      </div>
    );
  }

  const basePrice = parsePrice(product.price);
  const currentPrice = matchedVariant ? parsePrice(matchedVariant.price) : basePrice;
  const discInfo = getDiscountInfo({
    ...product,
    price: currentPrice,
  });
  const finalPayablePrice = discInfo.hasDiscount ? discInfo.discountPrice : currentPrice;
  const isSaved = isInWishlist(product.id);

  const totalProductStock =
    product?.stock_quantity ??
    product?.inventory_count ??
    (variants && variants.length > 0
      ? variants
          .filter((v) => !v.is_placeholder && !v.sku?.endsWith("-DEFAULT"))
          .reduce(
            (sum, v) => sum + (v.stock ?? v.inventory?.available_quantity ?? v.inventory?.quantity ?? 0),
            0
          )
      : 0);

  const isOutOfStock = (() => {
    if (product?.status && product.status !== "published" && product.status !== "active") return true;
    if (totalProductStock <= 0) return true;
    if (options.length > 0 && (!variants || variants.length === 0)) return true;
    if (variants && variants.length > 0) {
      if (!matchedVariant) return true;
      if (matchedVariant.availability === "out_of_stock") return true;
      const variantQty =
        matchedVariant.inventory?.available_quantity ??
        matchedVariant.inventory?.quantity ??
        matchedVariant.stock;
      if (variantQty !== undefined && variantQty <= 0) return true;
    }
    return false;
  })();

  const isPreOrder =
    matchedVariant?.availability === "pre_order" ||
    product?.availability === "pre_order";

  const handleOptionChange = (optionName: string, value: string) => {
    setSelectedOptions((prev) => ({
      ...prev,
      [optionName]: value,
    }));
  };

  const handleAddToCart = async () => {
    if (variants.length > 0 && !matchedVariant) {
      toast.error("این ترکیب از گزینه‌ها در حال حاضر موجود نیست.");
      return;
    }

    if (isOutOfStock) {
      toast.error("این محصول در حال حاضر در انبار موجود نمی‌باشد.");
      return;
    }

    if (options.length > 0) {
      const missingOption = options.find((opt) => !selectedOptions[opt.name]);
      if (missingOption) {
        toast.error(`لطفاً گزینه "${missingOption.name}" را انتخاب کنید.`);
        return;
      }
    }

    const optionsSummary =
      Object.entries(selectedOptions)
        .map(([k, v]) => `${k}: ${v}`)
        .join(" | ") || (selectedOptions["سایز"] || selectedOptions["Size"] || "Free");

    const itemWeight =
      matchedVariant?.weight ||
      (product?.metadata && (product.metadata.weight || product.metadata.product_weight)) ||
      product?.weight ||
      500;

    setIsAdding(true);
    try {
      await addToCart({
        id: product.id,
        product_id: product.id,
        product_slug: product.slug,
        slug: product.slug,
        name: product.name || product.title,
        price: finalPayablePrice,
        size: optionsSummary,
        quantity: quantity,
        imageUrl: product.imageUrl || product.image_url || "/placeholder.webp",
        variant_id: matchedVariant?.id || product.id,
        weight: Number(itemWeight) || 500,
      });

      toast.success("به سبد خرید اضافه شد", {
        description: `${product.name || product.title} (${optionsSummary}) - ${quantity.toLocaleString("fa-IR")} عدد`,
      });
    } catch (error) {
      toast.error(getApiErrorMessage(error, "افزودن به سبد خرید با خطا مواجه شد."));
    } finally {
      setIsAdding(false);
    }
  };

  const toggleWishlist = () => {
    if (!hasValidAuthSession()) {
      useAuthModal.getState().openAuthModal("برای افزودن به علاقه مندی ها باید ابتدا وارد حساب کاربری خود شوید.");
      return;
    }

    if (isSaved) {
      removeFromWishlist(product.id);
      toast.success("از علاقه‌مندی‌ها حذف شد");
    } else {
      addToWishlist({
        id: product.id,
        name: product.name || product.title,
        price: finalPayablePrice,
        imageUrl: product.imageUrl || product.image_url,
        category: product.category,
      });
      toast.success("به علاقه‌مندی‌ها اضافه شد");
    }
  };

  const isSubscribedToActiveVariant = Boolean(activeStockAlert);

  const handleToggleStockAlert = async () => {
    if (!hasValidAuthSession()) {
      useAuthModal
        .getState()
        .openAuthModal("برای ثبت اطلاع‌رسانی پیامکی موجودی کالا، لطفاً ابتدا وارد حساب کاربری خود شوید.");
      return;
    }

    if (!currentVariantId) {
      toast.error("امکان ثبت اطلاع‌رسانی برای این گزینه وجود ندارد.");
      return;
    }

    setIsTogglingAlert(true);
    try {
      if (activeStockAlert) {
        await deleteStockAlert(activeStockAlert.id);
        setUserStockAlerts((prev) => prev.filter((a) => a.id !== activeStockAlert.id));
        toast.success("اطلاع‌رسانی پیامکی موجودی برای این کالا لغو گردید.");
      } else {
        const newAlert = await createStockAlert(currentVariantId);
        setUserStockAlerts((prev) => [newAlert, ...prev]);
        toast.success("به محض موجود شدن کالا در انبار، از طریق پیامک به شما اطلاع داده خواهد شد.");
      }
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "خطا در تغییر وضعیت اطلاع‌رسانی موجودی"));
    } finally {
      setIsTogglingAlert(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reviewText.trim().length < 4) {
      toast.error("متن دیدگاه باید حداقل ۴ کاراکتر باشد.");
      return;
    }

    setIsSubmittingReview(true);
    try {
      const { user } = getStoredAuth();
      const displayName = user
        ? [user.first_name, user.last_name].filter(Boolean).join(" ") || user.phone_number || user.email
        : undefined;

      await api.post(`/api/products/${productIdOrSlug}/reviews/`, {
        rating,
        text: reviewText.trim(),
        user_name: displayName,
      });
      toast.success(
        "دیدگاه شما با موفقیت ثبت شد و پس از بازبینی ادمین نمایش داده خواهد شد.",
        { duration: 5000 }
      );
      setReviewText("");
      setRating(5);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "خطا در ثبت دیدگاه. لطفاً دوباره تلاش کنید."));
    } finally {
      setIsSubmittingReview(false);
    }
  };

  return (
    <main className="min-h-screen w-full max-w-7xl min-w-0 mx-auto pt-24 sm:pt-28 pb-32 sm:pb-36 px-4 md:px-6 text-slate-800 overflow-x-hidden" dir="rtl">
      {/* Breadcrumbs & Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6 sm:mb-8">
        {product?.breadcrumbs && product.breadcrumbs.length > 0 ? (
          <nav aria-label="مسیر راهنما" className="flex flex-wrap items-center gap-1 text-xs text-slate-600">
            {product.breadcrumbs.map((bc: { name: string; url: string }, idx: number) => {
              const localUrl = bc.url ? bc.url.replace(/^https?:\/\/[^\/]+/, "") : "/";
              return (
                <span key={bc.url || idx} className="flex items-center gap-1">
                  <Link
                    href={localUrl || "/"}
                    className="inline-flex items-center min-h-11 rounded-lg px-1 hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    {bc.name}
                  </Link>
                  <span aria-hidden="true" className="text-slate-500">/</span>
                </span>
              );
            })}
            <span aria-current="page" className="text-[#0B192C] font-bold truncate max-w-[200px] md:max-w-xs px-1">
              {product.title || product.name}
            </span>
          </nav>
        ) : (
          <Link
            href="/products"
            className="inline-flex items-center gap-2 min-h-11 px-1 rounded-lg text-xs md:text-sm text-slate-600 hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <ArrowRight aria-hidden="true" className="w-4 h-4" />
            بازگشت به کاتالوگ لباس‌ها
          </Link>
        )}

        <div className="flex items-center gap-3">
          <Link
            href="/products"
            className="hidden sm:inline-flex items-center gap-1.5 min-h-11 px-1 rounded-lg text-xs text-slate-600 hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <ArrowRight aria-hidden="true" className="w-3.5 h-3.5" />
            مشاهده همه محصولات
          </Link>

          {isSuperuser === true && product?.id && (
            <Link
              href={`/admin/products?edit=${product.id}`}
              aria-label="ویرایش این محصول در پنل مدیریت"
              className="inline-flex items-center gap-1.5 min-h-11 px-4 rounded-xl border border-sky-200 bg-white text-slate-700 hover:bg-sky-50 hover:text-primary text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <Pencil aria-hidden="true" className="w-3.5 h-3.5" />
              ویرایش محصول
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8 lg:gap-16 mb-12 sm:mb-16">
        {/* Product Image Gallery Slideshow */}
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.3, ease: [0.23, 1, 0.32, 1] }}
        >
          <ProductGallery
            product={product}
            discountInfo={discInfo}
            matchedVariant={matchedVariant}
          />
        </motion.div>

        {/* Product Info & Options */}
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.3, ease: [0.23, 1, 0.32, 1] }}
          className="flex flex-col justify-center space-y-4 sm:space-y-6"
        >
          {/* Header Badges & Rating */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="bg-sky-50 text-primary border border-sky-200 px-3 py-1 rounded-full text-[11px] font-bold">
              {product.category || product.category_name || "پوشاک ماوی"}
            </span>

            {/* Instagram / In-Store Sequential Code Badge */}
            {product.insta_id !== undefined && product.insta_id !== null && (
              <span
                className="bg-slate-100 text-slate-700 border border-slate-200/90 px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5"
              >
                <span className="text-slate-600 font-normal">کد کالا:</span>
                <span className="font-black text-primary font-mono" dir="ltr">
                  {product.insta_id}
                </span>
              </span>
            )}
            {/* Rating or New/No Review Indicator */}
            {ratingStats.average !== null && (
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById("reviews-section");
                  if (el) el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
                }}
                className="inline-flex items-center gap-1.5 min-h-11 px-3 text-amber-800 bg-amber-50 border border-amber-200 rounded-full text-xs font-bold transition-colors hover:bg-amber-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                title={`${ratingStats.count.toLocaleString("fa-IR")} دیدگاه خریداران`}
              >
                <Star aria-hidden="true" className="w-3.5 h-3.5 fill-current text-amber-500" />
                <span className="text-amber-800 font-bold">
                  {ratingStats.average.toLocaleString("fa-IR", {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  })}
                </span>
                <span className="text-[11px] text-slate-500 font-normal">
                  ({ratingStats.count.toLocaleString("fa-IR")})
                </span>
              </button>
            )}
            {isOutOfStock ? (
              <span className="bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold px-3 py-1 rounded-full flex items-center gap-1">
                <AlertTriangle aria-hidden="true" className="w-3.5 h-3.5" />
                ناموجود در انبار
              </span>
            ) : isPreOrder ? (
              <span className="bg-sky-50 text-primary border border-sky-200 text-[11px] font-bold px-3 py-1 rounded-full flex items-center gap-1">
                <Clock aria-hidden="true" className="w-3.5 h-3.5" />
                پیش‌سفارش
              </span>
            ) : (
              <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold px-3 py-1 rounded-full flex items-center gap-1">
                <CheckCircle2 aria-hidden="true" className="w-3.5 h-3.5" />
                موجود در انبار
              </span>
            )}
          </div>

          {/* Title */}
          <h1 className="text-xl sm:text-2xl md:text-4xl font-black text-[#0B192C] leading-snug sm:leading-tight">
            {product.name || product.title}
          </h1>

          {/* Price: Strikethrough original and discounted price */}
          {discInfo.hasDiscount ? (
            <div className="space-y-2">
              <div className="flex items-baseline gap-2.5 sm:gap-3 flex-wrap">
                <span className="text-sm sm:text-base md:text-lg text-slate-500 line-through font-medium">
                  {formatPriceNumber(currentPrice)}
                </span>
                <span className="text-xl sm:text-2xl md:text-4xl font-black text-primary">
                  {formatPriceNumber(discInfo.discountPrice)}
                </span>
                <span className="text-xs text-primary font-bold">تومان</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-3 py-1 rounded-full bg-sky-50 text-primary border border-sky-200 text-[11px] sm:text-xs font-bold">
                  سود شما از این خرید: {formatPriceNumber(discInfo.savings)} تومان ({toPersianDigits(discInfo.discountPercent)}٪ تخفیف)
                </span>
                {discInfo.remainingTime && (
                  <span className="text-xs text-slate-500">
                    مهلت باقی‌مانده: <strong className="text-slate-800">{discInfo.remainingTime}</strong>
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-xl sm:text-2xl md:text-4xl font-black text-[#0B192C]">
                {formatPriceNumber(currentPrice)}
              </span>
              <span className="text-xs text-slate-500">تومان</span>
            </div>
          )}

          {/* Description */}
          {product.description?.replace(/\\n/g, "\n").trim() ? (
            <p className="text-xs md:text-sm text-slate-600 leading-relaxed whitespace-pre-line break-words">
              {product.description.replace(/\\n/g, "\n").trim()}
            </p>
          ) : (
            <p className="text-xs md:text-sm text-slate-500 leading-relaxed">توضیحاتی ثبت نشده است.</p>
          )}

          {/* Dynamic Product Options (Colors, Sizes, etc.) */}
          {(() => {
            const hasSizeOption = options.some(
              (opt) => opt.name.toLowerCase().includes("size") || opt.name.includes("سایز")
            );
            const sizeGuideButton = sizeGuide ? (
              <button
                type="button"
                onClick={() => setIsSizeGuideOpen(true)}
                className="inline-flex items-center gap-1.5 min-h-11 px-3 rounded-xl border border-sky-200 bg-sky-50 text-primary hover:bg-sky-100 hover:border-sky-300 text-xs font-bold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <Ruler aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />
                <span>راهنمای سایز</span>
              </button>
            ) : null;

            return (
              <>
                {options.length > 0 && (
                  <div className="space-y-5 pt-4 border-t border-sky-100">
                    {options.map((opt) => {
                      const isColorOption =
                        opt.name.toLowerCase().includes("color") || opt.name.includes("رنگ");
                      const isSizeOptionRow =
                        opt.name.toLowerCase().includes("size") || opt.name.includes("سایز");
                      const currentSelectedVal = selectedOptions[opt.name] || "";

                      return (
                        <div key={opt.id || opt.name} className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#0B192C] flex items-center gap-1.5">
                              <Tag aria-hidden="true" className="w-3.5 h-3.5 text-primary" />
                              {opt.name}:
                              <span className="text-slate-600 font-normal">
                                {currentSelectedVal || "انتخاب نشده"}
                              </span>
                            </span>
                            {isSizeOptionRow && sizeGuideButton}
                          </div>

                          {/* Option Values List */}
                          <div className="flex flex-wrap gap-2.5">
                            {opt.values?.map((valItem) => {
                              const val = valItem.value;
                              const isSelected = currentSelectedVal === val;
                              const available = isOptionValueAvailable(opt.name, val);
                              const colorBg =
                                colorHexByName.get(val) || (isColorOption ? getColorBackground(val) : null);

                              if (isColorOption && colorBg) {
                                return (
                                  <button
                                    key={valItem.id || val}
                                    type="button"
                                    onClick={() => handleOptionChange(opt.name, val)}
                                    disabled={!available}
                                    aria-pressed={isSelected}
                                    aria-label={`${opt.name}: ${val}`}
                                    title={available ? val : `${val} در این ترکیب موجود نیست`}
                                    className={`relative w-11 h-11 rounded-full border-2 transition-colors flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 ${
                                      isSelected
                                        ? "border-primary ring-2 ring-primary/40"
                                        : "border-slate-200 hover:border-slate-400"
                                    }`}
                                    style={{ background: colorBg }}
                                  >
                                    {isSelected && (
                                      <Check
                                        aria-hidden="true"
                                        className={`w-4 h-4 ${
                                          val === "سفید" || val === "کرم" ? "text-black" : "text-white"
                                        }`}
                                      />
                                    )}
                                  </button>
                                );
                              }

                              return (
                                <button
                                  key={valItem.id || val}
                                  type="button"
                                  onClick={() => handleOptionChange(opt.name, val)}
                                  disabled={!available}
                                  aria-pressed={isSelected}
                                  className={`min-w-12 h-11 px-4 rounded-xl text-xs font-bold transition-colors flex items-center justify-center border cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40 disabled:line-through disabled:active:scale-100 ${
                                    isSelected
                                      ? "bg-primary text-white border-primary"
                                      : "bg-white text-slate-700 border-sky-200 hover:border-primary hover:bg-sky-50"
                                  }`}
                                >
                                  {val}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {options.length > 0 && variants.length > 0 && !matchedVariant && (
                  <p role="alert" className="text-xs font-medium text-destructive">
                    این ترکیب از گزینه‌ها در حال حاضر موجود نیست. گزینه دیگری انتخاب کنید.
                  </p>
                )}

                {sizeGuideButton && !hasSizeOption && (
                  <div className="pt-3 border-t border-sky-100 flex items-center justify-between gap-3">
                    <span className="text-xs font-bold text-[#0B192C]">انتخاب سایز دقیق:</span>
                    {sizeGuideButton}
                  </div>
                )}
              </>
            );
          })()}

          {/* Quantity & Stock Control */}
          <div className="pt-4 border-t border-sky-100 space-y-4">
            {isOutOfStock ? (
              <div
                className={`border rounded-2xl p-4 flex items-center gap-3 transition-colors ${
                  isSubscribedToActiveVariant
                    ? "bg-sky-50/80 border-sky-200"
                    : "bg-rose-50 border-rose-200"
                }`}
              >
                {isSubscribedToActiveVariant ? (
                  <BellRing aria-hidden="true" className="w-5 h-5 text-primary shrink-0" />
                ) : (
                  <AlertTriangle aria-hidden="true" className="w-5 h-5 text-rose-600 shrink-0" />
                )}
                <div className="space-y-0.5 text-start">
                  <span
                    className={`text-xs font-bold block ${
                      isSubscribedToActiveVariant ? "text-primary" : "text-rose-700"
                    }`}
                  >
                    {isSubscribedToActiveVariant
                      ? "اطلاع‌رسانی پیامکی موجودی برای شما فعال است"
                      : "این کالا در حال حاضر در انبار موجود نمی‌باشد"}
                  </span>
                  <span className="text-[11px] text-slate-600 block">
                    {isSubscribedToActiveVariant
                      ? "به محض شارژ مجدد کالا در انبار، پیامک اطلاع‌رسانی به شماره موبایل شما ارسال خواهد شد."
                      : "می‌توانید با فعال‌سازی اطلاع‌رسانی، به محض شارژ مجدد کالا از طریق پیامک باخبر شوید."}
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-4">
                <span className="text-xs font-bold text-slate-700">تعداد سفارش:</span>
                <div className="flex items-center gap-3 bg-sky-50/60 border border-sky-200 rounded-xl p-1">
                  <button
                    type="button"
                    onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    disabled={quantity <= 1}
                    aria-label="کاهش تعداد"
                    className="w-11 h-11 rounded-lg flex items-center justify-center text-slate-600 hover:text-primary hover:bg-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <Minus aria-hidden="true" className="w-4 h-4" />
                  </button>
                  <span className="w-10 text-center text-sm font-bold text-[#0B192C]" aria-live="polite">
                    {toPersianDigits(quantity)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity(quantity + 1)}
                    aria-label="افزایش تعداد"
                    className="w-11 h-11 rounded-lg flex items-center justify-center text-slate-600 hover:text-primary hover:bg-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <Plus aria-hidden="true" className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Desktop Action Buttons */}
            <div className="hidden md:flex gap-3 pt-2">
              {isOutOfStock ? (
                <Button
                  type="button"
                  onClick={handleToggleStockAlert}
                  disabled={isTogglingAlert}
                  aria-busy={isTogglingAlert}
                  className={`flex-1 h-14 rounded-2xl text-sm font-black transition-colors gap-2.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                    isSubscribedToActiveVariant
                      ? "bg-sky-50 text-primary border border-sky-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 group"
                      : "bg-primary text-white hover:bg-primary-hover active:scale-[0.98]"
                  }`}
                >
                  {isTogglingAlert ? (
                    <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
                  ) : isSubscribedToActiveVariant ? (
                    <>
                      <Check aria-hidden="true" className="w-4 h-4 group-hover:hidden" />
                      <Bell aria-hidden="true" className="w-4 h-4 hidden text-rose-700 group-hover:inline" />
                      <span className="group-hover:hidden">اطلاع‌رسانی پیامکی فعال است</span>
                      <span className="hidden group-hover:inline">لغو اطلاع‌رسانی موجودی</span>
                    </>
                  ) : (
                    <>
                      <BellRing aria-hidden="true" className="w-4 h-4" />
                      <span>موجود شد به من اطلاع بده</span>
                    </>
                  )}
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={handleAddToCart}
                  disabled={isAdding}
                  aria-busy={isAdding}
                  className="flex-1 h-14 rounded-2xl bg-primary text-white hover:bg-primary-hover text-sm font-black transition-colors gap-2 cursor-pointer active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  {isAdding ? (
                    <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShoppingBag aria-hidden="true" className="w-4 h-4" />
                  )}
                  {isAdding ? "در حال افزودن..." : "افزودن به سبد خرید"}
                </Button>
              )}

              <Button
                type="button"
                onClick={toggleWishlist}
                variant="outline"
                aria-label={isSaved ? "حذف از علاقه‌مندی‌ها" : "افزودن به علاقه‌مندی‌ها"}
                aria-pressed={isSaved}
                className={`w-14 h-14 rounded-2xl border transition-colors flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                  isSaved
                    ? "border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100"
                    : "border-sky-200 bg-white text-slate-600 hover:text-primary hover:bg-sky-50"
                }`}
              >
                <Heart aria-hidden="true" className={`w-5 h-5 ${isSaved ? "fill-current" : ""}`} />
              </Button>
            </div>
          </div>

          {/* Guarantees */}
          <div className="grid grid-cols-2 gap-3 pt-4 border-t border-sky-100 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <ShieldCheck aria-hidden="true" className="w-4 h-4 text-primary shrink-0" />
              <span>ضمانت اصالت و سلامت فیزیکی</span>
            </div>
            <div className="flex items-center gap-2">
              <Truck aria-hidden="true" className="w-4 h-4 text-primary shrink-0" />
              <span>ارسال اکسپرس پستی در سراسر کشور</span>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Product Specifications Section (جدول مشخصات کالا - ۵ ویژگی اصلی و فیلدهای اختصاصی) */}
      {(() => {
        const excludedSpecLabels = [
          "شناسه کالا",
          "وضعیت در انبار",
          "تعداد موجودی",
          "موجودی",
          "ضمانت کالا",
          "ضمانت",
        ];

        const customSpecs: { label: string; value: string }[] = Array.isArray(product?.metadata?.specifications)
          ? product.metadata.specifications
              .filter(
                (spec: any) =>
                  spec &&
                  spec.label &&
                  spec.value &&
                  !excludedSpecLabels.some((ex) => String(spec.label).includes(ex))
              )
              .map((spec: any) => ({ label: String(spec.label), value: String(spec.value) }))
          : [];

        // 1. جنس و متریال
        const hasMaterial = customSpecs.some((s) => s.label.includes("جنس"));
        const fallbackMaterial =
          product?.metadata?.material ||
          product?.metadata?.fabric ||
          options.find((o) => o.name.includes("جنس"))?.values?.map((v) => v.value).join("، ");
        if (!hasMaterial && fallbackMaterial) {
          customSpecs.push({ label: "جنس و متریال", value: String(fallbackMaterial) });
        }

        // 2. دسته‌بندی
        const hasCategory = customSpecs.some((s) => s.label.includes("دسته"));
        const fallbackCategory = product?.category || product?.category_name;
        if (!hasCategory && fallbackCategory) {
          customSpecs.push({ label: "دسته‌بندی", value: String(fallbackCategory) });
        }

        // 3. رنگ‌بندی
        const hasColor = customSpecs.some((s) => s.label.includes("رنگ"));
        const fallbackColor =
          product?.metadata?.color ||
          options.find((o) => o.name.includes("رنگ"))?.values?.map((v) => v.value).join("، ");
        if (!hasColor && fallbackColor) {
          customSpecs.push({ label: "رنگ‌بندی", value: String(fallbackColor) });
        }

        // 4. سایزبندی
        const hasSize = customSpecs.some((s) => s.label.includes("سایز"));
        const fallbackSize =
          product?.metadata?.size ||
          options.find((o) => o.name.includes("سایز"))?.values?.map((v) => v.value).join("، ");
        if (!hasSize && fallbackSize) {
          customSpecs.push({ label: "سایزبندی", value: String(fallbackSize) });
        }

        // 5. وزن خالص
        const hasWeight = customSpecs.some((s) => s.label.includes("وزن"));
        const fallbackWeight = matchedVariant?.weight || product?.metadata?.weight || product?.weight;
        if (!hasWeight && fallbackWeight && Number(fallbackWeight) > 1) {
          customSpecs.push({ label: "وزن خالص", value: `${Number(fallbackWeight).toLocaleString("fa-IR")} گرم` });
        }

        // 6. شرایط نگهداری و شستشو (در صورت تعریف در متادیتا)
        const hasCare = customSpecs.some((s) => s.label.includes("شستشو") || s.label.includes("نگهداری"));
        const fallbackCare = product?.metadata?.care;
        if (!hasCare && fallbackCare) {
          customSpecs.push({ label: "شرایط نگهداری و شستشو", value: String(fallbackCare) });
        }

        const hasInstaId = product.insta_id !== undefined && product.insta_id !== null;
        const hasSpecsToShow = hasInstaId || customSpecs.length > 0 || Boolean(sizeGuide);

        if (!hasSpecsToShow) return null;

        return (
          <div className="mb-12 sm:mb-16 bg-white border border-sky-100 rounded-2xl p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 pb-4 border-b border-sky-100">
              <div className="flex items-center gap-3">
                <div
                  aria-hidden="true"
                  className="w-11 h-11 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center p-2 shrink-0"
                >
                  <img
                    src="/clothes.svg"
                    alt=""
                    width={24}
                    height={24}
                    className="w-6 h-6 object-contain"
                  />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-black text-[#0B192C]">
                    مشخصات و ویژگی‌های کالا
                  </h2>
                  <p className="text-xs text-slate-600">
                    اطلاعات تکمیلی و مشخصات فنی کالا
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
                {sizeGuide && (
                  <button
                    type="button"
                    onClick={() => setIsSizeGuideOpen(true)}
                    className="inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-xl bg-sky-50 border border-sky-200 text-xs font-bold text-primary hover:bg-sky-100 hover:border-sky-300 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <Ruler aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />
                    <span>مشاهده راهنمای سایز</span>
                  </button>
                )}
                <span className="text-xs font-bold text-primary bg-sky-50 border border-sky-200 px-3 py-1 rounded-full">
                  {product?.category || product?.category_name || "پوشاک ماوی"}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
              {hasInstaId && (
                <div className="flex items-center justify-between p-3.5 sm:p-4 rounded-2xl bg-sky-50/40 border border-sky-100/80 hover:border-sky-200 transition-colors">
                  <span className="text-xs text-slate-600 font-medium">کد کالا:</span>
                  <span className="text-xs font-bold text-primary font-mono" dir="ltr">
                    {product.insta_id}
                  </span>
                </div>
              )}

              {customSpecs.map((spec: any, sIdx: number) => (
                <div
                  key={`custom-spec-${sIdx}`}
                  className="flex items-center justify-between p-3.5 sm:p-4 rounded-2xl bg-sky-50/40 border border-sky-100/80 hover:border-sky-200 transition-colors"
                >
                  <span className="text-xs text-slate-600 font-medium shrink-0">{spec.label}:</span>
                  <span className="text-xs font-bold text-[#0B192C] break-words text-end">{String(spec.value)}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Complete the Look (تکمیل استایل) */}
      {completeLook && completeLook.length > 0 && (
        <RelatedProductsSlider
          products={completeLook}
          isLoading={isLoading}
          currentProductId={product?.id || productIdOrSlug}
          title="تکمیل استایل (ست این لباس)"
          subtitle="پیشنهاد استایلیست‌ها برای ست کردن و تکمیل این لباس"
          badgeLabel="آیتم ست"
          headingId="complete-look-heading"
          icon={<Shirt aria-hidden="true" className="w-4 h-4 text-white" />}
          className="border-sky-100 bg-sky-50/40 rounded-2xl p-4 md:p-6"
        />
      )}

      {/* Set Items (اقلام همراه در تصویر) */}
      {setItems.length > 0 && (
        <RelatedProductsSlider
          products={setItems}
          isLoading={isLoading}
          currentProductId={product?.id || productIdOrSlug}
          title="اقلام همراه در تصویر این محصول"
          subtitle="محصولاتی که در کنار این لباس در تصویر دیده می‌شوند"
          badgeLabel="قلم"
          headingId="set-items-heading"
          icon={<Boxes aria-hidden="true" className="w-4 h-4 text-white" />}
          className="border-sky-100 bg-sky-50/40 rounded-2xl p-4 md:p-6"
        />
      )}

      {/* Related Products Slider Section */}
      <RelatedProductsSlider
        products={relatedProducts}
        isLoading={isRelatedLoading}
        currentProductId={product?.id || productIdOrSlug}
      />

      {/* Reviews & Social Proof */}
      <div id="reviews-section" className="border-t border-sky-100 pt-12 space-y-8 scroll-mt-24">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h2 className="text-xl md:text-2xl font-black text-[#0B192C] flex items-center gap-3">
            <div aria-hidden="true" className="w-9 h-9 rounded-xl bg-primary text-white flex items-center justify-center">
              <MessageSquare className="w-4 h-4 text-white" />
            </div>
            دیدگاه‌ها و نظرات خریداران ({ratingStats.count.toLocaleString("fa-IR")})
          </h2>
          {ratingStats.average !== null && (
            <div className="flex items-center gap-2 bg-white border border-sky-100 px-3.5 py-1.5 rounded-2xl self-start sm:self-auto">
              <div aria-hidden="true" className="flex items-center gap-1 text-amber-500">
                {[1, 2, 3, 4, 5].map((i) => (
                  <Star
                    key={i}
                    className={`w-3.5 h-3.5 ${
                      i <= Math.round(ratingStats.average!) ? "fill-current text-amber-500" : "text-slate-300"
                    }`}
                  />
                ))}
              </div>
              <span className="text-xs font-black text-[#0B192C]">
                {ratingStats.average.toLocaleString("fa-IR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} از ۵
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Review List */}
          <div className="lg:col-span-7 space-y-4">
            {reviews.length === 0 ? (
              <div className="bg-white border border-sky-100 rounded-2xl p-8 text-center space-y-2">
                <p className="text-slate-600 text-xs md:text-sm">
                  هنوز نظری برای این محصول ثبت نشده است. اولین نفری باشید که نظر خود را ثبت می‌کند!
                </p>
              </div>
            ) : (
              reviews.map((r) => (
                <div
                  key={r.id}
                  className="bg-white border border-sky-100 rounded-2xl p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#0B192C]">
                      {r.user_name || "کاربر خریدار"}
                    </span>
                    <div
                      role="img"
                      aria-label={`امتیاز ${toPersianDigits(r.rating || 5)} از ۵`}
                      className="flex items-center gap-1 text-amber-500"
                    >
                      {[...Array(5)].map((_, i) => (
                        <Star
                          key={i}
                          aria-hidden="true"
                          className={`w-3.5 h-3.5 ${
                            i < (r.rating || 5) ? "fill-current text-amber-500" : "text-slate-300"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                    {r.text}
                  </p>
                </div>
              ))
            )}
          </div>

          {/* New Review Form */}
          <div className="lg:col-span-5 bg-white border border-sky-100 rounded-2xl p-6 space-y-4 sticky top-28">
            <h3 className="text-sm font-black text-[#0B192C]">ثبت تجربه خرید شما</h3>
            <form onSubmit={handleReviewSubmit} noValidate className="space-y-4">
              <div className="space-y-2">
                <span id="review-rating-label" className="block text-xs font-medium text-slate-700">
                  امتیاز به کیفیت لباس
                </span>
                <div role="group" aria-labelledby="review-rating-label" className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      aria-label={`امتیاز ${toPersianDigits(star)} از ۵`}
                      aria-pressed={rating === star}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl cursor-pointer transition-colors hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                      <Star
                        aria-hidden="true"
                        className={`w-5 h-5 transition-colors ${
                          star <= rating ? "text-amber-500 fill-current" : "text-slate-300"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label htmlFor="review-text" className="block text-xs font-medium text-slate-700">
                  متن دیدگاه
                </label>
                <textarea
                  id="review-text"
                  value={reviewText}
                  onChange={(e) => setReviewText(e.target.value)}
                  placeholder="کیفیت دوخت، رنگ و تن‌خور لباس چگونه بود؟"
                  rows={4}
                  required
                  className="w-full bg-sky-50/60 border border-sky-200 rounded-xl p-3 text-xs text-slate-800 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:border-primary resize-none"
                />
              </div>

              <Button
                type="submit"
                disabled={isSubmittingReview}
                aria-busy={isSubmittingReview}
                className="w-full h-12 rounded-xl bg-primary text-white hover:bg-primary-hover font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                {isSubmittingReview ? (
                  <Loader2 aria-hidden="true" className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send aria-hidden="true" className="w-3.5 h-3.5" />
                )}
                {isSubmittingReview ? "در حال ثبت..." : "ارسال دیدگاه"}
              </Button>
            </form>
          </div>
        </div>
      </div>

      {/* Sticky Mobile Add to Cart Bottom Bar */}
      <div className="fixed bottom-0 inset-x-0 p-3.5 sm:p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-white border-t border-sky-100 z-40 md:hidden flex items-center gap-3">
        <Button
          type="button"
          onClick={toggleWishlist}
          variant="outline"
          aria-label={isSaved ? "حذف از علاقه‌مندی‌ها" : "افزودن به علاقه‌مندی‌ها"}
          aria-pressed={isSaved}
          className={`w-12 h-12 rounded-xl border transition-colors flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
            isSaved
              ? "border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100"
              : "border-sky-200 bg-white text-slate-700 hover:text-primary hover:bg-sky-50"
          }`}
        >
          <Heart aria-hidden="true" className={`w-5 h-5 ${isSaved ? "fill-current" : ""}`} />
        </Button>
        {isOutOfStock ? (
          <Button
            type="button"
            onClick={handleToggleStockAlert}
            disabled={isTogglingAlert}
            aria-busy={isTogglingAlert}
            className={`flex-1 h-12 rounded-xl text-xs sm:text-sm font-black transition-colors gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
              isSubscribedToActiveVariant
                ? "bg-sky-50 text-primary border border-sky-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200"
                : "bg-primary text-white hover:bg-primary-hover active:scale-[0.98]"
            }`}
          >
            {isTogglingAlert ? (
              <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
            ) : isSubscribedToActiveVariant ? (
              <>
                <Check aria-hidden="true" className="w-4 h-4" />
                <span>اطلاع پیامکی فعال است</span>
              </>
            ) : (
              <>
                <BellRing aria-hidden="true" className="w-4 h-4" />
                <span>موجود شد به من اطلاع بده</span>
              </>
            )}
          </Button>
        ) : (
          <Button
            type="button"
            onClick={handleAddToCart}
            disabled={isAdding}
            aria-busy={isAdding}
            className="flex-1 h-12 rounded-xl bg-primary text-white hover:bg-primary-hover text-xs sm:text-sm font-black transition-colors gap-2 cursor-pointer active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            {isAdding ? (
              <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
            ) : (
              <ShoppingBag aria-hidden="true" className="w-4 h-4" />
            )}
            {isAdding ? "در حال افزودن..." : `افزودن به سبد (${formatPrice(finalPayablePrice)})`}
          </Button>
        )}
      </div>

      <SizeGuideModal
        open={isSizeGuideOpen}
        onOpenChange={setIsSizeGuideOpen}
        sizeGuide={sizeGuide}
        productTitle={product.name || product.title}
      />
    </main>
  );
}
