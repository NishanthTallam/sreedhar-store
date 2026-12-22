import { prisma } from "@/lib/prisma";
import { ProductCard } from "@/components/product/ProductCard";
import { getDisplayVariantProps } from "@/lib/product-card";
import { notFound } from "next/navigation";

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const resolvedParams = await params;
  const category = await prisma.category.findUnique({
    where: { slug: resolvedParams.slug },
    select: { id: true, name: true, slug: true },
  });

  if (!category) {
    notFound();
  }

  const products = await prisma.product.findMany({
    where: { categoryId: category.id, isActive: true },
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
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="mx-auto max-w-7xl overflow-x-hidden px-3 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mb-5 sm:mb-6">
        <h1 className="text-2xl font-bold text-neutral-900 sm:text-3xl">{category.name.trim()}</h1>
        <p className="mt-1 text-sm text-neutral-500">
          {products.length} {products.length === 1 ? "product" : "products"} found
        </p>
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
          <p className="text-neutral-500">No products found in this category.</p>
        </div>
      )}
    </div>
  );
}