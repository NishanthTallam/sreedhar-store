"use client";

import { useEffect } from "react";
import Link from "next/link";
import CartItemCard from "@/components/cart/CartItemCard";
import { CouponInput } from "@/components/cart/CouponInput";
import { useRouter } from "next/navigation";
import { useCart } from "@/hooks/useCart";
import { useWishlist } from "@/hooks/useWishlist";
import { useStore } from "@/store/useStore";
import { useLocation } from "@/components/providers/LocationProvider";
import { MapPin, Store, AlertTriangle, CheckCircle2 } from "lucide-react";

export default function CartPage() {
  const router = useRouter();
  const { isLoading, updateQuantity, removeFromCart, refreshCart } = useCart();
  const { moveFromCart } = useWishlist();
  const { cartData } = useStore();
  const { location, fulfillmentType, quote, isChecking, openModal } = useLocation();

  useEffect(() => {
    // Initial fetch handled by React Query, this is just to ensure it's fresh if needed
    // refreshCart is optional here since query auto-fetches on mount
  }, []);

  const handleUpdateQuantity = (id: string, newQuantity: number) => {
    updateQuantity({ id, quantity: newQuantity });
  };

  const handleRemoveItem = (id: string) => {
    removeFromCart(id);
  };

  const handleApplyCoupon = async (code: string) => {
    const res = await fetch("/api/coupons/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code })
    });
    const json = await res.json();
    if (res.ok) refreshCart();
    return json;
  };

  const handleMoveToWishlist = (id: string, productId: string) => {
    moveFromCart({ cartItemId: id, productId, product: { id: productId } });
  };

  if (isLoading && !cartData) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center">
        <p className="text-neutral-500">Loading cart...</p>
      </div>
    );
  }

  if (!cartData || !cartData.items || cartData.items.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center">
        <h1 className="text-3xl font-bold text-neutral-900 mb-4">Your Cart is Empty</h1>
        <p className="text-neutral-500 mb-8">Looks like you haven't added anything to your cart yet.</p>
        <Link prefetch={false} href="/products" className="inline-flex rounded-xl bg-brand-600 px-6 py-3 font-medium text-white hover:bg-brand-700 transition-colors">
          Start Shopping
        </Link>
      </div>
    );
  }

  const subtotal = cartData.items.reduce((acc: number, item: any) => acc + (Number(item.variant?.price || 0) * item.quantity), 0);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="mb-8 text-3xl font-bold text-neutral-900">Shopping Cart</h1>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Cart Items List */}
        <div className="lg:col-span-8">
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-lg font-semibold text-neutral-900">Items ({cartData.items.length})</h2>
            <div className="flex flex-col">
              {cartData.items.map((item: any) => (
                <CartItemCard
                  key={item.id}
                  item={{
                    id: item.id,
                    productId: item.variant?.product?.id || item.variant?.productId,
                    productName: item.variant?.product?.name || "Product",
                    variantLabel: item.variant?.label,
                    price: Number(item.variant?.price || 0),
                    quantity: item.quantity,
                    imageUrl: item.variant?.product?.images?.[0]
                  }}
                  onUpdateQuantity={handleUpdateQuantity}
                  onRemove={handleRemoveItem}
                  onMoveToWishlist={handleMoveToWishlist}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Order Summary */}
        <div className="lg:col-span-4">
          <div className="sticky top-24 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
            <h2 className="mb-4 text-lg font-semibold text-neutral-900">Order Summary</h2>
            
            <div className="mb-6 border-b border-neutral-200 pb-6">
              <CouponInput 
                onApply={handleApplyCoupon} 
                appliedCoupon={(cartData as any).coupon?.code}
                onRemove={() => handleApplyCoupon("")}
              />
            </div>

            <div className="mb-4 rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-2">
                  {fulfillmentType === "PICKUP" ? (
                    <Store className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                  ) : quote && !quote.eligible ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  ) : quote?.eligible ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                  ) : (
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-neutral-900">
                      {fulfillmentType === "PICKUP"
                        ? "Store Pickup (Free)"
                        : location
                          ? location.label
                          : "Check delivery availability"}
                    </p>
                    <p className="mt-0.5 text-neutral-600">
                      {isChecking
                        ? "Verifying road distance..."
                        : quote
                          ? quote.message
                          : "Set your location to see delivery eligibility & exact fee."}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={openModal}
                  className="shrink-0 font-semibold text-brand-600 hover:text-brand-700 hover:underline"
                >
                  {location || fulfillmentType === "PICKUP" ? "Change" : "Select"}
                </button>
              </div>
            </div>

            <dl className="space-y-4 text-sm text-neutral-600">
              <div className="flex justify-between">
                <dt>Subtotal</dt>
                <dd className="font-medium text-neutral-900">₹{subtotal.toFixed(2)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>
                  Delivery Charge
                  {quote?.fulfillmentType === "DELIVERY" && quote.distanceKm !== null
                    ? ` (${quote.distanceKm.toFixed(1)} km)`
                    : ""}
                </dt>
                <dd className="font-medium text-neutral-900">
                  {fulfillmentType === "PICKUP" || quote?.freeDeliveryApplied ? (
                    <span className="font-semibold text-green-600 uppercase">Free</span>
                  ) : quote?.eligible ? (
                    `₹${quote.deliveryCharge.toFixed(2)}`
                  ) : (
                    "Calculated at checkout"
                  )}
                </dd>
              </div>
              {(cartData as any).coupon && (
                <div className="flex justify-between text-green-600">
                  <dt>Discount ({(cartData as any).coupon.code})</dt>
                  <dd className="font-medium">- Applied at checkout</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-neutral-200 pt-4 text-base font-bold text-neutral-900">
                <dt>Total (Estimated)</dt>
                <dd>
                  ₹
                  {(
                    subtotal +
                    (fulfillmentType === "PICKUP"
                      ? 0
                      : quote?.eligible
                        ? quote.deliveryCharge
                        : 0)
                  ).toFixed(2)}
                </dd>
              </div>
            </dl>

            <button
              onClick={() => router.push('/checkout')}
              className="mt-6 w-full rounded-xl bg-brand-600 py-3 text-base font-medium text-white shadow-sm transition-colors hover:bg-brand-700"
            >
              Proceed to Checkout
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}