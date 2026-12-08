import { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import {
  fetchProductResult,
  fetchProductFullData,
  buildProductMetadata,
  buildProductJsonLd,
} from "@/lib/server-api";
import ProductDetailClient from "@/components/products/product-detail-client";

export const dynamic = "force-dynamic";

interface ProductPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const { id } = await params;
  const { product, isNotFound } = await fetchProductResult(id);

  if (isNotFound) {
    return {
      title: "محصول یافت نشد",
      description: "متاسفانه محصول مورد نظر در فروشگاه ماوی یافت نشد یا حذف شده است.",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  if (!product) {
    return {
      title: "جزئیات و خرید محصول",
      description: "مشاهده مشخصات و خرید آنلاین پوشاک در فروشگاه ماوی (MAVI)",
    };
  }

  return buildProductMetadata(product, product.slug || id);
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { id } = await params;
  const { product, options, variants, reviews, related, isNotFound } =
    await fetchProductFullData(id);

  if (isNotFound) {
    notFound();
  }

  if (!product) {
    // SSR hit a transient/rate-limit error (e.g. 429 on internal loopback);
    // let the client fetch directly via the visitor's own network path.
    return <ProductDetailClient initialProduct={null} productIdOrSlug={id} />;
  }

  // Canonicalize raw UUID or sequential numeric code URLs to clean SEO English slug
  const isNumericCode = product.insta_id !== undefined && product.insta_id !== null && String(product.insta_id) === id.trim();
  if (product.slug && (id === product.id || isNumericCode)) {
    redirect(`/products/${product.slug}`);
  }

  const jsonLd = buildProductJsonLd(product, id);

  return (
    <>
      {/* Server-Rendered JSON-LD Structured Data for Search Engine Bots */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <ProductDetailClient
        initialProduct={product}
        initialOptions={options}
        initialVariants={variants}
        initialReviews={reviews}
        initialRelated={related}
        productIdOrSlug={id}
      />
    </>
  );
}