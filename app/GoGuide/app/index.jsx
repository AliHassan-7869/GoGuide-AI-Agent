import AsyncStorage from "@react-native-async-storage/async-storage";
import { Redirect } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { onAuthStateChanged } from "firebase/auth";
import { useEffect, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Login from "../Components/Login";
import { Palette, useTheme } from "../Components/constants/theme";
import { purgeLegacyLoginData } from "../Components/utils/legacyLoginCleanup";
import { auth } from "../Configs/FirebaseConfig";

function BrandedSplash({ theme, insets }) {
  return (
    <View style={[styles.splashContainer, { backgroundColor: theme.bg }]}>
      <StatusBar style={theme.isDark ? "light" : "dark"} translucent backgroundColor="transparent" />
      <View style={styles.centerContent}>
        <Image
          source={require("../assets/images/splash-icon.png")}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="GoGuide logo"
        />
        <Text style={[styles.brandName, { color: theme.text }]}>GoGuide</Text>
      </View>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 24) + 12 }]}>
        <Text style={[styles.footerFrom, { color: theme.subtext }]}>from</Text>
        <Text style={[styles.footerBrand, { color: Palette.brand }]}>GoGuide</Text>
      </View>
    </View>
  );
}

export default function Index() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [authReady, setAuthReady] = useState(Boolean(auth.currentUser));
  const [user, setUser] = useState(auth.currentUser);
  const [splashHoldDone, setSplashHoldDone] = useState(false);

  // Remove the sign-in credential older versions copied into device storage (see legacyLoginCleanup.js).
  useEffect(() => {
    purgeLegacyLoginData(AsyncStorage);
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    const timer = setTimeout(() => setSplashHoldDone(true), 1200);
    return () => {
      unsub();
      clearTimeout(timer);
    };
  }, []);

  const isAuthenticated = Boolean(user); // Treats user.isAnonymous === true as an authenticated guest session

  if (!authReady || (isAuthenticated && !splashHoldDone)) {
    return <BrandedSplash theme={theme} insets={insets} />;
  }

  return (
    <View style={{ flex: 1 }}>
      {isAuthenticated ? (
        <Redirect href={user?.isAnonymous ? "/(tabs)/discover" : "/(tabs)/mytrip"} />
      ) : (
        <Login />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  splashContainer: {
    flex: 1,
    justifyContent: "space-between",
    alignItems: "center",
  },
  centerContent: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
  },
  logo: {
    width: 96,
    height: 96,
    borderRadius: 24,
  },
  brandName: {
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  footer: {
    alignItems: "center",
    gap: 2,
  },
  footerFrom: {
    fontSize: 12,
    fontWeight: "500",
  },
  footerBrand: {
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
});
