import { prisma } from "@/lib/prisma";
import { cached, CACHE_KEYS } from "@/lib/cache";
import Link from "next/link";
import { ProductCard } from "@/components/product/ProductCard";
import { BannerCarousel } from "@/components/layout/BannerCarousel";
import { ShopByCategory } from "@/components/home/ShopByCategory";
import { getDisplayVariantProps } from "@/lib/product-card";

export default async function HomePage() {
  // Fetch all data in parallel with Redis caching
  const [categories, featuredProducts, banners] = await Promise.all([
    cached(
      "homepage:categories:all",
      () =>
        prisma.category.findMany({
          orderBy: { products: { _count: "desc" } },
          select: {
            id: true,
            name: true,
            slug: true,
            imageUrl: true,
          },
        }),
      120 // 2 minutes
    ),
    cached(
      "homepage:products:v2",
      () =>
        prisma.product.findMany({
          where: { isActive: true },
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
          take: 12,
          orderBy: { createdAt: "desc" },
        }),
      120 // 2 minutes
    ),
    cached(
      CACHE_KEYS.HOMEPAGE_BANNERS,
      () =>
        prisma.banner.findMany({
          where: { isActive: true },
          select: {
            id: true,
            imageUrl: true,
            title: true,
            linkUrl: true,
          },
          orderBy: { createdAt: "desc" },
        }),
      300 // 5 minutes
    ),
  ]);

  // Map to the format BannerCarousel expects
  const formattedBanners = banners.map(b => ({
    id: b.id,
    imageUrl: b.imageUrl,
    title: b.title,
    linkUrl: b.linkUrl || undefined,
  }));

  return (
    <>
      <div className="space-y-6 py-4 sm:space-y-8 sm:py-6 overflow-x-hidden">
        {/* Banner Carousel */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <BannerCarousel banners={formattedBanners} />
        </section>

        {/* Categories */}
        <ShopByCategory categories={categories} />

        {/* Featured Products */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-3 flex items-center justify-between gap-2 sm:mb-4">
            <h2 className="text-lg font-bold tracking-tight text-neutral-900 sm:text-xl md:text-2xl">
              Featured Products
            </h2>
            <Link prefetch={false} href="/products" className="shrink-0 text-xs font-semibold text-brand-600 transition-colors hover:text-brand-700 hover:underline sm:text-sm">
              View All
            </Link>
          </div>
          <div className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-3 sm:gap-3.5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {featuredProducts.map((product) => {
              const displayProps = getDisplayVariantProps(
                product.variants,
                product.avgRating
              );

              return (
                <ProductCard
                  key={product.id}
                  id={product.id}
                  name={product.name}
                  slug={product.slug}
                  brandName={product.brand?.name}
                  imageUrl={product.images[0] || ""}
                  {...displayProps}
                />
              );
            })}
          </div>
        </section>
      </div>
    </>
  );
}