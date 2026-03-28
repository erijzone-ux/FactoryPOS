import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Platform,
  Modal,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import Colors from "@/constants/colors";

const C = Colors.light;

function StatCard({
  label,
  value,
  icon,
  color,
  prefix,
}: {
  label: string;
  value: string | number;
  icon: string;
  color: string;
  prefix?: string;
}) {
  return (
    <View style={[styles.statCard, { borderLeftColor: color }]}>
      <View style={[styles.statIcon, { backgroundColor: color + "20" }]}>
        <Feather name={icon as any} size={20} color={color} />
      </View>
      <View style={styles.statContent}>
        <Text style={styles.statLabel}>{label}</Text>
        <Text style={styles.statValue}>
          {prefix}
          {value}
        </Text>
      </View>
    </View>
  );
}

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const { user, token, logout } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [logoutModal, setLogoutModal] = useState(false);

  const { data: summary, refetch } = useQuery({
    queryKey: ["report-summary"],
    queryFn: async () => {
      const res = await fetch(`https://${process.env.EXPO_PUBLIC_DOMAIN}/api/reports/summary`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to fetch summary");
      return res.json();
    },
  });

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const handleLogout = () => setLogoutModal(true);

  const confirmLogout = async () => {
    setLogoutModal(false);
    await logout();
    router.replace("/login");
  };

  const topPadding = insets.top + (Platform.OS === "web" ? 67 : 0);
  const bottomPadding = insets.bottom + (Platform.OS === "web" ? 34 : 0);

  return (
    <>
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingTop: topPadding, paddingBottom: bottomPadding + 90 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.primary} />}
    >
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Good day,</Text>
          <Text style={styles.userName}>{user?.name}</Text>
        </View>
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Feather name="log-out" size={20} color={C.danger} />
        </TouchableOpacity>
      </View>

      {/* Admin Badge */}
      <View style={styles.adminBadge}>
        <Feather name="shield" size={14} color={C.primary} />
        <Text style={styles.adminBadgeText}>Admin Dashboard</Text>
      </View>

      {/* Stats Grid */}
      <Text style={styles.sectionTitle}>Today</Text>
      <View style={styles.statsGrid}>
        <StatCard
          label="Sales Today"
          value={summary ? summary.totalSalesToday.toFixed(2) : "–"}
          icon="dollar-sign"
          color={C.success}
          prefix="$"
        />
        <StatCard
          label="Transactions"
          value={summary?.salesCount ?? "–"}
          icon="shopping-cart"
          color={C.primary}
        />
        <StatCard
          label="Produced Today"
          value={summary ? `${summary.totalProductionToday} units` : "–"}
          icon="package"
          color={C.warning}
        />
        <StatCard
          label="Monthly Sales"
          value={summary ? summary.totalSalesThisMonth.toFixed(2) : "–"}
          icon="trending-up"
          color={C.info}
          prefix="$"
        />
      </View>

      {/* Low Stock Alerts */}
      {summary?.lowStockProducts?.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Feather name="alert-triangle" size={16} color={C.warning} />
            <Text style={[styles.sectionTitle, { color: C.warning, marginBottom: 0 }]}>
              Low Stock Alerts ({summary.lowStockProducts.length})
            </Text>
          </View>
          {summary.lowStockProducts.map((product: any) => (
            <View key={product.id} style={styles.alertRow}>
              <View style={styles.alertLeft}>
                <Text style={styles.alertName}>{product.name}</Text>
                <Text style={styles.alertSub}>
                  Threshold: {product.lowStockThreshold} {product.unit}
                </Text>
              </View>
              <View style={[styles.alertBadge, product.stock === 0 && styles.alertBadgeCritical]}>
                <Text style={styles.alertBadgeText}>
                  {product.stock} left
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Quick Actions */}
      <Text style={styles.sectionTitle}>Quick Actions</Text>
      <View style={styles.quickActions}>
        <TouchableOpacity style={styles.quickAction} onPress={() => router.push("/(admin)/products")}>
          <View style={[styles.quickActionIcon, { backgroundColor: C.primary + "15" }]}>
            <Feather name="box" size={24} color={C.primary} />
          </View>
          <Text style={styles.quickActionLabel}>Products</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickAction} onPress={() => router.push("/(admin)/production")}>
          <View style={[styles.quickActionIcon, { backgroundColor: C.warning + "15" }]}>
            <Feather name="settings" size={24} color={C.warning} />
          </View>
          <Text style={styles.quickActionLabel}>Production</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickAction} onPress={() => router.push("/(admin)/reports")}>
          <View style={[styles.quickActionIcon, { backgroundColor: C.success + "15" }]}>
            <Feather name="file-text" size={24} color={C.success} />
          </View>
          <Text style={styles.quickActionLabel}>Reports</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>

      {/* Logout Confirmation Modal */}
      <Modal visible={logoutModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalIconRow}>
              <View style={styles.modalIconBg}>
                <Feather name="log-out" size={28} color={C.danger} />
              </View>
            </View>
            <Text style={styles.modalTitle}>Sign Out</Text>
            <Text style={styles.modalMessage}>Are you sure you want to sign out of your account?</Text>
            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setLogoutModal(false)}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.signOutBtn} onPress={confirmLogout}>
                <Feather name="log-out" size={16} color="#fff" />
                <Text style={styles.signOutBtnText}>Sign Out</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.background,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 16,
  },
  greeting: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: C.textSecondary,
  },
  userName: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    color: C.text,
  },
  logoutButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: C.danger + "15",
    alignItems: "center",
    justifyContent: "center",
  },
  adminBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginHorizontal: 20,
    marginBottom: 20,
    backgroundColor: C.primary + "15",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    alignSelf: "flex-start",
  },
  adminBadgeText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    color: C.primary,
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
    color: C.text,
    marginHorizontal: 20,
    marginBottom: 12,
  },
  statsGrid: {
    paddingHorizontal: 20,
    gap: 10,
    marginBottom: 24,
  },
  statCard: {
    backgroundColor: C.card,
    borderRadius: 14,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderLeftWidth: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  statIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  statContent: {
    flex: 1,
  },
  statLabel: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: C.textSecondary,
    marginBottom: 2,
  },
  statValue: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    color: C.text,
  },
  section: {
    marginHorizontal: 20,
    marginBottom: 24,
    backgroundColor: C.card,
    borderRadius: 16,
    padding: 16,
    gap: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  alertRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
  alertLeft: {
    flex: 1,
  },
  alertName: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: C.text,
  },
  alertSub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: C.textMuted,
  },
  alertBadge: {
    backgroundColor: C.warning + "20",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  alertBadgeCritical: {
    backgroundColor: C.danger + "20",
  },
  alertBadgeText: {
    fontSize: 12,
    fontFamily: "Inter_700Bold",
    color: C.warning,
  },
  quickActions: {
    flexDirection: "row",
    paddingHorizontal: 20,
    gap: 12,
    marginBottom: 24,
  },
  quickAction: {
    flex: 1,
    backgroundColor: C.card,
    borderRadius: 16,
    padding: 16,
    alignItems: "center",
    gap: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  quickActionIcon: {
    width: 52,
    height: 52,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  quickActionLabel: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    color: C.text,
    textAlign: "center",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },
  modalBox: {
    backgroundColor: C.card,
    borderRadius: 24,
    padding: 28,
    width: "100%",
    maxWidth: 340,
    alignItems: "center",
    gap: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 10,
  },
  modalIconRow: { marginBottom: 4 },
  modalIconBg: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: C.danger + "15",
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitle: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    color: C.text,
    textAlign: "center",
  },
  modalMessage: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: C.textSecondary,
    textAlign: "center",
    lineHeight: 20,
  },
  modalButtons: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
    width: "100%",
  },
  cancelBtn: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.surfaceSecondary,
  },
  cancelBtnText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: C.textSecondary,
  },
  signOutBtn: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    backgroundColor: C.danger,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  signOutBtnText: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
    color: "#fff",
  },
});
