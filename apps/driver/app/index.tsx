import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { useRouter } from "expo-router";

import { supabase } from "../lib/supabase";

const NAVY = "#0A0F1E";
const BLUE = "#3B82F6";
const WHITE = "#FFFFFF";
const GREEN = "#22C55E";
const GREY = "#64748B";
const RED = "#EF4444";

type TripStatus = "pending" | "active";

type DriverRow = {
  id?: string;
  name?: string | null;
  full_name?: string | null;
};

type JoinedName = { name?: string | null } | { name?: string | null }[] | null;
type JoinedBus =
  | { plate_number?: string | null }
  | { plate_number?: string | null }[]
  | null;

type TripRow = {
  id?: string;
  bus_id?: string | null;
  status?: string | null;
  routes?: JoinedName;
  buses?: JoinedBus;
};

type TripSummary = {
  id: string;
  busId: string;
  status: TripStatus;
  routeName: string;
  plateNumber: string;
};

function getFirstJoin<T>(value: T | T[] | null | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function getDriverName(driver: DriverRow | null) {
  return driver?.name?.trim() || driver?.full_name?.trim() || "Driver";
}

function normalizeTrip(row: TripRow | null): TripSummary | null {
  if (!row?.id || !row.bus_id) {
    return null;
  }

  const status = row.status === "active" ? "active" : "pending";
  const route = getFirstJoin(row.routes);
  const bus = getFirstJoin(row.buses);

  return {
    id: row.id,
    busId: row.bus_id,
    status,
    routeName: route?.name?.trim() || "Assigned route",
    plateNumber: bus?.plate_number?.trim() || "Assigned bus",
  };
}

export default function DriverHomeScreen() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [driverName, setDriverName] = useState("Driver");
  const [trip, setTrip] = useState<TripSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canStartTrip = Boolean(trip && trip.status !== "active");
  const actionLabel = trip?.status === "active" ? "Resume Trip" : "Start Trip";

  const statusStyles = useMemo(
    () =>
      trip?.status === "active"
        ? [styles.statusPill, styles.activeStatusPill]
        : [styles.statusPill, styles.pendingStatusPill],
    [trip?.status],
  );

  const loadHome = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      setIsSignedIn(false);
      setIsLoading(false);
      return;
    }

    setIsSignedIn(true);

    const { data: driver, error: driverError } = await supabase
      .from("drivers")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();

    if (driverError) {
      setError(driverError.message);
      setIsLoading(false);
      return;
    }

    const driverRow = driver as DriverRow | null;
    if (!driverRow?.id) {
      setDriverName("Driver");
      setTrip(null);
      setError("Driver account not found.");
      setIsLoading(false);
      return;
    }

    setDriverName(getDriverName(driverRow));

    const { data: tripRow, error: tripError } = await supabase
      .from("trips")
      .select("*, routes(name), buses(plate_number)")
      .eq("driver_id", driverRow.id)
      .in("status", ["pending", "active"])
      .order("status", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (tripError) {
      setError(tripError.message);
      setTrip(null);
      setIsLoading(false);
      return;
    }

    setTrip(normalizeTrip(tripRow as TripRow | null));
    setIsLoading(false);
  }, []);

  useEffect(() => {
    void loadHome();
  }, [loadHome]);

  const handleSignOut = useCallback(async () => {
    await supabase.auth.signOut();
    setIsSignedIn(false);
    setTrip(null);
    router.replace("/auth");
  }, [router]);

  const handleStartTrip = useCallback(() => {
    if (!trip || trip.status === "active") {
      return;
    }

    router.push({
      pathname: "/trip",
      params: {
        busId: trip.busId,
        tripId: trip.id,
      },
    });
  }, [router, trip]);

  if (isLoading) {
    return (
      <SafeAreaView style={styles.screen}>
        <StatusBar style="light" />
        <View style={styles.centeredState}>
          <ActivityIndicator color={BLUE} size="large" />
          <Text style={styles.stateText}>Loading driver home...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!isSignedIn) {
    return (
      <SafeAreaView style={styles.screen}>
        <StatusBar style="light" />
        <View style={styles.centeredState}>
          <Text style={styles.logo}>UBUS</Text>
          <Text style={styles.authTitle}>Please sign in</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/auth")}
            style={({ pressed }) => [
              styles.primaryButton,
              pressed ? styles.buttonPressed : null,
            ]}
          >
            <Text style={styles.primaryButtonText}>Go to sign in</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="light" />

      <View style={styles.content}>
        <View style={styles.header}>
          <Text style={styles.logo}>UBUS</Text>
          <Pressable
            accessibilityRole="button"
            onPress={handleSignOut}
            style={({ pressed }) => [
              styles.signOutButton,
              pressed ? styles.buttonPressed : null,
            ]}
          >
            <Text style={styles.signOutText}>Sign out</Text>
          </Pressable>
        </View>

        <View style={styles.middle}>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Driver</Text>
            <Text style={styles.driverName}>{driverName}</Text>

            {trip ? (
              <>
                <View style={styles.detailGroup}>
                  <Text style={styles.detailLabel}>Assigned Route</Text>
                  <Text style={styles.detailValue}>{trip.routeName}</Text>
                </View>

                <View style={styles.detailGroup}>
                  <Text style={styles.detailLabel}>Bus</Text>
                  <Text style={styles.detailValue}>{trip.plateNumber}</Text>
                </View>

                <View style={styles.statusRow}>
                  <Text style={styles.detailLabel}>Trip Status</Text>
                  <View style={statusStyles}>
                    <Text style={styles.statusText}>{trip.status}</Text>
                  </View>
                </View>
              </>
            ) : (
              <View style={styles.emptyTripBox}>
                <Text style={styles.emptyTripText}>
                  No trip assigned for today
                </Text>
              </View>
            )}

            {error ? <Text style={styles.errorText}>{error}</Text> : null}
          </View>
        </View>

        <Pressable
          accessibilityRole="button"
          disabled={!canStartTrip}
          onPress={handleStartTrip}
          style={({ pressed }) => [
            styles.primaryButton,
            !canStartTrip ? styles.disabledButton : null,
            pressed && canStartTrip ? styles.buttonPressed : null,
          ]}
        >
          <Text style={styles.primaryButtonText}>{actionLabel}</Text>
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
    paddingVertical: 28,
  },
  header: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  logo: {
    color: BLUE,
    fontSize: 26,
    fontWeight: "900",
    letterSpacing: 1.5,
  },
  signOutButton: {
    borderColor: "rgba(255, 255, 255, 0.18)",
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  signOutText: {
    color: WHITE,
    fontSize: 14,
    fontWeight: "700",
  },
  middle: {
    justifyContent: "center",
  },
  card: {
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderColor: "rgba(255, 255, 255, 0.12)",
    borderRadius: 32,
    borderWidth: 1,
    paddingHorizontal: 24,
    paddingVertical: 30,
  },
  cardLabel: {
    color: "rgba(255, 255, 255, 0.52)",
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginBottom: 8,
    textTransform: "uppercase",
  },
  driverName: {
    color: WHITE,
    fontSize: 30,
    fontWeight: "900",
    lineHeight: 36,
    marginBottom: 28,
  },
  detailGroup: {
    marginBottom: 22,
  },
  detailLabel: {
    color: "rgba(255, 255, 255, 0.52)",
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 6,
  },
  detailValue: {
    color: WHITE,
    fontSize: 22,
    fontWeight: "800",
  },
  statusRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  pendingStatusPill: {
    backgroundColor: GREY,
  },
  activeStatusPill: {
    backgroundColor: GREEN,
  },
  statusText: {
    color: WHITE,
    fontSize: 13,
    fontWeight: "900",
    textTransform: "uppercase",
  },
  emptyTripBox: {
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: 22,
  },
  emptyTripText: {
    color: "rgba(255, 255, 255, 0.78)",
    fontSize: 18,
    fontWeight: "700",
    lineHeight: 25,
    textAlign: "center",
  },
  errorText: {
    color: RED,
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 19,
    marginTop: 20,
  },
  primaryButton: {
    alignItems: "center",
    backgroundColor: BLUE,
    borderRadius: 18,
    justifyContent: "center",
    minHeight: 62,
    paddingHorizontal: 20,
  },
  disabledButton: {
    opacity: 0.42,
  },
  buttonPressed: {
    opacity: 0.84,
    transform: [{ scale: 0.99 }],
  },
  primaryButtonText: {
    color: WHITE,
    fontSize: 18,
    fontWeight: "900",
  },
  centeredState: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  stateText: {
    color: "rgba(255, 255, 255, 0.72)",
    fontSize: 16,
    fontWeight: "700",
    marginTop: 16,
  },
  authTitle: {
    color: WHITE,
    fontSize: 30,
    fontWeight: "900",
    marginBottom: 28,
    marginTop: 18,
  },
});
