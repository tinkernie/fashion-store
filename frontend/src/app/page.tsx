import HomeClient from "@/components/home-client";
import { getInternalApiHeaders } from "@/lib/server-api";
import { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ماوی (MAVI) — فروشگاه تخصصی مد و پوشاک فاخر",
  description: "جدیدترین کالکشن‌های مد، استایل و پوشاک لوکس زنانه و مردانه با مرغوب‌ترین متریال در فروشگاه ماوی (MAVI)",
  openGraph: {
    title: "ماوی (MAVI) — فروشگاه تخصصی مد و پوشاک فاخر",
    description: "جدیدترین کالکشن‌های مد، استایل و پوشاک لوکس در فروشگاه ماوی (MAVI)",
    siteName: "ماوی MAVI",
  },
};

// The public tree carries each category image; flat does not.
function flattenCategories(
  nodes: Record<string, unknown>[],
  parentId: string | null = null
): Record<string, unknown>[] {
  return nodes.flatMap((n) => [
    { ...n, parent_id: parentId },
    ...(Array.isArray(n.children)
      ? flattenCategories(n.children as Record<string, unknown>[], String(n.id))
      : []),
  ]);
}

async function getInitialData() {
  const backendUrl = process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

  let hero = null;
  let announcement = null;
  let discountSection = null;
  let homepage = null;
  let categories: Record<string, unknown>[] = [];
  let catalogProducts = [];
  let discountedProducts = [];
  let collections = [];

  try {
    const headers = getInternalApiHeaders();
    const [heroRes, announceRes, discountSecRes, homepageRes, categoriesRes, catalogRes, discountedRes, collectionsRes] = await Promise.allSettled([
      fetch(`${backendUrl}/api/site-content/hero/`, { cache: "no-store", headers }),
      fetch(`${backendUrl}/api/site-content/announcement/`, { cache: "no-store", headers }),
      fetch(`${backendUrl}/api/site-content/discount_section/`, { cache: "no-store", headers }),
      fetch(`${backendUrl}/api/site-content/homepage/`, { cache: "no-store", headers }),
      fetch(`${backendUrl}/api/categories/`, { cache: "no-store", headers }),
      fetch(`${backendUrl}/api/products/?ordering=newest&page_size=6`, { cache: "no-store", headers }),
      fetch(`${backendUrl}/api/products/?has_discount=true&ordering=newest&page_size=20`, { cache: "no-store", headers }),
      fetch(`${backendUrl}/api/collections/`, { cache: "no-store", headers }),
    ]);

    if (heroRes.status === "fulfilled" && heroRes.value.ok) {
      const data = await heroRes.value.json();
      hero = data.hero || data;
    }

    if (announceRes.status === "fulfilled" && announceRes.value.ok) {
      const data = await announceRes.value.json();
      announcement = data.announcement || data;
    }

    if (discountSecRes.status === "fulfilled" && discountSecRes.value.ok) {
      const data = await discountSecRes.value.json();
      discountSection = data.discount_section || data;
    }

    if (homepageRes.status === "fulfilled" && homepageRes.value.ok) {
      const data = await homepageRes.value.json();
      homepage = data.homepage || data;
    }

    if (categoriesRes.status === "fulfilled" && categoriesRes.value.ok) {
      const data = await categoriesRes.value.json();
      const roots = Array.isArray(data) ? data : data.results || [];
      categories = flattenCategories(roots);
    }

    if (catalogRes.status === "fulfilled" && catalogRes.value.ok) {
      const data = await catalogRes.value.json();
      catalogProducts = Array.isArray(data) ? data : data.results || [];
    }

    if (collectionsRes.status === "fulfilled" && collectionsRes.value.ok) {
      const data = await collectionsRes.value.json();
      collections = Array.isArray(data) ? data : data.results || [];
    }

    if (discountedRes.status === "fulfilled" && discountedRes.value.ok) {
      const data = await discountedRes.value.json();
      discountedProducts = Array.isArray(data) ? data : data.results || [];
    }
  } catch (error) {
    console.error("Failed to fetch initial home data on server:", error);
  }

  return { hero, announcement, discountSection, homepage, categories, catalogProducts, discountedProducts, collections };
}

export default async function Home() {
  const { hero, announcement, discountSection, homepage, categories, catalogProducts, discountedProducts, collections } = await getInitialData();

  return (
    <HomeClient
      initialHero={hero}
      initialAnnouncement={announcement}
      initialDiscountSection={discountSection}
      initialHomepage={homepage}
      initialCategories={categories}
      initialProducts={catalogProducts}
      initialDiscounted={discountedProducts}
      initialCollections={collections}
    />
  );
}