import { View, Text, StyleSheet, FlatList, Image, ScrollView, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { CreateTripContext } from '../context/CreateTripContext';
import { Colors } from '../Components/constants/constants';
import { useTheme, Palette } from '../Components/constants/theme';
import ScreenHeader from '../Components/ui/ScreenHeader';
import {
  DESTINATIONS,
  DESTINATION_CATEGORIES,
  DEFAULT_HD_TRAVEL_IMAGE,
  getDestinationImage,
  sanitizeImageUrl,
} from '../Components/constants/Destinations';
import { fetchPlacesAutocomplete } from '../Configs/AiModel';
import Ionicons from '@expo/vector-icons/Ionicons';
import FavoriteHeartButton from '../Components/FavoriteHeartButton';

import { TouchableOpacity } from "../Components/ui/Touchable";
import { goBack } from "../Components/utils/navigation";
const isKnownCategory = (id) => DESTINATION_CATEGORIES.some((c) => c.id === id);

function DestinationImage({ uri, style }) {
  const [sourceUri, setSourceUri] = useState(() => sanitizeImageUrl(uri));
  return (
    <Image
      source={{ uri: sourceUri }}
      style={style}
      onError={() => setSourceUri(DEFAULT_HD_TRAVEL_IMAGE)}
    />
  );
}

export default function Explore() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { category } = useLocalSearchParams();
  const { setTripData } = useContext(CreateTripContext);
  const activeAccent = Colors.PRIMARY || Palette.slate900;

  const [activeCategory, setActiveCategory] = useState(isKnownCategory(category) ? category : "all");
  const [topRatedFirst, setTopRatedFirst] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [acResults, setAcResults] = useState([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const searchTimeoutRef = useRef(null);
  const searchAbortRef = useRef(null);
  const sessionTokenRef = useRef("");

  useEffect(() => {
    if (!searchQuery || !sessionTokenRef.current) {
      sessionTokenRef.current = `ex_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    }
  }, [searchQuery]);

  // Follow the ?category= link when it changes (e.g. arriving from a category tile). Adjusting state
  // while rendering, keyed on the previous value, avoids an extra render pass from an effect.
  const [seenCategoryParam, setSeenCategoryParam] = useState(category);
  if (category !== seenCategoryParam) {
    setSeenCategoryParam(category);
    if (isKnownCategory(category)) setActiveCategory(category);
  }

  const activeInfo = DESTINATION_CATEGORIES.find((c) => c.id === activeCategory);

  const visibleDestinations = useMemo(() => {
    const byCat = activeCategory === "all"
      ? DESTINATIONS
      : DESTINATIONS.filter((d) => d.category === activeCategory);
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? byCat.filter((d) => String(d.title || "").toLowerCase().includes(q))
      : byCat;
    if (!topRatedFirst) return filtered;
    return [...filtered].sort((a, b) => parseFloat(b.rating) - parseFloat(a.rating));
  }, [activeCategory, topRatedFirst, searchQuery]);

  const handleSearchChange = (text) => {
    setSearchQuery(text);
    setDropdownOpen(true);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    try {
      searchAbortRef.current?.abort();
    } catch {}

    const clean = text.trim();
    if (clean.length < 2) {
      setAcResults([]);
      return;
    }

    searchTimeoutRef.current = setTimeout(async () => {
      const controller = new AbortController();
      searchAbortRef.current = controller;
      try {
        const vibeHint = activeCategory !== "all" && activeInfo?.label ? `${clean} ${activeInfo.label.toLowerCase()}` : clean;
        const primary = await fetchPlacesAutocomplete(clean, sessionTokenRef.current, controller.signal);
        if (Array.isArray(primary) && primary.length > 0) {
          setAcResults(primary);
        } else if (vibeHint !== clean) {
          const fallback = await fetchPlacesAutocomplete(vibeHint, sessionTokenRef.current, controller.signal);
          setAcResults(Array.isArray(fallback) ? fallback : []);
        } else {
          setAcResults([]);
        }
      } catch (err) {
        if (err?.name !== "AbortError") {
          setAcResults([]);
        }
      }
    }, 280);
  };

  const selectAutocompletePlace = (item) => {
    const label = item.description || item.display_name || [item.city, item.subtitle].filter(Boolean).join(", ");
    if (!label) return;
    const lat = parseFloat(item.lat);
    const lon = parseFloat(item.lon);
    setDropdownOpen(false);
    setAcResults([]);
    setSearchQuery("");
    selectDestination({
      title: label,
      lat: Number.isFinite(lat) ? lat : null,
      lon: Number.isFinite(lon) ? lon : null,
      image: getDestinationImage(label),
      rating: "4.8",
    });
  };

  const selectDestination = (dest) => {
    setTripData((prev) => ({
      ...prev,
      toLocation: {
        name: dest.title,
        coordinates: { lat: dest.lat, lng: dest.lon },
      },
      toLocationImage: dest.image,
      toLocationRating: dest.rating,
      fromLocation: { name: "Current Location", coordinates: null },
    }));
    router.push("/create-trip/trip-summer");
  };

  const renderChip = ({ id, label, icon, active, onPress }) => (
    <TouchableOpacity
      key={id}
      onPress={onPress}
      activeOpacity={0.8}
      style={[
        styles.chip,
        active
          ? { backgroundColor: activeAccent, borderColor: activeAccent }
          : { backgroundColor: theme.card, borderColor: theme.border },
      ]}
    >
      <Ionicons name={icon} size={15} color={active ? Palette.white : theme.text} />
      <Text style={[styles.chipText, { color: active ? Palette.white : theme.text }]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header matching golden reference */}
      <ScreenHeader
        title={activeInfo?.title || "Explore"}
        subtitle="Handpicked destinations & top-rated sights"
        onBack={() => goBack(router)}
      />

      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {DESTINATION_CATEGORIES.map((c) =>
            renderChip({
              id: c.id,
              label: c.label,
              icon: c.icon,
              active: activeCategory === c.id,
              onPress: () => setActiveCategory(c.id),
            })
          )}
          <View style={[styles.chipDivider, { backgroundColor: theme.border }]} />
          {renderChip({
            id: "top-rated",
            label: "Top rated",
            icon: "star-outline",
            active: topRatedFirst,
            onPress: () => setTopRatedFirst((v) => !v),
          })}
        </ScrollView>
      </View>

      <View style={styles.searchSection}>
        <View style={[styles.searchBox, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Ionicons name="search-outline" size={18} color={theme.subtext} />
          <TextInput
            placeholder={
              activeCategory !== "all" && activeInfo?.label
                ? `Search ${activeInfo.label.toLowerCase()} cities or places...`
                : "Search cities, beaches, or places..."
            }
            placeholderTextColor={theme.isDark ? Palette.slate500 : Palette.slate400}
            value={searchQuery}
            onFocus={() => setDropdownOpen(true)}
            onChangeText={handleSearchChange}
            returnKeyType="search"
            selectionColor={activeAccent}
            style={[styles.searchInput, { color: theme.text }]}
            accessibilityLabel="Search destinations in this vibe"
          />
          {searchQuery.length > 0 ? (
            <TouchableOpacity
              onPress={() => {
                setSearchQuery("");
                setAcResults([]);
                setDropdownOpen(false);
              }}
              accessibilityRole="button"
              accessibilityLabel="Clear destination search"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="close-circle" size={18} color={theme.subtext} />
            </TouchableOpacity>
          ) : null}
        </View>

        {dropdownOpen && searchQuery.trim().length >= 2 && (
          <View style={[styles.dropdown, { backgroundColor: theme.card, borderColor: theme.border }]}>
            {acResults.map((item, idx) => {
              const cityTitle = item.city || (item.description || "").split(",")[0].trim();
              const subtitle = item.subtitle || (item.description || "").split(",").slice(1).join(",").trim();
              return (
                <TouchableOpacity
                  key={String(item.placeId || idx)}
                  onPress={() => selectAutocompletePlace(item)}
                  style={[styles.dropdownItem, { borderBottomColor: theme.border }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Select ${cityTitle}${subtitle ? `, ${subtitle}` : ""}`}
                >
                  <Ionicons name="location-outline" size={18} color={activeAccent} style={{ marginRight: 10 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.dropdownCity, { color: theme.text }]} numberOfLines={1}>
                      {cityTitle}
                    </Text>
                    {subtitle ? (
                      <Text style={[styles.dropdownSubtitle, { color: theme.subtext }]} numberOfLines={1}>
                        {subtitle}
                      </Text>
                    ) : null}
                  </View>
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity
              onPress={() =>
                selectAutocompletePlace({
                  city: searchQuery.trim(),
                  subtitle: "",
                  description: searchQuery.trim(),
                })
              }
              style={[styles.dropdownItem, { borderBottomWidth: 0 }]}
              accessibilityRole="button"
              accessibilityLabel={`Plan trip to ${searchQuery.trim()}`}
            >
              <Ionicons name="sparkles-outline" size={16} color={activeAccent} style={{ marginRight: 10 }} />
              <Text style={[styles.dropdownSubtitle, { color: activeAccent, flex: 1 }]} numberOfLines={1}>
                Plan trip to &ldquo;{searchQuery.trim()}&rdquo;
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      <FlatList
        data={visibleDestinations}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.listContainer, { paddingBottom: insets.bottom + 84 }]}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <Text style={[styles.emptyText, { color: theme.subtext }]}>No places in this category yet.</Text>
        }
        renderItem={({ item }) => (
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={{ position: "relative" }}>
              <TouchableOpacity accessibilityLabel={`Open ${item.name || item.title || "destination"}`}
                activeOpacity={0.9}
                onPress={() => selectDestination(item)}
              >
                <DestinationImage uri={item.image} style={styles.image} />
              </TouchableOpacity>
              {item.category ? (
                <View style={styles.categoryBadge} pointerEvents="none">
                  <Text style={styles.categoryBadgeText} numberOfLines={1}>
                    {item.category.charAt(0).toUpperCase() + item.category.slice(1)}
                  </Text>
                </View>
              ) : null}
              <FavoriteHeartButton
                item={{
                  id: item.id || item.title,
                  name: item.title,
                  title: item.title,
                  image: item.image,
                  category: item.category || "Explore",
                  rating: item.rating,
                  lat: item.lat,
                  lon: item.lon,
                }}
              />
            </View>
            <TouchableOpacity
              style={styles.infoContainer}
              activeOpacity={0.9}
              onPress={() => selectDestination(item)}
            >
              <Text style={[styles.cardTitle, { color: theme.text }]} numberOfLines={1}>{item.title}</Text>
              <View style={styles.ratingRow}>
                <Ionicons name="star" size={15} color={Palette.gold} />
                <Text style={[styles.ratingText, { color: theme.subtext }]}>{item.rating}</Text>
              </View>
            </TouchableOpacity>
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 8,
    borderBottomWidth: 1,
    gap: 8,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 20,
    fontFamily: "Outfit-Bold",
  },
  headerSubtitle: {
    fontSize: 12,
    fontFamily: "Outfit-Regular",
    marginTop: 2,
  },
  chipRow: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    alignItems: "center",
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    marginRight: 8,
  },
  chipText: {
    fontFamily: "Outfit-Medium",
    fontSize: 13,
    marginLeft: 6,
  },
  chipDivider: {
    width: 1,
    height: 22,
    marginRight: 8,
  },
  listContainer: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 32,
  },
  emptyText: {
    fontFamily: "Outfit-Medium",
    fontSize: 15,
    textAlign: "center",
    marginTop: 40,
  },
  card: {
    borderRadius: 18,
    overflow: "hidden",
    marginBottom: 16,
    borderWidth: 1,
    elevation: 3,
    shadowColor: Palette.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  image: {
    width: "100%",
    height: 190,
  },
  categoryBadge: {
    position: "absolute",
    top: 12,
    left: 12,
    backgroundColor: "rgba(0, 0, 0, 0.65)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    maxWidth: "65%",
  },
  categoryBadgeText: {
    color: Palette.white,
    fontFamily: "Outfit-Bold",
    fontSize: 12,
    letterSpacing: 0.3,
  },
  infoContainer: {
    padding: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cardTitle: {
    fontFamily: "Outfit-Bold",
    fontSize: 16,
    flex: 1,
    marginRight: 8,
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  ratingText: {
    fontFamily: "Outfit-Bold",
    fontSize: 13,
    marginLeft: 4,
  },
  searchSection: {
    paddingHorizontal: 16,
    marginBottom: 10,
    zIndex: 20,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Outfit-Regular",
    paddingVertical: 8,
  },
  dropdown: {
    marginTop: 6,
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
    elevation: 4,
  },
  dropdownItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  dropdownCity: {
    fontSize: 14,
    fontFamily: "Outfit-Bold",
  },
  dropdownSubtitle: {
    fontSize: 12,
    fontFamily: "Outfit-Regular",
    marginTop: 1,
  },
});
