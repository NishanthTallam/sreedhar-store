import { prisma } from "@/lib/prisma";
import { ProductCard } from "@/components/product/ProductCard";
import { getDisplayVariantProps } from "@/lib/product-card";
import { notFound } from "next/navigation";

export default async function BrandPage({ params }: { params: Promise<{ slug: string }> }) {
  const resolvedParams = await params;
  const brand = await prisma.brand.findUnique({
    where: { slug: resolvedParams.slug },
  });

  if (!brand) {
    notFound();
  }

  const products = await prisma.product.findMany({
    where: { brandId: brand.id, isActive: true },
    include: { variants: true, brand: true },
    orderBy: { createdAt: "desc" }
  });

  return (
    <div className="mx-auto max-w-7xl overflow-x-hidden px-3 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mb-5 flex items-center gap-4 sm:mb-6">
        {brand.logoUrl && (
          <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-neutral-200 bg-white p-2 shadow-sm">
            <img src={brand.logoUrl} alt={brand.name} className="h-full w-full object-contain" />
          </div>
        )}
        <div>
          <h1 className="text-2xl font-bold text-neutral-900 sm:text-3xl">{brand.name}</h1>
          <p className="mt-1 text-sm text-neutral-500">
            {products.length} {products.length === 1 ? "product" : "products"} found
          </p>
        </div>
      </div>

      {products.length > 0 ? (
        <div className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-3 sm:gap-3.5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {products.map((product, index) => {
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
                priority={index < 2}
                {...displayProps}
              />
            );
          })}
        </div>
      ) : (
        <div className="flex min-h-[40vh] flex-col items-center justify-center rounded-2xl border border-dashed border-neutral-200 bg-neutral-50">
          <p className="text-neutral-500">No products found for this brand.</p>
        </div>
      )}
    </div>
  );
}