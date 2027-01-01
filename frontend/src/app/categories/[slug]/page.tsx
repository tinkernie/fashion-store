import { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Layers } from "lucide-react";
import {
  fetchCategory,
  fetchCategoryProductsPage,
  buildCategoryMetadata,
  buildCategoryJsonLd,
} from "@/lib/server-api";
import CategoryProductsClient from "@/components/categories/category-products-client";

export const dynamic = "force-dynamic";

interface CategoryPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: CategoryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const category = await fetchCategory(slug);

  if (!category) {
    return {
      title: "دسته‌بندی یافت نشد",
      description: "دسته‌بندی مورد نظر در فروشگاه ماوی یافت نشد.",
      robots: { index: false, follow: false },
    };
  }

  return buildCategoryMetadata(category, slug);
}

export default async function CategoryPage({ params }: CategoryPageProps) {
  const { slug } = await params;
  const category = await fetchCategory(slug);

  if (!category) {
    notFound();
  }

  const { items: products, hasMore } = await fetchCategoryProductsPage(slug, 1);
  const jsonLd = buildCategoryJsonLd(category, products);

  return (
    <>
      {/* Server-Rendered JSON-LD for Category / Collection SEO */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <main
        className="min-h-screen bg-[#FAFCFE] text-[#0B192C] pt-24 md:pt-28 pb-24 px-4 md:px-6 max-w-7xl mx-auto"
        dir="rtl"
      >
        {/* Breadcrumbs Navigation */}
        <nav
          aria-label="مسیر راهنما"
          className="flex flex-wrap items-center gap-2 text-xs text-slate-600 mb-6"
        >
          <Link
            href="/"
            className="inline-flex items-center min-h-11 rounded-lg px-1 hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            صفحه اصلی
          </Link>
          <span aria-hidden="true" className="text-slate-500">/</span>
          <Link
            href="/products"
            className="inline-flex items-center min-h-11 rounded-lg px-1 hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            دسته‌بندی‌ها
          </Link>
          <span aria-hidden="true" className="text-slate-500">/</span>
          <span aria-current="page" className="text-[#0B192C] font-bold">
            {category.name}
          </span>
        </nav>

        {/* Category Header */}
        <div className="rounded-2xl border border-sky-100 bg-white p-6 md:p-8 mb-8">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary border border-primary/20 text-xs font-bold">
              <Layers aria-hidden="true" className="w-3.5 h-3.5" />
              <span>دسته‌بندی محصولات ماوی</span>
            </div>

            <h1 className="text-2xl md:text-4xl font-black text-[#0B192C]">
              {category.name}
            </h1>

            {category.description && (
              <p className="text-sm text-slate-600 leading-relaxed">
                {category.description}
              </p>
            )}
          </div>
        </div>

        {/* Products Grid and Client Filters */}
        <CategoryProductsClient
          initialProducts={products}
          category={category}
          categorySlug={slug}
          initialHasMore={hasMore}
        />
      </main>
    </>
  );
}
