import { z } from "zod";

export const DEFAULT_STORE_COORDS = {
  lat: 14.3364,
  lng: 77.7814,
} as const;

export const deliveryFeeSlabSchema = z
  .object({
    minKm: z.coerce.number().min(0).max(500),
    maxKm: z.coerce.number().gt(0).max(500),
    charge: z.coerce.number().min(0).max(10000),
  })
  .refine((slab) => slab.maxKm > slab.minKm, {
    message: "Max distance must be greater than min distance",
  });

export const deliverySettingsSchema = z.object({
  storeName: z.string().trim().min(1).max(120).optional(),
  storeAddress: z.string().trim().max(500).nullable().optional(),
  storeLatitude: z.coerce.number().min(-90).max(90),
  storeLongitude: z.coerce.number().min(-180).max(180),
  deliveryChargeFlat: z.coerce.number().min(0).max(10000),
  baseDeliveryDistanceKm: z.coerce.number().min(0).max(500),
  extraChargePerKm: z.coerce.number().min(0).max(1000),
  maxDeliveryDistanceKm: z.coerce.number().gt(0).max(500),
  freeDeliveryAbove: z.coerce.number().min(0).max(100000),
  homeDeliveryEnabled: z.boolean(),
  storePickupEnabled: z.boolean(),
  deliveryFeeSlabs: z.array(deliveryFeeSlabSchema).max(20).nullable().optional(),
});

export type DeliveryFeeSlab = z.infer<typeof deliveryFeeSlabSchema>;
export type DeliverySettingsInput = z.infer<typeof deliverySettingsSchema>;

export interface PublicDeliveryConfig {
  storeName: string;
  storeAddress: string;
  storeLatitude: number;
  storeLongitude: number;
  deliveryChargeFlat: number;
  baseDeliveryDistanceKm: number;
  extraChargePerKm: number;
  maxDeliveryDistanceKm: number;
  freeDeliveryAbove: number;
  homeDeliveryEnabled: boolean;
  storePickupEnabled: boolean;
  deliveryFeeSlabs: DeliveryFeeSlab[];
}

export type RouteSource = "OSRM_ROUTE" | "HAVERSINE_ESTIMATE" | "PICKUP";

export interface DeliveryQuote {
  eligible: boolean;
  fulfillmentType: "DELIVERY" | "PICKUP";
  homeDeliveryEnabled: boolean;
  storePickupEnabled: boolean;
  distanceKm: number | null;
  durationMin: number | null;
  maxDistanceKm: number;
  deliveryCharge: number;
  freeDeliveryApplied: boolean;
  freeDeliveryAbove: number;
  amountForFreeDelivery: number;
  routeSource: RouteSource | null;
  errorCode?:
    | "HOME_DELIVERY_DISABLED"
    | "PICKUP_DISABLED"
    | "MISSING_COORDINATES"
    | "OUT_OF_RANGE"
    | "ROUTE_UNAVAILABLE";
  message: string;
  storeLocation: {
    name: string;
    address: string;
    lat: number;
    lng: number;
  };
}

export function isValidCoords(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

/**
 * Great-circle Haversine distance in kilometers.
 */
export function calculateHaversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export function normalizeFeeSlabs(raw: unknown): DeliveryFeeSlab[] {
  if (!Array.isArray(raw)) return [];
  const parsed: DeliveryFeeSlab[] = [];
  for (const item of raw) {
    const res = deliveryFeeSlabSchema.safeParse(item);
    if (res.success) parsed.push(res.data);
  }
  return parsed.sort((a, b) => a.minKm - b.minKm);
}

export function calculateDeliveryChargeForDistance(
  distanceKm: number,
  subtotal: number,
  config: Pick<
    PublicDeliveryConfig,
    | "deliveryChargeFlat"
    | "baseDeliveryDistanceKm"
    | "extraChargePerKm"
    | "freeDeliveryAbove"
    | "deliveryFeeSlabs"
  >
): { charge: number; freeDeliveryApplied: boolean; amountForFreeDelivery: number } {
  const threshold = Number(config.freeDeliveryAbove) || 0;
  const freeDeliveryApplied = threshold > 0 && subtotal >= threshold;
  const amountForFreeDelivery =
    threshold > 0 && subtotal < threshold
      ? Math.round((threshold - subtotal) * 100) / 100
      : 0;

  if (freeDeliveryApplied) {
    return { charge: 0, freeDeliveryApplied: true, amountForFreeDelivery: 0 };
  }

  // 1. Check custom distance-based fee slabs if configured
  const slabs = normalizeFeeSlabs(config.deliveryFeeSlabs);
  if (slabs.length > 0) {
    const matching = slabs.find(
      (slab) => distanceKm >= slab.minKm && distanceKm <= slab.maxKm
    );
    if (matching) {
      return {
        charge: Math.round(matching.charge * 100) / 100,
        freeDeliveryApplied: false,
        amountForFreeDelivery,
      };
    }
    const highest = slabs[slabs.length - 1];
    if (distanceKm > highest.maxKm) {
      return {
        charge: Math.round(highest.charge * 100) / 100,
        freeDeliveryApplied: false,
        amountForFreeDelivery,
      };
    }
  }

  // 2. Fallback: base flat charge up to baseDeliveryDistanceKm + extraChargePerKm beyond that
  const flat = Math.max(0, Number(config.deliveryChargeFlat) || 0);
  const baseDist = Math.max(0, Number(config.baseDeliveryDistanceKm) || 0);
  const extraPerKm = Math.max(0, Number(config.extraChargePerKm) || 0);

  if (distanceKm <= baseDist || extraPerKm === 0) {
    return {
      charge: Math.round(flat * 100) / 100,
      freeDeliveryApplied: false,
      amountForFreeDelivery,
    };
  }

  const extraKm = Math.ceil(distanceKm - baseDist);
  const total = flat + extraKm * extraPerKm;
  return {
    charge: Math.round(total * 100) / 100,
    freeDeliveryApplied: false,
    amountForFreeDelivery,
  };
}

export function buildNavigationUrl(
  destLat: number,
  destLng: number,
  originLat?: number | null,
  originLng?: number | null
): string {
  if (
    typeof originLat === "number" &&
    typeof originLng === "number" &&
    Number.isFinite(originLat) &&
    Number.isFinite(originLng)
  ) {
    return `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${originLat}%2C${originLng}%3B${destLat}%2C${destLng}`;
  }
  return `https://www.openstreetmap.org/?mlat=${destLat}&mlon=${destLng}#map=16/${destLat}/${destLng}`;
}
