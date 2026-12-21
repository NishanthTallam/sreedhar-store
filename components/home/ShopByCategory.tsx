import Link from "next/link";
import Image from "next/image";
import { Package } from "lucide-react";
import { type CategoryItem, groupCategories } from "@/lib/category-groups";

interface ShopByCategoryProps {
  categories: CategoryItem[];
}

export function ShopByCategory({ categories }: ShopByCategoryProps) {
  if (!categories || categories.length === 0) {
    return null;
  }

  const groups = groupCategories(categories);

  return (
    <section
      aria-labelledby="shop-by-category-heading"
      className="mx-auto w-full max-w-7xl overflow-x-hidden px-4 sm:px-6 lg:px-8"
    >
      <div className="mb-3 flex items-center justify-between gap-2 sm:mb-4">
        <h2
          id="shop-by-category-heading"
          className="text-lg font-bold tracking-tight text-neutral-900 sm:text-xl md:text-2xl"
        >
          Shop by Category
        </h2>
        <Link
          prefetch={false}
          href="/categories"
          className="shrink-0 text-xs font-semibold text-brand-600 transition-colors hover:text-brand-700 hover:underline sm:text-sm"
        >
          View All
        </Link>
      </div>

      <div className="space-y-5 sm:space-y-6">
        {groups.map((group) => (
          <div key={group.key} className="w-full">
            <h3 className="mb-2.5 text-[15px] font-bold leading-snug text-neutral-900 sm:mb-3 sm:text-base md:text-lg">
              {group.title}
            </h3>

            <div className="grid grid-cols-4 gap-x-2.5 gap-y-3.5 sm:gap-x-3 sm:gap-y-4 md:grid-cols-6 md:gap-x-3.5 lg:grid-cols-8 lg:gap-x-4">
              {group.categories.map((category) => {
                const displayName = category.name.trim();

                return (
                  <Link
                    prefetch={false}
                    key={category.id}
                    href={`/category/${category.slug}`}
                    className="group flex min-w-0 flex-col items-center rounded-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
                  >
                    <div className="flex aspect-square w-full items-center justify-center overflow-hidden rounded-[12px] bg-[#E5F3F3] p-1.5 transition-colors duration-200 group-hover:bg-[#d8ecec] sm:p-2">
                      {category.imageUrl ? (
                        <div className="relative h-full w-full">
                          <Image
                            src={category.imageUrl}
                            alt={displayName}
                            fill
                            loading="lazy"
                            className="object-contain transition-transform duration-200 group-hover:scale-105"
                            sizes="(max-width: 767px) 25vw, (max-width: 1023px) 16.6vw, 12.5vw"
                          />
                        </div>
                      ) : (
                        <Package
                          className="h-7 w-7 text-brand-700/60 sm:h-8 sm:w-8"
                          strokeWidth={1.6}
                          aria-hidden="true"
                        />
                      )}
                    </div>

                    <span className="mt-1.5 line-clamp-2 w-full break-words text-center text-[12px] font-medium leading-[1.3] text-neutral-800 transition-colors group-hover:text-brand-700 sm:text-[13px]">
                      {displayName}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
