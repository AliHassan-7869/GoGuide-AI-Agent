import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Stack, useFocusEffect, useRouter } from "expo-router";
import moment from "moment";
import React, { useCallback, useContext, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { sendEmailVerification } from "firebase/auth";
import { auth } from "../../Configs/FirebaseConfig";
import { needsEmailVerification, refreshEmailVerification } from "../../Components/utils/emailVerification";


import { Colors } from "../../Components/constants/constants";
import { detectCurrencyFromLocation, detectUserHomeCurrency, convertAmount, formatCurrencyAmount, CURRENCY_RATES } from "../../Components/constants/Currency";
import { useTheme, Palette } from "../../Components/constants/theme";
import StepProgressBar from "../../Components/CreateTrip/StepProgressBar";
import ScreenHeader from "../../Components/ui/ScreenHeader";
import { CreateTripContext } from "../../context/CreateTripContext";
import { hasCuratedPlan } from "../../Components/utils/CuratedPlans";

import { TouchableOpacity } from "../../Components/ui/Touchable";

import { goBack } from "../../Components/utils/navigation";
export default function ReviewTrip() {
  const { tripData, setTripData } = useContext(CreateTripContext);
  const [isDeepPlan, setIsDeepPlan] = useState(false);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  // Narrow phones, or phones with large system text, get tighter typography/spacing while keeping the clean horizontal boarding-pass layout
  const { width: screenWidth, fontScale } = useWindowDimensions();
  const isMobile = Platform.OS !== "web" || screenWidth < 600;
  const compact = screenWidth / Math.min(fontScale || 1, 1.3) < 400;

  const [weather, setWeather] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [bottomBarHeight, setBottomBarHeight] = useState(0);

  // Reset CTA lock whenever user returns from generate-trip via Back or Cancel
  useFocusEffect(
    useCallback(() => {
      setIsGenerating(false);
    }, [])
  );

  const activeAccent = Colors.PRIMARY || Palette.brand;

  const triggerHaptic = () => {
    try {
      if (Platform.OS !== "web") {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } catch {}
  };

  const validateTripRequirements = () => {
    const destName = tripData?.toLocation?.name?.trim();
    if (!destName || destName.length < 2) {
      Alert.alert(
        "Destination Missing",
        "Please select a destination city before building your itinerary.",
        [
          { text: "Select Destination", onPress: () => router.push("/create-trip/search-place") },
          { text: "Cancel", style: "cancel" },
        ]
      );
      return false;
    }

    if (!tripData?.startDate || !tripData?.endDate) {
      Alert.alert(
        "Dates Missing",
        "Please select your travel dates before building your itinerary.",
        [
          { text: "Select Dates", onPress: () => router.push("/create-trip/select-dates") },
          { text: "Cancel", style: "cancel" },
        ]
      );
      return false;
    }

    if (!tripData?.budget) {
      Alert.alert(
        "Budget Missing",
        "Please choose a budget tier before building your itinerary.",
        [
          { text: "Select Budget", onPress: () => router.push("/create-trip/select-budget") },
          { text: "Cancel", style: "cancel" },
        ]
      );
      return false;
    }

    return true;
  };

  const handleBuildTrip = async () => {
    triggerHaptic();

    if (!validateTripRequirements()) return;

    if (!auth?.currentUser) {
      Alert.alert(
        "Account Required",
        "Please sign in or create an account to generate, personalize, and save your AI itinerary across devices.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Sign In / Register",
            onPress: () => router.push("/auth/sign-in"),
          },
        ]
      );
      return;
    }

    // AI generation needs a verified email (the server enforces it too). Picks up a verification the
    // user just completed; otherwise explains what to do. Instant Plan below needs no account check.
    if (needsEmailVerification(auth.currentUser) && !(await refreshEmailVerification(auth.currentUser))) {
      Alert.alert(
        "Verify your email",
        `We sent a verification link to ${auth.currentUser.email}. Open it, then tap Generate again.`,
        [
          { text: "OK", style: "cancel" },
          {
            text: "Resend email",
            onPress: async () => {
              try {
                await sendEmailVerification(auth.currentUser);
                Alert.alert("Email sent", "Check your inbox (and spam folder) for the verification link.");
              } catch (e) {
                Alert.alert(
                  "Couldn't send email",
                  e?.code === "auth/too-many-requests" ? "Too many requests. Please wait a few minutes." : "Please try again in a moment."
                );
              }
            },
          },
        ]
      );
      return;
    }

    if (setTripData) {
      setTripData((prev) => ({ ...prev, isDeepPlan, useInstant: false }));
    }

    setIsGenerating(true);
    setTimeout(() => {
      router.push("/create-trip/generate-trip");
    }, 400);
  };

  // Instant Plan: verified bundled itinerary, no AI server needed (works on a sleeping/failed server).
  const canUseInstant = hasCuratedPlan(tripData?.toLocation?.name);
  const handleInstantPlan = () => {
    triggerHaptic();
    if (!validateTripRequirements()) return;
    if (setTripData) {
      setTripData((prev) => ({ ...prev, isDeepPlan: false, useInstant: true }));
    }
    setIsGenerating(true);
    setTimeout(() => {
      router.push("/create-trip/generate-trip");
    }, 200);
  };

  const formatDate = (date) => {
    if (!date) return "Not Selected";
    return moment(date).format("DD MMM YYYY");
  };

  const originCity =
    tripData?.fromLocation?.name?.split(",")[0] || "Origin Hub";
  const destCity =
    tripData?.toLocation?.name?.split(",")[0] || "Destination";
  const travelerTitle =
    tripData?.traveler?.title || "Solo Explorer";
  const budgetTier =
    tripData?.budget || "Moderate";
  const durationDays =
    tripData?.totalNoOfDays || 5;

  // Currency Calculations
  const destLocationStr =
    tripData?.toLocation?.name ||
    tripData?.locationInfo?.name ||
    tripData?.destination ||
    "";
  const destCurrency =
    tripData?.destinationCurrency || detectCurrencyFromLocation(destLocationStr);
  const homeCurrency =
    tripData?.homeCurrency ||
    detectUserHomeCurrency(tripData?.fromLocation?.name || "");

  let formattedDestTotal = "";
  let formattedHomeTotal = "";

  if (tripData?.isCustomBudget && tripData?.customBudgetAmount) {
    const customAmt = Number(tripData.customBudgetAmount);
    const customCurr = tripData.customBudgetCurrency || homeCurrency;
    const rateCustom = CURRENCY_RATES[customCurr]?.rate || 1;
    const rateHome = CURRENCY_RATES[homeCurrency]?.rate || 1;
    const rateDest = CURRENCY_RATES[destCurrency]?.rate || 1;
    const customAmtHome = customCurr === homeCurrency ? customAmt : (customAmt / rateCustom) * rateHome;
    const customAmtDest = customCurr === destCurrency ? customAmt : (customAmt / rateCustom) * rateDest;
    formattedHomeTotal = formatCurrencyAmount(customAmtHome, homeCurrency);
    formattedDestTotal = formatCurrencyAmount(customAmtDest, destCurrency);
  } else {
    const dailyBaseUSD = budgetTier.toLowerCase().includes("econ")
      ? 75
      : budgetTier.toLowerCase().includes("lux")
      ? 450
      : 200;
    const totalUSD = dailyBaseUSD * Number(durationDays || 5);
    formattedDestTotal = formatCurrencyAmount(convertAmount(totalUSD, destCurrency), destCurrency);
    formattedHomeTotal = formatCurrencyAmount(convertAmount(totalUSD, homeCurrency), homeCurrency);
  }


  const interestCount =
    tripData?.interestsDetails?.length ||
    tripData?.interests?.length ||
    tripData?.selectedCategories?.length ||
    0;

  const destLat = tripData?.toLocation?.coordinates?.lat;
  const destLng = tripData?.toLocation?.coordinates?.lng;

  useEffect(() => {
    if (!destLat || !destLng) return;
    const controller = new AbortController();
    const fetchWeather = async () => {
      try {
        const res = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${destLat}&longitude=${destLng}&current_weather=true`,
          { signal: controller.signal }
        );
        const data = await res.json();
        if (data && data.current_weather) {
          setWeather(data.current_weather);
        }
      } catch (error) {
        if (error?.name !== "AbortError") {
          __DEV__ && console.log("Error fetching weather:", error);
        }
      }
    };
    fetchWeather();
    return () => controller.abort();
  }, [destLat, destLng]);

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Top Header */}
      <ScreenHeader
        title="Final Review"
        onBack={() => {
          triggerHaptic();
          goBack(router);
        }}
      />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom: Math.max(
              bottomBarHeight + 28,
              (canUseInstant ? 196 : 128) + Math.max(insets.bottom, 16)
            ),
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <StepProgressBar currentStep={5} totalSteps={5} stepTitle="Final Verification" />

        <Text style={styles.heroPreTitle}>FINAL VERIFICATION</Text>
        <Text style={[styles.heroTitle, { color: theme.text }]}>
          Your Itinerary Boarding Pass
        </Text>

        {/* ================= DIGITAL BOARDING PASS CARD ================= */}
        <View
          style={[
            styles.boardingPassCard,
            isMobile && { overflow: "hidden" },
            compact && { padding: 16 },
            {
              backgroundColor: theme.isDark ? Palette.slate800 : Palette.white,
              borderColor: theme.isDark ? "rgba(10, 126, 164, 0.25)" : Palette.slate200,
            },
          ]}
        >
          {/* Ticket Cutout Notches (desktop/wide web only; mobile stays one unified card) */}
          {!isMobile && (
            <>
              <View
                style={[
                  styles.ticketNotchLeft,
                  { backgroundColor: theme.bg },
                ]}
              />
              <View
                style={[
                  styles.ticketNotchRight,
                  { backgroundColor: theme.bg },
                ]}
              />
            </>
          )}

          {/* Pass Top Header */}
          <View style={styles.passHeader}>
            <View>
              <Text style={styles.passLabel}>EXPEDITION SUMMARY</Text>
              <Text
                style={[
                  styles.passFlightCode,
                  { color: theme.isDark ? Palette.slate50 : Palette.slate900 },
                ]}
              >
                EXP-AI-{new Date().getFullYear()}
              </Text>
            </View>
            <View style={styles.vipTag}>
              <Text style={styles.vipTagText}>
                {tripData?.isCustomBudget ? "CUSTOM TIER" : `${budgetTier.toUpperCase()} CLASS`}
              </Text>
            </View>
          </View>

          {/* Connected Route Visualization (always horizontal like Web, safely constrained inside card) */}
          <View style={styles.passRouteRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.editRow}>
                <Text style={styles.passCityTag} maxFontSizeMultiplier={1.2}>ORIGIN</Text>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Edit" onPress={() => router.push("/create-trip/search-place")}>
                  <Ionicons name="pencil" size={12} color={activeAccent} />
                </TouchableOpacity>
              </View>
              <Text
                style={[
                  styles.passCityValue,
                  compact && { fontSize: 15 },
                  { color: theme.isDark ? Palette.slate50 : Palette.slate900 },
                ]}
                numberOfLines={2}
                ellipsizeMode="tail"
                maxFontSizeMultiplier={1.2}
              >
                {originCity}
              </Text>
            </View>

            <View
              style={[
                styles.planeIconContainer,
                compact && { width: 36, height: 36, borderRadius: 18, marginHorizontal: 6 },
                { backgroundColor: theme.isDark ? Palette.slate900 : Palette.slate100 },
              ]}
            >
              <Text style={{ fontSize: compact ? 16 : 20 }}>✈️</Text>
            </View>

            <View style={{ flex: 1, minWidth: 0, alignItems: "flex-end" }}>
              <View style={styles.editRow}>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Edit"
                  onPress={() => router.push("/create-trip/search-place")}
                  style={{ marginRight: 4 }}
                >
                  <Ionicons name="pencil" size={12} color={activeAccent} />
                </TouchableOpacity>
                <Text style={styles.passCityTag} maxFontSizeMultiplier={1.2}>DESTINATION</Text>
              </View>
              <Text
                style={[
                  styles.passCityValue,
                  compact && { fontSize: 15 },
                  { color: theme.isDark ? Palette.slate50 : Palette.slate900, textAlign: "right" },
                ]}
                numberOfLines={2}
                ellipsizeMode="tail"
                maxFontSizeMultiplier={1.2}
              >
                {destCity}
              </Text>
            </View>
          </View>

          {/* Live Weather Forecast Strip (if available) */}
          {weather && (
            <View
              style={[
                styles.weatherStrip,
                { backgroundColor: theme.isDark ? Palette.slate900 : Palette.slate50 },
              ]}
            >
              <Ionicons name="partly-sunny" size={16} color={Palette.sky} style={{ marginRight: 8 }} />
              <Text
                style={[
                  styles.weatherText,
                  { color: theme.isDark ? Palette.slate400 : Palette.slate600 },
                ]}
              >
                Current {destCity} Temp:{" "}
                <Text style={{ fontWeight: "bold", color: activeAccent }}>
                  {weather.temperature}°C
                </Text>{" "}
                • Wind: {weather.windspeed} km/h
              </Text>
            </View>
          )}

          {/* Divider (subtle solid line on mobile so card stays unified; dashed on wide web) */}
          {isMobile ? (
            <View style={{ height: 1, backgroundColor: theme.border, marginVertical: 14, opacity: 0.6 }} />
          ) : (
            <View style={styles.ticketDottedLine} />
          )}

          {/* Quick Spec Matrix (always 3-column horizontal like Web, safely constrained inside card) */}
          <View style={styles.passMatrix}>
            {/* Duration */}
            <TouchableOpacity
              style={[styles.matrixItem, { minWidth: 0, paddingHorizontal: 2 }]}
              onPress={() => router.push("/create-trip/select-dates")}
              activeOpacity={0.7}
            >
              <View style={styles.matrixHeaderRow}>
                <Text style={styles.matrixLabel} numberOfLines={1} maxFontSizeMultiplier={1.2}>DURATION</Text>
                <Ionicons name="pencil" size={10} color={activeAccent} />
              </View>
              <Text
                style={[
                  styles.matrixVal,
                  { color: theme.isDark ? Palette.slate50 : Palette.slate900 },
                ]}
                numberOfLines={1}
                ellipsizeMode="tail"
                maxFontSizeMultiplier={1.2}
              >
                {durationDays} Days
              </Text>
              <Text style={styles.matrixSubVal} numberOfLines={1} ellipsizeMode="tail" maxFontSizeMultiplier={1.2}>
                {formatDate(tripData?.startDate)}
              </Text>
            </TouchableOpacity>

            {/* Travelers */}
            <TouchableOpacity
              style={[styles.matrixItem, { minWidth: 0, paddingHorizontal: 2 }]}
              onPress={() => router.push("/create-trip/select-budget")}
              activeOpacity={0.7}
            >
              <View style={styles.matrixHeaderRow}>
                <Text style={styles.matrixLabel} numberOfLines={1} maxFontSizeMultiplier={1.2}>PARTY</Text>
                <Ionicons name="pencil" size={10} color={activeAccent} />
              </View>
              <Text
                style={[
                  styles.matrixVal,
                  { color: theme.isDark ? Palette.slate50 : Palette.slate900 },
                ]}
                numberOfLines={1}
                ellipsizeMode="tail"
                maxFontSizeMultiplier={1.2}
              >
                {travelerTitle.split(" ")[0]}
              </Text>
              <Text style={styles.matrixSubVal} numberOfLines={1} ellipsizeMode="tail" maxFontSizeMultiplier={1.2}>
                {tripData?.traveler?.people || "Squad"}
              </Text>
            </TouchableOpacity>

            {/* Vibes & Activities */}
            <TouchableOpacity
              style={[styles.matrixItem, { minWidth: 0, paddingHorizontal: 2 }]}
              onPress={() => router.push("/create-trip/interest-page")}
              activeOpacity={0.7}
            >
              <View style={styles.matrixHeaderRow}>
                <Text style={styles.matrixLabel} numberOfLines={1} maxFontSizeMultiplier={1.2}>VIBES</Text>
                <Ionicons name="pencil" size={10} color={activeAccent} />
              </View>
              <Text
                style={[
                  styles.matrixVal,
                  { color: theme.isDark ? Palette.slate50 : Palette.slate900 },
                ]}
                numberOfLines={1}
                ellipsizeMode="tail"
                maxFontSizeMultiplier={1.2}
              >
                {interestCount} Styles
              </Text>
              <Text style={styles.matrixSubVal} numberOfLines={1} ellipsizeMode="tail" maxFontSizeMultiplier={1.2}>Curated</Text>
            </TouchableOpacity>
          </View>

                    {/* DUAL-CURRENCY BUDGET ESTIMATOR BOX */}
          <View
            style={[
              styles.budgetEstimateBox,
              isMobile && { marginHorizontal: 0 },
              { backgroundColor: theme.isDark ? Palette.slate900 : Palette.slate50, borderColor: theme.border },
            ]}
          >
            <View style={styles.budgetEstimateHeader}>
              <View style={{ flexDirection: "row", alignItems: "center", flexShrink: 1 }}>
                <Text style={{ fontSize: 16, marginRight: 6 }}>💰</Text>
                <Text
                  style={[
                    styles.budgetEstimateTitle,
                    { color: theme.isDark ? Palette.slate50 : Palette.slate900 },
                  ]}
                >
                  ESTIMATED TRIP BUDGET
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => router.push("/create-trip/select-budget")}
                style={[
                  styles.budgetTierPill,
                  { backgroundColor: activeAccent + "18", borderColor: activeAccent + "40" },
                ]}
              >
                <Text style={[styles.budgetTierPillText, { color: activeAccent }]}>
                  {tripData?.isCustomBudget ? "CUSTOM TARGET" : budgetTier.toUpperCase()}
                </Text>
                <Ionicons name="pencil" size={10} color={activeAccent} style={{ marginLeft: 4 }} />
              </TouchableOpacity>
            </View>

            <View style={styles.currencyRow}>
              <Text style={[styles.currencyLabel, { color: theme.isDark ? Palette.slate400 : Palette.slate500 }]}>
                In {destCity} ({destCurrency}):
              </Text>
              <Text style={[styles.currencyDestAmount, { color: activeAccent }]}>
                {formattedDestTotal}
              </Text>
            </View>

            {destCurrency !== homeCurrency && (
              <View
                style={[
                  styles.currencyHomeRow,
                  {
                    borderTopColor: theme.isDark ? Palette.slate800 : Palette.slate200,
                    backgroundColor: theme.isDark ? Palette.successTintSubtleDark : Palette.mintLight,
                  },
                ]}
              >
                <View style={{ flexDirection: "row", alignItems: "center", flexShrink: 1 }}>
                  <Text style={{ fontSize: 13, marginRight: 5 }}>🏠</Text>
                  <Text
                    style={[
                      styles.currencyHomeLabel,
                      { color: theme.isDark ? Palette.mint : Palette.successTextDark },
                    ]}
                  >
                    In your currency ({homeCurrency}):
                  </Text>
                </View>
                <Text
                  style={[
                    styles.currencyHomeAmount,
                    { color: theme.isDark ? Palette.successLight : Palette.emerald },
                  ]}
                >
                  ≈ {formattedHomeTotal}
                </Text>
              </View>
            )}
          </View>

          {/* Barcode & AI Engine Status */}
          <View style={styles.passFooter}>
            <View style={styles.barcodePlaceholder}>
              <Text
                style={[
                  styles.barcodeLines,
                  { color: theme.isDark ? Palette.slate500 : Palette.slate700 },
                ]}
              >
                ||||||| | ||||| |||| || |||||| |
              </Text>
            </View>
            <View style={styles.engineStatusRow}>
              <View style={styles.statusDot} />
              <Text style={styles.authorizedText}>AI-GENERATION ENGINE READY</Text>
            </View>
          </View>
        </View>

                {/* Deep Plan / Multi-Agent Toggle Card */}
        <TouchableOpacity
          style={[
            styles.modeCard,
            {
              backgroundColor: isDeepPlan
                ? theme.isDark ? Palette.slate800 : Palette.greenTintLight
                : theme.isDark ? Palette.slate900 : Palette.slate50,
              borderColor: isDeepPlan ? Palette.success : (theme.border || Palette.slate200),
            },
          ]}
          onPress={() => {
            triggerHaptic();
            setIsDeepPlan(!isDeepPlan);
          }}
          activeOpacity={0.8}
        >
          <View style={[styles.modeIconWrap, { backgroundColor: isDeepPlan ? Palette.greenPale : Palette.skyPale }]}>
            <Ionicons
              name={isDeepPlan ? "sparkles" : "flash"}
              size={20}
              color={isDeepPlan ? Palette.success : Palette.skyDark}
            />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Text
                style={[
                  styles.modeTitle,
                  { color: theme.isDark ? Palette.slate50 : Palette.slate900 },
                ]}
              >
                {isDeepPlan ? "Deep Multi-Agent AI" : "Standard Fast AI"}
              </Text>
              <View
                style={[
                  styles.modeBadge,
                  { backgroundColor: isDeepPlan ? Palette.success : Palette.skyDark },
                ]}
              >
                <Text style={styles.modeBadgeText}>
                  {isDeepPlan ? "PRO PLAN" : "FAST"}
                </Text>
              </View>
            </View>
            <Text
              style={[
                styles.modeDesc,
                { color: theme.isDark ? Palette.slate400 : Palette.slate500 },
              ]}
            >
              {isDeepPlan
                ? "Thorough multi-pass itinerary with rich logistics, safety & hidden spots."
                : "Instant generation with full schedule, hotels & route highlights."}
            </Text>
          </View>
          <Ionicons
            name={isDeepPlan ? "checkbox" : "square-outline"}
            size={22}
            color={isDeepPlan ? Palette.success : Palette.slate400}
          />
        </TouchableOpacity>

        {/* Summary Notes */}
        <View style={styles.calmPacingBox}>
          <Text style={styles.calmPacingTitle}>⚡ Seamless Itinerary Synthesis</Text>
          <Text style={styles.calmPacingDesc}>
            Our AI will now structure your {durationDays}-day schedule with optimized routes,
            curated spots, daily transit links, and real-time budget estimates.
          </Text>
        </View>
      </ScrollView>

      {/* Floating Bottom Bar */}
      <View
        onLayout={(e) => {
          const h = Math.ceil(e.nativeEvent.layout.height);
          if (h > 0 && h !== bottomBarHeight) setBottomBarHeight(h);
        }}
        style={[
          styles.floatingBottomBar,
          {
            backgroundColor: theme.isDark ? "rgba(15, 23, 42, 0.95)" : "rgba(255, 255, 255, 0.96)",
            borderTopColor: theme.border,
            paddingBottom: Math.max(insets.bottom, 16) + 8,
          },
        ]}
      >
        <TouchableOpacity
          onPress={handleBuildTrip}
          disabled={isGenerating}
          style={[styles.launchRocketBtn, { backgroundColor: activeAccent }]}
          activeOpacity={0.85}
        >
          {isGenerating ? (
            <View style={styles.generatingRow}>
              <ActivityIndicator size="small" color={Palette.white} style={{ marginRight: 8 }} />
              <Text style={styles.launchBtnText}>Mapping Routes & Hotels... 🚀</Text>
            </View>
          ) : (
            <View style={styles.generatingRow}>
              <Text style={styles.launchBtnText}>Generate AI Itinerary 🚀</Text>
            </View>
          )}
        </TouchableOpacity>

        {canUseInstant && (
          <TouchableOpacity
            onPress={handleInstantPlan}
            disabled={isGenerating}
            style={[styles.instantPlanBtn, { borderColor: activeAccent }]}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Instant plan, no AI needed"
          >
            <Text style={[styles.instantPlanBtnText, { color: activeAccent }]}>⚡ Instant Plan (verified, no AI wait)</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: "Outfit-Bold",
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 110,
  },
  heroPreTitle: {
    color: Palette.brand,
    fontSize: 12,
    fontFamily: "Outfit-Bold",
    letterSpacing: 1.5,
    marginTop: 8,
    marginBottom: 4,
  },
  heroTitle: {
    fontSize: 26,
    fontFamily: "Outfit-Bold",
    letterSpacing: -0.5,
    marginBottom: 20,
  },
  // Boarding Pass Ticket Card
  boardingPassCard: {
    borderRadius: 24,
    padding: 22,
    marginTop: 8,
    position: "relative",
    borderWidth: 1,
    shadowColor: Palette.black,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.15,
    shadowRadius: 15,
    elevation: 4,
  },
  ticketNotchLeft: {
    position: "absolute",
    left: -14,
    top: "54%",
    width: 26,
    height: 26,
    borderRadius: 13,
  },
  ticketNotchRight: {
    position: "absolute",
    right: -14,
    top: "54%",
    width: 26,
    height: 26,
    borderRadius: 13,
  },
  passHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
    flexWrap: "wrap",
    gap: 8,
  },
  passLabel: {
    fontSize: 12,
    fontFamily: "Outfit-Bold",
    color: Palette.slate400,
    letterSpacing: 1,
  },
  passFlightCode: {
    fontSize: 17,
    fontFamily: "Outfit-Bold",
    marginTop: 2,
  },
  vipTag: {
    backgroundColor: "rgba(10, 126, 164, 0.15)",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
    alignSelf: "flex-start",
    maxWidth: "100%",
  },
  vipTagText: {
    color: Palette.brand,
    fontSize: 12,
    fontFamily: "Outfit-Bold",
    flexShrink: 1,
  },
  passRouteRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  editRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  passCityTag: {
    fontSize: 12,
    fontFamily: "Outfit-Bold",
    color: Palette.slate400,
    letterSpacing: 0.8,
    flexShrink: 0,
  },
  passCityValue: {
    fontSize: 18,
    fontFamily: "Outfit-Bold",
    marginTop: 2,
  },
  planeIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: 10,
  },
  weatherStrip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    marginBottom: 12,
  },
  weatherText: {
    fontSize: 12,
    fontFamily: "Outfit-Medium",
    flex: 1,
  },
  ticketDottedLine: {
    height: 1,
    borderWidth: 1,
    borderColor: Palette.slate300,
    borderStyle: "dashed",
    marginVertical: 14,
  },
  passMatrix: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginVertical: 10,
  },
  matrixItem: {
    alignItems: "center",
    flex: 1,
  },
  passRouteRowCompact: { flexDirection: "column", alignItems: "stretch", justifyContent: "flex-start" },
  fullWidthCol: { alignSelf: "stretch" },
  passMatrixCompact: { flexDirection: "column", gap: 12 },
  matrixItemCompact: { flex: 0, alignItems: "flex-start", alignSelf: "stretch" },
  matrixHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  matrixLabel: {
    fontSize: 12,
    fontFamily: "Outfit-Bold",
    color: Palette.slate400,
  },
  matrixVal: {
    fontSize: 14,
    fontFamily: "Outfit-Bold",
    marginTop: 3,
  },
  matrixSubVal: {
    fontSize: 12,
    fontFamily: "Outfit-Regular",
    color: Palette.slate400,
    marginTop: 1,
  },
  passFooter: {
    marginTop: 18,
    alignItems: "center",
  },
  barcodePlaceholder: {
    marginBottom: 6,
  },
  barcodeLines: {
    fontSize: 15,
    letterSpacing: 3,
    fontFamily: "Outfit-Bold",
  },
  engineStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: Palette.success,
  },
  authorizedText: {
    fontSize: 12,
    fontFamily: "Outfit-Bold",
    color: Palette.slate400,
    letterSpacing: 1,
  },
    modeCard: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderRadius: 16,
    padding: 14,
    marginTop: 18,
  },
  modeIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  modeTitle: {
    fontSize: 14,
    fontFamily: "Outfit-Bold",
  },
  modeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  modeBadgeText: {
    color: Palette.white,
    fontSize: 12,
    fontFamily: "Outfit-Bold",
  },
  modeDesc: {
    fontSize: 12,
    fontFamily: "Outfit-Regular",
    marginTop: 2,
    lineHeight: 15,
  },
  calmPacingBox: {
    backgroundColor: "rgba(255, 255, 255, 0.03)",
    borderLeftWidth: 3,
    borderLeftColor: Palette.brand,
    padding: 14,
    borderRadius: 8,
    marginTop: 20,
  },
  calmPacingTitle: {
    color: Palette.brand,
    fontSize: 13,
    fontFamily: "Outfit-Bold",
  },
  calmPacingDesc: {
    color: Palette.slate400,
    fontSize: 12,
    fontFamily: "Outfit-Regular",
    marginTop: 4,
    lineHeight: 17,
  },
  floatingBottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 24,
  },
  launchRocketBtn: {
    paddingVertical: 15,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: Palette.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 4,
  },
  instantPlanBtn: {
    marginTop: 10,
    paddingVertical: 12,
    borderRadius: 24,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  instantPlanBtnText: {
    fontSize: 14,
    fontFamily: "Outfit-Bold",
  },
  generatingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  launchBtnText: {
    color: Palette.white,
    fontSize: 16,
    fontFamily: "Outfit-Bold",
    letterSpacing: 0.5,
  },
  budgetEstimateBox: {
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 6,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  budgetEstimateHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
    flexWrap: "wrap",
    gap: 6,
  },
  budgetEstimateTitle: {
    fontSize: 12,
    fontFamily: "Outfit-Bold",
    letterSpacing: 1,
  },
  budgetTierPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
  },
  budgetTierPillText: {
    fontSize: 12,
    fontFamily: "Outfit-Bold",
  },
  currencyRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 6,
    flexWrap: "wrap",
    columnGap: 8,
  },
  currencyLabel: {
    fontSize: 13,
    fontFamily: "Outfit-Medium",
    flexShrink: 1,
  },
  currencyDestAmount: {
    fontSize: 18,
    fontFamily: "Outfit-Bold",
    flexShrink: 0,
  },
  currencyHomeRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 8,
    paddingHorizontal: 8,
    paddingBottom: 4,
    borderRadius: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 4,
    flexWrap: "wrap",
    columnGap: 8,
  },
  currencyHomeLabel: {
    fontSize: 12,
    fontFamily: "Outfit-Medium",
    flexShrink: 1,
  },
  currencyHomeAmount: {
    fontSize: 14,
    fontFamily: "Outfit-Bold",
    flexShrink: 0,
  },
});