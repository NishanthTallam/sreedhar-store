export interface ProductVariantLike {
  id: string;
  price: unknown;
  mrpPrice?: unknown | null;
  label?: string | null;
  unit?: string | null;
  stock: number;
  lowStockAt?: number;
}

export function formatVariantUnit(
  label?: string | null,
  unit?: string | null
): string | undefined {
  const cleanLabel = label?.trim() || "";
  const cleanUnit = unit?.trim() || "";

  if (!cleanLabel && !cleanUnit) return undefined;
  if (cleanLabel && cleanUnit) {
    if (cleanLabel.toLowerCase().includes(cleanUnit.toLowerCase())) {
      return cleanLabel;
    }
    return `${cleanLabel} ${cleanUnit}`;
  }
  return cleanLabel || cleanUnit;
}

export function getDisplayVariantProps(
  variants: ProductVariantLike[],
  avgRating?: unknown | null
) {
  const cheapestVariant =
    variants.length > 0
      ? variants.reduce(
          (min, v) => (Number(v.price) < Number(min.price) ? v : min),
          variants[0]
        )
      : null;

  const startingPrice = cheapestVariant ? Number(cheapestVariant.price) : 0;
  const mrp =
    cheapestVariant?.mrpPrice !== undefined && cheapestVariant?.mrpPrice !== null
      ? Number(cheapestVariant.mrpPrice)
      : undefined;

  const hasStock = variants.some((v) => v.stock > 0);
  const isLowStock = variants.some(
    (v) => v.stock > 0 && v.stock <= (v.lowStockAt ?? 10)
  );

  // Prefer an in-stock variant for Add to Cart when cheapest is out of stock, otherwise cheapest
  const cartVariant =
    cheapestVariant && cheapestVariant.stock > 0
      ? cheapestVariant
      : variants.find((v) => v.stock > 0) ?? cheapestVariant;

  return {
    variantId: cartVariant?.id,
    startingPrice,
    mrp,
    unitLabel: formatVariantUnit(cheapestVariant?.label, cheapestVariant?.unit),
    avgRating:
      avgRating !== undefined && avgRating !== null ? Number(avgRating) : undefined,
    stockStatus: (!hasStock
      ? "out-of-stock"
      : isLowStock
        ? "low-stock"
        : "in-stock") as "in-stock" | "low-stock" | "out-of-stock",
  };
}
