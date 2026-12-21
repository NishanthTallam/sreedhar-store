// lib/maps.ts
// SERVER-ONLY Google Maps & Google Routes API integration.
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
  normalizeFeeSlabs,
} from "@/lib/delivery";

const NOMINATIM_USER_AGENT = "SreedharStoreDelivery/1.0";

function getServerGoogleMapsKey(): string | undefined {
  return process.env.GOOGLE_MAPS_SERVER_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
}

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

function parseGoogleDurationToMinutes(duration?: string): number | null {
  if (!duration) return null;
  const match = duration.match(/^(\d+(?:\.\d+)?)s$/);
  if (!match) return null;
  return Math.max(1, Math.round(Number(match[1]) / 60));
}

/**
 * Calculates actual road distance between store and customer using Google Routes API v2.
 * Results are cached in Redis (rounded to ~11m precision) to control API costs and latency.
 */
export async function calculateRoadDistance(
  origin: { lat: number; lng: number },
  destination: { lat: number; lng: number }
): Promise<RoadDistanceResult | RoadDistanceError> {
  const oLat = origin.lat.toFixed(4);
  const oLng = origin.lng.toFixed(4);
  const dLat = destination.lat.toFixed(4);
  const dLng = destination.lng.toFixed(4);
  const cacheKey = `route:dist:${oLat},${oLng}:${dLat},${dLng}`;

  return cached<RoadDistanceResult | RoadDistanceError>(
    cacheKey,
    async () => {
      const apiKey = getServerGoogleMapsKey();

      if (apiKey) {
        try {
          const response = await fetch(
            "https://routes.googleapis.com/directions/v2:computeRoutes",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-Goog-Api-Key": apiKey,
                "X-Goog-FieldMask": "routes.distanceMeters,routes.duration",
              },
              body: JSON.stringify({
                origin: {
                  location: {
                    latLng: { latitude: origin.lat, longitude: origin.lng },
                  },
                },
                destination: {
                  location: {
                    latLng: {
                      latitude: destination.lat,
                      longitude: destination.lng,
                    },
                  },
                },
                travelMode: "DRIVE",
                routingPreference: "TRAFFIC_UNAWARE",
                languageCode: "en-IN",
                units: "METRIC",
              }),
              cache: "no-store",
            }
          );

          if (response.ok) {
            const data = await response.json();
            const route = data?.routes?.[0];
            if (route && typeof route.distanceMeters === "number") {
              return {
                ok: true,
                distanceKm: Math.round((route.distanceMeters / 1000) * 100) / 100,
                durationMin: parseGoogleDurationToMinutes(route.duration),
                source: "GOOGLE_ROUTES",
              };
            }
            // Google Routes API responded cleanly with no drivable route
            return {
              ok: false,
              code: "ROUTE_UNAVAILABLE",
              message:
                "No drivable road route was found between our store and this location. Please choose another pin or select Store Pickup.",
            };
          } else {
            const errText = await response.text().catch(() => "");
            console.warn(
              `[MAPS] Google Routes API returned ${response.status}:`,
              errText.slice(0, 300)
            );
          }
        } catch (error) {
          console.warn("[MAPS] Google Routes API request failed:", error);
        }
      }

      // Fallback when Google Routes API key is missing/not yet enabled in GCP
      const straightKm = calculateHaversineDistanceKm(
        origin.lat,
        origin.lng,
        destination.lat,
        destination.lng
      );
      // Unrealistic distance check (e.g., across continents)
      if (straightKm > 200) {
        return {
          ok: false,
          code: "ROUTE_UNAVAILABLE",
          message:
            "This location appears to be unreachable by local road delivery. Please select Store Pickup or a closer delivery address.",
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

function parseGoogleAddressComponents(
  components: Array<{ long_name?: string; types?: string[] }> = []
) {
  const get = (types: string[]) =>
    components.find((c) => types.some((t) => c.types?.includes(t)))?.long_name || "";

  const streetNumber = get(["street_number"]);
  const route = get(["route"]);
  const sublocality = get(["sublocality_level_1", "sublocality", "neighborhood"]);
  const street = [streetNumber, route].filter(Boolean).join(" ") || sublocality;
  const city =
    get(["locality"]) ||
    get(["administrative_area_level_3"]) ||
    get(["administrative_area_level_2"]);
  const state = get(["administrative_area_level_1"]);
  const pincode = get(["postal_code"]);

  return { street, city, state, pincode };
}

/**
 * Forward geocodes an address, village, or PIN code on the server.
 * Uses Google Geocoding API first, falling back to OpenStreetMap Nominatim.
 */
export async function geocodeAddressOnServer(
  query: string
): Promise<GeocodedPlace[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const cacheKey = `geocode:fwd:${trimmed.toLowerCase().slice(0, 120)}`;
  return cached<GeocodedPlace[]>(
    cacheKey,
    async () => {
      const apiKey = getServerGoogleMapsKey();
      if (apiKey) {
        try {
          const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
          url.searchParams.set("address", trimmed);
          url.searchParams.set("components", "country:IN");
          url.searchParams.set("key", apiKey);

          const res = await fetch(url.toString(), { cache: "no-store" });
          if (res.ok) {
            const data = await res.json();
            if (data.status === "OK" && Array.isArray(data.results)) {
              return data.results.slice(0, 6).map((r: {
                place_id?: string;
                formatted_address?: string;
                address_components?: Array<{ long_name?: string; types?: string[] }>;
                geometry: { location: { lat: number; lng: number } };
              }) => {
                const parsed = parseGoogleAddressComponents(r.address_components);
                return {
                  placeId: r.place_id || `${r.geometry.location.lat},${r.geometry.location.lng}`,
                  formattedAddress: r.formatted_address || trimmed,
                  street: parsed.street || r.formatted_address || trimmed,
                  city: parsed.city,
                  state: parsed.state,
                  pincode: parsed.pincode,
                  lat: Number(r.geometry.location.lat),
                  lng: Number(r.geometry.location.lng),
                };
              });
            }
          }
        } catch (err) {
          console.warn("[MAPS] Google Geocode failed, falling back to Nominatim:", err);
        }
      }

      // Fallback: OpenStreetMap Nominatim (India bias)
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
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            return data.map((r: {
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
            });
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
 * Reverse geocodes latitude/longitude into a readable address on the server.
 */
export async function reverseGeocodeOnServer(
  lat: number,
  lng: number
): Promise<GeocodedPlace | null> {
  const cacheKey = `geocode:rev:${lat.toFixed(4)},${lng.toFixed(4)}`;
  return cached<GeocodedPlace | null>(
    cacheKey,
    async () => {
      const apiKey = getServerGoogleMapsKey();
      if (apiKey) {
        try {
          const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
          url.searchParams.set("latlng", `${lat},${lng}`);
          url.searchParams.set("key", apiKey);

          const res = await fetch(url.toString(), { cache: "no-store" });
          if (res.ok) {
            const data = await res.json();
            if (data.status === "OK" && data.results?.[0]) {
              const r = data.results[0];
              const parsed = parseGoogleAddressComponents(r.address_components);
              return {
                placeId: r.place_id || `${lat},${lng}`,
                formattedAddress: r.formatted_address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
                street: parsed.street || r.formatted_address || "",
                city: parsed.city,
                state: parsed.state,
                pincode: parsed.pincode,
                lat,
                lng,
              };
            }
          }
        } catch (err) {
          console.warn("[MAPS] Google reverse geocode failed:", err);
        }
      }

      try {
        const url = new URL("https://nominatim.openstreetmap.org/reverse");
        url.searchParams.set("format", "json");
        url.searchParams.set("lat", String(lat));
        url.searchParams.set("lon", String(lng));
        url.searchParams.set("addressdetails", "1");

        const res = await fetch(url.toString(), {
          headers: { "User-Agent": NOMINATIM_USER_AGENT },
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.address) {
            const addr = data.address;
            return {
              placeId: String(data.place_id || `${lat},${lng}`),
              formattedAddress: data.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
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
 * Single source of truth for checking delivery eligibility and computing verified charges.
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
    typeof params.lat !== "number" ||
    typeof params.lng !== "number" ||
    !Number.isFinite(params.lat) ||
    !Number.isFinite(params.lng)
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

  const distanceResult = await calculateRoadDistance(
    { lat: config.storeLatitude, lng: config.storeLongitude },
    { lat: params.lat, lng: params.lng }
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
      ? `Free delivery available (${distanceKm.toFixed(1)} km away)!`
      : `Delivery available (${distanceKm.toFixed(1)} km away) · ₹${charge.toFixed(0)} delivery fee.`,
    storeLocation,
  };
}
