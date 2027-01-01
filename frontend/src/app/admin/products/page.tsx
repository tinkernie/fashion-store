"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  Plus,
  Search,
  Pencil,
  Trash2,
  Archive,
  Eye,
  EyeOff,
  CheckCircle2,
  ExternalLink,
  Layers,
  Filter,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  RefreshCw,
  X,
  Sliders,
  Boxes,
  Tag,
  Check,
  Package,
  Hash,
  Copy,
  Barcode,
  FileSpreadsheet,
  Download,
  Ruler,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { adminApi } from "@/lib/admin-api";
import { getApiErrorMessage } from "@/lib/error-utils";
import { COLOR_MAP } from "@/lib/color-utils";
import MediaUploader from "@/components/admin/media-uploader";
import MultiMediaUploader from "@/components/admin/multi-media-uploader";
import ColorPickerField, { type ProductColor } from "@/components/admin/color-picker-field";
import ProductRelationsManager from "@/components/admin/product-relations-manager";
import ProductSizeGuideManager from "@/components/admin/product-size-guide-manager";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  formatPrice,
  formatPriceNumber,
  formatPriceInput,
  parsePrice,
  cleanPriceInput,
  deriveDiscountPercent,
  getDiscountInfo,
} from "@/lib/price-utils";
import { useNotifications } from "@/store/notifications";
import { useWishlist } from "@/store/wishlist";


interface OptionDef {
  name: string;
  valuesInput: string;
}

interface VariantItem {
  id?: string;
  name: string;
  sku: string;
  barcode?: string;
  price: string;
  initialPrice?: string;
  weight?: number;
  stock: number;
}

const ATTRIBUTE_CONFIGS = [
  { key: "color" as const, label: "رنگ", aliases: ["رنگ", "color"] },
  { key: "size" as const, label: "سایز", aliases: ["سایز", "size"] },
  { key: "material" as const, label: "جنس", aliases: ["جنس", "متریال", "material"] },
];

function parseAttrList(csv: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  csv
    .split(/[,،]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .forEach((val) => {
      if (!seen.has(val)) {
        seen.add(val);
        out.push(val);
      }
    });
  return out;
}

function isOptionAlias(optionName: string | undefined | null, aliases: string[]): boolean {
  const normalized = String(optionName || "").trim().toLowerCase();
  return aliases.includes(normalized);
}

/** Non-empty name → hex pairs from product.metadata.colors. */
function colorHexMap(stored: unknown): Map<string, string> {
  const map = new Map<string, string>();
  if (Array.isArray(stored)) {
    stored.forEach((c: { name?: unknown; hex?: unknown }) => {
      if (c?.name && typeof c.hex === "string" && c.hex) map.set(String(c.name).trim(), c.hex);
    });
  }
  return map;
}

/** Colour names currently on a product, with stored hexes or the map fallback. */
function colorSnapshot(product: { metadata?: { colors?: unknown; color?: unknown } } | null | undefined): Map<string, string> {
  const map = new Map<string, string>();
  const stored = product?.metadata?.colors;
  if (Array.isArray(stored) && stored.length > 0) {
    stored.forEach((c: { name?: unknown; hex?: unknown }) => {
      const name = String(c?.name ?? "").trim();
      if (name) map.set(name, typeof c.hex === "string" ? c.hex : "");
    });
    return map;
  }
  parseAttrList(String(product?.metadata?.color || "")).forEach((name) =>
    map.set(name, COLOR_MAP[name] || "")
  );
  return map;
}

/**
 * Backend rebuilds metadata.colors from OptionValue rows and gives unseen names hex ""
 * (products/services.py _reconcile_option_metadata), so picked hexes have to be resent
 * once the colour values exist. Remove when OptionValue carries its own colour.
 */
async function persistColorHexes(productId: string, hexByName: Map<string, string>) {
  const options = await adminApi.getProductOptions(productId).catch(() => null);
  if (!Array.isArray(options)) return;
  const colorOpt = options.find(
    (opt: { name?: string; values?: Array<{ value?: unknown }> }) =>
      isOptionAlias(opt?.name, ATTRIBUTE_CONFIGS[0].aliases)
  );
  const names: string[] = (colorOpt?.values || [])
    .map((v: { value?: unknown }) => String(v.value || "").trim())
    .filter(Boolean);
  if (names.length === 0) return;
  const colors = names.map((name) => ({
    name,
    hex: hexByName.get(name) || COLOR_MAP[name] || "",
  }));
  await adminApi.updateProduct(productId, { metadata: { colors } });
}

/** Seeds a newly created colour option with the product's existing colours; the first value sync would otherwise rebuild metadata.colors from DB values alone and drop the rest. */
async function seedColorOptionValues(
  productId: string,
  optionId: string,
  snapshot: Map<string, string>
) {
  const names = Array.from(snapshot.keys());
  if (names.length === 0) return;
  for (const name of names) {
    await adminApi.createOptionValue(productId, optionId, { value: name });
  }
  await persistColorHexes(productId, snapshot);
}

function doesProductMatchCategory(product: any, cat: any): boolean {
  if (!product || !cat) return false;
  const catId = String(cat.id || "").trim();
  const catSlug = String(cat.slug || "").trim();
  const catName = String(cat.name || "").trim();
  const prodCatId = String(product.category_id || product.category?.id || "").trim();
  const prodCatSlug = String(product.category_slug || product.category?.slug || "").trim();
  const prodCatName = String(
    product.category_name ||
      product.category?.name ||
      (typeof product.category === "string" ? product.category : "")
  ).trim();
  const rawCat = typeof product.category === "string" ? product.category.trim() : "";

  return Boolean(
    (catId && (prodCatId === catId || rawCat === catId)) ||
      (catSlug && (prodCatSlug === catSlug || rawCat === catSlug)) ||
      (catName && (prodCatName === catName || rawCat === catName))
  );
}

/**
 * Prefers the structured colours; falls back to the legacy CSV with hexes from COLOR_MAP.
 * Never derives colours from variant options: OptionValue carries no hex.
 */
function hydrateProductColors(product: unknown, csv: string): ProductColor[] {
  const stored = (product as { metadata?: { colors?: unknown } } | null)?.metadata?.colors;
  if (Array.isArray(stored)) {
    return (stored as Array<{ name?: unknown; hex?: unknown }>)
      .filter((c) => c?.name)
      .map((c) => ({
        name: String(c.name).trim(),
        hex: typeof c.hex === "string" ? c.hex : "",
      }));
  }
  return csv
    .split(/[,،]/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((name) => ({ name, hex: COLOR_MAP[name] || "" }));
}

function findMatchingCategory(product: any, categories: any[]): any | undefined {
  return categories.find((cat) => doesProductMatchCategory(product, cat));
}

export default function AdminProductsPage() {
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [collections, setCollections] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [uuidSearchQuery, setUuidSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");

  // Filters & Sorting State (Task 2)
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortFilter, setSortFilter] = useState<string>("newest");
  const [discountOnlyFilter, setDiscountOnlyFilter] = useState<boolean>(false);

  // Edit / Create Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any | null>(null);
  const [isOpeningProduct, setIsOpeningProduct] = useState(false);
  // Deep link (/admin/products?edit=<uuid>): guard against Strict Mode's double mount
  // and remember the modal was opened from the URL so closing can clean it up.
  const deepLinkHandledRef = useRef(false);
  const openedViaDeepLinkRef = useRef(false);

  // Form Fields
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [collectionId, setCollectionId] = useState("");
  const [price, setPrice] = useState("");
  // The admin types how much comes off; the percentage is derived for the badge.
  const [discountAmount, setDiscountAmount] = useState("");
  const [discountRemaining, setDiscountRemaining] = useState("۴۸ ساعت");
  // Derived, never typed. Clamped to 1..99 by the helper because the backend rejects the rest.
  const derivedDiscountPercent = useMemo(
    () => deriveDiscountPercent(price, discountAmount),
    [price, discountAmount]
  );
  const previewBasePrice = parsePrice(price);
  const isDiscountAmountTooHigh =
    discountAmount.trim() !== "" &&
    previewBasePrice > 0 &&
    parsePrice(discountAmount) >= previewBasePrice;
  const [weight, setWeight] = useState("1"); // Task 3: Default weight is 1
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [status, setStatus] = useState<string>("active");

  // SEO & Metadata State
  const [metaTitle, setMetaTitle] = useState("");
  const [metaDescription, setMetaDescription] = useState("");

  // Product Relations & Complete the Look Modal State
  const [selectedProductForRelations, setSelectedProductForRelations] = useState<any | null>(null);
  const [isRelationsModalOpen, setIsRelationsModalOpen] = useState(false);

  // Product Size Guide Modal State
  const [selectedProductForSizeGuide, setSelectedProductForSizeGuide] = useState<any | null>(null);
  const [isSizeGuideModalOpen, setIsSizeGuideModalOpen] = useState(false);

  // Clothing Variant Fields for in-modal generator (Task 4)
  const [clothingColors, setClothingColors] = useState<ProductColor[]>([]);
  const colorNamesCsv = clothingColors.map((c) => c.name).join(", ");
  const [clothingSize, setClothingSize] = useState<string>("");
  const [clothingMaterial, setClothingMaterial] = useState<string>("");
  const [clothingStock, setClothingStock] = useState<string>("5");
  const [variantsMatrix, setVariantsMatrix] = useState<VariantItem[]>([]);
  const [showVariantGenerator, setShowVariantGenerator] = useState(false);
  const [initialBasePrice, setInitialBasePrice] = useState<number>(0);
  const [applyBasePriceToVariants, setApplyBasePriceToVariants] = useState<boolean>(true);
  const [initialColorValues, setInitialColorValues] = useState<string[]>([]);
  const [initialSizeValues, setInitialSizeValues] = useState<string[]>([]);
  const [initialMaterialValues, setInitialMaterialValues] = useState<string[]>([]);

  // Dedicated Options & Variants Manager Modal State
  const [selectedProductForVariants, setSelectedProductForVariants] = useState<any | null>(null);
  const [isVariantModalOpen, setIsVariantModalOpen] = useState(false);
  const [productOptions, setProductOptions] = useState<any[]>([]);
  const [productVariants, setProductVariants] = useState<any[]>([]);
  const [isLoadingVariants, setIsLoadingVariants] = useState(false);
  const [newOptionName, setNewOptionName] = useState("");
  const [newValueInputs, setNewValueInputs] = useState<Record<string, string>>({});
  const [newValueHexInputs, setNewValueHexInputs] = useState<Record<string, string>>({});
  const [editingOptionValue, setEditingOptionValue] = useState<{
    optionId: string;
    valueId: string;
    text: string;
  } | null>(null);
  const [isSavingOptionValue, setIsSavingOptionValue] = useState(false);
  
  // Single Variant Add Form inside Variant Modal
  const [newVariantSku, setNewVariantSku] = useState("");
  const [newVariantBarcode, setNewVariantBarcode] = useState("");
  const [newVariantPrice, setNewVariantPrice] = useState("");
  const [newVariantWeight, setNewVariantWeight] = useState("1");
  const [newVariantStock, setNewVariantStock] = useState("10");
  const [selectedOptionValueIds, setSelectedOptionValueIds] = useState<Record<string, string>>({});

  // Variant Edit State inside Variant Modal (Task 9)
  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
  const [editVariantSku, setEditVariantSku] = useState("");
  const [editVariantBarcode, setEditVariantBarcode] = useState("");
  const [copiedBarcode, setCopiedBarcode] = useState<string | null>(null);
  const [editVariantPrice, setEditVariantPrice] = useState("");
  const [editVariantWeight, setEditVariantWeight] = useState("1");
  const [editVariantStock, setEditVariantStock] = useState("10");
  const [editOptionValueIds, setEditOptionValueIds] = useState<Record<string, string>>({});
  const [isSavingEditVariant, setIsSavingEditVariant] = useState(false);
  const [togglingStatusId, setTogglingStatusId] = useState<string | null>(null);

  // Dedicated Category Manager Modal State
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [newCatSlug, setNewCatSlug] = useState("");
  const [newCatDesc, setNewCatDesc] = useState("");
  const [newCatMetaTitle, setNewCatMetaTitle] = useState("");
  const [newCatMetaDesc, setNewCatMetaDesc] = useState("");
  const [newCatImageFile, setNewCatImageFile] = useState<File | null>(null);
  const [newCatImagePreview, setNewCatImagePreview] = useState("");
  const [isSubmittingCat, setIsSubmittingCat] = useState(false);

  // Category Inline Edit State
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState("");
  const [editCatSlug, setEditCatSlug] = useState("");
  const [editCatDesc, setEditCatDesc] = useState("");
  const [editCatMetaTitle, setEditCatMetaTitle] = useState("");
  const [editCatMetaDesc, setEditCatMetaDesc] = useState("");
  const [editCatImageFile, setEditCatImageFile] = useState<File | null>(null);
  const [editCatImagePreview, setEditCatImagePreview] = useState("");

  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    confirmText: string;
    onConfirm: () => Promise<void> | void;
  }>({
    isOpen: false,
    title: "",
    description: "",
    confirmText: "حذف",
    onConfirm: () => {},
  });

  const [isExportingTsv, setIsExportingTsv] = useState(false);

  const handleExportTsv = async () => {
    setIsExportingTsv(true);
    try {
      const { blob, filename, rowsCount } = await adminApi.exportVariantLabels(undefined, "tsv", true);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast.success(`فایل TSV بارکدها برای BarTender دانلود شد (${rowsCount.toLocaleString("fa-IR")} برچسب)`);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "خطا در دانلود فایل TSV"));
    } finally {
      setIsExportingTsv(false);
    }
  };

  useEffect(() => {
    const handleCatsUpdated = (e: any) => {
      if (e.detail && Array.isArray(e.detail)) {
        setCategories(e.detail);
      }
    };
    window.addEventListener("fashion_categories_updated", handleCatsUpdated);
    return () => window.removeEventListener("fashion_categories_updated", handleCatsUpdated);
  }, []);

  const loadCatalogData = async () => {
    setIsLoading(true);
    try {
      const [prodsRes, catsRes, colsRes] = await Promise.allSettled([
        adminApi.getProducts(),
        adminApi.getCategories(),
        adminApi.getCollections(),
      ]);

      if (prodsRes.status === "fulfilled") {
        const val = prodsRes.value;
        setProducts(Array.isArray(val) ? val : []);
      } else {
        toast.error("خطا در دریافت لیست کامل محصولات از سرور");
      }
      if (catsRes.status === "fulfilled") {
        setCategories(catsRes.value);
      }
      if (colsRes.status === "fulfilled") {
        setCollections(colsRes.value);
      }
    } catch (e) {
      console.error("Error loading catalog:", e);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenCreate = () => {
    setEditingProduct(null);
    setTitle("");
    setSlug("");
    setCategoryId(categories[0]?.id || "");
    setCollectionId("");
    setPrice("");
    setDiscountAmount("");
    setDiscountRemaining("۴۸ ساعت");
    setWeight("1"); // Task 3: Default weight is 1
    setDescription("");
    setMetaTitle("");
    setMetaDescription("");
    setImageUrl("");
    setImageUrls([]);
    setStatus("active");
    setClothingColors([]);
    setClothingSize("");
    setClothingMaterial("");
    setClothingStock("5");
    setVariantsMatrix([]);
    setShowVariantGenerator(false);
    setInitialBasePrice(0);
    setApplyBasePriceToVariants(true);
    setInitialColorValues([]);
    setInitialSizeValues([]);
    setInitialMaterialValues([]);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (p: any) => {
    setEditingProduct(p);
    setTitle(p.name || p.title || "");
    setSlug(p.slug || "");
    setMetaTitle(p.seo_metadata?.meta_title || "");
    setMetaDescription(p.seo_metadata?.meta_description || "");

    // Match against all known category identifiers; never silently default to categories[0] on edit
    const matchedCat = findMatchingCategory(p, categories);
    const matchedCatId = matchedCat?.id || p.category_id || p.category?.id || "";
    setCategoryId(matchedCatId ? String(matchedCatId) : "");
    setCollectionId(p.collection_id || p.collection?.id || "");
    setPrice(formatPriceInput(p.price)); // Task 1: Format with commas
    setInitialBasePrice(parsePrice(p.price));
    setApplyBasePriceToVariants(true);

    // Extract discount percent and price
    // A legacy percent-only product hydrates to the equivalent Toman amount.
    const discInfo = getDiscountInfo(p);
    if (discInfo.hasDiscount) {
      setDiscountAmount(formatPriceInput(discInfo.savings));
      setDiscountRemaining(discInfo.remainingTime || "۴۸ ساعت");
    } else {
      setDiscountAmount("");
      setDiscountRemaining("۴۸ ساعت");
    }

    const prodWeight = p.metadata?.weight || p.weight;
    setWeight(prodWeight ? String(prodWeight) : "1"); // Task 3: Default weight 1
    setDescription(p.description || "");

    // Prefer real DB variant option values over metadata so drifted products (metadata != DB) self-heal on save.
    const colorsSet = new Set<string>();
    const sizesSet = new Set<string>();
    const materialsSet = new Set<string>();
    if (Array.isArray(p.variants)) {
      p.variants.forEach((v: any) => {
        if (!v.is_placeholder && !v.sku?.endsWith("-DEFAULT") && Array.isArray(v.options)) {
          v.options.forEach((opt: any) => {
            const optName = String(opt.option_name || "").trim();
            const val = String(opt.value || "").trim();
            if (!val) return;
            if (isOptionAlias(optName, ATTRIBUTE_CONFIGS[0].aliases)) colorsSet.add(val);
            else if (isOptionAlias(optName, ATTRIBUTE_CONFIGS[1].aliases)) sizesSet.add(val);
            else if (isOptionAlias(optName, ATTRIBUTE_CONFIGS[2].aliases)) materialsSet.add(val);
          });
        }
      });
    }

    const extractedColor = colorsSet.size > 0 ? Array.from(colorsSet).join("، ") : (p.metadata?.color || "");
    const extractedSize = sizesSet.size > 0 ? Array.from(sizesSet).join("، ") : (p.metadata?.size || "");
    const extractedMaterial = materialsSet.size > 0 ? Array.from(materialsSet).join("، ") : (p.metadata?.material || "");

    let hydratedColors: ProductColor[];
    if (colorsSet.size > 0) {
      const storedHex = new Map<string, string>();
      const storedList = (p as { metadata?: { colors?: unknown } } | null)?.metadata?.colors;
      if (Array.isArray(storedList)) {
        (storedList as Array<{ name?: unknown; hex?: unknown }>).forEach((c) => {
          if (c?.name && typeof c.hex === "string") {
            storedHex.set(String(c.name).trim(), c.hex);
          }
        });
      }
      hydratedColors = Array.from(colorsSet).map((name) => ({
        name,
        hex: storedHex.get(name) || COLOR_MAP[name] || "",
      }));
    } else {
      hydratedColors = hydrateProductColors(p, extractedColor);
    }

    setClothingColors(hydratedColors);
    setClothingSize(extractedSize);
    setClothingMaterial(extractedMaterial);
    setInitialColorValues(hydratedColors.map((c) => c.name));
    setInitialSizeValues(parseAttrList(extractedSize));
    setInitialMaterialValues(parseAttrList(extractedMaterial));

    const extractedImages: string[] = [];
    if (Array.isArray(p.metadata?.images) && p.metadata.images.length > 0) {
      extractedImages.push(
        ...p.metadata.images.map((img: any) => (typeof img === "string" ? img : img?.url)).filter(Boolean)
      );
    } else if (Array.isArray(p.images) && p.images.length > 0) {
      extractedImages.push(
        ...p.images.map((img: any) => (typeof img === "string" ? img : img?.url)).filter(Boolean)
      );
    }
    if (extractedImages.length === 0) {
      const single = p.imageUrl || p.image_url || p.image;
      if (single) extractedImages.push(single);
    }
    setImageUrls(extractedImages);
    setImageUrl(extractedImages[0] || "");
    setStatus(p.status || "active");

    const realVariants = Array.isArray(p.variants)
      ? p.variants.filter((v: any) => !v.is_placeholder && !v.sku?.endsWith("-DEFAULT"))
      : [];

    if (realVariants.length > 0) {
      setVariantsMatrix(
        realVariants.map((v: any) => {
          let variantName = "";
          if (Array.isArray(v.options) && v.options.length > 0) {
            variantName = v.options.map((o: any) => o.value).filter(Boolean).join(" / ");
          }
          if (!variantName) {
            variantName = v.title || v.name || v.sku || "تنوع";
          }
          const formattedVariantPrice = formatPriceInput(v.price || p.price);
          return {
            id: v.id,
            name: variantName,
            sku: v.sku || "",
            price: formattedVariantPrice,
            initialPrice: formattedVariantPrice,
            weight: v.weight || prodWeight || 1,
            stock: v.stock ?? v.inventory?.available_quantity ?? 0,
          };
        })
      );
      setShowVariantGenerator(true);
    } else {
      setVariantsMatrix([]);
      setShowVariantGenerator(false);
    }
    setIsModalOpen(true);
  };

  // Deep-link entry point: fetch the single product instead of paging the whole catalogue.
  const openProductById = async (id: string) => {
    setIsOpeningProduct(true);
    try {
      // Categories only feed the <select>; handleOpenEdit falls back to product.category_id.
      const [product, cats] = await Promise.all([
        adminApi.getProduct(id),
        adminApi.getCategories().catch(() => []),
      ]);
      if (Array.isArray(cats) && cats.length > 0) setCategories(cats);
      handleOpenEdit(product);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "خطا در باز کردن محصول برای ویرایش"));
    } finally {
      setIsOpeningProduct(false);
      loadCatalogData(); // warm the list behind the modal
    }
  };

  const clearEditParam = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete("edit");
    window.history.replaceState({}, "", url.toString());
  };

  // Runs once on mount: ?edit=<uuid> opens that product directly, ?search=<code> filters the list.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const editId = params.get("edit");
    const searchCode = params.get("search");

    if (searchCode) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- window.location is client-only; this runs once after hydration
      setSearchQuery(searchCode);
    }

    if (editId) {
      // Strict Mode mounts twice; the deep link must fetch the product once.
      if (deepLinkHandledRef.current) return;
      deepLinkHandledRef.current = true;
      openedViaDeepLinkRef.current = true;
      void openProductById(editId);
    } else {
      void loadCatalogData();
    }
  }, []);

  // Open Dedicated Options & Variants Manager
  const handleOpenVariantManager = async (product: any) => {
    setSelectedProductForVariants(product);
    setIsVariantModalOpen(true);
    setIsLoadingVariants(true);
    try {
      const [opts, vars] = await Promise.all([
        adminApi.getProductOptions(product.id),
        adminApi.getVariants(product.id),
      ]);
      setProductOptions(opts);
      setProductVariants(vars);
      setNewVariantPrice(formatPriceInput(product.price)); // Task 1: Format with commas
      const prodWeight = product.metadata?.weight || product.weight || 1; // Task 3: Default 1
      setNewVariantWeight(String(prodWeight));
      setNewVariantSku(`${(product.slug || "PROD").toUpperCase().slice(0, 4)}-${Math.floor(100 + Math.random() * 900)}`);
    } catch (e) {
      console.error("Error loading product options & variants:", e);
      toast.error("خطا در بارگذاری مشخصات و تنوع‌ها");
    } finally {
      setIsLoadingVariants(false);
    }
  };

  const handleOpenRelationsManager = (product: any) => {
    setSelectedProductForRelations(product);
    setIsRelationsModalOpen(true);
  };

  const handleOpenSizeGuideManager = (product: any) => {
    setSelectedProductForSizeGuide(product);
    setIsSizeGuideModalOpen(true);
  };

  const handleAddProductOption = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOptionName.trim() || !selectedProductForVariants) return;
    const optionName = newOptionName.trim();
    const colorSnapshotBefore = colorSnapshot(selectedProductForVariants);
    try {
      const createdOption = await adminApi.createProductOption(selectedProductForVariants.id, {
        name: optionName,
      });
      if (isOptionAlias(optionName, ATTRIBUTE_CONFIGS[0].aliases)) {
        await seedColorOptionValues(selectedProductForVariants.id, createdOption.id, colorSnapshotBefore);
      }
      toast.success(`ویژگی "${newOptionName}" اضافه شد`);
      setNewOptionName("");
      const opts = await adminApi.getProductOptions(selectedProductForVariants.id);
      setProductOptions(opts);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "خطا در ثبت ویژگی");
    }
  };

  const handleDeleteProductOption = (optionId: string) => {
    setConfirmState({
      isOpen: true,
      title: "حذف ویژگی محصول",
      description: "آیا از حذف این ویژگی و تمامی مقادیر آن مطمئن هستید؟",
      confirmText: "حذف ویژگی",
      onConfirm: async () => {
        try {
          await adminApi.deleteProductOption(selectedProductForVariants.id, optionId);
          toast.success("ویژگی حذف شد");
          const opts = await adminApi.getProductOptions(selectedProductForVariants.id);
          setProductOptions(opts);
        } catch {
          toast.error("خطا در حذف ویژگی");
        }
      },
    });
  };

  const handleAddOptionValue = async (optionId: string) => {
    const val = newValueInputs[optionId]?.trim();
    if (!val || !selectedProductForVariants) return;
    const productId = selectedProductForVariants.id;
    const parentOpt = productOptions.find((o) => o.id === optionId);
    const isColorOpt = isOptionAlias(parentOpt?.name, ATTRIBUTE_CONFIGS[0].aliases);
    const hex = (newValueHexInputs[optionId] || "#111111").toLowerCase();
    try {
      await adminApi.createOptionValue(productId, optionId, {
        value: val,
      });
      setNewValueInputs((prev) => ({ ...prev, [optionId]: "" }));
      if (isColorOpt) {
        try {
          const fresh = await adminApi.getProduct(productId);
          const hexByName = colorHexMap(fresh?.metadata?.colors);
          hexByName.set(val, hex);
          await persistColorHexes(productId, hexByName);
          setNewValueHexInputs((prev) => ({ ...prev, [optionId]: "#111111" }));
        } catch {
          toast.warning(`مقدار «${val}» ثبت شد اما کد رنگ ذخیره نشد؛ رنگ آن را از فرم ویرایش محصول انتخاب کنید.`);
        }
      }
      toast.success(`مقدار "${val}" ثبت شد`);
      const opts = await adminApi.getProductOptions(productId);
      setProductOptions(opts);
    } catch (err: any) {
      toast.error(err?.response?.data?.detail || "خطا در ثبت مقدار");
    }
  };

  const handleDeleteOptionValue = async (optionId: string, valueId: string) => {
    try {
      await adminApi.deleteOptionValue(selectedProductForVariants.id, optionId, valueId);
      toast.success("مقدار حذف شد");
      const opts = await adminApi.getProductOptions(selectedProductForVariants.id);
      setProductOptions(opts);
    } catch {
      toast.error("خطا در حذف مقدار");
    }
  };

  const handleStartEditOptionValue = (optionId: string, valueId: string, currentValue: string) => {
    setEditingOptionValue({ optionId, valueId, text: currentValue });
  };

  const handleCancelEditOptionValue = () => {
    setEditingOptionValue(null);
  };

  const handleSaveOptionValue = async () => {
    if (!editingOptionValue || !selectedProductForVariants) return;
    const nextValue = editingOptionValue.text.trim();
    if (!nextValue) {
      toast.error("مقدار ویژگی نمی‌تواند خالی باشد");
      return;
    }

    const parentOpt = productOptions.find((o) => o.id === editingOptionValue.optionId);
    const currentValObj = parentOpt?.values?.find((v: any) => v.id === editingOptionValue.valueId);
    if (currentValObj && String(currentValObj.value).trim() === nextValue) {
      setEditingOptionValue(null);
      return;
    }

    setIsSavingOptionValue(true);
    try {
      await adminApi.updateOptionValue(
        selectedProductForVariants.id,
        editingOptionValue.optionId,
        editingOptionValue.valueId,
        { value: nextValue }
      );

      const [opts, vars] = await Promise.all([
        adminApi.getProductOptions(selectedProductForVariants.id),
        adminApi.getVariants(selectedProductForVariants.id),
      ]);
      setProductOptions(opts);
      setProductVariants(vars);
      setEditingOptionValue(null);

      // Backend OptionValueService syncs metadata/specifications and purges catalog caches atomically.
      const refreshedProduct = await adminApi.getProduct(selectedProductForVariants.id).catch(() => null);
      if (refreshedProduct) {
        setSelectedProductForVariants(refreshedProduct);
      }

      toast.success(`مقدار ویژگی به «${nextValue}» تغییر یافت`);
      loadCatalogData();
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "خطا در ویرایش مقدار ویژگی"));
    } finally {
      setIsSavingOptionValue(false);
    }
  };

  const handleCreateRealVariant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVariantSku.trim() || !newVariantPrice || !selectedProductForVariants) {
      toast.error("کد SKU و قیمت تنوع الزامی است");
      return;
    }

    // Task 5 & 8: Flexible attribute combinations (all options are optional)
    const selectedEntries = Object.entries(selectedOptionValueIds).filter(
      ([_, value_id]) => Boolean(value_id)
    );

    const optionValuesPayload = selectedEntries.map(([option_id, value_id]) => ({
      option_id,
      value_id,
    }));

    try {
      const createdVar = await adminApi.createVariant({
        product_id: selectedProductForVariants.id,
        sku: newVariantSku.trim().toUpperCase(),
        ...(newVariantBarcode.trim() ? { barcode: newVariantBarcode.trim() } : {}),
        price: parsePrice(newVariantPrice),
        weight: Number(newVariantWeight) > 0 ? Number(newVariantWeight) : 1, // Task 3
        availability: "in_stock",
        status: "published",
        option_values: optionValuesPayload,
      });

      if (newVariantStock.trim() !== "" && !isNaN(Number(newVariantStock)) && createdVar?.id) {
        await adminApi.setStockQuantity(createdVar.id, Math.max(0, parseInt(newVariantStock, 10)));
      }

      toast.success("تنوع جدید با موفقیت ایجاد شد");
      const vars = await adminApi.getVariants(selectedProductForVariants.id);
      setProductVariants(vars);
      setSelectedOptionValueIds({});
      setNewVariantBarcode("");
      setNewVariantSku(`${(selectedProductForVariants.slug || "PROD").toUpperCase().slice(0, 4)}-${Math.floor(100 + Math.random() * 900)}`);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "خطا در ایجاد تنوع"));
    }
  };

  const handleCreateDefaultClothingOptions = async () => {
    if (!selectedProductForVariants) return;
    try {
      const existingNames = productOptions.map((o) => o.name?.trim());
      const defaultsToCreate = ["رنگ", "سایز", "جنس"].filter(
        (name) => !existingNames.includes(name)
      );

      if (defaultsToCreate.length === 0) {
        toast.info("ویژگی‌های رنگ، سایز و جنس از قبل تعریف شده‌اند.");
        return;
      }

      const colorSnapshotBefore = colorSnapshot(selectedProductForVariants);
      for (const optName of defaultsToCreate) {
        const createdOption = await adminApi.createProductOption(selectedProductForVariants.id, {
          name: optName,
        });
        if (isOptionAlias(optName, ATTRIBUTE_CONFIGS[0].aliases)) {
          await seedColorOptionValues(selectedProductForVariants.id, createdOption.id, colorSnapshotBefore);
        }
      }
      toast.success("ویژگی‌های استاندارد لباس (رنگ، سایز، جنس) ایجاد شدند.");
      const opts = await adminApi.getProductOptions(selectedProductForVariants.id);
      setProductOptions(opts);
    } catch {
      toast.error("خطا در ایجاد ویژگی‌های پیش‌فرض");
    }
  };

  const handleDeleteVariant = (variantId: string) => {
    setConfirmState({
      isOpen: true,
      title: "حذف تنوع کالا",
      description: "آیا از حذف این تنوع کالا مطمئن هستید؟",
      confirmText: "حذف تنوع",
      onConfirm: async () => {
        try {
          await adminApi.deleteVariant(variantId);
          toast.success("تنوع حذف شد");
          const vars = await adminApi.getVariants(selectedProductForVariants.id);
          setProductVariants(vars);
        } catch {
          toast.error("خطا در حذف تنوع");
        }
      },
    });
  };

  // Variant Edit Handlers (Task 9)
  const startEditVariant = (v: any) => {
    setEditingVariantId(v.id);
    setEditVariantSku(v.sku || "");
    setEditVariantBarcode(v.barcode || "");
    setEditVariantPrice(formatPriceInput(String(v.price || 0)));
    setEditVariantWeight(String(v.weight || 1));
    const currentStock = v.stock ?? v.inventory?.available_quantity ?? 0;
    setEditVariantStock(String(currentStock));

    const currentOptions: Record<string, string> = {};
    if (Array.isArray(v.options)) {
      v.options.forEach((opt: any) => {
        if (opt.option_id && opt.value_id) {
          currentOptions[opt.option_id] = opt.value_id;
        }
      });
    }
    setEditOptionValueIds(currentOptions);
  };

  const cancelEditVariant = () => {
    setEditingVariantId(null);
    setEditVariantSku("");
    setEditVariantBarcode("");
    setEditVariantPrice("");
    setEditVariantWeight("1");
    setEditVariantStock("0");
    setEditOptionValueIds({});
  };

  const handleSaveEditVariant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVariantId || !selectedProductForVariants) return;
    if (!editVariantSku.trim() || !editVariantPrice) {
      toast.error("کد SKU و قیمت تنوع الزامی است");
      return;
    }

    const selectedEntries = Object.entries(editOptionValueIds).filter(
      ([_, value_id]) => Boolean(value_id)
    );

    const optionValuesPayload = selectedEntries.map(([option_id, value_id]) => ({
      option_id,
      value_id,
    }));

    setIsSavingEditVariant(true);
    try {
      await adminApi.updateVariant(editingVariantId, {
        sku: editVariantSku.trim().toUpperCase(),
        barcode: editVariantBarcode.trim(),
        price: parsePrice(editVariantPrice),
        weight: Number(editVariantWeight) > 0 ? Number(editVariantWeight) : 1,
        option_values: optionValuesPayload,
      });

      // Update absolute stock if provided
      if (editVariantStock.trim() !== "" && !isNaN(Number(editVariantStock))) {
        await adminApi.setStockQuantity(editingVariantId, Math.max(0, parseInt(editVariantStock, 10)));
      }

      toast.success("تنوع با موفقیت به‌روزرسانی شد");
      const vars = await adminApi.getVariants(selectedProductForVariants.id);
      setProductVariants(vars);
      cancelEditVariant();
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "خطا در ویرایش تنوع"));
    } finally {
      setIsSavingEditVariant(false);
    }
  };

  const handleToggleProductStatus = async (p: any) => {
    const isCurrentlyPublished = p.status === "published" || p.status === "active";
    const nextStatus = isCurrentlyPublished ? "draft" : "published";

    setTogglingStatusId(p.id);
    try {
      await adminApi.updateProduct(p.id, { status: nextStatus });
      toast.success(
        nextStatus === "published"
          ? `محصول «${p.name || p.title}» با موفقیت در فروشگاه منتشر شد.`
          : `محصول «${p.name || p.title}» به وضعیت پیش‌نویس (غیرفعال) تغییر یافت.`
      );
      const updated = await adminApi.getProducts();
      setProducts(updated);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "خطا در تغییر وضعیت انتشار محصول"));
    } finally {
      setTogglingStatusId(null);
    }
  };

  // Generate Combinatorial Matrix for in-product form (Task 5 & 8: Flexible 1-, 2-, or 3-attributes)
  const handleGenerateClothingVariants = (): VariantItem[] | null => {
    const colors = colorNamesCsv
      .split(/[,،]/)
      .map((v) => v.trim())
      .filter(Boolean);
    const sizes = clothingSize
      .split(/[,،]/)
      .map((v) => v.trim())
      .filter(Boolean);
    const materials = clothingMaterial
      .split(/[,،]/)
      .map((v) => v.trim())
      .filter(Boolean);

    // Collect non-empty attribute pools
    const attributePools: { name: string; values: string[] }[] = [];
    if (colors.length > 0) attributePools.push({ name: "رنگ", values: colors });
    if (sizes.length > 0) attributePools.push({ name: "سایز", values: sizes });
    if (materials.length > 0) attributePools.push({ name: "جنس", values: materials });

    if (attributePools.length === 0) {
      toast.error("لطفاً حداقل یکی از مشخصات (رنگ، سایز یا جنس) را وارد نمایید.");
      return null;
    }

    // Cartesian product across whatever pools are provided
    const cartesian = (arrays: string[][]): string[][] => {
      return arrays.reduce<string[][]>(
        (acc, curr) => acc.flatMap((x) => curr.map((y) => [...x, y])),
        [[]]
      );
    };

    const combinations = cartesian(attributePools.map((p) => p.values));
    const baseSlug = (slug || title).trim().toLowerCase().replace(/[^\w\u0600-\u06FF\s-]/g, "").replace(/\s+/g, "-") || "item";
    const generated: VariantItem[] = [];

    const defaultStock = Math.max(0, parseInt(clothingStock, 10) || 0);

    combinations.forEach((combo, idx) => {
      const comboName = combo.join(" / ");
      const comboSku = `${baseSlug.toUpperCase().slice(0, 3)}-${combo.map((v) => v.slice(0, 2).toUpperCase()).join("-")}-${idx + 1}`;
      generated.push({
        name: comboName,
        sku: comboSku,
        price: formatPriceInput(price) || "0",
        weight: Number(weight) > 0 ? Number(weight) : 1, // Task 3
        stock: defaultStock,
      });
    });

    setVariantsMatrix(generated);
    setShowVariantGenerator(true);
    toast.success(`${generated.length} تنوع لباس با موفقیت ایجاد شد.`);
    return generated;
  };

  const handleRemoveColorRequest = (color: ProductColor) => {
    const usage = variantsMatrix.filter((v) =>
      v.name.split(" / ").map((part) => part.trim()).includes(color.name)
    ).length;

    const remove = () => setClothingColors((prev) => prev.filter((c) => c.name !== color.name));

    if (usage === 0) {
      remove();
      return;
    }

    setConfirmState({
      isOpen: true,
      title: "حذف رنگ",
      description: `این رنگ در ${usage.toLocaleString("fa-IR")} تنوع استفاده شده است. با حذف آن، آن تنوع‌ها بدون رنگ می‌مانند. ادامه می‌دهید؟`,
      confirmText: "حذف رنگ",
      onConfirm: remove,
    });
  };

  const syncAttributeOptionValues = async (productId: string) => {
    const incoming: Record<"color" | "size" | "material", string[]> = {
      color: parseAttrList(colorNamesCsv),
      size: parseAttrList(clothingSize),
      material: parseAttrList(clothingMaterial),
    };
    const effectiveValues: Record<"color" | "size" | "material", string[]> = {
      color: [...incoming.color],
      size: [...incoming.size],
      material: [...incoming.material],
    };
    let effectiveColors = [...clothingColors];
    let renamedCount = 0;
    let failedCount = 0;
    const mismatchLabels: string[] = [];

    const existingOptions = await adminApi.getProductOptions(productId).catch(() => null);
    if (!Array.isArray(existingOptions)) {
      return {
        effectiveValues,
        effectiveColors,
        renamedCount,
        failedCount: 1,
        mismatchLabels,
      };
    }

    for (const cfg of ATTRIBUTE_CONFIGS) {
      const existingOpt = existingOptions.find((opt: any) => isOptionAlias(opt?.name, cfg.aliases));
      if (!existingOpt || !Array.isArray(existingOpt.values) || existingOpt.values.length === 0) {
        continue;
      }

      const existingVals: Array<{ id: string; value: string }> = existingOpt.values;
      const existingTexts = existingVals.map((v) => String(v.value || "").trim()).filter(Boolean);
      const nextList = incoming[cfg.key];

      const setsEqual =
        existingTexts.length === nextList.length &&
        existingTexts.every((text) => nextList.includes(text));
      if (setsEqual) {
        effectiveValues[cfg.key] = existingTexts;
        continue;
      }

      const removed = existingVals.filter((v) => !nextList.includes(String(v.value || "").trim()));
      const added = nextList.filter((val) => !existingTexts.includes(val));

      // Safe unambiguous 1-to-1 rename preserves variant FKs, SKUs, barcodes, and stock.
      if (removed.length > 0 && removed.length === added.length) {
        const nextEffective = [...existingTexts];
        for (let i = 0; i < removed.length; i++) {
          const oldItem = removed[i];
          const oldLabel = String(oldItem.value || "").trim();
          const newLabel = added[i];
          try {
            await adminApi.updateOptionValue(productId, existingOpt.id, oldItem.id, {
              value: newLabel,
            });
            renamedCount += 1;
            const replaceIdx = nextEffective.indexOf(oldLabel);
            if (replaceIdx >= 0) nextEffective[replaceIdx] = newLabel;
            if (cfg.key === "color") {
              effectiveColors = effectiveColors.map((c) =>
                c.name === oldLabel ? { ...c, name: newLabel } : c
              );
            }
          } catch {
            failedCount += 1;
          }
        }
        effectiveValues[cfg.key] = nextEffective;
      } else {
        // Never delete variants or drift metadata when attribute counts change.
        mismatchLabels.push(cfg.label);
        effectiveValues[cfg.key] = existingTexts;
        if (cfg.key === "color") {
          const hexMap = new Map(clothingColors.map((c) => [c.name, c.hex]));
          const storedHex = colorHexMap(editingProduct?.metadata?.colors);
          effectiveColors = existingTexts.map((name) => ({
            name,
            hex: hexMap.get(name) || storedHex.get(name) || COLOR_MAP[name] || "",
          }));
        }
      }
    }

    return {
      effectiveValues,
      effectiveColors,
      renamedCount,
      failedCount,
      mismatchLabels,
    };
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !price) {
      toast.error("نام و قیمت محصول الزامی است");
      return;
    }

    const matchedCategory = categories.find((c) => c.id === categoryId);
    const isUuid = (val?: string | null) => Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val));
    const validCatId = isUuid(categoryId) ? categoryId : undefined;
    const validColId = isUuid(collectionId) ? collectionId : undefined;

    if (!validCatId) {
      toast.error("لطفاً یک دسته‌بندی معتبر برای محصول انتخاب کنید");
      return;
    }

    // Auto-generate variants if user entered options but forgot to click generate
    let activeMatrix: VariantItem[] = [...variantsMatrix];
    const hasAnyClothingInput = Boolean(colorNamesCsv.trim() || clothingSize.trim() || clothingMaterial.trim());
    if (hasAnyClothingInput && activeMatrix.length === 0) {
      const generated = handleGenerateClothingVariants();
      if (generated && generated.length > 0) {
        activeMatrix = generated;
      }
    }

    const basePriceNum = parsePrice(price);
    const hasExistingVariants = Boolean(editingProduct && activeMatrix.some((vItem) => vItem.id));
    const basePriceChanged = Boolean(
      editingProduct && Math.round(basePriceNum) !== Math.round(initialBasePrice)
    );
    const bulkOverrideVariantPrices = hasExistingVariants && applyBasePriceToVariants && basePriceChanged;

    if (hasExistingVariants && !bulkOverrideVariantPrices) {
      const invalidVariant = activeMatrix.find((vItem) => vItem.id && parsePrice(vItem.price) <= 0);
      if (invalidVariant) {
        toast.error(`قیمت تنوع «${invalidVariant.name}» باید بیشتر از صفر باشد.`);
        return;
      }
    }

    let finalDiscountPrice: number | undefined = undefined;
    let finalDiscountPercent: number | null = null;

    // The amount is authoritative; the percentage is derived for the badge.
    const amountNum = parsePrice(discountAmount);
    if (discountAmount.trim() !== "" && amountNum > 0) {
      if (amountNum >= basePriceNum) {
        toast.error("مبلغ تخفیف باید کمتر از قیمت پایه باشد.");
        return;
      }
      const pct = deriveDiscountPercent(basePriceNum, amountNum);
      if (pct < 1) {
        toast.error("مبلغ تخفیف کمتر از ۱٪ قیمت است و قابل ثبت نیست. مبلغ بیشتری وارد کنید.");
        return;
      }
      finalDiscountPercent = pct;
      finalDiscountPrice = basePriceNum - amountNum;
    } else {
      finalDiscountPercent = 0; // clears the discount server-side
      finalDiscountPrice = undefined;
    }

    setIsLoading(true);
    const cleanSlug =
      (slug || title)
        .trim()
        .toLowerCase()
        .replace(/[^\w\u0600-\u06FF\s-]/g, "")
        .replace(/\s+/g, "-") || `prod-${Date.now()}`;

    const parsedWeight = Number(weight) > 0 ? Number(weight) : 1; // Task 3: Default weight is 1
    const finalRemaining = discountRemaining.trim() || "۴۸ ساعت";
    const primaryImg = imageUrls[0] || imageUrl || "";

    // Product publication status follows explicit selection (published vs draft)
    const targetStatus = status === "draft" ? "draft" : "published";

    try {
      let effectiveColorCsv = colorNamesCsv.trim();
      let effectiveSizeCsv = clothingSize.trim();
      let effectiveMaterialCsv = clothingMaterial.trim();
      let effectiveColors = clothingColors;
      let optionSyncFailedCount = 0;
      let optionMismatchLabels: string[] = [];

      const attrListChanged = (currentList: string[], initialList: string[]) =>
        currentList.length !== initialList.length ||
        currentList.some((v, idx) => v !== initialList[idx]);

      const shouldSyncOptions =
        hasExistingVariants &&
        (attrListChanged(parseAttrList(colorNamesCsv), initialColorValues) ||
          attrListChanged(parseAttrList(clothingSize), initialSizeValues) ||
          attrListChanged(parseAttrList(clothingMaterial), initialMaterialValues) ||
          parseAttrList(colorNamesCsv).join(", ") !== parseAttrList(String(editingProduct?.metadata?.color || "")).join(", ") ||
          parseAttrList(clothingSize).join(", ") !== parseAttrList(String(editingProduct?.metadata?.size || "")).join(", ") ||
          parseAttrList(clothingMaterial).join(", ") !== parseAttrList(String(editingProduct?.metadata?.material || "")).join(", "));

      if (shouldSyncOptions && editingProduct?.id) {
        const syncResult = await syncAttributeOptionValues(editingProduct.id);
        effectiveColorCsv = syncResult.effectiveValues.color.join(", ");
        effectiveSizeCsv = syncResult.effectiveValues.size.join(", ");
        effectiveMaterialCsv = syncResult.effectiveValues.material.join(", ");
        effectiveColors = syncResult.effectiveColors;
        optionSyncFailedCount = syncResult.failedCount;
        optionMismatchLabels = syncResult.mismatchLabels;
      }

      const payload: any = {
        title,
        slug: cleanSlug,
        category_id: validCatId,
        collection_id: validColId,
        price: Math.round(basePriceNum),
        ...(editingProduct ? { apply_price_to_variants: bulkOverrideVariantPrices } : {}),
        discount_percent: finalDiscountPercent,
        discount_price: finalDiscountPrice ? Math.round(finalDiscountPrice) : undefined,
        weight: parsedWeight,
        images: imageUrls,
        metadata: {
          ...(editingProduct?.metadata || {}),
          weight: parsedWeight,
          discount_percent: finalDiscountPercent && finalDiscountPercent > 0 ? finalDiscountPercent : null,
          discount_price: finalDiscountPrice ? String(Math.round(finalDiscountPrice)) : null,
          discount_remaining: finalDiscountPercent && finalDiscountPercent > 0 ? finalRemaining : null,
          images: imageUrls,
          color: effectiveColorCsv || undefined,
          colors: effectiveColors.length > 0 ? effectiveColors : undefined,
          size: effectiveSizeCsv || undefined,
          material: effectiveMaterialCsv || undefined,
          specifications: [
            effectiveMaterialCsv && { label: "جنس و متریال", value: effectiveMaterialCsv },
            effectiveColorCsv && { label: "رنگ‌بندی", value: effectiveColorCsv },
            effectiveSizeCsv && { label: "سایزبندی", value: effectiveSizeCsv },
            { label: "وزن خالص", value: `${parsedWeight} گرم` },
          ].filter(Boolean),
        },
        seo_metadata: {
          meta_title: metaTitle.trim() || undefined,
          meta_description: metaDescription.trim() || undefined,
        },
        description,
        image_url: primaryImg,
        status: targetStatus,
      };

      let targetProduct: any;
      if (editingProduct) {
        targetProduct = await adminApi.updateProduct(editingProduct.id, payload);
        toast.success("محصول با موفقیت بروزرسانی شد");
      } else {
        targetProduct = await adminApi.createProduct(payload);
        toast.success("محصول جدید با موفقیت اضافه شد");
      }

      const targetProdId = targetProduct?.id || editingProduct?.id;

      // Synchronize Variants and Inventory for both create and edit
      if (targetProdId && activeMatrix.length > 0) {
        try {
          // 1. Concurrent stock updates and single atomic bulk price update for individual variant edits
          const existingVariants = activeMatrix.filter((vItem) => Boolean(vItem.id));

          const existingStockUpdates = existingVariants
            .filter((vItem) => vItem.stock !== undefined && vItem.stock !== null && !isNaN(Number(vItem.stock)))
            .map((vItem) => adminApi.setStockQuantity(vItem.id!, Math.max(0, parseInt(String(vItem.stock), 10))));

          let failedSyncCount = 0;
          if (existingStockUpdates.length > 0) {
            const stockResults = await Promise.allSettled(existingStockUpdates);
            failedSyncCount += stockResults.filter((r) => r.status === "rejected").length;
          }

          // Bulk base-price overrides are already applied atomically by PATCH /api/admin/products/{id}/.
          if (!bulkOverrideVariantPrices) {
            const priceItems = existingVariants
              .map((vItem) => {
                const targetPrice = parsePrice(vItem.price);
                const originalPrice = parsePrice(vItem.initialPrice);
                if (!vItem.id || targetPrice <= 0 || targetPrice === originalPrice) return null;
                return { id: vItem.id, price: targetPrice };
              })
              .filter(Boolean) as Array<{ id: string; price: number }>;

            if (priceItems.length > 0) {
              try {
                await adminApi.bulkUpdateVariantPrices(priceItems);
              } catch (bulkErr) {
                console.warn("Atomic bulk variant price update failed:", bulkErr);
                failedSyncCount += priceItems.length;
              }
            }
          }

          if (failedSyncCount > 0) {
            toast.warning(
              `بروزرسانی ${failedSyncCount.toLocaleString("fa-IR")} مورد از قیمت یا موجودی تنوع‌ها ناموفق بود. لطفاً تنوع‌ها را بررسی کنید.`
            );
          }

          // 2. Provision newly added variants in matrix (items without an ID)
          const newVariantsToCreate = activeMatrix.filter((vItem) => !vItem.id);
          const createdColorValues: string[] = [];
          if (newVariantsToCreate.length > 0) {
            const optionsToCreate: { name: string; values: string[] }[] = [];
            if (colorNamesCsv.trim()) {
              optionsToCreate.push({
                name: "رنگ",
                values: colorNamesCsv.split(/[,،]+/).map((s) => s.trim()).filter(Boolean),
              });
            }
            if (clothingSize.trim()) {
              optionsToCreate.push({
                name: "سایز",
                values: clothingSize.split(/[,،]+/).map((s) => s.trim()).filter(Boolean),
              });
            }
            if (clothingMaterial.trim()) {
              optionsToCreate.push({
                name: "جنس",
                values: clothingMaterial.split(/[,،]+/).map((s) => s.trim()).filter(Boolean),
              });
            }

            const existingOptions = await adminApi.getProductOptions(targetProdId).catch(() => []);
            const optionMap: Record<string, { optId: string; valMap: Record<string, string> }> = {};

            if (Array.isArray(existingOptions)) {
              existingOptions.forEach((opt: any) => {
                const valMap: Record<string, string> = {};
                if (Array.isArray(opt.values)) {
                  opt.values.forEach((v: any) => {
                    valMap[v.value] = v.id;
                  });
                }
                optionMap[opt.name] = { optId: opt.id, valMap };
              });
            }

            for (const item of optionsToCreate) {
              let optEntry = optionMap[item.name];
              if (!optEntry) {
                const createdOpt = await adminApi.createProductOption(targetProdId, { name: item.name });
                optEntry = { optId: createdOpt.id, valMap: {} };
                optionMap[item.name] = optEntry;
              }
              for (const val of item.values) {
                if (!optEntry.valMap[val]) {
                  const createdVal = await adminApi.createOptionValue(targetProdId, optEntry.optId, { value: val });
                  optEntry.valMap[val] = createdVal.id;
                  if (item.name === "رنگ") createdColorValues.push(val);
                }
              }
            }

            for (const vItem of newVariantsToCreate) {
              const parts = vItem.name.split(" / ").map((s) => s.trim());
              const optValuesPayload: { option_id: string; value_id: string }[] = [];

              parts.forEach((valPart) => {
                Object.values(optionMap).forEach(({ optId, valMap }) => {
                  if (valMap[valPart]) {
                    optValuesPayload.push({ option_id: optId, value_id: valMap[valPart] });
                  }
                });
              });

              const createdVar = await adminApi.createVariant({
                product_id: targetProdId,
                sku: vItem.sku || `${(cleanSlug || "PROD").toUpperCase().slice(0, 4)}-${Math.floor(100 + Math.random() * 900)}`,
                price: parsePrice(vItem.price || String(basePriceNum)),
                weight: Number(vItem.weight) > 0 ? Number(vItem.weight) : parsedWeight,
                availability: "in_stock",
                status: targetStatus === "draft" ? "draft" : "published",
                option_values: optValuesPayload,
              });

              if (vItem.stock !== undefined && vItem.stock !== null && String(vItem.stock).trim() !== "" && !isNaN(Number(vItem.stock)) && createdVar?.id) {
                await adminApi.setStockQuantity(createdVar.id, Math.max(0, parseInt(String(vItem.stock), 10)));
              }
            }

            if (createdColorValues.length > 0) {
              const hexByName = colorHexMap(editingProduct?.metadata?.colors);
              clothingColors.forEach((c) => {
                if (c.hex) hexByName.set(c.name, c.hex);
              });
              await persistColorHexes(targetProdId, hexByName);
            }
          }
        } catch (variantSyncErr) {
          console.warn("Variant/stock synchronization encountered an issue:", variantSyncErr);
          toast.warning("اطلاعات محصول ذخیره شد، اما برخی تنوع‌ها یا مقادیر موجودی ممکن است نیاز به بازبینی داشته باشند.");
        }
      }

      if (optionSyncFailedCount > 0) {
        toast.warning(
          `بروزرسانی ${optionSyncFailedCount.toLocaleString("fa-IR")} مقدار ویژگی ناموفق بود. لطفاً از بخش «ویژگی‌ها» بررسی کنید.`
        );
      }

      if (optionMismatchLabels.length > 0) {
        toast.warning(
          `برای افزودن یا حذف مقادیر «${optionMismatchLabels.join("، ")}» از دکمه «ساخت ترکیبی تنوع‌های لباس» یا بخش «ویژگی‌ها» استفاده کنید تا تنوع‌ها و موجودی انبار حذف نشوند.`
        );
      }

      // Wishlist Discount Notification Dispatch:
      // When a product gets a discount, dispatch notification with discount details (percentage, new price, remaining time)
      if (finalDiscountPercent && finalDiscountPrice) {
        const prodId = targetProdId;
        useNotifications.getState().addNotification({
          id: `notif-discount-${prodId}-${Date.now()}`,
          type: "wishlist_discount",
          subject: `تخفیف ویژه: «${title}» تخفیف خورد!`,
          body: `خبر خوب! محصول «${title}» که در لیست علاقه‌مندی‌های شما قرار دارد، مشمول ${finalDiscountPercent}٪ تخفیف شد. قیمت جدید: ${formatPrice(finalDiscountPrice)}. مهلت استفاده: ${finalRemaining}.`,
          is_read: false,
          created_at: new Date().toISOString(),
          productId: prodId,
          productName: title,
          discountPercent: finalDiscountPercent,
          newPrice: finalDiscountPrice,
          remainingTime: finalRemaining,
        });

        const isWishlisted = useWishlist.getState().isInWishlist(prodId);
        if (isWishlisted) {
          toast.info(`اعلان تخفیف محصول «${title}» برای کاربران نشان‌کرده ارسال شد.`);
        }
      }

      setIsModalOpen(false);
      loadCatalogData();
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "خطا در ذخیره مشخصات محصول"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = (id: string, name: string) => {
    setConfirmState({
      isOpen: true,
      title: "حذف محصول",
      description: `آیا از حذف محصول «${name}» مطمئن هستید؟ این عملیات غیرقابل بازگشت است.`,
      confirmText: "حذف محصول",
      onConfirm: async () => {
        try {
          await adminApi.deleteProduct(id);
          toast.success("محصول با موفقیت حذف شد");
          setProducts((prev) => prev.filter((p) => p.id !== id));
        } catch (err) {
          toast.error(getApiErrorMessage(err, "خطا در حذف محصول"));
        }
      },
    });
  };


  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) {
      toast.error("نام دسته‌بندی الزامی است");
      return;
    }
    setIsSubmittingCat(true);
    try {
      const created = await adminApi.createCategory({
        name: newCatName.trim(),
        slug: newCatSlug.trim() || undefined,
        description: newCatDesc.trim() || undefined,
        imageFile: newCatImageFile || undefined,
        seo_metadata: (newCatMetaTitle || newCatMetaDesc) ? {
          meta_title: newCatMetaTitle.trim() || undefined,
          meta_description: newCatMetaDesc.trim() || undefined,
        } : undefined,
      });
      toast.success(`دسته‌بندی «${created.name}» با موفقیت اضافه شد`);
      setNewCatName("");
      setNewCatSlug("");
      setNewCatDesc("");
      setNewCatMetaTitle("");
      setNewCatMetaDesc("");
      setNewCatImageFile(null);
      setNewCatImagePreview("");
      const updatedCats = await adminApi.getCategories();
      setCategories(updatedCats);
      if (isModalOpen) {
        setCategoryId(created.id);
        setIsCategoryModalOpen(false);
      }
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "خطا در ایجاد دسته‌بندی"));
    } finally {
      setIsSubmittingCat(false);
    }
  };

  const handleStartEditCat = (cat: any) => {
    setEditingCatId(cat.id);
    setEditCatName(cat.name);
    setEditCatSlug(cat.slug);
    setEditCatDesc(cat.description || "");
    setEditCatMetaTitle(cat.seo_metadata?.meta_title || cat.meta_title || "");
    setEditCatMetaDesc(cat.seo_metadata?.meta_description || cat.meta_description || "");
    setEditCatImageFile(null);
    setEditCatImagePreview(cat.image || "");
  };

  const handleCancelEditCat = () => {
    setEditingCatId(null);
    setEditCatName("");
    setEditCatSlug("");
    setEditCatDesc("");
    setEditCatMetaTitle("");
    setEditCatMetaDesc("");
    setEditCatImageFile(null);
    setEditCatImagePreview("");
  };

  const handleSaveEditCat = async (id: string) => {
    if (!editCatName.trim()) {
      toast.error("نام دسته‌بندی الزامی است");
      return;
    }
    try {
      await adminApi.updateCategory(id, {
        name: editCatName.trim(),
        slug: editCatSlug.trim() || undefined,
        description: editCatDesc.trim() || undefined,
        imageFile: editCatImageFile || undefined,
        seo_metadata: {
          meta_title: editCatMetaTitle.trim() || undefined,
          meta_description: editCatMetaDesc.trim() || undefined,
        },
      });
      toast.success("دسته‌بندی با موفقیت بروزرسانی شد");
      handleCancelEditCat();
      const updatedCats = await adminApi.getCategories();
      setCategories(updatedCats);
    } catch (err: any) {
      toast.error(getApiErrorMessage(err, "خطا در بروزرسانی دسته‌بندی"));
    }
  };

  const handleDeleteCat = (id: string, name: string) => {
    setConfirmState({
      isOpen: true,
      title: "حذف دسته‌بندی",
      description: `آیا از حذف دسته‌بندی «${name}» اطمینان دارید؟`,
      confirmText: "حذف دسته‌بندی",
      onConfirm: async () => {
        try {
          await adminApi.deleteCategory(id);
          toast.success(`دسته‌بندی «${name}» حذف شد`);
          const updatedCats = await adminApi.getCategories();
          setCategories(updatedCats);
          if (selectedCategory === id) setSelectedCategory("all");
          if (categoryId === id) setCategoryId(updatedCats[0]?.id || "");
        } catch (err: any) {
          toast.error(getApiErrorMessage(err, "خطا در حذف دسته‌بندی"));
        }
      },
    });
  };

  const filteredProducts = products.filter((p) => {
    const name = (p.name || p.title || "").toLowerCase();
    const slug = (p.slug || "").toLowerCase();
    const id = String(p.id || "").toLowerCase();
    const code = p.insta_id !== undefined && p.insta_id !== null ? String(p.insta_id) : "";
    const query = searchQuery.trim().toLowerCase();
    const uuidQuery = uuidSearchQuery.trim().toLowerCase();

    // General search matches name, slug, UUID, or sequential insta_id code
    const matchesGeneralQuery =
      !query ||
      name.includes(query) ||
      slug.includes(query) ||
      id.includes(query) ||
      code === query ||
      code.includes(query) ||
      (Array.isArray(p.variants) &&
        p.variants.some(
          (v: any) =>
            (v.sku && String(v.sku).toLowerCase().includes(query)) ||
            (v.barcode && String(v.barcode).toLowerCase().includes(query))
        ));

    // Dedicated UUID search matches product ID
    const matchesUuidQuery =
      !uuidQuery ||
      id.includes(uuidQuery);

    const matchedFilterCat = categories.find((c) => c.id === selectedCategory);
    const matchesCategory =
      selectedCategory === "all" ||
      (matchedFilterCat
        ? doesProductMatchCategory(p, matchedFilterCat)
        : p.category === selectedCategory ||
          p.category?.name === selectedCategory ||
          p.category?.slug === selectedCategory ||
          p.category_slug === selectedCategory ||
          p.category_id === selectedCategory);

    // Status filter (Task 2)
    const normalizedStatus = p.status === "active" ? "published" : p.status;
    const matchesStatus =
      statusFilter === "all" || normalizedStatus === statusFilter;

    // Discount filter (Task 2)
    const discInfo = getDiscountInfo(p);
    const matchesDiscount = !discountOnlyFilter || discInfo.hasDiscount;

    return (
      matchesGeneralQuery &&
      matchesUuidQuery &&
      matchesCategory &&
      matchesStatus &&
      matchesDiscount
    );
  }).sort((a, b) => {
    // Sorting (Task 2)
    const priceA = parsePrice(a.price);
    const priceB = parsePrice(b.price);
    const dateA = new Date(a.created_at || 0).getTime();
    const dateB = new Date(b.created_at || 0).getTime();

    switch (sortFilter) {
      case "price_asc":
        return priceA - priceB;
      case "price_desc":
        return priceB - priceA;
      case "oldest":
        return dateA - dateB;
      case "newest":
      default:
        return dateB - dateA;
    }
  });

  return (
    <div className="space-y-8 text-end" dir="rtl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground flex items-center gap-3">
            <ShoppingBag className="w-8 h-8 text-primary" aria-hidden="true" />
            کاتالوگ و مدیریت محصولات
          </h1>
          <p className="text-xs md:text-sm text-muted-foreground mt-1">
            مشاهده، افزودن، ویرایش قیمت‌ها، تصاویر مستقیم و مدیریت تنوع‌های کالا (رنگ، سایز و انبار)
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            type="button"
            onClick={loadCatalogData}
            disabled={isLoading}
            variant="outline"
            className="h-11 px-4 rounded-xl border-border bg-muted text-foreground hover:bg-accent font-bold text-xs flex items-center gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`} aria-hidden="true" />
            بروزرسانی
          </Button>

          <Button
            type="button"
            onClick={() => setIsCategoryModalOpen(true)}
            variant="outline"
            className="h-11 px-4 rounded-xl border-primary/20 bg-primary/10 text-primary hover:bg-primary/15 font-bold text-xs flex items-center gap-2 shrink-0"
          >
            <Layers className="w-4 h-4 text-primary" aria-hidden="true" />
            مدیریت دسته‌بندی‌ها ({categories.length.toLocaleString("fa-IR")})
          </Button>

          <Button
            type="button"
            onClick={handleExportTsv}
            disabled={isExportingTsv}
            variant="outline"
            className="h-11 px-4 rounded-xl border-primary/20 bg-primary/10 text-primary hover:bg-primary/15 font-bold text-xs flex items-center gap-2 shrink-0 transition-colors"
            title="دانلود فایل TSV تمام بارکدها برای چاپ در BarTender"
          >
            {isExportingTsv ? (
              <Loader2 className="w-4 h-4 animate-spin text-primary" aria-hidden="true" />
            ) : (
              <FileSpreadsheet className="w-4 h-4 text-primary" aria-hidden="true" />
            )}
            <span>خروجی TSV بارکدها</span>
          </Button>

          <Button
            type="button"
            onClick={handleOpenCreate}
            className="h-11 px-5 rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover font-bold text-xs flex items-center gap-2 shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            افزودن لباس جدید
          </Button>
        </div>
      </div>

      {/* Control Bar: Search & Category Filter */}
      <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-4">
        {/* Search Inputs Group */}
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full xl:max-w-2xl">
          {/* General Name / Slug Search */}
          <div className="flex items-center gap-3 bg-card border border-input rounded-2xl px-4 min-h-11 w-full sm:flex-1 focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30 transition-colors">
            <Search className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="جستجوی محصول"
              placeholder="جستجوی محصول بر اساس نام یا نامک..."
              className="flex-1 h-11 bg-transparent border-none outline-none text-foreground text-xs placeholder:text-muted-foreground"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="پاک کردن جستجو"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Dedicated UUID Search Bar */}
          <div className="flex items-center gap-2.5 bg-card border border-input focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30 rounded-2xl px-3.5 min-h-11 w-full sm:w-72 transition-colors">
            <Hash className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <input
              type="search"
              value={uuidSearchQuery}
              onChange={(e) => setUuidSearchQuery(e.target.value)}
              aria-label="جستجو بر اساس شناسه محصول"
              placeholder="جستجو بر اساس UUID (شناسه)..."
              dir="ltr"
              className="flex-1 h-11 bg-transparent border-none outline-none text-foreground font-mono text-xs placeholder:text-muted-foreground placeholder:font-sans placeholder:text-end"
            />
            {uuidSearchQuery && (
              <button
                type="button"
                onClick={() => setUuidSearchQuery("")}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="پاک کردن شناسه"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-2 overflow-x-auto hide-scrollbar w-full xl:w-auto pb-1">
          <button
            type="button"
            aria-pressed={selectedCategory === "all"}
            onClick={() => setSelectedCategory("all")}
            className={`inline-flex items-center justify-center min-h-10 px-3 rounded-xl text-xs font-bold transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              selectedCategory === "all"
                ? "bg-primary text-primary-foreground font-bold"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            همه ({products.length.toLocaleString("fa-IR")})
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={selectedCategory === c.id}
              onClick={() => setSelectedCategory(c.id)}
              className={`inline-flex items-center justify-center min-h-10 px-3 rounded-xl text-xs font-bold transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                selectedCategory === c.id
                  ? "bg-primary text-primary-foreground font-bold"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      {/* Secondary Filter & Sorting Toolbar (Task 2: Status, Price Sort, Date Sort, Discount Filter) */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-card border border-border rounded-2xl">
        <div className="flex flex-wrap items-center gap-3">
          {/* Status Filter */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground font-medium">وضعیت:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="فیلتر وضعیت محصول"
              className="h-11 bg-card border border-border text-foreground text-xs rounded-xl px-3 outline-none cursor-pointer focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="all">همه وضعیت‌ها</option>
              <option value="published">منتشر شده (فعال)</option>
              <option value="draft">پیش‌نویس</option>
              <option value="archived">بایگانی‌شده</option>
            </select>
          </div>

          {/* Sort Filter: Price and Date */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground font-medium">مرتب‌سازی:</span>
            <select
              value={sortFilter}
              onChange={(e) => setSortFilter(e.target.value)}
              className="bg-card border border-border text-foreground text-xs rounded-xl px-3 py-1.5 outline-none focus:border-ring cursor-pointer focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="newest">جدیدترین محصولات</option>
              <option value="oldest">قدیمی‌ترین محصولات</option>
              <option value="price_asc">قیمت: صعودی (ارزان‌ترین)</option>
              <option value="price_desc">قیمت: نزولی (گران‌ترین)</option>
            </select>
          </div>

          {/* Discount Toggle Button */}
          <button
            type="button"
            onClick={() => setDiscountOnlyFilter((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 border cursor-pointer ${
              discountOnlyFilter
 ?"bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-muted text-muted-foreground hover:text-foreground border-border"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
            <span>محصولات دارای تخفیف</span>
          </button>
        </div>

        {/* Counter and Reset */}
        <div className="flex items-center gap-3 text-xs">
          <span className="text-muted-foreground">
            نمایش <strong className="tabular-nums text-foreground">{filteredProducts.length.toLocaleString("fa-IR")}</strong> از {products.length.toLocaleString("fa-IR")} محصول
          </span>
          {(statusFilter !== "all" || sortFilter !== "newest" || discountOnlyFilter || selectedCategory !== "all" || searchQuery || uuidSearchQuery) && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter("all");
                setSortFilter("newest");
                setDiscountOnlyFilter(false);
                setSelectedCategory("all");
                setSearchQuery("");
                setUuidSearchQuery("");
              }}
              className="inline-flex items-center min-h-10 text-primary hover:text-primary-hover text-[11px] font-bold underline underline-offset-4 cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              پاک‌سازی فیلترها
            </button>
          )}
        </div>
      </div>

      {/* Products Table */}
      {isOpeningProduct ? (
        <div
          className="bg-card border border-border rounded-2xl py-16 flex items-center justify-center gap-3 text-foreground text-xs font-bold"
          role="status"
        >
          <Loader2 className="w-4 h-4 animate-spin text-primary" aria-hidden="true" />
          در حال باز کردن محصول...
        </div>
      ) : (
 <div className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-end text-xs">
            <thead className="bg-card text-muted-foreground border-b border-border">
              <tr>
                <th scope="col" className="py-4 px-6 font-bold">محصول</th>
                <th scope="col" className="py-4 px-4 font-bold">دسته‌بندی</th>
                <th scope="col" className="py-4 px-4 font-bold">قیمت پایه (تومان)</th>
                <th scope="col" className="py-4 px-4 font-bold">مدیریت تنوع و ویژگی‌ها</th>
                <th scope="col" className="py-4 px-4 font-bold">وضعیت</th>
                <th scope="col" className="py-4 px-6 font-bold text-start">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-muted-foreground">
                    محصولی با مشخصات فوق یافت نشد.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((p) => {
                  const productImagesCount = Array.isArray(p.metadata?.images)
                    ? p.metadata.images.length
                    : Array.isArray(p.images)
                    ? p.images.length
                    : 1;
                  const img =
                    p.imageUrl ||
                    p.image_url ||
                    p.image ||
                    (Array.isArray(p.metadata?.images) && p.metadata.images[0]) ||
                    (Array.isArray(p.images) && (typeof p.images[0] === "string" ? p.images[0] : p.images[0]?.url)) ||
                    "/placeholder.webp";
                  const matchedCat = findMatchingCategory(p, categories);
                  const catName =
                    matchedCat?.name ||
                    p.category_name ||
                    p.category?.name ||
                    (typeof p.category === "string" ? p.category : "") ||
                    "نامشخص";

                  return (
                    <tr key={p.id} className="hover:bg-accent transition-colors">
                      {/* Product Name & Image & UUID */}
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-3">
                          <div className="flex flex-col items-center gap-1 shrink-0">
                            <div className="relative">
                              <img
                                src={img}
                                alt={p.name || p.title}
                                className="w-12 h-14 object-cover rounded-xl border border-border"
                              />
                              {productImagesCount > 1 && (
                                <span
                                  className="absolute -top-1.5 -end-1.5 px-1 py-0.2 rounded-full bg-primary text-primary-foreground font-bold text-[11px] shadow"
                                  title={`${productImagesCount} تصویر برای این کالا`}
                                >
                                  {productImagesCount}
                                </span>
                              )}
                            </div>
                            {/* Short UUID displayed under photo as ID */}
                            <button
                              type="button"
                              onClick={() => {
                                if (p.id) {
                                  navigator.clipboard.writeText(p.id);
                                  toast.success(`شناسه ${p.id.slice(0, 8)} کپی شد`);
                                }
                              }}
                              className="inline-flex items-center min-h-8 font-mono text-[11px] text-foreground bg-muted hover:bg-accent px-2 py-0.5 rounded-lg border border-border max-w-[64px] truncate cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              aria-label="کپی شناسه محصول"
                              title={`شناسه کامل: ${p.id} (کلیک برای کپی)`}
                              dir="ltr"
                            >
                              {p.id ? String(p.id).slice(0, 8) : "ثبت نشده"}
                            </button>
                          </div>
                          <div className="space-y-1 min-w-0">
                            <span className="font-bold text-foreground text-xs block truncate max-w-xs">
                              {p.name || p.title}
                            </span>
                            <div className="flex items-center gap-2 flex-wrap">
                              {p.insta_id !== undefined && p.insta_id !== null && (
                                <button
                                  type="button"
                                  onClick={() => setSearchQuery(String(p.insta_id))}
                                  className="text-[11px] font-mono font-bold text-primary bg-primary/10 hover:bg-primary/15 border border-primary/20 px-2 py-1 rounded-lg flex items-center gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                  aria-label={`فیلتر محصولات با کد ${p.insta_id}`}
                                  title={`کد محصول: ${p.insta_id} (کلیک جهت فیلتر)`}
                                  dir="ltr"
                                >
                                  <span>کد: {p.insta_id}</span>
                                </button>
                              )}
                              <span className="text-[11px] text-muted-foreground font-mono block" dir="ltr">
                                {p.slug}
                              </span>
                              {p.id && (
                                <button
                                  type="button"
                                  onClick={() => setUuidSearchQuery(p.id.slice(0, 8))}
                                  className="text-[11px] text-muted-foreground hover:text-primary font-mono hidden sm:inline-flex items-center min-h-8 gap-1 cursor-pointer transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                  title="فیلتر بر اساس این شناسه"
                                  dir="ltr"
                                >
                                  <span>ID: {p.id.slice(0, 8)}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Category */}
                      <td className="py-4 px-4">
                        <span className="px-2.5 py-1 rounded-full bg-muted text-foreground border border-border text-[11px]">
                          {catName}
                        </span>
                      </td>

                      {/* Price */}
                      <td className="py-4 px-4">
                        {(() => {
                          const disc = getDiscountInfo(p);
                          if (disc.hasDiscount) {
                            return (
                              <div className="flex flex-col">
                                <span className="text-[11px] text-muted-foreground line-through">
                                  {formatPrice(disc.basePrice)}
                                </span>
                                <span className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
                                  {formatPrice(disc.discountPrice)}
                                  <span className="text-[11px] px-1.5 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">
                                    ٪{Number(disc.discountPercent).toLocaleString("fa-IR")}
                                  </span>
                                </span>
                              </div>
                            );
                          }
                          return (
                            <span className="font-bold text-foreground text-xs">
                              {p.price ? formatPrice(p.price) : "تماس بگیرید"}
                            </span>
                          );
                        })()}
                      </td>

                      {/* Variants & Relations Actions */}
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Button
                            type="button"
                            onClick={() => handleOpenVariantManager(p)}
                            variant="outline"
                            className="h-10 px-3 rounded-xl border-primary/20 bg-primary/10 text-primary hover:bg-primary/15 font-bold text-[11px] flex items-center gap-1.5"
                            title="مدیریت ویژگی‌ها و تنوع‌های لباس"
                          >
                            <Boxes className="w-3.5 h-3.5" aria-hidden="true" />
                            ویژگی‌ها
                          </Button>
                          <Button
                            type="button"
                            onClick={() => handleOpenRelationsManager(p)}
                            variant="outline"
                            className="h-10 px-3 rounded-xl border-primary/20 bg-primary/10 text-primary hover:bg-primary/15 font-bold text-[11px] flex items-center gap-1.5"
                            title="تنظیم ست کامل و پیشنهادات مشابه"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                            ست و پیشنهادات
                          </Button>
                          <Button
                            type="button"
                            onClick={() => handleOpenSizeGuideManager(p)}
                            variant="outline"
                            className="h-10 px-3 rounded-xl border-primary/20 bg-primary/10 text-primary hover:bg-primary/15 font-bold text-[11px] flex items-center gap-1.5"
                            title="مدیریت جدول راهنمای سایز محصول"
                          >
                            <Ruler className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                            راهنمای سایز
                          </Button>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-4 px-4">
                        <button
                          type="button"
                          disabled={togglingStatusId === p.id}
                          onClick={() => handleToggleProductStatus(p)}
                          className={`min-h-10 px-3 py-1 rounded-full text-[11px] font-bold border transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            p.status === "published" || p.status === "active"
                              ? "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200"
                              : "bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200"
                          }`}
                          title={
                            p.status === "published" || p.status === "active"
                              ? "محصول در فروشگاه منتشر شده است. جهت تغییر به پیش‌نویس (غیرفعال) کلیک کنید."
                              : "محصول در وضعیت پیش‌نویس است. جهت انتشار فوری در فروشگاه کلیک کنید."
                          }
                        >
                          {togglingStatusId === p.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                          ) : (
                            <span aria-hidden="true"
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                p.status === "published" || p.status === "active"
                                  ? "bg-emerald-500"
                                  : "bg-primary"
                              }`}
                            />
                          )}
                          <span>
                            {p.status === "published" || p.status === "active"
                              ? "منتشر شده"
                              : "پیش‌نویس (کلیک جهت انتشار)"}
                          </span>
                        </button>
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-6 text-start">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={togglingStatusId === p.id}
                            onClick={() => handleToggleProductStatus(p)}
                            className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                              p.status === "published" || p.status === "active"
                                ? "text-emerald-700 hover:bg-emerald-100"
                                : "text-amber-700 hover:bg-amber-100"
                            }`}
                            title={
                              p.status === "published" || p.status === "active"
                                ? "غیرفعال‌سازی (انتقال به پیش‌نویس)"
                                : "انتشار در فروشگاه"
                            }
                            aria-label={
                              p.status === "published" || p.status === "active"
                                ? `غیرفعال‌سازی ${p.name || p.title}`
                                : `انتشار ${p.name || p.title} در فروشگاه`
                            }
                          >
                            {togglingStatusId === p.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                            ) : p.status === "published" || p.status === "active" ? (
                              <Eye className="w-4 h-4" aria-hidden="true" />
                            ) : (
                              <EyeOff className="w-4 h-4" aria-hidden="true" />
                            )}
                          </button>

                          <Link
                            href={`/products/${p.slug || p.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground hover:bg-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            title="مشاهده در فروشگاه"
                            aria-label={`مشاهده ${p.name || p.title} در فروشگاه`}
                          >
                            <ExternalLink className="w-4 h-4" aria-hidden="true" />
                          </Link>

                          <button
                            type="button"
                            onClick={() => handleOpenEdit(p)}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground hover:text-primary hover:bg-accent transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            title="ویرایش محصول"
                            aria-label={`ویرایش ${p.name || p.title}`}
                          >
                            <Pencil className="w-4 h-4" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDelete(p.id, p.name || p.title)}
                            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground hover:text-destructive hover:bg-accent transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            title="حذف"
                            aria-label={`حذف ${p.name || p.title}`}
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* --- Options & Variants Manager Modal --- */}
      <Dialog
        open={isVariantModalOpen}
        onOpenChange={(open) => {
          if (!open) setEditingOptionValue(null);
          setIsVariantModalOpen(open);
        }}
      >
        <DialogContent
          onEscapeKeyDown={(e) => {
            if (editingOptionValue) {
              e.preventDefault();
              handleCancelEditOptionValue();
            }
          }}
          className="w-[95vw] sm:max-w-4xl md:max-w-5xl md:p-8 max-h-[90vh] overflow-y-auto"
          dir="rtl"
        >
          <DialogHeader className="border-b border-border pb-4">
            <DialogTitle className="text-xl font-bold flex items-center justify-between flex-wrap gap-3">
              <span className="flex items-center gap-2">
                <Boxes className="w-6 h-6 text-primary shrink-0" />
                مدیریت ویژگی‌ها و تنوع‌های کالای «{selectedProductForVariants?.name || selectedProductForVariants?.title}»
              </span>
              {selectedProductForVariants && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!selectedProductForVariants?.id) return;
                    const isPub = selectedProductForVariants.status === "published" || selectedProductForVariants.status === "active";
                    const next = isPub ? "draft" : "published";
                    try {
                      await adminApi.updateProduct(selectedProductForVariants.id, { status: next });
                      toast.success(next === "published" ? "محصول با موفقیت در فروشگاه منتشر شد." : "محصول به پیش‌نویس منتقل شد.");
                      setSelectedProductForVariants((prev: any) => ({ ...prev, status: next }));
                      const updated = await adminApi.getProducts();
                      setProducts(updated);
                    } catch (err: any) {
                      toast.error(getApiErrorMessage(err, "خطا در تغییر وضعیت انتشار محصول"));
                    }
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                    selectedProductForVariants.status === "published" || selectedProductForVariants.status === "active"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 "
                  }`}
                  title="تغییر وضعیت انتشار این محصول"
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      selectedProductForVariants.status === "published" || selectedProductForVariants.status === "active"
                        ? "bg-emerald-500"
                        : "bg-primary"
                    }`}
                  />
                  <span>
                    {selectedProductForVariants.status === "published" || selectedProductForVariants.status === "active"
                      ? "منتشر شده در فروشگاه"
                      : "پیش‌نویس (انتشار فوری در فروشگاه)"}
                  </span>
                </button>
              )}
            </DialogTitle>
          </DialogHeader>

          {isLoadingVariants ? (
            <div className="py-16 text-center text-muted-foreground flex flex-col items-center gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <span>در حال دریافت ویژگی‌ها و تنوع‌های کالا...</span>
            </div>
          ) : (
            <div className="space-y-8 mt-6">
              {/* Section 1: Define Options (e.g. Color, Size) */}
              <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                      <Tag className="w-4 h-4 text-amber-700" />
                      ۱. ویژگی‌های محصول (رنگ، سایز، جنس و...)
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      ویژگی‌ها و مقادیر قابل انتخاب توسط خریدار را تعریف کنید
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCreateDefaultClothingOptions}
                    className="text-xs px-3 py-1.5 rounded-xl bg-primary/10 hover:bg-primary/10 text-primary border border-primary/20 font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-primary" />
                    افزودن ویژگی‌های متداول لباس (رنگ، سایز، جنس)
                  </button>
                </div>

                {/* Add New Option Input */}
                <form onSubmit={handleAddProductOption} noValidate className="flex gap-2">
                  <Input
                    value={newOptionName}
                    onChange={(e) => setNewOptionName(e.target.value)}
                    placeholder="نام ویژگی جدید (مثال: رنگ، سایز، متریال)..."
                    className="bg-muted border-border h-10 text-xs text-foreground rounded-xl"
                  />
                  <Button
                    type="submit"
                    className="h-10 px-4 bg-primary hover:bg-primary-hover text-primary-foreground font-bold text-xs rounded-xl shrink-0"
                  >
                    افزودن ویژگی
                  </Button>
                </form>

                {/* Current Options List & Values */}
                <div className="space-y-4 pt-2">
                  {productOptions.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-3 text-center">
                      هنوز ویژگی‌ای برای این محصول تعریف نشده است.
                    </p>
                  ) : (
                    productOptions.map((opt) => (
                      <div
                        key={opt.id}
                        className="bg-muted border border-border rounded-xl p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between border-b border-border pb-2">
                          <span className="text-xs font-bold text-foreground flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-primary" />
                            {opt.name}
                          </span>
                          <button
                            onClick={() => handleDeleteProductOption(opt.id)}
                            className="text-muted-foreground hover:text-destructive text-xs"
                            title="حذف ویژگی"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Values Pills */}
                        <div className="flex flex-wrap items-center gap-2">
                          {opt.values?.map((v: any) => {
                            const isEditingValue =
                              editingOptionValue !== null &&
                              editingOptionValue.optionId === opt.id &&
                              editingOptionValue.valueId === v.id;

                            if (isEditingValue && editingOptionValue) {
                              return (
                                <div
                                  key={v.id}
                                  className="inline-flex items-center gap-1 px-2 py-1 bg-background border border-amber-300 rounded-lg"
                                >
                                  <input
                                    type="text"
                                    value={editingOptionValue.text}
                                    onChange={(e) =>
                                      setEditingOptionValue((prev) =>
                                        prev ? { ...prev, text: e.target.value } : null
                                      )
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        void handleSaveOptionValue();
                                      } else if (e.key === "Escape") {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        handleCancelEditOptionValue();
                                      }
                                    }}
                                    autoFocus
                                    aria-label={`ویرایش مقدار ${v.value}`}
                                    className="bg-transparent text-xs text-foreground outline-none w-32 focus-visible:ring-2 focus-visible:ring-ring"
                                  />
                                  <button
                                    type="button"
                                    disabled={isSavingOptionValue}
                                    onClick={() => void handleSaveOptionValue()}
                                    aria-label="ذخیره مقدار جدید"
                                    className="p-0.5 text-emerald-700 hover:text-emerald-800 cursor-pointer disabled:opacity-50"
                                  >
                                    {isSavingOptionValue ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Check className="w-3 h-3" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSavingOptionValue}
                                    onClick={handleCancelEditOptionValue}
                                    aria-label="انصراف از ویرایش مقدار"
                                    className="p-0.5 text-muted-foreground hover:text-foreground cursor-pointer disabled:opacity-50"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              );
                            }

                            return (
                              <span
                                key={v.id}
                                className="inline-flex items-center gap-1.5 px-3 py-1 bg-muted border border-border rounded-lg text-xs font-medium text-foreground"
                              >
                                <span>{v.value}</span>
                                <button
                                  type="button"
                                  onClick={() => handleStartEditOptionValue(opt.id, v.id, v.value)}
                                  aria-label={`ویرایش مقدار ${v.value}`}
                                  title="ویرایش نام مقدار"
                                  className="text-muted-foreground hover:text-amber-800 cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteOptionValue(opt.id, v.id)}
                                  aria-label={`حذف مقدار ${v.value}`}
                                  title="حذف مقدار"
                                  className="text-muted-foreground hover:text-destructive cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                            );
                          })}

                          {/* Add Value Inline Input */}
                          <div className="flex items-center gap-1">
                            {isOptionAlias(opt.name, ATTRIBUTE_CONFIGS[0].aliases) && (
                              <input
                                type="color"
                                value={newValueHexInputs[opt.id] || "#111111"}
                                onChange={(e) =>
                                  setNewValueHexInputs((prev) => ({
                                    ...prev,
                                    [opt.id]: e.target.value,
                                  }))
                                }
                                aria-label={`انتخاب رنگ برای مقدار ${opt.name}`}
                                title="کد رنگ این مقدار"
                                className="w-8 h-7 rounded-lg border border-border bg-background cursor-pointer"
                              />
                            )}
                            <input
                              type="text"
                              value={newValueInputs[opt.id] || ""}
                              onChange={(e) =>
                                setNewValueInputs((prev) => ({
                                  ...prev,
                                  [opt.id]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleAddOptionValue(opt.id);
                                }
                              }}
                              placeholder="+ مقدار جدید (مثال: قرمز)..."
                              className="bg-background border border-border rounded-lg px-2.5 py-1 text-xs text-foreground placeholder:text-muted-foreground outline-none w-36 focus-visible:ring-2 focus-visible:ring-ring"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddOptionValue(opt.id)}
                              className="p-1 rounded-lg bg-muted hover:bg-accent text-foreground text-xs"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Section 2: Create & Manage Variants */}
              <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                    <Boxes className="w-4 h-4 text-emerald-700" />
                    ۲. تنوع‌ها و انبار کالاهای محصول ({productVariants.length} مورد)
                  </h3>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    تنوع‌های ترکیبی با کد انبار (SKU)، قیمت اختصاصی و موجودی را ثبت کنید
                  </p>
                </div>

                {/* Add Variant Form */}
                <form
                  onSubmit={handleCreateRealVariant}
                  noValidate
                  className="bg-muted border border-border rounded-xl p-4 space-y-4"
                >
                  <span className="text-xs font-bold text-foreground block">ثبت تنوع جدید:</span>

                  {/* Options selection dropdowns */}
                  {productOptions.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {productOptions.map((opt) => (
                        <div key={opt.id} className="space-y-1">
                          <label className="text-[11px] text-muted-foreground font-bold">{opt.name}</label>
                          <select
                            value={selectedOptionValueIds[opt.id] || ""}
                            onChange={(e) =>
                              setSelectedOptionValueIds((prev) => ({
                                ...prev,
                                [opt.id]: e.target.value,
                              }))
                            }
                            className="w-full bg-background border border-border rounded-lg h-9 px-2 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <option value="">انتخاب {opt.name} (اختیاری)...</option>
                            {opt.values?.map((v: any) => (
                              <option key={v.id} value={v.id}>
                                {v.value}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] text-muted-foreground font-bold">کد انبار (SKU)</label>
                      <Input
                        value={newVariantSku}
                        onChange={(e) => setNewVariantSku(e.target.value)}
                        placeholder="SKU-101"
                        className="bg-background border-border h-9 text-xs text-foreground rounded-lg font-mono text-start"
                        dir="ltr"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] text-primary font-bold flex items-center gap-1">
                        <Barcode className="w-3 h-3 text-primary" />
                        بارکد (اختیاری)
                      </label>
                      <Input
                        value={newVariantBarcode}
                        onChange={(e) => setNewVariantBarcode(e.target.value)}
                        placeholder="تولید خودکار EAN-13"
                        className="bg-background border-primary/20 h-9 text-xs text-primary placeholder:text-muted-foreground rounded-lg font-mono text-start"
                        dir="ltr"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] text-muted-foreground font-bold">قیمت تنوع (تومان)</label>
                      <Input
                        type="text"
                        inputMode="numeric"
                        value={newVariantPrice}
                        onChange={(e) => setNewVariantPrice(formatPriceInput(e.target.value))}
                        placeholder="۱,۲۰۰,۰۰۰"
                        className="bg-background border-border h-9 text-xs text-foreground rounded-lg font-mono text-start"
                        dir="ltr"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] text-muted-foreground font-bold">وزن تنوع (گرم)</label>
                      <Input
                        type="number"
                        value={newVariantWeight}
                        onChange={(e) => setNewVariantWeight(e.target.value)}
                        placeholder="1"
                        min={1}
                        className="bg-background border-border h-9 text-xs text-foreground rounded-lg font-sans"
                        dir="ltr"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] text-muted-foreground font-bold">موجودی اولیه انبار</label>
                      <Input
                        type="number"
                        value={newVariantStock}
                        onChange={(e) => setNewVariantStock(e.target.value)}
                        placeholder="10"
                        className="bg-background border-border h-9 text-xs text-foreground rounded-lg"
                        dir="ltr"
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    className="w-full h-10 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs flex items-center justify-center gap-2"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    افزودن تنوع به انبار
                  </Button>
                </form>

                {/* Existing Variants Table */}
                <div className="space-y-2 pt-2">
                  {productVariants.length === 0 ? (
                    <p className="text-xs text-muted-foreground py-4 text-center">
                      هیچ تنوع فعالی برای این محصول ثبت نشده است.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto pe-1">
                      {productVariants.map((v) => {
                        const optSummary =
                          v.options?.map((o: any) => `${o.option_name}: ${o.value}`).join(" | ") ||
                          "تنوع عمومی";
                        const isEditing = editingVariantId === v.id;

                        if (isEditing) {
                          return (
                            <form
                              key={v.id}
                              onSubmit={handleSaveEditVariant}
                              noValidate
                              className="p-3.5 bg-muted border border-amber-200 rounded-xl space-y-3"
                            >
                              <div className="flex items-center justify-between border-b border-border pb-2">
                                <span className="text-xs font-bold text-amber-700 flex items-center gap-1.5">
                                  <Pencil className="w-3.5 h-3.5" />
                                  ویرایش مشخصات تنوع: {v.sku}
                                </span>
                                <span className="text-[11px] text-muted-foreground font-mono" dir="ltr">
                                  {v.id.slice(0, 8)}...
                                </span>
                              </div>

                              {/* Option Dropdowns for edit */}
                              {productOptions.length > 0 && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                                  {productOptions.map((opt) => (
                                    <div key={opt.id} className="space-y-1">
                                      <label className="text-[11px] text-muted-foreground font-bold">{opt.name}</label>
                                      <select
                                        value={editOptionValueIds[opt.id] || ""}
                                        onChange={(e) =>
                                          setEditOptionValueIds((prev) => ({
                                            ...prev,
                                            [opt.id]: e.target.value,
                                          }))
                                        }
                                        className="w-full bg-background border border-border rounded-lg h-8 px-2 text-xs text-foreground outline-none focus:border-ring focus-visible:ring-2 focus-visible:ring-ring"
                                      >
                                        <option value="">انتخاب {opt.name} (اختیاری)...</option>
                                        {opt.values?.map((val: any) => (
                                          <option key={val.id} value={val.id}>
                                            {val.value}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  ))}
                                </div>
                              )}

                              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5">
                                <div className="space-y-1">
                                  <label className="text-[11px] text-muted-foreground font-bold">کد انبار (SKU)</label>
                                  <Input
                                    value={editVariantSku}
                                    onChange={(e) => setEditVariantSku(e.target.value)}
                                    placeholder="SKU-101"
                                    className="bg-background border-border h-8 text-xs text-foreground rounded-lg font-mono text-start"
                                    dir="ltr"
                                  />
                                </div>

                                <div className="space-y-1">
                                  <label className="text-[11px] text-primary font-bold flex items-center gap-1">
                                    <Barcode className="w-3 h-3 text-primary" />
                                    بارکد EAN-13
                                  </label>
                                  <Input
                                    value={editVariantBarcode}
                                    onChange={(e) => setEditVariantBarcode(e.target.value)}
                                    placeholder="خالی برای بازتولید"
                                    className="bg-background border-primary/20 h-8 text-xs text-primary placeholder:text-muted-foreground rounded-lg font-mono text-start"
                                    dir="ltr"
                                  />
                                </div>

                                <div className="space-y-1">
                                  <label className="text-[11px] text-muted-foreground font-bold">قیمت تنوع (تومان)</label>
                                  <Input
                                    type="text"
                                    inputMode="numeric"
                                    value={editVariantPrice}
                                    onChange={(e) => setEditVariantPrice(formatPriceInput(e.target.value))}
                                    placeholder="۱,۲۰۰,۰۰۰"
                                    className="bg-background border-border h-8 text-xs text-foreground rounded-lg font-mono text-start"
                                    dir="ltr"
                                  />
                                </div>

                                <div className="space-y-1">
                                  <label className="text-[11px] text-muted-foreground font-bold">وزن (گرم)</label>
                                  <Input
                                    type="number"
                                    value={editVariantWeight}
                                    onChange={(e) => setEditVariantWeight(e.target.value)}
                                    placeholder="1"
                                    min={1}
                                    className="bg-background border-border h-8 text-xs text-foreground rounded-lg font-sans"
                                    dir="ltr"
                                  />
                                </div>

                                <div className="space-y-1">
                                  <label className="text-[11px] text-muted-foreground font-bold">موجودی انبار</label>
                                  <Input
                                    type="number"
                                    value={editVariantStock}
                                    onChange={(e) => setEditVariantStock(e.target.value)}
                                    placeholder="10"
                                    min={0}
                                    className="bg-background border-border h-8 text-xs text-foreground rounded-lg font-sans"
                                    dir="ltr"
                                  />
                                </div>
                              </div>

                              <div className="flex items-center justify-end gap-2 pt-1 border-t border-border">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  onClick={cancelEditVariant}
                                  disabled={isSavingEditVariant}
                                  className="h-8 px-3 text-xs text-muted-foreground hover:text-foreground hover:bg-accent rounded-lg"
                                >
                                  انصراف
                                </Button>
                                <Button
                                  type="submit"
                                  disabled={isSavingEditVariant}
                                  className="h-8 px-4 text-xs font-bold bg-primary hover:bg-primary-hover text-primary-foreground rounded-lg flex items-center gap-1.5 cursor-pointer"
                                >
                                  {isSavingEditVariant ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Check className="w-3.5 h-3.5" />
                                  )}
                                  ذخیره تغییرات
                                </Button>
                              </div>
                            </form>
                          );
                        }

                        return (
                          <div
                            key={v.id}
                            className="flex items-center justify-between p-3 bg-muted border border-border rounded-xl text-xs hover:border-primary/30 transition-colors"
                          >
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-foreground block">{optSummary}</span>
                                {(v.is_placeholder || v.sku?.endsWith("-DEFAULT")) && (
                                  <span className="text-[11px] font-bold text-primary bg-primary/10 border border-primary/20 px-1.5 py-0.2 rounded">
                                    پایه‌ی پیش‌فرض (سیستمی)
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono" dir="ltr">
                                <span className="text-muted-foreground bg-muted border border-border px-1.5 py-0.5 rounded">
                                  SKU: {v.sku}
                                </span>
                                {v.barcode && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard.writeText(v.barcode);
                                      setCopiedBarcode(v.barcode);
                                      toast.success(`بارکد ${v.barcode} کپی شد`);
                                      setTimeout(() => setCopiedBarcode(null), 2000);
                                    }}
                                    className="group/bc inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] text-primary bg-primary/10 border border-primary/20 hover:border-primary/40 hover:bg-primary/10 transition-colors cursor-pointer"
                                    title="کلیک برای کپی بارکد"
                                  >
                                    <Barcode className="w-3 h-3 text-primary" />
                                    <span>{v.barcode}</span>
                                    {copiedBarcode === v.barcode ? (
                                      <Check className="w-2.5 h-2.5 text-emerald-700" />
                                    ) : (
                                      <Copy className="w-2.5 h-2.5 opacity-60 group-hover/bc:opacity-100 transition-opacity" />
                                    )}
                                  </button>
                                )}
                                {v.weight && <span className="text-muted-foreground">• {v.weight}g</span>}
                              </div>
                            </div>

                            <div className="flex items-center gap-3">
                              <div className="text-start">
                                <span className="font-bold text-amber-700 block">
                                  {formatPrice(v.price)}
                                </span>
                                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground font-normal">
                                  <span>وزن: {Number(v.weight || 500).toLocaleString("fa-IR")} گرم</span>
                                  <span>•</span>
                                  <span
                                    className={
                                      Number(v.stock ?? v.inventory?.available_quantity ?? 0) > 0
                                        ? "text-emerald-700 font-bold"
                                        : "text-destructive font-bold"
                                    }
                                  >
                                    موجودی: {Number(v.stock ?? v.inventory?.available_quantity ?? 0).toLocaleString("fa-IR")} عدد
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => startEditVariant(v)}
                                  className="px-2.5 py-1 text-xs font-semibold text-amber-700 hover:text-amber-800 bg-amber-50 hover:bg-amber-400/20 border border-amber-200 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                                  title="ویرایش تنوع کالا"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  <span>ویرایش</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteVariant(v.id)}
                                  className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors cursor-pointer"
                                  title="حذف تنوع"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Product Create / Edit Modal */}
      <Dialog
        open={isModalOpen}
        onOpenChange={(open) => {
          if (!open && (isCategoryModalOpen || isSizeGuideModalOpen)) return;
          if (!open && openedViaDeepLinkRef.current) {
            openedViaDeepLinkRef.current = false;
            clearEditParam();
          }
          setIsModalOpen(open);
        }}
      >
        <DialogContent
          onPointerDownOutside={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          className="w-[95vw] sm:max-w-5xl md:max-w-6xl md:p-8 max-h-[90vh] overflow-y-auto"
          dir="rtl"
        >
          <DialogHeader>
            <div className="flex flex-wrap items-center justify-between gap-3 ps-8">
              <DialogTitle className="text-xl font-bold flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-amber-700" />
                {editingProduct ? "ویرایش مشخصات محصول" : "افزودن لباس و محصول جدید"}
              </DialogTitle>
              {editingProduct?.id && (
                <Button
                  type="button"
                  onClick={() => handleOpenSizeGuideManager(editingProduct)}
                  variant="outline"
                  className="h-8 px-3 rounded-lg border-primary/20 bg-primary/10 text-primary hover:bg-primary/10 text-xs font-bold gap-1.5"
                >
                  <Ruler className="w-3.5 h-3.5 text-primary" />
                  مدیریت راهنمای سایز
                </Button>
              )}
            </div>
          </DialogHeader>

          <form onSubmit={handleSaveProduct} noValidate className="space-y-6 mt-4">
            {/* Sequential Instagram / Warehouse Code Indicator */}
            {editingProduct && editingProduct.insta_id !== undefined && editingProduct.insta_id !== null && (
              <div className="flex items-center justify-between p-3 bg-card border border-amber-200 rounded-xl text-xs">
                <span className="text-muted-foreground font-bold">کد یکتای محصول (سیستمی اینستاگرام و انبار):</span>
                <span className="font-mono font-bold text-amber-700 text-sm" dir="ltr">
                  #{editingProduct.insta_id}
                </span>
              </div>
            )}

            {/* Basic Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-foreground">نام محصول / لباس</label>
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="مثال: کت چرم پاییزه اورسایز"
                  className="bg-card border-border h-11 text-xs text-foreground rounded-xl"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-foreground">نامک (Slug انگلیسی)</label>
                <Input
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="oversized-leather-jacket"
                  className="bg-card border-border h-11 text-xs text-foreground rounded-xl font-sans"
                  dir="ltr"
                />
              </div>
            </div>

            {/* Category, Price & Weight */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-bold text-foreground">دسته‌بندی</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full bg-card border border-border h-11 text-xs text-foreground rounded-xl px-3 outline-none focus:border-ring focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">انتخاب دسته‌بندی...</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.slug})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-foreground">قیمت پایه (تومان)</label>
                <Input
                  type="text"
                  inputMode="numeric"
                  value={price}
                  onChange={(e) => setPrice(formatPriceInput(e.target.value))}
                  placeholder="۱,۲۵۰,۰۰۰"
                  className="bg-card border-border h-11 text-xs text-foreground rounded-xl font-mono text-start"
                  dir="ltr"
                />
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-foreground">مبلغ تخفیف (تومان)</label>
                <div className="flex items-center gap-2">
                  <Input
                    type="text"
                    inputMode="numeric"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(formatPriceInput(e.target.value))}
                    placeholder="مثال: ۸۰۰,۰۰۰"
                    className="bg-card border-border h-11 text-xs text-foreground rounded-xl font-mono text-start"
                    dir="ltr"
                  />
                  {discountAmount.trim() !== "" && (
                    <button
                      type="button"
                      onClick={() => setDiscountAmount("")}
                      className="shrink-0 h-11 px-3 rounded-xl border border-border bg-muted text-foreground hover:text-foreground hover:bg-accent text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      حذف تخفیف
                    </button>
                  )}
                </div>
                {derivedDiscountPercent > 0 && (
                  <span className="text-[11px] text-muted-foreground block">
                    درصد محاسبه‌شده: {derivedDiscountPercent}٪ (خودکار)
                  </span>
                )}
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-foreground">وزن کالا (گرم)</label>
                <Input
                  type="number"
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                  placeholder="1"
                  min={1}
                  className="bg-card border-border h-11 text-xs text-foreground rounded-xl font-sans"
                  dir="ltr"
                />
              </div>
            </div>

            {/* Discount preview, shown once an amount is entered */}
            {discountAmount.trim() !== "" && (
              <div className="p-4 bg-card border border-border rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-emerald-700" />
                    <span className="text-xs font-bold text-foreground">پیش‌نمایش تخفیف و وضعیت</span>
                  </div>
                  {isDiscountAmountTooHigh ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-destructive/10 text-destructive border border-destructive/30 text-[11px] font-bold">
                      مبلغ نامعتبر
                    </span>
                  ) : derivedDiscountPercent > 0 ? (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                      {derivedDiscountPercent}٪ تخفیف معتبر
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-bold">
                      مبلغ بسیار کم
                    </span>
                  )}
                </div>

                {isDiscountAmountTooHigh ? (
                  <div className="p-2.5 bg-destructive/10 border border-destructive/30 rounded-xl text-destructive text-xs font-medium">
                    مبلغ تخفیف نمی‌تواند برابر یا بیشتر از قیمت پایه باشد.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border">
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">قیمت جدید (سبز در سایت):</span>
                        <span className="text-emerald-700 font-bold text-sm">
                          {formatPrice(Math.max(0, previewBasePrice - parsePrice(discountAmount)))}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-emerald-200">
                        <span>میزان تخفیف و سود خریدار:</span>
                        <span className="tabular-nums text-emerald-700 font-bold">{formatPrice(discountAmount)}</span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1 border-t border-emerald-200">
                        <span>درصد تخفیف (محاسبه سیستم):</span>
                        <span className="text-emerald-700 font-bold">{derivedDiscountPercent}٪</span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-foreground">
                        مهلت / زمان باقی‌مانده تخفیف
                      </label>
                      <Input
                        value={discountRemaining}
                        onChange={(e) => setDiscountRemaining(e.target.value)}
                        placeholder="مثال: ۴۸ ساعت یا ۳ روز"
                        className="bg-card border-border h-10 text-xs text-foreground rounded-xl"
                      />
                      <span className="text-[11px] text-muted-foreground block">
                        این عبارت در اعلان ارسالی به کاربران نشان‌کرده نمایش داده می‌شود.
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Multi-Media Uploader Component */}
            <div className="p-4 bg-card border border-border rounded-2xl">
              <MultiMediaUploader
                values={imageUrls}
                onChange={(urls) => {
                  setImageUrls(urls);
                  setImageUrl(urls[0] || "");
                }}
                label="تصاویر و گالری محصول (آپلود مستقیم چندین عکس یا لینک)"
              />
            </div>

            {/* Clothing Variants Generator Panel (Task 4: Color, Size, Material validation) */}
            <div className="p-4 bg-card border border-border rounded-2xl space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Boxes className="w-4 h-4 text-primary" />
                  <span className="text-xs font-bold text-foreground">تنوع‌های لباس (رنگ، سایز، جنس)</span>
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {variantsMatrix.length > 0
                    ? `${variantsMatrix.length.toLocaleString("fa-IR")} تنوع ایجاد شده`
                    : "اختیاری (می‌توانید فقط ویژگی‌های مورد نیاز را وارد کنید)"}
                </span>
              </div>

              <p className="text-[11px] text-muted-foreground leading-relaxed">
                رنگ‌ها را از انتخابگر رنگ اضافه کنید و سایز و جنس را با ویرگول (، یا ,) جدا کنید.
                ویرایش نام یک مقدار موجود (مثلاً تغییر «فری سایز» به «فری سایز 38-44») هنگام ذخیره روی همه تنوع‌ها و صفحه محصول اعمال می‌شود.
                برای افزودن یا حذف ترکیبات جدید از دکمه «ساخت ترکیبی تنوع‌های لباس» یا بخش «ویژگی‌ها» استفاده کنید.
              </p>

              {editingProduct && variantsMatrix.some((v) => v.id) && (
                <label
                  className={`flex items-start gap-2.5 p-3 rounded-xl border text-xs cursor-pointer transition-colors ${
                    parsePrice(price) !== Math.round(initialBasePrice)
                      ? "bg-amber-50 border-amber-200 text-amber-700"
                      : "bg-muted border-border text-foreground"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={applyBasePriceToVariants}
                    onChange={(e) => setApplyBasePriceToVariants(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-amber-600 shrink-0 cursor-pointer"
                  />
                  <span className="leading-relaxed">
                    <strong className="font-bold block">
                      اعمال قیمت پایه جدید روی همه تنوع‌های موجود ({variantsMatrix.filter((v) => v.id).length.toLocaleString("fa-IR")} تنوع)
                    </strong>
                    <span className="text-[11px] opacity-80 block mt-0.5">
                      {parsePrice(price) !== Math.round(initialBasePrice) && applyBasePriceToVariants
                        ? `با ذخیره، قیمت همه تنوع‌های موجود به ${formatPrice(price)} تغییر می‌کند.`
                        : "برای تعیین قیمت متفاوت برای هر تنوع، این گزینه را بردارید و قیمت هر ردیف را جداگانه تغییر دهید."}
                    </span>
                  </span>
                </label>
              )}

              <ColorPickerField
                value={clothingColors}
                onChange={setClothingColors}
                label="رنگ‌ها"
                required
                error={Boolean((clothingSize || clothingMaterial) && clothingColors.length === 0)}
                onRemoveRequest={handleRemoveColorRequest}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-foreground flex items-center gap-1">
                    <span>سایزها</span>
                    <span className="text-destructive">*</span>
                  </label>
                  <Input
                    value={clothingSize}
                    onChange={(e) => setClothingSize(e.target.value)}
                    placeholder="S, M, L, XL"
                    className={`bg-card h-10 text-xs text-foreground rounded-xl ${
                      (colorNamesCsv || clothingMaterial) && !clothingSize.trim()
                        ? "border-destructive focus:border-destructive"
                        : "border-border"
                    }`}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-foreground flex items-center gap-1">
                    <span>جنس / متریال</span>
                    <span className="text-destructive">*</span>
                  </label>
                  <Input
                    value={clothingMaterial}
                    onChange={(e) => setClothingMaterial(e.target.value)}
                    placeholder="کتان, پنبه‌ای, چرم"
                    className={`bg-card h-10 text-xs text-foreground rounded-xl ${
                      (colorNamesCsv || clothingSize) && !clothingMaterial.trim()
                        ? "border-destructive focus:border-destructive"
                        : "border-border"
                    }`}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-foreground flex items-center gap-1">
                    <span>موجودی اولیه پیش‌فرض</span>
                  </label>
                  <Input
                    type="number"
                    min="0"
                    value={clothingStock}
                    onChange={(e) => setClothingStock(e.target.value)}
                    placeholder="مثال: ۵"
                    className="bg-card h-10 text-xs text-foreground rounded-xl border-border"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={handleGenerateClothingVariants}
                  className="px-4 py-2 rounded-xl bg-primary/10 hover:bg-primary/10 text-primary border border-primary/20 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  ساخت ترکیبی تنوع‌های لباس
                </button>

                {variantsMatrix.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setVariantsMatrix([]);
                      setClothingColors([]);
                      setClothingSize("");
                      setClothingMaterial("");
                    }}
                    className="text-xs text-destructive hover:underline cursor-pointer"
                  >
                    حذف تنوع‌های ساخته‌شده
                  </button>
                )}
              </div>

              {/* Preview of generated matrix with editable price and stock per variant */}
              {variantsMatrix.length > 0 && (
                <div className="mt-3 max-h-64 overflow-y-auto space-y-2 p-2.5 bg-background rounded-xl border border-border text-[11px]">
                  <div className="hidden sm:flex items-center justify-between text-[11px] text-muted-foreground px-2 pb-1 border-b border-border font-medium">
                    <span>ترکیب تنوع</span>
                    <div className="flex items-center gap-4">
                      <span>شناسه (SKU)</span>
                      <span>قیمت (تومان)</span>
                      <span>موجودی انبار</span>
                    </div>
                  </div>
                  {variantsMatrix.map((item, i) => {
                    const followsBasePrice = Boolean(
                      editingProduct &&
                        item.id &&
                        applyBasePriceToVariants &&
                        parsePrice(price) !== Math.round(initialBasePrice)
                    );
                    const displayedPrice = followsBasePrice ? price : item.price;

                    return (
                      <div
                        key={item.id || `${item.sku}-${i}`}
                        className="flex flex-col sm:flex-row sm:items-center justify-between py-2 px-2.5 rounded-lg bg-muted text-foreground gap-2 hover:bg-accent transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <span className="font-bold text-foreground truncate">{item.name}</span>
                          <span className="sm:hidden font-mono text-[11px] text-muted-foreground shrink-0" dir="ltr">
                            {item.sku}
                          </span>
                        </div>

                        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 sm:gap-3 shrink-0">
                          <span className="hidden sm:inline font-mono text-[11px] text-muted-foreground" dir="ltr">
                            {item.sku}
                          </span>

                          <div className="flex items-center gap-1.5">
                            <label className="text-[11px] text-muted-foreground shrink-0">قیمت:</label>
                            <input
                              type="text"
                              inputMode="numeric"
                              dir="ltr"
                              disabled={followsBasePrice}
                              aria-label={`قیمت تنوع ${item.name}`}
                              value={displayedPrice}
                              onChange={(e) => {
                                const formatted = formatPriceInput(e.target.value);
                                setVariantsMatrix((prev) =>
                                  prev.map((v, idx) => (idx === i ? { ...v, price: formatted } : v))
                                );
                              }}
                              title={
                                followsBasePrice
                                  ? "با ذخیره، قیمت پایه جدید روی این تنوع اعمال می‌شود"
                                  : "قیمت اختصاصی این تنوع (تومان)"
                              }
                              className={`w-28 h-8 border rounded-lg px-2 text-start text-xs font-mono outline-none focus-visible:ring-2 focus-visible:ring-ring${
                                followsBasePrice
                                  ? "bg-amber-50 border-amber-200 text-amber-700 cursor-not-allowed"
                                  : "bg-muted border-border focus:border-ring text-foreground"
                              }`}
                            />
                          </div>

                          <div className="flex items-center gap-1.5">
                            <label className="text-[11px] text-muted-foreground shrink-0">موجودی:</label>
                            <input
                              type="number"
                              min="0"
                              aria-label={`موجودی تنوع ${item.name}`}
                              value={item.stock ?? 0}
                              onChange={(e) => {
                                const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                                setVariantsMatrix((prev) =>
                                  prev.map((v, idx) => (idx === i ? { ...v, stock: val } : v))
                                );
                              }}
                              className="w-16 h-8 bg-muted border border-border focus:border-ring rounded-lg text-center text-xs text-foreground font-mono outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Description */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-foreground">توضیحات و مشخصات لباس</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="جنس پارچه، راهنمای شستشو، جزئیات استایل و..."
                rows={4}
                className="w-full bg-card border border-border text-xs text-foreground rounded-xl p-3 outline-none resize-y min-h-[100px] focus:border-ring focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            {/* SEO & Metadata Section */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-700" />
                  <h3 className="text-xs font-bold text-foreground">تنظیمات سئو و متادیتا (SEO & Social)</h3>
                </div>
                <span className="text-[11px] text-muted-foreground">اختیاری (در صورت خالی بودن خودکار تکمیل می‌شود)</span>
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-foreground">عنوان سئو (Meta Title)</label>
                    <span className={`text-[11px] ${metaTitle.length > 70 ? "text-destructive font-bold" : "text-muted-foreground"}`}>
                      {metaTitle.length}/۷۰ کاراکتر
                    </span>
                  </div>
                  <Input
                    value={metaTitle}
                    onChange={(e) => setMetaTitle(e.target.value)}
                    placeholder={title ? `${title} | لوکس` : "عنوان اختصاصی برای نمایش در نتایج گوگل..."}
                    maxLength={70}
                    className="bg-card border-border h-10 text-xs text-foreground rounded-xl"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-foreground">توضیحات سئو (Meta Description)</label>
                    <span className={`text-[11px] ${metaDescription.length > 160 ? "text-destructive font-bold" : "text-muted-foreground"}`}>
                      {metaDescription.length}/۱۶۰ کاراکتر
                    </span>
                  </div>
                  <textarea
                    value={metaDescription}
                    onChange={(e) => setMetaDescription(e.target.value)}
                    placeholder="توضیح خلاصه و جذاب برای نتایج جستجوی گوگل (حداکثر ۱۶۰ کاراکتر)..."
                    maxLength={160}
                    rows={2}
                    className="w-full bg-card border border-border text-xs text-foreground rounded-xl p-3 outline-none resize-none focus:border-ring focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>
              </div>
            </div>

            {/* Publication Status Selector */}
            <div className="bg-card border border-border rounded-2xl p-4 space-y-2">
              <label className="text-xs font-bold text-foreground block">وضعیت انتشار محصول در فروشگاه:</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setStatus("published")}
                  className={`py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 border transition-colors ${
                    status === "published" || status === "active"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200 "
                      : "bg-muted text-muted-foreground border-border hover:bg-accent"
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  منتشر شده (قابل مشاهده و خرید در فروشگاه)
                </button>
                <button
                  type="button"
                  onClick={() => setStatus("draft")}
                  className={`py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 border transition-colors ${
                    status === "draft"
                      ? "bg-amber-50 text-amber-700 border-amber-200 "
                      : "bg-muted text-muted-foreground border-border hover:bg-accent"
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-primary" />
                  پیش‌نویس / غیرفعال (مخفی در فروشگاه)
                </button>
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-3 pt-4 border-t border-border">
              <Button
                type="submit"
                disabled={isLoading}
                className="flex-1 h-12 rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover font-bold text-xs"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin mx-auto" />
                ) : editingProduct ? (
                  "ذخیره تغییرات محصول"
                ) : (
                  "افزودن و انتشار محصول"
                )}
              </Button>
              <Button
                type="button"
                onClick={() => setIsModalOpen(false)}
                variant="ghost"
                className="h-12 rounded-xl text-muted-foreground hover:text-foreground text-xs"
              >
                انصراف
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* --- Category Management Modal --- */}
      <Dialog open={isCategoryModalOpen} onOpenChange={setIsCategoryModalOpen}>
        <DialogContent
          onPointerDownOutside={(e) => e.stopPropagation()}
          className="w-[95vw] sm:max-w-4xl md:max-w-5xl md:p-8 max-h-[90vh] overflow-y-auto z-[70]"
          dir="rtl"
        >
          <DialogHeader className="border-b border-border pb-4">
            <DialogTitle className="text-xl font-bold flex items-center gap-2">
              <Layers className="w-6 h-6 text-amber-700" />
              مدیریت دسته‌بندی‌های کاتالوگ ({categories.length})
            </DialogTitle>
            <p className="text-xs text-muted-foreground mt-1">
              مشاهده، افزودن، ویرایش و حذف دسته‌بندی‌های لباس و اکسسوری فروشگاه
            </p>
          </DialogHeader>

          <div className="space-y-6 mt-4">
            {/* Create New Category Form */}
            <form onSubmit={handleAddCategory} noValidate className="bg-card border border-border rounded-2xl p-5 space-y-4">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                <Plus className="w-4 h-4 text-amber-700" />
                افزودن دسته‌بندی جدید
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-foreground">نام فارسی دسته‌بندی *</label>
                  <Input
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="مثال: شومیز و بلوز مجلسی"
                    className="bg-muted border-border h-10 text-xs text-foreground rounded-xl"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-foreground">نامک انگلیسی (Slug اختیاری)</label>
                  <Input
                    value={newCatSlug}
                    onChange={(e) => setNewCatSlug(e.target.value)}
                    placeholder="blouses-and-shirts"
                    className="bg-muted border-border h-10 text-xs text-foreground rounded-xl font-mono"
                    dir="ltr"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-foreground">توضیحات کوتاه (اختیاری)</label>
                <Input
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="توضیحات کوتاه جهت نمایش در هدر کالکشن یا نتایج جستجو..."
                  className="bg-muted border-border h-10 text-xs text-foreground rounded-xl"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-foreground">
                  تصویر دسته‌بندی (دایره‌ای در صفحه اصلی)
                </label>
                <MediaUploader
                  value={newCatImagePreview}
                  onChange={setNewCatImagePreview}
                  onFileReady={setNewCatImageFile}
                  returnFile
                  cropShape="round"
                  aspectRatio="square"
                  label="تصویر دسته‌بندی"
                  helperText="تصویر انتخابی در قاب دایره‌ای کراپ می‌شود و پس از ذخیره روی صفحه اصلی نمایش داده می‌شود."
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-border">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-foreground">عنوان سئو (Meta Title)</label>
                    <span className="text-[11px] text-muted-foreground">{newCatMetaTitle.length}/70</span>
                  </div>
                  <Input
                    value={newCatMetaTitle}
                    onChange={(e) => setNewCatMetaTitle(e.target.value)}
                    placeholder="مثال: خرید جدیدترین شومیز مجلسی زنانه | Luxe"
                    maxLength={70}
                    className="bg-muted border-border h-10 text-xs text-foreground rounded-xl"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-foreground">توضیحات متا (Meta Description)</label>
                    <span className="text-[11px] text-muted-foreground">{newCatMetaDesc.length}/160</span>
                  </div>
                  <Input
                    value={newCatMetaDesc}
                    onChange={(e) => setNewCatMetaDesc(e.target.value)}
                    placeholder="توضیحات جهت نمایش در گوگل و پیش‌نمایش اشتراک‌گذاری..."
                    maxLength={160}
                    className="bg-muted border-border h-10 text-xs text-foreground rounded-xl"
                  />
                </div>
              </div>

              <Button
                type="submit"
                disabled={isSubmittingCat}
                className="w-full sm:w-auto h-10 px-6 rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover font-bold text-xs flex items-center gap-2"
              >
                {isSubmittingCat ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                افزودن دسته‌بندی
              </Button>
            </form>

            {/* Existing Categories List */}
            <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <Tag className="w-4 h-4 text-amber-700" />
                  دسته‌بندی‌های موجود در سیستم
                </h3>
                <span className="text-xs text-muted-foreground">{categories.length} دسته‌بندی</span>
              </div>

              <div className="divide-y divide-border max-h-72 overflow-y-auto pe-1">
                {categories.map((cat) => {
                  const isEditing = editingCatId === cat.id;
                  const catProductCount = products.filter((p) => doesProductMatchCategory(p, cat)).length;

                  return (
                    <div key={cat.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      {isEditing ? (
                        <div className="flex-1 space-y-2">
                          <MediaUploader
                            value={editCatImagePreview}
                            onChange={setEditCatImagePreview}
                            onFileReady={setEditCatImageFile}
                            returnFile
                            cropShape="round"
                            aspectRatio="square"
                            label="تصویر دسته‌بندی"
                            helperText="برای جایگزینی تصویر، فایل جدید انتخاب کنید."
                          />
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <Input
                              value={editCatName}
                              onChange={(e) => setEditCatName(e.target.value)}
                              placeholder="نام دسته‌بندی..."
                              className="bg-muted border-border h-9 text-xs text-foreground rounded-lg"
                            />
                            <Input
                              value={editCatSlug}
                              onChange={(e) => setEditCatSlug(e.target.value)}
                              placeholder="slug..."
                              className="bg-muted border-border h-9 text-xs text-foreground rounded-lg font-mono"
                              dir="ltr"
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <Input
                              value={editCatMetaTitle}
                              onChange={(e) => setEditCatMetaTitle(e.target.value)}
                              placeholder="عنوان سئو (Meta Title)..."
                              maxLength={70}
                              className="bg-muted border-border h-9 text-xs text-foreground rounded-lg"
                            />
                            <Input
                              value={editCatMetaDesc}
                              onChange={(e) => setEditCatMetaDesc(e.target.value)}
                              placeholder="توضیحات سئو (Meta Description)..."
                              maxLength={160}
                              className="bg-muted border-border h-9 text-xs text-foreground rounded-lg"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-primary" />
                            <span className="font-bold text-foreground text-xs">{cat.name}</span>
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-muted border border-border text-muted-foreground font-mono" dir="ltr">
                              {cat.slug}
                            </span>
                          </div>
                          {cat.description ? (
                            <p className="text-[11px] text-muted-foreground line-clamp-1">{cat.description}</p>
                          ) : null}
                        </div>
                      )}

                      <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                        <span className="text-[11px] text-muted-foreground bg-muted px-2.5 py-1 rounded-lg border border-border">
                          {catProductCount} محصول
                        </span>

                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleSaveEditCat(cat.id)}
                              className="p-2 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors"
                              title="ذخیره"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={handleCancelEditCat}
                              className="p-2 rounded-lg bg-muted text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
                              title="انصراف"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStartEditCat(cat)}
                              className="p-2 rounded-lg text-muted-foreground hover:text-amber-800 hover:bg-accent transition-colors"
                              title="ویرایش دسته‌بندی"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCat(cat.id, cat.name)}
                              className="p-2 rounded-lg text-muted-foreground hover:text-destructive hover:bg-accent transition-colors"
                              title="حذف دسته‌بندی"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Product Relations & Complete the Look Modal */}
      <ProductRelationsManager
        isOpen={isRelationsModalOpen}
        onClose={() => {
          setIsRelationsModalOpen(false);
          setSelectedProductForRelations(null);
        }}
        product={selectedProductForRelations}
        allProducts={products}
        onSaved={loadCatalogData}
      />

      {/* Product Size Guide Modal */}
      <ProductSizeGuideManager
        isOpen={isSizeGuideModalOpen}
        onClose={() => {
          setIsSizeGuideModalOpen(false);
          setSelectedProductForSizeGuide(null);
        }}
        product={selectedProductForSizeGuide}
        onSaved={loadCatalogData}
      />

      <ConfirmDialog
        open={confirmState.isOpen}
        onOpenChange={(open) => setConfirmState((prev) => ({ ...prev, isOpen: open }))}
        title={confirmState.title}
        description={confirmState.description}
        confirmText={confirmState.confirmText}
        cancelText="انصراف"
        variant="destructive"
        onConfirm={confirmState.onConfirm}
      />
    </div>
  );
}
