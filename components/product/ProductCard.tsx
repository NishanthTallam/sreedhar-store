"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { Package, ShoppingCart } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { RatingStars } from "@/components/ui/RatingStars";
import { WishlistButton } from "./WishlistButton";
import { useCart } from "@/hooks/useCart";
import { useStore } from "@/store/useStore";

interface ProductCardProps {
  id: string;
  name: string;
  slug: string;
  brandName?: string;
  unitLabel?: string;
  imageUrl: string;
  startingPrice: number;
  /** Original / Maximum Retail Price. Show strikethrough + discount badge when > startingPrice. */
  mrp?: number;
  avgRating?: number;
  stockStatus: "in-stock" | "low-stock" | "out-of-stock";
  isWishlisted?: boolean;
  variantId?: string;
  priority?: boolean;
}

function ProductCardInner({
  id,
  name,
  slug,
  brandName,
  unitLabel,
  imageUrl,
  startingPrice,
  mrp,
  avgRating,
  stockStatus,
  isWishlisted = false,
  variantId,
  priority = false,
}: ProductCardProps) {
  const { addToCart, isAdding } = useCart();
  const { cartData } = useStore();

  const isInCart = variantId
    ? cartData?.items?.some((item) => item.variantId === variantId)
    : false;

  // Compute discount % — only when mrp is strictly greater than selling price
  const hasDiscount =
    mrp !== undefined && mrp > startingPrice && startingPrice > 0;
  const discountPct = hasDiscount
    ? Math.round(((mrp - startingPrice) / mrp) * 100)
    : 0;

  const handleAddToCart = async (e: React.MouseEvent) => {
    e.preventDefault();
    if (!variantId || isInCart) return;

    addToCart({
      variantId,
      quantity: 1,
      variant: {
        id: variantId,
        productId: id,
        price: startingPrice,
        mrpPrice: mrp ?? startingPrice,
        product: { id, name, images: [imageUrl] },
      },
    });
  };

  return (
    <article className="group relative flex h-full w-full min-w-0 flex-col overflow-hidden rounded-[12px] border border-neutral-200 bg-white p-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.05),0_1px_3px_rgba(15,23,42,0.06)] transition-shadow duration-200 hover:shadow-[0_6px_18px_rgba(15,23,42,0.1)] sm:p-3">
      {/* Discount badge — top-left corner */}
      {hasDiscount && discountPct > 0 && (
        <span className="pointer-events-none absolute left-2 top-2 z-10 rounded-[6px] bg-brand-600 px-1.5 py-0.5 text-[10px] font-bold leading-tight text-white shadow-sm">
          {discountPct}% OFF
        </span>
      )}

      {/* Wishlist button — top-right corner */}
      <div className="absolute right-2 top-2 z-10">
        <WishlistButton
          productId={id}
          initialIsWishlisted={isWishlisted}
          product={{ id, name, images: [imageUrl] }}
          className="h-7 w-7 border border-neutral-100 bg-white/95 sm:h-8 sm:w-8"
        />
      </div>

      {/* Main clickable product area */}
      <Link
        prefetch={false}
        href={`/products/${slug}`}
        className="flex min-w-0 flex-1 flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 rounded-[8px]"
      >
        {/* Fixed-height image container: 140px mobile, 180px desktop */}
        <div className="relative mb-2.5 h-[140px] w-full shrink-0 overflow-hidden rounded-[8px] bg-white p-2 md:h-[180px] md:p-2.5">
          {imageUrl ? (
            <div className="relative h-full w-full">
              <Image
                src={imageUrl}
                alt={name}
                fill
                loading={priority ? "eager" : "lazy"}
                className="object-contain object-center transition-transform duration-200 group-hover:scale-105"
                sizes="(max-width: 639px) 50vw, (max-width: 767px) 33vw, (max-width: 1023px) 25vw, (max-width: 1279px) 20vw, 17vw"
              />
            </div>
          ) : (
            <div className="flex h-full w-full items-center justify-center rounded-[6px] bg-neutral-50 text-neutral-300">
              <Package className="h-8 w-8" strokeWidth={1.5} aria-hidden="true" />
            </div>
          )}

          {/* Stock badge — bottom-left inside image area */}
          {stockStatus !== "in-stock" && (
            <Badge
              variant="stock"
              statusColor={stockStatus === "low-stock" ? "warning" : "danger"}
              className="absolute bottom-1 left-1 z-10 px-1.5 py-0.5 text-[10px] leading-tight"
            >
              {stockStatus === "low-stock" ? "Low Stock" : "Out of Stock"}
            </Badge>
          )}
        </div>

        {/* Fixed-height Brand slot */}
        <p className="h-4 truncate text-[11px] font-medium leading-4 text-neutral-500">
          {brandName || "\u00A0"}
        </p>

        {/* Fixed-height Product Name slot (up to 2 lines) */}
        <h3 className="mt-0.5 line-clamp-2 h-[37px] overflow-hidden break-words text-[13px] font-semibold leading-[1.4] text-neutral-900 sm:h-[40px] sm:text-[14px] sm:leading-[1.42]">
          {name}
        </h3>

        {/* Fixed-height Weight / Quantity slot */}
        <p className="mt-1 h-[18px] truncate text-[12px] font-medium leading-[18px] text-neutral-500">
          {unitLabel || "\u00A0"}
        </p>

        {/* Fixed-height Rating slot for horizontal price alignment */}
        <div className="mt-1 flex h-4 items-center">
          {avgRating !== undefined && avgRating > 0 && (
            <>
              <RatingStars rating={avgRating} size="sm" />
              <span className="ml-1 text-[11px] leading-none text-neutral-500">
                {avgRating.toFixed(1)}
              </span>
            </>
          )}
        </div>

        {/* Fixed-height Price row */}
        <div className="mt-1.5 flex h-6 items-baseline gap-x-1.5 overflow-hidden whitespace-nowrap">
          <span className="text-[15px] font-bold leading-none text-neutral-900 sm:text-[16px]">
            ₹{Number.isInteger(startingPrice)
              ? startingPrice.toLocaleString("en-IN")
              : startingPrice.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          {hasDiscount && (
            <span className="text-[11px] font-medium leading-none text-neutral-400 line-through sm:text-[12px]">
              ₹{Number.isInteger(mrp)
                ? mrp.toLocaleString("en-IN")
                : mrp.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          )}
        </div>
      </Link>

      {/* Bottom Action Area pinned consistently with mt-auto */}
      <div className="mt-auto pt-2.5">
        {stockStatus !== "out-of-stock" ? (
          <Button
            type="button"
            className="h-9 w-full gap-1.5 whitespace-nowrap rounded-[8px] px-2 text-[12px] font-semibold sm:text-[13px]"
            size="sm"
            onClick={handleAddToCart}
            disabled={isAdding || isInCart}
          >
            <ShoppingCart className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {isInCart ? "In Cart" : isAdding ? "Adding..." : "Add to Cart"}
            </span>
          </Button>
        ) : (
          <Button
            type="button"
            className="h-9 w-full whitespace-nowrap rounded-[8px] px-2 text-[12px] font-semibold sm:text-[13px]"
            size="sm"
            variant="secondary"
            disabled
          >
            Out of Stock
          </Button>
        )}
      </div>
    </article>
  );
}

export const ProductCard = React.memo(ProductCardInner);
