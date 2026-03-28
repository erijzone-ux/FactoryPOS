import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
  ScrollView,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { router } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import Colors from "@/constants/colors";

const C = Colors.light;

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setError(null);
    if (!email.trim() || !password.trim()) {
      setError("Please enter your email and password.");
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch(`https://${process.env.EXPO_PUBLIC_DOMAIN}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.toLowerCase().trim(), password }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.message || "Invalid email or password.");
        return;
      }

      await login(data.token, data.user);

      if (data.user.role === "admin") {
        router.replace("/(admin)/dashboard");
      } else {
        router.replace("/(staff)/pos");
      }
    } catch {
      setError("Could not connect to the server. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const fillDemo = (role: "admin" | "staff") => {
    setError(null);
    if (role === "admin") {
      setEmail("admin@factory.com");
      setPassword("admin123");
    } else {
      setEmail("staff@factory.com");
      setPassword("staff123");
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={[
          styles.container,
          {
            paddingTop: insets.top + (Platform.OS === "web" ? 67 : 0),
            paddingBottom: insets.bottom + (Platform.OS === "web" ? 34 : 0),
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {/* Logo & Title */}
        <View style={styles.header}>
          <View style={styles.logoContainer}>
            <Feather name="box" size={36} color="#fff" />
          </View>
          <Text style={styles.appName}>Factory POS</Text>
          <Text style={styles.tagline}>Cone Manufacturing System</Text>
        </View>

        {/* Card */}
        <View style={styles.card}>
          <Text style={styles.signInTitle}>Sign In</Text>

          {/* Inline Error Banner */}
          {error && (
            <View style={styles.errorBanner}>
              <Feather name="alert-circle" size={16} color="#dc2626" />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {/* Email */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Email Address</Text>
            <View style={[styles.inputWrapper, error && styles.inputWrapperError]}>
              <Feather name="mail" size={18} color={C.textMuted} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="you@factory.com"
                placeholderTextColor={C.textMuted}
                value={email}
                onChangeText={v => { setEmail(v); setError(null); }}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
              />
            </View>
          </View>

          {/* Password */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Password</Text>
            <View style={[styles.inputWrapper, error && styles.inputWrapperError]}>
              <Feather name="lock" size={18} color={C.textMuted} style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="••••••••"
                placeholderTextColor={C.textMuted}
                value={password}
                onChangeText={v => { setPassword(v); setError(null); }}
                secureTextEntry={!showPassword}
                returnKeyType="done"
                onSubmitEditing={handleLogin}
              />
              <TouchableOpacity
                onPress={() => setShowPassword(!showPassword)}
                style={styles.eyeButton}
              >
                <Feather name={showPassword ? "eye-off" : "eye"} size={18} color={C.textMuted} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Login Button */}
          <TouchableOpacity
            style={[styles.loginButton, isLoading && styles.loginButtonDisabled]}
            onPress={handleLogin}
            disabled={isLoading}
            activeOpacity={0.85}
          >
            {isLoading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.loginButtonText}>Sign In</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Demo Credentials — tap to auto-fill */}
        <View style={styles.demoBox}>
          <Text style={styles.demoTitle}>Demo Credentials — tap to fill</Text>
          <TouchableOpacity style={styles.demoRow} onPress={() => fillDemo("admin")} activeOpacity={0.7}>
            <View style={styles.demoBadge}>
              <Text style={styles.demoBadgeText}>ADMIN</Text>
            </View>
            <Text style={styles.demoText}>admin@factory.com / admin123</Text>
            <Feather name="corner-down-left" size={13} color={C.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.demoRow} onPress={() => fillDemo("staff")} activeOpacity={0.7}>
            <View style={[styles.demoBadge, styles.demoBadgeStaff]}>
              <Text style={styles.demoBadgeText}>STAFF</Text>
            </View>
            <Text style={styles.demoText}>staff@factory.com / staff123</Text>
            <Feather name="corner-down-left" size={13} color={C.textMuted} />
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: C.background,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 24,
  },
  header: { alignItems: "center", gap: 8 },
  logoContainer: {
    width: 80, height: 80, borderRadius: 20,
    backgroundColor: C.primary, alignItems: "center", justifyContent: "center",
    shadowColor: C.primary, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 16, elevation: 10,
  },
  appName: { fontSize: 28, fontFamily: "Inter_700Bold", color: C.text },
  tagline: { fontSize: 14, fontFamily: "Inter_400Regular", color: C.textSecondary },
  card: {
    backgroundColor: C.card, borderRadius: 20, padding: 24,
    width: "100%", maxWidth: 420,
    shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 20, elevation: 5,
    gap: 16,
  },
  signInTitle: { fontSize: 20, fontFamily: "Inter_700Bold", color: C.text, marginBottom: 4 },
  errorBanner: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: "#fef2f2", borderWidth: 1, borderColor: "#fca5a5",
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10,
  },
  errorText: { flex: 1, fontSize: 13, fontFamily: "Inter_400Regular", color: "#dc2626" },
  fieldGroup: { gap: 6 },
  label: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: C.textSecondary },
  inputWrapper: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: C.surfaceSecondary, borderRadius: 12,
    borderWidth: 1, borderColor: C.border,
    paddingHorizontal: 14, height: 52,
  },
  inputWrapperError: { borderColor: "#fca5a5", backgroundColor: "#fff5f5" },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, fontSize: 16, fontFamily: "Inter_400Regular", color: C.text },
  eyeButton: { padding: 4, marginLeft: 8 },
  loginButton: {
    backgroundColor: C.primary, borderRadius: 12, height: 56,
    alignItems: "center", justifyContent: "center", marginTop: 4,
    shadowColor: C.primary, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.25, shadowRadius: 10, elevation: 6,
  },
  loginButtonDisabled: { opacity: 0.7 },
  loginButtonText: { fontSize: 17, fontFamily: "Inter_700Bold", color: "#fff" },
  demoBox: {
    backgroundColor: C.card, borderRadius: 14, padding: 16,
    width: "100%", maxWidth: 420, gap: 10,
    borderWidth: 1, borderColor: C.border,
  },
  demoTitle: {
    fontSize: 12, fontFamily: "Inter_600SemiBold", color: C.textMuted,
    textTransform: "uppercase", letterSpacing: 0.8,
  },
  demoRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  demoBadge: { backgroundColor: C.primary, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  demoBadgeStaff: { backgroundColor: C.success },
  demoBadgeText: { fontSize: 10, fontFamily: "Inter_700Bold", color: "#fff" },
  demoText: { flex: 1, fontSize: 12, fontFamily: "Inter_400Regular", color: C.textSecondary },
});
