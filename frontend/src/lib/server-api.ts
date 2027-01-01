import type { Metadata } from "next";
import { cache } from "react";

export function getApiBaseUrl(): string {
  const url =
    process.env.INTERNAL_API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://127.0.0.1:8000";
  return url.replace(/\/+$/, "");
}

/**
 * Headers for server-side requests to the internal Django API.
 *
 * INTERNAL_SSR_SECRET is intentionally read without a NEXT_PUBLIC_ prefix so
 * Next.js never inlines it into the browser bundle; it is only read while a
 * request is being rendered on the server. When set, it must match
 * INTERNAL_SSR_SECRET in the backend .env so the SSR throttle bypass is granted.
 */
export function getInternalApiHeaders(
  extra: Record<string, string> = {}
): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...extra,
  };
  const secret = process.env.INTERNAL_SSR_SECRET?.trim();
  if (secret) {
    headers["X-Internal-SSR-Secret"] = secret;
  }
  return headers;
}

export function getSiteBaseUrl(): string {
  const url =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.SITE_URL ||
    "http://localhost:3000";
  return url.replace(/\/+$/, "");
}

export interface ProductFetchResult {
  product: any | null;
  status: number;
  isNotFound: boolean;
}

/**
 * Fetch a single product by slug or id on the server (with insta_id numeric fallback),
 * deduplicated per React request pass and preserving HTTP status so 429/5xx aren't mistaken for 404.
 */
export const fetchProductResult = cache(async (idOrSlug: string): Promise<ProductFetchResult> => {
  const base = getApiBaseUrl();
  const trimmed = idOrSlug.trim();
  const cleanId = encodeURIComponent(trimmed);

  try {
    const res = await fetch(`${base}/api/products/${cleanId}/`, {
      cache: "no-store",
      headers: getInternalApiHeaders(),
    });

    if (res.ok) {
      return { product: await res.json(), status: res.status, isNotFound: false };
    }

    if (res.status === 404 && /^\d+$/.test(trimmed)) {
      const codeRes = await fetch(`${base}/api/products/by-code/${trimmed}/`, {
        cache: "no-store",
        headers: getInternalApiHeaders(),
      });
      if (codeRes.ok) {
        let codeProduct = await codeRes.json();
        // product_by_code omits include_size_guide=True; hydrate via canonical slug when needed.
        if (codeProduct && codeProduct.size_guide === null && codeProduct.slug) {
          try {
            const slugRes = await fetch(
              `${base}/api/products/${encodeURIComponent(String(codeProduct.slug))}/`,
              {
                cache: "no-store",
                headers: getInternalApiHeaders(),
              }
            );
            if (slugRes.ok) {
              codeProduct = await slugRes.json();
            }
          } catch {
            // Keep the valid by-code response if the follow-up hydration fails.
          }
        }
        return { product: codeProduct, status: codeRes.status, isNotFound: false };
      }
      return { product: null, status: codeRes.status, isNotFound: codeRes.status === 404 };
    }

    return { product: null, status: res.status, isNotFound: res.status === 404 };
  } catch {
    return { product: null, status: 503, isNotFound: false };
  }
});

/**
 * Fetch a single product by slug or id on the server (with insta_id numeric fallback)
 */
export async function fetchProduct(idOrSlug: string): Promise<any | null> {
  const { product } = await fetchProductResult(idOrSlug);
  return product;
}

/**
 * Fetch full product data on the server, reusing embedded variants/related_products
 * to avoid unnecessary backend calls per page view.
 */
export async function fetchProductFullData(idOrSlug: string) {
  const base = getApiBaseUrl();
  const trimmed = idOrSlug.trim();
  const { product, isNotFound } = await fetchProductResult(trimmed);

  if (!product) {
    return {
      product: null,
      options: [],
      variants: [],
      reviews: [],
      related: [],
      isNotFound,
    };
  }

  const cleanId = encodeURIComponent(String(product.slug || trimmed));
  const hasEmbeddedVariants = Array.isArray(product.variants);
  const hasEmbeddedRelated = Array.isArray(product.related_products);
  const hasEmbeddedOptions = Array.isArray(product.options) && product.options.length > 0;

  const [optRes, varRes, revRes, relRes] = await Promise.allSettled([
    hasEmbeddedOptions
      ? Promise.resolve(null)
      : fetch(`${base}/api/products/${cleanId}/options/`, { cache: "no-store", headers: getInternalApiHeaders() }),
    hasEmbeddedVariants
      ? Promise.resolve(null)
      : fetch(`${base}/api/products/${cleanId}/variants/`, { cache: "no-store", headers: getInternalApiHeaders() }),
    fetch(`${base}/api/products/${cleanId}/reviews/`, { cache: "no-store", headers: getInternalApiHeaders() }),
    hasEmbeddedRelated
      ? Promise.resolve(null)
      : fetch(`${base}/api/products/${cleanId}/related/?limit=8`, { cache: "no-store", headers: getInternalApiHeaders() }),
  ]);

  let options: any[] = hasEmbeddedOptions ? product.options : [];
  if (optRes.status === "fulfilled" && optRes.value && optRes.value.ok) {
    try {
      const data = await optRes.value.json();
      options = Array.isArray(data) ? data : data.results || [];
    } catch {}
  }

  let variants: any[] = hasEmbeddedVariants ? product.variants : [];
  if (varRes.status === "fulfilled" && varRes.value && varRes.value.ok) {
    try {
      const data = await varRes.value.json();
      variants = Array.isArray(data) ? data : data.results || [];
    } catch {}
  }

  // Fallback: If standalone options endpoint is empty, synthesize option definitions from variants
  if (options.length === 0 && variants.length > 0) {
    const optMap: Record<
      string,
      { id: string; name: string; values: { id: string; value: string; extra_data?: any }[] }
    > = {};

    for (const v of variants) {
      if (Array.isArray(v.options)) {
        for (const vo of v.options) {
          const optName = vo.option_name || vo.name;
          const optVal = vo.value || vo.val;
          if (optName && optVal) {
            if (!optMap[optName]) {
              optMap[optName] = {
                id: vo.option_id || `opt-${optName}`,
                name: optName,
                values: [],
              };
            }
            if (!optMap[optName].values.some((vItem) => vItem.value === optVal)) {
              optMap[optName].values.push({
                id: vo.value_id || `val-${optVal}`,
                value: optVal,
                extra_data: vo.extra_data,
              });
            }
          }
        }
      }
    }

    options = Object.values(optMap);
  }

  // Fallback: Check metadata attributes if options still empty
  if (options.length === 0 && product?.metadata) {
    const meta = product.metadata;
    const metaOpts: any[] = [];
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
    if (metaOpts.length > 0) {
      options = metaOpts;
    }
  }

  let reviews: any[] = [];
  if (revRes.status === "fulfilled" && revRes.value && revRes.value.ok) {
    try {
      const data = await revRes.value.json();
      reviews = Array.isArray(data) ? data : data.results || [];
    } catch {}
  }

  let related: any[] = hasEmbeddedRelated ? product.related_products : [];
  if (relRes.status === "fulfilled" && relRes.value && relRes.value.ok) {
    try {
      const data = await relRes.value.json();
      related = Array.isArray(data) ? data : data.results || [];
    } catch {}
  }

  return { product, options, variants, reviews, related, isNotFound: false };
}

/**
 * Builds Next.js Metadata for Product Detail Pages
 */
export function buildProductMetadata(product: any, idOrSlug: string): Metadata {
  const prod = product || {};
  const siteUrl = getSiteBaseUrl();
  let rawTitle =
    prod.meta_title || `${prod.title || prod.name || "محصول"} | ماوی MAVI`;
  if (rawTitle.includes("Luxe")) {
    rawTitle = rawTitle.replace(/Luxe/gi, "ماوی MAVI");
  }
  const rawDescription =
    prod.meta_description ||
    (prod.description
      ? prod.description.replace(/<[^>]*>/g, "").slice(0, 160)
      : "") ||
    "مشاهده جزئیات، مشخصات و خرید آنلاین محصول در فروشگاه تخصصی مد و پوشاک ماوی (MAVI)";

  const canonical =
    prod.canonical_url || `${siteUrl}/products/${prod.slug || idOrSlug}`;

  const ogImages: { url: string; alt?: string }[] = [];
  if (prod.og_image) {
    ogImages.push({ url: prod.og_image, alt: prod.title || prod.name });
  } else if (prod.imageUrl || prod.image_url) {
    ogImages.push({
      url: prod.imageUrl || prod.image_url,
      alt: prod.title || prod.name,
    });
  } else if (Array.isArray(prod.images) && prod.images.length > 0) {
    const first =
      typeof prod.images[0] === "string"
        ? prod.images[0]
        : prod.images[0]?.url;
    if (first) {
      ogImages.push({ url: first, alt: prod.title || prod.name });
    }
  }

  const languages: Record<string, string> = {};
  if (Array.isArray(prod.hreflang)) {
    for (const item of prod.hreflang) {
      if (item.hreflang && item.href) {
        languages[item.hreflang] = item.href;
      }
    }
  }

  return {
    title: { absolute: rawTitle },
    description: rawDescription,
    alternates: {
      canonical,
      languages: Object.keys(languages).length > 0 ? languages : undefined,
    },
    openGraph: {
      title: rawTitle,
      description: rawDescription,
      url: canonical,
      siteName: "ماوی MAVI",
      locale: "fa_IR",
      type: "website",
      images: ogImages,
    },
    twitter: {
      card: "summary_large_image",
      title: rawTitle,
      description: rawDescription,
      images: ogImages.map((img) => img.url),
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
  };
}

/**
 * Builds Schema.org JSON-LD for a Product
 */
export function buildProductJsonLd(product: any, idOrSlug: string): Record<string, any> {
  if (product.seo_schema && typeof product.seo_schema === "object") {
    return product.seo_schema;
  }

  const siteUrl = getSiteBaseUrl();
  const canonical =
    product.canonical_url || `${siteUrl}/products/${product.slug || idOrSlug}`;

  const images: string[] = [];
  if (product.og_image) images.push(product.og_image);
  if (product.imageUrl) images.push(product.imageUrl);
  if (product.image_url) images.push(product.image_url);
  if (Array.isArray(product.images)) {
    product.images.forEach((img: any) => {
      const u = typeof img === "string" ? img : img?.url;
      if (u && !images.includes(u)) images.push(u);
    });
  }

  const breadcrumbsList = [
    { "@type": "ListItem", position: 1, name: "خانه", item: `${siteUrl}/` },
    {
      "@type": "ListItem",
      position: 2,
      name: product.category || product.category_name || "پوشاک",
      item: `${siteUrl}/products`,
    },
    {
      "@type": "ListItem",
      position: 3,
      name: product.title || product.name,
      item: canonical,
    },
  ];

  const schema: Record<string, any> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title || product.name,
    description: (product.description || "").slice(0, 300),
    sku: product.slug || idOrSlug,
    url: canonical,
    image: images.slice(0, 5),
    category: product.category || product.category_name,
    offers: {
      "@type": "Offer",
      priceCurrency: "IRR",
      price: product.price || 0,
      availability:
        product.stock_quantity && product.stock_quantity > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      url: canonical,
    },
    breadcrumb: {
      "@type": "BreadcrumbList",
      itemListElement: breadcrumbsList,
    },
  };

  const ratingVal = Number(product.average_rating || product.rating);
  const ratingCnt = Number(product.reviews_count || product.review_count);
  if (!isNaN(ratingVal) && ratingVal > 0 && !isNaN(ratingCnt) && ratingCnt > 0) {
    schema.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: ratingVal,
      reviewCount: ratingCnt,
    };
  }

  return schema;
}

/**
 * Fetch category detail by slug
 */
export async function fetchCategory(slug: string): Promise<any | null> {
  const base = getApiBaseUrl();
  const cleanSlug = encodeURIComponent(slug.trim());

  try {
    const res = await fetch(`${base}/api/categories/${cleanSlug}/`, {
      next: { revalidate: 60 },
      headers: getInternalApiHeaders(),
    });
    if (res.ok) {
      return await res.json();
    }
  } catch {}

  return null;
}

/**
 * Fetch one page of a category's products (20 per page, matches the API max page_size).
 */
export async function fetchCategoryProductsPage(
  slug: string,
  page = 1
): Promise<{ items: any[]; hasMore: boolean }> {
  const base = getApiBaseUrl();
  const cleanSlug = encodeURIComponent(slug.trim());
  try {
    const res = await fetch(
      `${base}/api/products/?category=${cleanSlug}&page=${page}&page_size=20`,
      { next: { revalidate: 60 }, headers: getInternalApiHeaders() }
    );
    if (!res.ok) return { items: [], hasMore: false };
    const data = await res.json();
    if (Array.isArray(data)) return { items: data, hasMore: false };
    const items = Array.isArray(data?.results) ? data.results : [];
    return { items, hasMore: Boolean(data?.next) };
  } catch {
    return { items: [], hasMore: false };
  }
}

/**
 * Fetch products belonging to a category
 */
export async function fetchCategoryProducts(slug: string, pageSize = 24): Promise<any[]> {
  const base = getApiBaseUrl();
  const cleanSlug = encodeURIComponent(slug.trim());
  const maxPages = Math.min(Math.max(Math.ceil(pageSize / 20), 1), 5);
  const collected: any[] = [];
  const seenIds = new Set<string>();

  try {
    for (let page = 1; page <= maxPages; page++) {
      const res = await fetch(
        `${base}/api/products/?category=${cleanSlug}&page=${page}&page_size=${Math.min(pageSize, 20)}`,
        { next: { revalidate: 60 }, headers: getInternalApiHeaders() }
      );
      if (!res.ok) break;
      const data = await res.json();
      if (Array.isArray(data)) {
        return data.slice(0, pageSize);
      }
      const results = Array.isArray(data?.results) ? data.results : [];
      for (const item of results) {
        const key = item?.id !== undefined && item?.id !== null ? String(item.id) : "";
        if (key) {
          if (seenIds.has(key)) continue;
          seenIds.add(key);
        }
        collected.push(item);
      }
      if (!data?.next || collected.length >= pageSize) break;
    }
  } catch {}

  return collected.slice(0, pageSize);
}

/**
 * Builds Next.js Metadata for Category Pages
 */
export function buildCategoryMetadata(category: any, slug: string): Metadata {
  const cat = category || {};
  const siteUrl = getSiteBaseUrl();
  const name = cat.name || cat.title || "دسته‌بندی";
  const title = cat.meta_title || `${name} | ماوی MAVI`;
  const description =
    cat.meta_description ||
    `خرید آنلاین جدیدترین مدل‌های ${name} با بالاترین کیفیت، ارسال سریع و ضمانت اصالت در فروشگاه ماوی (MAVI)`;
  const canonical = cat.canonical_url || `${siteUrl}/categories/${slug}`;

  const ogImages = cat.image ? [{ url: cat.image, alt: name }] : [];

  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical,
    },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: "ماوی MAVI",
      locale: "fa_IR",
      type: "website",
      images: ogImages,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ogImages.map((i: any) => i.url),
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

/**
 * Builds Schema.org JSON-LD for Category Pages
 */
export function buildCategoryJsonLd(category: any, products: any[] = []): Record<string, any> {
  const cat = category || {};
  const siteUrl = getSiteBaseUrl();
  const name = cat.name || cat.title || "دسته‌بندی";
  const canonical = cat.canonical_url || `${siteUrl}/categories/${cat.slug || ""}`;

  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name,
    description: cat.description || `کالکشن دسته‌بندی ${name}`,
    url: canonical,
    breadcrumb: {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "خانه", item: `${siteUrl}/` },
        { "@type": "ListItem", position: 2, name: "دسته‌بندی‌ها", item: `${siteUrl}/products` },
        { "@type": "ListItem", position: 3, name, item: canonical },
      ],
    },
    mainEntity: {
      "@type": "ItemList",
      itemListElement: (products || []).slice(0, 16).map((prod, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        url: `${siteUrl}/products/${prod.slug || prod.id}`,
        name: prod.title || prod.name,
      })),
    },
  };
}

/**
 * Fetch collection detail by slug
 */
export const fetchCollection = cache(async (slug: string): Promise<any | null> => {
  const base = getApiBaseUrl();
  let normalized = slug.trim();
  try {
    normalized = decodeURIComponent(normalized);
  } catch {}
  const cleanSlug = encodeURIComponent(normalized);

  try {
    const res = await fetch(`${base}/api/collections/${cleanSlug}/`, {
      cache: "no-store",
      headers: getInternalApiHeaders(),
    });
    if (res.ok) {
      return await res.json();
    }
  } catch {}

  return null;
});

/**
 * Builds Next.js Metadata for Collections
 */
export function buildCollectionMetadata(collection: any, slug: string): Metadata {
  const col = collection || {};
  const siteUrl = getSiteBaseUrl();
  const name = col.name || col.title || "کالکشن";
  const title = `${name} | کالکشن ماوی MAVI`;
  const description =
    col.description ||
    "مشاهده و خرید آنلاین محصولات کالکشن اختصاصی و استایل‌های منتخب ماوی (MAVI)";
  const canonical = `${siteUrl}/collections/${slug}`;

  const banner =
    col.hero_banner ||
    col.image_url ||
    col.image ||
    (col as any).seo_metadata?.hero_banner;
  const ogImages = banner ? [{ url: banner, alt: name }] : [];

  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical,
    },
    openGraph: {
      title,
      description,
      url: canonical,
      siteName: "ماوی MAVI",
      locale: "fa_IR",
      type: "website",
      images: ogImages,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ogImages.map((i) => i.url),
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}
