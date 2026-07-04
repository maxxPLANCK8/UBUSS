"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import turfDistance from "@turf/distance";

import {
  MAPBOX_ACCESS_TOKEN,
  MAPBOX_STYLE,
  NAIROBI_CENTER,
} from "@/lib/mapbox";
import { createSupabaseBrowserClient } from "@/lib/supabase";

const STOP_SOURCE_ID = "stop-source";
const STOP_LAYER_ID = "stop-layer";
const BUS_SOURCE_ID = "bus-source";
const BUS_LAYER_ID = "bus-layer";

type BusTrackerProps = {
  busId: string;
  busPlateNumber: string;
  childStopId: string;
  routeName: string;
  stopName: string;
  onStatusChange?: (status: {
    etaLabel: string;
    hasEta: boolean;
    isArriving: boolean;
  }) => void;
};

type Point = {
  lng: number;
  lat: number;
};

type LocationPayload =
  | Point
  | { longitude: number; latitude: number }
  | { coordinates: [number, number] }
  | { type: "Point"; coordinates: [number, number] }
  | string
  | null
  | undefined;

function parseLocation(location: LocationPayload): Point | null {
  if (!location) {
    return null;
  }

  if (typeof location === "string") {
    const match = location.match(
      /POINT\s*\(\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\)/i,
    );
    if (!match) {
      return null;
    }

    return {
      lng: Number(match[1]),
      lat: Number(match[2]),
    };
  }

  if ("lng" in location && "lat" in location) {
    return {
      lng: Number(location.lng),
      lat: Number(location.lat),
    };
  }

  if ("longitude" in location && "latitude" in location) {
    return {
      lng: Number(location.longitude),
      lat: Number(location.latitude),
    };
  }

  if ("coordinates" in location && Array.isArray(location.coordinates)) {
    const [lng, lat] = location.coordinates;
    return {
      lng: Number(lng),
      lat: Number(lat),
    };
  }

  return null;
}

function isValidPoint(point: Point | null): point is Point {
  return (
    point !== null && Number.isFinite(point.lng) && Number.isFinite(point.lat)
  );
}

function hasStrictCoordinates(point: Point | null): point is Point {
  return (
    point !== null &&
    typeof point.lng === "number" &&
    typeof point.lat === "number" &&
    isFinite(point.lng) &&
    isFinite(point.lat)
  );
}

function createFeatureCollection(
  point: Point | null,
): GeoJSON.FeatureCollection {
  if (!hasStrictCoordinates(point)) {
    return {
      type: "FeatureCollection",
      features: [],
    };
  }

  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {},
        geometry: {
          type: "Point",
          coordinates: [point.lng, point.lat],
        },
      },
    ],
  };
}

function updateGeoJsonSource(
  map: mapboxgl.Map,
  sourceId: string,
  point: Point | null,
) {
  const source = map.getSource(sourceId) as mapboxgl.GeoJSONSource | undefined;
  source?.setData(createFeatureCollection(point));
}

export function BusTracker({
  busId,
  busPlateNumber,
  childStopId,
  routeName,
  stopName,
  onStatusChange,
}: BusTrackerProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);

  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [busPosition, setBusPosition] = useState<Point | null>(null);
  const [stopPosition, setStopPosition] = useState<Point | null>(null);
  const [error, setError] = useState<string | null>(null);

  const eta = useMemo(() => {
    if (!isValidPoint(busPosition) || !isValidPoint(stopPosition)) {
      return null;
    }

    const kilometers = turfDistance(
      [busPosition.lng, busPosition.lat],
      [stopPosition.lng, stopPosition.lat],
      { units: "kilometers" },
    );

    return {
      distanceKm: kilometers,
      minutes: Math.max(1, Math.round((kilometers / 30) * 60)),
    };
  }, [busPosition, stopPosition]);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) {
      return;
    }

    if (!MAPBOX_ACCESS_TOKEN) {
      setError("Missing NEXT_PUBLIC_MAPBOX_TOKEN");
      return;
    }

    mapboxgl.accessToken = MAPBOX_ACCESS_TOKEN;

    mapRef.current = new mapboxgl.Map({
      container: mapContainerRef.current,
      style: MAPBOX_STYLE,
      center: NAIROBI_CENTER,
      zoom: 13,
    });

    mapRef.current.once("load", () => {
      mapRef.current?.resize();
    });

    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function fetchStopLocation() {
      setError(null);

      const { data, error: stopError } = await supabase
        .from("stops")
        .select("location")
        .eq("id", childStopId)
        .single();

      if (!isMounted) {
        return;
      }

      if (stopError) {
        setError(stopError.message);
        setStopPosition(null);
        return;
      }

      const point = parseLocation(data?.location as LocationPayload);
      if (!isValidPoint(point)) {
        setError("Child stop location is missing or invalid.");
        setStopPosition(null);
        return;
      }

      setStopPosition(point);
    }

    void fetchStopLocation();

    return () => {
      isMounted = false;
    };
  }, [childStopId, supabase]);

  useEffect(() => {
    const channel = supabase
      .channel(`bus-location-${busId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "bus_locations",
          filter: `bus_id=eq.${busId}`,
        },
        (payload) => {
          const point = parseLocation(payload.new.location as LocationPayload);

          if (isValidPoint(point)) {
            setBusPosition(point);
          }
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [busId, supabase]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    const setupLayersAndUpdateData = () => {
      if (!map.getSource(STOP_SOURCE_ID)) {
        map.addSource(STOP_SOURCE_ID, {
          type: "geojson",
          data: createFeatureCollection(null),
        });
      }

      if (!map.getLayer(STOP_LAYER_ID)) {
        map.addLayer({
          id: STOP_LAYER_ID,
          type: "circle",
          source: STOP_SOURCE_ID,
          paint: {
            "circle-color": "#F59E0B",
            "circle-radius": 10,
            "circle-stroke-color": "#FFFFFF",
            "circle-stroke-width": 2,
          },
        });
      }

      if (!map.getSource(BUS_SOURCE_ID)) {
        map.addSource(BUS_SOURCE_ID, {
          type: "geojson",
          data: createFeatureCollection(null),
        });
      }

      if (!map.getLayer(BUS_LAYER_ID)) {
        map.addLayer({
          id: BUS_LAYER_ID,
          type: "circle",
          source: BUS_SOURCE_ID,
          paint: {
            "circle-color": "#3B82F6",
            "circle-radius": 8,
            "circle-stroke-color": "#FFFFFF",
            "circle-stroke-width": 2,
          },
        });
      }

      updateGeoJsonSource(map, STOP_SOURCE_ID, stopPosition);
      updateGeoJsonSource(map, BUS_SOURCE_ID, busPosition);
    };

    if (map.isStyleLoaded()) {
      setupLayersAndUpdateData();
    } else {
      map.once("load", setupLayersAndUpdateData);
    }
  }, [busPosition, stopPosition]);

  const etaLabel = eta
    ? eta.distanceKm <= 0.8
      ? "Bus is arriving!"
      : `~${eta.minutes} mins away`
    : "Waiting for bus location...";

  useEffect(() => {
    onStatusChange?.({
      etaLabel,
      hasEta: Boolean(eta),
      isArriving: Boolean(eta && eta.distanceKm <= 0.8),
    });
  }, [eta, etaLabel, onStatusChange]);

  return (
    <div
      aria-label={`${busPlateNumber} on ${routeName} toward ${stopName}`}
      className="absolute inset-0 z-0 overflow-hidden bg-slate-950"
    >
      <div
        ref={mapContainerRef}
        className="h-screen w-screen"
        style={{ height: "100%", width: "100%" }}
      />

      <div className="pointer-events-none absolute left-1/2 top-24 z-10 -translate-x-1/2 rounded-full bg-[#0A0F1E]/82 px-4 py-2 text-center text-sm font-black text-white shadow-2xl shadow-black/30 backdrop-blur-md sm:top-28">
        {etaLabel}
      </div>

      {error ? (
        <div className="absolute bottom-40 left-4 right-4 z-20 rounded-2xl border border-red-400/20 bg-red-500/95 px-4 py-3 text-sm font-bold text-white shadow-xl shadow-black/20 sm:bottom-44 sm:left-1/2 sm:right-auto sm:w-[24rem] sm:-translate-x-1/2">
          {error}
        </div>
      ) : null}
    </div>
  );
}
