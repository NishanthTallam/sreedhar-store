"use client";

import React from "react";
import { MapPin, ChevronDown, Store } from "lucide-react";
import { useLocation } from "@/components/providers/LocationProvider";

interface HeaderLocationButtonProps {
  variant: "desktop" | "mobile";
}

export function HeaderLocationButton({ variant }: HeaderLocationButtonProps) {
  const { location, fulfillmentType, quote, isChecking, openModal } = useLocation();

  const statusColor =
    fulfillmentType === "PICKUP"
      ? "bg-brand-500"
      : !location
        ? "bg-neutral-300"
        : isChecking
          ? "bg-amber-400 animate-pulse"
          : quote?.eligible
            ? "bg-brand-500"
            : "bg-red-500";

  const primaryText =
    fulfillmentType === "PICKUP"
      ? "Store Pickup"
      : location?.label || "Select Location";

  const secondaryText =
    fulfillmentType === "PICKUP"
      ? "Free pickup at store"
      : isChecking
        ? "Checking..."
        : quote
          ? quote.eligible
            ? quote.freeDeliveryApplied
              ? `${quote.distanceKm?.toFixed(1)} km · Free`
              : `${quote.distanceKm?.toFixed(1)} km · ₹${quote.deliveryCharge.toFixed(0)}`
            : "Outside delivery area"
          : "Delivering to";

  if (variant === "mobile") {
    return (
      <button
        type="button"
        onClick={openModal}
        className="flex w-full items-center justify-between gap-2 border-t border-neutral-100 bg-neutral-50/80 px-4 py-2 text-left transition-colors hover:bg-brand-50/60 md:hidden"
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className={`h-2 w-2 shrink-0 rounded-full ${statusColor}`} />
          {fulfillmentType === "PICKUP" ? (
            <Store className="h-3.5 w-3.5 shrink-0 text-brand-600" />
          ) : (
            <MapPin className="h-3.5 w-3.5 shrink-0 text-brand-600" />
          )}
          <span className="truncate text-xs font-semibold text-neutral-900">
            {primaryText}
          </span>
          <span className="truncate text-[11px] text-neutral-500">
            · {secondaryText}
          </span>
        </div>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={openModal}
      className="flex max-w-[190px] items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-neutral-600 transition-colors hover:bg-neutral-50 hover:text-brand-600"
    >
      <div className="relative shrink-0">
        {fulfillmentType === "PICKUP" ? (
          <Store className="h-4 w-4 text-brand-600" />
        ) : (
          <MapPin className="h-4 w-4 text-brand-600" />
        )}
        <span
          className={`absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full ring-2 ring-white ${statusColor}`}
        />
      </div>
      <div className="flex min-w-0 flex-col items-start leading-tight">
        <span className="truncate text-[11px] text-neutral-500">{secondaryText}</span>
        <span className="flex max-w-[140px] items-center gap-0.5 truncate text-xs font-semibold text-neutral-900">
          <span className="truncate">{primaryText}</span>
          <ChevronDown className="h-3 w-3 shrink-0 text-neutral-400" />
        </span>
      </div>
    </button>
  );
}
