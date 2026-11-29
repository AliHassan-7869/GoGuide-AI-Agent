import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { Stack, useRouter } from "expo-router";
import React, { useContext, useMemo, useState } from "react";
import { Alert, Platform, ScrollView, StyleSheet, Text, TextInput, View, KeyboardAvoidingView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Colors } from "../../Components/constants/constants";
import { useTheme, Palette } from "../../Components/constants/theme";
import StepProgressBar from "../../Components/CreateTrip/StepProgressBar";
import ScreenHeader from "../../Components/ui/ScreenHeader";
import { CreateTripContext } from "../../context/CreateTripContext";

import { TouchableOpacity } from "../../Components/ui/Touchable";

import { goBack } from "../../Components/utils/navigation";
const getTomorrow = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 1);
  return d;
};

const inclusiveDaysBetween = (start, end) => {
  const a = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const b = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  return Math.round(Math.abs(b - a) / (1000 * 60 * 60 * 24)) + 1;
};

// Lightweight, cross-platform calendar component (eliminates date-fns web bundler bug)
function CustomCalendarView({
  startDate,
  endDate,
  onDateChange,
  theme,
  activeAccent,
}) {
  const [viewDate, setViewDate] = useState(() => startDate || new Date());

  const currentYear = viewDate.getFullYear();
  const currentMonth = viewDate.getMonth();

  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const dayLabels = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

  const handlePrevMonth = () => {
    setViewDate(new Date(currentYear, currentMonth - 1, 1));
  };

  const handleNextMonth = () => {
    setViewDate(new Date(currentYear, currentMonth + 1, 1));
  };

  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(currentYear, currentMonth, 1).getDay();

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const normStart = startDate
    ? new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate())
    : null;
  const normEnd = endDate
    ? new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate())
    : null;

  const handleDayPress = (day) => {
    const selected = new Date(currentYear, currentMonth, day);
    selected.setHours(0, 0, 0, 0);

    if (!normStart || (normStart && normEnd)) {
      onDateChange(selected, "START_DATE");
    } else if (normStart && !normEnd) {
      if (selected.getTime() < normStart.getTime()) {
        onDateChange(selected, "START_DATE");
      } else {
        onDateChange(selected, "END_DATE");
      }
    }
  };

  const cells = [];
  for (let i = 0; i < firstDayOfWeek; i++) {
    cells.push({ empty: true, key: `empty-${i}` });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dDate = new Date(currentYear, currentMonth, d);
    dDate.setHours(0, 0, 0, 0);
    const time = dDate.getTime();

    const isPast = time < today.getTime();
    const isToday = time === today.getTime();
    const isStart = normStart && time === normStart.getTime();
    const isEnd = normEnd && time === normEnd.getTime();
    const isInRange =
      normStart && normEnd && time > normStart.getTime() && time < normEnd.getTime();

    cells.push({
      empty: false,
      day: d,
      date: dDate,
      isPast,
      isToday,
      isStart,
      isEnd,
      isInRange,
      key: `day-${d}`,
    });
  }

  return (
    <View style={{ width: "100%", paddingVertical: 10 }}>
      {/* Month Navigation */}
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 16,
        }}
      >
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Go back"
          onPress={handlePrevMonth}
          style={{
            padding: 8,
            borderRadius: 8,
            backgroundColor: theme.isDark ? Palette.surfaceDark : Palette.slate100,
          }}
        >
          <Ionicons name="chevron-back" size={18} color={activeAccent} />
        </TouchableOpacity>

        <Text style={{ fontSize: 16, fontFamily: "Outfit-Bold", color: theme.text }}>
          {monthNames[currentMonth]} {currentYear}
        </Text>

        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Next"
          onPress={handleNextMonth}
          style={{
            padding: 8,
            borderRadius: 8,
            backgroundColor: theme.isDark ? Palette.surfaceDark : Palette.slate100,
          }}
        >
          <Ionicons name="chevron-forward" size={18} color={activeAccent} />
        </TouchableOpacity>
      </View>

      {/* Week Day Labels */}
      <View style={{ flexDirection: "row", justifyContent: "space-around", marginBottom: 10 }}>
        {dayLabels.map((lbl, idx) => (
          <Text
            key={idx}
            style={{
              width: 38,
              textAlign: "center",
              fontSize: 12,
              fontFamily: "Outfit-Bold",
              color: idx === 0 || idx === 6 ? activeAccent : theme.subtext,
            }}
          >
            {lbl}
          </Text>
        ))}
      </View>

      {/* Days Grid */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-start" }}>
        {cells.map((cell) => {
          if (cell.empty) {
            return <View key={cell.key} style={{ width: `${100 / 7}%`, height: 40 }} />;
          }

          const isSelected = cell.isStart || cell.isEnd;
          let bgColor = "transparent";
          let textColor = theme.text;

          if (isSelected) {
            bgColor = activeAccent;
            textColor = Palette.white;
          } else if (cell.isInRange) {
            bgColor = activeAccent + "22";
            textColor = activeAccent;
          } else if (cell.isToday) {
            bgColor = theme.isDark ? Palette.surfaceDarkMid : Palette.slate200;
          }

          return (
            <TouchableOpacity
              key={cell.key}
              disabled={cell.isPast}
              onPress={() => handleDayPress(cell.day)}
              style={{
                width: `${100 / 7}%`,
                height: 40,
                justifyContent: "center",
                alignItems: "center",
                opacity: cell.isPast ? 0.3 : 1,
              }}
            >
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: isSelected ? 17 : cell.isInRange ? 6 : 17,
                  backgroundColor: bgColor,
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    fontSize: 13,
                    fontFamily: isSelected ? "Outfit-Bold" : "Outfit-Medium",
                    color: textColor,
                  }}
                >
                  {cell.day}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export default function SelectDates() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { tripData, setTripData, entitlements } = useContext(CreateTripContext);

  const initialDays = tripData?.totalNoOfDays || 5;
  const [selectedDuration, setSelectedDuration] = useState(initialDays);
  const [manualDaysInput, setManualDaysInput] = useState(String(initialDays));
  const [isManualActive, setIsManualActive] = useState(false);

  const [startDate, setStartDate] = useState(() => {
    if (tripData?.startDate) return new Date(tripData.startDate);
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d;
  });
  const [endDate, setEndDate] = useState(() => {
    if (tripData?.endDate) return new Date(tripData.endDate);
    const s = tripData?.startDate ? new Date(tripData.startDate) : getTomorrow();
    const e = new Date(s);
    e.setDate(s.getDate() + (initialDays - 1));
    return e;
  });
  const [selectedBlockId, setSelectedBlockId] = useState(null);

  const activeAccent = Colors.PRIMARY || Palette.brand;

  const triggerHaptic = () => {
    try {
      if (Platform.OS !== "web") {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } catch {}
  };

  // Helper to format readable brief date (e.g. "24 Oct")
  const formatDateBrief = (d) => {
    if (!d) return "";
    const months = [
      "Jan", "Feb", "Mar", "Apr", "May", "Jun",
      "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    return `${d.getDate()} ${months[d.getMonth()]}`;
  };

  // Helper to calculate end date from a start date and day count
  const calculateEndDateFromDays = (start, daysCount) => {
    const s = new Date(start || new Date());
    const e = new Date(s);
    e.setDate(s.getDate() + Math.max(1, daysCount) - 1);
    return e;
  };

  // Sync dates when duration pills or manual days change
  const applyDuration = (days) => {
    const validDays = Math.max(1, Math.min(30, days));
    setSelectedDuration(validDays);
    setManualDaysInput(String(validDays));
    setSelectedBlockId(null);

    const baseStart = startDate || getTomorrow(); // default to tomorrow
    const newEnd = calculateEndDateFromDays(baseStart, validDays);
    setStartDate(baseStart);
    setEndDate(newEnd);
  };

  // Handler for duration pill tap
  const handlePillSelect = (days) => {
    triggerHaptic();
    setIsManualActive(false);
    applyDuration(days);
  };

  // Handler for manual days text change
  const handleManualDaysChange = (text) => {
    const numericOnly = text.replace(/[^0-9]/g, "");
    setManualDaysInput(numericOnly);
    setIsManualActive(true);
    const parsed = parseInt(numericOnly, 10);
    if (!isNaN(parsed) && parsed > 0) {
      const clamped = Math.min(30, parsed);
      setSelectedDuration(clamped);
      const baseStart = startDate || getTomorrow();
      setStartDate(baseStart);
      setEndDate(calculateEndDateFromDays(baseStart, clamped));
      setSelectedBlockId(null);
    }
  };

  // Handler for manual stepper +/-
  const handleStepDays = (delta) => {
    triggerHaptic();
    setIsManualActive(true);
    const current = selectedDuration || 5;
    const nextVal = Math.max(1, Math.min(30, current + delta));
    applyDuration(nextVal);
  };

  // 4 Dynamically calculated recommended date blocks
  const recommendedBlocks = useMemo(() => {
    const today = new Date();

    // Block 1: Upcoming Weekend (Friday to Sunday)
    const weekendStart = new Date(today);
    const dayOfWeek = today.getDay();
    const daysUntilFriday = (5 - dayOfWeek + 7) % 7 || 7;
    weekendStart.setDate(today.getDate() + daysUntilFriday);
    const weekendEnd = new Date(weekendStart);
    weekendEnd.setDate(weekendStart.getDate() + 2); // 3 days

    // Block 2: Next Week Break (Monday to Friday - 5 days)
    const nextWeekStart = new Date(today);
    const daysUntilMonday = (1 - dayOfWeek + 7) % 7 || 7;
    nextWeekStart.setDate(today.getDate() + daysUntilMonday);
    const nextWeekEnd = new Date(nextWeekStart);
    nextWeekEnd.setDate(nextWeekStart.getDate() + 4); // 5 days

    // Block 3: 7-Day Explorer (Full week - 7 days)
    const weekStart = new Date(nextWeekStart);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6); // 7 days

    // Block 4: Next Month Vacation (1st to 5th of next month)
    const nextMonthStart = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    const nextMonthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 5);

    return [
      {
        id: "block_weekend",
        title: "Weekend Escape",
        emoji: "🏖️",
        tag: "Quick Trip",
        days: 3,
        start: weekendStart,
        end: weekendEnd,
        rangeLabel: `${formatDateBrief(weekendStart)} - ${formatDateBrief(weekendEnd)}`,
      },
      {
        id: "block_next_week",
        title: "Next Week Break",
        emoji: "✈️",
        tag: "Popular",
        days: 5,
        start: nextWeekStart,
        end: nextWeekEnd,
        rangeLabel: `${formatDateBrief(nextWeekStart)} - ${formatDateBrief(nextWeekEnd)}`,
      },
      {
        id: "block_full_week",
        title: "7-Day Explorer",
        emoji: "🗺️",
        tag: "Recommended",
        days: 7,
        start: weekStart,
        end: weekEnd,
        rangeLabel: `${formatDateBrief(weekStart)} - ${formatDateBrief(weekEnd)}`,
      },
      {
        id: "block_next_month",
        title: "Next Month Holiday",
        emoji: "🌴",
        tag: "Long Ahead",
        days: 5,
        start: nextMonthStart,
        end: nextMonthEnd,
        rangeLabel: `${formatDateBrief(nextMonthStart)} - ${formatDateBrief(nextMonthEnd)}`,
      },
    ];
  }, []);

  // Handler for recommended block selection
  const handleSelectBlock = (block) => {
    triggerHaptic();
    setSelectedBlockId(block.id);
    setIsManualActive(false);
    setSelectedDuration(block.days);
    setManualDaysInput(String(block.days));
    setStartDate(block.start);
    setEndDate(block.end);
  };

  // Calendar date change handler
  const onDateChange = (date, type) => {
    triggerHaptic();
    setSelectedBlockId(null);
    setIsManualActive(false);

    if (type === "END_DATE") {
      const eDate = date ? new Date(date) : null;
      if (eDate) eDate.setHours(0, 0, 0, 0);
      if (startDate && eDate) {
        const rawDays = inclusiveDaysBetween(startDate, eDate);
        if (rawDays > 30) {
          Alert.alert("Maximum 30 Days", "Trips can be up to 30 days long. Clamped to 30 days.");
          const clampedEnd = new Date(startDate);
          clampedEnd.setHours(0, 0, 0, 0);
          clampedEnd.setDate(clampedEnd.getDate() + 29);
          setEndDate(clampedEnd);
          setSelectedDuration(30);
          setManualDaysInput("30");
          return;
        }
        setEndDate(eDate);
        setSelectedDuration(rawDays);
        setManualDaysInput(String(rawDays));
      } else {
        setEndDate(eDate);
      }
    } else {
      const sDate = date ? new Date(date) : null;
      if (sDate) sDate.setHours(0, 0, 0, 0);
      setStartDate(sDate);
      setEndDate(null);
    }
  };

  const onDateSelectionContinue = () => {
    triggerHaptic();
    const finalDays = selectedDuration || 5;
    const finalStart = startDate || getTomorrow();
    const finalEnd = endDate || calculateEndDateFromDays(finalStart, finalDays);

    if (!finalStart || !finalEnd) {
      Alert.alert(
        "Dates Required",
        "Please select your departure and return dates on the calendar to continue."
      );
      return;
    }

    if (finalDays < 1 || finalDays > 30) {
      Alert.alert(
        "Trip Duration",
        "Please select a trip duration between 1 and 30 days to continue."
      );
      return;
    }

    const hasExtendedDaysAccess = Boolean(entitlements?.is_pro_active || (entitlements?.pack_credits || 0) > 0);
    if (entitlements && !hasExtendedDaysAccess && (finalDays < 3 || finalDays > 5)) {
      const clampedDays = Math.min(5, Math.max(3, finalDays));
      if (Platform.OS === "web") {
        router.push({ pathname: "/paywall", params: { reason: "free_days_limit" } });
      } else {
        Alert.alert(
          "Free Plan: 3–5 Days Only",
          "Free plans support 3 to 5 day itineraries. Upgrade to GoGuide Pro for any trip length (1–30 days), or adjust your trip.",
          [
            {
              text: `Use ${clampedDays} Days`,
              style: "cancel",
              onPress: () => applyDuration(clampedDays),
            },
            {
              text: "Upgrade to Pro",
              onPress: () => router.push({ pathname: "/paywall", params: { reason: "free_days_limit" } }),
            },
          ]
        );
      }
      return;
    }

    setTripData((prev) => ({
      ...prev,
      startDate: finalStart,
      endDate: finalEnd,
      totalNoOfDays: finalDays,
    }));

    router.push("/create-trip/select-budget");
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Top Header */}
      <ScreenHeader
        title="Dates & Duration"
        onBack={() => {
          triggerHaptic();
          goBack(router);
        }}
      />

      <ScrollView keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <StepProgressBar currentStep={3} totalSteps={5} stepTitle="Duration & Pace" />

        <Text style={styles.heroPreTitle}>DURATION & PACE</Text>
        <Text style={[styles.heroTitle, { color: theme.text }]}>
          How long will this journey be?
        </Text>

        {/* LIVE DATE RANGE SUMMARY ROW */}
        <View
          style={[
            styles.dateRangeSummaryCard,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <View style={styles.dateRangeSide}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <Ionicons name="airplane-outline" size={13} color={activeAccent} />
              <Text style={[styles.dateRangeLabel, { color: theme.subtext }]}>DEPARTURE</Text>
            </View>
            <Text style={[styles.dateRangeValue, { color: theme.text }]}>
              {formatDateBrief(startDate) || "Select"}
            </Text>
          </View>

          <View style={styles.dateRangeMid}>
            <View style={[styles.dateRangePill, { backgroundColor: activeAccent + "18" }]}>
              <Text style={[styles.dateRangePillText, { color: activeAccent }]}>
                {selectedDuration} Days
              </Text>
            </View>
            <Ionicons name="arrow-forward" size={14} color={activeAccent} style={{ marginTop: 2 }} />
          </View>

          <View style={[styles.dateRangeSide, { alignItems: "flex-end" }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <Ionicons name="flag-outline" size={13} color={activeAccent} />
              <Text style={[styles.dateRangeLabel, { color: theme.subtext }]}>RETURN</Text>
            </View>
            <Text style={[styles.dateRangeValue, { color: theme.text }]}>
              {formatDateBrief(endDate) || "Select"}
            </Text>
          </View>
        </View>

        {/* 1. INTERACTIVE DURATION PILLS (Quick Select in a sleek horizontal row) */}
        <Text style={[styles.subSectionTitle, { color: theme.subtext }]}>
          QUICK DURATION PRESETS
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.durationRowContainer}
          style={styles.durationRowScroll}
        >
          {[3, 5, 7, 10, 14, 21].map((days) => {
            const isSel = selectedDuration === days && !isManualActive && !selectedBlockId;
            return (
              <TouchableOpacity
                key={days}
                onPress={() => handlePillSelect(days)}
                activeOpacity={0.75}
                style={[
                  styles.durationPillBtn,
                  {
                    backgroundColor: isSel ? activeAccent : theme.card,
                    borderColor: isSel ? activeAccent : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.durationPillNumber,
                    { color: isSel ? Palette.white : theme.text },
                  ]}
                >
                  {days}
                </Text>
                <Text
                  style={[
                    styles.durationPillText,
                    { color: isSel ? "rgba(255,255,255,0.9)" : theme.subtext },
                  ]}
                >
                  DAYS
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* 2. MANUAL CUSTOM DAYS SELECTOR (User can enter days manually) */}
        <View
          style={[
            styles.manualDaysCard,
            {
              backgroundColor: theme.card,
              borderColor: isManualActive ? Palette.warning : theme.border,
            },
          ]}
        >
          <View style={styles.manualHeaderRow}>
            <View style={styles.manualIconCircle}>
              <Ionicons name="options-outline" size={18} color={Palette.warning} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.manualTitle, { color: theme.text }]}>
                Custom Duration (Enter Manually)
              </Text>
              <Text style={[styles.manualSubtitle, { color: theme.subtext }]}>
                Pick or type any length from 1 to 30 days.
              </Text>
            </View>
          </View>

          <View style={styles.manualControlsRow}>
            {/* Decrement Button */}
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Remove"
              onPress={() => handleStepDays(-1)}
              style={[
                styles.stepperBtn,
                { backgroundColor: theme.isDark ? Palette.surfaceDarkAlt : Palette.slate100 },
              ]}
              activeOpacity={0.7}
            >
              <Ionicons name="remove" size={20} color={theme.text} />
            </TouchableOpacity>

            {/* Direct Number Input */}
            <View
              style={[
                styles.manualInputWrapper,
                {
                  backgroundColor: theme.isDark ? Palette.slate900 : Palette.white,
                  borderColor: isManualActive ? Palette.warning : theme.border,
                },
              ]}
            >
              <TextInput
                value={manualDaysInput}
                onChangeText={handleManualDaysChange}
                keyboardType="number-pad"
                maxLength={2}
                selectionColor={Palette.warning}
                style={[styles.manualTextInput, { color: theme.isDark ? Palette.white : Palette.slate900 }]}
                placeholder="5"
                placeholderTextColor={theme.isDark ? Palette.slate500 : Palette.slate400}
              />
              <Text style={[styles.manualDaysSuffix, { color: theme.subtext }]}>DAYS</Text>
            </View>

            {/* Increment Button */}
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Add"
              onPress={() => handleStepDays(1)}
              style={[
                styles.stepperBtn,
                { backgroundColor: theme.isDark ? Palette.surfaceDarkAlt : Palette.slate100 },
              ]}
              activeOpacity={0.7}
            >
              <Ionicons name="add" size={20} color={theme.text} />
            </TouchableOpacity>
          </View>
        </View>

        {/* CALM NOTE BOX */}
        <View style={styles.calmNoteBox}>
          <Text style={styles.calmNoteTitle}>Optimal Itinerary Pacing</Text>
          <Text style={styles.calmNoteBody}>
            {selectedDuration} days allows our AI copilot to build 2–3 daily balanced landmarks without itinerary burnout.
          </Text>
        </View>

        {/* 3. RECOMMENDED DATE BLOCKS (1-Tap Pick) */}
        <View style={styles.sectionTitleRow}>
          <Ionicons name="sparkles" size={16} color={Palette.warning} style={{ marginRight: 6 }} />
          <Text style={[styles.sectionHeading, { color: theme.text }]}>
            Recommended Date Blocks
          </Text>
        </View>

        <View style={styles.blocksGrid}>
          {recommendedBlocks.map((block) => {
            const isSelected = selectedBlockId === block.id;
            return (
              <TouchableOpacity
                key={block.id}
                onPress={() => handleSelectBlock(block)}
                activeOpacity={0.8}
                style={[
                  styles.blockCard,
                  {
                    backgroundColor: theme.card,
                    borderColor: isSelected ? activeAccent : theme.border,
                    borderWidth: isSelected ? 2 : 1,
                  },
                ]}
              >
                <View style={styles.blockTopRow}>
                  <Text style={styles.blockEmoji}>{block.emoji}</Text>
                  <View
                    style={[
                      styles.blockTagBadge,
                      {
                        backgroundColor: isSelected
                          ? activeAccent + "18"
                          : theme.isDark
                          ? Palette.surfaceDarkChip
                          : Palette.slate100,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.blockTagText,
                        { color: isSelected ? activeAccent : theme.subtext },
                      ]}
                    >
                      {block.days} Days
                    </Text>
                  </View>
                </View>

                <Text style={[styles.blockTitle, { color: theme.text }]} numberOfLines={1}>
                  {block.title}
                </Text>
                <Text
                  style={[
                    styles.blockRange,
                    { color: isSelected ? activeAccent : theme.subtext },
                  ]}
                >
                  {block.rangeLabel}
                </Text>

                {isSelected && (
                  <View style={[styles.selectedCheck, { backgroundColor: activeAccent }]}>
                    <Ionicons name="checkmark" size={12} color={Palette.white} />
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* 4. MANUAL CALENDAR PICKER */}
        <View style={[styles.sectionTitleRow, { marginTop: 26 }]}>
          <Ionicons name="calendar-outline" size={16} color={activeAccent} style={{ marginRight: 6 }} />
          <Text style={[styles.sectionHeading, { color: theme.text }]}>
            Or Pick Exact Calendar Dates
          </Text>
        </View>

        <View
          style={[
            styles.calendarCard,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <CustomCalendarView
            startDate={startDate}
            endDate={endDate}
            onDateChange={onDateChange}
            theme={theme}
            activeAccent={activeAccent}
          />
        </View>
      </ScrollView>

      {/* BOTTOM FOOTER */}
      <View style={[styles.footer, { backgroundColor: theme.bg, borderTopColor: theme.border, paddingBottom: Math.max(insets.bottom, 14) }]}>
        <TouchableOpacity
          onPress={onDateSelectionContinue}
          style={[styles.continueBtn, { backgroundColor: activeAccent }]}
          activeOpacity={0.85}
        >
          <Text style={styles.continueText}>
            Continue to Budget ({selectedDuration} Days)
          </Text>
          <Ionicons name="arrow-forward" size={18} color={Palette.white} style={{ marginLeft: 8 }} />
        </TouchableOpacity>
      </View>
      </KeyboardAvoidingView>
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
    paddingBottom: 30,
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
    marginBottom: 16,
  },
  durationPillBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "rgba(245, 158, 11, 0.15)",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    marginBottom: 20,
    gap: 6,
  },
  durationBadgeSparkle: {
    fontSize: 12,
  },
  durationBadgeText: {
    color: Palette.warning,
    fontSize: 12,
    fontFamily: "Outfit-Bold",
  },
  subSectionTitle: {
    fontSize: 12,
    fontFamily: "Outfit-Bold",
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  dateRangeSummaryCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 20,
    shadowColor: Palette.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  dateRangeSide: {
    flex: 1,
  },
  dateRangeLabel: {
    fontSize: 12,
    fontFamily: "Outfit-Bold",
    letterSpacing: 0.8,
    marginTop: 1,
  },
  dateRangeValue: {
    fontSize: 15,
    fontFamily: "Outfit-Bold",
    marginTop: 4,
  },
  dateRangeMid: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  dateRangePill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    marginBottom: 2,
  },
  dateRangePillText: {
    fontSize: 12,
    fontFamily: "Outfit-Bold",
  },
  durationRowScroll: {
    marginBottom: 20,
    marginHorizontal: -4,
  },
  durationRowContainer: {
    paddingHorizontal: 4,
    gap: 10,
    flexDirection: "row",
  },
  durationPillBtn: {
    minWidth: 76,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  durationPillNumber: {
    fontSize: 18,
    fontFamily: "Outfit-Bold",
  },
  durationPillText: {
    fontSize: 12,
    fontFamily: "Outfit-Bold",
    marginTop: 2,
    letterSpacing: 0.5,
  },
  // Manual Custom Days Card
  manualDaysCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
    shadowColor: Palette.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  manualHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 14,
  },
  manualIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(245, 158, 11, 0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  manualTitle: {
    fontSize: 15,
    fontFamily: "Outfit-Bold",
  },
  manualSubtitle: {
    fontSize: 12,
    fontFamily: "Outfit-Regular",
    marginTop: 2,
  },
  manualControlsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
  },
  stepperBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  manualInputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 8,
    minWidth: 120,
    flexShrink: 1,
    gap: 6,
  },
  manualTextInput: {
    fontSize: 22,
    fontFamily: "Outfit-Bold",
    textAlign: "center",
    width: 48, // explicit: web TextInputs default to ~200px and push the "DAYS" label out of the box
    padding: 0,
  },
  manualDaysSuffix: {
    fontSize: 12,
    fontFamily: "Outfit-Bold",
    letterSpacing: 0.8,
  },
  calmNoteBox: {
    backgroundColor: "rgba(255, 255, 255, 0.03)",
    borderLeftWidth: 3,
    borderLeftColor: Palette.brand,
    padding: 14,
    borderRadius: 8,
    marginBottom: 24,
  },
  calmNoteTitle: {
    color: Palette.warning,
    fontSize: 13,
    fontFamily: "Outfit-Bold",
  },
  calmNoteBody: {
    color: Palette.slate400,
    fontSize: 12,
    fontFamily: "Outfit-Regular",
    marginTop: 4,
    lineHeight: 17,
  },
  sectionTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionHeading: {
    fontSize: 14,
    fontFamily: "Outfit-Bold",
  },
  blocksGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    justifyContent: "space-between",
  },
  blockCard: {
    width: "48%",
    borderRadius: 18,
    padding: 14,
    position: "relative",
    shadowColor: Palette.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  blockTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  blockEmoji: {
    fontSize: 22,
  },
  blockTagBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  blockTagText: {
    fontSize: 12,
    fontFamily: "Outfit-Bold",
  },
  blockTitle: {
    fontSize: 14,
    fontFamily: "Outfit-Bold",
    marginBottom: 3,
  },
  blockRange: {
    fontSize: 12,
    fontFamily: "Outfit-Medium",
  },
  selectedCheck: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  calendarCard: {
    borderRadius: 20,
    padding: 12,
    borderWidth: 1,
    shadowColor: Palette.black,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  footer: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  continueBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 15,
    borderRadius: 24,
    shadowColor: Palette.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 3,
  },
  continueText: {
    color: Palette.white,
    fontSize: 16,
    fontFamily: "Outfit-Bold",
  },
});
