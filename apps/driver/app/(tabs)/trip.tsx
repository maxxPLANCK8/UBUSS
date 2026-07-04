import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { useLocalSearchParams, useRouter } from "expo-router";

import { useLocationBroadcast } from "../../hooks/useLocationBroadcast";
import { supabase } from "../../lib/supabase";

const NAVY = "#0A0F1E";
const BLUE = "#3B82F6";
const RED = "#EF4444";
const GREEN = "#22C55E";
const WHITE = "#FFFFFF";

type TripRouteRow = {
  routes?: { name?: string | null } | { name?: string | null }[] | null;
};

function getRouteParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : (value ?? "");
}

function getRouteName(row: TripRouteRow | null) {
  const route = Array.isArray(row?.routes) ? row?.routes[0] : row?.routes;
  return route?.name?.trim() || "Active route";
}

export default function ActiveTripScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    busId?: string | string[];
    tripId?: string | string[];
  }>();

  const busId = useMemo(() => getRouteParam(params.busId), [params.busId]);
  const tripId = useMemo(() => getRouteParam(params.tripId), [params.tripId]);

  const [isActive, setIsActive] = useState(true);
  const [routeName, setRouteName] = useState("Loading route...");
  const [isEndingTrip, setIsEndingTrip] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  const { error, isBroadcasting, stopBroadcasting } = useLocationBroadcast({
    busId,
    tripId,
    isActive,
  });

  useEffect(() => {
    let isMounted = true;

    async function fetchRouteName() {
      if (!tripId) {
        setRouteName("Active route");
        setRouteError("Missing trip ID.");
        return;
      }

      const { data, error: tripError } = await supabase
        .from("trips")
        .select("routes(name)")
        .eq("id", tripId)
        .single();

      if (!isMounted) {
        return;
      }

      if (tripError) {
        setRouteName("Active route");
        setRouteError(tripError.message);
        return;
      }

      setRouteName(getRouteName(data as TripRouteRow | null));
      setRouteError(null);
    }

    void fetchRouteName();

    return () => {
      isMounted = false;
    };
  }, [tripId]);

  const handleEndTrip = useCallback(async () => {
    if (isEndingTrip) {
      return;
    }

    setIsEndingTrip(true);
    setIsActive(false);

    try {
      await stopBroadcasting();

      if (tripId) {
        const { error: updateError } = await supabase
          .from("trips")
          .update({
            status: "completed",
            ended_at: new Date().toISOString(),
          })
          .eq("id", tripId);

        if (updateError) {
          throw updateError;
        }
      }

      router.replace("/");
    } catch (endTripError) {
      setIsActive(true);
      const message =
        endTripError instanceof Error
          ? endTripError.message
          : "Could not end the trip. Please try again.";
      Alert.alert("End trip failed", message);
    } finally {
      setIsEndingTrip(false);
    }
  }, [isEndingTrip, router, stopBroadcasting, tripId]);

  const isLive = isActive && isBroadcasting;

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="light" />

      <View style={styles.content}>
        <View style={styles.topSection}>
          <View style={[styles.livePill, !isLive && styles.inactivePill]}>
            <View style={[styles.liveDot, !isLive && styles.inactiveDot]} />
            <Text style={styles.livePillText}>
              {isLive ? "Live" : "Starting"}
            </Text>
          </View>
        </View>

        <View style={styles.statusCard}>
          <Text style={styles.routeLabel}>Active Route</Text>
          <Text style={styles.routeName}>{routeName}</Text>

          {error || routeError ? (
            <Text style={styles.supportingError}>{error ?? routeError}</Text>
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          disabled={isEndingTrip}
          onPress={handleEndTrip}
          style={({ pressed }) => [
            styles.endTripButton,
            pressed && !isEndingTrip ? styles.endTripButtonPressed : null,
            isEndingTrip ? styles.endTripButtonDisabled : null,
          ]}
        >
          {isEndingTrip ? (
            <ActivityIndicator color={WHITE} />
          ) : (
            <Text style={styles.endTripButtonText}>End Trip</Text>
          )}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: NAVY,
  },
  content: {
    flex: 1,
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingVertical: 24,
  },
  topSection: {
    alignItems: "center",
  },
  livePill: {
    alignItems: "center",
    backgroundColor: "rgba(34, 197, 94, 0.14)",
    borderColor: "rgba(34, 197, 94, 0.35)",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  inactivePill: {
    backgroundColor: "rgba(59, 130, 246, 0.14)",
    borderColor: "rgba(59, 130, 246, 0.35)",
  },
  liveDot: {
    backgroundColor: GREEN,
    borderRadius: 999,
    height: 8,
    width: 8,
  },
  inactiveDot: {
    backgroundColor: BLUE,
  },
  livePillText: {
    color: WHITE,
    fontSize: 14,
    fontWeight: "900",
  },
  statusCard: {
    alignItems: "center",
    alignSelf: "stretch",
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderColor: "rgba(255, 255, 255, 0.12)",
    borderRadius: 28,
    borderWidth: 1,
    paddingHorizontal: 24,
    paddingVertical: 44,
  },
  routeLabel: {
    color: "rgba(255, 255, 255, 0.58)",
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginBottom: 12,
    textTransform: "uppercase",
  },
  routeName: {
    color: WHITE,
    fontSize: 36,
    fontWeight: "900",
    lineHeight: 42,
    textAlign: "center",
  },
  supportingError: {
    color: "#FCA5A5",
    fontSize: 13,
    lineHeight: 18,
    marginTop: 18,
    textAlign: "center",
  },
  endTripButton: {
    alignItems: "center",
    backgroundColor: RED,
    borderRadius: 22,
    minHeight: 84,
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  endTripButtonPressed: {
    opacity: 0.84,
    transform: [{ scale: 0.99 }],
  },
  endTripButtonDisabled: {
    opacity: 0.7,
  },
  endTripButtonText: {
    color: WHITE,
    fontSize: 24,
    fontWeight: "900",
  },
});
