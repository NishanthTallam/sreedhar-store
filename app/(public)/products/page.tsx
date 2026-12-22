import { prisma } from "@/lib/prisma";
import { ProductCard } from "@/components/product/ProductCard";
import { getDisplayVariantProps } from "@/lib/product-card";
import Link from "next/link";

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string, brand?: string, minPrice?: string, maxPrice?: string }>;
}) {
  const resolvedSearchParams = await searchParams;
  const q = resolvedSearchParams.q || "";
  const brandParam = resolvedSearchParams.brand || "";
  const minPrice = resolvedSearchParams.minPrice ? Number(resolvedSearchParams.minPrice) : undefined;
  const maxPrice = resolvedSearchParams.maxPrice ? Number(resolvedSearchParams.maxPrice) : undefined;

  const where: any = { isActive: true };
  if (q) {
    where.name = { contains: q, mode: "insensitive" };
  }
  if (brandParam) {
    where.brand = { slug: brandParam };
  }
  if (minPrice !== undefined || maxPrice !== undefined) {
    where.variants = {
      some: {
        price: {
          ...(minPrice !== undefined ? { gte: minPrice } : {}),
          ...(maxPrice !== undefined ? { lte: maxPrice } : {}),
        }
      }
    };
  }

  // Fetch products and brands in parallel
  const [products, allBrands] = await Promise.all([
    prisma.product.findMany({
      where,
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
        brand: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.brand.findMany({
      select: { id: true, name: true, slug: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <div className="mx-auto max-w-7xl overflow-x-hidden px-3 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mb-5 sm:mb-6">
        <h1 className="text-2xl font-bold text-neutral-900 sm:text-3xl">
          {q ? `Search Results for "${q}"` : "All Products"}
        </h1>
        <p className="mt-1 text-sm text-neutral-500">
          {products.length} {products.length === 1 ? "product" : "products"} found
        </p>
      </div>

      <div className="flex flex-col gap-6 md:flex-row">
        {/* Filters Sidebar */}
        <div className="w-full shrink-0 space-y-6 md:w-60">
          <form action="/products" method="GET" className="space-y-6 rounded-xl border border-neutral-200 bg-white p-5 shadow-sm">
            {q && <input type="hidden" name="q" value={q} />}
            
            <div>
              <h3 className="font-semibold text-neutral-900 mb-3">Brand</h3>
              <select 
                name="brand" 
                defaultValue={brandParam}
                className="w-full rounded-md border border-neutral-300 py-2 px-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              >
                <option value="">All Brands</option>
                {allBrands.map(b => (
                  <option key={b.id} value={b.slug}>{b.name}</option>
                ))}
              </select>
            </div>

            <div>
              <h3 className="font-semibold text-neutral-900 mb-3">Price Range (₹)</h3>
              <div className="flex items-center gap-2">
                <input 
                  type="number" 
                  name="minPrice" 
                  defaultValue={minPrice} 
                  placeholder="Min" 
                  min="0"
                  className="w-full rounded-md border border-neutral-300 py-2 px-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500" 
                />
                <span className="text-neutral-500">-</span>
                <input 
                  type="number" 
                  name="maxPrice" 
                  defaultValue={maxPrice} 
                  placeholder="Max" 
                  min="0"
                  className="w-full rounded-md border border-neutral-300 py-2 px-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500" 
                />
              </div>
            </div>

            <button type="submit" className="w-full rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 transition-colors">
              Apply Filters
            </button>
            <Link prefetch={false} href="/products" className="block text-center w-full text-sm font-medium text-brand-600 hover:text-brand-700 mt-2">
              Clear All
            </Link>
          </form>
        </div>

        {/* Product Grid */}
        <div className="min-w-0 flex-1">
          {products.length > 0 ? (
            <div className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-3 sm:gap-3.5 lg:grid-cols-4 xl:grid-cols-5">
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
              <p className="text-neutral-500">No products found matching your filters.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}