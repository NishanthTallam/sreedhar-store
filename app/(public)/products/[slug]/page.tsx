import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import Link from "next/link";

// Using a Client Component wrapper to handle the VariantSelector state 
// and Add to Cart logic, since this page is a Server Component.
import ProductDetailClient from "./ProductDetailClient";
import { ProductRealtimeListener } from "@/components/realtime/ProductRealtimeListener";
import { ProductCard } from "@/components/product/ProductCard";
import { getDisplayVariantProps } from "@/lib/product-card";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await prisma.product.findUnique({
    where: { slug },
    select: {
      name: true,
      description: true,
      brand: { select: { name: true } },
    },
  });

  if (!product) {
    return { title: "Product Not Found" };
  }

  return {
    title: product.name,
    description:
      product.description ||
      `Buy ${product.name}${product.brand?.name ? ` by ${product.brand.name}` : ""} at Sreedhar Store.`,
  };
}

export default async function ProductDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const resolvedParams = await params;
  const product = await prisma.product.findUnique({
    where: { slug: resolvedParams.slug },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      images: true,
      isActive: true,
      isReturnable: true,
      avgRating: true,
      variants: {
        select: {
          id: true,
          label: true,
          unit: true,
          price: true,
          mrpPrice: true,
          discount: true,
          stock: true,
          productId: true,
        },
      },
      brand: {
        select: { id: true, name: true, slug: true },
      },
      category: {
        select: { id: true, name: true, slug: true },
      },
    },
  });

  if (!product || !product.isActive) {
    notFound();
  }

  const recommendedProducts = await prisma.product.findMany({
    where: {
      categoryId: product.category.id,
      isActive: true,
      id: { not: product.id },
    },
    select: {
      id: true,
      name: true,
      slug: true,
      images: true,
      avgRating: true,
      variants: {
        select: {
          id: true,
          label: true,
          unit: true,
          price: true,
          mrpPrice: true,
          stock: true,
          lowStockAt: true,
        },
      },
      brand: {
        select: { name: true },
      },
    },
    take: 6,
    orderBy: { createdAt: "desc" },
  });

  // Convert Decimal fields to numbers for the Client Component
  const formattedProduct = {
    ...product,
    avgRating: product.avgRating ? Number(product.avgRating) : null,
    variants: product.variants.map(v => ({
      ...v,
      price: Number(v.price),
      mrpPrice: v.mrpPrice ? Number(v.mrpPrice) : null,
      discount: v.discount ? Number(v.discount) : null,
    }))
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <ProductRealtimeListener productId={formattedProduct.id} />
      {/* Breadcrumbs */}
      <nav className="mb-8 flex text-sm text-neutral-500">
        <ol className="flex items-center gap-2">
          <li><Link prefetch={false} href="/" className="hover:text-brand-600">Home</Link></li>
          <li>/</li>
          <li><Link prefetch={false} href={`/category/${product.category.slug}`} className="hover:text-brand-600">{product.category.name}</Link></li>
          <li>/</li>
          <li className="font-medium text-neutral-900">{product.name}</li>
        </ol>
      </nav>

      {/* Since we need interactivity for VariantSelector, we offload to a client component */}
      <ProductDetailClient product={formattedProduct as any} />
      
      {/* Description / details */}
      <div className="mt-12 border-t border-neutral-200 pt-8 sm:mt-16">
        <h2 className="mb-4 text-xl font-bold text-neutral-900">Product Details</h2>
        <div className="prose prose-neutral max-w-none">
          <p>{product.description || "No description available."}</p>
        </div>
      </div>

      {/* Recommended Products */}
      {recommendedProducts.length > 0 && (
        <section className="mt-10 border-t border-neutral-200 pt-8 sm:mt-12">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold tracking-tight text-neutral-900 sm:text-xl md:text-2xl">
              Recommended Products
            </h2>
            <Link
              prefetch={false}
              href={`/category/${product.category.slug}`}
              className="shrink-0 text-xs font-semibold text-brand-600 transition-colors hover:text-brand-700 hover:underline sm:text-sm"
            >
              View All
            </Link>
          </div>
          <div className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-3 sm:gap-3.5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {recommendedProducts.map((item) => {
              const displayProps = getDisplayVariantProps(
                item.variants,
                item.avgRating
              );

              return (
                <ProductCard
                  key={item.id}
                  id={item.id}
                  name={item.name}
                  slug={item.slug}
                  brandName={item.brand?.name}
                  imageUrl={item.images[0] || ""}
                  {...displayProps}
                />
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}