import AsyncStorage from "@react-native-async-storage/async-storage";
import { collection, deleteDoc, doc, getDocs, limit, orderBy, query, where } from "firebase/firestore";
import { auth, db } from "../../Configs/FirebaseConfig";

/**
 * Saved trips ("My Trips"): one place to load and delete them, using the same rules the
 * Profile and My Trip screens already use. Trips live in two places:
 *  - on the device: AsyncStorage "@goguide_user_trips" (and legacy "@goguide_local_trips")
 *  - in the cloud:  Firestore "UserTrips" (when signed in)
 * They are merged without duplicates (same id, or same destination name).
 */

const LOCAL_KEY = "@goguide_user_trips";
const LEGACY_LOCAL_KEY = "@goguide_local_trips";
export const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;

export function isTripDraft(trip) {
  if (!trip) return false;
  const status = trip.status || trip?.tripData?.status;
  if (status === "saved") return false;
  if (status === "draft") return true;
  return Boolean(trip.isDraft || trip?.tripData?.isDraft);
}

export function isDraftExpired(trip, now = Date.now()) {
  if (!isTripDraft(trip)) return false;
  const exp = Number(trip?.expiresAt ?? trip?.tripData?.expiresAt);
  return Number.isFinite(exp) && exp > 0 && now >= exp;
}

export function getDraftExpiryMessage(trip, now = Date.now()) {
  if (!isTripDraft(trip)) return null;
  const exp = Number(trip?.expiresAt ?? trip?.tripData?.expiresAt);
  if (!Number.isFinite(exp) || exp <= 0) {
    return "Unsaved Draft — expires in 24 hours. Save to keep permanently.";
  }
  const remainingMs = Math.max(0, exp - now);
  const hours = Math.ceil(remainingMs / (60 * 60 * 1000));
  if (hours <= 1) {
    return "Unsaved Draft — expires in < 1 hour. Save to keep permanently.";
  }
  return `Unsaved Draft — expires in ${hours} hours. Save to keep permanently.`;
}

export function getTripDestination(trip) {
  return (
    trip?.aiTripPlan?.destination ||
    trip?.toLocation?.name ||
    trip?.destination ||
    trip?.locationInfo?.name ||
    ""
  );
}

const norm = (s) => String(s || "").toLowerCase().trim();

async function readLocal(key) {
  try {
    const raw = await AsyncStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Newest first, de-duplicated across cloud + device. Never throws. */
export async function loadSavedTrips() {
  const localTrips = await readLocal(LOCAL_KEY);

  const remoteTrips = [];
  const email = auth.currentUser?.email;
  if (email) {
    try {
      const q = query(collection(db, "UserTrips"), where("userEmail", "==", email), orderBy("createdAt", "desc"), limit(30));
      const snap = await getDocs(q);
      snap.forEach((d) => {
        const data = d.data();
        remoteTrips.push({
          id: d.id,
          ...(data.tripData || {}),
          aiTripPlan: data.aiTripPlan || data.tripData?.aiTripPlan,
          createdAt: data.createdAt,
        });
      });
    } catch (e) {
      __DEV__ && console.log("[SavedTrips] cloud load notice:", e?.message);
    }
  }

  const seenIds = new Set();
  const seenDests = new Set();
  const merged = [];
  const expiredRemoteIds = [];
  const now = Date.now();
  let hadExpiredLocal = false;

  [...remoteTrips, ...localTrips].forEach((t) => {
    if (isDraftExpired(t, now)) {
      hadExpiredLocal = true;
      if (t?.id && !String(t.id).startsWith("trip_")) {
        expiredRemoteIds.push(String(t.id));
      }
      return;
    }
    const dest = norm(getTripDestination(t));
    if (!dest) return;
    const id = t?.id ? String(t.id) : "";
    if ((id && seenIds.has(id)) || seenDests.has(dest)) return;
    if (id) seenIds.add(id);
    seenDests.add(dest);
    merged.push(t);
  });

  const toEpoch = (v) => {
    if (typeof v === "number" && Number.isFinite(v)) return v;
    const parsed = Date.parse(String(v || ""));
    return Number.isFinite(parsed) ? parsed : 0;
  };
  merged.sort((a, b) => toEpoch(b?.createdAt) - toEpoch(a?.createdAt));

  // Self-heal duplicates & purge expired drafts on the device and cloud
  if (hadExpiredLocal || localTrips.length > merged.length) {
    AsyncStorage.setItem(LOCAL_KEY, JSON.stringify(merged)).catch(() => {});
  }
  if (auth.currentUser?.email && expiredRemoteIds.length > 0) {
    expiredRemoteIds.forEach((docId) => {
      deleteDoc(doc(db, "UserTrips", docId)).catch(() => {});
    });
  }
  return merged;
}

/** Removes a trip from the cloud (if signed in) and from the device. */
export async function deleteSavedTrip(trip) {
  if (!trip) return;
  const destNorm = norm(getTripDestination(trip));
  const keep = (t) => {
    if (trip.id && t?.id && String(t.id) === String(trip.id)) return false;
    if (trip.createdAt && t?.createdAt && String(t.createdAt) === String(trip.createdAt)) return false;
    if (destNorm && norm(getTripDestination(t)) === destNorm) return false;
    return true;
  };

  if (auth.currentUser?.email && trip.id) {
    try {
      await deleteDoc(doc(db, "UserTrips", String(trip.id)));
    } catch (e) {
      __DEV__ && console.log("[SavedTrips] cloud delete notice:", e?.message);
    }
  }
  for (const key of [LOCAL_KEY, LEGACY_LOCAL_KEY]) {
    const list = await readLocal(key);
    if (list.length) await AsyncStorage.setItem(key, JSON.stringify(list.filter(keep)));
  }
}

/** The shape the My Trip screen expects when opening a saved trip. */
export function toOpenableTrip(trip) {
  return trip?.aiTripPlan ? trip : { ...trip, aiTripPlan: trip };
}
