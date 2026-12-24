"use client";

import { useState } from "react";
import Link from "next/link";
import { SlidersHorizontal, ChevronDown } from "lucide-react";

interface BrandOption {
  id: string;
  name: string;
  slug: string;
}

interface ProductsFilterSidebarProps {
  q?: string;
  brandParam?: string;
  minPrice?: number;
  maxPrice?: number;
  allBrands: BrandOption[];
}

export function ProductsFilterSidebar({
  q = "",
  brandParam = "",
  minPrice,
  maxPrice,
  allBrands,
}: ProductsFilterSidebarProps) {
  const hasActiveFilters = Boolean(brandParam || minPrice !== undefined || maxPrice !== undefined);
  const [mobileOpen, setMobileOpen] = useState(hasActiveFilters);

  return (
    <div className="w-full shrink-0 md:w-60">
      {/* Mobile toggle button */}
      <button
        type="button"
        onClick={() => setMobileOpen((v) => !v)}
        aria-expanded={mobileOpen}
        className="mb-3 flex w-full items-center justify-between rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-sm font-semibold text-neutral-900 shadow-sm md:hidden"
      >
        <span className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-brand-600" />
          Filters
          {hasActiveFilters && (
            <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-semibold text-brand-700">
              Active
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-4 w-4 text-neutral-500 transition-transform ${mobileOpen ? "rotate-180" : ""}`}
        />
      </button>

      <form
        action="/products"
        method="GET"
        className={`${mobileOpen ? "block" : "hidden"} md:block space-y-5 rounded-xl border border-neutral-200 bg-white p-5 shadow-sm`}
      >
        {q && <input type="hidden" name="q" value={q} />}

        <div>
          <label htmlFor="filter-brand" className="block font-semibold text-neutral-900 mb-2.5 text-sm">
            Brand
          </label>
          <select
            id="filter-brand"
            name="brand"
            defaultValue={brandParam}
            className="w-full rounded-md border border-neutral-300 py-2 px-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
          >
            <option value="">All Brands</option>
            {allBrands.map((b) => (
              <option key={b.id} value={b.slug}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <h2 className="font-semibold text-neutral-900 mb-2.5 text-sm">Price Range (₹)</h2>
          <div className="flex items-center gap-2">
            <input
              type="number"
              name="minPrice"
              aria-label="Minimum price"
              defaultValue={minPrice}
              placeholder="Min"
              min="0"
              className="w-full rounded-md border border-neutral-300 py-2 px-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
            <span className="text-neutral-500">-</span>
            <input
              type="number"
              name="maxPrice"
              aria-label="Maximum price"
              defaultValue={maxPrice}
              placeholder="Max"
              min="0"
              className="w-full rounded-md border border-neutral-300 py-2 px-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>
        </div>

        <button
          type="submit"
          className="w-full rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 transition-colors cursor-pointer"
        >
          Apply Filters
        </button>
        <Link
          prefetch={false}
          href="/products"
          className="block text-center w-full text-sm font-medium text-brand-600 hover:text-brand-700 mt-1"
        >
          Clear All
        </Link>
      </form>
    </div>
  );
}
