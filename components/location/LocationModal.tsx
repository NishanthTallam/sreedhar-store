"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  MapPin,
  Navigation,
  Search,
  Loader2,
  X,
  CheckCircle2,
  AlertTriangle,
  Store,
  Truck,
  Home,
} from "lucide-react";
import { useLocation } from "@/components/providers/LocationProvider";
import { useSession } from "@/lib/auth-client";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { DEFAULT_STORE_COORDS } from "@/lib/delivery";

interface PlaceResult {
  placeId: string;
  formattedAddress: string;
  street?: string;
  city?: string;
  state?: string;
  pincode?: string;
  lat: number;
  lng: number;
}

interface SavedAddressItem {
  id: string;
  fullName: string;
  type: string;
  houseNo?: string;
  street: string;
  city: string;
  state: string;
  pincode: string;
  latitude?: number | null;
  longitude?: number | null;
  formattedAddress?: string | null;
}

const LocationMap = dynamic(
  () => import("@/components/maps/LocationMap").then((m) => m.LocationMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-56 w-full items-center justify-center rounded-lg bg-neutral-100 text-sm text-neutral-400 animate-pulse">
        Loading map...
      </div>
    ),
  }
);

export function LocationModal() {
  const {
    isModalOpen,
    closeModal,
    config,
    location,
    fulfillmentType,
    quote,
    isChecking,
    isGpsLoading,
    gpsError,
    clearGpsError,
    setLocation,
    setFulfillmentType,
    detectGpsLocation,
  } = useLocation();
  const { data: session } = useSession();

  const [tab, setTab] = useState<"search" | "map" | "saved">("search");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<PlaceResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddressItem[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [mapPin, setMapPin] = useState<{ lat: number; lng: number }>(DEFAULT_STORE_COORDS);
  const [resolvingPin, setResolvingPin] = useState(false);

  const storeCoords = config
    ? { lat: config.storeLatitude, lng: config.storeLongitude }
    : DEFAULT_STORE_COORDS;

  useEffect(() => {
    if (!isModalOpen || !session) return;
    let cancelled = false;
    fetch("/api/addresses")
      .then((res) => res.json())
      .then((json) => {
        if (!cancelled && json.success && Array.isArray(json.data)) {
          setSavedAddresses(json.data as SavedAddressItem[]);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingSaved(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isModalOpen, session]);

  if (!isModalOpen) return null;

  const handleOpenTab = (next: "search" | "map" | "saved") => {
    if (next === "map") {
      setMapPin(location ? { lat: location.lat, lng: location.lng } : storeCoords);
    }
    if (next === "saved" && session && savedAddresses.length === 0) {
      setLoadingSaved(true);
    }
    setSearchError(null);
    setTab(next);
  };

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) return;
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(`/api/delivery/geocode?q=${encodeURIComponent(q)}`);
      const json = await res.json();
      if (res.ok && json.success) {
        setSearchResults((json.data || []) as PlaceResult[]);
        if (!json.data?.length) {
          setSearchError("No results found. Try a village name, landmark, or 6-digit PIN code.");
        }
      } else {
        setSearchError(json.error || "Unable to search right now.");
      }
    } catch {
      setSearchError("Network error while searching. Please try again.");
    } finally {
      setSearching(false);
    }
  };

  const handleSelectPlace = (place: PlaceResult) => {
    const label =
      place.city ||
      place.pincode ||
      place.street?.split(",")[0] ||
      place.formattedAddress?.split(",")[0] ||
      "Selected Location";
    setLocation({
      label,
      formattedAddress: place.formattedAddress,
      street: place.street,
      city: place.city,
      state: place.state,
      pincode: place.pincode,
      lat: Number(place.lat),
      lng: Number(place.lng),
      source: "search",
    });
    if (config?.homeDeliveryEnabled) setFulfillmentType("DELIVERY");
    setMapPin({ lat: Number(place.lat), lng: Number(place.lng) });
    setSearchResults([]);
  };

  const handleConfirmMapPin = async () => {
    setResolvingPin(true);
    try {
      let resolved: Partial<PlaceResult> | null = null;
      const res = await fetch(
        `/api/delivery/reverse-geocode?lat=${mapPin.lat}&lng=${mapPin.lng}`
      );
      if (res.ok) {
        const json = await res.json();
        if (json.success) resolved = json.data as Partial<PlaceResult>;
      }
      const label =
        resolved?.city ||
        resolved?.pincode ||
        resolved?.street?.split(",")[0] ||
        `${mapPin.lat.toFixed(4)}, ${mapPin.lng.toFixed(4)}`;
      setLocation({
        label,
        formattedAddress:
          resolved?.formattedAddress || `${mapPin.lat.toFixed(5)}, ${mapPin.lng.toFixed(5)}`,
        street: resolved?.street || "",
        city: resolved?.city || "",
        state: resolved?.state || "",
        pincode: resolved?.pincode || "",
        lat: mapPin.lat,
        lng: mapPin.lng,
        source: "map",
      });
      if (config?.homeDeliveryEnabled) setFulfillmentType("DELIVERY");
    } finally {
      setResolvingPin(false);
    }
  };

  const handleSelectSavedAddress = async (addr: SavedAddressItem) => {
    if (typeof addr.latitude === "number" && typeof addr.longitude === "number") {
      setLocation({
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
      if (config?.homeDeliveryEnabled) setFulfillmentType("DELIVERY");
      setMapPin({ lat: addr.latitude, lng: addr.longitude });
      return;
    }

    setSearching(true);
    setSearchError(null);
    try {
      const q = [addr.street, addr.city, addr.state, addr.pincode, "India"]
        .filter(Boolean)
        .join(", ");
      const res = await fetch(`/api/delivery/geocode?q=${encodeURIComponent(q)}`);
      const json = await res.json();
      const first = json?.data?.[0] as PlaceResult | undefined;
      if (first) {
        await fetch(`/api/addresses/${addr.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            latitude: first.lat,
            longitude: first.lng,
            formattedAddress: first.formattedAddress,
          }),
        }).catch(() => {});
        setLocation({
          label: addr.city || addr.pincode || addr.type,
          formattedAddress: first.formattedAddress,
          street: addr.street,
          city: addr.city,
          state: addr.state,
          pincode: addr.pincode,
          lat: first.lat,
          lng: first.lng,
          addressId: addr.id,
          source: "saved",
        });
        if (config?.homeDeliveryEnabled) setFulfillmentType("DELIVERY");
      } else {
        setTab("map");
        setSearchError("Could not locate this address automatically. Please pin it on the map.");
      }
    } finally {
      setSearching(false);
    }
  };

  const homeEnabled = config?.homeDeliveryEnabled ?? true;
  const pickupEnabled = config?.storePickupEnabled ?? true;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-modal-title"
      onClick={closeModal}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-4">
          <div>
            <h2 id="location-modal-title" className="text-lg font-bold text-neutral-900">
              Choose Delivery Location
            </h2>
            <p className="text-xs text-neutral-500">
              We deliver within {config?.maxDeliveryDistanceKm ?? 20} km road distance from our store
            </p>
          </div>
          <button
            type="button"
            onClick={closeModal}
            className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
            aria-label="Close location modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={!homeEnabled}
              onClick={() => setFulfillmentType("DELIVERY")}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                fulfillmentType === "DELIVERY" && homeEnabled
                  ? "border-brand-500 bg-brand-50 text-brand-700"
                  : "border-neutral-200 text-neutral-600 hover:bg-neutral-50"
              } disabled:cursor-not-allowed disabled:opacity-50`}
            >
              <Truck className="h-4 w-4" />
              Home Delivery
            </button>
            <button
              type="button"
              disabled={!pickupEnabled}
              onClick={() => setFulfillmentType("PICKUP")}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${
                fulfillmentType === "PICKUP" && pickupEnabled
                  ? "border-brand-500 bg-brand-50 text-brand-700"
                  : "border-neutral-200 text-neutral-600 hover:bg-neutral-50"
              } disabled:cursor-not-allowed disabled:opacity-50`}
            >
              <Store className="h-4 w-4" />
              Store Pickup
            </button>
          </div>

          {isChecking && (
            <div className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-sm text-neutral-600">
              <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
              Checking road distance &amp; delivery charges...
            </div>
          )}

          {!isChecking && quote && (
            <div
              className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm ${
                quote.eligible
                  ? "border-brand-200 bg-brand-50 text-brand-800"
                  : "border-red-200 bg-red-50 text-red-800"
              }`}
            >
              {quote.eligible ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-medium">{quote.message}</p>
                {quote.fulfillmentType === "DELIVERY" && quote.distanceKm !== null && (
                  <p className="text-xs opacity-80">
                    Distance: {quote.distanceKm.toFixed(1)} km
                    {quote.durationMin ? ` · ~${quote.durationMin} min drive` : ""}
                    {quote.routeSource === "HAVERSINE_ESTIMATE" ? " (estimated)" : ""}
                    {quote.eligible && quote.freeDeliveryAbove > 0 && !quote.freeDeliveryApplied
                      ? ` · Free delivery on orders ₹${quote.freeDeliveryAbove}+`
                      : ""}
                  </p>
                )}
                {!quote.eligible &&
                  quote.errorCode === "OUT_OF_RANGE" &&
                  quote.storePickupEnabled && (
                    <button
                      type="button"
                      onClick={() => setFulfillmentType("PICKUP")}
                      className="mt-1 inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-brand-700 ring-1 ring-brand-300 hover:bg-brand-50"
                    >
                      <Store className="h-3.5 w-3.5" />
                      Switch to Free Store Pickup
                    </button>
                  )}
              </div>
            </div>
          )}

          {fulfillmentType === "PICKUP" ? (
            <div className="space-y-2 rounded-xl border border-neutral-200 bg-neutral-50 p-4">
              <p className="text-sm font-semibold text-neutral-900">
                {config?.storeName || "Sreedhar Store"}
              </p>
              <p className="text-sm text-neutral-600">
                {config?.storeAddress || "Bukkapatnam, Puttaparthi, Andhra Pradesh"}
              </p>
              <p className="text-xs font-medium text-brand-700">
                Zero delivery fee — pick up your order directly from our store counter.
              </p>
            </div>
          ) : (
            <>
              <Button
                type="button"
                variant="secondary"
                className="w-full justify-center gap-2 border-brand-200 bg-brand-50/40 text-brand-700 hover:bg-brand-50"
                onClick={detectGpsLocation}
                disabled={isGpsLoading}
              >
                {isGpsLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Navigation className="h-4 w-4" />
                )}
                {isGpsLoading ? "Detecting GPS Location..." : "Use My Current Location (GPS)"}
              </Button>

              {gpsError && (
                <div className="flex items-start justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  <span>{gpsError}</span>
                  <button
                    type="button"
                    onClick={clearGpsError}
                    className="shrink-0 font-semibold hover:underline"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              <div className="flex gap-1 rounded-lg bg-neutral-100 p-1">
                <button
                  type="button"
                  onClick={() => handleOpenTab("search")}
                  className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors ${
                    tab === "search"
                      ? "bg-white text-neutral-900 shadow-sm"
                      : "text-neutral-600 hover:text-neutral-900"
                  }`}
                >
                  Search / PIN
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenTab("map")}
                  className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors ${
                    tab === "map"
                      ? "bg-white text-neutral-900 shadow-sm"
                      : "text-neutral-600 hover:text-neutral-900"
                  }`}
                >
                  Map Pin
                </button>
                {session && (
                  <button
                    type="button"
                    onClick={() => handleOpenTab("saved")}
                    className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors ${
                      tab === "saved"
                        ? "bg-white text-neutral-900 shadow-sm"
                        : "text-neutral-600 hover:text-neutral-900"
                    }`}
                  >
                    Saved ({savedAddresses.length})
                  </button>
                )}
              </div>

              {tab === "search" && (
                <div className="space-y-3">
                  <form onSubmit={handleSearch} className="flex gap-2">
                    <div className="relative flex-1">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                      <Input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search village, address, or PIN code..."
                        className="pl-9"
                      />
                    </div>
                    <Button type="submit" disabled={searching} className="shrink-0">
                      {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : "Search"}
                    </Button>
                  </form>

                  {searchError && (
                    <p className="text-xs text-red-600">{searchError}</p>
                  )}

                  {searchResults.length > 0 && (
                    <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white">
                      {searchResults.map((place) => (
                        <button
                          key={place.placeId}
                          type="button"
                          onClick={() => handleSelectPlace(place)}
                          className="flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left text-sm hover:bg-brand-50"
                        >
                          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                          <span className="text-neutral-700">{place.formattedAddress}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {tab === "map" && (
                <div className="space-y-3">
                  <LocationMap
                    center={mapPin}
                    onChange={setMapPin}
                    storeLocation={storeCoords}
                    radiusKm={config?.maxDeliveryDistanceKm ?? 20}
                    heightClassName="h-60 w-full"
                  />
                  <div className="flex items-center justify-between text-[11px] text-neutral-500">
                    <span>Click or drag the pin to your exact doorstep</span>
                    <span>
                      {mapPin.lat.toFixed(4)}, {mapPin.lng.toFixed(4)}
                    </span>
                  </div>
                  <Button
                    type="button"
                    className="w-full"
                    onClick={handleConfirmMapPin}
                    disabled={resolvingPin}
                  >
                    {resolvingPin ? "Checking location..." : "Confirm Pinned Location"}
                  </Button>
                </div>
              )}

              {tab === "saved" && session && (
                <div className="space-y-2">
                  {loadingSaved ? (
                    <p className="py-4 text-center text-sm text-neutral-500">
                      Loading saved addresses...
                    </p>
                  ) : savedAddresses.length === 0 ? (
                    <p className="py-4 text-center text-sm text-neutral-500">
                      No saved addresses yet. Add one from Account → Addresses or Checkout.
                    </p>
                  ) : (
                    savedAddresses.map((addr) => (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => handleSelectSavedAddress(addr)}
                        className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                          location?.addressId === addr.id
                            ? "border-brand-500 bg-brand-50"
                            : "border-neutral-200 hover:border-brand-300"
                        }`}
                      >
                        <Home className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                        <div className="min-w-0 flex-1 text-xs">
                          <p className="font-semibold text-neutral-900">
                            {addr.fullName} · {addr.type}
                          </p>
                          <p className="mt-0.5 text-neutral-600">
                            {[addr.houseNo, addr.street, addr.city, addr.pincode]
                              .filter(Boolean)
                              .join(", ")}
                          </p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-neutral-200 bg-neutral-50 px-5 py-3">
          <Button type="button" onClick={closeModal} className="w-full sm:w-auto">
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
