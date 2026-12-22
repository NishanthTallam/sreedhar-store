"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  Loader2,
  MapPin,
  Pencil,
  Store,
  Truck,
} from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { useLocation } from "@/components/providers/LocationProvider";
import {
  buildNavigationUrl,
  calculateDeliveryChargeForDistance,
  isValidCoords,
  type DeliveryQuote,
  type PublicDeliveryConfig,
} from "@/lib/delivery";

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

interface CheckoutAddress {
  id: string;
  fullName: string;
  mobile: string;
  houseNo: string;
  street: string;
  landmark?: string | null;
  city: string;
  state: string;
  pincode: string;
  type: "HOME" | "WORK" | "OTHER";
  latitude: number | null;
  longitude: number | null;
  formattedAddress?: string | null;
  isDefault: boolean;
  verifiedDistanceKm?: number | null;
  verifiedDurationMin?: number | null;
  verifiedEligible?: boolean;
}

interface CachedAddressVerification {
  quote: DeliveryQuote;
  addressSig: string;
  configSig: string;
  lat: number | null;
  lng: number | null;
  verifiedAt: number;
}

interface PersistedCheckoutState {
  selectedAddressId?: string;
  verifications?: Record<string, CachedAddressVerification>;
}

const CHECKOUT_STATE_KEY = "sreedhar_checkout_verification_v1";
const VERIFICATION_TTL_MS = 30 * 60 * 1000; // 30 minutes

function getConfigSignature(config: PublicDeliveryConfig): string {
  return [
    config.storeLatitude.toFixed(5),
    config.storeLongitude.toFixed(5),
    config.maxDeliveryDistanceKm,
    config.homeDeliveryEnabled ? 1 : 0,
    config.storePickupEnabled ? 1 : 0,
    config.deliveryChargeFlat,
    config.baseDeliveryDistanceKm,
    config.extraChargePerKm,
    config.freeDeliveryAbove,
    JSON.stringify(config.deliveryFeeSlabs || []),
  ].join("|");
}

function getAddressSignature(addr: Pick<CheckoutAddress, "latitude" | "longitude" | "street" | "city" | "state" | "pincode">): string {
  const lat = isValidCoords(addr.latitude, addr.longitude) ? addr.latitude.toFixed(5) : "none";
  const lng = isValidCoords(addr.latitude, addr.longitude) ? (addr.longitude as number).toFixed(5) : "none";
  return [
    lat,
    lng,
    (addr.street || "").trim().toLowerCase(),
    (addr.city || "").trim().toLowerCase(),
    (addr.state || "").trim().toLowerCase(),
    (addr.pincode || "").trim().toLowerCase(),
  ].join("|");
}

function readPersistedState(): PersistedCheckoutState {
  if (typeof window === "undefined") return {};
  try {
    const raw = sessionStorage.getItem(CHECKOUT_STATE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as PersistedCheckoutState;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed;
  } catch {
    return {};
  }
}

function writePersistedState(state: PersistedCheckoutState) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(CHECKOUT_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

function applySubtotalToQuote(
  quote: DeliveryQuote,
  subtotal: number,
  config: PublicDeliveryConfig | null
): DeliveryQuote {
  if (!config || quote.fulfillmentType !== "DELIVERY" || !quote.eligible || quote.distanceKm === null) {
    return quote;
  }
  const { charge, freeDeliveryApplied, amountForFreeDelivery } =
    calculateDeliveryChargeForDistance(quote.distanceKm, subtotal, config);
  return {
    ...quote,
    deliveryCharge: charge,
    freeDeliveryApplied,
    amountForFreeDelivery,
    freeDeliveryAbove: config.freeDeliveryAbove,
    message: freeDeliveryApplied
      ? "Free delivery applied."
      : `Delivery charge: ₹${charge.toFixed(0)}.`,
  };
}

export default function CheckoutPage() {
  const router = useRouter();
  const { cartData: cart, isLoading: isCartLoading } = useCart();
  const {
    fulfillmentType: globalMode,
    location: globalLocation,
    quote: globalQuote,
    setFulfillmentType: setGlobalMode,
    setLocation: setGlobalLocation,
    refreshConfig,
  } = useLocation();

  const [profile, setProfile] = useState<{ name: string; email: string; phone?: string | null } | null>(null);
  const [addresses, setAddresses] = useState<CheckoutAddress[]>([]);
  const [deliveryConfig, setDeliveryConfig] = useState<PublicDeliveryConfig | null>(null);
  const [fulfillmentType, setFulfillmentType] = useState<"DELIVERY" | "PICKUP">("DELIVERY");
  const [selectedAddressId, setSelectedAddressId] = useState<string>("");
  const [deliveryQuote, setDeliveryQuote] = useState<DeliveryQuote | null>(null);
  const [checkingDelivery, setCheckingDelivery] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [editingAddress, setEditingAddress] = useState<CheckoutAddress | null>(null);
  const [editForm, setEditForm] = useState({
    fullName: "",
    mobile: "",
    houseNo: "",
    street: "",
    landmark: "",
    city: "",
    state: "",
    pincode: "",
    type: "HOME" as "HOME" | "WORK" | "OTHER",
    latitude: null as number | null,
    longitude: null as number | null,
    formattedAddress: "",
  });
  const [showEditMap, setShowEditMap] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);

  const verificationsRef = useRef<Record<string, CachedAddressVerification>>({});
  const checkSeqRef = useRef(0);
  const deliveryConfigRef = useRef<PublicDeliveryConfig | null>(null);
  const subtotalRef = useRef(0);

  const subtotal = useMemo(
    () =>
      cart?.items?.reduce(
        (acc: number, item: { variant: { price: string | number }; quantity: number }) =>
          acc + Number(item.variant.price) * item.quantity,
        0
      ) ?? 0,
    [cart]
  );

  useEffect(() => {
    deliveryConfigRef.current = deliveryConfig;
  }, [deliveryConfig]);

  useEffect(() => {
    subtotalRef.current = subtotal;
  }, [subtotal]);

  const persistCheckoutState = useCallback((nextSelectedId?: string) => {
    writePersistedState({
      selectedAddressId: nextSelectedId ?? selectedAddressId,
      verifications: verificationsRef.current,
    });
  }, [selectedAddressId]);

  const saveVerification = useCallback(
    (
      addr: CheckoutAddress,
      quote: DeliveryQuote,
      config: PublicDeliveryConfig | null,
      resolvedCoords?: { lat: number; lng: number; formattedAddress?: string | null } | null
    ) => {
      if (!config) return;
      const lat = resolvedCoords ? resolvedCoords.lat : isValidCoords(addr.latitude, addr.longitude) ? addr.latitude : null;
      const lng = resolvedCoords ? resolvedCoords.lng : isValidCoords(addr.latitude, addr.longitude) ? (addr.longitude as number) : null;
      const updatedAddr: CheckoutAddress = {
        ...addr,
        latitude: lat,
        longitude: lng,
        formattedAddress: resolvedCoords?.formattedAddress ?? addr.formattedAddress,
        verifiedDistanceKm: quote.distanceKm,
        verifiedDurationMin: quote.durationMin,
        verifiedEligible: quote.eligible,
      };
      verificationsRef.current[addr.id] = {
        quote,
        addressSig: getAddressSignature(updatedAddr),
        configSig: getConfigSignature(config),
        lat,
        lng,
        verifiedAt: Date.now(),
      };
      writePersistedState({
        selectedAddressId: addr.id,
        verifications: verificationsRef.current,
      });
    },
    []
  );

  const getCachedVerification = useCallback(
    (addr: CheckoutAddress, config: PublicDeliveryConfig | null): CachedAddressVerification | null => {
      if (!config) return null;
      const entry = verificationsRef.current[addr.id];
      if (!entry) return null;
      if (Date.now() - entry.verifiedAt > VERIFICATION_TTL_MS) return null;
      if (entry.configSig !== getConfigSignature(config)) return null;
      if (entry.addressSig !== getAddressSignature(addr)) return null;
      return entry;
    },
    []
  );

  const attachVerifiedMeta = useCallback(
    (list: CheckoutAddress[], config: PublicDeliveryConfig | null): CheckoutAddress[] => {
      if (!config) return list;
      return list.map((addr) => {
        const entry = getCachedVerification(addr, config);
        if (!entry) return addr;
        return {
          ...addr,
          latitude: entry.lat ?? addr.latitude,
          longitude: entry.lng ?? addr.longitude,
          verifiedDistanceKm: entry.quote.distanceKm,
          verifiedDurationMin: entry.quote.durationMin,
          verifiedEligible: entry.quote.eligible,
        };
      });
    },
    [getCachedVerification]
  );

  const verifyAddressWithServer = useCallback(
    async (
      addr: CheckoutAddress,
      config: PublicDeliveryConfig | null,
      options?: { silent?: boolean; force?: boolean }
    ) => {
      const targetConfig = config ?? deliveryConfigRef.current;
      const currentSubtotal = subtotalRef.current;

      // Check cache first unless forced
      if (!options?.force && targetConfig) {
        const cached = getCachedVerification(addr, targetConfig);
        if (cached) {
          const adjustedQuote = applySubtotalToQuote(cached.quote, currentSubtotal, targetConfig);
          setDeliveryQuote(adjustedQuote);
          setCheckingDelivery(false);
          if (isValidCoords(cached.lat, cached.lng)) {
            setGlobalLocation(
              {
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
                lat: cached.lat,
                lng: cached.lng as number,
                addressId: addr.id,
                source: "saved",
              },
              adjustedQuote
            );
          }
          return adjustedQuote;
        }
      }

      const seq = ++checkSeqRef.current;
      if (!options?.silent) {
        setCheckingDelivery(true);
      }

      try {
        const res = await fetch("/api/delivery/check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            addressId: addr.id,
            subtotal: currentSubtotal,
            fulfillmentType: "DELIVERY",
          }),
        });
        const json = await res.json();
        if (seq !== checkSeqRef.current) return null;

        if (res.ok && json.success && json.data) {
          const quote = json.data as DeliveryQuote;
          const resolvedCoords = json.resolvedCoords as
            | { lat: number; lng: number; formattedAddress?: string | null }
            | undefined;

          if (resolvedCoords && isValidCoords(resolvedCoords.lat, resolvedCoords.lng)) {
            setAddresses((prev) =>
              prev.map((item) =>
                item.id === addr.id
                  ? {
                      ...item,
                      latitude: resolvedCoords.lat,
                      longitude: resolvedCoords.lng,
                      formattedAddress:
                        resolvedCoords.formattedAddress ?? item.formattedAddress,
                      verifiedDistanceKm: quote.distanceKm,
                      verifiedDurationMin: quote.durationMin,
                      verifiedEligible: quote.eligible,
                    }
                  : item
              )
            );
          } else {
            setAddresses((prev) =>
              prev.map((item) =>
                item.id === addr.id
                  ? {
                      ...item,
                      verifiedDistanceKm: quote.distanceKm,
                      verifiedDurationMin: quote.durationMin,
                      verifiedEligible: quote.eligible,
                    }
                  : item
              )
            );
          }

          if (targetConfig) {
            saveVerification(addr, quote, targetConfig, resolvedCoords);
          }

          setDeliveryQuote(quote);

          const finalLat = resolvedCoords?.lat ?? addr.latitude;
          const finalLng = resolvedCoords?.lng ?? addr.longitude;
          if (isValidCoords(finalLat, finalLng)) {
            setGlobalLocation(
              {
                label: addr.city || addr.pincode || addr.type,
                formattedAddress:
                  resolvedCoords?.formattedAddress ||
                  addr.formattedAddress ||
                  [addr.houseNo, addr.street, addr.city, addr.state, addr.pincode]
                    .filter(Boolean)
                    .join(", "),
                street: addr.street,
                city: addr.city,
                state: addr.state,
                pincode: addr.pincode,
                lat: finalLat,
                lng: finalLng as number,
                addressId: addr.id,
                source: "saved",
              },
              quote
            );
          }

          return quote;
        }
        return null;
      } catch (err) {
        console.error("Delivery check error:", err);
        return null;
      } finally {
        if (seq === checkSeqRef.current) {
          setCheckingDelivery(false);
        }
      }
    },
    [getCachedVerification, saveVerification, setGlobalLocation]
  );

  const fetchCheckoutData = useCallback(
    async (selectId?: string, opts?: { silent?: boolean }) => {
      if (!opts?.silent) {
        setIsLoading(true);
      }
      try {
        const persisted = readPersistedState();
        if (persisted.verifications) {
          verificationsRef.current = { ...persisted.verifications, ...verificationsRef.current };
        }
        const preferredId = selectId || persisted.selectedAddressId || "";
        const initUrl = preferredId
          ? `/api/checkout/init?addressId=${encodeURIComponent(preferredId)}`
          : "/api/checkout/init";

        const res = await fetch(initUrl);
        if (!res.ok) return;

        const json = await res.json();
        const data = json.data as {
          user: { name: string; email: string; phone?: string | null } | null;
          addresses: CheckoutAddress[];
          deliveryConfig: PublicDeliveryConfig;
          initialAddressId: string | null;
          initialDeliveryQuote: DeliveryQuote | null;
          cartSubtotal?: number;
        };

        setProfile(data.user);
        const cfg = data.deliveryConfig;
        setDeliveryConfig(cfg);
        deliveryConfigRef.current = cfg;

        let resolvedMode: "DELIVERY" | "PICKUP" = globalMode;
        if (!cfg.homeDeliveryEnabled && cfg.storePickupEnabled) {
          resolvedMode = "PICKUP";
        } else if (!cfg.storePickupEnabled && cfg.homeDeliveryEnabled) {
          resolvedMode = "DELIVERY";
        }
        setFulfillmentType(resolvedMode);

        const rawList = data.addresses || [];
        const hydratedList = attachVerifiedMeta(rawList, cfg);
        setAddresses(hydratedList);

        const nextSelectedId =
          (selectId && hydratedList.some((a) => a.id === selectId) ? selectId : undefined) ||
          (data.initialAddressId && hydratedList.some((a) => a.id === data.initialAddressId)
            ? data.initialAddressId
            : undefined) ||
          hydratedList[0]?.id ||
          "";

        setSelectedAddressId(nextSelectedId);

        const activeAddr = hydratedList.find((a) => a.id === nextSelectedId);

        // Hydrate server-verified initial quote if available and store in cache
        if (activeAddr && resolvedMode === "DELIVERY") {
          const effectiveSubtotal = subtotalRef.current || data.cartSubtotal || 0;
          if (data.initialDeliveryQuote && data.initialAddressId === activeAddr.id) {
            const adjusted = applySubtotalToQuote(
              data.initialDeliveryQuote,
              effectiveSubtotal,
              cfg
            );
            saveVerification(activeAddr, adjusted, cfg);
            setDeliveryQuote(adjusted);
            setAddresses((prev) =>
              prev.map((a) =>
                a.id === activeAddr.id
                  ? {
                      ...a,
                      verifiedDistanceKm: adjusted.distanceKm,
                      verifiedDurationMin: adjusted.durationMin,
                      verifiedEligible: adjusted.eligible,
                    }
                  : a
              )
            );
            if (isValidCoords(activeAddr.latitude, activeAddr.longitude)) {
              setGlobalLocation(
                {
                  label: activeAddr.city || activeAddr.pincode || activeAddr.type,
                  formattedAddress:
                    activeAddr.formattedAddress ||
                    [
                      activeAddr.houseNo,
                      activeAddr.street,
                      activeAddr.city,
                      activeAddr.state,
                      activeAddr.pincode,
                    ]
                      .filter(Boolean)
                      .join(", "),
                  street: activeAddr.street,
                  city: activeAddr.city,
                  state: activeAddr.state,
                  pincode: activeAddr.pincode,
                  lat: activeAddr.latitude,
                  lng: activeAddr.longitude as number,
                  addressId: activeAddr.id,
                  source: "saved",
                },
                adjusted
              );
            }
          } else {
            // Reuse cached verification or global verified quote if it matches this address
            const cached = getCachedVerification(activeAddr, cfg);
            if (cached) {
              setDeliveryQuote(applySubtotalToQuote(cached.quote, effectiveSubtotal, cfg));
            } else if (
              globalQuote &&
              globalLocation?.addressId === activeAddr.id &&
              isValidCoords(activeAddr.latitude, activeAddr.longitude) &&
              Math.abs(globalLocation.lat - activeAddr.latitude) < 0.0001 &&
              Math.abs(globalLocation.lng - (activeAddr.longitude as number)) < 0.0001
            ) {
              const adjusted = applySubtotalToQuote(globalQuote, effectiveSubtotal, cfg);
              saveVerification(activeAddr, adjusted, cfg);
              setDeliveryQuote(adjusted);
            } else {
              // Auto-verify saved address (resolving coordinates server-side if needed)
              void verifyAddressWithServer(activeAddr, cfg);
            }
          }
        } else if (resolvedMode === "PICKUP") {
          setDeliveryQuote({
            eligible: cfg.storePickupEnabled,
            fulfillmentType: "PICKUP",
            homeDeliveryEnabled: cfg.homeDeliveryEnabled,
            storePickupEnabled: cfg.storePickupEnabled,
            distanceKm: 0,
            durationMin: null,
            maxDistanceKm: cfg.maxDeliveryDistanceKm,
            deliveryCharge: 0,
            freeDeliveryApplied: true,
            freeDeliveryAbove: cfg.freeDeliveryAbove,
            amountForFreeDelivery: 0,
            routeSource: "PICKUP",
            message: cfg.storePickupEnabled
              ? `Free store pickup available at ${cfg.storeAddress}.`
              : "Store pickup is currently disabled.",
            storeLocation: {
              name: cfg.storeName,
              address: cfg.storeAddress,
              lat: cfg.storeLatitude,
              lng: cfg.storeLongitude,
            },
          });
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (!opts?.silent) {
          setIsLoading(false);
        }
      }
    },
    [
      attachVerifiedMeta,
      getCachedVerification,
      globalLocation,
      globalMode,
      globalQuote,
      saveVerification,
      setGlobalLocation,
      verifyAddressWithServer,
    ]
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      void fetchCheckoutData();
      void refreshConfig();
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isCartLoading && (!cart || !cart.items || cart.items.length === 0)) {
      router.push("/cart");
    }
  }, [cart, isCartLoading, router]);

  // Derive subtotal-adjusted quote without triggering extra effect renders
  const effectiveDeliveryQuote = useMemo(() => {
    if (!deliveryQuote || !deliveryConfig || fulfillmentType !== "DELIVERY") {
      return deliveryQuote;
    }
    return applySubtotalToQuote(deliveryQuote, subtotal, deliveryConfig);
  }, [deliveryQuote, deliveryConfig, fulfillmentType, subtotal]);

  const handleModeChange = (mode: "DELIVERY" | "PICKUP") => {
    setFulfillmentType(mode);
    setGlobalMode(mode);
    setOrderError(null);

    if (mode === "PICKUP") {
      if (deliveryConfig) {
        setDeliveryQuote({
          eligible: deliveryConfig.storePickupEnabled,
          fulfillmentType: "PICKUP",
          homeDeliveryEnabled: deliveryConfig.homeDeliveryEnabled,
          storePickupEnabled: deliveryConfig.storePickupEnabled,
          distanceKm: 0,
          durationMin: null,
          maxDistanceKm: deliveryConfig.maxDeliveryDistanceKm,
          deliveryCharge: 0,
          freeDeliveryApplied: true,
          freeDeliveryAbove: deliveryConfig.freeDeliveryAbove,
          amountForFreeDelivery: 0,
          routeSource: "PICKUP",
          message: deliveryConfig.storePickupEnabled
            ? `Free store pickup available at ${deliveryConfig.storeAddress}.`
            : "Store pickup is currently disabled.",
          storeLocation: {
            name: deliveryConfig.storeName,
            address: deliveryConfig.storeAddress,
            lat: deliveryConfig.storeLatitude,
            lng: deliveryConfig.storeLongitude,
          },
        });
      }
      return;
    }

    // Switching back to DELIVERY: restore cached verification for selected address immediately
    const addr = addresses.find((a) => a.id === selectedAddressId);
    if (addr) {
      const cached = getCachedVerification(addr, deliveryConfig);
      if (cached) {
        setDeliveryQuote(applySubtotalToQuote(cached.quote, subtotal, deliveryConfig));
      } else {
        setDeliveryQuote(null);
        void verifyAddressWithServer(addr, deliveryConfig);
      }
    } else {
      setDeliveryQuote(null);
    }
  };

  const handleSelectAddress = (addr: CheckoutAddress) => {
    setSelectedAddressId(addr.id);
    setOrderError(null);
    persistCheckoutState(addr.id);

    if (fulfillmentType !== "DELIVERY") return;

    // Immediately reuse cached verification for this address if still valid
    const cached = getCachedVerification(addr, deliveryConfig);
    if (cached) {
      const adjusted = applySubtotalToQuote(cached.quote, subtotal, deliveryConfig);
      setDeliveryQuote(adjusted);
      setCheckingDelivery(false);
      if (isValidCoords(cached.lat, cached.lng)) {
        setGlobalLocation(
          {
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
            lat: cached.lat,
            lng: cached.lng as number,
            addressId: addr.id,
            source: "saved",
          },
          adjusted
        );
      }
      return;
    }

    // Otherwise auto-verify with server (no map warning unless server says coords missing/invalid)
    setDeliveryQuote(null);
    void verifyAddressWithServer(addr, deliveryConfig);
  };

  const handlePlaceOrder = async () => {
    if (fulfillmentType === "DELIVERY" && !selectedAddressId) {
      setOrderError("Please select a delivery address.");
      return;
    }
    if (effectiveDeliveryQuote && !effectiveDeliveryQuote.eligible) {
      setOrderError(effectiveDeliveryQuote.message);
      return;
    }

    setPlacingOrder(true);
    setOrderError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          addressId:
            fulfillmentType === "DELIVERY" ? selectedAddressId : selectedAddressId || undefined,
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
          const rejectedQuote = json.deliveryQuote as DeliveryQuote;
          setDeliveryQuote(rejectedQuote);
          const activeAddr = addresses.find((a) => a.id === selectedAddressId);
          if (activeAddr && deliveryConfig) {
            saveVerification(activeAddr, rejectedQuote, deliveryConfig);
          }
        }
      }
    } catch (err) {
      console.error(err);
      setOrderError("Something went wrong while placing your order.");
    } finally {
      setPlacingOrder(false);
    }
  };

  const startEditAddress = (addr: CheckoutAddress, openMap = false) => {
    setEditingAddress(addr);
    setEditForm({
      fullName: addr.fullName || "",
      mobile: addr.mobile || "",
      houseNo: addr.houseNo || "",
      street: addr.street || "",
      landmark: addr.landmark || "",
      city: addr.city || "",
      state: addr.state || "",
      pincode: addr.pincode || "",
      type: addr.type || "HOME",
      latitude: isValidCoords(addr.latitude, addr.longitude) ? addr.latitude : null,
      longitude: isValidCoords(addr.latitude, addr.longitude) ? (addr.longitude as number) : null,
      formattedAddress: addr.formattedAddress || "",
    });
    setShowEditMap(openMap);
    setShowMapPicker(false);
    setOrderError(null);
  };

  const cancelEditAddress = () => {
    setEditingAddress(null);
    setShowEditMap(false);
  };

  const handleSaveEditedAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAddress) return;
    setIsSavingAddress(true);
    setOrderError(null);
    try {
      const prevAddr = editingAddress;
      const res = await fetch(`/api/addresses/${editingAddress.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: editForm.fullName,
          mobile: editForm.mobile,
          houseNo: editForm.houseNo,
          street: editForm.street,
          landmark: editForm.landmark || null,
          city: editForm.city,
          state: editForm.state,
          pincode: editForm.pincode,
          type: editForm.type,
          latitude: editForm.latitude,
          longitude: editForm.longitude,
          formattedAddress: editForm.formattedAddress || null,
        }),
      });
      const json = await res.json();
      if (res.ok && json.data) {
        const updatedAddr = json.data as CheckoutAddress;
        const locationChanged =
          getAddressSignature(prevAddr) !== getAddressSignature(updatedAddr);

        setEditingAddress(null);
        setShowEditMap(false);
        setSelectedAddressId(updatedAddr.id);
        setAddresses((prev) =>
          prev.map((a) =>
            a.id === updatedAddr.id
              ? locationChanged
                ? updatedAddr
                : {
                    ...updatedAddr,
                    verifiedDistanceKm: a.verifiedDistanceKm,
                    verifiedDurationMin: a.verifiedDurationMin,
                    verifiedEligible: a.verifiedEligible,
                  }
              : a
          )
        );

        if (locationChanged) {
          delete verificationsRef.current[updatedAddr.id];
          writePersistedState({
            selectedAddressId: updatedAddr.id,
            verifications: verificationsRef.current,
          });
          setDeliveryQuote(null);
          await verifyAddressWithServer(updatedAddr, deliveryConfig, { force: true });
        } else {
          persistCheckoutState(updatedAddr.id);
        }
      } else {
        setOrderError(json.error || "Failed to update address");
      }
    } catch (err) {
      console.error(err);
      setOrderError("Error updating address");
    } finally {
      setIsSavingAddress(false);
    }
  };

  const handleAddressSelect = async (addressData: {
    street?: string;
    formattedAddress: string;
    city?: string;
    state?: string;
    pincode?: string;
    latitude: number;
    longitude: number;
  }) => {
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
        const newAddr = json.data as CheckoutAddress;
        setShowMapPicker(false);
        setAddresses((prev) => [newAddr, ...prev.filter((a) => a.id !== newAddr.id)]);
        setSelectedAddressId(newAddr.id);
        persistCheckoutState(newAddr.id);
        setDeliveryQuote(null);
        await verifyAddressWithServer(newAddr, deliveryConfig, { force: true });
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
  const selectedAddress = addresses.find((a) => a.id === selectedAddressId) ?? null;

  // Use server-verified delivery charge from quote (adjusted immediately for subtotal changes)
  const deliveryCharge =
    fulfillmentType === "PICKUP"
      ? 0
      : effectiveDeliveryQuote?.eligible
        ? effectiveDeliveryQuote.deliveryCharge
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
      ? pickupEnabled && (effectiveDeliveryQuote?.eligible ?? true)
      : homeEnabled && Boolean(selectedAddressId) && Boolean(effectiveDeliveryQuote?.eligible));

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
                      href={buildNavigationUrl(
                        deliveryConfig.storeLatitude,
                        deliveryConfig.storeLongitude
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      View Store Location on Map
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
                  addresses.map((addr) => {
                    const isEditing = editingAddress?.id === addr.id;
                    if (isEditing) {
                      return (
                        <form
                          key={addr.id}
                          onSubmit={handleSaveEditedAddress}
                          className="space-y-3 rounded-xl border-2 border-brand-500 bg-brand-50/30 p-4"
                        >
                          <div className="flex items-center justify-between">
                            <h3 className="text-sm font-semibold text-neutral-900">
                              Edit Delivery Address
                            </h3>
                            <button
                              type="button"
                              onClick={cancelEditAddress}
                              className="text-xs font-medium text-neutral-500 hover:text-neutral-800"
                            >
                              Cancel
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs">
                            <span className="text-neutral-600">
                              {editForm.latitude !== null && editForm.longitude !== null
                                ? `Location pin: ${editForm.latitude.toFixed(4)}, ${editForm.longitude.toFixed(4)}`
                                : "No map pin set yet"}
                            </span>
                            <button
                              type="button"
                              onClick={() => setShowEditMap((v) => !v)}
                              className="font-semibold text-brand-600 hover:underline"
                            >
                              {showEditMap ? "Hide Map" : "Change Location on Map"}
                            </button>
                          </div>

                          {showEditMap && (
                            <AddressMapPicker
                              confirmLabel="Use This Location"
                              initialPosition={
                                editForm.latitude !== null && editForm.longitude !== null
                                  ? { lat: editForm.latitude, lng: editForm.longitude }
                                  : undefined
                              }
                              storeLocation={
                                deliveryConfig
                                  ? {
                                      lat: deliveryConfig.storeLatitude,
                                      lng: deliveryConfig.storeLongitude,
                                    }
                                  : null
                              }
                              radiusKm={deliveryConfig?.maxDeliveryDistanceKm ?? 20}
                              onAddressSelect={(picked) => {
                                setEditForm((prev) => ({
                                  ...prev,
                                  latitude: picked.latitude,
                                  longitude: picked.longitude,
                                  formattedAddress: picked.formattedAddress,
                                  street: picked.street || prev.street,
                                  city: picked.city || prev.city,
                                  state: picked.state || prev.state,
                                  pincode: picked.pincode || prev.pincode,
                                }));
                                setShowEditMap(false);
                              }}
                            />
                          )}

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <input
                              required
                              value={editForm.fullName}
                              onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                              placeholder="Full Name"
                              className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                            />
                            <input
                              required
                              value={editForm.mobile}
                              onChange={(e) => setEditForm({ ...editForm, mobile: e.target.value })}
                              placeholder="Mobile Number"
                              className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                            />
                            <input
                              value={editForm.houseNo}
                              onChange={(e) => setEditForm({ ...editForm, houseNo: e.target.value })}
                              placeholder="House / Flat No."
                              className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                            />
                            <input
                              required
                              value={editForm.street}
                              onChange={(e) => setEditForm({ ...editForm, street: e.target.value })}
                              placeholder="Street / Area"
                              className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                            />
                            <input
                              value={editForm.landmark}
                              onChange={(e) => setEditForm({ ...editForm, landmark: e.target.value })}
                              placeholder="Landmark (Optional)"
                              className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                            />
                            <input
                              required
                              value={editForm.pincode}
                              onChange={(e) => setEditForm({ ...editForm, pincode: e.target.value })}
                              placeholder="PIN Code"
                              maxLength={6}
                              className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                            />
                            <input
                              required
                              value={editForm.city}
                              onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                              placeholder="City / Village"
                              className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                            />
                            <input
                              required
                              value={editForm.state}
                              onChange={(e) => setEditForm({ ...editForm, state: e.target.value })}
                              placeholder="State"
                              className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                            />
                            <select
                              value={editForm.type}
                              onChange={(e) =>
                                setEditForm({
                                  ...editForm,
                                  type: e.target.value as "HOME" | "WORK" | "OTHER",
                                })
                              }
                              className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500 sm:col-span-2"
                            >
                              <option value="HOME">Home</option>
                              <option value="WORK">Work</option>
                              <option value="OTHER">Other</option>
                            </select>
                          </div>

                          <div className="flex justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={cancelEditAddress}
                              className="rounded-lg border border-neutral-300 bg-white px-4 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
                            >
                              Cancel
                            </button>
                            <button
                              type="submit"
                              disabled={isSavingAddress}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                            >
                              {isSavingAddress && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                              {isSavingAddress ? "Saving..." : "Save Changes"}
                            </button>
                          </div>
                        </form>
                      );
                    }

                    return (
                      <div
                        key={addr.id}
                        className={`flex items-start justify-between gap-3 rounded-xl border p-4 transition-colors ${
                          selectedAddressId === addr.id
                            ? "border-brand-500 bg-brand-50"
                            : "border-neutral-200 hover:border-neutral-300"
                        }`}
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer gap-3">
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
                                <span className="ml-1.5 inline-flex items-center rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-medium text-brand-700">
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

                        <button
                          type="button"
                          onClick={() => startEditAddress(addr)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-brand-600 transition-colors hover:border-brand-300 hover:bg-brand-50"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                      </div>
                    );
                  })
                )}

                {/* Show alert only when verifying or delivery is genuinely unavailable / missing coords */}
                {selectedAddressId && (checkingDelivery || (effectiveDeliveryQuote && !effectiveDeliveryQuote.eligible)) && (
                  <div className="pt-1">
                    {checkingDelivery ? (
                      <div className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-600">
                        <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
                        Verifying road distance and delivery eligibility...
                      </div>
                    ) : effectiveDeliveryQuote && !effectiveDeliveryQuote.eligible ? (
                      <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                        <div className="flex-1 space-y-1">
                          <p className="font-medium">{effectiveDeliveryQuote.message}</p>
                          {effectiveDeliveryQuote.distanceKm !== null && (
                            <p className="text-xs opacity-80">
                              Distance: {effectiveDeliveryQuote.distanceKm.toFixed(1)} km
                              {effectiveDeliveryQuote.durationMin
                                ? ` · ~${effectiveDeliveryQuote.durationMin} min`
                                : ""}
                              {effectiveDeliveryQuote.routeSource === "HAVERSINE_ESTIMATE"
                                ? " (estimated)"
                                : ""}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-2 pt-1">
                            {effectiveDeliveryQuote.errorCode === "MISSING_COORDINATES" && selectedAddress && (
                              <button
                                type="button"
                                onClick={() => startEditAddress(selectedAddress, true)}
                                className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-300 hover:bg-brand-50"
                              >
                                <MapPin className="h-3.5 w-3.5" />
                                Pin Location on Map
                              </button>
                            )}
                            {pickupEnabled && (
                              <button
                                type="button"
                                onClick={() => handleModeChange("PICKUP")}
                                className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-300 hover:bg-brand-50"
                              >
                                <Store className="h-3.5 w-3.5" />
                                Switch to Free Store Pickup
                              </button>
                            )}
                          </div>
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
              {cart.items.map(
                (item: {
                  id: string;
                  quantity: number;
                  variant: { price: string | number; product: { name: string } };
                }) => (
                  <div key={item.id} className="flex justify-between gap-2 text-sm">
                    <span className="text-neutral-600">
                      {item.quantity}x {item.variant.product.name}
                    </span>
                    <span className="shrink-0 font-medium text-neutral-900">
                      ₹{(Number(item.variant.price) * item.quantity).toFixed(2)}
                    </span>
                  </div>
                )
              )}
            </div>

            <dl className="space-y-3 border-t border-neutral-200 pt-4 text-sm text-neutral-600">
              <div className="flex justify-between">
                <dt>Subtotal</dt>
                <dd className="font-medium text-neutral-900">₹{subtotal.toFixed(2)}</dd>
              </div>
              <div className="flex justify-between">
                <dt>
                  {fulfillmentType === "PICKUP" ? "Store Pickup" : "Delivery Charge"}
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
