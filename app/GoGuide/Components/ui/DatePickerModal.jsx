import React, { useMemo, useState } from "react";
import { Modal, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Palette, Radius, Spacing, Typography, useTheme } from "../constants/theme";
import { TouchableOpacity } from "./Touchable";
import { useBackDismiss } from "../../hooks/useBackDismiss";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export function formatIsoToShortDate(iso) {
  if (!iso || typeof iso !== "string") return "";
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(iso.trim());
  if (!m) return iso;
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return iso;
  return `${day} ${SHORT_MONTHS[monthIdx]} ${year}`;
}

function toIsoDate(year, monthIdx, day) {
  const mm = String(monthIdx + 1).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

function parseIsoParts(iso) {
  if (!iso || typeof iso !== "string") return null;
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(iso.trim());
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]) - 1, day: Number(m[3]) };
}

export default function DatePickerModal({ visible, selectedIso, onSelectDate, onClose, title = "Select Departure Date" }) {
  const theme = useTheme();
  useBackDismiss(visible, onClose);

  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const initialParts = parseIsoParts(selectedIso);
  const [viewYear, setViewYear] = useState(initialParts?.year ?? today.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialParts?.month ?? today.getMonth());

  const canGoPrev =
    viewYear > today.getFullYear() ||
    (viewYear === today.getFullYear() && viewMonth > today.getMonth());

  const handlePrevMonth = () => {
    if (!canGoPrev) return;
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const cells = useMemo(() => {
    const firstDow = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const list = [];
    for (let i = 0; i < firstDow; i += 1) list.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) list.push(d);
    while (list.length % 7 !== 0) list.push(null);
    return list;
  }, [viewYear, viewMonth]);

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableOpacity
          style={StyleSheet.absoluteFillObject}
          activeOpacity={1}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close calendar"
        />

        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.card,
              borderColor: theme.border,
            },
          ]}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.title, { color: theme.text }]} maxFontSizeMultiplier={1.25}>
                {title}
              </Text>
              <Text style={[styles.subtitle, { color: theme.subtext }]} maxFontSizeMultiplier={1.2}>
                Tap any upcoming date
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: theme.isDark ? Palette.slate800 : Palette.slate100 }]}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Close calendar"
            >
              <Ionicons name="close" size={20} color={theme.text} />
            </TouchableOpacity>
          </View>

          {/* Month Switcher */}
          <View style={styles.monthRow}>
            <TouchableOpacity
              onPress={handlePrevMonth}
              disabled={!canGoPrev}
              style={[
                styles.navBtn,
                {
                  backgroundColor: theme.isDark ? Palette.slate800 : Palette.slate100,
                  opacity: canGoPrev ? 1 : 0.35,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              accessibilityState={{ disabled: !canGoPrev }}
            >
              <Ionicons name="chevron-back" size={20} color={theme.text} />
            </TouchableOpacity>

            <Text style={[styles.monthLabel, { color: theme.text }]} maxFontSizeMultiplier={1.2}>
              {MONTHS[viewMonth]} {viewYear}
            </Text>

            <TouchableOpacity
              onPress={handleNextMonth}
              style={[
                styles.navBtn,
                { backgroundColor: theme.isDark ? Palette.slate800 : Palette.slate100 },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Next month"
            >
              <Ionicons name="chevron-forward" size={20} color={theme.text} />
            </TouchableOpacity>
          </View>

          {/* Weekday Headers */}
          <View style={styles.weekRow}>
            {WEEKDAYS.map((w) => (
              <View key={w} style={styles.weekCell}>
                <Text style={[styles.weekText, { color: theme.subtext }]} maxFontSizeMultiplier={1.2}>
                  {w}
                </Text>
              </View>
            ))}
          </View>

          {/* Days Grid */}
          <View style={styles.grid}>
            {cells.map((day, idx) => {
              if (!day) {
                return <View key={`empty-${idx}`} style={styles.dayCellWrap} />;
              }
              const cellDate = new Date(viewYear, viewMonth, day);
              cellDate.setHours(0, 0, 0, 0);
              const isPast = cellDate.getTime() < today.getTime();
              const isToday = cellDate.getTime() === today.getTime();
              const iso = toIsoDate(viewYear, viewMonth, day);
              const isSelected = selectedIso === iso;

              return (
                <View key={iso} style={styles.dayCellWrap}>
                  <TouchableOpacity
                    disabled={isPast}
                    onPress={() => {
                      onSelectDate(iso);
                      onClose();
                    }}
                    style={[
                      styles.dayCell,
                      isSelected && { backgroundColor: theme.primary },
                      !isSelected && isToday && { borderWidth: 1.5, borderColor: theme.primary },
                    ]}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel={`${day} ${MONTHS[viewMonth]} ${viewYear}`}
                    accessibilityState={{ selected: isSelected, disabled: isPast }}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        {
                          color: isSelected
                            ? Palette.white
                            : isPast
                            ? theme.isDark
                              ? Palette.slate700
                              : Palette.slate300
                            : theme.text,
                          fontFamily: isSelected || isToday ? Typography.fontBold : Typography.fontMedium,
                        },
                      ]}
                      maxFontSizeMultiplier={1.2}
                    >
                      {day}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.lg,
  },
  card: {
    width: "100%",
    maxWidth: 380,
    borderRadius: Radius.card,
    borderWidth: 1,
    padding: Spacing.lg,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.md,
    gap: Spacing.sm,
  },
  title: {
    fontSize: Typography.sizeLg,
    fontFamily: Typography.fontBold,
  },
  subtitle: {
    fontSize: Typography.sizeXs,
    fontFamily: Typography.fontRegular,
    marginTop: 2,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  monthRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.md,
  },
  navBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  monthLabel: {
    fontSize: Typography.sizeBase,
    fontFamily: Typography.fontBold,
  },
  weekRow: {
    flexDirection: "row",
    marginBottom: Spacing.xs,
  },
  weekCell: {
    width: "14.285%",
    alignItems: "center",
    paddingVertical: Spacing.xs,
  },
  weekText: {
    fontSize: Typography.sizeXs,
    fontFamily: Typography.fontBold,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  dayCellWrap: {
    width: "14.285%",
    alignItems: "center",
    paddingVertical: 3,
  },
  dayCell: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  dayText: {
    fontSize: Typography.sizeMd,
  },
});
