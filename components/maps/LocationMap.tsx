"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { setOptions, importLibrary } from "@googlemaps/js-api-loader";
import { MapContainer, TileLayer, Marker, Circle, useMapEvents } from "react-leaflet";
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

interface GoogleMapsWindow extends Window {
  google?: {
    maps?: {
      Marker: typeof google.maps.Marker;
      SymbolPath: typeof google.maps.SymbolPath;
    };
  };
  gm_authFailure?: () => void;
}

let googleMapsOptionsInitialized = false;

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
    map.flyTo([position.lat, position.lng], Math.max(map.getZoom(), 13), {
      duration: 0.5,
    });
  }, [position.lat, position.lng, map]);

  return null;
}

function GoogleInteractiveMap({
  center,
  onChange,
  storeLocation,
  radiusKm,
  heightClassName,
  onFailure,
}: LocationMapProps & { onFailure: () => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const markerRef = useRef<google.maps.Marker | null>(null);
  const storeMarkerRef = useRef<google.maps.Marker | null>(null);
  const circleRef = useRef<google.maps.Circle | null>(null);
  const onChangeRef = useRef(onChange);
  const onFailureRef = useRef(onFailure);

  useEffect(() => {
    onChangeRef.current = onChange;
    onFailureRef.current = onFailure;
  }, [onChange, onFailure]);

  useEffect(() => {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    if (!apiKey) {
      onFailureRef.current();
      return;
    }

    let cancelled = false;
    const gWindow = window as GoogleMapsWindow;

    const handleAuthFailure = () => {
      if (!cancelled) onFailureRef.current();
    };
    gWindow.gm_authFailure = handleAuthFailure;

    if (!googleMapsOptionsInitialized) {
      setOptions({
        key: apiKey,
        v: "weekly",
      });
      googleMapsOptionsInitialized = true;
    }

    importLibrary("maps")
      .then((mapsLib) => {
        if (cancelled || !containerRef.current) return;
        const { Map, Circle } = mapsLib;
        const gMaps = gWindow.google?.maps;
        if (!gMaps) {
          onFailureRef.current();
          return;
        }
        const { Marker, SymbolPath } = gMaps;

        const map = new Map(containerRef.current, {
          center,
          zoom: radiusKm && radiusKm >= 15 ? 11 : 14,
          streetViewControl: false,
          mapTypeControl: false,
          fullscreenControl: false,
        });

        const marker = new Marker({
          position: center,
          map,
          draggable: true,
          title: "Selected location",
        });

        marker.addListener("dragend", () => {
          const pos = marker.getPosition();
          if (pos) {
            onChangeRef.current({ lat: pos.lat(), lng: pos.lng() });
          }
        });

        map.addListener("click", (e: google.maps.MapMouseEvent) => {
          if (e.latLng) {
            const next = { lat: e.latLng.lat(), lng: e.latLng.lng() };
            marker.setPosition(next);
            onChangeRef.current(next);
          }
        });

        if (storeLocation) {
          storeMarkerRef.current = new Marker({
            position: storeLocation,
            map,
            title: "Sreedhar Store",
            icon: {
              path: SymbolPath.CIRCLE,
              scale: 9,
              fillColor: "#16a34a",
              fillOpacity: 1,
              strokeColor: "#ffffff",
              strokeWeight: 2,
            },
          });
        }

        if (storeLocation && radiusKm && radiusKm > 0) {
          circleRef.current = new Circle({
            map,
            center: storeLocation,
            radius: radiusKm * 1000,
            fillColor: "#16a34a",
            fillOpacity: 0.08,
            strokeColor: "#16a34a",
            strokeOpacity: 0.65,
            strokeWeight: 2,
            clickable: false,
          });
        }

        mapRef.current = map;
        markerRef.current = marker;
      })
      .catch(() => {
        if (!cancelled) onFailureRef.current();
      });

    return () => {
      cancelled = true;
      if (gWindow.gm_authFailure === handleAuthFailure) {
        delete gWindow.gm_authFailure;
      }
      markerRef.current?.setMap(null);
      storeMarkerRef.current?.setMap(null);
      circleRef.current?.setMap(null);
      mapRef.current = null;
    };
    // Initialize map once; prop changes sync in effects below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const centerLat = center.lat;
  const centerLng = center.lng;
  useEffect(() => {
    if (markerRef.current && mapRef.current) {
      const next = { lat: centerLat, lng: centerLng };
      markerRef.current.setPosition(next);
      mapRef.current.panTo(next);
    }
  }, [centerLat, centerLng]);

  const storeLat = storeLocation?.lat;
  const storeLng = storeLocation?.lng;
  useEffect(() => {
    if (
      storeLat !== undefined &&
      storeLng !== undefined &&
      circleRef.current &&
      radiusKm &&
      radiusKm > 0
    ) {
      circleRef.current.setCenter({ lat: storeLat, lng: storeLng });
      circleRef.current.setRadius(radiusKm * 1000);
    }
    if (storeLat !== undefined && storeLng !== undefined && storeMarkerRef.current) {
      storeMarkerRef.current.setPosition({ lat: storeLat, lng: storeLng });
    }
  }, [storeLat, storeLng, radiusKm]);

  return <div ref={containerRef} className={heightClassName || "h-64 w-full"} />;
}

export function LocationMap({
  center,
  onChange,
  storeLocation,
  radiusKm,
  heightClassName = "h-64 w-full",
}: LocationMapProps) {
  const [useFallback, setUseFallback] = useState(
    !process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
  );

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

  if (!useFallback) {
    return (
      <div
        className={`relative w-full overflow-hidden rounded-lg border border-neutral-200 bg-neutral-100 ${heightClassName}`}
      >
        <GoogleInteractiveMap
          center={center}
          onChange={onChange}
          storeLocation={storeLocation}
          radiusKm={radiusKm}
          heightClassName="h-full w-full"
          onFailure={() => setUseFallback(true)}
        />
      </div>
    );
  }

  return (
    <div
      className={`relative z-0 w-full overflow-hidden rounded-lg border border-neutral-200 bg-neutral-100 ${heightClassName}`}
    >
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={radiusKm && radiusKm >= 15 ? 11 : 14}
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
