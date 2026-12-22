// lib/maps.ts
// SERVER-ONLY OpenStreetMap (Nominatim) + OSRM road-distance integration.
// Calculates distance strictly from the admin-configured store location in StoreSetting.
// Never import this file from a client component.
import { prisma } from "@/lib/prisma";
import { cached, CACHE_KEYS } from "@/lib/cache";
import {
  DEFAULT_STORE_COORDS,
  type DeliveryQuote,
  type PublicDeliveryConfig,
  type RouteSource,
  calculateDeliveryChargeForDistance,
  calculateHaversineDistanceKm,
  isValidCoords,
  normalizeFeeSlabs,
} from "@/lib/delivery";

const NOMINATIM_USER_AGENT = "SreedharStoreDelivery/1.0";

export async function getStoreDeliveryConfig(): Promise<PublicDeliveryConfig> {
  return cached(
    CACHE_KEYS.STORE_DELIVERY_CONFIG,
    async () => {
      const settings = await prisma.storeSetting.findFirst();
      if (!settings) {
        return {
          storeName: "Sreedhar Store",
          storeAddress: "Bukkapatnam, Puttaparthi, Andhra Pradesh",
          storeLatitude: DEFAULT_STORE_COORDS.lat,
          storeLongitude: DEFAULT_STORE_COORDS.lng,
          deliveryChargeFlat: 50,
          baseDeliveryDistanceKm: 5,
          extraChargePerKm: 10,
          maxDeliveryDistanceKm: 20,
          freeDeliveryAbove: 500,
          homeDeliveryEnabled: true,
          storePickupEnabled: true,
          deliveryFeeSlabs: [],
        };
      }

      return {
        storeName: settings.storeName || "Sreedhar Store",
        storeAddress: settings.storeAddress || "Bukkapatnam, Puttaparthi, Andhra Pradesh",
        storeLatitude:
          typeof settings.storeLatitude === "number"
            ? settings.storeLatitude
            : DEFAULT_STORE_COORDS.lat,
        storeLongitude:
          typeof settings.storeLongitude === "number"
            ? settings.storeLongitude
            : DEFAULT_STORE_COORDS.lng,
        deliveryChargeFlat: Number(settings.deliveryChargeFlat ?? 50),
        baseDeliveryDistanceKm: Number(settings.baseDeliveryDistanceKm ?? 5),
        extraChargePerKm: Number(settings.extraChargePerKm ?? 10),
        maxDeliveryDistanceKm: Number(settings.maxDeliveryDistanceKm ?? 20),
        freeDeliveryAbove: Number(settings.freeDeliveryAbove ?? 500),
        homeDeliveryEnabled: settings.homeDeliveryEnabled ?? true,
        storePickupEnabled: settings.storePickupEnabled ?? true,
        deliveryFeeSlabs: normalizeFeeSlabs(settings.deliveryFeeSlabs),
      };
    },
    120
  );
}

export interface RoadDistanceResult {
  ok: true;
  distanceKm: number;
  durationMin: number | null;
  source: Exclude<RouteSource, "PICKUP">;
}

export interface RoadDistanceError {
  ok: false;
  code: "ROUTE_UNAVAILABLE";
  message: string;
}

/**
 * Calculates actual road distance between the admin-configured store location
 * and the customer location using the free public OSRM driving router.
 * Results are cached in Redis (rounded to ~11m precision).
 */
export async function calculateRoadDistance(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number }
): Promise<RoadDistanceResult | RoadDistanceError> {
  const oLat = origin.lat.toFixed(4);
  const oLng = origin.lng.toFixed(4);
  const dLat = destination.lat.toFixed(4);
  const dLng = destination.lng.toFixed(4);
  const cacheKey = `route:osrm:${oLat},${oLng}:${dLat},${dLng}`;

  return cached<RoadDistanceResult | RoadDistanceError>(
    cacheKey,
    async () => {
      try {
        const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=false`;
        const response = await fetch(osrmUrl, {
          headers: { "User-Agent": NOMINATIM_USER_AGENT },
          cache: "no-store",
          signal: AbortSignal.timeout(7000),
        });

        if (response.ok) {
          const data = await response.json();
          if (data?.code === "Ok" && data.routes?.[0]) {
            const route = data.routes[0];
            if (typeof route.distance === "number") {
              return {
                ok: true,
                distanceKm: Math.round((route.distance / 1000) * 100) / 100,
                durationMin:
                  typeof route.duration === "number"
                    ? Math.max(1, Math.round(route.duration / 60))
                    : null,
                source: "OSRM_ROUTE",
              };
            }
          }
          if (data?.code === "NoRoute") {
            return {
              ok: false,
              code: "ROUTE_UNAVAILABLE",
              message:
                "No drivable road route was found between our store and this location. Please choose another pin or select Store Pickup.",
            };
          }
        }
      } catch (error) {
        console.warn("[MAPS] OSRM road route request failed, using estimate:", error);
      }

      // Fallback when OSRM is temporarily unreachable
      const straightKm = calculateHaversineDistanceKm(
        origin.lat,
        origin.lng,
        destination.lat,
        destination.lng
      );
      if (straightKm > 200) {
        return {
          ok: false,
          code: "ROUTE_UNAVAILABLE",
          message:
            "This location is outside our local road delivery area. Please select Store Pickup or a closer delivery address.",
        };
      }
      const estimatedRoadKm = Math.round(straightKm * 1.25 * 100) / 100;
      const estimatedDurationMin = Math.max(5, Math.round(estimatedRoadKm * 3));

      return {
        ok: true,
        distanceKm: estimatedRoadKm,
        durationMin: estimatedDurationMin,
        source: "HAVERSINE_ESTIMATE",
      };
    },
    3600 * 12 // 12 hours
  );
}

export interface GeocodedPlace {
  placeId: string;
  formattedAddress: string;
  street: string;
  city: string;
  state: string;
  pincode: string;
  lat: number;
  lng: number;
}

/**
 * Forward geocodes an address, village, or PIN code via OpenStreetMap Nominatim.
 */
export async function geocodeAddressOnServer(
  query: string
): Promise<GeocodedPlace[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const cacheKey = `geocode:osm:fwd:${trimmed.toLowerCase().slice(0, 120)}`;
  return cached<GeocodedPlace[]>(
    cacheKey,
    async () => {
      try {
        const url = new URL("https://nominatim.openstreetmap.org/search");
        url.searchParams.set("format", "json");
        url.searchParams.set("addressdetails", "1");
        url.searchParams.set("countrycodes", "in");
        url.searchParams.set("limit", "6");
        url.searchParams.set("q", trimmed);

        const res = await fetch(url.toString(), {
          headers: { "User-Agent": NOMINATIM_USER_AGENT },
          cache: "no-store",
          signal: AbortSignal.timeout(7000),
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            return data.map(
              (r: {
                place_id?: string | number;
                display_name?: string;
                lat: string;
                lon: string;
                address?: Record<string, string | undefined>;
              }) => {
                const addr = r.address || {};
                return {
                  placeId: String(r.place_id || `${r.lat},${r.lon}`),
                  formattedAddress: r.display_name || trimmed,
                  street:
                    addr.road ||
                    addr.suburb ||
                    addr.neighbourhood ||
                    addr.hamlet ||
                    addr.village ||
                    r.display_name ||
                    "",
                  city: addr.city || addr.town || addr.village || addr.county || "",
                  state: addr.state || "",
                  pincode: addr.postcode || "",
                  lat: parseFloat(r.lat),
                  lng: parseFloat(r.lon),
                };
              }
            );
          }
        }
      } catch (err) {
        console.warn("[MAPS] Nominatim forward geocode failed:", err);
      }

      return [];
    },
    3600 * 6
  );
}

/**
 * Reverse geocodes latitude/longitude into a readable address via OpenStreetMap Nominatim.
 */
export async function reverseGeocodeOnServer(
  lat: number,
  lng: number
): Promise<GeocodedPlace | null> {
  const cacheKey = `geocode:osm:rev:${lat.toFixed(4)},${lng.toFixed(4)}`;
  return cached<GeocodedPlace | null>(
    cacheKey,
    async () => {
      try {
        const url = new URL("https://nominatim.openstreetmap.org/reverse");
        url.searchParams.set("format", "json");
        url.searchParams.set("lat", String(lat));
        url.searchParams.set("lon", String(lng));
        url.searchParams.set("addressdetails", "1");

        const res = await fetch(url.toString(), {
          headers: { "User-Agent": NOMINATIM_USER_AGENT },
          cache: "no-store",
          signal: AbortSignal.timeout(7000),
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.address) {
            const addr = data.address as Record<string, string | undefined>;
            return {
              placeId: String(data.place_id || `${lat},${lng}`),
              formattedAddress:
                data.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
              street:
                addr.road ||
                addr.suburb ||
                addr.neighbourhood ||
                addr.hamlet ||
                addr.village ||
                data.display_name ||
                "",
              city: addr.city || addr.town || addr.village || addr.county || "",
              state: addr.state || "",
              pincode: addr.postcode || "",
              lat,
              lng,
            };
          }
        }
      } catch (err) {
        console.warn("[MAPS] Nominatim reverse geocode failed:", err);
      }

      return null;
    },
    3600 * 12
  );
}

/**
 * Single source of truth for checking delivery eligibility and computing verified charges
 * from the admin-configured store coordinates.
 */
export async function evaluateDeliveryEligibility(params: {
  lat?: number | null;
  lng?: number | null;
  subtotal?: number;
  fulfillmentType?: "DELIVERY" | "PICKUP";
  config?: PublicDeliveryConfig;
}): Promise<DeliveryQuote> {
  const config = params.config ?? (await getStoreDeliveryConfig());
  const fulfillmentType = params.fulfillmentType ?? "DELIVERY";
  const subtotal = Math.max(0, Number(params.subtotal ?? 0));

  const storeLocation = {
    name: config.storeName,
    address: config.storeAddress,
    lat: config.storeLatitude,
    lng: config.storeLongitude,
  };

  if (fulfillmentType === "PICKUP") {
    if (!config.storePickupEnabled) {
      return {
        eligible: false,
        fulfillmentType: "PICKUP",
        homeDeliveryEnabled: config.homeDeliveryEnabled,
        storePickupEnabled: false,
        distanceKm: null,
        durationMin: null,
        maxDistanceKm: config.maxDeliveryDistanceKm,
        deliveryCharge: 0,
        freeDeliveryApplied: false,
        freeDeliveryAbove: config.freeDeliveryAbove,
        amountForFreeDelivery: 0,
        routeSource: "PICKUP",
        errorCode: "PICKUP_DISABLED",
        message: "Store pickup is currently disabled.",
        storeLocation,
      };
    }

    return {
      eligible: true,
      fulfillmentType: "PICKUP",
      homeDeliveryEnabled: config.homeDeliveryEnabled,
      storePickupEnabled: true,
      distanceKm: 0,
      durationMin: null,
      maxDistanceKm: config.maxDeliveryDistanceKm,
      deliveryCharge: 0,
      freeDeliveryApplied: true,
      freeDeliveryAbove: config.freeDeliveryAbove,
      amountForFreeDelivery: 0,
      routeSource: "PICKUP",
      message: `Free store pickup available at ${config.storeAddress}.`,
      storeLocation,
    };
  }

  if (!config.homeDeliveryEnabled) {
    return {
      eligible: false,
      fulfillmentType: "DELIVERY",
      homeDeliveryEnabled: false,
      storePickupEnabled: config.storePickupEnabled,
      distanceKm: null,
      durationMin: null,
      maxDistanceKm: config.maxDeliveryDistanceKm,
      deliveryCharge: 0,
      freeDeliveryApplied: false,
      freeDeliveryAbove: config.freeDeliveryAbove,
      amountForFreeDelivery: 0,
      routeSource: null,
      errorCode: "HOME_DELIVERY_DISABLED",
      message: config.storePickupEnabled
        ? "Home delivery is currently unavailable. Please choose Store Pickup."
        : "Home delivery is currently unavailable.",
      storeLocation,
    };
  }

  if (
    !isValidCoords(params.lat, params.lng)
  ) {
    return {
      eligible: false,
      fulfillmentType: "DELIVERY",
      homeDeliveryEnabled: true,
      storePickupEnabled: config.storePickupEnabled,
      distanceKm: null,
      durationMin: null,
      maxDistanceKm: config.maxDeliveryDistanceKm,
      deliveryCharge: 0,
      freeDeliveryApplied: false,
      freeDeliveryAbove: config.freeDeliveryAbove,
      amountForFreeDelivery: 0,
      routeSource: null,
      errorCode: "MISSING_COORDINATES",
      message: "Please select your delivery location on the map to verify availability.",
      storeLocation,
    };
  }

  const verifiedLat = params.lat as number;
  const verifiedLng = params.lng as number;

  const distanceResult = await calculateRoadDistance(
    { lat: config.storeLatitude, lng: config.storeLongitude },
    { lat: verifiedLat, lng: verifiedLng }
  );

  if (!distanceResult.ok) {
    return {
      eligible: false,
      fulfillmentType: "DELIVERY",
      homeDeliveryEnabled: true,
      storePickupEnabled: config.storePickupEnabled,
      distanceKm: null,
      durationMin: null,
      maxDistanceKm: config.maxDeliveryDistanceKm,
      deliveryCharge: 0,
      freeDeliveryApplied: false,
      freeDeliveryAbove: config.freeDeliveryAbove,
      amountForFreeDelivery: 0,
      routeSource: null,
      errorCode: "ROUTE_UNAVAILABLE",
      message: distanceResult.message,
      storeLocation,
    };
  }

  const { distanceKm, durationMin, source } = distanceResult;

  if (distanceKm > config.maxDeliveryDistanceKm) {
    return {
      eligible: false,
      fulfillmentType: "DELIVERY",
      homeDeliveryEnabled: true,
      storePickupEnabled: config.storePickupEnabled,
      distanceKm,
      durationMin,
      maxDistanceKm: config.maxDeliveryDistanceKm,
      deliveryCharge: 0,
      freeDeliveryApplied: false,
      freeDeliveryAbove: config.freeDeliveryAbove,
      amountForFreeDelivery: 0,
      routeSource: source,
      errorCode: "OUT_OF_RANGE",
      message: `Sorry, this location is ${distanceKm.toFixed(1)} km away. We deliver within ${config.maxDeliveryDistanceKm} km.${config.storePickupEnabled ? " You can choose Store Pickup instead." : ""}`,
      storeLocation,
    };
  }

  const { charge, freeDeliveryApplied, amountForFreeDelivery } =
    calculateDeliveryChargeForDistance(distanceKm, subtotal, config);

  return {
    eligible: true,
    fulfillmentType: "DELIVERY",
    homeDeliveryEnabled: true,
    storePickupEnabled: config.storePickupEnabled,
    distanceKm,
    durationMin,
    maxDistanceKm: config.maxDeliveryDistanceKm,
    deliveryCharge: charge,
    freeDeliveryApplied,
    freeDeliveryAbove: config.freeDeliveryAbove,
    amountForFreeDelivery,
    routeSource: source,
    message: freeDeliveryApplied
      ? "Free delivery applied."
      : `Delivery charge: ₹${charge.toFixed(0)}.`,
    storeLocation,
  };
}

export interface AddressCoordsInput {
  id: string;
  street?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  formattedAddress?: string | null;
}

/**
 * Returns valid coordinates for a saved address. If missing/invalid, attempts
 * progressive server-side geocoding and persists the resolved coordinates to DB.
 */
export async function resolveAddressCoordinates(
  address: AddressCoordsInput
): Promise<{ lat: number; lng: number; formattedAddress: string | null; persisted: boolean } | null> {
  if (isValidCoords(address.latitude, address.longitude)) {
    return {
      lat: address.latitude as number,
      lng: address.longitude as number,
      formattedAddress: address.formattedAddress ?? null,
      persisted: false,
    };
  }

  const street = address.street?.trim() || "";
  const city = address.city?.trim() || "";
  const state = address.state?.trim() || "";
  const pincode = address.pincode?.trim() || "";

  const candidateQueries = [
    [street, city, state, pincode, "India"].filter(Boolean).join(", "),
    [city, state, pincode, "India"].filter(Boolean).join(", "),
    [pincode, "India"].filter(Boolean).join(", "),
    [city, state, "India"].filter(Boolean).join(", "),
  ].filter((q, idx, arr) => q.length > 5 && arr.indexOf(q) === idx);

  for (const query of candidateQueries) {
    const results = await geocodeAddressOnServer(query);
    const match = results.find((r) => isValidCoords(r.lat, r.lng));
    if (match) {
      const formattedAddress = address.formattedAddress || match.formattedAddress || null;
      await prisma.address
        .update({
          where: { id: address.id },
          data: {
            latitude: match.lat,
            longitude: match.lng,
            formattedAddress,
          },
        })
        .catch(() => {});
      return {
        lat: match.lat,
        lng: match.lng,
        formattedAddress,
        persisted: true,
      };
    }
  }

  return null;
}
