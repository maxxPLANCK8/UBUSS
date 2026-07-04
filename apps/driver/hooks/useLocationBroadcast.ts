import { useCallback, useEffect, useState } from "react";

import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";

import { supabase } from "../lib/supabase";

const LOCATION_TASK_NAME = "ubus-driver-location-broadcast";
const BROADCAST_CONTEXT_KEY = "ubus-location-broadcast-context";

type LocationTaskData = {
  locations: Location.LocationObject[];
};

type BroadcastContext = {
  busId: string;
  tripId: string;
};

type UseLocationBroadcastParams = {
  busId: string;
  tripId: string;
  isActive: boolean;
};

/**
 * Reads the active trip context from persistent storage because background
 * tasks may run after the React component and JavaScript process are suspended.
 */
async function getBroadcastContext(): Promise<BroadcastContext | null> {
  const storedContext = await AsyncStorage.getItem(BROADCAST_CONTEXT_KEY);
  return storedContext ? (JSON.parse(storedContext) as BroadcastContext) : null;
}

if (!TaskManager.isTaskDefined(LOCATION_TASK_NAME)) {
  TaskManager.defineTask<LocationTaskData>(
    LOCATION_TASK_NAME,
    async ({ data, error }) => {
      if (error || !data?.locations?.length) {
        return;
      }

      const context = await getBroadcastContext();
      if (!context) {
        return;
      }

      const position = data.locations[data.locations.length - 1];
      const { error: insertError } = await supabase
        .from("bus_locations")
        .insert({
          bus_id: context.busId,
          trip_id: context.tripId,
          location: {
            type: "Point",
            coordinates: [position.coords.longitude, position.coords.latitude],
          },
          speed: position.coords.speed ?? 0,
          heading: position.coords.heading ?? 0,
          recorded_at: new Date().toISOString(),
        });

      if (insertError) {
        console.error("Failed to broadcast bus location:", insertError.message);
      }
    },
  );
}

export function useLocationBroadcast({
  busId,
  tripId,
  isActive,
}: UseLocationBroadcastParams) {
  const [hasPermission, setHasPermission] = useState(false);
  const [isBroadcasting, setIsBroadcasting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const requestPermissions = useCallback(async () => {
    setError(null);

    const foreground = await Location.requestForegroundPermissionsAsync();
    if (foreground.status !== Location.PermissionStatus.GRANTED) {
      setHasPermission(false);
      setError(
        "Location permission is required to broadcast the bus position.",
      );
      return false;
    }

    const background = await Location.requestBackgroundPermissionsAsync();
    if (background.status !== Location.PermissionStatus.GRANTED) {
      setHasPermission(false);
      setError(
        "Background location permission is required to broadcast while the app is minimized.",
      );
      return false;
    }

    setHasPermission(true);
    return true;
  }, []);

  const stopBroadcasting = useCallback(async () => {
    if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME)) {
      await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
    }

    await AsyncStorage.removeItem(BROADCAST_CONTEXT_KEY);
    setIsBroadcasting(false);
  }, []);

  const startBroadcasting = useCallback(async () => {
    if (!busId || !tripId) {
      setError("A bus ID and trip ID are required to broadcast location.");
      return;
    }

    const permissionGranted = hasPermission || (await requestPermissions());
    if (!permissionGranted) {
      return;
    }

    await AsyncStorage.setItem(
      BROADCAST_CONTEXT_KEY,
      JSON.stringify({ busId, tripId } satisfies BroadcastContext),
    );

    if (!(await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME))) {
      await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
        accuracy: Location.Accuracy.High,
        timeInterval: 5000,
        deferredUpdatesInterval: 5000,
        distanceInterval: 0,
        pausesUpdatesAutomatically: false,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: "UBUS trip tracking",
          notificationBody:
            "Broadcasting the bus location to assigned parents.",
          notificationColor: "#3B82F6",
        },
      });
    }

    setIsBroadcasting(true);
  }, [busId, hasPermission, requestPermissions, tripId]);

  useEffect(() => {
    void requestPermissions();
  }, [requestPermissions]);

  useEffect(() => {
    if (isActive) {
      void startBroadcasting();
    } else {
      void stopBroadcasting();
    }
  }, [isActive, startBroadcasting, stopBroadcasting]);

  return {
    error,
    hasPermission,
    isBroadcasting,
    requestPermissions,
    startBroadcasting,
    stopBroadcasting,
  };
}
