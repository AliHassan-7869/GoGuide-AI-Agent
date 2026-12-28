import { useFonts } from "expo-font";
import { Stack, usePathname } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { View, Platform, StyleSheet, useWindowDimensions, LogBox } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, initialWindowMetrics } from "react-native-safe-area-context";
import { useTheme } from "../Components/constants/theme";
import { CreateTripProvider } from "../context/CreateTripContext";
import { ErrorBoundary } from "../Components/ErrorBoundary";
import { installAndroidTextDefaults } from "../Components/utils/androidTextDefaults";
import { installWebAlert } from "../Components/utils/webAlert";
import { titleForPath } from "../Components/utils/pageTitles";
import { installErrorTelemetry } from "../Components/utils/errorTelemetry";
import { warmUpBackend } from "../Configs/AiModel";
import { GestureHandlerRootView } from "react-native-gesture-handler";

if (!__DEV__) {
  LogBox.ignoreAllLogs(true);
}

installAndroidTextDefaults();
installWebAlert();
installErrorTelemetry();
SplashScreen.preventAutoHideAsync().catch(() => {});

function AppContent() {
  const { width } = useWindowDimensions();
  const theme = useTheme();
  const pathname = usePathname();

  // Wake the backend early (free hosting sleeps when idle) so the first AI request is fast.
  useEffect(() => {
    warmUpBackend();
  }, []);

  // Web only: a page-specific browser tab title (set after mount, so it never affects hydration)
  useEffect(() => {
    if (Platform.OS === "web" && typeof document !== "undefined") document.title = titleForPath(pathname);
  }, [pathname]);

  const isDesktopWeb = Platform.OS === "web" && width >= 1024;
  const isLanding = pathname === "/";

  const stack = (
    <>
      <StatusBar style={theme.isDark ? "light" : "dark"} translucent backgroundColor="transparent" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="create-trip/search-place" options={{ headerShown: false }} />
        <Stack.Screen name="create-trip/select-traveler" options={{ headerShown: false }} />
        <Stack.Screen name="create-trip/interest-page" options={{ headerShown: false }} />
        <Stack.Screen name="create-trip/select-dates" options={{ headerShown: false }} />
        <Stack.Screen name="create-trip/select-budget" options={{ headerShown: false }} />
        <Stack.Screen name="create-trip/review-trip" options={{ headerShown: false }} />
        <Stack.Screen name="create-trip/trip-summer" options={{ headerShown: false }} />
        <Stack.Screen name="create-trip/generate-trip" options={{ headerShown: false }} />
        <Stack.Screen name="auth/sign-in/index" options={{ headerShown: false }} />
        <Stack.Screen name="auth/sign-up/index" options={{ headerShown: false }} />
        <Stack.Screen name="edit-profile" options={{ headerShown: false }} />
        <Stack.Screen name="preferences" options={{ headerShown: false }} />
        <Stack.Screen name="help-center" options={{ headerShown: false }} />
        <Stack.Screen name="emergency-info" options={{ headerShown: false }} />
        <Stack.Screen name="feedback" options={{ headerShown: false }} />
        <Stack.Screen name="my-bookings" options={{ headerShown: false }} />
        <Stack.Screen name="packing-checklist" options={{ headerShown: false }} />
        <Stack.Screen name="cities" options={{ headerShown: false }} />
        <Stack.Screen name="beaches" options={{ headerShown: false }} />
        <Stack.Screen name="mountains" options={{ headerShown: false }} />
        <Stack.Screen name="forest" options={{ headerShown: false }} />
        <Stack.Screen name="camping" options={{ headerShown: false }} />
        <Stack.Screen name="safety-alerts" options={{ headerShown: false }} />
        <Stack.Screen name="explore" options={{ headerShown: false }} />
        <Stack.Screen name="location" options={{ headerShown: false }} />
        <Stack.Screen name="trip" options={{ headerShown: false }} />
        <Stack.Screen name="my-trips" options={{ headerShown: false }} />
        <Stack.Screen name="favourites" options={{ headerShown: false }} />
        <Stack.Screen name="paywall" options={{ headerShown: false }} />
        <Stack.Screen name="privacy-policy" options={{ headerShown: false }} />
        <Stack.Screen name="terms-of-service" options={{ headerShown: false }} />
      </Stack>
    </>
  );

  if (isDesktopWeb && !isLanding) {
    return (
      <View style={[styles.webOuter, { backgroundColor: theme.bg }]}>
        <View
          style={[
            styles.webContainer,
            { backgroundColor: theme.bg },
          ]}
        >
          {stack}
        </View>
      </View>
    );
  }

  // On Mobile Web, wrap in a fixed viewport-height flex container so inner ScrollViews scroll while bottom tabs stay pinned
  if (Platform.OS === "web") {
    return (
      <View
        style={{
          flex: 1,
          width: "100%",
          height: "100%",
          minHeight: "100dvh",
          maxHeight: "100dvh",
          margin: 0,
          padding: 0,
          overflow: "hidden",
          backgroundColor: theme.bg,
        }}
      >
        {stack}
      </View>
    );
  }

  return stack;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    "Outfit-Regular": require("../assets/fonts/Outfit-Regular.ttf"),
    "Outfit-Bold": require("../assets/fonts/Outfit-Bold.ttf"),
    "Outfit-Medium": require("../assets/fonts/Outfit-Medium.ttf"),
  });

  useEffect(() => {
    if (fontsLoaded || fontError || Platform.OS === "web") {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, fontError]);

  // On Web, Google Fonts Outfit is injected via +html.jsx; never block web with an empty screen
  if (!fontsLoaded && !fontError && Platform.OS !== "web") return <View />;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider initialMetrics={initialWindowMetrics} style={{ flex: 1 }}>
      <ErrorBoundary>
        <CreateTripProvider>
          <AppContent />
        </CreateTripProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  webOuter: {
    flex: 1,
    width: "100%",
    height: "100%",
    minHeight: "100dvh",
    maxHeight: "100dvh",
    margin: 0,
    padding: 0,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  webContainer: {
    flex: 1,
    width: "100%",
    maxWidth: 1200,
    height: "100%",
    minHeight: "100dvh",
    maxHeight: "100dvh",
    margin: 0,
    padding: 0,
    overflow: "hidden",
  },
});

