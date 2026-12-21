"use client";

import React, { useEffect, useMemo } from "react";
import { MapContainer, TileLayer, Marker, Circle, CircleMarker, useMapEvents } from "react-leaflet";
import type { LeafletEvent } from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet-defaulticon-compatibility";
import "leaflet-defaulticon-compatibility/dist/leaflet-defaulticon-compatibility.css";

interface LatLng {
  lat: number;
  lng: number;
}

interface LocationMapProps {
  center: LatLng;
  onChange: (pos: LatLng) => void;
  storeLocation?: LatLng | null;
  radiusKm?: number;
  heightClassName?: string;
}

function LeafletEvents({
  position,
  onChange,
}: {
  position: LatLng;
  onChange: (pos: LatLng) => void;
}) {
  const map = useMapEvents({
    click(e) {
      onChange({ lat: e.latlng.lat, lng: e.latlng.lng });
    },
  });

  useEffect(() => {
    map.flyTo([position.lat, position.lng], Math.max(map.getZoom(), 12), {
      duration: 0.4,
    });
  }, [position.lat, position.lng, map]);

  return null;
}

export function LocationMap({
  center,
  onChange,
  storeLocation,
  radiusKm,
  heightClassName = "h-64 w-full",
}: LocationMapProps) {
  const markerHandlers = useMemo(
    () => ({
      dragend(e: LeafletEvent) {
        const marker = e.target as { getLatLng?: () => { lat: number; lng: number } };
        const pos = marker?.getLatLng?.();
        if (pos) {
          onChange({ lat: pos.lat, lng: pos.lng });
        }
      },
    }),
    [onChange]
  );

  return (
    <div
      className={`relative z-0 w-full overflow-hidden rounded-lg border border-neutral-200 bg-neutral-100 ${heightClassName}`}
    >
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={radiusKm && radiusKm >= 15 ? 10 : 14}
        scrollWheelZoom={true}
        className="h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {storeLocation && radiusKm && radiusKm > 0 && (
          <Circle
            center={[storeLocation.lat, storeLocation.lng]}
            radius={radiusKm * 1000}
            pathOptions={{
              color: "#16a34a",
              fillColor: "#16a34a",
              fillOpacity: 0.08,
              weight: 2,
            }}
          />
        )}
        {storeLocation && (
          <CircleMarker
            center={[storeLocation.lat, storeLocation.lng]}
            radius={7}
            pathOptions={{
              color: "#ffffff",
              fillColor: "#16a34a",
              fillOpacity: 1,
              weight: 2,
            }}
          />
        )}
        <Marker
          position={[center.lat, center.lng]}
          draggable={true}
          eventHandlers={markerHandlers}
        />
        <LeafletEvents position={center} onChange={onChange} />
      </MapContainer>
    </div>
  );
}
