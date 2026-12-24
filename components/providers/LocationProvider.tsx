"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useStore } from "@/store/useStore";
import type { DeliveryQuote, PublicDeliveryConfig } from "@/lib/delivery";

export interface SelectedLocation {
  label: string;
  formattedAddress: string;
  street?: string;
  city?: string;
  state?: string;
  pincode?: string;
  lat: number;
  lng: number;
  addressId?: string;
  source: "gps" | "search" | "map" | "saved";
}

interface ReverseGeocodeData {
  formattedAddress?: string;
  street?: string;
  city?: string;
  state?: string;
  pincode?: string;
}

interface LocationContextValue {
  config: PublicDeliveryConfig | null;
  location: SelectedLocation | null;
  fulfillmentType: "DELIVERY" | "PICKUP";
  quote: DeliveryQuote | null;
  isChecking: boolean;
  isGpsLoading: boolean;
  gpsError: string | null;
  isModalOpen: boolean;
  openModal: () => void;
  closeModal: () => void;
  setLocation: (loc: SelectedLocation | null, quoteOverride?: DeliveryQuote) => void;
  setFulfillmentType: (mode: "DELIVERY" | "PICKUP") => void;
  clearGpsError: () => void;
  detectGpsLocation: () => Promise<SelectedLocation | null>;
  revalidate: (opts?: {
    loc?: SelectedLocation | null;
    mode?: "DELIVERY" | "PICKUP";
    subtotalOverride?: number;
  }) => Promise<DeliveryQuote | null>;
  refreshConfig: () => Promise<void>;
}

const STORAGE_KEY = "sreedhar_delivery_location_v1";
const MODE_STORAGE_KEY = "sreedhar_fulfillment_mode_v1";

// Module-level dedupe + short TTL cache so /api/delivery/config isn't double-fetched
let cachedConfigData: { data: PublicDeliveryConfig; expiresAt: number } | null = null;
let inflightConfigPromise: Promise<PublicDeliveryConfig | null> | null = null;

async function fetchDeliveryConfigOnce(force = false): Promise<PublicDeliveryConfig | null> {
  const now = Date.now();
  if (!force && cachedConfigData && cachedConfigData.expiresAt > now) {
    return cachedConfigData.data;
  }
  if (!force && inflightConfigPromise) {
    return inflightConfigPromise;
  }
  inflightConfigPromise = fetch(force ? `/api/delivery/config?t=${Date.now()}` : "/api/delivery/config", force ? { cache: "no-store" } : undefined)
    .then((res) => (res.ok ? res.json() : null))
    .then((json) => {
      if (json?.success && json.data) {
        const cfg = json.data as PublicDeliveryConfig;
        cachedConfigData = { data: cfg, expiresAt: Date.now() + 60_000 };
        return cfg;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      inflightConfigPromise = null;
    });
  return inflightConfigPromise;
}

const LocationContext = createContext<LocationContextValue | null>(null);

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const cartData = useStore((s) => s.cartData);
  const [config, setConfig] = useState<PublicDeliveryConfig | null>(null);
  const [location, setLocationState] = useState<SelectedLocation | null>(null);
  const [fulfillmentType, setFulfillmentTypeState] = useState<"DELIVERY" | "PICKUP">("DELIVERY");
  const [quote, setQuote] = useState<DeliveryQuote | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [isGpsLoading, setIsGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const checkSeqRef = useRef(0);
  const skipNextCheckRef = useRef(false);

  const cartSubtotal =
    cartData?.items?.reduce(
      (sum, item) => sum + Number(item.variant?.price || 0) * item.quantity,
      0
    ) ?? 0;

  const refreshConfig = useCallback(async () => {
    try {
      const cfg = await fetchDeliveryConfigOnce(true);
      if (cfg) {
        setConfig(cfg);
        if (!cfg.homeDeliveryEnabled && cfg.storePickupEnabled) {
          setFulfillmentTypeState("PICKUP");
        } else if (!cfg.storePickupEnabled && cfg.homeDeliveryEnabled) {
          setFulfillmentTypeState("DELIVERY");
        }
      }
    } catch (err) {
      console.warn("Failed to load delivery config:", err);
    }
  }, []);

  // Hydrate saved location & fulfillment mode asynchronously after mount
  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      try {
        const rawLoc = localStorage.getItem(STORAGE_KEY);
        if (rawLoc) {
          const parsed = JSON.parse(rawLoc) as SelectedLocation;
          if (typeof parsed?.lat === "number" && typeof parsed?.lng === "number") {
            setLocationState(parsed);
          }
        }
        const rawMode = localStorage.getItem(MODE_STORAGE_KEY);
        if (rawMode === "PICKUP" || rawMode === "DELIVERY") {
          setFulfillmentTypeState(rawMode);
        }
      } catch {
        // Ignore storage errors
      } finally {
        setHydrated(true);
      }
    });
    fetchDeliveryConfigOnce(false).then((cfg) => {
      if (cancelled || !cfg) return;
      setConfig(cfg);
      if (!cfg.homeDeliveryEnabled && cfg.storePickupEnabled) {
        setFulfillmentTypeState("PICKUP");
      } else if (!cfg.storePickupEnabled && cfg.homeDeliveryEnabled) {
        setFulfillmentTypeState("DELIVERY");
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const setLocation = useCallback((loc: SelectedLocation | null, quoteOverride?: DeliveryQuote) => {
    if (quoteOverride !== undefined) {
      skipNextCheckRef.current = true;
      setQuote(quoteOverride);
    }
    setLocationState(loc);
    setGpsError(null);
    try {
      if (loc) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(loc));
        sessionStorage.setItem("user_location", loc.label);
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const setFulfillmentType = useCallback((mode: "DELIVERY" | "PICKUP") => {
    setFulfillmentTypeState(mode);
    try {
      localStorage.setItem(MODE_STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const revalidate = useCallback(
    async (opts?: {
      loc?: SelectedLocation | null;
      mode?: "DELIVERY" | "PICKUP";
      subtotalOverride?: number;
    }): Promise<DeliveryQuote | null> => {
      const targetLoc = opts && "loc" in opts ? opts.loc : location;
      const targetMode = opts?.mode ?? fulfillmentType;
      const subtotal = opts?.subtotalOverride ?? cartSubtotal;

      if (targetMode === "DELIVERY" && !targetLoc) {
        setQuote(null);
        return null;
      }

      const seq = ++checkSeqRef.current;
      setIsChecking(true);
      try {
        const res = await fetch("/api/delivery/check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lat: targetLoc?.lat ?? null,
            lng: targetLoc?.lng ?? null,
            addressId: targetLoc?.addressId,
            subtotal,
            fulfillmentType: targetMode,
          }),
        });
        const json = await res.json();
        if (seq !== checkSeqRef.current) return null;
        if (res.ok && json.success) {
          setQuote(json.data as DeliveryQuote);
          return json.data as DeliveryQuote;
        }
        return null;
      } catch (err) {
        console.warn("Delivery eligibility check failed:", err);
        return null;
      } finally {
        if (seq === checkSeqRef.current) {
          setIsChecking(false);
        }
      }
    },
    [cartSubtotal, fulfillmentType, location]
  );

  // Revalidate whenever location, fulfillment mode, or cart subtotal changes
  useEffect(() => {
    if (!hydrated) return;
    if (skipNextCheckRef.current) {
      skipNextCheckRef.current = false;
      return;
    }
    if (fulfillmentType === "DELIVERY" && !location) return;

    const seq = ++checkSeqRef.current;
    let cancelled = false;

    fetch("/api/delivery/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lat: location?.lat ?? null,
        lng: location?.lng ?? null,
        addressId: location?.addressId,
        subtotal: cartSubtotal,
        fulfillmentType,
      }),
    })
      .then((res) => res.json())
      .then((json) => {
        if (!cancelled && seq === checkSeqRef.current && json.success) {
          setQuote(json.data as DeliveryQuote);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [hydrated, location, fulfillmentType, cartSubtotal]);

  const homeDeliveryEnabled = config?.homeDeliveryEnabled ?? true;

  const detectGpsLocation = useCallback(async (): Promise<SelectedLocation | null> => {
    setGpsError(null);
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsError(
        "Geolocation is not supported by your browser. Please search your village, address, or PIN code."
      );
      return null;
    }

    setIsGpsLoading(true);
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 60000,
        });
      });

      const { latitude, longitude } = position.coords;
      let resolved: ReverseGeocodeData | null = null;
      try {
        const res = await fetch(
          `/api/delivery/reverse-geocode?lat=${latitude}&lng=${longitude}`
        );
        if (res.ok) {
          const json = await res.json();
          if (json.success) resolved = json.data as ReverseGeocodeData;
        }
      } catch {
        // Proceed with coordinate label
      }

      const label =
        resolved?.city ||
        resolved?.pincode ||
        resolved?.street?.split(",")[0] ||
        `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;

      const selected: SelectedLocation = {
        label,
        formattedAddress:
          resolved?.formattedAddress || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
        street: resolved?.street || "",
        city: resolved?.city || "",
        state: resolved?.state || "",
        pincode: resolved?.pincode || "",
        lat: latitude,
        lng: longitude,
        source: "gps",
      };

      setLocation(selected);
      if (homeDeliveryEnabled) {
        setFulfillmentType("DELIVERY");
      }
      return selected;
    } catch (err: unknown) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? Number((err as { code: unknown }).code)
          : undefined;
      if (code === 1) {
        setGpsError(
          "Location permission was denied. Please allow location access in your browser settings or search your address/PIN code manually."
        );
      } else if (code === 2) {
        setGpsError(
          "Unable to detect your location right now. Please search your village, PIN code, or pick a spot on the map."
        );
      } else if (code === 3) {
        setGpsError(
          "Location request timed out. Please try again or search your address manually."
        );
      } else {
        setGpsError("Could not detect your location. Please select your location manually.");
      }
      return null;
    } finally {
      setIsGpsLoading(false);
    }
  }, [homeDeliveryEnabled, setFulfillmentType, setLocation]);

  return (
    <LocationContext.Provider
      value={{
        config,
        location,
        fulfillmentType,
        quote,
        isChecking,
        isGpsLoading,
        gpsError,
        isModalOpen,
        openModal: () => setIsModalOpen(true),
        closeModal: () => setIsModalOpen(false),
        setLocation,
        setFulfillmentType,
        clearGpsError: () => setGpsError(null),
        detectGpsLocation,
        revalidate,
        refreshConfig,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
}

export function useLocation() {
  const ctx = useContext(LocationContext);
  if (!ctx) {
    throw new Error("useLocation must be used within a LocationProvider");
  }
  return ctx;
}
