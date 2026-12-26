import { LinearGradient } from "expo-linear-gradient";
import { Stack, useRouter } from "expo-router";
import { useContext, useState } from "react";
import { ActivityIndicator, Alert, Image, Platform, StatusBar, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TouchableOpacity } from "./ui/Touchable";
import { Palette, Typography, Spacing, Radius, darkTheme } from "./constants/theme";
import { CreateTripContext } from "../context/CreateTripContext";
import { continueAsGuest } from "./utils/AccountLinkingService";

export default function Login() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { setEntitlements } = useContext(CreateTripContext) || {};
  const [guestLoading, setGuestLoading] = useState(false);

  const handleGuestContinue = async () => {
    if (guestLoading) return;
    setGuestLoading(true);
    try {
      const { entitlements } = await continueAsGuest();
      if (entitlements) setEntitlements?.(entitlements);
      router.replace("/(tabs)/discover");
    } catch (err) {
      const msg = err?.message || "Could not start a guest session right now. Please try again.";
      if (Platform.OS === "web" && typeof window !== "undefined" && window.alert) {
        window.alert(msg);
      } else {
        Alert.alert("Guest Sign-In", msg);
      }
    } finally {
      setGuestLoading(false);
    }
  };

  return (
    <View style={styles.mainContainer}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar translucent backgroundColor="transparent" barStyle="light-content" />

      {/* Layer 0: Edge-to-edge full-screen background image */}
      <Image
        source={require("../assets/images/landing-bg.jpg")}
        style={styles.backgroundImage}
        resizeMode="cover"
      />

      {/* Layer 1: Dark navy gradient overlay (non-interactive) */}
      <LinearGradient
        colors={["transparent", "rgba(11, 15, 23, 0.55)", darkTheme.bg]}
        locations={[0.35, 0.65, 1]}
        style={styles.gradientOverlay}
        pointerEvents="none"
      />

      {/* Layer 2: Foreground content anchored to bottom with explicit Android nav bar clearance */}
      <View
        style={[
          styles.contentContainer,
          {
            paddingTop: insets.top,
            paddingBottom: Math.max(insets.bottom, Platform.OS === "android" ? 56 : 24) + 16,
          },
        ]}
      >
        <Text style={styles.title} maxFontSizeMultiplier={1.3}>
          GoGuide
        </Text>

        <Text style={styles.subtitle} maxFontSizeMultiplier={1.3}>
          Explore the world your way.{"\n"}
          Tailored trips at your fingertips.
        </Text>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Get Started"
          style={styles.buttonContainer}
          activeOpacity={0.85}
          disabled={guestLoading}
          onPress={() => router.push("/auth/sign-in")}
        >
          <Text style={styles.buttonText} maxFontSizeMultiplier={1.3}>
            GET STARTED
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Continue as Guest (2 Free Trips)"
          style={styles.guestButton}
          activeOpacity={0.85}
          disabled={guestLoading}
          onPress={handleGuestContinue}
        >
          {guestLoading ? (
            <ActivityIndicator size="small" color={Palette.white} />
          ) : (
            <Text style={styles.guestButtonText} maxFontSizeMultiplier={1.3}>
              Continue as Guest (2 Free Trips)
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mainContainer: {
    flex: 1,
    width: "100%",
    backgroundColor: darkTheme.bg,
    padding: 0,
    margin: 0,
    ...Platform.select({
      web: { minHeight: "100dvh", overflow: "hidden" },
      default: {},
    }),
  },
  backgroundImage: {
    ...StyleSheet.absoluteFillObject,
    width: "100%",
    height: "100%",
    zIndex: 0,
  },
  gradientOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1,
  },
  contentContainer: {
    flex: 1,
    width: "100%",
    zIndex: 2,
    justifyContent: "flex-end",
    alignItems: "center",
    paddingHorizontal: Spacing.xxl,
  },
  title: {
    width: "100%",
    flexShrink: 0,
    color: Palette.white,
    fontSize: Typography.sizeXxl * 1.75,
    textAlign: "center",
    marginBottom: Spacing.sm,
    letterSpacing: 1,
    ...Platform.select({
      android: { fontWeight: "800", includeFontPadding: false },
      default: { fontFamily: Typography.fontBold, fontWeight: "800" },
    }),
  },
  subtitle: {
    width: "100%",
    flexShrink: 0,
    color: "rgba(255, 255, 255, 0.9)",
    fontSize: Typography.sizeBase,
    lineHeight: Typography.sizeBase + 6,
    textAlign: "center",
    marginBottom: Spacing.xxl + Spacing.sm,
    paddingHorizontal: Spacing.sm,
    ...Platform.select({
      android: { fontWeight: "500", includeFontPadding: false },
      default: { fontFamily: Typography.fontRegular },
    }),
  },
  buttonContainer: {
    width: "100%",
    minHeight: 54,
    borderRadius: Radius.full,
    backgroundColor: Palette.white,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xl,
  },
  buttonText: {
    width: "100%",
    flexShrink: 0,
    color: Palette.brand,
    fontSize: Typography.sizeBase,
    letterSpacing: 0.5,
    textAlign: "center",
    ...Platform.select({
      android: { fontWeight: "700", includeFontPadding: false },
      default: { fontFamily: Typography.fontBold, fontWeight: "700" },
    }),
  },
  guestButton: {
    width: "100%",
    minHeight: 50,
    borderRadius: Radius.full,
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.35)",
    justifyContent: "center",
    alignItems: "center",
    marginTop: Spacing.md,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  guestButtonText: {
    width: "100%",
    flexShrink: 0,
    color: Palette.white,
    fontSize: Typography.sizeBase - 1,
    textAlign: "center",
    ...Platform.select({
      android: { fontWeight: "600", includeFontPadding: false },
      default: { fontFamily: Typography.fontMedium, fontWeight: "600" },
    }),
  },
});
