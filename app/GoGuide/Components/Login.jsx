import { LinearGradient } from "expo-linear-gradient";
import { Stack, useRouter } from "expo-router";
import { useContext, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Animated, Image, Platform, StatusBar, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Colors } from "./constants/constants";

import { TouchableOpacity } from "./ui/Touchable";
import { Palette, Typography, Spacing, Radius, darkTheme } from "./constants/theme";
import { useReduceMotion } from "../hooks/useReduceMotion";
import { CreateTripContext } from "../context/CreateTripContext";
import { continueAsGuest } from "./utils/AccountLinkingService";

export default function Login() {
  const router = useRouter();
  const reduceMotion = useReduceMotion();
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

  // Animation values for a premium entrance effect
  const fadeAnim = useMemo(() => new Animated.Value(reduceMotion ? 1 : 0), [reduceMotion]);
  const slideAnim = useMemo(() => new Animated.Value(reduceMotion ? 0 : 40), [reduceMotion]);

  useEffect(() => {
    if (reduceMotion) {
      fadeAnim.setValue(1);
      slideAnim.setValue(0);
      return;
    }
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        tension: 40,
        friction: 8,
        useNativeDriver: true,
      }),
    ]).start();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: runs on mount only / depends on stable references
  }, [reduceMotion]);

  return (
    <View style={styles.mainContainer}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar translucent backgroundColor="transparent" barStyle="light-content" />

      {/* Edge-to-edge full-screen background image behind status & navigation bars */}
      <Image
        source={require("../assets/images/landing-bg.jpg")}
        style={styles.backgroundImage}
        resizeMode="cover"
      />

      {/* Smooth dark navy gradient overlay for crisp text & button contrast across all aspect ratios */}
      <LinearGradient
        colors={["transparent", "rgba(11, 15, 23, 0.55)", darkTheme.bg]}
        locations={[0.38, 0.68, 1]}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Safe-area bottom-anchored content (clears status bar and Android/iOS nav/gesture bar) */}
      <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
        <Animated.View
          style={[
            styles.contentContainer,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          {/* Title */}
          <Text style={styles.title} maxFontSizeMultiplier={1.3}>GoGuide</Text>

          {/* Tagline */}
          <Text style={styles.subtitle} maxFontSizeMultiplier={1.3}>
            Explore the world your way.{"\n"}
            Tailored trips at your fingertips.
          </Text>

          {/* Primary Get Started Pill Button */}
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Get Started"
            style={styles.buttonContainer}
            activeOpacity={0.85}
            disabled={guestLoading}
            onPress={() => router.push("/auth/sign-in")}
          >
            <Text style={styles.buttonText} maxFontSizeMultiplier={1.3}>GET STARTED</Text>
          </TouchableOpacity>

          {/* Continue as Guest (2 Free Trips) */}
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
              <Text style={styles.guestButtonText} maxFontSizeMultiplier={1.3}>Continue as Guest (2 Free Trips)</Text>
            )}
          </TouchableOpacity>
        </Animated.View>
      </SafeAreaView>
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
    overflow: "hidden",
    ...Platform.select({
      web: { minHeight: "100dvh" },
      default: {},
    }),
  },
  backgroundImage: {
    ...StyleSheet.absoluteFillObject,
    width: "100%",
    height: "100%",
  },
  safeArea: {
    flex: 1,
    width: "100%",
  },
  contentContainer: {
    flex: 1,
    width: "100%",
    justifyContent: "flex-end",
    alignItems: "center",
    paddingHorizontal: Spacing.xxl,
    paddingBottom: Spacing.xxl + Spacing.sm,
  },
  title: {
    fontSize: Typography.sizeXxl * 2,
    ...Platform.select({
      android: { fontWeight: "700" },
      default: { fontFamily: Typography.fontBold },
    }),
    color: Palette.white,
    marginBottom: Spacing.sm,
    letterSpacing: 1.5,
    textAlign: "center",
    textShadowColor: "rgba(0, 0, 0, 0.45)",
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 8,
  },
  subtitle: {
    fontSize: Typography.sizeBase,
    ...Platform.select({
      android: { fontWeight: "500" },
      default: { fontFamily: Typography.fontRegular },
    }),
    color: "rgba(255, 255, 255, 0.9)",
    textAlign: "center",
    lineHeight: Typography.sizeXxl,
    marginBottom: Spacing.xxl + Spacing.md,
    paddingHorizontal: Spacing.sm,
    letterSpacing: 0.3,
  },
  buttonContainer: {
    width: "100%",
    minHeight: 52,
    backgroundColor: Palette.white,
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.xl,
    borderRadius: Radius.full,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.md,
    shadowColor: Palette.white,
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 12,
    elevation: 6,
  },
  guestButton: {
    width: "100%",
    minHeight: 50,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.45)",
    backgroundColor: "rgba(11, 15, 23, 0.42)",
    alignItems: "center",
    justifyContent: "center",
  },
  guestButtonText: {
    color: Palette.white,
    fontSize: Typography.sizeMd,
    ...Platform.select({
      android: { fontWeight: "600" },
      default: { fontFamily: Typography.fontMedium },
    }),
    letterSpacing: 0.3,
  },
  buttonText: {
    color: Colors.PRIMARY || Palette.brand,
    fontSize: Typography.sizeLg,
    ...Platform.select({
      android: { fontWeight: "700" },
      default: { fontFamily: Typography.fontBold },
    }),
    letterSpacing: 1,
    textTransform: "uppercase",
  },
});
