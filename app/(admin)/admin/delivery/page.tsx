"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import {
  CheckCircle2,
  Loader2,
  MapPin,
  Plus,
  Search,
  Trash2,
  Truck,
  Store,
  AlertCircle,
} from "lucide-react";
import { DEFAULT_STORE_COORDS, type DeliveryFeeSlab } from "@/lib/delivery";

const LocationMap = dynamic(
  () => import("@/components/maps/LocationMap").then((m) => m.LocationMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-72 w-full items-center justify-center rounded-xl bg-neutral-100 text-neutral-400 animate-pulse">
        Loading map...
      </div>
    ),
  }
);

export default function AdminDeliveryManagementPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [storeName, setStoreName] = useState("Sreedhar Store");
  const [storeAddress, setStoreAddress] = useState("");
  const [storeLatitude, setStoreLatitude] = useState<number>(DEFAULT_STORE_COORDS.lat);
  const [storeLongitude, setStoreLongitude] = useState<number>(DEFAULT_STORE_COORDS.lng);
  const [maxDeliveryDistanceKm, setMaxDeliveryDistanceKm] = useState<number>(20);
  const [baseDeliveryDistanceKm, setBaseDeliveryDistanceKm] = useState<number>(5);
  const [deliveryChargeFlat, setDeliveryChargeFlat] = useState<number>(50);
  const [extraChargePerKm, setExtraChargePerKm] = useState<number>(10);
  const [freeDeliveryAbove, setFreeDeliveryAbove] = useState<number>(500);
  const [homeDeliveryEnabled, setHomeDeliveryEnabled] = useState<boolean>(true);
  const [storePickupEnabled, setStorePickupEnabled] = useState<boolean>(true);
  const [slabs, setSlabs] = useState<DeliveryFeeSlab[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<
    Array<{ placeId: string; formattedAddress: string; lat: number; lng: number }>
  >([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    fetch("/api/admin/delivery-settings")
      .then((res) => res.json())
      .then((json) => {
        if (json.success && json.data) {
          const d = json.data;
          setStoreName(d.storeName || "Sreedhar Store");
          setStoreAddress(d.storeAddress || "");
          setStoreLatitude(Number(d.storeLatitude ?? DEFAULT_STORE_COORDS.lat));
          setStoreLongitude(Number(d.storeLongitude ?? DEFAULT_STORE_COORDS.lng));
          setMaxDeliveryDistanceKm(Number(d.maxDeliveryDistanceKm ?? 20));
          setBaseDeliveryDistanceKm(Number(d.baseDeliveryDistanceKm ?? 5));
          setDeliveryChargeFlat(Number(d.deliveryChargeFlat ?? 50));
          setExtraChargePerKm(Number(d.extraChargePerKm ?? 10));
          setFreeDeliveryAbove(Number(d.freeDeliveryAbove ?? 500));
          setHomeDeliveryEnabled(Boolean(d.homeDeliveryEnabled ?? true));
          setStorePickupEnabled(Boolean(d.storePickupEnabled ?? true));
          setSlabs(Array.isArray(d.deliveryFeeSlabs) ? d.deliveryFeeSlabs : []);
        } else {
          setError(json.error || "Failed to load delivery settings");
        }
      })
      .catch(() => setError("Network error while loading delivery settings"))
      .finally(() => setLoading(false));
  }, []);

  const handleMapChange = async (pos: { lat: number; lng: number }) => {
    setStoreLatitude(Number(pos.lat.toFixed(6)));
    setStoreLongitude(Number(pos.lng.toFixed(6)));
    try {
      const res = await fetch(
        `/api/delivery/reverse-geocode?lat=${pos.lat}&lng=${pos.lng}`
      );
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data?.formattedAddress) {
          setStoreAddress(json.data.formattedAddress);
        }
      }
    } catch {
      // Keep existing store address if reverse geocode fails
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const res = await fetch(
        `/api/delivery/geocode?q=${encodeURIComponent(searchQuery.trim())}`
      );
      const json = await res.json();
      if (res.ok && json.success) {
        setSearchResults(json.data || []);
      }
    } finally {
      setSearching(false);
    }
  };

  const addSlab = () => {
    const lastMax = slabs.length > 0 ? slabs[slabs.length - 1].maxKm : 0;
    setSlabs((prev) => [
      ...prev,
      { minKm: lastMax, maxKm: lastMax + 5, charge: 40 },
    ]);
  };

  const updateSlab = (index: number, field: keyof DeliveryFeeSlab, value: string) => {
    setSlabs((prev) =>
      prev.map((slab, i) =>
        i === index ? { ...slab, [field]: Number(value) } : slab
      )
    );
  };

  const removeSlab = (index: number) => {
    setSlabs((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSuccess(false);
    setError(null);

    try {
      const res = await fetch("/api/admin/delivery-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeName,
          storeAddress,
          storeLatitude: Number(storeLatitude),
          storeLongitude: Number(storeLongitude),
          maxDeliveryDistanceKm: Number(maxDeliveryDistanceKm),
          baseDeliveryDistanceKm: Number(baseDeliveryDistanceKm),
          deliveryChargeFlat: Number(deliveryChargeFlat),
          extraChargePerKm: Number(extraChargePerKm),
          freeDeliveryAbove: Number(freeDeliveryAbove),
          homeDeliveryEnabled,
          storePickupEnabled,
          deliveryFeeSlabs: slabs,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setSuccess(true);
        setTimeout(() => setSuccess(false), 3500);
      } else {
        setError(json.error || "Failed to save delivery settings");
      }
    } catch {
      setError("Network error while saving settings");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12 text-neutral-500 gap-2">
        <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
        Loading delivery management...
      </div>
    );
  }

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-neutral-900">Delivery Management</h1>
        <p className="mt-1 text-sm text-neutral-500">
          Pin your store location, control delivery radius, configure distance-based charges, and manage Home Delivery / Store Pickup availability.
        </p>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Fulfillment Toggles */}
        <section className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-neutral-900 border-b border-neutral-100 pb-2">
            Fulfillment Options
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-neutral-200 p-4 hover:bg-neutral-50">
              <div className="flex items-center gap-3">
                <Truck className="h-5 w-5 text-brand-600" />
                <div>
                  <p className="text-sm font-semibold text-neutral-900">Home Delivery</p>
                  <p className="text-xs text-neutral-500">Deliver orders within max radius</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={homeDeliveryEnabled}
                onChange={(e) => setHomeDeliveryEnabled(e.target.checked)}
                className="h-5 w-5 rounded border-neutral-300 text-brand-600 focus:ring-brand-500"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-neutral-200 p-4 hover:bg-neutral-50">
              <div className="flex items-center gap-3">
                <Store className="h-5 w-5 text-brand-600" />
                <div>
                  <p className="text-sm font-semibold text-neutral-900">Store Pickup</p>
                  <p className="text-xs text-neutral-500">Free pickup at store counter</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={storePickupEnabled}
                onChange={(e) => setStorePickupEnabled(e.target.checked)}
                className="h-5 w-5 rounded border-neutral-300 text-brand-600 focus:ring-brand-500"
              />
            </label>
          </div>
        </section>

        {/* Store Location Picker */}
        <section className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-neutral-100 pb-2">
            <h2 className="text-lg font-bold text-neutral-900 flex items-center gap-2">
              <MapPin className="h-5 w-5 text-brand-600" />
              Store Location &amp; Coverage Map
            </h2>
            <span className="text-xs font-medium text-brand-700 bg-brand-50 px-2.5 py-1 rounded-full">
              Radius: {maxDeliveryDistanceKm} km
            </span>
          </div>

          <div className="relative z-20 flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSearch();
                  }
                }}
                placeholder="Search store village, road, or PIN code..."
                className="w-full rounded-md border border-neutral-300 py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              />
            </div>
            <button
              type="button"
              onClick={handleSearch}
              disabled={searching}
              className="rounded-md border border-neutral-300 bg-neutral-50 px-4 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-50"
            >
              {searching ? "Searching..." : "Search"}
            </button>
          </div>

          {searchResults.length > 0 && (
            <div className="max-h-48 overflow-y-auto rounded-lg border border-neutral-200 bg-white divide-y divide-neutral-100">
              {searchResults.map((place) => (
                <button
                  key={place.placeId}
                  type="button"
                  onClick={() => {
                    setStoreLatitude(Number(place.lat.toFixed(6)));
                    setStoreLongitude(Number(place.lng.toFixed(6)));
                    setStoreAddress(place.formattedAddress);
                    setSearchResults([]);
                    setSearchQuery("");
                  }}
                  className="block w-full px-3.5 py-2 text-left text-sm text-neutral-700 hover:bg-brand-50"
                >
                  {place.formattedAddress}
                </button>
              ))}
            </div>
          )}

          <LocationMap
            center={{ lat: storeLatitude, lng: storeLongitude }}
            onChange={handleMapChange}
            storeLocation={{ lat: storeLatitude, lng: storeLongitude }}
            radiusKm={maxDeliveryDistanceKm}
            heightClassName="h-80 w-full"
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                Store Address
              </label>
              <input
                type="text"
                value={storeAddress}
                onChange={(e) => setStoreAddress(e.target.value)}
                className="w-full rounded-md border border-neutral-300 p-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                Latitude
              </label>
              <input
                type="number"
                step="0.000001"
                value={storeLatitude}
                onChange={(e) => setStoreLatitude(Number(e.target.value))}
                required
                className="w-full rounded-md border border-neutral-300 p-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-neutral-700">
                Longitude
              </label>
              <input
                type="number"
                step="0.000001"
                value={storeLongitude}
                onChange={(e) => setStoreLongitude(Number(e.target.value))}
                required
                className="w-full rounded-md border border-neutral-300 p-2 text-sm"
              />
            </div>
          </div>
        </section>

        {/* Distance & Charges */}
        <section className="rounded-xl border border-neutral-200 bg-white p-6 shadow-sm space-y-5">
          <h2 className="text-lg font-bold text-neutral-900 border-b border-neutral-100 pb-2">
            Delivery Range &amp; Charges
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-neutral-700">
                Max Delivery Distance (km)
              </label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="500"
                value={maxDeliveryDistanceKm}
                onChange={(e) => setMaxDeliveryDistanceKm(Number(e.target.value))}
                required
                className="w-full rounded-md border border-neutral-300 p-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-neutral-700">
                Free Delivery Above (₹)
              </label>
              <input
                type="number"
                step="1"
                min="0"
                value={freeDeliveryAbove}
                onChange={(e) => setFreeDeliveryAbove(Number(e.target.value))}
                required
                className="w-full rounded-md border border-neutral-300 p-2 text-sm"
              />
              <p className="mt-1 text-[11px] text-neutral-500">Set 0 to disable free delivery threshold</p>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-neutral-700">
                Base Flat Charge (₹)
              </label>
              <input
                type="number"
                step="1"
                min="0"
                value={deliveryChargeFlat}
                onChange={(e) => setDeliveryChargeFlat(Number(e.target.value))}
                required
                className="w-full rounded-md border border-neutral-300 p-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-neutral-700">
                Base Distance Included (km)
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={baseDeliveryDistanceKm}
                onChange={(e) => setBaseDeliveryDistanceKm(Number(e.target.value))}
                required
                className="w-full rounded-md border border-neutral-300 p-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-neutral-700">
                Extra Charge Per km (₹/km)
              </label>
              <input
                type="number"
                step="1"
                min="0"
                value={extraChargePerKm}
                onChange={(e) => setExtraChargePerKm(Number(e.target.value))}
                required
                className="w-full rounded-md border border-neutral-300 p-2 text-sm"
              />
              <p className="mt-1 text-[11px] text-neutral-500">Used beyond base distance when no slabs are set</p>
            </div>
          </div>

          {/* Optional Custom Slabs */}
          <div className="border-t border-neutral-100 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-neutral-900">
                  Distance Fee Slabs (Optional)
                </h3>
                <p className="text-xs text-neutral-500">
                  When defined, matching slabs override the flat + per-km formula above.
                </p>
              </div>
              <button
                type="button"
                onClick={addSlab}
                className="inline-flex items-center gap-1 rounded-lg border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-100"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Slab
              </button>
            </div>

            {slabs.length > 0 && (
              <div className="space-y-2">
                {slabs.map((slab, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-2 rounded-lg border border-neutral-200 bg-neutral-50 p-3 sm:grid-cols-4 sm:items-end"
                  >
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-neutral-600">
                        From (km)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={slab.minKm}
                        onChange={(e) => updateSlab(idx, "minKm", e.target.value)}
                        className="w-full rounded-md border border-neutral-300 bg-white p-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-neutral-600">
                        To (km)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="0.5"
                        value={slab.maxKm}
                        onChange={(e) => updateSlab(idx, "maxKm", e.target.value)}
                        className="w-full rounded-md border border-neutral-300 bg-white p-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-neutral-600">
                        Charge (₹)
                      </label>
                      <input
                        type="number"
                        step="1"
                        min="0"
                        value={slab.charge}
                        onChange={(e) => updateSlab(idx, "charge", e.target.value)}
                        className="w-full rounded-md border border-neutral-300 bg-white p-1.5 text-sm"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeSlab(idx)}
                      className="inline-flex h-9 items-center justify-center gap-1 rounded-md border border-red-200 bg-white px-3 text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Save Bar */}
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-6 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-brand-700 disabled:opacity-50"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {saving ? "Saving..." : "Save Delivery Settings"}
          </button>

          {success && (
            <span className="flex items-center gap-1.5 text-sm font-medium text-green-600">
              <CheckCircle2 className="h-5 w-5" />
              Delivery settings updated successfully
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
