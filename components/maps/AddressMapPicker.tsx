"use client";

import React, { useCallback, useEffect, useState } from "react";
import { MapPin, Navigation, Loader2, Search, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { LocationMap } from "@/components/maps/LocationMap";
import { DEFAULT_STORE_COORDS } from "@/lib/delivery";

export interface PickedAddressData {
  latitude: number;
  longitude: number;
  formattedAddress: string;
  street: string;
  city: string;
  state: string;
  pincode: string;
}

interface GeocodeResult {
  placeId: string;
  formattedAddress: string;
  street: string;
  city: string;
  state: string;
  pincode: string;
  lat: number;
  lng: number;
}

interface AddressMapPickerProps {
  onAddressSelect?: (addressData: PickedAddressData) => void;
  initialPosition?: { lat: number; lng: number };
  storeLocation?: { lat: number; lng: number } | null;
  radiusKm?: number;
  confirmLabel?: string;
}

export function AddressMapPicker({
  onAddressSelect,
  initialPosition,
  storeLocation,
  radiusKm,
  confirmLabel = "Confirm & Save Address",
}: AddressMapPickerProps) {
  const startPos = initialPosition ?? storeLocation ?? DEFAULT_STORE_COORDS;
  const [position, setPosition] = useState<{ lat: number; lng: number }>(startPos);
  const [addressData, setAddressData] = useState<PickedAddressData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<GeocodeResult[]>([]);
  const [error, setError] = useState<string | null>(null);

  const reverseGeocode = useCallback(async (lat: number, lng: number) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/delivery/reverse-geocode?lat=${lat}&lng=${lng}`
      );
      const json = await response.json();
      if (response.ok && json.success && json.data) {
        const d = json.data;
        setAddressData({
          latitude: lat,
          longitude: lng,
          formattedAddress: d.formattedAddress || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
          street: d.street || d.formattedAddress || "",
          city: d.city || "",
          state: d.state || "",
          pincode: d.pincode || "",
        });
      } else {
        setAddressData({
          latitude: lat,
          longitude: lng,
          formattedAddress: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
          street: "",
          city: "",
          state: "",
          pincode: "",
        });
      }
    } catch (err) {
      console.error("Reverse geocoding error:", err);
      setAddressData({
        latitude: lat,
        longitude: lng,
        formattedAddress: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
        street: "",
        city: "",
        state: "",
        pincode: "",
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/delivery/reverse-geocode?lat=${startPos.lat}&lng=${startPos.lng}`)
      .then((res) => res.json())
      .then((json) => {
        if (cancelled) return;
        if (json.success && json.data) {
          const d = json.data;
          setAddressData({
            latitude: startPos.lat,
            longitude: startPos.lng,
            formattedAddress: d.formattedAddress || `${startPos.lat.toFixed(5)}, ${startPos.lng.toFixed(5)}`,
            street: d.street || d.formattedAddress || "",
            city: d.city || "",
            state: d.state || "",
            pincode: d.pincode || "",
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePositionChange = useCallback(
    (pos: { lat: number; lng: number }) => {
      setPosition(pos);
      reverseGeocode(pos.lat, pos.lng);
    },
    [reverseGeocode]
  );

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/delivery/geocode?q=${encodeURIComponent(searchQuery.trim())}`
      );
      const json = await response.json();
      if (response.ok && json.success) {
        setSearchResults(json.data || []);
        if (!json.data || json.data.length === 0) {
          setError("No matching location found. Try another village, address, or PIN code.");
        }
      } else {
        setError(json.error || "Search failed. Please try again.");
      }
    } catch (err) {
      console.error("Search error:", err);
      setError("Network error while searching. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const selectSearchResult = (result: GeocodeResult) => {
    const pos = { lat: Number(result.lat), lng: Number(result.lng) };
    setPosition(pos);
    setSearchResults([]);
    setSearchQuery("");
    setError(null);
    setAddressData({
      latitude: pos.lat,
      longitude: pos.lng,
      formattedAddress: result.formattedAddress || "",
      street: result.street || result.formattedAddress || "",
      city: result.city || "",
      state: result.state || "",
      pincode: result.pincode || "",
    });
  };

  const useCurrentLocation = () => {
    setError(null);
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser. Search manually instead.");
      return;
    }

    setIsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setPosition(next);
        reverseGeocode(next.lat, next.lng);
      },
      (err) => {
        setIsLoading(false);
        if (err.code === 1) {
          setError(
            "GPS permission denied. Please enable location access in browser settings or search manually."
          );
        } else {
          setError("Unable to get your current location. Try searching your village or PIN code.");
        }
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const handleSave = () => {
    if (onAddressSelect && addressData) {
      onAddressSelect(addressData);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="relative z-20">
        <div className="flex gap-2">
          <Input
            placeholder="Search address, village, or PIN code..."
            className="w-full"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleSearch();
              }
            }}
          />
          <Button
            type="button"
            onClick={handleSearch}
            disabled={isLoading}
            variant="secondary"
            className="shrink-0 px-3"
          >
            {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          </Button>
        </div>

        {searchResults.length > 0 && (
          <div className="absolute top-full mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-neutral-200 bg-white shadow-lg">
            {searchResults.map((result) => (
              <button
                key={result.placeId}
                type="button"
                className="block w-full border-b border-neutral-100 px-3.5 py-2.5 text-left text-sm text-neutral-700 last:border-0 hover:bg-brand-50"
                onClick={() => selectSearchResult(result)}
              >
                {result.formattedAddress}
              </button>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="relative">
        <LocationMap
          center={position}
          onChange={handlePositionChange}
          storeLocation={storeLocation}
          radiusKm={radiusKm}
          heightClassName="h-64 w-full"
        />
        <Button
          variant="secondary"
          size="sm"
          className="absolute bottom-3 right-3 z-[400] gap-1.5 bg-white/95 shadow-md"
          onClick={useCurrentLocation}
          type="button"
          disabled={isLoading}
        >
          <Navigation className="h-3.5 w-3.5 text-brand-600" />
          Use GPS
        </Button>
      </div>

      {addressData && (
        <div className="space-y-3 rounded-lg border border-neutral-200 bg-white p-3.5">
          <div>
            <h4 className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-neutral-500">
              <MapPin className="h-3.5 w-3.5 text-brand-600" />
              Selected Location
              {isLoading && <Loader2 className="h-3 w-3 animate-spin text-neutral-400" />}
            </h4>
            <p className="text-sm text-neutral-700">{addressData.formattedAddress}</p>
            <p className="mt-1 text-[11px] text-neutral-400">
              {addressData.latitude.toFixed(5)}, {addressData.longitude.toFixed(5)}
            </p>
          </div>

          <Button type="button" className="w-full" onClick={handleSave} disabled={isLoading}>
            {confirmLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
