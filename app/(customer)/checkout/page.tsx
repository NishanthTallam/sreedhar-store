"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  MapPin,
  Store,
  Truck,
} from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { useLocation } from "@/components/providers/LocationProvider";
import type { DeliveryQuote, PublicDeliveryConfig } from "@/lib/delivery";

const AddressMapPicker = dynamic(
  () => import("@/components/maps/AddressMapPicker").then((mod) => mod.AddressMapPicker),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-64 w-full items-center justify-center rounded-lg bg-neutral-100 text-neutral-400 animate-pulse">
        Loading map...
      </div>
    ),
  }
);

export default function CheckoutPage() {
  const router = useRouter();
  const { cartData: cart, isLoading: isCartLoading } = useCart();
  const {
    fulfillmentType: globalMode,
    setFulfillmentType: setGlobalMode,
    setLocation: setGlobalLocation,
    refreshConfig,
  } = useLocation();

  const [profile, setProfile] = useState<any>(null);
  const [addresses, setAddresses] = useState<any[]>([]);
  const [deliveryConfig, setDeliveryConfig] = useState<PublicDeliveryConfig | null>(null);
  const [fulfillmentType, setFulfillmentType] = useState<"DELIVERY" | "PICKUP">("DELIVERY");
  const [selectedAddressId, setSelectedAddressId] = useState<string>("");
  const [deliveryQuote, setDeliveryQuote] = useState<DeliveryQuote | null>(null);
  const [checkingDelivery, setCheckingDelivery] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  const fetchCheckoutData = useCallback(
    async (selectId?: string) => {
      setIsLoading(true);
      try {
        const res = await fetch("/api/checkout/init");
        if (res.ok) {
          const json = await res.json();
          setProfile(json.data.user);
          setAddresses(json.data.addresses || []);
          const cfg: PublicDeliveryConfig | undefined = json.data.deliveryConfig;
          if (cfg) {
            setDeliveryConfig(cfg);
            if (!cfg.homeDeliveryEnabled && cfg.storePickupEnabled) {
              setFulfillmentType("PICKUP");
            } else if (!cfg.storePickupEnabled && cfg.homeDeliveryEnabled) {
              setFulfillmentType("DELIVERY");
            } else {
              setFulfillmentType(globalMode);
            }
          }
          if (selectId) {
            setSelectedAddressId(selectId);
          } else if (json.data.addresses?.length > 0) {
            setSelectedAddressId((prev) => prev || json.data.addresses[0].id);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    },
    [globalMode]
  );

  useEffect(() => {
    fetchCheckoutData();
    refreshConfig();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isCartLoading && (!cart || !cart.items || cart.items.length === 0)) {
      router.push("/cart");
    }
  }, [cart, isCartLoading, router]);

  const subtotal =
    cart?.items?.reduce(
      (acc: number, item: any) => acc + Number(item.variant.price) * item.quantity,
      0
    ) ?? 0;

  // Revalidate delivery eligibility server-side whenever address, mode, or subtotal changes
  useEffect(() => {
    if (isLoading || isCartLoading || !cart) return;

    if (fulfillmentType === "DELIVERY" && !selectedAddressId) {
      setDeliveryQuote(null);
      return;
    }

    let cancelled = false;
    setCheckingDelivery(true);
    setOrderError(null);

    fetch("/api/delivery/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        addressId: fulfillmentType === "DELIVERY" ? selectedAddressId : undefined,
        subtotal,
        fulfillmentType,
      }),
    })
      .then((res) => res.json())
      .then((json) => {
        if (!cancelled && json.success) {
          setDeliveryQuote(json.data as DeliveryQuote);
        }
      })
      .catch((err) => {
        console.error("Delivery check error:", err);
      })
      .finally(() => {
        if (!cancelled) setCheckingDelivery(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedAddressId, fulfillmentType, subtotal, isLoading, isCartLoading, cart]);

  const handleModeChange = (mode: "DELIVERY" | "PICKUP") => {
    setFulfillmentType(mode);
    setGlobalMode(mode);
    setOrderError(null);
  };

  const handleSelectAddress = (addr: any) => {
    setSelectedAddressId(addr.id);
    setOrderError(null);
    if (typeof addr.latitude === "number" && typeof addr.longitude === "number") {
      setGlobalLocation({
        label: addr.city || addr.pincode || addr.type,
        formattedAddress:
          addr.formattedAddress ||
          [addr.houseNo, addr.street, addr.city, addr.state, addr.pincode]
            .filter(Boolean)
            .join(", "),
        street: addr.street,
        city: addr.city,
        state: addr.state,
        pincode: addr.pincode,
        lat: addr.latitude,
        lng: addr.longitude,
        addressId: addr.id,
        source: "saved",
      });
    }
  };

  const handlePlaceOrder = async () => {
    if (fulfillmentType === "DELIVERY" && !selectedAddressId) {
      setOrderError("Please select a delivery address.");
      return;
    }
    if (deliveryQuote && !deliveryQuote.eligible) {
      setOrderError(deliveryQuote.message);
      return;
    }

    setPlacingOrder(true);
    setOrderError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          addressId: fulfillmentType === "DELIVERY" ? selectedAddressId : selectedAddressId || undefined,
          fulfillmentType,
          paymentMethod: "COD",
        }),
      });

      const json = await res.json();
      if (res.ok) {
        alert("Order placed successfully! Check your email for confirmation.");
        router.push(`/account/orders/${json.data.orderId}`);
      } else {
        setOrderError(json.error || "Failed to place order");
        if (json.deliveryQuote) {
          setDeliveryQuote(json.deliveryQuote);
        }
      }
    } catch (err) {
      console.error(err);
      setOrderError("Something went wrong while placing your order.");
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleAddressSelect = async (addressData: any) => {
    setIsSavingAddress(true);
    setOrderError(null);
    try {
      const res = await fetch("/api/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: profile?.name || "Customer",
          mobile: profile?.phone || "0000000000",
          houseNo: "",
          street: addressData.street || addressData.formattedAddress,
          city: addressData.city || "Bukkapatnam",
          state: addressData.state || "Andhra Pradesh",
          pincode: addressData.pincode || "515144",
          formattedAddress: addressData.formattedAddress,
          latitude: addressData.latitude,
          longitude: addressData.longitude,
          type: "HOME",
        }),
      });

      const json = await res.json();
      if (res.ok && json.data?.id) {
        setShowMapPicker(false);
        await fetchCheckoutData(json.data.id);
        setGlobalLocation({
          label: addressData.city || addressData.pincode || "Saved Address",
          formattedAddress: addressData.formattedAddress,
          street: addressData.street,
          city: addressData.city,
          state: addressData.state,
          pincode: addressData.pincode,
          lat: addressData.latitude,
          lng: addressData.longitude,
          addressId: json.data.id,
          source: "map",
        });
      } else {
        setOrderError(json.error || "Failed to save address");
      }
    } catch (error) {
      console.error(error);
      setOrderError("Error saving address");
    } finally {
      setIsSavingAddress(false);
    }
  };

  if (isLoading || isCartLoading || !cart) {
    return <div className="p-16 text-center text-neutral-500">Loading checkout...</div>;
  }

  const homeEnabled = deliveryConfig?.homeDeliveryEnabled ?? true;
  const pickupEnabled = deliveryConfig?.storePickupEnabled ?? true;

  // Use server-verified delivery charge from quote
  const deliveryCharge =
    fulfillmentType === "PICKUP"
      ? 0
      : deliveryQuote?.eligible
        ? deliveryQuote.deliveryCharge
        : 0;

  // Coupon calculation preview (authoritatively recomputed on server during order creation)
  let discount = 0;
  if (cart.coupon) {
    if (cart.coupon.type === "FLAT") {
      discount = Number(cart.coupon.value);
    } else if (cart.coupon.type === "PERCENTAGE") {
      discount = subtotal * (Number(cart.coupon.value) / 100);
      if (cart.coupon.maxDiscount && discount > Number(cart.coupon.maxDiscount)) {
        discount = Number(cart.coupon.maxDiscount);
      }
    }
    discount = Math.min(discount, subtotal);
  }
  const total = Math.max(0, subtotal + deliveryCharge - discount);

  const canPlaceOrder =
    !placingOrder &&
    !checkingDelivery &&
    (fulfillmentType === "PICKUP"
      ? pickupEnabled && (deliveryQuote?.eligible ?? true)
      : homeEnabled && Boolean(selectedAddressId) && Boolean(deliveryQuote?.eligible));

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="mb-6 text-2xl font-bold text-neutral-900 sm:mb-8 sm:text-3xl">
        Checkout
      </h1>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
        <div className="space-y-6 lg:col-span-8">
          {/* Fulfillment Mode Selection */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="mb-4 text-lg font-semibold text-neutral-900 sm:text-xl">
              Delivery Method
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={!homeEnabled}
                onClick={() => handleModeChange("DELIVERY")}
                className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-colors ${
                  fulfillmentType === "DELIVERY" && homeEnabled
                    ? "border-brand-500 bg-brand-50"
                    : "border-neutral-200 hover:border-neutral-300"
                } disabled:cursor-not-allowed disabled:opacity-50`}
              >
                <Truck className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
                <div>
                  <p className="font-semibold text-neutral-900">Home Delivery</p>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    {homeEnabled
                      ? `Within ${deliveryConfig?.maxDeliveryDistanceKm ?? 20} km road distance`
                      : "Currently unavailable"}
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={!pickupEnabled}
                onClick={() => handleModeChange("PICKUP")}
                className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-colors ${
                  fulfillmentType === "PICKUP" && pickupEnabled
                    ? "border-brand-500 bg-brand-50"
                    : "border-neutral-200 hover:border-neutral-300"
                } disabled:cursor-not-allowed disabled:opacity-50`}
              >
                <Store className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
                <div>
                  <p className="font-semibold text-neutral-900">Store Pickup (Free)</p>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    {pickupEnabled
                      ? deliveryConfig?.storeAddress || "Pick up directly from store"
                      : "Currently unavailable"}
                  </p>
                </div>
              </button>
            </div>
          </section>

          {/* Customer Profile Section */}
          {profile && (
            <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-6">
              <h2 className="mb-3 text-lg font-semibold text-neutral-900 sm:text-xl">
                Customer Profile
              </h2>
              <div className="space-y-1 text-sm text-neutral-700">
                <p>
                  <strong>Name:</strong> {profile.name}
                </p>
                <p>
                  <strong>Email:</strong> {profile.email}
                </p>
                <p>
                  <strong>Phone:</strong> {profile.phone || "Not provided"}
                </p>
              </div>
            </section>
          )}

          {/* Address / Pickup Info Section */}
          {fulfillmentType === "PICKUP" ? (
            <section className="rounded-2xl border border-brand-200 bg-brand-50 p-5 shadow-sm sm:p-6">
              <div className="flex items-start gap-3">
                <Store className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
                <div className="space-y-1">
                  <h2 className="text-lg font-semibold text-brand-900">
                    Pickup Location
                  </h2>
                  <p className="text-sm font-medium text-brand-800">
                    {deliveryConfig?.storeName || "Sreedhar Store"}
                  </p>
                  <p className="text-sm text-brand-700">
                    {deliveryConfig?.storeAddress || "Bukkapatnam, Puttaparthi, Andhra Pradesh"}
                  </p>
                  {deliveryConfig && (
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${deliveryConfig.storeLatitude},${deliveryConfig.storeLongitude}&travelmode=driving`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      Get Directions on Google Maps
                    </a>
                  )}
                </div>
              </div>
            </section>
          ) : (
            <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-neutral-900 sm:text-xl">
                  Delivery Address
                </h2>
                <button
                  type="button"
                  onClick={() => setShowMapPicker((v) => !v)}
                  className="text-sm font-semibold text-brand-600 hover:text-brand-700 hover:underline"
                >
                  {showMapPicker ? "Close Map" : "+ Pin New Address"}
                </button>
              </div>

              <div className="space-y-3">
                {addresses.length === 0 ? (
                  <div className="rounded-xl border border-neutral-200 p-6 text-center">
                    <p className="mb-3 text-sm text-neutral-500">
                      No saved address found. Pin your delivery location below or add an address.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowMapPicker(true)}
                      className="inline-flex rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
                    >
                      Pin Location on Map
                    </button>
                  </div>
                ) : (
                  addresses.map((addr) => (
                    <label
                      key={addr.id}
                      className={`flex cursor-pointer gap-3 rounded-xl border p-4 transition-colors ${
                        selectedAddressId === addr.id
                          ? "border-brand-500 bg-brand-50"
                          : "border-neutral-200 hover:border-neutral-300"
                      }`}
                    >
                      <input
                        type="radio"
                        name="address"
                        className="mt-1 h-4 w-4 text-brand-600 focus:ring-brand-500"
                        checked={selectedAddressId === addr.id}
                        onChange={() => handleSelectAddress(addr)}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-neutral-900">
                          {addr.fullName}
                          <span className="ml-2 inline-flex items-center rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-700">
                            {addr.type}
                          </span>
                          {addr.isDefault && (
                            <span className="ml-1.5 inline-flex items-center rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-medium text-brand-800">
                              Default
                            </span>
                          )}
                        </p>
                        <p className="mt-1 text-sm text-neutral-600">
                          {[addr.houseNo, addr.street].filter(Boolean).join(", ")}
                        </p>
                        {addr.landmark && (
                          <p className="text-xs text-neutral-500">Landmark: {addr.landmark}</p>
                        )}
                        <p className="text-sm text-neutral-600">
                          {addr.city}, {addr.state} {addr.pincode}
                        </p>
                        <p className="mt-1 text-xs text-neutral-500">Mobile: {addr.mobile}</p>
                      </div>
                    </label>
                  ))
                )}

                {/* Live Server Eligibility Readout */}
                {selectedAddressId && (
                  <div className="pt-1">
                    {checkingDelivery ? (
                      <div className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-600">
                        <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
                        Verifying road distance and delivery eligibility...
                      </div>
                    ) : deliveryQuote ? (
                      <div
                        className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${
                          deliveryQuote.eligible
                            ? "border-brand-200 bg-brand-50 text-brand-800"
                            : "border-red-200 bg-red-50 text-red-800"
                        }`}
                      >
                        {deliveryQuote.eligible ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                        ) : (
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                        )}
                        <div className="flex-1 space-y-1">
                          <p className="font-medium">{deliveryQuote.message}</p>
                          {deliveryQuote.distanceKm !== null && (
                            <p className="text-xs opacity-80">
                              Verified distance: {deliveryQuote.distanceKm.toFixed(1)} km
                              {deliveryQuote.durationMin
                                ? ` · ~${deliveryQuote.durationMin} min`
                                : ""}
                              {deliveryQuote.routeSource === "HAVERSINE_ESTIMATE"
                                ? " (estimated)"
                                : ""}
                            </p>
                          )}
                          {!deliveryQuote.eligible && pickupEnabled && (
                            <button
                              type="button"
                              onClick={() => handleModeChange("PICKUP")}
                              className="mt-1 inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-300 hover:bg-brand-50"
                            >
                              <Store className="h-3.5 w-3.5" />
                              Switch to Free Store Pickup
                            </button>
                          )}
                        </div>
                      </div>
                    ) : null}
                  </div>
                )}

                {showMapPicker && (
                  <div className="mt-4 border-t border-neutral-100 pt-4">
                    <p className="mb-2 text-sm font-medium text-neutral-900">
                      {isSavingAddress
                        ? "Saving address..."
                        : "Search village/PIN code or drag the pin to your doorstep:"}
                    </p>
                    <AddressMapPicker
                      onAddressSelect={handleAddressSelect}
                      storeLocation={
                        deliveryConfig
                          ? {
                              lat: deliveryConfig.storeLatitude,
                              lng: deliveryConfig.storeLongitude,
                            }
                          : null
                      }
                      radiusKm={deliveryConfig?.maxDeliveryDistanceKm ?? 20}
                    />
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Payment Section */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="mb-4 text-lg font-semibold text-neutral-900 sm:text-xl">
              Payment Method
            </h2>
            <label className="flex cursor-pointer gap-3 rounded-xl border border-brand-500 bg-brand-50 p-4">
              <input
                type="radio"
                name="payment"
                checked
                readOnly
                className="mt-1 h-4 w-4 text-brand-600 focus:ring-brand-500"
              />
              <div>
                <p className="font-medium text-neutral-900">
                  {fulfillmentType === "PICKUP"
                    ? "Pay at Store Pickup"
                    : "Cash on Delivery (COD)"}
                </p>
                <p className="mt-0.5 text-sm text-neutral-500">
                  {fulfillmentType === "PICKUP"
                    ? "Pay when you collect your order."
                    : "Pay at your doorstep."}
                </p>
              </div>
            </label>
          </section>
        </div>

        {/* Order Summary */}
        <div className="lg:col-span-4">
          <div className="sticky top-24 rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="mb-4 text-lg font-semibold text-neutral-900">
              Final Order Summary
            </h2>

            <div className="mb-5 space-y-2.5">
              {cart.items.map((item: any) => (
                <div key={item.id} className="flex justify-between gap-2 text-sm">
                  <span className="text-neutral-600">
                    {item.quantity}x {item.variant.product.name}
                  </span>
                  <span className="shrink-0 font-medium text-neutral-900">
                    ₹{(Number(item.variant.price) * item.quantity).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>

            <dl className="space-y-3 border-t border-neutral-200 pt-4 text-sm text-neutral-600">
              <div className="flex justify-between">
                <dt>Subtotal</dt>
                <dd className="font-medium text-neutral-900">₹{subtotal.toFixed(2)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>
                  {fulfillmentType === "PICKUP"
                    ? "Store Pickup"
                    : deliveryQuote?.distanceKm !== null && deliveryQuote?.distanceKm !== undefined
                      ? `Delivery (${deliveryQuote.distanceKm.toFixed(1)} km)`
                      : "Delivery Charge"}
                </dt>
                <dd className="font-medium text-neutral-900">
                  {checkingDelivery ? (
                    <span className="text-xs text-neutral-400">Checking...</span>
                  ) : fulfillmentType === "PICKUP" || deliveryCharge === 0 ? (
                    <span className="font-semibold text-green-600 uppercase">Free</span>
                  ) : (
                    `₹${deliveryCharge.toFixed(2)}`
                  )}
                </dd>
              </div>
              {cart.coupon && (
                <div className="flex justify-between text-green-600">
                  <dt>Discount ({cart.coupon.code})</dt>
                  <dd className="font-medium">-₹{discount.toFixed(2)}</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-neutral-200 pt-4 text-xl font-bold text-neutral-900">
                <dt>Total</dt>
                <dd>₹{total.toFixed(2)}</dd>
              </div>
            </dl>

            {orderError && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {orderError}
              </div>
            )}

            <button
              onClick={handlePlaceOrder}
              disabled={!canPlaceOrder}
              className="mt-5 w-full rounded-xl bg-brand-600 py-3.5 text-base font-medium text-white shadow-sm transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-neutral-300"
            >
              {placingOrder
                ? "Placing Order..."
                : checkingDelivery
                  ? "Checking Delivery..."
                  : fulfillmentType === "PICKUP"
                    ? "Confirm Store Pickup Order"
                    : "Confirm & Place Order"}
            </button>
            <p className="mt-3 text-center text-xs text-neutral-500">
              Delivery distance &amp; charges are verified server-side before order confirmation.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
